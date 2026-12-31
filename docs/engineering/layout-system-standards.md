# UIForge Layout System Standards (Phase 09.4)

Canonical contract: **Contract 41** (`uiforge.contract.layout-system.v1`, `LayoutSystemSchema`, ID `LAY-<12 HEX>`).  
Owner package: `@uiforge/tokens` (ADR-002 Level 2 — pure engine, zero new external dependencies).

## 1. Epistemic Classification

| Guidance | Classification | Notes |
| :--- | :--- | :--- |
| WCAG 2.2 SC 1.4.10 Reflow (320 CSS px / 400% zoom, 2D exceptions) | **Normative standard (AA)** | Static tokens avoid rigid `>20rem` min-widths; live browser proof remains required (`UNVERIFIED_RUNTIME`). |
| WCAG 2.2 SC 2.5.8 Target Size Minimum (24×24 CSS px) | **Normative standard (AA)** | Enforced via `touchTargetMinPx >= 24`, decoupled from visual spacing padding. |
| WCAG 2.2 SC 2.5.5 Target Size Enhanced (44×44 CSS px) | **Enhanced target (AAA)** | Recommended for coarse touch/consumer/playful contexts (`EVID-SYS-003`). |
| WCAG 2.2 SC 1.3.4 Orientation | **Normative standard (AA)** | `orientationRestriction: 'none'` enforced. |
| 4px/8px spacing progression & modular scales | **Contextual heuristic** | Pragmatic engineering rhythm (`EVID-SYS-001`), never a universal law. |
| 45–75ch reading measure | **Evidence heuristic** | Latin-prose guideline (`EVID-TYP-001`); non-Latin scripts require script-aware `rem` widths. |
| 12-column CSS grid | **Contextual convention** | Used only when multi-span composition justifies it (e.g., Swiss-inspired canvas); never applied blindly. |
| Container queries over viewport queries | **Engineering policy** | Reusable modules (`card-surface`, `data-panel`, `toolbar-region`) respond to container inline size (`EVID-LAY-001`). |

## 2. Core Invariants

1. **Decision & cross-phase integrity gating:** `buildLayoutSystem()` runs `evaluateDecisionEligibility()`, plus `verifyUpstreamTypography()` / `verifyUpstreamColor()` checking schema, SHA-256 hash, `IMPLEMENTATION_READY` readiness, and matching `decisionId`/`decisionHash`/`specificationRevision`/`specificationHash`.
2. **All 11 content width contexts:** `app-shell`, `main-content`, `marketing`, `editorial-article`, `documentation`, `dashboard`, `form`, `card`, `sidebar`, `dialog`, `full-bleed` — distinguishing `shell`, `reading`, `component`, `grid-track`, and `full-bleed`. When `TypographySystem` is supplied, `reading` widths synchronize within `0.01rem` (`TYPOGRAPHY_MEASURE_CONFLICT` otherwise; narrow embedded clamping permits smaller width when inner padded container cannot fit full measure).
3. **9 grid strategies (anti-monotony) & padded feasibility:** `column`, `editorial`, `content-driven-css-grid`, `asymmetric`, `dashboard`, `sidebar-main`, `intrinsic-auto`, `flex-linear`, `single-column`. Validates track spans (`INVALID_GRID_SPAN`), padded `border-box` feasibility (`maxWidthPx - 2 * containerPaddingPx`, plus editorial flanking-track checks), undeclared `atBreakpoint` refs, logical DOM order, subgrid alignment, and polarity-aware explicit exclusions (`no 12-column`, `no bento`, ignoring double negations like `do not avoid 12-column`).
4. **Content-driven breakpoints & fluid ranges:** Breakpoints derived from reading measures, nav rail widths, and grid min widths — never copied blindly from `sm/md/lg/xl/2xl`. Enforces strictly positive ascending thresholds (`REVERSED_BREAKPOINTS`, `DUPLICATE_BREAKPOINT`, `OVERLAPPING_RESPONSIVE_RANGE`) and `min <= max` fluid bounds (`INVERTED_FLUID_RANGE`). `320 CSS px (20rem)` is cited strictly as the WCAG 2.2 SC 1.4.10 reflow reference viewport (equivalent to 1280px at 400% zoom), never as a universal minimum device width or proof of live reflow compliance.
5. **Containers, RTL safety & epistemic alignment:** No indiscriminate `overflow: hidden`; 2D tables/code use `local-scroll-2d`; prose uses `wrap-break-word`. Alignments use logical `start`/`end`/`center`/`stretch`/`baseline`; start-aligned prose and end-aligned numeric cells (`EVID-DOM-001`) are explicitly classified as readability/scannability conventions, not universal WCAG requirements.
6. **Combined token graph precedence & DTCG 2025.10 export:** Use `mergeAndVerifyDesignSystemTokens()` when assembling Contracts 38–42 (`C39–C42` specialized engines supersede overlapping `C38` representative seed paths; collisions among `C39–C42` fail validation). Portable `px`/`rem` dimension tokens serialize via DTCG 2025.10 Format Module JSON (**Community Group report**, not a W3C Recommendation); CSS expressions (`clamp()`, `fr`, `minmax()`, `@container`) live strictly under `$extensions['dev.uiforge']`.

## 3. Limitations

- Static layout specifications cannot certify live browser reflow (SC 1.4.10), sticky-element occlusion, Focus Not Obscured (SC 2.4.11), or visual balance at arbitrary user zoom levels.
- `layoutHash` is SHA-256 tamper-evidence only, not cryptographic authentication.
- CSS/Tailwind emission and Style Dictionary compilation are deferred.
