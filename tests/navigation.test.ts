import { describe, expect, it } from 'vitest';
import { closestWalkable, containsPoint, findPath } from '../src/engine/navigation';
import type { Point } from '../src/engine/model';

const square = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }];
const concave = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 30 }, { x: 30, y: 30 }, { x: 30, y: 100 }, { x: 0, y: 100 }];
function expectInside(polygon: Point[], from: Point, path: Point[]) {
  let previous = from;
  for (const next of path) {
    for (let step = 0; step <= 100; step++) {
      const t = step / 100;
      expect(containsPoint(polygon, { x: previous.x + (next.x - previous.x) * t, y: previous.y + (next.y - previous.y) * t })).toBe(true);
    }
    previous = next;
  }
}
describe('polygon navigation', () => {
  it('includes edges and vertices but not outside points', () => {
    expect(containsPoint(square, { x: 0, y: 0 })).toBe(true);
    expect(containsPoint(square, { x: 50, y: 0 })).toBe(true);
    expect(containsPoint(square, { x: 50, y: 50 })).toBe(true);
    expect(containsPoint(square, { x: -0.1, y: 50 })).toBe(false);
  });
  it('projects an outside click to the nearest boundary', () => {
    expect(closestWalkable(square, { x: -10, y: 50 })).toEqual({ x: 0, y: 50 });
    expect(closestWalkable(square, { x: 150, y: 150 })).toEqual({ x: 100, y: 100 });
  });
  it('takes direct routes when visible', () => {
    expect(findPath(square, { x: 10, y: 10 }, { x: 80, y: 80 })).toEqual([{ x: 80, y: 80 }]);
  });
  it('routes around a concave corner instead of crossing a wall', () => {
    const start = { x: 90, y: 15 };
    const path = findPath(concave, start, { x: 15, y: 90 });
    expect(path.length).toBeGreaterThan(1);
    expect(path.at(-1)).toEqual({ x: 15, y: 90 });
    expectInside(concave, start, path);
  });
  it('supports reversed vertex winding', () => {
    const polygon = [...concave].reverse();
    const start = { x: 10, y: 90 };
    expectInside(polygon, start, findPath(polygon, start, { x: 90, y: 10 }));
  });
  it('handles zero-length movement', () => {
    expect(findPath(square, { x: 10, y: 10 }, { x: 10, y: 10 })).toEqual([{ x: 10, y: 10 }]);
  });
  it('rejects an actor outside the polygon', () => {
    expect(() => findPath(square, { x: -10, y: 10 }, { x: 10, y: 10 })).toThrow('outside');
  });
});
