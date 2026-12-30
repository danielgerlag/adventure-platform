#!/usr/bin/env node
import spawn from 'cross-spawn';
import { createHash, randomUUID } from 'node:crypto';
import {
  cpSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync,
  renameSync, rmSync, writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual, parseArgs } from 'node:util';

const help = `Usage
  wayfarer-mcp [--http]                     Start the MCP server (default stdio)
  wayfarer-mcp art list | search <words> | install <pack.json>
  wayfarer-mcp art import <file.png> <kind> <license> <author>
  wayfarer-mcp art pack <name> <version> <file.json> <paths...>
  wayfarer-mcp art export <asset path> <file>
  wayfarer-mcp install <app> [--dry-run]    Set up this user's local plugin
  wayfarer-mcp uninstall <app> [--dry-run]  Remove the integration, keeping games

Apps
  claude-desktop   Register the local server in Claude Desktop (alias claude)
  claude-code      Install the plugin using the claude CLI
  antigravity      Install the global Antigravity plugin
  codex            Install the plugin using the codex CLI
  chatgpt          Add to the ChatGPT desktop marketplace, then install in Plugins

Use --config <file> to override the Claude Desktop JSON location.
Close desktop apps before changing their settings. Restart them afterwards.`;

const home = homedir();
const marketplace = 'wayfarer-studio';
const pluginId = 'wayfarer@' + marketplace;
const bundle = fileURLToPath(new URL('./plugins/local/', import.meta.url));

function desktopConfig() {
  const folder = process.platform === 'darwin' ? join(home, 'Library', 'Application Support')
    : process.platform === 'win32' ? process.env.APPDATA : process.env.XDG_CONFIG_HOME || join(home, '.config');
  if (!folder) throw new Error('Cannot locate the Claude Desktop settings. Specify --config <file>.');
  return join(folder, 'Claude', 'claude_desktop_config.json');
}

function stat(path) {
  return lstatSync(path, { throwIfNoEntry: false });
}

// Only replace or remove an unmodified directory created by this installer.
const marker = '.wayfarer-install';
function fingerprint(root) {
  const hash = createHash('sha256');
  for (const name of readdirSync(root, { recursive: true }).sort()) {
    if (name === marker) continue;
    const path = join(root, name);
    const entry = lstatSync(path);
    if (!entry.isFile() && !entry.isDirectory()) throw new Error('Unexpected link or special file at ' + path);
    hash.update(JSON.stringify([name, entry.isFile() ? entry.size : null]));
    if (entry.isFile()) hash.update(readFileSync(path));
  }
  return hash.digest('hex');
}

function verifyInstall(path, app, config) {
  if (!stat(path)) return false;
  const receipt = join(path, marker);
  const saved = stat(path).isDirectory() && stat(receipt)?.isFile()
    ? JSON.parse(readFileSync(receipt, 'utf8')) : {};
  if (saved.app !== app || saved.digest !== fingerprint(path)) {
    throw new Error('Refusing to change an unmanaged or modified installation at ' + path);
  }
  if (saved.config !== config) throw new Error('Use the same settings path as the original install: ' + saved.config);
  return saved;
}

function readConfig(file, fallback) {
  if (!stat(file)) return { data: fallback };
  if (!stat(file).isFile()) throw new Error('Expected a regular settings file at ' + file);
  const original = readFileSync(file, 'utf8');
  let data;
  try { data = JSON.parse(original.replace(/^\uFEFF/, '')); }
  catch { throw new Error('Invalid JSON in ' + file + '. No settings changed.'); }
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Expected a JSON object in ' + file);
  return { original, data };
}

function writeConfig(file, original, data) {
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  const tmp = file + '.' + randomUUID();
  try {
    writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
    if ((stat(file) ? readFileSync(file, 'utf8') : undefined) !== original)
      throw new Error('Settings changed during installation. Retry after closing the app.');
    if (original !== undefined) {
      const backup = tmp + '.bak';
      writeFileSync(backup, original, { flag: 'wx', mode: 0o600 });
      console.log('Backed up ' + backup);
    }
    renameSync(tmp, file);
  } finally {
    rmSync(tmp, { force: true });
  }
}

