import * as fs from 'node:fs';
import * as path from 'node:path';
import { describe, it, expect } from 'vitest';
import {
  ProjectAnalysisResultSchema,
  UIForgeError,
  VisualDirectionProfileSchema,
  type EpistemicTier,
  type ProjectAnalysisResult,
  type VisualDirectionProfile,
} from '@uiforge/contracts';
import {
  CANONICAL_VISUAL_DIRECTIONS,
  RequirementIntelligenceEngine,
  VisualDirectionRegistry,
  canonicalVisualDirectionRegistry,
} from '../src/index.js';

const REPO_ROOT = path.resolve(import.meta.dirname, '..', '..', '..');

const EXPECTED_CANONICAL_IDS = [
  'VDIR-BRUTALIST',
  'VDIR-CONSUMER-FRIENDLY',
  'VDIR-CORPORATE',
  'VDIR-DATA-DENSE',
  'VDIR-EDITORIAL',
  'VDIR-EXPERIMENTAL',
  'VDIR-INDUSTRIAL',
  'VDIR-LUXURY',
  'VDIR-MINIMALIST',
  'VDIR-PLAYFUL',
  'VDIR-SWISS',
  'VDIR-TECHNICAL',
];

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
  const pattIds = new Set([...pattMd.matchAll(/`(PATT-[A-Z]+-\d{3})`/g)].map((m) => m[1]!));

  return {
    evidenceIds: new Set(evRaw.evidence.map((e) => e.id)),
    antiPatternIds: new Set(antiRaw.antiPatterns.map((a) => a.id)),
    positivePatternIds: pattIds,
  };
}

