import * as fs from 'node:fs';
import * as path from 'node:path';
import { describe, it, expect } from 'vitest';
import {
  ProjectAnalysisResultSchema,
  UIForgeError,
  VisualDirectionCandidateSetSchema,
  type ProductSpecification,
  type ProjectAnalysisResult,
} from '@uiforge/contracts';
import {
  RequirementIntelligenceEngine,
  VisualDirectionRegistry,
  analyzeDesignContext,
  canonicalVisualDirectionRegistry,
  generateVisualDirectionCandidates,
  renderDirectionCandidatesMarkdown,
} from '../src/index.js';

const REPO_ROOT = path.resolve(import.meta.dirname, '..', '..', '..');

function loadPhase05IdSets(): {
  evidenceIds: Set<string>;
  antiPatternIds: Set<string>;
  positivePatternIds: Set<string>;
} {
  const evRaw = JSON.parse(
    fs.readFileSync(
      path.join(REPO_ROOT, 'research/phase-05/06-research-and-evidence/EVIDENCE-REGISTER.json'),
      'utf8',
    ),
  ) as { evidence: Array<{ id: string }> };
  const antiRaw = JSON.parse(
    fs.readFileSync(
      path.join(REPO_ROOT, 'research/phase-05/02-anti-patterns/anti-pattern-catalogue.json'),
      'utf8',
    ),
  ) as { antiPatterns: Array<{ id: string }> };
  const pattMd = fs.readFileSync(
    path.join(
      REPO_ROOT,
      'research/phase-05/03-positive-patterns/POSITIVE-DESIGN-PATTERN-LIBRARY.md',
    ),
    'utf8',
  );
  return {
    evidenceIds: new Set(evRaw.evidence.map((e) => e.id)),
    antiPatternIds: new Set(antiRaw.antiPatterns.map((a) => a.id)),
    positivePatternIds: new Set([...pattMd.matchAll(/`(PATT-[A-Z]+-\d{3})`/g)].map((m) => m[1]!)),
  };
}

