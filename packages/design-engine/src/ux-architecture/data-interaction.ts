import type {
  UxEvidenceRef,
  UxFilterArchitecture,
  UxPaginationArchitecture,
  UxSearchArchitecture,
  UxSortArchitecture,
} from '@uiforge/contracts';
import { PHASE05_EVIDENCE } from '../design-context/shared.js';
import type { NormalizedUxContext } from './types.js';

export function buildSearchArchitecture(ctx: NormalizedUxContext): UxSearchArchitecture {
  const searchCaps = ctx.backendCapabilities.search;
  if (!ctx.hasSearchNeed) {
    return {
      applicable: false,
      inapplicabilityJustification: ctx.prohibitedFeatures.search
        ? 'Search explicitly excluded by user/product constraints.'
        : `Posture '${ctx.posture}' with small/focused destination set does not warrant a dedicated search experience.`,
      scopes: [],
      supportedCapabilities: [],
      proposedCapabilitiesNotConfirmed: [],
      submissionMode: 'EXPLICIT_SUBMIT',
      staleResultGuard: 'ABORT_OR_REQUEST_TOKEN',
      sensitiveQueryRetentionBlocked: true,
      resetsPaginationOnChange: true,
      clearAndResetPolicy: 'Not applicable.',
      noResultRecovery: 'Not applicable.',
      backendStatus: 'UNVERIFIED',
      evidence: [],
    };
  }

  const confirmedCaps: UxSearchArchitecture['supportedCapabilities'] = [];
  const proposedNotConfirmed: string[] = [];
  if (searchCaps?.supported) {
    if (searchCaps.exactMatch === true) confirmedCaps.push('EXACT_MATCH');
    else proposedNotConfirmed.push('Exact-match indexing (unconfirmed on backend)');
    if (searchCaps.suggestions) confirmedCaps.push('SUGGESTIONS');
    if (searchCaps.resultGrouping) confirmedCaps.push('RESULT_GROUPING');
    if (searchCaps.recentSearches) confirmedCaps.push('RECENT_SEARCHES');
    if (searchCaps.queryCorrection) confirmedCaps.push('QUERY_CORRECTION');
    if (searchCaps.fuzzyMatching) confirmedCaps.push('FUZZY_MATCHING');
    if (searchCaps.semanticSearch) confirmedCaps.push('SEMANTIC_SEARCH');
    if (!searchCaps.fuzzyMatching)
      proposedNotConfirmed.push('Fuzzy matching (unconfirmed on backend)');
    if (!searchCaps.semanticSearch)
      proposedNotConfirmed.push('Semantic search (unconfirmed on backend)');
  } else {
    proposedNotConfirmed.push(
      'Backend search indexing, exact-match queries, autocomplete suggestions, fuzzy matching, and semantic search are NOT confirmed.',
    );
  }

  const scopes: UxSearchArchitecture['scopes'] =
    searchCaps?.scopes && searchCaps.scopes.length > 0
      ? [...searchCaps.scopes]
      : ctx.posture === 'CONSUMER_EXPLORATION'
        ? ['CATALOGUE']
        : ctx.posture === 'DOCUMENTATION_REFERENCE'
          ? ['GLOBAL', 'CONTENT']
          : ctx.posture === 'OPERATIONAL_CONSOLE' || ctx.posture === 'ADMIN_GOVERNANCE'
            ? ['ENTITY', 'LOCAL']
            : ['LOCAL'];

  const isGlobal = scopes.includes('GLOBAL') || scopes.includes('CATALOGUE');
  const sensitive = ctx.riskProfile === 'HIGH' || ctx.riskProfile === 'CRITICAL';
  const liveDebounce = Boolean(
    searchCaps?.supported && (searchCaps.estimatedLatencyMs ?? 150) <= 300,
  );

  return {
    applicable: true,
    scopes,
    supportedCapabilities: confirmedCaps,
    proposedCapabilitiesNotConfirmed: proposedNotConfirmed,
    submissionMode: liveDebounce ? 'DEBOUNCED_LIVE' : 'EXPLICIT_SUBMIT',
    ...(liveDebounce ? { debounceMs: 250 } : {}),
    staleResultGuard: 'ABORT_OR_REQUEST_TOKEN',
    sensitiveQueryRetentionBlocked: sensitive || !searchCaps?.recentSearches,
    ...(isGlobal || ctx.expertiseLevel === 'EXPERT'
      ? { keyboardShortcutHint: 'Cmd/Ctrl+K or /' }
      : {}),
    resetsPaginationOnChange: true,
    clearAndResetPolicy:
      'Single clear button restores unfiltered collection and resets active page/cursor to 1.',
    noResultRecovery:
      'Explain zero matches cleanly, suggest checking spelling or broadening terms, and offer Clear search.',
    backendStatus: searchCaps?.supported ? 'CONFIRMED' : 'UNVERIFIED',
    evidence: [
      {
        id: PHASE05_EVIDENCE.EMPTY_STATES,
        guidanceClass: 'EVIDENCE_BASED_USABILITY',
        rationale: 'Provides actionable zero-result search recovery instead of blank output.',
      },
      {
        id: 'INT-SEARCH-RACE-GUARD',
        guidanceClass: 'INTERNAL_POLICY',
        rationale:
          'Aborts or discards stale async search responses so slow older queries cannot overwrite newer results.',
      },
    ],
  };
}