function makeBrownfieldFixture(): ProjectAnalysisResult {
  return ProjectAnalysisResultSchema.parse({
    execution: {
      analysisId: '00000000-0000-4000-8000-000000000081',
      timestamp: '2026-12-30T00:00:00.000Z',
      durationMs: 11,
      analyzerVersion: '0.1.0',
    },
    analysis: {
      projectIdentity: {
        name: 'brownfield-portal',
        framework: {
          name: 'next',
          version: '15.0.0',
          versionSource: 'dependency-range',
          router: 'app-router',
          confidence: 'CONFIRMED',
          evidence: ['package.json dependency: next'],
        },
        language: { primary: 'typescript', hasTsConfig: true, strictMode: true },
        runtime: { detected: 'node', confidence: 'CONFIRMED' },
        packageManager: { name: 'pnpm', lockfilePresent: true },
        workspace: { isMonorepo: false, type: 'none', rootPath: '.', packagesCount: 1 },
      },
      dependencies: {
        direct: { next: '15.0.0', react: '19.0.0' },
        devDependencies: { typescript: '5.9.3' },
        scripts: { dev: 'next dev', build: 'next build' },
        tools: { buildTools: ['next'], testFrameworks: ['vitest'], linters: ['eslint'] },
      },
      architecture: {
        routes: [
          {
            routePath: '/',
            filePath: 'src/app/page.tsx',
            type: 'page',
            routerType: 'app-router',
            hasDynamicSegments: false,
          },
        ],
        components: [],
        styling: {
          primaryEngine: 'tailwind',
          tailwindVersion: 'v4',
          cssVariablesCount: 12,
          cssFiles: ['src/app/globals.css'],
          hasDesignTokens: true,
          tokenFiles: ['src/app/globals.css'],
          iconLibraries: [],
          detectedDesignSystems: [],
        },
      },
      signals: {
        responsive: {
          hasViewportMeta: true,
          mediaQueriesCount: 0,
          responsiveUtilityClassesCount: 4,
        },
        accessibility: {
          ariaAttributesCount: 1,
          explicitRolesCount: 0,
          semanticElementsCount: 2,
          buttonsWithoutTypeCount: 0,
          imagesWithoutAltCount: 0,
          divButtonsCount: 0,
        },
        designTokens: { colorLiteralsCount: 0, spacingLiteralsCount: 0, samples: [] },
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
  });
}

describe('Phase 08.1 — Visual Direction Intelligence Taxonomy & Registry', () => {
  const phase05Ids = loadPhase05IdSets();
  const engine = new RequirementIntelligenceEngine();

  it('01: registers all 12 canonical visual languages with strict Contract 32 schema validity and immutability', () => {
    const listed = canonicalVisualDirectionRegistry.list();
    expect(listed).toHaveLength(12);
    expect(listed.map((d) => d.id)).toEqual(EXPECTED_CANONICAL_IDS);

    for (const dir of listed) {
      expect(VisualDirectionProfileSchema.parse(dir)).toBeTruthy();
      expect(dir.status).toBe('CANONICAL');
      expect(dir.provenance.source).toBe('UIFORGE_PHASE_08_1_CANONICAL');
      expect(Object.isFrozen(dir)).toBe(true);
      expect(Object.isFrozen(dir.philosophy.antiStereotypes)).toBe(true);
      expect(() => {
        (dir.philosophy.antiStereotypes as string[]).push('mutate');
      }).toThrow(TypeError);
    }

    // Lookup by both ID and slug works identically
    expect(canonicalVisualDirectionRegistry.get('VDIR-SWISS')?.slug).toBe('swiss-inspired');
    expect(canonicalVisualDirectionRegistry.get('swiss-inspired')?.id).toBe('VDIR-SWISS');
    expect(canonicalVisualDirectionRegistry.get('nonexistent-direction')).toBeUndefined();
  });

  it('02: resolves 100% of cited EVID-*, ANTI-*, PATT-*, and hybrid direction IDs against Phase 05 ground truth', () => {
    for (const dir of canonicalVisualDirectionRegistry.list()) {
      for (const ev of dir.evidence) {
        expect(
          phase05Ids.evidenceIds.has(ev.evidenceId),
          `${dir.id} cites missing evidence '${ev.evidenceId}'`,
        ).toBe(true);
      }
      for (const claim of dir.claims) {
        for (const eid of claim.evidenceIds) {
          expect(
            phase05Ids.evidenceIds.has(eid),
            `${dir.id} claim cites missing evidence '${eid}'`,
          ).toBe(true);
        }
      }
      for (const antiId of dir.antiGenericGuidance.antiPatternIds) {
        expect(
          phase05Ids.antiPatternIds.has(antiId),
          `${dir.id} cites missing anti-pattern '${antiId}'`,
        ).toBe(true);
      }
      for (const pattId of dir.positivePatternIds) {
        expect(
          phase05Ids.positivePatternIds.has(pattId),
          `${dir.id} cites missing positive pattern '${pattId}'`,
        ).toBe(true);
      }
      for (const hybrid of dir.adaptability.compatibleHybrids) {
        expect(
          canonicalVisualDirectionRegistry.get(hybrid.directionId),
          `${dir.id} cites missing hybrid '${hybrid.directionId}'`,
        ).toBeDefined();
      }
    }
  });

  it('03: enforces semantic distinctiveness across all 66 pairwise combinations (zero collapsed pairs)', () => {
    const matrix = canonicalVisualDirectionRegistry.computeDistanceMatrix();
    expect(matrix).toHaveLength((12 * 11) / 2);

    const lowOverlapPairs = matrix.filter((p) => p.distinctivenessLevel === 'LOW_OVERLAP_RISK');
    expect(
      lowOverlapPairs,
      `Found overly similar direction pairs: ${JSON.stringify(lowOverlapPairs)}`,
    ).toHaveLength(0);

    // Extreme contrasts must measure HIGH distinctiveness
    const edVsData = canonicalVisualDirectionRegistry.compare('editorial', 'data-dense');
    expect(edVsData.distinctivenessLevel).toBe('HIGH');
    expect(edVsData.normalizedDistance).toBeGreaterThanOrEqual(0.4);

    const luxVsInd = canonicalVisualDirectionRegistry.compare('luxury', 'industrial');
    expect(luxVsInd.distinctivenessLevel).toBe('HIGH');
    expect(luxVsInd.normalizedDistance).toBeGreaterThanOrEqual(0.4);
  });

  it('04: rejects reductive stereotypes and enforces 4-tier epistemic separation and WCAG 2.2 AA floors', () => {
    const requiredTiers: EpistemicTier[] = [
      'NORMATIVE_STANDARD',
      'EVIDENCE_SUPPORTED_HEURISTIC',
      'CONTEXTUAL_CONVENTION',
      'SUBJECTIVE_PREFERENCE',
    ];

    for (const dir of canonicalVisualDirectionRegistry.list()) {
      const tiers = new Set(dir.claims.map((c) => c.epistemicTier));
      for (const tier of requiredTiers) {
        expect(tiers.has(tier), `${dir.id} missing epistemic tier '${tier}'`).toBe(true);
      }

      // Normative accessibility floor present verbatim across every direction
      const floors = dir.accessibilityAndUsability.normativeFloors.join(' ');
      expect(floors).toMatch(/4\.5:1/);
      expect(floors).toMatch(/3:1/);
      expect(floors).toMatch(/24x24 CSS px/);
      expect(floors).toMatch(/SC 2\.5\.8/);
      expect(floors).toMatch(/SC 2\.4\.7/);
      expect(dir.antiGenericGuidance.contextualAllowances.length).toBeGreaterThanOrEqual(1);
    }

    // Specific anti-stereotype assertions required by Phase 08.1
    const luxury = canonicalVisualDirectionRegistry.get('luxury')!;
    expect(luxury.color.themeCompatibility).toContain('LIGHT');
    expect(luxury.philosophy.antiStereotypes.join(' ')).toMatch(/black.*gold/i);

    const minimal = canonicalVisualDirectionRegistry.get('minimalist')!;
    expect(minimal.philosophy.antiStereotypes.join(' ')).toMatch(/excessive.*whitespace/i);

    const technical = canonicalVisualDirectionRegistry.get('technical')!;
    expect(technical.color.themeCompatibility).toContain('LIGHT');
    expect(technical.color.themeCompatibility).toContain('DARK');
    expect(technical.philosophy.antiStereotypes.join(' ')).toMatch(/dark mode/i);
  });

  it('05: supports deterministic retrieval, filtering, and repeat-run stability', () => {
    const a = canonicalVisualDirectionRegistry.query({
      productCategory: 'developer-tools',
      themeMode: 'LIGHT',
    });
    const b = canonicalVisualDirectionRegistry.query({
      productCategory: 'developer-tools',
      themeMode: 'LIGHT',
    });
    expect(a.map((d) => d.id)).toEqual(b.map((d) => d.id));
    expect(a.map((d) => d.id)).toContain('VDIR-TECHNICAL');
    expect(a.map((d) => d.id)).toContain('VDIR-DATA-DENSE');
    expect(a.map((d) => d.id)).not.toContain('VDIR-LUXURY');

    const excluded = canonicalVisualDirectionRegistry.query({
      productCategory: 'portfolio',
      excludeIds: ['VDIR-EXPERIMENTAL'],
    });
    expect(excluded.some((d) => d.id === 'VDIR-EXPERIMENTAL')).toBe(false);
    expect(excluded.some((d) => d.id === 'VDIR-EDITORIAL')).toBe(true);
  });

  it('06: composes compatible and cautionary hybrids while preserving WCAG 2.2 AA floors', () => {
    const compat = canonicalVisualDirectionRegistry.composeHybrid('editorial', 'swiss-inspired', {
      secondaryWeight: 0.35,
    });
    expect(compat.compatibilityStatus).toBe('COMPATIBLE');
    expect(compat.primaryId).toBe('VDIR-EDITORIAL');
    expect(compat.secondaryId).toBe('VDIR-SWISS');
    expect(compat.blendedDimensions.structuralRigidity).toBeGreaterThanOrEqual(3);
    expect(compat.accessibilityFloor).toMatch(/WCAG 2\.2 AA/);

    const risky = canonicalVisualDirectionRegistry.composeHybrid('data-dense', 'experimental', {
      secondaryWeight: 0.35,
    });
    expect(risky.compatibilityStatus).toBe('EXPERIMENTAL_CAUTION');
    expect(risky.conflictNotes.length).toBeGreaterThanOrEqual(1);

    expect(() => canonicalVisualDirectionRegistry.composeHybrid('editorial', 'editorial')).toThrow(
      UIForgeError,
    );
    expect(() =>
      canonicalVisualDirectionRegistry.composeHybrid('editorial', 'swiss-inspired', {
        secondaryWeight: 0.75,
      }),
    ).toThrow(UIForgeError);
  });

  it('07: allows safe extensibility on cloned registries while rejecting invalid, duplicate, and dangling custom entries', () => {
    const cloned = canonicalVisualDirectionRegistry.clone();
    const base = structuredClone(CANONICAL_VISUAL_DIRECTIONS[0]!) as VisualDirectionProfile;
    const custom: VisualDirectionProfile = {
      ...base,
      id: 'VDIR-ARCHIVAL-MONO',
      slug: 'archival-mono',
      name: 'Archival Mono',
      status: 'CUSTOM',
      adaptability: {
        ...base.adaptability,
        compatibleHybrids: [
          {
            directionId: 'VDIR-SWISS',
            blendRationale: 'Combines archival provenance indexing with crisp modular grids.',
            balanceRule: 'Archival governs tone; Swiss governs index rails.',
          },
        ],
      },
      provenance: {
        source: 'USER_EXTENSION',
        authoredVersion: '1.0.0',
        lastReviewed: '2026-12-30',
      },
    };
    cloned.register(custom);
    expect(cloned.list()).toHaveLength(13);
    // Global canonical registry remains untouched at 12
    expect(canonicalVisualDirectionRegistry.list()).toHaveLength(12);

    // Duplicate ID rejected
    expect(() => cloned.register(custom)).toThrow(UIForgeError);
    // Duplicate slug rejected
    expect(() => cloned.register({ ...custom, id: 'VDIR-ARCHIVAL-ALT' })).toThrow(UIForgeError);
    // Dangling hybrid ID rejected
    expect(() =>
      cloned.register({
        ...custom,
        id: 'VDIR-BAD-HYBRID',
        slug: 'bad-hybrid',
        adaptability: {
          ...custom.adaptability,
          compatibleHybrids: [
            {
              directionId: 'VDIR-DOES-NOT-EXIST',
              blendRationale: 'Invalid target.',
              balanceRule: 'Invalid.',
            },
          ],
        },
      }),
    ).toThrow(UIForgeError);
    // Missing NORMATIVE_STANDARD claim rejected
    expect(() =>
      cloned.register({
        ...custom,
        id: 'VDIR-NO-NORMATIVE',
        slug: 'no-normative',
        claims: custom.claims.filter((c) => c.epistemicTier !== 'NORMATIVE_STANDARD'),
      }),
    ).toThrow(UIForgeError);
    // Malformed entry rejected
    expect(() => new VisualDirectionRegistry([{ broken: true } as never])).toThrow(UIForgeError);
  });

  it('08: assesses contrasting Phase 07 ProductSpecifications and enforces brownfield preservation & user avoidances', async () => {
    // Product A: Long-form editorial publication
    const pubAnalysis = await engine.analyze({
      input: {
        projectName: 'Meridian Journal',
        summary: 'Editorial publication and magazine for long-form readers.',
        productCategory: 'editorial',
        websiteType: 'blog',
        targetAudience: ['Long-form readers'],
        requiredPages: ['Home', 'Articles'],
        visualPreferences: ['Light theme'],
      },
    });
    const pubSpec = engine.buildProductSpecification(pubAnalysis).specification;
    const pubCompat = canonicalVisualDirectionRegistry.assessCompatibility(pubSpec);
    expect(pubCompat.find((a) => a.directionId === 'VDIR-EDITORIAL')?.fit).toBe('SUITABLE');
    expect(pubCompat.find((a) => a.directionId === 'VDIR-DATA-DENSE')?.fit).toBe('UNSUITABLE');
    expect(pubCompat.find((a) => a.directionId === 'VDIR-INDUSTRIAL')?.fit).toBe('UNSUITABLE');

    // Product B: Fintech / enterprise analytics dashboard avoiding playful tone
    const finAnalysis = await engine.analyze({
      input:
        'Build a fintech analytics dashboard for financial analysts. Do not make it playful. Light theme.',
    });
    const finSpec = engine.buildProductSpecification(finAnalysis).specification;
    const finCompat = canonicalVisualDirectionRegistry.assessCompatibility(finSpec);
    expect(finCompat.find((a) => a.directionId === 'VDIR-DATA-DENSE')?.fit).toBe('SUITABLE');
    const playfulFit = finCompat.find((a) => a.directionId === 'VDIR-PLAYFUL')!;
    expect(playfulFit.fit).toBe('UNSUITABLE');
    expect(playfulFit.preservesUserConstraints).toBe(false);
    expect(playfulFit.warnings.join(' ')).toMatch(/playful/i);

    // Product C: Brownfield Next.js Tailwind app preserving existing identity
    const bf = makeBrownfieldFixture();
    const bfAnalysis = await engine.analyze({
      input:
        'Add an API documentation page for our developer tool while preserving existing styling.',
      projectAnalysis: bf,
    });
    const bfSpec = engine.buildProductSpecification(bfAnalysis).specification;
    const bfCompat = canonicalVisualDirectionRegistry.assessCompatibility(bfSpec, {
      projectAnalysis: bf,
    });
    const techBf = bfCompat.find((a) => a.directionId === 'VDIR-TECHNICAL')!;
    expect(techBf.fit).toBe('CONDITIONAL_BROWNFIELD');
    expect(techBf.brownfieldPreservationRequired).toBe(true);
    expect(techBf.warnings.join(' ')).toMatch(/Preserve existing/i);
  });

  it('09: enforces epistemic-tier evidence alignment, non-overlapping buckets, and distinct prose across all 12 directions', () => {
    const evMap = new Map(
      (
        JSON.parse(
          fs.readFileSync(
            path.join(
              REPO_ROOT,
              'research/phase-05/06-research-and-evidence/EVIDENCE-REGISTER.json',
            ),
            'utf8',
          ),
        ) as { evidence: Array<{ id: string; authorityTier: number }> }
      ).evidence.map((e) => [e.id, e]),
    );

    const all = canonicalVisualDirectionRegistry.list();
    const seenFields = new Set<string>();

    for (const dir of all) {
      for (const claim of dir.claims) {
        if (claim.epistemicTier === 'NORMATIVE_STANDARD') {
          expect(claim.evidenceIds.length).toBeGreaterThanOrEqual(1);
          for (const eid of claim.evidenceIds) {
            expect(
              evMap.get(eid)?.authorityTier,
              `${dir.id} NORMATIVE_STANDARD claim cites non-Tier-1 evidence '${eid}'`,
            ).toBe(1);
          }
        }
        if (claim.epistemicTier === 'SUBJECTIVE_PREFERENCE') {
          expect(claim.evidenceIds).toHaveLength(0);
        }
      }

      // Non-overlapping applicability buckets
      const suitable = new Set(dir.applicability.suitableProductCategories);
      const cautioned = new Set(dir.applicability.cautionedProductCategories);
      const unsuitable = new Set(dir.applicability.unsuitableProductCategories);
      for (const c of suitable) {
        expect(cautioned.has(c)).toBe(false);
        expect(unsuitable.has(c)).toBe(false);
      }
      for (const c of cautioned) {
        expect(unsuitable.has(c)).toBe(false);
      }

      // Zero duplicate core prose across directions
      for (const [k, v] of Object.entries({
        coreArchetype: dir.coreArchetype,
        designPhilosophy: dir.philosophy.designPhilosophy,
        gridSystem: dir.composition.gridSystem,
        typography: dir.typography.strategy,
        color: dir.color.strategy,
        motion: dir.interactionAndMotion.motionPhilosophy,
      })) {
        const key = `${k}::${v.toLowerCase().trim()}`;
        expect(seenFields.has(key), `Duplicate prose in ${dir.id} ${k}`).toBe(false);
        seenFields.add(key);
      }
    }

    // Textual Jaccard ceiling confirms distinct actionable vocabularies
    const tokenize = (s: string) =>
      new Set(
        s
          .toLowerCase()
          .replace(/[^a-z0-9\s]/g, ' ')
          .split(/\s+/)
          .filter((w) => w.length > 3),
      );
    for (let i = 0; i < all.length; i++) {
      for (let j = i + 1; j < all.length; j++) {
        const ta = tokenize(
          [
            all[i]!.coreArchetype,
            all[i]!.philosophy.designPhilosophy,
            ...all[i]!.philosophy.definingCharacteristics,
            all[i]!.composition.gridSystem,
            all[i]!.typography.strategy,
            all[i]!.color.strategy,
          ].join(' '),
        );
        const tb = tokenize(
          [
            all[j]!.coreArchetype,
            all[j]!.philosophy.designPhilosophy,
            ...all[j]!.philosophy.definingCharacteristics,
            all[j]!.composition.gridSystem,
            all[j]!.typography.strategy,
            all[j]!.color.strategy,
          ].join(' '),
        );
        const inter = [...ta].filter((w) => tb.has(w)).length;
        const union = new Set([...ta, ...tb]).size;
        expect(inter / union).toBeLessThan(0.3);
      }
    }
  });

  it('10: enforces explicit exclusions across all 12 directions, mixed/override tension, and conflicting themes', async () => {
    // Explicit avoidances across directions beyond playful/minimalist
    const avoidRes = await engine.analyze({
      input: {
        projectName: 'Avoid Everything',
        productCategory: 'portfolio',
        requiredPages: ['Home'],
        targetAudience: ['Clients'],
        dislikedStyles: [
          'brutalist',
          'experimental',
          'luxury',
          'swiss',
          'industrial',
          'data-dense',
          'corporate',
        ],
      },
    });
    const avoidSpec = engine.buildProductSpecification(avoidRes).specification;
    const avoidCompat = canonicalVisualDirectionRegistry.assessCompatibility(avoidSpec);
    for (const id of [
      'VDIR-BRUTALIST',
      'VDIR-EXPERIMENTAL',
      'VDIR-LUXURY',
      'VDIR-SWISS',
      'VDIR-INDUSTRIAL',
      'VDIR-DATA-DENSE',
      'VDIR-CORPORATE',
    ]) {
      const entry = avoidCompat.find((a) => a.directionId === id)!;
      expect(entry.preservesUserConstraints, `${id} ignored explicit avoidance`).toBe(false);
      expect(entry.fit).toBe('UNSUITABLE');
    }

    // Mixed fintech+editorial avoids rigid silent dismissal
    const mixedSpec = engine.buildProductSpecification(
      await engine.analyze({
        input: {
          projectName: 'Fintech Journal',
          productCategory: ['fintech', 'editorial'],
          requiredPages: ['Home', 'Articles'],
          targetAudience: ['Finance readers'],
        },
      }),
    ).specification;
    const mixedEd = canonicalVisualDirectionRegistry
      .assessCompatibility(mixedSpec)
      .find((a) => a.directionId === 'VDIR-EDITORIAL')!;
    expect(mixedEd.fit).toBe('CAUTION');
    expect(mixedEd.warnings.join(' ')).toMatch(/Mixed-context tension/i);

    // Explicit user preference for playful on fintech surfaces CAUTION + tension warning
    const overrideSpec = engine.buildProductSpecification(
      await engine.analyze({
        input: {
          projectName: 'Playful Saver',
          productCategory: 'fintech',
          brandPersonality: ['playful'],
          visualPreferences: ['Use playful tone'],
          requiredPages: ['Home'],
          targetAudience: ['Young savers'],
        },
      }),
    ).specification;
    const overridePlayful = canonicalVisualDirectionRegistry
      .assessCompatibility(overrideSpec)
      .find((a) => a.directionId === 'VDIR-PLAYFUL')!;
    expect(overridePlayful.fit).toBe('CAUTION');
    expect(overridePlayful.warnings.join(' ')).toMatch(/Mixed-context tension/i);

    // Unconventional unknown/other categories return balanced CAUTION rather than rigid failure
    for (const cat of ['unknown', 'other'] as const) {
      const unkSpec = engine.buildProductSpecification(
        await engine.analyze({
          input: {
            projectName: `Unk ${cat}`,
            productCategory: cat,
            requiredPages: ['Home'],
            targetAudience: ['Members'],
          },
        }),
      ).specification;
      const unkCompat = canonicalVisualDirectionRegistry.assessCompatibility(unkSpec);
      expect(unkCompat.every((a) => a.fit === 'CAUTION')).toBe(true);
    }

    // Conflicting dark-mode preference sets preservesUserConstraints=false
    const conflictSpec = engine.buildProductSpecification(
      await engine.analyze({
        input: 'Build a technical developer tool with dark theme. Avoid dark mode.',
      }),
    ).specification;
    const conflictTech = canonicalVisualDirectionRegistry
      .assessCompatibility(conflictSpec)
      .find((a) => a.directionId === 'VDIR-TECHNICAL')!;
    expect(conflictTech.preservesUserConstraints).toBe(false);
    expect(conflictTech.fit).toBe('UNSUITABLE');
    expect(conflictTech.warnings.join(' ')).toMatch(/Conflicting 'avoid dark mode'/i);

    // Brownfield REDESIGN does not force CONDITIONAL_BROWNFIELD when preserveExistingIdentity is false
    const bf = makeBrownfieldFixture();
    const redesignSpec = engine.buildProductSpecification(
      await engine.analyze({
        input: 'Complete redesign of this developer tool portal.',
        projectAnalysis: bf,
      }),
    ).specification;
    const redesignTech = canonicalVisualDirectionRegistry
      .assessCompatibility(redesignSpec, { projectAnalysis: bf })
      .find((a) => a.directionId === 'VDIR-TECHNICAL')!;
    expect(redesignTech.brownfieldPreservationRequired).toBe(false);
    expect(redesignTech.fit).toBe('SUITABLE');
  });

  it('11: enforces self-hybrid/overlap rejection, caller mutation isolation, and hybrid theme conflicts', () => {
    const cloned = canonicalVisualDirectionRegistry.clone();
    const base = structuredClone(CANONICAL_VISUAL_DIRECTIONS[0]!) as VisualDirectionProfile;

    // Reject self-referential hybrid
    expect(() =>
      cloned.register({
        ...base,
        id: 'VDIR-SELF-HYB',
        slug: 'self-hyb',
        adaptability: {
          ...base.adaptability,
          compatibleHybrids: [
            { directionId: 'VDIR-SELF-HYB', blendRationale: 'Self', balanceRule: 'Self' },
          ],
        },
      }),
    ).toThrow(UIForgeError);

    // Reject duplicate hybrid link
    expect(() =>
      cloned.register({
        ...base,
        id: 'VDIR-DUP-HYB',
        slug: 'dup-hyb',
        adaptability: {
          ...base.adaptability,
          compatibleHybrids: [
            { directionId: 'VDIR-SWISS', blendRationale: 'One', balanceRule: 'One' },
            { directionId: 'VDIR-SWISS', blendRationale: 'Two', balanceRule: 'Two' },
          ],
        },
      }),
    ).toThrow(UIForgeError);

    // Reject overlapping category buckets
    expect(() =>
      cloned.register({
        ...base,
        id: 'VDIR-OVERLAP-CAT',
        slug: 'overlap-cat',
        applicability: {
          ...base.applicability,
          suitableProductCategories: ['fintech'],
          unsuitableProductCategories: ['fintech'],
        },
      }),
    ).toThrow(UIForgeError);

    // Caller mutating source object or list() output cannot corrupt registry
    const ext = structuredClone({
      ...base,
      id: 'VDIR-EXT-ISO',
      slug: 'ext-iso',
      name: 'Original Name',
    });
    cloned.register(ext);
    ext.name = 'MUTATED';
    ext.philosophy.antiStereotypes.push('MUTATED');
    expect(cloned.get('VDIR-EXT-ISO')?.name).toBe('Original Name');
    expect(cloned.get('VDIR-EXT-ISO')?.philosophy.antiStereotypes).not.toContain('MUTATED');
    const out = cloned.list();
    out.pop();
    expect(cloned.list()).toHaveLength(13);

    // Incompatible theme compatibility in hybrid flags EXPERIMENTAL_CAUTION
    const themeReg = new VisualDirectionRegistry([
      {
        ...base,
        id: 'VDIR-DARK-ONLY',
        slug: 'dark-only',
        color: { ...base.color, themeCompatibility: ['DARK'] },
        adaptability: {
          ...base.adaptability,
          compatibleHybrids: [
            { directionId: 'VDIR-LIGHT-ONLY', blendRationale: 'Blend', balanceRule: 'Rule' },
          ],
        },
      },
      {
        ...base,
        id: 'VDIR-LIGHT-ONLY',
        slug: 'light-only',
        color: { ...base.color, themeCompatibility: ['LIGHT'] },
        adaptability: {
          ...base.adaptability,
          compatibleHybrids: [
            { directionId: 'VDIR-DARK-ONLY', blendRationale: 'Blend', balanceRule: 'Rule' },
          ],
        },
      },
    ]);
    const hyb = themeReg.composeHybrid('dark-only', 'light-only');
    expect(hyb.compatibilityStatus).toBe('EXPERIMENTAL_CAUTION');
    expect(hyb.conflictNotes.some((n) => /Incompatible theme compatibility/i.test(n))).toBe(true);
  });
});
