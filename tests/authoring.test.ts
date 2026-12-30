import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { applyEdits, operationsSchema, runWalkthrough, walkthroughSchema } from '../src/authoring';
import { demo, example } from './fixtures';

const water = { verb: 'use', item: 'rain', target: 'flower' };
const gate = { verb: 'interact', target: 'gate' };
const talk = { verb: 'talk', target: 'flower' };
const kits = { ...example.scenes, ...demo.scenes };

describe('structured authoring', () => {
  it('describes both tool inputs in JSON Schema', () => {
    for (const schema of [operationsSchema, walkthroughSchema]) {
      const input = z.toJSONSchema(schema, { io: 'input', target: 'draft-7' });
      expect(input).toMatchObject({ type: 'array', minItems: 1 });
      expect(input.maxItems).toBeDefined();
    }
  });

  it('keeps tuple constraints and caption defaults behind the portable edit schema', () => {
    const shot = { kind: 'shot', scene: 'garden', player: example.scenes.garden!.spawn };
    const caption = { kind: 'caption', text: 'gate' };
    const scene = (steps: unknown[]) => ({ op: 'put_cutscene', id: 'arrival', cutscene: { title: 'Arrival', steps } });
    const flower = example.scenes.garden!.objects.flower!;
    const object = (bounds: number[]) => ({ op: 'put_object', scene: 'garden', id: 'flower', object: { ...flower, bounds } });
    const edited = applyEdits(example, [scene([shot, caption]), object(flower.bounds)]);
    expect(edited.cutscenes.arrival?.steps[1]).toMatchObject({ speaker: 'Narrator', duration: 2500 });
    for (const invalid of [scene([caption]), scene([]), object([1, 2, 3]), object([1, 2, 0, 4]), object([1, 2, 3, -4])])
      expect(operationsSchema.safeParse([invalid]).success).toBe(false);
  });

  it('edits a puzzle, adds an objective and accepts forward references within a batch', () => {
    const blessed = { kind: 'state', key: 'blessed', equals: true };
    const game = applyEdits(example, [
      { op: 'set_metadata', title: 'A Blessing', playerName: 'Florist' },
      { op: 'put_rule', scene: 'garden', rule: {
        id: 'leave-garden', on: gate, when: [blessed], then: [{ kind: 'end', text: 'newEnd' }],
      } },
      { op: 'put_rule', scene: 'garden', rule: {
        id: 'blessing', on: talk, when: [{ kind: 'state', key: 'bloomed', equals: true }],
        then: [{ kind: 'set', key: 'blessed', value: true }],
      } },
      { op: 'put_objective', objective: { id: 'ask', title: 'Get a blessing', when: [blessed] } },
      { op: 'put_state', key: 'blessed', initial: false, values: [false, true] },
      { op: 'set_text', key: 'newEnd', value: 'The moonflower releases you.' },
    ]);
    expect(game.title).toBe('A Blessing');
    expect(game.player.name).toBe('Florist');
    expect(example.player.name).toBe('Gardener');
    expect(game.objectives).toHaveLength(2);
    expect(runWalkthrough(game, [
      { ...water, expect: { inventory: [], state: { bloomed: true } } },
      { ...gate, expect: { ending: null } },
      { ...talk, expect: { rule: 'blessing', state: { blessed: true } } },
      { ...gate, expect: { ending: 'newEnd' } },
    ])).toMatchObject({ passed: true, step: 4, ending: 'newEnd' });
  });

  it('rejects dangling references without changing the source', () => {
    const before = structuredClone(example);
    expect(() => applyEdits(example, [
      { op: 'set_text', key: 'flower', value: 'A rose' },
      { op: 'remove_object', scene: 'garden', id: 'gate' },
    ])).toThrow(/unknown reference "gate"/);
    expect(example).toEqual(before);
    const copy = applyEdits(example, [
      { op: 'remove_object', scene: 'garden', id: 'gate' },
      { op: 'remove_rule', scene: 'garden', id: 'gate-closed' },
      { op: 'remove_rule', scene: 'garden', id: 'leave-garden' },
      { op: 'remove', collection: 'text', id: 'gate' },
    ]);
    expect(copy.scenes.garden?.objects.gate).toBeUndefined();
    expect(copy.text.gate).toBeUndefined();
  });

  it('builds a second room using only geometry and art from the template', () => {
    const game = applyEdits(example, [
      { op: 'add_room', id: 'office', kit: 'concourse', name: 'Office', subtitle: 'After hours', description: 'enter' },
      { op: 'place_object', scene: 'office', id: 'guard', kit: 'concourse', slot: 'clerk', name: 'Guard', look: 'quiet' },
      { op: 'put_rule', scene: 'garden', rule: {
        id: 'leave-garden', on: gate, priority: 5, then: [{ kind: 'go', scene: 'office' }],
      } },
      { op: 'put_rule', scene: 'office', rule: {
        id: 'speak', on: { verb: 'talk', target: 'guard' }, then: [{ kind: 'dialogue', dialogue: 'access' }],
      } },
      { op: 'put_dialogue', id: 'access', dialogue: {
        speaker: 'Guard', prompt: 'gate',
        choices: [{ id: 'yes', label: 'Yes', then: [{ kind: 'end', text: 'end' }] }],
      } },
    ], kits);
    const office = game.scenes.office;
    expect(Object.keys(office?.objects ?? {})).toEqual(['guard']);
    expect(office?.objects.guard?.sprite?.src).toBe('art/pip.svg');
    expect(office?.lights).toEqual([]);
    expect(office?.objects.guard?.bounds).not.toBe(demo.scenes.concourse?.objects.clerk?.bounds);
    expect(runWalkthrough(game, [
      { ...gate, expect: { scene: 'office' } },
      { verb: 'talk', target: 'guard', expect: { dialogue: 'access' } },
      { verb: 'choose', choice: 'yes', expect: { ending: 'end' } },
    ]).passed).toBe(true);
  });

  it('can remove old foreground artwork and dependent lights without mutating the source room', () => {
    const dock = demo.scenes.dock!;
    const changed = applyEdits(demo, [
      { op: 'update_room', scene: 'dock', changes: { foreground: null, lights: [] } },
    ]);
    expect(changed.scenes.dock?.foreground).toBeUndefined();
    expect(changed.scenes.dock?.lights).toEqual([]);
    expect(dock.foreground).toBe('art/dock-front.svg');
    expect(dock.lights).toHaveLength(2);
  });

  it('preserves unspecified room layers and checks light conditions against the final state', () => {
    const renamed = applyEdits(demo, [{ op: 'update_room', scene: 'dock', changes: { name: 'Terminal' } }]);
    expect(renamed.scenes.dock?.lights).toEqual(demo.scenes.dock?.lights);
    expect(renamed.scenes.dock?.foreground).toBe(demo.scenes.dock?.foreground);
    const light = { x: 3, y: 10, width: 4, height: 4, color: '#ff0099', period: 500,
      when: [{ kind: 'state', key: 'flash', equals: true }] };
    const edit = { op: 'update_room', scene: 'garden', changes: { lights: [light] } };
    expect(() => applyEdits(example, [edit])).toThrow(/condition state.*flash/);
    const lit = applyEdits(example, [edit, { op: 'put_state', key: 'flash', initial: false, values: [false, true] }]);
    expect(lit.scenes.garden?.lights).toEqual([light]);
  });

  it('rejects placing a second always-visible hotspot over the same kit slot', () => {
    const cover = { op: 'place_object', scene: 'garden', kit: 'garden', slot: 'gate',
      id: 'door', name: 'New door', look: 'gate' };
    expect(() => applyEdits(example, [cover], kits)).toThrow(/garden.*gate.*door/);
    const renamed = applyEdits(example, [{ ...cover, id: 'gate' }], kits);
    expect(renamed.scenes.garden?.objects.gate?.name).toBe('New door');
  });

  it('does not block unrelated edits to earlier games with coincident hotspots', () => {
    const legacy = structuredClone(example);
    const garden = legacy.scenes.garden!;
    garden.objects.door = structuredClone(garden.objects.gate!);
    const renamed = applyEdits(legacy, [{ op: 'set_metadata', title: 'The old house' }]);
    expect(renamed.title).toBe('The old house');
  });

  it('allows a slot to change hands or use mutually exclusive visibility conditions', () => {
    const place = { op: 'place_object', scene: 'garden', kit: 'garden', slot: 'gate',
      name: 'New door', look: 'gate' };
    const swap = applyEdits(example, [
      { ...place, id: 'gate', visibleWhen: [{ kind: 'state', key: 'bloomed', equals: false }] },
      { ...place, id: 'door', visibleWhen: [{ kind: 'state', key: 'bloomed', equals: true }] },
    ], kits);
    expect(swap.scenes.garden?.objects.door).toBeDefined();
    const replacement = applyEdits(example, [
      { ...place, id: 'door' }, { op: 'remove_object', scene: 'garden', id: 'gate' },
      { op: 'remove_rule', scene: 'garden', id: 'gate-closed' },
      { op: 'remove_rule', scene: 'garden', id: 'leave-garden' },
    ], kits);
    expect(replacement.scenes.garden?.objects.gate).toBeUndefined();
  });

  it('bounds the batch and rejects misspelled edits, unsafe IDs and unknown kits', () => {
    const edit = { op: 'set_text', key: 'gate', value: 'Open' };
    expect(() => applyEdits(example, [])).toThrow();
    expect(() => applyEdits(example, Array(101).fill(edit))).toThrow();
    expect(() => applyEdits(example, [{ ...edit, extra: true }])).toThrow();
    expect(() => applyEdits(example, [{ ...edit, key: 'constructor' }])).toThrow();
    expect(() => applyEdits(example, [{ ...edit, value: 'a'.repeat(150000) }])).toThrow(/bytes/);
    expect(() => applyEdits(example, [
      { op: 'update_room', scene: 'garden', changes: { walkable: Array(33).fill({ x: 1, y: 1 }) } },
    ])).toThrow(/vertices/);
    expect(() => applyEdits(example, [
      { op: 'place_object', scene: 'garden', kit: 'dock', slot: 'locker', id: 'lock', name: 'Lock', look: 'gate' },
    ], kits)).toThrow(/Edit 1.*matching/);
  });
});

describe('headless walkthroughs', () => {
  it('reports the first failed condition and its rule trace', () => {
    const result = runWalkthrough(example, [{ ...gate, expect: { ending: 'end' } }, water]);
    expect(result).toMatchObject({
      passed: false, step: 1, outcomes: ['Matched gate-closed'], error: 'ending: expected "end", got null',
      trace: { candidates: expect.arrayContaining([expect.objectContaining({ id: 'leave-garden', passed: false })]) },
    });
  });

  it('does not report a previous step’s trace on precondition failures', () => {
    expect(runWalkthrough(example, [water, water])).toMatchObject({
      passed: false, step: 2, outcomes: ['Matched water-flower'], error: 'You do not own rain.', trace: null,
    });
  });

  it('supports leaving a dialogue and rejects malformed or unbounded inputs', () => {
    expect(runWalkthrough(demo, [
      { verb: 'interact', target: 'concourse' }, { verb: 'talk', target: 'clerk' },
      { verb: 'leave', expect: { dialogue: null } },
    ]).passed).toBe(true);
    expect(() => runWalkthrough(example, [{ verb: 'use', target: 'flower' }])).toThrow();
    expect(() => runWalkthrough(example, Array(129).fill(water))).toThrow();
  });
});
