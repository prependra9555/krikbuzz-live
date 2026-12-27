import { env } from '../config/env.ts';
import { MongoStore } from './mongoStore.ts';
import { SqliteStore } from './sqliteStore.ts';
import type { DatabaseAdapter } from './types.ts';

let instance: DatabaseAdapter | null = null;

export async function initDatabase(): Promise<DatabaseAdapter> {
  if (instance) return instance;

  if (env.mongoUri) {
    try {
      const mongo = new MongoStore(env.mongoUri);
      await mongo.init();
      console.log('[db] Connected to MongoDB via Mongoose');
      instance = mongo;
      return instance;
    } catch (err) {
      console.error('[db] Failed to connect to MongoDB, falling back to persistent SQLite store:', err);
    }
  }

  const sqlite = new SqliteStore(env.sqlitePath);
  await sqlite.init();
  console.log(`[db] Connected to persistent SQLite store (${env.sqlitePath})`);
  instance = sqlite;
  return instance;
}

export function getDb(): DatabaseAdapter {
  if (!instance) {
    throw new Error('Database has not been initialized yet');
  }
  return instance;
}
