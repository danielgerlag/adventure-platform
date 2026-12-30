import { expect, test } from 'vitest';
import { artworkLayout } from '../src/index';
import { demo } from './fixtures';

test('illustration guides omit rules and expose independent geometry', () => {
  const room = demo.scenes[demo.start]!;
  const guide = artworkLayout(room);
  expect(artworkLayout(room, [640, 400])).toMatchObject({width: 640, height: 400});
  expect(guide).toMatchObject({ width: 320, height: 200, walkable: room.walkable });
  expect(guide.objects.map(o => o.id)).toEqual(Object.keys(room.objects));
  expect(guide).not.toHaveProperty('rules');
  guide.walkable.pop();
  expect(room.walkable.length).toBe(guide.walkable.length + 1);
});
