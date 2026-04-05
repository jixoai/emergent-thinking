#!/usr/bin/env -S deno run -A

import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  canCloseBoard,
  type EmergentBoardSnapshot,
} from "../src/benchmark/emergent-loop.ts";
import {
  assertEmergentSkillFileExists,
  getEmergentSkillReferencePath,
  readOptionValue,
  resolveEmergentSkillFilePath,
} from "../src/benchmark/skill-files.ts";
import {
  buildDelegationPromptContext,
  type DelegationMode,
  fileExists,
  getCliData,
  getStructuredOutput,
  isRecord,
  readNumber,
  readString,
  readStringArray,
  replaceTemplate,
  runClaude,
  runCliJson,
  startAgentBrowserDaemon,
  startStaticServer,
  toAgentBrowserSession,
} from "./lib/claude-benchmark.ts";

type VerificationIssue = {
  code: string;
  message: string;
  severity: "critical" | "warning";
};

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, "..");
const benchmarkRoot = join(repoRoot, "benchmarks", "artifactsbench-dino");
const cliPath = join(repoRoot, "src", "cli.ts");
const subagentReferenceFilePath = getEmergentSkillReferencePath(
  "how-to-use-subagents.md",
  repoRoot,
);
const taskSourcePath = join(benchmarkRoot, "task.md");
const baselineTemplatePath = join(benchmarkRoot, "baseline-template.md");
const emergentTemplatePath = join(benchmarkRoot, "emergent-template.md");

const CLAUDE_TIMEOUT_MS = 20 * 60 * 1000;

const baselineSchema = {
  additionalProperties: false,
  properties: {
    draft_acceptance_summary: { items: { type: "string" }, type: "array" },
    draft_artifact_path: { type: "string" },
    iteration_notes: { items: { type: "string" }, type: "array" },
    qa_acceptance_summary: { items: { type: "string" }, type: "array" },
    qa_artifact_path: { type: "string" },
    qa_findings: { items: { type: "string" }, type: "array" },
    summary: { type: "string" },
  },
  required: [
    "draft_artifact_path",
    "qa_artifact_path",
    "draft_acceptance_summary",
    "qa_acceptance_summary",
    "qa_findings",
    "iteration_notes",
    "summary",
  ],
  type: "object",
} as const;

const emergentSchema = {
  additionalProperties: false,
  properties: {
    board_feedback_applied: { items: { type: "string" }, type: "array" },
    board_session: { type: "string" },
    compact_path: { type: "string" },
    draft_acceptance_summary: { items: { type: "string" }, type: "array" },
    draft_artifact_path: { type: "string" },
    judge_phase: { type: "string" },
    notes: { items: { type: "string" }, type: "array" },
    qa_acceptance_summary: { items: { type: "string" }, type: "array" },
    qa_artifact_path: { type: "string" },
    qa_findings: { items: { type: "string" }, type: "array" },
    summary: { type: "string" },
  },
  required: [
    "draft_artifact_path",
    "qa_artifact_path",
    "board_session",
    "compact_path",
    "judge_phase",
    "draft_acceptance_summary",
    "qa_acceptance_summary",
    "board_feedback_applied",
    "qa_findings",
    "notes",
    "summary",
  ],
  type: "object",
} as const;

function pushIssue(
  issues: VerificationIssue[],
  code: string,
  message: string,
  severity: VerificationIssue["severity"],
) {
  issues.push({ code, message, severity });
}

function buildStatus(issues: VerificationIssue[]) {
  return issues.some((issue) => issue.severity === "critical")
    ? "failed"
    : "passed";
}

async function verifyArtifacts(
  workspace: string,
  paths: { draft: string; qa: string },
) {
  return {
    draftExists: await fileExists(join(workspace, paths.draft)),
    qaExists: await fileExists(join(workspace, paths.qa)),
  };
}

