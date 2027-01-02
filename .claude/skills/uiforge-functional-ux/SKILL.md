---
name: uiforge-functional-ux
description: "Use when building, reviewing, or auditing Phase 11.5 functional UX scoring (Contract 55) or UIForgeCoordinator.executeFullUxPipelineWorkflow(): 9-dimension rubric, conceptual vs runtime separation, duplicate evidence deduplication, non-compensable blockers, and independent release status."
---

# Functional UX Scoring (Phase 11.5)

`buildFunctionalUxScoreReport()` in `@uiforge/design-engine` emits an immutable **Contract 55** `FunctionalUxScoreReport` (`FUXR-<12 HEX>`). `UIForgeCoordinator.executeFullUxPipelineWorkflow()` orchestrates Phase 06 → 07 → 08 → 11.1 → 11.2–11.5 through Level 0 DTOs.

## Non-Negotiable Invariants

1. **Internal rubric honesty:** Label the 9-dimension weights (`20/15/10/10/15/10/10/5/5 = 100%`) as an internal UIForge policy (`uiforge-default-functional-ux-v1`), never an industry-certified standard or global percentile ranking.
2. **Conceptual vs runtime separation:** Always separate `architecturalCompletenessScore` from `runtimeFunctionalQualityScore`. Never assign an unqualified `runtimeFunctionalQualityScore` to conceptual-only UIs.
3. **Anti-inflation & authoritative recomputation:** Deduplicate identical observations by `interactionId::scenarioId::modality` (`duplicateEvidenceDropped`), preserve conflicting failures conservatively (`IX:CONTRADICTORY_OBSERVATION`), exclude stale/policy-mismatched/untrusted runs (`UXV:REJECTED_RUNS`), reject foreign `journeyId` spoofing, and recompute `axe` and `manualReviewSummary` directly from underlying arrays. Incomplete `axe` scans never receive passing credit.
4. **Non-compensable blockers:** High scores never override active blockers, failed manual reviews, or violated Phase 11.1 hard constraints (including `UXH:UXH-UPSTREAM-INTEGRITY`). Deduplicate blockers by `rootCauseKey` while preserving `affectedInstanceCount`.
5. **Independent release status & lab latency:** Compute `releaseStatus` (`BLOCKED` / `INCOMPLETE` / `MANUAL_REVIEW_PENDING` / `READY_WITH_LIMITATIONS` / `READY`) from the 5-dimension combined completion gate. Disclaim `latencySummary` as synthetic lab-only measurements, never field CWV/INP.

## Verification

- Run `pnpm build`, `pnpm typecheck`, `pnpm test:boundaries`, and `pnpm test:skills`.
- Verify `packages/design-engine/tests/ux-intelligence-benchmark.test.ts` (40 scoring cases) and `packages/core/tests/coordinator.test.ts`.

**Sources:** [Functional UX Scoring Standards](../../../docs/engineering/functional-ux-scoring-standards.md), [ADR-002](../../../docs/architecture/ADR-002-package-boundaries.md).
