import type {
  AlignmentRule,
  ContainerRule,
  ContentWidthRule,
  GridSystemRule,
  LayoutValidationIssue,
  LayoutValidationIssueCode,
  LayoutValidationResult,
  ResponsiveTokenSystem,
  SectionRhythmRule,
  TokenValidationResult,
  TypographySystem,
} from '@uiforge/contracts';
import { parseDimensionToPx } from '../utils.js';
import type { ExtractedLayoutConstraints, SpacingStepInternal } from './selectors.js';

export interface LayoutValidationInput {
  contentWidths: ReadonlyArray<ContentWidthRule>;
  gridSystems: ReadonlyArray<GridSystemRule>;
  spacingSteps: ReadonlyArray<SpacingStepInternal>;
  touchTargetMinPx: number;
  responsive: ResponsiveTokenSystem;
  sectionRhythm: ReadonlyArray<SectionRhythmRule>;
  containers: ReadonlyArray<ContainerRule>;
  alignmentDirection: 'ltr' | 'rtl';
  alignmentRules: ReadonlyArray<AlignmentRule>;
  constraints: ExtractedLayoutConstraints;
  typographySystem?: TypographySystem;
  tokenValidation: TokenValidationResult;
  brownfieldConflicts: ReadonlyArray<string>;
  containerPaddingPx?: number;
  narrowContainerEmbedded?: boolean;
  decisionBlockingReasons?: ReadonlyArray<string>;
  upstreamIntegrityErrors?: ReadonlyArray<string>;
}

const PHYSICAL_DIR_CSS_RE =
  /\b(?:margin-left|margin-right|padding-left|padding-right|text-align\s*:\s*(?:left|right)|float\s*:\s*(?:left|right)|border-left|border-right)\b/i;

function parseMinMaxRem(raw: string): number | null {
  const px = parseDimensionToPx(raw);
  return px !== null ? px : null;
}

