import { describe, expect, it } from "vitest";

import { createGitWorkspace, createPlainWorkspace, invokeCli, requireCliData } from "../helpers.js";

describe("context show", () => {
  it("resolves git project roots and storage inside .git", async () => {
    const workspace = await createGitWorkspace("feature/context-check");
    try {
      const result = await invokeCli(["context", "show"], {
        cwd: workspace.cwd,
      });

      expect(result.exitCode).toBe(0);
      expect(requireCliData(result.stdoutJson)).toMatchObject({
        branch: "feature/context-check",
        isGitRepo: true,
        projectRoot: workspace.root,
        storageRoot: `${workspace.root}/.git/.emergent-thinking`,
      });
    } finally {
      await workspace.cleanup();
    }
  });

  it("falls back to cwd for non-git directories", async () => {
    const workspace = await createPlainWorkspace();
    try {
      const result = await invokeCli(["context", "show"], {
        cwd: workspace.cwd,
      });

      expect(result.exitCode).toBe(0);
      expect(requireCliData(result.stdoutJson)).toMatchObject({
        isGitRepo: false,
        projectRoot: workspace.cwd,
        storageRoot: `${workspace.cwd}/.git/.emergent-thinking`,
      });
    } finally {
      await workspace.cleanup();
    }
  });
});
