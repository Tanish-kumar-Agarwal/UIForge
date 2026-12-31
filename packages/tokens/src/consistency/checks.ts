import type { ConsistencyCategory, ConsistencyFinding } from '@uiforge/contracts';
import { gamutMapOklchToSrgb, parseColorStrict } from '../color/science.js';
import type { CanonicalDesignSystemGraph } from '../export/canonical-graph.js';
import { parseDurationToMs, sha256 } from '../utils.js';
import type { CssDeclarationRecord } from './css-parser.js';

export interface ApprovedExceptionRule {
  category?: ConsistencyCategory;
  filePattern?: string;
  observedValue: string;
  reason: string;
  approvedBy?: string;
}

export interface ConsistencyCheckContext {
  graph: CanonicalDesignSystemGraph;
  rootFontSizePx: number;
  approvedColorHexSet: Set<string>;
  approvedSpacingPxSet: Set<number>;
  approvedRadiiNormSet: Set<string>;
  approvedFontFamiliesLower: Set<string>;
  approvedFontWeights: Set<number>;
  approvedFontSizesPx: Set<number>;
  approvedLineHeights: Set<number>;
  approvedVarNames: Set<string>;
  semanticColorRecommendations: {
    surface: string[];
    foreground: string[];
    border: string[];
    accent: string[];
  };
  approvedExceptions: ReadonlyArray<ApprovedExceptionRule>;
  brownfieldValuesLower: Set<string>;
}

const COLOR_PROPS = new Set([
  'color',
  'background',
  'background-color',
  'border-color',
  'border-top-color',
  'border-right-color',
  'border-bottom-color',
  'border-left-color',
  'border-inline-start-color',
  'border-inline-end-color',
  'outline-color',
  'fill',
  'stroke',
  'caret-color',
  'text-decoration-color',
]);

const SPACING_PROPS = new Set([
  'margin',
  'margin-top',
  'margin-right',
  'margin-bottom',
  'margin-left',
  'margin-inline',
  'margin-inline-start',
  'margin-inline-end',
  'margin-block',
  'margin-block-start',
  'margin-block-end',
  'padding',
  'padding-top',
  'padding-right',
  'padding-bottom',
  'padding-left',
  'padding-inline',
  'padding-inline-start',
  'padding-inline-end',
  'padding-block',
  'padding-block-start',
  'padding-block-end',
  'gap',
  'row-gap',
  'column-gap',
  'grid-gap',
]);

const RADIUS_PROPS = new Set([
  'border-radius',
  'border-top-left-radius',
  'border-top-right-radius',
  'border-bottom-left-radius',
  'border-bottom-right-radius',
  'border-start-start-radius',
  'border-start-end-radius',
  'border-end-start-radius',
  'border-end-end-radius',
]);

const LEGITIMATE_SPECIAL_RADII = new Set(['0', '0px', '0rem', '50%', '9999px', '999px', '100%']);

const COLOR_FUNC_OR_HEX_RE =
  /#[0-9a-fA-F]{3,8}\b|(?:rgb|rgba|hsl|hsla|oklch|oklab)\([^)]+\)|color\(\s*display-p3\s+[^)]+\)/gi;

function diagId(parts: unknown[]): string {
  return `CND-${sha256(parts).slice(0, 8).toUpperCase()}`;
}

function isApprovedException(
  ctx: ConsistencyCheckContext,
  category: ConsistencyCategory,
  filePath: string,
  observedValue: string,
): ApprovedExceptionRule | undefined {
  const norm = observedValue.trim().toLowerCase();
  return ctx.approvedExceptions.find(
    (ex) =>
      (!ex.category || ex.category === category) &&
      ex.observedValue.trim().toLowerCase() === norm &&
      (!ex.filePattern || filePath.includes(ex.filePattern)),
  );
}

function toDimPxWithRoot(raw: string, rootPx: number): number | null {
  const trimmed = raw.trim().toLowerCase();
  if (trimmed === '0') return 0;
  const m = /^(-?(?:\d+\.?\d*|\.\d+))(px|rem)$/.exec(trimmed);
  if (!m) return null;
  const val = Number.parseFloat(m[1]!);
  if (!Number.isFinite(val)) return null;
  return m[2] === 'rem' ? Number((val * rootPx).toFixed(4)) : Number(val.toFixed(4));
}

