import type {
  UxEvidenceRef,
  UxIaIssue,
  UxInformationArchitecture,
  UxNavigationArchitecture,
  UxNavigationItem,
  UxNavigationPattern,
} from '@uiforge/contracts';
import { PHASE05_EVIDENCE } from '../design-context/shared.js';
import type { NormalizedUxContext } from './types.js';

const ALL_PATTERNS: ReadonlyArray<UxNavigationPattern> = [
  'GLOBAL_TOP_BAR',
  'SIDEBAR_TWO_TIER',
  'LOCAL_SUBNAV',
  'CONTEXTUAL_LINKS',
  'UTILITY_BAR',
  'BREADCRUMBS',
  'TABS_LOCAL',
  'MOBILE_DRAWER',
  'IN_PAGE_TOC',
  'COMMAND_PALETTE',
  'SEQUENTIAL_STEPPER',
];

function selectMinimalNavigationPatterns(
  ctx: NormalizedUxContext,
  ia: UxInformationArchitecture,
): {
  selected: UxNavigationPattern[];
  omitted: Array<{ pattern: UxNavigationPattern; reason: string }>;
  rationale: string;
} {
  const destCount = ia.destinations.length;
  const maxDepth = ia.maxObservedDepth;
  const selected = new Set<UxNavigationPattern>();

  if (ctx.posture === 'OPERATIONAL_CONSOLE' || ctx.posture === 'ADMIN_GOVERNANCE') {
    selected.add('SIDEBAR_TWO_TIER');
    selected.add('UTILITY_BAR');
    if (maxDepth >= 2 || destCount >= 5) selected.add('BREADCRUMBS');
    if (ctx.expertiseLevel === 'EXPERT' && destCount >= 4 && !ctx.prohibitedFeatures.search) {
      selected.add('COMMAND_PALETTE');
    }
    if (ctx.deviceProfile !== 'DESKTOP_FIRST' || destCount >= 4) {
      selected.add('MOBILE_DRAWER');
    }
  } else if (ctx.posture === 'DOCUMENTATION_REFERENCE') {
    selected.add('GLOBAL_TOP_BAR');
    selected.add('SIDEBAR_TWO_TIER');
    selected.add('BREADCRUMBS');
    selected.add('IN_PAGE_TOC');
    selected.add('MOBILE_DRAWER');
  } else if (
    ctx.posture === 'TRANSACTIONAL_WORKFLOW' ||
    ctx.posture === 'AUTHENTICATION_SECURITY'
  ) {
    if (ctx.hasMultiStepFlow) selected.add('SEQUENTIAL_STEPPER');
    selected.add('UTILITY_BAR');
    if (destCount > 1) selected.add('CONTEXTUAL_LINKS');
  } else if (ctx.posture === 'EDITORIAL_READING') {
    selected.add('GLOBAL_TOP_BAR');
    selected.add('IN_PAGE_TOC');
    if (maxDepth >= 2) selected.add('BREADCRUMBS');
    if (destCount > 3) selected.add('MOBILE_DRAWER');
  } else if (ctx.posture === 'LEARNING_FLOW') {
    selected.add('SIDEBAR_TWO_TIER');
    selected.add('SEQUENTIAL_STEPPER');
    selected.add('BREADCRUMBS');
    selected.add('MOBILE_DRAWER');
  } else if (ctx.posture === 'CONSUMER_EXPLORATION') {
    selected.add('GLOBAL_TOP_BAR');
    selected.add('UTILITY_BAR');
    if (maxDepth >= 2) selected.add('BREADCRUMBS');
    selected.add('MOBILE_DRAWER');
  } else {
    // MARKETING_CONVERSION: minimal top chrome, zero dashboard sidebar bloat!
    selected.add('GLOBAL_TOP_BAR');
    if (destCount > 3) selected.add('MOBILE_DRAWER');
    if (destCount >= 2) selected.add('CONTEXTUAL_LINKS');
  }

  if (ia.destinations.some((d) => d.tier === 'SECONDARY')) {
    selected.add('LOCAL_SUBNAV');
  }
  // Ensure at least one pattern is always chosen.
  if (selected.size === 0) selected.add('CONTEXTUAL_LINKS');

  const reasons: Record<UxNavigationPattern, string> = {
    GLOBAL_TOP_BAR:
      'Redundant with persistent two-tier sidebar or distraction in focused transactional flow.',
    SIDEBAR_TWO_TIER:
      'Unjustified persistent chrome for small destination count or focused reading/marketing posture.',
    LOCAL_SUBNAV: 'No secondary sibling sub-destinations require local scoping.',
    CONTEXTUAL_LINKS: 'Primary/hierarchical navigation covers current destination graph cleanly.',
    UTILITY_BAR: 'No account/notification/utility actions justify a dedicated utility strip.',
    BREADCRUMBS: 'Shallow hierarchy does not require ancestor trail orientation.',
    TABS_LOCAL:
      'Route links are preferred over tabs for distinct URL destinations (tabs reserved strictly for local view switching).',
    MOBILE_DRAWER: 'Minimal destination count fits directly without drawer chrome.',
    IN_PAGE_TOC: 'Posture is task/transactional rather than long-form reading or documentation.',
    COMMAND_PALETTE:
      'Unnecessary keyboard accelerator chrome for novice/low-destination experiences or when search is prohibited.',
    SEQUENTIAL_STEPPER: 'Workflow is non-sequential; numbered progress chrome would mislead users.',
  };

  const selectedArr = ALL_PATTERNS.filter((p) => selected.has(p));
  const omitted = ALL_PATTERNS.filter((p) => !selected.has(p)).map((p) => ({
    pattern: p,
    reason: reasons[p],
  }));

  const rationale = `Selected ${selectedArr.length} minimal navigation pattern(s) (${selectedArr.join(', ')}) for posture '${ctx.posture}' with ${destCount} destination(s) and max depth ${maxDepth}.`;
  return { selected: selectedArr, omitted, rationale };
}

