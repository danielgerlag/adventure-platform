# Wayfarer

A browser-native, data-driven adventure toolkit inspired by Sierra's SCI-era games. Includes **Last Shift**, an original four-room sci-fi adventure, and **The Glasshouse**, a separate one-room authoring example.

The TypeScript engine has no knowledge of either game's characters, items, puzzles, or artwork. Each game is a validated YAML package.

## Create games in chat

With Node.js 24 installed, run the [Wayfarer CLI](https://www.npmjs.com/package/wayfarer-mcp) command for your app.

```sh
npx wayfarer-mcp install claude-desktop
npx wayfarer-mcp install claude-code
npx wayfarer-mcp install chatgpt
npx wayfarer-mcp install antigravity
npx wayfarer-mcp install codex
```

ChatGPT desktop requires a final install in Plugins. Web clients use a hosted MCP endpoint. Add `--dry-run` to preview changes, or replace `install` with `uninstall` to remove the integration and keep your games.

See [MCP setup and example prompts](mcp/README.md) and the [plugin installation guide](mcp/plugins/README.md). The agent can edit multiple rooms, test a puzzle walkthrough, open the embedded player, resume a checkpoint and export a standalone website.

## Run locally

Use Node.js 24 for development and the full test suite. The engine package supports Node.js 22.12 or later.

```sh
npm install
npm run dev
```

Open the URL printed by Vite, normally `http://localhost:5173`. The **Documentation** link opens the bundled authoring guide. The game picker switches between the demo and the independent example.

## Use the npm engine

After the first npm release, install the engine and YAML parser:

```sh
npm install wayfarer-adventure-platform yaml
```

Given your game definition as a YAML string named `source`:

```js
import { parse } from 'yaml';
import { Adventure, loadGame } from 'wayfarer-adventure-platform';

const adventure = new Adventure(loadGame(parse(source)));
console.log(adventure.world);
```

The package exports the headless engine as ESM with TypeScript declarations. Your application handles input and presentation effects. The package also includes the prebuilt browser playground under `dist/`. The game scaffolder remains repository tooling, not an installed CLI.

The package name is currently `wayfarer-adventure-platform`. See the [npm release guide](docs/releasing.md) for first-publish setup and GitHub Actions.

## Classic controls

Move the pointer to the scene's top edge to reveal the icon bar, or select **Actions**. Right-click cycles action cursors; left-click performs the selected action. The game starts in **Walk** mode.

Use W for Walk, L for Look, E for Interact, and T for Talk. Last Shift also enables S for Smell and A for Taste. F2 opens and focuses the icon bar. I opens Inventory, where the eye examines an item and the hand selects it as your cursor. Escape closes a window or returns to Walk. H reveals hotspots; M toggles sound.

The bar includes inventory, a selected-item tile, and game controls. Touch screens have the same actions through **Actions** and **Inventory** buttons.

## Cutscenes

Games can define named YAML sequences with scene shots, timed captions, player movement, poses, sound, waits, and fades. Rules and dialogue choices start them with `{ kind: cutscene, cutscene: sequence-id }`.

Select **Skip cutscene** or press Escape to skip without changing the puzzle outcome. Last Shift includes station-restart and departure sequences. See the [cutscene reference](docs/cutscenes.md) for definitions, validation, and save behavior.

## Create a game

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

Individual commands:

```sh
npm test
npm run build
npm run test:e2e
npm run test:package
npm run build:art
```

Run `build` before `test:package`. The package check installs the actual tarball in a temporary project, checks its public TypeScript types, and plays the Glasshouse rules through the installed engine. It also verifies save restoration and the packed file list. The verified tarball is saved as `artifacts/package.tgz`.

CI runs these checks on pull requests and pushes to `main`. A published GitHub release repeats verification, then publishes the same tarball. For the initial publication, add a temporary `NPM_TOKEN` secret to the GitHub `npm` environment. After configuring npm trusted publishing, remove the secret and revoke the token. Credentials never belong in the repository.

`build:art` regenerates the original SVG artwork deterministically, including shaded planetary terrain and clouds, worn metal panels, floor reflections, greenhouse foliage, and 20×36-pixel character frames. The generated files are included, so this command is not needed to play.

## Project layout

| Path | Responsibility |
|---|---|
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

This is a working first platform slice, not an SCI compatibility layer or a completed commercial-scale authoring suite. It includes polygon navigation, depth scaling, foreground occlusion, five-frame player sprites, conditional objects and lights, inventory, state-dependent rules, dialogue choices, skippable cutscenes, sound, saves, and an interaction inspector.

The initial renderer uses square-pixel scaling of a 320×200 demo canvas. It does not emulate CRT aspect correction. There is no visual editor, parser, arbitrary script execution, voice-track system, service worker, or parallel cinematic scheduler. See [architecture and limits](docs/architecture.md).

Fonts are bundled. Standalone games make no third-party runtime requests and require no backend. Publish `dist/` on a static host; see the [publishing guide](docs/publishing.md).

All demo art, characters, writing, and synthesized sound are original. No Sierra assets are included. The art is a stylized prototype, not a claim of hand-painted SQ4 production parity. The build includes runtime-library and font licenses in `dist/licenses/`.

Licensed under the [MIT License](LICENSE). Bundled third-party libraries and fonts retain their own licenses.
