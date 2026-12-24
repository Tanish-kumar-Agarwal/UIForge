import * as path from 'node:path';
import {
  type FrameworkDetectionResult,
  type LanguageMetadata,
  type RuntimeMetadata,
  type StylingArchitecture,
} from '@uiforge/contracts';
import type { SecurityBoundaryManager } from './security.js';
import type { StyleAnalysisResult } from './style-analyzer.js';
import type { DiscoveredFiles, DependencyAnalysis } from './workspace.js';

export interface FrameworkSignals {
  hasHashRouter?: boolean;
  hasReactRouter?: boolean;
}

function classifyVersionSource(
  specifier: string | undefined,
): FrameworkDetectionResult['versionSource'] {
  if (!specifier || specifier === 'unknown') return 'unknown';
  if (/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.test(specifier.trim())) {
    return 'exact-dependency';
  }
  return 'dependency-range';
}

export class TechnologyDetector {
  private readonly appRoot: string;
  private readonly files: DiscoveredFiles;
  private readonly deps: DependencyAnalysis;
  private readonly security: SecurityBoundaryManager;
  private readonly normalizedApp?: string;

  constructor(
    appRoot: string,
    files: DiscoveredFiles,
    deps: DependencyAnalysis,
    security: SecurityBoundaryManager,
    normalizedApp?: string,
  ) {
    this.appRoot = appRoot;
    this.files = files;
    this.deps = deps;
    this.security = security;
    this.normalizedApp = normalizedApp;
  }

  private toAppRelative(relPath: string): string {
    if (this.normalizedApp && relPath.startsWith(this.normalizedApp + '/')) {
      return relPath.slice(this.normalizedApp.length + 1);
    }
    return relPath;
  }

  private hasAppFile(relName: string): boolean {
    return this.security.safePathExists(path.join(this.appRoot, relName), 'file');
  }

