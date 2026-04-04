import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { packageRoot, spawnCli } from "../helpers.js";

describe("process smoke", () => {
  it("runs the actual CLI entrypoint and returns a version envelope", async () => {
    const packageJson = JSON.parse(
      await readFile(join(packageRoot, "package.json"), "utf8"),
    ) as { version?: unknown };
    const result = await spawnCli(["--version"], { cwd: packageRoot });

    expect(result.code).toBe(0);
    expect(result.stdout).toContain('"ok":true');
    expect(result.stdout).toContain(`"version":"${packageJson.version}"`);
  });
});
