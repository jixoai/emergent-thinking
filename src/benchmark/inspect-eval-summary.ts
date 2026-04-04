import { z } from "zod";

export const inspectEvalVariantSchema = z.enum([
  "baseline",
  "sequential",
  "emergent",
  "emergent_compact",
]);
export type InspectEvalVariant = z.infer<typeof inspectEvalVariantSchema>;
export type InspectEvalParetoVerdict =
  | "dominates"
  | "equivalent"
  | "tradeoff"
  | "wins-on-score"
  | "wins-on-tokens";

const inspectEvalScoreSchema = z.object({
  answer: z.string().optional(),
  explanation: z.string().optional(),
  value: z.number(),
});

const inspectEvalSummarySchema = z.object({
  id: z.string(),
  model_usage: z.record(z.string(), z.object({
    input_tokens: z.number().optional(),
    output_tokens: z.number().optional(),
    total_tokens: z.number().optional(),
  }).passthrough()).default({}),
  scores: z.object({
    exact_next_move: inspectEvalScoreSchema,
  }),
});

const inspectEvalHeaderSchema = z.object({
  eval: z.object({
    created: z.string(),
    dataset: z.object({
      samples: z.number().int().nonnegative(),
    }),
    model: z.string(),
    task: z.string(),
  }),
});

export type InspectEvalFailure = {
  actual?: string;
  expectedScore: 1;
  explanation: string;
  id: string;
};

export type InspectEvalRun = {
  correctCount: number;
  createdAt: string;
  failures: InspectEvalFailure[];
  filePath: string;
  model: string;
  sampleCount: number;
  score: number;
  tokenUsage: {
    input: number;
    output: number;
    total: number;
  };
  variant: InspectEvalVariant;
};

export type InspectEvalModelSummary = {
  compactCandidate?: {
    comparison: InspectEvalVariantComparison;
    regressions: string[];
    wins: string[];
  };
  comparisons: InspectEvalVariantComparison[];
  deltas: {
    emergentVsBaseline?: number;
    emergentVsSequential?: number;
    sequentialVsBaseline?: number;
  };
  emergentWins: string[];
  model: string;
  runs: InspectEvalRun[];
  stubbornFailures: string[];
  variantTokenTotals: Partial<Record<InspectEvalVariant, number>>;
  variantScores: Partial<Record<InspectEvalVariant, number>>;
};

export type InspectEvalVariantComparison = {
  candidate: InspectEvalVariant;
  reference: InspectEvalVariant;
  scoreDelta: number;
  tokenDelta: number;
  verdict: InspectEvalParetoVerdict;
};

type InspectEvalHeader = z.infer<typeof inspectEvalHeaderSchema>;
type InspectEvalSummary = z.infer<typeof inspectEvalSummarySchema>;

const variantOrder: InspectEvalVariant[] = [
  "baseline",
  "sequential",
  "emergent",
  "emergent_compact",
];

export function parseInspectEvalHeader(text: string) {
  return inspectEvalHeaderSchema.parse(JSON.parse(text)) satisfies InspectEvalHeader;
}

export function parseInspectEvalSummaries(text: string) {
  return z.array(inspectEvalSummarySchema).parse(JSON.parse(text)) satisfies InspectEvalSummary[];
}

export function buildInspectEvalRun(input: {
  filePath: string;
  header: InspectEvalHeader;
  summaries: InspectEvalSummary[];
}): InspectEvalRun {
  const variant = inferInspectEvalVariant(input.header.eval.task);
  const failures = input.summaries
    .filter((summary) => summary.scores.exact_next_move.value !== 1)
    .map((summary) => {
      const failure: InspectEvalFailure = {
        expectedScore: 1,
        explanation: summary.scores.exact_next_move.explanation ?? "Unknown mismatch",
        id: summary.id,
      };
      if (summary.scores.exact_next_move.answer !== undefined) {
        failure.actual = summary.scores.exact_next_move.answer;
      }
      return failure;
    });
  const sampleCount = input.header.eval.dataset.samples || input.summaries.length;
  const correctCount = sampleCount - failures.length;

  return {
    correctCount,
    createdAt: input.header.eval.created,
    failures,
    filePath: input.filePath,
    model: input.header.eval.model,
    sampleCount,
    score: sampleCount === 0 ? 0 : correctCount / sampleCount,
    tokenUsage: collectTokenUsage(input.summaries),
    variant,
  };
}