function settings(app, root, config, remove, owned) {
  const desktop = app === 'claude-desktop';
  const file = desktop ? config : join(home, '.agents', 'plugins', 'marketplace.json');
  const { original, data } = readConfig(file, desktop ? {} : { name: 'personal', plugins: [] });
  const before = JSON.stringify(data);
  const conflict = () => { throw new Error('Existing Wayfarer entry in ' + file + ' belongs to another installation or was edited.'); };
  if (desktop) {
    if (Object.hasOwn(data, 'mcpServers') && (!data.mcpServers || Array.isArray(data.mcpServers) || typeof data.mcpServers !== 'object'))
      throw new Error('Expected an mcpServers object in ' + file);
    const entry = { command: process.execPath, args: [join(root, 'server.mjs')] };
    if (Object.hasOwn(data.mcpServers ?? {}, 'wayfarer') &&
        (!owned || !isDeepStrictEqual(data.mcpServers.wayfarer, { ...entry, command: owned.node }))) conflict();
    if (remove) {
      if (data.mcpServers) delete data.mcpServers.wayfarer;
    } else (data.mcpServers ??= {}).wayfarer = entry;
  } else {
    if (!Array.isArray(data.plugins)) throw new Error('Expected a plugins array in ' + file);
    const entry = {
      name: 'wayfarer', source: { source: 'local', path: './.wayfarer/install/chatgpt' },
      category: 'Productivity', policy: { installation: 'AVAILABLE', authentication: 'ON_INSTALL' },
    };
    const matches = data.plugins.filter(item => item?.name === 'wayfarer');
    if (matches.length && (!owned || matches.length !== 1 || !isDeepStrictEqual(matches[0], entry))) conflict();
    if (remove) data.plugins = data.plugins.filter(item => item?.name !== 'wayfarer');
    else if (!matches.length) data.plugins.push(entry);
  }
  console.log('Settings file ' + file);
  return () => { if (before !== JSON.stringify(data)) writeConfig(file, original, data); };
}

function nativePlugin(app, root, remove, dryRun) {
  const claude = app === 'claude-code';
  const command = claude ? 'claude' : 'codex';
  const run = (args, capture = false) => {
    const result = spawn.sync(command, ['plugin', ...args], { stdio: capture ? 'pipe' : 'inherit', encoding: 'utf8' });
    if (result.error) throw result.error;
    if (result.status !== 0) throw new Error(command + ' plugin ' + args[0] + ' failed.');
    return result.stdout;
  };
  const commands = remove
    ? [[claude ? 'uninstall' : 'remove', pluginId], ['marketplace', 'remove', marketplace]]
    : [['marketplace', 'add', root], [claude ? 'install' : 'add', pluginId]];
  if (dryRun) {
    for (const args of commands) console.log(command + ' plugin ' + args.join(' '));
    if (claude && !remove) console.log('For an existing user install: claude plugin update ' + pluginId + ' --scope user');
    return;
  }
  let listed;
  try {
    listed = JSON.parse(run(['marketplace', 'list', '--json'], true));
  } catch {
    throw new Error('Cannot list marketplaces. Check that a current ' + command + ' CLI is on PATH.');
  }
  const existing = (claude ? listed : listed.marketplaces).find(item => item.name === marketplace);
  if (existing && (claude ? existing.installLocation : existing.root) !== root)
    throw new Error('A different ' + marketplace + ' marketplace already exists. Resolve it in ' + command + ' first.');
  if (remove && !existing) return () => {};
  if (existing && !remove) commands.shift();
  if (remove || (existing && claude)) {
    const list = JSON.parse(run(['list', '--json'], true));
    const installed = claude ? list.some(item => item.id === pluginId && item.scope === 'user')
      : list.installed.some(item => item.pluginId === pluginId);
    // A previous uninstall may have removed only the plugin. Claude's install
    // command also succeeds without refreshing an already installed version.
    if (remove && !installed) commands.shift();
    if (!remove && installed) commands[0] = ['update', pluginId, '--scope', 'user'];
  }
  return () => { for (const args of commands) run(args); };
}

