import { canonicalJson } from "./canonical.js";
import type { ClaimChange, ClaimStatus, CompareResult, Contract } from "./types.js";

const COMPARABILITY_FIELDS = [
  "providerId",
  "operationId",
  "protocol",
  "inputClassDigest",
  "adapterDigest",
  "scenarioSuite",
  "scenarioSuiteVersion",
] as const;

function transitionFor(oldStatus: ClaimStatus, newStatus: ClaimStatus): ClaimChange["transition"] {
  if (oldStatus === newStatus) return "unchanged";
  if (oldStatus === "verified_in_scope" && newStatus === "failed") return "regression";
  if (oldStatus === "verified_in_scope" && newStatus === "unknown") return "evidence_loss";
  if (oldStatus === "failed" && newStatus === "verified_in_scope") return "improvement";
  if (oldStatus === "unknown" && newStatus === "verified_in_scope") return "new_evidence";
  return "mixed";
}

export function compareContracts(oldContract: Contract, newContract: Contract): CompareResult {
  const reasons: string[] = [];
  for (const field of COMPARABILITY_FIELDS) {
    const oldValue = oldContract.scope[field];
    const newValue = newContract.scope[field];
    if (oldValue !== newValue) {
      reasons.push(`${field} changed (${String(oldValue)} -> ${String(newValue)})`);
    }
  }

  const metadataChanges: CompareResult["metadataChanges"] = [];
  const metadataFields = ["serviceVersion", "schemaDigest", "protocolVersion"] as const;
  for (const field of metadataFields) {
    const oldValue = oldContract.scope[field];
    const newValue = newContract.scope[field];
    if (oldValue !== newValue) {
      metadataChanges.push({ field, old: oldValue, new: newValue });
    }
  }
  if (canonicalJson(oldContract.declared) !== canonicalJson(newContract.declared)) {
    metadataChanges.push({
      field: "declared",
      old: oldContract.declared,
      new: newContract.declared,
    });
  }

  const oldClaims = new Map(oldContract.claims.map((claim) => [claim.claimId, claim]));
  const newClaims = new Map(newContract.claims.map((claim) => [claim.claimId, claim]));
  const claimChanges: ClaimChange[] = [];
  const ids = [...new Set([...oldClaims.keys(), ...newClaims.keys()])].sort();
  for (const claimId of ids) {
    const oldClaim = oldClaims.get(claimId);
    const newClaim = newClaims.get(claimId);
    if (!oldClaim || !newClaim) continue;
    claimChanges.push({
      claimId,
      oldStatus: oldClaim.observedStatus,
      newStatus: newClaim.observedStatus,
      transition: transitionFor(oldClaim.observedStatus, newClaim.observedStatus),
      evidenceRefs: [...oldClaim.evidenceRefs, ...newClaim.evidenceRefs],
    });
  }

  const oldAssumptions = new Set(oldContract.claims.flatMap((claim) => claim.assumptions));
  const newAssumptions = new Set(newContract.claims.flatMap((claim) => claim.assumptions));
  const changedAssumptions: string[] = [];
  for (const assumption of oldAssumptions) {
    if (!newAssumptions.has(assumption)) changedAssumptions.push(`removed: ${assumption}`);
  }
  for (const assumption of newAssumptions) {
    if (!oldAssumptions.has(assumption)) changedAssumptions.push(`added: ${assumption}`);
  }

  return {
    oldContractId: oldContract.contractId,
    newContractId: newContract.contractId,
    comparability: reasons.length === 0 ? "comparable" : "non_comparable",
    reasons,
    metadataChanges,
    claimChanges,
    changedAssumptions,
  };
}

export function hasRegression(result: CompareResult): boolean {
  return result.claimChanges.some(
    (change) => change.transition === "regression" || change.transition === "evidence_loss",
  );
}
