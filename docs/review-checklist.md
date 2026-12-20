# Review checklist

Use this when reviewing a pull request. Note findings with a severity (high, medium, low). High-severity findings block merging.

## Correctness
- [ ] Does what the PR says, including edge cases (empty, missing, malformed, very large input).
- [ ] Engine code stays pure: no network, randomness, clock or AI calls.
- [ ] Every number shown to users comes from game data or the engine, never from the AI.

## Test coverage
- [ ] New logic has unit tests; new UI has component tests.
- [ ] A bug fix has a test that failed before the fix.
- [ ] Tests check behaviour, and would fail if the code broke.

## Security
- [ ] External input (pasted items, PoB2 codes, `.build` files, API responses, prompts) is validated.
- [ ] Auth and user data: access is checked on the server.
- [ ] No secrets in code, logs or client bundles. `.env` is not committed.
- [ ] New dependencies were approved.

## Error handling
- [ ] Failures are handled and give a useful message; nothing is silently swallowed.
- [ ] Outbound requests handle timeouts and rate limits.

## Performance
- [ ] No needless repeated work, unbounded loops or unbounded memory.
- [ ] No large data sent to the browser without need.
- [ ] External responses are cached where appropriate.

## Readability
- [ ] Clear names, small functions, no dead code.
- [ ] TypeScript strict; any `any` has a comment explaining why.

## GGG rules (desktop helper and outbound requests)
- [ ] One game action per keypress.
- [ ] Reads only the clipboard and `Client.txt`; writes only `.build` and `.filter` files.
- [ ] No memory reading, injection, automated play or game file changes.
- [ ] GGG API policies and rate limits are respected, with a descriptive User-Agent.
- [ ] No use of poe.ninja's builds or character endpoints.

## Docs
- [ ] Does `CLAUDE.md` need updating (commands, conventions, a repeated mistake)?
- [ ] Do `README.md`, `docs/` or `TODO.md` need updating?
