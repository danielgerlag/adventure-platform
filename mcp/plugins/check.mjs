import { siteFiles } from '../assets.mjs';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, sep } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { unzipSync, strFromU8 } from 'fflate';

const endpoint = process.argv[2] && new URL(process.argv[2]).href;
const mode = endpoint ? 'remote' : 'local';
for (const host of ['portable', 'claude']) {
  const portable = host === 'portable';
  const archive = unzipSync(await readFile(`build/plugins/${mode}/wayfarer-${host}.zip`));
  const json = file => JSON.parse(strFromU8(archive[file]));
  const manifest = json(portable ? 'plugin.json' : '.claude-plugin/plugin.json');
  assert.equal(manifest.name, 'wayfarer');
  assert.ok(archive['skills/wayfarer/SKILL.md']);
  const { wayfarer } = json(portable ? 'mcp.json' : '.mcp.json').mcpServers;
  if (mode === 'remote') {
    assert.deepEqual(wayfarer, { type: portable ? 'streamable-http' : 'http', url: endpoint });
    assert.ok(!archive['server/server.mjs']);
    continue;
  }

  const site = Object.keys(archive).filter(path => path.startsWith('server/site/'))
    .map(path => path.slice('server/site/'.length)).filter(path => !path.startsWith('assets/'));
  assert.deepEqual(site.sort(), [...siteFiles, 'index.html', 'docs.html'].sort());

  // Launch the actual packaged entry outside the checkout, with no npm install.
  const dir = await mkdtemp(join(tmpdir(), 'wayfarer-plugin-'));
  const client = new Client({ name: 'plugin-check', version: '1.0.0' });
  try {
    for (const [file, bytes] of Object.entries(archive)) {
      const path = join(dir, file);
      assert.ok(path.startsWith(dir + sep));
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, bytes);
    }
    const root = portable ? '${PLUGIN_ROOT}' : '${CLAUDE_PLUGIN_ROOT}';
    assert.deepEqual(wayfarer, { type: 'stdio', command: 'node', args: [root + '/server/server.mjs'] });
    await client.connect(new StdioClientTransport({
      command: process.execPath, args: [wayfarer.args[0].replace(root, dir)], cwd: dir,
      env: { WAYFARER_HOME: join(dir, 'data') },
    }));
    assert.equal(client.getServerVersion()?.version, manifest.version);
    const result = await client.callTool({ name: 'create_adventure', arguments: { title: 'Smoke test', templateId: 'glasshouse' } });
    assert.ok(result.structuredContent?.projectId);
    assert.equal(result.structuredContent?.revision, 1);
  } finally {
    await client.close();
    await rm(dir, { recursive: true, force: true });
  }
}
console.log('Verified Wayfarer plugin archives.');
