import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const script = resolve(__dirname, '../../.github/scripts/check-on-main.sh');

let dir: string;
const git = (...args: string[]): string =>
  execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();

const check = (commit: string, ref?: string) =>
  spawnSync('sh', ref ? [script, commit, ref] : [script, commit], { cwd: dir, encoding: 'utf8' });

let onMain: string;
let offMain: string;

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'release-check-'));
  git('init', '-q', '-b', 'main');
  git('config', 'user.email', 't@example.com');
  git('config', 'user.name', 't');
  git('commit', '-q', '--allow-empty', '-m', 'one');
  onMain = git('rev-parse', 'HEAD');
  git('checkout', '-q', '-b', 'branch');
  git('commit', '-q', '--allow-empty', '-m', 'branch only');
  offMain = git('rev-parse', 'HEAD');
  git('checkout', '-q', 'main');
  git('commit', '-q', '--allow-empty', '-m', 'two');
  // Stand in for the remote ref that CI reads.
  git('update-ref', 'refs/remotes/origin/main', 'main');
});

afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('check-on-main.sh', () => {
  it('passes for a commit on main, even after main has moved on', () => {
    expect(check(onMain).status).toBe(0);
  });

  it('fails for a commit that is not on main', () => {
    const r = check(offMain);
    expect(r.status).toBe(1);
    expect(r.stdout).toContain('is not on origin/main');
  });

  it('fails when the ref cannot be read', () => {
    expect(check(onMain, 'origin/missing').status).toBe(1);
  });
});
