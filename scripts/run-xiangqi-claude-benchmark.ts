#!/usr/bin/env -S deno run -A

import { dirname, extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

import {
  assertEmergentSkillFileExists,
  getEmergentSkillReferencePath,
  readOptionValue,
  resolveEmergentSkillFilePath,
} from "../src/benchmark/skill-files.ts";

type ClaudeRun = {
  code: number;
  cwd: string;
  envelope: unknown;
  stderrPath: string;
  stdoutPath: string;
  timedOut: boolean;
};

type StructuredOutput = Record<string, unknown>;

type ArtifactVerification = {
  claimedExists: boolean;
  claimedMatchesExpected: boolean;
  claimedPath?: string;
  claimedResolvedPath?: string;
  expectedExists: boolean;
  expectedPath: string;
  expectedResolvedPath: string;
};

type VerificationIssue = {
  code: string;
  message: string;
  severity: "critical" | "warning";
};

const blockingQaPatterns = [
  /\bsyntax error\b/i,
  /\binvalid or unexpected token\b/i,
  /\btypeerror\b/i,
  /\breferenceerror\b/i,
  /\bgame board still does not render\b/i,
  /\bboard does not render\b/i,
  /\bpieces? (?:do|does) not render\b/i,
  /\bempty canvas\b/i,
  /\bcritical\b.*\bpersists?\b/i,
  /\bpersists?\b.*\b(error|bug|issue|failure)\b/i,
  /\bworker initialization (?:failed|fails)\b/i,
] as const;

const benignQaPatterns = [
  /\bno console errors?\b/i,
  /\bzero javascript errors?\b/i,
  /\bwithout any javascript errors?\b/i,
  /\bdoes(?: not|n't) block\b/i,
  /\bfixed\b/i,
  /\bresolved\b/i,
  /\bnon-critical\b/i,
  /\bminor\b/i,
] as const;

const __dirname = dirname(fileURLToPath(import.meta.url));
const emergentRepoRoot = resolve(__dirname, "..");
const sequentialRepoRoot = resolve(emergentRepoRoot, "..", "sequential-thinking");
const benchmarkRoot = join(emergentRepoRoot, "benchmarks", "xiangqi-pwa");
const taskSourcePath = join(benchmarkRoot, "task.md");
const baselineTemplatePath = join(benchmarkRoot, "baseline-template.md");
const sequentialTemplatePath = join(benchmarkRoot, "sequential-template.md");
const emergentTemplatePath = join(benchmarkRoot, "skill-template.md");
const emergentCliPath = join(emergentRepoRoot, "src", "cli.ts");
const sequentialCliPath = join(sequentialRepoRoot, "src", "cli.ts");
const emergentSubagentReferencePath = getEmergentSkillReferencePath(
  "how-to-use-subagents.md",
  emergentRepoRoot,
);
const sequentialSkillFilePath = join(
  sequentialRepoRoot,
  "skills",
  "sequential-thinking",
  "SKILL.md",
);

const decoder = new TextDecoder();
const CLAUDE_TIMEOUT_MS = 15 * 60 * 1000;

const baselineSchema = {
  type: "object",
  properties: {
    draft_artifact_path: { type: "string" },
    qa_artifact_path: { type: "string" },
    draft_acceptance_summary: { type: "array", items: { type: "string" } },
    qa_acceptance_summary: { type: "array", items: { type: "string" } },
    summary: { type: "string" },
    qa_findings: { type: "array", items: { type: "string" } },
    iteration_notes: { type: "array", items: { type: "string" } },
  },
  required: [
    "draft_artifact_path",
    "qa_artifact_path",
    "draft_acceptance_summary",
    "qa_acceptance_summary",
    "summary",
    "qa_findings",
    "iteration_notes",
  ],
  additionalProperties: false,
} as const;

const sequentialSchema = {
  type: "object",
  properties: {
    draft_artifact_path: { type: "string" },
    qa_artifact_path: { type: "string" },
    session_key: { type: "string" },
    compact_path: { type: "string" },
    judge_phase: { type: "string" },
    draft_acceptance_summary: { type: "array", items: { type: "string" } },
    qa_acceptance_summary: { type: "array", items: { type: "string" } },
    thought_feedback_applied: { type: "array", items: { type: "string" } },
    summary: { type: "string" },
    qa_findings: { type: "array", items: { type: "string" } },
    notes: { type: "array", items: { type: "string" } },
  },
  required: [
    "draft_artifact_path",
    "qa_artifact_path",
    "session_key",
    "compact_path",
    "judge_phase",
    "draft_acceptance_summary",
    "qa_acceptance_summary",
    "thought_feedback_applied",
    "summary",
    "qa_findings",
    "notes",
  ],
  additionalProperties: false,
} as const;

const emergentSchema = {
  type: "object",
  properties: {
    draft_artifact_path: { type: "string" },
    qa_artifact_path: { type: "string" },
    board_session: { type: "string" },
    compact_path: { type: "string" },
    judge_phase: { type: "string" },
    draft_acceptance_summary: { type: "array", items: { type: "string" } },
    qa_acceptance_summary: { type: "array", items: { type: "string" } },
    board_feedback_applied: { type: "array", items: { type: "string" } },
    summary: { type: "string" },
    qa_findings: { type: "array", items: { type: "string" } },
    notes: { type: "array", items: { type: "string" } },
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
    "summary",
    "qa_findings",
    "notes",
  ],
  additionalProperties: false,
} as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readString(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

function readStringArray(value: unknown) {
  return Array.isArray(value) && value.every((entry) => typeof entry === "string")
    ? value
    : [];
}

function getStructuredOutput(envelope: unknown): StructuredOutput | undefined {
  if (!isRecord(envelope)) {
    return undefined;
  }
  const output = envelope.structured_output;
  return isRecord(output) ? output : undefined;
}

function getCliData(value: unknown): Record<string, unknown> | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  const data = value.data;
  return isRecord(data) ? data : value;
}

async function fileExists(path: string) {
  try {
    const stat = await Deno.stat(path);
    return stat.isFile;
  } catch {
    return false;
  }
}

async function verifyArtifactPath(
  cwd: string,
  expectedPath: string,
  claimedPathValue: unknown,
): Promise<ArtifactVerification> {
  const expectedResolvedPath = resolve(cwd, expectedPath);
  const claimedPath = readString(claimedPathValue);
  const claimedResolvedPath = claimedPath === undefined ? undefined : resolve(cwd, claimedPath);
  const [expectedExists, claimedExists] = await Promise.all([
    fileExists(expectedResolvedPath),
    claimedResolvedPath === undefined ? Promise.resolve(false) : fileExists(claimedResolvedPath),
  ]);

  return {
    claimedExists,
    claimedMatchesExpected: claimedPath === expectedPath,
    claimedPath,
    claimedResolvedPath,
    expectedExists,
    expectedPath,
    expectedResolvedPath,
  };
}

function replaceTemplate(template: string, values: Record<string, string>) {
  return Object.entries(values).reduce(
    (text, [key, value]) => text.replaceAll(`{{${key}}}`, value),
    template,
  );
}

function buildVerificationStatus(issues: VerificationIssue[]) {
  return issues.some((issue) => issue.severity === "critical") ? "failed" : "passed";
}

function pushIssue(
  issues: VerificationIssue[],
  code: string,
  message: string,
  severity: VerificationIssue["severity"],
) {
  issues.push({ code, message, severity });
}

function pushCommonArtifactIssues(
  issues: VerificationIssue[],
  label: string,
  runCode: number,
  structuredOutputPresent: boolean,
  draftArtifact: ArtifactVerification,
  qaArtifact: ArtifactVerification,
) {
  if (runCode !== 0) {
    pushIssue(
      issues,
      "claude_exit_nonzero",
      `${label} Claude exited with code ${runCode}.`,
      "critical",
    );
  }
  if (!structuredOutputPresent) {
    pushIssue(
      issues,
      "structured_output_missing",
      `${label} structured output is missing.`,
      "critical",
    );
  }
  if (!draftArtifact.expectedExists) {
    pushIssue(
      issues,
      "draft_artifact_missing",
      `${label} draft artifact file was not created.`,
      "critical",
    );
  }
  if (!qaArtifact.expectedExists) {
    pushIssue(
      issues,
      "qa_artifact_missing",
      `${label} QA artifact file was not created.`,
      "critical",
    );
  }
  if (!draftArtifact.claimedMatchesExpected) {
    pushIssue(
      issues,
      "draft_path_mismatch",
      `${label} draft_artifact_path does not match the caller-provided file name.`,
      "critical",
    );
  }
  if (!qaArtifact.claimedMatchesExpected) {
    pushIssue(
      issues,
      "qa_path_mismatch",
      `${label} qa_artifact_path does not match the caller-provided file name.`,
      "critical",
    );
  }
}

function pushCountWarning(
  issues: VerificationIssue[],
  code: string,
  message: string,
  count: number,
) {
  if (count === 0) {
    pushIssue(issues, code, message, "warning");
  }
}

function getBlockingQaSignals(values: string[]) {
  return values.filter((value) => {
    if (benignQaPatterns.some((pattern) => pattern.test(value))) {
      return false;
    }
    return blockingQaPatterns.some((pattern) => pattern.test(value));
  });
}

function pushBlockingQaIssues(
  issues: VerificationIssue[],
  label: string,
  entries: string[],
) {
  for (const entry of getBlockingQaSignals(entries)) {
    pushIssue(
      issues,
      "qa_blocking_signal",
      `${label} QA reported a blocking defect: ${entry}`,
      "critical",
    );
  }
}

function readNumber(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function readProtocolQuestionCount(
  protocol: Record<string, unknown> | undefined,
  key: "blockingQuestionCount" | "nonBlockingQuestionCount",
) {
  return readNumber(protocol?.[key]) ?? 0;
}

function safeJsonParse(value: string) {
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

function contentType(path: string) {
  switch (extname(path).toLowerCase()) {
    case ".css":
      return "text/css; charset=utf-8";
    case ".html":
      return "text/html; charset=utf-8";
    case ".js":
      return "text/javascript; charset=utf-8";
    case ".json":
      return "application/json; charset=utf-8";
    case ".md":
      return "text/markdown; charset=utf-8";
    default:
      return "application/octet-stream";
  }
}

async function startStaticServer(root: string) {
  const normalizedRoot = resolve(root);
  const probe = Deno.listen({ hostname: "127.0.0.1", port: 0 });
  const port = (probe.addr as Deno.NetAddr).port;
  probe.close();

  const signal = new AbortController();
  Deno.serve({ hostname: "127.0.0.1", port, signal: signal.signal }, async (request) => {
    const url = new URL(request.url);
    const relative = decodeURIComponent(url.pathname).replace(/^\/+/, "");
    const target = resolve(normalizedRoot, relative);
    if (!(target === normalizedRoot || target.startsWith(`${normalizedRoot}${sep}`))) {
      return new Response("Forbidden", { status: 403 });
    }

    try {
      const stat = await Deno.stat(target);
      if (stat.isDirectory) {
        return new Response("Not Found", { status: 404 });
      }
      const body = await Deno.readFile(target);
      return new Response(body, {
        headers: { "content-type": contentType(target) },
      });
    } catch {
      return new Response("Not Found", { status: 404 });
    }
  });

  return {
    baseUrl: `http://127.0.0.1:${port}`,
    close: () => signal.abort(),
  };
}

async function resolveAgentBrowserDaemonPath() {
  const output = await new Deno.Command("npm", {
    args: ["root", "-g"],
    stderr: "piped",
    stdout: "piped",
  }).output();
  const root = decoder.decode(output.stdout).trim();
  if (output.code !== 0 || root.length === 0) {
    throw new Error("Could not resolve global npm root for agent-browser.");
  }

  return join(root, "agent-browser", "dist", "daemon.js");
}

function toAgentBrowserSession(sessionKey: string) {
  let hash = 0;
  for (const char of sessionKey) {
    hash = (hash << 5) - hash + char.charCodeAt(0);
    hash |= 0;
  }
  return `ab-${Math.abs(hash).toString(16)}`;
}

async function startAgentBrowserDaemon(sessionName: string, probeUrl: string) {
  const daemonPath = await resolveAgentBrowserDaemonPath();
  const env = {
    ...Deno.env.toObject(),
    AGENT_BROWSER_SESSION: sessionName,
  };
  await new Deno.Command("zsh", {
    args: ["-lc", `nohup node '${daemonPath}' >/dev/null 2>&1 &`],
    env,
    stderr: "null",
    stdout: "null",
  }).output();
  await new Promise((resolve) => setTimeout(resolve, 1000));

  const probe = await new Deno.Command("agent-browser", {
    args: ["open", probeUrl],
    env,
    stderr: "piped",
    stdout: "null",
  }).output();
  if (probe.code !== 0) {
    const message = decoder.decode(probe.stderr).trim();
    throw new Error(
      `agent-browser daemon did not become ready for session "${sessionName}": ${message}`,
    );
  }

  return {
    env,
    async close() {
      try {
        await new Deno.Command("agent-browser", {
          args: ["close"],
          env,
          stderr: "null",
          stdout: "null",
        }).output();
      } catch {
        // Ignore daemon close races.
      }
    },
  };
}

async function runClaude(
  args: string[],
  cwd: string,
  env: Record<string, string> = {},
): Promise<ClaudeRun> {
  const command = new Deno.Command("claude", {
    args,
    cwd,
    env,
    stderr: "piped",
    stdout: "piped",
  });
  const child = command.spawn();
  let timedOut = false;
  const timeoutId = setTimeout(() => {
    timedOut = true;
    try {
      child.kill("SIGKILL");
    } catch {
      // Ignore timeout kill races.
    }
  }, CLAUDE_TIMEOUT_MS);
  const output = await child.output();
  clearTimeout(timeoutId);
  const stdoutText = decoder.decode(output.stdout);
  const stderrText = decoder.decode(output.stderr);
  const stdoutPath = join(cwd, "claude-result.json");
  const stderrPath = join(cwd, "claude-stderr.log");
  await Deno.writeTextFile(stdoutPath, stdoutText);
  await Deno.writeTextFile(stderrPath, stderrText);

  return {
    code: timedOut ? 124 : output.code,
    cwd,
    envelope: safeJsonParse(stdoutText),
    stderrPath,
    stdoutPath,
    timedOut,
  };
}

async function runCliJson(
  cwd: string,
  cliRepoRoot: string,
  cliEntrypoint: string,
  payload: Record<string, string>,
) {
  const command = new Deno.Command("deno", {
    args: ["-A", cliEntrypoint, "--cwd", cwd, JSON.stringify(payload)],
    cwd: cliRepoRoot,
    stderr: "piped",
    stdout: "piped",
  });
  const output = await command.output();
  const stdoutText = decoder.decode(output.stdout).trim();
  return stdoutText.length === 0 ? undefined : JSON.parse(stdoutText);
}

async function main() {
  const options = parseArgs(Deno.args);
  const tempRoot = await Deno.makeTempDir({ prefix: "claude-thinking-benchmark." });
  const baselineDir = join(tempRoot, "baseline");
  const sequentialDir = join(tempRoot, "sequential");
  const emergentDir = join(tempRoot, "emergent");

  const baselineDraftFile = "xiangqi-baseline-draft.html";
  const baselineQaFile = "xiangqi-baseline-qa.html";
  const sequentialDraftFile = "xiangqi-sequential-draft.html";
  const sequentialQaFile = "xiangqi-sequential-qa.html";
  const emergentDraftFile = "xiangqi-emergent-draft.html";
  const emergentQaFile = "xiangqi-emergent-qa.html";
  const sequentialSessionKey = "claude/xiangqi-sequential-benchmark";
  const emergentSessionKey = "claude/xiangqi-emergent-benchmark";

  await Deno.mkdir(baselineDir, { recursive: true });
  await Deno.mkdir(sequentialDir, { recursive: true });
  await Deno.mkdir(emergentDir, { recursive: true });

  await Promise.all([
    new Deno.Command("git", { args: ["init"], cwd: baselineDir }).output(),
    new Deno.Command("git", { args: ["init"], cwd: sequentialDir }).output(),
    new Deno.Command("git", { args: ["init"], cwd: emergentDir }).output(),
  ]);
  await Promise.all([
    Deno.copyFile(taskSourcePath, join(baselineDir, "TASK.md")),
    Deno.copyFile(taskSourcePath, join(sequentialDir, "TASK.md")),
    Deno.copyFile(taskSourcePath, join(emergentDir, "TASK.md")),
  ]);

  const server = await startStaticServer(tempRoot);
  const [baselineBrowser, sequentialBrowser, emergentBrowser] = await Promise.all([
    startAgentBrowserDaemon("xiangqi-baseline", server.baseUrl),
    startAgentBrowserDaemon("xiangqi-sequential", server.baseUrl),
    startAgentBrowserDaemon("xiangqi-emergent", server.baseUrl),
  ]);
  try {
    const [baselineTemplate, sequentialTemplate, emergentTemplate] = await Promise.all([
      Deno.readTextFile(baselineTemplatePath),
      Deno.readTextFile(sequentialTemplatePath),
      Deno.readTextFile(emergentTemplatePath),
    ]);

    const baselinePrompt = replaceTemplate(baselineTemplate, {
      DRAFT_FILE: baselineDraftFile,
      DRAFT_URL: `${server.baseUrl}/baseline/${baselineDraftFile}`,
      QA_FILE: baselineQaFile,
      QA_URL: `${server.baseUrl}/baseline/${baselineQaFile}`,
      TASK_FILE: join(baselineDir, "TASK.md"),
    });
    const sequentialPrompt = replaceTemplate(sequentialTemplate, {
      CLI_PATH: sequentialCliPath,
      DRAFT_FILE: sequentialDraftFile,
      DRAFT_URL: `${server.baseUrl}/sequential/${sequentialDraftFile}`,
      QA_FILE: sequentialQaFile,
      QA_URL: `${server.baseUrl}/sequential/${sequentialQaFile}`,
      SESSION_KEY: sequentialSessionKey,
      SKILL_FILE: sequentialSkillFilePath,
      TASK_FILE: join(sequentialDir, "TASK.md"),
    });
    const emergentPrompt = replaceTemplate(emergentTemplate, {
      CLI_PATH: emergentCliPath,
      DRAFT_FILE: emergentDraftFile,
      DRAFT_URL: `${server.baseUrl}/emergent/${emergentDraftFile}`,
      QA_FILE: emergentQaFile,
      QA_URL: `${server.baseUrl}/emergent/${emergentQaFile}`,
      SESSION_KEY: emergentSessionKey,
      SKILL_FILE: options.skillFilePath,
      SUBAGENT_REFERENCE_FILE: emergentSubagentReferencePath,
      TASK_FILE: join(emergentDir, "TASK.md"),
    });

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
    ];

    const [baselineRun, sequentialRun, emergentRun] = await Promise.all([
      runClaude(
        [...commonArgs, "--json-schema", JSON.stringify(baselineSchema), baselinePrompt],
        baselineDir,
        baselineBrowser.env,
      ),
      runClaude(
        [
          ...commonArgs,
          "--add-dir",
          sequentialRepoRoot,
          "--json-schema",
          JSON.stringify(sequentialSchema),
          sequentialPrompt,
        ],
        sequentialDir,
        sequentialBrowser.env,
      ),
      runClaude(
        [
          ...commonArgs,
          "--add-dir",
          emergentRepoRoot,
          "--json-schema",
          JSON.stringify(emergentSchema),
          emergentPrompt,
        ],
        emergentDir,
        emergentBrowser.env,
      ),
    ]);

    const [sequentialJudge, sequentialCompact, emergentJudge, emergentCompact] = await Promise.all([
      runCliJson(sequentialDir, sequentialRepoRoot, sequentialCliPath, {
        cmd: "session.judge",
        s: sequentialSessionKey,
      }),
      runCliJson(sequentialDir, sequentialRepoRoot, sequentialCliPath, {
        cmd: "compact",
        s: sequentialSessionKey,
      }),
      runCliJson(emergentDir, emergentRepoRoot, emergentCliPath, {
        cmd: "board.judge",
        s: emergentSessionKey,
      }),
      runCliJson(emergentDir, emergentRepoRoot, emergentCliPath, {
        cmd: "compact",
        m: "state",
        s: emergentSessionKey,
      }),
    ]);

    const baselineOutput = getStructuredOutput(baselineRun.envelope);
    const sequentialOutput = getStructuredOutput(sequentialRun.envelope);
    const emergentOutput = getStructuredOutput(emergentRun.envelope);

    const sequentialJudgeData = getCliData(sequentialJudge);
    const sequentialCompactData = getCliData(sequentialCompact);
    const sequentialProtocol =
      sequentialJudgeData !== undefined && isRecord(sequentialJudgeData.protocol)
        ? sequentialJudgeData.protocol
        : undefined;
    const sequentialActualCompactPath = readString(sequentialCompactData?.artifactPath);
    const sequentialActualJudgePhase = readString(sequentialProtocol?.phase);

    const emergentJudgeData = getCliData(emergentJudge);
    const emergentCompactData = getCliData(emergentCompact);
    const emergentReport =
      emergentJudgeData !== undefined && isRecord(emergentJudgeData.report)
        ? emergentJudgeData.report
        : undefined;
    const emergentActualCompactPath = readString(emergentCompactData?.artifactPath);
    const emergentActualJudgePhase = readString(emergentReport?.phase);

    const [
      baselineDraftVerification,
      baselineQaVerification,
      sequentialDraftVerification,
      sequentialQaVerification,
      emergentDraftVerification,
      emergentQaVerification,
    ] = await Promise.all([
      verifyArtifactPath(baselineDir, baselineDraftFile, baselineOutput?.draft_artifact_path),
      verifyArtifactPath(baselineDir, baselineQaFile, baselineOutput?.qa_artifact_path),
      verifyArtifactPath(sequentialDir, sequentialDraftFile, sequentialOutput?.draft_artifact_path),
      verifyArtifactPath(sequentialDir, sequentialQaFile, sequentialOutput?.qa_artifact_path),
      verifyArtifactPath(emergentDir, emergentDraftFile, emergentOutput?.draft_artifact_path),
      verifyArtifactPath(emergentDir, emergentQaFile, emergentOutput?.qa_artifact_path),
    ]);

    const baselineVerification = {
      draftAcceptanceSummaryCount: readStringArray(
        baselineOutput?.draft_acceptance_summary,
      ).length,
      draftArtifact: baselineDraftVerification,
      iterationNotesCount: readStringArray(baselineOutput?.iteration_notes).length,
      qaAcceptanceSummaryCount: readStringArray(baselineOutput?.qa_acceptance_summary).length,
      qaArtifact: baselineQaVerification,
      qaFindingsCount: readStringArray(baselineOutput?.qa_findings).length,
      structuredOutputPresent: baselineOutput !== undefined,
    };
    const baselineIssues: VerificationIssue[] = [];
    pushBlockingQaIssues(
      baselineIssues,
      "Baseline",
      [
        ...readStringArray(baselineOutput?.qa_acceptance_summary),
        ...readStringArray(baselineOutput?.qa_findings),
      ],
    );
    pushCommonArtifactIssues(
      baselineIssues,
      "Baseline",
      baselineRun.code,
      baselineVerification.structuredOutputPresent,
      baselineVerification.draftArtifact,
      baselineVerification.qaArtifact,
    );
    if (baselineRun.timedOut) {
      pushIssue(
        baselineIssues,
        "claude_timeout",
        `Baseline Claude exceeded the ${CLAUDE_TIMEOUT_MS}ms timeout.`,
        "critical",
      );
    }
    pushCountWarning(
      baselineIssues,
      "draft_acceptance_empty",
      "Baseline draft acceptance summary is empty.",
      baselineVerification.draftAcceptanceSummaryCount,
    );
    pushCountWarning(
      baselineIssues,
      "qa_acceptance_empty",
      "Baseline QA acceptance summary is empty.",
      baselineVerification.qaAcceptanceSummaryCount,
    );
    pushCountWarning(
      baselineIssues,
      "qa_findings_empty",
      "Baseline QA findings are empty.",
      baselineVerification.qaFindingsCount,
    );
    pushCountWarning(
      baselineIssues,
      "iteration_notes_empty",
      "Baseline iteration notes are empty.",
      baselineVerification.iterationNotesCount,
    );
    const baselineVerificationReport = {
      ...baselineVerification,
      issues: baselineIssues,
      status: buildVerificationStatus(baselineIssues),
    };

    const sequentialClaimedSessionKey = readString(sequentialOutput?.session_key);
    const sequentialClaimedCompactPath = readString(sequentialOutput?.compact_path);
    const sequentialClaimedJudgePhase = readString(sequentialOutput?.judge_phase);
    const sequentialVerification = {
      actualBlockingQuestionCount: readProtocolQuestionCount(
        sequentialProtocol,
        "blockingQuestionCount",
      ),
      claimedCompactPath: sequentialClaimedCompactPath,
      claimedJudgePhase: sequentialClaimedJudgePhase,
      claimedSessionKey: sequentialClaimedSessionKey,
      compactPathMatchesActual: sequentialClaimedCompactPath === sequentialActualCompactPath,
      draftAcceptanceSummaryCount: readStringArray(
        sequentialOutput?.draft_acceptance_summary,
      ).length,
      draftArtifact: sequentialDraftVerification,
      expectedSessionKey: sequentialSessionKey,
      judgePhaseMatchesActual: sequentialClaimedJudgePhase === sequentialActualJudgePhase,
      qaAcceptanceSummaryCount: readStringArray(sequentialOutput?.qa_acceptance_summary).length,
      qaArtifact: sequentialQaVerification,
      qaFindingsCount: readStringArray(sequentialOutput?.qa_findings).length,
      actualNonBlockingQuestionCount: readProtocolQuestionCount(
        sequentialProtocol,
        "nonBlockingQuestionCount",
      ),
      sessionKeyMatchesExpected: sequentialClaimedSessionKey === sequentialSessionKey,
      structuredOutputPresent: sequentialOutput !== undefined,
      thoughtFeedbackAppliedCount: readStringArray(
        sequentialOutput?.thought_feedback_applied,
      ).length,
      actualCompactPath: sequentialActualCompactPath,
      actualJudgePhase: sequentialActualJudgePhase,
    };
    const sequentialIssues: VerificationIssue[] = [];
    pushBlockingQaIssues(
      sequentialIssues,
      "Sequential",
      [
        ...readStringArray(sequentialOutput?.qa_acceptance_summary),
        ...readStringArray(sequentialOutput?.qa_findings),
      ],
    );
    pushCommonArtifactIssues(
      sequentialIssues,
      "Sequential",
      sequentialRun.code,
      sequentialVerification.structuredOutputPresent,
      sequentialVerification.draftArtifact,
      sequentialVerification.qaArtifact,
    );
    if (sequentialRun.timedOut) {
      pushIssue(
        sequentialIssues,
        "claude_timeout",
        `Sequential Claude exceeded the ${CLAUDE_TIMEOUT_MS}ms timeout.`,
        "critical",
      );
    }
    if (!sequentialVerification.sessionKeyMatchesExpected) {
      pushIssue(
        sequentialIssues,
        "session_key_mismatch",
        "Sequential session_key does not match the expected session key.",
        "critical",
      );
    }
    if (!sequentialVerification.compactPathMatchesActual) {
      pushIssue(
        sequentialIssues,
        "compact_path_mismatch",
        "Sequential compact_path does not match the actual CLI artifactPath.",
        "critical",
      );
    }
    if (!sequentialVerification.judgePhaseMatchesActual) {
      pushIssue(
        sequentialIssues,
        "judge_phase_mismatch",
        "Sequential judge_phase does not match the actual session judge protocol.phase.",
        "critical",
      );
    }
    if (
      sequentialActualJudgePhase === "converged" &&
      (sequentialVerification.actualBlockingQuestionCount > 0 ||
        sequentialVerification.actualNonBlockingQuestionCount > 0)
    ) {
      pushIssue(
        sequentialIssues,
        "judge_converged_with_open_questions",
        "Sequential judge reports converged but the actual board still has open protocol questions.",
        "critical",
      );
    }
    pushCountWarning(
      sequentialIssues,
      "draft_acceptance_empty",
      "Sequential draft acceptance summary is empty.",
      sequentialVerification.draftAcceptanceSummaryCount,
    );
    pushCountWarning(
      sequentialIssues,
      "qa_acceptance_empty",
      "Sequential QA acceptance summary is empty.",
      sequentialVerification.qaAcceptanceSummaryCount,
    );
    pushCountWarning(
      sequentialIssues,
      "qa_findings_empty",
      "Sequential QA findings are empty.",
      sequentialVerification.qaFindingsCount,
    );
    pushCountWarning(
      sequentialIssues,
      "thought_feedback_empty",
      "Sequential feedback loop did not record any applied thought feedback.",
      sequentialVerification.thoughtFeedbackAppliedCount,
    );
    const sequentialVerificationReport = {
      ...sequentialVerification,
      issues: sequentialIssues,
      status: buildVerificationStatus(sequentialIssues),
    };

    const emergentClaimedSessionKey = readString(emergentOutput?.board_session);
    const emergentClaimedCompactPath = readString(emergentOutput?.compact_path);
    const emergentClaimedJudgePhase = readString(emergentOutput?.judge_phase);
    const emergentVerification = {
      actualBlockingQuestionCount: readProtocolQuestionCount(
        undefined,
        "blockingQuestionCount",
      ),
      actualCompactPath: emergentActualCompactPath,
      actualJudgePhase: emergentActualJudgePhase,
      boardFeedbackAppliedCount: readStringArray(
        emergentOutput?.board_feedback_applied,
      ).length,
      boardSessionMatchesExpected: emergentClaimedSessionKey === emergentSessionKey,
      claimedBoardSession: emergentClaimedSessionKey,
      claimedCompactPath: emergentClaimedCompactPath,
      claimedJudgePhase: emergentClaimedJudgePhase,
      compactPathMatchesActual: emergentClaimedCompactPath === emergentActualCompactPath,
      draftAcceptanceSummaryCount: readStringArray(
        emergentOutput?.draft_acceptance_summary,
      ).length,
      draftArtifact: emergentDraftVerification,
      expectedBoardSession: emergentSessionKey,
      judgePhaseMatchesActual: emergentClaimedJudgePhase === emergentActualJudgePhase,
      qaAcceptanceSummaryCount: readStringArray(emergentOutput?.qa_acceptance_summary).length,
      qaArtifact: emergentQaVerification,
      qaFindingsCount: readStringArray(emergentOutput?.qa_findings).length,
      actualNonBlockingQuestionCount: readProtocolQuestionCount(
        undefined,
        "nonBlockingQuestionCount",
      ),
      structuredOutputPresent: emergentOutput !== undefined,
    };
    const emergentIssues: VerificationIssue[] = [];
    pushBlockingQaIssues(
      emergentIssues,
      "Emergent",
      [
        ...readStringArray(emergentOutput?.qa_acceptance_summary),
        ...readStringArray(emergentOutput?.qa_findings),
      ],
    );
    pushCommonArtifactIssues(
      emergentIssues,
      "Emergent",
      emergentRun.code,
      emergentVerification.structuredOutputPresent,
      emergentVerification.draftArtifact,
      emergentVerification.qaArtifact,
    );
    if (emergentRun.timedOut) {
      pushIssue(
        emergentIssues,
        "claude_timeout",
        `Emergent Claude exceeded the ${CLAUDE_TIMEOUT_MS}ms timeout.`,
        "critical",
      );
    }
    if (!emergentVerification.boardSessionMatchesExpected) {
      pushIssue(
        emergentIssues,
        "board_session_mismatch",
        "Emergent board_session does not match the expected session key.",
        "critical",
      );
    }
    if (!emergentVerification.compactPathMatchesActual) {
      pushIssue(
        emergentIssues,
        "compact_path_mismatch",
        "Emergent compact_path does not match the actual CLI artifactPath.",
        "critical",
      );
    }
    if (!emergentVerification.judgePhaseMatchesActual) {
      pushIssue(
        emergentIssues,
        "judge_phase_mismatch",
        "Emergent judge_phase does not match the actual board judge report.phase.",
        "critical",
      );
    }
    pushCountWarning(
      emergentIssues,
      "draft_acceptance_empty",
      "Emergent draft acceptance summary is empty.",
      emergentVerification.draftAcceptanceSummaryCount,
    );
    pushCountWarning(
      emergentIssues,
      "qa_acceptance_empty",
      "Emergent QA acceptance summary is empty.",
      emergentVerification.qaAcceptanceSummaryCount,
    );
    pushCountWarning(
      emergentIssues,
      "qa_findings_empty",
      "Emergent QA findings are empty.",
      emergentVerification.qaFindingsCount,
    );
    pushCountWarning(
      emergentIssues,
      "board_feedback_empty",
      "Emergent board feedback loop did not record any applied feedback.",
      emergentVerification.boardFeedbackAppliedCount,
    );
    const emergentVerificationReport = {
      ...emergentVerification,
      issues: emergentIssues,
      status: buildVerificationStatus(emergentIssues),
    };

    const ok =
      baselineVerificationReport.status === "passed" &&
      sequentialVerificationReport.status === "passed" &&
      emergentVerificationReport.status === "passed";

    const summary = {
      benchmark: "xiangqi-pwa",
      ok,
      serverBaseUrl: server.baseUrl,
      taskSourcePath,
      tempRoot,
      variants: {
        baseline: {
          ...baselineRun,
          structuredOutput: baselineOutput,
          verification: baselineVerificationReport,
        },
        sequential: {
          ...sequentialRun,
          compact: sequentialCompact,
          sessionJudge: sequentialJudge,
          structuredOutput: sequentialOutput,
          verification: sequentialVerificationReport,
        },
        emergent: {
          ...emergentRun,
          boardJudge: emergentJudge,
          compact: emergentCompact,
          structuredOutput: emergentOutput,
          verification: emergentVerificationReport,
        },
      },
    };

    const summaryPath = join(tempRoot, "summary.json");
    await Deno.writeTextFile(summaryPath, JSON.stringify(summary, null, 2));
    console.log(JSON.stringify({ summaryPath, ...summary }, null, 2));
    if (!ok) {
      Deno.exit(1);
    }
  } finally {
    await Promise.allSettled([
      baselineBrowser.close(),
      sequentialBrowser.close(),
      emergentBrowser.close(),
    ]);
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
    repoRoot: emergentRepoRoot,
    skill,
    skillFile,
  });
  assertEmergentSkillFileExists(skillFilePath);

  return { skillFilePath };
}

await main();
