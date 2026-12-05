# Submission bundle

This directory maps the local release to the official submission fields. It is prepared, not
submitted. The human submitter owns registration, consent, credentials, private evidence, publishing
and the final form.

> **Pre-event alpha rehearsal.** This bundle is a test artifact, not the official submission. The
> event repository will be created fresh during the authorized Dec 14 window.

## Field map

| Official requirement | Artifact | Status |
|---|---|---|
| Project overview (user, problem, approach) | `submission/project-overview.md` | Ready |
| Public GitHub repository | https://github.com/RavaniRoshan/effectspec-alpha | **Alpha rehearsal**; not the event submission |
| Demo video on HackerSquad | `submission/demo-script.md`, `submission/recording-kit.md`, `submission/recording/demo.cast` | **Human step**: record/upload; kit and real cast provided |
| Team, track, coding agent, model option | `submission/README.md` (this file) | **Human fills**: names, track, registered option |
| Private redacted Nexus proof per teammate | `submission/nexus-evidence-checklist.md` | **Human collects** via the designated private channel |
| Prior work and AI assistance disclosure | `submission/prior-work-disclosure.md` | Ready; human reviews |
| Public static gallery (optional) | https://ravaniroshan.github.io/effectspec-alpha/ | **Alpha sample evidence**; not the event submission |
| Benchmark protocol, raw results, hashes | `submission/release.json`, `submission/benchmark-hashes.json`, `.effectspec/bench/` | Generated from the local release |
| Submission receipt and timestamp | — | **Human saves** after submitting |

## Eligibility warning — read before submitting

The live official rules say the project must start during the build period beginning **December 14**
and be built with Fireworks Nexus during the event. This repository was built before that window at
the owner's explicit direction. Disclosure does not by itself make pre-event code eligible. No
organizer approval is claimed. The submitter must confirm the rules and decide whether this entry can
be submitted as eligible, or whether to rebuild a fresh repository during the authorized window. See
`submission/prior-work-disclosure.md` and `DECISIONS.md` ADR-000.

## Submission checklist

- [ ] Confirm the team has 3–5 individually approved, linked humans.
- [ ] Confirm the track and the registered Nexus model option for every teammate.
- [ ] Confirm India/prize eligibility and the designated recipient.
- [ ] Confirm the exact build start, video rules, intake link and deadline with the organizer.
- [ ] Create the public repository only after human approval and a rules check.
- [ ] Record the demo from this release; show a real run, not a mockup.
- [ ] Collect each teammate's redacted Nexus proof privately; never commit it.
- [ ] Fill the release SHA and links in `release.json` / the portal.
- [ ] Submit before the verified deadline and save the receipt.
- [ ] Freeze the submitted commit; do not alter the release without rule permission.
