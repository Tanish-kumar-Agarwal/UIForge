---
name: design-intelligence
version: "1.0.0"
description: "Interpret product requirements, design context, visual direction candidates, and design decision records without imposing one universal style."
stages: ["discovery", "specification", "direction"]
tools: ["analyze_requirements", "build_product_specification"]
related: ["anti-generic-ui", "visual-hierarchy", "existing-project-audit"]
---

# Design Intelligence

## 1. Purpose
Translate ambiguous human product requests into grounded design context, structured product specifications, and explicit direction trade-offs backed by UIForge contracts. This skill does not write production CSS or approve its own design decisions.

## 2. Activation Conditions
Activate when starting a greenfield UI brief, interpreting product/audience constraints, comparing visual directions, or checking whether a DesignDecisionRecord is eligible for downstream token or layout generation.

## 3. Required Inputs
- Raw user requirement text (or confirmed revision lineage).
- Optional Phase 06 `scan_project` output for brownfield work.
- Explicit exclusions, brand mandates, accessibility constraints, and motion limits.

## 4. Workflow
1. Call `analyze_requirements` to extract structured six-state intent (`REQUIRED`, `PERMITTED`, `OPTIONAL`, `PROHIBITED`, `CONDITIONAL`, `UNRESOLVED`).
2. Call `build_product_specification` to emit the 12-section Contract 31 `ProductSpecification`.
3. Separate domain conventions from unverified assumptions; preserve open questions honestly.
4. Halt unconditional downstream generation whenever a design decision abstains or carries unresolved mandatory constraints.

## 5. Constraints
- Never fabricate personas, regulatory applicability, business goals, or brand approvals.
- Never map a product category rigidly to one visual style.
- Preserve brownfield identity and explicit exclusions across every revision.

## 6. Good Examples
- Calling `build_product_specification` for a vague clothing prompt and leaving `userPersonas` as `UNRESOLVED` while surfacing targeted clarification questions.
- Keeping a tied Phase 08 `DesignDecisionRecord` as `NO_SELECTION_TIE_REQUIRES_APPROVAL` and restricting tokens to preview-only mode.

## 7. Bad Examples
- Inventing a dark glassmorphic fintech palette when the prompt only asked for "a modern finance site."
- Treating an absent exclusion keyword as permission to drop light-mode accessibility checks.

## 8. Validation Rules
- Every requirement preserves source polarity (`PROHIBITED` never becomes `REQUIRED`).
- Output parses cleanly against the authoritative contract version.
- Preview-only or abstained decisions never claim production readiness.

## 9. Expected Outputs
- Validated Contract 30/31 product specification, explicit open questions, context-grounded direction rationale, and traceable approval state.

## 10. Related Skills
- `anti-generic-ui`
- `visual-hierarchy`
- `existing-project-audit`
- `typography-engineering`
