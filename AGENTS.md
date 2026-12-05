# Agent rules for this repository

This repository is the EffectSpec event implementation. The read-only planning package lives at
`/home/shiva/projects/nexus-hackthion/01_HACKATHON`; treat it as specification, not code. Do not copy
planning material into this repository without confirming the event rules permit it.

## Binding constraints

- Synthetic fixtures only. No production endpoints, real refunds, emails, bookings or ticket
  mutations.
- Loopback and approved package registries only. Do not add arbitrary network targets, proxies or
  redirect following.
- No paid resources, cards, cloud activation, hosted runners, auth, billing or multi-tenancy.
- No secrets or private evidence in the repository, logs or exported artifacts.
- No credential-bearing raw data, arbitrary filesystem paths or untrusted HTML in exports.
- The private oracle must never be reachable by a recovery policy through objects, APIs, logs or
  fixtures.
- Unknown stays unknown. Never turn missing, stale, incomplete or untrusted evidence into a pass.
- Never fabricate a test result, screenshot, receipt, measurement or Nexus contribution.

## Engineering rules

- Strict TypeScript, explicit runtime validation, pinned lockfile, UTC timestamps, integer logical
  ticks and seedable deterministic randomness.
- Domain code has no UI or framework dependency.
- Declared metadata, observed evidence and policy inference stay separate.
- TDD for core behavior: failing regression first, minimal fix, focused test, then full gate.
- Record commands, exit codes, artifact paths and commits in `LEDGER.md`. Record decisions and
  deviations in `DECISIONS.md`.
- Small commits. Do not rewrite generated benchmark history.

## Definition of done

Requirement ID, implementation location, changed files, tests and actual results, residual risks and
evidence path. `npm run verify:release` must pass. A public claim must trace to a report, manifest and
commit. Publish or submit only with explicit human approval.
