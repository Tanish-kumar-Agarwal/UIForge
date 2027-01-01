import {
  ComponentVerificationReportSchema,
  type AccessibilityFinding,
  type ComponentIngestionRecord,
  type ComponentVerificationReport,
  type ExecutionTrustTier,
  type PublicationEligibilityResult,
  type ScreenshotArtifactRecord,
  type VerificationGateResult,
  type VisualCritiqueItem,
  type VisualDiffResult,
} from '@uiforge/contracts';
import type { SafeNormalizedFile } from '../management/source-security.js';
import { VERIFICATION_POLICY_VERSION } from '../management/versioning.js';
import { deepFreeze, sha256 } from '../shared/security.js';
import {
  evaluateExecutionTrustBoundary,
  type BrowserVerificationAdapterPort,
  type CompilerBuildAdapterPort,
  type PixelComparatorPort,
  type StrictTypeCheckAdapterPort,
} from './adapters.js';
import { evaluateContextualVisualCritique } from './critique.js';
import {
  DEFAULT_RESPONSIVE_VIEWPORTS,
  buildVerifiedScreenshotArtifact,
  evaluateVisualBaselineComparison,
  planScreenshotScenarios,
  type ApprovedBaselineInput,
} from './screenshot-policy.js';

export interface RunComponentVerificationOptions {
  record: ComponentIngestionRecord;
  files: ReadonlyArray<SafeNormalizedFile>;
  registrySnapshotHash: string;
  designSystemFingerprint: string;
  fixtureIdentity: string;
  htmlContent: string;
  interactionKind: Parameters<BrowserVerificationAdapterPort['runSpecimen']>[0]['interactionKind'];
  trustTier: ExecutionTrustTier;
  isUntrustedSource?: boolean;
  osIsolationAvailable?: boolean;
  explicitlyAuthorized?: boolean;
  verificationPolicyVersion?: string;
  buildAdapter?: CompilerBuildAdapterPort;
  typeAdapter?: StrictTypeCheckAdapterPort;
  browserAdapter?: BrowserVerificationAdapterPort;
  pixelComparator?: PixelComparatorPort;
  positiveUsageFixture?: string;
  negativeUsageFixture?: string;
  viewports?: ReadonlyArray<{
    width: number;
    height: number;
    containerWidth?: number;
    direction: 'ltr' | 'rtl';
  }>;
  variants?: ReadonlyArray<string>;
  states?: ReadonlyArray<string>;
  includeDarkTheme?: boolean;
  includeRtl?: boolean;
  approvedBaselines?: Readonly<Record<string, ApprovedBaselineInput>>;
  allowMissingBaselineAsCandidate?: boolean;
  requireVisualBaselineMatch?: boolean;
  expectedTokenFontFamily?: string;
  zeroMotionRequired?: boolean;
  designSystemTokens?: Readonly<Record<string, string>>;
  environmentFingerprint?: string;
  executedAt?: string;
  onWriteScreenshot?: (artifactPath: string, pngBuffer: Buffer) => void;
  screenshotArtifactPrefix?: string;
  /** Real compiled source-to-render provenance when executed from actual component JS */
  sourceRenderProvenance?: ComponentVerificationReport['sourceRenderProvenance'];
  /** Optional explicit flag distinguishing production approval vs fixture-only verification */
  isProductionBaselineApproved?: boolean;
}

const DEFAULT_MANUAL_A11Y_CHECKS = [
  'Screen-reader comprehension (NVDA/VoiceOver/JAWS) of interactive roles, state announcements, and reading order.',
  'Meaningfulness and conciseness of image/chart text alternatives and concise error messages.',
  'Cognitive load, visual hierarchy clarity, and brand-appropriate emotional tone under real content.',
  'Complex live-region timing and politeness during rapid concurrent updates.',
  'Comprehensive WCAG 2.2 AA conformance across full host page composition (zoom 200%, SC 1.4.12 text spacing).',
];

function evaluateLayerAStaticA11y(record: ComponentIngestionRecord): AccessibilityFinding[] {
  const findings: AccessibilityFinding[] = [];
  const elems = new Set(record.extractedMetadata.semanticElements);
  const aria = new Set(record.extractedMetadata.ariaAttributes);
  const nameLower = record.componentName.toLowerCase();

  if (nameLower.includes('button') && !elems.has('button') && !elems.has('a')) {
    findings.push({
      ruleId: 'LA-SEMANTIC-BUTTON',
      layer: 'LAYER_A_STATIC',
      standardClass: 'WCAG_NORMATIVE',
      criterion: 'WCAG 2.2 SC 4.1.2',
      severity: 'SERIOUS',
      status: 'FAIL',
      message: 'Button component source contains no native <button> or <a> element.',
    });
  } else if (elems.has('button')) {
    findings.push({
      ruleId: 'LA-SEMANTIC-BUTTON',
      layer: 'LAYER_A_STATIC',
      standardClass: 'WCAG_NORMATIVE',
      criterion: 'WCAG 2.2 SC 4.1.2',
      severity: 'INFO',
      status: 'PASS',
      message: 'Native <button> element detected in static source.',
    });
  }
  if (
    nameLower.includes('form') &&
    elems.has('input') &&
    !elems.has('label') &&
    !aria.has('aria-label')
  ) {
    findings.push({
      ruleId: 'LA-FORM-LABEL',
      layer: 'LAYER_A_STATIC',
      standardClass: 'WCAG_NORMATIVE',
      criterion: 'WCAG 2.2 SC 1.3.1 / 3.3.2',
      severity: 'CRITICAL',
      status: 'FAIL',
      message: 'Form contains <input> elements without detected <label> or aria-label.',
    });
  }
  if (nameLower.includes('table') && elems.has('table') && !elems.has('th')) {
    findings.push({
      ruleId: 'LA-TABLE-HEADERS',
      layer: 'LAYER_A_STATIC',
      standardClass: 'WCAG_NORMATIVE',
      criterion: 'WCAG 2.2 SC 1.3.1',
      severity: 'SERIOUS',
      status: 'FAIL',
      message: 'Data table missing <th> header cells.',
    });
  }
  if (nameLower.includes('modal') || nameLower.includes('dialog')) {
    if (!elems.has('dialog') && !aria.has('role')) {
      findings.push({
        ruleId: 'LA-DIALOG-ROLE',
        layer: 'LAYER_A_STATIC',
        standardClass: 'WCAG_NORMATIVE',
        criterion: 'WCAG 2.2 SC 4.1.2',
        severity: 'SERIOUS',
        status: 'FAIL',
        message: 'Modal/dialog component lacks native <dialog> or explicit role attribute.',
      });
    }
  }
  return findings;
}

