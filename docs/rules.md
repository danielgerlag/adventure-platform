# Rules and state reference

Rules define game behavior. The runtime does not contain scene names, puzzle flags, or item-specific branches.

## State

Each variable declares its initial value and every permitted value:

```yaml
power:
  initial: false
  values: [ false, true ]
weather:
  initial: clear
  values: [ clear, rain, snow ]
```

Values can be booleans, strings, or finite numbers. They are discrete values, not arbitrary numeric ranges. Unknown state keys and undeclared values fail validation.

## Conditions

Condition arrays use AND: every entry must match. An empty array matches unconditionally.

```yaml
- kind: state
  key: power
  equals: true
- kind: item
  item: pass
  owned: true
```

An item condition can use `owned: false`. Conditions also control visible objects, lights, dialogue choices, and completed objectives.

Nested condition expressions and OR operators are not supported. Separate rules can express alternatives, but overlapping eligible rules need distinct priorities.

## Interaction rule

```yaml
id: restore-power
on:
  verb: use
  item: fuse
  target: panel
when:
  - kind: state
    key: power
    equals: false
then:
  - kind: remove
    item: fuse
  - kind: set
    key: power
    value: true
  - kind: animate
    duration: 400
  - kind: sound
    cue: success
  - kind: say
    text: maintenance.power
```

`on.verb` is `look`, `interact`, `talk`, or `use`. Games can also opt into `smell` and `taste`. Only `use` requires an `item`. `target` refers to an object in the containing scene. `when` defaults to an empty array. `priority` defaults to `0`.

The player walks to the approach point before interactions other than `look`. The engine then checks visibility, ownership, and conditions against the current state.

The eligible rule with the highest priority wins. Equal-priority winners produce an explicit ambiguity error without applying either rule. Array order never breaks ties. A failed condition is shown in the inspector.

If no rule matches, `look` uses the object's description. The other verbs use the game's fallback text.

Clicking the background with Look narrates the scene description. Other non-Walk actions use their game-defined fallback without moving the player. The player sends these background actions to `Adventure.interact()` with `target: null`; authored rules still require a named target. Background item use still requires ownership and does not consume the item.

## Optional sensory actions

Add `extraVerbs` at the game root to expose Smell and Taste in the icon bar, keyboard shortcuts, and right-click cycle:

```yaml
extraVerbs: [ smell, taste ]
fallbacks:
  interact: fallback.interact
  talk: fallback.talk
  use: fallback.use
  smell: fallback.smell
  taste: fallback.taste
```

Every fallback must reference an entry in `text`. Each enabled sensory verb requires its fallback. Missing `extraVerbs` means neither is enabled, so existing packages retain four action icons. Duplicate verbs and rules for disabled verbs fail validation. These actions use ordinary rules, conditions, and priorities, not special engine behavior.

For example, Last Shift's `smell-locker` rule has `on: { verb: smell, target: locker }`. S selects Smell and A selects Taste.

## Actions

| Kind | Fields | Result |
|---|---|---|
| `say` | `text`, optional `speaker` | Appends a localized-key lookup to the journal and narration. Default speaker: `Narrator`. |
| `set` | `key`, `value` | Assigns a declared state value. |
| `give` | `item` | Adds an unowned item. Duplicate ownership is an error. |
| `remove` | `item` | Removes an owned item. Missing ownership is an error. |
| `go` | `scene` | Enters the destination at its spawn and narrates its description. |
| `dialogue` | `dialogue` | Opens a named conversation and narrates its prompt. |
| `end` | `text` | Displays the ending and stops ordinary interactions. |
| `sound` | `cue` | Plays `success`, `error`, or `click`. |
| `animate` | `duration` | Shows player sprite frame 4 for 0–5000 milliseconds. |
| `cutscene` | `cutscene` | Plays a named, skippable presentation sequence. See the [cutscene reference](cutscenes.md). |

Actions apply to a copy of world state. The complete state change commits only if every state action succeeds. Movement to the interaction point happens before this transaction.

Sound, animation, and cutscenes are presentation effects. They run in their listed order after the state transaction commits. Saves and further inputs are disabled until presentation finishes. Multiple `say` actions all enter the journal, but only the latest line appears in the narration panel. Cutscene `caption` steps provide timed lines without changing the journal.

## Dialogue

Each dialogue has a `speaker`, a `prompt` text ID, and a nonempty `choices` array. Each choice has an `id`, a `label`, optional `when` conditions, and `then` actions.

Selecting a choice closes the current dialogue before its actions run. A `dialogue` action can open another node or the same node. Conditions are rechecked when the player chooses. **Leave conversation** closes the dialogue without changing puzzle state.

World interactions are blocked while dialogue is open. The dialogue ID persists in saves.

## Saves

Saves contain the format and game versions, current scene, actor position, state variables, unique inventory, visited scenes, active dialogue, ending, and the last 100 journal messages.

Restore parses untrusted JSON and validates references, state domains, position, and ownership shape before replacing the live world. Invalid or incompatible saves leave the current playthrough unchanged.

Validation checks structural consistency, not whether a player could reach that state through legal moves. Saves are editable single-player files, not anti-cheat records.

Autosaves and manual quick saves use different local-storage keys scoped to game ID and version. Autosaves occur at completed interaction or movement boundaries. Export and import provide portable JSON backups. Imports are limited to 256 KB. For larger saves, **Export save** offers a smaller copy that omits only the oldest journal entries needed to fit. Your current journal and browser saves remain unchanged. If game progress alone exceeds the limit, export reports an error.

Restoring or importing a save clears the item cursor and selects Walk. The player also returns to Walk when a rule consumes the selected item.

Changing the game version deliberately invalidates old saves. There are no automatic migrations or mid-animation checkpoints.
