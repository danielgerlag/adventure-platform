import { PNG } from 'pngjs';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { it, expect } from 'vitest';
import { hostBrief, registerDirector } from '../mcp/art/director';
import { builtin, standard } from '../mcp/art/library';
import { openStore, projects } from '../mcp/server/store';
import { demo } from './fixtures';

it('merges project art notes across restarts and guards the approved sprite even on stale edits', () => {
  const home = mkdtempSync(join(tmpdir(), 'way-direct-'));
  let db = openStore(home);
  try {
    const store = projects(db, 'alice');
    const ref = store.commit(randomUUID(), 0, demo);
    store.direct(ref, { style: 'watercolor', palette: 'amber', lockedCharacter: demo.player.sprite });
    store.direct(ref, { palette: null, lighting: 'dusk' });
    db.close();
    db = openStore(home);
    const next = projects(db, 'alice');
    expect(next.direction(ref.projectId)).toEqual({ style: 'watercolor', lighting: 'dusk', lockedCharacter: demo.player.sprite });
    expect(projects(db, 'bob').direction(ref.projectId)).toEqual({});
    expect(() => projects(db, 'bob').direct(ref, { style: 'other' })).toThrow();
    const changed = { ...demo, player: { ...demo.player, sprite: builtin('noir','character',0).path } };
    expect(() => next.commit(ref.projectId, 1, changed)).toThrow(/locked/);
    const newer = next.commit(ref.projectId, 1, demo);
    expect(() => next.direct(ref, { lockedCharacter: null })).toThrow(/Stale/);
    next.direct(newer, { lockedCharacter: null });
    expect(next.commit(ref.projectId, 2, changed).revision).toBe(3);
    expect(next.direction(ref.projectId)).toEqual({ style: 'watercolor', lighting: 'dusk' });
  } finally { db.close(); rmSync(home, {recursive:true, force:true}); }
});

it('builds host briefs with scene layout and scoped references over MCP without a billed provider', async () => {
  const home = mkdtempSync(join(tmpdir(), 'way-brief-'));
  const db = openStore(home);
  const client = new Client({name:'test',version:'1'});
  const server = new McpServer({name:'test',version:'1'});
  try {
    const store = projects(db, 'alice');
    const ref = store.commit(randomUUID(), 0, demo);
    const [left, right] = InMemoryTransport.createLinkedPair();
    registerDirector(server, store, false, (art, id) => art.read(id));
    await server.connect(right);
    await client.connect(left);
    const direct = (changes: object) => client.callTool({name:'direct_artwork', arguments:{ ...ref, ...changes }});
    const reference = builtin('fantasy','background',0).path;
    expect((await direct({ references:['arbitrary'] })).isError).toBe(true);
    expect((await direct({ lockedCharacter:reference })).isError).toBe(true);
    const png = PNG.sync.write(new PNG({width:24, height:24, fill:true})).toString('base64');
    const icon = store.art.save({...standard, name:'stamp', kind:'icon', pack:'imports', tags:''}, png);
    const notes = { style:'woodcut', references:[reference,icon.path], lockedCharacter:demo.player.sprite };
    expect((await direct(notes)).structuredContent).toMatchObject({direction:notes});
    const args = { ...ref, kind:'background' as const, scene:'dock', prompt:'port', variations:3 };
    const response = await client.callTool({name:'brief_artwork',arguments:args});
    expect(response.structuredContent).toMatchObject({
      status:'awaiting_image', references:[demo.player.sprite, reference, icon.path], provider:'host',
      attached:[icon.path], omitted:[demo.player.sprite, reference],
      layout:{walkable:demo.scenes.dock!.walkable, spawn:demo.scenes.dock!.spawn},
      fallback:[{tool:'search_artwork'}, {tool:'generate_artwork',provider:'local'}],
    });
    expect(response.content).toMatchObject([{type:'text'},{type:'image', mimeType:'image/png', data:png}]);
    expect(JSON.stringify(response.structuredContent)).not.toContain(png);
    const brief = hostBrief(store, false, args);
    expect(brief.handoff).not.toHaveProperty('inbox');
    expect(brief.briefs[0]!.prompt).toContain('woodcut');
    expect(new Set(brief.briefs.map(b => b.prompt)).size).toBe(3);
    expect(() => hostBrief(store,false,{...args,scene:'constructor'})).toThrow(/Unknown scene/);
    expect(() => hostBrief(store,false,{...args,revision:undefined})).toThrow();
    expect((await direct({ lockedCharacter:null })).structuredContent).toMatchObject({direction:{style:'woodcut'}});
    expect(store.direction(ref.projectId).lockedCharacter).toBeUndefined();
  } finally { await client.close(); await server.close(); db.close(); rmSync(home,{recursive:true,force:true}); }
});
