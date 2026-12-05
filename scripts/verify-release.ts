import { spawnSync } from "node:child_process";
import { promises as fs } from "node:fs";
import path from "node:path";
import { ReportSchema, findHostPaths } from "@effectspec/domain";
import { verifyManifest } from "@effectspec/runner";
import type { BenchSummary } from "@effectspec/bench";

const repoRoot = path.resolve(new URL("..", import.meta.url).pathname);
const evidenceDir = path.join(repoRoot, "evidence");
const logDir = path.join(evidenceDir, "logs");

interface Step {
  name: string;
  command: string;
  args: string[];
  required: boolean;
}

const steps: Step[] = [
  { name: "lint", command: "npm", args: ["run", "lint"], required: true },
  { name: "typecheck", command: "npm", args: ["run", "typecheck"], required: true },
  { name: "unit", command: "npm", args: ["test"], required: true },
  { name: "integration", command: "npm", args: ["run", "test:integration"], required: true },
  { name: "demo", command: "npm", args: ["run", "demo"], required: true },
  { name: "bench", command: "npm", args: ["run", "bench"], required: true },
  { name: "gallery", command: "npm", args: ["run", "export:gallery"], required: true },
  { name: "build", command: "npm", args: ["run", "build"], required: true },
  { name: "e2e", command: "npm", args: ["run", "test:e2e"], required: true },
];

interface StepResult {
  ok: boolean;
  logPath: string;
  header: string;
  body: string;
}

function runStep(step: Step): StepResult {
  const result = spawnSync(step.command, step.args, {
    cwd: repoRoot,
    encoding: "utf8",
    env: { ...process.env, FORCE_COLOR: "0", NO_COLOR: "1" },
  });
  const logPath = path.join(logDir, `${step.name}.log`);
  const header = `$ ${step.command} ${step.args.join(" ")}\nexit=${result.status}\n\n`;
  const body = `${result.stdout ?? ""}${result.stderr ?? ""}`;
  return { ok: result.status === 0, logPath, header, body };
}

async function collectFiles(dir: string, output: string[]): Promise<void> {
  let entries;
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (entry.name === "node_modules" || entry.name === ".git" || entry.name === "dist") continue;
    if (entry.name === "playwright-report" || entry.name === "test-results") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) await collectFiles(full, output);
    else if (entry.isFile()) output.push(full);
  }
}

async function secretScan(): Promise<string[]> {
  const files: string[] = [];
  await collectFiles(repoRoot, files);
  const patterns = [
    /sk-[A-Za-z0-9]{20,}/,
    /FIREWORKS_API_KEY\s*=\s*\S+/,
    /BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY/,
    /AKIA[0-9A-Z]{16}/,
  ];
  const hits: string[] = [];
  for (const file of files) {
    const relative = path.relative(repoRoot, file);
    if (relative.startsWith("evidence/logs")) continue;
    const stat = await fs.stat(file);
    if (stat.size > 1_000_000) continue;
    let text: string;
    try {
      text = await fs.readFile(file, "utf8");
    } catch {
      continue;
    }
    if (patterns.some((pattern) => pattern.test(text))) hits.push(relative);
  }
  return hits;
}

async function hostPathScan(): Promise<string[]> {
  const files: string[] = [];
  await collectFiles(path.join(repoRoot, "submission"), files);
  await collectFiles(path.join(repoRoot, "apps/dashboard/public/data"), files);
  const hits: string[] = [];
  for (const file of files) {
    const stat = await fs.stat(file);
    if (stat.size > 2_000_000) continue;
    const content = await fs.readFile(file);
    if (content.includes(0)) continue;
    if (findHostPaths(content.toString("utf8")).length > 0) {
      hits.push(path.relative(repoRoot, file));
    }
  }
  return hits;
}