export function buildFilterArchitecture(ctx: NormalizedUxContext): UxFilterArchitecture {
  const fCaps = ctx.backendCapabilities.filtering;
  if (!ctx.hasFilterNeed) {
    return {
      applicable: false,
      inapplicabilityJustification: ctx.prohibitedFeatures.filtering
        ? 'Filtering explicitly excluded by user/product constraints.'
        : `Posture '${ctx.posture}' does not require multi-facet filtering.`,
      filterTypes: [],
      combinationSemantics: {
        betweenGroups: 'AND',
        withinCompatibleGroups: 'OR',
        note: 'Not applicable — filtering disabled.',
      },
      applyMode: 'EXPLICIT_APPLY',
      applyModeRationale: 'Not applicable.',
      showsActiveFilterChips: true,
      supportsClearAll: true,
      urlOrSessionPersistence: 'NONE',
      mobileRepresentation: 'COLLAPSIBLE_PANEL',
      validatesContradictoryRanges: true,
      resetsPaginationOnChange: true,
      preciseCountsAvailable: false,
      evidence: [],
    };
  }

  const expensive = Boolean(fCaps?.expensiveQuery || ctx.lowBandwidth);
  const filterTypes: UxFilterArchitecture['filterTypes'] =
    ctx.posture === 'CONSUMER_EXPLORATION'
      ? ['CATEGORY', 'MULTI_SELECT', 'NUMERIC_RANGE', 'FACETED']
      : ctx.posture === 'OPERATIONAL_CONSOLE' || ctx.posture === 'ADMIN_GOVERNANCE'
        ? ['STATUS', 'DATE_RANGE', 'MULTI_SELECT', 'SEARCH_WITHIN_RESULTS', 'PRESETS']
        : ['SINGLE_SELECT', 'CATEGORY'];

  return {
    applicable: true,
    filterTypes,
    combinationSemantics: {
      betweenGroups: 'AND',
      withinCompatibleGroups: 'OR',
      note: 'Combine distinct filter groups with AND and compatible multi-select values within a group with OR; never switch semantics silently.',
    },
    applyMode: expensive ? 'EXPLICIT_APPLY' : 'LIVE',
    applyModeRationale: expensive
      ? 'Expensive/server-costly query or low-bandwidth context: stage selections and trigger on explicit Apply.'
      : 'Low-latency dataset permits immediate live filtering with active-chip visibility.',
    showsActiveFilterChips: true,
    supportsClearAll: true,
    urlOrSessionPersistence: fCaps?.serverSide === true ? 'URL_QUERY' : 'SESSION_ONLY',
    mobileRepresentation:
      ctx.deviceProfile === 'MOBILE_FIRST' ? 'BOTTOM_SHEET_DRAWER' : 'COLLAPSIBLE_PANEL',
    validatesContradictoryRanges: true,
    resetsPaginationOnChange: true,
    preciseCountsAvailable: fCaps?.preciseCountsAvailable === true,
    backendStatus: fCaps?.supported
      ? fCaps.serverSide !== undefined
        ? 'CONFIRMED'
        : 'UNVERIFIED'
      : 'UNVERIFIED',
    evidence: [
      {
        id: PHASE05_EVIDENCE.EMPTY_STATES,
        guidanceClass: 'EVIDENCE_BASED_USABILITY',
        rationale:
          'Displays active filters as dismissible chips with Reset/Clear all so zero-match states remain recoverable.',
      },
    ],
  };
}

