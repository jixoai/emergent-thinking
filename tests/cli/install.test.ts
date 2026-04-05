import { PassThrough } from "node:stream";

import { describe, expect, it } from "vitest";

import {
  buildGlobalPackageInvocation,
  resolveExternalRunner,
  resolveSkillsRunner,
  shouldInheritInteractiveStdio,
} from "../../src/install/external.js";
import { parseSetupArgs } from "../../src/install/options.js";
import { buildSkillsAddInvocation } from "../../src/install/skills.js";

describe("setup command options", () => {
  it("keeps install interactive by default", () => {
    const options = parseSetupArgs("install", []);

    expect(options).toMatchObject({
      agents: undefined,
      copy: false,
      runner: "auto",
      scope: "global",
      skill: "emergent-thinking",
      source: "jixoai/emergent-thinking",
      yes: false,
    });
  });

  it("keeps upgrade silent by default", () => {
    const options = parseSetupArgs("upgrade", []);

    expect(options).toMatchObject({
      agents: undefined,
      copy: false,
      runner: "auto",
      scope: "global",
      skill: "emergent-thinking",
      source: "jixoai/emergent-thinking",
      yes: true,
    });
  });

  it("supports project installs and explicit agent overrides", () => {
    const options = parseSetupArgs("install", [
      "--project",
      "--source",
      "./local-skill",
      "-s",
      "custom-skill",
      "--agents",
      "codex,claude-code",
      "--agents-system-prompt",
      "codex",
      "--copy",
      "-r",
      "bunx",
      "-y",
    ]);

    expect(options).toMatchObject({
      agents: ["codex", "claude-code"],
      copy: true,
      runner: "bunx",
      scope: "project",
      skill: "custom-skill",
      source: "./local-skill",
      systemPromptAgents: ["codex"],
      yes: true,
    });
  });
});

describe("setup command invocations", () => {
  it("detects the external runner from the current package manager", () => {
    expect(
      resolveExternalRunner({ npm_config_user_agent: "bun/1.2.0 npm/? node/v24.0.0" }),
    ).toBe("bunx");
    expect(
      resolveExternalRunner({ npm_config_user_agent: "pnpm/10.22.0 npm/? node/v24.0.0" }),
    ).toBe("pnpx");
    expect(
      resolveExternalRunner({ npm_config_user_agent: "npm/11.6.1 node/v24.0.0" }),
    ).toBe("npx");
    expect(
      resolveSkillsRunner({ npm_config_user_agent: "bun/1.3.10 npm/? node/v24.14.1" }),
    ).toBe("npx");
  });

  it("builds the delegated skills add command", () => {
    const invocation = buildSkillsAddInvocation(
      parseSetupArgs("install", ["-a", "codex", "-a", "claude-code", "-y"]),
      { npm_config_user_agent: "pnpm/10.22.0 npm/? node/v24.0.0" },
    );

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

  it("keeps skills on npx when auto-detecting a bun caller", () => {
    const invocation = buildSkillsAddInvocation(
      parseSetupArgs("install", ["-y"]),
      { npm_config_user_agent: "bun/1.3.10 npm/? node/v24.14.1" },
    );

    expect(invocation.command).toBe("npx");
  });

  it("builds the global package upgrade command", () => {
    expect(buildGlobalPackageInvocation("npm", "emergent-thinking@latest")).toEqual({
      args: ["install", "-g", "--silent", "emergent-thinking@latest"],
      command: "npm",
    });
    expect(buildGlobalPackageInvocation("pnpm", "emergent-thinking@latest")).toEqual({
      args: ["add", "-g", "--silent", "emergent-thinking@latest"],
      command: "pnpm",
    });
    expect(buildGlobalPackageInvocation("bun", "emergent-thinking@latest")).toEqual({
      args: ["add", "-g", "--silent", "emergent-thinking@latest"],
      command: "bun",
    });
  });

  it("inherits stdio only for the real interactive terminal trio", () => {
    expect(
      shouldInheritInteractiveStdio({
        cwd: "/tmp/demo",
        env: process.env,
        stderr: process.stderr,
        stdin: process.stdin,
        stdout: process.stdout,
      }),
    ).toBe(process.stdin.isTTY === true && process.stdout.isTTY === true && process.stderr.isTTY === true);

    const redirectedStdout = new PassThrough();
    expect(
      shouldInheritInteractiveStdio({
        cwd: "/tmp/demo",
        env: process.env,
        stderr: process.stderr,
        stdin: process.stdin,
        stdout: redirectedStdout,
      }),
    ).toBe(false);
  });
});
