import { z } from 'zod';
import { containsPoint } from './navigation.js';

const id = z.string().regex(/^[a-zA-Z][a-zA-Z0-9._-]*$/);
const text = z.string().min(1);
const finite = z.number().finite();
export const pointSchema = z.object({ x: finite, y: finite }).strict();
export type Point = z.infer<typeof pointSchema>;
const valueSchema = z.union([z.boolean(), z.string(), z.number().finite()]);
const conditionSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('state'), key: id, equals: valueSchema }).strict(),
  z.object({ kind: z.literal('item'), item: id, owned: z.boolean() }).strict(),
]);
export type Condition = z.infer<typeof conditionSchema>;
export const verbSchema = z.enum(['walk', 'look', 'interact', 'talk', 'smell', 'taste', 'use']);
export type Verb = z.infer<typeof verbSchema>;
const soundSchema = z.object({ kind: z.literal('sound'), cue: z.enum(['success', 'error', 'click']) }).strict();
const animationSchema = z.object({ kind: z.literal('animate'), duration: z.number().min(0).max(5000) }).strict();
const duration = z.number().min(0).max(30_000);
const shotSchema = z.object({ kind: z.literal('shot'), scene: id, player: pointSchema }).strict();
export const cutsceneStepSchema = z.discriminatedUnion('kind', [
  shotSchema,
  z.object({ kind: z.literal('caption'), text: id, speaker: text.default('Narrator'), duration: duration.default(2500) }).strict(),
  z.object({ kind: z.literal('walk'), to: pointSchema }).strict(),
  z.object({ kind: z.literal('wait'), duration }).strict(),
  z.object({ kind: z.literal('fade'), to: z.union([z.literal(0), z.literal(1)]), duration }).strict(),
  soundSchema,
  animationSchema,
]);
const cutsceneSchema = z.object({
  title: text,
  steps: z.tuple([shotSchema]).rest(cutsceneStepSchema).refine(steps => steps.length <= 100, 'Cutscenes allow at most 100 steps'),
}).strict();
export type Cutscene = z.infer<typeof cutsceneSchema>;
const actionSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('say'), text: id, speaker: text.optional() }).strict(),
  z.object({ kind: z.literal('set'), key: id, value: valueSchema }).strict(),
  z.object({ kind: z.literal('give'), item: id }).strict(),
  z.object({ kind: z.literal('remove'), item: id }).strict(),
  z.object({ kind: z.literal('go'), scene: id }).strict(),
  z.object({ kind: z.literal('dialogue'), dialogue: id }).strict(),
  z.object({ kind: z.literal('end'), text: id }).strict(),
  soundSchema,
  animationSchema,
  z.object({ kind: z.literal('cutscene'), cutscene: id }).strict(),
]);
export type Action = z.infer<typeof actionSchema>;
const triggerSchema = z.discriminatedUnion('verb', [
  z.object({ verb: z.literal('use'), target: id, item: id }).strict(),
  z.object({ verb: z.enum(['look', 'interact', 'talk', 'smell', 'taste']), target: id }).strict(),
]);
export type Intent = z.infer<typeof triggerSchema>
  | { verb: Exclude<Verb, 'walk' | 'use'>; target: null }
  | { verb: 'use'; target: null; item: string };
