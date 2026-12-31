---
name: uiforge-typography
description: "Use when selecting font families/pairings, validating font weights/axes/licenses/scripts, computing type scales, line heights, letter spacing, reading measures, semantic heading hierarchies, or exporting DTCG 2025.10 composite typography tokens (Phase 09.2+)."
---

# Intelligent Typography System

`buildTypographySystem()` in `@uiforge/tokens` (Level 2) produces deterministic, deeply frozen Contract 39 (`uiforge.contract.typography-system.v1`) systems gated by Phase 09.1 `evaluateDecisionEligibility()`, verifiable via `verifyTypographySystemIntegrity()`, and exported via `exportTypographyToDtcgDocument()`.

## Decision Workflow

1. **Gate on DDR eligibility first:** Never bypass tampered (`ERR_SECURITY_TOKEN_TAMPERED`), stale, inconsistent, conflicting, or unapproved conditional decisions. Use `allowArchitecturalPreview: true` only for `BLOCKED_PREVIEW_ONLY` exploration.
2. **Respect brownfield & offline constraints before choosing fonts:**
   - Preserve Phase 06 `styling.fonts` / `existingFonts[]` unless redesign is authorized; surface unverified commercial licenses as `UNKNOWN_LICENSE` blockers instead of fabricating SIL OFL.
   - If `offlineOnly` or `prohibitExternalFonts` is set, select zero-download `SYSTEM_LOCAL` OS stacks (noting OS-dependent weights/metrics) and reject remote/package-required overrides (`PROHIBITED_EXTERNAL_FONT`).
3. **Select fonts by domain, script, and actual code usage:**
   - Prefer single-family systems when coherent (Atkinson Hyperlegible for clinical healthcare, Plus Jakarta Sans for consumer mobile, Source Sans 3 for Swiss/corporate). Do **not** default every project to Inter or Geist.
   - Assign a monospace **webfont** to `code` only when code/CLI/technical identifier content is likely (`includeCodeFont` or detected signals); otherwise keep zero-download `system-mono-stack` so non-code products avoid wasted requests and proportional fonts are never assigned to `code`.
   - Keep `pairingStrategy.familyCount` aligned with active non-fallback families and deduplicate primitives by `catalogueId` and `primitive.font.tracking.zero`.
   - Never download fonts silently; non-system catalogue fonts report `PACKAGE_OR_SELF_HOST_REQUIRED`.
4. **Verify weights, styles & axes against authoritative metadata:** Snap automatic selections to verified `supportedWeights` or `variableAxes[tag='wght']` (IBM Plex static `100–700` incl. `450` Text; Atkinson Hyperlegible static `[400, 700]` + `tnum`; Space Grotesk upright only, no native italic; Fraunces `tnum` supported; Noto Devanagari/Hebrew/Thai include `wdth 62.5–100`). Block ultra-light (`< 300`) body/secondary/control weights (`ULTRA_LIGHT_BODY_RISK`).
5. **Derive scale, leading, tracking & measure from context:**
   - Ratios: `1.067` compact financial, `1.125` technical/corporate, `1.2` mobile editorial / balanced web, `1.25` desktop editorial/luxury, `1.333` expressive. Use `rem` for `SC 1.4.4` zoom compatibility, adjusting body leading for `xHeight` (`+0.05` tall) and complex scripts (`+0.15`). Keep fluid `clamp()` bounds inside `tokenIntegration.fluidScales`, outside DTCG 2025.10 `dimension` tokens.
   - Set `direction` from `primaryScript` (default `scripts[0]`) so mixed `['latin', 'arabic']` stays `ltr` with `dir="rtl"` / `<bdi>` guidance for secondary RTL regions. Lock author-default `letterSpacing` to `0em`/`0rem` for Arabic, Devanagari, Hebrew, Thai, and CJK (does **not** restrict user accessibility overrides; `SC 1.4.12` exempts scripts without letter spacing).
   - Derive `maxWidth` from mobile/density/healthcare/`xHeight`/script context; omit Latin `ch` hints on complex scripts.
6. **Separate HTML semantics from visual scale & WCAG truth:** Keep KPI numerals as `<p>`/`<span>` and decorative eyebrows as `<span>`; reject skipped global levels (`h1` → `h3`). Treat single `<h1>` per page as an **architectural convention (`WARNING`)**, not a universal normative WCAG failure (`SC 1.3.1` / `SC 2.4.6` do not prohibit multiple `<h1>` tags).
7. **State runtime limits honestly:** `rem` ≠ proof of `SC 1.4.4`, `max-width` ≠ proof of `SC 1.4.10`, default spacing ≠ proof of `SC 1.4.12`, and `typographyHash` / caller notes ≠ cryptographic authorization.

## Verify

1. Run `pnpm vitest run packages/tokens/tests/typography.test.ts` covering all 12 scenarios, counterfactuals (code vs non-code, proportional-mono guard, mobile vs desktop editorial, mixed Latin+Arabic, brownfield preserve vs redesign), DTCG 2025.10 composite round-trip, and negative/mutation guards.
2. Confirm `pnpm test:boundaries`, `pnpm test:skills`, and `pnpm test` pass with zero errors.

**Sources:** [Typography System Standards](../../../docs/engineering/typography-system-standards.md), [Design Token Standards](../../../docs/engineering/design-token-standards.md), [ADR-005](../../../docs/architecture/ADR-005-design-knowledge-format.md), [ADR-002](../../../docs/architecture/ADR-002-package-boundaries.md).
