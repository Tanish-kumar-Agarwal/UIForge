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

  // ---- CHARTS (7) ----
  'CMP-CHRT-LINE-SERIES': {
    functionalSynonyms: ['time series chart', 'line graph', 'trend chart', 'temporal line chart'],
    visualCharacteristics: ['structured', 'restrained', 'geometric'],
    serverClientSuitability: 'CLIENT_INTERACTIVE',
    props: [
      p(
        'series',
        'ReadonlyArray<{ name: string; points: Array<{ x: string; y: number }> }>',
        true,
        'Ordered time-series data points.',
      ),
      p('unit', 'string', true, 'Explicit Y-axis unit label (e.g., USD, ms, %).'),
      p(
        'summaryText',
        'string',
        true,
        'Screen-reader text summary describing key trend and range.',
        { a11y: 'Required alongside companion data table.' },
      ),
      p(
        'showDataTableFallback',
        'boolean',
        false,
        'Exposes toggleable semantic HTML table equivalent.',
        { defaultValue: 'true', allowedValues: ['true', 'false'] },
      ),
    ],
    variantDimensions: {
      visual: ['multi-series', 'single-series-markers'],
      interaction: ['static-labeled', 'tooltip-inspectable'],
      state: ['loading', 'populated', 'empty', 'error'],
      incompatibleCombinations: ['Color-only series differentiation fails WCAG SC 1.4.1.'],
    },
    responsive: {
      reflowStrategy: 'FLUID_SCALE',
      narrowContainerAdaptation:
        'Thins X-axis ticks cleanly while keeping units and summary readable.',
      overflowStrategy: 'Scales SVG/canvas proportionally without clipped labels.',
    },
    a11yCapabilities: [
      'non-color-status',
      'screen-reader-chart-summary',
      'text-alternative',
      'reduced-motion-safe',
    ],
    complexityDims: cx('MEDIUM', 'MEDIUM', 'HIGH', 'MEDIUM', 'MEDIUM', 'HIGH', 'MEDIUM'),
    complexityRationale:
      'Axis formatting, multi-series marker shapes, non-color distinction, and accessible summary table pairing.',
    usageExample: ex(
      'Monthly revenue time-series visualization',
      'Display 12-month revenue trend with solid/dashed lines and companion table.',
      '2 series (Actual, Forecast), unit="USD", descriptive summaryText.',
      { unit: 'USD', showDataTableFallback: true },
      'Renders honest continuous scale, non-color markers, and accessible summary.',
      {
        antiUse:
          'Never truncate gaps in missing time buckets silently without indicating broken intervals.',
      },
    ),
  },
  'CMP-CHRT-BAR-COMPARISON': {
    functionalSynonyms: [
      'categorical bar chart',
      'column chart',
      'bar graph',
      'category comparison chart',
    ],
    visualCharacteristics: ['structured', 'geometric', 'high-contrast'],
    serverClientSuitability: 'CLIENT_INTERACTIVE',
    props: [
      p(
        'categories',
        'ReadonlyArray<{ label: string; value: number }>',
        true,
        'Discrete categories mapped to honest zero-baseline bars.',
      ),
      p(
        'orientation',
        "'vertical' | 'horizontal'",
        false,
        'Horizontal recommended for long category labels.',
        { defaultValue: 'vertical', allowedValues: ['vertical', 'horizontal'] },
      ),
      p(
        'summaryText',
        'string',
        true,
        'Plain-language quantitative summary for assistive technology.',
      ),
    ],
    variantDimensions: {
      visual: ['grouped', 'stacked'],
      layout: ['vertical', 'horizontal'],
      state: ['loading', 'populated', 'empty'],
      incompatibleCombinations: [
        'Non-zero baseline on bar charts visually distorts proportional magnitude.',
      ],
    },
    responsive: {
      reflowStrategy: 'FLUID_SCALE',
      narrowContainerAdaptation:
        'Switches long-label vertical bars to horizontal bars on narrow containers.',
      overflowStrategy: 'Prevents rotated overlapping tick labels.',
    },
    a11yCapabilities: [
      'non-color-status',
      'screen-reader-chart-summary',
      'text-alternative',
      'reduced-motion-safe',
    ],
    complexityDims: cx('LOW', 'LOW', 'MEDIUM', 'MEDIUM', 'LOW', 'MEDIUM', 'MEDIUM'),
    complexityRationale:
      'Clean discrete encoding; zero baseline and long-label horizontal pivot keep readability solid.',
    usageExample: ex(
      'Quarterly regional sales bar comparison',
      'Compare Q4 sales across 5 regions starting strictly at zero.',
      '5 region values, orientation="horizontal" on mobile, summaryText.',
      { orientation: 'horizontal' },
      'Bar lengths match exact ratios with direct value labels.',
      {
        antiUse:
          'Do not use a bar chart for continuous dense temporal trends where a line fits better.',
      },
    ),
  },
  'CMP-CHRT-AREA-VOLUME': {
    functionalSynonyms: ['area chart', 'stacked area', 'cumulative volume graph'],
    visualCharacteristics: ['layered', 'geometric', 'restrained'],
    serverClientSuitability: 'CLIENT_INTERACTIVE',
    props: [
      p(
        'series',
        'ReadonlyArray<SeriesPoints>',
        true,
        'Ordered volume series (recommended <= 4 stacked layers).',
      ),
      p('stacked', 'boolean', false, 'Sums layers cumulatively when true.', {
        defaultValue: 'false',
        allowedValues: ['true', 'false'],
      }),
      p('summaryText', 'string', true, 'Accessible description of total and leading contributors.'),
    ],
    variantDimensions: {
      visual: ['translucent-fill', 'patterned-stacked'],
      interaction: ['static', 'crosshair-inspect'],
      state: ['populated', 'empty', 'loading'],
      incompatibleCombinations: [
        'Stacking >5 categories makes inner band heights hard to read accurately.',
      ],
    },
    responsive: {
      reflowStrategy: 'FLUID_SCALE',
      narrowContainerAdaptation:
        'Simplifies legend above chart and maintains readable stroke contrast.',
      overflowStrategy: 'Wraps legend items without truncating labels.',
    },
    a11yCapabilities: [
      'non-color-status',
      'screen-reader-chart-summary',
      'text-alternative',
      'reduced-motion-safe',
    ],
    complexityDims: cx('MEDIUM', 'MEDIUM', 'HIGH', 'MEDIUM', 'MEDIUM', 'HIGH', 'MEDIUM'),
    complexityRationale:
      'Layer contrast management, pattern/stroke fallback, and stacked total explanation.',
    usageExample: ex(
      'Monthly bandwidth volume over time',
      'Visualize total ingress vs egress GB volume over 30 days.',
      '2 time-series layers with distinct fill opacity and stroke patterns.',
      { stacked: true },
      'Communicates aggregate volume honestly alongside companion table.',
      { antiUse: 'Avoid overlapping unstacked opaque areas that hide lower series.' },
    ),
  },
  'CMP-CHRT-PART-TO-WHOLE': {
    functionalSynonyms: ['pie chart', 'donut chart', 'proportion chart', 'composition share'],
    visualCharacteristics: ['geometric', 'minimal', 'restrained'],
    serverClientSuitability: 'CLIENT_INTERACTIVE',
    props: [
      p(
        'slices',
        'ReadonlyArray<{ label: string; value: number }>',
        true,
        'Mutually exclusive parts summing to 100% (recommended <= 5 slices).',
      ),
      p('variant', "'donut' | 'pie'", false, 'Ring or filled circle encoding.', {
        defaultValue: 'donut',
        allowedValues: ['donut', 'pie'],
      }),
      p('summaryText', 'string', true, 'Accessible summary listing slice shares.'),
    ],
    variantDimensions: {
      visual: ['donut', 'pie'],
      state: ['populated', 'empty'],
      incompatibleCombinations: [
        'Comparing >5 slices via angle alone degrades perceptual accuracy vs bar chart.',
      ],
    },
    responsive: {
      reflowStrategy: 'STACK',
      narrowContainerAdaptation: 'Places percentage legend list below chart on narrow viewports.',
      overflowStrategy: 'Explicit numeric labels prevent cramped callouts.',
    },
    a11yCapabilities: [
      'non-color-status',
      'screen-reader-chart-summary',
      'text-alternative',
      'reduced-motion-safe',
    ],
    complexityDims: cx('LOW', 'LOW', 'LOW', 'MEDIUM', 'LOW', 'MEDIUM', 'LOW'),
    complexityRationale:
      'Simple proportion math; legend/pattern labelling and 5-slice limit keep it accurate.',
    usageExample: ex(
      'Budget share donut breakdown',
      'Show allocation across 4 cost categories summing to 100%.',
      '4 non-negative category slices with direct percent labels.',
      { variant: 'donut' },
      'Renders clear proportional arcs paired with exact numeric legend.',
      {
        antiUse:
          'Never encode time series or overlapping non-exclusive shares in a pie/donut chart.',
      },
    ),
  },
  'CMP-CHRT-SCATTER-CORRELATION': {
    functionalSynonyms: ['scatter plot', 'correlation chart', 'xy plot', 'bubble distribution'],
    visualCharacteristics: ['high-density', 'geometric', 'structured'],
    serverClientSuitability: 'CLIENT_INTERACTIVE',
    props: [
      p(
        'points',
        'ReadonlyArray<{ x: number; y: number; group?: string; label?: string }>',
        true,
        'Paired numerical observations.',
      ),
      p('xLabel', 'string', true, 'X-axis metric label and unit.'),
      p('yLabel', 'string', true, 'Y-axis metric label and unit.'),
      p(
        'summaryText',
        'string',
        true,
        'States correlation direction/outliers without claiming causation.',
      ),
    ],
    variantDimensions: {
      visual: ['hollow-markers', 'grouped-shapes'],
      interaction: ['inspect-point', 'brush-filter'],
      state: ['populated', 'sparse', 'overplotted'],
      incompatibleCombinations: [
        'Implying causation from correlation in chart titles misleads analytical readers.',
      ],
    },
    responsive: {
      reflowStrategy: 'FLUID_SCALE',
      narrowContainerAdaptation:
        'Adapts marker radius and tick count while preserving numeric axis units.',
      overflowStrategy: 'Bounds axis ticks cleanly inside SVG viewBox.',
    },
    a11yCapabilities: [
      'non-color-status',
      'screen-reader-chart-summary',
      'text-alternative',
      'reduced-motion-safe',
    ],
    complexityDims: cx('HIGH', 'MEDIUM', 'HIGH', 'MEDIUM', 'MEDIUM', 'HIGH', 'MEDIUM'),
    complexityRationale:
      'Two quantitative axes, overplotting opacity/shape handling, and outlier accessibility summaries.',
    usageExample: ex(
      'Latency vs payload size scatter plot',
      'Examine correlation between API payload KB and p95 latency ms.',
      'Paired points with shape-coded environment groups and outlier note.',
      { xLabel: 'Payload (KB)', yLabel: 'Latency (ms)' },
      'Plots observations transparently with non-color shape differentiation.',
      {
        antiUse:
          'Do not plot discrete ordinal categories when a box/bar chart communicates better.',
      },
    ),
  },
  'CMP-CHRT-DISTRIBUTION': {
    functionalSynonyms: ['histogram', 'box plot', 'frequency distribution', 'spread chart'],
    visualCharacteristics: ['structured', 'geometric', 'high-density'],
    serverClientSuitability: 'CLIENT_INTERACTIVE',
    props: [
      p(
        'buckets',
        'ReadonlyArray<{ range: string; count: number }>',
        true,
        'Contiguous equal-width distribution bins.',
      ),
      p(
        'percentiles',
        '{ p50: number; p95: number; p99?: number }',
        false,
        'Optional verified quantile callouts.',
      ),
      p('summaryText', 'string', true, 'Accessible description of median, spread, and skew.'),
    ],
    variantDimensions: {
      visual: ['histogram', 'box-whisker'],
      state: ['populated', 'empty'],
      incompatibleCombinations: [
        'Unequal bin widths without density normalization distort apparent skew.',
      ],
    },
    responsive: {
      reflowStrategy: 'FLUID_SCALE',
      narrowContainerAdaptation:
        'Re-samples axis tick labels and places quantile summary beneath plot.',
      overflowStrategy: 'Contiguous bars preserve exact width scaling.',
    },
    a11yCapabilities: [
      'non-color-status',
      'screen-reader-chart-summary',
      'text-alternative',
      'reduced-motion-safe',
    ],
    complexityDims: cx('MEDIUM', 'LOW', 'HIGH', 'MEDIUM', 'MEDIUM', 'HIGH', 'MEDIUM'),
    complexityRationale:
      'Statistical bin accuracy and clear summary of central tendency and tail outliers.',
    usageExample: ex(
      'API response-time distribution histogram',
      'Inspect latency skew and p95 tail across 10ms bins.',
      'Equal-width 10ms buckets and verified p50/p95 summary.',
      { binWidthMs: 10 },
      'Reveals tail distribution honestly without smoothing away real spikes.',
      { antiUse: 'Do not rely on averages alone when bimodal or skewed distributions matter.' },
    ),
  },
  'CMP-CHRT-KPI-TREND': {
    functionalSynonyms: ['sparkline', 'inline trend chart', 'mini line chart', 'kpi trend'],
    visualCharacteristics: ['minimal', 'restrained', 'geometric'],
    serverClientSuitability: 'CLIENT_INTERACTIVE',
    props: [
      p('values', 'ReadonlyArray<number>', true, 'Compact ordered numeric trend values.'),
      p(
        'ariaLabel',
        'string',
        true,
        'Concise trend summary including direction and start/end values.',
      ),
      p(
        'colorIntent',
        "'neutral' | 'positive' | 'negative'",
        false,
        'Semantic tone paired with directional text/icon.',
        { defaultValue: 'neutral', allowedValues: ['neutral', 'positive', 'negative'] },
      ),
    ],
    variantDimensions: {
      visual: ['line-only', 'subtle-area'],
      size: ['inline', 'card-footer'],
      state: ['populated', 'flat', 'missing-data'],
      incompatibleCombinations: [
        'Sparklines alone without explicit numeric value and timeframe mislead readers.',
      ],
    },
    responsive: {
      reflowStrategy: 'FLUID_SCALE',
      narrowContainerAdaptation:
        'Compresses gracefully inside metric cards without colliding with KPI value.',
      overflowStrategy: 'Zero axes clutter; fixed aspect ratio.',
    },
    a11yCapabilities: [
      'non-color-status',
      'screen-reader-chart-summary',
      'text-alternative',
      'reduced-motion-safe',
    ],
    complexityDims: cx('LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'LOW'),
    complexityRationale:
      'Lightweight inline SVG trend enhancer with zero required external charting library.',
    usageExample: ex(
      'Metric card 14-day sparkline',
      'Augment an authoritative numeric KPI with a compact directional trend.',
      '14 daily values and explicit ariaLabel with start, end, and timeframe.',
      { colorIntent: 'neutral' },
      'Enhances scannability inside KPI card without requiring interactive axes.',
      {
        antiUse: 'Never replace a full analytical line chart when users must inspect exact dates.',
      },
    ),
  },

  // ---- CARDS (7) ----
  'CMP-CARD-CONTENT': {
    functionalSynonyms: ['article card', 'editorial card', 'blog preview card'],
    visualCharacteristics: ['structured', 'spacious', 'editorial'],
    serverClientSuitability: 'SERVER_SAFE',
    props: [
      p('title', 'string', true, 'Card heading rendered at section-appropriate level.'),
      p('excerpt', 'string', true, 'Short readable summary text.'),
      p('href', 'string', true, 'Primary destination link (avoid nested conflicting links).'),
      p('meta', 'string', false, 'Optional factual date or category label.'),
    ],
    variantDimensions: {
      visual: ['bordered', 'flat-surface'],
      layout: ['vertical', 'horizontal-list'],
      state: ['default', 'hover-focus'],
    },
    responsive: {
      reflowStrategy: 'STACK',
      narrowContainerAdaptation: 'Stacks cleanly in 1-column mobile feed and expands in CSS grid.',
      overflowStrategy: 'Handles long translated titles without fixed pixel height clipping.',
    },
    a11yCapabilities: ['accessible-naming', 'keyboard-operable', 'text-alternative'],
    complexityDims: cx('LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'LOW'),
    complexityRationale:
      'Simple semantic <article> card with single unambiguous link focus target.',
    usageExample: ex(
      'Engineering blog article card',
      'Present article title, factual publish date, and concise excerpt.',
      'title, meta="2026-11-10", excerpt, and href.',
      { layout: 'vertical' },
      'Clean heading-to-body rhythm with visible focus ring around primary link.',
      { antiUse: 'Avoid wrapping every paragraph on a page inside bordered cards.' },
    ),
  },
  'CMP-CARD-PRODUCT': {
    functionalSynonyms: ['shop card', 'catalog item card', 'sku card', 'store product card'],
    visualCharacteristics: ['structured', 'spacious', 'high-contrast'],
    serverClientSuitability: 'HYBRID',
    props: [
      p('title', 'string', true, 'Product name supporting multi-line translated titles.'),
      p('priceDisplay', 'string', true, 'Formatted verified price string (never fabricated).'),
      p(
        'image',
        '{ src: string; alt: string }',
        true,
        'Authorized product image inside intrinsic aspect-ratio box.',
      ),
      p('href', 'string', true, 'Link to product detail page.'),
      p('availabilityLabel', 'string', false, 'Verified stock status text (not color-only).'),
    ],
    variantDimensions: {
      visual: ['bordered', 'minimal-flat'],
      density: ['compact-grid', 'spacious-luxury'],
      state: ['in-stock', 'out-of-stock', 'loading'],
    },
    responsive: {
      reflowStrategy: 'STACK',
      narrowContainerAdaptation:
        'Supports 1–2 column mobile grid with generous touch targets and zero title truncation cutoffs.',
      overflowStrategy: 'Wraps long translated product names across lines naturally.',
      touchFriendly: true,
    },
    a11yCapabilities: [
      'accessible-naming',
      'keyboard-operable',
      'text-alternative',
      'non-color-status',
      'touch-friendly-target',
    ],
    complexityDims: cx('MEDIUM', 'LOW', 'MEDIUM', 'LOW', 'LOW', 'MEDIUM', 'MEDIUM'),
    complexityRationale:
      'Balances aspect-ratio image framing, multi-line translated title resilience, and optional quick-add action.',
    usageExample: ex(
      'Consumer storefront product card',
      'Browse catalog items smoothly on touch devices with long localized names.',
      'title, verified priceDisplay, authorized image, and availabilityLabel.',
      { density: 'spacious-luxury' },
      'Wraps multi-line localized names without pushing action buttons out of alignment.',
      { antiUse: 'Never fabricate ratings, discounts, or "Only 2 left!" urgency labels.' },
    ),
  },
  'CMP-CARD-SUMMARY': {
    functionalSynonyms: ['overview card', 'info summary box', 'highlight summary'],
    visualCharacteristics: ['minimal', 'flat', 'structured'],
    serverClientSuitability: 'SERVER_SAFE',
    props: [
      p('title', 'string', true, 'Concise summary heading.'),
      p('points', 'ReadonlyArray<string>', true, 'Brief bulleted or paragraph summary items.'),
    ],
    variantDimensions: { visual: ['subtle', 'accent-rule'], density: ['compact', 'comfortable'] },
    responsive: {
      reflowStrategy: 'STACK',
      narrowContainerAdaptation: 'Full container width on narrow viewports.',
      overflowStrategy: 'Natural vertical growth.',
    },
    a11yCapabilities: ['accessible-naming'],
    complexityDims: cx('LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'LOW'),
    complexityRationale: 'Static non-interactive summary container.',
    usageExample: ex(
      'Checkout step overview summary',
      'Summarize selected shipping option succinctly on review screen.',
      'title="Shipping" and 2 factual summary lines.',
      { visual: 'subtle' },
      'Displays clear scannable context without pretending to be clickable.',
      { antiUse: 'Avoid making static summary cards appear interactive with hover lifts.' },
    ),
  },
  'CMP-CARD-METRIC': {
    functionalSynonyms: ['kpi card', 'stat card', 'metric tile', 'dashboard kpi'],
    visualCharacteristics: ['structured', 'high-density', 'flat'],
    serverClientSuitability: 'SERVER_SAFE',
    props: [
      p('label', 'string', true, 'Unambiguous metric name.'),
      p('value', 'string', true, 'Formatted verified numeric value with tabular-nums.'),
      p(
        'deltaLabel',
        'string',
        false,
        'Optional verified period-over-period delta with direction text.',
      ),
      p('timeframe', 'string', true, 'Explicit measurement window (e.g., "Last 30 days").'),
    ],
    variantDimensions: {
      visual: ['plain', 'with-sparkline'],
      density: ['compact', 'standard'],
      state: ['loaded', 'loading', 'stale'],
    },
    responsive: {
      reflowStrategy: 'STACK',
      narrowContainerAdaptation: 'Uses responsive grid minmax() so KPI numerals never clip.',
      overflowStrategy: 'tabular-nums prevents jitter across refreshes.',
    },
    a11yCapabilities: ['non-color-status', 'text-alternative'],
    complexityDims: cx('LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'LOW'),
    complexityRationale: 'Focused display tile enhanced optionally by inline KPI sparkline.',
    usageExample: ex(
      'Dashboard KPI metric tile',
      'Present monthly recurring revenue with explicit timeframe and change text.',
      'label="MRR", value="$42,100", deltaLabel="+4.2% vs prior month", timeframe="30d".',
      { label: 'MRR', timeframe: '30d' },
      'Communicates delta direction via arrow/text plus color, never color alone.',
      {
        antiUse:
          'Never omit the measurement timeframe or show green/red delta arrows without text.',
      },
    ),
  },
  'CMP-CARD-MEDIA': {
    functionalSynonyms: ['media tile', 'gallery card', 'video preview card'],
    visualCharacteristics: ['spacious', 'expressive', 'layered'],
    serverClientSuitability: 'SERVER_SAFE',
    props: [
      p('aspectRatio', "'16/9' | '4/3' | '1/1'", false, 'Intrinsic CLS-free media box ratio.', {
        defaultValue: '16/9',
        allowedValues: ['16/9', '4/3', '1/1'],
      }),
      p('caption', 'string', true, 'Descriptive title or caption beneath media.'),
      p('mediaAlt', 'string', true, 'Alt text describing informative visual content.'),
    ],
    variantDimensions: {
      layout: ['caption-below', 'overlay-caption'],
      size: ['compact', 'featured'],
    },
    responsive: {
      reflowStrategy: 'FLUID_SCALE',
      narrowContainerAdaptation: 'Maintains aspect ratio cleanly across mobile and desktop grids.',
      overflowStrategy: 'object-cover inside bounded aspect container.',
    },
    a11yCapabilities: ['text-alternative', 'accessible-naming'],
    complexityDims: cx('LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'LOW'),
    complexityRationale: 'Static media frame preventing cumulative layout shifts.',
    usageExample: ex(
      'Case-study gallery media card',
      'Showcase authorized project photography at stable 16:9 ratio.',
      'aspectRatio="16/9", mediaAlt, and short caption.',
      { aspectRatio: '16/9' },
      'Reserves intrinsic height prior to image load.',
      { antiUse: 'Avoid placing un-scrimmed white captions over bright photography.' },
    ),
  },
  'CMP-CARD-ACTION': {
    functionalSynonyms: ['cta card', 'quick action card', 'task card'],
    visualCharacteristics: ['structured', 'high-contrast', 'restrained'],
    serverClientSuitability: 'HYBRID',
    props: [
      p('title', 'string', true, 'Clear action title.'),
      p('description', 'string', true, 'Short explanation of what the action achieves.'),
      p('actionLabel', 'string', true, 'Explicit verb label on button or link.'),
    ],
    variantDimensions: {
      visual: ['outlined', 'surface-tinted'],
      layout: ['inline-action', 'stacked-action'],
    },
    responsive: {
      reflowStrategy: 'STACK',
      narrowContainerAdaptation: 'Places primary action full-width at bottom on narrow screens.',
      overflowStrategy: 'Natural height growth.',
      touchFriendly: true,
    },
    a11yCapabilities: ['keyboard-operable', 'accessible-naming', 'touch-friendly-target'],
    complexityDims: cx('LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'LOW'),
    complexityRationale: 'Clear single-action container with unambiguous link/button semantics.',
    usageExample: ex(
      'Workspace onboarding quick-action card',
      'Guide new users to connect their repository in one click.',
      'title, description, and explicit action button "Connect repository".',
      { layout: 'stacked-action' },
      'Uses distinct <button> or <a> semantics matching action vs navigation.',
      { antiUse: 'Never nest multiple clickable buttons inside an outer clickable card.' },
    ),
  },
  'CMP-CARD-SELECTABLE': {
    functionalSynonyms: ['choice card', 'plan selector card', 'radio card', 'option card'],
    visualCharacteristics: ['structured', 'restrained', 'high-contrast'],
    serverClientSuitability: 'CLIENT_INTERACTIVE',
    props: [
      p('name', 'string', true, 'Shared radio/checkbox group name.'),
      p('value', 'string', true, 'Machine value emitted on selection.'),
      p('label', 'string', true, 'Option heading associated with native control.'),
      p('selected', 'boolean', true, 'Current selection state.', {
        controlMode: 'CONTROLLED',
        allowedValues: ['true', 'false'],
      }),
    ],
    variantDimensions: {
      interaction: ['single-select-radio', 'multi-select-checkbox'],
      state: ['unselected', 'selected', 'focus-visible', 'disabled'],
    },
    responsive: {
      reflowStrategy: 'STACK',
      narrowContainerAdaptation: 'Full-width stacked cards with generous tap area.',
      overflowStrategy: 'Wraps descriptive text cleanly.',
      touchFriendly: true,
    },
    a11yCapabilities: [
      'keyboard-operable',
      'accessible-naming',
      'non-color-status',
      'touch-friendly-target',
    ],
    complexityDims: cx('MEDIUM', 'MEDIUM', 'LOW', 'LOW', 'LOW', 'MEDIUM', 'LOW'),
    complexityRationale:
      'Pairs visual card affordance with native hidden/styled radio or checkbox semantics.',
    usageExample: ex(
      'Shipping speed option card',
      'Let buyers pick Standard or Express shipping cleanly.',
      'Radio group with visible checkmark indicator + border + label.',
      { selected: true },
      'Arrow keys switch radio option; selection never relies on border color alone.',
      { antiUse: 'Avoid rebuilding radio selection from bare clickable <div>s.' },
    ),
  },

  // ---- PRICING (6) ----
  'CMP-PRIC-SINGLE-PLAN': {
    functionalSynonyms: ['flat pricing', 'one plan pricing', 'simple pricing card'],
    visualCharacteristics: ['minimal', 'spacious', 'high-contrast'],
    serverClientSuitability: 'SERVER_SAFE',
    props: [
      p('planName', 'string', true, 'Verified plan title.'),
      p('price', 'string', true, 'Verified real price string and billing period.'),
      p('includedFeatures', 'ReadonlyArray<string>', true, 'Factual list of included features.'),
      p('ctaLabel', 'string', true, 'Transparent action text.'),
    ],
    variantDimensions: { visual: ['centered', 'split-feature-list'], state: ['default'] },
    responsive: {
      reflowStrategy: 'STACK',
      narrowContainerAdaptation: 'Stacks price and feature list cleanly on mobile.',
      overflowStrategy: 'Zero fixed height clipping.',
    },
    a11yCapabilities: ['accessible-naming', 'non-color-status'],
    complexityDims: cx('LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'LOW'),
    complexityRationale: 'Simple truthful single-offer pricing structure.',
    usageExample: ex(
      'Open-core single flat license',
      'Present one transparent flat-rate plan without artificial tiers.',
      'planName, verified price, 5 factual bullets, and CTA.',
      { planName: 'Pro', ctaLabel: 'Continue' },
      'Shows complete terms upfront with zero hidden-fee fine print.',
      { antiUse: 'Never invent placeholder pricing or fake strikethrough discounts.' },
    ),
  },
  'CMP-PRIC-MULTI-TIER': {
    functionalSynonyms: ['pricing plans', 'subscription plans', 'pricing tiers', 'plan cards'],
    visualCharacteristics: ['structured', 'high-contrast', 'restrained'],
    serverClientSuitability: 'SERVER_SAFE',
    props: [
      p(
        'tiers',
        'ReadonlyArray<{ name: string; price: string; features: string[]; highlighted?: boolean }>',
        true,
        '2–4 verified subscription plans.',
      ),
      p('billingNote', 'string', true, 'Explicit currency, billing cadence, and tax caveat.'),
    ],
    variantDimensions: {
      layout: ['2-column', '3-column', '4-column'],
      visual: ['neutral', 'highlighted-recommended'],
      state: ['default'],
    },
    responsive: {
      reflowStrategy: 'STACK',
      narrowContainerAdaptation: 'Stacks tiers vertically with equal button alignment.',
      overflowStrategy: 'Prevents narrow unreadable squeezed columns on tablets.',
    },
    a11yCapabilities: ['accessible-naming', 'non-color-status', 'keyboard-operable'],
    complexityDims: cx('LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'MEDIUM'),
    complexityRationale:
      'Multi-column equal-height card alignment and honest highlight labeling (text badge, not color alone).',
    usageExample: ex(
      'Compare SaaS subscription plans',
      'Compare Starter, Team, and Enterprise tiers transparently.',
      '3 verified tiers plus explicit billingNote.',
      { tierCount: 3 },
      'Distinguishes highlighted plan with text label and maintains accessible contrast across all tiers.',
      { antiUse: 'Never fabricate prices, seat quotas, or fake "Most Popular" claims.' },
    ),
  },
  'CMP-PRIC-FEATURE-COMPARISON': {
    functionalSynonyms: ['pricing matrix', 'plan comparison table', 'tier feature matrix'],
    visualCharacteristics: ['structured', 'high-density', 'restrained'],
    serverClientSuitability: 'SERVER_SAFE',
    props: [
      p('tiers', 'ReadonlyArray<string>', true, 'Ordered tier names as column headers.'),
      p(
        'featureGroups',
        'ReadonlyArray<{ category: string; rows: Array<{ name: string; values: string[] }> }>',
        true,
        'Grouped factual capabilities.',
      ),
    ],
    variantDimensions: { density: ['compact', 'comfortable'], layout: ['grouped-sticky-head'] },
    responsive: {
      reflowStrategy: 'LOCALIZED_SCROLL_2D',
      narrowContainerAdaptation:
        'Keeps feature label pinned inside localized horizontal scroll wrapper.',
      overflowStrategy: 'Never drops tier labels while scrolling horizontally.',
    },
    a11yCapabilities: ['screen-reader-table', 'accessible-naming', 'non-color-status'],
    complexityDims: cx('LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'MEDIUM', 'MEDIUM'),
    complexityRationale:
      'Semantic grouped table with accessible text labels for included/excluded indicators.',
    usageExample: ex(
      'Detailed subscription capability matrix',
      'Audit exact SSO, retention, and SLA availability across 3 plans.',
      '3 column tiers and 2 feature groups with explicit text values.',
      { groupCount: 2, tierCount: 3 },
      'Announces both feature name and plan name for every matrix cell.',
      { antiUse: 'Never use bare green/gray dots with no text alternative.' },
    ),
  },
  'CMP-PRIC-USAGE-BASED': {
    functionalSynonyms: [
      'metered pricing',
      'pay as you go',
      'pricing estimator',
      'cost calculator',
    ],
    visualCharacteristics: ['structured', 'restrained', 'geometric'],
    serverClientSuitability: 'CLIENT_INTERACTIVE',
    props: [
      p('metricLabel', 'string', true, 'Unit being estimated (e.g., API requests / month).'),
      p(
        'rateTiers',
        'ReadonlyArray<{ upTo: number; unitPrice: number }>',
        true,
        'Verified tiered rates.',
      ),
      p('volume', 'number', true, 'User-selected estimate input.', { controlMode: 'CONTROLLED' }),
    ],
    variantDimensions: {
      interaction: ['slider-plus-input', 'table-rates-only'],
      state: ['calculating', 'estimate-shown'],
    },
    responsive: {
      reflowStrategy: 'STACK',
      narrowContainerAdaptation:
        'Pairs touch-friendly range slider with explicit numeric input fallback.',
      overflowStrategy: 'Clean vertical stack of estimate summary and rate caveat.',
    },
    a11yCapabilities: [
      'keyboard-operable',
      'accessible-naming',
      'live-region',
      'non-color-status',
      'touch-friendly-target',
    ],
    complexityDims: cx('MEDIUM', 'MEDIUM', 'MEDIUM', 'LOW', 'LOW', 'MEDIUM', 'MEDIUM'),
    complexityRationale:
      'Range input + numeric input sync, live estimate caveats, and transparent rate table.',
    usageExample: ex(
      'Metered compute estimate calculator',
      'Estimate monthly spend from verified rate tiers before signup.',
      'metricLabel="Events", numeric input + range slider, and disclaimer.',
      { metricLabel: 'Events' },
      'Announces updated estimate politely with explicit "Estimate only" label.',
      { antiUse: 'Never omit rounding/overage rules or guarantee final invoice values.' },
    ),
  },
  'CMP-PRIC-ENTERPRISE-INQUIRY': {
    functionalSynonyms: ['contact sales pricing', 'custom quote band', 'enterprise plan'],
    visualCharacteristics: ['restrained', 'spacious', 'high-contrast'],
    serverClientSuitability: 'SERVER_SAFE',
    props: [
      p('heading', 'string', true, 'Clear enterprise offering title.'),
      p(
        'capabilities',
        'ReadonlyArray<string>',
        true,
        'Factual governance/support options available.',
      ),
      p('contactHref', 'string', true, 'Direct inquiry link or form trigger.'),
    ],
    variantDimensions: { visual: ['horizontal-band', 'side-card'], density: ['focused'] },
    responsive: {
      reflowStrategy: 'STACK',
      narrowContainerAdaptation: 'Stacks inquiry button below factual summary.',
      overflowStrategy: 'Standard flow.',
    },
    a11yCapabilities: ['accessible-naming', 'keyboard-operable', 'touch-friendly-target'],
    complexityDims: cx('LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'LOW'),
    complexityRationale: 'Simple factual offer callout without fabricated SLA guarantees.',
    usageExample: ex(
      'Custom enterprise deployment section',
      'Invite organizations needing SSO or bespoke volume terms to contact sales.',
      'heading, 4 factual capability bullets, and Contact link.',
      { visual: 'horizontal-band' },
      'Communicates process clearly without unverified compliance badges.',
      { antiUse: 'Never display fake SOC 2 or HIPAA logos unless verified.' },
    ),
  },
  'CMP-PRIC-BILLING-INTERVAL': {
    functionalSynonyms: [
      'monthly annual toggle',
      'billing cycle switch',
      'billing cadence control',
    ],
    visualCharacteristics: ['minimal', 'restrained', 'geometric'],
    serverClientSuitability: 'CLIENT_INTERACTIVE',
    props: [
      p('interval', "'monthly' | 'annual'", true, 'Selected billing cycle.', {
        allowedValues: ['monthly', 'annual'],
        defaultValue: 'monthly',
        controlMode: 'CONTROLLED',
      }),
      p(
        'onIntervalChange',
        '(next: "monthly" | "annual") => void',
        true,
        'Updates displayed prices across sibling plan cards.',
      ),
      p('annualSavingsLabel', 'string', false, 'Optional verified mathematical savings label.'),
    ],
    variantDimensions: {
      visual: ['segmented-control', 'labeled-switch'],
      state: ['monthly', 'annual'],
    },
    responsive: {
      reflowStrategy: 'WRAP',
      narrowContainerAdaptation: 'Wraps optional savings badge cleanly beneath toggle.',
      overflowStrategy: 'Never clip toggle labels on 320px.',
    },
    a11yCapabilities: [
      'keyboard-operable',
      'accessible-naming',
      'live-region',
      'non-color-status',
      'touch-friendly-target',
    ],
    complexityDims: cx('LOW', 'MEDIUM', 'LOW', 'LOW', 'LOW', 'MEDIUM', 'LOW'),
    complexityRationale:
      'Accessible state toggle coordinating polite price updates on linked pricing cards.',
    usageExample: ex(
      'Monthly / Annual plan billing switcher',
      'Toggle displayed pricing cadence across a 3-tier pricing section.',
      'interval="annual", annualSavingsLabel only when mathematically accurate.',
      { interval: 'annual' },
      'Updates displayed billing period clearly and announces total change politely.',
      { antiUse: 'Never show "Save 20%" if actual annual math yields a different figure.' },
    ),
  },

  // ---- TESTIMONIALS (5) ----
  'CMP-TEST-INDIVIDUAL-QUOTE': {
    functionalSynonyms: ['customer quote', 'blockquote testimonial', 'attributed endorsement'],
    visualCharacteristics: ['editorial', 'spacious', 'restrained'],
    serverClientSuitability: 'SERVER_SAFE',
    props: [
      p('quote', 'string', true, 'Verbatim authorized customer quote.'),
      p('attributionName', 'string', true, 'Authorized customer name.'),
      p(
        'attributionRole',
        'string',
        false,
        'Verified role/organization if approved for publication.',
      ),
    ],
    variantDimensions: {
      visual: ['editorial-pull-quote', 'bordered-quote'],
      layout: ['centered', 'start-aligned'],
    },
    responsive: {
      reflowStrategy: 'FLUID_SCALE',
      narrowContainerAdaptation: 'Caps quote width to comfortable reading measure.',
      overflowStrategy: 'Natural height growth.',
    },
    a11yCapabilities: ['text-alternative', 'reduced-motion-safe'],
    complexityDims: cx('LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'LOW'),
    complexityRationale: 'Semantic <blockquote> with <figure>/<figcaption> citation.',
    usageExample: ex(
      'Verified customer pull quote',
      'Highlight a real signed customer quote on a case study page.',
      'Verbatim quote, authorized name, and verified role.',
      { visual: 'editorial-pull-quote' },
      'Renders clear typographic citation without fabricated portraits.',
      {
        antiUse:
          'Never generate fictional quotes, company names, or AI stock avatars presented as real customers.',
      },
    ),
  },
  'CMP-TEST-LIST': {
    functionalSynonyms: ['testimonial grid', 'static quotes list', 'customer quotes'],
    visualCharacteristics: ['structured', 'editorial', 'spacious'],
    serverClientSuitability: 'SERVER_SAFE',
    props: [
      p(
        'quotes',
        'ReadonlyArray<QuoteEntry>',
        true,
        'Authorized customer quotes displayed simultaneously.',
      ),
      p('columns', '1 | 2 | 3', false, 'Desktop column count.', {
        defaultValue: '2',
        allowedValues: ['1', '2', '3'],
      }),
    ],
    variantDimensions: {
      layout: ['single-column', 'balanced-grid'],
      visual: ['subtle-rules', 'card-list'],
    },
    responsive: {
      reflowStrategy: 'STACK',
      narrowContainerAdaptation:
        'Stacks quotes sequentially in reading order without auto-rotation.',
      overflowStrategy: 'Supports varied quote lengths gracefully.',
    },
    a11yCapabilities: ['text-alternative', 'reduced-motion-safe'],
    complexityDims: cx('LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'LOW'),
    complexityRationale: 'Accessible static alternative to auto-advancing testimonial carousels.',
    usageExample: ex(
      'Static 3-quote proof section',
      'Display real customer feedback without motion barriers or carousel controls.',
      '3 authorized quotes in responsive grid.',
      { columns: 3 },
      'Every quote remains immediately readable and searchable on page load.',
      {
        antiUse:
          'Avoid rotating quotes in an auto-advancing carousel when static reading works better.',
      },
    ),
  },
  'CMP-TEST-CASE-STUDY-SUMMARY': {
    functionalSynonyms: ['customer story card', 'case study highlight', 'outcome summary'],
    visualCharacteristics: ['editorial', 'structured', 'spacious'],
    serverClientSuitability: 'SERVER_SAFE',
    props: [
      p('organization', 'string', true, 'Authorized customer name.'),
      p('outcomeSummary', 'string', true, 'Verified factual outcome.'),
      p('href', 'string', true, 'Link to full documented case study.'),
    ],
    variantDimensions: {
      layout: ['split-story', 'card-summary'],
      visual: ['editorial', 'bordered'],
    },
    responsive: {
      reflowStrategy: 'STACK',
      narrowContainerAdaptation: 'Stacks media/logo above summary cleanly.',
      overflowStrategy: 'Unclipped body text.',
    },
    a11yCapabilities: ['accessible-naming', 'text-alternative', 'keyboard-operable'],
    complexityDims: cx('LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'LOW'),
    complexityRationale: 'Static link-backed case study preview requiring verified evidence.',
    usageExample: ex(
      'Enterprise case study preview',
      'Summarize a documented deployment outcome with link to methodology.',
      'organization, factual outcomeSummary, and case-study href.',
      { layout: 'split-story' },
      'Provides transparent link to full context behind headline metric.',
      { antiUse: 'Never claim unverified percentage ROI improvements.' },
    ),
  },
  'CMP-TEST-REVIEW-DISPLAY': {
    functionalSynonyms: ['product reviews', 'customer rating display', 'verified review'],
    visualCharacteristics: ['structured', 'restrained', 'high-contrast'],
    serverClientSuitability: 'SERVER_SAFE',
    props: [
      p('rating', 'number', true, 'Verified numeric rating (e.g., 4.5 out of 5).', {
        constraints: ['0 <= rating <= 5'],
      }),
      p('reviewBody', 'string', true, 'Authentic user-submitted review text.'),
      p('verifiedPurchase', 'boolean', true, 'Explicit flag controlling "Verified Buyer" badge.', {
        allowedValues: ['true', 'false'],
      }),
    ],
    variantDimensions: {
      layout: ['review-row', 'summary-plus-list'],
      state: ['verified', 'unverified'],
    },
    responsive: {
      reflowStrategy: 'STACK',
      narrowContainerAdaptation:
        'Wraps rating, date, and reviewer metadata cleanly above review body.',
      overflowStrategy: 'Safe wrapping for long user-generated strings.',
    },
    a11yCapabilities: ['non-color-status', 'text-alternative'],
    complexityDims: cx('LOW', 'LOW', 'MEDIUM', 'LOW', 'LOW', 'MEDIUM', 'LOW'),
    complexityRationale:
      'Numeric/text rating companion ensures stars never rely solely on color/shape.',
    usageExample: ex(
      'Ecommerce product review row',
      'Display a submitted review with explicit numeric rating text.',
      'rating=4.0, text "4.0 out of 5 stars", verifiedPurchase=true.',
      { rating: 4, verifiedPurchase: true },
      'Shows "Verified Buyer" badge strictly when verifiedPurchase is true.',
      {
        antiUse:
          'Never fabricate star ratings or display "Verified Buyer" on unverified submissions.',
      },
    ),
  },
  'CMP-TEST-CUSTOMER-PROOF': {
    functionalSynonyms: ['logo bar', 'trusted by band', 'customer logo strip'],
    visualCharacteristics: ['minimal', 'restrained', 'flat'],
    serverClientSuitability: 'SERVER_SAFE',
    props: [
      p('heading', 'string', true, 'Measured heading (e.g., "Organizations using X").'),
      p(
        'logos',
        'ReadonlyArray<{ name: string; assetRef: string }>',
        true,
        'Authorized monochrome/accessible customer marks.',
      ),
    ],
    variantDimensions: {
      layout: ['single-row-wrap', 'balanced-grid'],
      visual: ['monochrome-muted', 'high-contrast'],
    },
    responsive: {
      reflowStrategy: 'WRAP',
      narrowContainerAdaptation: 'Wraps marks cleanly into centered 2–3 column rows.',
      overflowStrategy: 'Prevents uneven orphan distortion or horizontal scrolling.',
    },
    a11yCapabilities: ['text-alternative', 'reduced-motion-safe'],
    complexityDims: cx('LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'LOW'),
    complexityRationale: 'Static wrapped logo list with authorized alt names.',
    usageExample: ex(
      'Authorized customer logo strip',
      'Display 5 authorized partner logos in muted balanced rhythm.',
      'heading and 5 SVG marks with exact org names as alt text.',
      { logoCount: 5 },
      'Static balanced grid with zero infinite marquee scrolling.',
      {
        antiUse:
          'Never include trademarked logos without authorization or run unstoppable marquees.',
      },
    ),
  },
};
