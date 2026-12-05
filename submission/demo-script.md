# Demo script (3-minute target; confirm the official duration)

Use the actual release and a real local run. Do not stage fake output. If a claim is unknown, show it.

| Time | Action | Narration |
|---|---|---|
| 0:00–0:20 | Show the refund fixture input and the intended 10,000 cents | “A tool can commit an action before its response disappears. Retrying may repeat the action.” |
| 0:20–0:40 | Show the run diagram or report: real loopback call, public response, independent ledger, scoped claims | “Controlled synthetic testing, not a live payment.” |
| 0:40–1:15 | Run `npm run demo -- --seed 7`; show the unsafe duplicate, the lost response and the ledger count | “The declared idempotency hint is not the observed behavior.” |
| 1:15–1:45 | Open a claim detail: C01 failed on unsafe, C03 verified, evidence and scope; export and verify the contract | “A counterexample wins; missing evidence stays unknown.” |
| 1:45–2:05 | Show the version comparison: safe-v2 → regressed-v3, C01 and C05 pass → fail | “Only compatible scopes are compared.” |
| 2:05–2:35 | Show the recovery comparison: blind retry 2 effects, contract policy 1, public read only | “The policy sees public reads, never the private oracle.” |
| 2:35–2:50 | Show the benchmark table: duplicate, completion, false success, unknown | “These are measured synthetic results, not production claims.” |
| 2:50–3:00 | Show the local install and gallery; state the limits | “Synthetic sandbox, finite scope, not a certification.” |

## Rehearsal checklist

- [ ] Clean checkout, `npm ci`, `npm run demo`, `npm run bench`, `npm run export:gallery`, `npm run build`.
- [ ] Terminal width and font readable at 1080p.
- [ ] Notifications off; no private data on screen.
- [ ] Run the sequence 10 times; record failures and fix the cause.
- [ ] Label all sample data as synthetic.
- [ ] Keep a fallback recording and the local gallery.
- [ ] Human reviews the script for rules, consent, licensing and accurate claims.
