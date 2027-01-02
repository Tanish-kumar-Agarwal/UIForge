import {
  AccessibilityEngineeringReportSchema,
  type AccessibilityCheckStatus,
  type AccessibilityEngineFinding,
  type AccessibilityEngineeringReport,
  type AccessibilityTargetId,
  type ContrastPairAudit,
  type InteractionIntelligenceReport,
  type WcagApplicabilityEntry,
  type WcagEpistemicClass,
} from '@uiforge/contracts';
import { deepFreeze } from '../design-context/shared.js';
import { uxSha256 } from '../ux-architecture/normalizer.js';
import {
  UX_INTELLIGENCE_ENGINE_VERSION,
  clampStr,
  computeContrastRatioUnrounded,
  shortHashId,
  type Phase11PipelineInput,
} from './types.js';

function buildWcagApplicabilityInventory(
  input: Phase11PipelineInput,
  hasModal: boolean,
  hasForms: boolean,
  hasAuth: boolean,
  contrastFail: number,
  contrastUnresolved: number,
  touchFailures: number,
): WcagApplicabilityEntry[] {
  const arch = input.uxArchitecture;
  const hasRuns = (input.playwrightRuns?.length ?? 0) > 0;
  const mk = (
    criterionId: string,
    title: string,
    level: 'A' | 'AA' | 'AAA',
    epistemicClass: WcagEpistemicClass,
    applicable: boolean,
    rationale: string,
    automatedCoverage: 'FULL' | 'PARTIAL' | 'NONE',
    manualReviewRequired: boolean,
    status: AccessibilityCheckStatus,
    targetId?: AccessibilityTargetId,
    evidenceIds: string[] = [],
  ): WcagApplicabilityEntry => ({
    criterionId,
    title,
    level,
    epistemicClass,
    applicable,
    applicabilityRationale: rationale,
    ...(targetId ? { targetId } : {}),
    automatedCoverage,
    manualReviewRequired,
    status,
    evidenceIds,
  });

  const baseStatus = (autoPass: boolean): AccessibilityCheckStatus =>
    hasRuns ? (autoPass ? 'PARTIAL' : 'FAIL') : 'UNVERIFIED';

  return [
    mk(
      '1.1.1',
      'Non-text Content',
      'A',
      'WCAG_A_NORMATIVE',
      true,
      'Images/icons conveying meaning need text alternatives.',
      'PARTIAL',
      true,
      hasRuns ? 'MANUAL_REVIEW_PENDING' : 'UNVERIFIED',
    ),
    mk(
      '1.3.1',
      'Info and Relationships',
      'A',
      'WCAG_A_NORMATIVE',
      true,
      'Semantic HTML structure, headings, labels, and tables.',
      'PARTIAL',
      true,
      baseStatus(true),
      'PH11.3-01',
      ['EVID-A11Y-005'],
    ),
    mk(
      '1.3.2',
      'Meaningful Sequence',
      'A',
      'WCAG_A_NORMATIVE',
      true,
      'Reading/DOM order preserves meaning across responsive layouts.',
      'NONE',
      true,
      'MANUAL_REVIEW_PENDING',
      'PH11.3-01',
    ),
    mk(
      '1.3.4',
      'Orientation',
      'AA',
      'WCAG_AA_NORMATIVE',
      true,
      'Do not restrict portrait/landscape unless essential.',
      'PARTIAL',
      true,
      'UNVERIFIED',
    ),
    mk(
      '1.4.1',
      'Use of Color',
      'A',
      'WCAG_A_NORMATIVE',
      true,
      'Status, links, and errors never rely solely on color.',
      'PARTIAL',
      true,
      'MANUAL_REVIEW_PENDING',
      'PH11.3-08',
    ),
    mk(
      '1.4.3',
      'Contrast (Minimum)',
      'AA',
      'WCAG_AA_NORMATIVE',
      true,
      '4.5:1 normal text; 3:1 large text.',
      'PARTIAL',
      true,
      contrastFail > 0
        ? 'FAIL'
        : contrastUnresolved > 0
          ? 'UNVERIFIED'
          : hasRuns
            ? 'PASS'
            : 'UNVERIFIED',
      'PH11.3-05',
      ['EVID-A11Y-001'],
    ),
    mk(
      '1.4.4',
      'Resize Text',
      'AA',
      'WCAG_AA_NORMATIVE',
      true,
      '200% text resize without loss of content or function.',
      'PARTIAL',
      true,
      hasRuns ? 'PARTIAL' : 'UNVERIFIED',
    ),
    mk(
      '1.4.10',
      'Reflow',
      'AA',
      'WCAG_AA_NORMATIVE',
      true,
      '320 CSS px width reflow without horizontal scrolling (except 2D essential content).',
      'PARTIAL',
      true,
      hasRuns
        ? input.playwrightRuns!.some((r) => r.geometryChecks.horizontalOverflowAt320Px)
          ? 'FAIL'
          : 'PARTIAL'
        : 'UNVERIFIED',
    ),
    mk(
      '1.4.11',
      'Non-text Contrast',
      'AA',
      'WCAG_AA_NORMATIVE',
      true,
      '3:1 UI component boundaries, icons, and focus indicators.',
      'PARTIAL',
      true,
      contrastFail > 0 ? 'FAIL' : 'UNVERIFIED',
      'PH11.3-05',
      ['EVID-A11Y-002'],
    ),
    mk(
      '1.4.12',
      'Text Spacing',
      'AA',
      'WCAG_AA_NORMATIVE',
      true,
      'User text-spacing overrides must not clip or overlap.',
      'PARTIAL',
      true,
      hasRuns
        ? input.playwrightRuns!.some((r) => r.geometryChecks.textSpacingOverrideClipped)
          ? 'FAIL'
          : 'PARTIAL'
        : 'UNVERIFIED',
    ),
    mk(
      '1.4.13',
      'Content on Hover or Focus',
      'AA',
      'WCAG_AA_NORMATIVE',
      true,
      'Tooltips/popovers dismissible, hoverable, persistent.',
      'NONE',
      true,
      'MANUAL_REVIEW_PENDING',
    ),
    mk(
      '2.1.1',
      'Keyboard',
      'A',
      'WCAG_A_NORMATIVE',
      true,
      'All functionality operable via keyboard.',
      'PARTIAL',
      true,
      hasRuns
        ? input.playwrightRuns!.every((r) => r.focusChecks.keyboardOnlyCompleted)
          ? 'PARTIAL'
          : 'FAIL'
        : 'UNVERIFIED',
      'PH11.3-02',
      ['EVID-A11Y-005'],
    ),
    mk(
      '2.1.2',
      'No Keyboard Trap',
      'A',
      'WCAG_A_NORMATIVE',
      true,
      'Users can always move focus away via keyboard.',
      'PARTIAL',
      true,
      hasRuns ? 'PARTIAL' : 'UNVERIFIED',
      'PH11.3-02',
    ),
    mk(
      '2.2.1',
      'Timing Adjustable',
      'A',
      'WCAG_A_NORMATIVE',
      arch.contextSummary.posture === 'AUTHENTICATION_SECURITY' ||
        arch.userJourneys.some((j) => j.workflowKind === 'ASYNC_PROCESS'),
      'Applies when sessions/time limits exist.',
      'NONE',
      true,
      'UNVERIFIED',
    ),
    mk(
      '2.3.1',
      'Three Flashes or Below Threshold',
      'A',
      'WCAG_A_NORMATIVE',
      true,
      'Prevent photosensitive flash hazards; static CSS cannot prove flash safety.',
      'NONE',
      true,
      'UNVERIFIED',
    ),
    mk(
      '2.3.3',
      'Animation from Interactions',
      'AAA',
      'WCAG_AAA_ENHANCEMENT',
      true,
      'AAA criterion (NOT AA normative); UIForge still enforces reduced-motion policy.',
      'PARTIAL',
      true,
      arch.contextSummary.reducedMotionMode !== 'STANDARD' ? 'PASS' : 'UNVERIFIED',
      'PH11.3-10',
      ['EVID-SYS-006'],
    ),
    mk(
      '2.4.1',
      'Bypass Blocks',
      'A',
      'WCAG_A_NORMATIVE',
      arch.navigation.items.length >= 2,
      'Skip-to-main link required for repeated navigation.',
      'PARTIAL',
      false,
      'UNVERIFIED',
      'PH11.3-02',
    ),
    mk(
      '2.4.3',
      'Focus Order',
      'A',
      'WCAG_A_NORMATIVE',
      true,
      'Logical focus order preserving meaning and operability.',
      'PARTIAL',
      true,
      'MANUAL_REVIEW_PENDING',
      'PH11.3-02',
    ),
    mk(
      '2.4.6',
      'Headings and Labels',
      'AA',
      'WCAG_AA_NORMATIVE',
      true,
      'Descriptive headings and labels.',
      'NONE',
      true,
      'MANUAL_REVIEW_PENDING',
      'PH11.3-07',
    ),
    mk(
      '2.4.7',
      'Focus Visible',
      'AA',
      'WCAG_AA_NORMATIVE',
      true,
      'Visible keyboard focus indicator on every interactive element.',
      'PARTIAL',
      true,
      hasRuns
        ? input.playwrightRuns!.every((r) => r.focusChecks.focusVisibleVerified)
          ? 'PARTIAL'
          : 'FAIL'
        : 'UNVERIFIED',
      'PH11.3-03',
      ['EVID-A11Y-004'],
    ),
    mk(
      '2.4.11',
      'Focus Not Obscured (Minimum)',
      'AA',
      'WCAG_AA_NORMATIVE',
      true,
      'Sticky headers/overlays must not entirely obscure focused control.',
      'PARTIAL',
      true,
      hasRuns
        ? input.playwrightRuns!.every((r) => r.focusChecks.focusNotObscuredVerified)
          ? 'PARTIAL'
          : 'FAIL'
        : 'UNVERIFIED',
      'PH11.3-03',
    ),
    mk(
      '2.4.13',
      'Focus Appearance',
      'AAA',
      'WCAG_AAA_ENHANCEMENT',
      true,
      'AAA criterion (NOT AA normative); tracked as stronger design enhancement.',
      'PARTIAL',
      true,
      'MANUAL_REVIEW_PENDING',
      'PH11.3-03',
    ),
    mk(
      '2.5.1',
      'Pointer Gestures',
      'A',
      'WCAG_A_NORMATIVE',
      true,
      'Avoid multipoint/path-only gestures without single-pointer alternative.',
      'NONE',
      true,
      'UNVERIFIED',
      'PH11.3-11',
    ),
    mk(
      '2.5.3',
      'Label in Name',
      'A',
      'WCAG_A_NORMATIVE',
      true,
      'Accessible name contains visible label text for speech input.',
      'PARTIAL',
      true,
      input.staticSignals?.hasLabelInNameMismatch ? 'FAIL' : 'UNVERIFIED',
      'PH11.3-04',
    ),
    mk(
      '2.5.5',
      'Target Size (Enhanced)',
      'AAA',
      'WCAG_AAA_ENHANCEMENT',
      true,
      '44×44 CSS px is AAA (NOT AA normative); recommended on touch-first UIs.',
      'PARTIAL',
      false,
      'UNVERIFIED',
      'PH11.3-11',
      ['EVID-SYS-003'],
    ),
    mk(
      '2.5.7',
      'Dragging Movements',
      'AA',
      'WCAG_AA_NORMATIVE',
      true,
      'Single-pointer non-drag alternative where drag exists.',
      'NONE',
      true,
      'UNVERIFIED',
      'PH11.3-11',
    ),
    mk(
      '2.5.8',
      'Target Size (Minimum)',
      'AA',
      'WCAG_AA_NORMATIVE',
      true,
      '24×24 CSS px AA minimum with spacing/inline/essential exceptions.',
      'PARTIAL',
      false,
      touchFailures > 0 ? 'FAIL' : hasRuns ? 'PARTIAL' : 'UNVERIFIED',
      'PH11.3-11',
      ['EVID-A11Y-003'],
    ),
    mk(
      '3.1.1',
      'Language of Page',
      'A',
      'WCAG_A_NORMATIVE',
      true,
      'Set valid HTML lang attribute for active locale.',
      'FULL',
      false,
      'UNVERIFIED',
    ),
    mk(
      '3.2.3',
      'Consistent Navigation',
      'AA',
      'WCAG_AA_NORMATIVE',
      arch.navigation.items.length >= 2,
      'Consistent navigation placement across pages.',
      'NONE',
      true,
      'MANUAL_REVIEW_PENDING',
    ),
    mk(
      '3.2.4',
      'Consistent Identification',
      'AA',
      'WCAG_AA_NORMATIVE',
      true,
      'Identical functionality uses consistent names/icons.',
      'NONE',
      true,
      'MANUAL_REVIEW_PENDING',
    ),
    mk(
      '3.2.6',
      'Consistent Help',
      'A',
      'WCAG_A_NORMATIVE',
      true,
      'If help mechanism exists, maintain consistent relative order.',
      'NONE',
      true,
      'UNVERIFIED',
    ),
    mk(
      '3.3.1',
      'Error Identification',
      'A',
      'WCAG_A_NORMATIVE',
      hasForms,
      'Identify input errors in text, never color alone.',
      'PARTIAL',
      true,
      hasForms ? 'UNVERIFIED' : 'NOT_APPLICABLE_WITH_JUSTIFICATION',
      'PH11.3-08',
      ['EVID-SYS-004'],
    ),
    mk(
      '3.3.2',
      'Labels or Instructions',
      'A',
      'WCAG_A_NORMATIVE',
      hasForms,
      'Visible labels/instructions for required inputs.',
      'PARTIAL',
      true,
      input.staticSignals?.hasPlaceholderOnlyLabel
        ? 'FAIL'
        : hasForms
          ? 'UNVERIFIED'
          : 'NOT_APPLICABLE_WITH_JUSTIFICATION',
      'PH11.3-07',
    ),
    mk(
      '3.3.3',
      'Error Suggestion',
      'AA',
      'WCAG_AA_NORMATIVE',
      hasForms,
      'Suggest corrections where known without revealing secrets.',
      'NONE',
      true,
      hasForms ? 'MANUAL_REVIEW_PENDING' : 'NOT_APPLICABLE_WITH_JUSTIFICATION',
      'PH11.3-08',
    ),
    mk(
      '3.3.4',
      'Error Prevention (Legal, Financial, Data)',
      'AA',
      'WCAG_AA_NORMATIVE',
      arch.contextSummary.riskProfile === 'HIGH' || arch.contextSummary.riskProfile === 'CRITICAL',
      'Reversible, checked, or confirmed before committing critical actions.',
      'PARTIAL',
      true,
      arch.evaluation.hardConstraints.find((c) => c.constraintId === 'UXH-DESTRUCTIVE-SAFEGUARD')
        ?.passed
        ? 'PARTIAL'
        : 'FAIL',
    ),
    mk(
      '3.3.7',
      'Redundant Entry',
      'A',
      'WCAG_A_NORMATIVE',
      hasForms,
      'Avoid re-entering previously provided info in same process.',
      'NONE',
      true,
      input.staticSignals?.hasRedundantEntry
        ? 'FAIL'
        : hasForms
          ? 'MANUAL_REVIEW_PENDING'
          : 'NOT_APPLICABLE_WITH_JUSTIFICATION',
      'PH11.3-07',
    ),
    mk(
      '3.3.8',
      'Accessible Authentication (Minimum)',
      'AA',
      'WCAG_AA_NORMATIVE',
      hasAuth,
      'Allow password managers/paste; avoid cognitive function tests without alternative.',
      'NONE',
      true,
      input.staticSignals?.hasInaccessibleAuthBarrier
        ? 'FAIL'
        : hasAuth
          ? 'MANUAL_REVIEW_PENDING'
          : 'NOT_APPLICABLE_WITH_JUSTIFICATION',
      'PH11.3-07',
    ),
    mk(
      '4.1.2',
      'Name, Role, Value',
      'A',
      'WCAG_A_NORMATIVE',
      true,
      'Programmatic accessible names, roles, states, and values.',
      'PARTIAL',
      true,
      input.staticSignals?.hasMissingIconName || input.staticSignals?.hasConflictingAriaRole
        ? 'FAIL'
        : hasRuns
          ? 'PARTIAL'
          : 'UNVERIFIED',
      'PH11.3-04',
      ['EVID-A11Y-005'],
    ),
    mk(
      '4.1.3',
      'Status Messages',
      'AA',
      'WCAG_AA_NORMATIVE',
      true,
      'Expose status updates programmatically (role=status/alert/aria-live); actual SR announcement still manual.',
      'PARTIAL',
      true,
      input.staticSignals?.hasMissingStatusLiveRegion ? 'FAIL' : 'MANUAL_REVIEW_PENDING',
      'PH11.3-06',
    ),
    mk(
      '2.4.12',
      'Focus Not Obscured (Enhanced)',
      'AAA',
      'WCAG_AAA_ENHANCEMENT',
      hasModal,
      'AAA enhancement beyond SC 2.4.11 AA minimum.',
      'NONE',
      true,
      hasModal ? 'MANUAL_REVIEW_PENDING' : 'NOT_APPLICABLE_WITH_JUSTIFICATION',
      'PH11.3-09',
    ),
  ];
}

