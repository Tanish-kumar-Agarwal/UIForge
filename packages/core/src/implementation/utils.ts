import { createHash } from 'node:crypto';

export const IMPLEMENTATION_ENGINE_VERSION = '1.0.0';

/**
 * Computes lowercase hexadecimal SHA-256 of UTF-8 text or raw bytes.
 * Provides tamper-evidence and drift detection only — NOT independent authentication.
 */
export function sha256(input: string | Uint8Array): string {
  return createHash('sha256').update(input).digest('hex');
}

/**
 * Produces deterministic JSON with lexicographically sorted object keys so hashes
 * and plans remain identical across key insertion orders.
 */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(sortValue(value));
}

function sortValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sortValue);
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      const prop = (value as Record<string, unknown>)[key];
      if (prop !== undefined) {
        out[key] = sortValue(prop);
      }
    }
    return out;
  }
  return value;
}

/**
 * Recursively freezes plain objects and arrays to prevent post-generation mutation.
 */
export function deepFreeze<T>(value: T): T {
  if (value === null || typeof value !== 'object') {
    return value;
  }
  if (Object.isFrozen(value)) {
    return value;
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      deepFreeze(item);
    }
    return Object.freeze(value);
  }
  for (const key of Object.keys(value as Record<string, unknown>)) {
    deepFreeze((value as Record<string, unknown>)[key]);
  }
  return Object.freeze(value);
}

/**
 * Creates a deterministic prefixed uppercase hex identifier (e.g. IPL-A1B2C3D4E5F6).
 */
export function makeImplId(prefix: string, seedParts: ReadonlyArray<string | number>): string {
  const digest = sha256(seedParts.map(String).join('|')).slice(0, 12).toUpperCase();
  return `${prefix}-${digest}`;
}

export function normalizePosix(rawPath: string): string {
  return rawPath.replace(/\\/g, '/').replace(/^\.\//, '');
}

export function byteLengthUtf8(text: string): number {
  return Buffer.byteLength(text, 'utf8');
}

export function dedupeStrings(items: ReadonlyArray<string>): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of items) {
    const trimmed = item.trim();
    if (trimmed && !seen.has(trimmed)) {
      seen.add(trimmed);
      out.push(trimmed);
    }
  }
  return out;
}

export function toCssCustomPropName(tokenPath: string): string {
  const cleaned = tokenPath
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9.-]+/g, '-')
    .replace(/\./g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (!cleaned || !/^[a-z]/.test(cleaned)) {
    return `--uiforge-token-${sha256(tokenPath).slice(0, 8)}`;
  }
  return `--${cleaned}`;
}

export function escapeTsxText(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\{/g, '&#123;')
    .replace(/\}/g, '&#125;');
}

export function escapeJsString(text: string): string {
  return JSON.stringify(text);
}
