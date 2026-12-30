# App compatibility and troubleshooting

Start with the [install commands](chat.md). The installer connects your agent to Wayfarer's tools. Your app and workspace settings determine whether you also get a playable card in chat.

## Where to play

| App | Connection | How to play | Progress |
| --- | --- | --- | --- |
| Claude Desktop | Local MCP server | Try the inline card. Ask for a browser preview if unavailable. | Check for **Progress saved** in the card. |
| Claude Code | Plugin via `claude` | Ask for a browser preview in the terminal. | Preview only |
| ChatGPT desktop | Personal marketplace, then **Plugins → Wayfarer** | Try the inline card where MCP Apps are enabled. Otherwise ask for a preview. | Check for **Progress saved** in the card. |
| Antigravity | User plugin | Try the card in the App. Ask for a preview in the CLI or IDE. | Check the card for **Progress saved**. Previews run in memory. |
| Codex | Plugin via `codex` | Ask for a browser preview in the terminal. Use the card if your client offers it. | Preview only in the terminal |
| Claude or ChatGPT on the web | Hosted HTTPS connector where permitted | Try the card or request a private preview link. | Check for **Progress saved** in the card. |

A local install applies to that computer. For web access, ask your server operator for the authenticated HTTPS endpoint ending in `/mcp` and add it as a custom connector. Operators can follow the [hosting guide](https://github.com/danielgerlag/adventure-platform/tree/main/mcp#host-a-private-service). Keep the unauthenticated local server private.

## Check your connection

> Use Wayfarer's list_adventures tool and tell me which projects I have. Don't create anything.

An empty list is a successful first connection. Try [your first game](chat.md). To check saving, water the moonflower, wait for **Progress saved**, then ask to reopen the same revision and playthrough. Select **Continue adventure** and check that the flower is still open.

## Troubleshooting

**Wayfarer is missing.** Check `node --version` for Node 24. Close the app, repeat its install command, restart and open a new chat. In ChatGPT desktop finish installing from your personal marketplace. In Claude Code or Codex, check that `claude plugin --help` or `codex plugin --help` works in the same terminal. Update the host CLI if it lacks plugin support.

**The installer reports a conflict.** Read the path it prints. Preserve custom files and compare existing settings with any adjacent `.bak` backup before reconciling a manual installation. If you originally used `--config` for Claude Desktop, supply that same path for updates and removal. The [installer guide](https://github.com/danielgerlag/adventure-platform/tree/main/mcp/plugins) lists managed locations.

**Antigravity says `edit_adventure` is not enabled.** If creation worked, keep the existing project. Quit Antigravity, run `npx wayfarer-mcp@latest install antigravity` to get version 0.1.3 or newer, then restart it. In MCP Servers, check that Wayfarer lists `edit_adventure` and that your settings allow it. If your workspace limits tools, check with the administrator. Ask the agent to inspect the latest revision by title and continue editing it. If the tool is still missing, include the app version, Wayfarer version and exact error in a bug report.

**The agent describes the game but I can't play.** Ask “Call play_adventure for the tested revision with browserPreview set to true. Give me the HTML file path or private link.” Open the file on the computer running the local server. An HTTP link works once for five minutes. Ask for another if it expires.

**I can't find my save.** A project stores the game you made. A playthrough stores progress in one revision. Ask the agent in the original chat to reuse your project ID, revision and playthrough ID. A card needs permission to call server tools to save. A restricted card or standalone preview cannot write checkpoints. If the whole project is missing, check the account, server and data directory. Local projects default to `~/.wayfarer/studio.sqlite`.

**I can't select an object for the agent.** The **Select object** control requires a host that can send context updates. Name the room and object in your message instead.

## Update or remove

Close the app. Check the latest published CLI version, then rerun the installer with `@latest`. For example, to update Claude Desktop, run these commands.

```sh
npm view wayfarer-mcp version
npx wayfarer-mcp@latest install claude-desktop
```

Substitute your [app's install target](chat.md) as needed. Restart and repeat the connection check. If the host shows a server version, compare it with the registry version above. If ChatGPT still uses an older cached copy, remove it in **Plugins** and install again from your personal marketplace.

To preview removal, run `npx wayfarer-mcp uninstall claude-desktop --dry-run`. Run it again without `--dry-run` to remove the integration. For ChatGPT also remove the cached plugin in **Plugins**. The installer keeps projects and exports.
