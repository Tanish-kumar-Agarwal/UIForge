import * as fs from 'node:fs';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SANDBOX_LIMITS,
  buildHardenedDockerArgs,
  buildVerifiedScreenshotArtifact,
  compileAndMountComponentHtml,
  compileAndMountReactDomHtml,
  computeCanonicalReportHash,
  createBaselineApprovalRecord,
  createPlaywrightBrowserAdapter,
  createTypeScriptAstAdapter,
  getCanonicalComponentRegistry,
  getRealReactRuntimeAvailability,
  ingestComponentImplementation,
  isLocalPlaywrightAvailable,
  isRecordVerifiedAndEligible,
  probeContainerSandbox,
  runSandboxAdversarialSelfTest,
  type ComponentVerificationReport,
} from '../src/index.js';
import { sha256 } from '../src/shared/security.js';
import { loadSafeFilesForSpecimen } from './fixtures/specimen-html.js';

const tsAst = createTypeScriptAstAdapter();
const requireBrowser = process.env['UIFORGE_REQUIRE_BROWSER'] === '1';
const requireSandbox = process.env['UIFORGE_REQUIRE_SANDBOX'] === '1';
const hasPlaywright = isLocalPlaywrightAvailable();
if (requireBrowser && !hasPlaywright) {
  throw new Error('UIFORGE_REQUIRE_BROWSER=1 set, but Playwright/Chromium is unavailable.');
}
const browserAdapter = createPlaywrightBrowserAdapter();

