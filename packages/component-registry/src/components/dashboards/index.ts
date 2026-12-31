import type { ComponentDescriptor } from '@uiforge/contracts';
import { TOKEN_PRESETS, defineDescriptor } from '../../shared/catalog-helpers.js';

const dashA11y = (landmarkNote: string) => ({
  nativeElementPreferred: '<header>, <nav>, <main>, <section aria-labelledby>',
  landmarkOrRole: 'main / region',
  accessibleNameRequirement:
    'Every major dashboard region carries a descriptive heading or aria-label.',
  semanticStructure: landmarkNote,
  keyboardInteractions: [
    'Skip link jumps to <main>',
    'Tab flows sequentially: nav → filters → summary → charts/tables',
  ],
  focusBehavior: 'Sticky chrome/toolbars never obscure focused controls (SC 2.4.11).',
  screenReaderNotes:
    'Expose live status updates politely without flooding screen readers on rapid ticks.',
  nonColorStatusCues: 'Pair alert/health colors with text labels and icons.',
  touchTargetPolicy: 'WCAG 2.2 SC 2.5.8 24x24px AA minimum on all toolbar/row controls.',
  reducedMotionBehavior: 'Disable chart transitions, pulse dots, and panel slide animations.',
  responsiveIntegrity:
    'Single-column progressive stack on narrow screens; tables retain local 2D scroll.',
  epistemicClassification: 'MIXED' as const,
  normativeStandards: [
    'WCAG 2.2 SC 1.3.1',
    'WCAG 2.2 SC 1.4.1',
    'WCAG 2.2 SC 1.4.10',
    'WCAG 2.2 SC 2.4.11',
  ],
  requiresRuntimeVerification: [
    'Keyboard order across regions',
    'Live-update politeness under rapid data changes',
    '320px reflow',
  ],
});

