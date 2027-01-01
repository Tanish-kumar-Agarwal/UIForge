import type {
  ComponentDescriptor,
  CompositionDimensionDiagnostic,
  CompositionDimensionEvaluation,
  CompositionPageSlotSpec,
  PageCompositionRequest,
  RankingStandardClass,
} from '@uiforge/contracts';
import { evaluateVisualizationPolicy } from './viz-policy.js';

function clamp10(n: number): number {
  return Math.round(Math.max(0, Math.min(10, n)) * 1000) / 1000;
}

type Diag = CompositionDimensionDiagnostic & {
  standardClass: RankingStandardClass;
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

    // Focal-point competition when multiple hero/announcement banners compete on one page
    const focalHeroes = assignment.filter((a) => a.descriptor.primaryCategory === 'hero');
    if (focalHeroes.length > 1) {
      score -= 1.0;
      negative.push(
        `${focalHeroes.length} competing hero/banner focal points may dilute primary visual emphasis.`,
      );
      diags.push({
        code: 'VIS-FOCAL-COMPETITION',
        severity: 'WARNING',
        standardClass: 'CONTEXTUAL_HEURISTIC',
        message: `Multiple hero/banner slots (${focalHeroes.length}) compete for primary above-the-fold focal hierarchy.`,
        affectedSlotIds: focalHeroes.map((h) => h.slot.slotId),
        affectedComponentIds: focalHeroes.map((h) => h.descriptor.id),
        enforcementClass: 'ADVISORY_WARNING',
        verificationStatus: 'STATIC_METADATA',
        suggestedCorrection:
          'Keep one dominant focal hero or clearly demote secondary banners in scale and contrast.',
        readinessImpact: 'ADVISORY_ONLY',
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

    // Context-aware asymmetry note (never mandatory — editorial/luxury/portfolio showcase only)
    const isShowcaseDir = (ds?.directionIds ?? []).some(
      (d) => d === 'VDIR-EDITORIAL' || d === 'VDIR-LUXURY' || d === 'VDIR-EXPERIMENTAL',
    );
    const hasAsymmetric = assignment.some((a) =>
      a.descriptor.metadata?.stylingRequirements.visualCharacteristics.includes('asymmetric'),
    );
    if (isShowcaseDir && hasAsymmetric) {
      positive.push(
        'Intentional asymmetry aligns contextually with showcase/editorial direction (never treated as a universal requirement).',
      );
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

    // Check intentional whitespace vs operational density context (never universal!)
    const isOperational =
      req.pageArchetype === 'DASHBOARD' || req.pageArchetype === 'OPERATIONAL_CONSOLE';
    const isShowcase =
      (ds?.directionIds ?? []).some((d) => d === 'VDIR-EDITORIAL' || d === 'VDIR-LUXURY') ||
      req.pageArchetype === 'LANDING';
    const airySlots = mainBand.filter((b) => b.d === 'AIRY');
    if (isOperational && ds?.targetDensity === 'DENSE' && airySlots.length >= 2) {
      score -= 0.6;
      negative.push(
        'Multiple airy showcase bands on a dense operational console may waste scannable viewport space.',
      );
    } else if (isShowcase && airySlots.length >= 1) {
      positive.push('Purposeful negative space aligns contextually with editorial/landing pacing.');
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
  // 6. DATA VISUALIZATION CONSISTENCY (delegated to shared viz-policy module)
  // -------------------------------------------------------------------------
  const dim6: CompositionDimensionEvaluation = (() => {
    const policy = evaluateVisualizationPolicy(assignment);
    if (!policy.applicable) {
      return {
        dimension: 'dataVisualizationConsistency',
        applicability: 'NOT_APPLICABLE',
        score: 0,
        confidence: 'HIGH',
        verificationStatus: 'STATIC_METADATA',
        isHeuristic: true,
        evidence: policy.evidence,
        positiveFactors: policy.positiveFactors,
        negativeFactors: [],
        diagnostics: [],
        rationale:
          'Data visualization consistency is not applicable when a page contains zero visualization requirements.',
      };
    }

    const baseScore = 8.4 - policy.scorePenalty;
    const score =
      policy.specs.length === 0 ? Math.min(clamp10(baseScore), 6.2) : clamp10(baseScore);
    return {
      dimension: 'dataVisualizationConsistency',
      applicability: 'APPLICABLE',
      score,
      confidence: policy.specs.length > 0 ? 'MEDIUM' : 'LOW',
      verificationStatus:
        policy.conditionalItems.length > 0 || policy.specs.length === 0
          ? 'UNVERIFIED'
          : 'STATIC_METADATA',
      isHeuristic: true,
      evidence: policy.evidence,
      positiveFactors: policy.positiveFactors,
      negativeFactors: policy.negativeFactors,
      diagnostics: policy.diagnostics,
      rationale:
        'Evaluates semantic colors, categorical palettes, precision, currency, units, date/timezone, chart suitability, legends, axes, accessible alternatives, duplicate charts, and viz library coherence with explicit mandatory vs conditional vs advisory enforcement.',
    };
  })();

  return [dim1, dim2, dim3, dim4, dim5, dim6];
}
