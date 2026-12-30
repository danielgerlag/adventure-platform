# How the engine works

Wayfarer borrows the room-based adventure model from SCI, not its bytecode or file formats. It runs new, original games in a modern browser.

## Definition, world, and presentation

The **definition** describes a game. The browser fetches `catalog.yaml` and the selected `game.yaml` as text. `src/content.js` parses YAML 1.2 and rejects syntax errors and unsupported tags. The scaffolder shares this parser and preserves YAML comments when editing the catalog and template.

`loadGame()` in `src/engine/model.ts` validates the parsed data with Zod and checks references. TypeScript types derive from those schemas. The engine receives validated objects and does not depend on the source format. Saves remain JSON.

The **world** describes one playthrough. `Adventure` in `src/engine/runtime.ts` owns inventory, finite state values, scene position, dialogue, objectives' inputs, and the journal. The runtime has no DOM, rendering library, or example-specific imports.

The **player** connects browser input to the world. `src/main.ts` owns the playground catalog, inspector and local save slots. `SceneRenderer` owns canvas drawing and timed movement. `Soundscape` owns audio.

### Embedding a game

Import `mountPlayer` from `src/player/mount.ts` in a browser build. Use a dedicated document such as an iframe for its styles, IDs and keyboard shortcuts. Pass a validated game, a resolver for every image path, and optional host callbacks.

```ts
const dispose = await mountPlayer(root, {
  game: loadGame(definition),
  resolveAsset: path => assets.get(path) ?? missingAsset(path),
  initialSave: checkpoint,
  onSave: async snapshot => saveCheckpoint(snapshot),
  onSelection: (target, scene) => selectObject(scene, target),
});
```

The host owns the asset allowlist. Inventory icons must be readable by canvas for cursor generation. The player offers Continue for a supplied checkpoint. It serializes autosave writes and shows a retry action if a write fails. Without a save callback, turns stay in memory. Supplying a selection callback adds an explicit **Select object** mode that leaves the game world untouched.

Call `dispose()` when removing the player. Mounting another game on the same root also disposes its predecessor and supersedes pending artwork loads. Keep checkpoints tied to the exact game revision used by the callback.

`src/player/classic-controls.ts` defines the original pixel action icons, shortcuts, and raster cursors. The player filters optional actions from the game's `extraVerbs`, tracks the popup bar and inventory window, and sends named-target or background intents to the same runtime. Cursor selection and window state are UI preferences, not saved puzzle state.

The main flow is:

```text
named scene button
  -> walk to the object's approach point
  -> recheck the current world and select one rule
  -> apply a state transaction
  -> play sound and animation effects
  -> render the world and autosave
```

The runtime can be tested without a browser. The browser tests exercise the same rules through real input rather than setting puzzle flags.

## Cutscene playback

`CutscenePlayer` in `src/player/cutscenes.ts` owns linear playback, captions, fades, and cancellation. A `cutscene` action returns an effect without changing the rule transaction or the save format. Each shot uses a separate world snapshot for visual placement.

The browser freezes ordinary world-derived UI while the sequence plays. Skip cancels pending timers, movement, animation, and sound before restoring the committed world. This separation keeps headless games synchronous and gives skipped and completed sequences the same puzzle outcome.

Stateful timelines and compiled storyboards would support more choreography, but would duplicate movement or transaction logic. Explicit presentation steps keep that complexity out of the runtime.

## Why data comes first

YAML lets authors comment on rules and write multiline narration without changing the engine's data model. Definitions validate before play and can eventually be edited by visual tools. The finite rule model limits what authors can express. This version accepts that tradeoff rather than hiding executable code inside string expressions.

Custom TypeScript hooks were considered but are not implemented. They would complicate save boundaries and validation before the core authoring model is proven.

The demo belongs in `public/games/last-shift/`. The separate Glasshouse package verifies that the engine does not assume a sci-fi setting, a particular item taxonomy, or a fixed puzzle chain.

## Rendering

Canvas 2D handles this scope without a renderer dependency. Each scene combines a background, conditional sprites, a depth-scaled player, conditional lights, and a foreground.

The original art generator produces deterministic SVGs with pixel-aligned shapes and texture. This demonstrates a cohesive retro direction, but it is not a replacement for a hand-painted commercial art pipeline.

The browser draws at each game's logical resolution and scales without smoothing. The demo uses 320×200 square pixels. CRT aspect correction, alternative sprite directions, and parallel animation tracks remain future work.

Named HTML buttons overlay canvas hotspots. This provides keyboard navigation, touch targets, and repeatable browser tests. The canvas is still a visual game surface, not a complete nonvisual adventure interface.

## Explicit limits

This version does not implement:

- SCI emulation or compatibility with existing Sierra games.
- A text parser, visual editor, or arbitrary scripting language.
- Multiple independently walking actors, dynamic navigation obstacles, or polygon holes.
- Wait-for-input dialogue sequences, parallel cutscenes, timed puzzle events, or voice tracks.
- Save migrations, arbitrary mid-animation resume, cloud saves, or anti-cheat protection.
- A progressive web app, service worker, marketplace, or hosted collaboration.

Those features need their own behavioral contracts. The present contract is smaller: a new author can make and publish a different room and puzzle without modifying the runtime.