async function runBaselineVariant(input: {
  commonArgs: string[];
  draftFile: string;
  qaFile: string;
  serverBaseUrl: string;
  taskFile: string;
  tempRoot: string;
}) {
  const workspace = join(input.tempRoot, "baseline");
  await Deno.mkdir(workspace, { recursive: true });
  await new Deno.Command("git", { args: ["init"], cwd: workspace }).output();
  await Deno.copyFile(input.taskFile, join(workspace, "TASK.md"));

  const template = await Deno.readTextFile(baselineTemplatePath);
  const prompt = replaceTemplate(template, {
    DRAFT_FILE: input.draftFile,
    DRAFT_URL: `${input.serverBaseUrl}/baseline/${input.draftFile}`,
    QA_FILE: input.qaFile,
    QA_URL: `${input.serverBaseUrl}/baseline/${input.qaFile}`,
    TASK_FILE: join(workspace, "TASK.md"),
  });

  const agentBrowser = await startAgentBrowserDaemon(
    toAgentBrowserSession("baseline/artifactsbench-dino"),
    input.serverBaseUrl,
  );

  try {
    const claude = await runClaude({
      args: [
        ...input.commonArgs,
        "--json-schema",
        JSON.stringify(baselineSchema),
        prompt,
      ],
      cwd: workspace,
      env: agentBrowser.env,
      phase: "baseline",
      timeoutMs: CLAUDE_TIMEOUT_MS,
    });
    const output = getStructuredOutput(claude.envelope);
    const artifacts = await verifyArtifacts(workspace, {
      draft: input.draftFile,
      qa: input.qaFile,
    });
    const issues: VerificationIssue[] = [];

    if (claude.code !== 0) {
      pushIssue(
        issues,
        "claude_exit_nonzero",
        `Baseline Claude exited with code ${claude.code}.`,
        "critical",
      );
    }
    if (claude.timedOut) {
      pushIssue(
        issues,
        "claude_timeout",
        "Baseline Claude timed out.",
        "critical",
      );
    }
    if (output === undefined) {
      pushIssue(
        issues,
        "structured_output_missing",
        "Baseline structured output is missing.",
        "critical",
      );
    }
    if (!artifacts.draftExists) {
      pushIssue(
        issues,
        "draft_artifact_missing",
        "Baseline draft artifact was not created.",
        "critical",
      );
    }
    if (!artifacts.qaExists) {
      pushIssue(
        issues,
        "qa_artifact_missing",
        "Baseline QA artifact was not created.",
        "critical",
      );
    }
    if (readString(output?.draft_artifact_path) !== input.draftFile) {
      pushIssue(
        issues,
        "draft_path_mismatch",
        "Baseline draft_artifact_path does not match expected file name.",
        "critical",
      );
    }
    if (readString(output?.qa_artifact_path) !== input.qaFile) {
      pushIssue(
        issues,
        "qa_path_mismatch",
        "Baseline qa_artifact_path does not match expected file name.",
        "critical",
      );
    }

    return {
      artifacts,
      claude,
      output,
      status: buildStatus(issues),
      issues,
      workspace,
    };
  } finally {
    await agentBrowser.close();
  }
}

