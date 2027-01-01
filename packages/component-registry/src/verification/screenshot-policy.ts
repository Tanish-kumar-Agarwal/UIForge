import type {
  ComponentIngestionRecord,
  ScreenshotArtifactRecord,
  ScreenshotCaptureSpec,
  VisualBaselineStatus,
  VisualDiffResult,
} from '@uiforge/contracts';
import { assertSafeRelativePath, deepFreeze, sha256 } from '../shared/security.js';
import type { PixelComparatorPort } from './adapters.js';
import { validatePngBuffer } from './png-validator.js';

export const DEFAULT_RESPONSIVE_VIEWPORTS: ReadonlyArray<{
  width: number;
  height: number;
  label: string;
}> = Object.freeze([
  { width: 320, height: 640, label: 'mobile-320' },
  { width: 375, height: 667, label: 'mobile-375' },
  { width: 390, height: 844, label: 'mobile-390' },
  { width: 768, height: 1024, label: 'tablet-768' },
  { width: 1024, height: 768, label: 'desktop-1024' },
  { width: 1440, height: 900, label: 'wide-1440' },
]);

export interface ScreenshotPlanOptions {
  fixtureId: string;
  variants?: ReadonlyArray<string>;
  states?: ReadonlyArray<string>;
  includeDarkTheme?: boolean;
  includeRtl?: boolean;
  includeReducedMotion?: boolean;
  maxScenarios?: number;
  locale?: string;
  timezone?: string;
  deviceScaleFactor?: number;
  fontConfig?: string;
}

/**
 * Deterministic, risk-based screenshot scenario planner (PH10.6-06 §10-11).
 * Avoids wasteful full Cartesian explosion while covering critical state, theme,
 * responsive, and RTL risks.
 */
export function planScreenshotScenarios(
  record: ComponentIngestionRecord,
  options: ScreenshotPlanOptions,
): ScreenshotCaptureSpec[] {
  const maxScenarios = Math.max(1, options.maxScenarios ?? 10);
  const baseVariant = options.variants?.[0] ?? record.variantTag ?? 'default';
  const locale = options.locale ?? 'en-US';
  const timezone = options.timezone ?? 'UTC';
  const dpr = options.deviceScaleFactor ?? 1;
  const fontConfig = options.fontConfig ?? 'system-deterministic-no-hinting';
  const specs: ScreenshotCaptureSpec[] = [];

  const pushSpec = (args: {
    suffix: string;
    variant: string;
    state: string;
    theme: 'light' | 'dark';
    width: number;
    height: number;
    direction?: 'ltr' | 'rtl';
    reducedMotion?: boolean;
    containerWidth?: number;
  }): void => {
    if (specs.length >= maxScenarios) return;
    const scenarioId = `SCN-${sha256({
      imp: record.implementationId,
      rev: record.revision.revisionId,
      suffix: args.suffix,
    })
      .slice(0, 8)
      .toUpperCase()}`;
    specs.push({
      scenarioId,
      componentId: record.canonicalComponentId ?? record.componentName,
      implementationId: record.implementationId,
      revisionId: record.revision.revisionId,
      sourceContentHash: record.revision.contentDigest,
      fixtureId: options.fixtureId,
      variant: args.variant,
      interactionState: args.state,
      theme: args.theme,
      viewportWidth: args.width,
      viewportHeight: args.height,
      ...(args.containerWidth ? { containerWidth: args.containerWidth } : {}),
      deviceScaleFactor: dpr,
      locale: args.direction === 'rtl' ? 'ar' : locale,
      direction: args.direction ?? 'ltr',
      timezone,
      reducedMotion: args.reducedMotion ?? true,
      fontConfig,
      propsSummary: {
        variant: args.variant,
        state: args.state,
        theme: args.theme,
      },
    });
  };

  // Primary desktop default capture
  pushSpec({
    suffix: 'desktop-default-light',
    variant: baseVariant,
    state: options.states?.[0] ?? 'default',
    theme: 'light',
    width: 1024,
    height: 768,
  });

  // Narrow mobile capture (320 CSS px SC 1.4.10 baseline)
  pushSpec({
    suffix: 'mobile-320-light',
    variant: baseVariant,
    state: options.states?.[0] ?? 'default',
    theme: 'light',
    width: 320,
    height: 640,
    containerWidth: 320,
  });

  // Risk-selected additional states (focus-visible, error, open, disabled, etc.)
  for (const state of (options.states ?? []).slice(1, 5)) {
    pushSpec({
      suffix: `state-${state}`,
      variant: baseVariant,
      state,
      theme: 'light',
      width: 1024,
      height: 768,
    });
  }

  // Secondary variant check (first non-default only)
  if ((options.variants?.length ?? 0) > 1) {
    pushSpec({
      suffix: `variant-${options.variants![1]}`,
      variant: options.variants![1]!,
      state: options.states?.[0] ?? 'default',
      theme: 'light',
      width: 1024,
      height: 768,
    });
  }

  // Optional authorized dark theme capture
  if (options.includeDarkTheme) {
    pushSpec({
      suffix: 'desktop-default-dark',
      variant: baseVariant,
      state: options.states?.[0] ?? 'default',
      theme: 'dark',
      width: 1024,
      height: 768,
    });
  }

  // Optional RTL capture
  if (options.includeRtl) {
    pushSpec({
      suffix: 'mobile-rtl',
      variant: baseVariant,
      state: options.states?.[0] ?? 'default',
      theme: 'light',
      width: 390,
      height: 844,
      direction: 'rtl',
    });
  }

  return specs;
}

