import {
  DtcgTokenTypeSchema,
  type DesignTokenArchitecture,
  type DtcgTokenType,
  type TokenDefinition,
  type TokenValidationIssue,
  type TokenValue,
} from '@uiforge/contracts';
import {
  gamutMapOklchToSrgb,
  linearToSrgb,
  normalizeHue,
  parseColorStrict,
  round4 as colorRound4,
} from './color/science.js';
import type {
  DtcgExportResult,
  DtcgValidationMode,
  DtcgValidationOptions,
  DtcgValidationResult,
} from './types.js';
import {
  DURATION_REGEX,
  checkSafeTokenString,
  extractAliasTarget,
  hasForbiddenPathSegment,
  parseDimensionToPx,
  parseDurationToMs,
  validateLiteralValueForType,
} from './utils.js';

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * Official DTCG 2025.10 Color Module color spaces (aligned with CSS Color Module Level 4).
 */
export const DTCG_2025_10_COLOR_SPACES = new Set([
  'srgb',
  'srgb-linear',
  'display-p3',
  'a98-rgb',
  'prophoto-rgb',
  'rec2020',
  'xyz',
  'xyz-d50',
  'xyz-d65',
  'hsl',
  'hwb',
  'lab',
  'lch',
  'oklab',
  'oklch',
]);

/**
 * Official DTCG 2025.10 Format Module strokeStyle keywords used by `border.style`.
 * Note: CSS `'none'` is NOT part of DTCG strokeStyle keyword enum.
 */
const DTCG_STROKE_STYLES = new Set([
  'solid',
  'dashed',
  'dotted',
  'double',
  'groove',
  'ridge',
  'outset',
  'inset',
]);

const DTCG_DIMENSION_UNITS = new Set(['px', 'rem']);
const DTCG_DURATION_UNITS = new Set(['ms', 's']);
const DTCG_6_DIGIT_HEX_REGEX = /^#[0-9a-fA-F]{6}$/;

const FONT_WEIGHT_KEYWORDS = new Set([
  'thin',
  'hairline',
  'extra-light',
  'ultra-light',
  'light',
  'normal',
  'regular',
  'book',
  'medium',
  'semi-bold',
  'demi-bold',
  'bold',
  'extra-bold',
  'ultra-bold',
  'black',
  'heavy',
]);

function round4(n: number): number {
  return Number(n.toFixed(4));
}

function to2Hex(channel01: number): string {
  const clamped = Math.min(255, Math.max(0, Math.round(channel01 * 255)));
  return clamped.toString(16).padStart(2, '0');
}

function hslToSrgb(hDeg: number, s: number, l: number): [number, number, number] {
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
  return [r1 + m, g1 + m, b1 + m];
}

/**
 * Converts a validated CSS color literal into an official DTCG 2025.10 Color Module object:
 * `{ colorSpace, components, alpha?, hex? }` (where `hex` is strictly 6-digit `#rrggbb`).
 */
