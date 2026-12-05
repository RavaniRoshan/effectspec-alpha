import {
  CLAIM_DEFINITIONS,
  digestOf,
  evaluateClaims,
  type Claim,
  type ClaimId,
  type ClaimStatus,
  type Contract,
  type Discovery,
  type FixtureName,
  type ScenarioResult,
  type Scope,
  type VariantName,
} from "@effectspec/domain";

export const CORE_CLAIMS: ClaimId[] = ["C01", "C02", "C03", "C04", "C05", "C06", "C08"];

export interface BuildContractInput {
  discovery: Discovery;
  fixture: FixtureName;
  variant: VariantName;
  scenarios: ScenarioResult[];
  seed: number;
  runId: string;
  createdAt: string;
  validUntil: string;
}

export function buildScope(input: BuildContractInput): Scope {
  const { discovery } = input;
  return {
    providerId: discovery.providerId,
    operationId: discovery.operationId,
    protocol: discovery.protocol,
    protocolVersion: discovery.protocolVersion,
    serviceVersion: discovery.serviceVersion,
    schemaDigest: discovery.schemaDigest,
    adapterDigest: digestOf({
      fixture: input.fixture,
      protocol: discovery.protocol,
      operationId: discovery.operationId,
      suite: "core",
      suiteVersion: "v0.1",
    }),
    inputClassDigest: digestOf({
      operationId: discovery.operationId,
      inputSchema: discovery.inputSchema,
    }),
    environmentId: "local-loopback-synthetic",
    keyScope: "operation+target",
    retentionTicks: 1_000,
    consistencyModel:
      typeof discovery.declaredAnnotations["consistency-model"] === "string"
        ? (discovery.declaredAnnotations["consistency-model"] as string)
        : "unspecified",
    inFlightBoundTicks: 30,
    scenarioSuite: "core",
    scenarioSuiteVersion: "v0.1",
    faultConditions: input.scenarios.map((scenario) => scenario.id),
    testedRanges: {
      readLagTicks: "0..4",
      lateCommitTicks: "0..10",
      quiesceTicks: "30",
    },
    evidenceSeeds: [input.seed],
    runId: input.runId,
    createdAt: input.createdAt,
    validUntil: input.validUntil,
  };
}

export function normalizedScopeOf(scope: Scope): Record<string, unknown> {
  return {
    providerId: scope.providerId,
    operationId: scope.operationId,
    protocol: scope.protocol,
    protocolVersion: scope.protocolVersion,
    serviceVersion: scope.serviceVersion,
    schemaDigest: scope.schemaDigest,
    adapterDigest: scope.adapterDigest,
    inputClassDigest: scope.inputClassDigest,
    environmentId: scope.environmentId,
    keyScope: scope.keyScope,
    retentionTicks: scope.retentionTicks,
    consistencyModel: scope.consistencyModel,
    inFlightBoundTicks: scope.inFlightBoundTicks,
    scenarioSuite: scope.scenarioSuite,
    scenarioSuiteVersion: scope.scenarioSuiteVersion,
    faultConditions: scope.faultConditions,
    testedRanges: scope.testedRanges,
    evidenceSeeds: scope.evidenceSeeds,
  };
}

