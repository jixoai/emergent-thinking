import { join, resolve, sep } from "node:path";

export type ClaudeRun = {
  code: number;
  cwd: string;
  elapsedMs: number;
  envelope: unknown;
  stderrPath: string;
  stdoutPath: string;
  timedOut: boolean;
};

export type DelegationMode = "single-agent" | "subagents";

const decoder = new TextDecoder();

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function readNumber(value: unknown) {
  return typeof value === "number" && Number.isFinite(value)
    ? value
    : undefined;
}

export function readString(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

export function readStringArray(value: unknown) {
  return Array.isArray(value) &&
    value.every((entry) => typeof entry === "string")
    ? value
    : [];
}

export function safeJsonParse(value: string) {
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return undefined;
  }

  try {
    return JSON.parse(trimmed) as unknown;
  } catch {
    return undefined;
  }
}

function parseJsonRecordText(value: string) {
  const direct = safeJsonParse(value);
  if (isRecord(direct)) {
    return direct;
  }

  const fenced = value.match(/```(?:json)?\s*([\s\S]*?)\s*```/i)?.[1];
  if (typeof fenced === "string") {
    const parsed = safeJsonParse(fenced);
    if (isRecord(parsed)) {
      return parsed;
    }
  }

  const objectSlice = value.match(/\{[\s\S]*\}/)?.[0];
  if (typeof objectSlice === "string") {
    const parsed = safeJsonParse(objectSlice);
    if (isRecord(parsed)) {
      return parsed;
    }
  }

  return undefined;
}

export async function fileExists(path: string) {
  try {
    const stat = await Deno.stat(path);
    return stat.isFile;
  } catch {
    return false;
  }
}

export function replaceTemplate(
  template: string,
  values: Record<string, string>,
) {
  return Object.entries(values).reduce(
    (text, [key, value]) => text.replaceAll(`{{${key}}}`, value),
    template,
  );
}

export function buildDelegationPromptContext(input: {
  mode: DelegationMode;
  referenceFilePath: string;
}) {
  if (input.mode === "subagents") {
    return {
      delegationMode: input.mode,
      delegationRules: [
        "- If the platform supports subagents, keep one shared board and let the main agent remain the coordinator.",
        "- Delegate only bounded implementation, validation, critique, or exploration slices.",
        "- The main agent stays responsible for line selection, proof closure, and final convergence decisions.",
      ].join("\n"),
      subagentReferenceSection: `- \`${input.referenceFilePath}\``,
      variantLabel: "emergent_subagents",
    };
  }

  return {
    delegationMode: input.mode,
    delegationRules: [
      "- Do not use subagents in this benchmark.",
      "- One main agent must keep the board coherent, perform validation, and carry the full repair loop itself.",
    ].join("\n"),
    subagentReferenceSection: "",
    variantLabel: "emergent_single_agent",
  };
}

function contentType(path: string) {
  if (path.endsWith(".css")) {
    return "text/css; charset=utf-8";
  }
  if (path.endsWith(".html")) {
    return "text/html; charset=utf-8";
  }
  if (path.endsWith(".js")) {
    return "text/javascript; charset=utf-8";
  }
  if (path.endsWith(".json")) {
    return "application/json; charset=utf-8";
  }
  if (path.endsWith(".md")) {
    return "text/markdown; charset=utf-8";
  }
  return "application/octet-stream";
}

export async function startStaticServer(root: string) {
  const normalizedRoot = resolve(root);
  const probe = Deno.listen({ hostname: "127.0.0.1", port: 0 });
  const port = (probe.addr as Deno.NetAddr).port;
  probe.close();

  const signal = new AbortController();
  Deno.serve(
    { hostname: "127.0.0.1", port, signal: signal.signal },
    async (request) => {
      const url = new URL(request.url);
      const relative = decodeURIComponent(url.pathname).replace(/^\/+/, "");
      const target = resolve(normalizedRoot, relative);
      if (
        !(
          target === normalizedRoot ||
          target.startsWith(`${normalizedRoot}${sep}`)
        )
      ) {
        return new Response("Forbidden", { status: 403 });
      }

      try {
        const stat = await Deno.stat(target);
        if (stat.isDirectory) {
          return new Response("Not Found", { status: 404 });
        }

        const body = await Deno.readFile(target);
        return new Response(body, {
          headers: { "content-type": contentType(target) },
        });
      } catch {
        return new Response("Not Found", { status: 404 });
      }
    },
  );

  return {
    baseUrl: `http://127.0.0.1:${port}`,
    close: () => signal.abort(),
  };
}

