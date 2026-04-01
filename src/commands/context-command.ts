import type { ExecutionContext } from "../types.js";

export function handleContextShow(context: ExecutionContext) {
  return {
    branch: context.branch ?? null,
    cwd: context.cwd,
    gitDir: context.gitDir ?? null,
    isGitRepo: context.isGitRepo,
    projectRoot: context.projectRoot,
    storageRoot: context.storageRoot,
  };
}
