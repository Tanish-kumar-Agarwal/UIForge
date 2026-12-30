# Design Token Architecture Standards

**Status:** Canonical (Phase 09.1)  
**Contract:** `uiforge.contract.design-token-architecture.v1` (`https://schemas.uiforge.dev/v1/design-token-architecture.json`)  
**Owner Package:** `@uiforge/tokens` (Level 2 Engine per [ADR-002](../architecture/ADR-002-package-boundaries.md))  
**Standards Basis:** Design Tokens Community Group (DTCG) **2025.10 Format & Color Modules** (`https://www.designtokens.org/schemas/2025.10/format.json`) — a **Community Group specification/report**, **not** a formal W3C Recommendation ([ADR-005](../architecture/ADR-005-design-knowledge-format.md)).  
**Versioning:** Additive v1 contract per [ADR-011](../architecture/ADR-011-versioning.md).

---

## 1. Architecture Topology: Three Core Tiers + Three Variation Mechanisms

UIForge models **six mandatory token categories** without forcing all six into an artificial linear hierarchy:

| Category | Structural Role | Allowed Values & Dependencies |
| :--- | :--- | :--- |
| **Primitive** | Tier 1 raw foundation | Validated literals only (`color`, `dimension`, `fontFamily`, `fontWeight`, `duration`, `cubicBezier`, `number`, `shadow`, `border`, `transition`). No aliases. |
| **Semantic** | Tier 2 intent & role | Aliases strictly to `primitive` or `semantic` tokens (no raw literals, no upward `component` references). Composite tokens (`border`, `shadow`, `transition`) reference compatible aliases per field. |
| **Component** | Tier 3 scoped abstraction | Anatomy/variant/size/state aliases strictly to `semantic` tokens (or `motion` tokens for `duration`/`cubicBezier`/`transition`). Raw values and `primitive` tier-skipping are forbidden. |
| **Theme** | Orthogonal variation | Polarity-tagged (`light` / `dark`) overrides targeting **semantic tokens only** via primitive/semantic aliases. Enforces role parity across opposite polarities and blocks prohibited theme modes across both `polarity` and `mode`. |
| **Responsive** | Orthogonal variation | Content-driven `breakpoints` (strictly ascending), `@container` thresholds (strictly ascending per `containerName`, `EVID-LAY-001`), fluid `{ min, preferred, max }` scales (`min <= max`), `densityModes` (SC 2.5.8 `>= 24px` floor), and scoped semantic overrides. |
| **Motion** | Orthogonal variation | `durations` (Tier 1), `easings` (Tier 1 `cubicBezier`), `transitions` (Tier 2 recipes), mandatory `reducedMotionProfile`, compositor performance policy, and explicit `zeroMotionEnforced` (`0ms`) enforcement. |

---

## 2. Decision Eligibility Gate

`buildTokenArchitectureFromDecision()` accepts a Contract 37 `DesignDecisionRecord` and **refuses** to emit `IMPLEMENTATION_READY` tokens when any of the following hold:

- Invalid Contract 37 schema or SHA-256 `decisionHash` / `decisionId` mismatch (`ERR_SECURITY_TOKEN_TAMPERED`).
- Internal record mismatch: `decision.outcome !== evaluation.outcome`, `selectedCandidateId` mismatch, or `selectedDirectionIds` diverges from the selected evaluation's primary/secondary directions.
- Outcome is any `NO_SELECTION_*` status, or selected candidate is absent / ineligible / fails a hard constraint.
- Any mandatory rule remains `UNVERIFIED` without substantive external verification evidence (`>= 15` descriptive chars; rejects placeholders like `"ok"`, `"yes"`, `"approved"`, `"n/a"`, `"tbd"` — `ERR_SECURITY_APPROVAL_REQUIRED`). Caller-supplied verification strings are **not** cryptographically attested.
- Conditional decision (`SELECTED_WITH_CONDITIONS`) has unresolved `requiredApprovals` (empty/trivial approval tokens rejected).
- Supplied `sourceSpecification` (Contract 31) is stale (`revision` or SHA-256 hash mismatch), `BLOCKED`, holds `blockingCount > 0`, or contains unresolved `CRITICAL`/`HIGH` `impact` conflicts.

Passing `allowArchitecturalPreview: true` emits `readinessStatus: 'BLOCKED_PREVIEW_ONLY'` for non-implementation exploration only (tampered DDRs are always rejected).

---

## 3. WCAG 2.2 Boundaries: Normative, Exceptions, Policies & Runtime Limits

UIForge strictly separates four distinct categories and never conflates them:

