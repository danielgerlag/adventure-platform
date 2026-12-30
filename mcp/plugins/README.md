# Install the Wayfarer authoring skill and MCP server

These packages are for private installation. The portable package uses Agent Plugins 1.0.0 for ChatGPT desktop and Antigravity. The Claude Code package uses a separate plugin manifest. Both include the same Wayfarer skill.

## Install from a terminal

Use Node.js 24. If you have the Wayfarer MCP tarball, install it from its download directory. Run only the command for the app you want.

```sh
npm install --global ./wayfarer-mcp-0.1.0.tgz

wayfarer-mcp install claude-desktop
wayfarer-mcp install claude-code
wayfarer-mcp install chatgpt
wayfarer-mcp install antigravity
wayfarer-mcp install codex
```

From a checkout, run `npm ci` and `npm run build:plugins` first. Substitute `npm run mcp --` for `wayfarer-mcp`. Close desktop apps before changing settings. Restart afterwards and try the [example prompt](../README.md#try-it).

| Target | What the installer does |
| --- | --- |
| `claude-desktop` or `claude` | Adds an MCP server using the current Node executable and a persistent server copy. Uses the standard Claude settings path on macOS or Windows, or the XDG config directory on Linux. Pass `--config /path/to/claude_desktop_config.json` for another location. |
| `claude-code` | Registers the local Wayfarer marketplace and installs the plugin using the `claude` CLI. |
| `chatgpt` | Adds the plugin to the personal marketplace at `~/.agents/plugins/marketplace.json`. Restart ChatGPT desktop, open Plugins, choose the personal marketplace and install Wayfarer. |
| `antigravity` | Copies the plugin to the user-wide `~/.gemini/config/plugins/wayfarer` directory for Antigravity App and CLI. |
| `codex` | Registers the marketplace and installs the plugin through the `codex` CLI. |

Claude Code and Codex require recent CLIs with plugin marketplace support on PATH. The local installer runs on the computer that hosts the app. Web-only clients require a hosted connection. The CLI never publishes to a marketplace or signs into an account.

### Preview and remove

```sh
wayfarer-mcp install claude-code --dry-run
wayfarer-mcp uninstall claude-code
```

The installer keeps its local sources in `~/.wayfarer/install/<app>` or the Antigravity plugin directory. It backs up changed JSON settings alongside the original with a unique `.bak` suffix. Keep backups private. It refuses to replace unrelated registrations or locally modified files. Rerun a command after an interrupted native install. Use the same `--config` path on removal. If you installed Wayfarer from ChatGPT Plugins, also uninstall the cached copy in the app. Remove integrations before removing the global CLI. Saved projects and exports are retained.

## Build and verify

Run from the repository root with Node 24 and npm.

```sh
npm ci
npm run build:plugins
node mcp/plugins/check.mjs
node --test mcp/plugins/install.test.mjs
```

The local build puts two unzipped marketplaces and two plugin ZIPs under `build/plugins/local/`. The ZIPs contain the plugin itself, including the stdio server, its dependencies, licenses, player, templates, and static export files. The check extracts each to an isolated directory, connects over stdio, and creates a game. End users need Node 24 on their PATH, with no package installation inside the plugin. Local projects are stored in the user's Wayfarer data directory.

For a hosted service, deploy the authenticated server first. Supply its public HTTPS URL to both commands. The URL must end in `/mcp` at the origin root and contain no credentials, query or fragment.

```sh
node mcp/plugins/build.mjs https://games.example.org/mcp
node mcp/plugins/check.mjs https://games.example.org/mcp
```

The output in `build/plugins/remote/` contains the skill and remote connection configuration. No server executable or OAuth secrets are included. The remote check verifies archive contents and URL wiring. Sign in through the host to test the deployed service. Use **remote** instead of **local** in the installation paths below. Install only one Wayfarer configuration per host.

## Manual installation

### Claude Code

```sh
claude plugin validate --strict ./build/plugins/local/claude/plugins/wayfarer
claude plugin marketplace add ./build/plugins/local/claude
claude plugin install wayfarer@wayfarer-studio
```

Start a new session and use `/wayfarer:wayfarer`. For inline play in Claude web or Desktop, connect the hosted URL through the custom connector settings, or configure the local server in Desktop. A Claude Code marketplace install by itself does not add a connector to Claude web.

### ChatGPT desktop

Use `build/plugins/local/portable/` as a local marketplace root. For repo-scoped discovery, copy its `plugins/wayfarer/` into the target repo at the same relative path and merge its `.agents/plugins/marketplace.json` entry into the repo's marketplace. Preserve existing entries. Restart ChatGPT desktop, open Plugins and install Wayfarer. For ChatGPT web, add the hosted URL using **Plugins → Add custom MCP server** where workspace policy permits.

### Antigravity App

```sh
agy plugin validate --strict ./build/plugins/local/portable/plugins/wayfarer
agy plugin install ./build/plugins/local/portable/plugins/wayfarer
```

Alternatively, copy the portable plugin folder to `.agents/plugins/wayfarer/` in the target workspace. Use the App for inline rendering. CLI and IDE sessions can use the tools and request a browser preview.

## Smoke test

Ask the agent to create a Glasshouse adventure, change the gate's message, verify that rain on the flower unlocks the gate, and open the tested revision. On an MCP Apps host, play the game and reopen the same playthrough to verify checkpoint support. Hosts without server tool calls can play a snapshot with no autosave.

## Public distribution

Private installs and public directory approval are separate. For a public OpenAI submission, add the provider-specific OAuth endpoints and client settings required by the submission portal, verify the domain, and complete review. Local MCP server submissions are limited to eligible partners. Claude and Antigravity have their own listing requirements. No build step publishes a plugin.

- [Claude Code marketplaces](https://code.claude.com/docs/en/plugins/create-marketplace) and [plugin manifest](https://code.claude.com/docs/en/plugins/manifest-reference)
- [OpenAI portable plugin and OAuth configuration](https://developers.openai.com/plugins/build/plugins) and [desktop submissions](https://developers.openai.com/plugins/deploy/desktop-only)
- [Antigravity plugin validation, local installation, and Agent Plugins support](https://antigravity.google/docs/build-plugins/)
