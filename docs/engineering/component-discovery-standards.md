# Component Discovery Engine Standards (Phase 10.3)

Canonical contract: **Contract 46** (`uiforge.contract.component-intelligence.v1`, `DiscoveryQuerySchema`, `DiscoveryResultSchema`, `ParsedNaturalLanguageQuerySchema`).  
Owner package: `@uiforge/component-registry` (ADR-002 Level 2 Engine; offline, deterministic, zero external dependencies).

## 1. Eight Mandatory Discovery Dimensions

| Target | Dimension | Authoritative Structured Controls |
| :--- | :--- | :--- |
| `PH10.3-01` | Category | `categories`, `categoryMatchMode` (`OR` / `AND`), `includeSecondaryCategories`, `excludeCategories`, `includeCompositionNeighbors` |
| `PH10.3-02` | Functionality | `text`, `aliases`, `tags`, `requiredCapabilities`, `preferredCapabilities`, bounded `FUNCTIONAL_SYNONYMS` |
| `PH10.3-03` | Design Direction | `visualDirectionIds` (all 12 Phase 08 `VDIR-*` directions + multi-direction hybrids; stylistic preference never hard-excludes functional components) |
| `PH10.3-04` | Visual Style | `visualStyles` (`minimal`, `expressive`, `editorial`, `geometric`, `soft`, `high-density`, `spacious`, `flat`, `layered`, `high-contrast`, `asymmetric`, `restrained`, `playful`, `structured`) |
| `PH10.3-05` | Framework | `requiredFramework`, `preferredFramework`, `excludeFrameworks`, `serverClientRequirement` (`SERVER_SAFE` / `CLIENT_INTERACTIVE` / `ANY`) |
| `PH10.3-06` | Accessibility | `requiredAccessibilityCapabilities`, `preferredAccessibilityCapabilities`, `strictAccessibilityVerification` |
| `PH10.3-07` | Dependency | `zeroDependenciesOnly`, `preferMinimalDependencies`, `allowedDependencies`, `prohibitedDependencies`, `excludeApprovalRequired`, `projectContext.installedDependencies` |
| `PH10.3-08` | Responsive | `requiredResponsive`, `preferredResponsive` (`mobile`, `desktop`, `narrow-container`, `touch-friendly`, `reflow`, `adaptive-navigation`, `rtl`, `localized-scroll-2d`, `data-heavy`, `large-screen`) |

## 2. Seven-Stage Deterministic Pipeline

1. **Input validation & conflict detection:** Rejects prototype-pollution keys and malformed Zod payloads with `UIForgeError`; detects contradictory inclusions/exclusions (`CONFLICTING_CONSTRAINTS`).
2. **Normalization & bounded NL parse:** Unicode NFKC, lowercase, punctuation/hyphen normalization, word-boundary token matching (exact match for `<=3` char tokens and ambiguous roots `car`/`form`/`nav`/`tab`/`bar`/`box`/`row`/`api`/`key`/`tag`/`tip`). Structured query fields always take precedence over `parseNaturalLanguageQuery()`. Negated prohibitions (e.g., `"not excluding animation"`) do not trigger exclusions.
3. **Pre-indexed candidate retrieval:** Uses pre-built descriptor word indices constructed once per `ComponentRegistry` instance.
4. **Non-compensable hard constraint filtering:** Runs **before** relevance scoring. Blocks quarantined Phase 02.5 Tier 5 candidates (short-circuiting to `NO_COMPATIBLE_COMPONENTS` with `queryWarnings[]`), explicit exclusions, framework/server-client mismatches, prohibited/disallowed dependencies, strict runtime a11y requirements, and mandatory responsive/license rules.
5. **Contextual relevance scoring:** Normalized `[0, 1]` weighted average across **active query dimensions only** (verbose descriptions never inflate score). Distinguishes exact/alias/capability/term hits from low-weight incidental prose mentions and respects `recommendedVisualDirections` rank order (`index 0` primary recommended > secondary recommended > compatible). Multi-token explicit text queries require phrase hit or full token coverage.
6. **Explainable result construction:** Every match reports matched capabilities, categories, terms, visual directions/styles, framework compatibility, dependency readiness, accessibility status (`runtimeVerified`), responsive summary, restrictions, missing evidence, warnings, trade-offs, and `matchReasons[]`.
7. **Deterministic ordering & honest status:** ASCII code-unit tie-break (`totalScore DESC`, `exactIdentityTier DESC`, `id ASC`). Honest statuses: `RESULTS_FOUND`, `LIMITED_MATCHES`, `NO_COMPATIBLE_COMPONENTS`, `INSUFFICIENT_QUERY_CONTEXT`, `CONFLICTING_CONSTRAINTS`, `APPROVAL_REQUIRED`. Relaxation suggestions touching mandatory constraints always mark `requiresUserApproval: true`.

## 3. Benchmark Methodology & Honest Boundaries

- Maintained in `packages/component-registry/tests/fixtures/discovery-benchmark.ts` (**128 cases**: 90 `dev` + 38 `held-out`, never tuning against `held-out`).
- Reports **all three Precision@5 formulas explicitly** so small relevance sets are never obscured:
  - `precisionAt5Fixed`: conventional `hits / 5` (micro and macro over `n × 5` slots).
  - `precisionAt5Achievable`: `hits / min(5, |Rel|)`.
  - `precisionAt5Returned`: `hits / min(5, returnedCount)`.
- Also reports `Recall@10`, `MRR` (all-labelled, tie-aware expected reciprocal rank, **and** eligible ranked-intent cases), `nDCG@5`, `noResultAccuracy`, `hardViolations`, `quarantinedLeaks`, and `determinismRate`.
- Polarity rules distinguish mandatory exclusions (`no X`, `do not use X`, `X is/are prohibited/forbidden`, `neither React nor Vue`, `without React`) from negated prohibitions (`not excluding X`, `do not exclude X`, `do not disable animations`) and optional/absent requirements (`animation is not required`, `React is optional`).
- Local benchmark scores establish measured behavior on the 113-descriptor catalogue only — **not** a global industry ranking or universal NLU guarantee.
