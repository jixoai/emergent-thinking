import { z } from "zod";

export const CognitivePhaseSchema = z.enum([
  "OBSERVE_BUSINESS",
  "DECONSTRUCT_LAWS",
  "YANG_CONSTRUCT",
  "YIN_CRITIQUE",
  "SYNTHESIS_ELEVATE",
]);

export const ArchitecturalTargetSchema = z.enum([
  "PLATFORM_LAW",
  "ORTHOGONAL_ATOM",
  "UBIQUITOUS_LANGUAGE",
]);

export const HistoryEntrySchema = z.object({
  role: z.enum(["user", "ai"]),
  kind: z.enum(["requirement", "suggestion", "decision", "plan"]),
  content: z.string().min(1),
});

export const ThoughtAppendInputSchema = z
  .object({
    thought: z.string().min(1),
    thoughtNumber: z.coerce.number().int().min(1),
    totalThoughts: z.coerce.number().int().min(1),
    nextThoughtNeeded: z.boolean(),
    isRevision: z.boolean().optional(),
    revisesThought: z.coerce.number().int().min(1).optional(),
    branchFromThought: z.coerce.number().int().min(1).optional(),
    branchId: z.string().min(1).optional(),
    cognitivePhase: CognitivePhaseSchema,
    architecturalTarget: ArchitecturalTargetSchema,
    requiresHumanDecision: z.boolean().optional(),
    pruneBranch: z.boolean().optional(),
    netHeuristicScore: z.number().finite().optional(),
    clientRequestId: z.string().min(1).optional(),
    actor: z.string().min(1).optional(),
    historyEntry: HistoryEntrySchema.optional(),
  })
  .superRefine((value, ctx) => {
    if (value.isRevision === true && value.revisesThought === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["revisesThought"],
        message: "revisesThought is required when isRevision is true",
      });
    }
  });

export type ThoughtAppendInput = z.infer<typeof ThoughtAppendInputSchema>;

export type SessionStatus = "active" | "archived";

export type SessionMetadata = {
  actor: string | undefined;
  archivedAt: string | undefined;
  branch: string | undefined;
  createdAt: string;
  cwd: string;
  gitDir: string | undefined;
  lastThoughtAt: string | undefined;
  lastThoughtNumber: number | undefined;
  projectRoot: string;
  sessionKey: string;
  status: SessionStatus;
  tags: string[];
  thoughtCount: number;
  updatedAt: string;
};

export type ExecutionContext = {
  branch: string | undefined;
  cwd: string;
  gitDir: string | undefined;
  isGitRepo: boolean;
  projectRoot: string;
  storageRoot: string;
};

export type ThoughtRecord = {
  actor: string | undefined;
  architecturalTarget: z.infer<typeof ArchitecturalTargetSchema>;
  branchFromThought: number | undefined;
  branchId: string | undefined;
  clientRequestId: string | undefined;
  cognitivePhase: z.infer<typeof CognitivePhaseSchema>;
  createdAt: string;
  historyEntry: z.infer<typeof HistoryEntrySchema> | undefined;
  id: string;
  isRevision: boolean;
  netHeuristicScore: number | undefined;
  nextThoughtNeeded: boolean;
  pruneBranch: boolean;
  requiresHumanDecision: boolean;
  revisesThought: number | undefined;
  sessionKey: string;
  thought: string;
  thoughtNumber: number;
  totalThoughts: number;
};

export type CompactEntry =
  | { content: string; role: "user" }
  | { content: string; prefix: "决策" | "计划"; role: "ai" };