  /**
   * Multi-signal Framework Detector supporting Next.js, React+Vite, standalone React,
   * Vue/Vue+Vite, Svelte/SvelteKit, mixed/ambiguous detection, and Unknown fallback.
   * Never executes config files and never fabricates hash routing or installed versions.
   */
  public detectFramework(signals: FrameworkSignals = {}): FrameworkDetectionResult {
    const allDeps = { ...this.deps.direct, ...this.deps.devDependencies };
    const appSourceFiles = this.files.allSourceFiles.map((f) => this.toAppRelative(f));

    interface Candidate {
      name: FrameworkDetectionResult['name'];
      version: string;
      router: FrameworkDetectionResult['router'];
      evidence: string[];
      score: number;
      limitations?: string;
    }

    const candidates: Candidate[] = [];

    // 1. Next.js
    const nextEvidence: string[] = [];
    if (allDeps['next']) nextEvidence.push(`dependency:next@${allDeps['next']}`);
    for (const cfg of ['next.config.js', 'next.config.mjs', 'next.config.ts', 'next.config.cjs']) {
      if (this.hasAppFile(cfg)) nextEvidence.push(`config:${cfg}`);
    }
    const hasAppDir = appSourceFiles.some((f) => f.startsWith('src/app/') || f.startsWith('app/'));
    const hasPagesDir = appSourceFiles.some(
      (f) => f.startsWith('src/pages/') || f.startsWith('pages/'),
    );
    if (nextEvidence.length > 0) {
      let router: FrameworkDetectionResult['router'] = 'none';
      if (hasAppDir && hasPagesDir) {
        router = 'app-router';
        nextEvidence.push('router:app-router+pages-router (both detected)');
      } else if (hasAppDir) {
        router = 'app-router';
        nextEvidence.push('router:app-router (src/app or app)');
      } else if (hasPagesDir) {
        router = 'pages-router';
        nextEvidence.push('router:pages-router (src/pages or pages)');
      }
      candidates.push({
        name: 'next',
        version: allDeps['next'] || 'unknown',
        router,
        evidence: nextEvidence,
        score: nextEvidence.length + (allDeps['next'] ? 2 : 0),
      });
    }

    // 2. React + Vite
    const hasViteSignal =
      Boolean(allDeps['vite'] || allDeps['@vitejs/plugin-react']) ||
      this.hasAppFile('vite.config.ts') ||
      this.hasAppFile('vite.config.js') ||
      this.hasAppFile('vite.config.mjs');

    if (allDeps['react'] && hasViteSignal && !allDeps['next']) {
      const evidence: string[] = [`dependency:react@${allDeps['react']}`];
      if (allDeps['vite']) evidence.push(`dependency:vite@${allDeps['vite']}`);
      if (allDeps['@vitejs/plugin-react']) {
        evidence.push(`dependency:@vitejs/plugin-react@${allDeps['@vitejs/plugin-react']}`);
      }
      for (const cfg of ['vite.config.ts', 'vite.config.js', 'vite.config.mjs']) {
        if (this.hasAppFile(cfg)) evidence.push(`config:${cfg}`);
      }
      if (this.hasAppFile('index.html')) evidence.push('entry:index.html');

      let router: FrameworkDetectionResult['router'] = 'none';
      if (signals.hasHashRouter) {
        router = 'spa-hash';
        evidence.push('router:hash-router (statically detected)');
      } else if (allDeps['react-router'] || allDeps['react-router-dom'] || signals.hasReactRouter) {
        router = 'react-router';
        evidence.push('router:react-router');
      }

      candidates.push({
        name: 'react-vite',
        version: allDeps['react'],
        router,
        evidence,
        score: evidence.length + 1,
      });
    } else if (allDeps['react'] && !allDeps['next']) {
      // 3. Standalone React (CRA, Webpack, custom, or dep-only)
      const evidence: string[] = [`dependency:react@${allDeps['react']}`];
      if (allDeps['react-dom']) evidence.push(`dependency:react-dom@${allDeps['react-dom']}`);
      if (allDeps['react-scripts']) {
        evidence.push(`build-tool:react-scripts@${allDeps['react-scripts']}`);
      }
      if (appSourceFiles.some((f) => /\.(tsx|jsx)$/.test(f))) {
        evidence.push('source:jsx-tsx-files');
      }

      let router: FrameworkDetectionResult['router'] = 'none';
      if (signals.hasHashRouter) {
        router = 'spa-hash';
        evidence.push('router:hash-router (statically detected)');
      } else if (allDeps['react-router'] || allDeps['react-router-dom'] || signals.hasReactRouter) {
        router = 'react-router';
        evidence.push('router:react-router');
      }

      candidates.push({
        name: 'react',
        version: allDeps['react'],
        router,
        evidence,
        score: evidence.length,
      });
    }

    // 4. Vue / Vue + Vite (explicit best-effort boundaries)
    const hasVueSfc = appSourceFiles.some((f) => f.endsWith('.vue'));
    const hasVueCfg =
      this.hasAppFile('vue.config.js') ||
      this.hasAppFile('nuxt.config.ts') ||
      this.hasAppFile('nuxt.config.js');
    if (allDeps['vue'] || allDeps['nuxt'] || hasVueSfc || hasVueCfg) {
      const evidence: string[] = [];
      if (allDeps['vue']) evidence.push(`dependency:vue@${allDeps['vue']}`);
      if (allDeps['nuxt']) evidence.push(`dependency:nuxt@${allDeps['nuxt']}`);
      if (hasVueCfg) evidence.push('config:vue-or-nuxt');
      if (hasVueSfc) evidence.push('sfc-files:detected');

      const isVite = Boolean(allDeps['vite'] || allDeps['@vitejs/plugin-vue']);
      candidates.push({
        name: isVite ? 'vue-vite' : 'vue',
        version: allDeps['vue'] || allDeps['nuxt'] || 'unknown',
        router: allDeps['nuxt'] ? 'file-system' : 'none',
        evidence,
        score: evidence.length + (allDeps['vue'] || allDeps['nuxt'] ? 1 : 0),
        limitations:
          'Vue Single File Components detected; script blocks are analyzed on a best-effort basis without full Vue template AST compilation.',
      });
    }

    // 5. Svelte / SvelteKit (explicit best-effort boundaries)
    const hasSvelteFiles = appSourceFiles.some((f) => f.endsWith('.svelte'));
    const hasSvelteCfg =
      this.hasAppFile('svelte.config.js') ||
      this.hasAppFile('svelte.config.ts') ||
      this.hasAppFile('svelte.config.mjs');
    if (allDeps['svelte'] || allDeps['@sveltejs/kit'] || hasSvelteFiles || hasSvelteCfg) {
      const evidence: string[] = [];
      if (allDeps['svelte']) evidence.push(`dependency:svelte@${allDeps['svelte']}`);
      if (allDeps['@sveltejs/kit']) {
        evidence.push(`dependency:@sveltejs/kit@${allDeps['@sveltejs/kit']}`);
      }
      if (hasSvelteCfg) evidence.push('config:svelte');
      if (hasSvelteFiles) evidence.push('component-files:detected');

      const isKit = Boolean(allDeps['@sveltejs/kit']);
      candidates.push({
        name: isKit ? 'sveltekit' : 'svelte',
        version: allDeps['svelte'] || allDeps['@sveltejs/kit'] || 'unknown',
        router: isKit ? 'file-system' : 'none',
        evidence,
        score: evidence.length + (allDeps['svelte'] || allDeps['@sveltejs/kit'] ? 1 : 0),
        limitations:
          'Svelte components detected; script blocks are analyzed on a best-effort basis without full Svelte template AST compilation.',
      });
    }

    if (candidates.length === 0) {
      return {
        name: 'unknown',
        version: 'unknown',
        versionSource: 'unknown',
        router: 'none',
        confidence: 'UNKNOWN',
        evidence: ['No recognized framework dependencies, configs, or component structures found.'],
        limitations: 'Generic analysis mode; specialized framework heuristics disabled.',
      };
    }

    candidates.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
    const primary = candidates[0]!;
    const competing = candidates.slice(1).map((c) => c.name);
    const isAmbiguous = competing.length > 0;

    let confidence: FrameworkDetectionResult['confidence'] =
      primary.evidence.length >= 2 && !isAmbiguous ? 'CONFIRMED' : 'PROBABLE';

    const limitationsParts: string[] = [];
    if (primary.limitations) limitationsParts.push(primary.limitations);
    if (isAmbiguous) {
      confidence = 'PROBABLE';
      limitationsParts.push(
        `Multiple competing framework indicators detected (${[primary.name, ...competing].join(', ')}); primary selection is probable.`,
      );
    }

    const versionSource = classifyVersionSource(primary.version);
    if (versionSource === 'dependency-range') {
      primary.evidence.push(`version-range:${primary.version} (installed version not resolved)`);
    }

    return {
      name: primary.name,
      version: primary.version,
      versionSource,
      router: primary.router,
      confidence,
      evidence: primary.evidence,
      ambiguousFrameworks: isAmbiguous ? competing : undefined,
      limitations: limitationsParts.length > 0 ? limitationsParts.join(' ') : undefined,
    };
  }

