import type { Point } from './model.js';

export function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function onSegment(a: Point, b: Point, p: Point): boolean {
  const cross = (p.y - a.y) * (b.x - a.x) - (p.x - a.x) * (b.y - a.y);
  return Math.abs(cross) < 0.00001
    && p.x >= Math.min(a.x, b.x) - 0.00001 && p.x <= Math.max(a.x, b.x) + 0.00001
    && p.y >= Math.min(a.y, b.y) - 0.00001 && p.y <= Math.max(a.y, b.y) + 0.00001;
}

export function containsPoint(polygon: Point[], point: Point): boolean {
  let inside = false;
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i];
    const b = polygon[(i + 1) % polygon.length];
    if (!a || !b) continue;
    if (onSegment(a, b, point)) return true;
    if ((a.y > point.y) !== (b.y > point.y)
      && point.x < (b.x - a.x) * (point.y - a.y) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

export function closestWalkable(polygon: Point[], point: Point): Point {
  if (containsPoint(polygon, point)) return point;
  let best = polygon[0];
  if (!best) throw new Error('A walkable polygon must not be empty.');
  let bestDistance = Infinity;
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i];
    const b = polygon[(i + 1) % polygon.length];
    if (!a || !b) continue;
    const length = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
    const t = length === 0 ? 0 : Math.max(0, Math.min(1, ((point.x - a.x) * (b.x - a.x) + (point.y - a.y) * (b.y - a.y)) / length));
    const candidate = { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) };
    const d = distance(point, candidate);
    if (d < bestDistance) { best = candidate; bestDistance = d; }
  }
  return best;
}

function visible(polygon: Point[], a: Point, b: Point): boolean {
  // Split at every boundary crossing; each open interval must stay in the polygon.
  const cuts = [0, 1];
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  for (let i = 0; i < polygon.length; i++) {
    const p = polygon[i];
    const q = polygon[(i + 1) % polygon.length];
    if (!p || !q) continue;
    const ex = q.x - p.x;
    const ey = q.y - p.y;
    const denominator = dx * ey - dy * ex;
    if (Math.abs(denominator) < 0.000001) continue;
    const t = ((p.x - a.x) * ey - (p.y - a.y) * ex) / denominator;
    const u = ((p.x - a.x) * dy - (p.y - a.y) * dx) / denominator;
    if (t > 0 && t < 1 && u >= 0 && u <= 1) cuts.push(t);
  }
  cuts.sort((x, y) => x - y);
  return cuts.every((t, i) => {
    const next = cuts[i + 1];
    if (next === undefined) return true;
    const middle = (t + next) / 2;
    return containsPoint(polygon, { x: a.x + dx * middle, y: a.y + dy * middle });
  });
}

export function findPath(polygon: Point[], start: Point, requested: Point): Point[] {
  const end = closestWalkable(polygon, requested);
  if (!containsPoint(polygon, start)) throw new Error('Actor is outside the walkable area.');
  if (visible(polygon, start, end)) return [end];
  const nodes = [start, end, ...polygon];
  const costs = nodes.map(() => Infinity);
  const previous = new Map<number, number>();
  const remaining = new Set(nodes.map((_, i) => i));
  costs[0] = 0;
  while (remaining.size) {
    let current = -1;
    let cost = Infinity;
    for (const index of remaining) {
      if ((costs[index] ?? Infinity) < cost) { current = index; cost = costs[index] ?? Infinity; }
    }
    if (current < 0) break;
    if (current === 1) {
      const path: Point[] = [];
      let index = 1;
      while (index !== 0) {
        const point = nodes[index];
        const parent = previous.get(index);
        if (!point || parent === undefined) throw new Error('Invalid navigation graph.');
        path.unshift(point);
        index = parent;
      }
      return path;
    }
    remaining.delete(current);
    const from = nodes[current];
    if (!from) break;
    for (const next of remaining) {
      const to = nodes[next];
      if (!to || !visible(polygon, from, to)) continue;
      const newCost = cost + distance(from, to);
      if (newCost < (costs[next] ?? Infinity)) {
        costs[next] = newCost;
        previous.set(next, current);
      }
    }
  }
  throw new Error('No walkable route to the destination.');
}
