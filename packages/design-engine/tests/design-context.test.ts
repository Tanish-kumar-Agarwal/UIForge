import * as fs from 'node:fs';
import * as path from 'node:path';
import { describe, it, expect } from 'vitest';
import {
  DesignContextSchema,
  ProjectAnalysisResultSchema,
  UIForgeError,
  type ProductSpecification,
  type ProjectAnalysisResult,
} from '@uiforge/contracts';
import {
  RequirementIntelligenceEngine,
  analyzeDesignContext,
  renderDesignContextMarkdown,
} from '../src/index.js';

const REPO_ROOT = path.resolve(import.meta.dirname, '..', '..', '..');

function loadPhase05EvidenceIds(): Set<string> {
  const evRaw = JSON.parse(
    fs.readFileSync(
      path.join(REPO_ROOT, 'research/phase-05/06-research-and-evidence/EVIDENCE-REGISTER.json'),
      'utf8',
    ),
  ) as { evidence: Array<{ id: string }> };
  return new Set(evRaw.evidence.map((e) => e.id));
}

function makeProjectAnalysis(overrides?: {
  name?: string;
  status?: 'SUCCESS' | 'PARTIAL' | 'FAILED';
  limitsHit?: string[];
  primaryEngine?:
    'tailwind' | 'css-modules' | 'sass' | 'styled-components' | 'vanilla-css' | 'unknown';
  tailwindVersion?: 'v3' | 'v4' | 'none';
  routesCount?: number;
  componentsCount?: number;
  testFrameworks?: string[];
  linters?: string[];
  hasTestScript?: boolean;
  detectedDesignSystems?: string[];
  hasDesignTokens?: boolean;
  tokenCount?: number;
  dtcgFiles?: number;
  directDeps?: Record<string, string>;
  fonts?: Array<{
    family: string;
    source: 'next-font' | 'css-font-family' | 'font-face' | 'tailwind-theme';
    usageStatus: 'declared' | 'imported' | 'asset-only' | 'referenced';
    confidence: 'CONFIRMED' | 'PROBABLE' | 'UNKNOWN';
  }>;
  divButtonsCount?: number;
  imagesWithoutAltCount?: number;
  buttonsWithoutTypeCount?: number;
  inputsWithoutLabelCount?: number;
}): ProjectAnalysisResult {
  const routesCount = overrides?.routesCount ?? 10;
  const componentsCount = overrides?.componentsCount ?? 18;
  const tokenCount = overrides?.tokenCount ?? 24;
  const dtcgFiles = overrides?.dtcgFiles ?? 1;

  return ProjectAnalysisResultSchema.parse({
    $schema: 'https://schemas.uiforge.dev/v1/project-analysis.json',
    execution: {
      analysisId: '123e4567-e89b-12d3-a456-426614174000',
      timestamp: '2026-12-30T12:00:00.000Z',
      durationMs: 120,
      analyzerVersion: '0.1.0',
    },
    analysis: {
      projectIdentity: {
        name: overrides?.name ?? 'acme-ledger-web',
        framework: {
          name: 'next',
          version: '15.1.0',
          versionSource: 'exact-dependency',
          router: 'app-router',
          confidence: 'CONFIRMED',
          evidence: ['next.config.ts'],
        },
        language: { primary: 'typescript', hasTsConfig: true, strictMode: true },
        runtime: { detected: 'node', confidence: 'CONFIRMED' },
        packageManager: { name: 'pnpm', lockfilePresent: true, lockfilePath: 'pnpm-lock.yaml' },
        workspace: {
          isMonorepo: false,
          type: 'none',
          rootPath: '/workspace/acme',
          packagesCount: 1,
        },
      },
      dependencies: {
        direct: overrides?.directDeps ?? { next: '15.1.0', react: '19.0.0', tailwindcss: '4.0.0' },
        devDependencies: { vitest: '3.0.0', eslint: '9.0.0' },
        scripts: {
          build: 'next build',
          ...(overrides?.hasTestScript === false ? {} : { test: 'vitest run' }),
        },
        tools: {
          buildTools: ['next'],
          testFrameworks: overrides?.testFrameworks ?? ['vitest'],
          linters: overrides?.linters ?? ['eslint'],
        },
      },
      architecture: {
        routes: Array.from({ length: routesCount }, (_, i) => ({
          routePath: i === 0 ? '/' : `/section-${i}`,
          filePath: i === 0 ? 'app/page.tsx' : `app/section-${i}/page.tsx`,
          type: 'page' as const,
          routerType: 'app-router' as const,
          hasDynamicSegments: false,
        })),
        components: Array.from({ length: componentsCount }, (_, i) => ({
          name: `Component${i}`,
          filePath: `components/Component${i}.tsx`,
          exportType: 'named' as const,
          renderedComponents: [],
          importedModules: [],
          hasInlineStyles: false,
          usesCssClasses: true,
        })),
        styling: {
          primaryEngine: overrides?.primaryEngine ?? 'tailwind',
          tailwindVersion: overrides?.tailwindVersion ?? 'v4',
          cssVariablesCount: tokenCount,
          cssFiles: ['app/globals.css'],
          hasDesignTokens: overrides?.hasDesignTokens ?? true,
          tokenFiles: dtcgFiles > 0 ? ['tokens/design.tokens.json'] : [],
          tokenDetails: {
            cssVariables: tokenCount,
            tailwindThemeTokens: 12,
            totalTokensDetected: tokenCount,
            byCategory: {
              color: Math.max(0, Math.floor(tokenCount / 2)),
              typography: 4,
              spacing: 4,
              sizing: 0,
              radius: 2,
              shadow: 0,
              other: Math.max(0, tokenCount - Math.floor(tokenCount / 2) - 10),
            },
            files:
              dtcgFiles > 0
                ? [
                    {
                      filePath: 'tokens/design.tokens.json',
                      format: 'dtcg-json' as const,
                      status: 'dtcg-compatible' as const,
                      tokenCount,
                      categories: {
                        color: 12,
                        typography: 4,
                        spacing: 4,
                        sizing: 0,
                        radius: 2,
                        shadow: 0,
                        other: 2,
                      },
                    },
                  ]
                : [],
          },
          fonts: overrides?.fonts ?? [
            {
              family: 'Inter',
              source: 'next-font',
              location: { filePath: 'app/layout.tsx', line: 3 },
              confidence: 'CONFIRMED',
              usageStatus: 'imported',
            },
            {
              family: 'JetBrains Mono',
              source: 'css-font-family',
              location: { filePath: 'app/globals.css', line: 18 },
              confidence: 'PROBABLE',
              usageStatus: 'declared',
            },
          ],
          iconLibraries: ['lucide-react'],
          detectedDesignSystems: overrides?.detectedDesignSystems ?? ['shadcn/ui'],
        },
      },
      signals: {
        responsive: {
          hasViewportMeta: true,
          mediaQueriesCount: 4,
          containerQueriesCount: 2,
          responsiveUtilityClassesCount: 42,
        },
        accessibility: {
          ariaAttributesCount: 18,
          explicitRolesCount: 6,
          semanticElementsCount: 24,
          buttonsWithoutTypeCount: overrides?.buttonsWithoutTypeCount ?? 2,
          imagesWithoutAltCount: overrides?.imagesWithoutAltCount ?? 1,
          divButtonsCount: overrides?.divButtonsCount ?? 1,
          inputsWithoutLabelCount: overrides?.inputsWithoutLabelCount ?? 0,
        },
        designTokens: {
          colorLiteralsCount: 7,
          spacingLiteralsCount: 5,
          typographyLiteralsCount: 2,
          samples: ['#1a2b3c'],
        },
      },
      git: { isGitRepository: true, currentBranch: 'main', isWorktreeDirty: false },
      coverage: {
        totalFilesFound: 120,
        totalFilesScanned: overrides?.status === 'PARTIAL' ? 40 : 120,
        totalDirectoriesScanned: 16,
        skippedFiles:
          overrides?.status === 'PARTIAL'
            ? [{ filePath: 'packages/legacy/big.css', reason: 'EXCEEDS_FILE_SIZE' as const }]
            : [],
        limitsHit: overrides?.limitsHit ?? [],
      },
      findings: [],
      recommendations: [],
      warnings: [],
      status: overrides?.status ?? 'SUCCESS',
    },
  });
}

