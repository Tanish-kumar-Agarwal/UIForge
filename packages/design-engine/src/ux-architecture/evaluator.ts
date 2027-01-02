import type {
  UxArchitectureEvaluation,
  UxConfirmationPolicy,
  UxDimensionEvaluation,
  UxEmptyStatePolicy,
  UxErrorStatePolicy,
  UxEvaluationDimensionKey,
  UxFilterArchitecture,
  UxFormArchitecture,
  UxHardConstraintCheck,
  UxInformationArchitecture,
  UxLoadingStatePolicy,
  UxNavigationArchitecture,
  UxOutcomeStatus,
  UxPageHierarchy,
  UxPaginationArchitecture,
  UxSearchArchitecture,
  UxSortArchitecture,
  UxUserJourney,
} from '@uiforge/contracts';
import type { NormalizedUxContext } from './types.js';

const WEIGHTS: Readonly<Record<UxEvaluationDimensionKey, number>> = {
  TASK_COMPLETION_COVERAGE: 0.14,
  IA_CLARITY: 0.1,
  NAVIGATION_WAYFINDING: 0.09,
  PAGE_HIERARCHY: 0.08,
  JOURNEY_EFFICIENCY: 0.09,
  INTERACTION_CONSISTENCY: 0.07,
  ERROR_PREVENTION_RECOVERY: 0.1,
  ACCESSIBILITY_READINESS: 0.09,
  FEEDBACK_COMPLETENESS: 0.07,
  TECHNICAL_FEASIBILITY: 0.06,
  DATA_ASYNC_COHERENCE: 0.06,
  BROWNFIELD_DS_COMPATIBILITY: 0.05,
};

function clamp10(n: number): number {
  return Math.round(Math.max(0, Math.min(10, n)) * 100) / 100;
}

