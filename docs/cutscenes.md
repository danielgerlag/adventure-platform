# Cutscene reference

Cutscenes are named, linear presentation sequences in a game's optional `cutscenes` map. Rules and dialogue choices trigger them with a `cutscene` action. Packages without this map behave as before.

Last Shift includes `power-restored`, which plays when the fuse restores station power, and `departure`, which plays before the ending.

## Definition

Each cutscene has a `title` and a `steps` array. The first step must be a `shot`. A sequence contains at most 100 steps.

This fragment uses Last Shift's scene and text IDs:

```yaml
cutscenes:
  power-restored:
    title: A station wakes up
    steps:
      - kind: shot
        scene: maintenance
        player: { x: 250, y: 169 }
      - kind: animate
        duration: 300
      - kind: sound
        cue: success
      - kind: caption
        text: cinematic.power
        duration: 2500
      - kind: walk
        to: { x: 226, y: 178 }
      - kind: fade
        to: 1
        duration: 250
      - kind: shot
        scene: concourse
        player: { x: 44, y: 177 }
      - kind: fade
        to: 0
        duration: 250
      - kind: caption
        text: cinematic.announcement
        speaker: Station PA
        duration: 3000
```

`loadGame()` checks scene and text references, step fields, durations, and player positions. Unknown fields, nested cutscenes, and state-changing steps are invalid.

## Steps

Steps run in array order. Each timed step finishes before the next step starts. Durations are milliseconds.

| Kind | Fields | Behavior |
|---|---|---|
| `shot` | `scene`, `player` | Shows a scene at a player foot position. Clears the caption but preserves the current fade. |
| `caption` | `text`, optional `speaker`, optional `duration` | Shows a text-ID lookup, then clears it after the duration. Speaker defaults to `Narrator`; duration defaults to `2500`. |
| `walk` | `to` | Walks the player to a foot position in the current shot, using the scene's navigation polygon and `player.speed`. |
| `animate` | `duration` | Holds the player's interaction pose, frame 4, for 0–5000 milliseconds. |
| `wait` | `duration` | Holds the current shot without a caption. |
| `sound` | `cue` | Starts `success`, `error`, or `click` without waiting for the cue to finish. |
| `fade` | `to`, `duration` | Fades the scene to black with `to: 1`, or reveals it with `to: 0`. Captions and Skip remain visible above the fade. |

Caption, wait, and fade durations range from 0 to 30,000 milliseconds. Shot positions and walk destinations must lie inside the current scene's walkable polygon. Invalid positions fail validation instead of projecting to an edge.

Each sequence starts without a caption or fade. A shot does not reset the fade, so a fade-out, shot change, and fade-in can form a transition. Reduced-motion preferences make fades instantaneous but retain captions and their reading time.

## Trigger action

The same action works in a scene rule or a dialogue choice:

```yaml
kind: cutscene
cutscene: power-restored
```

Permanent puzzle changes stay in the enclosing `then` array:

```yaml
- kind: remove
  item: fuse
- kind: set
  key: power
  value: true
- kind: cutscene
  cutscene: power-restored
- kind: say
  text: maintenance.power
```

The runtime applies the whole state transaction before returning presentation effects. All shots use that committed state for conditional sprites and lights. The browser keeps ordinary narration, objectives, dialogue, and ending overlays unchanged or hidden until playback finishes.

Cutscene shots and walking do not change the saved scene, player position, inventory, visited rooms, or journal. Captions are temporary. A `say` action provides a lasting journal summary, and `go` determines the destination after playback.

## Skip, input, and saves

**Skip cutscene** and Escape immediately cancel playback, including an active wait, walk, pose, fade, or sound cue. Skip discards the remaining presentation effects from that interaction, including later cutscenes. Puzzle outcomes still match natural completion.

Gameplay actions, inventory, game switching, save import, export, restore, and restart are disabled during playback. Sound remains available. Keyboard focus moves to Skip, then returns to the scene.

Autosave occurs after natural completion or Skip. Refreshing during playback restores the previous completed action, not an intermediate frame. Existing saves remain compatible because playback state is not part of a save.

A presentation failure clears the overlay, restores controls, and displays an error. The puzzle transaction has already committed in memory, but the failed action does not replace the previous autosave.

## Scope

Cutscenes use the existing scene renderer and player sprite. They do not support videos, NPC choreography, parallel tracks, branching timelines, manual caption advancement, or mid-sequence saves.

The [rule reference](rules.md) describes transactions and persistent state. The [demo walkthrough](walkthrough.md) reaches both shipped sequences.
