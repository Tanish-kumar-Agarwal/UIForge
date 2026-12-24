import * as fs from 'node:fs';
import * as path from 'node:path';
import { type SkippedFileReason, UIForgeError, ErrorCode, ErrorCategory } from '@uiforge/contracts';

export interface SecurityOptions {
  maxDepth?: number;
  maxFiles?: number;
  maxFileSize?: number;
  maxTotalBytes?: number;
  scanTimeoutMs?: number;
  customExclusions?: string[];
  signal?: AbortSignal;
}

export interface FileReadResult {
  content: string;
  bytesRead: number;
}

export type SafeReadDetailedResult =
  | { ok: true; content: string; bytesRead: number }
  | { ok: false; reason: SkippedFileReason; detail: string };

export interface SecurityCheckResult {
  allowed: boolean;
  reason?: SkippedFileReason;
  detail?: string;
  realPath?: string;
}

export interface ValidatedAppPath {
  relativePath: string;
  realPath: string;
}

const IS_CASE_INSENSITIVE = process.platform === 'win32';

/**
 * Normalizes path casing for platform-appropriate security comparisons.
 */
function normalizeCase(p: string): string {
  return IS_CASE_INSENSITIVE ? p.toLowerCase() : p;
}

/**
 * Standard sensitive or generated directory names that must never be traversed.
 */
export const SENSITIVE_DIRECTORIES = new Set([
  '.git',
  '.svn',
  '.hg',
  '.uiforge',
  '.aws',
  '.ssh',
  '.gnupg',
  'node_modules',
  'dist',
  'build',
  '.next',
  '.nuxt',
  '.svelte-kit',
  '.turbo',
  '.cache',
  'coverage',
  '.pnpm-store',
]);

/**
 * Standard sensitive file patterns containing credentials, auth tokens, or private keys.
 * Deliberately avoids false positives on design token files (e.g. tokens.json, token.ts).
 */
export const SENSITIVE_FILE_PATTERNS = [
  /^\.env(?:\..+)?$/i,
  /^\.(?:npmrc|pypirc|netrc|htpasswd|git-credentials)$/i,
  /\.(pem|key|pfx|p12|p8|jks|keystore|kdbx|ppk|crt|passwd|htpasswd|netrc|pypirc|npmrc|secret|tfstate|tfvars)$/i,
  /^(?:id_rsa|id_ed25519|id_ecdsa|id_dsa)(?:\..+)?$/i,
  /^(?:credentials|secrets?|service[-_]account|kubeconfig)(?:\.(?:json|ya?ml|toml|ini|txt|cfg|conf|xml|env))?$/i,
  /^(?:auth|token)\.(?:json|ya?ml|toml|ini|env)$/i,
  /\.token$/i,
];

/**
 * Local font asset extensions recorded by filename without reading binary contents.
 */
export const FONT_ASSET_EXTENSIONS = new Set(['.ttf', '.otf', '.woff', '.woff2', '.eot']);

/**
 * Binary file extensions that should not be read as text.
 */
export const BINARY_EXTENSIONS = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.webp',
  '.ico',
  '.bmp',
  '.tiff',
  '.mp4',
  '.mp3',
  '.wav',
  '.ogg',
  '.zip',
  '.tar',
  '.gz',
  '.7z',
  '.exe',
  '.dll',
  '.so',
  '.dylib',
  '.wasm',
  '.pdf',
  '.ttf',
  '.otf',
  '.woff',
  '.woff2',
  '.eot',
  '.bin',
  '.lockb',
]);

/**
 * Rule representation for Git-compatible ignore matching (tested subset of gitignore semantics).
 */
export interface IgnoreRule {
  baseDir: string;
  rawPattern: string;
  isNegated: boolean;
  isDirectoryOnly: boolean;
  isAnchored: boolean;
  regex: RegExp;
}

/**
 * Converts a gitignore-style glob pattern into a RegExp.
 */
