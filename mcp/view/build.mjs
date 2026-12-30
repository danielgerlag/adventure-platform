import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

const root = fileURLToPath(new URL('.', import.meta.url));
const out = new URL('../../build/', import.meta.url);
const { output } = await build({
  root,
  configFile: false,
  publicDir: false,
  plugins: [viteSingleFile()],
  build: {
    write: false,
    modulePreload: false,
    license: { fileName: 'licenses.md' },
    rollupOptions: { input: fileURLToPath(new URL('player.html', import.meta.url)) },
  },
});

// The host only receives the HTML resource. Keep the dependency notices in it.
const html = output.find(file => file.fileName === 'player.html');
const notices = output.find(file => file.fileName === 'licenses.md');
if (!html || !notices || output.length !== 2) throw new Error('Expected one HTML file and a license report.');
if (!html.source.includes('<!--wayfarer-preview-->')) throw new Error('Missing browser preview placeholder.');
const copyrights = await Promise.all(['wayfarer-MIT', 'DM-Sans-OFL', 'Space-Grotesk-OFL'].map(name =>
  readFile(new URL(`../../public/licenses/${name}.txt`, import.meta.url), 'utf8')));
const text = [...copyrights, notices.source].join('\n').replaceAll('-->', '--&gt;');
const resource = `${html.source}\n<!--\n${text}\n-->\n`;
await mkdir(out, { recursive: true });
await writeFile(new URL('player.html', out), resource);
console.log(`Built build/player.html (${Buffer.byteLength(resource)} bytes)`);
