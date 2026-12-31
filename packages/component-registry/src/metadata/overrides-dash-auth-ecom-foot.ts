import type { ComponentMetadataOverride } from './overrides-types.js';
import { cst, cx, ex, p } from './overrides-types.js';

export const OVERRIDES_DASH_AUTH_ECOM_FOOT: Readonly<Record<string, ComponentMetadataOverride>> = {
  // ---- DASHBOARDS (6) ----
  'CMP-DASH-ANALYTICAL': {
    functionalSynonyms: ['analytics dashboard', 'bi workspace', 'metrics dashboard'],
    visualCharacteristics: ['structured', 'high-density', 'restrained'],
    serverClientSuitability: 'HYBRID',
    props: [
      p('navigationSlot', 'Slot<SidebarNav>', true, 'Persistent workspace wayfinding.'),
      p('filterBarSlot', 'Slot<FilterBar>', true, 'Shared timeframe/segment filter state.'),
      p(
        'kpiStrip',
        'ReadonlyArray<MetricCardProps>',
        true,
        'Primary summary KPIs paired with timeframes.',
      ),
      p(
        'charts',
        'ReadonlyArray<ChartProps>',
        true,
        'Quantitative visualizations with table fallbacks.',
      ),
    ],
    variantDimensions: {
      density: ['compact', 'balanced'],
      layout: ['sidebar-plus-grid', 'top-tabs-grid'],
      state: ['loading', 'populated', 'partial-error', 'empty'],
    },
    responsive: {
      reflowStrategy: 'STACK',
      narrowContainerAdaptation:
        'Collapses sidebar to drawer, stacks charts single-column, keeps tables in 2D scroll wrappers.',
      overflowStrategy: 'Per-region scroll isolation prevents full-page horizontal overflow.',
      largeScreenSuitable: true,
    },
    a11yCapabilities: [
      'landmark-navigation',
      'keyboard-operable',
      'non-color-status',
      'screen-reader-chart-summary',
      'screen-reader-table',
      'reduced-motion-safe',
    ],
    complexityDims: cx('HIGH', 'HIGH', 'VERY_HIGH', 'MEDIUM', 'HIGH', 'HIGH', 'HIGH'),
    complexityRationale:
      'Composes navigation, shared filter synchronization, KPIs, charts, tables, and distinct async states across regions.',
    usageExample: ex(
      'SaaS revenue analytics workspace',
      'Explore ARR, churn, and cohort tables under shared 90-day filters.',
      'Sidebar nav, filter toolbar, 4 KPI cards, 1 line chart, 1 sortable table.',
      { kpiCount: 4, chartCount: 1 },
      'Propagates timeframe filter across all regions and surfaces partial-load errors honestly.',
      {
        antiUse: 'Do not crowd >12 equal-weight widgets onto one screen without visual hierarchy.',
      },
    ),
  },
  'CMP-DASH-OPERATIONAL': {
    functionalSynonyms: [
      'operations console',
      'live ops dashboard',
      'dispatch workspace',
      'control room ui',
    ],
    visualCharacteristics: ['high-density', 'structured', 'high-contrast', 'flat'],
    serverClientSuitability: 'CLIENT_INTERACTIVE',
    props: [
      p(
        'refreshIntervalSec',
        'number | null',
        false,
        'Explicit polling interval or manual refresh mode.',
        { defaultValue: 'null' },
      ),
      p('queueTable', 'Slot<DataGrid>', true, 'Dense operational queue with keyboard navigation.'),
      p('statusSummary', 'Slot<StatusBand>', true, 'Non-color system/queue state overview.'),
    ],
    variantDimensions: {
      density: ['compact', 'ultra-compact'],
      layout: ['split-pane', 'console-grid'],
      state: ['live', 'paused', 'stale-data', 'degraded'],
    },
    responsive: {
      reflowStrategy: 'LOCALIZED_SCROLL_2D',
      narrowContainerAdaptation:
        'Prioritizes critical queue alerts above fold while preserving 2D table scrolling.',
      overflowStrategy: 'Bounded panes prevent accidental scroll loss during updates.',
      largeScreenSuitable: true,
    },
    a11yCapabilities: [
      'landmark-navigation',
      'keyboard-operable',
      'non-color-status',
      'live-region',
      'screen-reader-table',
      'reduced-motion-safe',
    ],
    complexityDims: cx('VERY_HIGH', 'VERY_HIGH', 'VERY_HIGH', 'HIGH', 'VERY_HIGH', 'HIGH', 'HIGH'),
    complexityRationale:
      'Real-time stale-state honesty, live-region throttling, dense queue controls, and split-pane ergonomics.',
    usageExample: ex(
      'Industrial operations dispatch console',
      'Monitor active alerts and work queues with low motion and clear stale-data warnings.',
      'Split-pane layout with explicit Pause Updates toggle and dense operational grid.',
      { refreshIntervalSec: 30 },
      'Indicates stale timestamp visibly and avoids jarring animated counter resets.',
      { antiUse: 'Never flood aria-live regions on every sub-second tick.' },
    ),
  },
  'CMP-DASH-ADMINISTRATIVE': {
    functionalSynonyms: ['admin panel', 'back office dashboard', 'management console'],
    visualCharacteristics: ['structured', 'restrained', 'flat'],
    serverClientSuitability: 'HYBRID',
    props: [
      p(
        'resourceNav',
        'Slot<SidebarNav>',
        true,
        'Entity management links (Users, Roles, Audit Logs).',
      ),
      p('entityTable', 'Slot<DataTable>', true, 'Paginated/searchable resource table.'),
      p(
        'primaryAction',
        'Slot<ActionButton>',
        false,
        'Explicit create/invite action wired to validated dialog/form.',
      ),
    ],
    variantDimensions: {
      density: ['comfortable', 'compact'],
      layout: ['sidebar-crud'],
      state: ['loading', 'populated', 'permission-denied', 'empty'],
    },
    responsive: {
      reflowStrategy: 'STACK',
      narrowContainerAdaptation: 'Sidebar collapses to drawer; CRUD forms stack single-column.',
      overflowStrategy: 'Table keeps independent 2D scroll.',
    },
    a11yCapabilities: [
      'landmark-navigation',
      'keyboard-operable',
      'screen-reader-table',
      'form-error-identification',
      'non-color-status',
    ],
    complexityDims: cx('HIGH', 'HIGH', 'HIGH', 'LOW', 'HIGH', 'HIGH', 'HIGH'),
    complexityRationale:
      'Unites entity listing, filtering, permission-aware actions, and destructive confirmation flows.',
    usageExample: ex(
      'Team & role administration console',
      'Manage workspace members, roles, and audit trails cleanly.',
      'Sidebar nav, filterable user table, invite dialog, and destructive revoke confirm.',
      { layout: 'sidebar-crud' },
      'Pairs destructive revocations with explicit confirmation modals and honest RBAC empty states.',
      { antiUse: 'UI hiding of buttons does NOT enforce server authorization.' },
    ),
  },
  'CMP-DASH-MONITORING': {
    functionalSynonyms: ['telemetry dashboard', 'observability console', 'system health monitor'],
    visualCharacteristics: ['high-density', 'structured', 'high-contrast'],
    serverClientSuitability: 'CLIENT_INTERACTIVE',
    props: [
      p(
        'serviceStatus',
        'ReadonlyArray<{ name: string; state: string; updatedAt: string }>',
        true,
        'Live status list with non-color state text.',
      ),
      p('metricsSeries', 'ReadonlyArray<ChartProps>', true, 'Time-series telemetry charts.'),
      p(
        'rearrangeable',
        'boolean',
        false,
        'Optional drag-and-drop widget layout (requires Phase 02.5 OS-DASH-05 6-test a11y audit).',
        { defaultValue: 'false', allowedValues: ['true', 'false'] },
      ),
    ],
    variantDimensions: {
      density: ['compact', 'ultra-compact'],
      layout: ['fixed-grid', 'optional-resizable'],
      state: ['healthy', 'degraded', 'incident', 'stale'],
    },
    responsive: {
      reflowStrategy: 'STACK',
      narrowContainerAdaptation:
        'Stacks telemetry panels vertically keeping alert severity text foremost.',
      overflowStrategy: 'Preserves readable time axes.',
      largeScreenSuitable: true,
    },
    a11yCapabilities: [
      'landmark-navigation',
      'keyboard-operable',
      'non-color-status',
      'screen-reader-chart-summary',
      'live-region',
      'reduced-motion-safe',
    ],
    complexityDims: cx(
      'VERY_HIGH',
      'VERY_HIGH',
      'VERY_HIGH',
      'HIGH',
      'VERY_HIGH',
      'VERY_HIGH',
      'HIGH',
    ),
    complexityRationale:
      'Optional OS-DASH-05 grid carries Phase 02.5 RESTRICTED preliminary 5.5/10 a11y caveat requiring full 6-test verification.',
    usageExample: ex(
      'Service uptime & incident telemetry view',
      'Track error rates, latency histograms, and incident status with explicit timestamps.',
      'Fixed responsive grid (rearrangeable=false by default) with low-motion alerts.',
      { rearrangeable: false },
      'Never relies on pulsing red/green dots alone; exposes severity text and last-updated time.',
      {
        antiUse:
          'Do not enable drag-and-drop widget rearrangement without keyboard reorder fallback and OS-DASH-05 audit.',
      },
    ),
    compatibilityConstraints: [
      cst(
        'CMP-CST-MON-RGL',
        'LICENSE',
        'PREFERENCE',
        'Optional OS-DASH-05 widget grid',
        'react-grid-layout is RESTRICTED in Phase 02.5 (5.5/10 preliminary a11y) pending 6-test audit.',
        { ruleType: 'license-restriction', value: 'OS-DASH-05' },
      ),
    ],
  },
  'CMP-DASH-KPI-SUMMARY': {
    functionalSynonyms: ['metrics row', 'kpi strip', 'executive summary band'],
    visualCharacteristics: ['structured', 'minimal', 'high-density'],
    serverClientSuitability: 'SERVER_SAFE',
    props: [
      p(
        'metrics',
        'ReadonlyArray<MetricCardProps>',
        true,
        '3–5 concise top-level indicators with timeframes.',
      ),
    ],
    variantDimensions: {
      density: ['compact', 'balanced'],
      layout: ['responsive-grid', 'divided-strip'],
    },
    responsive: {
      reflowStrategy: 'STACK',
      narrowContainerAdaptation:
        'Wraps cleanly from 4-col desktop to 2-col tablet and 1-col mobile.',
      overflowStrategy: 'Fluid minmax tracks prevent squeezed numerals.',
    },
    a11yCapabilities: ['non-color-status', 'text-alternative'],
    complexityDims: cx('LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'LOW'),
    complexityRationale: 'Lightweight responsive grid of KPI summary cards.',
    usageExample: ex(
      'Executive overview 4-KPI summary strip',
      'Present top 4 quarterly metrics at top of a reporting page.',
      '4 metric cards each declaring unit and measurement window.',
      { metricCount: 4 },
      'Equal-height alignment with readable tabular numerals.',
      { antiUse: 'Avoid dumping >6 competing headline KPIs into one row.' },
    ),
  },
  'CMP-DASH-REPORTING-OVERVIEW': {
    functionalSynonyms: ['reporting dashboard', 'summary report view', 'printable overview'],
    visualCharacteristics: ['editorial', 'structured', 'restrained'],
    serverClientSuitability: 'HYBRID',
    props: [
      p('reportPeriod', 'string', true, 'Explicit reporting window label.'),
      p(
        'sections',
        'ReadonlyArray<ReportSection>',
        true,
        'Ordered executive summary, chart, and table sections.',
      ),
      p('exportTrigger', 'Slot<ActionButton>', false, 'Optional print/CSV export trigger.'),
    ],
    variantDimensions: { visual: ['screen-view', 'print-friendly'], density: ['comfortable'] },
    responsive: {
      reflowStrategy: 'STACK',
      narrowContainerAdaptation: 'Single-column readable flow with print-friendly page breaks.',
      overflowStrategy: 'Tables use 2D scroll on screen and full width in print.',
    },
    a11yCapabilities: [
      'landmark-navigation',
      'screen-reader-chart-summary',
      'screen-reader-table',
      'text-alternative',
    ],
    complexityDims: cx('MEDIUM', 'LOW', 'HIGH', 'LOW', 'MEDIUM', 'MEDIUM', 'MEDIUM'),
    complexityRationale:
      'Structured narrative-plus-data composition balancing screen readability and print layout.',
    usageExample: ex(
      'Monthly finance reporting overview',
      'Summarize period performance with clear narrative, chart, and source table.',
      'reportPeriod="2026-11", narrative summary, bar chart, and line-item table.',
      { reportPeriod: '2026-11' },
      'Pairs every visualization with its exact underlying figures.',
      { antiUse: 'Do not omit source timeframe or currency denomination on printable reports.' },
    ),
  },

};
