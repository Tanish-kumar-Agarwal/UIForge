import { createHash } from 'node:crypto';
import { ErrorCategory, ErrorCode, UIForgeError } from '@uiforge/contracts';
import { assertNoDangerousKeys, assertSafeRelativePath } from '../shared/security.js';

export interface IngestionLimits {
  maxFiles: number;
  maxFileBytes: number;
  maxTotalBytes: number;
  maxDirectoryDepth: number;
  maxArchiveCompressionRatio: number;
  maxArchiveExpandedBytes: number;
}

export const DEFAULT_INGESTION_LIMITS: Readonly<IngestionLimits> = Object.freeze({
  maxFiles: 200,
  maxFileBytes: 512 * 1024, // 512 KiB per source file
  maxTotalBytes: 4 * 1024 * 1024, // 4 MiB per component ingestion
  maxDirectoryDepth: 8,
  maxArchiveCompressionRatio: 25,
  maxArchiveExpandedBytes: 10 * 1024 * 1024, // 10 MiB max expanded archive
});

export interface RawIngestionFile {
  relativePath: string;
  content: Buffer | string;
  mediaType?: string;
  declaredLicense?: string;
  isSymlink?: boolean;
}

export interface SafeNormalizedFile {
  relativePath: string;
  bytes: Buffer;
  sha256: string;
  byteSize: number;
  role: 'entry' | 'source' | 'style' | 'type' | 'test' | 'asset' | 'font' | 'manifest' | 'license';
  mediaType?: string;
  declaredLicense?: string;
}

const UNSAFE_SCRIPT_FILE_RE = /\.(?:exe|dll|so|dylib|bat|cmd|ps1|sh|msi|scr|vbs|jar|wasm)$/i;
const UNTRUSTED_EXEC_CONFIG_RE =
  /(?:^|\/)(?:vite|next|postcss|tailwind|webpack|rollup|babel|eslint|jest|vitest|playwright|metro|nuxt|svelte|astro)\.config\.(?:js|cjs|mjs|ts|cts|mts)$|(?:^|\/)\.eslintrc(?:\.(?:js|cjs|mjs))?$/i;

export function detectUntrustedConfigFiles(
  files: ReadonlyArray<{ relativePath: string }>,
): string[] {
  return files
    .map((f) => f.relativePath)
    .filter((p) => UNTRUSTED_EXEC_CONFIG_RE.test(p))
    .sort();
}
const DANGEROUS_LIFECYCLE_SCRIPT_KEYS = new Set([
  'preinstall',
  'install',
  'postinstall',
  'prepare',
  'prepublish',
  'prepublishonly',
  'prepack',
  'postpack',
  'preuninstall',
  'postuninstall',
]);

export function sha256Bytes(bytes: Buffer | Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

export function classifyFileRole(relativePath: string): SafeNormalizedFile['role'] {
  const lower = relativePath.toLowerCase();
  const base = lower.split('/').pop() ?? lower;
  if (
    base === 'license' ||
    base === 'license.md' ||
    base === 'license.txt' ||
    base === 'notice' ||
    base === 'notice.md' ||
    base === 'notice.txt'
  ) {
    return 'license';
  }
  if (
    base === 'package.json' ||
    base === 'manifest.json' ||
    base === 'registry.json' ||
    base.endsWith('.manifest.json')
  ) {
    return 'manifest';
  }
  if (lower.endsWith('.d.ts') || lower.endsWith('.d.mts') || lower.endsWith('.d.cts'))
    return 'type';
  if (lower.includes('.test.') || lower.includes('.spec.') || lower.startsWith('tests/'))
    return 'test';
  if (
    lower.endsWith('.css') ||
    lower.endsWith('.scss') ||
    lower.endsWith('.sass') ||
    lower.endsWith('.less')
  )
    return 'style';
  if (/\.(?:woff2?|ttf|otf|eot)$/.test(lower)) return 'font';
  if (/\.(?:png|jpe?g|webp|avif|gif|svg|ico)$/.test(lower)) return 'asset';
  return 'source';
}

export function detectUntrustedLifecycleScripts(pkgJsonContent: string): string[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(pkgJsonContent);
  } catch {
    throw new UIForgeError({
      code: ErrorCode.ERR_AST_MANIFEST_CORRUPT,
      category: ErrorCategory.VALIDATION,
      message: 'Malformed package.json encountered during ingestion.',
      remediationHint: 'Provide syntactically valid JSON.',
    });
  }
  assertNoDangerousKeys(parsed, 'package.json');
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return [];
  const scripts = (parsed as Record<string, unknown>)['scripts'];
  if (!scripts || typeof scripts !== 'object' || Array.isArray(scripts)) return [];
  const flagged: string[] = [];
  for (const [key, value] of Object.entries(scripts as Record<string, unknown>)) {
    if (DANGEROUS_LIFECYCLE_SCRIPT_KEYS.has(key.toLowerCase())) {
      flagged.push(`${key}: ${String(value ?? '').slice(0, 120)}`);
    }
  }
  return flagged;
}

