import { describe, expect, it } from "vitest";

import { recordProof } from "../../src/kernel/mutations.js";
import type { BoardState } from "../../src/model/position.js";

describe("proof mutation", () => {
  it("neutralizes matching finding threats when a passing proof closes the target", () => {
    const now = new Date().toISOString();
    const state: BoardState = {
      atoms: {
        "finding/risk": {
          body: "Risk found",
          createdAt: now,
          id: "finding/risk",
          kind: "finding",
          status: "active",
          tags: [],
          title: "Risk found",
          updatedAt: now,
        },
        "path/mainline": {
          body: "Implement sparse attention",
          createdAt: now,
          id: "path/mainline",
          kind: "path",
          status: "selected",
          tags: [],
          title: "Implement sparse attention",
          updatedAt: now,
        },
      },
      cells: {
        "c-threat": {
          createdAt: now,
          effect: "threatens",
          from: "finding/risk",
          id: "c-threat",
          status: "active",
          to: "path/mainline",
          updatedAt: now,
        },
      },
      line: {
        selectedPathId: "path/mainline",
      },
    };

    let atomCounter = 0;
    let cellCounter = 0;
    recordProof(state, {
      allocateAtomId: () => `a${++atomCounter}`,
      allocateCellId: () => `c${++cellCounter}`,
    }, {
      body: "Proof passed",
      proofId: "proof/pass",
      targetAtomId: "path/mainline",
      verdict: "pass",
    });

    expect(state.atoms["finding/risk"]?.status).toBe("resolved");
    expect(state.cells["c-threat"]?.status).toBe("inactive");
    expect(
      Object.values(state.cells).some(
        (cell) => cell.effect === "merges" && cell.from === "proof/pass" && cell.to === "finding/risk",
      ),
    ).toBe(true);
  });
});
