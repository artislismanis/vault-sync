import { ChildProcess, spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { statSync, unlinkSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { deriveVaultKeys, getSodium, initSodium, VaultKeys } from '@vault-sync/shared';
// The REAL engine and REST client against the REAL built server and a REAL S3
// store. Run with `npm run verify` (needs Docker for MinIO, see the skill).
import { SyncEngine } from '../../plugin/src/sync/engine';
import { IndexStore } from '../../plugin/src/sync/index-store';
import { ChunkSpool } from '../../plugin/src/sync/spool';
import type { FileStat, SyncScope } from '../../plugin/src/sync/scope';
import { RestClient } from '../../plugin/src/transport/rest';
import { hashPassword } from '../src/auth';
import { loadConfig } from '../src/config';
import { createObjectStore } from '../src/store/s3';

const SERVER_BUNDLE = join(dirname(fileURLToPath(import.meta.url)), '../dist/index.cjs');
// Defaults match docker-compose.dev.yml.
const s3Env = {
  S3_ENDPOINT: process.env.S3_ENDPOINT ?? 'http://127.0.0.1:9000',
  S3_ACCESS_KEY: process.env.S3_ACCESS_KEY ?? 'vaultsync',
  S3_SECRET_KEY: process.env.S3_SECRET_KEY ?? 'vaultsync-dev-secret',
  S3_BUCKET: process.env.S3_BUCKET ?? 'vault-sync-dev',
};

const RUN = crypto.randomUUID();
const NOTE = `plain-name-${RUN}.md`;
const MARKER = `plain-marker-${RUN}`;
const base = ['L0', 'L1', 'L2', 'L3', 'L4', 'L5'];

/** SyncScope over a plain folder: the test-only stand-in for VaultScope. */
class DirScope implements SyncScope {
  constructor(readonly root: string) {}
  private abs = (p: string) => join(this.root, p);
  private files(dir = ''): string[] {
    return readdirSync(this.abs(dir), { withFileTypes: true }).flatMap((e) => {
      const rel = dir ? `${dir}/${e.name}` : e.name;
      if (e.name.startsWith('.')) return [];
      return e.isDirectory() ? this.files(rel) : [rel];
    });
  }
  async scan() {
    return this.files().map((path) => ({ path, ...statOf(this.abs(path)) }));
  }
  async stat(path: string): Promise<FileStat | null> {
    return existsSync(this.abs(path)) ? statOf(this.abs(path)) : null;
  }
  async read(path: string) {
    return existsSync(this.abs(path)) ? new Uint8Array(readFileSync(this.abs(path))) : null;
  }
  async write(path: string, bytes: Uint8Array) {
    mkdirSync(dirname(this.abs(path)), { recursive: true });
    writeFileSync(this.abs(path), bytes);
    return statOf(this.abs(path));
  }
  async remove(path: string) {
    unlinkSync(this.abs(path));
  }
  async exists(path: string) {
    return existsSync(this.abs(path));
  }
  isPolicyExcluded = () => false;
  isRootPresent = async () => true;
  toLocalPath = (p: string) => p;
}

function statOf(path: string): FileStat {
  const s = statSync(path);
  return { mtime: s.mtimeMs, size: s.size };
}

interface Device {
  name: string;
  scope: DirScope;
  engine: SyncEngine;
  write(path: string, lines: string[]): void;
  lines(path: string): string[];
}

let tmp: string;
let server: ChildProcess;
let serverLog = '';
let baseUrl: string;
let password: string;
let keys: VaultKeys;
let vaultId: string;
let a: Device;
let b: Device;

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const s = createServer().listen(0, '127.0.0.1', () => {
      const { port } = s.address() as { port: number };
      s.close(() => resolve(port));
    });
    s.on('error', reject);
  });
}

async function device(name: string): Promise<Device> {
  const rest = new RestClient(baseUrl);
  await rest.login(password, name);
  const scope = new DirScope(mkdtempSync(join(tmp, `${name}-`)));
  const engine = new SyncEngine({
    scope,
    rest,
    keys,
    vaultId,
    deviceName: name,
    index: new IndexStore(
      { exists: async () => false, read: async () => '[]', write: async () => {} } as never,
      'index.json',
    ),
    getMaxFileSizeBytes: () => 0,
    getParallelTransfers: () => 2,
    isCategoryExcluded: () => false,
    spool: new ChunkSpool({ exists: async () => false } as never, 'spool'),
    log: () => {},
    notify: () => {},
    status: () => {},
  });
  return {
    name,
    scope,
    engine,
    write: (path, lines) => void scope.write(path, new TextEncoder().encode(lines.join('\n'))),
    lines: (path) => readFileSync(join(scope.root, path), 'utf8').split('\n'),
  };
}