async function main(): Promise<void> {
  await fs.mkdir(logDir, { recursive: true });
  const failures: string[] = [];
  const summary: string[] = [];

  if (Number(process.versions.node.split(".")[0]) < 22) {
    failures.push(`node ${process.versions.node} is older than 22`);
  }

  for (const step of steps) {
    process.stdout.write(`\n== ${step.name} ==\n`);
    const result = runStep(step);
    await fs.writeFile(result.logPath, result.header + result.body, "utf8");
    if (result.ok) {
      summary.push(`${step.name}: pass`);
      process.stdout.write(`pass (${path.relative(repoRoot, result.logPath)})\n`);
    } else {
      summary.push(`${step.name}: FAIL`);
      failures.push(`${step.name}: see ${path.relative(repoRoot, result.logPath)}`);
      process.stdout.write(`FAIL (${path.relative(repoRoot, result.logPath)})\n`);
    }
  }

  if (failures.length === 0) {
    const demoDir = path.join(repoRoot, ".effectspec/demo");
    const demoSummary = JSON.parse(
      await fs.readFile(path.join(demoDir, "demo-summary.json"), "utf8"),
    ) as {
      runs: Array<{ runId: string }>;
      regression: { detected: boolean; comparability: string };
      recovery: Array<{ policy: string; effectCount: number; duplicate: boolean }>;
    };
    const runDirs = demoSummary.runs.map((run) => path.join(demoDir, run.runId));
    if (runDirs.length < 3) failures.push(`demo produced ${runDirs.length} runs, expected at least 3`);
    for (const dir of runDirs) {
      const verification = await verifyManifest(dir);
      if (!verification.ok) failures.push(`manifest invalid: ${path.relative(repoRoot, dir)}`);
    }
    if (!demoSummary.regression.detected) failures.push("demo did not detect the retry regression");
    if (demoSummary.regression.comparability !== "comparable") {
      failures.push("demo comparison is not comparable");
    }
    const blind = demoSummary.recovery.find((entry) => entry.policy === "blind_retry");
    const contract = demoSummary.recovery.find((entry) => entry.policy === "contract");
    if (!blind || !contract) failures.push("recovery comparison missing policies");
    else if (!blind.duplicate || contract.duplicate) {
      failures.push("recovery comparison does not show duplicate reduction");
    }

    const benchSummary = JSON.parse(
      await fs.readFile(path.join(repoRoot, ".effectspec/bench/summary.json"), "utf8"),
    ) as BenchSummary;
    if (benchSummary.n !== 120) failures.push(`benchmark n=${benchSummary.n}, expected 120`);
    if (benchSummary.policies.D_contract.duplicateRate !== 0) {
      failures.push("contract policy duplicated an effect on the held-out suite");
    }
    if (benchSummary.policies.D_contract.verifiedCompletionRate <= 0.5) {
      failures.push("contract policy completion did not beat the conservative baseline");
    }

    const gallery = JSON.parse(
      await fs.readFile(
        path.join(repoRoot, "apps/dashboard/public/data/index.json"),
        "utf8",
      ),
    ) as { sample: boolean; benchmark: unknown };
    if (!gallery.sample) failures.push("gallery is not labelled as sample data");
    if (!gallery.benchmark) failures.push("gallery has no benchmark evidence");

    const reportChecks = await Promise.all(
      runDirs.map(async (dir) => {
        const report = ReportSchema.parse(
          JSON.parse(await fs.readFile(path.join(dir, "report.json"), "utf8")),
        );
        return report.runStatus === "completed";
      }),
    );
    if (reportChecks.some((ok) => !ok)) failures.push("a demo run is incomplete");
  }

  const secrets = await secretScan();
  if (secrets.length > 0) failures.push(`possible secret material in: ${secrets.join(", ")}`);

  const hostPaths = await hostPathScan();
  if (hostPaths.length > 0) {
    failures.push(`absolute host paths in published artifacts: ${hostPaths.join(", ")}`);
  }

  const report = [
    "# Release verification",
    "",
    `generated: ${new Date().toISOString()}`,
    `node: ${process.version}`,
    "",
    ...summary.map((line) => `- ${line}`),
    "",
    failures.length === 0 ? "RESULT: PASS" : "RESULT: FAIL",
    ...failures.map((failure) => `- ${failure}`),
    "",
  ].join("\n");
  await fs.writeFile(path.join(evidenceDir, "verify-release.log"), report, "utf8");
  process.stdout.write(`\n${report}\n`);

  if (failures.length > 0) {
    process.exitCode = failures.some((failure) => failure.includes("manifest")) ? 5 : 4;
  }
}

await main();
