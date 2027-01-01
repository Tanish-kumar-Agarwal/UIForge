import type {
  AccessibilityFinding,
  ExecutionTrustTier,
  ResponsiveMeasurement,
  ScreenshotCaptureSpec,
  VerificationDiagnostic,
  VisualCritiqueItem,
} from '@uiforge/contracts';
import type { SafeNormalizedFile } from '../management/source-security.js';

export interface TrustBoundaryContext {
  tier: ExecutionTrustTier;
  isUntrustedSource: boolean;
  osIsolationAvailable: boolean;
  explicitlyAuthorized: boolean;
}

/**
 * Enforces the Phase 10.7 §17 execution trust boundary.
 * Untrusted source execution FAILS CLOSED to BLOCKED when OS-level isolation is unavailable.
 */
export function evaluateExecutionTrustBoundary(ctx: TrustBoundaryContext): {
  allowed: boolean;
  blockingReason?: string;
} {
  if (ctx.tier === 'STATIC_INSPECTION' || ctx.tier === 'REGISTRY_PUBLICATION') {
    return { allowed: true };
  }
  if (!ctx.explicitlyAuthorized) {
    return {
      allowed: false,
      blockingReason: `Execution tier '${ctx.tier}' requires explicit user/harness authorization.`,
    };
  }
  if (ctx.tier === 'UNTRUSTED_ISOLATED_REQUIRED' || ctx.isUntrustedSource) {
    if (!ctx.osIsolationAvailable) {
      return {
        allowed: false,
        blockingReason:
          'Untrusted source execution BLOCKED: OS-level sandbox isolation (container/microVM/restricted filesystem+network) is unavailable. A subprocess timeout alone is not sufficient isolation.',
      };
    }
  }
  return { allowed: true };
}

export interface BuildAdapterResult {
  executed: boolean;
  toolIdentity: string;
  toolVersion?: string;
  entryParticipated: boolean;
  commandSummary: string;
  exitCode: number;
  durationMs: number;
  emittedFiles: string[];
  diagnostics: VerificationDiagnostic[];
  blockedReason?: string;
}

export interface TypeAdapterResult {
  executed: boolean;
  toolIdentity: string;
  toolVersion?: string;
  entryParticipated: boolean;
  commandSummary: string;
  exitCode: number;
  durationMs: number;
  bypassFlagsFound: string[];
  positiveFixturePassed: boolean;
  negativeFixtureCaughtError: boolean;
  diagnostics: VerificationDiagnostic[];
  blockedReason?: string;
}

export interface ComputedStyleSnapshot {
  selector: string;
  fontFamily: string;
  fontSizePx: number;
  fontWeight: string;
  lineHeightPx: number;
  color: string;
  backgroundColor: string;
  borderRadiusPx: number;
  outlineStyle: string;
  outlineWidthPx: number;
  paddingTopPx: number;
  paddingLeftPx: number;
  display: string;
  contrastRatio?: number;
}

export interface BrowserCaptureOutcome {
  spec: ScreenshotCaptureSpec;
  pngBuffer?: Buffer;
  widthPx?: number;
  heightPx?: number;
  isBlankOrDegenerate?: boolean;
  errorMessage?: string;
}

export interface BrowserVerificationAdapterResult {
  executed: boolean;
  toolIdentity: string;
  toolVersion?: string;
  browserName?: string;
  browserVersion?: string;
  durationMs: number;
  responsiveMeasurements: ResponsiveMeasurement[];
  accessibilityFindings: AccessibilityFinding[];
  axeCoreStatus: 'EXECUTED' | 'NOT_INSTALLED' | 'BLOCKED';
  axeVersion?: string;
  axeSummary?: {
    passes: number;
    violations: number;
    incomplete: number;
    inapplicable: number;
    tags: string[];
  };
  captures: BrowserCaptureOutcome[];
  computedStyles: ComputedStyleSnapshot[];
  consoleErrors: string[];
  failedNetworkRequests: string[];
  blockedReason?: string;
}

export interface PixelDiffOutcome {
  executed: boolean;
  toolIdentity: string;
  toolVersion?: string;
  widthPx?: number;
  heightPx?: number;
  mismatchedPixels?: number;
  totalPixels?: number;
  mismatchRatio?: number;
  diffPngBuffer?: Buffer;
  errorMessage?: string;
}

export interface CompilerBuildAdapterPort {
  runBuild(args: {
    entryFile: string;
    files: ReadonlyArray<SafeNormalizedFile>;
    timeoutMs?: number;
  }): BuildAdapterResult;
}

export interface StrictTypeCheckAdapterPort {
  runTypeCheck(args: {
    entryFile: string;
    files: ReadonlyArray<SafeNormalizedFile>;
    positiveUsageFixture?: string;
    negativeUsageFixture?: string;
  }): TypeAdapterResult;
}

export interface BrowserVerificationAdapterPort {
  runSpecimen(args: {
    htmlContent: string;
    viewports: ReadonlyArray<{
      width: number;
      height: number;
      containerWidth?: number;
      direction: 'ltr' | 'rtl';
    }>;
    screenshotSpecs: ReadonlyArray<ScreenshotCaptureSpec>;
    interactionKind:
      | 'button'
      | 'form'
      | 'nav'
      | 'card'
      | 'table'
      | 'modal'
      | 'chart'
      | 'stateful'
      | 'integration'
      | 'generic';
    expectReducedMotionSafe?: boolean;
    timeoutMs?: number;
    designSystemTokens?: Readonly<Record<string, string>>;
  }): Promise<BrowserVerificationAdapterResult>;
}

export interface PixelComparatorPort {
  compare(args: {
    baselinePng: Buffer;
    candidatePng: Buffer;
    threshold?: number;
    includeAA?: boolean;
  }): PixelDiffOutcome;
}

export interface VisualCritiqueInput {
  specimenKind: BrowserVerificationAdapterResult['computedStyles'] extends Array<infer _>
    ? string
    : string;
  directionIds?: ReadonlyArray<string>;
  computedStyles: ReadonlyArray<ComputedStyleSnapshot>;
  responsiveMeasurements: ReadonlyArray<ResponsiveMeasurement>;
  captures: ReadonlyArray<BrowserCaptureOutcome>;
  expectedTokenFontFamily?: string;
  expectedMaxMeasureCh?: number;
  expectedMinBodyPx?: number;
  zeroMotionRequired?: boolean;
}

export type VisualCritiqueEvaluator = (input: VisualCritiqueInput) => VisualCritiqueItem[];
