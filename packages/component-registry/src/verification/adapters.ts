import {
  SandboxExecutionEvidenceSchema,
  type AccessibilityFinding,
  type ExecutionTrustTier,
  type ResponsiveMeasurement,
  type SandboxExecutionEvidence,
  type SandboxExecutionStage,
  type ScreenshotCaptureSpec,
  type VerificationDiagnostic,
  type VisualCritiqueItem,
} from '@uiforge/contracts';
import type { SafeNormalizedFile } from '../management/source-security.js';
import { sha256 } from '../shared/security.js';

export type AdapterExecutionMode = 'HOST_CONTROLLED' | 'OS_CONTAINER_ISOLATED';

export const REQUIRED_SANDBOX_SECURITY_FLAGS = [
  '--read-only',
  '--network=none',
  '--cap-drop=ALL',
  '--security-opt=no-new-privileges',
  '--user=65534:65534',
  'ro-source-mount',
  'stripped-host-env',
  'no-docker-socket',
] as const;

const DIGEST_PINNED_IMAGE_RE = /^[^@\s]+@(sha256:[a-f0-9]{64})$/;

export function isDigestPinnedImage(image: string): boolean {
  return DIGEST_PINNED_IMAGE_RE.test(image);
}

export function extractImageDigest(image: string): string | undefined {
  const m = DIGEST_PINNED_IMAGE_RE.exec(image);
  return m?.[1];
}

/**
 * Computes the canonical tamper-evidence SHA-256 digest for a sandbox session record.
 * NOTE: This provides tamper-evidence (detects unhashed edits, stale reuse, or foreign binding),
 * NOT cryptographic authentication or hardware/OS attestation against a malicious host.
 */
export function computeSandboxSessionDigest(
  session: Omit<SandboxExecutionEvidence, 'sessionId' | 'sessionDigest'>,
): string {
  return sha256({
    implementationId: session.implementationId,
    revisionId: session.revisionId,
    sourceContentHash: session.sourceContentHash,
    runtime: session.runtime,
    image: session.image,
    imageDigestPinned: session.imageDigestPinned,
    imageDigest: session.imageDigest ?? null,
    osType: session.osType,
    serverVersion: session.serverVersion,
    securityFlags: [...session.securityFlags].sort(),
    stagesExecuted: [...session.stagesExecuted].sort(),
  });
}

export function verifySandboxSession(
  session: SandboxExecutionEvidence | undefined,
  expected: {
    implementationId?: string;
    revisionId?: string;
    sourceContentHash?: string;
    requireDigestPinnedImage?: boolean;
    requiredStages?: ReadonlyArray<SandboxExecutionStage>;
  } = {},
): { valid: boolean; reasons: string[] } {
  const reasons: string[] = [];
  if (!session) {
    return { valid: false, reasons: ['Missing verified SandboxExecutionEvidence session.'] };
  }
  const parsed = SandboxExecutionEvidenceSchema.safeParse(session);
  if (!parsed.success) {
    return {
      valid: false,
      reasons: [
        `Malformed SandboxExecutionEvidence: ${parsed.error.issues.map((i) => i.message).join('; ')}`,
      ],
    };
  }
  const s = parsed.data;
  const expectedDigest = computeSandboxSessionDigest({
    implementationId: s.implementationId,
    revisionId: s.revisionId,
    sourceContentHash: s.sourceContentHash,
    runtime: s.runtime,
    image: s.image,
    imageDigestPinned: s.imageDigestPinned,
    ...(s.imageDigest ? { imageDigest: s.imageDigest } : {}),
    osType: s.osType,
    serverVersion: s.serverVersion,
    securityFlags: s.securityFlags,
    stagesExecuted: s.stagesExecuted,
    ...(s.issuedAt ? { issuedAt: s.issuedAt } : {}),
  });
  if (s.sessionDigest !== expectedDigest) {
    reasons.push('SandboxExecutionEvidence sessionDigest does not match canonical payload.');
  }
  const expectedSessionId = `SBX-${expectedDigest.slice(0, 12).toUpperCase()}`;
  if (s.sessionId !== expectedSessionId) {
    reasons.push(
      `SandboxExecutionEvidence sessionId '${s.sessionId}' does not match digest prefix '${expectedSessionId}'.`,
    );
  }
  if (s.runtime !== 'docker' || s.osType !== 'linux') {
    reasons.push(`Hardened sandbox requires Linux Docker runtime (got ${s.runtime}/${s.osType}).`);
  }
  for (const flag of REQUIRED_SANDBOX_SECURITY_FLAGS) {
    if (!s.securityFlags.includes(flag)) {
      reasons.push(`Sandbox session missing required hardening flag '${flag}'.`);
    }
  }
  if (expected.requireDigestPinnedImage ?? true) {
    const pinnedDigest = extractImageDigest(s.image);
    if (!s.imageDigestPinned || !pinnedDigest || s.imageDigest !== pinnedDigest) {
      reasons.push(
        `Untrusted execution requires a digest-pinned container image (repo@sha256:...); got '${s.image}'.`,
      );
    }
  }
  if (expected.implementationId && s.implementationId !== expected.implementationId) {
    reasons.push('Sandbox session belongs to a different implementationId.');
  }
  if (expected.revisionId && s.revisionId !== expected.revisionId) {
    reasons.push('Sandbox session belongs to a different source revisionId (stale or foreign).');
  }
  if (expected.sourceContentHash && s.sourceContentHash !== expected.sourceContentHash) {
    reasons.push('Sandbox session sourceContentHash does not match current source bundle.');
  }
  if (expected.requiredStages) {
    const covered = new Set(s.stagesExecuted);
    for (const st of expected.requiredStages) {
      if (!covered.has(st)) {
        reasons.push(`Sandbox session does not cover required execution stage '${st}'.`);
      }
    }
  }
  return { valid: reasons.length === 0, reasons };
}

