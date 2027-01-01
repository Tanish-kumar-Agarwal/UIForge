# Component Ranking Engine Standards (Phase 10.4)

Canonical contract: **Contract 47** (`uiforge.contract.component-ranking.v1`, `RankingSlotRequestSchema`, `ComponentRankingResultSchema`, `MultiSlotRankingResultSchema`, ID `RNK-<12 HEX>`).  
Owner package: `@uiforge/component-registry` ([ADR-002](../architecture/ADR-002-package-boundaries.md) Level 2 Engine; pure contract DTOs, zero cross-engine imports, zero external dependencies).

## 1. Eight Mandatory Ranking Criteria & Default Weights

Every eligible candidate is evaluated independently across all **eight** criteria (`0–10` bounded heuristics, `isHeuristic: true`) with explicit `applicability`, `score`, `effectiveWeight`, `weightedContribution`, `confidence`, `verificationStatus`, `evidence[]`, `positiveFactors[]`, `negativeFactors[]`, `missingEvidence[]`, `relevantConstraints[]`, and `rationale`:

| Criterion | Default Weight | Primary Signals |
| :--- | :---: | :--- |
| `functionalSuitability` | `25%` | Primary vs secondary category alignment, `slotRole` lexical + `name` hits, capability coverage, destructive-context safeguard, data-heavy/volume fit, bounded discovery signal |
| `designCompatibility` | `15%` | Phase 08 `recommendedVisualDirections` rank precedence, style tags, density, theme, motion restraint, Phase 09 `C38–C42` token-role alignment & seed disclosure |
| `technicalCompatibility` | `15%` | Framework portability, server/client suitability, styling system compatibility, brownfield existing-component reuse, interaction complexity |
| `accessibility` | `15%` | Static WCAG/APG capability coverage, normative criteria count, known issues, honest `runtimeVerified` cap (static descriptors never receive `10/10`) |
| `responsiveness` | `10%` | Narrow container adaptation, reflow strategy, touch ergonomics, container queries, RTL logical properties |
| `customization` | `8%` | Token adaptability (`noHardcodedValues`), C38 seed dependency count, variant dimension breadth, theme/density flexibility, Tailwind coupling, prop configurability, required-child coupling |
| `dependencyCost` | `7%` | Zero-dep advantage, already-installed reuse, optional vs required install approval, `installedDepVersions` conflicts, external network & license review overhead |
| `maintenanceStatus` | `5%` | Project ownership, deprecation notes, catalogue-only revision (`~6.2`, never auto-`10/10`), verified upstream version, evidence staleness (`>365d`), unknown external status |

**Weight override policy:** Context profiles (`DEFAULT`, `OPERATIONAL_DATA_HEAVY`, `EDITORIAL_MARKETING`, `MOBILE_FIRST_CONSUMER`, `STRICT_ACCESSIBILITY`, `ZERO_DEPENDENCY_BROWNFIELD`) adjust weights explicitly. Caller `weightOverrides` use `RawRankingWeightsSchema` (unnormalized finite non-negative numbers, including finite ratios `> 1` that normalize explicitly to sum to `1.0000` in `effectiveWeights`). Malformed, empty, unknown-key, negative, non-finite (`NaN`/`Infinity`), and all-zero vectors are rejected with `UIForgeError(ERR_VALIDATION_SCHEMA_MISMATCH)`—invalid weights are **never** silently clamped.

## 2. Fail-Closed Provenance & Non-Compensable Hard Gates

Executed **strictly before** weighted scoring:

1. **Upstream provenance & semantic consistency (`RG-PROV-*`):** Verifies `registryHash` parity, `isStale !== true`, Phase 08 DDR outcome gating (`NO_SELECTION_*` and conditional DDRs with unverified mandatory rules blocked), expected hashes/revisions, **and** semantic consistency (`declaredMotionProhibited`, `declaredThemeMode`, `declaredFramework`, `declaredDirectionIds`). A hash alone never proves approval or consistency.
2. **Hard gates (`RG-*`):** `RG-QUARANTINE` (Phase 02.5 Tier 5), `RG-LICENSE` (`APPROVED_WITH_RESTRICTIONS` / `RESTRICTED_OPTIONAL` such as `OS-DASH-05` gated unless `allowRestrictedLicenses: true`), `RG-EXCLUSION` (including natural-language polarity exclusions such as `no-destructive-confirm`, `no-confirmation-dialog`, and `no-auto-scroll`), `RG-GRANULARITY` (prevents page/shell-level components such as dashboards, checkout flows, modal wrappers, or product-detail pages from winning focused atomic/pattern slots), `RG-PLACEMENT` (shared metadata-driven 5-state region/orientation/structural compatibility from `shared/placement.ts` — blocks incompatibilities unless `allowAdaptedPlacement: true`, never invents constraints on generic descriptive regions, and surfaces `CONDITIONAL_ADAPTATION` / `UNKNOWN_COMPATIBILITY` as conditions), `RG-FRAMEWORK`, `RG-CAPABILITY`, `RG-DEPENDENCIES`, `RG-ACCESSIBILITY` (including `strictAccessibilityVerification`), `RG-RESPONSIVE`, `RG-MAINTENANCE` (`allowUnknownMaintenance`). Secondary category matches receive strictly lower functional precedence than primary category matches.

## 3. Outcomes, Ties, Sensitivity & Discovery Separation

- **Outcomes:** `RANKED`, `RANKED_WITH_CONDITIONS`, `NO_VIABLE_CANDIDATES`, `TIE_REQUIRES_APPROVAL`, `INSUFFICIENT_CONTEXT`, `BLOCKED_PROVENANCE`.
- **Discovery separation:** Every ranked candidate preserves `discoveryRelevanceScore`, `discoveryRank`, and `rankDeltaFromDiscovery`. Search relevance never silently equals project suitability ranking.
- **Stability:** `analyzeRankingTie()` flags close candidates within `tieThreshold`; `analyzeRankingSensitivity()` perturbs each criterion `±perturbationDelta` and records `flipTriggers[]`.
- **Determinism:** Canonical SHA-256 `rankingHash` and ASCII `componentId` tie-break.

## 4. Benchmark & Limitations

- Maintained in `packages/component-registry/tests/fixtures/ranking-composition-benchmark.ts` (**152 cases**: `104 dev` + `48 held-out`).
- Static metadata heuristics never prove runtime DOM accessibility, visual quality, or live npm/GitHub maintenance health.
