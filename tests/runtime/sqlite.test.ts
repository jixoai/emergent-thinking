import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import {
  detectRuntimeName,
  openSqliteDatabase,
  resolveSqliteDriverOrder,
} from "../../src/runtime/sqlite.js";

describe("sqlite runtime adapter", () => {
  const cleanupPaths: string[] = [];

  afterEach(async () => {
    await Promise.all(
      cleanupPaths.splice(0).map((path) => rm(path, { force: true, recursive: true })),
    );
  });

  it("keeps the runtime-specific driver preference order", () => {
    expect(resolveSqliteDriverOrder("bun")).toEqual([
      {
        driverName: "bun:sqlite",
        moduleSpecifier: "bun:sqlite",
      },
    ]);
    expect(resolveSqliteDriverOrder("node")).toEqual([
      {
        driverName: "node:sqlite",
        moduleSpecifier: "node:sqlite",
      },
      {
        driverName: "better-sqlite3",
        moduleSpecifier: "better-sqlite3",
      },
    ]);
    expect(resolveSqliteDriverOrder("deno")).toEqual([
      {
        driverName: "node:sqlite",
        moduleSpecifier: "node:sqlite",
      },
    ]);
  });

  it("opens a real database through the active adapter", async () => {
    const tempRoot = await mkdtemp(join(tmpdir(), "emergent-thinking-sqlite-"));
    cleanupPaths.push(tempRoot);

    const database = await openSqliteDatabase(join(tempRoot, "store.db"));
    try {
      const expectedDriver =
        detectRuntimeName() === "bun" ? "bun:sqlite" : "node:sqlite";

      expect(database.driverName).toBe(expectedDriver);
      expect(database.sqliteVersion).toMatch(/^\d+\.\d+\.\d+$/);

      database.exec(`
        create table if not exists entries (
          id integer primary key,
          value text not null
        ) strict;
      `);

      database.prepare("insert into entries (value) values (?)").run("hello");
      const row = database.prepare("select value from entries limit 1").get();
      expect(row?.value).toBe("hello");
    } finally {
      database.close();
    }
  });
});
