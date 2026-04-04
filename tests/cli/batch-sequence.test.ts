import { describe, expect, it } from "vitest";

import {
  createGitWorkspace,
  invokeCli,
  requireCliData,
  requireJsonObject,
  requireNumber,
  requireString,
} from "../helpers.js";

describe("JSON request sequences", () => {
  it("executes a JSON-array sequence sequentially and returns the final result", async () => {
    const workspace = await createGitWorkspace();
    try {
      const create = await invokeCli(["board", "create", "-s", "codex/batch"], {
        cwd: workspace.cwd,
      });
      expect(create.exitCode).toBe(0);

      const result = await invokeCli(
        [
          JSON.stringify([
            ["atom", "upsert", "codex/batch", "@tip", "problem/core", "problem", ":Define the core problem."],
            ["atom", "upsert", "codex/batch", "@tip", "goal/main", "goal", ":Reach ready."],
            ["atom", "upsert", "codex/batch", "@tip", "path/mainline", "path", ":Implement the selected line."],
            ["atom", "upsert", "codex/batch", "@tip", "tool/sqlite", "tool", ":Use sqlite storage."],
            ["cell", "upsert", "codex/batch", "@tip", null, "problem/core", "targets", "goal/main"],
            ["cell", "upsert", "codex/batch", "@tip", null, "path/mainline", "supports", "goal/main"],
            ["cell", "upsert", "codex/batch", "@tip", null, "path/mainline", "uses", "tool/sqlite"],
            ["line", "select", "codex/batch", "@tip", "path/mainline"],
          ]),
        ],
        { cwd: workspace.cwd },
      );

      expect(result.exitCode).toBe(0);
      const data = requireCliData(result.stdoutJson);
      expect(requireNumber(data.count)).toBe(8);

      const final = requireJsonObject(data.final);
      const path = requireJsonObject(final.path);
      expect(requireString(path.id)).toBe("path/mainline");

      const judge = await invokeCli(["board", "judge", "-s", "codex/batch"], {
        cwd: workspace.cwd,
      });
      expect(judge.exitCode).toBe(0);
      expect(requireCliData(judge.stdoutJson)).toMatchObject({
        report: { phase: "ready" },
      });
    } finally {
      await workspace.cleanup();
    }
  });

  it("supports object batches for command sequences", async () => {
    const workspace = await createGitWorkspace();
    try {
      const create = await invokeCli(["board", "create", "-s", "codex/dict-batch"], {
        cwd: workspace.cwd,
      });
      expect(create.exitCode).toBe(0);

      const result = await invokeCli(
        [
          JSON.stringify({
            batch: [
              { cmd: "dict.set", k: "$TMP", s: "codex/dict-batch", v: "artifacts/tmp" },
              { cmd: "dict.getAll", s: "codex/dict-batch" },
            ],
          }),
        ],
        { cwd: workspace.cwd },
      );

      expect(result.exitCode).toBe(0);
      const data = requireCliData(result.stdoutJson);
      expect(requireNumber(data.count)).toBe(2);

      const final = requireJsonObject(data.final);
      const dict = requireJsonObject(final.dict);
      expect(requireString(dict.$TMP)).toBe("artifacts/tmp");
    } finally {
      await workspace.cleanup();
    }
  });

  it("rejects batch requests that rely on stdin bodies", async () => {
    const workspace = await createGitWorkspace();
    try {
      const create = await invokeCli(["board", "create", "-s", "codex/stdin-batch"], {
        cwd: workspace.cwd,
      });
      expect(create.exitCode).toBe(0);

      const result = await invokeCli(
        [JSON.stringify([["atom", "upsert", "codex/stdin-batch", "@tip", "goal/main", "goal"]])],
        {
          cwd: workspace.cwd,
          stdin: "stdin body should not be consumed by batch mode",
        },
      );

      expect(result.exitCode).toBe(1);
      expect(result.stderrJson).toMatchObject({
        error: {
          code: "INVALID_BATCH",
        },
        ok: false,
      });
    } finally {
      await workspace.cleanup();
    }
  });
});
