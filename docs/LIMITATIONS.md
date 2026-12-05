# Limitations and non-goals

- **Synthetic only.** Every fixture is fictional and bound to loopback. This is not evidence about
  arbitrary production payment, ticket, booking, email or MCP servers.
- **Finite scope.** A contract covers the tested operation, input class, fault conditions, timing
  ranges and evidence seeds. It is not a universal guarantee.
- **Not a certification.** No formal proof, no security certification, no exactly-once guarantee, no
  identity attestation.
- **Logical time.** Logical ticks model the tested fault profile. Wall-clock behavior is diagnostic
  only and is not claimed as real network timing.
- **Hashes are integrity, not authenticity.** A valid hash detects mismatch. It does not prove who
  produced the file or that the evidence is trustworthy.
- **Recovery controller is a demonstration.** It is not automatic enforcement for a real agent, and
  it does not compensate automatically.
- **P0 boundaries.** No arbitrary remote writes, no user-supplied adapter, no GitHub Action, no
  model-driven runtime experiment, no hosted runner, no auth, billing, multi-tenancy or Phase 2.
- **No user trials.** No demand, willingness-to-pay, adoption or PMF claim is made.
- **Benchmark sample is small.** 120 paired synthetic episodes per policy. Confidence intervals are
  reported where computed but do not establish production generalization.
- **Gallery is sample evidence.** It is pre-generated, static and permanently labelled synthetic.
- **Name and license.** EffectSpec is a working name; trademark and license compatibility need human
  review before publishing.

Unsupported or deferred features are omitted from the UI rather than shown as dead controls.
