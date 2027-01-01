import type {
  AntiTemplateFinding,
  ComponentDescriptor,
  CompositionDimensionEvaluation,
  CompositionPageSlotSpec,
  CompositionRejectedAlternative,
  CompositionSearchReport,
  PageCompositionRequest,
  RankedComponentCandidate,
} from '@uiforge/contracts';
import { evaluateSlotPlacementCompatibility } from '../shared/placement.js';
import { evaluateAntiTemplateRules } from './anti-template.js';
import { evaluateSixCompositionDimensions } from './dimensions.js';
import {
  collectRequiredChildIds,
  evaluateCompositionHardInvariants,
  type CompositionInvariantResult,
} from './invariants.js';
import { matchesDataShape } from './viz-policy.js';

export interface CandidateAssignmentItem {
  slot: CompositionPageSlotSpec;
  descriptor: ComponentDescriptor;
  ranked: RankedComponentCandidate;
}

export interface EvaluatedComposition {
  assignment: CandidateAssignmentItem[];
  assignmentKey: string;
  invariant: CompositionInvariantResult;
  dimensions: CompositionDimensionEvaluation[];
  antiTemplate: AntiTemplateFinding[];
  visualCoherenceScore: number;
  technicalFitScore: number;
  slotSuitabilityAverage: number;
  antiTemplatePenalty: number;
  dependencyBloatPenalty: number;
  optionalAccumulationPenalty: number;
  uncoveredRequirementIds: string[];
  totalGlobalScore: number;
  a11yFindings: Array<{
    code: string;
    severity: 'INFO' | 'WARNING' | 'ERROR';
    standardClass:
      | 'WCAG_NORMATIVE'
      | 'APG_GUIDANCE'
      | 'INTERNAL_POLICY'
      | 'CONTEXTUAL_HEURISTIC'
      | 'AESTHETIC_PREFERENCE';
    message: string;
  }>;
  responsiveFindings: string[];
}

function clamp10(n: number): number {
  return Math.round(Math.max(0, Math.min(10, n)) * 1000) / 1000;
}

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

