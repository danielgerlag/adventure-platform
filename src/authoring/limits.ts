import { gameSchema } from '../engine/model.js';

export const id = gameSchema.shape.id.max(80)
  .refine(key => !Object.hasOwn(Object.prototype, key), 'Reserved identifier');

export function checkSize(value: unknown, maxBytes: number, label: string): void {
  if (new TextEncoder().encode(JSON.stringify(value)).length > maxBytes)
    throw new Error(`${label} exceeds ${maxBytes} bytes`);
}
