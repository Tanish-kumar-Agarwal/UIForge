/**
 * Pure W3C CSS Color Module Level 4 & Björn Ottosson OKLab / OKLCH Color Science Engine.
 *
 * Standards & caveats:
 * - Linear sRGB <-> OKLab matrices: Björn Ottosson (2020), adopted in CSS Color Module Level 4.
 * - sRGB transfer threshold: 0.04045 (IEC 61966-2-1 / CSS Color 4; WCAG 2.x errata aligned; max diff vs legacy 0.03928 is < 1e-5).
 * - Linear Display P3 <-> Linear sRGB matrices: CSS Color 4 D65 primaries.
 * - Gamut mapping: CSS Color 4 Binary Search with Local MINDE (JND = 0.02 in deltaEOK).
 * - Alpha compositing: CSS standard sRGB source-over compositing against known opaque/translucent backgrounds.
 * - Contrast comparison: STRICT unrounded IEEE-754 ratio; `floorContrastRatio2()` never rounds 4.499 up to 4.50.
 * - CVD simulation: approximate Viénot/Machado linear-sRGB matrix for diagnostics ONLY (never certification).
 */

import type {
  ColorOklab,
  ColorOklch,
  ColorRamp,
  ColorRampStepNumber,
  ColorRampStop,
  ColorRepresentation,
  ColorSourceKind,
  ColorSrgbTuple,
} from '@uiforge/contracts';

export const SRGB_LINEARIZATION_THRESHOLD = 0.04045;
export const OKLCH_GAMUT_JND = 0.02;
const GAMUT_EPSILON = 0.0001;
const FLOAT_GAMUT_TOLERANCE = 1e-5;

export const RAMP_STEPS: ReadonlyArray<ColorRampStepNumber> = [
  50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950,
];

export interface ParsedColor {
  raw: string;
  space: 'srgb' | 'hsl' | 'oklab' | 'oklch' | 'display-p3';
  /** Intended unclipped OKLCH coordinates before any sRGB gamut mapping. */
  oklch: ColorOklch;
  /** Intended unclipped OKLab coordinates. */
  oklab: ColorOklab;
  /** Intended linear sRGB coordinates (may fall outside [0, 1] when wide-gamut). */
  linearSrgb: ColorSrgbTuple;
  /** Intended linear Display P3 coordinates. */
  linearDisplayP3: ColorSrgbTuple;
  alpha: number;
  inSrgbGamut: boolean;
  inDisplayP3Gamut: boolean;
}

export interface GamutMapResult {
  linearSrgb: ColorSrgbTuple;
  srgb: ColorSrgbTuple;
  hex: string;
  mappedOklab: ColorOklab;
  mappedOklch: ColorOklch;
  gamutMapped: boolean;
  deltaE: number;
}

export function normalizeHue(hDeg: number): number {
  if (!Number.isFinite(hDeg)) return 0;
  const mod = ((hDeg % 360) + 360) % 360;
  // Guard -0 or floating-point 360.0
  return mod >= 360 || Object.is(mod, -0) ? 0 : mod;
}

export function round4(n: number): number {
  const r = Number(n.toFixed(4));
  return Object.is(r, -0) ? 0 : r;
}

export function round6(n: number): number {
  const r = Number(n.toFixed(6));
  return Object.is(r, -0) ? 0 : r;
}

export function srgbToLinear(channel: number): number {
  return channel <= SRGB_LINEARIZATION_THRESHOLD
    ? channel / 12.92
    : ((channel + 0.055) / 1.055) ** 2.4;
}

export function linearToSrgb(channel: number): number {
  if (channel <= 0) return 0;
  if (channel >= 1) return 1;
  return channel <= 0.0031308 ? 12.92 * channel : 1.055 * channel ** (1 / 2.4) - 0.055;
}

function clamp01(n: number): number {
  return Math.min(1, Math.max(0, n));
}

export function clampLinearSrgb(rgb: ColorSrgbTuple): ColorSrgbTuple {
  return { r: clamp01(rgb.r), g: clamp01(rgb.g), b: clamp01(rgb.b) };
}

export function isInGamut01(rgb: ColorSrgbTuple, eps = FLOAT_GAMUT_TOLERANCE): boolean {
  return (
    Number.isFinite(rgb.r) &&
    Number.isFinite(rgb.g) &&
    Number.isFinite(rgb.b) &&
    rgb.r >= -eps &&
    rgb.r <= 1 + eps &&
    rgb.g >= -eps &&
    rgb.g <= 1 + eps &&
    rgb.b >= -eps &&
    rgb.b <= 1 + eps
  );
}

/**
 * Converts linear sRGB (D65) -> OKLab using Björn Ottosson (2020) matrices.
 */
export function linearSrgbToOklab(rgb: ColorSrgbTuple): ColorOklab {
  const l = 0.4122214708 * rgb.r + 0.5363325363 * rgb.g + 0.0514459929 * rgb.b;
  const m = 0.2119034982 * rgb.r + 0.6806995451 * rgb.g + 0.1073969566 * rgb.b;
  const s = 0.0883024619 * rgb.r + 0.2817188376 * rgb.g + 0.6299787005 * rgb.b;

  const l_ = Math.cbrt(l);
  const m_ = Math.cbrt(m);
  const s_ = Math.cbrt(s);

  return {
    l: 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_,
    a: 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_,
    b: 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_,
  };
}

