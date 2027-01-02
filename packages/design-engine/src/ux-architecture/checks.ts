import type {
  UxConfirmationPolicy,
  UxDarkPatternCheck,
  UxEvidenceRef,
  UxFilterArchitecture,
  UxFormArchitecture,
  UxHardConstraintCheck,
  UxInformationArchitecture,
  UxNavigationArchitecture,
  UxPageHierarchy,
  UxPaginationArchitecture,
  UxSearchArchitecture,
  UxSortArchitecture,
  UxUserJourney,
} from '@uiforge/contracts';
import { PHASE05_EVIDENCE } from '../design-context/shared.js';
import type { NormalizedUxContext } from './types.js';

const DARK_PATTERN_CATALOG: ReadonlyArray<{ id: string; label: string; detail: string }> = [
  {
    id: 'DP-01',
    label: 'Hidden cancellation',
    detail: 'Ensure cancellation/abort path stays visible and symmetric with commitment.',
  },
  {
    id: 'DP-02',
    label: 'Misleading confirmation language',
    detail: 'Use unambiguous verb+object labels rather than double negatives or "OK".',
  },
  {
    id: 'DP-03',
    label: 'Preselected optional purchases',
    detail: 'Never pre-check optional add-ons, paid upgrades, or marketing opt-ins.',
  },
  {
    id: 'DP-04',
    label: 'Unclear subscription commitments',
    detail: 'Disclose billing cadence and renewal terms clearly before purchase.',
  },
  {
    id: 'DP-05',
    label: 'Artificial urgency',
    detail: 'Prohibit fabricated countdowns or synthetic scarcity notices.',
  },
  {
    id: 'DP-06',
    label: 'Forced unrelated data collection',
    detail: 'Collect only fields justified by active product functionality.',
  },
  {
    id: 'DP-07',
    label: 'Deceptive button hierarchy',
    detail: 'Keep reject/cancel options legible and visually honest against confirm buttons.',
  },
  {
    id: 'DP-08',
    label: 'Confusing opt-out processes',
    detail: 'Opt-out must not require extra punitive steps compared with opt-in.',
  },
  {
    id: 'DP-09',
    label: 'Unnecessary account creation',
    detail: 'Avoid forced registration when user/guest flow suffices.',
  },
  {
    id: 'DP-10',
    label: 'Hidden fees',
    detail: 'Surface mandatory totals and fees before final review/confirm step.',
  },
  {
    id: 'DP-11',
    label: 'Obscured destructive consequences',
    detail: 'Disclose permanent scope and irreversibility clearly before deletion.',
  },
  {
    id: 'DP-12',
    label: 'Inaccessible privacy choices',
    detail: 'Privacy controls require semantic keyboard-operable labels and contrast.',
  },
  {
    id: 'DP-13',
    label: 'Misleading completion states',
    detail: 'Never report confirmed success before authoritative server acknowledgement.',
  },
];

function clampDetail(text: string): string {
  return text.length <= 360 ? text : `${text.slice(0, 357)}...`;
}

