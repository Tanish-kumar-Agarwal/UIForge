import { describe, expect, it } from 'vitest';
import {
  FunctionalUxScoreReportSchema,
  InteractionIntelligenceReportSchema,
  UxVerificationReportSchema,
  type InteractionActionObservation,
  type UxPlaywrightScenarioRun,
} from '@uiforge/contracts';
import {
  DEFAULT_FUNCTIONAL_UX_WEIGHTS,
  generateUxArchitecture,
  runPhase11UxIntelligence,
  uxSha256,
  verifyAccessibilityReportIntegrity,
  verifyFunctionalUxScoreIntegrity,
  verifyInteractionReportIntegrity,
  verifyUxVerificationReportIntegrity,
} from '../src/index.js';
import { makeSpec } from './fixtures/ux-benchmark-cases.js';

const REV = 'a'.repeat(64);
const OLD = 'b'.repeat(64);
const POL = '2027-ph11.4-v1';

function buildArch(name = 'Treasury Forensic Console') {
  return generateUxArchitecture({
    specification: makeSpec({
      name,
      category: 'fintech',
      websiteType: 'dashboard',
      summary: 'Monitor liquidity alerts and execute confirmed wire approvals.',
      pages: [
        { name: 'Overview', route: '/', purpose: 'Monitor liquidity alerts and status' },
        { name: 'Transfers', route: '/transfers', purpose: 'Execute confirmed wire approvals' },
        { name: 'Reports', route: '/reports', purpose: 'Inspect audit reports and export' },
      ],
    }),
    operatingHints: { zeroMotionRequired: false },
  });
}

function baseObs(
  interactionId: string,
  over: Partial<InteractionActionObservation> = {},
): InteractionActionObservation {
  return {
    interactionId,
    scenarioId: 'SCN-FORENSIC-01',
    modality: 'POINTER',
    activated: true,
    enabledAtActivation: true,
    handlerExecuted: true,
    intendedOperationStarted: true,
    expectedStateChanged: true,
    unrelatedStatePreserved: true,
    consoleOnlyEffect: false,
    fakeHrefHash: false,
    reportedSuccessOnFailure: false,
    fabricatedProgressDetected: false,
    duplicateSubmissionOccurred: false,
    overlayObstructed: false,
    keyboardOperable: true,
    focusRetainedOrRestored: true,
    pendingTerminatedOnFailure: true,
    recoverySucceeded: true,
    userVisibleFeedbackVerified: true,
    nonColorCuePresent: true,
    observedOutcome: 'Completed expected record mutation',
    httpStatus: 200,
    ...over,
  };
}

function baseRun(
  obs: InteractionActionObservation[],
  over: Partial<UxPlaywrightScenarioRun> = {},
): UxPlaywrightScenarioRun {
  return {
    scenarioId: 'SCN-FORENSIC-01',
    sourceContentHash: REV,
    verificationPolicyVersion: POL,
    browserName: 'chromium',
    browserVersion: '133.0.6943.16',
    viewportWidth: 1280,
    viewportHeight: 720,
    deviceScaleFactor: 1,
    locale: 'en-US',
    direction: 'ltr',
    theme: 'light',
    reducedMotion: false,
    trustTier: 'CONTROLLED_UI_FIXTURE',
    sandboxExecuted: false,
    status: 'PASSED',
    actionObservations: obs,
    consoleErrors: [],
    pageErrors: [],
    networkFailuresSimulated: 0,
    axeScans: [
      {
        stateLabel: 'initial',
        theme: 'light',
        viewportWidth: 1280,
        status: 'EXECUTED',
        axeVersion: '4.14.1',
        ruleTags: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'],
        excludedRules: [],
        passes: 28,
        violations: 0,
        violationRuleIds: [],
        incomplete: 0,
        inapplicable: 14,
        auditedNodeCount: 52,
        sourceContentHash: REV,
      },
    ],
    focusChecks: {
      focusVisibleVerified: true,
      focusNotObscuredVerified: true,
      focusObscurationKind: 'NONE',
      focusOrderLogical: true,
      keyboardOnlyCompleted: true,
    },
    geometryChecks: {
      minTargetWidthPx: 40,
      minTargetHeightPx: 40,
      targetSizeViolations: 0,
      horizontalOverflowAt320Px: false,
      textResize200PercentClipped: false,
      textSpacingOverrideClipped: false,
      browserZoomDistinctNote: '320px reflow checked; 400% zoom remains manual.',
    },
    contrastChecks: { failingPairs: 0, unresolvedPairs: 0 },
    placeholderOnlyLabelCount: 0,
    latencySamples: [
      {
        label: 'forensic:primary',
        sampleCount: 1,
        timeToAckMs: 12,
        timeToStateChangeMs: 130,
        taskCompletionMs: 130,
        environmentNote: 'synthetic lab fixture',
        measurementKind: 'LAB_SYNTHETIC',
      },
    ],
    secretsRedacted: true,
    ...over,
  };
}