export function buildContract(input: BuildContractInput): Contract {
  const scope = buildScope(input);
  const normalizedScope = normalizedScopeOf(scope);
  const scopeId = digestOf(normalizedScope);
  const evidenceDigest = digestOf(
    [...input.scenarios]
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((scenario) => scenario.normalizedDigest),
  );

  const definitions = CORE_CLAIMS.map((claimId) => CLAIM_DEFINITIONS[claimId]);
  const claims = evaluateClaims(definitions, input.scenarios, {
    scopeValid: true,
    validUntil: input.validUntil,
    now: input.createdAt,
    trusted: true,
  }).map((claim) => ({ ...claim, scopeId }));

  const limitations = [
    "Synthetic controlled fixtures only; not evidence about arbitrary production APIs.",
    "A contract is a finite empirical statement, not a guarantee, certification or exactly-once proof.",
    "Logical ticks model the tested fault profile; wall-clock network behavior is not claimed.",
    "Evidence hashes detect mismatch, not source identity or authenticity.",
  ];

  const contractId = digestOf({
    formatVersion: "effectspec.v0.1",
    scope: normalizedScope,
    declared: input.discovery.declaredAnnotations,
    claims,
    evidenceDigest,
    limitations,
  });

  return {
    formatVersion: "effectspec.v0.1",
    contractId,
    scope,
    declared: input.discovery.declaredAnnotations,
    claims,
    evidenceDigest,
    createdAt: input.createdAt,
    validUntil: input.validUntil,
    sourceRunId: input.runId,
    provenance: "synthetic",
    limitations,
  };
}

function unique<T>(values: T[]): T[] {
  return [...new Set(values)];
}

export function aggregateContracts(contracts: Contract[]): Contract {
  if (contracts.length === 0) {
    throw new Error("aggregateContracts requires at least one contract");
  }
  const first = contracts[0] as Contract;
  const baseScopeDigest = digestOf(
    normalizedScopeOf({ ...first.scope, evidenceSeeds: [] }),
  );
  for (const contract of contracts) {
    if (
      digestOf(normalizedScopeOf({ ...contract.scope, evidenceSeeds: [] })) !==
      baseScopeDigest
    ) {
      throw new Error("cannot aggregate contracts with different scopes");
    }
    if (digestOf(contract.declared) !== digestOf(first.declared)) {
      throw new Error("cannot aggregate contracts with different declared metadata");
    }
  }

  const evidenceSeeds = unique(
    contracts.flatMap((contract) => contract.scope.evidenceSeeds),
  ).sort((a, b) => a - b);
  const createdAt = contracts
    .map((contract) => contract.createdAt)
    .sort()
    .slice(-1)[0] as string;
  const validUntil = contracts
    .map((contract) => contract.validUntil)
    .sort()[0] as string;
  const runId = `aggregate-${digestOf(contracts.map((contract) => contract.contractId).sort()).slice(0, 12)}`;
  const scope: Scope = { ...first.scope, evidenceSeeds, runId, createdAt, validUntil };
  const scopeId = digestOf(normalizedScopeOf(scope));

  const claimIds = unique(
    contracts.flatMap((contract) => contract.claims.map((claim) => claim.claimId)),
  );
  const claims = claimIds.map((claimId) => {
    const entries = contracts.map((contract) =>
      contract.claims.find((claim) => claim.claimId === claimId),
    );
    if (entries.some((entry) => entry === undefined)) {
      throw new Error(`claim ${claimId} is missing from a calibration contract`);
    }
    const present = entries as Claim[];
    const statuses = new Set(present.map((claim) => claim.observedStatus));
    const observedStatus: ClaimStatus = statuses.has("failed")
      ? "failed"
      : [...statuses].every((status) => status === "verified_in_scope")
        ? "verified_in_scope"
        : "unknown";
    return {
      ...(present[0] as Claim),
      observedStatus,
      unknownReasons:
        observedStatus === "unknown"
          ? unique(present.flatMap((claim) => claim.unknownReasons))
          : [],
      evidenceRefs: unique(present.flatMap((claim) => claim.evidenceRefs)),
      counterexampleRefs: unique(
        present.flatMap((claim) => claim.counterexampleRefs),
      ),
      scopeId,
    };
  });

  const evidenceDigest = digestOf(
    contracts.map((contract) => contract.evidenceDigest).sort(),
  );
  const contractId = digestOf({
    formatVersion: "effectspec.v0.1",
    scope: normalizedScopeOf(scope),
    declared: first.declared,
    claims,
    evidenceDigest,
    limitations: first.limitations,
  });

  return {
    ...first,
    contractId,
    scope,
    claims,
    evidenceDigest,
    createdAt,
    validUntil,
    sourceRunId: runId,
  };
}
