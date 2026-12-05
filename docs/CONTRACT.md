# Contract reference (`effectspec.v0.1`)

A contract is an empirical statement about a finite tested scope. It is not a guarantee, a formal
proof, an identity attestation, an MCP standard or authorization to perform a real action.

## Scope

Every contract records:

- provider namespace and operation ID
- protocol and negotiated protocol version
- service version and normalized schema/annotation digest
- adapter/config digest and input-class digest
- environment ID (`local-loopback-synthetic`)
- key scope, retention if declared, consistency model and bounded in-flight assumption
- scenario suite and version
- fault conditions and tested ranges
- evidence seeds (provenance, not a requirement that future calls share a seed)
- run ID, creation time and `validUntil`

Comparisons exclude only `serviceVersion` and its schema digest as the intended change. A changed
adapter, input class or scenario suite is non-comparable, not a regression.

## Claims

| ID | Statement | Required evidence |
|---|---|---|
| C01 | Same intent, same key, same canonical payload creates at most one effect within the window | F01, F02, F05 |
| C02 | Distinct intent keys with identical payloads are distinct intents | F07 |
| C03 | Post-commit response loss can be reconciled by a correlated authoritative positive read | F03, F04 |
| C04 | Negative read after documented lag and a bounded in-flight horizon supports retry after verified absence | F04, F08 |
| C05 | Same key with a different payload is rejected as a conflict without a second effect | F06 |
| C06 | The declared effect is at most one and correct for a normal call | F01 |
| C07 | The recovery policy completes or stops unknown without an unsupported success claim | policy evaluation only |
| C08 | Observation supports repeatability within the exact fault profile | F01, F01R |

C01 does **not** imply C03 or C04, or exactly-once completion. No-effect dedupe is possible. C04
cannot be established by a negative lookup alone; it needs a declared bound and independent absence.

## Verdict algorithm

For each applicable claim:

1. If scope is invalid → `unknown` + `scope_mismatch`.
2. If the contract is expired → `unknown` + `stale` at consumption time.
3. If a required scenario is missing → `unknown` + `not_run`.
4. If a required scenario is incomplete, its precondition failed, its oracle is unavailable or a
   required fault was not triggered → `unknown` with the matching reason.
5. If any observed, independently validated predicate is false → `failed`, with counterexample refs,
   even if other scenarios are incomplete.
6. If every required scenario completed with valid oracle coverage and all predicates true →
   `verified_in_scope`.

There is no weighted overall score. An untrusted imported contract may be inspected, but its
effective status is `unknown` and it cannot authorize a retry. A hash detects mismatch, not
authenticity.

## Evidence records

Each claim references at least one scenario result, observed and expected predicates, effect counts,
transport outcomes, public reads, oracle snapshot digests and a reproduction descriptor. Negative
evidence and unknowns are retained.

`contractId` is derived from the normalized scope, declared metadata, claims and evidence digest,
excluding run-instance IDs and wall-clock timestamps. Actual validity timestamps are in the full-file
manifest hashes but not in the logical repeatability digest.

## Recovery policy

The reference policy consumes only approved current evidence:

- Explicit correlated authoritative positive → `confirm`.
- Conflicting public read → `stop_unknown`.
- C03 verified and a read path exists → `read` before deciding.
- Absence with C04 effective, read freshness and bounded in-flight horizon met → one same-key retry.
- No authoritative absence: one same-key retry only when C01 and C05 are verified, the payload is
  unchanged, the key is inside the tested window and no conflict exists.
- Otherwise → `stop_unknown` / `needs_review`.
- A normal 2xx without sufficient correlation is not definitive effect evidence.
- No automatic compensation. Creating a new intent to bypass uncertainty is prohibited.

## Formatting and integrity

Canonical JSON sorts keys recursively, rejects non-finite numbers, drops `undefined` properties and
hashes UTF-8 text with SHA-256. Manifests list every file with its byte length and digest; the
manifest is written last and does not hash itself. `verify` recomputes all hashes and rejects path
traversal, duplicate entries and invalid schemas.
