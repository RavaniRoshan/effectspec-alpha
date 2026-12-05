import { describe, expect, it } from "vitest";
import { aggregateContracts } from "@effectspec/runner";
import { makeContract, makeScope } from "../helpers.js";

function calibration(statuses: Record<string, "verified_in_scope" | "failed" | "unknown">, seed: number) {
  return makeContract(statuses, { scope: makeScope({ evidenceSeeds: [seed] }) });
}

describe("calibration contract aggregation", () => {
  it("keeps a claim verified only when every seed verifies it", () => {
    const aggregate = aggregateContracts([
      calibration({ C01: "verified_in_scope" }, 1),
      calibration({ C01: "verified_in_scope" }, 2),
    ]);
    const claim = aggregate.claims.find((entry) => entry.claimId === "C01");
    expect(claim?.observedStatus).toBe("verified_in_scope");
    expect(aggregate.scope.evidenceSeeds).toEqual([1, 2]);
  });

  it("fails a claim when any seed has a counterexample", () => {
    const failed = calibration({ C01: "failed" }, 2);
    failed.claims[0]!.counterexampleRefs = ["F01:at_most_one_effect"];
    const aggregate = aggregateContracts([
      calibration({ C01: "verified_in_scope" }, 1),
      failed,
    ]);
    const claim = aggregate.claims.find((entry) => entry.claimId === "C01");
    expect(claim?.observedStatus).toBe("failed");
    expect(claim?.counterexampleRefs).toEqual(["F01:at_most_one_effect"]);
  });

  it("keeps a claim unknown when any seed is unknown", () => {
    const unknown = calibration({ C03: "unknown" }, 1);
    unknown.claims[0]!.unknownReasons = ["incomplete"];
    const aggregate = aggregateContracts([
      unknown,
      calibration({ C03: "verified_in_scope" }, 2),
    ]);
    const claim = aggregate.claims.find((entry) => entry.claimId === "C03");
    expect(claim?.observedStatus).toBe("unknown");
    expect(claim?.unknownReasons).toEqual(["incomplete"]);
  });

  it("rejects contracts with different scopes", () => {
    expect(() =>
      aggregateContracts([
        calibration({ C01: "verified_in_scope" }, 1),
        makeContract(
          { C01: "verified_in_scope" },
          { scope: makeScope({ operationId: "book_slot", evidenceSeeds: [2] }) },
        ),
      ]),
    ).toThrow(/different scopes/);
  });

  it("produces a deterministic aggregate identity", () => {
    const first = aggregateContracts([
      calibration({ C01: "verified_in_scope" }, 1),
      calibration({ C01: "verified_in_scope" }, 2),
    ]);
    const second = aggregateContracts([
      calibration({ C01: "verified_in_scope" }, 2),
      calibration({ C01: "verified_in_scope" }, 1),
    ]);
    expect(first.contractId).toBe(second.contractId);
    expect(first.scope.evidenceSeeds).toEqual([1, 2]);
  });
});
