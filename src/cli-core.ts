import type { Readable, Writable } from "node:stream";

import { getRequiredStringOption, parseCliArgs } from "./cli-args.js";
import { handleCompact } from "./commands/compact-command.js";
import { handleContextShow } from "./commands/context-command.js";
import {
  handleSessionArchive,
  handleSessionEnsure,
  handleSessionList,
  handleSessionShow,
} from "./commands/session-command.js";
import {
  handleThoughtAppend,
  handleThoughtGet,
  handleThoughtList,
} from "./commands/thought-command.js";
import { resolveExecutionContext } from "./context.js";
import { errorData } from "./errors.js";
import { writeJson } from "./output.js";
import { getPackageVersion } from "./package-version.js";

const HELP_TEXT = `Usage:
  emergent-thinking context show
  emergent-thinking session ensure --session-key <key>
  emergent-thinking session show --session-key <key>
  emergent-thinking session list [--status active|archived] [--branch <branch>] [--actor <actor>]
  emergent-thinking session archive --session-key <key>
  emergent-thinking thought append --session-key <key> [--actor <actor>] < payload.json
  emergent-thinking thought list --session-key <key>
  emergent-thinking thought get --session-key <key> (--thought-id <id> | --thought-number <n>)
  emergent-thinking compact --session-key <key>

Global options:
  --cwd <path>      Resolve project context from another directory
  --pretty          Pretty-print JSON output
  --help            Show help
  --version         Show version`;

type RunCliOptions = {
  cwd: string;
  env: NodeJS.ProcessEnv;
  stderr: Writable;
  stdin: Readable;
  stdout: Writable;
};

export async function runCli(argv: string[], io: RunCliOptions) {
  try {
    const parsed = parseCliArgs(argv);
    if (parsed.version) {
      await writeJson(
        io.stdout,
        { ok: true, version: await getPackageVersion() },
        { pretty: parsed.pretty },
      );
      return 0;
    }

    if (parsed.commandPath.length === 0 || parsed.commandPath.includes("--help")) {
      await writeJson(io.stdout, { ok: true, help: HELP_TEXT }, { pretty: parsed.pretty });
      return 0;
    }

    const [group, command] = parsed.commandPath;
    const context = resolveExecutionContext(parsed.cwd ?? io.cwd);

    const data = await dispatchCommand({
      command,
      context,
      group,
      options: parsed.options,
      stdin: io.stdin,
    });

    await writeJson(
      io.stdout,
      {
        command: command === undefined ? group : `${group} ${command}`,
        data,
        ok: true,
      },
      { pretty: parsed.pretty },
    );
    return 0;
  } catch (error) {
    await writeJson(
      io.stderr,
      {
        error: errorData(error),
        ok: false,
      },
      { pretty: true },
    );
    return 1;
  }
}

async function dispatchCommand(input: {
  command?: string;
  context: ReturnType<typeof resolveExecutionContext>;
  group?: string;
  options: Record<string, boolean | string | string[]>;
  stdin: Readable;
}) {
  const { command, context, group, options, stdin } = input;
  if (group === "context" && command === "show") {
    return handleContextShow(context);
  }

  if (group === "session") {
    if (command === "list") {
      return handleSessionList(context, options);
    }

    const sessionKey = getRequiredStringOption(options, "session-key");
    if (command === "ensure") {
      return handleSessionEnsure(context, sessionKey, options);
    }

    if (command === "show") {
      return handleSessionShow(context, sessionKey);
    }

    if (command === "archive") {
      return handleSessionArchive(context, sessionKey);
    }
  }

  if (group === "thought") {
    const sessionKey = getRequiredStringOption(options, "session-key");
    if (command === "append") {
      return handleThoughtAppend(context, sessionKey, stdin, options);
    }

    if (command === "list") {
      return handleThoughtList(context, sessionKey);
    }

    if (command === "get") {
      return handleThoughtGet(context, sessionKey, options);
    }
  }

  if (group === "compact" && command === undefined) {
    const sessionKey = getRequiredStringOption(options, "session-key");
    return handleCompact(context, sessionKey);
  }

  throw new Error(`Unknown command: ${[group, command].filter(Boolean).join(" ")}`);
}
