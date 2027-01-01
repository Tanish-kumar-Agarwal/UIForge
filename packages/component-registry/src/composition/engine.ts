import {
  CompositionDecisionRecordSchema,
  ErrorCategory,
  ErrorCode,
  PageCompositionRequestSchema,
  UIForgeError,
  type ComponentDescriptor,
  type CompositionDecisionRecord,
  type CompositionOutcomeStatus,
  type PageCompositionRequest,
  type RankingHardGateCheck,
} from '@uiforge/contracts';
import { evaluateUpstreamProvenance } from '../ranking/gates.js';
import { assertNoDangerousKeys, deepFreeze, sha256 } from '../shared/security.js';
import { evaluateCrossPageConsistency } from './anti-template.js';
import { solvePageComposition } from './solver.js';

const BASE_LIMITATIONS = [
  'Static conceptual page composition plan only — generates zero executable component code or CSS.',
  'Visual coherence, layout balance, typography, spacing, density, and visualization consistency are bounded heuristic evaluations over metadata and supplied DTOs.',
  'Runtime DOM semantics, keyboard focus traps, screen-reader announcements, color contrast, and viewport rendering remain unverified (runtimeVerified=false).',
];

function makeGate(
  gateId: string,
  description: string,
  passed: boolean,
  verificationStatus: 'VERIFIED' | 'VIOLATED' | 'UNVERIFIED',
  evidence: string,
): RankingHardGateCheck {
  return {
    gateId,
    description,
    passed,
    nonCompensable: true,
    verificationStatus,
    evidence,
  };
}

/**
 * Composes a globally coherent page from slot-scoped Phase 10.4 ComponentRankingResults,
 * producing an immutable, provenance-chained CompositionDecisionRecord (CDR-<12 HEX>).
 */
