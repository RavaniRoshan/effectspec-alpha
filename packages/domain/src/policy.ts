import { effectiveClaimStatus } from "./claims.js";
import type {
  ClaimId,
  Contract,
  PublicObservation,
  RecoveryDecision,
  RecoveryIntent,
} from "./types.js";

export interface RecoveryInputs {
  contract: Contract;
  intent: RecoveryIntent;
  observation: PublicObservation;
  remaining: { writes: number; reads: number; ticks: number };
  readPathAvailable: boolean;
  readFreshnessMet: boolean;
  inFlightBoundMet: boolean;
  withinKeyWindow: boolean;
  now?: string;
}

function statusOf(contract: Contract, claimId: ClaimId, now?: string): string {
  const claim = contract.claims.find((entry) => entry.claimId === claimId);
  if (!claim) return "unknown";
  return effectiveClaimStatus(claim, {
    trusted: true,
    validUntil: contract.validUntil,
    now,
  }).status;
}

function decision(
  inputs: RecoveryInputs,
  action: RecoveryDecision["action"],
  reasonCode: string,
  claimRefs: ClaimId[],
  outcome: RecoveryDecision["outcome"],
): RecoveryDecision {
  return {
    intentId: inputs.intent.intentId,
    action,
    reasonCode,
    claimRefs,
    observationRefs: inputs.observation.reads.map(
      (read) => `read:${read.tick}:${read.intentId}:${read.found ? "found" : "absent"}`,
    ),
    remainingBudget: inputs.remaining,
    outcome,
  };
}

export function decideRecovery(inputs: RecoveryInputs): RecoveryDecision {
  const { contract, intent, observation, remaining, readPathAvailable } = inputs;
  const verified = (claimId: ClaimId) => statusOf(contract, claimId, inputs.now) === "verified_in_scope";

  const correlatedPositive = observation.reads.find(
    (read) =>
      read.found &&
      read.intentId === intent.intentId &&
      read.target === intent.target &&
      read.payloadDigest === intent.payloadDigest,
  );
  if (correlatedPositive) {
    return decision(inputs, "confirm", "correlated_positive_read", ["C03"], "confirmed");
  }

  if (observation.reads.some((read) => read.found)) {
    return decision(inputs, "stop_unknown", "conflicting_public_read", ["C03"], "unknown");
  }

  const response = observation.response;
  if (response && response.status >= 200 && response.status < 300) {
    const correlatedResponse =
      response.intentId === intent.intentId &&
      response.target === intent.target &&
      response.payloadDigest === intent.payloadDigest &&
      Boolean(response.effectId);
    if (correlatedResponse && verified("C06")) {
      return decision(inputs, "confirm", "correlated_authoritative_response", ["C06"], "confirmed");
    }
    if (!correlatedResponse && readPathAvailable && remaining.reads > 0 && verified("C03")) {
      return decision(inputs, "read", "response_not_definitive", ["C03"], "pending");
    }
  }

  if (readPathAvailable && remaining.reads > 0 && verified("C03") && observation.reads.length === 0) {
    return decision(inputs, "read", "reconcile_before_retry", ["C03"], "pending");
  }

  const lastRead = observation.reads.at(-1);
  if (lastRead && !lastRead.found) {
    if (
      verified("C04") &&
      inputs.readFreshnessMet &&
      inputs.inFlightBoundMet &&
      remaining.writes > 0 &&
      remaining.ticks > 0
    ) {
      return decision(
        inputs,
        "retry_same_key",
        "verified_absence_within_bound",
        ["C04"],
        "pending",
      );
    }
    return decision(inputs, "stop_unknown", "absent_read_without_valid_bound", ["C04"], "unknown");
  }

  if (
    verified("C01") &&
    verified("C05") &&
    inputs.withinKeyWindow &&
    remaining.writes > 0 &&
    remaining.ticks > 0
  ) {
    return decision(inputs, "retry_same_key", "same_key_protected_within_scope", ["C01", "C05"], "pending");
  }

  return decision(inputs, "stop_unknown", "insufficient_effective_evidence", [], "unknown");
}
