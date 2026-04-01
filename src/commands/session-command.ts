import type { ExecutionContext, SessionStatus } from "../types.js";
import { getStringArrayOption, getStringOption } from "../cli-args.js";
import { CliError } from "../errors.js";
import { ensureSession, listSessions, loadSession, sessionRelativePath, updateSession } from "../session.js";
import { hydrateSessionSummary } from "../session-summary.js";

export async function handleSessionEnsure(
  context: ExecutionContext,
  sessionKey: string,
  options: Record<string, boolean | string | string[]>,
) {
  const ensured = await ensureSession(context, sessionKey, {
    actor: getStringOption(options, "actor"),
    status: undefined,
    tags: getStringArrayOption(options, "tag"),
  });

  return {
    created: ensured.created,
    session: {
      ...(await hydrateSessionSummary(context, ensured.metadata)),
      relativePath: sessionRelativePath(context, sessionKey),
    },
  };
}

export async function handleSessionShow(
  context: ExecutionContext,
  sessionKey: string,
) {
  const session = await loadSession(context, sessionKey);
  const hydrated = await hydrateSessionSummary(context, session.metadata);
  return {
    session: {
      ...hydrated,
      relativePath: sessionRelativePath(context, sessionKey),
    },
  };
}

export async function handleSessionList(
  context: ExecutionContext,
  options: Record<string, boolean | string | string[]>,
) {
  const status = getStringOption(options, "status");
  if (status !== undefined && status !== "active" && status !== "archived") {
    throw new CliError(
      "INVALID_OPTION",
      `Unsupported --status value "${status}"`,
    );
  }

  const sessions = await listSessions(context, {
    actor: getStringOption(options, "actor"),
    branch: getStringOption(options, "branch"),
    status: status as SessionStatus | undefined,
  });
  const hydrated = await Promise.all(
    sessions.map((session) => hydrateSessionSummary(context, session)),
  );

  return { sessions: hydrated };
}

export async function handleSessionArchive(
  context: ExecutionContext,
  sessionKey: string,
) {
  const session = await updateSession(context, sessionKey, (metadata) => ({
    ...metadata,
    archivedAt: new Date().toISOString(),
    status: "archived",
  }));

  return { session: await hydrateSessionSummary(context, session) };
}
