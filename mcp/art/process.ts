import { PNG } from 'pngjs';
import type { Source } from './ingest.js';

export type Processing = Omit<Source, 'png' | 'inboxFile'>;

// Remove only the connected backdrop. Matching highlights inside a closed
// silhouette survive. Mark visited pixels with zero alpha to bound the queue.
function clearBackdrop({ width, height, data }: PNG) {
  if (!data[3]) return;
  const queue = new Uint32Array(width * height);
  let end = 0;
  function add(pixel: number) {
    const i = pixel * 4;
    if (!data[i + 3]) return;
    for (let c = 0; c < 3; c++) if (Math.abs(data[i + c]! - data[c]!) > 24) return;
    data[i + 3] = 0;
    queue[end++] = pixel;
  }
  add(0);
  for (let head = 0; head < end; head++) {
    const p = queue[head]!;
    if (p % width) add(p - 1);
    if (p % width < width - 1) add(p + 1);
    if (p >= width) add(p - width);
    if (p + width < queue.length) add(p + width);
  }
  if (!data.some((v, i) => i % 4 === 3 && v > 0)) throw new Error('Background removal left no visible artwork.');
}

export function prepare(input: PNG, { crop, removeBackground }: Processing) {
  if (crop) {
    const { x, y, width, height } = crop;
    if (x + width > input.width || y + height > input.height) throw new Error('Crop exceeds PNG dimensions.');
    const region = new PNG({ width, height });
    PNG.bitblt(input, region, x, y, width, height, 0, 0);
    input = region;
  }
  if (removeBackground) clearBackdrop(input);
  return input;
}

// Quantize after resizing so the work is bounded by the game's resolution.
export function matchPalette({ data }: PNG, palette: string[]) {
  const colors = palette.map(hex => Buffer.from(hex.slice(1), 'hex'));
  for (let i = 0; i < data.length; i += 4) {
    if (!data[i + 3]) continue;
    let best = colors[0]!, distance = Infinity;
    for (const color of colors) {
      const d = (data[i]! - color[0]!) ** 2 + (data[i + 1]! - color[1]!) ** 2 + (data[i + 2]! - color[2]!) ** 2;
      if (d < distance) { distance = d; best = color; }
    }
    best.copy(data, i);
  }
}
