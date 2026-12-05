# Work ledger

Start: 2026-12-05T10:18Z. Owner authorized pre-event implementation; the live rules require the
event build window beginning December 14. No organizer approval is claimed. See ADR-000.

## Gate status

| Gate | Status | Evidence |
|---|---|---|
| G0 authorization | Partial, owner-authorized | Owner instruction recorded; rules conflict and open eligibility questions recorded in `DECISIONS.md` and `../nexus-hackthion/EVENT_VERIFICATION.md` |
| G1 vertical slice | Pass | HTTP F01/F03, independent ledger, CLI demo, unit + integration logs |
| G2 reliability foundation | Pass | F01–F08L, real MCP tools/list + tools/call, safe/unsafe/regressed variants |
| G3 product core | Pass | Evaluator, export/verify, recovery controller, one-command demo |
| G4 evidence experience | Pass | Version diff, static gallery, paired benchmark (120 episodes/policy) |
| G5 feature freeze | Pass | Security cases, benchmark, docs, `npm run verify:release` PASS |
| G6 release ready | Partial | Clean install and repeated demo verified; 10-run rehearsal, public repo, video upload and user trials remain human steps |
| G7 submission | Prepared only | Submission bundle prepared; no registration, publishing or form submission performed |

## Task ledger

| Task | Status | Actual result |
|---|---|---|
| T01 scaffold | Done | npm workspaces, TS strict, ESLint, Prettier, Vitest, lockfile, CI workflow |
| T02 domain | Done | Zod schemas, canonical JSON, SHA-256, claim evaluator, compare, policy |
| T03 refund fixture | Done | Ledger, public projection, oracle control, HTTP discovery/invoke, read lag |
| T04 F01/F03 slice | Done | Real loopback write, lost response after commit, independent ledger, CLI report |
| T05 CLI skeleton | Done | Commands, exit codes, validated readers |
| T06 F02/F04–F08L | Done | Duplicate, stale read, concurrency, conflict, distinct intents, true absence, late commit |
| T07 MCP | Done | Official SDK, stdio child, tools/list, tools/call, structured errors |
| T08 ticket/booking | Done | Same semantics, domain-specific effect counts |
| T09 claim evaluator | Done | Counterexample precedence, unknown reasons, expiry, untrusted import |
| T10 artifacts | Done | Atomic writes, manifest last, traversal/duplicate/tamper detection |
| T11 controller | Done | Public reads only, same-key retry only with effective evidence, no false success |
| T12 CLI inspect/export/verify | Done | Meaningful exit codes, manifest verification |
| T13 version diff | Done | Comparable and non-comparable scopes; pass → fail regression demo |
| T14 dashboard | Done | React/Vite static gallery, run/claim/scenario views, status text + color |
| T15 diff/bench views | Done | Comparison and benchmark routes, sample label |
| T16 benchmark runner | Done | Paired A–D policies, holdout seeds, oracle metrics, raw JSONL |
| T17 held-out run | Done | 120 episodes/policy; D 0% duplicate, 100% completion |
| T18 security | Done | Host check, control token, body cap, traversal, secret scan |
| T19 docs | Done | README, quickstart, contract, benchmark, limitations, contributing |
| T20 user trials | Not performed | Human step; no fabricated feedback |
| T21 video | Partial | Real asciinema cast + transcript + recording kit; human renders/uploads |
| T22 Nexus evidence | Human step | Checklist prepared; private proof must be collected |

## Commands and actual results

| Command | Exit | Evidence |
|---|---|---|
| `npm ci` | 0 | dependency install |
| `npm run lint` | 0 | `evidence/logs/lint.log` |
| `npm run typecheck` | 0 | `evidence/logs/typecheck.log` |
| `npm test` | 0 | 58 unit tests, `evidence/logs/unit.log` |
| `npm run test:integration` | 0 | 14 integration tests, `evidence/logs/integration.log` |
| `npm run demo` | 0 | 3 runs, regression detected, duplicate reduction, `evidence/logs/demo.log` |
| `npm run bench` | 0 | n=120/policy, `evidence/logs/bench.log` |
| `npm run export:gallery` | 0 | static sample data |
| `npm run build` | 0 | Vite production build |
| `npm run test:e2e` | 0 | 7 Playwright tests, `evidence/logs/e2e.log` |
| `npm run verify:release` | 0 | `evidence/verify-release.log` |

## Clean-checkout verification

2026-12-05T12:11Z, commit `36aec722bea4d66f94dd3153f612aefa349d1013`:

```bash
git clone <repo> /tmp/effectspec-clean && cd /tmp/effectspec-clean
npm ci
npm run verify:release
```

Result: `npm ci` exit 0, `verify:release` exit 0 (lint, typecheck, unit, integration, demo, bench,
gallery, build, e2e all pass). Clean clones write fresh artifacts; the committed static gallery data
is the same sampled evidence that the build regenerates.

## Ten consecutive demo rehearsals

2026-12-05T12:10Z, same clean clone: `npm run demo` run 10 times, **10/10 exit 0**. No failures
recorded.

## Release commits

- Code and evidence release: `e2fa640b12b64621d08a4e917c913e0cb649e067`
- Submission bundle and ledger: `36aec722bea4d66f94dd3156f612aefa349d1013` (note: `submission/release.json`
  records the code release SHA above)
- Push, public repository, video upload and submission are human steps.

## Files outside this repository

- Appended dated verification evidence to `/home/shiva/projects/nexus-hackthion/EVENT_VERIFICATION.md`.
- Unpacked the owner's provided `EffectSpec_Phase1_Hackathon.zip` into
  `/home/shiva/projects/nexus-hackthion/01_HACKATHON/` to read the specifications. No existing file
  outside this repository was modified.

## Residual risks

- Pre-event implementation may conflict with the event's new-project rule; the submitter must confirm
  eligibility or rebuild during the window.
- Team acceptance, India prize eligibility, video rules, exact deadline and the HackerSquad intake
  link remain open.
- Benchmark calibration uses one development seed, narrower than the planning target.
- No user trials and no public repository/video upload were performed.