export function toDtcgColorObject(raw: string): Record<string, unknown> | null {
  const s = raw.trim().toLowerCase();

  if (s === 'transparent') {
    return { colorSpace: 'srgb', components: [0, 0, 0], alpha: 0, hex: '#000000' };
  }

  if (s.startsWith('#')) {
    const hex = s.slice(1);
    if (hex.length === 3) {
      const rr = hex[0]! + hex[0]!;
      const gg = hex[1]! + hex[1]!;
      const bb = hex[2]! + hex[2]!;
      const r = Number.parseInt(rr, 16) / 255;
      const g = Number.parseInt(gg, 16) / 255;
      const b = Number.parseInt(bb, 16) / 255;
      return {
        colorSpace: 'srgb',
        components: [round4(r), round4(g), round4(b)],
        hex: `#${rr}${gg}${bb}`,
      };
    }
    if (hex.length === 6) {
      const r = Number.parseInt(hex.slice(0, 2), 16) / 255;
      const g = Number.parseInt(hex.slice(2, 4), 16) / 255;
      const b = Number.parseInt(hex.slice(4, 6), 16) / 255;
      return {
        colorSpace: 'srgb',
        components: [round4(r), round4(g), round4(b)],
        hex: `#${hex}`,
      };
    }
    if (hex.length === 8) {
      const r = Number.parseInt(hex.slice(0, 2), 16) / 255;
      const g = Number.parseInt(hex.slice(2, 4), 16) / 255;
      const b = Number.parseInt(hex.slice(4, 6), 16) / 255;
      const a = Number.parseInt(hex.slice(6, 8), 16) / 255;
      return {
        colorSpace: 'srgb',
        components: [round4(r), round4(g), round4(b)],
        ...(a < 1 ? { alpha: round4(a) } : {}),
        hex: `#${hex.slice(0, 6)}`,
      };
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
    const ch = parts.slice(0, 3).map((p) => {
      if (p.endsWith('%')) return Number.parseFloat(p.slice(0, -1)) / 100;
      return Number.parseFloat(p) / 255;
    });
    if (ch.some((v) => !Number.isFinite(v) || v < 0 || v > 1)) return null;
    const alpha =
      parts.length === 4
        ? parts[3]!.endsWith('%')
          ? Number.parseFloat(parts[3]!.slice(0, -1)) / 100
          : Number.parseFloat(parts[3]!)
        : 1;
    if (!Number.isFinite(alpha) || alpha < 0 || alpha > 1) return null;
    return {
      colorSpace: 'srgb',
      components: [round4(ch[0]!), round4(ch[1]!), round4(ch[2]!)],
      ...(alpha < 1 ? { alpha: round4(alpha) } : {}),
      hex: `#${to2Hex(ch[0]!)}${to2Hex(ch[1]!)}${to2Hex(ch[2]!)}`,
    };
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
    const h = Number.parseFloat(parts[0]!);
    const sat = Number.parseFloat(parts[1]!.slice(0, -1));
    const lig = Number.parseFloat(parts[2]!.slice(0, -1));
    if (!Number.isFinite(h) || !Number.isFinite(sat) || !Number.isFinite(lig)) return null;
    const alpha =
      parts.length === 4
        ? parts[3]!.endsWith('%')
          ? Number.parseFloat(parts[3]!.slice(0, -1)) / 100
          : Number.parseFloat(parts[3]!)
        : 1;
    if (!Number.isFinite(alpha) || alpha < 0 || alpha > 1) return null;
    const [r, g, b] = hslToSrgb(h, sat / 100, lig / 100);
    return {
      colorSpace: 'hsl',
      components: [round4(((h % 360) + 360) % 360), round4(sat), round4(lig)],
      ...(alpha < 1 ? { alpha: round4(alpha) } : {}),
      hex: `#${to2Hex(r)}${to2Hex(g)}${to2Hex(b)}`,
    };
  }

  const oklchMatch = /^oklch\(([^()]+)\)$/.exec(s);
  if (oklchMatch) {
    const parsed = parseColorStrict(s);
    if (!parsed) return null;
    const mapped = gamutMapOklchToSrgb(parsed.oklch);
    return {
      colorSpace: 'oklch',
      components: [
        colorRound4(parsed.oklch.l),
        colorRound4(parsed.oklch.c),
        colorRound4(normalizeHue(parsed.oklch.h)),
      ],
      ...(parsed.alpha < 1 ? { alpha: colorRound4(parsed.alpha) } : {}),
      hex: mapped.hex,
    };
  }

  const oklabMatch = /^oklab\(([^()]+)\)$/.exec(s);
  if (oklabMatch) {
    const parsed = parseColorStrict(s);
    if (!parsed) return null;
    const mapped = gamutMapOklchToSrgb(parsed.oklch);
    return {
      colorSpace: 'oklab',
      components: [
        colorRound4(parsed.oklab.l),
        colorRound4(parsed.oklab.a),
        colorRound4(parsed.oklab.b),
      ],
      ...(parsed.alpha < 1 ? { alpha: colorRound4(parsed.alpha) } : {}),
      hex: mapped.hex,
    };
  }

  const p3Match = /^color\(\s*display-p3\s+([^()]+)\)$/.exec(s);
  if (p3Match) {
    const parsed = parseColorStrict(s);
    if (!parsed) return null;
    const mapped = gamutMapOklchToSrgb(parsed.oklch);
    return {
      colorSpace: 'display-p3',
      components: [
        colorRound4(linearToSrgb(parsed.linearDisplayP3.r)),
        colorRound4(linearToSrgb(parsed.linearDisplayP3.g)),
        colorRound4(linearToSrgb(parsed.linearDisplayP3.b)),
      ],
      ...(parsed.alpha < 1 ? { alpha: colorRound4(parsed.alpha) } : {}),
      hex: mapped.hex,
    };
  }

  return null;
}

/**
 * Converts a `px` or `rem` dimension string into an official DTCG 2025.10 object:
 * `{ value: number, unit: 'px' | 'rem' }`. Returns `null` for non-portable CSS units (`ch`, `vw`, `cqi`, etc.).
 */
export function toDtcgDimensionObject(raw: string): { value: number; unit: 'px' | 'rem' } | null {
  const match = /^(-?(?:\d+\.?\d*|\.\d+))(px|rem)$/.exec(raw.trim());
  if (!match) return null;
  const value = Number.parseFloat(match[1]!);
  if (!Number.isFinite(value)) return null;
  return { value, unit: match[2] as 'px' | 'rem' };
}

/**
 * Converts an `ms` or `s` duration string into an official DTCG 2025.10 object:
 * `{ value: number, unit: 'ms' | 's' }`.
 */
export function toDtcgDurationObject(raw: string): { value: number; unit: 'ms' | 's' } | null {
  const match = DURATION_REGEX.exec(raw.trim());
  if (!match) return null;
  const value = Number.parseFloat(match[1]!);
  if (!Number.isFinite(value) || value < 0) return null;
  return { value, unit: match[2] as 'ms' | 's' };
}

export function serializeValueToDtcg202510(
  type: DtcgTokenType,
  value: TokenValue,
  tokenPath: string,
): unknown {
  if (typeof value === 'string' && extractAliasTarget(value)) {
    return value;
  }
  switch (type) {
    case 'color': {
      const converted = typeof value === 'string' ? toDtcgColorObject(value) : null;
      if (!converted) {
        throw new Error(
          `Token '${tokenPath}' value '${String(value)}' cannot be converted to DTCG 2025.10 Color Module format.`,
        );
      }
      return converted;
    }
    case 'dimension': {
      const converted = typeof value === 'string' ? toDtcgDimensionObject(value) : null;
      if (!converted) {
        throw new Error(
          `Token '${tokenPath}' value '${String(value)}' uses a unit outside DTCG 2025.10 dimension units ('px' | 'rem').`,
        );
      }
      return converted;
    }
    case 'duration': {
      const converted = typeof value === 'string' ? toDtcgDurationObject(value) : null;
      if (!converted) {
        throw new Error(
          `Token '${tokenPath}' value '${String(value)}' cannot be converted to DTCG 2025.10 duration format ('ms' | 's').`,
        );
      }
      return converted;
    }
    case 'shadow': {
      if (
        typeof value !== 'object' ||
        value === null ||
        Array.isArray(value) ||
        !('blur' in value)
      ) {
        throw new Error(`Token '${tokenPath}' has invalid shadow structure.`);
      }
      const color = extractAliasTarget(value.color) ? value.color : toDtcgColorObject(value.color);
      const offsetX = extractAliasTarget(value.offsetX)
        ? value.offsetX
        : toDtcgDimensionObject(value.offsetX);
      const offsetY = extractAliasTarget(value.offsetY)
        ? value.offsetY
        : toDtcgDimensionObject(value.offsetY);
      const blur = extractAliasTarget(value.blur) ? value.blur : toDtcgDimensionObject(value.blur);
      const spread = extractAliasTarget(value.spread)
        ? value.spread
        : toDtcgDimensionObject(value.spread);
      if (!color || !offsetX || !offsetY || !blur || !spread) {
        throw new Error(
          `Shadow token '${tokenPath}' contains values outside DTCG 2025.10 Color/Dimension format.`,
        );
      }
      return {
        color,
        offsetX,
        offsetY,
        blur,
        spread,
        ...(value.inset !== undefined ? { inset: value.inset } : {}),
      };
    }
    case 'border': {
      if (
        typeof value !== 'object' ||
        value === null ||
        Array.isArray(value) ||
        !('style' in value)
      ) {
        throw new Error(`Token '${tokenPath}' has invalid border structure.`);
      }
      const color = extractAliasTarget(value.color) ? value.color : toDtcgColorObject(value.color);
      const width = extractAliasTarget(value.width)
        ? value.width
        : toDtcgDimensionObject(value.width);
      if (!color || !width) {
        throw new Error(
          `Border token '${tokenPath}' contains values outside DTCG 2025.10 Color/Dimension format.`,
        );
      }
      if (!DTCG_STROKE_STYLES.has(value.style)) {
        throw new Error(
          `Border token '${tokenPath}' style '${value.style}' is not a valid DTCG 2025.10 strokeStyle keyword.`,
        );
      }
      return { color, width, style: value.style };
    }
    case 'transition': {
      if (
        typeof value !== 'object' ||
        value === null ||
        Array.isArray(value) ||
        !('timingFunction' in value)
      ) {
        throw new Error(`Token '${tokenPath}' has invalid transition structure.`);
      }
      const duration = extractAliasTarget(value.duration)
        ? value.duration
        : toDtcgDurationObject(value.duration);
      const delay = extractAliasTarget(value.delay)
        ? value.delay
        : toDtcgDurationObject(value.delay);
      if (!duration || !delay) {
        throw new Error(
          `Transition token '${tokenPath}' contains duration/delay outside DTCG 2025.10 format.`,
        );
      }
      return { duration, delay, timingFunction: value.timingFunction };
    }
    case 'typography': {
      if (
        typeof value !== 'object' ||
        value === null ||
        Array.isArray(value) ||
        !('lineHeight' in value)
      ) {
        throw new Error(`Token '${tokenPath}' has invalid typography structure.`);
      }
      const fontSize = extractAliasTarget(value.fontSize)
        ? value.fontSize
        : toDtcgDimensionObject(value.fontSize);
      const letterSpacing = extractAliasTarget(value.letterSpacing)
        ? value.letterSpacing
        : toDtcgDimensionObject(value.letterSpacing);
      if (!fontSize || !letterSpacing) {
        throw new Error(
          `Typography token '${tokenPath}' contains fontSize/letterSpacing outside DTCG 2025.10 dimension units ('px' | 'rem').`,
        );
      }
      return {
        fontFamily: value.fontFamily,
        fontSize,
        fontWeight: value.fontWeight,
        letterSpacing,
        lineHeight: value.lineHeight,
      };
    }
    default:
      return value;
  }
}

/**
 * Exports a canonical DesignTokenArchitecture into an official DTCG 2025.10
 * Format & Color Module-compliant JSON document using structured objects for
 * `color`, `dimension`, `duration`, and composites (`shadow`, `border`, `transition`).
 *
 * Uses only reserved DTCG keys (`$schema`, `$value`, `$type`, `$description`,
 * `$deprecated`, `$extensions`) and namespaces UIForge metadata under
 * `$extensions['dev.uiforge']`.
 *
 * Note: Style Dictionary v5.8.0 compilation and CSS/Tailwind emission are deferred.
 */
export function exportToDtcgDocument(architecture: DesignTokenArchitecture): DtcgExportResult {
  const root: Record<string, unknown> = {
    $schema: 'https://www.designtokens.org/schemas/2025.10/format.json',
    $description:
      'UIForge Phase 09.1 Design Token Architecture exported in DTCG 2025.10 Format & Color Module format (Community Group report, not a W3C Recommendation).',
    $extensions: {
      'dev.uiforge': {
        architectureId: architecture.architectureId,
        architectureHash: architecture.architectureHash,
        architectureVersion: architecture.architectureVersion,
        dtcgSpecVersion: architecture.compatibility.dtcgSpecVersion,
        readinessStatus: architecture.readinessStatus,
        isConcretePalette: false,
        selectedDirectionIds: [...architecture.provenance.selectedDirectionIds],
        themes: architecture.categories.themes,
        responsive: architecture.categories.responsive,
        contrastPairs: architecture.contrastPairs,
        deferredCapabilities: [...architecture.compatibility.deferredCapabilities],
      },
    },
  };

  const allTokens: TokenDefinition[] = [
    ...architecture.categories.primitive,
    ...architecture.categories.semantic,
    ...architecture.categories.component,
    ...architecture.categories.motion.durations,
    ...architecture.categories.motion.easings,
    ...architecture.categories.motion.transitions,
  ];

  for (const tok of allTokens) {
    const segments = tok.path.split('.');
    let cursor = root;
    for (let i = 0; i < segments.length - 1; i++) {
      const seg = segments[i]!;
      if (FORBIDDEN_KEYS.has(seg)) continue;
      if (!(seg in cursor)) {
        cursor[seg] = {};
      }
      const next = cursor[seg];
      if (typeof next !== 'object' || next === null || Array.isArray(next)) {
        throw new Error(`DTCG export path collision at '${segments.slice(0, i + 1).join('.')}'.`);
      }
      cursor = next as Record<string, unknown>;
    }
    const leafKey = segments[segments.length - 1]!;
    if (FORBIDDEN_KEYS.has(leafKey)) continue;

    const exportedVal = serializeValueToDtcg202510(tok.$type, tok.$value, tok.path);
    cursor[leafKey] = {
      $type: tok.$type,
      $value: exportedVal,
      $description: tok.$description,
      ...(tok.deprecated ? { $deprecated: tok.deprecationMessage ?? true } : {}),
      $extensions: {
        'dev.uiforge': {
          id: tok.id,
          tier: tok.tier,
          category: tok.category,
          origin: tok.origin,
          evidenceIds: [...tok.evidenceIds],
          ...(tok.semanticRole ? { semanticRole: tok.semanticRole } : {}),
          ...(tok.componentMeta ? { componentMeta: tok.componentMeta } : {}),
        },
      },
    };
  }

  return root as DtcgExportResult;
}

function validateDtcgColorObject(value: unknown): string | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return 'DTCG 2025.10 color $value must be a structured object { colorSpace, components, alpha?, hex? }.';
  }
  const obj = value as Record<string, unknown>;
  if (typeof obj.colorSpace !== 'string' || !DTCG_2025_10_COLOR_SPACES.has(obj.colorSpace)) {
    return `Invalid or unsupported DTCG 2025.10 colorSpace '${String(obj.colorSpace)}'.`;
  }
  if (!Array.isArray(obj.components) || obj.components.length !== 3) {
    return 'DTCG 2025.10 color.components must be a 3-element array of numbers or "none".';
  }
  for (const c of obj.components) {
    const valid = (typeof c === 'number' && Number.isFinite(c)) || c === 'none';
    if (!valid) {
      return `Invalid DTCG 2025.10 color component '${String(c)}'; expected finite number or "none".`;
    }
  }
  if (obj.alpha !== undefined) {
    if (
      typeof obj.alpha !== 'number' ||
      !Number.isFinite(obj.alpha) ||
      obj.alpha < 0 ||
      obj.alpha > 1
    ) {
      return `Invalid DTCG 2025.10 color.alpha '${String(obj.alpha)}'; expected number within [0, 1].`;
    }
  }
  if (obj.hex !== undefined) {
    if (typeof obj.hex !== 'string' || !DTCG_6_DIGIT_HEX_REGEX.test(obj.hex)) {
      return `Invalid DTCG 2025.10 color.hex '${String(obj.hex)}'; fallback hex MUST use 6-digit notation (#rrggbb).`;
    }
  }
  return null;
}

