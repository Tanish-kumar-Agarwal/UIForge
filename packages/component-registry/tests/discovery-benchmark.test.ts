import { describe, expect, it } from 'vitest';
import { DiscoveryResultSchema, UIForgeError } from '@uiforge/contracts';
import { getCanonicalComponentRegistry } from '../src/index.js';
import {
  DISCOVERY_BENCHMARK_CASES,
  type DiscoveryBenchmarkCase,
} from './fixtures/discovery-benchmark.js';

function evaluateSplit(cases: ReadonlyArray<DiscoveryBenchmarkCase>) {
  const reg = getCanonicalComponentRegistry();
  let p5FixedSum = 0;
  let p5FixedHits = 0;
  let p5FixedSlots = 0;
  let p5AchSum = 0;
  let p5RetSum = 0;
  let p5Denom = 0;
  let r10Sum = 0;
  let r10Denom = 0;
  let mrrSum = 0;
  let mrrDenom = 0;
  let mrrTieAwareSum = 0;
  let mrrRankedSum = 0;
  let mrrRankedDenom = 0;
  let ndcg5Sum = 0;
  let ndcg5Denom = 0;
  let noResultCorrect = 0;
  let noResultTotal = 0;
  let hardViolations = 0;
  let quarantinedLeaks = 0;
  let deterministicPasses = 0;
  const failures: string[] = [];

  for (const tc of cases) {
    const resA = reg.discover(tc.query);
    const resB = reg.discover(tc.query);
    expect(DiscoveryResultSchema.safeParse(resA).success, `Schema fail ${tc.id}`).toBe(true);
    if (JSON.stringify(resA) === JSON.stringify(resB)) deterministicPasses++;
    else failures.push(`${tc.id}: non-deterministic`);

    const ids = resA.matches.map((m) => m.descriptor.id);
    // Verify deduplication
    if (new Set(ids).size !== ids.length) failures.push(`${tc.id}: duplicate IDs returned`);

    // Check status
    if (
      tc.expectedStatus === 'NO_COMPATIBLE_COMPONENTS' ||
      tc.expectedStatus === 'CONFLICTING_CONSTRAINTS' ||
      tc.expectedStatus === 'INSUFFICIENT_QUERY_CONTEXT'
    ) {
      noResultTotal++;
      if (resA.status === tc.expectedStatus && ids.length === 0) noResultCorrect++;
      else
        failures.push(`${tc.id}: expected ${tc.expectedStatus}/0 got ${resA.status}/${ids.length}`);
    } else if (resA.status !== tc.expectedStatus) {
      failures.push(`${tc.id}: status ${resA.status} !== ${tc.expectedStatus}`);
    }

    if (tc.mustHaveWarningSubstr) {
      const okWarn = resA.queryWarnings.some((w) => w.includes(tc.mustHaveWarningSubstr!));
      if (!okWarn) {
        quarantinedLeaks++;
        failures.push(`${tc.id}: missing quarantine warning ${tc.mustHaveWarningSubstr}`);
      }
    }

    // Forbidden IDs = hard constraint violations
    for (const f of tc.forbiddenIds) {
      if (ids.includes(f)) {
        hardViolations++;
        failures.push(`${tc.id}: forbidden ID ${f} returned`);
      }
    }

    // Graded IR metrics on positive cases with labelled relevant IDs
    const relSet = new Set([...tc.requiredIds, ...tc.acceptableIds]);
    if (relSet.size > 0 && resA.matches.length > 0) {
      const top5 = ids.slice(0, 5);
      const top10 = ids.slice(0, 10);
      const p5Hits = top5.filter((id) => relSet.has(id)).length;
      // 1. Conventional fixed-denominator Precision@5 (always / 5)
      p5FixedSum += p5Hits / 5;
      p5FixedHits += p5Hits;
      p5FixedSlots += 5;
      // 2. Achievable-bounded Precision@5 (/ min(5, |Rel|))
      p5AchSum += p5Hits / Math.min(5, relSet.size);
      // 3. Returned-result Precision@5 (/ min(5, returnedCount))
      p5RetSum += p5Hits / Math.min(5, top5.length);
      p5Denom++;

      if (tc.requiredIds.length > 0) {
        const r10Hits = tc.requiredIds.filter((id) => top10.includes(id)).length;
        r10Sum += r10Hits / tc.requiredIds.length;
        r10Denom++;

        const firstRankIdx = ids.findIndex((id) => tc.requiredIds.includes(id));
        const rr = firstRankIdx >= 0 ? 1 / (firstRankIdx + 1) : 0;
        mrrSum += rr;
        mrrDenom++;
        if (firstRankIdx >= 0) {
          const hitScore = resA.matches[firstRankIdx]!.score.totalScore;
          const tiedStart = resA.matches.findIndex((m) => m.score.totalScore === hitScore);
          let tiedEnd = tiedStart;
          while (
            tiedEnd + 1 < resA.matches.length &&
            resA.matches[tiedEnd + 1]!.score.totalScore === hitScore
          ) {
            tiedEnd++;
          }
          const block = resA.matches.slice(tiedStart, tiedEnd + 1);
          const relInBlock = block.filter((m) => tc.requiredIds.includes(m.descriptor.id)).length;
          if (relInBlock === 0) mrrTieAwareSum += rr;
          else {
            let pNone = 1;
            let expRR = 0;
            for (let off = 0; off <= block.length - relInBlock; off++) {
              expRR += (pNone * (relInBlock / (block.length - off))) / (tiedStart + 1 + off);
              pNone *= (block.length - relInBlock - off) / (block.length - off);
            }
            mrrTieAwareSum += expRR;
          }
        }
        // Eligible first-result ranked cases: queries carrying an explicit ranking signal
        // (text, NL query, visual direction, visual style, or preference filter) rather than flat unranked category/filter ties
        const hasRankingIntent = Boolean(
          tc.query.text ||
          tc.query.naturalLanguageQuery ||
          tc.query.visualDirectionIds?.length ||
          tc.query.visualStyles?.length ||
          tc.query.preferredCapabilities?.length ||
          tc.query.preferredAccessibilityCapabilities?.length ||
          tc.query.preferredResponsive?.length ||
          tc.query.preferredFramework,
        );
        if (hasRankingIntent) {
          mrrRankedSum += rr;
          mrrRankedDenom++;
        }

        // nDCG@5 (required=2, acceptable=1)
        const dcg = top5.reduce((acc, id, idx) => {
          const g = tc.requiredIds.includes(id) ? 2 : tc.acceptableIds.includes(id) ? 1 : 0;
          return acc + (Math.pow(2, g) - 1) / Math.log2(idx + 2);
        }, 0);
        const idealGains = [...tc.requiredIds.map(() => 2), ...tc.acceptableIds.map(() => 1)]
          .sort((a, b) => b - a)
          .slice(0, 5);
        const idcg = idealGains.reduce(
          (acc, g, idx) => acc + (Math.pow(2, g) - 1) / Math.log2(idx + 2),
          0,
        );
        if (idcg > 0) {
          ndcg5Sum += dcg / idcg;
          ndcg5Denom++;
        }
      }
    }
  }

  return {
    total: cases.length,
    precisionAt5Fixed: p5Denom ? p5FixedSum / p5Denom : 1,
    precisionAt5FixedMicroHits: p5FixedHits,
    precisionAt5FixedMicroSlots: p5FixedSlots,
    precisionAt5Achievable: p5Denom ? p5AchSum / p5Denom : 1,
    precisionAt5Returned: p5Denom ? p5RetSum / p5Denom : 1,
    p5Denom,
    recallAt10: r10Denom ? r10Sum / r10Denom : 1,
    r10Denom,
    mrr: mrrDenom ? mrrSum / mrrDenom : 1,
    mrrTieAware: mrrDenom ? mrrTieAwareSum / mrrDenom : 1,
    mrrDenom,
    mrrRankedIntent: mrrRankedDenom ? mrrRankedSum / mrrRankedDenom : 1,
    mrrRankedDenom,
    ndcgAt5: ndcg5Denom ? ndcg5Sum / ndcg5Denom : 1,
    ndcg5Denom,
    noResultAccuracy: noResultTotal ? noResultCorrect / noResultTotal : 1,
    noResultTotal,
    hardViolations,
    quarantinedLeaks,
    determinismRate: deterministicPasses / cases.length,
    failures,
  };
}

