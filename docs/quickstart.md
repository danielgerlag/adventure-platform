# Create an adventure with YAML

This tutorial uses a [repository checkout](https://github.com/danielgerlag/adventure-platform) with Node.js 24. For a game you can create by talking to your agent, start with [your first adventure in chat](chat.md).

Build a playable room without editing the engine. The starter contains a flower, an inventory item, and a gate.

## Start the playground

From the project directory, run:

```sh
npm install
npm run dev
```

Open `http://localhost:5173`. Choose **The Glasshouse** from the game picker. Select **Begin adventure**.

Select **Inventory**, then select **Bottled rain**. The inventory closes and the bottle becomes your cursor. Select **Moonflower** in the scene. The flower blooms. Select **Actions**, then the **Interact** hand icon, then **Garden gate** to finish.

The game starts in Walk mode. Move the mouse to the scene's top edge to reveal the icon bar, or select **Actions** on any device. Right-click cycles actions. F2 opens and focuses the bar; I opens inventory. In inventory, the eye examines items without selecting them, and the hand selects an item to use. Escape closes inventory or returns to Walk.

## Create your own package

Keep the development server running. In another terminal, run:

```sh
npm run create-game -- my-adventure "My Adventure"
```

The command creates `public/games/my-adventure/game.yaml` and adds an entry to `public/games/catalog.yaml`. Open `http://localhost:5173/?game=my-adventure`.

The scaffold refuses duplicate IDs. It reuses the example artwork until you replace the asset paths. If a process crashes while holding `public/games/.catalog.lock`, inspect the recorded PID before removing that lock file.

## Change the room

Open your new `game.yaml`. Change `scenes.garden.name` to your room's name. Change `text.enter` to your opening narration.

Use spaces for indentation. You can add `# comments` and write longer narration with `>-`:

```yaml
text:
  enter: >-
    Warm light falls through the glass.
    Someone has left a watering can beside the door.
```

This fragment replaces only `text.enter`; keep the other entries in `text`. See the [YAML format reference](scenes.md) for quoting and validation rules.

Refresh the page. The location bar shows your new room name. Select **New adventure** to see the new opening narration rather than a saved playthrough.

## Change an interaction

Find the `water-flower` rule in `scenes.garden.rules`. Its trigger identifies a verb, an inventory item, and a target. Its condition checks that the flower has not bloomed.

Change the narration in `text.bloom`. Refresh, start a new adventure, and use the rain on the flower again. Your line appears below the scene.

Open **Engine inspector** below the player. The trace shows `water-flower`, its condition, and the resulting state. **Current scene** displays YAML. The **View game YAML** link points to the full definition.

Continue with the [scene reference](scenes.md) to place objects, or the [rule reference](rules.md) to add puzzle behavior.