async function buildSpec(
  input: string | Record<string, unknown>,
  projectAnalysis?: ProjectAnalysisResult,
  clarificationAnswers?: Array<{
    questionId: string;
    answer: string;
    status?: 'ANSWERED' | 'DEFERRED' | 'REJECTED';
  }>,
): Promise<ProductSpecification> {
  const engine = new RequirementIntelligenceEngine();
  const reqResult = await engine.analyze({
    input: input as never,
    projectAnalysis,
    clarificationAnswers,
  });
  return engine.buildProductSpecification(reqResult).specification;
}

describe('Phase 08.2 — Design Context Intelligence', () => {
  const evidenceSet = loadPhase05EvidenceIds();

  it('01: produces schema-valid, deterministic, deeply frozen Contract 33 output across all 9 dimensions', async () => {
    const engine = new RequirementIntelligenceEngine();
    const spec = await buildSpec(
      'Build an e-commerce store for handcrafted ceramic tableware with catalog search, filtering, cart, and checkout.',
    );

    const ctxA = engine.analyzeDesignContext(spec);
    const ctxB = analyzeDesignContext(spec);

    expect(DesignContextSchema.parse(ctxA)).toEqual(ctxA);
    expect(JSON.stringify(ctxA)).toBe(JSON.stringify(ctxB));
    expect(Object.keys(ctxA.dimensions).sort()).toEqual([
      'accessibilityRequirements',
      'audience',
      'brandIdentity',
      'contentVolume',
      'conversionGoal',
      'existingVisualIdentity',
      'industry',
      'interactionComplexity',
      'productMaturity',
    ]);
    expect(Object.isFrozen(ctxA)).toBe(true);
    expect(Object.isFrozen(ctxA.dimensions.industry)).toBe(true);
    expect(Object.isFrozen(ctxA.dimensions.accessibilityRequirements.normativeRequirements)).toBe(
      true,
    );
    expect(() => {
      (ctxA.dimensions.industry as unknown as Record<string, unknown>).primaryIndustry = 'hacked';
    }).toThrow();
  });

  it('02: handles vague greenfield one-liner honestly with zero fabricated demographics, KPIs, maturity, or brownfield tokens', async () => {
    const spec = await buildSpec('Build me a website for my clothing business.');
    const ctx = analyzeDesignContext(spec);

    expect(ctx.mode).toBe('GREENFIELD');
    expect(ctx.dimensions.productMaturity.stage).toBe('UNKNOWN');
    expect(ctx.dimensions.productMaturity.isUncertain).toBe(true);
    expect(ctx.dimensions.conversionGoal.statedMeasurableCriteria).toEqual([]);
    expect(ctx.dimensions.audience.fabricationGuard).toMatch(/Zero fabricated demographics/i);
    expect(ctx.dimensions.conversionGoal.fabricationGuard).toMatch(/Zero fabricated KPIs/i);
    expect(ctx.dimensions.existingVisualIdentity.status).toBe('NOT_APPLICABLE_GREENFIELD');
    expect(ctx.dimensions.existingVisualIdentity.preservationRequired).toBe(false);
    expect(ctx.dimensions.existingVisualIdentity.declaredFonts).toEqual([]);
    expect(ctx.dimensions.brandIdentity.status).toBe('UNKNOWN');
    expect(ctx.dimensions.brandIdentity.unresolvedQuestions.length).toBeGreaterThan(0);
    expect(ctx.provenanceSummary.unknownCount).toBeGreaterThanOrEqual(2);
  });

  it('03: supports multi-industry context with conditional regulatory inference and anti-stereotype guards', async () => {
    const spec = await buildSpec(
      'Build a fintech editorial publication and treasury dashboard for corporate finance teams.',
    );
    const ctx = analyzeDesignContext(spec);

    expect(ctx.dimensions.industry.primaryIndustry).toBeDefined();
    expect(ctx.dimensions.industry.antiStereotypeGuard).toMatch(/blue|cliché|template/i);
    // Inferred regulations must NEVER be marked VERIFIED_FACT when not explicitly mentioned
    for (const reg of ctx.dimensions.industry.regulatoryConsiderations) {
      expect(reg.factStatus).toBe('CONTEXTUAL_INFERENCE');
    }
    if (ctx.dimensions.industry.isMultiIndustry) {
      expect(ctx.dimensions.industry.status).toBe('MULTI_INDUSTRY');
      expect(
        ctx.dimensions.industry.implications.some((imp) => /hybrid/i.test(imp.implication)),
      ).toBe(true);
    }
  });

  it('04: distinguishes explicitly mentioned regulations (VERIFIED_FACT) from inferred category risks', async () => {
    const spec = await buildSpec(
      'Build a healthcare patient portal requiring HIPAA compliance, GDPR consent, and appointment scheduling.',
    );
    const ctx = analyzeDesignContext(spec);

    const hipaa = ctx.dimensions.industry.regulatoryConsiderations.find((r) =>
      r.regulation.includes('HIPAA'),
    );
    const gdpr = ctx.dimensions.industry.regulatoryConsiderations.find((r) =>
      r.regulation.includes('GDPR'),
    );
    expect(hipaa?.factStatus).toBe('VERIFIED_FACT');
    expect(gdpr?.factStatus).toBe('VERIFIED_FACT');
  });

  it('05: preserves explicit prohibitions and polarity without triggering negated capabilities', async () => {
    const spec = await buildSpec(
      'Build a developer documentation website. No payments. Do not use Tailwind. Avoid dark mode. Exclude testimonials.',
    );
    const ctx = analyzeDesignContext(spec);

    expect(ctx.dimensions.interactionComplexity.capabilities.hasPayments).toBe(false);
    expect(ctx.preservedConstraints.explicitExclusions.length).toBeGreaterThanOrEqual(2);
    expect(ctx.preservedConstraints.explicitExclusions.some((e) => /tailwind/i.test(e))).toBe(true);
    expect(ctx.directionPreparation.explicitAvoidances.some((a) => /dark mode/i.test(a))).toBe(
      true,
    );
    expect(ctx.dimensions.brandIdentity.explicitAvoidances.some((a) => /dark mode/i.test(a))).toBe(
      true,
    );
  });

  it('06: handles unconventional unknown domains and specialist audiences without rigid pruning or demographics', async () => {
    const spec = await buildSpec(
      'Build an internal case timeline workspace for maritime lawyers with document annotations and keyboard shortcuts.',
    );
    const ctx = analyzeDesignContext(spec);

    expect(ctx.dimensions.audience.primaryRoles.join(' ').toLowerCase()).toMatch(/lawyer/);
    expect(ctx.dimensions.audience.fabricationGuard).toMatch(/Zero fabricated demographics/i);
    if (ctx.dimensions.industry.isUnconventionalOrUnknown) {
      expect(ctx.dimensions.industry.status).toBe('UNKNOWN');
      expect(ctx.dimensions.industry.implications[0]?.directionGuidanceHint).toMatch(
        /Do not filter out visual directions solely by industry/i,
      );
    }
  });

  it('07: detects cross-dimension conflicts and nuanced trade-offs across specs and brownfield evidence', async () => {
    // 7a: GREENFIELD spec paired with Phase 06 ProjectAnalysisResult
    const greenSpec = await buildSpec('Build a new marketing website for our studio.');
    const pa = makeProjectAnalysis({
      name: 'existing-site',
      primaryEngine: 'tailwind',
      directDeps: { react: '19.0.0', tailwindcss: '4.0.0' },
    });
    const ctxGreenConflict = analyzeDesignContext(greenSpec, { projectAnalysis: pa });
    expect(
      ctxGreenConflict.crossDimensionAnalysis.conflicts.some((c) => /GREENFIELD/i.test(c.summary)),
    ).toBe(true);

    // 7b: USER_PROHIBITED technology already in brownfield codebase
    const prohibitedSpec = await buildSpec(
      'Add a billing settings page to the existing app. Do not use Tailwind.',
      pa,
    );
    const ctxTechConflict = analyzeDesignContext(prohibitedSpec, { projectAnalysis: pa });
    expect(
      ctxTechConflict.crossDimensionAnalysis.conflicts.some(
        (c) => c.severity === 'CRITICAL' && /tailwind/i.test(c.summary),
      ),
    ).toBe(true);

    // 7c: REDESIGN + preserveExistingIdentity === true
    const redesignSpecBase = await buildSpec(
      'Redesign our enterprise SaaS dashboard from scratch with a calm editorial feel.',
      pa,
    );
    const redesignConflictSpec: ProductSpecification = {
      ...redesignSpecBase,
      productContext: { ...redesignSpecBase.productContext, engagementMode: 'REDESIGN' },
      visualConstraints: { ...redesignSpecBase.visualConstraints, preserveExistingIdentity: true },
    };
    const ctxRedesignConflict = analyzeDesignContext(redesignConflictSpec, { projectAnalysis: pa });
    expect(
      ctxRedesignConflict.crossDimensionAnalysis.conflicts.some(
        (c) => /REDESIGN/i.test(c.summary) && /preserveExistingIdentity/i.test(c.summary),
      ),
    ).toBe(true);

    // 7d: DARK themeMode + avoid dark mode
    const themeBase = await buildSpec('Build a developer tool. Avoid dark mode.');
    const themeConflictSpec: ProductSpecification = {
      ...themeBase,
      visualConstraints: { ...themeBase.visualConstraints, themeMode: 'DARK' },
    };
    const ctxThemeConflict = analyzeDesignContext(themeConflictSpec);
    expect(
      ctxThemeConflict.crossDimensionAnalysis.conflicts.some(
        (c) => c.severity === 'CRITICAL' && /themeMode/i.test(c.summary),
      ),
    ).toBe(true);

    // 7e: Playful tone in healthcare -> nuanced trade-off, not rigid ban
    const healthcarePlayful = await buildSpec(
      'Build a playful healthcare clinic appointment app for patients with clear reminders.',
    );
    const ctxHc = analyzeDesignContext(healthcarePlayful);
    expect(ctxHc.crossDimensionAnalysis.tradeOffs.some((t) => /playful/i.test(t.tension))).toBe(
      true,
    );

    // 7f: Aesthetic request threatening WCAG 2.2 AA
    const lowContrastBase = await buildSpec('Build a minimalist portfolio website.');
    const lowContrastSpec: ProductSpecification = {
      ...lowContrastBase,
      visualConstraints: {
        ...lowContrastBase.visualConstraints,
        items: [
          ...lowContrastBase.visualConstraints.items,
          {
            id: 'VIS-LOWC',
            dimension: 'color',
            statement: 'Use ultra-light gray low contrast text with no focus outline.',
            bindingLevel: 'MANDATORY',
            origin: 'USER_PREFERENCE',
            confidence: 'HIGH',
            sourceEvidence: 'test',
          },
        ],
      },
    };
    const ctxA11yConflict = analyzeDesignContext(lowContrastSpec);
    expect(
      ctxA11yConflict.crossDimensionAnalysis.conflicts.some(
        (c) => c.severity === 'CRITICAL' && /WCAG 2\.2 AA/i.test(c.summary),
      ),
    ).toBe(true);
  });

  it('08: extracts full brownfield identity and classifies ESTABLISHED_SYSTEM from concrete Phase 06 evidence', async () => {
    const pa = makeProjectAnalysis({
      routesCount: 12,
      componentsCount: 20,
      tokenCount: 30,
      dtcgFiles: 1,
      detectedDesignSystems: ['shadcn/ui'],
      testFrameworks: ['vitest'],
      linters: ['eslint'],
    });
    const spec = await buildSpec(
      'Add a reconciliation history page to our fintech ledger while preserving existing styling.',
      pa,
    );
    const ctx = analyzeDesignContext(spec, { projectAnalysis: pa });

    expect(ctx.dimensions.existingVisualIdentity.status).toBe('VERIFIED_PRESENT');
    expect(ctx.dimensions.existingVisualIdentity.preservationRequired).toBe(true);
    expect(ctx.dimensions.existingVisualIdentity.declaredFonts.map((f) => f.family)).toEqual([
      'Inter',
      'JetBrains Mono',
    ]);
    expect(ctx.dimensions.existingVisualIdentity.tokensSummary?.totalTokensDetected).toBe(30);
    expect(ctx.dimensions.existingVisualIdentity.tokensSummary?.dtcgCompatibleFiles).toBe(1);
    expect(ctx.dimensions.existingVisualIdentity.detectedDesignSystems).toEqual(['shadcn/ui']);
    expect(ctx.dimensions.existingVisualIdentity.iconLibraries).toEqual(['lucide-react']);
    expect(ctx.dimensions.productMaturity.stage).toBe('ESTABLISHED_SYSTEM');
    expect(ctx.dimensions.productMaturity.qualityIndependenceNote).toMatch(/never a measure/i);
    expect(ctx.directionPreparation.brownfieldPreservationRequired).toBe(true);
    expect(ctx.directionPreparation.conditionalBrownfieldDirectionIds.length).toBeGreaterThan(0);
    expect(ctx.directionPreparation.phaseBoundaryNote).toMatch(/does NOT rank candidates/i);
  });

  it('09: flags PARTIAL Phase 06 scan coverage explicitly without overstating identity certainty', async () => {
    const partialPa = makeProjectAnalysis({
      status: 'PARTIAL',
      limitsHit: ['MAX_TOTAL_BYTES'],
      routesCount: 8,
      componentsCount: 16,
    });
    const spec = await buildSpec('Improve navigation in our existing SaaS workspace.', partialPa);
    const ctx = analyzeDesignContext(spec, { projectAnalysis: partialPa });

    expect(ctx.dimensions.existingVisualIdentity.status).toBe('PARTIAL_EVIDENCE');
    expect(ctx.dimensions.existingVisualIdentity.coverageWarning).toMatch(/MAX_TOTAL_BYTES/);
    expect(ctx.dimensions.productMaturity.isUncertain).toBe(true);
    expect(ctx.crossDimensionAnalysis.conflicts.some((c) => /PARTIAL/i.test(c.summary))).toBe(true);
  });

  it('10: refuses to fabricate brownfield fonts or tokens when ProjectAnalysisResult is omitted', async () => {
    const pa = makeProjectAnalysis();
    const specWithSummary = await buildSpec('Improve header spacing in our existing app.', pa);
    // Deliberately drop raw ProjectAnalysisResult to simulate summary-only brownfield context
    const ctxSummaryOnly = analyzeDesignContext(specWithSummary);
    expect(ctxSummaryOnly.dimensions.existingVisualIdentity.status).toBe('PARTIAL_EVIDENCE');
    expect(ctxSummaryOnly.dimensions.existingVisualIdentity.declaredFonts).toEqual([]);
    expect(ctxSummaryOnly.dimensions.existingVisualIdentity.tokensSummary).toBeUndefined();

    // Brownfield mode with neither analysis nor summary
    const specNoEvidence: ProductSpecification = {
      ...specWithSummary,
      productContext: { ...specWithSummary.productContext, brownfieldProject: undefined },
    };
    const ctxUnknown = analyzeDesignContext(specNoEvidence);
    expect(ctxUnknown.dimensions.existingVisualIdentity.status).toBe('UNKNOWN');
  });

  it('11: separates WCAG 2.2 AA normative criteria from AAA/HIG enhancements and verifies every Phase 05 evidence ID', async () => {
    const pa = makeProjectAnalysis({ divButtonsCount: 3, imagesWithoutAltCount: 2 });
    const spec = await buildSpec(
      'Build an accessible enterprise dashboard with keyboard shortcuts and screen-reader support.',
      pa,
    );
    const ctx = analyzeDesignContext(spec, { projectAnalysis: pa });

    const a11y = ctx.dimensions.accessibilityRequirements;
    expect(a11y.baselineStandard).toBe('WCAG_2_2_AA');
    expect(a11y.normativeRequirements.every((r) => r.epistemicTier === 'NORMATIVE_STANDARD')).toBe(
      true,
    );
    expect(a11y.normativeRequirements.some((r) => r.criterion.includes('SC 2.5.8'))).toBe(true);
    expect(a11y.recommendedEnhancements.some((r) => r.criterion.includes('SC 2.5.5'))).toBe(true);
    expect(
      a11y.recommendedEnhancements.every((r) => r.epistemicTier === 'EVIDENCE_SUPPORTED_HEURISTIC'),
    ).toBe(true);
    expect(a11y.knownBrownfieldSignals[0]).toMatch(/NOT a WCAG compliance score/i);

    // Every emitted EVID-* ID must exist in canonical Phase 05 EVIDENCE-REGISTER.json
    expect(ctx.provenanceSummary.evidenceIds.length).toBeGreaterThan(0);
    for (const id of ctx.provenanceSummary.evidenceIds) {
      expect(evidenceSet.has(id), `Unverified evidenceId '${id}'`).toBe(true);
    }
  });

  it('12: produces genuinely contrasting context profiles across 3 distinct product scenarios', async () => {
    const boutiqueSpec = await buildSpec('Build me a website for my clothing business.');
    const clinicSpec = await buildSpec(
      'Build a healthcare patient intake portal with forms, HIPAA compliance, authentication, appointment search, and mobile accessibility.',
    );
    const pa = makeProjectAnalysis({ routesCount: 15, componentsCount: 28, tokenCount: 40 });
    const fintechSpec = await buildSpec(
      'Add an audited multi-currency reconciliation table, CSV export, filters, and role permissions to our fintech dashboard.',
      pa,
    );

    const cBoutique = analyzeDesignContext(boutiqueSpec);
    const cClinic = analyzeDesignContext(clinicSpec);
    const cFintech = analyzeDesignContext(fintechSpec, { projectAnalysis: pa });

    expect(cBoutique.dimensions.existingVisualIdentity.status).toBe('NOT_APPLICABLE_GREENFIELD');
    expect(cFintech.dimensions.existingVisualIdentity.status).toBe('VERIFIED_PRESENT');

    expect(cBoutique.dimensions.productMaturity.stage).toBe('UNKNOWN');
    expect(cFintech.dimensions.productMaturity.stage).toBe('ESTABLISHED_SYSTEM');

    expect(
      cClinic.dimensions.industry.regulatoryConsiderations.some((r) =>
        r.regulation.includes('HIPAA'),
      ),
    ).toBe(true);
    expect(cBoutique.dimensions.industry.regulatoryConsiderations.length).toBe(0);

    expect(cBoutique.dimensions.interactionComplexity.tier).toBe('UNKNOWN');
    expect(cBoutique.dimensions.contentVolume.tier).toBe('UNKNOWN');
    expect(cBoutique.dimensions.interactionComplexity.tier).not.toBe(
      cFintech.dimensions.interactionComplexity.tier,
    );
    expect(cClinic.dimensions.interactionComplexity.capabilities.hasForms).toBe(true);
    expect(cClinic.dimensions.interactionComplexity.capabilities.hasAuthOrRbac).toBe(true);
    expect(cFintech.dimensions.interactionComplexity.capabilities.hasDataTablesOrCharts).toBe(true);
    expect(cFintech.dimensions.interactionComplexity.capabilities.hasAuthOrRbac).toBe(true);
    expect(cBoutique.directionPreparation.compatibleDirectionIds).not.toEqual(
      cFintech.directionPreparation.compatibleDirectionIds,
    );
  });

  it('13: rejects malformed ProductSpecification and ProjectAnalysisResult inputs cleanly', async () => {
    expect(() => analyzeDesignContext({} as ProductSpecification)).toThrow(UIForgeError);
    try {
      analyzeDesignContext({} as ProductSpecification);
    } catch (err) {
      expect((err as UIForgeError).code).toBe('ERR-VALIDATION-SCHEMA_MISMATCH');
    }

    const validSpec = await buildSpec('Build a simple documentation website.');
    expect(() =>
      analyzeDesignContext(validSpec, { projectAnalysis: { invalid: true } as never }),
    ).toThrow(UIForgeError);
  });

  it('14: independently reconciles provenanceSummary counts against all 9 dimension findings', async () => {
    const spec = await buildSpec(
      'Build a fintech dashboard with authentication, tables, and filters. No dark mode.',
    );
    const ctx = analyzeDesignContext(spec);
    const allFindings = Object.values(ctx.dimensions).flatMap((d) => d.findings);

    expect(ctx.provenanceSummary.verifiedFactCount).toBe(
      allFindings.filter((f) => f.factStatus === 'VERIFIED_FACT').length,
    );
    expect(ctx.provenanceSummary.contextualInferenceCount).toBe(
      allFindings.filter((f) => f.factStatus === 'CONTEXTUAL_INFERENCE').length,
    );
    expect(ctx.provenanceSummary.recommendationCount).toBe(
      allFindings.filter((f) => f.factStatus === 'RECOMMENDATION').length,
    );
    expect(ctx.provenanceSummary.unknownCount).toBe(
      allFindings.filter((f) => f.factStatus === 'UNKNOWN').length,
    );
  });

  it('15: carries forward upstream conflicts, deferred decisions, and renders accurate Markdown report', async () => {
    const engine = new RequirementIntelligenceEngine();
    const spec = await buildSpec('Build a React app. Do not use React.');
    const ctx = engine.analyzeDesignContext(spec);

    expect(
      ctx.crossDimensionAnalysis.conflicts.some((c) => /\[Upstream CNF-/i.test(c.summary)),
    ).toBe(true);

    const md = renderDesignContextMarkdown(ctx);
    expect(md).toContain('# Design Context Report:');
    expect(md).toContain('uiforge.contract.design-context.v1');
    expect(md).toContain('does NOT rank candidates');
    expect(md).toContain('## Nine Context Dimensions');
    expect(md).toContain('## Cross-Dimension Analysis');
  });

  it('16: runs polarity analysis on regulatory mentions and suppresses PCI-DSS when payments are excluded', async () => {
    const spec = await buildSpec(
      'Build a public fintech fee calculator. We do NOT need HIPAA compliance. Not subject to GDPR. Maybe check whether SOC 2 applies. No payments and no login.',
    );
    const ctx = analyzeDesignContext(spec);
    const regs = ctx.dimensions.industry.regulatoryConsiderations;

    const hipaa = regs.find((r) => r.regulation === 'HIPAA');
    const gdpr = regs.find((r) => r.regulation === 'GDPR');
    const soc2 = regs.find((r) => r.regulation === 'SOC 2');
    const pci = regs.find((r) => r.regulation.includes('PCI-DSS'));

    expect(hipaa?.applicabilityStatus).toBe('USER_STATED_EXCLUDED');
    expect(gdpr?.applicabilityStatus).toBe('USER_STATED_EXCLUDED');
    expect(soc2?.factStatus).toBe('CONTEXTUAL_INFERENCE');
    expect(soc2?.applicabilityStatus).toBe('CONDITIONAL_OR_TBD');
    expect(pci).toBeUndefined();
    expect(ctx.dimensions.interactionComplexity.capabilities.hasPayments).toBe(false);
    expect(ctx.dimensions.interactionComplexity.capabilities.hasAuthOrRbac).toBe(false);
  });

  it('17: detects mismatched ProductSpecification vs ProjectAnalysisResult project/framework/styling/router', async () => {
    const paAlpha = makeProjectAnalysis({
      name: 'app-alpha',
      primaryEngine: 'tailwind',
      routesCount: 12,
      componentsCount: 20,
    });
    const paBeta = makeProjectAnalysis({
      name: 'app-beta',
      primaryEngine: 'vanilla-css',
      tailwindVersion: 'none',
      routesCount: 2,
      componentsCount: 2,
      tokenCount: 0,
      dtcgFiles: 0,
      hasDesignTokens: false,
      detectedDesignSystems: [],
    });
    const specAlpha = await buildSpec('Improve navigation on the existing app.', paAlpha);
    const ctx = analyzeDesignContext(specAlpha, { projectAnalysis: paBeta });

    expect(
      ctx.crossDimensionAnalysis.conflicts.some(
        (c) =>
          c.severity === 'CRITICAL' && /Mismatched brownfield project identity/i.test(c.summary),
      ),
    ).toBe(true);
    expect(
      ctx.crossDimensionAnalysis.conflicts.some(
        (c) => c.severity === 'HIGH' && /Mismatched styling engine/i.test(c.summary),
      ),
    ).toBe(true);
  });

  it('18: treats FAILED or 0-file scans as UNKNOWN for both maturity and existingVisualIdentity', async () => {
    const failedPaRaw = makeProjectAnalysis({
      status: 'FAILED',
      limitsHit: ['SCAN_ERROR'],
      routesCount: 1,
      componentsCount: 1,
      tokenCount: 0,
      dtcgFiles: 0,
      hasDesignTokens: false,
      detectedDesignSystems: [],
    });
    const failedPa: ProjectAnalysisResult = {
      ...failedPaRaw,
      analysis: {
        ...failedPaRaw.analysis,
        coverage: { ...failedPaRaw.analysis.coverage, totalFilesScanned: 0 },
      },
    };
    const spec = await buildSpec('Update spacing on our docs site.', failedPa);
    const ctx = analyzeDesignContext(spec, { projectAnalysis: failedPa });

    expect(ctx.dimensions.productMaturity.stage).toBe('UNKNOWN');
    expect(ctx.dimensions.productMaturity.status).toBe('UNKNOWN');
    expect(ctx.dimensions.productMaturity.isUncertain).toBe(true);
    expect(ctx.dimensions.existingVisualIdentity.status).toBe('UNKNOWN');
    expect(ctx.crossDimensionAnalysis.conflicts.some((c) => /FAILED/i.test(c.summary))).toBe(true);
  });

  it('19: avoids substring false positives for prohibited tech and flags POC vs established codebase conflict', async () => {
    const paSub = makeProjectAnalysis({
      name: 'prod-web',
      routesCount: 14,
      componentsCount: 22,
      tokenCount: 28,
      directDeps: { next: '15.1.0', react: '19.0.0', 'performance-monitor': '1.0.0' },
    });
    const specBase = await buildSpec('Update the about page of our POC prototype.', paSub);
    const specWithProhibitedForm: ProductSpecification = {
      ...specBase,
      technicalConstraints: {
        ...specBase.technicalConstraints,
        technologies: [
          ...specBase.technicalConstraints.technologies,
          {
            id: 'TECH-FORM',
            area: 'dependency',
            technology: 'form',
            status: 'USER_PROHIBITED',
            rationale: 'Synthetic substring false-positive probe.',
            origin: 'EXPLICIT_USER_REQUIREMENT',
            confidence: 'HIGH',
            sourceEvidence: 'test',
          },
        ],
      },
    };
    const ctx = analyzeDesignContext(specWithProhibitedForm, { projectAnalysis: paSub });

    // 'form' must NOT match 'performance-monitor'
    expect(
      ctx.crossDimensionAnalysis.conflicts.some((c) => /performance-monitor/i.test(c.summary)),
    ).toBe(false);
    // POC prototype claim on 14-route established codebase MUST raise HIGH conflict & uncertainty
    expect(ctx.dimensions.productMaturity.isUncertain).toBe(true);
    expect(
      ctx.crossDimensionAnalysis.conflicts.some(
        (c) => c.severity === 'HIGH' && /prototype\/POC/i.test(c.summary),
      ),
    ).toBe(true);
  });

  it('20: does not flag negated WCAG-protection statements as WCAG violation conflicts', async () => {
    const base = await buildSpec('Build a minimalist documentation website.');
    const spec: ProductSpecification = {
      ...base,
      visualConstraints: {
        ...base.visualConstraints,
        items: [
          ...base.visualConstraints.items,
          {
            id: 'VIS-GOOD-1',
            dimension: 'color',
            statement: 'Avoid low contrast text.',
            bindingLevel: 'MANDATORY',
            origin: 'USER_PREFERENCE',
            confidence: 'HIGH',
            sourceEvidence: 'test',
          },
          {
            id: 'VIS-GOOD-2',
            dimension: 'components',
            statement: 'Do not remove focus outline.',
            bindingLevel: 'MANDATORY',
            origin: 'USER_PREFERENCE',
            confidence: 'HIGH',
            sourceEvidence: 'test',
          },
        ],
      },
    };
    const ctx = analyzeDesignContext(spec);
    expect(ctx.crossDimensionAnalysis.conflicts.some((c) => /WCAG 2\.2 AA/i.test(c.summary))).toBe(
      false,
    );
    expect(ctx.dimensions.brandIdentity.explicitAvoidances).toEqual(
      expect.arrayContaining(['Avoid low contrast text.', 'Do not remove focus outline.']),
    );
  });

  it('21: preserves all six Phase 07 intent states and distinguishes category/interface/business model', async () => {
    const spec = await buildSpec(
      'Build a B2B SaaS analytics dashboard for municipal water-quality engineers. React is required. Vue is permitted if needed. Optional CSV export. No payments. Tailwind is prohibited. Dark mode only if user prefers. Angular is TBD.',
    );
    const ctx = analyzeDesignContext(spec);

    expect(ctx.dimensions.industry.productCategory).toBe(ctx.dimensions.industry.primaryIndustry);
    expect(ctx.dimensions.industry.interfaceType).toBe('dashboard');
    expect(ctx.dimensions.industry.businessModelSignals?.length).toBeGreaterThan(0);
    expect(ctx.dimensions.industry.classificationNote).toMatch(/interface type|business model/i);
    expect(ctx.dimensions.contentVolume.densityExpectation).toBe('DENSE');

    expect(ctx.preservedConstraints.explicitRequirements.some((s) => /React/i.test(s))).toBe(true);
    expect(ctx.preservedConstraints.explicitExclusions.some((s) => /Tailwind/i.test(s))).toBe(true);
    expect(ctx.preservedConstraints.permittedItems?.some((s) => /Vue/i.test(s))).toBe(true);
    expect(ctx.preservedConstraints.unresolvedItems.some((s) => /Angular/i.test(s))).toBe(true);
  });

  it('22: keeps productMaturity, contentVolume, and interactionComplexity independent', async () => {
    const protoComplex = await buildSpec(
      'Build a throwaway hackathon prototype with user registration, forms, search, filters, CRUD, payments, and live alerts.',
    );
    const ctxProto = analyzeDesignContext(protoComplex);
    expect(ctxProto.dimensions.productMaturity.stage).toBe('PROTOTYPE');
    expect(ctxProto.dimensions.interactionComplexity.tier).toBe('HIGH');
    expect(
      ctxProto.crossDimensionAnalysis.tradeOffs.some(
        (t) => /PROTOTYPE/i.test(t.tension) && /HIGH/i.test(t.tension),
      ),
    ).toBe(true);

    const estSimplePa = makeProjectAnalysis({
      routesCount: 16,
      componentsCount: 22,
      tokenCount: 30,
    });
    const estSimpleSpec = await buildSpec(
      'Update footer copyright text on our existing marketing site.',
      estSimplePa,
    );
    const ctxEst = analyzeDesignContext(estSimpleSpec, { projectAnalysis: estSimplePa });
    expect(ctxEst.dimensions.productMaturity.stage).toBe('ESTABLISHED_SYSTEM');
    expect(ctxEst.dimensions.contentVolume.tier).toBe('HIGH');
    expect(ctxEst.dimensions.interactionComplexity.capabilities.hasPayments).toBe(false);
    expect(ctxEst.dimensions.interactionComplexity.capabilities.hasCrud).toBe(false);
  });
});
