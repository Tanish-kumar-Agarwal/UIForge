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