function asciiCompare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function scoreCompositionAssignment(
  byId: ReadonlyMap<string, ComponentDescriptor>,
  assignment: CandidateAssignmentItem[],
  req: PageCompositionRequest,
): EvaluatedComposition {
  const invariant = evaluateCompositionHardInvariants(byId, assignment, req);
  const dimensions = evaluateSixCompositionDimensions(assignment, req);
  const antiTemplate = evaluateAntiTemplateRules(assignment, req);

  // Average slot suitability (NOT summed — prevents optional-slot inflation!)
  const slotSuitabilityAverage =
    assignment.length > 0
      ? assignment.reduce((acc, a) => acc + a.ranked.totalWeightedScore, 0) / assignment.length
      : 0;

  // Visual coherence = mean of applicable dimensions among the 6 Phase 10.5 dimensions
  const applicableDims = dimensions.filter((d) => d.applicability !== 'NOT_APPLICABLE');
  const visualCoherenceScore =
    applicableDims.length > 0
      ? applicableDims.reduce((acc, d) => acc + d.score, 0) / applicableDims.length
      : 0;

  // Technical fit = a11y + responsive + dependency efficiency + requirement traceability
  const a11yFindings: EvaluatedComposition['a11yFindings'] = [];
  const responsiveFindings: string[] = [];

  // Nuanced landmark inspection: multiple labelled <nav> are VALID!
  const navSlots = assignment.filter((a) => a.descriptor.primaryCategory === 'navigation');
  if (navSlots.length > 1) {
    const labels = navSlots.map((n) => n.slot.landmarkLabel?.trim()).filter(Boolean) as string[];
    const uniqueLabels = new Set(labels.map((l) => l.toLowerCase()));
    if (labels.length === navSlots.length && uniqueLabels.size === navSlots.length) {
      a11yFindings.push({
        code: 'A11Y-NAV-LABELLED-MULTI',
        severity: 'INFO',
        standardClass: 'APG_GUIDANCE',
        message: `${navSlots.length} distinct labelled <nav> landmarks [${labels.join(', ')}] coexist validly.`,
      });
    } else {
      a11yFindings.push({
        code: 'A11Y-NAV-UNLABELLED-MULTI',
        severity: 'WARNING',
        standardClass: 'APG_GUIDANCE',
        message: `${navSlots.length} navigation landmarks lack distinct landmarkLabel values; add unique aria-label attributes.`,
      });
    }
  }

  // Managed nested dialogs vs concurrent unmanaged traps
  const nestedManaged = assignment.filter((a) => a.slot.isNestedDialogManaged);
  if (nestedManaged.length > 0) {
    a11yFindings.push({
      code: 'A11Y-NESTED-DIALOG-MANAGED',
      severity: 'INFO',
      standardClass: 'APG_GUIDANCE',
      message: `Nested dialog flow declared managed on [${nestedManaged.map((x) => x.slot.slotId).join(', ')}]; verify focus-trap handoff and Escape stacking at runtime.`,
    });
  }

  // Static descriptor runtime honesty
  const unverifiedA11yCount = assignment.filter(
    (a) => !a.descriptor.metadata?.accessibilityStatus.runtimeVerified,
  ).length;
  if (unverifiedA11yCount > 0) {
    a11yFindings.push({
      code: 'A11Y-RUNTIME-PENDING',
      severity: 'INFO',
      standardClass: 'WCAG_NORMATIVE',
      message: `${unverifiedA11yCount}/${assignment.length} composed components require runtime DOM/focus/SR/contrast verification.`,
    });
  }

  // Responsive findings
  const nonTouch = assignment.filter(
    (a) => a.descriptor.metadata && !a.descriptor.metadata.responsive.touchFriendly,
  );
  if (nonTouch.length > 0) {
    responsiveFindings.push(
      `Review touch target sizes on mobile for: ${nonTouch.map((x) => `${x.slot.slotId}(${x.descriptor.id})`).join(', ')}.`,
    );
  }
  const scroll2d = assignment.filter(
    (a) => a.descriptor.metadata?.responsive.reflowStrategy === 'LOCALIZED_SCROLL_2D',
  );
  if (scroll2d.length > 0) {
    responsiveFindings.push(
      `Provide explicit horizontal scroll wrapper with keyboard focusability for: ${scroll2d.map((x) => x.descriptor.id).join(', ')}.`,
    );
  }

  // Requirement traceability
  const coveredReqs = new Set<string>();
  for (const a of assignment) {
    for (const r of a.slot.requirementIds) coveredReqs.add(r);
  }
  const uncoveredRequirementIds = req.requiredRequirementIds.filter((r) => !coveredReqs.has(r));
  const reqRatio =
    req.requiredRequirementIds.length > 0
      ? (req.requiredRequirementIds.length - uncoveredRequirementIds.length) /
        req.requiredRequirementIds.length
      : 1;

  // Deduplicated dependency efficiency (zero-dep = 9.2, installed = 8.6, uninstalled optional = 7.4, required = 5.0)
  const exp = invariant.expanded;
  let techScore = 7.2 + reqRatio * 1.6;
  if (!invariant.passed) techScore -= 3.5;
  if (exp.externalPackageCount === 0) techScore += 0.7;
  else if (exp.approvalRequiredDeps.length > 0) {
    techScore -= Math.min(2.2, exp.approvalRequiredDeps.length * 0.9);
  }
  techScore -= Math.min(1.5, nonTouch.length * 0.25);
  techScore -= a11yFindings.filter((f) => f.severity === 'WARNING').length * 0.5;
  techScore -= a11yFindings.filter((f) => f.severity === 'ERROR').length * 1.8;

  // Penalties (anti-template, dependency bloat, optional accumulation)
  const antiTemplatePenalty = clamp10(
    antiTemplate.reduce(
      (acc, f) => acc + (f.severity === 'ERROR' ? 2.0 : f.severity === 'WARNING' ? 0.7 : 0.2),
      0,
    ),
  );
  const uninstalledOptCount = exp.ledger.filter(
    (e) => e.kind === 'OPTIONAL' && e.localAvailability !== 'INSTALLED',
  ).length;
  const dependencyBloatPenalty = clamp10(
    exp.approvalRequiredDeps.length * 1.0 + uninstalledOptCount * 0.45,
  );
  const unlinkedOptionalSlots = assignment.filter(
    (a) => !a.slot.required && !a.slot.lockedComponentId && a.slot.requirementIds.length === 0,
  ).length;
  const optionalAccumulationPenalty = clamp10(unlinkedOptionalSlots * 0.8);

  const totalGlobalScore = invariant.passed
    ? clamp10(
        0.4 * slotSuitabilityAverage +
          0.3 * visualCoherenceScore +
          0.3 * clamp10(techScore) -
          0.12 * antiTemplatePenalty -
          0.1 * dependencyBloatPenalty -
          0.08 * optionalAccumulationPenalty,
      )
    : 0;

  const assignmentKey = assignment
    .map((a) => `${a.slot.slotId}=${a.descriptor.id}`)
    .sort()
    .join('|');

  return {
    assignment,
    assignmentKey,
    invariant,
    dimensions,
    antiTemplate,
    visualCoherenceScore: round4(clamp10(visualCoherenceScore)),
    technicalFitScore: round4(clamp10(techScore)),
    slotSuitabilityAverage: round4(clamp10(slotSuitabilityAverage)),
    antiTemplatePenalty: round4(antiTemplatePenalty),
    dependencyBloatPenalty: round4(dependencyBloatPenalty),
    optionalAccumulationPenalty: round4(optionalAccumulationPenalty),
    uncoveredRequirementIds,
    totalGlobalScore: round4(totalGlobalScore),
    a11yFindings,
    responsiveFindings,
  };
}

