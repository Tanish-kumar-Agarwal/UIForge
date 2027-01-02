---
name: frontend-implementation
version: "1.0.0"
description: "Coordinate approved design decisions, tokens, components, and UX/accessibility contracts into host-agent implementation without fabricating future UIForge capabilities."
stages: ["implementation", "verification"]
tools: ["scan_project", "build_product_specification", "build_ux_architecture", "evaluate_ux_intelligence"]
related: ["component-selection", "safe-refactoring", "accessibility-engineering", "visual-quality-audit"]
---

# Frontend Implementation

## 1. Purpose
Bridge validated UIForge intelligence artifacts (specifications, approved design decisions, tokens, component selections, UX architecture, interaction specs) into clean frontend code executed by the host agent. Does not claim automated code-gen phases not yet implemented in UIForge.

## 2. Activation Conditions
Activate when implementing approved UI pages, forms, workflows, dialogs, tables, or design-system updates through a host coding agent.

## 3. Required Inputs
- Approved `ProductSpecification` (`build_product_specification`).
- `UxArchitecture` (`build_ux_architecture`) and Phase 06 brownfield context (`scan_project`).
- Explicit confirmation of design-decision eligibility and any protected files.

## 4. Workflow
1. Confirm upstream decisions are eligible (halt if `BLOCKED` or preview-only unless user explicitly requests a prototype).
2. Implement semantic HTML, persistent form labels, keyboard operability, exact token usage, op-scoped async guards, and non-color state feedback.
3. Preserve unrelated user files, brownfield routes, and license/attribution obligations.
4. Run `evaluate_ux_intelligence` plus host build/typecheck/tests and emit honest pending manual-review packets.

## 5. Constraints
- Never ship dead buttons, `href="#"` fake links, console-only handlers, fake HTTP 500 success states, or permanent loading spinners.
- Never claim `READY` while non-compensable blockers or mandatory manual accessibility reviews remain pending.
- Never invent future Phase 13.4–13.6 or Phase 14 autonomous execution MCP tools; Phases 13.1–13.3 execute via `@uiforge/core` (`ImplementationOrchestrator` / `UIForgeCoordinator.executeImplementationWorkflow`) with explicit approval scopes for disk writes.
- Keep `SYNTHETIC_DEMO` data fixtures visibly labeled and separate from confirmed backend persistence.

## 6. Good Examples
- Implementing a wire-transfer form with explicit beneficiary/amount labels, `inFlightRef` duplicate-submit mutex (while noting server idempotency is still required), error input preservation, and `role="alertdialog"` confirmation.
- Reporting automated checks green while explicitly leaving NVDA/VoiceOver manual review `PENDING`.

## 7. Bad Examples
- Writing a mock button that logs `"submitted"` to `console.log` and shows a green toast on HTTP 500.
- Hardcoding hex colors and `margin-left` across an RTL-capable workspace instead of semantic tokens and logical properties.

## 8. Validation Rules
- Every interactive control executes a real handler, targets the correct record ID, preserves unrelated state, and terminates pending states on failure.
- Contrast, focus visibility, `24×24px` AA targets, and `320px` reflow pass automated checks.
- Conceptual-only components remain tagged as unverified until exercised in a real browser.

## 9. Expected Outputs
- Implemented frontend changes scoped to approved plan, passing build/typecheck/test evidence, Contract 52–55 intelligence report, and pending manual-review instructions.

## 10. Related Skills
- `component-selection`
- `safe-refactoring`
- `accessibility-engineering`
- `visual-quality-audit`
