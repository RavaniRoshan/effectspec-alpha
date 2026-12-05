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
| G6 release ready | Partial | Published public repo and clean-clone verify pass; narrated video upload, user trials and a second-human checkout remain human steps |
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
| T21 video | Partial | Real cast + transcript + short silent MP4 clip; narrated video and upload remain human |
| T22 Nexus evidence | Human step | Checklist prepared; private proof must be collected |

## Commands and actual results

| Command | Exit | Evidence |
|---|---|---|
| `npm ci` | 0 | dependency install |
| `npm run lint` | 0 | `evidence/logs/lint.log` |
| `npm run typecheck` | 0 | `evidence/logs/typecheck.log` |
| `npm test` | 0 | 71 unit tests, `evidence/logs/unit.log` |
| `npm run test:integration` | 0 | 14 integration tests, `evidence/logs/integration.log` |
| `npm run demo` | 0 | 3 runs, regression detected, duplicate reduction, `evidence/logs/demo.log` |
| `npm run bench` | 0 | n=120/policy, `evidence/logs/bench.log` |
| `npm run export:gallery` | 0 | static sample data |
| `npm run build` | 0 | Vite production build |
| `npm run test:e2e` | 0 | 7 Playwright tests, `evidence/logs/e2e.log` |
| `npm run verify:release` | 0 | `evidence/verify-release.log` |
| `npm run verify:submission` | 0 | 27 artifacts, 3 demo runs, 29 files |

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

## Post-release export hardening

2026-12-05T13:01Z. Defect found after the P0 release: absolute host paths (`/home/shiva/...`) leaked
into `submission/release.json`, `submission/demo-summary.json`, the recording files and the dashboard
sample data, violating the export-safety rule.

Fix: `packages/domain/src/export-safety.ts`; the CLI writes relative run directories; the submission
bundler rewrites absolute directories, clears stale evidence directories and rejects host paths; the
dashboard gallery uses only the current demo snapshot; `verify:release` and the new
`verify:submission` scan published artifacts.

Actual results:

- `npm test` exit 0, **66/66** tests in 8 files.
- `npm run verify:release` exit 0 at 2026-12-05T12:56:50Z (nine gates, host-path scan).
- `npm run submission:bundle` then `npm run verify:submission` exit 0: **27 artifacts, 3 demo runs,
  29 files**.
- Cast and transcript re-recorded from a real run; `demo.mp4` is a 42 KB silent six-frame clip
  rendered with agg 1.9.0 and ffmpeg. It is B-roll only; the narrated submission video remains human.
- No commit, push or upload was performed.

## Bench calibration aggregation

2026-12-05T13:22Z. The benchmark previously built each calibration contract from seed `1` only,
narrower than the planning target of aggregating seeds `1–10`. `aggregateContracts` now combines
seeds `1–10` per fixture/variant: a claim is verified only if every seed verifies it, failed if any
seed has a counterexample, otherwise unknown with the reason union. Aggregate scopes record all
evidence seeds and use the earliest validity bound.

- `npm test` exit 0, **71/71** tests in 9 files (5 new aggregation tests).
- `npm run bench` exit 0 in ~12s, n=120 per policy, manifest `calibrationSeeds: [1..10]`.
- Results unchanged: D contract-aware duplicate 0%, verified completion 100%, false success 0%.
- Held-out seeds `101–105` remain frozen; calibration never reads them.
- Submission artifacts regenerated from this benchmark.

## Pushed release and clean-clone verification

2026-12-05T14:28Z, public repository `https://github.com/RavaniRoshan/effectspec-alpha`:

- `56c1d17` — hardening, export safety, submission verifier, and 10-seed calibration.
- `3516b64` — release bundle and public repository URL.
- Clean clone of `3516b64`: `npm ci` exit 0; `npm run verify:release` exit 0 at
  2026-12-05T14:28:35Z (nine gates); `npm run verify:submission` exit 0 (27 artifacts, 3 demo runs,
  release SHA `56c1d17`). The verifier warns that the bundle SHA is the code commit, not the
  later bundle-recording commit; that is expected.
- The clean checkout was performed by the agent, not a second human. G6 still requires a human
  checkout and user trials.

## Public static gallery

2026-12-05T14:38Z: GitHub Pages deployed from `.github/workflows/pages.yml` at
https://ravaniroshan.github.io/effectspec-alpha/. HTTP 200 for the page and `data/index.json`; the gallery
reports `sample: true`, 3 runs and benchmark evidence. CI and Pages runs for `d80509f` both passed.
The page is static sample evidence and never runs tools.

## Alpha repository marker

2026-12-05T14:58Z: renamed the public repository from `effectspec` to `effectspec-alpha` and marked
it as a pre-event rehearsal / test subject. The README, `PRE_EVENT_NOTICE.md`, submission docs,
dashboard and repository description state that it is **not** the official hackathon submission. The
event repository will be created fresh during the authorized Dec 14 window. Live gallery:
https://ravaniroshan.github.io/effectspec-alpha/.

## Release commits

- Code and evidence release: `e2fa640b12b64621d08a4e917c913e0cb649e067`
- Submission bundle and ledger: `36aec722bea4d66f94dd3156f612aefa349d1013` (note: `submission/release.json`
  records the code release SHA above)
- Post-release hardening and calibration: `56c1d17576b781f286920c237369fed42e5b40a6`
- Release bundle update: `3516b64` (records `56c1d17`)
- Push and clean-clone records: `cbadc2c`
- GitHub Pages workflow: `d80509f`
- Live gallery links and deployment record: `ebcc95f`
- Alpha marker and final alpha bundle: `c3e1781`, `98deb7d`
- Public repository: https://github.com/RavaniRoshan/effectspec-alpha
- Narrated video upload, HackerSquad submission, receipt and eligibility confirmation are human steps.

## Files outside this repository

- Appended dated verification evidence to `/home/shiva/projects/nexus-hackthion/EVENT_VERIFICATION.md`,
  including the 2026-12-05T13:01Z release-side status; no human/organizer gate was marked confirmed.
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
