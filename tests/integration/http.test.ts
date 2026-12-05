import { request } from "node:http";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { FixtureService, startFixtureHttpServer, type FixtureHttpServer } from "@effectspec/fixtures";
import { FixtureClient } from "@effectspec/runner";

let server: FixtureHttpServer;
let client: FixtureClient;

beforeAll(async () => {
  server = await startFixtureHttpServer(new FixtureService("refund", "safe-v2"));
  client = new FixtureClient({
    url: server.url,
    controlToken: server.controlToken,
    operationId: server.service.operationId,
  });
});

afterAll(async () => {
  await server.close();
});

const input = {
  intentId: "http-intent",
  key: "http-key",
  target: "account-http",
  payload: { amountCents: 1234 },
};

describe("HTTP fixture", () => {
  it("discovers actual tool metadata over loopback", async () => {
    const discovery = await client.discover();
    expect(discovery.operationId).toBe("issue_refund");
    expect(discovery.protocol).toBe("http");
    expect(discovery.declaredAnnotations.idempotent).toBe(true);
  });

  it("performs a real write and reads the effect", async () => {
    await client.reset("http-ns");
    const write = await client.write("http-ns", input);
    expect(write.transport).toBe("response");
    expect(write.status).toBe(200);
    await client.advance("http-ns", 2);
    const read = await client.read("http-ns", input.intentId, 2);
    expect(read.found).toBe(true);
    expect(read.payloadDigest).toBe(write.body?.payloadDigest);
  });

  it("distinguishes lost response from service rejection", async () => {
    await client.reset("http-lost");
    const write = await client.write("http-lost", {
      ...input,
      intentId: "lost-intent",
      fault: { mode: "lost_after_commit", readLagTicks: 0 },
    });
    expect(write.transport).toBe("lost");
    const ledger = await client.ledger("http-lost");
    expect(ledger).toHaveLength(1);
    const read = await client.read("http-lost", "lost-intent", 0);
    expect(read.found).toBe(true);
  });

  it("leaves no effect for a pre-commit timeout", async () => {
    await client.reset("http-absent");
    await client.write("http-absent", {
      ...input,
      intentId: "absent-intent",
      fault: { mode: "timeout_no_commit" },
    });
    expect(await client.ledger("http-absent")).toHaveLength(0);
  });

  it("applies a late commit after advancing logical time", async () => {
    await client.reset("http-late");
    await client.write("http-late", {
      ...input,
      intentId: "late-intent",
      fault: { mode: "late_commit", lateTicks: 5, readLagTicks: 0 },
    });
    expect(await client.ledger("http-late")).toHaveLength(0);
    await client.advance("http-late", 5);
    expect(await client.ledger("http-late")).toHaveLength(1);
  });

  it("requires the control token for private control routes", async () => {
    const response = await fetch(`${server.url}/__control/reset`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ namespace: "nope" }),
    });
    expect(response.status).toBe(403);
  });

  it("rejects a non-loopback Host header", async () => {
    const status = await new Promise<number>((resolve, reject) => {
      const req = request(
        {
          host: "127.0.0.1",
          port: server.port,
          path: "/openapi.json",
          method: "GET",
          headers: { host: "evil.example" },
        },
        (res) => {
          res.resume();
          resolve(res.statusCode ?? 0);
        },
      );
      req.on("error", reject);
      req.end();
    });
    expect(status).toBe(403);
  });

  it("refuses an oversized write without committing", async () => {
    await client.reset("http-large");
    const oversized = "x".repeat(1024 * 1024 + 10);
    await new Promise<void>((resolve) => {
      const req = request(
        {
          host: "127.0.0.1",
          port: server.port,
          path: "/v1/issue_refund",
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-effectspec-namespace": "http-large",
            "content-length": Buffer.byteLength(oversized),
          },
        },
        (res) => {
          res.resume();
          resolve();
        },
      );
      req.on("error", () => resolve());
      req.end(oversized);
    });
    expect(await client.ledger("http-large")).toHaveLength(0);
  });
});
