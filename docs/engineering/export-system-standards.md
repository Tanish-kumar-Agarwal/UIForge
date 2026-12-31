# UIForge Design System Export Standards (Phase 09.6)

Canonical contract: **Contract 43** (`uiforge.contract.design-system-export.v1`, `DesignSystemExportManifestSchema`, ID `EXP-<12 HEX>`).  
Owner package: `@uiforge/tokens` (ADR-002 Level 2 — pure TypeScript, zero new external dependencies).

## 1. Authoritative Single Source & Compilation Pipeline

`Validated artifacts (C38–C42) -> assembleCanonicalTokenGraph() -> Target emitters -> Target validators -> DesignSystemExportManifest + in-memory files + safe write plan`

1. **One canonical token graph:** `css`, `themes`, `tailwind-v4`/`tailwind-v3`, `dtcg-json`, and `typescript` all derive from the exact same `CanonicalDesignSystemGraph`. Never regenerate token values independently per format.
2. **Explicit precedence:** Specialized engines (`C39–C42`) supersede overlapping `C38` representative seed tokens via `mergeAndVerifyDesignSystemTokens()`. Un-superseded `C38` semantic color tokens inherit matching-polarity `C38` theme overrides so dark mode never leaves light-only fills behind. Duplicate IDs, conflicting domain paths, unresolved aliases, cycles, and CSS custom property name collisions fail export hard.
3. **Zero prohibited themes & zero-motion enforcement:** Prohibited `LIGHT`/`DARK` polarities are stripped from `:root`, `[data-theme]`, `@media (prefers-color-scheme)`, Tailwind `@custom-variant`, DTCG theme files, and TypeScript `themes`. Active `zeroMotionEnforced` blocks non-zero durations across CSS and canonical graphs.
4. **In-memory default & safe write planning:** `exportDesignSystem()` never mutates disk. Use `planSafeExportWrites()` to check path traversal (`..`, absolute, drive letters, backslashes), Windows reserved device basenames (`CON`, `PRN`, `AUX`, `NUL`, `COM1-9`, `LPT1-9`), trailing dots/spaces, case-insensitive filename collisions, symlink escapes, and existing-file collisions (`dryRun: true`).

## 2. Export Targets & Standards Interoperability

| Target | Artifact | Interoperability & Rules |
| :--- | :--- | :--- |
| CSS Custom Properties (`PH09.6-01`) | `tokens.css` | Deterministic sorted `:root` vars preserving `var()` semantic aliases, sRGB baseline + optional `@supports (color: oklch(...))`, fluid `clamp()`, responsive `@media` / `@container ... { [data-container-scope="..."] }`, native `steps()`/`linear()` easings, and `@media (prefers-reduced-motion: reduce)` with hard zero-motion CSS safety rules (`animation-duration`, `animation-delay`, `animation-iteration-count`, `transition-duration`, `transition-delay`, `scroll-behavior: auto`) when `zeroMotionEnforced` is active. Validated by balanced-brace/paren/injection lexer (`validateGeneratedCss`). |
| Theme Definitions (`PH09.6-05`) | `themes.css`, `themes/*.tokens.json` | Explicit `[data-theme="<id>"]` selectors rebinding both semantic tokens **and** dependent component aliases so nested `<div data-theme="dark">` subtrees recompute cleanly; `@media (prefers-color-scheme: dark)` emitted only when `systemPreferenceSupported && !prohibitedThemeModes.includes('DARK')`. |
| Tailwind (`PH09.6-02`) | `tailwind-theme.css` (v4) / `tailwind.uiforge.config.js` (v3) | Emitted **only** when Tailwind is detected or explicitly requested. Never overwrites existing configs without authorization; never emits obsolete v2 keys (`purge`, `variants`). Tailwind v4 uses **`@theme inline`** so utilities emit direct `var(--...)` references without freezing nested theme scoping; v3 emits an ESM/CommonJS-documented preset (`module.exports` when CommonJS). Maps utility namespaces (`--color-*`, `--font-*`, `--spacing-*`, `--radius-*`, `--shadow-*`, `--breakpoint-*`, `--ease-*`) to non-circular runtime `var(--...)` tokens. |
| DTCG 2025.10 JSON (`PH09.6-03`) | `design-tokens.tokens.json` | Community Group report (**not** a W3C Recommendation). Structured `{ colorSpace, components, alpha?, hex }`, `{ value, unit }`, composites, and aliases validated via `validateDtcgDocument(..., { mode: '2025.10' })`. Fluid scales, grid rules, containers, non-DTCG `steps()`/`linear()`, and provenance live exclusively in `$extensions['dev.uiforge']`. Zero invented `$theme` keys. |
| TypeScript (`PH09.6-04`) | `tokens.ts` | Zero-side-effect `as const` exports: `TokenPath`, `AuthorizedThemeId`, `cssVars`, `tokenRefs`, `resolvedTokens`, `themes`, `getCssVar()`. Escapes `\u2028`/`\u2029` and uses `JSON.stringify` to block code injection. Zero `any`. |

## 3. Dependency Decision & Limitations

- **Style Dictionary v5.8.0 (ADR-005):** Not currently installed in this zero-new-dependency milestone. Emitted DTCG 2025.10 JSON is formatted for native Style Dictionary v5 consumption; actual CLI execution remains deferred.
- **Tamper-evidence vs authentication:** `integrityHash` and `contentHash` are SHA-256 digests only, not cryptographic proof of user approval.
