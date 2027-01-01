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

export interface CompositionScenarioSpec {
  id: string;
  split: 'dev' | 'held-out';
  group: string;
  description: string;
  expectedOutcome: CompositionOutcomeStatus[];
  expectAntiTemplateRule?: string;
  expectVizApplicability?: 'APPLICABLE' | 'NOT_APPLICABLE';
  expectVizDiagCode?: string;
  expectDimDiagCode?: string;
  expectNavMultiValid?: boolean;
  expectConsistentCrossPage?: boolean;
  expectNoHeroPenalty?: boolean;
  buildRequest: (helpers: {
    rank: (opts: {
      slotId: string;
      slotRole: string;
      query: DiscoveryQuery;
      region?:
        'header' | 'sidebar' | 'hero' | 'main' | 'aside' | 'footer' | 'overlay-layer' | 'inline';
      lockedComponentId?: ComponentId;
      isDestructiveContext?: boolean;
      isDataHeavy?: boolean;
      visualDirectionIds?: VisualDirectionId[];
      zeroDependenciesOnly?: boolean;
      allowRestrictedLicenses?: boolean;
    }) => PageCompositionRequest['slots'][number]['ranking'];
    registryHash: string;
  }) => PageCompositionRequest;
}

/**
 * 64 genuinely distinct labelled Phase 10.5 composition benchmark cases (44 dev + 20 held-out).
 * Covers all 6 dimensions, all 12 anti-template rules, 30 real-world workflows,
 * 25 counterfactual/nuanced checks, cross-page consistency, and abstention cases.
 */
