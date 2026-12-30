# Wayfarer MCP

Build a point-and-click adventure with your AI agent, test puzzles and play in a compatible MCP Apps host. The game engine runs locally and you can export a standalone website.

## Install

Use Node.js 24. Close the desktop app, run the command for your host, then restart it.

```sh
npx wayfarer-mcp install claude-desktop
npx wayfarer-mcp install claude-code
npx wayfarer-mcp install codex
npx wayfarer-mcp install antigravity
npx wayfarer-mcp install chatgpt
```

Claude Code and Codex require a current host CLI on PATH. For ChatGPT desktop, open Plugins and install Wayfarer from your personal marketplace after restarting. Web clients require a hosted connection.

Start a new chat and try this prompt.

> Make a greenhouse adventure where watering a moonflower opens a hidden gate. Test the solution and let me play.

If the game card does not appear, ask for a standalone browser preview. Follow the [five-minute tutorial](https://github.com/danielgerlag/adventure-platform/blob/main/docs/chat.md) to change the puzzle and export a website. See the [prompt cookbook](https://github.com/danielgerlag/adventure-platform/blob/main/docs/prompts.md) and [app compatibility and troubleshooting](https://github.com/danielgerlag/adventure-platform/blob/main/docs/hosts.md).

Add `--dry-run` to preview changes. Use `npx wayfarer-mcp uninstall <app>` to remove a registration and keep your games. Remove any cached ChatGPT plugin in the app too.

## Run the server

Use `npx -y wayfarer-mcp` for stdio or `npx -y wayfarer-mcp --http` for local Streamable HTTP on `http://127.0.0.1:3210/mcp`. The default data directory is `~/.wayfarer`. Keep the unauthenticated local endpoint private.

[Installation guide](https://github.com/danielgerlag/adventure-platform/tree/main/mcp/plugins) · [Server options and examples](https://github.com/danielgerlag/adventure-platform/tree/main/mcp)

## Art studio

### Make original artwork in chat

Try “Create The Last Light from the last-light template and let me play.” This lighthouse mystery uses a host-generated background. [See the example](https://github.com/danielgerlag/adventure-platform/blob/main/docs/examples.md).

> Use your own image tool to make two moonlit lighthouse backgrounds. Show both in Wayfarer Artwork Studio and let me approve one before you change the room.

No separate API key is needed for native host generation. Image access and file sharing depend on the host. Drop a saved image into Studio if automatic handoff is unavailable, or use local variations. See the [artwork guide](https://github.com/danielgerlag/adventure-platform/blob/main/docs/artwork.md).

Try “Show me the noir and tropical docks, then let me pick a pack for my adventure.” Browse six bundled packs with `npx wayfarer-mcp art list`. [Artwork guide](https://github.com/danielgerlag/adventure-platform/blob/main/docs/artwork.md) covers community packs, PNG imports, scene composition, animated characters, offline generation and optional paid OpenAI Images.
