# Your first adventure in chat

In about five minutes, turn a greenhouse puzzle into **The Listening Gate**, a game you can play and share. You'll need Node.js 24 and an AI app with access to MCP tools. If Wayfarer is already connected, skip to step 2.

## 1. Connect Wayfarer

Close your desktop app. In a terminal on the same computer, run **one** command for your app.

| App | Command |
| --- | --- |
| Claude Desktop | `npx wayfarer-mcp install claude-desktop` |
| Claude Code | `npx wayfarer-mcp install claude-code` |
| ChatGPT desktop | `npx wayfarer-mcp install chatgpt` |
| Antigravity | `npx wayfarer-mcp install antigravity` |
| Codex | `npx wayfarer-mcp install codex` |

Claude Code and Codex need their current CLIs on your PATH. Restart your app. In ChatGPT desktop, open **Plugins**, choose your personal marketplace and install **Wayfarer**. Enable Wayfarer in a new chat. If you use a web client or need help, see [app compatibility and setup](hosts.md).

## 2. Ask for a game

> Use Wayfarer to create The Listening Gate from the Glasshouse template. Keep the original puzzle for now. Test that the gate stays shut at the start and opens after watering the moonflower. Let me play the tested version.

Expect a playable card in a chat that supports MCP Apps. If you only see a text response, ask for a **standalone browser preview** and open the returned HTML file or private link.

## 3. Try the original solution

1. Select **Begin adventure**. Choose **Actions → Interact**, then click the **Garden gate** on the right. It should stay shut.
2. Open **Inventory**, choose **Bottled rain**, then click the **Moonflower** in the middle of the room. Look for silver petals.
3. Use **Actions → Interact** on the gate again. You should see the ending.

## 4. Change the puzzle in the same chat

> Make the gate listen. It should only open when I talk to it after watering the moonflower. Give me a clue when it blooms. Test that talking too early fails, that the old solution fails and that the new one wins. Let me play the new revision.

Start the new card or request a fresh preview. Water the flower again. **Interact** should now leave the gate shut. Choose **Actions → Talk** and click the gate to win.

Want a subtler hint? If the card offers **Select object**, click it and then the gate. Ask “Rewrite the clue for this object as a riddle. Keep the rules unchanged.” You can also name the Garden gate directly.

## 5. Resume or share

**To pause mid-game**, wait for **Progress saved** in a supported card. Ask “Reopen this exact revision with the same playthrough ID.” Choose **Continue adventure**. Each revision has separate progress. A standalone preview runs in memory.

**To share the game**, ask for an export.

> Export the tested revision of The Listening Gate as a standalone website ZIP. Give me the file path or download link.

Extract the ZIP and [serve its contents on a static web host](publishing.md) with `index.html` at the root. Open the site in a fresh browser window and try the revised solution. Visitors can play without an AI account. Keep private download links to yourself. HTTP links expire after five minutes or one use.

Try the [prompt cookbook](prompts.md) next. For a project you edit by hand, follow the [YAML tutorial](quickstart.md).