export function evaluatePublicationEligibility(args: {
  record: ComponentIngestionRecord;
  gates: ReadonlyArray<VerificationGateResult>;
  requiredApprovals: ReadonlyArray<string>;
  axeCoreStatus?: ComponentVerificationReport['axeCoreStatus'];
  trustTier?: ExecutionTrustTier;
  runtimeKind?: 'UIFORGE_COMPILED_JSX_DOM_SHIM' | 'REACT_DOM' | 'STATIC_HTML_FIXTURE';
  isProductionBaselineApproved?: boolean;
}): PublicationEligibilityResult {
  const passedChecks: string[] = [];
  const blockingReasons: string[] = [];
  const conditions: string[] = [];

  if (args.record.sourceId && args.record.implementationId) {
    passedChecks.push('source-identity-established');
  } else {
    blockingReasons.push('Missing stable source or implementation identity.');
  }

  if (args.record.revision.isPinned && args.record.revision.contentDigest.length === 64) {
    passedChecks.push('source-integrity-pinned');
  } else {
    blockingReasons.push('Source revision is not pinned to a reproducible version/commit SHA.');
  }

  if (
    args.record.licenseEvaluation.disposition === 'APPROVED' ||
    args.record.licenseEvaluation.disposition === 'APPROVED_WITH_CONDITIONS'
  ) {
    passedChecks.push('license-policy-satisfied');
    if (args.record.licenseEvaluation.disposition === 'APPROVED_WITH_CONDITIONS') {
      conditions.push(...args.record.licenseEvaluation.conditions);
    }
  } else {
    blockingReasons.push(
      `License/governance disposition '${args.record.licenseEvaluation.disposition}' blocks publication.`,
    );
  }

  if (args.record.attributionLedger.length > 0) {
    passedChecks.push('attribution-ledger-preserved');
  } else {
    blockingReasons.push('Mandatory attribution ledger entry missing.');
  }

  if (args.record.extractedMetadata.status === 'COMPLETE_STATIC') {
    passedChecks.push('metadata-extraction-validated');
  } else {
    blockingReasons.push(
      `Metadata extraction status '${args.record.extractedMetadata.status}' is incomplete.`,
    );
  }

  if (args.record.dependencyValidation.valid) {
    passedChecks.push('dependencies-validated');
  } else {
    blockingReasons.push(...args.record.dependencyValidation.blockingReasons);
  }

  if (args.record.licenseEvaluation.quarantineMatchedCandidateId) {
    blockingReasons.push(
      `Overriding Phase 02.5 quarantine active (${args.record.licenseEvaluation.quarantineMatchedCandidateId}).`,
    );
  }

  for (const g of args.gates) {
    if (g.status === 'PASSED') {
      passedChecks.push(`gate:${g.gateId}:PASSED`);
    } else if (g.status === 'NOT_APPLICABLE_WITH_JUSTIFICATION' && g.notApplicableJustification) {
      passedChecks.push(`gate:${g.gateId}:NOT_APPLICABLE_WITH_JUSTIFICATION`);
      conditions.push(`Gate ${g.gateId} N/A: ${g.notApplicableJustification}`);
    } else {
      blockingReasons.push(
        `Mandatory gate '${g.gateId}' status is '${g.status}'${g.failureReason ? `: ${g.failureReason}` : ''}.`,
      );
    }
  }

  if (args.requiredApprovals.length > 0) {
    blockingReasons.push(`Pending required approval(s): ${args.requiredApprovals.join(', ')}.`);
  }

  // Honest production eligibility policy (zero contradiction with PARTIAL accessibility / shim runtime!):
  if (args.axeCoreStatus !== undefined && args.axeCoreStatus !== 'EXECUTED') {
    conditions.push(
      `Automated axe-core audit is '${args.axeCoreStatus}'; unconditional production eligibility requires approved axe-core execution.`,
    );
  }
  if (args.runtimeKind && args.runtimeKind !== 'REACT_DOM') {
    conditions.push(
      `Rendered via '${args.runtimeKind}' (not upstream react-dom); valid for controlled fixture verification only.`,
    );
  }
  if (
    args.trustTier === 'CONTROLLED_TRUSTED_SPECIMEN' &&
    args.isProductionBaselineApproved !== true
  ) {
    conditions.push(
      'Executed under CONTROLLED_TRUSTED_SPECIMEN fixture tier without approved production baselines.',
    );
  }
  if (args.isProductionBaselineApproved === false) {
    conditions.push(
      'Baselines are trusted fixture baselines, not user-approved production baselines.',
    );
  }

  const allCoreGatesPassed = blockingReasons.length === 0;
  const productionReady =
    allCoreGatesPassed &&
    args.axeCoreStatus === 'EXECUTED' &&
    (!args.runtimeKind || args.runtimeKind === 'REACT_DOM') &&
    args.isProductionBaselineApproved !== false &&
    (args.trustTier !== 'CONTROLLED_TRUSTED_SPECIMEN' ||
      (args.record.artifactKind === 'VERIFICATION_SPECIMEN' &&
        args.isProductionBaselineApproved === true));

  const eligible = productionReady;
  let targetLifecycleState: PublicationEligibilityResult['targetLifecycleState'];
  if (eligible) {
    targetLifecycleState = 'ELIGIBLE_FOR_ADOPTION';
  } else if (args.record.licenseEvaluation.quarantineMatchedCandidateId) {
    targetLifecycleState = 'QUARANTINED';
  } else if (args.record.licenseEvaluation.disposition === 'BLOCKED') {
    targetLifecycleState = 'REJECTED';
  } else if (args.gates.some((g) => g.status === 'FAILED')) {
    targetLifecycleState = 'VERIFICATION_FAILED';
  } else if (
    args.gates.some(
      (g) => g.status === 'BLOCKED' || g.status === 'UNVERIFIED' || g.status === 'NOT_EXECUTED',
    )
  ) {
    targetLifecycleState = 'INCOMPLETE_EVIDENCE';
  } else {
    targetLifecycleState = 'APPROVAL_REQUIRED';
  }

  return deepFreeze({
    eligible,
    targetLifecycleState,
    passedChecks: [...new Set(passedChecks)],
    blockingReasons: [
      ...new Set([...blockingReasons, ...(!eligible && allCoreGatesPassed ? conditions : [])]),
    ],
    requiredApprovals: [...args.requiredApprovals],
    conditions: [...new Set(conditions)],
  }) as PublicationEligibilityResult;
}

