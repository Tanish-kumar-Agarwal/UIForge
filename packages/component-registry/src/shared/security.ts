import { createHash } from 'node:crypto';
import { ErrorCategory, ErrorCode, UIForgeError } from '@uiforge/contracts';

export const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export const WINDOWS_RESERVED_BASENAME_RE = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?$/i;

export const MAX_RECURSION_DEPTH = 16;

export function sha256(value: unknown): string {
  return createHash('sha256').update(canonicalJson(value)).digest('hex');
}

export function canonicalJson(value: unknown, depth = 0): string {
  if (depth > MAX_RECURSION_DEPTH * 2) {
    throw new UIForgeError({
      code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
      category: ErrorCategory.VALIDATION,
      message: 'Canonical JSON serialization exceeded safe recursion depth.',
      remediationHint: 'Flatten cyclic or excessively nested metadata before hashing.',
    });
  }
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'boolean' || typeof value === 'number') {
    if (typeof value === 'number' && !Number.isFinite(value)) return 'null';
    return JSON.stringify(value);
  }
  if (typeof value === 'string') return JSON.stringify(value);
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJson(item, depth + 1)).join(',')}]`;
  }
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record)
      .filter((k) => !DANGEROUS_KEYS.has(k) && record[k] !== undefined)
      .sort((a, b) => a.localeCompare(b));
    return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(record[k], depth + 1)}`).join(',')}}`;
  }
  return 'null';
}

export function assertNoDangerousKeys(value: unknown, pathPrefix = 'root', depth = 0): void {
  if (depth > MAX_RECURSION_DEPTH) {
    throw new UIForgeError({
      code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
      category: ErrorCategory.SECURITY,
      message: `Untrusted metadata exceeded maximum nesting depth (${MAX_RECURSION_DEPTH}) at '${pathPrefix}'.`,
      remediationHint: 'Provide bounded, acyclic component metadata.',
    });
  }
  if (value === null || typeof value !== 'object') return;
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      assertNoDangerousKeys(value[i], `${pathPrefix}[${i}]`, depth + 1);
    }
    return;
  }
  for (const key of Object.keys(value as Record<string, unknown>)) {
    if (DANGEROUS_KEYS.has(key)) {
      throw new UIForgeError({
        code: ErrorCode.ERR_SECURITY_TOKEN_TAMPERED,
        category: ErrorCategory.SECURITY,
        message: `Blocked prototype-pollution key '${key}' at '${pathPrefix}'.`,
        remediationHint: 'Remove __proto__, constructor, and prototype keys from untrusted input.',
      });
    }
    assertNoDangerousKeys(
      (value as Record<string, unknown>)[key],
      `${pathPrefix}.${key}`,
      depth + 1,
    );
  }
}

export function assertSafeRelativePath(rawPath: string, context = 'path'): string {
  const segments = rawPath.split('/');
  if (
    !rawPath ||
    rawPath.startsWith('/') ||
    rawPath.includes('\\') ||
    rawPath.includes(':') ||
    /[\x00-\x1f\x7f]/.test(rawPath) ||
    segments.some(
      (seg) =>
        seg === '' ||
        seg === '.' ||
        seg === '..' ||
        seg.endsWith('.') ||
        seg.endsWith(' ') ||
        WINDOWS_RESERVED_BASENAME_RE.test(seg),
    ) ||
    !/^[a-zA-Z0-9._-]+(?:\/[a-zA-Z0-9._-]+)*$/.test(rawPath)
  ) {
    throw new UIForgeError({
      code: ErrorCode.ERR_SECURITY_PATH_TRAVERSAL,
      category: ErrorCategory.SECURITY,
      message: `Unsafe or reserved ${context} rejected: '${rawPath}'.`,
      remediationHint:
        'Provide a clean relative POSIX path without traversal, backslashes, drive letters, or reserved device names.',
    });
  }
  return rawPath;
}

export function deepFreeze<T>(value: T, seen = new WeakSet<object>()): Readonly<T> {
  if (value === null || typeof value !== 'object') return value;
  if (seen.has(value as object)) return value;
  seen.add(value as object);
  if (value instanceof Map) {
    for (const [k, v] of value.entries()) {
      deepFreeze(k, seen);
      deepFreeze(v, seen);
    }
  } else if (value instanceof Set) {
    for (const v of value.values()) deepFreeze(v, seen);
  } else if (Array.isArray(value)) {
    for (const item of value) deepFreeze(item, seen);
  } else {
    for (const prop of Object.getOwnPropertyNames(value)) {
      deepFreeze((value as Record<string, unknown>)[prop], seen);
    }
  }
  return Object.freeze(value);
}

export function normalizeTextToken(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}
