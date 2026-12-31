import type { ComponentDescriptor } from '@uiforge/contracts';
import { TOKEN_PRESETS, defineDescriptor } from '../../shared/catalog-helpers.js';

const chartA11y = (altNote: string) => ({
  nativeElementPreferred:
    '<figure> wrapping accessible SVG/Canvas + <figcaption> + data table toggle/summary',
  landmarkOrRole: 'img / figure',
  accessibleNameRequirement:
    'Provide concise chart title, units, timeframe, and textual trend summary.',
  semanticStructure: altNote,
  keyboardInteractions: [
    'Focus moves through interactive legend filters and data-table alternative toggle',
  ],
  focusBehavior:
    'Visible focus outline on controls and tooltip triggers without hover-only lockouts.',
  screenReaderNotes:
    'Never rely solely on SVG visual rendering or color hues to convey quantitative comparisons.',
  nonColorStatusCues:
    'Differentiate series using line dash patterns, marker shapes, or direct end-labels alongside color.',
  touchTargetPolicy: 'WCAG 2.2 SC 2.5.8 24x24px AA minimum on legend toggles and zoom controls.',
  reducedMotionBehavior: 'Disable chart draw-in / morph animations when reduced motion is active.',
  responsiveIntegrity:
    'Maintain legible axis ticks or swap to simplified mobile layout / table view at 320px.',
  epistemicClassification: 'MIXED' as const,
  normativeStandards: ['WCAG 2.2 SC 1.1.1', 'WCAG 2.2 SC 1.4.1', 'WCAG 2.2 SC 1.4.11'],
  requiresRuntimeVerification: [
    'Series contrast >= 3:1 (SC 1.4.11)',
    'Legend/label overlap at 320px',
    'Accessible table alternative parity',
  ],
});

