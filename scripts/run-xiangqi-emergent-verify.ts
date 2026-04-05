#!/usr/bin/env -S deno run -A

import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  canCloseBoard,
  canStartImplementation,
  decideCloseLoop,
  qaPhaseProducedEvidence,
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
  type DelegationMode,
} from "./lib/claude-benchmark.ts";

type JsonRecord = Record<string, unknown>;
type VerificationSeverity = "critical" | "warning";
type VerificationIssue = {
  code: string;
  message: string;
  severity: VerificationSeverity;
};

const blockingQaPatterns = [
  /\bblocker\b/i,
  /\bblocking\b.*\b(defect|issue|failure|bug)\b/i,
  /\b(defect|issue|failure|bug)\b.*\bblocking\b/i,
  /\bcanvas remains empty\b/i,
  /\bsyntax error\b/i,
  /\binvalid or unexpected token\b/i,
  /\btypeerror\b/i,
  /\breferenceerror\b/i,
  /\bdoes not fire automatically\b/i,
  /\bgame board still does not render\b/i,
  /\bboard does not render\b/i,
  /\bpieces? (?:do|does) not render\b/i,
  /\bempty canvas\b/i,
  /\bcritical\b.*\bpersists?\b/i,
  /\bprevent(?:s|ing)?\b.*\b(initiali[sz]ation|rendering|load)\b/i,
  /\bpersists?\b.*\b(error|bug|issue|failure)\b/i,
  /\bworker initialization (?:failed|fails)\b/i,
] as const;

const benignQaPatterns = [
  /\bno console errors?\b/i,
  /\bzero javascript errors?\b/i,
  /\bwithout any javascript errors?\b/i,
  /\bdoes(?: not|n't) block\b/i,
  /\bnon-blocking\b/i,
  /\bfixed\b/i,
  /\bresolved\b/i,
  /\bnon-critical\b/i,
  /\bminor\b/i,
] as const;

const historicalResolvedQaPatterns = [
  /\binitial draft\b/i,
  /\bdraft had\b/i,
  /\brevised version fixed\b/i,
  /\bwas fixed\b/i,
  /\bfixed by\b/i,
  /\bresolved by\b/i,
  /\bnow renders? correctly\b/i,
  /\bafter the fix\b/i,
] as const;

const CLAUDE_TIMEOUT_MS = 15 * 60 * 1000;
const MAX_REPAIR_ATTEMPTS = 3;

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, "..");
const benchmarkRoot = join(repoRoot, "benchmarks", "xiangqi-pwa");
const cliPath = join(repoRoot, "src", "cli.ts");
const subagentReferenceFilePath = getEmergentSkillReferencePath(
  "how-to-use-subagents.md",
  repoRoot,
);
const taskSourcePath = join(benchmarkRoot, "task.md");

const frameTemplatePath = join(benchmarkRoot, "emergent-frame-template.md");
const draftTemplatePath = join(benchmarkRoot, "emergent-draft-template.md");
const draftQaTemplatePath = join(
  benchmarkRoot,
  "emergent-draft-qa-template.md",
);
const reviseTemplatePath = join(benchmarkRoot, "emergent-revise-template.md");
const closeTemplatePath = join(benchmarkRoot, "emergent-close-template.md");

const frameSchema = {
  additionalProperties: false,
  properties: {
    notes: { items: { type: "string" }, type: "array" },
    summary: { type: "string" },
  },
  required: ["summary", "notes"],
  type: "object",
} as const;

const draftSchema = {
  additionalProperties: false,
  properties: {
    notes: { items: { type: "string" }, type: "array" },
    summary: { type: "string" },
  },
  required: ["summary", "notes"],
  type: "object",
} as const;

const qaSchema = {
  additionalProperties: false,
  properties: {
    board_feedback_applied: { items: { type: "string" }, type: "array" },
    draft_acceptance_summary: { items: { type: "string" }, type: "array" },
    notes: { items: { type: "string" }, type: "array" },
    qa_findings: { items: { type: "string" }, type: "array" },
    summary: { type: "string" },
  },
  required: [
    "draft_acceptance_summary",
    "qa_findings",
    "board_feedback_applied",
    "summary",
    "notes",
  ],
  type: "object",
} as const;

