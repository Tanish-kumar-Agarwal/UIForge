---
name: uiforge-layout
description: "Use when designing or validating content widths, grid systems, spacing scales, content-driven breakpoints, container queries, fluid ranges, vertical rhythm, RTL-safe alignment, touch target floors, or DTCG 2025.10 layout exports (Phase 09.4+)."
---

# Intelligent Layout System

`buildLayoutSystem()` in `@uiforge/tokens` (Level 2) produces deterministic, deeply frozen Contract 41 (`uiforge.contract.layout-system.v1`) systems gated by Phase 09.1 `evaluateDecisionEligibility()`, verifiable via `verifyLayoutSystemIntegrity()`, and exported via `exportLayoutToDtcgDocument()`.

## Decision Workflow

1. **Gate on DDR & upstream integrity first:** Verify DDR eligibility plus any supplied `TypographySystem` (`TYP-*`) and `ColorSystem` (`CLR-*`) via `shared/upstream-verify.ts` (schema, SHA-256, `IMPLEMENTATION_READY`, matching `decisionId`/`decisionHash`/`specificationRevision`/`specificationHash`). Never swallow stale or foreign upstream artifacts.
2. **Respect Phase 09.2 reading measures & writing direction:** Pull `editorial-article`, `documentation`, `form`, and `card` widths directly from `TypographySystem.readingMeasures` (`TYPOGRAPHY_MEASURE_CONFLICT` on `>0.01rem` drift; narrow embedded clamping may narrow below `readingMeasures` only when padded inner width cannot hold full measure). Match `direction` (`ltr`/`rtl`) across typography and layout (`RTL_ASSUMPTION_VIOLATION` on mismatch or physical CSS leaks like `margin-left`/`text-align: left`).
3. **Choose contextual grids, check padded feasibility & honor polarity-aware exclusions:** Pick among `column`, `editorial`, `content-driven-css-grid`, `asymmetric`, `dashboard`, `sidebar-main`, `intrinsic-auto`, `flex-linear`, `single-column`. Always account for `maxWidthPx - 2 * containerPaddingPx` (`box-sizing: border-box`) and editorial flanking tracks; fall back to `single-column` inside narrow embedded containers. Parse exclusions via `hasActiveExclusion()` (so `"do not avoid 12-column grids"` is not misread). Verify every `responsiveTransitions[].atBreakpoint` resolves to `'base'` or a declared breakpoint.
4. **Calibrate spacing & decouple target sizes:** Treat `4px/8px` and modular scales as contextual heuristics, never universal laws. Keep visual padding independent from `touchTargetMinPx` — enforce WCAG 2.2 AA `SC 2.5.8` `>= 24px` floor (`TOUCH_TARGET_VIOLATION`), and distinguish enhanced AAA `SC 2.5.5` (`44px`) for coarse touch contexts.
5. **Derive content-driven breakpoints & safe containers:** Sort breakpoints and per-container thresholds strictly positive & ascending (`REVERSED_BREAKPOINTS`, `DUPLICATE_BREAKPOINT`, `OVERLAPPING_RESPONSIVE_RANGE`), enforce fluid `min <= max` (`INVERTED_FLUID_RANGE`), and treat `320 CSS px (20rem)` strictly as the `SC 1.4.10` reflow reference viewport (not a minimum device width). Never emit indiscriminate `overflow: hidden`; use `local-scroll-2d` for tables/code and `wrap-break-word` for prose.
6. **Enforce logical alignment & Gestalt rhythm:** Use logical `start`/`end`/`center`/`stretch`/`baseline`. Start-aligned prose and end-aligned numeric cells (`EVID-DOM-001`) are scannability conventions — never claim they are normative WCAG requirements. Anchor vertical rhythm to body line-height (`major-section > related-subsection > paragraph-group > heading-to-content`).
7. **Keep DTCG 2025.10 export clean & verify combined graph precedence:** Emit only portable `px`/`rem` objects (`Community Group report`, not W3C Recommendation) and keep `clamp()`, `fr`, `minmax()`, and `@container` under `$extensions['dev.uiforge']`. Use `mergeAndVerifyDesignSystemTokens()` when merging Contracts 38–42 (`C39–C42` supersede overlapping `C38` seed tokens).
8. **State runtime caveats honestly:** Never claim live `SC 1.4.10` reflow, `SC 2.4.11` Focus Not Obscured, or cryptographic approval from static tokens or `layoutHash`.

## Verify

1. Run `pnpm vitest run packages/tokens/tests/layout-motion.test.ts`.
2. Confirm `pnpm test:boundaries`, `pnpm test:skills`, and `pnpm test` pass cleanly.

**Sources:** [Layout System Standards](../../../docs/engineering/layout-system-standards.md), [Design Token Standards](../../../docs/engineering/design-token-standards.md), [Typography System Standards](../../../docs/engineering/typography-system-standards.md), [Phase 05 Layout Engineering](../../../research/phase-05/01-taxonomy/layout-engineering.md).
