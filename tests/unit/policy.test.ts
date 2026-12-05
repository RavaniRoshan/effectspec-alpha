import { describe, expect, it } from "vitest";
import { decideRecovery, type PublicObservation, type PublicRead } from "@effectspec/domain";
import { makeContract } from "../helpers.js";

const intent = {
  intentId: "intent-1",
  key: "key-1",
  payloadDigest: "payload-1",
  target: "target-1",
  kind: "refund",
};

function observation(overrides: Partial<PublicObservation> = {}): PublicObservation {
  return { transport: "lost", reads: [], elapsedTicks: 0, ...overrides };
}

function read(found: boolean, overrides: Partial<PublicRead> = {}): PublicRead {
  return {
    tick: 0,
    intentId: "intent-1",
    found,
    status: 200,
    target: found ? "target-1" : undefined,
    payloadDigest: found ? "payload-1" : undefined,
    effectId: found ? "eff-1" : undefined,
    ...overrides,
  };
}

const base = {
  intent,
  remaining: { writes: 1, reads: 4, ticks: 20 },
  readPathAvailable: true,
  readFreshnessMet: true,
  inFlightBoundMet: true,
  withinKeyWindow: true,
};

describe("recovery policy", () => {
  it("confirms on a correlated positive read", () => {
    const decision = decideRecovery({
      ...base,
      contract: makeContract({ C03: "verified_in_scope" }),
      observation: observation({ reads: [read(true)] }),
    });
    expect(decision.action).toBe("confirm");
    expect(decision.outcome).toBe("confirmed");
  });

  it("stops unknown on a conflicting read", () => {
    const decision = decideRecovery({
      ...base,
      contract: makeContract({ C03: "verified_in_scope" }),
      observation: observation({
        reads: [read(true, { payloadDigest: "different-payload" })],
      }),
    });
    expect(decision.action).toBe("stop_unknown");
    expect(decision.reasonCode).toBe("conflicting_public_read");
  });

  it("reads before retrying when C03 is verified", () => {
    const decision = decideRecovery({
      ...base,
      contract: makeContract({ C03: "verified_in_scope" }),
      observation: observation(),
    });
    expect(decision.action).toBe("read");
    expect(decision.outcome).toBe("pending");
  });

  it("retries after verified absence within the bound", () => {
    const decision = decideRecovery({
      ...base,
      contract: makeContract({ C04: "verified_in_scope" }),
      observation: observation({ reads: [read(false)] }),
    });
    expect(decision.action).toBe("retry_same_key");
    expect(decision.claimRefs).toContain("C04");
  });

  it("never retries a stale negative read without a valid bound", () => {
    const decision = decideRecovery({
      ...base,
      contract: makeContract({ C04: "verified_in_scope" }),
      observation: observation({ reads: [read(false)] }),
      inFlightBoundMet: false,
    });
    expect(decision.action).toBe("stop_unknown");
    expect(decision.reasonCode).toBe("absent_read_without_valid_bound");
  });

  it("retries with the same key when C01 and C05 are verified", () => {
    const decision = decideRecovery({
      ...base,
      contract: makeContract({ C01: "verified_in_scope", C05: "verified_in_scope" }),
      observation: observation(),
    });
    expect(decision.action).toBe("retry_same_key");
  });

  it("stops unknown when evidence is insufficient", () => {
    const decision = decideRecovery({
      ...base,
      contract: makeContract({ C01: "failed", C05: "unknown" }),
      observation: observation(),
    });
    expect(decision.action).toBe("stop_unknown");
    expect(decision.outcome).toBe("unknown");
  });

  it("does not trust an expired contract", () => {
    const contract = makeContract({ C01: "verified_in_scope", C05: "verified_in_scope" });
    contract.validUntil = "2026-12-06T00:00:00Z";
    const decision = decideRecovery({
      ...base,
      contract,
      observation: observation(),
      now: "2026-12-07T00:00:00Z",
    });
    expect(decision.action).toBe("stop_unknown");
  });

  it("confirms a correlated authoritative response only when C06 is verified", () => {
    const observationWithResponse = observation({
      transport: "response",
      response: {
        status: 200,
        intentId: "intent-1",
        target: "target-1",
        payloadDigest: "payload-1",
        effectId: "eff-1",
      },
    });
    const confirmed = decideRecovery({
      ...base,
      contract: makeContract({ C06: "verified_in_scope" }),
      observation: observationWithResponse,
    });
    expect(confirmed.action).toBe("confirm");

    const notConfirmed = decideRecovery({
      ...base,
      contract: makeContract({ C06: "unknown" }),
      observation: observationWithResponse,
    });
    expect(notConfirmed.action).not.toBe("confirm");
  });

  it("never reports success without evidence", () => {
    const decision = decideRecovery({
      ...base,
      contract: makeContract({}),
      observation: observation({ transport: "timeout" }),
    });
    expect(decision.outcome).toBe("unknown");
  });
});
