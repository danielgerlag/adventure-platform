import { build } from 'esbuild';
import { build as buildSite } from 'vite';
import { siteFiles } from './assets.mjs';
import { cp, readFile, writeFile, rm } from 'node:fs/promises';
import './view/build.mjs';

const manifest = JSON.parse(await readFile('package.json', 'utf8'));
const lock = JSON.parse(await readFile('package-lock.json', 'utf8'));
const runtime = ['@modelcontextprotocol/ext-apps', '@modelcontextprotocol/sdk', 'cross-spawn', 'express', 'jose', 'fflate', 'pngjs', 'zod', 'yaml'];
await build({
  entryPoints: ['mcp/server/main.ts'], outfile: 'build/server.mjs', platform: 'node',
  bundle: true, packages: 'external', format: 'esm', target: 'node24',
  banner: { js: '#!/usr/bin/env node' },
});
await rm('build/site', { recursive: true, force: true });
await buildSite({ build: { outDir: 'build/site', copyPublicDir: false } });
for (const file of siteFiles) await cp('public/' + file, 'build/site/' + file);
await cp('LICENSE', 'build/LICENSE');
await cp('mcp/npm.md', 'build/README.md');
await cp('mcp/cli.mjs', 'build/cli.mjs');
await rm('build/skills', { recursive: true, force: true });
await cp('skills/wayfarer/SKILL.md', 'build/skills/wayfarer/SKILL.md');
await writeFile('build/package.json', JSON.stringify({
  name: 'wayfarer-mcp', version: manifest.version, license: manifest.license,
  repository: manifest.repository, publishConfig: manifest.publishConfig,
  description: 'Create, test and play Wayfarer adventures via MCP Apps',
  type: 'module', engines: {node: '>=24'}, bin: { 'wayfarer-mcp': 'cli.mjs' },
  files: ['cli.mjs', 'server.mjs', 'player.html', 'site', 'skills',
    'plugins/local/portable/.agents/plugins/marketplace.json', 'plugins/local/portable/plugins/wayfarer',
    'plugins/local/claude/.claude-plugin/marketplace.json', 'plugins/local/claude/plugins/wayfarer',
  ],
  dependencies: Object.fromEntries(runtime.map(name => [name, lock.packages['node_modules/' + name].version])),
}, null, 2) + '\n');

// Include the two relocatable marketplace layouts in the installable CLI.
await import('./plugins/build.mjs');