export function buildSortArchitecture(ctx: NormalizedUxContext): UxSortArchitecture {
  const sCaps = ctx.backendCapabilities.sorting;
  if (!ctx.hasSortNeed) {
    return {
      applicable: false,
      inapplicabilityJustification: ctx.prohibitedFeatures.sorting
        ? 'Sorting explicitly excluded by user/product constraints.'
        : `Posture '${ctx.posture}' does not present sortable collections.`,
      supportedModes: [],
      scope: 'UNVERIFIED',
      honestyDisclosure: 'Sorting not applicable to this architecture.',
      numericNotLexicographic: true,
      localeAwareCollator: true,
      tieBreakerPolicy: 'Not applicable.',
      missingValuesPlacement: 'ALWAYS_LAST',
      preservesOrderDuringRefresh: true,
      ariaSortAnnouncement: true,
      evidence: [],
    };
  }

  const scope = sCaps?.scope ?? 'UNVERIFIED';
  const modes: UxSortArchitecture['supportedModes'] =
    sCaps?.supportedModes && sCaps.supportedModes.length > 0
      ? [...sCaps.supportedModes]
      : ctx.posture === 'CONSUMER_EXPLORATION'
        ? ['RELEVANCE', 'NUMERICAL', 'DATE']
        : ['DATE', 'ALPHABETICAL', 'NUMERICAL', 'STATUS', 'PRIORITY'];

  return {
    applicable: true,
    supportedModes: modes,
    defaultSort: ctx.hasSearchNeed ? 'RELEVANCE (when searching) / DATE desc' : 'DATE desc',
    scope,
    honestyDisclosure:
      scope === 'PAGE_LOCAL_ONLY'
        ? 'DISCLOSURE: Current backend/data source supports sorting the DISPLAYED PAGE ONLY — never misrepresent this as whole-dataset sorting.'
        : scope === 'UNVERIFIED'
          ? 'Sort scope is UNVERIFIED — confirm whether backend sorts the full dataset globally before enabling multi-page sorting.'
          : scope === 'GLOBAL_SERVER'
            ? 'Server-side global sorting spans the entire matched dataset.'
            : 'Full client dataset is loaded in memory; sorting applies globally to loaded records.',
    numericNotLexicographic: true,
    localeAwareCollator: true,
    tieBreakerPolicy:
      'Append deterministic unique record ID as secondary tie-breaker for stable ordering.',
    missingValuesPlacement: 'ALWAYS_LAST',
    preservesOrderDuringRefresh: true,
    ariaSortAnnouncement: true,
    backendStatus: sCaps?.supported && scope !== 'UNVERIFIED' ? 'CONFIRMED' : 'UNVERIFIED',
    evidence: [
      {
        id: PHASE05_EVIDENCE.DATA_TABLE_DENSITY,
        guidanceClass: 'CONTEXTUAL_RECOMMENDATION',
        rationale:
          'Ensures numeric/financial columns sort numerically (with tabular-nums) and disclose sort scope honestly.',
      },
    ],
  };
}

