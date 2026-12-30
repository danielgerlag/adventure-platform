import { library } from '../art/library.js';
import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { Adventure, loadGame, type Game } from '../../src/index.js';

export type Direction = {
  style?: string; palette?: string; lighting?: string; perspective?: string;
  architecture?: string; character?: string; references?: string[]; lockedCharacter?: string;
};
export type Ref = { projectId: string; revision: number };
export type Play = Ref & { playthroughId: string };

export function openStore(directory: string) {
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(join(directory, 'studio.sqlite'));
  db.exec(`
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS artwork (owner TEXT, path TEXT, info TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY (owner,path));
    CREATE TABLE IF NOT EXISTS directions (
      owner TEXT, project TEXT, document TEXT NOT NULL, PRIMARY KEY (owner, project)
    );
    CREATE TABLE IF NOT EXISTS revisions (
      owner TEXT, project TEXT, revision INTEGER, game TEXT NOT NULL,
      PRIMARY KEY (owner, project, revision)
    );
    CREATE TABLE IF NOT EXISTS plays (
      owner TEXT, project TEXT, revision INTEGER, id TEXT, seq INTEGER NOT NULL DEFAULT 0, save TEXT,
      PRIMARY KEY (owner, project, revision, id),
      FOREIGN KEY (owner, project, revision) REFERENCES revisions
    );
  `);
  return db;
}

// The transport supplies the principal. No tool accepts a user ID.
export function projects(db: DatabaseSync, owner: string) {
  function read({ projectId, revision }: Ref) {
    const row = db.prepare('SELECT game FROM revisions WHERE owner=? AND project=? AND revision=?')
      .get(owner, projectId, revision);
    if (!row) throw new Error('Unknown project or revision.');
    return loadGame(JSON.parse(String(row.game)));
  }
  function direction(projectId: string): Direction {
    const row = db.prepare('SELECT document FROM directions WHERE owner=? AND project=?').get(owner, projectId);
    return row ? JSON.parse(String(row.document)) : {};
  }
  // Art notes belong to the project across revisions. Merge only supplied fields
  // inside SQLite so concurrent edits to unrelated fields survive. Null clears a field.
  function direct({projectId, revision}: Ref, changes: { [K in keyof Direction]?: Direction[K] | null }) {
    const patch = JSON.stringify(changes);
    const result = db.prepare(`INSERT INTO directions SELECT ?,?,json_patch('{}',?)
      WHERE (SELECT max(revision) FROM revisions WHERE owner=? AND project=?)=?
      ON CONFLICT(owner,project) DO UPDATE SET document=json_patch(document,?)`)
      .run(owner, projectId, patch, owner, projectId, revision, patch);
    if (!result.changes) throw new Error('Stale revision. Inspect the latest revision before directing artwork.');
    return direction(projectId);
  }
  function commit(projectId: string, base: number, game: Game): Ref {
    const revision = base + 1;
    const source = JSON.stringify({ ...game, version: revision });
    if (Buffer.byteLength(source) > 384_000) throw new Error('Game exceeds the 384 KB project limit.');
    const result = db.prepare(`INSERT INTO revisions SELECT ?,?,?,?
      WHERE COALESCE((SELECT max(revision) FROM revisions WHERE owner=? AND project=?),0)=?
      AND NOT EXISTS (SELECT 1 FROM directions WHERE owner=? AND project=?
        AND json_extract(document,'$.lockedCharacter') <> ?)`)
      .run(owner, projectId, revision, source, owner, projectId, base, owner, projectId, game.player.sprite);
    if (!result.changes) {
      const lock = direction(projectId).lockedCharacter;
      if (lock && lock !== game.player.sprite)
        throw new Error('Player appearance is locked. To replace it, first unlock with direct_artwork lockedCharacter=null.');
      throw new Error('Stale baseRevision. Inspect the latest revision before editing.');
    }
    return { projectId, revision };
  }
  function list() {
    return db.prepare(`SELECT project AS projectId, max(revision) AS revision, json_extract(game,'$.title') AS title
      FROM revisions WHERE owner=? GROUP BY project ORDER BY max(rowid) DESC LIMIT 100`).all(owner);
  }
  function start(ref: Ref): Play {
    read(ref);
    const playthroughId = randomUUID();
    db.prepare('INSERT INTO plays(owner,project,revision,id) VALUES(?,?,?,?)')
      .run(owner, ref.projectId, ref.revision, playthroughId);
    return { ...ref, playthroughId };
  }
  function snapshot(ref: Play) {
    const game = read(ref);
    const row = db.prepare('SELECT seq,save FROM plays WHERE owner=? AND project=? AND revision=? AND id=?')
      .get(owner, ref.projectId, ref.revision, ref.playthroughId);
    if (!row) throw new Error('No such playthrough for this project revision.');
    return { game, sequence: Number(row.seq), ...(row.save ? { save: String(row.save) } : {}) };
  }
  function checkpoint(ref: Play, sequence: number, save: string) {
    const runtime = new Adventure(read(ref));
    runtime.restore(save);
    const canonical = runtime.save();
    const result = db.prepare(`UPDATE plays SET seq=?,save=? WHERE owner=? AND project=? AND revision=? AND id=?
      AND (seq=? OR (seq=? AND save=?))`)
      .run(sequence, canonical, owner, ref.projectId, ref.revision, ref.playthroughId, sequence - 1, sequence, canonical);
    if (!result.changes) throw new Error('Conflicting save. Reload this playthrough.');
    return { sequence };
  }
  return { list, read, direction, direct, commit, start, snapshot, checkpoint, art: library(db, owner) };
}
