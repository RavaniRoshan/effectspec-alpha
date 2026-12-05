import { execSync } from "node:child_process";
import { promises as fs } from "node:fs";
import path from "node:path";
import { assertNoHostPaths, sha256Hex, toPortablePath } from "@effectspec/domain";

const repoRoot = path.resolve(new URL("..", import.meta.url).pathname);
const submissionDir = path.join(repoRoot, "submission");
const benchDir = path.join(repoRoot, ".effectspec/bench");
const demoDir = path.join(repoRoot, ".effectspec/demo");

async function copyBenchmark(): Promise<void> {
  const target = path.join(submissionDir, "benchmark");
  await fs.mkdir(target, { recursive: true });
  for (const name of ["bench-manifest.json", "episodes.jsonl", "summary.json", "report.md"]) {
    await fs.copyFile(path.join(benchDir, name), path.join(target, name));
  }
  await fs.copyFile(path.join(benchDir, "report.md"), path.join(submissionDir, "benchmark-report.md"));
}

async function copyDemoEvidence(): Promise<{ runs: Array<{ runId: string; variant: string }> }> {
  const summaryText = await fs.readFile(path.join(demoDir, "demo-summary.json"), "utf8");
  const summary = JSON.parse(summaryText) as {
    runs: Array<{ runId: string; variant: string; dir?: string }>;
  };
  for (const run of summary.runs) {
    if (typeof run.dir === "string" && path.isAbsolute(run.dir)) {
      run.dir = toPortablePath(repoRoot, run.dir);
    }
  }
  assertNoHostPaths(JSON.stringify(summary), "demo summary");
  const summaryJson = JSON.stringify(summary, null, 2);
  const evidenceDir = path.join(submissionDir, "evidence");
  await fs.rm(evidenceDir, { recursive: true, force: true });
  for (const run of summary.runs) {
    const target = path.join(evidenceDir, run.runId);
    await fs.mkdir(target, { recursive: true });
    for (const name of ["report.json", "report.md", "contract.json", "manifest.json"]) {
      await fs.copyFile(path.join(demoDir, run.runId, name), path.join(target, name));
    }
  }
  await fs.writeFile(path.join(submissionDir, "demo-summary.json"), summaryJson);
  return summary;
}

async function walk(dir: string, output: string[]): Promise<void> {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) await walk(full, output);
    else if (entry.isFile()) output.push(full);
  }
}

function repoUrlFromRemote(): string | null {
  try {
    const remote = execSync("git remote get-url origin", {
      cwd: repoRoot,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    if (remote.startsWith("git@github.com:")) {
      return `https://github.com/${remote.slice("git@github.com:".length).replace(/\.git$/, "")}`;
    }
    if (remote.startsWith("https://github.com/")) {
      return remote.replace(/\.git$/, "");
    }
    return null;
  } catch {
    return null;
  }
}

async function main(): Promise<void> {
  await fs.mkdir(submissionDir, { recursive: true });
  const releaseSha = (() => {
    try {
      return execSync("git rev-parse HEAD", {
        cwd: repoRoot,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      }).trim();
    } catch {
      return "uncommitted";
    }
  })();

  await copyBenchmark();
  await copyDemoEvidence();

  const files: string[] = [];
  await walk(submissionDir, files);
  const excluded = new Set(["release.json", "benchmark-hashes.json"]);
  const artifacts = [];
  for (const file of files) {
    const relative = path.relative(submissionDir, file);
    if (excluded.has(relative)) continue;
    const content = await fs.readFile(file);
    if (!content.includes(0)) {
      assertNoHostPaths(content.toString("utf8"), path.relative(repoRoot, file));
    }
    artifacts.push({
      path: path.relative(repoRoot, file),
      sha256: sha256Hex(content),
      bytes: content.length,
    });
  }

  const benchSummary = JSON.parse(
    await fs.readFile(path.join(benchDir, "summary.json"), "utf8"),
  ) as {
    n: number;
    policies: Record<string, { duplicateRate: number; verifiedCompletionRate: number }>;
  };
  const demoSummary = JSON.parse(
    await fs.readFile(path.join(demoDir, "demo-summary.json"), "utf8"),
  ) as {
    regression: { detected: boolean; comparability: string };
    recovery: Array<{ policy: string; effectCount: number; duplicate: boolean }>;
  };

  await fs.writeFile(
    path.join(submissionDir, "benchmark-hashes.json"),
    JSON.stringify({ generatedAt: new Date().toISOString(), files: artifacts }, null, 2) + "\n",
  );

  const release = {
    generatedAt: new Date().toISOString(),
    releaseSha,
    node: process.version,
    benchmark: {
      n: benchSummary.n,
      policies: benchSummary.policies,
    },
    demo: demoSummary,
    artifacts,
    humanOnly: {
      repoUrl: repoUrlFromRemote(),
      videoUrl: null,
      hackerSquadIntake: null,
      teamAndTrack: null,
      nexusProof: null,
      receipt: null,
    },
    notes: [
      "No public repository, video upload or form submission was performed automatically.",
      "Confirm the official rules and the pre-event eligibility question before submitting.",
      "Fill the humanOnly fields after the private submission steps.",
    ],
  };
  await fs.writeFile(
    path.join(submissionDir, "release.json"),
    JSON.stringify(release, null, 2) + "\n",
  );
  assertNoHostPaths(
    await fs.readFile(path.join(submissionDir, "release.json"), "utf8"),
    "submission/release.json",
  );

  process.stdout.write(`submission bundle written for ${releaseSha}\n`);
}

await main();
