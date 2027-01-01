---
name: uiforge-component-composition
description: "Use when composing ranked page slots into a globally coherent page plan, auditing the 6 composition dimensions or 12 anti-template rules, tuning exact vs adaptive-beam search, or inspecting CompositionDecisionRecord CDR outputs (Contract 48)."
---

# Component Composition (Phase 10.5)

`composePage()` in `@uiforge/component-registry` (Level 2 Engine, zero cross-engine imports) solves multi-slot page composition from Phase 10.4 `ComponentRankingResult[]` and emits an immutable, provenance-chained `CompositionDecisionRecord` (`CDR-<12 HEX>`, Contract 48).

## Decision Workflow

1. **Keep `CDR-*` distinct from Phase 08 `DDR-*`:** Chain `registryHash`, `rankingHashes[]`, `specificationHash`, `ddrDecisionHash`, and `designSystemHash`; reject foreign/tampered slot IDs (`CG-PROV-SLOTID-*`), mismatched ranking hashes or 8-criterion score arithmetic (`CG-PROV-INT-*`), or semantically contradictory upstream DTOs (`BLOCKED_PROVENANCE`).
2. **Evaluate hard invariants with DAG closure (`CG-*`):** Expand required structural `compositionRelations` transitively; deduplicate the dependency ledger across slots + children; enforce `CG-PAGE-EXCLUSIONS` (`excludeIds`/`noCarousels`/`noAnimationRequired`/`noDarkOnly`, even on `lockedComponentId`), `CG-QUARANTINE-CLOSURE`, `CG-LICENSE-CLOSURE`, `CG-DEP-BUDGET`, `CG-RUNTIME-BOUNDARY`, `CG-A11Y-STRUCTURAL`, and `CG-LOCKED-SLOTS`.
3. **Evaluate all 6 independent dimensions + 12 anti-template rules:**
   - `sharedVisualLanguage`, `layoutBalance`, `typography`, `spacing`, `density`, and `dataVisualizationConsistency` (`NOT_APPLICABLE` when zero visualization slots exist; checks palette, semantic color, precision, currency, units, date/timezone, chart shape, legends, axes, accessible alternative, duplicate charts, and `vizLibrary`).
   - Avoid false positives: distinct labelled `<nav>` landmarks (header + sidebar), managed nested dialogs, and confirmed repeated KPI/product cards remain valid. Separate `WCAG_NORMATIVE`, `APG_GUIDANCE`, `INTERNAL_POLICY`, `CONTEXTUAL_HEURISTIC`, and `AESTHETIC_PREFERENCE`.
4. **Preserve global feasibility without optional inflation:** Use `EXACT_EXHAUSTIVE` below `exactThreshold` (`PROVEN_OPTIMAL`), `ADAPTIVE_BEAM` with equivalence-bucket preservation above it (so rank-6+ feasible options survive). Never claim `NO_VIABLE_COMPOSITION` when `budgetExhausted === true` (`SEARCH_BUDGET_EXHAUSTED`). Score slot averages, not sums, and compare against the greedy baseline.

## Verification

- Run `pnpm vitest run packages/component-registry/tests/ranking-composition.test.ts` and `pnpm test:boundaries`.
- Outputs are static conceptual plans (`zero executable component code`, `runtimeVerified: false`).

**Sources:** [Component Composition Standards](../../../docs/engineering/component-composition-standards.md), [ADR-002](../../../docs/architecture/ADR-002-package-boundaries.md), [ADR-006](../../../docs/architecture/ADR-006-component-registry.md).
