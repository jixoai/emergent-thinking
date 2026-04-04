type SqliteScalar = bigint | null | number | string | Uint8Array;

export type SqliteRow = Record<string, SqliteScalar>;

export type SqliteStatement = {
  all(...params: readonly SqliteScalar[]): SqliteRow[];
  get(...params: readonly SqliteScalar[]): SqliteRow | undefined;
  run(...params: readonly SqliteScalar[]): unknown;
};

export type SqliteDatabase = {
  close(): void;
  exec(sql: string): void;
  prepare(sql: string): SqliteStatement;
};

const SQLITE_TIMEOUT_MS = 5_000;

type NodeSqliteModule = typeof import("node:sqlite");
type BunSqliteModule = typeof import("bun:sqlite");
type SqliteStatementLike = {
  all(...params: readonly unknown[]): Array<Record<string, unknown>>;
  get(...params: readonly unknown[]): Record<string, unknown> | undefined;
  run(...params: readonly unknown[]): unknown;
};
type SqliteDatabaseLike = {
  close(): void;
  exec(sql: string): void;
  prepare(sql: string): SqliteStatementLike;
};

function hasRuntime(name: "Bun" | "Deno") {
  return Reflect.get(globalThis, name) !== undefined;
}

export function detectRuntimeName() {
  if (hasRuntime("Bun")) {
    return "bun" as const;
  }
  if (hasRuntime("Deno")) {
    return "deno" as const;
  }
  if (typeof process !== "undefined" && process.release.name === "node") {
    return "node" as const;
  }
  return "unknown" as const;
}

export async function openSqliteDatabase(filename: string): Promise<SqliteDatabase> {
  if (hasRuntime("Bun")) {
    const module = (await dynamicImport("bun:sqlite")) as BunSqliteModule;
    return wrapDatabase(new module.Database(filename, { create: true }));
  }

  const module = (await import("node:sqlite")) as NodeSqliteModule;
  return wrapDatabase(
    new module.DatabaseSync(filename, {
      enableForeignKeyConstraints: true,
      timeout: SQLITE_TIMEOUT_MS,
    }),
  );
}

export function sqliteRuntimeVersion() {
  if (typeof process !== "undefined") {
    return process.versions.sqlite ?? undefined;
  }
  return undefined;
}

function wrapDatabase(database: SqliteDatabaseLike): SqliteDatabase {
  return {
    close: () => database.close(),
    exec: (sql) => database.exec(sql),
    prepare: (sql) => {
      const statement = database.prepare(sql);
      return {
        all: (...params) => statement.all(...params) as SqliteRow[],
        get: (...params) => statement.get(...params) as SqliteRow | undefined,
        run: (...params) => statement.run(...params),
      };
    },
  };
}

const dynamicImport = new Function(
  "moduleName",
  "return import(moduleName);",
) as (moduleName: string) => Promise<unknown>;