export function evaluateDarkPatterns(
  ctx: NormalizedUxContext,
  confirmations?: ReadonlyArray<UxConfirmationPolicy>,
): UxDarkPatternCheck[] {
  const flaggedMap = new Map(
    (ctx.explicitFlags.hasDarkPatternSignals ?? []).map((s) => [s.patternId, s.detail]),
  );
  const hasCommerce =
    ctx.posture === 'CONSUMER_EXPLORATION' ||
    ctx.spec.productContext.websiteType === 'ecommerce-store' ||
    ctx.spec.productContext.websiteType === 'marketplace' ||
    /\b(?:checkout|subscription|billing|pricing|purchase|cart)\b/.test(ctx.corpusLower);
  const hasCancelOrSub =
    /\b(?:subscription|cancel|account\s+closure|delete\s+account|opt[\s-]?out)\b/.test(
      ctx.corpusLower,
    );
  const hasConfirmPolicies = Boolean(confirmations && confirmations.length > 0);
  const hasClearConfirmLabels = Boolean(
    hasConfirmPolicies &&
    confirmations!.every(
      (c) =>
        c.actionLabel.trim().length >= 4 &&
        !/^(?:ok|yes|submit|continue)$/i.test(c.actionLabel.trim()),
    ),
  );
  const hasDestructiveDisclosure = Boolean(
    confirmations?.some(
      (c) =>
        (c.kind === 'DESTRUCTIVE_CONFIRM' || c.kind === 'IRREVERSIBLE_CONFIRM') &&
        c.consequenceExplanation.length >= 20 &&
        c.affectedObjectScope.length >= 4,
    ),
  );
  const hasPrematureSuccessGuard = Boolean(
    hasConfirmPolicies && confirmations!.every((c) => c.neverShowsPrematureSuccess),
  );

  return DARK_PATTERN_CATALOG.map((p) => {
    const flagged = flaggedMap.get(p.id);
    if (flagged) {
      return {
        patternId: p.id,
        label: p.label,
        status: 'FLAGGED' as const,
        detail: clampDetail(`Flagged manipulative pattern: ${flagged}`),
        guidanceClass: 'INTERNAL_POLICY' as const,
      };
    }
    if ((p.id === 'DP-03' || p.id === 'DP-04' || p.id === 'DP-10') && !hasCommerce) {
      return {
        patternId: p.id,
        label: p.label,
        status: 'NOT_APPLICABLE' as const,
        detail: p.detail,
        guidanceClass: 'INTERNAL_POLICY' as const,
      };
    }
    if (p.id === 'DP-01' && !hasCancelOrSub) {
      return {
        patternId: p.id,
        label: p.label,
        status: 'NOT_APPLICABLE' as const,
        detail: p.detail,
        guidanceClass: 'INTERNAL_POLICY' as const,
      };
    }
    // Emit PASS ONLY where generated UX artifacts directly enforce the structural safeguard.
    if (p.id === 'DP-02' && hasClearConfirmLabels) {
      return {
        patternId: p.id,
        label: p.label,
        status: 'PASS' as const,
        detail: clampDetail(
          `Generated confirmation labels are explicit action phrases. ${p.detail}`,
        ),
        guidanceClass: 'INTERNAL_POLICY' as const,
      };
    }
    if (p.id === 'DP-11' && (!ctx.hasDestructiveActions || hasDestructiveDisclosure)) {
      return {
        patternId: p.id,
        label: p.label,
        status: ctx.hasDestructiveActions ? ('PASS' as const) : ('NOT_APPLICABLE' as const),
        detail: ctx.hasDestructiveActions
          ? clampDetail(
              `Generated destructive confirmation policy discloses scope and consequence. ${p.detail}`,
            )
          : p.detail,
        guidanceClass: 'INTERNAL_POLICY' as const,
      };
    }
    if (p.id === 'DP-13' && hasPrematureSuccessGuard) {
      return {
        patternId: p.id,
        label: p.label,
        status: 'PASS' as const,
        detail: clampDetail(
          `Confirmation policies enforce neverShowsPrematureSuccess=true. ${p.detail}`,
        ),
        guidanceClass: 'INTERNAL_POLICY' as const,
      };
    }
    return {
      patternId: p.id,
      label: p.label,
      status: 'INSUFFICIENT_EVIDENCE' as const,
      detail: clampDetail(
        `INSUFFICIENT_EVIDENCE (absence of flagged signal does not prove absence in live UI/copy): ${p.detail}`,
      ),
      guidanceClass: 'INTERNAL_POLICY' as const,
    };
  });
}

