# Decisions and deviations

## ADR-000 — Pre-event implementation authorized by the owner, eligibility risk recorded

Date: 2026-12-05. The repository owner explicitly instructed implementation to begin before the
event build window and accepted the eligibility risk. The live rules say the project must start
during the build period beginning December 14. No organizer approval is claimed. This is recorded so
the submitter can disclose it and decide whether the entry can be submitted as eligible. The goal's
stop rule was overridden by the owner's explicit instruction; if the organizer disallows pre-event
work, the safe fallback is a fresh repository built during the window.

## ADR-001 — Node 24 LTS, TypeScript, npm workspaces

Node 24.21.0 was available. TypeScript 5.9, Vitest 3.2 and npm workspaces keep shared types and
transport code in one lockfile. Record the exact versions in the release manifest.

## ADR-002 — Filesystem JSON/JSONL artifacts

No database or hosted auth during the event. Atomic temp-and-rename writes, manifest written last,
canonical hashes for logical artifacts.

## ADR-003 — Three fixtures, three variants

`refund`, `ticket` and `booking`, each with `unsafe-v1`, `safe-v2` and `regressed-v3`. The regressed
variant exists to make the version comparison demonstrate a pass → fail transition.

## ADR-004 — Real HTTP loopback plus real MCP stdio

Faults are injected by destroying the response socket or scheduling a late commit in the fixture.
MCP uses the official SDK over a fixed stdio child process. Logical ticks control experiments; wall
time is diagnostic only.

## ADR-005 — Public read capability separate from the private oracle

The oracle reads `/__control/ledger` with a per-server control token. The policy receives only
`read_outcome`. This prevents self-grading.

## ADR-006 — No runtime AI required

The product works with zero model keys. The optional model-driven experiment is P1 and was not
implemented.

## ADR-007 — Claim-specific empirical states

No weighted score, no global safety flag. `verified_in_scope`, `failed`, `unknown` with reasons.
Expiry and untrusted imports are effective unknown at consumption time.

## ADR-008 — React/Vite static gallery, no hosted runner

The dashboard reads generated JSON only. `effectspec serve` binds `127.0.0.1` and checks Host and
paths. The public gallery is pre-generated, labelled sample evidence.

## ADR-009 — Apache-2.0 proposed

A human must verify compatibility with the event rules and third-party terms before publishing. The
license file is present for review.

## ADR-010 — Contract namespace `effectspec.v0.1`

Proprietary format namespace. It does not modify or imply endorsement of MCP or any protocol.

## Deviations and limitations

- Benchmark contracts are generated from calibration seed `1` (the development suite is seeds
  `1–3`); the contract scope records `evidenceSeeds: [1]`. This is narrower than the planning target
  of aggregating seeds 1–10. It is disclosed in the benchmark report and does not use holdout data.
- The static gallery is generated from the demo and benchmark on the build machine. It is committed
  as sample evidence; regenerate with `npm run demo && npm run bench && npm run export:gallery`.
- The demo recording is delivered as an asciinema cast plus a runnable recording kit because `agg`
  is not installed. This is a human-recording step, not fabricated video.
- No user trials were performed. No adoption or demand claim is made.
- No public repository, hosting, video upload or submission was performed automatically.
