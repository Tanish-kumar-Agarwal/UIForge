import type {
  ComponentDescriptor,
  CompositionDimensionDiagnostic,
  CompositionPageSlotSpec,
  VisualizationSlotSpec,
} from '@uiforge/contracts';

/**
 * Single authoritative mapping from visualization data shapes to recommended component IDs.
 * Shared by dimension scoring, readiness enforcement, and adaptive beam equivalence bucketing.
 */
export const DATA_SHAPE_TO_COMPONENT_HINTS: Readonly<Record<string, ReadonlyArray<string>>> = {
  'time-series': ['CMP-CHRT-LINE-SERIES', 'CMP-CHRT-AREA-VOLUME', 'CMP-CHRT-KPI-TREND'],
  'category-comparison': ['CMP-CHRT-BAR-COMPARISON', 'CMP-TBL-COMPARISON', 'CMP-TBL-SORTABLE'],
  'part-to-whole': ['CMP-CHRT-PART-TO-WHOLE'],
  correlation: ['CMP-CHRT-SCATTER-CORRELATION'],
  distribution: ['CMP-CHRT-DISTRIBUTION'],
  'single-kpi': [
    'CMP-CARD-METRIC',
    'CMP-DATA-STATISTIC',
    'CMP-CHRT-KPI-TREND',
    'CMP-DASH-KPI-SUMMARY',
  ],
  'tabular-record-set': [
    'CMP-TBL-BASIC-DATA',
    'CMP-TBL-SORTABLE',
    'CMP-TBL-FILTERABLE',
    'CMP-TBL-SELECTABLE-ROWS',
    'CMP-TBL-DENSE-OPERATIONAL',
    'CMP-TBL-PAGINATED-VIRTUAL',
  ],
};

export function matchesDataShape(d: ComponentDescriptor, dataShape: string): boolean {
  const ideal = DATA_SHAPE_TO_COMPONENT_HINTS[dataShape];
  if (ideal?.includes(d.id)) return true;
  const hay =
    `${d.family} ${d.name} ${d.description} ${d.capabilities.join(' ')} ${d.searchTerms.join(' ')}`.toLowerCase();
  switch (dataShape) {
    case 'time-series':
      return (
        d.primaryCategory === 'charts' &&
        /\b(?:line[- ]series|time[- ]series|area[- ]volume|trend|temporal)\b/.test(hay) &&
        !/\b(?:pie|donut|part[- ]to[- ]whole|scatter|distribution|histogram)\b/.test(
          d.family.toLowerCase(),
        )
      );
    case 'category-comparison':
      return (
        (d.primaryCategory === 'charts' && /\b(?:bar|column|comparison)\b/.test(hay)) ||
        (d.primaryCategory === 'tables' && /\b(?:comparison|sortable)\b/.test(hay))
      );
    case 'part-to-whole':
      return (
        d.primaryCategory === 'charts' &&
        /\b(?:part[- ]to[- ]whole|pie|donut|proportion)\b/.test(hay)
      );
    case 'correlation':
      return d.primaryCategory === 'charts' && /\b(?:scatter|correlation|bubble)\b/.test(hay);
    case 'distribution':
      return (
        d.primaryCategory === 'charts' &&
        /\b(?:distribution|histogram|box[- ]plot|density)\b/.test(hay)
      );
    case 'single-kpi':
      return /\b(?:kpi|metric|statistic|stat summary)\b/.test(hay);
    case 'tabular-record-set':
      return d.primaryCategory === 'tables';
    default:
      return true;
  }
}

export interface VizSlotPair {
  slot: CompositionPageSlotSpec;
  d: ComponentDescriptor;
  v: VisualizationSlotSpec;
}

export interface VizPolicyEvaluation {
  applicable: boolean;
  vizItems: ReadonlyArray<{ slot: CompositionPageSlotSpec; descriptor: ComponentDescriptor }>;
  tableItems: ReadonlyArray<{ slot: CompositionPageSlotSpec; descriptor: ComponentDescriptor }>;
  specs: VizSlotPair[];
  diagnostics: CompositionDimensionDiagnostic[];
  mandatoryConflicts: CompositionDimensionDiagnostic[];
  conditionalItems: CompositionDimensionDiagnostic[];
  advisoryWarnings: CompositionDimensionDiagnostic[];
  scorePenalty: number;
  positiveFactors: string[];
  negativeFactors: string[];
  evidence: string[];
}