export function pickLatestInspectEvalRuns(runs: InspectEvalRun[]) {
  const latest = new Map<string, InspectEvalRun>();

  for (const run of runs) {
    const key = `${run.model}::${run.variant}`;
    const previous = latest.get(key);
    if (previous === undefined || run.createdAt > previous.createdAt) {
      latest.set(key, run);
    }
  }

  return [...latest.values()].sort(compareRuns);
}

export function summarizeInspectEvalRuns(runs: InspectEvalRun[]): InspectEvalModelSummary[] {
  const byModel = new Map<string, InspectEvalRun[]>();

  for (const run of runs) {
    const group = byModel.get(run.model);
    if (group === undefined) {
      byModel.set(run.model, [run]);
      continue;
    }
    group.push(run);
  }

  return [...byModel.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([model, modelRuns]) => summarizeModelRuns(model, modelRuns));
}

export function inferInspectEvalVariant(taskName: string): InspectEvalVariant {
  const match = taskName.match(/^protocol_micro_(baseline|sequential|emergent|emergent_compact)$/u);
  if (match === null) {
    throw new Error(`Unsupported inspect eval task: ${taskName}`);
  }
  return inspectEvalVariantSchema.parse(match[1]);
}

function summarizeModelRuns(model: string, runs: InspectEvalRun[]): InspectEvalModelSummary {
  const orderedRuns = [...runs].sort(compareRuns);
  const variantMap = new Map(orderedRuns.map((run) => [run.variant, run]));

  const baseline = variantMap.get("baseline");
  const sequential = variantMap.get("sequential");
  const emergent = variantMap.get("emergent");
  const emergentCompact = variantMap.get("emergent_compact");
  const variantScores = Object.fromEntries(
    orderedRuns.map((run) => [run.variant, Number(run.score.toFixed(3))]),
  ) as Partial<Record<InspectEvalVariant, number>>;
  const variantTokenTotals = Object.fromEntries(
    orderedRuns.map((run) => [run.variant, run.tokenUsage.total]),
  ) as Partial<Record<InspectEvalVariant, number>>;
  const comparisons = collectComparisons(orderedRuns);
  const compactCandidate = summarizeCompactCandidate(emergent, emergentCompact);

  return {
    ...(compactCandidate === undefined ? {} : { compactCandidate }),
    comparisons,
    deltas: compactDeltas({
      emergentVsBaseline: delta(emergent?.score, baseline?.score),
      emergentVsSequential: delta(emergent?.score, sequential?.score),
      sequentialVsBaseline: delta(sequential?.score, baseline?.score),
    }),
    emergentWins: collectEmergentWins(baseline, sequential, emergent),
    model,
    runs: orderedRuns,
    stubbornFailures: collectSharedFailures(baseline, sequential, emergent),
    variantTokenTotals,
    variantScores,
  };
}

function collectEmergentWins(
  baseline: InspectEvalRun | undefined,
  sequential: InspectEvalRun | undefined,
  emergent: InspectEvalRun | undefined,
) {
  if (emergent === undefined) {
    return [];
  }

  const baselineFailures = new Set((baseline?.failures ?? []).map((failure) => failure.id));
  const sequentialFailures = new Set((sequential?.failures ?? []).map((failure) => failure.id));
  const emergentFailures = new Set(emergent.failures.map((failure) => failure.id));

  return [...new Set([...baselineFailures, ...sequentialFailures])]
    .filter((id) => !emergentFailures.has(id))
    .sort((left, right) => left.localeCompare(right));
}

function collectSharedFailures(
  baseline: InspectEvalRun | undefined,
  sequential: InspectEvalRun | undefined,
  emergent: InspectEvalRun | undefined,
) {
  if (baseline === undefined || sequential === undefined || emergent === undefined) {
    return [];
  }

  const baselineFailures = new Set(baseline.failures.map((failure) => failure.id));
  const sequentialFailures = new Set(sequential.failures.map((failure) => failure.id));
  const emergentFailures = new Set(emergent.failures.map((failure) => failure.id));

  return [...baselineFailures]
    .filter((id) => sequentialFailures.has(id) && emergentFailures.has(id))
    .sort((left, right) => left.localeCompare(right));
}

