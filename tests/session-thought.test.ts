import { describe, expect, it } from "vitest";

import { createGitWorkspace, invokeCli, spawnCli } from "./helpers.js";

describe("session and thought workflow", () => {
  it("auto-creates sessions and keeps clientRequestId idempotent", async () => {
    const workspace = await createGitWorkspace();
    const payload = JSON.stringify({
      architecturalTarget: "PLATFORM_LAW",
      clientRequestId: "request-1",
      cognitivePhase: "YANG_CONSTRUCT",
      historyEntry: {
        content: "Implement the plan.",
        kind: "requirement",
        role: "user",
      },
      nextThoughtNeeded: false,
      thought: "记录需求",
      thoughtNumber: 1,
      totalThoughts: 1,
    });

    try {
      const first = await invokeCli(
        ["thought", "append", "--session-key", "codex/run-1", "--actor", "codex"],
        {
          cwd: workspace.cwd,
          stdin: payload,
        },
      );
      const second = await invokeCli(
        ["thought", "append", "--session-key", "codex/run-1", "--actor", "codex"],
        {
          cwd: workspace.cwd,
          stdin: payload,
        },
      );
      const session = await invokeCli(
        ["session", "show", "--session-key", "codex/run-1"],
        {
          cwd: workspace.cwd,
        },
      );

      expect(first.exitCode).toBe(0);
      expect(first.stdoutJson?.data.idempotent).toBe(false);
      expect(second.exitCode).toBe(0);
      expect(second.stdoutJson?.data.idempotent).toBe(true);
      expect(session.stdoutJson?.data.session.thoughtCount).toBe(1);
    } finally {
      await workspace.cleanup();
    }
  });

  it("compacts user requirements and ai decisions in thought order", async () => {
    const workspace = await createGitWorkspace();
    try {
      await invokeCli(["thought", "append", "--session-key", "codex/run-2"], {
        cwd: workspace.cwd,
        stdin: JSON.stringify({
          architecturalTarget: "UBIQUITOUS_LANGUAGE",
          clientRequestId: "requirement-1",
          cognitivePhase: "OBSERVE_BUSINESS",
          historyEntry: {
            content: "用户要求保留项目内上下文。",
            kind: "requirement",
            role: "user",
          },
          nextThoughtNeeded: true,
          thought: "记录用户需求",
          thoughtNumber: 1,
          totalThoughts: 2,
        }),
      });
      await invokeCli(["thought", "append", "--session-key", "codex/run-2"], {
        cwd: workspace.cwd,
        stdin: JSON.stringify({
          architecturalTarget: "PLATFORM_LAW",
          clientRequestId: "decision-1",
          cognitivePhase: "SYNTHESIS_ELEVATE",
          historyEntry: {
            content: "采用 session 分片，拒绝全局 current session。",
            kind: "decision",
            role: "ai",
          },
          nextThoughtNeeded: false,
          thought: "记录架构决策",
          thoughtNumber: 2,
          totalThoughts: 2,
        }),
      });

      const compact = await invokeCli(
        ["compact", "--session-key", "codex/run-2"],
        { cwd: workspace.cwd },
      );

      expect(compact.exitCode).toBe(0);
      expect(compact.stdoutJson?.data.compact).toContain(
        "<user>用户要求保留项目内上下文。</user>",
      );
      expect(compact.stdoutJson?.data.compact).toContain(
        "<ai>决策:采用 session 分片，拒绝全局 current session。</ai>",
      );
      expect(compact.stdoutJson?.data.compact.indexOf("<user>")).toBeLessThan(
        compact.stdoutJson?.data.compact.indexOf("<ai>"),
      );
    } finally {
      await workspace.cleanup();
    }
  });

  it("lists sessions with actor filtering", async () => {
    const workspace = await createGitWorkspace();
    try {
      await invokeCli(
        ["session", "ensure", "--session-key", "codex/list-a", "--actor", "codex"],
        { cwd: workspace.cwd },
      );
      await invokeCli(
        [
          "session",
          "ensure",
          "--session-key",
          "claude-code/list-b",
          "--actor",
          "claude-code",
        ],
        { cwd: workspace.cwd },
      );

      const listed = await invokeCli(["session", "list", "--actor", "codex"], {
        cwd: workspace.cwd,
      });

      expect(listed.exitCode).toBe(0);
      expect(listed.stdoutJson?.data.sessions).toHaveLength(1);
      expect(listed.stdoutJson?.data.sessions[0].sessionKey).toBe("codex/list-a");
    } finally {
      await workspace.cleanup();
    }
  });

  it(
    "supports concurrent session writes across many agents",
    async () => {
      const workspace = await createGitWorkspace();
      try {
        const jobs = Array.from({ length: 10 }, (_, index) =>
          spawnCli(
            ["thought", "append", "--session-key", `agent/${index + 1}`],
            {
              cwd: workspace.cwd,
              stdin: JSON.stringify({
                architecturalTarget: "ORTHOGONAL_ATOM",
                clientRequestId: `agent-${index + 1}`,
                cognitivePhase: "YANG_CONSTRUCT",
                nextThoughtNeeded: false,
                thought: `agent ${index + 1}`,
                thoughtNumber: 1,
                totalThoughts: 1,
              }),
            },
          ),
        );

        const results = await Promise.all(jobs);
        for (const result of results) {
          expect(result.code).toBe(0);
        }

        const listed = await invokeCli(["session", "list"], {
          cwd: workspace.cwd,
        });
        expect(listed.stdoutJson?.data.sessions).toHaveLength(10);
      } finally {
        await workspace.cleanup();
      }
    },
    20_000,
  );

  it("keeps same-session counts correct under concurrent writes", async () => {
    const workspace = await createGitWorkspace();
    try {
      const jobs = [1, 2].map((thoughtNumber) =>
        spawnCli(
          ["thought", "append", "--session-key", "codex/race"],
          {
            cwd: workspace.cwd,
            stdin: JSON.stringify({
              architecturalTarget: "PLATFORM_LAW",
              clientRequestId: `race-${thoughtNumber}`,
              cognitivePhase: "YANG_CONSTRUCT",
              nextThoughtNeeded: thoughtNumber === 1,
              thought: `race ${thoughtNumber}`,
              thoughtNumber,
              totalThoughts: 2,
            }),
          },
        ),
      );

      const results = await Promise.all(jobs);
      for (const result of results) {
        expect(result.code).toBe(0);
      }

      const session = await invokeCli(
        ["session", "show", "--session-key", "codex/race"],
        { cwd: workspace.cwd },
      );

      expect(session.stdoutJson?.data.session.thoughtCount).toBe(2);
      expect(session.stdoutJson?.data.session.lastThoughtNumber).toBe(2);
    } finally {
      await workspace.cleanup();
    }
  });
});
