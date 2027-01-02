---
name: safe-refactoring
version: "1.0.0"
description: "Plan bounded, behavior-preserving frontend refactors with explicit authorization, conflict checks, and rollback safety for protected files."
stages: ["planning", "implementation", "verification"]
tools: ["scan_project", "build_ux_architecture", "evaluate_ux_intelligence"]
related: ["existing-project-audit", "frontend-implementation", "accessibility-engineering"]
---

# Safe Refactoring

## 1. Purpose
Decompose requested improvements into minimal, reversible, behavior-preserving edits while protecting unrelated user work, existing public contracts, and approved design identity. Does not authorize unapproved destructive file rewrites.

## 2. Activation Conditions
Activate when cleaning up existing UI code, migrating inconsistent tokens/styles incrementally, fixing defects in legacy components, or resolving ownership conflicts.

## 3. Required Inputs
- Read-only audit from `scan_project`.
- Explicit scope boundary and list of protected/user-modified files.
- Relevant regression tests or behavioral verification targets.

## 4. Workflow
1. Capture baseline state (existing tests, typecheck, and file hashes for protected paths).
2. Plan the smallest change set affecting only target modules — never opportunistically reformat unrelated code.
3. Request explicit authorization before modifying user-owned, conflicting, or cross-package contract files.
4. Verify unchanged behavior and re-run `evaluate_ux_intelligence` where interaction or accessibility paths changed.

## 5. Constraints
- Never silently overwrite user-modified artifacts or delete existing config sections.
- Never disable tests, weaken assertions, or suppress lint rules to force green checks.
- Preserve existing public APIs and additive v1 contract compatibility.
- Use `PREVIEW_ONLY` diffs, `expectedBaseHash` preconditions, protected-file policies (`.env*`, lockfiles, instruction files, user edits), `.uiforge/wal/` pre-image backups, and observed-disk `ImplementationChangeManifest` reconciliation when applying patches via `@uiforge/core`.
- Refuse rollback overwrites on files modified by the user after application; report `ROLLBACK_PARTIAL` explicitly.

## 6. Good Examples
- Extracting a duplicate button style into a semantic token alias while leaving unrelated typography files byte-for-byte untouched and backing up the original config.
- Halting before replacing a conflicting user-owned rule block and reporting explicit resolution options.

## 7. Bad Examples
- Running a blanket rewrite across 40 unrelated files to fix one contrast token bug.
- Silently dropping unknown user JSON/TOML settings during a configuration update.

## 8. Validation Rules
- Every modified file maps directly to the requested defect or refactor scope.
- Pre-existing unrelated modifications retain identical SHA-256 hashes.
- Partial failures surface clear rollback/recovery guidance.

## 9. Expected Outputs
- Minimal diff plan, conflict/authorization checkpoints, verified post-edit test status, and rollback notes.

## 10. Related Skills
- `existing-project-audit`
- `frontend-implementation`
- `component-selection`
- `accessibility-engineering`