export const DASHBOARDS_COMPONENTS: ReadonlyArray<ComponentDescriptor> = [
  defineDescriptor({
    id: 'CMP-DASH-ANALYTICAL',
    name: 'Analytical Dashboard Composition',
    description:
      'Decision-support workspace composing timeframe/segment filters, key metric summary, trend charts, and drill-down breakdown table.',
    primaryCategory: 'dashboards',
    secondaryCategories: ['charts', 'tables', 'navigation'],
    family: 'dashboard-compositions',
    granularity: 'composition',
    semanticPurpose:
      'Supports exploration of trends, anomalies, and comparative drivers over time.',
    problemAddressed:
      'Structures analytical depth with clear filter-to-chart-to-table causal flow.',
    searchTerms: ['analytical dashboard', 'analytics', 'bi dashboard', 'trends dashboard'],
    aliases: ['analytics-dashboard', 'bi-overview'],
    capabilities: [
      'global-timeframe-filter',
      'multi-region-composition',
      'drilldown-table',
      'async-states',
    ],
    suitableContexts: [
      'SaaS product analytics',
      'Financial performance analysis',
      'Marketing attribution',
    ],
    discouragedContexts: [
      'Simple marketing sites',
      'Real-time alert ops requiring incident triage first',
    ],
    misuseWarnings: [
      'Avoid placing 6+ unrelated identical KPI boxes above disconnected charts (ANTI-LAY-001, ANTI-LAY-002).',
    ],
    recommendedVisualDirections: [
      'VDIR-SWISS',
      'VDIR-TECHNICAL',
      'VDIR-DATA-DENSE',
      'VDIR-CORPORATE',
      'VDIR-MINIMALIST',
    ],
    directionAdaptationNotes:
      'Functionally compatible with all 12 visual directions (recommended set reflects typical analytical clarity). Uses proportional grid spans emphasizing the primary chart over secondary breakdowns.',
    contentSlots: [
      {
        name: 'navigation',
        description: 'App shell sidebar/header.',
        required: true,
        acceptedContent: 'Navigation composition',
      },
      {
        name: 'filters',
        description: 'Global date range & segment controls.',
        required: true,
        acceptedContent: 'Filter toolbar',
      },
      {
        name: 'summary',
        description: 'Focused 3-5 core KPI metrics.',
        required: true,
        acceptedContent: 'Metric strip/cards',
      },
      {
        name: 'primaryVisual',
        description: 'Hero time-series/comparison chart.',
        required: true,
        acceptedContent: 'Chart composition',
      },
      {
        name: 'breakdown',
        description: 'Sortable/filterable detail table.',
        required: true,
        acceptedContent: 'Data table',
      },
    ],
    variants: [
      {
        id: 'hierarchy-led',
        label: 'Primary-Chart Led',
        purpose: 'Asymmetric visual hierarchy prioritizing one core question.',
      },
    ],
    interactionComplexity: 'HIGH',
    interactionStates: [
      {
        state: 'loading',
        trigger: 'Filter change',
        visualCue: 'Region-scoped loading indicator preserving layout height',
      },
      {
        state: 'empty-window',
        trigger: 'No events in range',
        visualCue: 'Actionable empty state suggesting wider date window',
      },
    ],
    compositionRelations: [
      { targetId: 'CMP-NAV-SIDEBAR', relation: 'contains', required: true },
      { targetId: 'CMP-FORM-FILTERING', relation: 'contains', required: true },
      { targetId: 'CMP-CARD-METRIC', relation: 'contains', required: true },
      { targetId: 'CMP-CHRT-LINE-SERIES', relation: 'contains', required: true },
      { targetId: 'CMP-TBL-SORTABLE', relation: 'contains', required: true },
      { targetId: 'CMP-DATA-ASYNC-STATES', relation: 'contains', required: true },
    ],
    accessibility: dashA11y(
      'Region order places global filters before summary metrics, trend chart, and detail table.',
    ),
    responsiveBehavior:
      'Sidebar collapses to drawer; charts stack above horizontally scrollable breakdown table.',
    tokenDependencies: TOKEN_PRESETS.table,
    evidenceRefs: ['EVID-DOM-001', 'EVID-HCI-002', 'EVID-SYS-005'],
    antiPatternRefs: ['ANTI-LAY-001', 'ANTI-LAY-002', 'ANTI-TYP-003'],
    externalReferenceIds: ['OS-DASH-02', 'OS-DASH-03', 'OS-CHRT-01'],
  }),
  defineDescriptor({
    id: 'CMP-DASH-OPERATIONAL',
    name: 'Operational Dashboard Composition',
    description:
      'Action-first live workspace uniting active queue/alerts, priority filters, status counts, and rapid triage table/drawer.',
    primaryCategory: 'dashboards',
    secondaryCategories: ['tables', 'navigation'],
    family: 'dashboard-compositions',
    granularity: 'composition',
    semanticPurpose:
      'Directs operator attention to items requiring immediate action or resolution.',
    problemAddressed:
      'Keeps queues, orders, tickets, or workflows moving without decorative chart noise.',
    searchTerms: ['operational dashboard', 'ops console', 'queue dashboard', 'triage'],
    aliases: ['ops-dashboard', 'command-center'],
    capabilities: ['priority-queue', 'rapid-filtering', 'detail-drawer', 'status-badges'],
    suitableContexts: [
      'Order fulfillment',
      'Support triage',
      'Logistics ops',
      'Industrial dispatch',
    ],
    discouragedContexts: ['Executive quarterly storytelling'],
    misuseWarnings: [
      'Never bury urgent exceptions behind oversized decorative welcome banners or vanity charts.',
    ],
    recommendedVisualDirections: [
      'VDIR-DATA-DENSE',
      'VDIR-INDUSTRIAL',
      'VDIR-TECHNICAL',
      'VDIR-SWISS',
      'VDIR-CORPORATE',
    ],
    directionAdaptationNotes:
      'Functionally compatible with all 12 visual directions (including playful/consumer apps needing an ops console). Dense typography, crisp borders, and clear semantic urgency badges.',
    contentSlots: [
      {
        name: 'statusSummary',
        description: 'Actionable counts linking directly into filtered queue.',
        required: true,
        acceptedContent: 'Metric/status strip',
      },
      {
        name: 'workQueue',
        description: 'Selectable/filterable operational table.',
        required: true,
        acceptedContent: 'Data table',
      },
      {
        name: 'inspector',
        description: 'Contextual detail drawer for selected item.',
        required: false,
        acceptedContent: 'Drawer/sheet',
      },
    ],
    variants: [
      {
        id: 'queue-and-drawer',
        label: 'Queue + Drawer',
        purpose: 'Preserves queue context while inspecting one item.',
      },
    ],
    interactionComplexity: 'VERY_HIGH',
    interactionStates: [
      {
        state: 'live-refresh',
        trigger: 'Incoming update',
        visualCue: 'Polite freshness timestamp + optional manual refresh',
      },
      {
        state: 'item-selected',
        trigger: 'Row open',
        visualCue: 'Highlighted active row + detail sheet',
      },
    ],
    compositionRelations: [
      { targetId: 'CMP-NAV-SIDEBAR', relation: 'contains', required: true },
      { targetId: 'CMP-TBL-SELECTABLE-ROWS', relation: 'contains', required: true },
      { targetId: 'CMP-TBL-FILTERABLE', relation: 'contains', required: true },
      { targetId: 'CMP-DATA-STATUS-INDICATOR', relation: 'contains', required: true },
      { targetId: 'CMP-OVRL-DRAWER-SHEET', relation: 'optional-child', required: false },
    ],
    accessibility: dashA11y(
      'Actionable alert queue precedes secondary context; drawer restores focus to triggering row.',
    ),
    responsiveBehavior:
      'Drawer becomes full-screen overlay; table maintains pinned ID column scroll.',
    tokenDependencies: TOKEN_PRESETS.table,
    evidenceRefs: ['EVID-DOM-001', 'EVID-A11Y-001'],
    antiPatternRefs: ['ANTI-LAY-001', 'ANTI-A11Y-001'],
    externalReferenceIds: ['OS-DASH-03', 'OS-LAYT-01'],
  }),
  defineDescriptor({
    id: 'CMP-DASH-ADMINISTRATIVE',
    name: 'Administrative Dashboard Composition',
    description:
      'Back-office CRUD and governance workspace uniting sidebar nav, entity search/tables, user/role management, and audit logs.',
    primaryCategory: 'dashboards',
    secondaryCategories: ['tables', 'forms', 'navigation'],
    family: 'dashboard-compositions',
    granularity: 'composition',
    semanticPurpose:
      'Supports accurate creation, editing, permissioning, and auditing of system records.',
    problemAddressed:
      'Organizes heterogeneous administrative entities predictably with safe destructive workflows.',
    searchTerms: ['admin dashboard', 'admin panel', 'back office', 'crud console'],
    aliases: ['admin-console', 'back-office'],
    capabilities: ['crud-navigation', 'role-aware-ui', 'audit-trail', 'safe-destructive-confirm'],
    suitableContexts: ['B2B admin portals', 'CMS backends', 'Healthcare/education administration'],
    discouragedContexts: ['Consumer promotional pages'],
    misuseWarnings: ['Frontend UI role-hiding never replaces backend authorization enforcement.'],
    recommendedVisualDirections: [
      'VDIR-CORPORATE',
      'VDIR-SWISS',
      'VDIR-TECHNICAL',
      'VDIR-MINIMALIST',
    ],
    directionAdaptationNotes:
      'Functionally compatible with all 12 visual directions. Calm utilitarian layout minimizing visual fatigue across long editing sessions.',
    contentSlots: [
      {
        name: 'sidebar',
        description: 'Entity & settings navigation.',
        required: true,
        acceptedContent: 'Sidebar nav',
      },
      {
        name: 'entityView',
        description: 'Searchable/filterable management table or form.',
        required: true,
        acceptedContent: 'Table or settings form',
      },
    ],
    variants: [
      {
        id: 'crud-workspace',
        label: 'CRUD Workspace',
        purpose: 'Consistent list → detail → edit rhythm.',
      },
    ],
    interactionComplexity: 'HIGH',
    interactionStates: [
      {
        state: 'default',
        trigger: 'Loaded',
        visualCue: 'Clear hierarchy with explicit create/edit actions',
      },
    ],
    compositionRelations: [
      { targetId: 'CMP-NAV-SIDEBAR', relation: 'contains', required: true },
      { targetId: 'CMP-NAV-BREADCRUMBS', relation: 'optional-child', required: false },
      { targetId: 'CMP-TBL-FILTERABLE', relation: 'contains', required: true },
      { targetId: 'CMP-FORM-SETTINGS', relation: 'optional-child', required: false },
      { targetId: 'CMP-MODL-DESTRUCTIVE-CONFIRM', relation: 'optional-child', required: false },
    ],
    accessibility: dashA11y(
      'Breadcrumbs and sidebar clarify entity depth; destructive confirmations require modal dialog.',
    ),
    responsiveBehavior: 'Mobile collapses sidebar into drawer and keeps table actions accessible.',
    tokenDependencies: TOKEN_PRESETS.table,
    evidenceRefs: ['EVID-A11Y-005', 'EVID-SYS-004'],
    antiPatternRefs: ['ANTI-INT-004', 'ANTI-LAY-001'],
    externalReferenceIds: ['OS-DASH-03', 'OS-COMP-02'],
    nonFrontendResponsibilities: [
      'RBAC/ABAC authorization, audit-log immutability, and server mutations are backend responsibilities.',
    ],
  }),
  defineDescriptor({
    id: 'CMP-DASH-MONITORING',
    name: 'Monitoring & Telemetry Dashboard',
    description:
      'High-clarity health monitoring layout pairing system status banner, dense metric grid, latency/distribution charts, and live event timeline.',
    primaryCategory: 'dashboards',
    secondaryCategories: ['charts', 'data-display'],
    family: 'dashboard-compositions',
    granularity: 'composition',
    semanticPurpose: 'Reveals uptime, threshold breaches, and incident correlation swiftly.',
    problemAddressed:
      'Supports SRE, industrial control, and clinical monitoring where misread state is costly.',
    searchTerms: [
      'monitoring',
      'telemetry',
      'observability',
      'industrial control',
      'status dashboard',
    ],
    aliases: ['telemetry-dashboard', 'noc-view'],
    capabilities: [
      'status-hierarchy',
      'freshness-indicator',
      'pause-auto-refresh',
      'threshold-alerts',
    ],
    suitableContexts: [
      'Cloud observability',
      'Industrial SCADA/control interfaces',
      'Infrastructure ops',
    ],
    discouragedContexts: ['Low-frequency editorial blogs'],
    misuseWarnings: [
      'Provide pause/stop control for auto-refreshing moving content (>5s, WCAG 2.2 SC 2.2.2).',
      'Never use flashing red alerts (>3 flashes/sec violates SC 2.3.1 / SC 2.3.2).',
    ],
    recommendedVisualDirections: [
      'VDIR-INDUSTRIAL',
      'VDIR-TECHNICAL',
      'VDIR-DATA-DENSE',
      'VDIR-SWISS',
    ],
    directionAdaptationNotes:
      'Functionally compatible with all 12 visual directions when monitoring workflows require it; high-contrast surfaces and zero decorative glow recommended.',
    contentSlots: [
      {
        name: 'healthBanner',
        description: 'Top-level aggregate system status + last updated timestamp + Pause toggle.',
        required: true,
        acceptedContent: 'Status + control',
      },
      {
        name: 'telemetry',
        description: 'Time-series & distribution panels.',
        required: true,
        acceptedContent: 'Charts',
      },
      {
        name: 'eventLog',
        description: 'Dense operational table or timeline.',
        required: true,
        acceptedContent: 'Grid/timeline',
      },
    ],
    variants: [
      {
        id: 'incident-first',
        label: 'Incident First',
        purpose: 'Surfaces active degraded/critical components before nominal ones.',
      },
    ],
    interactionComplexity: 'VERY_HIGH',
    interactionStates: [
      {
        state: 'nominal',
        trigger: 'All checks healthy',
        visualCue: 'Quiet neutral state — avoid loud green walls',
      },
      {
        state: 'degraded',
        trigger: 'Threshold crossed',
        visualCue: 'Icon + text badge + semantic warning/danger token',
      },
    ],
    compositionRelations: [
      { targetId: 'CMP-DATA-STATUS-INDICATOR', relation: 'contains', required: true },
      { targetId: 'CMP-CHRT-LINE-SERIES', relation: 'contains', required: true },
      { targetId: 'CMP-CHRT-DISTRIBUTION', relation: 'optional-child', required: false },
      { targetId: 'CMP-TBL-DENSE-OPERATIONAL', relation: 'contains', required: true },
      { targetId: 'CMP-DATA-TIMELINE', relation: 'optional-child', required: false },
    ],
    accessibility: dashA11y(
      'Critical alerts appear first with Pause auto-refresh control and zero flashing indicators.',
    ),
    responsiveBehavior:
      'Stacks health banner, active incidents, charts, and scrollable log cleanly.',
    tokenDependencies: TOKEN_PRESETS.table,
    evidenceRefs: ['EVID-DOM-001', 'EVID-A11Y-001'],
    antiPatternRefs: ['ANTI-A11Y-001', 'ANTI-COL-004', 'ANTI-COL-003'],
    externalReferenceIds: ['OS-CHRT-01', 'OS-CHRT-04', 'OS-DASH-03', 'OS-DASH-05'],
  }),
  defineDescriptor({
    id: 'CMP-DASH-KPI-SUMMARY',
    name: 'KPI Summary Composition',
    description:
      'Focused executive or domain overview uniting 3-6 prioritized metric cards/strips with explicit comparison periods and drill-down links.',
    primaryCategory: 'dashboards',
    secondaryCategories: ['cards', 'data-display'],
    family: 'dashboard-compositions',
    granularity: 'section',
    semanticPurpose: 'Communicates top-level health without burying readers in raw logs.',
    problemAddressed:
      'Prevents wall-of-widgets overload by prioritizing strictly the metrics that drive decisions.',
    searchTerms: ['kpi summary', 'executive overview', 'metrics row', 'scorecard'],
    aliases: ['kpi-strip', 'executive-summary'],
    capabilities: ['prioritized-metrics', 'comparison-period', 'drilldown-link'],
    suitableContexts: [
      'Financial dashboards',
      'Executive summaries',
      'Healthcare clinic overviews',
    ],
    discouragedContexts: ['When metrics lack clear definitions, units, or comparison periods'],
    misuseWarnings: [
      'Cap at 3-6 primary metrics with distinct emphasis; never invent placeholder percentages.',
    ],
    directionAdaptationNotes:
      'Uses hairline dividers or minimal strips instead of redundant nested cards.',
    contentSlots: [
      {
        name: 'periodLabel',
        description: 'Shared reporting timeframe.',
        required: true,
        acceptedContent: 'Text label',
      },
      {
        name: 'metrics',
        description: '3-6 prioritized KPI entries.',
        required: true,
        acceptedContent: 'Metric cards/strips',
        cardinality: '3-6',
      },
    ],
    variants: [
      {
        id: 'ruled-strip',
        label: 'Ruled Strip',
        purpose: 'Single container divided by hairlines to prevent card soup.',
      },
    ],
    interactionComplexity: 'LOW',
    interactionStates: [
      {
        state: 'default',
        trigger: 'Loaded',
        visualCue: 'Tabular aligned headline figures + signed delta text',
      },
    ],
    compositionRelations: [
      { targetId: 'CMP-CARD-METRIC', relation: 'contains', required: true },
      { targetId: 'CMP-CHRT-KPI-TREND', relation: 'optional-child', required: false },
    ],
    accessibility: dashA11y('Shared period heading scopes all child KPI readings cleanly.'),
    responsiveBehavior: 'Adapts cleanly across 1/2/3-column grids without truncating digits.',
    tokenDependencies: TOKEN_PRESETS.card,
    evidenceRefs: ['EVID-DOM-001', 'EVID-HCI-002'],
    antiPatternRefs: ['ANTI-LAY-001', 'ANTI-TYP-003'],
  }),
  defineDescriptor({
    id: 'CMP-DASH-REPORTING-OVERVIEW',
    name: 'Reporting & Overview Composition',
    description:
      'Structured periodic report composition combining executive narrative summary, key figures, chart panels, data table, and export trigger.',
    primaryCategory: 'dashboards',
    secondaryCategories: ['charts', 'tables'],
    family: 'dashboard-compositions',
    granularity: 'composition',
    semanticPurpose:
      'Packages periodic performance or compliance data for human review and print/export.',
    problemAddressed: 'Bridges interactive live views and calm readable stakeholder reports.',
    searchTerms: ['reporting dashboard', 'report overview', 'periodic report', 'export report'],
    aliases: ['report-view', 'overview-page'],
    capabilities: ['narrative-summary', 'print-friendly-flow', 'export-trigger', 'period-selector'],
    suitableContexts: [
      'Monthly financial reports',
      'Compliance audits',
      'Educational progress reports',
    ],
    discouragedContexts: ['Low-latency live operational dispatch'],
    misuseWarnings: [
      'Print styles must drop hidden scrollbars and ensure high-contrast ink output.',
    ],
    directionAdaptationNotes: 'Editorial typography hierarchy paired with tabular precision.',
    contentSlots: [
      {
        name: 'header',
        description: 'Report title, timeframe, generation date, export action.',
        required: true,
        acceptedContent: 'Header + actions',
      },
      {
        name: 'highlights',
        description: 'Concise factual summary + KPI strip.',
        required: true,
        acceptedContent: 'Summary + KPIs',
      },
      {
        name: 'details',
        description: 'Charts and itemized table.',
        required: true,
        acceptedContent: 'Charts + tables',
      },
    ],
    variants: [
      {
        id: 'stakeholder-report',
        label: 'Stakeholder Report',
        purpose: 'Calm editorial pacing with print readiness.',
      },
    ],
    interactionComplexity: 'MEDIUM',
    interactionStates: [
      {
        state: 'default',
        trigger: 'Loaded',
        visualCue: 'Clean vertical narrative + structured data',
      },
    ],
    compositionRelations: [
      { targetId: 'CMP-DASH-KPI-SUMMARY', relation: 'contains', required: true },
      { targetId: 'CMP-CHRT-BAR-COMPARISON', relation: 'optional-child', required: false },
      { targetId: 'CMP-TBL-BASIC-DATA', relation: 'contains', required: true },
    ],
    accessibility: dashA11y('Logical document outline allows linear reading and clean printing.'),
    responsiveBehavior: 'Linear vertical flow on mobile and print media.',
    tokenDependencies: TOKEN_PRESETS.table,
    evidenceRefs: ['EVID-TYP-001', 'EVID-DOM-001'],
    antiPatternRefs: ['ANTI-TYP-003', 'ANTI-LAY-001'],
    externalReferenceIds: ['OS-DASH-02'],
  }),
];
