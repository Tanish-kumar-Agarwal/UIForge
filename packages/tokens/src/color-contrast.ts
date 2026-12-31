/**
 * Pure WCAG 2.1 / 2.2 relative luminance and contrast ratio calculation.
 * Supports opaque hex (#rgb/#rrggbb/#rrggbbaa with alpha=1), rgb(), hsl(), and in-gamut oklch().
 * Translucent or out-of-gamut colors return null so callers report UNVERIFIED instead of guessing.
 */

interface RgbTuple {
  r: number;
  g: number;
  b: number;
}

function srgbToLinear(channel: number): number {
  return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
}

function hslToRgb(hDeg: number, s: number, l: number): RgbTuple {
  const h = ((hDeg % 360) + 360) % 360;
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

function oklchToLinearRgb(l: number, c: number, hDeg: number): RgbTuple | null {
  const hRad = (hDeg * Math.PI) / 180;
  const a = c * Math.cos(hRad);
  const b = c * Math.sin(hRad);

  const l_ = l + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = l - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = l - 0.0894841775 * a - 1.291485548 * b;

  const l3 = l_ * l_ * l_;
  const m3 = m_ * m_ * m_;
  const s3 = s_ * s_ * s_;

  const rLin = 4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3;
  const gLin = -1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3;
  const bLin = -0.0041960863 * l3 - 0.7034186147 * m3 + 1.707614701 * s3;

  // Allow tiny numerical epsilon at gamut boundary; reject genuinely out-of-gamut colors.
  const eps = 0.002;
  if (
    rLin < -eps ||
    rLin > 1 + eps ||
    gLin < -eps ||
    gLin > 1 + eps ||
    bLin < -eps ||
    bLin > 1 + eps
  ) {
    return null;
  }
  return {
    r: Math.min(1, Math.max(0, rLin)),
    g: Math.min(1, Math.max(0, gLin)),
    b: Math.min(1, Math.max(0, bLin)),
  };
}

function parseLinearRgb(raw: string): RgbTuple | null {
  const s = raw.trim().toLowerCase();

  if (s.startsWith('#')) {
    const hex = s.slice(1);
    if (hex.length === 3) {
      const r = Number.parseInt(hex[0]! + hex[0]!, 16) / 255;
      const g = Number.parseInt(hex[1]! + hex[1]!, 16) / 255;
      const b = Number.parseInt(hex[2]! + hex[2]!, 16) / 255;
      return { r: srgbToLinear(r), g: srgbToLinear(g), b: srgbToLinear(b) };
    }
    if (hex.length === 6 || hex.length === 8) {
      if (hex.length === 8) {
        const a = Number.parseInt(hex.slice(6, 8), 16) / 255;
        if (a < 0.999) return null;
      }
      const r = Number.parseInt(hex.slice(0, 2), 16) / 255;
      const g = Number.parseInt(hex.slice(2, 4), 16) / 255;
      const b = Number.parseInt(hex.slice(4, 6), 16) / 255;
      return { r: srgbToLinear(r), g: srgbToLinear(g), b: srgbToLinear(b) };
    }
    return null;
  }

  const rgbMatch = /^rgba?\(([^()]+)\)$/.exec(s);
  if (rgbMatch) {
    const body = rgbMatch[1]!.trim();
    const parts = body.includes(',')
      ? body.split(',').map((p) => p.trim())
      : body
          .replace(/\s*\/\s*/, ' ')
          .split(/\s+/)
          .filter(Boolean);
    if (parts.length !== 3 && parts.length !== 4) return null;
    if (parts.length === 4) {
      const a = parts[3]!.endsWith('%')
        ? Number.parseFloat(parts[3]!.slice(0, -1)) / 100
        : Number.parseFloat(parts[3]!);
      if (!Number.isFinite(a) || a < 0.999) return null;
    }
    const ch = parts.slice(0, 3).map((p) => {
      if (p.endsWith('%')) return Number.parseFloat(p.slice(0, -1)) / 100;
      return Number.parseFloat(p) / 255;
    });
    if (ch.some((v) => !Number.isFinite(v) || v < 0 || v > 1)) return null;
    return { r: srgbToLinear(ch[0]!), g: srgbToLinear(ch[1]!), b: srgbToLinear(ch[2]!) };
  }

  const hslMatch = /^hsla?\(([^()]+)\)$/.exec(s);
  if (hslMatch) {
    const body = hslMatch[1]!.trim();
    const parts = body.includes(',')
      ? body.split(',').map((p) => p.trim())
      : body
          .replace(/\s*\/\s*/, ' ')
          .split(/\s+/)
          .filter(Boolean);
    if (parts.length !== 3 && parts.length !== 4) return null;
    if (parts.length === 4) {
      const a = parts[3]!.endsWith('%')
        ? Number.parseFloat(parts[3]!.slice(0, -1)) / 100
        : Number.parseFloat(parts[3]!);
      if (!Number.isFinite(a) || a < 0.999) return null;
    }
    const h = Number.parseFloat(parts[0]!);
    const sat = Number.parseFloat(parts[1]!.slice(0, -1)) / 100;
    const lig = Number.parseFloat(parts[2]!.slice(0, -1)) / 100;
    if (!Number.isFinite(h) || !Number.isFinite(sat) || !Number.isFinite(lig)) return null;
    const rgb = hslToRgb(h, sat, lig);
    return { r: srgbToLinear(rgb.r), g: srgbToLinear(rgb.g), b: srgbToLinear(rgb.b) };
  }

  const oklchMatch = /^oklch\(([^()]+)\)$/.exec(s);
  if (oklchMatch) {
    const parts = oklchMatch[1]!
      .trim()
      .replace(/\s*\/\s*/, ' ')
      .split(/\s+/)
      .filter(Boolean);
    if (parts.length !== 3 && parts.length !== 4) return null;
    if (parts.length === 4) {
      const a = parts[3]!.endsWith('%')
        ? Number.parseFloat(parts[3]!.slice(0, -1)) / 100
        : Number.parseFloat(parts[3]!);
      if (!Number.isFinite(a) || a < 0.999) return null;
    }
    const l = parts[0]!.endsWith('%')
      ? Number.parseFloat(parts[0]!.slice(0, -1)) / 100
      : Number.parseFloat(parts[0]!);
    const c = Number.parseFloat(parts[1]!);
    const h = Number.parseFloat(parts[2]!);
    if (!Number.isFinite(l) || !Number.isFinite(c) || !Number.isFinite(h)) return null;
    return oklchToLinearRgb(l, c, h);
  }

  return null;
}

export function relativeLuminance(color: string): number | null {
  const lin = parseLinearRgb(color);
  if (!lin) return null;
  return 0.2126 * lin.r + 0.7152 * lin.g + 0.0722 * lin.b;
}

export function computeContrastRatio(foreground: string, background: string): number | null {
  const l1 = relativeLuminance(foreground);
  const l2 = relativeLuminance(background);
  if (l1 === null || l2 === null) return null;
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
}

/**
 * Unrounded contrast ratio for strict threshold comparisons (never rounds 4.499 up to 4.50).
 */
export function computeExactContrastRatioLegacy(
  foreground: string,
  background: string,
): number | null {
  const l1 = relativeLuminance(foreground);
  const l2 = relativeLuminance(background);
  if (l1 === null || l2 === null) return null;
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}
