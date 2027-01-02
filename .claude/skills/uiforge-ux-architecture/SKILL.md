---
name: uiforge-ux-architecture
description: "Use when designing, generating, evaluating, or auditing Phase 11.1 UX architecture artifacts (Contract 51) in @uiforge/design-engine: information architecture, navigation, page hierarchy, user journeys, domain-neutral forms/validation, scoped feedback applicability, search/filter/sort/pagination, operation-scoped 14-state transitions, dark-pattern checks, or Core UX workflow orchestration."
---

# UX Architecture Engine (Phase 11.1)

`UxArchitectureEngine` / `generateUxArchitecture()` in `@uiforge/design-engine` converts Phase 06–10 Contract DTOs into an immutable, deterministic **Contract 51** `UxArchitecture` (`UXA-<12 HEX>`) covering `PH11.1-01`–`PH11.1-14`.

## Non-Negotiable Invariants

1. **Package boundaries (ADR-002):** Keep UX logic inside `@uiforge/design-engine` (Level 3). Pass Phase 06, 09, and 10 artifacts exclusively as Level 0 `@uiforge/contracts` DTOs. Orchestrate through `UIForgeCoordinator.executeUxArchitectureWorkflow()`.
2. **Intent-driven forms (never keyword collisions):** Classify merchant `CHECKOUT` separately from `TRANSFER_PAYMENT` (no shipping address), `APPROVAL_WORKFLOW`, `HEALTHCARE_INTAKE`, `OPERATIONAL_DATA_ENTRY`, `ACCOUNT_MANAGEMENT`, `MULTI_STEP_APPLICATION`, and `TRANSACTIONAL_GENERIC`. Guard hidden-required, required-disabled, and circular `conditionalDependsOn` fields.
3. **Graph integrity:**
   - IA normalizes routes (case/duplicate/trailing slash), distinguishes `parentId` hierarchy cycles from allowed bidirectional `crossLinks`, and supports bounded enterprise graphs (`maxPages: 250`, `maxDestinations: 300`).
   - Journeys enforce BFS completion reachability, **confirmation dominance** (`JRN-DESTRUCTIVE-BYPASS`), full-cycle exit on every reachable branch (`JRN-UNBOUNDED-LOOP`), connected recovery (`JRN-ISOLATED-RECOVERY`), and non-error completions (`JRN-ERROR-AS-COMPLETION`).
4. **Honesty & applicability:**
   - Never fabricate backend `EXACT_MATCH`, `URL_QUERY`, `GLOBAL_SERVER`/`FULL_CLIENT_DATASET` sort scope, cursor totals, or `isIdempotentSubmit`. Unknown idempotency blocks `NETWORK` auto-retry.
   - Tag feedback policies with explicit `applicability` (`APPLICABLE` / `POTENTIALLY_APPLICABLE` / `NOT_APPLICABLE` / `UNVERIFIED`) and `appliesTo`; score applicability hygiene, not raw policy count.
   - Emit `INSUFFICIENT_EVIDENCE` on unexamined dark patterns — never rubber-stamp `PASS` from missing keywords.
5. **Operation-scoped async state:** Use `validateOperationTransition()` (exact `operationId` + `requestToken === activeToken` + cancel/duplicate fences) and `validateOperationStateSnapshot()` (allow concurrent independent ops and `isBackgroundRefresh`).
6. **Phase 10 trust gate:** Mirror canonical `reportHash` integrity verification and require 6 executed gates, `axe-core`, `REACT_DOM` provenance, `PRODUCTION_APPROVAL` (never `SIMULATED_FIXTURE_APPROVAL`), Linux pinned sandbox for untrusted reports, and attribution ledger entries before adding to `verifiedComponentIds`.

## Verification

- Run `pnpm vitest run --maxWorkers=1 packages/contracts/tests/contracts.test.ts packages/design-engine/tests/ux-architecture.test.ts packages/design-engine/tests/ux-architecture-forensic.test.ts packages/core/tests/coordinator.test.ts`.
- Verify `pnpm test:boundaries`, `pnpm test:skills`, `pnpm typecheck`, `pnpm build`, and `pnpm lint`.

**Sources:** [UX Architecture Standards](../../../docs/engineering/ux-architecture-standards.md), [ADR-002](../../../docs/architecture/ADR-002-package-boundaries.md), [ADR-007](../../../docs/architecture/ADR-007-evaluation-architecture.md).
