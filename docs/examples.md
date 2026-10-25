# Use the examples

## Start with an independent game

Choose **The Glasshouse** in the playground. Its complete definition is `public/games/glasshouse/game.yaml`.

This game has one scene, one state variable, one inventory item, and two required interactions. It uses a different setting and player sprite from Last Shift. No runtime changes select between the games.

To copy the example, run:

```sh
npm run create-game -- my-adventure "My Adventure"
```

Use the [tutorial](quickstart.md) to edit the resulting package.

## Find a complete interaction pattern

Open `public/games/last-shift/game.yaml`. These rules demonstrate independent patterns:

| Pattern | Scene and rule |
|---|---|
| Pick up an item once | `dock` → `take-tool` and `empty-locker` |
| Keep a tool after using it | `maintenance` → `open-cabinet` |
| Consume an item and change the world | `maintenance` → `restore-power` |
| Gate an interaction on power | `concourse` → `dispenser-unpowered` and `take-tea` |
| Exchange one item for another | `concourse` → `offer-tea` |
| Branch dialogue choices on state | `dialogues.pip.choices` |
| Move to another scene | `dock` → `to-maintenance` |
| Finish when prerequisites match | `dock` → `launch` |

Copy the pattern into your game, then replace the IDs and text with your own content. Declare referenced items, text, and state before testing.

## Debug a rule

1. Open **Engine inspector** below the player.
2. Perform an interaction.
3. Read **Last interaction** to see candidate rules and condition results.
4. Read **Live state** to compare actual values with your conditions.
5. Open **View game YAML** to inspect the source.

For a fallback test, use the multitool on the shuttle. The inspector reports a fallback, and the item remains in inventory.

For a state-dependent test, interact with the shuttle before and after restoring power. Different failure rules match.

## Verify a new package

Run `npm test` after adding a game. The content tests discover every catalog entry and validate its definition and referenced artwork.

Add a browser test under `tests/e2e/` for your game's winning path. Interact through accessible object names, not injected state. The existing `adventure.spec.ts` demonstrates this.

Run `npm run check` to check types, build the static site, run unit tests, and play the games in Chromium.
