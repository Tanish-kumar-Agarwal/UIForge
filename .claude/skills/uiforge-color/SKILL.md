---
name: uiforge-color
description: "Use when selecting brand/neutral/semantic palettes, generating OKLCH tonal ramps, gamut mapping wide-gamut colors, validating WCAG 2.2 contrast matrices, engineering light/dark themes and focus indicators, preserving brownfield colors, or exporting DTCG 2025.10 Color Module tokens (Phase 09.3+)."
---

# Intelligent Color System

`buildColorSystem()` in `@uiforge/tokens` (Level 2) produces deterministic, deeply frozen Contract 40 (`uiforge.contract.color-system.v1`) systems gated by Phase 09.1 `evaluateDecisionEligibility()`, verifiable via `verifyColorSystemIntegrity()`, and exported via `exportColorToDtcgDocument()` / `exportColorThemeDtcgDocuments()`.

## Decision Workflow

1. **Gate on DDR & cross-phase typography provenance first:** Never bypass tampered (`ERR_SECURITY_TOKEN_TAMPERED`), stale, inconsistent, or unapproved conditional decisions. Validate any supplied Phase 09.2 `TypographySystem` for schema, SHA-256 hash, `IMPLEMENTATION_READY` readiness, AND matching `decisionId`/`decisionHash`/`specificationRevision`/`specificationHash` before trusting its `sizePxNominal`/`weight` for `large-text` vs `normal-text` contrast (`TYPOGRAPHY_INTEGRITY_ERROR` on mismatch/staleness; conservative fallback when absent).
2. **Preserve brand identity & brownfield tokens honestly:**
   - Keep `originalColor` untouched (`originalPreserved: true`) on user-provided or brownfield-preserved brand colors; emit `accessibleAlternatives[]` when a brand color fails contrast for a specific role rather than silently overwriting identity.
   - Surface locked inaccessible pairs as `BRAND_CONTRAST_CONFLICT` (`BLOCKED`). Mark direction-derived proposals as `GENERATED_PROPOSAL` (never user-approved).
   - Remember Phase 06 summaries are non-exhaustive; consume `existingTokens[]` for real brownfield inventories.
3. **Avoid stereotypes, protect achromatic brands & respect exclusions:** Shift generated hues away from negated bands (`no blue`, `avoid neon`, etc.) and report `EXCLUSION_CONFLICT` when mandatory brand colors collide. Do not force healthcare → blue or luxury → black/gold. Red brand colors remain permitted with `ANTI-COL-004` warnings and direction-aware accessible hover/active shifts; near-achromatic brand colors (`C < 0.02`, e.g., `#000000`/`#ffffff`) must retain neutral chroma and never emit false hue collisions. Warn when primary button fills have `< 3:1` against canvas (`border.default` required).
4. **Use OKLCH + CSS Color 4 §14.2.2 gamut mapping (never naive HSL):**
   - Build monotonic 11-stop ramps (`50..950`) with Björn Ottosson OKLab/OKLCH matrices and CSS Color 4 binary-search MINDE gamut mapping (`JND = 0.02` in `deltaEOK`, including initial `E < JND` clipped short-circuit).
   - Keep sRGB 6-digit `#rrggbb` as the compatibility baseline; keep Display P3 optional metadata with verified sRGB fallback matching `sRGB fallback: #rrggbb`.
5. **Enforce exact contrast, complete matrix & honest translucency:**
   - Compare unrounded `exactRatio >= requiredRatio` on quantized serialized hex values; display floored 2dp ratios (`floorContrastRatio2`) so `4.499` never prints `4.50`.
   - Cover all unique pairs (zero duplicate `pairId`s): reading/muted/secondary/placeholder text across solid surfaces, `surface.selected`, `link`/`link-visited`, `inverse`, `on-brand`, interactive `hover`/`active` across all interactive semantic families, and `SC 1.4.11` interactive borders vs exempt decorative hairlines/inactive controls.
   - Composite translucent backgrounds via CSS `sRGB source-over` only over known opaque backdrops; mark unknown translucent contexts `UNVERIFIED` (never `VERIFIED`).
6. **Engineer intentional themes & dual-color focus rings:**
   - Light and dark themes are designed separately: dark canvas around `L ≈ 0.18` (never `#000000`, `ANTI-COL-003`), progressive surface lightening, contextual chroma scaling (`0.78–0.88`), identical semantic role parity.
   - Never generate prohibited `LIGHT`/`DARK` polarities directly or via `DUAL`/`SYSTEM`. Keep `themeMode: 'UNRESOLVED'` as `UNRESOLVED` with a single `PROPOSED_DEFAULT` theme (never silently promoted to `DUAL`).
   - Emit `dualColorRequired: true` (`primaryColor` + `outerHaloColor`, `2px` perimeter, explicit `ringArrangement`, verified ring-to-halo separation `>= 3:1`) whenever one ring fails `3:1` across surfaces/brand buttons; keep both `SC 2.4.13` geometry/changed-pixels AND `SC 2.4.11` Focus Not Obscured `UNVERIFIED` (runtime browser checks).
7. **Export compliant DTCG 2025.10 Color Module JSON:** Emit `{ colorSpace, components, alpha?, hex }` objects (Community Group report, not W3C Recommendation) and standalone per-theme override documents rather than inventing `$theme` keys.
8. **State limitations honestly:** Static tokens, `colorHash`, and approximate CVD matrices never prove live browser rendering, cryptographic approval, or accessibility certification.

## Verify

1. Run `pnpm vitest run packages/tokens/tests/color.test.ts` verifying Ottosson OKLab reference vectors, CSS Color 4 gamut mapping, exact unrounded threshold checks (`4.499 < 4.5`), sRGB compositing, all 15 scenarios, counterfactuals, DTCG 2025.10 round-trip, and mutation guards.
2. Confirm `pnpm test:boundaries`, `pnpm test:skills`, and `pnpm test` pass cleanly.

**Sources:** [Color System Standards](../../../docs/engineering/color-system-standards.md), [Design Token Standards](../../../docs/engineering/design-token-standards.md), [Typography System Standards](../../../docs/engineering/typography-system-standards.md), [Phase 05 Color Intelligence](../../../research/phase-05/01-taxonomy/color-intelligence.md).