function globToRegex(pattern: string, isAnchored: boolean): RegExp {
  let re = '';
  let i = 0;

  while (i < pattern.length) {
    const c = pattern[i];
    if (c === undefined) break;

    if (c === '\\' && i + 1 < pattern.length) {
      const next = pattern[i + 1] ?? '';
      re += escapeRegexChar(next);
      i += 2;
      continue;
    }

    if (c === '[') {
      const closeIdx = findClosingBracket(pattern, i);
      if (closeIdx !== -1) {
        let content = pattern.slice(i + 1, closeIdx);
        if (content.startsWith('!')) {
          content = '^' + content.slice(1);
        }
        re += `[${content}]`;
        i = closeIdx + 1;
        continue;
      }
    }

    if (c === '*' && pattern[i + 1] === '*') {
      if (pattern[i + 2] === '/') {
        re += '(?:.+/)?';
        i += 3;
      } else {
        re += '.*';
        i += 2;
      }
    } else if (c === '*') {
      re += '[^/]*';
      i++;
    } else if (c === '?') {
      re += '[^/]';
      i++;
    } else {
      re += escapeRegexChar(c);
      i++;
    }
  }

  const flags = IS_CASE_INSENSITIVE ? 'i' : '';
  if (isAnchored) {
    return new RegExp(`^${re}(?:/.*)?$`, flags);
  }
  return new RegExp(`(?:^|/)${re}(?:/.*)?$`, flags);
}

function escapeRegexChar(c: string): string {
  return /[.*+?^${}()|[\]\\]/.test(c) ? `\\${c}` : c;
}

function findClosingBracket(pattern: string, start: number): number {
  let i = start + 1;
  if (pattern[i] === '!' || pattern[i] === '^') i++;
  if (pattern[i] === ']') i++;
  while (i < pattern.length) {
    if (pattern[i] === '\\') {
      i += 2;
      continue;
    }
    if (pattern[i] === ']') return i;
    i++;
  }
  return -1;
}

/**
 * Trims trailing unescaped spaces per gitignore semantics.
 */
function stripTrailingUnescapedSpaces(line: string): string {
  let end = line.length;
  while (end > 0 && line[end - 1] === ' ') {
    let backslashes = 0;
    let idx = end - 2;
    while (idx >= 0 && line[idx] === '\\') {
      backslashes++;
      idx--;
    }
    if (backslashes % 2 === 1) break;
    end--;
  }
  return line.slice(0, end);
}

/**
 * Ignore matcher supporting comments, escapes, negation, directory-only rules,
 * anchored paths, wildcards (*, **, ?), character classes, and nested ignore files.
 * Does not claim full parity with every libgit2/git edge case.
 */
export class GitIgnoreMatcher {
  private readonly rules: IgnoreRule[] = [];

  public addRules(baseDir: string, ignoreFileContent: string): void {
    const normalizedBase = baseDir.replace(/\\/g, '/').replace(/\/+$/, '');
    const lines = ignoreFileContent.split(/\r?\n/);

    for (const rawLine of lines) {
      const line = stripTrailingUnescapedSpaces(rawLine);
      if (!line) continue;
      if (line.startsWith('#')) continue;

      let pattern = line;
      let isNegated = false;

      if (pattern.startsWith('!')) {
        isNegated = true;
        pattern = pattern.slice(1);
      } else if (pattern.startsWith('\\#') || pattern.startsWith('\\!')) {
        pattern = pattern.slice(1);
      }

      if (!pattern) continue;

      let isDirectoryOnly = false;
      if (pattern.endsWith('/') && !pattern.endsWith('\\/')) {
        isDirectoryOnly = true;
        pattern = pattern.slice(0, -1);
      }

      if (!pattern) continue;

      let isAnchored = false;
      if (pattern.startsWith('/')) {
        isAnchored = true;
        pattern = pattern.slice(1);
      } else if (pattern.includes('/')) {
        isAnchored = true;
      }

      const regex = globToRegex(pattern, isAnchored);
      this.rules.push({
        baseDir: normalizedBase,
        rawPattern: rawLine,
        isNegated,
        isDirectoryOnly,
        isAnchored,
        regex,
      });
    }
  }

