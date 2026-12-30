import type {
  AccessibilityContextDimension,
  AccessibilityContextRequirement,
  ConversionGoalContextDimension,
  DesignContextConstraint,
  DesignContextFinding,
  DesignContextImplication,
  ExistingVisualIdentityDimension,
  InteractionComplexityContextDimension,
} from '@uiforge/contracts';
import {
  PHASE05_EVIDENCE,
  dedupeStrings,
  makeConstraint,
  makeFinding,
  makeImplication,
  mapProvenanceToFactStatus,
  type DimensionBuilderContext,
} from './shared.js';

export function buildConversionGoalDimension(
  ctx: DimensionBuilderContext,
): ConversionGoalContextDimension {
  const { spec } = ctx;
  const goals = spec.businessGoals.goals;

  const confirmedGoals = goals.filter((g) => g.provenanceTag === 'CONFIRMED');
  const otherGoals = goals.filter((g) => g.provenanceTag !== 'CONFIRMED');

  const primaryOutcomes = dedupeStrings(
    (confirmedGoals.length > 0 ? confirmedGoals.slice(0, 2) : otherGoals.slice(0, 1)).map(
      (g) => g.value,
    ),
  );
  const secondaryOutcomes = dedupeStrings(
    [
      ...(confirmedGoals.length > 0 ? confirmedGoals.slice(2) : []),
      ...(confirmedGoals.length > 0 ? otherGoals : otherGoals.slice(1)),
    ].map((g) => g.value),
  );

  const taskCompletionFlows = dedupeStrings(
    spec.userJourneys.items.map((j) => `${j.title}: ${j.successOutcome}`),
  );

  const commercialObjectives = dedupeStrings(
    goals
      .filter((g) =>
        /\b(?:sale|revenue|convert|conversion|checkout|lead|signup|subscri|book|inquiry|purchase|acquire|retain|monetiz)\b/i.test(
          `${g.goalType} ${g.value}`,
        ),
      )
      .map((g) => g.value),
  );

  // Strict zero-fabrication rule: ONLY user-confirmed measurable goals enter statedMeasurableCriteria
  const statedMeasurableCriteria = dedupeStrings(
    goals.filter((g) => g.measurable && g.provenanceTag === 'CONFIRMED').map((g) => g.value),
  );

  const proposedEvaluationCriteria = dedupeStrings([
    ...spec.businessGoals.proposedMetrics.map((m) => m.value),
    ...(statedMeasurableCriteria.length === 0 && goals.length > 0
      ? [
          'Define baseline task-completion rate and key funnel drop-off instrumentation before setting numeric KPI targets.',
        ]
      : []),
  ]);

  const findings: DesignContextFinding[] = [];
  const unresolvedQuestions: string[] = [];
  const implications: DesignContextImplication[] = [];
  const limitations: string[] = [];

  if (goals.length === 0 && spec.businessGoals.status === 'UNRESOLVED') {
    findings.push(
      makeFinding('CNV', 1, {
        statement: 'No business outcomes or conversion goals were stated in the specification.',
        factStatus: 'UNKNOWN',
        epistemicTier: 'EVIDENCE_SUPPORTED_HEURISTIC',
        confidence: 'UNKNOWN',
        sourceEvidence: 'spec.businessGoals',
      }),
    );
    unresolvedQuestions.push(
      'What single primary action or user outcome defines success for this product, and how will you measure it?',
    );
  } else {
    findings.push(
      makeFinding('CNV', 1, {
        statement: `Captured ${confirmedGoals.length} confirmed goal(s) and ${otherGoals.length} inferred/proposed goal(s); ${statedMeasurableCriteria.length} stated measurable criterion/criteria.`,
        factStatus: confirmedGoals.length > 0 ? 'VERIFIED_FACT' : 'CONTEXTUAL_INFERENCE',
        epistemicTier: 'EVIDENCE_SUPPORTED_HEURISTIC',
        confidence: confirmedGoals.length > 0 ? 'HIGH' : 'LOW',
        sourceEvidence: 'spec.businessGoals.goals',
      }),
    );
    if (statedMeasurableCriteria.length === 0) {
      unresolvedQuestions.push(
        'No measurable target criteria were stated. What baseline metrics or observable completion criteria will confirm success?',
      );
      limitations.push(
        'Proposed evaluation criteria are qualitative recommendations only — UIForge does not fabricate revenue, growth, or conversion KPI percentages.',
      );
    }
  }

  implications.push(
    makeImplication('CNV', 1, {
      implication:
        primaryOutcomes.length === 0
          ? 'Avoid premature funnel optimization patterns until the primary user outcome is confirmed.'
          : `Organize page visual hierarchy so the primary outcome ("${primaryOutcomes[0]}") remains unmistakable without resorting to manipulative urgency patterns.`,
      reason:
        primaryOutcomes.length === 0
          ? 'Optimizing hero layouts or CTA prominence around guessed goals risks emphasizing the wrong workflow.'
          : 'Clear task hierarchy reduces friction toward actual outcomes while honest transparency preserves long-term trust (aesthetic-usability effect cannot mask broken task completion).',
      affectedDimensions: ['conversionGoal', 'contentVolume', 'interactionComplexity'],
      factStatus: primaryOutcomes.length === 0 ? 'UNKNOWN' : 'CONTEXTUAL_INFERENCE',
      directionGuidanceHint:
        commercialObjectives.length > 0
          ? 'Balance clear primary CTA prominence with transparent pricing, policies, and accessible form recovery.'
          : 'Center layout focus around verified primary task completion.',
    }),
  );

  return {
    dimension: 'conversionGoal',
    status: spec.businessGoals.status,
    primaryOutcomes,
    secondaryOutcomes,
    taskCompletionFlows,
    commercialObjectives,
    statedMeasurableCriteria,
    proposedEvaluationCriteria,
    fabricationGuard:
      'Zero fabricated KPIs: numeric targets appear only when explicitly stated and confirmed by the user; proposedEvaluationCriteria are non-binding recommendations.',
    summary:
      primaryOutcomes.length === 0
        ? 'Conversion goals are UNRESOLVED — awaiting primary user/business outcome.'
        : `Conversion goals (${spec.businessGoals.status}): ${primaryOutcomes.length} primary, ${secondaryOutcomes.length} secondary, ${statedMeasurableCriteria.length} stated measurable criterion/criteria.`,
    confidence:
      spec.businessGoals.status === 'STATED'
        ? 'HIGH'
        : spec.businessGoals.status === 'PARTIALLY_INFERRED'
          ? 'MEDIUM'
          : 'UNKNOWN',
    origin: confirmedGoals.length > 0 ? 'EXPLICIT_USER_REQUIREMENT' : 'UNRESOLVED',
    findings,
    constraints: [],
    unresolvedQuestions,
    implications,
    downstreamDesignGuidance:
      primaryOutcomes.length === 0
        ? ['Clarify primary user outcome before prioritizing call-to-action hierarchy.']
        : [
            `Keep primary visual flow focused on: ${primaryOutcomes[0]}`,
            'Use honest confirmation and error recovery rather than deceptive urgency patterns.',
          ],
    limitations,
  };
}