const reviseSchema = {
  additionalProperties: false,
  properties: {
    notes: { items: { type: "string" }, type: "array" },
    summary: { type: "string" },
  },
  required: ["summary", "notes"],
  type: "object",
} as const;

const closeSchema = {
  additionalProperties: false,
  properties: {
    board_feedback_applied: { items: { type: "string" }, type: "array" },
    notes: { items: { type: "string" }, type: "array" },
    qa_acceptance_summary: { items: { type: "string" }, type: "array" },
    qa_findings: { items: { type: "string" }, type: "array" },
    summary: { type: "string" },
  },
  required: [
    "qa_acceptance_summary",
    "qa_findings",
    "board_feedback_applied",
    "summary",
    "notes",
  ],
  type: "object",
} as const;

function asRecord(value: unknown) {
  return isRecord(value) ? value : undefined;
}

function buildVerificationStatus(issues: VerificationIssue[]) {
  return issues.some((issue) => issue.severity === "critical")
    ? "failed"
    : "passed";
}

function pushIssue(
  issues: VerificationIssue[],
  code: string,
  message: string,
  severity: VerificationSeverity,
) {
  issues.push({ code, message, severity });
}

function getBlockingQaSignals(values: string[]) {
  return values.filter((value) => {
    if (historicalResolvedQaPatterns.some((pattern) => pattern.test(value))) {
      return false;
    }
    if (benignQaPatterns.some((pattern) => pattern.test(value))) {
      return false;
    }
    return blockingQaPatterns.some((pattern) => pattern.test(value));
  });
}

function formatQaContext(source: string, output: JsonRecord | undefined) {
  const lines = [`- source: ${source}`];

  const draftAcceptance = readStringArray(output?.draft_acceptance_summary);
  const closeAcceptance = readStringArray(output?.qa_acceptance_summary);
  const acceptance =
    draftAcceptance.length > 0 ? draftAcceptance : closeAcceptance;
  const findings = readStringArray(output?.qa_findings);
  const feedback = readStringArray(output?.board_feedback_applied);

  lines.push("- acceptance:");
  lines.push(
    ...(acceptance.length === 0
      ? ["  - none"]
      : acceptance.map((entry) => `  - ${entry}`)),
  );
  lines.push("- findings:");
  lines.push(
    ...(findings.length === 0
      ? ["  - none"]
      : findings.map((entry) => `  - ${entry}`)),
  );
  lines.push("- board feedback:");
  lines.push(
    ...(feedback.length === 0
      ? ["  - none"]
      : feedback.map((entry) => `  - ${entry}`)),
  );

  return lines.join("\n");
}

function boardSessionRoot(workspace: string, sessionKey: string) {
  return join(
    workspace,
    ".git",
    ".emergent-thinking",
    "boards",
    ...sessionKey.split("/"),
  );
}

function compactFilePath(workspace: string, sessionKey: string) {
  return join(
    boardSessionRoot(workspace, sessionKey),
    "artifacts",
    "latest-state.md",
  );
}

async function runPhase(input: {
  commonArgs: string[];
  cwd: string;
  env: Record<string, string>;
  phase: string;
  prompt: string;
  schema: unknown;
}) {
  const claude = await runClaude({
    args: [
      ...input.commonArgs,
      "--json-schema",
      JSON.stringify(input.schema),
      input.prompt,
    ],
    cwd: input.cwd,
    env: input.env,
    phase: input.phase,
    timeoutMs: CLAUDE_TIMEOUT_MS,
  });
  return {
    claude,
    output: getStructuredOutput(claude.envelope),
  };
}

