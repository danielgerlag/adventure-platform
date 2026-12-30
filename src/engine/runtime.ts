import { z } from 'zod';
import { pointSchema, type Action, type Condition, type Game, type Intent, type Point, type Scene } from './model.js';
import { containsPoint } from './navigation.js';

const messageSchema = z.object({ text: z.string(), speaker: z.string() }).strict();
const stateSchema = z.object({
  scene: z.string(),
  position: pointSchema,
  variables: z.record(z.string(), z.union([z.boolean(), z.string(), z.number().finite()])),
  inventory: z.array(z.string()),
  visited: z.array(z.string()),
  dialogue: z.string().nullable(),
  ending: z.string().nullable(),
  log: z.array(messageSchema).max(100),
}).strict();
export type World = z.infer<typeof stateSchema>;
export type Message = z.infer<typeof messageSchema>;
export type Effect = Extract<Action, { kind: 'sound' | 'animate' | 'cutscene' }>;
export interface RuleTrace {
  intent: string;
  candidates: { id: string; priority: number; checks: { condition: Condition; passed: boolean }[]; passed: boolean }[];
  outcome: string;
}
const saveSchema = z.object({
  format: z.literal('wayfarer-save'),
  formatVersion: z.literal(1),
  game: z.string(),
  gameVersion: z.number().int(),
  world: stateSchema,
}).strict();

export function matches(conditions: Condition[], world: World): boolean {
  return conditions.every(condition => condition.kind === 'state'
    ? world.variables[condition.key] === condition.equals
    : world.inventory.includes(condition.item) === condition.owned);
}

export class Adventure {
  readonly game: Game;
  #world: World;
  trace: RuleTrace | null = null;

