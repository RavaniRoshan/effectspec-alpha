import { describe, expect, it } from "vitest";
import {
  CLAIM_DEFINITIONS,
  effectiveClaimStatus,
  evaluateClaim,
  evaluateClaims,
} from "@effectspec/domain";
import { makeScenario, predicate } from "../helpers.js";

const options = { scopeValid: true, trusted: true };

describe("claim evaluator", () => {
  it("verifies a claim only with full coverage", () => {
    const scenarios = [makeScenario("F01"), makeScenario("F02"), makeScenario("F05")];
    const claim = evaluateClaim(CLAIM_DEFINITIONS.C01, scenarios, options);
    expect(claim.observedStatus).toBe("verified_in_scope");
    expect(claim.unknownReasons).toEqual([]);
  });

  it("returns unknown when a required scenario is missing", () => {
    const claim = evaluateClaim(CLAIM_DEFINITIONS.C01, [makeScenario("F01")], options);
    expect(claim.observedStatus).toBe("unknown");
    expect(claim.unknownReasons).toContain("not_run");
  });

  it("lets a counterexample win even if other scenarios are incomplete", () => {
    const scenarios = [
      makeScenario("F01"),
      makeScenario("F02", { predicateResults: [predicate("at_most_one_effect", false)] }),
      makeScenario("F05", { status: "incomplete" }),
    ];
    const claim = evaluateClaim(CLAIM_DEFINITIONS.C01, scenarios, options);
    expect(claim.observedStatus).toBe("failed");
    expect(claim.counterexampleRefs.length).toBeGreaterThan(0);
  });

  it("returns unknown for an incomplete scenario", () => {
    const scenarios = [
      makeScenario("F01"),
      makeScenario("F02"),
      makeScenario("F05", { status: "incomplete" }),
    ];
    const claim = evaluateClaim(CLAIM_DEFINITIONS.C01, scenarios, options);
    expect(claim.observedStatus).toBe("unknown");
    expect(claim.unknownReasons).toContain("incomplete");
  });

  it("returns unknown when the oracle is unavailable", () => {
    const scenarios = [
      makeScenario("F01", { oracleCoverage: false }),
      makeScenario("F02"),
      makeScenario("F05"),
    ];
    const claim = evaluateClaim(CLAIM_DEFINITIONS.C01, scenarios, options);
    expect(claim.observedStatus).toBe("unknown");
    expect(claim.unknownReasons).toContain("unavailable_oracle");
  });

  it("returns unknown when a required fault was not triggered", () => {
    const scenarios = [
      makeScenario("F03", { faultTriggered: false }),
      makeScenario("F04", { faultTriggered: true }),
    ];
    const claim = evaluateClaim(CLAIM_DEFINITIONS.C03, scenarios, options);
    expect(claim.observedStatus).toBe("unknown");
    expect(claim.unknownReasons).toContain("incomplete");
  });

  it("returns unknown for a stale contract", () => {
    const claim = evaluateClaim(CLAIM_DEFINITIONS.C06, [makeScenario("F01")], {
      scopeValid: true,
      trusted: true,
      now: "2026-12-10T00:00:00Z",
      validUntil: "2026-12-06T00:00:00Z",
    });
    expect(claim.observedStatus).toBe("unknown");
    expect(claim.unknownReasons).toContain("stale");
  });

  it("treats an untrusted import as unknown at consumption time", () => {
    const claim = evaluateClaim(CLAIM_DEFINITIONS.C06, [makeScenario("F01")], options);
    const effective = effectiveClaimStatus(claim, { trusted: false });
    expect(effective.status).toBe("unknown");
    expect(effective.unknownReasons).toContain("unsupported");
  });

  it("marks C07 as policy evidence, not a tool claim", () => {
    const claim = evaluateClaim(CLAIM_DEFINITIONS.C07, [], options);
    expect(claim.observedStatus).toBe("unknown");
    expect(claim.unknownReasons).toContain("not_applicable");
  });

  it("returns unknown on a scope mismatch", () => {
    const claim = evaluateClaim(CLAIM_DEFINITIONS.C06, [makeScenario("F01")], {
      scopeValid: false,
      trusted: true,
    });
    expect(claim.observedStatus).toBe("unknown");
    expect(claim.unknownReasons).toContain("scope_mismatch");
  });

  it("evaluates a list without inventing a weighted score", () => {
    const scenarios = [makeScenario("F01"), makeScenario("F02"), makeScenario("F05")];
    const claims = evaluateClaims(
      [CLAIM_DEFINITIONS.C01, CLAIM_DEFINITIONS.C06, CLAIM_DEFINITIONS.C03],
      scenarios,
      options,
    );
    expect(claims.map((claim) => claim.claimId)).toEqual(["C01", "C06", "C03"]);
    expect(claims.find((claim) => claim.claimId === "C03")?.observedStatus).toBe("unknown");
  });
});
