---
name: visual-hierarchy
version: "1.0.0"
description: "Prioritize content by user intent, task importance, and information structure while separating visual prominence from semantic heading levels."
stages: ["architecture", "layout", "audit"]
tools: ["build_ux_architecture", "evaluate_ux_intelligence"]
related: ["typography-engineering", "layout-engineering", "accessibility-engineering"]
---

# Visual Hierarchy

## 1. Purpose
Organize page sections, controls, and metadata so users immediately perceive the primary task, secondary context, and tertiary actions. Clearly separates visual display scale from HTML semantic heading outline (`h1`–`h6`). Does not own font selection or CSS grid mechanics.

## 2. Activation Conditions
Activate when designing page skeletons, reviewing crowded dashboards, ordering confirmation actions, or auditing accessibility outline integrity.

## 3. Required Inputs
- Page goal and prioritized user tasks from Phase 11.1 `build_ux_architecture`.
- Required content blocks, actions, and risk levels (standard vs destructive).
- Target viewport range and density posture.

## 4. Workflow
1. Rank page elements into Primary, Secondary, and Tertiary tiers based strictly on user goals.
2. Assign sequential semantic headings (`h1` → `h2` → `h3`) reflecting document structure — never skip levels for styling.
3. Apply visual scale, weight, whitespace, and contrast independently of heading level.
4. Call `evaluate_ux_intelligence` to confirm semantic/hierarchy checks and non-color state visibility.

## 5. Constraints
- Never choose `<h4>` solely to make text smaller — style `<h2>` with the appropriate scale token.
- Never force synthetic primary CTA buttons onto archival, reading, or log-inspection views.
- Distinguish accepted, pending, and completed status hierarchy using text and structure, not color alone.

## 6. Good Examples
- Giving a treasury transfer confirmation dialog a single high-prominence destructive Confirm button scoped to `WIRE-104`, with a calm secondary Cancel button and clear consequence text.
- Using a compact `<h2>` (`16px` semibold) inside an expert dashboard panel while maintaining a valid document outline.

## 7. Bad Examples
- Placing five visually identical solid-accent buttons side by side in a table toolbar.
- Using an `<h1>` for a navbar logo and skipping directly to `<h4>` for the main task title.

## 8. Validation Rules
- Exactly one clear focal entry point per task-oriented page (or explicit zero-CTA reference posture).
- Semantic heading levels never jump levels arbitrarily.
- Destructive actions stay visually separated from routine safe actions.

## 9. Expected Outputs
- Ordered content-priority map, semantic heading outline, visual prominence tiers, and identified hierarchy conflicts.

## 10. Related Skills
- `typography-engineering`
- `layout-engineering`
- `anti-generic-ui`
- `accessibility-engineering`
