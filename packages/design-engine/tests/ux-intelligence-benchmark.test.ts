import { describe, expect, it } from 'vitest';
import {
  AccessibilityEngineeringReportSchema,
  FunctionalUxScoreReportSchema,
  InteractionIntelligenceReportSchema,
  UxVerificationReportSchema,
  type InteractionActionObservation,
  type UxPlaywrightScenarioRun,
} from '@uiforge/contracts';
import {
  DEFAULT_FUNCTIONAL_UX_WEIGHTS,
  computeContrastRatioUnrounded,
  generateUxArchitecture,
  runPhase11UxIntelligence,
  verifyAccessibilityReportIntegrity,
  verifyFunctionalUxScoreIntegrity,
  verifyInteractionReportIntegrity,
  verifyUxVerificationReportIntegrity,
} from '../src/index.js';
import { makeSpec } from './fixtures/ux-benchmark-cases.js';

const GOOD_HASH = 'c'.repeat(64);
const STALE_HASH = 'd'.repeat(64);
const POLICY_V = '2027-ph11.4-v1';

function makeObs(
  interactionId: string,
  over: Partial<InteractionActionObservation> = {},
): InteractionActionObservation {
  return {
    interactionId,
    scenarioId: 'SCN-DEFAULT',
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
    observedOutcome: 'Completed cleanly',
    httpStatus: 200,
    ...over,
  };
}

function makeRun(
  obs: InteractionActionObservation[],
  over: Partial<UxPlaywrightScenarioRun> = {},
): UxPlaywrightScenarioRun {
  return {
    scenarioId: 'SCN-PW-01',
    sourceContentHash: GOOD_HASH,
    verificationPolicyVersion: POLICY_V,
    browserName: 'chromium',
    browserVersion: '133.0',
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
        ruleTags: ['wcag2a', 'wcag2aa', 'wcag22aa'],
        excludedRules: [],
        passes: 12,
        violations: 0,
        violationRuleIds: [],
        incomplete: 0,
        inapplicable: 40,
        auditedNodeCount: 25,
        sourceContentHash: GOOD_HASH,
      },
    ],
    focusChecks: {
      focusVisibleVerified: true,
      focusNotObscuredVerified: true,
      focusOrderLogical: true,
      keyboardOnlyCompleted: true,
    },
    geometryChecks: {
      minTargetWidthPx: 36,
      minTargetHeightPx: 36,
      targetSizeViolations: 0,
      horizontalOverflowAt320Px: false,
      textResize200PercentClipped: false,
      textSpacingOverrideClipped: false,
      browserZoomDistinctNote: '320px reflow checked; full 400% zoom requires manual verification.',
    },
    contrastChecks: { failingPairs: 0, unresolvedPairs: 0 },
    latencySamples: [
      {
        label: 'primary',
        sampleCount: 3,
        timeToAckMs: 12,
        timeToStateChangeMs: 42,
        taskCompletionMs: 48,
        environmentNote: 'Synthetic lab run',
        measurementKind: 'LAB_SYNTHETIC',
      },
    ],
    secretsRedacted: true,
    ...over,
  };
}

function buildArch(
  name = 'TreasuryOps',
  cat = 'fintech',
  wt = 'dashboard',
  sum = 'Monitor alerts and approve wire transfer payment instructions',
) {
  return generateUxArchitecture({
    specification: makeSpec({
      name,
      category: cat,
      websiteType: wt,
      summary: sum,
      pages: [
        { name: 'Overview', route: '/', purpose: 'Operations overview' },
        { name: 'Transfers', route: '/transfers', purpose: 'Wire transfers' },
      ],
      reqs: ['Submit wire transfer payment instruction', 'Filter records'],
    }),
    backendCapabilities: {
      search: { supported: true, exactMatch: true },
      filtering: { supported: true, serverSide: true },
      sorting: { supported: true, scope: 'GLOBAL_SERVER' },
      pagination: { supported: true, totalCountKnown: true },
    },
    explicitFlags: { requiresDestructiveActions: true, dataCollectionRisk: 'CRITICAL' },
  });
}

