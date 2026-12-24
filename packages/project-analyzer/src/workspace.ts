import * as fs from 'node:fs';
import * as path from 'node:path';
import { execFileSync } from 'node:child_process';
import {
  type PackageManagerMetadata,
  type WorkspaceMetadata,
  type GitIntelligence,
  type ScanCoverage,
  type SkippedFile,
} from '@uiforge/contracts';
import { FONT_ASSET_EXTENSIONS, type SecurityBoundaryManager } from './security.js';

export interface DiscoveredFiles {
  allSourceFiles: string[]; // Relative paths to canonical root
  routeCandidateFiles: string[];
  componentCandidateFiles: string[];
  styleFiles: string[];
  configFiles: string[];
  tokenCandidateFiles: string[];
  htmlFiles: string[];
  fontAssetFiles: string[];
  coverage: ScanCoverage;
  limitsHit: string[];
}

export interface DependencyAnalysis {
  packageName?: string;
  nodeEngineConstraint?: string;
  direct: Record<string, string>;
  devDependencies: Record<string, string>;
  scripts: Record<string, string>;
  tools: {
    buildTools: string[];
    testFrameworks: string[];
    linters: string[];
  };
  warnings: string[];
}

const KNOWN_CONFIG_FILES = new Set([
  'next.config.js',
  'next.config.mjs',
  'next.config.ts',
  'next.config.cjs',
  'vite.config.js',
  'vite.config.ts',
  'vite.config.mjs',
  'vite.config.cjs',
  'vue.config.js',
  'vue.config.cjs',
  'vue.config.mjs',
  'nuxt.config.ts',
  'nuxt.config.js',
  'svelte.config.js',
  'svelte.config.ts',
  'svelte.config.mjs',
  'tailwind.config.js',
  'tailwind.config.ts',
  'tailwind.config.mjs',
  'tailwind.config.cjs',
  'tsconfig.json',
  'jsconfig.json',
  'components.json',
  'deno.json',
  'deno.jsonc',
]);

function isCandidateTokenFile(relPath: string, fileName: string): boolean {
  const lowerName = fileName.toLowerCase();
  if (!lowerName.endsWith('.json')) return false;
  if (lowerName === 'package.json' || lowerName === 'package-lock.json') return false;
  if (lowerName === 'tsconfig.json' || lowerName === 'jsconfig.json') return false;
  if (lowerName === 'components.json' || lowerName === 'turbo.json' || lowerName === 'lerna.json') {
    return false;
  }

  const lowerRel = relPath.toLowerCase();
  return (
    lowerName === 'tokens.json' ||
    lowerName === 'design-tokens.json' ||
    lowerName === 'theme.json' ||
    lowerName.endsWith('.tokens.json') ||
    lowerName.endsWith('.token.json') ||
    /(?:^|\/)(?:tokens|design-tokens)\//.test(lowerRel)
  );
}

function buildSafeGitEnv(): NodeJS.ProcessEnv {
  return {
    ...process.env,
    GIT_OPTIONAL_LOCKS: '0',
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_TERMINAL_PROMPT: '0',
    GIT_ASKPASS: '',
    GCM_INTERACTIVE: 'never',
  };
}

const SAFE_GIT_FLAGS = [
  '-c',
  'core.fsmonitor=false',
  '-c',
  'core.hooksPath=/dev/null',
  '-c',
  'core.pager=cat',
  '-c',
  'diff.external=',
];

export class WorkspaceManager {
  private readonly rootPath: string;
  private readonly security: SecurityBoundaryManager;

  constructor(rootPath: string, security: SecurityBoundaryManager) {
    this.rootPath = rootPath;
    this.security = security;
  }

  /**
   * Resolves the effective root directory for app-scoped metadata (validated against traversal).
   */
  public resolveAppRoot(targetApplication?: string): { appRoot: string; normalizedApp?: string } {
    if (!targetApplication) {
      return { appRoot: this.rootPath };
    }
    const validated = this.security.validateApplicationPath(targetApplication);
    return {
      appRoot: validated.realPath,
      normalizedApp: validated.relativePath,
    };
  }

