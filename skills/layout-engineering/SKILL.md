---
name: layout-engineering
version: "1.0.0"
description: "Apply context-aware grids, spacing scales, alignment, density, responsive containers, and logical RTL/LTR direction without rigid universal grid templates."
stages: ["design-system", "implementation", "audit"]
tools: ["build_ux_architecture", "evaluate_ux_intelligence"]
related: ["visual-hierarchy", "responsive-engineering", "typography-engineering"]
---

# Layout Engineering

## 1. Purpose
Design structural layout systems — content widths, fluid grids, spacing rhythm, container queries, sticky-region clearance, and logical direction properties — tailored to the actual product task and density. Does not replace component interaction modeling.

## 2. Activation Conditions
Activate when architecting page shells, setting content max-widths, adjusting dashboard density, implementing RTL support, or resolving overflow and clipping bugs.

## 3. Required Inputs
- Information architecture, page hierarchy, and navigation patterns from `build_ux_architecture`.
- Density mode (compact expert console vs comfortable consumer vs editorial).
- Script direction (`ltr` / `rtl`) and viewport matrix (`320px`–`1440px+`).

## 4. Workflow
1. Match container width to content shape (reading prose vs wide data grids vs focused single-column forms).
2. Use CSS logical properties (`margin-inline`, `padding-inline`, `inset-inline-start`) so RTL mirrors accurately.
3. Reserve explicit `scroll-padding-top` / clearance for fixed/sticky headers so focus is never obscured.
4. Validate `320px` reflow separately from `200%` text resize and `400%` browser zoom.

## 5. Constraints
- Never force a 12-column grid rigidly where intrinsic CSS Grid (`minmax` / `auto-fit`) or flexbox expresses content naturally.
- Never lock interactive rows or buttons to rigid heights that clip under text-spacing overrides.
- Never confuse `320px` viewport resize with complete `400%` browser zoom verification.

## 6. Good Examples
- Using CSS logical properties on an Arabic storefront so breadcrumbs, nav alignment, and drawer placement flip seamlessly under `dir="rtl"`.
- Adding `scroll-margin-top` to anchor targets below a sticky `64px` header so keyboard focus stays visible.

## 7. Bad Examples
- Hardcoding `width: 1180px` on a settings form, causing horizontal overflow on narrow viewports.
- Wrapping every single form field inside a nested padded card with `24px` margins, wasting viewport height.

## 8. Validation Rules
- Zero horizontal scroll at `320 CSS px` except genuine 2D data tables/maps.
- Zero fixed-header obscuration of focused controls (`SC 2.4.11` AA minimum).
- Logical properties used across RTL-capable views.

## 9. Expected Outputs
- Content-width/grid specification, spacing scale linkage, sticky clearance rules, and reflow/RTL verification notes.

## 10. Related Skills
- `visual-hierarchy`
- `typography-engineering`
- `responsive-engineering`
- `anti-generic-ui`