| Classification | Items & Thresholds | Notes / Exceptions |
| :--- | :--- | :--- |
| **WCAG 2.2 Level AA (Normative Floor)** | `SC 1.4.3` text contrast (`4.5:1` normal; `3:1` large text >= 18pt / 14pt bold), `SC 1.4.11` non-text UI contrast (`3:1`), `SC 2.4.7` Focus Visible, `SC 2.4.11` Focus Not Obscured, `SC 2.5.8` Target Size Minimum (`24×24 CSS px` or spacing offset). | Exceptions apply at runtime: inactive/disabled controls, pure decoration, logos, essential presentation, inline links within sentences, legal presentation. |
| **WCAG 2.2 Level AAA (Enhanced Targets)** | `SC 2.4.13` Focus Appearance (`3:1` perimeter), `SC 2.5.5` Target Size Enhanced (`44×44 CSS px`), `SC 2.3.3` Animation from Interactions. | Not legally required for AA conformance; adopted selectively where UIForge marks enhanced guidance. |
| **UIForge Internal Policies** | `44px` coarse-pointer density recommendation (aligned with Apple HIG & AAA SC 2.5.5), `maxTokensPerComponent=24`, `maxComponentToSemanticRatio=3.0`, `150ms` reduced-motion opacity cap, disallowing `url(`/`expression(` in token values. | Engineering hygiene and safety defaults, not W3C normative rules. |
| **Runtime Conformance Limitations** | Static token math evaluates declared opaque sRGB/HSL/in-gamut OKLCH color pairs only. | Cannot prove live WCAG conformance, rendered anti-aliasing, alpha/gradient compositing (`UNVERIFIED`), focus obstruction (`SC 2.4.11`), inline-link spacing (`SC 2.5.8`), or active `prefers-reduced-motion` stylesheet wiring. |

---

## 4. DTCG 2025.10 Format & Color Module Interoperability

- `exportToDtcgDocument()` targets the official schema URI `https://www.designtokens.org/schemas/2025.10/format.json` using **only** DTCG-reserved keys (`$schema`, `$value`, `$type`, `$description`, `$deprecated`, `$extensions`), placing UIForge metadata and orthogonal theme/responsive/contrast sections inside `$extensions['dev.uiforge']`.
- **Structured 2025.10 Values (NOT flat legacy CSS strings):**
  - `color`: `{ colorSpace, components: [c1, c2, c3], alpha?, hex? }` (`hex` strictly 6-digit `#rrggbb` fallback when in sRGB/HSL; `"none"` component keyword supported by validator).
  - `dimension`: `{ value: number, unit: "px" | "rem" }` (web-CSS units like `ch`, `cqi`, `vw` are **not** portable DTCG 2025.10 dimension units).
  - `duration`: `{ value: number >= 0, unit: "ms" | "s" }`.
  - Composites: `shadow` (optional `inset?: boolean`), `border` (DTCG `strokeStyle` keywords: `solid`, `dashed`, `dotted`, `double`, `groove`, `ridge`, `outset`, `inset` — CSS `'none'` is rejected on strict 2025.10 export), and `transition` (`duration`, `delay`, `timingFunction`).
- **Validator (`validateDtcgDocument`):** Defaults to strict `mode: '2025.10'` (supporting `$root`, `$deprecated`, group `$type` inheritance, curly-brace `{...}` references including `{group.$root}` and nested composite aliases, cycle traces, key safety, and CSS/URI injection guards). Opt-in `mode: 'legacy'` validates older flat-string drafts with non-portable unit warnings.
- **Validation Scope Honesty:** DTCG 2025.10 validation runs locally against UIForge's encoding of the published Format & Color Module rules; live remote fetching of `designtokens.org/schemas/2025.10/format.json` is not performed in offline CI.
- **Known Contract 3 Limitation:** Legacy `DtcgTokenSchema.$value` accepts `string | number | object` only (omits array values for `fontFamily` / `cubicBezier`). Phase 09.1 preserves Contract 3 unchanged and uses Contract 38 + `exportToDtcgDocument()` / `validateDtcgDocument()` for DTCG 2025.10 interoperability.
- **Deferred Scope:** `isConcretePalette` is always `false`. Concrete brand palette generation, licensed typography selection, Style Dictionary v5.8.0 compilation (`globals.css`, Tailwind v4 `@theme`, `tokens.d.ts`), and computed-browser proof remain deferred.
- **Hash Disclaimer:** `architectureHash` (SHA-256) provides deterministic tamper-evidence only — **not** cryptographic signing or authentication.
