import type { UxInteractionState, UxStateModel } from '@uiforge/contracts';

export const ALL_UX_INTERACTION_STATES: ReadonlyArray<UxInteractionState> = Object.freeze([
  'INITIAL',
  'READY',
  'EDITING',
  'PENDING',
  'LOADING',
  'VALIDATING',
  'INVALID',
  'EMPTY',
  'PARTIAL',
  'ERROR',
  'STALE',
  'SUCCESS',
  'UNAVAILABLE',
  'CANCELLED',
]);

const LEGAL_TRANSITIONS: ReadonlyArray<{
  from: UxInteractionState;
  to: UxInteractionState;
  event: string;
  guard?: string;
}> = Object.freeze([
  { from: 'INITIAL', to: 'LOADING', event: 'FETCH_START' },
  { from: 'INITIAL', to: 'READY', event: 'HYDRATE_IMMEDIATE' },
  { from: 'INITIAL', to: 'UNAVAILABLE', event: 'FEATURE_DISABLED' },
  {
    from: 'LOADING',
    to: 'READY',
    event: 'LOAD_SUCCESS_DATA',
    guard: 'requestToken === activeToken',
  },
  {
    from: 'LOADING',
    to: 'EMPTY',
    event: 'LOAD_SUCCESS_EMPTY',
    guard: 'requestToken === activeToken',
  },
  {
    from: 'LOADING',
    to: 'PARTIAL',
    event: 'LOAD_PARTIAL_SUCCESS',
    guard: 'requestToken === activeToken',
  },
  { from: 'LOADING', to: 'ERROR', event: 'LOAD_FAILURE', guard: 'requestToken === activeToken' },
  { from: 'LOADING', to: 'CANCELLED', event: 'USER_CANCEL' },
  { from: 'READY', to: 'EDITING', event: 'INPUT_START' },
  {
    from: 'READY',
    to: 'LOADING',
    event: 'SEARCH_OR_FILTER_OR_PAGE_CHANGE',
    guard: 'resetsPageOnQueryOrFilter',
  },
  { from: 'READY', to: 'STALE', event: 'BACKGROUND_INVALIDATED' },
  { from: 'READY', to: 'PENDING', event: 'SUBMIT_ACTION' },
  { from: 'STALE', to: 'LOADING', event: 'REVALIDATE' },
  { from: 'STALE', to: 'READY', event: 'REVALIDATE_SUCCESS' },
  { from: 'STALE', to: 'ERROR', event: 'REVALIDATE_FAILED' },
  { from: 'EDITING', to: 'VALIDATING', event: 'BLUR_OR_SUBMIT' },
  { from: 'EDITING', to: 'CANCELLED', event: 'DISCARD_EDITS' },
  { from: 'VALIDATING', to: 'INVALID', event: 'VALIDATION_FAILED' },
  { from: 'VALIDATING', to: 'PENDING', event: 'VALIDATION_PASSED_SUBMIT' },
  { from: 'VALIDATING', to: 'READY', event: 'VALIDATION_PASSED_IDLE' },
  { from: 'INVALID', to: 'EDITING', event: 'USER_CORRECTS_INPUT' },
  { from: 'INVALID', to: 'CANCELLED', event: 'USER_CANCEL' },
  { from: 'PENDING', to: 'SUCCESS', event: 'SERVER_CONFIRMED_SUCCESS' },
  { from: 'PENDING', to: 'PARTIAL', event: 'SERVER_PARTIAL_SUCCESS' },
  {
    from: 'PENDING',
    to: 'ERROR',
    event: 'SERVER_REJECTED_OR_NETWORK_ERROR',
    guard: 'preservesUserInput',
  },
  { from: 'PENDING', to: 'CANCELLED', event: 'SAFE_CANCEL' },
  { from: 'PARTIAL', to: 'LOADING', event: 'RETRY_MISSING_SEGMENTS' },
  { from: 'PARTIAL', to: 'READY', event: 'ALL_SEGMENTS_RESOLVED' },
  { from: 'ERROR', to: 'LOADING', event: 'USER_RETRY_READ' },
  { from: 'ERROR', to: 'EDITING', event: 'RESUME_WITH_PRESERVED_INPUT' },
  { from: 'ERROR', to: 'CANCELLED', event: 'USER_ABORT' },
  { from: 'EMPTY', to: 'LOADING', event: 'RESET_FILTERS_OR_SEARCH' },
  { from: 'EMPTY', to: 'EDITING', event: 'CREATE_FIRST_RECORD' },
  { from: 'SUCCESS', to: 'READY', event: 'RETURN_TO_IDLE' },
  { from: 'SUCCESS', to: 'EDITING', event: 'START_NEW_EDIT' },
  { from: 'SUCCESS', to: 'LOADING', event: 'NEW_QUERY_OR_REFRESH' },
  { from: 'CANCELLED', to: 'READY', event: 'RESTART' },
  { from: 'CANCELLED', to: 'EDITING', event: 'RESUME_DRAFT' },
]);

