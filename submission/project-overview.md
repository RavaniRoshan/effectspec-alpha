# EffectSpec alpha — project overview

> Pre-event alpha rehearsal. Not the official hackathon submission; the event repository will be
> created fresh during the authorized Dec 14 window.

## Intended user

An AI infrastructure or MCP maintainer at a small AI-native software team who is shipping a
side-effecting tool (refund, ticket, booking) to agent applications. Their job is to know whether a
timeout or lost response can be retried safely before release, without manually simulating network
failures or trusting an idempotency annotation.

## Problem

A tool response is not proof of a business effect. A write can commit before the response is lost, a
request can still be in flight after a timeout, and a public read can be stale. A blind retry may
duplicate the effect; refusing every operation hides completion. Declared annotations are hints, not
enforcement.

## Approach

EffectSpec is a local-first reliability contract lab:

1. Discover actual HTTP and MCP tool metadata over loopback. Declared annotations remain separate and
   untrusted.
2. Run controlled fault recipes against synthetic refund, ticket and booking fixtures. Transport
   outcome, physical calls and the independent ledger are recorded separately.
3. Evaluate claims `C01`–`C06` and `C08` per property. A counterexample fails a claim; missing,
   incomplete, stale or mismatched evidence is `unknown`.
4. Export canonical JSON, Markdown and a manifest with integrity hashes.
5. Compare service versions and show pass → fail or pass → unknown transitions.
6. Demonstrate a bounded recovery policy that reads only public evidence and never the oracle.

## What works in this release

- One-command credential-free demo.
- Three synthetic services, each with unsafe, safe and regressed variants.
- Real loopback HTTP writes/reads and real MCP `tools/list` / `tools/call` over stdio.
- Faults: lost response after commit, pre-commit timeout, late commit, stale negative read.
- Claim evaluator, canonical export, manifest verification and version comparison.
- Reference recovery controller with duplicate, completion and unknown outcomes.
- Paired benchmark: 120 synthetic episodes per policy, independent oracle metrics.
- Read-only static evidence gallery with keyboard-accessible tables and status text.
- Public sample gallery: https://ravaniroshan.github.io/effectspec-alpha/ (static, synthetic, no runner).

## Sample outcome

The deliberate regression from `safe-v2` to `regressed-v3` flips C01 and C05 from verified to failed.
In the recovery demo, blind retry duplicates the unsafe fixture's effect while the contract-aware
policy reconciles with one public read and confirms one effect. In the paired benchmark, the
contract policy has 0% duplicate rate and 100% verified completion; blind retry has 50% duplicates and
50% false success. These are synthetic local measurements, not production claims.

## What is not claimed

- No universal exactly-once guarantee, certification, security audit or enterprise readiness.
- No production API coverage, no live payment/booking/email side effects.
- No PMF, adoption or willingness-to-pay evidence.
- No runtime model dependency; the product works with no keys.
