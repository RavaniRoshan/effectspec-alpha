# Contributing

## Setup

```bash
npm ci
npm run lint
npm run typecheck
npm test
npm run test:integration
npm run test:e2e
```

## Rules

- Keep the domain engine free of UI and framework dependencies.
- Validate runtime input explicitly; reject unknown schema versions and malformed enums.
- Keep declared metadata, observed evidence and policy inference separate.
- Never let the recovery policy reach the private oracle through an object, API, log or fixture.
- Unknown stays unknown. Do not weaken a test to turn an unknown into a pass.
- Add negative and positive cases. A test that only reads implementation output as truth is not
  acceptable.
- Use canonical JSON and SHA-256 for artifacts. Write atomically and finalize the manifest last.
- All timestamps are UTC. Randomness must be seedable. Logical ticks are integers.
- No secrets, private evidence or personal data in the repository, logs or exports.

## Definition of done

List the requirement, implementation location, changed files, commands with actual exit codes,
artifact path, residual risk and any scope cut. Update `LEDGER.md` and `DECISIONS.md`. Run the full
release verification before claiming completion.

## Security reporting

This is an event prototype. Do not point it at production systems. Report suspected path traversal,
SSRF, injection, secret leakage or integrity bypass privately to the repository owner; do not open a
public issue with exploit details.
