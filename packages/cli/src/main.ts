import { promises as fs } from "node:fs";
import path from "node:path";
import {
  ContractSchema,
  ReportSchema,
  compareContracts,
  hasRegression,
  toPortablePath,
  type Contract,
  type Report,
} from "@effectspec/domain";
import { FixtureService, startFixtureHttpServer } from "@effectspec/fixtures";
import {
  FixtureClient,
  observeViaMcp,
  runRecoveryComparison,
  runSuite,
  verifyManifest,
} from "@effectspec/runner";
import { flagBoolean, flagInt, flagString, parseArgs, requireFlag } from "./args.js";
import { serveDashboard } from "./serve.js";

const EXIT = {
  ok: 0,
  usage: 2,
  incomplete: 3,
  gate: 4,
  integrity: 5,
} as const;

function out(text: string): void {
  process.stdout.write(`${text}\n`);
}

function err(text: string): void {
  process.stderr.write(`${text}\n`);
}

function printHelp(): void {
  out(`EffectSpec 0.1.0 — local-first tool reliability contract lab

Usage:
  effectspec demo [--out DIR] [--seed N]
  effectspec run --fixture refund|ticket|booking --version unsafe-v1|safe-v2|regressed-v3 --seed N [--out DIR]
  effectspec discover --fixture NAME --version VARIANT [--protocol http|mcp]
  effectspec inspect REPORT_DIR
  effectspec verify RUN_DIR
  effectspec compare OLD_CONTRACT NEW_CONTRACT [--out DIR] [--fail-on regression]
  effectspec recover --contract CONTRACT.json --fixture NAME --seed N
  effectspec bench [--out DIR]
  effectspec serve [--dir DIR] [--port N]

A contract is scoped empirical evidence, not a guarantee or certification.`);
}

async function loadContract(inputPath: string): Promise<Contract> {
  const resolved = path.resolve(inputPath);
  const stats = await fs.stat(resolved);
  const file = stats.isDirectory() ? path.join(resolved, "contract.json") : resolved;
  return ContractSchema.parse(JSON.parse(await fs.readFile(file, "utf8")));
}

async function loadReport(inputPath: string): Promise<Report> {
  const resolved = path.resolve(inputPath);
  const stats = await fs.stat(resolved);
  const file = stats.isDirectory() ? path.join(resolved, "report.json") : resolved;
  return ReportSchema.parse(JSON.parse(await fs.readFile(file, "utf8")));
}

async function commandDemo(flags: ReturnType<typeof parseArgs>): Promise<number> {
  const seed = flagInt(flags, "seed", 7);
  const outDir = flagString(flags, "out") ?? ".effectspec/demo";
  const fixture = "refund" as const;

  const runs = [];
  for (const variant of ["unsafe-v1", "safe-v2", "regressed-v3"] as const) {
    err(`running ${fixture}/${variant} seed=${seed}`);
    runs.push(await runSuite({ fixture, variant, seed, outDir }));
  }

  const [unsafe, safe, regressed] = runs;
  if (!unsafe || !safe || !regressed) throw new Error("demo runs missing");
  const regression = compareContracts(safe.contract, regressed.contract);
  const recovery = await runRecoveryComparison(unsafe.contract, fixture, "unsafe-v1", seed);

  const summary = {
    seed,
    runs: runs.map((run) => ({
      variant: run.contract.scope.serviceVersion,
      runId: run.report.runId,
      dir: toPortablePath(process.cwd(), run.dir),
      status: run.report.runStatus,
      claims: Object.fromEntries(run.report.claims.map((claim) => [claim.claimId, claim.observedStatus])),
      summary: run.report.summary,
    })),
    regression: {
      comparability: regression.comparability,
      transitions: regression.claimChanges.map((change) => ({
        claimId: change.claimId,
        transition: change.transition,
        oldStatus: change.oldStatus,
        newStatus: change.newStatus,
      })),
      detected: hasRegression(regression),
    },
    recovery,
  };
  await fs.mkdir(path.resolve(outDir), { recursive: true });
  await fs.writeFile(path.join(path.resolve(outDir), "demo-summary.json"), JSON.stringify(summary, null, 2));

  out(JSON.stringify(summary, null, 2));
  const allCompleted = runs.every((run) => run.report.runStatus === "completed");
  const regressionDetected = hasRegression(regression);
  if (!allCompleted) {
    err("demo incomplete");
    return EXIT.incomplete;
  }
  if (!regressionDetected) {
    err("demo expected a deliberate retry regression between safe-v2 and regressed-v3");
    return EXIT.gate;
  }
  return EXIT.ok;
}

async function commandRun(flags: ReturnType<typeof parseArgs>): Promise<number> {
  const fixture = requireFlag(flags, "fixture") as "refund" | "ticket" | "booking";
  const variant = requireFlag(flags, "version") as "unsafe-v1" | "safe-v2" | "regressed-v3";
  const seed = flagInt(flags, "seed");
  const outDir = flagString(flags, "out") ?? ".effectspec/runs";
  const result = await runSuite({ fixture, variant, seed, outDir });
  out(
    JSON.stringify(
      {
        runId: result.report.runId,
        status: result.report.runStatus,
        summary: result.report.summary,
        dir: toPortablePath(process.cwd(), result.dir),
        contractId: result.contract.contractId,
      },
      null,
      2,
    ),
  );
  return result.report.runStatus === "completed" ? EXIT.ok : EXIT.incomplete;
}

