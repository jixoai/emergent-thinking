import process from "node:process";

import { resolveInspectProvider, type LocalAgentSource } from "../src/benchmark/local-agent-provider.ts";

const evalRoot = new URL("../evals/inspect_ai/", import.meta.url);
const rawArgs = Deno.args[0] === "--" ? Deno.args.slice(1) : Deno.args;
const parsedArgs = parseScriptArgs(rawArgs);
const provider = resolveRequestedProvider(parsedArgs);

const env = {
  ...Deno.env.toObject(),
  ...provider?.env,
};

const inspectArgs = [
  "run",
  "inspect",
  "eval",
  "tasks/protocol_micro.py@protocol_micro_baseline",
  "tasks/protocol_micro.py@protocol_micro_sequential",
  "tasks/protocol_micro.py@protocol_micro_emergent",
  "tasks/protocol_micro.py@protocol_micro_emergent_compact",
  "--display",
  "plain",
  "--log-dir",
  "logs",
  ...(provider?.model === undefined || parsedArgs.forwardedArgs.includes("--model")
    ? []
    : ["--model", provider.model]),
  ...(provider?.injectModelBaseUrl === false || provider?.baseUrl === undefined || parsedArgs.forwardedArgs.includes("--model-base-url")
    ? []
    : ["--model-base-url", provider.baseUrl]),
  ...parsedArgs.forwardedArgs,
];

const command = new Deno.Command("uv", {
  args: inspectArgs,
  cwd: new URL(".", evalRoot),
  env,
  stdin: "inherit",
  stdout: "inherit",
  stderr: "inherit",
});

if (provider !== undefined) {
  const sourceLabel = provider.source === "claude"
    ? `claude${provider.profile === undefined ? "" : `:${provider.profile}`}`
    : `codex${provider.providerName === undefined ? "" : `:${provider.providerName}`}`;
  console.error(`Using inspect provider from ${sourceLabel}: ${provider.model}${provider.baseUrl === undefined ? "" : ` @ ${provider.baseUrl}`}`);
}

const result = await command.output();
if (!result.success) {
  Deno.exit(result.code);
}

type ParsedArgs = {
  claudeProfile?: string;
  forwardedArgs: string[];
  source?: LocalAgentSource;
};

function parseScriptArgs(args: string[]): ParsedArgs {
  const forwardedArgs: string[] = [];
  let source: LocalAgentSource | undefined;
  let claudeProfile: string | undefined;

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index]!;
    if (arg === "--from") {
      const value = args[index + 1];
      if (value === "claude" || value === "codex") {
        source = value;
        index += 1;
        continue;
      }
      throw new Error(`Unsupported provider source: ${value ?? "<missing>"}`);
    }
    if (arg === "--claude-profile") {
      claudeProfile = args[index + 1];
      if (claudeProfile === undefined) {
        throw new Error("--claude-profile requires a value.");
      }
      index += 1;
      continue;
    }
    forwardedArgs.push(arg);
  }

  return {
    claudeProfile,
    forwardedArgs,
    source,
  };
}

function resolveRequestedProvider(parsedArgs: ParsedArgs) {
  const source = parsedArgs.source ?? inferDefaultProviderSource(parsedArgs.forwardedArgs);
  return source === undefined
    ? undefined
    : resolveInspectProvider({
      claudeProfile: parsedArgs.claudeProfile,
      homeDir: process.env.HOME,
      source,
    });
}

function inferDefaultProviderSource(args: string[]) {
  if (args.includes("--model")) {
    return undefined;
  }
  return "codex" satisfies LocalAgentSource;
}