export interface BucketSelectionContext {
  byId?: ReadonlyMap<string, ComponentDescriptor>;
  slot?: CompositionPageSlotSpec;
  req?: PageCompositionRequest;
}

function buildEquivalenceBucketKey(d: ComponentDescriptor, ctx?: BucketSelectionContext): string {
  const reqDeps = (d.metadata?.dependencyProfile.requiredDependencies ?? [])
    .map((x) => `${x.packageName.toLowerCase()}@${x.versionConstraint ?? '*'}`)
    .sort()
    .join(',');
  const optDeps = (d.metadata?.dependencyProfile.optionalDependencies ?? [])
    .map((x) => `${x.packageName.toLowerCase()}@${x.versionConstraint ?? '*'}`)
    .sort()
    .join(',');
  const peerDeps = (d.metadata?.dependencyProfile.peerDependencies ?? [])
    .map((x) => `${x.packageName.toLowerCase()}@${x.versionConstraint ?? '*'}`)
    .sort()
    .join(',');
  const suit = d.metadata?.frameworkCompatibility.serverClientSuitability ?? 'UNK';
  const lic = d.license.status;
  const secCats = [...d.secondaryCategories].sort().join(',');
  const childIds = ctx?.byId ? collectRequiredChildIds(ctx.byId, d).join(',') : '';
  const placementClass = ctx?.slot
    ? evaluateSlotPlacementCompatibility(d, {
        slotRole: ctx.slot.slotRole,
        pageRegion: ctx.slot.pageRegion,
        orientation: ctx.slot.orientation,
        preferredRegions: ctx.slot.preferredRegions,
        prohibitedRegions: ctx.slot.prohibitedRegions,
        containerWidthPx: ctx.slot.containerWidthPx,
        isReadOnlySimpleSlot: ctx.slot.isReadOnlySimpleSlot,
        hasVisualizationSpec: ctx.slot.visualizationSpec !== undefined,
        vizDataShape: ctx.slot.visualizationSpec?.dataShape,
      }).status
    : 'NA';
  const a11yCaps = (d.metadata?.accessibilityStatus.capabilities ?? [])
    .filter(
      (c) =>
        c === 'modal-focus-trap' ||
        c === 'reduced-motion-safe' ||
        c === 'text-alternative' ||
        c === 'screen-reader-chart-summary' ||
        c === 'non-color-status',
    )
    .sort()
    .join(',');
  const reflow = d.metadata?.responsive.reflowStrategy ?? 'UNK';
  const motion = d.metadata?.stylingRequirements.motionRole ?? 'UNK';
  const theme = d.metadata?.stylingRequirements.themeCompatibility ?? 'UNK';
  const tokHard = d.tokenDependencies.noHardcodedValues ? 'T' : 'H';
  const vizMatch = ctx?.slot?.visualizationSpec
    ? matchesDataShape(d, ctx.slot.visualizationSpec.dataShape)
      ? 'V1'
      : 'V0'
    : 'VN';
  const landmark = (d.accessibility.landmarkOrRole ?? '').toLowerCase().trim();
  const xpMatch = ctx?.req?.priorPages?.some(
    (p) =>
      p.primaryNavComponentId === d.id ||
      p.buttonComponentId === d.id ||
      p.formControlComponentId === d.id,
  )
    ? 'XP1'
    : 'XP0';

  return [
    d.primaryCategory,
    secCats,
    d.granularity,
    suit,
    lic,
    `req:${reqDeps}`,
    `opt:${optDeps}`,
    `peer:${peerDeps}`,
    `ch:${childIds}`,
    `pl:${placementClass}`,
    `a11y:${a11yCaps}`,
    `rf:${reflow}`,
    `mo:${motion}`,
    `th:${theme}`,
    tokHard,
    vizMatch,
    `lm:${landmark}`,
    xpMatch,
  ].join('|');
}

