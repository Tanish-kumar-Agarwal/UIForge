---
name: uiforge-design-tokens
description: "Use when building, validating, exporting, or auditing UIForge's design token architecture, DTCG 2025.10 Format & Color Module interoperability, theme/responsive/motion variations, per-theme contrast checks, or brownfield token preservation (Phase 09.1+)."
---

# Design Token Architecture

`@uiforge/tokens` (Level 2 engine) owns Contract 38 (`uiforge.contract.design-token-architecture.v1`). It converts eligible Phase 08 `DesignDecisionRecord` outputs into deterministic, deeply frozen, DTCG 2025.10-interoperable token architectures across **six mandatory categories** without premature CSS compilation.

## Core Rules

- **Three tiers + three orthogonal variations (never a 6-tier chain):**
  - `primitive` (raw literals only) → `semantic` (aliases to `primitive`/`semantic`) → `component` (aliases to `semantic`, or `motion` for duration/cubicBezier/transition).
  - `theme`, `responsive`, and `motion` act as variation mechanisms without duplicating core values.
- **Zero-trust DDR eligibility gate:** Call `evaluateDecisionEligibility()` before emitting `IMPLEMENTATION_READY` tokens. Reject tampered (`ERR_SECURITY_TOKEN_TAMPERED`), internally inconsistent (`outcome`/`selectedCandidateId`/`selectedDirectionIds` mismatch), stale (`revision` or SHA-256 hash mismatch), `NO_SELECTION_*`, conflicting (`CRITICAL`/`HIGH` `impact` or `blockingCount > 0`), or conditionally accepted DDRs carrying unresolved approvals or `UNVERIFIED` mandatory rules (`ERR_SECURITY_APPROVAL_REQUIRED`). Reject placeholder verification strings (`"ok"`, `"yes"`, `"approved"`, `< 15` chars).
- **Official DTCG 2025.10 Format & Color Module (Community Group report, not W3C Recommendation):**
  - Schema URI: `https://www.designtokens.org/schemas/2025.10/format.json`.
  - Reserved keys only: `$schema`, `$value`, `$type`, `$description`, `$deprecated`, `$extensions` (UIForge metadata under `$extensions['dev.uiforge']`), plus `$root` inside groups (`{group.$root}`). Never invent top-level `$tier` or `$theme` keys.
  - Export **structured objects** (never flat legacy strings): `color` (`{ colorSpace, components, alpha?, hex? }` with **6-digit** `#rrggbb` fallback only), `dimension` (`{ value, unit: "px" | "rem" }` — never `ch`/`vw`/`cqi`), `duration` (`{ value >= 0, unit: "ms" | "s" }`), and structured composites (`shadow` with optional `inset`, `border` with DTCG `strokeStyle` keywords excluding CSS `'none'`, `transition`).
  - Default `validateDtcgDocument()` to `mode: '2025.10'`; use `mode: 'legacy'` only for explicit older flat-string imports.
- **Treat values and paths as hostile:** Reject `javascript:`, `vbscript:`, `data:`, `expression(`, `url(`, `@import`, semicolons, `<`, `>`, backslashes, comments, control characters, arbitrary `$`-prefixed names (only `$root` is allowed inside groups), `{}` outside exact alias syntax, and `__proto__`/`constructor`/`prototype` segments (`ERR_VALIDATION_TOKEN_SYNTAX`).
- **Resolve aliases before validating (do not short-circuit composites):** Catch cycles (with full chain), missing targets, `$type` mismatches, tier skipping, duplicate IDs, case-insensitive path collisions, duplicate primitive constants, and explosion budgets (`maxTokensPerComponent=24`, `maxComponentToSemanticRatio=3.0`).
- **Theme, contrast, responsive & motion discipline:**
  - Block prohibited themes across both `polarity` and `mode` (including `mode: 'custom', polarity: 'dark'`).
  - Distinguish **WCAG 2.2 AA normative floor** (`SC 1.4.3`, `SC 1.4.11`, `SC 2.4.7`, `SC 2.4.11`, `SC 2.5.8` `24×24px` + runtime exceptions) from **AAA enhanced targets** (`SC 2.4.13`, `SC 2.5.5` `44×44px`, `SC 2.3.3`) and **UIForge internal policies** (`44px` coarse-pointer recommendation, `150ms` opacity cap, explosion budgets).
  - Evaluate contrast **per theme** on resolved opaque colors; mark translucent or out-of-gamut colors `UNVERIFIED`, never `PASS` (`ERR_VALIDATION_CONTRAST_FAIL`). Static token math never proves runtime WCAG conformance.
  - Enforce strictly ascending content-driven `breakpoints`, strictly ascending `containers` per `containerName`, `min <= max` fluid scales, `touchTargetMin >= 24px`, and `0ms` / `zero-motion` when motion is prohibited.
- **Preserve brownfield tokens honestly:** Pass `existingTokens[]` alongside Phase 06 `ProjectAnalysisResult` because Contract 29 stores summary counts only.

## Known Conflicts & Boundaries

- Contract 3 `DtcgTokenSchema.$value` accepts `string | number | object` only — it rejects array values for `fontFamily` / `cubicBezier`. Keep Contract 3 unchanged and use Contract 38 + `exportToDtcgDocument()` / `validateDtcgDocument()` for DTCG 2025.10 interoperability.
- `architectureHash` and caller-supplied verification strings are **not** cryptographic signing or authentication.
- `isConcretePalette` is always `false` in Phase 09.1; concrete palette generation, typography selection, Style Dictionary v5.8.0 compilation (`globals.css`, Tailwind v4 `@theme`, `tokens.d.ts`), live remote DTCG JSON Schema validation, and browser rendering proofs remain **deferred**.

## Verify

1. Confirm `pnpm test:boundaries` analyzes `@uiforge/tokens` with `0` cycles and zero `[WARN]`.
2. Run `vitest run packages/tokens packages/contracts` covering DTCG 2025.10 structured export/validation (`$root`, `$deprecated`, 6-digit hex, `px`/`rem`, `ms`/`s`, composites, legacy opt-in), forged DDR approvals/inconsistencies, cycles/missing/mismatched refs, prohibited themes, contrast math, container ordering, zero-motion, brownfield conflicts, determinism, and immutability.

**Sources:** [Design Token Architecture Standards](../../../docs/engineering/design-token-standards.md), [ADR-005](../../../docs/architecture/ADR-005-design-knowledge-format.md), [ADR-002](../../../docs/architecture/ADR-002-package-boundaries.md), [ADR-011](../../../docs/architecture/ADR-011-versioning.md).
