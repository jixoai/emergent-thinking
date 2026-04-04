export type EmergentBoardSnapshot = {
  compactPath: string | undefined;
  currentPositionId: string | undefined;
  judgePhase: string | undefined;
  lineDebt: number;
  proofDebt: number;
  threatCount: number;
};

export type QaPhaseEvidence = {
  acceptanceSummary: readonly string[];
  boardFeedbackApplied: readonly string[];
  currentPositionId: string | undefined;
  previousPositionId: string | undefined;
  qaFindings: readonly string[];
};

export type CloseLoopDecision = "converged" | "fail" | "repair";

export function canStartImplementation(snapshot: EmergentBoardSnapshot) {
  return (
    snapshot.judgePhase === "ready" &&
    snapshot.lineDebt === 0 &&
    snapshot.threatCount === 0 &&
    typeof snapshot.compactPath === "string" &&
    snapshot.compactPath.length > 0
  );
}

export function canCloseBoard(snapshot: EmergentBoardSnapshot) {
  return (
    snapshot.judgePhase === "converged" &&
    snapshot.lineDebt === 0 &&
    snapshot.proofDebt === 0 &&
    snapshot.threatCount === 0 &&
    typeof snapshot.compactPath === "string" &&
    snapshot.compactPath.length > 0
  );
}

export function countQaEvidence(evidence: Omit<QaPhaseEvidence, "currentPositionId" | "previousPositionId">) {
  return (
    evidence.acceptanceSummary.length +
    evidence.boardFeedbackApplied.length +
    evidence.qaFindings.length
  );
}

export function qaPhaseProducedEvidence(evidence: QaPhaseEvidence) {
  return (
    evidence.currentPositionId !== undefined &&
    evidence.currentPositionId !== evidence.previousPositionId &&
    countQaEvidence(evidence) > 0
  );
}

export function decideCloseLoop(input: {
  attempt: number;
  blockingSignals: readonly string[];
  judgePhase: string | undefined;
  maxAttempts: number;
}) : CloseLoopDecision {
  if (input.judgePhase === "converged") {
    return "converged";
  }
  if (input.blockingSignals.length === 0) {
    return "fail";
  }
  if (input.attempt >= input.maxAttempts) {
    return "fail";
  }
  return "repair";
}