function makeProjectAnalysis(overrides?: {
  name?: string;
  status?: 'SUCCESS' | 'PARTIAL' | 'FAILED';
  totalFilesScanned?: number;
  routesCount?: number;
  componentsCount?: number;
  tokenCount?: number;
  primaryEngine?: 'tailwind' | 'vanilla-css';
  tailwindVersion?: 'v4' | 'none';
}): ProjectAnalysisResult {
  const routesCount = overrides?.routesCount ?? 10;
  const componentsCount = overrides?.componentsCount ?? 18;
  const tokenCount = overrides?.tokenCount ?? 24;
  return ProjectAnalysisResultSchema.parse({
    $schema: 'https://schemas.uiforge.dev/v1/project-analysis.json',
    execution: {
      analysisId: '123e4567-e89b-12d3-a456-426614174000',
      timestamp: '2026-12-30T12:00:00.000Z',
      durationMs: 100,
      analyzerVersion: '0.1.0',
    },
    analysis: {
      projectIdentity: {
        name: overrides?.name ?? 'acme-ledger',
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
        packageManager: { name: 'pnpm', lockfilePresent: true },
        workspace: { isMonorepo: false, type: 'none', rootPath: '/repo', packagesCount: 1 },
      },
      dependencies: {
        direct: { next: '15.1.0', react: '19.0.0', tailwindcss: '4.0.0' },
        devDependencies: { vitest: '3.0.0', eslint: '9.0.0' },
        scripts: { build: 'next build', test: 'vitest run' },
        tools: { buildTools: ['next'], testFrameworks: ['vitest'], linters: ['eslint'] },
      },
      architecture: {
        routes: Array.from({ length: routesCount }, (_, i) => ({
          routePath: i === 0 ? '/' : `/section-${i}`,
          filePath: `app/s${i}/page.tsx`,
          type: 'page' as const,
          routerType: 'app-router' as const,
          hasDynamicSegments: false,
        })),
        components: Array.from({ length: componentsCount }, (_, i) => ({
          name: `Comp${i}`,
          filePath: `components/Comp${i}.tsx`,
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
          hasDesignTokens: tokenCount > 0,
          tokenFiles: tokenCount > 0 ? ['tokens/design.tokens.json'] : [],
          tokenDetails: {
            cssVariables: tokenCount,
            tailwindThemeTokens: 10,
            totalTokensDetected: tokenCount,
            byCategory: {
              color: 10,
              typography: 4,
              spacing: 4,
              sizing: 0,
              radius: 2,
              shadow: 0,
              other: Math.max(0, tokenCount - 20),
            },
            files: [],
          },
          fonts: [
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
              location: { filePath: 'app/globals.css', line: 12 },
              confidence: 'PROBABLE',
              usageStatus: 'declared',
            },
          ],
          iconLibraries: ['lucide-react'],
          detectedDesignSystems: ['shadcn/ui'],
        },
      },
      signals: {
        responsive: {
          hasViewportMeta: true,
          mediaQueriesCount: 3,
          containerQueriesCount: 2,
          responsiveUtilityClassesCount: 20,
        },
        accessibility: {
          ariaAttributesCount: 10,
          explicitRolesCount: 4,
          semanticElementsCount: 12,
          buttonsWithoutTypeCount: 0,
          imagesWithoutAltCount: 0,
          divButtonsCount: 0,
        },
        designTokens: { colorLiteralsCount: 3, spacingLiteralsCount: 2, samples: [] },
      },
      git: { isGitRepository: true, currentBranch: 'main', isWorktreeDirty: false },
      coverage: {
        totalFilesFound: 100,
        totalFilesScanned:
          overrides?.totalFilesScanned ??
          (overrides?.status === 'FAILED' ? 0 : overrides?.status === 'PARTIAL' ? 35 : 100),
        totalDirectoriesScanned: 10,
        skippedFiles: [],
        limitsHit: overrides?.status === 'PARTIAL' ? ['MAX_TOTAL_BYTES'] : [],
      },
      findings: [],
      recommendations: [],
      warnings: [],
      status: overrides?.status ?? 'SUCCESS',
    },
  });
}

async function buildSpec(
  input: string,
  projectAnalysis?: ProjectAnalysisResult,
): Promise<ProductSpecification> {
  const engine = new RequirementIntelligenceEngine();
  const res = await engine.analyze({ input, projectAnalysis });
  return engine.buildProductSpecification(res).specification;
}

describe('Phase 08.3 — Intelligent Visual Direction Generation', () => {
  const ids = loadPhase05IdSets();

  it('01: generates 3 deterministic, schema-valid, deeply frozen candidates covering all 9 strategy dimensions', async () => {
    const engine = new RequirementIntelligenceEngine();
    const spec = await buildSpec(
      'Build an e-commerce store for handcrafted ceramic tableware with catalog search, filtering, cart, and checkout.',
    );

    const setA = engine.generateVisualDirectionCandidates(spec);
    const setB = generateVisualDirectionCandidates(spec);

    expect(VisualDirectionCandidateSetSchema.parse(setA)).toEqual(setA);
    expect(JSON.stringify(setA)).toBe(JSON.stringify(setB));
    expect(setA.status).toBe('CANDIDATES_GENERATED');
    expect(setA.generatedCount).toBe(3);
    expect(setA.candidates.map((c) => c.candidateId)).toEqual(['VDC-01', 'VDC-02', 'VDC-03']);
    expect(setA.phaseBoundaryNote).toMatch(/does NOT rank candidates/i);

    for (const c of setA.candidates) {
      expect(Object.keys(c.strategies).sort()).toEqual([
        'colorStrategy',
        'componentStrategy',
        'contentHierarchy',
        'designPhilosophy',
        'layoutStrategy',
        'motionStrategy',
        'responsiveBehavior',
        'risksAndTradeOffs',
        'typographyStrategy',
      ]);
      for (const strategy of Object.values(c.strategies)) {
        expect(strategy.whatToDo.length).toBeGreaterThanOrEqual(2);
        expect(strategy.whyItSuitsProject.length).toBeGreaterThanOrEqual(15);
        expect(strategy.governingConstraints.length).toBeGreaterThanOrEqual(1);
      }
    }

    expect(Object.isFrozen(setA)).toBe(true);
    expect(Object.isFrozen(setA.candidates)).toBe(true);
    expect(() => {
      (setA.candidates[0] as unknown as Record<string, unknown>).title = 'mutated';
    }).toThrow();
  });

  it('02: verifies pairwise structural differentiation across composition, density, interaction, and philosophy', async () => {
    const spec = await buildSpec(
      'Build an editorial online magazine and curated storefront for independent architectural monographs.',
    );
    const set = generateVisualDirectionCandidates(spec);

    expect(set.candidates.length).toBe(3);
    expect(set.pairwiseDifferentiation.length).toBe(3);
    const distinctIds = new Set(set.candidates.map((c) => c.primaryDirectionId));
    expect(distinctIds.size).toBe(3);

    for (const pair of set.pairwiseDifferentiation) {
      expect(pair.structurallyDistinct).toBe(true);
      expect(pair.normalizedAxisDistance).toBeGreaterThanOrEqual(0.16);
      expect(pair.nonScoreDisclaimer).toMatch(/never an objective aesthetic quality score/i);
    }
  });

  it('03: keeps vague clothing prompt exploratory with LOW confidence and explicit insufficientInformation', async () => {
    const spec = await buildSpec('Build me a website for my clothing business.');
    const set = generateVisualDirectionCandidates(spec);

    expect(set.generatedCount).toBe(3);
    expect(set.insufficientInformation.length).toBeGreaterThanOrEqual(4);
    for (const c of set.candidates) {
      expect(c.confidence).toBe('LOW');
      expect(c.strategies.colorStrategy.brandAlignment).toMatch(/no invented hex codes/i);
      const { contrastFloor: _contrastWarning, ...paletteFields } = c.strategies.colorStrategy;
      expect(JSON.stringify(paletteFields)).not.toMatch(/#[0-9a-fA-F]{6}\b/);
      expect(c.strategies.risksAndTradeOffs.mitigations.join(' ')).not.toMatch(
        /^Removing brand accent/i,
      );
    }
  });

  it('04: returns INSUFFICIENT_CONTEXT with zero candidates for truly empty prompts', async () => {
    const spec = await buildSpec('Build an app.');
    const set = generateVisualDirectionCandidates(spec);

    expect(set.status).toBe('INSUFFICIENT_CONTEXT');
    expect(set.candidates).toEqual([]);
    expect(set.generatedCount).toBe(0);
    expect(set.insufficientInformation.length).toBeGreaterThan(0);
  });

  it('05: strictly excludes UNSUITABLE directions in healthcare and weaves active workflow states', async () => {
    const spec = await buildSpec(
      'Build a healthcare patient intake portal with forms, HIPAA compliance, authentication, appointment search, and mobile accessibility.',
    );
    const set = generateVisualDirectionCandidates(spec);

    expect(set.candidates.length).toBeGreaterThanOrEqual(1);
    const usedIds = new Set(set.candidates.flatMap((c) => c.traceability.phase08DirectionIds));
    expect(usedIds.has('VDIR-BRUTALIST')).toBe(false);
    expect(usedIds.has('VDIR-EXPERIMENTAL')).toBe(false);
    expect(usedIds.has('VDIR-PLAYFUL')).toBe(false);
    expect(usedIds.has('VDIR-LUXURY')).toBe(false);

    for (const c of set.candidates) {
      expect(c.strategies.componentStrategy.interactionPatterns.join(' ')).toMatch(
        /aria-describedby|error summary/i,
      );
      expect(c.strategies.componentStrategy.reuseStrategy.join(' ')).toMatch(/zero-results/i);
      expect(c.strategies.motionStrategy.transitionPhilosophy).toMatch(/calm|functional/i);
    }
  });

  it('06: weaves tabular numerals and data-focused hierarchy for fintech reconciliation dashboard', async () => {
    const spec = await buildSpec(
      'Build a fintech reconciliation dashboard with tables, filters, CSV export, and role permissions.',
    );
    const set = generateVisualDirectionCandidates(spec);

    expect(set.generatedCount).toBe(3);
    const usedIds = new Set(set.candidates.map((c) => c.primaryDirectionId));
    expect(usedIds.has('VDIR-PLAYFUL')).toBe(false);
    expect(usedIds.has('VDIR-EDITORIAL')).toBe(false);

    for (const c of set.candidates) {
      expect(c.strategies.typographyStrategy.numeralTreatment).toMatch(/tabular-nums/i);
      expect(c.strategies.responsiveBehavior.layoutTransformations.join(' ')).toMatch(
        /wide data tables/i,
      );
    }
  });

  it('07: stops with NO_VIABLE_CANDIDATES on CRITICAL theme conflict and never manufactures filler', async () => {
    const base = await buildSpec('Build a developer tool. Avoid dark mode.');
    const conflictingSpec: ProductSpecification = {
      ...base,
      visualConstraints: { ...base.visualConstraints, themeMode: 'DARK' },
    };
    const set = generateVisualDirectionCandidates(conflictingSpec);

    expect(set.status).toBe('NO_VIABLE_CANDIDATES');
    expect(set.candidates).toEqual([]);
    expect(set.conflictingConstraints.length).toBeGreaterThan(0);
  });

  it('08: stops with NO_VIABLE_CANDIDATES on mismatched brownfield specification vs ProjectAnalysisResult', async () => {
    const paAlpha = makeProjectAnalysis({ name: 'app-alpha', primaryEngine: 'tailwind' });
    const paBeta = makeProjectAnalysis({
      name: 'app-beta',
      primaryEngine: 'vanilla-css',
      tailwindVersion: 'none',
    });
    const specAlpha = await buildSpec('Improve dashboard spacing.', paAlpha);
    const set = generateVisualDirectionCandidates(specAlpha, { projectAnalysis: paBeta });

    expect(set.status).toBe('NO_VIABLE_CANDIDATES');
    expect(set.candidates).toEqual([]);
    expect(set.conflictingConstraints.some((c) => /DCXK-/.test(c))).toBe(true);
  });

  it('09: returns INSUFFICIENT_CONTEXT when Phase 06 scan FAILED or scanned zero files', async () => {
    const failedPa = makeProjectAnalysis({ status: 'FAILED', totalFilesScanned: 0 });
    const spec = await buildSpec('Update spacing on our docs site.', failedPa);
    const set = generateVisualDirectionCandidates(spec, { projectAnalysis: failedPa });

    expect(set.status).toBe('INSUFFICIENT_CONTEXT');
    expect(set.candidates).toEqual([]);
  });

  it('10: reports LIMITED_VIABLE_CANDIDATES honestly instead of padding unsuitable directions to 3', async () => {
    const restrictedRegistry = new VisualDirectionRegistry(
      [
        canonicalVisualDirectionRegistry.get('VDIR-CORPORATE')!,
        canonicalVisualDirectionRegistry.get('VDIR-DATA-DENSE')!,
      ]
        .map((d) => ({
          ...structuredClone(d),
          adaptability: {
            ...structuredClone(d.adaptability),
            compatibleHybrids: d.adaptability.compatibleHybrids.filter(
              (h) => h.directionId === 'VDIR-CORPORATE' || h.directionId === 'VDIR-DATA-DENSE',
            ),
          },
        }))
        .map((d) =>
          d.adaptability.compatibleHybrids.length > 0
            ? d
            : {
                ...d,
                adaptability: {
                  ...d.adaptability,
                  compatibleHybrids: [
                    {
                      directionId: d.id === 'VDIR-CORPORATE' ? 'VDIR-DATA-DENSE' : 'VDIR-CORPORATE',
                      blendRationale: 'Synthetic isolated test pair.',
                      balanceRule: 'Primary governs structure.',
                    },
                  ],
                },
              },
        ),
    );

    const spec = await buildSpec('Build a corporate enterprise SaaS dashboard.');
    const set = generateVisualDirectionCandidates(spec, {
      registry: restrictedRegistry,
      targetCandidateCount: 3,
      allowHybrids: false,
    });

    expect(set.status).toBe('LIMITED_VIABLE_CANDIDATES');
    expect(set.generatedCount).toBe(2);
    expect(set.candidates.length).toBe(2);
    expect(
      set.limitations.some((l) => /unsuitable alternatives were intentionally omitted/i.test(l)),
    ).toBe(true);
  });

  it('11: preserves brownfield identity in EVOLVE_EXISTING mode vs EXPLICIT_REDESIGN mode', async () => {
    const pa = makeProjectAnalysis({ routesCount: 12, componentsCount: 20, tokenCount: 30 });
    const evolveSpec = await buildSpec(
      'Add a reconciliation table page to our fintech app while preserving existing styling.',
      pa,
    );
    const evolveSet = generateVisualDirectionCandidates(evolveSpec, { projectAnalysis: pa });

    expect(evolveSet.candidates.length).toBeGreaterThanOrEqual(1);
    for (const c of evolveSet.candidates) {
      expect(c.brownfieldPreservationMode).toBe('EVOLVE_EXISTING');
      expect(c.strategies.typographyStrategy.fontCharacteristics.join(' ')).toMatch(/Inter/);
      expect(c.strategies.typographyStrategy.fontCharacteristics.join(' ')).toMatch(
        /JetBrains Mono/,
      );
      expect(c.strategies.componentStrategy.selectionPrinciples.join(' ')).toMatch(/shadcn\/ui/);
      expect(c.strategies.componentStrategy.selectionPrinciples.join(' ')).toMatch(/lucide-react/);
      expect(c.strategies.colorStrategy.brandAlignment).toMatch(/30 detected/);
    }

    const redesignBase = await buildSpec('Redesign our fintech app completely.', pa);
    const redesignSpec: ProductSpecification = {
      ...redesignBase,
      productContext: { ...redesignBase.productContext, engagementMode: 'REDESIGN' },
      visualConstraints: { ...redesignBase.visualConstraints, preserveExistingIdentity: false },
    };
    const redesignSet = generateVisualDirectionCandidates(redesignSpec, { projectAnalysis: pa });
    for (const c of redesignSet.candidates) {
      expect(c.brownfieldPreservationMode).toBe('EXPLICIT_REDESIGN');
    }
  });

  it('12: preserves explicit prohibitions and avoids leaking negated payment capability into strategies', async () => {
    const spec = await buildSpec(
      'Build a developer documentation website. No payments. Do not use Tailwind. Avoid dark mode. Exclude testimonials.',
    );
    const set = generateVisualDirectionCandidates(spec);

    expect(set.preservedConstraints.explicitExclusions.some((e) => /tailwind/i.test(e))).toBe(true);
    expect(set.preservedConstraints.explicitExclusions.some((e) => /dark mode/i.test(e))).toBe(
      true,
    );
    for (const c of set.candidates) {
      expect(c.traceability.preservedExclusions.some((e) => /tailwind/i.test(e))).toBe(true);
      expect(c.strategies.colorStrategy.allowedThemeModes).not.toContain('DARK');
      expect(c.strategies.componentStrategy.governingConstraints.join(' ')).not.toMatch(
        /Prohibit optimistic commits on irreversible financial actions/i,
      );
    }
  });

  it('13: verifies every emitted EVID-*, ANTI-*, and PATT-* ID resolves in Phase 05 canonical registries', async () => {
    const scenarios = [
      'Build an e-commerce store for ceramic tableware with search and checkout.',
      'Build a healthcare patient intake portal with forms, HIPAA compliance, and search.',
      'Build a fintech ledger dashboard with tables, filters, and role permissions.',
      'Build an editorial architecture magazine with essays and case studies.',
    ];
    for (const prompt of scenarios) {
      const spec = await buildSpec(prompt);
      const set = generateVisualDirectionCandidates(spec);
      for (const eId of set.provenanceSummary.verifiedEvidenceIds) {
        expect(ids.evidenceIds.has(eId), `Unverified EVID ID: ${eId}`).toBe(true);
      }
      for (const aId of set.provenanceSummary.verifiedAntiPatternIds) {
        expect(ids.antiPatternIds.has(aId), `Unverified ANTI ID: ${aId}`).toBe(true);
      }
      for (const pId of set.provenanceSummary.verifiedPositivePatternIds) {
        expect(ids.positivePatternIds.has(pId), `Unverified PATT ID: ${pId}`).toBe(true);
      }
    }
  });

  it('14: keeps WCAG 2.2 AA normative floors distinct from AAA/HIG heuristics across all candidates', async () => {
    const spec = await buildSpec('Build a consumer mobile-first recipe discovery app with search.');
    const set = generateVisualDirectionCandidates(spec);

    for (const c of set.candidates) {
      const touch = c.strategies.responsiveBehavior.touchAndKeyboardUsability.join(' ');
      expect(touch).toMatch(/24×24 CSS px.*SC 2\.5\.8/);
      expect(touch).toMatch(/44×44 CSS px.*SC 2\.5\.5/);
      expect(c.strategies.motionStrategy.reducedMotionAlternative).toMatch(/SC 2\.3\.3 Level AAA/);
      expect(c.strategies.colorStrategy.contrastFloor).toMatch(/4\.5:1/);
      expect(c.strategies.colorStrategy.contrastFloor).toMatch(/3:1/);
    }
  });

  it('15: produces genuinely contrasting candidate sets across 3 distinct product contexts', async () => {
    const boutique = generateVisualDirectionCandidates(
      await buildSpec('Build me a website for my clothing business.'),
    );
    const clinic = generateVisualDirectionCandidates(
      await buildSpec(
        'Build a healthcare patient intake portal with forms, HIPAA compliance, authentication, and appointment search.',
      ),
    );
    const fintech = generateVisualDirectionCandidates(
      await buildSpec(
        'Build a fintech treasury dashboard with reconciliation tables, CSV export, filters, and RBAC.',
      ),
    );

    expect(boutique.candidates.map((c) => c.primaryDirectionId)).not.toEqual(
      clinic.candidates.map((c) => c.primaryDirectionId),
    );
    expect(clinic.candidates.map((c) => c.primaryDirectionId)).not.toEqual(
      fintech.candidates.map((c) => c.primaryDirectionId),
    );
    expect(boutique.candidates[0]?.strategies.typographyStrategy.numeralTreatment).not.toMatch(
      /Mandatory tabular-nums/i,
    );
    expect(fintech.candidates[0]?.strategies.typographyStrategy.numeralTreatment).toMatch(
      /Mandatory tabular-nums/i,
    );
  });

  it('16: rejects malformed inputs, invalid targetCandidateCount, and mismatched pre-computed DesignContext', async () => {
    expect(() => generateVisualDirectionCandidates({} as ProductSpecification)).toThrow(
      UIForgeError,
    );

    const specA = await buildSpec('Build a documentation website for our SDK.');
    const specB = await buildSpec('Build an e-commerce store for coffee beans.');
    const wrongCtx = analyzeDesignContext(specB);

    expect(() => generateVisualDirectionCandidates(specA, { designContext: wrongCtx })).toThrow(
      UIForgeError,
    );
    expect(() => generateVisualDirectionCandidates(specA, { targetCandidateCount: 0 })).toThrow(
      UIForgeError,
    );
    expect(() => generateVisualDirectionCandidates(specA, { targetCandidateCount: 6 })).toThrow(
      UIForgeError,
    );
  });

  it('17: supports compatible HYBRID_DIRECTION candidates when pool allows and preserves primary dominance', async () => {
    const spec = await buildSpec(
      'Build a developer documentation website with technical guides and interactive examples.',
    );
    const set = generateVisualDirectionCandidates(spec, { allowHybrids: true });

    const hybrids = set.candidates.filter((c) => c.approach === 'HYBRID_DIRECTION');
    for (const h of hybrids) {
      expect(h.secondaryDirectionId).toBeDefined();
      expect(h.secondaryDirectionId).not.toBe(h.primaryDirectionId);
      expect(h.secondaryWeight).toBeGreaterThanOrEqual(0.1);
      expect(h.secondaryWeight).toBeLessThanOrEqual(0.45);
      expect(h.hybridBalanceRule).toBeDefined();
    }
  });

  it('18: renders Markdown view matching JSON candidate data and phase boundary disclaimer', async () => {
    const spec = await buildSpec(
      'Build a fintech dashboard with tables, filters, and role permissions.',
    );
    const set = generateVisualDirectionCandidates(spec);
    const md = renderDirectionCandidatesMarkdown(set);

    expect(md).toContain('# Visual Direction Candidates:');
    expect(md).toContain('uiforge.contract.visual-direction-candidates.v1');
    expect(md).toContain('does NOT rank candidates');
    expect(md).toContain('## VDC-01:');
    expect(md).toContain('## Pairwise Structural Differentiation');
  });

  it('19: rejects tampered DesignContext even when productName and revision match', async () => {
    const baseSpec = await buildSpec('Build a developer tool. Avoid dark mode.');
    const darkSpec: ProductSpecification = {
      ...baseSpec,
      visualConstraints: { ...baseSpec.visualConstraints, themeMode: 'DARK' },
    };
    const forgedCtx = structuredClone(analyzeDesignContext(baseSpec));
    (forgedCtx.crossDimensionAnalysis as { conflicts: unknown[] }).conflicts = [];
    (forgedCtx.preservedConstraints as { explicitExclusions: string[] }).explicitExclusions = [];
    (forgedCtx.directionPreparation as { explicitAvoidances: string[] }).explicitAvoidances = [];

    expect(() => generateVisualDirectionCandidates(darkSpec, { designContext: forgedCtx })).toThrow(
      UIForgeError,
    );
    try {
      generateVisualDirectionCandidates(darkSpec, { designContext: forgedCtx });
    } catch (err) {
      expect((err as UIForgeError).code).toBe('ERR-VALIDATION-SCHEMA_MISMATCH');
      expect((err as UIForgeError).message).toMatch(/stale or tampered/i);
    }
  });

  it('20: enforces 0ms static UI for prohibited animations and proposes neutral provisional candidates for unknown domains', async () => {
    const spec = await buildSpec(
      'Build a calm accessible documentation site for blind and low-vision engineers. No animations. Avoid motion. Static interface only. Avoid dark mode.',
    );
    const set = generateVisualDirectionCandidates(spec);

    expect(set.status).toBe('LIMITED_VIABLE_CANDIDATES');
    expect(set.candidates.length).toBeGreaterThanOrEqual(1);
    expect(set.insufficientInformation.some((n) => /unclassified \(unknown\)/i.test(n))).toBe(true);

    for (const c of set.candidates) {
      expect(c.confidence).toBe('LOW');
      expect(c.strategies.colorStrategy.allowedThemeModes).not.toContain('DARK');
      expect(c.strategies.motionStrategy.motionRestraint).toMatch(/0ms \/ NO ANIMATIONS/i);
      expect(c.strategies.motionStrategy.transitionPhilosophy).toMatch(/Static interface/i);
      expect(c.strategies.motionStrategy.feedbackPatterns.join(' ')).not.toMatch(/150–300ms/);
    }
  });

  it('21: preserves every explicit avoidance and unresolved dependency without silent truncation', async () => {
    const spec = await buildSpec(
      'Build a developer tool. Avoid dark mode. Exclude testimonials. No payments. Do not use Tailwind. Avoid neon colors. Never use popups.',
    );
    const ctx = analyzeDesignContext(spec);
    const set = generateVisualDirectionCandidates(spec);

    expect(ctx.directionPreparation.explicitAvoidances.length).toBeGreaterThanOrEqual(5);
    for (const c of set.candidates) {
      for (const avoidance of ctx.directionPreparation.explicitAvoidances) {
        expect(c.strategies.designPhilosophy.governingConstraints).toContain(avoidance);
      }
      expect(c.traceability.unresolvedDependencies.length).toBe(
        ctx.preservedConstraints.unresolvedItems.length,
      );
    }
  });

  it('22: surfaces serene-vs-brutalist tension on unconventional memorial planning context', async () => {
    const spec = await buildSpec(
      'Build a funeral home memorial planning website. Keep it serene, dignified, and compassionate, with a brutally stark layout.',
    );
    const set = generateVisualDirectionCandidates(spec);

    expect(set.status).toBe('LIMITED_VIABLE_CANDIDATES');
    expect(set.candidates.length).toBeGreaterThanOrEqual(1);
    for (const c of set.candidates) {
      expect(
        c.strategies.risksAndTradeOffs.brandConflicts.some((b) =>
          /serene\/dignified\/compassionate/i.test(b),
        ),
      ).toBe(true);
    }
  });

  it('23: adapts responsive and color guidance for gloved industrial low-light control-room context', async () => {
    const spec = await buildSpec(
      'Build a high-density industrial boiler telemetry console for gloved factory technicians using rugged tablets in dusty low-light control rooms. Include live threshold alerts and keyboard shortcuts.',
    );
    const set = generateVisualDirectionCandidates(spec);

    expect(set.candidates.length).toBe(3);
    for (const c of set.candidates) {
      expect(c.strategies.responsiveBehavior.touchAndKeyboardUsability.join(' ')).toMatch(
        /Rugged\/gloved field context/i,
      );
      expect(c.strategies.colorStrategy.themeBehavior).toMatch(/glare-safe|low-light/i);
      expect(c.strategies.typographyStrategy.numeralTreatment).toMatch(/tabular-nums/i);
    }
  });

  it('24: intersects hybrid theme compatibility and weaves secondary participation into key strategies', async () => {
    const spec = await buildSpec(
      'Build a developer documentation website with technical guides and interactive examples. Avoid dark mode.',
    );
    const set = generateVisualDirectionCandidates(spec, { allowHybrids: true });

    const hybrids = set.candidates.filter((c) => c.approach === 'HYBRID_DIRECTION');
    expect(hybrids.length).toBeGreaterThanOrEqual(1);
    for (const h of hybrids) {
      const primary = canonicalVisualDirectionRegistry.get(h.primaryDirectionId)!;
      const secondary = canonicalVisualDirectionRegistry.get(h.secondaryDirectionId!)!;
      for (const mode of h.strategies.colorStrategy.allowedThemeModes) {
        expect(primary.color.themeCompatibility).toContain(mode);
        expect(secondary.color.themeCompatibility).toContain(mode);
        expect(mode).not.toBe('DARK');
      }
      expect(h.strategies.layoutStrategy.whatToDo.join(' ')).toContain(secondary.name);
      expect(h.strategies.typographyStrategy.whatToDo.join(' ')).toContain(secondary.name);
      expect(h.strategies.componentStrategy.whatToDo.join(' ')).toContain(secondary.name);
    }
  });

  it('25: calibrates composite strategy epistemic tiers honestly while retaining AA normative floors', async () => {
    const spec = await buildSpec('Build a fintech ledger dashboard with tables and filters.');
    const set = generateVisualDirectionCandidates(spec);

    for (const c of set.candidates) {
      expect(c.strategies.colorStrategy.epistemicTier).toBe('EVIDENCE_SUPPORTED_HEURISTIC');
      expect(c.strategies.colorStrategy.contrastFloor).toMatch(/4\.5:1/);
      expect(c.strategies.responsiveBehavior.epistemicTier).toBe('EVIDENCE_SUPPORTED_HEURISTIC');
      expect(c.strategies.responsiveBehavior.touchAndKeyboardUsability.join(' ')).toMatch(
        /24×24 CSS px.*SC 2\.5\.8/,
      );
    }
  });
});