export function buildNavigationArchitecture(
  ctx: NormalizedUxContext,
  ia: UxInformationArchitecture,
): UxNavigationArchitecture {
  const { selected, omitted, rationale } = selectMinimalNavigationPatterns(ctx, ia);
  const primaryGroup: UxNavigationPattern = selected.includes('SIDEBAR_TWO_TIER')
    ? 'SIDEBAR_TWO_TIER'
    : selected.includes('GLOBAL_TOP_BAR')
      ? 'GLOBAL_TOP_BAR'
      : selected[0]!;

  const items: UxNavigationItem[] = ia.destinations.map((d) => {
    const group: UxNavigationPattern =
      d.tier === 'UTILITY' && selected.includes('UTILITY_BAR')
        ? 'UTILITY_BAR'
        : d.tier === 'SECONDARY' && selected.includes('LOCAL_SUBNAV')
          ? 'LOCAL_SUBNAV'
          : d.tier === 'CONTEXTUAL' && selected.includes('CONTEXTUAL_LINKS')
            ? 'CONTEXTUAL_LINKS'
            : primaryGroup;
    return {
      id: `NAV-${d.id}`,
      label: d.title,
      semanticElement: 'LINK',
      route: d.route,
      group,
      ...(d.parentId ? { parentId: `NAV-${d.parentId}` } : {}),
      activeRule: `Set aria-current="page" when active pathname matches '${d.route}'.`,
      accessibleName: d.title,
      iconOnly: false,
      ...(ctx.hasPermissionConstraints
        ? {
            permissionHint: 'Guard server-side route & API; client hiding is UX convenience only.',
          }
        : {}),
      unavailableBehavior: ctx.hasPermissionConstraints ? 'EXPLAIN_ACCESS' : 'DISABLE_WITH_REASON',
      unsavedChangesGuard: ctx.hasFormsNeed || d.contentClassification === 'TRANSACTIONAL',
      ...(d.brownfieldDisposition ? { brownfieldDisposition: d.brownfieldDisposition } : {}),
    };
  });

  // Detect duplicate/contradictory nav targets or unlabelled icon-only primary items
  const issues: UxIaIssue[] = [];
  const seenRoutes = new Map<string, string[]>();
  for (const item of items) {
    if (item.iconOnly && (!item.accessibleName || item.accessibleName.trim().length === 0)) {
      issues.push({
        code: 'NAV-UNLABELLED-ICON-ONLY',
        severity: 'ERROR',
        message: `Icon-only navigation item '${item.id}' lacks accessible name.`,
        affectedIds: [item.id],
        remediation: 'Add a visible text label or explicit aria-label (SC 4.1.2).',
      });
    }
    if (item.semanticElement === 'TAB' && item.route) {
      issues.push({
        code: 'NAV-TABS-AS-ROUTES',
        severity: 'WARNING',
        message: `Navigation item '${item.id}' uses TAB semantics for route '${item.route}'.`,
        affectedIds: [item.id],
        remediation:
          'Use semantic <a> route links for URL destinations; reserve tabs for in-page view switches.',
      });
    }
    if (item.route) {
      const k = item.route.toLowerCase();
      seenRoutes.set(k, [...(seenRoutes.get(k) ?? []), item.id]);
    }
  }
  for (const [r, ids] of seenRoutes.entries()) {
    if (ids.length > 1) {
      issues.push({
        code: 'NAV-DUPLICATE-DESTINATION',
        severity: 'ERROR',
        message: `Navigation items point to duplicate destination '${r}': ${ids.join(', ')}.`,
        affectedIds: ids,
        remediation: 'Deduplicate or clearly separate route navigation from action triggers.',
      });
    }
  }
  if (ctx.brownfieldRoutes.length > 0) {
    const navRoutes = new Set(items.map((i) => i.route));
    for (const bf of ctx.brownfieldRoutes) {
      if (bf.disposition === 'PRESERVE' && !navRoutes.has(bf.path)) {
        issues.push({
          code: 'NAV-BROKEN-BROWNFIELD-LINK',
          severity: 'ERROR',
          message: `Preserved brownfield route '${bf.path}' is missing from navigation.`,
          affectedIds: [bf.path],
          remediation: 'Restore link to preserved route or record an approved migration decision.',
        });
      }
    }
  }

  const evidence: UxEvidenceRef[] = [
    {
      id: PHASE05_EVIDENCE.KEYBOARD_AND_NAME_ROLE_VALUE,
      guidanceClass: 'WCAG_NORMATIVE',
      rationale:
        'Distinguishes semantic links (<a>) from action buttons (<button>) with complete keyboard access and aria-current state.',
    },
    {
      id: PHASE05_EVIDENCE.TARGET_SIZE_AA,
      guidanceClass: 'WCAG_NORMATIVE',
      rationale: 'Requires at least 24x24 CSS px interactive targets (WCAG 2.2 SC 2.5.8).',
    },
    ...(ctx.pointerType === 'COARSE_TOUCH' || ctx.deviceProfile === 'MOBILE_FIRST'
      ? [
          {
            id: PHASE05_EVIDENCE.TOUCH_TARGET_44PX,
            guidanceClass: 'EVIDENCE_BASED_USABILITY' as const,
            rationale:
              'Recommends 44x44 CSS px / pt touch targets on mobile/coarse-pointer devices (platform HIG / AAA SC 2.5.5 ergonomics).',
          },
        ]
      : []),
    ...(selected.includes('MOBILE_DRAWER')
      ? [
          {
            id: PHASE05_EVIDENCE.MODAL_FOCUS_TRAP,
            guidanceClass: 'APG_PATTERN' as const,
            rationale:
              'Mobile navigation drawer traps focus while open, dismisses on Escape, and restores focus to trigger.',
          },
        ]
      : []),
  ];

  return {
    selectedPatterns: selected,
    omittedPatterns: omitted,
    selectionRationale: rationale,
    items,
    mobileAdaptation: selected.includes('MOBILE_DRAWER')
      ? `Collapse '${primaryGroup}' below tablet breakpoint into an accessible drawer with aria-expanded/aria-controls, Escape close, and explicit close control (no dead-end drawer).`
      : 'Compact destination set reflows cleanly onto narrow viewports without truncation or hidden drawer.',
    backAndDeepLinkPolicy:
      'Every destination owns a canonical URL supporting browser Back/Forward history, direct deep-link refresh, and unsaved-form navigation confirmation when dirty.',
    focusAndKeyboardPolicy:
      'Expose <nav aria-label="..."> landmarks with skip-to-main link, visible :focus-visible ring, aria-current="page" active indicator, and full Tab/Enter activation.',
    localizationPolicy:
      ctx.direction === 'rtl' || ctx.direction === 'mixed'
        ? `Use CSS logical properties (inline-start/inline-end) and mirror sidebar/breadcrumb chevrons for '${ctx.direction}' locales (${ctx.locales.join(', ')}); allow label wrapping without fixed English widths.`
        : 'Use CSS logical properties and avoid fixed pixel widths so translated labels expand without clipping.',
    clientHidingAuthDisclaimer:
      'Hiding or disabling a navigation item in the client UI NEVER enforces backend authorization; server APIs and routes MUST verify permissions independently.',
    issues,
    evidence,
  };
}
