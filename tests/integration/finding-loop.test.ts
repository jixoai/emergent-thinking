import { describe, expect, it } from "vitest";

import { createGitWorkspace, invokeCli, requireCliData, requireJsonObject, requireString } from "../helpers.js";

function requireReport(result: Awaited<ReturnType<typeof invokeCli>>) {
  const data = requireCliData(result.stdoutJson);
  return requireJsonObject(data.report);
}

describe("finding repair loop", () => {
  it("returns to converged after a threatening finding is repaired and proven closed", async () => {
    const workspace = await createGitWorkspace();
    try {
      const sessionKey = "codex/finding-loop";

      await invokeCli(["board", "create", "-s", sessionKey], { cwd: workspace.cwd });
      await invokeCli(
        ["atom", "upsert", "-s", sessionKey, "-a", "problem/core", "-k", "problem", ":A runtime defect can re-open the selected line."],
        { cwd: workspace.cwd },
      );
      await invokeCli(
        ["atom", "upsert", "-s", sessionKey, "-a", "goal/stable", "-k", "goal", ":Keep the selected line stable after QA."],
        { cwd: workspace.cwd },
      );
      await invokeCli(
        ["atom", "upsert", "-s", sessionKey, "-a", "path/mainline", "-k", "path", ":Repair and re-validate the main implementation path."],
        { cwd: workspace.cwd },
      );
      await invokeCli(
        ["atom", "upsert", "-s", sessionKey, "-a", "tool/test-runner", "-k", "tool", ":Use automated validation as the attached tool."],
        { cwd: workspace.cwd },
      );
      await invokeCli(
        ["cell", "upsert", "-s", sessionKey, "-f", "problem/core", "-e", "targets", "-t", "goal/stable"],
        { cwd: workspace.cwd },
      );
      await invokeCli(
        ["cell", "upsert", "-s", sessionKey, "-f", "path/mainline", "-e", "supports", "-t", "goal/stable"],
        { cwd: workspace.cwd },
      );
      await invokeCli(
        ["cell", "upsert", "-s", sessionKey, "-f", "path/mainline", "-e", "uses", "-t", "tool/test-runner"],
        { cwd: workspace.cwd },
      );
      await invokeCli(["line", "select", "-s", sessionKey, "-a", "path/mainline"], {
        cwd: workspace.cwd,
      });
      await invokeCli(
        ["proof", "record", "-s", sessionKey, "-t", "path/mainline", "-v", "pass", ":Initial validation passed before the new defect."],
        { cwd: workspace.cwd },
      );
      await invokeCli(
        ["proof", "record", "-s", sessionKey, "-t", "goal/stable", "-v", "pass", ":Confirmed the selected line satisfies the stability goal."],
        { cwd: workspace.cwd },
      );

      const initialJudge = await invokeCli(["board", "judge", "-s", sessionKey], {
        cwd: workspace.cwd,
      });
      expect(requireString(requireReport(initialJudge).phase)).toBe("converged");

      await invokeCli(
        ["atom", "upsert", "-s", sessionKey, "-a", "finding/js-syntax", "-k", "finding", ":QA found an invalid token syntax error in the revised build."],
        { cwd: workspace.cwd },
      );
      await invokeCli(
        ["cell", "upsert", "-s", sessionKey, "-f", "finding/js-syntax", "-e", "threatens", "-t", "path/mainline"],
        { cwd: workspace.cwd },
      );

      const contestedJudge = await invokeCli(["board", "judge", "-s", sessionKey], {
        cwd: workspace.cwd,
      });
      expect(requireString(requireReport(contestedJudge).phase)).toBe("contested");

      await invokeCli(
        ["proof", "record", "-s", sessionKey, "-t", "path/mainline", "-v", "pass", ":Revalidated after fixing the syntax error."],
        { cwd: workspace.cwd },
      );

      const finalJudge = await invokeCli(["board", "judge", "-s", sessionKey], {
        cwd: workspace.cwd,
      });
      expect(requireString(requireReport(finalJudge).phase)).toBe("converged");
    } finally {
      await workspace.cleanup();
    }
  });
});
