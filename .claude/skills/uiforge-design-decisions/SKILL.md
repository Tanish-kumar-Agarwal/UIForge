---
name: uiforge-design-decisions
description: "Use when evaluating and selecting a visual direction (Phase 08.4, Contract 36), analyzing untrusted design references (Phase 08.5, Contract 35), or creating/verifying DesignDecisionRecord outputs (Phase 08.6, Contract 37)."
---

# Design Evaluation, Reference Intelligence & Decisions

Use `selectDirectionAndRecordDecision(spec, options)` from `@uiforge/design-engine` to execute the full traceable pipeline (**uiforge-design-context** → **uiforge-direction-generation** → references → hard constraints → 8-criterion scoring → immutable Contract 37 `DesignDecisionRecord`).

## Non-Negotiable Rules

1. **Hard constraints are non-compensable — and distinguish `VERIFIED`, `VIOLATED`, and `UNVERIFIED`.** Evaluate `HC-A11Y-FLOOR` (`4.5:1`/`3:1`, `SC 2.5.8`, `SC 2.1.1`, `SC 2.4.7`), `HC-USER-EXCLUSIONS` (all 12 canonical directions, custom `VDIR-*` slugs, `0ms` animation bans including `"avoid animations"`, and `DUAL`/`SYSTEM` modes under dark/light prohibitions), `HC-TECH-COMPAT`, `HC-BRAND-MANDATE` (per-rule verification; never claim unchecked rules like `"Never use serif fonts"` passed), `HC-SUITABILITY`, and `HC-BROWNFIELD-PRESERVE` before scoring. Failing candidates get `eligible: false` and no rank; any `UNVERIFIED` mandatory constraint blocks unconditional `SELECTED` (forces `SELECTED_WITH_CONDITIONS` + approval).
2. **Score honestly against normalized weights, unbiased rubrics, and rounded totals.**
   - Normalize weights across all 8 criteria strictly to `1.0000`; reject negative, non-finite, unknown, or all-zero overrides with `ERR_VALIDATION_SCHEMA_MISMATCH`; evaluate low `accessibility`/`usability` (`< 0.08`) and high `distinctiveness` (`> 0.35`) warnings **against normalized weights** (never raw pre-normalized inputs).
   - Keep `distinctiveness` context-sensitive with zero blanket bias toward rigid or expressive styles, and never grant unconditional `brandFit` boosts when mandatory brand rules are unverified; sum displayed rounded `weightedContribution` values so totals, margins, and Markdown tables match identically.
   - Anchor missing `brandIdentity`/`audience` neutrally (`5.0`, `LOW` confidence); qualify close margins, sensitivity flip triggers, or `UNVERIFIED` mandatory constraints as `SELECTED_WITH_CONDITIONS` with explicit review approval.
3. **Treat all five reference types as untrusted input — and enforce strict bounds.**
   - Return `PARTIAL_EXTRACTION` (never `ANALYZED`) for screenshots without an authorized `visionAdapter`; reject image decompression bombs (`> 16384px` per axis or `> 64 MP` decoded budget) in addition to magic bytes and `5 MB` cap.
   - Enforce trailing-dot FQDN stripping (`localhost.`), NAT64/6to4/Teredo/documentation (`2001:db8::/32`)/discard (`100::/64`)/multicast (`ff00::/8`)/IPv4-compatible (`::/96`)/IPv4-translated (`::ffff:0:0:0/96`) IPv6 blocks, safe HTTP/HTTPS port allowlist (`80`/`443`), `redirectChain <= 5`, `resolvedIps` private/loopback rejection, content-type allowlist, and `<= 200 KB` response rejection. Disclose when HTML snapshots were caller-supplied rather than fetched, and explicitly note socket-level SSRF/DNS-rebinding defenses belong in the caller egress proxy/`urlRetriever`.
   - Never fetch URLs silently (`networkAuthorized: true` + caller `urlRetriever` required); never call proprietary Figma APIs (parse bounded local JSON exports).
   - Validate image magic bytes (PNG/JPEG/WebP/GIF) and `5 MB` cap; reject path-traversal filenames; sanitize text via `sanitizeUntrustedText()`.
   - Only `BRAND_GUIDELINES` with `userApprovedMandatory: true` produce `MANDATORY_BRAND_REQUIREMENT`; inspirations and URLs stay `OPTIONAL_INSPIRATION`.
4. **Reject stale artifacts and never conflate hashing with authentication.**
   - Recompute and verify canonical equality for any supplied `designContext`, `candidateSet`, or `referenceReport` (when `references` are passed); emit an explicit unverified-provenance limitation and approval if `referenceReport` is passed alone.
   - State clearly that `SHA-256` `decisionHash` (`verifyDecisionRecordIntegrity()`) detects accidental/casual tampering only — it is **not** cryptographic authentication or a digital signature.
5. **Explain strictly from real evidence — with full JSON/Markdown parity.** `renderDesignDecisionMarkdown()` must render the full 8-criterion score/weight matrix, tie/sensitivity results, per-constraint `VERIFIED`/`VIOLATED`/`UNVERIFIED` statuses, rejected/deferred alternatives, reference influence/originality guardrail, preserved exclusions/unverified rules, risks, approvals, unresolved questions, and all limitations (including the SHA-256 non-authentication notice).

## Check Before Finishing

- Verify all 8 criteria, 6 hard constraints, sensitivity flip triggers, tie handling, and abstention paths.
- Verify SSRF/redirect blocking, spoofed-image rejection, prompt-injection flags, secret redaction, and cross-reference conflicts.
- Run `pnpm build && pnpm typecheck` and `pnpm test` (**uiforge-verify**) after modifying Contracts 35–37 (**uiforge-contracts**) or `@uiforge/design-engine`.

**Sources:** [design decision standards](../../../docs/engineering/design-decision-standards.md), [ADR-002](../../../docs/architecture/ADR-002-package-boundaries.md), [ADR-005](../../../docs/architecture/ADR-005-design-knowledge-format.md), [ADR-011](../../../docs/architecture/ADR-011-versioning.md).