/**
 * Validates captured PNG bytes and provenance into an immutable ScreenshotArtifactRecord.
 * Never labels missing, blank, corrupt, text-placeholder, or revision-mismatched files as valid.
 */
export function buildVerifiedScreenshotArtifact(args: {
  spec: ScreenshotCaptureSpec;
  artifactPath?: string;
  pngBuffer?: Buffer;
  expectedRevisionId?: string;
  expectedSourceHash?: string;
  browserName?: string;
  browserVersion?: string;
  isBlankOrDegenerate?: boolean;
  assetAuthorized?: boolean;
  errorMessage?: string;
  maxBytes?: number;
}): ScreenshotArtifactRecord {
  const { spec } = args;
  const artifactId = `SCR-${sha256({
    scenarioId: spec.scenarioId,
    revisionId: spec.revisionId,
    sourceContentHash: spec.sourceContentHash,
  })
    .slice(0, 12)
    .toUpperCase()}`;

  const limitations = [
    'Screenshot with animations disabled does not verify normal runtime motion behavior.',
    'A valid screenshot never proves accessibility, keyboard operability, or full WCAG conformance.',
  ];

  if (args.errorMessage) {
    return deepFreeze({
      artifactId,
      spec,
      status: 'FAILED',
      assetAuthorized: args.assetAuthorized ?? true,
      limitations,
      errorMessage: args.errorMessage.slice(0, 400),
    }) as ScreenshotArtifactRecord;
  }

  if (!args.pngBuffer) {
    return deepFreeze({
      artifactId,
      spec,
      status: 'MISSING',
      assetAuthorized: args.assetAuthorized ?? true,
      limitations,
      errorMessage: 'No rendered PNG buffer produced.',
    }) as ScreenshotArtifactRecord;
  }

  if (args.expectedRevisionId && args.expectedRevisionId !== spec.revisionId) {
    return deepFreeze({
      artifactId,
      spec,
      status: 'INVALID_ARTIFACT',
      assetAuthorized: args.assetAuthorized ?? true,
      limitations,
      errorMessage: `Screenshot revision '${spec.revisionId}' does not match expected '${args.expectedRevisionId}'.`,
    }) as ScreenshotArtifactRecord;
  }

  if (args.expectedSourceHash && args.expectedSourceHash !== spec.sourceContentHash) {
    return deepFreeze({
      artifactId,
      spec,
      status: 'INVALID_ARTIFACT',
      assetAuthorized: args.assetAuthorized ?? true,
      limitations,
      errorMessage: 'Screenshot sourceContentHash does not match current implementation digest.',
    }) as ScreenshotArtifactRecord;
  }

  const check = validatePngBuffer(args.pngBuffer, { maxBytes: args.maxBytes });
  if (!check.valid) {
    return deepFreeze({
      artifactId,
      spec,
      status: 'INVALID_ARTIFACT',
      byteSize: check.byteSize,
      contentHash: check.sha256,
      assetAuthorized: args.assetAuthorized ?? true,
      limitations,
      errorMessage: check.reasons.join('; ').slice(0, 400),
    }) as ScreenshotArtifactRecord;
  }

  if (args.isBlankOrDegenerate) {
    return deepFreeze({
      artifactId,
      spec,
      status: 'INVALID_ARTIFACT',
      format: 'png',
      widthPx: check.widthPx,
      heightPx: check.heightPx,
      byteSize: check.byteSize,
      contentHash: check.sha256,
      browserName: args.browserName,
      browserVersion: args.browserVersion,
      isBlankOrDegenerate: true,
      assetAuthorized: args.assetAuthorized ?? true,
      limitations,
      errorMessage: 'Captured screenshot appears blank/uniform (degenerate empty render rejected).',
    }) as ScreenshotArtifactRecord;
  }

  let safePath: string | undefined;
  if (args.artifactPath) {
    safePath = assertSafeRelativePath(args.artifactPath, 'screenshot artifactPath');
  }

  return deepFreeze({
    artifactId,
    spec,
    status: 'CAPTURED_VERIFIED',
    ...(safePath ? { artifactPath: safePath } : {}),
    format: 'png',
    widthPx: check.widthPx,
    heightPx: check.heightPx,
    byteSize: check.byteSize,
    contentHash: check.sha256,
    ...(args.browserName ? { browserName: args.browserName } : {}),
    ...(args.browserVersion ? { browserVersion: args.browserVersion } : {}),
    isBlankOrDegenerate: false,
    assetAuthorized: args.assetAuthorized ?? true,
    limitations,
  }) as ScreenshotArtifactRecord;
}

