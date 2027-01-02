import type {
  UxConfirmationPolicy,
  UxEmptyStatePolicy,
  UxEmptyStateReason,
  UxErrorKind,
  UxErrorScope,
  UxErrorStatePolicy,
  UxLoadingPattern,
  UxLoadingScenario,
  UxLoadingStatePolicy,
  UxPolicyApplicability,
} from '@uiforge/contracts';
import { PHASE05_EVIDENCE } from '../design-context/shared.js';
import type { NormalizedUxContext } from './types.js';

export function buildEmptyStates(ctx: NormalizedUxContext): UxEmptyStatePolicy[] {
  const mk = (
    reason: UxEmptyStateReason,
    scope: string,
    title: string,
    explanation: string,
    opts: {
      primaryAction?: string;
      secondaryAction?: string;
      recoveryOrResetControl?: string;
      applicability?: UxPolicyApplicability;
      appliesTo?: string;
    } = {},
  ): UxEmptyStatePolicy => ({
    policyId: `EMP-${reason}`,
    reason,
    scope,
    applicability: opts.applicability ?? 'APPLICABLE',
    appliesTo: opts.appliesTo ?? `${ctx.productName}:${scope}`,
    title,
    explanation,
    ...(opts.primaryAction ? { primaryAction: opts.primaryAction } : {}),
    ...(opts.secondaryAction ? { secondaryAction: opts.secondaryAction } : {}),
    ...(opts.recoveryOrResetControl ? { recoveryOrResetControl: opts.recoveryOrResetControl } : {}),
    distinguishedFromError: true,
    noFabricatedRecords: true,
    evidence: [
      {
        id: PHASE05_EVIDENCE.EMPTY_STATES,
        guidanceClass: 'EVIDENCE_BASED_USABILITY',
        rationale:
          'Explains why no data is shown and offers a relevant next action without fabricating sample records or confusing empty state with failure.',
      },
    ],
  });

  const isStaticEditorial =
    (ctx.posture === 'EDITORIAL_READING' || ctx.posture === 'MARKETING_CONVERSION') &&
    !ctx.hasFormsNeed &&
    !ctx.hasSearchNeed;

  const policies: UxEmptyStatePolicy[] = [
    mk(
      'FIRST_USE',
      'workspace',
      'No records yet',
      'Get started by creating or importing your first real item when ready.',
      isStaticEditorial
        ? {
            applicability: 'NOT_APPLICABLE',
            appliesTo: 'Static publication/marketing surface',
          }
        : {
            primaryAction: 'Create first item',
            secondaryAction: 'View setup guide',
            applicability: 'APPLICABLE',
            appliesTo: 'Primary workspace / data view',
          },
    ),
    mk(
      'NO_CONTENT',
      'collection',
      'Nothing here yet',
      'This section currently contains zero records — no error occurred.',
      { applicability: 'APPLICABLE', appliesTo: 'Primary collection/content area' },
    ),
  ];

  if (ctx.hasSearchNeed) {
    policies.push(
      mk(
        'NO_SEARCH_RESULTS',
        'search-results',
        'No matching results',
        'Adjust your query terms or verify spelling; no records matched your search.',
        {
          recoveryOrResetControl: 'Clear search',
        },
      ),
    );
  }
  if (ctx.hasFilterNeed) {
    policies.push(
      mk(
        'NO_FILTER_MATCHES',
        'filtered-list',
        'No records match active filters',
        'Remove or broaden one or more selected filters to view available records.',
        {
          recoveryOrResetControl: 'Clear all filters',
        },
      ),
    );
  }
  if (ctx.posture === 'OPERATIONAL_CONSOLE' || ctx.posture === 'ADMIN_GOVERNANCE') {
    policies.push(
      mk(
        'NO_ASSIGNED_TASKS',
        'queue',
        'No assigned items',
        'You currently have no pending tasks in this queue.',
      ),
      mk(
        'COMPLETED_WORKFLOW',
        'queue',
        'Queue cleared',
        'All current items in this workflow are complete. Check back when new work arrives.',
      ),
    );
  }
  if (ctx.hasPermissionConstraints) {
    policies.push(
      mk(
        'NO_ACCESSIBLE_RECORDS',
        'restricted-view',
        'No accessible records',
        'Your current role does not grant access to items in this view.',
        {
          secondaryAction: 'Request access info',
        },
      ),
    );
  }
  policies.push(
    mk(
      'ARCHIVED_OR_DELETED',
      'detail',
      'Item removed or archived',
      'This record is no longer active. Return to the parent list to continue.',
      {
        recoveryOrResetControl: 'Return to collection',
        applicability:
          ctx.posture === 'OPERATIONAL_CONSOLE' ||
          ctx.posture === 'ADMIN_GOVERNANCE' ||
          ctx.posture === 'EDITORIAL_READING'
            ? 'POTENTIALLY_APPLICABLE'
            : 'UNVERIFIED',
        appliesTo: 'Detail / archive routes',
      },
    ),
    mk(
      'DISABLED_FEATURE',
      'module',
      'Feature unavailable',
      'This capability is disabled for the current workspace configuration.',
      {
        applicability: ctx.explicitExclusions.length > 0 ? 'APPLICABLE' : 'POTENTIALLY_APPLICABLE',
        appliesTo: 'Excluded or feature-gated modules',
      },
    ),
    mk(
      'UNAVAILABLE_DATA',
      'widget',
      'Data temporarily unavailable',
      'No dataset is currently available for this period — distinct from a zero value.',
      {
        applicability:
          ctx.posture === 'OPERATIONAL_CONSOLE' || ctx.posture === 'ADMIN_GOVERNANCE'
            ? 'APPLICABLE'
            : 'NOT_APPLICABLE',
        appliesTo: 'Metrics/reporting widgets',
      },
    ),
  );
  return policies;
}

