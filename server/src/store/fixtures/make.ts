import { openDb } from '../db';
import { CHECKPOINTED_SEEDS, insertRows, makeBatches, WAL_SEEDS } from './rows';

// Made v12.11.1/. SIGKILL leaves rows in the WAL. To make it again, run a copy of
// server/src outside the repo, with better-sqlite3 12.11.1 installed beside it.
// allowScripts in this repo stops 12.11.1 building. Pass the folder to write.
const db = openDb(process.argv[2]!);
insertRows(db, makeBatches(CHECKPOINTED_SEEDS));
db.pragma('wal_checkpoint(TRUNCATE)');
insertRows(db, makeBatches(WAL_SEEDS));
process.kill(process.pid, 'SIGKILL');
