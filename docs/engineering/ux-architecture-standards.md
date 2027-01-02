# UIForge UX Architecture Standards (Phase 11.1)

## 1. Purpose & Architectural Ownership

`@uiforge/design-engine` (Level 3 per [ADR-002](../architecture/ADR-002-package-boundaries.md)) owns the deterministic, context-aware **Intelligent UX Architecture Engine** (`src/ux-architecture/`), emitting immutable **Contract 51** (`uiforge.contract.ux-architecture.v1`, `UxArchitectureSchema`) artifacts with canonical SHA-256 tamper-evidence hashes.

- Zero new external production dependencies.
- Zero illegal same-level imports (`design-engine` consumes Phase 06, 09, and 10 artifacts exclusively through Level 0 `@uiforge/contracts` DTOs).
- `@uiforge/core` (`UIForgeCoordinator.executeUxArchitectureWorkflow()`) orchestrates read-only Phase 06 `ProjectAnalyzer`, Phase 07 `RequirementIntelligenceEngine`, Phase 08 `selectDirectionAndRecordDecision()`, and Phase 11.1 `UxArchitectureEngine`.

## 2. Fourteen Mandatory UX Architecture Targets

| Target ID | Capability | Verified Architectural Guarantee |
| :--- | :--- | :--- |
| `PH11.1-01` | Information architecture | Causal model selection; normalizes routes (trim, lowercase, duplicate slash, trailing slash); distinguishes structural `parentId` hierarchy cycles from allowed bidirectional `crossLinks`; checks missing utility parents, orphans, and complexity-relative depth (`EVID-HCI-002`); supports enterprise bounds (`maxPages: 250`, `maxDestinations: 300`). |
| `PH11.1-02` | Navigation | Minimal pattern selection; separates `LINK` vs `BUTTON` vs `TAB`; preserves deep links, back behavior, brownfield routes, mobile drawers, unsaved-change guards; disclaims that client hiding never enforces backend authorization (`EVID-A11Y-005`, `EVID-A11Y-03`, `EVID-SYS-003`). |
| `PH11.1-03` | Page hierarchy | Task-driven reading order separating semantic `h1`–`h6` from visual display scale; permits zero-CTA reading/archive/reference pages without synthetic primary buttons (`EVID-HCI-001`, `EVID-TYP-001`, `EVID-DOM-001`, `EVID-HCI-003`). |
| `PH11.1-04` | User journeys | Bounded graph validator enforcing unreachable completion (BFS), **confirmation dominance** (`JRN-DESTRUCTIVE-BYPASS`), full-cycle exit on every reachable node (`JRN-UNBOUNDED-LOOP`), connected recovery (`JRN-ISOLATED-RECOVERY`), non-error completions (`JRN-ERROR-AS-COMPLETION`), dead ends, and intentional iterative cycles (`EVID-DOM-002`). |
| `PH11.1-05` | Forms | Intent-driven workflow classification distinguishing `CHECKOUT` (merchant/shipping/cart) from `TRANSFER_PAYMENT`, `APPROVAL_WORKFLOW`, `HEALTHCARE_INTAKE`, `OPERATIONAL_DATA_ENTRY`, `ACCOUNT_MANAGEMENT`, `MULTI_STEP_APPLICATION`, `AUTHENTICATION`, `ADMIN_FORM`, `SETTINGS`, and `TRANSACTIONAL_GENERIC` without inventing banking or limit schemas; 11-state field model, visible labels, hidden-required, required-disabled, and circular `conditionalDependsOn` guards (`EVID-SYS-004`, `EVID-HCI-002`). |
| `PH11.1-06` | Validation | Blur/correction/submit/async/server policies, stale async token guard, accessible `aria-describedby`+`aria-invalid` + error summary, redacted backend errors; client validation never replaces server validation (`EVID-SYS-004`). |
| `PH11.1-07` | Empty states | 10 distinct empty reasons with explicit `applicability` (`APPLICABLE` / `POTENTIALLY_APPLICABLE` / `NOT_APPLICABLE` / `UNVERIFIED`) and `appliesTo`; never conflated with errors; zero fabricated sample records (`EVID-SYS-005`). |
| `PH11.1-08` | Error states | 14 scoped error policies with explicit `applicability`; preserves input; redacts internal details; **`NETWORK` auto-retry permitted strictly when `isIdempotentSubmit === true` (blocked when `UNKNOWN` or `false`)**. |
| `PH11.1-09` | Loading states | 12 loading scenarios with explicit `applicability`; `ZERO_MOTION`/`REDUCED` static fallbacks; zero fabricated progress percentages (`EVID-SYS-006`). |
| `PH11.1-10` | Confirmation states | Risk-proportional tiers with explicit `applicability`; contextual `requiresTypeToConfirm` (not blindly forced on routine high-frequency ops); distinguishes accepted from completed (`EVID-DOM-002`, `EVID-DOM-003`). |
| `PH11.1-11` | Search | Zero fabricated `EXACT_MATCH` on unverified/omitted backends; `backendStatus` honest (`UNVERIFIED` until confirmed); stale-query guard; privacy-safe retention (`EVID-SYS-005`). |
| `PH11.1-12` | Filtering | Explicit `AND`/`OR` semantics, cost-driven live vs apply mode, `URL_QUERY` only when `serverSide === true` (otherwise `SESSION_ONLY`), explicit `backendStatus`, pagination reset. |
| `PH11.1-13` | Sorting | Numeric-not-lexicographic, locale-aware `Intl.Collator`, deterministic tie-breaker; defaults to `UNVERIFIED` when scope omitted; explicit `PAGE_LOCAL_ONLY` disclosure (`EVID-DOM-001`). |
| `PH11.1-14` | Pagination | Distinguishes pagination from virtualization, never fabricates cursor totals (`totalCountKnown: false` unless explicitly verified), explicit `backendStatus` (`EVID-A11Y-003`). |