/**
 * Validates and normalizes an untrusted collection of files before metadata extraction or indexing.
 * Rejects traversal, symlink entries, Windows reserved names, case-insensitive NTFS collisions,
 * oversized files/totals, excessive file counts/depth, binary executable payloads, and unsafe JSON keys.
 */
export function validateAndNormalizeIngestionFiles(
  rawFiles: ReadonlyArray<RawIngestionFile>,
  entryFile: string,
  limits: Partial<IngestionLimits> = {},
): SafeNormalizedFile[] {
  const cfg: IngestionLimits = { ...DEFAULT_INGESTION_LIMITS, ...limits };

  if (rawFiles.length === 0) {
    throw new UIForgeError({
      code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
      category: ErrorCategory.VALIDATION,
      message: 'Ingestion requires at least one source file.',
      remediationHint: 'Supply a non-empty file bundle containing entryFile.',
    });
  }
  if (rawFiles.length > cfg.maxFiles) {
    throw new UIForgeError({
      code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
      category: ErrorCategory.SECURITY,
      message: `Ingestion file count (${rawFiles.length}) exceeds limit (${cfg.maxFiles}).`,
      remediationHint: 'Split or prune the component bundle within bounded ingestion limits.',
    });
  }

  const safeEntry = assertSafeRelativePath(entryFile, 'entryFile');
  const seenExact = new Set<string>();
  const seenLower = new Map<string, string>();
  let totalBytes = 0;
  const normalized: SafeNormalizedFile[] = [];

  for (const raw of rawFiles) {
    if (raw.isSymlink) {
      throw new UIForgeError({
        code: ErrorCode.ERR_SECURITY_PATH_TRAVERSAL,
        category: ErrorCategory.SECURITY,
        message: `Symlink/junction entry rejected during ingestion: '${raw.relativePath}'.`,
        remediationHint: 'Resolve and verify real source files strictly within the component root.',
      });
    }
    const cleanPath = assertSafeRelativePath(raw.relativePath, 'ingestion file');
    const depth = cleanPath.split('/').length;
    if (depth > cfg.maxDirectoryDepth) {
      throw new UIForgeError({
        code: ErrorCode.ERR_SECURITY_PATH_TRAVERSAL,
        category: ErrorCategory.SECURITY,
        message: `Ingestion file '${cleanPath}' exceeds max directory depth (${cfg.maxDirectoryDepth}).`,
        remediationHint: 'Flatten nested directory layout.',
      });
    }
    if (UNSAFE_SCRIPT_FILE_RE.test(cleanPath)) {
      throw new UIForgeError({
        code: ErrorCode.ERR_SECURITY_TOKEN_TAMPERED,
        category: ErrorCategory.SECURITY,
        message: `Executable or native binary file rejected during ingestion: '${cleanPath}'.`,
        remediationHint:
          'Component bundles must contain source, styles, types, and authorized assets only.',
      });
    }
    if (seenExact.has(cleanPath)) {
      throw new UIForgeError({
        code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
        category: ErrorCategory.SECURITY,
        message: `Duplicate normalized file path '${cleanPath}'.`,
        remediationHint: 'Ensure every file entry in the bundle has a unique relative path.',
      });
    }
    const lower = cleanPath.toLowerCase();
    const prevCase = seenLower.get(lower);
    if (prevCase && prevCase !== cleanPath) {
      throw new UIForgeError({
        code: ErrorCode.ERR_SECURITY_PATH_TRAVERSAL,
        category: ErrorCategory.SECURITY,
        message: `Case-colliding paths rejected (Windows/macOS collision hazard): '${prevCase}' vs '${cleanPath}'.`,
        remediationHint: 'Rename colliding files so normalized lowercase paths are unique.',
      });
    }
    seenExact.add(cleanPath);
    seenLower.set(lower, cleanPath);

    const bytes =
      typeof raw.content === 'string' ? Buffer.from(raw.content, 'utf8') : Buffer.from(raw.content);
    if (bytes.byteLength > cfg.maxFileBytes) {
      throw new UIForgeError({
        code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
        category: ErrorCategory.SECURITY,
        message: `File '${cleanPath}' (${bytes.byteLength} bytes) exceeds maxFileBytes (${cfg.maxFileBytes}).`,
        remediationHint: 'Trim oversized assets or fixtures before ingestion.',
      });
    }
    totalBytes += bytes.byteLength;
    if (totalBytes > cfg.maxTotalBytes) {
      throw new UIForgeError({
        code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
        category: ErrorCategory.SECURITY,
        message: `Total ingestion size (${totalBytes} bytes) exceeds maxTotalBytes (${cfg.maxTotalBytes}).`,
        remediationHint: 'Reduce component bundle size.',
      });
    }

    const base = cleanPath.split('/').pop()!.toLowerCase();
    if (base.endsWith('.json')) {
      const text = bytes.toString('utf8');
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        throw new UIForgeError({
          code: ErrorCode.ERR_AST_MANIFEST_CORRUPT,
          category: ErrorCategory.VALIDATION,
          message: `Malformed JSON file '${cleanPath}' in ingestion bundle.`,
          remediationHint: 'Fix JSON syntax errors prior to ingestion.',
        });
      }
      assertNoDangerousKeys(parsed, cleanPath);
    }

    normalized.push({
      relativePath: cleanPath,
      bytes,
      sha256: sha256Bytes(bytes),
      byteSize: bytes.byteLength,
      role: cleanPath === safeEntry ? 'entry' : classifyFileRole(cleanPath),
      ...(raw.mediaType ? { mediaType: raw.mediaType } : {}),
      ...(raw.declaredLicense ? { declaredLicense: raw.declaredLicense } : {}),
    });
  }

  if (!seenExact.has(safeEntry)) {
    throw new UIForgeError({
      code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
      category: ErrorCategory.VALIDATION,
      message: `Declared entryFile '${safeEntry}' was not found in ingestion bundle.`,
      remediationHint: 'Include entryFile in the ingested file set.',
    });
  }

  return normalized.sort((a, b) => a.relativePath.localeCompare(b.relativePath));
}

