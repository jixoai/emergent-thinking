import { execFileSync, spawn } from "node:child_process";
import { mkdtemp, mkdir, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { PassThrough, Readable } from "node:stream";

import { runCli } from "../src/cli/runner.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
export const packageRoot = resolve(__dirname, "..");
const cliEntrypoint = join(packageRoot, "src", "cli.ts");

export async function createGitWorkspace(branch = "feature/test-session") {
  const tempRoot = await mkdtemp(join(tmpdir(), "emergent-thinking-git-"));
  const nested = join(tempRoot, "packages", "demo");
  await mkdir(nested, { recursive: true });
  execFileSync("git", ["init"], { cwd: tempRoot, stdio: "ignore" });
  execFileSync("git", ["config", "user.email", "test@example.com"], {
    cwd: tempRoot,
    stdio: "ignore",
  });
  execFileSync("git", ["config", "user.name", "Test User"], {
    cwd: tempRoot,
    stdio: "ignore",
  });
  execFileSync("git", ["checkout", "-b", branch], {
    cwd: tempRoot,
    stdio: "ignore",
  });
  const root = await realpath(tempRoot);
  return {
    cleanup: () => rm(tempRoot, { force: true, recursive: true }),
    cwd: join(root, "packages", "demo"),
    root,
  };
}

export async function createPlainWorkspace() {
  const tempRoot = await mkdtemp(join(tmpdir(), "emergent-thinking-plain-"));
  const nested = join(tempRoot, "plain");
  await mkdir(nested, { recursive: true });
  const root = await realpath(tempRoot);
  return {
    cleanup: () => rm(tempRoot, { force: true, recursive: true }),
    cwd: join(root, "plain"),
    root,
  };
}

export async function invokeCli(args: string[], options: { cwd: string; stdin?: string }) {
  const stdout = new PassThrough();
  const stderr = new PassThrough();
  const stdoutChunks: Buffer[] = [];
  const stderrChunks: Buffer[] = [];
  stdout.on("data", (chunk) => stdoutChunks.push(Buffer.from(chunk)));
  stderr.on("data", (chunk) => stderrChunks.push(Buffer.from(chunk)));

  const exitCode = await runCli(args, {
    cwd: options.cwd,
    env: { ...process.env, NODE_NO_WARNINGS: "1" },
    stderr,
    stdin:
      options.stdin === undefined
        ? Readable.from([])
        : Readable.from([options.stdin]),
    stdout,
  });

  stdout.end();
  stderr.end();

  const stdoutText = Buffer.concat(stdoutChunks).toString("utf8");
  const stderrText = Buffer.concat(stderrChunks).toString("utf8");

  return {
    exitCode,
    stderrJson: parseJson(stderrText),
    stderrText,
    stdoutJson: parseJson(stdoutText),
    stdoutText,
  };
}

export async function spawnCli(args: string[], options: { cwd: string; stdin?: string }) {
  return await new Promise<{
    code: number | null;
    stderr: string;
    stdout: string;
  }>((resolvePromise, reject) => {
    const child = spawn(
      process.execPath,
      ["--import", "tsx", cliEntrypoint, ...args, "--cwd", options.cwd],
      {
        cwd: packageRoot,
        env: { ...process.env, NODE_NO_WARNINGS: "1" },
        stdio: ["pipe", "pipe", "pipe"],
      },
    );

    const stdoutChunks: Buffer[] = [];
    const stderrChunks: Buffer[] = [];
    child.stdout.on("data", (chunk) => stdoutChunks.push(Buffer.from(chunk)));
    child.stderr.on("data", (chunk) => stderrChunks.push(Buffer.from(chunk)));
    child.on("error", reject);
    child.on("close", (code) => {
      resolvePromise({
        code,
        stderr: Buffer.concat(stderrChunks).toString("utf8"),
        stdout: Buffer.concat(stdoutChunks).toString("utf8"),
      });
    });

    if (options.stdin !== undefined) {
      child.stdin.write(options.stdin);
    }
    child.stdin.end();
  });
}

function parseJson(value: string) {
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return undefined;
  }

  try {
    return JSON.parse(trimmed) as unknown;
  } catch {
    return undefined;
  }
}

export function requireCliData(envelope: unknown) {
  if (!isJsonObject(envelope)) {
    throw new Error("Expected CLI response to be an object-shaped payload");
  }
  if (envelope.ok !== true) {
    throw new Error("Expected CLI success envelope");
  }
  const data = envelope.data;
  if (!isJsonObject(data)) {
    throw new Error("Expected CLI data payload to be an object");
  }
  return data;
}

export function requireJsonObject(value: unknown) {
  if (!isJsonObject(value)) {
    throw new Error("Expected value to be a JSON object");
  }
  return value;
}

export function requireJsonArray(value: unknown) {
  if (!Array.isArray(value)) {
    throw new Error("Expected value to be a JSON array");
  }
  return value;
}

export function requireString(value: unknown) {
  if (typeof value !== "string") {
    throw new Error("Expected value to be a string");
  }
  return value;
}

export function requireNumber(value: unknown) {
  if (typeof value !== "number") {
    throw new Error("Expected value to be a number");
  }
  return value;
}

function isJsonObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