export const CHARTS_COMPONENTS: ReadonlyArray<ComponentDescriptor> = [
  defineDescriptor({
    id: 'CMP-CHRT-LINE-SERIES',
    name: 'Line & Time-Series Chart',
    description:
      'Continuous line plot showing trends, rates, or trajectories over ordered temporal or continuous intervals.',
    primaryCategory: 'charts',
    secondaryCategories: ['dashboards'],
    family: 'trend-charts',
    granularity: 'pattern',
    semanticPurpose:
      'Communicates direction, velocity, seasonality, and anomalies over continuous time.',
    problemAddressed: 'Reveals temporal change far more clearly than disconnected summary numbers.',
    searchTerms: ['line chart', 'time series', 'trend chart', 'line graph'],
    aliases: ['line-graph', 'time-series'],
    capabilities: [
      'continuous-x-axis',
      'multi-series-labels',
      'missing-gap-honesty',
      'table-alternative',
    ],
    suitableContexts: [
      'Revenue/usage over time',
      'Vital signs',
      'Latency/error telemetry',
      'Financial histories',
    ],
    discouragedContexts: ['Unordered categorical comparisons (use bar chart instead)'],
    misuseWarnings: [
      'Connecting categorical points implies non-existent continuity.',
      'Dual independent y-axes can fabricate false visual correlation.',
    ],
    directionAdaptationNotes:
      'Stroke weights, gridlines, and tabular axis labels draw from semantic color/typography tokens.',
    contentSlots: [
      {
        name: 'title',
        description: 'Metric, unit, and date range.',
        required: true,
        acceptedContent: 'Plain heading',
      },
      {
        name: 'series',
        description: 'Ordered [x, y] dataset with explicit missing-value gaps.',
        required: true,
        acceptedContent: 'Structured numeric array',
        fabricationGuard: 'Never interpolate invented points silently.',
      },
      {
        name: 'summaryTable',
        description: 'Accessible fallback summary or toggleable data table.',
        required: true,
        acceptedContent: 'Table or textual summary',
      },
    ],
    variants: [
      {
        id: 'single',
        label: 'Single Series',
        purpose: 'Clean trend line with direct endpoint label.',
      },
      {
        id: 'multi-dashed',
        label: 'Multi-Series (Coded)',
        purpose: 'Distinguishes lines via dash/marker + color.',
      },
    ],
    interactionComplexity: 'MEDIUM',
    interactionStates: [
      {
        state: 'empty',
        trigger: 'No data in window',
        visualCue: 'Honest empty explanation (EVID-SYS-005)',
      },
      {
        state: 'hover-or-focus',
        trigger: 'Inspect point',
        visualCue: 'Crosshair + exact formatted datum',
      },
    ],
    compositionRelations: [
      {
        targetId: 'CMP-TBL-BASIC-DATA',
        relation: 'alternative-to',
        required: false,
        notes: 'Accessible tabular counterpart.',
      },
    ],
    accessibility: chartA11y(
      'Pair line plot with concise trend summary and accessible tabular view.',
    ),
    responsiveBehavior:
      'Thins x-axis ticks and rotates/simplifies labels cleanly on narrow containers.',
    tokenDependencies: TOKEN_PRESETS.chart,
    evidenceRefs: ['EVID-A11Y-002', 'EVID-DOM-001', 'EVID-SYS-005'],
    antiPatternRefs: ['ANTI-A11Y-001', 'ANTI-INT-003'],
    externalReferenceIds: ['OS-CHRT-01', 'OS-CHRT-04'],
  }),
  defineDescriptor({
    id: 'CMP-CHRT-BAR-COMPARISON',
    name: 'Bar Comparison Chart',
    description:
      'Vertical or horizontal bar chart comparing discrete category magnitudes against a true zero baseline.',
    primaryCategory: 'charts',
    secondaryCategories: ['dashboards'],
    family: 'comparison-charts',
    granularity: 'pattern',
    semanticPurpose:
      'Makes magnitude comparisons across discrete categories immediate via bar length.',
    problemAddressed: 'Supports accurate visual ranking where pie angles fail.',
    searchTerms: ['bar chart', 'column chart', 'comparison chart', 'horizontal bar'],
    aliases: ['column-chart', 'bar-graph'],
    capabilities: ['zero-baseline-enforcement', 'horizontal-label-fit', 'grouped-stacked-variants'],
    suitableContexts: ['Category totals', 'Cohort comparisons', 'Ranked breakdowns'],
    discouragedContexts: ['Long continuous dense time series (use line chart)'],
    misuseWarnings: [
      'Truncating a bar chart axis away from zero exaggerates differences misleadingly.',
    ],
    directionAdaptationNotes:
      'Simple flat HTML/CSS bars suffice for 2-6 static rows with zero charting library dependency.',
    contentSlots: [
      {
        name: 'categories',
        description: 'Discrete category labels and values.',
        required: true,
        acceptedContent: 'Label-value pairs',
      },
      {
        name: 'baseline',
        description: 'Explicit zero baseline and unit caption.',
        required: true,
        acceptedContent: 'Scale metadata',
      },
    ],
    variants: [
      {
        id: 'horizontal',
        label: 'Horizontal',
        purpose: 'Accommodates long category names without angled labels.',
      },
      { id: 'vertical', label: 'Vertical', purpose: 'Short discrete buckets (quarters, months).' },
      { id: 'stacked', label: 'Stacked', purpose: 'Part-to-whole across discrete periods.' },
    ],
    interactionComplexity: 'LOW',
    interactionStates: [
      {
        state: 'default',
        trigger: 'Loaded',
        visualCue: 'Direct value labels or keyboard-accessible tooltips',
      },
    ],
    compositionRelations: [
      { targetId: 'CMP-TBL-BASIC-DATA', relation: 'alternative-to', required: false },
    ],
    accessibility: chartA11y(
      'Can render as pure semantic list/HTML bars or SVG with full text value labels.',
    ),
    responsiveBehavior: 'Flips narrow vertical labels to horizontal layout automatically.',
    tokenDependencies: TOKEN_PRESETS.chart,
    evidenceRefs: ['EVID-A11Y-002', 'EVID-HCI-004'],
    antiPatternRefs: ['ANTI-A11Y-001', 'ANTI-RSP-003'],
    externalReferenceIds: ['OS-CHRT-01', 'OS-CHRT-05'],
  }),
  defineDescriptor({
    id: 'CMP-CHRT-AREA-VOLUME',
    name: 'Area Volume Chart',
    description:
      'Filled line visualization emphasizing cumulative magnitude or stacked volume composition across continuous time.',
    primaryCategory: 'charts',
    secondaryCategories: ['dashboards'],
    family: 'trend-charts',
    granularity: 'pattern',
    semanticPurpose: 'Highlights total magnitude under a trend curve over time.',
    problemAddressed: 'Shows volume scale and cumulative composition alongside trend direction.',
    searchTerms: ['area chart', 'stacked area', 'volume chart'],
    aliases: ['stacked-area'],
    capabilities: ['volume-fill', 'zero-baseline', 'translucent-overlap-guard'],
    suitableContexts: ['Traffic volume', 'Resource utilization', 'Cumulative revenue/inventory'],
    discouragedContexts: ['Overlapping 4+ independent series where fills obscure lower lines'],
    misuseWarnings: ['Never stack non-additive rates/percentages; use multi-line chart instead.'],
    directionAdaptationNotes:
      'Uses restrained semantic accent opacity without neon gradient decoration.',
    contentSlots: [
      {
        name: 'series',
        description: 'Non-negative additive time series.',
        required: true,
        acceptedContent: 'Ordered array',
      },
    ],
    variants: [
      { id: 'single-area', label: 'Single Area', purpose: 'Cumulative volume trajectory.' },
      { id: 'stacked-area', label: 'Stacked Area', purpose: '2-4 additive share layers.' },
    ],
    interactionComplexity: 'MEDIUM',
    interactionStates: [
      {
        state: 'default',
        trigger: 'Loaded',
        visualCue: 'Clear solid stroke over muted tinted area',
      },
    ],
    accessibility: chartA11y(
      'Stroke edges carry >=3:1 contrast independently of subtle translucent fill.',
    ),
    responsiveBehavior: 'Reduces tick density smoothly without clipping series labels.',
    tokenDependencies: TOKEN_PRESETS.chart,
    evidenceRefs: ['EVID-A11Y-002', 'EVID-COL-001'],
    antiPatternRefs: ['ANTI-COL-002', 'ANTI-A11Y-001'],
    externalReferenceIds: ['OS-CHRT-01'],
  }),
  defineDescriptor({
    id: 'CMP-CHRT-PART-TO-WHOLE',
    name: 'Pie / Donut Composition Chart',
    description:
      'Circular proportion chart restricted to small (<=5 slice) additive parts summing strictly to 100% of a meaningful whole.',
    primaryCategory: 'charts',
    family: 'composition-charts',
    granularity: 'pattern',
    semanticPurpose:
      'Shows simple rough share of a whole when exact cross-slice precision is secondary.',
    problemAddressed: 'Summarizes binary or 3-4 part budget/allocation splits compactly.',
    searchTerms: ['pie chart', 'donut chart', 'share chart', 'proportion chart'],
    aliases: ['pie-chart', 'donut-chart'],
    capabilities: ['sum-to-100-check', 'direct-percent-labels', 'bar-fallback-warning'],
    suitableContexts: ['Simple 2-4 slice allocation summaries'],
    discouragedContexts: [
      '6+ slices, close percentages, or non-additive metrics (prefer horizontal bar chart)',
    ],
    misuseWarnings: [
      'Avoid 3D effects and >5 slices; human perception judges bar lengths far more accurately than wedge angles.',
      'Parts must sum to 100% without hiding missing/other remainder silently.',
    ],
    directionAdaptationNotes:
      'Direct labels with clear slice separators eliminate color-only legend lookups.',
    contentSlots: [
      {
        name: 'slices',
        description: '2-5 non-negative parts summing to 100%.',
        required: true,
        acceptedContent: 'Label-value list',
      },
    ],
    variants: [{ id: 'donut', label: 'Donut', purpose: 'Displays exact total inside hole.' }],
    interactionComplexity: 'LOW',
    interactionStates: [
      {
        state: 'default',
        trigger: 'Loaded',
        visualCue: 'Clear slice borders + direct percentage text',
      },
    ],
    compositionRelations: [
      {
        targetId: 'CMP-CHRT-BAR-COMPARISON',
        relation: 'alternative-to',
        required: false,
        notes: 'Preferred whenever slices >5 or precision matters.',
      },
    ],
    accessibility: chartA11y(
      'Include adjacent percentage list so color vision differences never hide values.',
    ),
    responsiveBehavior: 'Stacks legend cleanly below chart below container width threshold.',
    tokenDependencies: TOKEN_PRESETS.chart,
    evidenceRefs: ['EVID-A11Y-001', 'EVID-HCI-004'],
    antiPatternRefs: ['ANTI-A11Y-001'],
    externalReferenceIds: ['OS-CHRT-01'],
  }),
  defineDescriptor({
    id: 'CMP-CHRT-SCATTER-CORRELATION',
    name: 'Scatter & Correlation Plot',
    description:
      'Cartesian point plot exposing relationships, clusters, and outliers between two continuous numeric variables.',
    primaryCategory: 'charts',
    family: 'statistical-charts',
    granularity: 'pattern',
    semanticPurpose:
      'Reveals correlation, variance, clustering, and anomalous points across two axes.',
    problemAddressed:
      'Prevents misleading averages by showing actual raw distribution of paired observations.',
    searchTerms: ['scatter plot', 'bubble chart', 'correlation', 'xy plot'],
    aliases: ['scatter-chart', 'xy-plot'],
    capabilities: ['dual-continuous-axes', 'outlier-inspection', 'unit-labeling'],
    suitableContexts: ['Scientific analysis', 'Financial risk/return', 'Performance diagnostics'],
    discouragedContexts: ['Executive overview banners lacking quantitative literacy context'],
    misuseWarnings: [
      'Correlation plotted visually does not establish causation; label sample size and units honestly.',
    ],
    directionAdaptationNotes:
      'Shape + fill markers prevent overplotting confusion across dense datasets.',
    contentSlots: [
      {
        name: 'points',
        description: 'Paired [x, y, optional group/id] observations.',
        required: true,
        acceptedContent: 'Observation array',
      },
      {
        name: 'axes',
        description: 'Axis titles with explicit measurement units.',
        required: true,
        acceptedContent: 'X/Y unit descriptors',
      },
    ],
    variants: [
      {
        id: 'grouped-scatter',
        label: 'Grouped Scatter',
        purpose: 'Marker shape + color distinguishes up to 4 groups.',
      },
    ],
    interactionComplexity: 'HIGH',
    interactionStates: [
      {
        state: 'point-focus',
        trigger: 'Keyboard/pointer',
        visualCue: 'Exact coordinates & point ID readout',
      },
    ],
    accessibility: chartA11y(
      'Provide summary statistics (n, min/max, outliers) and tabular export option.',
    ),
    responsiveBehavior:
      'Preserves proportional aspect ratio; scrolls or switches to summary stats on tiny phones.',
    tokenDependencies: TOKEN_PRESETS.chart,
    evidenceRefs: ['EVID-A11Y-002', 'EVID-DOM-001'],
    antiPatternRefs: ['ANTI-A11Y-001'],
    externalReferenceIds: ['OS-CHRT-04', 'OS-CHRT-06'],
  }),
  defineDescriptor({
    id: 'CMP-CHRT-DISTRIBUTION',
    name: 'Distribution Histogram / Box Plot',
    description:
      'Statistical frequency chart communicating spread, skewness, quartiles, and outliers across quantitative samples.',
    primaryCategory: 'charts',
    family: 'statistical-charts',
    granularity: 'pattern',
    semanticPurpose: 'Shows distribution shape rather than hiding variance behind one average.',
    problemAddressed:
      'Supports latency percentiles (p50/p95/p99), demographic spreads, and scientific QA.',
    searchTerms: ['histogram', 'distribution', 'box plot', 'percentiles', 'spread'],
    aliases: ['histogram', 'boxplot'],
    capabilities: ['bin-disclosure', 'percentile-markers', 'sample-size-cue'],
    suitableContexts: [
      'Latency/SRE monitoring',
      'Scientific & educational analysis',
      'Risk modeling',
    ],
    discouragedContexts: [
      'Tiny sample sizes (<10 observations — show individual dots/rows instead)',
    ],
    misuseWarnings: [
      'Arbitrary bin widths drastically distort apparent distribution peaks; disclose bin width.',
    ],
    directionAdaptationNotes:
      'Monochrome or restrained accent bars suit technical/data-dense contexts.',
    contentSlots: [
      {
        name: 'bins',
        description: 'Ordered quantitative intervals and counts.',
        required: true,
        acceptedContent: 'Bin array + sample count',
      },
    ],
    variants: [
      { id: 'histogram', label: 'Histogram', purpose: 'Contiguous frequency bins.' },
      { id: 'quantile-strip', label: 'Quantile Summary', purpose: 'p50/p95/p99 range indicator.' },
    ],
    interactionComplexity: 'MEDIUM',
    interactionStates: [
      {
        state: 'default',
        trigger: 'Loaded',
        visualCue: 'Clear bin boundaries and sample count (n)',
      },
    ],
    accessibility: chartA11y(
      'Include median, interquartile range, min/max, and sample count in caption/table.',
    ),
    responsiveBehavior: 'Thins tick labels while keeping quartile annotations legible.',
    tokenDependencies: TOKEN_PRESETS.chart,
    evidenceRefs: ['EVID-DOM-001', 'EVID-A11Y-002'],
    antiPatternRefs: ['ANTI-A11Y-001'],
    externalReferenceIds: ['OS-CHRT-06', 'OS-CHRT-04'],
  }),
  defineDescriptor({
    id: 'CMP-CHRT-KPI-TREND',
    name: 'KPI Trend Sparkline',
    description:
      'Minimal inline trend visualization pairing a single headline metric with a lightweight SVG polyline sparkline—zero heavy charting library required.',
    primaryCategory: 'charts',
    secondaryCategories: ['cards', 'data-display', 'dashboards'],
    family: 'micro-visualizations',
    granularity: 'pattern',
    semanticPurpose: 'Adds compact directional context inside KPI cards or table cells.',
    problemAddressed:
      'Answers "is this metric rising or falling recently?" without wasting chart-sized vertical space.',
    searchTerms: ['sparkline', 'kpi trend', 'mini chart', 'inline trend'],
    aliases: ['sparkline', 'mini-trend'],
    capabilities: ['zero-library-svg', 'compact-inline-fit', 'delta-text-pairing'],
    suitableContexts: ['Dashboard KPI summaries', 'Monitoring table columns'],
    discouragedContexts: ['Detailed analytical comparisons needing readable labeled axes'],
    misuseWarnings: [
      'Always pair sparkline with explicit timeframe and exact delta text (never color alone).',
    ],
    directionAdaptationNotes: 'Ultra-clean single stroke without gridline noise or fake glow.',
    contentSlots: [
      {
        name: 'headlineValue',
        description: 'Current formatted metric.',
        required: true,
        acceptedContent: 'Tabular numeral string',
      },
      {
        name: 'series',
        description: 'Lightweight ordered trend array.',
        required: true,
        acceptedContent: 'Numeric array',
      },
      {
        name: 'timeframeAndDelta',
        description: 'Explicit period + signed change.',
        required: true,
        acceptedContent: 'Plain text',
      },
    ],
    variants: [
      {
        id: 'inline-svg',
        label: 'Inline SVG',
        purpose: 'Tiny standalone SVG path; avoids heavy JS bundle.',
      },
    ],
    interactionComplexity: 'LOW',
    interactionStates: [
      {
        state: 'default',
        trigger: 'Loaded',
        visualCue: 'Sharp SVG trendline + explicit text delta',
      },
    ],
    compositionRelations: [
      {
        targetId: 'CMP-CARD-METRIC',
        relation: 'enhances',
        required: false,
        notes: 'Adds inline directional trend inside KPI metric cards.',
      },
    ],
    accessibility: chartA11y(
      'Hide decorative sparkline (aria-hidden) when adjacent text states exact trend and delta.',
    ),
    responsiveBehavior: 'Scales cleanly within narrow KPI card or table cell width.',
    tokenDependencies: TOKEN_PRESETS.chart,
    evidenceRefs: ['EVID-DOM-001', 'EVID-A11Y-001'],
    antiPatternRefs: ['ANTI-A11Y-001', 'ANTI-TYP-003'],
  }),
];
