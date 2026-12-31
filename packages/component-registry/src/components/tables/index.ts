import type { ComponentDescriptor } from '@uiforge/contracts';
import { TOKEN_PRESETS, defineDescriptor } from '../../shared/catalog-helpers.js';

const tableBaseA11y = (isInteractiveGrid: boolean, extraChecks: string[] = []) => ({
  nativeElementPreferred: isInteractiveGrid
    ? '<table> enhanced cautiously with role="grid" ONLY for spreadsheet-like cell navigation'
    : 'Semantic HTML <table>, <caption>, <thead>, <tbody>, <th scope="col|row">, <td>',
  landmarkOrRole: isInteractiveGrid
    ? 'grid (interactive cell editing/nav)'
    : 'table (ordinary data table)',
  accessibleNameRequirement: 'Provide <caption> or aria-labelledby naming the dataset.',
  semanticStructure: isInteractiveGrid
    ? 'Distinguish interactive ARIA grid (arrow-key 2D cell navigation, single Tab stop) from read-only semantic <table>.'
    : 'Proper header scope links every cell to column/row headers.',
  keyboardInteractions: isInteractiveGrid
    ? [
        'Arrow keys traverse cells',
        'Tab enters/exits grid as single composite stop',
        'Enter edits or activates cell',
      ]
    : [
        'Standard screen-reader table navigation; Tab hits only interactive links/buttons inside cells',
      ],
  focusBehavior: 'Visible focus outline on sortable headers, links, and active grid cells.',
  screenReaderNotes:
    'Column header text read alongside cell values; numeric alignment stays visual.',
  touchTargetPolicy: 'WCAG 2.2 SC 2.5.8 24x24px AA minimum on row checkboxes/sort buttons.',
  reducedMotionBehavior: 'Disable animated row reorder flashes.',
  responsiveIntegrity:
    'Isolate horizontal scrolling inside wrapper (WCAG 2.2 SC 1.4.10 2D exception); never squeeze columns unreadably.',
  epistemicClassification: 'MIXED' as const,
  normativeStandards: ['WCAG 2.2 SC 1.3.1', 'WCAG 2.2 SC 1.4.10', 'WCAG 2.2 SC 2.1.1'],
  requiresRuntimeVerification: [
    '2D scroll wrapper accessibility',
    'Column header readability at 320px/zoom',
    ...extraChecks,
  ],
});