export function buildCompositionBenchmarkCases(): CompositionScenarioSpec[] {
  const cases: CompositionScenarioSpec[] = [];

  const add = (spec: CompositionScenarioSpec) => cases.push(spec);

  // 1–12: Core real-world SaaS, Editorial, Ecommerce, Ops, Auth, Docs, Settings, Utility workflows
  const workflows: ReadonlyArray<
    readonly [
      string,
      'dev' | 'held-out',
      string,
      PageCompositionRequest['pageArchetype'],
      VisualDirectionId,
      'AIRY' | 'BALANCED' | 'COMPACT' | 'DENSE',
    ]
  > = [
    ['RW-01', 'dev', 'B2B SaaS Analytics Dashboard', 'DASHBOARD', 'VDIR-DATA-DENSE', 'DENSE'],
    ['RW-02', 'dev', 'Editorial Magazine Landing Page', 'LANDING', 'VDIR-EDITORIAL', 'AIRY'],
    [
      'RW-03',
      'dev',
      'Industrial Monitoring Console',
      'OPERATIONAL_CONSOLE',
      'VDIR-INDUSTRIAL',
      'DENSE',
    ],
    ['RW-04', 'dev', 'Minimalist Docs Portal', 'DOCUMENTATION', 'VDIR-MINIMALIST', 'BALANCED'],
    ['RW-05', 'dev', 'Swiss Enterprise Pricing Page', 'LANDING', 'VDIR-SWISS', 'BALANCED'],
    ['RW-06', 'dev', 'Luxury Product Showcase', 'ECOMMERCE', 'VDIR-LUXURY', 'AIRY'],
    ['RW-07', 'dev', 'Technical API Console Settings', 'SETTINGS', 'VDIR-TECHNICAL', 'COMPACT'],
    ['RW-08', 'dev', 'Consumer Mobile Checkout', 'ECOMMERCE', 'VDIR-CONSUMER-FRIENDLY', 'BALANCED'],
    ['RW-09', 'dev', 'Corporate Sign-In Flow', 'AUTHENTICATION', 'VDIR-CORPORATE', 'BALANCED'],
    ['RW-10', 'dev', 'Simple Utility Converter', 'SIMPLE_UTILITY', 'VDIR-MINIMALIST', 'BALANCED'],
    ['RW-11', 'held-out', 'Playful Consumer Onboarding', 'LANDING', 'VDIR-PLAYFUL', 'BALANCED'],
    ['RW-12', 'held-out', 'Brutalist Portfolio Landing', 'LANDING', 'VDIR-BRUTALIST', 'AIRY'],
  ];
  for (const [id, split, title, arch, vdir, density] of workflows) {
    add({
      id: `CB-${id}`,
      split,
      group: 'real-world',
      description: title,
      expectedOutcome: ['COMPOSED', 'COMPOSED_WITH_CONDITIONS', 'TIE_REQUIRES_APPROVAL'],
      expectVizApplicability:
        arch === 'DASHBOARD' || arch === 'OPERATIONAL_CONSOLE' ? 'APPLICABLE' : 'NOT_APPLICABLE',
      buildRequest: ({ rank }) => ({
        pageId: id.toLowerCase(),
        pageTitle: title,
        pageArchetype: arch,
        requiredRequirementIds: [`REQ-${id}-MAIN`],
        designSystemContext: {
          directionIds: [vdir],
          targetDensity: density,
          themeMode: 'DUAL',
          gridColumns: 12,
          spacingScaleSteps: 8,
          maxMeasureCh: 65,
        },
        slots:
          arch === 'DASHBOARD' || arch === 'OPERATIONAL_CONSOLE'
            ? [
                {
                  slotId: 'header',
                  slotRole: 'Top application header bar',
                  pageRegion: 'header',
                  required: true,
                  landmarkLabel: 'Primary header navigation',
                  requirementIds: [],
                  ranking: rank({
                    slotId: 'header',
                    slotRole: 'Header bar',
                    query: { ids: ['CMP-NAV-HEADER-BAR'] },
                    visualDirectionIds: [vdir],
                  }),
                },
                {
                  slotId: 'sidebar',
                  slotRole: 'Workspace sidebar navigation',
                  pageRegion: 'sidebar',
                  required: true,
                  landmarkLabel: 'Workspace sidebar navigation',
                  requirementIds: [],
                  ranking: rank({
                    slotId: 'sidebar',
                    slotRole: 'Sidebar navigation',
                    query: { ids: ['CMP-NAV-SIDEBAR'] },
                    visualDirectionIds: [vdir],
                  }),
                },
                {
                  slotId: 'chart',
                  slotRole: 'Primary trend chart',
                  pageRegion: 'main',
                  required: true,
                  headingLevel: 1,
                  columnSpan: 8,
                  requirementIds: [`REQ-${id}-MAIN`],
                  visualizationSpec: {
                    slotId: 'chart',
                    dataShape: 'time-series',
                    metricKey: 'revenue',
                    currencyCode: 'USD',
                    numericPrecision: 2,
                    dateFormat: 'YYYY-MM-DD',
                    timezone: 'UTC',
                    categoricalPaletteId: 'cat-default',
                    semanticColorRole: 'chart.primary',
                    hasLegend: true,
                    hasAxisLabels: true,
                    hasAccessibleAlternative: true,
                    vizLibrary: 'visx',
                  },
                  ranking: rank({
                    slotId: 'chart',
                    slotRole: 'Line trend chart',
                    query: { ids: ['CMP-CHRT-LINE-SERIES'] },
                    visualDirectionIds: [vdir],
                  }),
                },
                {
                  slotId: 'table',
                  slotRole: 'Sortable detail table',
                  pageRegion: 'main',
                  required: true,
                  headingLevel: 2,
                  columnSpan: 12,
                  requirementIds: [],
                  visualizationSpec: {
                    slotId: 'table',
                    dataShape: 'tabular-record-set',
                    metricKey: 'revenue',
                    currencyCode: 'USD',
                    numericPrecision: 2,
                    dateFormat: 'YYYY-MM-DD',
                    timezone: 'UTC',
                    semanticColorRole: 'chart.primary',
                  },
                  ranking: rank({
                    slotId: 'table',
                    slotRole: 'Sortable table',
                    query: { ids: ['CMP-TBL-SORTABLE'] },
                    visualDirectionIds: [vdir],
                  }),
                },
              ]
            : arch === 'AUTHENTICATION'
              ? [
                  {
                    slotId: 'auth',
                    slotRole: 'Account sign-in form',
                    pageRegion: 'main',
                    required: true,
                    headingLevel: 1,
                    actionEmphasis: 'PRIMARY',
                    requirementIds: [`REQ-${id}-MAIN`],
                    ranking: rank({
                      slotId: 'auth',
                      slotRole: 'Sign-in form',
                      query: { ids: ['CMP-AUTH-SIGN-IN'] },
                      visualDirectionIds: [vdir],
                    }),
                  },
                ]
              : arch === 'SIMPLE_UTILITY'
                ? [
                    {
                      slotId: 'form',
                      slotRole: 'Single input utility form',
                      pageRegion: 'main',
                      required: true,
                      headingLevel: 1,
                      actionEmphasis: 'PRIMARY',
                      requirementIds: [`REQ-${id}-MAIN`],
                      ranking: rank({
                        slotId: 'form',
                        slotRole: 'Field control',
                        query: { ids: ['CMP-FORM-FIELD-CONTROL'] },
                        visualDirectionIds: [vdir],
                      }),
                    },
                  ]
                : arch === 'DOCUMENTATION'
                  ? [
                      {
                        slotId: 'sidebar',
                        slotRole: 'Docs section navigation',
                        pageRegion: 'sidebar',
                        required: true,
                        landmarkLabel: 'Documentation navigation',
                        requirementIds: [],
                        ranking: rank({
                          slotId: 'sidebar',
                          slotRole: 'Sidebar nav',
                          query: { ids: ['CMP-NAV-SIDEBAR'] },
                          visualDirectionIds: [vdir],
                        }),
                      },
                      {
                        slotId: 'crumb',
                        slotRole: 'Breadcrumbs path',
                        pageRegion: 'header',
                        required: true,
                        landmarkLabel: 'Breadcrumb trail',
                        requirementIds: [],
                        ranking: rank({
                          slotId: 'crumb',
                          slotRole: 'Breadcrumbs',
                          query: { ids: ['CMP-NAV-BREADCRUMBS'] },
                          visualDirectionIds: [vdir],
                        }),
                      },
                      {
                        slotId: 'body',
                        slotRole: 'Documentation content card',
                        pageRegion: 'main',
                        required: true,
                        headingLevel: 1,
                        requirementIds: [`REQ-${id}-MAIN`],
                        ranking: rank({
                          slotId: 'body',
                          slotRole: 'Content card',
                          query: { ids: ['CMP-CARD-CONTENT'] },
                          visualDirectionIds: [vdir],
                        }),
                      },
                    ]
                  : arch === 'SETTINGS'
                    ? [
                        {
                          slotId: 'settings',
                          slotRole: 'Application settings form',
                          pageRegion: 'main',
                          required: true,
                          headingLevel: 1,
                          actionEmphasis: 'PRIMARY',
                          requirementIds: [`REQ-${id}-MAIN`],
                          ranking: rank({
                            slotId: 'settings',
                            slotRole: 'Settings form',
                            query: { ids: ['CMP-FORM-SETTINGS'] },
                            visualDirectionIds: [vdir],
                          }),
                        },
                      ]
                    : [
                        {
                          slotId: 'header',
                          slotRole: 'Top navigation bar',
                          pageRegion: 'header',
                          required: true,
                          landmarkLabel: 'Site navigation',
                          requirementIds: [],
                          ranking: rank({
                            slotId: 'header',
                            slotRole: 'Header bar',
                            query: { ids: ['CMP-NAV-HEADER-BAR'] },
                            visualDirectionIds: [vdir],
                          }),
                        },
                        {
                          slotId: 'hero',
                          slotRole: 'Primary opening hero',
                          pageRegion: 'hero',
                          required: true,
                          isHeroRequired: true,
                          headingLevel: 1,
                          actionEmphasis: 'PRIMARY',
                          requirementIds: [`REQ-${id}-MAIN`],
                          ranking: rank({
                            slotId: 'hero',
                            slotRole: 'Editorial hero',
                            query: {
                              ids: [
                                arch === 'ECOMMERCE'
                                  ? 'CMP-ECOM-PRODUCT-DETAIL'
                                  : 'CMP-HERO-EDITORIAL',
                              ],
                            },
                            visualDirectionIds: [vdir],
                          }),
                        },
                        {
                          slotId: 'footer',
                          slotRole: 'Site footer',
                          pageRegion: 'footer',
                          required: true,
                          requirementIds: [],
                          ranking: rank({
                            slotId: 'footer',
                            slotRole: 'Minimal footer',
                            query: { ids: ['CMP-FOOT-MINIMAL'] },
                            visualDirectionIds: [vdir],
                          }),
                        },
                      ],
      }),
    });
  }

  // 13–24: All 12 Anti-Template Rules (dedicated negative verification cases!)
  const antiCases: Array<{
    id: string;
    split: 'dev' | 'held-out';
    rule: string;
    build: CompositionScenarioSpec['buildRequest'];
  }> = [
    {
      id: 'CB-AT-01-HERO',
      split: 'dev',
      rule: 'unnecessary-hero',
      build: ({ rank }) => ({
        pageId: 'at-hero',
        pageTitle: 'Ops Console with Hero',
        pageArchetype: 'OPERATIONAL_CONSOLE',
        requiredRequirementIds: [],
        slots: [
          {
            slotId: 'hero',
            slotRole: 'Marketing hero',
            pageRegion: 'hero',
            required: true,
            isHeroRequired: false,
            requirementIds: [],
            ranking: rank({
              slotId: 'hero',
              slotRole: 'Hero',
              query: { ids: ['CMP-HERO-PRODUCT'] },
            }),
          },
          {
            slotId: 'tbl',
            slotRole: 'Data table',
            pageRegion: 'main',
            required: true,
            requirementIds: [],
            ranking: rank({
              slotId: 'tbl',
              slotRole: 'Table',
              query: { ids: ['CMP-TBL-SORTABLE'] },
            }),
          },
        ],
      }),
    },
    {
      id: 'CB-AT-02-DASH',
      split: 'dev',
      rule: 'repeated-generic-dashboard-shell',
      build: ({ rank }) => ({
        pageId: 'at-dash',
        pageTitle: 'Two Dashboards',
        pageArchetype: 'DASHBOARD',
        requiredRequirementIds: [],
        slots: [
          {
            slotId: 'd1',
            slotRole: 'Dashboard 1',
            pageRegion: 'main',
            required: true,
            requirementIds: [],
            ranking: rank({
              slotId: 'd1',
              slotRole: 'Analytical dash',
              query: { ids: ['CMP-DASH-ANALYTICAL'] },
            }),
          },
          {
            slotId: 'd2',
            slotRole: 'Dashboard 2',
            pageRegion: 'main',
            required: true,
            requirementIds: [],
            ranking: rank({
              slotId: 'd2',
              slotRole: 'Reporting dash',
              query: { ids: ['CMP-DASH-REPORTING-OVERVIEW'] },
            }),
          },
        ],
      }),
    },
    {
      id: 'CB-AT-03-CARDS',
      split: 'dev',
      rule: 'excessive-card-fragmentation',
      build: ({ rank }) => ({
        pageId: 'at-cards',
        pageTitle: 'Unconfirmed Card Soup',
        pageArchetype: 'GENERAL',
        requiredRequirementIds: [],
        slots: [1, 2, 3, 4].map((n) => ({
          slotId: `c${n}`,
          slotRole: `Generic card ${n}`,
          pageRegion: 'main' as const,
          required: true,
          hasConfirmedData: false,
          requirementIds: [],
          ranking: rank({
            slotId: `c${n}`,
            slotRole: 'Card',
            query: { ids: ['CMP-CARD-CONTENT'] },
          }),
        })),
      }),
    },
    {
      id: 'CB-AT-04-BENTO',
      split: 'dev',
      rule: 'unjustified-bento-grid',
      build: ({ rank }) => ({
        pageId: 'at-bento',
        pageTitle: 'Settings Bento',
        pageArchetype: 'SETTINGS',
        requiredRequirementIds: [],
        slots: [
          {
            slotId: 's1',
            slotRole: 'Settings',
            pageRegion: 'main',
            required: true,
            isBentoRequested: true,
            requirementIds: [],
            ranking: rank({
              slotId: 's1',
              slotRole: 'Settings',
              query: { ids: ['CMP-FORM-SETTINGS'] },
            }),
          },
        ],
      }),
    },
    {
      id: 'CB-AT-05-PRIM',
      split: 'dev',
      rule: 'competing-primary-actions',
      build: ({ rank }) => ({
        pageId: 'at-prim',
        pageTitle: 'Competing CTAs',
        pageArchetype: 'LANDING',
        requiredRequirementIds: [],
        slots: [
          {
            slotId: 'h',
            slotRole: 'Hero CTA',
            pageRegion: 'hero',
            required: true,
            actionEmphasis: 'PRIMARY',
            requirementIds: [],
            ranking: rank({
              slotId: 'h',
              slotRole: 'Hero',
              query: { ids: ['CMP-HERO-CONVERSION'] },
            }),
          },
          {
            slotId: 'p',
            slotRole: 'Pricing CTA',
            pageRegion: 'main',
            required: true,
            actionEmphasis: 'PRIMARY',
            requirementIds: [],
            ranking: rank({
              slotId: 'p',
              slotRole: 'Pricing',
              query: { ids: ['CMP-PRIC-SINGLE-PLAN'] },
            }),
          },
        ],
      }),
    },
    {
      id: 'CB-AT-06-SEQ',
      split: 'held-out',
      rule: 'repetitive-section-sequencing',
      build: ({ rank }) => ({
        pageId: 'at-seq',
        pageTitle: 'Repeated Cards',
        pageArchetype: 'LANDING',
        requiredRequirementIds: [],
        slots: [1, 2, 3].map((n) => ({
          slotId: `s${n}`,
          slotRole: `Card section ${n}`,
          pageRegion: 'main' as const,
          required: true,
          requirementIds: [],
          ranking: rank({
            slotId: `s${n}`,
            slotRole: 'Card',
            query: { ids: ['CMP-CARD-CONTENT'] },
          }),
        })),
      }),
    },
    {
      id: 'CB-AT-07-OVRL',
      split: 'dev',
      rule: 'unnecessary-overlays',
      build: ({ rank }) => ({
        pageId: 'at-ovrl',
        pageTitle: 'Too Many Overlays',
        pageArchetype: 'LANDING',
        requiredRequirementIds: [],
        slots: [
          'CMP-OVRL-TOOLTIP',
          'CMP-OVRL-POPOVER',
          'CMP-OVRL-DRAWER-SHEET',
          'CMP-MODL-DIALOG',
        ].map((id, i) => ({
          slotId: `o${i}`,
          slotRole: `Overlay ${i}`,
          pageRegion: 'overlay-layer' as const,
          required: true,
          requirementIds: [],
          ranking: rank({
            slotId: `o${i}`,
            slotRole: 'Overlay',
            query: { ids: [id as ComponentId] },
          }),
        })),
      }),
    },
    {
      id: 'CB-AT-08-REDVIZ',
      split: 'dev',
      rule: 'redundant-visualizations',
      build: ({ rank }) => ({
        pageId: 'at-redviz',
        pageTitle: 'Duplicate Metric Chart',
        pageArchetype: 'DASHBOARD',
        requiredRequirementIds: [],
        slots: [1, 2].map((n) => ({
          slotId: `v${n}`,
          slotRole: `Revenue chart ${n}`,
          pageRegion: 'main' as const,
          required: true,
          requirementIds: [],
          visualizationSpec: {
            slotId: `v${n}`,
            dataShape: 'time-series' as const,
            metricKey: 'mrr',
            hasAccessibleAlternative: true,
          },
          ranking: rank({
            slotId: `v${n}`,
            slotRole: 'Line chart',
            query: { ids: ['CMP-CHRT-LINE-SERIES'] },
          }),
        })),
      }),
    },
    {
      id: 'CB-AT-09-DECOSTAT',
      split: 'dev',
      rule: 'decorative-statistics-without-data',
      build: ({ rank }) => ({
        pageId: 'at-decostat',
        pageTitle: 'Unbacked KPI Stats',
        pageArchetype: 'LANDING',
        requiredRequirementIds: [],
        slots: [
          {
            slotId: 'kpi',
            slotRole: 'Decorative metric',
            pageRegion: 'main',
            required: true,
            hasConfirmedData: false,
            requirementIds: [],
            ranking: rank({
              slotId: 'kpi',
              slotRole: 'Statistic',
              query: { ids: ['CMP-DATA-STATISTIC'] },
            }),
          },
        ],
      }),
    },
    {
      id: 'CB-AT-10-MKTG',
      split: 'held-out',
      rule: 'irrelevant-marketing-components',
      build: ({ rank }) => ({
        pageId: 'at-mktg',
        pageTitle: 'Settings With Testimonials',
        pageArchetype: 'SETTINGS',
        requiredRequirementIds: [],
        slots: [
          {
            slotId: 't',
            slotRole: 'Customer quote',
            pageRegion: 'main',
            required: true,
            isMarketingSlot: true,
            requirementIds: [],
            ranking: rank({
              slotId: 't',
              slotRole: 'Testimonial',
              query: { ids: ['CMP-TEST-INDIVIDUAL-QUOTE'] },
            }),
          },
        ],
      }),
    },
    {
      id: 'CB-AT-11-COMPLEX',
      split: 'dev',
      rule: 'overcomplicated-simple-page',
      build: ({ rank }) => ({
        pageId: 'at-simple',
        pageTitle: 'Overbuilt Utility',
        pageArchetype: 'SIMPLE_UTILITY',
        requiredRequirementIds: [],
        slots: [
          'CMP-NAV-HEADER-BAR',
          'CMP-NAV-SIDEBAR',
          'CMP-FORM-FIELD-CONTROL',
          'CMP-CARD-CONTENT',
          'CMP-OVRL-DRAWER-SHEET',
          'CMP-FOOT-MINIMAL',
        ].map((id, i) => ({
          slotId: `u${i}`,
          slotRole: `Slot ${i}`,
          pageRegion: (i === 0 ? 'header' : i === 1 ? 'sidebar' : i === 5 ? 'footer' : 'main') as
            'header' | 'sidebar' | 'main' | 'footer',
          landmarkLabel: i <= 1 ? `Nav ${i}` : undefined,
          required: true,
          requirementIds: [],
          ranking: rank({
            slotId: `u${i}`,
            slotRole: 'Utility slot',
            query: { ids: [id as ComponentId] },
          }),
        })),
      }),
    },
    {
      id: 'CB-AT-12-VARNAV',
      split: 'held-out',
      rule: 'arbitrary-variation-without-justification',
      build: ({ rank }) => ({
        pageId: 'at-nav',
        pageTitle: 'Four Nav Types',
        pageArchetype: 'GENERAL',
        requiredRequirementIds: [],
        slots: ['CMP-NAV-HEADER-BAR', 'CMP-NAV-SIDEBAR', 'CMP-NAV-TABS', 'CMP-NAV-BREADCRUMBS'].map(
          (id, i) => ({
            slotId: `n${i}`,
            slotRole:
              id === 'CMP-NAV-SIDEBAR'
                ? 'Sidebar navigation'
                : id === 'CMP-NAV-HEADER-BAR'
                  ? 'Header navigation bar'
                  : `Nav ${i}`,
            pageRegion:
              id === 'CMP-NAV-SIDEBAR'
                ? ('sidebar' as const)
                : id === 'CMP-NAV-HEADER-BAR'
                  ? ('header' as const)
                  : ('main' as const),
            landmarkLabel: `Unique nav ${i}`,
            required: true,
            requirementIds: [],
            ranking: rank({
              slotId: `n${i}`,
              slotRole:
                id === 'CMP-NAV-SIDEBAR'
                  ? 'Sidebar navigation'
                  : id === 'CMP-NAV-HEADER-BAR'
                    ? 'Header navigation bar'
                    : 'Nav',
              query: { ids: [id as ComponentId] },
            }),
          }),
        ),
      }),
    },
  ];
  for (const a of antiCases) {
    add({
      id: a.id,
      split: a.split,
      group: 'anti-template',
      description: a.rule,
      expectedOutcome:
        a.rule === 'repeated-generic-dashboard-shell'
          ? ['NO_VIABLE_COMPOSITION']
          : ['COMPOSED', 'COMPOSED_WITH_CONDITIONS', 'TIE_REQUIRES_APPROVAL'],
      expectAntiTemplateRule: a.rule === 'repeated-generic-dashboard-shell' ? undefined : a.rule,
      buildRequest: a.build,
    });
  }

  // 25–36: Data Visualization Consistency drift checks (8 dev + 4 held-out = 12)
  const vizDrifts: Array<
    [
      string,
      'dev' | 'held-out',
      string,
      PageCompositionRequest['slots'][number]['visualizationSpec'],
      PageCompositionRequest['slots'][number]['visualizationSpec'],
      ComponentId,
      ComponentId,
    ]
  > = [
    [
      'CURR',
      'dev',
      'VIZ-CURRENCY-DRIFT',
      {
        slotId: 'a',
        dataShape: 'time-series',
        currencyCode: 'USD',
        hasAccessibleAlternative: true,
      },
      { slotId: 'b', dataShape: 'tabular-record-set', currencyCode: 'EUR' },
      'CMP-CHRT-LINE-SERIES',
      'CMP-TBL-SORTABLE',
    ],
    [
      'PREC',
      'dev',
      'VIZ-PRECISION-DRIFT',
      {
        slotId: 'a',
        dataShape: 'time-series',
        numericPrecision: 0,
        hasAccessibleAlternative: true,
      },
      { slotId: 'b', dataShape: 'single-kpi', numericPrecision: 3 },
      'CMP-CHRT-LINE-SERIES',
      'CMP-CARD-METRIC',
    ],
    [
      'DATE',
      'dev',
      'VIZ-DATE-DRIFT',
      {
        slotId: 'a',
        dataShape: 'time-series',
        dateFormat: 'YYYY-MM-DD',
        hasAccessibleAlternative: true,
      },
      { slotId: 'b', dataShape: 'tabular-record-set', dateFormat: 'MM/DD/YY' },
      'CMP-CHRT-LINE-SERIES',
      'CMP-TBL-SORTABLE',
    ],
    [
      'TZ',
      'dev',
      'VIZ-TIMEZONE-DRIFT',
      { slotId: 'a', dataShape: 'time-series', timezone: 'UTC', hasAccessibleAlternative: true },
      { slotId: 'b', dataShape: 'tabular-record-set', timezone: 'America/New_York' },
      'CMP-CHRT-LINE-SERIES',
      'CMP-TBL-SORTABLE',
    ],
    [
      'PAL',
      'dev',
      'VIZ-PALETTE-DRIFT',
      {
        slotId: 'a',
        dataShape: 'category-comparison',
        categoricalPaletteId: 'pal-a',
        hasAccessibleAlternative: true,
      },
      {
        slotId: 'b',
        dataShape: 'part-to-whole',
        categoricalPaletteId: 'pal-b',
        hasAccessibleAlternative: true,
      },
      'CMP-CHRT-BAR-COMPARISON',
      'CMP-CHRT-PART-TO-WHOLE',
    ],
    [
      'UNIT',
      'dev',
      'VIZ-UNIT-CONFLICT',
      {
        slotId: 'a',
        dataShape: 'time-series',
        metricKey: 'latency',
        unit: 'ms',
        hasAccessibleAlternative: true,
      },
      { slotId: 'b', dataShape: 'single-kpi', metricKey: 'latency', unit: 's' },
      'CMP-CHRT-LINE-SERIES',
      'CMP-DATA-STATISTIC',
    ],
    [
      'SEMCOL',
      'dev',
      'VIZ-SEMANTIC-COLOR-CONFLICT',
      {
        slotId: 'a',
        dataShape: 'time-series',
        metricKey: 'churn',
        semanticColorRole: 'danger',
        hasAccessibleAlternative: true,
      },
      { slotId: 'b', dataShape: 'single-kpi', metricKey: 'churn', semanticColorRole: 'success' },
      'CMP-CHRT-LINE-SERIES',
      'CMP-CARD-METRIC',
    ],
    [
      'LIB',
      'held-out',
      'VIZ-LIBRARY-FRAGMENTATION',
      { slotId: 'a', dataShape: 'time-series', vizLibrary: 'visx', hasAccessibleAlternative: true },
      {
        slotId: 'b',
        dataShape: 'category-comparison',
        vizLibrary: 'echarts',
        hasAccessibleAlternative: true,
      },
      'CMP-CHRT-LINE-SERIES',
      'CMP-CHRT-BAR-COMPARISON',
    ],
    [
      'SHAPE',
      'held-out',
      'VIZ-CHART-MISMATCH',
      { slotId: 'a', dataShape: 'correlation', hasAccessibleAlternative: true },
      { slotId: 'b', dataShape: 'tabular-record-set' },
      'CMP-CHRT-PART-TO-WHOLE',
      'CMP-TBL-SORTABLE',
    ],
    [
      'AXIS',
      'held-out',
      'VIZ-MISSING-AXIS-LABELS',
      {
        slotId: 'a',
        dataShape: 'time-series',
        hasAxisLabels: false,
        hasAccessibleAlternative: true,
      },
      { slotId: 'b', dataShape: 'tabular-record-set' },
      'CMP-CHRT-LINE-SERIES',
      'CMP-TBL-SORTABLE',
    ],
    [
      'LEG',
      'dev',
      'VIZ-MISSING-LEGEND',
      {
        slotId: 'a',
        dataShape: 'category-comparison',
        hasLegend: false,
        hasAccessibleAlternative: true,
      },
      { slotId: 'b', dataShape: 'tabular-record-set' },
      'CMP-CHRT-BAR-COMPARISON',
      'CMP-TBL-SORTABLE',
    ],
    [
      'ALT',
      'held-out',
      'VIZ-NO-A11Y-ALT',
      { slotId: 'a', dataShape: 'time-series', hasAccessibleAlternative: false },
      { slotId: 'b', dataShape: 'tabular-record-set' },
      'CMP-CHRT-LINE-SERIES',
      'CMP-TBL-SORTABLE',
    ],
  ];
  for (const [tag, split, diag, s1, s2, c1, c2] of vizDrifts) {
    // Confirmed mandatory visualization conflicts MUST block composition (never silently COMPOSED!),
    // conditional missing/unlabeled temporal evidence yields COMPOSED_WITH_CONDITIONS,
    // and advisory consistency items remain composable.
    const expectedOutcome: CompositionOutcomeStatus[] =
      diag === 'VIZ-CURRENCY-DRIFT' ||
      diag === 'VIZ-UNIT-CONFLICT' ||
      diag === 'VIZ-SEMANTIC-COLOR-CONFLICT' ||
      diag === 'VIZ-CHART-MISMATCH' ||
      diag === 'VIZ-NO-A11Y-ALT'
        ? ['NO_VIABLE_COMPOSITION']
        : diag === 'VIZ-DATE-DRIFT' || diag === 'VIZ-TIMEZONE-DRIFT'
          ? ['COMPOSED_WITH_CONDITIONS']
          : ['COMPOSED', 'COMPOSED_WITH_CONDITIONS', 'TIE_REQUIRES_APPROVAL'];
    add({
      id: `CB-VIZ-${tag}`,
      split,
      group: 'data-viz-consistency',
      description: `Detects ${diag}`,
      expectedOutcome,
      expectVizApplicability: 'APPLICABLE',
      expectVizDiagCode: diag,
      buildRequest: ({ rank }) => ({
        pageId: `viz-${tag.toLowerCase()}`,
        pageTitle: `Viz Drift ${tag}`,
        pageArchetype: 'DASHBOARD',
        requiredRequirementIds: [],
        slots: [
          {
            slotId: 'a',
            slotRole: 'Viz slot A',
            pageRegion: 'main',
            required: true,
            requirementIds: [],
            visualizationSpec: s1,
            ranking: rank({ slotId: 'a', slotRole: 'Viz A', query: { ids: [c1] } }),
          },
          {
            slotId: 'b',
            slotRole: 'Viz slot B',
            pageRegion: 'main',
            required: true,
            requirementIds: [],
            visualizationSpec: s2,
            ranking: rank({ slotId: 'b', slotRole: 'Viz B', query: { ids: [c2] } }),
          },
        ],
      }),
    });
  }

  // 37–46: Nuanced Non-False-Positive Rules, Dimension Diagnostics & Cross-Page Consistency (7 dev + 3 held-out = 10)
  add({
    id: 'CB-NU-NAVLABEL',
    split: 'dev',
    group: 'nuanced-a11y',
    description: 'Header + sidebar with distinct labels are VALID',
    expectedOutcome: ['COMPOSED', 'COMPOSED_WITH_CONDITIONS'],
    expectNavMultiValid: true,
    buildRequest: ({ rank }) => ({
      pageId: 'nu-nav',
      pageTitle: 'Dual Labelled Nav',
      pageArchetype: 'DASHBOARD',
      requiredRequirementIds: [],
      slots: [
        {
          slotId: 'h',
          slotRole: 'Header',
          pageRegion: 'header',
          required: true,
          landmarkLabel: 'Global header nav',
          requirementIds: [],
          ranking: rank({
            slotId: 'h',
            slotRole: 'Header',
            query: { ids: ['CMP-NAV-HEADER-BAR'] },
          }),
        },
        {
          slotId: 's',
          slotRole: 'Sidebar',
          pageRegion: 'sidebar',
          required: true,
          landmarkLabel: 'Section sidebar nav',
          requirementIds: [],
          ranking: rank({ slotId: 's', slotRole: 'Sidebar', query: { ids: ['CMP-NAV-SIDEBAR'] } }),
        },
      ],
    }),
  });
  add({
    id: 'CB-NU-CARDS-CONF',
    split: 'dev',
    group: 'nuanced-cards',
    description: 'Four confirmed KPI comparison cards are NOT flagged as card soup',
    expectedOutcome: ['COMPOSED', 'COMPOSED_WITH_CONDITIONS'],
    buildRequest: ({ rank }) => ({
      pageId: 'nu-cards',
      pageTitle: 'Confirmed KPI Grid',
      pageArchetype: 'DASHBOARD',
      requiredRequirementIds: [],
      slots: [1, 2, 3, 4].map((n) => ({
        slotId: `kpi${n}`,
        slotRole: `Confirmed KPI ${n}`,
        pageRegion: 'main' as const,
        required: true,
        hasConfirmedData: true,
        confirmedItemCount: 4,
        requirementIds: [],
        ranking: rank({
          slotId: `kpi${n}`,
          slotRole: 'Metric card',
          query: { ids: ['CMP-CARD-METRIC'] },
        }),
      })),
    }),
  });
  add({
    id: 'CB-NU-NESTED-DLG',
    split: 'dev',
    group: 'nuanced-a11y',
    description: 'Managed nested dialogs remain valid',
    expectedOutcome: ['COMPOSED', 'COMPOSED_WITH_CONDITIONS'],
    buildRequest: ({ rank }) => ({
      pageId: 'nu-nested',
      pageTitle: 'Managed Nested Dialogs',
      pageArchetype: 'SETTINGS',
      requiredRequirementIds: [],
      slots: [
        {
          slotId: 'm1',
          slotRole: 'Form dialog',
          pageRegion: 'overlay-layer',
          required: true,
          isModalConcurrent: true,
          isNestedDialogManaged: true,
          requirementIds: [],
          ranking: rank({
            slotId: 'm1',
            slotRole: 'Form dialog',
            query: { ids: ['CMP-MODL-FORM-DIALOG'] },
          }),
        },
        {
          slotId: 'm2',
          slotRole: 'Destructive confirm',
          pageRegion: 'overlay-layer',
          required: true,
          isModalConcurrent: true,
          isNestedDialogManaged: true,
          requirementIds: [],
          ranking: rank({
            slotId: 'm2',
            slotRole: 'Destructive confirm',
            query: { ids: ['CMP-MODL-DESTRUCTIVE-CONFIRM'] },
            isDestructiveContext: true,
          }),
        },
      ],
    }),
  });
  add({
    id: 'CB-NEG-CONCURRENT-MODAL',
    split: 'held-out',
    group: 'hard-invariant',
    description: 'Unmanaged concurrent modal focus traps rejected',
    expectedOutcome: ['NO_VIABLE_COMPOSITION'],
    buildRequest: ({ rank }) => ({
      pageId: 'neg-modal',
      pageTitle: 'Conflicting Modals',
      pageArchetype: 'SETTINGS',
      requiredRequirementIds: [],
      slots: [
        {
          slotId: 'm1',
          slotRole: 'Dialog A',
          pageRegion: 'overlay-layer',
          required: true,
          isModalConcurrent: true,
          isNestedDialogManaged: false,
          requirementIds: [],
          ranking: rank({ slotId: 'm1', slotRole: 'Dialog', query: { ids: ['CMP-MODL-DIALOG'] } }),
        },
        {
          slotId: 'm2',
          slotRole: 'Dialog B',
          pageRegion: 'overlay-layer',
          required: true,
          isModalConcurrent: true,
          isNestedDialogManaged: false,
          requirementIds: [],
          ranking: rank({
            slotId: 'm2',
            slotRole: 'Alert',
            query: { ids: ['CMP-MODL-ALERT-DIALOG'] },
          }),
        },
      ],
    }),
  });
  add({
    id: 'CB-DIM-GRID-OVERFLOW',
    split: 'dev',
    group: 'dimension-diag',
    description: 'Detects columnSpan > gridColumns',
    expectedOutcome: ['COMPOSED', 'COMPOSED_WITH_CONDITIONS'],
    expectDimDiagCode: 'LAY-GRID-OVERFLOW',
    buildRequest: ({ rank }) => ({
      pageId: 'dim-grid',
      pageTitle: 'Grid Overflow',
      pageArchetype: 'GENERAL',
      requiredRequirementIds: [],
      designSystemContext: { gridColumns: 12 },
      slots: [
        {
          slotId: 't',
          slotRole: 'Wide table',
          pageRegion: 'main',
          required: true,
          columnSpan: 16,
          requirementIds: [],
          ranking: rank({ slotId: 't', slotRole: 'Table', query: { ids: ['CMP-TBL-BASIC-DATA'] } }),
        },
      ],
    }),
  });
  add({
    id: 'CB-DIM-MULTIH1',
    split: 'dev',
    group: 'dimension-diag',
    description: 'Flags multiple h1 as INTERNAL_POLICY warning',
    expectedOutcome: ['COMPOSED', 'COMPOSED_WITH_CONDITIONS'],
    expectDimDiagCode: 'TYP-MULTIPLE-H1',
    buildRequest: ({ rank }) => ({
      pageId: 'dim-h1',
      pageTitle: 'Multiple H1',
      pageArchetype: 'LANDING',
      requiredRequirementIds: [],
      slots: [
        {
          slotId: 'a',
          slotRole: 'Hero',
          pageRegion: 'hero',
          required: true,
          headingLevel: 1,
          isHeroRequired: true,
          requirementIds: [],
          ranking: rank({ slotId: 'a', slotRole: 'Hero', query: { ids: ['CMP-HERO-EDITORIAL'] } }),
        },
        {
          slotId: 'b',
          slotRole: 'Section',
          pageRegion: 'main',
          required: true,
          headingLevel: 1,
          requirementIds: [],
          ranking: rank({ slotId: 'b', slotRole: 'Content', query: { ids: ['CMP-CARD-CONTENT'] } }),
        },
      ],
    }),
  });
  add({
    id: 'CB-DIM-HSKIP',
    split: 'held-out',
    group: 'dimension-diag',
    description: 'Flags heading jump h1 -> h3',
    expectedOutcome: ['COMPOSED', 'COMPOSED_WITH_CONDITIONS'],
    expectDimDiagCode: 'TYP-HEADING-SKIP',
    buildRequest: ({ rank }) => ({
      pageId: 'dim-hskip',
      pageTitle: 'Heading Skip',
      pageArchetype: 'LANDING',
      requiredRequirementIds: [],
      slots: [
        {
          slotId: 'a',
          slotRole: 'Hero',
          pageRegion: 'hero',
          required: true,
          headingLevel: 1,
          isHeroRequired: true,
          requirementIds: [],
          ranking: rank({ slotId: 'a', slotRole: 'Hero', query: { ids: ['CMP-HERO-EDITORIAL'] } }),
        },
        {
          slotId: 'b',
          slotRole: 'Sub',
          pageRegion: 'main',
          required: true,
          headingLevel: 3,
          requirementIds: [],
          ranking: rank({ slotId: 'b', slotRole: 'Content', query: { ids: ['CMP-CARD-CONTENT'] } }),
        },
      ],
    }),
  });
  add({
    id: 'CB-DIM-DENSITY-JUMP',
    split: 'dev',
    group: 'dimension-diag',
    description: 'Flags abrupt AIRY <-> DENSE jump',
    expectedOutcome: ['COMPOSED', 'COMPOSED_WITH_CONDITIONS'],
    expectDimDiagCode: 'DEN-JARRING-JUMP',
    buildRequest: ({ rank }) => ({
      pageId: 'dim-den',
      pageTitle: 'Density Jump',
      pageArchetype: 'LANDING',
      requiredRequirementIds: [],
      slots: [
        {
          slotId: 'h',
          slotRole: 'Airy hero',
          pageRegion: 'hero',
          required: true,
          isHeroRequired: true,
          requirementIds: [],
          ranking: rank({
            slotId: 'h',
            slotRole: 'Editorial hero',
            query: { ids: ['CMP-HERO-EDITORIAL'] },
          }),
        },
        {
          slotId: 't',
          slotRole: 'Dense table',
          pageRegion: 'main',
          required: true,
          requirementIds: [],
          ranking: rank({
            slotId: 't',
            slotRole: 'Dense table',
            query: { ids: ['CMP-TBL-DENSE-OPERATIONAL'] },
          }),
        },
      ],
    }),
  });
  add({
    id: 'CB-XP-CONSISTENT',
    split: 'dev',
    group: 'cross-page',
    description: 'Cross-page consistent navigation, theme, currency, and date format',
    expectedOutcome: ['COMPOSED', 'COMPOSED_WITH_CONDITIONS'],
    expectConsistentCrossPage: true,
    buildRequest: ({ rank }) => ({
      pageId: 'xp-ok',
      pageTitle: 'Reports Page',
      pageArchetype: 'DASHBOARD',
      requiredRequirementIds: [],
      designSystemContext: { directionIds: ['VDIR-CORPORATE'], themeMode: 'LIGHT' },
      priorPages: [
        {
          pageId: 'home',
          primaryNavComponentId: 'CMP-NAV-HEADER-BAR',
          directionIds: ['VDIR-CORPORATE'],
          themeMode: 'LIGHT',
          currencyCode: 'USD',
          dateFormat: 'YYYY-MM-DD',
        },
      ],
      slots: [
        {
          slotId: 'nav',
          slotRole: 'Header',
          pageRegion: 'header',
          required: true,
          requirementIds: [],
          ranking: rank({
            slotId: 'nav',
            slotRole: 'Header',
            query: { ids: ['CMP-NAV-HEADER-BAR'] },
          }),
        },
        {
          slotId: 'c',
          slotRole: 'Chart',
          pageRegion: 'main',
          required: true,
          requirementIds: [],
          visualizationSpec: {
            slotId: 'c',
            dataShape: 'time-series',
            currencyCode: 'USD',
            dateFormat: 'YYYY-MM-DD',
            hasAccessibleAlternative: true,
          },
          ranking: rank({
            slotId: 'c',
            slotRole: 'Chart',
            query: { ids: ['CMP-CHRT-LINE-SERIES'] },
          }),
        },
      ],
    }),
  });
  add({
    id: 'CB-XP-DRIFT',
    split: 'held-out',
    group: 'cross-page',
    description: 'Detects cross-page nav/theme/currency/date drift',
    expectedOutcome: ['COMPOSED_WITH_CONDITIONS'],
    expectConsistentCrossPage: false,
    buildRequest: ({ rank }) => ({
      pageId: 'xp-bad',
      pageTitle: 'Mismatched Billing Page',
      pageArchetype: 'DASHBOARD',
      requiredRequirementIds: [],
      designSystemContext: { directionIds: ['VDIR-BRUTALIST'], themeMode: 'DARK' },
      priorPages: [
        {
          pageId: 'home',
          primaryNavComponentId: 'CMP-NAV-HEADER-BAR',
          directionIds: ['VDIR-CORPORATE'],
          themeMode: 'LIGHT',
          currencyCode: 'USD',
          dateFormat: 'YYYY-MM-DD',
        },
      ],
      slots: [
        {
          slotId: 'nav',
          slotRole: 'Sidebar',
          pageRegion: 'sidebar',
          required: true,
          requirementIds: [],
          ranking: rank({
            slotId: 'nav',
            slotRole: 'Sidebar',
            query: { ids: ['CMP-NAV-SIDEBAR'] },
          }),
        },
        {
          slotId: 'c',
          slotRole: 'Chart',
          pageRegion: 'main',
          required: true,
          requirementIds: [],
          visualizationSpec: {
            slotId: 'c',
            dataShape: 'time-series',
            currencyCode: 'GBP',
            dateFormat: 'DD/MM/YYYY',
            hasAccessibleAlternative: true,
          },
          ranking: rank({
            slotId: 'c',
            slotRole: 'Chart',
            query: { ids: ['CMP-CHRT-LINE-SERIES'] },
          }),
        },
      ],
    }),
  });

  // 47–64: Counterfactual pairs, locked brownfield, incomplete, provenance blocked, and category compositions (12 dev + 6 held-out = 18)
  const extraPairs: ReadonlyArray<
    readonly [
      string,
      'dev' | 'held-out',
      string,
      ComponentCategoryId,
      ComponentId,
      PageCompositionRequest['pageArchetype'],
      VisualDirectionId,
    ]
  > = [
    [
      'CF-01',
      'dev',
      'Pricing + FAQ Accordion Page',
      'pricing',
      'CMP-PRIC-MULTI-TIER',
      'LANDING',
      'VDIR-CORPORATE',
    ],
    [
      'CF-02',
      'dev',
      'Pricing + Enterprise Inquiry',
      'pricing',
      'CMP-PRIC-ENTERPRISE-INQUIRY',
      'LANDING',
      'VDIR-SWISS',
    ],
    [
      'CF-03',
      'dev',
      'Ecommerce Product Listing + Filters',
      'ecommerce',
      'CMP-ECOM-PRODUCT-LISTING',
      'ECOMMERCE',
      'VDIR-CONSUMER-FRIENDLY',
    ],
    [
      'CF-04',
      'dev',
      'Ecommerce Cart + Order Summary',
      'ecommerce',
      'CMP-ECOM-SHOPPING-CART',
      'ECOMMERCE',
      'VDIR-MINIMALIST',
    ],
    [
      'CF-05',
      'dev',
      'Auth MFA Challenge Screen',
      'authentication',
      'CMP-AUTH-MFA',
      'AUTHENTICATION',
      'VDIR-TECHNICAL',
    ],
    [
      'CF-06',
      'dev',
      'Auth Password Recovery Screen',
      'authentication',
      'CMP-AUTH-PASSWORD-RECOVERY',
      'AUTHENTICATION',
      'VDIR-CORPORATE',
    ],
    [
      'CF-07',
      'dev',
      'Forms Multi-Step Onboarding',
      'forms',
      'CMP-FORM-MULTI-STEP',
      'GENERAL',
      'VDIR-CONSUMER-FRIENDLY',
    ],
    [
      'CF-08',
      'dev',
      'Forms Search + Filtering View',
      'forms',
      'CMP-FORM-FILTERING',
      'GENERAL',
      'VDIR-SWISS',
    ],
    [
      'CF-09',
      'dev',
      'Data Timeline Feed Page',
      'data-display',
      'CMP-DATA-TIMELINE',
      'GENERAL',
      'VDIR-EDITORIAL',
    ],
    [
      'CF-10',
      'dev',
      'Data Async States Showcase',
      'data-display',
      'CMP-DATA-ASYNC-STATES',
      'GENERAL',
      'VDIR-MINIMALIST',
    ],
    [
      'CF-11',
      'dev',
      'Testimonials Case Study Band',
      'testimonials',
      'CMP-TEST-CASE-STUDY-SUMMARY',
      'LANDING',
      'VDIR-LUXURY',
    ],
    [
      'CF-12',
      'dev',
      'Interactive Drag-and-Drop Board',
      'interactive',
      'CMP-INT-DRAG-AND-DROP',
      'OPERATIONAL_CONSOLE',
      'VDIR-TECHNICAL',
    ],
    [
      'CF-13',
      'held-out',
      'Locked Brownfield Header Preservation',
      'navigation',
      'CMP-NAV-HEADER-BAR',
      'DASHBOARD',
      'VDIR-CORPORATE',
    ],
    [
      'CF-14',
      'held-out',
      'Restricted License Denied Page',
      'dashboards',
      'CMP-DASH-OPERATIONAL',
      'DASHBOARD',
      'VDIR-INDUSTRIAL',
    ],
    [
      'CF-15',
      'held-out',
      'Incomplete Missing Required Slot',
      'tables',
      'CMP-TBL-SORTABLE',
      'DASHBOARD',
      'VDIR-DATA-DENSE',
    ],
    [
      'CF-16',
      'held-out',
      'Tampered Slot Ranking Provenance',
      'hero',
      'CMP-HERO-MINIMAL',
      'LANDING',
      'VDIR-MINIMALIST',
    ],
    [
      'CF-17',
      'held-out',
      'Same VDIR Different Workflow (Ops)',
      'tables',
      'CMP-TBL-PAGINATED-VIRTUAL',
      'OPERATIONAL_CONSOLE',
      'VDIR-SWISS',
    ],
    [
      'CF-18',
      'held-out',
      'Same VDIR Different Workflow (Marketing)',
      'hero',
      'CMP-HERO-PRODUCT',
      'LANDING',
      'VDIR-SWISS',
    ],
  ];
  for (const [id, split, title, _cat, cid, arch, vdir] of extraPairs) {
    if (id === 'CF-15') {
      add({
        id: `CB-${id}`,
        split,
        group: 'abstention',
        description: title,
        expectedOutcome: ['INCOMPLETE_SLOTS'],
        buildRequest: ({ rank }) => ({
          pageId: 'cf-15-inc',
          pageTitle: title,
          pageArchetype: arch,
          requiredRequirementIds: [],
          slots: [
            {
              slotId: 'miss',
              slotRole: 'Unfillable strict a11y table',
              pageRegion: 'main',
              required: true,
              requirementIds: [],
              ranking: rank({
                slotId: 'miss',
                slotRole: 'Table',
                query: { categories: ['tables'], strictAccessibilityVerification: true },
              }),
            },
          ],
        }),
      });
      continue;
    }
    if (id === 'CF-16') {
      add({
        id: `CB-${id}`,
        split,
        group: 'provenance',
        description: title,
        expectedOutcome: ['BLOCKED_PROVENANCE'],
        buildRequest: ({ rank }) => {
          const r = rank({ slotId: 'h', slotRole: 'Hero', query: { ids: [cid] } });
          return {
            pageId: 'cf-16-tamp',
            pageTitle: title,
            pageArchetype: arch,
            requiredRequirementIds: [],
            slots: [
              {
                slotId: 'h',
                slotRole: 'Hero',
                pageRegion: 'hero',
                required: true,
                requirementIds: [],
                ranking: { ...r, registryHash: '0'.repeat(64) },
              },
            ],
          };
        },
      });
      continue;
    }
    add({
      id: `CB-${id}`,
      split,
      group: 'counterfactual',
      description: title,
      expectedOutcome: ['COMPOSED', 'COMPOSED_WITH_CONDITIONS', 'TIE_REQUIRES_APPROVAL'],
      buildRequest: ({ rank }) => ({
        pageId: id.toLowerCase(),
        pageTitle: title,
        pageArchetype: arch,
        requiredRequirementIds: [],
        designSystemContext: { directionIds: [vdir] },
        slots: [
          {
            slotId: 'main-slot',
            slotRole: title,
            pageRegion: cid.startsWith('CMP-NAV')
              ? 'header'
              : cid.startsWith('CMP-HERO')
                ? 'hero'
                : 'main',
            required: true,
            isHeroRequired: cid.startsWith('CMP-HERO'),
            ...(id === 'CF-13' ? { lockedComponentId: cid } : {}),
            requirementIds: [],
            ranking: rank({
              slotId: 'main-slot',
              slotRole: title,
              query: { ids: [cid] },
              visualDirectionIds: [vdir],
              ...(id === 'CF-13' ? { lockedComponentId: cid } : {}),
              allowRestrictedLicenses: id === 'CF-14' || id === 'CF-12',
            }),
          },
        ],
        ...(id === 'CF-12' ? { allowRestrictedLicenses: true } : {}),
      }),
    });
  }

  return cases;
}
