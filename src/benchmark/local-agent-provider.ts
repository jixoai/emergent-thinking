import { readFileSync } from "node:fs";
import { join } from "node:path";
import process from "node:process";

export type LocalAgentSource = "claude" | "codex";

export type ResolvedInspectProvider = {
  baseUrl?: string;
  env: Record<string, string>;
  injectModelBaseUrl?: boolean;
  model: string;
  profile?: string;
  providerName?: string;
  source: LocalAgentSource;
};

type ParsedToml = {
  root: Record<string, string>;
  sections: Record<string, Record<string, string>>;
};

export function resolveInspectProvider(options: {
  claudeProfile?: string;
  codexConfigPath?: string;
  homeDir?: string;
  source: LocalAgentSource;
}) {
  if (options.source === "codex") {
    return resolveCodexProvider(options);
  }
  return resolveClaudeProvider(options);
}

export function resolveCodexProvider(options: {
  codexConfigPath?: string;
  homeDir?: string;
} = {}): ResolvedInspectProvider {
  const homeDir = options.homeDir ?? getHomeDir();
  const configPath = options.codexConfigPath ?? join(homeDir, ".codex", "config.toml");
  return parseCodexProviderConfig(readFileSync(configPath, "utf8"));
}

export function parseCodexProviderConfig(text: string): ResolvedInspectProvider {
  const parsed = parseSimpleToml(text);
  const providerName = parsed.root.model_provider;
  const model = parsed.root.model;
  if (providerName === undefined || model === undefined) {
    throw new Error("Codex config is missing model_provider or model.");
  }

  const provider = parsed.sections[`model_providers.${providerName}`];
  if (provider === undefined) {
    throw new Error(`Codex provider "${providerName}" was not found in config.`);
  }

  const bearerToken = provider.experimental_bearer_token;
  const baseUrl = provider.base_url;
  if (bearerToken === undefined || baseUrl === undefined) {
    throw new Error(`Codex provider "${providerName}" is missing base_url or experimental_bearer_token.`);
  }

  return {
    baseUrl,
    env: {
      CODEXPROXY_API_KEY: bearerToken,
      CODEXPROXY_BASE_URL: baseUrl,
    },
    injectModelBaseUrl: false,
    model: `openai-api/codexproxy/${model}`,
    providerName,
    source: "codex",
  };
}

export function resolveClaudeProvider(options: {
  claudeProfile?: string;
  homeDir?: string;
  settingsPath?: string;
} = {}): ResolvedInspectProvider {
  const homeDir = options.homeDir ?? getHomeDir();
  const settingsPath = options.settingsPath ?? join(homeDir, ".claude", "settings.json");
  const settings = JSON.parse(readFileSync(settingsPath, "utf8")) as Record<string, unknown>;
  return parseClaudeProviderSettings(settings, options.claudeProfile ?? "env");
}

export function parseClaudeProviderSettings(
  settings: Record<string, unknown>,
  profile = "env",
): ResolvedInspectProvider {
  const envBlock = settings[profile];
  if (!isRecord(envBlock)) {
    throw new Error(`Claude profile "${profile}" was not found in settings.json.`);
  }

  const authToken = readString(envBlock, "ANTHROPIC_AUTH_TOKEN");
  const baseUrl = readString(envBlock, "ANTHROPIC_BASE_URL");
  const model = readString(envBlock, "ANTHROPIC_MODEL");
  if (authToken === undefined || baseUrl === undefined || model === undefined) {
    throw new Error(`Claude profile "${profile}" is missing ANTHROPIC_AUTH_TOKEN, ANTHROPIC_BASE_URL, or ANTHROPIC_MODEL.`);
  }

  return {
    baseUrl,
    env: {
      ANTHROPIC_API_KEY: authToken,
      ANTHROPIC_AUTH_TOKEN: authToken,
      ANTHROPIC_BASE_URL: baseUrl,
    },
    injectModelBaseUrl: false,
    model: `anthropic/${model}`,
    profile,
    source: "claude",
  };
}

export function parseSimpleToml(text: string): ParsedToml {
  const root: Record<string, string> = {};
  const sections: Record<string, Record<string, string>> = {};
  let currentSection = "";

  for (const rawLine of text.split(/\r?\n/u)) {
    const line = stripInlineComment(rawLine).trim();
    if (line.length === 0) {
      continue;
    }

    const sectionMatch = line.match(/^\[(.+)\]$/u);
    if (sectionMatch !== null) {
      currentSection = sectionMatch[1]!.trim();
      sections[currentSection] ??= {};
      continue;
    }

    const separatorIndex = line.indexOf("=");
    if (separatorIndex === -1) {
      continue;
    }

    const key = line.slice(0, separatorIndex).trim().replace(/^"|"$/gu, "");
    const rawValue = line.slice(separatorIndex + 1).trim();
    const value = parseTomlValue(rawValue);

    if (currentSection.length === 0) {
      root[key] = value;
    } else {
      sections[currentSection] ??= {};
      sections[currentSection]![key] = value;
    }
  }

  return { root, sections };
}

function parseTomlValue(rawValue: string) {
  if (rawValue.startsWith("\"")) {
    return JSON.parse(rawValue) as string;
  }
  return rawValue;
}

function stripInlineComment(line: string) {
  let quoted = false;
  let escaped = false;
  let result = "";

  for (const char of line) {
    if (escaped) {
      result += char;
      escaped = false;
      continue;
    }
    if (char === "\\") {
      result += char;
      escaped = true;
      continue;
    }
    if (char === "\"") {
      result += char;
      quoted = !quoted;
      continue;
    }
    if (char === "#" && !quoted) {
      break;
    }
    result += char;
  }

  return result;
}

function getHomeDir() {
  const homeDir = process.env.HOME ?? process.env.USERPROFILE;
  if (homeDir === undefined || homeDir.length === 0) {
    throw new Error("Unable to resolve home directory.");
  }
  return homeDir;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function readString(record: Record<string, unknown>, key: string) {
  const value = record[key];
  return typeof value === "string" && value.length > 0 ? value : undefined;
}
