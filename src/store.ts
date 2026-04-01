import { randomUUID } from "node:crypto";
import { join } from "node:path";
import type { DatabaseSync } from "node:sqlite";

import { ensureDirectory } from "./filesystem.js";
import { sessionDirectory } from "./session.js";
import type { CompactEntry, ExecutionContext, ThoughtAppendInput, ThoughtRecord } from "./types.js";
import { isWalSafe } from "./version.js";

type ThoughtRow = {
  actor: string | null;
  architectural_target: ThoughtRecord["architecturalTarget"];
  branch_from_thought: number | null;
  branch_id: string | null;
  client_request_id: string | null;
  cognitive_phase: ThoughtRecord["cognitivePhase"];
  created_at: string;
  history_content: string | null;
  history_kind: "decision" | "plan" | "requirement" | "suggestion" | null;
  history_role: "ai" | "user" | null;
  id: string;
  is_revision: number;
  net_heuristic_score: number | null;
  next_thought_needed: number;
  prune_branch: number;
  requires_human_decision: number;
  revises_thought: number | null;
  thought: string;
  thought_number: number;
  total_thoughts: number;
};

const SQLITE_TIMEOUT_MS = 5_000;
type SqliteRow = Record<string, null | number | bigint | string | Uint8Array>;

export async function sessionStorePath(
  context: ExecutionContext,
  sessionKey: string,
) {
  const directory = sessionDirectory(context, sessionKey);
  await ensureDirectory(directory);
  return join(directory, "store.db");
}

export async function withSessionDatabase<T>(
  context: ExecutionContext,
  sessionKey: string,
  run: (database: DatabaseSync) => T,
) {
  const storePath = await sessionStorePath(context, sessionKey);
  const { DatabaseSync } = await import("node:sqlite");
  const database = new DatabaseSync(storePath, {
    enableForeignKeyConstraints: true,
    timeout: SQLITE_TIMEOUT_MS,
  });
  try {
    configureDatabase(database);
    migrateDatabase(database);
    return run(database);
  } finally {
    database.close();
  }
}

