import { createHash } from 'node:crypto';
import type { DtcgTokenType, TokenCategory, TokenValue } from '@uiforge/contracts';

export const ALIAS_REGEX = /^\{([a-z][a-zA-Z0-9-]*(?:\.[a-z0-9][a-zA-Z0-9-]*)+)\}$/;
export const TOKEN_PATH_REGEX = /^[a-z][a-zA-Z0-9-]*(?:\.[a-z0-9][a-z0-9-]*)+$/;
export const DIMENSION_REGEX =
  /^(-?(?:\d+\.?\d*|\.\d+))(px|rem|em|%|ch|vw|vh|cqi|cqw|cqb|svh|dvh|lvh|vmin|vmax)$/;
export const DURATION_REGEX = /^(-?(?:\d+\.?\d*|\.\d+))(ms|s)$/;
export const HEX_COLOR_REGEX = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;

const FORBIDDEN_SEGMENTS = new Set(['__proto__', 'constructor', 'prototype']);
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

const CATEGORY_ID_PREFIX: Record<TokenCategory, string> = {
  primitive: 'PRI',
  semantic: 'SEM',
  component: 'CMP',
  theme: 'THM',
  responsive: 'RSP',
  motion: 'MOT',
};

export function canonicalStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalStringify(item)).join(',')}]`;
  }
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => a.localeCompare(b));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalStringify(v)}`).join(',')}}`;
}

export function sha256(value: unknown): string {
  return createHash('sha256').update(canonicalStringify(value)).digest('hex');
}

export function deepFreeze<T>(value: T): T {
  if (value === null || typeof value !== 'object') {
    return value;
  }
  Object.freeze(value);
  for (const key of Object.getOwnPropertyNames(value)) {
    const child = (value as Record<string, unknown>)[key];
    if (child !== null && typeof child === 'object' && !Object.isFrozen(child)) {
      deepFreeze(child);
    }
  }
  return value;
}

export function dedupeStrings(items: ReadonlyArray<string>): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of items) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
  }
  return out;
}

export function buildTokenId(category: TokenCategory, path: string): string {
  const prefix = CATEGORY_ID_PREFIX[category];
  const categoryPrefix = `${category}.`;
  const trimmedPath = path.toLowerCase().startsWith(categoryPrefix)
    ? path.slice(categoryPrefix.length)
    : path;
  const slug = trimmedPath
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `TOK-${prefix}-${slug}`;
}

export function extractAliasTarget(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const match = ALIAS_REGEX.exec(value.trim());
  return match?.[1] ?? null;
}

export function hasForbiddenPathSegment(path: string): string | null {
  const segments = path.split('.');
  for (const seg of segments) {
    if (FORBIDDEN_SEGMENTS.has(seg)) {
      return `Segment '${seg}' is forbidden (prototype-pollution guard).`;
    }
    if (seg.startsWith('$')) {
      return `Segment '${seg}' cannot start with '$' (reserved by DTCG).`;
    }
    if (/[{}\s]/.test(seg)) {
      return `Segment '${seg}' contains forbidden brace or whitespace characters.`;
    }
  }
  return null;
}

export function detectNamingViolation(path: string): string | null {
  if (!TOKEN_PATH_REGEX.test(path)) {
    return `Token path '${path}' must use dot-separated alphanumeric/kebab segments starting with a lowercase letter.`;
  }
  const segments = path.split('.');
  for (const seg of segments) {
    if (seg.includes('_')) {
      return `Token path '${path}' uses underscore in segment '${seg}'; use kebab-case or lowerCamelCase consistently.`;
    }
    if (/^[A-Z]/.test(seg)) {
      return `Token path '${path}' segment '${seg}' must start with a lowercase letter or digit.`;
    }
    if (/--/.test(seg) || seg.endsWith('-')) {
      return `Token path '${path}' segment '${seg}' contains invalid trailing or repeated hyphens.`;
    }
  }
  const usesCamel = segments.some((s) => /[a-z][A-Z]/.test(s));
  const usesKebab = segments.some((s) => s.includes('-'));
  if (usesCamel && usesKebab) {
    return `Token path '${path}' mixes camelCase and kebab-case segments; choose one convention per path.`;
  }
  return null;
}

export function checkSafeTokenString(
  raw: string,
  options: { allowAlias?: boolean } = {},
): string | null {
  // Reject control characters including NUL, CR, LF, TAB
  if (/[\x00-\x1f\x7f]/.test(raw)) {
    return 'Token value contains forbidden control or newline characters.';
  }
  const compact = raw.replace(/\s+/g, '').toLowerCase();
  if (
    compact.includes('javascript:') ||
    compact.includes('vbscript:') ||
    compact.includes('data:')
  ) {
    return 'Token value contains a forbidden executable or data URI scheme.';
  }
  if (compact.includes('expression(') || compact.includes('@import') || compact.includes('url(')) {
    return 'Token value contains a forbidden CSS directive or function (expression/url/@import).';
  }
  if (/[;<>\\]|\/\*|\*\//.test(raw)) {
    return 'Token value contains forbidden CSS declaration-breaking or comment characters.';
  }
  const hasBraces = raw.includes('{') || raw.includes('}');
  if (hasBraces) {
    if (options.allowAlias && ALIAS_REGEX.test(raw.trim())) {
      return null;
    }
    return 'Token value contains unexpected brace characters outside valid alias syntax.';
  }
  return null;
}

export function parseDimensionToPx(raw: string): number | null {
  const match = DIMENSION_REGEX.exec(raw.trim());
  if (!match) return null;
  const num = Number.parseFloat(match[1]!);
  if (!Number.isFinite(num)) return null;
  const unit = match[2]!;
  if (unit === 'px') return num;
  if (unit === 'rem' || unit === 'em') return num * 16;
  return null;
}

export function parseDurationToMs(raw: string): number | null {
  const match = DURATION_REGEX.exec(raw.trim());
  if (!match) return null;
  const num = Number.parseFloat(match[1]!);
  if (!Number.isFinite(num)) return null;
  const unit = match[2]!;
  return unit === 's' ? num * 1000 : num;
}

export function isValidColorLiteral(raw: string): boolean {
  const trimmed = raw.trim();
  if (HEX_COLOR_REGEX.test(trimmed)) return true;
  if (trimmed === 'transparent' || trimmed === 'currentColor') return true;

  const rgbMatch = /^rgba?\(([^()]+)\)$/i.exec(trimmed);
  if (rgbMatch) {
    const body = rgbMatch[1]!.trim();
    const parts = body.includes(',')
      ? body.split(',').map((p) => p.trim())
      : body
          .replace(/\s*\/\s*/, ' ')
          .split(/\s+/)
          .filter(Boolean);
    if (parts.length !== 3 && parts.length !== 4) return false;
    for (let i = 0; i < 3; i++) {
      const ch = parts[i]!;
      if (ch.endsWith('%')) {
        const v = Number.parseFloat(ch.slice(0, -1));
        if (!Number.isFinite(v) || v < 0 || v > 100) return false;
      } else {
        const v = Number.parseFloat(ch);
        if (!Number.isFinite(v) || v < 0 || v > 255) return false;
      }
    }
    if (parts.length === 4) {
      const a = parts[3]!;
      const av = a.endsWith('%') ? Number.parseFloat(a.slice(0, -1)) / 100 : Number.parseFloat(a);
      if (!Number.isFinite(av) || av < 0 || av > 1) return false;
    }
    return true;
  }

  const hslMatch = /^hsla?\(([^()]+)\)$/i.exec(trimmed);
  if (hslMatch) {
    const body = hslMatch[1]!.trim();
    const parts = body.includes(',')
      ? body.split(',').map((p) => p.trim())
      : body
          .replace(/\s*\/\s*/, ' ')
          .split(/\s+/)
          .filter(Boolean);
    if (parts.length !== 3 && parts.length !== 4) return false;
    const h = Number.parseFloat(parts[0]!);
    if (!Number.isFinite(h)) return false;
    const s = parts[1]!;
    const l = parts[2]!;
    if (!s.endsWith('%') || !l.endsWith('%')) return false;
    const sv = Number.parseFloat(s.slice(0, -1));
    const lv = Number.parseFloat(l.slice(0, -1));
    if (!Number.isFinite(sv) || sv < 0 || sv > 100 || !Number.isFinite(lv) || lv < 0 || lv > 100) {
      return false;
    }
    if (parts.length === 4) {
      const a = parts[3]!;
      const av = a.endsWith('%') ? Number.parseFloat(a.slice(0, -1)) / 100 : Number.parseFloat(a);
      if (!Number.isFinite(av) || av < 0 || av > 1) return false;
    }
    return true;
  }

  const oklchMatch = /^oklch\(([^()]+)\)$/i.exec(trimmed);
  if (oklchMatch) {
    const parts = oklchMatch[1]!
      .trim()
      .replace(/\s*\/\s*/, ' ')
      .split(/\s+/)
      .filter(Boolean);
    if (parts.length !== 3 && parts.length !== 4) return false;
    const lRaw = parts[0]!;
    const l = lRaw.endsWith('%')
      ? Number.parseFloat(lRaw.slice(0, -1)) / 100
      : Number.parseFloat(lRaw);
    const c = Number.parseFloat(parts[1]!);
    const h = Number.parseFloat(parts[2]!);
    if (!Number.isFinite(l) || l < 0 || l > 1) return false;
    if (!Number.isFinite(c) || c < 0 || c > 0.6) return false;
    if (!Number.isFinite(h)) return false;
    if (parts.length === 4) {
      const a = parts[3]!;
      const av = a.endsWith('%') ? Number.parseFloat(a.slice(0, -1)) / 100 : Number.parseFloat(a);
      if (!Number.isFinite(av) || av < 0 || av > 1) return false;
    }
    return true;
  }

  const oklabMatch = /^oklab\(([^()]+)\)$/i.exec(trimmed);
  if (oklabMatch) {
    const parts = oklabMatch[1]!
      .trim()
      .replace(/\s*\/\s*/, ' ')
      .split(/\s+/)
      .filter(Boolean);
    if (parts.length !== 3 && parts.length !== 4) return false;
    const lRaw = parts[0]!;
    const l = lRaw.endsWith('%')
      ? Number.parseFloat(lRaw.slice(0, -1)) / 100
      : Number.parseFloat(lRaw);
    const a = Number.parseFloat(parts[1]!);
    const b = Number.parseFloat(parts[2]!);
    if (!Number.isFinite(l) || l < 0 || l > 1) return false;
    if (!Number.isFinite(a) || Math.abs(a) > 0.6 || !Number.isFinite(b) || Math.abs(b) > 0.6) {
      return false;
    }
    if (parts.length === 4) {
      const al = parts[3]!;
      const av = al.endsWith('%')
        ? Number.parseFloat(al.slice(0, -1)) / 100
        : Number.parseFloat(al);
      if (!Number.isFinite(av) || av < 0 || av > 1) return false;
    }
    return true;
  }

  const p3Match = /^color\(\s*display-p3\s+([^()]+)\)$/i.exec(trimmed);
  if (p3Match) {
    const parts = p3Match[1]!
      .trim()
      .replace(/\s*\/\s*/, ' ')
      .split(/\s+/)
      .filter(Boolean);
    if (parts.length !== 3 && parts.length !== 4) return false;
    for (let i = 0; i < 3; i++) {
      const v = Number.parseFloat(parts[i]!);
      if (!Number.isFinite(v) || v < 0 || v > 1) return false;
    }
    if (parts.length === 4) {
      const al = parts[3]!;
      const av = al.endsWith('%')
        ? Number.parseFloat(al.slice(0, -1)) / 100
        : Number.parseFloat(al);
      if (!Number.isFinite(av) || av < 0 || av > 1) return false;
    }
    return true;
  }

  return false;
}

export function validateLiteralValueForType(type: DtcgTokenType, value: TokenValue): string | null {
  switch (type) {
    case 'color': {
      if (typeof value !== 'string') return 'Color value must be a string literal.';
      const safety = checkSafeTokenString(value, { allowAlias: false });
      if (safety) return safety;
      if (!isValidColorLiteral(value)) {
        return `Invalid color literal '${value}'. Supported: hex, rgb/rgba, hsl/hsla, oklch, transparent, currentColor.`;
      }
      return null;
    }
    case 'dimension': {
      if (typeof value !== 'string')
        return 'Dimension value must be a string with an explicit unit.';
      const safety = checkSafeTokenString(value, { allowAlias: false });
      if (safety) return safety;
      if (!DIMENSION_REGEX.test(value.trim())) {
        return `Invalid dimension '${value}'. Explicit CSS/DTCG unit required (e.g. px, rem, em, ch, cqi, vw, vh, %).`;
      }
      return null;
    }
    case 'fontFamily': {
      if (typeof value === 'string') {
        const safety = checkSafeTokenString(value, { allowAlias: false });
        if (safety) return safety;
        return value.trim().length > 0 ? null : 'Font family cannot be empty.';
      }
      if (Array.isArray(value) && value.every((v) => typeof v === 'string')) {
        if (value.length === 0) return 'Font family array cannot be empty.';
        for (const item of value) {
          const safety = checkSafeTokenString(item, { allowAlias: false });
          if (safety) return safety;
          if (item.trim().length === 0) return 'Font family entries cannot be empty.';
        }
        return null;
      }
      return 'fontFamily value must be a non-empty string or string array.';
    }
    case 'fontWeight': {
      if (typeof value === 'number') {
        return Number.isFinite(value) && value >= 1 && value <= 1000
          ? null
          : `fontWeight numeric value '${value}' must be between 1 and 1000.`;
      }
      if (typeof value === 'string') {
        const safety = checkSafeTokenString(value, { allowAlias: false });
        if (safety) return safety;
        return FONT_WEIGHT_KEYWORDS.has(value.trim().toLowerCase())
          ? null
          : `Unknown fontWeight keyword '${value}'.`;
      }
      return 'fontWeight value must be a number (1-1000) or recognized DTCG keyword.';
    }
    case 'duration': {
      if (typeof value !== 'string') return 'Duration value must be a string with ms or s unit.';
      const safety = checkSafeTokenString(value, { allowAlias: false });
      if (safety) return safety;
      const ms = parseDurationToMs(value);
      if (ms === null) return `Invalid duration '${value}'. Expected non-negative ms or s value.`;
      if (ms < 0) return `Duration '${value}' cannot be negative.`;
      return null;
    }
    case 'cubicBezier': {
      if (
        !Array.isArray(value) ||
        value.length !== 4 ||
        !value.every((n) => typeof n === 'number' && Number.isFinite(n))
      ) {
        return 'cubicBezier value must be a 4-number tuple [x1, y1, x2, y2].';
      }
      const [x1, , x2] = value;
      if (
        typeof x1 !== 'number' ||
        typeof x2 !== 'number' ||
        x1 < 0 ||
        x1 > 1 ||
        x2 < 0 ||
        x2 > 1
      ) {
        return `cubicBezier control points x1 (${x1}) and x2 (${x2}) must be within [0, 1].`;
      }
      return null;
    }
    case 'number': {
      return typeof value === 'number' && Number.isFinite(value)
        ? null
        : 'number token value must be a finite number.';
    }
    case 'shadow': {
      if (
        typeof value !== 'object' ||
        value === null ||
        Array.isArray(value) ||
        !('blur' in value)
      ) {
        return 'shadow token value must be a structured { color, offsetX, offsetY, blur, spread } object.';
      }
      const colorSafety = checkSafeTokenString(value.color, { allowAlias: true });
      if (colorSafety) return colorSafety;
      if (!extractAliasTarget(value.color) && !isValidColorLiteral(value.color)) {
        return `Invalid shadow color '${value.color}'.`;
      }
      for (const dimField of ['offsetX', 'offsetY', 'blur', 'spread'] as const) {
        const raw = value[dimField];
        const safety = checkSafeTokenString(raw, { allowAlias: true });
        if (safety) return safety;
        if (!extractAliasTarget(raw) && !DIMENSION_REGEX.test(raw.trim())) {
          return `Invalid shadow ${dimField} '${raw}'.`;
        }
      }
      return null;
    }
    case 'border': {
      if (
        typeof value !== 'object' ||
        value === null ||
        Array.isArray(value) ||
        !('style' in value)
      ) {
        return 'border token value must be a structured { color, width, style } object.';
      }
      const colorSafety = checkSafeTokenString(value.color, { allowAlias: true });
      if (colorSafety) return colorSafety;
      if (!extractAliasTarget(value.color) && !isValidColorLiteral(value.color)) {
        return `Invalid border color '${value.color}'.`;
      }
      const widthSafety = checkSafeTokenString(value.width, { allowAlias: true });
      if (widthSafety) return widthSafety;
      if (!extractAliasTarget(value.width) && !DIMENSION_REGEX.test(value.width.trim())) {
        return `Invalid border width '${value.width}'.`;
      }
      return null;
    }
    case 'transition': {
      if (
        typeof value !== 'object' ||
        value === null ||
        Array.isArray(value) ||
        !('timingFunction' in value)
      ) {
        return 'transition token value must be a structured { duration, delay, timingFunction } object.';
      }
      for (const durField of ['duration', 'delay'] as const) {
        const raw = value[durField];
        const safety = checkSafeTokenString(raw, { allowAlias: true });
        if (safety) return safety;
        if (!extractAliasTarget(raw)) {
          const ms = parseDurationToMs(raw);
          if (ms === null || ms < 0) {
            return `Invalid transition ${durField} '${raw}'.`;
          }
        }
      }
      const tf = value.timingFunction;
      if (typeof tf === 'string') {
        const safety = checkSafeTokenString(tf, { allowAlias: true });
        if (safety) return safety;
        if (!extractAliasTarget(tf)) {
          return `transition.timingFunction string '${tf}' must be a valid alias to a cubicBezier token.`;
        }
      } else {
        const err = validateLiteralValueForType('cubicBezier', tf);
        if (err) return err;
      }
      return null;
    }
    case 'typography': {
      if (
        typeof value !== 'object' ||
        value === null ||
        Array.isArray(value) ||
        !('lineHeight' in value)
      ) {
        return 'typography token value must be a structured { fontFamily, fontSize, fontWeight, letterSpacing, lineHeight } object.';
      }
      if (typeof value.fontFamily === 'string') {
        const s = checkSafeTokenString(value.fontFamily, { allowAlias: true });
        if (s) return s;
      } else {
        const err = validateLiteralValueForType('fontFamily', value.fontFamily);
        if (err) return err;
      }
      for (const dimField of ['fontSize', 'letterSpacing'] as const) {
        const raw = value[dimField];
        const s = checkSafeTokenString(raw, { allowAlias: true });
        if (s) return s;
        if (!extractAliasTarget(raw) && !DIMENSION_REGEX.test(raw.trim())) {
          return `Invalid typography ${dimField} '${raw}'.`;
        }
      }
      if (typeof value.fontWeight === 'string') {
        const s = checkSafeTokenString(value.fontWeight, { allowAlias: true });
        if (s) return s;
        if (!extractAliasTarget(value.fontWeight)) {
          const err = validateLiteralValueForType('fontWeight', value.fontWeight);
          if (err) return err;
        }
      } else {
        const err = validateLiteralValueForType('fontWeight', value.fontWeight);
        if (err) return err;
      }
      if (typeof value.lineHeight === 'string') {
        const s = checkSafeTokenString(value.lineHeight, { allowAlias: true });
        if (s) return s;
        if (!extractAliasTarget(value.lineHeight)) {
          return `typography.lineHeight string '${value.lineHeight}' must be a valid alias to a number token.`;
        }
      } else if (
        typeof value.lineHeight !== 'number' ||
        !Number.isFinite(value.lineHeight) ||
        value.lineHeight <= 0
      ) {
        return `Invalid typography.lineHeight '${String(value.lineHeight)}'; expected positive finite number multiplier.`;
      }
      return null;
    }
  }
}

export function inferTypeFromRawValue(raw: string): DtcgTokenType | null {
  const trimmed = raw.trim();
  if (isValidColorLiteral(trimmed)) return 'color';
  if (DURATION_REGEX.test(trimmed)) return 'duration';
  if (DIMENSION_REGEX.test(trimmed)) return 'dimension';
  if (/^-?(?:\d+\.?\d*|\.\d+)$/.test(trimmed)) return 'number';
  return null;
}

export function normalizeCssVarName(raw: string): string {
  return raw
    .trim()
    .replace(/^--+/, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-');
}
