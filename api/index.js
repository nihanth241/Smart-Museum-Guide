import { getDb } from '../server/src/db/database.js';
import { runSeed } from '../server/src/db/seed.js';
import { createApp } from '../server/src/app.js';

let appInstance = null;
let seedPromise = null;

async function ensureReady() {
  const db = getDb();
  if (!seedPromise) {
    const row = db.prepare('SELECT COUNT(*) AS count FROM users').get();
    if (!row || row.count === 0) {
      seedPromise = runSeed().catch((err) => {
        seedPromise = null;
        throw err;
      });
    } else {
      seedPromise = Promise.resolve();
    }
  }
  await seedPromise;
  if (!appInstance) {
    appInstance = createApp();
  }
  return appInstance;
}

export default async function handler(req, res) {
  const app = await ensureReady();
  return app(req, res);
}
