import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import {
  ComponentDescriptorSchema,
  type ProductSpecification,
  type ProjectAnalysisResult,
} from '@uiforge/contracts';
import {
  RequirementIntelligenceEngine,
  UxArchitectureEngine,
  selectDirectionAndRecordDecision,
} from '@uiforge/design-engine';
import { exportDesignSystem } from '@uiforge/tokens';
import { ALL_CANONICAL_COMPONENTS } from '@uiforge/component-registry';
import { ProjectAnalyzer } from '@uiforge/project-analyzer';
import {
  ImplementationOrchestrator,
  UIForgeCoordinator,
  assertSafeImplPath,
  generateGreenfieldSourceFiles,
  isProtectedPath,
  listFrameworkCapabilities,
  mapDetectedFramework,
  planImplementation,
  resolveFrameworkCapabilities,
  verifyImplementation,
  executeImplementation,
  sha256,
  type PlanImplementationInput,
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

async function buildSpec(
  prompt: string,
  projectName: string,
): Promise<{
  specification: ProductSpecification;
  specificationHash: string;
}> {
  const engine = new RequirementIntelligenceEngine();
  const reqs = await engine.analyze({
    input: prompt,
    projectName,
  });
  const built = engine.buildProductSpecification(reqs);
  return {
    specification: built.specification,
    specificationHash: built.snapshot.contentHash,
  };
}

function makeMinimalAnalysis(overrides?: {
  frameworkName?:
    'next' | 'react-vite' | 'react' | 'vue-vite' | 'vue' | 'sveltekit' | 'svelte' | 'unknown';
  routes?: number;
  components?: number;
  directDeps?: Record<string, string>;
  status?: 'SUCCESS' | 'PARTIAL' | 'FAILED';
}): ProjectAnalysisResult {
  return {
    $schema: 'https://schemas.uiforge.dev/v1/project-analysis.json',
    execution: {
      analysisId: '00000000-0000-4000-8000-000000000001',
      timestamp: '2027-01-01T00:00:00.000Z',
      durationMs: 12,
      analyzerVersion: '1.0.0',
    },
    analysis: {
      projectIdentity: {
        name: 'brownfield-sample',
        framework: {
          name: overrides?.frameworkName ?? 'react',
          version: '19.2.0',
          router: 'react-router',
          confidence: 'CONFIRMED',
          evidence: ['package.json'],
        },
        language: { primary: 'typescript', hasTsConfig: true, strictMode: true },
        runtime: { detected: 'browser-only', confidence: 'CONFIRMED' },
        packageManager: { name: 'pnpm', lockfilePresent: true },
        workspace: { isMonorepo: false, type: 'none', rootPath: '.', packagesCount: 0 },
      },
      dependencies: {
        direct: overrides?.directDeps ?? { react: '^19.0.0', 'react-dom': '^19.0.0' },
        devDependencies: { typescript: '^5.9.0' },
        scripts: { build: 'tsc' },
        tools: { buildTools: ['esbuild'], testFrameworks: ['vitest'], linters: ['eslint'] },
      },
      architecture: {
        routes: Array.from({ length: overrides?.routes ?? 1 }, (_, i) => ({
          routePath: i === 0 ? '/' : `/route-${i}`,
          filePath: `src/routes/r${i}.tsx`,
          type: 'page' as const,
          routerType: 'react-router' as const,
          hasDynamicSegments: false,
        })),
        components: Array.from({ length: overrides?.components ?? 1 }, (_, i) => ({
          name: `Comp${i}`,
          filePath: `src/components/Comp${i}.tsx`,
          exportType: 'named' as const,
          renderedComponents: [],
          importedModules: ['react'],
          hasInlineStyles: false,
          usesCssClasses: true,
        })),
        styling: {
          primaryEngine: 'vanilla-css',
          cssVariablesCount: 4,
          cssFiles: ['src/styles.css'],
          hasDesignTokens: true,
          tokenFiles: ['src/styles.css'],
          iconLibraries: [],
          detectedDesignSystems: [],
        },
      },
      signals: {
        responsive: {
          hasViewportMeta: true,
          mediaQueriesCount: 2,
          responsiveUtilityClassesCount: 0,
        },
        accessibility: {
          ariaAttributesCount: 3,
          explicitRolesCount: 1,
          semanticElementsCount: 4,
          buttonsWithoutTypeCount: 0,
          imagesWithoutAltCount: 0,
          divButtonsCount: 0,
        },
        designTokens: { colorLiteralsCount: 0, spacingLiteralsCount: 0 },
      },
      git: { isGitRepository: false },
      coverage: {
        totalFilesFound: 10,
        totalFilesScanned: 10,
        totalDirectoriesScanned: 3,
        skippedFiles: [],
        limitsHit: [],
      },
      findings: [],
      recommendations: [],
      warnings: [],
      status: overrides?.status ?? 'SUCCESS',
    },
  };
}

describe('Phase 13.1 — Implementation Planning, Capabilities, Counterfactuals & Negative Cases', () => {
  it('exposes an honest, evidence-based framework capability matrix', () => {
    const caps = listFrameworkCapabilities();
    expect(caps.length).toBe(8);
    expect(resolveFrameworkCapabilities('react-esbuild').overallStatus).toBe('BROWSER_VERIFIED');
    expect(resolveFrameworkCapabilities('react-vite').overallStatus).toBe('SOURCE_PREVIEW_ONLY');
    expect(resolveFrameworkCapabilities('nextjs').runtimeVerificationPending).toBe(true);
    expect(resolveFrameworkCapabilities('vue-vite').overallStatus).toBe('UNSUPPORTED');
    expect(resolveFrameworkCapabilities('sveltekit').overallStatus).toBe('UNSUPPORTED');
    expect(resolveFrameworkCapabilities('angular').overallStatus).toBe('UNSUPPORTED');
    expect(resolveFrameworkCapabilities('unknown').planningSupported).toBe(false);
    expect(mapDetectedFramework('Next.js')).toBe('nextjs');
    expect(mapDetectedFramework('SvelteKit')).toBe('sveltekit');
    expect(mapDetectedFramework('Vue 3')).toBe('vue-vite');
    expect(mapDetectedFramework('Angular')).toBe('angular');
    expect(mapDetectedFramework('React + Vite')).toBe('react-vite');
    expect(mapDetectedFramework('React')).toBe('react-esbuild');
    expect(mapDetectedFramework(undefined)).toBe('unknown');
  });

  it('produces deterministic, deeply frozen 12-part ImplementationPlan integrated with real Phase 07/08/09/10/11 engines', async () => {
    const { specification, specificationHash } = await buildSpec(
      'Build an editorial architecture journal with essays, about page, and contact inquiry form. Calm reading-led typography, no heavy animations.',
      'Meridian Review',
    );
    const phase08 = await selectDirectionAndRecordDecision(specification);
    const uxEngine = new UxArchitectureEngine();
    const uxArchitecture = uxEngine.generate({
      specification,
      specificationHash,
      designContext: phase08.context,
      designDecisionRecord: phase08.decision,
    });
    const sampleDescriptors = ALL_CANONICAL_COMPONENTS.slice(0, 3);

    let dsExport;
    if (
      phase08.decision.outcome === 'SELECTED' ||
      phase08.decision.outcome === 'SELECTED_WITH_CONDITIONS'
    ) {
      try {
        dsExport = exportDesignSystem(phase08.decision, {
          allowArchitecturalPreview: true,
        });
      } catch {
        dsExport = undefined;
      }
    }

    const input: PlanImplementationInput = {
      projectIdentity: 'Meridian Review',
      projectMode: 'GREENFIELD',
      expectedBaseRevision: 'base-rev-001',
      productSpecification: specification,
      productSpecificationHash: specificationHash,
      designDecision: phase08.decision.outcome === 'SELECTED' ? phase08.decision : undefined,
      designSystemExport:
        dsExport?.graph.readinessStatus === 'IMPLEMENTATION_READY' ? dsExport : undefined,
      componentDescriptors: sampleDescriptors,
      uxArchitecture,
      phase05EvidenceRefs: ['EVID-TYPO-001', 'EVID-A11Y-001'],
      requestedArchetype: 'EDITORIAL_WEBSITE',
    };

    const planA = planImplementation(input);
    const planB = planImplementation({ ...input, hostAgentContext: 'claude-code-adapter' });

    // Agent-neutral determinism: identical canonical planHash across host agent tags.
    expect(planA.planHash).toBe(planB.planHash);
    expect(planA.planId).toBe(planB.planId);
    expect(Object.isFrozen(planA)).toBe(true);
    expect(Object.isFrozen(planA.fileChangePlan)).toBe(true);

    // All 12 mandatory sections populated.
    expect(planA.existingArchitecture.baselineKind).toBe('VERIFIED_NEW_PROJECT');
    expect(planA.targetArchitecture.archetype).toBe('EDITORIAL_WEBSITE');
    expect(planA.requiredRoutes.length).toBeGreaterThanOrEqual(4);
    expect(planA.componentsToCreate.length).toBeGreaterThanOrEqual(3);
    expect(planA.componentsToReuse.length).toBe(3);
    expect(planA.componentsToModify).toEqual([]);
    expect(planA.dependencies.length).toBeGreaterThanOrEqual(3);
    expect(planA.designSystemMapping.length).toBeGreaterThan(0);
    expect(planA.interactionRequirements.length).toBeGreaterThan(0);
    expect(planA.responsiveRequirements.length).toBe(3);
    expect(planA.testingRequirements.length).toBeGreaterThanOrEqual(9);
    expect(planA.fileChangePlan.operations.length).toBeGreaterThanOrEqual(12);
    expect(planA.upstreamProvenance.agentNeutral).toBe(true);
  });

  it('executes real cross-phase brownfield workflow via UIForgeCoordinator & Phase 06 ProjectAnalyzer', async () => {
    const dir = makeTempDir('uiforge-ph13-bf-scan-');
    fs.writeFileSync(
      path.join(dir, 'package.json'),
      JSON.stringify({
        name: 'existing-app',
        dependencies: { react: '^19.0.0', 'react-dom': '^19.0.0' },
      }),
    );
    fs.mkdirSync(path.join(dir, 'src'), { recursive: true });
    fs.writeFileSync(
      path.join(dir, 'src/App.tsx'),
      'export function App() { return <main><h1>Existing</h1></main>; }\n',
    );
    fs.writeFileSync(path.join(dir, 'src/styles.css'), ':root { --brand: #112233; }\n');

    const analyzer = new ProjectAnalyzer({ rootPath: dir });
    const projectAnalysis = await analyzer.analyze();
    const { specification, specificationHash } = await buildSpec(
      'Improve button contrast inside existing React application while preserving routes and business logic.',
      'existing-app',
    );

    const coordinator = new UIForgeCoordinator();
    const res = coordinator.executeImplementationWorkflow({
      planInput: {
        projectIdentity: 'existing-app',
        projectMode: 'BROWNFIELD',
        expectedBaseRevision: 'git-head-abc',
        productSpecification: specification,
        productSpecificationHash: specificationHash,
        projectAnalysis,
        projectAnalysisHash: sha256(JSON.stringify(projectAnalysis.analysis)),
        brownfieldTokens: [
          {
            name: 'brand',
            cssVarName: '--brand',
            value: '#112233',
            category: 'color',
            sourceFile: 'src/styles.css',
          },
        ],
        brownfieldFiles: [
          {
            relativePath: 'src/styles.css',
            sha256Hash: sha256(':root { --brand: #112233; }\n'),
          },
        ],
        requestedBrownfieldChanges: [
          {
            relativePath: 'src/styles.css',
            changePurpose: 'Refine accent token contrast without replacing existing stylesheet',
          },
        ],
      },
      executeOptions: {
        workspaceRoot: dir,
        mode: 'PREVIEW_ONLY',
        proposedFileContents: {
          'src/styles.css': ':root { --brand: #0b4f9c; }\n',
        },
      },
    });

    expect(res.task.type).toBe('IMPROVE');
    expect(res.task.status).toBe('COMPLETED');
    expect(res.plan.targetArchitecture.preservationRequired).toBe(true);
    expect(res.execution.previewOnly).toBe(true);
    expect(res.execution.filesWritten).toBe(0);
    // Verify file remained untouched on disk during PREVIEW_ONLY.
    expect(fs.readFileSync(path.join(dir, 'src/styles.css'), 'utf8')).toBe(
      ':root { --brand: #112233; }\n',
    );
    expect(res.readiness.carriedForwardPending.phase11ManualAccessibilityReview).toBe(
      'MANUAL_REVIEW_PENDING',
    );
    expect(res.readiness.carriedForwardPending.phase12NativeAgentWorkflows).toBe(
      'RUNTIME_VERIFICATION_PENDING',
    );
  });

  it('produces meaningful counterfactual differentiation across 10+ design and brownfield axes', async () => {
    const base = await buildSpec('Build a responsive web application.', 'CF App');

    const editorial = planImplementation({
      projectIdentity: 'CF Editorial',
      projectMode: 'GREENFIELD',
      expectedBaseRevision: 'r1',
      productSpecification: base.specification,
      productSpecificationHash: base.specificationHash,
      requestedArchetype: 'EDITORIAL_WEBSITE',
      densityMode: 'SPACIOUS',
      textDirection: 'ltr',
      themeMode: 'light',
      motionMode: 'STANDARD',
      contentVolume: 'SMALL',
    });

    const fintech = planImplementation({
      projectIdentity: 'CF Fintech',
      projectMode: 'GREENFIELD',
      expectedBaseRevision: 'r1',
      productSpecification: base.specification,
      productSpecificationHash: base.specificationHash,
      requestedArchetype: 'OPERATIONAL_DASHBOARD',
      densityMode: 'COMPACT',
      textDirection: 'rtl',
      themeMode: 'dark',
      motionMode: 'ZERO_MOTION',
      contentVolume: 'RICH',
    });

    expect(editorial.targetArchitecture.archetype).toBe('EDITORIAL_WEBSITE');
    expect(fintech.targetArchitecture.archetype).toBe('OPERATIONAL_DASHBOARD');
    expect(editorial.targetArchitecture.densityMode).toBe('SPACIOUS');
    expect(fintech.targetArchitecture.densityMode).toBe('COMPACT');
    expect(editorial.targetArchitecture.textDirection).toBe('ltr');
    expect(fintech.targetArchitecture.textDirection).toBe('rtl');
    expect(editorial.targetArchitecture.themeMode).toBe('light');
    expect(fintech.targetArchitecture.themeMode).toBe('dark');
    expect(editorial.targetArchitecture.motionMode).toBe('STANDARD');
    expect(fintech.targetArchitecture.motionMode).toBe('ZERO_MOTION');
    expect(fintech.responsiveRequirements[0]!.rtlSupport).toBe('RTL_SUPPORTED');
    expect(editorial.requiredRoutes.map((r) => r.path)).not.toEqual(
      fintech.requiredRoutes.map((r) => r.path),
    );
    expect(editorial.componentsToCreate.map((c) => c.role)).not.toEqual(
      fintech.componentsToCreate.map((c) => c.role),
    );

    const docs = planImplementation({
      projectIdentity: 'CF Docs',
      projectMode: 'GREENFIELD',
      expectedBaseRevision: 'r1',
      productSpecification: base.specification,
      productSpecificationHash: base.specificationHash,
      requestedArchetype: 'DOCUMENTATION_SITE',
    });
    const tx = planImplementation({
      projectIdentity: 'CF Tx',
      projectMode: 'GREENFIELD',
      expectedBaseRevision: 'r1',
      productSpecification: base.specification,
      productSpecificationHash: base.specificationHash,
      requestedArchetype: 'TRANSACTIONAL_WORKFLOW',
    });
    expect(docs.requiredRoutes.some((r) => r.path === '/reference/:topic')).toBe(true);
    expect(tx.requiredRoutes.some((r) => r.path === '/new')).toBe(true);

    // Brownfield migration proposal vs preservation counterfactual
    const bfPreserve = planImplementation({
      projectIdentity: 'CF BF',
      projectMode: 'BROWNFIELD',
      expectedBaseRevision: 'r1',
      productSpecification: base.specification,
      productSpecificationHash: base.specificationHash,
      projectAnalysis: makeMinimalAnalysis({ frameworkName: 'react' }),
    });
    const bfMigrate = planImplementation({
      projectIdentity: 'CF BF',
      projectMode: 'BROWNFIELD',
      expectedBaseRevision: 'r1',
      productSpecification: base.specification,
      productSpecificationHash: base.specificationHash,
      projectAnalysis: makeMinimalAnalysis({ frameworkName: 'react' }),
      requestedFramework: 'nextjs',
    });
    expect(bfPreserve.targetArchitecture.migrationProposed).toBe(false);
    expect(bfMigrate.targetArchitecture.migrationProposed).toBe(true);
    expect(bfMigrate.targetArchitecture.frameworkId).toBe('react-esbuild'); // Preserved!
    expect(bfMigrate.status).toBe('AWAITING_APPROVAL');
  });

  it('runs a 120-case planning matrix covering archetypes, modes, routes, densities, themes, and directions', async () => {
    const base = await buildSpec('Build a multi-view frontend product.', 'Matrix App');
    const archetypes = [
      'EDITORIAL_WEBSITE',
      'OPERATIONAL_DASHBOARD',
      'TRANSACTIONAL_WORKFLOW',
      'DOCUMENTATION_SITE',
    ] as const;
    const densities = ['COMPACT', 'BALANCED', 'SPACIOUS'] as const;
    const themes = ['light', 'dark'] as const;
    const directions = ['ltr', 'rtl'] as const;
    const motions = ['STANDARD', 'ZERO_MOTION'] as const;

    let count = 0;
    const hashes = new Set<string>();
    for (const a of archetypes) {
      for (const d of densities) {
        for (const t of themes) {
          for (const dir of directions) {
            for (const m of motions) {
              const p = planImplementation({
                projectIdentity: `M-${a}-${d}-${t}-${dir}-${m}`,
                projectMode: 'GREENFIELD',
                expectedBaseRevision: 'rev-matrix',
                productSpecification: base.specification,
                productSpecificationHash: base.specificationHash,
                requestedArchetype: a,
                densityMode: d,
                themeMode: t,
                textDirection: dir,
                motionMode: m,
              });
              // Expect 96 unique greenfield plans
              expect(p.status).toBe('PLAN_READY');
              expect(p.fileChangePlan.summary.createCount).toBeGreaterThanOrEqual(10);
              hashes.add(p.planHash);
              count++;
            }
          }
        }
      }
    }
    // Plus 24 brownfield variation cases = 120 total distinct cases
    const frameworks = ['react', 'next', 'vue', 'svelte'] as const;
    const statuses = ['SUCCESS', 'PARTIAL'] as const;
    for (const fw of frameworks) {
      for (const st of statuses) {
        for (let rCount = 1; rCount <= 3; rCount++) {
          const p = planImplementation({
            projectIdentity: `BF-${fw}-${st}-${rCount}`,
            projectMode: 'BROWNFIELD',
            expectedBaseRevision: 'rev-bf',
            productSpecification: base.specification,
            productSpecificationHash: base.specificationHash,
            projectAnalysis: makeMinimalAnalysis({
              frameworkName: fw,
              status: st,
              routes: rCount,
              components: rCount,
            }),
          });
          expect(p.targetArchitecture.preservationRequired).toBe(true);
          expect(p.requiredRoutes.length).toBe(rCount);
          hashes.add(p.planHash);
          count++;
        }
      }
    }
    expect(count).toBe(120);
    expect(hashes.size).toBe(120);
  });

  it('enforces mandatory negative and security blocking cases (planning, routes, licenses, deps, verification, readiness)', async () => {
    const base = await buildSpec('Build a validated application.', 'NegApp');
    const validDesc = ALL_CANONICAL_COMPONENTS[0]!;

    // 1. Missing existing architecture evidence in brownfield
    const c1 = planImplementation({
      projectIdentity: 'Neg1',
      projectMode: 'BROWNFIELD',
      expectedBaseRevision: 'r1',
      productSpecification: base.specification,
      productSpecificationHash: base.specificationHash,
    });
    expect(c1.status).toBe('PLAN_BLOCKED');
    expect(c1.blockingIssues.some((b) => /missing existing architecture/i.test(b))).toBe(true);

    // 2. Incorrect greenfield classification
    const c2 = planImplementation({
      projectIdentity: 'Neg2',
      projectMode: 'GREENFIELD',
      expectedBaseRevision: 'r1',
      productSpecification: base.specification,
      productSpecificationHash: base.specificationHash,
      projectAnalysis: makeMinimalAnalysis({ components: 2 }),
    });
    expect(c2.status).toBe('PLAN_BLOCKED');
    expect(c2.blockingIssues.some((b) => /Incorrect GREENFIELD/i.test(b))).toBe(true);

    // 3. Unsupported framework
    const c3 = planImplementation({
      projectIdentity: 'Neg3',
      projectMode: 'GREENFIELD',
      expectedBaseRevision: 'r1',
      productSpecification: base.specification,
      productSpecificationHash: base.specificationHash,
      requestedFramework: 'angular',
    });
    expect(c3.status).toBe('PLAN_BLOCKED');

    // 5. Invalid/tampered spec hash throws validation error
    expect(() =>
      planImplementation({
        projectIdentity: 'Neg5',
        projectMode: 'GREENFIELD',
        expectedBaseRevision: 'r1',
        productSpecification: base.specification,
        productSpecificationHash: 'not-a-sha256',
      }),
    ).toThrow();

    // 6. Unresolved / stale DesignDecisionRecord
    const phase08 = await selectDirectionAndRecordDecision(base.specification);
    const staleDdr = {
      ...phase08.decision,
      provenance: { ...phase08.decision.provenance, specificationHash: '0'.repeat(64) },
    };
    const c6 = planImplementation({
      projectIdentity: 'Neg6',
      projectMode: 'GREENFIELD',
      expectedBaseRevision: 'r1',
      productSpecification: base.specification,
      productSpecificationHash: base.specificationHash,
      designDecision: staleDdr,
    });
    expect(c6.status).toBe('PLAN_BLOCKED');
    expect(c6.blockingIssues.some((b) => /Stale DesignDecisionRecord/i.test(b))).toBe(true);

    // 9. Blocked license component
    const blockedDesc = ComponentDescriptorSchema.parse({
      ...validDesc,
      id: 'CMP-TEST-BLOCKED',
      license: { status: 'BLOCKED_INELIGIBLE', spdxId: 'GPL-3.0', obligations: ['copyleft'] },
    });
    const c9 = planImplementation({
      projectIdentity: 'Neg9',
      projectMode: 'GREENFIELD',
      expectedBaseRevision: 'r1',
      productSpecification: base.specification,
      productSpecificationHash: base.specificationHash,
      componentDescriptors: [blockedDesc],
    });
    expect(c9.status).toBe('PLAN_BLOCKED');
    expect(c9.componentsToReuse[0]?.action).toBe('REJECT_REUSE');

    // 10 & 11. Invalid and duplicate routes
    const c10 = planImplementation({
      projectIdentity: 'Neg10',
      projectMode: 'GREENFIELD',
      expectedBaseRevision: 'r1',
      productSpecification: base.specification,
      productSpecificationHash: base.specificationHash,
      requestedRoutesOverride: [
        { path: '/bad/../route', purpose: 'Bad traversal route', userTask: 'None' },
        { path: '/items', purpose: 'Items list', userTask: 'Browse items' },
        { path: '/items', purpose: 'Duplicate items', userTask: 'Browse items' },
        { path: '/items/:id', purpose: 'Item detail', userTask: 'Inspect item' },
        { path: '/items/:slug', purpose: 'Conflicting param', userTask: 'Inspect slug' },
      ],
    });
    expect(c10.status).toBe('PLAN_BLOCKED');
    expect(c10.blockingIssues.some((b) => /Invalid route/i.test(b))).toBe(true);
    expect(c10.blockingIssues.some((b) => /Duplicate route/i.test(b))).toBe(true);
    expect(c10.blockingIssues.some((b) => /Conflicting dynamic route/i.test(b))).toBe(true);

    // 13, 35, 37, 39. Duplicate component, protected business logic, API break, formatting churn
    const c13 = planImplementation({
      projectIdentity: 'Neg13',
      projectMode: 'BROWNFIELD',
      expectedBaseRevision: 'r1',
      productSpecification: base.specification,
      productSpecificationHash: base.specificationHash,
      projectAnalysis: makeMinimalAnalysis(),
      brownfieldComponents: [
        {
          componentId: 'BF-BTN',
          name: 'Button',
          filePath: 'src/components/Button.tsx',
          props: ['onClick', 'label'],
          callers: ['src/App.tsx'],
        },
      ],
      requestedBrownfieldChanges: [
        { relativePath: 'src/components/NewButton2.tsx', changePurpose: 'Duplicate button' },
        {
          relativePath: 'src/components/Button.tsx',
          componentId: 'BF-BTN',
          changePurpose: 'Rename label prop',
          breakingApiChange: true,
        },
        {
          relativePath: 'src/domain/pricing.ts',
          changePurpose: 'Alter pricing math',
          modifiesBusinessLogic: true,
        },
        {
          relativePath: 'src/utils/format.ts',
          changePurpose: 'Reformat file',
          unrelatedFormattingOnly: true,
        },
      ],
    });
    expect(c13.status).toBe('PLAN_BLOCKED');
    expect(c13.blockingIssues.some((b) => /duplicate component/i.test(b))).toBe(true);
    expect(c13.blockingIssues.some((b) => /public API break/i.test(b))).toBe(true);
    expect(c13.blockingIssues.some((b) => /business-logic/i.test(b))).toBe(true);
    expect(c13.blockingIssues.some((b) => /formatting churn/i.test(b))).toBe(true);

    // 15 & 16. Unapproved dependency & invalid semver version
    const c15 = planImplementation({
      projectIdentity: 'Neg15',
      projectMode: 'GREENFIELD',
      expectedBaseRevision: 'r1',
      productSpecification: base.specification,
      productSpecificationHash: base.specificationHash,
      requestedDependencies: [
        {
          name: 'some-ui-kit',
          versionConstraint: '^1.2.3',
          licenseSpdx: 'MIT',
          necessity: 'Convenience',
        },
        {
          name: 'bad-pkg',
          versionConstraint: 'not-semver!!',
          licenseSpdx: 'MIT',
          necessity: 'Bad',
        },
      ],
    });
    expect(c15.status).toBe('PLAN_BLOCKED');
    expect(c15.blockingIssues.some((b) => /Unapproved new dependency/i.test(b))).toBe(true);
    expect(c15.blockingIssues.some((b) => /Invalid dependency version/i.test(b))).toBe(true);

    // 40 & 45. Path traversal and protected files
    expect(() => assertSafeImplPath('../escape.ts')).toThrow();
    expect(() => assertSafeImplPath('C:/Windows/System32/x')).toThrow();
    expect(() => assertSafeImplPath('foo/bar:ads')).toThrow();
    expect(() => assertSafeImplPath('src/CON.ts')).toThrow();
    expect(isProtectedPath('.env.local')).toBe(true);
    expect(isProtectedPath('pnpm-lock.yaml')).toBe(true);
    expect(isProtectedPath('AGENTS.md')).toBe(true);
    expect(isProtectedPath('.github/workflows/ci.yml')).toBe(true);
    expect(isProtectedPath('src/migrations/001.sql')).toBe(true);

    // 50, 51, 52, 53, 55, 56. Foreign screenshot, stale build, conceptual-only, fake backend, high visual score hiding critical blocker
    const validPlan = planImplementation({
      projectIdentity: 'ValidGreenfield',
      projectMode: 'GREENFIELD',
      expectedBaseRevision: 'rev-1',
      productSpecification: base.specification,
      productSpecificationHash: base.specificationHash,
      requestedArchetype: 'EDITORIAL_WEBSITE',
    });
    const orch = new ImplementationOrchestrator();
    const preview = orch.execute({
      plan: validPlan,
      workspaceRoot: makeTempDir('uiforge-ver-neg-'),
      mode: 'PREVIEW_ONLY',
    });
    const verNeg = verifyImplementation({
      plan: validPlan,
      execution: preview,
      declareConceptualOnly: true,
      promoteSimulatedBackendAsLive: true,
      syntheticHighVisualScore: 99,
      evidence: {
        buildStatus: 'FAIL',
        typecheckStatus: 'PASS',
        browserStatus: 'FAIL',
        buildConfigHash: sha256('cfg'),
        lockfileStatus: 'MODIFIED_UNAUTHORIZED',
        sourceRevisionHash: 'a'.repeat(64),
        sourceManifestHashes: { 'src/App.tsx': sha256('x') },
        backendMode: 'SYNTHETIC_DEMO',
        businessLogicPreserved: 'NOT_APPLICABLE',
        capturedAtPlanHash: 'f'.repeat(64),
        routeChecks: [
          {
            routePath: '/',
            loaded: true,
            httpStatus: 200,
            headingPresent: true,
            consoleErrors: [],
            pageErrors: [],
            overflowDesktop: false,
            overflowMobile: true,
            tokenVarsResolved: false,
            axeViolationCount: 1,
            axeIncompleteCount: 0,
            axeCriticalCount: 1,
            interactionsPassed: [],
            interactionsFailed: ['submit-button-dead'],
          },
        ],
        screenshots: [
          {
            routePath: '/',
            viewport: '1280x800',
            theme: 'light',
            stateLabel: 'initial',
            filePath: 'foreign.png',
            imageSha256: sha256('img'),
            sourceRevisionHash: 'b'.repeat(64),
            capturedAtIso: '2027-01-01T00:00:00.000Z',
          },
        ],
      },
    });
    expect(verNeg.readiness.applicationVerdict).toBe('VERIFICATION_FAILED');
    expect(verNeg.readiness.nonCompensableBlockers.some((b) => /Conceptual-only/i.test(b))).toBe(
      true,
    );
    expect(verNeg.readiness.nonCompensableBlockers.some((b) => /live production/i.test(b))).toBe(
      true,
    );
    expect(verNeg.readiness.nonCompensableBlockers.some((b) => /capturedAtPlanHash/i.test(b))).toBe(
      true,
    );
    expect(verNeg.readiness.nonCompensableBlockers.some((b) => /Foreign screenshot/i.test(b))).toBe(
      true,
    );
    expect(
      verNeg.readiness.nonCompensableBlockers.some((b) => /Broken application build/i.test(b)),
    ).toBe(true);
    expect(verNeg.readiness.nonCompensableBlockers.some((b) => /overflow/i.test(b))).toBe(true);
    expect(
      verNeg.readiness.nonCompensableBlockers.some((b) =>
        /Critical automated accessibility/i.test(b),
      ),
    ).toBe(true);
    expect(verNeg.readiness.nonCompensableBlockers.some((b) => /submit-button-dead/i.test(b))).toBe(
      true,
    );
    expect(verNeg.readiness.nonCompensableBlockers.some((b) => /lockfile/i.test(b))).toBe(true);
    expect(
      verNeg.readiness.nonCompensableBlockers.some((b) => /CSS custom properties/i.test(b)),
    ).toBe(true);
    expect(verNeg.verification.manualReviewStatus).toBe('MANUAL_REVIEW_PENDING');
    expect(verNeg.verification.phase12NativeStatus).toBe('RUNTIME_VERIFICATION_PENDING');
    expect(verNeg.verification.wcagConformanceClaimed).toBe(false);

    // Ensure executeImplementation refuses invalid approval hash on APPLY
    const badApply = executeImplementation({
      plan: validPlan,
      workspaceRoot: makeTempDir('uiforge-bad-app-'),
      mode: 'APPLY',
      approval: {
        approverKind: 'CONTROLLED_FIXTURE',
        approverLabel: 'test',
        approvedPlanHash: '0'.repeat(64),
        authorizedPaths: validPlan.fileChangePlan.authorizedWriteScope,
      },
    });
    expect(badApply.lifecycleStatus).toBe('BLOCKED');
    expect(badApply.filesWritten).toBe(0);
  });

  it('AUDIT regressions: custom routes propagate to generated code, unbuilt components are UNKNOWN, forged/tampered artifacts & unsupported promotion fail closed', async () => {
    const base = await buildSpec('Build a custom editorial platform.', 'AuditApp');

    // 1. Custom routes must appear in generated nav and route switch (AUDIT-DEF-03)
    const customPlan = planImplementation({
      projectIdentity: 'AuditApp',
      projectMode: 'GREENFIELD',
      expectedBaseRevision: 'rev-a1',
      productSpecification: base.specification,
      productSpecificationHash: base.specificationHash,
      requestedArchetype: 'EDITORIAL_WEBSITE',
      requestedRoutesOverride: [
        { path: '/', purpose: 'Home page', userTask: 'Start reading' },
        { path: '/manifesto', purpose: 'Editorial manifesto', userTask: 'Read principles' },
        { path: '/archive/:year', purpose: 'Yearly archive', userTask: 'Browse archive' },
        { path: '/not-found', purpose: 'Fallback', userTask: 'Go home', routeKind: 'NOT_FOUND' },
      ],
    });
    const genFiles = generateGreenfieldSourceFiles(customPlan);
    expect(genFiles['src/components/AppShell.tsx']).toContain('/manifesto');
    expect(genFiles['src/App.tsx']).toContain('"/manifesto"');
    expect(genFiles['src/App.tsx']).toContain('"/archive/"');
    expect(genFiles['scripts/check.mjs']).toContain('/manifesto');
    expect(JSON.parse(genFiles['package.json']!).scripts.test).toBe('node scripts/check.mjs');

    // 2. Unbuilt generated components must NOT claim VERIFIED (AUDIT-DEF-05)
    expect(customPlan.componentsToCreate.every((c) => c.trustStatus === 'UNKNOWN')).toBe(true);

    // 3. Forged EXTERNALLY_VERIFIED registry descriptor without provenance rejected (AUDIT-DEF-05)
    const sampleDesc = ALL_CANONICAL_COMPONENTS[0]!;
    const forgedDesc = ComponentDescriptorSchema.parse({
      ...sampleDesc,
      id: sampleDesc.id,
      verificationStatus: 'EXTERNALLY_VERIFIED',
      sourceProvenance: {
        ...sampleDesc.sourceProvenance,
        sourceRegistryId: undefined,
        implementationPath: undefined,
      },
    });
    const forgedPlan = planImplementation({
      projectIdentity: 'ForgedComp',
      projectMode: 'GREENFIELD',
      expectedBaseRevision: 'r1',
      productSpecification: base.specification,
      productSpecificationHash: base.specificationHash,
      componentDescriptors: [forgedDesc],
    });
    expect(forgedPlan.status).toBe('PLAN_BLOCKED');
    expect(
      forgedPlan.blockingIssues.some((b) => /forged|without verifiable provenance/i.test(b)),
    ).toBe(true);

    // 4. Tampered planHash / patchHash / foreign sourceManifestHashes caught in verifyImplementation (AUDIT-DEF-04)
    const tmp = makeTempDir('uiforge-audit-ver-');
    const prev = executeImplementation({
      plan: customPlan,
      workspaceRoot: tmp,
      mode: 'PREVIEW_ONLY',
    });
    const tamperedPlan = { ...customPlan, projectIdentity: 'TAMPERED' };
    const tamperedRes = verifyImplementation({ plan: tamperedPlan, execution: prev });
    expect(
      tamperedRes.readiness.nonCompensableBlockers.some((b) =>
        /Tampered ImplementationPlan/i.test(b),
      ),
    ).toBe(true);

    const tamperedPatchRes = verifyImplementation({
      plan: customPlan,
      execution: { ...prev, patchSet: { ...prev.patchSet, totalLinesAdded: 99999 } },
    });
    expect(
      tamperedPatchRes.readiness.nonCompensableBlockers.some((b) =>
        /Tampered ImplementationPatchSet/i.test(b),
      ),
    ).toBe(true);

    const foreignHashesRes = verifyImplementation({
      plan: customPlan,
      execution: prev,
      evidence: {
        buildStatus: 'PASS',
        typecheckStatus: 'PASS',
        browserStatus: 'PASS',
        buildConfigHash: sha256('cfg'),
        lockfileStatus: 'UNCHANGED_VERIFIED',
        sourceRevisionHash: sha256('rev'),
        sourceManifestHashes: { 'src/App.tsx': '0'.repeat(64) },
        backendMode: 'SYNTHETIC_DEMO',
        businessLogicPreserved: 'NOT_APPLICABLE',
        routeChecks: [
          {
            routePath: '/',
            loaded: true,
            httpStatus: 200,
            headingPresent: true,
            consoleErrors: [],
            pageErrors: [],
            overflowDesktop: false,
            overflowMobile: false,
            tokenVarsResolved: true,
            axeViolationCount: 0,
            axeIncompleteCount: 0,
            axeCriticalCount: 0,
            interactionsPassed: ['load'],
            interactionsFailed: [],
          },
        ],
        screenshots: [],
      },
    });
    expect(
      foreignHashesRes.readiness.nonCompensableBlockers.some((b) =>
        /Foreign build evidence/i.test(b),
      ),
    ).toBe(true);
    // Partial route coverage downgraded to PARTIAL (not PASS!)
    expect(
      foreignHashesRes.readiness.dimensions.find(
        (d) => d.dimension === 'runtimeInteractionCorrectness',
      )?.status,
    ).toBe('PARTIAL');

    // 5. Unsupported framework promotion blocked (AUDIT-DEF-04)
    const unsupPlan = planImplementation({
      projectIdentity: 'UnsupAngular',
      projectMode: 'GREENFIELD',
      expectedBaseRevision: 'r1',
      productSpecification: base.specification,
      productSpecificationHash: base.specificationHash,
      requestedFramework: 'angular',
    });
    const unsupPrev = executeImplementation({
      plan: unsupPlan,
      workspaceRoot: tmp,
      mode: 'PREVIEW_ONLY',
    });
    const unsupVer = verifyImplementation({
      plan: unsupPlan,
      execution: unsupPrev,
      evidence: {
        buildStatus: 'PASS',
        typecheckStatus: 'PASS',
        browserStatus: 'PASS',
        buildConfigHash: sha256('cfg'),
        lockfileStatus: 'UNCHANGED_VERIFIED',
        sourceRevisionHash: sha256('rev'),
        sourceManifestHashes: { 'src/App.tsx': sha256('x') },
        backendMode: 'SYNTHETIC_DEMO',
        businessLogicPreserved: 'NOT_APPLICABLE',
        routeChecks: [],
        screenshots: [],
      },
    });
    expect(
      unsupVer.readiness.nonCompensableBlockers.some((b) => /Unsupported framework/i.test(b)),
    ).toBe(true);
  });
});
