import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const root = resolve(__dirname, '../..');

describe('the image dependencies', () => {
  const range = (path: string): string =>
    JSON.parse(readFileSync(join(root, path), 'utf8')).dependencies['better-sqlite3'];

  it('asks for the same better-sqlite3 as the server is tested with', () => {
    expect(range('server/docker/runtime-package.json')).toBe(range('server/package.json'));
  });
});

describe('smoke-image.sh', () => {
  const script = join(root, '.github/scripts/smoke-image.sh');
  let bin: string;

  const fake = (name: string, body: string) => {
    writeFileSync(join(bin, name), `#!/bin/sh\n${body}\n`);
    chmodSync(join(bin, name), 0o755);
  };

  beforeAll(() => {
    bin = mkdtempSync(join(tmpdir(), 'smoke-image-'));
    fake(
      'docker',
      `echo "$*" >> "${bin}/calls"
case "$1" in
  run) exit "\${RUN_STATUS:-0}" ;;
  port) echo 127.0.0.1:1 ;;
  logs) echo the container log ;;
esac`,
    );
    fake('curl', `printf '%s' "$REPLY_BODY"`);
  });

  afterAll(() => rmSync(bin, { recursive: true, force: true }));

  const smoke = (env: Record<string, string>) => {
    rmSync(join(bin, 'calls'), { force: true });
    const run = spawnSync('sh', [script, 'image:tag'], {
      encoding: 'utf8',
      env: {
        ...process.env,
        PATH: `${bin}:${process.env.PATH}`,
        SMOKE_WAIT_SECONDS: '0',
        ...env,
      },
    });
    return { ...run, calls: readFileSync(join(bin, 'calls'), 'utf8') };
  };

  it('passes when /healthz answers ok:true, and removes the container', () => {
    const r = smoke({ REPLY_BODY: '{"ok":true,"s3":"ok"}' });
    expect(r.status).toBe(0);
    expect(r.calls).toContain('rm -f vault-sync-smoke-');
  });

  it.each([
    ['the store is down', '{"ok":false,"s3":"unreachable"}'],
    ['nothing answers', ''],
  ])('fails and prints the container log when %s', (_, body) => {
    const r = smoke({ REPLY_BODY: body });
    expect(r.status).toBe(1);
    expect(r.stdout).toContain('the container log');
    expect(r.calls).toContain('rm -f vault-sync-smoke-');
  });

  it('fails when the container does not start', () => {
    expect(smoke({ RUN_STATUS: '125', REPLY_BODY: '{"ok":true}' }).status).toBe(1);
  });
});