/**
 * Converts OKLab -> linear sRGB (D65) using Björn Ottosson (2020) inverse matrices.
 */
export function oklabToLinearSrgb(lab: ColorOklab): ColorSrgbTuple {
  const l_ = lab.l + 0.3963377774 * lab.a + 0.2158037573 * lab.b;
  const m_ = lab.l - 0.1055613458 * lab.a - 0.0638541728 * lab.b;
  const s_ = lab.l - 0.0894841775 * lab.a - 1.291485548 * lab.b;

  const l3 = l_ * l_ * l_;
  const m3 = m_ * m_ * m_;
  const s3 = s_ * s_ * s_;

  return {
    r: 4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3,
    g: -1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3,
    b: -0.0041960863 * l3 - 0.7034186147 * m3 + 1.707614701 * s3,
  };
}

export function oklabToOklch(lab: ColorOklab): ColorOklch {
  const c = Math.hypot(lab.a, lab.b);
  const h = c < 1e-6 ? 0 : normalizeHue((Math.atan2(lab.b, lab.a) * 180) / Math.PI);
  return { l: clamp01(lab.l), c: Math.max(0, c), h };
}

export function oklchToOklab(lch: ColorOklch): ColorOklab {
  const hRad = (normalizeHue(lch.h) * Math.PI) / 180;
  return {
    l: lch.l,
    a: lch.c * Math.cos(hRad),
    b: lch.c * Math.sin(hRad),
  };
}

export function oklchToLinearSrgb(lch: ColorOklch): ColorSrgbTuple {
  return oklabToLinearSrgb(oklchToOklab(lch));
}

/**
 * CSS Color 4 linear Display P3 -> linear sRGB (shared D65 white point).
 */
export function linearDisplayP3ToLinearSrgb(p3: ColorSrgbTuple): ColorSrgbTuple {
  return {
    r: 1.2249401 * p3.r - 0.2249404 * p3.g,
    g: -0.0420569 * p3.r + 1.0420571 * p3.g,
    b: -0.0196376 * p3.r - 0.0786361 * p3.g + 1.0982735 * p3.b,
  };
}

/**
 * CSS Color 4 linear sRGB -> linear Display P3 (shared D65 white point).
 */
export function linearSrgbToLinearDisplayP3(rgb: ColorSrgbTuple): ColorSrgbTuple {
  return {
    r: 0.8224621 * rgb.r + 0.177538 * rgb.g,
    g: 0.0331941 * rgb.r + 0.9668058 * rgb.g,
    b: 0.0170827 * rgb.r + 0.0723974 * rgb.g + 0.9105199 * rgb.b,
  };
}

export function deltaEOK(a: ColorOklab, b: ColorOklab): number {
  return Math.hypot(a.l - b.l, a.a - b.a, a.b - b.b);
}

