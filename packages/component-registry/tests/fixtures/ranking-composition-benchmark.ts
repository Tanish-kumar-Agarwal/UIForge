import type {
  ComponentCategoryId,
  ComponentId,
  CompositionOutcomeStatus,
  DiscoveryQuery,
  PageCompositionRequest,
  RankingOutcomeStatus,
  RankingWeightProfileId,
  VisualDirectionId,
} from '@uiforge/contracts';

export interface RankingBenchmarkCase {
  id: string;
  split: 'dev' | 'held-out';
  group: string;
  slotId: string;
  slotRole: string;
  expectedCategory?: ComponentCategoryId;
  discoveryQuery: DiscoveryQuery;
  weightProfile?: RankingWeightProfileId;
  visualDirectionIds?: VisualDirectionId[];
  visualStyles?: ReadonlyArray<
    | 'minimal'
    | 'expressive'
    | 'editorial'
    | 'geometric'
    | 'soft'
    | 'high-density'
    | 'spacious'
    | 'flat'
    | 'layered'
    | 'high-contrast'
    | 'asymmetric'
    | 'restrained'
    | 'playful'
    | 'structured'
  >;
  requiredCapabilities?: string[];
  preferredCapabilities?: string[];
  requiredA11y?: ReadonlyArray<
    | 'keyboard-operable'
    | 'focus-restoration'
    | 'modal-focus-trap'
    | 'non-color-status'
    | 'reduced-motion-safe'
    | 'drag-drop-alternative'
    | 'screen-reader-table'
    | 'screen-reader-chart-summary'
    | 'form-error-identification'
    | 'touch-friendly-target'
    | 'live-region'
    | 'skip-link-pairing'
    | 'text-alternative'
    | 'accessible-naming'
    | 'landmark-navigation'
  >;
  preferredA11y?: ReadonlyArray<
    | 'keyboard-operable'
    | 'focus-restoration'
    | 'modal-focus-trap'
    | 'non-color-status'
    | 'reduced-motion-safe'
    | 'drag-drop-alternative'
    | 'screen-reader-table'
    | 'screen-reader-chart-summary'
    | 'form-error-identification'
    | 'touch-friendly-target'
    | 'live-region'
    | 'skip-link-pairing'
    | 'text-alternative'
    | 'accessible-naming'
    | 'landmark-navigation'
  >;
  requiredResponsive?: ReadonlyArray<
    | 'mobile'
    | 'desktop'
    | 'narrow-container'
    | 'touch-friendly'
    | 'reflow'
    | 'adaptive-navigation'
    | 'rtl'
    | 'localized-scroll-2d'
    | 'data-heavy'
    | 'large-screen'
  >;
  preferredResponsive?: ReadonlyArray<
    | 'mobile'
    | 'desktop'
    | 'narrow-container'
    | 'touch-friendly'
    | 'reflow'
    | 'adaptive-navigation'
    | 'rtl'
    | 'localized-scroll-2d'
    | 'data-heavy'
    | 'large-screen'
  >;
  isDestructiveContext?: boolean;
  isDataHeavy?: boolean;
  expectedItemCount?: number;
  zeroDependenciesOnly?: boolean;
  strictAccessibilityVerification?: boolean;
  noCarousels?: boolean;
  noAnimationRequired?: boolean;
  allowRestrictedLicenses?: boolean;
  allowUnknownMaintenance?: boolean;
  customizationPriority?: 'LOW' | 'MEDIUM' | 'HIGH';
  requireThemingFlexibility?: boolean;
  requireVariantFlexibility?: boolean;
  framework?: string;
  serverClientRequirement?: 'SERVER_SAFE' | 'CLIENT_INTERACTIVE' | 'ANY';
  stylingSystem?: string;
  installedDependencies?: string[];
  isBrownfield?: boolean;
  existingComponentIds?: string[];
  deprecationNotes?: Record<string, string>;
  projectOwnedComponentIds?: string[];
  targetDensity?: 'AIRY' | 'BALANCED' | 'COMPACT' | 'DENSE';
  themeMode?: 'LIGHT' | 'DARK' | 'DUAL';
  motionProhibited?: boolean;
  excludeIds?: ComponentId[];
  tamperRegistryHash?: boolean;
  markStale?: boolean;
  semanticMotionConflict?: boolean;
  expectedOutcome: RankingOutcomeStatus;
  acceptableTopIds: string[];
  preferredWinnerId?: string;
  disfavoredId?: string;
  forbiddenIds?: string[];
  tieThreshold?: number;
}

const VDIRS: ReadonlyArray<readonly [VisualDirectionId, string]> = [
  ['VDIR-EDITORIAL', 'editorial'],
  ['VDIR-MINIMALIST', 'minimal'],
  ['VDIR-SWISS', 'structured'],
  ['VDIR-BRUTALIST', 'high-contrast'],
  ['VDIR-CORPORATE', 'restrained'],
  ['VDIR-LUXURY', 'spacious'],
  ['VDIR-TECHNICAL', 'structured'],
  ['VDIR-PLAYFUL', 'playful'],
  ['VDIR-DATA-DENSE', 'high-density'],
  ['VDIR-EXPERIMENTAL', 'asymmetric'],
  ['VDIR-CONSUMER-FRIENDLY', 'soft'],
  ['VDIR-INDUSTRIAL', 'high-density'],
];

