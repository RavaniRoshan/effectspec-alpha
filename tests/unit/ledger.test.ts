import { describe, expect, it } from "vitest";
import { Ledger } from "@effectspec/fixtures";
import type { Effect } from "@effectspec/domain";

function effect(overrides: Partial<Effect> = {}): Effect {
  return {
    effectId: "eff_000001",
    operationId: "issue_refund",
    correlationId: "intent-1",
    keyHash: "key-hash",
    payloadDigest: "payload-1",
    kind: "refund",
    target: "target-1",
    delta: 1000,
    logicalTick: 0,
    requestId: "req-1",
    ...overrides,
  };
}

describe("ledger", () => {
  it("isolates namespaces", () => {
    const ledger = new Ledger();
    ledger.reset("a");
    ledger.reset("b");
    ledger.appendEffect("a", effect(), "payload-1", 0);
    expect(ledger.effectsFor("a")).toHaveLength(1);
    expect(ledger.effectsFor("b")).toHaveLength(0);
  });

  it("does not apply a pending commit before its tick", () => {
    const ledger = new Ledger();
    ledger.reset("a");
    ledger.scheduleEffect("a", effect(), "payload-1", 0, 5);
    expect(ledger.effectsFor("a")).toHaveLength(0);
    expect(ledger.pendingCount("a")).toBe(1);
    ledger.advance("a", 4);
    expect(ledger.effectsFor("a")).toHaveLength(0);
    ledger.advance("a", 1);
    expect(ledger.effectsFor("a")).toHaveLength(1);
    expect(ledger.pendingCount("a")).toBe(0);
  });

  it("hides an effect until its read lag passes", () => {
    const ledger = new Ledger();
    ledger.reset("a");
    ledger.appendEffect("a", effect(), "payload-1", 3);
    expect(ledger.findVisibleByIntent("a", "intent-1")).toBeUndefined();
    ledger.advance("a", 3);
    expect(ledger.findVisibleByIntent("a", "intent-1")?.effectId).toBe("eff_000001");
  });

  it("finds an effect by key hash", () => {
    const ledger = new Ledger();
    ledger.reset("a");
    ledger.appendEffect("a", effect(), "payload-1", 0);
    expect(ledger.findAnyByKey("a", "key-hash")?.payloadDigest).toBe("payload-1");
    expect(ledger.findAnyByKey("a", "missing")).toBeUndefined();
  });

  it("rejects negative tick advances", () => {
    const ledger = new Ledger();
    ledger.reset("a");
    expect(() => ledger.advance("a", -1)).toThrow();
  });
});
