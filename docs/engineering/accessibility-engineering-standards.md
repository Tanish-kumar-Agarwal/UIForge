# UIForge Accessibility Engineering Standards (Phase 11.3)

## 1. Purpose & Architectural Ownership

`@uiforge/design-engine` (Level 3 per [ADR-002](../architecture/ADR-002-package-boundaries.md)) owns `buildAccessibilityEngineeringReport()` (`src/ux-intelligence/accessibility-engineering.ts`), emitting immutable **Contract 53** (`uiforge.contract.accessibility-engineering.v1`, `AccessibilityEngineeringReportSchema`, `A11YR-<12 HEX>`).

- Uses `AccessibilityEngineFindingSchema` so Contract 50 `AccessibilityFindingSchema` remains intact and backward-compatible.
- Targets **WCAG 2.2 Level AA** while enforcing `wcagConformanceClaimed: false` permanently — automated checks and accessibility trees never certify legal or normative WCAG conformance.

## 2. Eleven Mandatory Targets (`PH11.3-01`–`11`)

| Target ID | Capability | Normative vs Policy Distinction |
| :--- | :--- | :--- |
| `PH11.3-01` | Semantic HTML | Flags clickable `<div>`, link-as-button, button-as-nav, empty/nested interactive controls, conflicting ARIA roles, duplicate IDs, and missing `<main>` landmarks (`WCAG 2.2 SC 1.3.1`, `4.1.2`). |
| `PH11.3-02` | Keyboard Navigation | Bans positive `tabindex` (`>0`), requires skip link for multi-item nav, enforces logical order and no keyboard trap (`SC 2.1.1`, `2.1.2`, `2.4.1`, `2.4.3`). |
| `PH11.3-03` | Focus Visibility | Separates AA `SC 2.4.7` (Focus Visible) and `SC 2.4.11` (Focus Not Obscured — Minimum) from AAA `SC 2.4.13` (Focus Appearance). |
| `PH11.3-04` | Accessible Names | Requires icon-only names (`SC 4.1.2`) and exact visible-label containment (`SC 2.5.3` Label in Name). |
| `PH11.3-05` | Contrast | Exact **unrounded** relative luminance ratio (`>= 4.5:1` normal text, `>= 3.0:1` large text and non-text UI/focus). Gradients, images, and unresolved backgrounds stay `UNVERIFIED` — never marked passed. |
| `PH11.3-06` | Screen-Reader Semantics | Explicitly enforces `accessibilityTree !== screenReader`; requires `role="status|alert"` / `aria-live` (`SC 4.1.3`) while keeping spoken output `MANUAL_REVIEW_PENDING` until verified by an independent human reviewer on NVDA/VoiceOver/JAWS/TalkBack. |
| `PH11.3-07` | Form Accessibility | Flags placeholder-only labels, broken label associations, redundant entry (`SC 3.3.7`), and inaccessible authentication barriers (`SC 3.3.8`), plus Phase 11.1 form errors. |
| `PH11.3-08` | Error Identification | Text identification (never color alone, `SC 1.4.1`, `3.3.1`) plus contextual or multi-field error summaries (`SC 3.3.3`). |
| `PH11.3-09` | Modal Focus Lifecycle | Enforces multi-point dialog lifecycle (open, move focus inside, trap Tab/Shift+Tab, Escape/Cancel dismiss, restore trigger focus). `aria-modal="true"` alone is insufficient. |
| `PH11.3-10` | Reduced Motion | Distinguishes AAA `SC 2.3.3` (Animation from Interactions) from UIForge's internal reduced-motion / `ZERO_MOTION` policy while preserving functional state feedback. |
| `PH11.3-11` | Touch Targets | Distinguishes AA `SC 2.5.8` (**24×24 CSS px** minimum with spacing/inline/essential exceptions) from AAA `SC 2.5.5` (**44×44 CSS px** enhanced / touch-ergonomics guidance). |

## 3. Full WCAG 2.2 A/AA Applicability Inventory

Every report emits `wcagApplicability` covering 39+ criteria across Levels A, AA, and explicitly tagged AAA enhancements with `epistemicClass` (`WCAG_A_NORMATIVE`, `WCAG_AA_NORMATIVE`, `WCAG_AAA_ENHANCEMENT`, `ARIA_APG_PATTERN`, `INTERNAL_POLICY`), `automatedCoverage`, and `manualReviewRequired`. Static CSS never claims photosensitive flash safety (`SC 2.3.1`).

## 4. Honesty & Tamper-Evidence Boundaries

- Zero axe-core violations ≠ WCAG 2.2 AA conformance.
- `reportHash` (`A11YR-<12 HEX>`) provides **tamper-evidence only**, not certification or authentication.
