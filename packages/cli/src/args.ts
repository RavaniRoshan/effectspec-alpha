export interface ParsedArgs {
  command: string;
  positionals: string[];
  flags: Record<string, string | boolean>;
}

export function parseArgs(argv: string[]): ParsedArgs {
  const [command = "help", ...rest] = argv;
  const positionals: string[] = [];
  const flags: Record<string, string | boolean> = {};
  for (let index = 0; index < rest.length; index += 1) {
    const token = rest[index] as string;
    if (token.startsWith("--")) {
      const withoutPrefix = token.slice(2);
      const equals = withoutPrefix.indexOf("=");
      if (equals !== -1) {
        flags[withoutPrefix.slice(0, equals)] = withoutPrefix.slice(equals + 1);
        continue;
      }
      const next = rest[index + 1];
      if (next !== undefined && !next.startsWith("--")) {
        flags[withoutPrefix] = next;
        index += 1;
      } else {
        flags[withoutPrefix] = true;
      }
      continue;
    }
    positionals.push(token);
  }
  return { command, positionals, flags };
}

export function flagString(parsed: ParsedArgs, name: string): string | undefined {
  const value = parsed.flags[name];
  return typeof value === "string" ? value : undefined;
}

export function flagBoolean(parsed: ParsedArgs, name: string): boolean {
  return parsed.flags[name] === true;
}

export function requireFlag(parsed: ParsedArgs, name: string): string {
  const value = flagString(parsed, name);
  if (!value) throw new Error(`missing required --${name}`);
  return value;
}

export function flagInt(parsed: ParsedArgs, name: string, fallback?: number): number {
  const raw = flagString(parsed, name);
  if (raw === undefined) {
    if (fallback === undefined) throw new Error(`missing required --${name}`);
    return fallback;
  }
  const value = Number(raw);
  if (!Number.isInteger(value)) throw new Error(`--${name} must be an integer`);
  return value;
}
