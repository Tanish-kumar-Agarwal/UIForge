---
name: uiforge-component-registry
description: "Use when adding, querying, validating, or extending canonical UIForge component taxonomy descriptors, composition relationships, Phase 02.5 external references, or Phase 06/09 component registry bridges (Phase 10.1+)."
---

# Component Registry & Taxonomy

`@uiforge/component-registry` (Level 2 Engine, zero external deps) owns the 16-category component taxonomy, Contract 45 descriptors (`CMP-<PREFIX>-<SLUG>`), composition DAG resolver, deterministic query engine, and Phase 02.4/02.5 supply-chain quarantine.

## Decision Workflow

1. **Preserve the 16 canonical categories:** `navigation` (`NAV`), `hero` (`HERO`), `forms` (`FORM`), `tables` (`TBL`), `charts` (`CHRT`), `cards` (`CARD`), `pricing` (`PRIC`), `testimonials` (`TEST`), `dashboards` (`DASH`), `authentication` (`AUTH`), `ecommerce` (`ECOM`), `footers` (`FOOT`), `modals` (`MODL`), `overlays` (`OVRL`), `data-display` (`DATA`), `interactive` (`INT`). Match ID prefix to `primaryCategory`.
2. **Compose instead of duplicating:** Express multi-domain components via `secondaryCategories` and acyclic `compositionRelations` (e.g., modal auth composes `CMP-MODL-FORM-DIALOG` + `CMP-AUTH-SIGN-IN`). Never clone a component 12 times per visual direction, and never turn stylistic preferences into hard `compatibleVisualDirections` exclusions — use optional `recommendedVisualDirections` for contextual defaults while keeping functional patterns adaptable via tokens.
3. **Separate metadata from executable code:** Canonical entries remain `UIFORGE_DESCRIPTOR` / `STATIC_METADATA_VERIFIED`. Only verified AST-discovered files or actual source files with a safe relative `sourceProvenance.implementationPath` may declare `VERIFIED_PROJECT_COMPONENT` or `LOCAL_IMPLEMENTATION`.
4. **Enforce Phase 02.5 fail-closed governance:** Record `installedInWorkspace: false` on external references. Block Tier 5 candidates (`OS-COMP-15`, `OS-MKT-08`, `OS-DASH-08`, `OS-ANIM-08`, `OS-D2C-08`, `OS-VREG-04`, `OS-VREG-05`) across `candidateId`, `sourceRegistryId`, `repositoryUrl`, `externalReferenceIds`, and `runtimeDependencies` via `findBlockedExternalMatch()`. Never claim MIT on ISC (`OS-ICON-01`) or Apache-2.0 (`OS-COMP-03`) entries.
5. **Bind real Phase 09 tokens & WCAG honesty:** Use real exported Phase 09 `C38–C42` semantic/component token paths across all 10 dimensions (`noHardcodedValues: true`) — raw hex/func literals and standalone unit segments fail validation, while hyphenated slugs (`s500`, `measure-2rem`) pass. Align with `@uiforge/tokens` via `checkTokenDependencies()` (never import `@uiforge/tokens` directly inside `@uiforge/component-registry`). Keep accessibility guidance component-specific, distinguish WCAG 2.2 AA (`SC 2.5.8` 24×24px) from APG patterns and AAA/policy (`44×44px`), and always populate `requiresRuntimeVerification`.
6. **Prevent unsafe metadata, bad edges & mutation:** Run `validateComponentDescriptor()` / `validateRegistryIntegrity()` on untrusted descriptors (blocks `__proto__`/`constructor`/`prototype`, path traversal, Windows reserved names, duplicate IDs/semantic entries, duplicate or contradictory composition relations, broken refs, and cycles). Queries use word-boundary token matching for `<=3` char terms with attribute-tagged `matchReasons[]`. Extend via `registry.extend(...)` — never mutate frozen canonical entries.

## Extension & Verification

- Add a descriptor to the matching `src/components/<category>/index.ts` via `defineDescriptor()` with genuine Phase 05 `EVID-*`/`ANTI-*` IDs only.
- Run `pnpm vitest run packages/component-registry`, `pnpm test:boundaries`, `pnpm test:skills`, and `pnpm typecheck`.
- Static registry checks never prove runtime keyboard traps, rendered contrast, screen-reader announcements, or live focus behavior.

**Sources:** [Component Registry Standards](../../../docs/engineering/component-registry-standards.md), [ADR-002](../../../docs/architecture/ADR-002-package-boundaries.md), [ADR-006](../../../docs/architecture/ADR-006-component-registry.md).