export function buildErrorStates(ctx: NormalizedUxContext): UxErrorStatePolicy[] {
  const confirmedIdempotent =
    ctx.idempotencyStatus === 'CONFIRMED_IDEMPOTENT' &&
    !ctx.prohibitedFeatures.autoRetryNonIdempotent;
  const nonIdempotent =
    !confirmedIdempotent || ctx.riskProfile === 'HIGH' || ctx.riskProfile === 'CRITICAL';
  const isStaticEditorial =
    (ctx.posture === 'EDITORIAL_READING' || ctx.posture === 'MARKETING_CONVERSION') &&
    !ctx.hasFormsNeed;
  const errorApplicability = (kind: UxErrorKind): UxPolicyApplicability => {
    if (kind === 'FIELD_VALIDATION' || kind === 'SUBMISSION_FAILURE') {
      return ctx.hasFormsNeed ? 'APPLICABLE' : 'NOT_APPLICABLE';
    }
    if (kind === 'AUTH_EXPIRED' || kind === 'PERMISSION_DENIED') {
      return ctx.hasAuthSystem || ctx.hasPermissionConstraints ? 'APPLICABLE' : 'NOT_APPLICABLE';
    }
    if (kind === 'BACKGROUND_JOB') {
      return ctx.hasAsyncProcess ? 'APPLICABLE' : 'NOT_APPLICABLE';
    }
    if (kind === 'INTERRUPTED_PROCESS') {
      return ctx.hasMultiStepFlow || ctx.connectivityProfile !== 'RELIABLE'
        ? 'APPLICABLE'
        : 'NOT_APPLICABLE';
    }
    if (kind === 'STALE_CONFLICT') {
      return ctx.hasFormsNeed ||
        ctx.posture === 'OPERATIONAL_CONSOLE' ||
        ctx.posture === 'ADMIN_GOVERNANCE'
        ? 'POTENTIALLY_APPLICABLE'
        : 'NOT_APPLICABLE';
    }
    if (kind === 'DEPENDENCY_FAILURE' || kind === 'PARTIAL_DATA') {
      return isStaticEditorial ? 'NOT_APPLICABLE' : 'POTENTIALLY_APPLICABLE';
    }
    if (kind === 'NETWORK' || kind === 'TIMEOUT' || kind === 'SERVER') {
      return ctx.hasFormsNeed || !isStaticEditorial ? 'APPLICABLE' : 'POTENTIALLY_APPLICABLE';
    }
    return 'APPLICABLE';
  };
  const mk = (
    kind: UxErrorKind,
    scope: UxErrorScope,
    recoverable: boolean,
    autoRetryAllowed: boolean,
    userTitle: string,
    explanation: string,
    recoveryAction: string,
    ariaLiveRole: 'alert' | 'status' = 'alert',
    escalationGuidance?: string,
  ): UxErrorStatePolicy => ({
    policyId: `ERR-${kind}`,
    kind,
    scope,
    applicability: errorApplicability(kind),
    appliesTo: `${ctx.productName}:${scope.toLowerCase()}`,
    recoverable,
    autoRetryAllowed:
      kind === 'NETWORK'
        ? confirmedIdempotent && autoRetryAllowed
        : nonIdempotent &&
            (kind === 'SUBMISSION_FAILURE' || kind === 'TIMEOUT' || kind === 'UNKNOWN')
          ? false
          : autoRetryAllowed,
    preservesUserInput: true,
    userTitle,
    explanation:
      kind === 'NETWORK' && ctx.idempotencyStatus === 'UNKNOWN'
        ? 'Unable to reach the service. Backend idempotency is UNKNOWN — manual status check/retry required rather than automatic retry.'
        : explanation,
    recoveryAction,
    ...(escalationGuidance ? { escalationGuidance } : {}),
    ariaLiveRole,
    safeDiagnosticRefHint:
      'Display opaque correlation ID only — never stack traces, secrets, PII, or SQL.',
    redactsInternalDetails: true,
    evidence: [
      {
        id: PHASE05_EVIDENCE.ERROR_MESSAGES,
        guidanceClass: 'EVIDENCE_BASED_USABILITY',
        rationale:
          'Scopes failure to the smallest affected unit, explains clearly without internal leakage, and preserves entered data.',
      },
    ],
  });

  return [
    mk(
      'FIELD_VALIDATION',
      'FIELD',
      true,
      false,
      'Check highlighted field',
      'One or more entries need adjustment before continuing.',
      'Fix the field inline and resubmit.',
    ),
    mk(
      'NETWORK',
      'SECTION',
      true,
      !nonIdempotent,
      'Connection interrupted',
      'Unable to reach the service. Your work remains preserved locally.',
      ctx.connectivityProfile !== 'RELIABLE'
        ? 'Queue draft locally or retry when back online.'
        : 'Retry connection.',
    ),
    mk(
      'TIMEOUT',
      'SECTION',
      true,
      false,
      'Request timed out',
      'The operation took longer than expected; confirm status before retrying non-idempotent actions.',
      'Check current status or retry safely.',
    ),
    mk(
      'SERVER',
      'SECTION',
      true,
      false,
      'Service temporarily unavailable',
      'The request could not be completed due to an unexpected service issue.',
      'Retry later or save work.',
      'alert',
      'Share correlation reference with support if issue persists.',
    ),
    mk(
      'AUTH_EXPIRED',
      'WORKFLOW',
      true,
      false,
      'Session expired',
      'Sign in again to continue — preserve draft state where permitted without leaking sensitive values.',
      'Re-authenticate and resume.',
    ),
    mk(
      'PERMISSION_DENIED',
      'PAGE',
      false,
      false,
      'Access restricted',
      'You do not have permission to perform this action or view this record.',
      'Return to an authorized page.',
      'alert',
      'Contact workspace administrator if access is required.',
    ),
    mk(
      'NOT_FOUND',
      'PAGE',
      false,
      false,
      'Page or record not found',
      'The requested item may have moved or been removed.',
      'Navigate back or use available links.',
    ),
    mk(
      'DEPENDENCY_FAILURE',
      'COMPONENT',
      true,
      false,
      'Connected widget unavailable',
      'One component failed to load; unaffected content remains usable.',
      'Retry this widget independently.',
      'status',
    ),
    mk(
      'PARTIAL_DATA',
      'SECTION',
      true,
      false,
      'Partial data shown',
      'Some sources responded while others did not; verify completeness before decisions.',
      'Refresh missing sources.',
      'status',
    ),
    mk(
      'STALE_CONFLICT',
      'WORKFLOW',
      true,
      false,
      'Record changed elsewhere',
      'Another update occurred since you loaded this record.',
      'Review latest version before re-applying changes.',
    ),
    mk(
      'SUBMISSION_FAILURE',
      'WORKFLOW',
      true,
      false,
      'Submission not confirmed',
      'We could not confirm whether your submission succeeded. Do not blindly resubmit irreversible actions.',
      'Verify status before retrying.',
    ),
    mk(
      'BACKGROUND_JOB',
      'COMPONENT',
      true,
      false,
      'Background task failed',
      'A queued task did not complete successfully.',
      'Inspect task status and retry explicitly.',
      'status',
    ),
    mk(
      'INTERRUPTED_PROCESS',
      'WORKFLOW',
      true,
      false,
      'Process interrupted',
      'The workflow stopped before completion. Preserved steps remain available.',
      'Resume from last confirmed step.',
    ),
    mk(
      'UNKNOWN',
      'SECTION',
      true,
      false,
      'Something went wrong',
      'An unexpected condition occurred. No internal details were exposed.',
      'Retry once safely or contact support.',
    ),
  ];
}