export function relativeLuminanceFromLinearSrgb(rgb: ColorSrgbTuple): number {
  const r = clamp01(rgb.r);
  const g = clamp01(rgb.g);
  const b = clamp01(rgb.b);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function linearSrgbToHex6(rgb: ColorSrgbTuple): string {
  const r = Math.min(255, Math.max(0, Math.round(linearToSrgb(clamp01(rgb.r)) * 255)));
  const g = Math.min(255, Math.max(0, Math.round(linearToSrgb(clamp01(rgb.g)) * 255)));
  const b = Math.min(255, Math.max(0, Math.round(linearToSrgb(clamp01(rgb.b)) * 255)));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

export function serializeOklchString(lch: ColorOklch, alpha = 1): string {
  const l = round4(clamp01(lch.l));
  const c = round4(Math.max(0, lch.c));
  const h = round4(normalizeHue(lch.h));
  if (alpha < 1) {
    return `oklch(${l} ${c} ${h} / ${round4(clamp01(alpha))})`;
  }
  return `oklch(${l} ${c} ${h})`;
}

export function serializeDisplayP3String(p3Linear: ColorSrgbTuple, alpha = 1): string {
  const r = round4(linearToSrgb(clamp01(p3Linear.r)));
  const g = round4(linearToSrgb(clamp01(p3Linear.g)));
  const b = round4(linearToSrgb(clamp01(p3Linear.b)));
  if (alpha < 1) {
    return `color(display-p3 ${r} ${g} ${b} / ${round4(clamp01(alpha))})`;
  }
  return `color(display-p3 ${r} ${g} ${b})`;
}

function hslToSrgb01(hDeg: number, s: number, l: number): ColorSrgbTuple {
  const h = normalizeHue(hDeg);
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r1 = 0;
  let g1 = 0;
  let b1 = 0;
  if (h < 60) [r1, g1, b1] = [c, x, 0];
  else if (h < 120) [r1, g1, b1] = [x, c, 0];
  else if (h < 180) [r1, g1, b1] = [0, c, x];
  else if (h < 240) [r1, g1, b1] = [0, x, c];
  else if (h < 300) [r1, g1, b1] = [x, 0, c];
  else [r1, g1, b1] = [c, 0, x];
  return { r: r1 + m, g: g1 + m, b: b1 + m };
}

function parseAlphaToken(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (!/^-?(?:\d+\.?\d*|\.\d+)%?$/.test(trimmed)) return null;
  const val = trimmed.endsWith('%')
    ? Number.parseFloat(trimmed.slice(0, -1)) / 100
    : Number.parseFloat(trimmed);
  if (!Number.isFinite(val) || val < 0 || val > 1) return null;
  return val;
}

function parseStrictFloat(raw: string): number | null {
  const trimmed = raw.trim();
  if (!/^-?(?:\d+\.?\d*|\.\d+)$/.test(trimmed)) return null;
  const val = Number.parseFloat(trimmed);
  return Number.isFinite(val) ? val : null;
}

function parseAngleDeg(raw: string): number | null {
  const m = /^(-?(?:\d+\.?\d*|\.\d+))(deg|rad|turn|grad)?$/.exec(raw.trim());
  if (!m) return null;
  const v = Number.parseFloat(m[1]!);
  if (!Number.isFinite(v)) return null;
  switch (m[2] ?? 'deg') {
    case 'deg':
      return v;
    case 'rad':
      return (v * 180) / Math.PI;
    case 'turn':
      return v * 360;
    case 'grad':
      return v * 0.9;
    default:
      return null;
  }
}

function splitColorArgs(body: string): string[] | null {
  const trimmed = body.trim();
  if (!trimmed) return null;
  if (trimmed.includes(',')) {
    return trimmed.split(',').map((p) => p.trim());
  }
  const slashParts = trimmed.split('/');
  if (slashParts.length > 2) return null;
  const main = slashParts[0]!.trim().split(/\s+/).filter(Boolean);
  if (slashParts.length === 2) {
    const a = slashParts[1]!.trim();
    if (!a || /\s/.test(a)) return null;
    return [...main, a];
  }
  return main;
}

/**
 * Strict CSS Color 4 parser supporting hex (#rgb/#rrggbb/#rrggbbaa), rgb/rgba,
 * hsl/hsla, oklab, oklch, color(display-p3 ...), and transparent.
 * Rejects NaN, Infinity, invalid alpha, negative chroma, out-of-range lightness,
 * and ambiguous or malformed tokens.
 */
export function parseColorStrict(raw: string): ParsedColor | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  const s = trimmed.toLowerCase();
  if (!s) return null;

  if (s === 'transparent') {
    const lin = { r: 0, g: 0, b: 0 };
    return {
      raw: trimmed,
      space: 'srgb',
      oklch: { l: 0, c: 0, h: 0 },
      oklab: { l: 0, a: 0, b: 0 },
      linearSrgb: lin,
      linearDisplayP3: lin,
      alpha: 0,
      inSrgbGamut: true,
      inDisplayP3Gamut: true,
    };
  }

  if (s.startsWith('#')) {
    const hex = s.slice(1);
    if (!/^[0-9a-f]+$/.test(hex)) return null;
    let r = 0;
    let g = 0;
    let b = 0;
    let a = 1;
    if (hex.length === 3) {
      r = Number.parseInt(hex[0]! + hex[0]!, 16) / 255;
      g = Number.parseInt(hex[1]! + hex[1]!, 16) / 255;
      b = Number.parseInt(hex[2]! + hex[2]!, 16) / 255;
    } else if (hex.length === 6) {
      r = Number.parseInt(hex.slice(0, 2), 16) / 255;
      g = Number.parseInt(hex.slice(2, 4), 16) / 255;
      b = Number.parseInt(hex.slice(4, 6), 16) / 255;
    } else if (hex.length === 8) {
      r = Number.parseInt(hex.slice(0, 2), 16) / 255;
      g = Number.parseInt(hex.slice(2, 4), 16) / 255;
      b = Number.parseInt(hex.slice(4, 6), 16) / 255;
      a = Number.parseInt(hex.slice(6, 8), 16) / 255;
    } else {
      return null;
    }
    const lin = { r: srgbToLinear(r), g: srgbToLinear(g), b: srgbToLinear(b) };
    const lab = linearSrgbToOklab(lin);
    return {
      raw: trimmed,
      space: 'srgb',
      oklch: oklabToOklch(lab),
      oklab: lab,
      linearSrgb: lin,
      linearDisplayP3: linearSrgbToLinearDisplayP3(lin),
      alpha: a,
      inSrgbGamut: true,
      inDisplayP3Gamut: true,
    };
  }

  const rgbMatch = /^rgba?\(([^()]+)\)$/.exec(s);
  if (rgbMatch) {
    const parts = splitColorArgs(rgbMatch[1]!);
    if (!parts || (parts.length !== 3 && parts.length !== 4)) return null;
    const ch: number[] = [];
    for (let i = 0; i < 3; i++) {
      const p = parts[i]!;
      if (p.endsWith('%')) {
        const v = parseStrictFloat(p.slice(0, -1));
        if (v === null || v < 0 || v > 100) return null;
        ch.push(v / 100);
      } else {
        const v = parseStrictFloat(p);
        if (v === null || v < 0 || v > 255) return null;
        ch.push(v / 255);
      }
    }
    const alpha = parts.length === 4 ? parseAlphaToken(parts[3]!) : 1;
    if (alpha === null) return null;
    const lin = { r: srgbToLinear(ch[0]!), g: srgbToLinear(ch[1]!), b: srgbToLinear(ch[2]!) };
    const lab = linearSrgbToOklab(lin);
    return {
      raw: trimmed,
      space: 'srgb',
      oklch: oklabToOklch(lab),
      oklab: lab,
      linearSrgb: lin,
      linearDisplayP3: linearSrgbToLinearDisplayP3(lin),
      alpha,
      inSrgbGamut: true,
      inDisplayP3Gamut: true,
    };
  }

  const hslMatch = /^hsla?\(([^()]+)\)$/.exec(s);
  if (hslMatch) {
    const parts = splitColorArgs(hslMatch[1]!);
    if (!parts || (parts.length !== 3 && parts.length !== 4)) return null;
    const h = parseAngleDeg(parts[0]!);
    if (h === null || !parts[1]!.endsWith('%') || !parts[2]!.endsWith('%')) return null;
    const sat = parseStrictFloat(parts[1]!.slice(0, -1));
    const lig = parseStrictFloat(parts[2]!.slice(0, -1));
    if (sat === null || lig === null || sat < 0 || sat > 100 || lig < 0 || lig > 100) return null;
    const alpha = parts.length === 4 ? parseAlphaToken(parts[3]!) : 1;
    if (alpha === null) return null;
    const srgb = hslToSrgb01(h, sat / 100, lig / 100);
    const lin = { r: srgbToLinear(srgb.r), g: srgbToLinear(srgb.g), b: srgbToLinear(srgb.b) };
    const lab = linearSrgbToOklab(lin);
    return {
      raw: trimmed,
      space: 'hsl',
      oklch: oklabToOklch(lab),
      oklab: lab,
      linearSrgb: lin,
      linearDisplayP3: linearSrgbToLinearDisplayP3(lin),
      alpha,
      inSrgbGamut: true,
      inDisplayP3Gamut: true,
    };
  }

  const oklabMatch = /^oklab\(([^()]+)\)$/.exec(s);
  if (oklabMatch) {
    const parts = splitColorArgs(oklabMatch[1]!);
    if (!parts || (parts.length !== 3 && parts.length !== 4) || oklabMatch[1]!.includes(',')) {
      return null;
    }
    const l = parts[0]!.endsWith('%')
      ? (() => {
          const v = parseStrictFloat(parts[0]!.slice(0, -1));
          return v === null ? null : v / 100;
        })()
      : parseStrictFloat(parts[0]!);
    const a = parseStrictFloat(parts[1]!);
    const b = parseStrictFloat(parts[2]!);
    if (l === null || a === null || b === null || l < 0 || l > 1) return null;
    if (Math.abs(a) > 0.6 || Math.abs(b) > 0.6) return null;
    const alpha = parts.length === 4 ? parseAlphaToken(parts[3]!) : 1;
    if (alpha === null) return null;
    const lab: ColorOklab = { l, a, b };
    const lin = oklabToLinearSrgb(lab);
    const p3 = linearSrgbToLinearDisplayP3(lin);
    return {
      raw: trimmed,
      space: 'oklab',
      oklch: oklabToOklch(lab),
      oklab: lab,
      linearSrgb: lin,
      linearDisplayP3: p3,
      alpha,
      inSrgbGamut: isInGamut01(lin),
      inDisplayP3Gamut: isInGamut01(p3),
    };
  }

  const oklchMatch = /^oklch\(([^()]+)\)$/.exec(s);
  if (oklchMatch) {
    const parts = splitColorArgs(oklchMatch[1]!);
    if (!parts || (parts.length !== 3 && parts.length !== 4) || oklchMatch[1]!.includes(',')) {
      return null;
    }
    const l = parts[0]!.endsWith('%')
      ? (() => {
          const v = parseStrictFloat(parts[0]!.slice(0, -1));
          return v === null ? null : v / 100;
        })()
      : parseStrictFloat(parts[0]!);
    const c = parseStrictFloat(parts[1]!);
    const h = parseAngleDeg(parts[2]!);
    if (l === null || c === null || h === null || l < 0 || l > 1 || c < 0 || c > 0.6) return null;
    const alpha = parts.length === 4 ? parseAlphaToken(parts[3]!) : 1;
    if (alpha === null) return null;
    const lch: ColorOklch = { l, c, h: normalizeHue(h) };
    const lab = oklchToOklab(lch);
    const lin = oklabToLinearSrgb(lab);
    const p3 = linearSrgbToLinearDisplayP3(lin);
    return {
      raw: trimmed,
      space: 'oklch',
      oklch: lch,
      oklab: lab,
      linearSrgb: lin,
      linearDisplayP3: p3,
      alpha,
      inSrgbGamut: isInGamut01(lin),
      inDisplayP3Gamut: isInGamut01(p3),
    };
  }

  const p3Match = /^color\(\s*display-p3\s+([^()]+)\)$/.exec(s);
  if (p3Match) {
    const parts = splitColorArgs(p3Match[1]!);
    if (!parts || (parts.length !== 3 && parts.length !== 4) || p3Match[1]!.includes(',')) {
      return null;
    }
    const ch: number[] = [];
    for (let i = 0; i < 3; i++) {
      const v = parseStrictFloat(parts[i]!);
      if (v === null || v < 0 || v > 1) return null;
      ch.push(v);
    }
    const alpha = parts.length === 4 ? parseAlphaToken(parts[3]!) : 1;
    if (alpha === null) return null;
    const p3Lin = { r: srgbToLinear(ch[0]!), g: srgbToLinear(ch[1]!), b: srgbToLinear(ch[2]!) };
    const srgbLin = linearDisplayP3ToLinearSrgb(p3Lin);
    const lab = linearSrgbToOklab(srgbLin);
    return {
      raw: trimmed,
      space: 'display-p3',
      oklch: oklabToOklch(lab),
      oklab: lab,
      linearSrgb: srgbLin,
      linearDisplayP3: p3Lin,
      alpha,
      inSrgbGamut: isInGamut01(srgbLin),
      inDisplayP3Gamut: true,
    };
  }

  return null;
}

/**
 * Official W3C CSS Color Module Level 4 Binary Search Gamut Mapping with Local MINDE
 * (JND = 0.02 in deltaEOK). Reduces chroma while holding L and H fixed to avoid hue distortion.
 */
export function gamutMapOklchToSrgb(origin: ColorOklch): GamutMapResult {
  const l = clamp01(origin.l);
  const c = Math.max(0, origin.c);
  const h = normalizeHue(origin.h);
  const originLch: ColorOklch = { l, c, h };
  const originLab = oklchToOklab(originLch);

  if (l >= 1) {
    const white = { r: 1, g: 1, b: 1 };
    const mappedLab = linearSrgbToOklab(white);
    return {
      linearSrgb: white,
      srgb: white,
      hex: '#ffffff',
      mappedOklab: mappedLab,
      mappedOklch: { l: 1, c: 0, h: 0 },
      gamutMapped: c > 0.0001 || origin.l > 1,
      deltaE: deltaEOK(originLab, mappedLab),
    };
  }
  if (l <= 0) {
    const black = { r: 0, g: 0, b: 0 };
    const mappedLab = linearSrgbToOklab(black);
    return {
      linearSrgb: black,
      srgb: black,
      hex: '#000000',
      mappedOklab: mappedLab,
      mappedOklch: { l: 0, c: 0, h: 0 },
      gamutMapped: c > 0.0001 || origin.l < 0,
      deltaE: deltaEOK(originLab, mappedLab),
    };
  }

  const directLin = oklabToLinearSrgb(originLab);
  if (isInGamut01(directLin)) {
    const clamped = clampLinearSrgb(directLin);
    const hex = linearSrgbToHex6(clamped);
    return {
      linearSrgb: clamped,
      srgb: {
        r: linearToSrgb(clamped.r),
        g: linearToSrgb(clamped.g),
        b: linearToSrgb(clamped.b),
      },
      hex,
      mappedOklab: originLab,
      mappedOklch: originLch,
      gamutMapped: false,
      deltaE: 0,
    };
  }

  // Official W3C CSS Color Module Level 4 §14.2.2 initial local-MINDE check:
  // If direct clipping is already within 1 JND (0.02 deltaEOK), return clipped immediately.
  let clipped = clampLinearSrgb(directLin);
  const initialClippedLab = linearSrgbToOklab(clipped);
  const initialE = deltaEOK(initialClippedLab, originLab);
  if (initialE < OKLCH_GAMUT_JND) {
    return {
      linearSrgb: clipped,
      srgb: {
        r: linearToSrgb(clipped.r),
        g: linearToSrgb(clipped.g),
        b: linearToSrgb(clipped.b),
      },
      hex: linearSrgbToHex6(clipped),
      mappedOklab: initialClippedLab,
      mappedOklch: oklabToOklch(initialClippedLab),
      gamutMapped: true,
      deltaE: initialE,
    };
  }

  let min = 0;
  let max = c;
  let minInGamut = true;
  let iter = 0;

  while (max - min > GAMUT_EPSILON && iter++ < 32) {
    const chroma = (min + max) / 2;
    const currentLab = oklchToOklab({ l, c: chroma, h });
    const currentLin = oklabToLinearSrgb(currentLab);

    if (minInGamut && isInGamut01(currentLin)) {
      min = chroma;
      continue;
    }
    clipped = clampLinearSrgb(currentLin);
    const clippedLab = linearSrgbToOklab(clipped);
    const e = deltaEOK(clippedLab, currentLab);
    if (e < OKLCH_GAMUT_JND) {
      if (OKLCH_GAMUT_JND - e < GAMUT_EPSILON) {
        return {
          linearSrgb: clipped,
          srgb: {
            r: linearToSrgb(clipped.r),
            g: linearToSrgb(clipped.g),
            b: linearToSrgb(clipped.b),
          },
          hex: linearSrgbToHex6(clipped),
          mappedOklab: clippedLab,
          mappedOklch: oklabToOklch(clippedLab),
          gamutMapped: true,
          deltaE: deltaEOK(originLab, clippedLab),
        };
      }
      minInGamut = false;
      min = chroma;
    } else {
      max = chroma;
    }
  }

  const finalLin = isInGamut01(oklabToLinearSrgb(oklchToOklab({ l, c: min, h })))
    ? clampLinearSrgb(oklabToLinearSrgb(oklchToOklab({ l, c: min, h })))
    : clipped;
  const finalLab = linearSrgbToOklab(finalLin);
  return {
    linearSrgb: finalLin,
    srgb: {
      r: linearToSrgb(finalLin.r),
      g: linearToSrgb(finalLin.g),
      b: linearToSrgb(finalLin.b),
    },
    hex: linearSrgbToHex6(finalLin),
    mappedOklab: finalLab,
    mappedOklch: oklabToOklch(finalLab),
    gamutMapped: true,
    deltaE: deltaEOK(originLab, finalLab),
  };
}

/**
 * Standard CSS source-over alpha compositing in gamma-encoded sRGB.
 * Matches browser painting of translucent colors over known opaque/translucent backgrounds.
 */
export function compositeSrgbOver(
  fgSrgb: ColorSrgbTuple,
  fgAlpha: number,
  bgSrgb: ColorSrgbTuple,
  bgAlpha = 1,
): { srgb: ColorSrgbTuple; linearSrgb: ColorSrgbTuple; alpha: number; hex: string } | null {
  if (
    !Number.isFinite(fgAlpha) ||
    !Number.isFinite(bgAlpha) ||
    fgAlpha < 0 ||
    fgAlpha > 1 ||
    bgAlpha < 0 ||
    bgAlpha > 1
  ) {
    return null;
  }
  const outA = fgAlpha + bgAlpha * (1 - fgAlpha);
  if (outA <= 1e-9) {
    return {
      srgb: { r: 0, g: 0, b: 0 },
      linearSrgb: { r: 0, g: 0, b: 0 },
      alpha: 0,
      hex: '#000000',
    };
  }
  const r = clamp01((fgSrgb.r * fgAlpha + bgSrgb.r * bgAlpha * (1 - fgAlpha)) / outA);
  const g = clamp01((fgSrgb.g * fgAlpha + bgSrgb.g * bgAlpha * (1 - fgAlpha)) / outA);
  const b = clamp01((fgSrgb.b * fgAlpha + bgSrgb.b * bgAlpha * (1 - fgAlpha)) / outA);
  const lin = { r: srgbToLinear(r), g: srgbToLinear(g), b: srgbToLinear(b) };
  return {
    srgb: { r, g, b },
    linearSrgb: lin,
    alpha: outA,
    hex: linearSrgbToHex6(lin),
  };
}

/**
 * Computes STRICT UNROUNDED WCAG 2.2 relative luminance contrast ratio.
 * Never returns a rounded value; translucent colors return null unless composited explicitly.
 */
export function computeExactContrastRatio(fg: string, bg: string): number | null {
  const f = parseColorStrict(fg);
  const b = parseColorStrict(bg);
  if (!f || !b) return null;
  if (f.alpha < 0.9999 || b.alpha < 0.9999) return null;
  if (!f.inSrgbGamut || !b.inSrgbGamut) return null;
  const l1 = relativeLuminanceFromLinearSrgb(f.linearSrgb);
  const l2 = relativeLuminanceFromLinearSrgb(b.linearSrgb);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

/**
 * Floors a contrast ratio to 2 decimals for display so a failing ratio like 4.498
 * displays as 4.49 (never falsely rounded up to 4.50).
 */
export function floorContrastRatio2(exactRatio: number): number {
  if (!Number.isFinite(exactRatio) || exactRatio < 0) return 0;
  return Math.floor((exactRatio + 1e-12) * 100) / 100;
}

export function meetsContrastThreshold(exactRatio: number, requiredRatio: number): boolean {
  return (
    Number.isFinite(exactRatio) && Number.isFinite(requiredRatio) && exactRatio >= requiredRatio
  );
}

export function toColorRepresentation(
  raw: string,
  options: { includeDisplayP3?: boolean; fallbackReason?: string } = {},
): ColorRepresentation {
  const parsed = parseColorStrict(raw);
  if (!parsed) {
    throw new Error(`Invalid color syntax: '${raw}'.`);
  }
  const mapped = gamutMapOklchToSrgb(parsed.oklch);
  const hexParsed = parseColorStrict(mapped.hex)!;
  const lum = relativeLuminanceFromLinearSrgb(hexParsed.linearSrgb);

  const lchOut: ColorOklch = {
    l: round4(clamp01(mapped.mappedOklch.l)),
    c: round4(Math.max(0, mapped.mappedOklch.c)),
    h: round4(normalizeHue(mapped.mappedOklch.h)),
  };
  const labOut: ColorOklab = {
    l: round4(clamp01(mapped.mappedOklab.l)),
    a: round4(Math.min(0.6, Math.max(-0.6, mapped.mappedOklab.a))),
    b: round4(Math.min(0.6, Math.max(-0.6, mapped.mappedOklab.b))),
  };
  const intendedOut: ColorOklch = {
    l: round4(clamp01(parsed.oklch.l)),
    c: round4(Math.min(0.6, Math.max(0, parsed.oklch.c))),
    h: round4(normalizeHue(parsed.oklch.h)),
  };

  return {
    raw: parsed.raw,
    oklch: lchOut,
    oklab: labOut,
    srgb: {
      r: round4(linearToSrgb(hexParsed.linearSrgb.r)),
      g: round4(linearToSrgb(hexParsed.linearSrgb.g)),
      b: round4(linearToSrgb(hexParsed.linearSrgb.b)),
    },
    hex: mapped.hex,
    alpha: round4(parsed.alpha),
    relativeLuminance: round6(lum),
    inSrgbGamut: parsed.inSrgbGamut,
    gamutMappedToSrgb: mapped.gamutMapped,
    deltaEFromIntended: round4(mapped.deltaE),
    ...(mapped.gamutMapped ? { intendedOklch: intendedOut } : {}),
    ...(options.includeDisplayP3 || parsed.space === 'display-p3'
      ? {
          displayP3: {
            r: round4(linearToSrgb(clamp01(parsed.linearDisplayP3.r))),
            g: round4(linearToSrgb(clamp01(parsed.linearDisplayP3.g))),
            b: round4(linearToSrgb(clamp01(parsed.linearDisplayP3.b))),
            inGamut: parsed.inDisplayP3Gamut,
          },
        }
      : {}),
    ...(mapped.gamutMapped
      ? {
          fallbackReason:
            options.fallbackReason ??
            'Wide-gamut color mapped to sRGB via W3C CSS Color 4 OKLCH binary-search MINDE (JND 0.02).',
        }
      : {}),
  };
}

/**
 * Generates an 11-stop perceptual tonal ramp (50..950) with monotonic OKLCH lightness,
 * bell-curve chroma envelope, controlled gamut mapping, and verified sRGB hex outputs.
 */
export function generateOklchRamp(params: {
  role: string;
  label: string;
  baseHue: number;
  maxChroma: number;
  source: ColorSourceKind;
  userApproved: boolean;
  /** Optional custom chroma curve factor per step (0..1.2) for restrained/neutral ramps. */
  chromaEnvelope?: 'standard' | 'restrained' | 'neutral';
}): ColorRamp {
  const hue = normalizeHue(params.baseHue);
  const maxC = Math.min(0.32, Math.max(0, params.maxChroma));
  const envelope = params.chromaEnvelope ?? 'standard';

  // Monotonically descending perceptual lightness ladder (50 lightest -> 950 darkest)
  const lightnessByStep: Record<ColorRampStepNumber, number> = {
    50: 0.975,
    100: 0.94,
    200: 0.875,
    300: 0.785,
    400: 0.68,
    500: 0.58,
    600: 0.485,
    700: 0.395,
    800: 0.31,
    900: 0.235,
    950: 0.175,
  };

  const chromaWeights: Record<ColorRampStepNumber, number> =
    envelope === 'neutral'
      ? {
          50: 0.35,
          100: 0.45,
          200: 0.6,
          300: 0.7,
          400: 0.8,
          500: 0.85,
          600: 0.8,
          700: 0.75,
          800: 0.7,
          900: 0.65,
          950: 0.6,
        }
      : envelope === 'restrained'
        ? {
            50: 0.12,
            100: 0.24,
            200: 0.45,
            300: 0.68,
            400: 0.88,
            500: 1.0,
            600: 0.94,
            700: 0.82,
            800: 0.66,
            900: 0.48,
            950: 0.34,
          }
        : {
            50: 0.1,
            100: 0.2,
            200: 0.42,
            300: 0.66,
            400: 0.88,
            500: 1.0,
            600: 0.96,
            700: 0.86,
            800: 0.7,
            900: 0.52,
            950: 0.38,
          };

  const stops: ColorRampStop[] = RAMP_STEPS.map((step) => {
    const l = lightnessByStep[step];
    const intended: ColorOklch = {
      l,
      c: round4(maxC * chromaWeights[step]),
      h: hue,
    };
    const mapped = gamutMapOklchToSrgb(intended);
    const hexParsed = parseColorStrict(mapped.hex)!;
    return {
      step,
      oklch: {
        l: round4(clamp01(mapped.mappedOklch.l)),
        c: round4(Math.max(0, mapped.mappedOklch.c)),
        h: round4(normalizeHue(mapped.mappedOklch.h)),
      },
      hex: mapped.hex,
      relativeLuminance: round6(relativeLuminanceFromLinearSrgb(hexParsed.linearSrgb)),
      inSrgbGamut: !mapped.gamutMapped,
      gamutMapped: mapped.gamutMapped,
      ...(mapped.gamutMapped ? { intendedOklch: intended } : {}),
    };
  });

  return {
    role: params.role,
    label: params.label,
    source: params.source,
    userApproved: params.userApproved,
    baseHue: round4(hue),
    maxChroma: round4(maxC),
    stops,
  };
}

/**
 * Deterministic binary search adjusting OKLCH lightness (with gamut mapping + final
 * quantized 6-digit hex verification) so the resulting color achieves >= requiredRatio
 * against `againstHex` while preserving hue and brand character as closely as possible.
 */
export function findAccessibleColorForBg(params: {
  baseOklch: ColorOklch;
  againstHex: string;
  requiredRatio: number;
  direction?: 'darker' | 'lighter' | 'auto';
}): { hex: string; oklch: ColorOklch; exactRatio: number; satisfied: boolean } {
  const bg = parseColorStrict(params.againstHex);
  if (!bg) {
    throw new Error(`Invalid background color '${params.againstHex}'.`);
  }
  const bgLum = relativeLuminanceFromLinearSrgb(bg.linearSrgb);
  const pickDir: 'darker' | 'lighter' =
    params.direction && params.direction !== 'auto'
      ? params.direction
      : bgLum > 0.45
        ? 'darker'
        : 'lighter';

  const evalCandidate = (l: number) => {
    const mapped = gamutMapOklchToSrgb({
      l: clamp01(l),
      c: params.baseOklch.c,
      h: params.baseOklch.h,
    });
    const ratio = computeExactContrastRatio(mapped.hex, params.againstHex) ?? 0;
    return { hex: mapped.hex, oklch: mapped.mappedOklch, exactRatio: ratio };
  };

  // First check original color as-is (after gamut mapping to serialized hex)
  const initial = evalCandidate(params.baseOklch.l);
  if (meetsContrastThreshold(initial.exactRatio, params.requiredRatio)) {
    return { ...initial, satisfied: true };
  }

  let best = initial;
  const searchDirection = (dir: 'darker' | 'lighter') => {
    let low = dir === 'darker' ? 0 : params.baseOklch.l;
    let high = dir === 'darker' ? params.baseOklch.l : 1;
    let found: { hex: string; oklch: ColorOklch; exactRatio: number } | null = null;
    for (let i = 0; i < 24; i++) {
      const mid = (low + high) / 2;
      const cand = evalCandidate(mid);
      if (meetsContrastThreshold(cand.exactRatio, params.requiredRatio)) {
        found = cand;
        if (dir === 'darker')
          low = mid; // stay as close to original L as possible
        else high = mid;
      } else {
        if (dir === 'darker') high = mid;
        else low = mid;
      }
    }
    return found;
  };

  const primaryHit = searchDirection(pickDir);
  if (primaryHit) return { ...primaryHit, satisfied: true };

  // Fallback opposite direction before reporting unsatisfied
  const altHit = searchDirection(pickDir === 'darker' ? 'lighter' : 'darker');
  if (altHit) return { ...altHit, satisfied: true };

  const edge = evalCandidate(pickDir === 'darker' ? 0 : 1);
  if (edge.exactRatio > best.exactRatio) best = edge;
  return { ...best, satisfied: false };
}

/**
 * Picks whichever ink (`lightInk` or `darkInk`) achieves higher contrast over `bgHex`.
 */
export function pickBestInkOnSurface(
  bgHex: string,
  darkInkHex = '#111318',
  lightInkHex = '#f8fafc',
): { hex: string; exactRatio: number } {
  const darkRatio = computeExactContrastRatio(darkInkHex, bgHex) ?? 0;
  const lightRatio = computeExactContrastRatio(lightInkHex, bgHex) ?? 0;
  return lightRatio >= darkRatio
    ? { hex: lightInkHex, exactRatio: lightRatio }
    : { hex: darkInkHex, exactRatio: darkRatio };
}

/**
 * Approximate CVD simulation matrices in linear sRGB (Viénot et al. 1999 style).
 * Strictly for supporting diagnostics — NEVER definitive accessibility certification.
 */
export function simulateCvdLinearSrgb(
  rgb: ColorSrgbTuple,
  type: 'protanopia' | 'deuteranopia' | 'tritanopia',
): ColorSrgbTuple {
  const r = clamp01(rgb.r);
  const g = clamp01(rgb.g);
  const b = clamp01(rgb.b);
  if (type === 'protanopia') {
    return clampLinearSrgb({
      r: 0.152286 * r + 1.052583 * g - 0.204868 * b,
      g: 0.114503 * r + 0.786281 * g + 0.099216 * b,
      b: -0.003882 * r - 0.048116 * g + 1.051998 * b,
    });
  }
  if (type === 'deuteranopia') {
    return clampLinearSrgb({
      r: 0.367322 * r + 0.860646 * g - 0.227968 * b,
      g: 0.280085 * r + 0.672501 * g + 0.047413 * b,
      b: -0.01182 * r + 0.04294 * g + 0.968881 * b,
    });
  }
  return clampLinearSrgb({
    r: 1.255528 * r - 0.076749 * g - 0.178779 * b,
    g: -0.078411 * r + 0.930809 * g + 0.147602 * b,
    b: 0.004733 * r + 0.691367 * g + 0.3039 * b,
  });
}

export function simulateCvdDeltaEOK(
  hexA: string,
  hexB: string,
  type: 'protanopia' | 'deuteranopia' | 'tritanopia',
): { original: number; simulated: number } | null {
  const a = parseColorStrict(hexA);
  const b = parseColorStrict(hexB);
  if (!a || !b) return null;
  const orig = deltaEOK(a.oklab, b.oklab);
  const sa = linearSrgbToOklab(simulateCvdLinearSrgb(a.linearSrgb, type));
  const sb = linearSrgbToOklab(simulateCvdLinearSrgb(b.linearSrgb, type));
  return { original: round4(orig), simulated: round4(deltaEOK(sa, sb)) };
}
