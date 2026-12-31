import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ConsistencyValidationReportSchema,
  DesignSystemExportManifestSchema,
  UIForgeError,
  type DesignDecisionRecord,
  type ProductCategoryEnum,
  type ProductSpecification,
  type ProjectAnalysisResult,
  type VisualDirectionId,
} from '@uiforge/contracts';
import {
  assembleCanonicalTokenGraph,
  buildColorSystem,
  buildLayoutSystem,
  buildMotionSystem,
  buildTokenArchitectureFromDecision,
  buildTypographySystem,
  detectDuplicatePrimitives,
  exportDesignSystem,
  planSafeExportWrites,
  renderConsistencyReportMarkdown,
  renderExportManifestMarkdown,
  sha256,
  validateDtcgDocument,
  validateGeneratedCss,
  validateProjectConsistency,
  verifyExportManifestIntegrity,
} from '../src/index.js';

const ALL_12_DIRECTIONS: ReadonlyArray<VisualDirectionId> = [
  'VDIR-EDITORIAL',
  'VDIR-MINIMALIST',
  'VDIR-SWISS',
  'VDIR-BRUTALIST',
  'VDIR-CORPORATE',
  'VDIR-LUXURY',
  'VDIR-TECHNICAL',
  'VDIR-PLAYFUL',
  'VDIR-DATA-DENSE',
  'VDIR-EXPERIMENTAL',
  'VDIR-CONSUMER',
  'VDIR-INDUSTRIAL',
];

function makeSpec(params?: {
  name?: string;
  intent?: string;
  category?: ProductCategoryEnum;
  themeMode?: ProductSpecification['visualConstraints']['themeMode'];
  visualStatements?: string[];
  revision?: number;
}): ProductSpecification {
  return {
    $schema: 'https://schemas.uiforge.dev/v1/product-specification.json',
    specificationVersion: '1.0.0',
    revision: params?.revision ?? 1,
    productContext: {
      name: params?.name ?? 'UIForge Export Demo',
      summary: params?.intent ?? 'Representative design system export specification.',
      originalUserIntent: params?.intent ?? 'Build a multi-page enterprise SaaS app.',
      mode: 'GREENFIELD',
      engagementMode: 'NEW_PROJECT',
      inputFormat: 'DETAILED_TEXT',
      primaryCategory: params?.category ?? 'enterprise-saas',
      secondaryCategories: [],
      websiteType: 'web-application',
      phase05Patterns: [],
      origin: 'EXPLICIT_USER_REQUIREMENT',
      confidence: 'HIGH',
      provenanceTag: 'CONFIRMED',
    },
    targetAudience: {
      status: 'STATED',
      segmentType: 'B2B',
      technicalFamiliarity: 'INTERMEDIATE',
      primaryUsers: [],
      secondaryUsers: [],
      accessibilityNeeds: [],
      deviceContext: [],
      geographicOrLanguage: [],
      provenanceTag: 'CONFIRMED',
    },
    userPersonas: {
      status: 'UNRESOLVED',
      items: [],
      fabricationGuard: 'No unconfirmed personas invented.',
    },
    businessGoals: { status: 'STATED', goals: [], proposedMetrics: [] },
    requiredPages: {
      status: 'UNRESOLVED',
      confirmed: [],
      proposed: [],
      outOfScope: [],
      unresolved: [],
    },
    userJourneys: { status: 'UNRESOLVED', items: [] },
    functionalRequirements: { status: 'STATED', items: [] },
    nonFunctionalRequirements: { items: [] },
    visualConstraints: {
      status: 'STATED',
      themeMode: params?.themeMode ?? 'DUAL',
      preserveExistingIdentity: false,
      brandPersonality: [],
      items: (params?.visualStatements ?? []).map((st, idx) => ({
        id: `VC-${idx + 1}`,
        dimension: 'theme' as const,
        statement: st,
        bindingLevel: 'MANDATORY' as const,
        origin: 'EXPLICIT_USER_REQUIREMENT' as const,
        confidence: 'HIGH' as const,
        sourceEvidence: st,
      })),
      contentAssets: [],
      provenanceTag: 'CONFIRMED',
    },
    technicalConstraints: {
      status: 'STATED',
      technologies: [],
      constraints: [],
      dataIntegrations: [],
      provenanceTag: 'CONFIRMED',
    },
    acceptanceCriteria: { items: [] },
    openQuestions: {
      questions: [],
      missingDetails: [],
      conflicts: [],
      assumptions: [],
      deferredDecisions: [],
      rejectedDecisions: [],
    },
    readiness: {
      status: 'READY',
      reasons: ['Ready test specification.'],
      blockingCount: 0,
      openQuestionsCount: 0,
      conflictCount: 0,
    },
    provenanceSummary: {
      confirmedCount: 1,
      inferredCount: 0,
      proposedCount: 0,
      unresolvedCount: 0,
      confirmedDecisions: [],
      supersededDecisions: [],
      traceabilityChains: [],
      securityFlags: [],
      limitations: [],
    },
  };
}