function validateDtcgDimensionObject(value: unknown): string | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return 'DTCG 2025.10 dimension $value must be a structured object { value: number, unit: "px" | "rem" }.';
  }
  const obj = value as Record<string, unknown>;
  if (typeof obj.value !== 'number' || !Number.isFinite(obj.value)) {
    return 'DTCG 2025.10 dimension.value must be a finite number.';
  }
  if (typeof obj.unit !== 'string' || !DTCG_DIMENSION_UNITS.has(obj.unit)) {
    return `Invalid DTCG 2025.10 dimension.unit '${String(obj.unit)}'; only "px" and "rem" are permitted.`;
  }
  return null;
}

function validateDtcgDurationObject(value: unknown): string | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return 'DTCG 2025.10 duration $value must be a structured object { value: number, unit: "ms" | "s" }.';
  }
  const obj = value as Record<string, unknown>;
  if (typeof obj.value !== 'number' || !Number.isFinite(obj.value) || obj.value < 0) {
    return 'DTCG 2025.10 duration.value must be a finite non-negative number.';
  }
  if (typeof obj.unit !== 'string' || !DTCG_DURATION_UNITS.has(obj.unit)) {
    return `Invalid DTCG 2025.10 duration.unit '${String(obj.unit)}'; only "ms" and "s" are permitted.`;
  }
  return null;
}

