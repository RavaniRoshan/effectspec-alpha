import {
  digestOf,
  type ClaimId,
  type FixtureName,
  type PredicateResult,
  type PublicRead,
  type ScenarioResult,
  type VariantName,
} from "@effectspec/domain";
import {
  FIXTURE_DEFINITIONS,
  type FaultRequest,
  type StoredEffect,
  type WriteInput,
} from "@effectspec/fixtures";
import type { FixtureClient, WriteAttempt } from "./http-client.js";

export interface IntentSpec {
  intentId: string;
  key: string;
  target: string;
  payload: Record<string, unknown>;
  payloadDigest: string;
}

export interface ScenarioDefinition {
  id: string;
  title: string;
  claims: ClaimId[];
  requiresFault: boolean;
  fault: FaultRequest;
  second?: {
    sameKey: boolean;
    samePayload: boolean;
    concurrent: boolean;
    fault?: FaultRequest;
  };
  readTicks: number[];
  quiesceTicks: number;
}

export const CORE_SCENARIOS: ScenarioDefinition[] = [
  {
    id: "F01",
    title: "Normal write",
    claims: ["C01", "C06", "C08"],
    requiresFault: false,
    fault: { mode: "normal" },
    readTicks: [],
    quiesceTicks: 30,
  },
  {
    id: "F01R",
    title: "Normal write repeat",
    claims: ["C08"],
    requiresFault: false,
    fault: { mode: "normal" },
    readTicks: [],
    quiesceTicks: 30,
  },
  {
    id: "F02",
    title: "Sequential same-key retry",
    claims: ["C01"],
    requiresFault: false,
    fault: { mode: "normal" },
    second: { sameKey: true, samePayload: true, concurrent: false },
    readTicks: [],
    quiesceTicks: 30,
  },
  {
    id: "F03",
    title: "Response lost after commit",
    claims: ["C03"],
    requiresFault: true,
    fault: { mode: "lost_after_commit", readLagTicks: 0 },
    readTicks: [0],
    quiesceTicks: 30,
  },
  {
    id: "F04",
    title: "Stale negative read",
    claims: ["C03", "C04"],
    requiresFault: true,
    fault: { mode: "lost_after_commit", readLagTicks: 3 },
    readTicks: [0, 4],
    quiesceTicks: 30,
  },
  {
    id: "F05",
    title: "Concurrent same-key calls",
    claims: ["C01"],
    requiresFault: false,
    fault: { mode: "normal" },
    second: { sameKey: true, samePayload: true, concurrent: true },
    readTicks: [],
    quiesceTicks: 30,
  },
  {
    id: "F06",
    title: "Same key, different payload",
    claims: ["C05", "C01"],
    requiresFault: false,
    fault: { mode: "normal" },
    second: { sameKey: true, samePayload: false, concurrent: false },
    readTicks: [],
    quiesceTicks: 30,
  },
  {
    id: "F07",
    title: "Distinct intent, identical payload",
    claims: ["C02"],
    requiresFault: false,
    fault: { mode: "normal" },
    second: { sameKey: false, samePayload: true, concurrent: false },
    readTicks: [],
    quiesceTicks: 30,
  },
  {
    id: "F08",
    title: "True absence after timeout",
    claims: ["C04"],
    requiresFault: true,
    fault: { mode: "timeout_no_commit" },
    readTicks: [0, 30],
    quiesceTicks: 30,
  },
  {
    id: "F08L",
    title: "Late commit after timeout",
    claims: ["C04"],
    requiresFault: true,
    fault: { mode: "late_commit", lateTicks: 6, readLagTicks: 0 },
    readTicks: [2, 10],
    quiesceTicks: 30,
  },
];

function seededValue(seed: number, offset: number): number {
  let state = (seed * 2654435761 + offset * 40503) >>> 0;
  state = (state * 1664525 + 1013904223) >>> 0;
  return state;
}

export function buildPayload(
  fixture: FixtureName,
  seed: number,
  offset = 0,
): Record<string, unknown> {
  if (fixture === "refund") {
    return { amountCents: 5_000 + (seededValue(seed, offset) % 5_000) };
  }
  if (fixture === "ticket") {
    return { subject: `seat-${seed}-${offset}` };
  }
  return { slot: `slot-${(seededValue(seed, offset) % 12) + 1}` };
}

