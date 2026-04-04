import { describe, expect, it } from "vitest";

import {
  buildInstallInvocation,
  parseInstallArgs,
  resolveInstallRunner,
} from "../../src/cli/install.js";

describe("install command", () => {
  it("uses human-friendly defaults", () => {
    const options = parseInstallArgs([]);

    expect(options).toMatchObject({
      agents: ["codex", "claude-code"],
      copy: false,
      runner: "auto",
      scope: "global",
      skill: "emergent-thinking",
      source: "jixoai/emergent-thinking",
      yes: true,
    });
  });

  it("supports project installs and explicit runner overrides", () => {
    const options = parseInstallArgs([
      "--project",
      "--source",
      "./local-skill",
      "-s",
      "custom-skill",
      "-a",
      "codex",
      "--copy",
      "-r",
      "bunx",
    ]);

    expect(options).toMatchObject({
      agents: ["codex"],
      copy: true,
      runner: "bunx",
      scope: "project",
      skill: "custom-skill",
      source: "./local-skill",
      yes: true,
    });
  });

  it("detects the launcher from the current package manager", () => {
    expect(
      resolveInstallRunner({ npm_config_user_agent: "bun/1.2.0 npm/? node/v24.0.0" }),
    ).toBe("bunx");
    expect(
      resolveInstallRunner({ npm_config_user_agent: "pnpm/10.22.0 npm/? node/v24.0.0" }),
    ).toBe("pnpx");
    expect(
      resolveInstallRunner({ npm_config_user_agent: "npm/11.6.1 node/v24.0.0" }),
    ).toBe("npx");
  });

  it("builds the exact delegated skills add command", () => {
    const invocation = buildInstallInvocation(parseInstallArgs([]), {
      npm_config_user_agent: "pnpm/10.22.0 npm/? node/v24.0.0",
    });

    expect(invocation).toEqual({
      args: [
        "skills",
        "add",
        "jixoai/emergent-thinking",
        "--skill",
        "emergent-thinking",
        "-g",
        "-a",
        "codex",
        "-a",
        "claude-code",
        "-y",
      ],
      command: "pnpx",
    });
  });
});
