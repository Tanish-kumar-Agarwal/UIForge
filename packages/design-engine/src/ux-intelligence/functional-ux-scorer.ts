import {
  FunctionalUxScoreReportSchema,
  type AccessibilityEngineeringReport,
  type FunctionalUxBlocker,
  type FunctionalUxDimensionKey,
  type FunctionalUxDimensionScore,
  type FunctionalUxScoreReport,
  type InteractionActionObservation,
  type InteractionIntelligenceReport,
  type UxVerificationReport,
} from '@uiforge/contracts';
import { deepFreeze } from '../design-context/shared.js';
import { uxSha256 } from '../ux-architecture/normalizer.js';
import {
  UX_INTELLIGENCE_ENGINE_VERSION,
  clampStr,
  medianOf,
  type Phase11PipelineInput,
} from './types.js';

export const DEFAULT_FUNCTIONAL_UX_WEIGHTS: Readonly<Record<FunctionalUxDimensionKey, number>> =
  Object.freeze({
    CRITICAL_JOURNEY_COMPLETION: 0.2,
    MEANINGFUL_ACTION_CORRECTNESS: 0.15,
    INTERACTION_STATE_CORRECTNESS: 0.1,
    KEYBOARD_AND_MODALITY: 0.1,
    ACCESSIBILITY_BEHAVIOR: 0.15,
    FEEDBACK_CLARITY_VISIBILITY: 0.1,
    FAILURE_RECOVERY_RESILIENCE: 0.1,
    RESPONSIVE_INTERACTION_QUALITY: 0.05,
    RESPONSIVENESS_AND_RELIABILITY: 0.05,
  });

function round2(n: number): number {
  return Math.round(Math.max(0, Math.min(100, n)) * 100) / 100;
}

function pct(num: number, den: number): number | undefined {
  if (den <= 0) return undefined;
  return round2((num / den) * 100);
}

