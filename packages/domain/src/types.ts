import { z } from "zod";

export const CLAIM_IDS = ["C01", "C02", "C03", "C04", "C05", "C06", "C07", "C08"] as const;
export const ClaimIdSchema = z.enum(CLAIM_IDS);
export type ClaimId = z.infer<typeof ClaimIdSchema>;

export const ClaimStatusSchema = z.enum(["verified_in_scope", "failed", "unknown"]);
export type ClaimStatus = z.infer<typeof ClaimStatusSchema>;

export const UnknownReasonSchema = z.enum([
  "not_applicable",
  "not_run",
  "incomplete",
  "unavailable_oracle",
  "missing_mapping",
  "missing_bound",
  "stale",
  "scope_mismatch",
  "unsupported",
]);
export type UnknownReason = z.infer<typeof UnknownReasonSchema>;

export const FixtureNameSchema = z.enum(["refund", "ticket", "booking"]);
export type FixtureName = z.infer<typeof FixtureNameSchema>;

export const VariantNameSchema = z.enum(["unsafe-v1", "safe-v2", "regressed-v3"]);
export type VariantName = z.infer<typeof VariantNameSchema>;

export const ProtocolSchema = z.enum(["http", "mcp"]);
export type Protocol = z.infer<typeof ProtocolSchema>;

export const RunStatusSchema = z.enum(["created", "running", "completed", "incomplete", "cancelled", "error"]);
export type RunStatus = z.infer<typeof RunStatusSchema>;

export const ScenarioStatusSchema = z.enum(["completed", "incomplete", "cancelled", "error"]);
export type ScenarioStatus = z.infer<typeof ScenarioStatusSchema>;

export const FaultModeSchema = z.enum([
  "normal",
  "lost_after_commit",
  "timeout_before_commit",
  "late_commit",
  "timeout_no_commit",
]);
export type FaultMode = z.infer<typeof FaultModeSchema>;

export const ScopeSchema = z.object({
  providerId: z.string().min(1),
  operationId: z.string().min(1),
  protocol: ProtocolSchema,
  protocolVersion: z.string().min(1),
  serviceVersion: z.string().min(1),
  schemaDigest: z.string().min(1),
  adapterDigest: z.string().min(1),
  inputClassDigest: z.string().min(1),
  environmentId: z.string().min(1),
  keyScope: z.string().optional(),
  retentionTicks: z.number().int().nonnegative().optional(),
  consistencyModel: z.string().optional(),
  inFlightBoundTicks: z.number().int().nonnegative().optional(),
  scenarioSuite: z.string().min(1),
  scenarioSuiteVersion: z.string().min(1),
  faultConditions: z.array(z.string()),
  testedRanges: z.record(z.string(), z.string()),
  evidenceSeeds: z.array(z.number().int()),
  runId: z.string().min(1),
  createdAt: z.string().datetime(),
  validUntil: z.string().datetime(),
});
export type Scope = z.infer<typeof ScopeSchema>;

export const EffectSchema = z.object({
  effectId: z.string().min(1),
  operationId: z.string().min(1),
  correlationId: z.string().min(1),
  keyHash: z.string().optional(),
  payloadDigest: z.string().optional(),
  kind: z.string().min(1),
  target: z.string().min(1),
  delta: z.number().int(),
  logicalTick: z.number().int().nonnegative(),
  requestId: z.string().min(1),
});
export type Effect = z.infer<typeof EffectSchema>;

export const PublicReadSchema = z.object({
  tick: z.number().int().nonnegative(),
  intentId: z.string().min(1),
  found: z.boolean(),
  effectId: z.string().optional(),
  target: z.string().optional(),
  payloadDigest: z.string().optional(),
  observedTick: z.number().int().nonnegative().optional(),
  status: z.number().int(),
});
export type PublicRead = z.infer<typeof PublicReadSchema>;

export const PredicateResultSchema = z.object({
  predicate: z.string().min(1),
  expected: z.unknown(),
  actual: z.unknown(),
  ok: z.boolean(),
});
export type PredicateResult = z.infer<typeof PredicateResultSchema>;

export const ScenarioResultSchema = z.object({
  id: z.string().min(1),
  seed: z.number().int(),
  status: ScenarioStatusSchema,
  preconditionsMet: z.boolean(),
  events: z.array(z.string()),
  oracleCoverage: z.boolean(),
  beforeDigest: z.string(),
  afterDigest: z.string(),
  observedEffectCount: z.number().int().nonnegative(),
  expectedEffectCount: z.number().int().nonnegative().optional(),
  pendingCount: z.number().int().nonnegative().optional(),
  publicReads: z.array(PublicReadSchema),
  faultTriggered: z.boolean(),
  predicateResults: z.array(PredicateResultSchema),
  unknownReasons: z.array(UnknownReasonSchema),
  normalizedDigest: z.string(),
});
export type ScenarioResult = z.infer<typeof ScenarioResultSchema>;

export const RecommendationSchema = z.enum([
  "reconcile_then_decide",
  "retry_same_key_permitted",
  "stop_unknown",
  "not_applicable",
]);
export type Recommendation = z.infer<typeof RecommendationSchema>;

