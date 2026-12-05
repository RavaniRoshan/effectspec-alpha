import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { sha256Hex, type Report } from "@effectspec/domain";
import { verifyManifest, writeRunArtifacts } from "@effectspec/runner";
import { makeContract } from "../helpers.js";

const tempDirs: string[] = [];

async function tempDir(): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "effectspec-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })));
});

function makeReport(): { report: Report; contract: ReturnType<typeof makeContract> } {
  const contract = makeContract({ C01: "verified_in_scope" });
  const report: Report = {
    schemaVersion: "effectspec.report.v0.1",
    runId: "run-test",
    runStatus: "completed",
    scope: contract.scope,
    scenarios: [],
    claims: contract.claims,
    summary: { completed: 0, verified: 1, failed: 0, unknown: 0 },
    reproduction: ["npm run demo"],
    limitations: ["synthetic"],
    buildVersion: "0.1.0",
  };
  return { report, contract };
}

describe("run artifacts", () => {
  it("writes a manifest and verifies its own files", async () => {
    const outDir = await tempDir();
    const { report, contract } = makeReport();
    const result = await writeRunArtifacts({
      outDir,
      runId: "run-test",
      report,
      contract,
      events: ["event-1"],
      oracle: [],
    });
    const verification = await verifyManifest(result.dir);
    expect(verification.ok).toBe(true);
    expect(verification.errors).toEqual([]);
    expect(result.manifest.files.length).toBeGreaterThan(4);
  });

  it("detects a tampered artifact", async () => {
    const outDir = await tempDir();
    const { report, contract } = makeReport();
    const result = await writeRunArtifacts({
      outDir,
      runId: "run-test",
      report,
      contract,
      events: [],
      oracle: [],
    });
    await fs.writeFile(path.join(result.dir, "report.json"), "{}\n", "utf8");
    const verification = await verifyManifest(result.dir);
    expect(verification.ok).toBe(false);
    expect(verification.errors.join(" ")).toContain("hash mismatch");
  });

  it("rejects unsafe run ids", async () => {
    const outDir = await tempDir();
    const { report, contract } = makeReport();
    await expect(
      writeRunArtifacts({
        outDir,
        runId: "../escape",
        report,
        contract,
        events: [],
        oracle: [],
      }),
    ).rejects.toThrow("unsafe run id");
  });

  it("rejects a manifest that references a path outside the run", async () => {
    const dir = await tempDir();
    const manifest = {
      schemaVersion: "effectspec.manifest.v0.1",
      runId: "run-test",
      files: [{ relativePath: "../escape", sha256: "0".repeat(64), bytes: 0 }],
      logicalDigest: "digest",
      toolVersions: {},
      finalizedAt: new Date().toISOString(),
    };
    await fs.writeFile(path.join(dir, "manifest.json"), JSON.stringify(manifest), "utf8");
    const verification = await verifyManifest(dir);
    expect(verification.ok).toBe(false);
    expect(verification.errors.join(" ")).toContain("escapes root");
  });

  it("rejects a duplicate file entry", async () => {
    const dir = await tempDir();
    const content = "hello\n";
    await fs.writeFile(path.join(dir, "report.json"), content, "utf8");
    const file = { relativePath: "report.json", sha256: sha256Hex(content), bytes: Buffer.byteLength(content) };
    const manifest = {
      schemaVersion: "effectspec.manifest.v0.1",
      runId: "run-test",
      files: [file, file],
      logicalDigest: "digest",
      toolVersions: {},
      finalizedAt: new Date().toISOString(),
    };
    await fs.writeFile(path.join(dir, "manifest.json"), JSON.stringify(manifest), "utf8");
    const verification = await verifyManifest(dir);
    expect(verification.ok).toBe(false);
    expect(verification.errors.join(" ")).toContain("duplicate file");
  });

  it("reports a missing manifest", async () => {
    const dir = await tempDir();
    const verification = await verifyManifest(dir);
    expect(verification.ok).toBe(false);
  });
});
