---
name: component-selection
version: "1.0.0"
description: "Discover, rank, and compose compatible components while preserving Phase 10 provenance, license restrictions, and sandbox trust tiers."
stages: ["composition", "implementation"]
tools: ["scan_project", "build_ux_architecture"]
related: ["existing-project-audit", "accessibility-engineering", "frontend-implementation"]
---

# Component Selection

## 1. Purpose
Choose context-appropriate UI components based on semantic problem fit, accessibility requirements, framework compatibility, license compliance, and verified runtime provenance. Does not fabricate missing implementations or bypass Phase 10 execution trust.

## 2. Activation Conditions
Activate when mapping page slots to reusable components, inspecting existing project component libraries, or auditing whether a selected component is conceptual-only vs runtime-verified.

## 3. Required Inputs
- Brownfield component census from `scan_project`.
- Required slots, interaction categories, and accessibility constraints from `build_ux_architecture`.
- Target framework, license allowlist, and visual direction constraints.

## 4. Workflow
1. Reuse compatible existing repository components before introducing new ones.
2. Check provenance (`CONCEPTUAL_DESCRIPTOR`, `FIXTURE_VERIFIED`, `PRODUCTION_VERIFIED`, `UNINSPECTED_RUNTIME`).
3. Verify license eligibility (never pull blocked GPL/AGPL or unlicensed packages; keep MPL-2.0 dev-only).
4. Record explicit attribution obligations and unresolved verification gaps.

## 5. Constraints
- Never upgrade a conceptual descriptor to production-verified status without real executed verification gates.
- Never bypass digest-pinned Linux sandbox requirements for untrusted third-party component code.
- Never invent non-existent MCP tool names for component execution (`verify_component` is not currently exposed via MCP — use Phase 10 package APIs).

## 6. Good Examples
- Reusing the repo's existing accessible `AlertDialog` for a destructive wire cancellation while noting any unverified mobile drawer component as `UNINSPECTED_RUNTIME`.
- Rejecting a visually flashy carousel when a keyboard-navigable filterable table solves the comparison task directly.

## 7. Bad Examples
- Installing an unvetted third-party table package containing `postinstall` scripts on the host machine.
- Claiming a ranked conceptual descriptor is "production verified" without executing runtime build, type, responsive, and `axe-core` checks.

## 8. Validation Rules
- Every selected component traces to an explicit slot/goal and license check.
- Untrusted implementations stay blocked unless executed inside the verified isolated runner.
- Repeated table-row actions preserve immutable row identity (`row:<rowId>`).

## 9. Expected Outputs
- Slot-to-component mapping with provenance tier, compatibility rationale, license/attribution obligations, and open verification gaps.

## 10. Related Skills
- `existing-project-audit`
- `accessibility-engineering`
- `frontend-implementation`
- `safe-refactoring`
