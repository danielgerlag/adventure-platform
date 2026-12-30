import { test, expect } from '@playwright/test';
import { CallToolResultSchema } from '@modelcontextprotocol/sdk/types.js';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { build } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';
import { unzipSync, strFromU8 } from 'fflate';
import { PNG } from 'pngjs';
import { parse } from 'yaml';
import { extname } from 'node:path';
import { loadGame } from '../../src/index';

test('author, test, play, select, resume and export through MCP Apps', async ({ page }, info) => {
  const client = new Client({ name: 'wayfarer-test', version: '1' });
  const directory = info.outputPath('studio');
  const start = () => new StdioClientTransport({
    command: process.execPath, args: ['build/server.mjs'], env: { WAYFARER_HOME: directory },
  });
  const call = async (name: string, args: Record<string, unknown>) => {
    const result = CallToolResultSchema.parse(await client.callTool({ name, arguments: args }));
    expect(result.isError, JSON.stringify(result.content).slice(0, 700)).toBeFalsy();
    return result;
  };
  await client.connect(start());
  try {
    const { tools } = await client.listTools();
    const render = tools.find(tool => tool.name === 'play_adventure')!;
    const uri = (render._meta?.ui as { resourceUri: string }).resourceUri;
    const [resource] = (await client.readResource({ uri })).contents;
    expect(resource?.mimeType).toBe('text/html;profile=mcp-app');
    if (!resource || !('text' in resource)) throw new Error('Expected HTML');
    const created = await call('create_adventure', { templateId: 'glasshouse', title: 'The Listening Gate' });
    const projectId = created.structuredContent!.projectId;
    const source = await readFile('skills/wayfarer/SKILL.md', 'utf8');
    const example = JSON.parse(source.split('```json')[1]!.split('```')[0]!);
    const batch = { projectId, baseRevision: 1, ...example };
    const failed = await client.callTool({ name: 'edit_adventure', arguments: {
      ...batch, steps: [{ verb: 'interact', target: 'gate', expect: { ending: 'end' } }],
    } });
    expect(failed.isError).toBe(true);
    expect(failed.structuredContent).toMatchObject({ committed: false, test: { step: 1 } });
    expect((await call('edit_adventure', batch)).structuredContent).toMatchObject({ revision: 2, test: { passed: true } });
    expect((await client.callTool({ name: 'edit_adventure', arguments: batch })).isError).toBe(true);
    const ref = { projectId, revision: 2 };
    expect((await call('test_adventure', { ...ref, steps: example.steps })).structuredContent).toMatchObject({ ending: 'end' });
    const fileTool = (await client.listTools()).tools.find(tool => tool.name === 'import_artwork')!;
    expect(fileTool._meta?.['openai/fileParams']).toEqual(['file']);
    expect(fileTool.inputSchema.properties!.file).toMatchObject({required:['download_url','file_id']});
    const brief = await call('generate_artwork', {...ref, kind:'background', prompt:'Glass vault', variations:2});
    expect(brief.structuredContent?.briefs).toHaveLength(2);
    const png = new PNG({width:16,height:16});
    png.data.fill(220);
    await writeFile(directory + '/inbox/swatch.png', PNG.sync.write(png));
    const imported = await call('import_artwork', {inboxFile:'swatch.png', kind:'icon', name:'Swatch', author:'Test', license:'CC0'});
    await call('direct_artwork', {...ref, references:[imported.structuredContent!.path]});
    const character = await call('generate_character', {...ref, prompt:'Archivist'});
    expect(character.content[1]).toMatchObject({type:'image',mimeType:'image/png'});
    const studio = await call('preview_artwork',ref);
    expect(studio._meta?.studio).toMatchObject(ref);
    const found = await call('search_artwork', { query: 'castle', kind: 'background' });
    expect(found.structuredContent?.total).toBe(5);
    const proposal = await call('preview_artwork', { paths: ['art/fantasy-v1-background-garden.svg'] });
    const actor = await call('generate_character', { pack: 'fantasy', prompt: 'Scout' });
    const prop = await call('generate_artwork', { pack: 'fantasy', kind: 'prop', prompt: 'Bloom' });
    const themed = await call('restyle_adventure', { projectId, baseRevision: 2, style: 'comic', pack: 'fantasy',
      character: actor.structuredContent!.path, steps: example.steps });
    expect(themed.structuredContent?.revision).toBe(3);
    const composed = await call('compose_scene', { projectId, baseRevision: 3, scene: 'garden',
      props: [{ target: 'bloom', path: prop.structuredContent!.path }], steps: example.steps });
    expect(composed.structuredContent?.revision).toBe(4);
    const styled = { projectId, revision: 4 };
    const card = await call('play_adventure', styled);
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    // Run the SDK host bridge in a parent document, forwarding requests to the real stdio server.
    await page.setContent('<meta name="viewport" content="width=device-width"><iframe sandbox="allow-scripts" style="border:0;width:100%;height:800px"></iframe>');
    // Delay the first acknowledgement while the player completes another turn.
    // Reopening the card must wait for that queued turn before loading its save.
    let acknowledge!: () => void;
    const firstSave = new Promise<void>(resolve => { acknowledge = resolve; });
    await page.exposeFunction('requestTool', async (req: { name: string; arguments: Record<string, unknown> }) => {
      const response = await call(req.name, req.arguments);
      if (req.name === 'save_playthrough' && req.arguments.sequence === 1) await firstSave;
      return response;
    });
    const bundle = await build({ bundle: true, write: false, stdin: {
      resolveDir: process.cwd(), contents: `
        import { AppBridge, PostMessageTransport } from '@modelcontextprotocol/ext-apps/app-bridge';
        const frame = document.querySelector('iframe');
        const bridge = new AppBridge(null, { name:'test', version:'1' }, { serverTools:{}, updateModelContext:{} });
        bridge.oncalltool = request => window.requestTool(request);
        bridge.onupdatemodelcontext = async data => {
          frame.dataset.selection = data.structuredContent.target;
          return {};
        };
        window.present = data => bridge.sendToolResult(data);
        window.ready = new Promise(resolve => { bridge.oninitialized = () => resolve(bridge.getAppVersion()?.version); });
        window.connected = bridge.connect(new PostMessageTransport(frame.contentWindow, frame.contentWindow));
      `,
    } });
    await page.addScriptTag({ content: bundle.outputFiles[0]!.text });
    const appVersion = await page.evaluate(async ({ html, result }) => {
      const host = window as Window & { connected?: Promise<void>; ready?: Promise<string>; present?: (result: unknown) => Promise<void> };
      await host.connected;
      document.querySelector('iframe')!.srcdoc = html;
      const appVersion = await host.ready;
      await host.present!(result);
      return appVersion;
    }, { html: resource.text, result: proposal });
    expect(appVersion).toBe(client.getServerVersion()?.version);
    const frame = page.frameLocator('iframe');
    const click = (name: string) => frame.getByRole('button', { name, exact: true }).click();
    await expect(frame.locator('.art-grid img')).toHaveJSProperty('naturalWidth', 320);
    await page.evaluate(result => (window as Window & { present?: (r: unknown) => Promise<void> }).present!(result), card);
    await click('Begin adventure');
    await expect(frame.locator('#app')).toHaveAttribute('data-wayfarer-style', 'comic');
    await click('Select object');
    await click('Garden gate');
    await expect(page.locator('iframe')).toHaveAttribute('data-selection', 'gate');
    await click('Inventory');
    await click('Bottled rain');
    await click('Moonflower');
    await expect(frame.locator('#progress-count')).toHaveText('1 / 1');
    await expect(frame.locator('#autosave-status')).toHaveText('Saving…');
    await frame.locator('#app').screenshot({ path: info.outputPath('mcp.png') });
    const resume = await call('play_adventure', { ...styled, playthroughId: card.structuredContent!.playthroughId });
    await page.evaluate(result => (window as Window & { present?: (r: unknown) => Promise<void> }).present!(result), resume);
    await expect(frame.locator('#welcome[hidden]')).toHaveCount(0);
    acknowledge();
    await click('Continue adventure');
    await expect(frame.locator('#progress-count')).toHaveText('1 / 1');
    await click('Actions');
    await click('Talk');
    await click('Garden gate');
    await expect(frame.locator('#ending')).toBeVisible();
    await expect(frame.locator('#autosave-status')).toHaveText('Progress saved');
    expect(errors).toEqual([]);
    const output = await call('export_adventure', styled);
    const zip = unzipSync(await readFile(String(output.structuredContent!.archivePath)));
    const catalog = parse(strFromU8(zip['games/catalog.yaml']!));
    expect(catalog).toHaveLength(1);
    expect(loadGame(parse(strFromU8(zip[catalog[0].path]!))).version).toBe(4);
    expect(zip['index.html']).toBeDefined();
    expect(zip['art/fantasy-v1-background-garden.svg']).toBeDefined();
    expect(zip['art/mark.svg']).toBeDefined();
    expect(zip['art/garden.svg']).toBeUndefined();
    expect(strFromU8(zip['art/credits.json']!)).toContain('fantasy');
    const original = await call('inspect_adventure', { ...ref, full: true });
    expect(original.structuredContent?.game).toMatchObject({ scenes: { garden: { background: 'art/garden.svg' } } });
    expect(zip['games/glasshouse/game.yaml']).toBeUndefined();
    // Run the exported site with only its ZIP contents available.
    const types: Record<string, string> = {
      '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
      '.html': 'text/html', '.woff2': 'font/woff2', '.yaml': 'application/yaml',
    };
    await page.route('https://published.example/**', route => {
      const name = new URL(route.request().url()).pathname.slice(1) || 'index.html';
      const file = zip[name];
      return file ? route.fulfill({ body: Buffer.from(file), contentType: types[extname(name)] }) : route.abort();
    });
    await page.goto('https://published.example/');
    await expect(page.locator('#game-title')).toHaveText('The Listening Gate');
    await page.getByRole('button', { name: 'Begin adventure' }).click();
    await expect(page.locator('#scene-name')).toHaveText('The Glasshouse');
    await page.goto('https://published.example/docs.html#chat');
    await expect(page.locator('#chat')).toContainText('The Listening Gate');
    await page.getByRole('link', { name: 'Play a game' }).click();
    await expect(page.locator('#game-title')).toHaveText('The Listening Gate');
    expect(errors).toEqual([]);
    const restored = await call('restore_adventure', { projectId, revision: 1, baseRevision: 4 });
    expect(restored.structuredContent?.revision).toBe(5);
  } finally {
    await client.close();
  }
});
