import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { ErrorCategory, ErrorCode, UIForgeError } from '@uiforge/contracts';
import type { FsPort } from './types.js';

export const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
export const WINDOWS_RESERVED_RE = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;

export function sha256Hex(content: string | Buffer): string {
  return crypto.createHash('sha256').update(content).digest('hex');
}

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  const rec = value as Record<string, unknown>;
  const keys = Object.keys(rec).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(rec[k])}`).join(',')}}`;
}

export function assertNoDangerousKeys(value: unknown, seen = new WeakSet<object>()): void {
  if (value === null || typeof value !== 'object') return;
  if (seen.has(value)) return;
  seen.add(value);
  if (Array.isArray(value)) {
    for (const item of value) assertNoDangerousKeys(item, seen);
    return;
  }
  for (const key of Object.keys(value as Record<string, unknown>)) {
    if (DANGEROUS_KEYS.has(key)) {
      throw new UIForgeError({
        code: ErrorCode.ERR_SECURITY_PATH_TRAVERSAL,
        category: ErrorCategory.SECURITY,
        message: `Rejected dangerous prototype-pollution key '${key}'.`,
      });
    }
    assertNoDangerousKeys((value as Record<string, unknown>)[key], seen);
  }
}

export function redactSecrets(raw: string): string {
  return raw
    .replace(/sk-[a-zA-Z0-9_-]{8,}/g, '[REDACTED]')
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]{8,}/gi, '[REDACTED]')
    .replace(
      /(api[_-]?key|token|secret|password)\s*[:=]\s*['"]?[A-Za-z0-9._~+/=-]{6,}['"]?/gi,
      '[REDACTED]',
    );
}

export function assertSafeRelativePath(relPath: string): string {
  if (!relPath || !relPath.trim() || relPath.includes('\0')) {
    throw new UIForgeError({
      code: ErrorCode.ERR_SECURITY_PATH_TRAVERSAL,
      category: ErrorCategory.SECURITY,
      message: `Invalid empty or NUL-containing path '${relPath}'.`,
    });
  }
  const trimmed = relPath;
  if (path.isAbsolute(trimmed) || /^[a-zA-Z]:/.test(trimmed) || trimmed.startsWith('\\\\')) {
    throw new UIForgeError({
      code: ErrorCode.ERR_SECURITY_PATH_TRAVERSAL,
      category: ErrorCategory.SECURITY,
      message: `Absolute or drive-prefixed target path forbidden: '${relPath}'.`,
    });
  }
  const normalized = trimmed.replaceAll('\\', '/');
  const parts = normalized.split('/');
  for (const seg of parts) {
    if (seg === '..') {
      throw new UIForgeError({
        code: ErrorCode.ERR_SECURITY_PATH_TRAVERSAL,
        category: ErrorCategory.SECURITY,
        message: `Path traversal segment '..' forbidden in '${relPath}'.`,
      });
    }
    if (WINDOWS_RESERVED_RE.test(seg)) {
      throw new UIForgeError({
        code: ErrorCode.ERR_SECURITY_PATH_TRAVERSAL,
        category: ErrorCategory.SECURITY,
        message: `Windows reserved device name forbidden in '${relPath}'.`,
      });
    }
    if (seg.includes(':')) {
      throw new UIForgeError({
        code: ErrorCode.ERR_SECURITY_PATH_TRAVERSAL,
        category: ErrorCategory.SECURITY,
        message: `Windows alternate data stream / colon character forbidden in '${relPath}'.`,
      });
    }
    if (seg !== '.' && seg.length > 0 && /[. ]$/.test(seg)) {
      throw new UIForgeError({
        code: ErrorCode.ERR_SECURITY_PATH_TRAVERSAL,
        category: ErrorCategory.SECURITY,
        message: `Trailing dot or space forbidden in path segment '${seg}'.`,
      });
    }
  }
  return parts.filter((s) => s.length > 0 && s !== '.').join('/');
}

export function resolveAuthorizedTarget(
  authorizedRoot: string,
  relativeTarget: string,
  fsPort: FsPort,
): { absPath: string; normalizedRelative: string; symlinkDetected: boolean } {
  const safeRel = assertSafeRelativePath(relativeTarget);
  const absRoot = path.resolve(authorizedRoot);
  const absTarget = path.resolve(absRoot, safeRel);
  const relBack = path.relative(absRoot, absTarget);
  if (relBack.startsWith('..') || path.isAbsolute(relBack)) {
    throw new UIForgeError({
      code: ErrorCode.ERR_SECURITY_PATH_TRAVERSAL,
      category: ErrorCategory.SECURITY,
      message: `Target '${relativeTarget}' escapes authorized root '${absRoot}'.`,
    });
  }

  let symlinkDetected = false;
  // Walk existing ancestors for symlinks/junctions pointing outside authorizedRoot
  const parts = safeRel.split('/');
  let cursor = absRoot;
  for (const part of parts) {
    cursor = path.join(cursor, part);
    if (fsPort.exists(cursor)) {
      if (fsPort.isSymlink(cursor)) {
        symlinkDetected = true;
        const real = fsPort.realpath(cursor);
        const realRoot = fsPort.exists(absRoot) ? fsPort.realpath(absRoot) : absRoot;
        const rRel = path.relative(realRoot, real);
        if (rRel.startsWith('..') || path.isAbsolute(rRel)) {
          throw new UIForgeError({
            code: ErrorCode.ERR_SECURITY_PATH_TRAVERSAL,
            category: ErrorCategory.SECURITY,
            message: `Symlink/junction '${cursor}' escapes authorized root '${realRoot}'.`,
          });
        }
      }
    }
  }

  return { absPath: absTarget, normalizedRelative: safeRel, symlinkDetected };
}

export function assertSafeCommandArgArray(command: ReadonlyArray<string>): void {
  if (command.length === 0) {
    throw new UIForgeError({
      code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
      category: ErrorCategory.VALIDATION,
      message: 'MCP command array cannot be empty.',
    });
  }
  for (const arg of command) {
    if (typeof arg !== 'string' || arg.length === 0 || /[\0\r\n]/.test(arg)) {
      throw new UIForgeError({
        code: ErrorCode.ERR_SECURITY_PATH_TRAVERSAL,
        category: ErrorCategory.SECURITY,
        message: 'Unsafe control character or empty token in command argument array.',
      });
    }
    if (/[;&|`$<>]/.test(arg) && command.length === 1) {
      throw new UIForgeError({
        code: ErrorCode.ERR_SECURITY_PATH_TRAVERSAL,
        category: ErrorCategory.SECURITY,
        message: `Shell metacharacter detected in single executable token '${arg}'. Pass separate args array.`,
      });
    }
  }
}

export const NODE_FS_PORT: FsPort = {
  exists: (p) => {
    try {
      fs.lstatSync(p);
      return true;
    } catch {
      return false;
    }
  },
  isSymlink: (p) => {
    try {
      return fs.lstatSync(p).isSymbolicLink();
    } catch {
      return false;
    }
  },
  realpath: (p) => fs.realpathSync(p),
  readFile: (p) => fs.readFileSync(p, 'utf8'),
  writeFile: (p, content) => {
    fs.mkdirSync(path.dirname(p), { recursive: true });
    const tmp = `${p}.uiforge-tmp-${process.pid}-${crypto.randomBytes(6).toString('hex')}`;
    fs.writeFileSync(tmp, content, 'utf8');
    fs.renameSync(tmp, p);
  },
  mkdir: (p) => fs.mkdirSync(p, { recursive: true }),
  removeFile: (p) => fs.unlinkSync(p),
  readdir: (p) => fs.readdirSync(p),
};