export interface ApprovedBaselineInput {
  artifactId: string;
  revisionId: string;
  environmentFingerprint: string;
  pngBuffer: Buffer;
  approved: boolean;
}

/**
 * Compares a captured screenshot against an optional approved baseline without silently
 * auto-approving missing baselines or ignoring environment/dimension mismatches.
 */
export function evaluateVisualBaselineComparison(args: {
  scenarioId: string;
  candidateArtifact: ScreenshotArtifactRecord;
  candidatePng?: Buffer;
  baseline?: ApprovedBaselineInput;
  currentEnvironmentFingerprint: string;
  comparator?: PixelComparatorPort;
  threshold?: number;
  includeAA?: boolean;
  maxAllowedMismatchRatio?: number;
  diffArtifactPath?: string;
}): { result: VisualDiffResult; diffPngBuffer?: Buffer } {
  const threshold = args.threshold ?? 0.1;
  const maxMismatch = args.maxAllowedMismatchRatio ?? 0.002; // 0.2% default tolerance

  if (args.candidateArtifact.status !== 'CAPTURED_VERIFIED' || !args.candidatePng) {
    return {
      result: deepFreeze({
        scenarioId: args.scenarioId,
        baselineStatus: 'FAILED_COMPARISON',
        candidateHash: args.candidateArtifact.contentHash,
        passed: false,
        notes: [
          `Candidate screenshot unavailable or invalid (${args.candidateArtifact.status}): ${args.candidateArtifact.errorMessage ?? 'missing buffer'}.`,
        ],
      }) as VisualDiffResult,
    };
  }

  if (!args.baseline) {
    return {
      result: deepFreeze({
        scenarioId: args.scenarioId,
        baselineStatus: 'MISSING_BASELINE',
        candidateHash: args.candidateArtifact.contentHash,
        widthPx: args.candidateArtifact.widthPx,
        heightPx: args.candidateArtifact.heightPx,
        passed: false,
        notes: [
          'No approved visual baseline exists yet. Capture stored as BASELINE_CANDIDATE — initial screenshots never auto-pass visual regression.',
        ],
      }) as VisualDiffResult,
    };
  }

  if (!args.baseline.approved) {
    return {
      result: deepFreeze({
        scenarioId: args.scenarioId,
        baselineStatus: 'BASELINE_CANDIDATE',
        baselineArtifactId: args.baseline.artifactId,
        candidateHash: args.candidateArtifact.contentHash,
        passed: false,
        notes: ['Supplied baseline is an unapproved candidate; explicit visual sign-off required.'],
      }) as VisualDiffResult,
    };
  }

  const baseCheck = validatePngBuffer(args.baseline.pngBuffer);
  if (!baseCheck.valid) {
    return {
      result: deepFreeze({
        scenarioId: args.scenarioId,
        baselineStatus: 'FAILED_COMPARISON',
        baselineArtifactId: args.baseline.artifactId,
        candidateHash: args.candidateArtifact.contentHash,
        passed: false,
        notes: [`Baseline PNG is corrupt or invalid: ${baseCheck.reasons.join('; ')}`],
      }) as VisualDiffResult,
    };
  }

  if (args.baseline.environmentFingerprint !== args.currentEnvironmentFingerprint) {
    return {
      result: deepFreeze({
        scenarioId: args.scenarioId,
        baselineStatus: 'ENVIRONMENT_INCOMPATIBLE',
        baselineArtifactId: args.baseline.artifactId,
        baselineHash: baseCheck.sha256,
        candidateHash: args.candidateArtifact.contentHash,
        passed: false,
        notes: [
          'Baseline was captured under a different browser/environment fingerprint; recapture and review before comparing.',
        ],
      }) as VisualDiffResult,
    };
  }

  if (
    baseCheck.widthPx !== args.candidateArtifact.widthPx ||
    baseCheck.heightPx !== args.candidateArtifact.heightPx
  ) {
    return {
      result: deepFreeze({
        scenarioId: args.scenarioId,
        baselineStatus: 'FAILED_COMPARISON',
        baselineArtifactId: args.baseline.artifactId,
        baselineHash: baseCheck.sha256,
        candidateHash: args.candidateArtifact.contentHash,
        widthPx: args.candidateArtifact.widthPx,
        heightPx: args.candidateArtifact.heightPx,
        passed: false,
        notes: [
          `Screenshot dimension mismatch: baseline=${baseCheck.widthPx}x${baseCheck.heightPx}, candidate=${args.candidateArtifact.widthPx}x${args.candidateArtifact.heightPx}.`,
        ],
      }) as VisualDiffResult,
    };
  }

  // Exact byte match short-circuit (still validated both PNGs!)
  if (baseCheck.sha256 === args.candidateArtifact.contentHash) {
    const totalPixels = (baseCheck.widthPx ?? 1) * (baseCheck.heightPx ?? 1);
    return {
      result: deepFreeze({
        scenarioId: args.scenarioId,
        baselineStatus: 'VERIFIED_MATCH',
        baselineArtifactId: args.baseline.artifactId,
        baselineHash: baseCheck.sha256,
        candidateHash: args.candidateArtifact.contentHash,
        widthPx: baseCheck.widthPx,
        heightPx: baseCheck.heightPx,
        comparatorTool: 'exact-sha256+png-validated',
        threshold,
        includeAA: args.includeAA ?? false,
        mismatchedPixels: 0,
        totalPixels,
        mismatchRatio: 0,
        maxAllowedMismatchRatio: maxMismatch,
        passed: true,
        notes: [
          'Candidate PNG matches approved baseline byte-for-byte. Zero-pixel diff does NOT prove aesthetic excellence.',
        ],
      }) as VisualDiffResult,
    };
  }

  if (!args.comparator) {
    return {
      result: deepFreeze({
        scenarioId: args.scenarioId,
        baselineStatus: 'FAILED_COMPARISON',
        baselineArtifactId: args.baseline.artifactId,
        baselineHash: baseCheck.sha256,
        candidateHash: args.candidateArtifact.contentHash,
        passed: false,
        notes: [
          'PNG digests differ and no pixel comparator (e.g., pixelmatch) is installed to quantify visual delta.',
        ],
      }) as VisualDiffResult,
    };
  }

  const diff = args.comparator.compare({
    baselinePng: args.baseline.pngBuffer,
    candidatePng: args.candidatePng,
    threshold,
    includeAA: args.includeAA ?? false,
  });
  if (!diff.executed || diff.mismatchRatio === undefined || diff.totalPixels === undefined) {
    return {
      result: deepFreeze({
        scenarioId: args.scenarioId,
        baselineStatus: 'FAILED_COMPARISON',
        baselineArtifactId: args.baseline.artifactId,
        baselineHash: baseCheck.sha256,
        candidateHash: args.candidateArtifact.contentHash,
        comparatorTool: diff.toolIdentity,
        passed: false,
        notes: [diff.errorMessage ?? 'Pixel comparator did not produce a valid diff.'],
      }) as VisualDiffResult,
    };
  }

  const passed = diff.mismatchRatio <= maxMismatch;
  const baselineStatus: VisualBaselineStatus = passed ? 'VERIFIED_MATCH' : 'FAILED_COMPARISON';

  return {
    result: deepFreeze({
      scenarioId: args.scenarioId,
      baselineStatus,
      baselineArtifactId: args.baseline.artifactId,
      baselineHash: baseCheck.sha256,
      candidateHash: args.candidateArtifact.contentHash,
      widthPx: diff.widthPx,
      heightPx: diff.heightPx,
      comparatorTool: diff.toolIdentity,
      threshold,
      includeAA: args.includeAA ?? false,
      mismatchedPixels: diff.mismatchedPixels,
      totalPixels: diff.totalPixels,
      mismatchRatio: diff.mismatchRatio,
      maxAllowedMismatchRatio: maxMismatch,
      ...(args.diffArtifactPath && !passed
        ? { diffArtifactPath: assertSafeRelativePath(args.diffArtifactPath, 'diffArtifactPath') }
        : {}),
      passed,
      notes: [
        passed
          ? `Visual delta ${(diff.mismatchRatio * 100).toFixed(4)}% within threshold ${(maxMismatch * 100).toFixed(4)}%.`
          : `Visual regression detected: ${diff.mismatchedPixels}/${diff.totalPixels} pixels (${(diff.mismatchRatio * 100).toFixed(4)}%) exceed ${(maxMismatch * 100).toFixed(4)}%.`,
        'Pixel comparison checks visual regression only — not artistic excellence.',
      ],
    }) as VisualDiffResult,
    ...(diff.diffPngBuffer && !passed ? { diffPngBuffer: diff.diffPngBuffer } : {}),
  };
}
