import { describe, expect, it } from "vitest";
import { FixtureService, assertFixtureName, assertVariantName } from "@effectspec/fixtures";

const refundInput = {
  intentId: "intent-1",
  key: "key-1",
  target: "account-1",
  payload: { amountCents: 1000 },
};

describe("fixture service", () => {
  it("commits one correct effect for a normal call", () => {
    const service = new FixtureService("refund", "safe-v2");
    service.reset("ns");
    const result = service.write("ns", refundInput);
    expect(result.kind).toBe("response");
    if (result.kind === "response") expect(result.status).toBe(200);
    const effects = service.effects("ns");
    expect(effects).toHaveLength(1);
    expect(effects[0]?.delta).toBe(1000);
    expect(effects[0]?.target).toBe("account-1");
  });

  it("deduplicates the same key and payload on the safe variant", () => {
    const service = new FixtureService("refund", "safe-v2");
    service.reset("ns");
    service.write("ns", refundInput);
    const second = service.write("ns", refundInput);
    expect(service.effects("ns")).toHaveLength(1);
    if (second.kind === "response") expect(second.body.status).toBe("deduplicated");
  });

  it("rejects a conflicting payload on the safe variant", () => {
    const service = new FixtureService("refund", "safe-v2");
    service.reset("ns");
    service.write("ns", refundInput);
    const second = service.write("ns", {
      ...refundInput,
      payload: { amountCents: 2000 },
    });
    expect(service.effects("ns")).toHaveLength(1);
    expect(second.kind).toBe("response");
    if (second.kind === "response") expect(second.status).toBe(409);
  });

  it("duplicates a same-key retry on the unsafe variant", () => {
    const service = new FixtureService("refund", "unsafe-v1");
    service.reset("ns");
    service.write("ns", refundInput);
    service.write("ns", refundInput);
    expect(service.effects("ns")).toHaveLength(2);
  });

  it("treats distinct keys with the same payload as distinct intents", () => {
    const service = new FixtureService("refund", "safe-v2");
    service.reset("ns");
    service.write("ns", refundInput);
    service.write("ns", { ...refundInput, intentId: "intent-2", key: "key-2" });
    expect(service.effects("ns")).toHaveLength(2);
    expect(new Set(service.effects("ns").map((effect) => effect.correlationId)).size).toBe(2);
  });

  it("commits before destroying the response for lost_after_commit", () => {
    const service = new FixtureService("refund", "safe-v2");
    service.reset("ns");
    const result = service.write("ns", {
      ...refundInput,
      fault: { mode: "lost_after_commit", readLagTicks: 0 },
    });
    expect(result.kind).toBe("destroy");
    if (result.kind === "destroy") expect(result.committed).toBe(true);
    expect(service.effects("ns")).toHaveLength(1);
    expect(service.read("ns", "intent-1").body.found).toBe(true);
  });

  it("creates no effect for a pre-commit timeout", () => {
    const service = new FixtureService("refund", "safe-v2");
    service.reset("ns");
    const result = service.write("ns", {
      ...refundInput,
      fault: { mode: "timeout_no_commit" },
    });
    expect(result.kind).toBe("destroy");
    expect(service.effects("ns")).toHaveLength(0);
  });

  it("applies a late commit only after advancing ticks", () => {
    const service = new FixtureService("refund", "safe-v2");
    service.reset("ns");
    service.write("ns", {
      ...refundInput,
      fault: { mode: "late_commit", lateTicks: 5, readLagTicks: 0 },
    });
    expect(service.effects("ns")).toHaveLength(0);
    expect(service.pendingCount("ns")).toBe(1);
    service.advance("ns", 5);
    expect(service.effects("ns")).toHaveLength(1);
    expect(service.pendingCount("ns")).toBe(0);
  });

  it("honors a configurable read lag", () => {
    const service = new FixtureService("refund", "safe-v2");
    service.reset("ns");
    service.write("ns", {
      ...refundInput,
      fault: { mode: "lost_after_commit", readLagTicks: 3 },
    });
    expect(service.read("ns", "intent-1").body.found).toBe(false);
    service.advance("ns", 3);
    expect(service.read("ns", "intent-1").body.found).toBe(true);
  });

  it("rejects malformed payloads", () => {
    const service = new FixtureService("refund", "safe-v2");
    service.reset("ns");
    const result = service.write("ns", {
      ...refundInput,
      payload: { amountCents: -1 },
    });
    expect(result.kind).toBe("response");
    if (result.kind === "response") expect(result.status).toBe(400);
    expect(service.effects("ns")).toHaveLength(0);
  });

  it("keeps declared annotations separate from observed behavior", () => {
    const service = new FixtureService("refund", "unsafe-v1");
    const discovery = service.discover("http");
    expect(discovery.declaredAnnotations.idempotent).toBe(true);
    service.reset("ns");
    service.write("ns", refundInput);
    service.write("ns", refundInput);
    expect(service.effects("ns")).toHaveLength(2);
  });

  it("rejects unknown fixture and variant names", () => {
    expect(() => assertFixtureName("http://evil.example")).toThrow();
    expect(() => assertVariantName("production")).toThrow();
    expect(assertFixtureName("refund")).toBe("refund");
    expect(assertVariantName("safe-v2")).toBe("safe-v2");
  });
});