export function buildAccessibilityPolicies(ctx: NormalizedUxContext): UxEvidenceRef[] {
  return [
    {
      id: PHASE05_EVIDENCE.CONTRAST_TEXT_AA,
      guidanceClass: 'WCAG_NORMATIVE',
      rationale:
        'Maintain >= 4.5:1 normal text contrast and >= 3:1 large text contrast (WCAG 2.2 SC 1.4.3).',
      limitations:
        'Architecture policy only; actual contrast MUST be measured in rendered browser verification.',
    },
    {
      id: PHASE05_EVIDENCE.CONTRAST_NON_TEXT_AA,
      guidanceClass: 'WCAG_NORMATIVE',
      rationale:
        'Maintain >= 3:1 non-text contrast for form borders, focus rings, and state indicators (SC 1.4.11).',
    },
    {
      id: PHASE05_EVIDENCE.TARGET_SIZE_AA,
      guidanceClass: 'WCAG_NORMATIVE',
      rationale: 'Enforce >= 24x24 CSS px minimum target size (WCAG 2.2 SC 2.5.8).',
    },
    ...(ctx.pointerType === 'COARSE_TOUCH' || ctx.glovedOperator
      ? [
          {
            id: PHASE05_EVIDENCE.TOUCH_TARGET_44PX,
            guidanceClass: 'EVIDENCE_BASED_USABILITY' as const,
            rationale: ctx.glovedOperator
              ? 'Gloved industrial operator context: exceed 44x44px touch ergonomics with generous spacing.'
              : 'Touch/mobile context: recommend 44x44 CSS px / pt touch targets (WCAG AAA SC 2.5.5 / platform HIG).',
          },
        ]
      : []),
    {
      id: PHASE05_EVIDENCE.FOCUS_VISIBLE,
      guidanceClass: 'WCAG_NORMATIVE',
      rationale: 'Ensure visible keyboard focus indicator on every interactive element (SC 2.4.7).',
    },
    {
      id: PHASE05_EVIDENCE.KEYBOARD_AND_NAME_ROLE_VALUE,
      guidanceClass: 'WCAG_NORMATIVE',
      rationale:
        'Full keyboard operability (SC 2.1.1) and native semantics/accessible names (SC 4.1.2).',
    },
    {
      id: PHASE05_EVIDENCE.MODAL_FOCUS_TRAP,
      guidanceClass: 'APG_PATTERN',
      rationale: 'Modal dialogs trap focus, dismiss via Escape, and restore focus to trigger.',
    },
    {
      id: PHASE05_EVIDENCE.ERROR_MESSAGES,
      guidanceClass: 'EVIDENCE_BASED_USABILITY',
      rationale:
        'Bind validation errors via aria-describedby+aria-invalid and announce status changes via aria-live.',
    },
    {
      id: 'INT-A11Y-STATIC-NOT-WCAG',
      guidanceClass: 'INTERNAL_POLICY',
      rationale:
        'Static UX architecture readiness NEVER proves WCAG 2.2 AA conformance; browser checks + Layer D manual AT review remain mandatory.',
    },
  ];
}

