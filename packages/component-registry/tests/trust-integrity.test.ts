import * as path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_SANDBOX_LIMITS,
  ManagedComponentRegistry,
  REQUIRED_SANDBOX_SECURITY_FLAGS,
  buildHardenedDockerArgs,
  buildVerifiedScreenshotArtifact,
  compileAndMountReactDomHtml,
  computeCanonicalReportHash,
  computeSandboxSessionDigest,
  createBaselineApprovalRecord,
  createTypeScriptAstAdapter,
  createTypeScriptBuildAdapter,
  createTypeScriptStrictTypeAdapter,
  evaluateExecutionTrustBoundary,
  evaluateVisualBaselineComparison,
  getCanonicalComponentRegistry,
  ingestComponentImplementation,
  isDigestPinnedImage,
  isRecordVerifiedAndEligible,
  probeContainerSandbox,
  runComponentVerificationPipeline,
  runInContainerSandbox,
  runVerifiedSyntheticComponentInSandbox,
  validatePngBuffer,
  verifyBaselineApprovalRecord,
  verifySandboxSession,
  type BrowserVerificationAdapterPort,
  type CompilerBuildAdapterPort,
  type ComponentIngestionRecord,
  type ComponentVerificationReport,
  type SandboxExecutionEvidence,
  type StrictTypeCheckAdapterPort,
} from '../src/index.js';
import { sha256 } from '../src/shared/security.js';

const tsAst = createTypeScriptAstAdapter();
const requireSandbox = process.env['UIFORGE_REQUIRE_SANDBOX'] === '1';

const VALID_PNG = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c63f8cfc0f01f00050001ff89993d1d0000000049454e44ae426082',
  'hex',
);
const PINNED_DIGEST = `sha256:${'a'.repeat(64)}`;
const PINNED_IMAGE = `node@${PINNED_DIGEST}`;

function makeRecord(
  kind: 'IMPORTED_IMPLEMENTATION' | 'VERIFICATION_SPECIMEN',
  entryFile = 'Widget.tsx',
  code = `export function Widget() { return <button type="button">Go</button>; }`,
  pkgVersion = '1.0.0',
): {
  record: ComponentIngestionRecord;
  normFiles: Array<{
    relativePath: string;
    bytes: Buffer;
    sha256: string;
    byteSize: number;
    role: 'entry' | 'license';
  }>;
} {
  const files = [
    { relativePath: entryFile, content: code },
    ...(kind === 'IMPORTED_IMPLEMENTATION' ? [{ relativePath: 'LICENSE', content: 'MIT' }] : []),
  ];
  const record = ingestComponentImplementation({
    componentName: 'Widget',
    canonicalComponentId: 'CMP-INT-BUTTON',
    artifactKind: kind,
    sourceId: kind === 'IMPORTED_IMPLEMENTATION' ? 'SRC-EXT-TRUST' : 'SRC-OWN-TRUST',
    sourceType: 'LOCAL_DIRECTORY',
    sourceLocation: `synthetic/${kind.toLowerCase()}`,
    entryFile,
    framework: 'react',
    packageVersion: pkgVersion,
    isOwnedOriginal: kind === 'VERIFICATION_SPECIMEN',
    isExternalSource: kind === 'IMPORTED_IMPLEMENTATION',
    declaredSpdxExpression: kind === 'IMPORTED_IMPLEMENTATION' ? 'MIT' : 'Apache-2.0',
    consumptionMode: kind === 'IMPORTED_IMPLEMENTATION' ? 'SOURCE_COPY' : 'OWNED_ORIGINAL',
    copyrightNotices: ['Copyright UIForge Test'],
    files,
    astParser: tsAst,
  });
  const normFiles = record.files.map((f) => ({
    ...f,
    bytes: Buffer.from(f.relativePath === entryFile ? code : 'MIT', 'utf8'),
    role: (f.relativePath === entryFile ? 'entry' : 'license') as 'entry' | 'license',
  }));
  return { record, normFiles };
}

function mintSandboxEvidence(
  record: ComponentIngestionRecord,
  overrides: Partial<Omit<SandboxExecutionEvidence, 'sessionId' | 'sessionDigest'>> = {},
): SandboxExecutionEvidence {
  const base: Omit<SandboxExecutionEvidence, 'sessionId' | 'sessionDigest'> = {
    implementationId: record.implementationId,
    revisionId: record.revision.revisionId,
    sourceContentHash: record.revision.contentDigest,
    runtime: 'docker',
    image: PINNED_IMAGE,
    imageDigestPinned: true,
    imageDigest: PINNED_DIGEST,
    osType: 'linux',
    serverVersion: '27.5.1',
    securityFlags: [...REQUIRED_SANDBOX_SECURITY_FLAGS],
    stagesExecuted: ['BUILD', 'TYPE', 'BROWSER'],
    ...overrides,
  };
  const digest = computeSandboxSessionDigest(base);
  return {
    sessionId: `SBX-${digest.slice(0, 12).toUpperCase()}`,
    ...base,
    sessionDigest: digest,
  };
}

