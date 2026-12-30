import { z } from 'zod';
import { gameSchema, type Game } from '../engine/model.js';
import { Adventure, type RuleTrace, type World } from '../engine/runtime.js';
import { checkSize, id } from './limits.js';

const expect = z.strictObject({
  scene: id.optional(),
  dialogue: id.nullable().optional(),
  ending: id.nullable().optional().describe('Expected ending text ID, or null if still playing'),
  rule: id.optional(),
  inventory: z.array(id).max(100).optional().describe('All owned item IDs in any order'),
  state: z.record(id, gameSchema.shape.state.valueType.shape.initial).optional(),
}).optional();

export const walkthroughSchema = z.array(z.discriminatedUnion('verb', [
  z.strictObject({ verb: z.enum(['look', 'talk', 'interact', 'smell', 'taste']), target: id.nullable(), expect }),
  z.strictObject({ verb: z.literal('use'), item: id, target: id.nullable(), expect }),
  z.strictObject({ verb: z.literal('choose'), choice: id, expect }),
  z.strictObject({ verb: z.literal('leave'), expect }),
])).min(1).max(128).describe('Start at the beginning. Add expect to verify outcomes, including the final ending.');

function check(expected: z.infer<typeof expect>, world: World, trace: RuleTrace | null): void {
  if (!expected) return;
  const assert = (label: string, wanted: unknown, actual: unknown) => {
    if (wanted !== undefined && wanted !== actual)
      throw new Error(`${label}: expected ${JSON.stringify(wanted)}, got ${JSON.stringify(actual)}`);
  };
  assert('scene', expected.scene, world.scene);
  assert('dialogue', expected.dialogue, world.dialogue);
  assert('ending', expected.ending, world.ending);
  if (expected.rule) assert('rule', `Matched ${expected.rule}`, trace?.outcome ?? null);
  for (const [key, value] of Object.entries(expected.state ?? {}))
    assert(`state.${key}`, value, world.variables[key]);
  if (expected.inventory) {
    const wanted = [...expected.inventory].sort();
    const actual = [...world.inventory].sort();
    if (wanted.length !== actual.length || wanted.some((item, index) => item !== actual[index]))
      throw new Error(`inventory: expected ${JSON.stringify(wanted)}, got ${JSON.stringify(actual)}`);
  }
}

function execute(adventure: Adventure, step: z.infer<typeof walkthroughSchema>[number]): void {
  // Precondition errors can happen before the engine sets the next trace.
  adventure.trace = null;
  if (step.verb === 'choose') adventure.choose(step.choice);
  else if (step.verb === 'leave') {
    if (!adventure.world.dialogue) throw new Error('No active dialogue');
    adventure.leaveDialogue();
  } else adventure.interact(step);
}

/** Replay engine interactions without browser animation. Report only the first failure and its rule checks. */
export function runWalkthrough(game: Game, steps: unknown) {
  checkSize(steps, 128 * 1024, 'Walkthrough');
  const script = walkthroughSchema.parse(steps);
  const adventure = new Adventure(game);
  const outcomes: string[] = [];
  for (const [index, step] of script.entries()) {
    try {
      execute(adventure, step);
      outcomes.push(adventure.trace?.outcome ?? 'Left dialogue');
      check(step.expect, adventure.world, adventure.trace);
    } catch (error) {
      const { scene, ending } = adventure.world;
      return {
        passed: false as const, step: index + 1, outcomes, scene, ending, trace: adventure.trace,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }
  const { scene, ending } = adventure.world;
  return { passed: true as const, step: script.length, outcomes, scene, ending };
}
