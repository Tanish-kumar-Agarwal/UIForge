# UIForge Interaction Intelligence Standards (Phase 11.2)

## 1. Purpose & Architectural Ownership

`@uiforge/design-engine` (Level 3 per [ADR-002](../architecture/ADR-002-package-boundaries.md)) owns the deterministic **Interaction Intelligence Engine** (`src/ux-intelligence/interaction-intelligence.ts`), emitting immutable **Contract 52** (`uiforge.contract.interaction-intelligence.v1`, `InteractionIntelligenceReportSchema`, `IXR-<12 HEX>`) artifacts.

- Zero new external production dependencies.
- Consumes Phase 11.1 Contract 51 `UxArchitecture` and runtime observations (`InteractionActionObservation`) strictly through Level 0 `@uiforge/contracts` DTOs.
- Reuses Phase 11.1's operation-scoped 14-state machine (`validateOperationTransition()`, `validateOperationStateSnapshot()`) rather than duplicating transition rules.

## 2. Six Mandatory Targets (`PH11.2-01`–`06`)

| Target ID | Capability | Key Verified Behavior |
| :--- | :--- | :--- |
| `PH11.2-01` | Pointer / Click | Requires enabled target, meaningful state mutation, unrelated-state preservation, duplicate-submit protection, and target-record scoping (catches dead handlers, fake `href="#"`, console-only handlers, overlay obstruction, and wrong-record mutations). |
| `PH11.2-02` | Keyboard | Native activation keys (`Enter`/`Space`), navigation keys, Escape dismissal, focus management, and non-pointer alternatives across navigation, forms, search/filter/sort/pagination, and confirmation triggers. |
| `PH11.2-03` | Loading / Pending | Proportional pending feedback (`STATIC_REDUCED_MOTION` when `ZERO_MOTION`), exact `operationId` + `requestToken === activeToken` matching, cancellation fence, live-announcement mode, and zero fabricated progress percentages. |
| `PH11.2-04` | Failure Handling | Thirteen classified failure modes (10 baseline + 3 auth/permission/session when applicable); preserves valid user input; rolls back optimistic state; permits `NETWORK_FAILURE` auto-retry strictly when `idempotencyStatus === 'CONFIRMED_IDEMPOTENT'` and non-destructive. |
| `PH11.2-05` | State Visibility | Non-color-only visual + semantic cues (`aria-current`, `aria-invalid`, `aria-describedby`, `aria-busy`, `role="status|alert"`) distinguishing accepted vs pending vs completed states. |
| `PH11.2-06` | Recovery | Verifies error termination (no permanent loading), actionable recovery options (`SAFE_RETRY`, `RECOVER_DRAFT_INPUT`, `CORRECT_AND_RESUBMIT`, `REAUTHENTICATE`, `CANCEL`), and post-failure state integrity. |

## 3. Defect Detection & Provenance Rules

- Evaluates **21 interaction categories** and tags every item with honest component provenance (`PRODUCTION_VERIFIED`, `CONCEPTUAL_DESCRIPTOR`, or `UNINSPECTED_RUNTIME`).
- Conceptual-only specifications stay `CONCEPTUAL_ONLY` and never masquerade as runtime-verified behavior.
- Preserves repeated-row identity templates (`row:<rowId>`) so table/list actions never collapse distinct rows into a single ambiguous identifier.
- Runtime defect checks cover `EMPTY_HANDLER`, `FAKE_HASH_NAV`, `CONSOLE_ONLY_HANDLER`, `WRONG_TARGET_RECORD`, `FAKE_SUCCESS_ON_FAILURE`, `STALE_RESPONSE_OVERWRITE`, `FUTURE_TOKEN_ACCEPTED`, `POST_CANCEL_MUTATION`, `PERMANENT_LOADING`, `DUPLICATE_SUBMISSION`, `FABRICATED_PROGRESS`, `OVERLAY_OBSTRUCTED`, `MISSING_KEYBOARD_ACTIVATION`, `FOCUS_TRAP_UNEXPECTED`, `MISSING_STATE_VISIBILITY`, `NO_OP_RECOVERY`, `UNRELATED_STATE_MUTATED`, `DISABLED_CONTROL_ACTIVATED`, `UNMAPPED_OBSERVATION_ID`, and `CONTRADICTORY_OBSERVATION`.

## 4. Security & Tamper-Evidence Boundaries

- Untrusted execution never bypasses Phase 10 OS container sandbox requirements.
- `reportHash` (`IXR-<12 HEX>`) provides **tamper-evidence only**, not cryptographic authentication or release approval.
- Client-side hiding or validation never substitutes for server-side authorization or idempotency enforcement.
