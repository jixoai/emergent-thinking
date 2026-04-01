import { join } from "node:path";

import { ensureDirectory } from "../filesystem.js";
import { loadSession, sessionDirectory, updateSession } from "../session.js";
import { hydrateSessionSummary } from "../session-summary.js";
import { buildCompactEntries, withSessionDatabase, writeArtifact } from "../store.js";
import type { CompactEntry, ExecutionContext } from "../types.js";

export async function handleCompact(
  context: ExecutionContext,
  sessionKey: string,
) {
  await loadSession(context, sessionKey);
  const compactText = await withSessionDatabase(context, sessionKey, (database) => {
    const entries = buildCompactEntries(database);
    const content = renderCompact(entries);
    writeArtifact(database, {
      content,
      kind: "compact-history",
      relativePath: "artifacts/latest-compact.md",
    });
    return content;
  });

  const artifactDirectory = join(sessionDirectory(context, sessionKey), "artifacts");
  await ensureDirectory(artifactDirectory);
  await import("node:fs/promises").then(({ writeFile }) =>
    writeFile(join(artifactDirectory, "latest-compact.md"), compactText, "utf8"),
  );

  const session = await updateSession(context, sessionKey, (metadata) => metadata);

  return {
    compact: compactText,
    session: await hydrateSessionSummary(context, session),
  };
}

function renderCompact(entries: CompactEntry[]) {
  const lines = ["<history>"];
  for (const entry of entries) {
    if (entry.role === "user") {
      lines.push(`<user>${entry.content}</user>`);
      continue;
    }

    lines.push(`<ai>${entry.prefix}:${entry.content}</ai>`);
  }
  lines.push("</history>");
  return lines.join("\n");
}
