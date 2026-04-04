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
      ["codex", "claude-code", "cline", "gemini-cli", "cursor"],
      "global",
      "/repo/demo",
    );
    const projectAgents = resolveManagedAgents(
      ["codex", "claude-code", "cursor", "github-copilot", "qoder"],
      "project",
      "/repo/demo",
    );

    expect(globalAgents.map((agent) => agent.id)).toEqual([
      "codex",
      "claude-code",
      "cline",
      "gemini-cli",
      "cursor",
    ]);
    expect(globalAgents.map((agent) => agent.commandTarget?.path)).toEqual([
      expect.stringContaining("/.codex/prompts/emergent-thinking.md"),
      expect.stringContaining("/.claude/commands/emergent-thinking.md"),
      expect.stringContaining("/Documents/Cline/Workflows/emergent-thinking.md"),
      expect.stringContaining("/.gemini/commands/emergent-thinking.toml"),
      undefined,
    ]);
    expect(projectAgents.map((agent) => agent.commandTarget?.path)).toEqual([
      "/repo/demo/.codex/prompts/emergent-thinking.md",
      "/repo/demo/.claude/commands/emergent-thinking.md",
      "/repo/demo/.cursor/commands/emergent-thinking.md",
      "/repo/demo/.github/prompts/emergent-thinking.prompt.md",
      "/repo/demo/.qoder/commands/emergent-thinking.md",
    ]);
    expect(projectAgents.map((agent) => agent.promptTarget?.path)).toEqual([
      "/repo/demo/AGENTS.md",
      "/repo/demo/CLAUDE.md",
      "/repo/demo/.cursor/rules/emergent-thinking.mdc",
      "/repo/demo/.github/copilot-instructions.md",
      "/repo/demo/AGENTS.md",
    ]);
  });
});
