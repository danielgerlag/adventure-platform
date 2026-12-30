# Wayfarer

Make a point-and-click adventure with your AI agent. Describe a puzzle, play it in chat, then ask for a change and try it again. Export a standalone website that anyone can play without an AI account.

[Five-minute tutorial](docs/chat.md) · [App compatibility and troubleshooting](docs/hosts.md) · [Prompt cookbook](docs/prompts.md) · [YAML authoring](docs/quickstart.md)

![A player asks for a talking gate. In the moonlit greenhouse, silver petals open and the narrator hints that the gate is listening.](docs/listening-gate.png)

*The Listening Gate running in an MCP Apps test host with an example chat prompt.*

## Create games in chat

Install [Node.js 24](https://nodejs.org/), close your desktop app and run **one** [Wayfarer CLI](https://www.npmjs.com/package/wayfarer-mcp) command in your terminal.

| App | Install |
| --- | --- |
| Claude Desktop | `npx wayfarer-mcp install claude-desktop` |
| Claude Code | `npx wayfarer-mcp install claude-code` |
| ChatGPT desktop | `npx wayfarer-mcp install chatgpt` |
| Antigravity | `npx wayfarer-mcp install antigravity` |
| Codex | `npx wayfarer-mcp install codex` |

Claude Code and Codex require their current CLIs on PATH. Restart the app. In ChatGPT desktop, open **Plugins** and install Wayfarer from your personal marketplace. Web clients need a [hosted connection](mcp/README.md#host-a-private-service).

Open a new chat and try this prompt.

> Use Wayfarer to create The Listening Gate from the Glasshouse template. The gate should only open when I talk to it after watering the moonflower. Give me a clue when it blooms. Test that the old solution fails and the new one wins. Let me play.

Choose **Begin adventure**. Open **Inventory**, select **Bottled rain**, then click the **Moonflower**. Read the clue and try **Actions → Talk** on the gate. If your app only shows text, ask for a standalone browser preview.

[Make your first game step by step](docs/chat.md) · [Install or remove a plugin](mcp/plugins/README.md) · [Set up an MCP server](mcp/README.md)

## Choose a starting point

- **The Last Light** is a moonlit lighthouse mystery with a host-generated backdrop. [Play or adapt the example](docs/examples.md).
- **The Glasshouse** is one room with a flower, a gate and a two-step puzzle. Try changing the winning action or the clue.
- **Last Shift** spans four rooms on a space station. Write dialogue for PIP-9, repair the power or change the departure sequence.

Your AI agent edits the story, objects and rules using [art packs, imported PNGs or generated artwork](docs/artwork.md). The player runs each move locally. In compatible MCP Apps hosts you can select an object for the agent and resume a saved playthrough. [Check what your app supports](docs/hosts.md).

### Make original artwork in chat

> Use your own image tool to make two moonlit lighthouse backgrounds. Show both in Wayfarer Artwork Studio and let me approve one before you change the room.

No separate API key is needed for native host generation. Image access and file sharing depend on the host. Drop a saved image into Studio if automatic handoff is unavailable, or use local variations. See the [artwork guide](https://github.com/danielgerlag/adventure-platform/blob/main/docs/artwork.md).

## Develop with the engine

Wayfarer is a browser-native TypeScript toolkit inspired by Sierra's SCI-era games. Each game is a validated YAML package. You can use the engine independently of the chat integration.

### Run locally

Use Node.js 24 for development and the full test suite. The engine package supports Node.js 22.12 or later.

```sh
npm install
npm run dev
```

Open the URL printed by Vite, normally `http://localhost:5173`. The **Documentation** link opens the bundled authoring guide. The game picker switches between the demo and the independent example.

### Use the npm engine

Install the [headless engine](https://www.npmjs.com/package/wayfarer-adventure-platform) and YAML parser.

```sh
npm install wayfarer-adventure-platform yaml
```

Pass your YAML string as `source`.

```js
import { parse } from 'yaml';
import { Adventure, loadGame } from 'wayfarer-adventure-platform';

const adventure = new Adventure(loadGame(parse(source)));
console.log(adventure.world);
```

The package exports the headless engine as ESM with TypeScript declarations. Your application handles input and presentation effects. The package also includes the prebuilt browser playground under `dist/`. The game scaffolder runs from a repository checkout.

### Classic controls

Move the pointer to the scene's top edge to reveal the icon bar, or select **Actions**. Right-click cycles action cursors; left-click performs the selected action. The game starts in **Walk** mode.

Use W for Walk, L for Look, E for Interact, and T for Talk. Last Shift also enables S for Smell and A for Taste. F2 opens and focuses the icon bar. I opens Inventory, where the eye examines an item and the hand selects it as your cursor. Escape closes a window or returns to Walk. H reveals hotspots; M toggles sound.

The bar includes inventory, a selected-item tile, and game controls. Touch screens have the same actions through **Actions** and **Inventory** buttons.

### Cutscenes

Games can define named YAML sequences with scene shots, timed captions, player movement, poses, sound, waits, and fades. Rules and dialogue choices start them with `{ kind: cutscene, cutscene: sequence-id }`.

Select **Skip cutscene** or press Escape to skip without changing the puzzle outcome. Last Shift includes station-restart and departure sequences. See the [cutscene reference](docs/cutscenes.md) for definitions, validation, and save behavior.

### Create a game with YAML

```sh
npm run create-game -- my-adventure "My Adventure"
```

Open `http://localhost:5173/?game=my-adventure`. Edit `public/games/my-adventure/game.yaml`, then refresh the page. The scaffold copies the playable Glasshouse example and registers it in `public/games/catalog.yaml`. It does not change engine code.

All authored scenes, rules, dialogue, text, and cutscenes use YAML 1.2. Comments and multiline text are supported. Definitions still pass the same strict schema and reference checks before play. Save exports remain JSON, so existing saves stay compatible.

Start with the [first-adventure tutorial](docs/quickstart.md). See the [scene reference](docs/scenes.md), [rule reference](docs/rules.md), [examples](docs/examples.md), and [demo walkthrough](docs/walkthrough.md).

## Verify

```sh
npx playwright install chromium
npm run check
```

`check` runs the TypeScript check, production build, unit tests, and Playwright browser tests against the production build. The browser suite plays both games, exercises dialogue and save portability, rejects corrupt saves, checks keyboard and mobile interaction, and checks static subpath deployment.

You can also run individual checks and build tasks.

```sh
npm test
npm run build
npm run test:e2e
npm run test:package
npm run build:art
```

Run `build` before `test:package`. The package check installs the actual tarball in a temporary project, checks its public TypeScript types, and plays the Glasshouse rules through the installed engine. It also verifies save restoration and the packed file list. The verified tarball is saved as `artifacts/package.tgz`.

CI verifies pull requests and pushes to `main`. The [release guide](docs/releasing.md) covers two separate npm workflows. Publishing a GitHub release triggers the engine workflow. The CLI uses the manual **Publish Wayfarer CLI** workflow with npm trusted publishing.

`build:art` regenerates the original SVG artwork deterministically, including shaded planetary terrain and clouds, worn metal panels, floor reflections, greenhouse foliage, and 20×36-pixel character frames. The generated files are included, so this command is not needed to play.

## Project layout

| Path | Responsibility |
|---|---|
| `mcp/` | CLI, plugins, server, embedded MCP App and website export |
| `skills/wayfarer/` | Agent instructions and tested example edit |
| `src/authoring/` | Batch edits and walkthrough tests |
| `src/engine/` | Definition schema, reference validation, rules, world state, navigation, saves |
| `src/index.ts` | Public npm engine exports |
| `src/player/` | Embeddable player, canvas, controls, inventory, save UI, original synthesized audio |
| `src/main.ts` | Playground catalog, local storage, inspector |
| `public/games/` | Game catalog and independent declarative game packages |
| `public/art/` | Original generated scene, character, and inventory artwork |
| `scripts/` | Game scaffold and reproducible artwork generator |
| `.github/workflows/` | CI checks and release-triggered npm publishing |
| `docs/` | Documentation, also bundled into `docs.html` |
| `tests/` | Engine, content, scaffold, and real-browser tests |

## Scope

The engine includes polygon navigation, depth scaling, foreground occlusion, five-frame player sprites, conditional objects and lights, inventory, state-dependent rules, dialogue choices, skippable cutscenes, sound, saves, and an interaction inspector.

The initial renderer uses square-pixel scaling of a 320×200 demo canvas. It does not emulate CRT aspect correction. There is no visual editor, parser, arbitrary script execution, voice-track system, service worker, or parallel cinematic scheduler. See [architecture and limits](docs/architecture.md).

Fonts are bundled. Standalone games make no third-party runtime requests and require no backend. Publish `dist/` on a static host; see the [publishing guide](docs/publishing.md).

All demo art, characters, writing, and synthesized sound are original. No Sierra assets are included. The build includes runtime-library and font licenses in `dist/licenses/`.

Licensed under the [MIT License](LICENSE). Bundled third-party libraries and fonts retain their own licenses.
