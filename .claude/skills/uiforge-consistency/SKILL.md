---
name: uiforge-consistency
description: "Use when auditing CSS, Tailwind arbitrary classes, inline JSX styles, themes, spacing, radii, typography, duplicate primitives, or component overrides against an approved UIForge canonical token graph (Phase 09.7+)."
---

# Design System Consistency Validator

`validateProjectConsistency()` in `@uiforge/tokens` (Level 2) parses stylesheets and JSX/TSX/HTML sources with bounded comment-/string-aware lexers (`parseCssStylesheet`, `parseMarkupOrJsx`) and emits an immutable Contract 44 report (`CNS-<12 HEX>`). Never executes project code or modifies files.

## Decision Workflow

1. **Establish the approved reference graph first:** Supply a canonical graph from `assembleCanonicalTokenGraph()` (or `exportDesignSystem().graph`) plus any `brownfieldApprovedValues[]` and `approvedExceptions[]`. Do not flag established legacy tokens as defects without an approved target system.
2. **Cover all 7 mandatory categories accurately:**
   - `unapproved-color`: Normalize via `parseColorStrict()`. Distinguish approved opaque sRGB literals bypassing `var(--...)` (`INFO`, `safeAutoFix: true`) from unapproved, translucent (`alpha < 1`), and out-of-sRGB wide-gamut colors (`ERROR`, `safeAutoFix: false`). Report each gradient color distinctly.
   - `inconsistent-spacing`: Check margin/padding/gap only (respect `rootFontSizePx`); skip `%`/`em`/`vw`/`clamp()` rather than fabricating px conversions.
   - `duplicate-token-value`: Flag redundant **primitive** foundations only (respecting `rootFontSizePx` and alpha) — **never** collapse distinct semantic aliases that legitimately resolve to the same value.
   - `typography-drift`: Validate `font-size`, `font-weight`, `font-family`, and `line-height` against Phase 09.2.
   - `radius-inconsistency`: Normalize shorthand and logical corners; allow `0` universally and `50%`/`9999px` on circle/pill controls, warning when applied to structural containers (`.table`, `.card`, `.panel`, `.dialog`, `.code`).
   - `theme-mismatch`: Flag prohibited selectors, `@media (prefers-color-scheme)`, missing cross-theme override parity inside stylesheets, and cross-format CSS/TS parity leaks.
   - `component-token-override`: Detect scoped overrides of approved `--*` vars, target sizes `< 24px`, undeclared `var(--...)`, `transition: all`, and non-zero durations under `zeroMotionEnforced`.
3. **Preserve honesty & non-compensable blocking:** Mark runtime `calc()`/`env()`/dynamic inline styles `AMBIGUOUS_DYNAMIC` and SCSS/`@apply`/styled template literals/malformed CSS `UNSUPPORTED_PATTERN`. Never report `100%` or `CONSISTENT` when unresolved/dynamic/unsupported counts are non-zero. Prohibited themes and motion bypasses set `nonCompensableBlocked: true`.
4. **Prevent false positives:** Always skip comments, unrelated prose, and SVG identifiers; deduplicate identical root causes per `(category, filePath, observedValue, expectedTokenOrRule, status)`.

## Verify

1. Run `pnpm vitest run packages/tokens/tests/export-consistency.test.ts`.
2. Confirm `pnpm test:boundaries`, `pnpm test:skills`, and `pnpm test` pass cleanly.

**Sources:** [Consistency Validation Standards](../../../docs/engineering/consistency-validation-standards.md), [Export System Standards](../../../docs/engineering/export-system-standards.md), [Phase 05 Anti-Patterns](../../../research/phase-05/02-anti-patterns/ANTI-GENERIC-UI-MASTER-RULEBOOK.md).
