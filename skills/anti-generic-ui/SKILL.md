---
name: anti-generic-ui
version: "1.0.0"
description: "Identify cookie-cutter layouts, unnecessary cards, repetitive sections, generic backgrounds, and superficial decoration while respecting appropriate minimalism."
stages: ["direction", "composition", "audit"]
tools: ["build_ux_architecture", "evaluate_ux_intelligence"]
related: ["design-intelligence", "visual-hierarchy", "visual-quality-audit"]
---

# Anti-Generic UI

## 1. Purpose
Audit UI proposals and compositions for generic template defaults (box-in-box cards, repetitive hero-3-card grids, gratuitous gradients, decorative chrome) without penalizing purposeful minimalism or familiar utility patterns. Does not prescribe trendy decoration as a substitute for clarity.

## 2. Activation Conditions
Activate when reviewing generated page layouts, critiquing bland or AI-looking component compositions, or verifying visual distinctiveness before implementation.

## 3. Required Inputs
- Approved or candidate visual direction and product context.
- Proposed page hierarchy, section structure, and component composition.
- Density, audience expertise, and accessibility constraints.

## 4. Workflow
1. Inventory each visual container, card border, background gradient, and section rhythm.
2. Ask whether each element encodes grouping, hierarchy, or affordance — remove purely decorative wrappers.
3. Compare section variety across the page against user tasks rather than arbitrary novelty targets.
4. Run `build_ux_architecture` to confirm zero fabricated CTAs on reading or reference pages.

## 5. Constraints
- Do not treat clean minimalist tables, linear forms, or familiar navigation as defects when they serve expert workflows.
- Never sacrifice contrast, readability, or semantic clarity for visual novelty.
- Avoid claiming objective worldwide aesthetic rank from heuristic checks.

## 6. Good Examples
- Replacing six redundant KPI card borders on a dense operational console with crisp alignment, hairline dividers, and tabular figures.
- Allowing a documentation reference page to remain calm, linear, and zero-CTA.

## 7. Bad Examples
- Adding pulsing mesh gradients and rounded pastel cards to an emergency clinical intake queue to make it "less boring."
- Forcing identical 3-column icon-card sections on every landing page regardless of content shape.

## 8. Validation Rules
- Every container or border justifies its grouping or interactive boundary role.
- No gratuitous motion overrides `ZERO_MOTION` / reduced-motion policies.
- Findings distinguish structural defects from subjective brand preferences.

## 9. Expected Outputs
- Concrete list of generic defaults removed or flagged, rationale tied to product context, and preserved familiar patterns justified by task fit.

## 10. Related Skills
- `design-intelligence`
- `visual-hierarchy`
- `layout-engineering`
- `visual-quality-audit`
