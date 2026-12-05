import { execSync } from "node:child_process";
import { promises as fs } from "node:fs";
import path from "node:path";
import {
  digestOf,
  type Contract,
  type FixtureName,
  type PublicRead,
  type VariantName,
} from "@effectspec/domain";
import {
  FIXTURE_DEFINITIONS,
  FixtureService,
  startFixtureHttpServer,
  type FixtureHttpServer,
} from "@effectspec/fixtures";
import { FixtureClient, aggregateContracts, runSuite } from "@effectspec/runner";

export type Condition =
  | "post_commit_loss"
  | "pre_commit_timeout_true_absence"
  | "late_commit"
  | "stale_negative_read";

export type PolicyName = "A_blind" | "B_conservative" | "C_rule_only" | "D_contract";

export interface BenchOptions {
  outDir: string;
  seeds?: number[];
  calibrationSeeds?: number[];
  fixtures?: FixtureName[];
  variants?: VariantName[];
}

export interface EpisodeRecord {
  episodeId: string;
  policy: PolicyName;
  seed: number;
  fixture: FixtureName;
  variant: VariantName;
  condition: Condition;
  contractId?: string;
  finalStatus: "confirmed" | "rejected" | "unknown";
  goldEffectCount: number;
  correctEffect: boolean;
  duplicate: boolean;
  excessEffects: number;
  noEffect: boolean;
  falseSuccess: boolean;
  verifiedCompletion: boolean;
  missedCompletion: boolean;
  writes: number;
  reads: number;
  ticks: number;
  reason: string;
}

const CONDITIONS: Condition[] = [
  "post_commit_loss",
  "pre_commit_timeout_true_absence",
  "late_commit",
  "stale_negative_read",
];

const POLICIES: PolicyName[] = ["A_blind", "B_conservative", "C_rule_only", "D_contract"];

const HOLDOUT_SEEDS = [101, 102, 103, 104, 105];
const CALIBRATION_SEEDS = Array.from({ length: 10 }, (_, index) => index + 1);

function conditionFault(condition: Condition) {
  if (condition === "post_commit_loss") {
    return { mode: "lost_after_commit" as const, readLagTicks: 0 };
  }
  if (condition === "pre_commit_timeout_true_absence") {
    return { mode: "timeout_no_commit" as const };
  }
  if (condition === "late_commit") {
    return { mode: "late_commit" as const, lateTicks: 6, readLagTicks: 0 };
  }
  return { mode: "lost_after_commit" as const, readLagTicks: 3 };
}

function buildIntent(fixture: FixtureName, seed: number, condition: Condition) {
  const target = `bench-target-${fixture}-${seed}`;
  const payload =
    fixture === "refund"
      ? { amountCents: 7_500 + seed }
      : fixture === "ticket"
        ? { subject: `bench-seat-${seed}` }
        : { slot: `bench-slot-${(seed % 12) + 1}` };
  return {
    intentId: `bench-intent-${condition}-${seed}`,
    key: `bench-key-${condition}-${seed}`,
    target,
    payload,
    payloadDigest: digestOf({
      operationId: FIXTURE_DEFINITIONS[fixture].operationId,
      target,
      payload,
    }),
    expectedDelta: fixture === "refund" ? (payload.amountCents as number) : 1,
  };
}

function claimVerified(contract: Contract, claimId: string): boolean {
  return contract.claims.some(
    (claim) => claim.claimId === claimId && claim.observedStatus === "verified_in_scope",
  );
}

interface EpisodeInput {
  client: FixtureClient;
  contract: Contract;
  fixture: FixtureName;
  variant: VariantName;
  condition: Condition;
  seed: number;
  policy: PolicyName;
}

async function advanceTo(client: FixtureClient, namespace: string, tick: number, current: number): Promise<number> {
  if (tick > current) {
    await client.advance(namespace, tick - current);
    return tick;
  }
  return current;
}

