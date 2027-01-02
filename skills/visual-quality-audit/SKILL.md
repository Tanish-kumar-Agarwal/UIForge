---
name: visual-quality-audit
version: "1.0.0"
description: "Evaluate rendered visual quality across hierarchy, spacing, alignment, typography, coherence, and approved direction using real visual evidence and honest human judgment boundaries."
stages: ["verification", "audit"]
tools: ["evaluate_ux_intelligence"]
related: ["anti-generic-ui", "visual-hierarchy", "typography-engineering", "responsive-engineering"]
---

# Visual Quality Audit

## 1. Purpose
Inspect actual rendered UI states for contextual hierarchy, alignment, whitespace rhythm, typography legibility, theme parity, and coherence against the approved visual direction. Clearly separates observed defects, heuristic suggestions, and subjective aesthetic judgment.

## 2. Activation Conditions
Activate after implementing or modifying UI views, changing tokens/themes, or reviewing real rendered browser states across desktop, mobile, light/dark, and RTL configurations.

## 3. Required Inputs
- Approved visual direction and design-system expectations.
- Actual rendered browser observations / screenshots across relevant states (initial, modal, error, empty, dark, RTL, `320px`).
- Output from `evaluate_ux_intelligence` (Contracts 52–55).

## 4. Workflow
1. Confirm visual evidence matches the current source revision hash (reject stale screenshots/runs).
2. Inspect focal hierarchy, vertical/horizontal alignment, clipping/overflow, contrast, focus visibility, and state clarity across every captured state.
3. Classify every finding as an observed defect, heuristic recommendation, or subjective brand preference.
4. Keep `manualReviewStatus` as `PENDING` until a human evaluates real aesthetics, zoom, and assistive-technology experience.

## 5. Constraints
- Never fabricate visual inspection when no screenshot or browser render exists — mark `UNVERIFIED`.
- Never equate an internal numeric Functional UX score with global aesthetic ranking or empirical usability.
- Do not flatten an intentional editorial/brutalist/Swiss direction into generic corporate SaaS defaults.

## 6. Good Examples
- Flagging a sticky `64px` header that partially obscures keyboard focus on `#uif-primary-btn` as a concrete policy/AA-adjacent finding distinct from a subjective color tweak.
- Preserving crisp monochrome editorial restraint while catching a clipped `200%` text-resize button label.

## 7. Bad Examples
- Writing "looks visually stunning and top-1% quality" without having inspected any rendered output.
- Replacing an intentional asymmetric Swiss layout with centered rounded cards during an audit pass.

## 8. Validation Rules
- Visual findings cite exact rendered state, viewport, theme, and direction.
- Observed defects are strictly separated from subjective preferences.
- `wcagConformanceClaimed` remains `false`; high scores never suppress non-compensable blockers.
- Implementation verification screenshots must bind `sourceRevisionHash` to the exact applied disk revision and route; reject foreign or stale screenshots.

## 9. Expected Outputs
- State-by-state visual quality report, prioritized defect vs recommendation breakdown, revision-bound evidence references, and remaining human-judgment items.

## 10. Related Skills
- `anti-generic-ui`
- `visual-hierarchy`
- `typography-engineering`
- `accessibility-engineering`