  constructor(game: Game) {
    this.game = game;
    const scene = game.scenes[game.start];
    if (!scene) throw new Error(`Unknown starting scene: ${game.start}`);
    this.#world = {
      scene: game.start,
      position: { ...scene.spawn },
      variables: Object.fromEntries(Object.entries(game.state).map(([key, value]) => [key, value.initial])),
      inventory: [...game.inventory],
      visited: [game.start],
      dialogue: null,
      ending: null,
      log: [{ speaker: 'Narrator', text: this.text(scene.description) }],
    };
  }

  get world(): World { return structuredClone(this.#world); }
  get scene(): Scene {
    const scene = this.game.scenes[this.#world.scene];
    if (!scene) throw new Error(`Unknown scene: ${this.#world.scene}`);
    return scene;
  }
  text(key: string): string {
    const value = this.game.text[key];
    if (value === undefined) throw new Error(`Unknown text: ${key}`);
    return value;
  }
  private requireSceneInput(): void {
    if (this.#world.ending) throw new Error('This adventure has ended. Restore a save or restart.');
    if (this.#world.dialogue) throw new Error('Finish the conversation before interacting.');
  }

  move({ x, y }: Point): void {
    this.requireSceneInput();
    // A caller may supply a richer point object. Only coordinates belong in a portable save.
    const position = pointSchema.parse({ x, y });
    if (!containsPoint(this.scene.walkable, position)) throw new Error('Cannot move outside the walkable area.');
    this.#world.position = position;
  }

  interact(intent: Intent): Effect[] {
    this.requireSceneInput();
    if ((intent.verb === 'smell' || intent.verb === 'taste') && !this.game.extraVerbs.includes(intent.verb))
      throw new Error(`This game does not enable the ${intent.verb} action.`);
    const object = intent.target === null ? undefined : this.scene.objects[intent.target];
    if (intent.target !== null && (!object || !matches(object.visibleWhen, this.#world))) throw new Error(`Unavailable target: ${intent.target}`);
    if (intent.verb === 'use' && !this.#world.inventory.includes(intent.item)) throw new Error(`You do not own ${intent.item}.`);
    const rules = this.scene.rules.filter(rule => rule.on.target === intent.target
      && rule.on.verb === intent.verb
      && (rule.on.verb !== 'use' || (intent.verb === 'use' && rule.on.item === intent.item)));
    this.trace = {
      intent: `${intent.verb}${intent.verb === 'use' ? ` ${intent.item} on` : ''} ${intent.target ?? '(scene)'}`,
      candidates: rules.map(rule => ({
        id: rule.id,
        priority: rule.priority,
        checks: rule.when.map(condition => ({ condition, passed: matches([condition], this.#world) })),
        passed: matches(rule.when, this.#world),
      })),
      outcome: '',
    };
    const eligible = rules.filter(rule => matches(rule.when, this.#world)).sort((a, b) => b.priority - a.priority);
    const winner = eligible[0];
    if (winner && eligible[1]?.priority === winner.priority) {
      this.trace.outcome = 'Ambiguous rules: no changes applied.';
      throw new Error(`Ambiguous rules for ${intent.target}: ${eligible.filter(rule => rule.priority === winner.priority).map(rule => rule.id).join(', ')}`);
    }
    if (winner) {
      this.trace.outcome = `Matched ${winner.id}`;
      return this.apply(winner.then);
    }
    const fallback = intent.verb === 'look' ? (object?.look ?? this.scene.description) : this.game.fallbacks[intent.verb];
    if (fallback === undefined) throw new Error(`Missing fallback for ${intent.verb}.`);
    this.trace.outcome = `Fallback: ${fallback}`;
    return this.apply([{ kind: 'say', text: fallback }]);
  }

  choose(choiceId: string): Effect[] {
    const dialogueId = this.#world.dialogue;
    const dialogue = dialogueId ? this.game.dialogues[dialogueId] : undefined;
    const choice = dialogue?.choices.find(candidate => candidate.id === choiceId);
    if (!choice || !matches(choice.when, this.#world)) throw new Error(`Unavailable dialogue choice: ${choiceId}`);
    this.trace = { intent: `dialogue ${dialogueId}: ${choiceId}`, candidates: [], outcome: `Selected ${choiceId}` };
    return this.apply(choice.then, true);
  }

  leaveDialogue(): void { this.#world.dialogue = null; }

  private apply(actions: Action[], closeDialogue = false): Effect[] {
    const next = this.world;
    if (closeDialogue) next.dialogue = null;
    const effects: Effect[] = [];
    const say = (key: string, speaker = 'Narrator') => next.log.push({ text: this.text(key), speaker });
    for (const action of actions) {
      switch (action.kind) {
        case 'say': say(action.text, action.speaker); break;
        case 'set': next.variables[action.key] = action.value; break;
        case 'give':
          if (next.inventory.includes(action.item)) throw new Error(`Cannot give an already-owned item: ${action.item}`);
          next.inventory.push(action.item);
          break;
        case 'remove':
          if (!next.inventory.includes(action.item)) throw new Error(`Cannot remove an unowned item: ${action.item}`);
          next.inventory = next.inventory.filter(item => item !== action.item);
          break;
        case 'go': {
          const scene = this.game.scenes[action.scene];
          if (!scene) throw new Error(`Unknown destination: ${action.scene}`);
          next.scene = action.scene;
          next.position = { ...scene.spawn };
          next.dialogue = null;
          if (!next.visited.includes(action.scene)) next.visited.push(action.scene);
          say(scene.description);
          break;
        }
        case 'dialogue': {
          const dialogue = this.game.dialogues[action.dialogue];
          if (!dialogue) throw new Error(`Unknown dialogue: ${action.dialogue}`);
          next.dialogue = action.dialogue;
          say(dialogue.prompt, dialogue.speaker);
          break;
        }
        case 'end': next.ending = action.text; say(action.text); break;
        case 'cutscene':
          if (!Object.hasOwn(this.game.cutscenes, action.cutscene)) throw new Error(`Unknown cutscene: ${action.cutscene}`);
          effects.push(action);
          break;
        case 'sound': case 'animate': effects.push(action); break;
        default: { const unreachable: never = action; throw new Error(String(unreachable)); }
      }
    }
    next.log = next.log.slice(-100);
    this.#world = next;
    return effects;
  }

  save(): string {
    return JSON.stringify({
      format: 'wayfarer-save',
      formatVersion: 1,
      game: this.game.id,
      gameVersion: this.game.version,
      world: this.#world,
    });
  }

  restore(serialized: string): void {
    const save = saveSchema.parse(JSON.parse(serialized));
    if (save.game !== this.game.id || save.gameVersion !== this.game.version)
      throw new Error('This save belongs to another game or an incompatible game version.');
    const world = save.world;
    const scene = Object.hasOwn(this.game.scenes, world.scene) ? this.game.scenes[world.scene] : undefined;
    if (!scene || !containsPoint(scene.walkable, world.position)) throw new Error('Save contains an invalid scene or actor position.');
    const keys = Object.keys(this.game.state);
    if (Object.keys(world.variables).length !== keys.length || keys.some(key => {
      const value = world.variables[key];
      return value === undefined || !this.game.state[key]?.values.includes(value);
    }))
      throw new Error('Save contains invalid game-state values.');
    if (new Set(world.inventory).size !== world.inventory.length || world.inventory.some(item => !Object.hasOwn(this.game.items, item)))
      throw new Error('Save contains invalid inventory.');
    if (new Set(world.visited).size !== world.visited.length || !world.visited.includes(world.scene) || world.visited.some(id => !Object.hasOwn(this.game.scenes, id)))
      throw new Error('Save contains invalid visited scenes.');
    if (world.dialogue !== null && !Object.hasOwn(this.game.dialogues, world.dialogue)) throw new Error('Save contains an unknown dialogue.');
    if (world.ending !== null && !Object.hasOwn(this.game.text, world.ending)) throw new Error('Save contains an unknown ending.');
    this.#world = world;
    this.trace = null;
  }
}
