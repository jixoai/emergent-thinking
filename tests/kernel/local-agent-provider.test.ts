import { describe, expect, it } from "vitest";

import {
  parseClaudeProviderSettings,
  parseCodexProviderConfig,
  parseSimpleToml,
} from "../../src/benchmark/local-agent-provider.js";

describe("local agent provider", () => {
  it("parses simple TOML sections and strips inline comments", () => {
    const parsed = parseSimpleToml(`
model = "gpt-5.4"
model_provider = "proxy"

[model_providers.proxy]
base_url = "http://localhost:20002/openai/v1"
experimental_bearer_token = "88_token" # comment
`);

    expect(parsed.root.model).toBe("gpt-5.4");
    expect(parsed.root.model_provider).toBe("proxy");
    expect(parsed.sections["model_providers.proxy"]?.base_url).toBe("http://localhost:20002/openai/v1");
    expect(parsed.sections["model_providers.proxy"]?.experimental_bearer_token).toBe("88_token");
  });

  it("parses the active Codex provider from text", () => {
    const provider = parseCodexProviderConfig(`
model = "gpt-5.4"
model_provider = "proxy"

[model_providers.proxy]
base_url = "http://localhost:20002/openai/v1"
experimental_bearer_token = "88_token"
`);

    expect(provider).toEqual({
      baseUrl: "http://localhost:20002/openai/v1",
      env: {
        CODEXPROXY_API_KEY: "88_token",
        CODEXPROXY_BASE_URL: "http://localhost:20002/openai/v1",
      },
      injectModelBaseUrl: false,
      model: "openai-api/codexproxy/gpt-5.4",
      providerName: "proxy",
      source: "codex",
    });
  });

  it("parses a Claude profile from settings data", () => {
    const provider = parseClaudeProviderSettings({
      env: {
        ANTHROPIC_AUTH_TOKEN: "sk-test",
        ANTHROPIC_BASE_URL: "http://localhost:20002/anthropic",
        ANTHROPIC_MODEL: "claude-opus-4-6",
      },
    });

    expect(provider).toEqual({
      baseUrl: "http://localhost:20002/anthropic",
      env: {
        ANTHROPIC_API_KEY: "sk-test",
        ANTHROPIC_AUTH_TOKEN: "sk-test",
        ANTHROPIC_BASE_URL: "http://localhost:20002/anthropic",
      },
      injectModelBaseUrl: false,
      model: "anthropic/claude-opus-4-6",
      profile: "env",
      source: "claude",
    });
  });
});
