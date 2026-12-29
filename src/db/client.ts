import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import * as schema from "./schema.js";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import path from "node:path";
import fs from "node:fs";

let dbInstance: ReturnType<typeof drizzle> | null = null;
let sqliteInstance: Database.Database | null = null;

export function getDb(databaseUrl?: string) {
  if (dbInstance) return dbInstance;

  const url = databaseUrl || process.env.DATABASE_URL || "file:./data/app.db";
  const dbPath = url.replace("file:", "");

  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  sqliteInstance = new Database(dbPath);
  // WAL lets readers proceed while a write is in progress; NORMAL is safe with
  // WAL (an OS crash can lose the last commit, never corrupt the file).
  sqliteInstance.pragma("journal_mode = WAL");
  sqliteInstance.pragma("synchronous = NORMAL");
  dbInstance = drizzle(sqliteInstance, { schema });

  return dbInstance;
}

export function closeDb() {
  if (sqliteInstance) {
    sqliteInstance.close();
  }
  sqliteInstance = null;
  dbInstance = null;
}

/**
 * Opens the database and applies pending migrations.
 *
 * Foreign keys are off while migrating. Drizzle runs all migrations in one
 * transaction, where SQLite ignores the `PRAGMA foreign_keys=OFF` of a
 * generated table rebuild, so its `DROP TABLE` would fire `ON DELETE CASCADE`
 * and delete the rows of referencing tables.
 */
export function ensureDb(databaseUrl?: string, migrationsFolder = path.resolve("drizzle")) {
  const db = getDb(databaseUrl);
  const sqlite = sqliteInstance!;
  sqlite.pragma("foreign_keys = OFF");
  try {
    migrate(db, { migrationsFolder });
  } finally {
    sqlite.pragma("foreign_keys = ON");
  }
  return db;
}