  /**
   * Detects primary language, tsconfig strictness, and target via safe bounded reads.
   */
  public detectLanguage(): LanguageMetadata {
    const tsFiles = this.files.allSourceFiles.filter((f) => /\.(ts|tsx)$/.test(f)).length;
    const jsFiles = this.files.allSourceFiles.filter((f) => /\.(js|jsx|mjs|cjs)$/.test(f)).length;

    const tsconfigPath = path.join(this.appRoot, 'tsconfig.json');
    const hasTsConfig = this.security.safePathExists(tsconfigPath, 'file');
    let strictMode: boolean | undefined;
    let target: string | undefined;

    if (hasTsConfig) {
      const readRes = this.security.safeReadFileDetailed(tsconfigPath);
      if (readRes.ok) {
        try {
          const parsed = tsConfigJsonParse(readRes.content);
          const compilerOptions = parsed?.compilerOptions as Record<string, unknown> | undefined;
          if (compilerOptions) {
            if (typeof compilerOptions['strict'] === 'boolean') {
              strictMode = compilerOptions['strict'];
            }
            if (typeof compilerOptions['target'] === 'string') {
              target = compilerOptions['target'];
            }
          }
        } catch {
          // Ignore malformed tsconfig
        }
      }
    }

    let primary: LanguageMetadata['primary'] = 'javascript';
    if (tsFiles > 0 && jsFiles === 0) {
      primary = 'typescript';
    } else if (tsFiles > 0 && jsFiles > 0) {
      primary = 'mixed';
    }

    return {
      primary,
      hasTsConfig,
      strictMode,
      target,
    };
  }

  /**
   * Detects runtime environment constraints without re-reading package.json unsafely.
   */
  public detectRuntime(): RuntimeMetadata {
    const hasBunLock = this.hasAppFile('bun.lockb') || this.hasAppFile('bun.lock');
    if (hasBunLock) {
      return {
        detected: 'bun',
        confidence: 'CONFIRMED',
      };
    }

    const hasDeno = this.hasAppFile('deno.json') || this.hasAppFile('deno.jsonc');
    if (hasDeno) {
      return {
        detected: 'deno',
        confidence: 'CONFIRMED',
      };
    }

    return {
      detected: 'node',
      versionConstraint: this.deps.nodeEngineConstraint,
      confidence: this.deps.nodeEngineConstraint ? 'CONFIRMED' : 'PROBABLE',
    };
  }