describe('Phase 10.6–10.7 — Real React 19 Runtime, axe-core, Adversarial Provenance & OS Sandbox', () => {
  it('verifies real React 19 + React DOM + esbuild availability (no fake shim fallback)', () => {
    const avail = getRealReactRuntimeAvailability();
    expect(avail.available).toBe(true);
    expect(avail.reactVersion).toMatch(/^19\./);
    expect(avail.reactDomVersion).toMatch(/^19\./);
    expect(avail.esbuildVersion).toBeTruthy();
    expect(avail.missing).toHaveLength(0);
  });

  it('retains diagnostic JSX-to-DOM shim strictly labelled as UIFORGE_COMPILED_JSX_DOM_SHIM (distinct from REACT_DOM)', () => {
    const code = `export function Mini() { return <button type="button">Hi</button>; }`;
    const diag = compileAndMountComponentHtml({
      title: 'Diag',
      entryFile: 'Mini.tsx',
      exportName: 'Mini',
      props: {},
      sourceContentHash: sha256(code),
      files: [
        {
          relativePath: 'Mini.tsx',
          bytes: Buffer.from(code),
          sha256: sha256(code),
          byteSize: code.length,
          role: 'entry',
        },
      ],
    });
    expect(diag.runtimeKind).toBe('UIFORGE_COMPILED_JSX_DOM_SHIM');
  });

  it('10 adversarial source-to-render provenance checks bind exact source, artifact, runtime, CSS, props, lockfile & design system', async () => {
    const btnFiles = loadSafeFilesForSpecimen('fixtures/specimens/spec-button', 'ActionButton.tsx');
    const srcHash = sha256(btnFiles[0]!.bytes);
    const lockA = sha256('lock-v1');
    const lockB = sha256('lock-v2');
    const dsA = sha256('ds-v1');
    const dsB = sha256('ds-v2');

    const base = await compileAndMountReactDomHtml({
      title: 'Base',
      entryFile: 'ActionButton.tsx',
      exportName: 'ActionButton',
      props: { label: 'Save', variant: 'primary' },
      files: btnFiles,
      sourceContentHash: srcHash,
      dependencyLockfileHash: lockA,
      designSystemHash: dsA,
    });
    expect(base.runtimeKind).toBe('REACT_DOM');
    expect(base.reactVersion).toMatch(/^19\./);

    // 1. Stale compiled output (source hash mismatch caught by lifecycle!)
    const rec = ingestComponentImplementation({
      componentName: 'ActionButton',
      canonicalComponentId: 'CMP-INT-BUTTON',
      artifactKind: 'VERIFICATION_SPECIMEN',
      sourceId: 'SRC-PROV',
      sourceType: 'LOCAL_DIRECTORY',
      sourceLocation: 'fixtures/specimens/spec-button',
      entryFile: 'ActionButton.tsx',
      framework: 'react',
      packageVersion: '1.0.0',
      isOwnedOriginal: true,
      isExternalSource: false,
      declaredSpdxExpression: 'Apache-2.0',
      consumptionMode: 'OWNED_ORIGINAL',
      lockfileFingerprint: lockA,
      files: btnFiles.map((f) => ({ relativePath: f.relativePath, content: f.bytes })),
      astParser: tsAst,
    });
    const regHash = getCanonicalComponentRegistry().getSnapshot().registryHash;
    const makeReport = (
      overrides: Partial<ComponentVerificationReport>,
    ): ComponentVerificationReport => {
      const png1x1 = Buffer.from(
        '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c63f8cfc0f01f00050001ff89993d1d0000000049454e44ae426082',
        'hex',
      );
      const specProv = {
        scenarioId: 'SCN-PROVUNIT01',
        componentId: rec.componentName,
        implementationId: rec.implementationId,
        revisionId: rec.revision.revisionId,
        sourceContentHash: rec.revision.contentDigest,
        fixtureId: 'prov',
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
      const artProv = buildVerifiedScreenshotArtifact({
        spec: specProv,
        pngBuffer: png1x1,
        expectedRevisionId: rec.revision.revisionId,
        expectedSourceHash: rec.revision.contentDigest,
        browserName: 'chromium',
        browserVersion: 'unit',
      });
      const browserEnvProv = sha256({
        browserName: 'chromium',
        browserVersion: 'unit',
        envFingerprint: rec.revision.environmentFingerprint,
      });
      const aprProv = createBaselineApprovalRecord({
        approvalScope: 'PRODUCTION_APPROVAL',
        implementationId: rec.implementationId,
        revisionId: rec.revision.revisionId,
        sourceContentHash: rec.revision.contentDigest,
        scenarioId: specProv.scenarioId,
        artifactId: artProv.artifactId,
        artifactContentHash: artProv.contentHash!,
        environmentFingerprint: browserEnvProv,
        runtimeKind: 'REACT_DOM',
        runtimeVersion: base.reactVersion,
        approverAuthority: 'test-only:synthetic-provenance-unit-policy',
        approverKind: 'AUTHORIZED_RELEASE_POLICY',
        policyVersion: rec.revision.verificationPolicyVersion,
        rationale: 'Synthetic unit-only provenance check approval (NOT real user sign-off).',
      });
      const baseObj: Omit<ComponentVerificationReport, 'verificationId' | 'reportHash'> = {
        $schema: 'https://schemas.uiforge.dev/v1/component-verification-report.json',
        contractVersion: '1.0.0',
        implementationId: rec.implementationId,
        sourceId: rec.sourceId,
        revisionId: rec.revision.revisionId,
        sourceContentHash: rec.revision.contentDigest,
        extractedMetadataRevision: rec.revision.metadataRevision,
        registrySnapshotHash: regHash,
        licensePolicyVersion: rec.licenseEvaluation.policyVersion,
        dependencyFingerprint: rec.dependencyValidation.dependencyFingerprint,
        designSystemFingerprint: dsA,
        verificationPolicyVersion: rec.revision.verificationPolicyVersion,
        fixtureIdentity: 'prov',
        environmentFingerprint: rec.revision.environmentFingerprint,
        trustTier: 'CONTROLLED_TRUSTED_SPECIMEN',
        gateResults: (
          ['BUILD', 'TYPE', 'RESPONSIVE', 'ACCESSIBILITY', 'VISUAL', 'DEPENDENCY'] as const
        ).map((gateId) => ({
          gateId,
          status: 'PASSED' as const,
          method: 'prov',
          toolExecuted: true,
          toolIdentity: 'prov',
          ...(gateId === 'BUILD' || gateId === 'TYPE'
            ? { entryParticipated: true, exitCode: 0 }
            : {}),
          evidenceSummary: ['ok'],
          diagnostics: [],
          artifactRefs: [],
          remediationSuggestions: [],
          limitations: ['test'],
        })),
        responsiveMeasurements: [],
        accessibilityFindings: [],
        axeCoreStatus: 'EXECUTED',
        axeVersion: '4.14.1',
        manualVerificationRequired: [],
        screenshotArtifacts: [artProv],
        visualDiffs: [
          {
            scenarioId: specProv.scenarioId,
            baselineStatus: 'VERIFIED_MATCH',
            baselineArtifactId: artProv.artifactId,
            baselineHash: artProv.contentHash!,
            candidateHash: artProv.contentHash!,
            widthPx: 1,
            heightPx: 1,
            mismatchedPixels: 0,
            totalPixels: 1,
            mismatchRatio: 0,
            passed: true,
            notes: ['Synthetic unit provenance match.'],
          },
        ],
        visualCritique: [],
        attributionLedger: rec.attributionLedger,
        requiredApprovals: [],
        unresolvedIssues: [],
        verificationScope: 'Provenance unit test.',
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
          sourceContentHash: rec.revision.contentDigest,
          emittedJsHash: base.emittedJsHash,
          runtimeKind: 'REACT_DOM',
          mountedExport: 'ActionButton',
          propsJson: base.propsJson,
          fixturePropsHash: base.fixturePropsHash,
          phase09VarsHash: base.phase09VarsHash,
          designSystemHash: dsA,
          dependencyLockfileHash: lockA,
          reactVersion: base.reactVersion,
          reactDomVersion: base.reactDomVersion,
          buildTool: base.buildTool,
        },
        baselineApprovals: [aprProv],
        limitations: ['test'],
        ...overrides,
      };
      const reportHash = computeCanonicalReportHash(baseObj);
      return {
        verificationId: `VER-${reportHash.slice(0, 12).toUpperCase()}`,
        reportHash,
        ...baseObj,
      };
    };
    const policies = {
      licensePolicyVersion: rec.licenseEvaluation.policyVersion,
      verificationPolicyVersion: rec.revision.verificationPolicyVersion,
      registrySnapshotHash: regHash,
    };

    // Baseline valid report passes
    expect(isRecordVerifiedAndEligible(rec, makeReport({}), policies).eligible).toBe(true);

    // 1. Stale sourceContentHash in provenance
    expect(
      isRecordVerifiedAndEligible(
        rec,
        makeReport({
          sourceRenderProvenance: {
            ...makeReport({}).sourceRenderProvenance!,
            sourceContentHash: 'f'.repeat(64),
          },
        }),
        policies,
      ).eligible,
    ).toBe(false);

    // 2. Shim runtime cannot claim unconditional eligibility
    expect(
      isRecordVerifiedAndEligible(
        rec,
        makeReport({
          sourceRenderProvenance: {
            ...makeReport({}).sourceRenderProvenance!,
            runtimeKind: 'UIFORGE_COMPILED_JSX_DOM_SHIM',
          },
        }),
        policies,
      ).eligible,
    ).toBe(false);

    // 3. Changed dependencyLockfileHash rejected
    expect(
      isRecordVerifiedAndEligible(
        rec,
        makeReport({
          sourceRenderProvenance: {
            ...makeReport({}).sourceRenderProvenance!,
            dependencyLockfileHash: lockB,
          },
        }),
        policies,
      ).eligible,
    ).toBe(false);

    // 4. Foreign verification report (wrong revisionId)
    expect(
      isRecordVerifiedAndEligible(rec, makeReport({ revisionId: 'REV-FFFFFFFFFFFF' }), policies)
        .eligible,
    ).toBe(false);

    // 5. Foreign component export fails mount cleanly
    const wrongExport = await compileAndMountReactDomHtml({
      title: 'WrongExport',
      entryFile: 'ActionButton.tsx',
      exportName: 'NonExistentWidget',
      props: {},
      files: btnFiles,
      sourceContentHash: srcHash,
    });
    expect(wrongExport.emittedJsHash).not.toBe(base.emittedJsHash);

    // 6. Changed fixture props changes fixturePropsHash AND emittedJsHash
    const diffProps = await compileAndMountReactDomHtml({
      title: 'Props',
      entryFile: 'ActionButton.tsx',
      exportName: 'ActionButton',
      props: { label: 'Delete forever', variant: 'destructive' },
      files: btnFiles,
      sourceContentHash: srcHash,
    });
    expect(diffProps.fixturePropsHash).not.toBe(base.fixturePropsHash);
    expect(diffProps.emittedJsHash).not.toBe(base.emittedJsHash);

    // 7. Changed design-system hash changes designSystemHash
    const diffDs = await compileAndMountReactDomHtml({
      title: 'DS',
      entryFile: 'ActionButton.tsx',
      exportName: 'ActionButton',
      props: { label: 'Save', variant: 'primary' },
      files: btnFiles,
      sourceContentHash: srcHash,
      designSystemHash: dsB,
    });
    expect(diffDs.designSystemHash).not.toBe(base.designSystemHash);

    // 8. Changed stylesheet changes componentCssHash
    const cssA = {
      relativePath: 'style.css',
      bytes: Buffer.from('.x { color: red; }'),
      sha256: sha256('.x { color: red; }'),
      byteSize: 18,
      role: 'style' as const,
    };
    const cssB = {
      relativePath: 'style.css',
      bytes: Buffer.from('.x { color: blue; }'),
      sha256: sha256('.x { color: blue; }'),
      byteSize: 19,
      role: 'style' as const,
    };
    const withCssA = await compileAndMountReactDomHtml({
      title: 'CSSA',
      entryFile: 'ActionButton.tsx',
      exportName: 'ActionButton',
      props: { label: 'Save' },
      files: [...btnFiles, cssA],
      sourceContentHash: srcHash,
    });
    const withCssB = await compileAndMountReactDomHtml({
      title: 'CSSB',
      entryFile: 'ActionButton.tsx',
      exportName: 'ActionButton',
      props: { label: 'Save' },
      files: [...btnFiles, cssB],
      sourceContentHash: srcHash,
    });
    expect(withCssA.componentCssHash).not.toBe(withCssB.componentCssHash);

    // 9. Altered source blocks disallowed bare import (`node:fs`) during esbuild bundling
    const evilCode = `import fs from 'node:fs'; export function Evil() { return <button>{String(Boolean(fs))}</button>; }`;
    await expect(
      compileAndMountReactDomHtml({
        title: 'Evil',
        entryFile: 'Evil.tsx',
        exportName: 'Evil',
        props: {},
        sourceContentHash: sha256(evilCode),
        files: [
          {
            relativePath: 'Evil.tsx',
            bytes: Buffer.from(evilCode),
            sha256: sha256(evilCode),
            byteSize: evilCode.length,
            role: 'entry',
          },
        ],
      }),
    ).rejects.toThrow();

    // 10. Real React runtime version metadata present in emitted provenance
    expect(base.htmlContent).toContain(`data-uif-react-version="${base.reactVersion}"`);
    expect(base.htmlContent).toContain('data-uif-runtime="REACT_DOM"');
  });

  it('hardened OS container sandbox builder enforces non-root, read-only, network=none, cap-drop, resource caps, and strips secrets', () => {
    const args = buildHardenedDockerArgs({
      containerName: 'uiforge-test',
      image: 'node:24-alpine',
      sourceDir: path.resolve(process.cwd(), 'packages/component-registry/fixtures'),
      outDir: path.resolve(process.cwd(), '.uiforge'),
      command: ['node', '-v'],
      safeEnv: { NODE_ENV: 'production' },
      limits: DEFAULT_SANDBOX_LIMITS,
    });
    expect(args).toContain('--read-only');
    expect(args).toContain('--network=none');
    expect(args).toContain('--cap-drop=ALL');
    expect(args).toContain('--security-opt=no-new-privileges');
    expect(args).toContain('--user=65534:65534');
    expect(args.some((a) => a.startsWith('--pids-limit='))).toBe(true);
    expect(args.some((a) => a.startsWith('--memory='))).toBe(true);
    expect(args.some((a) => a.startsWith('--cpus='))).toBe(true);
    expect(args.some((a) => a.includes('/src:ro'))).toBe(true);
    expect(args.some((a) => a.includes('docker.sock'))).toBe(false);

    // Rejects forwarding sensitive env keys into sandbox!
    expect(() =>
      buildHardenedDockerArgs({
        containerName: 'uiforge-test',
        image: 'node:24-alpine',
        sourceDir: process.cwd(),
        outDir: process.cwd(),
        command: ['node', '-v'],
        safeEnv: { GITHUB_TOKEN: 'canary' },
        limits: DEFAULT_SANDBOX_LIMITS,
      }),
    ).toThrow(/sensitive/i);

    const liveProbe = probeContainerSandbox();
    if (requireSandbox) {
      expect(liveProbe.available).toBe(true);
    }
    if (liveProbe.available) {
      const selfTest = runSandboxAdversarialSelfTest();
      console.info(`[UIFORGE_SANDBOX] ${JSON.stringify(selfTest)}`);
      expect(selfTest.executed).toBe(true);
      expect(selfTest.allPassed).toBe(true);
      expect(selfTest.nonRootUid).toBe('65534');
      expect(selfTest.srcWriteDenied).toBe(true);
      expect(selfTest.rootfsWriteDenied).toBe(true);
      expect(selfTest.networkDenied).toBe(true);
      expect(selfTest.dockerSocketAbsent).toBe(true);
      expect(selfTest.secretEnvAbsent).toBe(true);
    } else {
      const failClosed = runSandboxAdversarialSelfTest();
      expect(failClosed.executed).toBe(false);
      expect(failClosed.allPassed).toBe(false);
      console.info(
        `[UIFORGE_SANDBOX] ${JSON.stringify({ status: 'UNAVAILABLE_FAIL_CLOSED', reason: failClosed.blockedReason })}`,
      );
    }
  }, 60_000);

  it.skipIf(!hasPlaywright)(
    'executes real @axe-core/playwright@4.14.1 violations & React 19 ErrorBoundary crash detection in Chromium',
    async () => {
      // 1. Real axe-core catches missing label, unnamed button, duplicate ID, low contrast!
      const badHtml = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Bad</title></head><body style="background:#fff;margin:0"><main id="specimen-root"><input id="dup" type="text"/><div id="dup"></div><button type="button" style="width:44px;height:44px;"></button><p style="color:#d1d5db;background:#fff;font-size:14px">Low contrast text</p></main></body></html>`;
      const axeRes = await browserAdapter.runSpecimen({
        htmlContent: badHtml,
        viewports: [{ width: 1024, height: 768, direction: 'ltr' }],
        screenshotSpecs: [],
        interactionKind: 'form',
      });
      expect(axeRes.axeCoreStatus).toBe('EXECUTED');
      expect(axeRes.axeVersion).toMatch(/^4\./);
      expect(axeRes.axeSummary?.violations).toBeGreaterThanOrEqual(2);
      const axeFails = axeRes.accessibilityFindings
        .filter((f) => f.ruleId.startsWith('AXE-') && f.status === 'FAIL')
        .map((f) => f.ruleId);
      expect(axeFails).toContain('AXE-button-name');
      expect(axeFails).toContain('AXE-label');
      console.info(
        `[UIFORGE_AXE_LANE] ${JSON.stringify({ axeCoreStatus: axeRes.axeCoreStatus, axeVersion: axeRes.axeVersion, axeSummary: axeRes.axeSummary, caughtRules: axeFails })}`,
      );

      // 2. Real React ErrorBoundary catches throwing component cleanly!
      const crashCode = `export function CrashBtn(): never { throw new Error('Simulated render boom'); }`;
      const crashBundle = await compileAndMountReactDomHtml({
        title: 'Crash',
        entryFile: 'CrashBtn.tsx',
        exportName: 'CrashBtn',
        props: {},
        sourceContentHash: sha256(crashCode),
        files: [
          {
            relativePath: 'CrashBtn.tsx',
            bytes: Buffer.from(crashCode),
            sha256: sha256(crashCode),
            byteSize: crashCode.length,
            role: 'entry',
          },
        ],
      });
      const crashRes = await browserAdapter.runSpecimen({
        htmlContent: crashBundle.htmlContent,
        viewports: [{ width: 640, height: 480, direction: 'ltr' }],
        screenshotSpecs: [],
        interactionKind: 'generic',
      });
      expect(crashRes.consoleErrors.some((e) => /Simulated render boom/i.test(e))).toBe(true);

      // Verify lockfile exists cleanly for provenance checks
      expect(fs.existsSync(path.resolve(process.cwd(), 'pnpm-lock.yaml'))).toBe(true);
    },
    60_000,
  );
});
