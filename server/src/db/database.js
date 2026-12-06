import { DatabaseSync } from 'node:sqlite';
import fs from 'fs';
import path from 'path';
import { env } from '../config/env.js';
import { initSchema } from './schema.js';

let dbInstance = null;

/**
 * Adds a synchronous transaction() helper matching better-sqlite3's API
 * on top of Node's built-in node:sqlite DatabaseSync.
 */
function attachHelpers(db) {
  let txDepth = 0;
  db.transaction = (fn) => (...args) => {
    const isOuter = txDepth === 0;
    txDepth += 1;
    if (isOuter) {
      db.exec('BEGIN IMMEDIATE');
    }
    try {
      const result = fn(...args);
      if (isOuter) {
        db.exec('COMMIT');
      }
      return result;
    } catch (err) {
      if (isOuter) {
        try {
          db.exec('ROLLBACK');
        } catch {
          // ignore rollback error if connection closed
        }
      }
      throw err;
    } finally {
      txDepth -= 1;
    }
  };
  return db;
}

/**
 * Get or initialize the singleton SQLite database connection.
 * Supports overriding the path (e.g., ':memory:' for automated tests).
 */
export function getDb(customPath = null) {
  if (dbInstance && !customPath) {
    return dbInstance;
  }

  const dbPath = customPath || env.databasePath;
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  if (dbPath !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL;');
  }
  db.exec('PRAGMA foreign_keys = ON;');
  attachHelpers(db);
  initSchema(db);

  if (!customPath) {
    dbInstance = db;
  }
  return db;
}

export function setDbForTesting(db) {
  dbInstance = db;
}

export function closeDb() {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}
