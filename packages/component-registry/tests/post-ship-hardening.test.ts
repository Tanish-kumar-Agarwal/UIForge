import { describe, expect, it } from 'vitest';
import type { ComponentDescriptor, ComponentId, PageCompositionRequest } from '@uiforge/contracts';
import {
  evaluateSlotPlacementCompatibility,
  getCanonicalComponentRegistry,
  parseNaturalLanguageQuery,
  selectCandidatesWithBucketPreservation,
} from '../src/index.js';

const reg = getCanonicalComponentRegistry();

function mkSlotRank(
  slotId: string,
  slotRole: string,
  ids: ComponentId[],
  extra?: Partial<Parameters<typeof reg.rankSlotCandidates>[0]>,
) {
  return reg.rankSlotCandidates({
    slotId,
    slotRole,
    required: true,
    allowAdaptedPlacement: true,
    discoveryResult: reg.discover({ ids }),
    ...extra,
  });
}

describe('Post-Shipping Hardening — Visualization Readiness Enforcement (§4–§5)', () => {
  it('blocks L4 mandatory visualization conflicts, preserves all 12 diagnostics, prefers valid chart alternatives, and honours justified exceptions', () => {
    // 1. L4 exact reproduction: MUST return NO_VIABLE_COMPOSITION while preserving ALL 12 diagnostics!
    const l4 = reg.composePage({
      pageId: 'l4-viz-mismatch',
      pageTitle: 'Inconsistent Charts',
      pageArchetype: 'DASHBOARD',
      requiredRequirementIds: ['REQ-C1', 'REQ-C2'],
      slots: [
        {
          slotId: 'c1',
          slotRole: 'Revenue time series line chart',
          pageRegion: 'main',
          required: true,
          visualizationSpec: {
            slotId: 'c1',
            metricKey: 'rev',
            dataShape: 'time-series',
            categoricalPaletteId: 'pal-a',
            semanticColorRole: 'revenue',
            currencyCode: 'USD',
            numericPrecision: 2,
            unit: 'USD',
            dateFormat: 'ISO',
            timezone: 'UTC',
            hasLegend: true,
            hasAxisLabels: true,
            hasAccessibleAlternative: true,
            vizLibrary: 'recharts',
          },
          requirementIds: ['REQ-C1'],
          ranking: mkSlotRank('c1', 'Revenue time series line chart', ['CMP-CHRT-LINE-SERIES']),
        },
        {
          slotId: 'c2',
          slotRole: 'Revenue pie chart for time series',
          pageRegion: 'main',
          required: true,
          visualizationSpec: {
            slotId: 'c2',
            metricKey: 'rev',
            dataShape: 'time-series',
            categoricalPaletteId: 'pal-b',
            semanticColorRole: 'profit',
            currencyCode: 'EUR',
            numericPrecision: 0,
            unit: 'EUR',
            dateFormat: 'US',
            timezone: 'America/New_York',
            hasLegend: false,
            hasAxisLabels: false,
            hasAccessibleAlternative: false,
            vizLibrary: 'chartjs',
          },
          requirementIds: ['REQ-C2'],
          ranking: mkSlotRank('c2', 'Pie chart', ['CMP-CHRT-PART-TO-WHOLE']),
        },
      ],
    });
    expect(l4.outcome).toBe('NO_VIABLE_COMPOSITION');
    expect(l4.totalGlobalScore).toBeNull();
    const vizDim = l4.dimensionEvaluations.find(
      (d) => d.dimension === 'dataVisualizationConsistency',
    )!;
    expect(vizDim.applicability).toBe('APPLICABLE');
    const codes = vizDim.diagnostics.map((d) => d.code);
    for (const expected of [
      'VIZ-PALETTE-DRIFT',
      'VIZ-PRECISION-DRIFT',
      'VIZ-LIBRARY-FRAGMENTATION',
      'VIZ-CURRENCY-DRIFT',
      'VIZ-DATE-DRIFT',
      'VIZ-TIMEZONE-DRIFT',
      'VIZ-UNIT-CONFLICT',
      'VIZ-SEMANTIC-COLOR-CONFLICT',
      'VIZ-CHART-MISMATCH',
      'VIZ-MISSING-LEGEND',
      'VIZ-MISSING-AXIS-LABELS',
      'VIZ-NO-A11Y-ALT',
    ]) {
      expect(codes).toContain(expected);
    }
    const currDiag = vizDim.diagnostics.find((d) => d.code === 'VIZ-CURRENCY-DRIFT')!;
    expect(currDiag.enforcementClass).toBe('MANDATORY_CONFLICT');
    expect(currDiag.readinessImpact).toBe('BLOCKS_COMPOSITION');
    expect(currDiag.suggestedCorrection).toBeTruthy();

    // 2. Solver selects valid alternative (line series) over invalid pie chart on mandatory time-series task!
    const altRes = reg.composePage({
      pageId: 'viz-alt-select',
      pageTitle: 'Choose Valid Chart',
      pageArchetype: 'DASHBOARD',
      requiredRequirementIds: ['REQ-T'],
      slots: [
        {
          slotId: 'trend',
          slotRole: 'Monthly trend chart',
          pageRegion: 'main',
          required: true,
          visualizationSpec: {
            slotId: 'trend',
            dataShape: 'time-series',
            metricKey: 'mrr',
            unit: 'USD',
            hasAccessibleAlternative: true,
          },
          requirementIds: ['REQ-T'],
          ranking: mkSlotRank('trend', 'Trend chart', [
            'CMP-CHRT-PART-TO-WHOLE',
            'CMP-CHRT-LINE-SERIES',
          ]),
        },
      ],
    });
    expect(['COMPOSED', 'COMPOSED_WITH_CONDITIONS', 'TIE_REQUIRES_APPROVAL']).toContain(
      altRes.outcome,
    );
    expect(altRes.selectedAssignments[0]!.componentId).toBe('CMP-CHRT-LINE-SERIES');

    // 3. Verified unit conversion, separated currencies, explicit timezone labels, direct labels, non-mandatory task exception
    const excRes = reg.composePage({
      pageId: 'viz-exceptions',
      pageTitle: 'Justified Exceptions',
      pageArchetype: 'DASHBOARD',
      requiredRequirementIds: [],
      slots: [
        {
          slotId: 'a',
          slotRole: 'US Revenue line chart',
          pageRegion: 'main',
          required: true,
          visualizationSpec: {
            slotId: 'a',
            metricKey: 'us_rev',
            dataShape: 'time-series',
            currencyCode: 'USD',
            separateCurrencyContext: true,
            unit: 'ms',
            unitConversionVerified: true,
            timezone: 'UTC',
            explicitTimezoneLabel: true,
            hasLegend: false,
            hasDirectLabels: true,
            hasAccessibleAlternative: true,
          },
          requirementIds: [],
          ranking: mkSlotRank('a', 'Line chart', ['CMP-CHRT-LINE-SERIES']),
        },
        {
          slotId: 'b',
          slotRole: 'EU Payouts table',
          pageRegion: 'main',
          required: true,
          visualizationSpec: {
            slotId: 'b',
            metricKey: 'eu_pay',
            dataShape: 'tabular-record-set',
            currencyCode: 'EUR',
            separateCurrencyContext: true,
            unit: 's',
            unitConversionVerified: true,
            timezone: 'Europe/Berlin',
            explicitTimezoneLabel: true,
          },
          requirementIds: [],
          ranking: mkSlotRank('b', 'Table', ['CMP-TBL-SORTABLE']),
        },
      ],
    });
    expect(['COMPOSED', 'TIE_REQUIRES_APPROVAL']).toContain(excRes.outcome);
    const excDim = excRes.dimensionEvaluations.find(
      (d) => d.dimension === 'dataVisualizationConsistency',
    )!;
    expect(excDim.diagnostics.every((d) => d.enforcementClass === 'ADVISORY_WARNING')).toBe(true);

    // 4. Missing VisualizationSlotSpec on chart -> CONDITIONAL_EVIDENCE (COMPOSED_WITH_CONDITIONS!)
    const missSpec = reg.composePage({
      pageId: 'viz-miss-spec',
      pageTitle: 'Missing Spec',
      pageArchetype: 'DASHBOARD',
      requiredRequirementIds: [],
      slots: [
        {
          slotId: 'ch',
          slotRole: 'Line chart',
          pageRegion: 'main',
          required: true,
          requirementIds: [],
          ranking: mkSlotRank('ch', 'Line chart', ['CMP-CHRT-LINE-SERIES']),
        },
      ],
    });
    expect(missSpec.outcome).toBe('COMPOSED_WITH_CONDITIONS');
    const missDim = missSpec.dimensionEvaluations.find(
      (d) => d.dimension === 'dataVisualizationConsistency',
    )!;
    expect(missDim.diagnostics.some((d) => d.code === 'VIZ-SPEC-MISSING')).toBe(true);

    // 5. Partial unit/currency metadata across shared metric -> CONDITIONAL_EVIDENCE
    const partialUnit = reg.composePage({
      pageId: 'viz-partial-unit',
      pageTitle: 'Partial Unit',
      pageArchetype: 'DASHBOARD',
      requiredRequirementIds: [],
      slots: [
        {
          slotId: 'c1',
          slotRole: 'Latency chart',
          pageRegion: 'main',
          required: true,
          visualizationSpec: {
            slotId: 'c1',
            metricKey: 'latency',
            dataShape: 'time-series',
            unit: 'ms',
            hasAccessibleAlternative: true,
          },
          requirementIds: [],
          ranking: mkSlotRank('c1', 'Latency chart', ['CMP-CHRT-LINE-SERIES']),
        },
        {
          slotId: 'k1',
          slotRole: 'Latency KPI',
          pageRegion: 'main',
          required: true,
          visualizationSpec: {
            slotId: 'k1',
            metricKey: 'latency',
            dataShape: 'single-kpi',
          },
          requirementIds: [],
          ranking: mkSlotRank('k1', 'Latency KPI', ['CMP-CARD-METRIC']),
        },
      ],
    });
    expect(partialUnit.outcome).toBe('COMPOSED_WITH_CONDITIONS');
    expect(
      partialUnit.dimensionEvaluations
        .find((d) => d.dimension === 'dataVisualizationConsistency')!
        .diagnostics.some((d) => d.code === 'VIZ-UNIT-CONTEXT-UNKNOWN'),
    ).toBe(true);

    // 5. Single-fault missing required accessible alternative MUST block alone (HM04)
    const onlyNoAlt = reg.composePage({
      pageId: 'viz-only-no-alt',
      pageTitle: 'Only No A11y Alt',
      pageArchetype: 'DASHBOARD',
      requiredRequirementIds: [],
      slots: [
        {
          slotId: 'c1',
          slotRole: 'Line chart',
          pageRegion: 'main',
          required: true,
          visualizationSpec: {
            slotId: 'c1',
            dataShape: 'time-series',
            hasAccessibleAlternative: false,
          },
          requirementIds: [],
          ranking: mkSlotRank('c1', 'Line chart', ['CMP-CHRT-LINE-SERIES']),
        },
      ],
    });
    expect(onlyNoAlt.outcome).toBe('NO_VIABLE_COMPOSITION');
    expect(
      onlyNoAlt.dimensionEvaluations
        .find((d) => d.dimension === 'dataVisualizationConsistency')!
        .diagnostics.some(
          (d) => d.code === 'VIZ-NO-A11Y-ALT' && d.enforcementClass === 'MANDATORY_CONFLICT',
        ),
    ).toBe(true);

    // 5b. Same-metric verified unit conversion exception (HM05)
    const sameMetricConv = reg.composePage({
      pageId: 'viz-same-metric-conv',
      pageTitle: 'Same Metric Verified Conversion',
      pageArchetype: 'DASHBOARD',
      requiredRequirementIds: [],
      slots: [
        {
          slotId: 'lat-c',
          slotRole: 'Latency chart',
          pageRegion: 'main',
          required: true,
          visualizationSpec: {
            slotId: 'lat-c',
            metricKey: 'latency',
            dataShape: 'time-series',
            unit: 'ms',
            unitConversionVerified: true,
            hasAccessibleAlternative: true,
          },
          requirementIds: [],
          ranking: mkSlotRank('lat-c', 'Latency chart', ['CMP-CHRT-LINE-SERIES']),
        },
        {
          slotId: 'lat-k',
          slotRole: 'Latency KPI',
          pageRegion: 'main',
          required: true,
          visualizationSpec: {
            slotId: 'lat-k',
            metricKey: 'latency',
            dataShape: 'single-kpi',
            unit: 's',
            unitConversionVerified: true,
          },
          requirementIds: [],
          ranking: mkSlotRank('lat-k', 'Latency KPI', ['CMP-CARD-METRIC']),
        },
      ],
    });
    expect(['COMPOSED', 'TIE_REQUIRES_APPROVAL']).toContain(sameMetricConv.outcome);
    expect(
      sameMetricConv.dimensionEvaluations
        .find((d) => d.dimension === 'dataVisualizationConsistency')!
        .diagnostics.some(
          (d) => d.code === 'VIZ-UNIT-CONFLICT' && d.enforcementClass === 'ADVISORY_WARNING',
        ),
    ).toBe(true);

    // 6. Non-mandatory chart mismatch + non-mandatory alt omission stay ADVISORY_WARNING
    const optChart = reg.composePage({
      pageId: 'viz-opt-mismatch',
      pageTitle: 'Exploratory Chart',
      pageArchetype: 'DASHBOARD',
      requiredRequirementIds: [],
      slots: [
        {
          slotId: 'exp',
          slotRole: 'Optional exploratory chart',
          pageRegion: 'main',
          required: true,
          visualizationSpec: {
            slotId: 'exp',
            dataShape: 'time-series',
            isMandatoryTask: false,
            hasAccessibleAlternative: false,
            accessibleAlternativeRequired: false,
          },
          requirementIds: [],
          ranking: mkSlotRank('exp', 'Exploratory chart', ['CMP-CHRT-PART-TO-WHOLE']),
        },
      ],
    });
    expect(['COMPOSED', 'TIE_REQUIRES_APPROVAL']).toContain(optChart.outcome);

    // 7. Non-viz page remains NOT_APPLICABLE
    const noViz = reg.composePage({
      pageId: 'no-viz',
      pageTitle: 'Settings',
      pageArchetype: 'SETTINGS',
      requiredRequirementIds: [],
      slots: [
        {
          slotId: 'f',
          slotRole: 'Settings form',
          pageRegion: 'main',
          required: true,
          requirementIds: [],
          ranking: mkSlotRank('f', 'Settings form', ['CMP-FORM-SETTINGS']),
        },
      ],
    });
    expect(
      noViz.dimensionEvaluations.find((d) => d.dimension === 'dataVisualizationConsistency')!
        .applicability,
    ).toBe('NOT_APPLICABLE');
  });
});

