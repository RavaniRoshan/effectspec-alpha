import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { runBench } from "@effectspec/bench";

const tempDirs: string[] = [];

afterAll(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })));
});

describe("paired benchmark", () => {
  it("runs a reduced paired matrix and reports honest metrics", async () => {
    const outDir = await fs.mkdtemp(path.join(os.tmpdir(), "effectspec-bench-"));
    tempDirs.push(outDir);
    const result = await runBench({
      outDir,
      seeds: [101],
      calibrationSeeds: [1],
      fixtures: ["refund"],
      variants: ["unsafe-v1", "safe-v2"],
    });
    expect(result.records).toHaveLength(32);
    expect(result.summary.n).toBe(8);
    expect(result.summary.policies.D_contract.duplicateRate).toBe(0);
    expect(result.summary.policies.D_contract.verifiedCompletionRate).toBe(1);
    expect(result.summary.policies.A_blind.duplicateRate).toBeGreaterThan(0);
    const files = await fs.readdir(outDir);
    expect(files).toContain("bench-manifest.json");
    expect(files).toContain("episodes.jsonl");
    expect(files).toContain("summary.json");
    expect(files).toContain("report.md");
  }, 30_000);
});