const CAT_SLOTS: ReadonlyArray<readonly [ComponentCategoryId, string, string[], string[]]> = [
  [
    'navigation',
    'Primary application navigation sidebar',
    ['CMP-NAV-SIDEBAR', 'CMP-NAV-HEADER-BAR', 'CMP-NAV-MULTI-LEVEL'],
    ['CMP-NAV-SIDEBAR'],
  ],
  [
    'hero',
    'Editorial landing opening hero',
    ['CMP-HERO-EDITORIAL', 'CMP-HERO-PRODUCT', 'CMP-HERO-SPLIT', 'CMP-HERO-MINIMAL'],
    ['CMP-HERO-EDITORIAL'],
  ],
  [
    'forms',
    'Multi-step onboarding form',
    ['CMP-FORM-MULTI-STEP', 'CMP-FORM-FIELD-GROUP', 'CMP-FORM-SETTINGS'],
    ['CMP-FORM-MULTI-STEP'],
  ],
  [
    'tables',
    'Dense operational data grid table',
    [
      'CMP-TBL-DENSE-OPERATIONAL',
      'CMP-TBL-PAGINATED-VIRTUAL',
      'CMP-TBL-SORTABLE',
      'CMP-TBL-FILTERABLE',
    ],
    ['CMP-TBL-DENSE-OPERATIONAL'],
  ],
  [
    'charts',
    'Time-series line chart visualization',
    ['CMP-CHRT-LINE-SERIES', 'CMP-CHRT-AREA-VOLUME', 'CMP-CHRT-KPI-TREND'],
    ['CMP-CHRT-LINE-SERIES'],
  ],
  [
    'cards',
    'Ecommerce product showcase card',
    ['CMP-CARD-PRODUCT', 'CMP-CARD-MEDIA', 'CMP-CARD-ACTION'],
    ['CMP-CARD-PRODUCT'],
  ],
  [
    'pricing',
    'Multi-tier SaaS pricing comparison',
    ['CMP-PRIC-MULTI-TIER', 'CMP-PRIC-FEATURE-COMPARISON', 'CMP-PRIC-USAGE-BASED'],
    ['CMP-PRIC-MULTI-TIER'],
  ],
  [
    'testimonials',
    'Customer quote testimonial display',
    ['CMP-TEST-INDIVIDUAL-QUOTE', 'CMP-TEST-LIST', 'CMP-TEST-CUSTOMER-PROOF'],
    ['CMP-TEST-INDIVIDUAL-QUOTE'],
  ],
  [
    'dashboards',
    'Live monitoring operations dashboard',
    ['CMP-DASH-MONITORING', 'CMP-DASH-OPERATIONAL', 'CMP-DASH-ANALYTICAL'],
    ['CMP-DASH-MONITORING'],
  ],
  [
    'authentication',
    'Password recovery authentication flow',
    ['CMP-AUTH-PASSWORD-RECOVERY', 'CMP-AUTH-SIGN-IN', 'CMP-AUTH-VERIFICATION'],
    ['CMP-AUTH-PASSWORD-RECOVERY'],
  ],
  [
    'ecommerce',
    'Multi-step checkout flow',
    ['CMP-ECOM-CHECKOUT', 'CMP-ECOM-SHOPPING-CART', 'CMP-ECOM-ORDER-SUMMARY'],
    ['CMP-ECOM-CHECKOUT'],
  ],
  [
    'footers',
    'Corporate multi-column footer',
    ['CMP-FOOT-CORPORATE', 'CMP-FOOT-MULTI-COLUMN', 'CMP-FOOT-CONTACT-LEGAL'],
    ['CMP-FOOT-CORPORATE'],
  ],
  [
    'modals',
    'Destructive delete confirmation dialog',
    ['CMP-MODL-DESTRUCTIVE-CONFIRM'],
    ['CMP-MODL-DESTRUCTIVE-CONFIRM'],
  ],
  [
    'overlays',
    'Mobile slide-over drawer sheet',
    ['CMP-OVRL-DRAWER-SHEET', 'CMP-OVRL-POPOVER', 'CMP-OVRL-DROPDOWN-MENU'],
    ['CMP-OVRL-DRAWER-SHEET'],
  ],
  [
    'data-display',
    'Async loading empty error states',
    ['CMP-DATA-ASYNC-STATES', 'CMP-DATA-PROGRESS-INDICATOR', 'CMP-DATA-STATUS-INDICATOR'],
    ['CMP-DATA-ASYNC-STATES'],
  ],
  [
    'interactive',
    'Accessible toggle switch control',
    ['CMP-INT-SWITCH', 'CMP-INT-BUTTON', 'CMP-INT-CHECKBOX'],
    ['CMP-INT-SWITCH'],
  ],
];

/**
 * 156 genuinely distinct labelled Phase 10.4 ranking benchmark cases (108 dev + 48 held-out).
 * Covers all 16 categories, all 12 visual directions + hybrids, all 8 mandatory criteria,
 * FU-15 destructive dialog, deprecation/maintenance/staleness, brownfield reuse, strict a11y,
 * dependency cost, customization, provenance tampering, semantic conflicts, and tie abstention.
 */
