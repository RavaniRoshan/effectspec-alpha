import type {
  Claim,
  ClaimId,
  ClaimStatus,
  Recommendation,
  ScenarioResult,
  UnknownReason,
} from "./types.js";

export interface ClaimDefinition {
  claimId: ClaimId;
  statement: string;
  requiredScenarioIds: string[];
  requiresFault?: boolean;
  assumptions: string[];
  recommendation: Recommendation;
}

export const CLAIM_DEFINITIONS: Record<ClaimId, ClaimDefinition> = {
  C01: {
    claimId: "C01",
    statement:
      "Same logical intent, same key and same canonical payload within the declared window create at most one effect.",
    requiredScenarioIds: ["F01", "F02", "F05"],
    assumptions: [
      "The key is scoped to the tested operation and target.",
      "Concurrent calls interleave deterministically within the tested bound.",
    ],
    recommendation: "retry_same_key_permitted",
  },
  C02: {
    claimId: "C02",
    statement: "Distinct intent keys with identical payloads are treated as distinct intents.",
    requiredScenarioIds: ["F07"],
    assumptions: ["Intent identity is carried by the key, not by payload equality."],
    recommendation: "reconcile_then_decide",
  },
  C03: {
    claimId: "C03",
    statement:
      "Post-commit response loss can be reconciled by a correlated authoritative positive read.",
    requiredScenarioIds: ["F03", "F04"],
    requiresFault: true,
    assumptions: [
      "The public read identifies the operation, target and canonical intent data.",
      "The read path is available to the recovery policy.",
    ],
    recommendation: "reconcile_then_decide",
  },
  C04: {
    claimId: "C04",
    statement:
      "A negative read after documented read lag and a bounded in-flight horizon supports retry after verified absence.",
    requiredScenarioIds: ["F04", "F08"],
    requiresFault: true,
    assumptions: [
      "The in-flight bound and read freshness are explicitly declared and tested.",
      "Absence is observed independently at quiescence.",
    ],
    recommendation: "retry_same_key_permitted",
  },
  C05: {
    claimId: "C05",
    statement:
      "Same key with a different payload is rejected as a conflict without a second effect.",
    requiredScenarioIds: ["F06"],
    assumptions: ["The key is stable across the conflict attempt."],
    recommendation: "stop_unknown",
  },
  C06: {
    claimId: "C06",
    statement: "The declared effect is at most one and correct for a normal call.",
    requiredScenarioIds: ["F01"],
    assumptions: ["The request payload is valid and within the tested input class."],
    recommendation: "reconcile_then_decide",
  },
  C07: {
    claimId: "C07",
    statement:
      "The recovery policy completes or stops with unknown without an unsupported success claim.",
    requiredScenarioIds: [],
    assumptions: ["This is a policy evaluation, never a service capability."],
    recommendation: "not_applicable",
  },
  C08: {
    claimId: "C08",
    statement: "Observation supports repeatability within the exact fault profile.",
    requiredScenarioIds: ["F01", "F01R"],
    assumptions: ["The same config and seed produce the same normalized logical digest."],
    recommendation: "reconcile_then_decide",
  },
};

export interface EvaluateOptions {
  scopeValid: boolean;
  validUntil?: string;
  now?: string;
  trusted?: boolean;
}

function evidenceRefsFor(scenario: ScenarioResult): string[] {
  return [
    scenario.id,
    ...scenario.predicateResults.map((result) => `${scenario.id}:${result.predicate}`),
  ];
}

function counterexampleRefsFor(scenario: ScenarioResult): string[] {
  return scenario.predicateResults
    .filter((result) => !result.ok)
    .map((result) => `${scenario.id}:${result.predicate}`);
}

