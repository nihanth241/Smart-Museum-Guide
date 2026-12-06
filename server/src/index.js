import { env } from './config/env.js';
import { getDb } from './db/database.js';
import { createApp } from './app.js';

// Initialize SQLite database & schema
getDb();

const app = createApp();

app.listen(env.port, () => {
  console.log(`Smart Museum Guide API running on http://localhost:${env.port}`);
});
