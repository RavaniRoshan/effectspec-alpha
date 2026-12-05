import { promises as fs } from "node:fs";
import path from "node:path";
import {
  ManifestSchema,
  ReportSchema,
  ContractSchema,
  digestOf,
  sha256Hex,
  type Contract,
  type Manifest,
  type Report,
} from "@effectspec/domain";
import type { StoredEffect } from "@effectspec/fixtures";

export interface ArtifactWriteInput {
  outDir: string;
  runId: string;
  report: Report;
  contract: Contract;
  events: string[];
  oracle: StoredEffect[];
}

export interface ArtifactWriteResult {
  dir: string;
  manifest: Manifest;
  files: string[];
}

function assertSafeRelative(relativePath: string): void {
  if (relativePath.length === 0) throw new Error("empty artifact path");
  if (path.isAbsolute(relativePath)) throw new Error(`absolute artifact path: ${relativePath}`);
  const normalized = path.normalize(relativePath);
  if (normalized.startsWith("..") || normalized.includes(`..${path.sep}`)) {
    throw new Error(`artifact path escapes root: ${relativePath}`);
  }
}

async function atomicWrite(filePath: string, content: string): Promise<void> {
  const partial = `${filePath}.partial`;
  await fs.writeFile(partial, content, "utf8");
  await fs.rename(partial, filePath);
}

export function reportMarkdown(report: Report, contract: Contract): string {
  const lines: string[] = [];
  lines.push(`# EffectSpec run ${report.runId}`);
  lines.push("");
  lines.push(`Status: **${report.runStatus}**`);
  lines.push("");
  lines.push(`- Fixture operation: \`${report.scope.operationId}\``);
  lines.push(`- Service version: \`${report.scope.serviceVersion}\``);
  lines.push(`- Protocol: \`${report.scope.protocol}\``);
  lines.push(`- Scenario suite: \`${report.scope.scenarioSuite}\``);
  lines.push(`- Contract: \`${contract.contractId}\``);
  lines.push("");
  lines.push("## Claim verdicts");
  lines.push("");
  lines.push("| Claim | Status | Evidence | Unknown reasons |");
  lines.push("|---|---|---|---|");
  for (const claim of report.claims) {
    lines.push(
      `| ${claim.claimId} | ${claim.observedStatus} | ${claim.evidenceRefs.length} | ${claim.unknownReasons.join(", ") || "-"} |`,
    );
  }
  lines.push("");
  lines.push("## Scenarios");
  lines.push("");
  lines.push("| Scenario | Status | Effects | Pending | Fault | Predicates |");
  lines.push("|---|---|---|---|---|---|");
  for (const scenario of report.scenarios) {
    const failed = scenario.predicateResults.filter((result) => !result.ok).length;
    lines.push(
      `| ${scenario.id} | ${scenario.status} | ${scenario.observedEffectCount} | ${scenario.pendingCount ?? 0} | ${scenario.faultTriggered} | ${scenario.predicateResults.length - failed}/${scenario.predicateResults.length} |`,
    );
  }
  lines.push("");
  lines.push("## Limitations");
  lines.push("");
  for (const limitation of report.limitations) lines.push(`- ${limitation}`);
  lines.push("");
  lines.push("A contract is scoped empirical evidence, not a guarantee or certification.");
  lines.push("");
  return lines.join("\n");
}

