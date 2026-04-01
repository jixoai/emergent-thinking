import { CliError } from "./errors.js";

type OptionValue = boolean | string | string[];

export type ParsedCliArgs = {
  commandPath: string[];
  cwd: string | undefined;
  options: Record<string, OptionValue>;
  pretty: boolean;
  version: boolean;
};

export function parseCliArgs(argv: string[]): ParsedCliArgs {
  const options: Record<string, OptionValue> = {};
  const positionals: string[] = [];

  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (token === undefined) {
      break;
    }

    if (!token.startsWith("--")) {
      positionals.push(token);
      continue;
    }

    const trimmed = token.slice(2);
    const separator = trimmed.indexOf("=");
    if (separator >= 0) {
      const key = trimmed.slice(0, separator);
      const value = trimmed.slice(separator + 1);
      assignOption(options, key, value);
      continue;
    }

    const next = argv[index + 1];
    if (next !== undefined && !next.startsWith("--")) {
      assignOption(options, trimmed, next);
      index += 1;
      continue;
    }

    assignOption(options, trimmed, true);
  }

  const pretty = getBooleanOption(options, "pretty");
  const version = getBooleanOption(options, "version");
  const cwd = getStringOption(options, "cwd");
  const help = getBooleanOption(options, "help");
  const commandPath = help ? [...positionals, "--help"] : positionals;

  return { commandPath, cwd, options, pretty, version };
}

function assignOption(
  options: Record<string, OptionValue>,
  key: string,
  value: boolean | string,
) {
  const current = options[key];
  if (current === undefined) {
    options[key] = value;
    return;
  }

  if (Array.isArray(current)) {
    current.push(String(value));
    return;
  }

  options[key] = [String(current), String(value)];
}

export function getBooleanOption(
  options: Record<string, OptionValue>,
  key: string,
) {
  const value = options[key];
  if (value === undefined) {
    return false;
  }

  if (typeof value === "boolean") {
    return value;
  }

  if (Array.isArray(value)) {
    return value.some((item) => item === "true");
  }

  return value === "true";
}

export function getRequiredStringOption(
  options: Record<string, OptionValue>,
  key: string,
) {
  const value = getStringOption(options, key);
  if (value === undefined) {
    throw new CliError("MISSING_OPTION", `Missing required option --${key}`);
  }
  return value;
}

export function getStringArrayOption(
  options: Record<string, OptionValue>,
  key: string,
) {
  const value = options[key];
  if (value === undefined) {
    return [];
  }

  if (Array.isArray(value)) {
    return value;
  }

  if (typeof value === "boolean") {
    throw new CliError(
      "INVALID_OPTION",
      `Option --${key} must have a string value`,
    );
  }

  return [value];
}

export function getStringOption(
  options: Record<string, OptionValue>,
  key: string,
) {
  const value = options[key];
  if (value === undefined) {
    return undefined;
  }

  if (Array.isArray(value)) {
    return value.at(-1);
  }

  if (typeof value === "boolean") {
    throw new CliError(
      "INVALID_OPTION",
      `Option --${key} must have a string value`,
    );
  }

  return value;
}
