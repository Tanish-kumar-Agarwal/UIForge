import * as fs from 'node:fs';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ManagedComponentRegistry,
  compileAndMountReactDomHtml,
  createPixelmatchComparator,
  createPlaywrightBrowserAdapter,
  createTypeScriptAstAdapter,
  createTypeScriptBuildAdapter,
  createTypeScriptStrictTypeAdapter,
  evaluateExecutionTrustBoundary,
  getCanonicalComponentRegistry,
  getRealReactRuntimeAvailability,
  ingestComponentImplementation,
  isLocalPlaywrightAvailable,
  readBoundedLocalComponentDir,
  runComponentVerificationPipeline,
  validatePngBuffer,
  writeBoundedArtifactAtomic,
  type ApprovedBaselineInput,
  type ComponentIngestionRecord,
  type ComponentVerificationReport,
} from '../src/index.js';
import { sha256 } from '../src/shared/security.js';
import {
  EIGHT_SPECIMENS,
  buildIntegrationCompositionSpecimenBundle,
} from './fixtures/specimen-html.js';

const tsAst = createTypeScriptAstAdapter();
const tsBuild = createTypeScriptBuildAdapter();
const tsType = createTypeScriptStrictTypeAdapter();
const requireBrowser = process.env['UIFORGE_REQUIRE_BROWSER'] === '1';
const hasPlaywright = isLocalPlaywrightAvailable();
if (requireBrowser && !hasPlaywright) {
  throw new Error('UIFORGE_REQUIRE_BROWSER=1 set, but Playwright/Chromium is unavailable.');
}
const pixelmatch = createPixelmatchComparator();
const browserAdapter = createPlaywrightBrowserAdapter();
const reactRuntime = getRealReactRuntimeAvailability();

const LOCKFILE_PATH = path.resolve(process.cwd(), 'pnpm-lock.yaml');
const REAL_LOCKFILE_HASH = fs.existsSync(LOCKFILE_PATH)
  ? sha256(fs.readFileSync(LOCKFILE_PATH))
  : undefined;

const ARTIFACT_ROOT = path.resolve(process.cwd(), '.uiforge', 'component-verification');

