import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

function profile(t) {
  const home = mkdtempSync(join(tmpdir(), 'wayfarer profile '));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const env = { HOME: home, USERPROFILE: home, PATH: process.env.PATH, SystemRoot: process.env.SystemRoot };
  function run(...args) {
    const result = spawnSync(process.execPath, [resolve('build/cli.mjs'), ...args], { cwd: home, env, encoding: 'utf8' });
    if (result.error) throw result.error;
    if (result.status !== 0) throw new Error(result.stderr);
    return result.stdout;
  }
  return { home, run, env };
}

async function checkServer(home, { command, args }) {
  const client = new Client({ name: 'wayfarer-install-test', version: '1' });
  try {
    await client.connect(new StdioClientTransport({
      command, args, cwd: home, env: { WAYFARER_HOME: join(home, 'games') },
    }));
    const { tools } = await client.listTools();
    assert.ok(tools.some(tool => tool.name === 'edit_adventure'));
    // Hosts that decode items as one schema cannot load Draft 7 tuples.
    function checkItems(schema, path) {
      if (!schema || typeof schema !== 'object') return;
      assert.ok(!Array.isArray(schema.items), path + '.items must be a single schema');
      for (const [key, value] of Object.entries(schema)) checkItems(value, path + '.' + key);
    }
    for (const tool of tools) checkItems(tool.inputSchema, tool.name);
    const result = await client.callTool({ name: 'create_adventure', arguments: { title: 'First game', templateId: 'glasshouse' } });
    assert.equal(result.structuredContent?.revision, 1);
    const edited = await client.callTool({ name: 'edit_adventure', arguments: {
      projectId: result.structuredContent.projectId, baseRevision: 1,
      operations: [{ op: 'set_metadata', title: 'Second draft' }],
    } });
    assert.equal(edited.structuredContent?.revision, 2);
    assert.equal(edited.structuredContent?.title, 'Second draft');
  } finally {
    await client.close();
  }
}

test('dry runs and invalid commands do not install, invoke native apps or open SQLite', t => {
  const { home, run } = profile(t);
  for (const app of ['claude', 'claude-code', 'codex', 'chatgpt', 'antigravity'])
    assert.match(run('install', app, '--dry-run'), /Dry run/);
  assert.throws(() => run('install', 'bogus'), /Usage/);
  assert.throws(() => run('uninstall', 'codex', '--config', 'x'), /Claude Desktop/);
  assert.deepEqual(readdirSync(home), []);
});

test('Claude Desktop preserves settings, backs up once and launches after a repeated install', async t => {
  const { home, run } = profile(t);
  const config = join(home, 'Claude config.json');
  const args = ['claude-desktop', '--config', config];
  const initial = { preferences: { theme: 'dark' }, mcpServers: { existing: { command: 'other' } } };
  writeFileSync(config, JSON.stringify(initial));
  run('install', ...args);
  run('install', ...args);
  const backups = readdirSync(home).filter(name => name.endsWith('.bak'));
  assert.equal(backups.length, 1);
  assert.equal(readFileSync(join(home, backups[0]), 'utf8'), JSON.stringify(initial));
  const server = JSON.parse(readFileSync(config, 'utf8')).mcpServers.wayfarer;
  await checkServer(home, server);
  assert.throws(() => run('uninstall', 'claude', '--config', 'other.json'), /same settings path/);
  run('uninstall', ...args);
  run('uninstall', ...args);
  assert.deepEqual(JSON.parse(readFileSync(config, 'utf8')), initial);
  assert.ok(!existsSync(server.args[0]));
  assert.ok(existsSync(join(home, 'games', 'studio.sqlite')));
});

test('refuses malformed settings and user-owned registrations', t => {
  const { home, run } = profile(t);
  for (const data of ['{invalid', '[]', '{"mcpServers":[]}', '{"mcpServers":{"wayfarer":{"command":"custom"}}}']) {
    const file = join(home, 'settings.json');
    writeFileSync(file, data);
    assert.throws(() => run('install', 'claude', '--config', file));
    assert.equal(readFileSync(file, 'utf8'), data);
    assert.ok(!existsSync(join(home, '.wayfarer')));
  }
});

test('ChatGPT registers a resolvable local source and preserves other plugins', t => {
  const { home, run } = profile(t);
  const folder = join(home, '.agents', 'plugins');
  mkdirSync(folder, { recursive: true });
  const file = join(folder, 'marketplace.json');
  const initial = { name: 'custom', plugins: [{ name: 'anything-else' }] };
  writeFileSync(file, JSON.stringify(initial));
  run('install', 'chatgpt');
  assert.match(run('install', 'chatgpt'), /finish installation/);
  const { plugins } = JSON.parse(readFileSync(file, 'utf8'));
  assert.equal(plugins.length, 2);
  const root = join(home, plugins[1].source.path);
  for (const name of ['plugin.json', 'mcp.json', 'skills/wayfarer/SKILL.md', 'server/server.mjs'])
    assert.ok(existsSync(join(root, name)));
  run('uninstall', 'chatgpt');
  assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')), initial);
});