export function buildInteractionComplexityDimension(
  ctx: DimensionBuilderContext,
): InteractionComplexityContextDimension {
  const { spec, projectAnalysis } = ctx;

  // Strictly respect Phase 07 polarity: exclude PROHIBITED, OPTIONAL & PROPOSED-only boilerplate
  // from inflating active capability detection.
  const activeReqs = spec.functionalRequirements.items.filter(
    (r) =>
      r.priority !== 'PROHIBITED' &&
      r.priority !== 'OPTIONAL' &&
      (r.provenanceTag === 'CONFIRMED' || r.provenanceTag === 'INFERRED'),
  );
  const excludedReqs = spec.functionalRequirements.items.filter((r) => r.priority === 'PROHIBITED');

  const activeText = activeReqs
    .map((r) => `${r.category} ${r.title} ${r.description} ${r.expectedBehavior}`)
    .join(' \n ')
    .toLowerCase();

  const capabilities = {
    hasForms:
      /\b(?:forms?|inputs?|submit\w*|contact|sign[- ]?up|registr\w*|inquir\w*|onboard\w*|checkout|validat\w*)\b/i.test(
        activeText,
      ) || spec.visualConstraints.contentAssets.some((c) => c.type === 'forms-and-labels'),
    hasSearchOrFilter: /\b(?:search\w*|filter\w*|sort\w*|facet\w*|quer(?:y|ies)|lookup)\b/i.test(
      activeText,
    ),
    hasCrud: /\b(?:crud|creat\w*|edit\w*|updat\w*|delet\w*|manag\w*|archiv\w*|draft\w*)\b/i.test(
      activeText,
    ),
    hasAuthOrRbac:
      /\b(?:auth(?:enticat\w*|oriz\w*)?|log[- ]?in|sign[- ]?in|log[- ]?out|sso|roles?|permissions?|rbac|tenants?|admin\s+access)\b/i.test(
        activeText,
      ),
    hasPayments:
      /\b(?:payments?|checkout|billing|stripe|invoices?|subscriptions?|carts?|refunds?)\b/i.test(
        activeText,
      ),
    hasDataTablesOrCharts:
      /\b(?:tables?|grids?|charts?|graphs?|dashboards?|analytics|ledgers?|reports?|export\s+csv|metrics?)\b/i.test(
        activeText,
      ) || spec.visualConstraints.contentAssets.some((c) => c.type === 'tables-and-charts'),
    hasRealTimeOrNotifications:
      /\b(?:real[- ]?time|live|websockets?|stream\w*|notifications?|alerts?|polling|sync\w*)\b/i.test(
        activeText,
      ),
  };

  const capabilityCount = Object.values(capabilities).filter(Boolean).length;
  const confirmedJourneys = spec.userJourneys.items.filter(
    (j) => j.provenanceTag === 'CONFIRMED' || j.provenanceTag === 'INFERRED',
  );
  const journeyStepsMax = confirmedJourneys.reduce((max, j) => Math.max(max, j.steps.length), 0);
  const dataDependencies = dedupeStrings(
    spec.technicalConstraints.dataIntegrations.map((d) => `${d.entity} (${d.dataSourceStatus})`),
  );
  const brownfieldComps = projectAnalysis?.analysis.architecture.components.length ?? 0;

  const hasAnyEvidence =
    activeReqs.length > 0 || confirmedJourneys.length > 0 || brownfieldComps > 0;

  let tier: InteractionComplexityContextDimension['tier'] = 'UNKNOWN';
  if (!hasAnyEvidence) {
    tier = 'UNKNOWN';
  } else if (
    capabilityCount >= 5 ||
    (capabilities.hasPayments && capabilities.hasAuthOrRbac) ||
    activeReqs.length >= 12
  ) {
    tier = 'CRITICAL';
  } else if (capabilityCount >= 3 || activeReqs.length >= 6 || journeyStepsMax >= 5) {
    tier = 'HIGH';
  } else if (capabilityCount >= 1 || activeReqs.length >= 2 || journeyStepsMax >= 2) {
    tier = 'MODERATE';
  } else {
    tier = 'LOW';
  }

  const workflowDepth: InteractionComplexityContextDimension['workflowDepth'] =
    tier === 'UNKNOWN'
      ? 'UNKNOWN'
      : capabilities.hasAuthOrRbac && capabilities.hasCrud && capabilities.hasPayments
        ? 'DEEP_BRANCHING'
        : journeyStepsMax >= 4 || capabilityCount >= 3
          ? 'MULTI_STEP'
          : 'SHALLOW';

  const pageCount =
    spec.requiredPages.confirmed.length +
    spec.requiredPages.proposed.length +
    (projectAnalysis?.analysis.architecture.routes.filter((r) => r.type === 'page').length ?? 0);

  const navigationComplexity: InteractionComplexityContextDimension['navigationComplexity'] =
    tier === 'UNKNOWN'
      ? 'UNKNOWN'
      : capabilities.hasAuthOrRbac && pageCount >= 8
        ? 'MULTI_WORKSPACE'
        : pageCount >= 5 || capabilityCount >= 3
          ? 'HIERARCHICAL'
          : pageCount >= 2
            ? 'FLAT'
            : 'SINGLE_PAGE';

  const requiredInteractionStates = dedupeStrings([
    'default',
    'hover/focus-visible',
    'disabled (where applicable)',
    ...(activeReqs.length > 0 ? ['loading', 'error'] : []),
    ...(capabilities.hasSearchOrFilter || capabilities.hasDataTablesOrCharts || capabilities.hasCrud
      ? ['empty (with contextual CTA)', 'zero-results (with clear-filters action)']
      : []),
    ...(capabilities.hasForms
      ? ['inline validation error + form error summary', 'submitting', 'confirmation/success']
      : []),
    ...(capabilities.hasPayments
      ? ['pending authorization', 'explicit irreversible confirmation', 'payment failure recovery']
      : []),
    ...(capabilities.hasAuthOrRbac ? ['unauthenticated', 'permission-denied'] : []),
  ]);

  const cognitiveLoadLevel: InteractionComplexityContextDimension['cognitiveLoadLevel'] =
    tier === 'UNKNOWN'
      ? 'UNKNOWN'
      : tier === 'CRITICAL' || tier === 'HIGH'
        ? 'HIGH'
        : tier === 'MODERATE'
          ? 'MODERATE'
          : 'LOW';

  const findings: DesignContextFinding[] = [];
  const constraints: DesignContextConstraint[] = [];
  const unresolvedQuestions: string[] = [];
  const implications: DesignContextImplication[] = [];
  const limitations: string[] = [];

  if (tier === 'UNKNOWN') {
    findings.push(
      makeFinding('INT', 1, {
        statement:
          'Active functional requirements and user journeys are insufficient to classify interaction complexity.',
        factStatus: 'UNKNOWN',
        epistemicTier: 'EVIDENCE_SUPPORTED_HEURISTIC',
        confidence: 'UNKNOWN',
        sourceEvidence: 'spec.functionalRequirements / spec.userJourneys',
      }),
    );
    unresolvedQuestions.push(
      'What interactive workflows (forms, search/filtering, CRUD, authentication, payments, live updates) are required in scope?',
    );
  } else {
    findings.push(
      makeFinding('INT', 1, {
        statement: `Interaction complexity classified as '${tier}' from ${activeReqs.length} active requirement(s) (${excludedReqs.length} excluded/prohibited), ${capabilityCount} active capability group(s), and max journey depth ${journeyStepsMax}.`,
        factStatus: 'VERIFIED_FACT',
        epistemicTier: 'EVIDENCE_SUPPORTED_HEURISTIC',
        confidence: 'HIGH',
        sourceEvidence: 'spec.functionalRequirements (active only) / spec.userJourneys',
        evidenceIds: [PHASE05_EVIDENCE.COGNITIVE_CHUNKING, PHASE05_EVIDENCE.ERROR_MESSAGES],
      }),
    );
  }

  if (capabilities.hasPayments) {
    constraints.push(
      makeConstraint('INT', 1, {
        statement:
          'Do not apply optimistic UI updates to irreversible financial or authorization actions; require explicit server confirmation.',
        binding: true,
        source: 'Phase 05 EVID-DOM-002 guardrail triggered by active payment workflow',
        factStatus: 'CONTEXTUAL_INFERENCE',
      }),
    );
  }

  if (excludedReqs.length > 0) {
    limitations.push(
      `${excludedReqs.length} PROHIBITED requirement(s) were deliberately excluded from active capability counts so negated instructions do not inflate complexity.`,
    );
  }

  implications.push(
    makeImplication('INT', 1, {
      implication:
        cognitiveLoadLevel === 'HIGH'
          ? 'Use explicit progressive disclosure, persistent orientation cues, and predictable control placement to contain cognitive load.'
          : cognitiveLoadLevel === 'UNKNOWN'
            ? 'Avoid locking navigation shell or state architecture until active workflows are confirmed.'
            : 'Keep interaction chrome lightweight and avoid introducing unnecessary workspace framing for shallow workflows.',
      reason:
        cognitiveLoadLevel === 'HIGH'
          ? `Workflows combining ${capabilityCount} capability group(s) overload working memory without chunked structure, explicit states, and forgiving error recovery.`
          : 'Matching shell complexity to real workflow depth prevents over-engineering simple experiences or hiding critical state paths.',
      affectedDimensions: ['interactionComplexity', 'contentVolume', 'accessibilityRequirements'],
      factStatus: tier === 'UNKNOWN' ? 'UNKNOWN' : 'CONTEXTUAL_INFERENCE',
      directionGuidanceHint:
        cognitiveLoadLevel === 'HIGH'
          ? 'Prioritize directions with strong state clarity, predictable landmarks, and error recovery over purely experimental layouts.'
          : 'Simple workflows permit broader expressive flexibility provided accessibility floors hold.',
    }),
  );

  return {
    dimension: 'interactionComplexity',
    status: tier === 'UNKNOWN' ? 'UNKNOWN' : 'EVIDENCE_SUPPORTED',
    tier,
    activeRequirementCount: activeReqs.length,
    excludedRequirementCount: excludedReqs.length,
    workflowDepth,
    navigationComplexity,
    capabilities,
    requiredInteractionStates,
    dataDependencies,
    cognitiveLoadLevel,
    summary:
      tier === 'UNKNOWN'
        ? 'Interaction complexity is UNKNOWN (no active workflows or journeys specified).'
        : `Interaction complexity: ${tier} (active reqs=${activeReqs.length}, excluded=${excludedReqs.length}, workflow=${workflowDepth}, nav=${navigationComplexity}).`,
    confidence: tier === 'UNKNOWN' ? 'UNKNOWN' : 'HIGH',
    origin:
      activeReqs.length > 0
        ? 'EXPLICIT_USER_REQUIREMENT'
        : projectAnalysis
          ? 'EXISTING_PROJECT_FACT'
          : 'UNRESOLVED',
    findings,
    constraints,
    unresolvedQuestions,
    implications,
    downstreamDesignGuidance: dedupeStrings([
      `Design explicit visual treatments for all ${requiredInteractionStates.length} required interaction state(s).`,
      ...(capabilities.hasForms
        ? ['Follow plain-language inline error messaging + error summary (EVID-SYS-004).']
        : []),
      ...(capabilities.hasSearchOrFilter
        ? ['Provide actionable empty/zero-results states with clear-filter reset (EVID-SYS-005).']
        : []),
      ...(capabilities.hasPayments
        ? ['Forbid optimistic commits on payment/destructive flows (EVID-DOM-002).']
        : []),
    ]),
    limitations,
  };
}

