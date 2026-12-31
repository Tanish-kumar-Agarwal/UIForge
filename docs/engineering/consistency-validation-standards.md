# UIForge Consistency Validation Standards (Phase 09.7)

Canonical contract: **Contract 44** (`uiforge.contract.consistency-report.v1`, `ConsistencyValidationReportSchema`, ID `CNS-<12 HEX>`).  
Owner package: `@uiforge/tokens` (ADR-002 Level 2 — pure TypeScript, bounded offline static analysis).

## 1. Structured Parsing & Honesty Boundaries

`parseCssStylesheet()` and `parseMarkupOrJsx()` tokenize stylesheets and JSX/TSX/HTML sources while skipping comments, unrelated text, and SVG identifiers. They distinguish:

- `CONFIRMED_VIOLATION` — verified divergence against canonical token graph or explicit restriction.
- `APPROVED_EXCEPTION` — matched against caller-supplied `approvedExceptions[]`.
- `AMBIGUOUS_DYNAMIC` — runtime expressions (`calc()`, `attr()`, `env()`, dynamic inline JS values) never falsely marked compliant.
- `UNSUPPORTED_PATTERN` — SCSS sources, Tailwind `@apply`, dynamic CSS-in-JS template literals, malformed CSS, or oversized files.
- `UNRESOLVED` — unresolvable literals or undeclared custom properties.

**Non-compensable blocking rule:** Prohibited theme selectors (`theme-mismatch`) and zero-motion / `transition: all` violations (`motion-violation`) set `nonCompensableBlocked: true` regardless of any aggregate score. Reports **never** claim `completeCoverage: true` or `100%` static conformance when unresolved, dynamic, or unsupported entries exist.

## 2. Seven Mandatory Consistency Categories

| ID | Category | Detection Semantics |
| :--- | :--- | :--- |
| `PH09.7-01` | `unapproved-color` | Normalizes hex/rgb/hsl/oklch/oklab/display-p3 via `parseColorStrict()`. Distinguishes approved opaque sRGB literals missing `var(--...)` (`INFO`, `safeAutoFix: true`) from unapproved, **translucent (`alpha < 1`)**, and **out-of-sRGB wide-gamut** colors (`ERROR`, `safeAutoFix: false`). Reports every unapproved color in gradients distinctly. |
| `PH09.7-02` | `inconsistent-spacing` | Checks margin/padding/gap properties (not borders/dimensions); respects `rootFontSizePx`; skips `%`/`em`/`vw`/`clamp()` rather than guessing px. |
| `PH09.7-03` | `duplicate-token-value` | Flags redundant **primitive** foundations sharing normalized values (respecting `rootFontSizePx` and alpha); **preserves distinct semantic aliases** that legitimately resolve to the same value. |
| `PH09.7-04` | `typography-drift` | Checks `font-size`, `font-weight`, `font-family`, and `line-height` against Phase 09.2 scale/catalogue/weights. |
| `PH09.7-05` | `radius-inconsistency` | Normalizes shorthand and logical corner radii; allows `0` universally and `50%`/`9999px` on circle/pill controls while warning on structural containers (`.table`, `.card`, `.panel`, `.dialog`, `.code`). |
| `PH09.7-06` | `theme-mismatch` | Flags prohibited theme selectors (`[data-theme]`, `.dark`/`.light`, `@media (prefers-color-scheme)`), **missing cross-theme override parity** inside stylesheets, and cross-format CSS/TS parity leaks. |
| `PH09.7-07` | `component-token-override` | Detects scoped overrides of approved `--*` tokens (`!important` escalated to `ERROR`), target-size `< 24px` (`SC 2.5.8`), undeclared `var(--...)`, `transition: all`, and non-zero durations under `zeroMotionEnforced`. |

## 3. Brownfield Safety & Runtime Limits

- Supply `brownfieldApprovedValues[]` and `approvedExceptions[]` so established legacy systems are not falsely flagged as defective.
- Never executes arbitrary project code or mutates source files.
- Static analysis cannot prove live browser computed styles, external CDN cascade overrides, zoom reflow (`SC 1.4.10`), or flash rates (`SC 2.3.1`/`SC 2.3.2`).
