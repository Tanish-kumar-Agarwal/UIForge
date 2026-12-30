---
name: uiforge-design-decisions
description: "Use when evaluating and selecting a visual direction (Phase 08.4, Contract 36), analyzing untrusted design references (Phase 08.5, Contract 35), or creating/verifying DesignDecisionRecord outputs (Phase 08.6, Contract 37)."
---

# Design Evaluation, Reference Intelligence & Decisions

Use `selectDirectionAndRecordDecision(spec, options)` from `@uiforge/design-engine` to execute the full traceable pipeline (**uiforge-design-context** → **uiforge-direction-generation** → references → hard constraints → 8-criterion scoring → immutable Contract 37 `DesignDecisionRecord`).

## Non-Negotiable Rules

1. **Hard constraints are non-compensable.** Evaluate `HC-A11Y-FLOOR` (contrast `4.5:1`/`3:1`, `SC 2.5.8`, `SC 2.1.1`, `SC 2.4.7`), `HC-USER-EXCLUSIONS`, `HC-TECH-COMPAT`, `HC-BRAND-MANDATE`, `HC-SUITABILITY`, and `HC-BROWNFIELD-PRESERVE` before scoring. Failing candidates get `eligible: false` and no rank — never let aesthetic scores override them.
2. **Score honestly, qualify instability, and abstain when needed.**
   - Normalize weights across all 8 criteria strictly to `1.0000`; reject negative, non-finite, unknown, or all-zero overrides with `ERR_VALIDATION_SCHEMA_MISMATCH`; warn on low `accessibility`/`usability` (`< 0.08`) or high `distinctiveness` (`> 0.35`).
   - Validate `candidateSet` and `context` schemas inside `evaluateAndSelectDirection()`.
   - Anchor missing `brandIdentity`/`audience` neutrally (`5.0`, `LOW` confidence); qualify close margins or sensitivity flip triggers as `SELECTED_WITH_CONDITIONS` with explicit review approval.
   - Abstain explicitly on critical conflicts, zero eligible candidates, insufficient context, or close ties when brand/audience context is unresolved (`NO_SELECTION_TIE_REQUIRES_APPROVAL`).
3. **Treat all five reference types as untrusted input — and report capabilities honestly.**
   - Return `PARTIAL_EXTRACTION` (never `ANALYZED`) for screenshots when no authorized `visionAdapter` ran.
   - Enforce URL checks, `redirectChain <= 5`, `resolvedIps` private/loopback rejection, content-type allowlist, and `<= 200 KB` response rejection (never silent truncation). Explicitly disclose that URL-string checks alone do **not** provide socket-level SSRF/DNS-rebinding protection; enforce DNS pinning and post-connect IP verification inside the egress proxy/`urlRetriever`.
   - Never fetch URLs silently (`networkAuthorized: true` + caller `urlRetriever` required); never call proprietary Figma APIs (parse bounded local JSON exports).
   - Validate image magic bytes (PNG/JPEG/WebP/GIF) and `5 MB` cap; reject path-traversal filenames; sanitize text via `sanitizeUntrustedText()`.
   - Only `BRAND_GUIDELINES` with `userApprovedMandatory: true` produce `MANDATORY_BRAND_REQUIREMENT`; inspirations and URLs stay `OPTIONAL_INSPIRATION`.
4. **Reject stale artifacts and never conflate hashing with authentication.**
   - Recompute and verify canonical equality for any supplied `designContext`, `candidateSet`, or `referenceReport` (when `references` are passed); emit an explicit unverified-provenance limitation and approval if `referenceReport` is passed alone.
   - State clearly that `SHA-256` `decisionHash` (`verifyDecisionRecordIntegrity()`) detects accidental/casual tampering only — it is **not** cryptographic authentication or a digital signature.
5. **Explain strictly from real evidence.** Selection rationale must cite exact criterion scores, weights, and deltas vs runner-up. Record every rejected/deferred candidate and upstream excluded direction with its exact disposition.

## Check Before Finishing

- Verify all 8 criteria, 6 hard constraints, sensitivity flip triggers, tie handling, and abstention paths.
- Verify SSRF/redirect blocking, spoofed-image rejection, prompt-injection flags, secret redaction, and cross-reference conflicts.
- Run `pnpm build && pnpm typecheck` and `pnpm test` (**uiforge-verify**) after modifying Contracts 35–37 (**uiforge-contracts**) or `@uiforge/design-engine`.

**Sources:** [design decision standards](../../../docs/engineering/design-decision-standards.md), [ADR-002](../../../docs/architecture/ADR-002-package-boundaries.md), [ADR-005](../../../docs/architecture/ADR-005-design-knowledge-format.md), [ADR-011](../../../docs/architecture/ADR-011-versioning.md).