export function composePage(
  byId: ReadonlyMap<string, ComponentDescriptor>,
  registryId: string,
  registryHash: string,
  rawRequest: PageCompositionRequest,
): CompositionDecisionRecord {
  assertNoDangerousKeys(rawRequest, 'pageCompositionRequest');
  const parsed = PageCompositionRequestSchema.safeParse(rawRequest);
  if (!parsed.success) {
    throw new UIForgeError({
      code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
      category: ErrorCategory.VALIDATION,
      message: `Invalid PageCompositionRequest: ${parsed.error.issues.map((i) => `${i.path.join('.') || 'root'}: ${i.message}`).join('; ')}`,
      remediationHint: 'Pass a valid Contract 48 PageCompositionRequest payload.',
    });
  }
  const req = parsed.data;

  // Duplicate slotId guard
  const seenSlots = new Set<string>();
  for (const s of req.slots) {
    if (seenSlots.has(s.slotId)) {
      throw new UIForgeError({
        code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
        category: ErrorCategory.VALIDATION,
        message: `Duplicate slotId '${s.slotId}' in PageCompositionRequest.`,
        remediationHint: 'Assign a unique slotId to every page slot.',
      });
    }
    seenSlots.add(s.slotId);
  }

  // Provenance & semantic consistency verification across page + every slot ranking
  const provChecks: RankingHardGateCheck[] = [];
  const warnings: string[] = [];

  for (const s of req.slots) {
    const match = s.ranking.registryHash === registryHash;
    provChecks.push(
      makeGate(
        `CG-PROV-${s.slotId.toUpperCase().replace(/[^A-Z0-9]/g, '-')}`,
        `Slot '${s.slotId}' ranking registryHash matches active ComponentRegistry snapshot.`,
        match,
        match ? 'VERIFIED' : 'VIOLATED',
        match
          ? `registryHash '${registryHash.slice(0, 12)}' verified.`
          : `Foreign/tampered registryHash '${s.ranking.registryHash.slice(0, 12)}' != active '${registryHash.slice(0, 12)}'.`,
      ),
    );
    const slotMatch = s.ranking.slotId === s.slotId;
    provChecks.push(
      makeGate(
        `CG-PROV-SLOTID-${s.slotId.toUpperCase().replace(/[^A-Z0-9]/g, '-')}`,
        `Ranking slotId must match composition slot '${s.slotId}'.`,
        slotMatch,
        slotMatch ? 'VERIFIED' : 'VIOLATED',
        slotMatch
          ? `slotId '${s.slotId}' verified.`
          : `Foreign ranking slotId '${s.ranking.slotId}' supplied for slot '${s.slotId}'.`,
      ),
    );
    const expectedRankingId = `RNK-${s.ranking.rankingHash.slice(0, 12).toUpperCase()}`;
    const scoreDrift = s.ranking.rankedCandidates.some((c) => {
      if (c.criterionEvaluations.length !== 8) return true;
      const sum = c.criterionEvaluations.reduce(
        (acc, e) => acc + e.score * s.ranking.effectiveWeights[e.criterion],
        0,
      );
      return Math.abs(sum - c.totalWeightedScore) > 0.01;
    });
    const integrityOk = s.ranking.rankingId === expectedRankingId && !scoreDrift;
    provChecks.push(
      makeGate(
        `CG-PROV-INT-${s.slotId.toUpperCase().replace(/[^A-Z0-9]/g, '-')}`,
        `Ranking ID/hash prefix and score arithmetic must remain internally consistent for slot '${s.slotId}'.`,
        integrityOk,
        integrityOk ? 'VERIFIED' : 'VIOLATED',
        integrityOk
          ? `rankingId '${s.ranking.rankingId}' and 8-criterion score arithmetic verified.`
          : s.ranking.rankingId !== expectedRankingId
            ? `Tampered rankingHash/rankingId mismatch: '${s.ranking.rankingId}' != '${expectedRankingId}'.`
            : `Tampered totalWeightedScore differs from recomputed 8-criterion sum.`,
      ),
    );
    if (s.ranking.outcome === 'BLOCKED_PROVENANCE') {
      provChecks.push(
        makeGate(
          `CG-PROV-SLOT-BLOCKED-${s.slotId.toUpperCase().replace(/[^A-Z0-9]/g, '-')}`,
          `Slot '${s.slotId}' ranking must not be BLOCKED_PROVENANCE.`,
          false,
          'VIOLATED',
          s.ranking.abstentionReason ?? 'Upstream ranking blocked on provenance.',
        ),
      );
    }
  }

  const upstreamProv = evaluateUpstreamProvenance({
    actualRegistryHash: registryHash,
    suppliedRegistryHash: req.upstreamProvenance?.registryHash ?? registryHash,
    upstream: req.upstreamProvenance,
    expected: req.expectedProvenance,
    designSystem: req.designSystemContext,
    project: req.projectContext,
  });
  provChecks.push(...upstreamProv.checks);
  warnings.push(...upstreamProv.warnings);

  const rankingHashes = req.slots.map((s) => s.ranking.rankingHash);
  const designSystemHash = req.upstreamProvenance?.tokenArchitectureHash
    ? sha256({
        tokenArchitectureHash: req.upstreamProvenance.tokenArchitectureHash,
        typographyHash: req.upstreamProvenance.typographyHash,
        colorHash: req.upstreamProvenance.colorHash,
        layoutHash: req.upstreamProvenance.layoutHash,
        motionHash: req.upstreamProvenance.motionHash,
      })
    : undefined;

  const finalize = (
    partial: Omit<
      CompositionDecisionRecord,
      '$schema' | 'recordVersion' | 'compositionId' | 'decisionId' | 'decisionHash'
    >,
  ): CompositionDecisionRecord => {
    const hashPayload = {
      pageId: partial.pageId,
      outcome: partial.outcome,
      provenance: partial.provenance,
      totalGlobalScore: partial.totalGlobalScore,
      assignments: partial.selectedAssignments.map((a) => ({
        slotId: a.slotId,
        componentId: a.componentId,
      })),
      hardInvariantChecks: partial.hardInvariantChecks,
      provenanceChecks: partial.provenanceChecks,
      searchReport: partial.searchReport,
    };
    const decisionHash = sha256(hashPayload);
    const short = decisionHash.slice(0, 12).toUpperCase();
    const record = CompositionDecisionRecordSchema.parse({
      ...partial,
      compositionId: `CMPG-${short}`,
      decisionId: `CDR-${short}`,
      decisionHash,
    });
    return deepFreeze(record) as CompositionDecisionRecord;
  };

  const emptyDims = [
    'sharedVisualLanguage',
    'layoutBalance',
    'typography',
    'spacing',
    'density',
    'dataVisualizationConsistency',
  ].map((dimension) => ({
    dimension: dimension as CompositionDecisionRecord['dimensionEvaluations'][number]['dimension'],
    applicability: 'NOT_APPLICABLE' as const,
    score: 0,
    confidence: 'UNKNOWN' as const,
    verificationStatus: 'UNVERIFIED' as const,
    isHeuristic: true as const,
    evidence: ['Composition abstained before scoring.'],
    positiveFactors: [],
    negativeFactors: [],
    diagnostics: [],
    rationale: 'Not evaluated because composition did not produce a feasible assignment.',
  }));

  if (provChecks.some((c) => !c.passed)) {
    return finalize({
      pageId: req.pageId,
      pageTitle: req.pageTitle,
      pageArchetype: req.pageArchetype,
      outcome: 'BLOCKED_PROVENANCE',
      provenance: {
        registryId,
        registryHash,
        rankingHashes,
        ...(req.upstreamProvenance?.specificationRevision
          ? { specificationRevision: req.upstreamProvenance.specificationRevision }
          : {}),
        ...(req.upstreamProvenance?.specificationHash
          ? { specificationHash: req.upstreamProvenance.specificationHash }
          : {}),
        ...(req.upstreamProvenance?.ddrDecisionHash
          ? { ddrDecisionHash: req.upstreamProvenance.ddrDecisionHash }
          : {}),
        ...(designSystemHash ? { designSystemHash } : {}),
      },
      totalGlobalScore: null,
      objectiveBreakdown: null,
      selectedAssignments: [],
      expandedRequiredChildren: [],
      tokenRoleUnion: [],
      c38SeedRolesUsed: [],
      dimensionEvaluations: emptyDims,
      visualCoherenceSummary: { score: 0, strengths: [], concerns: ['Blocked on provenance.'] },
      technicalFitSummary: {
        score: 0,
        accessibilityFindings: [],
        responsiveFindings: [],
        uncoveredRequirementIds: req.requiredRequirementIds,
        dependencySummary: 'Not evaluated.',
        runtimeVerified: false,
      },
      antiTemplateFindings: [],
      crossPageConsistency: { evaluatedAgainstPages: [], consistent: true, findings: [] },
      dependencyLedger: [],
      hardInvariantChecks: [],
      provenanceChecks: provChecks,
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
        notes: ['Blocked by provenance or semantic consistency gate prior to search.'],
      },
      rejectedAlternatives: [],
      requiredApprovals: [
        'Resolve upstream provenance / hash / semantic mismatches before composing.',
      ],
      runtimeVerificationChecklist: [],
      warnings,
      limitations: BASE_LIMITATIONS,
      selectionRationale: ['Abstained due to failed provenance or semantic consistency check.'],
      abstentionReason: provChecks
        .filter((c) => !c.passed)
        .map((c) => `[${c.gateId}] ${c.evidence}`)
        .join(' '),
    });
  }

  // Solve global page composition
  const solved = solvePageComposition(byId, req);

  if (solved.missingRequiredSlots.length > 0 || !solved.best) {
    const outcome: CompositionOutcomeStatus =
      solved.missingRequiredSlots.length > 0
        ? 'INCOMPLETE_SLOTS'
        : solved.searchReport.budgetExhausted
          ? 'SEARCH_BUDGET_EXHAUSTED'
          : 'NO_VIABLE_COMPOSITION';
    const preservedDims = solved.bestInfeasibleSample?.dimensions ?? emptyDims;
    const failedSampleChecks = solved.bestInfeasibleSample
      ? solved.bestInfeasibleSample.invariant.checks.filter((c) => !c.passed)
      : [];
    const hardChecks: RankingHardGateCheck[] = [
      makeGate(
        outcome === 'INCOMPLETE_SLOTS' ? 'CG-REQUIRED-SLOTS' : 'CG-SEARCH-FEASIBILITY',
        outcome === 'INCOMPLETE_SLOTS'
          ? 'All required slots must have viable candidates.'
          : 'Feasible composition must satisfy all hard invariants within search budget.',
        false,
        outcome === 'SEARCH_BUDGET_EXHAUSTED' ? 'UNVERIFIED' : 'VIOLATED',
        solved.searchReport.notes.join(' '),
      ),
      ...failedSampleChecks,
    ];
    const vizConcerns = preservedDims.flatMap((d) =>
      d.diagnostics
        .filter((diag) => diag.enforcementClass === 'MANDATORY_CONFLICT')
        .map((diag) => `[${diag.code}] ${diag.message}`),
    );
    return finalize({
      pageId: req.pageId,
      pageTitle: req.pageTitle,
      pageArchetype: req.pageArchetype,
      outcome,
      provenance: {
        registryId,
        registryHash,
        rankingHashes,
        ...(req.upstreamProvenance?.specificationRevision
          ? { specificationRevision: req.upstreamProvenance.specificationRevision }
          : {}),
        ...(req.upstreamProvenance?.specificationHash
          ? { specificationHash: req.upstreamProvenance.specificationHash }
          : {}),
        ...(req.upstreamProvenance?.ddrDecisionHash
          ? { ddrDecisionHash: req.upstreamProvenance.ddrDecisionHash }
          : {}),
        ...(designSystemHash ? { designSystemHash } : {}),
      },
      totalGlobalScore: null,
      objectiveBreakdown: null,
      selectedAssignments: [],
      expandedRequiredChildren: [],
      tokenRoleUnion: [],
      c38SeedRolesUsed: [],
      dimensionEvaluations: preservedDims,
      visualCoherenceSummary: {
        score: solved.bestInfeasibleSample?.visualCoherenceScore ?? 0,
        strengths: [],
        concerns: [outcome, ...vizConcerns],
      },
      technicalFitSummary: {
        score: 0,
        accessibilityFindings: solved.bestInfeasibleSample?.a11yFindings ?? [],
        responsiveFindings: solved.bestInfeasibleSample?.responsiveFindings ?? [],
        uncoveredRequirementIds: req.requiredRequirementIds,
        dependencySummary: 'No feasible composition formed.',
        runtimeVerified: false,
      },
      antiTemplateFindings: solved.bestInfeasibleSample?.antiTemplate ?? [],
      crossPageConsistency: { evaluatedAgainstPages: [], consistent: true, findings: [] },
      dependencyLedger: [],
      hardInvariantChecks: hardChecks,
      provenanceChecks: provChecks,
      searchReport: solved.searchReport,
      rejectedAlternatives: solved.rejectedAlternatives,
      requiredApprovals: [
        ...(vizConcerns.length > 0
          ? [
              'Resolve mandatory visualization conflict(s) documented in dataVisualizationConsistency diagnostics.',
            ]
          : []),
        outcome === 'SEARCH_BUDGET_EXHAUSTED'
          ? 'Increase search budget or narrow slot pools before concluding infeasibility.'
          : 'Relax conflicting constraints or broaden slot discovery candidates with explicit user approval.',
      ],
      runtimeVerificationChecklist: [],
      warnings,
      limitations: BASE_LIMITATIONS,
      selectionRationale: [
        outcome === 'SEARCH_BUDGET_EXHAUSTED'
          ? 'Search budget exhausted without finding a feasible set; feasibility remains UNKNOWN (not proven infeasible).'
          : outcome === 'INCOMPLETE_SLOTS'
            ? `Missing required slot candidates: ${solved.missingRequiredSlots.join(', ')}.`
            : 'No feasible combination satisfied all hard composition invariants.',
      ],
      abstentionReason: solved.searchReport.notes.join(' '),
    });
  }

  const best = solved.best;
  const crossPage = evaluateCrossPageConsistency(best.assignment, req);
  if (!crossPage.consistent) {
    warnings.push(...crossPage.findings);
  }

  const selectedAssignments = best.assignment.map((a) => {
    const tokenRoles = new Set<string>();
    for (const [k, v] of Object.entries(a.descriptor.tokenDependencies)) {
      if (k === 'noHardcodedValues') continue;
      for (const role of v as string[]) tokenRoles.add(role);
    }
    return {
      slotId: a.slot.slotId,
      slotRole: a.slot.slotRole,
      pageRegion: a.slot.pageRegion,
      componentId: a.descriptor.id,
      componentName: a.descriptor.name,
      locked: Boolean(a.slot.lockedComponentId),
      rankingScore: a.ranked.totalWeightedScore,
      ...(a.ranked.rank !== undefined ? { rankingRank: a.ranked.rank } : {}),
      requiredChildIds: best.invariant.expanded.requiredChildrenBySlot.get(a.slot.slotId) ?? [],
      tokenRoles: [...tokenRoles].sort(),
      requirementIds: a.slot.requirementIds,
    };
  });

  const requiredApprovals: string[] = [
    ...best.invariant.conditions,
    ...(req.upstreamProvenance?.ddrOutcome === 'SELECTED_WITH_CONDITIONS'
      ? ['Upstream Phase 08 DesignDecisionRecord is SELECTED_WITH_CONDITIONS.']
      : []),
    ...(solved.tiedWinners.length > 1
      ? [
          `${solved.tiedWinners.length} compositions tied within 0.01 global score; explicit approval advised.`,
        ]
      : []),
    ...(best.antiTemplate.some((f) => f.severity === 'ERROR')
      ? ['Resolve ERROR-level anti-template finding (e.g., decorative statistics without data).']
      : []),
  ];

  const outcome: CompositionOutcomeStatus =
    solved.tiedWinners.length > 1
      ? 'TIE_REQUIRES_APPROVAL'
      : requiredApprovals.length > 0 ||
          best.uncoveredRequirementIds.length > 0 ||
          !crossPage.consistent
        ? 'COMPOSED_WITH_CONDITIONS'
        : 'COMPOSED';

  const runtimeChecklist = [
    'Verify actual DOM landmark structure, heading hierarchy, and unique accessible names in browser.',
    'Verify keyboard navigation order, focus indicators (WCAG 2.2 SC 2.4.7 / 2.4.11), and modal focus-trap containment/restoration.',
    'Verify contrast ratios (4.5:1 normal text, 3:1 large text / non-text) on rendered light/dark themes.',
    'Verify responsive reflow at 320px, tablet, desktop, and RTL (if applicable) with zero unintended horizontal overflow.',
    'Verify reduced-motion behavior under prefers-reduced-motion: reduce.',
  ];
  if (
    best.dimensions.some(
      (d) => d.dimension === 'dataVisualizationConsistency' && d.applicability === 'APPLICABLE',
    )
  ) {
    runtimeChecklist.push(
      'Verify chart tooltips, keyboard/screen-reader alternatives, axis labels, currency/unit/date formatting against live datasets.',
    );
  }

  return finalize({
    pageId: req.pageId,
    pageTitle: req.pageTitle,
    pageArchetype: req.pageArchetype,
    outcome,
    provenance: {
      registryId,
      registryHash,
      rankingHashes,
      ...(req.upstreamProvenance?.specificationRevision
        ? { specificationRevision: req.upstreamProvenance.specificationRevision }
        : {}),
      ...(req.upstreamProvenance?.specificationHash
        ? { specificationHash: req.upstreamProvenance.specificationHash }
        : {}),
      ...(req.upstreamProvenance?.ddrDecisionHash
        ? { ddrDecisionHash: req.upstreamProvenance.ddrDecisionHash }
        : {}),
      ...(designSystemHash ? { designSystemHash } : {}),
    },
    totalGlobalScore: best.totalGlobalScore,
    objectiveBreakdown: {
      slotSuitabilityAverage: best.slotSuitabilityAverage,
      visualCoherenceScore: best.visualCoherenceScore,
      technicalFitScore: best.technicalFitScore,
      antiTemplatePenalty: best.antiTemplatePenalty,
      dependencyBloatPenalty: best.dependencyBloatPenalty,
      optionalAccumulationPenalty: best.optionalAccumulationPenalty,
    },
    selectedAssignments,
    expandedRequiredChildren: best.invariant.expanded.allRequiredChildren,
    tokenRoleUnion: best.invariant.expanded.tokenRoleUnion,
    c38SeedRolesUsed: best.invariant.expanded.c38SeedRolesUsed,
    dimensionEvaluations: best.dimensions,
    visualCoherenceSummary: {
      score: best.visualCoherenceScore,
      strengths: best.dimensions.flatMap((d) => d.positiveFactors).slice(0, 8),
      concerns: best.dimensions.flatMap((d) => d.negativeFactors).slice(0, 8),
    },
    technicalFitSummary: {
      score: best.technicalFitScore,
      accessibilityFindings: best.a11yFindings,
      responsiveFindings: best.responsiveFindings,
      uncoveredRequirementIds: best.uncoveredRequirementIds,
      dependencySummary: `${best.invariant.expanded.externalPackageCount} deduplicated external package(s) (${best.invariant.expanded.approvalRequiredDeps.length} uninstalled required).`,
      runtimeVerified: false,
    },
    antiTemplateFindings: best.antiTemplate,
    crossPageConsistency: crossPage,
    dependencyLedger: best.invariant.expanded.ledger,
    hardInvariantChecks: best.invariant.checks,
    provenanceChecks: provChecks,
    searchReport: solved.searchReport,
    rejectedAlternatives: solved.rejectedAlternatives,
    requiredApprovals,
    runtimeVerificationChecklist: runtimeChecklist,
    warnings,
    limitations: BASE_LIMITATIONS,
    selectionRationale: [
      `Selected ${selectedAssignments.length} slot assignment(s) (${best.invariant.expanded.allRequiredChildren.length} required DAG child component(s) expanded) scoring ${best.totalGlobalScore.toFixed(2)}/10 via ${solved.searchReport.strategy} (${solved.searchReport.exactnessClaim}).`,
      ...(solved.searchReport.greedyComparison.scoreDelta !== null &&
      solved.searchReport.greedyComparison.scoreDelta > 0
        ? [
            `Outperformed greedy top-1 baseline by +${solved.searchReport.greedyComparison.scoreDelta.toFixed(2)} across slot(s) [${solved.searchReport.greedyComparison.differedSlots.join(', ')}].`,
          ]
        : []),
      ...(solved.searchReport.greedyComparison.feasible === false
        ? [
            'Greedy top-1-per-slot baseline was infeasible; global optimizer found a valid composition.',
          ]
        : []),
    ],
  });
}