  public isIgnored(targetPath: string, isDirectory: boolean): boolean {
    const normalizedTarget = targetPath.replace(/\\/g, '/').replace(/\/+$/, '');
    const targetCmp = normalizeCase(normalizedTarget);
    let ignored = false;

    for (const rule of this.rules) {
      const baseCmp = normalizeCase(rule.baseDir);
      let relPath: string;

      if (targetCmp === baseCmp) {
        continue;
      } else if (targetCmp.startsWith(baseCmp + '/')) {
        relPath = normalizedTarget.slice(rule.baseDir.length + 1);
      } else {
        continue;
      }

      if (rule.isDirectoryOnly && !isDirectory) {
        // If an ancestor directory of relPath matches the directory-only rule, children are ignored too
        const segments = relPath.split('/');
        let ancestorMatched = false;
        for (let i = 1; i < segments.length; i++) {
          const ancestor = segments.slice(0, i).join('/');
          if (rule.regex.test(ancestor)) {
            ancestorMatched = true;
            break;
          }
        }
        if (ancestorMatched) {
          ignored = !rule.isNegated;
        }
        continue;
      }

      if (rule.regex.test(relPath)) {
        ignored = !rule.isNegated;
      }
    }

    return ignored;
  }
}

function isSensitiveDirName(name: string): boolean {
  return SENSITIVE_DIRECTORIES.has(name.toLowerCase());
}

function isSensitiveFileName(name: string): boolean {
  return SENSITIVE_FILE_PATTERNS.some((pattern) => pattern.test(name));
}

function getOpenedFileStats(fd: number): fs.BigIntStats {
  return fs.fstatSync(fd, { bigint: true });
}

/**
 * Filesystem Security Boundary Manager.
 * Enforces canonical containment, symlink rejection, sensitive-file shielding,
 * bounded file-descriptor reads with identity verification, total-byte/timeout budgets,
 * and AbortSignal cancellation across every read path in the analyzer.
 *
 * Residual risk note: Node.js on Windows lacks openat/O_RESOLVE_BENEATH, so a
 * concurrent local process with write access could still race parent directories
 * outside the opened file descriptor. Descriptor identity checks minimize but do
 * not mathematically eliminate OS-level TOCTOU risks.
 */
export class SecurityBoundaryManager {
  readonly canonicalRoot: string;
  readonly maxDepth: number;
  readonly maxFiles: number;
  readonly maxFileSize: number;
  readonly maxTotalBytes: number;
  readonly scanTimeoutMs: number;
  readonly ignoreMatcher: GitIgnoreMatcher;
  readonly visitedRealDirs: Set<string>;
  readonly customExclusions: string[];
  readonly customExclusionMatcher: GitIgnoreMatcher;
  readonly limitsHit: Set<string>;

  private readonly signal?: AbortSignal;
  private readonly deadlineMs: number;
  private bytesReadTotal = 0;
  private readonly loadedIgnoreDirs = new Set<string>();

  constructor(rawRootPath: string, options: SecurityOptions = {}) {
    if (!rawRootPath || typeof rawRootPath !== 'string' || rawRootPath.includes('\0')) {
      throw new UIForgeError({
        code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
        category: ErrorCategory.VALIDATION,
        message: 'A valid project root directory must be specified',
      });
    }

    const resolved = path.resolve(rawRootPath);
    if (!fs.existsSync(resolved)) {
      throw new UIForgeError({
        code: ErrorCode.ERR_SECURITY_PATH_TRAVERSAL,
        category: ErrorCategory.SECURITY,
        message: 'Project root directory does not exist',
        remediationHint: 'Provide a valid existing directory path',
      });
    }

    try {
      this.canonicalRoot = fs.realpathSync(resolved);
      const rootStat = fs.statSync(this.canonicalRoot);
      if (!rootStat.isDirectory()) {
        throw new UIForgeError({
          code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
          category: ErrorCategory.VALIDATION,
          message: 'Project root path must be a directory',
        });
      }
    } catch (err) {
      if (err instanceof UIForgeError) throw err;
      throw new UIForgeError({
        code: ErrorCode.ERR_SECURITY_PATH_TRAVERSAL,
        category: ErrorCategory.SECURITY,
        message: 'Failed to resolve canonical project root directory',
      });
    }

    this.maxDepth = options.maxDepth ?? 10;
    this.maxFiles = options.maxFiles ?? 1000;
    this.maxFileSize = options.maxFileSize ?? 1_048_576; // 1 MB default
    this.maxTotalBytes = options.maxTotalBytes ?? 20 * 1_048_576; // 20 MB default
    this.scanTimeoutMs = options.scanTimeoutMs ?? 30_000; // 30 s default
    this.signal = options.signal;
    this.deadlineMs = Date.now() + this.scanTimeoutMs;

    this.customExclusions = (options.customExclusions ?? []).filter(
      (entry) => typeof entry === 'string' && entry.trim().length > 0,
    );
    this.ignoreMatcher = new GitIgnoreMatcher();
    this.customExclusionMatcher = new GitIgnoreMatcher();
    if (this.customExclusions.length > 0) {
      this.customExclusionMatcher.addRules(this.canonicalRoot, this.customExclusions.join('\n'));
    }

    this.visitedRealDirs = new Set<string>();
    this.limitsHit = new Set<string>();

    this.registerDirectory(this.canonicalRoot);
  }