const FORBIDDEN_COMBINATIONS: ReadonlyArray<{
  states: UxInteractionState[];
  reason: string;
}> = [
  {
    states: ['SUCCESS', 'LOADING'],
    reason:
      'Confirmed SUCCESS cannot coexist simultaneously with an active blocking LOADING state for the same operation.',
  },
  {
    states: ['SUCCESS', 'ERROR'],
    reason: 'An operation cannot report simultaneous SUCCESS and ERROR for the identical scope.',
  },
  {
    states: ['EMPTY', 'ERROR'],
    reason: 'Zero-data EMPTY state must never be conflated with failed-fetch ERROR state.',
  },
  {
    states: ['INVALID', 'PENDING'],
    reason: 'Cannot submit PENDING operation while required client validation state is INVALID.',
  },
  {
    states: ['UNAVAILABLE', 'EDITING'],
    reason: 'Disabled/unavailable feature cannot accept active user edits.',
  },
];

export function buildInteractionStateModel(): UxStateModel {
  return {
    states: [...ALL_UX_INTERACTION_STATES],
    transitions: LEGAL_TRANSITIONS.map((t) => ({ ...t })),
    forbiddenCombinations: FORBIDDEN_COMBINATIONS.map((f) => ({
      states: [...f.states],
      reason: f.reason,
    })),
    crossCapabilityInvariants: [
      'Changing a search query mints a new result identity, invalidates prior async response tokens, and resets pagination to page/cursor 1.',
      'Changing any filter group resets pagination to page/cursor 1 and preserves active-filter chip visibility.',
      'Sorting a paginated dataset MUST disclose and obey actual backend scope (GLOBAL_SERVER vs PAGE_LOCAL_ONLY).',
      'Failed form submission transitions PENDING -> ERROR while preserving all entered user values.',
      'Stale asynchronous responses (responseToken !== activeToken) are discarded and CANNOT overwrite newer READY/SUCCESS state.',
      'Expired authentication session transitions to recoverable re-authentication flow without leaking sensitive draft values.',
      'Single-widget/component failure scopes error to COMPONENT so unaffected dashboard sections remain READY.',
    ],
  };
}

export interface UxOperationTransitionInput {
  operationId: string;
  expectedOperationId: string;
  from: UxInteractionState;
  to: UxInteractionState;
  requestToken: number;
  activeToken: number;
  isCancelled?: boolean;
  isDuplicateResponse?: boolean;
  isNonIdempotentAutoRetry?: boolean;
  isBackgroundRefresh?: boolean;
}

export interface UxOperationStateEntry {
  operationId: string;
  state: UxInteractionState;
  isBackgroundRefresh?: boolean;
}