  /**
   * Discovers package manager and lockfile presence (checking app root first, then workspace root).
   */
  public detectPackageManager(appRoot?: string): PackageManagerMetadata {
    const lockfiles = [
      { name: 'pnpm', file: 'pnpm-lock.yaml' },
      { name: 'npm', file: 'package-lock.json' },
      { name: 'yarn', file: 'yarn.lock' },
      { name: 'bun', file: 'bun.lockb' },
      { name: 'bun', file: 'bun.lock' },
    ] as const;

    const searchRoots =
      appRoot && appRoot !== this.rootPath ? [appRoot, this.rootPath] : [this.rootPath];

    for (const dir of searchRoots) {
      for (const lock of lockfiles) {
        const lockPath = path.join(dir, lock.file);
        try {
          const lstat = fs.lstatSync(lockPath);
          if (lstat.isFile() && !lstat.isSymbolicLink() && this.security.isWithinRoot(lockPath)) {
            return {
              name: lock.name,
              lockfilePresent: true,
              lockfilePath: this.security.toRelativePath(lockPath),
            };
          }
        } catch {
          // Not present or inaccessible
        }
      }
    }

    return {
      name: 'unknown',
      lockfilePresent: false,
    };
  }

  /**
   * Discovers workspace / monorepo structure using safe file reads.
   */
  public detectWorkspace(targetApplication?: string): WorkspaceMetadata {
    const normalizedTarget = targetApplication
      ? this.security.validateApplicationPath(targetApplication).relativePath
      : undefined;

    const pnpmWorkspace = path.join(this.rootPath, 'pnpm-workspace.yaml');
    const turboConfig = path.join(this.rootPath, 'turbo.json');
    const lernaConfig = path.join(this.rootPath, 'lerna.json');
    const pkgJsonPath = path.join(this.rootPath, 'package.json');

    let isMonorepo = false;
    let type: WorkspaceMetadata['type'] = 'none';
    const applications: string[] = [];

    if (this.security.safePathExists(pnpmWorkspace, 'file')) {
      isMonorepo = true;
      type = 'pnpm-workspace';
    } else if (this.security.safePathExists(turboConfig, 'file')) {
      isMonorepo = true;
      type = 'turborepo';
    } else if (this.security.safePathExists(lernaConfig, 'file')) {
      isMonorepo = true;
      type = 'lerna';
    }

    const pkgRead = this.security.safeReadFileDetailed(pkgJsonPath);
    if (pkgRead.ok) {
      try {
        const pkg = JSON.parse(pkgRead.content) as Record<string, unknown>;
        if (pkg['workspaces']) {
          isMonorepo = true;
          if (type === 'none') {
            type = Array.isArray(pkg['workspaces']) ? 'npm-workspaces' : 'yarn-workspaces';
          }
        }
      } catch {
        // Malformed package.json warning emitted by analyzeDependencies
      }
    }

    if (isMonorepo) {
      const appDirs = ['apps', 'packages', 'projects'];
      for (const d of appDirs) {
        const fullDir = path.join(this.rootPath, d);
        if (!this.security.safePathExists(fullDir, 'dir')) continue;
        try {
          const entries = fs.readdirSync(fullDir, { withFileTypes: true });
          for (const entry of entries) {
            if (entry.isDirectory() && !entry.name.startsWith('.')) {
              const check = this.security.checkEntry(fullDir, entry.name, true);
              if (check.allowed) {
                applications.push(`${d}/${entry.name}`);
              }
            }
          }
        } catch {
          // Ignore unreadable directory
        }
      }
    }

    return {
      isMonorepo,
      type,
      rootPath: '.',
      packagesCount: applications.length > 0 ? applications.length : 1,
      applications: applications.length > 0 ? applications.sort() : undefined,
      targetApplication: normalizedTarget,
    };
  }