export function insertThought(
  database: DatabaseSync,
  sessionKey: string,
  input: ThoughtAppendInput,
) {
  const now = new Date().toISOString();
  if (input.clientRequestId !== undefined) {
    const existing = readThoughtRow(
      database.prepare(`select * from thoughts where client_request_id = ? limit 1`).get(
        input.clientRequestId,
      ) as SqliteRow | undefined,
    );
    if (existing !== undefined) {
      return { idempotent: true, record: mapThoughtRow(existing, sessionKey) };
    }
  }

  const id = randomUUID();
  database.exec("begin immediate transaction");
  try {
    database
      .prepare(
        `insert into thoughts (
          id,
          thought,
          thought_number,
          total_thoughts,
          next_thought_needed,
          is_revision,
          revises_thought,
          branch_from_thought,
          branch_id,
          cognitive_phase,
          architectural_target,
          requires_human_decision,
          prune_branch,
          net_heuristic_score,
          client_request_id,
          actor,
          history_role,
          history_kind,
          history_content,
          created_at
        ) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        input.thought,
        input.thoughtNumber,
        input.totalThoughts,
        Number(input.nextThoughtNeeded),
        Number(input.isRevision ?? false),
        input.revisesThought ?? null,
        input.branchFromThought ?? null,
        input.branchId ?? null,
        input.cognitivePhase,
        input.architecturalTarget,
        Number(input.requiresHumanDecision ?? false),
        Number(input.pruneBranch ?? false),
        input.netHeuristicScore ?? null,
        input.clientRequestId ?? null,
        input.actor ?? null,
        input.historyEntry?.role ?? null,
        input.historyEntry?.kind ?? null,
        input.historyEntry?.content ?? null,
        now,
      );
    database.exec("commit");
  } catch (error) {
    database.exec("rollback");
    throw error;
  }

  const record = readThoughtRow(
    database.prepare(`select * from thoughts where id = ? limit 1`).get(id) as
      | SqliteRow
      | undefined,
  );

  return {
    idempotent: false,
    record: mapThoughtRow(record, sessionKey),
  };
}

export function listThoughts(database: DatabaseSync, sessionKey: string) {
  const rows = (
    database
      .prepare(`select * from thoughts order by thought_number asc, created_at asc`)
      .all() as SqliteRow[]
  ).map(readThoughtRow);
  return rows.map((row) => mapThoughtRow(row, sessionKey));
}

export function getThought(
  database: DatabaseSync,
  sessionKey: string,
  input: { thoughtId: string | undefined; thoughtNumber: number | undefined },
) {
  const row =
    input.thoughtId !== undefined
      ? readThoughtRow(
          database.prepare(`select * from thoughts where id = ? limit 1`).get(
            input.thoughtId,
          ) as SqliteRow | undefined,
        )
      : readThoughtRow(
          database
            .prepare(
              `select * from thoughts where thought_number = ? order by created_at desc limit 1`,
            )
            .get(input.thoughtNumber ?? -1) as SqliteRow | undefined,
        );

  return row === undefined ? undefined : mapThoughtRow(row, sessionKey);
}

export function latestThought(database: DatabaseSync, sessionKey: string) {
  const row = readThoughtRow(
    database
      .prepare(`select * from thoughts order by thought_number desc, created_at desc limit 1`)
      .get() as SqliteRow | undefined,
  );
  return row === undefined ? undefined : mapThoughtRow(row, sessionKey);
}

export function thoughtCount(database: DatabaseSync) {
  const row = database.prepare(`select count(*) as count from thoughts`).get() as
    | SqliteRow
    | undefined;
  return asNumber(row, "count");
}

export function buildCompactEntries(database: DatabaseSync): CompactEntry[] {
  const rows = database
    .prepare(
      `select history_role, history_kind, history_content, created_at
       from thoughts
       where history_role is not null and history_kind is not null and history_content is not null
       order by thought_number asc, created_at asc`,
    )
    .all() as SqliteRow[];

  const entries: CompactEntry[] = [];
  for (const row of rows) {
    const role = asNullableString(row, "history_role");
    const kind = asNullableString(row, "history_kind");
    const content = asNullableString(row, "history_content");
    if (role === null || kind === null || content === null) {
      continue;
    }

    if (role === "user") {
      entries.push({
        content,
        role: "user",
      });
      continue;
    }

    if (kind === "decision" || kind === "plan") {
      entries.push({
        content,
        prefix: kind === "decision" ? "决策" : "计划",
        role: "ai",
      });
    }
  }

  return entries;
}

export function writeArtifact(
  database: DatabaseSync,
  input: { content: string; kind: string; relativePath: string },
) {
  database
    .prepare(
      `insert into artifacts (id, kind, relative_path, content, created_at)
       values (?, ?, ?, ?, ?)`,
    )
    .run(randomUUID(), input.kind, input.relativePath, input.content, new Date().toISOString());
}

function configureDatabase(database: DatabaseSync) {
  const sqliteVersion = process.versions.sqlite ?? "0.0.0";
  const journalMode = isWalSafe(sqliteVersion) ? "WAL" : "DELETE";
  database.exec(`pragma journal_mode = ${journalMode}`);
  database.exec("pragma synchronous = NORMAL");
  database.exec("pragma busy_timeout = 5000");
  database.exec("pragma foreign_keys = ON");
}

function migrateDatabase(database: DatabaseSync) {
  database.exec(`
    create table if not exists thoughts (
      id text primary key,
      thought text not null,
      thought_number integer not null,
      total_thoughts integer not null,
      next_thought_needed integer not null,
      is_revision integer not null default 0,
      revises_thought integer,
      branch_from_thought integer,
      branch_id text,
      cognitive_phase text not null,
      architectural_target text not null,
      requires_human_decision integer not null default 0,
      prune_branch integer not null default 0,
      net_heuristic_score real,
      client_request_id text,
      actor text,
      history_role text,
      history_kind text,
      history_content text,
      created_at text not null
    ) strict;

    create unique index if not exists thoughts_client_request_id_unique
      on thoughts(client_request_id)
      where client_request_id is not null;

    create index if not exists thoughts_thought_number_idx
      on thoughts(thought_number, created_at);

    create table if not exists artifacts (
      id text primary key,
      kind text not null,
      relative_path text not null,
      content text not null,
      created_at text not null
    ) strict;

    create table if not exists checkpoints (
      id text primary key,
      summary text not null,
      created_at text not null
    ) strict;
  `);
}

function mapThoughtRow(row: ThoughtRow | undefined, sessionKey: string): ThoughtRecord {
  if (row === undefined) {
    throw new Error("Thought row is missing");
  }

  return {
    actor: row.actor ?? undefined,
    architecturalTarget: row.architectural_target,
    branchFromThought: row.branch_from_thought ?? undefined,
    branchId: row.branch_id ?? undefined,
    clientRequestId: row.client_request_id ?? undefined,
    cognitivePhase: row.cognitive_phase,
    createdAt: row.created_at,
    historyEntry:
      row.history_role !== null &&
      row.history_kind !== null &&
      row.history_content !== null
        ? {
            content: row.history_content,
            kind: row.history_kind,
            role: row.history_role,
          }
        : undefined,
    id: row.id,
    isRevision: row.is_revision === 1,
    netHeuristicScore: row.net_heuristic_score ?? undefined,
    nextThoughtNeeded: row.next_thought_needed === 1,
    pruneBranch: row.prune_branch === 1,
    requiresHumanDecision: row.requires_human_decision === 1,
    revisesThought: row.revises_thought ?? undefined,
    sessionKey,
    thought: row.thought,
    thoughtNumber: row.thought_number,
    totalThoughts: row.total_thoughts,
  };
}

function asNullableString(row: SqliteRow, key: string) {
  const value = row[key];
  if (value === null) {
    return null;
  }
  if (typeof value === "string") {
    return value;
  }
  throw new Error(`Expected "${key}" to be a string or null`);
}

function asNumber(row: SqliteRow | undefined, key: string) {
  if (row === undefined) {
    throw new Error(`Missing row for "${key}"`);
  }

  const value = row[key];
  if (typeof value === "number") {
    return value;
  }
  if (typeof value === "bigint") {
    return Number(value);
  }
  throw new Error(`Expected "${key}" to be numeric`);
}

function readThoughtRow(row: SqliteRow | undefined): ThoughtRow | undefined {
  if (row === undefined) {
    return undefined;
  }

  return {
    actor: asNullableString(row, "actor"),
    architectural_target: asThoughtArchitecturalTarget(
      asNullableString(row, "architectural_target"),
    ),
    branch_from_thought: asNullableNumber(row, "branch_from_thought"),
    branch_id: asNullableString(row, "branch_id"),
    client_request_id: asNullableString(row, "client_request_id"),
    cognitive_phase: asThoughtCognitivePhase(asNullableString(row, "cognitive_phase")),
    created_at: asString(row, "created_at"),
    history_content: asNullableString(row, "history_content"),
    history_kind: asHistoryKind(asNullableString(row, "history_kind")),
    history_role: asHistoryRole(asNullableString(row, "history_role")),
    id: asString(row, "id"),
    is_revision: asNumber(row, "is_revision"),
    net_heuristic_score: asNullableNumber(row, "net_heuristic_score"),
    next_thought_needed: asNumber(row, "next_thought_needed"),
    prune_branch: asNumber(row, "prune_branch"),
    requires_human_decision: asNumber(row, "requires_human_decision"),
    revises_thought: asNullableNumber(row, "revises_thought"),
    thought: asString(row, "thought"),
    thought_number: asNumber(row, "thought_number"),
    total_thoughts: asNumber(row, "total_thoughts"),
  };
}

function asString(row: SqliteRow, key: string) {
  const value = row[key];
  if (typeof value === "string") {
    return value;
  }
  throw new Error(`Expected "${key}" to be a string`);
}

function asNullableNumber(row: SqliteRow, key: string) {
  const value = row[key];
  if (value === null) {
    return null;
  }
  if (typeof value === "number") {
    return value;
  }
  if (typeof value === "bigint") {
    return Number(value);
  }
  throw new Error(`Expected "${key}" to be numeric or null`);
}

function asHistoryKind(value: string | null) {
  if (
    value === null ||
    value === "decision" ||
    value === "plan" ||
    value === "requirement" ||
    value === "suggestion"
  ) {
    return value;
  }
  throw new Error(`Unexpected history kind "${value}"`);
}

function asHistoryRole(value: string | null) {
  if (value === null || value === "ai" || value === "user") {
    return value;
  }
  throw new Error(`Unexpected history role "${value}"`);
}

function asThoughtArchitecturalTarget(value: string | null): ThoughtRow["architectural_target"] {
  if (
    value === "PLATFORM_LAW" ||
    value === "ORTHOGONAL_ATOM" ||
    value === "UBIQUITOUS_LANGUAGE"
  ) {
    return value;
  }
  throw new Error(`Unexpected architectural target "${value}"`);
}

function asThoughtCognitivePhase(value: string | null): ThoughtRow["cognitive_phase"] {
  if (
    value === "OBSERVE_BUSINESS" ||
    value === "DECONSTRUCT_LAWS" ||
    value === "YANG_CONSTRUCT" ||
    value === "YIN_CRITIQUE" ||
    value === "SYNTHESIS_ELEVATE"
  ) {
    return value;
  }
  throw new Error(`Unexpected cognitive phase "${value}"`);
}
