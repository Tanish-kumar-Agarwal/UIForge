# Color System Standards (Phase 09.3)

UIForge's intelligent color system (`@uiforge/tokens`, Contract 40 `uiforge.contract.color-system.v1`) converts eligible Phase 08 `DesignDecisionRecord` outputs (plus optional Phase 07 `ProductSpecification`, Phase 09.2 `TypographySystem`, and Phase 06 brownfield tokens) into deterministic, deeply frozen, WCAG-evaluated, DTCG 2025.10-interoperable color systems.

## 1. Standards & Epistemic Classification

- **Normative standards:** WCAG 2.2 `SC 1.4.1` (Use of Color), `SC 1.4.3` (Minimum Contrast: `4.5:1` normal, `3:1` large-scale ≥ `24px` regular or ≥ `18.66px` bold `≥ 700`; inactive/decorative exceptions), `SC 1.4.11` (Non-text Contrast: `3:1` interactive boundaries & meaningful graphics; decorative/inactive/essential/UA exceptions), `SC 2.4.7` (Focus Visible, AA), `SC 2.4.11` (Focus Not Obscured, AA — runtime only).
- **Enhanced targets & engineering policies:** WCAG 2.2 `SC 1.4.6` (`7:1` normal / `4.5:1` large, AAA) and `SC 2.4.13` (Focus Appearance: ≥ `2px` perimeter area & `3:1` contrast, AAA target adopted by UIForge).
- **Color science:** CSS Color Module Level 4 / Björn Ottosson (2020) linear sRGB ↔ OKLab/OKLCH matrices, IEC 61966-2-1 transfer threshold `0.04045`, CSS Color 4 §14.2.2 binary-search MINDE gamut mapping (`JND = 0.02` in `deltaEOK`, including initial `E < JND` clipped short-circuit), and Display P3 ↔ linear sRGB D65 conversion.
- **DTCG 2025.10 Format & Color Module** (Design Tokens Community Group specification/report, **not** a W3C Recommendation): structured `{ colorSpace, components, alpha?, hex }` objects with 6-digit `#rrggbb` sRGB fallbacks.
- **Contextual conventions & heuristics:** Hue harmonies, neutral temperatures, surface hierarchy, and dark-mode elevation lightening are contextual tendencies — never universal rules or stereotypes. Equal OKLCH numerical lightness differences improve over HSL but do **not** guarantee exact perceptual uniformity across viewing conditions, and `deltaEOK` is never a measure of aesthetic beauty.

## 2. Core Invariants

1. **Strict unrounded contrast comparison:** Compare `exactRatio >= requiredRatio` on quantized 6-digit sRGB fallback hex values. `floorContrastRatio2()` floors display values to 2dp so `4.499` displays as `4.49`, never `4.50`.
2. **Honest translucency:** Alpha backgrounds composite via CSS `sRGB source-over` only when an opaque backdrop is known. Unknown translucent contexts remain `UNVERIFIED`, never `VERIFIED`.
3. **Brand identity preservation:** User-provided and preserved brownfield colors retain `originalColor` untouched (`originalPreserved: true`). Inaccessible role pairings generate `accessibleAlternatives[]` instead of silently overwriting identity. Conflicting locked pairs block readiness (`BRAND_CONTRAST_CONFLICT`).
4. **Generated vs approved:** Palette proposals created without explicit user colors carry `approvalStatus: 'GENERATED_PROPOSAL'`.
5. **Non-stereotyped directionality:** Healthcare does not default blindly to blue; luxury does not default blindly to black and gold. Hues shift from brand keywords, category, direction, hybrid, and explicit exclusions.
6. **Intentional dark mode & unresolved themes:** Deep slate canvas (`L ≈ 0.18`, never `#000000` glare, `ANTI-COL-003`), progressive surface lightening (`canvas < primary < secondary < elevated`), and contextual chroma scaling (`0.78–0.88`). Prohibited themes are never generated directly or via `DUAL` / `SYSTEM`. `themeMode: 'UNRESOLVED'` stays `UNRESOLVED` with a single `PROPOSED_DEFAULT` theme (never silently promoted to `DUAL`).
7. **Dual-color focus indicators:** When a single focus ring fails `3:1` against surfaces/brand fills, emit `dualColorRequired: true` with `outerHaloColor` (`perimeterWidthPx: 2`), explicit `ringArrangement`, and ring-to-halo separation `>= 3:1`. Static ring colors never prove `SC 2.4.13` changed-pixel area or `SC 2.4.11` Focus Not Obscured (`UNVERIFIED` runtime checks).
8. **Cross-phase typography binding:** Supplied Phase 09.2 `TypographySystem` must pass Contract 39 schema, SHA-256 hash, `IMPLEMENTATION_READY` status, AND matching `decisionId`/`decisionHash`/`specificationRevision`/`specificationHash` before its `sizePxNominal` and `weight` govern `large-text` vs `normal-text` thresholds. Unrelated/stale typography fails with `TYPOGRAPHY_INTEGRITY_ERROR`.
9. **Multi-modal semantics & achromatic guard:** Status families require non-color cues (`SC 1.4.1`). Cultural associations are contextual notes, not universal facts. Red brand colors remain permitted (with `ANTI-COL-004` warning + direction-aware accessible hover/active shifts); achromatic brand colors (`C < 0.02`) never trigger false hue-collision warnings or arbitrary hue drift. Low button-vs-canvas contrast (`< 3:1`) emits a border-requirement warning (`SC 1.4.11`).
10. **Tamper-evidence, not authentication:** `colorHash` detects casual modification only. Static token checks never prove live browser rendering, image overlays, `SC 2.4.11` Focus Not Obscured, or CVD certification.

## 3. References

- [Design Token Standards](./design-token-standards.md)
- [Typography System Standards](./typography-system-standards.md)
- [Phase 05 Color Intelligence](../../research/phase-05/01-taxonomy/color-intelligence.md)
- [Phase 05 Color Anti-Patterns](../../research/phase-05/02-anti-patterns/color-anti-patterns.md)
- [ADR-002 Package Boundaries](../architecture/ADR-002-package-boundaries.md)
- [ADR-005 Design Knowledge Format](../architecture/ADR-005-design-knowledge-format.md)
