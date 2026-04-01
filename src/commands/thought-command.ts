import type { Readable } from "node:stream";

import { getStringOption } from "../cli-args.js";
import { CliError } from "../errors.js";
import { readStdin } from "../output.js";
import { ensureSession, updateSession } from "../session.js";
import { hydrateSessionSummary } from "../session-summary.js";
import { getThought, insertThought, listThoughts, withSessionDatabase } from "../store.js";
import { ThoughtAppendInputSchema, type ExecutionContext } from "../types.js";

export async function handleThoughtAppend(
  context: ExecutionContext,
  sessionKey: string,
  stdin: Readable,
  options: Record<string, boolean | string | string[]>,
) {
  const payload = await readStdin(stdin);
  if (payload.trim().length === 0) {
    throw new CliError("EMPTY_STDIN", "thought append expects JSON on stdin");
  }

  const json = JSON.parse(payload) as unknown;
  const input = ThoughtAppendInputSchema.parse(json);
  const actor = getStringOption(options, "actor") ?? input.actor;

  await ensureSession(context, sessionKey, {
    actor,
    status: undefined,
    tags: undefined,
  });
  const inserted = await withSessionDatabase(context, sessionKey, (database) =>
    insertThought(database, sessionKey, { ...input, actor }),
  );
  const session = await updateSession(context, sessionKey, (metadata) => ({
    ...metadata,
    actor: actor ?? metadata.actor,
  }));
  const hydratedSession = await hydrateSessionSummary(context, session);

  return {
    idempotent: inserted.idempotent,
    session: hydratedSession,
    thought: inserted.record,
  };
}

export async function handleThoughtList(
  context: ExecutionContext,
  sessionKey: string,
) {
  const thoughts = await withSessionDatabase(context, sessionKey, (database) =>
    listThoughts(database, sessionKey),
  );
  return { thoughts };
}

export async function handleThoughtGet(
  context: ExecutionContext,
  sessionKey: string,
  options: Record<string, boolean | string | string[]>,
) {
  const thoughtId = getStringOption(options, "thought-id");
  const thoughtNumberRaw = getStringOption(options, "thought-number");
  const thoughtNumber =
    thoughtNumberRaw === undefined
      ? undefined
      : Number.parseInt(thoughtNumberRaw, 10);

  if (thoughtId === undefined && thoughtNumber === undefined) {
    throw new CliError(
      "MISSING_OPTION",
      "thought get requires --thought-id or --thought-number",
    );
  }

  const thought = await withSessionDatabase(context, sessionKey, (database) =>
    getThought(database, sessionKey, { thoughtId, thoughtNumber }),
  );

  if (thought === undefined) {
    throw new CliError("THOUGHT_NOT_FOUND", "Thought was not found");
  }

  return { thought };
}
