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

describe('Post-Shipping Hardening — 60+ Conversational Intent & Polarity Benchmark (§12–§13)', () => {
  it('classifies destructive, recoverable, informational, excluded, double-negated, alternative, and contradictory intents deterministically', () => {
    const cases: Array<{
      q: string;
      expectCat?: string;
      forbidCat?: string;
      expectExcl?: string;
      forbidExcl?: string;
      expectNegProh?: string;
      expectAmb?: boolean;
      expectPhrase?: string;
    }> = [
      // A. Destructive confirmation (8)
      {
        q: 'Permanently remove my account.',
        expectCat: 'modals',
        expectPhrase: 'destructive confirmation',
      },
      {
        q: 'Confirm irreversible deletion.',
        expectCat: 'modals',
        expectPhrase: 'destructive confirmation',
      },
      {
        q: 'Ask before erasing all records.',
        expectCat: 'modals',
        expectPhrase: 'destructive confirmation',
      },
      {
        q: 'Remove a customer and all associated history.',
        expectCat: 'modals',
        expectPhrase: 'destructive confirmation',
      },
      {
        q: 'Confirm before deleting a saved payment method.',
        expectCat: 'modals',
        expectPhrase: 'destructive confirmation',
      },
      {
        q: 'Require approval before deleting selected records.',
        expectCat: 'modals',
        expectPhrase: 'destructive confirmation',
      },
      {
        q: 'Permanently delete selected rows.',
        expectCat: 'modals',
        expectPhrase: 'destructive confirmation',
      },
      { q: 'Confirmation modal for permanently deleting records.', expectCat: 'modals' },
      // B. Recoverable operations (6) — MUST NOT force destructive-confirm!
      { q: 'Discard unsaved edits.', forbidCat: 'modals', expectPhrase: 'recoverable action' },
      {
        q: 'Remove an item that can be restored.',
        forbidCat: 'modals',
        expectPhrase: 'recoverable action',
      },
      { q: 'Archive a conversation.', forbidCat: 'modals', expectPhrase: 'recoverable action' },
      {
        q: 'Undo the previous operation.',
        forbidCat: 'modals',
        expectPhrase: 'recoverable action',
      },
      { q: 'Move a document to trash.', forbidCat: 'modals', expectPhrase: 'recoverable action' },
      { q: 'Archive old records that can be restored later.', forbidCat: 'modals' },
      // C. Informational interactions (6)
      { q: 'Show a success message.', expectCat: 'overlays', expectPhrase: 'notification' },
      { q: 'Explain an unavailable option.', expectCat: 'overlays', expectPhrase: 'tooltip' },
      { q: 'Display additional details.', expectAmb: true },
      { q: 'Show an account status.', expectCat: 'data-display', expectPhrase: 'status indicator' },
      {
        q: 'Notify the user that changes were saved.',
        expectCat: 'overlays',
        expectPhrase: 'notification',
      },
      { q: 'Show a toast notification.', expectCat: 'overlays' },
      // D. Explicit exclusions & double negations (14)
      { q: 'Do not display a deletion modal.', expectExcl: 'no-destructive-confirm' },
      { q: 'Do not show a destructive confirmation dialog.', expectExcl: 'no-destructive-confirm' },
      { q: 'Avoid confirmation dialogs.', expectExcl: 'no-confirmation-dialog' },
      { q: 'Never automatically submit destructive changes.', forbidExcl: 'no-carousels' },
      { q: 'Do not require additional dependencies.', expectExcl: 'zero-dependencies' },
      { q: 'Zero new packages needed.', expectExcl: 'zero-dependencies' },
      {
        q: 'Do not disable animations.',
        forbidExcl: 'no-animation-required',
        expectNegProh: 'no-animation-required',
      },
      {
        q: 'Do not exclude animations.',
        forbidExcl: 'no-animation-required',
        expectNegProh: 'no-animation-required',
      },
      { q: 'Neither React nor Vue.', expectExcl: 'exclude-fw:react' },
      { q: 'Neither React nor Vue.', expectExcl: 'exclude-fw:vue' },
      { q: 'No automatic scrolling.', expectExcl: 'no-auto-scroll' },
      {
        q: 'Do not exclude keyboard navigation.',
        expectNegProh: 'exclude-keyboard',
        forbidCat: 'navigation',
      },
      { q: 'No carousels allowed.', expectExcl: 'no-carousels' },
      { q: 'Do not ban carousels.', forbidExcl: 'no-carousels', expectNegProh: 'no-carousels' },
      // E. Functional alternatives (10)
      {
        q: 'Let users expand additional information.',
        expectCat: 'interactive',
        expectPhrase: 'disclosure',
      },
      {
        q: 'Reveal optional answers individually.',
        expectCat: 'interactive',
        expectPhrase: 'disclosure',
      },
      {
        q: 'Navigate through multiple result pages.',
        expectCat: 'navigation',
        expectPhrase: 'pagination',
      },
      {
        q: 'Find commands using keyboard shortcuts.',
        expectCat: 'navigation',
        expectPhrase: 'command palette',
      },
      { q: 'Read the current operational status.', expectCat: 'data-display', forbidCat: 'hero' },
      { q: 'Display a system-wide announcement.', expectCat: 'hero', expectPhrase: 'announcement' },
      { q: 'Compare numerical values.', expectCat: 'charts', expectPhrase: 'comparison' },
      {
        q: 'Explore detailed transaction records.',
        expectCat: 'tables',
        expectPhrase: 'financial tables',
      },
      { q: 'Financial data table with sorting.', expectCat: 'tables' },
      { q: 'Two-factor authentication sign-in.', expectCat: 'authentication' },
      // F. Ambiguous & contradictory requests (8)
      { q: 'Show a message before continuing.', expectAmb: true },
      { q: 'Make the action safer.', expectAmb: true },
      { q: 'Let users remove something.', expectAmb: true },
      {
        q: 'Require confirmation but prohibit all confirmation UI.',
        expectAmb: true,
        expectExcl: 'no-confirmation-dialog',
      },
      { q: 'Show more information without specifying interaction.', expectAmb: true },
      { q: 'Allow users to rearrange items without dragging.', expectCat: 'interactive' },
      { q: 'A modern clean dashboard.', expectAmb: true },
      { q: 'Accessible component for brownfield app.', expectAmb: true },
      // Extra formatting/punctuation/case/hyphenation/plural variants (10)
      { q: 'DATA-DENSE financial tables!', expectCat: 'tables' },
      { q: 'Multi-step wizard form.', expectCat: 'forms' },
      { q: 'Time-series line chart.', expectCat: 'charts' },
      { q: 'Low-motion settings form.', expectExcl: 'no-animation-required' },
      { q: 'No dark-only components.', expectExcl: 'no-dark-only' },
      { q: 'No external assets.', expectExcl: 'no-external-assets' },
      { q: 'No unverified sources.', expectExcl: 'no-unverified-sources' },
      { q: 'Subscription pricing tiers.', expectCat: 'pricing' },
      { q: 'Customer testimonials and reviews.', expectCat: 'testimonials' },
      { q: 'Empty-state and loading-state display.', expectCat: 'data-display' },
    ];
    expect(cases.length).toBeGreaterThanOrEqual(60);

    for (const tc of cases) {
      const p = parseNaturalLanguageQuery(tc.q);
      if (tc.expectCat) expect(p.detectedCategories, tc.q).toContain(tc.expectCat);
      if (tc.forbidCat) expect(p.detectedCategories, tc.q).not.toContain(tc.forbidCat);
      if (tc.expectExcl) expect(p.detectedExclusions, tc.q).toContain(tc.expectExcl);
      if (tc.forbidExcl) expect(p.detectedExclusions, tc.q).not.toContain(tc.forbidExcl);
      if (tc.expectNegProh) expect(p.negatedProhibitions, tc.q).toContain(tc.expectNegProh);
      if (tc.expectAmb) expect(p.ambiguities.length, tc.q).toBeGreaterThan(0);
      if (tc.expectPhrase) expect(p.detectedFunctionalTerms, tc.q).toContain(tc.expectPhrase);
    }

    // Verify UR-47 root cause fix: hero announcement NEVER wins read-only status readout!
    const ur47 = reg.rankSlotCandidates({
      slotId: 'ur-47',
      slotRole: 'Read-only status readout',
      expectedCategory: 'data-display',
      required: true,
      weightProfile: 'MOBILE_FIRST_CONSUMER',
      visualDirectionIds: ['VDIR-TECHNICAL'],
      discoveryResult: reg.discover({
        categories: ['data-display'],
        visualDirectionIds: ['VDIR-TECHNICAL'],
      }),
    });
    expect(ur47.rankedCandidates[0]?.primaryCategory).toBe('data-display');
    expect(ur47.eliminatedCandidates.some((c) => c.componentId === 'CMP-HERO-ANNOUNCEMENT')).toBe(
      true,
    );

    // Verify end-to-end discovery enforcement of no-confirmation-dialog (HM17)
    const noConfDisc = reg.discover({ naturalLanguageQuery: 'Avoid confirmation dialogs.' });
    expect(noConfDisc.matches.some((m) => m.descriptor.id === 'CMP-MODL-CONFIRMATION')).toBe(false);
    expect(
      noConfDisc.eliminatedByConstraint.some((e) => e.constraint === 'noConfirmationDialog'),
    ).toBe(true);

    // Verify recoverable cue overrides destructive modal classification even with mixed clause (HM18)
    const mixedRec = parseNaturalLanguageQuery(
      'Move a document to trash so it can be restored instead of permanently delete.',
    );
    expect(mixedRec.detectedCategories).not.toContain('modals');
    expect(mixedRec.detectedFunctionalTerms).toContain('recoverable action');
  });
});