/**
 * Selects slot candidates preserving top-K ranked items AND one representative from every
 * unique full composition equivalence bucket (category, granularity, runtime, license,
 * required/optional/peer deps + version constraints, transitive DAG children, placement class,
 * key a11y/responsive/motion/theme/token flags, viz-shape match, landmark, and cross-page match)
 * so a globally necessary rank-6+ candidate is never prematurely discarded.
 */
export function selectCandidatesWithBucketPreservation(
  fullPool: ReadonlyArray<CandidateAssignmentItem>,
  beamLimit: number,
  lockedId?: string,
  ctx?: BucketSelectionContext,
): { kept: CandidateAssignmentItem[]; truncated: boolean } {
  if (fullPool.length <= beamLimit) {
    return { kept: [...fullPool], truncated: false };
  }
  const chosenIds = new Set<string>();
  const kept: CandidateAssignmentItem[] = [];

  if (lockedId) {
    const lk = fullPool.find((x) => x.descriptor.id === lockedId);
    if (lk) {
      chosenIds.add(lk.descriptor.id);
      kept.push(lk);
    }
  }

  // Bound unique bucket retention strictly to avoid unbounded blowup on huge synthetic pools
  const maxBucketReps = Math.max(beamLimit, 64);
  const seenBuckets = new Set<string>();
  for (const item of fullPool) {
    if (kept.length >= maxBucketReps) break;
    const bKey = buildEquivalenceBucketKey(item.descriptor, ctx);
    if (!seenBuckets.has(bKey)) {
      seenBuckets.add(bKey);
      if (!chosenIds.has(item.descriptor.id)) {
        chosenIds.add(item.descriptor.id);
        kept.push(item);
      }
    }
  }

  // Fill remaining slots in strict ranked order up to beamLimit
  for (const item of fullPool) {
    if (kept.length >= beamLimit) break;
    if (!chosenIds.has(item.descriptor.id)) {
      chosenIds.add(item.descriptor.id);
      kept.push(item);
    }
  }

  // Keep deterministic ranked order
  const rankMap = new Map(fullPool.map((item, idx) => [item.descriptor.id, idx]));
  kept.sort((a, b) => (rankMap.get(a.descriptor.id) ?? 0) - (rankMap.get(b.descriptor.id) ?? 0));

  return { kept, truncated: kept.length < fullPool.length };
}

export interface SolveOutcome {
  best: EvaluatedComposition | null;
  tiedWinners: EvaluatedComposition[];
  rejectedAlternatives: CompositionRejectedAlternative[];
  bestInfeasibleSample: EvaluatedComposition | null;
  searchReport: CompositionSearchReport;
  missingRequiredSlots: string[];
}

