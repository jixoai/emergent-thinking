import { spawn } from "node:child_process";
import type { Readable, Writable } from "node:stream";

import { z } from "zod";

import { CliError } from "../errors/index.js";
import { writeText } from "../runtime/output.js";

const DEFAULT_SOURCE = "jixoai/emergent-thinking";
const DEFAULT_SKILL = "emergent-thinking";
const DEFAULT_AGENTS = ["codex", "claude-code"] as const;

const InstallRunnerSchema = z.enum(["auto", "bunx", "npx", "pnpx"]);
const InstallScopeSchema = z.enum(["global", "project"]);

const InstallOptionsSchema = z.object({
  agents: z.array(z.string().trim().min(1)).min(1).default([...DEFAULT_AGENTS]),
  copy: z.boolean().default(false),
  help: z.boolean().default(false),
  runner: InstallRunnerSchema.default("auto"),
  scope: InstallScopeSchema.default("global"),
  skill: z.string().trim().min(1).default(DEFAULT_SKILL),
  source: z.string().trim().min(1).default(DEFAULT_SOURCE),
  yes: z.boolean().default(true),
});

export type InstallOptions = z.infer<typeof InstallOptionsSchema>;
type InstallRunner = z.infer<typeof InstallRunnerSchema>;
type ExternalInstallRunner = Exclude<InstallRunner, "auto">;

export const INSTALL_HELP_TEXT = `Usage:
  emergent-thinking install
  emergent-thinking install -a codex -a claude-code
  emergent-thinking install --project
  emergent-thinking install --runner bunx

Defaults:
  source: ${DEFAULT_SOURCE}
  skill: ${DEFAULT_SKILL}
  scope: global
  agents: ${DEFAULT_AGENTS.join(", ")}

Options:
  --source <repo>       Override the source passed to skills add
  -s, --skill <name>    Select a specific skill inside the source repo
  -a, --agent <name>    Repeat to target specific agents
  -r, --runner <name>   auto | npx | bunx | pnpx
  -g, --global          Install globally (default)
  --project             Install into the current project
  --copy                Pass through --copy to skills add
  -y, --yes             Skip prompts (default)
  -h, --help            Show install help`;

type InstallIo = {
  cwd: string;
  env: NodeJS.ProcessEnv;
  stderr: Writable;
  stdin: Readable;
  stdout: Writable;
};

type RawInstallArgs = {
  options: Record<string, boolean | string | string[]>;
  positionals: string[];
};

export function parseInstallArgs(argv: string[]): InstallOptions {
  const raw = parseRawInstallArgs(argv);
  const normalized = normalizeInstallOptions(raw.options);
  const agents = readStringList(normalized, "agent");
  const scope = readBoolean(normalized, "project") ? "project" : "global";

  return InstallOptionsSchema.parse({
    agents: agents.length === 0 ? undefined : agents,
    copy: readBoolean(normalized, "copy"),
    help: readBoolean(normalized, "help"),
    runner: readString(normalized, "runner"),
    scope,
    skill: readString(normalized, "skill"),
    source: readString(normalized, "source") ?? raw.positionals[0],
    yes: readBoolean(normalized, "yes") || !hasOption(normalized, "yes"),
  });
}

export function resolveInstallRunner(env: NodeJS.ProcessEnv): ExternalInstallRunner {
  const userAgent = env.npm_config_user_agent?.toLowerCase() ?? "";
  const execPath = env.npm_execpath?.toLowerCase() ?? "";

  if (userAgent.includes("bun/") || execPath.includes("bun")) {
    return "bunx";
  }
  if (userAgent.includes("pnpm/") || execPath.includes("pnpm")) {
    return "pnpx";
  }
  return "npx";
}

export function buildInstallInvocation(options: InstallOptions, env: NodeJS.ProcessEnv) {
  const command =
    options.runner === "auto" ? resolveInstallRunner(env) : options.runner;
  const args = ["skills", "add", options.source, "--skill", options.skill];

  if (options.scope === "global") {
    args.push("-g");
  }
  for (const agent of options.agents) {
    args.push("-a", agent);
  }
  if (options.copy) {
    args.push("--copy");
  }
  if (options.yes) {
    args.push("-y");
  }

  return { args, command };
}

