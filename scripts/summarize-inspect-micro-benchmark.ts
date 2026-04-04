import { join } from "node:path";

import {
  buildInspectEvalRun,
  parseInspectEvalHeader,
  parseInspectEvalSummaries,
  pickLatestInspectEvalRuns,
  summarizeInspectEvalRuns,
} from "../src/benchmark/inspect-eval-summary.ts";

type ScriptOptions = {
  files: string[];
  logDir: string;
};

const options = parseArgs(Deno.args[0] === "--" ? Deno.args.slice(1) : Deno.args);
const files = options.files.length === 0 ? await findLatestProtocolMicroFiles(options.logDir) : options.files;

if (files.length === 0) {
  throw new Error(`No inspect eval logs were found in ${options.logDir}.`);
}

const runs = [];
for (const filePath of files) {
  const run = await loadInspectEvalRun(filePath, true);
  if (run !== undefined) {
    runs.push(run);
  }
}

console.log(JSON.stringify({
  models: summarizeInspectEvalRuns(runs),
  selectedFiles: files,
}, null, 2));

function parseArgs(args: string[]): ScriptOptions {
  const files: string[] = [];
  let logDir = "evals/inspect_ai/logs";

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index]!;
    if (arg === "--log-dir") {
      const value = args[index + 1];
      if (value === undefined) {
        throw new Error("--log-dir requires a value.");
      }
      logDir = value;
      index += 1;
      continue;
    }
    files.push(arg);
  }

  return { files, logDir };
}

async function findLatestProtocolMicroFiles(logDir: string) {
  const files: string[] = [];

  for await (const entry of Deno.readDir(logDir)) {
    if (!entry.isFile || !entry.name.endsWith(".eval") || !entry.name.includes("protocol-micro-")) {
      continue;
    }
    files.push(join(logDir, entry.name));
  }

  const runs = [];
  for (const filePath of files) {
    const run = await loadInspectEvalRun(filePath, false);
    if (run !== undefined) {
      runs.push(run);
    }
  }

  const maxSampleCount = runs.reduce((max, run) => Math.max(max, run.sampleCount), 0);
  return pickLatestInspectEvalRuns(runs.filter((run) => run.sampleCount === maxSampleCount)).map((run) => run.filePath);
}

async function loadInspectEvalRun(filePath: string, strict: boolean) {
  try {
    const header = parseInspectEvalHeader(await readZipEntry(filePath, "header.json"));
    if (!header.eval.task.startsWith("protocol_micro_")) {
      return undefined;
    }
    const summaries = parseInspectEvalSummaries(await readZipEntry(filePath, "summaries.json"));
    return buildInspectEvalRun({ filePath, header, summaries });
  } catch (error) {
    if (strict) {
      throw error;
    }
    return undefined;
  }
}

async function readZipEntry(filePath: string, entryPath: string) {
  const result = await new Deno.Command("unzip", {
    args: ["-p", filePath, entryPath],
    stderr: "piped",
    stdout: "piped",
  }).output();

  if (!result.success) {
    throw new Error(`Failed to read ${entryPath} from ${filePath}: ${new TextDecoder().decode(result.stderr).trim()}`);
  }

  return new TextDecoder().decode(result.stdout);
}