function collectTokenUsage(summaries: InspectEvalSummary[]) {
  return summaries.reduce(
    (usage, summary) => {
      const modelUsage = Object.values(summary.model_usage)[0];
      if (modelUsage === undefined) {
        return usage;
      }

      usage.input += modelUsage.input_tokens ?? 0;
      usage.output += modelUsage.output_tokens ?? 0;
      usage.total += modelUsage.total_tokens ?? 0;
      return usage;
    },
    { input: 0, output: 0, total: 0 },
  );
}

function collectComparisons(runs: InspectEvalRun[]) {
  const comparisons: InspectEvalVariantComparison[] = [];

  for (let index = 0; index < runs.length; index += 1) {
    const candidate = runs[index]!;
    for (let compareIndex = 0; compareIndex < runs.length; compareIndex += 1) {
      if (index === compareIndex) {
        continue;
      }
      const reference = runs[compareIndex]!;
      comparisons.push({
        candidate: candidate.variant,
        reference: reference.variant,
        scoreDelta: Number((candidate.score - reference.score).toFixed(3)),
        tokenDelta: candidate.tokenUsage.total - reference.tokenUsage.total,
        verdict: classifyPareto(
          candidate.score - reference.score,
          candidate.tokenUsage.total - reference.tokenUsage.total,
        ),
      });
    }
  }

  return comparisons.sort((left, right) => {
    if (left.candidate !== right.candidate) {
      return variantOrder.indexOf(left.candidate) - variantOrder.indexOf(right.candidate);
    }
    return variantOrder.indexOf(left.reference) - variantOrder.indexOf(right.reference);
  });
}

function summarizeCompactCandidate(
  emergent: InspectEvalRun | undefined,
  emergentCompact: InspectEvalRun | undefined,
) {
  if (emergent === undefined || emergentCompact === undefined) {
    return undefined;
  }

  const emergentFailures = new Set(emergent.failures.map((failure) => failure.id));
  const compactFailures = new Set(emergentCompact.failures.map((failure) => failure.id));

  return {
    comparison: {
      candidate: "emergent_compact" as const,
      reference: "emergent" as const,
      scoreDelta: Number((emergentCompact.score - emergent.score).toFixed(3)),
      tokenDelta: emergentCompact.tokenUsage.total - emergent.tokenUsage.total,
      verdict: classifyPareto(
        emergentCompact.score - emergent.score,
        emergentCompact.tokenUsage.total - emergent.tokenUsage.total,
      ),
    },
    regressions: [...compactFailures].filter((id) => emergentFailures.has(id) === false).sort((left, right) =>
      left.localeCompare(right)
    ),
    wins: [...emergentFailures].filter((id) => compactFailures.has(id) === false).sort((left, right) =>
      left.localeCompare(right)
    ),
  };
}

function delta(left: number | undefined, right: number | undefined) {
  return left === undefined || right === undefined ? undefined : Number((left - right).toFixed(3));
}

function classifyPareto(scoreDelta: number, tokenDelta: number): InspectEvalParetoVerdict {
  if (scoreDelta === 0 && tokenDelta === 0) {
    return "equivalent";
  }
  if (scoreDelta >= 0 && tokenDelta <= 0) {
    return "dominates";
  }
  if (scoreDelta > 0 && tokenDelta > 0) {
    return "wins-on-score";
  }
  if (scoreDelta < 0 && tokenDelta < 0) {
    return "wins-on-tokens";
  }
  return "tradeoff";
}

function compactDeltas(input: {
  emergentVsBaseline: number | undefined;
  emergentVsSequential: number | undefined;
  sequentialVsBaseline: number | undefined;
}) {
  const output: InspectEvalModelSummary["deltas"] = {};
  if (input.emergentVsBaseline !== undefined) {
    output.emergentVsBaseline = input.emergentVsBaseline;
  }
  if (input.emergentVsSequential !== undefined) {
    output.emergentVsSequential = input.emergentVsSequential;
  }
  if (input.sequentialVsBaseline !== undefined) {
    output.sequentialVsBaseline = input.sequentialVsBaseline;
  }
  return output;
}

function compareRuns(left: InspectEvalRun, right: InspectEvalRun) {
  if (left.model !== right.model) {
    return left.model.localeCompare(right.model);
  }
  return variantOrder.indexOf(left.variant) - variantOrder.indexOf(right.variant);
}
