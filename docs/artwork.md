# Art packs and custom artwork

Try this prompt in a new chat with Wayfarer enabled.

> Create a Last Shift game called Night Ferry. Show me the noir and tropical dock backgrounds side by side. Wait for me to pick one, then restyle the game with that pack and the comic interface. Test the original ending and let me play.

## Pick a look

Each of the six included packs (`fantasy`, `noir`, `sci-fi`, `horror`, `tropical`, `cyberpunk`) has five backgrounds with foreground layers, a five-frame character, six props and six inventory icons. All work offline. Choose `classic`, `deluxe`, `storybook`, `comic`, `dark` or `modern` for the interface and scene treatment. A style changes rendering and controls. A pack replaces images. A custom YAML game can set the top-level field `style: comic`.

1. Ask for `search_artwork` with a query, pack or kind. Results include asset paths and credits. Use `offset` for later pages. Ask for `preview_artwork` with up to 12 paths in an MCP Apps host.
2. Use `restyle_adventure` with the project ID and base revision. Specify a style, pack, character sheet or a combination. Choose just a style to keep all current images. Applying a whole pack replaces custom art too. The five layouts match garden, dock, maintenance, concourse and observatory. Unknown layouts fall back to the garden.
3. Use `compose_scene` on an existing scene to change the background, foreground, object sprites or item icons. For example, pass `"props": [{"target":"locker","path":"art/noir-v1-prop-chest.svg"}]` for the dock. Pass `"foreground": null` to clear the overlay. Use `edit_adventure` to add rooms and edit hotspots, approach points or walkable polygons.
4. Include walkthrough `steps` on either visual edit to check a solution before committing. Play the new revision and check door alignment, visibility and collisions. A walkthrough cannot tell whether a painted door is in the right spot. Older revisions retain their own paths. The player receives referenced images only. The exported website includes those images and `art/credits.json`.

## Generate a variation

> Generate a tropical character using the local provider with the seed Coral. Put that character into my latest game without changing my rooms.

The default `local` generator uses the prompt and style as a repeatable seed for variations on a pack. Select a kind and variant. Room variants 0–4 follow the five layouts above. Prop variants 0–5 are bloom, clerk, chest, lantern, book and crystal. Icon variants are rain, multitool, fuse, tea, pass and key.

For original AI images, set `WAYFARER_OPENAI_API_KEY` in the environment of the local stdio server, restart the host, and explicitly request `provider: openai` on `generate_artwork` or `generate_character`. Keep the key out of chats, manifests and games. Each request sends the prompt and art direction to OpenAI Images for one billable GPT Image 1.5 image. Use a consistent description of the palette, lighting and perspective across requests. A single character is cropped and turned into five poses. Import a hand-drawn sheet for precise animation. HTTP servers disallow billed generation. A host timeout may occur after a request is billed, so check the library before retrying.

## Import and share

Run commands on the machine hosting the local server, under the same account and `WAYFARER_HOME`. Use artwork you have permission to share. Replace the example paths with the paths returned by import.

```sh
npx wayfarer-mcp art list
npx wayfarer-mcp art search fantasy
npx wayfarer-mcp art import lantern.png prop CC0 "A. Artist"
npx wayfarer-mcp art pack harbour 1.0.0 harbour.json art/HASH.png
npx wayfarer-mcp art install ./harbour.json
npx wayfarer-mcp art search harbour
npx wayfarer-mcp art export art/HASH.png copy.png
```

Share the JSON file directly or offer it as a download. Install a downloaded file by local path. A pack accepts up to 128 PNGs with matching credit and license, unique names per kind and a 16 MB file limit. Use a lowercase pack name with digits or hyphens and a three-part version. Asset paths include the content and metadata digest. Installing a revision keeps existing files available. Built-in packs already ship with the CLI.

The `import_artwork` tool accepts PNG bytes as raw base64 with name, author, license and kind. Use the CLI for larger files. The HTTP request limit is 1 MB. Input must be a non-interlaced 8-bit PNG up to 2048 pixels per side and 8 MiB. Layers fit 320 × 200, props fit 64 × 64 and icons fit 24 × 24. Foregrounds require transparency. Characters accept a 100 × 36 sheet or a single transparent figure. A game can reference up to 4 MB of encoded artwork. Review credit and license information before sharing.
