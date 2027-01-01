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

  // 3. Hard structural & orientation incompatibilities
  // 3a. Horizontal header bar inside vertical sidebar (unless explicit vertical adaptation exists)
  if (isTopHeaderBar && wantsVertical && !wantsDrawerOrSheet) {
    if (supportsVerticalAdaptation) {
      return {
        status: 'SUPPORTED_ADAPTATION',
        reason: `Header navigation '${d.name}' documents explicit vertical adaptation for sidebar placement.`,
        evidence: [...evidence, 'orientation=VERTICAL', 'verticalAdaptation=true'],
      };
    }
    return {
      status: 'INCOMPATIBLE',
      reason: `Horizontal header navigation '${d.name}' lacks vertical adaptation evidence for sidebar/vertical placement.`,
      evidence: [
        ...evidence,
        `pageRegion=${input.pageRegion ?? 'UNSPECIFIED'}`,
        'orientation=VERTICAL',
      ],
    };
  }

  // 3b. Vertical sidebar inside horizontal header navigation (allow collapse-to-drawer adaptation if requested!)
  if (isVerticalSidebar && wantsDrawerOrSheet && collapsesToDrawer) {
    return {
      status: 'SUPPORTED_ADAPTATION',
      reason: `Sidebar navigation '${d.name}' supports COLLAPSE_TO_DRAWER responsive adaptation into a drawer/sheet.`,
      evidence: [...evidence, `reflow=${reflow}`, 'drawerAdaptation=true'],
    };
  }
  if (isVerticalSidebar && wantsHorizontal) {
    if (supportsHorizontalAdaptation) {
      return {
        status: 'SUPPORTED_ADAPTATION',
        reason: `Sidebar navigation '${d.name}' documents explicit horizontal adaptation.`,
        evidence: [...evidence, 'orientation=HORIZONTAL', 'horizontalAdaptation=true'],
      };
    }
    return {
      status: 'INCOMPATIBLE',
      reason: `Vertical sidebar navigation '${d.name}' is structurally incompatible with a horizontal header bar slot.`,
      evidence: [
        ...evidence,
        `pageRegion=${input.pageRegion ?? 'UNSPECIFIED'}`,
        'orientation=HORIZONTAL',
      ],
    };
  }

  // 3c. Mobile drawer inside desktop-only navigation vs responsive drawer adaptation
  if (isMobileDrawerNav && wantsDesktopOnlyNav) {
    return {
      status: 'INCOMPATIBLE',
      reason: `Mobile drawer navigation '${d.name}' is unsuitable as primary desktop-only navigation without a desktop bar pattern.`,
      evidence: [...evidence, 'desktopOnlyNav=true'],
    };
  }
  if (isTopHeaderBar && wantsDrawerOrSheet && collapsesToDrawer) {
    return {
      status: 'SUPPORTED_ADAPTATION',
      reason: `Responsive navigation '${d.name}' intentionally transforms into a drawer via COLLAPSE_TO_DRAWER.`,
      evidence: [...evidence, `reflow=${reflow}`],
    };
  }
  if (isDrawerOrSheet && wantsDrawerOrSheet) {
    return {
      status: 'DIRECTLY_COMPATIBLE',
      reason: `Drawer/sheet '${d.name}' matches requested drawer/sheet slot directly.`,
      evidence,
    };
  }

  // 3d. Footer inside primary navigation
  if (
    isFooterComponent &&
    (wantsPrimaryGlobalNav || input.pageRegion === 'header' || input.pageRegion === 'sidebar')
  ) {
    return {
      status: 'INCOMPATIBLE',
      reason: `Footer component '${d.name}' cannot satisfy a header/sidebar primary navigation slot.`,
      evidence: [...evidence, `pageRegion=${input.pageRegion ?? 'UNSPECIFIED'}`],
    };
  }

  // 3e. Breadcrumbs or command palette replacing persistent primary global navigation
  if (isBreadcrumbs && wantsPrimaryGlobalNav) {
    return {
      status: 'INCOMPATIBLE',
      reason: `Breadcrumbs '${d.name}' represent hierarchical trail context, not persistent primary global navigation.`,
      evidence: [...evidence, 'primaryGlobalNav=true'],
    };
  }
  if (isCommandInterface && wantsPrimaryGlobalNav) {
    return {
      status: 'INCOMPATIBLE',
      reason: `Command interface '${d.name}' is an invoke-on-demand launcher, not persistent global navigation.`,
      evidence: [...evidence, 'primaryGlobalNav=true'],
    };
  }

  // 3f. Hero inside compact toolbar or focused atomic data-display readout
  if (
    isHeroComponent &&
    (wantsCompactToolbar ||
      (input.containerWidthPx !== undefined && input.containerWidthPx < 480 && wantsCompactToolbar))
  ) {
    return {
      status: 'INCOMPATIBLE',
      reason: `Hero section '${d.name}' is far too prominent/large for a compact toolbar slot.`,
      evidence: [...evidence, 'compactToolbar=true'],
    };
  }
  if (isHeroComponent && wantsDataReadout) {
    return {
      status: 'INCOMPATIBLE',
      reason: `Hero/announcement banner '${d.name}' cannot substitute for a compact read-only data-display status readout.`,
      evidence: [...evidence, 'heroVsReadout=true'],
    };
  }

  // 3g. Granularity mismatches (dashboard in table, card in checkout, checkout in form field, product detail in card)
  if (
    isDashboardShell &&
    (wantsFocusedTable || wantsAnalyticalChart || wantsBasicFormField || wantsInteractiveForm)
  ) {
    return {
      status: 'INCOMPATIBLE',
      reason: `Full dashboard shell '${d.name}' cannot substitute for a focused atomic/pattern slot ('${input.slotRole}').`,
      evidence: [...evidence, 'shellVsFocusedSlot=true'],
    };
  }
  if (isStaticCard && wantsCheckout) {
    return {
      status: 'INCOMPATIBLE',
      reason: `Card component '${d.name}' cannot replace a full-page checkout workflow.`,
      evidence: [...evidence, 'cardVsCheckout=true'],
    };
  }
  if (isCheckoutFlow && wantsBasicFormField) {
    return {
      status: 'INCOMPATIBLE',
      reason: `Complete checkout flow '${d.name}' cannot fit inside a basic form-field slot.`,
      evidence: [...evidence, 'checkoutVsField=true'],
    };
  }
  if (isProductDetailPage && input.expectedCategory === 'cards') {
    return {
      status: 'INCOMPATIBLE',
      reason: `Full product detail page '${d.name}' cannot substitute for a product card slot.`,
      evidence: [...evidence, 'detailPageVsCard=true'],
    };
  }

  // 3h. Semantic role replacements (KPI vs chart, tooltip vs modal, dialog vs inline helper, card vs form)
  if (isKpiMetric && d.primaryCategory !== 'charts' && wantsAnalyticalChart) {
    return {
      status: 'INCOMPATIBLE',
      reason: `KPI/metric readout '${d.name}' cannot replace an analytical chart visualization.`,
      evidence: [...evidence, 'kpiVsChart=true'],
    };
  }
  if (isOverlayNonModal && !isDrawerOrSheet && wantsModalDialog) {
    return {
      status: 'INCOMPATIBLE',
      reason: `Non-modal overlay/tooltip '${d.name}' lacks modal focus-trap semantics required for a dialog slot.`,
      evidence: [...evidence, 'overlayVsModal=true'],
    };
  }
  if (isModalDialog && wantsInlineHelper) {
    return {
      status: 'INCOMPATIBLE',
      reason: `Blocking modal dialog '${d.name}' cannot replace a non-blocking inline helper description.`,
      evidence: [...evidence, 'modalVsInlineHelper=true'],
    };
  }
  if (
    isModalDialog &&
    input.expectedCategory === 'forms' &&
    !/\b(?:modal|dialog|popup)\b/i.test(roleLower)
  ) {
    return {
      status: 'INCOMPATIBLE',
      reason: `Modal wrapper '${d.name}' cannot substitute for standalone form slot '${input.slotRole}'.`,
      evidence: [...evidence, 'modalVsStandaloneForm=true'],
    };
  }
  if (isStaticCard && wantsInteractiveForm) {
    return {
      status: 'INCOMPATIBLE',
      reason: `Static content card '${d.name}' cannot replace an interactive form workflow.`,
      evidence: [...evidence, 'cardVsForm=true'],
    };
  }

  // 3i. Interactive heavy grid replacing simple read-only list without justification
  if (isHeavyGridOrTable && wantsReadOnlyList) {
    return {
      status: 'CONDITIONAL_ADAPTATION',
      reason: `Heavy interactive table/grid '${d.name}' exceeds a simple read-only list requirement; prefer a lightweight list/description list unless sorting/filtering is required.`,
      evidence: [...evidence, 'heavyGridVsSimpleList=true'],
    };
  }

  // 3j. Required chart visualization inside insufficiently sized container
  if (
    (d.primaryCategory === 'charts' || input.hasVisualizationSpec) &&
    input.containerWidthPx !== undefined &&
    input.containerWidthPx < 240 &&
    input.vizDataShape !== 'single-kpi'
  ) {
    return {
      status: 'INCOMPATIBLE',
      reason: `Container width ${input.containerWidthPx}px is too narrow (<240px) for legible chart '${d.name}'.`,
      evidence: [...evidence, `containerWidthPx=${input.containerWidthPx}`],
    };
  }

  // 4. Unknown placement evidence check (never invent a mandatory restriction!)
  const hasPlacementEvidence =
    d.metadata !== undefined || landmark.length > 0 || roleAndName.length > 0;
  if (!hasPlacementEvidence) {
    return {
      status: 'UNKNOWN_COMPATIBILITY',
      reason: `Component '${d.name}' lacks structural placement metadata; compatibility cannot be statically established.`,
      evidence,
    };
  }
  if (!d.metadata && !input.expectedCategory && !input.orientation && !input.pageRegion) {
    return {
      status: 'UNKNOWN_COMPATIBILITY',
      reason: `Insufficient slot and descriptor placement metadata for '${d.name}'.`,
      evidence,
    };
  }

  // 5. Soft preferredRegions evaluation & adaptable secondary-category match
  const preferredMatched =
    input.pageRegion && input.preferredRegions && input.preferredRegions.length > 0
      ? input.preferredRegions.includes(input.pageRegion)
      : undefined;

  if (
    input.expectedCategory &&
    d.primaryCategory !== input.expectedCategory &&
    d.secondaryCategories.includes(input.expectedCategory)
  ) {
    return {
      status: 'CONDITIONAL_ADAPTATION',
      reason: `Component '${d.name}' belongs to '${d.primaryCategory}' and matches '${input.expectedCategory}' only via secondary category membership.`,
      evidence: [...evidence, `secondaryCategoryMatch=${input.expectedCategory}`],
      ...(preferredMatched !== undefined ? { preferredMatched } : {}),
    };
  }

  if (preferredMatched === false) {
    return {
      status: 'SUPPORTED_ADAPTATION',
      reason: `Component '${d.name}' is structurally usable in '${input.pageRegion}', though preferred region(s) are [${input.preferredRegions!.join(', ')}].`,
      evidence: [...evidence, `preferredRegions=${input.preferredRegions!.join('|')}`],
      preferredMatched: false,
    };
  }

  return {
    status: 'DIRECTLY_COMPATIBLE',
    reason: `Component '${d.name}' (${d.primaryCategory}, ${d.granularity}) is compatible with slot '${input.slotRole}'${input.pageRegion ? ` in region '${input.pageRegion}'` : ''}.`,
    evidence: [
      ...evidence,
      ...(input.pageRegion ? [`pageRegion=${input.pageRegion}`] : []),
      ...(input.orientation ? [`orientation=${input.orientation}`] : []),
    ],
    ...(preferredMatched !== undefined ? { preferredMatched } : {}),
  };
}