  /**
   * Parses package.json from the selected application root (or workspace root) via safe bounded reads.
   */
  public analyzeDependencies(appRoot: string = this.rootPath): DependencyAnalysis {
    const pkgJsonPath = path.join(appRoot, 'package.json');
    const relPkgPath = this.security.toRelativePath(pkgJsonPath);
    const warnings: string[] = [];
    let packageName: string | undefined;
    let nodeEngineConstraint: string | undefined;
    let direct: Record<string, string> = {};
    let devDependencies: Record<string, string> = {};
    let scripts: Record<string, string> = {};

    const readResult = this.security.safeReadFileDetailed(pkgJsonPath);
    if (readResult.ok) {
      try {
        const parsed = JSON.parse(readResult.content) as Record<string, unknown>;
        if (typeof parsed['name'] === 'string' && parsed['name'].trim().length > 0) {
          packageName = parsed['name'].trim();
        }
        const engines = parsed['engines'];
        if (engines && typeof engines === 'object' && !Array.isArray(engines)) {
          const nodeEngine = (engines as Record<string, unknown>)['node'];
          if (typeof nodeEngine === 'string') {
            nodeEngineConstraint = nodeEngine;
          }
        }
        direct = normalizeStringRecord(parsed['dependencies']);
        devDependencies = normalizeStringRecord(parsed['devDependencies']);
        scripts = normalizeStringRecord(parsed['scripts']);
      } catch (err) {
        warnings.push(`Malformed ${relPkgPath}: ${(err as Error).message}`);
      }
    } else if (readResult.reason === 'NOT_FOUND') {
      warnings.push(`No package.json detected at ${relPkgPath}.`);
    } else {
      warnings.push(`Skipped ${relPkgPath} (${readResult.reason}): ${readResult.detail}`);
    }

    const allDeps = { ...direct, ...devDependencies };

    const buildTools: string[] = [];
    const testFrameworks: string[] = [];
    const linters: string[] = [];

    if (allDeps['vite']) buildTools.push('vite');
    if (allDeps['next']) buildTools.push('next');
    if (allDeps['webpack']) buildTools.push('webpack');
    if (allDeps['turbo'] || allDeps['@turbo/gen']) buildTools.push('turborepo');
    if (allDeps['rollup']) buildTools.push('rollup');
    if (allDeps['esbuild']) buildTools.push('esbuild');
    if (allDeps['@babel/core']) buildTools.push('babel');
    if (allDeps['tsup']) buildTools.push('tsup');

    if (allDeps['vitest']) testFrameworks.push('vitest');
    if (allDeps['jest'] || allDeps['@types/jest']) testFrameworks.push('jest');
    if (allDeps['@playwright/test'] || allDeps['playwright']) testFrameworks.push('playwright');
    if (allDeps['cypress']) testFrameworks.push('cypress');
    if (allDeps['mocha']) testFrameworks.push('mocha');

    if (allDeps['eslint']) linters.push('eslint');
    if (allDeps['@biomejs/biome']) linters.push('biome');
    if (allDeps['prettier']) linters.push('prettier');
    if (allDeps['stylelint']) linters.push('stylelint');

    return {
      packageName,
      nodeEngineConstraint,
      direct,
      devDependencies,
      scripts,
      tools: {
        buildTools: buildTools.sort(),
        testFrameworks: testFrameworks.sort(),
        linters: linters.sort(),
      },
      warnings,
    };
  }

  /**
   * Read-only Git state inspector with non-mutating flags, isolated env, and timeouts.
   */
  public inspectGit(): GitIntelligence {
    const gitDir = path.join(this.rootPath, '.git');
    try {
      const lstat = fs.lstatSync(gitDir);
      if (lstat.isSymbolicLink() || (!lstat.isDirectory() && !lstat.isFile())) {
        return { isGitRepository: false };
      }
    } catch {
      return { isGitRepository: false };
    }

    const execOptions = {
      cwd: this.rootPath,
      encoding: 'utf8' as const,
      env: buildSafeGitEnv(),
      stdio: ['ignore', 'pipe', 'ignore'] as ['ignore', 'pipe', 'ignore'],
      timeout: 5000,
      maxBuffer: 1_048_576,
    };

    try {
      let currentBranch: string | undefined;
      try {
        currentBranch = execFileSync(
          'git',
          [...SAFE_GIT_FLAGS, 'symbolic-ref', '--short', 'HEAD'],
          execOptions,
        ).trim();
      } catch {
        currentBranch = undefined;
      }

      let headCommit: string | undefined;
      try {
        headCommit = execFileSync(
          'git',
          [...SAFE_GIT_FLAGS, 'rev-parse', 'HEAD'],
          execOptions,
        ).trim();
      } catch {
        headCommit = undefined;
      }

      let isWorktreeDirty = false;
      let modifiedFilesCount = 0;
      let untrackedFilesCount = 0;

      try {
        const statusOutput = execFileSync(
          'git',
          [...SAFE_GIT_FLAGS, 'status', '--porcelain=v1', '-z', '--untracked-files=all'],
          execOptions,
        );

        if (statusOutput.length > 0) {
          const entries = statusOutput.split('\0');
          let i = 0;
          while (i < entries.length) {
            const entry = entries[i];
            if (!entry || entry.length < 3) {
              i++;
              continue;
            }
            isWorktreeDirty = true;
            const prefix = entry.slice(0, 2);
            if (prefix === '??') {
              untrackedFilesCount++;
            } else {
              modifiedFilesCount++;
              // Rename/copy entries are followed by an extra NUL-separated path field
              if (prefix[0] === 'R' || prefix[0] === 'C') {
                i++;
              }
            }
            i++;
          }
        }
      } catch {
        // Git status failed (e.g. git missing or timeout); report repository without claiming clean
        return {
          isGitRepository: true,
          currentBranch,
          headCommit,
        };
      }

      return {
        isGitRepository: true,
        currentBranch,
        headCommit,
        isWorktreeDirty,
        modifiedFilesCount,
        untrackedFilesCount,
      };
    } catch {
      return { isGitRepository: true };
    }
  }