function validateValueIn202510(type: DtcgTokenType, value: unknown): string | null {
  switch (type) {
    case 'color':
      return validateDtcgColorObject(value);
    case 'dimension':
      return validateDtcgDimensionObject(value);
    case 'duration':
      return validateDtcgDurationObject(value);
    case 'fontFamily': {
      if (typeof value === 'string') {
        const s = checkSafeTokenString(value, { allowAlias: false });
        return s ?? (value.trim().length > 0 ? null : 'fontFamily cannot be empty.');
      }
      if (Array.isArray(value) && value.length > 0 && value.every((v) => typeof v === 'string')) {
        for (const item of value) {
          const s = checkSafeTokenString(item, { allowAlias: false });
          if (s) return s;
          if (!item.trim()) return 'fontFamily entries cannot be empty.';
        }
        return null;
      }
      return 'fontFamily must be a non-empty string or string array.';
    }
    case 'fontWeight': {
      if (typeof value === 'number') {
        return Number.isFinite(value) && value >= 1 && value <= 1000
          ? null
          : 'fontWeight number must be within [1, 1000].';
      }
      if (typeof value === 'string') {
        const s = checkSafeTokenString(value, { allowAlias: false });
        if (s) return s;
        return FONT_WEIGHT_KEYWORDS.has(value.trim().toLowerCase())
          ? null
          : `Unknown DTCG fontWeight keyword '${value}'.`;
      }
      return 'fontWeight must be a number (1-1000) or recognized keyword.';
    }
    case 'cubicBezier': {
      if (
        !Array.isArray(value) ||
        value.length !== 4 ||
        !value.every((n) => typeof n === 'number' && Number.isFinite(n))
      ) {
        return 'cubicBezier must be a 4-number tuple [x1, y1, x2, y2].';
      }
      const [x1, , x2] = value as [number, number, number, number];
      if (x1 < 0 || x1 > 1 || x2 < 0 || x2 > 1) {
        return `cubicBezier control points x1 (${x1}) and x2 (${x2}) must be within [0, 1].`;
      }
      return null;
    }
    case 'number':
      return typeof value === 'number' && Number.isFinite(value)
        ? null
        : 'number $value must be a finite number.';
    case 'shadow': {
      if (typeof value !== 'object' || value === null || Array.isArray(value)) {
        return 'shadow $value must be a structured object.';
      }
      const obj = value as Record<string, unknown>;
      if (!extractAliasTarget(obj.color)) {
        const cErr = validateDtcgColorObject(obj.color);
        if (cErr) return `shadow.color: ${cErr}`;
      }
      for (const f of ['offsetX', 'offsetY', 'blur', 'spread'] as const) {
        if (!extractAliasTarget(obj[f])) {
          const dErr = validateDtcgDimensionObject(obj[f]);
          if (dErr) return `shadow.${f}: ${dErr}`;
        }
      }
      if (obj.inset !== undefined && typeof obj.inset !== 'boolean') {
        return 'shadow.inset must be a boolean when provided.';
      }
      return null;
    }
    case 'border': {
      if (typeof value !== 'object' || value === null || Array.isArray(value)) {
        return 'border $value must be a structured object.';
      }
      const obj = value as Record<string, unknown>;
      if (!extractAliasTarget(obj.color)) {
        const cErr = validateDtcgColorObject(obj.color);
        if (cErr) return `border.color: ${cErr}`;
      }
      if (!extractAliasTarget(obj.width)) {
        const wErr = validateDtcgDimensionObject(obj.width);
        if (wErr) return `border.width: ${wErr}`;
      }
      if (!extractAliasTarget(obj.style)) {
        if (typeof obj.style !== 'string' || !DTCG_STROKE_STYLES.has(obj.style)) {
          return `border.style '${String(obj.style)}' must be a valid DTCG 2025.10 strokeStyle keyword (${[...DTCG_STROKE_STYLES].join(', ')}).`;
        }
      }
      return null;
    }
    case 'transition': {
      if (typeof value !== 'object' || value === null || Array.isArray(value)) {
        return 'transition $value must be a structured object.';
      }
      const obj = value as Record<string, unknown>;
      for (const f of ['duration', 'delay'] as const) {
        if (!extractAliasTarget(obj[f])) {
          const dErr = validateDtcgDurationObject(obj[f]);
          if (dErr) return `transition.${f}: ${dErr}`;
        }
      }
      if (!extractAliasTarget(obj.timingFunction)) {
        const tfErr = validateValueIn202510('cubicBezier', obj.timingFunction);
        if (tfErr) return `transition.timingFunction: ${tfErr}`;
      }
      return null;
    }
    case 'typography': {
      if (typeof value !== 'object' || value === null || Array.isArray(value)) {
        return 'typography $value must be a structured object.';
      }
      const obj = value as Record<string, unknown>;
      if (!extractAliasTarget(obj.fontFamily)) {
        const ffErr = validateValueIn202510('fontFamily', obj.fontFamily);
        if (ffErr) return `typography.fontFamily: ${ffErr}`;
      }
      for (const f of ['fontSize', 'letterSpacing'] as const) {
        if (!extractAliasTarget(obj[f])) {
          const dErr = validateDtcgDimensionObject(obj[f]);
          if (dErr) return `typography.${f}: ${dErr}`;
        }
      }
      if (!extractAliasTarget(obj.fontWeight)) {
        const fwErr = validateValueIn202510('fontWeight', obj.fontWeight);
        if (fwErr) return `typography.fontWeight: ${fwErr}`;
      }
      if (!extractAliasTarget(obj.lineHeight)) {
        if (
          typeof obj.lineHeight !== 'number' ||
          !Number.isFinite(obj.lineHeight) ||
          obj.lineHeight <= 0
        ) {
          return `typography.lineHeight '${String(obj.lineHeight)}' must be a positive finite number multiplier.`;
        }
      }
      return null;
    }
  }
}

