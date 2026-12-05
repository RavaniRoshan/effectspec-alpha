import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { FIXTURE_DEFINITIONS } from "./operations.js";
import { FixtureService } from "./service.js";

function jsonContent(value: unknown, isError = false) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(value) }],
    ...(isError ? { isError: true } : {}),
  };
}

export function createFixtureMcpServer(service: FixtureService, namespace: string): McpServer {
  const definition = FIXTURE_DEFINITIONS[service.fixture];
  const server = new McpServer({
    name: `effectspec-${service.fixture}-fixture`,
    version: service.serviceVersion,
  });

  server.registerTool(
    "metadata",
    {
      title: "Fixture metadata",
      description: "Return the declared tool metadata for this synthetic fixture.",
      annotations: { readOnlyHint: true },
    },
    async () => jsonContent(service.discover("mcp")),
  );

  server.registerTool(
    "write",
    {
      title: definition.operationId,
      description: "Perform the synthetic write operation. Declared annotations are untrusted hints.",
      inputSchema: {
        intentId: z.string().min(1),
        key: z.string().min(1),
        target: z.string().min(1),
        payload: z.record(z.string(), z.unknown()),
      },
    },
    async (args) => {
      const result = service.write(namespace, {
        intentId: args.intentId,
        key: args.key,
        target: args.target,
        payload: args.payload as Record<string, unknown>,
      });
      if (result.kind === "destroy") {
        return jsonContent(
          {
            status: "transport_lost",
            committed: result.committed,
            effectId: result.effectId,
          },
          true,
        );
      }
      return jsonContent(result.body, result.status >= 400);
    },
  );

  server.registerTool(
    "read_outcome",
    {
      title: "read_outcome",
      description: "Read the public outcome for an intent. A negative result is not proof of absence.",
      inputSchema: { intentId: z.string().min(1) },
      annotations: { readOnlyHint: true },
    },
    async (args) => jsonContent(service.read(namespace, args.intentId).body),
  );

  return server;
}

export async function startFixtureMcpStdio(service: FixtureService, namespace: string): Promise<void> {
  const server = createFixtureMcpServer(service, namespace);
  const transport = new StdioServerTransport();
  await server.connect(transport);
}
