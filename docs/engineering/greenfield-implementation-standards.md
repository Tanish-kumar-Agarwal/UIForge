# Greenfield Implementation Standards (Phase 13.2)

**Status:** Active (Phases 13.1–13.3 only)  
**Owner:** `@uiforge/core` (`packages/core/src/implementation/greenfield-executor.ts`)

## Purpose & Archetype Differentiation

Greenfield implementation generates real, runnable React 19 + TypeScript + CSS-custom-properties applications directly from `ImplementationPlan` (`PH13.2-01`–`10`). Compositions adapt to product posture, visual direction, density, theme, text direction, motion mode, and content volume rather than stamping one universal marketing template:

- `EDITORIAL_WEBSITE`: Reading-led `65ch` measure, article index with topic filter, parameterized `/articles/:slug`, calm hierarchy, and validated inquiry form.
- `OPERATIONAL_DASHBOARD`: Compact tabular workspace with KPI summary, live search/filter/sort, accessible detail dialog (`Escape` + focus return), simulated failure alert, and retry recovery.
- `TRANSACTIONAL_WORKFLOW`: Three-step validated request wizard, accessible error summary, `aria-busy` duplicate-submit guard, deterministic failure simulation, input-preserving retry, confirmation receipt, and session history.
- `DOCUMENTATION_SITE`: Two-column reference layout with sidebar navigation and parameterized `/reference/:topic`.

## Mandatory Runtime Guarantees

- **Real History API routing:** Zero `href="#"` placeholders; active `aria-current="page"`; back/forward `popstate` support; explicit not-found view.
- **Design-token integration:** Imports authoritative Phase 09 `tokens.css` / `themes.css` when supplied and strictly consumes `var(--...)` semantic roles with CSS logical properties (`margin-inline`, `inset-inline-start`, `border-block-end`).
- **Explicit data honesty:** Demo fixtures live in `src/data/demo-data.ts` labeled `SYNTHETIC_DEMO`; UI displays a clear note that no real backend persistence or external transactions occur.
- **Accessibility & motion:** Single `<h1>` per route, skip link, persistent `<label htmlFor>`, visible `:focus-visible`, `>=44px` interactive targets, `prefers-reduced-motion: reduce`, and explicit `0ms` duration when `ZERO_MOTION` is selected.
- **Verification:** Actual `esbuild` bundle + `tsc --noEmit` + real Chromium (`playwright@1.50.1`) + `@axe-core/playwright` + desktop/mobile PNG screenshots bound to `sourceRevisionHash`.