function makeDdr(params: {
  spec: ProductSpecification;
  directions: VisualDirectionId[];
  preservedExclusions?: string[];
  outcome?: DesignDecisionRecord['outcome'];
}): DesignDecisionRecord {
  const outcome = params.outcome ?? 'SELECTED';
  const sel = outcome.startsWith('SELECTED');
  const criterionKeys = [
    'brandFit',
    'audienceFit',
    'readability',
    'contentFit',
    'usability',
    'distinctiveness',
    'technicalFeasibility',
    'accessibility',
  ] as const;

  const body: Omit<DesignDecisionRecord, 'decisionId' | 'decisionHash'> = {
    $schema: 'https://schemas.uiforge.dev/v1/design-decision-record.json',
    recordVersion: '1.0.0',
    engineVersion: '0.1.0',
    productName: params.spec.productContext.name,
    mode: 'GREENFIELD',
    engagementMode: 'NEW_PROJECT',
    outcome,
    ...(sel ? { selectedCandidateId: 'VDC-01', selectedTitle: 'Selected Direction' } : {}),
    selectedDirectionIds: sel ? params.directions : [],
    provenance: {
      specificationRevision: params.spec.revision,
      specificationHash: sha256(params.spec),
      contextHash: 'a'.repeat(64),
      candidateSetHash: 'b'.repeat(64),
    },
    evaluation: {
      $schema: 'https://schemas.uiforge.dev/v1/direction-selection.json',
      selectionVersion: '1.0.0',
      engineVersion: '0.1.0',
      outcome,
      ...(sel ? { selectedCandidateId: 'VDC-01' } : {}),
      weights: {
        brandFit: 0.15,
        audienceFit: 0.14,
        readability: 0.13,
        contentFit: 0.12,
        usability: 0.14,
        distinctiveness: 0.08,
        technicalFeasibility: 0.1,
        accessibility: 0.14,
      },
      weightJustifications: {
        brandFit: 'Valid test justification.',
        audienceFit: 'Valid test justification.',
        readability: 'Valid test justification.',
        contentFit: 'Valid test justification.',
        usability: 'Valid test justification.',
        distinctiveness: 'Valid test justification.',
        technicalFeasibility: 'Valid test justification.',
        accessibility: 'Valid test justification.',
      },
      evaluations: sel
        ? [
            {
              candidateId: 'VDC-01',
              title: 'Selected Direction',
              primaryDirectionId: params.directions[0]!,
              ...(params.directions[1] ? { secondaryDirectionId: params.directions[1] } : {}),
              eligible: true,
              hardConstraints: [
                'HC-A11Y-FLOOR',
                'HC-USER-EXCLUSIONS',
                'HC-TECH-COMPAT',
                'HC-BRAND-MANDATE',
                'HC-SUITABILITY',
              ].map((id) => ({
                constraintId: id,
                description: `Constraint ${id}`,
                passed: true,
                verificationStatus: 'VERIFIED' as const,
                nonCompensable: true,
                evidence: 'Verified in fixture.',
              })),
              failedHardConstraints: [],
              criterionScores: criterionKeys.map((k) => ({
                criterion: k,
                score: 8,
                weight: 0.125,
                weightedContribution: 1,
                confidence: 'HIGH' as const,
                isHeuristic: true as const,
                evidenceRefs: ['EVID-LAY-001'],
                rubricRationale: 'Valid synthetic rationale.',
                missingEvidenceNotes: [],
              })),
              totalWeightedScore: 8,
              overallConfidence: 'HIGH',
              rank: 1,
            },
          ]
        : [],
      tieAnalysis: {
        isTie: false,
        tieThreshold: 0.25,
        tiedCandidateIds: [],
        resolution: 'Clear winner.',
      },
      sensitivityAnalysis: {
        perturbationDelta: 0.1,
        stableTopCandidate: true,
        flipTriggers: [],
        notes: ['Stable.'],
      },
      alternativeCandidateIds: [],
      heuristicDisclaimer:
        'Heuristic rubric scores are comparative aids only and not objective aesthetic truth.',
      warnings: [],
    },
    selectionRationale: ['Selected for Phase 09.6/09.7 verification.'],
    rejectedOrDeferredAlternatives: [],
    referenceInfluence: {
      appliedMandatoryBrandRules: [],
      optionalInspirationsConsidered: [],
      conflictingReferenceSignals: [],
      originalityGuardrail: 'Original system synthesis without cloning.',
    },
    constraintsAndAssumptions: {
      hardConstraints: ['WCAG 2.2 AA'],
      preservedExclusions: params.preservedExclusions ?? [],
      assumptions: [],
      brownfieldPreservationRequired: false,
    },
    confidence: 'HIGH',
    risksAndTradeOffs: [],
    requiredApprovals: [],
    unresolvedQuestions: [],
    limitations: ['Static test fixture only.'],
  };

  const hash = sha256(body);
  return {
    ...body,
    decisionId: `DDR-${hash.slice(0, 12).toUpperCase()}`,
    decisionHash: hash,
  };
}

function makeFullSystem(params?: {
  directions?: VisualDirectionId[];
  intent?: string;
  themeMode?: ProductSpecification['visualConstraints']['themeMode'];
  preservedExclusions?: string[];
  visualStatements?: string[];
  category?: ProductCategoryEnum;
}) {
  const spec = makeSpec({
    name: 'Full Design System',
    intent: params?.intent ?? 'Enterprise SaaS platform with dashboards, docs, and settings.',
    category: params?.category ?? 'enterprise-saas',
    themeMode: params?.themeMode ?? 'DUAL',
    visualStatements: params?.visualStatements,
  });
  const ddr = makeDdr({
    spec,
    directions: params?.directions ?? ['VDIR-SWISS'],
    preservedExclusions: params?.preservedExclusions,
  });
  const baseArchitecture = buildTokenArchitectureFromDecision(ddr, { sourceSpecification: spec });
  const typographySystem = buildTypographySystem(ddr, { sourceSpecification: spec });
  const colorSystem = buildColorSystem(ddr, { sourceSpecification: spec, typographySystem });
  const layoutSystem = buildLayoutSystem(ddr, {
    sourceSpecification: spec,
    typographySystem,
    colorSystem,
  });
  const motionSystem = buildMotionSystem(ddr, {
    sourceSpecification: spec,
    typographySystem,
    colorSystem,
    layoutSystem,
  });
  return { spec, ddr, baseArchitecture, typographySystem, colorSystem, layoutSystem, motionSystem };
}

