import type { Message } from '../../src/index.js';

// Count wire bytes including the outer JSON string. Keep puzzle state intact,
// dropping the oldest journal entries only for unusually long histories.
function fitJournal(save: string): string {
  const encoder = new TextEncoder();
  const size = (s: string) => encoder.encode(JSON.stringify(s)).length;
  let excess = size(save) - 384_000;
  if (excess <= 0) return save;
  const data = JSON.parse(save);
  const log: Message[] = data.world.log;
  while (excess > 0 && log.length) {
    const entry = log.shift();
    excess -= size(JSON.stringify(entry)) - 2;
  }
  return JSON.stringify(data);
}

// mountPlayer serializes callbacks. If an acknowledgement was lost, replay the
// identical write first. The server rejects a different save at that sequence.
export function checkpoints(sequence: number, send: (save: string, next: number) => Promise<void>) {
  let pending: string | undefined;
  async function write(save: string) {
    pending = save;
    await send(save, sequence + 1);
    sequence++;
    pending = undefined;
  }
  return async (serialized: string) => {
    const next = fitJournal(serialized);
    if (pending && pending !== next) await write(pending);
    await write(next);
  };
}
