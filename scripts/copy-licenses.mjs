import { copyFile, mkdir } from 'node:fs/promises';

const destination = new URL('../public/licenses/', import.meta.url);
await mkdir(destination, { recursive: true });
await copyFile(new URL('../LICENSE', import.meta.url), new URL('wayfarer-MIT.txt', destination));
const licenses = [
  ['zod/LICENSE', 'zod-MIT.txt'],
  ['marked/LICENSE.md', 'marked-MIT.txt'],
  ['yaml/LICENSE', 'yaml-ISC.txt'],
  ['@fontsource-variable/dm-sans/LICENSE', 'DM-Sans-OFL.txt'],
  ['@fontsource-variable/space-grotesk/LICENSE', 'Space-Grotesk-OFL.txt'],
];
for (const [source, name] of licenses)
  await copyFile(new URL(`../node_modules/${source}`, import.meta.url), new URL(name, destination));
process.stdout.write('Copied project, runtime-library, and font licenses into public/licenses.\n');