export function validateLayoutSystem(input: LayoutValidationInput): LayoutValidationResult {
  const issues: LayoutValidationIssue[] = [];
  const add = (
    code: LayoutValidationIssueCode,
    severity: 'ERROR' | 'WARNING' | 'INFO',
    target: string,
    message: string,
    remediation: string,
  ): void => {
    issues.push({ code, severity, target, message, remediation });
  };

  for (const reason of input.decisionBlockingReasons ?? []) {
    add(
      'DECISION_GATE_BLOCKED',
      'ERROR',
      'decisionGate',
      reason,
      'Resolve blocking DDR issues before generating implementation-ready layout tokens.',
    );
  }
  for (const err of input.upstreamIntegrityErrors ?? []) {
    add(
      'UPSTREAM_INTEGRITY_ERROR',
      'ERROR',
      'provenance',
      err,
      'Pass matching, untampered upstream TypographySystem/ColorSystem outputs.',
    );
  }

  // 1. Spacing scale checks
  const seenStepNames = new Set<string>();
  let prevStepPx = -Infinity;
  for (const step of input.spacingSteps) {
    if (seenStepNames.has(step.name)) {
      add(
        'NEGATIVE_SPACING',
        'ERROR',
        step.tokenPath,
        `Duplicate spacing step '${step.name}'.`,
        'Use unique spacing step names.',
      );
    }
    seenStepNames.add(step.name);
    if (
      !Number.isFinite(step.valuePx) ||
      step.valuePx < 0 ||
      !Number.isFinite(step.valueRem) ||
      step.valueRem < 0
    ) {
      add(
        'NEGATIVE_SPACING',
        'ERROR',
        step.tokenPath,
        `Spacing step '${step.name}' has negative or non-finite value (${step.valuePx}px).`,
        'Use non-negative finite spacing values.',
      );
    } else if (step.valuePx < prevStepPx) {
      add(
        'NEGATIVE_SPACING',
        'WARNING',
        step.tokenPath,
        `Spacing step '${step.name}' (${step.valuePx}px) is smaller than preceding step (${prevStepPx}px).`,
        'Order spacing scale steps strictly ascending.',
      );
    } else {
      prevStepPx = step.valuePx;
    }
  }

  // 2. Touch target minimum (WCAG 2.2 AA SC 2.5.8)
  if (!Number.isFinite(input.touchTargetMinPx) || input.touchTargetMinPx < 24) {
    add(
      'TOUCH_TARGET_VIOLATION',
      'ERROR',
      'spacingScale.touchTargetMinPx',
      `touchTargetMinPx (${input.touchTargetMinPx}px) violates WCAG 2.2 AA SC 2.5.8 (24x24 CSS px minimum; 44px is enhanced AAA SC 2.5.5).`,
      'Set touchTargetMinPx to at least 24 (44 recommended for coarse touch devices).',
    );
  }
  for (const dm of input.responsive.densityModes) {
    const px = parseMinMaxRem(dm.touchTargetMin);
    if (px === null || px < 24) {
      add(
        'TOUCH_TARGET_VIOLATION',
        'ERROR',
        `responsive.densityModes.${dm.mode}`,
        `Density mode '${dm.mode}' touchTargetMin '${dm.touchTargetMin}' violates WCAG 2.2 SC 2.5.8 (24px minimum).`,
        'Ensure every density mode preserves >= 24px target size.',
      );
    }
  }

  // 3. Content width & typography alignment checks
  const seenWidthCtx = new Set<string>();
  const widthMap = new Map<string, ContentWidthRule>();
  for (const rule of input.contentWidths) {
    if (seenWidthCtx.has(rule.context)) {
      add(
        'INVALID_DIMENSION',
        'ERROR',
        `contentWidths.${rule.context}`,
        `Duplicate content width rule for context '${rule.context}'.`,
        'Keep one canonical width rule per context.',
      );
    }
    seenWidthCtx.add(rule.context);
    widthMap.set(rule.context, rule);

    if (!Number.isFinite(rule.minWidthRem) || rule.minWidthRem < 0) {
      add(
        'INVALID_DIMENSION',
        'ERROR',
        `contentWidths.${rule.context}`,
        `Invalid minWidthRem (${rule.minWidthRem}) for '${rule.context}'.`,
        'Use non-negative finite rem values.',
      );
    }
    if (rule.maxWidthRem !== undefined) {
      if (!Number.isFinite(rule.maxWidthRem) || rule.maxWidthRem <= 0) {
        add(
          'INVALID_DIMENSION',
          'ERROR',
          `contentWidths.${rule.context}`,
          `Invalid maxWidthRem (${rule.maxWidthRem}) for '${rule.context}'.`,
          'Use positive finite rem values.',
        );
      } else if (rule.minWidthRem > rule.maxWidthRem) {
        add(
          'INVALID_DIMENSION',
          'ERROR',
          `contentWidths.${rule.context}`,
          `minWidthRem (${rule.minWidthRem}rem) exceeds maxWidthRem (${rule.maxWidthRem}rem) on '${rule.context}'.`,
          'Ensure minWidthRem <= maxWidthRem.',
        );
      }
    }
    // Rigid width reflow guard (SC 1.4.10 320 CSS px = 20rem reference viewport, not minimum device width)
    if (rule.context !== 'full-bleed' && rule.minWidthRem > 20) {
      add(
        'EXCESSIVE_RIGID_WIDTH',
        'ERROR',
        `contentWidths.${rule.context}`,
        `Rigid minWidthRem (${rule.minWidthRem}rem = ${rule.minWidthRem * 16}px) exceeds the 320 CSS px (20rem) WCAG 2.2 SC 1.4.10 reflow reference viewport (not a universal minimum device width or proof of live reflow compliance).`,
        'Use minWidthRem <= 20rem or wrap with intrinsic min(100%, ...).',
      );
    }
    if (rule.widthKind === 'reading' && rule.maxWidthRem !== undefined && rule.maxWidthRem > 58) {
      add(
        'EXCESSIVE_RIGID_WIDTH',
        'WARNING',
        `contentWidths.${rule.context}`,
        `Reading context '${rule.context}' maxWidthRem (${rule.maxWidthRem}rem) exceeds comfortable long-form measure (~58rem).`,
        'Constrain prose width closer to TypographySystem readingMeasures.',
      );
    }
    if (rule.cssExpression && PHYSICAL_DIR_CSS_RE.test(rule.cssExpression)) {
      add(
        'RTL_ASSUMPTION_VIOLATION',
        'ERROR',
        `contentWidths.${rule.context}.cssExpression`,
        `Physical directional CSS detected in '${rule.cssExpression}'.`,
        'Replace physical left/right rules with logical inline-start/inline-end properties.',
      );
    }
    if (
      input.constraints.prohibitedFullBleed &&
      rule.context === 'full-bleed' &&
      rule.strategy === 'full-width'
    ) {
      add(
        'EXCLUSION_CONFLICT',
        'ERROR',
        'contentWidths.full-bleed',
        'Full-bleed full-width strategy violates explicit full-bleed exclusion.',
        'Switch full-bleed strategy to constrained outer shell width.',
      );
    }
    if (
      input.constraints.prohibitedFixedPxContainers &&
      rule.cssExpression &&
      /^\d+px$/.test(rule.cssExpression.trim())
    ) {
      add(
        'EXCLUSION_CONFLICT',
        'ERROR',
        `contentWidths.${rule.context}`,
        `Fixed pixel width '${rule.cssExpression}' violates explicit prohibition against fixed-width containers.`,
        'Use fluid min(100%, ...rem) or container-relative expressions.',
      );
    }
  }

  // Cross-system TypographySystem measure agreement
  if (input.typographySystem) {
    if (input.alignmentDirection !== input.typographySystem.provenance.direction) {
      add(
        'RTL_ASSUMPTION_VIOLATION',
        'ERROR',
        'alignmentConventions.direction',
        `Layout direction '${input.alignmentDirection}' contradicts TypographySystem direction '${input.typographySystem.provenance.direction}'.`,
        'Synchronize LTR/RTL writing direction across typography and layout systems.',
      );
    }
    const pairings: Array<{
      layoutCtx: ContentWidthRule['context'];
      typoCtx: TypographySystem['readingMeasures'][number]['context'];
    }> = [
      { layoutCtx: 'editorial-article', typoCtx: 'editorial-article' },
      { layoutCtx: 'documentation', typoCtx: 'documentation' },
      { layoutCtx: 'form', typoCtx: 'form' },
      { layoutCtx: 'card', typoCtx: 'card' },
    ];
    for (const pair of pairings) {
      const lw = widthMap.get(pair.layoutCtx);
      const tm = input.typographySystem.readingMeasures.find((m) => m.context === pair.typoCtx);
      if (lw?.maxWidthRem !== undefined && tm) {
        const diff = lw.maxWidthRem - tm.maxWidthRem;
        const narrowedForEmbed = Boolean(input.narrowContainerEmbedded && diff < 0);
        if (!narrowedForEmbed && Math.abs(diff) > 0.01) {
          add(
            'TYPOGRAPHY_MEASURE_CONFLICT',
            'ERROR',
            `contentWidths.${pair.layoutCtx}`,
            `Layout maxWidthRem (${lw.maxWidthRem}rem) contradicts TypographySystem reading measure (${tm.maxWidthRem}rem) for '${pair.typoCtx}' (drift ${diff.toFixed(2)}rem > 0.01rem).`,
            'Synchronize layout reading maxWidthRem exactly with TypographySystem readingMeasures (narrow embedded clamping is permitted only when container cannot fit full measure).',
          );
        }
      }
    }
  }

  // 4. Grid systems validation (accounts for box-sizing: border-box inline padding!)
  const padPx = input.containerPaddingPx ?? 0;
  const shellMaxPx = (widthMap.get('app-shell')?.maxWidthRem ?? 80) * 16;
  const dashMaxPx = (widthMap.get('dashboard')?.maxWidthRem ?? shellMaxPx / 16) * 16;
  const availShellPx = Math.max(0, shellMaxPx - 2 * padPx);
  const availDashPx = Math.max(0, dashMaxPx - 2 * padPx);
  const declaredBps = new Set(['base', ...input.responsive.breakpoints.map((b) => b.name)]);

  // Verify reading widths fit inside padded narrow app-shell when embedded
  if (input.narrowContainerEmbedded) {
    const edRule = widthMap.get('editorial-article');
    if (edRule?.maxWidthRem !== undefined && edRule.maxWidthRem * 16 > availShellPx + 0.5) {
      add(
        'CONTAINER_CONFLICT',
        'ERROR',
        'contentWidths.editorial-article',
        `Reading width (${edRule.maxWidthRem}rem) exceeds padded narrow container inner width (${(availShellPx / 16).toFixed(2)}rem).`,
        'Clamp narrow embedded reading widths to app-shell maxWidthRem minus 2x inline container padding.',
      );
    }
  }
  for (const grid of input.gridSystems) {
    if (grid.gutterPxNominal < 0 || !Number.isFinite(grid.gutterPxNominal)) {
      add(
        'NEGATIVE_SPACING',
        'ERROR',
        `gridSystems.${grid.name}`,
        `Negative or invalid gutter (${grid.gutterPxNominal}px).`,
        'Use non-negative gutter values.',
      );
    }
    if (input.constraints.prohibited12ColumnMonotony && grid.columns === 12) {
      add(
        'EXCLUSION_CONFLICT',
        'ERROR',
        `gridSystems.${grid.name}`,
        `12-column grid '${grid.name}' violates explicit exclusion against 12-column grid layouts.`,
        'Use editorial, dashboard, asymmetric, or content-driven CSS Grid.',
      );
    }
    if (input.constraints.prohibitedBento && /bento/i.test(`${grid.name} ${grid.purpose}`)) {
      add(
        'EXCLUSION_CONFLICT',
        'ERROR',
        `gridSystems.${grid.name}`,
        `Grid '${grid.name}' violates explicit bento-grid exclusion.`,
        'Replace bento pattern with ordered content-driven or tabular grid.',
      );
    }
    for (const span of grid.spans) {
      if (span.spanColumns < 1 || span.spanColumns > grid.columns) {
        add(
          'INVALID_GRID_SPAN',
          'ERROR',
          `gridSystems.${grid.name}.${span.slot}`,
          `Grid span (${span.spanColumns}) exceeds declared columns (${grid.columns}).`,
          'Clamp spanColumns to [1, columns].',
        );
      }
      if (span.startColumn !== undefined) {
        if (span.startColumn < 1 || span.startColumn + span.spanColumns - 1 > grid.columns) {
          add(
            'INVALID_GRID_SPAN',
            'ERROR',
            `gridSystems.${grid.name}.${span.slot}`,
            `Grid track placement start=${span.startColumn} + span=${span.spanColumns} exceeds ${grid.columns} columns.`,
            'Ensure startColumn + spanColumns - 1 <= columns.',
          );
        }
      }
    }
    if (
      grid.minItemWidthRem !== undefined &&
      grid.columns > 1 &&
      grid.strategy !== 'intrinsic-auto'
    ) {
      const targetMaxPx = grid.strategy === 'dashboard' ? availDashPx : availShellPx;
      const requiredPx =
        grid.columns * grid.minItemWidthRem * 16 + (grid.columns - 1) * grid.gutterPxNominal;
      if (requiredPx > targetMaxPx + 1) {
        add(
          'IMPOSSIBLE_TRACK_ALLOCATION',
          'ERROR',
          `gridSystems.${grid.name}`,
          `Grid '${grid.name}' requires ${Math.round(requiredPx)}px (${grid.columns} x ${grid.minItemWidthRem}rem + gutters) inside padded inner width ${Math.round(targetMaxPx)}px (after subtracting 2 x ${padPx}px inline padding).`,
          'Reduce column count, shrink minItemWidthRem, or switch to single-column / repeat(auto-fit, minmax(min(100%, ...), 1fr)).',
        );
      }
      if (grid.strategy === 'editorial') {
        const edMaxPx = (widthMap.get('editorial-article')?.maxWidthRem ?? 41) * 16;
        const flankPx = (availShellPx - edMaxPx - 2 * grid.gutterPxNominal) / 2;
        if (flankPx < grid.minItemWidthRem * 16) {
          add(
            'IMPOSSIBLE_TRACK_ALLOCATION',
            'ERROR',
            `gridSystems.${grid.name}`,
            `Editorial flanking track (${Math.round(flankPx)}px) is narrower than minItemWidthRem (${Math.round(grid.minItemWidthRem * 16)}px) after central prose (${Math.round(edMaxPx)}px), padding, and gutters.`,
            'Fall back to single-column layout or widen app-shell before activating 3-track editorial margins.',
          );
        }
      }
    }
    for (const rt of grid.responsiveTransitions) {
      if (!declaredBps.has(rt.atBreakpoint)) {
        add(
          'CONTAINER_CONFLICT',
          'ERROR',
          `gridSystems.${grid.name}.responsiveTransitions`,
          `Grid '${grid.name}' references undeclared breakpoint '${rt.atBreakpoint}'.`,
          'Reference only "base" or declared responsive.breakpoints[].name values.',
        );
      }
    }
    if (PHYSICAL_DIR_CSS_RE.test(grid.trackTemplate)) {
      add(
        'RTL_ASSUMPTION_VIOLATION',
        'ERROR',
        `gridSystems.${grid.name}`,
        `Physical directional CSS in trackTemplate '${grid.trackTemplate}'.`,
        'Use logical grid flow and direction-agnostic track definitions.',
      );
    }
  }

  // 5. Responsive breakpoints, ranges, containers & fluid scales
  const seenBpNames = new Set<string>();
  const bpPxList: Array<{ name: string; px: number }> = [];
  for (const bp of input.responsive.breakpoints) {
    if (seenBpNames.has(bp.name)) {
      add(
        'DUPLICATE_BREAKPOINT',
        'ERROR',
        `responsive.breakpoints.${bp.name}`,
        `Duplicate breakpoint name '${bp.name}'.`,
        'Rename or deduplicate breakpoint identifiers.',
      );
    }
    seenBpNames.add(bp.name);
    const px = parseMinMaxRem(bp.minWidth);
    if (px === null || px < 0) {
      add(
        'INVALID_DIMENSION',
        'ERROR',
        `responsive.breakpoints.${bp.name}`,
        `Invalid breakpoint minWidth '${bp.minWidth}'.`,
        'Use valid non-negative px or rem dimension.',
      );
      continue;
    }
    if (bpPxList.some((p) => p.px === px)) {
      add(
        'DUPLICATE_BREAKPOINT',
        'ERROR',
        `responsive.breakpoints.${bp.name}`,
        `Duplicate breakpoint width '${bp.minWidth}' (${px}px) collides with '${bpPxList.find((p) => p.px === px)?.name}'.`,
        'Keep every breakpoint threshold strictly distinct.',
      );
    } else if (bpPxList.length > 0 && px < bpPxList[bpPxList.length - 1]!.px) {
      add(
        'REVERSED_BREAKPOINTS',
        'ERROR',
        `responsive.breakpoints.${bp.name}`,
        `Breakpoint '${bp.name}' (${px}px) is less than preceding breakpoint '${bpPxList[bpPxList.length - 1]!.name}' (${bpPxList[bpPxList.length - 1]!.px}px).`,
        'Sort breakpoints strictly ascending.',
      );
    }
    // Check explicit overlapping range hints like two intervals covering the same px
    if (bpPxList.length > 0 && px === bpPxList[bpPxList.length - 1]!.px) {
      add(
        'OVERLAPPING_RESPONSIVE_RANGE',
        'ERROR',
        `responsive.breakpoints.${bp.name}`,
        `Breakpoint '${bp.name}' shares identical lower bound (${px}px) creating an ambiguous zero-width/overlapping range.`,
        'Assign strictly distinct ascending thresholds.',
      );
    }
    bpPxList.push({ name: bp.name, px });
  }

  const prevContainerPx = new Map<string, number>();
  const seenContainerThresholdNames = new Set<string>();
  for (const c of input.responsive.containers) {
    const key = `${c.containerName}:${c.name}`;
    if (seenContainerThresholdNames.has(key)) {
      add(
        'CONTAINER_CONFLICT',
        'ERROR',
        `responsive.containers.${c.name}`,
        `Duplicate container threshold '${key}'.`,
        'Use unique threshold names per container.',
      );
    }
    seenContainerThresholdNames.add(key);
    const px = parseMinMaxRem(c.minInlineSize);
    if (px === null || px <= 0) {
      add(
        'INVALID_DIMENSION',
        'ERROR',
        `responsive.containers.${c.name}`,
        `Invalid container minInlineSize '${c.minInlineSize}'.`,
        'Use positive px or rem dimension.',
      );
      continue;
    }
    const prev = prevContainerPx.get(c.containerName);
    if (prev !== undefined && px <= prev) {
      add(
        'OVERLAPPING_RESPONSIVE_RANGE',
        'ERROR',
        `responsive.containers.${c.name}`,
        `Container threshold '${c.name}' (${px}px) on '${c.containerName}' is <= previous threshold (${prev}px).`,
        'Order container thresholds strictly ascending per containerName.',
      );
    } else {
      prevContainerPx.set(c.containerName, px);
    }
  }

  for (const fluid of input.responsive.fluidScales) {
    const minPx = parseMinMaxRem(fluid.min);
    const maxPx = parseMinMaxRem(fluid.max);
    if (minPx === null || maxPx === null || minPx <= 0 || maxPx <= 0) {
      add(
        'INVALID_DIMENSION',
        'ERROR',
        fluid.path,
        `Fluid scale '${fluid.path}' requires positive px/rem min and max bounds.`,
        'Provide positive min and max bounds.',
      );
    } else if (minPx > maxPx) {
      add(
        'INVERTED_FLUID_RANGE',
        'ERROR',
        fluid.path,
        `Fluid scale '${fluid.path}' is inverted: min (${fluid.min}) > max (${fluid.max}).`,
        'Ensure min <= max in nominal CSS px.',
      );
    }
  }

  // 6. Container rules checks
  const seenRoles = new Set<string>();
  for (const c of input.containers) {
    if (seenRoles.has(c.role)) {
      add(
        'CONTAINER_CONFLICT',
        'ERROR',
        `containers.${c.role}`,
        `Duplicate container role '${c.role}'.`,
        'Keep one canonical rule per container role.',
      );
    }
    seenRoles.add(c.role);
    const minPx = parseMinMaxRem(c.minInlineSize);
    const maxPx = c.maxInlineSize ? parseMinMaxRem(c.maxInlineSize) : null;
    if (c.minInlineSize !== '0' && (minPx === null || minPx < 0)) {
      add(
        'INVALID_DIMENSION',
        'ERROR',
        `containers.${c.role}`,
        `Invalid minInlineSize '${c.minInlineSize}'.`,
        'Use non-negative px/rem or 0.',
      );
    }
    if (minPx !== null && maxPx !== null && minPx > maxPx) {
      add(
        'CONTAINER_CONFLICT',
        'ERROR',
        `containers.${c.role}`,
        `Container '${c.role}' minInlineSize (${c.minInlineSize}) exceeds maxInlineSize (${c.maxInlineSize}).`,
        'Ensure minInlineSize <= maxInlineSize.',
      );
    }
    if (minPx !== null && minPx > 320 && c.role !== 'full-bleed') {
      add(
        'EXCESSIVE_RIGID_WIDTH',
        'ERROR',
        `containers.${c.role}`,
        `Container '${c.role}' locks minInlineSize '${c.minInlineSize}' > 320px.`,
        'Keep minInlineSize <= 320px (prefer 0).',
      );
    }
    if ((c as { useIndiscriminateOverflowHidden: boolean }).useIndiscriminateOverflowHidden) {
      add(
        'CONTAINER_CONFLICT',
        'ERROR',
        `containers.${c.role}`,
        `Container '${c.role}' enables indiscriminate overflow: hidden.`,
        'Use wrap-break-word, intrinsic-shrink, or local-scroll-2d for 2D tables/code.',
      );
    }
    if (!(c as { rtlLogicalProperties: boolean }).rtlLogicalProperties) {
      add(
        'RTL_ASSUMPTION_VIOLATION',
        'ERROR',
        `containers.${c.role}`,
        `Container '${c.role}' disables RTL logical properties.`,
        'Use logical inline/block properties consistently.',
      );
    }
  }

  // 7. Section rhythm non-negative check
  for (const sr of input.sectionRhythm) {
    if (!Number.isFinite(sr.valuePx) || sr.valuePx < 0) {
      add(
        'NEGATIVE_SPACING',
        'ERROR',
        `sectionRhythm.${sr.context}`,
        `Section rhythm '${sr.context}' has negative/invalid value (${sr.valuePx}px).`,
        'Use non-negative spacing values.',
      );
    }
  }

  // 8. Alignment checks
  for (const al of input.alignmentRules) {
    if (!(al as { usesLogicalProperties: boolean }).usesLogicalProperties) {
      add(
        'RTL_ASSUMPTION_VIOLATION',
        'ERROR',
        `alignmentConventions.${al.context}`,
        `Alignment rule '${al.context}' does not declare logical properties.`,
        'Use logical start/end/center/stretch values.',
      );
    }
    if (al.context === 'numeric' && al.inlineAlign !== 'end') {
      add(
        'ALIGNMENT_VIOLATION',
        'ERROR',
        'alignmentConventions.numeric',
        `Numeric alignment convention expects logical 'end' (got '${al.inlineAlign}') for tabular magnitude comparison (scannability convention, not a WCAG criterion).`,
        'Set numeric inlineAlign to end.',
      );
    }
    if ((al.context === 'content' || al.context === 'typography') && al.inlineAlign === 'center') {
      add(
        input.constraints.prohibitedCenteredBody ? 'EXCLUSION_CONFLICT' : 'ALIGNMENT_VIOLATION',
        'ERROR',
        `alignmentConventions.${al.context}`,
        `Default '${al.context}' alignment must not center body prose indiscriminately (readability convention, not a WCAG criterion).`,
        'Align body copy and headings to logical start; opt into center only for isolated hero moments.',
      );
    }
    if (al.opticalAdjustmentNote && PHYSICAL_DIR_CSS_RE.test(al.opticalAdjustmentNote)) {
      add(
        'RTL_ASSUMPTION_VIOLATION',
        'WARNING',
        `alignmentConventions.${al.context}`,
        `Optical note references physical CSS property.`,
        'Prefer logical inline-start/inline-end descriptions.',
      );
    }
  }

  // 9. Brownfield conflicts
  for (const conflict of input.brownfieldConflicts) {
    add(
      'BROWNFIELD_LAYOUT_CONFLICT',
      'ERROR',
      'brownfieldPreservation',
      conflict,
      'Preserve existing layout tokens or pass allowRedesign: true with explicit authorization.',
    );
  }

  // 10. Upstream Phase 09.1 token validation pass-through
  if (!input.tokenValidation.valid) {
    for (const ti of input.tokenValidation.issues) {
      if (ti.severity === 'ERROR') {
        add(
          'TOKEN_VALIDATION_ERROR',
          'ERROR',
          ti.tokenPath ?? 'tokenIntegration',
          `Token validation error (${ti.code}): ${ti.message}`,
          ti.remediation,
        );
      }
    }
  }

  const errorCount = issues.filter((i) => i.severity === 'ERROR').length;
  const warningCount = issues.filter((i) => i.severity === 'WARNING').length;
  const infoCount = issues.filter((i) => i.severity === 'INFO').length;

  return {
    valid: errorCount === 0,
    errorCount,
    warningCount,
    infoCount,
    issues,
  };
}
