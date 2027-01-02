---
name: existing-project-audit
version: "1.0.0"
description: "Inspect an existing frontend codebase read-only for framework, routes, styling, tokens, components, and brownfield constraints before proposing changes."
stages: ["preflight", "discovery", "audit"]
tools: ["scan_project", "analyze_requirements"]
related: ["safe-refactoring", "design-intelligence", "component-selection"]
---

# Existing Project Audit

## 1. Purpose
Understand an existing repository's architecture, routing, styling systems, component census, and design constraints strictly read-only before planning any edit. Does not modify project files or recommend disruptive framework migrations without evidence.

## 2. Activation Conditions
Activate whenever working on a brownfield codebase, adding a page/feature to an existing app, or reconciling conflicting design tokens and routes.

## 3. Required Inputs
- Authorized project root path.
- Specific user task goal and any routes/tokens/components to preserve.
- Read-only repository access within workspace boundaries.

## 4. Workflow
1. Call `scan_project` with the authorized `rootPath` (never modifies files).
2. Review detected framework, router, styling stack, existing components, and route hierarchy.
3. Pass the analysis context into `analyze_requirements` so brownfield preservation constraints stay bound to every downstream decision.
4. Surface missing data, ignored private paths, or symlink boundaries honestly.

## 5. Constraints
- Read-only by default — never write, format, install, or delete files during an audit.
- Never leak secrets, `.env` values, credentials, or unrelated private directories into context outputs.
- Never automatically recommend breaking migrations (e.g., Tailwind v3 → v4) unless justified by explicit project evidence.

## 6. Good Examples
- Running `scan_project` before proposing a new reporting route, preserving existing `/` navigation and reusing the detected design-token CSS variables.
- Reporting AST/heuristic accessibility signals as signals, never as compliance claims.

## 7. Bad Examples
- Generating a fresh standalone template that ignores an existing Next.js App Router layout and brand palette.
- Printing API keys or local `.env` contents inside an audit summary.

## 8. Validation Rules
- Working tree remains completely unmodified after `scan_project`.
- Output matches canonical project-analysis contract with provenance metadata.
- Out-of-root path traversal and symlinks are blocked fail-closed.
- Feed verified Phase 06 analysis into Phase 13 `ImplementationPlan` (`existingArchitecture`); never classify an existing project as greenfield merely because a preferred framework is absent.

## 9. Expected Outputs
- Read-only project intelligence snapshot, brownfield preservation inventory, identified conflicts, and scoped remediation options.

## 10. Related Skills
- `safe-refactoring`
- `design-intelligence`
- `component-selection`
- `frontend-implementation`
