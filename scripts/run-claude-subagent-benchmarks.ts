#!/usr/bin/env -S deno run -A

import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

type Verdict = "helped" | "hurt" | "neutral";

type TaskMetrics = {
  blockingFindingCount: number;
  judgePhase?: string;
  ok: boolean;
  reopenedFindingCount: number;
  status?: string;
  summaryPath?: string;
  wallClockMs?: number;
};

type TaskComparison = {
  reason: string;
  taskClass: "coordination-heavy" | "parallel-friendly";
  taskId: string;
  singleAgent: TaskMetrics;
  subagents: TaskMetrics;
  verdict: Verdict;
};

const repoRoot = resolve(fileURLToPath(new URL("..", import.meta.url)));

const dinoScript = join(repoRoot, "scripts", "run-artifactsbench-dino-compare.ts");
const xiangqiScript = join(repoRoot, "scripts", "run-xiangqi-emergent-verify.ts");

const dinoSummary = await runJsonScript(["run", "-A", dinoScript]);
const xiangqiSingleSummary = await runJsonScript([
  "run",
  "-A",
  xiangqiScript,
  "--delegation-mode",
  "single-agent",
]);
const xiangqiSubagentSummary = await runJsonScript([
  "run",
  "-A",
  xiangqiScript,
  "--delegation-mode",
  "subagents",
]);

const summary = {
  benchmark: "claude-subagent-benchmarks",
  generatedAt: new Date().toISOString(),
  tasks: [
    buildDinoComparison(dinoSummary),
    buildXiangqiComparison(xiangqiSingleSummary, xiangqiSubagentSummary),
  ],
};

console.log(JSON.stringify(summary, null, 2));

function buildDinoComparison(summary: Record<string, unknown>): TaskComparison {
  const variants = asRecord(summary.variants);
  const single = asRecord(variants?.emergent_single_agent);
  const subagents = asRecord(variants?.emergent_subagents);

  const singleMetrics = {
    blockingFindingCount: readStringArray(asRecord(single?.output)?.qa_findings).length,
    judgePhase: readString(asRecord(single?.report)?.phase),
    ok: readString(single?.status) === "passed",
    reopenedFindingCount: 0,
    status: readString(single?.status),
    summaryPath: readString(summary.summaryPath),
    wallClockMs: readNumber(asRecord(single?.claude)?.elapsedMs),
  } satisfies TaskMetrics;
  const subagentMetrics = {
    blockingFindingCount: readStringArray(asRecord(subagents?.output)?.qa_findings).length,
    judgePhase: readString(asRecord(subagents?.report)?.phase),
    ok: readString(subagents?.status) === "passed",
    reopenedFindingCount: 0,
    status: readString(subagents?.status),
    summaryPath: readString(summary.summaryPath),
    wallClockMs: readNumber(asRecord(subagents?.claude)?.elapsedMs),
  } satisfies TaskMetrics;

  return {
    reason: explainVerdict(singleMetrics, subagentMetrics),
    singleAgent: singleMetrics,
    subagents: subagentMetrics,
    taskClass: "parallel-friendly",
    taskId: "artifactsbench-dino",
    verdict: classify(singleMetrics, subagentMetrics),
  };
}

function buildXiangqiComparison(
  singleSummary: Record<string, unknown>,
  subagentSummary: Record<string, unknown>,
): TaskComparison {
  const singleAttempts = readAttemptMetrics(asRecord(singleSummary.variant)?.attempts);
  const subagentAttempts = readAttemptMetrics(asRecord(subagentSummary.variant)?.attempts);
  const singleFinalState = asRecord(asRecord(singleSummary.variant)?.finalBoardState);
  const subagentFinalState = asRecord(asRecord(subagentSummary.variant)?.finalBoardState);

  const singleMetrics = {
    blockingFindingCount: singleAttempts.blockingFindingCount,
    judgePhase: readString(asRecord(singleFinalState?.snapshot)?.judgePhase),
    ok: readBoolean(singleSummary.ok) ?? false,
    reopenedFindingCount: singleAttempts.reopenedFindingCount,
    summaryPath: readString(singleSummary.summaryPath),
    wallClockMs: readNumber(singleSummary.wallClockMs),
  } satisfies TaskMetrics;
  const subagentMetrics = {
    blockingFindingCount: subagentAttempts.blockingFindingCount,
    judgePhase: readString(asRecord(subagentFinalState?.snapshot)?.judgePhase),
    ok: readBoolean(subagentSummary.ok) ?? false,
    reopenedFindingCount: subagentAttempts.reopenedFindingCount,
    summaryPath: readString(subagentSummary.summaryPath),
    wallClockMs: readNumber(subagentSummary.wallClockMs),
  } satisfies TaskMetrics;

  return {
    reason: explainVerdict(singleMetrics, subagentMetrics),
    singleAgent: singleMetrics,
    subagents: subagentMetrics,
    taskClass: "coordination-heavy",
    taskId: "xiangqi-pwa",
    verdict: classify(singleMetrics, subagentMetrics),
  };
}

