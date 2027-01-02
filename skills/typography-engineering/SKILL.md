---
name: typography-engineering
version: "1.0.0"
description: "Select context-appropriate font roles, weights, scales, reading measures, scripts, and accessible line-height/spacing aligned with Phase 09 typography intelligence."
stages: ["design-system", "implementation", "audit"]
tools: ["build_product_specification", "evaluate_ux_intelligence"]
related: ["visual-hierarchy", "layout-engineering", "accessibility-engineering"]
---

# Typography Engineering

## 1. Purpose
Engineer legible, accessible, technically feasible typography systems covering font roles, supported weights, responsive scales, line heights, letter spacing, tabular figures, and script coverage. Does not invent unlicensed font binaries or skip contrast verification.

## 2. Activation Conditions
Activate when configuring type scales, selecting font pairings, fixing readability issues, handling dense numeric tables, or supporting multilingual/RTL scripts.

## 3. Required Inputs
- Approved visual direction and reading-density context.
- Target scripts/locales (Latin, Arabic RTL, CJK, etc.) and brownfield fonts detected by `scan_project`.
- Responsive breakpoint constraints and WCAG `1.4.4` / `1.4.12` targets.

## 4. Workflow
1. Preserve compatible brownfield fonts unless replacement is explicitly authorized.
2. Assign distinct roles (display, heading, body, label, monospace/numeric) using only verified weights actually loaded.
3. Bound long-form prose reading measures (`~60–75ch`) while letting data tables expand intentionally.
4. Confirm exact unrounded contrast (`>= 4.5:1` normal text, `>= 3.0:1` qualifying large text) and test `200%` text resize plus WCAG `1.4.12` spacing overrides.

## 5. Constraints
- Never disable user font scaling or clip wrapped text with rigid pixel heights.
- Never pair `tabular-nums` out of numeric financial/telemetry columns where vertical scanning matters.
- Never assume a Latin-only display font covers Arabic/Cyrillic/CJK fallbacks.

## 6. Good Examples
- Applying `font-variant-numeric: tabular-nums` on treasury balances while capping prose guidance at `65ch` with `1.5` line-height.
- Defining system fallback metrics so font loading never triggers destructive layout shift.

## 7. Bad Examples
- Loading seven font weights when the UI only uses `400` and `600`, inflating payload without visual benefit.
- Setting `font-size: 10px` uppercase labels with `#9ca3af` text on `#ffffff` (`< 4.5:1` contrast).

## 8. Validation Rules
- Normal body text meets `>= 4.5:1` unrounded contrast; qualifying large text meets `>= 3.0:1`.
- Text resize (`200%`) and spacing overrides (`1.4.12`) produce zero clipped labels or hidden controls.
- Heading scale steps remain visually distinguishable without breaking semantic outline.

## 9. Expected Outputs
- Role-based typography token plan, weight/script compatibility notes, measure rules, and contrast/resize verification status.

## 10. Related Skills
- `visual-hierarchy`
- `layout-engineering`
- `responsive-engineering`
- `accessibility-engineering`
