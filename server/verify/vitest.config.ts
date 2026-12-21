import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Not listed in the root vitest projects, so `npm test` never runs it.
export default defineConfig({
  root: fileURLToPath(new URL('..', import.meta.url)),
  resolve: {
    alias: { obsidian: fileURLToPath(new URL('./obsidian-stub.ts', import.meta.url)) },
  },
  test: {
    name: 'verify',
    environment: 'node',
    include: ['verify/*.verify.ts'],
    testTimeout: 60_000,
    hookTimeout: 60_000,
  },
});
