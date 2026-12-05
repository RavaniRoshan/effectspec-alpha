import { randomBytes } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { z } from "zod";
import { FIXTURE_DEFINITIONS } from "./operations.js";
import { FixtureService, WriteInputSchema } from "./service.js";

const MAX_BODY_BYTES = 1024 * 1024;

const ControlResetSchema = z.object({ namespace: z.string().min(1).max(256) });
const ControlAdvanceSchema = z.object({
  namespace: z.string().min(1).max(256),
  ticks: z.number().int().nonnegative().max(10_000),
});

function isLoopbackHost(host: string | undefined): boolean {
  if (!host) return false;
  const name = host.split(":")[0]?.toLowerCase();
  return name === "127.0.0.1" || name === "localhost" || name === "[::1]";
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  const text = JSON.stringify(body);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(text),
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
  });
  res.end(text);
}

async function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error("payload_too_large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

function parseJson(text: string): unknown {
  if (text.trim().length === 0) return {};
  return JSON.parse(text) as unknown;
}

export interface FixtureHttpServer {
  service: FixtureService;
  url: string;
  port: number;
  controlToken: string;
  close(): Promise<void>;
}

export async function startFixtureHttpServer(
  service: FixtureService,
): Promise<FixtureHttpServer> {
  const controlToken = randomBytes(16).toString("hex");
  const definition = FIXTURE_DEFINITIONS[service.fixture];

  const handler = async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    try {
      if (!isLoopbackHost(req.headers.host)) {
        sendJson(res, 403, { error: "host_not_allowed" });
        return;
      }
      const url = new URL(req.url ?? "/", `http://${req.headers.host}`);

      if (url.pathname.startsWith("/__control/")) {
        if (req.headers["x-effectspec-control"] !== controlToken) {
          sendJson(res, 403, { error: "control_forbidden" });
          return;
        }
        if (req.method === "POST" && url.pathname === "/__control/reset") {
          const parsed = ControlResetSchema.safeParse(parseJson(await readBody(req)));
          if (!parsed.success) {
            sendJson(res, 400, { error: "invalid_control_input" });
            return;
          }
          service.reset(parsed.data.namespace);
          sendJson(res, 200, { ok: true });
          return;
        }
        if (req.method === "POST" && url.pathname === "/__control/advance") {
          const parsed = ControlAdvanceSchema.safeParse(parseJson(await readBody(req)));
          if (!parsed.success) {
            sendJson(res, 400, { error: "invalid_control_input" });
            return;
          }
          service.advance(parsed.data.namespace, parsed.data.ticks);
          sendJson(res, 200, { ok: true, pending: service.pendingCount(parsed.data.namespace) });
          return;
        }
        if (req.method === "GET" && url.pathname === "/__control/ledger") {
          const namespace = url.searchParams.get("namespace") ?? "";
          if (namespace.length === 0 || namespace.length > 256) {
            sendJson(res, 400, { error: "invalid_control_input" });
            return;
          }
          sendJson(res, 200, { effects: service.effects(namespace) });
          return;
        }
        if (req.method === "GET" && url.pathname === "/__control/pending") {
          const namespace = url.searchParams.get("namespace") ?? "";
          if (namespace.length === 0 || namespace.length > 256) {
            sendJson(res, 400, { error: "invalid_control_input" });
            return;
          }
          sendJson(res, 200, { pending: service.pendingCount(namespace) });
          return;
        }
        sendJson(res, 404, { error: "not_found" });
        return;
      }

      if (req.method === "GET" && url.pathname === "/openapi.json") {
        sendJson(res, 200, {
          openapi: "3.1.0",
          info: {
            title: `EffectSpec synthetic ${service.fixture} fixture`,
            version: service.serviceVersion,
          },
          paths: {
            [`/v1/${definition.operationId}`]: { post: { operationId: definition.operationId } },
            "/v1/outcomes/{intentId}": { get: { operationId: "read_outcome" } },
          },
          "x-effectspec": service.discover("http"),
        });
        return;
      }

      const namespace = req.headers["x-effectspec-namespace"];
      if (typeof namespace !== "string" || namespace.length === 0 || namespace.length > 256) {
        sendJson(res, 400, { error: "namespace_required" });
        return;
      }

      if (req.method === "POST" && url.pathname === `/v1/${definition.operationId}`) {
        let parsedJson: unknown;
        try {
          parsedJson = parseJson(await readBody(req));
        } catch (error) {
          const message = error instanceof Error ? error.message : "invalid_json";
          sendJson(res, message === "payload_too_large" ? 413 : 400, {
            error: message,
          });
          return;
        }
        const parsed = WriteInputSchema.safeParse(parsedJson);
        if (!parsed.success) {
          sendJson(res, 400, { error: "invalid_write_input" });
          return;
        }
        const result = service.write(namespace, parsed.data);
        if (result.kind === "destroy") {
          res.destroy();
          return;
        }
        sendJson(res, result.status, result.body);
        return;
      }

      if (req.method === "GET" && url.pathname.startsWith("/v1/outcomes/")) {
        const intentId = decodeURIComponent(url.pathname.slice("/v1/outcomes/".length));
        if (intentId.length === 0 || intentId.length > 128) {
          sendJson(res, 400, { error: "invalid_intent_id" });
          return;
        }
        const result = service.read(namespace, intentId);
        sendJson(res, result.status, result.body);
        return;
      }

      sendJson(res, 404, { error: "not_found" });
    } catch {
      if (!res.headersSent) sendJson(res, 500, { error: "internal_error" });
      else res.destroy();
    }
  };

  const server = createServer((req, res) => {
    void handler(req, res);
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => resolve());
  });
  const address = server.address() as AddressInfo;

  return {
    service,
    url: `http://127.0.0.1:${address.port}`,
    port: address.port,
    controlToken,
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
      }),
  };
}
