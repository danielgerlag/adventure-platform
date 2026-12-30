import { describe, expect, it } from 'vitest';
import { loadGame, styleSchema } from '../src/engine/model';
import { controlSvg, cursorFilters } from '../src/player/classic-controls';
import { renderScale } from '../src/player/renderer';
import { applyEdits } from '../src/authoring';
import { example } from './fixtures';

describe('adventure styles', () => {
  it('keeps the original default and rejects arbitrary CSS', () => {
    expect(loadGame(example)).not.toHaveProperty('style');
    expect(renderScale(example)).toBe(1);
    expect(controlSvg('walk')).toBe(controlSvg('walk', 'classic'));
    expect(() => loadGame({ ...example, style: 'url(https://invalid.example)' })).toThrow();
  });
  it.each(styleSchema.options)('preserves %s through edits without moving hotspots', style => {
    const game = loadGame({ ...example, style });
    const edited = applyEdits(game, [{ op: 'set_metadata', title: 'Nightfall' }]);
    expect(edited.style).toBe(style);
    expect(edited.scenes).toEqual(example.scenes);
    expect(edited.resolution).toEqual(example.resolution);
    expect(renderScale(game)).toBe(style === 'dark' || style === 'classic' ? 1 : 2);
    expect(renderScale({ ...game, resolution: [960, 600] })).toBe(1);
    expect(controlSvg('walk', style)).toContain(['modern', 'storybook'].includes(style) ? 'geometricPrecision' : 'crispEdges');
    expect(cursorFilters[style] === 'none').toBe(style === 'classic');
  });
});
