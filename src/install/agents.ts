import { join } from "node:path";

import { resolveHomeDirectory } from "./home.js";
import type {
  KnownCommandAgentId,
  ManagedAgent,
  SetupScope,
} from "./types.js";

const AGENT_LABELS: Record<string, string> = {
  adal: "AdaL",
  amp: "Amp",
  antigravity: "Antigravity",
  augment: "Augment",
  bob: "IBM Bob",
  "claude-code": "Claude Code",
  cline: "Cline",
  codebuddy: "CodeBuddy",
  "command-code": "Command Code",
  continue: "Continue",
  codex: "Codex",
  cortex: "Cortex Code",
  crush: "Crush",
  cursor: "Cursor",
  deepagents: "Deep Agents",
  droid: "Droid",
  firebender: "Firebender",
  "gemini-cli": "Gemini CLI",
  "github-copilot": "GitHub Copilot",
  goose: "Goose",
  "iflow-cli": "iFlow CLI",
  junie: "Junie",
  kilo: "Kilo Code",
  "kimi-cli": "Kimi Code CLI",
  "kiro-cli": "Kiro CLI",
  kode: "Kode",
  mcpjam: "MCPJam",
  "mistral-vibe": "Mistral Vibe",
  mux: "Mux",
  neovate: "Neovate",
  opencode: "OpenCode",
  openclaw: "OpenClaw",
  openhands: "OpenHands",
  pi: "Pi",
  pochi: "Pochi",
  qoder: "Qoder",
  "qwen-code": "Qwen Code",
  replit: "Replit",
  roo: "Roo Code",
  "trae-cn": "Trae CN",
  trae: "Trae",
  universal: "Universal",
  warp: "Warp",
  windsurf: "Windsurf",
  zencoder: "Zencoder",
};

type SupportedAgentConfig = {
  commandPath: (scope: SetupScope, projectRoot: string, home: string) => string;
  globalPromptPath: (home: string) => string;
};

const SUPPORTED_AGENTS: Record<KnownCommandAgentId, SupportedAgentConfig> = {
  "claude-code": {
    commandPath: (scope, projectRoot, home) =>
      scope === "global"
        ? join(home, ".claude", "commands", "emergent-thinking.md")
        : join(projectRoot, ".claude", "commands", "emergent-thinking.md"),
    globalPromptPath: (home) => join(home, ".claude", "CLAUDE.md"),
  },
  codex: {
    commandPath: (scope, projectRoot, home) =>
      scope === "global"
        ? join(home, ".codex", "prompts", "emergent-thinking.md")
        : join(projectRoot, ".codex", "prompts", "emergent-thinking.md"),
    globalPromptPath: (home) => join(home, ".codex", "AGENTS.md"),
  },
};

export function formatAgentLabel(agentId: string) {
  return AGENT_LABELS[agentId] ?? agentId;
}

export function resolveManagedAgents(
  agentIds: readonly string[],
  scope: SetupScope,
  projectRoot: string,
  env: NodeJS.ProcessEnv = process.env,
) {
  const resolvedHome = resolveHomeDirectory(env);
  const managedAgents: ManagedAgent[] = [];

  for (const agentId of agentIds) {
    if (!isKnownCommandAgentId(agentId)) {
      continue;
    }
    const config = SUPPORTED_AGENTS[agentId];
    managedAgents.push({
      commandFilePath: config.commandPath(scope, projectRoot, resolvedHome),
      globalPromptPath: config.globalPromptPath(resolvedHome),
      id: agentId,
      label: formatAgentLabel(agentId),
    });
  }

  return managedAgents;
}

export function isKnownCommandAgentId(agentId: string): agentId is KnownCommandAgentId {
  return agentId === "claude-code" || agentId === "codex";
}