  public getTotalBytesRead(): number {
    return this.bytesReadTotal;
  }

  /**
   * Checks whether cancellation or scan timeout has fired.
   */
  public checkLimitState(): 'CANCELLED' | 'SCAN_TIMEOUT_EXCEEDED' | null {
    if (this.signal?.aborted) {
      this.limitsHit.add('CANCELLED');
      return 'CANCELLED';
    }
    if (Date.now() > this.deadlineMs) {
      this.limitsHit.add('SCAN_TIMEOUT_EXCEEDED');
      return 'SCAN_TIMEOUT_EXCEEDED';
    }
    return null;
  }

  /**
   * Converts an absolute path inside canonicalRoot to a sanitized POSIX relative path.
   */
  public toRelativePath(targetPath: string): string {
    const rel = path.relative(this.canonicalRoot, targetPath).replace(/\\/g, '/');
    return rel || '.';
  }

  /**
   * Validates a monorepo targetApplication path, rejecting traversal, absolute paths,
   * sensitive directories, symlinks, and missing or non-directory targets.
   */
  public validateApplicationPath(targetApplication: string): ValidatedAppPath {
    if (!targetApplication || typeof targetApplication !== 'string') {
      throw new UIForgeError({
        code: ErrorCode.ERR_SECURITY_PATH_TRAVERSAL,
        category: ErrorCategory.SECURITY,
        message: 'Invalid targetApplication: must be a non-empty relative path',
      });
    }

    if (
      targetApplication.includes('\0') ||
      path.isAbsolute(targetApplication) ||
      /^[a-zA-Z]:/.test(targetApplication) ||
      targetApplication.startsWith('\\\\') ||
      targetApplication.startsWith('/')
    ) {
      throw new UIForgeError({
        code: ErrorCode.ERR_SECURITY_PATH_TRAVERSAL,
        category: ErrorCategory.SECURITY,
        message: 'targetApplication must be a relative path contained within project root',
      });
    }

    const segments = targetApplication.split(/[\\/]+/).filter((s) => s.length > 0 && s !== '.');
    if (segments.length === 0) {
      throw new UIForgeError({
        code: ErrorCode.ERR_SECURITY_PATH_TRAVERSAL,
        category: ErrorCategory.SECURITY,
        message: 'targetApplication must point to a subdirectory within project root',
      });
    }

    for (const seg of segments) {
      if (seg === '..') {
        throw new UIForgeError({
          code: ErrorCode.ERR_SECURITY_PATH_TRAVERSAL,
          category: ErrorCategory.SECURITY,
          message: 'targetApplication must not contain parent-directory traversal segments',
        });
      }
      if (isSensitiveDirName(seg)) {
        throw new UIForgeError({
          code: ErrorCode.ERR_SECURITY_PATH_TRAVERSAL,
          category: ErrorCategory.SECURITY,
          message: `targetApplication references an excluded directory: ${seg}`,
        });
      }
    }

    const normalizedRel = segments.join('/');
    let current = this.canonicalRoot;
    for (const seg of segments) {
      current = path.join(current, seg);
      let lstat: fs.Stats;
      try {
        lstat = fs.lstatSync(current);
      } catch {
        throw new UIForgeError({
          code: ErrorCode.ERR_SECURITY_PATH_TRAVERSAL,
          category: ErrorCategory.SECURITY,
          message: `targetApplication directory does not exist: ${normalizedRel}`,
        });
      }
      if (lstat.isSymbolicLink()) {
        throw new UIForgeError({
          code: ErrorCode.ERR_SECURITY_PATH_TRAVERSAL,
          category: ErrorCategory.SECURITY,
          message: `targetApplication must not traverse symbolic links: ${normalizedRel}`,
        });
      }
      if (!lstat.isDirectory()) {
        throw new UIForgeError({
          code: ErrorCode.ERR_SECURITY_PATH_TRAVERSAL,
          category: ErrorCategory.SECURITY,
          message: `targetApplication must be a directory: ${normalizedRel}`,
        });
      }
    }

    let realPath: string;
    try {
      realPath = fs.realpathSync(current);
    } catch {
      throw new UIForgeError({
        code: ErrorCode.ERR_SECURITY_PATH_TRAVERSAL,
        category: ErrorCategory.SECURITY,
        message: `Failed to canonicalize targetApplication: ${normalizedRel}`,
      });
    }

    if (!this.isWithinRoot(realPath)) {
      throw new UIForgeError({
        code: ErrorCode.ERR_SECURITY_PATH_TRAVERSAL,
        category: ErrorCategory.SECURITY,
        message: 'targetApplication escapes the authorized project root',
      });
    }

    return {
      relativePath: normalizedRel,
      realPath,
    };
  }