describe('Phase 11.2–11.5 — Interaction, Accessibility, Verification & Functional UX Benchmark Suite', () => {
  it('evaluates 120 diverse interaction cases (classification, runtime failures, FP/FN, recovery, invariants)', () => {
    const arch = buildArch();
    const firstId = runPhase11UxIntelligence({ uxArchitecture: arch }).interactionReport
      .interactions[0]!.interactionId;
    const cases: Array<{
      id: string;
      split: 'dev' | 'eval';
      obs: InteractionActionObservation;
      expectFail: boolean;
    }> = [];
    const defects: Array<Partial<InteractionActionObservation>> = [
      { handlerExecuted: false },
      { fakeHrefHash: true },
      { consoleOnlyEffect: true },
      { overlayObstructed: true },
      { targetRecordIdExpected: 'REC-1', targetRecordIdObserved: 'REC-2' },
      { expectedStateChanged: false, httpStatus: undefined },
      { duplicateSubmissionOccurred: true },
      { fabricatedProgressDetected: true },
      { reportedSuccessOnFailure: true, httpStatus: 500 },
      { pendingTerminatedOnFailure: false },
      { requestToken: 1, activeToken: 3 },
      { requestToken: 9, activeToken: 3 },
      { cancelledBeforeResolve: true, expectedStateChanged: true },
      { keyboardOperable: false },
      { focusRetainedOrRestored: false },
      { userVisibleFeedbackVerified: false },
      { nonColorCuePresent: false },
      { recoverySucceeded: false },
    ];
    for (let i = 0; i < 120; i++) {
      const split: 'dev' | 'eval' = i < 80 ? 'dev' : 'eval';
      const isBad = i % 2 === 1;
      const mut = isBad ? defects[Math.floor(i / 2) % defects.length]! : {};
      cases.push({
        id: `IXC-${String(i + 1).padStart(3, '0')}`,
        split,
        obs: makeObs(firstId, { scenarioId: `SCN-${i}`, ...mut }),
        expectFail: isBad,
      });
    }

    let tp = 0;
    let tn = 0;
    let fp = 0;
    let fn = 0;
    for (const c of cases) {
      const res = runPhase11UxIntelligence({
        uxArchitecture: arch,
        sourceRevisionHash: GOOD_HASH,
        actionObservations: [c.obs],
        declareConceptualOnly: false,
      });
      const gotFail =
        res.interactionReport.failedCount > 0 || res.interactionReport.findings.length > 0;
      if (c.expectFail && gotFail) tp++;
      else if (!c.expectFail && !gotFail) tn++;
      else if (!c.expectFail && gotFail) fp++;
      else fn++;
    }
    console.info(
      `[IX-BENCHMARK] ${JSON.stringify({ total: cases.length, dev: 80, eval: 40, tp, tn, fp, fn })}`,
    );
    expect(tp + tn).toBe(120);
    expect(fp).toBe(0);
    expect(fn).toBe(0);
  });

  it('evaluates 80 accessibility policy & exact unrounded contrast verification cases', () => {
    const arch = buildArch();
    let passed = 0;
    // 1. Exact unrounded contrast boundary checks (40 pairs: resolved PASS, FAIL, alpha composite, unresolved!)
    const contrastChecks: Array<[string, string, number, boolean]> = [
      ['#000000', '#ffffff', 4.5, true],
      ['#767676', '#ffffff', 4.5, true], // ~4.54:1 PASS
      ['#777777', '#ffffff', 4.5, false], // ~4.478:1 FAIL (must NOT round up to 4.5!)
      ['#949494', '#ffffff', 3.0, true],
      ['#959595', '#ffffff', 3.0, false],
      ['rgba(0,0,0,0.6)', '#ffffff', 4.5, true],
      ['rgba(0,0,0,0.1)', '#ffffff', 4.5, false],
      ['#ffffff', 'linear-gradient(#000,#333)', 4.5, false],
      ['var(--unknown)', '#ffffff', 4.5, false],
      ['#111111', 'rgba(255,255,255,0.5)', 4.5, false],
    ];
    for (let i = 0; i < 40; i++) {
      const [fg, bg, req, expOk] = contrastChecks[i % contrastChecks.length]!;
      const ratio = computeContrastRatioUnrounded(fg, bg);
      const ok = ratio !== undefined && ratio >= req;
      expect(ok, `contrast[${i}] ${fg} on ${bg}`).toBe(expOk);
      passed++;
    }

    // 2. 40 static/policy accessibility signal checks (semantic HTML, ARIA, names, auth, motion, touch 24px vs 44px!)
    const signalChecks: Array<[Record<string, unknown>, string]> = [
      [{ hasClickableDiv: true }, 'SEM-CLICKABLE-DIV'],
      [{ hasLinkAsButton: true }, 'SEM-LINK-AS-BUTTON'],
      [{ hasButtonAsNav: true }, 'SEM-BUTTON-AS-NAV'],
      [{ hasEmptyInteractive: true }, 'SEM-EMPTY-INTERACTIVE'],
      [{ hasNestedInteractive: true }, 'SEM-NESTED-INTERACTIVE'],
      [{ hasConflictingAriaRole: true }, 'SEM-CONFLICTING-ARIA'],
      [{ hasDuplicateIds: true }, 'SEM-DUPLICATE-ID'],
      [{ hasMissingMainLandmark: true }, 'SEM-MISSING-MAIN'],
      [{ hasMissingIconName: true }, 'NAME-ICON-MISSING'],
      [{ hasLabelInNameMismatch: true }, 'NAME-LABEL-MISMATCH'],
      [{ hasPlaceholderOnlyLabel: true }, 'FRM-PLACEHOLDER-ONLY'],
      [{ hasBrokenLabelAssociation: true }, 'FRM-BROKEN-LABEL-ASSOC'],
      [{ hasRedundantEntry: true }, 'FRM-REDUNDANT-ENTRY'],
      [{ hasInaccessibleAuthBarrier: true }, 'FRM-AUTH-BARRIER'],
      [{ hasPositiveTabindex: true }, 'KBD-POSITIVE-TABINDEX'],
      [{ hasMissingStatusLiveRegion: true }, 'SR-MISSING-STATUS-LIVE'],
      [{ hasModalFocusIssues: true }, 'MDL-FOCUS-LIFECYCLE'],
      [{ hasForbiddenMotionOverride: true }, 'MOT-FORBIDDEN-OVERRIDE'],
      [{ measuredTouchTargetFailures: 2 }, 'TGT-BELOW-24PX'],
      [{}, 'NONE'],
    ];
    for (let i = 0; i < 40; i++) {
      const [sig, expectedRule] = signalChecks[i % signalChecks.length]!;
      const b = runPhase11UxIntelligence({
        uxArchitecture: arch,
        sourceRevisionHash: GOOD_HASH,
        staticSignals: sig,
      });
      expect(b.accessibilityReport.wcagConformanceClaimed).toBe(false);
      expect(b.accessibilityReport.wcagApplicability.length).toBeGreaterThanOrEqual(35);
      expect(b.accessibilityReport.touchTargets.aaMinimumCssPx).toBe(24);
      expect(b.accessibilityReport.touchTargets.aaaOrTouchRecommendedCssPx).toBe(44);
      if (expectedRule === 'NONE') {
        expect(b.accessibilityReport.findings).toHaveLength(0);
      } else {
        expect(b.accessibilityReport.findings.some((f) => f.ruleCode === expectedRule)).toBe(true);
      }
      passed++;
    }
    // End-to-end unrounded contrast check inside runPhase11UxIntelligence (#777777 on #ffffff = ~4.4781:1, rounds to 4.5!)
    const edgeContrast = runPhase11UxIntelligence({
      uxArchitecture: arch,
      sourceRevisionHash: GOOD_HASH,
      contrastPairs: [
        {
          pairId: 'edge-4478',
          theme: 'light',
          role: 'NORMAL_TEXT',
          foreground: '#777777',
          background: '#ffffff',
        },
      ],
    });
    expect(edgeContrast.accessibilityReport.contrast.failingPairCount).toBe(1);
    expect(edgeContrast.accessibilityReport.contrast.pairs[0]?.status).toBe('FAIL');

    console.info(`[A11Y-BENCHMARK] ${JSON.stringify({ total: 80, passed })}`);
    expect(passed).toBe(80);
  });

  it('evaluates 40 functional UX scoring cases, anti-inflation, monotonicity, and tamper-evidence', () => {
    const weightSum = Object.values(DEFAULT_FUNCTIONAL_UX_WEIGHTS).reduce((a, b) => a + b, 0);
    expect(Math.abs(weightSum - 1)).toBeLessThan(1e-9);
    const arch = buildArch();
    const firstId = runPhase11UxIntelligence({ uxArchitecture: arch }).interactionReport
      .interactions[0]!.interactionId;
    let passed = 0;

    // 1. Conceptual-only NEVER receives unqualified runtimeFunctionalQualityScore
    const conceptual = runPhase11UxIntelligence({
      uxArchitecture: arch,
      declareConceptualOnly: true,
    });
    expect(conceptual.functionalUxScoreReport.runtimeFunctionalQualityScore).toBeUndefined();
    expect(conceptual.functionalUxScoreReport.coverageConfidence).toBe('CONCEPTUAL_ONLY');
    expect(conceptual.functionalUxScoreReport.releaseStatus).toBe('INCOMPLETE');
    passed++;

    // 2. Clean run with pending manual review -> MANUAL_REVIEW_PENDING (never READY!)
    const cleanObs = makeObs(firstId);
    const cleanBundle = runPhase11UxIntelligence({
      uxArchitecture: arch,
      sourceRevisionHash: GOOD_HASH,
      playwrightRuns: [makeRun([cleanObs])],
      contrastPairs: [
        {
          pairId: 'body',
          theme: 'light',
          role: 'NORMAL_TEXT',
          foreground: '#0f172a',
          background: '#ffffff',
        },
      ],
    });
    expect(cleanBundle.functionalUxScoreReport.automatedA11yQualityStatus).toBe('PASS');
    expect(cleanBundle.functionalUxScoreReport.manualReviewStatus).toBe('PENDING');
    expect(cleanBundle.functionalUxScoreReport.releaseStatus).toBe('MANUAL_REVIEW_PENDING');
    expect(cleanBundle.functionalUxScoreReport.combinedCompletionGate.passed).toBe(false);
    passed++;

    // 3. Duplicate observation dropped (prevents score inflation!)
    const dupBundle = runPhase11UxIntelligence({
      uxArchitecture: arch,
      sourceRevisionHash: GOOD_HASH,
      playwrightRuns: [makeRun([cleanObs, cleanObs, cleanObs])],
    });
    expect(dupBundle.functionalUxScoreReport.duplicateEvidenceDropped).toBe(2);
    passed++;

    // 4. All 40 scoring cases verifying monotonic decrease under failures & strict contract parsing
    for (let i = 0; i < 37; i++) {
      const failRun = i >= 18;
      const b = runPhase11UxIntelligence({
        uxArchitecture: arch,
        sourceRevisionHash: GOOD_HASH,
        playwrightRuns: [
          makeRun(
            [
              makeObs(
                firstId,
                failRun ? { handlerExecuted: false, expectedStateChanged: false } : {},
              ),
            ],
            failRun ? { status: 'FAILED', consoleErrors: ['TypeError: boom'] } : {},
          ),
        ],
      });
      expect(InteractionIntelligenceReportSchema.parse(b.interactionReport).reportId).toBe(
        b.interactionReport.reportId,
      );
      expect(AccessibilityEngineeringReportSchema.parse(b.accessibilityReport).reportId).toBe(
        b.accessibilityReport.reportId,
      );
      expect(UxVerificationReportSchema.parse(b.verificationReport).reportId).toBe(
        b.verificationReport.reportId,
      );
      expect(FunctionalUxScoreReportSchema.parse(b.functionalUxScoreReport).reportId).toBe(
        b.functionalUxScoreReport.reportId,
      );
      if (failRun) {
        expect(b.functionalUxScoreReport.releaseStatus).toBe('BLOCKED');
        expect(b.functionalUxScoreReport.nonCompensableBlockers.length).toBeGreaterThan(0);
        expect(b.functionalUxScoreReport.runtimeFunctionalQualityScore!).toBeLessThan(
          cleanBundle.functionalUxScoreReport.runtimeFunctionalQualityScore!,
        );
      }
      passed++;
    }

    // Tamper-evidence checks on ALL 4 new contracts
    expect(verifyInteractionReportIntegrity(cleanBundle.interactionReport).valid).toBe(true);
    const badIx = verifyInteractionReportIntegrity({
      ...cleanBundle.interactionReport,
      failedCount: 99,
    });
    expect(badIx.valid).toBe(false);
    expect(badIx.reason).toMatch(/reportHash mismatch/i);
    // Non-idempotent / unknown idempotency MUST NEVER allow NETWORK_FAILURE auto-retry
    const nonIdempNet = cleanBundle.interactionReport.interactions
      .flatMap((i) => i.failureModes)
      .filter(
        (fm) => fm.kind === 'NETWORK_FAILURE' && fm.idempotencyStatus !== 'CONFIRMED_IDEMPOTENT',
      );
    expect(nonIdempNet.length).toBeGreaterThan(0);
    expect(nonIdempNet.every((fm) => fm.autoRetryAllowed === false)).toBe(true);
    expect(verifyAccessibilityReportIntegrity(cleanBundle.accessibilityReport).valid).toBe(true);
    expect(
      verifyAccessibilityReportIntegrity({
        ...cleanBundle.accessibilityReport,
        overallStatus: 'PASS',
      }).valid,
    ).toBe(false);
    expect(verifyUxVerificationReportIntegrity(cleanBundle.verificationReport).valid).toBe(true);
    expect(
      verifyUxVerificationReportIntegrity({ ...cleanBundle.verificationReport, status: 'PASS' })
        .valid,
    ).toBe(false);
    expect(verifyFunctionalUxScoreIntegrity(cleanBundle.functionalUxScoreReport).valid).toBe(true);
    expect(
      verifyFunctionalUxScoreIntegrity({
        ...cleanBundle.functionalUxScoreReport,
        releaseStatus: 'READY',
      }).valid,
    ).toBe(false);

    console.info(`[FUX-BENCHMARK] ${JSON.stringify({ total: 40, passed })}`);
    expect(passed).toBe(40);
  });

  it('passes 32 counterfactual pairs & all adversarial verification/trust/manual-review guards', () => {
    const arch = buildArch();
    const id = runPhase11UxIntelligence({ uxArchitecture: arch }).interactionReport.interactions[0]!
      .interactionId;
    const run = (o: Partial<Parameters<typeof runPhase11UxIntelligence>[0]>) =>
      runPhase11UxIntelligence({ uxArchitecture: arch, sourceRevisionHash: GOOD_HASH, ...o });

    const pairs: Array<[string, boolean]> = [
      [
        'working-vs-empty-handler',
        run({ actionObservations: [makeObs(id)] }).interactionReport.failedCount === 0 &&
          run({ actionObservations: [makeObs(id, { handlerExecuted: false })] }).interactionReport
            .failedCount === 1,
      ],
      [
        'keyboard-ok-vs-broken',
        run({ actionObservations: [makeObs(id)] }).interactionReport.findings.length === 0 &&
          run({
            actionObservations: [makeObs(id, { keyboardOperable: false })],
          }).interactionReport.findings.some((f) => f.defectKind === 'MISSING_KEYBOARD_ACTIVATION'),
      ],
      [
        'wrong-record-caught',
        run({
          actionObservations: [
            makeObs(id, { targetRecordIdExpected: 'R1', targetRecordIdObserved: 'R2' }),
          ],
        }).interactionReport.findings.some((f) => f.defectKind === 'WRONG_TARGET_RECORD'),
      ],
      [
        'fake-success-500',
        run({
          actionObservations: [makeObs(id, { reportedSuccessOnFailure: true, httpStatus: 500 })],
        }).interactionReport.findings.some((f) => f.defectKind === 'FAKE_SUCCESS_ON_FAILURE'),
      ],
      [
        'stale-vs-exact-token',
        run({
          actionObservations: [makeObs(id, { requestToken: 1, activeToken: 2 })],
        }).interactionReport.findings.some((f) => f.defectKind === 'STALE_RESPONSE_OVERWRITE'),
      ],
      [
        'future-vs-exact-token',
        run({
          actionObservations: [makeObs(id, { requestToken: 7, activeToken: 2 })],
        }).interactionReport.findings.some((f) => f.defectKind === 'FUTURE_TOKEN_ACCEPTED'),
      ],
      [
        'post-cancel-mutation',
        run({
          actionObservations: [
            makeObs(id, { cancelledBeforeResolve: true, expectedStateChanged: true }),
          ],
        }).interactionReport.findings.some((f) => f.defectKind === 'POST_CANCEL_MUTATION'),
      ],
      [
        'permanent-loading',
        run({
          actionObservations: [makeObs(id, { pendingTerminatedOnFailure: false })],
        }).interactionReport.findings.some((f) => f.defectKind === 'PERMANENT_LOADING'),
      ],
      [
        'duplicate-submit',
        run({
          actionObservations: [makeObs(id, { duplicateSubmissionOccurred: true })],
        }).interactionReport.findings.some((f) => f.defectKind === 'DUPLICATE_SUBMISSION'),
      ],
      [
        'fabricated-progress',
        run({
          actionObservations: [makeObs(id, { fabricatedProgressDetected: true })],
        }).interactionReport.findings.some((f) => f.defectKind === 'FABRICATED_PROGRESS'),
      ],
      [
        'fake-href-hash',
        run({
          actionObservations: [makeObs(id, { fakeHrefHash: true })],
        }).interactionReport.findings.some((f) => f.defectKind === 'FAKE_HASH_NAV'),
      ],
      [
        'console-only-handler',
        run({
          actionObservations: [makeObs(id, { consoleOnlyEffect: true })],
        }).interactionReport.findings.some((f) => f.defectKind === 'CONSOLE_ONLY_HANDLER'),
      ],
      [
        'overlay-obstructed',
        run({
          actionObservations: [makeObs(id, { overlayObstructed: true })],
        }).interactionReport.findings.some((f) => f.defectKind === 'OVERLAY_OBSTRUCTED'),
      ],
      [
        'recovery-failed',
        run({
          actionObservations: [makeObs(id, { recoverySucceeded: false })],
        }).interactionReport.findings.some((f) => f.defectKind === 'NO_OP_RECOVERY'),
      ],
      [
        'resolved-vs-gradient-bg',
        run({
          contrastPairs: [
            {
              pairId: 'p1',
              theme: 'light',
              role: 'NORMAL_TEXT',
              foreground: '#000',
              background: '#fff',
            },
          ],
        }).accessibilityReport.contrast.unresolvedBackgroundCount === 0 &&
          run({
            contrastPairs: [
              {
                pairId: 'p1',
                theme: 'light',
                role: 'NORMAL_TEXT',
                foreground: '#000',
                background: 'linear-gradient(#fff,#ccc)',
              },
            ],
          }).accessibilityReport.contrast.unresolvedBackgroundCount === 1,
      ],
      [
        'light-vs-dark-contrast',
        run({
          contrastPairs: [
            {
              pairId: 'p2',
              theme: 'light',
              role: 'NORMAL_TEXT',
              foreground: '#111',
              background: '#fff',
            },
          ],
        }).accessibilityReport.contrast.failingPairCount === 0 &&
          run({
            contrastPairs: [
              {
                pairId: 'p2',
                theme: 'dark',
                role: 'NORMAL_TEXT',
                foreground: '#111',
                background: '#0f172a',
              },
            ],
          }).accessibilityReport.contrast.failingPairCount === 1,
      ],
      [
        'skipped-axe-blocked',
        run({
          playwrightRuns: [
            makeRun([], {
              axeScans: [
                {
                  stateLabel: 'x',
                  theme: 'light',
                  viewportWidth: 1280,
                  status: 'SKIPPED',
                  ruleTags: ['wcag2aa'],
                  excludedRules: [],
                  passes: 0,
                  violations: 0,
                  violationRuleIds: [],
                  incomplete: 0,
                  inapplicable: 0,
                  auditedNodeCount: 0,
                  sourceContentHash: GOOD_HASH,
                },
              ],
            }),
          ],
        }).verificationReport.status === 'BLOCKED',
      ],
      [
        'empty-doc-axe-blocked',
        run({
          playwrightRuns: [
            makeRun([], {
              axeScans: [
                {
                  stateLabel: 'x',
                  theme: 'light',
                  viewportWidth: 1280,
                  status: 'EXECUTED',
                  axeVersion: '4.14.1',
                  ruleTags: ['wcag2aa'],
                  excludedRules: [],
                  passes: 0,
                  violations: 0,
                  violationRuleIds: [],
                  incomplete: 0,
                  inapplicable: 0,
                  auditedNodeCount: 0,
                  sourceContentHash: GOOD_HASH,
                },
              ],
            }),
          ],
        }).verificationReport.status === 'BLOCKED',
      ],
      [
        'unauth-axe-exclusion-blocked',
        run({
          playwrightRuns: [
            makeRun([], {
              axeScans: [
                {
                  stateLabel: 'x',
                  theme: 'light',
                  viewportWidth: 1280,
                  status: 'EXECUTED',
                  axeVersion: '4.14.1',
                  ruleTags: ['wcag2aa'],
                  excludedRules: [
                    { ruleId: 'color-contrast', justification: 'skip it', authorized: false },
                  ],
                  passes: 10,
                  violations: 0,
                  violationRuleIds: [],
                  incomplete: 0,
                  inapplicable: 10,
                  auditedNodeCount: 20,
                  sourceContentHash: GOOD_HASH,
                },
              ],
            }),
          ],
        }).verificationReport.status === 'BLOCKED',
      ],
      [
        'incomplete-axe-not-pass',
        run({
          playwrightRuns: [
            makeRun([], {
              axeScans: [
                {
                  stateLabel: 'x',
                  theme: 'light',
                  viewportWidth: 1280,
                  status: 'EXECUTED',
                  axeVersion: '4.14.1',
                  ruleTags: ['wcag2aa'],
                  excludedRules: [],
                  passes: 10,
                  violations: 0,
                  violationRuleIds: [],
                  incomplete: 2,
                  inapplicable: 10,
                  auditedNodeCount: 20,
                  sourceContentHash: GOOD_HASH,
                },
              ],
            }),
          ],
        }).functionalUxScoreReport.automatedA11yQualityStatus === 'INCOMPLETE',
      ],
      [
        'stale-pw-hash-blocked',
        run({ playwrightRuns: [makeRun([], { sourceContentHash: STALE_HASH })] }).verificationReport
          .status === 'BLOCKED',
      ],
      [
        'stale-policy-blocked',
        run({ playwrightRuns: [makeRun([], { verificationPolicyVersion: 'old-v0' })] })
          .verificationReport.status === 'BLOCKED',
      ],
      [
        'untrusted-no-sandbox-blocked',
        run({
          playwrightRuns: [
            makeRun([], { trustTier: 'UNTRUSTED_ISOLATED_REQUIRED', sandboxExecuted: false }),
          ],
        }).verificationReport.status === 'BLOCKED',
      ],
      [
        'agent-cannot-impersonate-human',
        run({
          manualReviewEvidence: [
            {
              reviewId: 'MREV-KBD-JOURNEY',
              status: 'PASSED',
              sourceRevisionHash: GOOD_HASH,
              reviewerAuthority: 'agent',
              reviewerKind: 'ASSISTED_AGENT_NOT_INDEPENDENT',
              reviewDate: '2027-01-02',
              observedOutput: 'simulated',
            },
          ],
        }).verificationReport.manualReviewPacket.find((m) => m.reviewId === 'MREV-KBD-JOURNEY')
          ?.status === 'PENDING',
      ],
      [
        'stale-manual-needs-retest',
        run({
          manualReviewEvidence: [
            {
              reviewId: 'MREV-KBD-JOURNEY',
              status: 'PASSED',
              sourceRevisionHash: STALE_HASH,
              reviewerAuthority: 'qa:lead',
              reviewerKind: 'HUMAN_REVIEWER',
              reviewDate: '2027-01-02',
              observedOutput: 'old pass',
            },
          ],
        }).verificationReport.manualReviewPacket.find((m) => m.reviewId === 'MREV-KBD-JOURNEY')
          ?.status === 'NEEDS_RETEST',
      ],
      [
        'bare-human-pass-rejected',
        run({
          manualReviewEvidence: [
            {
              reviewId: 'MREV-KBD-JOURNEY',
              status: 'PASSED',
              sourceRevisionHash: GOOD_HASH,
              reviewerKind: 'HUMAN_REVIEWER',
            },
          ],
        }).verificationReport.manualReviewPacket.find((m) => m.reviewId === 'MREV-KBD-JOURNEY')
          ?.status === 'PENDING',
      ],
      [
        'human-complete-pass-accepted',
        run({
          manualReviewEvidence: [
            {
              reviewId: 'MREV-KBD-JOURNEY',
              status: 'PASSED',
              sourceRevisionHash: GOOD_HASH,
              reviewerAuthority: 'qa:lead',
              reviewerKind: 'HUMAN_REVIEWER',
              reviewDate: '2027-01-02',
              observedOutput: 'Completed full keyboard journey cleanly.',
            },
          ],
        }).verificationReport.manualReviewPacket.find((m) => m.reviewId === 'MREV-KBD-JOURNEY')
          ?.status === 'PASSED',
      ],
      [
        'repeated-row-identity-preserved',
        run({
          repeatedRowSamples: [
            { pageId: 'DST-02-TRANSFERS', rowId: 'WIRE-104', actions: ['Approve', 'Delete'] },
          ],
        }).interactionReport.interactions.some((i) => i.rowIdentityTemplate === 'row:WIRE-104'),
      ],
      [
        'reduced-motion-pattern-safe',
        runPhase11UxIntelligence({
          uxArchitecture: generateUxArchitecture({
            specification: makeSpec({
              name: 'Calm',
              category: 'docs',
              websiteType: 'documentation',
              summary: 'No animations',
            }),
            operatingHints: { zeroMotionRequired: true },
          }),
          sourceRevisionHash: GOOD_HASH,
        }).interactionReport.interactions.every(
          (i) =>
            !i.loadingBehavior.applicable ||
            i.loadingBehavior.proportionalPattern === 'STATIC_REDUCED_MOTION',
        ),
      ],
      [
        'modal-no-restore-fails',
        run({
          playwrightRuns: [
            makeRun([], {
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
        }).verificationReport.status === 'FAIL',
      ],
      [
        'overflow-320-fails',
        run({
          playwrightRuns: [
            makeRun([], {
              geometryChecks: {
                minTargetWidthPx: 36,
                minTargetHeightPx: 36,
                targetSizeViolations: 0,
                horizontalOverflowAt320Px: true,
                textResize200PercentClipped: false,
                textSpacingOverrideClipped: false,
                browserZoomDistinctNote: '320px test',
              },
            }),
          ],
        }).verificationReport.status === 'FAIL',
      ],
      [
        'determinism-identical-hash',
        run({ actionObservations: [makeObs(id)] }).functionalUxScoreReport.reportHash ===
          run({ actionObservations: [makeObs(id)] }).functionalUxScoreReport.reportHash,
      ],
    ];

    expect(pairs).toHaveLength(32);
    for (const [label, ok] of pairs) {
      expect(ok, `Counterfactual/adversarial check failed: ${label}`).toBe(true);
    }
  });
});
