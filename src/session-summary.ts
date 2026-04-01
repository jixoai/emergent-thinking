import { join } from "node:path";

import { pathExists } from "./filesystem.js";
import { sessionDirectory } from "./session.js";
import { latestThought, thoughtCount, withSessionDatabase } from "./store.js";
import type { ExecutionContext, SessionMetadata } from "./types.js";

export async function hydrateSessionSummary(
  context: ExecutionContext,
  metadata: SessionMetadata,
) {
  const storePath = join(sessionDirectory(context, metadata.sessionKey), "store.db");
  if (!(await pathExists(storePath))) {
    return metadata;
  }

  const summary = await withSessionDatabase(context, metadata.sessionKey, (database) => {
    const count = thoughtCount(database);
    const lastThought = latestThought(database, metadata.sessionKey);
    return {
      lastThoughtAt: lastThought?.createdAt,
      lastThoughtNumber: lastThought?.thoughtNumber,
      thoughtCount: count,
    };
  });

  return {
    ...metadata,
    lastThoughtAt: summary.lastThoughtAt,
    lastThoughtNumber: summary.lastThoughtNumber,
    thoughtCount: summary.thoughtCount,
  };
}
