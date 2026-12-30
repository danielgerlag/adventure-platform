import type { Game, Point } from '../engine/model';
import { distance, findPath } from '../engine/navigation';
import { matches, type World } from '../engine/runtime';

export async function loadImages(game: Game, resolveAsset: (path: string) => string): Promise<Map<string, HTMLImageElement>> {
  const sources = new Set([game.player.sprite, ...Object.values(game.items).map(item => item.icon)]);
  for (const scene of Object.values(game.scenes)) {
    sources.add(scene.background);
    if (scene.foreground) sources.add(scene.foreground);
    for (const object of Object.values(scene.objects)) if (object.sprite) sources.add(object.sprite.src);
  }
  const images = new Map<string, HTMLImageElement>();
  await Promise.all([...sources].map(src => new Promise<void>((resolve, reject) => {
    const image = new Image();
    image.onload = () => { images.set(src, image); resolve(); };
    image.onerror = () => reject(new Error(`Could not load artwork: ${src}`));
    image.src = resolveAsset(src);
  })));
  const player = images.get(game.player.sprite);
  if (!player || player.width !== game.player.frameWidth * 5 || player.height !== game.player.frameHeight)
    throw new Error('Player sprite must contain exactly five horizontal frames.');
  return images;
}

// Keep authored positions, motion, hit targets and save coordinates in game units.
// Higher resolution source art benefits from a larger backing buffer.
export function renderScale(game: Game): number {
  if (!game.style || game.style === 'classic' || game.style === 'dark') return 1;
  return game.resolution[0] <= 480 && game.resolution[1] <= 300 ? 2 : 1;
}

