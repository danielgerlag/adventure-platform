import type { Scene } from './model.js';

/** Copy just the geometry an illustrator needs. Coordinates use a top-left origin. */
export function artworkLayout(scene: Scene) {
  return structuredClone({
    width: 320, height: 200,
    spawn: scene.spawn, walkable: scene.walkable,
    objects: Object.entries(scene.objects).map(([id, {bounds, approach, sprite}]) =>
      ({id, bounds, approach, sprite: Boolean(sprite)})),
  });
}