async function runEmergentVariant(input: {
  commonArgs: string[];
  delegationMode: DelegationMode;
  draftFile: string;
  qaFile: string;
  serverBaseUrl: string;
  skillFilePath: string;
  taskFile: string;
  tempRoot: string;
}) {
  const delegation = buildDelegationPromptContext({
    mode: input.delegationMode,
    referenceFilePath: subagentReferenceFilePath,
  });
  const workspace = join(input.tempRoot, delegation.variantLabel);
  const sessionKey = `claude/artifactsbench-dino/${input.delegationMode}`;
  await Deno.mkdir(workspace, { recursive: true });
  await new Deno.Command("git", { args: ["init"], cwd: workspace }).output();
  await Deno.copyFile(input.taskFile, join(workspace, "TASK.md"));

  const template = await Deno.readTextFile(emergentTemplatePath);
  const prompt = replaceTemplate(template, {
    CLI_PATH: cliPath,
    DRAFT_FILE: input.draftFile,
    DRAFT_URL: `${input.serverBaseUrl}/${delegation.variantLabel}/${input.draftFile}`,
    QA_FILE: input.qaFile,
    QA_URL: `${input.serverBaseUrl}/${delegation.variantLabel}/${input.qaFile}`,
    SESSION_KEY: sessionKey,
    DELEGATION_RULES: delegation.delegationRules,
    SKILL_FILE: input.skillFilePath,
    SUBAGENT_REFERENCE_SECTION: delegation.subagentReferenceSection,
    TASK_FILE: join(workspace, "TASK.md"),
  });

  const agentBrowser = await startAgentBrowserDaemon(
    toAgentBrowserSession(sessionKey),
    input.serverBaseUrl,
  );

  try {
    const claude = await runClaude({
      args: [
        ...input.commonArgs,
        "--json-schema",
        JSON.stringify(emergentSchema),
        prompt,
      ],
      cwd: workspace,
      env: agentBrowser.env,
      phase: "emergent",
      timeoutMs: CLAUDE_TIMEOUT_MS,
    });
    const output = getStructuredOutput(claude.envelope);
    const artifacts = await verifyArtifacts(workspace, {
      draft: input.draftFile,
      qa: input.qaFile,
    });
    const judgeEnvelope = await runCliJson({
      cliPath,
      cwd: workspace,
      payload: { cmd: "board.judge", s: sessionKey },
      repoRoot,
    }).catch(() => undefined);
    const compactEnvelope = await runCliJson({
      cliPath,
      cwd: workspace,
      payload: { cmd: "compact", m: "state", s: sessionKey },
      repoRoot,
    }).catch(() => undefined);

    const judge =
      judgeEnvelope === undefined ? undefined : getCliData(judgeEnvelope);
    const compact =
      compactEnvelope === undefined ? undefined : getCliData(compactEnvelope);
    const report = isRecord(judge?.report) ? judge.report : undefined;
    const attention = isRecord(report?.attentionVector)
      ? report.attentionVector
      : undefined;
    const finalSnapshot: EmergentBoardSnapshot = {
      compactPath: readString(compact?.artifactPath),
      currentPositionId: undefined,
      judgePhase: readString(report?.phase),
      lineDebt: readNumber(attention?.lineDebt) ?? Number.POSITIVE_INFINITY,
      proofDebt: readNumber(attention?.proofDebt) ?? Number.POSITIVE_INFINITY,
      threatCount:
        readNumber(attention?.forcingThreats) ?? Number.POSITIVE_INFINITY,
    };

    const issues: VerificationIssue[] = [];
    if (claude.code !== 0) {
      pushIssue(
        issues,
        "claude_exit_nonzero",
        `Emergent Claude exited with code ${claude.code}.`,
        "critical",
      );
    }
    if (claude.timedOut) {
      pushIssue(
        issues,
        "claude_timeout",
        "Emergent Claude timed out.",
        "critical",
      );
    }
    if (output === undefined) {
      pushIssue(
        issues,
        "structured_output_missing",
        "Emergent structured output is missing.",
        "critical",
      );
    }
    if (!artifacts.draftExists) {
      pushIssue(
        issues,
        "draft_artifact_missing",
        "Emergent draft artifact was not created.",
        "critical",
      );
    }
    if (!artifacts.qaExists) {
      pushIssue(
        issues,
        "qa_artifact_missing",
        "Emergent QA artifact was not created.",
        "critical",
      );
    }
    if (readString(output?.board_session) !== sessionKey) {
      pushIssue(
        issues,
        "board_session_mismatch",
        "Emergent board_session does not match expected session key.",
        "warning",
      );
    }
    if (
      readString(output?.compact_path) !== readString(compact?.artifactPath)
    ) {
      pushIssue(
        issues,
        "compact_path_mismatch",
        "Emergent compact_path does not match actual compact artifactPath.",
        "warning",
      );
    }
    if (readString(output?.judge_phase) !== readString(report?.phase)) {
      pushIssue(
        issues,
        "judge_phase_mismatch",
        "Emergent judge_phase does not match actual board judge phase.",
        "warning",
      );
    }
    if (!canCloseBoard(finalSnapshot)) {
      pushIssue(
        issues,
        "board_not_converged",
        "Emergent run produced artifacts but did not mechanically converge the board.",
        "critical",
      );
    }

    return {
      artifacts,
      claude,
      compact,
      finalSnapshot,
      delegationMode: input.delegationMode,
      judge,
      output,
      report,
      sessionKey,
      status: buildStatus(issues),
      issues,
      workspace,
    };
  } finally {
    await agentBrowser.close();
  }
}

