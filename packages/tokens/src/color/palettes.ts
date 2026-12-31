import type {
  AccessibleRoleAlternative,
  BorderRoleEntry,
  BrandPaletteEntry,
  ColorContrastMatrixEntry,
  ColorRamp,
  ColorRampStepNumber,
  ColorSourceKind,
  ColorThemeVariant,
  DesignDecisionRecord,
  FocusIndicatorRole,
  ForegroundRoleEntry,
  NeutralPalette,
  ProductSpecification,
  SemanticColorFamily,
  SemanticFamilyStateSet,
  SurfaceRoleEntry,
  TypographySystem,
} from '@uiforge/contracts';
import {
  computeExactContrastRatio,
  findAccessibleColorForBg,
  floorContrastRatio2,
  gamutMapOklchToSrgb,
  generateOklchRamp,
  meetsContrastThreshold,
  normalizeHue,
  parseColorStrict,
  pickBestInkOnSurface,
  round4,
  toColorRepresentation,
} from './science.js';

export interface UserBrandColorInput {
  role: 'primary' | 'secondary' | 'accent' | string;
  color: string;
  mandatory?: boolean;
  /** Optional explicit locked foreground text color to pair on solid fill (triggers conflict if inaccessible). */
  lockedOnColor?: string;
  userApproved?: boolean;
}

export interface ColorGenerationOverrides {
  brandColors?: ReadonlyArray<UserBrandColorInput>;
  /** Requested theme mode (never overrides DDR/spec prohibitions). */
  requestedThemeMode?: 'LIGHT' | 'DARK' | 'DUAL' | 'SYSTEM' | 'UNRESOLVED';
  /** Enhanced contrast policy target (AAA 7:1 normal / 4.5:1 large text). */
  contrastTarget?: 'AA' | 'AAA';
  /** Optional custom surface pairs to evaluate translucency honestly. */
  customTranslucentSurface?: {
    role: string;
    color: string;
    compositingBackground?: string;
  };
  /** Emit wide-gamut Display P3 metadata alongside sRGB fallbacks. */
  wideGamutMode?: 'srgb-only' | 'oklch-with-srgb-fallback' | 'display-p3-optional';
  /** Explicit flag indicating categorical data-visualization colors are needed. */
  categoricalDataVizRequired?: boolean;
  /** Explicit high-contrast variant request (only when polarity is permitted). */
  includeHighContrastVariant?: boolean;
  /** Explicit authorization to treat user override as replacing brownfield colors. */
  allowRedesign?: boolean;
  /** Optional explicit brand/product color keyword cue (e.g. 'botanical', 'maritime', 'terracotta'). */
  brandColorHint?: string;
  /** Optional forced monochrome palette. */
  monochrome?: boolean;
}

export interface ExtractedColorConstraints {
  productCategory: string;
  primaryDirection: string;
  secondaryDirection?: string;
  corpus: string;
  excludedHueBands: Array<{ label: string; minDeg: number; maxDeg: number }>;
  avoidNeon: boolean;
  avoidPureBlack: boolean;
  prohibitedThemeModes: Array<'LIGHT' | 'DARK'>;
  requestedMode: 'LIGHT' | 'DARK' | 'DUAL' | 'SYSTEM' | 'UNRESOLVED';
  contrastTarget: 'AA' | 'AAA';
  categoricalRequired: boolean;
  contradictions: string[];
  brandKeywords: string[];
}

const HUE_EXCLUSION_BANDS: ReadonlyArray<{
  label: string;
  pattern: RegExp;
  minDeg: number;
  maxDeg: number;
}> = [
  { label: 'red', pattern: /\b(?:red|crimson|scarlet)\b/, minDeg: 0, maxDeg: 40 },
  { label: 'orange', pattern: /\b(?:orange|amber|tangerine)\b/, minDeg: 40, maxDeg: 85 },
  { label: 'yellow', pattern: /\b(?:yellow|gold|mustard)\b/, minDeg: 85, maxDeg: 118 },
  { label: 'green', pattern: /\b(?:green|emerald|lime)\b/, minDeg: 120, maxDeg: 170 },
  { label: 'teal', pattern: /\b(?:teal|cyan|aqua|turquoise)\b/, minDeg: 170, maxDeg: 215 },
  { label: 'blue', pattern: /\b(?:blue|navy|cobalt|azure|indigo)\b/, minDeg: 215, maxDeg: 280 },
  { label: 'purple', pattern: /\b(?:purple|violet|lavender|magenta)\b/, minDeg: 280, maxDeg: 332 },
  { label: 'pink', pattern: /\b(?:pink|rose|fuchsia)\b/, minDeg: 332, maxDeg: 360 },
];

