import { randomBytes } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  ErrorCategory,
  ErrorCode,
  ImplementationChangeManifestSchema,
  SafeImplRelativePathSchema,
  UIForgeError,
  type FileChangeOperation,
  type ImplementationChangeManifest,
  type ImplementationPlan,
  type ObservedFileChange,
} from '@uiforge/contracts';
import type {
  ManifestReconcilerInput,
  TransactionalApplyFaultOptions,
  WalJournalEntry,
} from './types.js';
import { canonicalJson, makeImplId, normalizePosix, sha256 } from './utils.js';

const IS_WINDOWS = process.platform === 'win32';
const MAX_SINGLE_FILE_BYTES = 1024 * 1024; // 1 MiB bounded output per file
const MAX_TOTAL_BATCH_BYTES = 8 * 1024 * 1024; // 8 MiB bounded output per execution
const WAL_DIR_RELATIVE = '.uiforge/wal';

const WINDOWS_RESERVED_RE = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?$/i;

const PROTECTED_PATTERNS: ReadonlyArray<RegExp> = [
  /^\.env(?:\..+)?$/i,
  /(?:^|\/)\.env(?:\..+)?$/i,
  /\.(?:pem|key|pfx|p12|p8|jks|keystore|kdbx|ppk|secret|tfstate|tfvars)$/i,
  /(?:^|\/)(?:id_rsa|id_ed25519|id_ecdsa|id_dsa)(?:\..+)?$/i,
  /(?:^|\/)(?:credentials|secrets?|service[-_]account)(?:\.(?:json|ya?ml|toml|ini|txt|env))?$/i,
  /(?:^|\/)(?:pnpm-lock\.yaml|package-lock\.json|yarn\.lock|bun\.lockb?)$/i,
  /(?:^|\/)(?:AGENTS|GEMINI|CLAUDE)\.md$/i,
  /^\.claude\//i,
  /^\.github\/workflows\//i,
  /(?:^|\/)migrations?\//i,
  /(?:^|\/)(?:auth|security)(?:[-_.]config|[-_.]policy)?\.(?:ts|js|json|ya?ml)$/i,
  /^\.git\//i,
  /^\.uiforge\//i,
];

function normCase(p: string): string {
  return IS_WINDOWS ? p.toLowerCase() : p;
}

/**
 * Validates that a relative path is safe, POSIX-normalized, and cannot escape a workspace root.
 */
export function assertSafeImplPath(rawPath: string): string {
  const candidate = rawPath;
  if (!candidate || candidate.trim().length === 0 || candidate.includes('\0')) {
    throw new UIForgeError({
      code: ErrorCode.ERR_SECURITY_PATH_TRAVERSAL,
      category: ErrorCategory.SECURITY,
      message: `Unsafe implementation path rejected (empty or NUL byte): '${rawPath}'.`,
    });
  }
  if (
    candidate.startsWith('/') ||
    candidate.startsWith('\\') ||
    candidate.startsWith('./') ||
    /^[a-zA-Z]:/.test(candidate) ||
    candidate.startsWith('//') ||
    candidate.includes('\\') ||
    candidate.includes(':')
  ) {
    throw new UIForgeError({
      code: ErrorCode.ERR_SECURITY_PATH_TRAVERSAL,
      category: ErrorCategory.SECURITY,
      message: `Unsafe implementation path rejected (absolute, drive, UNC, backslash, or ADS): '${rawPath}'.`,
    });
  }
  const normalized = normalizePosix(candidate);
  const segments = normalized.split('/');
  for (const seg of segments) {
    if (
      !seg ||
      seg === '.' ||
      seg === '..' ||
      seg.endsWith('.') ||
      seg.endsWith(' ') ||
      WINDOWS_RESERVED_RE.test(seg)
    ) {
      throw new UIForgeError({
        code: ErrorCode.ERR_SECURITY_PATH_TRAVERSAL,
        category: ErrorCategory.SECURITY,
        message: `Unsafe implementation path rejected (segment '${seg}'): '${rawPath}'.`,
      });
    }
  }
  const parsed = SafeImplRelativePathSchema.safeParse(normalized);
  if (!parsed.success) {
    throw new UIForgeError({
      code: ErrorCode.ERR_SECURITY_PATH_TRAVERSAL,
      category: ErrorCategory.SECURITY,
      message: `Unsafe implementation path rejected by contract schema: '${rawPath}'.`,
    });
  }
  return normalized;
}

/**
 * Classifies protected project files that must not be silently overwritten.
 */
