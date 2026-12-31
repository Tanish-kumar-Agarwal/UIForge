# Intelligent Typography System Standards

**Status:** Canonical (Phase 09.2)  
**Contract:** `uiforge.contract.typography-system.v1` (`https://schemas.uiforge.dev/v1/typography-system.json`)  
**Owner Package:** `@uiforge/tokens` (Level 2 Engine per [ADR-002](../architecture/ADR-002-package-boundaries.md))  
**Related:** [Design Token Architecture Standards](design-token-standards.md), [ADR-005](../architecture/ADR-005-design-knowledge-format.md), [ADR-011](../architecture/ADR-011-versioning.md).

---

## 1. Seven Mandatory Typography Capabilities

| ID | Capability | Key Architectural Rule |
| :--- | :--- | :--- |
| **PH09.2-01** | Font family selection | Role-based selection (`display`, `heading`, `body`, `control`, `numeric`, `code`) from the curated 21-entry SIL OFL 1.1 / OS-system catalogue. Prefers single-family systems where coherent; avoids defaulting reflexively to Inter/Geist; loads a monospace webfont **only** when code/CLI/technical identifier content is likely (otherwise keeps zero-download `system-mono-stack`, never falsely assigning proportional sans to `code`); never fabricates commercial licensing, local installation, or OS-independent metrics. |
| **PH09.2-02** | Font weight intelligence | Maps every role strictly to weights verified in `supportedWeights` or `variableAxes[tag='wght']`. Static fonts (e.g. Atkinson Hyperlegible `[400, 700]`) snap automatically rather than provoking browser faux-bold. Blocks ultra-light weights (`< 300`) on body/secondary/control text and flags missing native italics (e.g. Space Grotesk). |
| **PH09.2-03** | Context-aware type scale | Ratio and strategy (`fixed`, `modular`, `fluid`) adapt to density, category, direction, and mobile-first context (e.g. `1.067` compact financial, `1.125` technical/corporate, `1.2` mobile editorial / balanced web, `1.25` desktop editorial/luxury, `1.333` expressive). Sizes emit `rem` for zoom compatibility (`SC 1.4.4`). |
| **PH09.2-04** | Line height intelligence | Role-specific unitless multipliers scaled inversely with size and adjusted for `xHeight` (`+0.05` body headroom on tall x-heights), reading immersion, density, and complex scripts (`+0.15` for Arabic/Devanagari/CJK/Hebrew/Thai). |
| **PH09.2-05** | Letter spacing | Restrained optical tracking stored as both `em` ratio and resolved DTCG 2025.10 `rem` (deduplicated via `primitive.font.tracking.zero` when `0rem`). Author defaults lock to `0em`/`0rem` on connected/complex scripts (Arabic, Devanagari, Hebrew, Thai, CJK) without restricting user-controlled accessibility overrides. |
| **PH09.2-06** | Text width & reading measure | Context-derived `max-width` rules (varying by mobile-first, healthcare, density, `xHeight`, and script — never one identical width for every product) across `editorial-article`, `documentation`, `marketing-section`, `form`, `card`, `dashboard-module`, and `mobile-reading`. Keeps Latin `ch` hints outside DTCG `dimension` tokens. |
| **PH09.2-07** | Semantic heading hierarchy | Strictly separates HTML tags (`h1`–`h6` vs `p`/`span`) from visual scale and component roles (`kpi-value` uses `<p>`/`<span>`, never decorative headings). Single `<h1>` per page is flagged as an **architectural convention (`WARNING`)**, not misrepresented as a universal normative WCAG requirement. Uses confirmed/proposed Phase 07 pages when present; avoids fabricating page trees for minimal specs. |

---

## 2. WCAG 2.2 Epistemic Boundaries

- **Normative Standards (Level A / AA):**
  - `SC 1.4.12` Text Spacing (AA): User-override resilience thresholds (**line-height >= 1.5x**, **paragraph spacing >= 2x**, **letter-spacing >= 0.12x**, **word-spacing >= 0.16x**) without loss of content or functionality — **NOT** universally mandated author defaults! Scripts not using a property are exempt. Generated spacing tokens alone do **not** prove runtime override tolerance.
  - `SC 1.4.4` Resize Text (AA): `rem` units support 200% zoom, but `rem` alone does **not** prove zero clipping in rigid runtime layouts.
  - `SC 1.4.10` Reflow (AA): `max-width` supports wrapping down to `320 CSS px` (2D tables/code isolated in scroll containers), but `max-width` alone does **not** prove runtime reflow.
  - `SC 1.3.1` / `SC 2.4.6` (A / AA): Conveys heading relationships programmatically and descriptively; **multiple `<h1>` elements do NOT violate `SC 1.3.1` or `SC 2.4.6`**.
  - `SC 1.4.3` (AA): `4.5:1` normal text / `3:1` large text contrast (checked on concrete color pairs in Phase 09.1 and rendered browsers).
- **Evidence-Supported Heuristics:** Bringhurst 45–75 Latin character measure (`EVID-TYP-001`), inverse leading (`EVID-TYP-002`), tabular numerals for dense tables (`EVID-DOM-001`).
- **Contextual Conventions / Internal Policies:** Single `<h1>` per page convention, uppercase label tracking (`+0.04em`), modular scale ratios, self-hosting WOFF2 preference.
- **Runtime Limitation:** Static typography analysis never certifies browser rendering, font-file integrity, optical kerning, or live WCAG conformance.

---

## 3. Internationalization, Mixed Scripts & DTCG 2025.10 Integration

- `primaryScript` (default `scripts[0]`) drives document `direction` (`ltr` vs `rtl`), so mixed `['latin', 'arabic']` remains `ltr` with guidance to wrap Arabic regions in `dir="rtl"` / `<bdi>`.
- Font capability metadata distinguishes **verified catalogue metadata** (SIL OFL 1.1 / OS generic stack) from **local installation verification**; non-system fonts report `PACKAGE_OR_SELF_HOST_REQUIRED` and system stacks explicitly document OS-dependent metrics.
- Contract 3 includes additive `'typography'`, and `exportTypographyToDtcgDocument()` emits official **DTCG 2025.10 composite `typography` tokens** (`{ fontFamily, fontSize, fontWeight, letterSpacing, lineHeight }`) referencing semantic aliases over deduplicated primitives (`primitive.font.family.<catalogueId>`, `primitive.font.tracking.zero`).
- Fluid `clamp()` scales live in `tokenIntegration.fluidScales` (`$extensions['dev.uiforge'].fluidScales`) because DTCG 2025.10 `dimension` values allow static `px`/`rem` objects only.
- `typographyHash` (SHA-256) and `verifyTypographySystemIntegrity()` detect tampering only — **not** cryptographic authentication or proof of user authorization.