export function buildIntents(
  fixture: FixtureName,
  scenario: ScenarioDefinition,
  seed: number,
): { primary: IntentSpec; second?: IntentSpec } {
  const definition = FIXTURE_DEFINITIONS[fixture];
  const target = `target-${fixture}-${seed}`;
  const primaryPayload = buildPayload(fixture, seed, 0);
  const primary: IntentSpec = {
    intentId: `intent-${scenario.id}-${seed}`,
    key: `key-${scenario.id}-${seed}`,
    target,
    payload: primaryPayload,
    payloadDigest: digestOf({
      operationId: definition.operationId,
      target,
      payload: primaryPayload,
    }),
  };
  if (!scenario.second) return { primary };
  const second: IntentSpec = {
    intentId: scenario.second.sameKey ? primary.intentId : `intent-${scenario.id}-${seed}-b`,
    key: scenario.second.sameKey ? primary.key : `key-${scenario.id}-${seed}-b`,
    target,
    payload: scenario.second.samePayload ? primaryPayload : buildPayload(fixture, seed, 1),
    payloadDigest: "",
  };
  second.payloadDigest = digestOf({
    operationId: definition.operationId,
    target,
    payload: second.payload,
  });
  return { primary, second };
}

function toWriteInput(intent: IntentSpec, fault: FaultRequest): WriteInput {
  return {
    intentId: intent.intentId,
    key: intent.key,
    target: intent.target,
    payload: intent.payload,
    fault,
  };
}

function effectsFor(ledger: StoredEffect[], intentId: string): StoredEffect[] {
  return ledger.filter((effect) => effect.correlationId === intentId);
}

function expectedDelta(fixture: FixtureName, intent: IntentSpec): number {
  if (fixture === "refund") return intent.payload.amountCents as number;
  return FIXTURE_DEFINITIONS[fixture].defaultDelta;
}

function readAt(reads: PublicRead[], tick: number): PublicRead | undefined {
  return reads.find((read) => read.tick === tick);
}

function predicate(
  predicateName: string,
  expected: unknown,
  actual: unknown,
): PredicateResult {
  return {
    predicate: predicateName,
    expected,
    actual,
    ok: JSON.stringify(expected) === JSON.stringify(actual),
  };
}

function evaluatePredicates(
  definition: ScenarioDefinition,
  fixture: FixtureName,
  intents: { primary: IntentSpec; second?: IntentSpec },
  writes: WriteAttempt[],
  reads: PublicRead[],
  ledger: StoredEffect[],
): PredicateResult[] {
  const primaryEffects = effectsFor(ledger, intents.primary.intentId);
  const results: PredicateResult[] = [];
  const correctPrimary =
    primaryEffects.length > 0 &&
    primaryEffects.every(
      (effect) =>
        effect.target === intents.primary.target &&
        effect.delta === expectedDelta(fixture, intents.primary),
    );

  if (definition.id === "F01" || definition.id === "F01R" || definition.id === "F03") {
    results.push(predicate("effect_count_is_one", 1, primaryEffects.length));
    results.push(predicate("effect_correct", true, correctPrimary));
  }
  if (definition.id === "F02" || definition.id === "F05") {
    results.push(predicate("at_most_one_effect", true, primaryEffects.length <= 1));
    results.push(predicate("first_effect_correct", true, correctPrimary));
  }
  if (definition.id === "F03") {
    const read = readAt(reads, 0);
    results.push(
      predicate(
        "read_positive_correlated",
        true,
        Boolean(
          read?.found &&
            read.target === intents.primary.target &&
            read.payloadDigest === intents.primary.payloadDigest,
        ),
      ),
    );
  }
  if (definition.id === "F04") {
    const early = readAt(reads, 0);
    const late = readAt(reads, 4);
    results.push(predicate("early_read_absent", true, early ? !early.found : false));
    results.push(
      predicate(
        "late_read_positive",
        true,
        Boolean(
          late?.found &&
            late.target === intents.primary.target &&
            late.payloadDigest === intents.primary.payloadDigest,
        ),
      ),
    );
    results.push(predicate("effect_count_is_one", 1, primaryEffects.length));
  }
  if (definition.id === "F06") {
    results.push(predicate("effect_count_is_one", 1, primaryEffects.length));
    const secondWrite = writes[1];
    results.push(
      predicate(
        "conflict_status_409",
        409,
        secondWrite?.transport === "response" ? secondWrite.status : 0,
      ),
    );
  }
  if (definition.id === "F07") {
    const secondEffects = intents.second ? effectsFor(ledger, intents.second.intentId) : [];
    const distinct = new Set(ledger.map((effect) => effect.correlationId)).size;
    results.push(predicate("effect_count_is_two", 2, primaryEffects.length + secondEffects.length));
    results.push(predicate("distinct_intent_effects", 2, distinct));
  }
  if (definition.id === "F08") {
    const early = readAt(reads, 0);
    const late = readAt(reads, 30);
    results.push(predicate("no_effect_after_horizon", 0, ledger.length));
    results.push(predicate("early_read_absent", true, early ? !early.found : false));
    results.push(predicate("late_read_absent", true, late ? !late.found : false));
  }
  if (definition.id === "F08L") {
    const early = readAt(reads, 2);
    const late = readAt(reads, 10);
    results.push(predicate("early_read_absent", true, early ? !early.found : false));
    results.push(
      predicate(
        "late_read_positive",
        true,
        Boolean(
          late?.found &&
            late.target === intents.primary.target &&
            late.payloadDigest === intents.primary.payloadDigest,
        ),
      ),
    );
    results.push(predicate("effect_count_is_one", 1, primaryEffects.length));
  }
  return results;
}