export function buildAccessibilityDimension(
  ctx: DimensionBuilderContext,
): AccessibilityContextDimension {
  const { spec, projectAnalysis } = ctx;

  const normativeRequirements: AccessibilityContextRequirement[] = [
    {
      statement:
        'Text contrast >= 4.5:1 for normal text and >= 3:1 for large text (18pt or 14pt bold).',
      criterion: 'WCAG 2.2 SC 1.4.3 (Level AA)',
      evidenceId: PHASE05_EVIDENCE.CONTRAST_TEXT_AA,
      epistemicTier: 'NORMATIVE_STANDARD',
    },
    {
      statement:
        'Non-text UI component boundaries, controls, and meaningful graphical objects achieve >= 3:1 contrast against adjacent colors.',
      criterion: 'WCAG 2.2 SC 1.4.11 (Level AA)',
      evidenceId: PHASE05_EVIDENCE.CONTRAST_NON_TEXT_AA,
      epistemicTier: 'NORMATIVE_STANDARD',
    },
    {
      statement:
        'Pointer targets meet at least 24×24 CSS px or provide equivalent non-overlapping spacing offset.',
      criterion: 'WCAG 2.2 SC 2.5.8 (Level AA)',
      evidenceId: PHASE05_EVIDENCE.TARGET_SIZE_AA,
      epistemicTier: 'NORMATIVE_STANDARD',
    },
    {
      statement: 'All keyboard-operable interactive elements expose a visible focus indicator.',
      criterion: 'WCAG 2.2 SC 2.4.7 (Level AA)',
      evidenceId: PHASE05_EVIDENCE.FOCUS_VISIBLE,
      epistemicTier: 'NORMATIVE_STANDARD',
    },
    {
      statement:
        'All functionality is keyboard-operable with programmatically determinable name, role, and state (prefer native controls).',
      criterion: 'WCAG 2.2 SC 2.1.1 & SC 4.1.2 (Level A)',
      evidenceId: PHASE05_EVIDENCE.KEYBOARD_AND_NAME_ROLE_VALUE,
      epistemicTier: 'NORMATIVE_STANDARD',
    },
    {
      statement:
        'Modal dialogs move focus inside, trap focus until Esc/dismiss, and return focus to trigger.',
      criterion: 'W3C ARIA APG Modal Dialog Pattern',
      evidenceId: PHASE05_EVIDENCE.MODAL_FOCUS_TRAP,
      epistemicTier: 'NORMATIVE_STANDARD',
    },
  ];

  // Strictly separated from AA normative requirements (AAA / platform ergonomics / heuristics)
  const recommendedEnhancements: AccessibilityContextRequirement[] = [
    {
      statement:
        'Provide >= 44×44px touch targets on primary mobile/touch controls for reliable finger acquisition.',
      criterion: 'WCAG 2.2 SC 2.5.5 (Level AAA) / Apple HIG Touch Targets',
      evidenceId: PHASE05_EVIDENCE.TOUCH_TARGET_44PX,
      epistemicTier: 'EVIDENCE_SUPPORTED_HEURISTIC',
    },
    {
      statement: 'Enhance focus indicators to >= 3:1 adjacent contrast with a 2px perimeter ring.',
      criterion: 'WCAG 2.2 SC 2.4.13 (Level AAA Enhanced)',
      evidenceId: PHASE05_EVIDENCE.FOCUS_VISIBLE,
      epistemicTier: 'EVIDENCE_SUPPORTED_HEURISTIC',
    },
    {
      statement:
        'Clamp or disable non-essential transitions to opacity-only when prefers-reduced-motion: reduce is active.',
      criterion: 'WCAG 2.2 SC 2.3.3 (Level AAA) / Reduced Motion Best Practice',
      evidenceId: PHASE05_EVIDENCE.MOTION_CURVES,
      epistemicTier: 'EVIDENCE_SUPPORTED_HEURISTIC',
    },
    {
      statement:
        'Place plain-language remediation errors directly above inputs linked via aria-describedby plus a form error summary.',
      criterion: 'GOV.UK Form Error Pattern',
      evidenceId: PHASE05_EVIDENCE.ERROR_MESSAGES,
      epistemicTier: 'EVIDENCE_SUPPORTED_HEURISTIC',
    },
  ];

  const explicitUserNeeds = dedupeStrings([
    ...spec.targetAudience.accessibilityNeeds.map((a) => a.value),
    ...spec.nonFunctionalRequirements.items
      .filter((n) => n.category === 'accessibility')
      .map((n) => n.statement),
    ...spec.technicalConstraints.constraints
      .filter((c) => c.category === 'accessibility')
      .map((c) => c.statement),
  ]);

  const knownBrownfieldSignals: string[] = [];
  if (projectAnalysis) {
    const s = projectAnalysis.analysis.signals.accessibility;
    knownBrownfieldSignals.push(
      `Static signal only (NOT a WCAG compliance score): ariaAttributes=${s.ariaAttributesCount}, explicitRoles=${s.explicitRolesCount}, semanticElements=${s.semanticElementsCount}.`,
    );
    if (s.divButtonsCount > 0) {
      knownBrownfieldSignals.push(
        `Static signal: ${s.divButtonsCount} clickable non-native div/span element(s) detected — verify keyboard & role semantics (SC 2.1.1 / 4.1.2).`,
      );
    }
    if (s.imagesWithoutAltCount > 0) {
      knownBrownfieldSignals.push(
        `Static signal: ${s.imagesWithoutAltCount} image(s) lacking explicit alt attribute — verify decorative vs informative intent.`,
      );
    }
    if (s.buttonsWithoutTypeCount > 0) {
      knownBrownfieldSignals.push(
        `Static signal: ${s.buttonsWithoutTypeCount} button(s) without explicit type attribute — confirm intended form submit behavior.`,
      );
    }
    if ((s.inputsWithoutLabelCount ?? 0) > 0) {
      knownBrownfieldSignals.push(
        `Static signal: ${s.inputsWithoutLabelCount} input(s) lacking statically detected label association — review accessible names.`,
      );
    }
  }

  const inclusiveInteractionNotes = [
    'Never encode status, errors, or chart series with color alone; pair hue with text labels, icons, or patterns.',
    'Keep body prose readable at >= 45–75ch measure with scalable relative units supporting browser zoom.',
    'Support keyboard navigation end-to-end without hover-only disclosure of essential controls.',
  ];

  const findings: DesignContextFinding[] = [
    makeFinding('A11Y', 1, {
      statement: `Baseline standard set to WCAG 2.2 AA (${normativeRequirements.length} normative criteria; ${recommendedEnhancements.length} separate non-normative enhancements).`,
      factStatus: 'VERIFIED_FACT',
      epistemicTier: 'NORMATIVE_STANDARD',
      confidence: 'HIGH',
      sourceEvidence: 'UIForge accessibility invariant + Phase 05 Tier-1 standards',
      evidenceIds: [
        PHASE05_EVIDENCE.CONTRAST_TEXT_AA,
        PHASE05_EVIDENCE.CONTRAST_NON_TEXT_AA,
        PHASE05_EVIDENCE.TARGET_SIZE_AA,
        PHASE05_EVIDENCE.FOCUS_VISIBLE,
        PHASE05_EVIDENCE.KEYBOARD_AND_NAME_ROLE_VALUE,
      ],
    }),
  ];
  if (explicitUserNeeds.length > 0) {
    findings.push(
      makeFinding('A11Y', 2, {
        statement: `Explicit project accessibility requirements recorded (${explicitUserNeeds.length}): ${explicitUserNeeds.join(' | ')}.`,
        factStatus: 'VERIFIED_FACT',
        epistemicTier: 'NORMATIVE_STANDARD',
        confidence: 'HIGH',
        sourceEvidence: 'spec.targetAudience.accessibilityNeeds / NFRs / constraints',
      }),
    );
  }
  if (knownBrownfieldSignals.length > 0) {
    findings.push(
      makeFinding('A11Y', 3, {
        statement: `Existing brownfield static accessibility signals attached (${knownBrownfieldSignals.length} entry/entries; requires runtime verification).`,
        factStatus: 'VERIFIED_FACT',
        epistemicTier: 'EVIDENCE_SUPPORTED_HEURISTIC',
        confidence: 'MEDIUM',
        sourceEvidence: 'Phase 06 ProjectAnalysisResult.signals.accessibility',
        limitations:
          'Static AST counts do not prove runtime accessibility, focus order, contrast ratios, or screen-reader behavior.',
      }),
    );
  }

  const constraints: DesignContextConstraint[] = [
    makeConstraint('A11Y', 1, {
      statement:
        'Aesthetic expression may never weaken WCAG 2.2 AA contrast (4.5:1 text / 3:1 large & non-text), 24×24 CSS px target size (SC 2.5.8), keyboard operability, or visible focus.',
      binding: true,
      source: 'UIForge WCAG 2.2 AA normative floor',
      factStatus: 'VERIFIED_FACT',
    }),
    ...explicitUserNeeds.map((need, idx) =>
      makeConstraint('A11Y', idx + 2, {
        statement: need,
        binding: true,
        source: 'Explicit user accessibility requirement',
        factStatus: 'VERIFIED_FACT',
      }),
    ),
  ];

  const implications: DesignContextImplication[] = [
    makeImplication('A11Y', 1, {
      implication:
        'Constrain every candidate visual direction to pass WCAG 2.2 AA floors while separating optional AAA ergonomics as explicit enhancements.',
      reason:
        'Conflating 44×44px AAA/HIG targets or reduced-motion AAA with AA mandates misstates legal conformance, while omitting AA floors breaks usability.',
      affectedDimensions: ['accessibilityRequirements', 'brandIdentity', 'interactionComplexity'],
      factStatus: 'VERIFIED_FACT',
      directionGuidanceHint:
        'Use aesthetic freedom within compliant contrast/target bounds; verify final contrast and keyboard order in a real browser later.',
    }),
  ];

  return {
    dimension: 'accessibilityRequirements',
    status: explicitUserNeeds.length > 0 ? 'BASELINE_AND_EXPLICIT' : 'BASELINE_ONLY',
    baselineStandard: 'WCAG_2_2_AA',
    normativeRequirements,
    recommendedEnhancements,
    explicitUserNeeds,
    knownBrownfieldSignals,
    inclusiveInteractionNotes,
    normativeVsRecommendationNote:
      'WCAG 2.2 AA (e.g., 24×24 CSS px SC 2.5.8, 4.5:1/3:1 SC 1.4.3/1.4.11, SC 2.4.7) is normative baseline. 44×44px (SC 2.5.5 AAA / Apple HIG), 2px/3:1 focus rings (SC 2.4.13 AAA), and prefers-reduced-motion (SC 2.3.3 AAA) are explicitly classified as recommended enhancements.',
    summary: `Accessibility: WCAG 2.2 AA baseline (${normativeRequirements.length} normative, ${recommendedEnhancements.length} recommended enhancements), ${explicitUserNeeds.length} explicit project need(s).`,
    confidence: 'HIGH',
    origin: explicitUserNeeds.length > 0 ? 'EXPLICIT_USER_REQUIREMENT' : 'EXISTING_PROJECT_FACT',
    findings,
    constraints,
    unresolvedQuestions:
      explicitUserNeeds.length === 0
        ? [
            'Does this product carry legal conformance requirements beyond WCAG 2.2 AA (e.g., AAA contrast, Section 508, EAA, screen-reader target matrix)?',
          ]
        : [],
    implications,
    downstreamDesignGuidance: [
      'Enforce WCAG 2.2 AA normative floors unconditionally across all visual directions.',
      'Document 44×44px mobile touch targets and reduced-motion clamping as recommended enhancements rather than AA mandates.',
    ],
    limitations: [
      'Static analysis and requirements extraction cannot certify runtime WCAG conformance; axe/browser and keyboard audits are required during implementation.',
    ],
  };
}

