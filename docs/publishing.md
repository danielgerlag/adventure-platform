# Publish a game on a static host

## Publish an export from chat

Ask Wayfarer to export your tested revision as a website ZIP. Extract the archive and go straight to the deployment instructions below. The export already contains a built site with just your game. The sample games and the game picker instructions in the YAML tutorial refer to the full repository playground.

## Build the site from a checkout

Run:

```sh
npm run build
```

The build creates `dist/`, including the player, documentation, game packages, original artwork, and bundled fonts.

## Preview the build

Run:

```sh
npm run preview
```

Open the address printed by Vite. Complete your game from a new playthrough before publishing it.

## Deploy

Upload the extracted ZIP contents or the contents of `dist/` to a static web host. Serve `index.html` at the application root. The build uses relative asset URLs and supports subdirectory deployment.

Include `games/catalog.yaml` and each game's `game.yaml`. Serve `.yaml` files as `application/yaml` or `text/plain`, not an HTML fallback page. The browser reads the files as text before validation.

In a multi-game playground, link to an individual game with a query string such as `https://example.com/adventures/?game=glasshouse`. Include the trailing slash when the application lives in a directory.

The game requires no backend, external font service, user account, or network AI service. Audio starts after a user gesture. Save files remain in the player's browser unless the player exports them.

The site does not install a service worker. After initial loading, play uses preloaded scene assets, but offline reloads depend on the browser's HTTP cache.

## Preserve save compatibility

Keep `id` and `version` unchanged when editing compatible text or art. Increment `version` when state values, scene IDs, item IDs, or other saved references become incompatible.

Old-version saves are rejected rather than silently altered. Tell players before publishing a save-breaking update.

## Include licensed assets

The included scenes, character sprites, writing, and synthesized audio are original. The project uses the MIT License. The build copies it to `dist/licenses/wayfarer-MIT.txt` alongside the runtime-library and font licenses. Keep this directory in your deployment.

Use artwork, music, and writing that you own or have permission to distribute. The project does not include or load assets from Sierra games.
