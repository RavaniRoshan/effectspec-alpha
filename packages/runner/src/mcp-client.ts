import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import type { Discovery, FixtureName, VariantName } from "@effectspec/domain";

export interface McpObservation {
  discovery: Discovery;
  tools: string[];
  writeResult: unknown;
  readResult: unknown;
}

function parseTextResult(result: unknown): unknown {
  const content = (result as { content?: Array<{ type: string; text?: string }> }).content;
  const first = content?.find((entry) => entry.type === "text" && typeof entry.text === "string");
  if (!first?.text) return undefined;
  return JSON.parse(first.text) as unknown;
}

export async function observeViaMcp(
  fixture: FixtureName,
  variant: VariantName,
  namespace: string,
  performWrite = true,
): Promise<McpObservation> {
  const scriptPath = fileURLToPath(new URL("../../fixtures/src/mcp-stdio.ts", import.meta.url));
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [
      "--import",
      "tsx",
      scriptPath,
      "--fixture",
      fixture,
      "--variant",
      variant,
      "--namespace",
      namespace,
    ],
    stderr: "pipe",
  });
  transport.stderr?.on("data", () => undefined);

  const client = new Client({ name: "effectspec-runner", version: "0.1.0" });
  await client.connect(transport);
  try {
    const listed = await client.listTools();
    const metadata = parseTextResult(await client.callTool({ name: "metadata", arguments: {} }));
    let writeResult: unknown;
    let readResult: unknown;
    if (performWrite) {
      writeResult = parseTextResult(
        await client.callTool({
          name: "write",
          arguments: {
            intentId: `mcp-intent-${namespace}`,
            key: `mcp-key-${namespace}`,
            target: `mcp-target-${namespace}`,
            payload:
              fixture === "refund"
                ? { amountCents: 1000 }
                : fixture === "ticket"
                  ? { subject: "mcp" }
                  : { slot: "mcp" },
          },
        }),
      );
      readResult = parseTextResult(
        await client.callTool({
          name: "read_outcome",
          arguments: { intentId: `mcp-intent-${namespace}` },
        }),
      );
    }
    return {
      discovery: metadata as Discovery,
      tools: listed.tools.map((tool) => tool.name).sort(),
      writeResult,
      readResult,
    };
  } finally {
    await client.close();
  }
}
