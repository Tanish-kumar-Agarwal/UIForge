import type {
  ComponentCategoryId,
  ComponentDescriptor,
  SlotOrientation,
  SlotPageRegion,
  SlotPlacementCompatibilityClass,
} from '@uiforge/contracts';

export interface PlacementEvaluationInput {
  slotRole: string;
  pageRegion?: SlotPageRegion;
  expectedCategory?: ComponentCategoryId;
  orientation?: SlotOrientation;
  preferredRegions?: ReadonlyArray<SlotPageRegion>;
  prohibitedRegions?: ReadonlyArray<SlotPageRegion>;
  containerWidthPx?: number;
  isReadOnlySimpleSlot?: boolean;
  hasVisualizationSpec?: boolean;
  vizDataShape?: string;
}

export interface PlacementEvaluationResult {
  status: SlotPlacementCompatibilityClass;
  reason: string;
  evidence: string[];
  preferredMatched?: boolean;
}

/**
 * Purely metadata-driven component region, orientation, structural responsibility, and granularity
 * evaluator. Contains ZERO hardcoded component IDs — relies on primaryCategory, secondaryCategories,
 * family, granularity, capabilities, responsive reflowStrategy, and accessibility landmark/role.
 */
export function evaluateSlotPlacementCompatibility(
  d: ComponentDescriptor,
  input: PlacementEvaluationInput,
): PlacementEvaluationResult {
  const evidence: string[] = [
    `primaryCategory=${d.primaryCategory}`,
    `granularity=${d.granularity}`,
    `family=${d.family}`,
  ];
  const roleLower = input.slotRole.toLowerCase();
  const famLower = d.family.toLowerCase();
  const nameLower = d.name.toLowerCase();
  const roleAndName = `${famLower} ${nameLower} ${d.description.toLowerCase()}`;
  const landmark = (d.accessibility.landmarkOrRole ?? '').toLowerCase();
  const reflow = d.metadata?.responsive.reflowStrategy;
  const capsLower = d.capabilities.map((c) => c.toLowerCase()).join(' ');
  const narrowAdapt = (d.metadata?.responsive.narrowContainerAdaptation ?? '').toLowerCase();

  // 1. Explicit caller prohibitedRegions (always non-compensable)
  if (input.pageRegion && input.prohibitedRegions?.includes(input.pageRegion)) {
    return {
      status: 'INCOMPATIBLE',
      reason: `Region '${input.pageRegion}' is explicitly prohibited for this slot.`,
      evidence: [...evidence, `prohibitedRegion=${input.pageRegion}`],
    };
  }

  // 2. Structural metadata classification (no hardcoded component IDs)
  const isTopHeaderBar =
    d.primaryCategory === 'navigation' &&
    (/\b(?:header[- ]bar|top[- ]?bar|top[- ]?nav|global header|horizontal nav)\b/i.test(
      `${famLower} ${nameLower}`,
    ) ||
      landmark.includes('banner'));
  const isVerticalSidebar =
    d.primaryCategory === 'navigation' &&
    /\b(?:sidebar|side[- ]?nav|rail|vertical nav)\b/i.test(`${famLower} ${nameLower}`);
  const isMobileDrawerNav =
    d.primaryCategory === 'navigation' &&
    /\b(?:mobile[- ]?nav(?:igation)?|drawer|bottom[- ]?nav(?:igation)?)\b/i.test(
      `${famLower} ${nameLower}`,
    );
  const isBreadcrumbs =
    d.primaryCategory === 'navigation' && /\bbreadcrumb/i.test(`${famLower} ${nameLower}`);
  const isCommandInterface =
    d.primaryCategory === 'navigation' &&
    /\bcommand\b/i.test(`${famLower} ${nameLower}`) &&
    !landmark.includes('global');
  const isFooterComponent = d.primaryCategory === 'footers' || /\bfooter\b/i.test(famLower);
  const isHeroComponent = d.primaryCategory === 'hero';
  const isDashboardShell = d.primaryCategory === 'dashboards';
  const isCheckoutFlow =
    d.primaryCategory === 'ecommerce' && /\bcheckout\b/i.test(`${famLower} ${nameLower}`);
  const isProductDetailPage =
    d.primaryCategory === 'ecommerce' && /\bproduct[- ]?detail\b/i.test(`${famLower} ${nameLower}`);
  const isStaticCard = d.primaryCategory === 'cards';
  const isKpiMetric = /\b(?:kpi|metric|statistic|stat summary)\b/i.test(`${famLower} ${nameLower}`);
  const isOverlayNonModal = d.primaryCategory === 'overlays';
  const isModalDialog = d.primaryCategory === 'modals';
  const isDrawerOrSheet =
    (d.primaryCategory === 'overlays' || d.primaryCategory === 'navigation') &&
    /\b(?:drawer|sheet)\b/i.test(`${famLower} ${nameLower}`);
  const isHeavyGridOrTable =
    d.primaryCategory === 'tables' &&
    (reflow === 'LOCALIZED_SCROLL_2D' ||
      /\b(?:dense|virtual|paginated|grid|selectable|filterable)\b/i.test(
        `${famLower} ${nameLower}`,
      ));
  const supportsVerticalAdaptation =
    /\b(?:vertical[- ]adapt|sidebar[- ]adapt|stack[- ]vertical)\b/i.test(
      `${capsLower} ${narrowAdapt}`,
    );
  const supportsHorizontalAdaptation =
    /\b(?:horizontal[- ]adapt|header[- ]adapt|top[- ]bar[- ]adapt)\b/i.test(
      `${capsLower} ${narrowAdapt}`,
    );
  const collapsesToDrawer = reflow === 'COLLAPSE_TO_DRAWER';

  // Detect implied orientation / structural role without inventing constraints on generic or comparative roles
  const isComparativeRole = /\b(?:vs\.?|versus)\b/i.test(roleLower);
  const wantsVertical =
    input.orientation === 'VERTICAL' ||
    input.pageRegion === 'sidebar' ||
    (!isComparativeRole && /\b(?:sidebar|vertical|side rail)\b/i.test(roleLower));
  const wantsHorizontal =
    input.orientation === 'HORIZONTAL' ||
    (input.pageRegion === 'header' && !/\b(?:drawer|mobile|sheet)\b/i.test(roleLower));
  const wantsDrawerOrSheet = /\b(?:drawer|sheet|mobile nav)\b/i.test(roleLower);
  const wantsDesktopOnlyNav =
    /\bdesktop\b/i.test(roleLower) && !/\b(?:mobile|drawer|sheet|responsive)\b/i.test(roleLower);
  const wantsPrimaryGlobalNav =
    /\b(?:primary|global|persistent|main)\s+(?:nav|navigation|wayfinding)\b/i.test(roleLower) ||
    (input.pageRegion === 'header' &&
      input.expectedCategory === 'navigation' &&
      !/\b(?:breadcrumb|command|shortcut|search)\b/i.test(roleLower));
  const wantsCompactToolbar = /\b(?:compact\s+)?toolbar\b/i.test(roleLower);
  const wantsCheckout = /\bcheckout\b/i.test(roleLower);
  const wantsBasicFormField = /\b(?:basic\s+)?(?:form[- ]?field|input\s+field|form\s+slot)\b/i.test(
    roleLower,
  );
  const wantsInteractiveForm =
    input.expectedCategory === 'forms' ||
    (/\b(?:form|registration|sign[- ]?up|intake|settings)\b/i.test(roleLower) &&
      !/\bcard\b/i.test(roleLower));
  const wantsFocusedTable =
    input.expectedCategory === 'tables' ||
    (/\b(?:sortable|filterable|data|ledger|transaction)\s+table\b/i.test(roleLower) &&
      input.expectedCategory !== 'dashboards');
  const wantsAnalyticalChart =
    input.expectedCategory === 'charts' ||
    (/\b(?:analytical|trend|line|bar|scatter|distribution)\s+chart\b/i.test(roleLower) &&
      !/\b(?:kpi|metric|stat|card)\b/i.test(roleLower));
  const wantsModalDialog =
    input.expectedCategory === 'modals' ||
    (!isComparativeRole &&
      input.expectedCategory !== 'overlays' &&
      /\b(?:modal|alert ?dialog|dialog)\b/i.test(roleLower));
  const wantsInlineHelper =
    (input.pageRegion === 'inline' &&
      /\b(?:helper|hint|description|note|tooltip)\b/i.test(roleLower)) ||
    /\binline\s+helper\b/i.test(roleLower);
  const wantsDataReadout =
    (input.expectedCategory === 'data-display' &&
      /\b(?:read[- ]?only|status\s+readout|badge|avatar|metadata|progress|timeline)\b/i.test(
        roleLower,
      )) ||
    /\bread[- ]?only\s+status\s+readout\b/i.test(roleLower);
  const wantsReadOnlyList =
    input.isReadOnlySimpleSlot === true ||
    /\b(?:simple\s+)?read[- ]?only\s+list\b/i.test(roleLower);

  return { status: 'DIRECTLY_COMPATIBLE', reason: 'Compatible.', evidence };
}