export function buildExistingVisualIdentityDimension(
  ctx: DimensionBuilderContext,
): ExistingVisualIdentityDimension {
  const { spec, projectAnalysis } = ctx;
  const preserveRequired =
    spec.visualConstraints.preserveExistingIdentity ||
    (Boolean(projectAnalysis || spec.productContext.mode === 'BROWNFIELD') &&
      spec.productContext.engagementMode !== 'REDESIGN');

  const findings: DesignContextFinding[] = [];
  const constraints: DesignContextConstraint[] = [];
  const unresolvedQuestions: string[] = [];
  const implications: DesignContextImplication[] = [];
  const limitations: string[] = [];

  if (!projectAnalysis && spec.productContext.mode === 'GREENFIELD') {
    findings.push(
      makeFinding('EVI', 1, {
        statement:
          'Greenfield project with no Phase 06 brownfield analysis supplied; no existing visual identity to preserve.',
        factStatus: 'VERIFIED_FACT',
        epistemicTier: 'CONTEXTUAL_CONVENTION',
        confidence: 'HIGH',
        sourceEvidence: 'spec.productContext.mode === GREENFIELD',
      }),
    );
    implications.push(
      makeImplication('EVI', 1, {
        implication:
          'Visual identity may be established freshly from Phase 07 requirements and later Phase 08 direction selection.',
        reason:
          'No existing codebase tokens, fonts, or component conventions constrain greenfield creation.',
        affectedDimensions: ['existingVisualIdentity', 'brandIdentity'],
        factStatus: 'VERIFIED_FACT',
        directionGuidanceHint:
          'Do not restrict visual direction selection with brownfield preservation flags.',
      }),
    );
    return {
      dimension: 'existingVisualIdentity',
      status: 'NOT_APPLICABLE_GREENFIELD',
      preservationRequired: false,
      declaredFonts: [],
      detectedDesignSystems: [],
      iconLibraries: [],
      componentCount: 0,
      routeCount: 0,
      layoutConventions: [],
      preservationRequirements: [],
      summary: 'Existing visual identity is not applicable (greenfield project).',
      confidence: 'HIGH',
      origin: 'EXPLICIT_USER_REQUIREMENT',
      findings,
      constraints,
      unresolvedQuestions,
      implications,
      downstreamDesignGuidance: [
        'Establish original visual identity guided by brand, audience, industry, and content context.',
      ],
      limitations,
    };
  }

  if (!projectAnalysis && spec.productContext.brownfieldProject) {
    const bf = spec.productContext.brownfieldProject;
    const preservationReqs = preserveRequired
      ? [
          `Preserve existing ${bf.framework} (${bf.router}) and ${bf.stylingEngine} architecture until a full Phase 06 scan confirms token/font details.`,
        ]
      : [];
    findings.push(
      makeFinding('EVI', 1, {
        statement: `Brownfield summary present (${bf.framework}, ${bf.stylingEngine}, ${bf.existingRoutesCount} route(s), ${bf.existingComponentsCount} component(s)), but raw Phase 06 ProjectAnalysisResult was not provided.`,
        factStatus: 'CONTEXTUAL_INFERENCE',
        epistemicTier: 'CONTEXTUAL_CONVENTION',
        confidence: 'LOW',
        sourceEvidence: 'spec.productContext.brownfieldProject',
        limitations:
          'Fonts, design tokens, hardcoded values, and icon libraries cannot be confirmed without Phase 06 ProjectAnalysisResult.',
      }),
    );
    unresolvedQuestions.push(
      'Run or pass the full Phase 06 ProjectAnalysisResult to inspect declared fonts, tokens, icon libraries, and hardcoded design values before altering visuals.',
    );
    implications.push(
      makeImplication('EVI', 1, {
        implication:
          'Treat existing visual tokens and typography as uninspected brownfield constraints until Phase 06 evidence is attached.',
        reason:
          'Proposing new tokens or restyling components without reading existing stylesheets risks silent visual regression.',
        affectedDimensions: ['existingVisualIdentity', 'productMaturity'],
        factStatus: 'UNKNOWN',
        directionGuidanceHint:
          'Keep downstream direction selection marked CONDITIONAL_BROWNFIELD until existing tokens are scanned.',
      }),
    );
    return {
      dimension: 'existingVisualIdentity',
      status: 'PARTIAL_EVIDENCE',
      preservationRequired: preserveRequired,
      frameworkSummary: `${bf.framework} (${bf.router})`,
      stylingEngine: bf.stylingEngine,
      declaredFonts: [],
      detectedDesignSystems: [],
      iconLibraries: [],
      componentCount: bf.existingComponentsCount,
      routeCount: bf.existingRoutesCount,
      layoutConventions: [
        `Existing router: ${bf.router}`,
        `Existing styling engine: ${bf.stylingEngine}`,
      ],
      coverageStatus: bf.analysisStatus,
      coverageWarning:
        'Only summary brownfield metadata available; raw Phase 06 fonts/tokens/hardcoded values were not supplied.',
      preservationRequirements: preservationReqs,
      summary: `Existing visual identity (PARTIAL_EVIDENCE): ${bf.framework}, ${bf.stylingEngine} — full Phase 06 scan needed for tokens/fonts.`,
      confidence: 'LOW',
      origin: 'EXISTING_PROJECT_FACT',
      findings,
      constraints: preserveRequired
        ? [
            makeConstraint('EVI', 1, {
              statement:
                'Preserve existing brownfield identity until explicit approval and full Phase 06 token scan.',
              binding: true,
              source: 'spec.productContext.brownfieldProject',
              factStatus: 'VERIFIED_FACT',
            }),
          ]
        : [],
      unresolvedQuestions,
      implications,
      downstreamDesignGuidance: [
        'Supply full Phase 06 ProjectAnalysisResult before finalizing brownfield visual changes.',
      ],
      limitations: [
        'Raw Phase 06 font/token/CSS details were not supplied to analyzeDesignContext().',
      ],
    };
  }

  if (!projectAnalysis) {
    // Brownfield mode declared with neither projectAnalysis nor brownfieldProject summary
    return {
      dimension: 'existingVisualIdentity',
      status: 'UNKNOWN',
      preservationRequired: preserveRequired,
      declaredFonts: [],
      detectedDesignSystems: [],
      iconLibraries: [],
      componentCount: 0,
      routeCount: 0,
      layoutConventions: [],
      preservationRequirements: preserveRequired
        ? ['Inspect existing repository with Phase 06 analyzer before proposing visual changes.']
        : [],
      summary:
        'Existing visual identity is UNKNOWN (brownfield mode declared without Phase 06 evidence).',
      confidence: 'UNKNOWN',
      origin: 'UNRESOLVED',
      findings: [
        makeFinding('EVI', 1, {
          statement:
            'Brownfield mode declared without any Phase 06 ProjectAnalysisResult or summary metadata.',
          factStatus: 'UNKNOWN',
          epistemicTier: 'CONTEXTUAL_CONVENTION',
          confidence: 'UNKNOWN',
          sourceEvidence: 'spec.productContext.mode === BROWNFIELD (missing analysis)',
        }),
      ],
      constraints: [],
      unresolvedQuestions: [
        'Run Phase 06 ProjectAnalyzer on the target codebase so actual styling, fonts, tokens, and components are known.',
      ],
      implications: [
        makeImplication('EVI', 1, {
          implication:
            'Block destructive brownfield visual modifications until existing styling and tokens are scanned.',
          reason:
            'Modifying an uninspected repository risks clobbering existing brand identity, CSS variables, or shared components.',
          affectedDimensions: ['existingVisualIdentity', 'productMaturity'],
          factStatus: 'UNKNOWN',
          directionGuidanceHint: 'Do not assume greenfield freedom when mode is BROWNFIELD.',
        }),
      ],
      downstreamDesignGuidance: [
        'Execute Phase 06 read-only scan before narrowing visual direction.',
      ],
      limitations: ['No Phase 06 analysis evidence was provided.'],
    };
  }

  // Full Phase 06 ProjectAnalysisResult evidence
  const a = projectAnalysis.analysis;
  const styling = a.architecture.styling;
  const declaredFonts = (styling.fonts ?? []).map((f) => ({
    family: f.family,
    source: f.source,
    usageStatus: f.usageStatus,
    confidence: f.confidence,
  }));
  const dtcgCompatibleFiles =
    styling.tokenDetails?.files.filter((f) => f.status === 'dtcg-compatible').length ?? 0;
  const tokensSummary = {
    cssVariablesCount: styling.cssVariablesCount,
    tailwindThemeTokens: styling.tokenDetails?.tailwindThemeTokens ?? 0,
    totalTokensDetected: styling.tokenDetails?.totalTokensDetected ?? styling.cssVariablesCount,
    tokenFileCount: styling.tokenFiles.length,
    hasDesignTokens: styling.hasDesignTokens,
    dtcgCompatibleFiles,
    byCategory: styling.tokenDetails?.byCategory,
  };
  const hardcodedValues = {
    colorLiteralsCount: a.signals.designTokens.colorLiteralsCount,
    spacingLiteralsCount: a.signals.designTokens.spacingLiteralsCount,
    typographyLiteralsCount: a.signals.designTokens.typographyLiteralsCount,
  };

  const layoutConventions = dedupeStrings([
    `Framework: ${a.projectIdentity.framework.name} (${a.projectIdentity.framework.router})`,
    `Primary styling engine: ${styling.primaryEngine}${styling.tailwindVersion && styling.tailwindVersion !== 'none' ? ` (${styling.tailwindVersion})` : ''}`,
    `Responsive signals: viewportMeta=${a.signals.responsive.hasViewportMeta}, mediaQueries=${a.signals.responsive.mediaQueriesCount}, containerQueries=${a.signals.responsive.containerQueriesCount ?? 0}`,
    ...(a.architecture.routes.some((r) => r.type === 'layout')
      ? ['Nested layout route structure detected.']
      : []),
  ]);

  const isFailed = a.status === 'FAILED' || a.coverage.totalFilesScanned === 0;
  const isPartial = a.status === 'PARTIAL' || isFailed;
  const hasRichIdentity =
    styling.hasDesignTokens || declaredFonts.length > 0 || styling.detectedDesignSystems.length > 0;

  const status: ExistingVisualIdentityDimension['status'] = isFailed
    ? 'UNKNOWN'
    : isPartial
      ? 'PARTIAL_EVIDENCE'
      : hasRichIdentity
        ? 'VERIFIED_PRESENT'
        : 'MINIMAL_DETECTED';

  const coverageWarning = isPartial
    ? `Phase 06 scan status is '${a.status}' (limitsHit: [${a.coverage.limitsHit.join(', ') || 'none'}], skipped: ${a.coverage.skippedFiles.length}). Existing tokens, fonts, or components may be incomplete.`
    : undefined;

  const preservationRequirements: string[] = [];
  if (preserveRequired) {
    preservationRequirements.push(
      `Retain existing ${styling.primaryEngine} styling pipeline and ${a.projectIdentity.framework.name} (${a.projectIdentity.framework.router}) routing conventions.`,
    );
    if (declaredFonts.length > 0) {
      preservationRequirements.push(
        `Preserve declared font family/families unless explicitly approved to change: ${dedupeStrings(declaredFonts.map((f) => f.family)).join(', ')}.`,
      );
    }
    if (tokensSummary.hasDesignTokens || tokensSummary.cssVariablesCount > 0) {
      preservationRequirements.push(
        `Reuse detected design tokens (${tokensSummary.totalTokensDetected} total; ${tokensSummary.cssVariablesCount} CSS variables; ${tokensSummary.tokenFileCount} token file(s)) rather than introducing competing values.`,
      );
    }
    if (styling.detectedDesignSystems.length > 0) {
      preservationRequirements.push(
        `Align new components with detected design system(s): ${styling.detectedDesignSystems.join(', ')}.`,
      );
    }
    if (styling.iconLibraries.length > 0) {
      preservationRequirements.push(
        `Continue using existing icon library/libraries (${styling.iconLibraries.join(', ')}) to avoid mixed stroke grammars.`,
      );
    }
  }

  findings.push(
    makeFinding('EVI', 1, {
      statement: `Phase 06 detected ${a.projectIdentity.framework.name} (${a.projectIdentity.framework.router}), styling=${styling.primaryEngine}${styling.tailwindVersion && styling.tailwindVersion !== 'none' ? `/${styling.tailwindVersion}` : ''}, ${declaredFonts.length} declared font entry/entries, ${tokensSummary.totalTokensDetected} token(s), ${styling.detectedDesignSystems.length} design system(s), ${a.architecture.components.length} component(s), and ${a.architecture.routes.length} route(s).`,
      factStatus: isPartial ? 'CONTEXTUAL_INFERENCE' : 'VERIFIED_FACT',
      epistemicTier: 'CONTEXTUAL_CONVENTION',
      confidence: isPartial ? 'MEDIUM' : 'HIGH',
      sourceEvidence: 'Phase 06 ProjectAnalysisResult (Contract 29)',
      evidenceIds: [PHASE05_EVIDENCE.DTCG_THREE_TIER, PHASE05_EVIDENCE.CONTAINER_QUERIES],
      limitations: coverageWarning,
    }),
  );
  if (declaredFonts.length > 0) {
    findings.push(
      makeFinding('EVI', 2, {
        statement: `Declared/referenced fonts: ${dedupeStrings(declaredFonts.map((f) => `${f.family} (${f.usageStatus})`)).join(', ')}.`,
        factStatus: 'VERIFIED_FACT',
        epistemicTier: 'CONTEXTUAL_CONVENTION',
        confidence: 'MEDIUM',
        sourceEvidence: 'Phase 06 styling.fonts',
        limitations:
          'Static declarations confirm intent/imports, not rendered runtime font fallback loading.',
      }),
    );
  }
  if (hardcodedValues.colorLiteralsCount > 0 || hardcodedValues.spacingLiteralsCount > 0) {
    findings.push(
      makeFinding('EVI', 3, {
        statement: `Hardcoded static literals detected: ${hardcodedValues.colorLiteralsCount} color literal(s), ${hardcodedValues.spacingLiteralsCount} spacing literal(s).`,
        factStatus: 'VERIFIED_FACT',
        epistemicTier: 'CONTEXTUAL_CONVENTION',
        confidence: 'HIGH',
        sourceEvidence: 'Phase 06 signals.designTokens',
      }),
    );
  }

  if (preserveRequired) {
    constraints.push(
      makeConstraint('EVI', 1, {
        statement:
          'Preserve existing brownfield visual identity, tokens, fonts, and component conventions; do not overwrite without explicit approval.',
        binding: true,
        source: 'Phase 06 ProjectAnalysisResult + non-REDESIGN engagement mode',
        factStatus: 'VERIFIED_FACT',
      }),
    );
  }

  if (isPartial) {
    limitations.push(coverageWarning!);
    unresolvedQuestions.push(
      'Phase 06 scan coverage was incomplete; re-run or widen scan limits before assuming missing tokens/fonts do not exist.',
    );
  }

  implications.push(
    makeImplication('EVI', 1, {
      implication: preserveRequired
        ? 'Frame downstream visual direction work as an evolution of existing brownfield tokens/components rather than a blank-slate aesthetic rewrite.'
        : 'User requested REDESIGN; inventory existing tokens, fonts, and components solely as migration baselines and compatibility references.',
      reason: preserveRequired
        ? 'Preserving existing design systems, font families, and icon libraries prevents jarring visual fragmentation across untouched routes.'
        : 'Even during an explicit redesign, understanding existing Tailwind/CSS/component surfaces prevents accidental regressions and wasted migrations.',
      affectedDimensions: ['existingVisualIdentity', 'productMaturity', 'brandIdentity'],
      factStatus: mapProvenanceToFactStatus(isPartial ? 'INFERRED' : 'CONFIRMED'),
      directionGuidanceHint: preserveRequired
        ? 'Mark matching directions CONDITIONAL_BROWNFIELD and require explicit approval before changing primary fonts, theme mode, or core tokens.'
        : 'Compare candidate redesign directions against actual component migration cost.',
    }),
  );

  return {
    dimension: 'existingVisualIdentity',
    status,
    preservationRequired: preserveRequired,
    frameworkSummary: `${a.projectIdentity.framework.name} (${a.projectIdentity.framework.router})`,
    stylingEngine: styling.primaryEngine,
    tailwindVersion: styling.tailwindVersion,
    declaredFonts,
    tokensSummary,
    hardcodedValues,
    detectedDesignSystems: [...styling.detectedDesignSystems],
    iconLibraries: [...styling.iconLibraries],
    componentCount: a.architecture.components.length,
    routeCount: a.architecture.routes.length,
    layoutConventions,
    coverageStatus: a.status,
    coverageWarning,
    preservationRequirements,
    summary: `Existing visual identity (${status}, preserve=${preserveRequired}): ${styling.primaryEngine}, ${declaredFonts.length} font ref(s), ${tokensSummary.totalTokensDetected} token(s), ${a.architecture.components.length} component(s).`,
    confidence: isPartial ? 'MEDIUM' : 'HIGH',
    origin: 'EXISTING_PROJECT_FACT',
    findings,
    constraints,
    unresolvedQuestions,
    implications,
    downstreamDesignGuidance:
      preservationRequirements.length > 0
        ? preservationRequirements
        : [
            'Redesign mode active — use detected Phase 06 surfaces as migration inventory rather than visual lock-in.',
          ],
    limitations,
  };
}
