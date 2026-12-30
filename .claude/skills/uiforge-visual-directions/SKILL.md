---
name: uiforge-visual-directions
description: "Use when reading, extending, comparing, composing hybrids from, or assessing compatibility with UIForge's 12 canonical visual directions (Phase 08.1, Contract 32). Enforces anti-stereotype guidance, epistemic tiers, WCAG 2.2 AA floors, and brownfield preservation."
---

# Visual Directions

`canonicalVisualDirectionRegistry` in `@uiforge/design-engine` owns UIForge's 12 canonical visual languages under Contract 32 (`uiforge.contract.visual-direction-profile.v1`).

## Rules

1. **Reuse, never duplicate.** Do not invent a second style dictionary, hardcoded prompt rubric, or copy-pasted hex/font template table. Query `canonicalVisualDirectionRegistry` (`list`, `get`, `query`, `compare`, `composeHybrid`, `assessCompatibility`).
2. **Keep languages adaptable.** Reject reductive stereotypes: luxury is not black+gold, minimalism is not empty whitespace, technical is not dark-mode-only, brutalism never breaks WCAG 2.2 AA.
3. **Separate epistemic tiers.** Every rule distinguishes `NORMATIVE_STANDARD`, `EVIDENCE_SUPPORTED_HEURISTIC`, `CONTEXTUAL_CONVENTION`, and `SUBJECTIVE_PREFERENCE`.
4. **Preserve brownfield identity & shared polarity.** Outside an explicit `REDESIGN`, `assessCompatibility()` marks matches `CONDITIONAL_BROWNFIELD` and attaches each direction's `identityPreservationRule`. Never overwrite existing brand tokens silently. Classify avoidances using `classifySegmentIntent()` from `polarity.ts` (never bare leading regexes) so trailing prohibitions (`"Brutalist prohibited."`) are honored, and exclude generic stems (`data`, `consumer`, `business`) from fuzzy stem matching.
5. **Respect anti-generic context.** Discourage generic card-grid walls and gratuitous gradients without banning legitimate uniform product grids, pricing tables, or ruled data ledgers.
6. **Verify Phase 05 IDs.** Every `EVID-*`, `ANTI-*`, and `PATT-*` reference must exist in `research/phase-05/`. Zero fabricated citations.
7. **Extend safely.** Call `canonicalVisualDirectionRegistry.clone().register(customProfile)` rather than mutating canonical entries. Custom profiles must pass Contract 32 validation, unique ID/slug checks, valid hybrid links, and include a `NORMATIVE_STANDARD` claim.

## Phase 08.1 boundary

`assessCompatibility()` evaluates candidate fit read-only against a Phase 07 `ProductSpecification` (and optional Phase 06 `ProjectAnalysisResult`). It does not auto-pick a final design winner or compile DTCG tokens.

**Sources:** [visual direction standards](../../../docs/engineering/visual-direction-standards.md), [ADR-005](../../../docs/architecture/ADR-005-design-knowledge-format.md), [ADR-011](../../../docs/architecture/ADR-011-versioning.md).
