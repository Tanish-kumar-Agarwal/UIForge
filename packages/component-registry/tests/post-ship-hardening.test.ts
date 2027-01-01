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