export function buildAccessibilityEngineeringReport(
  input: Phase11PipelineInput,
  interactionReport?: InteractionIntelligenceReport,
): AccessibilityEngineeringReport {
  const arch = input.uxArchitecture;
  const sig = input.staticSignals ?? {};
  const subj = sig.subjectId ?? arch.productName;
  const findings: AccessibilityEngineFinding[] = [];
  const pushF = (
    targetId: AccessibilityTargetId | undefined,
    criterionId: string | undefined,
    epistemicClass: WcagEpistemicClass,
    severity: AccessibilityEngineFinding['severity'],
    ruleCode: string,
    message: string,
    remediation: string,
    requiresHumanReview = false,
  ) => {
    findings.push({
      findingId: shortHashId('A11YF', `${ruleCode}:${subj}:${message}`),
      ...(targetId ? { targetId } : {}),
      ...(criterionId ? { criterionId } : {}),
      epistemicClass,
      severity,
      ruleCode,
      subjectId: subj,
      message: clampStr(message, 355),
      remediation: clampStr(remediation, 315),
      requiresHumanReview,
    });
  };

  // PH11.3-01 Semantic HTML
  const semanticIssues: AccessibilityEngineFinding[] = [];
  const addSem = (
    rule: string,
    msg: string,
    rem: string,
    sev: AccessibilityEngineFinding['severity'] = 'SERIOUS',
  ) => {
    const f: AccessibilityEngineFinding = {
      findingId: shortHashId('A11YF', `${rule}:${subj}`),
      targetId: 'PH11.3-01',
      criterionId: '4.1.2',
      epistemicClass: 'WCAG_A_NORMATIVE',
      severity: sev,
      ruleCode: rule,
      subjectId: subj,
      message: msg,
      remediation: rem,
      requiresHumanReview: false,
    };
    semanticIssues.push(f);
    findings.push(f);
  };
  if (sig.hasClickableDiv)
    addSem(
      'SEM-CLICKABLE-DIV',
      'Clickable non-semantic <div>/<span> used instead of native <button>.',
      'Replace with native <button type="button">.',
      'CRITICAL',
    );
  if (sig.hasLinkAsButton)
    addSem(
      'SEM-LINK-AS-BUTTON',
      'Anchor link used for action trigger without destination URL.',
      'Use <button> for actions and <a> strictly for navigable URLs.',
    );
  if (sig.hasButtonAsNav)
    addSem(
      'SEM-BUTTON-AS-NAV',
      'Button used as misleading primary URL navigation.',
      'Use <a href="..."> so middle-click, copy-link, and screen readers announce link semantics.',
      'MODERATE',
    );
  if (sig.hasEmptyInteractive)
    addSem(
      'SEM-EMPTY-INTERACTIVE',
      'Empty interactive element with no accessible label or content.',
      'Provide meaningful text or explicit aria-label.',
      'CRITICAL',
    );
  if (sig.hasNestedInteractive)
    addSem(
      'SEM-NESTED-INTERACTIVE',
      'Invalid nested interactive controls detected.',
      'Flatten nested buttons/links into sibling interactive elements.',
      'CRITICAL',
    );
  if (sig.hasConflictingAriaRole)
    addSem(
      'SEM-CONFLICTING-ARIA',
      'Conflicting ARIA role overrides native semantic element.',
      'Remove redundant or conflicting role attribute.',
    );
  if (sig.hasDuplicateIds)
    addSem(
      'SEM-DUPLICATE-ID',
      'Duplicate DOM ID breaks aria-labelledby/for/aria-describedby references.',
      'Ensure unique element IDs across the rendered document.',
    );
  if (sig.hasMissingMainLandmark)
    addSem(
      'SEM-MISSING-MAIN',
      'Document lacks <main> primary landmark.',
      'Wrap primary page content inside a single <main> landmark.',
      'MODERATE',
    );

  // PH11.3-04 Accessible Names
  const nameIssues: AccessibilityEngineFinding[] = [];
  if (sig.hasMissingIconName) {
    const f: AccessibilityEngineFinding = {
      findingId: shortHashId('A11YF', `NAME-ICON:${subj}`),
      targetId: 'PH11.3-04',
      criterionId: '4.1.2',
      epistemicClass: 'WCAG_A_NORMATIVE',
      severity: 'CRITICAL',
      ruleCode: 'NAME-ICON-MISSING',
      subjectId: subj,
      message: 'Icon-only control lacks programmatic accessible name.',
      remediation: 'Add concise action-oriented aria-label or visually hidden text.',
      requiresHumanReview: false,
    };
    nameIssues.push(f);
    findings.push(f);
  }
  if (sig.hasLabelInNameMismatch) {
    const f: AccessibilityEngineFinding = {
      findingId: shortHashId('A11YF', `NAME-MISMATCH:${subj}`),
      targetId: 'PH11.3-04',
      criterionId: '2.5.3',
      epistemicClass: 'WCAG_A_NORMATIVE',
      severity: 'SERIOUS',
      ruleCode: 'NAME-LABEL-MISMATCH',
      subjectId: subj,
      message:
        'Accessible name omits visible label text (violates Label in Name for speech input).',
      remediation: 'Ensure accessible name starts with or includes exact visible label text.',
      requiresHumanReview: true,
    };
    nameIssues.push(f);
    findings.push(f);
  }

  // PH11.3-05 Exact unrounded contrast evaluation
  const contrastPairs: ContrastPairAudit[] = [];
  let failingContrast = 0;
  let unresolvedContrast = 0;
  for (const p of input.contrastPairs ?? []) {
    const requiredRatio = p.role === 'NORMAL_TEXT' ? 4.5 : 3.0;
    const measured = computeContrastRatioUnrounded(p.foreground, p.background);
    if (measured === undefined) {
      unresolvedContrast++;
      contrastPairs.push({
        pairId: p.pairId,
        theme: p.theme,
        role: p.role,
        foreground: p.foreground,
        background: p.background,
        backgroundResolved: false,
        requiredRatio,
        status: 'UNVERIFIED',
        epistemicClass:
          p.role === 'NON_TEXT_UI' || p.role === 'FOCUS_INDICATOR'
            ? 'WCAG_AA_NORMATIVE'
            : 'WCAG_AA_NORMATIVE',
        ...(p.exceptionNote ? { exceptionNote: p.exceptionNote } : {}),
      });
      pushF(
        'PH11.3-05',
        p.role === 'NORMAL_TEXT' || p.role === 'LARGE_TEXT' ? '1.4.3' : '1.4.11',
        'WCAG_AA_NORMATIVE',
        'MODERATE',
        'CON-UNRESOLVED-BG',
        `Contrast pair '${p.pairId}' (${p.theme}) has unresolved background/foreground ('${p.foreground}' on '${p.background}').`,
        'Measure rendered composited pixels in browser; never mark gradients or unknown backgrounds passed.',
        true,
      );
    } else {
      const passed = measured >= requiredRatio; // Exact unrounded comparison!
      if (!passed) {
        failingContrast++;
        pushF(
          'PH11.3-05',
          p.role === 'NORMAL_TEXT' || p.role === 'LARGE_TEXT' ? '1.4.3' : '1.4.11',
          'WCAG_AA_NORMATIVE',
          'SERIOUS',
          'CON-RATIO-FAIL',
          `Contrast pair '${p.pairId}' (${p.theme}) measured ${measured.toFixed(4)}:1 < required ${requiredRatio}:1.`,
          'Adjust role-specific semantic token pair while preserving brand hue and hierarchy.',
        );
      }
      contrastPairs.push({
        pairId: p.pairId,
        theme: p.theme,
        role: p.role,
        foreground: p.foreground,
        background: p.background,
        backgroundResolved: true,
        requiredRatio,
        measuredRatio: measured,
        status: passed ? 'PASS' : 'FAIL',
        epistemicClass: 'WCAG_AA_NORMATIVE',
        ...(p.exceptionNote ? { exceptionNote: p.exceptionNote } : {}),
      });
    }
  }

  // PH11.3-07 Form accessibility
  const formIssues: AccessibilityEngineFinding[] = [];
  const addFormIssue = (rule: string, crit: string, msg: string, rem: string) => {
    const f: AccessibilityEngineFinding = {
      findingId: shortHashId('A11YF', `${rule}:${subj}`),
      targetId: 'PH11.3-07',
      criterionId: crit,
      epistemicClass: crit === '3.3.8' ? 'WCAG_AA_NORMATIVE' : 'WCAG_A_NORMATIVE',
      severity: 'CRITICAL',
      ruleCode: rule,
      subjectId: subj,
      message: msg,
      remediation: rem,
      requiresHumanReview: false,
    };
    formIssues.push(f);
    findings.push(f);
  };
  if (sig.hasPlaceholderOnlyLabel)
    addFormIssue(
      'FRM-PLACEHOLDER-ONLY',
      '3.3.2',
      'Form control uses placeholder text instead of a visible <label>.',
      'Add permanent visible <label for="..."> above the input.',
    );
  if (sig.hasBrokenLabelAssociation)
    addFormIssue(
      'FRM-BROKEN-LABEL-ASSOC',
      '1.3.1',
      'Form label for/aria-labelledby reference does not resolve to input ID.',
      'Fix label association IDs so programmatic name matches visible label.',
    );
  if (sig.hasRedundantEntry)
    addFormIssue(
      'FRM-REDUNDANT-ENTRY',
      '3.3.7',
      'Multi-step flow requests previously supplied information again.',
      'Auto-populate or allow reuse within the same session/process.',
    );
  if (sig.hasInaccessibleAuthBarrier)
    addFormIssue(
      'FRM-AUTH-BARRIER',
      '3.3.8',
      'Authentication blocks paste/password managers or mandates cognitive puzzle.',
      'Enable paste/autocomplete and offer non-cognitive auth mechanism.',
    );
  for (const f of arch.forms) {
    for (const iss of f.issues.filter((i) => i.severity === 'ERROR')) {
      addFormIssue(iss.code, '3.3.2', iss.message, iss.remediation);
    }
  }

  if (sig.hasPositiveTabindex) {
    pushF(
      'PH11.3-02',
      '2.4.3',
      'WCAG_A_NORMATIVE',
      'SERIOUS',
      'KBD-POSITIVE-TABINDEX',
      'Positive tabindex (>0) disrupts logical DOM focus sequence.',
      'Use DOM order with tabindex="0" or "-1" only when implementing APG roving tabindex.',
    );
  }
  if (sig.hasMissingStatusLiveRegion) {
    pushF(
      'PH11.3-06',
      '4.1.3',
      'WCAG_AA_NORMATIVE',
      'SERIOUS',
      'SR-MISSING-STATUS-LIVE',
      'Dynamic status/error update lacks semantic role="status|alert" / aria-live region.',
      'Expose status changes cleanly; avoid flooding with assertive announcements.',
    );
  }
  if (sig.hasModalFocusIssues) {
    pushF(
      'PH11.3-09',
      '2.4.3',
      'ARIA_APG_PATTERN',
      'CRITICAL',
      'MDL-FOCUS-LIFECYCLE',
      'Modal fails focus containment, Escape dismissal, or trigger focus restoration.',
      'Implement full 10-point dialog focus lifecycle (aria-modal alone is insufficient).',
    );
  }
  if (sig.hasForbiddenMotionOverride) {
    pushF(
      'PH11.3-10',
      '2.3.3',
      'INTERNAL_POLICY',
      'SERIOUS',
      'MOT-FORBIDDEN-OVERRIDE',
      'Component CSS overrides reduced-motion or zero-motion policy.',
      'Respect prefers-reduced-motion and explicit ZERO_MOTION token constraints while preserving functional state feedback.',
    );
  }
  const touchFailures =
    (sig.measuredTouchTargetFailures ?? 0) +
    (input.playwrightRuns ?? []).reduce((n, r) => n + r.geometryChecks.targetSizeViolations, 0);
  if (touchFailures > 0) {
    pushF(
      'PH11.3-11',
      '2.5.8',
      'WCAG_AA_NORMATIVE',
      'SERIOUS',
      'TGT-BELOW-24PX',
      `Detected ${touchFailures} interactive target(s) below WCAG 2.2 SC 2.5.8 24×24 CSS px minimum (no valid spacing/inline exception).`,
      'Expand interactive hit area or ensure adequate spacing exception without distorting density.',
    );
  }

  const hasRuns = (input.playwrightRuns?.length ?? 0) > 0;
  const hasModal =
    arch.confirmations.some((c) => c.requiresModal) ||
    arch.navigation.selectedPatterns.includes('MOBILE_DRAWER') ||
    (input.playwrightRuns ?? []).some((r) => r.focusChecks.modalTrapVerified !== undefined);
  const hasForms = arch.forms.length > 0;
  const hasAuth =
    arch.contextSummary.posture === 'AUTHENTICATION_SECURITY' ||
    arch.forms.some((f) => f.pattern === 'AUTHENTICATION');
  const pwContrastFails = (input.playwrightRuns ?? []).reduce(
    (n, r) => n + r.contrastChecks.failingPairs,
    0,
  );
  const totalContrastFails = failingContrast + pwContrastFails;

  const activeRevisionHash = input.sourceRevisionHash ?? arch.architectureHash;
  const isoDateRe = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2}))?$/;
  const fakeReviewerRe =
    /^(agent|ai|bot|llm|claude|gpt|gemini|automated|simulated|self|test|fake|none|unknown|todo|n\/a)$/i;
  const manualSrReview = (input.manualReviewEvidence ?? []).find(
    (m) => m.assistiveTech && /nvda|jaws|voiceover|talkback|orca|narrator/i.test(m.assistiveTech),
  );
  const manualSrValidPass =
    manualSrReview !== undefined &&
    manualSrReview.sourceRevisionHash === activeRevisionHash &&
    manualSrReview.reviewerKind === 'HUMAN_REVIEWER' &&
    manualSrReview.status === 'PASSED' &&
    typeof manualSrReview.reviewerAuthority === 'string' &&
    manualSrReview.reviewerAuthority.trim().length > 0 &&
    !fakeReviewerRe.test(manualSrReview.reviewerAuthority.trim()) &&
    !/\b(ai-agent|automated-pass|simulated|bot)\b/i.test(manualSrReview.reviewerAuthority) &&
    typeof manualSrReview.reviewDate === 'string' &&
    isoDateRe.test(manualSrReview.reviewDate.trim()) &&
    typeof manualSrReview.observedOutput === 'string' &&
    manualSrReview.observedOutput.trim().length >= 12 &&
    (!input.authorizedReviewers?.length ||
      input.authorizedReviewers.includes(manualSrReview.reviewerAuthority.trim()));
  const manualSrStatus: AccessibilityEngineeringReport['screenReaderCompatibility']['manualScreenReaderStatus'] =
    manualSrValidPass
      ? 'PASSED'
      : manualSrReview?.sourceRevisionHash === activeRevisionHash &&
          manualSrReview.status === 'FAILED'
        ? 'FAILED'
        : manualSrReview?.sourceRevisionHash === activeRevisionHash &&
            manualSrReview.status === 'BLOCKED'
          ? 'BLOCKED'
          : 'MANUAL_REVIEW_PENDING';

  const statusOf = (
    targetId: AccessibilityTargetId,
    applicable = true,
    requireManual = false,
  ): AccessibilityCheckStatus => {
    if (!applicable) return 'NOT_APPLICABLE_WITH_JUSTIFICATION';
    const tf = findings.filter((f) => f.targetId === targetId && f.severity !== 'INFO');
    if (tf.some((f) => f.severity === 'CRITICAL' || f.severity === 'SERIOUS')) return 'FAIL';
    if (
      targetId === 'PH11.3-05' &&
      (unresolvedContrast > 0 || (input.contrastPairs?.length ?? 0) === 0)
    ) {
      return hasRuns && pwContrastFails === 0 ? 'PARTIAL' : 'UNVERIFIED';
    }
    if (targetId === 'PH11.3-06' && manualSrStatus !== 'PASSED') {
      return manualSrStatus === 'FAILED' ? 'FAIL' : manualSrStatus;
    }
    if (requireManual) return hasRuns ? 'MANUAL_REVIEW_PENDING' : 'UNVERIFIED';
    return hasRuns ? 'PASS' : 'UNVERIFIED';
  };

  const targetCoverage: AccessibilityEngineeringReport['targetCoverage'] = {
    'PH11.3-01': {
      status: statusOf('PH11.3-01', true),
      normativeReferences: ['WCAG 2.2 SC 1.3.1', 'SC 4.1.2'],
      summary: `${semanticIssues.length} semantic issue(s) detected.`,
      manualReviewRequired: true,
    },
    'PH11.3-02': {
      status: statusOf('PH11.3-02', true, true),
      normativeReferences: ['WCAG 2.2 SC 2.1.1', 'SC 2.1.2', 'SC 2.4.1', 'SC 2.4.3'],
      summary: 'Keyboard traversal & no-trap checks; manual keyboard-only journey review tracked.',
      manualReviewRequired: true,
    },
    'PH11.3-03': {
      status: statusOf('PH11.3-03', true, true),
      normativeReferences: ['WCAG 2.2 SC 2.4.7', 'SC 2.4.11 (AA)', 'SC 2.4.13 (AAA)'],
      summary: 'Visible & unobscured focus checks distinct from AAA Focus Appearance.',
      manualReviewRequired: true,
    },
    'PH11.3-04': {
      status: statusOf('PH11.3-04', true),
      normativeReferences: ['WCAG 2.2 SC 4.1.2', 'SC 2.5.3'],
      summary: `${nameIssues.length} accessible-name issue(s) detected.`,
      manualReviewRequired: true,
    },
    'PH11.3-05': {
      status: statusOf('PH11.3-05', true),
      normativeReferences: ['WCAG 2.2 SC 1.4.3', 'SC 1.4.11'],
      summary: `Exact unrounded check: ${failingContrast} fail, ${unresolvedContrast} unresolved.`,
      manualReviewRequired: true,
    },
    'PH11.3-06': {
      status: statusOf('PH11.3-06', true, true),
      normativeReferences: ['WCAG 2.2 SC 4.1.2', 'SC 4.1.3'],
      summary: `Accessibility tree != screen reader; manual SR status=${manualSrStatus}.`,
      manualReviewRequired: true,
    },
    'PH11.3-07': {
      status: statusOf('PH11.3-07', hasForms),
      normativeReferences: ['WCAG 2.2 SC 1.3.1', 'SC 3.3.2', 'SC 3.3.7', 'SC 3.3.8'],
      summary: `${formIssues.length} form accessibility issue(s) detected.`,
      manualReviewRequired: hasForms,
    },
    'PH11.3-08': {
      status: statusOf('PH11.3-08', hasForms),
      normativeReferences: ['WCAG 2.2 SC 1.4.1', 'SC 3.3.1', 'SC 3.3.3'],
      summary: 'Text error identification with contextual summary policy.',
      manualReviewRequired: hasForms,
    },
    'PH11.3-09': {
      status: statusOf('PH11.3-09', hasModal, true),
      normativeReferences: ['WAI-ARIA APG Dialog', 'WCAG 2.2 SC 2.4.3'],
      summary: '10-point modal lifecycle; aria-modal alone insufficient.',
      manualReviewRequired: hasModal,
    },
    'PH11.3-10': {
      status: statusOf('PH11.3-10', true),
      normativeReferences: ['WCAG 2.2 SC 2.3.3 (AAA)', 'UIForge Policy'],
      summary: `Motion mode '${arch.contextSummary.reducedMotionMode}' preserves functional state feedback.`,
      manualReviewRequired: true,
    },
    'PH11.3-11': {
      status: statusOf('PH11.3-11', true),
      normativeReferences: ['WCAG 2.2 SC 2.5.8 (AA 24px)', 'SC 2.5.5 (AAA 44px)'],
      summary: `${touchFailures} rendered target(s) below 24×24px minimum.`,
      manualReviewRequired: false,
    },
  };

  const wcagApplicability = buildWcagApplicabilityInventory(
    input,
    hasModal,
    hasForms,
    hasAuth,
    totalContrastFails,
    unresolvedContrast,
    touchFailures,
  );
  const anyFail = Object.values(targetCoverage).some((t) => t.status === 'FAIL');
  const overallStatus: AccessibilityCheckStatus = anyFail
    ? 'FAIL'
    : manualSrStatus === 'MANUAL_REVIEW_PENDING'
      ? 'MANUAL_REVIEW_PENDING'
      : hasRuns
        ? 'PARTIAL'
        : 'UNVERIFIED';

  const body: Omit<AccessibilityEngineeringReport, 'reportId' | 'reportHash'> = {
    $schema: 'https://schemas.uiforge.dev/v1/accessibility-engineering.json',
    contractVersion: '1.0.0',
    engineVersion: UX_INTELLIGENCE_ENGINE_VERSION,
    uxArchitectureId: arch.architectureId,
    uxArchitectureHash: arch.architectureHash,
    ...(interactionReport ? { interactionReportId: interactionReport.reportId } : {}),
    targetStandard: 'WCAG_2_2_AA',
    overallStatus,
    wcagConformanceClaimed: false,
    conformanceDisclaimer:
      'Automated checks, accessibility trees, and zero axe-core violations NEVER prove full WCAG 2.2 AA conformance; human manual assistive-technology review remains mandatory.',
    targetCoverage,
    wcagApplicability,
    semanticHtml: {
      preferredLandmarks: ['header', 'nav', 'main', 'footer'],
      detectedIssues: semanticIssues,
      status: targetCoverage['PH11.3-01']!.status,
    },
    keyboardNavigation: {
      positiveTabindexBanned: true,
      skipLinkRequired: arch.navigation.items.length >= 2,
      tabOrderRule: 'Follow meaningful DOM/task order without positive tabindex or keyboard traps.',
      status: targetCoverage['PH11.3-02']!.status,
    },
    focusVisibility: {
      focusNotObscuredMinRequired: true,
      focusAppearanceAaaNote:
        'WCAG 2.2 SC 2.4.13 Focus Appearance is AAA (not AA normative); SC 2.4.11 Focus Not Obscured (Minimum) is AA.',
      stickyOverlayClearanceRequired: true,
      themesChecked: [...new Set((input.contrastPairs ?? []).map((p) => p.theme))],
      status: targetCoverage['PH11.3-03']!.status,
    },
    accessibleNames: {
      labelInNameRequired: true,
      iconOnlyControlsRequireName: true,
      detectedIssues: nameIssues,
      status: targetCoverage['PH11.3-04']!.status,
    },
    contrast: {
      exactUnroundedComparison: true,
      pairs: contrastPairs,
      unresolvedBackgroundCount: unresolvedContrast,
      failingPairCount: totalContrastFails,
      status: targetCoverage['PH11.3-05']!.status,
    },
    screenReaderCompatibility: {
      accessibilityTreeNotScreenReaderNote:
        'A browser accessibility tree is NOT a screen reader; aria-live presence does NOT prove an announcement was spoken.',
      liveRegionPolicy:
        'Use polite status announcements sparingly and alert strictly for critical errors; verify live speech manually.',
      manualScreenReaderStatus: manualSrStatus,
      status: targetCoverage['PH11.3-06']!.status,
    },
    formAccessibility: {
      redundantEntryChecked: hasForms,
      accessibleAuthChecked: hasAuth,
      detectedIssues: formIssues,
      status: targetCoverage['PH11.3-07']!.status,
    },
    errorIdentification: {
      textIdentifiedNotColorOnly: true,
      errorSummaryMode: arch.forms.some((f) => f.usesErrorSummary)
        ? 'REQUIRED_MULTI_FIELD'
        : hasForms
          ? 'CONTEXTUAL'
          : 'NOT_APPLICABLE',
      status: targetCoverage['PH11.3-08']!.status,
    },
    modalFocusManagement: {
      applicable: hasModal,
      lifecycleChecklist: [
        'Open via pointer or keyboard with accessible name & dialog role.',
        'Move focus inside modal and block inactive background.',
        'Contain Tab/Shift+Tab while open; handle nested overlays cleanly.',
        'Dismiss via Escape or explicit Cancel (preserve confirmation semantics).',
        'Restore focus to trigger (or safe fallback if trigger disappeared) on close.',
      ],
      ariaModalAloneInsufficient: true,
      status: targetCoverage['PH11.3-09']!.status,
    },
    reducedMotion: {
      mode: arch.contextSummary.reducedMotionMode,
      sc233IsAaaNote:
        'WCAG 2.2 SC 2.3.3 Animation from Interactions is AAA (not AA normative); UIForge enforces reduced-motion as an engineering policy.',
      preservesFunctionalStateFeedback: true,
      status: targetCoverage['PH11.3-10']!.status,
    },
    touchTargets: {
      aaMinimumCssPx: 24,
      aaaOrTouchRecommendedCssPx: 44,
      aaPolicyNote:
        'WCAG 2.2 SC 2.5.8 requires 24×24 CSS px (with spacing/inline/essential exceptions); 44×44 CSS px is AAA SC 2.5.5 / touch-ergonomics guidance.',
      measuredFailures: touchFailures,
      status: targetCoverage['PH11.3-11']!.status,
    },
    findings,
    limitations: [
      'Eleven Phase 11.3 dimensions do NOT constitute the entire WCAG 2.2 A/AA standard; consult wcagApplicability inventory.',
      'Static CSS analysis cannot prove photosensitive flash safety, frame-rate smoothness, or spoken screen-reader clarity.',
      'Unresolved gradients, images, and semi-transparent backgrounds remain UNVERIFIED until pixel-sampled in a rendered browser.',
    ],
    integrityNote:
      'SHA-256 reportHash provides tamper-evidence only — NOT cryptographic authentication or WCAG certification.',
  };

  const reportHash = uxSha256(body);
  const reportId = `A11YR-${reportHash.slice(0, 12).toUpperCase()}`;
  return deepFreeze(
    AccessibilityEngineeringReportSchema.parse({ reportId, reportHash, ...body }),
  ) as AccessibilityEngineeringReport;
}
