import { assertFixtureName, assertVariantName } from "./operations.js";
import { FixtureService } from "./service.js";
import { startFixtureMcpStdio } from "./mcp.js";

function readArg(name: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`);
  if (index === -1) return undefined;
  return process.argv[index + 1];
}

const fixture = assertFixtureName(readArg("fixture") ?? "");
const variant = assertVariantName(readArg("variant") ?? "");
const namespace = readArg("namespace");
if (!namespace) {
  process.stderr.write("missing --namespace\n");
  process.exit(2);
}

const service = new FixtureService(fixture, variant);
await startFixtureMcpStdio(service, namespace);
