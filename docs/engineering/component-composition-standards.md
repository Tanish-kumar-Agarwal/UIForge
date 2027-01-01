# Component Composition Engine Standards (Phase 10.5)

Canonical contract: **Contract 48** (`uiforge.contract.component-composition.v1`, `PageCompositionRequestSchema`, `CompositionDecisionRecordSchema`, IDs `CMPG-<12 HEX>` and `CDR-<12 HEX>`).  
Owner package: `@uiforge/component-registry` ([ADR-002](../architecture/ADR-002-package-boundaries.md) Level 2 Engine; pure contract DTOs, zero cross-engine imports, zero external dependencies).

## 1. Six Independent Composition Dimensions & Two-Axis Reporting

Evaluated independently with explicit `applicability`, `score`, `confidence`, `verificationStatus`, `evidence[]`, `positiveFactors[]`, `negativeFactors[]`, typed `diagnostics[]`, and `standardClass` (`WCAG_NORMATIVE` | `APG_GUIDANCE` | `INTERNAL_POLICY` | `CONTEXTUAL_HEURISTIC` | `AESTHETIC_PREFERENCE`):

1. **`sharedVisualLanguage`:** Direction agreement, style-tag clash detection, opposing `LIGHT_PREFERRED` / `DARK_PREFERRED` theme check.
2. **`layoutBalance`:** Grid column-span fit, shell region coexistence (header + sidebar allowed), narrow `aside` 2D-scroll warning.
3. **`typography`:** Separates single-`h1` architectural convention (`INTERNAL_POLICY`) from heading-skip progression (`APG_GUIDANCE`), plus reading measure (`ch`) and typography token binding.
4. **`spacing`:** Token-driven spacing rhythm (`noHardcodedValues`), spacing-scale step count.
5. **`density`:** Adjacent `AIRY <-> DENSE` jump detection and target density compatibility; **never** penalizes confirmed repeated KPI/product cards solely for count.
6. **`dataVisualizationConsistency`:** Dedicated logic covering categorical palette, semantic color roles, currency code, numeric precision, units, date format, timezone, chart-to-dataShape suitability, legends, axis labels, accessible alternatives, duplicate `(metricKey, dataShape)` detection, and shared `vizLibrary` consistency. Marked **`NOT_APPLICABLE`** when a page has zero visualization slots.

Supplementary reporting axes summarize **visual coherence** (`visualCoherenceSummary`) and **technical fit** (`technicalFitSummary`, including deduplicated dependency ledger, accessibility findings, responsive findings, requirement traceability, and `runtimeVerified: false`).

## 2. Hard Invariants, Nuanced A11y & Anti-Template Rules

- **Hard invariants (`CG-*`) before scoring:** Required slots filled, slot/ranking identity and arithmetic integrity (`CG-PROV-SLOTID-*`, `CG-PROV-INT-*` verifying `RNK-<hash12>` prefix and 8-criterion score sum -> `BLOCKED_PROVENANCE`), page-level exclusions (`CG-PAGE-EXCLUSIONS` via optional `excludeIds`/`noCarousels`/`noAnimationRequired`/`noDarkOnly`, enforced even against `lockedComponentId`), transitive DAG child Phase 02.5 quarantine closure (`CG-QUARANTINE-CLOSURE`), transitive restricted-license closure (`CG-LICENSE-CLOSURE`), deduplicated dependency budget & version conflicts (`CG-DEP-BUDGET`), runtime/framework boundaries (`CG-RUNTIME-BOUNDARY`), duplicate `<main>` dashboard shells and unmanaged concurrent modal focus traps (`CG-A11Y-STRUCTURAL`), and locked brownfield slot preservation (`CG-LOCKED-SLOTS`).
- **False-positive prevention:** Multiple `<nav>` landmarks with distinct `landmarkLabel` values are valid (`A11Y-NAV-LABELLED-MULTI`); managed nested dialogs are allowed with runtime verification reminders; confirmed repeated card groups are not flagged as card soup.
- **12 anti-template rules:** `unnecessary-hero`, `repeated-generic-dashboard-shell`, `excessive-card-fragmentation`, `unjustified-bento-grid`, `competing-primary-actions`, `repetitive-section-sequencing`, `unnecessary-overlays`, `redundant-visualizations`, `decorative-statistics-without-data`, `irrelevant-marketing-components`, `overcomplicated-simple-page`, `arbitrary-variation-without-justification`.
- **Cross-page consistency:** Checks primary nav, theme polarity, visual direction overlap, currency, and date format against `priorPages[]` without forcing identical layouts.

## 3. Global Optimization & Search Honesty

- **`EXACT_EXHAUSTIVE`:** Used when Cartesian space `<= exactThreshold` (`512` default) and `<= maxSearchStates`; reports `exactnessClaim: 'PROVEN_OPTIMAL'` and `optimalityGap: 0`.
- **`ADAPTIVE_BEAM`:** Used above threshold. Preserves top-ranked candidates **plus** equivalence-bucket representatives keyed by `(primaryCategory, serverClientSuitability, license.status, requiredDeps, optionalDeps)` so a globally necessary rank-6+ candidate is never prematurely discarded. Expands beam width across up to 4 passes if no feasible solution is found initially.
- **Budget exhaustion honesty:** When `statesExplored >= maxSearchStates` before completing feasibility proof, returns `SEARCH_BUDGET_EXHAUSTED` with `exactnessClaim: 'INCOMPLETE_DUE_TO_BUDGET'`—**never** false `NO_VIABLE_COMPOSITION`.
- **Anti-inflation objective:** `0.40 * slotSuitabilityAverage + 0.30 * visualCoherence + 0.30 * technicalFit - 0.12 * antiTemplatePenalty - 0.10 * dependencyBloatPenalty - 0.08 * optionalAccumulationPenalty`. Adding unlinked optional slots lowers score rather than inflating it.
- **Greedy comparison:** Reports `{ feasible, totalScore, scoreDelta, differedSlots }` alongside global winner.

## 4. `CompositionDecisionRecord` (`CDR-<12 HEX>`) & Limitations

Distinct from Phase 08 `DDR-<12 HEX>`. Chains `registryHash`, `rankingHashes[]`, `specificationRevision`, `specificationHash`, `ddrDecisionHash`, and `designSystemHash`. Always records rejected alternatives, `dependencyLedger[]`, `runtimeVerificationChecklist[]`, and explicit static-plan limitations (`zero executable component code`).