function recommendColorToken(prop: string, ctx: ConsistencyCheckContext): string {
  if (prop.includes('background'))
    return ctx.semanticColorRecommendations.surface[0] ?? '--semantic-surface-canvas';
  if (prop.includes('border') || prop.includes('outline'))
    return ctx.semanticColorRecommendations.border[0] ?? '--semantic-border-subtle';
  if (prop === 'color' || prop === 'fill' || prop === 'stroke')
    return ctx.semanticColorRecommendations.foreground[0] ?? '--semantic-foreground-primary';
  return ctx.semanticColorRecommendations.accent[0] ?? '--semantic-surface-canvas';
}

export function buildConsistencyContext(
  graph: CanonicalDesignSystemGraph,
  options: {
    rootFontSizePx?: number;
    approvedExceptions?: ReadonlyArray<ApprovedExceptionRule>;
    brownfieldApprovedValues?: ReadonlyArray<string>;
  } = {},
): ConsistencyCheckContext {
  const rootFontSizePx = options.rootFontSizePx ?? 16;
  const approvedColorHexSet = new Set<string>();
  const approvedSpacingPxSet = new Set<number>([0]);
  const approvedRadiiNormSet = new Set<string>(['0', '0px', '0rem']);
  const approvedFontFamiliesLower = new Set<string>();
  const approvedFontWeights = new Set<number>();
  const approvedFontSizesPx = new Set<number>();
  const approvedLineHeights = new Set<number>();
  const approvedVarNames = new Set<string>();

  const surface: string[] = [];
  const foreground: string[] = [];
  const border: string[] = [];
  const accent: string[] = [];

  for (const e of graph.entries) {
    approvedVarNames.add(e.varName);
    const rv = e.resolvedValue;
    if (e.token.$type === 'color' && typeof rv === 'string') {
      const parsed = parseColorStrict(rv);
      if (parsed) approvedColorHexSet.add(gamutMapOklchToSrgb(parsed.oklch).hex.toLowerCase());
      if (e.token.tier === 'semantic') {
        if (e.token.path.includes('surface')) surface.push(e.varName);
        else if (e.token.path.includes('foreground')) foreground.push(e.varName);
        else if (e.token.path.includes('border')) border.push(e.varName);
        else accent.push(e.varName);
      }
    }
    if (e.token.$type === 'dimension' && typeof rv === 'string') {
      const px = toDimPxWithRoot(rv, rootFontSizePx);
      if (px !== null) {
        if (/space|spacing|gap|gutter|pad|layout/i.test(e.token.path)) {
          approvedSpacingPxSet.add(px);
        }
        if (/radius/i.test(e.token.path)) {
          approvedRadiiNormSet.add(`${px}px`);
        }
        if (/font.*size|typography.*\.size/i.test(e.token.path)) {
          approvedFontSizesPx.add(px);
        }
      }
    }
    if (e.token.$type === 'fontFamily') {
      const list = Array.isArray(rv) ? rv : typeof rv === 'string' ? [rv] : [];
      for (const f of list) {
        if (typeof f === 'string') {
          approvedFontFamiliesLower.add(
            f
              .trim()
              .replace(/^["']|["']$/g, '')
              .toLowerCase(),
          );
        }
      }
    }
    if (e.token.$type === 'fontWeight' && typeof rv === 'number') {
      approvedFontWeights.add(rv);
    }
    if (
      e.token.$type === 'number' &&
      /leading|line-height/i.test(e.token.path) &&
      typeof rv === 'number'
    ) {
      approvedLineHeights.add(Number(rv.toFixed(3)));
    }
  }

  // Pull theme color hexes across all authorized themes only
  for (const t of graph.themes) {
    for (const rv of Object.values(t.overridesResolved)) {
      if (typeof rv === 'string') {
        const parsed = parseColorStrict(rv);
        if (parsed) approvedColorHexSet.add(gamutMapOklchToSrgb(parsed.oklch).hex.toLowerCase());
      }
    }
  }

  if (graph.layoutSystem) {
    for (const s of graph.layoutSystem.spacingScale.steps) {
      approvedSpacingPxSet.add(s.valuePx);
    }
  }
  if (graph.typographySystem) {
    for (const step of graph.typographySystem.typeScale.steps) {
      approvedFontSizesPx.add(Number((step.sizeRem * rootFontSizePx).toFixed(4)));
      approvedFontWeights.add(step.weight);
      approvedLineHeights.add(Number(step.lineHeight.toFixed(3)));
    }
    for (const f of graph.typographySystem.fontSelections) {
      for (const fam of f.familyStack) {
        approvedFontFamiliesLower.add(
          fam
            .trim()
            .replace(/^["']|["']$/g, '')
            .toLowerCase(),
        );
      }
    }
  }

  // Include canonical CSS var names generated for fluid scales and non-DTCG easings
  const fluidScales =
    graph.layoutSystem?.responsiveStrategy.responsiveTokens.fluidScales ??
    graph.baseArchitecture?.categories.responsive.fluidScales ??
    [];
  for (const f of fluidScales) {
    approvedVarNames.add(`--${f.path.replace(/\./g, '-').toLowerCase()}`);
  }
  for (const e of graph.motionSystem?.easingRoles ?? []) {
    approvedVarNames.add(`--motion-easing-${e.role.toLowerCase()}`);
  }

  return {
    graph,
    rootFontSizePx,
    approvedColorHexSet,
    approvedSpacingPxSet,
    approvedRadiiNormSet,
    approvedFontFamiliesLower,
    approvedFontWeights,
    approvedFontSizesPx,
    approvedLineHeights,
    approvedVarNames,
    semanticColorRecommendations: { surface, foreground, border, accent },
    approvedExceptions: options.approvedExceptions ?? [],
    brownfieldValuesLower: new Set(
      (options.brownfieldApprovedValues ?? []).map((v) => v.trim().toLowerCase()),
    ),
  };
}

/**
 * PH09.7-03: Detects duplicate raw primitive foundations while explicitly preserving
 * distinct semantic roles that legitimately share the same resolved value.
 */
export function detectDuplicatePrimitives(
  graph: CanonicalDesignSystemGraph,
  rootFontSizePx = 16,
): ConsistencyFinding[] {
  const findings: ConsistencyFinding[] = [];
  const buckets = new Map<string, string[]>();

  for (const e of graph.entries) {
    if (e.token.tier !== 'primitive') continue;
    const rv = e.resolvedValue;
    let key: string | null = null;
    if (e.token.$type === 'color' && typeof rv === 'string') {
      const p = parseColorStrict(rv);
      if (p) {
        const hex = gamutMapOklchToSrgb(p.oklch).hex.toLowerCase();
        key = `color:${hex}:${p.alpha < 1 ? p.alpha.toFixed(3) : '1'}`;
      }
    } else if (e.token.$type === 'dimension' && typeof rv === 'string') {
      const px = toDimPxWithRoot(rv, rootFontSizePx);
      if (px !== null) key = `dim:${px}px`;
    } else if (e.token.$type === 'duration' && typeof rv === 'string') {
      const ms = parseDurationToMs(rv);
      if (ms !== null) key = `dur:${ms}ms`;
    }
    if (!key) continue;
    const list = buckets.get(key) ?? [];
    list.push(e.token.path);
    buckets.set(key, list);
  }

  for (const [normKey, paths] of buckets.entries()) {
    if (paths.length <= 1) continue;
    findings.push({
      diagnosticId: diagId(['duplicate-token-value', normKey, ...paths]),
      category: 'duplicate-token-value',
      severity: 'WARNING',
      status: 'CONFIRMED_VIOLATION',
      filePath: 'canonical-token-graph',
      line: 1,
      column: 1,
      observedValue: `${normKey} duplicated across [${paths.join(', ')}]`,
      expectedTokenOrRule: paths[0]!,
      explanation: `Multiple primitive tokens normalize to the exact same raw value '${normKey}'. Semantic tokens sharing a resolved value are intentionally NOT flagged.`,
      evidence: `Normalized primitive key '${normKey}' appears ${paths.length} times.`,
      confidence: 'HIGH',
      remediation: `Consolidate redundant primitives to '${paths[0]}' and keep distinct semantic aliases pointing at that single foundation.`,
      safeAutoFix: false,
    });
  }

  return findings;
}

/**
 * Evaluates a single parsed declaration against PH09.7-01, 02, 04, 05, 06, 07, and motion guards.
 */
export function evaluateDeclaration(
  decl: CssDeclarationRecord,
  ctx: ConsistencyCheckContext,
): ConsistencyFinding[] {
  const out: ConsistencyFinding[] = [];
  const themeCtx =
    decl.atRules.find((r) => /prefers-color-scheme|dark:/i.test(r)) ??
    /\[data-theme=["']([^"']+)["']\]/i.exec(decl.selector)?.[1] ??
    undefined;
  const respCtx = decl.atRules.find((r) => /@media|@container/i.test(r));

  // Skip declarations authored inside the canonical token definition block? Caller filters exported tokens.css.
  if (decl.isDynamic) {
    out.push({
      diagnosticId: diagId(['unresolved', decl.filePath, decl.line, decl.property, decl.value]),
      category: 'unresolved-analysis',
      severity: 'INFO',
      status: 'AMBIGUOUS_DYNAMIC',
      filePath: decl.filePath,
      line: decl.line,
      column: decl.column,
      observedValue: `${decl.property}: ${decl.value}`,
      ...(themeCtx ? { themeContext: themeCtx } : {}),
      ...(respCtx ? { responsiveContext: respCtx } : {}),
      explanation: 'Dynamic CSS/JS expression cannot be statically verified against design tokens.',
      evidence: `Source expression '${decl.value}' depends on runtime context.`,
      confidence: 'LOW',
      remediation:
        'Inspect computed style in a real browser or bind directly to approved CSS custom properties.',
      safeAutoFix: false,
      limitation: 'Static analysis only; runtime value not proven compliant.',
    });
    return out;
  }

  const push = (
    category: ConsistencyCategory,
    severity: 'ERROR' | 'WARNING' | 'INFO',
    status: ConsistencyFinding['status'],
    expected: string | undefined,
    explanation: string,
    remediation: string,
    safeAutoFix = false,
    observedOverride?: string,
    exceptionMatchValue?: string,
  ): void => {
    const observed = observedOverride ?? `${decl.property}: ${decl.value}`;
    const ex = isApprovedException(
      ctx,
      category,
      decl.filePath,
      exceptionMatchValue ?? observedOverride ?? decl.value,
    );
    out.push({
      diagnosticId: diagId([category, decl.filePath, decl.line, decl.property, observed]),
      category,
      severity: ex ? 'INFO' : severity,
      status: ex ? 'APPROVED_EXCEPTION' : status,
      filePath: decl.filePath,
      line: decl.line,
      column: decl.column,
      observedValue: observed,
      ...(expected ? { expectedTokenOrRule: expected } : {}),
      semanticRole: decl.property,
      ...(themeCtx ? { themeContext: themeCtx } : {}),
      ...(respCtx ? { responsiveContext: respCtx } : {}),
      explanation: ex ? `Approved exception (${ex.reason}): ${explanation}` : explanation,
      evidence: `${decl.sourceKind} declaration at ${decl.filePath}:${decl.line}:${decl.column} in selector '${decl.selector}'.`,
      confidence: 'HIGH',
      remediation: ex ? 'No action required while exception approval remains active.' : remediation,
      safeAutoFix: ex ? false : safeAutoFix,
    });
  };

  // --- PH09.7-06: Prohibited theme selectors & hardcoded theme mismatches ---
  for (const mode of ctx.graph.prohibitedThemeModes) {
    const lower = mode.toLowerCase();
    const hitsAttr = new RegExp(`\\[data-theme=["'][^"']*${lower}[^"']*["']\\]`, 'i').test(
      decl.selector,
    );
    const hitsClass = decl.selector.toLowerCase().includes(`.${lower}`);
    const hitsMedia = decl.atRules.some((r) =>
      new RegExp(`prefers-color-scheme\\s*:\\s*${lower}\\b`, 'i').test(r),
    );
    if (hitsAttr || hitsClass || hitsMedia) {
      push(
        'theme-mismatch',
        'ERROR',
        'CONFIRMED_VIOLATION',
        `Prohibited theme mode '${mode}'`,
        `Selector/rule activates prohibited '${mode}' theme polarity.`,
        `Remove '${mode}' theme rule to comply with explicit DDR/spec theme prohibition.`,
      );
    }
  }

  // --- PH09.7-07: Component token overrides & motion/target-size bypasses ---
  if (decl.property.startsWith('--')) {
    const isApprovedVar = ctx.approvedVarNames.has(decl.property);
    if (
      isApprovedVar &&
      ![':root', 'html'].includes(decl.selector.trim()) &&
      !/^\[data-theme=/i.test(decl.selector.trim())
    ) {
      push(
        'component-token-override',
        decl.isImportant ? 'ERROR' : 'WARNING',
        'CONFIRMED_VIOLATION',
        decl.property,
        `Scoped override of approved design-system token '${decl.property}'${decl.isImportant ? ' with !important' : ''} inside '${decl.selector}'.`,
        'Use an approved component variant token or update the canonical design system decision.',
      );
    }
    if (decl.property === '--semantic-layout-target-min') {
      const px = toDimPxWithRoot(decl.value, ctx.rootFontSizePx);
      if (px !== null && px < 24) {
        push(
          'component-token-override',
          'ERROR',
          'CONFIRMED_VIOLATION',
          '>= 24px (WCAG 2.2 SC 2.5.8)',
          `Override shrinks minimum interactive target size to ${px}px (< 24px AA floor).`,
          'Restore target minimum >= 24px (44px recommended for coarse touch).',
        );
      }
    }
  }

  // Motion violations (transition: all & zero-motion bypass!)
  if (decl.property === 'transition' && /\ball\b/i.test(decl.value)) {
    push(
      'motion-violation',
      'ERROR',
      'CONFIRMED_VIOLATION',
      'Targeted properties only (e.g., opacity, transform)',
      "Blanket 'transition: all' animates unintended layout, focus, and color properties.",
      'Enumerate explicit targeted transition properties referencing approved motion tokens.',
    );
  }
  if (
    ctx.graph.zeroMotionEnforced &&
    (decl.property === 'transition-duration' ||
      decl.property === 'animation-duration' ||
      decl.property === 'transition-delay' ||
      decl.property === 'transition')
  ) {
    const durMatch = /([0-9.]+)(ms|s)\b/i.exec(decl.value);
    if (durMatch) {
      const ms = parseDurationToMs(durMatch[0]);
      if (ms !== null && ms > 0) {
        push(
          'motion-violation',
          'ERROR',
          'CONFIRMED_VIOLATION',
          '0ms (explicit zero-motion prohibition)',
          `Non-zero duration '${durMatch[0]}' violates explicit zero-motion policy.`,
          'Set duration/delay to 0ms or remove transition/animation.',
        );
      }
    }
  }

  // Check var() references against approved canonical token set
  for (const vm of decl.value.matchAll(/var\(\s*(--[a-zA-Z0-9_-]+)/g)) {
    const refName = vm[1]!;
    if (!ctx.approvedVarNames.has(refName)) {
      push(
        'component-token-override',
        'WARNING',
        'UNRESOLVED',
        'Approved UIForge CSS custom property',
        `References custom property '${refName}' not declared in the canonical token graph.`,
        'Verify token name or map this brownfield custom property into the approved token inventory.',
      );
    }
  }

  // Skip literal checks when declaration purely consumes approved var()
  const pureVar = /^var\(\s*--[a-zA-Z0-9_-]+(?:\s*,[^)]+)?\)$/.test(decl.value.trim());
  if (pureVar) return out;

  // --- PH09.7-01: Unapproved Color Detection ---
  if (COLOR_PROPS.has(decl.property)) {
    const colorMatches = decl.value.match(COLOR_FUNC_OR_HEX_RE) ?? [];
    for (const rawCol of colorMatches) {
      if (ctx.brownfieldValuesLower.has(rawCol.toLowerCase())) continue;
      const parsed = parseColorStrict(rawCol);
      if (!parsed) {
        push(
          'unresolved-analysis',
          'INFO',
          'UNRESOLVED',
          undefined,
          `Color literal '${rawCol}' could not be normalized deterministically.`,
          'Replace with an approved CSS custom property or standard sRGB/OKLCH literal.',
        );
        continue;
      }
      const hex = gamutMapOklchToSrgb(parsed.oklch).hex.toLowerCase();
      const recommended = recommendColorToken(decl.property, ctx);
      const isTranslucent = parsed.alpha < 1;
      const isOutOfSrgb = !parsed.inSrgbGamut;
      if (!isTranslucent && !isOutOfSrgb && ctx.approvedColorHexSet.has(hex)) {
        push(
          'unapproved-color',
          'INFO',
          'CONFIRMED_VIOLATION',
          `var(${recommended})`,
          `Color literal '${rawCol}' matches an approved palette hex (${hex}), but bypasses the semantic token reference.`,
          `Prefer 'var(${recommended})' so theme switching remains intact.`,
          true,
          `${decl.property}: ${rawCol}`,
          rawCol,
        );
      } else {
        const note = isTranslucent
          ? `Translucent color '${rawCol}' (alpha=${parsed.alpha}) cannot be auto-replaced with opaque token '${recommended}'.`
          : isOutOfSrgb
            ? `Wide-gamut out-of-sRGB color '${rawCol}' (sRGB fallback ${hex}) must not be treated as equivalent to an approved sRGB token.`
            : `Unapproved hardcoded color '${rawCol}' (normalized ${hex}) is outside the approved design system palette.`;
        push(
          'unapproved-color',
          'ERROR',
          'CONFIRMED_VIOLATION',
          `var(${recommended})`,
          note,
          `Replace with semantic role token 'var(${recommended})' or obtain explicit design approval.`,
          false,
          `${decl.property}: ${rawCol}`,
          rawCol,
        );
      }
    }
  }

  // --- PH09.7-02: Inconsistent Spacing Detection ---
  if (SPACING_PROPS.has(decl.property)) {
    const parts = decl.value
      .split(/\s+/)
      .filter((p) => p && !/^var\(/.test(p) && p !== 'auto' && p !== 'inherit');
    for (const part of parts) {
      if (/%$|em$|vw$|vh$|cqi$|ch$/i.test(part)) continue; // context-dependent unit — never guess px!
      if (/^clamp\(/i.test(part)) continue;
      const px = toDimPxWithRoot(part, ctx.rootFontSizePx);
      if (px === null) continue;
      if (ctx.brownfieldValuesLower.has(part.toLowerCase())) continue;
      if (!ctx.approvedSpacingPxSet.has(px)) {
        push(
          'inconsistent-spacing',
          'ERROR',
          'CONFIRMED_VIOLATION',
          'Approved primitive.space.* / semantic.space.* token',
          `Spacing value '${part}' (${px}px at ${ctx.rootFontSizePx}px root) does not match any approved spacing step.`,
          'Replace with the nearest intentional semantic spacing token (e.g., var(--semantic-space-stack-md)).',
        );
      }
    }
  }

  // --- PH09.7-04: Typography Drift Detection ---
  if (decl.property === 'font-size') {
    const px = toDimPxWithRoot(decl.value, ctx.rootFontSizePx);
    if (px !== null && ctx.approvedFontSizesPx.size > 0 && !ctx.approvedFontSizesPx.has(px)) {
      push(
        'typography-drift',
        'ERROR',
        'CONFIRMED_VIOLATION',
        'Approved Phase 09.2 type-scale step token',
        `Font size '${decl.value}' (${px}px nominal) is outside the approved typography scale.`,
        'Use a semantic typography role token (e.g., var(--semantic-typography-body-size)).',
      );
    }
  } else if (decl.property === 'font-weight') {
    const num = /^\d+$/.test(decl.value.trim()) ? Number.parseInt(decl.value.trim(), 10) : null;
    if (num !== null && ctx.approvedFontWeights.size > 0 && !ctx.approvedFontWeights.has(num)) {
      push(
        'typography-drift',
        'ERROR',
        'CONFIRMED_VIOLATION',
        `Approved weights: [${[...ctx.approvedFontWeights].sort((a, b) => a - b).join(', ')}]`,
        `Font weight '${num}' is not supported/approved in the active typography system (synthetic faux-bold risk).`,
        'Use an approved supported font weight.',
      );
    }
  } else if (decl.property === 'font-family') {
    const firstFam = decl.value
      .split(',')[0]
      ?.trim()
      .replace(/^["']|["']$/g, '')
      .toLowerCase();
    if (
      firstFam &&
      firstFam !== 'inherit' &&
      ctx.approvedFontFamiliesLower.size > 0 &&
      !ctx.approvedFontFamiliesLower.has(firstFam) &&
      !ctx.brownfieldValuesLower.has(firstFam)
    ) {
      push(
        'typography-drift',
        'ERROR',
        'CONFIRMED_VIOLATION',
        'Approved Phase 09.2 font family stack',
        `Primary font family '${firstFam}' is not in the approved typography catalogue/selection.`,
        'Reference the approved semantic font family custom property.',
      );
    }
  } else if (decl.property === 'line-height') {
    const lh = /^\d+(?:\.\d+)?$/.test(decl.value.trim())
      ? Number.parseFloat(decl.value.trim())
      : null;
    if (
      lh !== null &&
      ctx.approvedLineHeights.size > 0 &&
      !ctx.approvedLineHeights.has(Number(lh.toFixed(3)))
    ) {
      push(
        'typography-drift',
        'WARNING',
        'CONFIRMED_VIOLATION',
        'Approved Phase 09.2 line-height token',
        `Line-height multiplier '${lh}' drifts from approved typography leading tokens.`,
        'Bind line-height to the matching role leading token.',
      );
    }
  }

  // --- PH09.7-05: Radius Inconsistency Detection ---
  if (RADIUS_PROPS.has(decl.property)) {
    const parts = decl.value.split(/\s+/).filter((p) => p && !/^var\(/.test(p) && p !== '/');
    const isStructuralContainer =
      /\b(?:table|data-table|card|panel|dialog|modal|drawer|section|code|pre|article|sheet|popover)\b/i.test(
        decl.selector,
      );
    for (const part of parts) {
      const lower = part.toLowerCase();
      if (lower === '0' || lower === '0px' || lower === '0rem') continue;
      if (LEGITIMATE_SPECIAL_RADII.has(lower)) {
        if (isStructuralContainer) {
          push(
            'radius-inconsistency',
            'WARNING',
            'CONFIRMED_VIOLATION',
            'Approved structural radius token (not blind 50%/9999px)',
            `Special circle/pill radius '${part}' applied to structural container selector '${decl.selector}'.`,
            'Reserve 50% / 9999px for avatars, pills, badges, dots, chips, or circular controls.',
            false,
            `${decl.property}: ${part}`,
          );
        }
        continue;
      }
      if (ctx.brownfieldValuesLower.has(lower)) continue;
      const px = toDimPxWithRoot(part, ctx.rootFontSizePx);
      if (px === null) continue;
      if (ctx.approvedRadiiNormSet.size <= 3 || !ctx.approvedRadiiNormSet.has(`${px}px`)) {
        // When system has no explicit radii tokens, still flag arbitrary unusual radii
        if (ctx.approvedRadiiNormSet.size <= 3 && [0, 2, 4, 6, 8, 12, 16, 24].includes(px))
          continue;
        push(
          'radius-inconsistency',
          'ERROR',
          'CONFIRMED_VIOLATION',
          'Approved primitive/semantic radius token',
          `Border radius '${part}' (${px}px) is not an approved system geometry value (0, circle 50%, and pill 9999px are allowed exceptions).`,
          'Replace with an approved radius token preserving visual direction geometry.',
        );
      }
    }
  }

  return out;
}
