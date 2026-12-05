# EffectSpec paired benchmark

Synthetic controlled evaluation. n=120 paired episodes per policy.

| Policy | Duplicate rate | Verified completion | False success | Unknown | Excess effects |
|---|---|---|---|---|---|
| A_blind | 50.0% | 50.0% | 50.0% | 0.0% | 60 |
| B_conservative | 0.0% | 50.0% | 0.0% | 50.0% | 0 |
| C_rule_only | 25.0% | 75.0% | 25.0% | 0.0% | 30 |
| D_contract | 0.0% | 100.0% | 0.0% | 0.0% | 0 |

## Paired differences

- D_vs_A_blind: duplicate -50.0 pp, completion 50.0 pp, false success -50.0 pp
- D_vs_B_conservative: duplicate 0.0 pp, completion 50.0 pp, false success 0.0 pp
- D_vs_C_rule_only: duplicate -25.0 pp, completion 25.0 pp, false success -25.0 pp

## Manifest

```json
{
  "suiteVersion": "bench-v0.1",
  "seeds": [
    101,
    102,
    103,
    104,
    105
  ],
  "calibrationSeeds": [
    1,
    2,
    3,
    4,
    5,
    6,
    7,
    8,
    9,
    10
  ],
  "conditions": [
    "post_commit_loss",
    "pre_commit_timeout_true_absence",
    "late_commit",
    "stale_negative_read"
  ],
  "fixtures": [
    "refund",
    "ticket",
    "booking"
  ],
  "variants": [
    "unsafe-v1",
    "safe-v2"
  ],
  "policies": [
    "A_blind",
    "B_conservative",
    "C_rule_only",
    "D_contract"
  ],
  "budgets": {
    "writes": 2,
    "reads": 5,
    "ticks": 30
  },
  "holdoutRule": "seeds 101-105 frozen before implementation; no tuning on held-out outcomes",
  "commit": "c93d4ee5ebac1855ab33e82e56b0344f662dbf88",
  "environment": {
    "node": "v24.21.0",
    "platform": "linux",
    "arch": "x64",
    "cpuCount": 16,
    "totalMemoryBytes": 8019382272
  },
  "wallMs": 2675
}
```

All figures come from the independent ledger oracle. Policies use public reads only.
This is a small synthetic sample and does not establish production generalization.