describe('Post-Shipping Hardening — 25 Slot Placement Compatibility Scenarios (§6–§7)', () => {
  const byId = (id: string) => reg.getById(id as ComponentId)!;

  it('evaluates all 25 positive, adaptable, unknown, and incompatible placement scenarios accurately', () => {
    const cases: Array<
      [string, string, Parameters<typeof evaluateSlotPlacementCompatibility>[1], string]
    > = [
      [
        '01-hdr-in-header',
        'CMP-NAV-HEADER-BAR',
        { slotRole: 'Primary header navigation', pageRegion: 'header', orientation: 'HORIZONTAL' },
        'DIRECTLY_COMPATIBLE',
      ],
      [
        '02-side-in-sidebar',
        'CMP-NAV-SIDEBAR',
        { slotRole: 'Vertical sidebar navigation', pageRegion: 'sidebar', orientation: 'VERTICAL' },
        'DIRECTLY_COMPATIBLE',
      ],
      [
        '03-hdr-in-sidebar',
        'CMP-NAV-HEADER-BAR',
        { slotRole: 'Vertical sidebar navigation', pageRegion: 'sidebar', orientation: 'VERTICAL' },
        'INCOMPATIBLE',
      ],
      [
        '04-side-in-header',
        'CMP-NAV-SIDEBAR',
        {
          slotRole: 'Horizontal header navigation',
          pageRegion: 'header',
          orientation: 'HORIZONTAL',
        },
        'INCOMPATIBLE',
      ],
      [
        '05-mobile-in-desktop',
        'CMP-NAV-MOBILE-NAV',
        { slotRole: 'Desktop primary navigation bar', pageRegion: 'header' },
        'INCOMPATIBLE',
      ],
      [
        '06-hdr-to-drawer',
        'CMP-NAV-HEADER-BAR',
        { slotRole: 'Responsive mobile drawer navigation', pageRegion: 'header' },
        'SUPPORTED_ADAPTATION',
      ],
      [
        '07-footer-in-nav',
        'CMP-FOOT-MINIMAL',
        {
          slotRole: 'Primary global navigation',
          pageRegion: 'header',
          expectedCategory: 'navigation',
        },
        'INCOMPATIBLE',
      ],
      [
        '08-breadcrumbs-global',
        'CMP-NAV-BREADCRUMBS',
        {
          slotRole: 'Persistent primary global navigation',
          pageRegion: 'header',
          expectedCategory: 'navigation',
        },
        'INCOMPATIBLE',
      ],
      [
        '09-cmdk-global',
        'CMP-NAV-COMMAND-INTERFACE',
        {
          slotRole: 'Persistent primary global navigation',
          pageRegion: 'header',
          expectedCategory: 'navigation',
        },
        'INCOMPATIBLE',
      ],
      [
        '10-hero-toolbar',
        'CMP-HERO-EDITORIAL',
        { slotRole: 'Compact toolbar control', pageRegion: 'header', containerWidthPx: 320 },
        'INCOMPATIBLE',
      ],
      [
        '11-card-checkout',
        'CMP-CARD-PRODUCT',
        { slotRole: 'Full-page checkout flow', pageRegion: 'main' },
        'INCOMPATIBLE',
      ],
      [
        '12-dash-in-table',
        'CMP-DASH-ANALYTICAL',
        { slotRole: 'Sortable filterable data table', pageRegion: 'main' },
        'INCOMPATIBLE',
      ],
      [
        '13-checkout-field',
        'CMP-ECOM-CHECKOUT',
        { slotRole: 'Basic form field input', pageRegion: 'main' },
        'INCOMPATIBLE',
      ],
      [
        '14-kpi-vs-chart',
        'CMP-CARD-METRIC',
        { slotRole: 'Analytical trend chart', pageRegion: 'main', expectedCategory: 'charts' },
        'INCOMPATIBLE',
      ],
      [
        '15-tooltip-modal',
        'CMP-OVRL-TOOLTIP',
        {
          slotRole: 'Required modal dialog',
          pageRegion: 'overlay-layer',
          expectedCategory: 'modals',
        },
        'INCOMPATIBLE',
      ],
      [
        '16-dialog-inline',
        'CMP-MODL-DIALOG',
        { slotRole: 'Inline helper description', pageRegion: 'inline' },
        'INCOMPATIBLE',
      ],
      [
        '17-card-vs-form',
        'CMP-CARD-CONTENT',
        {
          slotRole: 'Interactive registration form',
          pageRegion: 'main',
          expectedCategory: 'forms',
        },
        'INCOMPATIBLE',
      ],
      [
        '18-heavy-readonly',
        'CMP-TBL-PAGINATED-VIRTUAL',
        { slotRole: 'Simple read-only list', pageRegion: 'main', isReadOnlySimpleSlot: true },
        'CONDITIONAL_ADAPTATION',
      ],
      [
        '19-chart-narrow',
        'CMP-CHRT-LINE-SERIES',
        {
          slotRole: 'Revenue time series chart',
          pageRegion: 'aside',
          containerWidthPx: 180,
          hasVisualizationSpec: true,
          vizDataShape: 'time-series',
        },
        'INCOMPATIBLE',
      ],
      [
        '21-sidebar-sheet',
        'CMP-NAV-SIDEBAR',
        { slotRole: 'Responsive drawer sheet navigation', pageRegion: 'overlay-layer' },
        'SUPPORTED_ADAPTATION',
      ],
      [
        '25-adapt-pref',
        'CMP-INT-BUTTON',
        { slotRole: 'Action control', pageRegion: 'aside', preferredRegions: ['main'] },
        'SUPPORTED_ADAPTATION',
      ],
    ];
    for (const [label, compId, input, expected] of cases) {
      const res = evaluateSlotPlacementCompatibility(byId(compId), input);
      expect(res.status, label).toBe(expected);
    }

    // 20. Locked brownfield nav with incompatible placement fails closed in composePage!
    const lkBad = reg.composePage({
      pageId: 'lk-nav-bad',
      pageTitle: 'Locked Misplaced Nav',
      pageArchetype: 'DASHBOARD',
      requiredRequirementIds: [],
      slots: [
        {
          slotId: 'side',
          slotRole: 'Vertical sidebar navigation',
          pageRegion: 'sidebar',
          required: true,
          lockedComponentId: 'CMP-NAV-HEADER-BAR',
          requirementIds: [],
          ranking: mkSlotRank('side', 'Nav', ['CMP-NAV-HEADER-BAR']),
        },
      ],
    });
    expect(lkBad.outcome).toBe('NO_VIABLE_COMPOSITION');
    expect(lkBad.hardInvariantChecks.some((g) => g.gateId === 'CG-PLACEMENT' && !g.passed)).toBe(
      true,
    );

    // 22. Two labelled nav landmarks in complementary header + sidebar compose validly
    const multiNav = reg.composePage({
      pageId: 'multi-nav-ok',
      pageTitle: 'Dual Nav Valid',
      pageArchetype: 'DOCUMENTATION',
      requiredRequirementIds: [],
      slots: [
        {
          slotId: 'top',
          slotRole: 'Header navigation bar',
          pageRegion: 'header',
          landmarkLabel: 'Global',
          required: true,
          requirementIds: [],
          ranking: mkSlotRank('top', 'Header nav', ['CMP-NAV-HEADER-BAR']),
        },
        {
          slotId: 'side',
          slotRole: 'Vertical sidebar navigation',
          pageRegion: 'sidebar',
          landmarkLabel: 'Docs',
          required: true,
          requirementIds: [],
          ranking: mkSlotRank('side', 'Sidebar nav', ['CMP-NAV-SIDEBAR']),
        },
      ],
    });
    expect(['COMPOSED', 'TIE_REQUIRES_APPROVAL']).toContain(multiNav.outcome);

    // 23. Repeated confirmed product cards compose cleanly without card-soup penalty
    const repCards = reg.composePage({
      pageId: 'rep-cards-ok',
      pageTitle: 'Catalog',
      pageArchetype: 'ECOMMERCE',
      requiredRequirementIds: [],
      slots: [
        {
          slotId: 'g1',
          slotRole: 'Product cards',
          pageRegion: 'main',
          confirmedItemCount: 12,
          hasConfirmedData: true,
          required: true,
          requirementIds: [],
          ranking: mkSlotRank('g1', 'Product cards', ['CMP-CARD-PRODUCT']),
        },
      ],
    });
    expect(['COMPOSED', 'TIE_REQUIRES_APPROVAL']).toContain(repCards.outcome);
    expect(repCards.antiTemplateFindings).toEqual([]);

    // 24. Component without metadata / slot orientation reports UNKNOWN_COMPATIBILITY (not INCOMPATIBLE!)
    const stripped: ComponentDescriptor = {
      ...structuredClone(byId('CMP-INT-BUTTON')),
      metadata: undefined,
    };
    const unkRes = evaluateSlotPlacementCompatibility(stripped, { slotRole: 'Generic slot' });
    expect(unkRes.status).toBe('UNKNOWN_COMPATIBILITY');
  });
});

