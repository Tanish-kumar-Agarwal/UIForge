import {
  ConsistencyValidationReportSchema,
  ErrorCategory,
  ErrorCode,
  UIForgeError,
  type ConsistencyCategory,
  type ConsistencyFinding,
  type ConsistencyValidationReport,
} from '@uiforge/contracts';
import type { CanonicalDesignSystemGraph } from '../export/canonical-graph.js';
import { deepFreeze, sha256 } from '../utils.js';
import {
  buildConsistencyContext,
  detectDuplicatePrimitives,
  evaluateDeclaration,
  type ApprovedExceptionRule,
} from './checks.js';
import { parseCssStylesheet, parseMarkupOrJsx } from './css-parser.js';

export interface ProjectStyleSourceFile {
  path: string;
  content: string;
  kind?: 'css' | 'tsx' | 'jsx' | 'html' | 'scss' | 'js' | 'ts';
}

export interface ValidateProjectConsistencyOptions {
  graph: CanonicalDesignSystemGraph;
  files: ReadonlyArray<ProjectStyleSourceFile>;
  rootFontSizePx?: number;
  approvedExceptions?: ReadonlyArray<ApprovedExceptionRule>;
  brownfieldApprovedValues?: ReadonlyArray<string>;
  checkDuplicatePrimitives?: boolean;
  /** Cross-format parity check: pass exported files map to detect theme/token drift across CSS/TS/JSON/Tailwind. */
  exportedFiles?: Readonly<Record<string, string>>;
  maxFiles?: number;
  maxBytesPerFile?: number;
  maxFindings?: number;
  engineVersion?: string;
}

const DEFAULT_MAX_FILES = 200;
const DEFAULT_MAX_BYTES = 512 * 1024;
const DEFAULT_MAX_FINDINGS = 500;

const ALL_CATEGORIES: ConsistencyCategory[] = [
  'unapproved-color',
  'inconsistent-spacing',
  'duplicate-token-value',
  'typography-drift',
  'radius-inconsistency',
  'theme-mismatch',
  'component-token-override',
  'motion-violation',
  'unresolved-analysis',
];

function inferKind(file: ProjectStyleSourceFile): NonNullable<ProjectStyleSourceFile['kind']> {
  if (file.kind) return file.kind;
  const lower = file.path.toLowerCase();
  if (lower.endsWith('.css')) return 'css';
  if (lower.endsWith('.scss') || lower.endsWith('.sass')) return 'scss';
  if (lower.endsWith('.tsx')) return 'tsx';
  if (lower.endsWith('.jsx')) return 'jsx';
  if (lower.endsWith('.html') || lower.endsWith('.htm')) return 'html';
  if (lower.endsWith('.ts')) return 'ts';
  return 'js';
}

/**
 * Validates project styling files against an authoritative Phase 09.6 canonical
 * design system graph without executing arbitrary project code or modifying files.
 */
