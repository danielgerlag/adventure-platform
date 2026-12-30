import { z } from 'zod';
import { cutsceneStepSchema, gameSchema, loadGame, type Game, type Scene, type SceneObject } from '../engine/model.js';
import { id, checkSize } from './limits.js';

export { runWalkthrough, walkthroughSchema } from './walkthrough.js';

// Reuse the engine's data shapes. References may point to another edit later in the batch.
const fields = gameSchema.shape;
const text = fields.title.max(4096);
const scene = fields.scenes.valueType;
const object = scene.shape.objects.valueType;
const room = { name: text, subtitle: text, description: id };
const rule = scene.shape.rules.element;
const dialogue = fields.dialogues.valueType;
const choice = dialogue.shape.choices.element;
const actions = rule.shape.then.max(64);
// The MCP SDK advertises tuples as Draft 7 items arrays. Hosts expecting a
// single items schema can drop the entire edit tool. Keep the engine tuples
// as the final check for positive dimensions and the required opening shot.
const cutscene = fields.cutscenes.unwrap().valueType;
const steps: z.ZodType<z.input<typeof cutsceneStepSchema>[]> = z.array(cutsceneStepSchema)
  .min(1).max(100).describe('Start with a shot, then add any supported steps.');
const editCutscene = cutscene.extend({ steps: steps.pipe(cutscene.shape.steps) });
const editObject = object.extend({
  bounds: z.array(z.number()).length(4)
    .describe('[x, y, width, height] with positive width and height.').pipe(object.shape.bounds),
});

const operation = z.discriminatedUnion('op', [
  z.strictObject({
    op: z.literal('set_metadata'), title: text.optional(), subtitle: text.optional(),
    description: text.optional(), intro: text.optional(), start: id.optional(),
    playerName: text.optional(), fallbacks: fields.fallbacks.partial().optional(),
    extraVerbs: fields.extraVerbs.unwrap().max(2).optional(),
  }),
  z.strictObject({ op: z.literal('set_text'), key: id, value: text }),
  z.strictObject({ op: z.literal('put_state'), key: id, ...fields.state.valueType.shape }),
  z.strictObject({ op: z.literal('set_inventory'), inventory: z.array(id).max(100) }),
  z.strictObject({ op: z.literal('put_item'), id, item: fields.items.valueType }),
  z.strictObject({ op: z.literal('put_dialogue'), id, dialogue: dialogue.extend({
    choices: z.array(choice.extend({ id, then: actions })).min(1).max(64),
  }) }),
  z.strictObject({ op: z.literal('put_cutscene'), id, cutscene: editCutscene }),
  z.strictObject({ op: z.literal('put_objective'), objective: fields.objectives.element.extend({ id }) }),
  z.strictObject({ op: z.literal('put_rule'), scene: id, rule: rule.extend({ id, then: actions }) }),
  z.strictObject({ op: z.literal('put_object'), scene: id, id, object: editObject }),
  z.strictObject({ op: z.literal('add_room'), id, kit: id, ...room })
    .describe('Copy the kit layout and artwork into a new empty scene. Supply a text key as description.'),
  z.strictObject({
    op: z.literal('place_object'), scene: id, id, kit: id, slot: id, name: text, look: id,
    sprite: text.optional(), visibleWhen: object.shape.visibleWhen,
  }).describe('Use a named slot from the matching scene kit. Override its sprite with an asset path if desired.'),
  z.strictObject({
    op: z.literal('update_room'), scene: id,
    changes: scene.omit({ objects: true, rules: true }).partial().extend({
      foreground: scene.shape.foreground.unwrap().nullish().describe('Use null to remove the foreground layer.'),
      // Unwrap the game default so omitting lights preserves the room’s existing lights.
      lights: scene.shape.lights.unwrap().optional().describe('Replace the lights. Use [] to clear them.'),
    }),
  }),
  z.strictObject({
    op: z.literal('remove'), id,
    collection: z.enum(['state', 'items', 'dialogues', 'text', 'objectives', 'scenes', 'cutscenes']),
  }),
  z.strictObject({ op: z.literal('remove_object'), scene: id, id }),
  z.strictObject({ op: z.literal('remove_rule'), scene: id, id }),
]);

export const operationsSchema = z.array(operation).min(1).max(100)
  .describe('Edits in order. put operations insert or replace by ID. References are checked at the end.');

function lookup<T>(map: Record<string, T>, key: string, kind: string): T {
  const entry = map[key];
  if (!Object.hasOwn(map, key) || !entry) throw new Error(`Unknown ${kind}: ${key}`);
  return entry;
}

function upsert<T extends { id: string }>(entries: T[], value: T): void {
  const index = entries.findIndex(entry => entry.id === value.id);
  if (index === -1) entries.push(value);
  else entries[index] = value;
}

function remove(entries: { id: string }[] | Record<string, unknown>, key: string): void {
  if (Array.isArray(entries)) {
    const index = entries.findIndex(entry => entry.id === key);
    if (index < 0) throw new Error(`Unknown ID: ${key}`);
    entries.splice(index, 1);
  } else {
    if (!Object.hasOwn(entries, key)) throw new Error(`Unknown key: ${key}`);
    delete entries[key];
  }
}

