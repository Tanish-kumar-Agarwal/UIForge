import { describe, expect, it } from 'vitest';
import {
  ErrorCode,
  LayoutSystemSchema,
  MotionSystemSchema,
  UIForgeError,
  type DesignDecisionRecord,
  type ProductCategoryEnum,
  type ProductSpecification,
  type ProjectAnalysisResult,
  type VisualDirectionId,
} from '@uiforge/contracts';
import {
  buildColorSystem,
  buildLayoutSystem,
  buildMotionSystem,
  buildTokenArchitectureFromDecision,
  buildTypographySystem,
  detectZeroMotionIntent,
  exportLayoutToDtcgDocument,
  exportMotionToDtcgDocument,
  extractLayoutConstraints,
  extractMotionConstraints,
  hasActiveExclusion,
  mergeAndVerifyDesignSystemTokens,
  renderLayoutSystemMarkdown,
  renderMotionSystemMarkdown,
  sha256,
  validateDtcgDocument,
  validateLayoutSystem,
  validateMotionSystem,
  verifyLayoutSystemIntegrity,
  verifyMotionSystemIntegrity,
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
  revision?: number;
  visualStatements?: string[];
  pages?: string[];
  functional?: string[];
}): ProductSpecification {
  return {
    $schema: 'https://schemas.uiforge.dev/v1/product-specification.json',
    specificationVersion: '1.0.0',
    revision: params?.revision ?? 1,
    productContext: {
      name: params?.name ?? 'UIForge Layout & Motion Test',
      summary: params?.intent ?? 'Representative layout and motion specification.',
      originalUserIntent: params?.intent ?? 'Build a clear, accessible frontend system.',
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
      status: params?.pages?.length ? 'STATED' : 'UNRESOLVED',
      confirmed: (params?.pages ?? []).map((p, i) => ({
        id: `PAGE-${i + 1}`,
        name: p,
        route: `/${p.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
        purpose: `${p} workflow page.`,
        priority: 'MUST_HAVE' as const,
        dependencies: [],
        origin: 'EXPLICIT_USER_REQUIREMENT' as const,
        confidence: 'HIGH' as const,
        approvalStatus: 'APPROVED' as const,
        sourceEvidence: `User listed page ${p}`,
      })),
      proposed: [],
      outOfScope: [],
      unresolved: [],
    },
    userJourneys: { status: 'UNRESOLVED', items: [] },
    functionalRequirements: {
      status: 'STATED',
      items: (params?.functional ?? []).map((f, i) => ({
        id: `REQ-FUNC-${i + 1}`,
        title: f,
        description: f,
        actor: 'user',
        expectedBehavior: f,
        category: 'core',
        priority: 'MUST_HAVE' as const,
        dependencies: [],
        constraints: [],
        acceptanceCriteria: [],
        origin: 'EXPLICIT_USER_REQUIREMENT' as const,
        confidence: 'HIGH' as const,
        approvalStatus: 'APPROVED' as const,
        sourceEvidence: f,
      })),
    },
    nonFunctionalRequirements: { items: [] },
    visualConstraints: {
      status: 'STATED',
      themeMode: 'LIGHT',
      preserveExistingIdentity: false,
      brandPersonality: [],
      items: (params?.visualStatements ?? []).map((st, i) => ({
        id: `VC-${i + 1}`,
        dimension: 'layout' as const,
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
                evidenceRefs: ['EVID-LAY-001'],
                rubricRationale: 'Synthetic valid rationale for layout/motion tests.',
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
    selectionRationale: ['Selected direction for layout and motion intelligence tests.'],
    rejectedOrDeferredAlternatives: [],
    referenceInfluence: {
      appliedMandatoryBrandRules: [],
      optionalInspirationsConsidered: [],
      conflictingReferenceSignals: [],
      originalityGuardrail: 'Original system synthesis without cloning protected layouts.',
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
    limitations: ['Static test fixture only.'],
  };

  const hash = sha256(body);
  return {
    ...body,
    decisionId: `DDR-${hash.slice(0, 12).toUpperCase()}`,
    decisionHash: hash,
  };
}

function makeMinimalBrownfieldAnalysis(deps: Record<string, string> = {}): ProjectAnalysisResult {
  return {
    $schema: 'https://schemas.uiforge.dev/v1/project-analysis.json',
    execution: {
      timestamp: '2026-12-31T00:00:00.000Z',
      analysisId: '00000000-0000-4000-8000-000000000001',
      analyzerVersion: '0.1.0',
      durationMs: 12,
    },
    analysis: {
      projectIdentity: {
        name: 'brownfield-app',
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
        direct: deps,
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
          tokenFiles: ['src/app/globals.css'],
          iconLibraries: [],
        },
      },
      signals: {
        responsive: {
          hasMediaQueries: true,
          hasContainerQueries: false,
          detectedBreakpoints: ['640px'],
        },
        accessibility: {
          semanticElementsCount: 4,
          ariaAttributesCount: 2,
          hasFocusStyles: true,
          limitations: [],
        },
        designTokens: { hardcodedColorCount: 0, hardcodedSpacingCount: 0, samples: [] },
      },
      git: { isRepo: false, branch: 'main', hasUncommittedChanges: false, recentCommitsCount: 0 },
      coverage: {
        totalFilesScanned: 5,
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

describe('Phase 09.4 — Intelligent Layout System (Contract 41)', () => {
  it('generates valid, distinct, deeply immutable LayoutSystems across all 12 visual directions', () => {
    const shellWidths = new Set<number>();
    const bpSignatures = new Set<string>();
    const gridStrategies = new Set<string>();

    for (const dir of ALL_12_DIRECTIONS) {
      const spec = makeSpec({ name: `Dir ${dir}`, intent: `Build a ${dir} product.` });
      const ddr = makeDdr({ spec, directions: [dir] });
      const layout = buildLayoutSystem(ddr, { sourceSpecification: spec });

      expect(LayoutSystemSchema.safeParse(layout).success).toBe(true);
      expect(verifyLayoutSystemIntegrity(layout).valid).toBe(true);
      expect(layout.readinessStatus).toBe('IMPLEMENTATION_READY');
      expect(layout.validation.valid).toBe(true);
      expect(layout.contentWidths).toHaveLength(11);
      expect(layout.sectionRhythm.rules).toHaveLength(7);
      expect(layout.alignmentConventions.rules).toHaveLength(9);
      expect(layout.spacingScale.touchTargetMinPx).toBeGreaterThanOrEqual(24);
      expect(layout.responsiveStrategy.orientationRestriction).toBe('none');
      expect(Object.isFrozen(layout)).toBe(true);
      expect(Object.isFrozen(layout.contentWidths)).toBe(true);

      const shell = layout.contentWidths.find((w) => w.context === 'app-shell')?.maxWidthRem ?? 0;
      shellWidths.add(shell);
      bpSignatures.add(
        layout.responsiveStrategy.responsiveTokens.breakpoints.map((b) => b.minWidth).join(','),
      );
      gridStrategies.add(layout.gridSystems[0]!.strategy);

      // Numeric alignment is always logical end; body content is never centered
      expect(
        layout.alignmentConventions.rules.find((r) => r.context === 'numeric')?.inlineAlign,
      ).toBe('end');
      expect(
        layout.alignmentConventions.rules.find((r) => r.context === 'content')?.inlineAlign,
      ).toBe('start');
      // Indiscriminate overflow: hidden never enabled
      expect(layout.containers.every((c) => c.useIndiscriminateOverflowHidden === false)).toBe(
        true,
      );
    }

    expect(shellWidths.size).toBeGreaterThanOrEqual(8);
    expect(bpSignatures.size).toBeGreaterThanOrEqual(8);
    expect(gridStrategies.size).toBeGreaterThanOrEqual(6);
  });

  it('produces deterministic identical outputs & hashes and supports hybrid directions', () => {
    const spec = makeSpec({
      name: 'Swiss Editorial Journal',
      intent: 'Longform architectural journal.',
    });
    const ddr = makeDdr({ spec, directions: ['VDIR-SWISS', 'VDIR-EDITORIAL'] });
    const a = buildLayoutSystem(ddr, { sourceSpecification: spec });
    const b = buildLayoutSystem(ddr, { sourceSpecification: spec });
    expect(a.layoutId).toBe(b.layoutId);
    expect(a.layoutHash).toBe(b.layoutHash);
    expect(a.provenance.selectedDirectionIds).toEqual(['VDIR-SWISS', 'VDIR-EDITORIAL']);
    expect(renderLayoutSystemMarkdown(a)).toContain(a.layoutId);
  });

  it('integrates Phase 09.2 TypographySystem readingMeasures and Phase 09.3 ColorSystem provenance', () => {
    const spec = makeSpec({
      name: 'Integrated Docs',
      intent: 'Technical API documentation with code examples and prose articles.',
      category: 'developer-tools',
    });
    const ddr = makeDdr({ spec, directions: ['VDIR-TECHNICAL'] });
    const typo = buildTypographySystem(ddr, { sourceSpecification: spec });
    const color = buildColorSystem(ddr, { sourceSpecification: spec, typographySystem: typo });
    const layout = buildLayoutSystem(ddr, {
      sourceSpecification: spec,
      typographySystem: typo,
      colorSystem: color,
    });

    expect(layout.confidence).toBe('HIGH');
    expect(layout.provenance.typographyId).toBe(typo.typographyId);
    expect(layout.provenance.colorId).toBe(color.colorId);

    const edMeasure = typo.readingMeasures.find((m) => m.context === 'editorial-article')!;
    const edWidth = layout.contentWidths.find((w) => w.context === 'editorial-article')!;
    expect(edWidth.maxWidthRem).toBe(edMeasure.maxWidthRem);
    expect(edWidth.typographyMeasureRef).toBe(`${typo.typographyId}:editorial-article`);
    expect(layout.containers.some((c) => c.role === 'code-block-wrapper')).toBe(true);
  });

  it('rejects stale or foreign TypographySystem and ColorSystem provenance', () => {
    const specV1 = makeSpec({ name: 'App', revision: 1 });
    const ddrV1 = makeDdr({ spec: specV1, directions: ['VDIR-CORPORATE'] });
    const specV2 = makeSpec({ name: 'App', revision: 2 });
    const ddrV2 = makeDdr({ spec: specV2, directions: ['VDIR-CORPORATE'] });

    const typoV1 = buildTypographySystem(ddrV1, { sourceSpecification: specV1 });
    const colorV1 = buildColorSystem(ddrV1, { sourceSpecification: specV1 });

    expect(() =>
      buildLayoutSystem(ddrV2, { sourceSpecification: specV2, typographySystem: typoV1 }),
    ).toThrowError(UIForgeError);
    expect(() =>
      buildLayoutSystem(ddrV2, { sourceSpecification: specV2, colorSystem: colorV1 }),
    ).toThrowError(UIForgeError);
  });

  it('handles RTL Arabic, narrow embedded widgets, desktop dense workstations, and explicit exclusions', () => {
    const rtlSpec = makeSpec({
      name: 'Arabic Editorial Portal',
      intent: 'Right-to-left Arabic editorial news platform. No bento grids. No full-bleed bands.',
      category: 'editorial',
    });
    const rtlDdr = makeDdr({
      spec: rtlSpec,
      directions: ['VDIR-EDITORIAL'],
      preservedExclusions: ['No bento grids', 'No full-bleed bands', 'No centered body text'],
    });
    const rtlLayout = buildLayoutSystem(rtlDdr, { sourceSpecification: rtlSpec });
    expect(rtlLayout.provenance.direction).toBe('rtl');
    expect(rtlLayout.alignmentConventions.direction).toBe('rtl');
    expect(rtlLayout.contentWidths.find((w) => w.context === 'full-bleed')?.strategy).toBe(
      'constrained',
    );
    expect(rtlLayout.containers.every((c) => c.rtlLogicalProperties === true)).toBe(true);
    const edWidthRtl = rtlLayout.contentWidths.find(
      (w) => w.context === 'editorial-article',
    )!.maxWidthRem!;
    expect(rtlLayout.gridSystems[0]!.trackTemplate).toContain(`${edWidthRtl}rem`);

    const embedSpec = makeSpec({
      name: 'Embedded Sidebar Widget',
      intent: 'Narrow container browser extension widget.',
    });
    const embedDdr = makeDdr({ spec: embedSpec, directions: ['VDIR-MINIMALIST'] });
    const embedLayout = buildLayoutSystem(embedDdr, {
      sourceSpecification: embedSpec,
      narrowContainerEmbedded: true,
    });
    expect(
      embedLayout.contentWidths.find((w) => w.context === 'app-shell')?.maxWidthRem,
    ).toBeLessThanOrEqual(42);
    expect(embedLayout.gridSystems.some((g) => g.strategy === 'sidebar-main')).toBe(false);

    const opsSpec = makeSpec({
      name: 'Control Room Console',
      intent: 'Desktop-only operator console with telemetry tables.',
      category: 'dashboards',
    });
    const opsDdr = makeDdr({ spec: opsSpec, directions: ['VDIR-DATA-DENSE'] });
    const opsLayout = buildLayoutSystem(opsDdr, { sourceSpecification: opsSpec });
    expect(opsLayout.spacingScale.densityMode).toBe('compact');
    expect(opsLayout.responsiveStrategy.mobileFirst).toBe(false);
    expect(opsLayout.containers.find((c) => c.role === 'data-table-wrapper')?.overflowInline).toBe(
      'local-scroll-2d',
    );
  });

  it('counterfactual: removing 12-column exclusion toggles Swiss primary grid cleanly', () => {
    const spec = makeSpec({ name: 'Swiss System', intent: 'Structured modular web app.' });
    const ddrAllowed = makeDdr({ spec, directions: ['VDIR-SWISS'] });
    const ddrExcluded = makeDdr({
      spec,
      directions: ['VDIR-SWISS'],
      preservedExclusions: ['No 12-column grid'],
    });
    const allowed = buildLayoutSystem(ddrAllowed, { sourceSpecification: spec });
    const excluded = buildLayoutSystem(ddrExcluded, { sourceSpecification: spec });
    expect(allowed.gridSystems[0]!.columns).toBe(12);
    expect(excluded.gridSystems.every((g) => g.columns !== 12)).toBe(true);
  });

  it('protects brownfield layout tokens unless allowRedesign is explicitly authorized', () => {
    const spec = makeSpec({ name: 'Legacy Store', intent: 'Existing storefront improvement.' });
    const ddr = makeDdr({
      spec,
      directions: ['VDIR-CONSUMER'],
      brownfieldPreservationRequired: true,
    });
    const pa = makeMinimalBrownfieldAnalysis();
    const existingTokens = [
      {
        name: '--spacing-card',
        rawValue: '19px',
        sourceFile: 'src/tokens.css',
        format: 'css-var' as const,
        typeHint: 'dimension' as const,
      },
    ];

    expect(() =>
      buildLayoutSystem(ddr, { sourceSpecification: spec, projectAnalysis: pa, existingTokens }),
    ).toThrowError(UIForgeError);

    const preview = buildLayoutSystem(ddr, {
      sourceSpecification: spec,
      projectAnalysis: pa,
      existingTokens,
      allowArchitecturalPreview: true,
    });
    expect(preview.readinessStatus).toBe('BLOCKED_PREVIEW_ONLY');
    expect(preview.validation.issues.some((i) => i.code === 'BROWNFIELD_LAYOUT_CONFLICT')).toBe(
      true,
    );

    const redesigned = buildLayoutSystem(ddr, {
      sourceSpecification: spec,
      projectAnalysis: pa,
      existingTokens,
      allowRedesign: true,
    });
    expect(redesigned.readinessStatus).toBe('IMPLEMENTATION_READY');
  });

  it('exports valid DTCG 2025.10 JSON keeping clamp(), fr, and @container strictly in $extensions', () => {
    const spec = makeSpec({ name: 'DTCG Layout Export' });
    const ddr = makeDdr({ spec, directions: ['VDIR-EDITORIAL'] });
    const layout = buildLayoutSystem(ddr, { sourceSpecification: spec });
    const doc = exportLayoutToDtcgDocument(layout);
    const val = validateDtcgDocument(doc, { mode: '2025.10' });
    expect(val.valid).toBe(true);

    // Strip $extensions and verify NO non-DTCG CSS expressions leaked into token $value nodes
    const clone = JSON.parse(JSON.stringify(doc)) as Record<string, unknown>;
    delete clone.$extensions;
    const stripped = JSON.stringify(clone);
    expect(stripped).not.toMatch(/clamp\(|minmax\(|@container|\b1fr\b/);
  });

  it('catches every layout adversarial defect in validateLayoutSystem()', () => {
    const spec = makeSpec({ name: 'Adversarial Layout' });
    const ddr = makeDdr({ spec, directions: ['VDIR-MINIMALIST'] });
    const typo = buildTypographySystem(ddr, { sourceSpecification: spec });
    const base = buildLayoutSystem(ddr, { sourceSpecification: spec, typographySystem: typo });
    const constraints = extractLayoutConstraints(ddr, spec, typo, {
      explicitExclusions: ['no 12-column grid', 'no centered body text', 'no full-bleed'],
    });

    const bad = validateLayoutSystem({
      contentWidths: [
        {
          context: 'app-shell',
          widthKind: 'shell',
          strategy: 'constrained',
          minWidthRem: 60,
          maxWidthRem: 40,
          cssExpression: 'margin-left: 16px',
          rationale: 'Bad rigid width and physical CSS.',
          evidenceIds: [],
        },
        {
          context: 'editorial-article',
          widthKind: 'reading',
          strategy: 'constrained',
          minWidthRem: 0,
          maxWidthRem: 65,
          rationale: 'Drifted far beyond TypographySystem reading measure.',
          evidenceIds: [],
        },
        {
          context: 'full-bleed',
          widthKind: 'full-bleed',
          strategy: 'full-width',
          minWidthRem: 0,
          rationale: 'Violates full-bleed exclusion.',
          evidenceIds: [],
        },
      ],
      gridSystems: [
        {
          name: 'impossible-grid',
          purpose: 'Tests invalid span + impossible track + 12col exclusion.',
          strategy: 'column',
          columns: 12,
          trackTemplate: 'repeat(12, minmax(0, 1fr))',
          gutterTokenPath: 'semantic.layout.gutter',
          gutterPxNominal: 24,
          minItemWidthRem: 12,
          spans: [{ slot: 'bad', startColumn: 10, spanColumns: 5, rationale: 'Overflows.' }],
          responsiveTransitions: [
            { atBreakpoint: 'base', columns: 1, trackTemplate: '1fr', rationale: 'Base.' },
          ],
          logicalDomOrderPreserved: true,
          allowAsymmetry: false,
          subgridRecommended: false,
          nestedGridSafe: true,
          rationale: 'Adversarial grid.',
        },
      ],
      spacingSteps: [
        {
          name: 'neg',
          tokenPath: 'primitive.space.neg',
          valuePx: -4,
          valueRem: -0.25,
          usage: 'Bad.',
        },
      ],
      touchTargetMinPx: 16,
      responsive: {
        breakpoints: [
          { name: 'wide', minWidth: '64rem', rationale: 'Out of order.', contentDriven: true },
          { name: 'narrow', minWidth: '32rem', rationale: 'Reversed.', contentDriven: true },
          { name: 'dup', minWidth: '32rem', rationale: 'Duplicate width.', contentDriven: true },
        ],
        containers: [],
        fluidScales: [
          {
            id: 'TOK-RSP-BAD',
            path: 'responsive.fluid.bad',
            min: '4rem',
            preferred: '5vw',
            max: '2rem',
            $description: 'Inverted.',
          },
        ],
        densityModes: [
          { mode: 'compact', touchTargetMin: '18px', description: 'Too small.', overrides: {} },
        ],
        adaptations: [],
      },
      sectionRhythm: base.sectionRhythm.rules,
      containers: [
        {
          ...base.containers[0]!,
          minInlineSize: '50rem',
          maxInlineSize: '20rem',
          useIndiscriminateOverflowHidden: true as unknown as false,
          rtlLogicalProperties: false as unknown as true,
        },
      ],
      alignmentDirection: 'rtl',
      alignmentRules: [
        {
          context: 'numeric',
          inlineAlign: 'start',
          blockAlign: 'baseline',
          usesLogicalProperties: true,
          rationale: 'Wrong align.',
        },
        {
          context: 'content',
          inlineAlign: 'center',
          blockAlign: 'start',
          usesLogicalProperties: true,
          rationale: 'Centered body.',
        },
      ],
      constraints,
      typographySystem: typo,
      tokenValidation: base.tokenIntegration.tokenValidation,
      brownfieldConflicts: ['Drifted existing token'],
    });

    const codes = new Set(bad.issues.map((i) => i.code));
    expect(bad.valid).toBe(false);
    for (const expected of [
      'INVALID_DIMENSION',
      'EXCESSIVE_RIGID_WIDTH',
      'RTL_ASSUMPTION_VIOLATION',
      'TYPOGRAPHY_MEASURE_CONFLICT',
      'EXCLUSION_CONFLICT',
      'INVALID_GRID_SPAN',
      'IMPOSSIBLE_TRACK_ALLOCATION',
      'NEGATIVE_SPACING',
      'TOUCH_TARGET_VIOLATION',
      'REVERSED_BREAKPOINTS',
      'DUPLICATE_BREAKPOINT',
      'INVERTED_FLUID_RANGE',
      'CONTAINER_CONFLICT',
      'ALIGNMENT_VIOLATION',
      'BROWNFIELD_LAYOUT_CONFLICT',
    ] as const) {
      expect(codes.has(expected), `Expected issue code ${expected}`).toBe(true);
    }
    expect(
      bad.issues.some(
        (i) => i.code === 'TOUCH_TARGET_VIOLATION' && i.target === 'spacingScale.touchTargetMinPx',
      ),
    ).toBe(true);
  });

  it('rejects ineligible NO_SELECTION DDR and detects post-hash tampering', () => {
    const spec = makeSpec({ name: 'Blocked App' });
    const blockedDdr = makeDdr({ spec, directions: [], outcome: 'NO_SELECTION_NO_VIABLE' });
    expect(() => buildLayoutSystem(blockedDdr, { sourceSpecification: spec })).toThrowError(
      UIForgeError,
    );

    const preview = buildLayoutSystem(blockedDdr, {
      sourceSpecification: spec,
      allowArchitecturalPreview: true,
    });
    expect(preview.readinessStatus).toBe('BLOCKED_PREVIEW_ONLY');

    const okDdr = makeDdr({ spec, directions: ['VDIR-CORPORATE'] });
    const valid = buildLayoutSystem(okDdr, { sourceSpecification: spec });
    const tampered = { ...valid, engineVersion: '9.9.9-tampered' };
    expect(verifyLayoutSystemIntegrity(tampered).valid).toBe(false);
  });
});

describe('Phase 09.5 — Intelligent Motion System (Contract 42)', () => {
  it('generates valid, differentiated MotionSystems across all 12 visual directions', () => {
    const characters = new Set<string>();
    const entranceDurations = new Set<number>();

    for (const dir of ALL_12_DIRECTIONS) {
      const spec = makeSpec({ name: `Motion ${dir}`, intent: `Build a ${dir} product.` });
      const ddr = makeDdr({ spec, directions: [dir] });
      const motion = buildMotionSystem(ddr, { sourceSpecification: spec });

      expect(MotionSystemSchema.safeParse(motion).success).toBe(true);
      expect(verifyMotionSystemIntegrity(motion).valid).toBe(true);
      expect(motion.readinessStatus).toBe('IMPLEMENTATION_READY');
      expect(motion.durationRoles).toHaveLength(8);
      expect(motion.transitions).toHaveLength(13);
      expect(motion.reducedMotionPolicy.honorsPrefersReducedMotion).toBe(true);
      expect(motion.animationPolicy.runtimeVerificationRequired).toBe(true);
      expect(motion.transitions.find((t) => t.interaction === 'focus-feedback')?.delayMs).toBe(0);
      expect(motion.transitions.every((t) => !t.properties.includes('all'))).toBe(true);
      expect(Object.isFrozen(motion)).toBe(true);

      characters.add(motion.animationPolicy.contextualCharacter);
      entranceDurations.add(motion.durationRoles.find((d) => d.role === 'entrance-exit')!.ms);
    }

    expect(characters.size).toBeGreaterThanOrEqual(4);
    expect(entranceDurations.size).toBeGreaterThanOrEqual(8);
  });

  it('allows Playful overshoot + linear() spring approx honestly outside DTCG while keeping Brutalist stepped', () => {
    const playfulSpec = makeSpec({
      name: 'Playful App',
      intent: 'Approachable consumer learning app.',
    });
    const playfulDdr = makeDdr({ spec: playfulSpec, directions: ['VDIR-PLAYFUL'] });
    const playful = buildMotionSystem(playfulDdr, { sourceSpecification: playfulSpec });
    const enter = playful.easingRoles.find((e) => e.role === 'enter')!;
    expect(enter.allowsOvershoot).toBe(true);
    expect(enter.cubicBezier![1]).toBeGreaterThan(1);
    const spring = playful.easingRoles.find((e) => e.kind === 'spring-linear-approx')!;
    expect(spring.isSpringApproximation).toBe(true);
    expect(spring.dtcgCompatible).toBe(false);

    // DTCG 2025.10 export must keep linear() spring approximation strictly inside $extensions
    const doc = exportMotionToDtcgDocument(playful);
    expect(validateDtcgDocument(doc, { mode: '2025.10' }).valid).toBe(true);
    const clone = JSON.parse(JSON.stringify(doc)) as Record<string, unknown>;
    delete clone.$extensions;
    expect(JSON.stringify(clone)).not.toMatch(/linear\(|steps\(/);

    const brutalSpec = makeSpec({ name: 'Brutalist Poster', intent: 'Stark graphic poster site.' });
    const brutalDdr = makeDdr({ spec: brutalSpec, directions: ['VDIR-BRUTALIST'] });
    const brutal = buildMotionSystem(brutalDdr, { sourceSpecification: brutalSpec });
    const brutalEnter = brutal.easingRoles.find((e) => e.role === 'enter')!;
    expect(brutalEnter.kind).toBe('steps');
    expect(brutalEnter.dtcgCompatible).toBe(false);
    expect(renderMotionSystemMarkdown(brutal)).toContain(brutal.motionId);
  });

  it('enforces explicit zero-motion with zero escape hatch across durations, transitions, and overrides', () => {
    const spec = makeSpec({
      name: 'Static Medical Tool',
      intent: 'Clinical portal. No animations anywhere. Static UI only.',
      category: 'healthcare',
      visualStatements: ['Zero motion, no animations allowed'],
    });
    const ddr = makeDdr({
      spec,
      directions: ['VDIR-MINIMALIST'],
      preservedExclusions: ['No animations', 'Static UI only'],
    });
    const motion = buildMotionSystem(ddr, { sourceSpecification: spec });
    expect(motion.tokenIntegration.motionTokens.zeroMotionEnforced).toBe(true);
    expect(motion.reducedMotionPolicy.userPreferenceMode).toBe('prohibited');
    expect(motion.animationPolicy.contextualCharacter).toBe('static-only');
    expect(motion.durationRoles.every((d) => d.ms === 0)).toBe(true);
    expect(motion.transitions.every((t) => t.durationMs === 0 && t.delayMs === 0)).toBe(true);
    expect(
      motion.transitions.every(
        (t) =>
          t.reducedMotionAlternative.strategy === 'instant' &&
          t.reducedMotionAlternative.durationMs === 0,
      ),
    ).toBe(true);

    // Caller trying to force default mode + non-zero duration MUST be blocked
    expect(() =>
      buildMotionSystem(ddr, {
        sourceSpecification: spec,
        userPreferenceMode: 'default',
        customDurations: [
          {
            role: 'micro',
            ms: 150,
            tokenPath: 'motion.duration.micro',
            travelContext: 'in-place',
            epistemicCategory: 'EVIDENCE_HEURISTIC',
            rationale: 'Attempted bypass.',
          },
        ],
      }),
    ).toThrowError(UIForgeError);
  });

  it('flags carousel/media SC 2.2.2 pause/stop/hide and enforces cross-phase LayoutSystem integrity', () => {
    const spec = makeSpec({
      name: 'Media Showcase',
      intent: 'Editorial site with an interactive photo carousel and video banner.',
    });
    const ddr = makeDdr({ spec, directions: ['VDIR-EDITORIAL'] });
    const typo = buildTypographySystem(ddr, { sourceSpecification: spec });
    const color = buildColorSystem(ddr, { sourceSpecification: spec, typographySystem: typo });
    const layout = buildLayoutSystem(ddr, {
      sourceSpecification: spec,
      typographySystem: typo,
      colorSystem: color,
    });
    const motion = buildMotionSystem(ddr, {
      sourceSpecification: spec,
      typographySystem: typo,
      colorSystem: color,
      layoutSystem: layout,
    });
    expect(motion.confidence).toBe('HIGH');
    expect(motion.provenance.layoutId).toBe(layout.layoutId);
    expect(motion.animationPolicy.pauseStopHideRequired).toBe(true);
    expect(motion.animationPolicy.flashRiskStatus).toBe('UNVERIFIED_RUNTIME');

    // Tampered LayoutSystem rejected strictly
    const badLayout = { ...layout, engineVersion: 'evil' };
    try {
      buildMotionSystem(ddr, { sourceSpecification: spec, layoutSystem: badLayout });
      expect.fail('Expected ERR_SECURITY_TOKEN_TAMPERED');
    } catch (err) {
      expect(err).toBeInstanceOf(UIForgeError);
      expect((err as UIForgeError).code).toBe(ErrorCode.ERR_SECURITY_TOKEN_TAMPERED);
    }

    // Validly-hashed LayoutSystem belonging to a DIFFERENT DDR MUST also be rejected
    const foreignDdr = makeDdr({ spec, directions: ['VDIR-SWISS'] });
    const foreignLayout = buildLayoutSystem(foreignDdr, { sourceSpecification: spec });
    expect(verifyLayoutSystemIntegrity(foreignLayout).valid).toBe(true);
    try {
      buildMotionSystem(ddr, { sourceSpecification: spec, layoutSystem: foreignLayout });
      expect.fail('Expected ERR_SECURITY_TOKEN_TAMPERED for foreign DDR LayoutSystem');
    } catch (err) {
      expect(err).toBeInstanceOf(UIForgeError);
      expect((err as UIForgeError).code).toBe(ErrorCode.ERR_SECURITY_TOKEN_TAMPERED);
      expect((err as UIForgeError).message).toContain('different DesignDecisionRecord');
    }
  });

  it('detects brownfield animation libraries conflicting with zero-motion requirement', () => {
    const spec = makeSpec({ name: 'Legacy Static', intent: 'No animations allowed.' });
    const ddr = makeDdr({
      spec,
      directions: ['VDIR-CORPORATE'],
      preservedExclusions: ['No animations'],
      brownfieldPreservationRequired: true,
    });
    const pa = makeMinimalBrownfieldAnalysis({ 'framer-motion': '^11.0.0' });
    const preview = buildMotionSystem(ddr, {
      sourceSpecification: spec,
      projectAnalysis: pa,
      allowArchitecturalPreview: true,
    });
    expect(preview.readinessStatus).toBe('BLOCKED_PREVIEW_ONLY');
    expect(preview.brownfieldPreservation.detectedLibraries).toContain('framer-motion');
    expect(preview.validation.issues.some((i) => i.code === 'BROWNFIELD_MOTION_CONFLICT')).toBe(
      true,
    );
  });

  it('catches every motion adversarial defect while allowing valid overshoot y1/y2 > 1', () => {
    const cleanSpec = makeSpec({
      name: 'Clean Base Motion',
      intent: 'No animations. Avoid overshoot.',
    });
    const cleanDdr = makeDdr({
      spec: cleanSpec,
      directions: ['VDIR-PLAYFUL'],
      preservedExclusions: ['No animations', 'No overshoot', 'No layout transitions'],
    });
    const base = buildMotionSystem(cleanDdr, { sourceSpecification: cleanSpec });

    const strobeSpec = makeSpec({
      name: 'Adversarial Motion',
      intent: 'No animations. Strobe banner. Avoid overshoot.',
    });
    const strobeDdr = makeDdr({
      spec: strobeSpec,
      directions: ['VDIR-PLAYFUL'],
      preservedExclusions: ['No animations', 'No overshoot', 'No layout transitions'],
    });
    const constraints = extractMotionConstraints(strobeDdr, strobeSpec, true);

    const bad = validateMotionSystem({
      durationRoles: [
        {
          role: 'micro',
          ms: -10,
          tokenPath: 'motion.duration.micro',
          travelContext: 'in-place',
          epistemicCategory: 'EVIDENCE_HEURISTIC',
          rationale: 'Negative.',
        },
        {
          role: 'overlay-dialog',
          ms: 900,
          tokenPath: 'motion.duration.overlay-dialog',
          travelContext: 'medium-panel',
          epistemicCategory: 'EVIDENCE_HEURISTIC',
          rationale: 'Excessive.',
        },
      ],
      easingRoles: [
        {
          role: 'ease-in',
          kind: 'cubic-bezier',
          cubicBezier: [1.2, 0.5, -0.1, 1],
          cssExpression: 'cubic-bezier(1.2, 0.5, -0.1, 1)',
          allowsOvershoot: false,
          isSpringApproximation: false,
          dtcgCompatible: true,
          rationale: 'Bad x1/x2.',
        },
        {
          role: 'ease-out',
          kind: 'cubic-bezier',
          cubicBezier: [0.3, 1.5, 0.6, 1],
          cssExpression: 'cubic-bezier(0.3, 1.5, 0.6, 1)',
          allowsOvershoot: true,
          isSpringApproximation: false,
          dtcgCompatible: true,
          rationale: 'Overshoot prohibited here.',
        },
        {
          role: 'spring-approx',
          kind: 'spring-linear-approx',
          cssExpression: 'linear(0, 1)',
          allowsOvershoot: true,
          isSpringApproximation: false,
          dtcgCompatible: true,
          rationale: 'Dishonest flags.',
        },
      ],
      transitions: [
        {
          interaction: 'focus-feedback',
          purpose: 'interaction-feedback',
          trigger: 'focus-visible infinite decorative',
          properties: ['all', 'height'],
          durationRole: 'overlay-dialog',
          durationMs: 250,
          easingRole: 'missing-easing' as unknown as 'linear',
          delayMs: -5,
          entryBehavior: 'Bad infinite decorative flash.',
          exitBehavior: 'Slow.',
          interruptible: false,
          cancellationBehavior: '',
          reducedMotionAlternative: {
            strategy: 'opacity-only',
            durationMs: 200,
            properties: ['transform'],
            preservesInformation: true,
            note: 'Leaves transform in opacity-only.',
          },
          compositorFriendly: true,
          preservesTargetSize: true,
          preservesFocusVisibility: true,
          blocksTaskCompletion: false,
          accessibilityNote: 'Bad.',
          performanceNote: 'Bad.',
        },
      ],
      honorsPrefersReducedMotion: false,
      userPreferenceMode: 'default',
      zeroMotionEnforced: false,
      contextualCharacter: 'expressive-bounded',
      flashRiskStatus: 'VIOLATED',
      prohibitedPatterns: [],
      constraints,
      tokenValidation: base.tokenIntegration.tokenValidation,
      brownfieldConflicts: ['framer-motion conflict'],
    });

    const codes = new Set(bad.issues.map((i) => i.code));
    expect(bad.valid).toBe(false);
    for (const expected of [
      'MISSING_REDUCED_MOTION',
      'MOTION_RESTRICTION_BYPASSED',
      'INVALID_DURATION',
      'EXCESSIVE_DURATION',
      'INVALID_CUBIC_BEZIER',
      'UNSUPPORTED_EASING',
      'BLANKET_TRANSITION_ALL',
      'NEGATIVE_DELAY',
      'CONFLICTING_TRANSITION_RULE',
      'DELAYED_FOCUS_FEEDBACK',
      'MISSING_INTERRUPTION_POLICY',
      'INFINITE_DECORATIVE_MOTION',
      'UNSAFE_FLASH_RISK',
      'BROWNFIELD_MOTION_CONFLICT',
    ] as const) {
      expect(codes.has(expected), `Expected issue code ${expected}`).toBe(true);
    }

    // Validly-flagged zero-motion bypass isolated specifically on durationRoles.micro
    const zeroDurBypass = validateMotionSystem({
      durationRoles: [
        {
          role: 'micro',
          ms: 120,
          tokenPath: 'motion.duration.micro',
          travelContext: 'in-place',
          epistemicCategory: 'EVIDENCE_HEURISTIC',
          rationale: 'Isolated non-zero duration under prohibited motion.',
        },
      ],
      easingRoles: [],
      transitions: [],
      honorsPrefersReducedMotion: true,
      userPreferenceMode: 'prohibited',
      zeroMotionEnforced: true,
      contextualCharacter: 'static-only',
      flashRiskStatus: 'STATIC_SAFE_DESIGN',
      prohibitedPatterns: ['infinite decorative motion'],
      constraints: extractMotionConstraints(cleanDdr, cleanSpec, true),
      tokenValidation: base.tokenIntegration.tokenValidation,
      brownfieldConflicts: [],
    });
    expect(
      zeroDurBypass.issues.some(
        (i) => i.code === 'MOTION_RESTRICTION_BYPASSED' && i.target === 'durationRoles.micro',
      ),
    ).toBe(true);

    // Valid overshoot [0.34, 1.56, 0.64, 1] MUST PASS when overshoot is NOT prohibited!
    const okSpec = makeSpec({ name: 'Overshoot Allowed' });
    const okDdr = makeDdr({ spec: okSpec, directions: ['VDIR-PLAYFUL'] });
    const okConstraints = extractMotionConstraints(okDdr, okSpec, false);
    const overshootCheck = validateMotionSystem({
      durationRoles: [],
      easingRoles: [
        {
          role: 'enter',
          kind: 'cubic-bezier',
          cubicBezier: [0.34, 1.56, 0.64, 1],
          cssExpression: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
          allowsOvershoot: true,
          isSpringApproximation: false,
          dtcgCompatible: true,
          rationale: 'Valid CSS Easing Level 1 overshoot (x1,x2 in [0,1]; y1 unbounded).',
        },
      ],
      transitions: [],
      honorsPrefersReducedMotion: true,
      userPreferenceMode: 'default',
      zeroMotionEnforced: false,
      contextualCharacter: 'approachable-micro',
      flashRiskStatus: 'UNVERIFIED_RUNTIME',
      prohibitedPatterns: [],
      constraints: okConstraints,
      tokenValidation: base.tokenIntegration.tokenValidation,
      brownfieldConflicts: [],
    });
    expect(overshootCheck.valid).toBe(true);
  });

  it('counterfactual: prohibitsLayoutTransitions forces accordion to compositor-only opacity/transform', () => {
    const spec = makeSpec({ name: 'Perf Strict App', intent: 'No layout transitions.' });
    const ddr = makeDdr({
      spec,
      directions: ['VDIR-CORPORATE'],
      preservedExclusions: ['No layout transitions'],
    });
    const motion = buildMotionSystem(ddr, { sourceSpecification: spec });
    const accordion = motion.transitions.find((t) => t.interaction === 'accordion')!;
    expect(accordion.compositorFriendly).toBe(true);
    expect(accordion.properties).not.toContain('grid-template-rows');

    const defaultDdr = makeDdr({
      spec: makeSpec({ name: 'Normal App' }),
      directions: ['VDIR-CORPORATE'],
    });
    const defaultMotion = buildMotionSystem(defaultDdr);
    const defaultAcc = defaultMotion.transitions.find((t) => t.interaction === 'accordion')!;
    expect(defaultAcc.properties).toContain('grid-template-rows');
    expect(defaultAcc.compositorFriendly).toBe(false);
  });

  it('detects MotionSystem post-hash tampering cleanly', () => {
    const spec = makeSpec({ name: 'Integrity App' });
    const ddr = makeDdr({ spec, directions: ['VDIR-SWISS'] });
    const valid = buildMotionSystem(ddr, { sourceSpecification: spec });
    expect(verifyMotionSystemIntegrity(valid).valid).toBe(true);
    expect(verifyMotionSystemIntegrity({ ...valid, engineVersion: 'tampered' }).valid).toBe(false);
  });

  it('forensic regressions: double-negation polarity, padded narrow embedded, 0.01rem measure sync, focus duration=0, zero-motion bypasses, and combined 5-contract token graph', () => {
    // 1. Double-negation & qualifier polarity
    expect(detectZeroMotionIntent('Do not disable animations; keep subtle feedback.')).toBe(false);
    expect(detectZeroMotionIntent('Never remove animations on button press.')).toBe(false);
    expect(detectZeroMotionIntent('We want subtle motion, not zero motion.')).toBe(false);
    expect(detectZeroMotionIntent('Without animation limits for showcase hero.')).toBe(false);
    expect(detectZeroMotionIntent('No animations allowed.')).toBe(true);
    expect(detectZeroMotionIntent('Zero motion UI strictly required.')).toBe(true);
    expect(detectZeroMotionIntent('Static UI only.')).toBe(true);
    expect(detectZeroMotionIntent('Disable animations everywhere.')).toBe(true);

    expect(hasActiveExclusion('Do not avoid 12-column grids; use one.', /\b12[- ]col/i)).toBe(
      false,
    );
    expect(hasActiveExclusion('No 12-column grid.', /\b12[- ]col/i)).toBe(true);
    expect(hasActiveExclusion('Do not forbid full-bleed bands.', /\bfull[- ]bleed/i)).toBe(false);
    expect(hasActiveExclusion('Avoid full-bleed sections.', /\bfull[- ]bleed/i)).toBe(true);

    // 2. Narrow embedded editorial fits safely inside padded inner container
    const embedEdSpec = makeSpec({
      name: 'Embed Editorial',
      intent: 'Embedded narrow sidebar widget with longform essays.',
      category: 'editorial',
    });
    const embedEdDdr = makeDdr({ spec: embedEdSpec, directions: ['VDIR-EDITORIAL'] });
    const embedTypo = buildTypographySystem(embedEdDdr, { sourceSpecification: embedEdSpec });
    const embedLayout = buildLayoutSystem(embedEdDdr, {
      sourceSpecification: embedEdSpec,
      typographySystem: embedTypo,
      narrowContainerEmbedded: true,
    });
    expect(embedLayout.gridSystems[0]!.strategy).toBe('single-column');
    const shellMax = embedLayout.contentWidths.find((w) => w.context === 'app-shell')!.maxWidthRem!;
    const edMax = embedLayout.contentWidths.find(
      (w) => w.context === 'editorial-article',
    )!.maxWidthRem!;
    const padPx = embedLayout.spacingScale.semanticRoles.find(
      (r) => r.role === 'container-padding',
    )!.valuePx;
    expect(edMax).toBeLessThanOrEqual(shellMax - (2 * padPx) / 16 + 0.01);

    // 3. Tightened 0.01rem TypographySystem measure drift check (0.9rem MUST fail)
    const stdSpec = makeSpec({
      name: 'Typo Sync',
      intent: 'Editorial essays.',
      category: 'editorial',
    });
    const stdDdr = makeDdr({ spec: stdSpec, directions: ['VDIR-EDITORIAL'] });
    const stdTypo = buildTypographySystem(stdDdr, { sourceSpecification: stdSpec });
    const stdLayout = buildLayoutSystem(stdDdr, {
      sourceSpecification: stdSpec,
      typographySystem: stdTypo,
    });
    const tm = stdTypo.readingMeasures.find((m) => m.context === 'editorial-article')!.maxWidthRem;
    const driftedRes = validateLayoutSystem({
      contentWidths: stdLayout.contentWidths.map((w) =>
        w.context === 'editorial-article' ? { ...w, maxWidthRem: tm + 0.9 } : w,
      ),
      gridSystems: stdLayout.gridSystems,
      spacingSteps: stdLayout.spacingScale.steps,
      touchTargetMinPx: stdLayout.spacingScale.touchTargetMinPx,
      responsive: stdLayout.responsiveStrategy.responsiveTokens,
      sectionRhythm: stdLayout.sectionRhythm.rules,
      containers: stdLayout.containers,
      alignmentDirection: stdLayout.alignmentConventions.direction,
      alignmentRules: stdLayout.alignmentConventions.rules,
      constraints: extractLayoutConstraints(stdDdr, stdSpec, stdTypo),
      typographySystem: stdTypo,
      tokenValidation: stdLayout.tokenIntegration.tokenValidation,
      brownfieldConflicts: [],
      containerPaddingPx: 36,
    });
    expect(driftedRes.issues.some((i) => i.code === 'TYPOGRAPHY_MEASURE_CONFLICT')).toBe(true);

    // 4. focus-feedback with delay=0 but duration=120 MUST fail DELAYED_FOCUS_FEEDBACK
    const stdMotion = buildMotionSystem(stdDdr, { sourceSpecification: stdSpec });
    const focusDurRes = validateMotionSystem({
      durationRoles: [
        {
          role: 'state-change',
          ms: 120,
          tokenPath: 'motion.duration.state-change',
          travelContext: 'small-element',
          epistemicCategory: 'EVIDENCE_HEURISTIC',
          rationale: 'Test.',
        },
      ],
      easingRoles: stdMotion.easingRoles,
      transitions: [
        {
          ...stdMotion.transitions.find((t) => t.interaction === 'focus-feedback')!,
          durationRole: 'state-change',
          durationMs: 120,
          delayMs: 0,
        },
      ],
      honorsPrefersReducedMotion: true,
      userPreferenceMode: 'default',
      zeroMotionEnforced: false,
      contextualCharacter: 'composed-editorial',
      flashRiskStatus: 'UNVERIFIED_RUNTIME',
      prohibitedPatterns: [],
      constraints: extractMotionConstraints(stdDdr, stdSpec, false),
      tokenValidation: stdMotion.tokenIntegration.tokenValidation,
      brownfieldConflicts: [],
    });
    expect(focusDurRes.issues.some((i) => i.code === 'DELAYED_FOCUS_FEEDBACK')).toBe(true);

    // 5. Zero-motion bypasses: overshoot, spring-linear-approx, transform in RMA, scroll parallax
    const zmSpec = makeSpec({ name: 'Static', intent: 'No animations.' });
    const zmDdr = makeDdr({
      spec: zmSpec,
      directions: ['VDIR-MINIMALIST'],
      preservedExclusions: ['No animations'],
    });
    const zmBase = buildMotionSystem(zmDdr, { sourceSpecification: zmSpec });
    const zmC = extractMotionConstraints(zmDdr, zmSpec, true);
    const zmBypass = validateMotionSystem({
      durationRoles: zmBase.durationRoles,
      easingRoles: [
        {
          role: 'enter',
          kind: 'cubic-bezier',
          cubicBezier: [0.34, 1.56, 0.64, 1],
          cssExpression: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
          allowsOvershoot: true,
          isSpringApproximation: false,
          dtcgCompatible: true,
          rationale: 'Bypass.',
        },
        {
          role: 'spring-approx',
          kind: 'spring-linear-approx',
          cssExpression: 'linear(0, 1.1, 1)',
          allowsOvershoot: true,
          isSpringApproximation: true,
          dtcgCompatible: false,
          rationale: 'Bypass.',
        },
      ],
      transitions: [
        {
          ...zmBase.transitions[0]!,
          trigger: 'scroll parallax',
          reducedMotionAlternative: {
            strategy: 'instant',
            durationMs: 0,
            properties: ['transform'],
            preservesInformation: true,
            note: 'Bypass.',
          },
        },
      ],
      honorsPrefersReducedMotion: true,
      userPreferenceMode: 'prohibited',
      zeroMotionEnforced: true,
      contextualCharacter: 'static-only',
      flashRiskStatus: 'STATIC_SAFE_DESIGN',
      prohibitedPatterns: ['infinite decorative motion'],
      constraints: zmC,
      tokenValidation: zmBase.tokenIntegration.tokenValidation,
      brownfieldConflicts: [],
    });
    expect(
      zmBypass.issues.filter((i) => i.code === 'MOTION_RESTRICTION_BYPASSED').length,
    ).toBeGreaterThanOrEqual(4);

    // 6. Combined token graph integrity (C39–C42 zero collisions; C38 seed precedence recorded)
    const cSpec = makeSpec({
      name: 'Combined Graph',
      intent: 'Enterprise SaaS dashboard.',
      category: 'enterprise-saas',
    });
    const cDdr = makeDdr({ spec: cSpec, directions: ['VDIR-SWISS'] });
    const c38 = buildTokenArchitectureFromDecision(cDdr, { sourceSpecification: cSpec });
    const c39 = buildTypographySystem(cDdr, { sourceSpecification: cSpec });
    const c40 = buildColorSystem(cDdr, { sourceSpecification: cSpec, typographySystem: c39 });
    const c41 = buildLayoutSystem(cDdr, {
      sourceSpecification: cSpec,
      typographySystem: c39,
      colorSystem: c40,
    });
    const c42 = buildMotionSystem(cDdr, {
      sourceSpecification: cSpec,
      typographySystem: c39,
      colorSystem: c40,
      layoutSystem: c41,
    });
    const merged = mergeAndVerifyDesignSystemTokens({
      baseArchitecture: c38,
      typographySystem: c39,
      colorSystem: c40,
      layoutSystem: c41,
      motionSystem: c42,
    });
    expect(merged.valid).toBe(true);
    expect(merged.duplicateIds).toHaveLength(0);
    expect(merged.conflictingPaths).toHaveLength(0);
    expect(merged.unresolvedAliases).toHaveLength(0);
    expect(merged.cycles).toHaveLength(0);
    expect(merged.supersededSeedPaths.length).toBeGreaterThan(0);
  });
});
