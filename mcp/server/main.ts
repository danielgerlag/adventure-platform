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
if (process.argv[2] === '--http') {
  const port = Number(process.env.PORT ?? 3210);
  const auth = configuration(process.env);
  const host = auth ? '0.0.0.0' : '127.0.0.1';
  const listener = serve(db, port, auth).listen(port, host, () => {
    const address = listener.address();
    if (address && typeof address === 'object') console.error('Wayfarer listening on %s:%d/mcp', host, address.port);
  });
} else {
  if (process.argv.length > 2) throw new Error('Usage: wayfarer-mcp [--http]');
  const server = studio(projects(db, 'local'), localExport(directory));
  server.server.onclose = () => db.close();
  await server.connect(new StdioServerTransport());
}
