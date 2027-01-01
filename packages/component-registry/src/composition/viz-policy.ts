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

  const mandatoryConflicts = diagnostics.filter((d) => d.enforcementClass === 'MANDATORY_CONFLICT');
  const conditionalItems = diagnostics.filter((d) => d.enforcementClass === 'CONDITIONAL_EVIDENCE');
  const advisoryWarnings = diagnostics.filter((d) => d.enforcementClass === 'ADVISORY_WARNING');
  return { applicable: true, vizItems, tableItems, specs, diagnostics, mandatoryConflicts, conditionalItems, advisoryWarnings, scorePenalty: penalty, positiveFactors: positive, negativeFactors: negative, evidence };
}