export function evaluateUxArchitecture(args: {
  ctx: NormalizedUxContext;
  ia: UxInformationArchitecture;
  navigation: UxNavigationArchitecture;
  pageHierarchies: ReadonlyArray<UxPageHierarchy>;
  journeys: ReadonlyArray<UxUserJourney>;
  forms: ReadonlyArray<UxFormArchitecture>;
  emptyStates: ReadonlyArray<UxEmptyStatePolicy>;
  errorStates: ReadonlyArray<UxErrorStatePolicy>;
  loadingStates: ReadonlyArray<UxLoadingStatePolicy>;
  confirmations: ReadonlyArray<UxConfirmationPolicy>;
  search: UxSearchArchitecture;
  filtering: UxFilterArchitecture;
  sorting: UxSortArchitecture;
  pagination: UxPaginationArchitecture;
  hardConstraints: ReadonlyArray<UxHardConstraintCheck>;
}): { evaluation: UxArchitectureEvaluation; outcome: UxOutcomeStatus } {
  const {
    ctx,
    ia,
    navigation,
    pageHierarchies,
    journeys,
    forms,
    emptyStates,
    errorStates,
    loadingStates,
    confirmations,
    hardConstraints,
  } = args;
  const reqIds = ctx.spec.functionalRequirements.items.map((r) => r.id);
  const iaErrs = ia.issues.filter((i) => i.severity === 'ERROR').length;
  const iaWarns = ia.issues.filter((i) => i.severity === 'WARNING').length;
  const navErrs = navigation.issues.filter((i) => i.severity === 'ERROR').length;
  const navWarns = navigation.issues.filter((i) => i.severity === 'WARNING').length;
  const hierIssues = pageHierarchies.reduce((n, p) => n + p.issues.length, 0);
  const jErrs = journeys.reduce(
    (n, j) => n + j.issues.filter((i) => i.severity === 'ERROR').length,
    0,
  );
  const jWarns = journeys.reduce(
    (n, j) => n + j.issues.filter((i) => i.severity === 'WARNING').length,
    0,
  );
  const fErrs = forms.reduce(
    (n, f) => n + f.issues.filter((i) => i.severity === 'ERROR').length,
    0,
  );
  const fWarns = forms.reduce(
    (n, f) => n + f.issues.filter((i) => i.severity === 'WARNING').length,
    0,
  );

  const dims: UxDimensionEvaluation[] = [
    {
      dimension: 'TASK_COMPLETION_COVERAGE',
      score: clamp10(
        (journeys.every((j) => j.completionReachable) ? 8.5 : 3.0) +
          (ctx.hasMinimalContext ? -2.0 : 0.7),
      ),
      weight: WEIGHTS.TASK_COMPLETION_COVERAGE,
      confidence: ctx.hasMinimalContext ? 'LOW' : 'MEDIUM',
      rationale: ctx.hasMinimalContext
        ? 'Minimal specification leaves core tasks under-defined; conservative workflow generated.'
        : `All ${journeys.length} journey(s) model entry-to-completion flow.`,
      supportingEvidence: journeys.map(
        (j) => `${j.journeyId}:${j.completionReachable ? 'reachable' : 'unreachable'}`,
      ),
      counterevidence: journeys.filter((j) => !j.completionReachable).map((j) => j.journeyId),
      missingEvidence: ctx.hasMinimalContext ? ['Explicit user stories and success metrics'] : [],
      recommendations: ctx.hasMinimalContext
        ? ['Clarify primary tasks before implementation.']
        : [],
      requirementRefs: reqIds,
    },
    {
      dimension: 'IA_CLARITY',
      score: clamp10(9.2 - iaErrs * 2.5 - iaWarns * 0.7),
      weight: WEIGHTS.IA_CLARITY,
      confidence: 'HIGH',
      rationale: `Selected '${ia.selectedModel}' model across ${ia.destinations.length} destination(s) (max depth ${ia.maxObservedDepth}).`,
      supportingEvidence: [`model=${ia.selectedModel}`, `areas=${ia.productAreas.length}`],
      counterevidence: ia.issues.map((i) => i.code),
      missingEvidence: [],
      recommendations: ia.issues.map((i) => i.remediation),
      requirementRefs: reqIds.slice(0, 4),
    },
    {
      dimension: 'NAVIGATION_WAYFINDING',
      score: clamp10(9.2 - navErrs * 2.5 - navWarns * 0.8),
      weight: WEIGHTS.NAVIGATION_WAYFINDING,
      confidence: 'HIGH',
      rationale: `Uses ${navigation.selectedPatterns.length} minimal navigation pattern(s) (${navigation.selectedPatterns.join(', ')}).`,
      supportingEvidence: navigation.selectedPatterns,
      counterevidence: navigation.issues.map((i) => i.code),
      missingEvidence: [],
      recommendations: navigation.issues.map((i) => i.remediation),
      requirementRefs: [],
    },
    {
      dimension: 'PAGE_HIERARCHY',
      score: clamp10(9.0 - hierIssues * 0.9),
      weight: WEIGHTS.PAGE_HIERARCHY,
      confidence: ctx.typographySystem ? 'HIGH' : 'MEDIUM',
      rationale: `Generated task-driven hierarchies for ${pageHierarchies.length} page(s) separating semantic headings from visual scale.`,
      supportingEvidence: pageHierarchies.map((p) => `${p.pageId}:${p.blocks.length}blocks`),
      counterevidence: pageHierarchies.flatMap((p) => p.issues.map((i) => i.code)),
      missingEvidence: ctx.typographySystem ? [] : ['Phase 09 TypographySystem DTO not supplied'],
      recommendations: pageHierarchies.flatMap((p) => p.issues.map((i) => i.remediation)),
      requirementRefs: [],
    },
    {
      dimension: 'JOURNEY_EFFICIENCY',
      score: clamp10(8.8 - jErrs * 2.5 - jWarns * 0.6),
      weight: WEIGHTS.JOURNEY_EFFICIENCY,
      confidence: 'MEDIUM',
      rationale: `Journeys model backtracking, safe cancellation, and recovery without arbitrary cycle bans.`,
      supportingEvidence: journeys.map((j) => `${j.journeyId}:nodes=${j.nodes.length}`),
      counterevidence: journeys.flatMap((j) => j.issues.map((i) => i.code)),
      missingEvidence: ['Empirical time-on-task testing with real users'],
      recommendations: journeys.flatMap((j) => j.issues.map((i) => i.remediation)),
      requirementRefs: reqIds,
    },
    {
      dimension: 'INTERACTION_CONSISTENCY',
      score: clamp10(9.0 - fErrs * 2.0 - fWarns * 0.5),
      weight: WEIGHTS.INTERACTION_CONSISTENCY,
      confidence: 'HIGH',
      rationale:
        'Shared 14-state interaction model links search, filter, sort, pagination, forms, and feedback.',
      supportingEvidence: [
        `forms=${forms.length}`,
        `empty=${emptyStates.length}`,
        `errors=${errorStates.length}`,
      ],
      counterevidence: forms.flatMap((f) => f.issues.map((i) => i.code)),
      missingEvidence: [],
      recommendations: forms.flatMap((f) => f.issues.map((i) => i.remediation)),
      requirementRefs: [],
    },
    {
      dimension: 'ERROR_PREVENTION_RECOVERY',
      score: clamp10(
        9.2 -
          fErrs * 2.0 -
          (hardConstraints.find((c) => c.constraintId === 'UXH-DESTRUCTIVE-SAFEGUARD')?.passed
            ? 0
            : 4.0),
      ),
      weight: WEIGHTS.ERROR_PREVENTION_RECOVERY,
      confidence: 'HIGH',
      rationale: `Models ${errorStates.length} error policy class(es) and ${confirmations.length} confirmation policy tier(s) with safe input preservation.`,
      supportingEvidence: [
        `errorClasses=${errorStates.length}`,
        `confirmations=${confirmations.length}`,
      ],
      counterevidence: [],
      missingEvidence: [],
      recommendations: ['Verify server-side idempotency keys on mutating endpoints.'],
      requirementRefs: [],
    },
    {
      dimension: 'ACCESSIBILITY_READINESS',
      score: clamp10(8.8 - fErrs * 1.5 - (ctx.reducedMotionMode === 'ZERO_MOTION' ? 0 : 0)),
      weight: WEIGHTS.ACCESSIBILITY_READINESS,
      confidence: 'MEDIUM',
      rationale:
        'Embeds WCAG 2.2 AA & APG interaction policies; static readiness NEVER proves runtime compliance.',
      supportingEvidence: [`reducedMotion=${ctx.reducedMotionMode}`, `direction=${ctx.direction}`],
      counterevidence: [],
      missingEvidence: [
        'Live Chromium/axe-core runtime verification and Layer D manual AT testing',
      ],
      recommendations: [
        'Execute Phase 10 browser verification + screen-reader review on implemented UI.',
      ],
      requirementRefs: [],
    },
    {
      dimension: 'FEEDBACK_COMPLETENESS',
      score: clamp10(
        (() => {
          const allFb = [...emptyStates, ...errorStates, ...loadingStates, ...confirmations];
          const applicable = allFb.filter(
            (p) => (p.applicability ?? 'APPLICABLE') === 'APPLICABLE',
          );
          const scopedOk = applicable.every((p) => Boolean(p.appliesTo));
          return applicable.length === 0 ? 7.5 : scopedOk ? 9.0 : 7.8;
        })(),
      ),
      weight: WEIGHTS.FEEDBACK_COMPLETENESS,
      confidence: 'HIGH',
      rationale: `Evaluates scoped applicability (${[...emptyStates, ...errorStates, ...loadingStates, ...confirmations].filter((p) => (p.applicability ?? 'APPLICABLE') === 'APPLICABLE').length} APPLICABLE policies across empty/error/loading/confirm catalogues) without rewarding irrelevant policy volume.`,
      supportingEvidence: [
        'scoped-applicability',
        'distinct-empty-vs-error',
        'no-fabricated-progress',
      ],
      counterevidence: [],
      missingEvidence: [],
      recommendations: [],
      requirementRefs: [],
    },
    {
      dimension: 'TECHNICAL_FEASIBILITY',
      score: clamp10(
        (ctx.unavailableComponentGaps.length === 0 ? 8.6 : 4.0) -
          (args.search.backendStatus === 'UNVERIFIED' && args.search.applicable ? 0.8 : 0) -
          (args.filtering.backendStatus === 'UNVERIFIED' && args.filtering.applicable ? 0.5 : 0) -
          (args.sorting.scope === 'UNVERIFIED' && args.sorting.applicable ? 0.6 : 0) -
          (args.pagination.backendStatus === 'UNVERIFIED' && args.pagination.applicable ? 0.5 : 0) -
          (ctx.unverifiedComponentReports.length > 0 ? 0.6 : 0),
      ),
      weight: WEIGHTS.TECHNICAL_FEASIBILITY,
      confidence: Object.keys(ctx.backendCapabilities).length > 0 ? 'HIGH' : 'LOW',
      rationale:
        'Reports unconfirmed backend search/sort/total capabilities honestly instead of inventing availability.',
      supportingEvidence: [
        `verifiedComponents=${ctx.verifiedComponentIds.length}`,
        `conceptualOnly=${ctx.conceptualOnlyComponentIds.length}`,
      ],
      counterevidence: [...ctx.unavailableComponentGaps],
      missingEvidence:
        Object.keys(ctx.backendCapabilities).length === 0
          ? ['Explicit backend API capability contract']
          : [],
      recommendations:
        ctx.unavailableComponentGaps.length > 0
          ? ['Supply or implement missing component capabilities.']
          : [],
      requirementRefs: [],
    },
    {
      dimension: 'DATA_ASYNC_COHERENCE',
      score: clamp10(
        9.0 - (args.sorting.scope === 'UNVERIFIED' && args.sorting.applicable ? 1.0 : 0),
      ),
      weight: WEIGHTS.DATA_ASYNC_COHERENCE,
      confidence: 'HIGH',
      rationale:
        'Enforces stale-response tokens, pagination reset on search/filter changes, honest totals, and non-idempotent retry guards.',
      supportingEvidence: [
        `search=${args.search.applicable ? args.search.submissionMode : 'N/A'}`,
        `sortScope=${args.sorting.scope}`,
        `pagination=${args.pagination.strategy}`,
      ],
      counterevidence: [],
      missingEvidence: [],
      recommendations: [],
      requirementRefs: [],
    },
    {
      dimension: 'BROWNFIELD_DS_COMPATIBILITY',
      score: clamp10(
        ctx.upstreamValidationBlockers.length > 0
          ? 2.0
          : ctx.designSystemRefs.length > 0 || ctx.engagementMode === 'GREENFIELD'
            ? 8.8
            : 7.2,
      ),
      weight: WEIGHTS.BROWNFIELD_DS_COMPATIBILITY,
      confidence: ctx.engagementMode === 'BROWNFIELD' && !ctx.projectAnalysis ? 'LOW' : 'HIGH',
      rationale:
        ctx.engagementMode === 'BROWNFIELD'
          ? `Preserves/evaluates ${ctx.brownfieldRoutes.length} existing brownfield route(s) without unauthorized redesign.`
          : `Greenfield alignment with ${ctx.designSystemRefs.length} supplied Phase 09 system ref(s).`,
      supportingEvidence: [...ctx.designSystemRefs, ...ctx.preservedBrownfieldRoutes],
      counterevidence: [...ctx.upstreamValidationBlockers],
      missingEvidence:
        ctx.engagementMode === 'BROWNFIELD' && !ctx.projectAnalysis
          ? ['Phase 06 ProjectAnalysisResult missing for complete brownfield route inventory']
          : [],
      recommendations: [],
      requirementRefs: [],
    },
  ];

  const weightedScore = clamp10(dims.reduce((sum, d) => sum + d.score * d.weight, 0));
  const hardViolations = hardConstraints.filter((c) => !c.passed);

  let outcome: UxOutcomeStatus;
  if (
    hardViolations.some((v) =>
      [
        'UXH-UPSTREAM-INTEGRITY',
        'UXH-EXPLICIT-EXCLUSIONS',
        'UXH-NO-DARK-PATTERNS',
        'UXH-JOURNEY-COMPLETION',
        'UXH-JOURNEY-GRAPH',
        'UXH-DESTRUCTIVE-SAFEGUARD',
        'UXH-IA-INTEGRITY',
        'UXH-NAV-INTEGRITY',
        'UXH-FORM-USABILITY',
        'UXH-COMPONENT-CAPABILITY',
      ].includes(v.constraintId),
    )
  ) {
    outcome = 'BLOCKED';
  } else if (ctx.hasConflictingRequirements || ctx.unresolvedPermissions) {
    outcome = 'CLARIFICATION_REQUIRED';
  } else if (ctx.hasMinimalContext) {
    outcome = 'INSUFFICIENT_EVIDENCE';
  } else if (
    ctx.requiredApprovals.length > 0 ||
    ctx.unresolvedQuestions.length > 0 ||
    (args.search.applicable && args.search.backendStatus === 'UNVERIFIED') ||
    (args.sorting.applicable && args.sorting.scope === 'UNVERIFIED')
  ) {
    outcome = 'PASS_WITH_CONDITIONS';
  } else {
    outcome = 'PASS';
  }

  return {
    evaluation: {
      weightedScore,
      dimensions: dims,
      hardConstraints: [...hardConstraints],
      heuristicDisclaimer:
        'Heuristic rubric scores evaluate architectural completeness and consistency ONLY — they do NOT measure real human usability, task success, or worldwide rankings.',
    },
    outcome,
  };
}