async function main() {
  const options = parseArgs(Deno.args);
  const tempRoot = await Deno.makeTempDir({ prefix: "artifactsbench-dino." });
  const sharedTaskPath = join(tempRoot, "TASK.md");
  const draftFile = "artifactsbench-dino-draft.html";
  const qaFile = "artifactsbench-dino-qa.html";
  await Deno.copyFile(taskSourcePath, sharedTaskPath);

  const server = await startStaticServer(tempRoot);

  try {
    const commonArgs = [
      "-p",
      "--bare",
      "--disable-slash-commands",
      "--model",
      "sonnet",
      "--effort",
      "high",
      "--no-session-persistence",
      "--dangerously-skip-permissions",
      "--permission-mode",
      "bypassPermissions",
      "--output-format",
      "json",
      "--add-dir",
      repoRoot,
    ];

    const [baseline, emergentSingleAgent, emergentSubagents] = await Promise.all([
      runBaselineVariant({
        commonArgs,
        draftFile,
        qaFile,
        serverBaseUrl: server.baseUrl,
        taskFile: sharedTaskPath,
        tempRoot,
      }),
      runEmergentVariant({
        commonArgs,
        delegationMode: "single-agent",
        draftFile,
        qaFile,
        serverBaseUrl: server.baseUrl,
        skillFilePath: options.skillFilePath,
        taskFile: sharedTaskPath,
        tempRoot,
      }),
      runEmergentVariant({
        commonArgs,
        delegationMode: "subagents",
        draftFile,
        qaFile,
        serverBaseUrl: server.baseUrl,
        skillFilePath: options.skillFilePath,
        taskFile: sharedTaskPath,
        tempRoot,
      }),
    ]);

    const summary = {
      benchmark: "artifactsbench-dino-compare",
      serverBaseUrl: server.baseUrl,
      taskClass: "parallel-friendly",
      taskSourcePath,
      tempRoot,
      variants: {
        baseline,
        emergent_single_agent: emergentSingleAgent,
        emergent_subagents: emergentSubagents,
      },
    };

    const summaryPath = join(tempRoot, "summary.json");
    await Deno.writeTextFile(summaryPath, JSON.stringify(summary, null, 2));
    console.log(JSON.stringify({ summaryPath, ...summary }, null, 2));
  } finally {
    server.close();
  }
}

function parseArgs(args: string[]) {
  let skill: string | undefined;
  let skillFile: string | undefined;

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index]!;
    const skillAlias = readOptionValue(args, index, "--skill");
    if (skillAlias !== undefined) {
      skill = skillAlias.value;
      index = skillAlias.nextIndex;
      continue;
    }

    const skillFileOption = readOptionValue(args, index, "--skill-file");
    if (skillFileOption !== undefined) {
      skillFile = skillFileOption.value;
      index = skillFileOption.nextIndex;
      continue;
    }

    throw new Error(`Unsupported argument: ${arg}`);
  }

  const skillFilePath = resolveEmergentSkillFilePath({
    cwd: Deno.cwd(),
    repoRoot,
    skill,
    skillFile,
  });
  assertEmergentSkillFileExists(skillFilePath);

  return { skillFilePath };
}

await main();