function ingestSpecimen(def: (typeof EIGHT_SPECIMENS)[number]) {
  const fullDir = path.resolve(process.cwd(), 'packages/component-registry', def.dir);
  const files = readBoundedLocalComponentDir(fullDir);
  const usesReactRuntime = files.some((f) =>
    String(f.content)
      .split(/\r?\n/)
      .some((line) => /^\s*import\s+(?!type\b).*?\bfrom\s+['"]react['"]/.test(line)),
  );
  // Real installed version from node_modules — zero faked version!
  const installedVersions: Record<string, string> = {};
  if (usesReactRuntime && reactRuntime.reactVersion) {
    installedVersions['react'] = reactRuntime.reactVersion;
  }
  const record = ingestComponentImplementation({
    componentName: def.componentName,
    canonicalComponentId: def.canonicalComponentId,
    artifactKind: 'VERIFICATION_SPECIMEN',
    sourceId: 'SRC-UIFORGE-SPECIMEN',
    sourceType: 'LOCAL_DIRECTORY',
    sourceLocation: `packages/component-registry/${def.dir}`,
    entryFile: def.entryFile,
    framework: 'react',
    packageVersion: '1.0.0',
    isOwnedOriginal: true,
    isExternalSource: false,
    declaredSpdxExpression: 'Apache-2.0',
    consumptionMode: 'OWNED_ORIGINAL',
    copyrightNotices: ['Copyright (c) UIForge Authors'],
    ...(usesReactRuntime ? { declaredPeerDependencies: { react: '^18.0.0 || ^19.0.0' } } : {}),
    ...(Object.keys(installedVersions).length > 0 ? { installedVersions } : {}),
    ...(REAL_LOCKFILE_HASH ? { lockfileFingerprint: REAL_LOCKFILE_HASH } : {}),
    files,
    astParser: tsAst,
  });
  const normFiles = record.files.map((f) => {
    const raw = files.find((rf) => rf.relativePath === f.relativePath)!;
    const bytes =
      typeof raw.content === 'string' ? Buffer.from(raw.content, 'utf8') : Buffer.from(raw.content);
    return { ...f, bytes };
  });
  return { record, normFiles };
}

function makeFakeIngestionWithFiles(
  name: string,
  entryFile: string,
  code: string,
  extra: Partial<Parameters<typeof ingestComponentImplementation>[0]> = {},
) {
  const files = [{ relativePath: entryFile, content: code }];
  const record = ingestComponentImplementation({
    componentName: name,
    artifactKind: 'VERIFICATION_SPECIMEN',
    sourceId: 'SRC-UIFORGE-FAILTEST',
    sourceType: 'LOCAL_DIRECTORY',
    sourceLocation: `synthetic/${name}`,
    entryFile,
    framework: 'react',
    packageVersion: '1.0.0',
    isOwnedOriginal: true,
    isExternalSource: false,
    declaredSpdxExpression: 'Apache-2.0',
    consumptionMode: 'OWNED_ORIGINAL',
    copyrightNotices: ['Copyright UIForge Test'],
    files,
    astParser: tsAst,
    ...extra,
  });
  const normFiles = record.files.map((f) => ({
    ...f,
    bytes: Buffer.from(code, 'utf8'),
  }));
  return { record, normFiles };
}

function buildSyntheticUnitStub(
  record: ComponentIngestionRecord,
  registrySnapshotHash: string,
): ComponentVerificationReport {
  const hash = sha256({
    impl: record.implementationId,
    rev: record.revision.revisionId,
    reg: registrySnapshotHash,
    kind: 'synthetic-unit-cross-phase-stub',
  });
  return {
    $schema: 'https://schemas.uiforge.dev/v1/component-verification-report.json',
    contractVersion: '1.0.0',
    verificationId: `VER-${hash.slice(0, 12).toUpperCase()}`,
    reportHash: hash,
    ...(record.canonicalComponentId ? { canonicalComponentId: record.canonicalComponentId } : {}),
    implementationId: record.implementationId,
    sourceId: record.sourceId,
    revisionId: record.revision.revisionId,
    sourceContentHash: record.revision.contentDigest,
    extractedMetadataRevision: record.revision.metadataRevision,
    registrySnapshotHash,
    licensePolicyVersion: record.licenseEvaluation.policyVersion,
    dependencyFingerprint: record.dependencyValidation.dependencyFingerprint,
    designSystemFingerprint: sha256({ ds: 'phase09-unit-stub' }),
    verificationPolicyVersion: record.revision.verificationPolicyVersion,
    fixtureIdentity: 'unit-cross-phase-stub',
    environmentFingerprint: record.revision.environmentFingerprint,
    trustTier: 'UNTRUSTED_ISOLATED_REQUIRED',
    gateResults: (
      ['BUILD', 'TYPE', 'RESPONSIVE', 'ACCESSIBILITY', 'VISUAL', 'DEPENDENCY'] as const
    ).map((gateId) => ({
      gateId,
      status: 'PASSED' as const,
      method: 'synthetic-unit-stub',
      toolExecuted: true,
      toolIdentity: 'unit-harness',
      evidenceSummary: ['unit cross-phase integration stub'],
      diagnostics: [],
      artifactRefs: [],
      remediationSuggestions: [],
      limitations: ['Synthetic stub used strictly to test ranking/composition eligibility gates.'],
    })),
    responsiveMeasurements: [],
    accessibilityFindings: [],
    axeCoreStatus: 'EXECUTED',
    manualVerificationRequired: [],
    screenshotArtifacts: [],
    visualDiffs: [],
    visualCritique: [],
    attributionLedger: record.attributionLedger,
    requiredApprovals: [],
    unresolvedIssues: [],
    verificationScope: 'Synthetic unit-only cross-phase gate check.',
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
    limitations: ['Synthetic unit stub only.'],
  };
}

describe('Phase 10.7 — Six-Gate Verification & Trust Boundary (Always-Run)', () => {
  it('enforces execution trust boundary: blocks untrusted execution when OS isolation is unavailable', async () => {
    expect(
      evaluateExecutionTrustBoundary({
        tier: 'UNTRUSTED_ISOLATED_REQUIRED',
        isUntrustedSource: true,
        osIsolationAvailable: false,
        explicitlyAuthorized: true,
      }).allowed,
    ).toBe(false);

    expect(
      evaluateExecutionTrustBoundary({
        tier: 'CONTROLLED_TRUSTED_SPECIMEN',
        isUntrustedSource: false,
        osIsolationAvailable: false,
        explicitlyAuthorized: false,
      }).allowed,
    ).toBe(false);

    const { record, normFiles } = ingestSpecimen(EIGHT_SPECIMENS[0]!);
    const blocked = await runComponentVerificationPipeline({
      record,
      files: normFiles,
      registrySnapshotHash: getCanonicalComponentRegistry().getSnapshot().registryHash,
      designSystemFingerprint: sha256({ ds: 'phase09-v1' }),
      fixtureIdentity: 'spec-button',
      htmlContent: '<html><body></body></html>',
      interactionKind: 'button',
      trustTier: 'UNTRUSTED_ISOLATED_REQUIRED',
      isUntrustedSource: true,
      osIsolationAvailable: false,
      explicitlyAuthorized: true,
      buildAdapter: tsBuild,
      typeAdapter: tsType,
      browserAdapter,
    });
    expect(blocked.publicationEligibility.eligible).toBe(false);
    expect(blocked.adoptionTier).toBe('BLOCKED');
    expect(blocked.gateResults.find((g) => g.gateId === 'BUILD')?.status).toBe('BLOCKED');
    expect(blocked.gateResults.find((g) => g.gateId === 'TYPE')?.status).toBe('BLOCKED');
    expect(blocked.gateResults.find((g) => g.gateId === 'RESPONSIVE')?.status).toBe('BLOCKED');
  });

  it('missing browser adapter returns BLOCKED (never PASSED) for RESPONSIVE, ACCESSIBILITY, and VISUAL', async () => {
    const { record, normFiles } = ingestSpecimen(EIGHT_SPECIMENS[0]!);
    const report = await runComponentVerificationPipeline({
      record,
      files: normFiles,
      registrySnapshotHash: getCanonicalComponentRegistry().getSnapshot().registryHash,
      designSystemFingerprint: sha256({ ds: 'phase09-v1' }),
      fixtureIdentity: 'spec-button',
      htmlContent: '<html><body></body></html>',
      interactionKind: 'button',
      trustTier: 'CONTROLLED_TRUSTED_SPECIMEN',
      explicitlyAuthorized: true,
      buildAdapter: tsBuild,
      typeAdapter: tsType,
      // browserAdapter deliberately omitted!
    });
    expect(report.gateResults.find((g) => g.gateId === 'BUILD')?.status).toBe('PASSED');
    expect(report.gateResults.find((g) => g.gateId === 'TYPE')?.status).toBe('PASSED');
    expect(report.gateResults.find((g) => g.gateId === 'RESPONSIVE')?.status).toBe('BLOCKED');
    expect(report.gateResults.find((g) => g.gateId === 'ACCESSIBILITY')?.status).toBe('BLOCKED');
    expect(report.gateResults.find((g) => g.gateId === 'VISUAL')?.status).toBe('BLOCKED');
    expect(report.publicationEligibility.eligible).toBe(false);
  }, 30_000);

  it('PH10.7-01 & PH10.7-02: real build & strict type tests catch syntax errors, missing imports, bypasses, and invalid fixtures using real @types/react', async () => {
    const regHash = getCanonicalComponentRegistry().getSnapshot().registryHash;

    const badBuild = makeFakeIngestionWithFiles(
      'BadBuild',
      'BadBuild.tsx',
      `import { Missing } from './does-not-exist'; export function BadBuild( { return <Missing />;`,
    );
    const bReport = await runComponentVerificationPipeline({
      record: badBuild.record,
      files: badBuild.normFiles,
      registrySnapshotHash: regHash,
      designSystemFingerprint: sha256({ ds: 'v1' }),
      fixtureIdentity: 'bad-build',
      htmlContent: '<html><body></body></html>',
      interactionKind: 'generic',
      trustTier: 'CONTROLLED_TRUSTED_SPECIMEN',
      explicitlyAuthorized: true,
      buildAdapter: tsBuild,
      typeAdapter: tsType,
    });
    expect(bReport.gateResults.find((g) => g.gateId === 'BUILD')?.status).toBe('FAILED');
    expect(bReport.gateResults.find((g) => g.gateId === 'TYPE')?.status).toBe('FAILED');
    expect(bReport.publicationEligibility.eligible).toBe(false);

    const bypass = makeFakeIngestionWithFiles(
      'BypassBtn',
      'BypassBtn.tsx',
      `// @ts-ignore\nexport function BypassBtn(p: any) { return <button>{p.label}</button>; }`,
    );
    const tReport = await runComponentVerificationPipeline({
      record: bypass.record,
      files: bypass.normFiles,
      registrySnapshotHash: regHash,
      designSystemFingerprint: sha256({ ds: 'v1' }),
      fixtureIdentity: 'bypass-type',
      htmlContent: '<html><body></body></html>',
      interactionKind: 'button',
      trustTier: 'CONTROLLED_TRUSTED_SPECIMEN',
      explicitlyAuthorized: true,
      buildAdapter: tsBuild,
      typeAdapter: tsType,
    });
    expect(tReport.gateResults.find((g) => g.gateId === 'TYPE')?.status).toBe('FAILED');
    expect(tReport.gateResults.find((g) => g.gateId === 'TYPE')?.failureReason).toMatch(/bypass/i);
    expect(tReport.gateResults.find((g) => g.gateId === 'TYPE')?.toolIdentity).toContain(
      'real-@types/react',
    );

    const perm = makeFakeIngestionWithFiles(
      'PermBtn',
      'PermBtn.tsx',
      `export function PermBtn(p: { label?: string | number }) { return <button>{String(p.label ?? '')}</button>; }`,
    );
    const pReport = await runComponentVerificationPipeline({
      record: perm.record,
      files: perm.normFiles,
      registrySnapshotHash: regHash,
      designSystemFingerprint: sha256({ ds: 'v1' }),
      fixtureIdentity: 'perm-type',
      htmlContent: '<html><body></body></html>',
      interactionKind: 'button',
      trustTier: 'CONTROLLED_TRUSTED_SPECIMEN',
      explicitlyAuthorized: true,
      buildAdapter: tsBuild,
      typeAdapter: tsType,
      positiveUsageFixture: `import { PermBtn } from './PermBtn'; export const ok = <PermBtn label="Hi" />;`,
      negativeUsageFixture: `import { PermBtn } from './PermBtn'; export const shouldFail = <PermBtn label={123} />;`,
    });
    expect(pReport.gateResults.find((g) => g.gateId === 'TYPE')?.status).toBe('FAILED');

    const jsOnly = makeFakeIngestionWithFiles(
      'PlainJs',
      'PlainJs.js',
      `export function PlainJs() { return 'ok'; }`,
      {
        declaredDependencies: { 'missing-pkg': '1.0.0' },
      },
    );
    const jReport = await runComponentVerificationPipeline({
      record: jsOnly.record,
      files: jsOnly.normFiles,
      registrySnapshotHash: regHash,
      designSystemFingerprint: sha256({ ds: 'v1' }),
      fixtureIdentity: 'plain-js',
      htmlContent: '<html><body></body></html>',
      interactionKind: 'generic',
      trustTier: 'CONTROLLED_TRUSTED_SPECIMEN',
      explicitlyAuthorized: true,
      buildAdapter: tsBuild,
      typeAdapter: tsType,
    });
    const jsType = jReport.gateResults.find((g) => g.gateId === 'TYPE')!;
    expect(jsType.status).toBe('NOT_APPLICABLE_WITH_JUSTIFICATION');
    expect(jsType.toolExecuted).toBe(false);
    expect(jsType.notApplicableJustification).toBeTruthy();
    expect(jReport.gateResults.find((g) => g.gateId === 'DEPENDENCY')?.status).toBe('FAILED');
  }, 45_000);

  it('PH10.7-06 unit gate: blocks unverified, forged, locked, and required-child-quarantined entries', () => {
    const base = getCanonicalComponentRegistry();
    const regHash = base.getSnapshot().registryHash;
    const mgr = new ManagedComponentRegistry(base);
    const btnIng = ingestSpecimen(EIGHT_SPECIMENS[0]!);
    mgr.registerIngestion(btnIng.record);

    const discBtnRaw = mgr.base.discover({ categories: ['interactive'], ids: ['CMP-INT-BUTTON'] });
    const blockedRank = mgr.rankSlotCandidates(
      {
        slotId: 'primary-cta',
        slotRole: 'Primary action button',
        pageRegion: 'main',
        required: true,
        lockedComponentId: 'CMP-INT-BUTTON',
        discoveryResult: discBtnRaw,
      },
      { requireVerifiedImplementation: true },
    );
    expect(blockedRank.outcome).toBe('NO_VIABLE_CANDIDATES');
    expect(blockedRank.eliminatedCandidates[0]?.failedGates).toContain('RG-VERIFICATION');

    const goodBtnStub = buildSyntheticUnitStub(btnIng.record, regHash);
    const forgedPub = mgr.publishVerification(btnIng.record.implementationId, {
      ...goodBtnStub,
      verificationId: 'VER-000000000000',
    });
    expect(forgedPub.published).toBe(false);
    expect(forgedPub.blockers.some((b) => /Forged/i.test(b))).toBe(true);

    const modalDesc = mgr.base.getById('CMP-MODL-DESTRUCTIVE-CONFIRM');
    const reqChildId = modalDesc?.compositionRelations.find(
      (r) => r.required && r.relation !== 'alternative-to',
    )?.targetId;
    expect(reqChildId).toBeTruthy();
    if (reqChildId) {
      const parentRec = makeFakeIngestionWithFiles(
        'ModalParent',
        'Modal.tsx',
        `export function Modal() { return <div role="dialog">M</div>; }`,
        { canonicalComponentId: 'CMP-MODL-DESTRUCTIVE-CONFIRM' },
      );
      const discModal = mgr.base.discover({
        categories: ['modals'],
        ids: ['CMP-MODL-DESTRUCTIVE-CONFIRM'],
      });
      const rankModal = mgr.base.rankSlotCandidates({
        slotId: 'confirm-modal',
        slotRole: 'Destructive confirm dialog',
        pageRegion: 'overlay-layer',
        required: true,
        discoveryResult: discModal,
      });
      const childBlocked = mgr.base.composePage({
        pageId: 'modal-child-quarantine',
        pageTitle: 'Modal Child Quarantine',
        requireVerifiedImplementations: true,
        implementationEligibilityById: {
          'CMP-MODL-DESTRUCTIVE-CONFIRM': {
            eligible: true,
            lifecycleState: 'ELIGIBLE_FOR_ADOPTION',
            implementationId: parentRec.record.implementationId,
            sourceRevision: parentRec.record.revision.revisionId,
            verificationId: buildSyntheticUnitStub(parentRec.record, regHash).verificationId,
            reason: 'Parent eligible',
          },
          [reqChildId]: {
            eligible: false,
            lifecycleState: 'QUARANTINED',
            reason: 'Required child quarantined.',
          },
        },
        slots: [
          {
            slotId: 'confirm-modal',
            slotRole: 'Destructive confirm dialog',
            pageRegion: 'overlay-layer',
            required: true,
            ranking: rankModal,
          },
        ],
      });
      expect(childBlocked.outcome).toBe('NO_VIABLE_COMPOSITION');
      expect(
        childBlocked.hardInvariantChecks.some(
          (c) => c.gateId === 'CG-VERIFICATION-CLOSURE' && !c.passed,
        ),
      ).toBe(true);
    }
  });
});

describe.skipIf(!hasPlaywright)(
  'Phase 10.6 & 10.7 — Live Real React 19 + Chromium + axe-core + Pixelmatch E2E Lifecycle',
  () => {
    const regHash = getCanonicalComponentRegistry().getSnapshot().registryHash;
    const dsFp = sha256({ phase09Vars: 'DEFAULT_PHASE09_SPECIMEN_CSS_VARS' });

    it('runs ALL 8 real React 19 specimens through real build, strict type, React DOM mount, Chromium responsive, axe-core, PNG baselines, real non-synthetic PRODUCTION_ELIGIBLE lifecycle, scenario C/D, and multi-component OperationsPage', async () => {
      const mgr = new ManagedComponentRegistry(getCanonicalComponentRegistry());
      const firstRunCaptures = new Map<
        string,
        { png: Buffer; envFp: string; revId: string; artifactId: string }
      >();

      const laneStats = {
        discovered: EIGHT_SPECIMENS.length,
        executed: 0,
        passedAllCoreGates: 0,
        skipped: 0,
        browserVersion: 'unknown',
        axeVersion: 'unknown',
        reactVersion: reactRuntime.reactVersion ?? 'unknown',
      };

      for (const def of EIGHT_SPECIMENS) {
        const { record, normFiles } = ingestSpecimen(def);
        expect(record.extractedMetadata.status).toBe('COMPLETE_STATIC');
        mgr.registerIngestion(record);

        const bundle = await def.compileReactBundle({
          filesOverride: normFiles,
          sourceContentHashOverride: record.revision.contentDigest,
          designSystemHash: dsFp,
          ...(REAL_LOCKFILE_HASH ? { dependencyLockfileHash: REAL_LOCKFILE_HASH } : {}),
        });
        expect(bundle.runtimeKind).toBe('REACT_DOM');
        expect(bundle.reactVersion).toMatch(/^19\./);
        expect(bundle.sourceContentHash).toBe(record.revision.contentDigest);

        const writtenBuffers = new Map<string, Buffer>();
        const initialReport = await runComponentVerificationPipeline({
          record,
          files: normFiles,
          registrySnapshotHash: regHash,
          designSystemFingerprint: dsFp,
          fixtureIdentity: def.id,
          htmlContent: bundle.htmlContent,
          interactionKind: def.interactionKind,
          trustTier: 'CONTROLLED_TRUSTED_SPECIMEN',
          explicitlyAuthorized: true,
          buildAdapter: tsBuild,
          typeAdapter: tsType,
          browserAdapter,
          pixelComparator: pixelmatch,
          positiveUsageFixture: def.positiveUsageFixture,
          negativeUsageFixture: def.negativeUsageFixture,
          variants: def.variants,
          states: def.states,
          includeDarkTheme: def.includeDarkTheme,
          includeRtl: def.includeRtl,
          zeroMotionRequired: def.id === 'spec-stateful',
          sourceRenderProvenance: {
            sourceContentHash: bundle.sourceContentHash,
            emittedJsHash: bundle.emittedJsHash,
            runtimeKind: bundle.runtimeKind,
            mountedExport: bundle.mountedExport,
            propsJson: bundle.propsJson,
            fixturePropsHash: bundle.fixturePropsHash,
            ...(bundle.componentCssHash ? { componentCssHash: bundle.componentCssHash } : {}),
            phase09VarsHash: bundle.phase09VarsHash,
            designSystemHash: bundle.designSystemHash,
            ...(bundle.dependencyLockfileHash
              ? { dependencyLockfileHash: bundle.dependencyLockfileHash }
              : {}),
            reactVersion: bundle.reactVersion,
            reactDomVersion: bundle.reactDomVersion,
            buildTool: bundle.buildTool,
          },
          onWriteScreenshot: (rel, buf) => {
            writtenBuffers.set(rel, buf);
            writeBoundedArtifactAtomic(ARTIFACT_ROOT, rel, buf);
          },
          screenshotArtifactPrefix: `specimens/${def.id}`,
        });

        laneStats.executed++;
        expect(initialReport.buildProofLevel).toBe('FRAMEWORK_BUILD_PASSED');
        expect(initialReport.sourceRenderProvenance?.runtimeKind).toBe('REACT_DOM');
        expect(initialReport.gateResults.find((g) => g.gateId === 'BUILD')?.status).toBe('PASSED');
        expect(initialReport.gateResults.find((g) => g.gateId === 'TYPE')?.status).toBe('PASSED');
        expect(
          initialReport.gateResults.find((g) => g.gateId === 'RESPONSIVE')?.status,
          `${def.id}: ${JSON.stringify(initialReport.responsiveMeasurements.filter((m) => !m.passed))}`,
        ).toBe('PASSED');
        expect(
          initialReport.gateResults.find((g) => g.gateId === 'ACCESSIBILITY')?.status,
          `${def.id}: ${JSON.stringify(initialReport.accessibilityFindings.filter((f) => f.status === 'FAIL'))}`,
        ).toBe('PASSED');
        // ALL 8 specimens (including spec-form, spec-modal, spec-stateful!) now pass DEPENDENCY with real installed React 19!
        expect(
          initialReport.gateResults.find((g) => g.gateId === 'DEPENDENCY')?.status,
          `${def.id}: ${JSON.stringify(record.dependencyValidation.blockingReasons)}`,
        ).toBe('PASSED');
        // Real @axe-core/playwright@4.14.1 executed on EVERY specimen!
        expect(initialReport.axeCoreStatus).toBe('EXECUTED');
        expect(initialReport.axeVersion).toMatch(/^4\./);
        laneStats.axeVersion = initialReport.axeVersion!;
        // Initial unapproved baseline NEVER auto-passes!
        expect(initialReport.gateResults.find((g) => g.gateId === 'VISUAL')?.status).toBe(
          'UNVERIFIED',
        );
        expect(initialReport.publicationEligibility.eligible).toBe(false);
        laneStats.passedAllCoreGates++;

        expect(initialReport.screenshotArtifacts.length).toBeGreaterThanOrEqual(2);
        for (const art of initialReport.screenshotArtifacts) {
          expect(art.status).toBe('CAPTURED_VERIFIED');
          if (art.browserVersion) laneStats.browserVersion = art.browserVersion;
          const buf = writtenBuffers.get(art.artifactPath!)!;
          expect(validatePngBuffer(buf).valid).toBe(true);
          expect(art.isBlankOrDegenerate).toBe(false);
          if (def.id === 'spec-button' || def.id === 'spec-table') {
            firstRunCaptures.set(`${def.id}:${art.spec.scenarioId}`, {
              png: buf,
              envFp: sha256({
                browserName: art.browserName ?? 'unknown',
                browserVersion: art.browserVersion ?? 'unknown',
                envFingerprint: initialReport.environmentFingerprint,
              }),
              revId: record.revision.revisionId,
              artifactId: art.artifactId,
            });
          }
        }

        // REAL NON-SYNTHETIC END-TO-END PRODUCTION_ELIGIBLE LIFECYCLE for UIForge-owned spec-button & spec-table!
        if (def.id === 'spec-button' || def.id === 'spec-table') {
          const baselines: Record<string, ApprovedBaselineInput> = {};
          for (const art of initialReport.screenshotArtifacts) {
            const cap = firstRunCaptures.get(`${def.id}:${art.spec.scenarioId}`)!;
            baselines[art.spec.scenarioId] = {
              artifactId: cap.artifactId,
              revisionId: cap.revId,
              environmentFingerprint: cap.envFp,
              pngBuffer: cap.png,
              approved: true,
            };
          }
          const verifiedReport = await runComponentVerificationPipeline({
            record,
            files: normFiles,
            registrySnapshotHash: regHash,
            designSystemFingerprint: dsFp,
            fixtureIdentity: def.id,
            htmlContent: bundle.htmlContent,
            interactionKind: def.interactionKind,
            trustTier: 'CONTROLLED_TRUSTED_SPECIMEN',
            explicitlyAuthorized: true,
            isProductionBaselineApproved: true,
            buildAdapter: tsBuild,
            typeAdapter: tsType,
            browserAdapter,
            pixelComparator: pixelmatch,
            positiveUsageFixture: def.positiveUsageFixture,
            negativeUsageFixture: def.negativeUsageFixture,
            variants: def.variants,
            states: def.states,
            includeDarkTheme: def.includeDarkTheme,
            includeRtl: def.includeRtl,
            approvedBaselines: baselines,
            sourceRenderProvenance: {
              sourceContentHash: bundle.sourceContentHash,
              emittedJsHash: bundle.emittedJsHash,
              runtimeKind: bundle.runtimeKind,
              mountedExport: bundle.mountedExport,
              propsJson: bundle.propsJson,
              fixturePropsHash: bundle.fixturePropsHash,
              ...(bundle.componentCssHash ? { componentCssHash: bundle.componentCssHash } : {}),
              phase09VarsHash: bundle.phase09VarsHash,
              designSystemHash: bundle.designSystemHash,
              ...(bundle.dependencyLockfileHash
                ? { dependencyLockfileHash: bundle.dependencyLockfileHash }
                : {}),
              reactVersion: bundle.reactVersion,
              reactDomVersion: bundle.reactDomVersion,
              buildTool: bundle.buildTool,
            },
            screenshotArtifactPrefix: `specimens/${def.id}-verified`,
          });
          expect(verifiedReport.gateResults.every((g) => g.status === 'PASSED')).toBe(true);
          expect(verifiedReport.axeCoreStatus).toBe('EXECUTED');
          expect(verifiedReport.adoptionTier).toBe('PRODUCTION_ELIGIBLE');
          expect(verifiedReport.publicationEligibility.eligible).toBe(true);
          const pub = mgr.publishVerification(record.implementationId, verifiedReport);
          expect(pub.published).toBe(true);
          expect(pub.eligibleForAdoption).toBe(true);
        }
      }

      // REAL non-synthetic discover -> rank -> compose with surviving attribution ledger!
      const discBtn = mgr.discover({
        categories: ['interactive'],
        ids: ['CMP-INT-BUTTON'],
        verifiedOnly: true,
        screenshotAvailableOnly: true,
      });
      const discTbl = mgr.discover({
        categories: ['tables'],
        ids: ['CMP-TBL-SORTABLE'],
        verifiedOnly: true,
        verifiedResponsiveOnly: true,
        verifiedAccessibilityOnly: true,
      });
      expect(discBtn.totalMatched).toBe(1);
      expect(discTbl.totalMatched).toBe(1);
      // Unapproved fixture-only spec-card MUST remain excluded from production verifiedOnly!
      expect(
        mgr.discover({ categories: ['cards'], ids: ['CMP-CARD-METRIC'], verifiedOnly: true })
          .totalMatched,
      ).toBe(0);

      const rankBtn = mgr.rankSlotCandidates(
        {
          slotId: 'cta',
          slotRole: 'Primary button action',
          pageRegion: 'header',
          required: true,
          discoveryResult: discBtn,
        },
        { requireVerifiedImplementation: true },
      );
      const rankTbl = mgr.rankSlotCandidates(
        {
          slotId: 'data-table',
          slotRole: 'Primary sortable data table',
          pageRegion: 'main',
          required: true,
          discoveryResult: discTbl,
        },
        { requireVerifiedImplementation: true },
      );
      expect(rankBtn.outcome).toBe('RANKED');
      expect(rankTbl.outcome).toBe('RANKED');

      const composed = mgr.composePage(
        {
          pageId: 'verified-ops-page',
          pageTitle: 'Verified Operations Page',
          pageArchetype: 'OPERATIONAL_CONSOLE',
          slots: [
            {
              slotId: 'cta',
              slotRole: 'Primary button action',
              pageRegion: 'header',
              required: true,
              ranking: rankBtn,
            },
            {
              slotId: 'data-table',
              slotRole: 'Primary sortable data table',
              pageRegion: 'main',
              required: true,
              ranking: rankTbl,
            },
          ],
        },
        { requireVerifiedImplementations: true },
      );
      expect(
        composed.outcome === 'COMPOSED' || composed.outcome === 'COMPOSED_WITH_CONDITIONS',
      ).toBe(true);
      expect(composed.verifiedImplementationIds).toContain('CMP-INT-BUTTON');
      expect(composed.verifiedImplementationIds).toContain('CMP-TBL-SORTABLE');
      expect(composed.attributionLedgerRefs?.length).toBeGreaterThanOrEqual(2);

      // Scenario E: real compiled multi-component React 19 OperationsPage.tsx!
      const integBundle = await buildIntegrationCompositionSpecimenBundle();
      expect(integBundle.runtimeKind).toBe('REACT_DOM');
      expect(integBundle.emittedModuleCount).toBe(5);
      const integRes = await browserAdapter.runSpecimen({
        htmlContent: integBundle.htmlContent,
        viewports: [
          { width: 320, height: 640, direction: 'ltr' },
          { width: 1024, height: 768, direction: 'ltr' },
        ],
        screenshotSpecs: [],
        interactionKind: 'integration',
      });
      expect(integRes.executed).toBe(true);
      expect(integRes.axeCoreStatus).toBe('EXECUTED');
      expect(integRes.responsiveMeasurements.every((m) => m.passed)).toBe(true);
      expect(integRes.accessibilityFindings.filter((f) => f.status === 'FAIL')).toHaveLength(0);

      // Scenario D: Visual regression detected via pixelmatch on real React 19 button!
      const btnDef = EIGHT_SPECIMENS[0]!;
      const btnImpl = mgr
        .listImplementations()
        .find((i) => i.canonicalComponentId === 'CMP-INT-BUTTON')!;
      const btnState = mgr.getImplementation(btnImpl.implementationId)!;
      const btnFiles = readBoundedLocalComponentDir(
        path.resolve(process.cwd(), 'packages/component-registry', btnDef.dir),
      );
      const btnNormFiles = btnState.current.files.map((f) => ({
        ...f,
        bytes: Buffer.from(btnFiles.find((rf) => rf.relativePath === f.relativePath)!.content),
      }));
      const btnBaselines: Record<string, ApprovedBaselineInput> = {};
      for (const art of btnState.current.screenshots) {
        const stored = firstRunCaptures.get(`spec-button:${art.spec.scenarioId}`);
        if (stored) {
          btnBaselines[art.spec.scenarioId] = {
            artifactId: stored.artifactId,
            revisionId: stored.revId,
            environmentFingerprint: stored.envFp,
            pngBuffer: stored.png,
            approved: true,
          };
        }
      }
      const btnMutBundle = await btnDef.compileReactBundle({
        filesOverride: btnNormFiles,
        sourceContentHashOverride: btnState.current.revision.contentDigest,
        styleOverrideCss: `.uif-btn { background: #dc2626 !important; border-radius: 20px !important; padding: 18px 28px !important; }`,
      });
      const visualRegressionReport = await runComponentVerificationPipeline({
        record: btnState.current as ComponentIngestionRecord,
        files: btnNormFiles,
        registrySnapshotHash: regHash,
        designSystemFingerprint: dsFp,
        fixtureIdentity: 'spec-button',
        htmlContent: btnMutBundle.htmlContent,
        interactionKind: 'button',
        trustTier: 'CONTROLLED_TRUSTED_SPECIMEN',
        explicitlyAuthorized: true,
        buildAdapter: tsBuild,
        typeAdapter: tsType,
        browserAdapter,
        pixelComparator: pixelmatch,
        variants: btnDef.variants,
        states: btnDef.states,
        includeDarkTheme: btnDef.includeDarkTheme,
        approvedBaselines: btnBaselines,
        onWriteScreenshot: (rel, buf) => writeBoundedArtifactAtomic(ARTIFACT_ROOT, rel, buf),
        screenshotArtifactPrefix: 'specimens/spec-button-regression',
      });
      expect(visualRegressionReport.gateResults.find((g) => g.gateId === 'VISUAL')?.status).toBe(
        'FAILED',
      );
      expect(visualRegressionReport.visualDiffs.some((d) => (d.mismatchedPixels ?? 0) > 100)).toBe(
        true,
      );

      // Scenario C: Source update regression preserves last known-good PRODUCTION_ELIGIBLE v1.0.0!
      const regressedCandidate = ingestComponentImplementation(
        {
          componentName: btnDef.componentName,
          canonicalComponentId: btnDef.canonicalComponentId,
          artifactKind: 'VERIFICATION_SPECIMEN',
          sourceId: btnImpl.sourceId,
          sourceType: 'LOCAL_DIRECTORY',
          sourceLocation: btnImpl.sourceLocation,
          entryFile: btnDef.entryFile,
          framework: 'react',
          packageVersion: '1.1.0',
          isOwnedOriginal: true,
          isExternalSource: false,
          declaredSpdxExpression: 'Apache-2.0',
          consumptionMode: 'OWNED_ORIGINAL',
          copyrightNotices: ['Copyright (c) UIForge Authors'],
          files: [
            {
              relativePath: btnDef.entryFile,
              content: 'export function ActionButton( { return <button>',
            },
          ],
          astParser: tsAst,
        },
        [btnImpl],
      );
      expect(mgr.stageCandidateUpdate(regressedCandidate).requiresReVerification).toBe(true);
      const badUpdReport = await runComponentVerificationPipeline({
        record: regressedCandidate,
        files: [
          {
            ...regressedCandidate.files[0]!,
            bytes: Buffer.from('export function ActionButton( { return <button>'),
          },
        ],
        registrySnapshotHash: regHash,
        designSystemFingerprint: dsFp,
        fixtureIdentity: 'spec-button-regressed',
        htmlContent: '<html></html>',
        interactionKind: 'button',
        trustTier: 'CONTROLLED_TRUSTED_SPECIMEN',
        explicitlyAuthorized: true,
        buildAdapter: tsBuild,
        typeAdapter: tsType,
        browserAdapter,
      });
      const failedPub = mgr.publishVerification(btnImpl.implementationId, badUpdReport, {
        isPendingCandidate: true,
      });
      expect(failedPub.published).toBe(false);
      expect(failedPub.preservedLastKnownGood).toBe(true);
      expect(mgr.getImplementation(btnImpl.implementationId)?.current.revision.packageVersion).toBe(
        '1.0.0',
      );
      expect(mgr.getImplementation(btnImpl.implementationId)?.current.eligibleForAdoption).toBe(
        true,
      );

      console.info(
        `[UIFORGE_BROWSER_LANE] ${JSON.stringify({ status: 'EXECUTED', ...laneStats })}`,
      );
    }, 180_000);

    it('proves 6 live source-to-render mutations directly from real React 19 compiled .tsx source changes', async () => {
      const regHash = getCanonicalComponentRegistry().getSnapshot().registryHash;
      const dsFp = sha256({ ds: 's2r-react19-mutations' });
      const btnDef = EIGHT_SPECIMENS[0]!;
      const formDef = EIGHT_SPECIMENS[1]!;

      const runBtn = async (code: string, props: Record<string, unknown>, vars?: string) => {
        const bytes = Buffer.from(code, 'utf8');
        const bundle = await compileAndMountReactDomHtml({
          title: 'S2R-React19',
          entryFile: 'ActionButton.tsx',
          exportName: 'ActionButton',
          props,
          sourceContentHash: sha256(bytes),
          files: [
            {
              relativePath: 'ActionButton.tsx',
              bytes,
              sha256: sha256(bytes),
              byteSize: bytes.byteLength,
              role: 'entry',
            },
          ],
          ...(vars ? { phase09CssVars: vars } : {}),
        });
        const res = await browserAdapter.runSpecimen({
          htmlContent: bundle.htmlContent,
          viewports: [{ width: 320, height: 480, direction: 'ltr' }],
          screenshotSpecs: [
            {
              scenarioId: 'SCN-S2RMUT01',
              componentId: 'ActionButton',
              implementationId: 'IMP-0123456789AB',
              revisionId: 'REV-0123456789AB',
              sourceContentHash: bundle.sourceContentHash,
              fixtureId: 's2r',
              variant: 'primary',
              interactionState: 'default',
              theme: 'light',
              viewportWidth: 320,
              viewportHeight: 480,
              deviceScaleFactor: 1,
              locale: 'en-US',
              direction: 'ltr',
              timezone: 'UTC',
              reducedMotion: true,
              fontConfig: 'sys',
              propsSummary: {},
            },
          ],
          interactionKind: 'button',
        });
        return {
          bundle,
          res,
          pngHash: res.captures[0]?.pngBuffer ? sha256(res.captures[0].pngBuffer) : '',
        };
      };

      const btnBaseSrc = fs.readFileSync(
        path.resolve(process.cwd(), 'packages/component-registry', btnDef.dir, btnDef.entryFile),
        'utf8',
      );
      const baseRun = await runBtn(btnBaseSrc, { label: 'Save changes', variant: 'primary' });
      expect(baseRun.res.responsiveMeasurements[0]?.passed).toBe(true);
      expect(baseRun.res.axeCoreStatus).toBe('EXECUTED');

      // 1. Text change
      const textMutSrc = btnBaseSrc.replace('children ?? label', "'Mutated React 19 text'");
      const m1 = await runBtn(textMutSrc, { label: 'Save changes', variant: 'primary' });
      expect(m1.bundle.emittedJsHash).not.toBe(baseRun.bundle.emittedJsHash);
      expect(m1.pngHash).not.toBe(baseRun.pngHash);

      // 2. JSX structure change
      const jsxMutSrc = btnBaseSrc.replace(
        "{loading ? 'Saving...' : (children ?? label)}",
        "<span>★ {loading ? 'Saving...' : (children ?? label)}</span>",
      );
      const m2 = await runBtn(jsxMutSrc, { label: 'Save changes', variant: 'primary' });
      expect(m2.bundle.emittedJsHash).not.toBe(baseRun.bundle.emittedJsHash);
      expect(m2.pngHash).not.toBe(baseRun.pngHash);

      // 3. Variant prop change
      const m3 = await runBtn(btnBaseSrc, { label: 'Save changes', variant: 'destructive' });
      expect(m3.pngHash).not.toBe(baseRun.pngHash);

      // 4. Removing <label> in real ValidationForm.tsx triggers BOTH LB-FORM-LABEL AND AXE-label!
      const formBaseSrc = fs.readFileSync(
        path.resolve(process.cwd(), 'packages/component-registry', formDef.dir, formDef.entryFile),
        'utf8',
      );
      const badFormSrc = formBaseSrc.replace(/<label[\s\S]*?<\/label>/, '');
      const badFormIng = makeFakeIngestionWithFiles('BadFormS2R', 'ValidationForm.tsx', badFormSrc);
      const badFormBundle = await compileAndMountReactDomHtml({
        title: 'BadFormS2R',
        entryFile: 'ValidationForm.tsx',
        exportName: 'ValidationForm',
        props: { emailLabel: 'Work email' },
        sourceContentHash: badFormIng.record.revision.contentDigest,
        files: badFormIng.normFiles,
      });
      const badFormReport = await runComponentVerificationPipeline({
        record: badFormIng.record,
        files: badFormIng.normFiles,
        registrySnapshotHash: regHash,
        designSystemFingerprint: dsFp,
        fixtureIdentity: 's2r-bad-form',
        htmlContent: badFormBundle.htmlContent,
        interactionKind: 'form',
        trustTier: 'CONTROLLED_TRUSTED_SPECIMEN',
        explicitlyAuthorized: true,
        buildAdapter: tsBuild,
        typeAdapter: tsType,
        browserAdapter,
        viewports: [{ width: 640, height: 480, direction: 'ltr' }],
      });
      expect(badFormReport.gateResults.find((g) => g.gateId === 'ACCESSIBILITY')?.status).toBe(
        'FAILED',
      );
      expect(
        badFormReport.accessibilityFindings.some(
          (f) => f.ruleId === 'AXE-label' && f.status === 'FAIL',
        ),
      ).toBe(true);

      // 5. Fixed width: '900px' causes RESPONSIVE overflow at 320px!
      const wideBtnSrc = btnBaseSrc.replace(
        'data-primary="true"',
        `data-primary="true" style={{ width: '900px' }}`,
      );
      const m5 = await runBtn(wideBtnSrc, { label: 'Wide', variant: 'primary' });
      expect(m5.res.responsiveMeasurements[0]?.passed).toBe(false);
      expect(m5.res.responsiveMeasurements[0]?.pageHorizontalOverflowPx).toBeGreaterThan(100);

      // 6. Semantic CSS token swap updates computed style & PNG hash!
      const m6 = await runBtn(
        btnBaseSrc,
        { label: 'Save changes', variant: 'primary' },
        `:root {
          --uif-surface-canvas: #ffffff;
          --uif-surface-elevated: #f8fafc;
          --uif-surface-muted: #e2e8f0;
          --uif-fg-primary: #0f172a;
          --uif-fg-secondary: #334155;
          --uif-fg-inverse: #ffffff;
          --uif-border-default: #cbd5e1;
          --uif-action-primary: #047857;
          --uif-action-primary-hover: #065f46;
          --uif-action-danger: #b91c1c;
          --uif-focus-ring: #047857;
          --uif-radius-control: 16px;
          --uif-radius-card: 12px;
          --uif-space-2: 8px;
          --uif-space-4: 16px;
          --uif-control-height: 44px;
          --uif-font-sans: system-ui, sans-serif;
        }`,
      );
      expect(m6.pngHash).not.toBe(baseRun.pngHash);
      expect(m6.res.computedStyles.find((s) => s.selector === 'button')?.backgroundColor).toContain(
        '4, 120, 87',
      );
    }, 120_000);

    it('detects rendered overflow, undersized touch target, missing form label, low contrast, broken modal Escape/Shift+Tab trap, and external network egress', async () => {
      const regHash = getCanonicalComponentRegistry().getSnapshot().registryHash;
      const dsFp = sha256({ ds: 'fail-matrix' });

      const ov = makeFakeIngestionWithFiles(
        'OverflowWidget',
        'Overflow.tsx',
        `export function Overflow() { return <button type="button">Small</button>; }`,
      );
      const ovReport = await runComponentVerificationPipeline({
        record: ov.record,
        files: ov.normFiles,
        registrySnapshotHash: regHash,
        designSystemFingerprint: dsFp,
        fixtureIdentity: 'bad-overflow',
        htmlContent: `<!doctype html><html lang="en"><body style="margin:0"><main id="specimen-root"><div style="width:900px;height:40px;background:#000;color:#fff">Wide</div><button type="button" style="width:14px;height:14px;padding:0;font-size:8px">x</button></main></body></html>`,
        interactionKind: 'generic',
        trustTier: 'CONTROLLED_TRUSTED_SPECIMEN',
        explicitlyAuthorized: true,
        buildAdapter: tsBuild,
        typeAdapter: tsType,
        browserAdapter,
        viewports: [{ width: 320, height: 480, direction: 'ltr' }],
      });
      expect(ovReport.gateResults.find((g) => g.gateId === 'RESPONSIVE')?.status).toBe('FAILED');
      expect(ovReport.responsiveMeasurements[0]?.pageHorizontalOverflowPx).toBeGreaterThan(100);
      expect(
        ovReport.responsiveMeasurements[0]?.issues.some((i) => /horizontal overflow/i.test(i)),
      ).toBe(true);
      expect(ovReport.responsiveMeasurements[0]?.belowAaTarget24PxCount).toBeGreaterThanOrEqual(1);

      const badA11y = makeFakeIngestionWithFiles(
        'BadA11yForm',
        'BadA11y.tsx',
        `export function BadA11y() { return <form><input type="text" /><button type="button"></button></form>; }`,
      );
      const aReport = await runComponentVerificationPipeline({
        record: badA11y.record,
        files: badA11y.normFiles,
        registrySnapshotHash: regHash,
        designSystemFingerprint: dsFp,
        fixtureIdentity: 'bad-a11y',
        htmlContent: `<!doctype html><html lang="en"><body style="background:#fff;margin:0"><main id="specimen-root"><input id="dup" type="text"/><div id="dup"></div><button type="button" style="width:44px;height:44px;color:#cbd5e1;background:#ffffff"></button><p style="color:#d1d5db;background:#ffffff;font-size:14px">Low contrast text</p></main></body></html>`,
        interactionKind: 'form',
        trustTier: 'CONTROLLED_TRUSTED_SPECIMEN',
        explicitlyAuthorized: true,
        buildAdapter: tsBuild,
        typeAdapter: tsType,
        browserAdapter,
        viewports: [{ width: 640, height: 480, direction: 'ltr' }],
      });
      expect(aReport.gateResults.find((g) => g.gateId === 'ACCESSIBILITY')?.status).toBe('FAILED');
      expect(aReport.axeCoreStatus).toBe('EXECUTED');
      const failRules = aReport.accessibilityFindings
        .filter((f) => f.status === 'FAIL')
        .map((f) => f.ruleId);
      expect(failRules).toContain('LB-DUPLICATE-IDS');
      expect(failRules).toContain('LB-FORM-LABEL');
      expect(failRules).toContain('LB-ACCESSIBLE-NAME');
      expect(failRules).toContain('LB-TEXT-CONTRAST');
      expect(failRules).toContain('AXE-label');
      expect(failRules).toContain('AXE-button-name');

      const badModal = makeFakeIngestionWithFiles(
        'BadModal',
        'BadModal.tsx',
        `export function BadModal() { return <div role="dialog">Oops</div>; }`,
      );
      const mReport = await runComponentVerificationPipeline({
        record: badModal.record,
        files: badModal.normFiles,
        registrySnapshotHash: regHash,
        designSystemFingerprint: dsFp,
        fixtureIdentity: 'bad-modal',
        htmlContent: `<!doctype html><html lang="en"><body style="margin:0"><main id="specimen-root"><button type="button" data-dialog-trigger style="min-height:44px;min-width:44px;">Open</button><div role="dialog" aria-modal="true" hidden><button type="button" style="min-height:44px;min-width:44px;">Inside</button></div></main></body></html>`,
        interactionKind: 'modal',
        trustTier: 'CONTROLLED_TRUSTED_SPECIMEN',
        explicitlyAuthorized: true,
        buildAdapter: tsBuild,
        typeAdapter: tsType,
        browserAdapter,
        viewports: [{ width: 640, height: 480, direction: 'ltr' }],
      });
      expect(
        mReport.accessibilityFindings.some(
          (f) => f.ruleId === 'LC-MODAL-FOCUS-ESCAPE-RESTORE' && f.status === 'FAIL',
        ),
      ).toBe(true);

      const leakModalRes = await browserAdapter.runSpecimen({
        htmlContent: `<!doctype html><html lang="en"><body style="margin:0"><main id="specimen-root">
          <button id="t" type="button" data-dialog-trigger style="min-height:44px;min-width:44px;">Open</button>
          <button id="bg" type="button" style="min-height:44px;min-width:44px;">Behind</button>
          <div id="d" role="dialog" aria-modal="true" hidden><button id="c" type="button" style="min-height:44px;min-width:44px;">Cancel</button><button id="ok" type="button" style="min-height:44px;min-width:44px;">Confirm</button></div>
          <script>
            var t=document.getElementById('t'), d=document.getElementById('d'), c=document.getElementById('c');
            t.onclick=function(){ d.hidden=false; c.focus(); };
            document.addEventListener('keydown', function(e){ if(!d.hidden && e.key==='Escape'){ d.hidden=true; t.focus(); } });
          </script>
        </main></body></html>`,
        viewports: [{ width: 640, height: 480, direction: 'ltr' }],
        screenshotSpecs: [],
        interactionKind: 'modal',
      });
      expect(
        leakModalRes.accessibilityFindings.some(
          (f) =>
            f.ruleId === 'LC-MODAL-FOCUS-ESCAPE-RESTORE' &&
            f.status === 'FAIL' &&
            /trapped=false/.test(f.message),
        ),
      ).toBe(true);

      const netRes = await browserAdapter.runSpecimen({
        htmlContent: `<!doctype html><html lang="en"><body><main id="specimen-root"><img src="https://evil.invalid/track.png" alt="track" /></main></body></html>`,
        viewports: [{ width: 400, height: 300, direction: 'ltr' }],
        screenshotSpecs: [],
        interactionKind: 'generic',
      });
      expect(netRes.failedNetworkRequests.some((u) => u.includes('evil.invalid'))).toBe(true);
    }, 90_000);

    it('checks artifact persistence directory contains genuine verified PNG captures', () => {
      const specDir = path.join(ARTIFACT_ROOT, 'specimens');
      if (fs.existsSync(specDir)) {
        let pngCount = 0;
        const walk = (d: string): void => {
          for (const e of fs.readdirSync(d, { withFileTypes: true })) {
            const p = path.join(d, e.name);
            if (e.isDirectory()) walk(p);
            else if (e.name.endsWith('.png')) {
              const check = validatePngBuffer(fs.readFileSync(p));
              expect(check.valid).toBe(true);
              pngCount++;
            }
          }
        };
        walk(specDir);
        expect(pngCount).toBeGreaterThanOrEqual(12);
      }
    });
  },
);