export function isVisualizationItem(
  slot: CompositionPageSlotSpec,
  descriptor: ComponentDescriptor,
): boolean {
  return (
    slot.visualizationSpec !== undefined ||
    descriptor.primaryCategory === 'charts' ||
    descriptor.family.toLowerCase().includes('kpi') ||
    descriptor.family.toLowerCase().includes('metric') ||
    descriptor.family.toLowerCase().includes('statistic')
  );
}

/**
 * Context-aware visualization correctness & readiness policy.
 * Distinguishes:
 * - MANDATORY_CONFLICT (BLOCKS_COMPOSITION): incompatible units/unseparated currencies/conflicting
 *   semantic colors on same metric, confirmed inappropriate encoding on a mandatory task, or missing
 *   required accessible alternative.
 * - CONDITIONAL_EVIDENCE (REQUIRES_CONDITION_OR_APPROVAL): missing VisualizationSlotSpec, partial
 *   unit/currency context, or unlabeled mixed timezones/dates.
 * - ADVISORY_WARNING (ADVISORY_ONLY): library fragmentation, minor precision/palette differences,
 *   direct-labeled legend omission, or justified exceptions.
 */
export function evaluateVisualizationPolicy(
  assignment: ReadonlyArray<{ slot: CompositionPageSlotSpec; descriptor: ComponentDescriptor }>,
): VizPolicyEvaluation {
  const vizItems = assignment.filter((a) => isVisualizationItem(a.slot, a.descriptor));
  const tableItems = assignment.filter((a) => a.descriptor.primaryCategory === 'tables');

  if (vizItems.length === 0) {
    return {
      applicable: false,
      vizItems,
      tableItems,
      specs: [],
      diagnostics: [],
      mandatoryConflicts: [],
      conditionalItems: [],
      advisoryWarnings: [],
      scorePenalty: 0,
      positiveFactors: [
        'Page contains no visualization, chart, or KPI slots; dimension marked NOT_APPLICABLE.',
      ],
      negativeFactors: [],
      evidence: ['zeroVisualizationSlots=true'],
    };
  }

  const positive: string[] = [];
  const negative: string[] = [];
  const diagnostics: CompositionDimensionDiagnostic[] = [];
  const evidence: string[] = [`vizSlots=${vizItems.length}`, `tableSlots=${tableItems.length}`];
  let penalty = 0;

  const specs: VizSlotPair[] = [...vizItems, ...tableItems]
    .filter((a) => a.slot.visualizationSpec !== undefined)
    .map((a) => ({ slot: a.slot, d: a.descriptor, v: a.slot.visualizationSpec! }));

  const reqRefs = (items: ReadonlyArray<VizSlotPair>): string[] => [
    ...new Set(items.flatMap((x) => x.slot.requirementIds)),
  ];
  const compIds = (items: ReadonlyArray<VizSlotPair>): ComponentDescriptor['id'][] => [
    ...new Set(items.map((x) => x.d.id)),
  ];
  const seriesKeys = (items: ReadonlyArray<VizSlotPair>): string[] => [
    ...new Set(items.map((x) => x.v.metricKey).filter((m): m is string => Boolean(m))),
  ];

  const pushDiag = (d: CompositionDimensionDiagnostic, pen: number, neg?: string) => {
    penalty += pen;
    diagnostics.push(d);
    if (neg) negative.push(neg);
  };

  // A. Simple advisory consistency checks (palette, precision, vizLibrary)
  const checkAdvisoryUnique = (
    label: string,
    code: string,
    items: VizSlotPair[],
    getter: (v: VisualizationSlotSpec) => string | undefined,
    pen: number,
    suggestion: string,
  ) => {
    const present = items.filter((x) => getter(x.v) !== undefined);
    const uniq = new Set(present.map((x) => getter(x.v)!));
    if (uniq.size > 1) {
      pushDiag(
        {
          code,
          severity: 'WARNING',
          standardClass: 'INTERNAL_POLICY',
          message: `Inconsistent ${label} across data/viz slots: [${[...uniq].join(', ')}].`,
          affectedSlotIds: [...new Set(present.map((x) => x.slot.slotId))],
          affectedComponentIds: compIds(present),
          affectedSeries: seriesKeys(present),
          requirementRefs: reqRefs(present),
          evidenceRefs: [`viz:${label}=${[...uniq].join('|')}`],
          enforcementClass: 'ADVISORY_WARNING',
          verificationStatus: 'STATIC_METADATA',
          suggestedCorrection: suggestion,
          readinessImpact: 'ADVISORY_ONLY',
        },
        pen,
        `Inconsistent ${label}: [${[...uniq].join(' vs ')}].`,
      );
    } else if (uniq.size === 1) {
      positive.push(`Consistent ${label} ('${[...uniq][0]}') across slots.`);
    }
  };

  checkAdvisoryUnique(
    'categoricalPaletteId',
    'VIZ-PALETTE-DRIFT',
    specs,
    (v) => v.categoricalPaletteId,
    1.3,
    'Align categoricalPaletteId across related visualizations, or document intentional distinct series categories.',
  );
  checkAdvisoryUnique(
    'numericPrecision',
    'VIZ-PRECISION-DRIFT',
    specs,
    (v) => (v.numericPrecision !== undefined ? String(v.numericPrecision) : undefined),
    1.0,
    'Standardize numericPrecision for comparable metrics unless audience/task explicitly requires different rounding.',
  );
  checkAdvisoryUnique(
    'vizLibrary',
    'VIZ-LIBRARY-FRAGMENTATION',
    specs,
    (v) => v.vizLibrary,
    1.4,
    'Consolidate to one shared visualization library unless specialized capabilities justify a second dependency.',
  );

  // B. Currency consistency: distinguish unseparated/same-metric conflict from justified separation
  const currencySpecs = specs.filter((x) => x.v.currencyCode !== undefined);
  const currencies = new Set(currencySpecs.map((x) => x.v.currencyCode!));
  if (currencies.size > 1) {
    const metrics = new Set(currencySpecs.map((x) => x.v.metricKey?.toLowerCase()).filter(Boolean));
    const sameMetricMix =
      metrics.size > 0 &&
      [...metrics].some((m) => {
        const grp = currencySpecs.filter((x) => x.v.metricKey?.toLowerCase() === m);
        return new Set(grp.map((x) => x.v.currencyCode)).size > 1;
      });
    const allExplicitlySeparated =
      !sameMetricMix && currencySpecs.every((x) => x.v.separateCurrencyContext === true);
    if (allExplicitlySeparated) {
      pushDiag(
        {
          code: 'VIZ-CURRENCY-DRIFT',
          severity: 'INFO',
          standardClass: 'CONTEXTUAL_HEURISTIC',
          message: `Multiple currencies [${[...currencies].join(', ')}] explicitly separated across distinct metrics.`,
          affectedSlotIds: [...new Set(currencySpecs.map((x) => x.slot.slotId))],
          affectedComponentIds: compIds(currencySpecs),
          affectedSeries: seriesKeys(currencySpecs),
          requirementRefs: reqRefs(currencySpecs),
          evidenceRefs: [
            `viz:currency=${[...currencies].join('|')}`,
            'separateCurrencyContext=true',
          ],
          enforcementClass: 'ADVISORY_WARNING',
          verificationStatus: 'STATIC_METADATA',
          suggestedCorrection:
            'Maintain explicit currency codes/symbols on every axis, tooltip, and header.',
          readinessImpact: 'ADVISORY_ONLY',
        },
        0.3,
      );
    } else {
      pushDiag(
        {
          code: 'VIZ-CURRENCY-DRIFT',
          severity: 'ERROR',
          standardClass: 'INTERNAL_POLICY',
          message: `Conflicting unseparated currencies [${[...currencies].join(', ')}] across data/viz slots without conversion or explicit separation.`,
          affectedSlotIds: [...new Set(currencySpecs.map((x) => x.slot.slotId))],
          affectedComponentIds: compIds(currencySpecs),
          affectedSeries: seriesKeys(currencySpecs),
          requirementRefs: reqRefs(currencySpecs),
          evidenceRefs: [`viz:currency=${[...currencies].join('|')}`],
          enforcementClass: 'MANDATORY_CONFLICT',
          verificationStatus: 'STATIC_METADATA',
          suggestedCorrection:
            'Normalize comparable metrics to one currency with validated FX conversion, or set separateCurrencyContext=true on distinct non-compared metrics.',
          readinessImpact: 'BLOCKS_COMPOSITION',
        },
        1.5,
        `Inconsistent currencyCode: [${[...currencies].join(' vs ')}].`,
      );
    }
  } else if (currencies.size === 1) {
    positive.push(`Consistent currencyCode ('${[...currencies][0]}') across slots.`);
  }

  // C. Date & timezone drift: conditional evidence unless explicitly labeled
  const dateSpecs = specs.filter((x) => x.v.dateFormat !== undefined);
  const dateFmts = new Set(dateSpecs.map((x) => x.v.dateFormat!));
  if (dateFmts.size > 1) {
    pushDiag(
      {
        code: 'VIZ-DATE-DRIFT',
        severity: 'WARNING',
        standardClass: 'INTERNAL_POLICY',
        message: `Mixed dateFormat representations [${[...dateFmts].join(', ')}] require confirmation or locale standardization.`,
        affectedSlotIds: [...new Set(dateSpecs.map((x) => x.slot.slotId))],
        affectedComponentIds: compIds(dateSpecs),
        affectedSeries: seriesKeys(dateSpecs),
        requirementRefs: reqRefs(dateSpecs),
        evidenceRefs: [`viz:dateFormat=${[...dateFmts].join('|')}`],
        enforcementClass: 'CONDITIONAL_EVIDENCE',
        verificationStatus: 'UNVERIFIED',
        suggestedCorrection:
          'Standardize dateFormat across views (e.g., ISO YYYY-MM-DD or locale-aware format) and verify temporal axis comprehension.',
        readinessImpact: 'REQUIRES_CONDITION_OR_APPROVAL',
      },
      1.1,
      `Inconsistent dateFormat: [${[...dateFmts].join(' vs ')}].`,
    );
  } else if (dateFmts.size === 1) {
    positive.push(`Consistent dateFormat ('${[...dateFmts][0]}') across slots.`);
  }

  const tzSpecs = specs.filter((x) => x.v.timezone !== undefined);
  const tzs = new Set(tzSpecs.map((x) => x.v.timezone!));
  if (tzs.size > 1) {
    const allLabeled = tzSpecs.every((x) => x.v.explicitTimezoneLabel === true);
    pushDiag(
      {
        code: 'VIZ-TIMEZONE-DRIFT',
        severity: allLabeled ? 'INFO' : 'WARNING',
        standardClass: 'INTERNAL_POLICY',
        message: allLabeled
          ? `Multiple timezones [${[...tzs].join(', ')}] explicitly labeled on affected views.`
          : `Unlabeled mixed timezones [${[...tzs].join(', ')}] risk temporal misinterpretation.`,
        affectedSlotIds: [...new Set(tzSpecs.map((x) => x.slot.slotId))],
        affectedComponentIds: compIds(tzSpecs),
        affectedSeries: seriesKeys(tzSpecs),
        requirementRefs: reqRefs(tzSpecs),
        evidenceRefs: [`viz:timezone=${[...tzs].join('|')}`, `explicitTimezoneLabel=${allLabeled}`],
        enforcementClass: allLabeled ? 'ADVISORY_WARNING' : 'CONDITIONAL_EVIDENCE',
        verificationStatus: allLabeled ? 'STATIC_METADATA' : 'UNVERIFIED',
        suggestedCorrection: allLabeled
          ? 'Keep visible timezone abbreviations on axes and timestamps.'
          : 'Align views to one timezone or set explicitTimezoneLabel=true after confirming visible timezone labels.',
        readinessImpact: allLabeled ? 'ADVISORY_ONLY' : 'REQUIRES_CONDITION_OR_APPROVAL',
      },
      allLabeled ? 0.2 : 1.2,
      allLabeled ? undefined : `Inconsistent timezone: [${[...tzs].join(' vs ')}].`,
    );
  } else if (tzs.size === 1) {
    positive.push(`Consistent timezone ('${[...tzs][0]}') across slots.`);
  }

  // D. Same-metric unit & semantic color conflict checks (mandatory unless explicitly verified/distinct!)
  const byMetric = new Map<string, VizSlotPair[]>();
  for (const s of specs) {
    if (!s.v.metricKey) continue;
    const k = s.v.metricKey.toLowerCase();
    const arr = byMetric.get(k) ?? [];
    arr.push(s);
    byMetric.set(k, arr);
  }
  for (const [metric, group] of byMetric.entries()) {
    const withUnit = group.filter((g) => g.v.unit !== undefined);
    const units = new Set(withUnit.map((g) => g.v.unit!));
    if (units.size > 1) {
      const converted = group.every((g) => g.v.unitConversionVerified === true);
      pushDiag(
        {
          code: 'VIZ-UNIT-CONFLICT',
          severity: converted ? 'INFO' : 'ERROR',
          standardClass: 'INTERNAL_POLICY',
          message: converted
            ? `Metric '${metric}' spans converted units [${[...units].join(', ')}] with unitConversionVerified=true.`
            : `Metric '${metric}' mixes incompatible units [${[...units].join(', ')}] without validated conversion or explicit separation.`,
          affectedSlotIds: [...new Set(group.map((g) => g.slot.slotId))],
          affectedComponentIds: compIds(group),
          affectedSeries: [metric],
          requirementRefs: reqRefs(group),
          evidenceRefs: [`viz:metric=${metric}`, `units=${[...units].join('|')}`],
          enforcementClass: converted ? 'ADVISORY_WARNING' : 'MANDATORY_CONFLICT',
          verificationStatus: 'STATIC_METADATA',
          suggestedCorrection: converted
            ? 'Display exact unit labels on every axis and KPI.'
            : 'Convert to a shared unit or confirm conversion and set unitConversionVerified=true.',
          readinessImpact: converted ? 'ADVISORY_ONLY' : 'BLOCKS_COMPOSITION',
        },
        converted ? 0.2 : 1.6,
        converted
          ? undefined
          : `Metric '${metric}' uses conflicting units [${[...units].join(' vs ')}].`,
      );
    } else if (group.length > 1 && withUnit.length > 0 && withUnit.length < group.length) {
      pushDiag(
        {
          code: 'VIZ-UNIT-CONTEXT-UNKNOWN',
          severity: 'WARNING',
          standardClass: 'CONTEXTUAL_HEURISTIC',
          message: `Metric '${metric}' declares units on ${withUnit.length}/${group.length} slots; remaining slot units are unknown.`,
          affectedSlotIds: [...new Set(group.map((g) => g.slot.slotId))],
          affectedComponentIds: compIds(group),
          affectedSeries: [metric],
          requirementRefs: reqRefs(group),
          evidenceRefs: [`viz:metric=${metric}`, `unitCoverage=${withUnit.length}/${group.length}`],
          enforcementClass: 'CONDITIONAL_EVIDENCE',
          verificationStatus: 'UNVERIFIED',
          suggestedCorrection:
            'Declare explicit unit metadata on every slot referencing this metric.',
          readinessImpact: 'REQUIRES_CONDITION_OR_APPROVAL',
        },
        0.5,
      );
    }

    const withCurrency = group.filter((g) => g.v.currencyCode !== undefined);
    if (group.length > 1 && withCurrency.length > 0 && withCurrency.length < group.length) {
      pushDiag(
        {
          code: 'VIZ-CURRENCY-CONTEXT-UNKNOWN',
          severity: 'WARNING',
          standardClass: 'CONTEXTUAL_HEURISTIC',
          message: `Metric '${metric}' declares currencyCode on ${withCurrency.length}/${group.length} slots; sibling currency context is unverified.`,
          affectedSlotIds: [...new Set(group.map((g) => g.slot.slotId))],
          affectedComponentIds: compIds(group),
          affectedSeries: [metric],
          requirementRefs: reqRefs(group),
          evidenceRefs: [
            `viz:metric=${metric}`,
            `currencyCoverage=${withCurrency.length}/${group.length}`,
          ],
          enforcementClass: 'CONDITIONAL_EVIDENCE',
          verificationStatus: 'UNVERIFIED',
          suggestedCorrection: 'Specify currencyCode across all slots comparing the same metric.',
          readinessImpact: 'REQUIRES_CONDITION_OR_APPROVAL',
        },
        0.4,
      );
    }

    const colors = new Set(group.map((g) => g.v.semanticColorRole).filter(Boolean));
    if (colors.size > 1) {
      const distinctOk = group.every((g) => g.v.isDistinctMetricGroup === true);
      pushDiag(
        {
          code: 'VIZ-SEMANTIC-COLOR-CONFLICT',
          severity: distinctOk ? 'INFO' : 'ERROR',
          standardClass: 'INTERNAL_POLICY',
          message: distinctOk
            ? `Metric '${metric}' uses distinct semantic color roles across intentionally separated metric groups.`
            : `Metric '${metric}' maps to contradictory semantic color roles [${[...colors].join(', ')}] across slots.`,
          affectedSlotIds: [...new Set(group.map((g) => g.slot.slotId))],
          affectedComponentIds: compIds(group),
          affectedSeries: [metric],
          requirementRefs: reqRefs(group),
          evidenceRefs: [`viz:metric=${metric}`, `semanticColors=${[...colors].join('|')}`],
          enforcementClass: distinctOk ? 'ADVISORY_WARNING' : 'MANDATORY_CONFLICT',
          verificationStatus: 'STATIC_METADATA',
          suggestedCorrection:
            'Assign one consistent semantic color role per metric (e.g., danger vs success must not flip for the same series).',
          readinessImpact: distinctOk ? 'ADVISORY_ONLY' : 'BLOCKS_COMPOSITION',
        },
        distinctOk ? 0.2 : 1.2,
        distinctOk
          ? undefined
          : `Metric '${metric}' uses conflicting semantic colors [${[...colors].join(' vs ')}].`,
      );
    }
    if (group.length > 1 && units.size <= 1 && colors.size <= 1) {
      positive.push(
        `Metric '${metric}' aligned consistently across ${group.length} chart/table/KPI slot(s).`,
      );
    }
  }

  // E. Per-slot dataShape encoding, legends, axis labels, accessible alternative, and duplicate chart
  const seenShapeMetric = new Set<string>();
  for (const s of specs) {
    const ideal = DATA_SHAPE_TO_COMPONENT_HINTS[s.v.dataShape];
    if (ideal && !matchesDataShape(s.d, s.v.dataShape)) {
      const mandatory = s.v.isMandatoryTask !== false;
      pushDiag(
        {
          code: 'VIZ-CHART-MISMATCH',
          severity: mandatory ? 'ERROR' : 'WARNING',
          standardClass: 'CONTEXTUAL_HEURISTIC',
          message: `Component '${s.d.id}' is inappropriate for dataShape '${s.v.dataShape}'${mandatory ? ' on a mandatory analytical task' : ' (exploratory/optional view)'}.`,
          affectedSlotIds: [s.slot.slotId],
          affectedComponentIds: [s.d.id],
          affectedSeries: s.v.metricKey ? [s.v.metricKey] : undefined,
          requirementRefs: s.slot.requirementIds,
          evidenceRefs: [`viz:dataShape=${s.v.dataShape}`, `expected=${ideal.join('|')}`],
          enforcementClass: mandatory ? 'MANDATORY_CONFLICT' : 'ADVISORY_WARNING',
          verificationStatus: 'STATIC_METADATA',
          suggestedCorrection: `Replace '${s.d.id}' with a shape-appropriate visualization such as ${ideal.slice(0, 2).join(' or ')}.`,
          readinessImpact: mandatory ? 'BLOCKS_COMPOSITION' : 'ADVISORY_ONLY',
        },
        mandatory ? 2.5 : 0.8,
        `Slot '${s.slot.slotId}' pairs dataShape '${s.v.dataShape}' with suboptimal '${s.d.id}'.`,
      );
    }

    if (s.d.primaryCategory === 'charts') {
      if (s.v.hasLegend === false && s.v.dataShape !== 'single-kpi') {
        const directLabeled = s.v.hasDirectLabels === true;
        pushDiag(
          {
            code: 'VIZ-MISSING-LEGEND',
            severity: 'INFO',
            standardClass: 'APG_GUIDANCE',
            message: directLabeled
              ? `Chart slot '${s.slot.slotId}' omits a legend because direct labels identify series.`
              : `Chart slot '${s.slot.slotId}' omits explicit legend.`,
            affectedSlotIds: [s.slot.slotId],
            affectedComponentIds: [s.d.id],
            affectedSeries: s.v.metricKey ? [s.v.metricKey] : undefined,
            requirementRefs: s.slot.requirementIds,
            evidenceRefs: [`hasDirectLabels=${directLabeled}`],
            enforcementClass: 'ADVISORY_WARNING',
            verificationStatus: 'STATIC_METADATA',
            suggestedCorrection: directLabeled
              ? 'Verify direct labels do not overlap on narrow viewports.'
              : 'Provide a visible legend or set hasDirectLabels=true when series are directly labeled.',
            readinessImpact: 'ADVISORY_ONLY',
          },
          directLabeled ? 0.1 : 0.7,
        );
      }
      if (
        s.v.hasAxisLabels === false &&
        (s.v.dataShape === 'time-series' ||
          s.v.dataShape === 'category-comparison' ||
          s.v.dataShape === 'correlation' ||
          s.v.dataShape === 'distribution')
      ) {
        pushDiag(
          {
            code: 'VIZ-MISSING-AXIS-LABELS',
            severity: 'WARNING',
            standardClass: 'APG_GUIDANCE',
            message: `Axis-based chart '${s.slot.slotId}' omits axis labels.`,
            affectedSlotIds: [s.slot.slotId],
            affectedComponentIds: [s.d.id],
            affectedSeries: s.v.metricKey ? [s.v.metricKey] : undefined,
            requirementRefs: s.slot.requirementIds,
            evidenceRefs: [`viz:dataShape=${s.v.dataShape}`, 'hasAxisLabels=false'],
            enforcementClass: 'ADVISORY_WARNING',
            verificationStatus: 'STATIC_METADATA',
            suggestedCorrection: 'Add explicit x/y axis labels with units and time scale.',
            readinessImpact: 'ADVISORY_ONLY',
          },
          0.9,
        );
      }
      const hasA11yAlt =
        s.v.hasAccessibleAlternative === true ||
        (s.d.metadata?.accessibilityStatus.capabilities.includes('text-alternative') ?? false) ||
        (s.d.metadata?.accessibilityStatus.capabilities.includes('screen-reader-chart-summary') ??
          false);
      if (!hasA11yAlt || s.v.hasAccessibleAlternative === false) {
        const required = s.v.accessibleAlternativeRequired !== false;
        pushDiag(
          {
            code: 'VIZ-NO-A11Y-ALT',
            severity: required ? 'ERROR' : 'WARNING',
            standardClass: 'WCAG_NORMATIVE',
            message: required
              ? `Chart slot '${s.slot.slotId}' lacks required text/tabular alternative (WCAG 2.2 SC 1.1.1 / SC 1.4.1).`
              : `Chart slot '${s.slot.slotId}' omits text alternative (marked non-mandatory).`,
            affectedSlotIds: [s.slot.slotId],
            affectedComponentIds: [s.d.id],
            affectedSeries: s.v.metricKey ? [s.v.metricKey] : undefined,
            requirementRefs: s.slot.requirementIds,
            evidenceRefs: [
              'wcag:SC-1.1.1',
              'wcag:SC-1.4.1',
              `accessibleAlternativeRequired=${required}`,
            ],
            enforcementClass: required ? 'MANDATORY_CONFLICT' : 'ADVISORY_WARNING',
            verificationStatus: 'UNVERIFIED',
            suggestedCorrection:
              'Provide a screen-reader chart summary, companion accessible data table, or mark accessibleAlternativeRequired=false only when the chart is purely redundant with an adjacent accessible table.',
            readinessImpact: required ? 'BLOCKS_COMPOSITION' : 'ADVISORY_ONLY',
          },
          required ? 1.4 : 0.4,
          `Chart '${s.slot.slotId}' lacks documented accessible text/table alternative.`,
        );
      }
    }

    if (s.v.metricKey) {
      const dupKey = `${s.v.metricKey.toLowerCase()}::${s.v.dataShape}`;
      if (seenShapeMetric.has(dupKey)) {
        penalty += 1.0;
        negative.push(`Duplicate '${s.v.dataShape}' visualization for '${s.v.metricKey}'.`);
      }
      seenShapeMetric.add(dupKey);
    }
  }

  // F. Shared viz package dependencies across chart components
  const chartLibs = new Set<string>();
  for (const v of vizItems) {
    for (const dep of v.descriptor.runtimeDependencies) {
      chartLibs.add(dep.packageName);
    }
  }
  if (chartLibs.size > 1) {
    penalty += 1.0;
    negative.push(
      `Multiple visualization runtime packages implied: [${[...chartLibs].join(', ')}].`,
    );
  }

  // G. Missing VisualizationSlotSpec on chart/KPI slots -> CONDITIONAL_EVIDENCE (not silently clean or hard-failed!)
  const missingSpecItems = vizItems.filter((x) => x.slot.visualizationSpec === undefined);
  if (missingSpecItems.length > 0 && specs.length === 0) {
    evidence.push('visualizationSpecsMissing=true');
    pushDiag(
      {
        code: 'VIZ-SPEC-MISSING',
        severity: 'WARNING',
        standardClass: 'CONTEXTUAL_HEURISTIC',
        message:
          'Chart/KPI components lack explicit VisualizationSlotSpec (currency, units, precision, dateFormat, timezone, and metricKey unverified).',
        affectedSlotIds: missingSpecItems.map((x) => x.slot.slotId),
        affectedComponentIds: [...new Set(missingSpecItems.map((x) => x.descriptor.id))],
        requirementRefs: [...new Set(missingSpecItems.flatMap((x) => x.slot.requirementIds))],
        evidenceRefs: ['visualizationSpecsMissing=true'],
        enforcementClass: 'CONDITIONAL_EVIDENCE',
        verificationStatus: 'UNVERIFIED',
        suggestedCorrection:
          'Supply VisualizationSlotSpec metadata (dataShape, unit, currencyCode, metricKey, accessible alternative) to verify visualization correctness.',
        readinessImpact: 'REQUIRES_CONDITION_OR_APPROVAL',
      },
      2.2,
      'Chart/KPI components lack explicit VisualizationSlotSpec (currency, units, precision, dateFormat, metricKey unverified).',
    );
  }

  const mandatoryConflicts = diagnostics.filter((d) => d.enforcementClass === 'MANDATORY_CONFLICT');
  const conditionalItems = diagnostics.filter((d) => d.enforcementClass === 'CONDITIONAL_EVIDENCE');
  const advisoryWarnings = diagnostics.filter((d) => d.enforcementClass === 'ADVISORY_WARNING');

  return {
    applicable: true,
    vizItems,
    tableItems,
    specs,
    diagnostics,
    mandatoryConflicts,
    conditionalItems,
    advisoryWarnings,
    scorePenalty: penalty,
    positiveFactors: positive,
    negativeFactors: negative,
    evidence,
  };
}
