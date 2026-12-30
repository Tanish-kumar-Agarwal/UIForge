---
name: uiforge-design-context
description: "Use when analyzing product context prior to visual direction selection, working on Phase 08.2 DesignContext (Contract 33), or integrating Phase 06/07 evidence into downstream design decisions."
---

# Design Context Intelligence

Run `analyzeDesignContext(spec, { projectAnalysis })` from `@uiforge/design-engine` to build a validated, deeply frozen, deterministic Contract 33 `DesignContext` before touching visual directions or tokens.

## Use It Correctly

1. **Always validate inputs at the boundary.** `analyzeDesignContext()` parses Contract 31 (`ProductSpecificationSchema`) and optional Contract 29 (`ProjectAnalysisResultSchema`) and throws `ERR_VALIDATION_SCHEMA_MISMATCH` on malformed payloads.
2. **Respect all four fact statuses and six intent states.**
   - Keep `VERIFIED_FACT`, `CONTEXTUAL_INFERENCE`, `RECOMMENDATION`, and `UNKNOWN` distinct. Never present inferred regulations, maturity hints, or proposed metrics as confirmed facts.
   - Preserve all six Phase 07 intent states (`REQUIRED`, `PERMITTED`, `OPTIONAL`, `PROHIBITED`, `CONDITIONAL`, `UNRESOLVED`) across `preservedConstraints` (`explicitRequirements`, `explicitExclusions`, `permittedItems`, `optionalItems`, `conditionalItems`, `unresolvedItems`).
3. **Separate industry, product category, interface type, and business model.** Track `productCategory`, `interfaceType`, `businessModelSignals`, and `classificationNote` distinctly — never treat `dashboards`, `portfolio`, `ecommerce`, or `enterprise-saas` as vertical industry sectors or proof of legal obligations.
4. **Analyze regulatory polarity before classifying compliance.** Reuse `splitPolaritySegments()` / `classifySegmentIntent()` from `polarity.ts` (never bare leading regexes — trailing `"prohibited."`, `"forbidden."`, `"optional."`, and `"neither X nor Y"` must classify accurately, while relative clauses like `"accounts that are banned"` stay `REQUIRED`). Distinguish `USER_STATED_REQUIRED`, `USER_STATED_EXCLUDED` (e.g., *"not subject to GDPR"*), `CONDITIONAL_OR_TBD` (e.g., *"maybe check SOC 2"*), and `INFERRED_CONSIDERATION` — and suppress conditional payment inferences when payments are explicitly excluded. UIForge never verifies legal applicability or compliance.
5. **Zero fabrication and honest independence:**
   - `audience`: never invent demographics (age, gender, income, ethnicity).
   - `conversionGoal`: populate `statedMeasurableCriteria` strictly from confirmed measurable goals; never invent numeric KPI targets.
   - `productMaturity`, `contentVolume`, `densityExpectation`, `interactionComplexity`: evaluate independently from confirmed/brownfield evidence only; exclude proposed/unresolved boilerplate so vague prompts stay `UNKNOWN`. Never equate maturity with visual quality.
   - `existingVisualIdentity`: mark greenfield `NOT_APPLICABLE_GREENFIELD`, `PARTIAL` scans `PARTIAL_EVIDENCE` with `coverageWarning`, and `FAILED` / `0`-file scans `UNKNOWN` (never `MVP`).
6. **Guard cross-dimension contradictions safely.**
   - Cross-check `spec.brownfieldProject` (`projectName`, `framework`, `router`, `stylingEngine`) against supplied `ProjectAnalysisResult` and raise conflicts on mismatches.
   - Flag explicit `PROTOTYPE`/`POC` claims that contradict established-scale brownfield evidence.
   - Match `USER_PROHIBITED` technologies against brownfield dependencies using exact/segment package matching (never loose `.includes()` substrings like `form` in `performance-monitor`).
   - Exclude negated visual items (`Avoid low contrast`, `Do not remove focus outline`) before scanning for WCAG-threatening requests.
7. **Keep accessibility tiers honest.** Keep WCAG 2.2 AA (`4.5:1` / `3:1`, `24×24 CSS px` SC 2.5.8, SC 2.4.7, SC 2.1.1/4.1.2) in `normativeRequirements`. Keep `44×44px` (SC 2.5.5 AAA / HIG), `2px` focus rings (SC 2.4.13 AAA), and `prefers-reduced-motion` (SC 2.3.3 AAA) in `recommendedEnhancements`.
8. **Stay inside Phase 08.2.** `directionPreparation` reuses **uiforge-visual-directions** (`canonicalVisualDirectionRegistry.assessCompatibility()`) read-only to partition directions. Do **not** rank candidates, pick a winning direction, or generate DTCG tokens here.

## Check Before Finishing

- Every `evidenceIds` entry resolves to `research/phase-05/06-research-and-evidence/EVIDENCE-REGISTER.json`.
- Repeated calls return identical JSON (`JSON.stringify` equality) and frozen nested objects.
- Cross-dimension conflicts surface `GREENFIELD`+`projectAnalysis`, mismatched `brownfieldProject` vs `ProjectAnalysisResult`, `REDESIGN`+`preserveExistingIdentity`, `PROTOTYPE` vs established codebase, `PARTIAL`/`FAILED` scans, `USER_PROHIBITED` brownfield tech, theme conflicts, and positive AA-threatening requests.
- Run `pnpm build && pnpm typecheck` and `pnpm test` (**uiforge-verify**) after modifying Contract 33 (**uiforge-contracts**) or `@uiforge/design-engine`.

**Sources:** [design context standards](../../../docs/engineering/design-context-standards.md), [ADR-002](../../../docs/architecture/ADR-002-package-boundaries.md), [ADR-005](../../../docs/architecture/ADR-005-design-knowledge-format.md), [ADR-011](../../../docs/architecture/ADR-011-versioning.md).
