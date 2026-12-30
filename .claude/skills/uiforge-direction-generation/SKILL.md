---
name: uiforge-direction-generation
description: "Use when generating visual direction candidates (Phase 08.3, Contract 34), differentiating design alternatives, composing compatible hybrids, or reviewing candidate traceability prior to ranking or token generation."
---

# Visual Direction Generation

Run `generateVisualDirectionCandidates(spec, { projectAnalysis, designContext, registry, targetCandidateCount, allowHybrids })` from `@uiforge/design-engine` to synthesize unranked, structurally differentiated Contract 34 candidates across all nine mandatory strategy dimensions.

## Use It Correctly

1. **Validate every input and reject stale/tampered context.**
   - Parse Contract 31 (`ProductSpecification`), optional Contract 29 (`ProjectAnalysisResult`), and optional pre-computed Contract 33 (`DesignContext`).
   - Recompute `expectedContext = analyzeDesignContext(spec, { projectAnalysis, engineVersion })` and reject **any** divergence in supplied `designContext` (`ERR_VALIDATION_SCHEMA_MISMATCH`) so tampered conflicts, stripped exclusions, or forged identity fields cannot silently pass.
2. **Never fabricate unsuitable filler — and handle unknown domains honestly.**
   - Draw primaries and hybrid secondaries from `SUITABLE` / `CONDITIONAL_BROWNFIELD` directions via **uiforge-visual-directions** (`assessCompatibility()`).
   - `CRITICAL` conflicts or zero viable directions → `NO_VIABLE_CANDIDATES` (`candidates: []`).
   - `FAILED`/`0`-file brownfield scans or truly empty specs → `INSUFFICIENT_CONTEXT` (`candidates: []`).
   - Unclassified (`unknown`) domains with real product context and zero constraint violations → provisional `LIMITED_VIABLE_CANDIDATES` (`confidence: LOW`) drawn solely from neutral constraint-preserving directions. Never pad with `UNSUITABLE` directions.
3. **Differentiate structurally, not superficially.** Select via greedy max-min ordinal distance across the 9 Phase 08.1 axes plus `contentScannabilityFocus` diversity so candidates differ in composition, hierarchy, density, interaction, and philosophy — never just swapped fonts or colors. Treat `normalizedAxisDistance` as structural separation only, never as an aesthetic quality score.
4. **Keep hybrids coherent, genuinely blended, and bounded.** Emit `HYBRID_DIRECTION` only when the secondary partner is viable, `composeHybrid()` reports `COMPATIBLE`, `secondaryWeight` is in `[0.1, 0.45]`, and separation is `>= 0.16`. Synthesize `layoutStrategy`, `typographyStrategy`, `colorStrategy`, `componentStrategy`, and `motionStrategy` semantically from both primary and secondary rules (never copy `primary.*` verbatim with a trailing note). When dark or light mode is prohibited, exclude `DUAL` and `SYSTEM` as well as the prohibited mode itself.
5. **Ground all nine strategies in real intent, capability signals, and schema-safe fallbacks (**uiforge-design-context**).**
   - Guarantee every `.min(2)` strategy array (including `informationPrioritization`) has honest, context-safe fallback items even on minimal/unknown-domain inputs, and wrap schema validation failures in `UIForgeError(ERR_VALIDATION_SCHEMA_MISMATCH)` (never leak raw `ZodError`).
   - Drive `isDataFocused`, operating-environment ergonomics (protective handwear, harsh/glare/low-light field conditions), and tonal tension from general capabilities/operating conditions — not bare industry labels (e.g., never force ledger `tabular-nums` on a fintech marketing site) or narrow scenario keywords.
   - Preserve **every** explicit avoidance/exclusion (including trailing `"Dark mode prohibited."`) and unresolved dependency; override `motionStrategy` to `0ms` static state switches when animations/motion are prohibited.
   - Zero invented hex codes in palette-prescribing fields, zero fabricated KPIs or demographics, and explicit separation of WCAG 2.2 AA normative (`4.5:1`/`3:1`, `24×24 CSS px` SC 2.5.8) from AAA/HIG heuristics (`44×44px` SC 2.5.5, `prefers-reduced-motion` SC 2.3.3).
   - Keep composite strategy blocks (`colorStrategy`, `responsiveBehavior`) epistemically calibrated as `EVIDENCE_SUPPORTED_HEURISTIC` when blending normative floors with technical guidance/heuristics.
6. **Stay inside Phase 08.3.** Output **unranked** candidates only. Do **not** pick a winner, assign numeric design-quality scores, compile DTCG tokens, or emit UI code here.

## Check Before Finishing

- Every emitted `EVID-*`, `ANTI-*`, and `PATT-*` ID resolves to `research/phase-05/`.
- Repeated runs return byte-for-byte identical JSON (`VDC-01`..`VDC-0N`) and deeply frozen objects.
- Tampered `designContext`, `NO_VIABLE_CANDIDATES`, `INSUFFICIENT_CONTEXT`, prohibited animations, hybrid theme intersections, and non-truncated exclusions are verified.
- Run `pnpm build && pnpm typecheck` and `pnpm test` (**uiforge-verify**) after modifying Contract 34 (**uiforge-contracts**) or `@uiforge/design-engine`.

**Sources:** [direction generation standards](../../../docs/engineering/direction-generation-standards.md), [ADR-002](../../../docs/architecture/ADR-002-package-boundaries.md), [ADR-005](../../../docs/architecture/ADR-005-design-knowledge-format.md), [ADR-011](../../../docs/architecture/ADR-011-versioning.md).
