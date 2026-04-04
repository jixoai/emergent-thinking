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

describe("goal coverage", () => {
  it("keeps the selected line ready until it covers every active goal", async () => {
    const workspace = await createGitWorkspace();
    try {
      const sessionKey = "codex/goal-coverage";

      await invokeCli(["board", "create", "-s", sessionKey], { cwd: workspace.cwd });
      await invokeCli(
        ["atom", "upsert", "-s", sessionKey, "-a", "problem/core", "-k", "problem", ":The task has multiple acceptance goals."],
        { cwd: workspace.cwd },
      );
      await invokeCli(
        ["atom", "upsert", "-s", sessionKey, "-a", "goal/runtime", "-k", "goal", ":The page must run in the browser."],
        { cwd: workspace.cwd },
      );
      await invokeCli(
        ["atom", "upsert", "-s", sessionKey, "-a", "goal/ux", "-k", "goal", ":The page must expose the required controls."],
        { cwd: workspace.cwd },
      );
      await invokeCli(
        ["atom", "upsert", "-s", sessionKey, "-a", "path/mainline", "-k", "path", ":Implement the browser-facing mainline."],
        { cwd: workspace.cwd },
      );
      await invokeCli(
        ["atom", "upsert", "-s", sessionKey, "-a", "tool/browser", "-k", "tool", ":Use browser validation as the execution substrate."],
        { cwd: workspace.cwd },
      );
      await invokeCli(
        ["cell", "upsert", "-s", sessionKey, "-f", "problem/core", "-e", "targets", "-t", "goal/runtime"],
        { cwd: workspace.cwd },
      );
      await invokeCli(
        ["cell", "upsert", "-s", sessionKey, "-f", "path/mainline", "-e", "supports", "-t", "goal/runtime"],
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
        ["proof", "record", "-s", sessionKey, "-t", "path/mainline", "-v", "pass", ":Validated the chosen line."],
        { cwd: workspace.cwd },
      );
      await invokeCli(
        ["proof", "record", "-s", sessionKey, "-t", "goal/runtime", "-v", "pass", ":Validated the runtime goal."],
        { cwd: workspace.cwd },
      );
      await invokeCli(
        ["proof", "record", "-s", sessionKey, "-t", "goal/ux", "-v", "pass", ":Validated the UX goal separately."],
        { cwd: workspace.cwd },
      );

      const framingJudge = await invokeCli(["board", "judge", "-s", sessionKey], {
        cwd: workspace.cwd,
      });
      expect(requireString(requireReport(framingJudge).phase)).toBe("framing");

      await invokeCli(
        ["cell", "upsert", "-s", sessionKey, "-f", "path/mainline", "-e", "supports", "-t", "goal/ux"],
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
