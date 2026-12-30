# Create adventures in chat

Wayfarer supplies a game engine, a sandboxed MCP App and tools that an agent can use to write and test adventures. Your host supplies the model. Gameplay runs locally in the view. The player does not need an AI request to open a door or talk to a character.

## Try it

Use Node.js 24 and run the [install command for your app](../docs/chat.md). For example, close Claude Desktop and run `npx wayfarer-mcp install claude-desktop`. Restart the app and enable Wayfarer.

> Create The Listening Gate using the Glasshouse kit. The gate only opens when I talk to it after watering the moonflower. Give me a clue when the flower blooms. Test that the old solution fails and the new one wins. Let me play.

In a host with model context updates, choose **Select object**, click the gate, then ask the agent to rewrite its clue. Selection has no puzzle effect. Ask to play the earlier revision to compare the two. Ask for a website ZIP to export. Extract the ZIP to a static web host with the included index.html at the site root.

For an MCP-only installation, the tool descriptions work without a skill. The [authoring skill](../skills/wayfarer/SKILL.md) also contains a tested example. Text-only clients can ask for a standalone browser preview. A preview without a tool bridge runs in memory and cannot save progress back to the server.

[Five-minute tutorial](../docs/chat.md) · [App compatibility and troubleshooting](../docs/hosts.md) · [Prompt cookbook](../docs/prompts.md)

## Build from source

For local development, use a checkout of this repository with Node.js 24. Run these commands at the root.

```sh
npm ci
npm run build:plugins
node mcp/plugins/check.mjs
```

Run `npm run mcp -- install <app>` with one of `claude-desktop`, `claude-code`, `chatgpt`, `antigravity` or `codex`. See the [installation guide](plugins/README.md) for what each host requires and how to uninstall.

If you prefer to configure Claude Desktop manually, add this entry to the existing `mcpServers` object in the desktop configuration, substituting the absolute path to your build. Use an absolute path to Node if the host cannot find it.

```json
{
  "wayfarer": {
    "command": "node",
    "args": ["/absolute/path/adventure-platform/build/server.mjs"]
  }
}
```

## Server options

| Command | Behavior |
| --- | --- |
| `npm run build:mcp` | Build the standalone site, bundled view, local plugins, installer and Node server in `build/`. |
| `node build/server.mjs` | stdio for one local account. Keep stdout reserved for MCP. |
| `node build/server.mjs --http` | Streamable HTTP at `http://127.0.0.1:3210/mcp` by default. |
| `npm run pack:mcp` | Rebuild and produce a separate installable server tarball with the `wayfarer-mcp` executable. |
| `npm run check` | Build and smoke-test the local archives, run unit tests and exercise both transports and the player in Playwright. Install Chromium first with `npx playwright install chromium`. |

Set `WAYFARER_HOME` to choose the data folder. The default is `~/.wayfarer`. The stdio and loopback transports share the local account and write to `studio.sqlite`. Local exports and previews remain in `exports/` until removed. Use stdio on shared machines. Anyone with local network access to the loopback listener can operate that local account. Never expose the unauthenticated listener through a tunnel or reverse proxy.

### Host a private service

Use a single Node 24 process behind an HTTPS reverse proxy with a dedicated, persistent data volume. Install the built MCP tarball with npm or run from the built checkout. Set all three HTTPS values below to enable hosted mode. Replace the example values with those of your service and authorization server.

```sh
export WAYFARER_ORIGIN=https://games.example.org
export WAYFARER_ISSUER=https://identity.example.org
export WAYFARER_JWKS=https://identity.example.org/.well-known/jwks.json
export WAYFARER_HOME=/data/wayfarer
export PORT=3210
node build/server.mjs --http
```

Hosted mode binds to all interfaces. Preserve the external Host header. Forward `/mcp`, `/.well-known/oauth-protected-resource/mcp` and `/exports/`. Use an OAuth provider supporting the host's authorization-code flow with PKCE and suitable client registration. Configure it to issue RS256 or ES256 signed JWT access tokens with the exact issuer, audience `https://games.example.org/mcp`, a stable subject, expiration and the `wayfarer` scope. The server advertises the issuer and verifies access tokens. It never issues tokens itself.

Connect the HTTPS endpoint as a custom MCP server in the host. See the [remote plugin build](plugins/README.md) for distribution with the skill. No server or plugin build automatically publishes to a directory.

Use a dedicated origin, enforce request and storage quotas at deployment, restrict network access to the backend, back up SQLite and decide your retention policy. Every project operation is scoped to the verified issuer and subject. A requested HTTP export or browser preview produces a **single-use bearer link** valid for five minutes. Anyone holding it can retrieve that snapshot. Exclude link paths from logs. Links are kept in process memory and expire on restart. Multiple replicas require shared storage and link handling.

## Tool contract

- `create_adventure` starts from `glasshouse`, `last-light` or `last-shift`. `list_adventures` returns up to 100 recent projects. `inspect_adventure` accepts a revision plus an optional scene ID or full definition flag.
- `edit_adventure` applies up to 100 operations to a copy. It checks game references, geometry and allowed artwork. An optional walkthrough must pass for the revision to be committed. A conflict requires inspecting the latest revision. `restore_adventure` copies an earlier revision into a new one.
- `test_adventure` replays up to 128 actions. Include expected state and ending checks. A passing walkthrough verifies that particular path. Other solutions, dead ends and visual placement still need review.
- `play_adventure` returns an inline card for a specific project revision. Supply the previous playthrough ID to resume. The view uses `load_playthrough` and `save_playthrough` for ordered, validated checkpoints where supported. The separate game version in the save matches the revision. Set `browserPreview: true` for an additional standalone preview.
- `export_adventure` returns a ZIP path or download link. The ZIP includes the selected game YAML, a single-entry catalog, player, documentation, art library and licenses.

See [art packs and generation](../docs/artwork.md) for the artwork tools, including `direct_artwork` and `brief_artwork`. Views and exports include images referenced by the game. Keep private work outside the built-in template and artwork paths. Standalone playground builds still copy the public directory.

Long checkpoints retain puzzle state and trim the oldest journal entries to fit a 384,000-byte transfer budget. An interrupted save retries the same sequence before the next turn.

The starter kits reuse five illustrated rooms and their placement slots. Projects are limited to 256 KiB of game data and 4 MB of encoded artwork. There is no arbitrary scripting, public gallery, multiplayer state or automatic save migration.