export function solvePageComposition(
  byId: ReadonlyMap<string, ComponentDescriptor>,
  req: PageCompositionRequest,
): SolveOutcome {
  const opts = req.searchOptions ?? {
    exactThreshold: 512,
    initialBeamPerSlot: 5,
    maxBeamWidth: 64,
    maxSearchStates: 4096,
  };

  // Build eligible pools per slot (honoring lockedComponentId cleanly!)
  const slotPools: Array<{
    slot: CompositionPageSlotSpec;
    candidates: CandidateAssignmentItem[];
  }> = [];
  const missingRequiredSlots: string[] = [];

  for (const slot of req.slots) {
    const rankedList = slot.ranking.rankedCandidates.filter((c) => c.eligible);
    let items: CandidateAssignmentItem[] = [];
    for (const rc of rankedList) {
      const d = byId.get(rc.componentId);
      if (!d) continue;
      items.push({ slot, descriptor: d, ranked: rc });
    }
    if (slot.lockedComponentId) {
      const lockedOnly = items.filter((x) => x.descriptor.id === slot.lockedComponentId);
      if (lockedOnly.length > 0) {
        items = lockedOnly;
      } else {
        const direct = byId.get(slot.lockedComponentId);
        if (direct) {
          items = [
            {
              slot,
              descriptor: direct,
              ranked: {
                componentId: direct.id,
                name: direct.name,
                primaryCategory: direct.primaryCategory,
                availabilityStatus: direct.availabilityStatus,
                eligible: true,
                totalWeightedScore: 7.0,
                overallConfidence: 'MEDIUM',
                hardGates: [],
                failedGates: [],
                criterionEvaluations: [],
                conditions: [],
                missingEvidence: ['Locked brownfield component retained without re-scoring.'],
                tradeOffs: [],
                selectionSummary: `Locked brownfield component '${direct.id}'.`,
              },
            },
          ];
        } else {
          items = [];
        }
      }
    }

    if (items.length === 0) {
      if (slot.required) missingRequiredSlots.push(slot.slotId);
      continue;
    }
    slotPools.push({ slot, candidates: items });
  }

  // Greedy baseline (top-1 per slot)
  const greedyAssignment = slotPools.map((p) => p.candidates[0]!);
  const greedyEval =
    missingRequiredSlots.length === 0 && greedyAssignment.length > 0
      ? scoreCompositionAssignment(byId, greedyAssignment, req)
      : null;

  if (missingRequiredSlots.length > 0 || slotPools.length === 0) {
    return {
      best: null,
      tiedWinners: [],
      rejectedAlternatives: [],
      bestInfeasibleSample: null,
      missingRequiredSlots,
      searchReport: {
        strategy: 'EXACT_EXHAUSTIVE',
        exactnessClaim: 'PROVEN_OPTIMAL',
        budgetExhausted: false,
        statesExplored: 0,
        statesPruned: 0,
        cartesianSpaceEstimate: 0,
        truncatedSlots: [],
        expansionPasses: 1,
        optimalityGap: null,
        greedyComparison: {
          feasible: false,
          totalScore: null,
          scoreDelta: null,
          differedSlots: [],
        },
        notes: [
          missingRequiredSlots.length > 0
            ? `Required slot(s) have zero eligible candidates: ${missingRequiredSlots.join(', ')}.`
            : 'No eligible slot pools available.',
        ],
      },
    };
  }

  // Estimate Cartesian product safely
  let cartesian = 1;
  for (const p of slotPools) {
    cartesian = Math.min(1_000_000_000, cartesian * p.candidates.length);
  }

  const compareEvaluated = (a: EvaluatedComposition, b: EvaluatedComposition): number => {
    if (b.totalGlobalScore !== a.totalGlobalScore) {
      return b.totalGlobalScore - a.totalGlobalScore;
    }
    return asciiCompare(a.assignmentKey, b.assignmentKey);
  };

  let statesExplored = 0;
  let statesPruned = 0;
  let budgetExhausted = false;
  let strategy: 'EXACT_EXHAUSTIVE' | 'ADAPTIVE_BEAM' = 'EXACT_EXHAUSTIVE';
  let expansionPasses = 1;
  let truncatedSlots: string[] = [];
  const feasible: EvaluatedComposition[] = [];
  const infeasibleSamples: EvaluatedComposition[] = [];

  if (cartesian <= opts.exactThreshold && cartesian <= opts.maxSearchStates) {
    // EXACT EXHAUSTIVE SEARCH — mathematically PROVEN_OPTIMAL
    strategy = 'EXACT_EXHAUSTIVE';
    const current: CandidateAssignmentItem[] = [];
    const dfs = (idx: number): void => {
      if (idx === slotPools.length) {
        statesExplored++;
        const ev = scoreCompositionAssignment(byId, [...current], req);
        if (ev.invariant.passed) feasible.push(ev);
        else if (infeasibleSamples.length < 8) infeasibleSamples.push(ev);
        return;
      }
      for (const item of slotPools[idx]!.candidates) {
        current.push(item);
        dfs(idx + 1);
        current.pop();
      }
    };
    dfs(0);
  } else {
    // ADAPTIVE CONSTRAINT-AWARE BEAM SEARCH WITH EQUIVALENCE-BUCKET PRESERVATION
    strategy = 'ADAPTIVE_BEAM';
    let windowSize = opts.initialBeamPerSlot;
    const maxPoolSize = Math.max(...slotPools.map((p) => p.candidates.length));
    const maxPasses = 4;

    for (let pass = 1; pass <= maxPasses; pass++) {
      expansionPasses = pass;
      truncatedSlots = [];
      let beam: CandidateAssignmentItem[][] = [[]];
      let passStates = 0;

      for (const pool of slotPools) {
        const useFull = pass === maxPasses;
        const limit = useFull ? pool.candidates.length : windowSize;
        const { kept, truncated } = selectCandidatesWithBucketPreservation(
          pool.candidates,
          limit,
          pool.slot.lockedComponentId,
          { byId, slot: pool.slot, req },
        );
        if (truncated) truncatedSlots.push(pool.slot.slotId);

        const nextBeam: CandidateAssignmentItem[][] = [];
        for (const prefix of beam) {
          for (const item of kept) {
            if (statesExplored + passStates >= opts.maxSearchStates) {
              budgetExhausted = true;
              break;
            }
            const next = [...prefix, item];
            passStates++;
            // Incremental constraint-aware pruning on hard structural failure (quarantine/runtime/lock)
            const inv = evaluateCompositionHardInvariants(byId, next, {
              ...req,
              slots: next.map((n) => n.slot),
            });
            if (!inv.passed) {
              statesPruned++;
              if (next.length === slotPools.length && infeasibleSamples.length < 8) {
                infeasibleSamples.push(scoreCompositionAssignment(byId, next, req));
              }
              continue;
            }
            nextBeam.push(next);
          }
          if (budgetExhausted) break;
        }
        if (budgetExhausted) break;

        // Retain top `maxBeamWidth` partial prefixes by mean ranking score + ASCII tie-break
        nextBeam.sort((a, b) => {
          const sa = a.reduce((s, x) => s + x.ranked.totalWeightedScore, 0) / a.length;
          const sb = b.reduce((s, x) => s + x.ranked.totalWeightedScore, 0) / b.length;
          if (sb !== sa) return sb - sa;
          return asciiCompare(
            a.map((x) => x.descriptor.id).join('|'),
            b.map((x) => x.descriptor.id).join('|'),
          );
        });
        beam = nextBeam.slice(0, opts.maxBeamWidth);
        if (beam.length === 0) break;
      }

      statesExplored += passStates;
      if (!budgetExhausted) {
        for (const full of beam) {
          const ev = scoreCompositionAssignment(byId, full, req);
          if (ev.invariant.passed) feasible.push(ev);
          else if (infeasibleSamples.length < 8) infeasibleSamples.push(ev);
        }
      }

      // Stop expanding once feasible solutions are found, budget exhausted, or full pool already evaluated
      if (
        feasible.length > 0 ||
        budgetExhausted ||
        truncatedSlots.length === 0 ||
        windowSize >= maxPoolSize
      ) {
        break;
      }
      windowSize = Math.min(maxPoolSize, windowSize * 2);
    }
  }

  // Deduplicate feasible by assignmentKey
  const uniqueFeasibleMap = new Map<string, EvaluatedComposition>();
  for (const ev of feasible) {
    if (!uniqueFeasibleMap.has(ev.assignmentKey)) uniqueFeasibleMap.set(ev.assignmentKey, ev);
  }
  const sortedFeasible = [...uniqueFeasibleMap.values()].sort(compareEvaluated);

  // Best feasible incumbent is retained monotonically across all expansion passes
  const best = sortedFeasible[0] ?? null;
  const bestInfeasibleSample =
    infeasibleSamples.find((s) =>
      s.dimensions.some(
        (d) =>
          d.dimension === 'dataVisualizationConsistency' &&
          d.diagnostics.some((diag) => diag.enforcementClass === 'MANDATORY_CONFLICT'),
      ),
    ) ??
    infeasibleSamples[0] ??
    null;
  const tiedWinners =
    best !== null
      ? sortedFeasible.filter((ev) => Math.abs(best.totalGlobalScore - ev.totalGlobalScore) <= 0.01)
      : [];

  const rejectedAlternatives: CompositionRejectedAlternative[] = [];
  for (const alt of sortedFeasible.slice(1, 6)) {
    const isTie = best !== null && Math.abs(best.totalGlobalScore - alt.totalGlobalScore) <= 0.01;
    rejectedAlternatives.push({
      identifier: alt.assignmentKey,
      description: isTie
        ? 'Equal-scoring feasible composition alternative.'
        : 'Lower global-score feasible composition alternative.',
      disposition: isTie ? 'TIE_ALTERNATIVE' : 'LOWER_GLOBAL_SCORE',
      totalScore: alt.totalGlobalScore,
      scoreDeltaFromSelected: best
        ? round4(alt.totalGlobalScore - best.totalGlobalScore)
        : undefined,
      assignmentSummary: alt.assignment.map((a) => `${a.slot.slotId}: ${a.descriptor.id}`),
      rationale: isTie
        ? `Matches top score (${alt.totalGlobalScore.toFixed(2)}/10) within 0.01 tie band; explicit approval can select either.`
        : `Scored ${alt.totalGlobalScore.toFixed(2)}/10 (${(alt.totalGlobalScore - (best?.totalGlobalScore ?? 0)).toFixed(2)} delta) after visual coherence, technical fit, and penalties.`,
    });
  }
  for (const inf of infeasibleSamples.slice(0, 4)) {
    const failed = inf.invariant.checks.filter((c) => !c.passed).map((c) => c.gateId);
    rejectedAlternatives.push({
      identifier: inf.assignmentKey,
      description: 'Infeasible composition rejected by hard invariants.',
      disposition: 'HARD_INVARIANT_FAILURE',
      totalScore: 0,
      assignmentSummary: inf.assignment.map((a) => `${a.slot.slotId}: ${a.descriptor.id}`),
      rationale: `Failed non-compensable gate(s): ${failed.join(', ')}.`,
    });
  }
  if (truncatedSlots.length > 0 && rejectedAlternatives.length < 10) {
    rejectedAlternatives.push({
      identifier: 'TRUNCATED_SEARCH_TAIL',
      description:
        'Lower-ranked slot candidates not exhaustively combined due to bounded beam limit.',
      disposition: 'TRUNCATED_NOT_EVALUATED',
      assignmentSummary: truncatedSlots.map((s) => `${s}: truncated tail`),
      rationale: `Equivalence-bucket representatives were preserved across [${truncatedSlots.join(', ')}]; exhaustive optimality not proven.`,
    });
  }

  const exactnessClaim: CompositionSearchReport['exactnessClaim'] =
    strategy === 'EXACT_EXHAUSTIVE' && !budgetExhausted
      ? 'PROVEN_OPTIMAL'
      : budgetExhausted
        ? 'INCOMPLETE_DUE_TO_BUDGET'
        : 'BOUNDED_NOT_PROVEN_OPTIMAL';

  const differedSlots =
    best && greedyEval
      ? best.assignment
          .filter((a, i) => greedyEval.assignment[i]?.descriptor.id !== a.descriptor.id)
          .map((a) => a.slot.slotId)
      : [];

  return {
    best,
    tiedWinners,
    rejectedAlternatives,
    bestInfeasibleSample,
    missingRequiredSlots: [],
    searchReport: {
      strategy,
      exactnessClaim,
      budgetExhausted,
      statesExplored,
      statesPruned,
      cartesianSpaceEstimate: cartesian,
      truncatedSlots,
      expansionPasses,
      optimalityGap: exactnessClaim === 'PROVEN_OPTIMAL' && best ? 0 : null,
      greedyComparison: {
        feasible: greedyEval?.invariant.passed ?? false,
        totalScore: greedyEval ? greedyEval.totalGlobalScore : null,
        scoreDelta:
          best && greedyEval && greedyEval.invariant.passed
            ? round4(best.totalGlobalScore - greedyEval.totalGlobalScore)
            : null,
        differedSlots,
      },
      notes: [
        strategy === 'EXACT_EXHAUSTIVE'
          ? `Exact exhaustive enumeration evaluated all ${statesExplored} combination(s); global optimality proven.`
          : `Adaptive beam search ran ${expansionPasses} pass(es) exploring ${statesExplored} states (${statesPruned} pruned).`,
        ...(budgetExhausted
          ? [
              'Search budget exhausted BEFORE completing feasibility proof; do not interpret zero found solutions as proven infeasibility.',
            ]
          : []),
      ],
    },
  };
}