export const TABLES_COMPONENTS: ReadonlyArray<ComponentDescriptor> = [
  defineDescriptor({
    id: 'CMP-TBL-BASIC-DATA',
    name: 'Basic Data Table',
    description:
      'Semantic HTML table presenting structured multi-attribute records with clear column headers, start-aligned text, and end-aligned tabular numbers.',
    primaryCategory: 'tables',
    secondaryCategories: ['data-display'],
    family: 'semantic-tables',
    granularity: 'pattern',
    semanticPurpose: 'Enables rapid row-by-row comparison across shared attributes.',
    problemAddressed:
      'Replaces cluttered repeated card stacks when users compare structured fields.',
    searchTerms: ['table', 'data table', 'records table', 'tabular data'],
    aliases: ['basic-table', 'html-table'],
    capabilities: [
      'semantic-headers',
      'tabular-numerals',
      'horizontal-scroll-wrapper',
      'empty-state',
    ],
    suitableContexts: ['Invoices', 'Logs', 'Records lists', 'Documentation parameter tables'],
    discouragedContexts: ['Rich long-form media galleries'],
    misuseWarnings: [
      'Never use proportional numerals inside numeric comparison columns (ANTI-TYP-003).',
      'Never assign role="grid" to a static read-only table.',
    ],
    directionAdaptationNotes:
      'Alternating subtle stripe or hairline bottom rules depending on direction.',
    contentSlots: [
      {
        name: 'caption',
        description: 'Dataset title.',
        required: true,
        acceptedContent: '<caption> text',
      },
      {
        name: 'columns',
        description: 'Header cells with alignment metadata.',
        required: true,
        acceptedContent: '<th scope="col">',
      },
      {
        name: 'rows',
        description: 'Structured record cells.',
        required: true,
        acceptedContent: '<tbody><tr><td>',
      },
    ],
    variants: [
      {
        id: 'ruled',
        label: 'Horizontal Ruled',
        purpose: 'Clean hairline dividers maximizing scan speed.',
      },
      {
        id: 'striped',
        label: 'Subtle Striped',
        purpose: 'Aids horizontal tracking across wide tables.',
      },
    ],
    interactionComplexity: 'LOW',
    interactionStates: [
      { state: 'populated', trigger: 'Rows loaded', visualCue: 'Clean aligned columns' },
      { state: 'empty', trigger: 'Zero records', visualCue: 'Spanned actionable empty row' },
    ],
    compositionRelations: [
      { targetId: 'CMP-DATA-ASYNC-STATES', relation: 'optional-child', required: false },
    ],
    accessibility: tableBaseA11y(false, ['Verify <th scope="col"> association in screen readers']),
    responsiveBehavior:
      'Scrolls horizontally inside focusable overflow-x-auto wrapper with sticky first column if needed.',
    tokenDependencies: TOKEN_PRESETS.table,
    evidenceRefs: ['EVID-DOM-001', 'EVID-SYS-005'],
    antiPatternRefs: ['ANTI-TYP-003', 'ANTI-RSP-003'],
  }),
  defineDescriptor({
    id: 'CMP-TBL-SORTABLE',
    name: 'Sortable Table',
    description:
      'Semantic data table whose column headers expose accessible ascending/descending sort toggles synchronized with aria-sort.',
    primaryCategory: 'tables',
    secondaryCategories: ['interactive'],
    family: 'interactive-tables',
    granularity: 'pattern',
    semanticPurpose:
      'Lets users re-order records quickly by numeric, temporal, or alphabetical columns.',
    problemAddressed:
      'Surfaces extremes, latest items, or priority rows without leaving the table.',
    searchTerms: ['sortable table', 'column sort', 'aria-sort', 'order table'],
    aliases: ['sort-table'],
    capabilities: ['column-sorting', 'aria-sort-state', 'tabular-numerals'],
    suitableContexts: ['Financial lists', 'Issue trackers', 'Order tables', 'Analytics breakdowns'],
    discouragedContexts: ['Fixed sequential timelines where order conveys narrative causality'],
    misuseWarnings: [
      'Place the clickable <button> inside <th> rather than making the entire <th> a raw clickable cell.',
    ],
    directionAdaptationNotes:
      'Directional sort indicator glyph paired with crisp active column contrast.',
    contentSlots: [
      {
        name: 'sortableHeaders',
        description: '<th><button> with direction indicator and aria-sort on <th>.',
        required: true,
        acceptedContent: 'Column header buttons',
      },
      {
        name: 'rows',
        description: 'Sorted dataset rows.',
        required: true,
        acceptedContent: 'Record rows',
      },
    ],
    variants: [
      {
        id: 'single-sort',
        label: 'Single Column Sort',
        purpose: 'Simple ascending/descending sort on one active column.',
      },
      {
        id: 'multi-sort',
        label: 'Multi-Column Sort',
        purpose: 'Primary/secondary tie-breaker sort for analyst tables.',
      },
    ],
    interactionComplexity: 'MEDIUM',
    interactionStates: [
      {
        state: 'unsorted',
        trigger: 'Default column',
        visualCue: 'Subtle neutral sort affordance',
        ariaOrDomNote: 'aria-sort="none"',
      },
      {
        state: 'ascending',
        trigger: 'First click',
        visualCue: 'Up indicator',
        ariaOrDomNote: 'aria-sort="ascending"',
      },
      {
        state: 'descending',
        trigger: 'Second click',
        visualCue: 'Down indicator',
        ariaOrDomNote: 'aria-sort="descending"',
      },
    ],
    accessibility: tableBaseA11y(false, ['Verify aria-sort sync and <button> inside <th>']),
    responsiveBehavior: 'Local horizontal scroll wrapper preserves header button alignment.',
    tokenDependencies: TOKEN_PRESETS.table,
    evidenceRefs: ['EVID-DOM-001', 'EVID-A11Y-005'],
    antiPatternRefs: ['ANTI-TYP-003', 'ANTI-A11Y-002'],
    externalReferenceIds: ['OS-DASH-03', 'OS-A11Y-08'],
  }),
  defineDescriptor({
    id: 'CMP-TBL-FILTERABLE',
    name: 'Filterable Table',
    description:
      'Data table paired with inline search, facet filters, active filter chips, and clear no-matches recovery state.',
    primaryCategory: 'tables',
    secondaryCategories: ['forms', 'dashboards'],
    family: 'interactive-tables',
    granularity: 'composition',
    semanticPurpose: 'Combines tabular comparison with rapid client or server-backed narrowing.',
    problemAddressed: 'Helps operators isolate specific records inside medium-to-large datasets.',
    searchTerms: ['filterable table', 'search table', 'data toolbar table'],
    aliases: ['filtered-table'],
    capabilities: ['search-filter', 'facet-narrowing', 'reset-recovery', 'result-count'],
    suitableContexts: ['Admin consoles', 'User directories', 'Audit logs', 'Support queues'],
    discouragedContexts: ['Small 5-row summary tables'],
    misuseWarnings: [
      'Always distinguish empty dataset ("no items yet") from filtered zero results ("clear filters").',
    ],
    directionAdaptationNotes: 'Toolbar spacing adapts cleanly to data-dense vs corporate contexts.',
    contentSlots: [
      {
        name: 'toolbar',
        description: 'Search and facet filter controls.',
        required: true,
        acceptedContent: 'Filter form',
      },
      {
        name: 'table',
        description: 'Semantic sortable/basic table.',
        required: true,
        acceptedContent: 'Data table',
      },
    ],
    variants: [
      {
        id: 'toolbar-above',
        label: 'Toolbar Above',
        purpose: 'Most transparent placement linking query to rows.',
      },
    ],
    interactionComplexity: 'MEDIUM',
    interactionStates: [
      {
        state: 'filtered',
        trigger: 'Active query/facet',
        visualCue: 'Active filter count + Clear action',
      },
      {
        state: 'no-matches',
        trigger: '0 filtered rows',
        visualCue: 'Clear-filters recovery button',
      },
    ],
    compositionRelations: [
      { targetId: 'CMP-FORM-FILTERING', relation: 'contains', required: true },
      { targetId: 'CMP-TBL-SORTABLE', relation: 'contains', required: false },
      { targetId: 'CMP-DATA-ASYNC-STATES', relation: 'contains', required: true },
    ],
    accessibility: tableBaseA11y(false, ['Polite aria-live result count update after filtering']),
    responsiveBehavior:
      'Filter bar wraps/moves to drawer; table scrolls horizontally in isolated wrapper.',
    tokenDependencies: TOKEN_PRESETS.table,
    evidenceRefs: ['EVID-SYS-005', 'EVID-DOM-001'],
    antiPatternRefs: ['ANTI-INT-003'],
    externalReferenceIds: ['OS-DASH-03'],
  }),
  defineDescriptor({
    id: 'CMP-TBL-SELECTABLE-ROWS',
    name: 'Selectable Rows Table',
    description:
      'Table providing accessible per-row and select-all checkboxes paired with contextual bulk-action toolbar.',
    primaryCategory: 'tables',
    secondaryCategories: ['interactive'],
    family: 'interactive-tables',
    granularity: 'composition',
    semanticPurpose: 'Enables safe bulk triage, export, or deletion across selected records.',
    problemAddressed: 'Eliminates repetitive single-row actions in operational consoles.',
    searchTerms: ['selectable table', 'bulk actions', 'checkbox table', 'multi-select rows'],
    aliases: ['bulk-action-table'],
    capabilities: ['row-selection', 'indeterminate-select-all', 'bulk-action-bar'],
    suitableContexts: ['Admin consoles', 'Order management', 'Email/ticket queues'],
    discouragedContexts: ['Read-only reports with no bulk operations'],
    misuseWarnings: [
      'Destructive bulk actions must display exact selected count and confirmation dialog (ANTI-INT-004).',
    ],
    directionAdaptationNotes:
      'Highlight tint derives from semantic selected surface tokens, never hardcoded blue.',
    contentSlots: [
      {
        name: 'selectionColumn',
        description: 'Header select-all + per-row labeled checkboxes.',
        required: true,
        acceptedContent: 'Checkboxes',
      },
      {
        name: 'bulkBar',
        description: 'Contextual bar showing selected count and bulk actions.',
        required: true,
        acceptedContent: 'Toolbar',
      },
    ],
    variants: [
      {
        id: 'page-select',
        label: 'Current Page Select',
        purpose: 'Clear scope indicator distinguishing page vs all filtered rows.',
      },
    ],
    interactionComplexity: 'HIGH',
    interactionStates: [
      { state: 'none-selected', trigger: 'Default', visualCue: 'Bulk bar hidden' },
      {
        state: 'partial-selected',
        trigger: 'Some rows checked',
        visualCue: 'Indeterminate select-all + count',
      },
    ],
    compositionRelations: [
      { targetId: 'CMP-INT-CHECKBOX', relation: 'contains', required: true },
      { targetId: 'CMP-MODL-DESTRUCTIVE-CONFIRM', relation: 'optional-child', required: false },
    ],
    accessibility: tableBaseA11y(false, [
      'Indeterminate select-all checkbox DOM state and labeled row checkboxes',
    ]),
    responsiveBehavior: 'Keep selection checkbox pinned/accessible without hiding row identifier.',
    tokenDependencies: TOKEN_PRESETS.table,
    evidenceRefs: ['EVID-A11Y-005', 'EVID-DOM-001'],
    antiPatternRefs: ['ANTI-INT-004', 'ANTI-A11Y-001'],
    externalReferenceIds: ['OS-DASH-03'],
  }),
  defineDescriptor({
    id: 'CMP-TBL-COMPARISON',
    name: 'Comparison Table',
    description:
      'Attribute-by-entity matrix comparing features, specifications, or plans with explicit row headers and honest value states.',
    primaryCategory: 'tables',
    secondaryCategories: ['pricing', 'ecommerce'],
    family: 'semantic-tables',
    granularity: 'pattern',
    semanticPurpose: 'Supports side-by-side evaluation across 2-5 competing options.',
    problemAddressed: 'Replaces mental scrolling back and forth across separate cards.',
    searchTerms: ['comparison table', 'feature matrix', 'spec comparison', 'compare plans'],
    aliases: ['feature-matrix', 'compare-table'],
    capabilities: ['row-and-col-headers', 'non-color-inclusion-cues', 'sticky-first-col'],
    suitableContexts: ['Pricing feature matrices', 'Product spec comparison', 'Plan selection'],
    discouragedContexts: ['More than 6 simultaneous columns on narrow consumer pages'],
    misuseWarnings: [
      'Never convey Included / Not Included solely with colored dots or bare icons lacking accessible text.',
    ],
    directionAdaptationNotes: 'Crisp Swiss hairline dividers aid cross-column optical scanning.',
    contentSlots: [
      {
        name: 'entities',
        description: 'Column headers naming compared items.',
        required: true,
        acceptedContent: 'Entity names',
      },
      {
        name: 'criteria',
        description: 'Row headers naming attributes.',
        required: true,
        acceptedContent: '<th scope="row">',
      },
    ],
    variants: [
      {
        id: 'grouped-matrix',
        label: 'Grouped Matrix',
        purpose: 'Category tbody subheaders organizing long comparisons.',
      },
    ],
    interactionComplexity: 'LOW',
    interactionStates: [
      {
        state: 'default',
        trigger: 'Loaded',
        visualCue: 'Text + icon cues for boolean availability',
      },
    ],
    accessibility: tableBaseA11y(false, [
      'Row-header <th scope="row"> and non-color inclusion labels',
    ]),
    responsiveBehavior:
      'Local horizontal scroll with sticky row-header column or single-entity stacked selector on mobile.',
    tokenDependencies: TOKEN_PRESETS.table,
    evidenceRefs: ['EVID-A11Y-001', 'EVID-DOM-001'],
    antiPatternRefs: ['ANTI-A11Y-001', 'ANTI-RSP-003'],
  }),
  defineDescriptor({
    id: 'CMP-TBL-DENSE-OPERATIONAL',
    name: 'Dense Operational Data Grid',
    description:
      'High-density monitoring or spreadsheet-like grid supporting compact rows, keyboard cell navigation, optional resizing, and real-time status cells.',
    primaryCategory: 'tables',
    secondaryCategories: ['dashboards', 'interactive'],
    family: 'interactive-grids',
    granularity: 'composition',
    semanticPurpose: 'Maximizes scannable row capacity for expert operational workflows.',
    problemAddressed:
      'Supports traders, NOC/SRE operators, and logistics staff managing hundreds of live fields.',
    searchTerms: [
      'data grid',
      'dense table',
      'spreadsheet grid',
      'operational table',
      'high-density',
    ],
    aliases: ['aria-grid', 'compact-table'],
    capabilities: ['2d-keyboard-grid', 'compact-row-density', 'tabular-numerals', 'column-pinning'],
    suitableContexts: [
      'Financial terminals',
      'Industrial control interfaces',
      'SRE telemetry',
      'Inventory ops',
    ],
    discouragedContexts: ['Casual consumer reading or marketing pages'],
    misuseWarnings: [
      'Dense visual rows must never shrink clickable icons/buttons below 24x24px WCAG 2.2 SC 2.5.8 target minimum.',
      'Only apply role="grid" when full arrow-key 2D navigation is actually implemented.',
    ],
    recommendedVisualDirections: [
      'VDIR-DATA-DENSE',
      'VDIR-TECHNICAL',
      'VDIR-INDUSTRIAL',
      'VDIR-SWISS',
      'VDIR-CORPORATE',
    ],
    directionAdaptationNotes:
      'Functionally compatible with all 12 visual directions — a playful or consumer product may legitimately require a dense operational grid. Token density and typography scale cleanly across directions.',
    contentSlots: [
      {
        name: 'headers',
        description: 'Pinned/resizable column headers.',
        required: true,
        acceptedContent: 'Column definitions',
      },
      {
        name: 'cells',
        description: 'Tabular metric, text, and status cells.',
        required: true,
        acceptedContent: 'Cell renderers',
      },
    ],
    variants: [
      {
        id: 'compact-grid',
        label: 'Compact Grid',
        purpose: 'Interactive role="grid" with roving cell focus.',
      },
    ],
    interactionComplexity: 'VERY_HIGH',
    interactionStates: [
      {
        state: 'cell-focused',
        trigger: 'Arrow navigation',
        visualCue: 'Sharp high-contrast inner outline',
      },
      {
        state: 'row-alert',
        trigger: 'Threshold breach',
        visualCue: 'Semantic warning/danger badge + text label',
      },
    ],
    compositionRelations: [
      { targetId: 'CMP-DATA-STATUS-INDICATOR', relation: 'optional-child', required: false },
    ],
    accessibility: tableBaseA11y(true),
    responsiveBehavior:
      'Scrolls in both axes locally with pinned identifier column; never crushes numbers with ellipsis.',
    tokenDependencies: TOKEN_PRESETS.table,
    evidenceRefs: ['EVID-DOM-001', 'EVID-A11Y-003', 'EVID-A11Y-005'],
    antiPatternRefs: ['ANTI-TYP-003', 'ANTI-RSP-002', 'ANTI-RSP-003'],
    externalReferenceIds: ['OS-DASH-03', 'OS-DASH-04', 'OS-A11Y-08'],
    runtimeDependencies: [
      {
        packageName: '@tanstack/react-table',
        scope: 'optional-peer',
        candidateId: 'OS-DASH-03',
        spdxId: 'MIT',
        installedInWorkspace: false,
        reason: 'Approved Tier 0 headless table state machine when implemented in React.',
      },
    ],
  }),
  defineDescriptor({
    id: 'CMP-TBL-PAGINATED-VIRTUAL',
    name: 'Paginated / Virtualized Table',
    description:
      'Large-dataset table pattern combining pagination (URL-addressable) or windowed virtualization (high-row continuous scroll) with honest total counts.',
    primaryCategory: 'tables',
    secondaryCategories: ['navigation'],
    family: 'interactive-tables',
    granularity: 'composition',
    semanticPurpose: 'Keeps browser memory and rendering responsive across thousands of records.',
    problemAddressed: 'Prevents main-thread stalls when rendering unbounded DOM rows.',
    searchTerms: ['virtual table', 'virtualized table', 'paginated table', 'large dataset table'],
    aliases: ['windowed-table', 'big-table'],
    capabilities: ['windowed-rows', 'aria-rowcount-setsize', 'pagination-switch'],
    suitableContexts: ['Log viewers', 'Enterprise directories', 'Transaction histories'],
    discouragedContexts: [
      'Small <100-row datasets (native pagination or plain table is simpler and more accessible)',
    ],
    misuseWarnings: [
      'Virtualized tables break browser Ctrl+F and require aria-rowcount / aria-rowindex attributes accurately.',
    ],
    directionAdaptationNotes:
      'Consistent row heights simplify windowing calculations across densities.',
    contentSlots: [
      {
        name: 'windowedRows',
        description: 'Rendered viewport slice with total rowcount.',
        required: true,
        acceptedContent: 'Indexed rows',
      },
      {
        name: 'pager',
        description: 'Pagination fallback for URL-addressable navigation.',
        required: false,
        acceptedContent: 'Pagination bar',
      },
    ],
    variants: [
      {
        id: 'paginated',
        label: 'Paginated (Default)',
        purpose: 'Preserves Ctrl+F, bookmarking, and predictable scroll.',
      },
      {
        id: 'virtualized',
        label: 'Virtualized',
        purpose: 'Only when row counts genuinely justify windowing.',
      },
    ],
    interactionComplexity: 'HIGH',
    interactionStates: [
      {
        state: 'window-loading',
        trigger: 'Scroll/page fetch',
        visualCue: 'Stable skeleton height preventing layout shift',
      },
    ],
    compositionRelations: [
      { targetId: 'CMP-NAV-PAGINATION', relation: 'optional-child', required: false },
      { targetId: 'CMP-DATA-ASYNC-STATES', relation: 'contains', required: true },
    ],
    accessibility: tableBaseA11y(false, [
      'Accurate aria-rowcount/aria-rowindex on windowed virtual rows',
    ]),
    responsiveBehavior:
      'Scrolls horizontally inside container; pagination controls simplify on mobile.',
    tokenDependencies: TOKEN_PRESETS.table,
    evidenceRefs: ['EVID-DOM-001', 'EVID-A11Y-005'],
    antiPatternRefs: ['ANTI-RSP-003'],
    externalReferenceIds: ['OS-DASH-03', 'OS-DASH-04'],
    runtimeDependencies: [
      {
        packageName: '@tanstack/react-virtual',
        scope: 'optional-peer',
        candidateId: 'OS-DASH-04',
        spdxId: 'MIT',
        installedInWorkspace: false,
        reason:
          'Approved Tier 1 headless virtualization only when large continuous scroll is justified.',
      },
    ],
  }),
];
