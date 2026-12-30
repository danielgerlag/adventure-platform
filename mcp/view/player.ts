import { version } from '../../package.json';
import { checkpoints } from './checkpoints';
import { App } from '@modelcontextprotocol/ext-apps';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import { loadGame } from '../../src/engine/model';
import { mountPlayer } from '../../src/player/mount';

const app = new App({ name: 'Wayfarer', version }, {}, { autoResize: true });
const handle = z.object({
  projectId: z.string().min(1),
  revision: z.number().int().positive(),
  playthroughId: z.string().min(1),
});
const snapshot = z.object({
  game: z.unknown(),
  images: z.record(z.string(), z.string()),
  save: z.string().optional(),
  sequence: z.number().int().nonnegative().default(0),
});


function bytes(base64: string) {
  return Uint8Array.from(atob(base64), char => char.charCodeAt(0));
}

// Values are always image data. No network requests or inline SVG markup.
function resolve(images: Record<string,string>, path: string) {
  if (!Object.hasOwn(images, path)) throw new Error('Missing artwork: ' + path);
  return path.endsWith('.png') ? 'data:image/png;base64,' + images[path]
    : 'data:image/svg+xml,' + encodeURIComponent(images[path]!);
}

function gallery(input: unknown) {
  const { images, credits } = z.object({
    images: z.record(z.string(), z.string()),
    credits: z.array(z.object({ path: z.string(), pack: z.string(), name: z.string(),
      kind: z.string(), author: z.string(), license: z.string() })),
  }).parse(input);
  const grid = document.createElement('section');
  grid.className = 'art-grid';
  for (const credit of credits) {
    const card = document.createElement('figure');
    const image = document.createElement('img');
    image.src = resolve(images, credit.path);
    image.alt = credit.name;
    const title = document.createElement('strong');
    title.textContent = credit.pack + ' / ' + credit.name;
    const subtitle = document.createElement('small');
    subtitle.textContent = [credit.kind, credit.author, credit.license].join(' · ');
    const path = document.createElement('code');
    path.textContent = credit.path;
    card.append(image, title, subtitle, path);
    grid.append(card);
  }
  root.replaceChildren(grid);
  connection.hidden = true;
}

const preview = document.getElementById('wayfarer-preview');
const root = document.getElementById('app')!;
const connection = document.getElementById('connection')!;
const message = document.getElementById('message')!;
const retry = document.getElementById('retry')!;
let generation = 0;
let dispose: (() => Promise<void>) | undefined;
let draining = Promise.resolve();

function status(text: string, action?: () => void) {
  message.textContent = text;
  retry.hidden = !action;
  retry.onclick = action ?? null;
  connection.hidden = false;
}

function reset() {
  generation++;
  if (dispose) draining = dispose();
  dispose = undefined;
  root.replaceChildren();
}

function checked(result: CallToolResult) {
  if (result.isError) {
    const detail = result.content.find(part => part.type === 'text');
    throw new Error(detail?.text || 'Wayfarer could not complete the request.');
  }
  return result.structuredContent;
}

async function play(result?: CallToolResult) {
  reset();
  const current = generation;
  status('Preparing your adventure…');
  try {
    // Multiple host results can arrive during the same outstanding checkpoint.
    await draining;
    if (generation !== current) return;
    if (result?._meta?.gallery) return gallery(result._meta.gallery);
    const ids = result && handle.parse(checked(result));
    const capabilities = app.getHostCapabilities();
    const canSave = ids && capabilities?.serverTools;
    // Persisted tool results can be older than the last checkpoint. Always read
    // through the host when possible. A restricted host can play the snapshot.
    let data: unknown = result?._meta?.snapshot;
    if (canSave) data = checked(await app.callServerTool({ name: 'load_playthrough', arguments: ids }));
    else if (preview?.textContent) data = JSON.parse(new TextDecoder().decode(bytes(preview.textContent)));
    if (!data) throw new Error('Request a new preview from your agent.');
    if (generation !== current) return;
    const { game, save, sequence, images } = snapshot.parse(data);
    const unmount = await mountPlayer(root, {
      game: loadGame(game),
      resolveAsset: path => resolve(images, path),
      initialSave: save,
      onSave: canSave ? checkpoints(sequence, async (save, sequence) => {
        checked(await app.callServerTool({ name: 'save_playthrough', arguments: { ...ids, save, sequence } }));
      }) : undefined,
      onSelection: ids && capabilities?.updateModelContext ? async (target, sceneId) => {
        await app.updateModelContext({
          structuredContent: { projectId: ids.projectId, revision: ids.revision, sceneId, target },
        });
      } : undefined,
    });
    if (generation !== current) return unmount();
    dispose = unmount;
    connection.hidden = true;
  } catch (error) {
    if (generation !== current) return;
    root.replaceChildren();
    const detail = error instanceof Error ? error.message : String(error);
    status(`Unable to open adventure. ${detail}`, () => void play(result));
  }
}

// Hosts can deliver the first result as soon as the handshake completes.
app.ontoolresult = result => void play(result);
app.ontoolcancelled = () => {
  reset();
  status('Adventure cancelled.');
};
app.onteardown = async () => {
  reset();
  await draining;
  return {};
};
if (preview) void play();
else void app.connect().catch(() => status('Unable to connect to the host.', () => location.reload()));
