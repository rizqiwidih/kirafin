import { drizzle } from 'drizzle-orm/expo-sqlite';
import { openDatabaseSync } from 'expo-sqlite';
import { runSqliteMigrations } from './migrations';
import * as schema from './schema';

const DB_NAME = 'kirafin.db';

let sqliteInstance: ReturnType<typeof openDatabaseSync> | null = null;
let drizzleInstance: ReturnType<typeof drizzle<typeof schema>> | null = null;

export function getMobileSqlite() {
  if (!sqliteInstance) {
    sqliteInstance = openDatabaseSync(DB_NAME);
    runSqliteMigrations(sqliteInstance);
  }
  return sqliteInstance;
}

export function getMobileDb() {
  if (!drizzleInstance) {
    drizzleInstance = drizzle(getMobileSqlite(), { schema });
  }
  return drizzleInstance;
}

export type MobileDrizzleDb = ReturnType<typeof getMobileDb>;
export { schema };
