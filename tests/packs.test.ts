import { describe, expect, it } from 'vitest';
import { draw, packs } from '../mcp/art/packs';

describe('offline art packs', () => {
  it.each(packs)('renders all %s layers, cutouts and inventory icons without external references', (pack) => {
    const sizes = {
      background: Array(5).fill([320, 200]),
      foreground: Array(5).fill([320, 200]),
      prop: [[21, 19], [25, 47], ...Array(4).fill([32, 32])],
      icon: Array(6).fill([24, 24]),
      character: [[100, 36]],
    };
    const all = new Set<string>();
    for (const [kind, variants] of Object.entries(sizes)) {
      for (const [variant, [w, h]] of variants.entries()) {
        const image = draw(pack, kind, variant, '');
        expect(image).toContain(`width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"`);
        expect(image).not.toMatch(/NaN|undefined|href|<script|<image|url\((?!#)/);
        expect(image.length).toBeLessThan(32_768);
        all.add(image);
      }
    }
    expect(all.size).toBe(23);
  });

  it('seeds artwork without reflecting prompts into markup', () => {
    const prompt = '"><script>alert(1)</script>';
    for (const kind of ['background', 'character', 'foreground', 'prop', 'icon']) {
      const render = (seed: string) => draw('tropical', kind, 0, seed);
      expect(render(prompt)).not.toContain('<script>');
      expect(render(prompt)).toBe(render(prompt));
      expect(render(prompt)).not.toBe(render('ocean'));
    }
    expect(() => draw('__proto__', 'prop', 0, '')).toThrow();
    expect(() => draw('noir', 'unknown', 0, '')).toThrow();
    expect(() => draw('noir', 'icon', NaN, '')).toThrow();
  });
});
