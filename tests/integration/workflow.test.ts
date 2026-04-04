import { describe, expect, it } from "vitest";

import {
  createGitWorkspace,
  invokeCli,
  requireJsonArray,
  requireCliData,
  requireJsonObject,
  requireString,
} from "../helpers.js";

function requireReport(result: Awaited<ReturnType<typeof invokeCli>>) {
  const data = requireCliData(result.stdoutJson);
  return requireJsonObject(data.report);
}

describe("attention workflow", () => {
  it("moves from empty to converged through line and proof work", async () => {
    const workspace = await createGitWorkspace();
    try {
      const sessionKey = "codex/workflow";
      const create = await invokeCli(["board", "create", "-s", sessionKey], {
        cwd: workspace.cwd,
      });
      expect(create.exitCode).toBe(0);

      const emptyJudge = await invokeCli(["board", "judge", "-s", sessionKey], {
        cwd: workspace.cwd,
      });
      expect(requireReport(emptyJudge)).toMatchObject({
        phase: "empty",
      });

      await invokeCli(
        ["atom", "upsert", "-s", sessionKey, "-a", "problem/core", "-k", "problem", ":Current system is only a ledger."],
        { cwd: workspace.cwd },
      );
      await invokeCli(
        ["atom", "upsert", "-s", sessionKey, "-a", "goal/search", "-k", "goal", ":Turn the board into a real search core."],
        { cwd: workspace.cwd },
      );

      const framingJudge = await invokeCli(["board", "judge", "-s", sessionKey], {
        cwd: workspace.cwd,
      });
      expect(requireReport(framingJudge)).toMatchObject({
        phase: "framing",
      });

      await invokeCli(
        ["atom", "upsert", "-s", sessionKey, "-a", "path/mainline", "-k", "path", ":Build the board-search kernel around sparse attention."],
        { cwd: workspace.cwd },
      );
      await invokeCli(
        ["cell", "upsert", "-s", sessionKey, "-f", "problem/core", "-e", "targets", "-t", "goal/search"],
        { cwd: workspace.cwd },
      );
      await invokeCli(
        ["cell", "upsert", "-s", sessionKey, "-f", "path/mainline", "-e", "supports", "-t", "goal/search"],
        { cwd: workspace.cwd },
      );
      await invokeCli(
        ["atom", "upsert", "-s", sessionKey, "-a", "tool/sqlite", "-k", "tool", ":Use SQLite for concurrent local state."],
        { cwd: workspace.cwd },
      );
      await invokeCli(
        ["cell", "upsert", "-s", sessionKey, "-f", "path/mainline", "-e", "uses", "-t", "tool/sqlite"],
        { cwd: workspace.cwd },
      );
      await invokeCli(
        ["line", "select", "-s", sessionKey, "-a", "path/mainline"],
        { cwd: workspace.cwd },
      );

      const readyJudge = await invokeCli(["board", "judge", "-s", sessionKey], {
        cwd: workspace.cwd,
      });
      expect(requireReport(readyJudge)).toMatchObject({
        phase: "ready",
      });

      const search = await invokeCli(["search", "show", "-s", sessionKey, "-d", "4"], {
        cwd: workspace.cwd,
      });
      const searchData = requireCliData(search.stdoutJson);
      const report = requireJsonObject(searchData.report);
      expect(requireString(report.phase)).toBe("ready");
      const responses = requireJsonArray(report.responses);
      expect(responses).toContainEqual(
        expect.objectContaining({
          command: ["compact", sessionKey, "@tip", "state"],
          kind: "implement.draft",
        }),
      );

      await invokeCli(
        ["proof", "record", "-s", sessionKey, "-t", "path/mainline", "-v", "pass", ":Validated by review and search invariants."],
        { cwd: workspace.cwd },
      );

      const stillReadyJudge = await invokeCli(["board", "judge", "-s", sessionKey], {
        cwd: workspace.cwd,
      });
      expect(requireReport(stillReadyJudge)).toMatchObject({
        phase: "ready",
      });

      await invokeCli(
        ["proof", "record", "-s", sessionKey, "-t", "goal/search", "-v", "pass", ":Validated the selected line against the intended outcome."],
        { cwd: workspace.cwd },
      );

      const convergedJudge = await invokeCli(["board", "judge", "-s", sessionKey], {
        cwd: workspace.cwd,
      });
      expect(requireReport(convergedJudge)).toMatchObject({
        phase: "converged",
      });
    } finally {
      await workspace.cleanup();
    }
  });
});