export function isProtectedPath(relativePath: string): boolean {
  const posix = normalizePosix(relativePath);
  return PROTECTED_PATTERNS.some((re) => re.test(posix));
}

/**
 * Resolves a workspace-relative target path while rejecting escaping AND in-root symlinks/junctions.
 */
export function resolveContainedTarget(rootDir: string, relativePath: string): string {
  const safeRel = assertSafeImplPath(relativePath);
  if (!path.isAbsolute(rootDir)) {
    throw new UIForgeError({
      code: ErrorCode.ERR_SECURITY_PATH_TRAVERSAL,
      category: ErrorCategory.SECURITY,
      message: `Workspace root must be an absolute path: '${rootDir}'.`,
    });
  }
  const realRoot = fs.realpathSync(rootDir);
  const realRootNorm = normCase(realRoot);
  const sep = path.sep;
  const parts = safeRel.split('/');

  // Inspect every existing path prefix for symlinks or junctions before touching the target.
  let current = realRoot;
  for (let i = 0; i < parts.length; i++) {
    current = path.join(current, parts[i]!);
    let stat: fs.Stats | undefined;
    try {
      stat = fs.lstatSync(current);
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      if (code === 'ENOENT') {
        break;
      }
      throw err;
    }
    if (stat.isSymbolicLink()) {
      throw new UIForgeError({
        code: ErrorCode.ERR_SECURITY_PATH_TRAVERSAL,
        category: ErrorCategory.SECURITY,
        message: `Symlink/junction blocked inside implementation path '${safeRel}'.`,
      });
    }
    const realCurrent = fs.realpathSync(current);
    const realCurrentNorm = normCase(realCurrent);
    if (realCurrentNorm !== realRootNorm && !realCurrentNorm.startsWith(realRootNorm + sep)) {
      throw new UIForgeError({
        code: ErrorCode.ERR_SECURITY_PATH_TRAVERSAL,
        category: ErrorCategory.SECURITY,
        message: `Resolved path escaped workspace root for '${safeRel}'.`,
      });
    }
  }

  const finalTarget = path.resolve(realRoot, ...parts);
  const finalNorm = normCase(finalTarget);
  if (!finalNorm.startsWith(realRootNorm + sep)) {
    throw new UIForgeError({
      code: ErrorCode.ERR_SECURITY_PATH_TRAVERSAL,
      category: ErrorCategory.SECURITY,
      message: `Target path '${safeRel}' escapes workspace root.`,
    });
  }
  return finalTarget;
}

/**
 * Generates a deterministic, minimal unified diff with prefix/suffix trimming and 3 context lines.
 */
export function createUnifiedDiff(
  relativePath: string,
  beforeText: string | undefined,
  afterText: string | undefined,
): { diff: string; linesAdded: number; linesRemoved: number } {
  const beforeLines = beforeText === undefined ? [] : beforeText.replace(/\r\n/g, '\n').split('\n');
  const afterLines = afterText === undefined ? [] : afterText.replace(/\r\n/g, '\n').split('\n');

  if (beforeText === undefined && afterText === undefined) {
    return { diff: '', linesAdded: 0, linesRemoved: 0 };
  }
  if (beforeText === afterText) {
    return { diff: '', linesAdded: 0, linesRemoved: 0 };
  }

  const oldHeader = beforeText === undefined ? '/dev/null' : `a/${relativePath}`;
  const newHeader = afterText === undefined ? '/dev/null' : `b/${relativePath}`;

  if (beforeText === undefined) {
    const body = afterLines.map((l) => `+${l}`);
    return {
      diff: [
        `--- ${oldHeader}`,
        `+++ ${newHeader}`,
        `@@ -0,0 +1,${afterLines.length} @@`,
        ...body,
      ].join('\n'),
      linesAdded: afterLines.length,
      linesRemoved: 0,
    };
  }
  if (afterText === undefined) {
    const body = beforeLines.map((l) => `-${l}`);
    return {
      diff: [
        `--- ${oldHeader}`,
        `+++ ${newHeader}`,
        `@@ -1,${beforeLines.length} +0,0 @@`,
        ...body,
      ].join('\n'),
      linesAdded: 0,
      linesRemoved: beforeLines.length,
    };
  }

  let prefix = 0;
  while (
    prefix < beforeLines.length &&
    prefix < afterLines.length &&
    beforeLines[prefix] === afterLines[prefix]
  ) {
    prefix++;
  }
  let suffix = 0;
  while (
    suffix < beforeLines.length - prefix &&
    suffix < afterLines.length - prefix &&
    beforeLines[beforeLines.length - 1 - suffix] === afterLines[afterLines.length - 1 - suffix]
  ) {
    suffix++;
  }

  const ctx = 3;
  const ctxStart = Math.max(0, prefix - ctx);
  const oldMidEnd = beforeLines.length - suffix;
  const newMidEnd = afterLines.length - suffix;
  const oldCtxEnd = Math.min(beforeLines.length, oldMidEnd + ctx);
  const newCtxEnd = Math.min(afterLines.length, newMidEnd + ctx);

  const lines: string[] = [
    `--- ${oldHeader}`,
    `+++ ${newHeader}`,
    `@@ -${ctxStart + 1},${oldCtxEnd - ctxStart} +${ctxStart + 1},${newCtxEnd - ctxStart} @@`,
  ];

  for (let i = ctxStart; i < prefix; i++) {
    lines.push(` ${beforeLines[i]}`);
  }
  for (let i = prefix; i < oldMidEnd; i++) {
    lines.push(`-${beforeLines[i]}`);
  }
  for (let i = prefix; i < newMidEnd; i++) {
    lines.push(`+${afterLines[i]}`);
  }
  for (let i = oldMidEnd; i < oldCtxEnd; i++) {
    lines.push(` ${beforeLines[i]}`);
  }

  return {
    diff: lines.join('\n'),
    linesAdded: newMidEnd - prefix,
    linesRemoved: oldMidEnd - prefix,
  };
}

