import { describe, expect, it } from "vitest";

import { createGitWorkspace, createPlainWorkspace, invokeCli } from "./helpers.js";

describe("context show", () => {
  it("resolves git project roots and storage inside .git", async () => {
    const workspace = await createGitWorkspace("feature/context-check");
    try {
      const result = await invokeCli(["context", "show"], {
        cwd: workspace.cwd,
      });

      expect(result.exitCode).toBe(0);
      expect(result.stdoutJson?.data.projectRoot).toBe(workspace.root);
      expect(result.stdoutJson?.data.branch).toBe("feature/context-check");
      expect(result.stdoutJson?.data.storageRoot).toBe(
        `${workspace.root}/.git/.emergent-thinking`,
      );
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
      expect(result.stdoutJson?.data.isGitRepo).toBe(false);
      expect(result.stdoutJson?.data.projectRoot).toBe(workspace.cwd);
      expect(result.stdoutJson?.data.storageRoot).toBe(
        `${workspace.cwd}/.git/.emergent-thinking`,
      );
    } finally {
      await workspace.cleanup();
    }
  });
});