export function buildLoadingStates(ctx: NormalizedUxContext): UxLoadingStatePolicy[] {
  const zeroMotion = ctx.reducedMotionMode === 'ZERO_MOTION';
  const reduced = ctx.reducedMotionMode !== 'STANDARD';
  const knownProg = Boolean(ctx.explicitFlags.knownProgressAvailable);
  const pickPattern = (normal: UxLoadingPattern): UxLoadingPattern =>
    zeroMotion ? 'STATIC_REDUCED_MOTION' : normal;

  const loadingApplicability = (scenario: UxLoadingScenario): UxPolicyApplicability => {
    if (scenario === 'SEARCH') return ctx.hasSearchNeed ? 'APPLICABLE' : 'NOT_APPLICABLE';
    if (scenario === 'PAGINATION') return ctx.hasPaginationNeed ? 'APPLICABLE' : 'NOT_APPLICABLE';
    if (scenario === 'INLINE_ACTION')
      return ctx.hasFormsNeed || ctx.hasDestructiveActions ? 'APPLICABLE' : 'NOT_APPLICABLE';
    if (scenario === 'UPLOAD_OR_PROCESSING' || scenario === 'LONG_RUNNING_TASK') {
      return ctx.hasAsyncProcess ? 'APPLICABLE' : 'NOT_APPLICABLE';
    }
    if (scenario === 'KNOWN_PROGRESS') {
      return knownProg || ctx.hasAsyncProcess ? 'APPLICABLE' : 'NOT_APPLICABLE';
    }
    if (scenario === 'BACKGROUND_REFRESH' || scenario === 'PARTIAL_LOAD') {
      return ctx.posture === 'OPERATIONAL_CONSOLE' || ctx.posture === 'ADMIN_GOVERNANCE'
        ? 'APPLICABLE'
        : 'NOT_APPLICABLE';
    }
    if (scenario === 'STALE_CACHE') {
      return ctx.connectivityProfile !== 'RELIABLE' ? 'APPLICABLE' : 'POTENTIALLY_APPLICABLE';
    }
    return 'APPLICABLE';
  };
  const mk = (
    scenario: UxLoadingScenario,
    normal: UxLoadingPattern,
    preservesExistingContent: boolean,
    preventsDuplicateSubmit: boolean,
    timeoutRecoveryHint: string,
    proposedDelayThresholdMs?: number,
    timingRationale?: string,
  ): UxLoadingStatePolicy => ({
    policyId: `LOD-${scenario}`,
    scenario,
    pattern: pickPattern(normal),
    applicability: loadingApplicability(scenario),
    appliesTo: `${ctx.productName}:${scenario.toLowerCase()}`,
    reducedMotionFallback: 'STATIC_REDUCED_MOTION',
    preservesExistingContent,
    fabricatesProgress: false,
    preventsLayoutShift: true,
    preventsDuplicateSubmit,
    staleResponseGuard: true,
    timeoutRecoveryHint,
    ...(proposedDelayThresholdMs !== undefined ? { proposedDelayThresholdMs } : {}),
    ...(timingRationale ? { timingRationale } : {}),
    evidence: [
      {
        id: PHASE05_EVIDENCE.MOTION_CURVES,
        guidanceClass: reduced ? 'WCAG_NORMATIVE' : 'CONTEXTUAL_RECOMMENDATION',
        rationale: zeroMotion
          ? 'Zero-motion policy active: replace animated skeletons/spinners with static status indicators (no invented animation durations).'
          : 'Avoids distracting motion under prefers-reduced-motion and prevents blank-screen/layout-shift flicker.',
      },
    ],
  });

  return [
    mk(
      'INITIAL_LOAD',
      'SKELETON',
      false,
      false,
      'Surface timeout error + Retry action after configurable threshold.',
      zeroMotion ? 0 : 150,
      zeroMotion
        ? 'Static feedback immediately without motion.'
        : 'Optional configurable anti-flash threshold; tune to real latency.',
    ),
    mk(
      'BACKGROUND_REFRESH',
      'PRESERVE_EXISTING_CONTENT',
      true,
      false,
      'Keep stale data visible with last-updated timestamp and Retry.',
    ),
    mk(
      'INLINE_ACTION',
      'INLINE_PENDING',
      true,
      true,
      'Disable duplicate clicks while preserving button width; surface error on timeout.',
    ),
    mk(
      'PROGRESSIVE_CONTENT',
      'PROGRESSIVE_REVEAL',
      true,
      false,
      'Render critical blocks first; disclose failed secondary blocks independently.',
    ),
    mk(
      'KNOWN_PROGRESS',
      knownProg ? 'DETERMINATE_PROGRESS' : 'SPINNER',
      true,
      true,
      knownProg
        ? 'Show actual measured bytes/items ratio only; never fabricate ETA.'
        : 'Measured progress unavailable — do NOT fabricate percentages.',
    ),
    mk(
      'UNKNOWN_DURATION',
      'SPINNER',
      true,
      true,
      'Expose honest elapsed state without fabricated percentage or countdown.',
    ),
    mk(
      'PAGINATION',
      'PRESERVE_EXISTING_CONTENT',
      true,
      true,
      'Keep current page visible or show inline loading indicator until next page commits.',
    ),
    mk(
      'SEARCH',
      'INLINE_PENDING',
      true,
      false,
      'Cancel stale query tokens so slower old responses cannot overwrite newer query results.',
      zeroMotion ? 0 : 200,
      'Configurable debounce proposal aligned with backend search latency.',
    ),
    mk(
      'UPLOAD_OR_PROCESSING',
      knownProg ? 'DETERMINATE_PROGRESS' : 'BACKGROUND_STATUS',
      true,
      true,
      'Allow cancel/retry safely; distinguish upload accepted from processing finished.',
    ),
    mk(
      'STALE_CACHE',
      'BACKGROUND_STATUS',
      true,
      false,
      'Label cached data clearly as stale during offline/revalidation periods.',
    ),
    mk(
      'PARTIAL_LOAD',
      'PROGRESSIVE_REVEAL',
      true,
      false,
      'Render completed widgets immediately and isolate pending/failed slots.',
    ),
    mk(
      'LONG_RUNNING_TASK',
      'BACKGROUND_STATUS',
      true,
      true,
      'Provide explicit job reference and non-blocking status tracking with manual refresh.',
    ),
  ];
}

