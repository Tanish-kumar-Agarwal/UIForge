import {
  InteractionActionObservationSchema,
  InteractionIntelligenceReportSchema,
  type InteractionActionObservation,
  type InteractionCategory,
  type InteractionDefectKind,
  type InteractionEvidenceStatus,
  type InteractionFailureKind,
  type InteractionFinding,
  type InteractionIntelligenceReport,
  type InteractionInventoryItem,
  type InteractionRecoveryOption,
  type InteractionTargetId,
  type UxArchitecture,
} from '@uiforge/contracts';
import { deepFreeze } from '../design-context/shared.js';
import { uxSha256 } from '../ux-architecture/normalizer.js';
import {
  validateOperationStateSnapshot,
  validateOperationTransition,
  verifyUxArchitectureIntegrity,
} from '../ux-architecture/index.js';
import {
  UX_INTELLIGENCE_ENGINE_VERSION,
  clampStr,
  shortHashId,
  type Phase11PipelineInput,
} from './types.js';

function sanitizeIxId(raw: string): string {
  const cleaned = raw
    .toUpperCase()
    .replace(/[^A-Z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 56);
  return `IX-${cleaned.length >= 3 ? cleaned : 'CTRL'}`;
}

function buildFailureModes(
  arch: UxArchitecture,
  isDestructive: boolean,
  hasAuth: boolean,
): InteractionInventoryItem['failureModes'] {
  const idemp = arch.contextSummary.idempotencyStatus ?? 'UNKNOWN';
  const safeAutoRetry = idemp === 'CONFIRMED_IDEMPOTENT' && !isDestructive;
  const mk = (
    kind: InteractionFailureKind,
    autoRetry: boolean,
    msg: string,
    recovery: InteractionRecoveryOption[],
    preservesInput = true,
  ) => ({
    kind,
    preservesUserInput: preservesInput,
    autoRetryAllowed: autoRetry,
    idempotencyStatus: idemp,
    userMessagePolicy: msg,
    rollsBackOptimisticState: true,
    recoveryOptions: recovery,
  });

  const modes = [
    mk(
      'VALIDATION_REJECTION',
      false,
      'Identify invalid inputs in text without clearing valid entries.',
      ['CORRECT_AND_RESUBMIT'],
    ),
    mk(
      'NETWORK_FAILURE',
      safeAutoRetry,
      safeAutoRetry
        ? 'Connection interrupted on confirmed idempotent operation; offer safe retry.'
        : 'Connection interrupted; idempotency unconfirmed or non-idempotent — verify status before retrying.',
      safeAutoRetry
        ? ['SAFE_RETRY', 'CANCEL']
        : ['RECOVER_DRAFT_INPUT', 'CANCEL', 'CONTACT_SUPPORT'],
    ),
    mk(
      'TIMEOUT',
      false,
      'Request timed out; distinguish unknown completion from definite failure.',
      ['RECOVER_DRAFT_INPUT', 'CANCEL'],
    ),
    mk('NOT_FOUND', false, 'Requested resource is unavailable or removed.', [
      'RETURN_PREVIOUS_STEP',
      'ALTERNATIVE_WORKFLOW',
    ]),
    mk(
      'CONFLICT',
      false,
      'Concurrent update detected; present latest state before reapplying edits.',
      ['RESTORE_SELECTION', 'CORRECT_AND_RESUBMIT'],
    ),
    mk(
      'RATE_LIMITED',
      false,
      'Temporarily throttled; explain wait without looping automated retries.',
      ['CANCEL', 'ALTERNATIVE_WORKFLOW'],
    ),
    mk('SERVER_FAILURE', false, 'Service failure without stack traces, secrets, or SQL leakage.', [
      'RECOVER_DRAFT_INPUT',
      'CONTACT_SUPPORT',
    ]),
    mk(
      'PARTIAL_FAILURE',
      false,
      'Disclose succeeded vs failed items clearly without overwriting valid state.',
      ['CONTINUE_AFTER_RECOVERY', 'CANCEL'],
    ),
    mk(
      'CANCELLED',
      false,
      'User cancelled cleanly; ensure no late background mutation overwrites state.',
      ['RETURN_PREVIOUS_STEP', 'CONTINUE_AFTER_RECOVERY'],
    ),
    mk('UNKNOWN', false, 'Unexpected failure with opaque reference only.', [
      'RECOVER_DRAFT_INPUT',
      'CONTACT_SUPPORT',
    ]),
  ];
  if (hasAuth) {
    modes.push(
      mk('UNAUTHORIZED', false, 'Authentication required; do not fake client-side success.', [
        'REAUTHENTICATE',
        'CANCEL',
      ]),
      mk('PERMISSION_DENIED', false, 'Server rejected action; explain access gap honestly.', [
        'REQUEST_PERMISSION',
        'ALTERNATIVE_WORKFLOW',
      ]),
      mk(
        'SESSION_EXPIRED',
        false,
        'Session expired; reauthenticate without leaking sensitive draft values.',
        ['REAUTHENTICATE', 'RECOVER_DRAFT_INPUT'],
      ),
    );
  }
  return modes;
}

function buildInventory(input: Phase11PipelineInput): InteractionInventoryItem[] {
  const arch = input.uxArchitecture;
  const items: InteractionInventoryItem[] = [];
  const seenIds = new Set<string>();
  const verifiedSet = new Set(arch.upstreamProvenance.verifiedComponentIds);
  const conceptualSet = new Set(arch.upstreamProvenance.conceptualOnlyComponentIds);
  const dsRefs = [...arch.upstreamProvenance.designSystemRefs];
  const zeroMotion = arch.contextSummary.reducedMotionMode === 'ZERO_MOTION';
  const hasAuth =
    arch.contextSummary.posture === 'AUTHENTICATION_SECURITY' ||
    arch.contextSummary.posture === 'ADMIN_GOVERNANCE' ||
    arch.errorStates.some((e) => e.kind === 'AUTH_EXPIRED' && e.applicability === 'APPLICABLE');

  const provFor = (componentId?: string): InteractionInventoryItem['componentProvenance'] => {
    if (!componentId) return 'UNINSPECTED_RUNTIME';
    if (verifiedSet.has(componentId)) return 'PRODUCTION_VERIFIED';
    if (conceptualSet.has(componentId)) return 'CONCEPTUAL_DESCRIPTOR';
    return 'UNINSPECTED_RUNTIME';
  };

  const pushUnique = (item: InteractionInventoryItem) => {
    let id = item.interactionId;
    let suffix = 2;
    while (seenIds.has(id)) {
      id = sanitizeIxId(`${item.interactionId}-${suffix++}`);
    }
    seenIds.add(id);
    items.push({ ...item, interactionId: id });
  };

  const defaultPageId = arch.informationArchitecture.destinations[0]?.id ?? 'DST-HOME';
  const defaultJourneyId = arch.userJourneys[0]?.journeyId;

  // 1. Navigation items
  for (const nav of arch.navigation.items) {
    pushUnique({
      interactionId: sanitizeIxId(`NAV-${nav.id}`),
      pageId: nav.id.replace(/^NAV-/, ''),
      ...(defaultJourneyId ? { journeyId: defaultJourneyId } : {}),
      componentProvenance: 'UNINSPECTED_RUNTIME',
      category: 'NAVIGATION',
      semanticRole:
        nav.semanticElement === 'LINK' ? 'link' : nav.semanticElement === 'TAB' ? 'tab' : 'button',
      accessibleNameRequirement: nav.accessibleName,
      userGoal: `Navigate to ${nav.label}`,
      actionIntent: `Open canonical destination ${nav.route ?? nav.label}`,
      criticality: nav.brownfieldDisposition === 'PRESERVE' ? 'CRITICAL' : 'HIGH',
      preconditions: nav.permissionHint
        ? ['Server-side role authorization required.']
        : ['Navigation destination exists.'],
      supportedModalities: ['POINTER', 'KEYBOARD', 'TOUCH', 'ASSISTIVE_TECH', 'VOICE_LABEL'],
      pointerBehavior: {
        applicable: true,
        activationTrigger: 'click',
        requiresEnabledTarget: true,
        expectedEffect: `Route transitions to ${nav.route ?? nav.label} with meaningful content rendered.`,
        preservesUnrelatedState: true,
        duplicateSubmitGuard: false,
        targetRecordScoped: false,
      },
      keyboardBehavior: {
        applicable: true,
        activationKeys: nav.semanticElement === 'LINK' ? ['Enter'] : ['Enter', 'Space'],
        navigationKeys:
          nav.semanticElement === 'TAB'
            ? ['ArrowLeft', 'ArrowRight', 'Home', 'End']
            : ['Tab', 'Shift+Tab'],
        dismissKeys: [],
        focusManagementRule:
          'Update aria-current="page" and move focus logically on route navigation.',
        pointerOnlyAlternativeRequired: false,
      },
      loadingBehavior: {
        applicable: true,
        proportionalPattern: zeroMotion ? 'STATIC_REDUCED_MOTION' : 'PRESERVE_EXISTING_CONTENT',
        fabricatesProgress: false,
        operationIdRequired: true,
        exactTokenMatchRequired: true,
        cancellationSupported: true,
        reducedMotionSafe: true,
        liveAnnouncementMode: 'POLITE_DEBOUNCED',
      },
      failureModes: buildFailureModes(arch, false, hasAuth),
      stateVisibility: {
        visualCue: 'Active route indicator plus visible destination heading',
        semanticStateAttribute: 'aria-current="page"',
        nonColorOnly: true,
        distinguishesAcceptedPendingCompleted: true,
        focusRemainsLogical: true,
      },
      stateTransitions: ['INITIAL', 'READY', 'LOADING', 'ERROR', 'SUCCESS'],
      successCriteria: ['Destination content renders cleanly and browser history updates.'],
      failureCriteria: ['Dead href="#" link, 404 without recovery, or broken focus.'],
      designSystemRefs: dsRefs,
      verificationScenarioIds: [`SCN-${sanitizeIxId(`NAV-${nav.id}`)}`],
      evidenceStatus: 'CONCEPTUAL_SPEC_ONLY',
    });
  }

  // 2. Forms & submissions
  for (const form of arch.forms) {
    const isDestructive = form.pattern === 'DESTRUCTIVE_CONFIRMATION';
    const isTransfer = form.pattern === 'TRANSFER_PAYMENT';
    const cat: InteractionCategory = isDestructive
      ? 'CONFIRMATION'
      : form.pattern === 'AUTHENTICATION'
        ? 'AUTH_SESSION'
        : form.isMultiStep
          ? 'MULTI_STEP_WORKFLOW'
          : 'FORM_SUBMIT';
    for (const f of form.fields) {
      pushUnique({
        interactionId: sanitizeIxId(`FLD-${form.formId}-${f.fieldId}`),
        pageId: form.pageId ?? defaultPageId,
        ...(defaultJourneyId ? { journeyId: defaultJourneyId } : {}),
        componentProvenance: 'UNINSPECTED_RUNTIME',
        category: 'FORM_INPUT',
        semanticRole:
          f.inputType === 'select'
            ? 'combobox'
            : f.inputType === 'checkbox'
              ? 'checkbox'
              : f.inputType === 'radio'
                ? 'radio'
                : 'textbox',
        accessibleNameRequirement: f.label,
        userGoal: f.purpose,
        actionIntent: `Enter or select value for ${f.label}`,
        criticality: f.required ? 'HIGH' : 'MEDIUM',
        preconditions: f.conditionalDependsOn
          ? [`Conditional field '${f.conditionalDependsOn}' active.`]
          : ['Form visible and enabled.'],
        supportedModalities: ['POINTER', 'KEYBOARD', 'TOUCH', 'ASSISTIVE_TECH', 'VOICE_LABEL'],
        pointerBehavior: {
          applicable: true,
          activationTrigger: 'focus-input',
          requiresEnabledTarget: true,
          expectedEffect: `Control updates value for '${f.fieldId}' without losing sibling inputs.`,
          preservesUnrelatedState: true,
          duplicateSubmitGuard: false,
          targetRecordScoped: false,
        },
        keyboardBehavior: {
          applicable: true,
          activationKeys:
            f.inputType === 'checkbox' || f.inputType === 'radio' ? ['Space'] : ['Enter'],
          navigationKeys:
            f.inputType === 'radio'
              ? ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']
              : ['Tab', 'Shift+Tab'],
          dismissKeys: f.inputType === 'select' ? ['Escape'] : [],
          focusManagementRule:
            'Permanent visible <label> associated with control; focus remains stable on error.',
          pointerOnlyAlternativeRequired: false,
        },
        loadingBehavior: {
          applicable: false,
          proportionalPattern: 'NONE_IMMEDIATE',
          fabricatesProgress: false,
          operationIdRequired: true,
          exactTokenMatchRequired: true,
          cancellationSupported: true,
          reducedMotionSafe: true,
          liveAnnouncementMode: 'NONE',
        },
        failureModes: buildFailureModes(arch, false, hasAuth),
        stateVisibility: {
          visualCue: 'Clear error border and inline remediation text',
          semanticStateAttribute: 'aria-invalid + aria-describedby',
          nonColorOnly: true,
          distinguishesAcceptedPendingCompleted: false,
          focusRemainsLogical: true,
        },
        stateTransitions: ['INITIAL', 'READY', 'EDITING', 'VALIDATING', 'INVALID'],
        successCriteria: ['Value accepted and associated with accessible label.'],
        failureCriteria: ['Placeholder-only label, hidden required block, or silent rejection.'],
        designSystemRefs: dsRefs,
        verificationScenarioIds: [`SCN-${sanitizeIxId(`FRM-${form.formId}`)}`],
        evidenceStatus: 'CONCEPTUAL_SPEC_ONLY',
      });
    }
    pushUnique({
      interactionId: sanitizeIxId(`SUB-${form.formId}`),
      pageId: form.pageId ?? defaultPageId,
      ...(defaultJourneyId ? { journeyId: defaultJourneyId } : {}),
      componentProvenance: provFor('CMP-INT-BUTTON'),
      category: cat,
      semanticRole: 'button',
      accessibleNameRequirement: `Submit ${form.title}`,
      userGoal: `Complete ${form.title}`,
      actionIntent: isDestructive
        ? 'Execute confirmed irreversible operation'
        : isTransfer
          ? 'Submit payment/transfer instruction safely'
          : `Submit ${form.title}`,
      criticality: 'CRITICAL',
      preconditions: [
        'Required visible fields valid.',
        ...(isDestructive ? ['Explicit confirmation completed.'] : []),
      ],
      supportedModalities: ['POINTER', 'KEYBOARD', 'TOUCH', 'ASSISTIVE_TECH', 'VOICE_LABEL'],
      pointerBehavior: {
        applicable: true,
        activationTrigger: 'click',
        requiresEnabledTarget: true,
        expectedEffect: `Authoritative server submission completes or rolls back safely with input preserved.`,
        preservesUnrelatedState: true,
        duplicateSubmitGuard: true,
        targetRecordScoped: isDestructive || isTransfer,
      },
      keyboardBehavior: {
        applicable: true,
        activationKeys: ['Enter', 'Space'],
        navigationKeys: ['Tab', 'Shift+Tab'],
        dismissKeys: isDestructive ? ['Escape'] : [],
        focusManagementRule:
          'Focus moves to error summary/first invalid field on rejection or confirmation region on success.',
        pointerOnlyAlternativeRequired: false,
      },
      loadingBehavior: {
        applicable: true,
        proportionalPattern: zeroMotion ? 'STATIC_REDUCED_MOTION' : 'INLINE_PENDING',
        fabricatesProgress: false,
        operationIdRequired: true,
        exactTokenMatchRequired: true,
        cancellationSupported: !isDestructive,
        reducedMotionSafe: true,
        liveAnnouncementMode: 'BUSY_REGION',
      },
      failureModes: buildFailureModes(arch, isDestructive || isTransfer, hasAuth),
      stateVisibility: {
        visualCue: 'Clear pending -> confirmed/error status distinct from request accepted',
        semanticStateAttribute: 'aria-busy + role="status|alert"',
        nonColorOnly: true,
        distinguishesAcceptedPendingCompleted: true,
        focusRemainsLogical: true,
      },
      stateTransitions: ['READY', 'EDITING', 'VALIDATING', 'PENDING', 'SUCCESS', 'ERROR'],
      successCriteria: ['Server-confirmed outcome visible; duplicate rapid clicks suppressed.'],
      failureCriteria: ['Empty handler, fake success on HTTP 500, or lost input on failure.'],
      designSystemRefs: dsRefs,
      verificationScenarioIds: [`SCN-${sanitizeIxId(`SUB-${form.formId}`)}`],
      evidenceStatus: 'CONCEPTUAL_SPEC_ONLY',
    });
  }

  // 3. Search, Filter, Sort, Pagination
  if (arch.search.applicable) {
    pushUnique({
      interactionId: 'IX-DATA-SEARCH',
      pageId: defaultPageId,
      componentProvenance: 'UNINSPECTED_RUNTIME',
      category: 'SEARCH',
      semanticRole: 'searchbox',
      accessibleNameRequirement: 'Search records',
      userGoal: 'Find matching records quickly',
      actionIntent: 'Execute query and reset pagination cleanly',
      criticality: 'HIGH',
      preconditions: [`Backend status: ${arch.search.backendStatus}.`],
      supportedModalities: ['POINTER', 'KEYBOARD', 'TOUCH', 'ASSISTIVE_TECH'],
      pointerBehavior: {
        applicable: true,
        activationTrigger: 'input-or-submit',
        requiresEnabledTarget: true,
        expectedEffect: 'Results reflect active query; pagination resets to page 1.',
        preservesUnrelatedState: true,
        duplicateSubmitGuard: false,
        targetRecordScoped: false,
      },
      keyboardBehavior: {
        applicable: true,
        activationKeys: ['Enter'],
        navigationKeys: ['Tab', 'Shift+Tab'],
        dismissKeys: ['Escape'],
        focusManagementRule:
          'Keep focus in search input during debounced typing; Escape clears where safe.',
        pointerOnlyAlternativeRequired: false,
      },
      loadingBehavior: {
        applicable: true,
        proportionalPattern: zeroMotion ? 'STATIC_REDUCED_MOTION' : 'INLINE_PENDING',
        fabricatesProgress: false,
        operationIdRequired: true,
        exactTokenMatchRequired: true,
        cancellationSupported: true,
        reducedMotionSafe: true,
        liveAnnouncementMode: 'POLITE_DEBOUNCED',
      },
      failureModes: buildFailureModes(arch, false, hasAuth),
      stateVisibility: {
        visualCue: 'Visible query value, match/zero-match feedback, and Clear control',
        semanticStateAttribute: 'aria-live="polite"',
        nonColorOnly: true,
        distinguishesAcceptedPendingCompleted: true,
        focusRemainsLogical: true,
      },
      stateTransitions: ['READY', 'LOADING', 'EMPTY', 'ERROR', 'STALE'],
      successCriteria: ['Stale older search response never overwrites newer query results.'],
      failureCriteria: ['Race overwrite or fabricated matches on empty result.'],
      designSystemRefs: dsRefs,
      verificationScenarioIds: ['SCN-DATA-SEARCH'],
      evidenceStatus: 'CONCEPTUAL_SPEC_ONLY',
    });
  }
  if (arch.filtering.applicable) {
    pushUnique({
      interactionId: 'IX-DATA-FILTER',
      pageId: defaultPageId,
      componentProvenance: 'UNINSPECTED_RUNTIME',
      category: 'FILTERING',
      semanticRole: 'group',
      accessibleNameRequirement: 'Filter records',
      userGoal: 'Narrow records with AND/OR facet semantics',
      actionIntent: 'Apply or clear filter groups and reset page/cursor to 1',
      criticality: 'HIGH',
      preconditions: ['Filter options reflect available fields.'],
      supportedModalities: ['POINTER', 'KEYBOARD', 'TOUCH', 'ASSISTIVE_TECH'],
      pointerBehavior: {
        applicable: true,
        activationTrigger: 'click',
        requiresEnabledTarget: true,
        expectedEffect: 'Displayed items match active filter chips; pagination resets.',
        preservesUnrelatedState: true,
        duplicateSubmitGuard: false,
        targetRecordScoped: false,
      },
      keyboardBehavior: {
        applicable: true,
        activationKeys: ['Enter', 'Space'],
        navigationKeys: ['Tab', 'Shift+Tab'],
        dismissKeys: ['Escape'],
        focusManagementRule: 'Active filter chips remain keyboard-removable without losing focus.',
        pointerOnlyAlternativeRequired: false,
      },
      loadingBehavior: {
        applicable: true,
        proportionalPattern: zeroMotion ? 'STATIC_REDUCED_MOTION' : 'PRESERVE_EXISTING_CONTENT',
        fabricatesProgress: false,
        operationIdRequired: true,
        exactTokenMatchRequired: true,
        cancellationSupported: true,
        reducedMotionSafe: true,
        liveAnnouncementMode: 'POLITE_DEBOUNCED',
      },
      failureModes: buildFailureModes(arch, false, hasAuth),
      stateVisibility: {
        visualCue: 'Active filter chips and Clear all control',
        semanticStateAttribute: 'aria-pressed / aria-checked',
        nonColorOnly: true,
        distinguishesAcceptedPendingCompleted: true,
        focusRemainsLogical: true,
      },
      stateTransitions: ['READY', 'LOADING', 'EMPTY', 'ERROR'],
      successCriteria: ['Zero hidden active filters; clear-all restores base dataset.'],
      failureCriteria: [
        'Filter ignored, stale results retained silently, or unrelated state wiped.',
      ],
      designSystemRefs: dsRefs,
      verificationScenarioIds: ['SCN-DATA-FILTER'],
      evidenceStatus: 'CONCEPTUAL_SPEC_ONLY',
    });
  }
  if (arch.sorting.applicable) {
    pushUnique({
      interactionId: 'IX-DATA-SORT',
      pageId: defaultPageId,
      componentProvenance: 'UNINSPECTED_RUNTIME',
      category: 'SORTING',
      semanticRole: 'button',
      accessibleNameRequirement: 'Sort records',
      userGoal: 'Order items deterministically with honest scope',
      actionIntent: `Toggle sort direction (scope: ${arch.sorting.scope})`,
      criticality: 'MEDIUM',
      preconditions: [arch.sorting.honestyDisclosure],
      supportedModalities: ['POINTER', 'KEYBOARD', 'TOUCH', 'ASSISTIVE_TECH'],
      pointerBehavior: {
        applicable: true,
        activationTrigger: 'click',
        requiresEnabledTarget: true,
        expectedEffect: 'Order updates deterministically with aria-sort announced.',
        preservesUnrelatedState: true,
        duplicateSubmitGuard: false,
        targetRecordScoped: false,
      },
      keyboardBehavior: {
        applicable: true,
        activationKeys: ['Enter', 'Space'],
        navigationKeys: ['Tab', 'Shift+Tab'],
        dismissKeys: [],
        focusManagementRule: 'Focus remains on activated column sort header.',
        pointerOnlyAlternativeRequired: false,
      },
      loadingBehavior: {
        applicable: true,
        proportionalPattern: zeroMotion ? 'STATIC_REDUCED_MOTION' : 'PRESERVE_EXISTING_CONTENT',
        fabricatesProgress: false,
        operationIdRequired: true,
        exactTokenMatchRequired: true,
        cancellationSupported: true,
        reducedMotionSafe: true,
        liveAnnouncementMode: 'POLITE_DEBOUNCED',
      },
      failureModes: buildFailureModes(arch, false, hasAuth),
      stateVisibility: {
        visualCue: 'Sort chevron plus scope disclosure',
        semanticStateAttribute: 'aria-sort="ascending|descending"',
        nonColorOnly: true,
        distinguishesAcceptedPendingCompleted: true,
        focusRemainsLogical: true,
      },
      stateTransitions: ['READY', 'LOADING', 'ERROR'],
      successCriteria: ['Numeric sort uses numeric order; page-local sort disclosed honestly.'],
      failureCriteria: ['Lexicographic numeric ordering or undisclosed page-local sort.'],
      designSystemRefs: dsRefs,
      verificationScenarioIds: ['SCN-DATA-SORT'],
      evidenceStatus: 'CONCEPTUAL_SPEC_ONLY',
    });
  }
  if (arch.pagination.applicable) {
    pushUnique({
      interactionId: 'IX-DATA-PAGINATION',
      pageId: defaultPageId,
      componentProvenance: 'UNINSPECTED_RUNTIME',
      category: 'PAGINATION',
      semanticRole: 'navigation',
      accessibleNameRequirement: 'Pagination navigation',
      userGoal: 'Move reliably between pages without losing position',
      actionIntent: `Navigate pages using ${arch.pagination.strategy}`,
      criticality: 'MEDIUM',
      preconditions: [`totalCountKnown=${arch.pagination.totalCountKnown}.`],
      supportedModalities: ['POINTER', 'KEYBOARD', 'TOUCH', 'ASSISTIVE_TECH'],
      pointerBehavior: {
        applicable: true,
        activationTrigger: 'click',
        requiresEnabledTarget: true,
        expectedEffect: 'Window changes to requested page/cursor without duplicate rows.',
        preservesUnrelatedState: true,
        duplicateSubmitGuard: true,
        targetRecordScoped: false,
      },
      keyboardBehavior: {
        applicable: true,
        activationKeys: ['Enter'],
        navigationKeys: ['Tab', 'Shift+Tab'],
        dismissKeys: [],
        focusManagementRule: 'Move focus to results summary or newly appended item on Load more.',
        pointerOnlyAlternativeRequired: false,
      },
      loadingBehavior: {
        applicable: true,
        proportionalPattern: zeroMotion ? 'STATIC_REDUCED_MOTION' : 'PRESERVE_EXISTING_CONTENT',
        fabricatesProgress: false,
        operationIdRequired: true,
        exactTokenMatchRequired: true,
        cancellationSupported: true,
        reducedMotionSafe: true,
        liveAnnouncementMode: 'POLITE_DEBOUNCED',
      },
      failureModes: buildFailureModes(arch, false, hasAuth),
      stateVisibility: {
        visualCue: 'Current page highlight + disabled boundary controls',
        semanticStateAttribute: 'aria-current="page"',
        nonColorOnly: true,
        distinguishesAcceptedPendingCompleted: true,
        focusRemainsLogical: true,
      },
      stateTransitions: ['READY', 'LOADING', 'EMPTY', 'ERROR'],
      successCriteria: ['Prev/Next boundaries accurate; zero fabricated totals.'],
      failureCriteria: ['Duplicate rows, broken cursor reset, or fabricated total counts.'],
      designSystemRefs: dsRefs,
      verificationScenarioIds: ['SCN-DATA-PAGINATION'],
      evidenceStatus: 'CONCEPTUAL_SPEC_ONLY',
    });
  }

  // 4. Destructive confirmation dialogs
  for (const conf of arch.confirmations) {
    if (conf.kind === 'DESTRUCTIVE_CONFIRM' || conf.kind === 'IRREVERSIBLE_CONFIRM') {
      pushUnique({
        interactionId: sanitizeIxId(`CONF-${conf.policyId}`),
        pageId: defaultPageId,
        componentProvenance: provFor('CMP-MODL-CONFIRMATION'),
        category: conf.requiresModal ? 'DIALOG_OVERLAY' : 'CONFIRMATION',
        semanticRole: conf.requiresModal ? 'alertdialog' : 'button',
        accessibleNameRequirement: conf.actionLabel,
        userGoal: 'Confirm or safely cancel high-risk/irreversible action',
        actionIntent: conf.consequenceExplanation,
        criticality: 'CRITICAL',
        preconditions: ['Affected object identity explicitly displayed before commitment.'],
        supportedModalities: ['POINTER', 'KEYBOARD', 'TOUCH', 'ASSISTIVE_TECH'],
        pointerBehavior: {
          applicable: true,
          activationTrigger: 'click',
          requiresEnabledTarget: true,
          expectedEffect:
            'Executes action strictly for targeted object only after explicit confirmation.',
          preservesUnrelatedState: true,
          duplicateSubmitGuard: true,
          targetRecordScoped: true,
        },
        keyboardBehavior: {
          applicable: true,
          activationKeys: ['Enter', 'Space'],
          navigationKeys: ['Tab', 'Shift+Tab'],
          dismissKeys: ['Escape'],
          focusManagementRule:
            'Trap focus inside open modal, dismiss on Escape, restore focus to trigger.',
          pointerOnlyAlternativeRequired: false,
        },
        loadingBehavior: {
          applicable: true,
          proportionalPattern: zeroMotion ? 'STATIC_REDUCED_MOTION' : 'INLINE_PENDING',
          fabricatesProgress: false,
          operationIdRequired: true,
          exactTokenMatchRequired: true,
          cancellationSupported: true,
          reducedMotionSafe: true,
          liveAnnouncementMode: 'BUSY_REGION',
        },
        failureModes: buildFailureModes(arch, true, hasAuth),
        stateVisibility: {
          visualCue: 'Explicit object scope, permanent consequence text, safe Cancel button',
          semanticStateAttribute: 'role="alertdialog" aria-modal="true"',
          nonColorOnly: true,
          distinguishesAcceptedPendingCompleted: true,
          focusRemainsLogical: true,
        },
        stateTransitions: ['READY', 'PENDING', 'SUCCESS', 'ERROR', 'CANCELLED'],
        successCriteria: ['Cancel preserves record; confirm mutates only target record.'],
        failureCriteria: [
          'Confirmation bypassed, lost focus on close, or fake undo on irreversible action.',
        ],
        designSystemRefs: dsRefs,
        verificationScenarioIds: ['SCN-DESTRUCTIVE-CONFIRM'],
        evidenceStatus: 'CONCEPTUAL_SPEC_ONLY',
      });
    }
  }

  // 5. Repeated row actions preserving row identity
  for (const sample of input.repeatedRowSamples ?? []) {
    for (const act of sample.actions) {
      const cat: InteractionCategory = /delete|remove/i.test(act)
        ? 'DELETE'
        : /edit|update/i.test(act)
          ? 'DATA_EDIT'
          : 'SELECTION';
      pushUnique({
        interactionId: sanitizeIxId(`ROW-${sample.rowId}-${act}`),
        pageId: sample.pageId,
        rowIdentityTemplate: `row:${sample.rowId}`,
        componentProvenance: 'UNINSPECTED_RUNTIME',
        category: cat,
        semanticRole: 'button',
        accessibleNameRequirement: `${act} ${sample.rowId}`,
        userGoal: `${act} specific record ${sample.rowId}`,
        actionIntent: `Target strictly record '${sample.rowId}' without affecting sibling rows.`,
        criticality: cat === 'DELETE' ? 'CRITICAL' : 'HIGH',
        preconditions: [`Row '${sample.rowId}' rendered and interactive.`],
        supportedModalities: ['POINTER', 'KEYBOARD', 'TOUCH', 'ASSISTIVE_TECH'],
        pointerBehavior: {
          applicable: true,
          activationTrigger: 'click',
          requiresEnabledTarget: true,
          expectedEffect: `Mutates or inspects ONLY '${sample.rowId}'.`,
          preservesUnrelatedState: true,
          duplicateSubmitGuard: true,
          targetRecordScoped: true,
        },
        keyboardBehavior: {
          applicable: true,
          activationKeys: ['Enter', 'Space'],
          navigationKeys: ['Tab', 'Shift+Tab'],
          dismissKeys: [],
          focusManagementRule:
            'Restore focus cleanly to adjacent row/table heading after row deletion.',
          pointerOnlyAlternativeRequired: false,
        },
        loadingBehavior: {
          applicable: true,
          proportionalPattern: zeroMotion ? 'STATIC_REDUCED_MOTION' : 'INLINE_PENDING',
          fabricatesProgress: false,
          operationIdRequired: true,
          exactTokenMatchRequired: true,
          cancellationSupported: false,
          reducedMotionSafe: true,
          liveAnnouncementMode: 'POLITE_DEBOUNCED',
        },
        failureModes: buildFailureModes(arch, cat === 'DELETE', hasAuth),
        stateVisibility: {
          visualCue: 'Row-scoped state badge / removal update',
          semanticStateAttribute: 'aria-label includes unique row ID',
          nonColorOnly: true,
          distinguishesAcceptedPendingCompleted: true,
          focusRemainsLogical: true,
        },
        stateTransitions: ['READY', 'PENDING', 'SUCCESS', 'ERROR'],
        successCriteria: [
          'Unique accessible name per row; target record ID matches observed mutation.',
        ],
        failureCriteria: [
          'Duplicate generic "Edit"/"Delete" labels or mutating wrong sibling row.',
        ],
        designSystemRefs: dsRefs,
        verificationScenarioIds: [`SCN-ROW-${sample.rowId}`],
        evidenceStatus: 'CONCEPTUAL_SPEC_ONLY',
      });
    }
  }

  return items;
}

function evaluateObservations(
  inventory: InteractionInventoryItem[],
  rawObs: ReadonlyArray<InteractionActionObservation>,
): {
  updated: InteractionInventoryItem[];
  findings: InteractionFinding[];
  failedCount: number;
  verifiedCount: number;
} {
  const byId = new Map<string, InteractionActionObservation[]>();
  for (const raw of rawObs) {
    const obs = InteractionActionObservationSchema.parse(raw);
    byId.set(obs.interactionId, [...(byId.get(obs.interactionId) ?? []), obs]);
  }
  const findings: InteractionFinding[] = [];
  const pushFinding = (
    interactionId: string,
    targetId: InteractionTargetId,
    defectKind: InteractionDefectKind,
    severity: InteractionFinding['severity'],
    message: string,
    remediation: string,
  ) => {
    findings.push({
      findingId: shortHashId('IXF', `${interactionId}:${defectKind}:${message}`),
      interactionId,
      targetId,
      defectKind,
      severity,
      message: clampStr(message, 355),
      remediation: clampStr(remediation, 315),
      evidenceLayer: 'LAYER_C_RUNTIME_BEHAVIOR',
    });
  };

  const inventoryIds = new Set(inventory.map((i) => i.interactionId));
  for (const [obsId, obsList] of byId.entries()) {
    if (!inventoryIds.has(obsId)) {
      pushFinding(
        obsId,
        'PH11.2-01',
        'UNMAPPED_OBSERVATION_ID',
        'HIGH',
        `Observation references '${obsId}', which is absent from the interaction inventory.`,
        'Bind runtime observations strictly to declared interaction IDs for the active revision.',
      );
      continue;
    }
    // Detect contradictory observations for identical (interactionId, scenarioId, modality)
    const outcomeByKey = new Map<string, string>();
    for (const o of obsList) {
      const key = `${o.interactionId}::${o.scenarioId}::${o.modality}`;
      const sig = `${o.handlerExecuted}:${o.expectedStateChanged}:${o.recoverySucceeded}:${o.unrelatedStatePreserved}:${o.targetRecordIdObserved ?? ''}`;
      const prev = outcomeByKey.get(key);
      if (prev !== undefined && prev !== sig) {
        pushFinding(
          obsId,
          'PH11.2-05',
          'CONTRADICTORY_OBSERVATION',
          'HIGH',
          `Conflicting runtime outcomes recorded for '${key}'.`,
          'Investigate flakiness/race conditions and never drop conflicting failure evidence.',
        );
      } else {
        outcomeByKey.set(key, sig);
      }
    }
  }

  let verifiedCount = 0;
  let failedCount = 0;
  const updated = inventory.map((item) => {
    const obsList = byId.get(item.interactionId);
    if (!obsList || obsList.length === 0) return item;
    let itemFailed = false;
    for (const o of obsList) {
      if (o.activated && !o.enabledAtActivation) {
        itemFailed = true;
        pushFinding(
          item.interactionId,
          'PH11.2-01',
          'DISABLED_CONTROL_ACTIVATED',
          'CRITICAL',
          `Disabled control '${item.interactionId}' accepted activation.`,
          'Block both pointer and keyboard execution when a control is disabled.',
        );
      }
      if (!o.unrelatedStatePreserved) {
        itemFailed = true;
        pushFinding(
          item.interactionId,
          'PH11.2-01',
          'UNRELATED_STATE_MUTATED',
          'CRITICAL',
          `Action '${item.interactionId}' mutated unrelated application state.`,
          'Scope mutations strictly to the target record and preserve sibling state.',
        );
      }
      if (o.handlerExecuted && !o.intendedOperationStarted) {
        itemFailed = true;
        pushFinding(
          item.interactionId,
          'PH11.2-01',
          'CONSOLE_ONLY_HANDLER',
          'CRITICAL',
          `Handler ran for '${item.interactionId}' without initiating the intended operation.`,
          'Wire the handler to execute the actual business/UI operation.',
        );
      }
      if (o.activated && !o.handlerExecuted) {
        itemFailed = true;
        pushFinding(
          item.interactionId,
          'PH11.2-01',
          'EMPTY_HANDLER',
          'CRITICAL',
          `Control '${item.interactionId}' clicked with zero handler execution.`,
          'Bind real action handler or disable unavailable control with explanation.',
        );
      }
      if (o.fakeHrefHash) {
        itemFailed = true;
        pushFinding(
          item.interactionId,
          'PH11.2-01',
          'FAKE_HASH_NAV',
          'HIGH',
          `Control '${item.interactionId}' uses href="#" as fake navigation.`,
          'Use a semantic <button> for actions or a real canonical route URL for links.',
        );
      }
      if (o.consoleOnlyEffect) {
        itemFailed = true;
        pushFinding(
          item.interactionId,
          'PH11.2-01',
          'CONSOLE_ONLY_HANDLER',
          'CRITICAL',
          `Control '${item.interactionId}' only logged to console without performing an action.`,
          'Connect the control to a genuine state mutation or explicit unimplemented status.',
        );
      }
      if (o.overlayObstructed) {
        itemFailed = true;
        pushFinding(
          item.interactionId,
          'PH11.2-01',
          'OVERLAY_OBSTRUCTED',
          'HIGH',
          `Control '${item.interactionId}' blocked by invisible overlay or z-index collision.`,
          'Remove stray overlay or adjust stacking context so hit target receives pointer events.',
        );
      }
      if (
        o.targetRecordIdExpected &&
        o.targetRecordIdObserved &&
        o.targetRecordIdExpected !== o.targetRecordIdObserved
      ) {
        itemFailed = true;
        pushFinding(
          item.interactionId,
          'PH11.2-01',
          'WRONG_TARGET_RECORD',
          'CRITICAL',
          `Targeted record '${o.targetRecordIdExpected}' but mutated '${o.targetRecordIdObserved}'.`,
          'Bind action callbacks explicitly to immutable row/record IDs instead of array indexes.',
        );
      }
      if (
        o.handlerExecuted &&
        !o.expectedStateChanged &&
        !o.reportedSuccessOnFailure &&
        (o.httpStatus === undefined || o.httpStatus < 400)
      ) {
        itemFailed = true;
        pushFinding(
          item.interactionId,
          'PH11.2-05',
          'MISSING_STATE_VISIBILITY',
          'HIGH',
          `Handler ran on '${item.interactionId}' without producing expected observable state change.`,
          'Commit resulting state update visibly and expose semantic status.',
        );
      }
      if (o.duplicateSubmissionOccurred) {
        itemFailed = true;
        pushFinding(
          item.interactionId,
          'PH11.2-03',
          'DUPLICATE_SUBMISSION',
          'CRITICAL',
          `Rapid repeated activation caused duplicate submission on '${item.interactionId}'.`,
          'Guard in-flight requests with operation lock and disabled/busy submit state.',
        );
      }
      if (o.fabricatedProgressDetected) {
        itemFailed = true;
        pushFinding(
          item.interactionId,
          'PH11.2-03',
          'FABRICATED_PROGRESS',
          'HIGH',
          `Fabricated progress percentage detected on '${item.interactionId}'.`,
          'Display honest indeterminate pending state when real progress ratio is unavailable.',
        );
      }
      if (
        o.reportedSuccessOnFailure ||
        (o.httpStatus !== undefined &&
          o.httpStatus >= 400 &&
          o.expectedStateChanged &&
          /success/i.test(o.observedOutcome))
      ) {
        itemFailed = true;
        pushFinding(
          item.interactionId,
          'PH11.2-04',
          'FAKE_SUCCESS_ON_FAILURE',
          'CRITICAL',
          `Control '${item.interactionId}' reported success despite HTTP ${o.httpStatus ?? 'error'}.`,
          'Show error state and preserve input whenever authoritative response fails.',
        );
      }
      if (!o.pendingTerminatedOnFailure) {
        itemFailed = true;
        pushFinding(
          item.interactionId,
          'PH11.2-04',
          'PERMANENT_LOADING',
          'CRITICAL',
          `Pending/loading state did not terminate on failure for '${item.interactionId}'.`,
          'Clear loading state inside finally/error branches and enable recovery.',
        );
      }
      if (o.requestToken !== undefined && o.activeToken !== undefined) {
        if (o.requestToken < o.activeToken) {
          itemFailed = true;
          pushFinding(
            item.interactionId,
            'PH11.2-03',
            'STALE_RESPONSE_OVERWRITE',
            'HIGH',
            `Stale response token ${o.requestToken} < activeToken ${o.activeToken} applied on '${item.interactionId}'.`,
            'Discard responses whose requestToken !== activeToken.',
          );
        } else if (o.requestToken > o.activeToken) {
          itemFailed = true;
          pushFinding(
            item.interactionId,
            'PH11.2-03',
            'FUTURE_TOKEN_ACCEPTED',
            'HIGH',
            `Unexpected future token ${o.requestToken} > activeToken ${o.activeToken} accepted on '${item.interactionId}'.`,
            'Enforce exact token equality against active request generation.',
          );
        }
      }
      if (o.cancelledBeforeResolve && o.expectedStateChanged) {
        itemFailed = true;
        pushFinding(
          item.interactionId,
          'PH11.2-03',
          'POST_CANCEL_MUTATION',
          'HIGH',
          `Cancelled operation mutated UI state on '${item.interactionId}'.`,
          'Enforce AbortController / cancellation fence before applying async resolution.',
        );
      }
      if (
        !o.keyboardOperable ||
        (o.modality === 'POINTER' &&
          !item.keyboardBehavior.applicable &&
          item.pointerBehavior.applicable)
      ) {
        itemFailed = true;
        pushFinding(
          item.interactionId,
          'PH11.2-02',
          'MISSING_KEYBOARD_ACTIVATION',
          'CRITICAL',
          `Interaction '${item.interactionId}' is not keyboard-operable.`,
          'Use native interactive elements or implement full APG keyboard pattern.',
        );
      }
      if (!o.focusRetainedOrRestored) {
        itemFailed = true;
        pushFinding(
          item.interactionId,
          'PH11.2-02',
          'FOCUS_TRAP_UNEXPECTED',
          'HIGH',
          `Focus was lost or unexpectedly trapped after '${item.interactionId}'.`,
          'Maintain logical focus restoration to trigger or meaningful replacement region.',
        );
      }
      if (!o.userVisibleFeedbackVerified || !o.nonColorCuePresent) {
        itemFailed = true;
        pushFinding(
          item.interactionId,
          'PH11.2-05',
          'MISSING_STATE_VISIBILITY',
          'HIGH',
          `Resulting state for '${item.interactionId}' lacked visible or non-color feedback.`,
          'Expose visible text/icon cue plus semantic ARIA state attribute.',
        );
      }
      if (!o.recoverySucceeded) {
        itemFailed = true;
        pushFinding(
          item.interactionId,
          'PH11.2-06',
          'NO_OP_RECOVERY',
          'HIGH',
          `Recovery branch failed to restore usable state after '${item.interactionId}'.`,
          'Provide working retry/cancel/edit recovery preserving valid user input.',
        );
      }
    }
    const status: InteractionEvidenceStatus = itemFailed ? 'RUNTIME_FAILED' : 'RUNTIME_VERIFIED';
    if (itemFailed) failedCount++;
    else verifiedCount++;
    return { ...item, evidenceStatus: status };
  });

  return { updated, findings, failedCount, verifiedCount };
}

function runDeterministicStateMachineChecks(): InteractionIntelligenceReport['stateMachineChecks'] {
  const illegalPairs: Array<
    [
      Parameters<typeof validateOperationTransition>[0]['from'],
      Parameters<typeof validateOperationTransition>[0]['to'],
    ]
  > = [
    ['INITIAL', 'SUCCESS'],
    ['INVALID', 'SUCCESS'],
    ['ERROR', 'SUCCESS'],
    ['EMPTY', 'PENDING'],
    ['CANCELLED', 'SUCCESS'],
  ];
  let illegalRejected = 0;
  for (const [from, to] of illegalPairs) {
    if (
      !validateOperationTransition({
        operationId: 'op-1',
        expectedOperationId: 'op-1',
        from,
        to,
        requestToken: 1,
        activeToken: 1,
      }).allowed
    ) {
      illegalRejected++;
    }
  }
  let staleRejected = 0;
  let futureRejected = 0;
  let postCancelRejected = 0;
  for (let tok = 0; tok < 5; tok++) {
    if (
      !validateOperationTransition({
        operationId: 'op-1',
        expectedOperationId: 'op-1',
        from: 'LOADING',
        to: 'READY',
        requestToken: tok,
        activeToken: 5,
      }).allowed
    )
      staleRejected++;
    if (
      !validateOperationTransition({
        operationId: 'op-1',
        expectedOperationId: 'op-1',
        from: 'LOADING',
        to: 'READY',
        requestToken: tok + 6,
        activeToken: 5,
      }).allowed
    )
      futureRejected++;
  }
  if (
    !validateOperationTransition({
      operationId: 'op-1',
      expectedOperationId: 'op-1',
      from: 'LOADING',
      to: 'READY',
      requestToken: 5,
      activeToken: 5,
      isCancelled: true,
    }).allowed
  )
    postCancelRejected++;
  if (
    !validateOperationTransition({
      operationId: 'op-1',
      expectedOperationId: 'op-1',
      from: 'LOADING',
      to: 'SUCCESS',
      requestToken: 5,
      activeToken: 5,
      isCancelled: true,
    }).allowed
  )
    postCancelRejected++;

  const concurrentOpsVerified =
    validateOperationStateSnapshot([
      { operationId: 'search', state: 'LOADING' },
      { operationId: 'form', state: 'SUCCESS' },
      { operationId: 'chart', state: 'ERROR' },
      { operationId: 'table', state: 'READY' },
      { operationId: 'table', state: 'LOADING', isBackgroundRefresh: true },
    ]).valid &&
    !validateOperationStateSnapshot([
      { operationId: 'form', state: 'SUCCESS' },
      { operationId: 'form', state: 'ERROR' },
    ]).valid;

  const allInvariantsPassed =
    illegalRejected === illegalPairs.length &&
    staleRejected === 5 &&
    futureRejected === 5 &&
    postCancelRejected === 2 &&
    concurrentOpsVerified;

  return {
    scenariosEvaluated: illegalPairs.length + 12 + 2,
    illegalTransitionsRejected: illegalRejected,
    staleTokensRejected: staleRejected,
    futureTokensRejected: futureRejected,
    postCancelRejected,
    concurrentOpsVerified,
    allInvariantsPassed,
  };
}

export function buildInteractionIntelligenceReport(
  input: Phase11PipelineInput,
): InteractionIntelligenceReport {
  const integrity = verifyUxArchitectureIntegrity(input.uxArchitecture);
  const arch = input.uxArchitecture;
  const baseInventory = buildInventory(input);
  const allObs: InteractionActionObservation[] = [
    ...(input.actionObservations ?? []),
    ...(input.playwrightRuns ?? []).flatMap((r) => r.actionObservations),
  ];
  const { updated, findings, failedCount, verifiedCount } = evaluateObservations(
    baseInventory,
    allObs,
  );
  const stateMachineChecks = runDeterministicStateMachineChecks();
  const conceptualOnlyCount = updated.filter(
    (i) => i.evidenceStatus === 'CONCEPTUAL_SPEC_ONLY',
  ).length;

  const hasDefect = (targets: InteractionTargetId[]) =>
    findings.some((f) => targets.includes(f.targetId));
  const statusForTarget = (
    t: InteractionTargetId,
  ): InteractionIntelligenceReport['targetCoverage'][InteractionTargetId] => {
    if (!integrity.valid) {
      return {
        status: 'BLOCKED',
        summary: `Upstream UxArchitecture integrity check failed: ${integrity.reason}`,
      };
    }
    if (hasDefect([t])) {
      return {
        status: 'FAIL',
        summary: `Detected ${findings.filter((f) => f.targetId === t).length} runtime/behavioral defect(s) on ${t}.`,
      };
    }
    if (verifiedCount > 0) {
      return {
        status: conceptualOnlyCount > 0 ? 'PARTIAL' : 'PASS',
        summary: `${verifiedCount} interaction(s) runtime-verified; ${conceptualOnlyCount} conceptual-only.`,
      };
    }
    return {
      status: 'UNVERIFIED',
      summary: `Specification defined across ${updated.length} interaction(s); awaiting runtime browser verification.`,
    };
  };

  const targetCoverage = {
    'PH11.2-01': statusForTarget('PH11.2-01'),
    'PH11.2-02': statusForTarget('PH11.2-02'),
    'PH11.2-03': statusForTarget('PH11.2-03'),
    'PH11.2-04': statusForTarget('PH11.2-04'),
    'PH11.2-05': statusForTarget('PH11.2-05'),
    'PH11.2-06': statusForTarget('PH11.2-06'),
  };

  let status: InteractionIntelligenceReport['status'];
  if (!integrity.valid) status = 'BLOCKED';
  else if (failedCount > 0 || findings.length > 0 || !stateMachineChecks.allInvariantsPassed)
    status = 'FAIL';
  else if (verifiedCount === 0) status = 'CONCEPTUAL_ONLY';
  else if (conceptualOnlyCount > 0) status = 'PASS_WITH_CONDITIONS';
  else status = 'PASS';

  const limitations = [
    'Conceptual interaction inventory items are NOT inspected runtime DOM controls until backed by browser observations.',
    'Client-side interaction tests never prove server authorization, durable database persistence, or exactly-once processing.',
    ...(input.dynamicOrThirdPartyControls?.length
      ? [
          `Dynamic or third-party controls cannot be statically discovered reliably: ${input.dynamicOrThirdPartyControls.join(', ')}.`,
        ]
      : [
          'Dynamic or third-party runtime controls outside controlled test fixtures require live DOM inspection.',
        ]),
  ];

  const body: Omit<InteractionIntelligenceReport, 'reportId' | 'reportHash'> = {
    $schema: 'https://schemas.uiforge.dev/v1/interaction-intelligence.json',
    contractVersion: '1.0.0',
    engineVersion: UX_INTELLIGENCE_ENGINE_VERSION,
    uxArchitectureId: arch.architectureId,
    uxArchitectureHash: arch.architectureHash,
    specificationRevision: arch.upstreamProvenance.specificationRevision,
    status,
    targetCoverage,
    interactions: updated,
    observationsEvaluated: allObs.length,
    runtimeVerifiedCount: verifiedCount,
    conceptualOnlyCount,
    failedCount,
    findings,
    stateMachineChecks,
    limitations,
    integrityNote:
      'SHA-256 reportHash provides tamper-evidence only — NOT cryptographic authentication or independent authorization proof.',
  };

  const reportHash = uxSha256(body);
  const reportId = `IXR-${reportHash.slice(0, 12).toUpperCase()}`;
  return deepFreeze(
    InteractionIntelligenceReportSchema.parse({ reportId, reportHash, ...body }),
  ) as InteractionIntelligenceReport;
}