function mintCompleteSyntheticUnitReport(
  record: ComponentIngestionRecord,
  regHash: string,
  overrides: Partial<Omit<ComponentVerificationReport, 'verificationId' | 'reportHash'>> = {},
  options: { rehash?: boolean } = { rehash: true },
): ComponentVerificationReport {
  const dsFp = sha256({ ds: 'trust-integrity-unit' });
  const envFp = record.revision.environmentFingerprint;
  const browserEnvFp = sha256({
    browserName: 'chromium',
    browserVersion: 'unit-131',
    envFingerprint: envFp,
  });
  const spec = {
    scenarioId: 'SCN-TRUST01',
    componentId: record.componentName,
    implementationId: record.implementationId,
    revisionId: record.revision.revisionId,
    sourceContentHash: record.revision.contentDigest,
    fixtureId: 'trust-unit',
    variant: 'default',
    interactionState: 'default',
    theme: 'light' as const,
    viewportWidth: 320,
    viewportHeight: 240,
    deviceScaleFactor: 1,
    locale: 'en-US',
    direction: 'ltr' as const,
    timezone: 'UTC',
    reducedMotion: true,
    fontConfig: 'sys',
    propsSummary: {},
  };
  const art = buildVerifiedScreenshotArtifact({
    spec,
    pngBuffer: VALID_PNG,
    expectedRevisionId: record.revision.revisionId,
    expectedSourceHash: record.revision.contentDigest,
    browserName: 'chromium',
    browserVersion: 'unit-131',
  });
  // Explicitly marked synthetic unit-test policy fixture (NOT real human approval!).
  const approval = createBaselineApprovalRecord({
    approvalScope: 'PRODUCTION_APPROVAL',
    implementationId: record.implementationId,
    revisionId: record.revision.revisionId,
    sourceContentHash: record.revision.contentDigest,
    scenarioId: spec.scenarioId,
    artifactId: art.artifactId,
    artifactContentHash: art.contentHash!,
    environmentFingerprint: browserEnvFp,
    runtimeKind: 'REACT_DOM',
    runtimeVersion: '19.2.0',
    approverAuthority: 'test-only:synthetic-release-policy-fixture',
    approverKind: 'AUTHORIZED_RELEASE_POLICY',
    policyVersion: record.revision.verificationPolicyVersion,
    rationale: 'Synthetic release-policy test fixture ONLY (NOT user production sign-off).',
  });
  const basePayload: Omit<ComponentVerificationReport, 'verificationId' | 'reportHash'> = {
    $schema: 'https://schemas.uiforge.dev/v1/component-verification-report.json',
    contractVersion: '1.0.0',
    implementationId: record.implementationId,
    sourceId: record.sourceId,
    revisionId: record.revision.revisionId,
    sourceContentHash: record.revision.contentDigest,
    extractedMetadataRevision: record.revision.metadataRevision,
    registrySnapshotHash: regHash,
    licensePolicyVersion: record.licenseEvaluation.policyVersion,
    dependencyFingerprint: record.dependencyValidation.dependencyFingerprint,
    designSystemFingerprint: dsFp,
    verificationPolicyVersion: record.revision.verificationPolicyVersion,
    fixtureIdentity: 'trust-unit',
    environmentFingerprint: envFp,
    trustTier:
      record.artifactKind === 'IMPORTED_IMPLEMENTATION'
        ? 'UNTRUSTED_ISOLATED_REQUIRED'
        : 'CONTROLLED_TRUSTED_SPECIMEN',
    gateResults: (
      ['BUILD', 'TYPE', 'RESPONSIVE', 'ACCESSIBILITY', 'VISUAL', 'DEPENDENCY'] as const
    ).map((gateId) => ({
      gateId,
      status: 'PASSED' as const,
      method: 'trust-unit',
      toolExecuted: true,
      toolIdentity: 'trust-unit',
      ...(gateId === 'BUILD' || gateId === 'TYPE' ? { entryParticipated: true, exitCode: 0 } : {}),
      evidenceSummary: ['ok'],
      diagnostics: [],
      artifactRefs: [],
      remediationSuggestions: [],
      limitations: ['Synthetic unit test stub.'],
    })),
    responsiveMeasurements: [],
    accessibilityFindings: [],
    axeCoreStatus: 'EXECUTED',
    axeVersion: '4.14.1',
    manualVerificationRequired: [],
    screenshotArtifacts: [art],
    visualDiffs: [
      {
        scenarioId: spec.scenarioId,
        baselineStatus: 'VERIFIED_MATCH',
        baselineArtifactId: art.artifactId,
        baselineHash: art.contentHash!,
        candidateHash: art.contentHash!,
        widthPx: 1,
        heightPx: 1,
        mismatchedPixels: 0,
        totalPixels: 1,
        mismatchRatio: 0,
        passed: true,
        notes: ['Synthetic unit baseline match.'],
      },
    ],
    visualCritique: [],
    attributionLedger: record.attributionLedger,
    requiredApprovals: [],
    unresolvedIssues: [],
    verificationScope: 'Trust integrity adversarial unit verification.',
    publicationEligibility: {
      eligible: true,
      targetLifecycleState: 'ELIGIBLE_FOR_ADOPTION',
      passedChecks: ['all'],
      blockingReasons: [],
      requiredApprovals: [],
      conditions: [],
    },
    buildProofLevel: 'FRAMEWORK_BUILD_PASSED',
    adoptionTier: 'PRODUCTION_ELIGIBLE',
    sourceRenderProvenance: {
      sourceContentHash: record.revision.contentDigest,
      emittedJsHash: sha256({ js: record.revision.revisionId }),
      runtimeKind: 'REACT_DOM',
      mountedExport: record.componentName,
      propsJson: '{}',
      fixturePropsHash: sha256('{}'),
      phase09VarsHash: dsFp,
      designSystemHash: dsFp,
      reactVersion: '19.2.0',
      reactDomVersion: '19.2.0',
      buildTool: 'esbuild@0.28.2',
    },
    ...(record.artifactKind === 'IMPORTED_IMPLEMENTATION'
      ? { sandboxExecutionEvidence: mintSandboxEvidence(record) }
      : {}),
    baselineApprovals: [approval],
    limitations: [
      'Synthetic unit-test fixture ONLY; SHA-256 digests provide tamper-evidence, not cryptographic authentication.',
    ],
  };

  const merged = { ...basePayload, ...overrides };
  const hash = computeCanonicalReportHash(options.rehash === false ? basePayload : merged);
  return {
    verificationId: `VER-${hash.slice(0, 12).toUpperCase()}`,
    reportHash: hash,
    ...merged,
  };
}

