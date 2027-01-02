---
name: accessibility-engineering
version: "1.0.0"
description: "Apply Phase 11 accessibility engineering targeting WCAG 2.2 AA while preserving epistemic honesty (never claiming conformance from automated tools alone)."
stages: ["architecture", "implementation", "verification", "audit"]
tools: ["build_ux_architecture", "evaluate_ux_intelligence"]
related: ["visual-hierarchy", "responsive-engineering", "frontend-implementation"]
---

# Accessibility Engineering

## 1. Purpose
Engineer semantic, keyboard-operable, screen-reader-aware, high-contrast, motion-safe, and recoverable UIs targeting WCAG 2.2 Level AA. Distinguishes normative AA criteria from AAA enhancements and internal policies; never substitutes automated scans for human assistive-technology review.

## 2. Activation Conditions
Activate whenever authoring or reviewing interactive controls, forms, dialogs, live regions, contrast pairs, focus rings, motion policies, or verification reports.

## 3. Required Inputs
- Interaction inventory and UX architecture from `build_ux_architecture`.
- Contrast pairs (foreground/background per light and dark theme), static markup signals, and runtime browser/axe results if executed.
- Genuine human manual-review evidence only when performed by an actual human reviewer.

## 4. Workflow
1. Run `evaluate_ux_intelligence` to evaluate all 11 targets (`PH11.3-01`–`11`) and the WCAG 2.2 applicability inventory.
2. Verify native semantic HTML (`<button>`, `<a>`, `<label for>`, `<main>`), logical DOM order, and zero positive `tabindex`.
3. Evaluate exact unrounded contrast (`>= 4.5:1` normal, `>= 3.0:1` large/non-text); keep gradients/transparent/unknown backgrounds `UNVERIFIED`.
4. Emit executable human review packets (`PENDING`) for keyboard-only, NVDA, VoiceOver, focus order, form usability, live announcements, and zoom/reflow.

## 5. Constraints
- Keep `wcagConformanceClaimed: false` permanently — zero `axe-core` violations ≠ WCAG 2.2 AA conformance.
- Accessibility tree ≠ screen reader; never simulate or impersonate `HUMAN_REVIEWER` sign-off.
- Separate `SC 2.5.8` (24px AA) vs `SC 2.5.5` (44px AAA), `SC 2.4.11` (AA full obscuration) vs `SC 2.4.12`/`2.4.13` (AAA), and `SC 2.3.3` (AAA) vs internal motion policy.

## 6. Good Examples
- Pairing persistent visible `<label for>` checks with multi-state `axe-core` scans (initial load AND opened modal/error states) because `axe-core` allows `placeholder` as a fallback accessible name.
- Keeping `MREV-SR-WINDOWS-NVDA` as `MANUAL_REVIEW_PENDING` until an actual human reviewer supplies dated NVDA Speech Viewer output bound to the active revision hash.

## 7. Bad Examples
- Claiming "100% WCAG 2.2 AA compliant" after running a single `axe-core` pass on initial page load.
- Rounding `4.4781:1` (`#777777` on `#ffffff`) up to `4.5:1` to pass a contrast gate.

## 8. Validation Rules
- All edited inputs have persistent visible labels or valid non-empty `aria-labelledby`.
- Modals implement open focus move, Tab containment, Escape dismissal, and trigger focus restoration.
- Stale, fake-reviewer, wrong-scope, or non-human `PASSED` claims are rejected back to `PENDING`/`NEEDS_RETEST`.

## 9. Expected Outputs
- Contract 53 `AccessibilityEngineeringReport` (`wcagConformanceClaimed: false`), Contract 54 manual review packets, and non-compensable release blockers.

## 10. Related Skills
- `visual-hierarchy`
- `responsive-engineering`
- `typography-engineering`
- `visual-quality-audit`
