---
name: verify
description: Try a sync change for real before committing. Runs the real sync engine against the built server and a real S3 store. Use after a change under plugin/src/sync, plugin/src/merge, server/src/routes or shared/src/crypto.
---

# Verify a sync change

Skip this for docs-only and style changes.

## What it covers

`npm test` runs first and stays the main check. It already covers merge and conflicts across devices, but with a hand-written copy of the plugin and an in-memory store. This run adds the real `SyncEngine`, the built server bundle over HTTP and a real S3 store.

## Steps

1. Run `npm test`. Stop here if it fails.
2. Start a throwaway store: `docker compose -f docker-compose.dev.yml up -d --wait`. With no Docker, ask for an S3 endpoint and set `S3_ENDPOINT`, `S3_ACCESS_KEY`, `S3_SECRET_KEY` and `S3_BUCKET`. Never invent one.
3. Run `npm run verify`. It builds the server, starts it with a generated password and a temp folder, then removes both.
4. Run `docker compose -f docker-compose.dev.yml down -v`.

## What a pass means

- A note reaches the second device.
- Edits on different lines both survive on both devices.
- Edits to the same line leave a conflict file, and neither text is lost.
- The bucket holds no plaintext text or file name. A control object proves the scan can see plaintext.

A failure names the step. Fix the cause. Never loosen the check.