function makePa(
  primaryEngine: 'tailwind' | 'css-modules' | 'vanilla-css',
  tailwindVersion?: 'v4' | 'v3' | 'none',
): ProjectAnalysisResult {
  return {
    $schema: 'https://schemas.uiforge.dev/v1/project-analysis.json',
    execution: {
      timestamp: '2026-12-31T00:00:00.000Z',
      analysisId: '00000000-0000-4000-8000-000000000002',
      analyzerVersion: '0.1.0',
      durationMs: 10,
    },
    analysis: {
      projectIdentity: {
        name: 'demo-app',
        framework: {
          name: 'nextjs',
          version: '15.0.0',
          router: 'app-router',
          confidence: 'HIGH',
          evidence: [],
        },
        language: { primary: 'typescript', strictMode: true, configFiles: [] },
        runtime: { target: 'node', versions: [] },
        packageManager: { name: 'pnpm', lockfile: 'pnpm-lock.yaml' },
        workspace: { isMonorepo: false, apps: [], packages: [] },
      },
      dependencies: {
        direct: {},
        devDependencies: {},
        scripts: {},
        tools: { buildTools: [], testFrameworks: [], linters: [] },
      },
      architecture: {
        routes: [],
        components: [],
        styling: {
          primaryEngine,
          ...(tailwindVersion ? { tailwindVersion } : {}),
          cssVariablesCount: 2,
          cssFiles: ['src/app/globals.css'],
          hasDesignTokens: true,
          tokenFiles: ['src/app/globals.css'],
          iconLibraries: [],
        },
      },
      signals: {
        responsive: { hasMediaQueries: true, hasContainerQueries: false, detectedBreakpoints: [] },
        accessibility: {
          semanticElementsCount: 2,
          ariaAttributesCount: 1,
          hasFocusStyles: true,
          limitations: [],
        },
        designTokens: { hardcodedColorCount: 0, hardcodedSpacingCount: 0, samples: [] },
      },
      git: { isRepo: false, branch: 'main', hasUncommittedChanges: false, recentCommitsCount: 0 },
      coverage: {
        totalFilesScanned: 4,
        skippedFilesCount: 0,
        parserErrorsCount: 0,
        coveragePercent: 100,
      },
      findings: [],
      recommendations: [],
      warnings: [],
      status: 'SUCCESS',
    },
  } as unknown as ProjectAnalysisResult;
}