export function validateProjectConsistency(
  options: ValidateProjectConsistencyOptions,
): ConsistencyValidationReport {
  const maxFiles = options.maxFiles ?? DEFAULT_MAX_FILES;
  const maxBytes = options.maxBytesPerFile ?? DEFAULT_MAX_BYTES;
  const maxFindings = options.maxFindings ?? DEFAULT_MAX_FINDINGS;

  if (options.files.length > maxFiles) {
    throw new UIForgeError({
      code: ErrorCode.ERR_VALIDATION_TOKEN_SYNTAX,
      category: ErrorCategory.VALIDATION,
      message: `Consistency scan file count (${options.files.length}) exceeds bounded limit (${maxFiles}).`,
    });
  }

  const ctx = buildConsistencyContext(options.graph, {
    rootFontSizePx: options.rootFontSizePx,
    approvedExceptions: options.approvedExceptions,
    brownfieldApprovedValues: options.brownfieldApprovedValues,
  });

  const rawFindings: ConsistencyFinding[] = [];
  const unsupportedSources: string[] = [];
  let filesInspected = 0;
  let declarationsInspected = 0;
  let dynamicExpressionsSkipped = 0;
  const limitations: string[] = [
    'Static AST-lite analysis only; runtime JS-computed values, cascade specificity across external CDNs, and live rendered contrast remain unverified.',
  ];

  // 1. Optional duplicate primitive detection (PH09.7-03, honoring rootFontSizePx)
  if (options.checkDuplicatePrimitives !== false) {
    rawFindings.push(...detectDuplicatePrimitives(options.graph, ctx.rootFontSizePx));
  }

  // 2. Cross-format theme parity check across exported CSS/JSON/TS bundles (PH09.7-06)
  if (options.exportedFiles) {
    const themesCss = options.exportedFiles['themes.css'] ?? '';
    const tokensTs = options.exportedFiles['tokens.ts'] ?? '';
    for (const mode of options.graph.prohibitedThemeModes) {
      const lower = mode.toLowerCase();
      if (new RegExp(`\\[data-theme=["'][^"']*${lower}[^"']*["']\\]`, 'i').test(themesCss)) {
        rawFindings.push({
          diagnosticId: `CND-${sha256(['export-theme-leak', mode]).slice(0, 8).toUpperCase()}`,
          category: 'theme-mismatch',
          severity: 'ERROR',
          status: 'CONFIRMED_VIOLATION',
          filePath: 'themes.css',
          line: 1,
          column: 1,
          observedValue: `prohibited theme '${mode}'`,
          expectedTokenOrRule: `authorized themes only: [${options.graph.authorizedThemeIds.join(', ')}]`,
          explanation: `Exported themes.css contains prohibited theme polarity '${mode}'.`,
          evidence: 'Cross-format theme parity check detected prohibited selector.',
          confidence: 'HIGH',
          remediation: `Regenerate exports enforcing prohibitedThemeModes=[${options.graph.prohibitedThemeModes.join(', ')}].`,
          safeAutoFix: false,
        });
      }
      if (tokensTs && new RegExp(`["']polarity["']\\s*:\\s*["']${lower}["']`, 'i').test(tokensTs)) {
        rawFindings.push({
          diagnosticId: `CND-${sha256(['export-ts-theme-leak', mode]).slice(0, 8).toUpperCase()}`,
          category: 'theme-mismatch',
          severity: 'ERROR',
          status: 'CONFIRMED_VIOLATION',
          filePath: 'tokens.ts',
          line: 1,
          column: 1,
          observedValue: `prohibited TS theme polarity '${mode}'`,
          expectedTokenOrRule: `authorized themes only: [${options.graph.authorizedThemeIds.join(', ')}]`,
          explanation: `Exported tokens.ts contains prohibited theme polarity '${mode}'.`,
          evidence: 'Cross-format TypeScript theme parity check detected prohibited polarity.',
          confidence: 'HIGH',
          remediation: 'Remove prohibited theme entries from TypeScript export.',
          safeAutoFix: false,
        });
      }
    }
  }

  // 3. Parse and evaluate every project source file
  for (const file of [...options.files].sort((a, b) => a.path.localeCompare(b.path))) {
    const byteLen = Buffer.byteLength(file.content, 'utf8');
    if (byteLen > maxBytes) {
      unsupportedSources.push(`${file.path} (exceeds maxBytesPerFile=${maxBytes})`);
      rawFindings.push({
        diagnosticId: `CND-${sha256(['oversized', file.path]).slice(0, 8).toUpperCase()}`,
        category: 'unresolved-analysis',
        severity: 'WARNING',
        status: 'UNSUPPORTED_PATTERN',
        filePath: file.path,
        line: 1,
        column: 1,
        observedValue: `${byteLen} bytes`,
        explanation: `Source file exceeds bounded analysis limit (${maxBytes} bytes).`,
        evidence: 'Bounded resource guard skipped file parsing.',
        confidence: 'LOW',
        remediation: 'Split oversized stylesheet or pass an authorized higher maxBytesPerFile.',
        safeAutoFix: false,
      });
      continue;
    }

    const kind = inferKind(file);
    if (kind === 'scss') {
      unsupportedSources.push(`${file.path} (preprocessor SCSS requires compilation)`);
      rawFindings.push({
        diagnosticId: `CND-${sha256(['scss', file.path]).slice(0, 8).toUpperCase()}`,
        category: 'unresolved-analysis',
        severity: 'INFO',
        status: 'UNSUPPORTED_PATTERN',
        filePath: file.path,
        line: 1,
        column: 1,
        observedValue: file.path,
        explanation:
          'SCSS/Sass preprocessor syntax requires compilation before static token auditing.',
        evidence: `Unsupported extension '${kind}'.`,
        confidence: 'LOW',
        remediation: 'Supply compiled CSS output alongside SCSS sources.',
        safeAutoFix: false,
      });
      continue;
    }

    filesInspected++;
    const parsed =
      kind === 'css'
        ? parseCssStylesheet(file.path, file.content)
        : parseMarkupOrJsx(file.path, file.content);

    if (parsed.malformed) {
      unsupportedSources.push(`${file.path} (malformed CSS braces/comments/strings)`);
      rawFindings.push({
        diagnosticId: `CND-${sha256(['malformed', file.path]).slice(0, 8).toUpperCase()}`,
        category: 'unresolved-analysis',
        severity: 'WARNING',
        status: 'UNSUPPORTED_PATTERN',
        filePath: file.path,
        line: 1,
        column: 1,
        observedValue: 'malformed syntax',
        explanation:
          'Stylesheet contains unbalanced braces, unterminated comments, or unterminated strings.',
        evidence: `Parser marked '${file.path}' malformed=true.`,
        confidence: 'MEDIUM',
        remediation: 'Fix CSS syntax errors before trusting consistency coverage.',
        safeAutoFix: false,
      });
    }

    for (const u of parsed.unsupported) {
      unsupportedSources.push(`${u.filePath}:${u.line} (${u.reason})`);
      rawFindings.push({
        diagnosticId: `CND-${sha256(['unsupported', u.filePath, u.line, u.reason]).slice(0, 8).toUpperCase()}`,
        category: 'unresolved-analysis',
        severity: 'INFO',
        status: 'UNSUPPORTED_PATTERN',
        filePath: u.filePath,
        line: u.line,
        column: 1,
        observedValue: u.reason,
        explanation: u.reason,
        evidence: `Unsupported pattern at ${u.filePath}:${u.line}.`,
        confidence: 'LOW',
        remediation: 'Validate compiled CSS or runtime computed styles separately.',
        safeAutoFix: false,
      });
    }

    dynamicExpressionsSkipped += parsed.dynamicCount;
    const themeVarsById = new Map<string, Set<string>>();
    for (const decl of parsed.declarations) {
      declarationsInspected++;
      if (decl.property.startsWith('--')) {
        const tm = /\[data-theme=["']([^"']+)["']\]/i.exec(decl.selector);
        if (tm) {
          const tid = tm[1]!.toLowerCase();
          const set = themeVarsById.get(tid) ?? new Set<string>();
          set.add(decl.property);
          themeVarsById.set(tid, set);
        }
      }
      rawFindings.push(...evaluateDeclaration(decl, ctx));
    }

    // Cross-theme override parity check inside the same stylesheet (PH09.7-06)
    if (themeVarsById.size >= 2) {
      const entries = [...themeVarsById.entries()];
      const allThemeVars = new Set<string>();
      for (const [, set] of entries) {
        for (const v of set) allThemeVars.add(v);
      }
      for (const [tid, set] of entries) {
        for (const v of allThemeVars) {
          if (!set.has(v)) {
            rawFindings.push({
              diagnosticId: `CND-${sha256(['theme-parity', file.path, tid, v]).slice(0, 8).toUpperCase()}`,
              category: 'theme-mismatch',
              severity: 'ERROR',
              status: 'CONFIRMED_VIOLATION',
              filePath: file.path,
              line: 1,
              column: 1,
              observedValue: `[data-theme="${tid}"] missing ${v}`,
              expectedTokenOrRule: `Parity override for ${v} across all declared themes`,
              explanation: `Theme block [data-theme="${tid}"] is missing override for '${v}', breaking cross-theme parity.`,
              evidence: `Declared theme blocks in '${file.path}' diverge on '${v}'.`,
              confidence: 'HIGH',
              remediation: `Define '${v}' inside [data-theme="${tid}"] (or promote intentionally theme-independent tokens to :root).`,
              safeAutoFix: false,
            });
          }
        }
      }
    }
  }

  // Deduplicate repeated identical root causes within same file + category + observed value + expected rule
  const seenKeys = new Set<string>();
  const findings: ConsistencyFinding[] = [];
  for (const f of rawFindings) {
    const key = `${f.category}|${f.filePath}|${f.observedValue}|${f.expectedTokenOrRule ?? ''}|${f.status}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    findings.push(f);
    if (findings.length >= maxFindings) {
      limitations.push(
        `Findings capped at maxFindings=${maxFindings}; additional findings truncated.`,
      );
      break;
    }
  }

  const errorCount = findings.filter((f) => f.severity === 'ERROR').length;
  const warningCount = findings.filter((f) => f.severity === 'WARNING').length;
  const infoCount = findings.filter((f) => f.severity === 'INFO').length;
  const confirmedViolations = findings.filter((f) => f.status === 'CONFIRMED_VIOLATION').length;
  const approvedExceptions = findings.filter((f) => f.status === 'APPROVED_EXCEPTION').length;
  const unresolvedCount = findings.filter(
    (f) =>
      f.status === 'UNRESOLVED' ||
      f.status === 'AMBIGUOUS_DYNAMIC' ||
      f.status === 'UNSUPPORTED_PATTERN',
  ).length;
  const nonCompensableBlocked = findings.some(
    (f) =>
      f.severity === 'ERROR' &&
      (f.category === 'theme-mismatch' || f.category === 'motion-violation'),
  );
  const completeCoverage =
    unresolvedCount === 0 && dynamicExpressionsSkipped === 0 && unsupportedSources.length === 0;

  if (!completeCoverage) {
    limitations.push(
      `Incomplete static coverage: denominator=${declarationsInspected} statically inspected declarations; excluded=${unresolvedCount} unresolved, ${dynamicExpressionsSkipped} dynamic, ${unsupportedSources.length} unsupported source entries. Never report 100% conformance.`,
    );
  }

  // Transparent static conformance ratio ONLY over statically inspected declarations (never 100% when incomplete)
  const rawConformance =
    declarationsInspected > 0
      ? Math.max(
          0,
          Math.min(
            completeCoverage ? 100 : 99,
            Math.round(
              ((declarationsInspected - confirmedViolations) / declarationsInspected) * 100,
            ),
          ),
        )
      : completeCoverage
        ? 100
        : undefined;

  const readinessStatus =
    errorCount > 0 || nonCompensableBlocked
      ? 'VIOLATIONS_FOUND'
      : !completeCoverage
        ? 'INCOMPLETE_COVERAGE'
        : 'CONSISTENT';

  const body: Omit<ConsistencyValidationReport, 'reportId' | 'reportHash'> = {
    $schema: 'https://schemas.uiforge.dev/v1/consistency-report.json',
    reportVersion: '1.0.0',
    engineVersion: options.engineVersion ?? '0.1.0',
    readinessStatus,
    provenance: {
      referenceGraphHash: options.graph.canonicalGraphHash,
      decisionId: options.graph.decision.decisionId,
      ...(options.graph.typographySystem
        ? { typographyId: options.graph.typographySystem.typographyId }
        : {}),
      ...(options.graph.colorSystem ? { colorId: options.graph.colorSystem.colorId } : {}),
      ...(options.graph.layoutSystem ? { layoutId: options.graph.layoutSystem.layoutId } : {}),
      ...(options.graph.motionSystem ? { motionId: options.graph.motionSystem.motionId } : {}),
      brownfieldBaselineUsed: Boolean(options.brownfieldApprovedValues?.length),
    },
    coverage: {
      categoriesCovered: ALL_CATEGORIES,
      filesInspected,
      declarationsInspected,
      dynamicExpressionsSkipped,
      unsupportedSources,
      approvedExceptionsCount: approvedExceptions,
      unresolvedCount,
      completeCoverage,
      limitations,
    },
    findings,
    summary: {
      errorCount,
      warningCount,
      infoCount,
      confirmedViolations,
      approvedExceptions,
      unresolvedCount,
      nonCompensableBlocked,
      ...(rawConformance !== undefined ? { staticConformancePercent: rawConformance } : {}),
    },
    limitations,
  };

  const hash = sha256(body);
  const full = {
    ...body,
    reportId: `CNS-${hash.slice(0, 12).toUpperCase()}`,
    reportHash: hash,
  };

  const parsed = ConsistencyValidationReportSchema.safeParse(full);
  if (!parsed.success) {
    throw new UIForgeError({
      code: ErrorCode.ERR_VALIDATION_TOKEN_SYNTAX,
      category: ErrorCategory.VALIDATION,
      message: `Generated consistency report failed Contract 44 validation: ${parsed.error.issues[0]?.message ?? 'invalid schema'}`,
    });
  }

  return deepFreeze(parsed.data);
}
