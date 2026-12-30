import { expect, test } from '@playwright/test';
import { PNG } from 'pngjs';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { CallToolResultSchema } from '@modelcontextprotocol/sdk/types.js';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';

test('Streamable HTTP, restart recovery, single-use links and standalone preview', async ({ page }, info) => {
  const directory = info.outputPath('http');
  let projectId: unknown;
  for (const restart of [false, true]) {
    const child = spawn(process.execPath, ['build/server.mjs', '--http'], {
      env: { WAYFARER_HOME: directory, PORT: '0' }, stdio: ['ignore', 'ignore', 'pipe'],
    });
    const client = new Client({ name: 'wayfarer-http', version: '1' });
    try {
      const lines = createInterface({ input: child.stderr });
      let endpoint = '';
      for await (const line of lines) {
        if (line.startsWith('Wayfarer listening on ')) {
          endpoint = 'http://' + line.split(' ').at(-1);
          break;
        }
      }
      const url = new URL(endpoint);
      await client.connect(new StreamableHTTPClientTransport(url));
      const call = async (name: string, args: Record<string, unknown>) => {
        const result = CallToolResultSchema.parse(await client.callTool({ name, arguments: args }));
        if (result.isError) throw new Error(JSON.stringify(result.content));
        return result.structuredContent!;
      };
      if (!restart) {
        expect((await fetch(url, { method: 'POST', headers: { Origin: 'https://unrelated.example' } })).status).toBe(403);
        projectId = (await call('create_adventure', { templateId: 'glasshouse', title: 'Test </script> & 花' })).projectId;
        const brief = await call('generate_artwork', {projectId, revision: 1, prompt: 'Dusk', kind: 'background'});
        expect(brief.status).toBe('awaiting_image');
        expect(brief.handoff).not.toHaveProperty('inbox');
        await expect(call('import_artwork', {name:'Rain', author:'Test', license:'CC0',
          kind:'icon', inboxFile:'rain.png'})).rejects.toThrow(/local stdio/);
        const png = new PNG({ width: 16, height: 16 });
        png.data.fill(255);
        const imported = await call('import_artwork', { name: 'Rain', author: 'Test', license: 'CC0',
          kind: 'icon', png: PNG.sync.write(png).toString('base64') });
        await call('compose_scene', { projectId, baseRevision: 1, scene: 'garden', icons: [{ item: 'rain', path: imported.path }] });
        await expect(call('generate_character', { provider: 'openai', prompt: 'Test' })).rejects.toThrow(/local stdio/);
        continue;
      }
      expect((await call('list_adventures', {})).projects).toMatchObject([{ projectId, revision: 2 }]);
      const ref = { projectId, revision: 2 };
      const { previewUrl } = await call('play_adventure', { ...ref, browserPreview: true });
      await page.goto(String(previewUrl));
      await expect(page.locator('#welcome-title')).toHaveText('Test </script> & 花');
      await page.getByRole('button', { name: 'Begin adventure' }).click();
      await expect(page.locator('#scene')).toBeVisible();
      const { downloadUrl } = await call('export_adventure', ref);
      expect((await fetch(String(downloadUrl))).headers.get('content-type')).toContain('application/zip');
      expect((await fetch(String(downloadUrl))).status).toBe(404);
    } finally {
      await client.close();
      child.kill();
    }
  }
});
