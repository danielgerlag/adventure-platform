# Scene and art reference

The authoritative schema is `src/engine/model.ts`. After YAML parsing, `loadGame()` validates types, IDs, state values, text references, destinations, item references, actor positions, and object approach points before play.

## YAML format

Each `game.yaml` contains one YAML 1.2 document. `public/games/catalog.yaml` lists the available games and their definition paths. The browser parses YAML as data, not executable code.

Indentation uses spaces, not tabs. The examples use two spaces. Comments start with `#`. Quote strings containing `: ` or ` #`, color values such as `"#80c0ff"`, and strings that look like numbers or booleans.

`true` and `false` are booleans. `on`, `off`, `yes`, `no`, and dates are strings. `>-` folds text lines into spaces; `|-` preserves line breaks. Both forms omit the final newline:

```yaml
text:
  enter: >-
    A relay catches. Then another.
    The station remembers how to breathe.
  sign: |-
    DOCK 07
    LAST DEPARTURE
```

Duplicate keys, malformed indentation, multiple documents, and unsupported tags produce load errors with the source path and line number. Standard anchors and aliases are supported, with the parser's default alias-expansion limit of 100. YAML merge keys and custom tags are not supported.

## Game package

| Field | Meaning |
|---|---|
| `formatVersion` | Definition format. Currently `1`. |
| `id`, `version` | Game identity and positive integer save-compatibility version. |
| `title`, `subtitle`, `description`, `intro` | Player-facing title, summary, objective-card text, and introduction. |
| `start` | Starting scene ID. |
| `resolution` | Logical `[width, height]`. Width: 160–960. Height: 100–600. |
| `extraVerbs` | Optional list containing `smell`, `taste`, or both. Defaults to `[]`. Enabled verbs need fallback text. |
| `player` | Name, sprite path, frame width, frame height, and speed in logical pixels per second. |
| `state` | Declared finite state values. See the rule reference. |
| `inventory` | Initially owned item IDs. Defaults to an empty array. |
| `items` | Item definitions: `name`, `icon`, and `description` text ID. |
| `text` | Map of text IDs to literal strings. No HTML or code evaluation. |
| `fallbacks` | Text IDs for unsupported `interact`, `talk`, and `use` actions, plus each enabled sensory verb. |
| `objectives` | Entries with `id`, `title`, and an array of conditions. |
| `scenes`, `dialogues` | Maps keyed by ID. |
| `cutscenes` | Optional map of named presentation sequences. Defaults to `{}`. See the [cutscene reference](cutscenes.md). |

IDs start with a letter and contain letters, numbers, periods, underscores, or hyphens. Catalog IDs use lowercase letters, numbers, and hyphens. Objects reject unknown fields so misspelled properties produce load errors.

## Scene

A scene contains:

| Field | Meaning |
|---|---|
| `name`, `subtitle` | Location name and deck label. |
| `description` | Text ID narrated on entry. |
| `background` | Image drawn behind the scene's objects and player. |
| `foreground` | Optional transparent image drawn over the scene, including the player. |
| `spawn` | Player foot position `{ x: 80, y: 175 }` on entry. |
| `walkable` | One simple polygon: an ordered array of points with `x` and `y` fields. |
| `depth` | `farY`, `nearY`, `farScale`, and `nearScale`. Scale interpolates between the two Y coordinates. |
| `objects` | Map of interactive objects. |
| `rules` | Rules scoped to this scene. |
| `lights` | Optional colored rectangles with `x`, `y`, `width`, `height`, `color`, `period`, and optional `when` conditions. |

Coordinates are logical canvas pixels, with the origin at the top left. Higher Y values are closer to the viewer. The player position is its feet, not its sprite's top-left corner.

The walkable polygon must not self-intersect or contain holes. Concave polygons are supported. Clicks outside the polygon project to its nearest edge. A visibility graph routes around concave boundaries. Spawn and approach points must lie inside or on the polygon.

The schema checks polygon bounds and point membership. It does not currently detect every malformed or self-intersecting polygon.

## Scene object

```yaml
name: Power panel
kind: object
bounds: [ 219, 71, 66, 78 ]
approach: { x: 250, y: 169 }
look: maintenance.panel
```

`bounds` is `[x, y, width, height]`. It defines the clickable rectangle and the accessible named button.

`kind` is `object`, `actor`, or `exit`. The default is `object`. With **Walk** selected, ordinary objects cause movement to their approach point. Exits also dispatch an `interact` event after arrival.

`look` is the default description text ID. `visibleWhen` is an optional array of conditions. Hidden objects cannot receive interactions.

An optional `sprite` contains `src`, `x`, `y`, `width`, and `height`. The renderer positions the sprite by its top-left corner and compares its bottom edge with the player's feet for depth ordering. Transparent foreground art always renders last.

## Artwork

Asset paths are relative to the deployed application root, such as `art/dock.svg`. PNG, SVG, and other browser-supported image formats work. Assets are preloaded; a missing image produces a visible load error.

The player sheet contains exactly five horizontal frames of equal dimensions:

| Frame | Purpose |
|---|---|
| `0` | Idle and neutral walk frame |
| `1`, `2`, `3` | Walking cycle |
| `4` | Interaction pose |

The renderer flips the sheet horizontally when walking left. This initial player supports left/right facing, not eight-direction animation. Depth scaling rounds to logical pixels. Foreground alpha and scene composition provide occlusion.

The sample sheets use 20×36-pixel frames in a 100×36-pixel image. Custom games can use other dimensions by changing `player.frameWidth` and `player.frameHeight`; the loader checks that the image contains exactly five frames. Inventory icons use 24×24 pixels. Assets render without smoothing.

Original artwork can be regenerated with `npm run build:art`. The generator builds shaded planets from terrain and cloud noise, adds wear to metal surfaces, and draws lighting, machinery, foliage, and character detail. Scene coordinates remain 320×200. Replacing artwork or changing control preferences does not change the save format.

The player generates distinct 48×48-pixel cursors for action icons and inventory items. Touch screens use the same actions through the on-screen bar.

Lights pulse at `period` milliseconds and become steady when the browser requests reduced motion.
