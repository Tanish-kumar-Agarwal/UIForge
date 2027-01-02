# Implementation Planning Standards (Phase 13.1)

**Status:** Active (Phases 13.1–13.3 scope only; Phases 13.4–13.6 and Phase 14 not started)  
**Contract:** `uiforge.contract.implementation-plan.v1` (Contract 66)  
**Owner:** `@uiforge/core` (`packages/core/src/implementation/planner.ts`)

## Mandatory 12-Part Structure

Every `ImplementationPlan` contains all twelve traceable sections:

1. `existingArchitecture` (`PH13.1-01`): Verified greenfield empty baseline or Phase 06 brownfield facts classified as `CONFIRMED`, `INFERRED`, `UNKNOWN`, or `CONFLICTING`.
2. `targetArchitecture` (`PH13.1-02`): Smallest sufficient stack honoring framework capabilities, posture, density, theme, text direction, and motion mode; proposes migrations instead of silently rewriting.
3. `requiredRoutes` (`PH13.1-03`): Static, parameterized, nested, layout, and not-found routes with duplicate, invalid, and unreachable route blocking.
4. `componentsToCreate` (`PH13.1-04`): Missing semantic components with API, variants, states, token dependencies, and rationale.
5. `componentsToReuse` (`PH13.1-05`): Existing project components and Phase 10 descriptors checked for API compatibility, license, attribution, and trust status.
6. `componentsToModify` (`PH13.1-06`): Impacted callers, regression risk, and unauthorized public API break blocking.
7. `dependencies` (`PH13.1-07`): Explicit classification (`EXISTING_REUSED`, `EXISTING_INCOMPATIBLE`, `NEW_REQUIRED`, `OPTIONAL_ENHANCEMENT`, `REJECTED`, `REQUIRES_AUTHORIZATION`); invalid semver ranges and blocked licenses fail closed.
8. `designSystemMapping` (`PH13.1-08`): Semantic roles bound to existing CSS tokens or authoritative Phase 09 export graph (fallback roles explicitly labeled `PLAN_FALLBACK`).
9. `interactionRequirements` (`PH13.1-09`): Triggers, keyboard paths, pending/success/failure/recovery/cancellation states, and data-origin disclosure.
10. `responsiveRequirements` (`PH13.1-10`): Narrow mobile (`320-639px`), tablet, and desktop adaptations with logical CSS properties and `>=24×24px` AA floor (`44×44px` recommended).
11. `testingRequirements` (`PH13.1-11`): Traceable plan across build, typecheck, route, interaction, failure/recovery, a11y, responsive, token consistency, visual review, and brownfield protected behavior.
12. `fileChangePlan` (`PH13.1-12`): Workspace-relative POSIX operations (`CREATE`, `MODIFY`, `RENAME`, `DELETE`, `NO_CHANGE`) with preconditions, duplicate rejection, and protected-file flagging.

## Determinism & Tamper-Evidence

- Identical confirmed inputs produce identical canonical JSON and `planHash`.
- `planHash` is a SHA-256 tamper-evidence checksum only — it does **not** authenticate a human approver or authorize disk writes.
- Stale `DesignDecisionRecord` hashes, unresolved decision outcomes, and stale Phase 09 exports block execution (`PLAN_BLOCKED`).