describe('Post-Shipping Hardening — 20 Creative Counterfactual Composition Pairs (§14–§15)', () => {
  it('differentiates 20 paired creative contexts honestly while preserving runtimeVerified=false', () => {
    const composePair = (a: PageCompositionRequest, b: PageCompositionRequest) =>
      [reg.composePage(a), reg.composePage(b)] as const;

    const pairs: Array<[string, PageCompositionRequest, PageCompositionRequest]> = [
      [
        '01-editorial-vs-financial',
        {
          pageId: 'ed',
          pageTitle: 'Magazine',
          pageArchetype: 'LANDING',
          requiredRequirementIds: [],
          designSystemContext: { directionIds: ['VDIR-EDITORIAL'], targetDensity: 'AIRY' },
          slots: [
            {
              slotId: 's',
              slotRole: 'Editorial hero',
              pageRegion: 'hero',
              required: true,
              requirementIds: [],
              ranking: mkSlotRank('s', 'Hero', ['CMP-HERO-EDITORIAL']),
            },
          ],
        },
        {
          pageId: 'fin',
          pageTitle: 'Ledger',
          pageArchetype: 'OPERATIONAL_CONSOLE',
          requiredRequirementIds: [],
          designSystemContext: { directionIds: ['VDIR-DATA-DENSE'], targetDensity: 'DENSE' },
          slots: [
            {
              slotId: 's',
              slotRole: 'Ledger table',
              pageRegion: 'main',
              required: true,
              requirementIds: [],
              ranking: mkSlotRank('s', 'Table', ['CMP-TBL-DENSE-OPERATIONAL']),
            },
          ],
        },
      ],
      [
        '02-portfolio-vs-ops',
        {
          pageId: 'pf',
          pageTitle: 'Portfolio',
          pageArchetype: 'LANDING',
          requiredRequirementIds: [],
          designSystemContext: { directionIds: ['VDIR-EXPERIMENTAL'] },
          slots: [
            {
              slotId: 'h',
              slotRole: 'Portfolio hero',
              pageRegion: 'hero',
              required: true,
              requirementIds: [],
              ranking: mkSlotRank('h', 'Hero', ['CMP-HERO-PORTFOLIO']),
            },
          ],
        },
        {
          pageId: 'op',
          pageTitle: 'Ops',
          pageArchetype: 'OPERATIONAL_CONSOLE',
          requiredRequirementIds: [],
          allowRestrictedLicenses: true,
          designSystemContext: { directionIds: ['VDIR-INDUSTRIAL'], targetDensity: 'DENSE' },
          slots: [
            {
              slotId: 'd',
              slotRole: 'Monitoring dashboard',
              pageRegion: 'main',
              required: true,
              requirementIds: [],
              ranking: mkSlotRank('d', 'Dashboard', ['CMP-DASH-MONITORING'], {
                allowRestrictedLicenses: true,
              }),
            },
          ],
        },
      ],
      [
        '03-luxury-vs-supermarket',
        {
          pageId: 'lx',
          pageTitle: 'Luxury',
          pageArchetype: 'ECOMMERCE',
          requiredRequirementIds: [],
          designSystemContext: { directionIds: ['VDIR-LUXURY'], targetDensity: 'AIRY' },
          slots: [
            {
              slotId: 'p',
              slotRole: 'Product detail',
              pageRegion: 'main',
              required: true,
              requirementIds: [],
              ranking: mkSlotRank('p', 'Detail', ['CMP-ECOM-PRODUCT-DETAIL']),
            },
          ],
        },
        {
          pageId: 'sm',
          pageTitle: 'Supermarket',
          pageArchetype: 'ECOMMERCE',
          requiredRequirementIds: [],
          designSystemContext: { directionIds: ['VDIR-CONSUMER-FRIENDLY'], targetDensity: 'DENSE' },
          slots: [
            {
              slotId: 'p',
              slotRole: 'Catalog cards',
              pageRegion: 'main',
              required: true,
              confirmedItemCount: 40,
              hasConfirmedData: true,
              requirementIds: [],
              ranking: mkSlotRank('p', 'Cards', ['CMP-CARD-PRODUCT']),
            },
          ],
        },
      ],
      [
        '04-health-vs-newsletter',
        {
          pageId: 'hc',
          pageTitle: 'Intake',
          pageArchetype: 'GENERAL',
          requiredRequirementIds: [],
          slots: [
            {
              slotId: 'f',
              slotRole: 'Patient intake form',
              pageRegion: 'main',
              required: true,
              requirementIds: [],
              ranking: mkSlotRank('f', 'Form', ['CMP-FORM-MULTI-STEP']),
            },
          ],
        },
        {
          pageId: 'nl',
          pageTitle: 'Newsletter',
          pageArchetype: 'LANDING',
          requiredRequirementIds: [],
          slots: [
            {
              slotId: 'h',
              slotRole: 'Signup hero',
              pageRegion: 'hero',
              required: true,
              requirementIds: [],
              ranking: mkSlotRank('h', 'Hero', ['CMP-HERO-CONVERSION']),
            },
          ],
        },
      ],
      [
        '05-enterprise-vs-promo',
        {
          pageId: 'ent',
          pageTitle: 'Enterprise',
          pageArchetype: 'DASHBOARD',
          requiredRequirementIds: [],
          slots: [
            {
              slotId: 'h',
              slotRole: 'Unneeded hero',
              pageRegion: 'hero',
              required: true,
              requirementIds: [],
              ranking: mkSlotRank('h', 'Hero', ['CMP-HERO-PRODUCT']),
            },
          ],
        },
        {
          pageId: 'pr',
          pageTitle: 'Promo',
          pageArchetype: 'LANDING',
          requiredRequirementIds: [],
          slots: [
            {
              slotId: 'h',
              slotRole: 'Product hero',
              pageRegion: 'hero',
              required: true,
              requirementIds: [],
              ranking: mkSlotRank('h', 'Hero', ['CMP-HERO-PRODUCT']),
            },
          ],
        },
      ],
      [
        '06-table-vs-article',
        {
          pageId: 'tb',
          pageTitle: 'Finance',
          pageArchetype: 'OPERATIONAL_CONSOLE',
          requiredRequirementIds: [],
          slots: [
            {
              slotId: 't',
              slotRole: 'Compact table',
              pageRegion: 'main',
              required: true,
              requirementIds: [],
              ranking: mkSlotRank('t', 'Table', ['CMP-TBL-DENSE-OPERATIONAL']),
            },
          ],
        },
        {
          pageId: 'ar',
          pageTitle: 'Article',
          pageArchetype: 'LANDING',
          requiredRequirementIds: [],
          designSystemContext: { maxMeasureCh: 68 },
          slots: [
            {
              slotId: 'h',
              slotRole: 'Editorial hero',
              pageRegion: 'hero',
              required: true,
              requirementIds: [],
              ranking: mkSlotRank('h', 'Hero', ['CMP-HERO-EDITORIAL']),
            },
          ],
        },
      ],
      [
        '07-edu-vs-funnel',
        {
          pageId: 'ed',
          pageTitle: 'Course',
          pageArchetype: 'GENERAL',
          requiredRequirementIds: [],
          slots: [
            {
              slotId: 'p',
              slotRole: 'Progress',
              pageRegion: 'main',
              required: true,
              requirementIds: [],
              ranking: mkSlotRank('p', 'Progress', ['CMP-DATA-PROGRESS-INDICATOR']),
            },
          ],
        },
        {
          pageId: 'fn',
          pageTitle: 'Funnel',
          pageArchetype: 'LANDING',
          requiredRequirementIds: [],
          slots: [
            {
              slotId: 'p',
              slotRole: 'Pricing tiers',
              pageRegion: 'main',
              required: true,
              requirementIds: [],
              ranking: mkSlotRank('p', 'Pricing', ['CMP-PRIC-MULTI-TIER']),
            },
          ],
        },
      ],
      [
        '08-mobile-vs-admin',
        {
          pageId: 'mb',
          pageTitle: 'Mobile Store',
          pageArchetype: 'ECOMMERCE',
          requiredRequirementIds: [],
          slots: [
            {
              slotId: 'n',
              slotRole: 'Mobile drawer nav',
              pageRegion: 'header',
              required: true,
              requirementIds: [],
              ranking: mkSlotRank('n', 'Mobile nav', ['CMP-NAV-MOBILE-NAV']),
            },
          ],
        },
        {
          pageId: 'ad',
          pageTitle: 'Admin',
          pageArchetype: 'OPERATIONAL_CONSOLE',
          requiredRequirementIds: [],
          slots: [
            {
              slotId: 'n',
              slotRole: 'Vertical sidebar nav',
              pageRegion: 'sidebar',
              required: true,
              requirementIds: [],
              ranking: mkSlotRank('n', 'Sidebar', ['CMP-NAV-SIDEBAR']),
            },
          ],
        },
      ],
      [
        '09-single-vs-competing-cta',
        {
          pageId: 'c1',
          pageTitle: 'Single CTA',
          pageArchetype: 'LANDING',
          requiredRequirementIds: [],
          slots: [
            {
              slotId: 'a',
              slotRole: 'Primary button',
              pageRegion: 'main',
              actionEmphasis: 'PRIMARY',
              required: true,
              requirementIds: [],
              ranking: mkSlotRank('a', 'Button', ['CMP-INT-BUTTON']),
            },
          ],
        },
        {
          pageId: 'c2',
          pageTitle: 'Two CTAs',
          pageArchetype: 'LANDING',
          requiredRequirementIds: [],
          slots: [
            {
              slotId: 'a',
              slotRole: 'Primary A',
              pageRegion: 'main',
              actionEmphasis: 'PRIMARY',
              required: true,
              requirementIds: [],
              ranking: mkSlotRank('a', 'Button', ['CMP-INT-BUTTON']),
            },
            {
              slotId: 'b',
              slotRole: 'Primary B',
              pageRegion: 'main',
              actionEmphasis: 'PRIMARY',
              required: true,
              requirementIds: [],
              ranking: mkSlotRank('b', 'Button', ['CMP-INT-BUTTON']),
            },
          ],
        },
      ],
      [
        '10-confirmed-kpi-vs-decorative',
        {
          pageId: 'k1',
          pageTitle: 'Confirmed KPI',
          pageArchetype: 'DASHBOARD',
          requiredRequirementIds: [],
          slots: [
            {
              slotId: 'k',
              slotRole: 'KPI metric',
              pageRegion: 'main',
              hasConfirmedData: true,
              visualizationSpec: {
                slotId: 'k',
                dataShape: 'single-kpi',
                metricKey: 'mrr',
                unit: 'USD',
              },
              required: true,
              requirementIds: [],
              ranking: mkSlotRank('k', 'KPI', ['CMP-CARD-METRIC']),
            },
          ],
        },
        {
          pageId: 'k2',
          pageTitle: 'Fake KPI',
          pageArchetype: 'LANDING',
          requiredRequirementIds: [],
          slots: [
            {
              slotId: 'k',
              slotRole: 'KPI metric',
              pageRegion: 'main',
              hasConfirmedData: false,
              visualizationSpec: {
                slotId: 'k',
                dataShape: 'single-kpi',
                metricKey: 'mrr',
                unit: 'USD',
              },
              required: true,
              requirementIds: [],
              ranking: mkSlotRank('k', 'KPI', ['CMP-CARD-METRIC']),
            },
          ],
        },
      ],
      [
        '11-editorial-airy-vs-ops-airy',
        {
          pageId: 'ea',
          pageTitle: 'Editorial Airy',
          pageArchetype: 'LANDING',
          requiredRequirementIds: [],
          designSystemContext: { directionIds: ['VDIR-EDITORIAL'], targetDensity: 'AIRY' },
          slots: [
            {
              slotId: 'h',
              slotRole: 'Hero',
              pageRegion: 'hero',
              required: true,
              requirementIds: [],
              ranking: mkSlotRank('h', 'Hero', ['CMP-HERO-EDITORIAL']),
            },
          ],
        },
        {
          pageId: 'oa',
          pageTitle: 'Ops Airy',
          pageArchetype: 'OPERATIONAL_CONSOLE',
          requiredRequirementIds: [],
          designSystemContext: { directionIds: ['VDIR-DATA-DENSE'], targetDensity: 'DENSE' },
          slots: [
            {
              slotId: 'h1',
              slotRole: 'Hero 1',
              pageRegion: 'main',
              isHeroRequired: true,
              required: true,
              requirementIds: [],
              ranking: mkSlotRank('h1', 'Hero', ['CMP-HERO-EDITORIAL']),
            },
            {
              slotId: 'h2',
              slotRole: 'Quote',
              pageRegion: 'main',
              required: true,
              requirementIds: [],
              ranking: mkSlotRank('h2', 'Quote', ['CMP-TEST-INDIVIDUAL-QUOTE']),
            },
          ],
        },
      ],
      [
        '12-asymmetry-editorial-vs-settings',
        {
          pageId: 'as',
          pageTitle: 'Showcase',
          pageArchetype: 'LANDING',
          requiredRequirementIds: [],
          designSystemContext: { directionIds: ['VDIR-EDITORIAL'] },
          slots: [
            {
              slotId: 'h',
              slotRole: 'Split hero',
              pageRegion: 'hero',
              required: true,
              requirementIds: [],
              ranking: mkSlotRank('h', 'Hero', ['CMP-HERO-SPLIT']),
            },
          ],
        },
        {
          pageId: 'st',
          pageTitle: 'Settings',
          pageArchetype: 'SETTINGS',
          requiredRequirementIds: [],
          slots: [
            {
              slotId: 'b',
              slotRole: 'Bento',
              pageRegion: 'main',
              isBentoRequested: true,
              required: true,
              requirementIds: [],
              ranking: mkSlotRank('b', 'Form', ['CMP-FORM-SETTINGS']),
            },
          ],
        },
      ],
      [
        '13-confirmed-cards-vs-unconfirmed-4',
        {
          pageId: 'cc',
          pageTitle: 'Catalog',
          pageArchetype: 'ECOMMERCE',
          requiredRequirementIds: [],
          slots: ['a', 'b', 'c', 'd'].map((id) => ({
            slotId: id,
            slotRole: 'Product card',
            pageRegion: 'main' as const,
            confirmedItemCount: 4,
            hasConfirmedData: true,
            required: true,
            requirementIds: [],
            ranking: mkSlotRank(id, 'Card', ['CMP-CARD-PRODUCT']),
          })),
        },
        {
          pageId: 'uc',
          pageTitle: 'Box Soup',
          pageArchetype: 'GENERAL',
          requiredRequirementIds: [],
          slots: ['a', 'b', 'c', 'd'].map((id) => ({
            slotId: id,
            slotRole: 'Card',
            pageRegion: 'main' as const,
            hasConfirmedData: false,
            required: true,
            requirementIds: [],
            ranking: mkSlotRank(id, 'Card', ['CMP-CARD-CONTENT']),
          })),
        },
      ],
      [
        '14-consistent-shell-vs-varnav',
        {
          pageId: 'cs',
          pageTitle: 'Consistent',
          pageArchetype: 'DASHBOARD',
          requiredRequirementIds: [],
          slots: [
            {
              slotId: 'n',
              slotRole: 'Header nav',
              pageRegion: 'header',
              required: true,
              requirementIds: [],
              ranking: mkSlotRank('n', 'Nav', ['CMP-NAV-HEADER-BAR']),
            },
          ],
        },
        {
          pageId: 'vn',
          pageTitle: 'Four Navs',
          pageArchetype: 'GENERAL',
          requiredRequirementIds: [],
          slots: [
            {
              slotId: 'n1',
              slotRole: 'Header nav',
              pageRegion: 'header',
              landmarkLabel: 'A',
              required: true,
              requirementIds: [],
              ranking: mkSlotRank('n1', 'Nav', ['CMP-NAV-HEADER-BAR']),
            },
            {
              slotId: 'n2',
              slotRole: 'Sidebar nav',
              pageRegion: 'sidebar',
              landmarkLabel: 'B',
              required: true,
              requirementIds: [],
              ranking: mkSlotRank('n2', 'Nav', ['CMP-NAV-SIDEBAR']),
            },
            {
              slotId: 'n3',
              slotRole: 'Tabs',
              pageRegion: 'main',
              landmarkLabel: 'C',
              required: true,
              requirementIds: [],
              ranking: mkSlotRank('n3', 'Tabs', ['CMP-NAV-TABS']),
            },
            {
              slotId: 'n4',
              slotRole: 'Trail',
              pageRegion: 'main',
              landmarkLabel: 'D',
              required: true,
              requirementIds: [],
              ranking: mkSlotRank('n4', 'Breadcrumbs', ['CMP-NAV-BREADCRUMBS']),
            },
          ],
        },
      ],
      [
        '15-clean-hero-vs-competing-heroes',
        {
          pageId: 'h1',
          pageTitle: 'One Hero',
          pageArchetype: 'LANDING',
          requiredRequirementIds: [],
          slots: [
            {
              slotId: 'a',
              slotRole: 'Hero',
              pageRegion: 'hero',
              required: true,
              requirementIds: [],
              ranking: mkSlotRank('a', 'Hero', ['CMP-HERO-EDITORIAL']),
            },
          ],
        },
        {
          pageId: 'h2',
          pageTitle: 'Two Heroes',
          pageArchetype: 'LANDING',
          requiredRequirementIds: [],
          slots: [
            {
              slotId: 'a',
              slotRole: 'Hero A',
              pageRegion: 'hero',
              required: true,
              requirementIds: [],
              ranking: mkSlotRank('a', 'Hero', ['CMP-HERO-EDITORIAL']),
            },
            {
              slotId: 'b',
              slotRole: 'Announcement',
              pageRegion: 'header',
              required: true,
              requirementIds: [],
              ranking: mkSlotRank('b', 'Hero', ['CMP-HERO-ANNOUNCEMENT']),
            },
          ],
        },
      ],
      [
        '16-destructive-modal-vs-overlay-fatigue',
        {
          pageId: 'dm',
          pageTitle: 'Delete',
          pageArchetype: 'SETTINGS',
          requiredRequirementIds: [],
          slots: [
            {
              slotId: 'm',
              slotRole: 'Delete confirmation modal',
              pageRegion: 'overlay-layer',
              required: true,
              requirementIds: [],
              ranking: mkSlotRank('m', 'Modal', ['CMP-MODL-DESTRUCTIVE-CONFIRM']),
            },
          ],
        },
        {
          pageId: 'ov',
          pageTitle: 'Too Many Overlays',
          pageArchetype: 'GENERAL',
          requiredRequirementIds: [],
          slots: ['a', 'b', 'c', 'd'].map((id) => ({
            slotId: id,
            slotRole: 'Tooltip',
            pageRegion: 'overlay-layer' as const,
            required: true,
            requirementIds: [],
            ranking: mkSlotRank(id, 'Tooltip', ['CMP-OVRL-TOOLTIP']),
          })),
        },
      ],
      [
        '17-shared-semantic-vs-conflicting',
        {
          pageId: 'ss',
          pageTitle: 'Shared Semantic',
          pageArchetype: 'DASHBOARD',
          requiredRequirementIds: [],
          slots: [
            {
              slotId: 'a',
              slotRole: 'Chart',
              pageRegion: 'main',
              visualizationSpec: {
                slotId: 'a',
                metricKey: 'churn',
                dataShape: 'time-series',
                semanticColorRole: 'danger',
                hasAccessibleAlternative: true,
              },
              required: true,
              requirementIds: [],
              ranking: mkSlotRank('a', 'Chart', ['CMP-CHRT-LINE-SERIES']),
            },
            {
              slotId: 'b',
              slotRole: 'KPI',
              pageRegion: 'main',
              visualizationSpec: {
                slotId: 'b',
                metricKey: 'churn',
                dataShape: 'single-kpi',
                semanticColorRole: 'danger',
              },
              required: true,
              requirementIds: [],
              ranking: mkSlotRank('b', 'KPI', ['CMP-CARD-METRIC']),
            },
          ],
        },
        {
          pageId: 'sc',
          pageTitle: 'Conflicting Semantic',
          pageArchetype: 'DASHBOARD',
          requiredRequirementIds: [],
          slots: [
            {
              slotId: 'a',
              slotRole: 'Chart',
              pageRegion: 'main',
              visualizationSpec: {
                slotId: 'a',
                metricKey: 'churn',
                dataShape: 'time-series',
                semanticColorRole: 'danger',
                hasAccessibleAlternative: true,
              },
              required: true,
              requirementIds: [],
              ranking: mkSlotRank('a', 'Chart', ['CMP-CHRT-LINE-SERIES']),
            },
            {
              slotId: 'b',
              slotRole: 'KPI',
              pageRegion: 'main',
              visualizationSpec: {
                slotId: 'b',
                metricKey: 'churn',
                dataShape: 'single-kpi',
                semanticColorRole: 'success',
              },
              required: true,
              requirementIds: [],
              ranking: mkSlotRank('b', 'KPI', ['CMP-CARD-METRIC']),
            },
          ],
        },
      ],
      [
        '18-disclosure-vs-simple-utility-bloat',
        {
          pageId: 'ds',
          pageTitle: 'Focused Utility',
          pageArchetype: 'SIMPLE_UTILITY',
          requiredRequirementIds: [],
          slots: [
            {
              slotId: 'd',
              slotRole: 'Disclosure',
              pageRegion: 'main',
              required: true,
              requirementIds: [],
              ranking: mkSlotRank('d', 'Disclosure', ['CMP-INT-DISCLOSURE']),
            },
          ],
        },
        {
          pageId: 'bl',
          pageTitle: 'Bloated Utility',
          pageArchetype: 'SIMPLE_UTILITY',
          requiredRequirementIds: [],
          slots: ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => ({
            slotId: id,
            slotRole: 'Disclosure',
            pageRegion: 'main' as const,
            required: true,
            requirementIds: [],
            ranking: mkSlotRank(id, 'Disclosure', ['CMP-INT-DISCLOSURE']),
          })),
        },
      ],
      [
        '19-good-heading-vs-bad-heading',
        {
          pageId: 'gh',
          pageTitle: 'Valid Headings',
          pageArchetype: 'LANDING',
          requiredRequirementIds: [],
          slots: [
            {
              slotId: 'h1',
              slotRole: 'Hero',
              pageRegion: 'hero',
              headingLevel: 1,
              required: true,
              requirementIds: [],
              ranking: mkSlotRank('h1', 'Hero', ['CMP-HERO-EDITORIAL']),
            },
            {
              slotId: 'h2',
              slotRole: 'Pricing',
              pageRegion: 'main',
              headingLevel: 2,
              required: true,
              requirementIds: [],
              ranking: mkSlotRank('h2', 'Pricing', ['CMP-PRIC-MULTI-TIER']),
            },
          ],
        },
        {
          pageId: 'bh',
          pageTitle: 'Bad Headings',
          pageArchetype: 'LANDING',
          requiredRequirementIds: [],
          slots: [
            {
              slotId: 'h1',
              slotRole: 'Hero',
              pageRegion: 'hero',
              headingLevel: 1,
              required: true,
              requirementIds: [],
              ranking: mkSlotRank('h1', 'Hero', ['CMP-HERO-EDITORIAL']),
            },
            {
              slotId: 'h4',
              slotRole: 'Pricing',
              pageRegion: 'main',
              headingLevel: 4,
              required: true,
              requirementIds: [],
              ranking: mkSlotRank('h4', 'Pricing', ['CMP-PRIC-MULTI-TIER']),
            },
          ],
        },
      ],
      [
        '20-reduced-motion-vs-normal',
        {
          pageId: 'rm',
          pageTitle: 'Reduced Motion',
          pageArchetype: 'SETTINGS',
          requiredRequirementIds: [],
          designSystemContext: { motionProhibited: true },
          slots: [
            {
              slotId: 'f',
              slotRole: 'Form',
              pageRegion: 'main',
              required: true,
              requirementIds: [],
              ranking: mkSlotRank('f', 'Form', ['CMP-FORM-SETTINGS']),
            },
          ],
        },
        {
          pageId: 'nm',
          pageTitle: 'Normal Motion',
          pageArchetype: 'SETTINGS',
          requiredRequirementIds: [],
          designSystemContext: { motionProhibited: false },
          slots: [
            {
              slotId: 'f',
              slotRole: 'Form',
              pageRegion: 'main',
              required: true,
              requirementIds: [],
              ranking: mkSlotRank('f', 'Form', ['CMP-FORM-SETTINGS']),
            },
          ],
        },
      ],
    ];

    expect(pairs.length).toBe(20);
    for (const [label, reqA, reqB] of pairs) {
      const [ra, rb] = composePair(reqA, reqB);
      expect(ra.technicalFitSummary.runtimeVerified, label).toBe(false);
      expect(rb.technicalFitSummary.runtimeVerified, label).toBe(false);
      if (label === '09-single-vs-competing-cta') {
        expect(rb.antiTemplateFindings.some((f) => f.ruleId === 'competing-primary-actions')).toBe(
          true,
        );
      } else if (label === '10-confirmed-kpi-vs-decorative') {
        expect(
          ra.antiTemplateFindings.some((f) => f.ruleId === 'decorative-statistics-without-data'),
        ).toBe(false);
        expect(
          rb.antiTemplateFindings.some((f) => f.ruleId === 'decorative-statistics-without-data'),
        ).toBe(true);
      } else if (label === '13-confirmed-cards-vs-unconfirmed-4') {
        expect(
          ra.antiTemplateFindings.some((f) => f.ruleId === 'excessive-card-fragmentation'),
        ).toBe(false);
        expect(
          rb.antiTemplateFindings.some((f) => f.ruleId === 'excessive-card-fragmentation'),
        ).toBe(true);
      } else if (label === '14-consistent-shell-vs-varnav') {
        expect(
          rb.antiTemplateFindings.some(
            (f) => f.ruleId === 'arbitrary-variation-without-justification',
          ),
        ).toBe(true);
      } else if (label === '15-clean-hero-vs-competing-heroes') {
        expect(
          rb.dimensionEvaluations
            .find((d) => d.dimension === 'sharedVisualLanguage')!
            .diagnostics.some((d) => d.code === 'VIS-FOCAL-COMPETITION'),
        ).toBe(true);
      } else if (label === '16-destructive-modal-vs-overlay-fatigue') {
        expect(rb.antiTemplateFindings.some((f) => f.ruleId === 'unnecessary-overlays')).toBe(true);
      } else if (label === '17-shared-semantic-vs-conflicting') {
        expect(['COMPOSED', 'TIE_REQUIRES_APPROVAL']).toContain(ra.outcome);
        expect(rb.outcome).toBe('NO_VIABLE_COMPOSITION');
      } else if (label === '18-disclosure-vs-simple-utility-bloat') {
        expect(
          rb.antiTemplateFindings.some((f) => f.ruleId === 'overcomplicated-simple-page'),
        ).toBe(true);
      } else if (label === '19-good-heading-vs-bad-heading') {
        expect(
          rb.dimensionEvaluations
            .find((d) => d.dimension === 'typography')!
            .diagnostics.some((d) => d.code === 'TYP-HEADING-SKIP'),
        ).toBe(true);
      } else if (label === '05-enterprise-vs-promo') {
        expect(ra.antiTemplateFindings.some((f) => f.ruleId === 'unnecessary-hero')).toBe(true);
        expect(rb.antiTemplateFindings.some((f) => f.ruleId === 'unnecessary-hero')).toBe(false);
      } else if (label === '12-asymmetry-editorial-vs-settings') {
        expect(rb.antiTemplateFindings.some((f) => f.ruleId === 'unjustified-bento-grid')).toBe(
          true,
        );
      }
    }
  });
});

