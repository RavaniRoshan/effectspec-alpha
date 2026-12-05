# EffectSpec alpha

> **Pre-event alpha prototype / test subject.** Built on 2026-12-05 as a rehearsal, before the
> authorized event build window beginning 2026-12-14. This is **not** the official hackathon
> submission. The event repository will be created fresh during the window. No organizer approval
> is claimed.

**Know what your tools actually do when a call fails.**

EffectSpec is a local-first tool reliability contract lab. A tool response is not proof of a business
effect: a write can commit before its response is lost, a request can still be in flight after a
timeout, and a read path can be stale. EffectSpec runs controlled experiments against synthetic
loopback fixtures, reads an independent ledger, and exports a version-scoped contract a conservative
recovery controller can actually use.

Status: pre-event alpha prototype. Synthetic sandbox only. Not a payment system, not
production-certified, not a guarantee of exactly-once execution.

Live sample gallery: <https://ravaniroshan.github.io/effectspec-alpha/> (static synthetic evidence
only).

## What it does

1. **Discover** real HTTP and MCP tool metadata over loopback; declared annotations stay separate and
   untrusted.
2. **Run** fault recipes (`F01`–`F08L`) against refund, ticket and booking fixtures. Transport outcome,
   physical calls and ledger state are recorded separately.
3. **Evaluate** claims `C01`–`C06` and `C08`. A counterexample fails a claim; missing, incomplete,
   stale, untrusted or mismatched evidence yields `unknown`.
4. **Export** canonical JSON, a Markdown report and a manifest with integrity hashes.
5. **Compare** two service versions. Only compatible scopes are compared; a changed adapter or input
   class is non-comparable, not a regression.
6. **Recover** with a bounded reference policy that reads only public observations and never the
   private oracle.

## Quickstart

Requires Node 22 or newer. No keys, no cloud account, no model API.

```bash
npm ci
npm run demo
npm run bench
npm run export:gallery
npm run build
npm run serve -- --dir apps/dashboard/dist
```

The demo runs three synthetic versions, exports contracts, detects a deliberately introduced retry
regression, and compares a blind retry with the contract-aware policy. Exit code 0 means the demo
completed correctly, including the expected failures.

## Actual sample results

Demo (`seed=7`, refund fixture, synthetic):

| Version | C01 same-key safety | C05 key conflict | Meaning |
|---|---|---|---|
| `unsafe-v1` | failed | failed | Declares idempotency but duplicates the effect |
| `safe-v2` | verified in scope | verified in scope | Key-scoped dedupe and explicit conflict |
| `regressed-v3` | failed | failed | Version comparison detects pass → fail |

Recovery demo on the unsafe fixture: blind retry produced **2** effects, the contract-aware policy
produced **1** with a correlated public read.

Paired benchmark (`n=120` episodes per policy, synthetic, seeds `101–105`):

| Policy | Duplicate rate | Verified completion | False success | Unknown | Excess effects |
|---|---|---|---|---|---|
| A blind retry | 50.0% | 50.0% | 50.0% | 0.0% | 60 |
| B conservative | 0.0% | 50.0% | 0.0% | 50.0% | 0 |
| C rule-only | 25.0% | 75.0% | 25.0% | 0.0% | 30 |
| D contract-aware | 0.0% | 100.0% | 0.0% | 0.0% | 0 |

These are measurements from the local synthetic suite, not a claim about production APIs. See
[docs/BENCHMARK.md](docs/BENCHMARK.md) for the protocol and limitations.

## Commands

```bash
effectspec demo [--out DIR] [--seed N]
effectspec run --fixture refund|ticket|booking --version unsafe-v1|safe-v2|regressed-v3 --seed N
effectspec discover --fixture refund --version safe-v2 --protocol http|mcp
effectspec inspect RUN_DIR
effectspec verify RUN_DIR
effectspec compare OLD_RUN NEW_RUN
effectspec recover --contract CONTRACT.json --fixture refund --seed 7
effectspec bench [--out DIR]
effectspec serve --dir apps/dashboard/dist --port 4317
```

Exit codes: `0` complete, `2` malformed input, `3` incomplete/IO, `4` configured gate failure,
`5` integrity failure.

## Repository layout

| Path | Purpose |
|---|---|
| `packages/domain` | Types, canonical hashing, claim evaluator, compare, recovery policy |
| `packages/fixtures` | Synthetic refund/ticket/booking services, HTTP and MCP transports |
| `packages/runner` | Scenarios, loopback client, independent oracle, contracts, artifacts |
| `packages/cli` | Command surface and read-only static server |
| `packages/bench` | Paired policies, held-out seeds, independent metrics |
| `apps/dashboard` | React/Vite sample evidence gallery |
| `tests/` | Unit, integration and Playwright tests |
| `evidence/` | Release verification logs |
| `docs/` | Quickstart, contract reference, benchmark, limitations |
| `submission/` | Field-mapped submission bundle for the human submitter |

## Contract semantics in one paragraph

A contract is an empirical statement about a finite tested scope: tool identity and version, schema
digest, adapter and input-class digest, environment, fault conditions, tested ranges, evidence seeds
and validity window. Each property gets its own status. `verified_in_scope` requires complete
required evidence and no counterexample. A counterexample produces `failed`. Everything else is
`unknown` with a reason. There is no weighted trust score and no global `safe: true`. A hash detects
mismatch; it does not prove authenticity.

## Safety and limitations

- All fixtures are synthetic and bound to `127.0.0.1`. No real refunds, bookings, emails or external
  writes.
- The public gallery is static and labelled as sample evidence. It never runs tools.
- No runtime AI model is required. Optional model experiments are out of P0 scope.
- No paid infrastructure, card activation, hosting, auth, billing or multi-tenancy.
- Scope is finite. A contract is not a certification, an MCP standard, or evidence about arbitrary
  production APIs. See [docs/LIMITATIONS.md](docs/LIMITATIONS.md).

## Verification

```bash
npm run lint
npm run typecheck
npm test
npm run test:integration
npm run test:e2e
npm run verify:release
```

`verify:release` reruns every gate, checks manifests, the regression, the recovery trade-off, the
benchmark denominators and the static gallery, scans for secret-like material and absolute host paths
in published artifacts, and writes `evidence/verify-release.log`.

To rebuild and check the handoff bundle:

```bash
npm run submission:bundle
npm run verify:submission
```

`verify:submission` checks required files, artifact hashes and sizes, the release SHA and the absence
of host paths or secret-like material in `submission/`.

## License and attribution

Apache-2.0 is proposed; a human must confirm compatibility with the event rules before publishing.
Prior research and this planning package were AI-assisted and must be disclosed. No third-party code
was copied. The problem framing is informed by public writing on tool annotations, idempotency and
recovery, including the MCP tool-annotations post, the Microsoft Research exactly-once paper, the
LIMBO benchmark and Agent Crash Test. See `docs/CONTRACT.md` and `submission/prior-work-disclosure.md`.