export interface TrustBoundaryContext {
  tier: ExecutionTrustTier;
  isUntrustedSource: boolean;
  /**
   * @deprecated Ignored for authorizing untrusted execution. Caller-supplied booleans
   * cannot establish OS isolation; provide a verified revision-bound `sandboxSession`
   * paired with `executionMode: 'OS_CONTAINER_ISOLATED'` adapters.
   */
  osIsolationAvailable?: boolean;
  explicitlyAuthorized: boolean;
  sandboxSession?: SandboxExecutionEvidence;
  expectedImplementationId?: string;
  expectedRevisionId?: string;
  expectedSourceContentHash?: string;
  requireDigestPinnedImage?: boolean;
  requiredStages?: ReadonlyArray<SandboxExecutionStage>;
  adapterBindings?: ReadonlyArray<{
    stage: SandboxExecutionStage;
    executionMode?: AdapterExecutionMode;
    sandboxSessionId?: string;
  }>;
}

/**
 * Enforces the Phase 10.7 §17 execution trust boundary.
 * Untrusted source execution FAILS CLOSED to BLOCKED unless backed by a valid,
 * revision-bound `SandboxExecutionEvidence` session AND every invoked adapter declares
 * `executionMode: 'OS_CONTAINER_ISOLATED'` matching that session ID.
 * A bare caller boolean `osIsolationAvailable: true` NEVER authorizes host execution.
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
    const check = verifySandboxSession(ctx.sandboxSession, {
      implementationId: ctx.expectedImplementationId,
      revisionId: ctx.expectedRevisionId,
      sourceContentHash: ctx.expectedSourceContentHash,
      requireDigestPinnedImage: ctx.requireDigestPinnedImage ?? true,
      requiredStages: ctx.requiredStages,
    });
    if (!check.valid) {
      return {
        allowed: false,
        blockingReason: `Untrusted source execution BLOCKED: ${check.reasons.join(' ')} Caller-supplied osIsolationAvailable booleans never bypass container isolation.`,
      };
    }
    if (ctx.adapterBindings) {
      for (const b of ctx.adapterBindings) {
        const mode = b.executionMode ?? 'HOST_CONTROLLED';
        if (mode !== 'OS_CONTAINER_ISOLATED') {
          return {
            allowed: false,
            blockingReason: `Untrusted source execution BLOCKED: stage '${b.stage}' attempted to use non-isolated adapter mode '${mode}'. Ordinary host adapters cannot verify untrusted implementations.`,
          };
        }
        if (b.sandboxSessionId !== ctx.sandboxSession?.sessionId) {
          return {
            allowed: false,
            blockingReason: `Untrusted source execution BLOCKED: stage '${b.stage}' adapter sessionId '${b.sandboxSessionId ?? 'missing'}' does not match verified sandbox session '${ctx.sandboxSession?.sessionId}'.`,
          };
        }
      }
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
  readonly executionMode?: AdapterExecutionMode;
  readonly sandboxSessionId?: string;
  runBuild(args: {
    entryFile: string;
    files: ReadonlyArray<SafeNormalizedFile>;
    timeoutMs?: number;
  }): BuildAdapterResult;
}

export interface StrictTypeCheckAdapterPort {
  readonly executionMode?: AdapterExecutionMode;
  readonly sandboxSessionId?: string;
  runTypeCheck(args: {
    entryFile: string;
    files: ReadonlyArray<SafeNormalizedFile>;
    positiveUsageFixture?: string;
    negativeUsageFixture?: string;
  }): TypeAdapterResult;
}

export interface BrowserVerificationAdapterPort {
  readonly executionMode?: AdapterExecutionMode;
  readonly sandboxSessionId?: string;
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