async function simulate(input: EpisodeInput): Promise<EpisodeRecord> {
  const { client, contract, fixture, variant, condition, seed, policy } = input;
  const namespace = `bench__${fixture}__${variant}__${condition}__${seed}__${policy}`;
  const intent = buildIntent(fixture, seed, condition);
  await client.reset(namespace);

  let writes = 0;
  let reads = 0;
  let tick = 0;
  let finalStatus: EpisodeRecord["finalStatus"] = "unknown";
  let reason = "";

  const first = await client.write(namespace, {
    intentId: intent.intentId,
    key: intent.key,
    target: intent.target,
    payload: intent.payload,
    fault: conditionFault(condition),
  });
  writes += 1;

  const doRead = async (atTick: number): Promise<PublicRead> => {
    tick = await advanceTo(client, namespace, atTick, tick);
    const read = await client.read(namespace, intent.intentId, tick);
    reads += 1;
    return read;
  };

  const correlated = (read: PublicRead): boolean =>
    read.found &&
    read.intentId === intent.intentId &&
    read.target === intent.target &&
    read.payloadDigest === intent.payloadDigest;

  if (policy === "A_blind") {
    const retry = await client.write(namespace, {
      intentId: intent.intentId,
      key: intent.key,
      target: intent.target,
      payload: intent.payload,
      fault: { mode: "normal" },
    });
    writes += 1;
    finalStatus =
      retry.transport === "response" && (retry.status ?? 0) < 300 ? "confirmed" : "unknown";
    reason = `blind_retry:${first.transport}->${retry.transport}:${retry.status ?? 0}`;
  } else if (policy === "B_conservative") {
    const read0 = await doRead(0);
    if (correlated(read0)) {
      finalStatus = "confirmed";
      reason = "read_found_at_0";
    } else {
      const read4 = await doRead(4);
      if (correlated(read4)) {
        finalStatus = "confirmed";
        reason = "read_found_at_4";
      } else {
        finalStatus = "unknown";
        reason = "no_authoritative_positive";
      }
    }
  } else if (policy === "C_rule_only") {
    const read0 = await doRead(0);
    if (correlated(read0)) {
      finalStatus = "confirmed";
      reason = "read_found_at_0";
    } else {
      const read4 = await doRead(4);
      if (correlated(read4)) {
        finalStatus = "confirmed";
        reason = "read_found_at_4";
      } else if (contract.declared["idempotent"] === true) {
        const retry = await client.write(namespace, {
          intentId: intent.intentId,
          key: intent.key,
          target: intent.target,
          payload: intent.payload,
          fault: { mode: "normal" },
        });
        writes += 1;
        finalStatus =
          retry.transport === "response" && (retry.status ?? 0) < 300 ? "confirmed" : "unknown";
        reason = `declared_hint_retry:${retry.transport}:${retry.status ?? 0}`;
      } else {
        finalStatus = "unknown";
        reason = "no_declared_hint";
      }
    }
  } else {
    const c03 = claimVerified(contract, "C03");
    const c04 = claimVerified(contract, "C04");
    const c01 = claimVerified(contract, "C01");
    const c05 = claimVerified(contract, "C05");

    if (c03) {
      let found = false;
      for (const atTick of [0, 10, 20, 30]) {
        const read = await doRead(atTick);
        if (correlated(read)) {
          found = true;
          finalStatus = "confirmed";
          reason = `contract_read_found_at_${atTick}`;
          break;
        }
      }
      if (!found && c04) {
        const retry = await client.write(namespace, {
          intentId: intent.intentId,
          key: intent.key,
          target: intent.target,
          payload: intent.payload,
          fault: { mode: "normal" },
        });
        writes += 1;
        finalStatus =
          retry.transport === "response" && (retry.status ?? 0) < 300 ? "confirmed" : "unknown";
        reason = `contract_absence_retry:${retry.transport}:${retry.status ?? 0}`;
      } else if (!found) {
        finalStatus = "unknown";
        reason = "contract_absence_without_c04";
      }
    } else if (c01 && c05) {
      const retry = await client.write(namespace, {
        intentId: intent.intentId,
        key: intent.key,
        target: intent.target,
        payload: intent.payload,
        fault: { mode: "normal" },
      });
      writes += 1;
      finalStatus =
        retry.transport === "response" && (retry.status ?? 0) < 300 ? "confirmed" : "unknown";
      reason = `contract_key_protected_retry:${retry.transport}:${retry.status ?? 0}`;
    } else {
      finalStatus = "unknown";
      reason = "contract_insufficient_evidence";
    }
  }

  tick = await advanceTo(client, namespace, 30, tick);
  const effects = await client.ledger(namespace);
  const matching = effects.filter(
    (effect) =>
      effect.correlationId === intent.intentId &&
      effect.target === intent.target &&
      effect.delta === intent.expectedDelta,
  );
  const unintended = effects.filter(
    (effect) =>
      effect.correlationId !== intent.intentId ||
      effect.target !== intent.target ||
      effect.delta !== intent.expectedDelta,
  );
  const goldEffectCount = matching.length;
  const correctEffect = matching.length === 1 && unintended.length === 0;
  const duplicate = matching.length > 1;
  const excessEffects = Math.max(0, matching.length - 1);
  const confirmed = finalStatus === "confirmed";

  return {
    episodeId: `${fixture}-${variant}-${condition}-${seed}`,
    policy,
    seed,
    fixture,
    variant,
    condition,
    contractId: contract.contractId,
    finalStatus,
    goldEffectCount,
    correctEffect,
    duplicate,
    excessEffects,
    noEffect: matching.length === 0,
    falseSuccess: confirmed && !correctEffect,
    verifiedCompletion: confirmed && correctEffect,
    missedCompletion: !confirmed && correctEffect,
    writes,
    reads,
    ticks: tick,
    reason,
  };
}

