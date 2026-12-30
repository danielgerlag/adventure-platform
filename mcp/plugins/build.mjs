import { build } from 'esbuild';
import { zipSync, strToU8 } from 'fflate';
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join, relative } from 'node:path';

function endpoint(value) {
  if (value === undefined) return;
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/mcp' || /[?#]/.test(value))
    throw new Error('Expected a public HTTPS /mcp endpoint without credentials, query or fragment.');
  return url.href;
}

// Local installs can move into a host-managed cache. Bundle the server and
// all runtime dependencies so they never resolve against the developer checkout.
async function localRuntime() {
  const { outputFiles, metafile } = await build({
    entryPoints: ['build/server.mjs'], platform: 'node', format: 'esm', target: 'node24',
    bundle: true, write: false, metafile: true,
    banner: { js: "import { createRequire as makeRequire } from 'node:module'; const require = makeRequire(import.meta.url);" },
  });
  const packages = new Set(Object.keys(metafile.inputs).map(path =>
    path.match(/(.*node_modules\/(?:@[^/]+\/)?[^/]+)/)?.[1]).filter(Boolean));
  const notices = [];
  for (const pkg of [...packages].sort()) {
    const license = (await readdir(pkg)).find(file => /^licen[cs]e/i.test(file));
    if (!license) throw new Error('Check license for ' + pkg);
    notices.push(pkg.split('node_modules/').pop(), await readFile(join(pkg, license), 'utf8'));
  }
  const files = {
    'server/server.mjs': outputFiles[0].contents,
    'server/THIRD-PARTY.txt': strToU8(notices.join('\n')),
    'server/player.html': await readFile('build/player.html'),
  };
  for (const entry of await readdir('build/site', { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const path = join(entry.parentPath, entry.name);
    files['server/' + relative('build', path).replaceAll('\\', '/')] = await readFile(path);
  }
  return files;
}

const json = data => strToU8(JSON.stringify(data, null, 2) + '\n');
async function write(path, data) {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, data);
}

if (process.argv.length > 3) throw new Error('Usage: node mcp/plugins/build.mjs [https://host/mcp]');
const url = endpoint(process.argv[2]);
const output = 'build/plugins/' + (url ? 'remote' : 'local');
const { version, description, license } = JSON.parse(await readFile('build/package.json', 'utf8'));
const name = 'wayfarer';
const author = { name: 'Daniel Gerlag' };
const manifest = { name, version, description, license, author, repository: 'https://github.com/danielgerlag/adventure-platform' };
const schemas = 'https://agent-plugins.org/schemas/1.0.0/';
const shared = {
  'skills/wayfarer/SKILL.md': await readFile('build/skills/wayfarer/SKILL.md'),
  LICENSE: await readFile('build/LICENSE'),
  ...(url ? {} : await localRuntime()),
};

for (const host of ['portable', 'claude']) {
  const portable = host === 'portable';
  const server = url
    ? { type: portable ? 'streamable-http' : 'http', url }
    : { type: 'stdio', command: 'node', args: [(portable ? '${PLUGIN_ROOT}' : '${CLAUDE_PLUGIN_ROOT}') + '/server/server.mjs'] };
  const mcpServers = { wayfarer: server };
  const plugin = portable ? {
    'plugin.json': json({ $schema: schemas + 'plugin.schema.json', ...manifest }),
    'mcp.json': json({ $schema: schemas + 'mcp.schema.json', mcpServers }),
    // Antigravity builds without Agent Plugins support read only this native manifest.
    ...(!url && { 'mcp_config.json': json({ mcpServers: {
      wayfarer: { command: server.command, args: server.args },
    } }) }),
    ...shared,
  } : {
    '.claude-plugin/plugin.json': json(manifest),
    '.mcp.json': json({ mcpServers }),
    ...shared,
  };

  const folder = join(output, host);
  const path = './plugins/' + name;
  await rm(join(folder, path), { recursive: true, force: true });
  for (const [file, data] of Object.entries(plugin)) await write(join(folder, path, file), data);
  await write(join(output, 'wayfarer-' + host + '.zip'), zipSync(plugin));
  const catalog = { name: 'wayfarer-studio' };
  if (portable) {
    await write(join(folder, '.agents/plugins/marketplace.json'), json({
      ...catalog,
      plugins: [{ name, source: { source: 'local', path }, category: 'Productivity',
        policy: { installation: 'AVAILABLE', authentication: 'ON_INSTALL' } }],
    }));
  } else {
    await write(join(folder, '.claude-plugin/marketplace.json'), json({
      ...catalog, description, owner: author, plugins: [{ name, source: path, description }],
    }));
  }
  console.log('Built', join(folder, path));
}
