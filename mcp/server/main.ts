import { ensureInbox } from '../art/ingest.js';
import { artCommand } from '../art/cli.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { homedir } from 'node:os';
import { resolve } from 'node:path';
import { localExport } from './files.js';
import { configuration } from './auth.js';
import { serve } from './http.js';
import { openStore, projects } from './store.js';
import { studio } from './tools.js';

const directory = resolve(process.env.WAYFARER_HOME || resolve(homedir(), '.wayfarer'));
const db = openStore(directory);
if (process.argv[2] === 'art') {
  try { console.log(JSON.stringify(artCommand(projects(db, 'local').art, process.argv.slice(3)), null, 2)); }
  catch (error) { console.error(error instanceof Error ? error.message : 'Art command failed.'); process.exitCode = 1; }
  finally { db.close(); }
} else if (process.argv[2] === '--http') {
  const port = Number(process.env.PORT ?? 3210);
  const auth = configuration(process.env);
  const host = auth ? '0.0.0.0' : '127.0.0.1';
  const listener = serve(db, port, auth).listen(port, host, () => {
    const address = listener.address();
    if (address && typeof address === 'object') console.error('Wayfarer listening on %s:%d/mcp', host, address.port);
  });
} else {
  if (process.argv.length > 2) throw new Error('Usage: wayfarer-mcp [--http]');
  ensureInbox();
  const store = projects(db, 'local');
  const server = studio(store, localExport(directory, store.art), true);
  server.server.onclose = () => db.close();
  await server.connect(new StdioServerTransport());
}
