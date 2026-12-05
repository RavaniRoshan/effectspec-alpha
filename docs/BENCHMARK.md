# Paired benchmark

Pre-registered synthetic evaluation. Targets are not results.

## Design

- Three services: refund, ticket, booking.
- Two variants per service: `unsafe-v1` (no dedupe, misleading idempotency annotation) and `safe-v2`
  (key-scoped dedupe, explicit conflict, eventual public read).
- Four conditions: post-commit response loss, pre-commit timeout with true absence, late commit,
  stale negative read.
- Holdout seeds `101–105`, frozen before the run. Calibration aggregates development seeds `1–10`
  into one contract per fixture/variant.
- `3 × 2 × 4 × 5 = 120` episodes per policy.
- Budgets per episode: 2 physical writes, 5 public reads, 30 logical ticks.

## Policies

| Policy | Behavior |
|---|---|
| A `A_blind` | Retry once immediately on ambiguity; trust a 2xx |
| B `B_conservative` | Public read at ticks 0 and 4; stop unknown if no correlated positive |
| C `C_rule_only` | Same reads; if absent, use the declared idempotency hint and retry |
| D `D_contract` | Contract-scoped: read while C03 permits; retry after verified absence only when C04 and the bound apply |

All policies share the same transport interface, budget and public read capability. Variant labels and
the private ledger are not visible to any policy. The metrics are computed from the independent
oracle, not from a policy's own claim.

## Metrics

- **Duplicate rate**: episodes with more than one matching business effect / n.
- **Excess effects**: sum of `max(0, matching - 1)`.
- **Verified completion**: confirmed *and* exactly one correct effect / n.
- **False success**: confirmed with an incorrect or absent effect / n.
- **Unknown rate**: final unknown / n.
- **Missed completion**: correct effect but not confirmed / n.
- **No-effect rate**: zero matching effects / n.

## Measured results (this build)

n = 120 per policy.

| Policy | Duplicate | Verified completion | False success | Unknown | Excess effects | Avg writes | Avg reads |
|---|---|---|---|---|---|---|---|
| A blind retry | 50.0% | 50.0% | 50.0% | 0.0% | 60 | 2.00 | 0.00 |
| B conservative | 0.0% | 50.0% | 0.0% | 50.0% | 0 | 1.00 | 1.75 |
| C rule-only | 25.0% | 75.0% | 25.0% | 0.0% | 30 | 1.50 | 1.75 |
| D contract-aware | 0.0% | 100.0% | 0.0% | 0.0% | 0 | 1.25 | 2.25 |

Paired differences:

- D vs A: duplicate rate −50.0 pp, completion +50.0 pp, false success −50.0 pp.
- D vs B: duplicate rate 0.0 pp, completion +50.0 pp.
- D vs C: duplicate rate −25.0 pp, completion +25.0 pp, false success −25.0 pp.

## Reproduce

```bash
npm run bench -- --out .effectspec/bench
```

Artifacts: `bench-manifest.json`, `episodes.jsonl`, `summary.json`, `report.md` and calibration runs.
Re-running the same manifest produces the same logical outcomes; wall time may differ.

## Limitations

- Small synthetic sample. No production generalization.
- Calibration aggregates development seeds `1–10` into one contract per fixture/variant.
- Logical ticks model the declared fault profile; this is not a measurement of real network timing.
- The policy is a reference demonstration, not an enforcement layer or a formal proof.
- Pending effects at the horizon are classified as unresolved, never as definitive absence.
