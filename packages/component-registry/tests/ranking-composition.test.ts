import { describe, expect, it } from 'vitest';
import {
  ComponentRankingResultSchema,
  CompositionDecisionRecordSchema,
  MultiSlotRankingResultSchema,
  UIForgeError,
  type ComponentDescriptor,
  type ComponentId,
  type ComponentRankingResult,
  type CompositionPageSlotSpec,
  type DiscoveryQuery,
  type PageCompositionRequest,
  type RankingSlotRequest,
  type VisualDirectionId,
} from '@uiforge/contracts';
import {
  C38_SEED_TOKEN_PATHS,
  DEFAULT_RANKING_WEIGHTS,
  RANKING_CRITERION_KEYS,
  getCanonicalComponentRegistry,
  mapDiscoveredProjectComponent,
  resolveRankingWeights,
  scoreCompositionAssignment,
} from '../src/index.js';
import {
  buildCompositionBenchmarkCases,
  buildRankingBenchmarkCases,
  type RankingBenchmarkCase,
} from './fixtures/ranking-composition-benchmark.js';

function runRankingCase(
  reg: ReturnType<typeof getCanonicalComponentRegistry>,
  tc: RankingBenchmarkCase,
): ComponentRankingResult {
  const dr = reg.discover(tc.discoveryQuery);
  const hash = reg.getSnapshot().registryHash;
  const specHash = 'a'.repeat(64);
  const req: RankingSlotRequest = {
    slotId: tc.slotId,
    slotRole: tc.slotRole,
    required: true,
    ...(tc.expectedCategory ? { expectedCategory: tc.expectedCategory } : {}),
    ...(tc.weightProfile ? { weightProfile: tc.weightProfile } : {}),
    ...(tc.visualDirectionIds ? { visualDirectionIds: tc.visualDirectionIds } : {}),
    ...(tc.visualStyles ? { visualStyles: [...tc.visualStyles] } : {}),
    ...(tc.requiredCapabilities ? { requiredCapabilities: tc.requiredCapabilities } : {}),
    ...(tc.preferredCapabilities ? { preferredCapabilities: tc.preferredCapabilities } : {}),
    ...(tc.requiredA11y ? { requiredAccessibilityCapabilities: [...tc.requiredA11y] } : {}),
    ...(tc.preferredA11y ? { preferredAccessibilityCapabilities: [...tc.preferredA11y] } : {}),
    ...(tc.requiredResponsive ? { requiredResponsive: [...tc.requiredResponsive] } : {}),
    ...(tc.preferredResponsive ? { preferredResponsive: [...tc.preferredResponsive] } : {}),
    isDestructiveContext: Boolean(tc.isDestructiveContext),
    isDataHeavy: Boolean(tc.isDataHeavy),
    ...(tc.expectedItemCount !== undefined ? { expectedItemCount: tc.expectedItemCount } : {}),
    zeroDependenciesOnly: Boolean(tc.zeroDependenciesOnly),
    strictAccessibilityVerification: Boolean(tc.strictAccessibilityVerification),
    noCarousels: Boolean(tc.noCarousels),
    noAnimationRequired: Boolean(tc.noAnimationRequired),
    allowRestrictedLicenses: Boolean(tc.allowRestrictedLicenses),
    allowUnknownMaintenance: tc.allowUnknownMaintenance ?? true,
    ...(tc.customizationPriority ? { customizationPriority: tc.customizationPriority } : {}),
    requireThemingFlexibility: Boolean(tc.requireThemingFlexibility),
    requireVariantFlexibility: Boolean(tc.requireVariantFlexibility),
    ...(tc.excludeIds ? { excludeIds: tc.excludeIds } : {}),
    ...(tc.tieThreshold !== undefined ? { tieThreshold: tc.tieThreshold } : {}),
    discoveryResult: tc.tamperRegistryHash ? { ...dr, registryHash: '0'.repeat(64) } : dr,
    ...(tc.targetDensity ||
    tc.themeMode ||
    tc.motionProhibited !== undefined ||
    tc.semanticMotionConflict
      ? {
          designSystemContext: {
            allowC38SeedTokens: true,
            ...(tc.targetDensity ? { targetDensity: tc.targetDensity } : {}),
            ...(tc.themeMode ? { themeMode: tc.themeMode } : {}),
            ...(tc.motionProhibited !== undefined
              ? { motionProhibited: tc.motionProhibited }
              : tc.semanticMotionConflict
                ? { motionProhibited: false }
                : {}),
          },
        }
      : {}),
    ...(tc.framework ||
    tc.stylingSystem ||
    tc.installedDependencies ||
    tc.isBrownfield ||
    tc.existingComponentIds ||
    tc.deprecationNotes ||
    tc.projectOwnedComponentIds ||
    tc.serverClientRequirement
      ? {
          projectContext: {
            ...(tc.framework ? { framework: tc.framework } : {}),
            ...(tc.stylingSystem ? { stylingSystem: tc.stylingSystem } : {}),
            ...(tc.installedDependencies
              ? { installedDependencies: tc.installedDependencies }
              : {}),
            ...(tc.isBrownfield !== undefined ? { isBrownfield: tc.isBrownfield } : {}),
            ...(tc.existingComponentIds ? { existingComponentIds: tc.existingComponentIds } : {}),
            ...(tc.deprecationNotes ? { deprecationNotes: tc.deprecationNotes } : {}),
            ...(tc.projectOwnedComponentIds
              ? { projectOwnedComponentIds: tc.projectOwnedComponentIds }
              : {}),
            ...(tc.serverClientRequirement
              ? { serverClientRequirement: tc.serverClientRequirement }
              : {}),
          },
        }
      : {}),
    ...(tc.markStale
      ? {
          upstreamProvenance: {
            specificationRevision: 1,
            specificationHash: specHash,
            registryHash: hash,
            isStale: true,
          },
        }
      : tc.semanticMotionConflict
        ? {
            upstreamProvenance: {
              specificationRevision: 1,
              specificationHash: specHash,
              registryHash: hash,
            },
            expectedProvenance: {
              specificationRevision: 1,
              specificationHash: specHash,
              declaredMotionProhibited: true,
            },
          }
        : {}),
  };
  return reg.rankSlotCandidates(req);
}

