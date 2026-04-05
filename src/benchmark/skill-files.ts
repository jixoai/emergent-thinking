import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import process from "node:process";

const defaultRepoRoot = process.cwd();
const skillAliasPattern = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const skillDirectoryParts = ["skills", "emergent-thinking"] as const;
const skillReferencesDirectory = "references";

export type EmergentSkillSelection = {
  cwd?: string;
  repoRoot?: string;
  skill?: string;
  skillFile?: string;
};

export function getEmergentSkillDirectory(repoRoot = defaultRepoRoot) {
  return join(repoRoot, ...skillDirectoryParts);
}

export function getEmergentSkillFilePath(repoRoot = defaultRepoRoot) {
  return join(getEmergentSkillDirectory(repoRoot), "SKILL.md");
}

export function getEmergentSkillReferencePath(
  fileName: string,
  repoRoot = defaultRepoRoot,
) {
  return join(
    getEmergentSkillDirectory(repoRoot),
    skillReferencesDirectory,
    fileName,
  );
}

export function normalizeEmergentSkillAlias(skill?: string) {
  const trimmed = skill?.trim();
  if (trimmed === undefined || trimmed.length === 0 || trimmed === "default") {
    return "default" as const;
  }

  if (!skillAliasPattern.test(trimmed)) {
    throw new Error(
      `Unsupported --skill alias "${trimmed}". Use letters, digits, ".", "_" or "-".`,
    );
  }

  return trimmed;
}

export function resolveEmergentSkillFilePath(
  input: EmergentSkillSelection = {},
) {
  if (input.skill !== undefined && input.skillFile !== undefined) {
    throw new Error("Use either --skill or --skill-file, not both.");
  }

  if (input.skillFile !== undefined) {
    return resolve(input.cwd ?? defaultRepoRoot, input.skillFile);
  }

  const repoRoot = input.repoRoot ?? defaultRepoRoot;
  const alias = normalizeEmergentSkillAlias(input.skill);
  if (alias === "default") {
    return getEmergentSkillFilePath(repoRoot);
  }

  return join(getEmergentSkillDirectory(repoRoot), `SKILL.${alias}.md`);
}

export function assertEmergentSkillFileExists(path: string) {
  if (!existsSync(path)) {
    throw new Error(`Skill prompt file was not found: ${path}`);
  }
}

export function readOptionValue(
  args: string[],
  index: number,
  flag: string,
) {
  const arg = args[index];
  if (arg === undefined) {
    return undefined;
  }

  if (arg === flag) {
    const value = args[index + 1];
    if (value === undefined || value.length === 0) {
      throw new Error(`Missing value for ${flag}`);
    }
    return { nextIndex: index + 1, value };
  }

  const prefix = `${flag}=`;
  if (!arg.startsWith(prefix)) {
    return undefined;
  }

  const value = arg.slice(prefix.length);
  if (value.length === 0) {
    throw new Error(`Missing value for ${flag}`);
  }

  return { nextIndex: index, value };
}
