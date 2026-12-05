import type {
  Claim,
  ClaimId,
  ClaimStatus,
  Contract,
  PredicateResult,
  ScenarioResult,
  Scope,
} from "@effectspec/domain";

export function predicate(name: string, ok: boolean, expected: unknown = true): PredicateResult {
  return { predicate: name, expected, actual: ok, ok };
}

export function makeScenario(
  id: string,
  overrides: Partial<ScenarioResult> = {},
): ScenarioResult {
  return {
    id,
    seed: 7,
    status: "completed",
    preconditionsMet: true,
    events: [`planned:${id}`],
    oracleCoverage: true,
    beforeDigest: "before",
    afterDigest: "after",
    observedEffectCount: 1,
    pendingCount: 0,
    publicReads: [],
    faultTriggered: true,
    predicateResults: [predicate(`${id}_ok`, true)],
    unknownReasons: [],
    normalizedDigest: `${id}-digest`,
    ...overrides,
  };
}

export function makeScope(overrides: Partial<Scope> = {}): Scope {
  const now = new Date("2026-12-05T10:00:00Z");
  return {
    providerId: "effectspec.fixtures",
    operationId: "issue_refund",
    protocol: "http",
    protocolVersion: "http/1.1",
    serviceVersion: "safe-v2",
    schemaDigest: "schema-a",
    adapterDigest: "adapter-a",
    inputClassDigest: "input-a",
    environmentId: "local-loopback-synthetic",
    keyScope: "operation+target",
    retentionTicks: 1000,
    consistencyModel: "eventual",
    inFlightBoundTicks: 30,
    scenarioSuite: "core",
    scenarioSuiteVersion: "v0.1",
    faultConditions: ["F01"],
    testedRanges: { readLagTicks: "0..4" },
    evidenceSeeds: [7],
    runId: "run-a",
    createdAt: now.toISOString(),
    validUntil: new Date(now.getTime() + 86_400_000).toISOString(),
    ...overrides,
  };
}

export function makeClaim(claimId: ClaimId, status: ClaimStatus): Claim {
  return {
    claimId,
    statement: `claim ${claimId}`,
    observedStatus: status,
    unknownReasons: [],
    requiredScenarioIds: ["F01"],
    evidenceRefs: ["F01"],
    assumptions: ["test assumption"],
    counterexampleRefs: [],
    scopeId: "scope-a",
    recommendation: "reconcile_then_decide",
  };
}

export function makeContract(
  statuses: Partial<Record<ClaimId, ClaimStatus>>,
  overrides: Partial<Contract> = {},
): Contract {
  const scope = makeScope(overrides.scope);
  const claims = Object.entries(statuses).map(([claimId, status]) =>
    makeClaim(claimId as ClaimId, status as ClaimStatus),
  );
  return {
    formatVersion: "effectspec.v0.1",
    contractId: `contract-${claims.map((claim) => `${claim.claimId}:${claim.observedStatus}`).join("-")}`,
    scope,
    declared: { idempotent: true },
    claims,
    evidenceDigest: "evidence",
    createdAt: scope.createdAt,
    validUntil: scope.validUntil,
    sourceRunId: scope.runId,
    provenance: "synthetic",
    limitations: ["synthetic"],
    ...overrides,
  };
}
