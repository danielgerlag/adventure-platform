import type { World } from '../engine/runtime';

export const backupLimit = 256_000;

/** Prepare a copy of Adventure.save() that the file importer can read. */
export function prepareBackup(serialized: string) {
  const encoder = new TextEncoder();
  let bytes = encoder.encode(serialized).length;
  if (bytes <= backupLimit) return { serialized, omitted: 0 };

  const copy: { world: World } = JSON.parse(serialized);
  const log = copy.world.log;
  const count = log.length;
  while (bytes > backupLimit && log.length) {
    // Adventure.save uses compact JSON. Removing an entry also removes a
    // one-byte comma, except when removing the last entry in the array.
    bytes -= encoder.encode(JSON.stringify(log.shift())).length + (log.length ? 1 : 0);
  }
  if (bytes > backupLimit) return null;
  return { serialized: JSON.stringify(copy), omitted: count - log.length };
}