test('Antigravity installs an executable plugin and protects local modifications', async t => {
  const { home, run } = profile(t);
  const root = join(home, '.gemini', 'config', 'plugins', 'wayfarer');
  run('install', 'antigravity');
  const server = JSON.parse(readFileSync(join(root, 'mcp.json'), 'utf8')).mcpServers.wayfarer;
  const native = JSON.parse(readFileSync(join(root, 'mcp_config.json'), 'utf8')).mcpServers.wayfarer;
  assert.deepEqual(native, { command: server.command, args: server.args });
  await checkServer(home, { command: process.execPath, args: [server.args[0].replace('${PLUGIN_ROOT}', root)] });
  writeFileSync(join(root, 'personal.txt'), 'keep');
  for (const verb of ['install', 'uninstall']) assert.throws(() => run(verb, 'antigravity'), /modified/);
  assert.equal(readFileSync(join(root, 'personal.txt'), 'utf8'), 'keep');
});

test('resumes interrupted native installs and removals', { skip: process.platform === 'win32' }, t => {
  const { home, run, env } = profile(t);
  env.PATH = home + ':' + env.PATH;
  // Simulate both native mutations failing once. Duplicate adds and removes fail.
  writeFileSync(join(home, 'codex'), `#!/usr/bin/env node
const fs = require('node:fs');
const args = process.argv.slice(3);
const state = fs.existsSync('state') ? JSON.parse(fs.readFileSync('state')) : {};
const respond = obj => console.log(JSON.stringify(obj));
const write = () => fs.writeFileSync('state', JSON.stringify(state));
if (args[0] === 'marketplace') {
  if (args[1] === 'list') respond({ marketplaces: state.root ? [{ name: 'wayfarer-studio', root: state.root }] : [] });
  if (args[1] === 'add') {
    if (state.root) process.exit(1);
    state.root = args[2];
  }
  if (args[1] === 'remove') {
    if (!state.retried) { state.retried = true; write(); process.exit(1); }
    delete state.root;
  }
} else if (args[0] === 'list') respond({ installed: state.plugin ? [{ pluginId: state.plugin }] : [] });
else if (args[0] === 'add') {
  if (!state.attempted) { state.attempted = true; write(); process.exit(1); }
  state.plugin = args[1];
} else if (args[0] === 'remove') {
  if (!state.plugin) process.exit(1);
  delete state.plugin;
}
write();
`, { mode: 0o700 });
  const root = join(home, '.wayfarer', 'install', 'codex');
  assert.throws(() => run('install', 'codex'), /add failed/);
  assert.ok(existsSync(join(root, '.agents', 'plugins', 'marketplace.json')));
  run('install', 'codex');
  assert.throws(() => run('uninstall', 'codex'), /marketplace failed/);
  run('uninstall', 'codex');
  assert.ok(!existsSync(root));
});

test('Claude Code refreshes an existing user install without updating a project install', { skip: process.platform === 'win32' }, t => {
  const { home, run, env } = profile(t);
  env.PATH = home + ':' + env.PATH;
  const pluginId = 'wayfarer@wayfarer-studio';
  writeFileSync(join(home, 'claude'), `#!/usr/bin/env node
const fs = require('node:fs');
const args = process.argv.slice(3);
const state = fs.existsSync('state') ? JSON.parse(fs.readFileSync('state')) : {};
const respond = obj => console.log(JSON.stringify(obj));
if (args[0] === 'marketplace') {
  if (args[1] === 'list') respond(state.root ? [{name:'wayfarer-studio', installLocation:state.root}] : []);
  if (args[1] === 'add') state.root = args[2];
} else if (args[0] === 'list') {
  respond([{id:'wayfarer@wayfarer-studio',scope:state.scope || 'project'}]);
} else {
  fs.appendFileSync('actions', args.join(' ') + '\\n');
  if (args[0] === 'install') state.scope = 'user';
}
fs.writeFileSync('state',JSON.stringify(state));
`, { mode: 0o700 });
  run('install', 'claude-code');
  run('install', 'claude-code');
  // Simulate a user removing their own install and retaining a project copy.
  const state = join(home, 'state');
  writeFileSync(state, JSON.stringify({ ...JSON.parse(readFileSync(state)), scope: 'project' }));
  run('install', 'claude-code');
  assert.deepEqual(readFileSync(join(home, 'actions'), 'utf8').trim().split('\n'), [
    'install ' + pluginId, 'update ' + pluginId + ' --scope user', 'install ' + pluginId,
  ]);
});
