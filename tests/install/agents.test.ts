import { describe, expect, it } from "vitest";

import { formatAgentLabel, resolveManagedAgents } from "../../src/install/agents.js";

describe("managed agent registry", () => {
  it("keeps official skills agent labels", () => {
    expect(formatAgentLabel("claude-code")).toBe("Claude Code");
    expect(formatAgentLabel("codex")).toBe("Codex");
    expect(formatAgentLabel("qwen-code")).toBe("Qwen Code");
    expect(formatAgentLabel("unknown-agent")).toBe("unknown-agent");
  });

  it("resolves global and project command targets for supported agents", () => {
    const globalAgents = resolveManagedAgents(
      ["codex", "claude-code", "cursor"],
      "global",
      "/repo/demo",
    );
    const projectAgents = resolveManagedAgents(
      ["codex", "claude-code"],
      "project",
      "/repo/demo",
    );

    expect(globalAgents.map((agent) => agent.id)).toEqual(["codex", "claude-code"]);
    expect(globalAgents.map((agent) => agent.commandFilePath)).toEqual([
      expect.stringContaining("/.codex/prompts/emergent-thinking.md"),
      expect.stringContaining("/.claude/commands/emergent-thinking.md"),
    ]);
    expect(projectAgents.map((agent) => agent.commandFilePath)).toEqual([
      "/repo/demo/.codex/prompts/emergent-thinking.md",
      "/repo/demo/.claude/commands/emergent-thinking.md",
    ]);
  });
});
