import express from 'express';
import type { configuration } from './auth.js';
import { hostHeaderValidation } from '@modelcontextprotocol/sdk/server/middleware/hostHeaderValidation.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import type { DatabaseSync } from 'node:sqlite';
import { downloads } from './files.js';
import { projects } from './store.js';
import { studio } from './tools.js';

export function serve(db: DatabaseSync, port: number, auth?: ReturnType<typeof configuration>) {
  const app = express();
  const origin = auth?.origin ?? 'http://127.0.0.1:' + port;
  const links = downloads();
  app.disable('x-powered-by');
  app.use(hostHeaderValidation([new URL(origin).hostname]));
  app.use((_req, res, next) => {
    res.set({ 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff' });
    next();
  });
  app.get('/exports/:token', (req, res) => {
    if (req.method !== 'GET') return res.sendStatus(405);
    const data = links.redeem(req.params.token);
    if (!data) return res.sendStatus(404);
    if (typeof data === 'string') {
      res.set('Content-Security-Policy', "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:; frame-ancestors 'none'");
      return res.type('html').send(data);
    }
    return res.attachment('wayfarer.zip').send(data);
  });
  const metadata = '/.well-known/oauth-protected-resource/mcp';
  if (auth) app.get(metadata, (_req, res) => res.json({
    resource: origin + '/mcp', authorization_servers: [auth.issuer], scopes_supported: ['wayfarer'],
  }));
  app.post('/mcp', async (req, res, next) => {
    if (req.headers.origin && req.headers.origin !== origin) return res.sendStatus(403);
    res.locals.owner = 'local';
    if (auth) {
      try {
        const token = /^Bearer (\S+)$/i.exec(req.headers.authorization ?? '')?.[1];
        if (!token) throw new Error();
        res.locals.owner = await auth.verify(token);
      } catch {
        res.set('WWW-Authenticate', `Bearer resource_metadata="${origin + metadata}", scope="wayfarer"`);
        return res.sendStatus(401);
      }
    }
    next();
  }, express.json({ limit: '1mb', inflate: false }), async (req, res) => {
    const url = auth?.origin ?? 'http://127.0.0.1:' + req.socket.localPort;
    const store = projects(db, res.locals.owner);
    const server = studio(store, (game, browser, save) => links.issue(url, store.art, game, browser, save), false);
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    res.on('close', () => void server.close());
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  });
  app.all('/mcp', (_req, res) => res.set('Allow', 'POST').sendStatus(405));
  return app;
}
