import * as path from 'node:path';
import { randomUUID } from 'node:crypto';
import {
  type AnalysisRun,
  type ProjectAnalysisResult,
  type SkippedFile,
  AnalysisRunSchema,
  ProjectAnalysisResultSchema,
  UIForgeError,
  ErrorCode,
  ErrorCategory,
} from '@uiforge/contracts';

import { SecurityBoundaryManager, type SecurityOptions } from './security.js';
import { WorkspaceManager } from './workspace.js';
import { StyleAnalyzer } from './style-analyzer.js';
import { TechnologyDetector } from './detector.js';
import { AstSourceAnalyzer } from './ast-analyzer.js';
import { QualityEvaluator } from './quality.js';
import { MarkdownReporter } from './reporter.js';

export interface ProjectAnalysisOptions extends SecurityOptions {
  rootPath: string;
  projectId?: string;
  targetApplication?: string;
}

const DEFAULT_LIMITATIONS = [
  'Static analysis cannot fully resolve dynamic imports, runtime-generated routes, dynamically constructed styles, or runtime event behavior.',
  'Accessibility signals are static observations, not WCAG compliance claims or automated conformance proofs.',
  'Font entries represent static declarations, imports, or asset filenames rather than confirmed runtime font rendering.',
  'Residual TOCTOU risk: descriptor identity checks reduce race windows, but Node.js on Windows lacks openat/O_RESOLVE_BENEATH guarantees against concurrent local writers.',
];

export class ProjectAnalyzer {
  private readonly rawRootPath: string;
  private readonly projectId: string;
  private readonly targetApplication?: string;
  private readonly options: ProjectAnalysisOptions;

  constructor(options: ProjectAnalysisOptions) {
    if (!options.rootPath) {
      throw new UIForgeError({
        code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
        category: ErrorCategory.VALIDATION,
        message: 'rootPath must be provided for project analysis',
      });
    }

    this.rawRootPath = options.rootPath;
    this.projectId = options.projectId ?? randomUUID();
    this.targetApplication = options.targetApplication;
    this.options = options;
  }

  /**
   * Primary comprehensive analysis engine.
   * Each invocation constructs a fresh SecurityBoundaryManager so repeat runs
   * have isolated byte budgets, timeouts, and deterministic state.
   */
  public async analyze(): Promise<ProjectAnalysisResult> {
    const startTime = performance.now();
    const warnings: string[] = [];

    const security = new SecurityBoundaryManager(this.rawRootPath, this.options);
    const workspace = new WorkspaceManager(security.canonicalRoot, security);

    // Validate monorepo targetApplication upfront before crawling or reading metadata
    const { appRoot, normalizedApp } = workspace.resolveAppRoot(this.targetApplication);

    // 1. Filesystem Crawl & Discovery (scoped to appRoot when isolated)
    const discoveredFiles = workspace.crawlFiles(normalizedApp);

    // 2. Package Manager & Lockfile Detection (app root first, workspace root fallback)
    const packageManager = workspace.detectPackageManager(appRoot);

    // 3. Workspace / Monorepo Detection (workspace root metadata retained separately)
    const workspaceMeta = workspace.detectWorkspace(normalizedApp);

    // 4. Dependencies & Tooling (strictly from appRoot/package.json)
    const dependencyAnalysis = workspace.analyzeDependencies(appRoot);
    warnings.push(...dependencyAnalysis.warnings);

    // 5. Safe Stylesheet, Token, Font & Tailwind Config Analysis
    const styleAnalyzer = new StyleAnalyzer(security.canonicalRoot, security);
    const styleResult = styleAnalyzer.analyze(discoveredFiles, dependencyAnalysis, appRoot);
    warnings.push(...styleResult.warnings);

    // 6. AST Source Analysis (routes, component-scoped deps, next/font, duplicates, signals)
    const hasNextIndicator = Boolean(
      dependencyAnalysis.direct['next'] ||
      dependencyAnalysis.devDependencies['next'] ||
      security.safePathExists(path.join(appRoot, 'next.config.js'), 'file') ||
      security.safePathExists(path.join(appRoot, 'next.config.mjs'), 'file') ||
      security.safePathExists(path.join(appRoot, 'next.config.ts'), 'file') ||
      security.safePathExists(path.join(appRoot, 'next.config.cjs'), 'file'),
    );
    const astAnalyzer = new AstSourceAnalyzer(security.canonicalRoot, security);
    const astResult = astAnalyzer.analyzeSources(discoveredFiles.allSourceFiles, normalizedApp, {
      isNextProject: hasNextIndicator,
    });
    warnings.push(...astResult.parseWarnings);

    // 7. Framework, Language, Runtime & Styling Detection (corroborated with AST signals)
    const detector = new TechnologyDetector(
      appRoot,
      discoveredFiles,
      dependencyAnalysis,
      security,
      normalizedApp,
    );
    const framework = detector.detectFramework({
      hasHashRouter: astResult.hasHashRouter,
      hasReactRouter: astResult.hasReactRouter,
    });
    const language = detector.detectLanguage();
    const runtime = detector.detectRuntime();
    const styling = detector.detectStyling(styleResult, astResult.cssImportsCount);

    // Merge next/font declarations with StyleAnalyzer fonts deterministically
    const mergedFonts = mergeFonts(styling.fonts ?? [], astResult.fonts);
    styling.fonts = mergedFonts;

    // Merge responsive CSS signals from StyleAnalyzer and AST
    const responsiveSignals = {
      hasViewportMeta: astResult.responsiveSignals.hasViewportMeta,
      mediaQueriesCount: styleResult.mediaQueriesCount,
      containerQueriesCount: styleResult.containerQueriesCount,
      responsiveUtilityClassesCount: astResult.responsiveSignals.responsiveUtilityClassesCount,
    };

    // 8. Quality Signals & Recommendations
    const qualityEvaluator = new QualityEvaluator();
    const recommendations = qualityEvaluator.generateRecommendations(
      astResult.findings,
      styling,
      astResult.accessibilitySignals,
      astResult.hardcodedValues,
      packageManager,
      astResult.duplicatePatterns,
    );

    // 9. Read-Only Git Intelligence
    const git = workspace.inspectGit();

    // 10. Consolidate skipped files, byte totals, and limit hits across all phases
    const mergedSkipped = mergeSkippedFiles(
      discoveredFiles.coverage.skippedFiles,
      styleResult.skippedFiles,
      astResult.skippedFiles,
    );
    const allLimits = Array.from(
      new Set([...discoveredFiles.limitsHit, ...Array.from(security.limitsHit)]),
    ).sort();

    const durationMs = Math.round(performance.now() - startTime);

    // Derive project name from selected app's package.json name, falling back to directory basename
    const projectName = dependencyAnalysis.packageName || path.basename(appRoot);

    let status: 'SUCCESS' | 'PARTIAL' | 'FAILED' = 'SUCCESS';
    if (allLimits.length > 0) {
      status = 'PARTIAL';
      warnings.push(`Scan limits reached: ${allLimits.join(', ')}`);
    }

    const limitations = [...DEFAULT_LIMITATIONS];
    if (framework.limitations) {
      limitations.push(framework.limitations);
    }

    const result: ProjectAnalysisResult = {
      $schema: 'https://schemas.uiforge.dev/v1/project-analysis.json',
      execution: {
        analysisId: randomUUID(),
        timestamp: new Date().toISOString(),
        durationMs,
        analyzerVersion: '0.2.0',
        environment: {
          nodeVersion: process.version,
          platform: process.platform,
        },
      },
      analysis: {
        projectIdentity: {
          name: projectName,
          framework,
          language,
          runtime,
          packageManager,
          workspace: workspaceMeta,
          monorepoApp: normalizedApp,
        },
        dependencies: {
          direct: dependencyAnalysis.direct,
          devDependencies: dependencyAnalysis.devDependencies,
          scripts: dependencyAnalysis.scripts,
          tools: dependencyAnalysis.tools,
        },
        architecture: {
          routes: astResult.routes,
          components: astResult.components,
          styling,
        },
        signals: {
          responsive: responsiveSignals,
          accessibility: astResult.accessibilitySignals,
          designTokens: astResult.hardcodedValues,
        },
        git,
        coverage: {
          totalFilesFound: discoveredFiles.coverage.totalFilesFound,
          totalFilesScanned: discoveredFiles.coverage.totalFilesScanned,
          totalDirectoriesScanned: discoveredFiles.coverage.totalDirectoriesScanned,
          totalBytesRead: security.getTotalBytesRead(),
          skippedFiles: mergedSkipped,
          limitsHit: allLimits,
        },
        duplicatePatterns: astResult.duplicatePatterns,
        findings: astResult.findings,
        recommendations,
        warnings: Array.from(new Set(warnings)).sort(),
        limitations: Array.from(new Set(limitations)),
        status,
      },
    };

    return ProjectAnalysisResultSchema.parse(result);
  }