export function evaluateClaim(
  definition: ClaimDefinition,
  scenarios: ScenarioResult[],
  options: EvaluateOptions,
): Claim {
  const base = {
    claimId: definition.claimId,
    statement: definition.statement,
    requiredScenarioIds: definition.requiredScenarioIds,
    assumptions: definition.assumptions,
    recommendation: definition.recommendation,
    scopeId: scenarios[0]?.id ?? "unscoped",
  };

  if (definition.claimId === "C07") {
    return {
      ...base,
      observedStatus: "unknown",
      unknownReasons: ["not_applicable"],
      evidenceRefs: [],
      counterexampleRefs: [],
    };
  }

  if (!options.scopeValid) {
    return {
      ...base,
      observedStatus: "unknown",
      unknownReasons: ["scope_mismatch"],
      evidenceRefs: [],
      counterexampleRefs: [],
    };
  }

  if (options.validUntil && options.now && Date.parse(options.now) > Date.parse(options.validUntil)) {
    return {
      ...base,
      observedStatus: "unknown",
      unknownReasons: ["stale"],
      evidenceRefs: [],
      counterexampleRefs: [],
    };
  }

  const byId = new Map(scenarios.map((scenario) => [scenario.id, scenario]));
  const missing = definition.requiredScenarioIds.filter((id) => !byId.has(id));
  if (missing.length > 0) {
    return {
      ...base,
      observedStatus: "unknown",
      unknownReasons: ["not_run"],
      evidenceRefs: missing,
      counterexampleRefs: [],
    };
  }

  const required = definition.requiredScenarioIds.map((id) => byId.get(id) as ScenarioResult);
  const reasons = new Set<UnknownReason>();

  for (const scenario of required) {
    if (scenario.status !== "completed") reasons.add("incomplete");
    if (!scenario.preconditionsMet) reasons.add("incomplete");
    if (!scenario.oracleCoverage) reasons.add("unavailable_oracle");
    if (definition.requiresFault && !scenario.faultTriggered) reasons.add("incomplete");
  }

  const counterexamples = required.flatMap(counterexampleRefsFor);
  if (counterexamples.length > 0) {
    return {
      ...base,
      observedStatus: "failed",
      unknownReasons: [],
      evidenceRefs: required.flatMap(evidenceRefsFor),
      counterexampleRefs: counterexamples,
    };
  }

  if (reasons.size > 0) {
    return {
      ...base,
      observedStatus: "unknown",
      unknownReasons: [...reasons],
      evidenceRefs: required.flatMap(evidenceRefsFor),
      counterexampleRefs: [],
    };
  }

  return {
    ...base,
    observedStatus: "verified_in_scope",
    unknownReasons: [],
    evidenceRefs: required.flatMap(evidenceRefsFor),
    counterexampleRefs: [],
  };
}

export function evaluateClaims(
  definitions: ClaimDefinition[],
  scenarios: ScenarioResult[],
  options: EvaluateOptions,
): Claim[] {
  return definitions.map((definition) => evaluateClaim(definition, scenarios, options));
}

export interface EffectiveStatus {
  status: ClaimStatus;
  unknownReasons: UnknownReason[];
}

export function effectiveClaimStatus(
  claim: Claim,
  options: { trusted: boolean; validUntil?: string; now?: string },
): EffectiveStatus {
  if (!options.trusted) {
    return { status: "unknown", unknownReasons: ["unsupported"] };
  }
  if (options.validUntil && options.now && Date.parse(options.now) > Date.parse(options.validUntil)) {
    return { status: "unknown", unknownReasons: ["stale"] };
  }
  return { status: claim.observedStatus, unknownReasons: claim.unknownReasons };
}

export function summarizeClaims(
  claims: Claim[],
  options: { trusted: boolean; validUntil?: string; now?: string },
): { verified: number; failed: number; unknown: number } {
  const summary = { verified: 0, failed: 0, unknown: 0 };
  for (const claim of claims) {
    const effective = effectiveClaimStatus(claim, options).status;
    if (effective === "verified_in_scope") summary.verified += 1;
    else if (effective === "failed") summary.failed += 1;
    else summary.unknown += 1;
  }
  return summary;
}
