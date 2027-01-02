---
name: responsive-engineering
version: "1.0.0"
description: "Verify viewport and container responsiveness while preserving required interactions, reading hierarchy, reflow, and touch usability."
stages: ["implementation", "verification", "audit"]
tools: ["build_ux_architecture", "evaluate_ux_intelligence"]
related: ["layout-engineering", "accessibility-engineering", "visual-quality-audit"]
---

# Responsive Engineering

## 1. Purpose
Ensure interfaces adapt fluidly across mobile, tablet, desktop, and container sizes without hiding critical actions, introducing horizontal overflow, or degrading touch targets. Clearly separates `320px` viewport reflow from `200%` text resize and `400%` browser zoom.

## 2. Activation Conditions
Activate when designing responsive breakpoints, mobile drawers/navigation, narrow-viewport tables, or verifying reflow and target-size regressions.

## 3. Required Inputs
- Target viewport range and mobile/desktop usage context.
- Interaction inventory and navigation rules from `build_ux_architecture`.
- Rendered browser verification runs when available (or explicit `UNVERIFIED` status if absent).

## 4. Workflow
1. Preserve task parity across viewports (never hide critical actions solely on mobile without an accessible equivalent).
2. Prefer fluid intrinsic sizing and container queries over rigid device-sniffed breakpoints.
3. Verify `WCAG 2.2 SC 2.5.8` (**24×24 CSS px** AA minimum with spacing/inline/essential exceptions) separately from `SC 2.5.5` (**44×44 CSS px** AAA/touch recommendation).
4. Evaluate `320px` reflow, `200%` text resize, and `1.4.12` text spacing separately; leave `400%` browser zoom flagged for human review.

## 5. Constraints
- Never declare full zoom/reflow verification solely from resizing viewport width to `320px`.
- Never disable pinch-to-zoom (`user-scalable=no` or `maximum-scale=1`).
- Document genuine 2D scroll exceptions (data grids, maps) explicitly.

## 6. Good Examples
- Transforming a desktop multi-column header into a keyboard-accessible mobile drawer with focus trap and trigger focus restoration on `Escape`.
- Wrapping action toolbars cleanly with `flex-wrap: wrap` so buttons remain legible at `320px`.

## 7. Bad Examples
- Hiding a Delete/Approve recovery button via `display: none` below `768px`.
- Rendering `12×12px` icon close buttons tightly packed with zero spacing exception.

## 8. Validation Rules
- Zero unexpected horizontal overflow at `320 CSS px`.
- Zero unexempted targets below `24×24 CSS px` (`SC 2.5.8` AA).
- Reading order stays meaningful after responsive reflow.

## 9. Expected Outputs
- Breakpoint/container behavior notes, target-size audit results, distinct reflow/resize/spacing/zoom statuses, and mobile parity checks.

## 10. Related Skills
- `layout-engineering`
- `accessibility-engineering`
- `typography-engineering`
- `visual-quality-audit`