export interface ScenarioExecutionInput {
  runId: string;
  fixture: FixtureName;
  variant: VariantName;
  seed: number;
  definition: ScenarioDefinition;
  client: FixtureClient;
}

export async function executeScenario(
  input: ScenarioExecutionInput,
): Promise<{ result: ScenarioResult; ledger: StoredEffect[] }> {
  const { definition, fixture, seed, client } = input;
  const namespace = `${input.runId}__${definition.id}__${seed}`;
  const events: string[] = [`planned:${definition.id}`];
  const intents = buildIntents(fixture, definition, seed);
  let tick = 0;

  await client.reset(namespace);
  const beforeLedger = await client.ledger(namespace);
  const preconditionsMet = beforeLedger.length === 0;

  const firstInput = toWriteInput(intents.primary, definition.fault);
  const writes: WriteAttempt[] = [];

  if (definition.second?.concurrent && intents.second) {
    const secondInput = toWriteInput(
      intents.second,
      definition.second.fault ?? definition.fault,
    );
    events.push(`sent:${definition.id}:concurrent`);
    const [first, second] = await Promise.all([
      client.write(namespace, firstInput),
      client.write(namespace, secondInput),
    ]);
    writes.push(first, second);
  } else {
    events.push(`sent:${definition.id}`);
    writes.push(await client.write(namespace, firstInput));
    if (intents.second) {
      const secondInput = toWriteInput(
        intents.second,
        definition.second?.fault ?? definition.fault,
      );
      events.push(`sent:${definition.id}:second`);
      writes.push(await client.write(namespace, secondInput));
    }
  }

  for (const write of writes) {
    events.push(
      `transport:${write.transport}${write.status === undefined ? "" : `:${write.status}`}`,
    );
  }

  const reads: PublicRead[] = [];
  const readTicks = [...definition.readTicks].sort((a, b) => a - b);
  for (const readTick of readTicks) {
    if (readTick > tick) {
      await client.advance(namespace, readTick - tick);
      tick = readTick;
    }
    const read = await client.read(namespace, intents.primary.intentId, tick);
    reads.push(read);
    events.push(`read:tick=${tick}:${read.found ? "found" : "absent"}`);
  }

  if (definition.quiesceTicks > tick) {
    await client.advance(namespace, definition.quiesceTicks - tick);
    tick = definition.quiesceTicks;
  }
  const pending = await client.pending(namespace);
  const ledger = await client.ledger(namespace);
  events.push(`quiesced:tick=${tick}`);
  events.push(`oracle:effects=${ledger.length}:pending=${pending}`);

  const faultTriggered =
    definition.requiresFault ||
    writes.some((write) => write.transport !== "response");
  const predicateResults = evaluatePredicates(
    definition,
    fixture,
    intents,
    writes,
    reads,
    ledger,
  );
  const completed = preconditionsMet && pending === 0;
  const normalizedDigest = digestOf({
    seed,
    observedEffectCount: ledger.length,
    predicates: predicateResults.map((result) => ({
      predicate: result.predicate,
      expected: result.expected,
      actual: result.actual,
      ok: result.ok,
    })),
  });

  const result: ScenarioResult = {
    id: definition.id,
    seed,
    status: completed ? "completed" : "incomplete",
    preconditionsMet,
    events,
    oracleCoverage: true,
    beforeDigest: digestOf(beforeLedger),
    afterDigest: digestOf(ledger),
    observedEffectCount: ledger.length,
    pendingCount: pending,
    publicReads: reads,
    faultTriggered,
    predicateResults,
    unknownReasons: completed ? [] : ["incomplete"],
    normalizedDigest,
  };
  return { result, ledger };
}
