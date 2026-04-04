import { describe, expect, it } from "vitest";

import {
  createGitWorkspace,
  invokeCli,
  requireCliData,
  requireJsonArray,
  requireJsonObject,
  requireString,
} from "../helpers.js";

describe("line reselection", () => {
  it("recommends reselecting when another path clearly dominates the selected line", async () => {
    const workspace = await createGitWorkspace();
    try {
      const sessionKey = "codex/line-reselect";

      await invokeCli(["board", "create", "-s", sessionKey], { cwd: workspace.cwd });
      await invokeCli(
        ["atom", "upsert", "-s", sessionKey, "-a", "problem/core", "-k", "problem", ":The current selected path is too risky."],
        { cwd: workspace.cwd },
      );
      await invokeCli(
        ["atom", "upsert", "-s", sessionKey, "-a", "goal/main", "-k", "goal", ":Ship the stable path."],
        { cwd: workspace.cwd },
      );
      await invokeCli(
        ["atom", "upsert", "-s", sessionKey, "-a", "tool/browser", "-k", "tool", ":Use browser validation as the tool."],
        { cwd: workspace.cwd },
      );
      await invokeCli(
        ["atom", "upsert", "-s", sessionKey, "-a", "path/risky", "-k", "path", ":Push the risky path with unresolved defects."],
        { cwd: workspace.cwd },
      );
      await invokeCli(
        ["atom", "upsert", "-s", sessionKey, "-a", "path/stable", "-k", "path", ":Take the stable path with real evidence."],
        { cwd: workspace.cwd },
      );
      await invokeCli(
        ["cell", "upsert", "-s", sessionKey, "-f", "problem/core", "-e", "targets", "-t", "goal/main"],
        { cwd: workspace.cwd },
      );
      await invokeCli(
        ["cell", "upsert", "-s", sessionKey, "-f", "path/risky", "-e", "supports", "-t", "goal/main"],
        { cwd: workspace.cwd },
      );
      await invokeCli(
        ["cell", "upsert", "-s", sessionKey, "-f", "path/stable", "-e", "supports", "-t", "goal/main"],
        { cwd: workspace.cwd },
      );
      await invokeCli(
        ["cell", "upsert", "-s", sessionKey, "-f", "path/stable", "-e", "uses", "-t", "tool/browser"],
        { cwd: workspace.cwd },
      );
      await invokeCli(["line", "select", "-s", sessionKey, "-a", "path/risky"], {
        cwd: workspace.cwd,
      });
      await invokeCli(
        ["atom", "upsert", "-s", sessionKey, "-a", "finding/runtime", "-k", "finding", ":Runtime QA found a blocking defect on the risky path."],
        { cwd: workspace.cwd },
      );
      await invokeCli(
        ["cell", "upsert", "-s", sessionKey, "-f", "finding/runtime", "-e", "threatens", "-t", "path/risky"],
        { cwd: workspace.cwd },
      );
      await invokeCli(
        ["proof", "record", "-s", sessionKey, "-t", "path/stable", "-v", "pass", ":Validated by browser QA screenshot and runtime checks."],
        { cwd: workspace.cwd },
      );
      await invokeCli(
        ["proof", "record", "-s", sessionKey, "-t", "goal/main", "-v", "pass", ":Validated by browser QA screenshot and runtime checks."],
        { cwd: workspace.cwd },
      );

      const search = await invokeCli(["search", "show", "-s", sessionKey, "-d", "4"], {
        cwd: workspace.cwd,
      });
      const report = requireJsonObject(requireCliData(search.stdoutJson).report);
      const candidateLines = requireJsonArray(report.candidateLines);
      expect(requireString(requireJsonObject(candidateLines[0]).pathId)).toBe("path/stable");
      const responses = requireJsonArray(report.responses);
      expect(responses).toContainEqual(
        expect.objectContaining({
          command: ["line", "select", sessionKey, "@tip", "path/stable"],
          kind: "line.reselect",
        }),
      );
    } finally {
      await workspace.cleanup();
    }
  });
});
