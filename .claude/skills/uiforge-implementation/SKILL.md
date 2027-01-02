---
name: uiforge-implementation
description: "Use when building, extending, auditing, or executing Phase 13.1-13.3 frontend implementation planning, greenfield React 19 generation, brownfield structured patching, WAL rollback, change manifests, or implementation verification."
---

# Implementation orchestration (Phases 13.1–13.3)

`packages/core/src/implementation/` realizes upstream Phase 06–11 intelligence through Contracts 63–71 (`@uiforge/contracts`) without duplicating existing engines or introducing new packages.

## Strict scope boundary

- Authorized scope is **Phases 13.1, 13.2, and 13.3 only**. Phases 13.4–13.6 and Phase 14 are not started.
- Do not claim the entirety of Phase 13 is complete.
- Never promote `PREVIEW_ONLY`, `SYNTHETIC_DEMO`, or `IMPLEMENTED_UNVERIFIED` artifacts to production-ready status.

## Key invariants

1. **Pure planning (`planner.ts`):** Zero disk writes; emits all 12 mandatory sections with deterministic `planHash` (tamper/drift checksum only, not human authentication). Blocks stale `DesignDecisionRecord`, stale Phase 09 token exports, duplicate/invalid/unreachable routes, blocked licenses, unauthorized dependencies, and protected-file edits.
2. **Framework honesty (`framework-capabilities.ts`):** Only `react-esbuild` is `BROWSER_VERIFIED` inside this repository (via pinned `react@19.2.0`, `esbuild@0.28.2`, `playwright@1.50.1`). Do not claim runtime support for Next.js, Vue, SvelteKit, or Angular.
3. **Greenfield (`greenfield-executor.ts`):** Emits distinct, runnable apps (`EDITORIAL_WEBSITE`, `OPERATIONAL_DASHBOARD`, `TRANSACTIONAL_WORKFLOW`, `DOCUMENTATION_SITE`) using History API routing, CSS custom properties (consuming Phase 09 `tokens.css`/`themes.css` when provided), logical RTL properties, reduced/zero-motion enforcement, accessible dialogs/forms, and explicitly labeled `SYNTHETIC_DEMO` fixtures.
4. **Brownfield (`brownfield-executor.ts` & `security-fs.ts`):** Reuses existing components and tokens, rejects `NewButton2`/`UpdatedCard` duplication, protects business logic and `.env`/lockfiles/instruction files/user edits, requires explicit `ImplementationApprovalScope` for `APPLY`, uses `.uiforge/wal/` byte-exact backups, refuses to overwrite post-apply user edits on rollback, and reconciles observed disk hashes via `ImplementationChangeManifest`.
5. **Verification (`verification.ts`):** Runs real `@uiforge/tokens` consistency validation, enforces source-to-render `sourceRevisionHash` bindings, evaluates 10 independent readiness dimensions with non-compensable blockers, and preserves `MANUAL_REVIEW_PENDING` (Phase 11) and `RUNTIME_VERIFICATION_PENDING` (Phase 12).

## Verify

- Build first: `pnpm build`
- Core unit + browser tests: `UIFORGE_REQUIRE_BROWSER=1` runs `packages/core/tests/implementation-browser-e2e.test.ts` inside the CI `browser-verify` lane (never silently skip when required).
- Check boundaries (`pnpm test:boundaries`), licenses (`pnpm test:licenses`), and skills (`pnpm test:skills`).

**Sources:** [implementation planning standards](../../../docs/engineering/implementation-planning-standards.md), [frontend implementation standards](../../../docs/engineering/frontend-implementation-standards.md), [greenfield implementation standards](../../../docs/engineering/greenfield-implementation-standards.md), [brownfield implementation standards](../../../docs/engineering/brownfield-implementation-standards.md), [change manifest standards](../../../docs/engineering/implementation-change-manifest-standards.md).