async function commandDiscover(flags: ReturnType<typeof parseArgs>): Promise<number> {
  const fixture = requireFlag(flags, "fixture") as "refund" | "ticket" | "booking";
  const variant = requireFlag(flags, "version") as "unsafe-v1" | "safe-v2" | "regressed-v3";
  const protocol = flagString(flags, "protocol") ?? "http";
  if (protocol === "mcp") {
    const observation = await observeViaMcp(fixture, variant, `discover-${Date.now()}`, false);
    out(JSON.stringify({ protocol: "mcp", tools: observation.tools, discovery: observation.discovery }, null, 2));
    return EXIT.ok;
  }
  const server = await startFixtureHttpServer(new FixtureService(fixture, variant));
  try {
    const client = new FixtureClient({
      url: server.url,
      controlToken: server.controlToken,
      operationId: server.service.operationId,
    });
    const discovery = await client.discover();
    out(JSON.stringify({ protocol: "http", discovery }, null, 2));
    return EXIT.ok;
  } finally {
    await server.close();
  }
}

async function commandInspect(positionals: string[]): Promise<number> {
  const target = positionals[0];
  if (!target) throw new Error("inspect requires a run directory or report.json");
  const report = await loadReport(target);
  out(`run ${report.runId} status=${report.runStatus}`);
  out(`claims verified=${report.summary.verified} failed=${report.summary.failed} unknown=${report.summary.unknown}`);
  for (const claim of report.claims) {
    out(`${claim.claimId} ${claim.observedStatus} refs=${claim.evidenceRefs.length}`);
  }
  for (const scenario of report.scenarios) {
    const failed = scenario.predicateResults.filter((entry) => !entry.ok).length;
    out(`${scenario.id} ${scenario.status} effects=${scenario.observedEffectCount} failedPredicates=${failed}`);
  }
  return report.runStatus === "completed" ? EXIT.ok : EXIT.incomplete;
}

async function commandVerify(positionals: string[]): Promise<number> {
  const target = positionals[0];
  if (!target) throw new Error("verify requires a run directory");
  const verification = await verifyManifest(target);
  if (!verification.ok) {
    for (const message of verification.errors) err(message);
    return EXIT.integrity;
  }
  out(`manifest verified: ${verification.manifest?.files.length ?? 0} files`);
  return EXIT.ok;
}

async function commandCompare(flags: ReturnType<typeof parseArgs>, positionals: string[]): Promise<number> {
  const [oldPath, newPath] = positionals;
  if (!oldPath || !newPath) throw new Error("compare requires OLD and NEW contract paths");
  const oldContract = await loadContract(oldPath);
  const newContract = await loadContract(newPath);
  const result = compareContracts(oldContract, newContract);
  const outDir = path.resolve(flagString(flags, "out") ?? ".effectspec/compare");
  await fs.mkdir(outDir, { recursive: true });
  await fs.writeFile(path.join(outDir, "comparison.json"), JSON.stringify(result, null, 2));
  out(JSON.stringify(result, null, 2));
  if (flagBoolean(flags, "fail-on") || flagString(flags, "fail-on") === "regression") {
    if (hasRegression(result)) return EXIT.gate;
  }
  return EXIT.ok;
}

async function commandRecover(flags: ReturnType<typeof parseArgs>): Promise<number> {
  const contractPath = requireFlag(flags, "contract");
  const fixture = requireFlag(flags, "fixture") as "refund" | "ticket" | "booking";
  const seed = flagInt(flags, "seed");
  const contract = await loadContract(contractPath);
  const variant = contract.scope.serviceVersion as "unsafe-v1" | "safe-v2" | "regressed-v3";
  const results = await runRecoveryComparison(contract, fixture, variant, seed);
  out(JSON.stringify(results, null, 2));
  return EXIT.ok;
}

async function commandBench(flags: ReturnType<typeof parseArgs>): Promise<number> {
  const { runBench } = await import("@effectspec/bench");
  const outDir = flagString(flags, "out") ?? ".effectspec/bench";
  const result = await runBench({ outDir });
  out(JSON.stringify(result.summary, null, 2));
  return EXIT.ok;
}

async function main(): Promise<number> {
  const parsed = parseArgs(process.argv.slice(2));
  switch (parsed.command) {
    case "demo":
      return commandDemo(parsed);
    case "run":
      return commandRun(parsed);
    case "discover":
      return commandDiscover(parsed);
    case "inspect":
      return commandInspect(parsed.positionals);
    case "verify":
      return commandVerify(parsed.positionals);
    case "compare":
      return commandCompare(parsed, parsed.positionals);
    case "recover":
      return commandRecover(parsed);
    case "bench":
      return commandBench(parsed);
    case "serve":
      return serveDashboard({
        dir: flagString(parsed, "dir") ?? "apps/dashboard/dist",
        port: flagInt(parsed, "port", 4317),
      });
    case "version":
      out("0.1.0");
      return EXIT.ok;
    case "help":
    default:
      printHelp();
      return parsed.command === "help" ? EXIT.ok : EXIT.usage;
  }
}

main()
  .then((code) => {
    process.exitCode = code;
  })
  .catch((error: unknown) => {
    err(error instanceof Error ? error.message : String(error));
    process.exitCode = EXIT.incomplete;
  });
