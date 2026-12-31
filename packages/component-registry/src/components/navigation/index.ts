import type { ComponentDescriptor } from '@uiforge/contracts';
import { TOKEN_PRESETS, defineDescriptor } from '../../shared/catalog-helpers.js';

export const NAVIGATION_COMPONENTS: ReadonlyArray<ComponentDescriptor> = [
  defineDescriptor({
    id: 'CMP-NAV-HEADER-BAR',
    name: 'Header Navigation Bar',
    description:
      'Top-level horizontal navigation landmark housing primary brand identity, top-level destinations, and concise utility actions.',
    primaryCategory: 'navigation',
    secondaryCategories: ['interactive'],
    family: 'global-navigation',
    granularity: 'section',
    semanticPurpose: 'Provides persistent global orientation and top-level route access.',
    problemAddressed: 'Helps users locate primary sections and current route without scrolling.',
    searchTerms: ['header', 'navbar', 'top bar', 'global nav', 'site navigation'],
    aliases: ['navbar', 'topbar', 'app-header'],
    capabilities: [
      'global-wayfinding',
      'active-route-indicator',
      'responsive-collapse',
      'skip-link-pairing',
    ],
    suitableContexts: [
      'Marketing sites',
      'SaaS applications',
      'Documentation portals',
      'Ecommerce storefronts',
    ],
    discouragedContexts: ['Focused single-step checkout flows requiring minimal exit distractions'],
    misuseWarnings: [
      'Overloading the header with >7 ungrouped top-level links degrades scan speed (EVID-HCI-002).',
      'Fixed headers must not obscure keyboard-focused elements (WCAG 2.2 SC 2.4.11).',
    ],
    directionAdaptationNotes:
      'Adapts height, border rule, blur/solid surface, and spacing via navigation tokens.',
    contentSlots: [
      {
        name: 'brand',
        description: 'Brand mark or text link to home.',
        required: true,
        acceptedContent: 'Link wrapping logo/wordmark',
      },
      {
        name: 'primaryLinks',
        description: 'Top-level destination links.',
        required: true,
        acceptedContent: 'Concise 1-2 word links',
        cardinality: '2-7 items',
      },
      {
        name: 'utilities',
        description: 'Optional search trigger, account menu, or primary action.',
        required: false,
        acceptedContent: 'Search/action controls',
      },
    ],
    variants: [
      { id: 'standard', label: 'Standard', purpose: 'Single-row horizontal bar for 3-6 links.' },
      {
        id: 'sticky',
        label: 'Sticky',
        purpose: 'Viewport-pinned header with scroll-margin-top pairing.',
      },
      {
        id: 'minimal',
        label: 'Minimal',
        purpose: 'Reduced link set for focused flows or editorial publications.',
      },
    ],
    interactionComplexity: 'MEDIUM',
    interactionStates: [
      {
        state: 'active-route',
        trigger: 'Current URL matches link',
        visualCue: 'Semantic foreground emphasis + underline or bar',
        ariaOrDomNote: 'aria-current="page"',
      },
      {
        state: 'mobile-collapsed',
        trigger: 'Viewport below nav breakpoint',
        visualCue: 'Transitions to menu trigger button',
        reducedMotionBehavior: 'Instant drawer swap',
      },
    ],
    compositionRelations: [
      {
        targetId: 'CMP-NAV-MOBILE-NAV',
        relation: 'optional-child',
        required: false,
        notes: 'Handles narrow-viewport overflow.',
      },
      {
        targetId: 'CMP-INT-BUTTON',
        relation: 'optional-child',
        required: false,
        notes: 'Optional primary action trigger.',
      },
    ],
    accessibility: {
      nativeElementPreferred: '<header> wrapping <nav aria-label="Primary">',
      landmarkOrRole: 'banner / navigation',
      accessibleNameRequirement: 'Distinct aria-label when multiple <nav> landmarks exist.',
      semanticStructure:
        'Unordered list of anchor elements inside <nav>; pair with skip-to-content link.',
      keyboardInteractions: [
        'Tab traverses links in DOM order',
        'Enter activates link',
        'Escape closes expanded mobile/menu sub-panels',
      ],
      focusBehavior: 'Visible focus-visible ring; sticky header pairs with CSS scroll-padding-top.',
      screenReaderNotes: 'Current page announced via aria-current="page".',
      touchTargetPolicy: 'WCAG 2.2 SC 2.5.8 24x24px AA minimum; 44x44px recommended on mobile.',
      reducedMotionBehavior: 'Disable animated underline slides and header fade transitions.',
      responsiveIntegrity:
        'Must collapse overflow into accessible drawer/menu before horizontal scroll at 320 CSS px.',
      epistemicClassification: 'MIXED',
      normativeStandards: [
        'WCAG 2.2 SC 2.4.1',
        'WCAG 2.2 SC 2.4.7',
        'WCAG 2.2 SC 2.4.11',
        'WCAG 2.2 SC 2.5.8',
      ],
      requiresRuntimeVerification: [
        'Focus obstruction under sticky bar (SC 2.4.11)',
        '320px reflow without overlap (SC 1.4.10)',
      ],
    },
    responsiveBehavior:
      'Collapses secondary links into mobile navigation drawer when inline width cannot hold labels without wrapping.',
    tokenDependencies: TOKEN_PRESETS.navigation,
    evidenceRefs: ['EVID-A11Y-004', 'EVID-HCI-002', 'EVID-LAY-001'],
    antiPatternRefs: ['ANTI-RSP-001', 'ANTI-INT-001'],
    externalReferenceIds: ['OS-A11Y-08', 'OS-ICON-01'],
  }),
  defineDescriptor({
    id: 'CMP-NAV-SIDEBAR',
    name: 'Sidebar Navigation',
    description:
      'Vertical navigation rail organizing deep application hierarchies, grouped sections, documentation trees, and collapsible workspace links.',
    primaryCategory: 'navigation',
    secondaryCategories: ['dashboards'],
    family: 'application-navigation',
    granularity: 'section',
    semanticPurpose:
      'Supports high-count grouped navigation without crowding the horizontal top bar.',
    problemAddressed:
      'Keeps complex multi-section apps and docs scannable and hierarchically structured.',
    searchTerms: ['sidebar', 'side nav', 'rail', 'vertical nav', 'docs nav', 'admin sidebar'],
    aliases: ['sidenav', 'app-rail', 'left-nav'],
    capabilities: [
      'grouped-sections',
      'collapsible-rail',
      'active-route-indicator',
      'deep-hierarchy',
    ],
    suitableContexts: [
      'Admin consoles',
      'Financial dashboards',
      'Developer documentation',
      'Settings portals',
    ],
    discouragedContexts: ['Simple 3-page marketing websites'],
    misuseWarnings: [
      'Icon-only collapsed rails without tooltips or accessible labels hide navigation meaning.',
      'Nesting beyond 3 levels harms discoverability and creates cramped horizontal indentation.',
    ],
    directionAdaptationNotes:
      'Compact row height for data-dense/technical apps; generous spacing for editorial/docs.',
    contentSlots: [
      {
        name: 'header',
        description: 'Optional workspace switcher or product title.',
        required: false,
        acceptedContent: 'Compact heading/switcher',
      },
      {
        name: 'groups',
        description: 'Labeled groups of vertical navigation items.',
        required: true,
        acceptedContent: 'Section headings + link lists',
      },
      {
        name: 'footer',
        description: 'Optional low-priority account/help links.',
        required: false,
        acceptedContent: 'Secondary links',
      },
    ],
    variants: [
      { id: 'expanded', label: 'Expanded', purpose: 'Full text labels with grouped headers.' },
      {
        id: 'collapsible',
        label: 'Collapsible',
        purpose: 'Toggles between full rail and labelled icon rail.',
      },
      {
        id: 'resizable',
        label: 'Resizable',
        purpose: 'Pairs with optional split-panel resize handle.',
      },
    ],
    interactionComplexity: 'MEDIUM',
    interactionStates: [
      {
        state: 'active',
        trigger: 'Current route matches item',
        visualCue: 'Semantic surface highlight + indicator bar',
        ariaOrDomNote: 'aria-current="page"',
      },
      {
        state: 'collapsed',
        trigger: 'User clicks collapse toggle',
        visualCue: 'Narrow icon rail with tooltip labels',
        ariaOrDomNote: 'aria-expanded="false" on toggle',
      },
    ],
    compositionRelations: [
      {
        targetId: 'CMP-NAV-MOBILE-NAV',
        relation: 'optional-child',
        required: false,
        notes: 'Moves into drawer on narrow viewports.',
      },
      {
        targetId: 'CMP-OVRL-TOOLTIP',
        relation: 'optional-child',
        required: false,
        notes: 'Labels icon-only collapsed states.',
      },
    ],
    accessibility: {
      nativeElementPreferred: '<aside> or <nav aria-label="Sidebar">',
      landmarkOrRole: 'navigation',
      accessibleNameRequirement:
        'Distinct aria-label distinguishing sidebar from top header navigation.',
      semanticStructure: 'Grouped lists with heading/aria-labelledby per group.',
      keyboardInteractions: [
        'Tab moves through links and toggles',
        'Enter/Space toggles collapsible groups',
      ],
      focusBehavior:
        'Visible focus ring; keep off-screen collapsed mobile sidebar inert/hidden from tab order.',
      screenReaderNotes:
        'Expose active route with aria-current="page" and group collapse state with aria-expanded.',
      touchTargetPolicy: 'WCAG 2.2 SC 2.5.8 24x24px AA minimum; 36-44px rows recommended.',
      reducedMotionBehavior: 'Disable width slide animation; toggle instantly.',
      responsiveIntegrity:
        'Converts to dismissible drawer below sidebar breakpoint so main content preserves readable width.',
      epistemicClassification: 'MIXED',
      normativeStandards: [
        'WCAG 2.2 SC 1.3.1',
        'WCAG 2.2 SC 2.1.1',
        'WCAG 2.2 SC 2.4.7',
        'WCAG 2.2 SC 2.5.8',
      ],
      requiresRuntimeVerification: [
        'Off-screen drawer excluded from focus order',
        'Tooltip keyboard access in collapsed mode',
      ],
    },
    responsiveBehavior:
      'Persistent on wide viewports; collapses into modal drawer/sheet on narrow viewports.',
    tokenDependencies: TOKEN_PRESETS.navigation,
    evidenceRefs: ['EVID-A11Y-005', 'EVID-LAY-001'],
    antiPatternRefs: ['ANTI-RSP-001', 'ANTI-RSP-004'],
    externalReferenceIds: ['OS-LAYT-01', 'OS-ICON-01', 'OS-A11Y-08'],
  }),
  defineDescriptor({
    id: 'CMP-NAV-BREADCRUMBS',
    name: 'Breadcrumbs',
    description:
      'Secondary hierarchical trail displaying the user’s location relative to ancestor sections and allowing direct step-up navigation.',
    primaryCategory: 'navigation',
    family: 'contextual-navigation',
    granularity: 'pattern',
    semanticPurpose: 'Reveals information architecture depth and offers quick ancestor return.',
    problemAddressed:
      'Prevents disorientation inside deep catalogs, documentation trees, and nested records.',
    searchTerms: ['breadcrumb', 'trail', 'path nav', 'hierarchy'],
    aliases: ['crumb-trail', 'location-path'],
    capabilities: ['ancestor-navigation', 'current-location-cue', 'overflow-truncation'],
    suitableContexts: ['Ecommerce categories', 'Documentation pages', 'Nested admin records'],
    discouragedContexts: ['Flat single-level websites'],
    misuseWarnings: ['Do not substitute breadcrumbs for primary global navigation.'],
    directionAdaptationNotes:
      'Adjust separator glyph, case treatment, and muted token contrast via typography/color tokens.',
    contentSlots: [
      {
        name: 'ancestors',
        description: 'Ordered list of clickable parent links.',
        required: true,
        acceptedContent: 'Short ancestor labels',
      },
      {
        name: 'current',
        description: 'Non-interactive or self-linked current page label.',
        required: true,
        acceptedContent: 'Page title text',
      },
    ],
    variants: [
      {
        id: 'standard',
        label: 'Standard',
        purpose: 'Full ancestor trail with decorative separator.',
      },
      {
        id: 'collapsed',
        label: 'Collapsed Middle',
        purpose: 'Truncates deep middle segments into an accessible disclosure menu.',
      },
    ],
    interactionComplexity: 'LOW',
    interactionStates: [
      {
        state: 'current',
        trigger: 'Final trail item',
        visualCue: 'Non-link emphasis weight',
        ariaOrDomNote: 'aria-current="page"',
      },
      {
        state: 'hover',
        trigger: 'Pointer over ancestor link',
        visualCue: 'Underline or color shift',
      },
    ],
    accessibility: {
      nativeElementPreferred: '<nav aria-label="Breadcrumb"><ol><li>',
      landmarkOrRole: 'navigation',
      accessibleNameRequirement: 'aria-label="Breadcrumb" on nav container.',
      semanticStructure:
        'Ordered list (<ol>) with separators hidden via aria-hidden="true" or CSS ::before.',
      keyboardInteractions: ['Tab traverses ancestor links'],
      focusBehavior:
        'Visible focus ring on ancestor links; final item non-focusable unless interactive.',
      screenReaderNotes: 'Separators must not be read aloud repeatedly.',
      touchTargetPolicy: 'WCAG 2.2 SC 2.5.8 24x24px AA minimum via padding or inline spacing.',
      reducedMotionBehavior: 'No animation required.',
      responsiveIntegrity:
        'Wrap or collapse middle items gracefully on 320px viewports without clipping vital labels.',
      epistemicClassification: 'APG_RECOMMENDED_PATTERN',
      normativeStandards: ['WCAG 2.2 SC 1.3.1', 'WCAG 2.2 SC 2.4.8'],
      requiresRuntimeVerification: [
        'Verify screen reader skips separator glyphs',
        'Verify contrast of muted ancestor links',
      ],
    },
    responsiveBehavior: 'Wraps cleanly or shows back-to-parent + ellipsis menu on narrow screens.',
    tokenDependencies: TOKEN_PRESETS.navigation,
    evidenceRefs: ['EVID-A11Y-001', 'EVID-A11Y-005'],
    antiPatternRefs: ['ANTI-COL-001', 'ANTI-RSP-003'],
    externalReferenceIds: ['OS-A11Y-08'],
  }),
  defineDescriptor({
    id: 'CMP-NAV-MOBILE-NAV',
    name: 'Mobile Navigation',
    description:
      'Compact viewport navigation pattern exposing global routes via a dismissible drawer, sheet, or bottom navigation bar.',
    primaryCategory: 'navigation',
    secondaryCategories: ['overlays'],
    family: 'responsive-navigation',
    granularity: 'pattern',
    semanticPurpose:
      'Preserves full route access on narrow touch viewports without horizontal crowding.',
    problemAddressed:
      'Replaces wide horizontal headers or sidebars on small screens while keeping touch ergonomics safe.',
    searchTerms: ['mobile menu', 'hamburger', 'drawer nav', 'bottom nav', 'tab bar'],
    aliases: ['mobile-drawer', 'bottom-tab-bar'],
    capabilities: ['touch-friendly-links', 'escape-dismissal', 'route-change-auto-close'],
    suitableContexts: [
      'Mobile-first consumer apps',
      'Responsive web applications',
      'Documentation on phones',
    ],
    discouragedContexts: ['Desktop-only wide multi-pane consoles where persistent rail fits'],
    misuseWarnings: [
      'Avoid burying primary core tasks inside hidden hamburger drawers when a 3-5 item bottom bar fits mobile apps.',
      'Bottom bars with >5 destinations overcrowd tap targets on 320px screens.',
    ],
    directionAdaptationNotes:
      'Uses full-height drawer or bottom bar tokens matching visual direction geometry.',
    contentSlots: [
      {
        name: 'trigger',
        description: 'Accessible Menu button with explicit label/aria-expanded.',
        required: true,
        acceptedContent: 'Icon + label button',
      },
      {
        name: 'links',
        description: 'Vertical touch-sized route list.',
        required: true,
        acceptedContent: 'Navigation links',
      },
    ],
    variants: [
      {
        id: 'drawer',
        label: 'Slide-Out Drawer',
        purpose: 'Full or partial sheet for larger route sets.',
      },
      {
        id: 'bottom-bar',
        label: 'Bottom Bar',
        purpose: 'Thumb-reachable 3-5 primary destinations on mobile apps.',
      },
    ],
    interactionComplexity: 'HIGH',
    interactionStates: [
      {
        state: 'closed',
        trigger: 'Default / Escape / route change',
        visualCue: 'Trigger visible, panel hidden/inert',
        ariaOrDomNote: 'aria-expanded="false"',
      },
      {
        state: 'open',
        trigger: 'Trigger activation',
        visualCue: 'Drawer overlays viewport with backdrop',
        ariaOrDomNote: 'aria-expanded="true"; focus trapped if modal',
      },
    ],
    stateTransitions: [
      { from: 'closed', event: 'ACTIVATE_TRIGGER', to: 'open' },
      { from: 'open', event: 'ESCAPE', to: 'closed' },
      { from: 'open', event: 'SELECT_ROUTE', to: 'closed' },
    ],
    compositionRelations: [
      {
        targetId: 'CMP-OVRL-DRAWER-SHEET',
        relation: 'uses-primitive',
        required: false,
        notes: 'Drawer variant shares non-modal/modal sheet mechanics.',
      },
    ],
    accessibility: {
      nativeElementPreferred: '<button aria-expanded> + <dialog> or <nav>',
      landmarkOrRole: 'navigation / dialog (when modal drawer)',
      accessibleNameRequirement:
        'Trigger requires explicit accessible name (e.g., "Open navigation menu").',
      semanticStructure: 'Link list inside named <nav>; background inert when modal sheet is open.',
      keyboardInteractions: [
        'Enter/Space opens menu',
        'Escape closes and restores focus to trigger',
        'Tab contained while modal drawer is open',
      ],
      focusBehavior:
        'Initial focus moves into open drawer; closes cleanly restoring trigger focus.',
      screenReaderNotes: 'State transition reflected via aria-expanded.',
      touchTargetPolicy:
        '44x44px recommended for primary mobile touch controls (SC 2.5.5 AAA / HIG policy); 24x24px AA minimum.',
      reducedMotionBehavior: 'Instant open/close without slide translation.',
      responsiveIntegrity: 'Full scrolling inside drawer when routes exceed viewport height.',
      epistemicClassification: 'MIXED',
      normativeStandards: ['WCAG 2.2 SC 2.1.1', 'WCAG 2.2 SC 2.1.2', 'WCAG 2.2 SC 2.5.8'],
      requiresRuntimeVerification: [
        'Focus trap & restoration',
        'iOS/Android virtual keyboard & safe-area inset behavior',
      ],
    },
    responsiveBehavior: 'Visible on narrow viewports; bottom bar honors safe-area-inset-bottom.',
    tokenDependencies: TOKEN_PRESETS.navigation,
    evidenceRefs: ['EVID-SYS-003', 'EVID-DOM-003', 'EVID-A11Y-005'],
    antiPatternRefs: ['ANTI-RSP-002', 'ANTI-A11Y-004'],
    externalReferenceIds: ['OS-COMP-02', 'OS-COMP-03', 'OS-A11Y-08'],
  }),
  defineDescriptor({
    id: 'CMP-NAV-TABS',
    name: 'Tabs Navigation',
    description:
      'Horizontal or vertical contextual navigation switching between peer panels within the same page or resource.',
    primaryCategory: 'navigation',
    secondaryCategories: ['interactive'],
    family: 'contextual-navigation',
    granularity: 'pattern',
    semanticPurpose: 'Organizes peer sections sharing one resource without full-page navigation.',
    problemAddressed:
      'Keeps complex settings, record details, and views focused on one peer slice at a time.',
    searchTerms: ['tabs', 'tablist', 'tabpanel', 'view switcher', 'subnav'],
    aliases: ['tab-bar', 'sub-navigation'],
    capabilities: ['panel-switching', 'roving-tabindex', 'active-indicator', 'overflow-scroll'],
    suitableContexts: ['Settings categories', 'Product detail specs/reviews', 'Record sub-views'],
    discouragedContexts: ['Sequential linear workflows where multi-step wizard is clearer'],
    misuseWarnings: [
      'Confusing URL-route tab navigation (<nav><a>) with ARIA in-page tabpanel widgets (role="tablist").',
      'Exceeding ~6 peer tabs forces horizontal overflow or unreadable truncation.',
    ],
    directionAdaptationNotes:
      'Underline, bordered pill, or minimal text indicator driven by visual direction tokens.',
    contentSlots: [
      {
        name: 'tabs',
        description: 'Ordered peer tab triggers.',
        required: true,
        acceptedContent: 'Concise labels (1-2 words)',
      },
      {
        name: 'panels',
        description: 'Corresponding content panel per tab.',
        required: true,
        acceptedContent: 'Peer section content',
      },
    ],
    variants: [
      { id: 'underline', label: 'Underline', purpose: 'Clean editorial and technical default.' },
      { id: 'boxed', label: 'Boxed', purpose: 'Strong visual grouping on neutral surfaces.' },
      { id: 'vertical', label: 'Vertical', purpose: 'Settings pages with longer section labels.' },
    ],
    interactionComplexity: 'MEDIUM',
    interactionStates: [
      {
        state: 'selected',
        trigger: 'Active tab',
        visualCue: 'Active indicator + high-contrast text',
        ariaOrDomNote: 'aria-selected="true" or aria-current="page"',
      },
      {
        state: 'disabled',
        trigger: 'Unavailable slice',
        visualCue: 'Muted label, non-interactive',
        ariaOrDomNote: 'aria-disabled="true"',
      },
    ],
    accessibility: {
      nativeElementPreferred:
        'role="tablist"/role="tab" for in-page panels, OR <nav><a> for route tabs',
      landmarkOrRole: 'tablist / tab / tabpanel (in-page only)',
      accessibleNameRequirement:
        'tablist has aria-label; each tabpanel references tab via aria-labelledby.',
      semanticStructure: 'Link tab controls to panels via aria-controls and aria-labelledby.',
      keyboardInteractions: [
        'Left/Right (or Up/Down) arrow keys move focus',
        'Home/End jump to ends',
        'Enter/Space activates manual mode',
      ],
      focusBehavior: 'Roving tabindex keeps Tab stop entering active tab once, then panel content.',
      screenReaderNotes: 'Clearly distinguish route navigation tabs from ARIA panel tabs.',
      touchTargetPolicy: 'WCAG 2.2 SC 2.5.8 24x24px AA minimum.',
      reducedMotionBehavior: 'Disable sliding indicator transition.',
      responsiveIntegrity:
        'Scrollable horizontal tab strip with clear edge affordance or select fallback.',
      epistemicClassification: 'APG_RECOMMENDED_PATTERN',
      normativeStandards: ['WCAG 2.2 SC 2.1.1', 'WCAG 2.2 SC 4.1.2'],
      requiresRuntimeVerification: [
        'Arrow-key roving tabindex behavior',
        'Overflow scroll discoverability on touch devices',
      ],
    },
    responsiveBehavior:
      'Scrolls horizontally without wrapping awkward two-line tab strips, or switches to vertical list on settings pages.',
    tokenDependencies: TOKEN_PRESETS.navigation,
    evidenceRefs: ['EVID-A11Y-005', 'EVID-SYS-002'],
    antiPatternRefs: ['ANTI-A11Y-004'],
    externalReferenceIds: ['OS-COMP-02', 'OS-COMP-03', 'OS-A11Y-08'],
  }),
  defineDescriptor({
    id: 'CMP-NAV-PAGINATION',
    name: 'Pagination',
    description:
      'Numbered or cursor-based page switcher controlling access across large multi-page datasets or search results.',
    primaryCategory: 'navigation',
    secondaryCategories: ['tables', 'ecommerce'],
    family: 'collection-navigation',
    granularity: 'pattern',
    semanticPurpose: 'Splits large result sets into predictable navigable pages.',
    problemAddressed:
      'Prevents unbounded DOM rendering and lets users return to specific pages or bookmark URLs.',
    searchTerms: ['pagination', 'pager', 'next page', 'previous', 'page numbers'],
    aliases: ['pager', 'page-controls'],
    capabilities: ['page-jumping', 'previous-next', 'cursor-mode', 'total-summary'],
    suitableContexts: ['Data tables', 'Product catalogs', 'Search results', 'Archive feeds'],
    discouragedContexts: ['Small collections (<20 items) that fit comfortably on one page'],
    misuseWarnings: [
      'Never hide total/current context when users need to track position in large datasets.',
    ],
    directionAdaptationNotes:
      'Tabular numerals ensure stable button widths across multi-digit page numbers.',
    contentSlots: [
      {
        name: 'controls',
        description: 'Previous, page links/buttons, Next.',
        required: true,
        acceptedContent: 'Links or buttons',
      },
      {
        name: 'summary',
        description: 'Optional "Showing X–Y of Z" status.',
        required: false,
        acceptedContent: 'Plain count text',
      },
    ],
    variants: [
      {
        id: 'numbered',
        label: 'Numbered',
        purpose: 'Known total page counts with ellipsis windowing.',
      },
      {
        id: 'cursor',
        label: 'Cursor / Prev-Next',
        purpose: 'Streaming or unknown-total datasets.',
      },
    ],
    interactionComplexity: 'LOW',
    interactionStates: [
      {
        state: 'current-page',
        trigger: 'Active page',
        visualCue: 'Inverted or emphasized surface',
        ariaOrDomNote: 'aria-current="page"',
      },
      {
        state: 'boundary-disabled',
        trigger: 'First or last page',
        visualCue: 'Disabled Prev/Next control',
        ariaOrDomNote: 'disabled / aria-disabled="true"',
      },
    ],
    accessibility: {
      nativeElementPreferred: '<nav aria-label="Pagination"> with <a> (URL-backed) or <button>',
      landmarkOrRole: 'navigation',
      accessibleNameRequirement:
        'aria-label="Pagination"; icon-only arrows labeled "Previous page" / "Next page".',
      semanticStructure: 'List of page controls with aria-current="page" on active item.',
      keyboardInteractions: ['Tab traverses controls', 'Enter/Space switches page'],
      focusBehavior: 'Retain predictable focus or move focus to results heading after page change.',
      screenReaderNotes: 'Optional polite live announcement when total/range updates client-side.',
      touchTargetPolicy: 'WCAG 2.2 SC 2.5.8 24x24px AA minimum; 36-44px recommended on mobile.',
      reducedMotionBehavior: 'Instant page swap without scroll jerk.',
      responsiveIntegrity:
        'Collapse middle page numbers to Prev / Page X of Y / Next on narrow screens.',
      epistemicClassification: 'MIXED',
      normativeStandards: ['WCAG 2.2 SC 2.4.7', 'WCAG 2.2 SC 2.5.8'],
      requiresRuntimeVerification: [
        'Focus stability after async page transition',
        'Tabular numeral alignment',
      ],
    },
    responsiveBehavior: 'Shows compact Previous / Page X of Y / Next on mobile viewports.',
    tokenDependencies: TOKEN_PRESETS.navigation,
    evidenceRefs: ['EVID-DOM-001', 'EVID-A11Y-003'],
    antiPatternRefs: ['ANTI-TYP-003', 'ANTI-RSP-002'],
    externalReferenceIds: ['OS-A11Y-08'],
  }),
  defineDescriptor({
    id: 'CMP-NAV-COMMAND-INTERFACE',
    name: 'Command Interface',
    description:
      'Keyboard-first searchable action and navigation palette enabling power users to jump to routes, entities, or actions rapidly.',
    primaryCategory: 'navigation',
    secondaryCategories: ['modals', 'interactive'],
    family: 'power-user-navigation',
    granularity: 'composition',
    semanticPurpose:
      'Accelerates deep navigation and command execution via fuzzy/prefix filtering.',
    problemAddressed:
      'Reduces click depth for frequent users in complex SaaS, IDE, and admin products.',
    searchTerms: ['command palette', 'cmdk', 'quick switcher', 'spotlight', 'keyboard launcher'],
    aliases: ['command-palette', 'quick-open', 'cmd-k'],
    capabilities: [
      'fuzzy-search',
      'grouped-commands',
      'keyboard-shortcut-hint',
      'modal-focus-management',
    ],
    suitableContexts: ['Developer tools', 'Enterprise SaaS', 'Multi-workspace admin consoles'],
    discouragedContexts: [
      'Simple consumer brochures where hiding primary navigation hurts discoverability',
    ],
    misuseWarnings: [
      'Never use a command palette as the sole way to reach primary features.',
      'Global keyboard shortcuts must allow remapping/disabling when single-key (WCAG 2.2 SC 2.1.4).',
    ],
    directionAdaptationNotes:
      'Compact technical list styling with clear shortcut badges and high focus contrast.',
    contentSlots: [
      {
        name: 'searchInput',
        description: 'Combobox search field.',
        required: true,
        acceptedContent: 'Text input with clear placeholder',
      },
      {
        name: 'results',
        description: 'Grouped matching destinations and commands.',
        required: true,
        acceptedContent: 'Categorized option list',
      },
      {
        name: 'emptyState',
        description: 'Actionable message when no commands match.',
        required: true,
        acceptedContent: 'No-results guidance',
      },
    ],
    variants: [
      {
        id: 'modal-palette',
        label: 'Modal Palette',
        purpose: 'Centered dialog opened by shortcut or trigger button.',
      },
      {
        id: 'inline-switcher',
        label: 'Inline Switcher',
        purpose: 'Embedded quick-filter command box.',
      },
    ],
    interactionComplexity: 'VERY_HIGH',
    interactionStates: [
      {
        state: 'open-empty',
        trigger: 'Opened with empty query',
        visualCue: 'Shows recent/primary grouped actions',
        ariaOrDomNote: 'role="combobox" aria-expanded="true"',
      },
      {
        state: 'option-highlighted',
        trigger: 'Arrow Up/Down',
        visualCue: 'High-contrast active highlight',
        ariaOrDomNote: 'aria-activedescendant references option',
      },
      {
        state: 'no-results',
        trigger: 'Query matches 0 items',
        visualCue: 'Helpful empty message',
        ariaOrDomNote: 'Polite live region announces count',
      },
    ],
    compositionRelations: [
      {
        targetId: 'CMP-MODL-DIALOG',
        relation: 'uses-primitive',
        required: true,
        notes: 'Modal variant requires dialog containment.',
      },
      {
        targetId: 'CMP-FORM-SEARCH',
        relation: 'contains',
        required: true,
        notes: 'Reuses search input semantics.',
      },
    ],
    accessibility: {
      nativeElementPreferred: '<dialog> + combobox input + listbox results',
      landmarkOrRole: 'dialog / combobox / listbox / option',
      accessibleNameRequirement: 'Dialog and search input both require explicit labels.',
      semanticStructure:
        'aria-activedescendant pattern keeps DOM focus in input while traversing listbox options.',
      keyboardInteractions: [
        'Up/Down traverses options',
        'Enter runs active option',
        'Escape clears query or closes palette',
      ],
      focusBehavior: 'Initial focus enters search input; closing restores previous trigger focus.',
      screenReaderNotes:
        'Announce filtered result count via polite live region without spamming per keystroke.',
      touchTargetPolicy: 'WCAG 2.2 SC 2.5.8 24x24px AA minimum; generous row height on mobile.',
      reducedMotionBehavior: 'Suppress backdrop blur fade and scale pop.',
      responsiveIntegrity:
        'Anchors near top of mobile viewport to stay visible above software keyboard.',
      epistemicClassification: 'MIXED',
      normativeStandards: [
        'WCAG 2.2 SC 2.1.1',
        'WCAG 2.2 SC 2.1.2',
        'WCAG 2.2 SC 2.1.4',
        'WCAG 2.2 SC 4.1.2',
      ],
      requiresRuntimeVerification: [
        'aria-activedescendant announcements across NVDA/VoiceOver',
        'Shortcut conflict handling',
      ],
    },
    responsiveBehavior:
      'Full-width top-aligned sheet on mobile; bounded centered modal on desktop.',
    tokenDependencies: TOKEN_PRESETS.modal,
    evidenceRefs: ['EVID-DOM-003', 'EVID-SYS-005', 'EVID-A11Y-005'],
    antiPatternRefs: ['ANTI-A11Y-004', 'ANTI-INT-003'],
    externalReferenceIds: ['OS-COMP-02', 'OS-COMP-13', 'OS-A11Y-08'],
  }),
  defineDescriptor({
    id: 'CMP-NAV-MULTI-LEVEL',
    name: 'Multi-Level Navigation',
    description:
      'Hierarchical disclosure or mega-menu navigation supporting nested parent/child categories up to bounded depth.',
    primaryCategory: 'navigation',
    secondaryCategories: ['overlays', 'ecommerce'],
    family: 'global-navigation',
    granularity: 'composition',
    semanticPurpose: 'Reveals structured sub-categories cleanly without flat link explosion.',
    problemAddressed:
      'Supports broad product catalogs, documentation hierarchies, and enterprise suites.',
    searchTerms: ['mega menu', 'nested nav', 'dropdown nav', 'tree nav', 'multi-level'],
    aliases: ['mega-menu', 'nested-menu', 'tree-navigation'],
    capabilities: [
      'nested-disclosure',
      'bounded-depth',
      'keyboard-traversal',
      'hover-and-click-parity',
    ],
    suitableContexts: ['Large ecommerce catalogs', 'Multi-product platforms', 'Deep documentation'],
    discouragedContexts: ['Sites with <10 total pages'],
    misuseWarnings: [
      'Hover-only mega menus fail touch and keyboard users (ANTI-RSP-004).',
      'Opening child panels must not move focus unexpectedly or trap Escape.',
    ],
    directionAdaptationNotes:
      'Scales from hairline Swiss mega-menus to structured sidebar tree disclosures.',
    contentSlots: [
      {
        name: 'topItems',
        description: 'Top-level category links or disclosure buttons.',
        required: true,
        acceptedContent: 'Links and buttons',
      },
      {
        name: 'subGroups',
        description: 'Bounded nested child link groups.',
        required: true,
        acceptedContent: 'Titled link lists',
      },
    ],
    variants: [
      {
        id: 'disclosure-mega',
        label: 'Disclosure Mega-Menu',
        purpose: 'Wide multi-column grouped disclosure panel.',
      },
      {
        id: 'tree-list',
        label: 'Sidebar Tree',
        purpose: 'Expandable nested vertical branch list.',
      },
    ],
    interactionComplexity: 'HIGH',
    interactionStates: [
      {
        state: 'expanded',
        trigger: 'Click/Enter on parent trigger',
        visualCue: 'Sub-panel revealed with chevron rotation',
        ariaOrDomNote: 'aria-expanded="true"',
      },
      {
        state: 'collapsed',
        trigger: 'Escape / outside click / blur',
        visualCue: 'Sub-panel hidden',
        ariaOrDomNote: 'aria-expanded="false"',
      },
    ],
    compositionRelations: [
      {
        targetId: 'CMP-OVRL-POPOVER',
        relation: 'optional-child',
        required: false,
        notes: 'Positions floating panel relative to trigger.',
      },
    ],
    accessibility: {
      nativeElementPreferred: '<nav> with disclosure <button aria-expanded> + <ul>',
      landmarkOrRole: 'navigation',
      accessibleNameRequirement:
        'Each disclosure trigger names its category; parent navigation landmark named.',
      semanticStructure:
        'Prefer disclosure pattern over brittle ARIA application menus for site links (APG guidance).',
      keyboardInteractions: [
        'Enter/Space toggles group',
        'Escape closes active panel and returns focus to trigger',
        'Tab flows logically through revealed links',
      ],
      focusBehavior: 'Do not steal focus on hover; closing returns focus to trigger button.',
      screenReaderNotes: 'Expanded/collapsed state read cleanly via aria-expanded.',
      touchTargetPolicy: 'WCAG 2.2 SC 2.5.8 24x24px AA minimum.',
      reducedMotionBehavior: 'Disable panel height/opacity transition.',
      responsiveIntegrity: 'Flattens into accordion groups inside mobile drawer below breakpoint.',
      epistemicClassification: 'APG_RECOMMENDED_PATTERN',
      normativeStandards: ['WCAG 2.2 SC 1.4.13', 'WCAG 2.2 SC 2.1.1', 'WCAG 2.2 SC 2.4.7'],
      requiresRuntimeVerification: [
        'Hover/pointer-exit tolerance (SC 1.4.13)',
        'Focus exit closes panel cleanly',
      ],
    },
    responsiveBehavior:
      'Desktop multi-column panel transforms to nested accordion inside mobile navigation.',
    tokenDependencies: TOKEN_PRESETS.navigation,
    evidenceRefs: ['EVID-A11Y-005', 'EVID-HCI-002'],
    antiPatternRefs: ['ANTI-RSP-004', 'ANTI-A11Y-004'],
    externalReferenceIds: ['OS-COMP-02', 'OS-A11Y-08'],
  }),
];