  /**
   * Safe, resource-bounded directory crawler respecting depth, file count, timeout,
   * cancellation, ignore rules, sensitive files, symlinks, and monorepo isolation.
   */
  public crawlFiles(targetApplication?: string): DiscoveredFiles {
    const allSourceFiles: string[] = [];
    const routeCandidateFiles: string[] = [];
    const componentCandidateFiles: string[] = [];
    const styleFiles: string[] = [];
    const configFiles: string[] = [];
    const tokenCandidateFiles: string[] = [];
    const htmlFiles: string[] = [];
    const fontAssetFiles: string[] = [];
    const skippedFiles: SkippedFile[] = [];
    const limitsHitSet = new Set<string>();

    let totalFilesFound = 0;
    let totalFilesScanned = 0;
    let totalDirectoriesScanned = 0;

    const { appRoot: startDir } = this.resolveAppRoot(targetApplication);

    const traverse = (currentDir: string, currentDepth: number): void => {
      const limitState = this.security.checkLimitState();
      if (limitState) {
        limitsHitSet.add(limitState);
        return;
      }

      if (currentDepth > this.security.maxDepth) {
        limitsHitSet.add('MAX_DEPTH_EXCEEDED');
        return;
      }

      if (totalFilesScanned >= this.security.maxFiles) {
        limitsHitSet.add('MAX_FILES_EXCEEDED');
        return;
      }

      let entries: fs.Dirent[];
      try {
        entries = fs.readdirSync(currentDir, { withFileTypes: true });
        totalDirectoriesScanned++;
      } catch (err) {
        const code = (err as NodeJS.ErrnoException).code;
        skippedFiles.push({
          filePath: this.security.toRelativePath(currentDir),
          reason: 'PERMISSION_DENIED',
          detail: `Directory readdir error: ${code ?? 'UNKNOWN'}`,
        });
        return;
      }

      try {
        const real = fs.realpathSync(currentDir);
        this.security.registerDirectory(real);
      } catch {
        // Ignore realpath error on restricted dir
      }

      entries.sort((a, b) => a.name.localeCompare(b.name));

      for (const entry of entries) {
        const iterLimit = this.security.checkLimitState();
        if (iterLimit) {
          limitsHitSet.add(iterLimit);
          break;
        }

        if (totalFilesScanned >= this.security.maxFiles) {
          limitsHitSet.add('MAX_FILES_EXCEEDED');
          break;
        }

        const isDir = entry.isDirectory();
        const isSymlink = entry.isSymbolicLink();
        const fullPath = path.join(currentDir, entry.name);
        const relPath = this.security.toRelativePath(fullPath);
        const ext = path.extname(entry.name).toLowerCase();

        // Check security boundaries (also catches symlinks, loops, escapes, sensitive aliases)
        const check = this.security.checkEntry(currentDir, entry.name, isDir);

        // Record local font asset filenames without reading binary file contents
        if (
          !isDir &&
          !isSymlink &&
          entry.isFile() &&
          FONT_ASSET_EXTENSIONS.has(ext) &&
          !this.security.ignoreMatcher.isIgnored(fullPath, false) &&
          !(
            this.security.customExclusions.length > 0 &&
            this.security.customExclusionMatcher.isIgnored(fullPath, false)
          )
        ) {
          fontAssetFiles.push(relPath);
          skippedFiles.push({
            filePath: relPath,
            reason: 'BINARY_FILE',
            detail: `Font asset filename recorded without reading binary contents (${ext})`,
          });
          continue;
        }

        if (!check.allowed) {
          skippedFiles.push({
            filePath: relPath,
            reason: check.reason || 'GITIGNORE',
            detail: check.detail,
          });
          continue;
        }

        if (isSymlink) {
          skippedFiles.push({
            filePath: relPath,
            reason: 'SYMLINK_SKIPPED',
            detail: `Symbolic link skipped by default security policy: ${entry.name}`,
          });
          continue;
        }

        if (isDir) {
          traverse(fullPath, currentDepth + 1);
        } else if (entry.isFile()) {
          totalFilesFound++;

          // Check file size via lstat before classifying as scanned
          try {
            const stat = fs.lstatSync(fullPath);
            if (stat.size > this.security.maxFileSize) {
              limitsHitSet.add('MAX_FILE_SIZE_EXCEEDED');
              skippedFiles.push({
                filePath: relPath,
                reason: 'EXCEEDS_FILE_SIZE',
                detail: `File exceeds maxFileSize (${this.security.maxFileSize} bytes)`,
              });
              continue;
            }
          } catch {
            skippedFiles.push({
              filePath: relPath,
              reason: 'NOT_FOUND',
              detail: 'File disappeared during scan',
            });
            continue;
          }

          totalFilesScanned++;

          if (['.tsx', '.ts', '.jsx', '.js', '.mjs', '.cjs'].includes(ext)) {
            allSourceFiles.push(relPath);

            if (
              relPath.includes('/app/') ||
              relPath.startsWith('app/') ||
              relPath.includes('/pages/') ||
              relPath.startsWith('pages/') ||
              relPath.includes('/routes/') ||
              relPath.startsWith('routes/') ||
              relPath.includes('/views/') ||
              relPath.startsWith('views/')
            ) {
              routeCandidateFiles.push(relPath);
            }

            if (
              ['.tsx', '.jsx'].includes(ext) &&
              !/\.(test|spec)\.[tj]sx?$/.test(entry.name) &&
              !entry.name.startsWith('_')
            ) {
              componentCandidateFiles.push(relPath);
            }
          } else if (['.vue', '.svelte'].includes(ext)) {
            allSourceFiles.push(relPath);
            componentCandidateFiles.push(relPath);
            if (
              relPath.includes('/routes/') ||
              relPath.startsWith('routes/') ||
              relPath.includes('/pages/') ||
              relPath.startsWith('pages/') ||
              relPath.includes('/views/') ||
              relPath.startsWith('views/')
            ) {
              routeCandidateFiles.push(relPath);
            }
          } else if (['.css', '.scss', '.sass', '.less'].includes(ext)) {
            styleFiles.push(relPath);
          } else if (ext === '.html' || ext === '.htm') {
            htmlFiles.push(relPath);
          }

          if (KNOWN_CONFIG_FILES.has(entry.name)) {
            configFiles.push(relPath);
          }
          if (isCandidateTokenFile(relPath, entry.name)) {
            tokenCandidateFiles.push(relPath);
          }
        }
      }
    };

    traverse(startDir, 0);

    for (const limit of this.security.limitsHit) {
      limitsHitSet.add(limit);
    }

    const limitsHit = Array.from(limitsHitSet).sort();

    return {
      allSourceFiles: allSourceFiles.sort(),
      routeCandidateFiles: routeCandidateFiles.sort(),
      componentCandidateFiles: componentCandidateFiles.sort(),
      styleFiles: styleFiles.sort(),
      configFiles: configFiles.sort(),
      tokenCandidateFiles: tokenCandidateFiles.sort(),
      htmlFiles: htmlFiles.sort(),
      fontAssetFiles: fontAssetFiles.sort(),
      coverage: {
        totalFilesFound,
        totalFilesScanned,
        totalDirectoriesScanned,
        totalBytesRead: this.security.getTotalBytesRead(),
        skippedFiles: skippedFiles.sort((a, b) => a.filePath.localeCompare(b.filePath)),
        limitsHit,
      },
      limitsHit,
    };
  }
}

function normalizeStringRecord(value: unknown): Record<string, string> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {};
  }
  const result: Record<string, string> = {};
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    if (typeof val === 'string') {
      result[key] = val;
    }
  }
  return result;
}