function edit(game: Game, change: z.infer<typeof operation>, kits: Record<string, Scene>): void {
  const getScene = (key: string) => lookup(game.scenes, key, 'scene');
  switch (change.op) {
    case 'set_metadata': {
      const { op, playerName, fallbacks, ...metadata } = change;
      Object.assign(game, metadata);
      if (playerName) game.player.name = playerName;
      Object.assign(game.fallbacks, fallbacks);
      break;
    }
    case 'set_text': game.text[change.key] = change.value; break;
    case 'put_state': game.state[change.key] = { initial: change.initial, values: change.values }; break;
    case 'set_inventory': game.inventory = change.inventory; break;
    case 'put_item': game.items[change.id] = change.item; break;
    case 'put_dialogue': game.dialogues[change.id] = change.dialogue; break;
    case 'put_cutscene': game.cutscenes[change.id] = change.cutscene; break;
    case 'put_objective': upsert(game.objectives, change.objective); break;
    case 'put_rule': upsert(getScene(change.scene).rules, change.rule); break;
    case 'put_object': getScene(change.scene).objects[change.id] = change.object; break;
    case 'add_room': {
      if (Object.hasOwn(game.scenes, change.id)) throw new Error(`Scene already exists: ${change.id}`);
      const { id, kit, name, subtitle, description } = change;
      const layout = lookup(kits, kit, 'scene kit');
      game.scenes[id] = { ...layout, name, subtitle, description, objects: {}, rules: [], lights: [] };
      break;
    }
    case 'place_object': {
      const destination = getScene(change.scene);
      const kit = lookup(kits, change.kit, 'scene kit');
      const themed = /^art\/[a-z-]+-v1-background-([a-z]+)\.svg$/.exec(destination.background);
      if (destination.background !== kit.background && (!themed || kit.background !== 'art/' + themed[1] + '.svg'))
        throw new Error('Choose a kit matching the room background');
      const slot = lookup(kit.objects, change.slot, 'placement slot');
      const [x, y, width, height] = slot.bounds;
      const sprite = change.sprite ? { src: change.sprite, x, y, width, height } : slot.sprite;
      destination.objects[change.id] = {
        ...slot, name: change.name, look: change.look, visibleWhen: change.visibleWhen, sprite,
      };
      break;
    }
    case 'update_room': {
      const destination = getScene(change.scene);
      const { foreground, ...patch } = change.changes;
      Object.assign(destination, patch);
      if (foreground === null) delete destination.foreground;
      else if (foreground !== undefined) destination.foreground = foreground;
      break;
    }
    case 'remove': remove(game[change.collection], change.id); break;
    case 'remove_object': remove(getScene(change.scene).objects, change.id); break;
    case 'remove_rule': remove(getScene(change.scene).rules, change.id); break;
  }
}

// The later button intercepts every pointer click on the earlier one. Check only
// new, permanent duplicates, after the batch has finished replacing objects.
function checkHotspots(sceneId: string, room: Scene, before?: Scene): void {
  const fixedBounds = (object?: SceneObject) => object && !object.visibleWhen?.length ? object.bounds.join(',') : undefined;
  const occupied = new Map<string, string>();
  for (const [id, object] of Object.entries(room.objects)) {
    const bounds = fixedBounds(object);
    if (!bounds) continue;
    const other = occupied.get(bounds);
    if (other && (fixedBounds(before?.objects[other]) !== bounds || fixedBounds(before?.objects[id]) !== bounds))
      throw new Error(`Scene ${sceneId}: ${other} and ${id} cover the same hotspot. Reuse the existing ID, choose a different slot or set visibleWhen.`);
    occupied.set(bounds, id);
  }
}

/** No mutation of the base revision or trusted templates, including when a batch fails. */
export function applyEdits(game: Game, operations: unknown, kits: Record<string, Scene> = {}): Game {
  checkSize(operations, 128 * 1024, 'Edit batch');
  const changes = operationsSchema.parse(operations);
  const draft = structuredClone(game);
  for (const [index, change] of changes.entries()) {
    try { edit(draft, change, kits); }
    catch (error) {
      throw new Error(`Edit ${index + 1} (${change.op}): ${error instanceof Error ? error.message : error}`);
    }
  }
  return validateDraft(draft, game);
}

export function validateDraft(draft: Game, game: Game): Game {
  checkSize(draft, 256 * 1024, 'Game');
  for (const [key, scene] of Object.entries(draft.scenes)) {
    // The player constructs a visibility graph over polygon vertices.
    if (scene.walkable.length > 32) throw new Error(`Scene ${key} exceeds 32 walkable vertices`);
    if (scene.rules.length > 256) throw new Error(`Scene ${key} exceeds 256 rules`);
    if (Object.keys(scene.objects).length > 100) throw new Error(`Scene ${key} exceeds 100 objects`);
    checkHotspots(key, scene, game.scenes[key]);
  }
  return loadGame(draft);
}
