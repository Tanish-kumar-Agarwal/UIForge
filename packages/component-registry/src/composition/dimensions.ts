import type {
  ComponentDescriptor,
  CompositionDimensionEvaluation,
  CompositionPageSlotSpec,
  PageCompositionRequest,
  RankingStandardClass,
} from '@uiforge/contracts';

function clamp10(n: number): number {
  return Math.round(Math.max(0, Math.min(10, n)) * 1000) / 1000;
}

type Diag = {
  code: string;
  severity: 'INFO' | 'WARNING' | 'ERROR';
  standardClass: RankingStandardClass;
  message: string;
  affectedSlotIds: string[];
  antiPatternRef?: string;
};

const DATA_SHAPE_TO_COMPONENT_HINTS: Readonly<Record<string, ReadonlyArray<string>>> = {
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

/**
 * Evaluates all 6 independent, individually traceable Phase 10.5 composition dimensions:
 * 1. sharedVisualLanguage
 * 2. layoutBalance
 * 3. typography
 * 4. spacing
 * 5. density
 * 6. dataVisualizationConsistency (NOT_APPLICABLE when zero visualization slots exist)
 */
export function evaluateSixCompositionDimensions(
  assignment: ReadonlyArray<{ slot: CompositionPageSlotSpec; descriptor: ComponentDescriptor }>,
  req: PageCompositionRequest,
): CompositionDimensionEvaluation[] {
  const ds = req.designSystemContext;

  // -------------------------------------------------------------------------
  // 1. SHARED VISUAL LANGUAGE
  // -------------------------------------------------------------------------
  const dim1: CompositionDimensionEvaluation = (() => {
    let score = 7.6;
    const positive: string[] = [];
    const negative: string[] = [];
    const diags: Diag[] = [];
    const evidence: string[] = [];
    const targetDirs = ds?.directionIds ?? [];

    if (targetDirs.length > 0) {
      let recCount = 0;
      for (const a of assignment) {
        const rec = a.descriptor.recommendedVisualDirections ?? [];
        if (targetDirs.some((d) => rec.includes(d))) recCount++;
      }
      const ratio = recCount / assignment.length;
      score = 5.2 + ratio * 3.6;
      evidence.push(`directionRecommendedRatio=${recCount}/${assignment.length}`);
      if (ratio >= 0.8)
        positive.push(
          `${recCount}/${assignment.length} slots align directly with target direction(s) [${targetDirs.join(', ')}].`,
        );
      else {
        negative.push(
          `Only ${recCount}/${assignment.length} slots list target direction(s) as recommended defaults.`,
        );
        diags.push({
          code: 'VIS-DIR-MIXED',
          severity: 'WARNING',
          standardClass: 'CONTEXTUAL_HEURISTIC',
          message: `Only ${recCount}/${assignment.length} slots recommend target visual direction(s).`,
          affectedSlotIds: assignment
            .filter(
              (a) =>
                !targetDirs.some((d) =>
                  (a.descriptor.recommendedVisualDirections ?? []).includes(d),
                ),
            )
            .map((a) => a.slot.slotId),
        });
      }
    }

    // Detect sharp visual-style clashes (e.g. expressive/playful mixed with high-density restrained)
    const hasPlayful = assignment.some((a) =>
      a.descriptor.metadata?.stylingRequirements.visualCharacteristics.includes('playful'),
    );
    const hasHighDensity = assignment.some((a) =>
      a.descriptor.metadata?.stylingRequirements.visualCharacteristics.includes('high-density'),
    );
    if (hasPlayful && hasHighDensity && targetDirs.length === 0) {
      score -= 1.2;
      negative.push(
        'Mixes playful and high-density style tags without an intentional hybrid direction in DDR.',
      );
      diags.push({
        code: 'VIS-STYLE-CLASH',
        severity: 'WARNING',
        standardClass: 'AESTHETIC_PREFERENCE',
        message: 'Playful and high-density components mixed without an explicit hybrid direction.',
        affectedSlotIds: assignment.map((a) => a.slot.slotId),
      });
    }

    // Theme compatibility consistency
    const themeModes = new Set(
      assignment
        .map((a) => a.descriptor.metadata?.stylingRequirements.themeCompatibility)
        .filter(Boolean),
    );
    if (themeModes.has('LIGHT_PREFERRED') && themeModes.has('DARK_PREFERRED')) {
      score -= 1.8;
      negative.push(
        'Combines LIGHT_PREFERRED and DARK_PREFERRED components without dual-theme adaptation.',
      );
      diags.push({
        code: 'VIS-THEME-POLARITY-SPLIT',
        severity: 'ERROR',
        standardClass: 'INTERNAL_POLICY',
        message: 'Opposing LIGHT_PREFERRED and DARK_PREFERRED components composed on one page.',
        affectedSlotIds: assignment.map((a) => a.slot.slotId),
      });
    } else {
      positive.push('Consistent theme compatibility across composed slots.');
    }

    return {
      dimension: 'sharedVisualLanguage',
      applicability: 'APPLICABLE',
      score: clamp10(score),
      confidence: targetDirs.length > 0 ? 'MEDIUM' : 'LOW',
      verificationStatus: 'STATIC_METADATA',
      isHeuristic: true,
      evidence,
      positiveFactors: positive,
      negativeFactors: negative,
      diagnostics: diags,
      rationale:
        'Measures cross-slot visual direction agreement, style-tag tension, and theme-polarity harmony.',
    };
  })();

  // -------------------------------------------------------------------------
  // 2. LAYOUT BALANCE
  // -------------------------------------------------------------------------
  const dim2: CompositionDimensionEvaluation = (() => {
    let score = 7.8;
    const positive: string[] = [];
    const negative: string[] = [];
    const diags: Diag[] = [];
    const evidence: string[] = [];

    const gridCols = ds?.gridColumns ?? 12;
    const spanned = assignment.filter((a) => a.slot.columnSpan !== undefined);
    const overflowSpans = spanned.filter((a) => (a.slot.columnSpan ?? 0) > gridCols);
    if (overflowSpans.length > 0) {
      score -= 2.5;
      negative.push(`${overflowSpans.length} slot(s) exceed configured ${gridCols}-column grid.`);
      diags.push({
        code: 'LAY-GRID-OVERFLOW',
        severity: 'ERROR',
        standardClass: 'INTERNAL_POLICY',
        message: `Slot columnSpan exceeds page gridColumns (${gridCols}).`,
        affectedSlotIds: overflowSpans.map((s) => s.slot.slotId),
      });
    } else if (spanned.length > 0) {
      positive.push(
        `All ${spanned.length} explicit column spans fit within ${gridCols}-column grid.`,
      );
    }

    const regions = new Map<string, number>();
    for (const a of assignment) {
      regions.set(a.slot.pageRegion, (regions.get(a.slot.pageRegion) ?? 0) + 1);
    }
    evidence.push(`regions=${[...regions.entries()].map(([k, v]) => `${k}:${v}`).join(',')}`);

    // Dual header + sidebar navigation is explicitly valid!
    if ((regions.get('header') ?? 0) >= 1 && (regions.get('sidebar') ?? 0) >= 1) {
      positive.push(
        'Header and sidebar navigation coexist as complementary wayfinding regions (not penalized).',
      );
    }

    // Warn on multiple nested 2D horizontal-scroll containers inside narrow aside
    const scroll2dAside = assignment.filter(
      (a) =>
        a.slot.pageRegion === 'aside' &&
        a.descriptor.metadata?.responsive.reflowStrategy === 'LOCALIZED_SCROLL_2D',
    );
    if (scroll2dAside.length > 0) {
      score -= 1.4;
      negative.push('2D horizontal-scroll table/matrix placed inside narrow aside region.');
      diags.push({
        code: 'LAY-NARROW-2D-SCROLL',
        severity: 'WARNING',
        standardClass: 'CONTEXTUAL_HEURISTIC',
        message: 'Wide LOCALIZED_SCROLL_2D component placed inside narrow aside region.',
        affectedSlotIds: scroll2dAside.map((s) => s.slot.slotId),
      });
    }

    const mainCount = regions.get('main') ?? 0;
    if (mainCount === 0 && assignment.length > 1) {
      score -= 0.8;
      negative.push('No slots assigned to primary main region.');
    }

    return {
      dimension: 'layoutBalance',
      applicability: 'APPLICABLE',
      score: clamp10(score),
      confidence: 'MEDIUM',
      verificationStatus: 'STATIC_METADATA',
      isHeuristic: true,
      evidence,
      positiveFactors: positive,
      negativeFactors: negative,
      diagnostics: diags,
      rationale:
        'Evaluates grid column-span fit, complementary shell regions (header+sidebar allowed), and 2D scroll placement.',
    };
  })();

  // -------------------------------------------------------------------------
  // 3. TYPOGRAPHY
  // -------------------------------------------------------------------------
  const dim3: CompositionDimensionEvaluation = (() => {
    let score = 8.0;
    const positive: string[] = [];
    const negative: string[] = [];
    const diags: Diag[] = [];
    const evidence: string[] = [];

    const withHeading = assignment
      .filter((a) => a.slot.headingLevel !== undefined)
      .map((a) => ({ slotId: a.slot.slotId, level: a.slot.headingLevel! }));
    if (withHeading.length > 0) {
      const h1s = withHeading.filter((h) => h.level === 1);
      evidence.push(`headings=${withHeading.map((h) => `${h.slotId}:h${h.level}`).join(',')}`);
      if (h1s.length > 1) {
        score -= 1.4;
        negative.push(
          `Multiple h1 headings (${h1s.length}); single-h1 architectural convention violated.`,
        );
        diags.push({
          code: 'TYP-MULTIPLE-H1',
          severity: 'WARNING',
          standardClass: 'INTERNAL_POLICY',
          message: `Found ${h1s.length} h1 declarations (${h1s.map((x) => x.slotId).join(', ')}); single-h1 is an internal architectural policy (not an automatic WCAG failure).`,
          affectedSlotIds: h1s.map((x) => x.slotId),
        });
      } else if (h1s.length === 1) {
        positive.push('Single h1 page anchor declared.');
      }

      const levels = withHeading.map((h) => h.level);
      for (let i = 1; i < levels.length; i++) {
        if (levels[i]! > levels[i - 1]! + 1) {
          score -= 1.1;
          negative.push(
            `Heading jump h${levels[i - 1]} -> h${levels[i]} skips intermediate level.`,
          );
          diags.push({
            code: 'TYP-HEADING-SKIP',
            severity: 'WARNING',
            standardClass: 'APG_GUIDANCE',
            message: `Heading level jumps from h${levels[i - 1]} to h${levels[i]} without intermediate section heading.`,
            affectedSlotIds: [withHeading[i - 1]!.slotId, withHeading[i]!.slotId],
          });
          break;
        }
      }
    }

    if (ds?.maxMeasureCh !== undefined && ds.maxMeasureCh > 80) {
      const editorialProse = assignment.some(
        (a) =>
          a.descriptor.primaryCategory === 'hero' ||
          a.descriptor.primaryCategory === 'testimonials',
      );
      if (editorialProse) {
        score -= 0.9;
        negative.push(
          `Reading measure ${ds.maxMeasureCh}ch exceeds comfortable 45-75ch prose range.`,
        );
        diags.push({
          code: 'TYP-LONG-MEASURE',
          severity: 'INFO',
          standardClass: 'CONTEXTUAL_HEURISTIC',
          message: `maxMeasureCh (${ds.maxMeasureCh}ch) is wide for narrative prose slots.`,
          affectedSlotIds: assignment.map((a) => a.slot.slotId),
        });
      }
    } else if (ds?.maxMeasureCh !== undefined) {
      positive.push(`Measure ${ds.maxMeasureCh}ch stays within comfortable reading width.`);
    }

    // Check consistent font-token role presence across text-bearing components
    const withTypeTokens = assignment.filter(
      (a) => a.descriptor.tokenDependencies.typography.length > 0,
    ).length;
    evidence.push(`typographyTokenBound=${withTypeTokens}/${assignment.length}`);

    return {
      dimension: 'typography',
      applicability: 'APPLICABLE',
      score: clamp10(score),
      confidence: withHeading.length > 0 || ds?.maxMeasureCh !== undefined ? 'MEDIUM' : 'LOW',
      verificationStatus: 'STATIC_METADATA',
      isHeuristic: true,
      evidence,
      positiveFactors: positive,
      negativeFactors: negative,
      diagnostics: diags,
      rationale:
        'Separates single-h1 architectural policy from APG heading progression guidance and checks reading measure and token binding.',
    };
  })();

  // -------------------------------------------------------------------------
  // 4. SPACING
  // -------------------------------------------------------------------------
  const dim4: CompositionDimensionEvaluation = (() => {
    let score = 8.0;
    const positive: string[] = [];
    const negative: string[] = [];
    const diags: Diag[] = [];
    const evidence: string[] = [];

    const spacingBound = assignment.filter(
      (a) => a.descriptor.tokenDependencies.spacing.length > 0,
    ).length;
    const ratio = spacingBound / assignment.length;
    evidence.push(`spacingTokenBound=${spacingBound}/${assignment.length}`);
    if (ratio < 1) {
      score -= (1 - ratio) * 2.5;
      negative.push(
        `${assignment.length - spacingBound} slot(s) lack declared Phase 09 spacing token bindings.`,
      );
    } else {
      positive.push('All composed slots bind to canonical Phase 09 spacing tokens.');
    }

    const noHardcoded = assignment.every((a) => a.descriptor.tokenDependencies.noHardcodedValues);
    if (!noHardcoded) {
      score -= 2.2;
      negative.push('Hardcoded spacing values detected on one or more components.');
      diags.push({
        code: 'SPC-HARDCODED',
        severity: 'ERROR',
        standardClass: 'INTERNAL_POLICY',
        message: 'Hardcoded spacing values violate canonical token-based spacing rhythm.',
        affectedSlotIds: assignment
          .filter((a) => !a.descriptor.tokenDependencies.noHardcodedValues)
          .map((a) => a.slot.slotId),
      });
    }

    if (ds?.spacingScaleSteps !== undefined) {
      evidence.push(`spacingScaleSteps=${ds.spacingScaleSteps}`);
      if (ds.spacingScaleSteps < 4) {
        score -= 0.7;
        negative.push(
          'Very narrow spacing scale (<4 steps) limits rhythmic separation across sections.',
        );
      } else {
        positive.push(
          `Spacing scale provides ${ds.spacingScaleSteps} steps for clear vertical rhythm.`,
        );
      }
    }

    return {
      dimension: 'spacing',
      applicability: 'APPLICABLE',
      score: clamp10(score),
      confidence: 'MEDIUM',
      verificationStatus: 'STATIC_METADATA',
      isHeuristic: true,
      evidence,
      positiveFactors: positive,
      negativeFactors: negative,
      diagnostics: diags,
      rationale:
        'Verifies token-driven spacing rhythm, absence of hardcoded values, and spacing-scale granularity.',
    };
  })();

  // -------------------------------------------------------------------------
  // 5. DENSITY
  // -------------------------------------------------------------------------
  const dim5: CompositionDimensionEvaluation = (() => {
    let score = 7.9;
    const positive: string[] = [];
    const negative: string[] = [];
    const diags: Diag[] = [];
    const evidence: string[] = [];

    const classifyDensity = (d: ComponentDescriptor): 'AIRY' | 'BALANCED' | 'DENSE' => {
      const chars = d.metadata?.stylingRequirements.visualCharacteristics ?? [];
      if (
        chars.includes('high-density') ||
        d.id === 'CMP-TBL-DENSE-OPERATIONAL' ||
        d.id === 'CMP-DASH-MONITORING'
      ) {
        return 'DENSE';
      }
      if (
        chars.includes('spacious') ||
        d.primaryCategory === 'hero' ||
        d.primaryCategory === 'testimonials'
      ) {
        return 'AIRY';
      }
      return 'BALANCED';
    };

    const mainBand = assignment
      .filter((a) => a.slot.pageRegion === 'main' || a.slot.pageRegion === 'hero')
      .map((a) => ({
        slotId: a.slot.slotId,
        id: a.descriptor.id,
        d: classifyDensity(a.descriptor),
      }));
    evidence.push(`mainDensity=${mainBand.map((b) => `${b.slotId}:${b.d}`).join(',')}`);

    let jarringJumps = 0;
    for (let i = 1; i < mainBand.length; i++) {
      const prev = mainBand[i - 1]!;
      const curr = mainBand[i]!;
      if ((prev.d === 'AIRY' && curr.d === 'DENSE') || (prev.d === 'DENSE' && curr.d === 'AIRY')) {
        jarringJumps++;
        diags.push({
          code: 'DEN-JARRING-JUMP',
          severity: 'WARNING',
          standardClass: 'CONTEXTUAL_HEURISTIC',
          message: `Adjacent slots '${prev.slotId}' (${prev.d}) and '${curr.slotId}' (${curr.d}) jump abruptly between airy and dense pacing.`,
          affectedSlotIds: [prev.slotId, curr.slotId],
        });
      }
    }
    if (jarringJumps > 0) {
      score -= Math.min(2.4, jarringJumps * 1.2);
      negative.push(
        `${jarringJumps} abrupt AIRY <-> DENSE transition(s) between adjacent main bands.`,
      );
    } else {
      positive.push('Smooth density progression across vertical page bands.');
    }

    if (ds?.targetDensity) {
      const matchesTarget = assignment.filter((a) => {
        const c = classifyDensity(a.descriptor);
        if (ds.targetDensity === 'DENSE' || ds.targetDensity === 'COMPACT') {
          return (
            c === 'DENSE' ||
            a.descriptor.metadata?.variantDimensions.density.some((x) =>
              x.toLowerCase().includes('compact'),
            )
          );
        }
        if (ds.targetDensity === 'AIRY') return c === 'AIRY' || c === 'BALANCED';
        return c === 'BALANCED' || c === 'AIRY' || c === 'DENSE';
      }).length;
      evidence.push(`targetDensity=${ds.targetDensity}:${matchesTarget}/${assignment.length}`);
      if (
        matchesTarget < assignment.length &&
        (ds.targetDensity === 'DENSE' || ds.targetDensity === 'COMPACT')
      ) {
        score -= 0.7;
        negative.push(
          `Not all composed components expose compact/dense variants for targetDensity='${ds.targetDensity}'.`,
        );
      }
    }

    // Confirmed repeated KPI/product cards are explicitly NOT penalized for count!
    const confirmedCardGroups = assignment.filter(
      (a) => a.descriptor.primaryCategory === 'cards' && (a.slot.confirmedItemCount ?? 0) >= 3,
    );
    if (confirmedCardGroups.length > 0) {
      positive.push('Repeated card slots backed by confirmed item counts preserved cleanly.');
    }

    return {
      dimension: 'density',
      applicability: 'APPLICABLE',
      score: clamp10(score),
      confidence: 'MEDIUM',
      verificationStatus: 'STATIC_METADATA',
      isHeuristic: true,
      evidence,
      positiveFactors: positive,
      negativeFactors: negative,
      diagnostics: diags,
      rationale:
        'Evaluates band-to-band density pacing and target density alignment without falsely penalizing confirmed repeated cards.',
    };
  })();

  // -------------------------------------------------------------------------
  // 6. DATA VISUALIZATION CONSISTENCY (dedicated deep logic!)
  // -------------------------------------------------------------------------
  const dim6: CompositionDimensionEvaluation = (() => {
    const vizItems = assignment.filter(
      (a) =>
        a.slot.visualizationSpec !== undefined ||
        a.descriptor.primaryCategory === 'charts' ||
        a.descriptor.id === 'CMP-DASH-KPI-SUMMARY' ||
        a.descriptor.id === 'CMP-CARD-METRIC' ||
        a.descriptor.id === 'CMP-DATA-STATISTIC',
    );
    const tableItems = assignment.filter((a) => a.descriptor.primaryCategory === 'tables');

    if (vizItems.length === 0) {
      return {
        dimension: 'dataVisualizationConsistency',
        applicability: 'NOT_APPLICABLE',
        score: 0,
        confidence: 'HIGH',
        verificationStatus: 'STATIC_METADATA',
        isHeuristic: true,
        evidence: ['zeroVisualizationSlots=true'],
        positiveFactors: [
          'Page contains no visualization, chart, or KPI slots; dimension marked NOT_APPLICABLE.',
        ],
        negativeFactors: [],
        diagnostics: [],
        rationale:
          'Data visualization consistency is not applicable when a page contains zero visualization requirements.',
      };
    }

    let score = 8.4;
    const positive: string[] = [];
    const negative: string[] = [];
    const diags: Diag[] = [];
    const evidence: string[] = [`vizSlots=${vizItems.length}`, `tableSlots=${tableItems.length}`];

    const specs = [...vizItems, ...tableItems]
      .filter((a) => a.slot.visualizationSpec !== undefined)
      .map((a) => ({ slot: a.slot, d: a.descriptor, v: a.slot.visualizationSpec! }));

    // A. Shared categorical palette, semantic color roles, currency, precision, unit, date/timezone, viz library
    const checkUnique = (
      label: string,
      code: string,
      vals: Array<{ slotId: string; val: string }>,
      penalty: number,
    ) => {
      const uniq = new Set(vals.map((x) => x.val));
      if (uniq.size > 1) {
        score -= penalty;
        negative.push(`Inconsistent ${label}: [${[...uniq].join(' vs ')}].`);
        diags.push({
          code,
          severity: 'WARNING',
          standardClass: 'INTERNAL_POLICY',
          message: `Inconsistent ${label} across data/viz slots: [${[...uniq].join(', ')}].`,
          affectedSlotIds: [...new Set(vals.map((x) => x.slotId))],
        });
      } else if (uniq.size === 1) {
        positive.push(`Consistent ${label} ('${[...uniq][0]}') across slots.`);
      }
    };

    checkUnique(
      'categoricalPaletteId',
      'VIZ-PALETTE-DRIFT',
      specs
        .filter((s) => s.v.categoricalPaletteId)
        .map((s) => ({ slotId: s.slot.slotId, val: s.v.categoricalPaletteId! })),
      1.3,
    );
    checkUnique(
      'currencyCode',
      'VIZ-CURRENCY-DRIFT',
      specs
        .filter((s) => s.v.currencyCode)
        .map((s) => ({ slotId: s.slot.slotId, val: s.v.currencyCode! })),
      1.5,
    );
    checkUnique(
      'numericPrecision',
      'VIZ-PRECISION-DRIFT',
      specs
        .filter((s) => s.v.numericPrecision !== undefined)
        .map((s) => ({ slotId: s.slot.slotId, val: String(s.v.numericPrecision) })),
      1.0,
    );
    checkUnique(
      'dateFormat',
      'VIZ-DATE-DRIFT',
      specs
        .filter((s) => s.v.dateFormat)
        .map((s) => ({ slotId: s.slot.slotId, val: s.v.dateFormat! })),
      1.1,
    );
    checkUnique(
      'timezone',
      'VIZ-TIMEZONE-DRIFT',
      specs.filter((s) => s.v.timezone).map((s) => ({ slotId: s.slot.slotId, val: s.v.timezone! })),
      1.2,
    );
    checkUnique(
      'vizLibrary',
      'VIZ-LIBRARY-FRAGMENTATION',
      specs
        .filter((s) => s.v.vizLibrary)
        .map((s) => ({ slotId: s.slot.slotId, val: s.v.vizLibrary! })),
      1.4,
    );

    // Same metricKey must not use conflicting units or semantic color roles!
    const byMetric = new Map<string, typeof specs>();
    for (const s of specs) {
      if (!s.v.metricKey) continue;
      const k = s.v.metricKey.toLowerCase();
      const arr = byMetric.get(k) ?? [];
      arr.push(s);
      byMetric.set(k, arr);
    }
    for (const [metric, group] of byMetric.entries()) {
      const units = new Set(group.map((g) => g.v.unit).filter(Boolean));
      if (units.size > 1) {
        score -= 1.6;
        negative.push(`Metric '${metric}' uses conflicting units [${[...units].join(' vs ')}].`);
        diags.push({
          code: 'VIZ-UNIT-CONFLICT',
          severity: 'ERROR',
          standardClass: 'INTERNAL_POLICY',
          message: `Metric '${metric}' mixes incompatible units across chart/table/KPI slots.`,
          affectedSlotIds: group.map((g) => g.slot.slotId),
        });
      }
      const colors = new Set(group.map((g) => g.v.semanticColorRole).filter(Boolean));
      if (colors.size > 1) {
        score -= 1.2;
        negative.push(
          `Metric '${metric}' uses conflicting semantic colors [${[...colors].join(' vs ')}].`,
        );
        diags.push({
          code: 'VIZ-SEMANTIC-COLOR-CONFLICT',
          severity: 'WARNING',
          standardClass: 'INTERNAL_POLICY',
          message: `Metric '${metric}' mapped to inconsistent semantic color roles across slots.`,
          affectedSlotIds: group.map((g) => g.slot.slotId),
        });
      }
      if (group.length > 1 && units.size <= 1 && colors.size <= 1) {
        positive.push(
          `Metric '${metric}' aligned consistently across ${group.length} chart/table/KPI slot(s).`,
        );
      }
    }

    // B. Data-shape to component appropriateness, legends, axis labels, and accessible alternatives
    const seenShapeMetric = new Set<string>();
    for (const s of specs) {
      const ideal = DATA_SHAPE_TO_COMPONENT_HINTS[s.v.dataShape];
      if (ideal && !ideal.includes(s.d.id)) {
        score -= 2.5;
        negative.push(
          `Slot '${s.slot.slotId}' pairs dataShape '${s.v.dataShape}' with suboptimal '${s.d.id}'.`,
        );
        diags.push({
          code: 'VIZ-CHART-MISMATCH',
          severity: 'WARNING',
          standardClass: 'CONTEXTUAL_HEURISTIC',
          message: `Component '${s.d.id}' is not recommended for dataShape '${s.v.dataShape}'.`,
          affectedSlotIds: [s.slot.slotId],
        });
      }
      if (s.d.primaryCategory === 'charts') {
        if (s.v.hasLegend === false && s.v.dataShape !== 'single-kpi') {
          score -= 0.7;
          diags.push({
            code: 'VIZ-MISSING-LEGEND',
            severity: 'INFO',
            standardClass: 'APG_GUIDANCE',
            message: `Chart slot '${s.slot.slotId}' omits explicit legend.`,
            affectedSlotIds: [s.slot.slotId],
          });
        }
        if (
          s.v.hasAxisLabels === false &&
          (s.v.dataShape === 'time-series' ||
            s.v.dataShape === 'category-comparison' ||
            s.v.dataShape === 'correlation' ||
            s.v.dataShape === 'distribution')
        ) {
          score -= 0.9;
          diags.push({
            code: 'VIZ-MISSING-AXIS-LABELS',
            severity: 'WARNING',
            standardClass: 'APG_GUIDANCE',
            message: `Axis-based chart '${s.slot.slotId}' omits axis labels.`,
            affectedSlotIds: [s.slot.slotId],
          });
        }
        const hasA11yAlt =
          s.v.hasAccessibleAlternative === true ||
          (s.d.metadata?.accessibilityStatus.capabilities.includes('text-alternative') ?? false) ||
          (s.d.metadata?.accessibilityStatus.capabilities.includes('screen-reader-chart-summary') ??
            false);
        if (!hasA11yAlt || s.v.hasAccessibleAlternative === false) {
          score -= 1.4;
          negative.push(
            `Chart '${s.slot.slotId}' lacks documented accessible text/table alternative.`,
          );
          diags.push({
            code: 'VIZ-NO-A11Y-ALT',
            severity: 'ERROR',
            standardClass: 'WCAG_NORMATIVE',
            message: `Chart slot '${s.slot.slotId}' lacks text/tabular alternative (WCAG 2.2 SC 1.1.1 / SC 1.4.1).`,
            affectedSlotIds: [s.slot.slotId],
          });
        }
      }
      if (s.v.metricKey) {
        const dupKey = `${s.v.metricKey.toLowerCase()}::${s.v.dataShape}`;
        if (seenShapeMetric.has(dupKey)) {
          score -= 1.0;
          negative.push(`Duplicate '${s.v.dataShape}' visualization for '${s.v.metricKey}'.`);
        }
        seenShapeMetric.add(dupKey);
      }
    }

    // Check shared viz package dependencies across chart components
    const chartLibs = new Set<string>();
    for (const v of vizItems) {
      for (const dep of v.descriptor.runtimeDependencies) {
        chartLibs.add(dep.packageName);
      }
    }
    if (chartLibs.size > 1) {
      score -= 1.0;
      negative.push(
        `Multiple visualization runtime packages implied: [${[...chartLibs].join(', ')}].`,
      );
    }

    if (specs.length === 0) {
      evidence.push('visualizationSpecsMissing=true');
      negative.push(
        'Chart/KPI components lack explicit VisualizationSlotSpec (currency, units, precision, dateFormat, metricKey unverified).',
      );
      score = Math.min(score, 6.2);
    }

    return {
      dimension: 'dataVisualizationConsistency',
      applicability: 'APPLICABLE',
      score: clamp10(score),
      confidence: specs.length > 0 ? 'MEDIUM' : 'LOW',
      verificationStatus: 'STATIC_METADATA',
      isHeuristic: true,
      evidence,
      positiveFactors: positive,
      negativeFactors: negative,
      diagnostics: diags,
      rationale:
        'Evaluates semantic colors, categorical palettes, precision, currency, units, date/timezone, chart suitability, legends, axes, accessible alternatives, duplicate charts, and viz library coherence.',
    };
  })();

  return [dim1, dim2, dim3, dim4, dim5, dim6];
}