function allText(...devices: Device[]): Map<string, string> {
  const out = new Map<string, string>();
  for (const d of devices) {
    for (const f of readdirSync(d.scope.root, { recursive: true, withFileTypes: true })) {
      if (f.isFile()) {
        const path = join(f.parentPath, f.name);
        out.set(`${d.name}:${path.slice(d.scope.root.length + 1)}`, readFileSync(path, 'utf8'));
      }
    }
  }
  return out;
}

async function converge(...devices: Device[]): Promise<void> {
  for (let round = 0; round < 2; round++) for (const d of devices) await d.engine.requestSync();
}

beforeAll(async () => {
  expect(existsSync(SERVER_BUNDLE), 'server bundle missing: run npm run build -w server').toBe(
    true,
  );
  tmp = mkdtempSync(join(tmpdir(), 'vault-sync-verify-'));
  password = crypto.randomUUID();
  const port = await freePort();
  baseUrl = `http://127.0.0.1:${port}`;
  server = spawn(process.execPath, [SERVER_BUNDLE], {
    env: {
      ...process.env,
      ...s3Env,
      PORT: String(port),
      HOST: '127.0.0.1',
      DATA_DIR: join(tmp, 'data'),
      ACCOUNT_PASSWORD_HASH: await hashPassword(password),
    },
  });
  server.stdout?.on('data', (d) => (serverLog += d));
  server.stderr?.on('data', (d) => (serverLog += d));
  for (let i = 0; ; i++) {
    try {
      if ((await fetch(`${baseUrl}/healthz`)).ok) break;
    } catch {
      // not listening yet
    }
    if (i >= 50) throw new Error(`step server-start failed: no /healthz\n${serverLog}`);
    await new Promise((r) => setTimeout(r, 200));
  }

  await initSodium();
  keys = deriveVaultKeys(getSodium().randombytes_buf(32));
  const admin = new RestClient(baseUrl);
  await admin.login(password, 'setup');
  ({ id: vaultId } = await admin.createVault({
    name: 'verify',
    kdf: {
      algorithm: 'argon2id',
      opsLimit: 3,
      memLimitBytes: 8192,
      saltB64: 'AAAAAAAAAAAAAAAAAAAAAA==',
    },
    wrappedVmkB64: 'eA==',
    kind: 'vault',
  }));
  a = await device('device-a');
  b = await device('device-b');
});

afterAll(async () => {
  server?.kill('SIGTERM');
  if (tmp) rmSync(tmp, { recursive: true, force: true });
});

describe('real engine, real server, real S3', () => {
  it('step 1: a note syncs from device A to device B', async () => {
    a.write(NOTE, [...base, MARKER]);
    await converge(a, b);
    expect(b.lines(NOTE)).toEqual([...base, MARKER]);
  });

  it('step 2: edits on different lines both survive on both devices', async () => {
    a.write(NOTE, ['L0', 'edit-A', ...base.slice(2), MARKER]);
    b.write(NOTE, [...base.slice(0, 4), 'edit-B', 'L5', MARKER]);
    await converge(a, b, a);
    for (const d of [a, b]) {
      expect(d.lines(NOTE), `${d.name} lost a line`).toEqual(
        expect.arrayContaining(['edit-A', 'edit-B']),
      );
    }
  });

  it('step 3: edits to the same line leave a conflict file and lose no text', async () => {
    a.write(NOTE, ['L0', 'edit-A', 'same-A', 'L3', 'edit-B', 'L5', MARKER]);
    b.write(NOTE, ['L0', 'edit-A', 'same-B', 'L3', 'edit-B', 'L5', MARKER]);
    await converge(a, b, a);
    const files = allText(a, b);
    const conflicts = [...files.keys()].filter((k) => k.includes('(conflict '));
    expect(conflicts, 'no conflict file in either vault').not.toHaveLength(0);
    const text = [...files.values()].join('\n');
    expect(text).toContain('same-A');
    expect(text).toContain('same-B');
  });

  it('step 4: the bucket holds no plaintext and the scan can see plaintext', async () => {
    const store = createObjectStore(loadConfig({ ...s3Env, S3_REGION: 'us-east-1' }));
    const tokens = [MARKER, NOTE, 'edit-A', 'same-A'];
    const scan = async () => {
      const hits: string[] = [];
      for (const key of await store.list('')) {
        const body = Buffer.from(await store.get(key)).toString('latin1');
        if (tokens.some((t) => key.includes(t) || body.includes(t))) hits.push(key);
      }
      return hits;
    };
    expect(await scan(), 'plaintext found in the bucket').toEqual([]);
    const control = `verify-control-${RUN}`;
    await store.put(control, MARKER);
    try {
      expect(await scan(), 'scan is blind: it missed the control object').toEqual([control]);
    } finally {
      await store.delete(control);
    }
  });
});