describe('Phase 10.3 — Context-Aware Discovery Engine & 126-Query Benchmark', () => {
  it('meets all target thresholds on overall, dev, and held-out benchmark splits with zero constraint violations', () => {
    expect(DISCOVERY_BENCHMARK_CASES.length).toBeGreaterThanOrEqual(120);
    const devCases = DISCOVERY_BENCHMARK_CASES.filter((c) => c.split === 'dev');
    const heldOutCases = DISCOVERY_BENCHMARK_CASES.filter((c) => c.split === 'held-out');
    expect(devCases.length).toBeGreaterThanOrEqual(80);
    expect(heldOutCases.length).toBeGreaterThanOrEqual(30);

    const overall = evaluateSplit(DISCOVERY_BENCHMARK_CASES);
    const dev = evaluateSplit(devCases);
    const heldOut = evaluateSplit(heldOutCases);

    // Log exact metrics cleanly for auditable CI output
    console.log(
      '[DISCOVERY-BENCHMARK]',
      JSON.stringify({
        overall: {
          total: overall.total,
          precisionAt5Fixed: Number(overall.precisionAt5Fixed.toFixed(4)),
          precisionAt5FixedMicro: `${overall.precisionAt5FixedMicroHits}/${overall.precisionAt5FixedMicroSlots}`,
          precisionAt5Achievable: Number(overall.precisionAt5Achievable.toFixed(4)),
          precisionAt5Returned: Number(overall.precisionAt5Returned.toFixed(4)),
          recallAt10: Number(overall.recallAt10.toFixed(4)),
          mrr: Number(overall.mrr.toFixed(4)),
          mrrTieAware: Number(overall.mrrTieAware.toFixed(4)),
          mrrDenom: overall.mrrDenom,
          mrrRankedIntent: Number(overall.mrrRankedIntent.toFixed(4)),
          mrrRankedDenom: overall.mrrRankedDenom,
          ndcgAt5: Number(overall.ndcgAt5.toFixed(4)),
          ndcg5Denom: overall.ndcg5Denom,
          p5Denom: overall.p5Denom,
          r10Denom: overall.r10Denom,
          noResultAccuracy: Number(overall.noResultAccuracy.toFixed(4)),
          noResultTotal: overall.noResultTotal,
          hardViolations: overall.hardViolations,
          quarantinedLeaks: overall.quarantinedLeaks,
          determinismRate: overall.determinismRate,
        },
        dev: {
          total: dev.total,
          precisionAt5Fixed: Number(dev.precisionAt5Fixed.toFixed(4)),
          precisionAt5Achievable: Number(dev.precisionAt5Achievable.toFixed(4)),
          precisionAt5Returned: Number(dev.precisionAt5Returned.toFixed(4)),
          recallAt10: Number(dev.recallAt10.toFixed(4)),
          mrr: Number(dev.mrr.toFixed(4)),
          mrrRankedIntent: Number(dev.mrrRankedIntent.toFixed(4)),
          ndcgAt5: Number(dev.ndcgAt5.toFixed(4)),
        },
        heldOut: {
          total: heldOut.total,
          precisionAt5Fixed: Number(heldOut.precisionAt5Fixed.toFixed(4)),
          precisionAt5Achievable: Number(heldOut.precisionAt5Achievable.toFixed(4)),
          precisionAt5Returned: Number(heldOut.precisionAt5Returned.toFixed(4)),
          recallAt10: Number(heldOut.recallAt10.toFixed(4)),
          mrr: Number(heldOut.mrr.toFixed(4)),
          mrrRankedIntent: Number(heldOut.mrrRankedIntent.toFixed(4)),
          ndcgAt5: Number(heldOut.ndcgAt5.toFixed(4)),
        },
        failures: overall.failures,
      }),
    );

    expect(overall.failures).toEqual([]);
    expect(overall.hardViolations).toBe(0);
    expect(overall.quarantinedLeaks).toBe(0);
    expect(overall.determinismRate).toBe(1);
    expect(overall.noResultAccuracy).toBe(1);
    expect(overall.precisionAt5Returned).toBeGreaterThanOrEqual(0.9);
    expect(overall.precisionAt5Achievable).toBeGreaterThanOrEqual(0.9);
    expect(overall.recallAt10).toBeGreaterThanOrEqual(0.85);
    expect(overall.mrrRankedIntent).toBeGreaterThanOrEqual(0.85);
    expect(heldOut.precisionAt5Returned).toBeGreaterThanOrEqual(0.9);
    expect(heldOut.precisionAt5Achievable).toBeGreaterThanOrEqual(0.9);
    expect(heldOut.recallAt10).toBeGreaterThanOrEqual(0.85);
    expect(heldOut.mrrRankedIntent).toBeGreaterThanOrEqual(0.85);
  }, 30_000);

  it('demonstrates all 8 single-variable counterfactual discovery changes', () => {
    const reg = getCanonicalComponentRegistry();

    // 1. React vs Vanilla JS (interactive table/grid)
    const reactTbl = reg.discover({
      categories: ['tables'],
      requiredFramework: 'react',
      serverClientRequirement: 'CLIENT_INTERACTIVE',
    });
    const vanillaStaticTbl = reg.discover({
      categories: ['tables'],
      requiredFramework: 'vanilla-js',
      serverClientRequirement: 'SERVER_SAFE',
    });
    expect(reactTbl.matches.some((m) => m.descriptor.id === 'CMP-TBL-DENSE-OPERATIONAL')).toBe(
      true,
    );
    expect(
      vanillaStaticTbl.matches.some((m) => m.descriptor.id === 'CMP-TBL-DENSE-OPERATIONAL'),
    ).toBe(false);
    expect(vanillaStaticTbl.matches.some((m) => m.descriptor.id === 'CMP-TBL-BASIC-DATA')).toBe(
      true,
    );

    // 2. Dependencies permitted vs prohibited
    const depsOk = reg.discover({ categories: ['tables'], zeroDependenciesOnly: false });
    const depsZero = reg.discover({ categories: ['tables'], zeroDependenciesOnly: true });
    expect(depsOk.matches.some((m) => m.descriptor.id === 'CMP-TBL-DENSE-OPERATIONAL')).toBe(true);
    expect(depsZero.matches.some((m) => m.descriptor.id === 'CMP-TBL-DENSE-OPERATIONAL')).toBe(
      false,
    );

    // 3. Verified keyboard support required (strict) vs preferred
    const a11yPref = reg.discover({
      categories: ['forms'],
      preferredAccessibilityCapabilities: ['keyboard-operable'],
    });
    const a11yStrict = reg.discover({
      categories: ['forms'],
      requiredAccessibilityCapabilities: ['keyboard-operable'],
      strictAccessibilityVerification: true,
    });
    expect(a11yPref.totalMatched).toBeGreaterThan(0);
    expect(a11yStrict.totalMatched).toBe(0);
    expect(a11yStrict.status).toBe('NO_COMPATIBLE_COMPONENTS');
    expect(a11yStrict.alternativeSuggestions.some((s) => s.requiresUserApproval)).toBe(true);

    // 4. Narrow container/localized-scroll vs general desktop
    const desktopTables = reg.discover({
      categories: ['cards', 'tables'],
      requiredResponsive: ['desktop'],
    });
    const scroll2d = reg.discover({
      categories: ['cards', 'tables'],
      requiredResponsive: ['localized-scroll-2d'],
    });
    expect(desktopTables.totalMatched).toBeGreaterThan(scroll2d.totalMatched);
    expect(
      scroll2d.matches.every(
        (m) => m.descriptor.metadata?.responsive.reflowStrategy === 'LOCALIZED_SCROLL_2D',
      ),
    ).toBe(true);

    // 5. Editorial vs data-dense direction ordering on hero
    const edTop = reg.discover({ categories: ['hero'], visualDirectionIds: ['VDIR-EDITORIAL'] })
      .matches[0]!;
    const ddTop = reg.discover({ categories: ['tables'], visualDirectionIds: ['VDIR-DATA-DENSE'] })
      .matches[0]!;
    expect(edTop.descriptor.id).toBe('CMP-HERO-EDITORIAL');
    expect(ddTop.descriptor.id).toBe('CMP-TBL-DENSE-OPERATIONAL');

    // 6. Single vs hybrid direction
    const singleDir = reg.discover({
      categories: ['dashboards'],
      visualDirectionIds: ['VDIR-CORPORATE'],
    });
    const hybridDir = reg.discover({
      categories: ['dashboards'],
      visualDirectionIds: ['VDIR-INDUSTRIAL', 'VDIR-DATA-DENSE'],
    });
    expect(singleDir.matches[0]!.descriptor.id).toBe('CMP-DASH-ADMINISTRATIVE');
    expect(['CMP-DASH-MONITORING', 'CMP-DASH-OPERATIONAL']).toContain(
      hybridDir.matches[0]!.descriptor.id,
    );

    // 7. Existing dependency installed vs unavailable
    const uninstalled = reg.discover({ ids: ['CMP-TBL-DENSE-OPERATIONAL'] });
    const installed = reg.discover({
      ids: ['CMP-TBL-DENSE-OPERATIONAL'],
      projectContext: { installedDependencies: ['@tanstack/react-table'] },
    });
    expect(uninstalled.matches[0]!.explanation.dependencyStatus).toBe('OPTIONAL_INSTALL_AVAILABLE');
    expect(installed.matches[0]!.explanation.dependencyStatus).toBe('IMMEDIATELY_COMPATIBLE');

    // Explicit APPROVAL_REQUIRED status on a component declaring an uninstalled required dependency
    const dense = reg.getById('CMP-TBL-DENSE-OPERATIONAL')!;
    const reqDepComp = {
      ...structuredClone(dense),
      id: 'CMP-TBL-REQUIRED-DEP-CHECK' as const,
      name: 'Required Dependency Check Table',
      runtimeDependencies: [
        {
          packageName: '@tanstack/react-table',
          scope: 'required-when-implemented' as const,
          candidateId: 'OS-DASH-03',
          spdxId: 'MIT',
          installedInWorkspace: false,
          reason: 'Synthetic test for required dependency approval gate.',
        },
      ],
      metadata: {
        ...structuredClone(dense.metadata!),
        dependencyProfile: {
          ...structuredClone(dense.metadata!.dependencyProfile),
          requiredDependencies: [
            {
              packageName: '@tanstack/react-table',
              candidateId: 'OS-DASH-03',
              spdxId: 'MIT',
              localAvailability: 'NOT_INSTALLED' as const,
              approvalRequired: true,
              reason: 'Synthetic required dependency.',
            },
          ],
          adoptionReadiness: 'APPROVAL_REQUIRED' as const,
        },
      },
    };
    const extReg = reg.extend([reqDepComp]);
    const reqRes = extReg.discover({ ids: ['CMP-TBL-REQUIRED-DEP-CHECK'] });
    expect(reqRes.status).toBe('APPROVAL_REQUIRED');
    expect(reqRes.matches[0]!.explanation.dependencyStatus).toBe('APPROVAL_REQUIRED');

    // 8. Verified metadata source vs unverified exclusion
    const allowStatic = reg.discover({ categories: ['footers'], noUnverifiedSources: false });
    const strictVerified = reg.discover({
      categories: ['footers'],
      noUnverifiedSources: true,
      availabilityStatus: ['LOCAL_IMPLEMENTATION'],
    });
    expect(allowStatic.totalMatched).toBeGreaterThan(0);
    expect(strictVerified.totalMatched).toBe(0);
  });

  it('handles negated prohibitions, Unicode normalization, composition neighbors, and prototype-pollution queries safely', () => {
    const reg = getCanonicalComponentRegistry();

    // Negated prohibition must NOT trigger exclusion
    const negated = reg.parseNaturalLanguageQuery('Find modal components not excluding animation.');
    expect(negated.negatedProhibitions).toContain('no-animation-required');
    expect(negated.detectedExclusions).toEqual([]);

    // Unicode NFKC normalization parity (fullwidth characters)
    const asciiRes = reg.discover({ text: 'breadcrumb' });
    const nfkcRes = reg.discover({ text: 'ｂｒｅａｄｃｒｕｍｂ' });
    expect(nfkcRes.matches.map((m) => m.descriptor.id)).toEqual(
      asciiRes.matches.map((m) => m.descriptor.id),
    );

    // Composition neighbor expansion includes required children without breaking exclusions
    const expanded = reg.discover({
      ids: ['CMP-DASH-ANALYTICAL'],
      includeCompositionNeighbors: true,
      excludeIds: ['CMP-NAV-SIDEBAR'],
    });
    const expIds = expanded.matches.map((m) => m.descriptor.id);
    expect(expIds).toContain('CMP-CARD-METRIC');
    expect(expIds).not.toContain('CMP-NAV-SIDEBAR');

    // Prototype pollution in discovery query throws UIForgeError
    const evil = JSON.parse('{"__proto__":{"polluted":true},"categories":["hero"]}');
    expect(() => reg.discover(evil)).toThrow(UIForgeError);

    // Invalid query payload throws UIForgeError
    expect(() => reg.discover({ maxResults: 999 })).toThrow(UIForgeError);

    // Quarantined naturalLanguageQuery short-circuits even when category term ('hero') is detected
    const qrnNl = reg.discover({ naturalLanguageQuery: 'aceternity hero' });
    expect(qrnNl.status).toBe('NO_COMPATIBLE_COMPONENTS');
    expect(qrnNl.matches).toEqual([]);
    expect(qrnNl.queryWarnings.some((w) => w.includes('OS-MKT-08'))).toBe(true);

    // Zero-trust forensic polarity regressions (post-nominal prohibition, double negatives, framework polarity, keyboard navigation, subjective-only)
    const prohibitedCar = reg.discover({
      naturalLanguageQuery: 'Carousels are prohibited in testimonial sections.',
    });
    expect(prohibitedCar.matches.some((m) => m.descriptor.id === 'CMP-INT-CAROUSEL')).toBe(false);
    expect(prohibitedCar.parsedNaturalLanguage?.detectedExclusions).toContain('no-carousels');

    const doNotExcludeCar = reg.parseNaturalLanguageQuery('Do not exclude carousels.');
    expect(doNotExcludeCar.detectedExclusions).toEqual([]);
    expect(doNotExcludeCar.negatedProhibitions).toContain('no-carousels');

    const animOptional = reg.parseNaturalLanguageQuery('Animation is not required.');
    expect(animOptional.detectedExclusions).toEqual([]);
    expect(animOptional.negatedProhibitions).toContain('no-animation-required');

    const animForbidden = reg.parseNaturalLanguageQuery('Animation is forbidden.');
    expect(animForbidden.detectedExclusions).toContain('no-animation-required');

    const neitherFw = reg.parseNaturalLanguageQuery('Neither React nor Vue.');
    expect(neitherFw.detectedFrameworks).toEqual([]);
    expect(neitherFw.detectedExclusions).toContain('exclude-fw:react');
    expect(neitherFw.detectedExclusions).toContain('exclude-fw:vue');

    const vueNoReact = reg.discover({
      naturalLanguageQuery: 'existing Vue project without React dependencies',
    });
    expect(vueNoReact.status).toBe('RESULTS_FOUND');
    expect(vueNoReact.parsedNaturalLanguage?.detectedFrameworks).toContain('vue');
    expect(vueNoReact.parsedNaturalLanguage?.detectedExclusions).toContain('exclude-fw:react');

    // Enforce NL exclude-fw propagation end-to-end against a React-bound local implementation
    const baseBtn = reg.getById('CMP-INT-BUTTON')!;
    const reactOnlyCard = {
      ...structuredClone(baseBtn),
      id: 'CMP-INT-REACT-ONLY-CHECK' as const,
      name: 'React Only Interactive Control',
      availabilityStatus: 'LOCAL_IMPLEMENTATION' as const,
      sourceProvenance: {
        ...structuredClone(baseBtn.sourceProvenance),
        implementationPath: 'src/components/ReactOnlyButton.tsx',
      },
      metadata: {
        ...structuredClone(baseBtn.metadata!),
        frameworkCompatibility: {
          ...structuredClone(baseBtn.metadata!.frameworkCompatibility),
          frameworks: [
            {
              framework: 'react',
              compatibilityClass: 'VERIFIED_IMPLEMENTATION' as const,
              notes: 'Synthetic React-only fixture for NL exclude-fw enforcement test.',
            },
            {
              framework: 'vue',
              compatibilityClass: 'UNSUPPORTED' as const,
              notes: 'Synthetic Vue-incompatible fixture.',
            },
          ],
        },
      },
    };
    const fwReg = reg.extend([reactOnlyCard]);
    const nlExclRes = fwReg.discover({
      categories: ['interactive'],
      naturalLanguageQuery: 'existing Vue project without React dependencies',
      maxResults: 50,
    });
    expect(nlExclRes.matches.some((m) => m.descriptor.id === 'CMP-INT-REACT-ONLY-CHECK')).toBe(
      false,
    );
    expect(
      nlExclRes.eliminatedByConstraint.some(
        (e) => e.constraint === 'excludeFrameworks' && e.eliminatedCount === 1,
      ),
    ).toBe(true);
    const controlRes = fwReg.discover({
      categories: ['interactive'],
      requiredFramework: 'react',
      maxResults: 50,
    });
    expect(controlRes.matches.some((m) => m.descriptor.id === 'CMP-INT-REACT-ONLY-CHECK')).toBe(
      true,
    );

    const kbDataset = reg.discover({
      naturalLanguageQuery:
        'Display a large financial dataset that supports keyboard navigation and localized scrolling.',
    });
    expect(kbDataset.matches.some((m) => m.descriptor.id === 'CMP-TBL-DENSE-OPERATIONAL')).toBe(
      true,
    );

    const vagueOnly = reg.discover({ naturalLanguageQuery: 'make it nice and modern' });
    expect(vagueOnly.status).toBe('INSUFFICIENT_QUERY_CONTEXT');
    expect(vagueOnly.matches).toEqual([]);
  });
});
