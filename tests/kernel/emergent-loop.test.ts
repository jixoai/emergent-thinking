import { describe, expect, it } from "vitest";

import {
  canCloseBoard,
  canStartImplementation,
  countQaEvidence,
  decideCloseLoop,
  qaPhaseProducedEvidence,
} from "../../src/benchmark/emergent-loop.js";

describe("emergent loop gates", () => {
  it("starts implementation only from a compact-ready board with no threats or line debt", () => {
    expect(
      canStartImplementation({
        compactPath: "$ARTIFACTS/latest-state.md",
        currentPositionId: "p12",
        judgePhase: "ready",
        lineDebt: 0,
        proofDebt: 4,
        threatCount: 0,
      }),
    ).toBe(true);

    expect(
      canStartImplementation({
        compactPath: "$ARTIFACTS/latest-state.md",
        currentPositionId: "p12",
        judgePhase: "ready",
        lineDebt: 1,
        proofDebt: 4,
        threatCount: 0,
      }),
    ).toBe(false);
  });

  it("allows final closure only from a compact converged board with zero remaining debt", () => {
    expect(
      canCloseBoard({
        compactPath: "$ARTIFACTS/latest-state.md",
        currentPositionId: "p29",
        judgePhase: "converged",
        lineDebt: 0,
        proofDebt: 0,
        threatCount: 0,
      }),
    ).toBe(true);

    expect(
      canCloseBoard({
        compactPath: "$ARTIFACTS/latest-state.md",
        currentPositionId: "p29",
        judgePhase: "contested",
        lineDebt: 0,
        proofDebt: 0,
        threatCount: 0,
      }),
    ).toBe(false);

    expect(
      canCloseBoard({
        compactPath: "$ARTIFACTS/latest-state.md",
        currentPositionId: "p29",
        judgePhase: "converged",
        lineDebt: 0,
        proofDebt: 1,
        threatCount: 0,
      }),
    ).toBe(false);
  });

  it("requires both board movement and explicit evidence during QA phases", () => {
    expect(
      countQaEvidence({
        acceptanceSummary: ["Board shell visible."],
        boardFeedbackApplied: ["Recorded proof for goal/pixi-rendering."],
        qaFindings: [],
      }),
    ).toBe(2);

    expect(
      qaPhaseProducedEvidence({
        acceptanceSummary: ["Board shell visible."],
        boardFeedbackApplied: ["Recorded proof for goal/pixi-rendering."],
        currentPositionId: "p22",
        previousPositionId: "p21",
        qaFindings: [],
      }),
    ).toBe(true);

    expect(
      qaPhaseProducedEvidence({
        acceptanceSummary: ["Board shell visible."],
        boardFeedbackApplied: ["Recorded proof for goal/pixi-rendering."],
        currentPositionId: "p21",
        previousPositionId: "p21",
        qaFindings: [],
      }),
    ).toBe(false);
  });

  it("loops only when revised QA is blocked and repair attempts remain", () => {
    expect(
      decideCloseLoop({
        attempt: 1,
        blockingSignals: [],
        judgePhase: "ready",
        maxAttempts: 3,
      }),
    ).toBe("fail");

    expect(
      decideCloseLoop({
        attempt: 1,
        blockingSignals: ["Pieces still missing from the Pixi board."],
        judgePhase: "ready",
        maxAttempts: 3,
      }),
    ).toBe("repair");

    expect(
      decideCloseLoop({
        attempt: 3,
        blockingSignals: ["Pieces still missing from the Pixi board."],
        judgePhase: "ready",
        maxAttempts: 3,
      }),
    ).toBe("fail");

    expect(
      decideCloseLoop({
        attempt: 1,
        blockingSignals: [],
        judgePhase: "converged",
        maxAttempts: 3,
      }),
    ).toBe("converged");
  });
});