async function resolveAgentBrowserDaemonPath() {
  const output = await new Deno.Command("npm", {
    args: ["root", "-g"],
    stderr: "piped",
    stdout: "piped",
  }).output();
  const root = decoder.decode(output.stdout).trim();
  if (output.code !== 0 || root.length === 0) {
    throw new Error("Could not resolve global npm root for agent-browser.");
  }

  return join(root, "agent-browser", "dist", "daemon.js");
}

export function toAgentBrowserSession(sessionKey: string) {
  let hash = 0;
  for (const char of sessionKey) {
    hash = (hash << 5) - hash + char.charCodeAt(0);
    hash |= 0;
  }
  return `ab-${Math.abs(hash).toString(16)}`;
}

export async function startAgentBrowserDaemon(
  sessionName: string,
  probeUrl: string,
) {
  const daemonPath = await resolveAgentBrowserDaemonPath();
  const env = {
    ...Deno.env.toObject(),
    AGENT_BROWSER_SESSION: sessionName,
  };

  await new Deno.Command("zsh", {
    args: ["-lc", `nohup node '${daemonPath}' >/dev/null 2>&1 &`],
    env,
    stderr: "null",
    stdout: "null",
  }).output();

  let lastMessage = "";
  for (let attempt = 1; attempt <= 5; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, attempt * 1000));

    const probe = await new Deno.Command("agent-browser", {
      args: ["open", probeUrl],
      env,
      stderr: "piped",
      stdout: "null",
    }).output();
    if (probe.code === 0) {
      return {
        env,
        async close() {
          try {
            await new Deno.Command("agent-browser", {
              args: ["close"],
              env,
              stderr: "null",
              stdout: "null",
            }).output();
          } catch {
            // Ignore daemon shutdown races.
          }
        },
      };
    }

    lastMessage = decoder.decode(probe.stderr).trim();
  }
  throw new Error(
    `agent-browser daemon did not become ready for session "${sessionName}": ${lastMessage}`,
  );
}

export async function runClaude(input: {
  args: string[];
  cwd: string;
  env?: Record<string, string>;
  phase: string;
  timeoutMs: number;
}): Promise<ClaudeRun> {
  const startedAt = performance.now();
  const command = new Deno.Command("claude", {
    args: input.args,
    cwd: input.cwd,
    env: input.env,
    stderr: "piped",
    stdout: "piped",
  });
  const child = command.spawn();
  let timedOut = false;
  const timeoutId = setTimeout(() => {
    timedOut = true;
    try {
      child.kill("SIGKILL");
    } catch {
      // Ignore timeout kill races.
    }
  }, input.timeoutMs);
  const output = await child.output();
  clearTimeout(timeoutId);

  const stdoutText = decoder.decode(output.stdout);
  const stderrText = decoder.decode(output.stderr);
  const stdoutPath = join(input.cwd, `claude-${input.phase}-result.json`);
  const stderrPath = join(input.cwd, `claude-${input.phase}-stderr.log`);
  await Deno.writeTextFile(stdoutPath, stdoutText);
  await Deno.writeTextFile(stderrPath, stderrText);
  const elapsedMs = Math.round(performance.now() - startedAt);

  return {
    code: timedOut ? 124 : output.code,
    cwd: input.cwd,
    elapsedMs,
    envelope: safeJsonParse(stdoutText),
    stderrPath,
    stdoutPath,
    timedOut,
  };
}

export async function runCliJson(input: {
  cliPath: string;
  cwd: string;
  payload: unknown;
  repoRoot: string;
}) {
  const command = new Deno.Command("deno", {
    args: [
      "-A",
      input.cliPath,
      "--cwd",
      input.cwd,
      JSON.stringify(input.payload),
    ],
    cwd: input.repoRoot,
    stderr: "piped",
    stdout: "piped",
  });
  const output = await command.output();
  const stdoutText = decoder.decode(output.stdout).trim();
  const stderrText = decoder.decode(output.stderr).trim();
  const envelope = safeJsonParse(stdoutText) ?? safeJsonParse(stderrText);

  if (output.code !== 0) {
    throw new Error(
      `CLI failed: ${JSON.stringify({ code: output.code, cwd: input.cwd, payload: input.payload, stderr: stderrText, stdout: stdoutText })}`,
    );
  }

  if (!isRecord(envelope) || envelope.ok !== true) {
    throw new Error(`Unexpected CLI envelope: ${stdoutText || stderrText}`);
  }

  return envelope;
}

export function getStructuredOutput(envelope: unknown) {
  if (!isRecord(envelope)) {
    return undefined;
  }

  const output = envelope.structured_output;
  if (isRecord(output)) {
    return output;
  }

  const result = readString(envelope.result);
  return typeof result === "string" ? parseJsonRecordText(result) : undefined;
}

export function getCliData(value: unknown) {
  if (!isRecord(value)) {
    return undefined;
  }

  const data = value.data;
  return isRecord(data) ? data : undefined;
}
