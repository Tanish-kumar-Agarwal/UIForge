import type { ComponentMetadataOverride } from './overrides-types.js';
import { cst, cx, ex, p } from './overrides-types.js';

export const OVERRIDES_TABLES_CHARTS_CARDS_PRICING_TEST: Readonly<
  Record<string, ComponentMetadataOverride>
> = {
  // ---- TABLES (7) ----
  'CMP-TBL-BASIC-DATA': {
    functionalSynonyms: [
      'semantic html table',
      'static data table',
      'simple table',
      'read-only table',
    ],
    visualCharacteristics: ['structured', 'flat', 'restrained'],
    serverClientSuitability: 'SERVER_SAFE',
    props: [
      p('caption', 'string', true, 'Concise visible or screen-reader table title.', {
        a11y: 'Rendered in native <caption>.',
      }),
      p(
        'columns',
        'ReadonlyArray<{ key: string; header: string; numeric?: boolean }>',
        true,
        'Column headers with optional numeric alignment.',
      ),
      p(
        'rows',
        'ReadonlyArray<Record<string, string | number>>',
        true,
        'Immutable row objects matching column keys.',
      ),
    ],
    variantDimensions: {
      visual: ['bordered-rows', 'striped-subtle'],
      density: ['compact', 'comfortable'],
      state: ['default', 'empty'],
      incompatibleCombinations: [
        'Using role="grid" on a static read-only table adds unnecessary keyboard complexity.',
      ],
    },
    responsive: {
      reflowStrategy: 'LOCALIZED_SCROLL_2D',
      narrowContainerAdaptation:
        'Wraps table in keyboard-focusable horizontal scroll container preserving tabular comparison.',
      mobileBehavior:
        'Retains aligned column headers inside localized scroll region rather than collapsing to ambiguous cards.',
      overflowStrategy: 'overflow-x: auto strictly on wrapper, never document body.',
    },
    a11yCapabilities: ['screen-reader-table', 'accessible-naming', 'non-color-status'],
    complexityDims: cx('LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'MEDIUM'),
    complexityRationale:
      'Pure semantic HTML table with zero JS dependencies and clean localized scroll wrapper.',
    usageExample: ex(
      'Invoice line-item breakdown',
      'Display 6 static invoice line items with right-aligned currency amounts.',
      'caption, 4 columns (Item, Qty, Unit Price, Total), and 6 row objects.',
      { columnCount: 4, numericColumns: 3 },
      'Screen readers navigate row/column headers natively with tabular-nums alignment.',
      {
        antiUse:
          'Do not force complex multi-axis interactive editing into a static <table> without proper grid semantics.',
      },
    ),
  },
  'CMP-TBL-SORTABLE': {
    functionalSynonyms: ['sortable data table', 'ordered table', 'column sorting'],
    visualCharacteristics: ['structured', 'high-density', 'flat'],
    serverClientSuitability: 'HYBRID',
    props: [
      p(
        'columns',
        'ReadonlyArray<{ key: string; header: string; sortable?: boolean }>',
        true,
        'Column definitions indicating sortable headers.',
      ),
      p('sortKey', 'string | null', false, 'Active sorted column key.', { controlMode: 'DUAL' }),
      p(
        'sortDirection',
        "'ascending' | 'descending' | 'none'",
        false,
        'Maps directly to aria-sort on active <th>.',
        {
          allowedValues: ['ascending', 'descending', 'none'],
          defaultValue: 'none',
          controlMode: 'DUAL',
        },
      ),
      p(
        'onSortChange',
        '(key: string, dir: "ascending" | "descending") => void',
        true,
        'Invoked when header sort button activates.',
      ),
    ],
    variantDimensions: {
      density: ['compact', 'default'],
      interaction: ['single-column-sort', 'server-driven-sort'],
      state: ['unsorted', 'ascending', 'descending'],
      incompatibleCombinations: ['Non-focusable <th> click handlers break keyboard sorting.'],
    },
    responsive: {
      reflowStrategy: 'LOCALIZED_SCROLL_2D',
      narrowContainerAdaptation:
        'Keeps sortable buttons accessible inside horizontally scrollable container.',
      overflowStrategy: 'Sticky first column optional within bounded wrapper.',
    },
    a11yCapabilities: [
      'keyboard-operable',
      'screen-reader-table',
      'live-region',
      'non-color-status',
      'touch-friendly-target',
    ],
    complexityDims: cx('MEDIUM', 'MEDIUM', 'MEDIUM', 'LOW', 'MEDIUM', 'MEDIUM', 'MEDIUM'),
    complexityRationale:
      'Interactive <button> inside <th>, aria-sort synchronization, and polite sort announcements.',
    usageExample: ex(
      'Financial ledger sortable by date or amount',
      'Let analysts reorder transaction rows deterministically via header buttons.',
      'sortKey="amount", sortDirection="descending".',
      { sortKey: 'amount', sortDirection: 'descending' },
      'Updates aria-sort on active <th> and announces new sort order politely.',
      { antiUse: 'Never attach sort handlers directly to unlabelled SVG chevrons.' },
    ),
  },
  'CMP-TBL-FILTERABLE': {
    functionalSynonyms: ['searchable table', 'filtered table', 'data table with filters'],
    visualCharacteristics: ['structured', 'high-density', 'restrained'],
    serverClientSuitability: 'CLIENT_INTERACTIVE',
    props: [
      p('query', 'string', false, 'Optional free-text filter applied to designated columns.', {
        controlMode: 'DUAL',
      }),
      p('filters', 'Record<string, string[]>', false, 'Structured facet filters.', {
        controlMode: 'DUAL',
      }),
      p(
        'emptyState',
        'Slot<EmptyState>',
        true,
        'Actionable zero-match view with Clear Filters control.',
      ),
    ],
    variantDimensions: {
      layout: ['toolbar-above', 'inline-column-filters'],
      density: ['compact', 'default'],
      state: ['unfiltered', 'filtered', 'empty-no-match'],
      incompatibleCombinations: [
        'Hiding total matched vs unfiltered row counts causes misinterpretation.',
      ],
    },
    responsive: {
      reflowStrategy: 'LOCALIZED_SCROLL_2D',
      narrowContainerAdaptation: 'Stacks filter toolbar above localized 2D table scroll region.',
      overflowStrategy: 'Filters wrap or move to drawer; table scrolls independently.',
    },
    a11yCapabilities: [
      'keyboard-operable',
      'screen-reader-table',
      'live-region',
      'form-error-identification',
    ],
    complexityDims: cx('MEDIUM', 'MEDIUM', 'MEDIUM', 'LOW', 'MEDIUM', 'MEDIUM', 'HIGH'),
    complexityRationale:
      'Unites filter state composition, live count reporting, and zero-match recovery.',
    usageExample: ex(
      'Filtered audit log table',
      'Filter security events by severity and actor name.',
      'Facet filters plus toolbar search and explicit Reset control.',
      { hasReset: true, filterCount: 2 },
      'Reports "Showing X of Y events" politely without dropping keyboard focus.',
      { antiUse: 'Avoid discarding active filters silently during background refreshes.' },
    ),
  },
  'CMP-TBL-SELECTABLE-ROWS': {
    functionalSynonyms: ['checkbox table', 'bulk selection table', 'multi-select rows'],
    visualCharacteristics: ['structured', 'high-density', 'restrained'],
    serverClientSuitability: 'CLIENT_INTERACTIVE',
    props: [
      p('selectedIds', 'ReadonlyArray<string>', true, 'Selected row identifiers.', {
        controlMode: 'CONTROLLED',
      }),
      p('onSelectionChange', '(ids: string[]) => void', true, 'Updated selection list callback.'),
      p(
        'bulkActions',
        'ReadonlyArray<{ id: string; label: string; destructive?: boolean }>',
        false,
        'Contextual action bar shown when >=1 row selected.',
      ),
    ],
    variantDimensions: {
      layout: ['contextual-bulk-bar', 'sticky-selection-bar'],
      state: ['none-selected', 'partial-indeterminate', 'all-selected'],
      incompatibleCombinations: [
        'Bulk destructive action without confirmation risks irreversible mass deletion.',
      ],
    },
    responsive: {
      reflowStrategy: 'LOCALIZED_SCROLL_2D',
      narrowContainerAdaptation:
        'Keeps row checkboxes aligned at inline-start within horizontal scroll wrapper.',
      overflowStrategy: 'Bulk action bar wraps cleanly without hiding selected count.',
    },
    a11yCapabilities: [
      'keyboard-operable',
      'screen-reader-table',
      'accessible-naming',
      'live-region',
      'touch-friendly-target',
      'non-color-status',
    ],
    complexityDims: cx('HIGH', 'HIGH', 'MEDIUM', 'LOW', 'MEDIUM', 'HIGH', 'MEDIUM'),
    complexityRationale:
      'Indeterminate select-all state, cross-page selection clarity, and bulk action focus management.',
    usageExample: ex(
      'Invoice approval queue with bulk actions',
      'Select multiple pending invoices and export or approve in one batch.',
      'selectedIds with accessible per-row checkbox labels naming each invoice.',
      { selectedCount: 3, hasBulkBar: true },
      'Updates indeterminate header checkbox and announces selection count clearly.',
      { antiUse: 'Never label every row checkbox identically as "Select row".' },
    ),
  },
  'CMP-TBL-COMPARISON': {
    functionalSynonyms: ['feature comparison matrix', 'side-by-side table', 'spec comparison'],
    visualCharacteristics: ['structured', 'restrained', 'high-contrast'],
    serverClientSuitability: 'SERVER_SAFE',
    props: [
      p(
        'items',
        'ReadonlyArray<{ id: string; name: string }>',
        true,
        'Compared columns (recommended 2–4 items).',
      ),
      p(
        'rows',
        'ReadonlyArray<{ group?: string; feature: string; values: string[] }>',
        true,
        'Comparable attributes with explicit Yes/No text labels.',
      ),
    ],
    variantDimensions: {
      visual: ['grouped-rows', 'highlighted-column'],
      density: ['comfortable', 'compact'],
      state: ['default', 'differences-only'],
      incompatibleCombinations: [
        'Checkmark/cross icons without accessible text hide values from screen readers.',
      ],
    },
    responsive: {
      reflowStrategy: 'LOCALIZED_SCROLL_2D',
      narrowContainerAdaptation:
        'Pins sticky attribute column inside localized horizontal scroll wrapper.',
      overflowStrategy: 'Maintains row-to-column pairing across 320px viewports.',
    },
    a11yCapabilities: ['screen-reader-table', 'accessible-naming', 'non-color-status'],
    complexityDims: cx('LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'MEDIUM', 'MEDIUM'),
    complexityRationale:
      'Semantic matrix requiring explicit text cues for boolean cells and sticky-column mobile scroll.',
    usageExample: ex(
      'Hardware or SaaS tier comparison table',
      'Compare storage, SSO, and SLA features across 3 plans transparently.',
      '3 plans x 10 factual rows using text + icons.',
      { itemCount: 3, rowCount: 10 },
      'Associates each cell with both row attribute and column plan header.',
      { antiUse: 'Never fabricate competitor metrics or omit caveats.' },
    ),
  },
  'CMP-TBL-DENSE-OPERATIONAL': {
    functionalSynonyms: [
      'financial grid',
      'data grid',
      'operational spreadsheet',
      'aria grid',
      'compact ledger',
    ],
    visualCharacteristics: ['high-density', 'structured', 'flat', 'high-contrast'],
    serverClientSuitability: 'CLIENT_INTERACTIVE',
    props: [
      p(
        'columns',
        'ReadonlyArray<GridColumnSpec>',
        true,
        'Pinned/resizable column specs with explicit numeric alignment.',
      ),
      p(
        'data',
        'ReadonlyArray<Record<string, unknown>>',
        true,
        'Row dataset managed via optional headless state engine.',
      ),
      p(
        'rowHeightPx',
        'number',
        false,
        'Consistent compact row height for predictable virtualization.',
        { defaultValue: '36', constraints: ['>= 24'] },
      ),
      p(
        'keyboardGridMode',
        'boolean',
        false,
        'Enables roving 2D cell navigation per WAI-ARIA APG Grid.',
        { defaultValue: 'true', allowedValues: ['true', 'false'] },
      ),
    ],
    variantDimensions: {
      density: ['compact', 'ultra-compact'],
      layout: ['pinned-columns', 'virtualized-rows'],
      interaction: ['read-only-grid', 'inline-editable-grid'],
      state: ['default', 'cell-focused', 'editing', 'loading', 'error'],
      incompatibleCombinations: [
        'Forcing a dense 12-column financial grid into single-column cards destroys cross-row comparison.',
      ],
    },
    responsive: {
      reflowStrategy: 'LOCALIZED_SCROLL_2D',
      narrowContainerAdaptation:
        'Keeps tabular grid structure intact inside a localized keyboard-accessible 2D scroll viewport.',
      mobileBehavior:
        'Pins primary identifier column while allowing horizontal inspection of numeric columns.',
      overflowStrategy: 'Both horizontal and vertical scroll bounded strictly to grid viewport.',
      largeScreenSuitable: true,
    },
    a11yCapabilities: [
      'keyboard-operable',
      'screen-reader-table',
      'non-color-status',
      'live-region',
      'focus-restoration',
    ],
    complexityDims: cx(
      'VERY_HIGH',
      'VERY_HIGH',
      'VERY_HIGH',
      'HIGH',
      'HIGH',
      'VERY_HIGH',
      'VERY_HIGH',
    ),
    complexityRationale:
      'Interactive ARIA grid with optional TanStack Table/Virtual integration, roving 2D focus, pinning, numeric precision, and 2D scroll.',
    usageExample: ex(
      'High-density financial operations table',
      'Inspect and compare 10,000 live portfolio positions using keyboard arrows and tabular figures.',
      '10 pinned/scrollable columns, @tanstack/react-table (optional uninstalled dep), rowHeightPx=36.',
      { rowHeightPx: 36, keyboardGridMode: true },
      'Delivers predictable arrow-key cell navigation without losing tabular alignment on smaller screens.',
      { antiUse: 'Do not use ARIA role="grid" when a simple static <table> satisfies the need.' },
    ),
    compatibilityConstraints: [
      cst(
        'CMP-CST-GRID-DEP',
        'DEPENDENCY',
        'PREFERENCE',
        'Optional @tanstack/react-table',
        'Headless table package is NOT installed in this workspace; requires explicit approval before installation.',
        { ruleType: 'dependency-approval-required', value: '@tanstack/react-table' },
      ),
      cst(
        'CMP-CST-GRID-2D',
        'RUNTIME',
        'HARD_INCOMPATIBILITY',
        'Wide financial matrix',
        'Requires localized 2D scroll container rather than forced card reflow.',
        { ruleType: 'requires-2d-scroll-container' },
      ),
    ],
  },
  'CMP-TBL-PAGINATED-VIRTUAL': {
    functionalSynonyms: ['virtualized table', 'large dataset table', 'windowed table'],
    visualCharacteristics: ['high-density', 'structured', 'flat'],
    serverClientSuitability: 'CLIENT_INTERACTIVE',
    props: [
      p('totalRowCount', 'number', true, 'Authoritative total row count from API or array.'),
      p(
        'mode',
        "'paginated' | 'virtualized'",
        true,
        'Selects discrete pages or windowed DOM rendering.',
        { allowedValues: ['paginated', 'virtualized'], defaultValue: 'paginated' },
      ),
      p('pageSize', 'number', false, 'Rows per page in paginated mode.', {
        defaultValue: '50',
        constraints: ['1 <= pageSize <= 500'],
      }),
    ],
    variantDimensions: {
      layout: ['paginated', 'virtualized'],
      density: ['compact', 'default'],
      state: ['loading-page', 'ready', 'empty'],
      incompatibleCombinations: [
        'Virtualizing rows without aria-rowcount/aria-rowindex breaks screen-reader position context.',
      ],
    },
    responsive: {
      reflowStrategy: 'LOCALIZED_SCROLL_2D',
      narrowContainerAdaptation:
        'Localized horizontal + vertical window with clear row count readout.',
      overflowStrategy: 'Explicit height container for virtualized mode.',
    },
    a11yCapabilities: [
      'keyboard-operable',
      'screen-reader-table',
      'live-region',
      'touch-friendly-target',
    ],
    complexityDims: cx('HIGH', 'HIGH', 'VERY_HIGH', 'HIGH', 'HIGH', 'HIGH', 'HIGH'),
    complexityRationale:
      'Windowed rendering, scroll restoration, aria-rowcount integrity, and optional @tanstack/react-virtual dependency.',
    usageExample: ex(
      '100k-row audit log viewer',
      'Scroll smoothly through large datasets without exhausting browser DOM nodes.',
      'mode="virtualized", totalRowCount=100000, optional @tanstack/react-virtual.',
      { mode: 'virtualized', totalRowCount: 100000 },
      'Keeps DOM bounded while exposing total row count and current viewport range.',
      {
        antiUse: 'Do not virtualize a 25-row table where native scrolling and Ctrl+F work better.',
      },
    ),
    compatibilityConstraints: [
      cst(
        'CMP-CST-VIRT-DEP',
        'DEPENDENCY',
        'PREFERENCE',
        'Optional @tanstack/react-virtual',
        'Virtualization library is NOT installed locally; approval required before installation.',
        { ruleType: 'dependency-approval-required', value: '@tanstack/react-virtual' },
      ),
    ],
  },

};