const NEGATION_COLOR_RE =
  /\b(?:no|never|avoid|exclude|forbid|prohibit|ban|without|do\s+not\s+use|don'?t\s+use)\s+(?:any\s+|bright\s+|harsh\s+|neon\s+)?(red|crimson|scarlet|orange|amber|tangerine|yellow|gold|mustard|green|emerald|lime|teal|cyan|aqua|turquoise|blue|navy|cobalt|azure|indigo|purple|violet|lavender|magenta|pink|rose|fuchsia)\b/gi;

export function hueDistanceDeg(a: number, b: number): number {
  const d = Math.abs(normalizeHue(a) - normalizeHue(b));
  return Math.min(d, 360 - d);
}

export function isHueInExcludedBand(
  hue: number,
  bands: ReadonlyArray<{ label: string; minDeg: number; maxDeg: number }>,
): { label: string; minDeg: number; maxDeg: number } | null {
  const h = normalizeHue(hue);
  for (const b of bands) {
    if (h >= b.minDeg && h <= b.maxDeg) return b;
  }
  return null;
}

function shiftHueOutOfExclusions(
  hue: number,
  bands: ReadonlyArray<{ label: string; minDeg: number; maxDeg: number }>,
): number {
  const h = normalizeHue(hue);
  if (!isHueInExcludedBand(h, bands)) return h;
  const candidateOffsets = [45, -45, 90, -90, 135, -135, 180];
  for (const off of candidateOffsets) {
    const cand = normalizeHue(h + off);
    if (!isHueInExcludedBand(cand, bands)) return cand;
  }
  return h;
}

function collectCorpus(
  decision: DesignDecisionRecord,
  spec?: ProductSpecification,
  hint?: string,
): string {
  const parts: string[] = [...decision.constraintsAndAssumptions.preservedExclusions];
  if (hint) parts.push(hint);
  if (spec) {
    parts.push(
      spec.productContext.name,
      spec.productContext.originalUserIntent,
      spec.productContext.summary,
    );
    for (const bp of spec.visualConstraints.brandPersonality) {
      parts.push(bp.attribute, ...bp.designIntentions);
    }
    for (const v of spec.visualConstraints.items) parts.push(v.statement);
    for (const n of spec.nonFunctionalRequirements.items) parts.push(n.statement);
    for (const t of spec.technicalConstraints.constraints) parts.push(t.statement);
  }
  return parts.join('\n').toLowerCase();
}

export function extractColorConstraints(params: {
  decision: DesignDecisionRecord;
  spec?: ProductSpecification;
  prohibitedThemeModes: ReadonlyArray<'LIGHT' | 'DARK'>;
  overrides: ColorGenerationOverrides;
}): ExtractedColorConstraints {
  const { decision, spec, prohibitedThemeModes, overrides } = params;
  const corpus = collectCorpus(decision, spec, overrides.brandColorHint);
  const contradictions: string[] = [];

  const excludedHueBands: Array<{ label: string; minDeg: number; maxDeg: number }> = [];
  const seenLabels = new Set<string>();
  for (const match of corpus.matchAll(NEGATION_COLOR_RE)) {
    const word = match[1]!.toLowerCase();
    const band = HUE_EXCLUSION_BANDS.find((b) => b.pattern.test(word));
    if (band && !seenLabels.has(band.label)) {
      seenLabels.add(band.label);
      excludedHueBands.push({ label: band.label, minDeg: band.minDeg, maxDeg: band.maxDeg });
    }
  }

  const avoidNeon = /\b(?:no|never|avoid|without)\s+(?:any\s+)?neon\b/.test(corpus);
  const avoidPureBlack = /\b(?:no|never|avoid|without)\s+pure\s+black\b/.test(corpus);

  const rawSpecMode = spec?.visualConstraints.themeMode ?? 'UNRESOLVED';
  const requestedMode: 'LIGHT' | 'DARK' | 'DUAL' | 'SYSTEM' | 'UNRESOLVED' =
    overrides.requestedThemeMode ?? rawSpecMode;

  const prohibited = [...prohibitedThemeModes];
  if (prohibited.includes('LIGHT') && prohibited.includes('DARK')) {
    contradictions.push(
      'Both LIGHT and DARK themes are simultaneously prohibited; no valid theme can be generated.',
    );
  }
  if (requestedMode === 'DARK' && prohibited.includes('DARK')) {
    contradictions.push(
      'Requested theme mode DARK contradicts explicit prohibition against dark mode.',
    );
  }
  if (requestedMode === 'LIGHT' && prohibited.includes('LIGHT')) {
    contradictions.push(
      'Requested theme mode LIGHT contradicts explicit prohibition against light mode.',
    );
  }

  const aaaRequested =
    overrides.contrastTarget === 'AAA' ||
    /\b(?:wcag\s*aaa|enhanced\s+contrast|7:1\s+contrast)\b/.test(corpus);

  const categoricalRequired = Boolean(
    overrides.categoricalDataVizRequired ||
    /\b(?:chart|charts|graph|data\s+visuali[sz]ation|categorical\s+palette|series\s+color)\b/.test(
      corpus,
    ),
  );

  const brandKeywords: string[] = [];
  for (const kw of [
    'botanical',
    'organic',
    'forest',
    'nature',
    'skincare',
    'wellness',
    'terracotta',
    'warm',
    'heritage',
    'journal',
    'maritime',
    'ocean',
    'coastal',
    'aviation',
    'energy',
    'solar',
    'espresso',
    'coffee',
    'atelier',
    'jewelry',
    'clinical',
    'laboratory',
    'editorial',
    'archive',
    'robotics',
    'telemetry',
    'education',
    'kids',
    'creative',
    'plum',
    'burgundy',
    'olive',
    'ochre',
    'vermilion',
    'cobalt',
    'sage',
    'indigo',
    'teal',
  ]) {
    if (new RegExp(`\\b${kw}\\b`).test(corpus)) brandKeywords.push(kw);
  }

  return {
    productCategory: spec?.productContext.primaryCategory ?? 'unknown',
    primaryDirection: decision.selectedDirectionIds[0] ?? 'VDIR-SWISS',
    secondaryDirection: decision.selectedDirectionIds[1],
    corpus,
    excludedHueBands,
    avoidNeon,
    avoidPureBlack,
    prohibitedThemeModes: prohibited,
    requestedMode,
    contrastTarget: aaaRequested ? 'AAA' : 'AA',
    categoricalRequired,
    contradictions,
    brandKeywords,
  };
}

function resolveSurfaceStrategy(direction: string): {
  kind: 'flat' | 'editorial' | 'layered' | 'high-density' | 'restrained';
  rationale: string;
  cardElevationDefault: boolean;
} {
  switch (direction) {
    case 'VDIR-EDITORIAL':
      return {
        kind: 'editorial',
        rationale:
          'Long-form editorial prioritizes calm continuous reading ground with hairline separators rather than repetitive card boxes.',
        cardElevationDefault: false,
      };
    case 'VDIR-MINIMALIST':
    case 'VDIR-SWISS':
      return {
        kind: 'restrained',
        rationale:
          'Restrained spatial hierarchy uses negative space, alignment, and minimal tonal stepping instead of heavy elevation.',
        cardElevationDefault: false,
      };
    case 'VDIR-BRUTALIST':
    case 'VDIR-INDUSTRIAL':
      return {
        kind: 'flat',
        rationale:
          'Flat structural planes bounded by crisp, high-contrast borders communicate state clearly without decorative drop shadows.',
        cardElevationDefault: false,
      };
    case 'VDIR-DATA-DENSE':
    case 'VDIR-TECHNICAL':
      return {
        kind: 'high-density',
        rationale:
          'High-density analytical surfaces separate panes via subtle tonal steps and clean divider rules to maximize scan efficiency.',
        cardElevationDefault: false,
      };
    default:
      return {
        kind: 'layered',
        rationale:
          'Progressive tonal elevation distinguishes canvas, interactive containers, and overlays without gratuitous shadow clutter.',
        cardElevationDefault: true,
      };
  }
}

interface DirectionHueSeed {
  primaryHue: number;
  primaryChroma: number;
  secondaryHue?: number;
  secondaryChroma?: number;
  neutralTemp: NeutralPalette['temperature'];
  neutralHue: number;
  neutralChroma: number;
  rationale: string;
}

/**
 * Context-aware hue selection avoiding rigid stereotypes (e.g. healthcare != always blue,
 * luxury != always black & gold). Shifts deterministically from keywords, category,
 * visual direction, hybrid direction, and explicit exclusions.
 */
function pickDirectionHueSeed(c: ExtractedColorConstraints): DirectionHueSeed {
  const kws = new Set(c.brandKeywords);
  const kwHintHue = (): { h: number; c: number; label: string } | null => {
    if (kws.has('terracotta') || kws.has('vermilion') || kws.has('ochre'))
      return { h: 36, c: 0.145, label: 'warm terracotta/vermilion' };
    if (kws.has('espresso') || kws.has('coffee'))
      return { h: 58, c: 0.1, label: 'warm espresso/bronze' };
    if (kws.has('botanical') || kws.has('organic') || kws.has('forest') || kws.has('sage'))
      return { h: 152, c: 0.115, label: 'botanical forest/sage' };
    if (kws.has('plum') || kws.has('burgundy') || kws.has('atelier') || kws.has('jewelry'))
      return { h: 12, c: 0.125, label: 'deep oxblood/plum' };
    if (kws.has('maritime') || kws.has('ocean') || kws.has('coastal') || kws.has('teal'))
      return { h: 196, c: 0.12, label: 'coastal deep teal' };
    if (kws.has('solar') || kws.has('energy'))
      return { h: 68, c: 0.14, label: 'warm mineral ochre' };
    if (kws.has('cobalt') || kws.has('aviation') || kws.has('laboratory'))
      return { h: 256, c: 0.155, label: 'precision cobalt' };
    if (kws.has('indigo') || kws.has('archive'))
      return { h: 272, c: 0.135, label: 'deep archival indigo' };
    return null;
  };

  let seed: DirectionHueSeed;
  switch (c.primaryDirection) {
    case 'VDIR-EDITORIAL':
      seed = {
        primaryHue: 342,
        primaryChroma: 0.115,
        neutralTemp: 'warm',
        neutralHue: 70,
        neutralChroma: 0.011,
        rationale:
          'Editorial publication pairs restrained warm paper neutrals with a deep archival claret accent kept distinct from destructive error red.',
      };
      break;
    case 'VDIR-MINIMALIST':
      seed = {
        primaryHue: 245,
        primaryChroma: 0.08,
        neutralTemp: 'achromatic',
        neutralHue: 250,
        neutralChroma: 0.004,
        rationale:
          'Minimalist direction uses near-achromatic neutrals and a single subdued slate-blue accent to keep visual tension minimal.',
      };
      break;
    case 'VDIR-SWISS':
      seed = {
        primaryHue: 248,
        primaryChroma: 0.145,
        neutralTemp: 'achromatic',
        neutralHue: 255,
        neutralChroma: 0.003,
        rationale:
          'Swiss-inspired discipline pairs crisp near-achromatic grounds with a single purposeful primary accent without unnecessary secondary hues.',
      };
      break;
    case 'VDIR-BRUTALIST':
      seed = {
        primaryHue: 264,
        primaryChroma: 0.19,
        secondaryHue: 148,
        secondaryChroma: 0.16,
        neutralTemp: 'achromatic',
        neutralHue: 250,
        neutralChroma: 0.002,
        rationale:
          'Brutalist direction favors stark neutral planes, unmistakable boundaries, and crisp high-chroma cobalt/emerald accents without muddy darkened yellows.',
      };
      break;
    case 'VDIR-LUXURY':
      seed = {
        primaryHue: 156,
        primaryChroma: 0.075,
        neutralTemp: 'warm',
        neutralHue: 68,
        neutralChroma: 0.012,
        rationale:
          'Luxury avoids black-and-gold clichés, pairing restrained low-chroma deep botanical green with warm alabaster/espresso neutrals.',
      };
      break;
    case 'VDIR-TECHNICAL':
      seed = {
        primaryHue: 250,
        primaryChroma: 0.145,
        neutralTemp: 'cool',
        neutralHue: 252,
        neutralChroma: 0.013,
        rationale:
          'Technical documentation emphasizes cool slate surfaces, crisp syntax/semantic separation, and controlled cobalt focus.',
      };
      break;
    case 'VDIR-DATA-DENSE':
      seed = {
        primaryHue: 224,
        primaryChroma: 0.135,
        neutralTemp: 'cool',
        neutralHue: 255,
        neutralChroma: 0.01,
        rationale:
          'Data-dense dashboards keep neutral surfaces quiet and reserve red/green strictly for status/financial deltas.',
      };
      break;
    case 'VDIR-INDUSTRIAL':
      seed = {
        primaryHue: 238,
        primaryChroma: 0.115,
        secondaryHue: 62,
        secondaryChroma: 0.145,
        neutralTemp: 'cool',
        neutralHue: 245,
        neutralChroma: 0.009,
        rationale:
          'Industrial controls combine rugged slate neutrals with clear operational steel-blue and high-visibility amber cues (never hijacking destructive red).',
      };
      break;
    case 'VDIR-PLAYFUL':
      seed = {
        primaryHue: 186,
        primaryChroma: 0.145,
        secondaryHue: 342,
        secondaryChroma: 0.135,
        neutralTemp: 'brand-tinted',
        neutralHue: 186,
        neutralChroma: 0.012,
        rationale:
          'Playful educational UI balances expressive complementary teal and berry accents with calm readable neutral text surfaces.',
      };
      break;
    case 'VDIR-EXPERIMENTAL':
      seed = {
        primaryHue: 294,
        primaryChroma: 0.175,
        secondaryHue: 148,
        secondaryChroma: 0.15,
        neutralTemp: 'brand-tinted',
        neutralHue: 290,
        neutralChroma: 0.012,
        rationale:
          'Experimental portfolio introduces a bold split-complementary pairing kept within verified contrast and sRGB gamut bounds.',
      };
      break;
    case 'VDIR-CONSUMER-FRIENDLY':
      seed = {
        primaryHue: 178,
        primaryChroma: 0.13,
        neutralTemp: 'warm',
        neutralHue: 78,
        neutralChroma: 0.01,
        rationale:
          'Consumer-friendly app combines approachable deep teal with subtle warm neutrals that avoid stark clinical glare.',
      };
      break;
    default: // VDIR-CORPORATE
      seed = {
        primaryHue: 232,
        primaryChroma: 0.125,
        neutralTemp: 'cool',
        neutralHue: 240,
        neutralChroma: 0.009,
        rationale:
          'Corporate system balances composed steel-indigo authority with calm readable cool neutrals.',
      };
      break;
  }

  // Category adaptation (anti-stereotype: healthcare -> serene sage/teal instead of mandatory blue!)
  if (c.productCategory === 'healthcare' && !kwHintHue()) {
    seed = {
      ...seed,
      primaryHue: 176,
      primaryChroma: Math.min(seed.primaryChroma, 0.115),
      neutralTemp: 'warm',
      neutralHue: 82,
      neutralChroma: 0.008,
      rationale: `${seed.rationale} Adapted for healthcare using serene deep teal-sage (avoiding automatic generic blue) and gentle warm-neutral glare reduction.`,
    };
  } else if (c.productCategory === 'fintech' && c.primaryDirection !== 'VDIR-DATA-DENSE') {
    seed = {
      ...seed,
      primaryHue: 222,
      primaryChroma: 0.13,
      neutralTemp: 'cool',
      neutralHue: 250,
      neutralChroma: 0.009,
      rationale: `${seed.rationale} Adjusted for fintech to keep red/green unencumbered for delta/alert semantics.`,
    };
  } else if (c.productCategory === 'education' && c.primaryDirection !== 'VDIR-PLAYFUL') {
    seed = {
      ...seed,
      primaryHue: 194,
      primaryChroma: 0.135,
      neutralTemp: 'warm',
      neutralHue: 76,
      neutralChroma: 0.01,
    };
  } else if (
    c.productCategory === 'ecommerce' &&
    c.primaryDirection === 'VDIR-LUXURY' &&
    !kwHintHue()
  ) {
    seed = {
      ...seed,
      primaryHue: 328,
      primaryChroma: 0.085,
      neutralTemp: 'warm',
      neutralHue: 66,
      neutralChroma: 0.013,
      rationale:
        'Luxury ecommerce pairs restrained low-chroma deep plum accent (clear of destructive error red) with warm alabaster stone neutrals (avoiding black-and-gold clichés).',
    };
  }

  // Brand keyword cue overrides default hue cleanly
  const hint = kwHintHue();
  if (hint) {
    seed = {
      ...seed,
      primaryHue: hint.h,
      primaryChroma: hint.c,
      rationale: `${seed.rationale} Shifted primary hue toward ${hint.label} from brand identity cues.`,
    };
  }

  // Hybrid secondary direction influence
  if (c.secondaryDirection === 'VDIR-EDITORIAL') {
    seed.neutralTemp = 'warm';
    seed.neutralHue = 72;
    seed.neutralChroma = Math.min(0.013, Math.max(seed.neutralChroma, 0.01));
  } else if (c.secondaryDirection === 'VDIR-BRUTALIST') {
    seed.primaryChroma = Math.min(0.2, seed.primaryChroma + 0.03);
  } else if (c.secondaryDirection === 'VDIR-MINIMALIST' || c.secondaryDirection === 'VDIR-SWISS') {
    seed.secondaryHue = undefined;
    seed.secondaryChroma = undefined;
    seed.primaryChroma = Math.min(seed.primaryChroma, 0.125);
  } else if (c.secondaryDirection === 'VDIR-PLAYFUL' && seed.secondaryHue === undefined) {
    seed.secondaryHue = normalizeHue(seed.primaryHue + 145);
    seed.secondaryChroma = 0.12;
  }

  // Avoid neon constraint caps chroma
  if (c.avoidNeon) {
    seed.primaryChroma = Math.min(seed.primaryChroma, 0.12);
    if (seed.secondaryChroma !== undefined) {
      seed.secondaryChroma = Math.min(seed.secondaryChroma, 0.11);
    }
  }

  // Apply explicit hue exclusions cleanly on generated seeds
  seed.primaryHue = shiftHueOutOfExclusions(seed.primaryHue, c.excludedHueBands);
  if (seed.secondaryHue !== undefined) {
    seed.secondaryHue = shiftHueOutOfExclusions(seed.secondaryHue, c.excludedHueBands);
  }
  if (isHueInExcludedBand(seed.neutralHue, c.excludedHueBands)) {
    seed.neutralChroma = Math.min(seed.neutralChroma, 0.004);
    seed.neutralHue = shiftHueOutOfExclusions(seed.neutralHue, c.excludedHueBands);
  }

  return seed;
}

function stopHex(ramp: ColorRamp, step: ColorRampStepNumber): string {
  return ramp.stops.find((s) => s.step === step)?.hex ?? ramp.stops[0]!.hex;
}

export function buildBrandAndNeutral(params: {
  constraints: ExtractedColorConstraints;
  overrides: ColorGenerationOverrides;
  brownfieldBrandColors: ReadonlyArray<string>;
  preservationRequired: boolean;
}): {
  brandPalette: BrandPaletteEntry[];
  neutralPalette: NeutralPalette;
  seed: DirectionHueSeed;
  exclusionConflicts: string[];
  brandContrastConflicts: string[];
  assumptions: string[];
} {
  const { constraints, overrides, brownfieldBrandColors, preservationRequired } = params;
  const seed = pickDirectionHueSeed(constraints);
  const exclusionConflicts: string[] = [];
  const brandContrastConflicts: string[] = [];
  const assumptions: string[] = [];

  const neutralPalette: NeutralPalette = {
    temperature: seed.neutralTemp,
    chromaCap: round4(seed.neutralChroma),
    surfaceRationale: `${seed.neutralTemp} neutral ramp (max chroma ${round4(seed.neutralChroma)}) keeps text crisp and prevents muddy tinting while matching ${constraints.primaryDirection}.`,
    ramp: generateOklchRamp({
      role: 'neutral',
      label: `Neutral (${seed.neutralTemp})`,
      baseHue: seed.neutralHue,
      maxChroma: seed.neutralChroma,
      source: 'DIRECTION_DERIVED',
      userApproved: false,
      chromaEnvelope: 'neutral',
    }),
  };

  const brandEntries: BrandPaletteEntry[] = [];
  const explicitBrandInputs: UserBrandColorInput[] = [];

  if (overrides.brandColors && overrides.brandColors.length > 0) {
    explicitBrandInputs.push(...overrides.brandColors);
  } else if (preservationRequired && brownfieldBrandColors.length > 0) {
    explicitBrandInputs.push({
      role: 'primary',
      color: brownfieldBrandColors[0]!,
      mandatory: true,
      userApproved: false,
    });
    if (brownfieldBrandColors[1]) {
      explicitBrandInputs.push({
        role: 'secondary',
        color: brownfieldBrandColors[1],
        mandatory: false,
        userApproved: false,
      });
    }
  }

  if (explicitBrandInputs.length > 0) {
    for (const input of explicitBrandInputs) {
      const parsed = parseColorStrict(input.color);
      if (!parsed) {
        brandContrastConflicts.push(
          `Invalid brand color '${input.color}' for role '${input.role}'.`,
        );
        continue;
      }
      const rep = toColorRepresentation(input.color, {
        includeDisplayP3: overrides.wideGamutMode === 'display-p3-optional',
      });
      const excludedHit = isHueInExcludedBand(rep.oklch.h, constraints.excludedHueBands);
      if (excludedHit && parsed.oklch.c >= 0.03) {
        exclusionConflicts.push(
          `Brand color '${input.color}' (${rep.hex}, hue ${round4(rep.oklch.h)}deg) falls inside explicitly excluded hue band '${excludedHit.label}'.`,
        );
      }

      const source: ColorSourceKind =
        input.userApproved === false && preservationRequired && !overrides.brandColors?.length
          ? 'BROWNFIELD_PRESERVED'
          : 'USER_PROVIDED';

      // Preserve truly achromatic brand colors (e.g. #000000 / #ffffff / neutral charcoal)
      // without injecting an arbitrary direction hue or high chroma.
      const isAchromaticBrand = rep.oklch.c < 0.02;
      const ramp = generateOklchRamp({
        role: `brand-${input.role}`,
        label: `Brand ${input.role}`,
        baseHue: isAchromaticBrand ? seed.neutralHue : rep.oklch.h,
        maxChroma: isAchromaticBrand
          ? Math.max(0.004, Math.min(0.015, rep.oklch.c || seed.neutralChroma))
          : Math.max(0.03, Math.min(0.24, rep.oklch.c)),
        source,
        userApproved: Boolean(input.userApproved ?? true),
        chromaEnvelope: isAchromaticBrand
          ? 'neutral'
          : constraints.avoidNeon
            ? 'restrained'
            : 'standard',
      });

      const accessibleAlternatives: AccessibleRoleAlternative[] = [];
      const lightCanvasHex = stopHex(neutralPalette.ramp, 50);
      const darkCanvasHex = stopHex(neutralPalette.ramp, 950);
      const reqText = constraints.contrastTarget === 'AAA' ? 7 : 4.5;

      // Check original brand color as text on light canvas
      const origOnLight = computeExactContrastRatio(rep.hex, lightCanvasHex) ?? 0;
      if (!meetsContrastThreshold(origOnLight, reqText)) {
        const alt = findAccessibleColorForBg({
          baseOklch: rep.oklch,
          againstHex: lightCanvasHex,
          requiredRatio: reqText,
          direction: 'darker',
        });
        accessibleAlternatives.push({
          targetRole: `${input.role}-text-on-light`,
          againstHex: lightCanvasHex,
          requiredRatio: reqText,
          originalHex: rep.hex,
          originalExactRatio: round4(origOnLight),
          alternativeHex: alt.hex,
          alternativeOklch: {
            l: round4(alt.oklch.l),
            c: round4(alt.oklch.c),
            h: round4(alt.oklch.h),
          },
          alternativeExactRatio: round4(alt.exactRatio),
          reason: `Original brand color ${rep.hex} (${floorContrastRatio2(origOnLight)}:1) falls below ${reqText}:1 on light canvas ${lightCanvasHex}; original identity preserved, role alternative generated.`,
        });
      }

      // Check original brand color as text on dark canvas
      const origOnDark = computeExactContrastRatio(rep.hex, darkCanvasHex) ?? 0;
      if (!meetsContrastThreshold(origOnDark, reqText)) {
        const alt = findAccessibleColorForBg({
          baseOklch: rep.oklch,
          againstHex: darkCanvasHex,
          requiredRatio: reqText,
          direction: 'lighter',
        });
        accessibleAlternatives.push({
          targetRole: `${input.role}-text-on-dark`,
          againstHex: darkCanvasHex,
          requiredRatio: reqText,
          originalHex: rep.hex,
          originalExactRatio: round4(origOnDark),
          alternativeHex: alt.hex,
          alternativeOklch: {
            l: round4(alt.oklch.l),
            c: round4(alt.oklch.c),
            h: round4(alt.oklch.h),
          },
          alternativeExactRatio: round4(alt.exactRatio),
          reason: `Original brand color ${rep.hex} (${floorContrastRatio2(origOnDark)}:1) falls below ${reqText}:1 on dark canvas ${darkCanvasHex}; original identity preserved, dark-mode role alternative generated.`,
        });
      }

      // Check locked on-color pairing conflict
      let approvalStatus: BrandPaletteEntry['approvalStatus'] =
        source === 'BROWNFIELD_PRESERVED' ? 'BROWNFIELD_PRESERVED' : 'USER_APPROVED';
      if (input.lockedOnColor) {
        const lockedParsed = parseColorStrict(input.lockedOnColor);
        if (!lockedParsed) {
          brandContrastConflicts.push(
            `Locked foreground '${input.lockedOnColor}' for brand role '${input.role}' is invalid.`,
          );
          approvalStatus = 'CONFLICT_UNRESOLVED';
        } else {
          const lockedHex = gamutMapOklchToSrgb(lockedParsed.oklch).hex;
          const lockedRatio = computeExactContrastRatio(lockedHex, rep.hex) ?? 0;
          if (!meetsContrastThreshold(lockedRatio, reqText)) {
            brandContrastConflicts.push(
              `Mandatory brand pairing conflict for '${input.role}': locked text ${lockedHex} on mandatory fill ${rep.hex} yields ${floorContrastRatio2(lockedRatio)}:1 (< required ${reqText}:1). Cannot silently alter either mandatory color.`,
            );
            approvalStatus = 'CONFLICT_UNRESOLVED';
          }
        }
      }

      brandEntries.push({
        role: input.role,
        originalColor: rep,
        originalPreserved: true,
        ramp,
        accessibleAlternatives,
        origin: source,
        approvalStatus,
        rationale:
          source === 'BROWNFIELD_PRESERVED'
            ? `Preserved brownfield brand color ${rep.hex} (${input.role}); accessible alternatives derived without replacing brand identity.`
            : `Preserved user-provided brand color ${rep.hex} (${input.role}); gamut-mapped safely to sRGB when needed without altering original identity.`,
      });
    }
  } else {
    assumptions.push(
      'No explicit user-approved brand colors were supplied; generated palette is marked GENERATED_PROPOSAL pending brand approval.',
    );
    const primaryMaxC = overrides.monochrome ? 0.02 : seed.primaryChroma;
    brandEntries.push({
      role: 'primary',
      originalPreserved: false,
      ramp: generateOklchRamp({
        role: 'brand-primary',
        label: 'Brand primary (generated proposal)',
        baseHue: seed.primaryHue,
        maxChroma: primaryMaxC,
        source: 'DIRECTION_DERIVED',
        userApproved: false,
        chromaEnvelope: constraints.avoidNeon ? 'restrained' : 'standard',
      }),
      accessibleAlternatives: [],
      origin: 'DIRECTION_DERIVED',
      approvalStatus: 'GENERATED_PROPOSAL',
      rationale: seed.rationale,
    });

    if (
      !overrides.monochrome &&
      seed.secondaryHue !== undefined &&
      seed.secondaryChroma !== undefined
    ) {
      brandEntries.push({
        role: 'secondary',
        originalPreserved: false,
        ramp: generateOklchRamp({
          role: 'brand-secondary',
          label: 'Brand secondary (generated proposal)',
          baseHue: seed.secondaryHue,
          maxChroma: seed.secondaryChroma,
          source: 'DIRECTION_DERIVED',
          userApproved: false,
          chromaEnvelope: 'restrained',
        }),
        accessibleAlternatives: [],
        origin: 'DIRECTION_DERIVED',
        approvalStatus: 'GENERATED_PROPOSAL',
        rationale: `Justified complementary/split accent supporting ${constraints.primaryDirection}${constraints.secondaryDirection ? ` + ${constraints.secondaryDirection}` : ''} visual separation without competing with semantic status hues.`,
      });
    }
  }

  return {
    brandPalette: brandEntries,
    neutralPalette,
    seed,
    exclusionConflicts,
    brandContrastConflicts,
    assumptions,
  };
}

function buildSemanticFamiliesForTheme(params: {
  polarity: 'light' | 'dark';
  primaryDirection: string;
  canvasHex: string;
  surfacePrimaryHex: string;
  brandPrimaryRamp: ColorRamp;
  brandSecondaryRamp?: ColorRamp;
  neutralRamp: ColorRamp;
  brandPrimaryOriginal?: BrandPaletteEntry;
  reqText: number;
  isBrutalistOrIndustrial: boolean;
  contrastTarget: 'AA' | 'AAA';
}): SemanticFamilyStateSet[] {
  const {
    polarity,
    primaryDirection,
    canvasHex,
    surfacePrimaryHex,
    brandPrimaryRamp,
    brandSecondaryRamp,
    neutralRamp,
    brandPrimaryOriginal,
    reqText,
    contrastTarget,
  } = params;
  const isDark = polarity === 'dark';
  const darkChromaFactor =
    primaryDirection === 'VDIR-BRUTALIST' || primaryDirection === 'VDIR-EXPERIMENTAL'
      ? 0.88
      : primaryDirection === 'VDIR-EDITORIAL' ||
          primaryDirection === 'VDIR-LUXURY' ||
          primaryDirection === 'VDIR-MINIMALIST'
        ? 0.78
        : 0.82;

  const makeFamily = (cfg: {
    family: SemanticColorFamily;
    hue: number;
    baseChroma: number;
    rampOverride?: ColorRamp;
    solidPreferredHex?: string;
    nonColorCueRequired: boolean;
    supportingCues: string[];
    culturalNote: string;
  }): SemanticFamilyStateSet => {
    const chroma = isDark ? Math.max(0.015, cfg.baseChroma * darkChromaFactor) : cfg.baseChroma;
    const ramp =
      cfg.rampOverride ??
      generateOklchRamp({
        role: `semantic-${cfg.family}`,
        label: `Semantic ${cfg.family}`,
        baseHue: cfg.hue,
        maxChroma: chroma,
        source: 'SEMANTIC_DERIVED',
        userApproved: false,
        chromaEnvelope: 'standard',
      });

    const subtleBg = stopHex(ramp, isDark ? 900 : 100);
    const seedSolidHex = cfg.solidPreferredHex ?? stopHex(ramp, isDark ? 400 : 600);
    const seedSolidParsed = parseColorStrict(seedSolidHex)!;
    const solidFill =
      cfg.family === 'disabled'
        ? stopHex(neutralRamp, isDark ? 800 : 200)
        : cfg.solidPreferredHex && brandPrimaryOriginal?.originalColor
          ? seedSolidHex
          : findAccessibleColorForBg({
              baseOklch: {
                l: isDark ? 0.72 : 0.45,
                c: Math.min(chroma, seedSolidParsed.oklch.c || chroma),
                h: ramp.baseHue,
              },
              againstHex: isDark ? '#111318' : '#ffffff',
              requiredRatio: cfg.family === 'secondary-action' ? 3 : Math.max(4.5, reqText),
              direction: isDark ? 'lighter' : 'darker',
            }).hex;

    const onSolidFg =
      cfg.family === 'disabled'
        ? stopHex(neutralRamp, isDark ? 500 : 500)
        : pickBestInkOnSurface(solidFill, '#0f1216', '#ffffff').hex;

    const textCandBase = parseColorStrict(stopHex(ramp, isDark ? 300 : 700))!;
    const textFg =
      cfg.family === 'disabled'
        ? stopHex(neutralRamp, isDark ? 400 : 500)
        : findAccessibleColorForBg({
            baseOklch: textCandBase.oklch,
            againstHex: surfacePrimaryHex,
            requiredRatio: reqText,
            direction: isDark ? 'lighter' : 'darker',
          }).hex;

    // Verify textFg against surfacePrimary, subtleBg, AND canvas (so links/visited links pass everywhere!)
    const textFgChecks = [surfacePrimaryHex, subtleBg, canvasHex];
    let textFgOnAll = textFg;
    if (cfg.family !== 'disabled') {
      for (const bg of textFgChecks) {
        if (!meetsContrastThreshold(computeExactContrastRatio(textFgOnAll, bg) ?? 0, reqText)) {
          textFgOnAll = findAccessibleColorForBg({
            baseOklch: parseColorStrict(textFgOnAll)!.oklch,
            againstHex: bg,
            requiredRatio: reqText,
            direction: isDark ? 'lighter' : 'darker',
          }).hex;
        }
      }
    }
    const textFgOnBoth = textFgOnAll;

    const borderCand = parseColorStrict(stopHex(ramp, isDark ? 400 : 600))!;
    const border =
      cfg.family === 'disabled'
        ? stopHex(neutralRamp, isDark ? 700 : 300)
        : findAccessibleColorForBg({
            baseOklch: borderCand.oklch,
            againstHex: surfacePrimaryHex,
            requiredRatio: 3,
            direction: isDark ? 'lighter' : 'darker',
          }).hex;

    const solidParsed = parseColorStrict(solidFill)!;
    const minStateContrast = cfg.family === 'secondary-action' ? 3 : reqText;
    const pickAccessibleStateShift = (delta: number): string => {
      if (cfg.family === 'disabled') return solidFill;
      const preferred = gamutMapOklchToSrgb({
        l: Math.min(0.95, Math.max(0.08, solidParsed.oklch.l + (isDark ? delta : -delta))),
        c: solidParsed.oklch.c,
        h: solidParsed.oklch.h,
      }).hex;
      if (
        meetsContrastThreshold(
          computeExactContrastRatio(onSolidFg, preferred) ?? 0,
          minStateContrast,
        )
      ) {
        return preferred;
      }
      // Shift opposite direction so mandatory saturated colors (e.g. #dc2626 + #ffffff) stay accessible!
      const alt = gamutMapOklchToSrgb({
        l: Math.min(0.95, Math.max(0.08, solidParsed.oklch.l + (isDark ? -delta : delta))),
        c: solidParsed.oklch.c,
        h: solidParsed.oklch.h,
      }).hex;
      if (
        meetsContrastThreshold(computeExactContrastRatio(onSolidFg, alt) ?? 0, minStateContrast)
      ) {
        return alt;
      }
      return findAccessibleColorForBg({
        baseOklch: {
          l: Math.min(0.95, Math.max(0.08, solidParsed.oklch.l + (isDark ? -delta : delta))),
          c: solidParsed.oklch.c,
          h: solidParsed.oklch.h,
        },
        againstHex: onSolidFg,
        requiredRatio: minStateContrast,
        direction: onSolidFg === '#ffffff' ? 'darker' : 'lighter',
      }).hex;
    };
    const hoverBg = pickAccessibleStateShift(0.055);
    const activeBg = pickAccessibleStateShift(0.095);

    const focusRing = findAccessibleColorForBg({
      baseOklch: {
        l: isDark ? 0.8 : 0.42,
        c: Math.min(0.15, Math.max(0.05, ramp.maxChroma)),
        h: ramp.baseHue,
      },
      againstHex: canvasHex,
      requiredRatio: contrastTarget === 'AAA' ? 4.5 : 3,
      direction: isDark ? 'lighter' : 'darker',
    }).hex;

    return {
      family: cfg.family,
      textFg: textFgOnBoth,
      iconFg: textFgOnBoth,
      subtleBg,
      solidBg: solidFill,
      onSolidFg,
      border,
      hoverBg,
      activeBg,
      focusRing,
      ...(cfg.family === 'selected' ? { selectedBg: subtleBg } : {}),
      nonColorCueRequired: cfg.nonColorCueRequired,
      supportingCues: cfg.supportingCues,
      culturalNote: cfg.culturalNote,
      ramp,
    };
  };

  // Keep primary-action distinct from red destructive cues unless brand explicitly locks red
  const primaryFillLocked = brandPrimaryOriginal?.originalColor?.hex;

  return [
    makeFamily({
      family: 'primary-action',
      hue: brandPrimaryRamp.baseHue,
      baseChroma: brandPrimaryRamp.maxChroma,
      rampOverride: brandPrimaryRamp,
      solidPreferredHex: primaryFillLocked,
      nonColorCueRequired: false,
      supportingCues: ['Distinct verb label', 'Primary button geometry/elevation'],
      culturalNote:
        'Primary CTA derives from brand identity; verify meaning stays distinct from alerts.',
    }),
    makeFamily({
      family: 'secondary-action',
      hue: brandSecondaryRamp?.baseHue ?? neutralRamp.baseHue,
      baseChroma: brandSecondaryRamp?.maxChroma ?? neutralRamp.maxChroma,
      rampOverride: brandSecondaryRamp ?? neutralRamp,
      nonColorCueRequired: false,
      supportingCues: ['Secondary outline/subtle button styling', 'Explicit text label'],
      culturalNote: 'Neutral or secondary brand tint distinguishes lower-priority actions.',
    }),
    makeFamily({
      family: 'success',
      hue: 148,
      baseChroma: 0.135,
      nonColorCueRequired: true,
      supportingCues: [
        'Checkmark icon',
        'Text status label (e.g. Completed/Verified)',
        'ARIA live region where dynamic',
      ],
      culturalNote:
        'Green often connotes confirmation in Western/global UI, not universal across every financial locale (e.g. East Asian equities).',
    }),
    makeFamily({
      family: 'error',
      hue: 26,
      baseChroma: 0.165,
      nonColorCueRequired: true,
      supportingCues: [
        'Alert/octagon icon',
        'Plain-language error message & remediation (EVID-SYS-004)',
        'aria-invalid / aria-describedby',
      ],
      culturalNote:
        'Reserved strictly for critical errors and destructive actions (ANTI-COL-004); never reuse for neutral branding.',
    }),
    makeFamily({
      family: 'warning',
      hue: 74,
      baseChroma: 0.145,
      nonColorCueRequired: true,
      supportingCues: [
        'Triangle warning icon',
        'Actionable caution label',
        'Distinct border weight/pattern',
      ],
      culturalNote:
        'Amber/ochre carries caution semantics when paired with icon + text (never yellow text directly on white).',
    }),
    makeFamily({
      family: 'info',
      hue: 240,
      baseChroma: 0.13,
      nonColorCueRequired: true,
      supportingCues: ['Info circle icon', 'Explicit advisory heading/label'],
      culturalNote:
        'Informational advisory role distinct from primary action when brand hue is also blue.',
    }),
    makeFamily({
      family: 'selected',
      hue: brandPrimaryRamp.baseHue,
      baseChroma: Math.min(0.11, brandPrimaryRamp.maxChroma),
      rampOverride: brandPrimaryRamp,
      nonColorCueRequired: true,
      supportingCues: [
        'aria-selected / aria-current',
        'Checkmark or left indicator bar',
        'Font weight emphasis',
      ],
      culturalNote: 'Selection combines subtle fill, boundary, and explicit state attribute.',
    }),
    makeFamily({
      family: 'disabled',
      hue: neutralRamp.baseHue,
      baseChroma: neutralRamp.maxChroma,
      rampOverride: neutralRamp,
      nonColorCueRequired: true,
      supportingCues: [
        'disabled / aria-disabled attribute',
        'cursor: not-allowed',
        'Explain why unavailable when critical',
      ],
      culturalNote:
        'WCAG SC 1.4.3/1.4.11 exempt genuinely inactive UI controls; do NOT apply disabled styling to essential readable content.',
    }),
    makeFamily({
      family: 'link',
      hue: hueDistanceDeg(brandPrimaryRamp.baseHue, 26) < 35 ? 248 : brandPrimaryRamp.baseHue,
      baseChroma: Math.max(0.11, Math.min(0.15, brandPrimaryRamp.maxChroma)),
      nonColorCueRequired: true,
      supportingCues: [
        'Underline text decoration by default (SC 1.4.1)',
        'Hover/focus state shift',
      ],
      culturalNote:
        'Inline links require underlines or >= 3:1 contrast against surrounding body text plus >= 4.5:1 against background.',
    }),
    makeFamily({
      family: 'link-visited',
      hue: 298,
      baseChroma: 0.115,
      nonColorCueRequired: true,
      supportingCues: ['Underline preserved', 'Subtle hue shift distinct from unvisited link'],
      culturalNote: 'Distinct visited cue aids documentation and research navigation.',
    }),
  ];
}

export function resolveTypographyContrastRequirement(
  typographySystem: TypographySystem | undefined,
  roleName: string,
  contrastTarget: 'AA' | 'AAA',
): {
  classification: 'normal-text' | 'large-text' | 'unresolved-conservative';
  requiredRatio: number;
  note: string;
} {
  if (!typographySystem) {
    return {
      classification: 'unresolved-conservative',
      requiredRatio: contrastTarget === 'AAA' ? 7 : 4.5,
      note: 'No Phase 09.2 TypographySystem supplied; applied conservative normal-text contrast threshold.',
    };
  }
  const step = typographySystem.typeScale.steps.find((s) => s.role === roleName);
  if (!step) {
    return {
      classification: 'unresolved-conservative',
      requiredRatio: contrastTarget === 'AAA' ? 7 : 4.5,
      note: `Typography role '${roleName}' absent in TypographySystem; applied conservative normal-text threshold.`,
    };
  }
  // WCAG 2.2 large-scale text: >= 18pt (~24px) regular OR >= 14pt bold (~18.66px with weight >= 700)
  const isLarge = step.sizePxNominal >= 24 || (step.sizePxNominal >= 18.66 && step.weight >= 700);
  if (isLarge) {
    return {
      classification: 'large-text',
      requiredRatio: contrastTarget === 'AAA' ? 4.5 : 3,
      note: `Phase 09.2 role '${roleName}' (${step.sizePxNominal}px, weight ${step.weight}) qualifies as WCAG 2.2 large-scale text.`,
    };
  }
  return {
    classification: 'normal-text',
    requiredRatio: contrastTarget === 'AAA' ? 7 : 4.5,
    note: `Phase 09.2 role '${roleName}' (${step.sizePxNominal}px, weight ${step.weight}) does NOT qualify as large-scale text (normal threshold applies).`,
  };
}

export function buildThemeVariant(params: {
  themeId: string;
  label: string;
  polarity: 'light' | 'dark';
  mode: 'light' | 'dark' | 'high-contrast';
  isBase: boolean;
  neutralPalette: NeutralPalette;
  brandPalette: BrandPaletteEntry[];
  surfaceStrategy: ReturnType<typeof resolveSurfaceStrategy>;
  constraints: ExtractedColorConstraints;
  overrides: ColorGenerationOverrides;
  typographySystem?: TypographySystem;
}): { theme: ColorThemeVariant; matrixEntries: ColorContrastMatrixEntry[] } {
  const {
    themeId,
    label,
    polarity,
    mode,
    isBase,
    neutralPalette,
    brandPalette,
    surfaceStrategy,
    constraints,
    overrides,
    typographySystem,
  } = params;
  const isDark = polarity === 'dark';
  const isHighContrast = mode === 'high-contrast';
  const reqNormal = constraints.contrastTarget === 'AAA' || isHighContrast ? 7 : 4.5;
  const brandPrimary = brandPalette[0]!;
  const brandSecondary = brandPalette[1];
  const nRamp = neutralPalette.ramp;
  const incP3 = overrides.wideGamutMode === 'display-p3-optional';

  // Intentionally engineered surface hierarchy (NEVER pure #000000 in dark mode, NEVER inverted!)
  const elevStrat = isDark
    ? 'lightened-dark-surface'
    : surfaceStrategy.kind === 'flat'
      ? 'flat'
      : 'tonal-step';
  const canvasHex = isDark
    ? isHighContrast
      ? '#0b0d10'
      : gamutMapOklchToSrgb({
          l: 0.18,
          c: Math.min(0.012, neutralPalette.chromaCap),
          h: nRamp.baseHue,
        }).hex
    : isHighContrast
      ? '#ffffff'
      : constraints.primaryDirection === 'VDIR-EDITORIAL' ||
          constraints.primaryDirection === 'VDIR-LUXURY'
        ? gamutMapOklchToSrgb({
            l: 0.982,
            c: Math.min(0.008, neutralPalette.chromaCap),
            h: nRamp.baseHue,
          }).hex
        : stopHex(nRamp, 50);
  const surfacePrimaryHex = isDark
    ? gamutMapOklchToSrgb({
        l: isHighContrast ? 0.14 : 0.215,
        c: Math.min(0.012, neutralPalette.chromaCap),
        h: nRamp.baseHue,
      }).hex
    : '#ffffff';
  const surfaceSecondaryHex = isDark
    ? gamutMapOklchToSrgb({
        l: 0.245,
        c: Math.min(0.012, neutralPalette.chromaCap),
        h: nRamp.baseHue,
      }).hex
    : stopHex(nRamp, 100);
  const surfaceElevatedHex = isDark
    ? gamutMapOklchToSrgb({
        l: 0.275,
        c: Math.min(0.012, neutralPalette.chromaCap),
        h: nRamp.baseHue,
      }).hex
    : '#ffffff';
  const surfaceInsetHex = isDark
    ? gamutMapOklchToSrgb({
        l: 0.155,
        c: Math.min(0.01, neutralPalette.chromaCap),
        h: nRamp.baseHue,
      }).hex
    : stopHex(nRamp, 200);

  const semantics = buildSemanticFamiliesForTheme({
    polarity,
    primaryDirection: constraints.primaryDirection,
    canvasHex,
    surfacePrimaryHex,
    brandPrimaryRamp: brandPrimary.ramp,
    brandSecondaryRamp: brandSecondary?.ramp,
    neutralRamp: nRamp,
    brandPrimaryOriginal: brandPrimary,
    reqText: reqNormal,
    isBrutalistOrIndustrial:
      constraints.primaryDirection === 'VDIR-BRUTALIST' ||
      constraints.primaryDirection === 'VDIR-INDUSTRIAL',
    contrastTarget: isHighContrast ? 'AAA' : constraints.contrastTarget,
  });

  const primaryAction = semantics.find((s) => s.family === 'primary-action')!;
  const selectedSem = semantics.find((s) => s.family === 'selected')!;
  const linkSem = semantics.find((s) => s.family === 'link')!;
  const disabledSem = semantics.find((s) => s.family === 'disabled')!;

  const surfaces: SurfaceRoleEntry[] = [
    {
      role: 'canvas',
      themeId,
      color: toColorRepresentation(canvasHex, { includeDisplayP3: incP3 }),
      elevationStrategy: elevStrat,
      isTranslucent: false,
      note: isDark
        ? 'Deep slate dark canvas (L ~ 0.18, never #000000 glare per ANTI-COL-003).'
        : 'Base application canvas tuned for sustained reading comfort.',
    },
    {
      role: 'surface.primary',
      themeId,
      color: toColorRepresentation(surfacePrimaryHex, { includeDisplayP3: incP3 }),
      elevationStrategy: elevStrat,
      isTranslucent: false,
      note: 'Primary surface plane (lightened progressively in dark mode).',
    },
    {
      role: 'surface.secondary',
      themeId,
      color: toColorRepresentation(surfaceSecondaryHex, { includeDisplayP3: incP3 }),
      elevationStrategy: elevStrat,
      isTranslucent: false,
      note: 'Subtle secondary/alternating surface step.',
    },
    {
      role: 'surface.elevated',
      themeId,
      color: toColorRepresentation(surfaceElevatedHex, { includeDisplayP3: incP3 }),
      elevationStrategy: elevStrat,
      isTranslucent: false,
      note: 'Overlay/popover/modal surface plane.',
    },
    {
      role: 'surface.inset',
      themeId,
      color: toColorRepresentation(surfaceInsetHex, { includeDisplayP3: incP3 }),
      elevationStrategy: 'tonal-step',
      isTranslucent: false,
      note: 'Recessed input/well surface.',
    },
    {
      role: 'surface.selected',
      themeId,
      color: toColorRepresentation(selectedSem.subtleBg, { includeDisplayP3: incP3 }),
      elevationStrategy: 'tonal-step',
      isTranslucent: false,
      note: 'Selected row/item highlight surface paired with structural indicator.',
    },
    {
      role: 'surface.overlay-scrim',
      themeId,
      color: toColorRepresentation(isDark ? 'rgba(0, 0, 0, 0.68)' : 'rgba(15, 18, 22, 0.52)'),
      elevationStrategy: 'scrim-overlay',
      isTranslucent: true,
      compositingBackground: canvasHex,
      note: 'Modal backdrop scrim evaluated against theme canvas (actual background behind dialog varies at runtime).',
    },
  ];

  if (overrides.customTranslucentSurface) {
    surfaces.push({
      role: overrides.customTranslucentSurface.role,
      themeId,
      color: toColorRepresentation(overrides.customTranslucentSurface.color),
      elevationStrategy: 'scrim-overlay',
      isTranslucent: true,
      ...(overrides.customTranslucentSurface.compositingBackground
        ? { compositingBackground: overrides.customTranslucentSurface.compositingBackground }
        : {}),
      note: overrides.customTranslucentSurface.compositingBackground
        ? 'Caller-declared translucent surface with known compositing background.'
        : 'Translucent surface without known compositing background — contrast MUST remain UNVERIFIED.',
    });
  }

  // Foregrounds solved against ALL solid surfaces (canvas, primary, secondary, elevated, inset, selected)
  // so zero border-line contrast violations occur under AA or AAA across any theme.
  const ensureFgAgainstAll = (
    initialL: number,
    chroma: number,
    required: number,
    dir: 'lighter' | 'darker',
    bgs: ReadonlyArray<string>,
  ): string => {
    let hex = findAccessibleColorForBg({
      baseOklch: { l: initialL, c: chroma, h: nRamp.baseHue },
      againstHex: bgs[0]!,
      requiredRatio: required,
      direction: dir,
    }).hex;
    for (const bg of bgs.slice(1)) {
      if (!meetsContrastThreshold(computeExactContrastRatio(hex, bg) ?? 0, required)) {
        hex = findAccessibleColorForBg({
          baseOklch: parseColorStrict(hex)!.oklch,
          againstHex: bg,
          requiredRatio: required,
          direction: dir,
        }).hex;
      }
    }
    return hex;
  };
  const allReadingSurfaces = [
    canvasHex,
    surfacePrimaryHex,
    surfaceSecondaryHex,
    surfaceElevatedHex,
    selectedSem.subtleBg,
  ];
  const fgPrimaryHex = isDark
    ? isHighContrast
      ? '#f9fafb'
      : ensureFgAgainstAll(
          0.945,
          Math.min(0.008, neutralPalette.chromaCap),
          Math.max(7, reqNormal),
          'lighter',
          allReadingSurfaces,
        )
    : isHighContrast
      ? '#0a0b0d'
      : ensureFgAgainstAll(
          0.19,
          Math.min(0.01, neutralPalette.chromaCap),
          Math.max(7, reqNormal),
          'darker',
          allReadingSurfaces,
        );

  const fgSecondaryHex = ensureFgAgainstAll(
    isDark ? 0.78 : 0.36,
    Math.min(0.012, neutralPalette.chromaCap),
    reqNormal,
    isDark ? 'lighter' : 'darker',
    allReadingSurfaces,
  );

  // Muted/placeholder must STILL hit >= 4.5:1 (or AAA 7:1) against ALL reading surfaces + inset input!
  const fgMutedHex = ensureFgAgainstAll(
    isDark ? 0.72 : 0.44,
    Math.min(0.01, neutralPalette.chromaCap),
    reqNormal,
    isDark ? 'lighter' : 'darker',
    [...allReadingSurfaces, surfaceInsetHex],
  );

  const fgInverseHex = isDark ? '#111318' : '#f8fafc';
  const headingReq = resolveTypographyContrastRequirement(
    typographySystem,
    'pageHeading',
    isHighContrast ? 'AAA' : constraints.contrastTarget,
  );
  const bodyReq = resolveTypographyContrastRequirement(
    typographySystem,
    'body',
    isHighContrast ? 'AAA' : constraints.contrastTarget,
  );

  const foregrounds: ForegroundRoleEntry[] = [
    {
      role: 'foreground.primary',
      themeId,
      color: toColorRepresentation(fgPrimaryHex, { includeDisplayP3: incP3 }),
      typographyRole: 'body',
      textClassification: bodyReq.classification,
      isOpacityDerived: false,
      note: 'Primary body/content ink (solid color, zero opacity dilution).',
    },
    {
      role: 'foreground.heading',
      themeId,
      color: toColorRepresentation(fgPrimaryHex, { includeDisplayP3: incP3 }),
      typographyRole: 'pageHeading',
      textClassification: headingReq.classification,
      isOpacityDerived: false,
      note: headingReq.note,
    },
    {
      role: 'foreground.secondary',
      themeId,
      color: toColorRepresentation(fgSecondaryHex, { includeDisplayP3: incP3 }),
      typographyRole: 'bodySmall',
      textClassification: 'normal-text',
      isOpacityDerived: false,
      note: 'Supporting descriptive copy passing full normal-text threshold.',
    },
    {
      role: 'foreground.muted',
      themeId,
      color: toColorRepresentation(fgMutedHex, { includeDisplayP3: incP3 }),
      typographyRole: 'caption',
      textClassification: 'normal-text',
      isOpacityDerived: false,
      note: 'Muted/helper text engineered against ANTI-COL-001 (no invisible grey fog).',
    },
    {
      role: 'foreground.placeholder',
      themeId,
      color: toColorRepresentation(fgMutedHex, { includeDisplayP3: incP3 }),
      textClassification: 'normal-text',
      isOpacityDerived: false,
      note: 'Input placeholder meets normal-text threshold against inset input surface.',
    },
    {
      role: 'foreground.on-brand',
      themeId,
      color: toColorRepresentation(primaryAction.onSolidFg, { includeDisplayP3: incP3 }),
      textClassification: 'normal-text',
      isOpacityDerived: false,
      note: 'Resolved ink on primary brand/action solid fill.',
    },
    {
      role: 'foreground.inverse',
      themeId,
      color: toColorRepresentation(fgInverseHex, { includeDisplayP3: incP3 }),
      textClassification: 'normal-text',
      isOpacityDerived: false,
      note: 'High-contrast inverse text for tooltips/inverse bands.',
    },
    {
      role: 'foreground.link',
      themeId,
      color: toColorRepresentation(linkSem.textFg, { includeDisplayP3: incP3 }),
      textClassification: 'normal-text',
      isOpacityDerived: false,
      note: 'Link ink paired with underline decoration (SC 1.4.1).',
    },
    {
      role: 'foreground.icon',
      themeId,
      color: toColorRepresentation(fgSecondaryHex, { includeDisplayP3: incP3 }),
      textClassification: 'non-text',
      isOpacityDerived: false,
      note: 'Meaningful UI icon foreground (>= 3:1 SC 1.4.11).',
    },
    {
      role: 'foreground.disabled',
      themeId,
      color: toColorRepresentation(disabledSem.textFg, { includeDisplayP3: incP3 }),
      textClassification: 'inactive-exempt',
      isOpacityDerived: false,
      note: 'Inactive/disabled control only (SC 1.4.3 inactive exception; never use for active informational text).',
    },
  ];

  // Borders: distinguish decorative hairlines vs SC 1.4.11 interactive control boundaries!
  const borderSubtleHex = stopHex(nRamp, isDark ? 800 : 200);
  const borderDefaultHex = findAccessibleColorForBg({
    baseOklch: {
      l: isDark ? 0.56 : 0.54,
      c: Math.min(0.012, neutralPalette.chromaCap),
      h: nRamp.baseHue,
    },
    againstHex: surfacePrimaryHex,
    requiredRatio:
      constraints.primaryDirection === 'VDIR-BRUTALIST' ||
      constraints.primaryDirection === 'VDIR-INDUSTRIAL' ||
      isHighContrast
        ? 4.5
        : 3,
    direction: isDark ? 'lighter' : 'darker',
  }).hex;
  const borderStrongHex = findAccessibleColorForBg({
    baseOklch: {
      l: isDark ? 0.72 : 0.34,
      c: Math.min(0.014, neutralPalette.chromaCap),
      h: nRamp.baseHue,
    },
    againstHex: surfacePrimaryHex,
    requiredRatio: 4.5,
    direction: isDark ? 'lighter' : 'darker',
  }).hex;

  const borders: BorderRoleEntry[] = [
    {
      role: 'border.subtle',
      themeId,
      color: toColorRepresentation(borderSubtleHex, { includeDisplayP3: incP3 }),
      isDecorative: true,
      wcagApplicable: false,
      note: 'Decorative hairline separator/rule; exempt from SC 1.4.11 because it does not define an interactive boundary.',
    },
    {
      role: 'border.default',
      themeId,
      color: toColorRepresentation(borderDefaultHex, { includeDisplayP3: incP3 }),
      isDecorative: false,
      wcagApplicable: true,
      note: 'Interactive control boundary (inputs/checkboxes/selects) targeting >= 3:1 SC 1.4.11.',
    },
    {
      role: 'border.strong',
      themeId,
      color: toColorRepresentation(borderStrongHex, { includeDisplayP3: incP3 }),
      isDecorative: false,
      wcagApplicable: true,
      note: 'Strong structural boundary for brutalist/industrial/high-contrast containers.',
    },
    {
      role: 'border.selected',
      themeId,
      color: toColorRepresentation(selectedSem.border, { includeDisplayP3: incP3 }),
      isDecorative: false,
      wcagApplicable: true,
      note: 'Selected component boundary (>= 3:1 SC 1.4.11).',
    },
    {
      role: 'border.disabled',
      themeId,
      color: toColorRepresentation(disabledSem.border, { includeDisplayP3: incP3 }),
      isDecorative: false,
      wcagApplicable: false,
      note: 'Inactive/disabled control boundary (SC 1.4.11 inactive exception).',
    },
  ];

  // Focus indicator system: verify >= 3:1 against canvas, surface.primary, surface.elevated, AND primary solid fill!
  const focusReq = isHighContrast || constraints.contrastTarget === 'AAA' ? 4.5 : 3;
  // Solve focus ring against surfaceElevatedHex; keep achromatic brand focus rings restrained instead of arbitrary hues.
  const isAchromaticBrandPrimary =
    brandPrimary.originalColor !== undefined && brandPrimary.originalColor.oklch.c < 0.02;
  const focusPrimaryHex = findAccessibleColorForBg({
    baseOklch: {
      l: isDark ? 0.8 : 0.42,
      c: isAchromaticBrandPrimary
        ? 0.01
        : Math.min(0.16, Math.max(0.06, brandPrimary.ramp.maxChroma)),
      h: isAchromaticBrandPrimary ? nRamp.baseHue : brandPrimary.ramp.baseHue,
    },
    againstHex: surfaceElevatedHex,
    requiredRatio: focusReq,
    direction: isDark ? 'lighter' : 'darker',
  }).hex;

  const focusVsCanvas = computeExactContrastRatio(focusPrimaryHex, canvasHex) ?? 0;
  const focusVsElevated = computeExactContrastRatio(focusPrimaryHex, surfaceElevatedHex) ?? 0;
  const focusVsBrandBtn = computeExactContrastRatio(focusPrimaryHex, primaryAction.solidBg) ?? 0;
  const dualColorRequired =
    !meetsContrastThreshold(focusVsBrandBtn, 3) ||
    !meetsContrastThreshold(focusVsCanvas, 3) ||
    !meetsContrastThreshold(focusVsElevated, 3);
  const outerHaloHex = pickBestInkOnSurface(focusPrimaryHex, '#0b0d10', '#ffffff').hex;

  const focusIndicators: FocusIndicatorRole[] = [
    {
      role: 'focus.ring.default',
      themeId,
      primaryColor: toColorRepresentation(focusPrimaryHex, { includeDisplayP3: incP3 }),
      ...(dualColorRequired
        ? { outerHaloColor: toColorRepresentation(outerHaloHex, { includeDisplayP3: incP3 }) }
        : {}),
      dualColorRequired,
      ringArrangement: dualColorRequired
        ? `Inner 2px ring (${focusPrimaryHex}) at 2px offset + outer contrasting 2px halo (${outerHaloHex}); ring-to-halo separation verified >= 3:1.`
        : `Single solid 2px outline (${focusPrimaryHex}) at 2px offset.`,
      perimeterWidthPx: 2,
      offsetPx: 2,
      againstSurfaces: [
        'canvas',
        'surface.primary',
        'surface.elevated',
        'semantic.primary-action.solidBg',
      ],
      wcagLevelClassification: 'AA_FOCUS_VISIBLE_PLUS_AAA_FOCUS_APPEARANCE_TARGET',
      runtimeVerificationRequired: true,
      note: dualColorRequired
        ? 'Dual-color focus ring (primary + contrasting outer halo) ensures visibility across both light/dark canvases and saturated brand buttons. Static tokens do NOT prove SC 2.4.11 Focus Not Obscured.'
        : 'Single focus ring achieves >= 3:1 across listed surfaces; runtime keyboard & non-obscuration verification (SC 2.4.7/2.4.11) still required.',
    },
  ];

  const theme: ColorThemeVariant = {
    themeId,
    label,
    polarity,
    mode,
    isBase,
    designStrategy: isDark
      ? 'Intentionally engineered dark theme using progressive elevated surface lightening (no pure #000000 glare) and ~20% chroma reduction on accents.'
      : isHighContrast
        ? 'High-contrast light theme targeting enhanced 7:1 text and 4.5:1 boundary visibility.'
        : `Purposefully balanced light theme grounded in ${neutralPalette.temperature} neutrals and ${surfaceStrategy.kind} surface hierarchy.`,
    surfaces,
    foregrounds,
    borders,
    focusIndicators,
    semantics,
    interactiveStateRules: {
      hoverOverlayAlpha: 0.08,
      activeOverlayAlpha: 0.12,
      disabledStrategy:
        'Explicit solid muted fill + border + disabled/aria-disabled attribute (avoid indiscriminate element opacity over text).',
    },
    parityExceptions: [],
  };

  return { theme, matrixEntries: [] };
}

export function resolveSurfaceStrategyPublic(direction: string) {
  return resolveSurfaceStrategy(direction);
}