/**
 * Reads a bounded UTF-8 snapshot of workspace files (ignoring .git, .uiforge, node_modules, dist).
 */
export function snapshotWorkspaceHashes(rootDir: string): Record<string, string> {
  const realRoot = fs.realpathSync(rootDir);
  const out: Record<string, string> = {};
  const skipDirs = new Set([
    '.git',
    '.uiforge',
    'node_modules',
    'dist',
    'build',
    '.turbo',
    '.next',
  ]);

  function walk(dir: string, relPrefix: string): void {
    const entries = fs
      .readdirSync(dir, { withFileTypes: true })
      .sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      if (skipDirs.has(entry.name)) continue;
      if (entry.isSymbolicLink()) continue;
      const full = path.join(dir, entry.name);
      const rel = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        walk(full, rel);
      } else if (entry.isFile()) {
        const stat = fs.statSync(full);
        if (stat.size <= MAX_TOTAL_BATCH_BYTES) {
          out[normalizePosix(rel)] = sha256(fs.readFileSync(full));
        }
      }
    }
  }

  walk(realRoot, '');
  return out;
}

function writeFileAtomicSync(targetPath: string, data: Buffer): void {
  const dir = path.dirname(targetPath);
  fs.mkdirSync(dir, { recursive: true });
  const nonce = `${process.pid}-${randomBytes(6).toString('hex')}`;
  const tmpPath = `${targetPath}.${nonce}.uiforge-tmp`;
  // Use exclusive creation ('wx') so pre-planted temp symlinks cannot be clobbered.
  const fd = fs.openSync(tmpPath, 'wx', 0o600);
  try {
    fs.writeFileSync(fd, data);
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(tmpPath, targetPath);
}

const BUSINESS_LOGIC_FILE_RE =
  /(?:^|\/)(?:domain|services?|api|auth|security|billing|pricing|payments?|validation|validators?|state|store|hooks?|utils?\/(?:calc|math|money|auth))\//i;

const PROTECTED_DIFF_RULES: ReadonlyArray<{ label: string; re: RegExp }> = [
  {
    label: 'public-export-signature',
    re: /^\s*export\s+(?:async\s+)?(?:function|const|class|interface|type)\b/,
  },
  { label: 'api-or-network-call', re: /\b(?:fetch|axios|XMLHttpRequest|sendBeacon)\s*\(/ },
  {
    label: 'auth-or-authorization',
    re: /\b(?:jwt|oauth|session|isAuthorized|hasPermission|checkRole|requireAuth|csrf)\b/i,
  },
  {
    label: 'persistence-or-query',
    re: /\b(?:localStorage|sessionStorage|indexedDB|SELECT\s+|INSERT\s+|UPDATE\s+|DELETE\s+FROM)\b/i,
  },
  {
    label: 'calculation-or-validation',
    re: /\breturn\b.*(?:\*|\/|\+|-|Math\.round|Math\.floor|Math\.ceil)|\bthrow\s+new\s+/,
  },
];

export interface ProtectedDiffRisk {
  relativePath: string;
  categories: string[];
  reason: string;
}

/**
 * Inspects actual line-level changes between beforeText and afterText to catch silent
 * business-logic, API, auth, validation, or public-contract mutations even when a caller
 * sets modifiesBusinessLogic=false.
 */
export function detectProtectedDiffRisks(
  relativePath: string,
  beforeText: string | undefined,
  afterText: string | undefined,
): ProtectedDiffRisk | null {
  if (beforeText === undefined || afterText === undefined || beforeText === afterText) {
    return null;
  }
  // Pure CSS/stylesheet token edits do not trigger JS/TS business-logic heuristics.
  if (/\.(?:css|scss|less|md|txt)$/i.test(relativePath)) {
    return null;
  }
  const { diff } = createUnifiedDiff(relativePath, beforeText, afterText);
  const changedLines = diff
    .split('\n')
    .filter(
      (l) =>
        (l.startsWith('+') && !l.startsWith('+++')) || (l.startsWith('-') && !l.startsWith('---')),
    )
    .map((l) => l.slice(1));

  const matched = new Set<string>();
  for (const line of changedLines) {
    for (const rule of PROTECTED_DIFF_RULES) {
      if (rule.re.test(line)) {
        matched.add(rule.label);
      }
    }
  }
  if (BUSINESS_LOGIC_FILE_RE.test(relativePath) && changedLines.length > 0) {
    matched.add('protected-domain-path');
  }
  if (matched.size === 0) return null;
  const categories = Array.from(matched).sort();
  return {
    relativePath,
    categories,
    reason: `Detected protected code diff in '${relativePath}' (${categories.join(', ')}). Explicit allowBusinessLogicChanges authorization is required.`,
  };
}

function walDirPath(rootDir: string): string {
  return path.join(fs.realpathSync(rootDir), ...WAL_DIR_RELATIVE.split('/'));
}

function writeJournalSync(rootDir: string, entry: WalJournalEntry): string {
  const dir = walDirPath(rootDir);
  fs.mkdirSync(dir, { recursive: true });
  const filePath = path.join(dir, `${entry.journalId}.json`);
  writeFileAtomicSync(filePath, Buffer.from(JSON.stringify(entry, null, 2), 'utf8'));
  return filePath;
}

function isValidJournalEntry(raw: unknown): raw is WalJournalEntry {
  if (raw === null || typeof raw !== 'object') return false;
  const o = raw as Record<string, unknown>;
  if (
    typeof o.journalId !== 'string' ||
    typeof o.planId !== 'string' ||
    typeof o.planHash !== 'string' ||
    !/^[a-f0-9]{64}$/.test(o.planHash) ||
    !['IN_PROGRESS', 'COMMITTED', 'ROLLED_BACK', 'ROLLBACK_PARTIAL'].includes(String(o.status)) ||
    !Array.isArray(o.operations)
  ) {
    return false;
  }
  return o.operations.every((op) => {
    if (op === null || typeof op !== 'object') return false;
    const x = op as Record<string, unknown>;
    return (
      typeof x.operationId === 'string' &&
      typeof x.relativePath === 'string' &&
      ['CREATE', 'MODIFY', 'RENAME', 'DELETE', 'NO_CHANGE'].includes(String(x.operation)) &&
      typeof x.applied === 'boolean'
    );
  });
}

export function readJournal(rootDir: string, journalId: string): WalJournalEntry | undefined {
  if (!/^[A-Za-z0-9_-]{3,80}$/.test(journalId)) return undefined;
  const filePath = path.join(walDirPath(rootDir), `${journalId}.json`);
  if (!fs.existsSync(filePath)) return undefined;
  try {
    const parsed: unknown = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    if (!isValidJournalEntry(parsed)) return undefined;
    return parsed;
  } catch {
    return undefined;
  }
}

export interface TransactionalApplyResult {
  journalId: string;
  appliedCount: number;
  rolledBack: boolean;
  rollbackErrors: string[];
  appliedOperations: Array<{
    operationId: string;
    relativePath: string;
    operation: FileChangeOperation['operation'];
    beforeHash?: string;
    afterHash?: string;
    walBackupPath?: string;
  }>;
  error?: string;
}

/**
 * Applies validated file operations using byte-exact pre-image backups in `.uiforge/wal/`
 * and per-file temp+fsync+rename. Note: this does NOT provide multi-file OS atomicity —
 * partial failure triggers safe rollback that refuses to overwrite post-apply user edits.
 */
export function applyTransactionalOperations(params: {
  rootDir: string;
  plan: ImplementationPlan;
  desiredContents: Readonly<Record<string, string>>;
  journalId?: string;
  faults?: TransactionalApplyFaultOptions;
}): TransactionalApplyResult {
  const { rootDir, plan, desiredContents, faults } = params;
  const journalId =
    params.journalId ?? makeImplId('WAL', [plan.planId, plan.planHash, plan.expectedBaseRevision]);

  const existingJournal = readJournal(rootDir, journalId);
  if (existingJournal && existingJournal.status === 'COMMITTED') {
    return {
      journalId,
      appliedCount: 0,
      rolledBack: false,
      rollbackErrors: [],
      appliedOperations: [],
      error: `Duplicate apply refused: journal '${journalId}' is already COMMITTED for plan ${plan.planId}.`,
    };
  }

  // Phase A: Pre-flight validate EVERY operation and bounded output sizes BEFORE first write.
  let totalBytes = 0;
  const prepared: Array<{
    op: FileChangeOperation;
    targetAbs: string;
    renameTargetAbs?: string;
    beforeBytes?: Buffer;
    beforeHash?: string;
    afterBytes?: Buffer;
    afterHash?: string;
  }> = [];

  for (const op of plan.fileChangePlan.operations) {
    if (op.operation === 'NO_CHANGE') continue;
    const targetAbs = resolveContainedTarget(rootDir, op.relativePath);
    const renameTargetAbs =
      op.operation === 'RENAME' && op.targetPath
        ? resolveContainedTarget(rootDir, op.targetPath)
        : undefined;

    if (faults?.simulatePermissionDeniedOnPath === op.relativePath) {
      return {
        journalId,
        appliedCount: 0,
        rolledBack: false,
        rollbackErrors: [],
        appliedOperations: [],
        error: `Permission denied (simulated) before writing '${op.relativePath}'.`,
      };
    }

    const exists = fs.existsSync(targetAbs);
    const beforeBytes = exists ? fs.readFileSync(targetAbs) : undefined;
    const beforeHash = beforeBytes ? sha256(beforeBytes) : undefined;

    if (op.operation === 'CREATE' && exists) {
      return {
        journalId,
        appliedCount: 0,
        rolledBack: false,
        rollbackErrors: [],
        appliedOperations: [],
        error: `Precondition failed: CREATE target '${op.relativePath}' already exists on disk.`,
      };
    }

    if (
      (op.operation === 'MODIFY' || op.operation === 'DELETE' || op.operation === 'RENAME') &&
      (!exists || beforeHash !== op.expectedBaseHash)
    ) {
      return {
        journalId,
        appliedCount: 0,
        rolledBack: false,
        rollbackErrors: [],
        appliedOperations: [],
        error: `Stale base hash precondition failed for '${op.relativePath}' (expected ${op.expectedBaseHash ?? 'none'}, actual ${beforeHash ?? 'missing'}).`,
      };
    }

    let afterBytes: Buffer | undefined;
    let afterHash: string | undefined;
    if (op.operation === 'RENAME' && beforeHash) {
      afterHash = beforeHash;
    }
    if (op.operation === 'CREATE' || op.operation === 'MODIFY') {
      const content = desiredContents[op.relativePath];
      if (content === undefined) {
        return {
          journalId,
          appliedCount: 0,
          rolledBack: false,
          rollbackErrors: [],
          appliedOperations: [],
          error: `Missing proposed content for ${op.operation} '${op.relativePath}'.`,
        };
      }
      afterBytes = Buffer.from(content, 'utf8');
      if (afterBytes.byteLength > MAX_SINGLE_FILE_BYTES) {
        return {
          journalId,
          appliedCount: 0,
          rolledBack: false,
          rollbackErrors: [],
          appliedOperations: [],
          error: `Output byte limit exceeded for '${op.relativePath}' (${afterBytes.byteLength} > ${MAX_SINGLE_FILE_BYTES}).`,
        };
      }
      totalBytes += afterBytes.byteLength;
      if (totalBytes > MAX_TOTAL_BATCH_BYTES) {
        return {
          journalId,
          appliedCount: 0,
          rolledBack: false,
          rollbackErrors: [],
          appliedOperations: [],
          error: `Total batch output limit exceeded (${totalBytes} > ${MAX_TOTAL_BATCH_BYTES}).`,
        };
      }
      afterHash = sha256(afterBytes);
      if (op.proposedNewHash && op.proposedNewHash !== afterHash) {
        return {
          journalId,
          appliedCount: 0,
          rolledBack: false,
          rollbackErrors: [],
          appliedOperations: [],
          error: `Proposed content hash mismatch for '${op.relativePath}' (plan expected ${op.proposedNewHash}, got ${afterHash}).`,
        };
      }
    }

    prepared.push({
      op,
      targetAbs,
      renameTargetAbs,
      beforeBytes,
      beforeHash,
      afterBytes,
      afterHash,
    });
  }

  // Phase B: Write pre-image journal & raw backup bytes BEFORE mutating user files.
  const walBackupDir = path.join(walDirPath(rootDir), 'backups', journalId);
  fs.mkdirSync(walBackupDir, { recursive: true });
  const journal: WalJournalEntry = {
    journalId,
    planId: plan.planId,
    planHash: plan.planHash,
    status: 'IN_PROGRESS',
    createdAtIso: new Date().toISOString(),
    operations: [],
  };

  for (const item of prepared) {
    let backupFile: string | undefined;
    if (item.beforeBytes !== undefined) {
      backupFile = `${item.op.operationId}.bin`;
      writeFileAtomicSync(path.join(walBackupDir, backupFile), item.beforeBytes);
    }
    journal.operations.push({
      operationId: item.op.operationId,
      relativePath: item.op.relativePath,
      operation: item.op.operation,
      existedBefore: item.beforeBytes !== undefined,
      beforeHash: item.beforeHash,
      afterHash: item.afterHash,
      backupFile,
      targetPath: item.op.targetPath,
      applied: false,
    });
  }
  writeJournalSync(rootDir, journal);

  // Phase C: Re-check base hashes immediately before each per-file atomic write.
  const appliedOperations: TransactionalApplyResult['appliedOperations'] = [];
  try {
    for (let i = 0; i < prepared.length; i++) {
      const item = prepared[i]!;
      const jOp = journal.operations[i]!;

      // TOCTOU guard: revalidate containment & hash right before modifying disk.
      const recheckedTarget = resolveContainedTarget(rootDir, item.op.relativePath);
      const currentHash = fs.existsSync(recheckedTarget)
        ? sha256(fs.readFileSync(recheckedTarget))
        : undefined;
      if (currentHash !== item.beforeHash) {
        throw new Error(
          `Concurrent file modification detected on '${item.op.relativePath}' prior to write.`,
        );
      }

      if (item.op.operation === 'CREATE' || item.op.operation === 'MODIFY') {
        writeFileAtomicSync(recheckedTarget, item.afterBytes!);
      } else if (item.op.operation === 'RENAME' && item.renameTargetAbs) {
        const recheckedDest = resolveContainedTarget(rootDir, item.op.targetPath!);
        if (fs.existsSync(recheckedDest)) {
          throw new Error(`RENAME destination already exists: '${item.op.targetPath}'.`);
        }
        fs.mkdirSync(path.dirname(recheckedDest), { recursive: true });
        fs.renameSync(recheckedTarget, recheckedDest);
      } else if (item.op.operation === 'DELETE') {
        fs.unlinkSync(recheckedTarget);
      }

      jOp.applied = true;
      writeJournalSync(rootDir, journal);
      appliedOperations.push({
        operationId: item.op.operationId,
        relativePath: item.op.relativePath,
        operation: item.op.operation,
        beforeHash: item.beforeHash,
        afterHash: item.afterHash,
        walBackupPath: jOp.backupFile
          ? `${WAL_DIR_RELATIVE}/backups/${journalId}/${jOp.backupFile}`
          : undefined,
      });

      if (
        faults?.injectFailureAfterOperationIndex !== undefined &&
        i === faults.injectFailureAfterOperationIndex
      ) {
        throw new Error(`Injected partial-application failure after operation index ${i}.`);
      }
    }

    journal.status = 'COMMITTED';
    writeJournalSync(rootDir, journal);
    return {
      journalId,
      appliedCount: appliedOperations.length,
      rolledBack: false,
      rollbackErrors: [],
      appliedOperations,
    };
  } catch (err) {
    const rb = rollbackJournal(rootDir, journalId, {
      simulateRollbackFailureOnPath: faults?.simulateRollbackFailureOnPath,
    });
    return {
      journalId,
      appliedCount: appliedOperations.length,
      rolledBack: rb.status === 'ROLLED_BACK',
      rollbackErrors: rb.errors,
      appliedOperations,
      error: (err as Error).message,
    };
  }
}

/**
 * Safely rolls back an applied journal using byte-exact pre-images.
 * Refuses to blindly overwrite any file that a user edited after application.
 */
export function rollbackJournal(
  rootDir: string,
  journalId: string,
  opts?: { simulateRollbackFailureOnPath?: string },
): {
  status: 'ROLLED_BACK' | 'ROLLBACK_PARTIAL' | 'NOT_FOUND' | 'CORRUPT';
  restoredCount: number;
  errors: string[];
} {
  if (!/^[A-Za-z0-9_-]{3,80}$/.test(journalId)) {
    return { status: 'CORRUPT', restoredCount: 0, errors: [`Invalid journalId '${journalId}'.`] };
  }
  const rawJournalPath = path.join(walDirPath(rootDir), `${journalId}.json`);
  if (!fs.existsSync(rawJournalPath)) {
    return { status: 'NOT_FOUND', restoredCount: 0, errors: [`Journal '${journalId}' not found.`] };
  }
  const journal = readJournal(rootDir, journalId);
  if (!journal) {
    return {
      status: 'CORRUPT',
      restoredCount: 0,
      errors: [
        `Journal '${journalId}' is corrupt or failed structural validation; refusing unsafe rollback.`,
      ],
    };
  }
  if (journal.status === 'ROLLED_BACK') {
    return { status: 'ROLLED_BACK', restoredCount: 0, errors: [] };
  }
  const backupDir = path.join(walDirPath(rootDir), 'backups', journalId);
  const errors: string[] = [];
  let restoredCount = 0;

  for (let i = journal.operations.length - 1; i >= 0; i--) {
    const jOp = journal.operations[i]!;
    if (!jOp.applied) continue;

    try {
      if (opts?.simulateRollbackFailureOnPath === jOp.relativePath) {
        throw new Error(`Simulated rollback failure on '${jOp.relativePath}'.`);
      }

      const targetAbs = resolveContainedTarget(rootDir, jOp.relativePath);
      if (jOp.operation === 'CREATE') {
        if (fs.existsSync(targetAbs)) {
          const curHash = sha256(fs.readFileSync(targetAbs));
          if (jOp.afterHash && curHash !== jOp.afterHash) {
            errors.push(
              `Rollback refused to delete '${jOp.relativePath}': modified after implementation (post-apply user edit preserved).`,
            );
            continue;
          }
          fs.unlinkSync(targetAbs);
        }
        jOp.applied = false;
        restoredCount++;
      } else if (jOp.operation === 'MODIFY' || jOp.operation === 'DELETE') {
        if (jOp.operation === 'MODIFY' && fs.existsSync(targetAbs)) {
          const curHash = sha256(fs.readFileSync(targetAbs));
          if (jOp.afterHash && curHash !== jOp.afterHash) {
            errors.push(
              `Rollback refused to overwrite '${jOp.relativePath}': modified after implementation (post-apply user edit preserved).`,
            );
            continue;
          }
        }
        if (!jOp.backupFile) {
          errors.push(`Rollback missing backup bytes for '${jOp.relativePath}'.`);
          continue;
        }
        const raw = fs.readFileSync(path.join(backupDir, jOp.backupFile));
        if (jOp.beforeHash && sha256(raw) !== jOp.beforeHash) {
          errors.push(`Rollback backup checksum mismatch for '${jOp.relativePath}'.`);
          continue;
        }
        writeFileAtomicSync(targetAbs, raw);
        jOp.applied = false;
        restoredCount++;
      } else if (jOp.operation === 'RENAME' && jOp.targetPath) {
        const destAbs = resolveContainedTarget(rootDir, jOp.targetPath);
        if (fs.existsSync(destAbs)) {
          const destHash = sha256(fs.readFileSync(destAbs));
          if (jOp.afterHash && destHash !== jOp.afterHash) {
            errors.push(
              `Rollback refused to revert rename '${jOp.targetPath}' -> '${jOp.relativePath}': modified after implementation (post-apply user edit preserved).`,
            );
            continue;
          }
          if (fs.existsSync(targetAbs)) {
            errors.push(
              `Rollback refused to overwrite existing '${jOp.relativePath}' while reverting rename from '${jOp.targetPath}'.`,
            );
            continue;
          }
          fs.renameSync(destAbs, targetAbs);
        }
        jOp.applied = false;
        restoredCount++;
      }
    } catch (err) {
      errors.push(`Rollback error on '${jOp.relativePath}': ${(err as Error).message}`);
    }
  }

  journal.status = errors.length === 0 ? 'ROLLED_BACK' : 'ROLLBACK_PARTIAL';
  writeJournalSync(rootDir, journal);
  return {
    status: journal.status,
    restoredCount,
    errors,
  };
}

/**
 * Reconciles planned operations vs applied operations vs actual observed disk hashes.
 * Never omits unexpected edits, unplanned files, unexpected deletions, or protected file changes.
 */
export function buildObservedChangeManifest(
  input: ManifestReconcilerInput,
): ImplementationChangeManifest {
  const { plan, appliedOperations, baselineDiskHashes, actualDiskHashes, authorizationScope } =
    input;
  const observedAtIso = input.observedAtIso ?? new Date().toISOString();

  const plannedByPath = new Map<string, FileChangeOperation>();
  for (const op of plan.fileChangePlan.operations) {
    if (op.operation !== 'NO_CHANGE') {
      plannedByPath.set(op.relativePath, op);
    }
  }
  const appliedByPath = new Map(appliedOperations.map((o) => [o.relativePath, o]));

  const allPaths = Array.from(
    new Set([
      ...Object.keys(baselineDiskHashes),
      ...Object.keys(actualDiskHashes),
      ...plannedByPath.keys(),
      ...appliedByPath.keys(),
    ]),
  ).sort();

  const changes: ObservedFileChange[] = [];
  const matchedPlannedPaths: string[] = [];
  const unplannedNewFiles: string[] = [];
  const unexpectedModifications: string[] = [];
  const missingPlannedChanges: string[] = [];
  const unexpectedDeletions: string[] = [];
  const protectedFileChanges: string[] = [];

  for (const rel of allPaths) {
    const before = baselineDiskHashes[rel];
    const after = actualDiskHashes[rel];
    const planned = plannedByPath.get(rel);
    const applied = appliedByPath.get(rel);
    const diskChanged = before !== after;

    if (planned) {
      const plannedSatisfied =
        (planned.operation === 'CREATE' && before === undefined && after !== undefined) ||
        (planned.operation === 'MODIFY' &&
          before !== undefined &&
          after !== undefined &&
          before !== after) ||
        (planned.operation === 'DELETE' && before !== undefined && after === undefined) ||
        (planned.operation === 'RENAME' && before !== undefined && after === undefined);

      if (plannedSatisfied) {
        matchedPlannedPaths.push(rel);
      } else {
        missingPlannedChanges.push(rel);
      }
    }

    if (!diskChanged) continue;

    const protectedFlag = isProtectedPath(rel) || Boolean(planned?.protectedFile);
    if (protectedFlag) {
      protectedFileChanges.push(rel);
    }

    const opKind: ObservedFileChange['operation'] =
      before === undefined
        ? 'CREATE'
        : after === undefined
          ? 'DELETE'
          : planned?.operation === 'RENAME'
            ? 'RENAME'
            : 'MODIFY';

    if (!planned) {
      if (opKind === 'CREATE') unplannedNewFiles.push(rel);
      else if (opKind === 'DELETE') unexpectedDeletions.push(rel);
      else unexpectedModifications.push(rel);
    } else if (applied?.afterHash && after && applied.afterHash !== after) {
      unexpectedModifications.push(rel);
    }

    changes.push({
      relativePath: rel,
      operation: opKind,
      beforeHash: before,
      afterHash: after,
      planOperationId: planned?.operationId,
      requirementIds: planned?.relatedRequirementIds ?? ['UNPLANNED'],
      componentOrRouteId: planned?.relatedComponentIds[0] ?? planned?.relatedRouteIds[0],
      reason: planned?.changePurpose ?? 'Observed disk change outside approved ImplementationPlan.',
      executionMechanism: applied?.executionMechanism ?? 'OBSERVED_EXTERNAL',
      verificationRefs: [],
      walBackupPath: applied?.walBackupPath,
      authorizationScope: planned ? authorizationScope : 'UNAUTHORIZED_OBSERVED',
      protectedFile: protectedFlag,
    });
  }

  const appliedRevisionHash = sha256(canonicalJson(actualDiskHashes));
  const cleanReconciliation =
    unplannedNewFiles.length === 0 &&
    unexpectedModifications.length === 0 &&
    missingPlannedChanges.length === 0 &&
    unexpectedDeletions.length === 0;

  const partial = {
    $schema: 'https://schemas.uiforge.dev/v1/implementation-change-manifest.json' as const,
    contractVersion: '1.0.0' as const,
    manifestId: makeImplId('CMN', [plan.planId, plan.planHash, appliedRevisionHash]),
    planId: plan.planId,
    planHash: plan.planHash,
    baseRevision: plan.expectedBaseRevision,
    appliedRevisionHash,
    observedAtIso,
    plannedCount: plannedByPath.size,
    appliedCount: appliedOperations.length,
    actualObservedCount: changes.length,
    changes,
    reconciliation: {
      matchedPlannedPaths,
      unplannedNewFiles,
      unexpectedModifications,
      missingPlannedChanges,
      unexpectedDeletions,
      protectedFileChanges,
      cleanReconciliation,
    },
  };

  return ImplementationChangeManifestSchema.parse({
    ...partial,
    manifestHash: sha256(canonicalJson(partial)),
  });
}