  /**
   * Combines dependency-level styling signals with StyleAnalyzer's safe static inspection.
   */
  public detectStyling(
    styleResult: StyleAnalysisResult,
    cssImportsCount: number,
  ): StylingArchitecture {
    const allDeps = { ...this.deps.direct, ...this.deps.devDependencies };
    let primaryEngine: StylingArchitecture['primaryEngine'] = 'vanilla-css';
    let tailwindVersion: StylingArchitecture['tailwindVersion'] = 'none';

    const isTailwindV4Dep = Boolean(
      allDeps['@tailwindcss/vite'] ||
      allDeps['@tailwindcss/postcss'] ||
      /^[\^~>=<]*4(?:\.|$)/.test(allDeps['tailwindcss'] ?? ''),
    );

    if (isTailwindV4Dep || styleResult.hasTailwindV4Css) {
      primaryEngine = 'tailwind';
      tailwindVersion = 'v4';
    } else if (allDeps['tailwindcss']) {
      primaryEngine = 'tailwind';
      tailwindVersion = 'v3';
    } else if (allDeps['styled-components'] || allDeps['@emotion/react']) {
      primaryEngine = 'styled-components';
    } else if (allDeps['sass'] || allDeps['node-sass']) {
      primaryEngine = 'sass';
    } else if (this.files.styleFiles.some((f) => f.includes('.module.'))) {
      primaryEngine = 'css-modules';
    } else if (this.files.styleFiles.length === 0 && cssImportsCount === 0) {
      primaryEngine = 'unknown';
    }

    const iconLibraries: string[] = [];
    if (allDeps['lucide-react']) iconLibraries.push('lucide-react');
    if (allDeps['@radix-ui/react-icons']) iconLibraries.push('@radix-ui/react-icons');
    if (allDeps['@heroicons/react']) iconLibraries.push('@heroicons/react');
    if (allDeps['react-icons']) iconLibraries.push('react-icons');
    if (allDeps['@fortawesome/react-fontawesome'] || allDeps['@fortawesome/fontawesome-svg-core']) {
      iconLibraries.push('fontawesome');
    }
    if (allDeps['phosphor-react'] || allDeps['@phosphor-icons/react']) {
      iconLibraries.push('phosphor-icons');
    }

    const detectedDesignSystems: string[] = [];
    if (this.hasAppFile('components.json')) {
      detectedDesignSystems.push('shadcn/ui');
    }
    if (allDeps['@mui/material'] || allDeps['@material-ui/core']) {
      detectedDesignSystems.push('material-ui');
    }
    if (allDeps['@chakra-ui/react']) {
      detectedDesignSystems.push('chakra-ui');
    }
    if (allDeps['antd']) {
      detectedDesignSystems.push('ant-design');
    }
    if (allDeps['@mantine/core']) {
      detectedDesignSystems.push('mantine');
    }

    const tokenFilePaths = styleResult.tokenSummary.files.map((f) => f.filePath);

    return {
      primaryEngine,
      tailwindVersion,
      cssVariablesCount: styleResult.cssVariablesCount,
      cssFiles: this.files.styleFiles,
      cssImportsCount,
      hasDesignTokens:
        styleResult.tokenSummary.totalTokensDetected > 0 || tokenFilePaths.length > 0,
      tokenFiles: tokenFilePaths,
      tokenDetails: styleResult.tokenSummary,
      fonts: styleResult.fonts,
      iconLibraries: iconLibraries.sort(),
      detectedDesignSystems: detectedDesignSystems.sort(),
    };
  }
}

function tsConfigJsonParse(raw: string): Record<string, unknown> | null {
  // Strip JSONC comments safely outside string literals
  let out = '';
  let inString = false;
  let escaped = false;
  let i = 0;
  while (i < raw.length) {
    const ch = raw[i] ?? '';
    const next = raw[i + 1] ?? '';
    if (inString) {
      out += ch;
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      i++;
      continue;
    }
    if (ch === '"') {
      inString = true;
      out += ch;
      i++;
      continue;
    }
    if (ch === '/' && next === '/') {
      i += 2;
      while (i < raw.length && raw[i] !== '\n') i++;
      continue;
    }
    if (ch === '/' && next === '*') {
      i += 2;
      while (i < raw.length && !(raw[i] === '*' && raw[i + 1] === '/')) i++;
      i += 2;
      continue;
    }
    out += ch;
    i++;
  }
  const parsed = JSON.parse(out) as unknown;
  return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
    ? (parsed as Record<string, unknown>)
    : null;
}
