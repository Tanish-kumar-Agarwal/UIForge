import { describe, it, expect } from 'vitest';
import {
  ErrorCode,
  UIForgeError,
  type DesignDecisionRecord,
  type ProductSpecification,
  type ProjectAnalysisResult,
  type TokenDefinition,
  type VisualDirectionId,
} from '@uiforge/contracts';
import {
  buildTokenArchitectureFromDecision,
  computeContrastRatio,
  evaluateDecisionEligibility,
  exportToDtcgDocument,
  renderTokenArchitectureMarkdown,
  sha256,
  validateDtcgDocument,
  validateTokenSystem,
} from '../src/index.js';

function makeValidSpec(overrides?: {
  revision?: number;
  readinessStatus?: 'READY' | 'CLARIFICATION_REQUIRED' | 'BLOCKED';
  originalUserIntent?: string;
  themeMode?: 'LIGHT' | 'DARK' | 'SYSTEM' | 'DUAL' | 'UNRESOLVED';
  conflicts?: ProductSpecification['openQuestions']['conflicts'];
}): ProductSpecification {
  return {
    $schema: 'https://schemas.uiforge.dev/v1/product-specification.json',
    specificationVersion: '1.0.0',
    revision: overrides?.revision ?? 1,
    productContext: {
      name: 'LedgerFlow',
      summary: 'Operational analytics dashboard for finance teams.',
      originalUserIntent:
        overrides?.originalUserIntent ??
        'Build an accessible analytics dashboard for finance teams.',
      mode: 'GREENFIELD',
      engagementMode: 'NEW_PROJECT',
      inputFormat: 'DETAILED_TEXT',
      primaryCategory: 'fintech',
      secondaryCategories: ['dashboards'],
      websiteType: 'dashboard',
      phase05Patterns: ['PATT-FIN-001'],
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
      status: 'STATED',
      confirmed: [],
      proposed: [],
      outOfScope: [],
      unresolved: [],
    },
    userJourneys: {
      status: 'UNRESOLVED',
      items: [],
    },
    functionalRequirements: {
      status: 'STATED',
      items: [],
    },
    nonFunctionalRequirements: {
      items: [],
    },
    visualConstraints: {
      status: 'STATED',
      themeMode: overrides?.themeMode ?? 'DUAL',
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
    acceptanceCriteria: {
      items: [],
    },
    openQuestions: {
      questions: [],
      missingDetails: [],
      conflicts: overrides?.conflicts ?? [],
      assumptions: [],
      deferredDecisions: [],
      rejectedDecisions: [],
    },
    readiness: {
      status: overrides?.readinessStatus ?? 'READY',
      reasons: ['Validated test spec.'],
      blockingCount: 0,
      openQuestionsCount: 0,
      conflictCount: overrides?.conflicts?.length ?? 0,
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

function makeSignedDdr(params?: {
  selectedDirectionIds?: VisualDirectionId[];
  outcome?: DesignDecisionRecord['outcome'];
  preservedExclusions?: string[];
  requiredApprovals?: string[];
  unverifiedMandatoryRules?: string[];
  brownfieldPreservationRequired?: boolean;
  hardConstraintOverride?: {
    constraintId: string;
    passed: boolean;
    verificationStatus: 'VERIFIED' | 'VIOLATED' | 'UNVERIFIED';
    evidence: string;
  };
  spec?: ProductSpecification;
}): DesignDecisionRecord {
  const dirIds = params?.selectedDirectionIds ?? ['VDIR-DATA-DENSE'];
  const outcome = params?.outcome ?? 'SELECTED';
  const spec = params?.spec ?? makeValidSpec();
  const specHash = sha256(spec);
  const selectedCandidateId = outcome.startsWith('SELECTED') ? 'VDC-01' : undefined;

  const hardConstraints = [
    {
      constraintId: 'HC-A11Y-FLOOR',
      description: 'WCAG 2.2 AA floor intact.',
      passed: true,
      verificationStatus: 'VERIFIED' as const,
      nonCompensable: true as const,
      evidence: 'Verified AA contrast and SC 2.5.8 target size.',
    },
    {
      constraintId: 'HC-USER-EXCLUSIONS',
      description: 'Explicit exclusions respected.',
      passed: true,
      verificationStatus: 'VERIFIED' as const,
      nonCompensable: true as const,
      evidence: 'No exclusions violated.',
    },
    {
      constraintId: 'HC-TECH-COMPAT',
      description: 'Tech compatibility verified.',
      passed: true,
      verificationStatus: 'VERIFIED' as const,
      nonCompensable: true as const,
      evidence: 'No critical conflicts.',
    },
    {
      constraintId: 'HC-BRAND-MANDATE',
      description: 'Mandatory brand rules verified.',
      passed: params?.hardConstraintOverride?.passed ?? true,
      verificationStatus:
        params?.hardConstraintOverride?.verificationStatus ??
        ((params?.unverifiedMandatoryRules?.length ?? 0) > 0 ? 'UNVERIFIED' : 'VERIFIED'),
      nonCompensable: true as const,
      evidence:
        params?.hardConstraintOverride?.evidence ?? 'Checked mandatory brand rules cleanly.',
    },
    {
      constraintId: 'HC-SUITABILITY',
      description: 'Primary direction suitable.',
      passed: true,
      verificationStatus: 'VERIFIED' as const,
      nonCompensable: true as const,
      evidence: 'Suitable.',
    },
    {
      constraintId: 'HC-BROWNFIELD-PRESERVE',
      description: 'Brownfield preserved.',
      passed: true,
      verificationStatus: 'VERIFIED' as const,
      nonCompensable: true as const,
      evidence: 'Preserved.',
    },
  ];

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
    productName: spec.productContext.name,
    mode: params?.brownfieldPreservationRequired ? 'BROWNFIELD' : 'GREENFIELD',
    engagementMode: params?.brownfieldPreservationRequired ? 'EXISTING_IMPROVEMENT' : 'NEW_PROJECT',
    outcome,
    ...(selectedCandidateId
      ? { selectedCandidateId, selectedTitle: `${dirIds[0]} Direction` }
      : {}),
    selectedDirectionIds: outcome.startsWith('SELECTED') ? dirIds : [],
    provenance: {
      specificationRevision: spec.revision,
      specificationHash: specHash,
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
              title: `${dirIds[0]} Direction`,
              primaryDirectionId: dirIds[0]!,
              ...(dirIds[1] ? { secondaryDirectionId: dirIds[1] } : {}),
              eligible: hardConstraints.every((h) => h.passed),
              hardConstraints,
              failedHardConstraints: hardConstraints
                .filter((h) => !h.passed)
                .map((h) => h.constraintId),
              criterionScores: criterionKeys.map((k) => ({
                criterion: k,
                score: 8,
                weight: 0.125,
                weightedContribution: 1,
                confidence: 'HIGH' as const,
                isHeuristic: true as const,
                evidenceRefs: ['EVID-TOK-001'],
                rubricRationale: 'Synthetic valid rationale for token architecture testing.',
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
        resolution: 'Clear winning candidate.',
      },
      sensitivityAnalysis: {
        perturbationDelta: 0.1,
        stableTopCandidate: true,
        flipTriggers: [],
        notes: ['Stable ranking.'],
      },
      alternativeCandidateIds: [],
      heuristicDisclaimer:
        'Heuristic rubric scores are comparative aids only and not objective aesthetic truth.',
      warnings: [],
    },
    selectionRationale: ['Selected primary direction based on verified constraints.'],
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
      preservedExclusions: params?.preservedExclusions ?? [],
      assumptions: [],
      brownfieldPreservationRequired: params?.brownfieldPreservationRequired ?? false,
      ...(params?.unverifiedMandatoryRules
        ? { unverifiedMandatoryRules: params.unverifiedMandatoryRules }
        : {}),
    },
    confidence: 'HIGH',
    risksAndTradeOffs: [],
    requiredApprovals: params?.requiredApprovals ?? [],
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

function makeMinimalBrownfieldAnalysis(cssVariablesCount = 12): ProjectAnalysisResult {
  return {
    $schema: 'https://schemas.uiforge.dev/v1/project-analysis.json',
    execution: {
      analysisId: '123e4567-e89b-12d3-a456-426614174000',
      timestamp: '2026-12-30T12:00:00.000Z',
      durationMs: 42,
      analyzerVersion: '0.1.0',
    },
    analysis: {
      projectIdentity: {
        name: 'LedgerFlow',
        framework: {
          name: 'next',
          version: '15.x',
          versionPrecision: 'range',
          router: 'app-router',
          confidence: 'HIGH',
          signals: ['next dependency'],
        },
        language: { primary: 'typescript', strict: true, hasTsConfig: true },
        runtime: { nodeVersion: '>=22' },
        packageManager: { name: 'pnpm', lockfilePresent: true },
        workspace: { isMonorepo: false, apps: [] },
      },
      dependencies: {
        direct: { react: '^19.0.0', next: '^15.0.0' },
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
          cssVariablesCount,
          cssFiles: ['src/app/globals.css'],
          hasDesignTokens: cssVariablesCount > 0,
          tokenFiles: cssVariablesCount > 0 ? ['tokens.json'] : [],
          iconLibraries: ['lucide-react'],
          detectedDesignSystems: [],
        },
      },
      signals: {
        responsive: {
          hasViewportMeta: true,
          mediaQueriesCount: 2,
          responsiveUtilityClassesCount: 10,
        },
        accessibility: {
          ariaAttributesCount: 4,
          explicitRolesCount: 1,
          semanticElementsCount: 6,
          buttonsWithoutTypeCount: 0,
          imagesWithoutAltCount: 0,
          divButtonsCount: 0,
        },
        designTokens: {
          colorLiteralsCount: 0,
          spacingLiteralsCount: 0,
          samples: [],
        },
      },
      git: { isGitRepository: true },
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
      status: 'SUCCESS',
    },
  };
}

describe('@uiforge/tokens — Phase 09.1 Design Token Architecture & Adversarial Suite', () => {
  it('builds a valid, deterministic, deeply frozen, IMPLEMENTATION_READY architecture covering all 6 categories', () => {
    const spec = makeValidSpec();
    const ddr = makeSignedDdr({ spec, selectedDirectionIds: ['VDIR-DATA-DENSE'] });

    const arch1 = buildTokenArchitectureFromDecision(ddr, { sourceSpecification: spec });
    const arch2 = buildTokenArchitectureFromDecision(ddr, { sourceSpecification: spec });

    expect(arch1.readinessStatus).toBe('IMPLEMENTATION_READY');
    expect(arch1.isConcretePalette).toBe(false);
    expect(arch1.validation.valid).toBe(true);
    expect(arch1.validation.errorCount).toBe(0);
    expect(arch1.validation.categoryCounts.primitive).toBeGreaterThan(20);
    expect(arch1.validation.categoryCounts.semantic).toBeGreaterThan(15);
    expect(arch1.validation.categoryCounts.component).toBeGreaterThan(5);
    expect(arch1.validation.categoryCounts.theme).toBe(2);
    expect(arch1.validation.categoryCounts.responsive).toBeGreaterThanOrEqual(8);
    expect(arch1.validation.categoryCounts.motion).toBeGreaterThanOrEqual(7);

    // Every per-theme contrast pair passes mathematically on both light and dark themes
    expect(arch1.validation.contrastEvaluations.length).toBe(12);
    expect(arch1.validation.contrastEvaluations.every((c) => c.status === 'PASS')).toBe(true);

    // Determinism across repeated runs
    expect(arch1.architectureId).toBe(arch2.architectureId);
    expect(arch1.architectureHash).toBe(arch2.architectureHash);
    expect(JSON.stringify(arch1)).toBe(JSON.stringify(arch2));
    expect(renderTokenArchitectureMarkdown(arch1)).toBe(renderTokenArchitectureMarkdown(arch2));

    // Deep immutability
    expect(Object.isFrozen(arch1)).toBe(true);
    expect(Object.isFrozen(arch1.categories.primitive)).toBe(true);
    expect(Object.isFrozen(arch1.categories.primitive[0])).toBe(true);
    expect(() => {
      (arch1.categories.primitive[0] as { $value: string }).$value = '#000000';
    }).toThrow();
  });

  it('produces genuinely distinct structural architectures across contrasting visual directions and hybrids', () => {
    const dataDense = buildTokenArchitectureFromDecision(
      makeSignedDdr({ selectedDirectionIds: ['VDIR-DATA-DENSE'] }),
    );
    const editorial = buildTokenArchitectureFromDecision(
      makeSignedDdr({ selectedDirectionIds: ['VDIR-EDITORIAL'] }),
    );
    const brutalist = buildTokenArchitectureFromDecision(
      makeSignedDdr({ selectedDirectionIds: ['VDIR-BRUTALIST'] }),
    );
    const consumer = buildTokenArchitectureFromDecision(
      makeSignedDdr({ selectedDirectionIds: ['VDIR-CONSUMER-FRIENDLY'] }),
    );
    const hybrid = buildTokenArchitectureFromDecision(
      makeSignedDdr({ selectedDirectionIds: ['VDIR-DATA-DENSE', 'VDIR-EDITORIAL'] }),
    );

    const val = (arch: ReturnType<typeof buildTokenArchitectureFromDecision>, path: string) =>
      arch.categories.primitive.find((t) => t.path === path)?.$value;

    expect(val(dataDense, 'primitive.radius.md')).toBe('4px');
    expect(val(editorial, 'primitive.font.family.display')).toEqual(['Georgia', 'serif']);
    expect(val(brutalist, 'primitive.radius.md')).toBe('0px');
    expect(val(brutalist, 'primitive.border.width.default')).toBe('2px');
    expect(val(consumer, 'primitive.radius.md')).toBe('12px');
    expect(val(dataDense, 'primitive.size.row-compact')).toBe('32px');
    expect(val(editorial, 'primitive.size.row-compact')).toBe('40px');
    expect(val(hybrid, 'primitive.size.row-compact')).toBe('32px');
    expect(val(hybrid, 'primitive.font.family.display')).toEqual(['Georgia', 'serif']);
  });

  it('gates out tampered, NO_SELECTION, stale, conflicting, unverified, and unapproved conditional DDRs', () => {
    // 1. Tampered hash
    const tampered = makeSignedDdr();
    const mutated = { ...tampered, productName: 'EvilFork' };
    expect(evaluateDecisionEligibility(mutated).integrityValid).toBe(false);
    expect(() => buildTokenArchitectureFromDecision(mutated)).toThrow(UIForgeError);
    try {
      buildTokenArchitectureFromDecision(mutated, { allowArchitecturalPreview: true });
    } catch (e) {
      expect((e as UIForgeError).code).toBe(ErrorCode.ERR_SECURITY_TOKEN_TAMPERED);
    }

    // 2. NO_SELECTION_NO_VIABLE
    const noSel = makeSignedDdr({ outcome: 'NO_SELECTION_NO_VIABLE' });
    expect(() => buildTokenArchitectureFromDecision(noSel)).toThrow(UIForgeError);
    const preview = buildTokenArchitectureFromDecision(noSel, { allowArchitecturalPreview: true });
    expect(preview.readinessStatus).toBe('BLOCKED_PREVIEW_ONLY');
    expect(preview.validation.valid).toBe(false);
    expect(preview.validation.issues.some((i) => i.code === 'DECISION_GATE_BLOCKED')).toBe(true);

    // 3. Conditional with unresolved requiredApprovals
    const conditional = makeSignedDdr({
      outcome: 'SELECTED_WITH_CONDITIONS',
      requiredApprovals: ['Design lead sign-off on contrast margin'],
    });
    expect(() => buildTokenArchitectureFromDecision(conditional)).toThrow(UIForgeError);
    const approved = buildTokenArchitectureFromDecision(conditional, {
      approvedConditions: ['Design lead sign-off on contrast margin'],
    });
    expect(approved.readinessStatus).toBe('IMPLEMENTATION_READY');

    // 4. Unverified mandatory brand rules block even if approvedConditions supplied
    const unverified = makeSignedDdr({
      outcome: 'SELECTED_WITH_CONDITIONS',
      unverifiedMandatoryRules: ['Never use decorative drop shadows.'],
      requiredApprovals: ['Verify brand rule'],
    });
    try {
      buildTokenArchitectureFromDecision(unverified, {
        approvedConditions: ['Verify brand rule'],
      });
      throw new Error('Expected ERR_SECURITY_APPROVAL_REQUIRED');
    } catch (e) {
      expect((e as UIForgeError).code).toBe(ErrorCode.ERR_SECURITY_APPROVAL_REQUIRED);
    }
    const externallyVerified = buildTokenArchitectureFromDecision(unverified, {
      approvedConditions: ['Verify brand rule'],
      verifiedMandatoryRules: {
        'Never use decorative drop shadows.': 'Verified zero drop shadows in brand review #42.',
      },
    });
    expect(externallyVerified.readinessStatus).toBe('IMPLEMENTATION_READY');
    expect(externallyVerified.decisionGate.warnings.length).toBeGreaterThan(0);

    // 5. Stale / mismatched sourceSpecification
    const origSpec = makeValidSpec({ revision: 1 });
    const ddr = makeSignedDdr({ spec: origSpec });
    const staleSpec = makeValidSpec({ revision: 2 });
    expect(() =>
      buildTokenArchitectureFromDecision(ddr, { sourceSpecification: staleSpec }),
    ).toThrow(UIForgeError);

    // 6. Contradictory sourceSpecification (CRITICAL conflict)
    const conflictingSpec = makeValidSpec({
      conflicts: [
        {
          id: 'CNF-01',
          summary: 'Light-only vs dark-only conflict.',
          leftRequirement: 'Light mode only',
          rightRequirement: 'Dark mode only',
          impact: 'CRITICAL',
          category: 'DESIGN',
          resolutionGuidance: 'Choose one mutually exclusive polarity requirement.',
        },
      ],
    });
    const ddrForConflict = makeSignedDdr({ spec: conflictingSpec });
    expect(() =>
      buildTokenArchitectureFromDecision(ddrForConflict, { sourceSpecification: conflictingSpec }),
    ).toThrow(UIForgeError);
  });

  it('detects circular, missing, incompatible-type, tier-skipping, duplicate, and naming violations', () => {
    const base = buildTokenArchitectureFromDecision(makeSignedDdr());

    const cycleA: TokenDefinition = {
      id: 'TOK-SEM-CYCLE-A',
      path: 'semantic.cycle.alpha',
      tier: 'semantic',
      category: 'semantic',
      $type: 'color',
      $value: '{semantic.cycle.beta}',
      $description: 'Cycle A',
      origin: 'EXPLICIT_OVERRIDE',
      evidenceIds: [],
    };
    const cycleB: TokenDefinition = {
      id: 'TOK-SEM-CYCLE-B',
      path: 'semantic.cycle.beta',
      tier: 'semantic',
      category: 'semantic',
      $type: 'color',
      $value: '{semantic.cycle.alpha}',
      $description: 'Cycle B',
      origin: 'EXPLICIT_OVERRIDE',
      evidenceIds: [],
    };
    const missingRef: TokenDefinition = {
      id: 'TOK-SEM-MISSING-TARGET',
      path: 'semantic.color.missing',
      tier: 'semantic',
      category: 'semantic',
      $type: 'color',
      $value: '{primitive.color.does-not-exist}',
      $description: 'Missing target',
      origin: 'EXPLICIT_OVERRIDE',
      evidenceIds: [],
    };
    const wrongType: TokenDefinition = {
      id: 'TOK-SEM-WRONG-TYPE',
      path: 'semantic.color.wrong-type',
      tier: 'semantic',
      category: 'semantic',
      $type: 'color',
      $value: '{primitive.space.md}',
      $description: 'Wrong type alias',
      origin: 'EXPLICIT_OVERRIDE',
      evidenceIds: [],
    };
    const rawInSemantic: TokenDefinition = {
      id: 'TOK-SEM-RAW-HEX',
      path: 'semantic.color.raw-leak',
      tier: 'semantic',
      category: 'semantic',
      $type: 'color',
      $value: '#ff0000',
      $description: 'Raw value in semantic',
      origin: 'EXPLICIT_OVERRIDE',
      evidenceIds: [],
    };
    const compSkipsToPrimitive: TokenDefinition = {
      id: 'TOK-CMP-SKIP-TIER',
      path: 'component.badge.skip.bg',
      tier: 'component',
      category: 'component',
      $type: 'color',
      $value: '{primitive.color.accent.600}',
      $description: 'Skips semantic tier',
      origin: 'EXPLICIT_OVERRIDE',
      evidenceIds: [],
    };
    const caseCollision: TokenDefinition = {
      id: 'TOK-PRI-COLOR-CASE',
      path: 'primitive.Color.neutral.0',
      tier: 'primitive',
      category: 'primitive',
      $type: 'color',
      $value: '#ffffff',
      $description: 'Case collision',
      origin: 'EXPLICIT_OVERRIDE',
      evidenceIds: [],
    };
    const dupId: TokenDefinition = {
      id: 'TOK-PRI-COLOR-NEUTRAL-0',
      path: 'primitive.color.neutral.dup',
      tier: 'primitive',
      category: 'primitive',
      $type: 'color',
      $value: '#fefefe',
      $description: 'Duplicate ID',
      origin: 'EXPLICIT_OVERRIDE',
      evidenceIds: [],
    };
    const snakeMixed: TokenDefinition = {
      id: 'TOK-PRI-SNAKE',
      path: 'primitive.bad_name.mixedCase-token',
      tier: 'primitive',
      category: 'primitive',
      $type: 'dimension',
      $value: '8px',
      $description: 'Bad naming',
      origin: 'EXPLICIT_OVERRIDE',
      evidenceIds: [],
    };

    const result = validateTokenSystem({
      primitive: [...base.categories.primitive, caseCollision, dupId, snakeMixed],
      semantic: [...base.categories.semantic, cycleA, cycleB, missingRef, wrongType, rawInSemantic],
      component: [...base.categories.component, compSkipsToPrimitive],
      themes: base.categories.themes,
      responsive: base.categories.responsive,
      motion: base.categories.motion,
      contrastPairs: base.contrastPairs,
    });

    expect(result.valid).toBe(false);
    const codes = new Set(result.issues.map((i) => i.code));
    expect(codes.has('CIRCULAR_REFERENCE')).toBe(true);
    expect(codes.has('MISSING_REFERENCE')).toBe(true);
    expect(codes.has('TYPE_MISMATCH')).toBe(true);
    expect(codes.has('TIER_VIOLATION')).toBe(true);
    expect(codes.has('DUPLICATE_PATH')).toBe(true);
    expect(codes.has('DUPLICATE_ID')).toBe(true);
    expect(codes.has('NAMING_VIOLATION')).toBe(true);
    // Alias cycle chain must name the full path
    const cycleIssue = result.issues.find((i) => i.code === 'CIRCULAR_REFERENCE');
    expect(cycleIssue?.aliasChain?.length).toBeGreaterThanOrEqual(3);
  });

  it('rejects hostile CSS/URI injections, malformed values, and prototype-pollution keys', () => {
    const base = buildTokenArchitectureFromDecision(makeSignedDdr());
    const hostile: TokenDefinition[] = [
      {
        id: 'TOK-PRI-HOSTILE-JS',
        path: 'primitive.color.evil-js',
        tier: 'primitive',
        category: 'primitive',
        $type: 'color',
        $value: 'javascript:alert(1)',
        $description: 'JS scheme',
        origin: 'EXPLICIT_OVERRIDE',
        evidenceIds: [],
      },
      {
        id: 'TOK-PRI-HOSTILE-CSS',
        path: 'primitive.color.evil-css',
        tier: 'primitive',
        category: 'primitive',
        $type: 'color',
        $value: '#fff; background: red',
        $description: 'Declaration break',
        origin: 'EXPLICIT_OVERRIDE',
        evidenceIds: [],
      },
      {
        id: 'TOK-PRI-HOSTILE-EXPR',
        path: 'primitive.space.evil-expr',
        tier: 'primitive',
        category: 'primitive',
        $type: 'dimension',
        $value: 'expression(alert(1))',
        $description: 'CSS expression',
        origin: 'EXPLICIT_OVERRIDE',
        evidenceIds: [],
      },
      {
        id: 'TOK-PRI-BAD-UNIT',
        path: 'primitive.space.unitless',
        tier: 'primitive',
        category: 'primitive',
        $type: 'dimension',
        $value: '16',
        $description: 'Unitless dimension',
        origin: 'EXPLICIT_OVERRIDE',
        evidenceIds: [],
      },
      {
        id: 'TOK-PRI-UNCLOSED-ALIAS',
        path: 'primitive.color.unclosed',
        tier: 'primitive',
        category: 'primitive',
        $type: 'color',
        $value: '{primitive.color.neutral.0',
        $description: 'Broken alias',
        origin: 'EXPLICIT_OVERRIDE',
        evidenceIds: [],
      },
    ];
    const badBezier: TokenDefinition = {
      id: 'TOK-MOT-BAD-BEZIER',
      path: 'motion.easing.invalid-x',
      tier: 'primitive',
      category: 'motion',
      $type: 'cubicBezier',
      $value: [1.5, 0, -0.2, 1],
      $description: 'Invalid control points',
      origin: 'EXPLICIT_OVERRIDE',
      evidenceIds: [],
    };
    const res = validateTokenSystem({
      primitive: [...base.categories.primitive, ...hostile],
      semantic: base.categories.semantic,
      component: base.categories.component,
      themes: base.categories.themes,
      responsive: base.categories.responsive,
      motion: {
        ...base.categories.motion,
        easings: [...base.categories.motion.easings, badBezier],
      },
      contrastPairs: base.contrastPairs,
    });
    expect(res.valid).toBe(false);
    expect(res.issues.filter((i) => i.code === 'UNSAFE_VALUE').length).toBeGreaterThanOrEqual(4);
    expect(res.issues.filter((i) => i.code === 'INVALID_VALUE').length).toBeGreaterThanOrEqual(2);

    // Prototype pollution and reserved $ keys rejected in DTCG validator
    const dtcgEvil = validateDtcgDocument(
      JSON.parse(
        '{"__proto__":{"x":{"$type":"color","$value":"#fff"}},"$custom":{"$value":"#fff"}}',
      ),
    );
    expect(dtcgEvil.valid).toBe(false);
    expect(dtcgEvil.issues.some((i) => i.code === 'UNSAFE_VALUE')).toBe(true);
  });

  it('enforces prohibited dark/light modes, theme parity, and accurate per-theme WCAG contrast math', () => {
    // DDR prohibits dark mode -> generated architecture MUST contain only light theme
    const noDarkDdr = makeSignedDdr({ preservedExclusions: ['Dark mode prohibited.'] });
    const noDarkArch = buildTokenArchitectureFromDecision(noDarkDdr);
    expect(noDarkArch.decisionGate.prohibitedThemeModes).toContain('DARK');
    expect(noDarkArch.categories.themes.map((t) => t.polarity)).toEqual(['light']);

    // Forcing a dark theme override when DARK is prohibited MUST fail validation
    const forcedDark = validateTokenSystem(
      {
        primitive: noDarkArch.categories.primitive,
        semantic: noDarkArch.categories.semantic,
        component: noDarkArch.categories.component,
        themes: [
          ...noDarkArch.categories.themes,
          {
            themeId: 'midnight',
            label: 'Midnight',
            mode: 'dark',
            polarity: 'dark',
            isBase: false,
            description: 'Illegally injected dark mode.',
            overrides: {
              'semantic.surface.canvas': '{primitive.color.neutral.950}',
            },
          },
        ],
        responsive: noDarkArch.categories.responsive,
        motion: noDarkArch.categories.motion,
        contrastPairs: noDarkArch.contrastPairs,
      },
      { prohibitedThemeModes: ['DARK'] },
    );
    expect(forcedDark.valid).toBe(false);
    expect(forcedDark.issues.some((i) => i.code === 'PROHIBITED_THEME')).toBe(true);
    expect(forcedDark.issues.some((i) => i.code === 'THEME_PARITY_GAP')).toBe(true);

    // DDR prohibits light mode -> only dark theme generated
    const noLightDdr = makeSignedDdr({ preservedExclusions: ['No light mode'] });
    const noLightArch = buildTokenArchitectureFromDecision(noLightDdr);
    expect(noLightArch.categories.themes.map((t) => t.polarity)).toEqual(['dark']);
    expect(noLightArch.validation.valid).toBe(true);

    // Real contrast math checks (hex, rgb, hsl, oklch, translucent & out-of-gamut -> null)
    expect(computeContrastRatio('#000000', '#ffffff')).toBe(21);
    expect(computeContrastRatio('rgb(0, 0, 0)', 'rgb(255, 255, 255)')).toBe(21);
    expect(computeContrastRatio('hsl(0, 0%, 0%)', 'hsl(0, 0%, 100%)')).toBe(21);
    expect(computeContrastRatio('oklch(0 0 0)', 'oklch(1 0 0)')).toBe(21);
    expect(computeContrastRatio('#777777', '#ffffff')).toBe(4.48); // fails 4.5:1!
    expect(computeContrastRatio('rgba(0,0,0,0.5)', '#ffffff')).toBeNull();
    expect(computeContrastRatio('oklch(0.9 0.5 150)', '#000000')).toBeNull();

    // Verify failing contrast pair in dark theme fails validation
    const badContrast = validateTokenSystem({
      primitive: [
        ...noDarkArch.categories.primitive,
        {
          id: 'TOK-PRI-LOW-CONTRAST',
          path: 'primitive.color.low-gray',
          tier: 'primitive',
          category: 'primitive',
          $type: 'color',
          $value: '#777777',
          $description: 'Low contrast gray',
          origin: 'EXPLICIT_OVERRIDE',
          evidenceIds: [],
        },
        {
          id: 'TOK-PRI-TRANSLUCENT',
          path: 'primitive.color.glass',
          tier: 'primitive',
          category: 'primitive',
          $type: 'color',
          $value: 'rgba(0, 0, 0, 0.5)',
          $description: 'Translucent',
          origin: 'EXPLICIT_OVERRIDE',
          evidenceIds: [],
        },
      ],
      semantic: noDarkArch.categories.semantic.map((t) =>
        t.path === 'semantic.foreground.primary'
          ? { ...t, $value: '{primitive.color.low-gray}' }
          : t.path === 'semantic.foreground.secondary'
            ? { ...t, $value: '{primitive.color.glass}' }
            : t,
      ),
      component: noDarkArch.categories.component,
      themes: noDarkArch.categories.themes,
      responsive: noDarkArch.categories.responsive,
      motion: noDarkArch.categories.motion,
      contrastPairs: noDarkArch.contrastPairs,
    });
    expect(badContrast.valid).toBe(false);
    expect(badContrast.issues.some((i) => i.code === 'CONTRAST_FAILURE')).toBe(true);
    expect(badContrast.issues.some((i) => i.code === 'CONTRAST_UNVERIFIED')).toBe(true);
  });

  it('validates responsive ordering, fluid bounds, SC 2.5.8 target floor, and explicit zero-motion enforcement', () => {
    const zeroMotionDdr = makeSignedDdr({
      preservedExclusions: ['Avoid animations; static UI only'],
    });
    const zeroArch = buildTokenArchitectureFromDecision(zeroMotionDdr);
    expect(zeroArch.decisionGate.zeroMotionEnforced).toBe(true);
    expect(zeroArch.validation.valid).toBe(true);
    expect(zeroArch.categories.motion.durations.every((d) => d.$value === '0ms')).toBe(true);
    expect(zeroArch.categories.motion.reducedMotionProfile.mode).toBe('zero-motion');

    // Violating zero-motion, breakpoints, fluid scale, touch target, and reduced-motion allowedProperties
    const bad = validateTokenSystem(
      {
        primitive: zeroArch.categories.primitive,
        semantic: zeroArch.categories.semantic,
        component: zeroArch.categories.component,
        themes: zeroArch.categories.themes,
        responsive: {
          breakpoints: [
            {
              name: 'wide',
              minWidth: '64rem',
              rationale: 'Wide desktop view preset.',
              contentDriven: false,
            },
            {
              name: 'narrow',
              minWidth: '40rem',
              rationale: 'Out of order breakpoint.',
              contentDriven: false,
            },
          ],
          containers: [],
          fluidScales: [
            {
              id: 'TOK-RSP-BAD-FLUID',
              path: 'responsive.fluid.bad',
              min: '3rem',
              preferred: '4vw',
              max: '1rem',
              $description: 'Inverted fluid scale.',
            },
          ],
          densityModes: [
            {
              mode: 'compact',
              touchTargetMin: '20px',
              description: 'Below SC 2.5.8 minimum.',
              overrides: {},
            },
          ],
          adaptations: [
            {
              scopeType: 'breakpoint',
              scopeName: 'missing-bp',
              rationale: 'Targets missing breakpoint.',
              overrides: {},
            },
          ],
        },
        motion: {
          ...zeroArch.categories.motion,
          durations: zeroArch.categories.motion.durations.map((d) =>
            d.path === 'motion.duration.fast' ? { ...d, $value: '200ms' } : d,
          ),
          reducedMotionProfile: {
            mode: 'opacity-only',
            durationCapMs: 250,
            allowedProperties: ['width', 'opacity'],
            overrides: {},
            note: 'Violates zero motion and layout property ban.',
          },
        },
        contrastPairs: zeroArch.contrastPairs,
      },
      { zeroMotionEnforced: true },
    );

    expect(bad.valid).toBe(false);
    const codes = new Set(bad.issues.map((i) => i.code));
    expect(codes.has('INVALID_RESPONSIVE')).toBe(true);
    expect(codes.has('MISSING_REFERENCE')).toBe(true);
    expect(codes.has('ZERO_MOTION_VIOLATION')).toBe(true);
    expect(codes.has('INVALID_MOTION')).toBe(true);
  });

  it('tracks brownfield token mappings, type/value conflicts, and incomplete Phase 06 inventory honesty', () => {
    const brownfieldDdr = makeSignedDdr({ brownfieldPreservationRequired: true });
    const pa = makeMinimalBrownfieldAnalysis(12);

    // Without existingTokens[], inventory must honestly report incomplete
    const noInventory = buildTokenArchitectureFromDecision(brownfieldDdr, {
      projectAnalysis: pa,
    });
    expect(noInventory.provenance.brownfieldDetected).toBe(true);
    expect(noInventory.provenance.brownfieldInventoryComplete).toBe(false);
    expect(noInventory.limitations.some((l) => l.includes('summary counts only'))).toBe(true);

    // With conflicting existingTokens[], conflicts block IMPLEMENTATION_READY
    const conflicting = buildTokenArchitectureFromDecision(brownfieldDdr, {
      projectAnalysis: pa,
      existingTokens: [
        {
          name: '--brand-primary',
          rawValue: '#1d4ed8',
          sourceFile: 'src/app/globals.css',
          format: 'css-var',
          targetTokenPath: 'semantic.action.primary',
        },
        {
          name: '--primitive-color-accent-600',
          rawValue: '#ff0000',
          sourceFile: 'src/app/globals.css',
          format: 'css-var',
          targetTokenPath: 'primitive.color.accent.600',
        },
        {
          name: '--legacy-space',
          rawValue: '16px',
          sourceFile: 'src/app/globals.css',
          format: 'css-var',
          targetTokenPath: 'semantic.foreground.primary',
        },
        {
          name: '--legacy-extra',
          rawValue: '99px',
          sourceFile: 'src/app/globals.css',
          format: 'css-var',
        },
      ],
    });
    expect(conflicting.readinessStatus).toBe('BLOCKED');
    expect(conflicting.brownfieldMappings.map((m) => m.status)).toEqual([
      'MAPPED_WITH_ALIAS',
      'CONFLICT_VALUE_DRIFT',
      'CONFLICT_TYPE_MISMATCH',
      'UNMAPPED_EXISTING',
    ]);
    expect(conflicting.validation.issues.some((i) => i.code === 'BROWNFIELD_CONFLICT')).toBe(true);
    expect(conflicting.validation.issues.some((i) => i.code === 'BROWNFIELD_UNMAPPED')).toBe(true);
  });

  it('exports official DTCG 2025.10 Format & Color Module JSON and validates structured types, $root, $deprecated, and legacy mode', () => {
    const arch = buildTokenArchitectureFromDecision(makeSignedDdr());
    const exported = exportToDtcgDocument(arch);

    // Official DTCG 2025.10 schema URI & reserved keys only
    expect(exported.$schema).toBe('https://www.designtokens.org/schemas/2025.10/format.json');
    const rootKeys = Object.keys(exported);
    expect(rootKeys).toContain('$extensions');
    expect(rootKeys).not.toContain('$tier');
    expect(rootKeys).not.toContain('$theme');
    expect(exported.$extensions['dev.uiforge'].isConcretePalette).toBe(false);

    const validated = validateDtcgDocument(exported);
    expect(validated.valid).toBe(true);
    expect(validated.mode).toBe('2025.10');
    expect(validated.resolvedCount).toBe(validated.tokenCount);
    // Structured DTCG 2025.10 Color, Dimension, Duration, and Composite shapes (no flat strings!)
    expect(validated.resolvedValues['primitive.color.neutral.0']).toEqual({
      colorSpace: 'srgb',
      components: [1, 1, 1],
      hex: '#ffffff',
    });
    expect(validated.resolvedValues['primitive.space.md']).toEqual({
      value: 12,
      unit: 'px',
    });
    expect(validated.resolvedValues['primitive.size.measure-prose']).toEqual({
      value: 38,
      unit: 'rem',
    });
    expect(validated.resolvedValues['motion.duration.fast']).toEqual({
      value: 100,
      unit: 'ms',
    });
    const shadow = validated.resolvedValues['primitive.elevation.card'] as Record<string, unknown>;
    expect((shadow.color as Record<string, unknown>).hex).toBe('#0b1220');
    expect((shadow.color as Record<string, unknown>).alpha).toBeCloseTo(0.0784, 3);
    expect(shadow.blur).toEqual({ value: 2, unit: 'px' });
    expect(validated.resolvedValues['motion.easing.enter']).toEqual([0, 0, 0.2, 1]);
    expect(validated.resolvedValues['primitive.font.family.body']).toEqual([
      'system-ui',
      'sans-serif',
    ]);

    // Strict DTCG 2025.10 rejects legacy flat hex/px/ms strings, 8-digit hex, ch units, and CSS 'none' strokeStyle
    expect(
      validateDtcgDocument({ color: { $type: 'color', a: { $value: '#1d4ed8' } } }).valid,
    ).toBe(false);
    expect(
      validateDtcgDocument({
        color: {
          $type: 'color',
          a: { $value: { colorSpace: 'srgb', components: [0, 0, 0], hex: '#000000ff' } },
        },
      }).valid,
    ).toBe(false);
    expect(
      validateDtcgDocument({
        space: { $type: 'dimension', bad: { $value: { value: 60, unit: 'ch' } } },
      }).valid,
    ).toBe(false);
    expect(
      validateDtcgDocument({
        border: {
          $type: 'border',
          none: {
            $value: {
              color: { colorSpace: 'srgb', components: [0, 0, 0] },
              width: { value: 1, unit: 'px' },
              style: 'none',
            },
          },
        },
      }).valid,
    ).toBe(false);

    // DTCG 2025.10 $root, $deprecated, OKLCH "none" component, and shadow.inset validate cleanly
    const spec202510 = validateDtcgDocument({
      color: {
        $type: 'color',
        accent: {
          $root: {
            $value: { colorSpace: 'oklch', components: [0.6, 0.12, 'none'] },
            $deprecated: 'Use color.accent.primary instead.',
          },
          primary: { $value: '{color.accent.$root}' },
        },
      },
      elevation: {
        $type: 'shadow',
        inner: {
          $value: {
            color: { colorSpace: 'srgb', components: [0, 0, 0], alpha: 0.2, hex: '#000000' },
            offsetX: { value: 0, unit: 'px' },
            offsetY: { value: 1, unit: 'px' },
            blur: { value: 2, unit: 'px' },
            spread: { value: 0, unit: 'px' },
            inset: true,
          },
        },
      },
    });
    expect(spec202510.valid).toBe(true);
    expect(spec202510.resolvedValues['color.accent.primary']).toEqual({
      colorSpace: 'oklch',
      components: [0.6, 0.12, 'none'],
    });

    // Opt-in legacy mode still parses flat strings with group $type inheritance
    const inheritedLegacy = validateDtcgDocument(
      {
        color: {
          $type: 'color',
          base: { brand: { $value: '#1d4ed8' } },
          role: { primary: { $value: '{color.base.brand}' } },
        },
      },
      { mode: 'legacy' },
    );
    expect(inheritedLegacy.valid).toBe(true);
    expect(inheritedLegacy.mode).toBe('legacy');
    expect(inheritedLegacy.resolvedValues['color.role.primary']).toBe('#1d4ed8');

    // External DTCG doc with cycle must fail
    const cyclic = validateDtcgDocument({
      a: {
        $type: 'color',
        x: { $value: '{a.y}' },
        y: { $value: '{a.x}' },
      },
    });
    expect(cyclic.valid).toBe(false);
    expect(cyclic.issues.some((i) => i.code === 'CIRCULAR_REFERENCE')).toBe(true);

    // External DTCG doc with composite alias missing/type-mismatch must fail
    const badComposite = validateDtcgDocument({
      color: {
        $type: 'color',
        ink: { $value: { colorSpace: 'srgb', components: [0.06, 0.09, 0.16], hex: '#0f172a' } },
      },
      border: {
        $type: 'border',
        card: { $value: { color: '{color.missing}', width: '{color.ink}', style: 'solid' } },
      },
    });
    expect(badComposite.valid).toBe(false);
    expect(badComposite.issues.some((i) => i.code === 'MISSING_REFERENCE')).toBe(true);
    expect(badComposite.issues.some((i) => i.code === 'TYPE_MISMATCH')).toBe(true);

    // Markdown report parity checks
    const md = renderTokenArchitectureMarkdown(arch);
    expect(md).toContain(arch.architectureId);
    expect(md).toContain('2025.10-community-group-report');
    expect(md).toContain('https://www.designtokens.org/schemas/2025.10/format.json');
    expect(md).toContain('not authentication');
    expect(md).toContain('WCAG 2.2');
    expect(md).toContain('Level AA normative');
    expect(md).toContain('Level AAA enhanced');
    expect(md).toContain('Runtime conformance limitation');
    expect(md).toContain('Style Dictionary v5.8.0 compilation');
  });

  it('blocks re-hashed internal DDR mismatches, forged approval strings, blocking specs, container inversions, and reports all composite errors', () => {
    const baseSpec = makeValidSpec();
    const baseDdr = makeSignedDdr({ spec: baseSpec });
    const { decisionId: _id, decisionHash: _hash, ...body } = baseDdr;

    // 1. Re-hashed DDR where outcome != evaluation.outcome (DEF-09-03)
    const badOutcomeBody = {
      ...body,
      outcome: 'SELECTED' as const,
      evaluation: { ...body.evaluation, outcome: 'SELECTED_WITH_CONDITIONS' as const },
    };
    const h1 = sha256(badOutcomeBody);
    const badOutcomeDdr = {
      ...badOutcomeBody,
      decisionId: `DDR-${h1.slice(0, 12).toUpperCase()}`,
      decisionHash: h1,
    };
    expect(
      evaluateDecisionEligibility(badOutcomeDdr, { sourceSpecification: baseSpec }).eligible,
    ).toBe(false);

    // 2. Re-hashed DDR where selectedDirectionIds diverges from evaluation candidate (DEF-09-05)
    const badDirBody = { ...body, selectedDirectionIds: ['VDIR-BRUTALIST' as VisualDirectionId] };
    const h2 = sha256(badDirBody);
    const badDirDdr = {
      ...badDirBody,
      decisionId: `DDR-${h2.slice(0, 12).toUpperCase()}`,
      decisionHash: h2,
    };
    expect(evaluateDecisionEligibility(badDirDdr, { sourceSpecification: baseSpec }).eligible).toBe(
      false,
    );

    // 3. Trivial/forged mandatory rule verification string rejected (DEF-09-04)
    const unvDdr = makeSignedDdr({
      spec: baseSpec,
      outcome: 'SELECTED_WITH_CONDITIONS',
      unverifiedMandatoryRules: ['Never use serif fonts.'],
      requiredApprovals: ['Verify brand rule'],
    });
    for (const fake of ['ok', 'approved', 'yes', 'too short']) {
      expect(
        evaluateDecisionEligibility(unvDdr, {
          sourceSpecification: baseSpec,
          approvedConditions: ['Verify brand rule'],
          verifiedMandatoryRules: { 'Never use serif fonts.': fake },
        }).eligible,
      ).toBe(false);
    }

    // 4. CLARIFICATION_REQUIRED spec with blockingCount > 0 rejected (DEF-09-06)
    const blockingSpec: ProductSpecification = {
      ...baseSpec,
      readiness: {
        status: 'CLARIFICATION_REQUIRED',
        reasons: ['Unresolved blocking items.'],
        blockingCount: 2,
        openQuestionsCount: 2,
        conflictCount: 0,
      },
    };
    const blockingDdr = makeSignedDdr({ spec: blockingSpec });
    expect(
      evaluateDecisionEligibility(blockingDdr, { sourceSpecification: blockingSpec }).eligible,
    ).toBe(false);

    // 5. Descending container thresholds rejected per containerName (DEF-09-07)
    //    AND composite validation reports BOTH invalid delay and missing timingFunction (DEF-09-08)
    const baseArch = buildTokenArchitectureFromDecision(baseDdr);
    const multiErr = validateTokenSystem({
      primitive: baseArch.categories.primitive,
      semantic: baseArch.categories.semantic,
      component: baseArch.categories.component,
      themes: baseArch.categories.themes,
      responsive: {
        ...baseArch.categories.responsive,
        containers: [
          {
            name: 'card-lg',
            containerName: 'card',
            minInlineSize: '48rem',
            rationale: 'Large card layout split threshold.',
          },
          {
            name: 'card-sm',
            containerName: 'card',
            minInlineSize: '20rem',
            rationale: 'Out-of-order smaller card threshold.',
          },
        ],
      },
      motion: {
        ...baseArch.categories.motion,
        transitions: [
          ...baseArch.categories.motion.transitions,
          {
            id: 'TOK-MOT-TRANSITION-MULTI-BAD',
            path: 'motion.transition.multi-bad',
            tier: 'semantic',
            category: 'motion',
            $type: 'transition',
            $value: {
              duration: '{motion.duration.fast}',
              delay: '-50ms',
              timingFunction: '{motion.easing.missing}',
            },
            $description: 'Invalid delay and missing easing.',
            origin: 'EXPLICIT_OVERRIDE',
            evidenceIds: [],
          },
        ],
      },
      contrastPairs: baseArch.contrastPairs,
    });
    expect(multiErr.valid).toBe(false);
    expect(multiErr.issues.some((i) => i.code === 'INVALID_RESPONSIVE')).toBe(true);
    expect(multiErr.issues.some((i) => i.code === 'INVALID_VALUE')).toBe(true);
    expect(multiErr.issues.some((i) => i.code === 'MISSING_REFERENCE')).toBe(true);
  });
});
