import { describe, expect, it } from "vitest";
import { compareContracts, hasRegression } from "@effectspec/domain";
import { makeContract, makeScope } from "../helpers.js";

describe("contract comparison", () => {
  it("detects pass to fail as a regression", () => {
    const oldContract = makeContract({ C01: "verified_in_scope" });
    const newContract = makeContract(
      { C01: "failed" },
      { scope: makeScope({ serviceVersion: "regressed-v3", schemaDigest: "schema-b" }) },
    );
    const result = compareContracts(oldContract, newContract);
    expect(result.comparability).toBe("comparable");
    expect(result.claimChanges[0]?.transition).toBe("regression");
    expect(hasRegression(result)).toBe(true);
  });

  it("detects pass to unknown as evidence loss", () => {
    const result = compareContracts(
      makeContract({ C01: "verified_in_scope" }),
      makeContract({ C01: "unknown" }),
    );
    expect(result.claimChanges[0]?.transition).toBe("evidence_loss");
    expect(hasRegression(result)).toBe(true);
  });

  it("detects unknown to pass as new evidence", () => {
    const result = compareContracts(
      makeContract({ C01: "unknown" }),
      makeContract({ C01: "verified_in_scope" }),
    );
    expect(result.claimChanges[0]?.transition).toBe("new_evidence");
  });

  it("marks changed input class as non-comparable", () => {
    const result = compareContracts(
      makeContract({ C01: "verified_in_scope" }),
      makeContract({ C01: "failed" }, { scope: makeScope({ inputClassDigest: "input-b" }) }),
    );
    expect(result.comparability).toBe("non_comparable");
    expect(result.reasons.join(" ")).toContain("inputClassDigest");
  });

  it("marks changed adapter as non-comparable", () => {
    const result = compareContracts(
      makeContract({ C01: "verified_in_scope" }),
      makeContract({ C01: "failed" }, { scope: makeScope({ adapterDigest: "adapter-b" }) }),
    );
    expect(result.comparability).toBe("non_comparable");
  });

  it("reports metadata changes without calling them regressions", () => {
    const result = compareContracts(
      makeContract({ C01: "verified_in_scope" }),
      makeContract(
        { C01: "verified_in_scope" },
        { scope: makeScope({ serviceVersion: "safe-v3", schemaDigest: "schema-c" }) },
      ),
    );
    expect(result.metadataChanges.map((change) => change.field)).toContain("serviceVersion");
    expect(result.claimChanges[0]?.transition).toBe("unchanged");
    expect(hasRegression(result)).toBe(false);
  });

  it("reports changed assumptions explicitly", () => {
    const oldContract = makeContract({ C01: "verified_in_scope" });
    const newContract = makeContract({ C01: "verified_in_scope" });
    newContract.claims[0]!.assumptions = ["different"];
    const result = compareContracts(oldContract, newContract);
    expect(result.changedAssumptions.length).toBeGreaterThan(0);
  });
});
