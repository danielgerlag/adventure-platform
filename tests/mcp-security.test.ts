import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import { afterEach, expect, it, vi } from 'vitest';
import { configuration } from '../mcp/server/auth';
import { openStore, projects } from '../mcp/server/store';
import { Adventure } from '../src/index';
import { example } from './fixtures';

const env = {
  WAYFARER_ORIGIN: 'https://games.example',
  WAYFARER_ISSUER: 'https://identity.example',
  WAYFARER_JWKS: 'https://identity.example/keys',
};

afterEach(() => { vi.unstubAllGlobals(); });

it('requires complete HTTPS configuration for hosted mode', () => {
  expect(configuration({})).toBeUndefined();
  expect(() => configuration({ WAYFARER_ORIGIN: env.WAYFARER_ORIGIN })).toThrow();
  for (const key of Object.keys(env))
    expect(() => configuration({ ...env, [key]: 'http://example.org' })).toThrow();
});

it('verifies signed access tokens against the configured JWKS, issuer, audience, lifetime and scope', async () => {
  const { publicKey, privateKey } = await generateKeyPair('ES256');
  const jwk = await exportJWK(publicKey);
  vi.stubGlobal('fetch', async (url: string) => {
    expect(String(url)).toBe(env.WAYFARER_JWKS);
    return Response.json({ keys: [jwk] });
  });
  const auth = configuration(env)!;
  const sign = (overrides = {}, key = privateKey) => new SignJWT({
    iss: env.WAYFARER_ISSUER, aud: env.WAYFARER_ORIGIN + '/mcp', sub: 'alice',
    scope: 'openid wayfarer', exp: Math.floor(Date.now() / 1000) + 300, ...overrides,
  }).setProtectedHeader({ alg: 'ES256' }).sign(key);

  await expect(auth.verify(await sign())).resolves.toBe(JSON.stringify([env.WAYFARER_ISSUER, 'alice']));
  for (const claims of [
    { scope: undefined }, { scope: 'wayfarer-other' }, { iss: 'https://other.example' },
    { aud: env.WAYFARER_ORIGIN }, { exp: 1 }, { exp: undefined }, { sub: undefined },
  ]) await expect(auth.verify(await sign(claims))).rejects.toThrow();
  const other = await generateKeyPair('ES256');
  await expect(auth.verify(await sign({}, other.privateKey))).rejects.toThrow();
});

it('isolates project revisions and accepts only ordered, revision-specific checkpoint retries', () => {
  const dir = mkdtempSync(join(tmpdir(), 'wayfarer-test-'));
  const db = openStore(dir);
  try {
    const alice = projects(db, 'alice');
    const bob = projects(db, 'bob');
    const ref = alice.commit('project', 0, example);
    const play = alice.start(ref);
    const adventure = new Adventure(alice.read(ref));
    const initial = adventure.save();
    expect(bob.list()).toEqual([]);
    expect(() => bob.read(ref)).toThrow();
    bob.commit(ref.projectId, 0, { ...example, title: 'Different project' });
    expect(() => bob.snapshot(play)).toThrow();
    expect(() => bob.checkpoint(play, 1, initial)).toThrow();

    const next = alice.commit(ref.projectId, ref.revision, example);
    expect(() => alice.commit(ref.projectId, ref.revision, example)).toThrow(/stale/i);
    expect(() => alice.checkpoint(alice.start(next), 1, initial)).toThrow(/version/);
    expect(alice.checkpoint(play, 1, initial)).toEqual({ sequence: 1 });
    expect(alice.checkpoint(play, 1, initial)).toEqual({ sequence: 1 });
    adventure.interact({ verb: 'use', target: 'flower', item: 'rain' });
    const progress = adventure.save();
    expect(() => alice.checkpoint(play, 1, progress)).toThrow(/conflict/i);
    expect(() => alice.checkpoint(play, 3, progress)).toThrow(/conflict/i);
    alice.checkpoint(play, 2, progress);
    expect(() => alice.checkpoint(play, 1, initial)).toThrow(/conflict/i);
    const snapshot = alice.snapshot(play);
    expect(snapshot.sequence).toBe(2);
    expect(JSON.parse(snapshot.save!)).toEqual(JSON.parse(progress));
  } finally {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
