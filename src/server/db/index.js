import path from 'node:path';
import { MongoStore } from './mongoStore.js';
import { SqliteStore } from './sqliteStore.js';

let instancePromise = null;
let activeBackend = 'sqlite';

export function getActiveDatabaseBackend() {
  return activeBackend;
}

export async function getDb() {
  if (!instancePromise) {
    instancePromise = (async () => {
      const mongoUri = process.env.MONGODB_URI?.trim();
      if (mongoUri) {
        try {
          const mongo = new MongoStore(mongoUri);
          await mongo.init();
          activeBackend = 'mongodb';
          return mongo;
        } catch (err) {
          console.error('[db] MongoDB connection failed, falling back to SQLite:', err);
        }
      }

      const isVercel = Boolean(process.env.VERCEL);
      const baseDir = isVercel ? '/tmp' : path.resolve(process.cwd(), '.data');
      const sqlitePath = path.resolve(baseDir, 'nexus.db');

      const sqlite = new SqliteStore(sqlitePath);
      await sqlite.init();
      activeBackend = 'sqlite';
      return sqlite;
    })().catch((err) => {
      instancePromise = null;
      throw err;
    });
  }
  return instancePromise;
}