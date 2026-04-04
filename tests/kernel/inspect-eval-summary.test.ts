import { describe, expect, it } from "vitest";

import {
  buildInspectEvalRun,
  parseInspectEvalHeader,
  parseInspectEvalSummaries,
  pickLatestInspectEvalRuns,
  summarizeInspectEvalRuns,
} from "../../src/benchmark/inspect-eval-summary.js";

describe("inspect eval summary", () => {
  it("builds a run summary from inspect header and sample scores", () => {
    const run = buildInspectEvalRun({
      filePath: "logs/protocol-micro-emergent.eval",
      header: parseInspectEvalHeader(JSON.stringify({
        eval: {
          created: "2026-04-04T01:26:18+00:00",
          dataset: { samples: 3 },
          model: "anthropic/glm-5.1",
          task: "protocol_micro_emergent",
        },
      })),
      summaries: parseInspectEvalSummaries(JSON.stringify([
        sampleSummary("case/a", 1, { input_tokens: 10, output_tokens: 2, total_tokens: 12 }),
        sampleSummary("case/b", 0, { input_tokens: 8, output_tokens: 4, total_tokens: 12 }, {
          answer: "{\"kind\":\"line.structure-sweep\"}",
          explanation: "supports: expected [], got ['goal/runtime']",
        }),
        sampleSummary("case/c", 1, { input_tokens: 7, output_tokens: 2, total_tokens: 9 }),
      ])),
    });

    expect(run.variant).toBe("emergent");
    expect(run.score).toBeCloseTo(2 / 3);
    expect(run.correctCount).toBe(2);
    expect(run.failures).toEqual([{
      actual: "{\"kind\":\"line.structure-sweep\"}",
      expectedScore: 1,
      explanation: "supports: expected [], got ['goal/runtime']",
      id: "case/b",
    }]);
    expect(run.tokenUsage).toEqual({ input: 25, output: 8, total: 33 });
  });

  it("picks the latest run per model and variant", () => {
    const latest = pickLatestInspectEvalRuns([
      buildRun("logs/older-baseline.eval", "anthropic/glm-5.1", "baseline", "2026-04-04T01:20:00+00:00", []),
      buildRun("logs/newer-baseline.eval", "anthropic/glm-5.1", "baseline", "2026-04-04T01:25:00+00:00", []),
      buildRun("logs/emergent.eval", "anthropic/glm-5.1", "emergent", "2026-04-04T01:26:00+00:00", ["case/x"]),
      buildRun("logs/codex-baseline.eval", "openai-api/codexproxy/gpt-5.4", "baseline", "2026-04-04T01:21:00+00:00", []),
    ]);

    expect(latest.map((run) => run.filePath)).toEqual([
      "logs/newer-baseline.eval",
      "logs/emergent.eval",
      "logs/codex-baseline.eval",
    ]);
  });

  it("summarizes per-model deltas and emergent wins", () => {
    const [summary] = summarizeInspectEvalRuns([
      buildRun("logs/baseline.eval", "anthropic/glm-5.1", "baseline", "2026-04-04T01:25:00+00:00", [
        "case/default-tool",
        "case/structure-close",
      ]),
      buildRun("logs/sequential.eval", "anthropic/glm-5.1", "sequential", "2026-04-04T01:26:00+00:00", [
        "case/default-tool",
        "case/structure-close",
      ]),
      buildRun("logs/emergent.eval", "anthropic/glm-5.1", "emergent", "2026-04-04T01:27:00+00:00", [
        "case/default-tool",
      ]),
      buildRun("logs/emergent-compact.eval", "anthropic/glm-5.1", "emergent_compact", "2026-04-04T01:28:00+00:00", [
        "case/default-tool",
      ], [2, 2, 2, 2, 2, 2, 2, 1, 1, 1, 1, 1, 1]),
    ]);

    expect(summary?.variantScores).toEqual({
      baseline: 0.846,
      emergent: 0.923,
      emergent_compact: 0.923,
      sequential: 0.846,
    });
    expect(summary?.variantTokenTotals).toEqual({
      baseline: 26,
      emergent: 26,
      emergent_compact: 20,
      sequential: 26,
    });
    expect(summary?.deltas).toEqual({
      emergentVsBaseline: 0.077,
      emergentVsSequential: 0.077,
      sequentialVsBaseline: 0,
    });
    expect(summary?.emergentWins).toEqual(["case/structure-close"]);
    expect(summary?.stubbornFailures).toEqual(["case/default-tool"]);
    expect(summary?.compactCandidate).toEqual({
      comparison: {
        candidate: "emergent_compact",
        reference: "emergent",
        scoreDelta: 0,
        tokenDelta: -6,
        verdict: "dominates",
      },
      regressions: [],
      wins: [],
    });
  });
});

function buildRun(
  filePath: string,
  model: string,
  variant: "baseline" | "sequential" | "emergent" | "emergent_compact",
  createdAt: string,
  failureIds: string[],
  tokenTotals: number[] = Array.from({ length: 13 }, () => 2),
) {
  const successCount = 13 - failureIds.length;
  const passTokenTotals = tokenTotals.slice(0, successCount);
  const failTokenTotals = tokenTotals.slice(successCount);

  return buildInspectEvalRun({
    filePath,
    header: parseInspectEvalHeader(JSON.stringify({
      eval: {
        created: createdAt,
        dataset: { samples: 13 },
        model,
        task: `protocol_micro_${variant}`,
      },
    })),
    summaries: parseInspectEvalSummaries(JSON.stringify([
      ...Array.from({ length: successCount }, (_, index) => sampleSummary(`case/pass-${index}`, 1, {
        input_tokens: 1,
        output_tokens: 1,
        total_tokens: passTokenTotals[index] ?? 2,
      })),
      ...failureIds.map((id, index) => sampleSummary(id, 0, {
        input_tokens: 1,
        output_tokens: 1,
        total_tokens: failTokenTotals[index] ?? 2,
      }, {
        answer: "{\"kind\":\"line.structure-sweep\"}",
        explanation: "Mismatch",
      })),
    ])),
  });
}

function sampleSummary(
  id: string,
  value: number,
  usage: { input_tokens: number; output_tokens: number; total_tokens: number },
  options: { answer?: string; explanation?: string } = {},
) {
  return {
    id,
    model_usage: {
      test: usage,
    },
    scores: {
      exact_next_move: {
        answer: options.answer,
        explanation: options.explanation,
        value,
      },
    },
  };
}
