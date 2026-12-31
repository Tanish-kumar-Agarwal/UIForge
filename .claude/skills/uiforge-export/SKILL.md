---
name: uiforge-export
description: "Use when exporting validated design systems (Contracts 38-42) to CSS custom properties, Tailwind v4/v3, DTCG 2025.10 JSON, TypeScript token objects, or theme definitions, or verifying safe export manifests and write plans (Phase 09.6+)."
---

# Design System Export

`exportDesignSystem()` in `@uiforge/tokens` (Level 2) builds **one authoritative canonical token graph** (`assembleCanonicalTokenGraph`) from Contracts 38–42 and emits all authorized targets with a tamper-evident Contract 43 manifest (`EXP-<12 HEX>`). It performs zero disk writes.

## Decision Workflow

1. **Assemble once — never regenerate per target:** Run `assembleCanonicalTokenGraph()` first so `C39–C42` supersede overlapping `C38` seed paths via `mergeAndVerifyDesignSystemTokens()`. Inherit matching-polarity `C38` theme overrides for any un-superseded `C38` semantic color paths (e.g., `semantic.surface.card`, `semantic.action.primary`) so dark mode never renders light card fills under light text. Abort on duplicate IDs, conflicting domain paths, CSS var name collisions, unresolved aliases, cycles, or ineligible/tampered/stale DDR & upstream artifacts.
2. **Enforce theme & motion bans across every target:** Prohibited `LIGHT`/`DARK` polarities must not appear in `tokens.css`, `themes.css`, `@media (prefers-color-scheme)`, Tailwind `@custom-variant`/`darkMode`, standalone DTCG `themes/*.tokens.json`, or `tokens.ts`. Active `zeroMotionEnforced` must yield `0ms` durations everywhere.
3. **Preserve standards boundaries honestly:**
   - Emit DTCG 2025.10 JSON (**Community Group report**, not W3C Recommendation) validated with `validateDtcgDocument(..., { mode: '2025.10' })`. Never invent `$theme` keys; put `clamp()`, `steps()`, `linear()`, grid rules, and provenance in `$extensions['dev.uiforge']`.
   - Emit native `steps()` and `linear(...)` expressions in `tokens.css` — never silently flatten them to `linear`.
   - Emit sRGB `#rrggbb` baseline before optional `@supports (color: oklch(...))` overrides.
4. **Emit Tailwind conditionally & non-destructively:** Generate `tailwind-theme.css` (v4 **`@theme inline`** with non-circular `var(--semantic-*)` refs so nested `[data-theme]` scopes resolve dynamically) or `tailwind.uiforge.config.js` (v3 `theme.extend`, no v2 keys; notes ESM vs CommonJS) **only** when Tailwind is detected or explicitly requested. Never overwrite existing configs without authorization.
5. **Prevent injection, cascade bugs & traversal:** Rebind component aliases inside `[data-theme]` scopes, target `[data-container-scope="<name>"]` (never `:root`) inside `@container`, and emit hard CSS zero-motion safety (`animation-duration`, `delay`, `iteration-count`, `scroll-behavior: auto`). Escape TS literals via `JSON.stringify` + `\u2028`/`\u2029`. Validate generated CSS with `validateGeneratedCss()`. Always call `planSafeExportWrites()` (dry-run default) to reject `..`, Windows reserved basenames (`CON`/`NUL`/`AUX`/`COM*`/`LPT*`), case-insensitive collisions, symlinks, and overwrites.
6. **Verify deferred boundaries:** Style Dictionary v5.8.0 CLI and Playwright browser verification are not installed in this milestone; DTCG JSON is formatted for native Style Dictionary v5 consumption. Never claim cryptographic approval from SHA-256 hashes.

## Verify

1. Run `pnpm vitest run packages/tokens/tests/export-consistency.test.ts`.
2. Confirm `pnpm test:boundaries`, `pnpm test:skills`, and `pnpm test` pass cleanly.

**Sources:** [Export System Standards](../../../docs/engineering/export-system-standards.md), [Design Token Standards](../../../docs/engineering/design-token-standards.md), [ADR-005](../../../docs/architecture/ADR-005-design-knowledge-format.md).
