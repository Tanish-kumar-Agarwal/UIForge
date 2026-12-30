# Design Context Intelligence Standards

**Status:** Canonical (Phase 08.2)  
**Contract:** `uiforge.contract.design-context.v1` (`https://schemas.uiforge.dev/v1/design-context.json`)  
**Owner Package:** `@uiforge/design-engine` (Level 3 per [ADR-002](../architecture/ADR-002-package-boundaries.md))  
**Versioning:** Additive v1 contract evolution per [ADR-011](../architecture/ADR-011-versioning.md) and knowledge representation per [ADR-005](../architecture/ADR-005-design-knowledge-format.md).

---

## 1. Purpose & Phase Boundary

UIForge Phase 08.2 establishes deterministic, evidence-backed **Design Context Intelligence** executed *before* selecting a visual direction or generating design tokens.

- **Entry point:** `analyzeDesignContext(spec, { projectAnalysis })` (also exposed on `RequirementIntelligenceEngine.analyzeDesignContext()`), producing a deeply frozen, schema-validated `DesignContext` payload with **zero volatile UUIDs or timestamps**.
- **Inputs:** Validated Phase 07 `ProductSpecification` (Contract 31) and optional Phase 06 `ProjectAnalysisResult` (Contract 29). Malformed inputs throw `UIForgeError(ERR-VALIDATION-SCHEMA_MISMATCH)`.
- **In scope (Phase 08.2):** Nine contextual dimensions, cross-dimension relationships/conflicts/trade-offs, verbatim constraint/exclusion preservation, independently computed provenance counts, and read-only Phase 08.1 compatibility partitioning via `canonicalVisualDirectionRegistry.assessCompatibility()`.
- **Out of scope (deferred to later Phase 08 subphases):** Aesthetic winner selection, ranked scoring of directions, DTCG token generation, or CSS/theme emission.

---

## 2. The Nine Mandatory Context Dimensions

| # | Dimension Key | Evidence Source | Mandatory Guardrail |
| :--- | :--- | :--- | :--- |
| 1 | `industry` | `productContext` + polarity-checked regulatory clauses | Tracks `productCategory`, `interfaceType`, `businessModelSignals`, and `classificationNote` distinctly; runs Phase 07 `splitPolaritySegments()` on regulatory mentions to separate `USER_STATED_REQUIRED`, `USER_STATED_EXCLUDED`, `CONDITIONAL_OR_TBD`, and `INFERRED_CONSIDERATION` (never verifying legal applicability) |
| 2 | `brandIdentity` | `visualConstraints` + brand constraints + goals | Separate user avoidances from anti-stereotype guards; remain `UNKNOWN` when unstated |
| 3 | `audience` | `targetAudience` | Zero fabricated demographics (age, gender, income, ethnicity); mark inferred expectations `CONTEXTUAL_INFERENCE` |
| 4 | `productMaturity` | Phase 06 counts/tooling/tokens + explicit lifecycle statements | Return `UNKNOWN` when evidence is insufficient or scan `FAILED`/scanned `0` files; maturity reflects operational scale only — never visual craft or quality |
| 5 | `contentVolume` | Confirmed `requiredPages`, non-unresolved `dataIntegrations`, provided/explicit `contentAssets`, Phase 06 routes/components | Excludes proposed/unresolved boilerplate from volume sizing; returns `UNKNOWN` when no real evidence exists; checks secondary `dashboards`/`administration` categories for density |
| 6 | `conversionGoal` | `businessGoals`, `userJourneys` | `statedMeasurableCriteria` accepts confirmed measurable goals only — zero fabricated KPI percentages |
| 7 | `interactionComplexity` | Active `CONFIRMED`/`INFERRED` `functionalRequirements` + journeys | Excludes `PROHIBITED`, `OPTIONAL`, and proposed boilerplate; matches inflected capability terms; negated capabilities never inflate flags |
| 8 | `accessibilityRequirements` | Normative WCAG 2.2 AA floor + explicit needs + Phase 06 static signals | Strictly separate AA normative criteria (`24×24 CSS px` SC 2.5.8, `4.5:1`/`3:1`) from recommended AAA/HIG enhancements (`44×44px` SC 2.5.5, `SC 2.4.13`, `prefers-reduced-motion` SC 2.3.3) |
| 9 | `existingVisualIdentity` | Phase 06 `ProjectAnalysisResult` (Contract 29) | Never fabricate tokens/fonts for greenfield (`NOT_APPLICABLE_GREENFIELD`) or missing scans; surface `PARTIAL_EVIDENCE` for `PARTIAL` scans and `UNKNOWN` for `FAILED`/`0`-file scans |

---

## 3. Epistemic Integrity & Cross-Dimension Rules

1. **Four Fact Statuses:** Every dimension finding and top-level `provenanceSummary` strictly separates `VERIFIED_FACT`, `CONTEXTUAL_INFERENCE`, `RECOMMENDATION`, and `UNKNOWN`.
2. **Defensible Implications Only:** Every `DesignContextImplication` carries a non-empty `reason` (>= 10 characters), affected dimension list, fact status, and downstream direction hint.
3. **Cross-Dimension Conflicts Detected Automatically:**
   - `GREENFIELD` mode paired with supplied Phase 06 `ProjectAnalysisResult`.
   - Mismatched `spec.brownfieldProject` (`projectName`, `framework`, `router`, `stylingEngine`) vs supplied `ProjectAnalysisResult`.
   - Explicit `PROTOTYPE`/`POC` claim contradicting established-scale brownfield routes, components, tests, and tokens.
   - `REDESIGN` engagement mode paired with `preserveExistingIdentity: true`.
   - `PARTIAL` or `FAILED` Phase 06 scan coverage limiting identity/maturity certainty.
   - `USER_PROHIBITED` technology matching an analyzed brownfield dependency via exact/segment package matching (`CRITICAL`).
   - `HIGH`/`MASSIVE` content volume paired with `landing-page` website type.
   - Conflicting theme mode (`DARK`/`LIGHT`) vs explicit user avoidance (`CRITICAL`).
   - Positive (non-negated) aesthetic preferences threatening WCAG 2.2 AA contrast, focus visibility, or keyboard access (`CRITICAL`).
   - Unresolved upstream Phase 07 `openQuestions.conflicts` carried forward verbatim.
4. **High-Value Trade-Offs (Not Rigid Bans):** Complex workflows vs minimal/experimental cues, playful/experimental brand tone inside high-stakes domains (`healthcare`, `fintech`, `administration`), commercial goals without stated KPIs, and early maturity vs high interaction complexity surface as explicit trade-offs rather than rigid bans.
5. **Verified Phase 05 Evidence Only:** Every `EVID-*` identifier in `provenanceSummary.evidenceIds` must resolve to `research/phase-05/06-research-and-evidence/EVIDENCE-REGISTER.json`. Zero fabricated citations.
6. **Deterministic & Deeply Immutable:** Repeated calls with equal inputs yield byte-for-byte identical JSON and deeply frozen objects.
