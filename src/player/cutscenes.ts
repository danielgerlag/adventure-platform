import type { Game } from '../engine/model';
import type { World } from '../engine/runtime';
import type { SceneRenderer } from './renderer';
import type { Soundscape } from './audio';

const skipped = Symbol('cutscene skipped');

function wait(duration: number, signal: AbortSignal): Promise<void> {
  if (signal.aborted) return Promise.reject(signal.reason);
  return new Promise((resolve, reject) => {
    const cancel = () => { clearTimeout(timer); reject(signal.reason); };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', cancel);
      resolve();
    }, duration);
    signal.addEventListener('abort', cancel, { once: true });
  });
}

export class CutscenePlayer {
  readonly #game: Game;
  readonly #renderer: Pick<SceneRenderer, 'setWorld' | 'walkTo' | 'animate'>;
  readonly #audio: Pick<Soundscape, 'play'>;
  readonly #stage: HTMLElement;
  readonly #overlay = document.createElement('div');
  readonly #fade = document.createElement('div');
  readonly #title = document.createElement('span');
  readonly #location = document.createElement('span');
  readonly #caption = document.createElement('div');
  readonly #speaker = document.createElement('span');
  readonly #text = document.createElement('p');
  readonly #skip = document.createElement('button');
  #controller: AbortController | null = null;

  constructor(game: Game, renderer: Pick<SceneRenderer, 'setWorld' | 'walkTo' | 'animate'>, audio: Pick<Soundscape, 'play'>, stage: HTMLElement) {
    this.#game = game;
    this.#renderer = renderer;
    this.#audio = audio;
    this.#stage = stage;
    this.#overlay.className = 'cutscene';
    this.#overlay.hidden = true;
    this.#overlay.setAttribute('role', 'region');
    this.#overlay.setAttribute('aria-label', 'Cutscene');
    this.#fade.className = 'cutscene-fade';
    this.#fade.setAttribute('aria-hidden', 'true');
    const header = document.createElement('div');
    header.className = 'cutscene-header';
    const heading = document.createElement('div');
    this.#title.className = 'cutscene-title';
    this.#location.className = 'cutscene-location';
    heading.append(this.#title, this.#location);
    this.#skip.type = 'button';
    this.#skip.className = 'cutscene-skip';
    this.#skip.textContent = 'Skip cutscene';
    this.#skip.title = 'Skip cutscene (Esc)';
    this.#skip.addEventListener('click', () => this.skip());
    header.append(heading, this.#skip);
    this.#caption.className = 'cutscene-caption';
    this.#caption.setAttribute('aria-live', 'polite');
    this.#caption.setAttribute('aria-atomic', 'true');
    this.#speaker.className = 'cutscene-speaker';
    this.#caption.append(this.#speaker, this.#text);
    this.#overlay.append(this.#fade, header, this.#caption);
    stage.append(this.#overlay);
  }

  get active(): boolean { return this.#controller !== null; }

  skip(): void { this.#controller?.abort(skipped); }

  async play(id: string, world: World): Promise<'completed' | 'skipped'> {
    if (this.active) throw new Error('A cutscene is already playing.');
    const cutscene = Object.hasOwn(this.#game.cutscenes, id) ? this.#game.cutscenes[id] : undefined;
    if (!cutscene) throw new Error(`Unknown cutscene: ${id}`);
    const controller = new AbortController();
    const { signal } = controller;
    this.#controller = controller;
    this.#stage.classList.add('is-cutscene');
    this.#overlay.hidden = false;
    this.#caption.hidden = true;
    this.#fade.style.opacity = '0';
    this.#title.textContent = cutscene.title;
    this.#skip.focus({ preventScroll: true });
    const shot = structuredClone(world);
    try {
      for (const step of cutscene.steps) {
        signal.throwIfAborted();
        switch (step.kind) {
          case 'shot': {
            const scene = this.#game.scenes[step.scene];
            if (!scene) throw new Error(`Unknown cutscene scene: ${step.scene}`);
            shot.scene = step.scene;
            shot.position = { ...step.player };
            this.#renderer.setWorld(shot);
            this.#location.textContent = scene.name;
            this.#caption.hidden = true;
            break;
          }
          case 'caption': {
            const text = this.#game.text[step.text];
            if (text === undefined) throw new Error(`Unknown cutscene text: ${step.text}`);
            this.#speaker.textContent = step.speaker;
            this.#text.textContent = text;
            this.#caption.hidden = false;
            await wait(step.duration, signal);
            this.#caption.hidden = true;
            break;
          }
          case 'walk': shot.position = await this.#renderer.walkTo(step.to, signal); break;
          case 'animate': await this.#renderer.animate(step.duration, signal); break;
          case 'wait': await wait(step.duration, signal); break;
          case 'sound': this.#audio.play(step.cue, signal); break;
          case 'fade': {
            const duration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : step.duration;
            const animation = this.#fade.animate([{ opacity: this.#fade.style.opacity }, { opacity: String(step.to) }], { duration });
            this.#fade.style.opacity = String(step.to);
            try { await wait(duration, signal); }
            finally { animation.cancel(); }
            break;
          }
          default: { const unreachable: never = step; throw new Error(String(unreachable)); }
        }
      }
      signal.throwIfAborted();
      return 'completed';
    } catch (error) {
      if (error === skipped) return 'skipped';
      throw error;
    } finally {
      controller.abort();
      this.#controller = null;
      this.#stage.classList.remove('is-cutscene');
      this.#overlay.hidden = true;
      this.#caption.hidden = true;
      this.#fade.style.opacity = '0';
      this.#stage.focus({ preventScroll: true });
      this.#renderer.setWorld(world);
    }
  }

  dispose(): void {
    this.#controller?.abort(new Error('Cutscene playback was disposed.'));
    this.#overlay.remove();
  }
}