export function buildConfirmationPolicies(ctx: NormalizedUxContext): UxConfirmationPolicy[] {
  const canUndo = Boolean(ctx.backendCapabilities.supportsUndo);
  const policies: UxConfirmationPolicy[] = [
    {
      policyId: 'CNF-ACK',
      actionLabel: 'Save preference / minor update',
      kind: canUndo ? 'REVERSIBLE_UNDO' : 'ACKNOWLEDGEMENT',
      applicability:
        ctx.hasFormsNeed ||
        ctx.posture === 'OPERATIONAL_CONSOLE' ||
        ctx.posture === 'ADMIN_GOVERNANCE'
          ? 'APPLICABLE'
          : 'POTENTIALLY_APPLICABLE',
      appliesTo: 'Reversible settings/preference updates',
      riskLevel: 'LOW',
      reversible: true,
      requiresModal: false,
      requiresTypeToConfirm: false,
      consequenceExplanation:
        'Minor reversible update — do NOT interrupt flow with a modal confirmation.',
      affectedObjectScope: 'Single preference or reversible item',
      safeCancelLabel: canUndo ? 'Undo' : 'Close',
      distinguishesAcceptedFromCompleted: true,
      neverShowsPrematureSuccess: true,
      avoidsUnsafeAutoResubmit: true,
      evidence: [
        {
          id: PHASE05_EVIDENCE.OPTIMISTIC_UI_GUARD,
          guidanceClass: 'EVIDENCE_BASED_USABILITY',
          rationale:
            'Reserve modal interruption for high-risk or irreversible operations; prefer lightweight undo on reversible actions.',
        },
      ],
    },
    {
      policyId: 'CNF-COMPLETE',
      actionLabel: 'Confirmed submission',
      kind: 'COMPLETION',
      applicability:
        ctx.hasFormsNeed || ctx.hasAsyncProcess || ctx.hasDestructiveActions
          ? 'APPLICABLE'
          : 'NOT_APPLICABLE',
      appliesTo: 'Primary form or workflow submission',
      riskLevel: 'MEDIUM',
      reversible: false,
      requiresModal: false,
      requiresTypeToConfirm: false,
      consequenceExplanation:
        'Displays explicit confirmed completion ONLY after authoritative server acknowledgement.',
      affectedObjectScope: 'Submitted record',
      safeCancelLabel: 'Return',
      distinguishesAcceptedFromCompleted: true,
      neverShowsPrematureSuccess: true,
      avoidsUnsafeAutoResubmit: true,
      evidence: [
        {
          id: PHASE05_EVIDENCE.OPTIMISTIC_UI_GUARD,
          guidanceClass: 'EVIDENCE_BASED_USABILITY',
          rationale:
            'Never show success before confirmed server response; distinguish accepted-pending from completed.',
        },
      ],
    },
  ];

  if (ctx.hasAsyncProcess) {
    policies.push({
      policyId: 'CNF-DELAYED',
      actionLabel: 'Background export / settlement',
      kind: 'DELAYED_PENDING',
      applicability: 'APPLICABLE',
      appliesTo: 'Asynchronous background job submission',
      riskLevel: 'MEDIUM',
      reversible: false,
      requiresModal: false,
      requiresTypeToConfirm: false,
      consequenceExplanation:
        'Request accepted for asynchronous processing; completion is pending external confirmation.',
      affectedObjectScope: 'Queued job',
      safeCancelLabel: 'View status',
      distinguishesAcceptedFromCompleted: true,
      neverShowsPrematureSuccess: true,
      avoidsUnsafeAutoResubmit: true,
      evidence: [
        {
          id: PHASE05_EVIDENCE.OPTIMISTIC_UI_GUARD,
          guidanceClass: 'INTERNAL_POLICY',
          rationale: 'Avoids conflating HTTP 202 request acceptance with completed business state.',
        },
      ],
    });
  }

  if (ctx.hasDestructiveActions || ctx.riskProfile === 'HIGH' || ctx.riskProfile === 'CRITICAL') {
    const critical = ctx.riskProfile === 'CRITICAL';
    const requiresTypeToConfirm =
      critical &&
      (ctx.explicitFlags.requiresDestructiveActions === true || ctx.taskFrequency !== 'CONTINUOUS');
    policies.push({
      policyId: 'CNF-DESTRUCTIVE',
      actionLabel: ctx.explicitFlags.destructiveActionLabel ?? 'Permanent / high-risk action',
      kind: critical ? 'IRREVERSIBLE_CONFIRM' : 'DESTRUCTIVE_CONFIRM',
      applicability: 'APPLICABLE',
      appliesTo: ctx.explicitFlags.destructiveObjectScope ?? 'High-risk/irreversible action',
      riskLevel: ctx.riskProfile === 'LOW' ? 'HIGH' : ctx.riskProfile,
      reversible: false,
      requiresModal: !ctx.prohibitedFeatures.modals,
      requiresTypeToConfirm,
      consequenceExplanation:
        'Explains exact permanent consequences, affected object scope, and absence of undo BEFORE execution.',
      affectedObjectScope:
        ctx.explicitFlags.destructiveObjectScope ?? 'Target resource specified by active workflow',
      safeCancelLabel: 'Cancel and keep unchanged',
      distinguishesAcceptedFromCompleted: true,
      neverShowsPrematureSuccess: true,
      avoidsUnsafeAutoResubmit: true,
      evidence: [
        {
          id: PHASE05_EVIDENCE.MODAL_FOCUS_TRAP,
          guidanceClass: 'APG_PATTERN',
          rationale:
            'Confirmation modal moves focus inside, traps Tab/Shift+Tab, cancels on Escape, and restores focus to trigger.',
        },
        {
          id: PHASE05_EVIDENCE.OPTIMISTIC_UI_GUARD,
          guidanceClass: 'EVIDENCE_BASED_USABILITY',
          rationale:
            'Strictly prohibits unconfirmed optimistic execution on irreversible/high-risk financial or destructive operations.',
        },
      ],
    });
  }

  return policies;
}
