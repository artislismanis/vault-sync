import { mulberry32 } from '../../test-util/prng';
import type { Db } from '../db';

type Row = Record<string, string | number | null>;
// Listed parents first, so inserting in this order satisfies the foreign keys.
const TABLES = ['vault', 'item', 'revision', 'device'] as const;
export type Rows = Record<(typeof TABLES)[number], Row[]>;

const CHARS = ['a', 'Z', '0', ' ', "'", '"', '\\', '/', '\n', '%', 'ā', 'ž', '漢', '🎉'];

// The rows of v12.11.1/: see make.ts.
export const CHECKPOINTED_SEEDS = [1, 2, 3, 4];
export const WAL_SEEDS = [5, 6, 7, 8];

export function makeRows(seed: number): Rows {
  const rand = mulberry32(seed);
  const int = (n: number) => Math.floor(rand() * n);
  const text = () => Array.from({ length: int(24) }, () => CHARS[int(CHARS.length)]).join('');
  const maybe = (value: () => string | number) => (rand() < 0.3 ? null : value());
  const id = (kind: string, i: number) => `s${seed}-${kind}-${String(i).padStart(4, '0')}`;
  // `texts` names the columns that take any text, `rest` gives the others.
  const table = (kind: string, max: number, texts: string, rest: (i: number) => Row) =>
    Array.from({ length: 1 + int(max) }, (_, i): Row => {
      const free = Object.fromEntries(texts.split(' ').map((column) => [column, text()]));
      return { id: id(kind, i), ...free, ...rest(i) };
    });

  const vault = table('vault', 4, 'encrypted_name_b64 kdf_json wrapped_vmk_b64 created_at', () => ({
    kind: text(),
    name: maybe(text),
  }));
  const item = table('item', 40, 'encrypted_path_b64', (i) => ({
    vault_id: id('vault', int(vault.length)),
    path_hmac: id('hmac', i),
    deleted: int(2),
  }));
  const texts = 'parent_ids_json device_id client_mtime server_received_at';
  const revision = table('rev', 80, texts, () => ({
    item_id: id('item', int(item.length)),
    size_bytes: int(Number.MAX_SAFE_INTEGER),
    deleted: int(2),
    chunks: maybe(() => int(1000)),
    stream_header_b64: maybe(text),
  }));
  const device = table('device', 5, 'name created_at last_seen', (i) => ({
    token_hash: id('token', i),
  }));
  return { vault, item, revision, device };
}

/** One batch of rows per seed, joined. Seeds 0 to 9 keep the ids in order. */
export function makeBatches(seeds: number[]): Rows {
  const batches = seeds.map(makeRows);
  return Object.fromEntries(
    TABLES.map((name) => [name, batches.flatMap((batch) => batch[name])]),
  ) as Rows;
}

export function insertRows(db: Db, rows: Rows): void {
  db.transaction(() => {
    for (const name of TABLES) {
      for (const row of rows[name]) {
        const columns = Object.keys(row);
        db.prepare(
          `INSERT INTO ${name} (${columns.join(', ')}) VALUES (@${columns.join(', @')})`,
        ).run(row);
      }
    }
  })();
}

export function readRows(db: Db): Rows {
  return Object.fromEntries(
    TABLES.map((name) => [name, db.prepare(`SELECT * FROM ${name} ORDER BY id`).all()]),
  ) as Rows;
}
