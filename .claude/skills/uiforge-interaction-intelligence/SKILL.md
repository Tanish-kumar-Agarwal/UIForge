---
name: uiforge-interaction-intelligence
description: "Use when building, reviewing, or auditing Phase 11.2 interaction intelligence (Contract 52) in @uiforge/design-engine: pointer, keyboard, pending/loading, failure modes, state visibility, recovery, repeated-row identity, and runtime defect detection."
---

# Interaction Intelligence (Phase 11.2)

`buildInteractionIntelligenceReport()` in `@uiforge/design-engine` transforms Phase 11.1 Contract 51 `UxArchitecture` plus runtime `InteractionActionObservation` data into an immutable **Contract 52** `InteractionIntelligenceReport` (`IXR-<12 HEX>`).

## Non-Negotiable Invariants

1. **Reuse Phase 11.1 state machine:** Call `validateOperationTransition()` and `validateOperationStateSnapshot()` from `../ux-architecture/index.js`. Do not duplicate transition rules.
2. **Real outcomes, not click presence:** Detect empty handlers, `href="#"` fake nav, console-only handlers, wrong target record mutations, fake success on HTTP 4xx/5xx, stale (`<`) and future (`>`) token overwrites, post-cancel mutations, permanent loading, duplicate submissions, fabricated progress, overlay obstruction, missing keyboard activation, lost focus, missing recovery, and color-only feedback.
3. **Honest provenance & idempotency:** Distinguish `PRODUCTION_VERIFIED`, `CONCEPTUAL_DESCRIPTOR`, and `UNINSPECTED_RUNTIME`. Keep conceptual-only specs as `CONCEPTUAL_ONLY`. Permit `NETWORK_FAILURE` auto-retry strictly when `idempotencyStatus === 'CONFIRMED_IDEMPOTENT'` and non-destructive.
4. **Row identity & reduced motion:** Preserve `row:<rowId>` templates on repeated-row actions. Emit `STATIC_REDUCED_MOTION` when `reducedMotionMode === 'ZERO_MOTION'`.
5. **Tamper-evidence disclaimer:** `reportHash` detects payload edits only — never claim cryptographic authentication.

## Verification

- Run `pnpm build`, `pnpm typecheck`, `pnpm test:boundaries`, and `pnpm test:skills`.
- Verify `packages/design-engine/tests/ux-intelligence-benchmark.test.ts` (120 interaction cases + counterfactuals).

**Sources:** [Interaction Intelligence Standards](../../../docs/engineering/interaction-intelligence-standards.md), [ADR-002](../../../docs/architecture/ADR-002-package-boundaries.md).
