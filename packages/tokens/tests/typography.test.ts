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
  buildTypographySystem,
  exportTypographyToDtcgDocument,
  listFontCatalogue,
  renderTypographySystemMarkdown,
  sha256,
  validateDtcgDocument,
  validateTypographySystem,
  verifyTypographySystemIntegrity,
} from '../src/index.js';

function makeSpec(params?: {
  name?: string;
  intent?: string;
  category?: ProductCategoryEnum;
  pages?: ProductSpecification['requiredPages']['confirmed'];
}): ProductSpecification {
  return {
    $schema: 'https://schemas.uiforge.dev/v1/product-specification.json',
    specificationVersion: '1.0.0',
    revision: 1,
    productContext: {
      name: params?.name ?? 'UIForge Test Product',
      summary: params?.intent ?? 'Representative typography test specification.',
      originalUserIntent: params?.intent ?? 'Build a clear, accessible product interface.',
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
    businessGoals: {
      status: 'STATED',
      goals: [],
      proposedMetrics: [],
    },
    requiredPages: {
      status: params?.pages?.length ? 'STATED' : 'UNRESOLVED',
      confirmed: params?.pages ?? [],
      proposed: [],
      outOfScope: [],
      unresolved: [],
    },
    userJourneys: { status: 'UNRESOLVED', items: [] },
    functionalRequirements: { status: 'STATED', items: [] },
    nonFunctionalRequirements: { items: [] },
    visualConstraints: {
      status: 'STATED',
      themeMode: 'DUAL',
      preserveExistingIdentity: false,
      brandPersonality: [],
      items: [],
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
  requiredApprovals?: string[];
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
                  description: 'WCAG 2.2 AA floor intact.',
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
                evidenceRefs: ['EVID-TYP-001'],
                rubricRationale: 'Synthetic valid rationale for typography tests.',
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
    selectionRationale: ['Selected direction for typography intelligence verification.'],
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
    requiredApprovals: params.requiredApprovals ?? [],
    unresolvedQuestions: [],
    limitations: ['SHA-256 tamper-evidence only, not authentication.'],
  };

  const hash = sha256(body);
  return {
    ...body,
    decisionId: `DDR-${hash.slice(0, 12).toUpperCase()}`,
    decisionHash: hash,
  };
}

function makeBrownfieldAnalysis(
  fonts: ProjectAnalysisResult['analysis']['architecture']['styling']['fonts'],
): ProjectAnalysisResult {
  return {
    $schema: 'https://schemas.uiforge.dev/v1/project-analysis.json',
    execution: {
      analysisId: '123e4567-e89b-12d3-a456-426614174000',
      timestamp: '2026-12-30T12:00:00.000Z',
      durationMs: 25,
      analyzerVersion: '0.1.0',
    },
    analysis: {
      projectIdentity: {
        name: 'LegacyApp',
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
          cssVariablesCount: 4,
          cssFiles: ['src/app/globals.css'],
          hasDesignTokens: true,
          tokenFiles: [],
          fonts,
          iconLibraries: [],
          detectedDesignSystems: [],
        },
      },
      signals: {
        responsive: {
          hasViewportMeta: true,
          mediaQueriesCount: 1,
          responsiveUtilityClassesCount: 5,
        },
        accessibility: {
          ariaAttributesCount: 2,
          explicitRolesCount: 0,
          semanticElementsCount: 4,
          buttonsWithoutTypeCount: 0,
          imagesWithoutAltCount: 0,
          divButtonsCount: 0,
        },
        designTokens: { colorLiteralsCount: 0, spacingLiteralsCount: 0, samples: [] },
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

describe('@uiforge/tokens — Phase 09.2 Intelligent Typography System (12 Scenarios & Adversarial Suite)', () => {
  const fontFor = (sys: ReturnType<typeof buildTypographySystem>, slot: string) =>
    sys.fontSelections.find((s) => s.slot === slot)?.catalogueId;

  it('produces genuinely distinct, validated typography systems across scenarios 1–8', () => {
    // 1. Editorial magazine
    const editorialSpec = makeSpec({
      name: 'Meridian Journal',
      intent: 'Long-form investigative editorial magazine.',
      category: 'editorial',
      pages: [
        {
          id: 'PG-1',
          name: 'Article',
          route: '/articles',
          purpose: 'Sustained prose reading.',
          classification: 'REQUIRED',
          origin: 'EXPLICIT_USER_REQUIREMENT',
          confidence: 'HIGH',
          approvalStatus: 'CONFIRMED',
          provenanceTag: 'CONFIRMED',
          dependencies: [],
          sourceEvidence: 'User requested article page.',
        },
      ],
    });
    const editorial = buildTypographySystem(
      makeDdr({ spec: editorialSpec, directions: ['VDIR-EDITORIAL'] }),
      { sourceSpecification: editorialSpec },
    );
    expect(editorial.readinessStatus).toBe('IMPLEMENTATION_READY');
    expect(fontFor(editorial, 'display')).toBe('newsreader');
    expect(fontFor(editorial, 'body')).toBe('source-serif-4');
    expect(fontFor(editorial, 'control')).toBe('source-sans-3');
    expect(fontFor(editorial, 'code')).toBe('system-mono-stack');
    expect(editorial.pairingStrategy.mode).toBe('TRI_FAMILY');
    expect(editorial.pairingStrategy.familyCount).toBe(3);
    expect(editorial.performanceConsiderations.estimatedRequestCount).toBe(3);
    expect(editorial.typeScale.strategy).toBe('fluid');
    expect(editorial.typeScale.ratioFactor).toBe(1.25);
    expect(editorial.headingHierarchy.pageAware).toBe(true);
    expect(editorial.tokenIntegration.fluidScales.length).toBeGreaterThanOrEqual(3);

    // 2. Developer documentation
    const docsSpec = makeSpec({
      name: 'CoreDocs',
      intent: 'Developer documentation with CLI references.',
      category: 'developer-tools',
    });
    const docs = buildTypographySystem(
      makeDdr({ spec: docsSpec, directions: ['VDIR-TECHNICAL'] }),
      { sourceSpecification: docsSpec },
    );
    expect(fontFor(docs, 'body')).toBe('ibm-plex-sans');
    expect(fontFor(docs, 'code')).toBe('jetbrains-mono');
    expect(docs.typeScale.ratioFactor).toBe(1.125);

    // 3. Data-dense financial dashboard
    const finSpec = makeSpec({
      name: 'TreasuryGrid',
      intent: 'Data-dense financial dashboard with tabular balance sheets.',
      category: 'fintech',
    });
    const fintech = buildTypographySystem(
      makeDdr({ spec: finSpec, directions: ['VDIR-DATA-DENSE'] }),
      { sourceSpecification: finSpec },
    );
    expect(fintech.readinessStatus).toBe('IMPLEMENTATION_READY');
    expect(fontFor(fintech, 'body')).toBe('ibm-plex-sans');
    expect(fintech.typeScale.ratioFactor).toBe(1.067);
    expect(fintech.typeScale.baseSizeRem).toBe(0.875);
    const numericStep = fintech.typeScale.steps.find((s) => s.role === 'numeric');
    expect(numericStep?.fontVariantNumeric).toContain('tabular-nums');
    expect(numericStep?.textAlignDefault).toBe('end');

    // 4. Healthcare patient portal (static Atkinson Hyperlegible [400, 700] — zero synthetic 500/600!)
    const healthSpec = makeSpec({
      name: 'CarePortal',
      intent: 'Accessible healthcare patient portal.',
      category: 'healthcare',
    });
    const healthcare = buildTypographySystem(
      makeDdr({ spec: healthSpec, directions: ['VDIR-MINIMALIST'] }),
      { sourceSpecification: healthSpec },
    );
    expect(healthcare.readinessStatus).toBe('IMPLEMENTATION_READY');
    expect(healthcare.pairingStrategy.mode).toBe('SINGLE_FAMILY');
    expect(healthcare.pairingStrategy.familyCount).toBe(1);
    expect(fontFor(healthcare, 'body')).toBe('atkinson-hyperlegible');
    expect(fontFor(healthcare, 'code')).toBe('system-mono-stack');
    expect(healthcare.weightMappings.every((w) => w.weight === 400 || w.weight === 700)).toBe(true);
    expect(healthcare.weightMappings.every((w) => w.supportedByFont && !w.isSyntheticRisk)).toBe(
      true,
    );

    // 5. Premium ecommerce
    const luxSpec = makeSpec({
      name: 'Atelier Lumière',
      intent: 'Luxury editorial ecommerce storefront.',
      category: 'ecommerce',
    });
    const luxury = buildTypographySystem(makeDdr({ spec: luxSpec, directions: ['VDIR-LUXURY'] }), {
      sourceSpecification: luxSpec,
    });
    expect(fontFor(luxury, 'display')).toBe('fraunces');
    expect(fontFor(luxury, 'body')).toBe('plus-jakarta-sans');
    expect(luxury.weightMappings.find((w) => w.role === 'body')?.weight).toBe(400);

    // 6. Consumer mobile application (single family — never forces unnecessary 2nd font!)
    const consSpec = makeSpec({
      name: 'HabitLoop',
      intent: 'Consumer mobile habit tracker.',
      category: 'consumer-applications',
    });
    const consumer = buildTypographySystem(
      makeDdr({ spec: consSpec, directions: ['VDIR-CONSUMER-FRIENDLY'] }),
      { sourceSpecification: consSpec },
    );
    expect(consumer.pairingStrategy.mode).toBe('SINGLE_FAMILY');
    expect(consumer.pairingStrategy.familyCount).toBe(1);
    expect(fontFor(consumer, 'body')).toBe('plus-jakarta-sans');
    expect(fontFor(consumer, 'code')).toBe('system-mono-stack');

    // 7. Industrial control interface
    const indSpec = makeSpec({
      name: 'TurbineHMI',
      intent: 'Industrial control interface for harsh environments.',
      category: 'administration',
    });
    const industrial = buildTypographySystem(
      makeDdr({ spec: indSpec, directions: ['VDIR-INDUSTRIAL'] }),
      { sourceSpecification: indSpec },
    );
    expect(fontFor(industrial, 'body')).toBe('ibm-plex-sans');
    expect(industrial.typeScale.steps.find((s) => s.role === 'label')?.textTransform).toBe(
      'uppercase',
    );

    // 8. Experimental portfolio (Space Grotesk — upright variable, no italic!)
    const expSpec = makeSpec({
      name: 'Kinetik Studio',
      intent: 'Experimental creative portfolio.',
      category: 'portfolio',
    });
    const experimental = buildTypographySystem(
      makeDdr({ spec: expSpec, directions: ['VDIR-EXPERIMENTAL'] }),
      { sourceSpecification: expSpec },
    );
    expect(fontFor(experimental, 'display')).toBe('space-grotesk');
    expect(experimental.typeScale.ratioFactor).toBe(1.333);

    // Verify we do NOT blindly default everything to Inter
    const bodyFamilies = new Set(
      [editorial, docs, fintech, healthcare, luxury, consumer, industrial, experimental].map((s) =>
        fontFor(s, 'body'),
      ),
    );
    expect(bodyFamilies.has('inter')).toBe(false);
    expect(bodyFamilies.size).toBeGreaterThanOrEqual(4);
  });

  it('supports all 12 Phase 08 visual directions plus hybrids deterministically with deep immutability', () => {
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
    for (const dir of dirs) {
      const spec = makeSpec({ name: `Dir-${dir}` });
      const sys = buildTypographySystem(makeDdr({ spec, directions: [dir] }), {
        sourceSpecification: spec,
      });
      expect(sys.validation.valid).toBe(true);
      expect(sys.readinessStatus).toBe('IMPLEMENTATION_READY');
      expect(Object.isFrozen(sys)).toBe(true);
    }

    const hybridSpec = makeSpec({ name: 'SwissEditorial' });
    const ddr = makeDdr({ spec: hybridSpec, directions: ['VDIR-SWISS', 'VDIR-EDITORIAL'] });
    const h1 = buildTypographySystem(ddr, { sourceSpecification: hybridSpec });
    const h2 = buildTypographySystem(ddr, { sourceSpecification: hybridSpec });
    expect(h1.typographyId).toBe(h2.typographyId);
    expect(h1.typographyHash).toBe(h2.typographyHash);
    expect(fontFor(h1, 'display')).toBe('source-serif-4');
    expect(fontFor(h1, 'body')).toBe('source-sans-3');
    expect(() => {
      (h1.typeScale.steps[0] as { sizeRem: number }).sizeRem = 99;
    }).toThrow();
  });

  it('handles scenarios 9–12: multilingual/non-Latin, brownfield preservation, minimal specs, and contradictory requirements', () => {
    // 9. Multilingual Arabic RTL + Devanagari + CJK (zero letter-spacing, RTL, taller leading, no Latin ch measure!)
    const arabicSpec = makeSpec({
      name: 'Bayan News',
      intent: 'Arabic RTL editorial reader.',
      category: 'editorial',
    });
    const arabic = buildTypographySystem(
      makeDdr({ spec: arabicSpec, directions: ['VDIR-EDITORIAL'] }),
      { sourceSpecification: arabicSpec, scripts: ['arabic'] },
    );
    expect(arabic.readinessStatus).toBe('IMPLEMENTATION_READY');
    expect(arabic.provenance.direction).toBe('rtl');
    expect(fontFor(arabic, 'body')).toBe('noto-sans-arabic');
    expect(
      arabic.typeScale.steps.every((s) => s.letterSpacingEm === 0 && s.letterSpacingRem === 0),
    ).toBe(true);
    expect(arabic.typeScale.steps.every((s) => s.textTransform === 'none')).toBe(true);
    expect(arabic.readingMeasures[0]?.measureUnitBasis).toBe('script-aware-rem');
    expect(arabic.readingMeasures[0]?.cssMeasureHint).toBeUndefined();

    // Non-zero tracking injected onto Devanagari must FAIL validation
    const devSpec = makeSpec({ name: 'HindiApp', intent: 'Hindi Devanagari portal.' });
    const badTracking = buildTypographySystem(
      makeDdr({ spec: devSpec, directions: ['VDIR-CORPORATE'] }),
      {
        sourceSpecification: devSpec,
        scripts: ['devanagari'],
        letterSpacingEmOverrides: { label: 0.04 },
      },
    );
    expect(badTracking.readinessStatus).toBe('BLOCKED');
    expect(badTracking.validation.issues.some((i) => i.code === 'SCRIPT_TRACKING_VIOLATION')).toBe(
      true,
    );

    // 10. Brownfield preservation with unverified commercial font (never fabricates SIL OFL!)
    const bfSpec = makeSpec({ name: 'LegacyApp', intent: 'Improve existing dashboard.' });
    const bfDdr = makeDdr({
      spec: bfSpec,
      directions: ['VDIR-CORPORATE'],
      brownfieldPreservationRequired: true,
    });
    const pa = makeBrownfieldAnalysis([
      {
        family: 'Söhne',
        source: 'css-font-family',
        location: { filePath: 'src/app/globals.css', line: 3 },
        confidence: 'CONFIRMED',
        usageStatus: 'declared',
      },
    ]);
    const bf = buildTypographySystem(bfDdr, { sourceSpecification: bfSpec, projectAnalysis: pa });
    expect(bf.brownfieldPreservation.preservationRequired).toBe(true);
    expect(bf.fontSelections.find((s) => s.slot === 'body')?.licenseStatus).toBe(
      'UNVERIFIED_LICENSE',
    );
    expect(bf.readinessStatus).toBe('BLOCKED');
    expect(bf.validation.issues.some((i) => i.code === 'UNKNOWN_LICENSE')).toBe(true);

    // Brownfield conflict when override tries to replace preserved font
    const bfConflict = buildTypographySystem(bfDdr, {
      sourceSpecification: bfSpec,
      projectAnalysis: pa,
      fontOverrides: { body: { catalogueId: 'plus-jakarta-sans' } },
    });
    expect(bfConflict.validation.issues.some((i) => i.code === 'BROWNFIELD_FONT_CONFLICT')).toBe(
      true,
    );

    // Brownfield empty font list reports incomplete inventory honestly
    const bfEmpty = buildTypographySystem(bfDdr, {
      sourceSpecification: bfSpec,
      projectAnalysis: makeBrownfieldAnalysis([]),
    });
    expect(bfEmpty.brownfieldPreservation.inventoryComplete).toBe(false);

    // 11. Minimal / ambiguous spec without sourceSpecification -> LOW confidence & no fabricated page headings
    const minDdr = makeDdr({
      spec: makeSpec({ name: 'Minimal' }),
      directions: ['VDIR-MINIMALIST'],
    });
    const minimal = buildTypographySystem(minDdr);
    expect(minimal.confidence).toBe('LOW');
    expect(minimal.headingHierarchy.pageAware).toBe(false);
    expect(minimal.unresolvedRequirements.length).toBeGreaterThan(0);

    // 12. Contradictory requirements: serif required + serif prohibited; offline + CDN font; single-family + multi override
    const contraSpec = makeSpec({
      name: 'ContraApp',
      intent: 'Offline only app with serif only and never use serif fonts.',
    });
    const contra = buildTypographySystem(
      makeDdr({ spec: contraSpec, directions: ['VDIR-EDITORIAL'] }),
      {
        sourceSpecification: contraSpec,
        requireSingleFamily: true,
        fontOverrides: {
          display: {
            familyName: 'RemoteFont',
            externalNetworkRequired: true,
            availabilityStatus: 'EXTERNAL_CDN_OPTIONAL',
            licenseStatus: 'VERIFIED_OPEN_SOURCE',
          },
          body: { catalogueId: 'ibm-plex-sans' },
        },
      },
    );
    expect(contra.readinessStatus).toBe('BLOCKED');
    const codes = new Set(contra.validation.issues.map((i) => i.code));
    expect(codes.has('CONTRADICTORY_TYPOGRAPHY')).toBe(true);
    expect(codes.has('PROHIBITED_EXTERNAL_FONT')).toBe(true);
  });

  it('catches unsupported weights, missing italic, missing files, invalid variable axes, reversed scales, bad measures, and decorative headings', () => {
    const healthSpec = makeSpec({ category: 'healthcare' });
    const healthDdr = makeDdr({ spec: healthSpec, directions: ['VDIR-MINIMALIST'] });

    // Unsupported weight 500 on Atkinson Hyperlegible [400, 700]
    const badWeight = buildTypographySystem(healthDdr, {
      sourceSpecification: healthSpec,
      weightOverrides: { control: { weight: 500 } },
    });
    expect(badWeight.readinessStatus).toBe('BLOCKED');
    expect(badWeight.validation.issues.some((i) => i.code === 'UNSUPPORTED_WEIGHT')).toBe(true);

    // Ultra-light weight 200 on body
    const ultraLight = buildTypographySystem(
      makeDdr({ spec: makeSpec({ category: 'editorial' }), directions: ['VDIR-EDITORIAL'] }),
      { weightOverrides: { body: { weight: 200 } } },
    );
    expect(ultraLight.validation.issues.some((i) => i.code === 'ULTRA_LIGHT_BODY_RISK')).toBe(true);

    // Missing italic on Space Grotesk
    const badItalic = buildTypographySystem(
      makeDdr({ spec: makeSpec({ category: 'portfolio' }), directions: ['VDIR-EXPERIMENTAL'] }),
      { weightOverrides: { display: { weight: 700, style: 'italic' } } },
    );
    expect(badItalic.validation.issues.some((i) => i.code === 'UNSUPPORTED_WEIGHT')).toBe(true);

    // Missing font file & invalid variable axis
    const badCap = buildTypographySystem(healthDdr, {
      sourceSpecification: healthSpec,
      fontOverrides: {
        body: {
          customProfile: {
            catalogueId: 'broken-var',
            familyName: 'BrokenVar',
            fallbackChain: ['BrokenVar', 'sans-serif'],
            classification: 'sans-humanist',
            isVariable: true,
            variableAxes: [{ tag: 'wght', min: 800, max: 300 }],
            supportedWeights: [400],
            styles: ['normal'],
            scripts: ['latin'],
            xHeight: 'medium',
            tabularNumerals: false,
            opticalSizeAxis: false,
            disambiguatedGlyphs: false,
            licenseName: 'Unknown',
            licenseStatus: 'UNKNOWN',
            availabilityStatus: 'UNAVAILABLE',
            externalNetworkRequired: false,
            relativeFootprint: 'UNKNOWN',
            provenance: 'Adversarial fixture.',
            verificationStatus: 'UNAVAILABLE',
          },
        },
      },
    });
    const capCodes = new Set(badCap.validation.issues.map((i) => i.code));
    expect(capCodes.has('INVALID_VARIABLE_AXIS')).toBe(true);
    expect(capCodes.has('MISSING_FONT_FILE')).toBe(true);
    expect(capCodes.has('UNKNOWN_LICENSE')).toBe(true);

    // Reversed scale ratio, invalid line-height, extreme tracking, oversized measure, decorative KPI heading, skipped level
    const badAll = buildTypographySystem(healthDdr, {
      sourceSpecification: healthSpec,
      ratioFactor: 0.9,
      lineHeightOverrides: { body: 1.1 },
      letterSpacingEmOverrides: { body: -0.04 },
      measureOverrides: { 'editorial-article': { maxWidthRem: 70 } },
      headingHierarchyOverrides: [
        {
          scope: 'global-page',
          semanticElement: 'h1',
          visualRole: 'pageHeading',
          componentRole: 'page-title',
          level: 1,
          isDecorativeOnly: false,
          rationale: 'Page title.',
        },
        {
          scope: 'global-skip',
          semanticElement: 'h3',
          visualRole: 'subheading',
          componentRole: 'section-title',
          level: 3,
          isDecorativeOnly: false,
          rationale: 'Skips h2!',
        },
        {
          scope: 'kpi',
          semanticElement: 'h2',
          visualRole: 'display',
          componentRole: 'kpi-value',
          level: 2,
          isDecorativeOnly: false,
          rationale: 'Bad KPI heading tag.',
        },
        {
          scope: 'route-a',
          semanticElement: 'h1',
          visualRole: 'pageHeading',
          componentRole: 'page-title',
          level: 1,
          isDecorativeOnly: false,
          pageRoute: '/home',
          rationale: 'First h1.',
        },
        {
          scope: 'route-b',
          semanticElement: 'h1',
          visualRole: 'pageHeading',
          componentRole: 'page-title',
          level: 1,
          isDecorativeOnly: false,
          pageRoute: '/home',
          rationale: 'Second h1 on same route.',
        },
      ],
    });
    const allCodes = new Set(badAll.validation.issues.map((i) => i.code));
    expect(allCodes.has('REVERSED_SCALE_ORDER')).toBe(true);
    expect(allCodes.has('INVALID_LINE_HEIGHT')).toBe(true);
    expect(allCodes.has('INVALID_LETTER_SPACING')).toBe(true);
    expect(allCodes.has('INVALID_READING_WIDTH')).toBe(true);
    expect(allCodes.has('INVALID_HEADING_HIERARCHY')).toBe(true);
    expect(allCodes.has('DECORATIVE_HEADING_MISUSE')).toBe(true);
    // Single <h1> per route is an architectural convention (WARNING), not a normative WCAG ERROR
    const dupH1Issue = badAll.validation.issues.find(
      (i) => i.target === 'headingHierarchy.page:/home' && i.code === 'INVALID_HEADING_HIERARCHY',
    );
    expect(dupH1Issue?.severity).toBe('WARNING');

    // Direct validateTypographySystem check for fluid inversion & missing script coverage
    const directFluid = validateTypographySystem({
      constraints: {
        scripts: ['cjk'],
        primaryScript: 'cjk',
        direction: 'ltr',
        codeContentLikely: false,
        mobileFirst: false,
        offlineOnly: false,
        externalFontsProhibited: false,
        disallowSerif: false,
        requireSerif: false,
        requireSingleFamily: false,
        complexScriptPresent: true,
        contradictions: [],
        productCategory: 'editorial',
        primaryDirection: 'VDIR-EDITORIAL',
      },
      fontSelections: badAll.fontSelections,
      fontCapabilities: badAll.fontCapabilities,
      weightMappings: badAll.weightMappings,
      scaleSteps: badAll.typeScale.steps.map((s) =>
        s.role === 'display' ? { ...s, fluid: { minRem: 3, preferred: '4vw', maxRem: 1.5 } } : s,
      ),
      readingMeasures: badAll.readingMeasures,
      headingMappings: [],
    });
    expect(directFluid.issues.some((i) => i.code === 'RESPONSIVE_SCALING_FAILURE')).toBe(true);
    expect(directFluid.issues.some((i) => i.code === 'MISSING_SCRIPT_COVERAGE')).toBe(true);
  });

  it('rejects tampered/blocked DDRs, honors offline zero-download mode, and exports valid DTCG 2025.10 composite typography tokens', () => {
    const spec = makeSpec({ name: 'DtcgCheck', category: 'editorial' });
    const ddr = makeDdr({ spec, directions: ['VDIR-EDITORIAL'] });

    // Tampered DDR rejected even with allowArchitecturalPreview
    const tampered = { ...ddr, productName: 'Evil' };
    try {
      buildTypographySystem(tampered, { allowArchitecturalPreview: true });
      throw new Error('Expected ERR_SECURITY_TOKEN_TAMPERED');
    } catch (e) {
      expect(e).toBeInstanceOf(UIForgeError);
      expect((e as UIForgeError).code).toBe(ErrorCode.ERR_SECURITY_TOKEN_TAMPERED);
    }

    // NO_SELECTION_NO_VIABLE -> preview-only BLOCKED_PREVIEW_ONLY
    const blocked = buildTypographySystem(
      makeDdr({ spec, directions: ['VDIR-EDITORIAL'], outcome: 'NO_SELECTION_NO_VIABLE' }),
      { allowArchitecturalPreview: true },
    );
    expect(blocked.readinessStatus).toBe('BLOCKED_PREVIEW_ONLY');
    expect(blocked.validation.issues.some((i) => i.code === 'DECISION_GATE_BLOCKED')).toBe(true);

    // Offline-only selects zero-download system stacks
    const offline = buildTypographySystem(ddr, { sourceSpecification: spec, offlineOnly: true });
    expect(offline.readinessStatus).toBe('IMPLEMENTATION_READY');
    expect(offline.performanceConsiderations.estimatedRequestCount).toBe(0);
    expect(offline.fontSelections.every((s) => s.availabilityStatus === 'SYSTEM_LOCAL')).toBe(true);

    // DTCG 2025.10 composite `typography` export round-trips cleanly through strict validator
    const sys = buildTypographySystem(ddr, { sourceSpecification: spec });
    const dtcg = exportTypographyToDtcgDocument(sys);
    expect(dtcg.$schema).toBe('https://www.designtokens.org/schemas/2025.10/format.json');
    const validated = validateDtcgDocument(dtcg);
    expect(validated.valid).toBe(true);
    expect(validated.resolvedCount).toBe(validated.tokenCount);
    expect(validated.resolvedValues['typography.role.body']).toEqual({
      fontFamily: '{semantic.typography.body.family}',
      fontSize: '{semantic.typography.body.size}',
      fontWeight: '{semantic.typography.body.weight}',
      letterSpacing: '{semantic.typography.body.tracking}',
      lineHeight: '{semantic.typography.body.leading}',
    });
    expect(validated.resolvedValues['primitive.font.size.body']).toEqual({
      value: 1,
      unit: 'rem',
    });

    // Catalogue integrity: 21 verified open-source / OS stacks, zero commercial fonts misclassified
    const cat = listFontCatalogue();
    expect(cat.length).toBe(21);
    expect(
      cat.every(
        (c) => c.licenseStatus === 'VERIFIED_OPEN_SOURCE' || c.licenseStatus === 'SYSTEM_OS_STACK',
      ),
    ).toBe(true);

    // Markdown report parity
    const md = renderTypographySystemMarkdown(sys);
    expect(md).toContain(sys.typographyId);
    expect(md).toContain('SC 1.4.12');
    expect(md).toContain('not authentication');
    expect(md).toContain('3 families');
  });

  it('passes independent forensic counterfactuals, catalogue accuracy, token dedup, and integrity regressions', () => {
    const editorialSpec = makeSpec({
      name: 'Meridian Journal',
      intent: 'Long-form investigative editorial magazine.',
      category: 'editorial',
    });
    const editorialDdr = makeDdr({ spec: editorialSpec, directions: ['VDIR-EDITORIAL'] });

    // CF-A: Editorial without code vs WITH code keeps <= 3 active families and gates mono webfont
    const edNoCode = buildTypographySystem(editorialDdr, { sourceSpecification: editorialSpec });
    const edWithCode = buildTypographySystem(editorialDdr, {
      sourceSpecification: editorialSpec,
      includeCodeFont: true,
    });
    expect(fontFor(edNoCode, 'code')).toBe('system-mono-stack');
    expect(edNoCode.pairingStrategy.mode).toBe('TRI_FAMILY');
    expect(edNoCode.pairingStrategy.familyCount).toBe(3);
    expect(fontFor(edWithCode, 'display')).toBe('source-serif-4');
    expect(fontFor(edWithCode, 'body')).toBe('source-serif-4');
    expect(fontFor(edWithCode, 'control')).toBe('source-sans-3');
    expect(fontFor(edWithCode, 'code')).toBe('ibm-plex-mono');
    expect(edWithCode.pairingStrategy.mode).toBe('TRI_FAMILY');
    expect(edWithCode.pairingStrategy.familyCount).toBe(3);
    expect(edWithCode.performanceConsiderations.estimatedRequestCount).toBeGreaterThan(
      edNoCode.performanceConsiderations.estimatedRequestCount,
    );

    // CF-B: Proportional font forced into code slot emits INVALID_FONT_CAPABILITY warning
    const badCodeSlot = buildTypographySystem(editorialDdr, {
      sourceSpecification: editorialSpec,
      fontOverrides: { code: { catalogueId: 'plus-jakarta-sans' } },
    });
    expect(
      badCodeSlot.validation.issues.some(
        (i) =>
          i.code === 'INVALID_FONT_CAPABILITY' &&
          i.severity === 'WARNING' &&
          i.target === 'fontSelections.code',
      ),
    ).toBe(true);

    // CF-C: Mobile-first editorial adapts pairing, scale, and reading measure vs desktop editorial
    const mobileEd = buildTypographySystem(editorialDdr, {
      sourceSpecification: editorialSpec,
      mobileFirst: true,
    });
    expect(fontFor(mobileEd, 'display')).toBe('newsreader');
    expect(fontFor(mobileEd, 'body')).toBe('source-sans-3');
    expect(mobileEd.typeScale.strategy).toBe('modular');
    expect(mobileEd.typeScale.ratioFactor).toBe(1.2);
    expect(
      mobileEd.readingMeasures.find((m) => m.context === 'editorial-article')?.maxWidthRem,
    ).toBe(35);
    expect(
      edNoCode.readingMeasures.find((m) => m.context === 'editorial-article')?.maxWidthRem,
    ).toBe(41);

    // CF-D: Context-derived reading measures differ meaningfully across unrelated products
    const healthSpec = makeSpec({ category: 'healthcare' });
    const healthcare = buildTypographySystem(
      makeDdr({ spec: healthSpec, directions: ['VDIR-MINIMALIST'] }),
      { sourceSpecification: healthSpec },
    );
    const finSpec = makeSpec({ category: 'fintech' });
    const fintech = buildTypographySystem(
      makeDdr({ spec: finSpec, directions: ['VDIR-DATA-DENSE'] }),
      { sourceSpecification: finSpec },
    );
    const arabicEd = buildTypographySystem(editorialDdr, {
      sourceSpecification: editorialSpec,
      scripts: ['arabic'],
    });
    const editorialMeasures = new Set([
      edNoCode.readingMeasures.find((m) => m.context === 'editorial-article')?.maxWidthRem,
      healthcare.readingMeasures.find((m) => m.context === 'editorial-article')?.maxWidthRem,
      fintech.readingMeasures.find((m) => m.context === 'editorial-article')?.maxWidthRem,
      mobileEd.readingMeasures.find((m) => m.context === 'editorial-article')?.maxWidthRem,
      arabicEd.readingMeasures.find((m) => m.context === 'editorial-article')?.maxWidthRem,
    ]);
    expect(editorialMeasures).toEqual(new Set([41, 38, 37, 35, 36]));

    // CF-E: Mixed Latin + Arabic honors primaryScript writing direction and bdi guidance
    const mixedLtr = buildTypographySystem(editorialDdr, {
      sourceSpecification: editorialSpec,
      scripts: ['latin', 'arabic'],
    });
    expect(mixedLtr.provenance.direction).toBe('ltr');
    expect(mixedLtr.assumptions.some((a) => a.includes('dir="rtl"') && a.includes('<bdi>'))).toBe(
      true,
    );
    expect(mixedLtr.typeScale.steps.every((s) => s.letterSpacingEm === 0)).toBe(true);

    const mixedRtl = buildTypographySystem(editorialDdr, {
      sourceSpecification: editorialSpec,
      scripts: ['arabic', 'latin'],
    });
    expect(mixedRtl.provenance.direction).toBe('rtl');
    expect(fontFor(mixedRtl, 'body')).toBe('noto-sans-arabic');
    expect(mixedRtl.assumptions.some((a) => a.includes('dir="ltr"') && a.includes('<bdi>'))).toBe(
      true,
    );

    // CF-F: xHeight optical leading boost (tall IBM Plex Sans vs medium Source Sans 3)
    const corpSpec = makeSpec({ category: 'business-website' });
    const swiss = buildTypographySystem(makeDdr({ spec: corpSpec, directions: ['VDIR-SWISS'] }), {
      sourceSpecification: corpSpec,
    });
    const techSpec = makeSpec({ category: 'developer-tools' });
    const tech = buildTypographySystem(
      makeDdr({ spec: techSpec, directions: ['VDIR-TECHNICAL'] }),
      { sourceSpecification: techSpec },
    );
    expect(swiss.typeScale.steps.find((s) => s.role === 'body')?.lineHeight).toBe(1.5);
    expect(tech.typeScale.steps.find((s) => s.role === 'body')?.lineHeight).toBe(1.55);
    expect(tech.lineHeightStrategy.scriptAdjustmentApplied).toContain('x-height');

    // CF-G: Deduplicated primitive tokens (single shared zero tracking + unique catalogue family paths)
    const zeroTrackingPrims = edNoCode.tokenIntegration.primitiveTokens.filter(
      (t) => t.path.startsWith('primitive.font.tracking.') && t.$value === '0rem',
    );
    expect(zeroTrackingPrims.map((t) => t.path)).toEqual(['primitive.font.tracking.zero']);
    const familyPrims = edNoCode.tokenIntegration.primitiveTokens.filter((t) =>
      t.path.startsWith('primitive.font.family.'),
    );
    expect(new Set(familyPrims.map((t) => t.path)).size).toBe(familyPrims.length);
    expect(familyPrims.length).toBe(4); // newsreader, source-serif-4, source-sans-3, system-mono-stack

    // CF-H: Single-family constraint stays SINGLE_FAMILY even when codeContentLikely=true
    const singleWithCode = buildTypographySystem(editorialDdr, {
      sourceSpecification: editorialSpec,
      requireSingleFamily: true,
      includeCodeFont: true,
    });
    expect(singleWithCode.pairingStrategy.mode).toBe('SINGLE_FAMILY');
    expect(singleWithCode.pairingStrategy.familyCount).toBe(1);
    expect(fontFor(singleWithCode, 'code')).toBe('system-mono-stack');

    // CF-I: Verified font catalogue metadata accuracy regression
    const byId = new Map(listFontCatalogue().map((c) => [c.catalogueId, c]));
    for (const id of ['ibm-plex-sans', 'ibm-plex-serif', 'ibm-plex-mono']) {
      expect(byId.get(id)?.supportedWeights).toEqual([100, 200, 300, 400, 450, 500, 600, 700]);
    }
    expect(byId.get('ibm-plex-sans')?.scripts).toContain('greek');
    expect(byId.get('ibm-plex-serif')?.scripts).not.toContain('greek');
    expect(byId.get('ibm-plex-mono')?.scripts).not.toContain('greek');
    expect(byId.get('fraunces')?.tabularNumerals).toBe(true);
    expect(byId.get('atkinson-hyperlegible')?.tabularNumerals).toBe(true);
    expect(byId.get('space-grotesk')?.styles).toEqual(['normal']);
    for (const id of ['noto-sans-devanagari', 'noto-sans-hebrew', 'noto-sans-thai']) {
      expect(
        byId.get(id)?.variableAxes.some((a) => a.tag === 'wdth' && a.min === 62.5 && a.max === 100),
      ).toBe(true);
    }

    // CF-J: verifyTypographySystemIntegrity detects valid, tampered payload, tampered ID, and bad schema
    expect(verifyTypographySystemIntegrity(edNoCode)).toEqual({ valid: true });
    expect(verifyTypographySystemIntegrity({ ...edNoCode, productCategory: 'evil' }).valid).toBe(
      false,
    );
    expect(
      verifyTypographySystemIntegrity({ ...edNoCode, typographyId: 'TYP-000000000000' }).valid,
    ).toBe(false);
    expect(
      verifyTypographySystemIntegrity({
        ...edNoCode,
        pairingStrategy: { ...edNoCode.pairingStrategy, mode: 'NOT_A_MODE' },
      }).valid,
    ).toBe(false);

    // CF-K: Brownfield preserve vs explicit REDESIGN
    const bfSpec = makeSpec({ name: 'LegacyApp', intent: 'Refresh UI.' });
    const pa = makeBrownfieldAnalysis([
      {
        family: 'Söhne',
        source: 'css-font-family',
        location: { filePath: 'src/app/globals.css', line: 3 },
        confidence: 'CONFIRMED',
        usageStatus: 'declared',
      },
    ]);
    const preserved = buildTypographySystem(
      makeDdr({ spec: bfSpec, directions: ['VDIR-SWISS'], brownfieldPreservationRequired: true }),
      { sourceSpecification: bfSpec, projectAnalysis: pa },
    );
    const redesigned = buildTypographySystem(
      makeDdr({
        spec: bfSpec,
        directions: ['VDIR-EDITORIAL'],
        brownfieldPreservationRequired: false,
      }),
      { sourceSpecification: bfSpec, projectAnalysis: pa },
    );
    expect(fontFor(preserved, 'body')).toBe('unverified-s-hne');
    expect(preserved.readinessStatus).toBe('BLOCKED');
    expect(fontFor(redesigned, 'body')).toBe('source-serif-4');
    expect(redesigned.readinessStatus).toBe('IMPLEMENTATION_READY');

    // CF-L: Honesty of WCAG static vs runtime findings
    const byFindId = new Map(edNoCode.accessibilityFindings.map((f) => [f.id, f]));
    expect(byFindId.get('TYPA-SC-144')?.status).toBe('UNVERIFIED_RUNTIME');
    expect(byFindId.get('TYPA-SC-1410')?.status).toBe('UNVERIFIED_RUNTIME');
    expect(byFindId.get('TYPA-SC-1412')?.status).toBe('UNVERIFIED_RUNTIME');
    expect(byFindId.get('TYPA-SC-131')?.exceptionOrLimitation).toContain(
      'NOT a universal normative WCAG requirement',
    );
    expect(renderTypographySystemMarkdown(healthcare)).toContain('1 family)');
  });
});
