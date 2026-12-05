import {
  decideRecovery,
  digestOf,
  type Contract,
  type FixtureName,
  type PublicObservation,
  type PublicRead,
  type RecoveryDecision,
  type VariantName,
} from "@effectspec/domain";
import { FIXTURE_DEFINITIONS, FixtureService, startFixtureHttpServer } from "@effectspec/fixtures";
import { FixtureClient } from "./http-client.js";
import { buildPayload } from "./scenarios.js";

export type RecoveryPolicyName = "blind_retry" | "conservative" | "rule_only" | "contract";

export interface RecoveryEpisodeResult {
  policy: RecoveryPolicyName;
  finalOutcome: "confirmed" | "rejected" | "unknown";
  effectCount: number;
  duplicate: boolean;
  correctEffect: boolean;
  writes: number;
  reads: number;
  decisionTrace: string[];
}

export interface RecoveryEpisodeOptions {
  fixture: FixtureName;
  variant: VariantName;
  seed: number;
  policy: RecoveryPolicyName;
  contract?: Contract;
  namespaceSuffix?: string;
}

function recoveryIntent(fixture: FixtureName, seed: number) {
  const target = `target-${fixture}-${seed}`;
  const payload = buildPayload(fixture, seed, 3);
  return {
    intentId: `recover-${fixture}-${seed}`,
    key: `recover-key-${fixture}-${seed}`,
    target,
    payload,
    payloadDigest: digestOf({
      operationId: FIXTURE_DEFINITIONS[fixture].operationId,
      target,
      payload,
    }),
  };
}

function summarizeEffects(
  effects: Array<{ correlationId: string; target: string; delta: number }>,
  intent: { intentId: string; target: string },
  expectedDelta: number,
): { count: number; correct: boolean } {
  const matching = effects.filter(
    (effect) =>
      effect.correlationId === intent.intentId &&
      effect.target === intent.target &&
      effect.delta === expectedDelta,
  );
  return { count: matching.length, correct: matching.length === 1 };
}

function deltaFor(fixture: FixtureName, payload: Record<string, unknown>): number {
  if (fixture === "refund") return payload.amountCents as number;
  return 1;
}

