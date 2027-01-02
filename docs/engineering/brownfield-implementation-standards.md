# Brownfield Implementation Standards (Phase 13.3)

**Status:** Active (Phases 13.1–13.3 only)  
**Owner:** `@uiforge/core` (`packages/core/src/implementation/brownfield-executor.ts`, `security-fs.ts`)

## Non-Negotiable Preservation Principles

1. **Preserve architecture (`PH13.3-01`):** Retain existing framework, router, styling stack, and directory layout. Never scaffold a replacement application over an existing project. Framework migrations require explicit approval and appear only as proposals.
2. **Reuse existing components (`PH13.3-02`):** Evaluate existing callers, props, and variants. Reject duplicate scaffolding such as `NewButton2`, `UpdatedCard`, `NewInput`, or `CustomModalReplacement`.
3. **Avoid unnecessary dependencies (`PH13.3-03`):** Preserve `package.json` and lockfiles unless explicitly authorized; prefer native platform capabilities and already-installed packages.
4. **Reuse existing tokens (`PH13.3-04`):** Map onto existing CSS custom properties before proposing narrow semantic aliases.
5. **Preserve business logic (`PH13.3-05`):** Treat API clients, calculations, auth UI, route guards, and validation rules as protected. Never replace real services with synthetic demo state inside consumer code.
6. **Minimize changes (`PH13.3-06`):** Produce deterministic minimal-hunk unified diffs with zero unrelated formatting churn.
7. **Reviewable patches (`PH13.3-07`):** Emit `ImplementationPatchSet` (Contract 67) supporting `PREVIEW_ONLY` zero-write execution before applying.
8. **Protected paths:** `.env*`, secrets, lockfiles, migrations, auth/security config, `.github/workflows/**`, `.claude/**`, `AGENTS.md`, `GEMINI.md`, `CLAUDE.md`, and uncommitted user-modified files are blocked unless explicitly authorized.

## Approval & Safety Preconditions

- Every `APPLY` execution requires an explicit `ImplementationApprovalScope` bound to exact `planHash` and `authorizedPaths`.
- `MODIFY`, `RENAME`, and `DELETE` require matching `expectedBaseHash` preconditions; stale hashes fail before any file is touched.
- `DELETE` additionally requires `allowDelete: true`.
- Public API breaks on shared components require explicit approval and caller-wide regression verification.