export function buildPaginationArchitecture(ctx: NormalizedUxContext): UxPaginationArchitecture {
  const pCaps = ctx.backendCapabilities.pagination;
  if (!ctx.hasPaginationNeed) {
    return {
      applicable: false,
      inapplicabilityJustification: ctx.prohibitedFeatures.pagination
        ? 'Pagination explicitly excluded by user/product constraints.'
        : `Posture '${ctx.posture}' does not contain large paginated result lists.`,
      strategy: 'NONE',
      distinguishesVirtualizationNote:
        'Pagination partitions dataset retrieval/navigation; virtualization optimizes DOM rendering of already-fetched rows and does NOT substitute for pagination.',
      totalCountKnown: false,
      neverFabricatesTotal: true,
      supportsDirectDeepLink: false,
      pageSizePolicy: 'Not applicable.',
      boundaryAndEmptyBehavior: 'Not applicable.',
      staleCursorRecovery: 'Not applicable.',
      focusPolicy: 'Not applicable.',
      evidence: [],
    };
  }

  const totalKnown = pCaps?.totalCountKnown === true;
  const cursor = pCaps?.cursorBased === true;
  const needDirectJump =
    pCaps?.supportsDirectPageJump === true ||
    ctx.posture === 'OPERATIONAL_CONSOLE' ||
    ctx.posture === 'ADMIN_GOVERNANCE';

  let strategy: UxPaginationArchitecture['strategy'];
  if (cursor && !totalKnown) {
    strategy = 'CURSOR';
  } else if (!totalKnown && ctx.prohibitedFeatures.infiniteScroll) {
    strategy = 'LOAD_MORE';
  } else if (totalKnown && needDirectJump) {
    strategy = ctx.deviceProfile === 'MOBILE_FIRST' ? 'COMPACT' : 'NUMBERED';
  } else if (!totalKnown) {
    strategy = 'LOAD_MORE';
  } else if (ctx.deviceProfile === 'MOBILE_FIRST') {
    strategy = 'PREV_NEXT';
  } else {
    strategy = 'NUMBERED';
  }

  const evidence: UxEvidenceRef[] = [
    {
      id: PHASE05_EVIDENCE.TARGET_SIZE_AA,
      guidanceClass: 'WCAG_NORMATIVE',
      rationale:
        'Pagination controls maintain >= 24x24 CSS px AA target size (44x44px recommended on mobile).',
    },
    {
      id: 'INT-PAGINATION-HONEST-TOTALS',
      guidanceClass: 'INTERNAL_POLICY',
      rationale:
        'Never fabricates total result counts from unknown cursor APIs or confuses virtualization with pagination.',
    },
  ];

  return {
    applicable: true,
    strategy,
    distinguishesVirtualizationNote:
      'Pagination controls dataset windowing/deep-linking across pages; DOM virtualization only caps rendered rows inside an already-fetched window.',
    totalCountKnown: totalKnown,
    neverFabricatesTotal: true,
    supportsDirectDeepLink:
      strategy === 'NUMBERED' || strategy === 'PREV_NEXT' || strategy === 'COMPACT',
    pageSizePolicy:
      ctx.posture === 'OPERATIONAL_CONSOLE'
        ? 'Default 25 rows/page (configurable 25/50/100); preserve scroll/focus on change.'
        : 'Default 20 items/page; adjust for mobile bandwidth.',
    boundaryAndEmptyBehavior:
      'Disable Prev on page 1 and Next on final page; reset to page 1 on search/filter/sort change; recover cleanly if current page disappears after deletions.',
    staleCursorRecovery:
      'On expired/invalid cursor or deleted anchor item, explain cleanly and offer Return to first page without duplicating rows.',
    focusPolicy:
      'Move focus to result heading/summary region after page change (or newly appended first item on Load more).',
    ...(ctx.prohibitedFeatures.infiniteScroll
      ? {
          infiniteScrollGuard:
            'Infinite scroll prohibited by explicit constraint; discrete pagination/Load more enforced.',
        }
      : {
          infiniteScrollGuard:
            'Infinite scroll avoided where direct lookup, footer reachability, or position recovery is essential.',
        }),
    backendStatus: pCaps?.supported ? 'CONFIRMED' : 'UNVERIFIED',
    evidence,
  };
}
