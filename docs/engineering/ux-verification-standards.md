# UIForge UX Verification Standards (Phase 11.4)

## 1. Purpose & Architectural Ownership

Verification spans two layers respecting [ADR-002](../architecture/ADR-002-package-boundaries.md):

- `@uiforge/component-registry` (Level 2) owns `runUxBrowserVerification()` (`src/verification/ux-browser-runner.ts`), executing real **React 19 + esbuild + headless Chromium + `@axe-core/playwright@4.14.1`** scenario runs (12 scenario apps + 13 negative runtime regressions) with offline network egress abort and Phase 10 fail-closed untrusted sandbox enforcement.
- `@uiforge/design-engine` (Level 3) owns `buildUxVerificationReport()` (`src/ux-intelligence/ux-verification-planner.ts`), emitting immutable **Contract 54** (`uiforge.contract.ux-verification.v1`, `UxVerificationReportSchema`, `UXVR-<12 HEX>`).

## 2. Five Verification Layers (Layers A–E)

| Layer | Name | Scope & Guarantees |
| :--- | :--- | :--- |
| `LAYER_A_STATIC` | Static Policy & Markup | Phase 11.1/11.2/11.3 invariants, contrast math, static signal checks. |
| `LAYER_B_BROWSER_STRUCTURAL` | Browser Geometry & Focus | Rendered target sizes (`24×24px` AA), focus visibility, sticky-header partial/full obscuration, modal trap & restore, `320px` reflow, `200%` text resize, WCAG `1.4.12` text spacing. |
| `LAYER_C_RUNTIME_BEHAVIOR` | Runtime User Journeys | Real React 19 pointer/keyboard interactions, native DOM verification of handler execution, target record ID, HTTP 500 fake-success checks, rapid double-click mutex, console/page errors, synthetic lab latency. |
| `LAYER_D_AUTOMATED_A11Y` | Automated `axe-core` | Real `@axe-core/playwright@4.14.1` scans (`wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`). Empty DOM, skipped scans, stale hashes, and unauthorized rule exclusions emit `BLOCKED`; `incomplete > 0` prevents `PASS`. |
| `LAYER_E_HUMAN_MANUAL` | Executable Human Manual Packets | Generates 7 revision-bound review packets (`PENDING` by default, never prefilled `PASSED`). |

## 3. Eight Mandatory Targets (`PH11.4-01`–`08`)

- `PH11.4-01`: Automated `axe-core` execution with strict version/hash/exclusion validation.
- `PH11.4-02`: Real Playwright behavioral scenario runs across 12 contexts (including RTL, reduced motion, dark theme, mobile, auth, healthcare, treasury, checkout, admin, docs, brownfield).
- `PH11.4-03`–`08`: Executable human review packets covering keyboard-only journey (`MREV-KBD-JOURNEY`), screen readers (`MREV-SR-WINDOWS-NVDA`, `MREV-SR-VOICEOVER`), focus order (`MREV-FOCUS-ORDER`), form usability (`MREV-FORM-USABILITY`), dynamic announcements (`MREV-LIVE-ANNOUNCE`), and zoom/reflow/spacing (`MREV-ZOOM-REFLOW`).

## 4. Trust, Evidence & Manual Review Guards

- `UNTRUSTED_ISOLATED_REQUIRED` without `sandboxVerified: true` / `sandboxExecuted: true` returns `BLOCKED` before launching host Playwright. Never execute untrusted code on host.
- Stale `sourceContentHash` or stale `verificationPolicyVersion` blocks acceptance cleanly and excludes rejected runs from scoring credit.
- Self-declared reviewer claims are strictly validated across BOTH Phases 11.3 and 11.4: agent/automated results cannot impersonate `HUMAN_REVIEWER`; synthetic names (`bot`/`ai`/`claude`/`fake`), non-ISO dates, short observations (`<12` chars), wrong `pageId`/`journeyId` scope, missing `assistiveTech` on screen-reader reviews, and reviewers outside `authorizedReviewers` are rejected back to `PENDING`; stale revision reviews transition to `NEEDS_RETEST`.
- Focus obscuration distinguishes `FULL` / `POINTER_INTERCEPTED` (`WCAG 2.2 SC 2.4.11` AA) from `PARTIAL` (UIForge policy / `SC 2.4.12` AAA).
- Persistent-label DOM checks (`label[for]`, wrapping `<label>`, or non-empty `aria-labelledby`) are framed strictly as `WCAG 2.2 SC 3.3.2 / UIForge persistent-label policy` (noting `axe-core` accepts `placeholder` as a fallback accessible name).
- All 12 browser scenarios are controlled synthetic interaction specimens with domain-relevant labels/records — NOT full production applications.
- `320px` viewport reflow is explicitly documented as distinct from `200%` text resize and `400%` browser zoom.
- `reportHash` (`UXVR-<12 HEX>`) provides **tamper-evidence only**, not cryptographic authentication or human sign-off.
- `packages/component-registry/tests/ux-browser-e2e.test.ts` runs mandatorily inside CI `browser-verify` with `UIFORGE_REQUIRE_BROWSER=1` on both Ubuntu 24.04 and Windows.
