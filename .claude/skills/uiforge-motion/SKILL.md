---
name: uiforge-motion
description: "Use when designing or validating motion durations, cubic-bezier or CSS linear() spring approximations, per-interaction transitions, prefers-reduced-motion policies, explicit zero-motion enforcement, SC 2.2.2/2.3.1/2.3.2/2.3.3 safety, or DTCG 2025.10 motion exports (Phase 09.5+)."
---

# Intelligent Motion System

`buildMotionSystem()` in `@uiforge/tokens` (Level 2) produces deterministic, deeply frozen Contract 42 (`uiforge.contract.motion-system.v1`) systems gated by Phase 09.1 `evaluateDecisionEligibility()`, verifiable via `verifyMotionSystemIntegrity()`, and exported via `exportMotionToDtcgDocument()`.

## Decision Workflow

1. **Gate on DDR & upstream artifacts first:** Verify DDR eligibility plus any supplied `TypographySystem`, `ColorSystem`, and `LayoutSystem` via `shared/upstream-verify.ts` (schema, SHA-256, `IMPLEMENTATION_READY`, matching DDR & spec revision/hash).
2. **Enforce explicit motion prohibitions without escape hatch:** Use clause- and double-negation-aware `detectZeroMotionIntent()` (so `"do not disable animations"` / `"not zero motion"` / `"without animation limits"` remain allowed). When prohibited, force `zeroMotionEnforced: true`, `userPreferenceMode: 'prohibited'`, `contextualCharacter: 'static-only'`, every duration & delay `0ms`, every reduced alternative `'instant'` with `properties: []`, zero overshoot/`spring-linear-approx` easings, and zero scroll/parallax/bounce/autoplay/infinite triggers (`MOTION_RESTRICTION_BYPASSED`).
3. **Validate CSS easing math accurately:** For `cubic-bezier(x1, y1, x2, y2)`, clamp **`x1, x2 ∈ [0, 1]`** and allow **unbounded `y1, y2`** (CSS Easing Level 1) unless zero-motion/overshoot/bounce is active (`MOTION_RESTRICTION_BYPASSED`). Flag CSS Easing Level 2 `linear(...)` spring curves honestly as `isSpringApproximation: true, dtcgCompatible: false` (never exact spring physics, never inside DTCG `cubicBezier`). Keep `linear` available for progress/opacity/color when justified.
4. **Target properties honestly across all 13 interactions:** Forbid blanket `transition: all` (`BLANKET_TRANSITION_ALL`). Keep `focus-feedback` at **`delayMs: 0` AND `durationMs: 0`** (`DELAYED_FOCUS_FEEDBACK` — zero delay alone does not prevent fading/obscuring focus). Label paint-only color shifts and discrete `grid-template-rows` disclosures `compositorFriendly: false`. Guarantee `interruptible: true` and explicit cancellation on high-frequency interactions (`MISSING_INTERRUPTION_POLICY`).
5. **Tailor reduced-motion per interaction:** Reject a single blanket `0.01ms` kill switch; specify `instant`, `opacity-only`, `remove-movement`, or `static-indicator-with-status` per interaction with `preservesInformation: true`. Never leave `transform` inside `opacity-only` reduced fallbacks.
6. **Classify accessibility & duration heuristics accurately:** Duration ranges are contextual UX heuristics, not normative WCAG limits. Distinguish `SC 2.2.2` (A, >5s pause/stop/hide), `SC 2.3.1` (A, >3/s flash), `SC 2.3.2` (AAA, strict >3/s), and `SC 2.3.3` (AAA, reduced motion). Keep `runtimeVerificationRequired: true` and never claim runtime flash/FPS proof from static tokens.
7. **Keep DTCG 2025.10 export clean & preserve non-DTCG easings:** Emit only standard `duration`, `cubicBezier`, and `transition` objects at the root (**Community Group report**, not W3C Recommendation); keep `steps()`, `linear(...)`, and transition interaction rules inside `$extensions['dev.uiforge']`. Downstream compilers must emit those native CSS expressions rather than silently substituting `linear`. Use `mergeAndVerifyDesignSystemTokens()` when assembling Contracts 38–42 (`C42` supersedes overlapping `C38` seed motion tokens).

## Verify

1. Run `pnpm vitest run packages/tokens/tests/layout-motion.test.ts`.
2. Confirm `pnpm test:boundaries`, `pnpm test:skills`, and `pnpm test` pass cleanly.

**Sources:** [Motion System Standards](../../../docs/engineering/motion-system-standards.md), [Design Token Standards](../../../docs/engineering/design-token-standards.md), [Phase 05 Interaction & Motion](../../../research/phase-05/01-taxonomy/interaction-and-motion.md).