export class SceneRenderer {
  readonly #context: CanvasRenderingContext2D;
  readonly #game: Game;
  readonly #images: Map<string, HTMLImageElement>;
  #layers?: { scene: string; background: HTMLCanvasElement; foreground?: HTMLCanvasElement };
  #world: World;
  #position: Point;
  #motion: { path: Point[]; done: () => void } | null = null;
  #animation: { until: number; done: () => void } | null = null;
  #facing = 1;
  #previousTime = 0;
  #frame = 0;
  readonly #reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  constructor(canvas: HTMLCanvasElement, game: Game, world: World, images: Map<string, HTMLImageElement>) {
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Your browser does not support a 2D canvas.');
    const scale = renderScale(game);
    canvas.width = game.resolution[0] * scale;
    canvas.height = game.resolution[1] * scale;
    context.scale(scale, scale);
    this.#context = context;
    this.#game = game;
    this.#images = images;
    this.#world = world;
    this.#position = { ...world.position };
    this.#frame = requestAnimationFrame(this.tick);
  }

  setWorld(world: World): void {
    this.#world = world;
    this.#position = { ...world.position };
    this.draw(performance.now());
  }

  walkTo(destination: Point, signal?: AbortSignal): Promise<Point> {
    if (signal?.aborted) return Promise.reject(signal.reason);
    if (this.#motion) return Promise.reject(new Error('Actor is already walking.'));
    const scene = this.#game.scenes[this.#world.scene];
    if (!scene) return Promise.reject(new Error('Unknown scene.'));
    const path = findPath(scene.walkable, this.#position, destination);
    return new Promise((resolve, reject) => {
      const cancel = () => { this.#motion = null; reject(signal?.reason); };
      this.#motion = { path, done: () => {
        signal?.removeEventListener('abort', cancel);
        resolve({ ...this.#position });
      } };
      signal?.addEventListener('abort', cancel, { once: true });
    });
  }

  animate(duration: number, signal?: AbortSignal): Promise<void> {
    if (signal?.aborted) return Promise.reject(signal.reason);
    if (this.#animation) return Promise.reject(new Error('Actor is already animating.'));
    return new Promise((resolve, reject) => {
      const cancel = () => { this.#animation = null; reject(signal?.reason); };
      this.#animation = { until: performance.now() + duration, done: () => {
        signal?.removeEventListener('abort', cancel);
        resolve();
      } };
      signal?.addEventListener('abort', cancel, { once: true });
    });
  }

  dispose(): void {
    cancelAnimationFrame(this.#frame);
    this.#motion?.done();
    this.#animation?.done();
    this.#motion = null;
    this.#animation = null;
  }

  private image(src: string): HTMLImageElement {
    const image = this.#images.get(src);
    if (!image) throw new Error(`Artwork was not loaded: ${src}`);
    return image;
  }

  // Rasterize each static room layer once at its actual draw size. Keep only the
  // current scene in memory, even if the adventure contains hundreds of rooms.
  private layer(src: string): HTMLCanvasElement {
    const layer = document.createElement('canvas');
    layer.width = this.#context.canvas.width;
    layer.height = this.#context.canvas.height;
    const context = layer.getContext('2d');
    if (!context) throw new Error('Could not draw the scene layer.');
    context.imageSmoothingEnabled = this.#game.style === 'storybook' || this.#game.style === 'modern';
    context.drawImage(this.image(src), 0, 0, layer.width, layer.height);
    return layer;
  }

  private tick = (time: number): void => {
    let step = Math.min((time - this.#previousTime) / 1000, 0.05) * this.#game.player.speed;
    this.#previousTime = time;
    while (this.#motion) {
      const target = this.#motion.path[0];
      if (!target) {
        const motion = this.#motion;
        this.#motion = null;
        motion.done();
        break;
      }
      const length = distance(this.#position, target);
      if (Math.abs(target.x - this.#position.x) > 0.1) this.#facing = target.x >= this.#position.x ? 1 : -1;
      if (length <= step) {
        this.#position = { ...target };
        step -= length;
        this.#motion.path.shift();
      } else {
        this.#position.x += (target.x - this.#position.x) / length * step;
        this.#position.y += (target.y - this.#position.y) / length * step;
        break;
      }
    }
    if (this.#animation && time >= this.#animation.until) {
      const animation = this.#animation;
      this.#animation = null;
      animation.done();
    }
    this.draw(time);
    this.#frame = requestAnimationFrame(this.tick);
  };

  private draw(time: number): void {
    const scene = this.#game.scenes[this.#world.scene];
    if (!scene) return;
    const ctx = this.#context;
    const [width, height] = this.#game.resolution;
    ctx.imageSmoothingEnabled = this.#game.style === 'storybook' || this.#game.style === 'modern';
    ctx.clearRect(0, 0, width, height);
    if (this.#layers?.scene !== this.#world.scene) {
      this.#layers = {
        scene: this.#world.scene,
        background: this.layer(scene.background),
        foreground: scene.foreground ? this.layer(scene.foreground) : undefined,
      };
    }
    ctx.drawImage(this.#layers.background, 0, 0, width, height);
    for (const light of scene.lights) {
      if (!matches(light.when, this.#world)) continue;
      ctx.globalAlpha = this.#reducedMotion.matches ? 0.6 : 0.5 + Math.sin(time / light.period * Math.PI * 2) * 0.25;
      ctx.fillStyle = light.color;
      ctx.fillRect(light.x, light.y, light.width, light.height);
    }
    ctx.globalAlpha = 1;
    const sprites = Object.values(scene.objects).filter(object => object.sprite && matches(object.visibleWhen, this.#world));
    const drawObjects = (inFront: boolean) => {
      for (const object of sprites) {
        const sprite = object.sprite;
        if (!sprite || (sprite.y + sprite.height > this.#position.y) !== inFront) continue;
        ctx.drawImage(this.image(sprite.src), sprite.x, sprite.y, sprite.width, sprite.height);
      }
    };
    drawObjects(false);
    const depth = scene.depth;
    const progress = Math.max(0, Math.min(1, (this.#position.y - depth.farY) / (depth.nearY - depth.farY)));
    const scale = depth.farScale + (depth.nearScale - depth.farScale) * progress;
    const w = Math.round(this.#game.player.frameWidth * scale);
    const h = Math.round(this.#game.player.frameHeight * scale);
    const walkingFrame = [0, 1, 2, 3][Math.floor(time / 115) % 4] ?? 0;
    const frame = this.#animation ? 4 : this.#motion ? walkingFrame : 0;
    ctx.fillStyle = '#0b142778';
    ctx.beginPath();
    ctx.ellipse(Math.round(this.#position.x), Math.round(this.#position.y), w * 0.55, 2 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.translate(Math.round(this.#position.x), Math.round(this.#position.y));
    ctx.scale(this.#facing, 1);
    ctx.drawImage(
      this.image(this.#game.player.sprite),
      frame * this.#game.player.frameWidth, 0, this.#game.player.frameWidth, this.#game.player.frameHeight,
      -Math.floor(w / 2), -h, w, h,
    );
    ctx.restore();
    drawObjects(true);
    if (this.#layers.foreground) ctx.drawImage(this.#layers.foreground, 0, 0, width, height);
  }
}
