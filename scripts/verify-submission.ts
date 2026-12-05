import { execFileSync } from "node:child_process";
import { promises as fs } from "node:fs";
import path from "node:path";
import {
  assertNoHostPaths,
  findHostPaths,
  verifyArtifactEntries,
  type ArtifactEntry,
} from "@effectspec/domain";

const repoRoot = path.resolve(new URL("..", import.meta.url).pathname);
const submissionDir = path.join(repoRoot, "submission");
const releasePath = path.join(submissionDir, "release.json");
const hashesPath = path.join(submissionDir, "benchmark-hashes.json");

const REQUIRED_FILES = [
  "README.md",
  "project-overview.md",
  "prior-work-disclosure.md",
  "nexus-evidence-checklist.md",
  "demo-script.md",
  "recording-kit.md",
  "demo-summary.json",
  "benchmark/bench-manifest.json",
  "benchmark/episodes.jsonl",
  "benchmark/summary.json",
  "benchmark/report.md",
  "benchmark-report.md",
  "release.json",
  "benchmark-hashes.json",
];

const EVIDENCE_FILES = ["report.json", "report.md", "contract.json", "manifest.json"];

const SECRET_PATTERNS = [
  /sk-[A-Za-z0-9]{20,}/,
  /FIREWORKS_API_KEY\s*=\s*\S+/,
  /BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY/,
  /AKIA[0-9A-Z]{16}/,
];

interface ReleaseManifest {
  releaseSha: string;
  artifacts: ArtifactEntry[];
  demo?: { runs?: Array<{ runId: string; dir?: string }> };
  humanOnly?: Record<string, unknown>;
}

async function walk(dir: string, output: string[]): Promise<void> {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) await walk(full, output);
    else if (entry.isFile()) output.push(full);
  }
}

function readEntry(relativePath: string): Promise<Buffer> {
  return fs.readFile(path.join(repoRoot, relativePath));
}

async function main(): Promise<void> {
  const errors: string[] = [];
  const warnings: string[] = [];

  let release: ReleaseManifest;
  let hashes: { files: ArtifactEntry[] };
  try {
    release = JSON.parse(await fs.readFile(releasePath, "utf8")) as ReleaseManifest;
  } catch (error) {
    process.stdout.write(`cannot read submission/release.json: ${String(error)}\n`);
    process.exitCode = 4;
    return;
  }
  try {
    hashes = JSON.parse(await fs.readFile(hashesPath, "utf8")) as { files: ArtifactEntry[] };
  } catch (error) {
    process.stdout.write(`cannot read submission/benchmark-hashes.json: ${String(error)}\n`);
    process.exitCode = 4;
    return;
  }

  for (const file of REQUIRED_FILES) {
    try {
      await fs.access(path.join(submissionDir, file));
    } catch {
      errors.push(`missing required file: submission/${file}`);
    }
  }

  const runIds = release.demo?.runs?.map((run) => run.runId) ?? [];
  for (const runId of runIds) {
    for (const file of EVIDENCE_FILES) {
      try {
        await fs.access(path.join(submissionDir, "evidence", runId, file));
      } catch {
        errors.push(`missing evidence file: submission/evidence/${runId}/${file}`);
      }
    }
  }

  const hashCheck = await verifyArtifactEntries(hashes.files, readEntry);
  errors.push(...hashCheck.errors);
  const releaseCheck = await verifyArtifactEntries(release.artifacts, readEntry);
  errors.push(...releaseCheck.errors);

  const hashPaths = hashes.files.map((entry) => entry.path).sort();
  const releasePaths = release.artifacts.map((entry) => entry.path).sort();
  if (JSON.stringify(hashPaths) !== JSON.stringify(releasePaths)) {
    errors.push("benchmark-hashes.json and release.json list different artifacts");
  }

  try {
    execFileSync("git", ["cat-file", "-e", `${release.releaseSha}^{commit}`], {
      cwd: repoRoot,
      stdio: "ignore",
    });
    const head = execFileSync("git", ["rev-parse", "HEAD"], {
      cwd: repoRoot,
      encoding: "utf8",
    }).trim();
    if (head !== release.releaseSha) {
      warnings.push(`release SHA ${release.releaseSha} is not HEAD ${head}`);
    }
  } catch {
    errors.push(`release SHA does not resolve to a commit: ${release.releaseSha}`);
  }

  const files: string[] = [];
  await walk(submissionDir, files);
  for (const file of files) {
    const content = await fs.readFile(file);
    if (content.includes(0)) continue;
    const text = content.toString("utf8");
    const relative = path.relative(repoRoot, file);
    const hostPaths = findHostPaths(text);
    if (hostPaths.length > 0) {
      errors.push(`absolute host path in ${relative}: ${hostPaths[0]}`);
    }
    if (SECRET_PATTERNS.some((pattern) => pattern.test(text))) {
      errors.push(`possible secret material in ${relative}`);
    }
  }

  try {
    assertNoHostPaths(JSON.stringify(release), "release.json");
  } catch (error) {
    errors.push(String(error));
  }

  if (release.humanOnly) {
    for (const key of [
      "repoUrl",
      "videoUrl",
      "hackerSquadIntake",
      "teamAndTrack",
      "nexusProof",
      "receipt",
    ]) {
      if (!(key in release.humanOnly)) {
        errors.push(`release.json humanOnly is missing key: ${key}`);
      }
    }
  } else {
    errors.push("release.json humanOnly block is missing");
  }

  for (const warning of warnings) process.stdout.write(`warning: ${warning}\n`);
  if (errors.length === 0) {
    process.stdout.write(
      `submission bundle ok: ${release.artifacts.length} artifacts, ${runIds.length} demo runs, release ${release.releaseSha}\n`,
    );
    process.exitCode = 0;
    return;
  }
  for (const error of errors) process.stdout.write(`FAIL: ${error}\n`);
  process.exitCode = 5;
}

await main();