describe('Phase 09.6 — Design System Export (Contract 43)', () => {
  it(
    'exports all canonical targets deterministically across CSS, Themes, Tailwind v4, DTCG 2025.10, and TypeScript',
    { timeout: 25000 },
    () => {
      const sys = makeFullSystem();
      const pa = makePa('tailwind', 'v4');
      const resA = exportDesignSystem(sys.ddr, {
        sourceSpecification: sys.spec,
        baseArchitecture: sys.baseArchitecture,
        typographySystem: sys.typographySystem,
        colorSystem: sys.colorSystem,
        layoutSystem: sys.layoutSystem,
        motionSystem: sys.motionSystem,
        projectAnalysis: pa,
        includeManifestFile: true,
      });
      const resB = exportDesignSystem(sys.ddr, {
        sourceSpecification: sys.spec,
        baseArchitecture: sys.baseArchitecture,
        typographySystem: sys.typographySystem,
        colorSystem: sys.colorSystem,
        layoutSystem: sys.layoutSystem,
        motionSystem: sys.motionSystem,
        projectAnalysis: pa,
        includeManifestFile: true,
      });

      expect(DesignSystemExportManifestSchema.safeParse(resA.manifest).success).toBe(true);
      expect(verifyExportManifestIntegrity(resA.manifest).valid).toBe(true);
      expect(resA.manifest.exportId).toBe(resB.manifest.exportId);
      expect(resA.manifest.integrityHash).toBe(resB.manifest.integrityHash);
      expect(resA.manifest.readinessStatus).toBe('IMPLEMENTATION_READY');
      expect(resA.manifest.supersededSeedPaths.length).toBeGreaterThan(0);
      expect(Object.isFrozen(resA.manifest)).toBe(true);

      // Check all expected targets exist
      expect(resA.files['tokens.css']).toBeDefined();
      expect(resA.files['themes.css']).toBeDefined();
      expect(resA.files['tailwind-theme.css']).toContain('@theme inline {');
      expect(resA.files['tailwind-theme.css']).toContain('@custom-variant dark');
      expect(resA.files['design-tokens.tokens.json']).toBeDefined();
      expect(resA.files['tokens.ts']).toContain('export const cssVars =');
      expect(resA.manifest.tailwindPolicy.strategy).toBe('v4-css-first');
      expect(resA.manifest.tailwindPolicy.preservesExistingConfig).toBe(true);

      // CSS structural validation & DTCG 2025.10 round-trip
      expect(validateGeneratedCss(resA.files['tokens.css']!).valid).toBe(true);
      expect(validateGeneratedCss(resA.files['themes.css']!).valid).toBe(true);
      const dtcgDoc = JSON.parse(resA.files['design-tokens.tokens.json']!) as Record<
        string,
        unknown
      >;
      expect(validateDtcgDocument(dtcgDoc, { mode: '2025.10' }).valid).toBe(true);
      expect(renderExportManifestMarkdown(resA.manifest)).toContain(resA.manifest.exportId);

      // Compile generated tokens.ts with real tsc --noEmit!
      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'uiforge-ts-check-'));
      try {
        fs.writeFileSync(path.join(tmpDir, 'tokens.ts'), resA.files['tokens.ts']!, 'utf8');
        fs.writeFileSync(
          path.join(tmpDir, 'consumer.ts'),
          `import { cssVars, getCssVar, resolvedTokens, themes, type TokenPath } from './tokens.js';\n` +
            `const p: TokenPath = 'semantic.surface.canvas';\n` +
            `export const bg = getCssVar(p);\n` +
            `export const direct = cssVars['semantic.surface.canvas'];\n` +
            `export const count = Object.keys(resolvedTokens).length + Object.keys(themes).length;\n`,
          'utf8',
        );
        fs.writeFileSync(
          path.join(tmpDir, 'tsconfig.json'),
          JSON.stringify({
            compilerOptions: {
              target: 'ES2022',
              module: 'NodeNext',
              moduleResolution: 'NodeNext',
              strict: true,
              noEmit: true,
              skipLibCheck: true,
            },
            include: ['*.ts'],
          }),
          'utf8',
        );
        const tscBin = path.resolve(process.cwd(), 'node_modules/typescript/bin/tsc');
        execFileSync(process.execPath, [tscBin, '-p', path.join(tmpDir, 'tsconfig.json')], {
          stdio: 'pipe',
        });
      } finally {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      }
    },
  );

  it('skips Tailwind for non-Tailwind projects and emits Tailwind v3 preset cleanly when detected', () => {
    const sys = makeFullSystem();
    const cssOnly = exportDesignSystem(sys.ddr, {
      sourceSpecification: sys.spec,
      colorSystem: sys.colorSystem,
      layoutSystem: sys.layoutSystem,
      motionSystem: sys.motionSystem,
      projectAnalysis: makePa('vanilla-css'),
    });
    expect(cssOnly.manifest.tailwindPolicy.emitted).toBe(false);
    expect(cssOnly.files['tailwind-theme.css']).toBeUndefined();
    expect(cssOnly.files['tailwind.uiforge.config.js']).toBeUndefined();

    const twV3 = exportDesignSystem(sys.ddr, {
      sourceSpecification: sys.spec,
      colorSystem: sys.colorSystem,
      layoutSystem: sys.layoutSystem,
      motionSystem: sys.motionSystem,
      projectAnalysis: makePa('tailwind', 'v3'),
    });
    expect(twV3.manifest.tailwindPolicy.strategy).toBe('v3-js-config');
    expect(twV3.files['tailwind.uiforge.config.js']).toContain('theme');
    expect(twV3.files['tailwind.uiforge.config.js']).not.toContain('purge');
    expect(twV3.files['tailwind.uiforge.config.js']).not.toContain('variants:');
  });

  it('blocks prohibited themes and enforces zero-motion across CSS, Tailwind, DTCG, and TypeScript', () => {
    const sys = makeFullSystem({
      themeMode: 'LIGHT',
      preservedExclusions: ['No dark mode', 'No animations'],
      visualStatements: ['No dark mode allowed', 'Static UI only'],
    });
    const res = exportDesignSystem(sys.ddr, {
      sourceSpecification: sys.spec,
      colorSystem: sys.colorSystem,
      typographySystem: sys.typographySystem,
      layoutSystem: sys.layoutSystem,
      motionSystem: sys.motionSystem,
      tailwindTarget: 'v4',
    });

    expect(res.manifest.themePolicy.prohibitedThemeModes).toContain('DARK');
    expect(res.manifest.zeroMotionEnforced).toBe(true);
    expect(res.files['themes.css']).not.toMatch(/prefers-color-scheme\s*:\s*dark/i);
    expect(res.files['themes.css']).not.toMatch(/data-theme=["']dark["']/i);
    expect(res.files['tailwind-theme.css']).not.toContain('@custom-variant dark');
    expect(res.files['tokens.ts']).not.toMatch(/"polarity"\s*:\s*"dark"/i);
    expect(Object.keys(res.files).some((f) => f.includes('dark.tokens.json'))).toBe(false);
    expect(
      validateGeneratedCss(res.files['tokens.css']!, {
        prohibitedThemeModes: ['DARK'],
        zeroMotionEnforced: true,
      }).valid,
    ).toBe(true);
  });

  it('preserves native steps() and linear() easings in CSS without flattening them into linear', () => {
    const playful = makeFullSystem({
      directions: ['VDIR-PLAYFUL'],
      category: 'consumer-applications',
    });
    const pRes = exportDesignSystem(playful.ddr, {
      sourceSpecification: playful.spec,
      typographySystem: playful.typographySystem,
      colorSystem: playful.colorSystem,
      layoutSystem: playful.layoutSystem,
      motionSystem: playful.motionSystem,
    });
    expect(pRes.files['tokens.css']).toContain('--motion-easing-spring-approx: linear(0,');
    expect(pRes.files['design-tokens.tokens.json']).toContain('nonDtcgEasings');

    const brutal = makeFullSystem({ directions: ['VDIR-BRUTALIST'], category: 'portfolio' });
    const bRes = exportDesignSystem(brutal.ddr, {
      sourceSpecification: brutal.spec,
      typographySystem: brutal.typographySystem,
      colorSystem: brutal.colorSystem,
      layoutSystem: brutal.layoutSystem,
      motionSystem: brutal.motionSystem,
    });
    expect(bRes.files['tokens.css']).toContain('steps(2, end)');
  });

  it(
    'exports cleanly across all 12 visual directions + hybrid and enforces safe write planning',
    { timeout: 25000 },
    () => {
      for (const dir of ALL_12_DIRECTIONS) {
        const sys = makeFullSystem({ directions: [dir] });
        const res = exportDesignSystem(sys.ddr, {
          sourceSpecification: sys.spec,
          typographySystem: sys.typographySystem,
          colorSystem: sys.colorSystem,
          layoutSystem: sys.layoutSystem,
          motionSystem: sys.motionSystem,
        });
        expect(res.manifest.readinessStatus).toBe('IMPLEMENTATION_READY');
        expect(validateGeneratedCss(res.files['tokens.css']!).valid).toBe(true);
      }

      const hybrid = makeFullSystem({ directions: ['VDIR-SWISS', 'VDIR-EDITORIAL'] });
      const hRes = exportDesignSystem(hybrid.ddr, {
        sourceSpecification: hybrid.spec,
        typographySystem: hybrid.typographySystem,
        colorSystem: hybrid.colorSystem,
        layoutSystem: hybrid.layoutSystem,
        motionSystem: hybrid.motionSystem,
      });
      expect(hRes.manifest.provenance.selectedDirectionIds).toEqual([
        'VDIR-SWISS',
        'VDIR-EDITORIAL',
      ]);

      // Safe write plan detects existing collisions without touching disk
      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'uiforge-write-plan-'));
      try {
        fs.writeFileSync(path.join(tmpDir, 'tokens.css'), '/* existing user file */', 'utf8');
        const plan = planSafeExportWrites(hRes, tmpDir);
        expect(plan.dryRun).toBe(true);
        expect(plan.safeToApply).toBe(false);
        expect(plan.collisions).toContain('tokens.css');
        expect(fs.readFileSync(path.join(tmpDir, 'tokens.css'), 'utf8')).toBe(
          '/* existing user file */',
        );
      } finally {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      }
    },
  );

  it('rejects tampered manifests, CSS injection, and ineligible DDRs', () => {
    const sys = makeFullSystem();
    const res = exportDesignSystem(sys.ddr, { sourceSpecification: sys.spec });
    expect(verifyExportManifestIntegrity({ ...res.manifest, engineVersion: 'evil' }).valid).toBe(
      false,
    );
    expect(
      validateGeneratedCss(':root { --a: red; background: url(javascript:alert(1)); }').valid,
    ).toBe(false);
    expect(validateGeneratedCss(':root { --a: 1px; ').valid).toBe(false);
    expect(
      validateGeneratedCss(':root { --motion-duration-micro: 150ms; }', {
        zeroMotionEnforced: true,
      }).valid,
    ).toBe(false);
    expect(
      validateGeneratedCss('[data-theme="dark"] { --a: red; }', {
        prohibitedThemeModes: ['DARK'],
      }).valid,
    ).toBe(false);

    // Direct defense-in-depth check: canonical-graph strips prohibited DARK theme even if supplied in baseArchitecture
    const noDarkSpec = makeSpec({ themeMode: 'LIGHT', visualStatements: ['No dark mode'] });
    const noDarkDdr = makeDdr({
      spec: noDarkSpec,
      directions: ['VDIR-SWISS'],
      preservedExclusions: ['No dark mode'],
    });
    const baseWithDark = {
      ...buildTokenArchitectureFromDecision(noDarkDdr, { sourceSpecification: noDarkSpec }),
      categories: {
        ...buildTokenArchitectureFromDecision(noDarkDdr, { sourceSpecification: noDarkSpec })
          .categories,
        themes: [
          {
            themeId: 'light-base',
            label: 'Light',
            mode: 'light' as const,
            polarity: 'light' as const,
            isBase: true,
            description: 'Base light.',
            overrides: {},
          },
          {
            themeId: 'dark-sneak',
            label: 'Dark',
            mode: 'dark' as const,
            polarity: 'dark' as const,
            isBase: false,
            description: 'Sneaky dark.',
            overrides: {},
          },
        ],
      },
    };
    const graphCheck = assembleCanonicalTokenGraph(noDarkDdr, {
      sourceSpecification: noDarkSpec,
      baseArchitecture: baseWithDark,
    });
    expect(graphCheck.authorizedThemeIds).toEqual(['light-base']);
    expect(graphCheck.warnings.some((w) => w.includes('dark-sneak'))).toBe(true);

    const blockedDdr = makeDdr({
      spec: sys.spec,
      directions: [],
      outcome: 'NO_SELECTION_NO_VIABLE',
    });
    expect(() => exportDesignSystem(blockedDdr, { sourceSpecification: sys.spec })).toThrowError(
      UIForgeError,
    );
  });
});