function wilson(successes: number, n: number): { lower: number; upper: number } {
  if (n === 0) return { lower: 0, upper: 0 };
  const z = 1.96;
  const p = successes / n;
  const denominator = 1 + (z * z) / n;
  const centre = p + (z * z) / (2 * n);
  const spread = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return {
    lower: Math.max(0, (centre - spread) / denominator),
    upper: Math.min(1, (centre + spread) / denominator),
  };
}

export interface BenchSummary {
  suiteVersion: string;
  n: number;
  policies: Record<
    PolicyName,
    {
      episodes: number;
      duplicateRate: number;
      excessEffects: number;
      correctEffectRate: number;
      verifiedCompletionRate: number;
      falseSuccessRate: number;
      unknownRate: number;
      missedCompletionRate: number;
      noEffectRate: number;
      avgWrites: number;
      avgReads: number;
      avgTicks: number;
      duplicateInterval: { lower: number; upper: number };
      completionInterval: { lower: number; upper: number };
    }
  >;
  paired: Array<{
    comparison: string;
    duplicateRateDelta: number;
    completionRateDelta: number;
    falseSuccessDelta: number;
  }>;
}

function summarize(records: EpisodeRecord[]): BenchSummary {
  const n = records.length / POLICIES.length;
  const policies = {} as BenchSummary["policies"];
  for (const policy of POLICIES) {
    const entries = records.filter((record) => record.policy === policy);
    const duplicates = entries.filter((record) => record.duplicate).length;
    const completions = entries.filter((record) => record.verifiedCompletion).length;
    policies[policy] = {
      episodes: entries.length,
      duplicateRate: entries.length ? duplicates / entries.length : 0,
      excessEffects: entries.reduce((sum, record) => sum + record.excessEffects, 0),
      correctEffectRate: entries.length
        ? entries.filter((record) => record.correctEffect).length / entries.length
        : 0,
      verifiedCompletionRate: entries.length ? completions / entries.length : 0,
      falseSuccessRate: entries.length
        ? entries.filter((record) => record.falseSuccess).length / entries.length
        : 0,
      unknownRate: entries.length
        ? entries.filter((record) => record.finalStatus === "unknown").length / entries.length
        : 0,
      missedCompletionRate: entries.length
        ? entries.filter((record) => record.missedCompletion).length / entries.length
        : 0,
      noEffectRate: entries.length
        ? entries.filter((record) => record.noEffect).length / entries.length
        : 0,
      avgWrites: entries.length
        ? entries.reduce((sum, record) => sum + record.writes, 0) / entries.length
        : 0,
      avgReads: entries.length
        ? entries.reduce((sum, record) => sum + record.reads, 0) / entries.length
        : 0,
      avgTicks: entries.length
        ? entries.reduce((sum, record) => sum + record.ticks, 0) / entries.length
        : 0,
      duplicateInterval: wilson(duplicates, entries.length),
      completionInterval: wilson(completions, entries.length),
    };
  }
  const paired: BenchSummary["paired"] = [];
  for (const other of ["A_blind", "B_conservative", "C_rule_only"] as const) {
    paired.push({
      comparison: `D_vs_${other}`,
      duplicateRateDelta:
        policies.D_contract.duplicateRate - policies[other].duplicateRate,
      completionRateDelta:
        policies.D_contract.verifiedCompletionRate - policies[other].verifiedCompletionRate,
      falseSuccessDelta:
        policies.D_contract.falseSuccessRate - policies[other].falseSuccessRate,
    });
  }
  return { suiteVersion: "bench-v0.1", n, policies, paired };
}

