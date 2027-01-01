import * as fs from 'node:fs';
import * as path from 'node:path';
import { ErrorCategory, ErrorCode, UIForgeError } from '@uiforge/contracts';
import {
  DEFAULT_INGESTION_LIMITS,
  type IngestionLimits,
  type RawIngestionFile,
} from '../management/source-security.js';
import { assertSafeRelativePath } from '../shared/security.js';

function isInsideRoot(rootReal: string, targetPath: string): boolean {
  const rel = path.relative(rootReal, targetPath);
  return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel);
}

/**
 * Reads an authorized local component directory read-only with bounded traversal,
 * symlink/junction `lstat`+`realpath` escape checks, and TOCTOU revalidation before read.
 * Never executes scripts or follows symlinks outside `rootDir`.
 */
export function readBoundedLocalComponentDir(
  rootDir: string,
  limits: Partial<IngestionLimits> = {},
): RawIngestionFile[] {
  const cfg: IngestionLimits = { ...DEFAULT_INGESTION_LIMITS, ...limits };
  const resolvedRoot = path.resolve(rootDir);
  if (!fs.existsSync(resolvedRoot)) {
    throw new UIForgeError({
      code: ErrorCode.ERR_STORAGE_SNAPSHOT_NOT_FOUND,
      category: ErrorCategory.STORAGE,
      message: `Component directory does not exist: '${resolvedRoot}'.`,
      remediationHint: 'Verify the authorized local component directory path.',
    });
  }
  const rootReal = fs.realpathSync(resolvedRoot);
  const collected: RawIngestionFile[] = [];
  let totalBytes = 0;

  const walk = (dir: string, depth: number): void => {
    if (depth > cfg.maxDirectoryDepth) {
      throw new UIForgeError({
        code: ErrorCode.ERR_SECURITY_PATH_TRAVERSAL,
        category: ErrorCategory.SECURITY,
        message: `Directory traversal exceeded maxDirectoryDepth (${cfg.maxDirectoryDepth}).`,
        remediationHint: 'Reduce nested directory depth inside component source root.',
      });
    }
    const entries = fs
      .readdirSync(dir, { withFileTypes: true })
      .sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === 'dist') continue;
      const fullPath = path.join(dir, entry.name);
      const lstat = fs.lstatSync(fullPath);
      const relPosix = path.relative(rootReal, fullPath).split(path.sep).join('/');

      if (lstat.isSymbolicLink()) {
        throw new UIForgeError({
          code: ErrorCode.ERR_SECURITY_PATH_TRAVERSAL,
          category: ErrorCategory.SECURITY,
          message: `Symbolic link or junction rejected inside component directory: '${relPosix}'.`,
          remediationHint: 'Remove symlinks/junctions from component bundles before ingestion.',
        });
      }
      const realEntry = fs.realpathSync(fullPath);
      if (!isInsideRoot(rootReal, realEntry)) {
        throw new UIForgeError({
          code: ErrorCode.ERR_SECURITY_PATH_TRAVERSAL,
          category: ErrorCategory.SECURITY,
          message: `Path escapes authorized component root: '${relPosix}'.`,
          remediationHint: 'Keep all source files strictly inside rootDir.',
        });
      }

      if (lstat.isDirectory()) {
        walk(realEntry, depth + 1);
      } else if (lstat.isFile()) {
        if (collected.length >= cfg.maxFiles) {
          throw new UIForgeError({
            code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
            category: ErrorCategory.SECURITY,
            message: `File count exceeded maxFiles limit (${cfg.maxFiles}).`,
            remediationHint: 'Prune unnecessary files from the component directory.',
          });
        }
        assertSafeRelativePath(relPosix, 'local file');
        // TOCTOU revalidation immediately before reading file bytes
        const fd = fs.openSync(realEntry, 'r');
        try {
          const stat = fs.fstatSync(fd);
          if (stat.size > cfg.maxFileBytes) {
            throw new UIForgeError({
              code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
              category: ErrorCategory.SECURITY,
              message: `File '${relPosix}' (${stat.size} bytes) exceeds maxFileBytes (${cfg.maxFileBytes}).`,
              remediationHint: 'Reduce individual file size before ingestion.',
            });
          }
          totalBytes += stat.size;
          if (totalBytes > cfg.maxTotalBytes) {
            throw new UIForgeError({
              code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
              category: ErrorCategory.SECURITY,
              message: `Total bundle size exceeds maxTotalBytes (${cfg.maxTotalBytes}).`,
              remediationHint: 'Reduce component bundle size.',
            });
          }
          const buf = Buffer.alloc(stat.size);
          let bytesRead = 0;
          while (bytesRead < stat.size) {
            const n = fs.readSync(fd, buf, bytesRead, stat.size - bytesRead, bytesRead);
            if (n === 0) break;
            bytesRead += n;
          }
          collected.push({ relativePath: relPosix, content: buf.subarray(0, bytesRead) });
        } finally {
          fs.closeSync(fd);
        }
      }
    }
  };

  walk(rootReal, 0);
  return collected;
}

/**
 * Controlled atomic artifact writer (temp file -> fsync -> rename) enforcing strict
 * relative path containment inside `artifactRootDir`.
 */
export function writeBoundedArtifactAtomic(
  artifactRootDir: string,
  relativePath: string,
  bytes: Buffer,
  maxBytes = 5 * 1024 * 1024,
): string {
  const safeRel = assertSafeRelativePath(relativePath, 'artifactPath');
  if (bytes.byteLength > maxBytes) {
    throw new UIForgeError({
      code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
      category: ErrorCategory.SECURITY,
      message: `Artifact '${safeRel}' (${bytes.byteLength} bytes) exceeds maxBytes (${maxBytes}).`,
      remediationHint: 'Respect artifact retention size budgets.',
    });
  }
  const rootAbs = path.resolve(artifactRootDir);
  fs.mkdirSync(rootAbs, { recursive: true });
  const rootReal = fs.realpathSync(rootAbs);
  const targetAbs = path.resolve(rootReal, ...safeRel.split('/'));
  if (!isInsideRoot(rootReal, targetAbs)) {
    throw new UIForgeError({
      code: ErrorCode.ERR_SECURITY_PATH_TRAVERSAL,
      category: ErrorCategory.SECURITY,
      message: `Artifact write escapes root: '${safeRel}'.`,
      remediationHint: 'Supply a clean relative path contained within artifactRootDir.',
    });
  }
  fs.mkdirSync(path.dirname(targetAbs), { recursive: true });
  const tmpPath = `${targetAbs}.uiforge-tmp-${process.pid}`;
  const fd = fs.openSync(tmpPath, 'w');
  try {
    fs.writeSync(fd, bytes);
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(tmpPath, targetAbs);
  return targetAbs;
}