function classify(singleAgent: TaskMetrics, subagents: TaskMetrics): Verdict {
  if (subagents.ok && !singleAgent.ok) {
    return "helped";
  }
  if (!subagents.ok && singleAgent.ok) {
    return "hurt";
  }

  if (
    subagents.reopenedFindingCount < singleAgent.reopenedFindingCount &&
    lessOrEqual(subagents.wallClockMs, singleAgent.wallClockMs)
  ) {
    return "helped";
  }
  if (
    subagents.reopenedFindingCount > singleAgent.reopenedFindingCount &&
    greaterOrEqual(subagents.wallClockMs, singleAgent.wallClockMs)
  ) {
    return "hurt";
  }

  if (isClearlyFaster(subagents.wallClockMs, singleAgent.wallClockMs)) {
    return "helped";
  }
  if (isClearlyFaster(singleAgent.wallClockMs, subagents.wallClockMs)) {
    return "hurt";
  }

  return "neutral";
}

function explainVerdict(singleAgent: TaskMetrics, subagents: TaskMetrics) {
  if (subagents.ok && !singleAgent.ok) {
    return "Subagents reached acceptance while the single-agent run did not.";
  }
  if (!subagents.ok && singleAgent.ok) {
    return "Subagents reduced acceptance quality relative to the single-agent run.";
  }
  if (subagents.reopenedFindingCount < singleAgent.reopenedFindingCount) {
    return "Subagents reduced the number of reopened blocking findings.";
  }
  if (subagents.reopenedFindingCount > singleAgent.reopenedFindingCount) {
    return "Subagents increased the number of reopened blocking findings.";
  }
  if (isClearlyFaster(subagents.wallClockMs, singleAgent.wallClockMs)) {
    return "Subagents preserved acceptance while materially reducing wall-clock time.";
  }
  if (isClearlyFaster(singleAgent.wallClockMs, subagents.wallClockMs)) {
    return "Subagents preserved acceptance but added coordination cost without offsetting benefit.";
  }
  return "Subagents did not materially change acceptance or wall-clock time.";
}

function readAttemptMetrics(value: unknown) {
  const attempts = Array.isArray(value) ? value : [];
  let blockingFindingCount = 0;
  let reopenedFindingCount = 0;

  for (let index = 0; index < attempts.length; index += 1) {
    const attempt = asRecord(attempts[index]);
    const blockingSignals = readStringArray(attempt?.blockingSignals);
    blockingFindingCount += blockingSignals.length;
    if (index > 0 && blockingSignals.length > 0) {
      reopenedFindingCount += blockingSignals.length;
    }
  }

  return { blockingFindingCount, reopenedFindingCount };
}

async function runJsonScript(args: string[]) {
  const result = await new Deno.Command("deno", {
    args,
    cwd: repoRoot,
    stderr: "piped",
    stdout: "piped",
  }).output();

  const stdout = new TextDecoder().decode(result.stdout).trim();
  const parsed = safeJsonParse(stdout);
  if (asRecord(parsed) === undefined) {
    throw new Error(`Failed to parse benchmark output from: deno ${args.join(" ")}`);
  }
  return asRecord(parsed)!;
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined;
}

function readBoolean(value: unknown) {
  return typeof value === "boolean" ? value : undefined;
}

function readNumber(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function readString(value: unknown) {
  return typeof value === "string" ? value : undefined;
}

function readStringArray(value: unknown) {
  return Array.isArray(value) && value.every((entry) => typeof entry === "string")
    ? value
    : [];
}

function safeJsonParse(value: string) {
  if (value.length === 0) {
    return undefined;
  }
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return undefined;
  }
}

function greaterOrEqual(left: number | undefined, right: number | undefined) {
  return left !== undefined && right !== undefined && left >= right;
}

function lessOrEqual(left: number | undefined, right: number | undefined) {
  return left !== undefined && right !== undefined && left <= right;
}

function isClearlyFaster(candidate: number | undefined, reference: number | undefined) {
  return candidate !== undefined && reference !== undefined && candidate <= reference * 0.9;
}