  /**
   * Evaluates a resolved symlink target against containment, sensitive-alias,
   * cycle-detection, and default-skip policies.
   */
  public evaluateSymlinkTarget(
    entryName: string,
    targetRealPath: string,
    isDirectory: boolean,
  ): SecurityCheckResult {
    if (!this.isWithinRoot(targetRealPath)) {
      return {
        allowed: false,
        reason: 'SYMLINK_OUTSIDE_ROOT',
        detail: `Symlink '${entryName}' escapes project root`,
      };
    }

    const relTarget = this.toRelativePath(targetRealPath);
    const segments = relTarget.split('/').filter((s) => s.length > 0 && s !== '.');
    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i];
      if (!seg) continue;
      const isLastFile = !isDirectory && i === segments.length - 1;
      if (isLastFile) {
        if (isSensitiveFileName(seg)) {
          return {
            allowed: false,
            reason: 'SENSITIVE_SECRET',
            detail: `Symlink alias '${entryName}' targets sensitive file`,
          };
        }
      } else if (isSensitiveDirName(seg)) {
        return {
          allowed: false,
          reason: 'SENSITIVE_SECRET',
          detail: `Symlink alias '${entryName}' targets excluded directory`,
        };
      }
    }

    if (isDirectory && this.visitedRealDirs.has(normalizeCase(targetRealPath))) {
      return {
        allowed: false,
        reason: 'SYMLINK_LOOP',
        detail: `Recursive symlink cycle detected for '${entryName}'`,
      };
    }

    // Skip symbolic links by default to eliminate alias/race ambiguity
    return {
      allowed: false,
      reason: 'SYMLINK_SKIPPED',
      detail: `Symbolic link skipped by default security policy: ${entryName}`,
    };
  }

  /**
   * Evaluates whether a directory entry may be safely scanned.
   */
  public checkEntry(
    parentDir: string,
    entryName: string,
    isEntryDirectory: boolean,
  ): SecurityCheckResult {
    if (!entryName || entryName.includes('\0')) {
      return {
        allowed: false,
        reason: 'PERMISSION_DENIED',
        detail: 'Invalid entry name',
      };
    }

    const fullPath = path.join(parentDir, entryName);

    // 1. Directory exclusion check
    if (isEntryDirectory && isSensitiveDirName(entryName)) {
      return {
        allowed: false,
        reason: 'SENSITIVE_SECRET',
        detail: `Excluded meta directory: ${entryName}`,
      };
    }

    // 2. Sensitive file pattern check
    if (!isEntryDirectory && isSensitiveFileName(entryName)) {
      return {
        allowed: false,
        reason: 'SENSITIVE_SECRET',
        detail: `Shielded secret-bearing file: ${entryName}`,
      };
    }

    // 3. Binary file extension check
    if (!isEntryDirectory) {
      const ext = path.extname(entryName).toLowerCase();
      if (BINARY_EXTENSIONS.has(ext)) {
        return {
          allowed: false,
          reason: 'BINARY_FILE',
          detail: `Excluded binary extension: ${ext}`,
        };
      }
    }

    // 4. Custom exclusions (exact names, relative paths, or globs)
    if (
      this.customExclusions.length > 0 &&
      this.customExclusionMatcher.isIgnored(fullPath, isEntryDirectory)
    ) {
      return {
        allowed: false,
        reason: 'GITIGNORE',
        detail: `Matched custom exclusion: ${entryName}`,
      };
    }

    // 5. .gitignore matching
    if (this.ignoreMatcher.isIgnored(fullPath, isEntryDirectory)) {
      return {
        allowed: false,
        reason: 'GITIGNORE',
        detail: `Ignored by .gitignore: ${entryName}`,
      };
    }

    // 6. Symlink & special-file check via lstatSync (catches broken symlinks too)
    try {
      const lstat = fs.lstatSync(fullPath);
      if (lstat.isSymbolicLink()) {
        let realPath: string;
        try {
          realPath = fs.realpathSync(fullPath);
        } catch {
          return {
            allowed: false,
            reason: 'NOT_FOUND',
            detail: `Broken or unresolvable symbolic link: ${entryName}`,
          };
        }

        let targetIsDir = isEntryDirectory;
        try {
          targetIsDir = fs.statSync(realPath).isDirectory();
        } catch {
          return {
            allowed: false,
            reason: 'PERMISSION_DENIED',
            detail: `Cannot stat symlink target: ${entryName}`,
          };
        }

        return this.evaluateSymlinkTarget(entryName, realPath, targetIsDir);
      }

      if (!lstat.isFile() && !lstat.isDirectory()) {
        return {
          allowed: false,
          reason: 'PERMISSION_DENIED',
          detail: `Unsupported special filesystem entry: ${entryName}`,
        };
      }
    } catch (err) {
      const nodeErr = err as NodeJS.ErrnoException;
      if (nodeErr.code === 'ENOENT') {
        // Entry does not exist on disk yet (e.g. direct unit check before creation)
        return { allowed: true };
      }
      return {
        allowed: false,
        reason: 'PERMISSION_DENIED',
        detail: `Cannot stat entry (${nodeErr.code ?? 'UNKNOWN'}): ${entryName}`,
      };
    }

    return { allowed: true };
  }

  /**
   * Verifies a path exists within the authorized root without traversing symlinks,
   * sensitive directories, sensitive files, or ignore exclusions.
   */
  public safePathExists(targetPath: string, expectedKind: 'file' | 'dir' | 'any' = 'any'): boolean {
    const resolved = path.resolve(targetPath);
    if (!this.isWithinRoot(resolved)) return false;

    const rel = path.relative(this.canonicalRoot, resolved);
    const segments = rel ? rel.split(path.sep).filter((s) => s.length > 0) : [];

    let current = this.canonicalRoot;
    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i];
      if (!seg) continue;
      current = path.join(current, seg);
      const isLast = i === segments.length - 1;

      if (isLast && expectedKind === 'file') {
        if (isSensitiveFileName(seg)) return false;
      } else if (isSensitiveDirName(seg)) {
        return false;
      }

      try {
        const lstat = fs.lstatSync(current);
        if (lstat.isSymbolicLink()) return false;
        if (!isLast && !lstat.isDirectory()) return false;
        if (isLast) {
          if (expectedKind === 'file' && !lstat.isFile()) return false;
          if (expectedKind === 'dir' && !lstat.isDirectory()) return false;
          if (expectedKind === 'any' && !lstat.isFile() && !lstat.isDirectory()) return false;
          const isDir = lstat.isDirectory();
          if (
            this.customExclusions.length > 0 &&
            this.customExclusionMatcher.isIgnored(current, isDir)
          ) {
            return false;
          }
          if (this.ignoreMatcher.isIgnored(current, isDir)) return false;
        }
      } catch {
        return false;
      }
    }

    return true;
  }

  /**
   * Reads a file safely with path-segment symlink rejection, policy checks,
   * bounded file-descriptor reads, opened-file identity verification,
   * maxFileSize/maxTotalBytes budgets, timeout/cancellation, and binary probing.
   */
  public safeReadFileDetailed(
    targetPath: string,
    options: { bypassIgnoreCheck?: boolean; bypassBinaryExtCheck?: boolean } = {},
  ): SafeReadDetailedResult {
    const limitState = this.checkLimitState();
    if (limitState) {
      return {
        ok: false,
        reason: limitState,
        detail:
          limitState === 'CANCELLED' ? 'Analysis cancelled by caller' : 'Scan timeout exceeded',
      };
    }

    if (!targetPath || targetPath.includes('\0')) {
      return { ok: false, reason: 'PERMISSION_DENIED', detail: 'Invalid target path' };
    }

    const resolved = path.resolve(targetPath);
    if (!this.isWithinRoot(resolved)) {
      return {
        ok: false,
        reason: 'SYMLINK_OUTSIDE_ROOT',
        detail: 'Path escapes authorized project root',
      };
    }

    // Walk every relative segment inside canonicalRoot to block symlink aliases and secret paths
    const rel = path.relative(this.canonicalRoot, resolved);
    const segments = rel ? rel.split(path.sep).filter((s) => s.length > 0) : [];
    if (segments.length === 0) {
      return { ok: false, reason: 'PERMISSION_DENIED', detail: 'Target path is root directory' };
    }

    let current = this.canonicalRoot;
    let targetLstat: fs.BigIntStats | null = null;

    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i];
      if (!seg) continue;
      current = path.join(current, seg);
      const isLast = i === segments.length - 1;

      if (!isLast) {
        if (isSensitiveDirName(seg)) {
          return {
            ok: false,
            reason: 'SENSITIVE_SECRET',
            detail: `Blocked read inside excluded directory: ${seg}`,
          };
        }
      } else {
        if (isSensitiveFileName(seg)) {
          return {
            ok: false,
            reason: 'SENSITIVE_SECRET',
            detail: `Shielded secret-bearing file: ${seg}`,
          };
        }
        if (!options.bypassBinaryExtCheck) {
          const ext = path.extname(seg).toLowerCase();
          if (BINARY_EXTENSIONS.has(ext)) {
            return {
              ok: false,
              reason: 'BINARY_FILE',
              detail: `Excluded binary extension: ${ext}`,
            };
          }
        }
      }

      let lstat: fs.BigIntStats;
      try {
        lstat = fs.lstatSync(current, { bigint: true });
      } catch (err) {
        const code = (err as NodeJS.ErrnoException).code;
        return {
          ok: false,
          reason: code === 'ENOENT' ? 'NOT_FOUND' : 'PERMISSION_DENIED',
          detail: `Cannot stat path (${code ?? 'UNKNOWN'})`,
        };
      }

      if (lstat.isSymbolicLink()) {
        try {
          const realTarget = fs.realpathSync(current);
          if (!this.isWithinRoot(realTarget)) {
            return {
              ok: false,
              reason: 'SYMLINK_OUTSIDE_ROOT',
              detail: `Symlink '${seg}' escapes project root`,
            };
          }
        } catch {
          return {
            ok: false,
            reason: 'NOT_FOUND',
            detail: `Unresolvable symlink: ${seg}`,
          };
        }
        return {
          ok: false,
          reason: 'SYMLINK_SKIPPED',
          detail: `Refusing to read through symbolic link: ${seg}`,
        };
      }

      if (!isLast && !lstat.isDirectory()) {
        return { ok: false, reason: 'NOT_FOUND', detail: 'Parent segment is not a directory' };
      }

      if (isLast) {
        if (!lstat.isFile()) {
          return { ok: false, reason: 'PERMISSION_DENIED', detail: 'Target is not a regular file' };
        }
        targetLstat = lstat;
      }
    }

    if (!options.bypassIgnoreCheck) {
      if (
        this.customExclusions.length > 0 &&
        this.customExclusionMatcher.isIgnored(resolved, false)
      ) {
        return {
          ok: false,
          reason: 'GITIGNORE',
          detail: 'File matched custom exclusion rule',
        };
      }
      if (this.ignoreMatcher.isIgnored(resolved, false)) {
        return {
          ok: false,
          reason: 'GITIGNORE',
          detail: 'File ignored by .gitignore',
        };
      }
    }

    let fd: number | null = null;
    try {
      const realPath = fs.realpathSync(resolved);
      if (!this.isWithinRoot(realPath)) {
        return {
          ok: false,
          reason: 'SYMLINK_OUTSIDE_ROOT',
          detail: 'Canonical path escapes project root',
        };
      }

      const openFlags = fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW ?? 0);
      fd = fs.openSync(realPath, openFlags);
      const stat = getOpenedFileStats(fd);

      if (!stat.isFile()) {
        return { ok: false, reason: 'PERMISSION_DENIED', detail: 'Opened target is not a file' };
      }

      // Verify opened file identity matches lstat snapshot where supported
      if (targetLstat) {
        const devMismatch = stat.dev !== targetLstat.dev;
        const inoMismatch =
          stat.ino !== 0n && targetLstat.ino !== 0n && stat.ino !== targetLstat.ino;
        if (devMismatch || inoMismatch) {
          return {
            ok: false,
            reason: 'PERMISSION_DENIED',
            detail: 'File identity changed between check and open',
          };
        }
      }

      if (stat.size > BigInt(this.maxFileSize)) {
        this.limitsHit.add('MAX_FILE_SIZE_EXCEEDED');
        return {
          ok: false,
          reason: 'EXCEEDS_FILE_SIZE',
          detail: `File exceeds maxFileSize (${this.maxFileSize} bytes)`,
        };
      }

      const expectedSize = Number(stat.size);
      if (this.bytesReadTotal + expectedSize > this.maxTotalBytes) {
        this.limitsHit.add('MAX_TOTAL_BYTES_EXCEEDED');
        return {
          ok: false,
          reason: 'MAX_TOTAL_BYTES_EXCEEDED',
          detail: `Cumulative read budget exceeded (${this.maxTotalBytes} bytes)`,
        };
      }

      const buffer = Buffer.alloc(expectedSize);
      let totalRead = 0;
      while (totalRead < expectedSize) {
        const chunk = fs.readSync(fd, buffer, totalRead, expectedSize - totalRead, totalRead);
        if (chunk === 0) break;
        totalRead += chunk;
      }

      // Detect unexpected concurrent growth past maxFileSize using a 1-byte probe
      if (expectedSize >= this.maxFileSize) {
        const extra = Buffer.alloc(1);
        const extraRead = fs.readSync(fd, extra, 0, 1, totalRead);
        if (extraRead > 0) {
          this.limitsHit.add('MAX_FILE_SIZE_EXCEEDED');
          return {
            ok: false,
            reason: 'EXCEEDS_FILE_SIZE',
            detail: `File grew beyond maxFileSize (${this.maxFileSize} bytes) during read`,
          };
        }
      }

      this.bytesReadTotal += totalRead;

      // Binary probe on first 512 bytes
      const probeLength = Math.min(totalRead, 512);
      for (let i = 0; i < probeLength; i++) {
        if (buffer[i] === 0) {
          return {
            ok: false,
            reason: 'BINARY_FILE',
            detail: 'Detected binary null byte in file header',
          };
        }
      }

      return {
        ok: true,
        content: buffer.toString('utf8', 0, totalRead),
        bytesRead: totalRead,
      };
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      return {
        ok: false,
        reason: code === 'ELOOP' ? 'SYMLINK_SKIPPED' : 'PERMISSION_DENIED',
        detail: `Failed safe file read (${code ?? 'UNKNOWN'})`,
      };
    } finally {
      if (fd !== null) {
        try {
          fs.closeSync(fd);
        } catch {
          // Ignore close error
        }
      }
    }
  }

  /**
   * Reads a file safely returning content and byte count, or null if disallowed/unreadable.
   */
  public safeReadFile(targetPath: string): FileReadResult | null {
    const res = this.safeReadFileDetailed(targetPath);
    if (!res.ok) return null;
    return { content: res.content, bytesRead: res.bytesRead };
  }

  /**
   * Confirms whether a canonical path is contained strictly within the project root.
   */
  public isWithinRoot(resolvedPath: string): boolean {
    const rootCmp = normalizeCase(this.canonicalRoot);
    const targetCmp = normalizeCase(resolvedPath);
    return targetCmp === rootCmp || targetCmp.startsWith(rootCmp + path.sep);
  }

  /**
   * Registers a directory's real path to prevent cycle traversal and safely loads
   * any nested .gitignore file contained within it.
   */
  public registerDirectory(realPath: string): void {
    if (!this.isWithinRoot(realPath)) return;
    const key = normalizeCase(realPath);
    this.visitedRealDirs.add(key);

    if (this.loadedIgnoreDirs.has(key)) return;
    this.loadedIgnoreDirs.add(key);

    const nestedIgnore = path.join(realPath, '.gitignore');
    const res = this.safeReadFileDetailed(nestedIgnore, { bypassIgnoreCheck: true });
    if (res.ok) {
      this.ignoreMatcher.addRules(realPath, res.content);
    }
  }
}
