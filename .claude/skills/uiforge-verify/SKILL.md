---
name: uiforge-verify
description: "Use before calling any UIForge change done, and when a check fails or a test seems to ignore your edit. Lists the CI gates, the order that matters, and what each one misses."
---

# Verify

Run the checks CI runs, then use the thing you changed.

## Gates

`pnpm build` comes first. Packages import each other through `dist/`, and `pnpm test` does not build. Without it, a consumer's tests run against your old code and pass.

```bash
pnpm build && pnpm typecheck
pnpm lint
pnpm format:check
pnpm test
pnpm test:boundaries
pnpm test:licenses
pnpm test:skills
```

Everything after the first line is independent. Run those in parallel. Run one package's tests with `pnpm vitest run packages/<pkg>`.

## What a green run misses

- `lint` only warns on `any`. Read the warnings.
- `test:boundaries` checks TypeScript source circularity via Madge (70 files across 6 packages as of Phase 07.3) and import allowlists, but only prints `[WARN]` for an unlisted package. Search the output for `[WARN]` and confirm analyzed file counts are non-zero.
- `test:licenses` checks root `node_modules` with hardcoded fallbacks for `zod` and `@modelcontextprotocol/sdk` and skips `UNKNOWN`. See **uiforge-dependencies**.
- `format:check` covers `packages/**/*.{ts,json}` and root `*.{json,mjs,yaml,yml}` (not `scripts/` or `.claude/`).
- No local gate enforces the lockfile. CI stops at install when `pnpm-lock.yaml` is stale. After any `package.json` change, run `pnpm install --frozen-lockfile`.

## Prove the change

- Scanner → scan a real project and read the JSON. Then run `git status` there. It must be unchanged.
- MCP tool → call it from a real client, once with good input and once with bad.
- Contract → parse the output of the real producer.
- Bug fix → show the test failing before the fix.

Never mock contract validation. Never edit a test to match output you have not explained.

A failure you did not cause still gets reported. Check it with `git stash` only if the tree holds nothing but your own work. Otherwise use a separate worktree. Name it as already failing, and leave it unless asked.

**Reply:** each gate and its result, what you exercised by hand, and what you did not check.

**Added here, not in the docs:** build first, and the "prove the change" list.

**Sources:** [testing standards](../../../docs/engineering/testing-standards.md), [coding standards](../../../docs/engineering/coding-standards.md), [`ci.yml`](../../../.github/workflows/ci.yml).