## 3. Shared State Model, Dark-Pattern Epistemics & Phase 10 Trust Gate

- **Operation-scoped 14-state machine (`state-model.ts`):** `validateOperationTransition()` verifies `operationId === expectedOperationId`, exact `requestToken === activeToken` (rejecting both stale `<` and unexpected future `>` tokens), cancellation fence, duplicate response suppression, and non-idempotent `ERROR -> PENDING` refusal. `validateOperationStateSnapshot()` scopes forbidden pairs per `operationId` so unrelated concurrent operations and `isBackgroundRefresh` coexist cleanly.
- **Dark-pattern honesty (`checks.ts`):** `DP-01`–`DP-13` emit `FLAGGED` (non-compensable `BLOCKED`), `NOT_APPLICABLE`, `PASS` strictly where generated structural safeguards directly enforce the rule, or `INSUFFICIENT_EVIDENCE` (absence of flagged keywords never proves absence in live UI/copy).
- **Phase 10 Contract 50 trust gate (`normalizer.ts`):** Mirrors `report-integrity.ts` canonical SHA-256 `reportHash` verification (ADR-002 safe using `uxSha256`) and rejects forged, tampered (`BLOCKED`), incomplete-gate, non-`REACT_DOM`, missing-attribution, `SIMULATED_FIXTURE_APPROVAL`, or sandbox-less `UNTRUSTED_ISOLATED_REQUIRED` reports from `verifiedComponentIds`, surfacing them transparently in `unverifiedComponentReports`.
- **Explainable 12-dimension evaluator (`evaluator.ts`):** Scores `FEEDBACK_COMPLETENESS` from scoped `APPLICABLE` policy hygiene (never raw array length) and reflects `backendStatus: 'UNVERIFIED'` and `unverifiedComponentReports`. Heuristic scores never measure human usability or global rankings.

## 4. Security, Brownfield & Tamper-Evidence Boundaries

- Prototype-pollution keys and oversized graphs (`maxPages: 250`, `maxDestinations: 300`, `maxJourneyNodes: 100`, `maxJourneyEdges: 250`) fail closed.
- Stale `DesignContext`, stale/tampered `DesignDecisionRecord`, stale `CompositionDecisionRecord`, tampered `ComponentVerificationReport`, or failed `ProjectAnalysisResult` trigger `UXH-UPSTREAM-INTEGRITY` (`BLOCKED`).
- `architectureHash` (`UXA-<12 HEX>`) provides **tamper-evidence only** — not cryptographic authentication or digital signature.
- Static UX architecture never proves WCAG 2.2 AA conformance; Phase 10 browser verification + Layer D manual AT review remain mandatory.

## 5. Known Limitations & Benchmark Note

- Original 105-case benchmark (`75 dev + 30 original held-out`) was inspected during Phase 11.1 remediation; treat those 30 cases as regression coverage alongside the 32 new independent forensic evaluation cases (`ux-architecture-forensic.test.ts`).
- Live backend capabilities (search indexing, server sort scope, cursor totals, idempotency, draft persistence) are reported `UNVERIFIED`/`UNKNOWN` unless explicitly confirmed.
- Phase 11.2+ subsections are out of scope and unimplemented.
