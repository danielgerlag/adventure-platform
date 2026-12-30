# Illustration guides for engine users

Use `artworkLayout(scene)` from `wayfarer-adventure-platform` to give an illustrator the geometry of a room without sharing puzzle rules or dialogue.

```ts
import { artworkLayout, type Game } from 'wayfarer-adventure-platform';

export function startingRoom(game: Game) {
  return artworkLayout(game.scenes[game.start]!, game.resolution);
}
```

The guide contains independent copies of the player's spawn point, the walkable polygon and every object's ID, bounds, approach point and sprite flag. Coordinates start at the top left of the supplied resolution, which defaults to 320 × 200. Bounds are x, y, width and height. Keep paths clear. Leave room for objects with a separate sprite, including ones revealed later in the story. IDs can reveal plot details, so review the guide before sharing it.