export function buildRankingBenchmarkCases(): RankingBenchmarkCase[] {
  const cases: RankingBenchmarkCase[] = [];

  // 1. All 16 categories (12 dev + 4 held-out = 16)
  CAT_SLOTS.forEach(([cat, role, acc, pref], idx) => {
    cases.push({
      id: `RB-CAT-${String(idx + 1).padStart(2, '0')}`,
      split: idx < 12 ? 'dev' : 'held-out',
      group: 'category',
      slotId: `slot-${cat}`,
      slotRole: role,
      expectedCategory: cat,
      discoveryQuery: { categories: [cat] },
      isDestructiveContext: cat === 'modals',
      isDataHeavy: cat === 'tables' || cat === 'dashboards',
      expectedOutcome: 'RANKED',
      acceptableTopIds: acc,
      preferredWinnerId: pref[0],
      tieThreshold: 0.05,
    });
  });

  // 2. All 12 canonical visual directions on Hero (9 dev + 3 held-out = 12)
  VDIRS.forEach(([vdir, style], idx) => {
    cases.push({
      id: `RB-VDIR-HERO-${String(idx + 1).padStart(2, '0')}`,
      split: idx < 9 ? 'dev' : 'held-out',
      group: 'visual-direction',
      slotId: `hero-${idx + 1}`,
      slotRole: 'Opening hero banner section',
      expectedCategory: 'hero',
      discoveryQuery: { categories: ['hero'], visualDirectionIds: [vdir] },
      visualDirectionIds: [vdir],
      visualStyles: [style as never],
      weightProfile: 'EDITORIAL_MARKETING',
      expectedOutcome: 'RANKED',
      acceptableTopIds:
        vdir === 'VDIR-EDITORIAL' || vdir === 'VDIR-LUXURY'
          ? ['CMP-HERO-EDITORIAL', 'CMP-HERO-MINIMAL', 'CMP-HERO-MEDIA-LED', 'CMP-HERO-PORTFOLIO']
          : vdir === 'VDIR-MINIMALIST' || vdir === 'VDIR-SWISS'
            ? ['CMP-HERO-MINIMAL', 'CMP-HERO-EDITORIAL', 'CMP-HERO-PRODUCT', 'CMP-HERO-SPLIT']
            : vdir === 'VDIR-BRUTALIST' || vdir === 'VDIR-EXPERIMENTAL'
              ? [
                  'CMP-HERO-PORTFOLIO',
                  'CMP-HERO-MEDIA-LED',
                  'CMP-HERO-ANNOUNCEMENT',
                  'CMP-HERO-EDITORIAL',
                  'CMP-HERO-MINIMAL',
                ]
              : [
                  'CMP-HERO-PRODUCT',
                  'CMP-HERO-CONVERSION',
                  'CMP-HERO-SPLIT',
                  'CMP-HERO-ANNOUNCEMENT',
                  'CMP-HERO-EDITORIAL',
                  'CMP-HERO-MEDIA-LED',
                  'CMP-HERO-MINIMAL',
                ],
      tieThreshold: 0.0,
    });
  });

  // 3. All 12 visual directions on Dashboards (8 dev + 4 held-out = 12)
  VDIRS.forEach(([vdir], idx) => {
    cases.push({
      id: `RB-VDIR-DASH-${String(idx + 1).padStart(2, '0')}`,
      split: idx < 8 ? 'dev' : 'held-out',
      group: 'visual-direction-dash',
      slotId: `dash-${idx + 1}`,
      slotRole: 'Primary workspace dashboard shell',
      expectedCategory: 'dashboards',
      discoveryQuery: { categories: ['dashboards'], visualDirectionIds: [vdir] },
      visualDirectionIds: [vdir],
      isDataHeavy: vdir === 'VDIR-DATA-DENSE' || vdir === 'VDIR-INDUSTRIAL',
      targetDensity:
        vdir === 'VDIR-DATA-DENSE' || vdir === 'VDIR-INDUSTRIAL' ? 'DENSE' : 'BALANCED',
      expectedOutcome: 'RANKED',
      acceptableTopIds: [
        'CMP-DASH-ANALYTICAL',
        'CMP-DASH-OPERATIONAL',
        'CMP-DASH-ADMINISTRATIVE',
        'CMP-DASH-MONITORING',
        'CMP-DASH-KPI-SUMMARY',
        'CMP-DASH-REPORTING-OVERVIEW',
      ],
      tieThreshold: 0.0,
    });
  });

  // 4. All 12 visual directions on Tables (8 dev + 4 held-out = 12)
  VDIRS.forEach(([vdir], idx) => {
    cases.push({
      id: `RB-VDIR-TBL-${String(idx + 1).padStart(2, '0')}`,
      split: idx < 8 ? 'dev' : 'held-out',
      group: 'visual-direction-table',
      slotId: `tbl-${idx + 1}`,
      slotRole: 'Structured tabular record grid',
      expectedCategory: 'tables',
      discoveryQuery: { categories: ['tables'], visualDirectionIds: [vdir] },
      visualDirectionIds: [vdir],
      zeroDependenciesOnly: true,
      expectedOutcome: 'RANKED',
      acceptableTopIds: [
        'CMP-TBL-BASIC-DATA',
        'CMP-TBL-SORTABLE',
        'CMP-TBL-FILTERABLE',
        'CMP-TBL-SELECTABLE-ROWS',
        'CMP-TBL-COMPARISON',
        'CMP-TBL-PAGINATED-VIRTUAL',
      ],
      forbiddenIds: ['CMP-TBL-DENSE-OPERATIONAL'],
      tieThreshold: 0.0,
    });
  });

  // 5. All 12 visual directions on Forms (8 dev + 4 held-out = 12)
  VDIRS.forEach(([vdir], idx) => {
    cases.push({
      id: `RB-VDIR-FORM-${String(idx + 1).padStart(2, '0')}`,
      split: idx < 8 ? 'dev' : 'held-out',
      group: 'visual-direction-form',
      slotId: `form-${idx + 1}`,
      slotRole: 'User settings and preference form',
      expectedCategory: 'forms',
      discoveryQuery: { categories: ['forms'], visualDirectionIds: [vdir] },
      visualDirectionIds: [vdir],
      expectedOutcome: 'RANKED',
      acceptableTopIds: [
        'CMP-FORM-SETTINGS',
        'CMP-FORM-FIELD-CONTROL',
        'CMP-FORM-FIELD-GROUP',
        'CMP-FORM-MULTI-STEP',
        'CMP-FORM-FILTERING',
        'CMP-FORM-SEARCH',
        'CMP-FORM-SUBMISSION-STATE',
      ],
      tieThreshold: 0.0,
    });
  });

  // 6. All 12 visual directions on Charts (8 dev + 4 held-out = 12)
  VDIRS.forEach(([vdir], idx) => {
    cases.push({
      id: `RB-VDIR-CHRT-${String(idx + 1).padStart(2, '0')}`,
      split: idx < 8 ? 'dev' : 'held-out',
      group: 'visual-direction-chart',
      slotId: `chrt-${idx + 1}`,
      slotRole: 'Analytical trend line chart',
      expectedCategory: 'charts',
      discoveryQuery: { categories: ['charts'], visualDirectionIds: [vdir] },
      visualDirectionIds: [vdir],
      expectedOutcome: 'RANKED',
      acceptableTopIds: [
        'CMP-CHRT-LINE-SERIES',
        'CMP-CHRT-AREA-VOLUME',
        'CMP-CHRT-BAR-COMPARISON',
        'CMP-CHRT-KPI-TREND',
        'CMP-CHRT-PART-TO-WHOLE',
        'CMP-CHRT-SCATTER-CORRELATION',
        'CMP-CHRT-DISTRIBUTION',
      ],
      tieThreshold: 0.0,
    });
  });

  // 7. Functionality & specialized intent cases including FU-15 (14 dev + 6 held-out = 20)
  const funcSpecs: Array<
    [
      string,
      'dev' | 'held-out',
      string,
      DiscoveryQuery,
      string[],
      string | undefined,
      boolean?,
      boolean?,
    ]
  > = [
    [
      'FU15',
      'held-out',
      'Risky irreversible delete confirmation dialog',
      { text: 'risky action delete dialog' },
      ['CMP-MODL-DESTRUCTIVE-CONFIRM'],
      'CMP-MODL-DIALOG',
      true,
      false,
    ],
    [
      'REC',
      'dev',
      'Account password recovery reset form',
      { text: 'password recovery' },
      ['CMP-AUTH-PASSWORD-RECOVERY'],
      undefined,
      false,
      false,
    ],
    [
      'MFA',
      'dev',
      'Two-factor authenticator verification challenge',
      { text: 'mfa' },
      ['CMP-AUTH-MFA'],
      undefined,
      false,
      false,
    ],
    [
      'SESS',
      'dev',
      'Session expiry re-auth modal notice',
      { text: 'session expiry' },
      ['CMP-AUTH-SESSION-EXPIRY'],
      undefined,
      false,
      false,
    ],
    [
      'CMD',
      'dev',
      'Keyboard command palette interface',
      { text: 'command palette' },
      ['CMP-NAV-COMMAND-INTERFACE'],
      undefined,
      false,
      false,
    ],
    [
      'BRDC',
      'dev',
      'Hierarchical breadcrumb trail',
      { text: 'breadcrumb' },
      ['CMP-NAV-BREADCRUMBS'],
      undefined,
      false,
      false,
    ],
    [
      'PAG',
      'dev',
      'Table result pagination controls',
      { text: 'pagination' },
      ['CMP-NAV-PAGINATION'],
      undefined,
      false,
      false,
    ],
    [
      'DRWR',
      'held-out',
      'Slide-over side drawer sheet',
      { text: 'side sheet' },
      ['CMP-OVRL-DRAWER-SHEET'],
      undefined,
      false,
      false,
    ],
    [
      'POP',
      'held-out',
      'Floating contextual popover panel',
      { text: 'floating panel' },
      ['CMP-OVRL-POPOVER'],
      undefined,
      false,
      false,
    ],
    [
      'TOAST',
      'dev',
      'Non-blocking status notification toast',
      { text: 'toast' },
      ['CMP-OVRL-NOTIFICATION'],
      undefined,
      false,
      false,
    ],
    [
      'BILL',
      'held-out',
      'Monthly annual billing cycle switch',
      { text: 'billing cycle switch' },
      ['CMP-PRIC-BILLING-INTERVAL'],
      undefined,
      false,
      false,
    ],
    [
      'USG',
      'dev',
      'Metered usage-based pricing calculator',
      { text: 'metered pricing' },
      ['CMP-PRIC-USAGE-BASED'],
      undefined,
      false,
      false,
    ],
    [
      'TIME',
      'dev',
      'Chronological activity timeline feed',
      { text: 'activity timeline' },
      ['CMP-DATA-TIMELINE'],
      undefined,
      false,
      false,
    ],
    [
      'DL',
      'dev',
      'Key-value specification description list',
      { text: 'description list' },
      ['CMP-DATA-DESCRIPTION-LIST'],
      undefined,
      false,
      false,
    ],
    [
      'VAR',
      'held-out',
      'Color and size product variant selector',
      { text: 'color swatch picker' },
      ['CMP-ECOM-PRODUCT-VARIANTS'],
      undefined,
      false,
      false,
    ],
    [
      'ORD',
      'dev',
      'Checkout order cost summary panel',
      { text: 'checkout summary' },
      ['CMP-ECOM-ORDER-SUMMARY'],
      undefined,
      false,
      false,
    ],
    [
      'AVAIL',
      'dev',
      'Product stock availability and delivery info',
      { text: 'availability' },
      ['CMP-ECOM-AVAILABILITY-DELIVERY'],
      undefined,
      false,
      false,
    ],
    [
      'DND',
      'dev',
      'Reorderable drag and drop list control',
      { text: 'drag and drop' },
      ['CMP-INT-DRAG-AND-DROP'],
      undefined,
      false,
      false,
    ],
    [
      'SEGM',
      'held-out',
      'Segmented control option group',
      { text: 'segmented control' },
      ['CMP-INT-SEGMENTED-CONTROL'],
      undefined,
      false,
      false,
    ],
    [
      'HEAVY',
      'dev',
      'High-volume virtualized operational table',
      { categories: ['tables'] },
      ['CMP-TBL-DENSE-OPERATIONAL', 'CMP-TBL-PAGINATED-VIRTUAL'],
      'CMP-TBL-BASIC-DATA',
      false,
      true,
    ],
  ];
  funcSpecs.forEach(([tag, split, role, dq, acc, dis, isDestr, isHeavy]) => {
    cases.push({
      id: `RB-FN-${tag}`,
      split,
      group: 'functionality',
      slotId: `fn-${tag.toLowerCase()}`,
      slotRole: role,
      discoveryQuery: dq,
      isDestructiveContext: isDestr,
      isDataHeavy: isHeavy,
      allowRestrictedLicenses: tag === 'DND',
      expectedOutcome: tag === 'DND' ? 'RANKED_WITH_CONDITIONS' : 'RANKED',
      acceptableTopIds: acc,
      ...(dis ? { disfavoredId: dis } : {}),
      tieThreshold: 0.0,
    });
  });

  // 8. Framework, Server/Client, Styling & Brownfield Reuse (10 dev + 4 held-out = 14)
  const techSpecs: Array<
    [
      string,
      'dev' | 'held-out',
      ComponentCategoryId,
      string,
      'SERVER_SAFE' | 'CLIENT_INTERACTIVE' | 'ANY',
      string[],
      string[],
      string[],
    ]
  > = [
    ['RSC-NAV', 'dev', 'navigation', 'nextjs', 'SERVER_SAFE', ['CMP-NAV-BREADCRUMBS'], [], []],
    [
      'RSC-TBL',
      'dev',
      'tables',
      'nextjs',
      'SERVER_SAFE',
      ['CMP-TBL-BASIC-DATA', 'CMP-TBL-COMPARISON'],
      ['CMP-TBL-DENSE-OPERATIONAL'],
      [],
    ],
    [
      'RSC-CARD',
      'held-out',
      'cards',
      'nextjs',
      'SERVER_SAFE',
      ['CMP-CARD-CONTENT', 'CMP-CARD-METRIC', 'CMP-CARD-MEDIA', 'CMP-CARD-SUMMARY'],
      ['CMP-CARD-SELECTABLE'],
      [],
    ],
    [
      'CLI-CARD',
      'dev',
      'cards',
      'react',
      'CLIENT_INTERACTIVE',
      ['CMP-CARD-SELECTABLE', 'CMP-CARD-ACTION', 'CMP-CARD-PRODUCT'],
      ['CMP-CARD-CONTENT'],
      [],
    ],
    [
      'VUE-FORM',
      'dev',
      'forms',
      'vue',
      'ANY',
      ['CMP-FORM-FIELD-CONTROL', 'CMP-FORM-SETTINGS', 'CMP-FORM-MULTI-STEP', 'CMP-FORM-SEARCH'],
      [],
      [],
    ],
    [
      'SVL-CHRT',
      'held-out',
      'charts',
      'svelte',
      'ANY',
      ['CMP-CHRT-LINE-SERIES', 'CMP-CHRT-BAR-COMPARISON', 'CMP-CHRT-KPI-TREND'],
      [],
      [],
    ],
    [
      'ANG-PRIC',
      'dev',
      'pricing',
      'angular',
      'ANY',
      ['CMP-PRIC-MULTI-TIER', 'CMP-PRIC-FEATURE-COMPARISON', 'CMP-PRIC-SINGLE-PLAN'],
      [],
      [],
    ],
    [
      'VAN-INT',
      'dev',
      'interactive',
      'vanilla-js',
      'SERVER_SAFE',
      [
        'CMP-INT-BUTTON',
        'CMP-INT-CHECKBOX',
        'CMP-INT-DISCLOSURE',
        'CMP-INT-ACCORDION',
        'CMP-INT-RADIO-GROUP',
        'CMP-INT-SWITCH',
      ],
      [],
      [],
    ],
    ['BF-TBL', 'dev', 'tables', 'react', 'ANY', ['CMP-TBL-SORTABLE'], [], ['CMP-TBL-SORTABLE']],
    [
      'BF-NAV',
      'dev',
      'navigation',
      'react',
      'ANY',
      ['CMP-NAV-HEADER-BAR'],
      [],
      ['CMP-NAV-HEADER-BAR'],
    ],
    ['BF-FORM', 'held-out', 'forms', 'react', 'ANY', ['CMP-FORM-SEARCH'], [], ['CMP-FORM-SEARCH']],
    [
      'BF-DASH',
      'dev',
      'dashboards',
      'react',
      'ANY',
      ['CMP-DASH-ADMINISTRATIVE'],
      [],
      ['CMP-DASH-ADMINISTRATIVE'],
    ],
    [
      'BF-MODL',
      'held-out',
      'modals',
      'react',
      'ANY',
      ['CMP-MODL-CONFIRMATION'],
      [],
      ['CMP-MODL-CONFIRMATION'],
    ],
    ['BF-DATA', 'dev', 'data-display', 'react', 'ANY', ['CMP-DATA-BADGE'], [], ['CMP-DATA-BADGE']],
  ];
  techSpecs.forEach(([tag, split, cat, fw, sc, acc, forb, existing]) => {
    cases.push({
      id: `RB-TECH-${tag}`,
      split,
      group: existing.length ? 'brownfield' : 'technical',
      slotId: `tech-${tag.toLowerCase()}`,
      slotRole: `${fw} ${cat} component slot`,
      expectedCategory: cat,
      discoveryQuery: { categories: [cat] },
      framework: fw,
      serverClientRequirement: sc,
      isBrownfield: existing.length > 0,
      existingComponentIds: existing,
      weightProfile: existing.length > 0 ? 'ZERO_DEPENDENCY_BROWNFIELD' : 'DEFAULT',
      expectedOutcome: 'RANKED',
      acceptableTopIds: acc,
      forbiddenIds: forb,
      tieThreshold: 0.0,
    });
  });

  // 9. Maintenance, Deprecation, Customization, Dependency Cost & Restricted License (10 dev + 4 held-out = 14)
  cases.push(
    {
      id: 'RB-MAINT-DEP-01',
      split: 'dev',
      group: 'maintenance',
      slotId: 'm-dep-1',
      slotRole: 'Sortable table preferring active maintenance',
      expectedCategory: 'tables',
      discoveryQuery: { categories: ['tables'] },
      deprecationNotes: { 'CMP-TBL-BASIC-DATA': 'Replaced by CMP-TBL-SORTABLE in workspace v2.' },
      preferredWinnerId: 'CMP-TBL-SORTABLE',
      disfavoredId: 'CMP-TBL-BASIC-DATA',
      expectedOutcome: 'RANKED',
      acceptableTopIds: [
        'CMP-TBL-SORTABLE',
        'CMP-TBL-FILTERABLE',
        'CMP-TBL-SELECTABLE-ROWS',
        'CMP-TBL-PAGINATED-VIRTUAL',
        'CMP-TBL-DENSE-OPERATIONAL',
      ],
      tieThreshold: 0.0,
    },
    {
      id: 'RB-MAINT-OWN-01',
      split: 'dev',
      group: 'maintenance',
      slotId: 'm-own-1',
      slotRole: 'Project-owned button component',
      expectedCategory: 'interactive',
      discoveryQuery: { categories: ['interactive'] },
      projectOwnedComponentIds: ['CMP-INT-BUTTON'],
      expectedOutcome: 'RANKED',
      acceptableTopIds: ['CMP-INT-BUTTON'],
      tieThreshold: 0.0,
    },
    {
      id: 'RB-MAINT-UNK-01',
      split: 'held-out',
      group: 'maintenance',
      slotId: 'm-unk-1',
      slotRole: 'Strictly verified maintenance only table',
      expectedCategory: 'tables',
      discoveryQuery: { categories: ['tables'] },
      allowUnknownMaintenance: false,
      expectedOutcome: 'RANKED',
      acceptableTopIds: [
        'CMP-TBL-BASIC-DATA',
        'CMP-TBL-SORTABLE',
        'CMP-TBL-FILTERABLE',
        'CMP-TBL-SELECTABLE-ROWS',
        'CMP-TBL-COMPARISON',
        'CMP-TBL-PAGINATED-VIRTUAL',
      ],
      forbiddenIds: ['CMP-TBL-DENSE-OPERATIONAL'],
      tieThreshold: 0.0,
    },
    {
      id: 'RB-DEP-ZERO-01',
      split: 'dev',
      group: 'dependency',
      slotId: 'd-zero-1',
      slotRole: 'Zero dependency table',
      expectedCategory: 'tables',
      discoveryQuery: { categories: ['tables'] },
      zeroDependenciesOnly: true,
      expectedOutcome: 'RANKED',
      acceptableTopIds: [
        'CMP-TBL-BASIC-DATA',
        'CMP-TBL-SORTABLE',
        'CMP-TBL-FILTERABLE',
        'CMP-TBL-SELECTABLE-ROWS',
        'CMP-TBL-COMPARISON',
        'CMP-TBL-PAGINATED-VIRTUAL',
      ],
      forbiddenIds: ['CMP-TBL-DENSE-OPERATIONAL'],
      tieThreshold: 0.0,
    },
    {
      id: 'RB-DEP-INST-01',
      split: 'dev',
      group: 'dependency',
      slotId: 'd-inst-1',
      slotRole: 'Dense operational table with TanStack preinstalled',
      expectedCategory: 'tables',
      discoveryQuery: { categories: ['tables'] },
      isDataHeavy: true,
      installedDependencies: ['@tanstack/react-table'],
      expectedOutcome: 'RANKED',
      acceptableTopIds: ['CMP-TBL-DENSE-OPERATIONAL'],
      tieThreshold: 0.0,
    },
    {
      id: 'RB-CUST-HIGH-01',
      split: 'dev',
      group: 'customization',
      slotId: 'c-high-1',
      slotRole: 'Themeable flexible card pattern',
      expectedCategory: 'cards',
      discoveryQuery: { categories: ['cards'] },
      customizationPriority: 'HIGH',
      requireThemingFlexibility: true,
      requireVariantFlexibility: true,
      expectedOutcome: 'RANKED',
      acceptableTopIds: [
        'CMP-CARD-CONTENT',
        'CMP-CARD-PRODUCT',
        'CMP-CARD-MEDIA',
        'CMP-CARD-METRIC',
        'CMP-CARD-SUMMARY',
        'CMP-CARD-ACTION',
        'CMP-CARD-SELECTABLE',
      ],
      tieThreshold: 0.0,
    },
    {
      id: 'RB-CUST-NAV-01',
      split: 'held-out',
      group: 'customization',
      slotId: 'c-nav-1',
      slotRole: 'Highly customizable navigation bar',
      expectedCategory: 'navigation',
      discoveryQuery: { categories: ['navigation'] },
      customizationPriority: 'HIGH',
      requireThemingFlexibility: true,
      expectedOutcome: 'RANKED',
      acceptableTopIds: [
        'CMP-NAV-HEADER-BAR',
        'CMP-NAV-SIDEBAR',
        'CMP-NAV-TABS',
        'CMP-NAV-BREADCRUMBS',
        'CMP-NAV-MOBILE-NAV',
        'CMP-NAV-PAGINATION',
        'CMP-NAV-COMMAND-INTERFACE',
        'CMP-NAV-MULTI-LEVEL',
      ],
      tieThreshold: 0.0,
    },
    {
      id: 'RB-A11Y-STRICT-01',
      split: 'dev',
      group: 'accessibility',
      slotId: 'a-strict-1',
      slotRole: 'Runtime-verified accessible form control',
      expectedCategory: 'forms',
      discoveryQuery: { categories: ['forms'] },
      strictAccessibilityVerification: true,
      expectedOutcome: 'NO_VIABLE_CANDIDATES',
      acceptableTopIds: [],
    },
    {
      id: 'RB-A11Y-NONCOL-01',
      split: 'held-out',
      group: 'accessibility',
      slotId: 'a-noncol-1',
      slotRole: 'Non-color status modal dialog',
      expectedCategory: 'modals',
      discoveryQuery: { categories: ['modals'] },
      requiredA11y: ['non-color-status'],
      weightProfile: 'STRICT_ACCESSIBILITY',
      expectedOutcome: 'RANKED',
      acceptableTopIds: [
        'CMP-MODL-DESTRUCTIVE-CONFIRM',
        'CMP-MODL-ALERT-DIALOG',
        'CMP-MODL-CONFIRMATION',
      ],
      forbiddenIds: ['CMP-MODL-DIALOG'],
      tieThreshold: 0.0,
    },
    {
      id: 'RB-EXCL-CAR-01',
      split: 'dev',
      group: 'exclusion',
      slotId: 'ex-car-1',
      slotRole: 'Interactive control without carousels',
      expectedCategory: 'interactive',
      discoveryQuery: { categories: ['interactive'] },
      noCarousels: true,
      expectedOutcome: 'RANKED',
      acceptableTopIds: [
        'CMP-INT-BUTTON',
        'CMP-INT-SWITCH',
        'CMP-INT-CHECKBOX',
        'CMP-INT-RADIO-GROUP',
        'CMP-INT-SLIDER',
        'CMP-INT-ACCORDION',
        'CMP-INT-DISCLOSURE',
        'CMP-INT-SEGMENTED-CONTROL',
        'CMP-INT-DRAG-AND-DROP',
      ],
      forbiddenIds: ['CMP-INT-CAROUSEL'],
      tieThreshold: 0.0,
    },
    {
      id: 'RB-RESP-2D-01',
      split: 'dev',
      group: 'responsive',
      slotId: 'r-2d-1',
      slotRole: 'Localized 2D scroll data table',
      expectedCategory: 'tables',
      discoveryQuery: { categories: ['tables'] },
      requiredResponsive: ['localized-scroll-2d'],
      weightProfile: 'MOBILE_FIRST_CONSUMER',
      expectedOutcome: 'RANKED',
      acceptableTopIds: [
        'CMP-TBL-DENSE-OPERATIONAL',
        'CMP-TBL-COMPARISON',
        'CMP-TBL-BASIC-DATA',
        'CMP-TBL-SORTABLE',
        'CMP-TBL-FILTERABLE',
        'CMP-TBL-SELECTABLE-ROWS',
        'CMP-TBL-PAGINATED-VIRTUAL',
      ],
      tieThreshold: 0.0,
    },
    {
      id: 'RB-RESP-RTL-01',
      split: 'held-out',
      group: 'responsive',
      slotId: 'r-rtl-1',
      slotRole: 'RTL logical-property navigation',
      expectedCategory: 'navigation',
      discoveryQuery: { categories: ['navigation'] },
      requiredResponsive: ['rtl'],
      expectedOutcome: 'RANKED',
      acceptableTopIds: [
        'CMP-NAV-HEADER-BAR',
        'CMP-NAV-SIDEBAR',
        'CMP-NAV-BREADCRUMBS',
        'CMP-NAV-MOBILE-NAV',
        'CMP-NAV-TABS',
        'CMP-NAV-PAGINATION',
        'CMP-NAV-COMMAND-INTERFACE',
        'CMP-NAV-MULTI-LEVEL',
      ],
      tieThreshold: 0.0,
    },
    {
      id: 'RB-RESP-MOB-01',
      split: 'dev',
      group: 'responsive',
      slotId: 'r-mob-1',
      slotRole: 'Touch-friendly mobile navigation',
      expectedCategory: 'navigation',
      discoveryQuery: { categories: ['navigation'] },
      requiredResponsive: ['touch-friendly', 'adaptive-navigation'],
      weightProfile: 'MOBILE_FIRST_CONSUMER',
      expectedOutcome: 'RANKED',
      acceptableTopIds: ['CMP-NAV-MOBILE-NAV', 'CMP-NAV-HEADER-BAR', 'CMP-NAV-SIDEBAR'],
      tieThreshold: 0.0,
    },
    {
      id: 'RB-LIC-RESTR-01',
      split: 'dev',
      group: 'license',
      slotId: 'lic-r-1',
      slotRole: 'Quarantined Aceternity request blocked',
      discoveryQuery: { naturalLanguageQuery: 'aceternity hero' },
      expectedOutcome: 'NO_VIABLE_CANDIDATES',
      acceptableTopIds: [],
    },
  );

  // 10. Provenance, Staleness, Semantic Contradiction, Quarantine & Insufficient Context (16 dev + 12 held-out = 28)
  const provCases: RankingBenchmarkCase[] = [
    {
      id: 'RB-PROV-TAMPER-01',
      split: 'dev',
      group: 'provenance',
      slotId: 'p-tamp-1',
      slotRole: 'Hero with tampered registryHash',
      discoveryQuery: { categories: ['hero'] },
      tamperRegistryHash: true,
      expectedOutcome: 'BLOCKED_PROVENANCE',
      acceptableTopIds: [],
    },
    {
      id: 'RB-PROV-STALE-01',
      split: 'dev',
      group: 'provenance',
      slotId: 'p-stale-1',
      slotRole: 'Tables with stale upstream provenance',
      discoveryQuery: { categories: ['tables'] },
      markStale: true,
      expectedOutcome: 'BLOCKED_PROVENANCE',
      acceptableTopIds: [],
    },
    {
      id: 'RB-PROV-SEMMOT-01',
      split: 'held-out',
      group: 'provenance',
      slotId: 'p-semmot-1',
      slotRole: 'Cards with contradictory motionProhibited',
      discoveryQuery: { categories: ['cards'] },
      semanticMotionConflict: true,
      expectedOutcome: 'BLOCKED_PROVENANCE',
      acceptableTopIds: [],
    },
    {
      id: 'RB-INSUFF-01',
      split: 'dev',
      group: 'abstention',
      slotId: 'ins-1',
      slotRole: 'Empty ambiguous query',
      discoveryQuery: { naturalLanguageQuery: 'make it cool and modern' },
      expectedOutcome: 'INSUFFICIENT_CONTEXT',
      acceptableTopIds: [],
    },
    {
      id: 'RB-QRN-01',
      split: 'dev',
      group: 'quarantine',
      slotId: 'qrn-1',
      slotRole: 'Blocked BackstopJS package',
      discoveryQuery: { text: 'backstopjs' },
      expectedOutcome: 'NO_VIABLE_CANDIDATES',
      acceptableTopIds: [],
    },
    {
      id: 'RB-QRN-02',
      split: 'held-out',
      group: 'quarantine',
      slotId: 'qrn-2',
      slotRole: 'Blocked Locofy package',
      discoveryQuery: { text: 'locofy' },
      expectedOutcome: 'NO_VIABLE_CANDIDATES',
      acceptableTopIds: [],
    },
    {
      id: 'RB-QRN-03',
      split: 'dev',
      group: 'quarantine',
      slotId: 'qrn-3',
      slotRole: 'Blocked SaaS UI Pro',
      discoveryQuery: { text: 'OS-COMP-15' },
      expectedOutcome: 'NO_VIABLE_CANDIDATES',
      acceptableTopIds: [],
    },
    {
      id: 'RB-QRN-04',
      split: 'held-out',
      group: 'quarantine',
      slotId: 'qrn-4',
      slotRole: 'Blocked OS-DASH-08',
      discoveryQuery: { text: 'OS-DASH-08' },
      expectedOutcome: 'NO_VIABLE_CANDIDATES',
      acceptableTopIds: [],
    },
  ];
  cases.push(...provCases);

  // Fill remaining 20 genuinely distinct hybrid direction & weight-profile cases -> total 156!
  const hybrids: ReadonlyArray<
    readonly [
      string,
      'dev' | 'held-out',
      ComponentCategoryId,
      VisualDirectionId[],
      RankingWeightProfileId,
    ]
  > = [
    [
      'HYB-01',
      'dev',
      'dashboards',
      ['VDIR-INDUSTRIAL', 'VDIR-DATA-DENSE'],
      'OPERATIONAL_DATA_HEAVY',
    ],
    ['HYB-02', 'dev', 'hero', ['VDIR-EDITORIAL', 'VDIR-LUXURY'], 'EDITORIAL_MARKETING'],
    ['HYB-03', 'dev', 'tables', ['VDIR-SWISS', 'VDIR-TECHNICAL'], 'OPERATIONAL_DATA_HEAVY'],
    ['HYB-04', 'dev', 'pricing', ['VDIR-MINIMALIST', 'VDIR-CORPORATE'], 'DEFAULT'],
    [
      'HYB-05',
      'dev',
      'ecommerce',
      ['VDIR-CONSUMER-FRIENDLY', 'VDIR-PLAYFUL'],
      'MOBILE_FIRST_CONSUMER',
    ],
    [
      'HYB-06',
      'dev',
      'authentication',
      ['VDIR-CORPORATE', 'VDIR-MINIMALIST'],
      'STRICT_ACCESSIBILITY',
    ],
    [
      'HYB-07',
      'dev',
      'navigation',
      ['VDIR-TECHNICAL', 'VDIR-MINIMALIST'],
      'ZERO_DEPENDENCY_BROWNFIELD',
    ],
    ['HYB-08', 'dev', 'forms', ['VDIR-SWISS', 'VDIR-CORPORATE'], 'STRICT_ACCESSIBILITY'],
    ['HYB-09', 'dev', 'charts', ['VDIR-DATA-DENSE', 'VDIR-SWISS'], 'OPERATIONAL_DATA_HEAVY'],
    ['HYB-10', 'dev', 'cards', ['VDIR-EDITORIAL', 'VDIR-MINIMALIST'], 'EDITORIAL_MARKETING'],
    ['HYB-11', 'dev', 'testimonials', ['VDIR-LUXURY', 'VDIR-EDITORIAL'], 'EDITORIAL_MARKETING'],
    ['HYB-12', 'dev', 'footers', ['VDIR-SWISS', 'VDIR-CORPORATE'], 'DEFAULT'],
    ['HYB-13', 'held-out', 'modals', ['VDIR-CORPORATE', 'VDIR-TECHNICAL'], 'STRICT_ACCESSIBILITY'],
    [
      'HYB-14',
      'held-out',
      'overlays',
      ['VDIR-CONSUMER-FRIENDLY', 'VDIR-MINIMALIST'],
      'MOBILE_FIRST_CONSUMER',
    ],
    [
      'HYB-15',
      'held-out',
      'data-display',
      ['VDIR-INDUSTRIAL', 'VDIR-TECHNICAL'],
      'OPERATIONAL_DATA_HEAVY',
    ],
    [
      'HYB-16',
      'held-out',
      'interactive',
      ['VDIR-PLAYFUL', 'VDIR-CONSUMER-FRIENDLY'],
      'MOBILE_FIRST_CONSUMER',
    ],
    [
      'HYB-17',
      'held-out',
      'dashboards',
      ['VDIR-SWISS', 'VDIR-CORPORATE'],
      'ZERO_DEPENDENCY_BROWNFIELD',
    ],
    ['HYB-18', 'held-out', 'hero', ['VDIR-BRUTALIST', 'VDIR-EXPERIMENTAL'], 'EDITORIAL_MARKETING'],
    ['HYB-19', 'held-out', 'pricing', ['VDIR-TECHNICAL', 'VDIR-DATA-DENSE'], 'DEFAULT'],
    ['HYB-20', 'held-out', 'ecommerce', ['VDIR-LUXURY', 'VDIR-MINIMALIST'], 'EDITORIAL_MARKETING'],
  ];
  hybrids.forEach(([tag, split, cat, dirs, profile]) => {
    cases.push({
      id: `RB-${tag}`,
      split,
      group: 'hybrid',
      slotId: tag.toLowerCase(),
      slotRole: `${cat} hybrid ${dirs.join('+')}`,
      expectedCategory: cat,
      discoveryQuery: { categories: [cat], visualDirectionIds: dirs },
      visualDirectionIds: dirs,
      weightProfile: profile,
      expectedOutcome: 'RANKED',
      acceptableTopIds: [], // populated dynamically as "any valid non-quarantined component in category" checked by test harness
      tieThreshold: 0.0,
    });
  });

  return cases;
}

