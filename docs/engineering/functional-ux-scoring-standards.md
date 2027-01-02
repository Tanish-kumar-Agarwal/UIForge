# UIForge Functional UX Scoring Standards (Phase 11.5)

## 1. Purpose & Architectural Ownership

`@uiforge/design-engine` (Level 3 per [ADR-002](../architecture/ADR-002-package-boundaries.md)) owns `buildFunctionalUxScoreReport()` (`src/ux-intelligence/functional-ux-scorer.ts`), emitting immutable **Contract 55** (`uiforge.contract.functional-ux-score.v1`, `FunctionalUxScoreReportSchema`, `FUXR-<12 HEX>`).

`@uiforge/core` (`UIForgeCoordinator.executeFullUxPipelineWorkflow()`) orchestrates Phase 06 → 07 → 08 → 11.1 → 11.2–11.5 using Level 0 DTOs.

## 2. Nine-Dimension Behavior-Based Rubric (Internal Policy)

Weights sum strictly to `1.00` (`100%`):

| Dimension | Weight | Basis |
| :--- | :--- | :--- |
| `CRITICAL_JOURNEY_COMPLETION` | `0.20` | Passed critical journeys / total architecture journeys |
| `MEANINGFUL_ACTION_CORRECTNESS` | `0.15` | Deduplicated actions executing handler, changing expected state/record, zero fake-success/hash/console-only |
| `INTERACTION_STATE_CORRECTNESS` | `0.10` | Terminated pending, no duplicate submit, no fabricated progress, exact token & cancel fences + Phase 11.1 state invariants |
| `KEYBOARD_AND_MODALITY` | `0.10` | Keyboard operability, retained/restored focus, visible unobscured focus |
| `ACCESSIBILITY_BEHAVIOR` | `0.15` | Executed clean `axe-core` scans + exact passing contrast pairs (NOT WCAG conformance) |
| `FEEDBACK_CLARITY_VISIBILITY` | `0.10` | User-visible, non-color-only state cues |
| `FAILURE_RECOVERY_RESILIENCE` | `0.10` | Clean recovery and terminated pending state on failure |
| `RESPONSIVE_INTERACTION_QUALITY` | `0.05` | Zero `320px` overflow, zero `200%` resize clip, zero text-spacing clip, zero `<24px` target violations |
| `RESPONSIVENESS_AND_RELIABILITY` | `0.05` | Zero console/page errors & `PASSED` status (synthetic lab only, NOT field CWV/INP) |

This rubric is explicitly an **internal UIForge scoring profile** (`uiforge-default-functional-ux-v1`), not an industry-certified UX standard or global percentile ranking.

## 3. Anti-Inflation, Separation & Non-Compensable Blockers

- **Conceptual vs Runtime Separation:** `architecturalCompletenessScore` (Phase 11.1 rubric × 10) is always reported separately from `runtimeFunctionalQualityScore`. A conceptual-only UI (`declareConceptualOnly: true` or zero runtime observations/runs) **never** receives an unqualified `runtimeFunctionalQualityScore` and reports `coverageConfidence: 'CONCEPTUAL_ONLY'`.
- **Duplicate & Conflict Handling:** Identical observations are deduplicated by `interactionId::scenarioId::modality` (`duplicateEvidenceDropped`). Conflicting observations for the same key NEVER drop the failing outcome — the failure is preserved conservatively and emits `IX:CONTRADICTORY_OBSERVATION`.
- **Authoritative Recomputation:** Scorer filters out stale, policy-mismatched, or untrusted sandbox-bypassed runs, rejects foreign `journeyId` spoofing, and recomputes `axe` and `manualReviewSummary` counts directly from underlying arrays rather than trusting stored summary fields. Incomplete `axe` scans are never credited as passing.
- **Preserved Denominators:** Unverified or skipped items remain in denominators; `confirmedSubsetScore` is reported transparently alongside `runtimeFunctionalQualityScore` (omitted if any dimension lacks a score).
- **Non-Compensable Blockers:** High numeric scores never compensate for active `CRITICAL`/`HIGH` interaction findings, `CRITICAL`/`SERIOUS` accessibility findings, `FAIL`/`BLOCKED` verification findings, or failed Phase 11.1 hard constraints (including `UXH:UXH-UPSTREAM-INTEGRITY`). Blockers deduplicate by `rootCauseKey` while preserving `affectedInstanceCount` and `affectedJourneyIds`.

## 4. Independent Release Status & Combined Completion Gate

`releaseStatus` is computed independently from the numeric score:

- `BLOCKED`: Any active non-compensable blocker, failed manual review, or `FAIL`/`BLOCKED` verification report.
- `INCOMPLETE`: Missing runtime evidence, incomplete critical journeys, or `UNVERIFIED`/`INCOMPLETE` automated accessibility.
- `MANUAL_REVIEW_PENDING`: Automated gates pass, but required Layer E human review remains `PENDING`/`NEEDS_RETEST`.
- `READY_WITH_LIMITATIONS`: Manual review passed and automated gates passed, with non-blocking unverified interactions remaining.
- `READY`: All five combined completion gate dimensions passed (`implementationComplete`, `functionalInteractionCorrect`, `automatedA11yVerified`, `manualA11yVerified`, `criticalJourneyEvidenceComplete`).

## 5. Latency & Integrity Disclaimers

- `latencySummary` reflects synthetic laboratory Playwright timings only — never production Core Web Vitals, real INP field telemetry, or empirical user experience.
- `reportHash` (`FUXR-<12 HEX>`) provides **tamper-evidence only**, not cryptographic authentication or release approval.
