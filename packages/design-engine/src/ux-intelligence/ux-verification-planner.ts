import {
  UxPlaywrightScenarioRunSchema,
  UxVerificationReportSchema,
  type AccessibilityEngineeringReport,
  type InteractionIntelligenceReport,
  type UxManualReviewItem,
  type UxPlaywrightScenarioRun,
  type UxVerificationFinding,
  type UxVerificationLayer,
  type UxVerificationReport,
  type UxVerificationTargetId,
} from '@uiforge/contracts';
import { deepFreeze } from '../design-context/shared.js';
import { uxSha256 } from '../ux-architecture/normalizer.js';
import {
  UX_INTELLIGENCE_ENGINE_VERSION,
  UX_VERIFICATION_POLICY_VERSION,
  clampStr,
  shortHashId,
  type Phase11PipelineInput,
} from './types.js';

function buildManualReviewPacket(
  input: Phase11PipelineInput,
  sourceRevisionHash: string,
): UxManualReviewItem[] {
  const arch = input.uxArchitecture;
  const pageId = arch.informationArchitecture.destinations[0]?.id ?? 'DST-HOME';
  const journeyId = arch.userJourneys[0]?.journeyId;
  const evidenceMap = new Map((input.manualReviewEvidence ?? []).map((e) => [e.reviewId, e]));

  const mk = (
    reviewId: string,
    targetId: UxVerificationTargetId,
    category: UxManualReviewItem['category'],
    requiredEnvironment: string,
    steps: string[],
    expectedOutcome: string,
    observationsToRecord: string[],
    passCondition: string,
    failCondition: string,
    standardRefs: string[],
    requiredEvidence: string[],
    assistiveTech?: string,
  ): UxManualReviewItem => {
    const supplied = evidenceMap.get(reviewId);
    let status: UxManualReviewItem['status'] = 'PENDING';
    let reviewerAuthority: string | undefined;
    let reviewerKind: UxManualReviewItem['reviewerKind'];
    let reviewDate: string | undefined;
    let observedOutput: string | undefined;
    let notRequiredJustification: string | undefined;

    if (supplied) {
      const fakeReviewerRe =
        /^(agent|ai|bot|llm|claude|gpt|gemini|automated|simulated|self|test|fake|none|unknown|todo|n\/a)$/i;
      const isoDateRe =
        /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2}))?$/;
      const authList = input.authorizedReviewers;
      const requiresAt = category === 'SCREEN_READER' || category === 'DYNAMIC_ANNOUNCEMENTS';
      // Strictly reject stale revision, agent-impersonating-human, bad date, wrong scope, fake names, or incomplete evidence!
      if (supplied.sourceRevisionHash !== sourceRevisionHash) {
        status = 'NEEDS_RETEST';
        observedOutput = `STALE_EVIDENCE: supplied hash '${supplied.sourceRevisionHash.slice(0, 12)}' !== current '${sourceRevisionHash.slice(0, 12)}'.`;
      } else if (supplied.pageId !== undefined && supplied.pageId !== pageId) {
        status = 'NEEDS_RETEST';
        observedOutput = `WRONG_SCOPE: supplied pageId '${supplied.pageId}' !== expected '${pageId}'.`;
      } else if (
        supplied.journeyId !== undefined &&
        journeyId !== undefined &&
        supplied.journeyId !== journeyId
      ) {
        status = 'NEEDS_RETEST';
        observedOutput = `WRONG_SCOPE: supplied journeyId '${supplied.journeyId}' !== expected '${journeyId}'.`;
      } else if (supplied.status === 'PASSED' && supplied.reviewerKind !== 'HUMAN_REVIEWER') {
        status = 'PENDING';
        observedOutput =
          'REJECTED_NON_HUMAN_PASS: automated/agent checks cannot impersonate independent human review.';
      } else if (
        supplied.status === 'PASSED' &&
        (!supplied.reviewerAuthority ||
          !supplied.reviewDate ||
          !supplied.observedOutput ||
          supplied.observedOutput.trim().length < 12)
      ) {
        status = 'PENDING';
        observedOutput =
          'REJECTED_INCOMPLETE_PASS: human PASSED requires reviewerAuthority, ISO reviewDate, and observedOutput (>= 12 chars).';
      } else if (
        supplied.status === 'PASSED' &&
        (fakeReviewerRe.test(supplied.reviewerAuthority!.trim()) ||
          /\b(ai-agent|automated-pass|simulated|bot)\b/i.test(supplied.reviewerAuthority!))
      ) {
        status = 'PENDING';
        observedOutput = `REJECTED_SUSPECT_REVIEWER: '${supplied.reviewerAuthority}' is not an acceptable human reviewer identifier.`;
      } else if (supplied.status === 'PASSED' && !isoDateRe.test(supplied.reviewDate!.trim())) {
        status = 'PENDING';
        observedOutput = `REJECTED_INVALID_DATE: reviewDate '${supplied.reviewDate}' must be ISO YYYY-MM-DD.`;
      } else if (
        supplied.status === 'PASSED' &&
        authList &&
        authList.length > 0 &&
        !authList.includes(supplied.reviewerAuthority!.trim())
      ) {
        status = 'PENDING';
        observedOutput = `REJECTED_UNAUTHORIZED_REVIEWER: '${supplied.reviewerAuthority}' is not in authorizedReviewers allowlist.`;
      } else if (
        supplied.status === 'PASSED' &&
        requiresAt &&
        (!supplied.assistiveTech ||
          !/nvda|jaws|voiceover|talkback|orca|narrator/i.test(supplied.assistiveTech))
      ) {
        status = 'PENDING';
        observedOutput =
          'REJECTED_MISSING_AT_ENV: screen-reader/announcement PASSED requires actual assistiveTech (NVDA/JAWS/VoiceOver/TalkBack/Orca/Narrator).';
      } else if (
        supplied.status === 'NOT_REQUIRED_WITH_JUSTIFICATION' &&
        (!supplied.notRequiredJustification || supplied.notRequiredJustification.trim().length < 12)
      ) {
        status = 'PENDING';
        observedOutput =
          'REJECTED_UNJUSTIFIED_EXEMPTION: NOT_REQUIRED_WITH_JUSTIFICATION requires explicit rationale (>= 12 chars).';
      } else {
        status = supplied.status;
        reviewerAuthority = supplied.reviewerAuthority;
        reviewerKind = supplied.reviewerKind;
        reviewDate = supplied.reviewDate;
        observedOutput = supplied.observedOutput;
        notRequiredJustification = supplied.notRequiredJustification;
      }
    }

    return {
      reviewId,
      targetId,
      category,
      pageId,
      ...(journeyId ? { journeyId } : {}),
      requiredEnvironment,
      ...(assistiveTech ? { assistiveTech } : {}),
      startingState: 'Initial rendered application view with deterministic test data loaded.',
      steps,
      expectedOutcome,
      observationsToRecord,
      passCondition,
      failCondition,
      standardRefs,
      requiredEvidence,
      sourceRevisionHash,
      ...(reviewerAuthority ? { reviewerAuthority } : {}),
      ...(reviewerKind ? { reviewerKind } : {}),
      ...(reviewDate ? { reviewDate } : {}),
      ...(observedOutput ? { observedOutput: clampStr(observedOutput, 590) } : {}),
      ...(supplied?.evidenceRef ? { evidenceRef: supplied.evidenceRef } : {}),
      status,
      ...(notRequiredJustification ? { notRequiredJustification } : {}),
    };
  };

  return [
    mk(
      'MREV-KBD-JOURNEY',
      'PH11.4-03',
      'KEYBOARD_JOURNEY',
      'Desktop Chromium / Firefox / Safari — mouse unplugged',
      [
        'Enter primary page via keyboard and traverse navigation with Tab/Shift+Tab.',
        'Operate primary task, open any menu/dialog, trigger a controlled validation error, recover, and complete.',
        'Navigate back or close overlays via Escape without touching the pointer.',
      ],
      'Complete critical journey end-to-end with clear focus visibility and zero traps.',
      [
        'Unexpected focus jumps',
        'Invisible/obscured focus',
        'Unreachable controls',
        'Trap locations',
      ],
      '100% of critical journey steps completed via keyboard with logical focus.',
      'Any trap, lost focus blocking completion, or pointer-only control.',
      ['WCAG 2.2 SC 2.1.1', 'SC 2.1.2', 'SC 2.4.7', 'SC 2.4.11'],
      ['Screen recording or reviewer log', 'OS/browser version'],
    ),
    mk(
      'MREV-SR-WINDOWS-NVDA',
      'PH11.4-04',
      'SCREEN_READER',
      'Windows 11 + NVDA (latest) + Chrome/Firefox',
      [
        'Navigate by landmarks, headings, and interactive controls.',
        'Complete primary action, trigger validation error, and inspect dynamic status update.',
      ],
      'Roles, names, instructions, errors, and state changes spoken accurately without flooding.',
      ['Exact spoken output', 'Duplicate/noisy announcements', 'Missing state announcements'],
      'All controls and outcomes understandable via speech without visual sight.',
      'Missing names, unannounced errors/states, or misleading roles.',
      ['WCAG 2.2 SC 4.1.2', 'SC 4.1.3', 'SC 1.3.1'],
      ['NVDA Speech Viewer transcript', 'Browser + NVDA versions'],
      'NVDA (Windows)',
    ),
    mk(
      'MREV-SR-VOICEOVER',
      'PH11.4-04',
      'SCREEN_READER',
      'macOS + Safari VoiceOver (or iOS VoiceOver where mobile scope applies)',
      [
        'Swipe/VO-arrow through landmarks, forms, dialogs, and dynamic regions.',
        'Dismiss modal/drawer and verify spoken focus restoration.',
      ],
      'Coherent rotor navigation and accurate announcements matching visible UI.',
      ['Spoken rotor items', 'Focus return target', 'Dialog confinement'],
      'Task completes accurately in VoiceOver with logical navigation.',
      'Skipped content, wrong spoken state, or broken modal announcement.',
      ['WCAG 2.2 SC 4.1.2', 'SC 4.1.3'],
      ['VoiceOver caption log', 'OS/Safari versions'],
      'VoiceOver (macOS/iOS)',
    ),
    mk(
      'MREV-FOCUS-ORDER',
      'PH11.4-05',
      'FOCUS_ORDER',
      'Desktop 1280px & Mobile 390px viewports',
      [
        'Tab through desktop navigation, forms, dynamic lists, and modal overlays.',
        'Repeat at narrow mobile viewport and after opening responsive drawer.',
      ],
      'Focus sequence matches visual/task reading order cleanly across viewports.',
      ['Any out-of-order jumps', 'Focus loss after dynamic item removal'],
      'Meaningful, predictable focus order on both desktop and mobile.',
      'Confusing backtracking or focus reset to document body unexpectedly.',
      ['WCAG 2.2 SC 2.4.3'],
      ['Focus-order trace notes'],
    ),
    mk(
      'MREV-FORM-USABILITY',
      'PH11.4-06',
      'FORM_USABILITY',
      'Representative target user / UX reviewer session',
      [
        'Read labels and instructions prior to entry; attempt invalid submit.',
        'Observe error clarity, preserved values, cancel behavior, and confirmation clarity.',
      ],
      'Requested inputs are understandable, optional/required clear, and recovery unambiguous.',
      ['Ambiguous labels', 'Lost valid entries', 'Unnecessary repeated fields'],
      'Reviewer confirms clear comprehension and smooth error recovery.',
      'Confusing labels, lost user input, or missing recovery explanation.',
      ['WCAG 2.2 SC 3.3.1', 'SC 3.3.2', 'SC 3.3.3', 'SC 3.3.7'],
      ['Annotated form review notes'],
    ),
    mk(
      'MREV-LIVE-ANNOUNCE',
      'PH11.4-07',
      'DYNAMIC_ANNOUNCEMENTS',
      'Active screen reader (NVDA/VoiceOver/TalkBack)',
      [
        'Trigger search update, async loading completion, validation error, and success toast.',
        'Observe announcement timing, politeness, and repetition.',
      ],
      'Meaningful updates announced once at appropriate politeness without interrupting typing.',
      ['Timing delay', 'Interruptions', 'Double announcements'],
      'Announcements match actual changes without flooding.',
      'Silent critical failure or assertive flooding on minor updates.',
      ['WCAG 2.2 SC 4.1.3'],
      ['Screen reader transcript snippet'],
      'NVDA/VoiceOver/TalkBack',
    ),
    mk(
      'MREV-ZOOM-REFLOW',
      'PH11.4-08',
      'ZOOM_REFLOW_SPACING',
      'Desktop browser at 200% text resize, 400% browser zoom (~320px), and text-spacing bookmarklet',
      [
        'Test 200% text resize separately from 320px viewport reflow and 400% browser zoom.',
        'Apply WCAG 1.4.12 text spacing overrides (line-height 1.5, letter-spacing 0.12em, word-spacing 0.16em, paragraph 2em).',
        'Verify RTL/localized expansion where applicable.',
      ],
      'Zero clipped text, zero hidden critical controls, zero unexpected 2D scroll outside genuine data tables/maps.',
      ['Clipped buttons', 'Overlapping labels', 'Lost navigation items'],
      'All content and controls remain usable across all four distinct checks.',
      'Clipped text, hidden actions, or unusable dialogs.',
      ['WCAG 2.2 SC 1.4.4', 'SC 1.4.10', 'SC 1.4.12'],
      ['Screenshots at 200%, 400%, and text-spacing override'],
    ),
  ];
}

