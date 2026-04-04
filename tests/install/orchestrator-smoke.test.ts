import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PassThrough, Readable } from "node:stream";

import { afterEach, describe, expect, it, vi } from "vitest";

const externalCalls = vi.hoisted(() => ({
  interactive: [] as Array<{ args: string[]; command: string }>,
  passthrough: [] as Array<{ args: string[]; command: string }>,
  promptMessages: [] as string[],
  promptResult: true,
  quiet: [] as Array<{ args: string[]; command: string }>,
}));

vi.mock("../../src/install/external.js", async () => {
  const actual = await vi.importActual<typeof import("../../src/install/external.js")>(
    "../../src/install/external.js",
  );

  return {
    ...actual,
    runInteractiveInvocation: vi.fn(async (invocation) => {
      externalCalls.interactive.push({
        args: [...invocation.args],
        command: invocation.command,
      });
    }),
    runPassthroughInvocation: vi.fn(async (invocation) => {
      externalCalls.passthrough.push({
        args: [...invocation.args],
        command: invocation.command,
      });
    }),
    runQuietInvocation: vi.fn(async (invocation) => {
      externalCalls.quiet.push({
        args: [...invocation.args],
        command: invocation.command,
      });
    }),
    promptYesNo: vi.fn(async (_io, message: string) => {
      externalCalls.promptMessages.push(message);
      return externalCalls.promptResult;
    }),
  };
});

import { runCli } from "../../src/cli/runner.js";

