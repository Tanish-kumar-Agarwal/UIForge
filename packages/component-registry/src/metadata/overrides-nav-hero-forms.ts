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

};