describe('Phase 09.7 — Consistency Validator (Contract 44) & Multi-Page E2E Integration', () => {
  it('detects all 7 consistency categories + motion bypasses while avoiding false positives & preserving semantic duplicates', () => {
    const sys = makeFullSystem({
      themeMode: 'LIGHT',
      preservedExclusions: ['No dark mode', 'No animations'],
      visualStatements: ['No dark mode allowed', 'Static UI only'],
    });
    const exp = exportDesignSystem(sys.ddr, {
      sourceSpecification: sys.spec,
      typographySystem: sys.typographySystem,
      colorSystem: sys.colorSystem,
      layoutSystem: sys.layoutSystem,
      motionSystem: sys.motionSystem,
      tailwindTarget: 'v4',
    });

    // Clean stylesheet with comments, SVG IDs, legitimate circle/pill radii, fluid clamp(), and var() refs
    const cleanReport = validateProjectConsistency({
      graph: exp.graph,
      files: [
        {
          path: 'src/clean.css',
          content: `
            /* Comment with fake color #ff00aa and padding: 19px should be ignored! */
            .avatar { border-radius: 50%; background-color: var(--semantic-surface-canvas); }
            .pill { border-radius: 9999px; padding: clamp(1rem, 2vw, 2rem); }
            .card {
              color: var(--semantic-foreground-primary);
              border-color: var(--semantic-border-subtle);
              padding: var(--semantic-layout-card-padding);
              border-radius: 0px;
            }
          `,
        },
        {
          path: 'src/CleanPage.tsx',
          content: `
            // #123456 inside comment must be ignored
            export function CleanPage() {
              const svgId = 'icon-#deadbe';
              return <div id={svgId} className="bg-surface-canvas p-4">Hello</div>;
            }
          `,
        },
      ],
    });
    expect(ConsistencyValidationReportSchema.safeParse(cleanReport).success).toBe(true);
    expect(cleanReport.summary.errorCount).toBe(0);
    expect(cleanReport.readinessStatus).toBe('CONSISTENT');

    // Intentionally broken multi-source fixture covering ALL 7 targets + dynamic + unsupported
    const approvedCanvasHex = String(
      exp.graph.entryByPath.get('semantic.surface.canvas')!.resolvedValue,
    );
    const brokenReport = validateProjectConsistency({
      graph: exp.graph,
      exportedFiles: exp.files,
      approvedExceptions: [
        { category: 'unapproved-color', observedValue: '#00aa55', reason: 'Partner logo color.' },
      ],
      files: [
        {
          path: 'src/bad.css',
          content: `
            .btn {
              background-color: #ff12ab;
              color: ${approvedCanvasHex};
              padding: 19px;
              font-size: 17px;
              font-weight: 550;
              font-family: "Comic Papyrus Custom", sans-serif;
              border-radius: 13px;
              transition: all 300ms ease;
              --semantic-layout-target-min: 18px !important;
            }
            .logo { color: #00aa55; }
            .dynamic { padding: calc(var(--semantic-space-stack-md) + 1rem); }
            [data-theme="dark"] .btn { background-color: #111111; }
          `,
        },
        {
          path: 'src/BadPage.tsx',
          content: `
            export function BadPage({ pad }: { pad: string }) {
              return <div className="bg-[#991122] p-[23px] rounded-[7px]" style={{ padding: pad }}>Bad</div>;
            }
          `,
        },
        {
          path: 'src/legacy.scss',
          content: `$x: 12px; .box { margin: $x; }`,
        },
      ],
    });

    const cats = new Set(brokenReport.findings.map((f) => f.category));
    expect(brokenReport.readinessStatus).toBe('VIOLATIONS_FOUND');
    expect(brokenReport.summary.nonCompensableBlocked).toBe(true);
    expect(brokenReport.coverage.completeCoverage).toBe(false);
    expect(brokenReport.summary.staticConformancePercent).toBeLessThan(100);
    expect(cats.has('unapproved-color')).toBe(true);
    expect(cats.has('inconsistent-spacing')).toBe(true);
    expect(cats.has('typography-drift')).toBe(true);
    expect(cats.has('radius-inconsistency')).toBe(true);
    expect(cats.has('theme-mismatch')).toBe(true);
    expect(cats.has('component-token-override')).toBe(true);
    expect(
      brokenReport.findings.some(
        (f) =>
          f.category === 'component-token-override' && f.expectedTokenOrRule?.includes('SC 2.5.8'),
      ),
    ).toBe(true);
    expect(cats.has('motion-violation')).toBe(true);
    expect(cats.has('unresolved-analysis')).toBe(true);

    // Approved literal missing var() flagged as safeAutoFix=true INFO
    expect(
      brokenReport.findings.some(
        (f) => f.category === 'unapproved-color' && f.safeAutoFix === true && f.severity === 'INFO',
      ),
    ).toBe(true);
    // Approved exception preserved without error
    expect(
      brokenReport.findings.some(
        (f) => f.category === 'unapproved-color' && f.status === 'APPROVED_EXCEPTION',
      ),
    ).toBe(true);
    // Dynamic expression honestly reported AMBIGUOUS_DYNAMIC
    expect(brokenReport.findings.some((f) => f.status === 'AMBIGUOUS_DYNAMIC')).toBe(true);
    expect(renderConsistencyReportMarkdown(brokenReport)).toContain(brokenReport.reportId);

    // Duplicate primitive check (PH09.7-03): preserves distinct semantic aliases, flags duplicate primitives!
    const dupPrimEntries = [
      ...exp.graph.entries,
      {
        ...exp.graph.entries[0]!,
        token: {
          ...exp.graph.entries[0]!.token,
          id: 'TOK-PRI-DUP-TEST',
          path: 'primitive.space.duplicate-test',
          tier: 'primitive' as const,
          $type: 'dimension' as const,
          $value: '16px',
        },
        varName: '--primitive-space-duplicate-test',
        resolvedValue: '16px',
      },
      {
        ...exp.graph.entries[0]!,
        token: {
          ...exp.graph.entries[0]!.token,
          id: 'TOK-PRI-DUP-TEST-REM',
          path: 'primitive.space.duplicate-test-rem',
          tier: 'primitive' as const,
          $type: 'dimension' as const,
          $value: '1rem',
        },
        varName: '--primitive-space-duplicate-test-rem',
        resolvedValue: '1rem',
      },
    ];
    const dups = detectDuplicatePrimitives({ ...exp.graph, entries: dupPrimEntries });
    expect(dups.some((d) => d.category === 'duplicate-token-value')).toBe(true);
    // Distinct semantic aliases sharing value must NEVER appear in duplicate-token-value findings
    expect(dups.every((d) => !d.observedValue.includes('semantic.'))).toBe(true);
  });

  it('end-to-end Phase 09 completion gate: exports one design system, compiles 3 pages (Dashboard, Docs, Settings), injects & detects all 7 consistency issues, then passes after restore', () => {
    const sys = makeFullSystem({ directions: ['VDIR-SWISS', 'VDIR-TECHNICAL'] });
    const exported = exportDesignSystem(sys.ddr, {
      sourceSpecification: sys.spec,
      baseArchitecture: sys.baseArchitecture,
      typographySystem: sys.typographySystem,
      colorSystem: sys.colorSystem,
      layoutSystem: sys.layoutSystem,
      motionSystem: sys.motionSystem,
      projectAnalysis: makePa('tailwind', 'v4'),
    });

    const cleanSharedCss = `
      .app-shell {
        background-color: var(--semantic-surface-canvas);
        color: var(--semantic-foreground-primary);
        padding: var(--semantic-layout-container-padding);
        gap: var(--semantic-layout-gutter);
      }
      .control-btn {
        border-color: var(--semantic-border-subtle);
        border-radius: 0px;
        padding: var(--semantic-space-stack-sm);
        transition: opacity var(--motion-duration-micro) var(--motion-easing-ease-out);
      }
    `;
    const pages = [
      {
        path: 'src/DashboardPage.ts',
        content: `import { cssVars } from './tokens.js';\nexport const dashboardStyles = { bg: cssVars['semantic.surface.canvas'], fg: cssVars['semantic.foreground.primary'] };\n`,
      },
      {
        path: 'src/DocsPage.ts',
        content: `import { getCssVar } from './tokens.js';\nexport const docsStyles = { bg: getCssVar('semantic.surface.canvas'), pad: getCssVar('semantic.layout.container-padding') };\n`,
      },
      {
        path: 'src/SettingsPage.ts',
        content: `import { cssVars, themes } from './tokens.js';\nexport const settingsStyles = { border: cssVars['semantic.border.subtle'], themeCount: Object.keys(themes).length };\n`,
      },
    ];

    // Compile tokens.ts + all 3 pages together via real TypeScript compiler!
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'uiforge-e2e-3pages-'));
    try {
      fs.writeFileSync(path.join(tmpDir, 'tokens.ts'), exported.files['tokens.ts']!, 'utf8');
      for (const p of pages) {
        fs.writeFileSync(path.join(tmpDir, path.basename(p.path)), p.content, 'utf8');
      }
      fs.writeFileSync(
        path.join(tmpDir, 'tsconfig.json'),
        JSON.stringify({
          compilerOptions: {
            target: 'ES2022',
            module: 'NodeNext',
            moduleResolution: 'NodeNext',
            strict: true,
            noEmit: true,
            skipLibCheck: true,
          },
          include: ['*.ts'],
        }),
        'utf8',
      );
      const tscBin = path.resolve(process.cwd(), 'node_modules/typescript/bin/tsc');
      execFileSync(process.execPath, [tscBin, '-p', path.join(tmpDir, 'tsconfig.json')], {
        stdio: 'pipe',
      });
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }

    // Step 8: Clean consistency pass across all 3 pages + shared CSS
    const cleanCheck = validateProjectConsistency({
      graph: exported.graph,
      exportedFiles: exported.files,
      files: [{ path: 'src/shared.css', content: cleanSharedCss }, ...pages],
    });
    expect(cleanCheck.summary.errorCount).toBe(0);
    expect(cleanCheck.readinessStatus).toBe('CONSISTENT');

    // Step 9–10: Inject controlled violations and verify detection
    const dirtyCss =
      cleanSharedCss +
      `\n.broken { color: #12ab34; margin: 17px; font-size: 19px; border-radius: 9px; --semantic-surface-canvas: #abcdef !important; transition: all 200ms; }\n`;
    const dirtyCheck = validateProjectConsistency({
      graph: exported.graph,
      exportedFiles: exported.files,
      files: [{ path: 'src/shared.css', content: dirtyCss }, ...pages],
    });
    expect(dirtyCheck.readinessStatus).toBe('VIOLATIONS_FOUND');
    expect(dirtyCheck.findings.some((f) => f.category === 'unapproved-color')).toBe(true);
    expect(dirtyCheck.findings.some((f) => f.category === 'inconsistent-spacing')).toBe(true);
    expect(dirtyCheck.findings.some((f) => f.category === 'typography-drift')).toBe(true);
    expect(dirtyCheck.findings.some((f) => f.category === 'radius-inconsistency')).toBe(true);
    expect(dirtyCheck.findings.some((f) => f.category === 'component-token-override')).toBe(true);
    expect(dirtyCheck.findings.some((f) => f.category === 'motion-violation')).toBe(true);

    // Step 11–12: Restore clean CSS and verify passing state again
    const restoredCheck = validateProjectConsistency({
      graph: exported.graph,
      exportedFiles: exported.files,
      files: [{ path: 'src/shared.css', content: cleanSharedCss }, ...pages],
    });
    expect(restoredCheck.readinessStatus).toBe('CONSISTENT');
    expect(restoredCheck.summary.errorCount).toBe(0);
  });

  it('respects brownfield approved values without false-positive violations', () => {
    const sys = makeFullSystem();
    const exp = exportDesignSystem(sys.ddr, {
      sourceSpecification: sys.spec,
      colorSystem: sys.colorSystem,
    });
    const report = validateProjectConsistency({
      graph: exp.graph,
      brownfieldApprovedValues: ['#334455', '18px'],
      files: [
        {
          path: 'src/legacy.css',
          content: `.legacy { color: #334455; padding: 18px; }`,
        },
      ],
    });
    expect(report.summary.errorCount).toBe(0);
    expect(report.provenance.brownfieldBaselineUsed).toBe(true);
  });

  it(
    'forensic regressions: nested theme rebinding, @theme inline, zero-motion CSS safety, Windows reserved paths, gradient multi-color, alpha safety, structural radii, and theme block parity',
    { timeout: 15000 },
    () => {
      const sys = makeFullSystem();
      const exp = exportDesignSystem(sys.ddr, {
        sourceSpecification: sys.spec,
        baseArchitecture: sys.baseArchitecture,
        typographySystem: sys.typographySystem,
        colorSystem: sys.colorSystem,
        layoutSystem: sys.layoutSystem,
        motionSystem: sys.motionSystem,
        tailwindTarget: 'v4',
      });

      // 1. Nested [data-theme="dark"] rebinds component aliases & @theme inline used
      expect(exp.files['tailwind-theme.css']).toContain('@theme inline {');
      expect(exp.files['tokens.css']).not.toMatch(/@container[^{]+\{\s*:root\s*\{/);
      // DEF-EXP-04: un-superseded C38 semantic tokens must inherit dark overrides (never white card + light text)
      const darkBlock = /\[data-theme="dark"\][^}]*\}/.exec(exp.files['themes.css'])?.[0] ?? '';
      expect(darkBlock).toContain('--semantic-surface-card:');
      expect(darkBlock).toContain('--component-card-default-surface:');
      expect(darkBlock).toContain('--semantic-action-primary:');

      // 2. Zero-motion CSS includes hard animation/transition/delay/loop/scroll-behavior safety
      const zmSys = makeFullSystem({
        themeMode: 'LIGHT',
        preservedExclusions: ['No animations'],
        visualStatements: ['No animations allowed'],
      });
      const zmExp = exportDesignSystem(zmSys.ddr, {
        sourceSpecification: zmSys.spec,
        motionSystem: zmSys.motionSystem,
      });
      expect(zmExp.files['tokens.css']).toContain('animation-duration: 0ms !important;');
      expect(zmExp.files['tokens.css']).toContain('scroll-behavior: auto !important;');

      // 3. Windows reserved names & case-insensitive collisions blocked
      const winPlan = planSafeExportWrites(
        { ...exp, files: { 'CON.css': ':root{}', nul: 'x', 'Tokens.css': 'a', 'tokens.css': 'b' } },
        os.tmpdir(),
      );
      expect(winPlan.safeToApply).toBe(false);
      expect(winPlan.errors.length).toBeGreaterThanOrEqual(3);
      expect(winPlan.collisions).toContain('Tokens.css');

      // 4. Translucent rgba(..., 0.25) never auto-replaced with opaque approved hex
      const alphaRep = validateProjectConsistency({
        graph: exp.graph,
        checkDuplicatePrimitives: false,
        files: [
          { path: 'src/alpha.css', content: '.o { background-color: rgba(249, 250, 251, 0.25); }' },
        ],
      });
      const alphaF = alphaRep.findings.find((f) => f.category === 'unapproved-color');
      expect(alphaF?.severity).toBe('ERROR');
      expect(alphaF?.safeAutoFix).toBe(false);

      // 5. Gradient reports BOTH unapproved colors distinctly
      const gradRep = validateProjectConsistency({
        graph: exp.graph,
        checkDuplicatePrimitives: false,
        files: [
          {
            path: 'src/grad.css',
            content: '.hero { background: linear-gradient(90deg, #ff11aa, #22cc88); }',
          },
        ],
      });
      expect(gradRep.findings.filter((f) => f.category === 'unapproved-color')).toHaveLength(2);

      // 6. Structural containers reject blind 50%/9999px radii while avatars/pills stay allowed
      const radRep = validateProjectConsistency({
        graph: exp.graph,
        checkDuplicatePrimitives: false,
        files: [
          {
            path: 'src/rad.css',
            content:
              '.data-table { border-radius: 50%; } .card-panel { border-radius: 9999px; } .avatar { border-radius: 50%; } .pill { border-radius: 9999px; }',
          },
        ],
      });
      expect(radRep.findings.filter((f) => f.category === 'radius-inconsistency')).toHaveLength(2);

      // 7. Cross-theme parity inside stylesheet flags missing override in [data-theme="dark"]
      const parityRep = validateProjectConsistency({
        graph: exp.graph,
        checkDuplicatePrimitives: false,
        files: [
          {
            path: 'src/t.css',
            content:
              '[data-theme="light"] { --semantic-surface-canvas: #fafaf9; --semantic-foreground-primary: #141413; }\n' +
              '[data-theme="dark"] { --semantic-surface-canvas: #141413; }\n',
          },
        ],
      });
      expect(
        parityRep.findings.some(
          (f) =>
            f.category === 'theme-mismatch' &&
            f.observedValue.includes('--semantic-foreground-primary'),
        ),
      ).toBe(true);
    },
  );

  it(
    'verifies cross-format semantic equivalence across CSS, TypeScript, DTCG 2025.10, and Tailwind v4 plus labelled FP/FN metrics',
    { timeout: 15000 },
    () => {
      const sys = makeFullSystem({ directions: ['VDIR-EDITORIAL'], category: 'editorial' });
      const exp = exportDesignSystem(sys.ddr, {
        sourceSpecification: sys.spec,
        baseArchitecture: sys.baseArchitecture,
        typographySystem: sys.typographySystem,
        colorSystem: sys.colorSystem,
        layoutSystem: sys.layoutSystem,
        motionSystem: sys.motionSystem,
        projectAnalysis: makePa('tailwind', 'v4'),
      });

      // Cross-format semantic equivalence check for representative tokens
      const dtcg = JSON.parse(exp.files['design-tokens.tokens.json']!) as Record<
        string,
        Record<string, unknown>
      >;
      const space4 = (dtcg.primitive as Record<string, Record<string, unknown>>).space!['4'] as {
        $value: { value: number; unit: string };
      };
      expect(exp.files['tokens.css']).toContain(
        `--primitive-space-4: ${space4.$value.value}${space4.$value.unit};`,
      );
      expect(exp.files['tokens.ts']).toContain(
        `"primitive.space.4": "${space4.$value.value}${space4.$value.unit}"`,
      );
      expect(exp.files['tailwind-theme.css']).toContain('--spacing-4: var(--primitive-space-4);');

      // Labelled small fixture FP/FN check (explicitly bounded, NOT universal accuracy!)
      const labelledCases: Array<{ css: string; expectViolation: boolean; category?: string }> = [
        { css: '.a { color: #123456; }', expectViolation: true, category: 'unapproved-color' },
        { css: '.b { color: var(--semantic-foreground-primary); }', expectViolation: false },
        { css: '.c { padding: 19px; }', expectViolation: true, category: 'inconsistent-spacing' },
        { css: '.d { padding: 1.5em; }', expectViolation: false }, // context-dependent unit skipped
        {
          css: '.e { border-radius: 13px; }',
          expectViolation: true,
          category: 'radius-inconsistency',
        },
        { css: '.f { border-radius: 9999px; }', expectViolation: false }, // pill
        { css: '.g { border-radius: 50%; }', expectViolation: false }, // circle
        {
          css: '.h { transition: all 150ms; }',
          expectViolation: true,
          category: 'motion-violation',
        },
        {
          css: '/* color: #ff0000; padding: 13px; */ .i { display: block; }',
          expectViolation: false,
        }, // comment ignored
        { css: '.j { font-weight: 550; }', expectViolation: true, category: 'typography-drift' },
      ];
      let tp = 0;
      let tn = 0;
      let fp = 0;
      let fn = 0;
      for (const [idx, c] of labelledCases.entries()) {
        const r = validateProjectConsistency({
          graph: exp.graph,
          checkDuplicatePrimitives: false,
          files: [{ path: `src/case-${idx}.css`, content: c.css }],
        });
        const flagged = c.category
          ? r.findings.some((f) => f.category === c.category && f.status === 'CONFIRMED_VIOLATION')
          : r.summary.confirmedViolations > 0;
        if (c.expectViolation && flagged) tp++;
        else if (!c.expectViolation && !flagged) tn++;
        else if (!c.expectViolation && flagged) fp++;
        else fn++;
      }
      expect({ tp, tn, fp, fn }).toEqual({ tp: 5, tn: 5, fp: 0, fn: 0 });
    },
  );
});
