import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { linkSync, mkdtempSync, rmSync, symlinkSync, truncateSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { PNG } from 'pngjs';
import { ensureInbox, ingest } from '../mcp/art/ingest';

function picture(rows: string[]) {
  const image = new PNG({ width: rows[0]!.length, height: rows.length });
  image.data = Buffer.from(rows.join('').split('').flatMap(v => v === '.' ? [252,252,252,255] : [192,32,16,192]));
  return PNG.sync.write(image).toString('base64');
}
const png = picture(['.......', '..XXX..', '..X.X..', '..XXX..', '.......']);
const read = (s: string) => PNG.sync.read(Buffer.from(s, 'base64'));

describe('host handoff', () => {
  let home: string;
  beforeEach(() => {
    home = mkdtempSync(join(tmpdir(), 'wayfarer-inbox-'));
    vi.stubEnv('WAYFARER_HOME', home);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    rmSync(home, { recursive: true, force: true });
  });

  it('uses the same normalization for local files and remote bytes, and refuses HTTP file reads', () => {
    const inboxFile = 'lamp-1.png';
    const folder = ensureInbox();
    expect(folder).toBe(join(home, 'inbox'));
    writeFileSync(join(folder, inboxFile), Buffer.from(png, 'base64'));
    expect(ingest({ inboxFile }, 'icon', true)).toBe(ingest({ png }, 'icon', false));
    expect(() => ingest({ inboxFile }, 'icon', false)).toThrow(/stdio/);
    expect(() => ingest({ inboxFile, png }, 'icon', true)).toThrow(/exactly/);
    expect(() => ingest({}, 'icon', true)).toThrow(/exactly/);
  });

  it('blocks traversal, devices, alternate streams, URLs, unavailable and oversized files', () => {
    const folder = ensureInbox();
    writeFileSync(join(home, 'lamp.png'), Buffer.from(png, 'base64'));
    writeFileSync(join(folder, 'huge.png'), '');
    truncateSync(join(folder, 'huge.png'), 8 * 1024 * 1024 + 1);
    for (const inboxFile of ['../lamp.png', '..\\lamp.png', join(home, 'lamp.png'), 'aux.png',
      'file.png:stream.png', 'https://example.org/art.png', 'absent.png', 'huge.png'])
      expect(() => ingest({ inboxFile }, 'icon', true)).toThrow(/inbox/);
  });

  it.skipIf(process.platform === 'win32')('rejects linked files and inbox directories', () => {
    const folder = ensureInbox();
    const target = join(home, 'outside.png');
    writeFileSync(target, Buffer.from(png, 'base64'));
    symlinkSync(target, join(folder, 'link.png'));
    linkSync(target, join(folder, 'hard.png'));
    for (const inboxFile of ['link.png', 'hard.png'])
      expect(() => ingest({ inboxFile }, 'icon', true)).toThrow(/without links/);
    rmSync(folder, { recursive: true });
    symlinkSync(home, folder);
    expect(() => ensureInbox()).toThrow(/symlink/);
    expect(() => ingest({ inboxFile: 'outside.png' }, 'icon', true)).toThrow(/without links/);
  });
});

it('crops, removes only connected background and matches the palette while preserving alpha', () => {
  const output = read(ingest({
    png, crop: { x: 1, y: 0, width: 5, height: 5 }, removeBackground: true, palette: ['#ff0000', '#FFFFFF'],
  }, 'prop', false));
  const pixel = (x: number) => Array.from(output.data.subarray(x * 4, (x + 1) * 4));
  expect(pixel(0)[3]).toBe(0);
  expect(pixel(20 * 64 + 20)).toEqual([255, 0, 0, 192]);
  expect(pixel(32 * 64 + 32)).toEqual([255, 255, 255, 255]);
  expect(() => ingest({ png, crop: { x: 1, y: 0, width: 7, height: 5 } }, 'icon', false)).toThrow(/Crop/);
  expect(() => ingest({ png: picture(['..']), removeBackground: true }, 'prop', true)).toThrow(/visible/);
  expect(() => ingest({ png, palette: ['red'] }, 'icon', false)).toThrow();
});

it('scales a five-pose strip without blending across frames', () => {
  const output = read(ingest({ png: picture(['..XX..XX..']), spriteSheet: true }, 'character', true));
  expect(output).toMatchObject({ width: 100, height: 36 });
  expect([19,20,39,40,59,60,79,80].map(x => output.data[x * 4])).toEqual([252,192,192,252,252,192,192,252]);
  expect(() => ingest({ png, spriteSheet: true }, 'character', true)).toThrow(/five/);
  expect(() => ingest({ png, spriteSheet: true }, 'prop', true)).toThrow(/character/);
});