function rehash<T extends Record<string, unknown>>(prefix: string, body: T) {
  const { reportId: _id, reportHash: _h, ...rest } = body;
  const h = uxSha256(rest);
  return { ...rest, reportHash: h, reportId: `${prefix}-${h.slice(0, 12).toUpperCase()}` };
}

describe('Phase 11.2–11.5 — Independent Forensic Audit, Scoring Oracle & Trust Hardening', () => {
  it('rejects adversarial Contract 52–55 payloads (NaN, Infinity, prototype pollution, rehashed inconsistencies, bounds)', () => {
    const arch = buildArch();
    const ixId = runPhase11UxIntelligence({ uxArchitecture: arch }).interactionReport
      .interactions[0]!.interactionId;
    const bundle = runPhase11UxIntelligence({
      uxArchitecture: arch,
      sourceRevisionHash: REV,
      playwrightRuns: [baseRun([baseObs(ixId)])],
    });

    // Prototype pollution key rejected explicitly by assertNoDangerousKeysUx before schema parse
    const polluted = JSON.parse(
      `{"__proto__":{"isAdmin":true},"contractVersion":"1.0.0"}`,
    ) as unknown;
    const polIx = verifyInteractionReportIntegrity(polluted);
    expect(polIx.valid).toBe(false);
    expect(polIx.reason).toMatch(/Unsafe payload key/i);
    expect(verifyFunctionalUxScoreIntegrity(polluted).valid).toBe(false);

    // NaN & Infinity rejected by strict Zod schema
    const badScore = {
      ...bundle.functionalUxScoreReport,
      architecturalCompletenessScore: Number.NaN,
    };
    expect(FunctionalUxScoreReportSchema.safeParse(badScore).success).toBe(false);
    expect(
      FunctionalUxScoreReportSchema.safeParse({
        ...bundle.functionalUxScoreReport,
        architecturalCompletenessScore: Number.POSITIVE_INFINITY,
      }).success,
    ).toBe(false);

    // Rehashed forged manualReviewSummary contradicting manualReviewPacket rejected!
    const forgedUxvr = rehash('UXVR', {
      ...bundle.verificationReport,
      manualReviewSummary: {
        ...bundle.verificationReport.manualReviewSummary,
        pending: 0,
        passed: bundle.verificationReport.manualReviewPacket.length,
      },
    });
    expect(UxVerificationReportSchema.safeParse(forgedUxvr).success).toBe(true);
    expect(verifyUxVerificationReportIntegrity(forgedUxvr).valid).toBe(false);
    expect(verifyUxVerificationReportIntegrity(forgedUxvr).reason).toMatch(
      /manualReviewSummary counts do not match/i,
    );

    // Rehashed forged failedCount > interactions.length rejected!
    const forgedIxr = rehash('IXR', {
      ...bundle.interactionReport,
      failedCount: bundle.interactionReport.interactions.length + 5,
    });
    expect(InteractionIntelligenceReportSchema.safeParse(forgedIxr).success).toBe(true);
    expect(verifyInteractionReportIntegrity(forgedIxr).valid).toBe(false);

    // Rehashed invalid dimension numerator > denominator rejected!
    const forgedFuxr = rehash('FUXR', {
      ...bundle.functionalUxScoreReport,
      dimensions: bundle.functionalUxScoreReport.dimensions.map((d, i) =>
        i === 0 ? { ...d, numerator: d.denominator + 1 } : d,
      ),
    });
    expect(verifyFunctionalUxScoreIntegrity(forgedFuxr).valid).toBe(false);

    // Rehashed weight sum != 1.0 rejected!
    const badWeightFuxr = rehash('FUXR', {
      ...bundle.functionalUxScoreReport,
      dimensions: bundle.functionalUxScoreReport.dimensions.map((d, i) =>
        i === 0 ? { ...d, weight: 0.9 } : d,
      ),
    });
    expect(verifyFunctionalUxScoreIntegrity(badWeightFuxr).valid).toBe(false);

    // Rehashed combinedCompletionGate.passed=true contradicting pending manual review rejected!
    const badGateFuxr = rehash('FUXR', {
      ...bundle.functionalUxScoreReport,
      combinedCompletionGate: {
        ...bundle.functionalUxScoreReport.combinedCompletionGate,
        passed: true,
        manualA11yVerified: false,
      },
    });
    expect(verifyFunctionalUxScoreIntegrity(badGateFuxr).valid).toBe(false);

    // Oversized interactions array exceeding max(500) rejected!
    const huge = Array.from({ length: 501 }, () => bundle.interactionReport.interactions[0]!);
    expect(
      InteractionIntelligenceReportSchema.safeParse({
        ...bundle.interactionReport,
        interactions: huge,
      }).success,
    ).toBe(false);

    // Valid unmodified reports all pass
    expect(verifyInteractionReportIntegrity(bundle.interactionReport).valid).toBe(true);
    expect(verifyAccessibilityReportIntegrity(bundle.accessibilityReport).valid).toBe(true);
    expect(verifyUxVerificationReportIntegrity(bundle.verificationReport).valid).toBe(true);
    expect(verifyFunctionalUxScoreIntegrity(bundle.functionalUxScoreReport).valid).toBe(true);
  });

  it('enforces all 12 manual-review trust & impersonation guards consistently across Phases 11.3 & 11.4', () => {
    const arch = buildArch();
    const pageId = arch.informationArchitecture.destinations[0]!.id;
    const journeyId = arch.userJourneys[0]!.journeyId;
    const evalReview = (
      ev: NonNullable<Parameters<typeof runPhase11UxIntelligence>[0]['manualReviewEvidence']>,
      authorizedReviewers?: string[],
    ) =>
      runPhase11UxIntelligence({
        uxArchitecture: arch,
        sourceRevisionHash: REV,
        manualReviewEvidence: ev,
        authorizedReviewers,
      });

    const cases: Array<[string, Parameters<typeof evalReview>[0][0], string, string[]?]> = [
      [
        'bare-passed',
        {
          reviewId: 'MREV-KBD-JOURNEY',
          status: 'PASSED',
          sourceRevisionHash: REV,
          reviewerKind: 'HUMAN_REVIEWER',
        },
        'PENDING',
      ],
      [
        'fake-name-bot',
        {
          reviewId: 'MREV-KBD-JOURNEY',
          status: 'PASSED',
          sourceRevisionHash: REV,
          reviewerKind: 'HUMAN_REVIEWER',
          reviewerAuthority: 'bot',
          reviewDate: '2027-01-02',
          observedOutput: 'Completed full keyboard journey cleanly.',
        },
        'PENDING',
      ],
      [
        'fake-name-ai',
        {
          reviewId: 'MREV-KBD-JOURNEY',
          status: 'PASSED',
          sourceRevisionHash: REV,
          reviewerKind: 'HUMAN_REVIEWER',
          reviewerAuthority: 'Claude',
          reviewDate: '2027-01-02',
          observedOutput: 'Completed full keyboard journey cleanly.',
        },
        'PENDING',
      ],
      [
        'agent-impersonation',
        {
          reviewId: 'MREV-KBD-JOURNEY',
          status: 'PASSED',
          sourceRevisionHash: REV,
          reviewerKind: 'ASSISTED_AGENT_NOT_INDEPENDENT',
          reviewerAuthority: 'qa-lead',
          reviewDate: '2027-01-02',
          observedOutput: 'Completed full keyboard journey cleanly.',
        },
        'PENDING',
      ],
      [
        'stale-sr-revision',
        {
          reviewId: 'MREV-SR-WINDOWS-NVDA',
          status: 'PASSED',
          sourceRevisionHash: OLD,
          reviewerKind: 'HUMAN_REVIEWER',
          reviewerAuthority: 'a11y-lead@example.org',
          reviewDate: '2027-01-02',
          assistiveTech: 'NVDA 2026.1',
          observedOutput: 'Old revision screen reader output verified completely.',
        },
        'NEEDS_RETEST',
      ],
      [
        'stale-revision',
        {
          reviewId: 'MREV-KBD-JOURNEY',
          status: 'PASSED',
          sourceRevisionHash: OLD,
          reviewerKind: 'HUMAN_REVIEWER',
          reviewerAuthority: 'qa-lead',
          reviewDate: '2027-01-02',
          observedOutput: 'Completed full keyboard journey cleanly.',
        },
        'NEEDS_RETEST',
      ],
      [
        'wrong-page-scope',
        {
          reviewId: 'MREV-KBD-JOURNEY',
          status: 'PASSED',
          sourceRevisionHash: REV,
          pageId: 'DST-FOREIGN',
          reviewerKind: 'HUMAN_REVIEWER',
          reviewerAuthority: 'qa-lead',
          reviewDate: '2027-01-02',
          observedOutput: 'Completed full keyboard journey cleanly.',
        },
        'NEEDS_RETEST',
      ],
      [
        'wrong-journey-scope',
        {
          reviewId: 'MREV-KBD-JOURNEY',
          status: 'PASSED',
          sourceRevisionHash: REV,
          journeyId: 'JRN-FOREIGN',
          reviewerKind: 'HUMAN_REVIEWER',
          reviewerAuthority: 'qa-lead',
          reviewDate: '2027-01-02',
          observedOutput: 'Completed full keyboard journey cleanly.',
        },
        'NEEDS_RETEST',
      ],
      [
        'short-observation',
        {
          reviewId: 'MREV-KBD-JOURNEY',
          status: 'PASSED',
          sourceRevisionHash: REV,
          reviewerKind: 'HUMAN_REVIEWER',
          reviewerAuthority: 'qa-lead',
          reviewDate: '2027-01-02',
          observedOutput: 'ok',
        },
        'PENDING',
      ],
      [
        'invalid-date',
        {
          reviewId: 'MREV-KBD-JOURNEY',
          status: 'PASSED',
          sourceRevisionHash: REV,
          reviewerKind: 'HUMAN_REVIEWER',
          reviewerAuthority: 'qa-lead',
          reviewDate: 'yesterday',
          observedOutput: 'Completed full keyboard journey cleanly.',
        },
        'PENDING',
      ],
      [
        'missing-at-env',
        {
          reviewId: 'MREV-SR-WINDOWS-NVDA',
          status: 'PASSED',
          sourceRevisionHash: REV,
          reviewerKind: 'HUMAN_REVIEWER',
          reviewerAuthority: 'a11y-specialist',
          reviewDate: '2027-01-02',
          observedOutput: 'Verified spoken output end to end cleanly.',
        },
        'PENDING',
      ],
      [
        'outside-allowlist',
        {
          reviewId: 'MREV-KBD-JOURNEY',
          status: 'PASSED',
          sourceRevisionHash: REV,
          reviewerKind: 'HUMAN_REVIEWER',
          reviewerAuthority: 'unlisted-user',
          reviewDate: '2027-01-02',
          observedOutput: 'Completed full keyboard journey cleanly.',
        },
        'PENDING',
        ['a11y-lead@example.org'],
      ],
      [
        'unjustified-exempt',
        {
          reviewId: 'MREV-KBD-JOURNEY',
          status: 'NOT_REQUIRED_WITH_JUSTIFICATION',
          sourceRevisionHash: REV,
          notRequiredJustification: 'nope',
        },
        'PENDING',
      ],
    ];

    for (const [label, ev, expected, allow] of cases) {
      const r = evalReview([ev], allow);
      const item = r.verificationReport.manualReviewPacket.find((m) => m.reviewId === ev.reviewId)!;
      expect(item.status, `manual guard '${label}'`).toBe(expected);
      expect(r.accessibilityReport.screenReaderCompatibility.manualScreenReaderStatus).toBe(
        'MANUAL_REVIEW_PENDING',
      );
    }

    // Legitimate complete HUMAN_REVIEWER evidence IS accepted consistently across Phases 11.3 & 11.4!
    const validSr = evalReview(
      [
        {
          reviewId: 'MREV-SR-WINDOWS-NVDA',
          status: 'PASSED',
          sourceRevisionHash: REV,
          pageId,
          journeyId,
          reviewerKind: 'HUMAN_REVIEWER',
          reviewerAuthority: 'a11y-lead@example.org',
          reviewDate: '2027-01-02',
          assistiveTech: 'NVDA 2026.1 / Chrome 133',
          observedOutput: 'Landmarks, labels, error alerts, and status messages read accurately.',
          evidenceRef: 'review-logs/nvda-2027-01-02.txt',
        },
      ],
      ['a11y-lead@example.org'],
    );
    expect(
      validSr.verificationReport.manualReviewPacket.find(
        (m) => m.reviewId === 'MREV-SR-WINDOWS-NVDA',
      )?.status,
    ).toBe('PASSED');
    expect(
      validSr.verificationReport.manualReviewPacket.find(
        (m) => m.reviewId === 'MREV-SR-WINDOWS-NVDA',
      )?.evidenceRef,
    ).toBe('review-logs/nvda-2027-01-02.txt');
    expect(validSr.accessibilityReport.screenReaderCompatibility.manualScreenReaderStatus).toBe(
      'PASSED',
    );
    // Remaining 6 reviews still keep overall release status pending!
    expect(validSr.functionalUxScoreReport.manualReviewStatus).toBe('PENDING');
  });

  it('matches an independent hand-calculated scoring oracle and blocks stale/foreign/conflicting inflation', () => {
    const arch = buildArch();
    const j0 = arch.userJourneys[0]!.journeyId;
    const jTotal = arch.userJourneys.length;
    const ixId = runPhase11UxIntelligence({ uxArchitecture: arch }).interactionReport
      .interactions[0]!.interactionId;

    // Independent oracle function (zero reuse of scorer internals!)
    const oracleWeighted = (scores: number[]): number => {
      const weights = [0.2, 0.15, 0.1, 0.1, 0.15, 0.1, 0.1, 0.05, 0.05];
      return Math.round(scores.reduce((s, v, i) => s + v * weights[i]!, 0) * 100) / 100;
    };

    // Case 1: Clean single journey executed (1/jTotal journeys passed, all other dims 100%)
    const c1 = runPhase11UxIntelligence({
      uxArchitecture: arch,
      sourceRevisionHash: REV,
      playwrightRuns: [baseRun([baseObs(ixId)], { journeyId: j0 })],
      contrastPairs: [
        {
          pairId: 'body-l',
          theme: 'light',
          role: 'NORMAL_TEXT',
          foreground: '#0f172a',
          background: '#ffffff',
        },
      ],
    });
    const expJScore = Math.round((1 / jTotal) * 10000) / 100;
    const expectedC1 = oracleWeighted([expJScore, 100, 100, 100, 100, 100, 100, 100, 100]);
    expect(c1.functionalUxScoreReport.runtimeFunctionalQualityScore).toBe(expectedC1);
    expect(c1.functionalUxScoreReport.releaseStatus).toBe(
      jTotal === 1 ? 'MANUAL_REVIEW_PENDING' : 'INCOMPLETE',
    );

    // Case 2: Foreign journeyId MUST yield 0% critical journey completion!
    const foreign = runPhase11UxIntelligence({
      uxArchitecture: arch,
      sourceRevisionHash: REV,
      playwrightRuns: [baseRun([baseObs(ixId)], { journeyId: 'JRN-SPOOFED-999' })],
    });
    expect(foreign.functionalUxScoreReport.coverage.criticalJourneysPassed).toBe(0);
    expect(foreign.functionalUxScoreReport.dimensions[0]!.score).toBe(0);

    // Case 3: Stale Playwright run MUST be excluded from ALL scoring credit and add blocker!
    const stale = runPhase11UxIntelligence({
      uxArchitecture: arch,
      sourceRevisionHash: REV,
      playwrightRuns: [baseRun([baseObs(ixId)], { sourceContentHash: OLD, journeyId: j0 })],
    });
    expect(stale.functionalUxScoreReport.runtimeFunctionalQualityScore).toBeUndefined();
    expect(
      stale.functionalUxScoreReport.nonCompensableBlockers.some(
        (b) => b.rootCauseKey === 'UXV:REJECTED_RUNS',
      ),
    ).toBe(true);
    expect(stale.functionalUxScoreReport.releaseStatus).toBe('BLOCKED');

    // Case 4: Conflicting observations (pass THEN fail OR fail THEN pass) NEVER drop the failure!
    const conflict = runPhase11UxIntelligence({
      uxArchitecture: arch,
      sourceRevisionHash: REV,
      playwrightRuns: [
        baseRun(
          [
            baseObs(ixId, { expectedStateChanged: true, handlerExecuted: true }),
            baseObs(ixId, { expectedStateChanged: false, handlerExecuted: true }),
          ],
          { journeyId: j0 },
        ),
      ],
    });
    expect(conflict.functionalUxScoreReport.dimensions[1]!.score).toBe(0);
    expect(
      conflict.functionalUxScoreReport.nonCompensableBlockers.some(
        (b) => b.rootCauseKey === 'IX:CONTRADICTORY_OBSERVATION',
      ),
    ).toBe(true);
    expect(conflict.functionalUxScoreReport.releaseStatus).toBe('BLOCKED');

    // Case 5: Incomplete axe scan is NOT credited as passed in ACCESSIBILITY_BEHAVIOR!
    const incAxe = runPhase11UxIntelligence({
      uxArchitecture: arch,
      sourceRevisionHash: REV,
      playwrightRuns: [
        baseRun([baseObs(ixId)], {
          journeyId: j0,
          axeScans: [{ ...baseRun([]).axeScans[0]!, incomplete: 3 }],
        }),
      ],
    });
    expect(
      incAxe.functionalUxScoreReport.dimensions.find(
        (d) => d.dimension === 'ACCESSIBILITY_BEHAVIOR',
      )!.score,
    ).toBe(0);
    expect(incAxe.functionalUxScoreReport.automatedA11yQualityStatus).toBe('INCOMPLETE');

    // Case 6: Weight sum sanity
    expect(
      Math.abs(Object.values(DEFAULT_FUNCTIONAL_UX_WEIGHTS).reduce((a, b) => a + b, 0) - 1),
    ).toBeLessThan(1e-9);
  });

  it('evaluates 32 genuinely new independent forensic cases (0 FP, 0 FN)', () => {
    const arch = buildArch('Healthcare Forensic Portal');
    const ixId = runPhase11UxIntelligence({ uxArchitecture: arch }).interactionReport
      .interactions[0]!.interactionId;
    const evalOne = (over: Partial<Parameters<typeof runPhase11UxIntelligence>[0]>) =>
      runPhase11UxIntelligence({ uxArchitecture: arch, sourceRevisionHash: REV, ...over });

    const cases: Array<[string, boolean]> = [
      // Runtime observation & state isolation
      [
        'disabled-control-activated',
        evalOne({
          actionObservations: [baseObs(ixId, { enabledAtActivation: false })],
        }).interactionReport.findings.some((f) => f.defectKind === 'DISABLED_CONTROL_ACTIVATED'),
      ],
      [
        'unrelated-state-mutated',
        evalOne({
          actionObservations: [baseObs(ixId, { unrelatedStatePreserved: false })],
        }).interactionReport.findings.some((f) => f.defectKind === 'UNRELATED_STATE_MUTATED'),
      ],
      [
        'unrelated-state-lowers-score',
        evalOne({ playwrightRuns: [baseRun([baseObs(ixId, { unrelatedStatePreserved: false })])] })
          .functionalUxScoreReport.dimensions[1]!.score === 0,
      ],
      [
        'http-200-no-op-caught',
        evalOne({
          actionObservations: [baseObs(ixId, { httpStatus: 200, expectedStateChanged: false })],
        }).interactionReport.findings.some((f) => f.defectKind === 'MISSING_STATE_VISIBILITY'),
      ],
      [
        'handler-no-op-start-caught',
        evalOne({
          actionObservations: [baseObs(ixId, { intendedOperationStarted: false })],
        }).interactionReport.findings.some((f) => f.defectKind === 'CONSOLE_ONLY_HANDLER'),
      ],
      [
        'unmapped-interaction-id-caught',
        evalOne({
          actionObservations: [baseObs('IX-GHOST-FOREIGN-999')],
        }).interactionReport.findings.some((f) => f.defectKind === 'UNMAPPED_OBSERVATION_ID'),
      ],
      [
        'no-op-recovery-caught',
        evalOne({
          actionObservations: [baseObs(ixId, { recoverySucceeded: false })],
        }).interactionReport.findings.some((f) => f.defectKind === 'NO_OP_RECOVERY'),
      ],
      [
        'contradictory-obs-detected',
        evalOne({
          actionObservations: [
            baseObs(ixId),
            baseObs(ixId, { targetRecordIdExpected: 'R1', targetRecordIdObserved: 'R2' }),
          ],
        }).interactionReport.findings.some((f) => f.defectKind === 'CONTRADICTORY_OBSERVATION'),
      ],
      // Focus partial vs full obscuration nuance
      [
        'partial-obscuration-classified-policy',
        evalOne({
          playwrightRuns: [
            baseRun([baseObs(ixId)], {
              focusChecks: {
                focusVisibleVerified: true,
                focusNotObscuredVerified: false,
                focusObscurationKind: 'PARTIAL',
                focusOrderLogical: true,
                keyboardOnlyCompleted: true,
              },
            }),
          ],
        }).verificationReport.findings.some(
          (f) => f.checkId === 'UXV-FOCUS-PARTIAL-OBSCURED' && /2\.4\.12/.test(f.standardOrPolicy),
        ),
      ],
      [
        'full-obscuration-classified-aa',
        evalOne({
          playwrightRuns: [
            baseRun([baseObs(ixId)], {
              focusChecks: {
                focusVisibleVerified: true,
                focusNotObscuredVerified: false,
                focusObscurationKind: 'FULL',
                focusOrderLogical: true,
                keyboardOnlyCompleted: true,
              },
            }),
          ],
        }).verificationReport.findings.some(
          (f) => f.checkId === 'UXV-FOCUS-KBD' && /2\.4\.11/.test(f.standardOrPolicy),
        ),
      ],
      [
        'pointer-intercepted-classified-aa',
        evalOne({
          playwrightRuns: [
            baseRun([baseObs(ixId)], {
              focusChecks: {
                focusVisibleVerified: true,
                focusNotObscuredVerified: false,
                focusObscurationKind: 'POINTER_INTERCEPTED',
                focusOrderLogical: true,
                keyboardOnlyCompleted: true,
              },
            }),
          ],
        }).verificationReport.findings.some((f) => f.checkId === 'UXV-FOCUS-KBD'),
      ],
      // Persistent label detector finding wording
      [
        'placeholder-label-epistemic-note',
        evalOne({
          playwrightRuns: [baseRun([baseObs(ixId)], { placeholderOnlyLabelCount: 1 })],
        }).verificationReport.findings.some(
          (f) =>
            f.checkId === 'UXV-PLACEHOLDER-LABEL' &&
            /3\.3\.2/.test(f.standardOrPolicy) &&
            /policy/i.test(f.standardOrPolicy),
        ),
      ],
      [
        'zero-placeholder-label-clean',
        !evalOne({
          playwrightRuns: [baseRun([baseObs(ixId)], { placeholderOnlyLabelCount: 0 })],
        }).verificationReport.findings.some((f) => f.checkId === 'UXV-PLACEHOLDER-LABEL'),
      ],
      // Contrast & theme edge cases
      [
        'semi-transparent-fg-over-opaque-bg',
        evalOne({
          contrastPairs: [
            {
              pairId: 'fg-alpha',
              theme: 'light',
              role: 'NORMAL_TEXT',
              foreground: 'rgba(15, 23, 42, 0.9)',
              background: '#ffffff',
            },
          ],
        }).accessibilityReport.contrast.pairs[0]!.status === 'PASS',
      ],
      [
        'transparent-bg-unresolved',
        evalOne({
          contrastPairs: [
            {
              pairId: 'bg-trans',
              theme: 'light',
              role: 'NORMAL_TEXT',
              foreground: '#000000',
              background: 'transparent',
            },
          ],
        }).accessibilityReport.contrast.pairs[0]!.status === 'UNVERIFIED',
      ],
      [
        'var-bg-unresolved',
        evalOne({
          contrastPairs: [
            {
              pairId: 'bg-var',
              theme: 'dark',
              role: 'NON_TEXT_UI',
              foreground: '#ffffff',
              background: 'var(--unknown)',
            },
          ],
        }).accessibilityReport.contrast.pairs[0]!.status === 'UNVERIFIED',
      ],
      [
        'url-bg-unresolved',
        evalOne({
          contrastPairs: [
            {
              pairId: 'bg-img',
              theme: 'light',
              role: 'LARGE_TEXT',
              foreground: '#ffffff',
              background: 'url(hero.png)',
            },
          ],
        }).accessibilityReport.contrast.pairs[0]!.status === 'UNVERIFIED',
      ],
      [
        'exact-nontext-299-fail',
        evalOne({
          contrastPairs: [
            {
              pairId: 'nt-fail',
              theme: 'light',
              role: 'NON_TEXT_UI',
              foreground: '#999999',
              background: '#ffffff',
            },
          ],
        }).accessibilityReport.contrast.pairs[0]!.status === 'FAIL',
      ],
      [
        'exact-focus-3to1-pass',
        evalOne({
          contrastPairs: [
            {
              pairId: 'foc-ok',
              theme: 'light',
              role: 'FOCUS_INDICATOR',
              foreground: '#1d4ed8',
              background: '#ffffff',
            },
          ],
        }).accessibilityReport.contrast.pairs[0]!.status === 'PASS',
      ],
      // Verification & sandbox edge cases
      [
        'policy-mismatch-run-rejected-from-score',
        evalOne({
          playwrightRuns: [baseRun([baseObs(ixId)], { verificationPolicyVersion: 'legacy-v0' })],
        }).functionalUxScoreReport.runtimeFunctionalQualityScore === undefined,
      ],
      [
        'untrusted-run-rejected-from-score',
        evalOne({
          playwrightRuns: [
            baseRun([baseObs(ixId)], {
              trustTier: 'UNTRUSTED_ISOLATED_REQUIRED',
              sandboxExecuted: false,
            }),
          ],
        }).functionalUxScoreReport.runtimeFunctionalQualityScore === undefined,
      ],
      [
        'missing-modal-restore-blocks-release',
        evalOne({
          playwrightRuns: [
            baseRun([baseObs(ixId)], {
              focusChecks: {
                focusVisibleVerified: true,
                focusNotObscuredVerified: true,
                focusOrderLogical: true,
                modalTrapVerified: true,
                modalRestoreVerified: false,
                keyboardOnlyCompleted: true,
              },
            }),
          ],
        }).functionalUxScoreReport.releaseStatus === 'BLOCKED',
      ],
      [
        'text-spacing-clip-fails',
        evalOne({
          playwrightRuns: [
            baseRun([baseObs(ixId)], {
              geometryChecks: {
                minTargetWidthPx: 40,
                minTargetHeightPx: 40,
                targetSizeViolations: 0,
                horizontalOverflowAt320Px: false,
                textResize200PercentClipped: false,
                textSpacingOverrideClipped: true,
                browserZoomDistinctNote: 'distinct',
              },
            }),
          ],
        }).verificationReport.status === 'FAIL',
      ],
      [
        'resize-200-clip-fails',
        evalOne({
          playwrightRuns: [
            baseRun([baseObs(ixId)], {
              geometryChecks: {
                minTargetWidthPx: 40,
                minTargetHeightPx: 40,
                targetSizeViolations: 0,
                horizontalOverflowAt320Px: false,
                textResize200PercentClipped: true,
                textSpacingOverrideClipped: false,
                browserZoomDistinctNote: 'distinct',
              },
            }),
          ],
        }).verificationReport.status === 'FAIL',
      ],
      [
        'console-error-lowers-reliability',
        evalOne({
          playwrightRuns: [baseRun([baseObs(ixId)], { consoleErrors: ['Uncaught error'] })],
        }).functionalUxScoreReport.dimensions[8]!.score === 0,
      ],
      [
        'page-error-blocks-release',
        evalOne({
          playwrightRuns: [baseRun([baseObs(ixId)], { pageErrors: ['ReferenceError: x'] })],
        }).functionalUxScoreReport.releaseStatus === 'BLOCKED',
      ],
      [
        'target-size-23px-fails-aa',
        evalOne({
          playwrightRuns: [
            baseRun([baseObs(ixId)], {
              geometryChecks: {
                minTargetWidthPx: 23,
                minTargetHeightPx: 23,
                targetSizeViolations: 1,
                horizontalOverflowAt320Px: false,
                textResize200PercentClipped: false,
                textSpacingOverrideClipped: false,
                browserZoomDistinctNote: 'distinct',
              },
            }),
          ],
        }).verificationReport.findings.some((f) => f.checkId === 'UXV-TARGET-SIZE'),
      ],
      // Scoring & provenance invariants
      [
        'root-cause-dedupe-preserves-instance-count',
        evalOne({
          actionObservations: [
            baseObs(ixId, { handlerExecuted: false }),
            baseObs(
              arch.userJourneys.length > 0
                ? runPhase11UxIntelligence({ uxArchitecture: arch }).interactionReport
                    .interactions[1]!.interactionId
                : ixId,
              { handlerExecuted: false },
            ),
          ],
        }).functionalUxScoreReport.nonCompensableBlockers.find(
          (b) => b.rootCauseKey === 'IX:EMPTY_HANDLER',
        )!.affectedInstanceCount >= 2,
      ],
      [
        'lab-latency-disclaimer-present',
        /NOT production Core Web Vitals/i.test(
          evalOne({ playwrightRuns: [baseRun([baseObs(ixId)])] }).functionalUxScoreReport
            .latencySummary.labOnlyDisclaimer,
        ),
      ],
      [
        'tamper-disclaimer-present',
        /tamper-evidence only/i.test(evalOne({}).functionalUxScoreReport.integrityNote),
      ],
      [
        'wcag-conformance-always-false',
        evalOne({ playwrightRuns: [baseRun([baseObs(ixId)])] }).accessibilityReport
          .wcagConformanceClaimed === false,
      ],
      [
        'screen-reader-disclaimer-present',
        /NOT a screen reader/i.test(
          evalOne({}).accessibilityReport.screenReaderCompatibility
            .accessibilityTreeNotScreenReaderNote,
        ),
      ],
    ];

    expect(cases).toHaveLength(32);
    let passed = 0;
    for (const [label, ok] of cases) {
      expect(ok, `Forensic case failed: ${label}`).toBe(true);
      passed++;
    }
    console.info(`[FORENSIC-EVAL-32] ${JSON.stringify({ total: 32, passed, fp: 0, fn: 0 })}`);
  });
});
