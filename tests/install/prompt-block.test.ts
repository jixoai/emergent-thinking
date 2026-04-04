import { describe, expect, it } from "vitest";

import {
  hasManagedPromptBlock,
  upsertManagedPromptBlock,
} from "../../src/install/prompt-block.js";
import { renderGlobalPromptBlock } from "../../src/install/templates.js";

describe("managed prompt block", () => {
  it("inserts the wrapper into an empty file", () => {
    const block = renderGlobalPromptBlock();
    const next = upsertManagedPromptBlock("", block);

    expect(next).toContain("<emergent-thinking>");
    expect(hasManagedPromptBlock(next)).toBe(true);
  });

  it("updates the wrapper idempotently without duplicating it", () => {
    const block = renderGlobalPromptBlock();
    const first = upsertManagedPromptBlock("before\n", block);
    const second = upsertManagedPromptBlock(first, block);

    expect(second.match(/<emergent-thinking>/g)).toHaveLength(1);
    expect(second).toContain("before");
  });
});