const ruleSchema = z.object({
  id,
  on: triggerSchema,
  when: z.array(conditionSchema).default([]),
  priority: z.number().int().default(0),
  then: z.array(actionSchema).min(1),
}).strict();
const spriteSchema = z.object({
  src: text,
  x: finite,
  y: finite,
  width: z.number().positive(),
  height: z.number().positive(),
}).strict();
const objectSchema = z.object({
  name: text,
  kind: z.enum(['object', 'actor', 'exit']).default('object'),
  bounds: z.tuple([finite, finite, z.number().positive(), z.number().positive()]),
  approach: pointSchema,
  look: id,
  visibleWhen: z.array(conditionSchema).default([]),
  sprite: spriteSchema.optional(),
}).strict();
const sceneSchema = z.object({
  name: text,
  subtitle: text,
  description: id,
  background: text,
  foreground: text.optional(),
  spawn: pointSchema,
  walkable: z.array(pointSchema).min(3),
  depth: z.object({ farY: finite, nearY: finite, farScale: z.number().positive(), nearScale: z.number().positive() }).strict(),
  objects: z.record(id, objectSchema),
  rules: z.array(ruleSchema),
  lights: z.array(z.object({
    x: finite, y: finite, width: z.number().positive(), height: z.number().positive(),
    color: z.string().regex(/^#[a-fA-F0-9]{6}$/),
    period: z.number().positive(),
    when: z.array(conditionSchema).default([]),
  }).strict()).default([]),
}).strict();
export type Scene = z.infer<typeof sceneSchema>;
export type SceneObject = z.infer<typeof objectSchema>;
export const styleSchema = z.enum(['classic', 'deluxe', 'storybook', 'comic', 'dark', 'modern']);
export const gameSchema = z.object({
  style: styleSchema.optional(),
  formatVersion: z.literal(1),
  id,
  version: z.number().int().positive(),
  title: text,
  subtitle: text,
  description: text,
  intro: text,
  start: id,
  resolution: z.tuple([z.number().int().min(160).max(960), z.number().int().min(100).max(600)]),
  extraVerbs: z.array(z.enum(['smell', 'taste'])).default([]),
  cutscenes: z.record(id, cutsceneSchema).default({}),
  player: z.object({
    name: text,
    sprite: text,
    frameWidth: z.number().int().positive(),
    frameHeight: z.number().int().positive(),
    speed: z.number().positive(),
  }).strict(),
  state: z.record(id, z.object({
    initial: valueSchema,
    values: z.array(valueSchema).min(1),
  }).strict()),
  inventory: z.array(id).default([]),
  items: z.record(id, z.object({ name: text, icon: text, description: id }).strict()),
  text: z.record(id, text),
  fallbacks: z.object({ interact: id, talk: id, use: id, smell: id.optional(), taste: id.optional() }).strict(),
  objectives: z.array(z.object({ id, title: text, when: z.array(conditionSchema).min(1) }).strict()),
  scenes: z.record(id, sceneSchema),
  dialogues: z.record(id, z.object({
    speaker: text,
    prompt: id,
    choices: z.array(z.object({
      id,
      label: text,
      when: z.array(conditionSchema).default([]),
      then: z.array(actionSchema).min(1),
    }).strict()).min(1),
  }).strict()),
}).strict();
export type Game = z.infer<typeof gameSchema>;

export function loadGame(input: unknown): Game {
  const game = gameSchema.parse(input);
  const errors: string[] = [];
  const check = (valid: boolean, message: string) => { if (!valid) errors.push(message); };
  const reference = (collection: object, key: string, context: string) =>
    check(Object.hasOwn(collection, key), `${context}: unknown reference "${key}"`);
  const checkText = (key: string) => reference(game.text, key, 'text');
  const checkConditions = (conditions: Condition[]) => {
    for (const condition of conditions) {
      if (condition.kind === 'item') reference(game.items, condition.item, 'condition item');
      else {
        reference(game.state, condition.key, 'condition state');
        check(game.state[condition.key]?.values.includes(condition.equals) ?? false, `Invalid state value in condition: ${condition.key}`);
      }
    }
  };
  const checkActions = (actions: Action[]) => {
    for (const action of actions) {
      switch (action.kind) {
        case 'say': case 'end': checkText(action.text); break;
        case 'go': reference(game.scenes, action.scene, 'destination'); break;
        case 'dialogue': reference(game.dialogues, action.dialogue, 'dialogue'); break;
        case 'cutscene': reference(game.cutscenes, action.cutscene, 'cutscene'); break;
        case 'give': case 'remove': reference(game.items, action.item, 'action item'); break;
        case 'set':
          check(game.state[action.key]?.values.includes(action.value) ?? false, `Invalid state assignment: ${action.key}`);
          break;
        case 'sound': case 'animate': break;
        default: { const unreachable: never = action; throw new Error(String(unreachable)); }
      }
    }
  };
  reference(game.scenes, game.start, 'start');
  for (const [key, variable] of Object.entries(game.state))
    check(variable.values.includes(variable.initial), `Invalid initial value: ${key}`);
  for (const item of game.inventory) reference(game.items, item, 'initial inventory');
  check(new Set(game.inventory).size === game.inventory.length, 'Duplicate initial inventory items');
  for (const item of Object.values(game.items)) checkText(item.description);
  for (const fallback of Object.values(game.fallbacks)) if (fallback !== undefined) checkText(fallback);
  check(new Set(game.extraVerbs).size === game.extraVerbs.length, 'Duplicate extra verbs');
  for (const verb of game.extraVerbs) check(game.fallbacks[verb] !== undefined, `Missing fallback for enabled verb: ${verb}`);
  for (const objective of game.objectives) checkConditions(objective.when);
  for (const [cutsceneId, cutscene] of Object.entries(game.cutscenes)) {
    let scene: Scene | undefined;
    for (const [index, step] of cutscene.steps.entries()) {
      const context = `cutscene ${cutsceneId} step ${index + 1}`;
      if (step.kind === 'shot') {
        reference(game.scenes, step.scene, context);
        scene = Object.hasOwn(game.scenes, step.scene) ? game.scenes[step.scene] : undefined;
        if (scene) check(containsPoint(scene.walkable, step.player), `Shot outside walkable polygon: ${context}`);
      } else if (step.kind === 'walk' && scene)
        check(containsPoint(scene.walkable, step.to), `Cutscene walk outside walkable polygon: ${context}`);
      else if (step.kind === 'caption') checkText(step.text);
    }
  }
  const [width, height] = game.resolution;
  for (const [sceneId, scene] of Object.entries(game.scenes)) {
    checkText(scene.description);
    check(containsPoint(scene.walkable, scene.spawn), `Spawn outside walkable polygon: ${sceneId}`);
    check(scene.depth.nearY > scene.depth.farY, `Invalid depth range: ${sceneId}`);
    for (const point of scene.walkable)
      check(point.x >= 0 && point.y >= 0 && point.x <= width && point.y <= height, `Walkable polygon outside scene: ${sceneId}`);
    for (const [objectId, object] of Object.entries(scene.objects)) {
      checkText(object.look);
      checkConditions(object.visibleWhen);
      check(containsPoint(scene.walkable, object.approach), `Unreachable approach: ${sceneId}.${objectId}`);
      const [x, y, w, h] = object.bounds;
      check(x >= 0 && y >= 0 && x + w <= width && y + h <= height, `Hotspot outside scene: ${sceneId}.${objectId}`);
    }
    check(new Set(scene.rules.map(rule => rule.id)).size === scene.rules.length, `Duplicate rule IDs: ${sceneId}`);
    for (const rule of scene.rules) {
      reference(scene.objects, rule.on.target, `rule ${rule.id} target`);
      if (rule.on.verb === 'use') reference(game.items, rule.on.item, `rule ${rule.id} item`);
      if (rule.on.verb === 'smell' || rule.on.verb === 'taste')
        check(game.extraVerbs.includes(rule.on.verb), `Rule uses a disabled verb: ${rule.on.verb}`);
      checkConditions(rule.when);
      checkActions(rule.then);
    }
    for (const light of scene.lights) checkConditions(light.when);
  }
  for (const dialogue of Object.values(game.dialogues)) {
    checkText(dialogue.prompt);
    check(new Set(dialogue.choices.map(choice => choice.id)).size === dialogue.choices.length, 'Duplicate dialogue choice IDs');
    for (const choice of dialogue.choices) {
      checkConditions(choice.when);
      checkActions(choice.then);
    }
  }
  if (errors.length) throw new Error(`Invalid game:\n${errors.join('\n')}`);
  return game;
}