export function buildUxVerificationReport(
  input: Phase11PipelineInput,
  interactionReport: InteractionIntelligenceReport,
  accessibilityReport: AccessibilityEngineeringReport,
): UxVerificationReport {
  const arch = input.uxArchitecture;
  const sourceRevisionHash = input.sourceRevisionHash ?? arch.architectureHash;
  const policyVersion = input.verificationPolicyVersion ?? UX_VERIFICATION_POLICY_VERSION;
  const findings: UxVerificationFinding[] = [];
  const pushF = (
    layer: UxVerificationLayer,
    checkId: string,
    standardOrPolicy: string,
    subject: string,
    env: string,
    expected: string,
    observed: string,
    result: UxVerificationFinding['result'],
    severity: UxVerificationFinding['severity'],
    remediation: string,
    limitation?: string,
  ) => {
    findings.push({
      findingId: shortHashId('UXVF', `${layer}:${checkId}:${subject}:${observed}`),
      layer,
      checkId,
      standardOrPolicy,
      sourceRevisionHash,
      subject: clampStr(subject, 118),
      environment: clampStr(env, 118),
      expected: clampStr(expected, 255),
      observed: clampStr(observed, 255),
      result,
      severity,
      reproductionSteps: [`Inspect '${subject}' under '${env}'.`],
      ...(limitation ? { limitation: clampStr(limitation, 255) } : {}),
      remediation: clampStr(remediation, 255),
    });
  };

  // Validate supplied Playwright + axe runs strictly
  const validatedRuns: UxPlaywrightScenarioRun[] = [];
  let scansExecuted = 0;
  let scansSkippedOrInvalid = 0;
  let totalAxeViolations = 0;
  let totalAxeIncomplete = 0;
  let unauthorizedExclusions = 0;
  const axeVersions = new Set<string>();
  const layers = new Set<UxVerificationLayer>(['LAYER_A_STATIC']);

  for (const raw of input.playwrightRuns ?? []) {
    const run = UxPlaywrightScenarioRunSchema.parse(raw);
    validatedRuns.push(run);
    const env = `${run.browserName}@${run.browserVersion} ${run.viewportWidth}x${run.viewportHeight} ${run.theme} ${run.direction}`;
    if (run.trustTier === 'UNTRUSTED_ISOLATED_REQUIRED' && !run.sandboxExecuted) {
      pushF(
        'LAYER_C_RUNTIME_BEHAVIOR',
        'UXV-TRUST-SANDBOX',
        'Phase 10 Trust Boundary',
        run.scenarioId,
        env,
        'Isolated Linux container sandbox required for untrusted code.',
        'sandboxExecuted=false on UNTRUSTED_ISOLATED_REQUIRED run.',
        'BLOCKED',
        'CRITICAL',
        'Route untrusted execution exclusively through verified OS sandbox.',
      );
      continue;
    }
    if (run.sourceContentHash !== sourceRevisionHash) {
      pushF(
        'LAYER_C_RUNTIME_BEHAVIOR',
        'UXV-STALE-EVIDENCE',
        'Evidence Integrity',
        run.scenarioId,
        env,
        `sourceContentHash ${sourceRevisionHash.slice(0, 12)}`,
        `Stale/mismatched hash ${run.sourceContentHash.slice(0, 12)}`,
        'BLOCKED',
        'CRITICAL',
        'Re-run Playwright verification against current source revision.',
      );
      continue;
    }
    if (run.verificationPolicyVersion !== policyVersion) {
      pushF(
        'LAYER_C_RUNTIME_BEHAVIOR',
        'UXV-STALE-POLICY',
        'Evidence Integrity',
        run.scenarioId,
        env,
        `policy ${policyVersion}`,
        `Cached policy ${run.verificationPolicyVersion}`,
        'BLOCKED',
        'HIGH',
        'Re-run verification under active policy version.',
      );
      continue;
    }
    layers.add('LAYER_B_BROWSER_STRUCTURAL');
    layers.add('LAYER_C_RUNTIME_BEHAVIOR');

    if (run.status === 'FAILED' || run.consoleErrors.length > 0 || run.pageErrors.length > 0) {
      pushF(
        'LAYER_C_RUNTIME_BEHAVIOR',
        'UXV-RUNTIME-ERROR',
        'PH11.4-02',
        run.scenarioId,
        env,
        'Zero runtime/page errors and PASSED status.',
        `status=${run.status}, consoleErrors=${run.consoleErrors.length}, pageErrors=${run.pageErrors.length}`,
        'FAIL',
        'CRITICAL',
        'Fix runtime exception or failed user-journey assertion and re-verify.',
      );
    }
    if (
      !run.focusChecks.focusVisibleVerified ||
      !run.focusChecks.focusNotObscuredVerified ||
      !run.focusChecks.keyboardOnlyCompleted
    ) {
      const obsKind = run.focusChecks.focusObscurationKind;
      const std =
        obsKind === 'PARTIAL'
          ? 'UIForge Focus Policy / WCAG 2.2 SC 2.4.12 (AAA)'
          : 'WCAG 2.2 SC 2.1.1/2.4.7/2.4.11 (AA)';
      pushF(
        'LAYER_B_BROWSER_STRUCTURAL',
        obsKind === 'PARTIAL' ? 'UXV-FOCUS-PARTIAL-OBSCURED' : 'UXV-FOCUS-KBD',
        std,
        run.scenarioId,
        env,
        obsKind === 'PARTIAL'
          ? 'Unobscured focus preferred under UIForge policy (SC 2.4.11 addresses full obscuration).'
          : 'Visible unobscured focus and keyboard-only completion.',
        JSON.stringify(run.focusChecks),
        'FAIL',
        obsKind === 'PARTIAL' ? 'MEDIUM' : 'HIGH',
        'Fix focus indicator styling, sticky header clearance, and keyboard handlers.',
      );
    }
    if (
      run.focusChecks.modalTrapVerified === false ||
      run.focusChecks.modalRestoreVerified === false
    ) {
      pushF(
        'LAYER_B_BROWSER_STRUCTURAL',
        'UXV-MODAL-FOCUS',
        'APG Dialog Pattern',
        run.scenarioId,
        env,
        'Modal traps focus and restores trigger focus on close.',
        JSON.stringify(run.focusChecks),
        'FAIL',
        'CRITICAL',
        'Implement focus trap, Escape dismiss, and focus restoration.',
      );
    }
    if (
      run.geometryChecks.horizontalOverflowAt320Px ||
      run.geometryChecks.textResize200PercentClipped ||
      run.geometryChecks.textSpacingOverrideClipped
    ) {
      pushF(
        'LAYER_B_BROWSER_STRUCTURAL',
        'UXV-REFLOW-ZOOM',
        'WCAG 2.2 SC 1.4.4/1.4.10/1.4.12',
        run.scenarioId,
        env,
        'Zero 320px overflow, zero 200% resize clip, zero spacing clip.',
        JSON.stringify(run.geometryChecks),
        'FAIL',
        'HIGH',
        'Replace fixed widths/heights with responsive wrapping and logical CSS properties.',
      );
    }
    if (run.geometryChecks.targetSizeViolations > 0) {
      pushF(
        'LAYER_B_BROWSER_STRUCTURAL',
        'UXV-TARGET-SIZE',
        'WCAG 2.2 SC 2.5.8',
        run.scenarioId,
        env,
        'Zero targets below 24×24px without exception.',
        `${run.geometryChecks.targetSizeViolations} target violation(s)`,
        'FAIL',
        'HIGH',
        'Increase interactive hit area or add compliant spacing.',
      );
    }
    if (run.contrastChecks.failingPairs > 0) {
      pushF(
        'LAYER_B_BROWSER_STRUCTURAL',
        'UXV-CONTRAST',
        'WCAG 2.2 SC 1.4.3/1.4.11',
        run.scenarioId,
        env,
        'Zero failing contrast pairs.',
        `${run.contrastChecks.failingPairs} failing pair(s)`,
        'FAIL',
        'HIGH',
        'Adjust semantic token contrast pairs cleanly.',
      );
    }
    if ((run.placeholderOnlyLabelCount ?? 0) > 0) {
      pushF(
        'LAYER_B_BROWSER_STRUCTURAL',
        'UXV-PLACEHOLDER-LABEL',
        'WCAG 2.2 SC 3.3.2 / UIForge persistent-label policy',
        run.scenarioId,
        env,
        'Every visible editable control has a persistent associated <label> or non-empty aria-labelledby.',
        `${run.placeholderOnlyLabelCount} input(s) missing persistent visible label (note: axe-core accepts placeholder as fallback accessible name).`,
        'FAIL',
        'HIGH',
        'Attach a permanent visible <label for="..."> element; do not rely on disappearing placeholder text alone.',
      );
    }

    for (const scan of run.axeScans) {
      if (scan.sourceContentHash !== sourceRevisionHash) {
        scansSkippedOrInvalid++;
        pushF(
          'LAYER_D_AUTOMATED_A11Y',
          'UXV-AXE-STALE',
          'PH11.4-01',
          `${run.scenarioId}:${scan.stateLabel}`,
          env,
          'Axe scan matches current source revision.',
          `Hash mismatch ${scan.sourceContentHash.slice(0, 12)}`,
          'BLOCKED',
          'CRITICAL',
          'Re-run axe-core on current rendered build.',
        );
        continue;
      }
      if (scan.status !== 'EXECUTED' || scan.auditedNodeCount === 0) {
        scansSkippedOrInvalid++;
        pushF(
          'LAYER_D_AUTOMATED_A11Y',
          'UXV-AXE-INVALID',
          'PH11.4-01',
          `${run.scenarioId}:${scan.stateLabel}`,
          env,
          'EXECUTED axe scan with auditedNodeCount > 0.',
          `status=${scan.status}, nodes=${scan.auditedNodeCount}`,
          'BLOCKED',
          'CRITICAL',
          'Ensure non-empty real DOM rendered and axe-core actually executes.',
        );
        continue;
      }
      layers.add('LAYER_D_AUTOMATED_A11Y');
      scansExecuted++;
      if (scan.axeVersion) axeVersions.add(scan.axeVersion);
      totalAxeViolations += scan.violations;
      totalAxeIncomplete += scan.incomplete;
      const badExcl = scan.excludedRules.filter((e) => !e.authorized);
      unauthorizedExclusions += badExcl.length;
      if (badExcl.length > 0) {
        pushF(
          'LAYER_D_AUTOMATED_A11Y',
          'UXV-AXE-UNAUTH-EXCLUSION',
          'PH11.4-01',
          `${run.scenarioId}:${scan.stateLabel}`,
          env,
          'Zero unauthorized rule exclusions.',
          badExcl.map((e) => e.ruleId).join(', '),
          'BLOCKED',
          'CRITICAL',
          'Remove unauthorized axe rule suppressions or record formal approval.',
        );
      }
      if (scan.violations > 0) {
        pushF(
          'LAYER_D_AUTOMATED_A11Y',
          'UXV-AXE-VIOLATIONS',
          'PH11.4-01',
          `${run.scenarioId}:${scan.stateLabel}`,
          env,
          '0 axe violations.',
          `${scan.violations} violation(s): ${scan.violationRuleIds.join(', ')}`,
          'FAIL',
          'CRITICAL',
          'Fix reported WCAG violations and re-run axe across affected states.',
          'No axe violations does NOT prove full WCAG conformance.',
        );
      }
      if (scan.incomplete > 0) {
        pushF(
          'LAYER_D_AUTOMATED_A11Y',
          'UXV-AXE-INCOMPLETE',
          'PH11.4-01',
          `${run.scenarioId}:${scan.stateLabel}`,
          env,
          '0 incomplete axe checks (or manually resolved).',
          `${scan.incomplete} incomplete rule(s) require manual inspection.`,
          'INCOMPLETE',
          'MEDIUM',
          'Inspect incomplete checks manually before claiming clean automated result.',
        );
      }
    }
  }

  // Layer E — Executable human manual review packet (never prefilled PASSED!)
  const manualReviewPacket = buildManualReviewPacket(input, sourceRevisionHash);
  const manualSummary = {
    totalRequired: manualReviewPacket.filter((m) => m.status !== 'NOT_REQUIRED_WITH_JUSTIFICATION')
      .length,
    pending: manualReviewPacket.filter((m) => m.status === 'PENDING').length,
    passed: manualReviewPacket.filter((m) => m.status === 'PASSED').length,
    failed: manualReviewPacket.filter((m) => m.status === 'FAILED').length,
    blocked: manualReviewPacket.filter((m) => m.status === 'BLOCKED').length,
    needsRetest: manualReviewPacket.filter((m) => m.status === 'NEEDS_RETEST').length,
  };
  if (manualSummary.passed > 0) layers.add('LAYER_E_HUMAN_MANUAL');

  const manualStatusFor = (
    cat: UxManualReviewItem['category'],
  ): NonNullable<UxVerificationReport['targetCoverage'][UxVerificationTargetId]>['status'] => {
    const item = manualReviewPacket.filter((m) => m.category === cat);
    if (item.some((i) => i.status === 'FAILED')) return 'FAIL';
    if (item.some((i) => i.status === 'BLOCKED')) return 'BLOCKED';
    if (item.some((i) => i.status === 'NEEDS_RETEST' || i.status === 'PENDING'))
      return 'MANUAL_REVIEW_PENDING';
    return 'PASS';
  };

  const targetCoverage: UxVerificationReport['targetCoverage'] = {
    'PH11.4-01': {
      status:
        scansSkippedOrInvalid > 0 || unauthorizedExclusions > 0
          ? 'BLOCKED'
          : totalAxeViolations > 0
            ? 'FAIL'
            : scansExecuted === 0
              ? 'UNVERIFIED'
              : totalAxeIncomplete > 0
                ? 'PARTIAL'
                : 'PASS',
      summary: `${scansExecuted} axe scan(s) executed, ${scansSkippedOrInvalid} invalid/skipped, ${totalAxeViolations} violation(s), ${totalAxeIncomplete} incomplete.`,
    },
    'PH11.4-02': {
      status: findings.some((f) => f.layer === 'LAYER_C_RUNTIME_BEHAVIOR' && f.result === 'BLOCKED')
        ? 'BLOCKED'
        : findings.some((f) => f.layer === 'LAYER_C_RUNTIME_BEHAVIOR' && f.result === 'FAIL')
          ? 'FAIL'
          : validatedRuns.length === 0
            ? 'UNVERIFIED'
            : 'PASS',
      summary: `${validatedRuns.length} Playwright scenario run(s) evaluated.`,
    },
    'PH11.4-03': {
      status: manualStatusFor('KEYBOARD_JOURNEY'),
      summary: 'Executable manual keyboard-only journey script generated.',
    },
    'PH11.4-04': {
      status: manualStatusFor('SCREEN_READER'),
      summary: 'NVDA/Windows & VoiceOver/macOS+iOS manual scripts generated; never simulated.',
    },
    'PH11.4-05': {
      status: manualStatusFor('FOCUS_ORDER'),
      summary: 'Desktop/mobile/dynamic focus-order manual review script generated.',
    },
    'PH11.4-06': {
      status: manualStatusFor('FORM_USABILITY'),
      summary: 'Human form comprehension & recovery review script generated.',
    },
    'PH11.4-07': {
      status: manualStatusFor('DYNAMIC_ANNOUNCEMENTS'),
      summary: 'Live-region spoken timing/repetition review script generated.',
    },
    'PH11.4-08': {
      status: manualStatusFor('ZOOM_REFLOW_SPACING'),
      summary:
        'Distinct 200% text resize, 320px reflow, 400% zoom, and text-spacing manual script generated.',
    },
  };

  let status: UxVerificationReport['status'];
  if (findings.some((f) => f.result === 'BLOCKED') || manualSummary.blocked > 0) status = 'BLOCKED';
  else if (findings.some((f) => f.result === 'FAIL') || manualSummary.failed > 0) status = 'FAIL';
  else if (validatedRuns.length === 0 || scansExecuted === 0) status = 'INCOMPLETE_EVIDENCE';
  else if (manualSummary.pending > 0 || manualSummary.needsRetest > 0)
    status = 'PASS_WITH_MANUAL_PENDING';
  else status = 'PASS';

  const body: Omit<UxVerificationReport, 'reportId' | 'reportHash'> = {
    $schema: 'https://schemas.uiforge.dev/v1/ux-verification.json',
    contractVersion: '1.0.0',
    engineVersion: UX_INTELLIGENCE_ENGINE_VERSION,
    verificationPolicyVersion: policyVersion,
    sourceRevisionHash,
    uxArchitectureId: arch.architectureId,
    interactionReportId: interactionReport.reportId,
    accessibilityReportId: accessibilityReport.reportId,
    targetCoverage,
    layersExecuted: [...layers],
    axeVerificationSummary: {
      scansExecuted,
      scansSkippedOrInvalid,
      totalViolations: totalAxeViolations,
      totalIncomplete: totalAxeIncomplete,
      axeVersionsObserved: [...axeVersions].sort(),
      unauthorizedExclusions,
    },
    playwrightRuns: validatedRuns,
    manualReviewPacket,
    manualReviewSummary: manualSummary,
    findings,
    status,
    limitations: [
      'A 320px viewport reflow test is NOT equivalent to full browser zoom (400%) or 200% text-resize testing.',
      'Automated axe-core and Playwright runs NEVER replace manual screen-reader or human usability reviews.',
      'Incomplete axe checks remain unresolved until manually investigated.',
    ],
    integrityNote:
      'SHA-256 reportHash provides tamper-evidence only — NOT cryptographic authentication or independent human approval.',
  };

  const reportHash = uxSha256(body);
  const reportId = `UXVR-${reportHash.slice(0, 12).toUpperCase()}`;
  return deepFreeze(
    UxVerificationReportSchema.parse({ reportId, reportHash, ...body }),
  ) as UxVerificationReport;
}
