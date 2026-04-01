import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { createGitWorkspace, invokeCli, packageRoot } from "./helpers.js";

describe("cli metadata", () => {
  it("reports the package version from package.json", async () => {
    const packageJson = JSON.parse(
      await readFile(join(packageRoot, "package.json"), "utf8"),
    ) as { version?: unknown };

    const result = await invokeCli(["--version"], {
      cwd: packageRoot,
    });

    expect(result.exitCode).toBe(0);
    expect(result.stdoutJson?.version).toBe(packageJson.version);
  });

  it("returns hydrated session data from compact", async () => {
    const workspace = await createGitWorkspace();

    try {
      await invokeCli(["thought", "append", "--session-key", "codex/compact-meta"], {
        cwd: workspace.cwd,
        stdin: JSON.stringify({
          architecturalTarget: "PLATFORM_LAW",
          clientRequestId: "compact-meta-1",
          cognitivePhase: "YANG_CONSTRUCT",
          historyEntry: {
            content: "采用 sessionKey 分片。",
            kind: "decision",
            role: "ai",
          },
          nextThoughtNeeded: false,
          thought: "记录 compact session 元数据",
          thoughtNumber: 1,
          totalThoughts: 1,
        }),
      });

      const compact = await invokeCli(
        ["compact", "--session-key", "codex/compact-meta"],
        { cwd: workspace.cwd },
      );

      expect(compact.exitCode).toBe(0);
      expect(compact.stdoutJson?.data.session.thoughtCount).toBe(1);
      expect(compact.stdoutJson?.data.session.lastThoughtNumber).toBe(1);
    } finally {
      await workspace.cleanup();
    }
  });
});
