import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { compareContracts, hasRegression } from "@effectspec/domain";
import { runSuite, verifyManifest } from "@effectspec/runner";

const tempDirs: string[] = [];

async function tempDir(): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "effectspec-suite-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })));
});

describe("scenario suite and contract export", () => {
  it("verifies the safe variant and writes a valid manifest", async () => {
    const outDir = await tempDir();
    const result = await runSuite({ fixture: "refund", variant: "safe-v2", seed: 5, outDir });
    expect(result.report.runStatus).toBe("completed");
    expect(result.report.claims.find((claim) => claim.claimId === "C01")?.observedStatus).toBe(
      "verified_in_scope",
    );
    expect(result.report.claims.find((claim) => claim.claimId === "C05")?.observedStatus).toBe(
      "verified_in_scope",
    );
    const verification = await verifyManifest(result.dir);
    expect(verification.ok).toBe(true);
  });

  it("fails the false idempotency claims on the unsafe variant", async () => {
    const outDir = await tempDir();
    const result = await runSuite({ fixture: "refund", variant: "unsafe-v1", seed: 5, outDir });
    expect(result.report.claims.find((claim) => claim.claimId === "C01")?.observedStatus).toBe(
      "failed",
    );
    expect(result.report.claims.find((claim) => claim.claimId === "C05")?.observedStatus).toBe(
      "failed",
    );
    expect(result.report.claims.find((claim) => claim.claimId === "C03")?.observedStatus).toBe(
      "verified_in_scope",
    );
  });

  it("detects a deliberate retry regression between versions", async () => {
    const outDir = await tempDir();
    const safe = await runSuite({ fixture: "refund", variant: "safe-v2", seed: 5, outDir });
    const regressed = await runSuite({
      fixture: "refund",
      variant: "regressed-v3",
      seed: 5,
      outDir,
    });
    const comparison = compareContracts(safe.contract, regressed.contract);
    expect(comparison.comparability).toBe("comparable");
    expect(
      comparison.claimChanges.find((change) => change.claimId === "C01")?.transition,
    ).toBe("regression");
    expect(hasRegression(comparison)).toBe(true);
  });

  it("keeps the same logical digest for a repeated seed", async () => {
    const outDir = await tempDir();
    const result = await runSuite({ fixture: "ticket", variant: "safe-v2", seed: 9, outDir });
    const f01 = result.report.scenarios.find((scenario) => scenario.id === "F01");
    const f01r = result.report.scenarios.find((scenario) => scenario.id === "F01R");
    expect(f01?.normalizedDigest).toBe(f01r?.normalizedDigest);
    expect(
      f01r?.predicateResults.find((entry) => entry.predicate === "repeatability_digest_equal")?.ok,
    ).toBe(true);
  });
});
