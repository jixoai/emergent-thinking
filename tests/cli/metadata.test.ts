import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
  createGitWorkspace,
  invokeCli,
  packageRoot,
  requireCliData,
  requireJsonArray,
  requireString,
} from "../helpers.js";

describe("cli metadata", () => {
  it("reports the package version from package.json", async () => {
    const packageJson = JSON.parse(
      await readFile(join(packageRoot, "package.json"), "utf8"),
    ) as { version?: unknown };

    const result = await invokeCli(["--version"], {
      cwd: packageRoot,
    });

    expect(result.exitCode).toBe(0);
    const data = requireCliData(result.stdoutJson);
    expect(data).toMatchObject({
      version: packageJson.version,
    });
  });

  it("exposes protocol metadata in JSON help mode", async () => {
    const result = await invokeCli(["--help", "--json"], {
      cwd: packageRoot,
    });

    expect(result.exitCode).toBe(0);
    const data = requireCliData(result.stdoutJson);
    const protocol = requireJsonArray(data.protocol);
    expect(protocol.length).toBeGreaterThan(10);
  });

  it("includes the package version in error envelopes", async () => {
    const packageJson = JSON.parse(
      await readFile(join(packageRoot, "package.json"), "utf8"),
    ) as { version?: unknown };

    const result = await invokeCli(["board", "judge"], {
      cwd: packageRoot,
    });

    expect(result.exitCode).toBe(1);
    expect(result.stderrJson).toMatchObject({
      ok: false,
      version: packageJson.version,
    });
  });

  it("defaults compact to plain text and supports structured JSON mode", async () => {
    const workspace = await createGitWorkspace();
    try {
      const create = await invokeCli(["board", "create", "-s", "codex/meta"], {
        cwd: workspace.cwd,
      });
      expect(create.exitCode).toBe(0);

      const atom = await invokeCli(
        ['["atom","upsert","codex/meta","@tip","goal/meta","goal",":Validate compact defaults."]'],
        {
          cwd: workspace.cwd,
        },
      );
      expect(atom.exitCode).toBe(0);

      const textCompact = await invokeCli(["compact", "-s", "codex/meta"], {
        cwd: workspace.cwd,
      });
      const jsonCompact = await invokeCli(
        ['{"cmd":"compact","s":"codex/meta"}'],
        { cwd: workspace.cwd },
      );

      expect(textCompact.exitCode).toBe(0);
      expect(textCompact.stdoutJson).toBeUndefined();
      expect(textCompact.stdoutText).toContain("# Attention Compact");
      expect(textCompact.stdoutText).toContain("## Responses");

      const compactData = requireCliData(jsonCompact.stdoutJson);
      expect(requireString(compactData.compact)).toContain("# Attention Compact");
      expect(requireString(compactData.mode)).toBe("state");
      expect(requireString(compactData.artifactPath)).toBe("$ARTIFACTS/latest-state.md");
    } finally {
      await workspace.cleanup();
    }
  });
});
