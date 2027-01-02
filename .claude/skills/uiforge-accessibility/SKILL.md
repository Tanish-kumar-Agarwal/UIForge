---
name: uiforge-accessibility
description: "Use when building, reviewing, or auditing Phase 11.3 accessibility engineering (Contract 53) in @uiforge/design-engine: semantic HTML, keyboard/focus rules, accessible names, exact unrounded contrast, WCAG 2.2 A/AA/AAA epistemic classification, modal focus lifecycle, reduced motion, or touch targets."
---

# Accessibility Engineering (Phase 11.3)

`buildAccessibilityEngineeringReport()` in `@uiforge/design-engine` emits an immutable **Contract 53** `AccessibilityEngineeringReport` (`A11YR-<12 HEX>`) targeting WCAG 2.2 Level AA across `PH11.3-01`–`11`.

## Non-Negotiable Invariants

1. **Never claim conformance:** Keep `wcagConformanceClaimed: false` permanently. Zero `axe-core` violations and accessibility-tree inspection never prove full WCAG 2.2 AA conformance.
2. **Exact unrounded contrast:** Use `computeContrastRatioUnrounded()` (`>= 4.5` normal text, `>= 3.0` large text / non-text UI). Never round `4.499:1` up to `4.5:1`. Unresolved gradients, images, or unknown backgrounds stay `UNVERIFIED`.
3. **Separate normative AA from AAA & policy:**
   - Target size: `SC 2.5.8` (**24×24 CSS px** AA minimum) vs `SC 2.5.5` (**44×44 CSS px** AAA / touch guidance).
   - Focus: `SC 2.4.7` / `SC 2.4.11` (AA) vs `SC 2.4.13` (AAA Focus Appearance).
   - Motion: `SC 2.3.3` (AAA) vs UIForge internal reduced-motion policy.
4. **Accessibility tree ≠ screen reader:** Keep `manualScreenReaderStatus` as `MANUAL_REVIEW_PENDING` until a valid, revision-bound, dated, non-synthetic `HUMAN_REVIEWER` supplies real NVDA/VoiceOver/JAWS/TalkBack/Orca/Narrator evidence (`>= 12` chars; checked identically in Phases 11.3 and 11.4).
5. **Backward compatibility:** Use `AccessibilityEngineFindingSchema` so Contract 50 `AccessibilityFindingSchema` remains intact.

## Verification

- Run `pnpm build`, `pnpm typecheck`, `pnpm test:boundaries`, and `pnpm test:skills`.
- Verify `packages/design-engine/tests/ux-intelligence-benchmark.test.ts` (80 a11y/contrast cases).

**Sources:** [Accessibility Engineering Standards](../../../docs/engineering/accessibility-engineering-standards.md), [ADR-002](../../../docs/architecture/ADR-002-package-boundaries.md).