describe('Phase 10 Targeted Trust-Integrity Hardening', () => {
  describe('Invariant 1 — Enforce actual sandbox execution', () => {
    it('rejects caller-supplied osIsolationAvailable=true without verified sandbox session and never invokes host adapters', async () => {
      const { record, normFiles } = makeRecord('IMPORTED_IMPLEMENTATION');
      const regHash = getCanonicalComponentRegistry().getSnapshot().registryHash;
      const buildSpy = vi.fn<CompilerBuildAdapterPort['runBuild']>();
      const typeSpy = vi.fn<StrictTypeCheckAdapterPort['runTypeCheck']>();
      const browserSpy = vi.fn<BrowserVerificationAdapterPort['runSpecimen']>();

      expect(
        evaluateExecutionTrustBoundary({
          tier: 'UNTRUSTED_ISOLATED_REQUIRED',
          isUntrustedSource: true,
          osIsolationAvailable: true,
          explicitlyAuthorized: true,
        }).allowed,
      ).toBe(false);

      const report = await runComponentVerificationPipeline({
        record,
        files: normFiles,
        registrySnapshotHash: regHash,
        designSystemFingerprint: sha256({ ds: '1' }),
        fixtureIdentity: 'host-bypass-attempt',
        htmlContent: '<html></html>',
        interactionKind: 'button',
        trustTier: 'UNTRUSTED_ISOLATED_REQUIRED',
        isUntrustedSource: true,
        osIsolationAvailable: true,
        explicitlyAuthorized: true,
        buildAdapter: { ...createTypeScriptBuildAdapter(), runBuild: buildSpy },
        typeAdapter: { ...createTypeScriptStrictTypeAdapter(), runTypeCheck: typeSpy },
        browserAdapter: { executionMode: 'HOST_CONTROLLED', runSpecimen: browserSpy },
      });

      expect(buildSpy).not.toHaveBeenCalled();
      expect(typeSpy).not.toHaveBeenCalled();
      expect(browserSpy).not.toHaveBeenCalled();
      expect(report.gateResults.find((g) => g.gateId === 'BUILD')?.status).toBe('BLOCKED');
      expect(report.gateResults.find((g) => g.gateId === 'TYPE')?.status).toBe('BLOCKED');
      expect(report.gateResults.find((g) => g.gateId === 'RESPONSIVE')?.status).toBe('BLOCKED');
      expect(report.adoptionTier).toBe('BLOCKED');
      expect(report.publicationEligibility.eligible).toBe(false);
    });

    it('blocks ordinary host adapters and mixed isolated/host adapters even with a valid revision-bound session', async () => {
      const { record, normFiles } = makeRecord('IMPORTED_IMPLEMENTATION');
      const regHash = getCanonicalComponentRegistry().getSnapshot().registryHash;
      const session = mintSandboxEvidence(record);
      const buildSpy = vi.fn<CompilerBuildAdapterPort['runBuild']>();
      const browserSpy = vi.fn<BrowserVerificationAdapterPort['runSpecimen']>();

      // Valid session + ordinary HOST_CONTROLLED adapter (even spoofing sandboxSessionId!) MUST be blocked!
      const hostRes = await runComponentVerificationPipeline({
        record,
        files: normFiles,
        registrySnapshotHash: regHash,
        designSystemFingerprint: sha256({ ds: '1' }),
        fixtureIdentity: 'host-adapter-blocked',
        htmlContent: '<html></html>',
        interactionKind: 'button',
        trustTier: 'UNTRUSTED_ISOLATED_REQUIRED',
        explicitlyAuthorized: true,
        sandboxSession: session,
        buildAdapter: {
          executionMode: 'OS_CONTAINER_ISOLATED',
          sandboxSessionId: session.sessionId,
          runBuild: buildSpy,
        },
        browserAdapter: {
          executionMode: 'HOST_CONTROLLED',
          sandboxSessionId: session.sessionId,
          runSpecimen: browserSpy,
        },
      });
      expect(buildSpy).not.toHaveBeenCalled();
      expect(browserSpy).not.toHaveBeenCalled();
      expect(hostRes.gateResults.find((g) => g.gateId === 'BUILD')?.status).toBe('BLOCKED');
      expect(hostRes.gateResults.find((g) => g.gateId === 'RESPONSIVE')?.status).toBe('BLOCKED');

      // Omitted executionMode defaults to HOST_CONTROLLED and MUST be blocked!
      const omittedMode = evaluateExecutionTrustBoundary({
        tier: 'UNTRUSTED_ISOLATED_REQUIRED',
        isUntrustedSource: true,
        explicitlyAuthorized: true,
        sandboxSession: session,
        expectedImplementationId: record.implementationId,
        expectedRevisionId: record.revision.revisionId,
        expectedSourceContentHash: record.revision.contentDigest,
        adapterBindings: [{ stage: 'BUILD' }],
      });
      expect(omittedMode.allowed).toBe(false);

      // Host React DOM bundler explicitly rejects untrusted source flag!
      await expect(
        compileAndMountReactDomHtml({
          title: 'Untrusted',
          entryFile: 'Widget.tsx',
          exportName: 'Widget',
          props: {},
          files: normFiles,
          sourceContentHash: record.revision.contentDigest,
          isUntrustedSource: true,
        }),
      ).rejects.toThrow(/untrusted/i);
    });

    it('rejects foreign, stale, unpinned, missing-flag, missing-stage, and tampered sandbox sessions', () => {
      const { record } = makeRecord('IMPORTED_IMPLEMENTATION');
      const { record: other } = makeRecord(
        'IMPORTED_IMPLEMENTATION',
        'Widget.tsx',
        'export const Widget = () => <button>Other</button>;',
        '2.0.0',
      );
      const valid = mintSandboxEvidence(record);

      expect(
        verifySandboxSession(valid, {
          implementationId: record.implementationId,
          revisionId: record.revision.revisionId,
          sourceContentHash: record.revision.contentDigest,
          requiredStages: ['BUILD', 'TYPE', 'BROWSER'],
        }).valid,
      ).toBe(true);

      // Foreign revision / stale content hash
      expect(
        verifySandboxSession(valid, {
          implementationId: record.implementationId,
          revisionId: other.revision.revisionId,
          sourceContentHash: other.revision.contentDigest,
        }).valid,
      ).toBe(false);

      // Mutable unpinned tag rejected when digest pinning required
      const unpinned = mintSandboxEvidence(record, {
        image: 'node:24-alpine',
        imageDigestPinned: false,
        imageDigest: undefined,
      });
      expect(
        verifySandboxSession(unpinned, {
          implementationId: record.implementationId,
          requireDigestPinnedImage: true,
        }).valid,
      ).toBe(false);

      // Missing hardening flag (--network=none)
      const noNetFlag = mintSandboxEvidence(record, {
        securityFlags: REQUIRED_SANDBOX_SECURITY_FLAGS.filter((f) => f !== '--network=none'),
      });
      expect(verifySandboxSession(noNetFlag).valid).toBe(false);

      // Missing required stage
      const buildOnly = mintSandboxEvidence(record, { stagesExecuted: ['BUILD'] });
      expect(verifySandboxSession(buildOnly, { requiredStages: ['BUILD', 'BROWSER'] }).valid).toBe(
        false,
      );

      // Tampered digest / sessionId
      expect(verifySandboxSession({ ...valid, serverVersion: 'evil' }).valid).toBe(false);
      expect(verifySandboxSession({ ...valid, sessionId: 'SBX-000000000000' }).valid).toBe(false);
    });

    it('enforces image digest pinning, ulimits, and safeEnv NUL rejection in sandbox runner', () => {
      expect(isDigestPinnedImage(PINNED_IMAGE)).toBe(true);
      expect(isDigestPinnedImage('node:24-alpine')).toBe(false);

      expect(() =>
        buildHardenedDockerArgs({
          containerName: 'uiforge-pin-check',
          image: 'node:24-alpine',
          requireDigestPin: true,
          sourceDir: process.cwd(),
          outDir: process.cwd(),
          command: ['node', '-v'],
          limits: DEFAULT_SANDBOX_LIMITS,
        }),
      ).toThrow(/digest-pinned/i);

      const args = buildHardenedDockerArgs({
        containerName: 'uiforge-pin-check',
        image: PINNED_IMAGE,
        requireDigestPin: true,
        sourceDir: path.resolve(process.cwd(), 'packages/component-registry/fixtures'),
        outDir: path.resolve(process.cwd(), '.uiforge'),
        command: ['node', '-v'],
        limits: DEFAULT_SANDBOX_LIMITS,
      });
      expect(args.some((a) => a.startsWith('--ulimit=nofile='))).toBe(true);
      expect(args.some((a) => a.startsWith('--ulimit=fsize='))).toBe(true);

      expect(() =>
        buildHardenedDockerArgs({
          containerName: 'uiforge-nul-check',
          image: PINNED_IMAGE,
          sourceDir: process.cwd(),
          outDir: process.cwd(),
          command: ['node', '-v'],
          safeEnv: { SAFE_VAL: 'ok\0bad' },
          limits: DEFAULT_SANDBOX_LIMITS,
        }),
      ).toThrow(/invalid env/i);

      const unpinnedRun = runInContainerSandbox({
        image: 'node:24-alpine',
        requireDigestPin: true,
        sourceDir: process.cwd(),
        command: ['node', '-v'],
      });
      expect(unpinnedRun.blocked).toBe(true);
      expect(unpinnedRun.executed).toBe(false);
    });

    it('runs an authorized isolated synthetic component inside hardened Linux Docker when available, and fails closed otherwise', () => {
      const { record } = makeRecord(
        'VERIFICATION_SPECIMEN',
        'Synth.js',
        `exports.Synth = (p) => '<button>' + p.label + '</button>';`,
      );
      const probe = probeContainerSandbox();
      const image = process.env['UIFORGE_SANDBOX_IMAGE'] ?? 'node:24-alpine';
      const pinned = isDigestPinnedImage(image);
      if (requireSandbox) {
        expect(probe.available).toBe(true);
        expect(pinned).toBe(true);
      }
      const outcome = runVerifiedSyntheticComponentInSandbox({
        implementationId: record.implementationId,
        revisionId: record.revision.revisionId,
        sourceContentHash: record.revision.contentDigest,
        entryFileName: 'Synth.js',
        moduleSource: `exports.Synth = (p) => '<button>' + String(p.label) + '</button>';`,
        exportName: 'Synth',
        props: { label: 'Isolated' },
        image,
        requireDigestPin: pinned,
      });
      if (probe.available) {
        console.info(
          `[UIFORGE_SANDBOX_COMPONENT] ${JSON.stringify({ executed: outcome.executed, passed: outcome.passed, uid: outcome.uid, imageDigestPinned: outcome.session?.imageDigestPinned })}`,
        );
        expect(outcome.executed).toBe(true);
        expect(outcome.passed).toBe(true);
        expect(outcome.uid).toBe('65534');
        expect(outcome.stdout).toContain('<button>Isolated</button>');
        expect(
          verifySandboxSession(outcome.session, { requireDigestPinnedImage: pinned }).valid,
        ).toBe(true);
      } else {
        expect(outcome.executed).toBe(false);
        expect(outcome.passed).toBe(false);
      }
    }, 60_000);
  });

  describe('Invariant 2 — Require authentic production baseline approval', () => {
    it('rejects bare approved=true booleans and separates SIMULATED_FIXTURE_APPROVAL from PRODUCTION_APPROVAL', () => {
      const { record } = makeRecord('VERIFICATION_SPECIMEN');
      const pngHash = validatePngBuffer(VALID_PNG).sha256!;
      const envFp = sha256({ env: 'chromium-131' });
      const spec = {
        scenarioId: 'SCN-APR01',
        componentId: record.componentName,
        implementationId: record.implementationId,
        revisionId: record.revision.revisionId,
        sourceContentHash: record.revision.contentDigest,
        fixtureId: 'apr',
        variant: 'default',
        interactionState: 'default',
        theme: 'light' as const,
        viewportWidth: 320,
        viewportHeight: 240,
        deviceScaleFactor: 1,
        locale: 'en-US',
        direction: 'ltr' as const,
        timezone: 'UTC',
        reducedMotion: true,
        fontConfig: 'sys',
        propsSummary: {},
      };
      const art = buildVerifiedScreenshotArtifact({
        spec,
        pngBuffer: VALID_PNG,
        expectedRevisionId: record.revision.revisionId,
        expectedSourceHash: record.revision.contentDigest,
      });

      // Bare boolean approved=true MUST fail!
      const boolOnly = evaluateVisualBaselineComparison({
        scenarioId: spec.scenarioId,
        candidateArtifact: art,
        candidatePng: VALID_PNG,
        baseline: {
          artifactId: art.artifactId,
          revisionId: record.revision.revisionId,
          environmentFingerprint: envFp,
          pngBuffer: VALID_PNG,
          approved: true,
        },
        currentEnvironmentFingerprint: envFp,
      });
      expect(boolOnly.result.passed).toBe(false);
      expect(boolOnly.result.baselineStatus).toBe('BASELINE_CANDIDATE');

      // TEST_HARNESS_SIMULATION cannot mint PRODUCTION_APPROVAL!
      expect(() =>
        createBaselineApprovalRecord({
          approvalScope: 'PRODUCTION_APPROVAL',
          implementationId: record.implementationId,
          revisionId: record.revision.revisionId,
          sourceContentHash: record.revision.contentDigest,
          scenarioId: spec.scenarioId,
          artifactId: art.artifactId,
          artifactContentHash: pngHash,
          environmentFingerprint: envFp,
          runtimeKind: 'REACT_DOM',
          runtimeVersion: '19.2.0',
          approverAuthority: 'vitest:bad-sim',
          approverKind: 'TEST_HARNESS_SIMULATION',
          policyVersion: record.revision.verificationPolicyVersion,
          rationale: 'Attempting to escalate simulated harness approval to production.',
        }),
      ).toThrow(/unauthorized|cannot issue/i);

      // SIMULATED_FIXTURE_APPROVAL passes comparison, but is rejected when PRODUCTION_APPROVAL required!
      const sim = createBaselineApprovalRecord({
        approvalScope: 'SIMULATED_FIXTURE_APPROVAL',
        implementationId: record.implementationId,
        revisionId: record.revision.revisionId,
        sourceContentHash: record.revision.contentDigest,
        scenarioId: spec.scenarioId,
        artifactId: art.artifactId,
        artifactContentHash: pngHash,
        environmentFingerprint: envFp,
        runtimeKind: 'REACT_DOM',
        runtimeVersion: '19.2.0',
        approverAuthority: 'vitest:fixture-harness',
        approverKind: 'TEST_HARNESS_SIMULATION',
        policyVersion: record.revision.verificationPolicyVersion,
        rationale: 'Simulated fixture baseline check.',
      });
      const simCmp = evaluateVisualBaselineComparison({
        scenarioId: spec.scenarioId,
        candidateArtifact: art,
        candidatePng: VALID_PNG,
        baseline: {
          artifactId: art.artifactId,
          revisionId: record.revision.revisionId,
          environmentFingerprint: envFp,
          pngBuffer: VALID_PNG,
          approval: sim,
        },
        currentEnvironmentFingerprint: envFp,
        expectedRuntimeKind: 'REACT_DOM',
        expectedRuntimeVersion: '19.2.0',
        expectedPolicyVersion: record.revision.verificationPolicyVersion,
      });
      expect(simCmp.result.passed).toBe(true);
      expect(verifyBaselineApprovalRecord(sim, { requireProductionScope: true }).valid).toBe(false);

      // Reject wrong revision, source hash, artifact hash, scenario, env, runtime, policy, and tampered digest!
      const baseExpected = {
        implementationId: record.implementationId,
        revisionId: record.revision.revisionId,
        sourceContentHash: record.revision.contentDigest,
        scenarioId: spec.scenarioId,
        artifactId: art.artifactId,
        artifactContentHash: pngHash,
        environmentFingerprint: envFp,
        runtimeKind: 'REACT_DOM' as const,
        runtimeVersion: '19.2.0',
        policyVersion: record.revision.verificationPolicyVersion,
      };
      expect(
        verifyBaselineApprovalRecord(sim, { ...baseExpected, revisionId: 'REV-FFFFFFFFFFFF' })
          .valid,
      ).toBe(false);
      expect(
        verifyBaselineApprovalRecord(sim, { ...baseExpected, sourceContentHash: 'f'.repeat(64) })
          .valid,
      ).toBe(false);
      expect(
        verifyBaselineApprovalRecord(sim, { ...baseExpected, artifactContentHash: 'f'.repeat(64) })
          .valid,
      ).toBe(false);
      expect(
        verifyBaselineApprovalRecord(sim, { ...baseExpected, scenarioId: 'SCN-OTHER' }).valid,
      ).toBe(false);
      expect(
        verifyBaselineApprovalRecord(sim, {
          ...baseExpected,
          environmentFingerprint: 'f'.repeat(64),
        }).valid,
      ).toBe(false);
      expect(
        verifyBaselineApprovalRecord(sim, { ...baseExpected, runtimeKind: 'STATIC_HTML_FIXTURE' })
          .valid,
      ).toBe(false);
      expect(
        verifyBaselineApprovalRecord(sim, { ...baseExpected, runtimeVersion: '18.3.1' }).valid,
      ).toBe(false);
      expect(
        verifyBaselineApprovalRecord(sim, { ...baseExpected, policyVersion: 'old-v0' }).valid,
      ).toBe(false);
      const tamperedApproval = verifyBaselineApprovalRecord(
        { ...sim, rationale: 'tampered text' },
        baseExpected,
      );
      expect(tamperedApproval.valid).toBe(false);
      expect(tamperedApproval.reasons.some((r) => /approvalDigest/i.test(r))).toBe(true);
    });
  });

  describe('Invariant 3 — Strengthen publication evidence integrity', () => {
    it('rejects duplicate gates, unjustified N/A escape, missing provenance, forged eligibility, modified gates, stale reports, and inconsistent rehashed payloads', () => {
      const { record } = makeRecord('VERIFICATION_SPECIMEN');
      const regHash = getCanonicalComponentRegistry().getSnapshot().registryHash;
      const policies = {
        licensePolicyVersion: record.licenseEvaluation.policyVersion,
        verificationPolicyVersion: record.revision.verificationPolicyVersion,
        registrySnapshotHash: regHash,
      };

      // Valid baseline synthetic unit report passes
      const good = mintCompleteSyntheticUnitReport(record, regHash);
      expect(isRecordVerifiedAndEligible(record, good, policies).eligible).toBe(true);
      expect(
        good.limitations.some((l) => /tamper-evidence/i.test(l) && /not cryptographic/i.test(l)),
      ).toBe(true);

      // 1. Duplicate gate (6 entries, duplicate BUILD, omitted VISUAL) even when rehashed!
      const dupGates = good.gateResults.map((g) =>
        g.gateId === 'VISUAL' ? { ...g, gateId: 'BUILD' as const } : g,
      );
      const dupRes = isRecordVerifiedAndEligible(
        record,
        mintCompleteSyntheticUnitReport(record, regHash, { gateResults: dupGates }),
        policies,
      );
      expect(dupRes.blockers.some((b) => /VISUAL.*omitted/i.test(b))).toBe(true);
      expect(dupRes.blockers.some((b) => /BUILD.*duplicated/i.test(b))).toBe(true);

      // 2. Unjustified NOT_APPLICABLE escape on RESPONSIVE & on TSX TYPE
      const naResp = good.gateResults.map((g) =>
        g.gateId === 'RESPONSIVE'
          ? {
              ...g,
              status: 'NOT_APPLICABLE_WITH_JUSTIFICATION' as const,
              toolExecuted: false,
              notApplicableJustification: 'Trying to skip responsive checks with a long string.',
            }
          : g,
      );
      expect(
        isRecordVerifiedAndEligible(
          record,
          mintCompleteSyntheticUnitReport(record, regHash, { gateResults: naResp }),
          policies,
        ).eligible,
      ).toBe(false);

      const naTsxType = good.gateResults.map((g) =>
        g.gateId === 'TYPE'
          ? {
              ...g,
              status: 'NOT_APPLICABLE_WITH_JUSTIFICATION' as const,
              toolExecuted: false,
              notApplicableJustification: 'Trying to skip TypeScript checks on a TSX component.',
            }
          : g,
      );
      expect(
        isRecordVerifiedAndEligible(
          record,
          mintCompleteSyntheticUnitReport(record, regHash, { gateResults: naTsxType }),
          policies,
        ).eligible,
      ).toBe(false);

      // 3. Removed sourceRenderProvenance (rehashed!) rejected!
      expect(
        isRecordVerifiedAndEligible(
          record,
          mintCompleteSyntheticUnitReport(record, regHash, { sourceRenderProvenance: undefined }),
          policies,
        ).eligible,
      ).toBe(false);

      // 4. Modified gate result keeping OLD reportHash & VER-ID rejected!
      const failedBuildGates = good.gateResults.map((g) =>
        g.gateId === 'BUILD' ? { ...g, status: 'FAILED' as const, failureReason: 'boom' } : g,
      );
      expect(
        isRecordVerifiedAndEligible(
          record,
          mintCompleteSyntheticUnitReport(
            record,
            regHash,
            { gateResults: failedBuildGates },
            { rehash: false },
          ),
          policies,
        ).blockers.some((b) => /Canonical reportHash mismatch/i.test(b)),
      ).toBe(true);

      // 5. Inconsistent REHASHED payload: FAILED BUILD gate while claiming eligible: true!
      expect(
        isRecordVerifiedAndEligible(
          record,
          mintCompleteSyntheticUnitReport(
            record,
            regHash,
            { gateResults: failedBuildGates },
            { rehash: true },
          ),
          policies,
        ).blockers.some((b) => /recomputed eligibility/i.test(b)),
      ).toBe(true);

      // 6. Forged eligible: true with SIMULATED_FIXTURE_APPROVAL even when rehashed!
      const simApproval = createBaselineApprovalRecord({
        approvalScope: 'SIMULATED_FIXTURE_APPROVAL',
        implementationId: record.implementationId,
        revisionId: record.revision.revisionId,
        sourceContentHash: record.revision.contentDigest,
        scenarioId: good.screenshotArtifacts[0]!.spec.scenarioId,
        artifactId: good.screenshotArtifacts[0]!.artifactId,
        artifactContentHash: good.screenshotArtifacts[0]!.contentHash!,
        environmentFingerprint: good.baselineApprovals![0]!.environmentFingerprint,
        runtimeKind: 'REACT_DOM',
        runtimeVersion: '19.2.0',
        approverAuthority: 'vitest:sim-only',
        approverKind: 'TEST_HARNESS_SIMULATION',
        policyVersion: record.revision.verificationPolicyVersion,
        rationale: 'Simulated fixture approval cannot be promoted to eligible:true.',
      });
      expect(
        isRecordVerifiedAndEligible(
          record,
          mintCompleteSyntheticUnitReport(
            record,
            regHash,
            { baselineApprovals: [simApproval] },
            { rehash: true },
          ),
          policies,
        ).eligible,
      ).toBe(false);

      // 7. IMPORTED_IMPLEMENTATION missing sandboxExecutionEvidence (even rehashed!) rejected!
      const { record: extRec } = makeRecord('IMPORTED_IMPLEMENTATION');
      const extNoSbx = mintCompleteSyntheticUnitReport(extRec, regHash, {
        sandboxExecutionEvidence: undefined,
      });
      expect(
        isRecordVerifiedAndEligible(extRec, extNoSbx, {
          licensePolicyVersion: extRec.licenseEvaluation.policyVersion,
          verificationPolicyVersion: extRec.revision.verificationPolicyVersion,
          registrySnapshotHash: regHash,
        }).eligible,
      ).toBe(false);

      // 8. Stale extractedMetadataRevision / sourceId / verificationPolicyVersion rejected!
      expect(
        isRecordVerifiedAndEligible(
          record,
          mintCompleteSyntheticUnitReport(record, regHash, {
            extractedMetadataRevision: 'stale-meta',
          }),
          policies,
        ).eligible,
      ).toBe(false);
      expect(
        isRecordVerifiedAndEligible(
          record,
          mintCompleteSyntheticUnitReport(record, regHash, { verificationPolicyVersion: 'old-v0' }),
          policies,
        ).eligible,
      ).toBe(false);

      // 9. ManagedComponentRegistry.rollbackToRevision() recomputes eligibility (never trusts stored boolean!)
      const mgr = new ManagedComponentRegistry(getCanonicalComponentRegistry());
      mgr.registerIngestion(record);
      const tampered = mintCompleteSyntheticUnitReport(
        record,
        regHash,
        { gateResults: failedBuildGates },
        { rehash: true },
      );
      mgr.publishVerification(record.implementationId, tampered);
      const rb = mgr.rollbackToRevision(record.implementationId, record.revision.revisionId);
      expect(rb.rolledBack).toBe(true);
      expect(mgr.getImplementation(record.implementationId)?.current.eligibleForAdoption).toBe(
        false,
      );
    });
  });
});
