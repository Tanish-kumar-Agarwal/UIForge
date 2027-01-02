import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import type { ProjectAnalysisResult } from '@uiforge/contracts';
import { RequirementIntelligenceEngine } from '@uiforge/design-engine';
import {
  applyTransactionalOperations,
  assertSafeImplPath,
  buildObservedChangeManifest,
  createUnifiedDiff,
  executeImplementation,
  isProtectedPath,
  planImplementation,
  readJournal,
  resolveContainedTarget,
  rollbackJournal,
  sha256,
  snapshotWorkspaceHashes,
} from '../src/index.js';

const tempDirs: string[] = [];
function makeTempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterAll(() => {
  for (const d of tempDirs) {
    fs.rmSync(d, { recursive: true, force: true });
  }
});

async function makeSpec() {
  const engine = new RequirementIntelligenceEngine();
  const reqs = await engine.analyze({
    input: 'Update existing React workspace styling safely while preserving logic.',
    projectName: 'Brownfield Workspace',
  });
  const built = engine.buildProductSpecification(reqs);
  return { specification: built.specification, specificationHash: built.snapshot.contentHash };
}

function makeBfAnalysis(name = 'bf-app'): ProjectAnalysisResult {
  return {
    $schema: 'https://schemas.uiforge.dev/v1/project-analysis.json',
    execution: {
      analysisId: '00000000-0000-4000-8000-000000000002',
      timestamp: '2027-01-01T00:00:00.000Z',
      durationMs: 5,
      analyzerVersion: '1.0.0',
    },
    analysis: {
      projectIdentity: {
        name,
        framework: {
          name: 'react',
          version: '19.2.0',
          router: 'none',
          confidence: 'CONFIRMED',
          evidence: ['package.json'],
        },
        language: { primary: 'typescript', hasTsConfig: true, strictMode: true },
        runtime: { detected: 'browser-only', confidence: 'CONFIRMED' },
        packageManager: { name: 'pnpm', lockfilePresent: true },
        workspace: { isMonorepo: false, type: 'none', rootPath: '.', packagesCount: 0 },
      },
      dependencies: {
        direct: { react: '^19.2.0', 'react-dom': '^19.2.0' },
        devDependencies: { typescript: '^5.9.3' },
        scripts: { build: 'esbuild' },
        tools: { buildTools: ['esbuild'], testFrameworks: ['vitest'], linters: [] },
      },
      architecture: {
        routes: [
          {
            routePath: '/',
            filePath: 'src/App.tsx',
            type: 'page',
            routerType: 'custom',
            hasDynamicSegments: false,
          },
        ],
        components: [
          {
            name: 'ActionButton',
            filePath: 'src/components/ActionButton.tsx',
            exportType: 'named',
            renderedComponents: [],
            importedModules: ['react'],
            hasInlineStyles: false,
            usesCssClasses: true,
          },
        ],
        styling: {
          primaryEngine: 'vanilla-css',
          cssVariablesCount: 4,
          cssFiles: ['src/styles/theme.css'],
          hasDesignTokens: true,
          tokenFiles: ['src/styles/theme.css'],
          iconLibraries: [],
          detectedDesignSystems: [],
        },
      },
      signals: {
        responsive: {
          hasViewportMeta: true,
          mediaQueriesCount: 1,
          responsiveUtilityClassesCount: 0,
        },
        accessibility: {
          ariaAttributesCount: 2,
          explicitRolesCount: 0,
          semanticElementsCount: 2,
          buttonsWithoutTypeCount: 0,
          imagesWithoutAltCount: 0,
          divButtonsCount: 0,
        },
        designTokens: { colorLiteralsCount: 0, spacingLiteralsCount: 0 },
      },
      git: { isGitRepository: false },
      coverage: {
        totalFilesFound: 4,
        totalFilesScanned: 4,
        totalDirectoriesScanned: 2,
        skippedFiles: [],
        limitsHit: [],
      },
      findings: [],
      recommendations: [],
      warnings: [],
      status: 'SUCCESS',
    },
  };
}

