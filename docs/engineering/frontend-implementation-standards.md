# Frontend Implementation Standards (Phases 13.1–13.3)

**Status:** Active (Phases 13.1–13.3 only)  
**Contracts:** Contracts 63–71 in `@uiforge/contracts`  
**Owner:** `@uiforge/core` (`packages/core/src/implementation/`)

## Package Ownership & Architecture

Conforms to ADR-002 DAG levels without creating unnecessary packages:
- Level 0 (`@uiforge/contracts`): Contracts 63–71 (`FrameworkImplementationCapabilities`, `FileChangePlan`, `ComponentImplementationBinding`, `ImplementationPlan`, `ImplementationPatchSet`, `ImplementationChangeManifest`, `ImplementationExecutionResult`, `ImplementationVerificationReport`, `ImplementationReadinessReport`).
- Level 4 (`@uiforge/core`): Orchestrates Phase 06 (`project-analyzer`), Phase 07/08/11 (`design-engine`), Phase 09 (`tokens`), and Phase 10 (`component-registry`) through `ImplementationOrchestrator` and `UIForgeCoordinator.executeImplementationWorkflow`.

## Evidence-Based Framework Capability Matrix

Never claim runtime or browser verification merely because source text can be emitted:
- `react-esbuild`: `BROWSER_VERIFIED` via already-installed `react@19.2.0`, `esbuild@0.28.2`, `typescript@5.9.3`, and `playwright@1.50.1`.
- `react-vite` / `vanilla-web`: `SOURCE_PREVIEW_ONLY` (`runtimeVerificationPending: true`).
- `nextjs`: `RUNTIME_VERIFICATION_PENDING` (brownfield planning/patching supported; greenfield SSR scaffold not implemented).
- `vue-vite` / `sveltekit` / `angular` / `unknown`: `UNSUPPORTED` for runtime generation.

## Lifecycle & Readiness Separation

Implementation reports strictly separate:
1. `infrastructureVerdict` (`ACCEPTED_WITHIN_SCOPE` / `PARTIAL` / `BLOCKED`)
2. `applicationVerdict` (`VERIFIED_WITH_LIMITATIONS` / `IMPLEMENTED_UNVERIFIED` / `VERIFICATION_FAILED` / `PREVIEW_ONLY` / `BLOCKED`)
3. `productionReleaseVerdict` (`NOT_READY` / `PENDING_MANUAL_AND_BACKEND` / `BLOCKED`)

Ten independent readiness dimensions are evaluated with non-compensable blockers. High visual scores never override broken builds, missing routes, dead primary actions, unauthorized file changes, business-logic regressions, stale evidence, or critical automated accessibility violations.

## Carried-Forward Verification Boundaries

- Phase 11 manual accessibility review remains `MANUAL_REVIEW_PENDING` (`wcagConformanceClaimed: false`).
- Phase 12 native OpenCode/Claude Code/Codex workflows remain `RUNTIME_VERIFICATION_PENDING`.
- Live production LLM provider verification remains pending authorized credentials.