export interface ArchiveEntryInspection {
  entryName: string;
  compressedSize: number;
  uncompressedSize: number;
  compressionMethod: number;
  isSymlink: boolean;
}

export interface ArchiveSafetyReport {
  safe: boolean;
  entries: ArchiveEntryInspection[];
  totalCompressedBytes: number;
  totalUncompressedBytes: number;
  blockingReasons: string[];
}

/**
 * Pure read-only ZIP central-directory inspector (zero extraction, zero code execution).
 * Detects zip-slip traversal, absolute paths, backslashes, Windows reserved names, symlinks,
 * duplicate/case-colliding entries, file-count overflow, expanded-size bombs, and high compression ratios.
 */
export function inspectZipArchiveSafety(
  zipBuffer: Buffer,
  limits: Partial<IngestionLimits> = {},
): ArchiveSafetyReport {
  const cfg: IngestionLimits = { ...DEFAULT_INGESTION_LIMITS, ...limits };
  const blockingReasons: string[] = [];
  const entries: ArchiveEntryInspection[] = [];

  if (zipBuffer.byteLength < 22) {
    return {
      safe: false,
      entries: [],
      totalCompressedBytes: 0,
      totalUncompressedBytes: 0,
      blockingReasons: ['Archive buffer is too small to be a valid ZIP archive (< 22 bytes).'],
    };
  }

  // Locate End of Central Directory signature 0x06054b50 from tail (max comment length 65535)
  const searchStart = Math.max(0, zipBuffer.byteLength - 65557);
  let eocdOffset = -1;
  for (let i = zipBuffer.byteLength - 22; i >= searchStart; i--) {
    if (zipBuffer.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) {
    return {
      safe: false,
      entries: [],
      totalCompressedBytes: 0,
      totalUncompressedBytes: 0,
      blockingReasons: ['Malformed ZIP archive: End of Central Directory record not found.'],
    };
  }

  const totalEntries = zipBuffer.readUInt16LE(eocdOffset + 10);
  const cdSize = zipBuffer.readUInt32LE(eocdOffset + 12);
  const cdOffset = zipBuffer.readUInt32LE(eocdOffset + 16);

  if (totalEntries > cfg.maxFiles) {
    blockingReasons.push(
      `Archive entry count (${totalEntries}) exceeds maxFiles limit (${cfg.maxFiles}).`,
    );
  }
  if (cdOffset + cdSize > eocdOffset) {
    return {
      safe: false,
      entries: [],
      totalCompressedBytes: 0,
      totalUncompressedBytes: 0,
      blockingReasons: ['Malformed ZIP archive: central directory bounds exceed archive length.'],
    };
  }

  let offset = cdOffset;
  let totalCompressed = 0;
  let totalUncompressed = 0;
  const seenLower = new Set<string>();

  for (let idx = 0; idx < totalEntries && offset + 46 <= cdOffset + cdSize; idx++) {
    if (zipBuffer.readUInt32LE(offset) !== 0x02014b50) {
      blockingReasons.push(`Malformed central directory header at entry #${idx}.`);
      break;
    }
    const compressionMethod = zipBuffer.readUInt16LE(offset + 10);
    const compressedSize = zipBuffer.readUInt32LE(offset + 20);
    const uncompressedSize = zipBuffer.readUInt32LE(offset + 24);
    const fileNameLen = zipBuffer.readUInt16LE(offset + 28);
    const extraLen = zipBuffer.readUInt16LE(offset + 30);
    const commentLen = zipBuffer.readUInt16LE(offset + 32);
    const extAttrs = zipBuffer.readUInt32LE(offset + 38);
    const unixMode = (extAttrs >>> 16) & 0xf000;
    const isSymlink = unixMode === 0xa000;

    const nameEnd = offset + 46 + fileNameLen;
    if (nameEnd > zipBuffer.byteLength) {
      blockingReasons.push(`Truncated ZIP entry filename at entry #${idx}.`);
      break;
    }
    const entryName = zipBuffer.subarray(offset + 46, nameEnd).toString('utf8');
    offset = nameEnd + extraLen + commentLen;

    entries.push({
      entryName,
      compressedSize,
      uncompressedSize,
      compressionMethod,
      isSymlink,
    });

    totalCompressed += compressedSize;
    totalUncompressed += uncompressedSize;

    const isDir = entryName.endsWith('/');
    if (!isDir) {
      if (isSymlink) {
        blockingReasons.push(`Archive contains forbidden symlink entry '${entryName}'.`);
      }
      try {
        assertSafeRelativePath(entryName, 'archive entry');
      } catch {
        blockingReasons.push(`Archive traversal or unsafe entry path rejected: '${entryName}'.`);
      }
      const lower = entryName.toLowerCase();
      if (seenLower.has(lower)) {
        blockingReasons.push(`Archive contains duplicate/colliding entry '${entryName}'.`);
      }
      seenLower.add(lower);
      if (UNSAFE_SCRIPT_FILE_RE.test(entryName)) {
        blockingReasons.push(`Archive contains prohibited executable entry '${entryName}'.`);
      }
      if (uncompressedSize > cfg.maxFileBytes) {
        blockingReasons.push(
          `Archive entry '${entryName}' (${uncompressedSize} bytes) exceeds maxFileBytes (${cfg.maxFileBytes}).`,
        );
      }
      if (
        compressedSize > 0 &&
        uncompressedSize / compressedSize > cfg.maxArchiveCompressionRatio
      ) {
        blockingReasons.push(
          `Archive entry '${entryName}' exceeds max compression ratio (${cfg.maxArchiveCompressionRatio}:1) — potential zip bomb.`,
        );
      }
    } else if (entryName.includes('..') || entryName.startsWith('/') || entryName.includes('\\')) {
      blockingReasons.push(`Unsafe archive directory entry rejected: '${entryName}'.`);
    }
  }

  if (totalUncompressed > cfg.maxArchiveExpandedBytes) {
    blockingReasons.push(
      `Archive expanded size (${totalUncompressed} bytes) exceeds limit (${cfg.maxArchiveExpandedBytes} bytes).`,
    );
  }
  if (totalCompressed > 0 && totalUncompressed / totalCompressed > cfg.maxArchiveCompressionRatio) {
    blockingReasons.push(
      `Archive aggregate compression ratio exceeds ${cfg.maxArchiveCompressionRatio}:1 — potential zip bomb.`,
    );
  }

  return {
    safe: blockingReasons.length === 0,
    entries,
    totalCompressedBytes: totalCompressed,
    totalUncompressedBytes: totalUncompressed,
    blockingReasons: [...new Set(blockingReasons)],
  };
}
