import {
  ProductSpecificationSchema,
  SpecificationValidationReportSchema,
  type ProductSpecification,
  type ProductSpecificationSnapshot,
  type RequirementDecomposition,
  type SpecificationValidationReport,
  type ValidationIssue,
} from '@uiforge/contracts';
import { isDecisionUnresolved, isHighRiskAssumptionTopic } from './clarifier.js';
import { computeProvenanceCounts, verifySnapshotIntegrity } from './spec-builder.js';

export interface ValidateSpecificationOptions {
  snapshot?: ProductSpecificationSnapshot;
  previousSnapshot?: ProductSpecificationSnapshot;
  decomposition?: RequirementDecomposition;
}

/**
 * UIForge Phase 07.5 Specification Validator.
 * Executes all six mandatory validation capabilities deterministically:
 * 1. Strict Zod schema validation
 * 2. Required-field & semantic validation (including zero orphaned references)
 * 3. Contradiction & constraint conflict detection
 * 4. Missing requirement & coverage detection
 * 5. Confidence, provenance & low-risk assumption safety tracking
 * 6. Immutable snapshot integrity & revision continuity verification
 */
export function validateProductSpecification(
  rawSpec: unknown,
  options: ValidateSpecificationOptions = {},
): SpecificationValidationReport {
  const issues: ValidationIssue[] = [];
  const pushIssue = (issue: Omit<ValidationIssue, 'id'>): void => {
    issues.push({
      id: `VAL-${String(issues.length + 1).padStart(2, '0')}`,
      ...issue,
    });
  };

  // ------------------------------------------------------------------
  // 1. STRICT ZOD SCHEMA VALIDATION
  // ------------------------------------------------------------------
  const parsed = ProductSpecificationSchema.safeParse(rawSpec);
  if (!parsed.success) {
    for (const err of parsed.error.issues) {
      pushIssue({
        check: 'SCHEMA',
        severity: 'ERROR',
        path: err.path.join('.') || 'root',
        message: err.message,
        relatedIds: [],
        remediation: 'Conform payload strictly to ProductSpecificationSchema (Contract 31 v1).',
      });
    }
    return SpecificationValidationReportSchema.parse({
      $schema: 'https://schemas.uiforge.dev/v1/specification-validation.json',
      valid: false,
      status: 'INVALID',
      checkedAt: new Date().toISOString(),
      schemaVersion: '1.0.0',
      summary: {
        errorCount: issues.length,
        warningCount: 0,
        infoCount: 0,
        confirmedItems: 0,
        inferredItems: 0,
        proposedItems: 0,
        unresolvedItems: 0,
      },
      checks: {
        schemaValid: false,
        semanticsValid: false,
        contradictionsDetected: false,
        coverageGapsDetected: false,
        provenanceVerified: false,
        assumptionsSafe: false,
        traceabilityComplete: false,
        readinessConsistent: false,
      },
      issues,
      limitations: ['Semantic checks skipped because strict Zod schema validation failed.'],
    });
  }

  const spec: ProductSpecification = parsed.data;

  // ------------------------------------------------------------------
  // 2. REQUIRED-FIELD & SEMANTIC VALIDATION (+ Zero Orphaned Refs)
  // ------------------------------------------------------------------
  let semanticsValid = true;
  let traceabilityComplete = true;

  const allPages = [
    ...spec.requiredPages.confirmed,
    ...spec.requiredPages.proposed,
    ...spec.requiredPages.outOfScope,
    ...spec.requiredPages.unresolved,
  ];
  const validPageIds = new Set(allPages.map((p) => p.id));
  const outOfScopePageIds = new Set(spec.requiredPages.outOfScope.map((p) => p.id));
  const validReqIds = new Set(spec.functionalRequirements.items.map((r) => r.id));
  const validTestIds = new Set(spec.acceptanceCriteria.items.flatMap((ac) => ac.linkedTestIds));
  const validDecisionIds = new Set([
    ...spec.provenanceSummary.confirmedDecisions.map((d) => d.id),
    ...spec.provenanceSummary.supersededDecisions.map((d) => d.id),
    ...spec.openQuestions.deferredDecisions.map((d) => d.id),
    ...spec.openQuestions.rejectedDecisions.map((d) => d.id),
  ]);

  // Check provenance/approval semantic coherence across ALL specification sections
  const checkSemanticTag = (
    path: string,
    id: string,
    origin: string,
    approval: string,
    provenanceTag: string,
  ): void => {
    if (origin === 'UNRESOLVED' && (approval === 'CONFIRMED' || approval === 'USER_STATED')) {
      semanticsValid = false;
      pushIssue({
        check: 'REQUIRED_SEMANTIC',
        severity: 'ERROR',
        path,
        message: `Item '${id}' claims approvalStatus '${approval}' while origin is 'UNRESOLVED'.`,
        relatedIds: [id],
        remediation: 'Resolve origin evidence before marking item confirmed/user-stated.',
      });
    }
    if (
      origin === 'RECOMMENDATION' &&
      (provenanceTag === 'CONFIRMED' || approval === 'CONFIRMED' || approval === 'USER_STATED')
    ) {
      semanticsValid = false;
      pushIssue({
        check: 'REQUIRED_SEMANTIC',
        severity: 'ERROR',
        path,
        message: `Item '${id}' cannot be marked '${provenanceTag}'/'${approval}' when origin is 'RECOMMENDATION'.`,
        relatedIds: [id],
        remediation: 'Keep recommendations tagged PROPOSED until explicitly approved by the user.',
      });
    }
  };

  // Validate classification integrity across ALL 4 requiredPages buckets
  for (const p of spec.requiredPages.confirmed) {
    if (p.classification !== 'REQUIRED') {
      semanticsValid = false;
      pushIssue({
        check: 'REQUIRED_SEMANTIC',
        severity: 'ERROR',
        path: `requiredPages.confirmed.${p.id}`,
        message: `Page '${p.id}' in requiredPages.confirmed has non-REQUIRED classification '${p.classification}'.`,
        relatedIds: [p.id],
        remediation: 'Only REQUIRED pages may appear in requiredPages.confirmed.',
      });
    }
  }
  for (const p of spec.requiredPages.proposed) {
    if (p.classification !== 'RECOMMENDED') {
      semanticsValid = false;
      pushIssue({
        check: 'REQUIRED_SEMANTIC',
        severity: 'ERROR',
        path: `requiredPages.proposed.${p.id}`,
        message: `Page '${p.id}' in requiredPages.proposed has non-RECOMMENDED classification '${p.classification}'.`,
        relatedIds: [p.id],
        remediation: 'Only RECOMMENDED pages may appear in requiredPages.proposed.',
      });
    }
  }
  for (const p of spec.requiredPages.outOfScope) {
    if (p.classification !== 'OUT_OF_SCOPE') {
      semanticsValid = false;
      pushIssue({
        check: 'REQUIRED_SEMANTIC',
        severity: 'ERROR',
        path: `requiredPages.outOfScope.${p.id}`,
        message: `Page '${p.id}' in requiredPages.outOfScope has non-OUT_OF_SCOPE classification '${p.classification}'.`,
        relatedIds: [p.id],
        remediation: 'Only OUT_OF_SCOPE pages may appear in requiredPages.outOfScope.',
      });
    }
  }
  for (const p of spec.requiredPages.unresolved) {
    if (p.classification !== 'UNRESOLVED' && p.classification !== 'OPTIONAL') {
      semanticsValid = false;
      pushIssue({
        check: 'REQUIRED_SEMANTIC',
        severity: 'ERROR',
        path: `requiredPages.unresolved.${p.id}`,
        message: `Page '${p.id}' in requiredPages.unresolved has invalid classification '${p.classification}'.`,
        relatedIds: [p.id],
        remediation: 'Only UNRESOLVED or OPTIONAL pages may appear in requiredPages.unresolved.',
      });
    }
  }

  for (const p of allPages) {
    checkSemanticTag(`requiredPages.${p.id}`, p.id, p.origin, p.approvalStatus, p.provenanceTag);
  }
  for (const r of spec.functionalRequirements.items) {
    checkSemanticTag(
      `functionalRequirements.${r.id}`,
      r.id,
      r.origin,
      r.approvalStatus,
      r.provenanceTag,
    );
  }
  for (const nfr of spec.nonFunctionalRequirements.items) {
    checkSemanticTag(
      `nonFunctionalRequirements.${nfr.id}`,
      nfr.id,
      nfr.origin,
      nfr.approvalStatus,
      nfr.provenanceTag,
    );
  }
  for (const per of spec.userPersonas.items) {
    checkSemanticTag(
      `userPersonas.${per.id}`,
      per.id,
      per.origin,
      per.approvalStatus,
      per.provenanceTag,
    );
  }
  for (const g of spec.businessGoals.goals) {
    checkSemanticTag(`businessGoals.${g.id}`, g.id, g.origin, g.approvalStatus, g.provenanceTag);
  }
  for (const j of spec.userJourneys.items) {
    checkSemanticTag(`userJourneys.${j.id}`, j.id, j.origin, j.approvalStatus, j.provenanceTag);
  }
  for (const ac of spec.acceptanceCriteria.items) {
    checkSemanticTag(
      `acceptanceCriteria.${ac.id}`,
      ac.id,
      ac.origin,
      ac.approvalStatus,
      ac.provenanceTag,
    );
  }

  // Zero orphaned references in UserJourneys
  for (const j of spec.userJourneys.items) {
    if (!validPageIds.has(j.entryPageId)) {
      traceabilityComplete = false;
      semanticsValid = false;
      pushIssue({
        check: 'TRACEABILITY',
        severity: 'ERROR',
        path: `userJourneys.${j.id}.entryPageId`,
        message: `UserJourney '${j.id}' references missing entryPageId '${j.entryPageId}'.`,
        relatedIds: [j.id, j.entryPageId],
        remediation: 'Ensure every journey entryPageId exists in requiredPages.',
      });
    }
    for (const step of j.steps) {
      if (step.pageId && !validPageIds.has(step.pageId)) {
        traceabilityComplete = false;
        pushIssue({
          check: 'TRACEABILITY',
          severity: 'ERROR',
          path: `userJourneys.${j.id}.steps[${step.order}].pageId`,
          message: `Journey step references unknown pageId '${step.pageId}'.`,
          relatedIds: [j.id, step.pageId],
          remediation: 'Link steps strictly to existing requiredPages entries.',
        });
      }
      if (step.requirementId && !validReqIds.has(step.requirementId)) {
        traceabilityComplete = false;
        pushIssue({
          check: 'TRACEABILITY',
          severity: 'ERROR',
          path: `userJourneys.${j.id}.steps[${step.order}].requirementId`,
          message: `Journey step references unknown requirementId '${step.requirementId}'.`,
          relatedIds: [j.id, step.requirementId],
          remediation: 'Link steps strictly to existing functionalRequirements IDs.',
        });
      }
    }
  }

  // Direct cross-reference integrity for AcceptanceCriteria.linkedTestIds and FunctionalRequirements decomposition IDs
  const decomp = options.decomposition;
  const knownDecompTestIds = decomp ? new Set(decomp.tests.map((t) => t.id)) : undefined;
  const knownDecompComponentIds = decomp ? new Set(decomp.components.map((c) => c.id)) : undefined;
  const knownDecompInteractionIds = decomp
    ? new Set(decomp.interactions.map((i) => i.id))
    : undefined;

  const chainTestIds = new Set(
    spec.provenanceSummary.traceabilityChains.flatMap((tc) => tc.testIds),
  );
  const chainComponentIds = new Set(
    spec.provenanceSummary.traceabilityChains.flatMap((tc) => tc.componentIds),
  );
  const chainInteractionIds = new Set(
    spec.provenanceSummary.traceabilityChains.flatMap((tc) => tc.interactionIds),
  );
  const reqTestIds = new Set(spec.functionalRequirements.items.flatMap((r) => r.testIds));
  const knownAcLinkedTestIds = new Set<string>([...reqTestIds, ...chainTestIds]);

  // Zero orphaned references in AcceptanceCriteria
  for (const ac of spec.acceptanceCriteria.items) {
    for (const reqId of ac.linkedRequirementIds) {
      if (!validReqIds.has(reqId)) {
        traceabilityComplete = false;
        pushIssue({
          check: 'TRACEABILITY',
          severity: 'ERROR',
          path: `acceptanceCriteria.${ac.id}.linkedRequirementIds`,
          message: `AcceptanceCriterion '${ac.id}' links unknown requirementId '${reqId}'.`,
          relatedIds: [ac.id, reqId],
          remediation: 'Remove or remap orphaned requirement references.',
        });
      }
    }
    for (const testId of ac.linkedTestIds) {
      const valid = knownDecompTestIds
        ? knownDecompTestIds.has(testId)
        : ac.category === 'BROWNFIELD_REGRESSION' ||
          knownAcLinkedTestIds.size === 0 ||
          knownAcLinkedTestIds.has(testId);
      if (!valid) {
        traceabilityComplete = false;
        pushIssue({
          check: 'TRACEABILITY',
          severity: 'ERROR',
          path: `acceptanceCriteria.${ac.id}.linkedTestIds`,
          message: `AcceptanceCriterion '${ac.id}' references orphaned testId '${testId}'.`,
          relatedIds: [ac.id, testId],
          remediation: 'Link acceptance criteria only to valid decomposed test IDs.',
        });
      }
    }
  }

  // Zero orphaned references in functionalRequirements.{testIds, decomposedComponentIds, decomposedInteractionIds}
  for (const req of spec.functionalRequirements.items) {
    for (const testId of req.testIds) {
      const valid =
        (knownDecompTestIds ? knownDecompTestIds.has(testId) : true) && validTestIds.has(testId);
      if (!valid) {
        traceabilityComplete = false;
        pushIssue({
          check: 'TRACEABILITY',
          severity: 'ERROR',
          path: `functionalRequirements.${req.id}.testIds`,
          message: `Functional requirement '${req.id}' references orphaned testId '${testId}'.`,
          relatedIds: [req.id, testId],
          remediation:
            'Ensure every functional requirement testId exists in acceptanceCriteria/decomposition.',
        });
      }
    }
    for (const compId of req.decomposedComponentIds) {
      const valid = knownDecompComponentIds
        ? knownDecompComponentIds.has(compId)
        : spec.provenanceSummary.traceabilityChains.length === 0 || chainComponentIds.has(compId);
      if (!valid) {
        traceabilityComplete = false;
        pushIssue({
          check: 'TRACEABILITY',
          severity: 'ERROR',
          path: `functionalRequirements.${req.id}.decomposedComponentIds`,
          message: `Functional requirement '${req.id}' references orphaned componentId '${compId}'.`,
          relatedIds: [req.id, compId],
          remediation: 'Link functional requirements only to existing decomposed component IDs.',
        });
      }
    }
    for (const intId of req.decomposedInteractionIds) {
      const valid = knownDecompInteractionIds
        ? knownDecompInteractionIds.has(intId)
        : spec.provenanceSummary.traceabilityChains.length === 0 || chainInteractionIds.has(intId);
      if (!valid) {
        traceabilityComplete = false;
        pushIssue({
          check: 'TRACEABILITY',
          severity: 'ERROR',
          path: `functionalRequirements.${req.id}.decomposedInteractionIds`,
          message: `Functional requirement '${req.id}' references orphaned interactionId '${intId}'.`,
          relatedIds: [req.id, intId],
          remediation: 'Link functional requirements only to existing decomposed interaction IDs.',
        });
      }
    }
  }

  // Zero orphaned references in provenanceSummary.traceabilityChains
  for (const tc of spec.provenanceSummary.traceabilityChains) {
    if (!validReqIds.has(tc.userRequirementId) && !validPageIds.has(tc.userRequirementId)) {
      traceabilityComplete = false;
      pushIssue({
        check: 'TRACEABILITY',
        severity: 'ERROR',
        path: `provenanceSummary.traceabilityChains.${tc.chainId}`,
        message: `Traceability chain '${tc.chainId}' root '${tc.userRequirementId}' is orphaned.`,
        relatedIds: [tc.chainId, tc.userRequirementId],
        remediation: 'Regenerate traceability chains from current requirements and pages.',
      });
    }
    for (const decId of tc.clarifiedDecisionIds) {
      if (!validDecisionIds.has(decId)) {
        traceabilityComplete = false;
        pushIssue({
          check: 'TRACEABILITY',
          severity: 'ERROR',
          path: `provenanceSummary.traceabilityChains.${tc.chainId}.clarifiedDecisionIds`,
          message: `Traceability chain '${tc.chainId}' references missing decision '${decId}'.`,
          relatedIds: [tc.chainId, decId],
          remediation: 'Regenerate traceability chains from active decision history.',
        });
      }
    }
    for (const testId of tc.testIds) {
      if (!validTestIds.has(testId)) {
        traceabilityComplete = false;
        pushIssue({
          check: 'TRACEABILITY',
          severity: 'ERROR',
          path: `provenanceSummary.traceabilityChains.${tc.chainId}.testIds`,
          message: `Traceability chain '${tc.chainId}' references unknown test '${testId}'.`,
          relatedIds: [tc.chainId, testId],
          remediation: 'Ensure every referenced test ID appears in acceptanceCriteria.',
        });
      }
    }
  }

  // ------------------------------------------------------------------
  // 3. CONTRADICTION & CONSTRAINT CONFLICT DETECTION
  // ------------------------------------------------------------------
  let contradictionsDetected = false;
  let readinessConsistent = true;

  for (const cnf of spec.openQuestions.conflicts) {
    contradictionsDetected = true;
    pushIssue({
      check: 'CONTRADICTION',
      severity: cnf.impact === 'CRITICAL' ? 'ERROR' : 'WARNING',
      path: `openQuestions.conflicts.${cnf.id}`,
      message: `Unresolved ${cnf.impact} conflict: ${cnf.summary}`,
      relatedIds: [cnf.id],
      remediation: cnf.resolutionGuidance,
    });
  }

  // Page listed in BOTH confirmed/proposed and outOfScope
  const activePageNames = new Set(
    [...spec.requiredPages.confirmed, ...spec.requiredPages.proposed].map((p) =>
      p.name.toLowerCase(),
    ),
  );
  for (const outPage of spec.requiredPages.outOfScope) {
    if (activePageNames.has(outPage.name.toLowerCase())) {
      contradictionsDetected = true;
      pushIssue({
        check: 'CONTRADICTION',
        severity: 'ERROR',
        path: `requiredPages.outOfScope.${outPage.id}`,
        message: `Page '${outPage.name}' is marked both active (confirmed/proposed) and OUT_OF_SCOPE.`,
        relatedIds: [outPage.id],
        remediation: 'Confirm whether this page is in scope or excluded.',
      });
    }
  }

  // Enforce excluded features: PROHIBITED requirements must never be decomposed into active UI or contradicted by active REQ
  const prohibitedReqIds = new Set(
    spec.functionalRequirements.items.filter((r) => r.priority === 'PROHIBITED').map((r) => r.id),
  );
  for (const req of spec.functionalRequirements.items) {
    if (req.priority === 'PROHIBITED') {
      if (req.decomposedComponentIds.length > 0 || req.decomposedInteractionIds.length > 0) {
        contradictionsDetected = true;
        pushIssue({
          check: 'CONTRADICTION',
          severity: 'ERROR',
          path: `functionalRequirements.${req.id}`,
          message: `Excluded PROHIBITED requirement '${req.id}' must not link active decomposed components or interactions.`,
          relatedIds: [req.id, ...req.decomposedComponentIds, ...req.decomposedInteractionIds],
          remediation: 'Remove active UI/interaction specs for explicitly excluded requirements.',
        });
      }
      if (req.id.endsWith('-OFF')) {
        const activeCounterpart = req.id.slice(0, -4);
        if (
          spec.functionalRequirements.items.some(
            (other) =>
              other.id === activeCounterpart &&
              (other.priority === 'MANDATORY' || other.priority === 'PREFERRED'),
          )
        ) {
          contradictionsDetected = true;
          pushIssue({
            check: 'CONTRADICTION',
            severity: 'ERROR',
            path: `functionalRequirements.${req.id}`,
            message: `Requirement '${activeCounterpart}' is simultaneously active and excluded ('${req.id}').`,
            relatedIds: [activeCounterpart, req.id],
            remediation: 'Resolve exclusion conflict before approving specification.',
          });
        }
      }
    }
  }

  // Journey referencing an outOfScope page or PROHIBITED requirement step
  for (const j of spec.userJourneys.items) {
    if (outOfScopePageIds.has(j.entryPageId)) {
      contradictionsDetected = true;
      pushIssue({
        check: 'CONTRADICTION',
        severity: 'ERROR',
        path: `userJourneys.${j.id}`,
        message: `UserJourney '${j.id}' starts on OUT_OF_SCOPE page '${j.entryPageId}'.`,
        relatedIds: [j.id, j.entryPageId],
        remediation: 'Remove journey or re-approve entry page into active scope.',
      });
    }
    for (const step of j.steps) {
      if (step.pageId && outOfScopePageIds.has(step.pageId)) {
        contradictionsDetected = true;
        pushIssue({
          check: 'CONTRADICTION',
          severity: 'ERROR',
          path: `userJourneys.${j.id}.steps[${step.order}].pageId`,
          message: `UserJourney '${j.id}' step ${step.order} navigates to OUT_OF_SCOPE page '${step.pageId}'.`,
          relatedIds: [j.id, step.pageId],
          remediation: 'Remove navigation step targeting an excluded page.',
        });
      }
      if (step.requirementId && prohibitedReqIds.has(step.requirementId)) {
        contradictionsDetected = true;
        pushIssue({
          check: 'CONTRADICTION',
          severity: 'ERROR',
          path: `userJourneys.${j.id}.steps[${step.order}].requirementId`,
          message: `UserJourney '${j.id}' step ${step.order} executes PROHIBITED requirement '${step.requirementId}'.`,
          relatedIds: [j.id, step.requirementId],
          remediation: 'Remove workflow step executing an explicitly excluded requirement.',
        });
      }
    }
  }

  // Personas populated while targetAudience is UNRESOLVED (fabricated persona guard!)
  if (spec.targetAudience.status === 'UNRESOLVED' && spec.userPersonas.items.length > 0) {
    contradictionsDetected = true;
    pushIssue({
      check: 'CONTRADICTION',
      severity: 'ERROR',
      path: 'userPersonas.items',
      message:
        'UserPersonas contains persona entries even though targetAudience.status is UNRESOLVED.',
      relatedIds: spec.userPersonas.items.map((p) => p.id),
      remediation: 'Never fabricate personas when target audience is unresolved.',
    });
  }

  // Readiness consistency check (prevents premature READY or READY_WITH_ASSUMPTIONS!)
  const hasCriticalConflict = spec.openQuestions.conflicts.some((c) => c.impact === 'CRITICAL');
  const hasBlockingQuestion = spec.openQuestions.questions.some((q) => q.blocking);
  const confirmedDecisions = spec.provenanceSummary.confirmedDecisions;
  const unresolvedDeferred = spec.openQuestions.deferredDecisions.filter((d) =>
    isDecisionUnresolved(d, confirmedDecisions),
  );
  const unresolvedRejected = spec.openQuestions.rejectedDecisions.filter((d) =>
    isDecisionUnresolved(d, confirmedDecisions),
  );
  const securityOrBlockingGaps = spec.openQuestions.missingDetails.filter(
    (g) => g.category === 'security' || g.impact === 'BLOCKING',
  );

  if (
    (spec.readiness.status === 'READY' || spec.readiness.status === 'READY_WITH_ASSUMPTIONS') &&
    (hasCriticalConflict || hasBlockingQuestion)
  ) {
    readinessConsistent = false;
    pushIssue({
      check: 'READINESS',
      severity: 'ERROR',
      path: 'readiness.status',
      message: `Premature '${spec.readiness.status}' status: unresolved critical conflicts or blocking clarification questions remain.`,
      relatedIds: [
        ...spec.openQuestions.conflicts.filter((c) => c.impact === 'CRITICAL').map((c) => c.id),
        ...spec.openQuestions.questions.filter((q) => q.blocking).map((q) => q.id),
      ],
      remediation: 'Downgrade readiness to BLOCKED or CLARIFICATION_REQUIRED until resolved.',
    });
  } else if (
    spec.readiness.status === 'READY' &&
    (spec.openQuestions.assumptions.length > 0 ||
      unresolvedDeferred.length > 0 ||
      unresolvedRejected.length > 0 ||
      securityOrBlockingGaps.length > 0)
  ) {
    readinessConsistent = false;
    pushIssue({
      check: 'READINESS',
      severity: 'ERROR',
      path: 'readiness.status',
      message:
        "Premature 'READY' status: unresolved assumptions, deferred/rejected decisions, or security/blocking gaps remain.",
      relatedIds: [
        ...spec.openQuestions.assumptions.map((a) => a.id),
        ...unresolvedDeferred.map((d) => d.id),
        ...unresolvedRejected.map((d) => d.id),
        ...securityOrBlockingGaps.map((g) => g.id),
      ],
      remediation:
        'Downgrade readiness to READY_WITH_ASSUMPTIONS (or CLARIFICATION_REQUIRED) until all open items are resolved.',
    });
  }

  // ------------------------------------------------------------------
  // 4. MISSING REQUIREMENT & COVERAGE DETECTION
  // ------------------------------------------------------------------
  let coverageGapsDetected = false;
  const flagGap = (path: string, message: string, relatedIds: string[] = []): void => {
    coverageGapsDetected = true;
    pushIssue({
      check: 'COVERAGE',
      severity: 'WARNING',
      path,
      message,
      relatedIds,
      remediation: 'Clarify missing details with the user or keep marked explicitly unresolved.',
    });
  };

  if (spec.targetAudience.status === 'UNRESOLVED') {
    flagGap('targetAudience', 'Target audience is UNRESOLVED.');
  }
  if (spec.userPersonas.status === 'UNRESOLVED') {
    flagGap('userPersonas', 'User personas remain UNRESOLVED (no fabricated personas emitted).');
  }
  if (spec.businessGoals.status === 'UNRESOLVED') {
    flagGap('businessGoals', 'Business goals remain UNRESOLVED (no fabricated KPIs emitted).');
  }
  if (spec.requiredPages.confirmed.length === 0) {
    flagGap('requiredPages', 'Zero pages are confirmed in approved scope.');
  }
  if (spec.userJourneys.items.length === 0) {
    flagGap('userJourneys', 'No user journeys are derived yet.');
  }

  for (const req of spec.functionalRequirements.items) {
    if (req.acceptanceCriteria.length === 0) {
      flagGap(
        `functionalRequirements.${req.id}.acceptanceCriteria`,
        `Functional requirement '${req.id}' has no acceptance criteria.`,
        [req.id],
      );
    }
    if (req.testIds.length === 0) {
      flagGap(
        `functionalRequirements.${req.id}.testIds`,
        `Functional requirement '${req.id}' has no linked decomposed test specification.`,
        [req.id],
      );
    }
  }

  for (const page of spec.requiredPages.confirmed) {
    const coveredByJourney = spec.userJourneys.items.some(
      (j) => j.entryPageId === page.id || j.steps.some((s) => s.pageId === page.id),
    );
    if (!coveredByJourney) {
      flagGap(
        `requiredPages.confirmed.${page.id}`,
        `Confirmed page '${page.name}' (${page.route}) is not covered by any user journey.`,
        [page.id],
      );
    }
  }

  const unresolvedIntegrations = spec.technicalConstraints.dataIntegrations.filter(
    (d) => d.dataSourceStatus === 'UNRESOLVED_INTEGRATION',
  );
  if (unresolvedIntegrations.length > 0) {
    flagGap(
      'technicalConstraints.dataIntegrations',
      `${unresolvedIntegrations.length} data entity integration(s) remain UNRESOLVED_INTEGRATION (${unresolvedIntegrations.map((d) => d.entity).join(', ')}).`,
      unresolvedIntegrations.map((d) => d.id),
    );
  }

  // ------------------------------------------------------------------
  // 5. CONFIDENCE, PROVENANCE & ASSUMPTION SAFETY TRACKING
  // ------------------------------------------------------------------
  let provenanceVerified = true;
  let assumptionsSafe = true;

  // Independently recompute provenance summary counts rather than trusting supplied values
  const recomputedCounts = computeProvenanceCounts(spec);
  if (
    spec.provenanceSummary.confirmedCount !== recomputedCounts.confirmedCount ||
    spec.provenanceSummary.inferredCount !== recomputedCounts.inferredCount ||
    spec.provenanceSummary.proposedCount !== recomputedCounts.proposedCount ||
    spec.provenanceSummary.unresolvedCount !== recomputedCounts.unresolvedCount
  ) {
    provenanceVerified = false;
    pushIssue({
      check: 'PROVENANCE_ASSUMPTION',
      severity: 'ERROR',
      path: 'provenanceSummary',
      message: `Supplied provenanceSummary counts (confirmed=${spec.provenanceSummary.confirmedCount}, inferred=${spec.provenanceSummary.inferredCount}, proposed=${spec.provenanceSummary.proposedCount}, unresolved=${spec.provenanceSummary.unresolvedCount}) do not match recomputed counts (confirmed=${recomputedCounts.confirmedCount}, inferred=${recomputedCounts.inferredCount}, proposed=${recomputedCounts.proposedCount}, unresolved=${recomputedCounts.unresolvedCount}).`,
      relatedIds: [],
      remediation:
        'Recompute provenanceSummary counts from specification items; never hand-edit summary totals.',
    });
  }

  for (const asm of spec.openQuestions.assumptions) {
    if (!asm.reversible || asm.riskLevel !== 'LOW' || isHighRiskAssumptionTopic(asm.statement)) {
      assumptionsSafe = false;
      pushIssue({
        check: 'PROVENANCE_ASSUMPTION',
        severity: 'ERROR',
        path: `openQuestions.assumptions.${asm.id}`,
        message: `Assumption '${asm.id}' violates low-risk reversibility guardrails: ${asm.statement}`,
        relatedIds: [asm.id],
        remediation:
          'Remove assumption on high-risk topics (auth/RBAC/payments/sensitive data/migrations) and escalate as a blocking question.',
      });
    }
  }

  if (spec.productContext.brownfieldProject?.analysisStatus === 'PARTIAL') {
    provenanceVerified = true;
    pushIssue({
      check: 'PROVENANCE_ASSUMPTION',
      severity: 'INFO',
      path: 'productContext.brownfieldProject',
      message: 'Brownfield Phase 06 analysis was PARTIAL; verify skipped project files manually.',
      relatedIds: [],
      remediation:
        'Re-run Phase 06 analysis with expanded limits if complete coverage is required.',
    });
  }

  // ------------------------------------------------------------------
  // 6. IMMUTABLE SNAPSHOT INTEGRITY & REVISION CONTINUITY
  // ------------------------------------------------------------------
  let snapshotIntegrityValid: boolean | undefined;
  if (options.snapshot) {
    const check = verifySnapshotIntegrity(options.snapshot);
    snapshotIntegrityValid = check.valid;
    if (!check.valid) {
      pushIssue({
        check: 'SNAPSHOT_INTEGRITY',
        severity: 'ERROR',
        path: 'snapshot.contentHash',
        message: check.reason ?? 'Snapshot integrity check failed.',
        relatedIds: [options.snapshot.snapshotId],
        remediation: 'Do not mutate immutable snapshots; generate a new revision snapshot instead.',
      });
    }
    if (options.previousSnapshot) {
      if (options.snapshot.parentSnapshotHash !== options.previousSnapshot.contentHash) {
        snapshotIntegrityValid = false;
        pushIssue({
          check: 'SNAPSHOT_INTEGRITY',
          severity: 'ERROR',
          path: 'snapshot.parentSnapshotHash',
          message: 'Snapshot parentSnapshotHash does not match previousSnapshot contentHash.',
          relatedIds: [options.snapshot.snapshotId, options.previousSnapshot.snapshotId],
          remediation: 'Ensure revision lineage links directly to the preceding snapshot hash.',
        });
      }
      if (options.snapshot.revision !== options.previousSnapshot.revision + 1) {
        snapshotIntegrityValid = false;
        pushIssue({
          check: 'SNAPSHOT_INTEGRITY',
          severity: 'ERROR',
          path: 'snapshot.revision',
          message: `Revision discontinuity: expected ${options.previousSnapshot.revision + 1}, received ${options.snapshot.revision}.`,
          relatedIds: [options.snapshot.snapshotId, options.previousSnapshot.snapshotId],
          remediation: 'Increment snapshot revision strictly by +1 per revision.',
        });
      }
    }
  }

  const errorCount = issues.filter((i) => i.severity === 'ERROR').length;
  const warningCount = issues.filter((i) => i.severity === 'WARNING').length;
  const infoCount = issues.filter((i) => i.severity === 'INFO').length;

  const valid = errorCount === 0;
  const status: SpecificationValidationReport['status'] = !valid
    ? 'INVALID'
    : warningCount > 0
      ? 'VALID_WITH_WARNINGS'
      : 'VALID';

  return SpecificationValidationReportSchema.parse({
    $schema: 'https://schemas.uiforge.dev/v1/specification-validation.json',
    valid,
    status,
    checkedAt: new Date().toISOString(),
    schemaVersion: '1.0.0',
    summary: {
      errorCount,
      warningCount,
      infoCount,
      confirmedItems: recomputedCounts.confirmedCount,
      inferredItems: recomputedCounts.inferredCount,
      proposedItems: recomputedCounts.proposedCount,
      unresolvedItems: recomputedCounts.unresolvedCount,
    },
    checks: {
      schemaValid: true,
      semanticsValid,
      contradictionsDetected,
      coverageGapsDetected,
      provenanceVerified,
      assumptionsSafe,
      traceabilityComplete,
      readinessConsistent,
      snapshotIntegrityValid,
    },
    issues,
    limitations: [
      'Deterministic validation proves structural, semantic, conflict, provenance, and snapshot integrity — not business-strategy optimality.',
      'External data integrations flagged UNRESOLVED_INTEGRATION require human approval before implementation.',
    ],
  });
}