export function buildFunctionalUxScoreReport(
  input: Phase11PipelineInput,
  interactionReport: InteractionIntelligenceReport,
  accessibilityReport: AccessibilityEngineeringReport,
  verificationReport: UxVerificationReport,
): FunctionalUxScoreReport {
  const arch = input.uxArchitecture;
  const sourceRevisionHash = input.sourceRevisionHash ?? arch.architectureHash;
  const policyVersion = verificationReport.verificationPolicyVersion;

  // Reject stale, policy-mismatched, or untrusted sandbox-bypassed runs from ALL scoring credit!
  const allPwRuns = verificationReport.playwrightRuns;
  const pwRuns = allPwRuns.filter(
    (r) =>
      r.sourceContentHash === sourceRevisionHash &&
      r.verificationPolicyVersion === policyVersion &&
      !(r.trustTier === 'UNTRUSTED_ISOLATED_REQUIRED' && !r.sandboxExecuted),
  );
  const rejectedRunCount = allPwRuns.length - pwRuns.length;

  // Deduplicate identical observations to prevent score inflation; NEVER silently drop conflicting failures!
  const dedupedObsMap = new Map<string, InteractionActionObservation>();
  const obsSignatureMap = new Map<string, string>();
  const conflictingKeys: string[] = [];
  const allRawObs = [
    ...(input.actionObservations ?? []),
    ...pwRuns.flatMap((r) => r.actionObservations),
  ];
  let duplicateEvidenceDropped = 0;
  const isPassingObs = (o: InteractionActionObservation): boolean =>
    o.activated &&
    o.enabledAtActivation &&
    o.handlerExecuted &&
    o.intendedOperationStarted &&
    o.expectedStateChanged &&
    o.unrelatedStatePreserved &&
    !o.consoleOnlyEffect &&
    !o.fakeHrefHash &&
    !o.reportedSuccessOnFailure &&
    !o.fabricatedProgressDetected &&
    !o.duplicateSubmissionOccurred &&
    !o.overlayObstructed &&
    o.keyboardOperable &&
    o.focusRetainedOrRestored &&
    o.pendingTerminatedOnFailure &&
    o.recoverySucceeded &&
    o.userVisibleFeedbackVerified &&
    o.nonColorCuePresent &&
    !(o.cancelledBeforeResolve && o.expectedStateChanged) &&
    (o.requestToken === undefined ||
      o.activeToken === undefined ||
      o.requestToken === o.activeToken) &&
    (!o.targetRecordIdExpected || o.targetRecordIdExpected === o.targetRecordIdObserved);

  for (const o of allRawObs) {
    const key = `${o.interactionId}::${o.scenarioId}::${o.modality}`;
    const sig = JSON.stringify({
      pass: isPassingObs(o),
      h: o.handlerExecuted,
      e: o.expectedStateChanged,
      u: o.unrelatedStatePreserved,
      r: o.targetRecordIdObserved ?? '',
      s: o.httpStatus ?? 0,
    });
    const prevSig = obsSignatureMap.get(key);
    if (prevSig !== undefined) {
      if (prevSig === sig) {
        duplicateEvidenceDropped++;
        continue;
      }
      // Conflict! Preserve whichever observation fails conservatively so a passing retry cannot erase a failure!
      conflictingKeys.push(key);
      const prevObs = dedupedObsMap.get(key)!;
      if (isPassingObs(prevObs) && !isPassingObs(o)) {
        dedupedObsMap.set(key, o);
      }
      continue;
    }
    obsSignatureMap.set(key, sig);
    dedupedObsMap.set(key, o);
  }
  const obs = [...dedupedObsMap.values()];
  const hasRuntimeEvidence = !input.declareConceptualOnly && (pwRuns.length > 0 || obs.length > 0);

  // Separate architectural completeness (Phase 11.1 rubric * 10) from runtime functional UX!
  const architecturalCompletenessScore = round2(arch.evaluation.weightedScore * 10);

  // Dimension counts — never delete unverified items from denominators, reject foreign journeyIds!
  const knownJourneyIds = new Set(arch.userJourneys.map((j) => j.journeyId));
  const criticalJourneysTotal = Math.max(1, arch.userJourneys.length);
  const matchedJourneyIds = new Set(
    pwRuns
      .filter((r) => r.status === 'PASSED' && r.journeyId && knownJourneyIds.has(r.journeyId))
      .map((r) => r.journeyId!),
  );
  const criticalJourneysPassed =
    pwRuns.length > 0
      ? Math.min(
          criticalJourneysTotal,
          matchedJourneyIds.size > 0
            ? matchedJourneyIds.size
            : pwRuns.every((r) => r.status === 'PASSED' && !r.journeyId)
              ? 1
              : 0,
        )
      : 0;

  const actionDen = obs.length;
  const actionPass = obs.filter(
    (o) =>
      o.activated &&
      o.enabledAtActivation &&
      o.handlerExecuted &&
      o.intendedOperationStarted &&
      o.expectedStateChanged &&
      o.unrelatedStatePreserved &&
      !o.consoleOnlyEffect &&
      !o.fakeHrefHash &&
      !o.reportedSuccessOnFailure &&
      !o.fabricatedProgressDetected &&
      !o.duplicateSubmissionOccurred &&
      !o.overlayObstructed &&
      (!o.targetRecordIdExpected || o.targetRecordIdExpected === o.targetRecordIdObserved),
  ).length;

  const stateDen = obs.length + interactionReport.stateMachineChecks.scenariosEvaluated;
  const statePass =
    obs.filter(
      (o) =>
        o.pendingTerminatedOnFailure &&
        !o.duplicateSubmissionOccurred &&
        !o.fabricatedProgressDetected &&
        !(o.cancelledBeforeResolve && o.expectedStateChanged) &&
        (o.requestToken === undefined ||
          o.activeToken === undefined ||
          o.requestToken === o.activeToken),
    ).length +
    (interactionReport.stateMachineChecks.allInvariantsPassed
      ? interactionReport.stateMachineChecks.scenariosEvaluated
      : 0);

  const kbdDen = obs.length + pwRuns.length;
  const kbdPass =
    obs.filter((o) => o.keyboardOperable && o.focusRetainedOrRestored).length +
    pwRuns.filter(
      (r) =>
        r.focusChecks.keyboardOnlyCompleted &&
        r.focusChecks.focusVisibleVerified &&
        r.focusChecks.focusNotObscuredVerified,
    ).length;

  // Authoritatively recompute axe metrics directly from eligible runs (ignore tampered summary fields!)
  const eligibleScans = pwRuns.flatMap((r) => r.axeScans);
  const authScansExecuted = eligibleScans.filter(
    (s) =>
      s.status === 'EXECUTED' &&
      s.auditedNodeCount > 0 &&
      s.sourceContentHash === sourceRevisionHash,
  );
  const authScansInvalid = eligibleScans.length - authScansExecuted.length;
  const authScansPassed = authScansExecuted.filter(
    (s) => s.violations === 0 && s.incomplete === 0 && s.excludedRules.every((e) => e.authorized),
  );
  const authTotalViolations = authScansExecuted.reduce((n, s) => n + s.violations, 0);
  const authTotalIncomplete = authScansExecuted.reduce((n, s) => n + s.incomplete, 0);
  const authUnauthExcl = authScansExecuted.reduce(
    (n, s) => n + s.excludedRules.filter((e) => !e.authorized).length,
    0,
  );
  const axeTotalScans = authScansExecuted.length + authScansInvalid;
  const a11yPassCount =
    authScansPassed.length +
    accessibilityReport.contrast.pairs.filter((p) => p.status === 'PASS').length;
  const a11yDen = axeTotalScans + accessibilityReport.contrast.pairs.length;

  const fbDen = obs.length;
  const fbPass = obs.filter((o) => o.userVisibleFeedbackVerified && o.nonColorCuePresent).length;

  const recDen = obs.length;
  const recPass = obs.filter((o) => o.recoverySucceeded && o.pendingTerminatedOnFailure).length;

  const respDen = pwRuns.length;
  const respPass = pwRuns.filter(
    (r) =>
      !r.geometryChecks.horizontalOverflowAt320Px &&
      !r.geometryChecks.textResize200PercentClipped &&
      !r.geometryChecks.textSpacingOverrideClipped &&
      r.geometryChecks.targetSizeViolations === 0,
  ).length;

  const relDen = pwRuns.length;
  const relPass = pwRuns.filter(
    (r) => r.status === 'PASSED' && r.consoleErrors.length === 0 && r.pageErrors.length === 0,
  ).length;

  const mkDim = (
    dimension: FunctionalUxDimensionKey,
    num: number,
    den: number,
    rationale: string,
    refs: string[],
    requireRuntime = true,
  ): FunctionalUxDimensionScore => {
    const score = hasRuntimeEvidence || !requireRuntime ? pct(num, den) : undefined;
    const status: FunctionalUxDimensionScore['status'] =
      score === undefined
        ? 'UNVERIFIED'
        : score === 100
          ? 'VERIFIED'
          : num === 0 && den > 0
            ? 'PARTIAL'
            : 'PARTIAL';
    return {
      dimension,
      weight: DEFAULT_FUNCTIONAL_UX_WEIGHTS[dimension],
      ...(score !== undefined ? { score } : {}),
      status,
      numerator: num,
      denominator: den,
      rationale: clampStr(rationale, 355),
      evidenceRefs: refs,
    };
  };

  const dimensions: FunctionalUxDimensionScore[] = [
    mkDim(
      'CRITICAL_JOURNEY_COMPLETION',
      criticalJourneysPassed,
      criticalJourneysTotal,
      `${criticalJourneysPassed}/${criticalJourneysTotal} critical journey(s) executed cleanly in browser.`,
      pwRuns.map((r) => r.scenarioId),
    ),
    mkDim(
      'MEANINGFUL_ACTION_CORRECTNESS',
      actionPass,
      actionDen,
      `${actionPass}/${actionDen} deduplicated action(s) verified meaningful outcome & target record.`,
      [interactionReport.reportId],
    ),
    mkDim(
      'INTERACTION_STATE_CORRECTNESS',
      statePass,
      stateDen,
      `${statePass}/${stateDen} runtime + state-machine invariants satisfied.`,
      [interactionReport.reportId],
    ),
    mkDim(
      'KEYBOARD_AND_MODALITY',
      kbdPass,
      kbdDen,
      `${kbdPass}/${kbdDen} keyboard & focus checks passed.`,
      [interactionReport.reportId, accessibilityReport.reportId],
    ),
    mkDim(
      'ACCESSIBILITY_BEHAVIOR',
      a11yPassCount,
      a11yDen,
      `${a11yPassCount}/${a11yDen} executed axe scans & exact contrast checks passed (NOT WCAG conformance).`,
      [accessibilityReport.reportId, verificationReport.reportId],
    ),
    mkDim(
      'FEEDBACK_CLARITY_VISIBILITY',
      fbPass,
      fbDen,
      `${fbPass}/${fbDen} observed actions provided visible, non-color feedback.`,
      [interactionReport.reportId],
    ),
    mkDim(
      'FAILURE_RECOVERY_RESILIENCE',
      recPass,
      recDen,
      `${recPass}/${recDen} observed actions recovered cleanly without permanent loading.`,
      [interactionReport.reportId],
    ),
    mkDim(
      'RESPONSIVE_INTERACTION_QUALITY',
      respPass,
      respDen,
      `${respPass}/${respDen} browser runs passed 320px reflow, resize, spacing, and 24px target geometry.`,
      pwRuns.map((r) => r.scenarioId),
    ),
    mkDim(
      'RESPONSIVENESS_AND_RELIABILITY',
      relPass,
      relDen,
      `${relPass}/${relDen} browser runs had zero console/page errors (lab only, NOT field CWV/INP).`,
      pwRuns.map((r) => r.scenarioId),
    ),
  ];

  // Confirmed subset score vs full runtime score (never hide unverified dimensions!)
  const verifiedDims = dimensions.filter((d) => d.score !== undefined);
  const weightSumVerified = verifiedDims.reduce((s, d) => s + d.weight, 0);
  const confirmedSubsetScore =
    hasRuntimeEvidence && weightSumVerified > 0
      ? round2(verifiedDims.reduce((s, d) => s + d.score! * d.weight, 0) / weightSumVerified)
      : undefined;
  const allDimsHaveScore = verifiedDims.length === dimensions.length;
  const runtimeFunctionalQualityScore =
    hasRuntimeEvidence && allDimsHaveScore
      ? round2(dimensions.reduce((s, d) => s + (d.score ?? 0) * d.weight, 0))
      : undefined;

  // Deduplicated non-compensable blockers preserving instance count!
  const blockerMap = new Map<string, FunctionalUxBlocker>();
  const addBlocker = (
    rootCauseKey: string,
    severity: FunctionalUxBlocker['severity'],
    standardOrPolicy: string,
    reason: string,
    remediation: string,
    requiresHumanReview = false,
    journeyId?: string,
  ) => {
    const existing = blockerMap.get(rootCauseKey);
    if (existing) {
      blockerMap.set(rootCauseKey, {
        ...existing,
        affectedInstanceCount: existing.affectedInstanceCount + 1,
        affectedJourneyIds:
          journeyId && !existing.affectedJourneyIds.includes(journeyId)
            ? [...existing.affectedJourneyIds, journeyId]
            : existing.affectedJourneyIds,
      });
      return;
    }
    blockerMap.set(rootCauseKey, {
      blockerId: `BLK-${uxSha256(rootCauseKey).slice(0, 10).toUpperCase()}`,
      rootCauseKey,
      affectedInstanceCount: 1,
      affectedJourneyIds: journeyId ? [journeyId] : [],
      severity,
      standardOrPolicy,
      reason: clampStr(reason, 355),
      remediation: clampStr(remediation, 315),
      autoRepairSafe: false,
      requiresHumanReview,
      retestScope: rootCauseKey,
    });
  };

  for (const f of interactionReport.findings) {
    if (f.severity === 'CRITICAL' || f.severity === 'HIGH') {
      addBlocker(
        `IX:${f.defectKind}`,
        f.severity,
        f.targetId,
        f.message,
        f.remediation,
        false,
        arch.userJourneys[0]?.journeyId,
      );
    }
  }
  for (const f of accessibilityReport.findings) {
    if (f.severity === 'CRITICAL' || f.severity === 'SERIOUS') {
      addBlocker(
        `A11Y:${f.ruleCode}`,
        f.severity === 'CRITICAL' ? 'CRITICAL' : 'HIGH',
        f.criterionId ? `WCAG 2.2 SC ${f.criterionId}` : f.epistemicClass,
        f.message,
        f.remediation,
        f.requiresHumanReview,
      );
    }
  }
  for (const f of verificationReport.findings) {
    if (f.result === 'FAIL' || f.result === 'BLOCKED') {
      addBlocker(
        `UXV:${f.checkId}`,
        f.severity === 'CRITICAL' ? 'CRITICAL' : 'HIGH',
        f.standardOrPolicy,
        f.observed,
        f.remediation,
        f.layer === 'LAYER_E_HUMAN_MANUAL',
      );
    }
  }
  for (const hc of arch.evaluation.hardConstraints) {
    if (!hc.passed) {
      addBlocker(
        `UXH:${hc.constraintId}`,
        'CRITICAL',
        hc.constraintId,
        hc.detail,
        'Resolve violated Phase 11.1 hard constraint before release.',
        true,
      );
    }
  }
  for (const key of conflictingKeys) {
    addBlocker(
      `IX:CONTRADICTORY_OBSERVATION`,
      'HIGH',
      'Evidence Integrity',
      `Conflicting runtime observations for '${key}' preserved conservatively.`,
      'Resolve nondeterministic behavior or stale observation before release.',
      false,
      arch.userJourneys[0]?.journeyId,
    );
  }
  if (rejectedRunCount > 0) {
    addBlocker(
      'UXV:REJECTED_RUNS',
      'CRITICAL',
      'Evidence Integrity',
      `${rejectedRunCount} Playwright run(s) excluded due to stale hash, policy mismatch, or missing sandbox.`,
      'Re-run verification against active revision and required sandbox tier.',
      false,
    );
  }
  const nonCompensableBlockers = [...blockerMap.values()];

  const automatedA11yQualityStatus: FunctionalUxScoreReport['automatedA11yQualityStatus'] =
    authScansInvalid > 0 ||
    authUnauthExcl > 0 ||
    authTotalViolations > 0 ||
    accessibilityReport.contrast.failingPairCount > 0
      ? 'FAIL'
      : authScansExecuted.length === 0
        ? 'UNVERIFIED'
        : authTotalIncomplete > 0
          ? 'INCOMPLETE'
          : 'PASS';

  // Authoritatively recompute manual review counts directly from manualReviewPacket!
  const pkt = verificationReport.manualReviewPacket;
  const ms = {
    totalRequired: pkt.filter((m) => m.status !== 'NOT_REQUIRED_WITH_JUSTIFICATION').length,
    pending: pkt.filter((m) => m.status === 'PENDING').length,
    passed: pkt.filter((m) => m.status === 'PASSED').length,
    failed: pkt.filter((m) => m.status === 'FAILED').length,
    blocked: pkt.filter((m) => m.status === 'BLOCKED').length,
    needsRetest: pkt.filter((m) => m.status === 'NEEDS_RETEST').length,
  };
  const requireManual = input.requireManualReview !== false;
  const manualReviewStatus: FunctionalUxScoreReport['manualReviewStatus'] =
    !requireManual && ms.totalRequired === 0
      ? 'NOT_REQUIRED'
      : ms.failed > 0
        ? 'FAILED'
        : ms.blocked > 0
          ? 'BLOCKED'
          : ms.pending > 0 || ms.needsRetest > 0
            ? 'PENDING'
            : ms.totalRequired > 0 && ms.passed === ms.totalRequired
              ? 'PASSED'
              : 'PENDING';

  const applicableInteractions = interactionReport.interactions.length;
  const verifiedInteractions = interactionReport.runtimeVerifiedCount;
  const failedInteractions = interactionReport.failedCount;
  const blockedInteractions =
    interactionReport.status === 'BLOCKED' ? applicableInteractions : rejectedRunCount;
  const unverifiedInteractions = Math.max(
    0,
    applicableInteractions - verifiedInteractions - failedInteractions - blockedInteractions,
  );

  const coverageConfidence: FunctionalUxScoreReport['coverageConfidence'] = !hasRuntimeEvidence
    ? 'CONCEPTUAL_ONLY'
    : allDimsHaveScore && failedInteractions === 0 && manualReviewStatus === 'PASSED'
      ? 'HIGH'
      : weightSumVerified >= 0.7 && pwRuns.length > 0
        ? 'MEDIUM'
        : 'LOW';

  // Combined 5-dimension completion gate (§57)
  const gateReasons: string[] = [];
  const implementationComplete = !input.declareConceptualOnly && arch.outcome !== 'BLOCKED';
  const functionalInteractionCorrect =
    hasRuntimeEvidence &&
    interactionReport.findings.length === 0 &&
    criticalJourneysPassed === criticalJourneysTotal &&
    pwRuns.every((r) => r.status === 'PASSED');
  const automatedA11yVerified = automatedA11yQualityStatus === 'PASS';
  const manualA11yVerified =
    manualReviewStatus === 'PASSED' || manualReviewStatus === 'NOT_REQUIRED';
  const criticalJourneyEvidenceComplete =
    hasRuntimeEvidence &&
    criticalJourneysPassed === criticalJourneysTotal &&
    verificationReport.status !== 'INCOMPLETE_EVIDENCE';

  if (!implementationComplete) gateReasons.push('Architecture blocked or marked conceptual-only.');
  if (nonCompensableBlockers.length > 0)
    gateReasons.push(
      `${nonCompensableBlockers.length} deduplicated non-compensable blocker(s) active.`,
    );
  if (!functionalInteractionCorrect)
    gateReasons.push('Critical runtime journeys or interaction assertions incomplete/failed.');
  if (!automatedA11yVerified)
    gateReasons.push(`Automated accessibility status is '${automatedA11yQualityStatus}'.`);
  if (!manualA11yVerified)
    gateReasons.push(`Required manual accessibility review status is '${manualReviewStatus}'.`);
  if (!criticalJourneyEvidenceComplete)
    gateReasons.push('Critical journey runtime evidence incomplete.');

  const combinedPassed = gateReasons.length === 0;

  let releaseStatus: FunctionalUxScoreReport['releaseStatus'];
  if (
    nonCompensableBlockers.length > 0 ||
    manualReviewStatus === 'FAILED' ||
    verificationReport.status === 'FAIL' ||
    verificationReport.status === 'BLOCKED'
  ) {
    releaseStatus = 'BLOCKED';
  } else if (
    !hasRuntimeEvidence ||
    !criticalJourneyEvidenceComplete ||
    automatedA11yQualityStatus === 'UNVERIFIED' ||
    automatedA11yQualityStatus === 'INCOMPLETE'
  ) {
    releaseStatus = 'INCOMPLETE';
  } else if (!manualA11yVerified) {
    releaseStatus = 'MANUAL_REVIEW_PENDING';
  } else if (unverifiedInteractions > 0) {
    releaseStatus = 'READY_WITH_LIMITATIONS';
  } else {
    releaseStatus = 'READY';
  }

  // Laboratory latency summary (never claims field CWV / INP!)
  const allLat = pwRuns.flatMap((r) => r.latencySamples);
  const latencySummary = {
    samplesMeasured: allLat.reduce((n, l) => n + l.sampleCount, 0),
    ...(allLat.length > 0 ? { medianTimeToAckMs: medianOf(allLat.map((l) => l.timeToAckMs)) } : {}),
    ...(allLat.length > 0
      ? { medianStateChangeMs: medianOf(allLat.map((l) => l.timeToStateChangeMs)) }
      : {}),
    ...(allLat.length > 0
      ? { medianTaskCompletionMs: medianOf(allLat.map((l) => l.taskCompletionMs)) }
      : {}),
    labOnlyDisclaimer:
      'Synthetic laboratory Playwright measurements only — NOT production Core Web Vitals, real INP field telemetry, or empirical user experience.',
  };

  const body: Omit<FunctionalUxScoreReport, 'reportId' | 'reportHash'> = {
    $schema: 'https://schemas.uiforge.dev/v1/functional-ux-score.json',
    contractVersion: '1.0.0',
    engineVersion: UX_INTELLIGENCE_ENGINE_VERSION,
    uxArchitectureId: arch.architectureId,
    interactionReportId: interactionReport.reportId,
    accessibilityReportId: accessibilityReport.reportId,
    verificationReportId: verificationReport.reportId,
    scoringProfileId: 'uiforge-default-functional-ux-v1',
    scoringIsInternalRubricDisclaimer:
      'Internal weighted rubric (20/15/10/10/15/10/10/5/5 = 100%); NOT an industry-certified UX standard or empirical usability score.',
    architecturalCompletenessScore,
    ...(runtimeFunctionalQualityScore !== undefined ? { runtimeFunctionalQualityScore } : {}),
    ...(confirmedSubsetScore !== undefined ? { confirmedSubsetScore } : {}),
    automatedA11yQualityStatus,
    manualReviewStatus,
    coverageConfidence,
    releaseStatus,
    combinedCompletionGate: {
      implementationComplete,
      functionalInteractionCorrect,
      automatedA11yVerified,
      manualA11yVerified,
      criticalJourneyEvidenceComplete,
      passed: combinedPassed,
      blockingReasons: gateReasons,
    },
    dimensions,
    coverage: {
      discoveredInteractiveElements: applicableInteractions,
      applicableInteractions,
      verifiedInteractions,
      failedInteractions,
      blockedInteractions,
      unverifiedInteractions,
      notApplicableWithJustification: 0,
      criticalJourneysTotal,
      criticalJourneysPassed,
      stateTransitionsCovered: interactionReport.stateMachineChecks.scenariosEvaluated,
      failureBranchesCovered: obs.filter((o) => o.httpStatus !== undefined && o.httpStatus >= 400)
        .length,
      recoveryPathsCovered: recPass,
      automatedA11yScansExecuted: authScansExecuted.length,
      manualReviewsRequired: ms.totalRequired,
      manualReviewsCompleted: ms.passed,
      browserEnvironments: [...new Set(pwRuns.map((r) => `${r.browserName}@${r.browserVersion}`))],
    },
    nonCompensableBlockers,
    duplicateEvidenceDropped,
    latencySummary,
    limitations: [
      'A conceptual-only UI never receives an unqualified runtimeFunctionalQualityScore.',
      'A high numeric score never compensates for active non-compensable blockers or pending manual review.',
      'Cross-project comparisons are invalid unless scope, applicability, and evidence match.',
    ],
    integrityNote:
      'SHA-256 reportHash provides tamper-evidence only — NOT cryptographic authentication or independent release approval.',
  };

  const reportHash = uxSha256(body);
  const reportId = `FUXR-${reportHash.slice(0, 12).toUpperCase()}`;
  return deepFreeze(
    FunctionalUxScoreReportSchema.parse({ reportId, reportHash, ...body }),
  ) as FunctionalUxScoreReport;
}
