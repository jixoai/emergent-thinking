import { describe, expect, it } from "vitest";

import {
  createGitWorkspace,
  invokeCli,
  requireCliData,
  requireJsonArray,
  requireJsonObject,
  requireString,
} from "../helpers.js";

function requireReport(result: Awaited<ReturnType<typeof invokeCli>>) {
  const data = requireCliData(result.stdoutJson);
  return requireJsonObject(data.report);
}

describe("structure sweep", () => {
  it("returns one executable sequence for obvious structural debt", async () => {
    const workspace = await createGitWorkspace();
    try {
      const sessionKey = "codex/structure-sweep";

      await invokeCli(["board", "create", "-s", sessionKey], { cwd: workspace.cwd });
      await invokeCli(
        ["atom", "upsert", "-s", sessionKey, "-a", "problem/core", "-k", "problem", ":The task needs a selected line with explicit coverage."],
        { cwd: workspace.cwd },
      );
      await invokeCli(
        ["atom", "upsert", "-s", sessionKey, "-a", "goal/runtime", "-k", "goal", ":The implementation must run."],
        { cwd: workspace.cwd },
      );
      await invokeCli(
        ["atom", "upsert", "-s", sessionKey, "-a", "goal/ux", "-k", "goal", ":The implementation must expose the requested controls."],
        { cwd: workspace.cwd },
      );
      await invokeCli(
        ["atom", "upsert", "-s", sessionKey, "-a", "path/mainline", "-k", "path", ":Implement the main browser line."],
        { cwd: workspace.cwd },
      );
      await invokeCli(
        ["line", "select", "-s", sessionKey, "-a", "path/mainline"],
        { cwd: workspace.cwd },
      );

      const search = await invokeCli(["search", "show", "-s", sessionKey, "-d", "4"], {
        cwd: workspace.cwd,
      });
      const report = requireReport(search);
      const responses = requireJsonArray(report.responses);
      expect(responses).toHaveLength(1);

      const action = requireJsonObject(responses[0]);
      expect(requireString(action.kind)).toBe("line.structure-sweep");
      const command = requireJsonArray(action.command);
      expect(command).toHaveLength(4);

      const apply = await invokeCli([JSON.stringify(command)], {
        cwd: workspace.cwd,
      });
      expect(apply.exitCode).toBe(0);

      const afterFirstApply = await invokeCli(["board", "show", "-s", sessionKey], {
        cwd: workspace.cwd,
      });
      const afterFirstStats = requireJsonObject(requireCliData(afterFirstApply.stdoutJson).stats);
      const firstPositionCount = Number(afterFirstStats.positionCount);

      const judge = await invokeCli(["board", "judge", "-s", sessionKey], {
        cwd: workspace.cwd,
      });
      expect(requireString(requireReport(judge).phase)).toBe("ready");

      const reapply = await invokeCli([JSON.stringify(command)], {
        cwd: workspace.cwd,
      });
      expect(reapply.exitCode).toBe(0);

      const afterSecondApply = await invokeCli(["board", "show", "-s", sessionKey], {
        cwd: workspace.cwd,
      });
      const afterSecondStats = requireJsonObject(requireCliData(afterSecondApply.stdoutJson).stats);
      expect(Number(afterSecondStats.positionCount)).toBe(firstPositionCount);
    } finally {
      await workspace.cleanup();
    }
  });
});