export function evaluateUxHardConstraints(args: {
  ctx: NormalizedUxContext;
  ia: UxInformationArchitecture;
  navigation: UxNavigationArchitecture;
  pageHierarchies: ReadonlyArray<UxPageHierarchy>;
  journeys: ReadonlyArray<UxUserJourney>;
  forms: ReadonlyArray<UxFormArchitecture>;
  confirmations: ReadonlyArray<UxConfirmationPolicy>;
  search: UxSearchArchitecture;
  filtering: UxFilterArchitecture;
  sorting: UxSortArchitecture;
  pagination: UxPaginationArchitecture;
  darkPatterns: ReadonlyArray<UxDarkPatternCheck>;
}): UxHardConstraintCheck[] {
  const { ctx, ia, navigation, journeys, forms, confirmations, darkPatterns } = args;
  const checks: UxHardConstraintCheck[] = [];

  // 1. Upstream stale/tampered/blocked artifacts
  checks.push({
    constraintId: 'UXH-UPSTREAM-INTEGRITY',
    description:
      'Supplied upstream Phase 06–10 artifacts must be valid, un-tampered, and revision-matched.',
    passed: ctx.upstreamValidationBlockers.length === 0,
    nonCompensable: true,
    status: ctx.upstreamValidationBlockers.length === 0 ? 'VERIFIED' : 'VIOLATED',
    detail:
      ctx.upstreamValidationBlockers.length === 0
        ? 'All supplied upstream artifacts matched contract schemas and specification revision.'
        : clampDetail(ctx.upstreamValidationBlockers.join(' ')),
  });

  // 2. Required journey completion reachability
  const unreachableJourneys = journeys.filter((j) => !j.completionReachable);
  checks.push({
    constraintId: 'UXH-JOURNEY-COMPLETION',
    description: 'Every modelled user journey must have a reachable COMPLETION step from ENTRY.',
    passed: unreachableJourneys.length === 0,
    nonCompensable: true,
    status: unreachableJourneys.length === 0 ? 'VERIFIED' : 'VIOLATED',
    detail:
      unreachableJourneys.length === 0
        ? `All ${journeys.length} journey(s) reach an explicit completion state.`
        : clampDetail(
            `Unreachable completion in journey(s): ${unreachableJourneys.map((j) => j.journeyId).join(', ')}.`,
          ),
  });

  // 3. No orphaned required pages / duplicate routes / circular IA
  const iaErrors = ia.issues.filter((i) => i.severity === 'ERROR');
  checks.push({
    constraintId: 'UXH-IA-INTEGRITY',
    description:
      'Information architecture must have zero orphaned required pages, duplicate routes, or parent cycles.',
    passed: iaErrors.length === 0,
    nonCompensable: true,
    status: iaErrors.length === 0 ? 'VERIFIED' : 'VIOLATED',
    detail:
      iaErrors.length === 0
        ? 'IA graph verified DAG/connected across required destinations.'
        : clampDetail(iaErrors.map((e) => `${e.code}: ${e.message}`).join(' ')),
  });

  // 4. Explicit user exclusions honored (e.g. prohibited search/filter/sort/pagination/infinite scroll/motion)
  const violatedExclusions: string[] = [];
  if (ctx.prohibitedFeatures.search && args.search.applicable) violatedExclusions.push('search');
  if (ctx.prohibitedFeatures.filtering && args.filtering.applicable)
    violatedExclusions.push('filtering');
  if (ctx.prohibitedFeatures.sorting && args.sorting.applicable) violatedExclusions.push('sorting');
  if (ctx.prohibitedFeatures.pagination && args.pagination.applicable)
    violatedExclusions.push('pagination');
  if (ctx.prohibitedFeatures.infiniteScroll && args.pagination.strategy === 'INFINITE_SCROLL') {
    violatedExclusions.push('infiniteScroll');
  }
  if (ctx.prohibitedFeatures.modals && confirmations.some((c) => c.requiresModal)) {
    violatedExclusions.push('modals');
  }
  checks.push({
    constraintId: 'UXH-EXPLICIT-EXCLUSIONS',
    description: 'Explicit user exclusions (six-state PROHIBITED intent) must never be violated.',
    passed: violatedExclusions.length === 0,
    nonCompensable: true,
    status: violatedExclusions.length === 0 ? 'VERIFIED' : 'VIOLATED',
    detail:
      violatedExclusions.length === 0
        ? `Honored ${ctx.explicitExclusions.length} explicit exclusion(s).`
        : clampDetail(`Violated explicit exclusion(s): ${violatedExclusions.join(', ')}.`),
  });

  // 5. Safety-critical destructive confirmation (includes bypass dominance checks!)
  const missingConfirm = journeys.flatMap((j) =>
    j.issues.filter(
      (i) => i.code === 'JRN-MISSING-DESTRUCTIVE-CONFIRM' || i.code === 'JRN-DESTRUCTIVE-BYPASS',
    ),
  );
  const needsConfirm = ctx.hasDestructiveActions || ctx.riskProfile === 'CRITICAL';
  const hasConfirmPolicy =
    !needsConfirm ||
    confirmations.some(
      (c) => c.kind === 'DESTRUCTIVE_CONFIRM' || c.kind === 'IRREVERSIBLE_CONFIRM',
    );
  checks.push({
    constraintId: 'UXH-DESTRUCTIVE-SAFEGUARD',
    description:
      'Irreversible or high-risk destructive actions require explicit consequence confirmation.',
    passed: missingConfirm.length === 0 && hasConfirmPolicy,
    nonCompensable: true,
    status: missingConfirm.length === 0 && hasConfirmPolicy ? 'VERIFIED' : 'VIOLATED',
    detail:
      missingConfirm.length === 0 && hasConfirmPolicy
        ? 'Destructive/irreversible workflows enforce confirmation safeguards.'
        : 'Missing confirmation step or policy for destructive/irreversible action.',
  });

  // 6. Form label & hidden-required-field integrity (no unrecoverable submission deadlocks)
  const formErrors = forms.flatMap((f) => f.issues.filter((i) => i.severity === 'ERROR'));
  checks.push({
    constraintId: 'UXH-FORM-USABILITY',
    description:
      'Forms must expose visible labels and never trap submission with hidden required fields.',
    passed: formErrors.length === 0,
    nonCompensable: true,
    status: formErrors.length === 0 ? 'VERIFIED' : 'VIOLATED',
    detail:
      formErrors.length === 0
        ? `${forms.length} form(s) pass visible-label and hidden-required guards.`
        : clampDetail(formErrors.map((e) => `${e.code}: ${e.message}`).join(' ')),
  });

  // 7. No forbidden dark-pattern flags
  const flaggedDp = darkPatterns.filter((d) => d.status === 'FLAGGED');
  checks.push({
    constraintId: 'UXH-NO-DARK-PATTERNS',
    description: 'Manipulative dark patterns must not be embedded in the UX architecture.',
    passed: flaggedDp.length === 0,
    nonCompensable: true,
    status: flaggedDp.length === 0 ? 'VERIFIED' : 'VIOLATED',
    detail:
      flaggedDp.length === 0
        ? 'Zero manipulative dark patterns flagged.'
        : clampDetail(`Flagged dark pattern(s): ${flaggedDp.map((d) => d.patternId).join(', ')}.`),
  });

  // 8. Required component capability availability
  checks.push({
    constraintId: 'UXH-COMPONENT-CAPABILITY',
    description:
      'Explicitly required component capabilities must exist in supplied descriptors or verified implementations.',
    passed: ctx.unavailableComponentGaps.length === 0,
    nonCompensable: true,
    status: ctx.unavailableComponentGaps.length === 0 ? 'VERIFIED' : 'VIOLATED',
    detail:
      ctx.unavailableComponentGaps.length === 0
        ? 'No unavailable required component gaps detected.'
        : clampDetail(
            `Unavailable required component ID(s): ${ctx.unavailableComponentGaps.join(', ')}.`,
          ),
  });

  // 9. Navigation integrity (no duplicate destinations, unlabelled icons, or dropped preserved brownfield links)
  const navErrors = navigation.issues.filter((i) => i.severity === 'ERROR');
  checks.push({
    constraintId: 'UXH-NAV-INTEGRITY',
    description:
      'Navigation must avoid duplicate routes, unlabelled icon-only items, and dropped preserved brownfield routes.',
    passed: navErrors.length === 0,
    nonCompensable: true,
    status: navErrors.length === 0 ? 'VERIFIED' : 'VIOLATED',
    detail:
      navErrors.length === 0
        ? 'Navigation checks passed cleanly.'
        : clampDetail(navErrors.map((e) => `${e.code}: ${e.message}`).join(' ')),
  });

  // 10. Journey loop/dead-end/recovery/completion integrity errors
  const jErrors = journeys.flatMap((j) =>
    j.issues.filter(
      (i) =>
        i.code === 'JRN-DEAD-END' ||
        i.code === 'JRN-UNBOUNDED-LOOP' ||
        i.code === 'JRN-INVALID-TRANSITION' ||
        i.code === 'JRN-ISOLATED-RECOVERY' ||
        i.code === 'JRN-ERROR-AS-COMPLETION',
    ),
  );
  checks.push({
    constraintId: 'UXH-JOURNEY-GRAPH',
    description:
      'User journeys must have zero dead ends, invalid transitions, or unbounded trap loops.',
    passed: jErrors.length === 0,
    nonCompensable: true,
    status: jErrors.length === 0 ? 'VERIFIED' : 'VIOLATED',
    detail:
      jErrors.length === 0
        ? 'All journey graphs are well-formed and exit-reachable.'
        : clampDetail(jErrors.map((e) => `${e.code}: ${e.message}`).join(' ')),
  });

  return checks;
}