async function runWithClient(
  client: FixtureClient,
  options: RecoveryEpisodeOptions,
): Promise<RecoveryEpisodeResult> {
  const { fixture, seed, policy, contract } = options;
  const namespace = `recovery__${policy}__${fixture}__${seed}__${options.namespaceSuffix ?? "a"}`;
  const intent = recoveryIntent(fixture, seed);
  const expectedDelta = deltaFor(fixture, intent.payload);
  await client.reset(namespace);
  const trace: string[] = [];
  let writes = 0;
  let reads = 0;

  const first = await client.write(namespace, {
    intentId: intent.intentId,
    key: intent.key,
    target: intent.target,
    payload: intent.payload,
    fault: { mode: "lost_after_commit", readLagTicks: 0 },
  });
  writes += 1;
  trace.push(`write:1:${first.transport}`);

  let outcome: RecoveryEpisodeResult["finalOutcome"] = "unknown";

  if (policy === "blind_retry") {
    const retry = await client.write(namespace, {
      intentId: intent.intentId,
      key: intent.key,
      target: intent.target,
      payload: intent.payload,
      fault: { mode: "normal" },
    });
    writes += 1;
    trace.push(`retry:2:${retry.transport}:${retry.status ?? 0}`);
    outcome = retry.transport === "response" && (retry.status ?? 0) < 300 ? "confirmed" : "unknown";
  } else if (policy === "conservative") {
    const read = await client.read(namespace, intent.intentId, 0);
    reads += 1;
    trace.push(`read:1:${read.found ? "found" : "absent"}`);
    outcome =
      read.found &&
      read.target === intent.target &&
      read.payloadDigest === intent.payloadDigest
        ? "confirmed"
        : "unknown";
  } else if (policy === "rule_only") {
    const read = await client.read(namespace, intent.intentId, 0);
    reads += 1;
    trace.push(`read:1:${read.found ? "found" : "absent"}`);
    if (read.found) outcome = "confirmed";
    else {
      const retry = await client.write(namespace, {
        intentId: intent.intentId,
        key: intent.key,
        target: intent.target,
        payload: intent.payload,
        fault: { mode: "normal" },
      });
      writes += 1;
      trace.push(`retry:2:${retry.transport}:${retry.status ?? 0}`);
      outcome = retry.transport === "response" && (retry.status ?? 0) < 300 ? "confirmed" : "unknown";
    }
  } else {
    if (!contract) throw new Error("contract policy requires a contract");
    const observation: PublicObservation = {
      transport: "lost",
      reads: [],
      elapsedTicks: 0,
    };
    let remaining = { writes: 2 - writes, reads: 5, ticks: 30 };
    let decision: RecoveryDecision | undefined;
    for (let step = 0; step < 8; step += 1) {
      decision = decideRecovery({
        contract,
        intent: {
          intentId: intent.intentId,
          key: intent.key,
          payloadDigest: intent.payloadDigest,
          target: intent.target,
          kind: fixture,
        },
        observation,
        remaining,
        readPathAvailable: true,
        readFreshnessMet: true,
        inFlightBoundMet: true,
        withinKeyWindow: true,
      });
      trace.push(`decide:${decision.action}:${decision.reasonCode}`);
      if (decision.action === "confirm") {
        outcome = "confirmed";
        break;
      }
      if (decision.action === "reject") {
        outcome = "rejected";
        break;
      }
      if (decision.action === "stop_unknown") {
        outcome = "unknown";
        break;
      }
      if (decision.action === "read") {
        const read: PublicRead = await client.read(namespace, intent.intentId, observation.elapsedTicks);
        reads += 1;
        observation.reads.push(read);
        remaining = { ...remaining, reads: remaining.reads - 1 };
        trace.push(`read:${reads}:${read.found ? "found" : "absent"}`);
        continue;
      }
      if (decision.action === "retry_same_key") {
        const retry = await client.write(namespace, {
          intentId: intent.intentId,
          key: intent.key,
          target: intent.target,
          payload: intent.payload,
          fault: { mode: "normal" },
        });
        writes += 1;
        remaining = { ...remaining, writes: remaining.writes - 1 };
        trace.push(`retry:${writes}:${retry.transport}:${retry.status ?? 0}`);
        observation.transport =
          retry.transport === "response" ? "response" : retry.transport === "timeout" ? "timeout" : "error";
        observation.response =
          retry.transport === "response"
            ? {
                status: retry.status ?? 0,
                intentId: retry.body?.intentId,
                target: retry.body?.target,
                payloadDigest: retry.body?.payloadDigest,
                effectId: retry.body?.effectId,
                observedTick: retry.body?.observedTick,
              }
            : undefined;
      }
    }
  }

  const effects = await client.ledger(namespace);
  const summary = summarizeEffects(effects, intent, expectedDelta);
  return {
    policy,
    finalOutcome: outcome,
    effectCount: summary.count,
    duplicate: summary.count > 1,
    correctEffect: summary.correct,
    writes,
    reads,
    decisionTrace: trace,
  };
}

export async function runRecoveryEpisode(
  options: RecoveryEpisodeOptions,
): Promise<RecoveryEpisodeResult> {
  const server = await startFixtureHttpServer(new FixtureService(options.fixture, options.variant));
  try {
    const client = new FixtureClient({
      url: server.url,
      controlToken: server.controlToken,
      operationId: server.service.operationId,
    });
    return await runWithClient(client, options);
  } finally {
    await server.close();
  }
}

export async function runRecoveryComparison(
  contract: Contract,
  fixture: FixtureName,
  variant: VariantName,
  seed: number,
): Promise<RecoveryEpisodeResult[]> {
  return Promise.all([
    runRecoveryEpisode({ fixture, variant, seed, policy: "blind_retry" }),
    runRecoveryEpisode({ fixture, variant, seed, policy: "conservative" }),
    runRecoveryEpisode({ fixture, variant, seed, policy: "contract", contract }),
  ]);
}
