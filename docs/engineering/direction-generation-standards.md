# Visual Direction Generation Standards

**Status:** Canonical (Phase 08.3)  
**Contract:** `uiforge.contract.visual-direction-candidates.v1` (`https://schemas.uiforge.dev/v1/visual-direction-candidates.json`)  
**Owner Package:** `@uiforge/design-engine` (Level 3 per [ADR-002](../architecture/ADR-002-package-boundaries.md))  
**Versioning:** Additive v1 contract evolution per [ADR-011](../architecture/ADR-011-versioning.md) and knowledge representation per [ADR-005](../architecture/ADR-005-design-knowledge-format.md).

---

## 1. Purpose & Phase Boundary

UIForge Phase 08.3 synthesizes multiple **unranked, context-aware, structurally differentiated visual direction candidates** (targeting 3 viable alternatives by default where project constraints allow) before any final selection, token compilation, or UI code generation occurs.

- **Entry point:** `generateVisualDirectionCandidates(spec, { projectAnalysis, designContext, registry, targetCandidateCount, allowHybrids })` (also exposed via `RequirementIntelligenceEngine`).
- **Inputs:** Validated Contract 31 `ProductSpecification`, optional Contract 29 `ProjectAnalysisResult`, optional pre-computed Contract 33 `DesignContext` (rejected if `productName` or `sourceSpecificationRevision` mismatches `spec`), and optional isolated `VisualDirectionRegistry`.
- **In scope (Phase 08.3):** Hard constraint gating, honest `NO_VIABLE_CANDIDATES` / `INSUFFICIENT_CONTEXT` / `LIMITED_VIABLE_CANDIDATES` reporting, structural diversity maximization, bounded `COMPATIBLE` hybrid composition, all 9 actionable strategy dimensions, pairwise structural differentiation, and complete Phase 05 / 07 / 08.1 / 08.2 traceability.
- **Out of scope (deferred to later Phase 08 subphases):** Candidate ranking, winner selection, DTCG token compilation, hex palette generation, CSS emission, or component restyling.

---

## 2. The Nine Mandatory Candidate Strategy Dimensions

Every generated candidate contains explicit `whatToDo`, `whyItSuitsProject`, `governingConstraints`, `factStatus`, `epistemicTier`, and verified `evidenceIds` across all nine dimensions:

| # | Strategy Dimension | Core Grounding |
| :--- | :--- | :--- |
| 1 | `designPhilosophy` | Creative intent, brand expression (held neutral when brand is `UNKNOWN`), emotional character, audience suitability, contextual rationale |
| 2 | `layoutStrategy` | Composition, grid, alignment, spatial density/whitespace axes, container queries (`EVID-LAY-001`), confirmed route structures |
| 3 | `typographyStrategy` | Hierarchy, brownfield font preservation, measure (`45–75ch`, `EVID-TYP-001`), leading (`EVID-TYP-002`), tabular numerals for data/fintech (`EVID-DOM-001`) |
| 4 | `colorStrategy` | Semantic role relationships, contrast floors (`4.5:1` / `3:1`, `EVID-A11Y-001`, `EVID-A11Y-002`), OKLCH guidance (`EVID-COL-001`), zero invented hex palettes |
| 5 | `componentStrategy` | Native controls (`EVID-A11Y-005`), brownfield design-system/icon reuse, active required interaction states, form error summary (`EVID-SYS-004`), empty states (`EVID-SYS-005`), payment commit guard (`EVID-DOM-002`) |
| 6 | `motionStrategy` | Functional transitions, motion restraint axis, compositor-only animation, asymmetric easing heuristic (`EVID-SYS-006`), `prefers-reduced-motion` (WCAG 2.2 SC 2.3.3 AAA heuristic) |
| 7 | `contentHierarchy` | Primary outcome focus, scannability reading order (`EVID-HCI-001`, `EVID-HCI-004`), cognitive chunking (`EVID-HCI-002`), progressive disclosure |
| 8 | `responsiveBehavior` | Container reflow, drawer/nav adaptation matching workflow depth, `24×24 CSS px` AA floor (`SC 2.5.8`, `EVID-A11Y-003`), `44×44px` coarse-touch recommendation (`SC 2.5.5` AAA, `EVID-SYS-003`) |
| 9 | `risksAndTradeOffs` | Anti-stereotype usability risks, implementation complexity, accessibility conflict guardrails, brand/hybrid trade-offs, unresolved uncertainties, concrete mitigations |

---

## 3. Non-Negotiable Quality Invariants

1. **Tamper-Proof Context Verification:** Pre-computed Contract 33 `DesignContext` inputs are verified against the deterministically recomputed context for `spec` + `projectAnalysis`; any drift (conflicts, exclusions, avoidances, revision, name, or identity) throws `ERR-VALIDATION-SCHEMA_MISMATCH`.
2. **Zero Unsuitable Filler & Honest Unknown Domains:** Only `SUITABLE` and `CONDITIONAL_BROWNFIELD` directions enter the primary viable pool. When an unclassified (`unknown`) domain carries genuine product context and zero constraint violations, neutral constraint-preserving directions may be surfaced provisionally as `LIMITED_VIABLE_CANDIDATES` (`confidence: LOW`). Fewer viable directions than `targetCandidateCount` yield `LIMITED_VIABLE_CANDIDATES`; `CRITICAL` conflicts or zero viable directions yield `NO_VIABLE_CANDIDATES` (`candidates: []`).
3. **Honest Empty/Failed Context Handling:** `FAILED` or `0`-file brownfield scans and completely context-starved specs return `INSUFFICIENT_CONTEXT` with `candidates: []`.
4. **True Structural Differentiation:** Greedy max-min distance over the 9 ordinal Phase 08.1 axes plus `contentScannabilityFocus` diversity differentiates composition, hierarchy, density, interaction, and visual philosophy — never just colors or fonts. `normalizedAxisDistance` is strictly a structural separation metric, **never** an aesthetic quality score.
5. **Bounded Coherent Hybrids Only:** Hybrid candidates require a viable secondary partner in `compatibleHybrids`, `compatibilityStatus === 'COMPATIBLE'`, `secondaryWeight` in `[0.1, 0.45]`, `>= 0.16` normalized separation, theme-mode intersection excluding avoided themes, and scoped secondary notes inside `layoutStrategy`, `typographyStrategy`, and `componentStrategy`.
6. **Complete Intent & Motion Preservation:** Never truncate explicit avoidances/exclusions or unresolved dependencies. Explicit prohibitions against animation/motion override `motionStrategy` to static `0ms` state changes. Never invent hex codes in palette fields, KPI targets, or demographics; prefix brownfield approval items with `"Obtain explicit user approval before: ..."`.
7. **Verified Provenance & Epistemic Calibration:** Every `EVID-*`, `ANTI-*`, and `PATT-*` identifier must resolve to canonical entries under `research/phase-05/`. Composite blocks blending normative AA criteria with technical guidance/heuristics are labeled `EVIDENCE_SUPPORTED_HEURISTIC` while stating normative floors explicitly.
8. **Deterministic & Deeply Immutable:** Identical inputs yield byte-for-byte identical JSON (`VDC-01`..`VDC-0N`) and deeply frozen objects.