describe("installer orchestration", () => {
  const cleanupPaths: string[] = [];

  afterEach(async () => {
    externalCalls.interactive.length = 0;
    externalCalls.passthrough.length = 0;
    externalCalls.promptMessages.length = 0;
    externalCalls.promptResult = true;
    externalCalls.quiet.length = 0;

    await Promise.all(
      cleanupPaths.splice(0).map((path) => rm(path, { force: true, recursive: true })),
    );
  });

  function createInteractiveStream() {
    const stream = new PassThrough();
    Object.defineProperty(stream, "isTTY", {
      configurable: true,
      value: true,
    });
    return stream;
  }

  it("performs install with mocked external runners and writes managed files", async () => {
    const tempRoot = await mkdtemp(join(tmpdir(), "emergent-thinking-install-"));
    cleanupPaths.push(tempRoot);

    const homeDir = join(tempRoot, "home");
    const stateHome = join(homeDir, ".state");
    await mkdir(join(homeDir, ".agents"), { recursive: true });

    const stdout = new PassThrough();
    const stderr = new PassThrough();
    const stdoutChunks: Buffer[] = [];
    const stderrChunks: Buffer[] = [];
    stdout.on("data", (chunk) => stdoutChunks.push(Buffer.from(chunk)));
    stderr.on("data", (chunk) => stderrChunks.push(Buffer.from(chunk)));

    const exitCode = await runCli(
      [
        "install",
        "--agents=codex,claude-code",
        "--agents-system-prompt=codex",
        "--runner=npx",
        "-y",
      ],
      {
        cwd: tempRoot,
        env: {
          ...process.env,
          HOME: homeDir,
          NODE_NO_WARNINGS: "1",
          XDG_STATE_HOME: stateHome,
          npm_execpath: "/usr/bin/npm",
          npm_config_user_agent: "npm/11.6.1 node/v24.0.0",
        },
        stdin: Readable.from([]),
        stderr,
        stdout,
      },
    );

    stdout.end();
    stderr.end();

    expect(exitCode).toBe(0);
    expect(Buffer.concat(stderrChunks).toString("utf8")).toBe("");

    expect(externalCalls.interactive).toEqual([]);
    expect(externalCalls.quiet).toEqual([]);
    expect(externalCalls.passthrough).toEqual([
      {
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
        command: "npx",
      },
      {
        args: ["install", "-g", "--silent", "emergent-thinking@latest"],
        command: "npm",
      },
    ]);

    const summary = Buffer.concat(stdoutChunks).toString("utf8");
    expect(summary).toContain("Install summary:");
    expect(summary).toContain("--agents=codex,claude-code");
    expect(summary).toContain("--agents-system-prompt=codex");

    const codexCommand = await readFile(
      join(homeDir, ".codex", "prompts", "emergent-thinking.md"),
      "utf8",
    );
    const claudeCommand = await readFile(
      join(homeDir, ".claude", "commands", "emergent-thinking.md"),
      "utf8",
    );
    const codexAgents = await readFile(join(homeDir, ".codex", "AGENTS.md"), "utf8");
    const state = await readFile(join(stateHome, "emergent-thinking", "install-state.json"), "utf8");

    expect(codexCommand).toContain("managed-command");
    expect(claudeCommand).toContain("managed-command");
    expect(codexAgents).toContain("<emergent-thinking>");
    expect(JSON.parse(state)).toMatchObject({
      agents: ["codex", "claude-code"],
      promptAgents: ["codex"],
      scope: "global",
    });
  });

  it("prompts for managed prompt injection during interactive installs", async () => {
    const tempRoot = await mkdtemp(join(tmpdir(), "emergent-thinking-install-interactive-"));
    cleanupPaths.push(tempRoot);

    const homeDir = join(tempRoot, "home");
    const stateHome = join(homeDir, ".state");
    await mkdir(join(homeDir, ".agents"), { recursive: true });

    const stdin = createInteractiveStream();
    stdin.end();
    const stdout = createInteractiveStream();
    const stderr = createInteractiveStream();
    const stdoutChunks: Buffer[] = [];
    stdout.on("data", (chunk) => stdoutChunks.push(Buffer.from(chunk)));

    const exitCode = await runCli(
      ["install", "--agents=codex,claude-code,gemini-cli", "--runner=npx"],
      {
        cwd: tempRoot,
        env: {
          ...process.env,
          HOME: homeDir,
          NODE_NO_WARNINGS: "1",
          XDG_STATE_HOME: stateHome,
          npm_execpath: "/usr/bin/npm",
          npm_config_user_agent: "npm/11.6.1 node/v24.0.0",
        },
        stdin,
        stderr,
        stdout,
      },
    );

    stdout.end();
    stderr.end();

    expect(exitCode).toBe(0);
    expect(externalCalls.interactive).toEqual([
      {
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
          "-a",
          "gemini-cli",
        ],
        command: "npx",
      },
    ]);
    expect(externalCalls.promptMessages).toEqual([
      "Inject the managed <emergent-thinking> prompt wrapper into: Codex, Claude Code, Gemini CLI?",
    ]);

    const summary = Buffer.concat(stdoutChunks).toString("utf8");
    expect(summary).toContain("Managed prompt injection:");
    expect(summary).toContain("Codex: ~/.codex/AGENTS.md");
    expect(summary).toContain("Claude Code: ~/.claude/CLAUDE.md");
    expect(summary).toContain("Gemini CLI: ~/.gemini/GEMINI.md");
    expect(summary).toContain("--agents-system-prompt=codex,claude-code,gemini-cli");
  });

  it("performs upgrade from stored state and refreshes managed prompt files", async () => {
    const tempRoot = await mkdtemp(join(tmpdir(), "emergent-thinking-upgrade-"));
    cleanupPaths.push(tempRoot);

    const homeDir = join(tempRoot, "home");
    const stateHome = join(homeDir, ".state");
    const stateDir = join(stateHome, "emergent-thinking");
    await mkdir(stateDir, { recursive: true });
    await mkdir(join(homeDir, ".codex"), { recursive: true });

    await writeFile(
      join(stateDir, "install-state.json"),
      JSON.stringify(
        {
          agents: ["codex", "claude-code"],
          commandAgents: ["codex", "claude-code"],
          packageManager: "npm",
          promptAgents: ["codex"],
          scope: "global",
          skill: "emergent-thinking",
          source: "jixoai/emergent-thinking",
          updatedAt: "2026-04-04T00:00:00.000Z",
          version: 1,
        },
        null,
        2,
      ),
      "utf8",
    );
    await writeFile(
      join(homeDir, ".codex", "AGENTS.md"),
      [
        "# Existing Codex Instructions",
        "",
        "<emergent-thinking>outdated prompt block</emergent-thinking>",
        "",
        "Keep this tail section.",
        "",
      ].join("\n"),
      "utf8",
    );

    const stdout = new PassThrough();
    const stderr = new PassThrough();
    const stdoutChunks: Buffer[] = [];
    const stderrChunks: Buffer[] = [];
    stdout.on("data", (chunk) => stdoutChunks.push(Buffer.from(chunk)));
    stderr.on("data", (chunk) => stderrChunks.push(Buffer.from(chunk)));

    const exitCode = await runCli(["upgrade", "--runner=npx"], {
      cwd: tempRoot,
      env: {
        ...process.env,
        HOME: homeDir,
        NODE_NO_WARNINGS: "1",
        XDG_STATE_HOME: stateHome,
        npm_execpath: "/usr/bin/npm",
        npm_config_user_agent: "npm/11.6.1 node/v24.0.0",
      },
      stdin: Readable.from([]),
      stderr,
      stdout,
    });

    stdout.end();
    stderr.end();

    expect(exitCode).toBe(0);
    expect(Buffer.concat(stderrChunks).toString("utf8")).toBe("");

    expect(externalCalls.interactive).toEqual([]);
    expect(externalCalls.passthrough).toEqual([]);
    expect(externalCalls.quiet).toEqual([
      {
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
        command: "npx",
      },
      {
        args: ["install", "-g", "--silent", "emergent-thinking@latest"],
        command: "npm",
      },
    ]);

    const summary = Buffer.concat(stdoutChunks).toString("utf8");
    expect(summary).toContain("Upgrade summary:");
    expect(summary).toContain("--agents=codex,claude-code");
    expect(summary).toContain("--agents-system-prompt=codex");

    const codexCommand = await readFile(
      join(homeDir, ".codex", "prompts", "emergent-thinking.md"),
      "utf8",
    );
    const claudeCommand = await readFile(
      join(homeDir, ".claude", "commands", "emergent-thinking.md"),
      "utf8",
    );
    const codexAgents = await readFile(join(homeDir, ".codex", "AGENTS.md"), "utf8");
    const state = await readFile(join(stateDir, "install-state.json"), "utf8");

    expect(codexCommand).toContain("managed-command");
    expect(claudeCommand).toContain("managed-command");
    expect(codexAgents).toContain("# Existing Codex Instructions");
    expect(codexAgents).toContain("Keep this tail section.");
    expect(codexAgents).toContain("default to the installed emergent-thinking skill");
    expect(codexAgents).not.toContain("outdated prompt block");
    expect(JSON.parse(state)).toMatchObject({
      agents: ["codex", "claude-code"],
      promptAgents: ["codex"],
      scope: "global",
    });
  });
});