  /**
   * Generates a deterministic human-readable Markdown analysis report.
   */
  public async generateReport(): Promise<string> {
    const analysisResult = await this.analyze();
    const reporter = new MarkdownReporter();
    return reporter.generate(analysisResult);
  }

  /**
   * Backwards-compatible scan() method returning Contract 10 AnalysisRun.
   */
  public async scan(): Promise<AnalysisRun> {
    const fullResult = await this.analyze();
    const { analysis, execution } = fullResult;

    const run: AnalysisRun = {
      analysisId: execution.analysisId,
      projectId: this.projectId,
      timestamp: execution.timestamp,
      analyzerVersion: execution.analyzerVersion,
      detectedFramework: analysis.projectIdentity.framework.name,
      detectedRouter: analysis.projectIdentity.framework.router,
      stylingStrategy: analysis.architecture.styling.primaryEngine,
      componentCount: analysis.architecture.components.length,
      routeCount: analysis.architecture.routes.length,
      durationMs: execution.durationMs,
      status: analysis.status,
      warnings: analysis.warnings,
    };

    return AnalysisRunSchema.parse(run);
  }
}

function mergeFonts(
  styleFonts: NonNullable<ProjectAnalysisResult['analysis']['architecture']['styling']['fonts']>,
  astFonts: NonNullable<ProjectAnalysisResult['analysis']['architecture']['styling']['fonts']>,
) {
  const seen = new Set<string>();
  const merged = [...styleFonts, ...astFonts].filter((f) => {
    const key = `${f.source}:${f.family.toLowerCase()}:${f.location.filePath}:${f.location.line ?? 0}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return merged.sort(
    (a, b) =>
      a.family.localeCompare(b.family) ||
      a.source.localeCompare(b.source) ||
      a.location.filePath.localeCompare(b.location.filePath) ||
      (a.location.line ?? 0) - (b.location.line ?? 0),
  );
}

function mergeSkippedFiles(...groups: SkippedFile[][]): SkippedFile[] {
  const seen = new Set<string>();
  const out: SkippedFile[] = [];
  for (const group of groups) {
    for (const item of group) {
      const key = `${item.filePath}:${item.reason}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(item);
    }
  }
  return out.sort(
    (a, b) => a.filePath.localeCompare(b.filePath) || a.reason.localeCompare(b.reason),
  );
}
