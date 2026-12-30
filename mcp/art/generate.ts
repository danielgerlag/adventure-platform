import { PNG } from 'pngjs';
import { matchPalette, prepare, type Processing } from './process.js';

export const maxPNG = 8 * 1024 * 1024;
const maxResponse = 12 * 1024 * 1024;
const briefs = {
  background: 'A wide 16:10 point-and-click room viewed straight on. Clear walkable floor across the bottom quarter. No people.',
  foreground: 'A wide 16:10 transparent foreground overlay. Sparse scenery at the bottom corners only. Keep the center transparent.',
  character: 'One full-body standing human figure in three-quarter profile facing right. Arms down, feet apart. Transparent, no shadow. No sprite grid.',
  icon: 'One isolated adventure inventory icon. Bold silhouette, centered in a square. Transparent, no shadow.',
  prop: 'One isolated adventure prop, straight on. Transparent, no shadow.',
};

function checkKind(kind: string): asserts kind is keyof typeof briefs {
  if (!Object.hasOwn(briefs, kind)) throw new Error('Unknown artwork kind.');
}

// Check dimensions before decoding. Interlaced PNGs use an unbounded inflate
// path in pngjs. Do not allow another header to override these limits.
function decode(base64: string) {
  if (base64.length > Math.ceil(maxPNG / 3) * 4) throw new Error('PNG exceeds 8 MiB.');
  const bytes = Buffer.from(base64, 'base64');
  if (bytes.length > maxPNG || bytes.length < 45 || bytes.toString('base64') !== base64 ||
      bytes.toString('hex', 0, 8) !== '89504e470d0a1a0a' || bytes.readUInt32BE(8) !== 13 ||
      bytes.toString('latin1', 12, 16) !== 'IHDR') throw new Error('Expected a base64 PNG.');
  const width = bytes.readUInt32BE(16), height = bytes.readUInt32BE(20);
  if (!width || !height || width > 2048 || height > 2048 || bytes[24] !== 8 || bytes[28] !== 0)
    throw new Error('Expected a non-interlaced 8-bit PNG up to 2048 × 2048.');
  let chunks = 0;
  for (let pos = 33; pos + 12 <= bytes.length;) {
    const length = bytes.readUInt32BE(pos);
    const type = bytes.toString('latin1', pos + 4, pos + 8);
    pos += length + 12;
    if (++chunks > 4096 || type === 'IHDR' || type === 'acTL' || (type === 'PLTE' && length > 768)) break;
    if (type === 'IEND') {
      if (length || pos !== bytes.length) break;
      try { return PNG.sync.read(bytes); } catch { break; }
    }
  }
  throw new Error('Invalid or unsupported PNG.');
}

// Preserve transparency and aspect ratio for cutouts. Scene layers must line
// up with authored geometry, so map edge to edge for both room layers.
function resize(src: PNG, width: number, height: number, cutout: boolean) {
  const scale = cutout ? Math.min(width / src.width, height / src.height) : 1;
  const w = cutout ? Math.max(1, Math.round(src.width * scale)) : width;
  const h = cutout ? Math.max(1, Math.round(src.height * scale)) : height;
  const dst = new PNG({ width, height, fill: true });
  const left = Math.floor((width - w) / 2), top = Math.floor((height - h) / 2);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const sx = Math.floor((x + .5) * src.width / w);
    const sy = Math.floor((y + .5) * src.height / h);
    const offset = (sy * src.width + sx) * 4;
    src.data.copy(dst.data, ((y + top) * width + x + left) * 4, offset, offset + 4);
  }
  return dst;
}

