import { afterEach, describe, expect, it, vi } from 'vitest';
import { PNG } from 'pngjs';
import { generate, normalize } from '../mcp/art/generate';

function picture(width = 18, height = 32) {
  const src = new PNG({ width, height });
  src.data.fill(255);
  src.data.fill(0, 0, width * 4);
  return PNG.sync.write(src).toString('base64');
}
const read = (s: string) => PNG.sync.read(Buffer.from(s, 'base64'));

describe('PNG artwork', () => {
  it('aligns room layers, fits cutouts and preserves custom five-frame sheets', () => {
    for (const [kind, width, height] of [
      ['background', 320, 200], ['foreground', 320, 200], ['icon', 24, 24], ['prop', 64, 64],
    ] as const) {
      const value = normalize(picture(), kind);
      expect(read(value)).toMatchObject({ width, height });
      expect(normalize(value, kind)).toEqual(value);
    }
    const sheet = picture(100, 36);
    expect(read(normalize(sheet, 'character')).data.equals(read(sheet).data)).toBe(true);
  });

  it('makes five distinct poses from a single silhouette', () => {
    const sheet = read(normalize(picture(), 'character'));
    expect(sheet).toMatchObject({ width: 100, height: 36 });
    const frames = new Set();
    for (let x = 0; x < 100; x += 20) {
      const pose = new PNG({ width: 20, height: 36 });
      PNG.bitblt(sheet, pose, x, 0, 20, 36, 0, 0);
      frames.add(pose.data.toString('base64'));
    }
    expect(frames.size).toEqual(5);
  });

  it('rejects oversize, invalid, interlaced and disguised non-PNGs', () => {
    const interlaced = Buffer.from(picture(), 'base64');
    interlaced[28] = 1;
    const valid = Buffer.from(picture(), 'base64');
    for (const invalid of [picture(2049, 1), interlaced.toString('base64'), 'A'.repeat(12_000_000),
      Buffer.concat([valid, valid]).toString('base64'), Buffer.from('<svg/>').toString('base64'), picture().slice(0, -8)])
      expect(() => normalize(invalid, 'prop')).toThrow(/PNG/);
    expect(() => normalize(picture(), 'constructor')).toThrow(/kind/);
  });
});

describe('opt-in image generation', () => {
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

  it('requires explicit credentials before making any request', async () => {
    vi.stubEnv('WAYFARER_OPENAI_API_KEY', '');
    const request = vi.fn();
    vi.stubGlobal('fetch', request);
    await expect(generate('tower', 'background', 'comic')).rejects.toThrow(/WAYFARER_OPENAI_API_KEY/);
    expect(request).not.toHaveBeenCalled();
  });

  it('uses the fixed image endpoint and normalizes the generated figure', async () => {
    vi.stubEnv('WAYFARER_OPENAI_API_KEY', 'test-only');
    const request = vi.fn(async (_url: string, _opts: RequestInit) => Response.json({ data: [{ b64_json: picture() }] }));
    vi.stubGlobal('fetch', request);
    expect(read(await generate('a sailor', 'character', 'storybook'))).toMatchObject({ width: 100, height: 36 });
    expect(request).toHaveBeenCalledWith('https://api.openai.com/v1/images/generations',
      expect.objectContaining({ method: 'POST', redirect: 'error' }));
    expect(JSON.parse(String(request.mock.calls[0]![1].body))).toMatchObject({
      background: 'transparent', prompt: expect.stringMatching(/a sailor.*storybook/s), output_format: 'png',
    });
  });

  it('bounds provider data even without a content length and keeps secrets out of errors', async () => {
    vi.stubEnv('WAYFARER_OPENAI_API_KEY', 'test-only');
    const request = vi.fn().mockRejectedValueOnce(new Error('test-only'))
      .mockResolvedValueOnce(new Response('test-only', { status: 403 }))
      .mockResolvedValueOnce(new Response(new Uint8Array(13 * 1024 * 1024)));
    vi.stubGlobal('fetch', request);
    for (let i = 0; i < 3; i++)
      await expect(generate('forest', 'background', 'dark')).rejects.toThrow(/^Image generation failed\. Check provider access, quota and availability\.$/);
  });
});