async function readBoardState(workspace: string, sessionKey: string) {
  const [judgeEnvelope, showEnvelope, compactEnvelope] = await Promise.all([
    runCliJson({
      cliPath,
      cwd: workspace,
      payload: { cmd: "board.judge", s: sessionKey },
      repoRoot,
    }),
    runCliJson({
      cliPath,
      cwd: workspace,
      payload: { cmd: "board.show", s: sessionKey },
      repoRoot,
    }),
    runCliJson({
      cliPath,
      cwd: workspace,
      payload: { cmd: "compact", m: "state", s: sessionKey },
      repoRoot,
    }),
  ]);

  const judge = getCliData(judgeEnvelope);
  const show = getCliData(showEnvelope);
  const compact = getCliData(compactEnvelope);
  const report = asRecord(judge?.report);
  const attention = asRecord(report?.attentionVector);
  const current = asRecord(show?.current);
  const actualCompactPath = readString(compact?.artifactPath);
  const currentPositionId = readString(current?.id);
  const snapshot: EmergentBoardSnapshot = {
    compactPath: actualCompactPath,
    currentPositionId,
    judgePhase: readString(report?.phase),
    lineDebt: readNumber(attention?.lineDebt) ?? Number.POSITIVE_INFINITY,
    proofDebt: readNumber(attention?.proofDebt) ?? Number.POSITIVE_INFINITY,
    threatCount:
      readNumber(attention?.forcingThreats) ?? Number.POSITIVE_INFINITY,
  };

  return {
    compact,
    compactFile: compactFilePath(workspace, sessionKey),
    currentPositionId,
    judge,
    report,
    show,
    snapshot,
  };
}

async function readCurrentPositionId(workspace: string, sessionKey: string) {
  const envelope = await runCliJson({
    cliPath,
    cwd: workspace,
    payload: { cmd: "board.show", s: sessionKey },
    repoRoot,
  });
  const show = getCliData(envelope);
  return {
    currentPositionId: readString(asRecord(show?.current)?.id),
    show,
  };
}

async function preloadBoardDict(input: {
  draftFile: string;
  draftUrl: string;
  qaFile: string;
  qaUrl: string;
  sessionKey: string;
  taskFile: string;
  workspace: string;
}) {
  return await runCliJson({
    cliPath,
    cwd: input.workspace,
    payload: [
      { cmd: "dict.set", k: "$TASK", s: input.sessionKey, v: input.taskFile },
      { cmd: "dict.set", k: "$DRAFT", s: input.sessionKey, v: input.draftFile },
      { cmd: "dict.set", k: "$QA", s: input.sessionKey, v: input.qaFile },
      {
        cmd: "dict.set",
        k: "$DRAFT_URL",
        s: input.sessionKey,
        v: input.draftUrl,
      },
      { cmd: "dict.set", k: "$QA_URL", s: input.sessionKey, v: input.qaUrl },
    ],
    repoRoot,
  });
}