// Build the four walk phases and a leaning interaction pose from one
// silhouette. Keep the feet aligned to the bottom of each 20 × 36 frame.
function animate(src: PNG) {
  if (src.width === 100 && src.height === 36) return resize(src, 100, 36, false);
  let left = src.width, top = src.height, right = -1, bottom = -1;
  for (let y = 0; y < src.height; y++) for (let x = 0; x < src.width; x++) {
    if (src.data[(y * src.width + x) * 4 + 3]! < 64) continue;
    left = Math.min(x, left);
    right = Math.max(x, right);
    top = Math.min(y, top);
    bottom = Math.max(y, bottom);
  }
  if (right < 0) throw new Error('The character silhouette is empty.');
  const crop = new PNG({ width: right - left + 1, height: bottom - top + 1 });
  PNG.bitblt(src, crop, left, top, crop.width, crop.height, 0, 0);
  const figure = resize(crop, 14, 34, false);
  const sheet = new PNG({ width: 100, height: 36, fill: true });
  for (let frame = 0; frame < 5; frame++) {
    for (let y = 0; y < 34; y++) for (let x = 0; x < 14; x++) {
      const stride = Math.round(Math.max(0, y - 21) / 4);
      const dx = frame === 4 ? Math.round(Math.max(0, 21 - y) / 7)
        : frame === 1 && x < 7 ? -stride : frame === 3 && x >= 7 ? stride : 0;
      const dy = frame === 2 && y < 32 ? 1 : 0;
      const i = (y * 14 + x) * 4;
      figure.data.copy(sheet.data, ((y + 1 + dy) * 100 + frame * 20 + 3 + x + dx) * 4, i, i + 4);
    }
  }
  return sheet;
}

export function normalize(base64: string, kind: string, options: Processing = {}): string {
  checkKind(kind);
  const input = prepare(decode(base64), options);
  if (options.spriteSheet && (kind !== 'character' || input.width % 5 !== 0))
    throw new Error('A character sprite sheet needs five equal-width frames.');
  const image = options.spriteSheet ? resize(input, 100, 36, false)
    : kind === 'character' ? animate(input)
    : kind === 'icon' ? resize(input, 24, 24, true)
    : kind === 'prop' ? resize(input, 64, 64, true)
    : resize(input, 320, 200, false);
  if (kind === 'foreground' && !image.data.some((v, i) => i % 4 === 3 && v < 128))
    throw new Error('Foreground needs transparency to keep the room visible.');
  if (options.palette) matchPalette(image, options.palette);
  return PNG.sync.write(image).toString('base64');
}

export async function readBounded(response: Response, limit: number) {
  if (!response.ok || !response.body || Number(response.headers.get('content-length')) > limit) {
    await response.body?.cancel();
    throw new Error();
  }
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = response.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      throw new Error();
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

async function imageData(response: Response) {
  const value = JSON.parse((await readBounded(response, maxResponse)).toString('utf8'))?.data?.[0]?.b64_json;
  if (typeof value !== 'string') throw new Error();
  return value;
}

export async function generate(prompt: string, kind: string, style: string): Promise<string> {
  checkKind(kind);
  const key = process.env.WAYFARER_OPENAI_API_KEY?.trim();
  if (!key) throw new Error('AI generation requires WAYFARER_OPENAI_API_KEY on the server.');
  const wide = kind === 'background' || kind === 'foreground';
  let data: string;
  try {
    const response = await fetch('https://api.openai.com/v1/images/generations', {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(120_000),
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
      body: JSON.stringify({
        model: 'gpt-image-1.5', n: 1, quality: 'medium', output_format: 'png',
        background: kind === 'background' ? 'opaque' : 'transparent',
        size: wide ? '1536x1024' : kind === 'character' ? '1024x1536' : '1024x1024',
        prompt: [prompt, 'Visual direction: ' + style, briefs[kind],
          'Original game artwork with clean shapes and high contrast for a 320x200 display. No text, labels, borders or UI.'].join('\n'),
      }),
    });
    data = await imageData(response);
  } catch {
    // Provider errors can contain credentials or private prompt text.
    throw new Error('Image generation failed. Check provider access, quota and availability.');
  }
  return normalize(data, kind);
}
