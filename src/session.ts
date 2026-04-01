import { join, relative } from "node:path";

import { CliError } from "./errors.js";
import { ensureDirectory, readJsonFile, walkFiles, writeJsonFileAtomic } from "./filesystem.js";
import type { ExecutionContext, SessionMetadata, SessionStatus } from "./types.js";

const SESSION_FILE_NAME = "session.json";

export function sessionKeyToSegments(sessionKey: string) {
  const segments = sessionKey.split("/").filter(Boolean);
  if (segments.length === 0) {
    throw new CliError("INVALID_SESSION_KEY", "sessionKey cannot be empty");
  }

  for (const segment of segments) {
    if (!/^[A-Za-z0-9._@-]+$/.test(segment) || segment === "." || segment === "..") {
      throw new CliError(
        "INVALID_SESSION_KEY",
        `sessionKey segment "${segment}" contains unsupported characters`,
      );
    }
  }

  return segments;
}

export function sessionDirectory(
  context: ExecutionContext,
  sessionKey: string,
) {
  return join(context.storageRoot, "sessions", ...sessionKeyToSegments(sessionKey));
}

export function sessionFilePath(context: ExecutionContext, sessionKey: string) {
  return join(sessionDirectory(context, sessionKey), SESSION_FILE_NAME);
}

export async function ensureSession(
  context: ExecutionContext,
  sessionKey: string,
  options: {
    actor: string | undefined;
    status: SessionStatus | undefined;
    tags: string[] | undefined;
  } = {
    actor: undefined,
    status: undefined,
    tags: undefined,
  },
) {
  const sessionPath = sessionFilePath(context, sessionKey);
  const now = new Date().toISOString();
  const existing = await readJsonFile<SessionMetadata>(sessionPath);
  const next: SessionMetadata = existing ?? {
    actor: options.actor,
    archivedAt: undefined,
    branch: context.branch,
    createdAt: now,
    cwd: context.cwd,
    gitDir: context.gitDir,
    lastThoughtAt: undefined,
    lastThoughtNumber: undefined,
    projectRoot: context.projectRoot,
    sessionKey,
    status: options.status ?? "active",
    tags: options.tags ?? [],
    thoughtCount: 0,
    updatedAt: now,
  };

  next.actor = options.actor ?? next.actor;
  next.branch = context.branch ?? next.branch;
  next.cwd = context.cwd;
  next.gitDir = context.gitDir ?? next.gitDir;
  next.projectRoot = context.projectRoot;
  next.status = options.status ?? next.status;
  next.tags = options.tags ?? next.tags;
  next.updatedAt = now;

  await ensureDirectory(sessionDirectory(context, sessionKey));
  await writeJsonFileAtomic(sessionPath, next);

  return {
    created: existing === undefined,
    metadata: next,
    sessionPath,
  };
}

export async function loadSession(context: ExecutionContext, sessionKey: string) {
  const sessionPath = sessionFilePath(context, sessionKey);
  const metadata = await readJsonFile<SessionMetadata>(sessionPath);
  if (metadata === undefined) {
    throw new CliError(
      "SESSION_NOT_FOUND",
      `Session "${sessionKey}" does not exist for ${context.projectRoot}`,
    );
  }
  return { metadata, sessionPath };
}

export async function updateSession(
  context: ExecutionContext,
  sessionKey: string,
  mutate: (metadata: SessionMetadata) => SessionMetadata,
) {
  const { metadata, sessionPath } = await loadSession(context, sessionKey);
  const next = mutate(metadata);
  next.updatedAt = new Date().toISOString();
  await writeJsonFileAtomic(sessionPath, next);
  return next;
}

export async function listSessions(
  context: ExecutionContext,
  filters: {
    actor: string | undefined;
    branch: string | undefined;
    status: SessionStatus | undefined;
  },
) {
  const sessionFiles = await walkFiles(join(context.storageRoot, "sessions"), SESSION_FILE_NAME);
  const sessions: SessionMetadata[] = [];

  for (const sessionFile of sessionFiles) {
    const metadata = await readJsonFile<SessionMetadata>(sessionFile);
    if (metadata === undefined) {
      continue;
    }

    if (filters.actor !== undefined && metadata.actor !== filters.actor) {
      continue;
    }

    if (filters.branch !== undefined && metadata.branch !== filters.branch) {
      continue;
    }

    if (filters.status !== undefined && metadata.status !== filters.status) {
      continue;
    }

    sessions.push(metadata);
  }

  return sessions.sort((left, right) =>
    left.updatedAt < right.updatedAt ? 1 : left.updatedAt > right.updatedAt ? -1 : 0,
  );
}

export function sessionRelativePath(
  context: ExecutionContext,
  sessionKey: string,
) {
  return relative(context.storageRoot, sessionDirectory(context, sessionKey));
}