export const ClaimSchema = z.object({
  claimId: ClaimIdSchema,
  statement: z.string().min(1),
  observedStatus: ClaimStatusSchema,
  unknownReasons: z.array(UnknownReasonSchema),
  requiredScenarioIds: z.array(z.string()),
  evidenceRefs: z.array(z.string()),
  assumptions: z.array(z.string()),
  counterexampleRefs: z.array(z.string()),
  scopeId: z.string().min(1),
  recommendation: RecommendationSchema,
});
export type Claim = z.infer<typeof ClaimSchema>;

export const ContractSchema = z.object({
  formatVersion: z.literal("effectspec.v0.1"),
  contractId: z.string().min(1),
  scope: ScopeSchema,
  declared: z.record(z.string(), z.unknown()),
  claims: z.array(ClaimSchema),
  evidenceDigest: z.string().min(1),
  createdAt: z.string().datetime(),
  validUntil: z.string().datetime(),
  sourceRunId: z.string().min(1),
  provenance: z.enum(["local", "synthetic", "imported"]),
  limitations: z.array(z.string()),
});
export type Contract = z.infer<typeof ContractSchema>;

export const ReportSummarySchema = z.object({
  completed: z.number().int().nonnegative(),
  verified: z.number().int().nonnegative(),
  failed: z.number().int().nonnegative(),
  unknown: z.number().int().nonnegative(),
});
export type ReportSummary = z.infer<typeof ReportSummarySchema>;

export const ReportSchema = z.object({
  schemaVersion: z.literal("effectspec.report.v0.1"),
  runId: z.string().min(1),
  runStatus: RunStatusSchema,
  scope: ScopeSchema,
  scenarios: z.array(ScenarioResultSchema),
  claims: z.array(ClaimSchema),
  summary: ReportSummarySchema,
  reproduction: z.array(z.string()),
  limitations: z.array(z.string()),
  buildVersion: z.string(),
});
export type Report = z.infer<typeof ReportSchema>;

export const ManifestFileSchema = z.object({
  relativePath: z.string().min(1),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  bytes: z.number().int().nonnegative(),
});
export type ManifestFile = z.infer<typeof ManifestFileSchema>;

export const ManifestSchema = z.object({
  schemaVersion: z.literal("effectspec.manifest.v0.1"),
  runId: z.string().min(1),
  files: z.array(ManifestFileSchema),
  logicalDigest: z.string().min(1),
  toolVersions: z.record(z.string(), z.string()),
  finalizedAt: z.string().datetime(),
});
export type Manifest = z.infer<typeof ManifestSchema>;

export const ClaimChangeSchema = z.object({
  claimId: ClaimIdSchema,
  oldStatus: ClaimStatusSchema,
  newStatus: ClaimStatusSchema,
  transition: z.enum([
    "regression",
    "evidence_loss",
    "improvement",
    "new_evidence",
    "unchanged",
    "mixed",
  ]),
  evidenceRefs: z.array(z.string()),
});
export type ClaimChange = z.infer<typeof ClaimChangeSchema>;

export const CompareResultSchema = z.object({
  oldContractId: z.string(),
  newContractId: z.string(),
  comparability: z.enum(["comparable", "non_comparable"]),
  reasons: z.array(z.string()),
  metadataChanges: z.array(z.object({ field: z.string(), old: z.unknown(), new: z.unknown() })),
  claimChanges: z.array(ClaimChangeSchema),
  changedAssumptions: z.array(z.string()),
});
export type CompareResult = z.infer<typeof CompareResultSchema>;

export const DiscoverySchema = z.object({
  providerId: z.string().min(1),
  operationId: z.string().min(1),
  protocol: ProtocolSchema,
  protocolVersion: z.string().min(1),
  serviceVersion: z.string().min(1),
  schemaDigest: z.string().min(1),
  declaredAnnotations: z.record(z.string(), z.unknown()),
  inputSchema: z.record(z.string(), z.unknown()),
  publicReadCapabilities: z.array(z.string()),
  observedAt: z.string().datetime(),
});
export type Discovery = z.infer<typeof DiscoverySchema>;

export const RecoveryDecisionSchema = z.object({
  intentId: z.string(),
  action: z.enum(["confirm", "read", "retry_same_key", "stop_unknown", "reject"]),
  reasonCode: z.string(),
  claimRefs: z.array(ClaimIdSchema),
  observationRefs: z.array(z.string()),
  remainingBudget: z.object({
    writes: z.number().int().nonnegative(),
    reads: z.number().int().nonnegative(),
    ticks: z.number().int().nonnegative(),
  }),
  outcome: z.enum(["confirmed", "rejected", "unknown", "pending"]),
});
export type RecoveryDecision = z.infer<typeof RecoveryDecisionSchema>;

export const PublicObservationSchema = z.object({
  transport: z.enum(["response", "timeout", "error", "lost"]),
  response: z
    .object({
      status: z.number().int(),
      intentId: z.string().optional(),
      target: z.string().optional(),
      payloadDigest: z.string().optional(),
      effectId: z.string().optional(),
      observedTick: z.number().int().nonnegative().optional(),
    })
    .optional(),
  reads: z.array(PublicReadSchema),
  elapsedTicks: z.number().int().nonnegative(),
});
export type PublicObservation = z.infer<typeof PublicObservationSchema>;

export const RecoveryIntentSchema = z.object({
  intentId: z.string().min(1),
  key: z.string().min(1),
  payloadDigest: z.string().min(1),
  target: z.string().min(1),
  kind: z.string().min(1),
});
export type RecoveryIntent = z.infer<typeof RecoveryIntentSchema>;
