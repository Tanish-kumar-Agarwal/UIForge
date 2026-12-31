import { describe, it, expect } from 'vitest';
import {
  ErrorCode,
  UIForgeError,
  type DesignDecisionRecord,
  type ProductCategoryEnum,
  type ProductSpecification,
  type ProjectAnalysisResult,
  type VisualDirectionId,
} from '@uiforge/contracts';
import {
  buildColorSystem,
  buildTypographySystem,
  compositeSrgbOver,
  computeExactContrastRatio,
  deltaEOK,
  evaluateColorContrastMatrixAndValidate,
  exportColorThemeDtcgDocuments,
  exportColorToDtcgDocument,
  floorContrastRatio2,
  gamutMapOklchToSrgb,
  generateOklchRamp,
  linearDisplayP3ToLinearSrgb,
  linearSrgbToLinearDisplayP3,
  linearSrgbToOklab,
  meetsContrastThreshold,
  oklabToLinearSrgb,
  parseColorStrict,
  renderColorSystemMarkdown,
  sha256,
  validateDtcgDocument,
  verifyColorSystemIntegrity,
} from '../src/index.js';

function makeSpec(params?: {
  name?: string;
  intent?: string;
  category?: ProductCategoryEnum;
  themeMode?: ProductSpecification['visualConstraints']['themeMode'];
  brandPersonality?: string[];
  visualStatements?: string[];
}): ProductSpecification {
  return {
    $schema: 'https://schemas.uiforge.dev/v1/product-specification.json',
    specificationVersion: '1.0.0',
    revision: 1,
    productContext: {
      name: params?.name ?? 'UIForge Color Test',
      summary: params?.intent ?? 'Representative color system test specification.',
      originalUserIntent: params?.intent ?? 'Build a clear, accessible interface.',
      mode: 'GREENFIELD',
      engagementMode: 'NEW_PROJECT',
      inputFormat: 'DETAILED_TEXT',
      primaryCategory: params?.category ?? 'business-website',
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
        sourceEvidence: `User statement: ${st}`,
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
      reasons: ['Ready test spec.'],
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
  outcome?: DesignDecisionRecord['outcome'];
  preservedExclusions?: string[];
  brownfieldPreservationRequired?: boolean;
}): DesignDecisionRecord {
  const outcome = params.outcome ?? 'SELECTED';
  const selectedCandidateId = outcome.startsWith('SELECTED') ? 'VDC-01' : undefined;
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
    mode: params.brownfieldPreservationRequired ? 'BROWNFIELD' : 'GREENFIELD',
    engagementMode: params.brownfieldPreservationRequired ? 'EXISTING_IMPROVEMENT' : 'NEW_PROJECT',
    outcome,
    ...(selectedCandidateId ? { selectedCandidateId, selectedTitle: 'Selected Direction' } : {}),
    selectedDirectionIds: outcome.startsWith('SELECTED') ? params.directions : [],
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
      ...(selectedCandidateId ? { selectedCandidateId } : {}),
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
        brandFit: 'Default brand fit justification.',
        audienceFit: 'Default audience fit justification.',
        readability: 'Default readability justification.',
        contentFit: 'Default content fit justification.',
        usability: 'Default usability justification.',
        distinctiveness: 'Default distinctiveness justification.',
        technicalFeasibility: 'Default technical feasibility justification.',
        accessibility: 'Default accessibility justification.',
      },
      evaluations: selectedCandidateId
        ? [
            {
              candidateId: selectedCandidateId,
              title: 'Selected Direction',
              primaryDirectionId: params.directions[0]!,
              ...(params.directions[1] ? { secondaryDirectionId: params.directions[1] } : {}),
              eligible: true,
              hardConstraints: [
                {
                  constraintId: 'HC-A11Y-FLOOR',
                  description: 'WCAG 2.2 AA floor.',
                  passed: true,
                  verificationStatus: 'VERIFIED',
                  nonCompensable: true,
                  evidence: 'Verified.',
                },
                {
                  constraintId: 'HC-USER-EXCLUSIONS',
                  description: 'Exclusions preserved.',
                  passed: true,
                  verificationStatus: 'VERIFIED',
                  nonCompensable: true,
                  evidence: 'Verified.',
                },
                {
                  constraintId: 'HC-TECH-COMPAT',
                  description: 'Tech compatible.',
                  passed: true,
                  verificationStatus: 'VERIFIED',
                  nonCompensable: true,
                  evidence: 'Verified.',
                },
                {
                  constraintId: 'HC-BRAND-MANDATE',
                  description: 'Brand mandate.',
                  passed: true,
                  verificationStatus: 'VERIFIED',
                  nonCompensable: true,
                  evidence: 'Verified.',
                },
                {
                  constraintId: 'HC-SUITABILITY',
                  description: 'Direction suitable.',
                  passed: true,
                  verificationStatus: 'VERIFIED',
                  nonCompensable: true,
                  evidence: 'Verified.',
                },
              ],
              failedHardConstraints: [],
              criterionScores: criterionKeys.map((k) => ({
                criterion: k,
                score: 8,
                weight: 0.125,
                weightedContribution: 1,
                confidence: 'HIGH' as const,
                isHeuristic: true as const,
                evidenceRefs: ['EVID-COL-001'],
                rubricRationale: 'Synthetic valid rationale for color tests.',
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
    selectionRationale: ['Selected direction for color intelligence verification.'],
    rejectedOrDeferredAlternatives: [],
    referenceInfluence: {
      appliedMandatoryBrandRules: [],
      optionalInspirationsConsidered: [],
      conflictingReferenceSignals: [],
      originalityGuardrail:
        'Translate cues into original structures without copying protected designs.',
    },
    constraintsAndAssumptions: {
      hardConstraints: ['WCAG 2.2 AA'],
      preservedExclusions: params.preservedExclusions ?? [],
      assumptions: [],
      brownfieldPreservationRequired: params.brownfieldPreservationRequired ?? false,
    },
    confidence: 'HIGH',
    risksAndTradeOffs: [],
    requiredApprovals: [],
    unresolvedQuestions: [],
    limitations: ['SHA-256 tamper-evidence only, not authentication.'],
  };

  const hash = sha256(body);
  return { ...body, decisionId: `DDR-${hash.slice(0, 12).toUpperCase()}`, decisionHash: hash };
}

function makeBrownfieldAnalysis(samples: string[]): ProjectAnalysisResult {
  return {
    $schema: 'https://schemas.uiforge.dev/v1/project-analysis.json',
    execution: {
      analysisId: '123e4567-e89b-12d3-a456-426614174000',
      timestamp: '2026-12-31T12:00:00.000Z',
      durationMs: 25,
      analyzerVersion: '0.1.0',
    },
    analysis: {
      projectIdentity: {
        name: 'LegacyColorApp',
        framework: {
          name: 'next',
          version: '15.x',
          versionPrecision: 'range',
          router: 'app-router',
          confidence: 'HIGH',
          signals: ['next'],
        },
        language: { primary: 'typescript', strict: true, hasTsConfig: true },
        runtime: { nodeVersion: '>=22' },
        packageManager: { name: 'pnpm', lockfilePresent: true },
        workspace: { isMonorepo: false, apps: [] },
      },
      dependencies: {
        direct: { react: '^19.0.0' },
        devDependencies: {},
        scripts: {},
        tools: { buildTools: [], testFrameworks: [], linters: [] },
      },
      architecture: {
        routes: [],
        components: [],
        styling: {
          primaryEngine: 'tailwind',
          tailwindVersion: 'v4',
          cssVariablesCount: 6,
          cssFiles: ['src/app/globals.css'],
          hasDesignTokens: true,
          tokenFiles: [],
          iconLibraries: [],
          detectedDesignSystems: [],
        },
      },
      signals: {
        responsive: {
          hasViewportMeta: true,
          mediaQueriesCount: 1,
          responsiveUtilityClassesCount: 4,
        },
        accessibility: {
          ariaAttributesCount: 2,
          explicitRolesCount: 0,
          semanticElementsCount: 4,
          buttonsWithoutTypeCount: 0,
          imagesWithoutAltCount: 0,
          divButtonsCount: 0,
        },
        designTokens: { colorLiteralsCount: samples.length, spacingLiteralsCount: 0, samples },
      },
      git: { isGitRepository: true },
      coverage: {
        totalFilesFound: 5,
        totalFilesScanned: 5,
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

describe('@uiforge/tokens — Phase 09.3 Color Science, Scenarios & Adversarial Suite', () => {
  it('matches Björn Ottosson (2020) OKLab reference vectors, CSS Color 4 matrices, gamut mapping, and strict contrast rules', () => {
    // Independent authoritative OKLab vectors (linear sRGB -> OKLab)
    const vectors: Array<{
      name: string;
      rgb: { r: number; g: number; b: number };
      l: number;
      a: number;
      b: number;
    }> = [
      { name: 'black', rgb: { r: 0, g: 0, b: 0 }, l: 0, a: 0, b: 0 },
      { name: 'white', rgb: { r: 1, g: 1, b: 1 }, l: 1, a: 0, b: 0 },
      { name: 'red', rgb: { r: 1, g: 0, b: 0 }, l: 0.627955, a: 0.224863, b: 0.125846 },
      { name: 'green', rgb: { r: 0, g: 1, b: 0 }, l: 0.86644, a: -0.233888, b: 0.179498 },
      { name: 'blue', rgb: { r: 0, g: 0, b: 1 }, l: 0.452014, a: -0.032457, b: -0.311528 },
    ];
    for (const v of vectors) {
      const lab = linearSrgbToOklab(v.rgb);
      expect(lab.l).toBeCloseTo(v.l, 5);
      expect(lab.a).toBeCloseTo(v.a, 5);
      expect(lab.b).toBeCloseTo(v.b, 5);
      const back = oklabToLinearSrgb(lab);
      expect(back.r).toBeCloseTo(v.rgb.r, 5);
      expect(back.g).toBeCloseTo(v.rgb.g, 5);
      expect(back.b).toBeCloseTo(v.rgb.b, 5);

      const p3 = linearSrgbToLinearDisplayP3(v.rgb);
      const p3Back = linearDisplayP3ToLinearSrgb(p3);
      expect(p3Back.r).toBeCloseTo(v.rgb.r, 5);
      expect(p3Back.g).toBeCloseTo(v.rgb.g, 5);
      expect(p3Back.b).toBeCloseTo(v.rgb.b, 5);
    }

    // Strict parser rejects malformed / NaN / out-of-range inputs
    for (const bad of [
      '',
      'not-a-color',
      '#12',
      '#gggggg',
      'rgb(256, 0, 0)',
      'rgb(0, 0, 0, 1.5)',
      'hsl(120, 101%, 50%)',
      'oklch(NaN 0.1 120)',
      'oklch(Infinity 0.1 120)',
      'oklch(1.2 0.1 120)',
      'oklch(0.5 -0.1 120)',
      'oklch(0.5 0.9 120)',
      'oklch(0.5 0.1 120 / 2)',
      'oklch(0.5, 0.1, 120)',
      'color(display-p3 1.2 0 0)',
    ]) {
      expect(parseColorStrict(bad)).toBeNull();
    }

    // Wide-gamut OKLCH and Display P3 parsed & gamut-mapped cleanly via CSS Color 4 MINDE
    const wide = parseColorStrict('oklch(0.7 0.35 145)')!;
    expect(wide.inSrgbGamut).toBe(false);
    const mapped = gamutMapOklchToSrgb(wide.oklch);
    expect(mapped.gamutMapped).toBe(true);
    expect(mapped.hex).toMatch(/^#[0-9a-f]{6}$/);
    expect(mapped.deltaE).toBeGreaterThan(0);
    expect(Math.abs(mapped.mappedOklch.h - 145)).toBeLessThan(8);

    const p3Red = parseColorStrict('color(display-p3 1 0 0)')!;
    expect(p3Red.inSrgbGamut).toBe(false);
    expect(p3Red.inDisplayP3Gamut).toBe(true);
    expect(deltaEOK({ l: 0.5, a: 0, b: 0 }, { l: 0.52, a: 0, b: 0 })).toBeCloseTo(0.02, 6);

    // Exact contrast NEVER rounds a failing ratio upward into a passing result
    const almostPass = computeExactContrastRatio('#767676', '#ffffff')!;
    expect(almostPass).toBeGreaterThan(4.5); // classic WCAG AA boundary pass (#767676 on #fff ~ 4.54)
    const justFail = computeExactContrastRatio('#777777', '#ffffff')!;
    expect(justFail).toBeLessThan(4.5);
    expect(meetsContrastThreshold(justFail, 4.5)).toBe(false);
    expect(floorContrastRatio2(4.499)).toBe(4.49);
    expect(floorContrastRatio2(4.4999)).toBe(4.49);
    expect(meetsContrastThreshold(4.4999, 4.5)).toBe(false);
    expect(computeExactContrastRatio('#000000', '#ffffff')).toBe(21);
    expect(computeExactContrastRatio('rgba(0,0,0,0.5)', '#ffffff')).toBeNull();

    // Standard browser sRGB source-over alpha compositing
    const comp = compositeSrgbOver({ r: 0, g: 0, b: 0 }, 0.5, { r: 1, g: 1, b: 1 }, 1)!;
    expect(comp.hex).toBe('#808080');

    // Monotonic tonal ramp progression (50 lightest -> 950 darkest)
    const ramp = generateOklchRamp({
      role: 'test',
      label: 'Test',
      baseHue: 220,
      maxChroma: 0.14,
      source: 'DIRECTION_DERIVED',
      userApproved: false,
    });
    for (let i = 1; i < ramp.stops.length; i++) {
      expect(ramp.stops[i]!.oklch.l).toBeLessThan(ramp.stops[i - 1]!.oklch.l);
    }
  });

  it('produces genuinely contextual, non-stereotyped color systems across all 15 scenarios', () => {
    // 1. Editorial publication
    const edSpec = makeSpec({
      name: 'Meridian Journal',
      category: 'editorial',
      intent: 'Long-form editorial journal with warm reading experience.',
    });
    const editorial = buildColorSystem(makeDdr({ spec: edSpec, directions: ['VDIR-EDITORIAL'] }), {
      sourceSpecification: edSpec,
    });
    expect(editorial.readinessStatus).toBe('IMPLEMENTATION_READY');
    expect(editorial.neutralPalette.temperature).toBe('warm');
    expect(editorial.surfaceStrategy.kind).toBe('editorial');
    expect(editorial.brandPalette[0]?.approvalStatus).toBe('GENERATED_PROPOSAL');

    // 2. Developer documentation
    const devSpec = makeSpec({
      name: 'CoreDocs',
      category: 'developer-tools',
      intent: 'Developer API documentation with charts and CLI snippets.',
    });
    const docs = buildColorSystem(makeDdr({ spec: devSpec, directions: ['VDIR-TECHNICAL'] }), {
      sourceSpecification: devSpec,
    });
    expect(docs.neutralPalette.temperature).toBe('cool');
    expect(docs.surfaceStrategy.kind).toBe('high-density');
    expect(docs.categoricalNote).toBeDefined();

    // 3. Fintech dashboard
    const finSpec = makeSpec({
      name: 'LedgerPro',
      category: 'fintech',
      intent: 'Financial dashboard with balance tables.',
    });
    const fintech = buildColorSystem(makeDdr({ spec: finSpec, directions: ['VDIR-DATA-DENSE'] }), {
      sourceSpecification: finSpec,
    });
    expect(fintech.readinessStatus).toBe('IMPLEMENTATION_READY');
    expect(fintech.brandPalette[0]!.ramp.baseHue).toBeGreaterThan(180); // not red/green collision!

    // 4. Healthcare portal (anti-stereotype: NOT forced blue!)
    const hcSpec = makeSpec({
      name: 'CarePortal',
      category: 'healthcare',
      intent: 'Accessible patient portal.',
    });
    const health = buildColorSystem(makeDdr({ spec: hcSpec, directions: ['VDIR-MINIMALIST'] }), {
      sourceSpecification: hcSpec,
    });
    expect(health.brandPalette[0]!.ramp.baseHue).toBeLessThan(200); // serene teal-sage, not generic cobalt blue!
    expect(health.neutralPalette.temperature).toBe('warm');

    // 5. Luxury ecommerce (anti-stereotype: NOT forced black & gold, AND clear of destructive red!)
    const luxSpec = makeSpec({
      name: 'Maison Solene',
      category: 'ecommerce',
      intent: 'Luxury editorial ecommerce storefront.',
    });
    const luxury = buildColorSystem(makeDdr({ spec: luxSpec, directions: ['VDIR-LUXURY'] }), {
      sourceSpecification: luxSpec,
    });
    expect(luxury.themes[0]?.surfaces.find((s) => s.role === 'canvas')?.color.hex).not.toBe(
      '#000000',
    );
    const luxHue = luxury.brandPalette[0]!.ramp.baseHue;
    expect(luxHue < 70 || luxHue > 120).toBe(true); // not stereotyped gold
    expect(Math.min(Math.abs(luxHue - 26), 360 - Math.abs(luxHue - 26))).toBeGreaterThanOrEqual(28); // clear of destructive red
    expect(luxury.validation.issues.some((i) => i.code === 'SEMANTIC_HUE_COLLISION')).toBe(false);
    expect(editorial.validation.issues.some((i) => i.code === 'SEMANTIC_HUE_COLLISION')).toBe(
      false,
    );

    // 6. Consumer mobile app
    const consSpec = makeSpec({
      name: 'HabitLoop',
      category: 'consumer-applications',
      intent: 'Consumer mobile habit tracker.',
    });
    const consumer = buildColorSystem(
      makeDdr({ spec: consSpec, directions: ['VDIR-CONSUMER-FRIENDLY'] }),
      { sourceSpecification: consSpec },
    );
    expect(consumer.readinessStatus).toBe('IMPLEMENTATION_READY');

    // 7. Industrial control interface
    const indSpec = makeSpec({
      name: 'TurbineHMI',
      category: 'administration',
      intent: 'Industrial control panel for field operators.',
    });
    const industrial = buildColorSystem(
      makeDdr({ spec: indSpec, directions: ['VDIR-INDUSTRIAL'] }),
      { sourceSpecification: indSpec },
    );
    expect(industrial.surfaceStrategy.kind).toBe('flat');

    // 8. Playful educational app
    const eduSpec = makeSpec({
      name: 'SparkLearn',
      category: 'education',
      intent: 'Playful educational application for learners.',
    });
    const playful = buildColorSystem(makeDdr({ spec: eduSpec, directions: ['VDIR-PLAYFUL'] }), {
      sourceSpecification: eduSpec,
    });
    expect(playful.brandPalette.length).toBeGreaterThanOrEqual(2); // justified complementary accent

    // 9. Experimental creative portfolio
    const expSpec = makeSpec({
      name: 'Kinetik',
      category: 'portfolio',
      intent: 'Experimental creative studio portfolio.',
    });
    const experimental = buildColorSystem(
      makeDdr({ spec: expSpec, directions: ['VDIR-EXPERIMENTAL'] }),
      { sourceSpecification: expSpec },
    );
    expect(experimental.readinessStatus).toBe('IMPLEMENTATION_READY');

    // 10. Existing product with mandatory brownfield brand colors
    const bfSpec = makeSpec({
      name: 'LegacyBrand',
      intent: 'Refresh UI keeping existing brand palette.',
    });
    const bfDdr = makeDdr({
      spec: bfSpec,
      directions: ['VDIR-CORPORATE'],
      brownfieldPreservationRequired: true,
    });
    const bf = buildColorSystem(bfDdr, {
      sourceSpecification: bfSpec,
      projectAnalysis: makeBrownfieldAnalysis(['#0f766e']),
      existingTokens: [
        {
          name: '--brand-primary',
          rawValue: '#0f766e',
          sourceFile: 'src/globals.css',
          format: 'css-var',
          targetTokenPath: 'semantic.action.primary-action.solid',
        },
        {
          name: '--dup-primary',
          rawValue: '#0f766e',
          sourceFile: 'src/legacy.css',
          format: 'css-var',
        },
      ],
    });
    expect(bf.brandPalette[0]?.originalColor?.hex).toBe('#0f766e');
    expect(bf.brandPalette[0]?.originalPreserved).toBe(true);
    expect(bf.brownfieldPreservation.mappedTokens.some((m) => m.disposition === 'REDUNDANT')).toBe(
      true,
    );

    // Non-exhaustive Phase 06 warning when existingTokens[] absent
    const bfPartial = buildColorSystem(bfDdr, {
      sourceSpecification: bfSpec,
      projectAnalysis: makeBrownfieldAnalysis(['#0f766e']),
    });
    expect(bfPartial.brownfieldPreservation.inventoryComplete).toBe(false);

    // 11. Light-only product (dark prohibited — never generated even under DUAL/SYSTEM!)
    const lightSpec = makeSpec({
      name: 'PrintArchive',
      themeMode: 'SYSTEM',
      intent: 'Digital reading archive with no dark mode.',
      visualStatements: ['Never use dark mode.'],
    });
    const lightOnly = buildColorSystem(
      makeDdr({
        spec: lightSpec,
        directions: ['VDIR-EDITORIAL'],
        preservedExclusions: ['no dark mode'],
      }),
      { sourceSpecification: lightSpec },
    );
    expect(lightOnly.themes.every((t) => t.polarity === 'light')).toBe(true);
    expect(lightOnly.themePolicy.systemPreferenceSupported).toBe(false);
    expect(lightOnly.themePolicy.prohibitedThemeModes).toContain('DARK');

    // 12. Dark-only product (light prohibited — deep slate canvas, NOT #000000!)
    const darkSpec = makeSpec({
      name: 'NightOps',
      themeMode: 'SYSTEM',
      intent: 'Control console with no light mode.',
      visualStatements: ['Prohibit light mode.'],
    });
    const darkOnly = buildColorSystem(
      makeDdr({
        spec: darkSpec,
        directions: ['VDIR-TECHNICAL'],
        preservedExclusions: ['no light mode'],
      }),
      { sourceSpecification: darkSpec },
    );
    expect(darkOnly.themes.every((t) => t.polarity === 'dark')).toBe(true);
    expect(darkOnly.themes[0]?.surfaces.find((s) => s.role === 'canvas')?.color.hex).not.toBe(
      '#000000',
    );

    // 13. Hybrid visual direction (Swiss + Editorial warms neutral ground)
    const hybSpec = makeSpec({ name: 'SwissEd', category: 'business-website' });
    const hybrid = buildColorSystem(
      makeDdr({ spec: hybSpec, directions: ['VDIR-SWISS', 'VDIR-EDITORIAL'] }),
      { sourceSpecification: hybSpec },
    );
    expect(hybrid.neutralPalette.temperature).toBe('warm');

    // 14. Conflicting mandatory brand & accessibility requirement (bright yellow + locked white text)
    const confSpec = makeSpec({ name: 'SolarBrand', category: 'ecommerce' });
    const conflict = buildColorSystem(makeDdr({ spec: confSpec, directions: ['VDIR-CORPORATE'] }), {
      sourceSpecification: confSpec,
      brandColors: [
        { role: 'primary', color: '#facc15', mandatory: true, lockedOnColor: '#ffffff' },
      ],
    });
    expect(conflict.readinessStatus).toBe('BLOCKED');
    expect(conflict.validation.issues.some((i) => i.code === 'BRAND_CONTRAST_CONFLICT')).toBe(true);
    expect(conflict.brandPalette[0]?.originalColor?.hex).toBe('#facc15');
    expect(conflict.brandPalette[0]?.accessibleAlternatives.length).toBeGreaterThan(0);

    // Without locked white text, bright yellow fill is preserved AND paired with dark ink!
    const repaired = buildColorSystem(makeDdr({ spec: confSpec, directions: ['VDIR-CORPORATE'] }), {
      sourceSpecification: confSpec,
      brandColors: [{ role: 'primary', color: '#facc15', mandatory: true }],
    });
    expect(repaired.readinessStatus).toBe('IMPLEMENTATION_READY');
    const lightBtn = repaired.themes
      .find((t) => t.themeId === 'light')
      ?.semantics.find((s) => s.family === 'primary-action');
    expect(lightBtn?.solidBg).toBe('#facc15');
    expect(lightBtn?.onSolidFg).toBe('#0f1216');

    // 15. Minimal / ambiguous spec
    const minimal = buildColorSystem(
      makeDdr({ spec: makeSpec({ name: 'Min' }), directions: ['VDIR-MINIMALIST'] }),
    );
    expect(minimal.confidence).toBe('LOW');
    expect(minimal.brandPalette[0]?.approvalStatus).toBe('GENERATED_PROPOSAL');
  });

  it('supports all 12 directions, counterfactuals, Phase 09.2 typography contrast linkage, and DTCG 2025.10 export', () => {
    const dirs: VisualDirectionId[] = [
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
      'VDIR-CONSUMER-FRIENDLY',
      'VDIR-INDUSTRIAL',
    ];
    for (const d of dirs) {
      const spec = makeSpec({ name: `Dir-${d}` });
      const sys = buildColorSystem(makeDdr({ spec, directions: [d] }), {
        sourceSpecification: spec,
      });
      expect(sys.validation.valid).toBe(true);
      expect(sys.readinessStatus).toBe('IMPLEMENTATION_READY');
      expect(Object.isFrozen(sys)).toBe(true);
      expect(sys.cvdDiagnostics.every((c) => c.isCertification === false)).toBe(true);
    }

    // Counterfactual: Same direction, different brand colors
    const baseSpec = makeSpec({ name: 'BrandA', category: 'business-website' });
    const ddr = makeDdr({ spec: baseSpec, directions: ['VDIR-CORPORATE'] });
    const c1 = buildColorSystem(ddr, {
      sourceSpecification: baseSpec,
      brandColors: [{ role: 'primary', color: '#1e40af' }],
    });
    const c2 = buildColorSystem(ddr, {
      sourceSpecification: baseSpec,
      brandColors: [{ role: 'primary', color: '#881337' }],
    });
    expect(c1.brandPalette[0]?.originalColor?.hex).not.toBe(c2.brandPalette[0]?.originalColor?.hex);

    // Counterfactual: Same brand, different directions (Editorial vs Brutalist)
    const edSame = buildColorSystem(makeDdr({ spec: baseSpec, directions: ['VDIR-EDITORIAL'] }), {
      sourceSpecification: baseSpec,
      brandColors: [{ role: 'primary', color: '#0f766e' }],
    });
    const brSame = buildColorSystem(makeDdr({ spec: baseSpec, directions: ['VDIR-BRUTALIST'] }), {
      sourceSpecification: baseSpec,
      brandColors: [{ role: 'primary', color: '#0f766e' }],
    });
    expect(edSame.surfaceStrategy.kind).not.toBe(brSame.surfaceStrategy.kind);
    expect(edSame.neutralPalette.temperature).not.toBe(brSame.neutralPalette.temperature);

    // Counterfactual: Same mandatory color, AA vs AAA contrast targets
    const aa = buildColorSystem(ddr, { sourceSpecification: baseSpec, contrastTarget: 'AA' });
    const aaa = buildColorSystem(ddr, { sourceSpecification: baseSpec, contrastTarget: 'AAA' });
    const aaMuted = aa.contrastMatrix.find((m) => m.pairId.includes('LIGHT-FG-MUTED'));
    const aaaMuted = aaa.contrastMatrix.find((m) => m.pairId.includes('LIGHT-FG-MUTED'));
    expect(aaMuted?.requiredRatio).toBe(4.5);
    expect(aaaMuted?.requiredRatio).toBe(7);

    // Counterfactual: Light vs Dark intentional elevation lightening (NOT inversion)
    const darkTheme = aa.themes.find((t) => t.themeId === 'dark')!;
    const dCanvas = darkTheme.surfaces.find((s) => s.role === 'canvas')!.color.oklch.l;
    const dPrimary = darkTheme.surfaces.find((s) => s.role === 'surface.primary')!.color.oklch.l;
    const dElev = darkTheme.surfaces.find((s) => s.role === 'surface.elevated')!.color.oklch.l;
    expect(dPrimary).toBeGreaterThan(dCanvas);
    expect(dElev).toBeGreaterThan(dPrimary);

    // Counterfactual: Phase 09.2 TypographySystem drives large-text (3:1) vs normal-text (4.5:1)
    const typSys = buildTypographySystem(ddr, { sourceSpecification: baseSpec });
    const withTyp = buildColorSystem(ddr, {
      sourceSpecification: baseSpec,
      typographySystem: typSys,
    });
    expect(withTyp.provenance.typographyId).toBe(typSys.typographyId);
    const headingRow = withTyp.contrastMatrix.find((m) =>
      m.pairId.includes('LIGHT-HEADING-CANVAS'),
    );
    expect(headingRow?.classification).toBe('large-text');
    expect(headingRow?.requiredRatio).toBe(3);

    // Tampered TypographySystem rejected!
    const badTyp = buildColorSystem(ddr, {
      sourceSpecification: baseSpec,
      typographySystem: { ...typSys, engineVersion: '9.9.9' },
    });
    expect(badTyp.validation.issues.some((i) => i.code === 'TYPOGRAPHY_INTEGRITY_ERROR')).toBe(
      true,
    );

    // Determinism, deep immutability, and verifyColorSystemIntegrity()
    const det1 = buildColorSystem(ddr, { sourceSpecification: baseSpec, typographySystem: typSys });
    const det2 = buildColorSystem(ddr, { sourceSpecification: baseSpec, typographySystem: typSys });
    expect(det1.colorId).toBe(det2.colorId);
    expect(det1.colorHash).toBe(det2.colorHash);
    expect(verifyColorSystemIntegrity(det1)).toEqual({ valid: true });
    expect(verifyColorSystemIntegrity({ ...det1, engineVersion: '9.9.9' }).valid).toBe(false);
    expect(verifyColorSystemIntegrity({ ...det1, colorId: 'CLR-000000000000' }).valid).toBe(false);
    expect(() => {
      (det1.brandPalette[0] as { approvalStatus: string }).approvalStatus = 'USER_APPROVED';
    }).toThrow();

    // Brownfield preservation vs explicit allowRedesign
    const bfSpec = makeSpec({ name: 'BF', intent: 'Redesign permitted.' });
    const bfDdr = makeDdr({
      spec: bfSpec,
      directions: ['VDIR-EDITORIAL'],
      brownfieldPreservationRequired: true,
    });
    const preserved = buildColorSystem(bfDdr, {
      sourceSpecification: bfSpec,
      existingTokens: [
        { name: '--brand', rawValue: '#0f766e', sourceFile: 'a.css', format: 'css-var' },
      ],
    });
    const redesigned = buildColorSystem(bfDdr, {
      sourceSpecification: bfSpec,
      existingTokens: [
        { name: '--brand', rawValue: '#0f766e', sourceFile: 'a.css', format: 'css-var' },
      ],
      allowRedesign: true,
    });
    expect(preserved.brandPalette[0]?.originalColor?.hex).toBe('#0f766e');
    expect(redesigned.brandPalette[0]?.approvalStatus).toBe('GENERATED_PROPOSAL');

    // DTCG 2025.10 Color Module export & standalone theme docs round-trip strictly!
    const dtcg = exportColorToDtcgDocument(det1);
    expect(dtcg.$schema).toBe('https://www.designtokens.org/schemas/2025.10/format.json');
    const dtcgVal = validateDtcgDocument(dtcg);
    expect(dtcgVal.valid).toBe(true);
    expect(dtcgVal.resolvedCount).toBe(dtcgVal.tokenCount);

    const themeDocs = exportColorThemeDtcgDocuments(det1);
    expect(Object.keys(themeDocs)).toEqual(['light', 'dark']);
    for (const doc of Object.values(themeDocs)) {
      const tv = validateDtcgDocument(doc);
      expect(tv.valid).toBe(true);
      expect('$theme' in doc).toBe(false);
    }

    // Markdown report parity
    const md = renderColorSystemMarkdown(det1);
    expect(md).toContain(det1.colorId);
    expect(md).toContain('not authentication');
    expect(md).toContain('VERIFIED');
  });

  it('catches adversarial failures: tampered DDR, unknown translucency, exclusions, theme prohibitions, hue collisions, and broken invariants', () => {
    const spec = makeSpec({ name: 'AdvTest', intent: 'No blue accents allowed.' });
    const ddr = makeDdr({ spec, directions: ['VDIR-CORPORATE'], preservedExclusions: ['no blue'] });

    // Tampered DDR throws even with allowArchitecturalPreview
    try {
      buildColorSystem({ ...ddr, productName: 'Evil' }, { allowArchitecturalPreview: true });
      throw new Error('Expected ERR_SECURITY_TOKEN_TAMPERED');
    } catch (e) {
      expect(e).toBeInstanceOf(UIForgeError);
      expect((e as UIForgeError).code).toBe(ErrorCode.ERR_SECURITY_TOKEN_TAMPERED);
    }

    // NO_SELECTION_NO_VIABLE -> preview-only
    const blocked = buildColorSystem(
      makeDdr({ spec, directions: ['VDIR-CORPORATE'], outcome: 'NO_SELECTION_NO_VIABLE' }),
      { allowArchitecturalPreview: true },
    );
    expect(blocked.readinessStatus).toBe('BLOCKED_PREVIEW_ONLY');

    // Generated seed shifts away from excluded blue band [215, 280]
    const shifted = buildColorSystem(ddr, { sourceSpecification: spec });
    const shiftedHue = shifted.brandPalette[0]!.ramp.baseHue;
    expect(shiftedHue < 215 || shiftedHue > 280).toBe(true);

    // Mandatory blue color violates exclusion -> EXCLUSION_CONFLICT
    const excConflict = buildColorSystem(ddr, {
      sourceSpecification: spec,
      brandColors: [{ role: 'primary', color: '#1d4ed8', mandatory: true }],
    });
    expect(excConflict.readinessStatus).toBe('BLOCKED');
    expect(excConflict.validation.issues.some((i) => i.code === 'EXCLUSION_CONFLICT')).toBe(true);

    // Brand red triggers SEMANTIC_HUE_COLLISION warning (ANTI-COL-004)
    const redSpec = makeSpec({ name: 'RedBrand' });
    const redSys = buildColorSystem(makeDdr({ spec: redSpec, directions: ['VDIR-CORPORATE'] }), {
      sourceSpecification: redSpec,
      brandColors: [{ role: 'primary', color: '#dc2626' }],
    });
    expect(redSys.validation.issues.some((i) => i.code === 'SEMANTIC_HUE_COLLISION')).toBe(true);

    // Translucent surface without compositing background stays UNVERIFIED & drops confidence to LOW
    const transSys = buildColorSystem(makeDdr({ spec: redSpec, directions: ['VDIR-SWISS'] }), {
      sourceSpecification: redSpec,
      customTranslucentSurface: { role: 'surface.glass', color: 'rgba(255, 255, 255, 0.35)' },
    });
    expect(transSys.confidence).toBe('LOW');
    const glassRow = transSys.contrastMatrix.find((m) => m.backgroundRole === 'surface.glass');
    expect(glassRow?.status).toBe('UNVERIFIED');
    expect(glassRow?.compositingContext).toBe('unknown-translucent');

    // Both themes prohibited -> PROHIBITED_THEME_GENERATED blocks cleanly
    const bothProhSpec = makeSpec({
      name: 'Impossible',
      intent: 'No light mode and no dark mode.',
      visualStatements: ['No light mode.', 'No dark mode.'],
    });
    const bothProh = buildColorSystem(
      makeDdr({
        spec: bothProhSpec,
        directions: ['VDIR-SWISS'],
        preservedExclusions: ['no light mode', 'no dark mode'],
      }),
      { sourceSpecification: bothProhSpec },
    );
    expect(bothProh.readinessStatus).toBe('BLOCKED');
    expect(bothProh.validation.issues.some((i) => i.code === 'PROHIBITED_THEME_GENERATED')).toBe(
      true,
    );

    // Direct validator mutation probes: reversed ramp, pitch-black dark mode, missing SC 1.4.1 cues, theme parity break, unauthorized brand mutation
    const validBase = buildColorSystem(makeDdr({ spec: redSpec, directions: ['VDIR-SWISS'] }), {
      sourceSpecification: redSpec,
    });
    const badRamp = {
      ...validBase.neutralPalette.ramp,
      stops: [...validBase.neutralPalette.ramp.stops].reverse(),
    };
    const mutatedThemes = validBase.themes.map((t) => {
      if (t.themeId === 'dark') {
        return {
          ...t,
          surfaces: t.surfaces.map((s) =>
            s.role === 'canvas' ? { ...s, color: { ...s.color, hex: '#000000' } } : s,
          ),
          foregrounds: t.foregrounds.map((f) =>
            f.role === 'foreground.muted' ? { ...f, isOpacityDerived: true } : f,
          ),
          semantics: t.semantics.filter((s) => s.family !== 'warning'),
        };
      }
      return {
        ...t,
        semantics: t.semantics.map((s) =>
          s.family === 'error' ? { ...s, nonColorCueRequired: false, supportingCues: [] } : s,
        ),
      };
    });
    const dirVal = evaluateColorContrastMatrixAndValidate({
      constraints: {
        productCategory: 'business-website',
        primaryDirection: 'VDIR-SWISS',
        corpus: '',
        excludedHueBands: [],
        avoidNeon: false,
        avoidPureBlack: true,
        prohibitedThemeModes: [],
        requestedMode: 'DUAL',
        contrastTarget: 'AA',
        categoricalRequired: false,
        contradictions: [],
        brandKeywords: [],
      },
      brandPalette: validBase.brandPalette.map((b) => ({
        ...b,
        originalColor: parseColorStrict('#123456')
          ? validBase.themes[0]!.surfaces[0]!.color
          : undefined,
        originalPreserved: false,
      })),
      neutralRamp: badRamp,
      themes: mutatedThemes,
    });
    const codes = new Set(dirVal.validation.issues.map((i) => i.code));
    expect(codes.has('REVERSED_OR_DUPLICATE_RAMP')).toBe(true);
    expect(codes.has('PITCH_BLACK_DARK_SURFACE')).toBe(true);
    expect(codes.has('OPACITY_TEXT_HIERARCHY')).toBe(true);
    expect(codes.has('MISSING_SEMANTIC_ROLE')).toBe(true);
    expect(codes.has('THEME_PARITY_VIOLATION')).toBe(true);
    expect(codes.has('COLOR_ONLY_COMMUNICATION')).toBe(true);
    expect(codes.has('UNAUTHORIZED_BRAND_MUTATION')).toBe(true);
  });

  it('passes zero-trust forensic audit regressions (DEF-093-01..09)', () => {
    // DEF-093-01: Unrelated / stale valid-hash TypographySystem MUST be rejected
    const specA = makeSpec({ name: 'EditorialA', category: 'editorial' });
    const ddrA = makeDdr({ spec: specA, directions: ['VDIR-EDITORIAL'] });
    const specB = makeSpec({ name: 'FintechB', category: 'fintech' });
    const ddrB = makeDdr({ spec: specB, directions: ['VDIR-DATA-DENSE'] });
    const typB = buildTypographySystem(ddrB, { sourceSpecification: specB });
    const rejectedForeign = buildColorSystem(ddrA, {
      sourceSpecification: specA,
      typographySystem: typB,
    });
    expect(rejectedForeign.readinessStatus).toBe('BLOCKED');
    expect(
      rejectedForeign.validation.issues.some((i) => i.code === 'TYPOGRAPHY_INTEGRITY_ERROR'),
    ).toBe(true);
    expect(rejectedForeign.provenance.typographyId).toBeUndefined();

    // DEF-093-02: UNRESOLVED themeMode stays UNRESOLVED with single PROPOSED_DEFAULT theme (never silent DUAL!)
    const unresSpec = makeSpec({ name: 'UnresTheme', themeMode: 'UNRESOLVED' });
    const unres = buildColorSystem(makeDdr({ spec: unresSpec, directions: ['VDIR-SWISS'] }), {
      sourceSpecification: unresSpec,
    });
    expect(unres.themePolicy.requestedMode).toBe('UNRESOLVED');
    expect(unres.themePolicy.modeResolution).toBe('PROPOSED_DEFAULT');
    expect(unres.themePolicy.generatedThemeIds).toEqual(['light']);
    expect(unres.confidence).not.toBe('HIGH');
    expect(unres.unresolvedRequirements.some((r) => r.includes('UNRESOLVED'))).toBe(true);

    // DEF-093-03: Mandatory achromatic BLACK & WHITE never trigger false SEMANTIC_HUE_COLLISION
    // and never receive arbitrary chromatic focus rings; low button-canvas separation emits WARNING
    const blackSys = buildColorSystem(ddrA, {
      sourceSpecification: specA,
      brandColors: [{ role: 'primary', color: '#000000', mandatory: true }],
    });
    const whiteSys = buildColorSystem(ddrA, {
      sourceSpecification: specA,
      brandColors: [{ role: 'primary', color: '#ffffff', mandatory: true }],
    });
    expect(blackSys.validation.issues.some((i) => i.code === 'SEMANTIC_HUE_COLLISION')).toBe(false);
    expect(whiteSys.validation.issues.some((i) => i.code === 'SEMANTIC_HUE_COLLISION')).toBe(false);
    expect(blackSys.brandPalette[0]!.ramp.maxChroma).toBeLessThan(0.02);
    expect(
      blackSys.validation.issues.some(
        (i) => i.target.includes('dark.primary-action.solidBg') && i.severity === 'WARNING',
      ),
    ).toBe(true);

    // DEF-093-04: Mandatory RED (#dc2626) remains IMPLEMENTATION_READY (hover/active shift direction-aware!)
    // while emitting non-blocking SEMANTIC_HUE_COLLISION warning (ANTI-COL-004)
    const redSys = buildColorSystem(ddrA, {
      sourceSpecification: specA,
      brandColors: [{ role: 'primary', color: '#dc2626', mandatory: true }],
    });
    expect(redSys.readinessStatus).toBe('IMPLEMENTATION_READY');
    expect(redSys.validation.issues.some((i) => i.code === 'SEMANTIC_HUE_COLLISION')).toBe(true);

    // DEF-093-05 & DEF-093-06: Exhaustive matrix has zero duplicate pairIds, covers links/visited/muted-elev/selected/inverse/all-family hover+active,
    // checks dual-color ring-to-halo separation, and keeps SC 2.4.13 geometry + SC 2.4.11 UNVERIFIED runtime!
    const pairIds = redSys.contrastMatrix.map((m) => m.pairId);
    expect(new Set(pairIds).size).toBe(pairIds.length);
    for (const marker of [
      'LIGHT-LINK-CANVAS',
      'LIGHT-LINK-VISITED-CANVAS',
      'LIGHT-FG-MUTED-SURFACE-ELEVATED',
      'LIGHT-FG-SEC-SURFACE-ELEVATED',
      'LIGHT-SELECTED-FG-PRI',
      'LIGHT-INVERSE-ON-PRI',
      'LIGHT-FG-ON-BRAND',
      'LIGHT-SUCCESS-HOVER',
      'LIGHT-ERROR-ACTIVE',
      'LIGHT-WARNING-HOVER',
      'LIGHT-INFO-ACTIVE',
      'LIGHT-FOCUS-RING-HALO-ADJ',
      'LIGHT-FOCUS-GEOMETRY-RUNTIME',
      'LIGHT-FOCUS-NOT-OBSCURED',
    ]) {
      expect(pairIds.some((id) => id.endsWith(marker))).toBe(true);
    }
    const geomRow = redSys.contrastMatrix.find((m) =>
      m.pairId.endsWith('LIGHT-FOCUS-GEOMETRY-RUNTIME'),
    );
    expect(geomRow?.status).toBe('UNVERIFIED');
    expect(geomRow?.wcagCriterion).toBe('SC 2.4.13');
    const haloAdj = redSys.contrastMatrix.find((m) =>
      m.pairId.endsWith('LIGHT-FOCUS-RING-HALO-ADJ'),
    );
    expect(haloAdj?.status).toBe('VERIFIED');
    expect(haloAdj?.exactRatio).toBeGreaterThanOrEqual(3);

    // DEF-093-07: Official CSS Color 4 §14.2.2 initial E < JND short-circuit matches clipped color directly
    const nearGamut = { l: 0.85, c: 0.18, h: 95 };
    const mappedNear = gamutMapOklchToSrgb(nearGamut);
    expect(mappedNear.gamutMapped).toBe(true);
    expect(mappedNear.deltaE).toBeLessThan(0.02);

    // DEF-093-08: Exact zero DTCG hex drift across EVERY emitted primitive token
    const dtcg = exportColorToDtcgDocument(redSys);
    const prims = redSys.tokenIntegration.primitiveTokens;
    for (const tok of prims) {
      let cur: Record<string, unknown> = dtcg;
      for (const seg of tok.path.split('.')) cur = cur[seg] as Record<string, unknown>;
      const val = cur.$value as { colorSpace?: string; hex?: string };
      expect(val.colorSpace).toBe('oklch');
      expect(val.hex).toMatch(/^#[0-9a-f]{6}$/);
      const expectedHex = tok.$description.match(/sRGB fallback: (#[0-9a-f]{6})/)?.[1];
      if (expectedHex) {
        expect(val.hex).toBe(expectedHex);
      }
    }
  });
});
