import { build } from 'esbuild';
import { build as buildSite } from 'vite';
import { siteFiles } from './assets.mjs';
import { cp, readFile, writeFile, rm } from 'node:fs/promises';
import './view/build.mjs';

const manifest = JSON.parse(await readFile('package.json', 'utf8'));
const lock = JSON.parse(await readFile('package-lock.json', 'utf8'));
const runtime = ['@modelcontextprotocol/ext-apps', '@modelcontextprotocol/sdk', 'express', 'jose', 'fflate', 'zod', 'yaml'];
await build({
  entryPoints: ['mcp/server/main.ts'], outfile: 'build/server.mjs', platform: 'node',
  bundle: true, packages: 'external', format: 'esm', target: 'node24',
  banner: { js: '#!/usr/bin/env node' },
});
await rm('build/site', { recursive: true, force: true });
await buildSite({ build: { outDir: 'build/site', copyPublicDir: false } });
for (const file of siteFiles) await cp('public/' + file, 'build/site/' + file);
await cp('LICENSE', 'build/LICENSE');
await rm('build/skills', { recursive: true, force: true });
await cp('skills/wayfarer/SKILL.md', 'build/skills/wayfarer/SKILL.md');
await writeFile('build/package.json', JSON.stringify({
  name: 'wayfarer-mcp', version: manifest.version, license: manifest.license,
  description: 'Create, test and play Wayfarer adventures via MCP Apps',
  type: 'module', engines: {node: '>=24'}, bin: { 'wayfarer-mcp': 'server.mjs' },
  files: ['server.mjs', 'player.html', 'site', 'skills'],
  dependencies: Object.fromEntries(runtime.map(name => [name, lock.packages['node_modules/' + name].version])),
}, null, 2) + '\n');