/**
 * Executes the Phase 10.7 mandatory six-gate component verification pipeline, producing
 * a strict, revision-bound, immutable Contract 50 `ComponentVerificationReport`.
 *
 * Security & honesty invariants:
 * - Untrusted code NEVER runs without OS-level isolation (fails closed to BLOCKED).
 * - Missing browser / missing baseline / missing adapter NEVER converts into PASSED.
 * - `axe-core` absence is reported honestly (`NOT_INSTALLED`), never fabricated.
 */
export async function runComponentVerificationPipeline(
  options: RunComponentVerificationOptions,
): Promise<ComponentVerificationReport> {
  const { record, files } = options;
  const policyVersion = options.verificationPolicyVersion ?? VERIFICATION_POLICY_VERSION;
  const envFingerprint =
    options.environmentFingerprint ??
    sha256({
      node: typeof process !== 'undefined' ? process.version : 'unknown',
      platform: typeof process !== 'undefined' ? process.platform : 'unknown',
      trustTier: options.trustTier,
      policyVersion,
    });

  // Record-derived trust enforcement: callers CANNOT self-declare external IMPORTED_IMPLEMENTATION as trusted!
  const recordForcesUntrusted =
    record.artifactKind === 'IMPORTED_IMPLEMENTATION' ||
    record.licenseEvaluation.quarantineMatchedCandidateId !== undefined ||
    (record.artifactKind !== 'VERIFICATION_SPECIMEN' &&
      record.artifactKind !== 'RESEARCH_EXPERIMENT_FIXTURE');
  const effectiveIsUntrusted = Boolean(options.isUntrustedSource || recordForcesUntrusted);
  const effectiveTrustTier: ExecutionTrustTier = effectiveIsUntrusted
    ? 'UNTRUSTED_ISOLATED_REQUIRED'
    : options.trustTier;

  const trust = evaluateExecutionTrustBoundary({
    tier: effectiveTrustTier,
    isUntrustedSource: effectiveIsUntrusted,
    osIsolationAvailable: options.osIsolationAvailable ?? false,
    explicitlyAuthorized: options.explicitlyAuthorized ?? false,
  });

  const gates: VerificationGateResult[] = [];
  const unresolvedIssues: string[] = [];
  const requiredApprovals: string[] = [];

  // --------------------------------------------------------------------------
  // Gate 1: PH10.7-01 — BUILD
  // --------------------------------------------------------------------------
  if (!trust.allowed) {
    gates.push({
      gateId: 'BUILD',
      status: 'BLOCKED',
      method: 'trust-boundary-guard',
      toolExecuted: false,
      toolIdentity: 'execution-trust-boundary',
      entryParticipated: false,
      evidenceSummary: [],
      diagnostics: [],
      artifactRefs: [],
      remediationSuggestions: [
        'Execute untrusted component builds inside an isolated container/microVM.',
      ],
      limitations: ['Execution blocked before invoking compiler/bundler to preserve host safety.'],
      failureReason: trust.blockingReason,
    });
  } else if (!options.buildAdapter) {
    gates.push({
      gateId: 'BUILD',
      status: 'BLOCKED',
      method: 'no-build-adapter',
      toolExecuted: false,
      toolIdentity: 'unavailable',
      entryParticipated: false,
      evidenceSummary: [],
      diagnostics: [],
      artifactRefs: [],
      remediationSuggestions: ['Inject TypeScript/bundler build adapter.'],
      limitations: ['No build tool executed; cannot report PASSED.'],
      failureReason: 'Build adapter not provided.',
    });
  } else {
    const b = options.buildAdapter.runBuild({ entryFile: record.entryFile, files });
    const status = b.blockedReason
      ? 'BLOCKED'
      : b.executed && b.entryParticipated && b.exitCode === 0
        ? 'PASSED'
        : 'FAILED';
    gates.push({
      gateId: 'BUILD',
      status,
      method: 'controlled-isolated-compile-and-emit',
      toolExecuted: b.executed,
      toolIdentity: b.toolIdentity,
      ...(b.toolVersion ? { toolVersion: b.toolVersion } : {}),
      entryParticipated: b.entryParticipated,
      commandSummary: b.commandSummary,
      exitCode: b.exitCode,
      durationMs: b.durationMs,
      evidenceSummary: [
        `entryParticipated=${b.entryParticipated}, emittedFiles=${b.emittedFiles.length}, diagnostics=${b.diagnostics.filter((d) => d.severity === 'ERROR').length} error(s).`,
      ],
      diagnostics: b.diagnostics,
      artifactRefs: b.emittedFiles,
      remediationSuggestions:
        status === 'PASSED'
          ? []
          : ['Fix build/syntax/import diagnostics on the component entry point.'],
      limitations: [
        'Verifies isolated TypeScript/JSX compilation & emit without running third-party lifecycle scripts or full host bundler plugins.',
      ],
      ...(status !== 'PASSED'
        ? {
            failureReason:
              b.blockedReason ??
              (!b.entryParticipated
                ? 'Component entry file did not participate in build output.'
                : `Build exited with code ${b.exitCode}.`),
          }
        : {}),
    });
  }

  // --------------------------------------------------------------------------
  // Gate 2: PH10.7-02 — TYPE
  // --------------------------------------------------------------------------
  const isPureJsNoTs =
    /\.(?:js|jsx|mjs|cjs)$/i.test(record.entryFile) &&
    !files.some((f) => /\.(?:ts|tsx|d\.ts)$/i.test(f.relativePath));

  if (!trust.allowed) {
    gates.push({
      gateId: 'TYPE',
      status: 'BLOCKED',
      method: 'trust-boundary-guard',
      toolExecuted: false,
      toolIdentity: 'execution-trust-boundary',
      entryParticipated: false,
      evidenceSummary: [],
      diagnostics: [],
      artifactRefs: [],
      remediationSuggestions: ['Authorize isolated static checking for untrusted source.'],
      limitations: ['Type check blocked by execution trust boundary.'],
      failureReason: trust.blockingReason,
    });
  } else if (isPureJsNoTs) {
    gates.push({
      gateId: 'TYPE',
      status: 'NOT_APPLICABLE_WITH_JUSTIFICATION',
      method: 'js-no-typescript-contract',
      toolExecuted: false,
      toolIdentity: 'static-format-inspector',
      notApplicableJustification:
        'JavaScript-only source without TypeScript declarations; tsc TS contract checking is not applicable (static AST checks applied separately).',
      evidenceSummary: [
        `Entry file '${record.entryFile}' has no TypeScript source or .d.ts declarations.`,
      ],
      diagnostics: [],
      artifactRefs: [],
      remediationSuggestions: [
        'Add TypeScript or .d.ts declarations for full strict type verification.',
      ],
      limitations: ['Does not verify runtime prop types of untyped JavaScript.'],
    });
  } else if (!options.typeAdapter) {
    gates.push({
      gateId: 'TYPE',
      status: 'BLOCKED',
      method: 'no-type-adapter',
      toolExecuted: false,
      toolIdentity: 'unavailable',
      entryParticipated: false,
      evidenceSummary: [],
      diagnostics: [],
      artifactRefs: [],
      remediationSuggestions: ['Inject strict TypeScript Compiler API adapter.'],
      limitations: ['No type checker executed; cannot report PASSED.'],
      failureReason: 'Strict type adapter not provided.',
    });
  } else {
    const t = options.typeAdapter.runTypeCheck({
      entryFile: record.entryFile,
      files,
      positiveUsageFixture: options.positiveUsageFixture,
      negativeUsageFixture: options.negativeUsageFixture,
    });
    const hasBypass = t.bypassFlagsFound.length > 0;
    const negOk = options.negativeUsageFixture ? t.negativeFixtureCaughtError : true;
    const posOk = options.positiveUsageFixture ? t.positiveFixturePassed : true;
    const ok =
      !t.blockedReason &&
      t.executed &&
      t.entryParticipated &&
      t.exitCode === 0 &&
      !hasBypass &&
      posOk &&
      negOk;
    gates.push({
      gateId: 'TYPE',
      status: t.blockedReason ? 'BLOCKED' : ok ? 'PASSED' : 'FAILED',
      method: 'strict-typescript-compiler-api',
      toolExecuted: t.executed,
      toolIdentity: t.toolIdentity,
      ...(t.toolVersion ? { toolVersion: t.toolVersion } : {}),
      entryParticipated: t.entryParticipated,
      commandSummary: t.commandSummary,
      exitCode: t.exitCode,
      durationMs: t.durationMs,
      evidenceSummary: [
        `strict=true, noImplicitAny=true, noUncheckedIndexedAccess=true, bypasses=${t.bypassFlagsFound.length}, positiveFixture=${posOk}, negativeFixtureCaught=${negOk}.`,
      ],
      diagnostics: t.diagnostics,
      artifactRefs: [],
      remediationSuggestions: ok
        ? []
        : [
            ...(hasBypass
              ? [`Remove type-safety bypasses: ${t.bypassFlagsFound.join(', ')}.`]
              : []),
            ...(!negOk
              ? ['Fix overly permissive prop types that allowed invalid negative fixture.']
              : []),
            ...(t.exitCode !== 0 ? ['Resolve strict TypeScript compiler diagnostics.'] : []),
          ],
      limitations: [
        'Strict TypeScript checks semantic type conformance only; it never proves runtime behavior, rendering, or accessibility.',
      ],
      ...(!ok
        ? {
            failureReason:
              t.blockedReason ??
              (hasBypass
                ? `Forbidden type bypasses detected: ${t.bypassFlagsFound.join(', ')}.`
                : !posOk
                  ? 'Valid positive usage fixture failed strict typing.'
                  : !negOk
                    ? 'Invalid negative usage fixture unexpectedly compiled without error.'
                    : `Type check exited with code ${t.exitCode}.`),
          }
        : {}),
    });
  }

  // --------------------------------------------------------------------------
  // Gates 3, 4, 5: PH10.7-03 (RESPONSIVE), PH10.7-04 (ACCESSIBILITY), PH10.7-05 (VISUAL)
  // --------------------------------------------------------------------------
  const layerAFindings = evaluateLayerAStaticA11y(record);
  const screenshotSpecs = planScreenshotScenarios(record, {
    fixtureId: options.fixtureIdentity,
    variants: options.variants,
    states: options.states,
    includeDarkTheme: options.includeDarkTheme,
    includeRtl: options.includeRtl,
  });

  const viewports =
    options.viewports ??
    DEFAULT_RESPONSIVE_VIEWPORTS.map((v) => ({
      width: v.width,
      height: v.height,
      direction: 'ltr' as const,
    }));

  let screenshotArtifacts: ScreenshotArtifactRecord[] = [];
  let visualDiffs: VisualDiffResult[] = [];
  let visualCritique: VisualCritiqueItem[] = [];
  let responsiveMeasurements: ComponentVerificationReport['responsiveMeasurements'] = [];
  let accessibilityFindings: AccessibilityFinding[] = [...layerAFindings];
  let axeCoreStatus: ComponentVerificationReport['axeCoreStatus'] = 'NOT_INSTALLED';
  let axeVersion: string | undefined;
  let axeSummary: ComponentVerificationReport['axeSummary'];

  if (!trust.allowed || !options.browserAdapter) {
    const reason = !trust.allowed
      ? trust.blockingReason!
      : 'Browser runner adapter (Playwright/Chromium) is unavailable in this environment.';
    for (const gateId of ['RESPONSIVE', 'ACCESSIBILITY', 'VISUAL'] as const) {
      gates.push({
        gateId,
        status: 'BLOCKED',
        method: !trust.allowed ? 'trust-boundary-guard' : 'browser-unavailable',
        toolExecuted: false,
        toolIdentity: !trust.allowed ? 'execution-trust-boundary' : 'playwright-unavailable',
        evidenceSummary:
          gateId === 'ACCESSIBILITY'
            ? [
                `Layer A static checks recorded ${layerAFindings.length} finding(s); browser Layers B/C BLOCKED.`,
              ]
            : [],
        diagnostics: [],
        artifactRefs: [],
        remediationSuggestions: [
          'Provision authorized Playwright + Chromium runtime inside the controlled verification environment.',
        ],
        limitations: ['Skipped/unavailable browser never counts as PASSED.'],
        failureReason: reason,
      });
    }
    screenshotArtifacts = screenshotSpecs.map((spec) =>
      buildVerifiedScreenshotArtifact({ spec, errorMessage: reason }),
    );
  } else {
    const browserRes = await options.browserAdapter.runSpecimen({
      htmlContent: options.htmlContent,
      viewports,
      screenshotSpecs,
      interactionKind: options.interactionKind,
      expectReducedMotionSafe: options.zeroMotionRequired,
      designSystemTokens: options.designSystemTokens,
    });

    axeCoreStatus = browserRes.axeCoreStatus;
    axeVersion = browserRes.axeVersion;
    axeSummary = browserRes.axeSummary;
    responsiveMeasurements = browserRes.responsiveMeasurements;
    accessibilityFindings = [...layerAFindings, ...browserRes.accessibilityFindings];

    const browserEnvFingerprint = sha256({
      browserName: browserRes.browserName ?? 'unknown',
      browserVersion: browserRes.browserVersion ?? 'unknown',
      envFingerprint,
    });

    // Gate 3: RESPONSIVE
    const respFailed =
      !browserRes.executed ||
      Boolean(browserRes.blockedReason) ||
      browserRes.responsiveMeasurements.length === 0 ||
      browserRes.responsiveMeasurements.some((m) => !m.passed) ||
      browserRes.consoleErrors.length > 0;
    gates.push({
      gateId: 'RESPONSIVE',
      status: browserRes.blockedReason ? 'BLOCKED' : respFailed ? 'FAILED' : 'PASSED',
      method: 'playwright-chromium-geometry-and-overflow',
      toolExecuted: browserRes.executed,
      toolIdentity: browserRes.toolIdentity,
      ...(browserRes.toolVersion ? { toolVersion: browserRes.toolVersion } : {}),
      durationMs: browserRes.durationMs,
      evidenceSummary: [
        `Evaluated ${browserRes.responsiveMeasurements.length} viewport/container scenarios; failing=${browserRes.responsiveMeasurements.filter((m) => !m.passed).length}; consoleErrors=${browserRes.consoleErrors.length}.`,
      ],
      diagnostics: [
        ...browserRes.responsiveMeasurements
          .filter((m) => !m.passed)
          .map((m) => ({
            code: `RESP-FAIL-${m.viewportWidth}x${m.viewportHeight}-${m.direction.toUpperCase()}`,
            severity: 'ERROR' as const,
            message: m.issues.join('; '),
          })),
        ...browserRes.consoleErrors.map((err) => ({
          code: 'BROWSER-CONSOLE-ERROR',
          severity: 'ERROR' as const,
          message: err.slice(0, 400),
        })),
      ],
      artifactRefs: [],
      remediationSuggestions: respFailed
        ? [
            'Fix horizontal overflow, clipping, overlapping controls, or <24px interactive targets at flagged viewports.',
          ]
        : [],
      limitations: [
        'Viewport matrix tests reflow baselines only; 200% zoom and SC 1.4.12 text-spacing overrides require dedicated fixtures/manual review.',
      ],
      ...(respFailed
        ? {
            failureReason:
              browserRes.blockedReason ??
              (browserRes.consoleErrors.length > 0
                ? `Browser console errors detected: ${browserRes.consoleErrors[0]}`
                : 'One or more viewport/container geometry checks failed.'),
          }
        : {}),
    });

    // Gate 4: ACCESSIBILITY (Layers A + B + C; Layer D always flagged manual!)
    const a11yFails = accessibilityFindings.filter((f) => f.status === 'FAIL');
    const a11yStatus = browserRes.blockedReason
      ? 'BLOCKED'
      : a11yFails.length > 0
        ? 'FAILED'
        : 'PASSED';
    gates.push({
      gateId: 'ACCESSIBILITY',
      status: a11yStatus,
      method:
        axeCoreStatus === 'EXECUTED'
          ? 'layered-static+axe-core+keyboard-behavior'
          : 'layered-static+chromium-dom-aria-contrast+keyboard-behavior (axe-core NOT_INSTALLED)',
      toolExecuted: browserRes.executed,
      toolIdentity: browserRes.toolIdentity,
      ...(browserRes.toolVersion ? { toolVersion: browserRes.toolVersion } : {}),
      durationMs: browserRes.durationMs,
      evidenceSummary: [
        `Layer A/B/C findings=${accessibilityFindings.length}, failures=${a11yFails.length}, axeCoreStatus=${axeCoreStatus}, Layer D manual items=${DEFAULT_MANUAL_A11Y_CHECKS.length}.`,
      ],
      diagnostics: a11yFails.map((f) => ({
        code: f.ruleId,
        severity: 'ERROR' as const,
        message: f.message,
        ...(f.affectedSelector ? { file: f.affectedSelector } : {}),
      })),
      artifactRefs: [],
      remediationSuggestions:
        a11yFails.length > 0
          ? ['Fix every failing Layer A/B/C accessibility check and re-run browser verification.']
          : [
              'Complete Layer D manual assistive-technology verification before claiming broad WCAG conformance.',
            ],
      limitations: [
        axeCoreStatus === 'NOT_INSTALLED'
          ? '@axe-core/playwright is NOT installed in this workspace (MPL-2.0 devDependency approval pending); Chromium DOM/ARIA/contrast checks ran instead.'
          : 'Zero automated axe-core violations never proves full WCAG 2.2 AA conformance.',
        'Layer D human screen-reader, cognitive, and content-quality review remains required.',
      ],
      ...(a11yStatus !== 'PASSED'
        ? {
            failureReason:
              browserRes.blockedReason ??
              `${a11yFails.length} accessibility defect(s) detected: ${a11yFails.map((f) => f.ruleId).join(', ')}.`,
          }
        : {}),
    });

    // Gate 5: VISUAL (screenshot integrity + baseline comparison + computed-style critique)
    const captureByScenario = new Map(browserRes.captures.map((c) => [c.spec.scenarioId, c]));
    screenshotArtifacts = browserRes.captures.map((c) => {
      const safeName = `${options.screenshotArtifactPrefix ?? record.implementationId.toLowerCase()}/${c.spec.scenarioId}.png`;
      const art = buildVerifiedScreenshotArtifact({
        spec: c.spec,
        artifactPath: safeName,
        pngBuffer: c.pngBuffer,
        expectedRevisionId: record.revision.revisionId,
        expectedSourceHash: record.revision.contentDigest,
        browserName: browserRes.browserName,
        browserVersion: browserRes.browserVersion,
        isBlankOrDegenerate: c.isBlankOrDegenerate,
        assetAuthorized: true,
        errorMessage: c.errorMessage,
      });
      if (art.status === 'CAPTURED_VERIFIED' && c.pngBuffer && options.onWriteScreenshot) {
        options.onWriteScreenshot(safeName, c.pngBuffer);
      }
      return art;
    });

    visualDiffs = screenshotArtifacts.map((art) => {
      const cap = captureByScenario.get(art.spec.scenarioId);
      const baselineKey =
        options.approvedBaselines?.[art.spec.scenarioId] ??
        options.approvedBaselines?.[
          `${art.spec.variant}:${art.spec.interactionState}:${art.spec.theme}:${art.spec.viewportWidth}x${art.spec.viewportHeight}:${art.spec.direction}`
        ];
      const { result, diffPngBuffer } = evaluateVisualBaselineComparison({
        scenarioId: art.spec.scenarioId,
        candidateArtifact: art,
        candidatePng: cap?.pngBuffer,
        baseline: baselineKey,
        currentEnvironmentFingerprint: browserEnvFingerprint,
        comparator: options.pixelComparator,
        diffArtifactPath: `${options.screenshotArtifactPrefix ?? record.implementationId.toLowerCase()}/${art.spec.scenarioId}.diff.png`,
      });
      if (diffPngBuffer && result.diffArtifactPath && options.onWriteScreenshot) {
        options.onWriteScreenshot(result.diffArtifactPath, diffPngBuffer);
      }
      return result;
    });

    visualCritique = evaluateContextualVisualCritique({
      specimenKind: options.interactionKind,
      computedStyles: browserRes.computedStyles,
      responsiveMeasurements: browserRes.responsiveMeasurements,
      captures: browserRes.captures,
      expectedTokenFontFamily: options.expectedTokenFontFamily,
      zeroMotionRequired: options.zeroMotionRequired,
    });

    const invalidCaptures = screenshotArtifacts.filter((a) => a.status !== 'CAPTURED_VERIFIED');
    const failedComparisons = visualDiffs.filter(
      (d) =>
        d.baselineStatus === 'FAILED_COMPARISON' ||
        d.baselineStatus === 'ENVIRONMENT_INCOMPATIBLE' ||
        d.baselineStatus === 'STALE_BASELINE',
    );
    const missingBaselines = visualDiffs.filter(
      (d) => d.baselineStatus === 'MISSING_BASELINE' || d.baselineStatus === 'BASELINE_CANDIDATE',
    );

    const visualFail =
      Boolean(browserRes.blockedReason) ||
      invalidCaptures.length > 0 ||
      failedComparisons.length > 0 ||
      browserRes.failedNetworkRequests.length > 0 ||
      ((options.requireVisualBaselineMatch ?? true) && missingBaselines.length > 0);

    if (missingBaselines.length > 0 && !options.allowMissingBaselineAsCandidate) {
      requiredApprovals.push(
        `Approve initial visual baseline candidate(s) for ${missingBaselines.length} scenario(s) (first capture never auto-passes).`,
      );
    }

    const visualStatus = browserRes.blockedReason
      ? 'BLOCKED'
      : invalidCaptures.length > 0 ||
          failedComparisons.length > 0 ||
          browserRes.failedNetworkRequests.length > 0
        ? 'FAILED'
        : missingBaselines.length > 0 && (options.requireVisualBaselineMatch ?? true)
          ? 'UNVERIFIED'
          : 'PASSED';

    gates.push({
      gateId: 'VISUAL',
      status: visualStatus,
      method: options.pixelComparator
        ? 'playwright-png+pixelmatch-baseline+computed-style-critique'
        : 'playwright-png-integrity+exact-sha256+computed-style-critique',
      toolExecuted: browserRes.executed,
      toolIdentity: browserRes.toolIdentity,
      ...(browserRes.toolVersion ? { toolVersion: browserRes.toolVersion } : {}),
      durationMs: browserRes.durationMs,
      evidenceSummary: [
        `captured=${screenshotArtifacts.filter((a) => a.status === 'CAPTURED_VERIFIED').length}/${screenshotArtifacts.length}, baselineMatched=${visualDiffs.filter((d) => d.baselineStatus === 'VERIFIED_MATCH').length}, missingBaseline=${missingBaselines.length}, failedDiff=${failedComparisons.length}, critiqueItems=${visualCritique.length}.`,
      ],
      diagnostics: [
        ...invalidCaptures.map((c) => ({
          code: 'VISUAL-INVALID-CAPTURE',
          severity: 'ERROR' as const,
          message: c.errorMessage ?? `Capture status ${c.status}`,
        })),
        ...failedComparisons.map((d) => ({
          code: 'VISUAL-REGRESSION',
          severity: 'ERROR' as const,
          message: d.notes.join(' '),
        })),
        ...browserRes.failedNetworkRequests.map((req) => ({
          code: 'VISUAL-FAILED-NETWORK',
          severity: 'ERROR' as const,
          message: `Blocked or failed request during render: ${req}`,
        })),
      ],
      artifactRefs: screenshotArtifacts
        .map((a) => a.artifactPath)
        .filter((p): p is string => Boolean(p)),
      remediationSuggestions: visualFail
        ? [
            'Inspect screenshot/diff artifacts, fix visual regression or approve baseline candidate with explicit sign-off.',
          ]
        : [],
      limitations: [
        'Zero pixel difference does NOT prove aesthetic excellence; human art-direction review remains distinct.',
        'Initial baseline candidates require explicit approval before future regression comparison.',
      ],
      ...(visualStatus !== 'PASSED'
        ? {
            failureReason:
              browserRes.blockedReason ??
              (invalidCaptures.length > 0
                ? `${invalidCaptures.length} invalid or blank screenshot capture(s).`
                : failedComparisons.length > 0
                  ? `${failedComparisons.length} visual regression comparison failure(s).`
                  : browserRes.failedNetworkRequests.length > 0
                    ? `Unexpected/failed network requests: ${browserRes.failedNetworkRequests[0]}`
                    : `${missingBaselines.length} scenario(s) lack approved visual baselines.`),
          }
        : {}),
    });
  }

  // --------------------------------------------------------------------------
  // Gate 6: PH10.7-06 — DEPENDENCY
  // --------------------------------------------------------------------------
  const depValid = record.dependencyValidation.valid;
  gates.push({
    gateId: 'DEPENDENCY',
    status: depValid ? 'PASSED' : 'FAILED',
    method: 'source-aware-import-closure-lockfile-and-governance-check',
    toolExecuted: true,
    toolIdentity: '@uiforge/component-registry:dependency-validator',
    toolVersion: '1.0.0',
    evidenceSummary: [
      `entries=${record.dependencyValidation.entries.length}, zeroAdditional=${record.dependencyValidation.zeroAdditionalDependencies}, lockfileParity=${record.dependencyValidation.lockfileParity}, quarantined=${record.dependencyValidation.quarantinedPackages.length}, brokenLocal=${record.dependencyValidation.brokenLocalImports.length}.`,
    ],
    diagnostics: record.dependencyValidation.blockingReasons.map((msg) => ({
      code: 'DEP-GATE-BLOCKER',
      severity: 'ERROR' as const,
      message: msg.slice(0, 400),
    })),
    artifactRefs: [],
    remediationSuggestions: depValid
      ? []
      : ['Resolve missing, undeclared, incompatible, broken-local, or quarantined dependencies.'],
    limitations: [record.dependencyValidation.vulnerabilitySummary],
    ...(!depValid
      ? { failureReason: record.dependencyValidation.blockingReasons.join('; ').slice(0, 400) }
      : {}),
  });

  for (const g of gates) {
    if (g.status !== 'PASSED' && g.status !== 'NOT_APPLICABLE_WITH_JUSTIFICATION') {
      unresolvedIssues.push(`[${g.gateId}:${g.status}] ${g.failureReason ?? 'Unresolved gate.'}`);
    }
  }

  const publicationEligibility = evaluatePublicationEligibility({
    record,
    gates,
    requiredApprovals,
    axeCoreStatus,
    trustTier: effectiveTrustTier,
    runtimeKind: options.sourceRenderProvenance?.runtimeKind,
    isProductionBaselineApproved: options.isProductionBaselineApproved ?? false,
  });

  const buildGate = gates.find((g) => g.gateId === 'BUILD');
  const buildProofLevel: ComponentVerificationReport['buildProofLevel'] =
    buildGate?.status === 'PASSED'
      ? options.sourceRenderProvenance?.runtimeKind === 'REACT_DOM'
        ? 'FRAMEWORK_BUILD_PASSED'
        : options.sourceRenderProvenance?.runtimeKind === 'UIFORGE_COMPILED_JSX_DOM_SHIM'
          ? 'RUNTIME_MOUNT_PASSED'
          : 'SOURCE_EMIT_PASSED'
      : 'UNSUPPORTED_BUILD_ENVIRONMENT';

  const adoptionTier: ComponentVerificationReport['adoptionTier'] =
    record.licenseEvaluation.quarantineMatchedCandidateId || !trust.allowed
      ? 'BLOCKED'
      : publicationEligibility.eligible
        ? 'PRODUCTION_ELIGIBLE'
        : gates.every(
              (g) => g.status === 'PASSED' || g.status === 'NOT_APPLICABLE_WITH_JUSTIFICATION',
            ) && effectiveTrustTier === 'CONTROLLED_TRUSTED_SPECIMEN'
          ? 'TRUSTED_FIXTURE_VERIFIED'
          : gates.some((g) => g.status === 'FAILED' || g.status === 'BLOCKED')
            ? 'BLOCKED'
            : 'CONDITIONAL_ADOPTION';

  const hashPayload = {
    implementationId: record.implementationId,
    revisionId: record.revision.revisionId,
    sourceContentHash: record.revision.contentDigest,
    registrySnapshotHash: options.registrySnapshotHash,
    licensePolicyVersion: record.licenseEvaluation.policyVersion,
    dependencyFingerprint: record.dependencyValidation.dependencyFingerprint,
    designSystemFingerprint: options.designSystemFingerprint,
    verificationPolicyVersion: policyVersion,
    fixtureIdentity: options.fixtureIdentity,
    environmentFingerprint: envFingerprint,
    trustTier: effectiveTrustTier,
    axeCoreStatus,
    gates: gates.map((g) => ({ id: g.gateId, status: g.status, reason: g.failureReason ?? null })),
    eligible: publicationEligibility.eligible,
  };
  const reportHash = sha256(hashPayload);
  const verificationId = `VER-${reportHash.slice(0, 12).toUpperCase()}`;

  const report = ComponentVerificationReportSchema.parse({
    verificationId,
    reportHash,
    ...(record.canonicalComponentId ? { canonicalComponentId: record.canonicalComponentId } : {}),
    implementationId: record.implementationId,
    sourceId: record.sourceId,
    revisionId: record.revision.revisionId,
    sourceContentHash: record.revision.contentDigest,
    extractedMetadataRevision: record.revision.metadataRevision,
    registrySnapshotHash: options.registrySnapshotHash,
    licensePolicyVersion: record.licenseEvaluation.policyVersion,
    dependencyFingerprint: record.dependencyValidation.dependencyFingerprint,
    designSystemFingerprint: options.designSystemFingerprint,
    verificationPolicyVersion: policyVersion,
    fixtureIdentity: options.fixtureIdentity,
    environmentFingerprint: envFingerprint,
    trustTier: effectiveTrustTier,
    gateResults: gates,
    responsiveMeasurements,
    accessibilityFindings,
    axeCoreStatus,
    ...(axeVersion ? { axeVersion } : {}),
    ...(axeSummary ? { axeSummary } : {}),
    manualVerificationRequired: DEFAULT_MANUAL_A11Y_CHECKS,
    screenshotArtifacts,
    visualDiffs,
    visualCritique,
    attributionLedger: record.attributionLedger,
    requiredApprovals,
    unresolvedIssues,
    verificationScope: `Controlled verification of '${record.componentName}' (${record.artifactKind}) revision '${record.revision.revisionId}' under trust tier '${effectiveTrustTier}'.`,
    publicationEligibility,
    buildProofLevel,
    adoptionTier,
    ...(options.sourceRenderProvenance
      ? { sourceRenderProvenance: options.sourceRenderProvenance }
      : {}),
    ...(options.executedAt ? { executedAt: options.executedAt } : {}),
    limitations: [
      'Component-level specimen verification does NOT prove full host-application WCAG conformance or runtime integration.',
      'Zero automated violations and zero visual diff never certify legal compliance or aesthetic distinction.',
      ...(axeCoreStatus !== 'EXECUTED'
        ? [
            '@axe-core/playwright not executed (MPL-2.0 devDependency not installed); browser DOM/ARIA/contrast checks ran instead.',
          ]
        : []),
    ],
  });

  return deepFreeze(report) as ComponentVerificationReport;
}
