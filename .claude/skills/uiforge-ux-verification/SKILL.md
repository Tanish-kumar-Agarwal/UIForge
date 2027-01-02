---
name: uiforge-ux-verification
description: "Use when building, running, or auditing Phase 11.4 UX verification (Contract 54): real React 19 + Chromium + @axe-core/playwright runs in @uiforge/component-registry, Layers A-E planning, untrusted sandbox gating, stale evidence rejection, and executable human manual review packets."
---

# UX Verification (Phase 11.4)

Combines `@uiforge/component-registry` (`runUxBrowserVerification()`, real React 19 + esbuild + Chromium + `@axe-core/playwright@4.14.1`) with `@uiforge/design-engine` (`buildUxVerificationReport()`, **Contract 54**, `UXVR-<12 HEX>`).

## Non-Negotiable Invariants

1. **Fail-closed untrusted boundary:** `UNTRUSTED_ISOLATED_REQUIRED` without `sandboxVerified: true` / `sandboxExecuted: true` returns `BLOCKED` before launching host Playwright. Never execute untrusted code on host.
2. **Real DOM assertions only:** Verify rendered handler execution, target record ID, HTTP error handling, rapid double-click mutex, partial/full sticky-header obscuration, modal focus trap/restore, `320px` reflow, `200%` resize, and text spacing directly from DOM state — never short-circuit detectors via fixture enums.
3. **Strict `axe-core` hygiene:** Empty DOM (`auditedNodeCount === 0`), skipped scans, mismatched `sourceContentHash`, mismatched `verificationPolicyVersion`, or unauthorized rule exclusions emit `BLOCKED`. `incomplete > 0` prevents `PASS`.
4. **Honest human review packets:** Default all 7 manual scripts (`MREV-*`) to `PENDING`. Reject agent/automated `PASSED` impersonations, synthetic reviewer names (`bot`/`ai`/`claude`/`fake`), non-ISO dates, `<12`-char observations, wrong `pageId`/`journeyId` scope, missing `assistiveTech` on screen-reader reviews, and reviewers outside `authorizedReviewers` consistently across BOTH Phases 11.3 and 11.4; mark stale hashes `NEEDS_RETEST`.
5. **Zoom, focus & persistent-label distinctions:** Distinguish `FULL`/`POINTER_INTERCEPTED` (`SC 2.4.11` AA) from `PARTIAL` (UIForge policy / `SC 2.4.12` AAA); frame placeholder-only detection as `WCAG 2.2 SC 3.3.2 / UIForge persistent-label policy`; never claim `320px` reflow substitutes for `200%` text resize or `400%` browser zoom.
6. **Mandatory CI lane:** `packages/component-registry/tests/ux-browser-e2e.test.ts` runs inside `browser-verify` with `UIFORGE_REQUIRE_BROWSER=1` on both Ubuntu 24.04 and Windows.

## Verification

- Run `pnpm build`, `pnpm typecheck`, `pnpm test:boundaries`, and `pnpm test:skills`.
- Run `packages/component-registry/tests/ux-browser-e2e.test.ts` with `UIFORGE_REQUIRE_BROWSER=1`.

**Sources:** [UX Verification Standards](../../../docs/engineering/ux-verification-standards.md), [ADR-002](../../../docs/architecture/ADR-002-package-boundaries.md).