export async function writeRunArtifacts(input: ArtifactWriteInput): Promise<ArtifactWriteResult> {
  if (!/^[A-Za-z0-9._-]+$/.test(input.runId)) {
    throw new Error(`unsafe run id: ${input.runId}`);
  }
  const dir = path.resolve(input.outDir, input.runId);
  await fs.mkdir(dir, { recursive: true });

  const files: Array<{ relativePath: string; content: string }> = [
    { relativePath: "events.jsonl", content: input.events.map((event) => JSON.stringify(event)).join("\n") + "\n" },
    { relativePath: "oracle.jsonl", content: input.oracle.map((effect) => JSON.stringify(effect)).join("\n") + "\n" },
    { relativePath: "report.json", content: JSON.stringify(input.report, null, 2) + "\n" },
    { relativePath: "contract.json", content: JSON.stringify(input.contract, null, 2) + "\n" },
    { relativePath: "report.md", content: reportMarkdown(input.report, input.contract) },
    { relativePath: "summary.json", content: JSON.stringify(input.report.summary, null, 2) + "\n" },
    { relativePath: "reproduction.json", content: JSON.stringify(input.report.reproduction, null, 2) + "\n" },
  ];

  for (const file of files) {
    assertSafeRelative(file.relativePath);
    await atomicWrite(path.join(dir, file.relativePath), file.content);
  }

  const manifest: Manifest = {
    schemaVersion: "effectspec.manifest.v0.1",
    runId: input.runId,
    files: files.map((file) => ({
      relativePath: file.relativePath,
      sha256: sha256Hex(file.content),
      bytes: Buffer.byteLength(file.content, "utf8"),
    })),
    logicalDigest: digestOf(input.report),
    toolVersions: {
      node: process.version,
      effectspec: "0.1.0",
    },
    finalizedAt: new Date().toISOString(),
  };
  const manifestText = JSON.stringify(manifest, null, 2) + "\n";
  await atomicWrite(path.join(dir, "manifest.json"), manifestText);

  return { dir, manifest, files: [...files.map((file) => file.relativePath), "manifest.json"] };
}

export interface ManifestVerification {
  ok: boolean;
  errors: string[];
}

export async function verifyManifest(dirInput: string): Promise<ManifestVerification & { manifest?: Manifest }> {
  const dir = path.resolve(dirInput);
  const errors: string[] = [];
  try {
    const manifestText = await fs.readFile(path.join(dir, "manifest.json"), "utf8");
    const parsed = ManifestSchema.safeParse(JSON.parse(manifestText));
    if (!parsed.success) {
      return { ok: false, errors: [`invalid manifest: ${parsed.error.message}`] };
    }
    const manifest = parsed.data;
    const seen = new Set<string>();
    for (const file of manifest.files) {
      try {
        assertSafeRelative(file.relativePath);
      } catch (error) {
        errors.push(error instanceof Error ? error.message : "unsafe path");
        continue;
      }
      if (seen.has(file.relativePath)) errors.push(`duplicate file: ${file.relativePath}`);
      seen.add(file.relativePath);
      const filePath = path.join(dir, file.relativePath);
      try {
        const content = await fs.readFile(filePath, "utf8");
        if (sha256Hex(content) !== file.sha256) errors.push(`hash mismatch: ${file.relativePath}`);
        if (Buffer.byteLength(content, "utf8") !== file.bytes) errors.push(`size mismatch: ${file.relativePath}`);
      } catch {
        errors.push(`missing file: ${file.relativePath}`);
      }
    }
    const reportPath = path.join(dir, "report.json");
    if (seen.has("report.json")) {
      try {
        const reportText = await fs.readFile(reportPath, "utf8");
        const report = ReportSchema.parse(JSON.parse(reportText));
        if (digestOf(report) !== manifest.logicalDigest) errors.push("logical digest mismatch");
      } catch {
        errors.push("report.json cannot be parsed for logical digest");
      }
    }
    return { ok: errors.length === 0, errors, manifest };
  } catch {
    return { ok: false, errors: ["manifest.json missing or unreadable"] };
  }
}

export async function readRunArtifacts(
  dirInput: string,
): Promise<{ report: Report; contract: Contract; manifest: Manifest }> {
  const dir = path.resolve(dirInput);
  const report = ReportSchema.parse(JSON.parse(await fs.readFile(path.join(dir, "report.json"), "utf8")));
  const contract = ContractSchema.parse(
    JSON.parse(await fs.readFile(path.join(dir, "contract.json"), "utf8")),
  );
  const manifest = ManifestSchema.parse(
    JSON.parse(await fs.readFile(path.join(dir, "manifest.json"), "utf8")),
  );
  return { report, contract, manifest };
}
