---
name: uiforge-component-registry
description: "Use when adding, enriching, querying, discovering, validating, or extending UIForge component taxonomy descriptors, 17-dimension metadata profiles, 7-stage discovery queries, Phase 02.5 external references, or Phase 06/09 bridges (Phase 10.1–10.3)."
---

# Component Registry, Metadata & Discovery

`@uiforge/component-registry` (Level 2 Engine, zero external deps) owns the 16-category component taxonomy (Contract 45, `CMP-<PREFIX>-<SLUG>`), 17-dimension intelligent metadata profiles (Contract 46), 7-stage context-aware discovery engine, composition DAG resolver, and Phase 02.4/02.5 supply-chain quarantine.

## Decision Workflow

1. **Preserve the 16 canonical categories & DAG:** Match `CMP-<PREFIX>-<SLUG>` to `primaryCategory`. Compose cross-domain features via `secondaryCategories` and acyclic `compositionRelations`. Keep stylistic fit inside `recommendedVisualDirections` (never hard-exclude functional patterns).
2. **Enrich all 17 metadata dimensions honestly (Contract 46):** Provide bespoke `src/metadata/` profiles (`identity`, `naming`, `functionalClassifications`, `sourceRecord`, `sourceVersion`, `licensing`, `frameworkCompatibility`, `dependencyProfile`, `stylingRequirements`, `props`, `variantDimensions`, `responsive`, `accessibilityStatus`, `complexity`, `visualPreview`, `usageExamples`, `compatibilityConstraints`). Never claim `executableCodeShipped: true`, `VERIFIED_IMPLEMENTATION`, `VERIFIED_EXECUTABLE`, `runtimeVerified: true`, or `VERIFIED_LOCAL` screenshots without real verified source/assets.
3. **Enforce Phase 02.5 final scorecard precedence:** `candidate-selection-scorecard.json` overrides draft/legacy `packages.json` (which contains placeholder `"latest-stable"` / `"^1.0.0"` versions and 5 legacy `PKG-*` name mismatches). Surface `OS-DASH-05` as `RESTRICTED_OPTIONAL`. Block all 7 Tier 5 candidates across `candidateId`, `sourceRegistryId`, `repositoryUrl`, `externalReferenceIds`, `runtimeDependencies`, `sourceRecord.sourceReferences`, and `dependencyProfile`; quarantined discovery queries short-circuit to `NO_COMPATIBLE_COMPONENTS` with `queryWarnings[]`.
4. **Bind real Phase 09 tokens & C38 seed transparency:** Use verified `C38–C42` paths (`noHardcodedValues: true`) and list any of the 4 C38-seeded tokens (`semantic.elevation.card`, `semantic.radius.control`, `semantic.sizing.control-height`, `semantic.sizing.measure`) in `stylingRequirements.baseArchitectureSeedRoles`. Never import `@uiforge/tokens` directly.
5. **Run the 7-stage discovery pipeline (`registry.discover()`):** Keep legacy `registry.query()` intact. Enforce hard constraints before normalized relevance scoring (active dimensions only; prose hits weighted low; multi-token explicit queries require phrase hit or full coverage; ASCII ID tie-break). Word-boundary guard exact-matches `<=3` char terms and ambiguous roots (`car`, `form`, `nav`, `tab`, `bar`, `box`, `row`, `api`, `key`, `tag`, `tip`). Structured fields always override `parseNaturalLanguageQuery()`; strip `"keyboard navigation"` before category detection; handle post-nominal prohibitions (`"carousels are prohibited"`), framework exclusions (`"without React"`, `"neither React nor Vue"`), and negated prohibitions (`"do not exclude carousels"`, `"animation is not required"`). Never silently relax hard constraints (`requiresUserApproval: true`), and report conventional fixed-denominator `Precision@5` separately from achievable/returned precision.
6. **Guard untrusted metadata & preview paths:** Validate via `validateComponentDescriptor()` / `validateRegistryIntegrity()` (blocks prototype pollution, path traversal, Windows reserved names, media-type mismatches, fabricated pinned versions, `STATIC` event callbacks, XSS/script snippets in examples, duplicate/contradictory props/relations/constraints, and cycles). Extend via `registry.extend(...)`.

## Verification

- Run `pnpm vitest run packages/component-registry`, `pnpm test:boundaries`, `pnpm test:skills`, and `pnpm typecheck`.
- Static metadata and local benchmark scores never prove runtime accessibility, screenshot authenticity, or global rankings.
- For Phase 10.4 slot ranking, see **uiforge-component-ranking**. For Phase 10.5 global page composition and `CDR-*` records, see **uiforge-component-composition**. For Phase 10.6 managed ingestion/caching/updates, see **uiforge-registry-management**. For Phase 10.7 six-gate verification, see **uiforge-component-verification**.

**Sources:** [Component Registry Standards](../../../docs/engineering/component-registry-standards.md), [Component Metadata Standards](../../../docs/engineering/component-metadata-standards.md), [Component Discovery Standards](../../../docs/engineering/component-discovery-standards.md), [ADR-002](../../../docs/architecture/ADR-002-package-boundaries.md), [ADR-006](../../../docs/architecture/ADR-006-component-registry.md).