export async function runInstallCommand(argv: string[], io: InstallIo) {
  const options = parseInstallArgs(argv);
  if (options.help) {
    await writeText(io.stdout, INSTALL_HELP_TEXT);
    return 0;
  }

  const invocation = buildInstallInvocation(options, io.env);

  return await new Promise<number>((resolve, reject) => {
    const child = spawn(invocation.command, invocation.args, {
      cwd: io.cwd,
      env: io.env,
      stdio: ["pipe", "pipe", "pipe"],
    });

    child.on("error", (error) => {
      reject(
        new CliError(
          "INSTALL_FAILED",
          `Failed to start ${invocation.command}: ${error.message}`,
        ),
      );
    });
    child.on("close", (code, signal) => {
      if (signal !== null) {
        reject(
          new CliError("INSTALL_FAILED", `Install exited with signal ${signal}`),
        );
        return;
      }
      resolve(code ?? 1);
    });

    io.stdin.pipe(child.stdin);
    child.stdout.pipe(io.stdout);
    child.stderr.pipe(io.stderr);
  });
}

function parseRawInstallArgs(argv: string[]): RawInstallArgs {
  const options: Record<string, boolean | string | string[]> = {};
  const positionals: string[] = [];

  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (token === undefined) {
      break;
    }
    if (!token.startsWith("-") || token === "-") {
      positionals.push(token);
      continue;
    }

    const trimmed = token.startsWith("--") ? token.slice(2) : token.slice(1);
    const separator = trimmed.indexOf("=");
    if (separator >= 0) {
      assignOption(options, trimmed.slice(0, separator), trimmed.slice(separator + 1));
      continue;
    }

    const next = argv[index + 1];
    if (next !== undefined && !next.startsWith("-")) {
      assignOption(options, trimmed, next);
      index += 1;
      continue;
    }
    assignOption(options, trimmed, true);
  }

  return { options, positionals };
}

function normalizeInstallOptions(options: Record<string, boolean | string | string[]>) {
  const aliases: Record<string, string> = {
    a: "agent",
    g: "global",
    h: "help",
    r: "runner",
    s: "skill",
    y: "yes",
  };
  const normalized: Record<string, boolean | string | string[]> = {};
  for (const [key, value] of Object.entries(options)) {
    const target = aliases[key] ?? key;
    assignOption(normalized, target, value);
  }
  return normalized;
}

function assignOption(
  options: Record<string, boolean | string | string[]>,
  key: string,
  value: boolean | string | string[],
) {
  const current = options[key];
  if (current === undefined) {
    options[key] = value;
    return;
  }
  if (Array.isArray(current)) {
    current.push(...(Array.isArray(value) ? value : [String(value)]));
    return;
  }
  options[key] = [String(current), ...(Array.isArray(value) ? value : [String(value)])];
}

function hasOption(options: Record<string, boolean | string | string[]>, key: string) {
  return options[key] !== undefined;
}

function readBoolean(options: Record<string, boolean | string | string[]>, key: string) {
  const value = options[key];
  if (value === undefined) {
    return false;
  }
  if (Array.isArray(value)) {
    return value.some((entry) => entry !== "false");
  }
  if (typeof value === "boolean") {
    return value;
  }
  return value !== "false";
}

function readString(options: Record<string, boolean | string | string[]>, key: string) {
  const value = options[key];
  if (value === undefined) {
    return undefined;
  }
  if (Array.isArray(value)) {
    return value.at(-1);
  }
  if (typeof value === "boolean") {
    return undefined;
  }
  return value;
}

function readStringList(options: Record<string, boolean | string | string[]>, key: string) {
  const value = options[key];
  if (value === undefined) {
    return [];
  }
  const raw = Array.isArray(value) ? value : [value];
  return raw
    .flatMap((entry) => String(entry).split(","))
    .map((entry) => entry.trim())
    .filter(Boolean);
}
