import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import {
  assertEmergentSkillFileExists,
  getEmergentSkillDirectory,
  getEmergentSkillReferencePath,
  normalizeEmergentSkillAlias,
  readOptionValue,
  resolveEmergentSkillFilePath,
} from "../../src/benchmark/skill-files.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, "..", "..");

describe("skill file helpers", () => {
  it("resolves the default skill file inside the skill directory", () => {
    expect(resolveEmergentSkillFilePath({ repoRoot })).toBe(
      resolve(repoRoot, "skills", "emergent-thinking", "SKILL.md"),
    );
  });

  it("resolves an aliased skill file beside the default skill", () => {
    expect(resolveEmergentSkillFilePath({ repoRoot, skill: "v5" })).toBe(
      resolve(repoRoot, "skills", "emergent-thinking", "SKILL.v5.md"),
    );
  });

  it("resolves skill references inside the skill package", () => {
    expect(getEmergentSkillDirectory(repoRoot)).toBe(
      resolve(repoRoot, "skills", "emergent-thinking"),
    );
    expect(
      getEmergentSkillReferencePath("how-to-use-subagents.md", repoRoot),
    ).toBe(
      resolve(
        repoRoot,
        "skills",
        "emergent-thinking",
        "references",
        "how-to-use-subagents.md",
      ),
    );
  });

  it("rejects unsafe aliases", () => {
    expect(() => normalizeEmergentSkillAlias("../v5")).toThrow(
      /Unsupported --skill alias/,
    );
  });

  it("supports both flag styles for option parsing", () => {
    expect(readOptionValue(["--skill", "v5"], 0, "--skill")).toEqual({
      nextIndex: 1,
      value: "v5",
    });
    expect(readOptionValue(["--skill=v5"], 0, "--skill")).toEqual({
      nextIndex: 0,
      value: "v5",
    });
  });

  it("can assert the packaged default skill exists", () => {
    expect(() =>
      assertEmergentSkillFileExists(
        resolve(repoRoot, "skills", "emergent-thinking", "SKILL.md"),
      )
    ).not.toThrow();
  });
});
