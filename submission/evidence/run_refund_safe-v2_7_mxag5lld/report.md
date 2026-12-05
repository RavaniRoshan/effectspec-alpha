# EffectSpec run run_refund_safe-v2_7_mxag5lld

Status: **completed**

- Fixture operation: `issue_refund`
- Service version: `safe-v2`
- Protocol: `http`
- Scenario suite: `core`
- Contract: `28b55645c63e383c00e2e9b640d1246088bdb5f91873cb9e479593d345eea6fd`

## Claim verdicts

| Claim | Status | Evidence | Unknown reasons |
|---|---|---|---|
| C01 | verified_in_scope | 9 | - |
| C02 | verified_in_scope | 3 | - |
| C03 | verified_in_scope | 8 | - |
| C04 | verified_in_scope | 8 | - |
| C05 | verified_in_scope | 3 | - |
| C06 | verified_in_scope | 3 | - |
| C08 | verified_in_scope | 7 | - |

## Scenarios

| Scenario | Status | Effects | Pending | Fault | Predicates |
|---|---|---|---|---|---|
| F01 | completed | 1 | 0 | false | 2/2 |
| F01R | completed | 1 | 0 | false | 3/3 |
| F02 | completed | 1 | 0 | false | 2/2 |
| F03 | completed | 1 | 0 | true | 3/3 |
| F04 | completed | 1 | 0 | true | 3/3 |
| F05 | completed | 1 | 0 | false | 2/2 |
| F06 | completed | 1 | 0 | false | 2/2 |
| F07 | completed | 2 | 0 | false | 2/2 |
| F08 | completed | 0 | 0 | true | 3/3 |
| F08L | completed | 1 | 0 | true | 3/3 |

## Limitations

- Synthetic controlled fixtures only; not evidence about arbitrary production APIs.
- A contract is a finite empirical statement, not a guarantee, certification or exactly-once proof.
- Logical ticks model the tested fault profile; wall-clock network behavior is not claimed.
- Evidence hashes detect mismatch, not source identity or authenticity.

A contract is scoped empirical evidence, not a guarantee or certification.