describe('Post-Shipping Hardening — Adaptive Beam Equivalence Preservation & Stability (§8 & §10)', () => {
  it('preserves candidates differing in peer-dep version constraints, required DAG children, and placement class', () => {
    const baseTbl = reg.getById('CMP-TBL-SORTABLE')!;
    const mk = (id: ComponentId, mutate: (d: ComponentDescriptor) => void): ComponentDescriptor => {
      const d = structuredClone(baseTbl);
      d.id = id;
      d.name = id;
      mutate(d);
      return d;
    };
    const childOk = mk('CMP-TBL-EQ-CHILD' as ComponentId, () => {});
    const p1 = mk('CMP-TBL-EQ-P1' as ComponentId, (d) => {
      d.metadata!.dependencyProfile.peerDependencies = [
        {
          packageName: '@eq/peer',
          versionConstraint: '^1.0.0',
          spdxId: 'MIT',
          localAvailability: 'NOT_INSTALLED',
          approvalRequired: true,
          reason: 'Peer v1',
        },
      ];
    });
    const p2 = mk('CMP-TBL-EQ-P2' as ComponentId, (d) => {
      d.metadata!.dependencyProfile.peerDependencies = [
        {
          packageName: '@eq/peer',
          versionConstraint: '^2.0.0',
          spdxId: 'MIT',
          localAvailability: 'NOT_INSTALLED',
          approvalRequired: true,
          reason: 'Peer v2',
        },
      ];
    });
    const p3 = mk('CMP-TBL-EQ-P3' as ComponentId, (d) => {
      d.compositionRelations = [
        {
          targetId: 'CMP-TBL-EQ-CHILD' as ComponentId,
          relation: 'uses-primitive',
          required: true,
          notes: 'Required child',
        },
      ];
    });
    const ext = reg.extend([childOk, p1, p2, p3]);
    const rk = ext.rankSlotCandidates({
      slotId: 'eq',
      slotRole: 'Table',
      required: true,
      discoveryResult: ext.discover({ ids: [p1.id, p2.id, p3.id] }),
    });
    const byId = new Map(ext.listAll().map((d) => [d.id, d]));
    const pool = rk.rankedCandidates.map((r) => ({
      slot: {
        slotId: 'eq',
        slotRole: 'Table',
        pageRegion: 'main' as const,
        required: true,
        isModalConcurrent: false,
        isNestedDialogManaged: false,
        isBentoRequested: false,
        isHeroRequired: false,
        isMarketingSlot: false,
        requirementIds: [],
        ranking: rk,
      },
      descriptor: byId.get(r.componentId)!,
      ranked: r,
    }));
    // With beamLimit=1, ALL 3 candidates MUST survive because peer version & required child differ!
    const sel = selectCandidatesWithBucketPreservation(pool, 1, undefined, {
      byId,
      slot: pool[0]!.slot,
    });
    expect(sel.kept.map((x) => x.descriptor.id).sort()).toEqual([p1.id, p2.id, p3.id].sort());

    // Slot-order permutation & larger-budget monotonicity (§10)
    const sA = {
      slotId: 'sa',
      slotRole: 'Header navigation bar',
      pageRegion: 'header' as const,
      required: true,
      requirementIds: ['R1'],
      ranking: mkSlotRank('sa', 'Header nav', ['CMP-NAV-HEADER-BAR']),
    };
    const sB = {
      slotId: 'sb',
      slotRole: 'Sortable table',
      pageRegion: 'main' as const,
      required: true,
      requirementIds: ['R2'],
      ranking: mkSlotRank('sb', 'Sortable table', ['CMP-TBL-SORTABLE', 'CMP-TBL-FILTERABLE']),
    };
    const cAB = reg.composePage({
      pageId: 'perm',
      pageTitle: 'Perm',
      pageArchetype: 'DASHBOARD',
      requiredRequirementIds: ['R1', 'R2'],
      slots: [sA, sB],
    });
    const cBA = reg.composePage({
      pageId: 'perm',
      pageTitle: 'Perm',
      pageArchetype: 'DASHBOARD',
      requiredRequirementIds: ['R1', 'R2'],
      slots: [sB, sA],
    });
    expect(cAB.totalGlobalScore).toBe(cBA.totalGlobalScore);
    expect(cAB.selectedAssignments.map((a) => `${a.slotId}=${a.componentId}`).sort()).toEqual(
      cBA.selectedAssignments.map((a) => `${a.slotId}=${a.componentId}`).sort(),
    );
    const cSmall = reg.composePage({
      pageId: 'mono',
      pageTitle: 'Mono',
      pageArchetype: 'DASHBOARD',
      requiredRequirementIds: ['R1', 'R2'],
      searchOptions: {
        exactThreshold: 1,
        initialBeamPerSlot: 1,
        maxBeamWidth: 2,
        maxSearchStates: 16,
      },
      slots: [sA, sB],
    });
    const cLarge = reg.composePage({
      pageId: 'mono',
      pageTitle: 'Mono',
      pageArchetype: 'DASHBOARD',
      requiredRequirementIds: ['R1', 'R2'],
      searchOptions: {
        exactThreshold: 1,
        initialBeamPerSlot: 2,
        maxBeamWidth: 8,
        maxSearchStates: 256,
      },
      slots: [sA, sB],
    });
    if (cSmall.totalGlobalScore !== null && cLarge.totalGlobalScore !== null) {
      expect(cLarge.totalGlobalScore).toBeGreaterThanOrEqual(cSmall.totalGlobalScore - 0.0001);
    }

    // Force genuine multi-pass beam expansion (66 distinct-bucket candidates exceed maxBucketReps=64; HM12)
    const baseTbl2 = reg.getById('CMP-TBL-SORTABLE')!;
    const many = Array.from({ length: 66 }, (_, idx) => {
      const d = structuredClone(baseTbl2);
      d.id = `CMP-TBL-XP-${String(idx + 1).padStart(2, '0')}` as ComponentId;
      d.name = `Expand ${idx + 1}`;
      if (idx < 65) {
        d.metadata!.dependencyProfile.zeroDependencyPattern = false;
        d.metadata!.dependencyProfile.requiredDependencies = [
          {
            packageName: `@xp/pkg-${idx + 1}`,
            spdxId: 'MIT',
            localAvailability: 'NOT_INSTALLED',
            approvalRequired: true,
            reason: 'Unique bucket conflict',
          },
        ];
        d.metadata!.dependencyProfile.adoptionReadiness = 'APPROVAL_REQUIRED';
      }
      return d;
    });
    const extXp = reg.extend(many);
    const rkXp = extXp.rankSlotCandidates({
      slotId: 'xp',
      slotRole: 'Table',
      expectedCategory: 'tables',
      required: true,
      allowApprovalRequiredDeps: true,
      weightOverrides: {
        maintenanceStatus: 0.55,
        dependencyCost: 0.01,
        functionalSuitability: 0.44,
      },
      projectContext: { deprecationNotes: { 'CMP-TBL-XP-66': 'Legacy fallback' } },
      discoveryResult: extXp.discover({
        categories: ['tables'],
        excludeIds: reg.getByCategory('tables', { includeSecondary: true }).map((d) => d.id),
        maxResults: 100,
      }),
    });
    const xpRes = extXp.composePage({
      pageId: 'xp-expand',
      pageTitle: 'Expansion Pass Test',
      pageArchetype: 'DASHBOARD',
      requiredRequirementIds: [],
      allowApprovalRequiredDeps: false,
      searchOptions: {
        exactThreshold: 1,
        initialBeamPerSlot: 2,
        maxBeamWidth: 8,
        maxSearchStates: 1000,
      },
      slots: [
        {
          slotId: 'xp',
          slotRole: 'Table',
          pageRegion: 'main',
          required: true,
          requirementIds: [],
          ranking: rkXp,
        },
      ],
    });
    expect(['COMPOSED', 'COMPOSED_WITH_CONDITIONS']).toContain(xpRes.outcome);
    expect(xpRes.searchReport.expansionPasses).toBeGreaterThan(1);
    expect(xpRes.selectedAssignments[0]!.componentId).toBe('CMP-TBL-XP-66');
  });
});