export function validateInteractionTransition(
  from: UxInteractionState,
  to: UxInteractionState,
  context?: {
    requestToken?: number;
    activeToken?: number;
    isNonIdempotentAutoRetry?: boolean;
    isCancelled?: boolean;
    isDuplicateResponse?: boolean;
  },
): { allowed: boolean; reason?: string } {
  if (context?.isDuplicateResponse) {
    return {
      allowed: false,
      reason: `Rejected duplicate response transition (${from} -> ${to}).`,
    };
  }
  if (context?.isCancelled && (to === 'READY' || to === 'SUCCESS' || to === 'PARTIAL')) {
    return {
      allowed: false,
      reason: `Rejected late completion (${from} -> ${to}) for cancelled operation.`,
    };
  }
  if (context?.requestToken !== undefined && context?.activeToken !== undefined) {
    if (context.requestToken < context.activeToken) {
      return {
        allowed: false,
        reason: `Rejected stale async transition (${from} -> ${to}): requestToken ${context.requestToken} < activeToken ${context.activeToken}.`,
      };
    }
    if (context.requestToken > context.activeToken) {
      return {
        allowed: false,
        reason: `Rejected unexpected future async transition (${from} -> ${to}): requestToken ${context.requestToken} > activeToken ${context.activeToken}.`,
      };
    }
  }
  if (context?.isNonIdempotentAutoRetry && from === 'ERROR' && to === 'PENDING') {
    return {
      allowed: false,
      reason: 'Refused automatic retry of non-idempotent operation from ERROR to PENDING.',
    };
  }
  const match = LEGAL_TRANSITIONS.some((t) => t.from === from && t.to === to);
  if (!match) {
    return {
      allowed: false,
      reason: `Illegal interaction state transition '${from}' -> '${to}'.`,
    };
  }
  return { allowed: true };
}

/**
 * Operation-scoped async transition guard: verifies operation identity, exact active token
 * match (rejecting both stale `<` and unexpected future `>` tokens), cancellation fence,
 * duplicate response suppression, and non-idempotent auto-retry refusal.
 */
export function validateOperationTransition(input: UxOperationTransitionInput): {
  allowed: boolean;
  reason?: string;
} {
  if (!input.operationId || input.operationId !== input.expectedOperationId) {
    return {
      allowed: false,
      reason: `Rejected cross-operation transition: response operationId '${input.operationId}' !== active operationId '${input.expectedOperationId}'.`,
    };
  }
  if (
    input.isBackgroundRefresh &&
    (input.from === 'READY' || input.from === 'SUCCESS') &&
    input.to === 'LOADING'
  ) {
    return validateInteractionTransition(input.from, input.to, {
      requestToken: input.requestToken,
      activeToken: input.activeToken,
      isCancelled: input.isCancelled,
      isDuplicateResponse: input.isDuplicateResponse,
    });
  }
  return validateInteractionTransition(input.from, input.to, {
    requestToken: input.requestToken,
    activeToken: input.activeToken,
    isCancelled: input.isCancelled,
    isDuplicateResponse: input.isDuplicateResponse,
    isNonIdempotentAutoRetry: input.isNonIdempotentAutoRetry,
  });
}

export function validateInteractionStateSnapshot(activeStates: ReadonlyArray<UxInteractionState>): {
  valid: boolean;
  conflicts: string[];
} {
  const set = new Set(activeStates);
  const conflicts: string[] = [];
  for (const fc of FORBIDDEN_COMBINATIONS) {
    if (fc.states.every((s) => set.has(s))) {
      conflicts.push(`Contradictory simultaneous states [${fc.states.join(' + ')}]: ${fc.reason}`);
    }
  }
  return { valid: conflicts.length === 0, conflicts };
}

/**
 * Evaluates simultaneous state combinations SCOPED PER OPERATION ID so unrelated concurrent
 * operations (e.g., search LOADING + form SUCCESS + chart ERROR) and non-blocking background
 * refreshes (`READY`/`SUCCESS` + background `LOADING`) coexist legitimately.
 */
export function validateOperationStateSnapshot(entries: ReadonlyArray<UxOperationStateEntry>): {
  valid: boolean;
  conflicts: string[];
} {
  const byOp = new Map<string, UxOperationStateEntry[]>();
  for (const e of entries) {
    byOp.set(e.operationId, [...(byOp.get(e.operationId) ?? []), e]);
  }
  const conflicts: string[] = [];
  for (const [opId, opEntries] of byOp.entries()) {
    const foregroundStates = opEntries.filter((e) => !e.isBackgroundRefresh).map((e) => e.state);
    const set = new Set(foregroundStates);
    for (const fc of FORBIDDEN_COMBINATIONS) {
      if (fc.states.every((s) => set.has(s))) {
        conflicts.push(
          `Operation '${opId}' has contradictory simultaneous foreground states [${fc.states.join(' + ')}]: ${fc.reason}`,
        );
      }
    }
  }
  return { valid: conflicts.length === 0, conflicts };
}
