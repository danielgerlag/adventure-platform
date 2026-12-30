import type { Game, Scene } from './model.js';

/** Copy just the geometry an illustrator needs. Coordinates use a top-left origin. */
export function artworkLayout(scene: Scene, [width, height]: Game['resolution'] = [320, 200]) {
  return structuredClone({
    width, height,
    spawn: scene.spawn, walkable: scene.walkable,
    objects: Object.entries(scene.objects).map(([id, {bounds, approach, sprite}]) =>
      ({id, bounds, approach, sprite: Boolean(sprite)})),
  });
}
