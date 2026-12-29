import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { sql } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { closeDb, ensureDb } from "../../src/db/client.js";

/** Writes a drizzle migrations folder holding `migrations`, one file each. */
function writeMigrations(folder: string, migrations: string[]) {
  fs.mkdirSync(path.join(folder, "meta"), { recursive: true });
  migrations.forEach((text, i) => fs.writeFileSync(path.join(folder, `${i}.sql`), text));
  const entries = migrations.map((_, i) => ({
    idx: i,
    version: "6",
    when: i + 1,
    tag: String(i),
    breakpoints: true,
  }));
  fs.writeFileSync(
    path.join(folder, "meta", "_journal.json"),
    JSON.stringify({ version: "7", dialect: "sqlite", entries }),
  );
}

describe("ensureDb", () => {
  let dir: string;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "db-client-test-"));
  });

  afterEach(() => {
    closeDb();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it("keeps referencing rows when a migration rebuilds their parent table", () => {
    const url = `file:${path.join(dir, "app.db")}`;
    const folder = path.join(dir, "drizzle");
    const create = [
      "CREATE TABLE parent (id integer PRIMARY KEY)",
      "CREATE TABLE child (id integer PRIMARY KEY, parent_id integer REFERENCES parent(id) ON DELETE CASCADE)",
    ].join(";\n--> statement-breakpoint\n");
    // What drizzle-kit generates for a column change.
    const rebuild = [
      "PRAGMA foreign_keys=OFF",
      "CREATE TABLE __new_parent (id integer PRIMARY KEY, name text)",
      "INSERT INTO __new_parent (id) SELECT id FROM parent",
      "DROP TABLE parent",
      "ALTER TABLE __new_parent RENAME TO parent",
      "PRAGMA foreign_keys=ON",
    ].join(";\n--> statement-breakpoint\n");

    writeMigrations(folder, [create]);
    let db = ensureDb(url, folder);
    db.run(sql`INSERT INTO parent VALUES (1)`);
    db.run(sql`INSERT INTO child VALUES (1, 1)`);
    closeDb();

    writeMigrations(folder, [create, rebuild]);
    db = ensureDb(url, folder);

    expect(db.all(sql`SELECT * FROM child`)).toHaveLength(1);
    expect(db.get(sql`PRAGMA foreign_keys`)).toEqual({ foreign_keys: 1 });
    expect(db.get(sql`PRAGMA journal_mode`)).toEqual({ journal_mode: "wal" });
  });
});