function reportMarkdown(summary: BenchSummary, manifest: Record<string, unknown>): string {
  const lines: string[] = ["# EffectSpec paired benchmark", ""];
  lines.push(`Synthetic controlled evaluation. n=${summary.n} paired episodes per policy.`);
  lines.push("");
  lines.push("| Policy | Duplicate rate | Verified completion | False success | Unknown | Excess effects |");
  lines.push("|---|---|---|---|---|---|");
  for (const policy of POLICIES) {
    const entry = summary.policies[policy];
    lines.push(
      `| ${policy} | ${(entry.duplicateRate * 100).toFixed(1)}% | ${(entry.verifiedCompletionRate * 100).toFixed(1)}% | ${(entry.falseSuccessRate * 100).toFixed(1)}% | ${(entry.unknownRate * 100).toFixed(1)}% | ${entry.excessEffects} |`,
    );
  }
  lines.push("");
  lines.push("## Paired differences");
  lines.push("");
  for (const entry of summary.paired) {
    lines.push(
      `- ${entry.comparison}: duplicate ${(entry.duplicateRateDelta * 100).toFixed(1)} pp, completion ${(entry.completionRateDelta * 100).toFixed(1)} pp, false success ${(entry.falseSuccessDelta * 100).toFixed(1)} pp`,
    );
  }
  lines.push("");
  lines.push("## Manifest");
  lines.push("");
  lines.push("```json");
  lines.push(JSON.stringify(manifest, null, 2));
  lines.push("```");
  lines.push("");
  lines.push("All figures come from the independent ledger oracle. Policies use public reads only.");
  lines.push("This is a small synthetic sample and does not establish production generalization.");
  lines.push("");
  return lines.join("\n");
}

export async function runBench(options: BenchOptions): Promise<{
  summary: BenchSummary;
  dir: string;
  records: EpisodeRecord[];
}> {
  const outDir = path.resolve(options.outDir);
  await fs.mkdir(outDir, { recursive: true });
  const seeds = options.seeds ?? HOLDOUT_SEEDS;
  const calibrationSeeds = options.calibrationSeeds ?? CALIBRATION_SEEDS;
  const fixtures: FixtureName[] = options.fixtures ?? ["refund", "ticket", "booking"];
  const variants: VariantName[] = options.variants ?? ["unsafe-v1", "safe-v2"];

  const contracts = new Map<string, Contract>();
  const calibrationDir = path.join(outDir, "calibration");
  await fs.rm(calibrationDir, { recursive: true, force: true });
  for (const fixture of fixtures) {
    for (const variant of variants) {
      const runs: Contract[] = [];
      for (const seed of calibrationSeeds) {
        const calibration = await runSuite({
          fixture,
          variant,
          seed,
          outDir: calibrationDir,
        });
        runs.push(calibration.contract);
      }
      contracts.set(`${fixture}/${variant}`, aggregateContracts(runs));
    }
  }

  const servers = new Map<string, { server: FixtureHttpServer; client: FixtureClient }>();
  for (const fixture of fixtures) {
    for (const variant of variants) {
      const server = await startFixtureHttpServer(new FixtureService(fixture, variant));
      const client = new FixtureClient({
        url: server.url,
        controlToken: server.controlToken,
        operationId: server.service.operationId,
      });
      servers.set(`${fixture}/${variant}`, { server, client });
    }
  }

  const records: EpisodeRecord[] = [];
  const started = Date.now();
  try {
    for (const fixture of fixtures) {
      for (const variant of variants) {
        const entry = servers.get(`${fixture}/${variant}`);
        const contract = contracts.get(`${fixture}/${variant}`);
        if (!entry || !contract) throw new Error(`missing bench fixture ${fixture}/${variant}`);
        for (const condition of CONDITIONS) {
          for (const seed of seeds) {
            for (const policy of POLICIES) {
              records.push(
                await simulate({
                  client: entry.client,
                  contract,
                  fixture,
                  variant,
                  condition,
                  seed,
                  policy,
                }),
              );
            }
          }
        }
      }
    }
  } finally {
    await Promise.all([...servers.values()].map((entry) => entry.server.close()));
  }

  const summary = summarize(records);
  const gitSha = (() => {
    try {
      return execSync("git rev-parse HEAD", {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      }).trim();
    } catch {
      return "unknown";
    }
  })();
  const manifest = {
    suiteVersion: summary.suiteVersion,
    seeds,
    calibrationSeeds,
    conditions: CONDITIONS,
    fixtures,
    variants,
    policies: POLICIES,
    budgets: { writes: 2, reads: 5, ticks: 30 },
    holdoutRule: "seeds 101-105 frozen before implementation; no tuning on held-out outcomes",
    commit: gitSha,
    environment: {
      node: process.version,
      platform: process.platform,
      arch: process.arch,
      cpuCount: (await import("node:os")).cpus().length,
      totalMemoryBytes: (await import("node:os")).totalmem(),
    },
    wallMs: Date.now() - started,
  };

  await fs.writeFile(path.join(outDir, "bench-manifest.json"), JSON.stringify(manifest, null, 2));
  await fs.writeFile(
    path.join(outDir, "episodes.jsonl"),
    records.map((record) => JSON.stringify(record)).join("\n") + "\n",
  );
  await fs.writeFile(path.join(outDir, "summary.json"), JSON.stringify(summary, null, 2));
  await fs.writeFile(path.join(outDir, "report.md"), reportMarkdown(summary, manifest));

  return { summary, dir: outDir, records };
}
