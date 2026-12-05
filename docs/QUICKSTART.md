# Quickstart

Requires Node 22 or newer and npm. No keys, cloud account or model API.

## Install and run

```bash
npm ci
npm run demo -- --seed 7
```

The demo prints a JSON summary. It runs three synthetic refund versions, exports scoped contracts,
detects an intentional retry regression, and compares recovery policies. Exit code `0` means the demo
completed as designed, even though some claims are expected to fail.

Generated artifacts land under `.effectspec/demo/`. Each run directory contains:

- `report.json` and `report.md`
- `contract.json`
- `manifest.json`
- `events.jsonl`
- `oracle.jsonl`
- `summary.json`
- `reproduction.json`

## Inspect and verify

```bash
npm run demo -- --out .effectspec/demo --seed 7
effectspec inspect .effectspec/demo/<run-id>
effectspec verify .effectspec/demo/<run-id>
```

`inspect` prints claim and scenario status. `verify` recomputes every manifest hash and exits `5` on
mismatch.

## Compare two versions

```bash
effectspec compare .effectspec/demo/<safe-run> .effectspec/demo/<regressed-run>
```

The comparison reports `comparable` or `non_comparable`, metadata changes and per-claim transitions.
Only a service-version change is the intended comparison axis; adapter or input-class changes are
non-comparable.

## Run the recovery demonstration

```bash
effectspec recover --contract .effectspec/demo/<run>/contract.json --fixture refund --seed 7
```

The output compares blind retry, conservative lookup and the contract-aware policy. Effect counts come
from the independent ledger, never from the policy's own claim.

## Benchmark

```bash
npm run bench -- --out .effectspec/bench
```

Writes `bench-manifest.json`, `episodes.jsonl`, `summary.json`, `report.md` and calibration runs.
All figures are measured on the local synthetic suite.

## Dashboard

```bash
npm run demo
npm run bench
npm run export:gallery
npm run build
npm run serve -- --dir apps/dashboard/dist --port 4317
```

Open `http://127.0.0.1:4317`. The gallery is static sample evidence and is permanently labelled as
synthetic.
