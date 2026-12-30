import { Buffer } from 'node:buffer';
import { expect, it } from 'vitest';
import { Adventure } from '../src/engine/runtime';
import { prepareBackup } from '../src/player/backup';
import { example } from './fixtures';

it('accepts exactly 256 KB and can omit the last entry if necessary', () => {
  const game = structuredClone(example);
  game.text.enter = '花';
  const remaining = 256_000 - Buffer.byteLength(new Adventure(game).save());
  game.text.enter += 'x'.repeat(remaining);
  const exact = new Adventure(game).save();
  expect(Buffer.byteLength(exact)).toBe(256_000);
  expect(prepareBackup(exact)).toEqual({ serialized: exact, omitted: 0 });
  game.text.enter += 'x';
  const backup = prepareBackup(new Adventure(game).save());
  expect(backup?.omitted).toBe(1);
  const restored = new Adventure(game);
  restored.restore(backup!.serialized);
  expect(restored.world.log).toEqual([]);
});

it('refuses an oversized puzzle state even after removing all journal entries', () => {
  const game = structuredClone(example);
  const initial = 'x'.repeat(256_000);
  game.state.large = { initial, values: [initial] };
  expect(prepareBackup(new Adventure(game).save())).toBeNull();
});