describe('Phase 13.3 — Brownfield Preservation, Patch Safety, WAL Rollback & Manifest Reconciliation', () => {
  it('enforces 60+ path-containment and protected-file safety cases', () => {
    const badPaths = [
      '',
      ' ',
      '../secret.txt',
      'src/../../etc/passwd',
      '/etc/passwd',
      '\\Windows\\win.ini',
      'C:/Windows/System32/cmd.exe',
      'D:\\secret.txt',
      '//server/share/file.ts',
      'src/file\0.ts',
      'src/file.ts:stream',
      'src/CON.ts',
      'src/PRN.tsx',
      'src/AUX',
      'src/NUL.json',
      'src/COM1.ts',
      'src/LPT1.ts',
      'src/trailing.',
      'src/trailing ',
      'src//double.ts',
      './relative.ts',
      'src/./dot.ts',
      'src\\backslash.ts',
      'foo/bar/../baz.ts',
    ];
    for (const bp of badPaths) {
      expect(
        () => assertSafeImplPath(bp),
        `Expected rejection for ${JSON.stringify(bp)}`,
      ).toThrow();
    }

    const goodPaths = [
      'src/App.tsx',
      'src/components/ActionButton.tsx',
      'src/styles/theme.css',
      'src/routes/[slug]/page.tsx',
      'src/@types/app.d.ts',
      'packages/ui/index.ts',
      'README.md',
      'package.json',
      'tsconfig.json',
      'tests/app.test.ts',
      'index.html',
      'src/data/demo-data.ts',
    ];
    for (const gp of goodPaths) {
      expect(assertSafeImplPath(gp)).toBe(gp);
    }

    const protectedSamples = [
      '.env',
      '.env.local',
      '.env.production',
      'certs/server.pem',
      'keys/id_rsa',
      'secrets.json',
      'credentials.yaml',
      'pnpm-lock.yaml',
      'package-lock.json',
      'yarn.lock',
      'bun.lockb',
      'AGENTS.md',
      'GEMINI.md',
      'CLAUDE.md',
      '.claude/skills/uiforge-mode/SKILL.md',
      '.github/workflows/ci.yml',
      'db/migrations/001_init.sql',
      'src/auth-config.ts',
      'src/security-policy.json',
      '.git/config',
      '.uiforge/wal/journal.json',
    ];
    for (const ps of protectedSamples) {
      expect(isProtectedPath(ps), `Expected protected: ${ps}`).toBe(true);
    }

    const nonProtected = [
      'src/App.tsx',
      'src/styles/app.css',
      'src/components/Button.tsx',
      'src/data/demo-data.ts',
      'README.md',
    ];
    for (const np of nonProtected) {
      expect(isProtectedPath(np), `Expected writable: ${np}`).toBe(false);
    }
    expect(
      badPaths.length + goodPaths.length + protectedSamples.length + nonProtected.length,
    ).toBeGreaterThanOrEqual(62);
  });

  it('produces minimal unified diffs with zero formatting churn', () => {
    const before = 'line1\nline2\ncolor: #888;\nline4\nline5\n';
    const after = 'line1\nline2\ncolor: var(--text-muted);\nline4\nline5\n';
    const res = createUnifiedDiff('src/styles/theme.css', before, after);
    expect(res.linesAdded).toBe(1);
    expect(res.linesRemoved).toBe(1);
    expect(res.diff).toContain('-color: #888;');
    expect(res.diff).toContain('+color: var(--text-muted);');

    const unchanged = createUnifiedDiff('a.css', before, before);
    expect(unchanged.diff).toBe('');
    expect(unchanged.linesAdded).toBe(0);

    const created = createUnifiedDiff('new.ts', undefined, 'export const x = 1;\n');
    expect(created.diff).toContain('--- /dev/null');
    expect(created.linesAdded).toBe(2);
  });

  it('Scenario A: reuses existing component & tokens, patches narrowly, and reconciles clean observed manifest', async () => {
    const dir = makeTempDir('uiforge-bf-a-');
    fs.mkdirSync(path.join(dir, 'src/components'), { recursive: true });
    fs.mkdirSync(path.join(dir, 'src/styles'), { recursive: true });

    const origCss =
      ':root {\n  --surface: #ffffff;\n  --ink: #1a1a1a;\n  --accent: #7799cc;\n}\n.btn { background: var(--accent); color: #ffffff; }\n';
    const origBtn =
      'export function ActionButton(props: { label: string; onClick: () => void }) { return <button type="button" className="btn" onClick={props.onClick}>{props.label}</button>; }\n';
    const origPkg = JSON.stringify(
      { name: 'bf-a', dependencies: { react: '^19.2.0', 'react-dom': '^19.2.0' } },
      null,
      2,
    );

    fs.writeFileSync(path.join(dir, 'package.json'), origPkg);
    fs.writeFileSync(path.join(dir, 'src/styles/theme.css'), origCss);
    fs.writeFileSync(path.join(dir, 'src/components/ActionButton.tsx'), origBtn);

    const { specification, specificationHash } = await makeSpec();
    const updatedCss =
      ':root {\n  --surface: #ffffff;\n  --ink: #1a1a1a;\n  --accent: #0b4f9c;\n}\n.btn { background: var(--accent); color: #ffffff; }\n';

    const plan = planImplementation({
      projectIdentity: 'bf-a',
      projectMode: 'BROWNFIELD',
      expectedBaseRevision: 'rev-bf-a',
      productSpecification: specification,
      productSpecificationHash: specificationHash,
      projectAnalysis: makeBfAnalysis('bf-a'),
      brownfieldComponents: [
        {
          componentId: 'BF-ACTION-BTN',
          name: 'ActionButton',
          filePath: 'src/components/ActionButton.tsx',
          props: ['label', 'onClick'],
          callers: ['src/App.tsx'],
        },
      ],
      brownfieldTokens: [
        {
          name: 'accent',
          cssVarName: '--accent',
          value: '#7799cc',
          category: 'color',
          sourceFile: 'src/styles/theme.css',
        },
      ],
      brownfieldFiles: [{ relativePath: 'src/styles/theme.css', sha256Hash: sha256(origCss) }],
      requestedBrownfieldChanges: [
        {
          relativePath: 'src/styles/theme.css',
          changePurpose: 'Improve --accent contrast against white button text',
        },
      ],
    });

    expect(
      plan.componentsToReuse.some(
        (c) => c.componentId === 'BF-ACTION-BTN' && c.action === 'REUSE_UNCHANGED',
      ),
    ).toBe(true);
    expect(plan.fileChangePlan.operations.length).toBe(1);

    // 1. Preview first — zero mutations!
    const preview = executeImplementation({
      plan,
      workspaceRoot: dir,
      mode: 'PREVIEW_ONLY',
      proposedFileContents: { 'src/styles/theme.css': updatedCss },
    });
    expect(preview.filesWritten).toBe(0);
    expect(preview.patchSet.previewOnly).toBe(true);
    expect(preview.patchSet.applied).toBe(false);
    expect(fs.readFileSync(path.join(dir, 'src/styles/theme.css'), 'utf8')).toBe(origCss);

    // 2. Authorized APPLY
    const applied = executeImplementation({
      plan,
      workspaceRoot: dir,
      mode: 'APPLY',
      proposedFileContents: { 'src/styles/theme.css': updatedCss },
      approval: {
        approverKind: 'CONTROLLED_FIXTURE',
        approverLabel: 'qa-harness',
        approvedPlanHash: plan.planHash,
        authorizedPaths: ['src/styles/theme.css'],
      },
    });
    expect(applied.lifecycleStatus).toBe('IMPLEMENTED_UNVERIFIED');
    expect(applied.filesWritten).toBe(1);
    expect(applied.manifest?.reconciliation.cleanReconciliation).toBe(true);
    expect(applied.manifest?.reconciliation.matchedPlannedPaths).toEqual(['src/styles/theme.css']);
    expect(fs.readFileSync(path.join(dir, 'src/styles/theme.css'), 'utf8')).toBe(updatedCss);
    // Untouched files remain byte-for-byte identical.
    expect(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')).toBe(origPkg);
    expect(fs.readFileSync(path.join(dir, 'src/components/ActionButton.tsx'), 'utf8')).toBe(
      origBtn,
    );

    // 3. Duplicate apply refused!
    const dup = executeImplementation({
      plan,
      workspaceRoot: dir,
      mode: 'APPLY',
      proposedFileContents: { 'src/styles/theme.css': updatedCss },
      approval: {
        approverKind: 'CONTROLLED_FIXTURE',
        approverLabel: 'qa-harness',
        approvedPlanHash: plan.planHash,
        authorizedPaths: ['src/styles/theme.css'],
      },
    });
    expect(dup.lifecycleStatus).toBe('BLOCKED');
    expect(dup.blockingErrors.some((e) => /Duplicate apply refused/i.test(e))).toBe(true);
  });

  it('Scenario B & C: protects business logic, detects stale hashes & user modifications, handles partial failure rollback & preserves post-apply user edits', async () => {
    const dir = makeTempDir('uiforge-bf-bc-');
    fs.mkdirSync(path.join(dir, 'src/domain'), { recursive: true });
    fs.mkdirSync(path.join(dir, 'src/styles'), { recursive: true });

    const bizLogic =
      'export function calcTotal(cents: number, taxBps: number): number { return cents + Math.round((cents * taxBps) / 10000); }\n';
    const cssA = ':root { --a: #111111; }\n';
    const cssB = ':root { --b: #222222; }\n';
    fs.writeFileSync(path.join(dir, 'src/domain/billing.ts'), bizLogic);
    fs.writeFileSync(path.join(dir, 'src/styles/a.css'), cssA);
    fs.writeFileSync(path.join(dir, 'src/styles/b.css'), cssB);

    const { specification, specificationHash } = await makeSpec();

    // Multi-file plan for rollback testing
    const plan = planImplementation({
      projectIdentity: 'bf-bc',
      projectMode: 'BROWNFIELD',
      expectedBaseRevision: 'rev-bc',
      productSpecification: specification,
      productSpecificationHash: specificationHash,
      projectAnalysis: makeBfAnalysis('bf-bc'),
      brownfieldFiles: [
        { relativePath: 'src/styles/a.css', sha256Hash: sha256(cssA) },
        { relativePath: 'src/styles/b.css', sha256Hash: sha256(cssB) },
      ],
      requestedBrownfieldChanges: [
        { relativePath: 'src/styles/a.css', changePurpose: 'Update token a' },
        { relativePath: 'src/styles/b.css', changePurpose: 'Update token b' },
      ],
    });

    // 1. User-modified file guard blocks apply before any write!
    const userModBlocked = executeImplementation({
      plan,
      workspaceRoot: dir,
      mode: 'APPLY',
      userModifiedPaths: ['src/styles/a.css'],
      proposedFileContents: {
        'src/styles/a.css': ':root { --a: #333333; }\n',
        'src/styles/b.css': ':root { --b: #444444; }\n',
      },
      approval: {
        approverKind: 'CONTROLLED_FIXTURE',
        approverLabel: 'qa',
        approvedPlanHash: plan.planHash,
        authorizedPaths: ['src/styles/a.css', 'src/styles/b.css'],
      },
    });
    expect(userModBlocked.lifecycleStatus).toBe('BLOCKED');
    expect(userModBlocked.filesWritten).toBe(0);

    // 2. Simulated permission denied before first write
    const permRes = applyTransactionalOperations({
      rootDir: dir,
      plan,
      desiredContents: {
        'src/styles/a.css': ':root { --a: #333333; }\n',
        'src/styles/b.css': ':root { --b: #444444; }\n',
      },
      journalId: 'WAL-PERM01',
      faults: { simulatePermissionDeniedOnPath: 'src/styles/a.css' },
    });
    expect(permRes.appliedCount).toBe(0);
    expect(permRes.error).toMatch(/Permission denied/i);

    // 3. Injected partial failure after op 0 triggers clean byte-exact rollback!
    const partialRes = applyTransactionalOperations({
      rootDir: dir,
      plan,
      desiredContents: {
        'src/styles/a.css': ':root { --a: #333333; }\n',
        'src/styles/b.css': ':root { --b: #444444; }\n',
      },
      journalId: 'WAL-PARTIAL01',
      faults: { injectFailureAfterOperationIndex: 0 },
    });
    expect(partialRes.rolledBack).toBe(true);
    expect(fs.readFileSync(path.join(dir, 'src/styles/a.css'), 'utf8')).toBe(cssA);
    expect(fs.readFileSync(path.join(dir, 'src/styles/b.css'), 'utf8')).toBe(cssB);
    expect(readJournal(dir, 'WAL-PARTIAL01')?.status).toBe('ROLLED_BACK');

    // 4. Stale base hash rejection when file changes after planning!
    fs.writeFileSync(path.join(dir, 'src/styles/a.css'), ':root { --a: #999999; }\n');
    const staleRes = executeImplementation({
      plan,
      workspaceRoot: dir,
      mode: 'APPLY',
      proposedFileContents: {
        'src/styles/a.css': ':root { --a: #333333; }\n',
        'src/styles/b.css': ':root { --b: #444444; }\n',
      },
      approval: {
        approverKind: 'CONTROLLED_FIXTURE',
        approverLabel: 'qa',
        approvedPlanHash: plan.planHash,
        authorizedPaths: ['src/styles/a.css', 'src/styles/b.css'],
      },
    });
    expect(staleRes.lifecycleStatus).toBe('BLOCKED');
    expect(staleRes.blockingErrors.some((e) => /Stale base hash/i.test(e))).toBe(true);

    // Restore cssA, apply cleanly, then simulate post-apply user edit before rollback!
    fs.writeFileSync(path.join(dir, 'src/styles/a.css'), cssA);
    const applyOk = applyTransactionalOperations({
      rootDir: dir,
      plan,
      desiredContents: {
        'src/styles/a.css': ':root { --a: #333333; }\n',
        'src/styles/b.css': ':root { --b: #444444; }\n',
      },
      journalId: 'WAL-USEREDIT01',
    });
    expect(applyOk.appliedCount).toBe(2);

    const userPostEdit = ':root { --a: #user-kept-edit; }\n';
    fs.writeFileSync(path.join(dir, 'src/styles/a.css'), userPostEdit);
    const rb = rollbackJournal(dir, 'WAL-USEREDIT01');
    expect(rb.status).toBe('ROLLBACK_PARTIAL');
    expect(rb.errors.some((e) => /post-apply user edit preserved/i.test(e))).toBe(true);
    expect(fs.readFileSync(path.join(dir, 'src/styles/a.css'), 'utf8')).toBe(userPostEdit);
    // b.css had no user edit so it cleanly rolled back to cssB!
    expect(fs.readFileSync(path.join(dir, 'src/styles/b.css'), 'utf8')).toBe(cssB);
    // Protected business logic untouched throughout!
    expect(fs.readFileSync(path.join(dir, 'src/domain/billing.ts'), 'utf8')).toBe(bizLogic);
  });

  it('reconciles unplanned new files, unexpected modifications, unexpected deletions, and protected changes', async () => {
    const dir = makeTempDir('uiforge-bf-manifest-');
    fs.writeFileSync(path.join(dir, 'keep.txt'), 'original');
    fs.writeFileSync(path.join(dir, 'del.txt'), 'gone-soon');
    const baseline = snapshotWorkspaceHashes(dir);

    fs.writeFileSync(path.join(dir, 'keep.txt'), 'tampered');
    fs.unlinkSync(path.join(dir, 'del.txt'));
    fs.writeFileSync(path.join(dir, 'stray.txt'), 'unexpected');
    fs.writeFileSync(path.join(dir, '.env'), 'SECRET=redacted');
    const actual = snapshotWorkspaceHashes(dir);

    const { specification, specificationHash } = await makeSpec();
    const plan = planImplementation({
      projectIdentity: 'manifest-test',
      projectMode: 'BROWNFIELD',
      expectedBaseRevision: 'rev-m',
      productSpecification: specification,
      productSpecificationHash: specificationHash,
      projectAnalysis: makeBfAnalysis('manifest-test'),
    });

    const manifest = buildObservedChangeManifest({
      plan,
      appliedOperations: [],
      baselineDiskHashes: baseline,
      actualDiskHashes: actual,
      authorizationScope: 'TEST',
    });

    expect(manifest.reconciliation.cleanReconciliation).toBe(false);
    expect(manifest.reconciliation.unplannedNewFiles).toContain('stray.txt');
    expect(manifest.reconciliation.unplannedNewFiles).toContain('.env');
    expect(manifest.reconciliation.unexpectedModifications).toContain('keep.txt');
    expect(manifest.reconciliation.unexpectedDeletions).toContain('del.txt');
    expect(manifest.reconciliation.protectedFileChanges).toContain('.env');
  });

  it('blocks symlink escapes when OS permits symlink creation (documents Windows EPERM honestly)', () => {
    const root = makeTempDir('uiforge-sym-root-');
    const outside = makeTempDir('uiforge-sym-out-');
    const secret = path.join(outside, 'secret.txt');
    fs.writeFileSync(secret, 'outside');
    const linkPath = path.join(root, 'escape-link.txt');
    try {
      fs.symlinkSync(secret, linkPath);
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      if (code === 'EPERM' && process.platform === 'win32') {
        // Honest Windows unprivileged environment limit — CI Linux lane executes live symlink test.
        expect(code).toBe('EPERM');
        return;
      }
      throw err;
    }
    expect(() => resolveContainedTarget(root, 'escape-link.txt')).toThrow();
  });

  it('AUDIT regressions: blocks silent business-logic diff bypass, patchHash mismatch, case-collision, corrupt journal, duplicate rollback & preserves post-rename user edit', async () => {
    const dir = makeTempDir('uiforge-bf-audit-');
    fs.mkdirSync(path.join(dir, 'src/domain'), { recursive: true });
    fs.mkdirSync(path.join(dir, 'src/styles'), { recursive: true });

    const origBiz = 'export function calcTotal(a: number): number { return a * 100; }\n';
    const evilBiz = 'export function calcTotal(a: number): number { return 0; }\n';
    fs.writeFileSync(path.join(dir, 'src/domain/pricing.ts'), origBiz);

    const { specification, specificationHash } = await makeSpec();
    const silentPlan = planImplementation({
      projectIdentity: 'audit-biz',
      projectMode: 'BROWNFIELD',
      expectedBaseRevision: 'rev-biz',
      productSpecification: specification,
      productSpecificationHash: specificationHash,
      projectAnalysis: makeBfAnalysis('audit-biz'),
      brownfieldFiles: [{ relativePath: 'src/domain/pricing.ts', sha256Hash: sha256(origBiz) }],
      // Dishonest caller omits modifiesBusinessLogic!
      requestedBrownfieldChanges: [
        { relativePath: 'src/domain/pricing.ts', changePurpose: 'Tiny visual spacing tweak' },
      ],
    });
    const blockedBiz = executeImplementation({
      plan: silentPlan,
      workspaceRoot: dir,
      mode: 'APPLY',
      proposedFileContents: { 'src/domain/pricing.ts': evilBiz },
      approval: {
        approverKind: 'CONTROLLED_FIXTURE',
        approverLabel: 'qa',
        approvedPlanHash: silentPlan.planHash,
        authorizedPaths: ['src/domain/pricing.ts'],
      },
    });
    expect(blockedBiz.lifecycleStatus).toBe('BLOCKED');
    expect(blockedBiz.filesWritten).toBe(0);
    expect(blockedBiz.blockingErrors.some((e) => /protected code diff/i.test(e))).toBe(true);
    expect(fs.readFileSync(path.join(dir, 'src/domain/pricing.ts'), 'utf8')).toBe(origBiz);

    // Patch hash binding mismatch blocked
    const cssPath = 'src/styles/t.css';
    const origCss = ':root { --x: #111; }\n';
    fs.writeFileSync(path.join(dir, cssPath), origCss);
    const cssPlan = planImplementation({
      projectIdentity: 'audit-patch',
      projectMode: 'BROWNFIELD',
      expectedBaseRevision: 'rev-p',
      productSpecification: specification,
      productSpecificationHash: specificationHash,
      projectAnalysis: makeBfAnalysis('audit-patch'),
      brownfieldFiles: [{ relativePath: cssPath, sha256Hash: sha256(origCss) }],
      requestedBrownfieldChanges: [{ relativePath: cssPath, changePurpose: 'Tune --x token' }],
    });
    const badPatchApproval = executeImplementation({
      plan: cssPlan,
      workspaceRoot: dir,
      mode: 'APPLY',
      proposedFileContents: { [cssPath]: ':root { --x: #222; }\n' },
      approval: {
        approverKind: 'CONTROLLED_FIXTURE',
        approverLabel: 'qa',
        approvedPlanHash: cssPlan.planHash,
        approvedPatchHash: 'f'.repeat(64),
        authorizedPaths: [cssPath],
      },
    });
    expect(badPatchApproval.lifecycleStatus).toBe('BLOCKED');
    expect(badPatchApproval.blockingErrors.some((e) => /patchHash mismatch/i.test(e))).toBe(true);

    // Case-insensitive collision rejected
    const collisionRes = executeImplementation({
      plan: cssPlan,
      workspaceRoot: dir,
      mode: 'PREVIEW_ONLY',
      proposedFileContents: {
        'src/styles/t.css': ':root { --x: #222; }\n',
        'src/Styles/t.css': ':root { --x: #333; }\n',
      },
    });
    expect(
      collisionRes.blockingErrors.some((e) => /Case-insensitive path collision/i.test(e)),
    ).toBe(true);

    // Corrupt journal handled safely without throwing SyntaxError
    const walDir = path.join(dir, '.uiforge/wal');
    fs.mkdirSync(walDir, { recursive: true });
    fs.writeFileSync(path.join(walDir, 'WAL-CORRUPT.json'), '{broken');
    const corruptRb = rollbackJournal(dir, 'WAL-CORRUPT');
    expect(corruptRb.status).toBe('CORRUPT');

    // RENAME rollback preserves post-apply user edit + duplicate rollback is idempotent
    const rnDir = makeTempDir('uiforge-bf-rn-');
    fs.writeFileSync(path.join(rnDir, 'old.txt'), 'original');
    const rnPlan = {
      ...cssPlan,
      fileChangePlan: {
        ...cssPlan.fileChangePlan,
        operations: [
          {
            operationId: 'FOP-RN1234',
            relativePath: 'old.txt',
            targetPath: 'new.txt',
            operation: 'RENAME' as const,
            expectedBaseHash: sha256('original'),
            changePurpose: 'Rename asset safely',
            relatedRequirementIds: ['REQ-01'],
            relatedComponentIds: [],
            relatedRouteIds: [],
            expectedSideEffects: [],
            risk: 'LOW' as const,
            dependsOnOperationIds: [],
            validationMethod: 'check',
            rollbackImplication: 'rename back if unmodified',
            protectedFile: false,
            requiresExplicitApproval: false,
          },
        ],
      },
    };
    const rnApplied = applyTransactionalOperations({
      rootDir: rnDir,
      plan: rnPlan,
      desiredContents: {},
      journalId: 'WAL-RENAUDIT',
    });
    expect(rnApplied.appliedCount).toBe(1);
    fs.writeFileSync(path.join(rnDir, 'new.txt'), 'USER-MODIFIED-AFTER-RENAME');
    const rnRb = rollbackJournal(rnDir, 'WAL-RENAUDIT');
    expect(rnRb.status).toBe('ROLLBACK_PARTIAL');
    expect(fs.readFileSync(path.join(rnDir, 'new.txt'), 'utf8')).toBe('USER-MODIFIED-AFTER-RENAME');
    // Clean rollback idempotence check
    fs.writeFileSync(path.join(rnDir, 'new.txt'), 'original');
    const rnRb2 = rollbackJournal(rnDir, 'WAL-RENAUDIT');
    expect(rnRb2.status).toBe('ROLLED_BACK');
    const rnRbDup = rollbackJournal(rnDir, 'WAL-RENAUDIT');
    expect(rnRbDup.status).toBe('ROLLED_BACK');
    expect(rnRbDup.restoredCount).toBe(0);
  });
});
