#!/usr/bin/env -S deno run -A

import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

type CliSuccess = {
  ok: true;
  data: Record<string, unknown>;
};

type CliFailure = {
  ok: false;
  error: Record<string, unknown>;
};

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, "..");
const cliPath = join(repoRoot, "src", "cli.ts");
const keep = Deno.args.includes("--keep");
const sessionKey = `self/smoke-${Date.now().toString(36)}`;

async function runCli(args: string[] | Record<string, unknown>) {
  const cliArgs = Array.isArray(args) ? args : [JSON.stringify(args)];
  const command = new Deno.Command("deno", {
    args: ["run", "-A", cliPath, ...cliArgs],
    cwd: repoRoot,
    stdout: "piped",
    stderr: "piped",
  });

  const output = await command.output();
  const stdout = new TextDecoder().decode(output.stdout).trim();
  const stderr = new TextDecoder().decode(output.stderr).trim();
  const envelope = parseJson(stdout) ?? parseJson(stderr);

  if (!output.success) {
    throw new Error(
      `CLI failed: ${JSON.stringify({ args: cliArgs, code: output.code, stderr, stdout })}`,
    );
  }

  if (!isRecord(envelope) || envelope.ok !== true || !isRecord(envelope.data)) {
    throw new Error(`Unexpected CLI output: ${stdout || stderr}`);
  }

  return envelope.data;
}

async function main() {
  try {
    const phases: string[] = [];

    await runCli(["board", "create", "-s", sessionKey]);
    phases.push(await readPhase());

    await runCli([
      "atom",
      "upsert",
      "-s",
      sessionKey,
      "-a",
      "problem/self-test",
      "-k",
      "problem",
      ":The v3 board must prove it can reason about itself without hidden state.",
    ]);
    await runCli([
      "atom",
      "upsert",
      "-s",
      sessionKey,
      "-a",
      "goal/self-test",
      "-k",
      "goal",
      ":Keep the repo clean, test-covered, and self-verifying.",
    ]);
    phases.push(await readPhase());

    await runCli([
      "atom",
      "upsert",
      "-s",
      sessionKey,
      "-a",
      "path/self-smoke",
      "-k",
      "path",
      ":Use a repeatable smoke script plus automated tests to validate the CLI.",
    ]);
    await runCli([
      "atom",
      "upsert",
      "-s",
      sessionKey,
      "-a",
      "tool/vitest",
      "-k",
      "tool",
      ":Vitest covers the automated contract layer.",
    ]);
    await runCli([
      "cell",
      "upsert",
      "-s",
      sessionKey,
      "-f",
      "problem/self-test",
      "-e",
      "targets",
      "-t",
      "goal/self-test",
    ]);
    await runCli([
      "cell",
      "upsert",
      "-s",
      sessionKey,
      "-f",
      "path/self-smoke",
      "-e",
      "supports",
      "-t",
      "goal/self-test",
    ]);
    await runCli([
      "cell",
      "upsert",
      "-s",
      sessionKey,
      "-f",
      "path/self-smoke",
      "-e",
      "uses",
      "-t",
      "tool/vitest",
    ]);
    await runCli([
      "line",
      "select",
      "-s",
      sessionKey,
      "-a",
      "path/self-smoke",
    ]);
    phases.push(await readPhase());

    const search = await runCli({
      cmd: "search.show",
      d: 4,
      s: sessionKey,
    });
    const report = asRecord(search.report);
    if (readString(report?.phase) !== "ready") {
      throw new Error(`Expected ready phase before proof, got ${JSON.stringify(report)}`);
    }

    await runCli([
      "proof",
      "record",
      "-s",
      sessionKey,
      "-t",
      "path/self-smoke",
      "-v",
      "pass",
      ":Smoke script and automated tests both pass.",
    ]);
    await runCli([
      "proof",
      "record",
      "-s",
      sessionKey,
      "-t",
      "goal/self-test",
      "-v",
      "pass",
      ":The self-test goal is satisfied by the smoke script and automated tests.",
    ]);

    const finalJudge = await runCli(["board", "judge", "-s", sessionKey]);
    const finalReport = asRecord(finalJudge.report);
    const finalPhase = readString(finalReport?.phase);
    if (finalPhase !== "converged") {
      throw new Error(`Expected converged final phase, got ${JSON.stringify(finalJudge)}`);
    }
    phases.push(finalPhase);

    const compact = await runCli(["compact", "-s", sessionKey, "--json"]);
    const artifactPath = readString(compact.artifactPath);
    if (artifactPath !== "$ARTIFACTS/latest-state.md") {
      throw new Error(`Unexpected compact artifactPath: ${JSON.stringify(compact)}`);
    }

    const dict = await runCli(["dict", "get-all", "-s", sessionKey]);

    console.log(
      JSON.stringify(
        {
          ok: true,
          phases,
          compactPath: artifactPath,
          dict: dict.dict,
          repoRoot,
          sessionKey,
        },
        null,
        2,
      ),
    );
  } finally {
    if (!keep) {
      const boardDir = join(repoRoot, ".git", ".emergent-thinking", "boards", ...sessionKey.split("/"));
      await Deno.remove(boardDir, { recursive: true }).catch(() => undefined);
    }
  }
}

function parseJson(value: string) {
  if (value.length === 0) {
    return undefined;
  }
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return undefined;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asRecord(value: unknown) {
  return isRecord(value) ? value : undefined;
}

function readString(value: unknown) {
  return typeof value === "string" ? value : undefined;
}

async function readPhase() {
  const result = await runCli(["board", "judge", "-s", sessionKey]);
  return readString(asRecord(result.report)?.phase) ?? "unknown";
}

await main();