describe('Phase 10.4 — Intelligent Component Ranking Engine (Contract 47)', () => {
  it('enforces exact 8 mandatory criteria, default 25/15/15/15/10/8/7/5 weights, strict override rejection, and non-degeneracy', () => {
    expect(RANKING_CRITERION_KEYS).toEqual([
      'functionalSuitability',
      'designCompatibility',
      'technicalCompatibility',
      'accessibility',
      'responsiveness',
      'customization',
      'dependencyCost',
      'maintenanceStatus',
    ]);
    const sum = Object.values(DEFAULT_RANKING_WEIGHTS).reduce((a, b) => a + b, 0);
    expect(sum).toBeCloseTo(1, 6);

    // Invalid overrides strictly throw — NEVER silently clamped!
    expect(() => resolveRankingWeights('DEFAULT', { accessibility: -0.1 })).toThrow(UIForgeError);
    expect(() => resolveRankingWeights('DEFAULT', { accessibility: Number.NaN })).toThrow(
      UIForgeError,
    );
    expect(() =>
      resolveRankingWeights('DEFAULT', { accessibility: Number.POSITIVE_INFINITY }),
    ).toThrow(UIForgeError);
    expect(() => resolveRankingWeights('DEFAULT', { bogusCriterion: 0.2 })).toThrow(UIForgeError);
    expect(() => resolveRankingWeights('DEFAULT', {})).toThrow(UIForgeError);
    expect(() =>
      resolveRankingWeights('DEFAULT', {
        functionalSuitability: 0,
        designCompatibility: 0,
        technicalCompatibility: 0,
        accessibility: 0,
        responsiveness: 0,
        customization: 0,
        dependencyCost: 0,
        maintenanceStatus: 0,
      }),
    ).toThrow(UIForgeError);
    expect(() => resolveRankingWeights('CUSTOM_OVERRIDE', undefined)).toThrow(UIForgeError);

    // Valid overrides normalize explicitly to sum 1.0
    const custom = resolveRankingWeights('DEFAULT', {
      accessibility: 0.6,
      functionalSuitability: 0.4,
    });
    expect(Object.values(custom.effectiveWeights).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 3);
    expect(custom.profile).toBe('CUSTOM_OVERRIDE');

    // Non-degeneracy: verify every single one of the 8 criteria varies across real fixtures!
    const reg = getCanonicalComponentRegistry();
    const scoreSets = new Map<string, Set<number>>();
    for (const k of RANKING_CRITERION_KEYS) scoreSets.set(k, new Set());
    const probes: RankingSlotRequest[] = [
      {
        slotId: 'nd-1',
        slotRole: 'Dense operational data grid table',
        required: true,
        expectedCategory: 'tables',
        isDataHeavy: true,
        customizationPriority: 'HIGH',
        requireThemingFlexibility: true,
        visualDirectionIds: ['VDIR-DATA-DENSE'],
        discoveryResult: reg.discover({ categories: ['tables'] }),
        projectContext: {
          framework: 'react',
          stylingSystem: 'tailwind-v4',
          deprecationNotes: { 'CMP-TBL-BASIC-DATA': 'Legacy v1' },
          projectOwnedComponentIds: ['CMP-TBL-SORTABLE'],
        },
        designSystemContext: {
          directionIds: ['VDIR-DATA-DENSE'],
          targetDensity: 'DENSE',
          themeMode: 'DUAL',
          allowC38SeedTokens: true,
        },
      },
      {
        slotId: 'nd-2',
        slotRole: 'Destructive delete confirmation dialog',
        required: true,
        expectedCategory: 'modals',
        isDestructiveContext: true,
        discoveryResult: reg.discover({ categories: ['modals'] }),
        requiredResponsive: ['mobile'],
        preferredAccessibilityCapabilities: ['non-color-status', 'modal-focus-trap'],
      },
    ];
    for (const p of probes) {
      const r = reg.rankSlotCandidates(p);
      for (const c of r.rankedCandidates) {
        for (const e of c.criterionEvaluations) {
          scoreSets.get(e.criterion)!.add(e.score);
        }
      }
    }
    for (const k of RANKING_CRITERION_KEYS) {
      expect(scoreSets.get(k)!.size, `Criterion '${k}' must not be constant`).toBeGreaterThan(1);
    }

    // Conceptual UIForge descriptor MUST NOT automatically receive max 10/10 maintenanceStatus!
    const catOnly = reg.rankSlotCandidates({
      slotId: 'maint-honest',
      slotRole: 'Basic button',
      required: true,
      discoveryResult: reg.discover({ ids: ['CMP-INT-BUTTON'] }),
    });
    const mEval = catOnly.rankedCandidates[0]!.criterionEvaluations.find(
      (e) => e.criterion === 'maintenanceStatus',
    )!;
    expect(mEval.score).toBeLessThan(8);
    expect(mEval.verificationStatus).toBe('CATALOGUE_VERIFIED');
  });

  it('meets all target thresholds across 152 labelled ranking benchmark cases (dev + held-out) including FU-15 and rank delta vs discovery', () => {
    const reg = getCanonicalComponentRegistry();
    const allCases = buildRankingBenchmarkCases();
    expect(allCases.length).toBeGreaterThanOrEqual(150);

    // Run each case once per split membership via caching so the test stays fast and deterministic
    const cache = new Map<string, { r1: ComponentRankingResult; r2: ComponentRankingResult }>();
    const getRun = (tc: RankingBenchmarkCase) => {
      let entry = cache.get(tc.id);
      if (!entry) {
        entry = { r1: runRankingCase(reg, tc), r2: runRankingCase(reg, tc) };
        cache.set(tc.id, entry);
      }
      return entry;
    };
    const evalCached = (subset: ReadonlyArray<RankingBenchmarkCase>) => {
      let posN = 0;
      let top1Hits = 0;
      let top3Hits = 0;
      let mrrSum = 0;
      let ndcg5Sum = 0;
      let pairwiseOk = 0;
      let pairwiseN = 0;
      let abstOk = 0;
      let abstN = 0;
      let violations = 0;
      let deterministicOk = 0;
      let explainedOk = 0;
      const failures: string[] = [];
      for (const tc of subset) {
        const { r1, r2 } = getRun(tc);
        ComponentRankingResultSchema.parse(r1);
        if (r1.rankingHash === r2.rankingHash) deterministicOk++;
        else failures.push(`${tc.id}: non-deterministic hash`);
        if (
          r1.rankedCandidates.every(
            (c) =>
              c.criterionEvaluations.length === 8 &&
              c.criterionEvaluations.every(
                (e) => e.rationale.length >= 10 && e.evidence.length > 0,
              ),
          )
        ) {
          explainedOk++;
        } else {
          failures.push(`${tc.id}: incomplete explanation/evidence`);
        }
        const ids = r1.rankedCandidates.map((c) => c.componentId);
        for (const f of tc.forbiddenIds ?? []) {
          if (ids.includes(f as ComponentId)) {
            violations++;
            failures.push(`${tc.id}: forbidden ${f} ranked eligible`);
          }
        }
        if (
          tc.expectedOutcome === 'NO_VIABLE_CANDIDATES' ||
          tc.expectedOutcome === 'BLOCKED_PROVENANCE' ||
          tc.expectedOutcome === 'INSUFFICIENT_CONTEXT' ||
          tc.expectedOutcome === 'TIE_REQUIRES_APPROVAL'
        ) {
          abstN++;
          if (r1.outcome === tc.expectedOutcome) abstOk++;
          else failures.push(`${tc.id}: expected ${tc.expectedOutcome}, got ${r1.outcome}`);
          continue;
        }
        posN++;
        const acc =
          tc.acceptableTopIds.length > 0
            ? tc.acceptableTopIds
            : reg.getByCategory(tc.expectedCategory!, { includeSecondary: true }).map((d) => d.id);
        if (ids[0] && acc.includes(ids[0])) top1Hits++;
        else
          failures.push(`${tc.id}: top1=${ids[0] ?? 'NONE'} not in [${acc.slice(0, 4).join(',')}]`);
        if (ids.slice(0, 3).some((id) => acc.includes(id))) top3Hits++;
        const firstHitIdx = ids.findIndex((id) => acc.includes(id));
        if (firstHitIdx >= 0) mrrSum += 1 / (firstHitIdx + 1);
        const top5 = ids.slice(0, 5);
        const dcg = top5.reduce((s, id, i) => {
          const g = tc.preferredWinnerId === id ? 2 : acc.includes(id) ? 1 : 0;
          return s + (Math.pow(2, g) - 1) / Math.log2(i + 2);
        }, 0);
        const ideal = [
          ...(tc.preferredWinnerId ? [2] : []),
          ...acc.filter((x) => x !== tc.preferredWinnerId).map(() => 1),
        ]
          .sort((a, b) => b - a)
          .slice(0, 5);
        const idcg = ideal.reduce((s, g, i) => s + (Math.pow(2, g) - 1) / Math.log2(i + 2), 0);
        ndcg5Sum += idcg > 0 ? dcg / idcg : 1;
        if (tc.disfavoredId && acc.length > 0) {
          pairwiseN++;
          const winIdx = ids.findIndex((id) => acc.includes(id));
          const disIdx = ids.indexOf(tc.disfavoredId as ComponentId);
          if (winIdx >= 0 && (disIdx === -1 || winIdx < disIdx)) pairwiseOk++;
          else failures.push(`${tc.id}: pairwise ${tc.disfavoredId} beat acceptable winner`);
        }
      }
      return {
        total: subset.length,
        positiveCount: posN,
        top1AcceptableAccuracy: posN ? Number((top1Hits / posN).toFixed(4)) : 1,
        top3AcceptableCoverage: posN ? Number((top3Hits / posN).toFixed(4)) : 1,
        mrr: posN ? Number((mrrSum / posN).toFixed(4)) : 1,
        ndcgAt5: posN ? Number((ndcg5Sum / posN).toFixed(4)) : 1,
        pairwisePreferenceAccuracy: pairwiseN ? Number((pairwiseOk / pairwiseN).toFixed(4)) : 1,
        pairwiseDenom: pairwiseN,
        constraintViolationRate: Number((violations / subset.length).toFixed(4)),
        correctAbstentionRate: abstN ? Number((abstOk / abstN).toFixed(4)) : 1,
        abstentionDenom: abstN,
        determinismRate: Number((deterministicOk / subset.length).toFixed(4)),
        explanationFidelity: Number((explainedOk / subset.length).toFixed(4)),
        failures,
      };
    };

    const overall = evalCached(allCases);
    const dev = evalCached(allCases.filter((c) => c.split === 'dev'));
    const heldOut = evalCached(allCases.filter((c) => c.split === 'held-out'));

    console.log('[RANKING-BENCHMARK]', JSON.stringify({ overall, dev, heldOut }));

    expect(overall.failures).toEqual([]);
    expect(overall.constraintViolationRate).toBe(0);
    expect(overall.determinismRate).toBe(1);
    expect(overall.explanationFidelity).toBe(1);
    expect(overall.correctAbstentionRate).toBe(1);
    expect(overall.top1AcceptableAccuracy).toBeGreaterThanOrEqual(0.95);
    expect(overall.top3AcceptableCoverage).toBeGreaterThanOrEqual(0.98);
    expect(overall.pairwisePreferenceAccuracy).toBe(1);
    expect(heldOut.top1AcceptableAccuracy).toBeGreaterThanOrEqual(0.95);

    // Explicitly verify FU-15 retrieval + ranking separation
    const fu15Disc = reg.discover({ text: 'risky action delete dialog' });
    expect(fu15Disc.matches.some((m) => m.descriptor.id === 'CMP-MODL-DESTRUCTIVE-CONFIRM')).toBe(
      true,
    );
    const fu15Rank = reg.rankSlotCandidates({
      slotId: 'fu-15',
      slotRole: 'Risky irreversible delete confirmation dialog',
      required: true,
      isDestructiveContext: true,
      discoveryResult: fu15Disc,
    });
    expect(fu15Rank.selectedTopComponentId).toBe('CMP-MODL-DESTRUCTIVE-CONFIRM');

    // Prove Phase 10.4 diverges from Phase 10.3 discovery relevance (deprecation re-ranks & drops maintenanceStatus <= 2.5!)
    const discTbl = reg.discover({ categories: ['tables'] });
    const topDiscId = discTbl.matches[0]!.descriptor.id;
    const rankTbl = reg.rankSlotCandidates({
      slotId: 'div-tbl',
      slotRole: 'Sortable table',
      required: true,
      expectedCategory: 'tables',
      discoveryResult: discTbl,
      projectContext: {
        deprecationNotes: { [topDiscId]: 'Deprecated in app v2.' },
      },
    });
    expect(rankTbl.selectedTopComponentId).not.toBe(topDiscId);
    const depMaintEval = rankTbl.rankedCandidates
      .find((c) => c.componentId === topDiscId)!
      .criterionEvaluations.find((e) => e.criterion === 'maintenanceStatus')!;
    expect(depMaintEval.score).toBeLessThanOrEqual(2.5);
    expect(depMaintEval.verificationStatus).toBe('PROJECT_VERIFIED');
    expect(rankTbl.rankedCandidates.some((c) => (c.rankDeltaFromDiscovery ?? 0) !== 0)).toBe(true);

    // Multi-slot ranking + Contract 47 schema round-trip
    const multi = reg.rankPageSlots([
      {
        slotId: 'ms-nav',
        slotRole: 'Header nav',
        required: true,
        discoveryResult: reg.discover({ ids: ['CMP-NAV-HEADER-BAR'] }),
      },
      {
        slotId: 'ms-tbl',
        slotRole: 'Sortable table',
        required: true,
        discoveryResult: reg.discover({ ids: ['CMP-TBL-SORTABLE'] }),
      },
    ]);
    MultiSlotRankingResultSchema.parse(multi);
    expect(multi.slotRankings.length).toBe(2);
    expect(() => {
      (multi as { blockedSlots: string[] }).blockedSlots.push('mutated');
    }).toThrow();
  }, 30_000);
});