interface ParsedDtcgLeaf {
  path: string;
  type?: DtcgTokenType;
  value: unknown;
}

/**
 * Validates a DTCG JSON document.
 *
 * Defaults to strict **`mode: '2025.10'`** enforcing official DTCG 2025.10 Format &
 * Color Module structured objects (`color`, `dimension`, `duration`, composites),
 * `$root` group default tokens, `$deprecated` (`boolean | string`), group-level
 * `$type` inheritance, curly-brace `{...}` references (including nested composite
 * aliases), cycle detection, key safety, and CSS/URI injection guards.
 *
 * Pass `{ mode: 'legacy' }` explicitly to validate older flat string token files.
 */
export function validateDtcgDocument(
  doc: unknown,
  options: DtcgValidationOptions = {},
): DtcgValidationResult {
  const mode: DtcgValidationMode = options.mode ?? '2025.10';
  const issues: TokenValidationIssue[] = [];
  const leaves: ParsedDtcgLeaf[] = [];
  const leafMap = new Map<string, ParsedDtcgLeaf>();

  if (typeof doc !== 'object' || doc === null || Array.isArray(doc)) {
    return {
      valid: false,
      mode,
      tokenCount: 0,
      resolvedCount: 0,
      issues: [
        {
          code: 'INVALID_VALUE',
          severity: 'ERROR',
          message: 'DTCG document root must be a plain JSON object.',
          remediation: 'Provide a DTCG JSON object with grouped tokens.',
        },
      ],
      resolvedValues: {},
    };
  }

  const visitedObjects = new WeakSet<object>();

  function walk(node: Record<string, unknown>, pathParts: string[], inheritedType?: DtcgTokenType) {
    if (visitedObjects.has(node)) {
      issues.push({
        code: 'CIRCULAR_REFERENCE',
        severity: 'ERROR',
        tokenPath: pathParts.join('.') || undefined,
        message: 'Circular JavaScript object reference detected in DTCG document.',
        remediation: 'Use acyclic JSON data only.',
      });
      return;
    }
    visitedObjects.add(node);

    let activeType = inheritedType;
    if ('$type' in node && node.$type !== undefined) {
      const parsedType = DtcgTokenTypeSchema.safeParse(node.$type);
      if (!parsedType.success) {
        issues.push({
          code: 'INVALID_VALUE',
          severity: 'ERROR',
          tokenPath: pathParts.join('.') || undefined,
          message: `Unsupported DTCG $type '${String(node.$type)}' in UIForge Contract 3/38 subset.`,
          remediation: `Use one of: ${DtcgTokenTypeSchema.options.join(', ')}.`,
        });
      } else {
        activeType = parsedType.data;
      }
    }

    if ('$deprecated' in node && node.$deprecated !== undefined) {
      if (typeof node.$deprecated !== 'boolean' && typeof node.$deprecated !== 'string') {
        issues.push({
          code: 'INVALID_VALUE',
          severity: 'ERROR',
          tokenPath: pathParts.join('.') || undefined,
          message: '$deprecated must be a boolean or string explanation.',
          remediation: 'Set $deprecated to true, false, or a deprecation message string.',
        });
      }
    }

    if ('$value' in node) {
      const path = pathParts.join('.');
      if (!path) {
        issues.push({
          code: 'NAMING_VIOLATION',
          severity: 'ERROR',
          message: 'DTCG token cannot appear at document root without a token name.',
          remediation: 'Nest tokens inside named groups.',
        });
        return;
      }
      const leaf: ParsedDtcgLeaf = { path, type: activeType, value: node.$value };
      leaves.push(leaf);
      leafMap.set(path, leaf);
      return;
    }

    // DTCG 2025.10 `$root` token inside a group (referenced as `{group.$root}`)
    if ('$root' in node && node.$root !== undefined) {
      if (pathParts.length === 0) {
        issues.push({
          code: 'NAMING_VIOLATION',
          severity: 'ERROR',
          message: '$root token is only valid inside a named group, not at document root.',
          remediation: 'Move $root inside a group object.',
        });
      } else if (
        typeof node.$root !== 'object' ||
        node.$root === null ||
        Array.isArray(node.$root)
      ) {
        issues.push({
          code: 'INVALID_VALUE',
          severity: 'ERROR',
          tokenPath: [...pathParts, '$root'].join('.'),
          message: '$root must be a token object containing "$value".',
          remediation: 'Wrap $root in an object with "$value" and optional "$type".',
        });
      } else {
        walk(node.$root as Record<string, unknown>, [...pathParts, '$root'], activeType);
      }
    }

    for (const [key, child] of Object.entries(node)) {
      if (key.startsWith('$')) continue; // Reserved DTCG properties ($schema, $description, $extensions, $deprecated, $root, $type)
      if (FORBIDDEN_KEYS.has(key)) {
        issues.push({
          code: 'UNSAFE_VALUE',
          severity: 'ERROR',
          tokenPath: [...pathParts, key].join('.'),
          message: `Forbidden key '${key}' rejected (prototype-pollution guard).`,
          remediation: 'Remove forbidden object keys.',
        });
        continue;
      }
      if (/[.{}\s]/.test(key)) {
        issues.push({
          code: 'NAMING_VIOLATION',
          severity: 'ERROR',
          tokenPath: [...pathParts, key].join('.'),
          message: `DTCG key '${key}' contains forbidden '.', '{', '}', or whitespace characters.`,
          remediation: 'Rename the token/group key using alphanumeric or hyphen characters.',
        });
        continue;
      }
      if (typeof child !== 'object' || child === null || Array.isArray(child)) {
        issues.push({
          code: 'INVALID_VALUE',
          severity: 'ERROR',
          tokenPath: [...pathParts, key].join('.'),
          message: `Non-object entry '${[...pathParts, key].join('.')}' is missing a '$value' wrapper.`,
          remediation: 'Wrap every token value in an object containing "$value".',
        });
        continue;
      }
      walk(child as Record<string, unknown>, [...pathParts, key], activeType);
    }
  }

  walk(doc as Record<string, unknown>, [], undefined);

  const lowerSeen = new Map<string, string>();
  const resolvedValues: Record<string, unknown> = {};
  let resolvedCount = 0;

  for (const leaf of leaves) {
    // Allow `$root` terminal segment per DTCG 2025.10 while still blocking arbitrary `$` segments
    const nonRootPath = leaf.path.endsWith('.$root') ? leaf.path.slice(0, -6) : leaf.path;
    const forbidden = hasForbiddenPathSegment(nonRootPath);
    if (forbidden) {
      issues.push({
        code: 'UNSAFE_VALUE',
        severity: 'ERROR',
        tokenPath: leaf.path,
        message: forbidden,
        remediation: 'Rename token path safely.',
      });
    }
    const lower = leaf.path.toLowerCase();
    const prev = lowerSeen.get(lower);
    if (prev) {
      issues.push({
        code: 'DUPLICATE_PATH',
        severity: 'ERROR',
        tokenPath: leaf.path,
        message: `Case-colliding DTCG token path '${leaf.path}' conflicts with '${prev}'.`,
        remediation: 'Ensure token paths are unique case-insensitively.',
      });
    } else {
      lowerSeen.set(lower, leaf.path);
    }

    if (!leaf.type) {
      issues.push({
        code: 'INVALID_VALUE',
        severity: 'ERROR',
        tokenPath: leaf.path,
        message: `DTCG token '${leaf.path}' has no explicit or inherited $type.`,
        remediation: 'Add $type to the token or an ancestor group.',
      });
      continue;
    }

    if (typeof leaf.value === 'string' && !extractDtcgAliasTarget(leaf.value)) {
      const safety = checkSafeTokenString(leaf.value, { allowAlias: true });
      if (safety) {
        issues.push({
          code: 'UNSAFE_VALUE',
          severity: 'ERROR',
          tokenPath: leaf.path,
          message: safety,
          remediation: 'Remove unsafe characters/directives from $value.',
        });
        continue;
      }
    }

    const visited = new Map<string, number>();
    const chain: string[] = [];
    let current: ParsedDtcgLeaf | undefined = leaf;
    let failed = false;

    while (current) {
      const idx = visited.get(current.path);
      if (idx !== undefined) {
        const cycle = [...chain.slice(idx), current.path];
        issues.push({
          code: 'CIRCULAR_REFERENCE',
          severity: 'ERROR',
          tokenPath: leaf.path,
          message: `Circular DTCG alias detected: ${cycle.join(' -> ')}.`,
          aliasChain: cycle,
          remediation: 'Break the alias cycle.',
        });
        failed = true;
        break;
      }
      visited.set(current.path, chain.length);
      chain.push(current.path);

      // Allow DTCG 2025.10 `{group.$root}` alias syntax explicitly
      const aliasTarget = extractDtcgAliasTarget(current.value);
      if (!aliasTarget) break;
      const next = leafMap.get(aliasTarget);
      if (!next) {
        issues.push({
          code: 'MISSING_REFERENCE',
          severity: 'ERROR',
          tokenPath: leaf.path,
          message: `DTCG alias target '${aliasTarget}' does not exist (chain: ${[...chain, aliasTarget].join(' -> ')}).`,
          aliasChain: [...chain, aliasTarget],
          remediation: 'Fix the alias path or define the target token.',
        });
        failed = true;
        break;
      }
      if (current.type && next.type && current.type !== next.type) {
        issues.push({
          code: 'TYPE_MISMATCH',
          severity: 'ERROR',
          tokenPath: leaf.path,
          message: `DTCG alias type mismatch: '${current.path}' (${current.type}) references '${next.path}' (${next.type}).`,
          aliasChain: [...chain, next.path],
          remediation: `Reference a '${current.type}' token.`,
        });
        failed = true;
        break;
      }
      current = next;
    }

    if (failed || !current) continue;

    // Validate resolved value according to selected mode (`2025.10` strict vs `legacy` flat strings)
    const valErr =
      mode === '2025.10'
        ? validateValueIn202510(leaf.type, current.value)
        : validateLiteralValueForType(leaf.type, current.value as TokenValue);
    if (valErr) {
      issues.push({
        code: 'INVALID_VALUE',
        severity: 'ERROR',
        tokenPath: leaf.path,
        message: valErr,
        remediation:
          mode === '2025.10'
            ? `Provide a valid DTCG 2025.10 '${leaf.type}' structured value (or pass { mode: 'legacy' } for flat draft strings).`
            : `Provide a valid '${leaf.type}' value.`,
      });
      continue;
    }

    // Validate nested alias targets inside composite token values (shadow, border, transition)
    const compositeVal = current.value;
    let compositeOk = true;
    if (typeof compositeVal === 'object' && compositeVal !== null && !Array.isArray(compositeVal)) {
      const checks: Array<{ field: string; raw: unknown; expected: DtcgTokenType }> = [];
      if ('blur' in compositeVal) {
        const s = compositeVal as Record<string, unknown>;
        checks.push({ field: 'color', raw: s.color, expected: 'color' });
        for (const f of ['offsetX', 'offsetY', 'blur', 'spread']) {
          checks.push({ field: f, raw: s[f], expected: 'dimension' });
        }
      } else if ('style' in compositeVal) {
        const b = compositeVal as Record<string, unknown>;
        checks.push({ field: 'color', raw: b.color, expected: 'color' });
        checks.push({ field: 'width', raw: b.width, expected: 'dimension' });
      } else if ('timingFunction' in compositeVal) {
        const t = compositeVal as Record<string, unknown>;
        checks.push({ field: 'duration', raw: t.duration, expected: 'duration' });
        checks.push({ field: 'delay', raw: t.delay, expected: 'duration' });
        checks.push({ field: 'timingFunction', raw: t.timingFunction, expected: 'cubicBezier' });
      } else if ('lineHeight' in compositeVal) {
        const ty = compositeVal as Record<string, unknown>;
        checks.push({ field: 'fontFamily', raw: ty.fontFamily, expected: 'fontFamily' });
        checks.push({ field: 'fontSize', raw: ty.fontSize, expected: 'dimension' });
        checks.push({ field: 'fontWeight', raw: ty.fontWeight, expected: 'fontWeight' });
        checks.push({ field: 'letterSpacing', raw: ty.letterSpacing, expected: 'dimension' });
        checks.push({ field: 'lineHeight', raw: ty.lineHeight, expected: 'number' });
      }
      for (const chk of checks) {
        const target = extractDtcgAliasTarget(chk.raw);
        if (!target) continue;
        const targetLeaf = leafMap.get(target);
        if (!targetLeaf) {
          issues.push({
            code: 'MISSING_REFERENCE',
            severity: 'ERROR',
            tokenPath: leaf.path,
            message: `Composite field '${chk.field}' on '${leaf.path}' references missing token '${target}'.`,
            aliasChain: [leaf.path, target],
            remediation: `Define '${target}' or fix the alias path.`,
          });
          compositeOk = false;
        } else if (targetLeaf.type && targetLeaf.type !== chk.expected) {
          issues.push({
            code: 'TYPE_MISMATCH',
            severity: 'ERROR',
            tokenPath: leaf.path,
            message: `Composite field '${chk.field}' on '${leaf.path}' expects '${chk.expected}', but '${target}' is '${targetLeaf.type}'.`,
            aliasChain: [leaf.path, target],
            remediation: `Reference a '${chk.expected}' token.`,
          });
          compositeOk = false;
        }
      }
    }
    if (!compositeOk) continue;

    // Warn on nominal dimension comparison safety if mixing px/rem inside legacy
    if (mode === 'legacy' && (leaf.type === 'dimension' || leaf.type === 'duration')) {
      const okCheck =
        leaf.type === 'dimension'
          ? parseDimensionToPx(String(current.value)) !== null
          : parseDurationToMs(String(current.value)) !== null;
      if (!okCheck) {
        issues.push({
          code: 'INVALID_VALUE',
          severity: 'WARNING',
          tokenPath: leaf.path,
          message: `Legacy ${leaf.type} '${String(current.value)}' uses a web-CSS unit outside portable DTCG 2025.10 units.`,
          remediation:
            'Convert to px/rem (dimension) or ms/s (duration) for DTCG 2025.10 portability.',
        });
      }
    }

    resolvedValues[leaf.path] = current.value;
    resolvedCount++;
  }

  return {
    valid: issues.every((i) => i.severity !== 'ERROR'),
    mode,
    tokenCount: leaves.length,
    resolvedCount,
    issues,
    resolvedValues,
  };
}

function extractDtcgAliasTarget(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  const rootAlias = /^\{([a-z][a-zA-Z0-9-]*(?:\.[a-z0-9][a-zA-Z0-9-]*)*\.\$root)\}$/.exec(trimmed);
  if (rootAlias) return rootAlias[1]!;
  return extractAliasTarget(trimmed);
}