function manage(args) {
  const { values, positionals } = parseArgs({ args, allowPositionals: true, options: {
    'dry-run': { type: 'boolean' }, config: { type: 'string' },
  } });
  const [action, target] = positionals;
  const app = target === 'claude' ? 'claude-desktop' : target;
  if (positionals.length !== 2 || !['install', 'uninstall'].includes(action) ||
      !['claude-desktop', 'claude-code', 'antigravity', 'codex', 'chatgpt'].includes(app))
    throw new Error(help);
  if (values.config !== undefined && (app !== 'claude-desktop' || !values.config))
    throw new Error('--config requires a Claude Desktop settings file.');
  const config = app === 'claude-desktop' ? resolve(values.config ?? desktopConfig()) : undefined;
  const remove = action === 'uninstall';
  const dryRun = values['dry-run'];
  const native = app === 'claude-code' || app === 'codex';
  const root = app === 'antigravity' ? join(home, '.gemini', 'config', 'plugins', 'wayfarer')
    : join(home, '.wayfarer', 'install', app);
  const source = native ? join(bundle, app === 'codex' ? 'portable' : 'claude')
    : join(bundle, 'portable', 'plugins', 'wayfarer', app === 'claude-desktop' ? 'server' : '');
  console.log((dryRun ? 'Dry run. ' : '') + action + ' ' + app + ' at ' + root);
  if (config === root || config?.startsWith(root + sep)) throw new Error('Choose a config file outside the installation.');
  const owned = verifyInstall(root, app, config);
  if (remove && !owned) return console.log('No managed installation found.');
  const configure = native ? nativePlugin(app, root, remove, dryRun)
    : app === 'antigravity' ? () => {} : settings(app, root, config, remove, owned);
  if (dryRun) return;
  function discard(path) {
    // A host command may have prompted for input while files changed.
    if (verifyInstall(path, app, config)) rmSync(path, { recursive: true });
  }
  if (remove) {
    configure();
    discard(root);
    console.log('Removed the Wayfarer integration. Saved projects were kept.');
    if (app === 'chatgpt') console.log('If installed, also uninstall the cached plugin in ChatGPT Plugins.');
    return;
  }
  if (!existsSync(source)) throw new Error('Plugin files missing. Run npm run build:plugins or reinstall the MCP package.');
  const digest = fingerprint(source);
  const node = config && process.execPath;
  if (!owned || digest !== owned.digest || node !== owned.node) {
    const stage = root + '.new-' + randomUUID();
    const old = root + '.old-' + randomUUID();
    mkdirSync(dirname(root), { recursive: true, mode: 0o700 });
    try {
      cpSync(source, stage, { recursive: true, errorOnExist: true, force: false });
      writeFileSync(join(stage, marker), JSON.stringify({ app, digest, config, node }));
      if (owned) renameSync(root, old);
      try { renameSync(stage, root); }
      catch (error) {
        if (owned) renameSync(old, root);
        throw error;
      }
      try { configure(); }
      catch (error) {
        // Keep a first native install available if only marketplace registration
        // succeeded. The next command can finish installation or uninstall it.
        if (owned || !native) discard(root);
        if (owned) renameSync(old, root);
        throw error;
      }
      if (owned) discard(old);
    } finally {
      rmSync(stage, { recursive: true, force: true });
    }
  } else configure();
  console.log(app === 'chatgpt'
    ? 'Registered Wayfarer. Restart ChatGPT desktop and select Wayfarer in Plugins to finish installation.'
    : 'Installed Wayfarer. Restart ' + app + ' and start a new chat.');
}

const args = process.argv.slice(2);
if (args[0] === 'art' || !args.length || (args.length === 1 && args[0] === '--http')) await import('./server.mjs');
else if (args.includes('--help') || args.includes('-h')) console.log(help);
else {
  try { manage(args); }
  catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
