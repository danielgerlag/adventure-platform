import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { PNG } from 'pngjs';
import { expect, it } from 'vitest';
import { openStore, projects } from '../mcp/server/store';
import { artCommand } from '../mcp/art/cli';

it('round trips a credit-bearing community pack, isolates users and rejects partial installs', () => {
  const home = mkdtempSync(join(tmpdir(), 'way-art-'));
  const db = openStore(home);
  try {
    const a = projects(db,'alice').art;
    const b = projects(db,'bob').art;
    const png = new PNG({width:16,height:16});
    png.data.fill(255);
    const file = join(home,'coin.png');
    const pack = join(home,'loot.json');
    writeFileSync(file, PNG.sync.write(png));
    const item = artCommand(a,['import',file,'icon','CC0','Ada']) as {path:string};
    expect(() => b.read(item.path)).toThrow(/Unknown artwork/);
    artCommand(a,['pack','loot','1.0.0',pack,item.path]);
    artCommand(b,['install',pack]);
    const found = b.search('coin','icon','loot');
    expect(found.total).toBe(1);
    expect(found.assets[0]).toMatchObject({ name:'coin.png', author:'Ada', license:'CC0' });
    expect(b.read(found.assets[0]!.path).data).toEqual(a.read(item.path).data);
    const bad = {pack:'broken',version:'1.0.0',author:'Ada',license:'CC0',
      assets:[{name:'key',kind:'icon',png:a.read(item.path).data},{name:'fake',kind:'icon',png:'<svg/>'}]};
    expect(() => b.install(bad)).toThrow();
    expect(b.search('',undefined,'broken').total).toBe(0);
    expect(() => b.read('../studio.sqlite')).toThrow();
    expect(() => artCommand(a,['export',item.path,file])).toThrow();
  } finally { db.close(); rmSync(home,{recursive:true,force:true}); }
});
