# Component Metadata Intelligence Standards (Phase 10.2)

Canonical contract: **Contract 46** (`uiforge.contract.component-intelligence.v1`, `ComponentMetadataProfileSchema`, `MetadataCoverageReportSchema`) attached additively to **Contract 45** `ComponentDescriptorSchema.metadata`.  
Owner package: `@uiforge/component-registry` ([ADR-002](../architecture/ADR-002-package-boundaries.md) Level 2 Engine; zero external dependencies).

## 1. Seventeen Mandatory Metadata Dimensions

Every canonical descriptor in `@uiforge/component-registry` exposes a validated, deeply frozen `metadata` profile covering:

| Target | Dimension | Field Path | Key Integrity Rule |
| :--- | :--- | :--- | :--- |
| `PH10.2-01` | Unique ID | `id` + `metadata.identity` | Deterministic `CMP-<PREFIX>-<SLUG>`, matching `primaryCategory` prefix; never UUIDs/timestamps/array index |
| `PH10.2-02` | Name | `name`, `aliases`, `metadata.naming` | Kebab `machineName`, `functionalSynonyms[]`, `deprecatedNames[]`; no keyword stuffing |
| `PH10.2-03` | Category | `primaryCategory`, `secondaryCategories`, `metadata.functionalClassifications` | Preserves all 16 categories & acyclic structural DAG |
| `PH10.2-04` | Source | `sourceProvenance`, `metadata.sourceRecord` | Distinguishes `ORIGINAL_DESIGN_PATTERN`, `VERIFIED_PROJECT_COMPONENT`, `APPROVED_EXTERNAL_REFERENCE`, `REFERENCE_ONLY_PATTERN`, `REQUIRES_SOURCE_VERIFICATION`; `executableCodeShipped: false` on descriptors |
| `PH10.2-05` | Source Version | `metadata.sourceVersion` | Separates registry schema (`1.0.0`), package (`0.1.0`), catalogue revision (`1.0.0`), and unpinned external refs (`UNVERIFIED_LATEST`) |
| `PH10.2-06` | License | `license`, `metadata.licensing` | `scorecardPrecedence: 'PHASE_02_5_FINAL'`; `OS-DASH-05` carries `RESTRICTED_OPTIONAL`; permissive license never overrides rejection |
| `PH10.2-07` | Framework | `frameworkSupport`, `metadata.frameworkCompatibility` | Distinguishes `FRAMEWORK_AGNOSTIC_PATTERN` vs `POTENTIAL_ADAPTATION` vs `VERIFIED_IMPLEMENTATION` + `serverClientSuitability` |
| `PH10.2-08` | Dependencies | `runtimeDependencies`, `metadata.dependencyProfile` | Separates required/optional/peer deps; uninstalled required deps cannot claim `IMMEDIATELY_COMPATIBLE` |
| `PH10.2-09` | Styling Requirements | `tokenDependencies`, `metadata.stylingRequirements` | All 10 Phase 09 token groups verified against 479-token `C38–C42` export; exact `baseArchitectureSeedRoles[]` disclosure; `tailwindRequired: false` |
| `PH10.2-10` | Props | `metadata.props[]` | Unique names, valid `defaultValue` ∈ `allowedValues`; descriptors use `PROPOSED_FRAMEWORK_NEUTRAL` (never fake verified APIs) |
| `PH10.2-11` | Variants | `variants`, `metadata.variantDimensions` | Separates `visual`, `size`, `density`, `layout`, `interaction`, `state`, `theme`, and `incompatibleCombinations[]` |
| `PH10.2-12` | Responsive Behavior | `responsiveBehavior`, `metadata.responsive` | Explicit `reflowStrategy` (`LOCALIZED_SCROLL_2D`, `COLLAPSE_TO_DRAWER`, `STACK`, etc.), touch/pointer, RTL, long-content handling |
| `PH10.2-13` | Accessibility Status | `accessibility`, `metadata.accessibilityStatus` | Separates WCAG normative criteria, APG patterns, UIForge policy, AAA enhancements, heuristics; `runtimeVerified: false` on static descriptors |
| `PH10.2-14` | Complexity | `interactionComplexity`, `metadata.complexity` | 7 qualitative dimensions (`structural`, `interactiveState`, `dataRequirements`, `dependencyBurden`, `integrationCost`, `accessibilityInteraction`, `responsiveAdaptation`); no fabricated hour estimates |
| `PH10.2-15` | Screenshot & Preview | `metadata.visualPreview` | `UNAVAILABLE` with explicit reason when no authorized rendered screenshot exists; strict path/MIME/hash checks when assets exist |
| `PH10.2-16` | Usage Example | `metadata.usageExamples[]` | Unique contextual use cases, props, tokens, expected behavior, and `antiUseExample` on high-risk patterns; rejects active XSS/script syntax |
| `PH10.2-17` | Compatibility Constraints | `metadata.compatibilityConstraints[]` | Unique `CMP-CST-*` IDs with `HARD_INCOMPATIBILITY` / `PREFERENCE` / `UNVERIFIED` and machine-actionable `machineRule` |

## 2. Evidence Honesty & Upstream Data Anomalies

- **Structural completeness ≠ factual completeness:** `getMetadataCoverageReport()` reports both separately (`113/113` structural vs `0` rendered screenshots, `0` executable examples, `0` verified runtime a11y, `99` unpinned external source version records).
- **Phase 02.4 `packages.json` caution:** Upstream Phase 02.4 `packages.json` contains placeholder `"latest-stable"` / `"^1.0.0"` version fields and 5 legacy `PKG-*` name mismatches (`OS-CHRT-04`, `OS-CHRT-06`, `OS-LAYT-01`, `OS-A11Y-08`, `OS-D2C-05`). Never derive pinned versions or override Phase 02.5 `candidate-selection-scorecard.json` names/decisions from `packages.json`.
- **C38 Seed-Role Transparency:** Any descriptor referencing `semantic.elevation.card`, `semantic.radius.control`, `semantic.sizing.control-height`, or `semantic.sizing.measure` must disclose those exact paths in `metadata.stylingRequirements.baseArchitectureSeedRoles`.
- **Anti-Boilerplate:** Materially distinct components maintain distinct props, complexity profiles, responsive strategies, accessibility capability tags, and unique usage examples.
