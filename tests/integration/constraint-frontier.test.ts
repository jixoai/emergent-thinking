import { describe, expect, it } from "vitest";

import {
  createGitWorkspace,
  invokeCli,
  requireCliData,
  requireJsonObject,
  requireString,
} from "../helpers.js";

function requireReport(result: Awaited<ReturnType<typeof invokeCli>>) {
  const data = requireCliData(result.stdoutJson);
  return requireJsonObject(data.report);
}

describe("constraint frontier", () => {
  it("treats abstract constraints as proof debt instead of direct threats", async () => {
    const workspace = await createGitWorkspace();
    try {
      const sessionKey = "codex/constraint-legality";

      await invokeCli(["board", "create", "-s", sessionKey], { cwd: workspace.cwd });
      await invokeCli(
        ["atom", "upsert", "-s", sessionKey, "-a", "problem/core", "-k", "problem", ":A path must satisfy hard constraints without inventing fake threats."],
        { cwd: workspace.cwd },
      );
      await invokeCli(
        ["atom", "upsert", "-s", sessionKey, "-a", "goal/main", "-k", "goal", ":Ship a valid path."],
        { cwd: workspace.cwd },
      );
      await invokeCli(
        ["atom", "upsert", "-s", sessionKey, "-a", "constraint/worker", "-k", "constraint", ":All heavy logic stays off the main thread."],
        { cwd: workspace.cwd },
      );
      await invokeCli(
        ["atom", "upsert", "-s", sessionKey, "-a", "path/mainline", "-k", "path", ":Use a worker-backed browser path."],
        { cwd: workspace.cwd },
      );

      const result = await invokeCli(
        ["cell", "upsert", "-s", sessionKey, "-f", "constraint/worker", "-e", "threatens", "-t", "path/mainline"],
        { cwd: workspace.cwd },
      );

      expect(result.exitCode).toBe(1);
      expect(result.stderrJson).toMatchObject({
        error: {
          code: "ILLEGAL_CELL",
        },
        ok: false,
      });
    } finally {
      await workspace.cleanup();
    }
  });

  it("keeps the board contested until active constraints receive explicit proof", async () => {
    const workspace = await createGitWorkspace();
    try {
      const sessionKey = "codex/constraint-frontier";

      await invokeCli(["board", "create", "-s", sessionKey], { cwd: workspace.cwd });
      await invokeCli(
        ["atom", "upsert", "-s", sessionKey, "-a", "problem/core", "-k", "problem", ":Build a single-file app with hard runtime constraints."],
        { cwd: workspace.cwd },
      );
      await invokeCli(
        ["atom", "upsert", "-s", sessionKey, "-a", "goal/main", "-k", "goal", ":Ship a working browser artifact."],
        { cwd: workspace.cwd },
      );
      await invokeCli(
        ["atom", "upsert", "-s", sessionKey, "-a", "constraint/worker", "-k", "constraint", ":All game logic must stay off the UI thread."],
        { cwd: workspace.cwd },
      );
      await invokeCli(
        ["atom", "upsert", "-s", sessionKey, "-a", "constraint/cloud", "-k", "constraint", ":Cloud engine integration must remain available."],
        { cwd: workspace.cwd },
      );
      await invokeCli(
        ["atom", "upsert", "-s", sessionKey, "-a", "path/mainline", "-k", "path", ":Implement the worker-driven browser path."],
        { cwd: workspace.cwd },
      );
      await invokeCli(
        ["atom", "upsert", "-s", sessionKey, "-a", "tool/browser", "-k", "tool", ":Use browser validation to check the artifact."],
        { cwd: workspace.cwd },
      );
      await invokeCli(
        ["cell", "upsert", "-s", sessionKey, "-f", "problem/core", "-e", "targets", "-t", "goal/main"],
        { cwd: workspace.cwd },
      );
      await invokeCli(
        ["cell", "upsert", "-s", sessionKey, "-f", "path/mainline", "-e", "supports", "-t", "goal/main"],
        { cwd: workspace.cwd },
      );
      await invokeCli(
        ["cell", "upsert", "-s", sessionKey, "-f", "path/mainline", "-e", "uses", "-t", "tool/browser"],
        { cwd: workspace.cwd },
      );
      await invokeCli(["line", "select", "-s", sessionKey, "-a", "path/mainline"], {
        cwd: workspace.cwd,
      });
      await invokeCli(
        ["proof", "record", "-s", sessionKey, "-t", "path/mainline", "-v", "pass", ":Validated the selected implementation line."],
        { cwd: workspace.cwd },
      );
      await invokeCli(
        ["proof", "record", "-s", sessionKey, "-t", "goal/main", "-v", "pass", ":Validated the delivered browser artifact."],
        { cwd: workspace.cwd },
      );

      const readyJudge = await invokeCli(["board", "judge", "-s", sessionKey], {
        cwd: workspace.cwd,
      });
      expect(requireString(requireReport(readyJudge).phase)).toBe("ready");

      await invokeCli(
        ["proof", "record", "-s", sessionKey, "-t", "constraint/worker", "-v", "pass", ":Confirmed worker-only execution for game logic."],
        { cwd: workspace.cwd },
      );
      await invokeCli(
        ["proof", "record", "-s", sessionKey, "-t", "constraint/cloud", "-v", "pass", ":Confirmed the cloud engine entry point remains exposed."],
        { cwd: workspace.cwd },
      );

      const convergedJudge = await invokeCli(["board", "judge", "-s", sessionKey], {
        cwd: workspace.cwd,
      });
      expect(requireString(requireReport(convergedJudge).phase)).toBe("converged");
    } finally {
      await workspace.cleanup();
    }
  });
});