async function main() {
  const options = parseArgs(Deno.args);
  const delegation = buildDelegationPromptContext({
    mode: options.delegationMode,
    referenceFilePath: subagentReferenceFilePath,
  });
  const startedAt = performance.now();
  const tempRoot = await Deno.makeTempDir({
    prefix: `claude-emergent-verify-${options.delegationMode}.`,
  });
  const workspace = join(tempRoot, delegation.variantLabel);
  const sessionKey = `claude/xiangqi-emergent-verify/${options.delegationMode}`;
  const taskFile = join(workspace, "TASK.md");
  const draftFile = "xiangqi-emergent-draft.html";
  const qaFile = "xiangqi-emergent-qa.html";

  await Deno.mkdir(workspace, { recursive: true });
  await new Deno.Command("git", { args: ["init"], cwd: workspace }).output();
  await Deno.copyFile(taskSourcePath, taskFile);

  const templates = {
    close: await Deno.readTextFile(closeTemplatePath),
    draft: await Deno.readTextFile(draftTemplatePath),
    draftQa: await Deno.readTextFile(draftQaTemplatePath),
    frame: await Deno.readTextFile(frameTemplatePath),
    revise: await Deno.readTextFile(reviseTemplatePath),
  };

  const server = await startStaticServer(tempRoot);
  const agentBrowser = await startAgentBrowserDaemon(
    toAgentBrowserSession(sessionKey),
    server.baseUrl,
  );

  const variantSummary = {
    attempts: [] as unknown[],
    finalBoardState: undefined as unknown,
    phases: {} as Record<string, unknown>,
    setup: {} as Record<string, unknown>,
  };
  const summary = {
    benchmark: "xiangqi-emergent-verify",
    delegationMode: options.delegationMode,
    error: undefined as string | undefined,
    ok: false,
    serverBaseUrl: server.baseUrl,
    sessionKey,
    taskClass: "coordination-heavy",
    taskSourcePath,
    tempRoot,
    variant: variantSummary,
    wallClockMs: 0,
    workspace,
  };

  try {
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

      const boardCreate = await runCliJson({
        cliPath,
        cwd: workspace,
        payload: { cmd: "board.create", s: sessionKey },
        repoRoot,
      });
      const dictSeed = await preloadBoardDict({
        draftFile,
        draftUrl: `${server.baseUrl}/${delegation.variantLabel}/${draftFile}`,
        qaFile,
        qaUrl: `${server.baseUrl}/${delegation.variantLabel}/${qaFile}`,
        sessionKey,
        taskFile: "TASK.md",
        workspace,
      });
      const dictState = await runCliJson({
        cliPath,
        cwd: workspace,
        payload: { cmd: "dict.getAll", s: sessionKey },
        repoRoot,
      });
      variantSummary.setup = {
        boardCreate,
        dict: getCliData(dictState),
        dictSeed,
      };

      const framePhase = await runPhase({
        commonArgs,
        cwd: workspace,
        env: agentBrowser.env,
        phase: "frame",
        prompt: replaceTemplate(templates.frame, {
          CLI_PATH: cliPath,
          DELEGATION_RULES: delegation.delegationRules,
          SESSION_KEY: sessionKey,
          SKILL_FILE: options.skillFilePath,
          SUBAGENT_REFERENCE_SECTION: delegation.subagentReferenceSection,
          TASK_FILE: taskFile,
        }),
        schema: frameSchema,
      });
    const frameState = await readBoardState(workspace, sessionKey);
    const frameIssues: VerificationIssue[] = [];
    const frameCompactExists = await fileExists(frameState.compactFile);

    if (framePhase.claude.code !== 0) {
      pushIssue(
        frameIssues,
        "frame_exit_nonzero",
        `Frame phase exited with code ${framePhase.claude.code}.`,
        "critical",
      );
    }
    if (framePhase.claude.timedOut) {
      pushIssue(
        frameIssues,
        "frame_timeout",
        "Frame phase timed out.",
        "critical",
      );
    }
    if (framePhase.output === undefined) {
      pushIssue(
        frameIssues,
        "frame_output_missing",
        "Frame structured output is missing.",
        "critical",
      );
    }
    if (!frameCompactExists) {
      pushIssue(
        frameIssues,
        "frame_compact_missing",
        "Frame compact artifact was not created.",
        "critical",
      );
    }
    if (!canStartImplementation(frameState.snapshot)) {
      pushIssue(
        frameIssues,
        "frame_not_ready",
        "Board did not reach ready with zero threats and zero line debt.",
        "critical",
      );
    }
    variantSummary.phases = {
      ...variantSummary.phases,
      frame: {
        ...framePhase,
        actual: {
          boardSession: sessionKey,
          compactPath: frameState.snapshot.compactPath,
          judgePhase: frameState.snapshot.judgePhase,
        },
        boardState: frameState,
        verification: {
          issues: frameIssues,
          status: buildVerificationStatus(frameIssues),
        },
      },
    };
    if (buildVerificationStatus(frameIssues) === "failed") {
      throw new Error("Frame phase failed verification.");
    }

    const draftPhase = await runPhase({
      commonArgs,
      cwd: workspace,
      env: agentBrowser.env,
      phase: "draft",
      prompt: replaceTemplate(templates.draft, {
        CLI_PATH: cliPath,
        COMPACT_FILE: frameState.compactFile,
        DELEGATION_RULES: delegation.delegationRules,
        DRAFT_FILE: draftFile,
        SESSION_KEY: sessionKey,
        SKILL_FILE: options.skillFilePath,
        SUBAGENT_REFERENCE_SECTION: delegation.subagentReferenceSection,
        TASK_FILE: taskFile,
      }),
      schema: draftSchema,
    });
    const draftIssues: VerificationIssue[] = [];
    const draftExists = await fileExists(join(workspace, draftFile));

    if (draftPhase.claude.code !== 0) {
      pushIssue(
        draftIssues,
        "draft_exit_nonzero",
        `Draft phase exited with code ${draftPhase.claude.code}.`,
        "critical",
      );
    }
    if (draftPhase.claude.timedOut) {
      pushIssue(
        draftIssues,
        "draft_timeout",
        "Draft phase timed out.",
        "critical",
      );
    }
    if (draftPhase.output === undefined) {
      pushIssue(
        draftIssues,
        "draft_output_missing",
        "Draft structured output is missing.",
        "critical",
      );
    }
    if (!draftExists) {
      pushIssue(
        draftIssues,
        "draft_artifact_missing",
        "Draft artifact file was not created.",
        "critical",
      );
    }
    variantSummary.phases = {
      ...variantSummary.phases,
      draft: {
        ...draftPhase,
        actual: {
          draftArtifactPath: draftFile,
        },
        verification: {
          issues: draftIssues,
          status: buildVerificationStatus(draftIssues),
        },
      },
    };
    if (buildVerificationStatus(draftIssues) === "failed") {
      throw new Error("Draft phase failed verification.");
    }

    const draftQaBefore = await readCurrentPositionId(workspace, sessionKey);
    const draftQaPhase = await runPhase({
      commonArgs,
      cwd: workspace,
      env: agentBrowser.env,
      phase: "draft-qa",
      prompt: replaceTemplate(templates.draftQa, {
        CLI_PATH: cliPath,
        COMPACT_FILE: frameState.compactFile,
        DELEGATION_RULES: delegation.delegationRules,
        DRAFT_FILE: draftFile,
        DRAFT_URL: `${server.baseUrl}/${delegation.variantLabel}/${draftFile}`,
        SESSION_KEY: sessionKey,
        SKILL_FILE: options.skillFilePath,
        SUBAGENT_REFERENCE_SECTION: delegation.subagentReferenceSection,
        TASK_FILE: taskFile,
      }),
      schema: qaSchema,
    });
    const draftQaAfter = await readCurrentPositionId(workspace, sessionKey);
    const draftQaIssues: VerificationIssue[] = [];
    const draftQaEvidence = {
      acceptanceSummary: readStringArray(
        draftQaPhase.output?.draft_acceptance_summary,
      ),
      boardFeedbackApplied: readStringArray(
        draftQaPhase.output?.board_feedback_applied,
      ),
      currentPositionId: draftQaAfter.currentPositionId,
      previousPositionId: draftQaBefore.currentPositionId,
      qaFindings: readStringArray(draftQaPhase.output?.qa_findings),
    };

    if (draftQaPhase.claude.code !== 0) {
      pushIssue(
        draftQaIssues,
        "draft_qa_exit_nonzero",
        `Draft QA phase exited with code ${draftQaPhase.claude.code}.`,
        "critical",
      );
    }
    if (draftQaPhase.claude.timedOut) {
      pushIssue(
        draftQaIssues,
        "draft_qa_timeout",
        "Draft QA phase timed out.",
        "critical",
      );
    }
    if (draftQaPhase.output === undefined) {
      pushIssue(
        draftQaIssues,
        "draft_qa_output_missing",
        "Draft QA structured output is missing.",
        "critical",
      );
    }
    if (!qaPhaseProducedEvidence(draftQaEvidence)) {
      pushIssue(
        draftQaIssues,
        "draft_qa_no_evidence",
        "Draft QA did not move the board and write explicit external evidence.",
        "critical",
      );
    }

    let reviseCompactState = await readBoardState(workspace, sessionKey);
    variantSummary.phases = {
      ...variantSummary.phases,
      draftQa: {
        ...draftQaPhase,
        boardState: reviseCompactState,
        evidence: draftQaEvidence,
        verification: {
          issues: draftQaIssues,
          status: buildVerificationStatus(draftQaIssues),
        },
      },
    };
    if (buildVerificationStatus(draftQaIssues) === "failed") {
      throw new Error("Draft QA phase failed verification.");
    }

    let latestQaContext = formatQaContext("draft-qa", draftQaPhase.output);
    let sourceFile = draftFile;
    let converged = false;

    for (let attempt = 1; attempt <= MAX_REPAIR_ATTEMPTS; attempt += 1) {
      const revisePhase = await runPhase({
        commonArgs,
        cwd: workspace,
        env: agentBrowser.env,
        phase: `revise-${attempt}`,
        prompt: replaceTemplate(templates.revise, {
          CLI_PATH: cliPath,
          COMPACT_FILE: reviseCompactState.compactFile,
          DELEGATION_RULES: delegation.delegationRules,
          LATEST_QA_CONTEXT: latestQaContext,
          QA_FILE: qaFile,
          SESSION_KEY: sessionKey,
          SKILL_FILE: options.skillFilePath,
          SOURCE_FILE: sourceFile,
          SUBAGENT_REFERENCE_SECTION: delegation.subagentReferenceSection,
          TASK_FILE: taskFile,
        }),
        schema: reviseSchema,
      });
      const reviseIssues: VerificationIssue[] = [];
      const qaExists = await fileExists(join(workspace, qaFile));

      if (revisePhase.claude.code !== 0) {
        pushIssue(
          reviseIssues,
          "revise_exit_nonzero",
          `Revise phase ${attempt} exited with code ${revisePhase.claude.code}.`,
          "critical",
        );
      }
      if (revisePhase.claude.timedOut) {
        pushIssue(
          reviseIssues,
          "revise_timeout",
          `Revise phase ${attempt} timed out.`,
          "critical",
        );
      }
      if (revisePhase.output === undefined) {
        pushIssue(
          reviseIssues,
          "revise_output_missing",
          `Revise phase ${attempt} structured output is missing.`,
          "critical",
        );
      }
      if (!qaExists) {
        pushIssue(
          reviseIssues,
          "revise_artifact_missing",
          `Revised artifact was not created on attempt ${attempt}.`,
          "critical",
        );
      }
      const closeBefore = await readCurrentPositionId(workspace, sessionKey);
      const closePhase = await runPhase({
        commonArgs,
        cwd: workspace,
        env: agentBrowser.env,
        phase: `close-${attempt}`,
        prompt: replaceTemplate(templates.close, {
          CLI_PATH: cliPath,
          COMPACT_FILE: reviseCompactState.compactFile,
          DELEGATION_RULES: delegation.delegationRules,
          QA_FILE: qaFile,
          QA_URL: `${server.baseUrl}/${delegation.variantLabel}/${qaFile}`,
          SESSION_KEY: sessionKey,
          SKILL_FILE: options.skillFilePath,
          SUBAGENT_REFERENCE_SECTION: delegation.subagentReferenceSection,
          TASK_FILE: taskFile,
        }),
        schema: closeSchema,
      });
      const closeState = await readBoardState(workspace, sessionKey);
      const closeIssues: VerificationIssue[] = [];
      const closeEvidence = {
        acceptanceSummary: readStringArray(
          closePhase.output?.qa_acceptance_summary,
        ),
        boardFeedbackApplied: readStringArray(
          closePhase.output?.board_feedback_applied,
        ),
        currentPositionId: closeState.currentPositionId,
        previousPositionId: closeBefore.currentPositionId,
        qaFindings: readStringArray(closePhase.output?.qa_findings),
      };

      if (closePhase.claude.code !== 0) {
        pushIssue(
          closeIssues,
          "close_exit_nonzero",
          `Close phase ${attempt} exited with code ${closePhase.claude.code}.`,
          "critical",
        );
      }
      if (closePhase.claude.timedOut) {
        pushIssue(
          closeIssues,
          "close_timeout",
          `Close phase ${attempt} timed out.`,
          "critical",
        );
      }
      if (closePhase.output === undefined) {
        pushIssue(
          closeIssues,
          "close_output_missing",
          `Close phase ${attempt} structured output is missing.`,
          "critical",
        );
      }
      if (!qaPhaseProducedEvidence(closeEvidence)) {
        pushIssue(
          closeIssues,
          "close_no_evidence",
          `Close phase ${attempt} did not write factual browser evidence back into the board.`,
          "critical",
        );
      }
      const blockingSignals = getBlockingQaSignals([
        ...readStringArray(closePhase.output?.qa_acceptance_summary),
        ...readStringArray(closePhase.output?.qa_findings),
      ]);
      const closeDecision = canCloseBoard(closeState.snapshot)
        ? "converged"
        : decideCloseLoop({
        attempt,
        blockingSignals,
        judgePhase: closeState.snapshot.judgePhase,
        maxAttempts: MAX_REPAIR_ATTEMPTS,
      });

      if (
        closeDecision === "fail" &&
        closeState.snapshot.judgePhase !== "converged"
      ) {
        if (blockingSignals.length === 0) {
          pushIssue(
            closeIssues,
            "close_not_converged",
            `Close phase ${attempt} did not converge and did not report a blocking finding.`,
            "critical",
          );
        } else {
          pushIssue(
            closeIssues,
            "close_blocker_persisted",
            `Close phase ${attempt} still reports a blocking defect after the allowed repair budget.`,
            "critical",
          );
        }
      }

      variantSummary.attempts.push({
        attempt,
        blockingSignals,
        close: {
          ...closePhase,
          actual: {
            boardSession: sessionKey,
            compactPath: closeState.snapshot.compactPath,
            judgePhase: closeState.snapshot.judgePhase,
            qaArtifactPath: qaFile,
          },
          boardState: closeState,
          decision: closeDecision,
          evidence: closeEvidence,
          verification: {
            issues: closeIssues,
            status: buildVerificationStatus(closeIssues),
          },
        },
        revise: {
          ...revisePhase,
          actual: {
            qaArtifactPath: qaFile,
          },
          verification: {
            issues: reviseIssues,
            status: buildVerificationStatus(reviseIssues),
          },
        },
      });

      if (
        buildVerificationStatus(reviseIssues) === "failed" ||
        buildVerificationStatus(closeIssues) === "failed"
      ) {
        throw new Error(`Repair loop attempt ${attempt} failed verification.`);
      }

      if (closeDecision === "converged") {
        converged = true;
        break;
      }

      latestQaContext = formatQaContext(`close-${attempt}`, closePhase.output);
      reviseCompactState = closeState;
      sourceFile = qaFile;
    }

    const finalBoardState = await readBoardState(workspace, sessionKey);
    summary.variant.finalBoardState = finalBoardState;
    summary.ok = converged && canCloseBoard(finalBoardState.snapshot);
    } catch (error) {
      summary.error = error instanceof Error ? error.message : String(error);
      summary.ok = false;
    }

    summary.wallClockMs = Math.round(performance.now() - startedAt);
    const summaryPath = join(tempRoot, "summary.json");
    await Deno.writeTextFile(summaryPath, JSON.stringify(summary, null, 2));
    console.log(JSON.stringify({ summaryPath, ...summary }, null, 2));
  } finally {
    await agentBrowser.close();
    server.close();
  }

  if (!summary.ok) {
    Deno.exit(1);
  }
}

function parseArgs(args: string[]) {
  let delegationMode: DelegationMode = "subagents";
  let skill: string | undefined;
  let skillFile: string | undefined;

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index]!;
    const delegation = readOptionValue(args, index, "--delegation-mode");
    if (delegation !== undefined) {
      const value = delegation.value;
      if (value !== "single-agent" && value !== "subagents") {
        throw new Error(`Unsupported delegation mode: ${value ?? "<missing>"}`);
      }
      delegationMode = value;
      index = delegation.nextIndex;
      continue;
    }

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

  return { delegationMode, skillFilePath };
}

await main();
