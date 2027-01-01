---
name: uiforge-component-ranking
description: "Use when ranking discovered UIForge components per page slot across the 8 mandatory Phase 10.4 criteria, tuning context weight profiles, enforcing provenance/semantic consistency gates, or auditing tie/sensitivity outcomes (Contract 47)."
---

# Component Ranking (Phase 10.4)

`rankSlotCandidates()` and `rankPageSlots()` in `@uiforge/component-registry` (Level 2 Engine, zero cross-engine imports) score discovered candidates across **exactly 8 mandatory criteria** (Contract 47, `RNK-<12 HEX>`).

## Decision Workflow

1. **Validate provenance & semantic consistency first (`BLOCKED_PROVENANCE`):** Verify `registryHash` parity, `isStale !== true`, Phase 08 DDR outcome (`NO_SELECTION_*` and unverified conditional mandatory rules block), expected hashes, and semantic agreement (`declaredMotionProhibited`, `declaredThemeMode`, `declaredFramework`, `declaredDirectionIds`). Never treat a valid hash alone as approval.
2. **Enforce non-compensable hard gates before scoring:** Block quarantined Phase 02.5 Tier 5 sources (`RG-QUARANTINE`), restricted licenses such as `OS-DASH-05` unless `allowRestrictedLicenses: true` (`RG-LICENSE`), explicit/polarity exclusions including `no-destructive-confirm`, `no-confirmation-dialog`, and `no-auto-scroll` (`RG-EXCLUSION`), page/shell-level mismatches on focused slots (`RG-GRANULARITY`), metadata-driven region/orientation/structural incompatibilities (`RG-PLACEMENT` from `shared/placement.ts` — 5 states: `DIRECTLY_COMPATIBLE`, `SUPPORTED_ADAPTATION`, `CONDITIONAL_ADAPTATION`, `UNKNOWN_COMPATIBILITY`, `INCOMPATIBLE`), ineligible/unverified managed implementations when `implementationEligibilityById` or `requireVerifiedImplementation` is set (`RG-VERIFICATION`), framework/RSC mismatches, missing required capabilities, disallowed/unapproved deps, strict runtime a11y requests (`RG-ACCESSIBILITY`), responsive requirements, and unknown maintenance when `allowUnknownMaintenance: false`. Keep secondary-category matches strictly below primary-category precedence.
3. **Evaluate all 8 mandatory criteria (`25/15/15/15/10/8/7/5` default):**
   - `functionalSuitability`, `designCompatibility`, `technicalCompatibility`, `accessibility`, `responsiveness`, `customization`, `dependencyCost`, `maintenanceStatus`.
   - `weightOverrides` accept unnormalized finite non-negative numbers (`RawRankingWeightsSchema`, including ratios `> 1`) normalized explicitly into `effectiveWeights` summing to `1.0000`. Never silently clamp invalid, empty, unknown, negative, non-finite, or all-zero `weightOverrides`—reject via `UIForgeError`.
   - Never grant `10/10` `maintenanceStatus` to conceptual UIForge descriptors or `10/10` `accessibility` when `runtimeVerified === false`.
4. **Separate search relevance from project suitability:** Preserve `discoveryRelevanceScore`, `discoveryRank`, and `rankDeltaFromDiscovery`; keep `TIE_REQUIRES_APPROVAL` and `sensitivityAnalysis.flipTriggers` visible.

## Verification

- Run `pnpm vitest run packages/component-registry/tests/ranking-composition.test.ts` and `pnpm test:boundaries`.
- Static heuristic scores never prove runtime visual quality, DOM accessibility, or live upstream package health.

**Sources:** [Component Ranking Standards](../../../docs/engineering/component-ranking-standards.md), [ADR-002](../../../docs/architecture/ADR-002-package-boundaries.md), [ADR-006](../../../docs/architecture/ADR-006-component-registry.md).