describe('Phase 10.5 — Intelligent Component Composition Engine & CDR (Contract 48)', () => {
  it('passes all 64 labelled composition benchmark cases (dev + held-out) including 6 dimensions, 12 anti-template rules, and cross-page checks', () => {
    const reg = getCanonicalComponentRegistry();
    const cases = buildCompositionBenchmarkCases();
    expect(cases.length).toBeGreaterThanOrEqual(60);

    const makeRank = (opts: {
      slotId: string;
      slotRole: string;
      query: DiscoveryQuery;
      lockedComponentId?: ComponentId;
      isDestructiveContext?: boolean;
      isDataHeavy?: boolean;
      visualDirectionIds?: VisualDirectionId[];
      zeroDependenciesOnly?: boolean;
      allowRestrictedLicenses?: boolean;
    }) =>
      reg.rankSlotCandidates({
        slotId: opts.slotId,
        slotRole: opts.slotRole,
        required: true,
        isDestructiveContext: Boolean(opts.isDestructiveContext),
        isDataHeavy: Boolean(opts.isDataHeavy),
        zeroDependenciesOnly: Boolean(opts.zeroDependenciesOnly),
        allowRestrictedLicenses: Boolean(opts.allowRestrictedLicenses),
        ...(opts.visualDirectionIds ? { visualDirectionIds: opts.visualDirectionIds } : {}),
        ...(opts.lockedComponentId ? { lockedComponentId: opts.lockedComponentId } : {}),
        discoveryResult: reg.discover(opts.query),
      });

    const evalSplit = (subset: typeof cases) => {
      let okOutcome = 0;
      let antiOk = 0;
      let antiN = 0;
      let vizDiagOk = 0;
      let vizDiagN = 0;
      let dimDiagOk = 0;
      let dimDiagN = 0;
      let detOk = 0;
      let xpOk = 0;
      let xpN = 0;
      const failures: string[] = [];

      for (const tc of subset) {
        const req = tc.buildRequest({
          rank: makeRank,
          registryHash: reg.getSnapshot().registryHash,
        });
        const r1 = reg.composePage(req);
        const r2 = reg.composePage(req);
        CompositionDecisionRecordSchema.parse(r1);
        if (r1.decisionHash === r2.decisionHash) detOk++;
        else failures.push(`${tc.id}: non-deterministic CDR hash`);

        if (tc.expectedOutcome.includes(r1.outcome)) okOutcome++;
        else
          failures.push(`${tc.id}: outcome ${r1.outcome} not in [${tc.expectedOutcome.join(',')}]`);

        if (tc.expectVizApplicability) {
          const d6 = r1.dimensionEvaluations.find(
            (d) => d.dimension === 'dataVisualizationConsistency',
          )!;
          if (d6.applicability !== tc.expectVizApplicability) {
            failures.push(
              `${tc.id}: viz applicability ${d6.applicability} != ${tc.expectVizApplicability}`,
            );
          }
        }
        if (tc.expectAntiTemplateRule) {
          antiN++;
          if (r1.antiTemplateFindings.some((f) => f.ruleId === tc.expectAntiTemplateRule)) antiOk++;
          else failures.push(`${tc.id}: missing anti-template rule ${tc.expectAntiTemplateRule}`);
        }
        if (tc.expectVizDiagCode) {
          vizDiagN++;
          const d6 = r1.dimensionEvaluations.find(
            (d) => d.dimension === 'dataVisualizationConsistency',
          )!;
          if (d6.diagnostics.some((d) => d.code === tc.expectVizDiagCode)) vizDiagOk++;
          else failures.push(`${tc.id}: missing viz diag ${tc.expectVizDiagCode}`);
        }
        if (tc.expectDimDiagCode) {
          dimDiagN++;
          if (
            r1.dimensionEvaluations.some((dm) =>
              dm.diagnostics.some((d) => d.code === tc.expectDimDiagCode),
            )
          ) {
            dimDiagOk++;
          } else {
            failures.push(`${tc.id}: missing dim diag ${tc.expectDimDiagCode}`);
          }
        }
        if (tc.expectNavMultiValid) {
          if (
            !r1.technicalFitSummary.accessibilityFindings.some(
              (f) => f.code === 'A11Y-NAV-LABELLED-MULTI',
            )
          ) {
            failures.push(`${tc.id}: dual labelled nav not acknowledged valid`);
          }
        }
        if (tc.expectConsistentCrossPage !== undefined) {
          xpN++;
          if (r1.crossPageConsistency.consistent === tc.expectConsistentCrossPage) xpOk++;
          else
            failures.push(
              `${tc.id}: crossPage ${r1.crossPageConsistency.consistent} != ${tc.expectConsistentCrossPage}`,
            );
        }
        // Confirmed repeated KPI cards must NOT trigger card-soup warning!
        if (tc.id === 'CB-NU-CARDS-CONF') {
          if (r1.antiTemplateFindings.some((f) => f.ruleId === 'excessive-card-fragmentation')) {
            failures.push(`${tc.id}: falsely flagged confirmed KPI cards`);
          }
        }
      }
      return {
        total: subset.length,
        outcomeAccuracy: Number((okOutcome / subset.length).toFixed(4)),
        determinismRate: Number((detOk / subset.length).toFixed(4)),
        antiTemplateRecall: antiN ? Number((antiOk / antiN).toFixed(4)) : 1,
        vizDiagRecall: vizDiagN ? Number((vizDiagOk / vizDiagN).toFixed(4)) : 1,
        dimDiagRecall: dimDiagN ? Number((dimDiagOk / dimDiagN).toFixed(4)) : 1,
        crossPageAccuracy: xpN ? Number((xpOk / xpN).toFixed(4)) : 1,
        failures,
      };
    };

    const overall = evalSplit(cases);
    const dev = evalSplit(cases.filter((c) => c.split === 'dev'));
    const heldOut = evalSplit(cases.filter((c) => c.split === 'held-out'));
    console.log('[COMPOSITION-BENCHMARK]', JSON.stringify({ overall, dev, heldOut }));

    expect(overall.failures).toEqual([]);
    expect(overall.outcomeAccuracy).toBe(1);
    expect(overall.determinismRate).toBe(1);
    expect(overall.antiTemplateRecall).toBe(1);
    expect(overall.vizDiagRecall).toBe(1);
    expect(overall.dimDiagRecall).toBe(1);
    expect(overall.crossPageAccuracy).toBe(1);
  });

  it('proves global optimizer properties: rank-6+ feasibility, greedy vs global, oracle exactness, budget exhaustion, optional anti-inflation, deduplication, and reordering invariance', () => {
    const base = getCanonicalComponentRegistry();
    const tblBase = base.getById('CMP-TBL-BASIC-DATA')!;

    // Build 5 top-ranked conflicting candidates (each requires '@conflict/pkg-a') + 1 rank-6 zero-dep feasible candidate
    const mkCustom = (
      id: ComponentId,
      depPkg?: string,
      reqChild?: ComponentId,
    ): ComponentDescriptor => ({
      ...structuredClone(tblBase),
      id,
      name: `Synthetic ${id}`,
      runtimeDependencies: depPkg
        ? [
            {
              packageName: depPkg,
              scope: 'required-when-implemented',
              spdxId: 'MIT',
              installedInWorkspace: false,
              reason: 'Test required dep.',
            },
          ]
        : [],
      compositionRelations: reqChild
        ? [{ targetId: reqChild, relation: 'uses-primitive', required: true }]
        : [],
      metadata: {
        ...structuredClone(tblBase.metadata!),
        dependencyProfile: {
          ...structuredClone(tblBase.metadata!.dependencyProfile),
          zeroDependencyPattern: !depPkg,
          requiredDependencies: depPkg
            ? [
                {
                  packageName: depPkg,
                  spdxId: 'MIT',
                  localAvailability: 'NOT_INSTALLED',
                  approvalRequired: true,
                  reason: 'Test required dep.',
                },
              ]
            : [],
          adoptionReadiness: depPkg ? 'APPROVAL_REQUIRED' : 'IMMEDIATELY_COMPATIBLE',
        },
      },
    });

    const synth = [
      mkCustom('CMP-TBL-SYNTH-A' as ComponentId, '@conflict/pkg-a'),
      mkCustom('CMP-TBL-SYNTH-B' as ComponentId, '@conflict/pkg-a'),
      mkCustom('CMP-TBL-SYNTH-C' as ComponentId, '@conflict/pkg-a'),
      mkCustom('CMP-TBL-SYNTH-D' as ComponentId, '@conflict/pkg-a'),
      mkCustom('CMP-TBL-SYNTH-E' as ComponentId, '@conflict/pkg-a'),
      mkCustom('CMP-TBL-SYNTH-F' as ComponentId), // rank 6 zero-dep lifesaver!
    ];
    const ext = base.extend(synth);

    const disc6 = ext.discover({
      ids: synth.map((x) => x.id),
    });
    const baseRank = ext.rankSlotCandidates({
      slotId: 's6',
      slotRole: 'Table slot',
      expectedCategory: 'tables',
      required: true,
      allowApprovalRequiredDeps: true,
      weightOverrides: {
        maintenanceStatus: 0.6,
        dependencyCost: 0.01,
        functionalSuitability: 0.39,
      },
      projectContext: {
        // Legitimately lowers CMP-TBL-SYNTH-F to rank 6 without tampering rankingHash/scores!
        deprecationNotes: { 'CMP-TBL-SYNTH-F': 'Legacy fallback pattern.' },
      },
      discoveryResult: disc6,
    });
    expect(baseRank.rankedCandidates[5]!.componentId).toBe('CMP-TBL-SYNTH-F');

    // Force ADAPTIVE_BEAM with initialBeamPerSlot=5: equivalence-bucket preservation MUST find rank-6!
    const r6Res = ext.composePage({
      pageId: 'rank6-test',
      pageTitle: 'Rank-6 Feasible Test',
      pageArchetype: 'DASHBOARD',
      requiredRequirementIds: [],
      allowApprovalRequiredDeps: false,
      searchOptions: {
        exactThreshold: 1,
        initialBeamPerSlot: 5,
        maxBeamWidth: 8,
        maxSearchStates: 100,
      },
      slots: [
        {
          slotId: 's6',
          slotRole: 'Table slot',
          pageRegion: 'main',
          required: true,
          requirementIds: [],
          ranking: baseRank,
        },
      ],
    });
    expect(['COMPOSED', 'COMPOSED_WITH_CONDITIONS']).toContain(r6Res.outcome);
    expect(r6Res.selectedAssignments[0]!.componentId).toBe('CMP-TBL-SYNTH-F');
    expect(r6Res.searchReport.greedyComparison.feasible).toBe(false);
    expect(r6Res.searchReport.expansionPasses).toBe(1);

    // Search budget exhaustion MUST report SEARCH_BUDGET_EXHAUSTED (NOT NO_VIABLE_COMPOSITION!)
    const baseRankS1 = ext.rankSlotCandidates({
      slotId: 's1',
      slotRole: 'Table A',
      expectedCategory: 'tables',
      required: true,
      allowApprovalRequiredDeps: true,
      discoveryResult: disc6,
    });
    const baseRankS2 = ext.rankSlotCandidates({
      slotId: 's2',
      slotRole: 'Table B',
      expectedCategory: 'tables',
      required: true,
      allowApprovalRequiredDeps: true,
      discoveryResult: disc6,
    });
    const budgetRes = ext.composePage({
      pageId: 'budget-test',
      pageTitle: 'Exhausted Budget Test',
      pageArchetype: 'DASHBOARD',
      requiredRequirementIds: [],
      allowApprovalRequiredDeps: false,
      searchOptions: {
        exactThreshold: 1,
        initialBeamPerSlot: 2,
        maxBeamWidth: 2,
        maxSearchStates: 1,
      },
      slots: [
        {
          slotId: 's1',
          slotRole: 'Table A',
          pageRegion: 'main',
          required: true,
          requirementIds: [],
          ranking: baseRankS1,
        },
        {
          slotId: 's2',
          slotRole: 'Table B',
          pageRegion: 'main',
          required: true,
          requirementIds: [],
          ranking: baseRankS2,
        },
      ],
    });
    expect(budgetRes.outcome).toBe('SEARCH_BUDGET_EXHAUSTED');
    expect(budgetRes.searchReport.budgetExhausted).toBe(true);
    expect(budgetRes.searchReport.exactnessClaim).toBe('INCOMPLETE_DUE_TO_BUDGET');

    // Shared dependency deduplication across 2 slots using same '@conflict/pkg-a'
    const dedupRes = ext.composePage({
      pageId: 'dedup-test',
      pageTitle: 'Shared Dep Dedup',
      pageArchetype: 'DASHBOARD',
      requiredRequirementIds: [],
      maxDependencyCount: 1,
      allowApprovalRequiredDeps: true,
      slots: [
        {
          slotId: 'd1',
          slotRole: 'Table 1',
          pageRegion: 'main',
          required: true,
          requirementIds: [],
          ranking: ext.rankSlotCandidates({
            slotId: 'd1',
            slotRole: 'Table 1',
            required: true,
            discoveryResult: ext.discover({ ids: ['CMP-TBL-SYNTH-A' as ComponentId] }),
          }),
        },
        {
          slotId: 'd2',
          slotRole: 'Table 2',
          pageRegion: 'main',
          required: true,
          requirementIds: [],
          ranking: ext.rankSlotCandidates({
            slotId: 'd2',
            slotRole: 'Table 2',
            required: true,
            discoveryResult: ext.discover({ ids: ['CMP-TBL-SYNTH-B' as ComponentId] }),
          }),
        },
      ],
    });
    expect(dedupRes.dependencyLedger.length).toBe(1);
    expect(dedupRes.dependencyLedger[0]!.usedByComponentIds.length).toBe(2);

    // Optional slot score anti-inflation: adding unlinked optional slot MUST NOT increase score!
    const coreSlot: CompositionPageSlotSpec = {
      slotId: 'core',
      slotRole: 'Main table',
      pageRegion: 'main',
      required: true,
      requirementIds: ['REQ-1'],
      ranking: base.rankSlotCandidates({
        slotId: 'core',
        slotRole: 'Sortable table',
        required: true,
        discoveryResult: base.discover({ ids: ['CMP-TBL-SORTABLE'] }),
      }),
    };
    const slim = base.composePage({
      pageId: 'anti-inf',
      pageTitle: 'Slim',
      pageArchetype: 'GENERAL',
      requiredRequirementIds: ['REQ-1'],
      slots: [coreSlot],
    });
    const bloated = base.composePage({
      pageId: 'anti-inf',
      pageTitle: 'Bloated',
      pageArchetype: 'GENERAL',
      requiredRequirementIds: ['REQ-1'],
      slots: [
        coreSlot,
        {
          slotId: 'opt-extra',
          slotRole: 'Unrequested overlay',
          pageRegion: 'overlay-layer',
          required: false,
          requirementIds: [],
          ranking: base.rankSlotCandidates({
            slotId: 'opt-extra',
            slotRole: 'Tooltip',
            required: false,
            discoveryResult: base.discover({ ids: ['CMP-OVRL-TOOLTIP'] }),
          }),
        },
      ],
    });
    expect(bloated.totalGlobalScore!).toBeLessThan(slim.totalGlobalScore!);

    // Independent exhaustive DFS oracle agreement + candidate reordering invariance
    const rNav = base.rankSlotCandidates({
      slotId: 'o-nav',
      slotRole: 'Navigation',
      required: true,
      discoveryResult: base.discover({ ids: ['CMP-NAV-HEADER-BAR', 'CMP-NAV-SIDEBAR'] }),
    });
    const rTbl = base.rankSlotCandidates({
      slotId: 'o-tbl',
      slotRole: 'Table',
      required: true,
      discoveryResult: base.discover({
        ids: ['CMP-TBL-SORTABLE', 'CMP-TBL-BASIC-DATA', 'CMP-TBL-FILTERABLE'],
      }),
    });
    const oracleReq: PageCompositionRequest = {
      pageId: 'oracle',
      pageTitle: 'Oracle Check',
      pageArchetype: 'DASHBOARD',
      requiredRequirementIds: [],
      designSystemContext: { directionIds: ['VDIR-SWISS'], targetDensity: 'BALANCED' },
      slots: [
        {
          slotId: 'o-nav',
          slotRole: 'Navigation',
          pageRegion: 'header',
          required: true,
          landmarkLabel: 'Primary',
          requirementIds: [],
          ranking: rNav,
        },
        {
          slotId: 'o-tbl',
          slotRole: 'Table',
          pageRegion: 'main',
          required: true,
          requirementIds: [],
          ranking: rTbl,
        },
      ],
    };
    const solved = base.composePage(oracleReq);
    // Reversed candidate ordering yields identical CDR hash and winner!
    const reversedReq: PageCompositionRequest = {
      ...oracleReq,
      slots: oracleReq.slots.map((s) => ({
        ...s,
        ranking: { ...s.ranking, rankedCandidates: [...s.ranking.rankedCandidates].reverse() },
      })),
    };
    const reversed = base.composePage(reversedReq);
    expect(reversed.selectedAssignments.map((a) => a.componentId)).toEqual(
      solved.selectedAssignments.map((a) => a.componentId),
    );
    expect(solved.searchReport.strategy).toBe('EXACT_EXHAUSTIVE');
    expect(solved.searchReport.optimalityGap).toBe(0);

    // Independent brute-force oracle verification over all 2×3 = 6 combinations
    const byId = new Map(base.listAll().map((d) => [d.id, d]));
    let oracleBestScore = -1;
    for (const c1 of rNav.rankedCandidates) {
      for (const c2 of rTbl.rankedCandidates) {
        const ev = scoreCompositionAssignment(
          byId,
          [
            { slot: oracleReq.slots[0]!, descriptor: byId.get(c1.componentId)!, ranked: c1 },
            { slot: oracleReq.slots[1]!, descriptor: byId.get(c2.componentId)!, ranked: c2 },
          ],
          oracleReq,
        );
        if (ev.invariant.passed && ev.totalGlobalScore > oracleBestScore) {
          oracleBestScore = ev.totalGlobalScore;
        }
      }
    }
    expect(solved.totalGlobalScore).toBeCloseTo(oracleBestScore, 4);

    // Required child expansion introducing conflict (CMP-TBL-PARENT requires CMP-TBL-RESTRICTED child)
    const childRestricted = {
      ...mkCustom('CMP-TBL-CHILD-RESTR' as ComponentId),
      license: {
        status: 'APPROVED_WITH_RESTRICTIONS' as const,
        obligations: ['Requires legal approval'],
        notes: 'Synthetic restricted child.',
      },
    };
    const parentWithRestrictedChild = mkCustom(
      'CMP-TBL-PARENT-LINK' as ComponentId,
      undefined,
      'CMP-TBL-CHILD-RESTR' as ComponentId,
    );
    const childReg = base.extend([childRestricted, parentWithRestrictedChild]);
    const childConflictRes = childReg.composePage({
      pageId: 'child-conflict',
      pageTitle: 'Child Conflict Test',
      pageArchetype: 'DASHBOARD',
      requiredRequirementIds: [],
      allowRestrictedLicenses: false,
      slots: [
        {
          slotId: 'p',
          slotRole: 'Parent table',
          pageRegion: 'main',
          required: true,
          requirementIds: [],
          ranking: childReg.rankSlotCandidates({
            slotId: 'p',
            slotRole: 'Parent table',
            required: true,
            allowRestrictedLicenses: true,
            discoveryResult: childReg.discover({ ids: ['CMP-TBL-PARENT-LINK' as ComponentId] }),
          }),
        },
      ],
    });
    expect(childConflictRes.outcome).toBe('NO_VIABLE_COMPOSITION');

    // Equal-score tie compositions report TIE_REQUIRES_APPROVAL
    const tieA = mkCustom('CMP-TBL-TIE-A' as ComponentId);
    const tieB = mkCustom('CMP-TBL-TIE-B' as ComponentId);
    const tieReg = base.extend([tieA, tieB]);
    const tieRanking = tieReg.rankSlotCandidates({
      slotId: 't',
      slotRole: 'Table',
      required: true,
      tieThreshold: 0,
      discoveryResult: tieReg.discover({
        ids: ['CMP-TBL-TIE-A' as ComponentId, 'CMP-TBL-TIE-B' as ComponentId],
      }),
    });
    expect(tieRanking.outcome).toBe('TIE_REQUIRES_APPROVAL');
    const tieRes = tieReg.composePage({
      pageId: 'tie-comp',
      pageTitle: 'Tie Composition',
      pageArchetype: 'DASHBOARD',
      requiredRequirementIds: [],
      slots: [
        {
          slotId: 't',
          slotRole: 'Table',
          pageRegion: 'main',
          required: true,
          requirementIds: [],
          ranking: tieRanking,
        },
      ],
    });
    expect(tieRes.outcome).toBe('TIE_REQUIRES_APPROVAL');
    expect(tieRes.rejectedAlternatives.some((a) => a.disposition === 'TIE_ALTERNATIVE')).toBe(true);

    // Cross-phase Phase 06 bridge + C38 seed boundary preservation check
    const mapped = mapDiscoveredProjectComponent(
      {
        name: 'LegacyHeader',
        filePath: 'src/components/LegacyHeader.tsx',
        exportType: 'named',
        propsCount: 2,
        usesClientDirective: false,
        hasInlineStyles: false,
        usesCssClasses: true,
        lineCount: 40,
        kind: 'function',
      },
      {
        id: 'CMP-NAV-LEGACY-HEADER',
        primaryCategory: 'navigation',
        description: 'Existing brownfield project header discovered via Phase 06 AST scan.',
        semanticPurpose: 'Preserves existing site navigation header in brownfield project.',
        problemAddressed: 'Reuses project-owned navigation shell without replacement.',
        templateDescriptor: base.getById('CMP-NAV-HEADER-BAR'),
      },
    );
    expect(mapped.metadata?.accessibilityStatus.runtimeVerified).toBe(false);
    expect(C38_SEED_TOKEN_PATHS.size).toBe(4);
    const cardRes = base.composePage({
      pageId: 'c38-check',
      pageTitle: 'C38 Seed Transparency',
      pageArchetype: 'GENERAL',
      requiredRequirementIds: [],
      slots: [
        {
          slotId: 'c',
          slotRole: 'Content card',
          pageRegion: 'main',
          required: true,
          requirementIds: [],
          ranking: base.rankSlotCandidates({
            slotId: 'c',
            slotRole: 'Content card',
            required: true,
            discoveryResult: base.discover({ ids: ['CMP-CARD-CONTENT'] }),
          }),
        },
      ],
    });
    expect(cardRes.c38SeedRolesUsed.every((s) => C38_SEED_TOKEN_PATHS.has(s))).toBe(true);
    expect(cardRes.limitations.some((l) => l.includes('zero executable component code'))).toBe(
      true,
    );
  });

  it('enforces all Phase 2 zero-trust P1 remediations (granularity, slotId/hash integrity, large weights, destructive exclusion, locked exclusions, rank-10+ feasibility)', () => {
    const reg = getCanonicalComponentRegistry();

    // 1. RG-GRANULARITY: dashboard shells never enter focused table/chart slots even under max design fit
    const tblRank = reg.rankSlotCandidates({
      slotId: 'gran-tbl',
      slotRole: 'Sortable ledger table',
      expectedCategory: 'tables',
      required: true,
      visualDirectionIds: ['VDIR-DATA-DENSE'],
      weightOverrides: { designCompatibility: 0.9, functionalSuitability: 0.1 },
      discoveryResult: reg.discover({ categories: ['tables'] }),
    });
    expect(tblRank.rankedCandidates.some((c) => c.componentId === 'CMP-DASH-ANALYTICAL')).toBe(
      false,
    );
    expect(
      tblRank.eliminatedCandidates
        .find((c) => c.componentId === 'CMP-DASH-ANALYTICAL')
        ?.failedGates.includes('RG-GRANULARITY'),
    ).toBe(true);

    const formRank = reg.rankSlotCandidates({
      slotId: 'gran-form',
      slotRole: 'Standalone contact form',
      expectedCategory: 'forms',
      required: true,
      discoveryResult: reg.discover({ categories: ['forms'] }),
    });
    expect(formRank.rankedCandidates.some((c) => c.componentId === 'CMP-MODL-FORM-DIALOG')).toBe(
      false,
    );

    const cardRank = reg.rankSlotCandidates({
      slotId: 'gran-card',
      slotRole: 'Product summary card',
      expectedCategory: 'cards',
      required: true,
      discoveryResult: reg.discover({ categories: ['cards'] }),
    });
    expect(cardRank.rankedCandidates.some((c) => c.componentId === 'CMP-ECOM-PRODUCT-DETAIL')).toBe(
      false,
    );

    // 2. CG-PROV-SLOTID & CG-PROV-INT: foreign slotId and tampered rankingHash/score rejected
    const foreignSlotRes = reg.composePage({
      pageId: 'p-foreign-slot',
      pageTitle: 'Foreign Slot Check',
      pageArchetype: 'GENERAL',
      requiredRequirementIds: [],
      slots: [
        {
          slotId: 'other-slot',
          slotRole: 'Table',
          pageRegion: 'main',
          required: true,
          requirementIds: [],
          ranking: tblRank,
        },
      ],
    });
    expect(foreignSlotRes.outcome).toBe('BLOCKED_PROVENANCE');

    const tamperedHashRes = reg.composePage({
      pageId: 'p-tampered-hash',
      pageTitle: 'Tampered Hash Check',
      pageArchetype: 'GENERAL',
      requiredRequirementIds: [],
      slots: [
        {
          slotId: 'gran-tbl',
          slotRole: 'Table',
          pageRegion: 'main',
          required: true,
          requirementIds: [],
          ranking: { ...tblRank, rankingHash: 'f'.repeat(64) },
        },
      ],
    });
    expect(tamperedHashRes.outcome).toBe('BLOCKED_PROVENANCE');

    const tamperedScoreRes = reg.composePage({
      pageId: 'p-tampered-score',
      pageTitle: 'Tampered Score Check',
      pageArchetype: 'GENERAL',
      requiredRequirementIds: [],
      slots: [
        {
          slotId: 'gran-tbl',
          slotRole: 'Table',
          pageRegion: 'main',
          required: true,
          requirementIds: [],
          ranking: {
            ...tblRank,
            rankedCandidates: [
              { ...tblRank.rankedCandidates[0]!, totalWeightedScore: 9.99 },
              ...tblRank.rankedCandidates.slice(1),
            ],
          },
        },
      ],
    });
    expect(tamperedScoreRes.outcome).toBe('BLOCKED_PROVENANCE');

    // 3. Large finite positive weight ratios normalize cleanly (RawRankingWeightsSchema)
    const bigW = reg.rankSlotCandidates({
      slotId: 'big-w',
      slotRole: 'Table',
      expectedCategory: 'tables',
      required: true,
      weightOverrides: { accessibility: 1e9 },
      discoveryResult: reg.discover({ ids: ['CMP-TBL-SORTABLE'] }),
    });
    expect(bigW.effectiveWeights.accessibility).toBe(1);

    // 4. Negated destructive confirmation dialog must NOT return CMP-MODL-DESTRUCTIVE-CONFIRM
    const noDestr = reg.discover({
      naturalLanguageQuery: 'Do not show a destructive confirmation dialog.',
    });
    expect(noDestr.status).toBe('NO_COMPATIBLE_COMPONENTS');
    expect(noDestr.parsedNaturalLanguage?.detectedExclusions).toContain('no-destructive-confirm');
    expect(noDestr.matches.some((m) => m.descriptor.id === 'CMP-MODL-DESTRUCTIVE-CONFIRM')).toBe(
      false,
    );

    // 5. Locked brownfield carousel under page-level noCarousels fails closed
    const carRank = reg.rankSlotCandidates({
      slotId: 'lk-car',
      slotRole: 'Interactive',
      required: true,
      discoveryResult: reg.discover({ ids: ['CMP-INT-CAROUSEL'] }),
    });
    const lkBlocked = reg.composePage({
      pageId: 'lk-blocked',
      pageTitle: 'Locked Excluded Carousel',
      pageArchetype: 'GENERAL',
      requiredRequirementIds: [],
      noCarousels: true,
      slots: [
        {
          slotId: 'lk-car',
          slotRole: 'Interactive',
          pageRegion: 'main',
          required: true,
          lockedComponentId: 'CMP-INT-CAROUSEL',
          requirementIds: [],
          ranking: carRank,
        },
      ],
    });
    expect(lkBlocked.outcome).toBe('NO_VIABLE_COMPOSITION');

    // 6. Rank-10 globally necessary candidate survives equivalence-bucket adaptive beam search
    const tblBase = reg.getById('CMP-TBL-BASIC-DATA')!;
    const mk10 = (id: ComponentId, depPkg?: string): ComponentDescriptor => ({
      ...structuredClone(tblBase),
      id,
      name: `Syn10 ${id}`,
      runtimeDependencies: depPkg
        ? [
            {
              packageName: depPkg,
              scope: 'required-when-implemented',
              spdxId: 'MIT',
              installedInWorkspace: false,
              reason: 'Test required dep.',
            },
          ]
        : [],
      metadata: {
        ...structuredClone(tblBase.metadata!),
        dependencyProfile: {
          ...structuredClone(tblBase.metadata!.dependencyProfile),
          zeroDependencyPattern: !depPkg,
          requiredDependencies: depPkg
            ? [
                {
                  packageName: depPkg,
                  spdxId: 'MIT',
                  localAvailability: 'NOT_INSTALLED',
                  approvalRequired: true,
                  reason: 'Test required dep.',
                },
              ]
            : [],
          adoptionReadiness: depPkg ? 'APPROVAL_REQUIRED' : 'IMMEDIATELY_COMPATIBLE',
        },
      },
    });
    const ten = [
      ...Array.from({ length: 9 }, (_, i) =>
        mk10(`CMP-TBL-TEN-${i + 1}` as ComponentId, '@conflict/ten-pkg'),
      ),
      mk10('CMP-TBL-TEN-10' as ComponentId),
    ];
    const ext10 = reg.extend(ten);
    const rk10 = ext10.rankSlotCandidates({
      slotId: 'ten-slot',
      slotRole: 'Table slot',
      expectedCategory: 'tables',
      required: true,
      allowApprovalRequiredDeps: true,
      weightOverrides: {
        maintenanceStatus: 0.6,
        dependencyCost: 0.01,
        functionalSuitability: 0.39,
      },
      projectContext: { deprecationNotes: { 'CMP-TBL-TEN-10': 'Legacy zero-dep fallback.' } },
      discoveryResult: ext10.discover({ ids: ten.map((x) => x.id) }),
    });
    expect(rk10.rankedCandidates[9]!.componentId).toBe('CMP-TBL-TEN-10');
    const c10 = ext10.composePage({
      pageId: 'rank10-test',
      pageTitle: 'Rank-10 Feasible',
      pageArchetype: 'DASHBOARD',
      requiredRequirementIds: [],
      allowApprovalRequiredDeps: false,
      searchOptions: {
        exactThreshold: 1,
        initialBeamPerSlot: 5,
        maxBeamWidth: 8,
        maxSearchStates: 100,
      },
      slots: [
        {
          slotId: 'ten-slot',
          slotRole: 'Table slot',
          pageRegion: 'main',
          required: true,
          requirementIds: [],
          ranking: rk10,
        },
      ],
    });
    expect(['COMPOSED', 'COMPOSED_WITH_CONDITIONS']).toContain(c10.outcome);
    expect(c10.selectedAssignments[0]!.componentId).toBe('CMP-TBL-TEN-10');
    expect(c10.searchReport.expansionPasses).toBe(1);

    // 7. Direct RG-LICENSE gate on restricted OS-DASH-05 (CMP-DASH-MONITORING)
    const monRank = reg.rankSlotCandidates({
      slotId: 'mon-lic',
      slotRole: 'Monitoring dashboard',
      expectedCategory: 'dashboards',
      required: true,
      allowRestrictedLicenses: false,
      discoveryResult: reg.discover({ ids: ['CMP-DASH-MONITORING', 'CMP-DASH-ANALYTICAL'] }),
    });
    const monElim = monRank.eliminatedCandidates.find(
      (c) => c.componentId === 'CMP-DASH-MONITORING',
    );
    expect(monElim?.failedGates).toContain('RG-LICENSE');

    // 8. Transitive CG-QUARANTINE-CLOSURE: unblocked parent with quarantined required DAG child
    const blockedParentBase = reg.getById('CMP-TBL-SORTABLE' as ComponentId)!;
    const blockedChild: ComponentDescriptor = {
      ...structuredClone(blockedParentBase),
      id: 'CMP-TBL-SYNTH-BLK-CHILD' as ComponentId,
      name: 'Synthetic Blocked Child',
      availabilityStatus: 'ABSTRACT_PATTERN',
      license: {
        ...structuredClone(blockedParentBase.license),
        status: 'BLOCKED_INELIGIBLE',
      },
      metadata: {
        ...structuredClone(blockedParentBase.metadata!),
        licensing: {
          ...structuredClone(blockedParentBase.metadata!.licensing),
          classification: 'QUARANTINED',
        },
      },
    };
    const cleanParent: ComponentDescriptor = {
      ...structuredClone(blockedParentBase),
      id: 'CMP-TBL-SYNTH-PARENT' as ComponentId,
      name: 'Synthetic Parent With Blocked Child',
      compositionRelations: [
        {
          targetId: 'CMP-TBL-SYNTH-BLK-CHILD' as ComponentId,
          relation: 'uses-primitive',
          required: true,
          notes: 'Synthetic quarantine closure test.',
        },
      ],
    };
    const extQ = reg.extend([blockedChild, cleanParent]);
    const qRank = extQ.rankSlotCandidates({
      slotId: 'q-slot',
      slotRole: 'Table slot',
      expectedCategory: 'tables',
      required: true,
      discoveryResult: extQ.discover({ ids: ['CMP-TBL-SYNTH-PARENT'] }),
    });
    const qComp = extQ.composePage({
      pageId: 'q-closure-test',
      pageTitle: 'Quarantine Closure Test',
      pageArchetype: 'DASHBOARD',
      requiredRequirementIds: [],
      slots: [
        {
          slotId: 'q-slot',
          slotRole: 'Table slot',
          pageRegion: 'main',
          required: true,
          requirementIds: [],
          ranking: qRank,
        },
      ],
    });
    expect(qComp.outcome).toBe('NO_VIABLE_COMPOSITION');
    expect(
      qComp.rejectedAlternatives.some((r) => r.rationale.includes('CG-QUARANTINE-CLOSURE')),
    ).toBe(true);
  });
});
