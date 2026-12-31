import type { ComponentMetadataOverride } from './overrides-types.js';
import { cst, cx, ex, p } from './overrides-types.js';

export const OVERRIDES_NAV_HERO_FORMS: Readonly<Record<string, ComponentMetadataOverride>> = {
  // ---- NAVIGATION (8) ----
  'CMP-NAV-HEADER-BAR': {
    functionalSynonyms: [
      'top navigation bar',
      'global header',
      'site navbar',
      'primary navigation',
    ],
    deprecatedNames: ['nav-strip'],
    visualCharacteristics: ['structured', 'restrained', 'minimal'],
    serverClientSuitability: 'HYBRID',
    props: [
      p('brand', 'Slot<BrandLink>', true, 'Logo or wordmark link pointing to home route.', {
        a11y: 'Include readable home link text or alt.',
      }),
      p(
        'links',
        'ReadonlyArray<{ label: string; href: string; current?: boolean }>',
        true,
        'Top-level destination links (recommended 2–7 items).',
        { constraints: ['max 7 ungrouped links'] },
      ),
      p('sticky', 'boolean', false, 'Pins header to viewport top with scroll-padding-top.', {
        defaultValue: 'false',
        allowedValues: ['true', 'false'],
      }),
      p(
        'onMobileMenuToggle',
        '(open: boolean) => void',
        false,
        'Callback triggered when narrow-viewport menu toggles.',
        {
          controlMode: 'CONTROLLED',
          eventSemantics: 'Fires on menu button click or Escape dismissal.',
        },
      ),
    ],
    variantDimensions: {
      visual: ['standard', 'minimal'],
      size: ['compact', 'default'],
      layout: ['single-row', 'sticky'],
      interaction: ['static-links', 'mobile-drawer-trigger'],
      state: ['default', 'active-route', 'mobile-collapsed'],
      incompatibleCombinations: [
        'sticky without CSS scroll-padding-top obscures focused anchors (SC 2.4.11).',
      ],
    },
    responsive: {
      reflowStrategy: 'COLLAPSE_TO_DRAWER',
      narrowContainerAdaptation:
        'Collapses secondary links into mobile menu trigger before horizontal overflow.',
      mobileBehavior: 'Shows brand mark, optional primary action, and accessible drawer toggle.',
      overflowStrategy: 'Never clip or wrap top-level links into ragged multi-line rows on mobile.',
      touchFriendly: true,
      pointerAssumptions: 'ANY',
      longContentHandling:
        'Truncate long account/workspace names inside utility slot with full accessible name.',
    },
    a11yCapabilities: [
      'keyboard-operable',
      'landmark-navigation',
      'accessible-naming',
      'skip-link-pairing',
      'touch-friendly-target',
      'reduced-motion-safe',
    ],
    complexityDims: cx('MEDIUM', 'MEDIUM', 'LOW', 'LOW', 'LOW', 'MEDIUM', 'HIGH'),
    complexityRationale:
      'Sticky focus obstruction (SC 2.4.11), skip-link pairing, and responsive drawer transition drive medium-high responsive and a11y care.',
    usageExample: ex(
      'SaaS application top bar with mobile collapse',
      'Provide persistent top-level wayfinding across Docs, Pricing, and Dashboard routes.',
      '5 top-level links, brand link, and primary Sign In action.',
      { sticky: true, linkCount: 5, hasMobileDrawer: true },
      'Exposes aria-current="page" on active route and collapses cleanly into drawer under breakpoint.',
      {
        parentComposition: 'AppShell <header>',
        tokens: [
          'semantic.surface.canvas',
          'semantic.foreground.primary',
          'semantic.layout.target-min',
        ],
        antiUse:
          'Avoid stuffing >7 ungrouped links or hiding checkout exit controls behind sticky bars.',
      },
    ),
    compatibilityConstraints: [
      cst(
        'CMP-CST-NAV-SKIP',
        'ACCESSIBILITY',
        'PREFERENCE',
        'Multi-link global header',
        'Pair with a skip-to-main-content link as first focusable element.',
      ),
    ],
  },
  'CMP-NAV-SIDEBAR': {
    functionalSynonyms: [
      'vertical navigation',
      'docs navigation',
      'documentation rail',
      'left sidebar',
      'app rail',
    ],
    visualCharacteristics: ['structured', 'restrained', 'high-density'],
    serverClientSuitability: 'HYBRID',
    props: [
      p(
        'groups',
        'ReadonlyArray<{ heading: string; items: NavItem[] }>',
        true,
        'Grouped vertical destination lists with section labels.',
      ),
      p(
        'collapsed',
        'boolean',
        false,
        'Collapses rail to icon-only mode with accessible tooltips.',
        { defaultValue: 'false', allowedValues: ['true', 'false'], controlMode: 'DUAL' },
      ),
      p(
        'onCollapsedChange',
        '(next: boolean) => void',
        false,
        'Fires when user toggles rail width.',
        { controlMode: 'CONTROLLED' },
      ),
      p(
        'resizable',
        'boolean',
        false,
        'Allows optional split-pane drag resizing with keyboard step fallback.',
        { defaultValue: 'false', allowedValues: ['true', 'false'] },
      ),
    ],
    variantDimensions: {
      visual: ['default', 'bordered'],
      density: ['compact', 'comfortable'],
      layout: ['expanded', 'collapsible', 'resizable'],
      state: ['expanded', 'collapsed', 'active-route', 'mobile-drawer'],
      incompatibleCombinations: [
        'Icon-only collapsed rail without tooltip or aria-label hides navigation meaning.',
      ],
    },
    responsive: {
      reflowStrategy: 'COLLAPSE_TO_DRAWER',
      narrowContainerAdaptation:
        'Moves off-canvas behind explicit menu button so main content stays readable.',
      mobileBehavior: 'Opens as inert-guarded modal drawer with Escape close and focus return.',
      overflowStrategy: 'Vertical scroll within sidebar independent of main document scroll.',
    },
    a11yCapabilities: [
      'keyboard-operable',
      'landmark-navigation',
      'accessible-naming',
      'focus-restoration',
      'reduced-motion-safe',
      'touch-friendly-target',
    ],
    complexityDims: cx('MEDIUM', 'MEDIUM', 'MEDIUM', 'LOW', 'MEDIUM', 'MEDIUM', 'HIGH'),
    complexityRationale:
      'Hierarchical grouping, off-screen focus exclusion, and optional icon-rail tooltip pairing elevate layout and a11y demands.',
    usageExample: ex(
      'Developer documentation navigation rail',
      'Organize Guides, Reference, and API sections in a technical documentation portal.',
      '4 labeled groups with 3–6 nested links per group and active route marker.',
      { collapsed: false, groupCount: 4, resizable: false },
      'Highlights active doc route via aria-current="page" and shifts to drawer on narrow viewports.',
      {
        parentComposition: 'DocsLayout / DashboardShell',
        antiUse: 'Do not use a persistent sidebar for a simple 3-page marketing site.',
      },
    ),
  },
  'CMP-NAV-BREADCRUMBS': {
    functionalSynonyms: ['breadcrumb trail', 'location path', 'ancestor links', 'hierarchy trail'],
    visualCharacteristics: ['minimal', 'restrained', 'flat'],
    serverClientSuitability: 'SERVER_SAFE',
    props: [
      p(
        'items',
        'ReadonlyArray<{ label: string; href?: string }>',
        true,
        'Ordered ancestor trail ending in current page item.',
      ),
      p('separator', 'string', false, 'Visual separator glyph hidden from assistive tech.', {
        defaultValue: '/',
        a11y: 'Render separator aria-hidden="true".',
      }),
    ],
    variantDimensions: {
      visual: ['slash', 'chevron'],
      size: ['small', 'default'],
      layout: ['inline', 'truncated-middle'],
      state: ['default', 'overflow-collapsed'],
      incompatibleCombinations: [
        'Omitting aria-current="page" on the trailing item breaks screen-reader context.',
      ],
    },
    responsive: {
      reflowStrategy: 'WRAP',
      narrowContainerAdaptation:
        'Shows back-to-parent link or collapses middle ancestors behind an ellipsis menu.',
      overflowStrategy: 'Never push document width past 320px.',
    },
    a11yCapabilities: ['keyboard-operable', 'landmark-navigation', 'accessible-naming'],
    complexityDims: cx('LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'MEDIUM'),
    complexityRationale:
      'Simple semantic ordered list inside <nav>; middle truncation is the main responsive concern.',
    usageExample: ex(
      'Ecommerce category breadcrumb',
      'Let shoppers jump back from a product detail page to its parent category.',
      'Ordered array Home → Outerwear → Rain Jackets → Current Jacket.',
      { separator: '/', itemCount: 4 },
      'Announces navigation landmark "Breadcrumb" and exposes current item via aria-current="page".',
      { antiUse: 'Never replace primary global navigation with breadcrumbs alone.' },
    ),
  },
  'CMP-NAV-MOBILE-NAV': {
    functionalSynonyms: [
      'mobile menu',
      'hamburger drawer',
      'responsive navigation drawer',
      'touch nav',
    ],
    visualCharacteristics: ['layered', 'structured', 'high-contrast'],
    serverClientSuitability: 'CLIENT_INTERACTIVE',
    props: [
      p('open', 'boolean', true, 'Controls drawer visibility.', {
        controlMode: 'CONTROLLED',
        allowedValues: ['true', 'false'],
      }),
      p(
        'onOpenChange',
        '(open: boolean) => void',
        true,
        'Called on backdrop tap, close button, route change, or Escape.',
        { controlMode: 'CONTROLLED' },
      ),
      p(
        'links',
        'ReadonlyArray<NavGroup>',
        true,
        'Navigation destinations rendered in generous touch targets.',
      ),
    ],
    variantDimensions: {
      layout: ['slide-drawer', 'full-screen-sheet'],
      interaction: ['modal-dismissible'],
      state: ['closed', 'open', 'nested-group-expanded'],
      incompatibleCombinations: [
        'Un-trapped open drawer lets keyboard focus leak behind backdrop.',
      ],
    },
    responsive: {
      reflowStrategy: 'COLLAPSE_TO_DRAWER',
      narrowContainerAdaptation: 'Primary navigation mode below desktop breakpoint.',
      mobileBehavior: '44x44px recommended touch rows with clear close trigger at top.',
      overflowStrategy: 'Internal vertical scroll; locks background scroll safely.',
      touchFriendly: true,
      pointerAssumptions: 'TOUCH_FIRST',
    },
    a11yCapabilities: [
      'keyboard-operable',
      'modal-focus-trap',
      'focus-restoration',
      'accessible-naming',
      'touch-friendly-target',
      'reduced-motion-safe',
      'landmark-navigation',
    ],
    complexityDims: cx('MEDIUM', 'HIGH', 'LOW', 'LOW', 'MEDIUM', 'HIGH', 'HIGH'),
    complexityRationale:
      'Combines modal focus containment, scroll locking, route-change dismissal, and touch ergonomics.',
    usageExample: ex(
      'Mobile app drawer triggered from header bar',
      'Expose primary app destinations comfortably on a 390px phone viewport.',
      'open boolean state bound to header menu button and 6 top-level links.',
      { open: true, layout: 'slide-drawer' },
      'Traps focus while open, closes on Escape, and restores focus to menu button.',
      { antiUse: 'Do not keep off-screen mobile nav items reachable in desktop tab order.' },
    ),
    compatibilityConstraints: [
      cst(
        'CMP-CST-MNAV-CLIENT',
        'SERVER_CLIENT',
        'HARD_INCOMPATIBILITY',
        'Client state required',
        'Interactive drawer open/focus-trap lifecycle requires client JavaScript.',
        { ruleType: 'requires-client-runtime' },
      ),
    ],
  },
  'CMP-NAV-TABS': {
    functionalSynonyms: ['tabbed navigation', 'tab list', 'section tabs', 'panel switcher'],
    visualCharacteristics: ['structured', 'minimal', 'flat'],
    serverClientSuitability: 'HYBRID',
    props: [
      p(
        'items',
        'ReadonlyArray<{ id: string; label: string; panelId: string; disabled?: boolean }>',
        true,
        'Tab headers paired with panel contents.',
      ),
      p('activeId', 'string', false, 'Currently selected tab identifier.', { controlMode: 'DUAL' }),
      p(
        'activationMode',
        "'automatic' | 'manual'",
        false,
        'Switches on arrow focus or explicit Enter/Space.',
        { defaultValue: 'automatic', allowedValues: ['automatic', 'manual'] },
      ),
      p('onValueChange', '(id: string) => void', false, 'Triggered on tab change.', {
        controlMode: 'CONTROLLED',
      }),
    ],
    variantDimensions: {
      visual: ['underline', 'pill', 'contained'],
      size: ['small', 'default'],
      layout: ['horizontal', 'vertical'],
      interaction: ['automatic-activation', 'manual-activation'],
      state: ['default', 'active', 'disabled', 'focus-visible'],
      incompatibleCombinations: [
        'Using role="tablist" for cross-page URL links instead of <nav> confuses screen readers.',
      ],
    },
    responsive: {
      reflowStrategy: 'LOCALIZED_SCROLL_2D',
      narrowContainerAdaptation:
        'Allows horizontal scroll strip with visible fade cue or switches to vertical list.',
      overflowStrategy: 'Never silently hide trailing tabs off-screen without scroll affordance.',
    },
    a11yCapabilities: [
      'keyboard-operable',
      'accessible-naming',
      'non-color-status',
      'reduced-motion-safe',
      'touch-friendly-target',
    ],
    complexityDims: cx('MEDIUM', 'MEDIUM', 'LOW', 'LOW', 'LOW', 'HIGH', 'MEDIUM'),
    complexityRationale:
      'Roving tabindex and Arrow/Home/End APG tab keyboard navigation require careful state coordination.',
    usageExample: ex(
      'Account settings section tabs',
      'Switch between Profile, Security, and Billing panels within one page.',
      '3 tabs with manual activation for panels that fetch async data.',
      { activeId: 'security', activationMode: 'manual' },
      'Arrow keys move focus across tabs; Enter/Space activates selected panel.',
      {
        antiUse:
          'Use <nav> links instead of ARIA tabs when switching completely separate URL routes.',
      },
    ),
  },
  'CMP-NAV-PAGINATION': {
    functionalSynonyms: ['page controls', 'pager', 'page switcher', 'table pagination'],
    visualCharacteristics: ['minimal', 'restrained', 'structured'],
    serverClientSuitability: 'HYBRID',
    props: [
      p('currentPage', 'number', true, '1-indexed active page number.', {
        constraints: ['integer >= 1'],
      }),
      p('totalPages', 'number', true, 'Total available pages derived from real dataset count.', {
        constraints: ['integer >= 1'],
      }),
      p(
        'onPageChange',
        '(page: number) => void',
        false,
        'Callback for button-based client pagination.',
        { controlMode: 'CONTROLLED' },
      ),
      p(
        'buildHref',
        '(page: number) => string',
        false,
        'URL builder for crawlable link-based pagination.',
      ),
    ],
    variantDimensions: {
      visual: ['compact', 'numbered'],
      size: ['small', 'default'],
      layout: ['centered', 'split-summary'],
      state: ['first-page', 'middle-page', 'last-page'],
      incompatibleCombinations: [
        'Fabricating totalPages or silently clamping out-of-range page numbers misleads users.',
      ],
    },
    responsive: {
      reflowStrategy: 'WRAP',
      narrowContainerAdaptation:
        'Collapses numeric sequence to Previous / "Page X of Y" / Next on narrow screens.',
      overflowStrategy: 'Wraps summary text cleanly below controls.',
    },
    a11yCapabilities: [
      'keyboard-operable',
      'landmark-navigation',
      'accessible-naming',
      'touch-friendly-target',
    ],
    complexityDims: cx('LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'MEDIUM'),
    complexityRationale:
      'Minimal state surface; ellipsis range math and mobile condensation are straightforward.',
    usageExample: ex(
      'Catalog pagination footer',
      'Navigate a 12-page ecommerce search result set with real URL query params.',
      'currentPage=3, totalPages=12, buildHref returning ?page=N.',
      { currentPage: 3, totalPages: 12 },
      'Marks page 3 with aria-current="page" and disables Previous only on page 1.',
      {
        antiUse:
          'Avoid replacing pagination with infinite scroll when footer links must remain reachable.',
      },
    ),
  },
  'CMP-NAV-COMMAND-INTERFACE': {
    functionalSynonyms: [
      'command palette',
      'cmd-k launcher',
      'quick switcher',
      'keyboard launcher',
      'spotlight search',
    ],
    visualCharacteristics: ['layered', 'high-density', 'restrained'],
    serverClientSuitability: 'CLIENT_INTERACTIVE',
    props: [
      p('open', 'boolean', true, 'Controls modal command palette visibility.', {
        controlMode: 'CONTROLLED',
        allowedValues: ['true', 'false'],
      }),
      p(
        'commands',
        'ReadonlyArray<{ id: string; label: string; group: string; shortcut?: string }>',
        true,
        'Searchable action and destination catalog.',
      ),
      p(
        'onSelect',
        '(commandId: string) => void',
        true,
        'Executes selected command and closes palette.',
        { controlMode: 'CONTROLLED' },
      ),
      p('query', 'string', false, 'Controlled filter input text.', { controlMode: 'DUAL' }),
    ],
    variantDimensions: {
      visual: ['default', 'compact'],
      layout: ['modal-centered'],
      interaction: ['combobox-listbox', 'grouped-shortcuts'],
      state: ['closed', 'open', 'filtering', 'empty-no-match', 'keyboard-highlighted'],
      incompatibleCombinations: [
        'Shortcut-only access without visible button breaks touch and discoverability.',
      ],
    },
    responsive: {
      reflowStrategy: 'STACK',
      narrowContainerAdaptation:
        'Expands to near full-width sheet pinned near top above mobile virtual keyboard.',
      mobileBehavior:
        'Remains triggerable via visible Search button; avoids desktop-only Cmd+K requirement.',
      overflowStrategy: 'Scrollable result listbox bounded to safe viewport height.',
    },
    a11yCapabilities: [
      'keyboard-operable',
      'modal-focus-trap',
      'focus-restoration',
      'accessible-naming',
      'live-region',
      'reduced-motion-safe',
    ],
    complexityDims: cx('HIGH', 'VERY_HIGH', 'MEDIUM', 'MEDIUM', 'HIGH', 'VERY_HIGH', 'HIGH'),
    complexityRationale:
      'Combines modal dialog, ARIA combobox/activedescendant listbox, live match announcements, shortcut conflicts, and keyboard-aware mobile layout.',
    usageExample: ex(
      'Documentation & workspace quick launcher',
      'Allow keyboard-proficient users to jump to any page or run actions rapidly.',
      'Grouped commands across Navigation and Actions with visible search trigger.',
      { open: true, commandCount: 24, hasVisibleTrigger: true },
      'Filters deterministically, announces result count politely, and restores focus on close.',
      {
        antiUse:
          'Never treat a command palette as the sole navigation mechanism for new or touch users.',
      },
    ),
    compatibilityConstraints: [
      cst(
        'CMP-CST-CMD-CLIENT',
        'SERVER_CLIENT',
        'HARD_INCOMPATIBILITY',
        'Client runtime required',
        'Requires interactive combobox filtering, keybindings, and focus management.',
        { ruleType: 'requires-client-runtime' },
      ),
    ],
  },
  'CMP-NAV-MULTI-LEVEL': {
    functionalSynonyms: ['mega menu', 'dropdown navigation', 'multi-tier nav', 'nested site menu'],
    visualCharacteristics: ['structured', 'layered', 'spacious'],
    serverClientSuitability: 'HYBRID',
    props: [
      p(
        'sections',
        'ReadonlyArray<{ label: string; href?: string; children: NavGroup[] }>',
        true,
        'Top-level categories and nested destination columns.',
      ),
      p('openSectionId', 'string | null', false, 'Currently expanded submenu identifier.', {
        controlMode: 'DUAL',
      }),
    ],
    variantDimensions: {
      layout: ['mega-panel', 'nested-disclosure'],
      interaction: ['click-disclosure', 'hover-plus-click'],
      state: ['collapsed', 'expanded', 'keyboard-navigating'],
      incompatibleCombinations: [
        'Hover-only triggers without click/Enter support violate WCAG 2.2 SC 2.1.1.',
      ],
    },
    responsive: {
      reflowStrategy: 'COLLAPSE_TO_DRAWER',
      narrowContainerAdaptation:
        'Replaces multi-column panel with single-column nested accordion inside mobile drawer.',
      overflowStrategy: 'Collision-clamps panel width inside viewport bounds.',
    },
    a11yCapabilities: [
      'keyboard-operable',
      'landmark-navigation',
      'accessible-naming',
      'focus-restoration',
      'reduced-motion-safe',
      'touch-friendly-target',
    ],
    complexityDims: cx('HIGH', 'HIGH', 'MEDIUM', 'LOW', 'MEDIUM', 'HIGH', 'HIGH'),
    complexityRationale:
      'Submenu disclosure state, Escape focus return, hover grace timing, and mobile accordion reflow compound complexity.',
    usageExample: ex(
      'Enterprise product category mega-menu',
      'Organize 18 product and solution pages under 3 scannable columns.',
      '3 top-level disclosure triggers containing grouped links with short descriptions.',
      { sectionCount: 3, layout: 'mega-panel' },
      'Opens on click/Enter/Space, closes on Escape returning focus to trigger, and collapses cleanly on mobile.',
      { antiUse: 'Avoid using application role="menu" for ordinary website navigation links.' },
    ),
  },

  // ---- HERO (8) ----
  'CMP-HERO-PRODUCT': {
    functionalSynonyms: ['product showcase hero', 'software hero', 'app landing banner'],
    visualCharacteristics: ['structured', 'spacious', 'high-contrast'],
    serverClientSuitability: 'SERVER_SAFE',
    props: [
      p('headline', 'string', true, 'Concise primary H1 value proposition.'),
      p('summary', 'string', true, 'Supporting explanation of product outcome.'),
      p(
        'primaryAction',
        '{ label: string; href: string }',
        true,
        'Main navigation or onboarding CTA.',
      ),
      p(
        'media',
        '{ src: string; alt: string; width: number; height: number }',
        false,
        'Authentic product preview with intrinsic dimensions.',
      ),
    ],
    variantDimensions: {
      visual: ['surface-canvas', 'subtle-bordered'],
      layout: ['stacked-media', 'media-below'],
      state: ['default', 'no-media'],
      incompatibleCombinations: [
        'Omitting intrinsic width/height on hero media risks CLS layout shifts.',
      ],
    },
    responsive: {
      reflowStrategy: 'STACK',
      narrowContainerAdaptation:
        'Stacks headline, CTA, and scaled media vertically with readable line lengths.',
      overflowStrategy: 'Intrinsic aspect ratio box prevents cropping distortion.',
    },
    a11yCapabilities: [
      'accessible-naming',
      'text-alternative',
      'reduced-motion-safe',
      'touch-friendly-target',
    ],
    complexityDims: cx('LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'MEDIUM'),
    complexityRationale:
      'Static composition with heading hierarchy, media aspect-ratio discipline, and clear focus order.',
    usageExample: ex(
      'B2B SaaS product landing hero',
      'Introduce a design-system analyzer with an authentic preview frame.',
      'H1, 2-line summary, primary Docs link, and verified screenshot asset.',
      { hasMedia: true, layout: 'stacked-media' },
      'Renders H1 cleanly above fold with zero layout shift and high contrast.',
      {
        antiUse: 'Never fabricate dashboard metrics or fake customer counts inside preview media.',
      },
    ),
  },
  'CMP-HERO-EDITORIAL': {
    functionalSynonyms: [
      'editorial opening',
      'magazine hero',
      'article lead',
      'typography-led hero',
    ],
    visualCharacteristics: ['editorial', 'spacious', 'restrained'],
    serverClientSuitability: 'SERVER_SAFE',
    props: [
      p(
        'kicker',
        'string',
        false,
        'Short section label above headline (never styled as competing H1).',
      ),
      p(
        'headline',
        'string',
        true,
        'Expressive typographic H1 headline sized via Phase 09 display token.',
      ),
      p(
        'standfirst',
        'string',
        true,
        'Measured introductory paragraph capped at optimal reading measure.',
      ),
      p(
        'byline',
        '{ author: string; publishedAt: string }',
        false,
        'Authentic author/date metadata when applicable.',
      ),
    ],
    variantDimensions: {
      visual: ['typographic', 'ruled-editorial'],
      layout: ['single-column-measure', 'asymmetric-lead'],
      state: ['default'],
      incompatibleCombinations: ['Unbounded full-width standfirst exceeds 75ch reading measure.'],
    },
    responsive: {
      reflowStrategy: 'FLUID_SCALE',
      narrowContainerAdaptation:
        'Scales display type smoothly via Phase 09 clamp() tokens without overflow.',
      overflowStrategy: 'Breaks long display words gracefully without clipping.',
    },
    a11yCapabilities: ['accessible-naming', 'text-alternative', 'reduced-motion-safe'],
    complexityDims: cx('LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'LOW'),
    complexityRationale: 'Pure typographic hierarchy with restrained static layout.',
    usageExample: ex(
      'Publication feature essay opener',
      'Frame a long-form engineering essay with generous vertical rhythm.',
      'Kicker, H1 display title, 60ch standfirst, and ISO publish date.',
      { layout: 'single-column-measure' },
      'Establishes unmistakable hierarchy without distracting badges or motion.',
      {
        antiUse:
          'Avoid cramming multi-field signup forms or urgent banners into an editorial lead.',
      },
    ),
  },
  'CMP-HERO-SPLIT': {
    functionalSynonyms: ['two-column hero', 'split screen hero', 'asymmetric hero'],
    visualCharacteristics: ['structured', 'asymmetric', 'spacious'],
    serverClientSuitability: 'SERVER_SAFE',
    props: [
      p('headline', 'string', true, 'Primary H1 positioned in text column.'),
      p('body', 'string', true, 'Short contextual supporting copy.'),
      p(
        'mediaSlot',
        'Slot<Media>',
        true,
        'Right/start-opposite visual or interactive preview slot.',
      ),
      p(
        'reverseOnDesktop',
        'boolean',
        false,
        'Swaps visual/text column order on wide viewports only.',
        { defaultValue: 'false', allowedValues: ['true', 'false'] },
      ),
    ],
    variantDimensions: {
      layout: ['text-left-media-right', 'media-left-text-right'],
      density: ['balanced', 'media-dominant'],
      state: ['default'],
      incompatibleCombinations: [
        'CSS visual reordering that breaks DOM reading sequence confuses keyboard users.',
      ],
    },
    responsive: {
      reflowStrategy: 'STACK',
      narrowContainerAdaptation:
        'Stacks text and primary action first above media on narrow viewports.',
      overflowStrategy: 'Fluid columns with minmax(0, 1fr) prevent horizontal blowouts.',
      rtlSupport: 'DESIGNED_LOGICAL_PROPERTIES',
    },
    a11yCapabilities: ['accessible-naming', 'text-alternative', 'reduced-motion-safe'],
    complexityDims: cx('LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'MEDIUM'),
    complexityRationale: 'Two-column logical grid with clean mobile stacking.',
    usageExample: ex(
      'Balanced product-and-image opening section',
      'Pair a concise headline and action with a product photograph on desktop.',
      'Headline, 2-sentence copy, CTA, and 4:3 image.',
      { layout: 'text-left-media-right', reverseOnDesktop: false },
      'Keeps DOM order aligned with logical reading direction on LTR and RTL.',
      { antiUse: 'Do not place critical text inside unannotated raster images in the media pane.' },
    ),
  },
  'CMP-HERO-MEDIA-LED': {
    functionalSynonyms: ['image hero', 'full-bleed banner', 'visual showcase hero'],
    visualCharacteristics: ['expressive', 'spacious', 'high-contrast'],
    serverClientSuitability: 'HYBRID',
    props: [
      p(
        'headline',
        'string',
        true,
        'Primary H1 rendered with guaranteed contrast scrim over media.',
      ),
      p('mediaUrl', 'string', true, 'Authorized image or optional muted poster-backed video.'),
      p(
        'mediaAlt',
        'string',
        true,
        'Descriptive alternative text or empty string if purely decorative.',
      ),
      p(
        'scrimOpacity',
        'string',
        false,
        'Semantic overlay token ensuring >= 4.5:1 foreground contrast.',
        { defaultValue: 'high' },
      ),
    ],
    variantDimensions: {
      visual: ['scrim-overlay', 'framed-bleed'],
      theme: ['dark-scrim', 'light-scrim'],
      state: ['static-image', 'paused-video'],
      incompatibleCombinations: [
        'Foreground text over raw un-scrimmed photography frequently fails WCAG 1.4.3 contrast.',
      ],
    },
    responsive: {
      reflowStrategy: 'FLUID_SCALE',
      narrowContainerAdaptation:
        'Re-crops focal subject cleanly via object-position without burying headline.',
      overflowStrategy: 'Clipped strictly within bounded hero container.',
    },
    a11yCapabilities: ['accessible-naming', 'text-alternative', 'reduced-motion-safe'],
    complexityDims: cx('LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'MEDIUM', 'MEDIUM'),
    complexityRationale:
      'Requires contrast scrim discipline and reduced-motion pause guard for optional motion media.',
    usageExample: ex(
      'Architectural brand media hero',
      'Lead a flagship campaign page with high-resolution authorized photography.',
      'Authorized photo, high-contrast scrim, H1 headline, and calm CTA.',
      { scrimOpacity: 'high', layout: 'framed-bleed' },
      'Maintains legible text under all viewport crops and swaps video for poster when reduced motion is active.',
      { antiUse: 'Never auto-play audio or hide pause controls on looping motion backgrounds.' },
    ),
    compatibilityConstraints: [
      cst(
        'CMP-CST-HERO-NOMOT',
        'MOTION',
        'PREFERENCE',
        'Optional video/parallax media',
        'Must fall back to static poster when prefers-reduced-motion: reduce is active.',
        { ruleType: 'requires-motion-alternative' },
      ),
    ],
  },
  'CMP-HERO-CONVERSION': {
    functionalSynonyms: ['cta hero', 'lead capture hero', 'marketing conversion banner'],
    visualCharacteristics: ['high-contrast', 'structured', 'expressive'],
    serverClientSuitability: 'HYBRID',
    props: [
      p('headline', 'string', true, 'Benefit-driven H1 headline without unverified hype.'),
      p(
        'primaryCta',
        '{ label: string; href: string }',
        true,
        'Single unmistakable primary conversion action.',
      ),
      p(
        'secondaryCta',
        '{ label: string; href: string }',
        false,
        'Optional low-emphasis alternative action.',
      ),
      p(
        'proofNote',
        'string',
        false,
        'Optional authentic trust cue backed by verifiable source data.',
      ),
    ],
    variantDimensions: {
      visual: ['centered', 'left-aligned'],
      density: ['focused', 'with-secondary-cta'],
      state: ['default'],
      incompatibleCombinations: [
        'Multiple equally prominent primary CTAs dilute conversion hierarchy.',
      ],
    },
    responsive: {
      reflowStrategy: 'STACK',
      narrowContainerAdaptation:
        'Stacks CTA buttons full-width below headline on small mobile viewports.',
      overflowStrategy: 'Keeps generous spacing around buttons to prevent mis-taps.',
    },
    a11yCapabilities: [
      'accessible-naming',
      'keyboard-operable',
      'touch-friendly-target',
      'reduced-motion-safe',
    ],
    complexityDims: cx('LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'LOW'),
    complexityRationale: 'Focused action-led hero composition without complex client state.',
    usageExample: ex(
      'Focused waitlist / trial conversion hero',
      'Direct visitors toward one unambiguous signup action.',
      'H1 headline, concise qualifier, 1 primary button, and 1 secondary docs link.',
      { layout: 'left-aligned', hasSecondaryCta: true },
      'Clear visual hierarchy directs focus immediately to primary CTA with >= 4.5:1 contrast.',
      {
        antiUse:
          'Never add fake countdown timers, fabricated scarcity, or dark-pattern pre-checked consents.',
      },
    ),
  },
  'CMP-HERO-MINIMAL': {
    functionalSynonyms: [
      'simple hero',
      'restrained header',
      'text-only hero',
      'utility page intro',
    ],
    visualCharacteristics: ['minimal', 'restrained', 'flat'],
    serverClientSuitability: 'SERVER_SAFE',
    props: [
      p('title', 'string', true, 'Short primary page title (H1).'),
      p('subtitle', 'string', false, 'Optional single-sentence descriptor.'),
    ],
    variantDimensions: {
      visual: ['plain', 'bottom-rule'],
      size: ['compact', 'standard'],
      state: ['default'],
      incompatibleCombinations: [
        'Attaching heavy background media contradicts minimal utility framing.',
      ],
    },
    responsive: {
      reflowStrategy: 'STATIC_FLOW',
      narrowContainerAdaptation:
        'Scales vertical padding compactly so page body remains immediately visible.',
      overflowStrategy: 'Standard document flow.',
    },
    a11yCapabilities: ['accessible-naming', 'reduced-motion-safe'],
    complexityDims: cx('LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'LOW'),
    complexityRationale: 'Smallest possible semantic page opener with zero runtime dependencies.',
    usageExample: ex(
      'Documentation or policy page header',
      'Introduce a technical guide cleanly without pushing content below fold.',
      'Title "API Reference" and 1-sentence scope summary.',
      { size: 'compact', visual: 'bottom-rule' },
      'Delivers clean scannable H1 with maximum content-above-fold ratio.',
      { antiUse: 'Do not use when opening a visual showcase that requires imagery context.' },
    ),
  },
  'CMP-HERO-PORTFOLIO': {
    functionalSynonyms: ['creative intro', 'studio hero', 'personal portfolio banner'],
    visualCharacteristics: ['asymmetric', 'expressive', 'editorial'],
    serverClientSuitability: 'SERVER_SAFE',
    props: [
      p('name', 'string', true, 'Creator or studio name (H1).'),
      p('statement', 'string', true, 'Short positioning statement describing craft and focus.'),
      p(
        'featuredWork',
        'ReadonlyArray<{ title: string; href: string }>',
        false,
        'Optional direct jumps to selected works.',
      ),
    ],
    variantDimensions: {
      visual: ['editorial-name', 'grid-index'],
      layout: ['asymmetric', 'full-width-type'],
      state: ['default'],
      incompatibleCombinations: [
        'Decorative oversized typography with low contrast impairs legibility.',
      ],
    },
    responsive: {
      reflowStrategy: 'FLUID_SCALE',
      narrowContainerAdaptation: 'Fluid type scaling prevents horizontal clipping at 320px.',
      overflowStrategy: 'Balanced whitespace adapts via section-gap tokens.',
    },
    a11yCapabilities: ['accessible-naming', 'text-alternative', 'reduced-motion-safe'],
    complexityDims: cx('LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'MEDIUM'),
    complexityRationale:
      'Creative asymmetric grid requires careful narrow-viewport reflow and fluid display scale.',
    usageExample: ex(
      'Independent designer studio opener',
      'Frame identity and direct links to 3 featured case studies.',
      'Studio name, concise 2-line statement, and 3 case-study anchor links.',
      { layout: 'asymmetric' },
      'Balances expressive typographic scale with predictable keyboard traversal.',
      { antiUse: 'Avoid cursor-hijacking or unreadable low-contrast kinetic text intros.' },
    ),
  },
  'CMP-HERO-ANNOUNCEMENT': {
    functionalSynonyms: ['launch banner', 'release hero', 'feature announcement header'],
    visualCharacteristics: ['restrained', 'structured', 'high-contrast'],
    serverClientSuitability: 'SERVER_SAFE',
    props: [
      p('eyebrow', 'string', true, 'Short factual release tag (e.g. version or date).'),
      p('headline', 'string', true, 'Factual announcement H1.'),
      p('summary', 'string', true, 'Concise summary of what actually changed or launched.'),
      p('releaseHref', 'string', false, 'Optional link to full changelog or release notes.'),
    ],
    variantDimensions: {
      visual: ['subtle-band', 'framed-notice'],
      size: ['compact', 'standard'],
      state: ['default'],
      incompatibleCombinations: [
        'Presenting routine minor patches as full-page disruptive launch banners fatigues users.',
      ],
    },
    responsive: {
      reflowStrategy: 'STACK',
      narrowContainerAdaptation: 'Wraps eyebrow badge and release CTA cleanly into vertical stack.',
      overflowStrategy: 'Zero fixed height constraints preventing text wrap.',
    },
    a11yCapabilities: ['accessible-naming', 'non-color-status', 'reduced-motion-safe'],
    complexityDims: cx('LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'LOW'),
    complexityRationale:
      'Static informational hero with factual metadata and optional changelog link.',
    usageExample: ex(
      'Product release announcement page header',
      'Announce a verified v2.4 release with direct link to changelog notes.',
      'Version tag "v2.4", H1 release headline, summary, and changelog link.',
      { visual: 'framed-notice' },
      'Communicates factual change clearly without flashing pills or fake urgency.',
      { antiUse: 'Never claim unverified release dates, metrics, or availability.' },
    ),
  },

  // ---- FORMS (7) ----
  'CMP-FORM-FIELD-CONTROL': {
    functionalSynonyms: ['form input', 'text field', 'labeled input', 'input control'],
    visualCharacteristics: ['structured', 'minimal', 'restrained'],
    serverClientSuitability: 'HYBRID',
    props: [
      p('id', 'string', true, 'Stable unique DOM ID linking label, help text, and error.'),
      p('name', 'string', true, 'Form submission field name.'),
      p('label', 'string', true, 'Visible persistent field label (never placeholder-only).', {
        a11y: 'Programmatically associated via htmlFor/for.',
      }),
      p(
        'type',
        'string',
        false,
        'Native HTML input type (text, email, password, number, tel, url).',
        {
          defaultValue: 'text',
          allowedValues: ['text', 'email', 'password', 'number', 'tel', 'url', 'search'],
        },
      ),
      p('value', 'string', false, 'Current field value.', { controlMode: 'DUAL' }),
      p('error', 'string', false, 'Visible inline error message paired with aria-invalid.', {
        a11y: 'Linked via aria-describedby.',
      }),
      p(
        'required',
        'boolean',
        false,
        'Marks mandatory field with visible indicator and attribute.',
        { defaultValue: 'false', allowedValues: ['true', 'false'] },
      ),
    ],
    variantDimensions: {
      visual: ['default', 'error', 'read-only'],
      size: ['small', 'default', 'large'],
      state: ['default', 'focus', 'invalid', 'disabled', 'read-only'],
      incompatibleCombinations: [
        'Placeholder text alone without a persistent <label> fails WCAG SC 3.3.2.',
      ],
    },
    responsive: {
      reflowStrategy: 'FLUID_SCALE',
      narrowContainerAdaptation:
        'Expands to 100% container width with 16px+ mobile font size preventing zoom glitches.',
      overflowStrategy: 'Wraps long error text cleanly below input.',
    },
    a11yCapabilities: [
      'keyboard-operable',
      'form-error-identification',
      'accessible-naming',
      'non-color-status',
      'touch-friendly-target',
    ],
    complexityDims: cx('LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'MEDIUM', 'LOW'),
    complexityRationale:
      'Simple native input primitive; correct label/description/error association is essential.',
    usageExample: ex(
      'Email input with accessible inline error',
      'Capture a work email address with clear invalid-format feedback.',
      'name="email", type="email", persistent label, and descriptive error string.',
      { id: 'work-email', name: 'email', type: 'email', required: true },
      'Associates label, hint, and error via IDs and marks invalid state non-colorfully.',
      { antiUse: 'Never omit <label> or rely exclusively on red border color for errors.' },
    ),
  },
  'CMP-FORM-FIELD-GROUP': {
    functionalSynonyms: ['fieldset', 'input group', 'related form controls', 'address group'],
    visualCharacteristics: ['structured', 'restrained', 'flat'],
    serverClientSuitability: 'SERVER_SAFE',
    props: [
      p(
        'legend',
        'string',
        true,
        'Concise group heading rendered inside native <fieldset>/<legend>.',
      ),
      p('description', 'string', false, 'Shared group instructions linked via aria-describedby.'),
      p(
        'columns',
        '1 | 2',
        false,
        'Grid column count on wide viewports; always stacks on mobile.',
        { defaultValue: '1', allowedValues: ['1', '2'] },
      ),
    ],
    variantDimensions: {
      layout: ['stacked', 'two-column-responsive'],
      density: ['compact', 'comfortable'],
      state: ['default', 'disabled'],
      incompatibleCombinations: [
        'Visual section heading outside <fieldset> without <legend> breaks group announcement.',
      ],
    },
    responsive: {
      reflowStrategy: 'STACK',
      narrowContainerAdaptation:
        'Always collapses multi-column groups to single column on narrow viewports.',
      overflowStrategy: 'Logical spacing prevents crowded label pairs.',
    },
    a11yCapabilities: ['keyboard-operable', 'accessible-naming', 'form-error-identification'],
    complexityDims: cx('LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'LOW'),
    complexityRationale: 'Native HTML <fieldset> grouping with responsive grid layout.',
    usageExample: ex(
      'Shipping address field group',
      'Group Street, City, Postal Code, and Country fields logically.',
      'legend="Shipping address" wrapping 4 labeled field controls.',
      { legend: 'Shipping address', columns: 2 },
      'Screen readers announce group context before each nested input.',
      { antiUse: 'Avoid grouping unrelated settings into a single oversized fieldset.' },
    ),
  },
  'CMP-FORM-SEARCH': {
    functionalSynonyms: ['search bar', 'search box', 'query input', 'site search'],
    visualCharacteristics: ['minimal', 'structured', 'restrained'],
    serverClientSuitability: 'HYBRID',
    props: [
      p('value', 'string', true, 'Current search query string.', { controlMode: 'DUAL' }),
      p(
        'onSubmit',
        '(query: string) => void',
        true,
        'Executes search on submit button click or Enter key.',
        { controlMode: 'CONTROLLED' },
      ),
      p(
        'placeholder',
        'string',
        false,
        'Short example query hint (never replaces accessible label).',
      ),
      p('clearable', 'boolean', false, 'Shows accessible Clear button when value is non-empty.', {
        defaultValue: 'true',
        allowedValues: ['true', 'false'],
      }),
    ],
    variantDimensions: {
      visual: ['inline', 'header-compact'],
      size: ['small', 'default'],
      state: ['empty', 'typing', 'loading', 'clear-visible'],
      incompatibleCombinations: [
        'Search input with no visible submit trigger or accessible name hurts touch/SR usability.',
      ],
    },
    responsive: {
      reflowStrategy: 'FLUID_SCALE',
      narrowContainerAdaptation:
        'Stretches full width with comfortable clear/submit touch targets.',
      overflowStrategy: 'Truncates long query cleanly inside input box.',
    },
    a11yCapabilities: [
      'keyboard-operable',
      'accessible-naming',
      'landmark-navigation',
      'touch-friendly-target',
      'live-region',
    ],
    complexityDims: cx('LOW', 'MEDIUM', 'LOW', 'LOW', 'LOW', 'MEDIUM', 'LOW'),
    complexityRationale:
      'Straightforward search landmark with optional debounce, clear control, and live match count pairing.',
    usageExample: ex(
      'Catalog search bar with clear control',
      'Let shoppers search a product catalog from desktop or mobile.',
      'role="search" form with labeled input, Submit button, and Clear action.',
      { clearable: true, value: '' },
      'Submits on Enter or button click and returns focus to input after Clear.',
      {
        antiUse:
          'Avoid firing disruptive navigation on every single keystroke without user consent.',
      },
    ),
  },
  'CMP-FORM-FILTERING': {
    functionalSynonyms: ['filter panel', 'faceted filters', 'filter bar', 'dataset filter'],
    visualCharacteristics: ['structured', 'high-density', 'restrained'],
    serverClientSuitability: 'CLIENT_INTERACTIVE',
    props: [
      p(
        'facets',
        'ReadonlyArray<{ key: string; label: string; options: string[] }>',
        true,
        'Available filter dimensions and valid values.',
      ),
      p('activeFilters', 'Record<string, string[]>', true, 'Selected filter values.', {
        controlMode: 'CONTROLLED',
      }),
      p(
        'onChange',
        '(next: Record<string, string[]>) => void',
        true,
        'Updates active filter state.',
        { controlMode: 'CONTROLLED' },
      ),
      p('onReset', '() => void', true, 'Clears all active filters deterministically.'),
    ],
    variantDimensions: {
      layout: ['inline-toolbar', 'sidebar-facets', 'drawer-mobile'],
      density: ['compact', 'comfortable'],
      state: ['no-filters', 'filtered', 'zero-matches'],
      incompatibleCombinations: [
        'Applying hidden filters with no visible active-chip/reset cue traps users in empty views.',
      ],
    },
    responsive: {
      reflowStrategy: 'COLLAPSE_TO_DRAWER',
      narrowContainerAdaptation:
        'Collapses facet sidebar into an explicit "Filters (N)" drawer button on mobile.',
      mobileBehavior: 'Shows applied filter count on trigger and Clear All inside drawer.',
      overflowStrategy: 'Scrollable facet list with sticky Apply/Clear actions.',
    },
    a11yCapabilities: [
      'keyboard-operable',
      'accessible-naming',
      'live-region',
      'non-color-status',
      'touch-friendly-target',
      'focus-restoration',
    ],
    complexityDims: cx('MEDIUM', 'MEDIUM', 'MEDIUM', 'LOW', 'MEDIUM', 'MEDIUM', 'HIGH'),
    complexityRationale:
      'Active filter synchronization, live result announcements, and mobile drawer collapse drive medium-high effort.',
    usageExample: ex(
      'Large dataset toolbar filters',
      'Filter a 5,000-row ledger by Status, Region, and Date range.',
      '3 facet definitions and active filter map with explicit Reset action.',
      { facetCount: 3, layout: 'inline-toolbar' },
      'Announces updated row count politely and lets users inspect or clear each active filter.',
      { antiUse: 'Never auto-reset unrelated user filters silently when toggling one facet.' },
    ),
  },
  'CMP-FORM-MULTI-STEP': {
    functionalSynonyms: ['wizard form', 'stepped form', 'onboarding wizard', 'multi-page form'],
    visualCharacteristics: ['structured', 'spacious', 'restrained'],
    serverClientSuitability: 'CLIENT_INTERACTIVE',
    props: [
      p(
        'steps',
        'ReadonlyArray<{ id: string; title: string; complete: boolean }>',
        true,
        'Ordered step definitions with honest completion status.',
      ),
      p('currentStepIndex', 'number', true, '0-indexed active step.', {
        controlMode: 'CONTROLLED',
        constraints: ['0 <= index < steps.length'],
      }),
      p('onStepChange', '(index: number) => void', true, 'Handles validated Next/Back navigation.'),
      p('allowDraftSave', 'boolean', false, 'Enables preserving partial user entries.', {
        defaultValue: 'false',
        allowedValues: ['true', 'false'],
      }),
    ],
    variantDimensions: {
      layout: ['linear-stepper', 'sidebar-steps'],
      interaction: ['sequential-validated', 'free-jump-after-complete'],
      state: ['step-active', 'step-invalid', 'step-complete', 'submitting'],
      incompatibleCombinations: [
        'Clearing previous step inputs on Back navigation destroys user work.',
      ],
    },
    responsive: {
      reflowStrategy: 'STACK',
      narrowContainerAdaptation:
        'Compresses horizontal step bar to "Step X of N: Title" progress summary on mobile.',
      overflowStrategy: 'Never squeeze 6 full step labels horizontally onto 320px.',
    },
    a11yCapabilities: [
      'keyboard-operable',
      'form-error-identification',
      'accessible-naming',
      'live-region',
      'non-color-status',
      'touch-friendly-target',
    ],
    complexityDims: cx('HIGH', 'HIGH', 'MEDIUM', 'LOW', 'HIGH', 'HIGH', 'HIGH'),
    complexityRationale:
      'Cross-step state persistence, focus transfer to new step heading, error recovery, and mobile progress compression.',
    usageExample: ex(
      'Patient intake multi-step form',
      'Collect contact, insurance, and consent details cleanly in 3 manageable steps.',
      '3 validated steps preserving entered data when navigating Back/Next.',
      { currentStepIndex: 0, stepCount: 3, allowDraftSave: true },
      'Moves focus to active step heading on transition and summarizes validation errors cleanly.',
      { antiUse: 'Do not split a simple 3-field form into a multi-step wizard unnecessarily.' },
    ),
    compatibilityConstraints: [
      cst(
        'CMP-CST-WIZ-CLIENT',
        'SERVER_CLIENT',
        'HARD_INCOMPATIBILITY',
        'Stateful wizard navigation',
        'Step navigation, draft state, and per-step validation require client interactivity (progressive enhancement optional).',
        { ruleType: 'requires-client-runtime' },
      ),
    ],
  },
  'CMP-FORM-SETTINGS': {
    functionalSynonyms: [
      'preferences form',
      'account settings',
      'configuration panel',
      'options form',
    ],
    visualCharacteristics: ['structured', 'restrained', 'spacious'],
    serverClientSuitability: 'HYBRID',
    props: [
      p(
        'sections',
        'ReadonlyArray<{ id: string; title: string; fields: FieldGroup[] }>',
        true,
        'Grouped configuration sections with clear descriptions.',
      ),
      p('dirty', 'boolean', true, 'Tracks unsaved local edits.', {
        controlMode: 'CONTROLLED',
        allowedValues: ['true', 'false'],
      }),
      p(
        'onSave',
        '(values: Record<string, unknown>) => void',
        true,
        'Commits validated section changes.',
      ),
      p('onDiscard', '() => void', true, 'Reverts unsaved edits back to persisted values.'),
    ],
    variantDimensions: {
      layout: ['sectioned-cards', 'divided-rows'],
      interaction: ['explicit-save-bar', 'instant-toggle-feedback'],
      state: ['clean', 'dirty', 'saving', 'saved', 'save-error'],
      incompatibleCombinations: [
        'Instant destructive changes inside settings without confirmation risk accidental loss.',
      ],
    },
    responsive: {
      reflowStrategy: 'STACK',
      narrowContainerAdaptation:
        'Stacks setting description above control column on narrow containers.',
      overflowStrategy: 'Sticky save bar respects mobile safe-area inset and focus visibility.',
    },
    a11yCapabilities: [
      'keyboard-operable',
      'form-error-identification',
      'accessible-naming',
      'live-region',
      'non-color-status',
      'touch-friendly-target',
    ],
    complexityDims: cx('MEDIUM', 'MEDIUM', 'MEDIUM', 'LOW', 'MEDIUM', 'MEDIUM', 'MEDIUM'),
    complexityRationale:
      'Dirty-state tracking, explicit save/discard confirmation, and clear section semantics.',
    usageExample: ex(
      'Workspace notification preferences',
      'Configure email, digest, and alert preferences with explicit Save/Discard bar.',
      '3 grouped preference sections with dirty flag and optimistic/error feedback.',
      { dirty: true, sectionCount: 3 },
      'Surfaces unsaved changes clearly and announces save completion politely.',
      { antiUse: 'Never claim changes persisted before backend confirmation returns.' },
    ),
  },
  'CMP-FORM-SUBMISSION-STATE': {
    functionalSynonyms: ['form feedback', 'validation summary', 'submit banner', 'form status'],
    visualCharacteristics: ['structured', 'high-contrast', 'minimal'],
    serverClientSuitability: 'HYBRID',
    props: [
      p(
        'status',
        "'idle' | 'submitting' | 'succeeded' | 'failed'",
        true,
        'Current submission lifecycle status.',
        { allowedValues: ['idle', 'submitting', 'succeeded', 'failed'], defaultValue: 'idle' },
      ),
      p('summaryMessage', 'string', false, 'Human-readable outcome or error heading.'),
      p(
        'fieldErrors',
        'ReadonlyArray<{ fieldId: string; message: string }>',
        false,
        'Jump links pointing directly to invalid inputs.',
      ),
    ],
    variantDimensions: {
      visual: ['inline-banner', 'error-summary-box'],
      state: ['idle', 'submitting', 'succeeded', 'failed'],
      incompatibleCombinations: [
        'Toast-only form errors that auto-dismiss prevent users from correcting fields.',
      ],
    },
    responsive: {
      reflowStrategy: 'STACK',
      narrowContainerAdaptation: 'Spans full form width with tappable error jump links.',
      overflowStrategy: 'Wraps long server error messages gracefully.',
    },
    a11yCapabilities: [
      'form-error-identification',
      'live-region',
      'non-color-status',
      'focus-restoration',
    ],
    complexityDims: cx('LOW', 'MEDIUM', 'LOW', 'LOW', 'LOW', 'HIGH', 'LOW'),
    complexityRationale:
      'Modest markup; accurate live-region politeness and focus movement on failure require care.',
    usageExample: ex(
      'Accessible form error summary',
      'Surface 3 server-side validation failures above a registration form.',
      'status="failed" with 3 fieldId jump links.',
      { status: 'failed', errorCount: 3 },
      'Focuses summary heading, announces failure cleanly, and lets users jump straight to each field.',
      {
        antiUse: 'Do not suppress backend error reasons behind vague "Something went wrong" text.',
      },
    ),
  },
};
