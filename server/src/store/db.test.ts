import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Db, openDb } from './db';
import {
  CHECKPOINTED_SEEDS,
  insertRows,
  makeBatches,
  makeRows,
  readRows,
  WAL_SEEDS,
} from './fixtures/rows';

const fixture = resolve(__dirname, 'fixtures/v12.11.1');

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'db-'));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

function open<T>(dataDir: string, read: (db: Db) => T): T {
  const db = openDb(dataDir);
  try {
    return read(db);
  } finally {
    db.close();
  }
}

const state = (db: Db) => ({
  version: db.pragma('user_version', { simple: true }),
  rows: readRows(db),
});

describe('openDb on a folder that better-sqlite3 12.11.1 made', () => {
  const written = { version: 4, rows: makeBatches([...CHECKPOINTED_SEEDS, ...WAL_SEEDS]) };

  it('reads every row back the same, WAL rows included, on each open', () => {
    cpSync(fixture, dir, { recursive: true });
    expect(open(dir, state)).toEqual(written);
    expect(open(dir, state)).toEqual(written);
  });

  // Proves the fixture is that of a killed server, so the tests above read the WAL.
  it('has only some of those rows in index.db itself', () => {
    cpSync(join(fixture, 'index.db'), join(dir, 'index.db'));
    expect(open(dir, readRows)).toEqual(makeBatches(CHECKPOINTED_SEEDS));
  });
});

describe('openDb', () => {
  it('changes no row and no user_version on a second open, for any rows', () => {
    for (let seed = 0; seed < 100; seed++) {
      const folder = join(dir, String(seed));
      open(folder, (db) => insertRows(db, makeRows(seed)));
      const first = open(folder, state);
      expect(open(folder, state), `seed ${seed}`).toEqual(first);
      expect(first, `seed ${seed}`).toEqual({ version: 4, rows: makeRows(seed) });
    }
  });

  it.each(['missing', 'empty'])('makes index.db at user_version 4 in a %s folder', (kind) => {
    const folder = join(dir, 'new');
    if (kind === 'empty') mkdirSync(folder);
    expect(open(folder, state).version).toBe(4);
    expect(existsSync(join(folder, 'index.db'))).toBe(true);
  });
});
