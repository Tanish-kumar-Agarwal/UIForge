import { describe, it, expect } from 'vitest';
import {
  ProjectSchema,
  ProjectSnapshotSchema,
  DtcgTokenSchema,
  FindingSchema,
  EvaluationSchema,
  ApprovalSchema,
  ProposedModificationSchema,
  ModificationResultSchema,
  ErrorSchema,
  AnalysisRunSchema,
  DesignBriefSchema,
  VisualDirectionSchema,
  DesignSystemSchema,
  ComponentDefinitionSchema,
  ComponentImplementationSchema,
  ComponentVerificationSchema,
  RegistrySourceSchema,
  ProvenanceSchema,
  EvidenceSchema,
  AgentSchema,
  AgentSessionSchema,
  TaskSchema,
  ToolExecutionSchema,
  PermissionSchema,
  ValidationRunSchema,
  ComparisonSchema,
  ExportArtifactSchema,
  WorkflowSchema,
  ProjectAnalysisResultSchema,
  RequirementIntelligenceResultSchema,
  ProductSpecificationSchema,
  ProductSpecificationSnapshotSchema,
  SpecificationValidationReportSchema,
  TechRestrictionStatusSchema,
  VisualDirectionComparisonSchema,
  VisualDirectionHybridSchema,
  VisualDirectionProfileSchema,
  DesignContextSchema,
  VisualDirectionCandidateSetSchema,
  ReferenceIntelligenceReportSchema,
  DirectionSelectionResultSchema,
  HardConstraintCheckSchema,
  DesignDecisionRecordSchema,
  DesignTokenArchitectureSchema,
  TokenDefinitionSchema,
  TokenValueSchema,
  TypographySystemSchema,
  ColorSystemSchema,
  LayoutSystemSchema,
  MotionSystemSchema,
  DesignSystemExportManifestSchema,
  ConsistencyValidationReportSchema,
  SafeRelativeArtifactPathSchema,
  ComponentCategoryIdSchema,
  ComponentIdSchema,
  ComponentDescriptorSchema,
  ComponentQuerySchema,
  ComponentRankingResultSchema,
  ComponentRegistrySnapshotSchema,
  CompositionDecisionRecordSchema,
  MultiSlotRankingResultSchema,
  RankingWeightsSchema,
  RawRankingWeightsSchema,
  ComponentMetadataProfileSchema,
  DiscoveryQuerySchema,
  DiscoveryResultSchema,
  MetadataCoverageReportSchema,
  ComponentLifecycleStateSchema,
  ComponentIngestionRecordSchema,
  BaselineApprovalRecordSchema,
  ComponentVerificationReportSchema,
  SandboxExecutionEvidenceSchema,
  UxArchitectureSchema,
  UxDarkPatternCheckSchema,
  UxFormArchitectureSchema,
  UxFormFieldStateSchema,
  UxInteractionStateSchema,
  UxPolicyApplicabilitySchema,
  InteractionCategorySchema,
  InteractionTargetIdSchema,
  InteractionIntelligenceReportSchema,
  AccessibilityTargetIdSchema,
  AccessibilityEngineeringReportSchema,
  WcagEpistemicClassSchema,
  UxVerificationTargetIdSchema,
  UxVerificationReportSchema,
  FunctionalUxDimensionKeySchema,
  FunctionalUxScoreReportSchema,
  VerificationGateIdSchema,
  VerificationGateStatusSchema,
  AttributionLedgerEntrySchema,
  ScreenshotArtifactRecordSchema,
  UpdateDetectionResultSchema,
  AgentCapabilitiesSchema,
  AgentDetectionResultSchema,
  OwnershipManifestSchema,
  InstallPlanSchema,
  InstallTransactionResultSchema,
  IntegrationValidationReportSchema,
  AgentProjectContextSchema,
  PortableSkillMetadataSchema,
  SkillRoutingDecisionSchema,
  RenderedSkillArtifactSchema,
  AgentCompatibilityReportSchema,
  ModelCapabilitiesSchema,
  LlmPricingSchema,
  LlmTokenUsageSchema,
  LlmCostEstimateSchema,
  LlmToolCallSchema,
  LlmStreamEventSchema,
  LlmResponseSchema,
  McpToolEnvelopeSchema,
  FrameworkImplementationCapabilitiesSchema,
  SafeImplRelativePathSchema,
  FileChangePlanSchema,
  ComponentImplementationBindingSchema,
  ImplementationPlanSchema,
  ImplementationPatchSetSchema,
  ImplementationChangeManifestSchema,
  ImplementationExecutionResultSchema,
  ImplementationVerificationReportSchema,
  ImplementationReadinessReportSchema,
  UIForgeError,
  ErrorCode,
  ErrorCategory,
} from '../src/index.js';

describe('@uiforge/contracts - 28 Canonical Contracts Verification', () => {
  const uuid = '123e4567-e89b-12d3-a456-426614174000';
  const sha256 = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';
  const isoTime = '2026-11-22T12:00:00.000Z';

  it('01: validates Project contract (PRJ-)', () => {
    const valid = {
      id: 'PRJ-1a2b3c4d',
      name: 'Sample App',
      rootPath: '/projects/sample',
      createdAt: isoTime,
      framework: { name: 'react-vite', version: '5.4.0', router: 'spa-hash' },
      styling: { engine: 'tailwind', tailwindVersion: 'v4', cssVariablesDetected: true },
    };
    expect(ProjectSchema.parse(valid)).toMatchObject(valid);
    expect(() => ProjectSchema.parse({ ...valid, id: 'INVALID-ID' })).toThrow();
  });

  it('02: validates ProjectSnapshot contract (SNAP-)', () => {
    const valid = {
      snapshotId: 'SNAP-1a2b3c4d',
      projectId: 'PRJ-1a2b3c4d',
      timestamp: isoTime,
      gitCommit: 'a1b2c3d',
      tokensDigest: sha256,
      componentInventoryDigest: sha256,
      packageLockDigest: sha256,
    };
    expect(ProjectSnapshotSchema.parse(valid)).toMatchObject(valid);
  });

  it('03: validates DtcgToken contract (TOK-)', () => {
    const valid = {
      $type: 'color',
      $value: '#3b82f6',
      $description: 'Brand primary blue',
    };
    expect(DtcgTokenSchema.parse(valid)).toMatchObject(valid);
    expect(() => DtcgTokenSchema.parse({ $type: 'unknown-type', $value: 123 })).toThrow();
  });

  it('04: validates Finding contract (FND-)', () => {
    const valid = {
      id: 'FND-1a2b3c4d',
      evaluationId: 'EVAL-1a2b3c4d',
      category: 'A11Y',
      severity: 'CRITICAL',
      title: 'Missing accessible name',
      description: 'Button element does not have accessible text',
      selector: 'button#submit',
      viewport: '1280px',
    };
    expect(FindingSchema.parse(valid)).toMatchObject(valid);
  });

  it('05: validates Evaluation contract (EVAL-)', () => {
    const valid = {
      id: 'EVAL-1a2b3c4d',
      projectId: 'PRJ-1a2b3c4d',
      targetUrl: 'http://localhost:3000',
      timestamp: isoTime,
      overallScore: 92.5,
      findings: [],
      consoleErrors: [],
      networkFailures: [],
    };
    expect(EvaluationSchema.parse(valid)).toMatchObject(valid);
  });

  it('06: validates Approval contract (AUTH-)', () => {
    const valid = {
      id: 'AUTH-1a2b3c4d',
      permissionLevel: 3,
      targetFiles: ['src/button.tsx'],
      diffSha256: sha256,
      issuedAt: isoTime,
      expiresAt: '2026-11-22T13:00:00.000Z',
      signatureSha256: sha256,
      approverIdentity: 'cli-local-user',
    };
    expect(ApprovalSchema.parse(valid)).toMatchObject(valid);
  });

  it('07: validates ProposedModification contract (MOD-)', () => {
    const valid = {
      id: 'MOD-1a2b3c4d',
      projectId: 'PRJ-1a2b3c4d',
      targetFilePath: 'src/button.tsx',
      characterSpan: [100, 150],
      originalTextDigest: sha256,
      replacementText: 'className="bg-blue-600 text-white"',
      unifiedDiff: '--- a/button.tsx\n+++ b/button.tsx',
    };
    expect(ProposedModificationSchema.parse(valid)).toMatchObject(valid);
  });

  it('08: validates ModificationResult contract (RES-)', () => {
    const valid = {
      id: 'RES-1a2b3c4d',
      modificationId: 'MOD-1a2b3c4d',
      committed: true,
      walJournalId: 'WAL-1a2b3c4d',
      baselineErrorsCount: 0,
      postErrorsCount: 0,
      deltaRegressionsCount: 0,
      rollbackExecuted: false,
    };
    expect(ModificationResultSchema.parse(valid)).toMatchObject(valid);
  });

  it('09: validates ErrorPayload contract (ERR-)', () => {
    const valid = {
      code: 'ERR-VALIDATION_SCHEMA_MISMATCH',
      category: 'VALIDATION',
      message: 'Field rootPath is required',
      fatal: true,
      timestamp: isoTime,
    };
    expect(ErrorSchema.parse(valid)).toMatchObject(valid);
  });

  it('10: validates AnalysisRun contract (ANL-)', () => {
    const valid = {
      analysisId: uuid,
      projectId: uuid,
      timestamp: isoTime,
      analyzerVersion: '0.1.0',
      detectedFramework: 'Next.js',
      detectedRouter: 'App Router',
      stylingStrategy: 'Tailwind CSS v4',
      componentCount: 14,
      routeCount: 5,
      durationMs: 342,
      status: 'SUCCESS',
      warnings: [],
    };
    expect(AnalysisRunSchema.parse(valid)).toMatchObject(valid);
  });

  it('11: validates DesignBrief contract (BRF-)', () => {
    const valid = {
      briefId: uuid,
      projectId: uuid,
      title: 'Enterprise Analytics Dashboard',
      description: 'Executive KPI monitoring platform',
      brandValues: ['Precision', 'Trust'],
      aestheticKeywords: ['Modern', 'Data-Dense'],
      colorPreferences: {
        dominantHue: '#0f172a',
        mode: 'DARK',
        contrastTarget: 'WCAG_AA',
      },
      createdAt: isoTime,
    };
    expect(DesignBriefSchema.parse(valid)).toMatchObject(valid);
  });

  it('12: validates VisualDirection contract (DIR-)', () => {
    const valid = {
      directionId: uuid,
      briefId: uuid,
      name: 'Hyper-Dense Charcoal',
      moodboardKeywords: ['High Contrast', 'Minimalist'],
      fontPairing: { heading: 'Inter Display', body: 'Inter' },
      primaryPalette: ['#0f172a', '#3b82f6', '#f8fafc'],
      radiusScale: '4px',
      elevationStyle: 'SUBTLE',
      status: 'PROPOSED',
    };
    expect(VisualDirectionSchema.parse(valid)).toMatchObject(valid);
  });

  it('13: validates DesignSystem contract (DS-)', () => {
    const valid = {
      systemId: uuid,
      projectId: uuid,
      name: 'UIForge Default System',
      version: '1.0.0',
      tokenCollectionCount: 4,
      componentCount: 28,
      supportedThemes: ['light', 'dark'],
      w3cCompliant: true,
      lastUpdated: isoTime,
    };
    expect(DesignSystemSchema.parse(valid)).toMatchObject(valid);
  });

  it('14: validates ComponentDefinition contract (CMP-)', () => {
    const valid = {
      componentId: uuid,
      name: 'DataGrid',
      category: 'COMPOSITE',
      description: 'Virtualized data grid component',
      propsInterface: {
        data: { type: 'Array<Record<string, unknown>>', required: true },
      },
      accessibilityRoles: ['grid', 'row', 'gridcell'],
    };
    expect(ComponentDefinitionSchema.parse(valid)).toMatchObject(valid);
  });

  it('15: validates ComponentImplementation contract (IMP-)', () => {
    const valid = {
      implementationId: uuid,
      componentId: uuid,
      filePath: 'src/components/datagrid.tsx',
      language: 'TSX',
      sourceCode: 'export const DataGrid = () => null;',
      dependencies: ['react'],
      internalTokensUsed: ['color.neutral.900'],
    };
    expect(ComponentImplementationSchema.parse(valid)).toMatchObject(valid);
  });

  it('16: validates ComponentVerification contract (VRF-)', () => {
    const valid = {
      verificationId: uuid,
      componentId: uuid,
      typeCheckPass: true,
      diagnosticCount: 0,
      a11yScore: 100,
      wcagCompliant: true,
      renderTestPass: true,
      verifiedAt: isoTime,
    };
    expect(ComponentVerificationSchema.parse(valid)).toMatchObject(valid);
  });

  it('17: validates RegistrySource contract (SRC-)', () => {
    const valid = {
      registryId: 'shadcn-ui',
      name: 'shadcn/ui Canonical Components',
      version: '0.9.0',
      license: 'MIT',
      componentCount: 52,
      verifiedCompatibility: ['react-18', 'react-19', 'tailwind-v4'],
    };
    expect(RegistrySourceSchema.parse(valid)).toMatchObject(valid);
  });

  it('18: validates Provenance contract (PRV-)', () => {
    const valid = {
      recordId: uuid,
      targetEntityId: uuid,
      entityType: 'COMPONENT',
      origin: 'AGENT_GENERATED',
      authorIdentifier: 'uiforge-agent-v1',
      signatureHmac: sha256,
      timestamp: isoTime,
    };
    expect(ProvenanceSchema.parse(valid)).toMatchObject(valid);
  });

  it('19: validates Evidence contract (EVD-)', () => {
    const valid = {
      evidenceId: uuid,
      evaluationId: uuid,
      classification: 'REPO_VERIFIED',
      claim: 'Target repository compiles with 0 diagnostic regressions',
      sourceArtifact: 'tsc-diagnostics.json',
      sha256Digest: sha256,
      timestamp: isoTime,
    };
    expect(EvidenceSchema.parse(valid)).toMatchObject(valid);
  });

  it('20: validates Agent contract (AGT-)', () => {
    const valid = {
      agentId: 'claude-code-worker-1',
      name: 'Claude Code Agent',
      protocolVersion: '2026-07-28',
      clientType: 'CLAUDE_CODE',
      supportedTools: ['scan_project', 'evaluate_route'],
      authenticated: true,
      connectedAt: isoTime,
    };
    expect(AgentSchema.parse(valid)).toMatchObject(valid);
  });

  it('21: validates AgentSession contract (SES-)', () => {
    const valid = {
      sessionId: uuid,
      agentId: 'claude-code-worker-1',
      projectId: uuid,
      activePermissions: ['LEVEL_1_READ', 'LEVEL_2_EVAL'],
      allocatedMemoryMb: 512,
      startedAt: isoTime,
      expiresAt: '2026-11-22T14:00:00.000Z',
    };
    expect(AgentSessionSchema.parse(valid)).toMatchObject(valid);
  });

  it('22: validates Task contract (TSK-)', () => {
    const valid = {
      taskId: uuid,
      type: 'ANALYZE',
      status: 'EXECUTING',
      progressPercentage: 45,
      createdAt: isoTime,
    };
    expect(TaskSchema.parse(valid)).toMatchObject(valid);
  });

  it('23: validates ToolExecution contract (EXE-)', () => {
    const valid = {
      executionId: uuid,
      toolName: 'scan_project',
      agentId: 'claude-code-worker-1',
      parameters: { rootPath: '.' },
      durationMs: 120,
      requiresAuth: false,
      status: 'SUCCESS',
    };
    expect(ToolExecutionSchema.parse(valid)).toMatchObject(valid);
  });

  it('24: validates Permission contract (PRM-)', () => {
    const valid = {
      permissionLevel: 'LEVEL_1_READ',
      targetResource: 'workspace://src',
      grantedTo: 'agent://claude-code',
      expiresAt: '2026-11-22T18:00:00.000Z',
      singleUse: false,
    };
    expect(PermissionSchema.parse(valid)).toMatchObject(valid);
  });

  it('25: validates ValidationRun contract (VAL-)', () => {
    const valid = {
      runId: uuid,
      projectId: uuid,
      typecheckPassed: true,
      lintPassed: true,
      unitTestsPassed: true,
      a11yPassed: true,
      visualPassed: true,
      exitCode: 0,
      executedAt: isoTime,
    };
    expect(ValidationRunSchema.parse(valid)).toMatchObject(valid);
  });

  it('26: validates Comparison contract (CMPR-)', () => {
    const valid = {
      comparisonId: uuid,
      baselineSnapshotId: uuid,
      candidateSnapshotId: uuid,
      changedComponentCount: 3,
      visualDiffPercentage: 0.12,
      a11yScoreDelta: +5.0,
      breakingChangesDetected: false,
      comparedAt: isoTime,
    };
    expect(ComparisonSchema.parse(valid)).toMatchObject(valid);
  });

  it('27: validates ExportArtifact contract (ART-)', () => {
    const valid = {
      artifactId: uuid,
      format: 'HTML_REPORT',
      destinationPath: 'reports/compliance-dossier.html',
      fileSizeBufferBytes: 1048576,
      sha256Hash: sha256,
      generatedAt: isoTime,
    };
    expect(ExportArtifactSchema.parse(valid)).toMatchObject(valid);
  });

  it('28: validates Workflow contract (WFL-)', () => {
    const valid = {
      workflowId: uuid,
      type: 'BROWNFIELD_IMPROVEMENT',
      activeStep: 2,
      totalSteps: 5,
      stateMachineStatus: 'AWAITING_APPROVAL',
      walTransactionActive: true,
      startedAt: isoTime,
    };
    expect(WorkflowSchema.parse(valid)).toMatchObject(valid);
  });

  it('29: validates ProjectAnalysisResult contract (uiforge.contract.project-analysis.v1)', () => {
    const valid = {
      $schema: 'https://schemas.uiforge.dev/v1/project-analysis.json',
      execution: {
        analysisId: uuid,
        timestamp: isoTime,
        durationMs: 42,
        analyzerVersion: '0.2.0',
        environment: { nodeVersion: 'v22.12.0', platform: 'win32' },
      },
      analysis: {
        projectIdentity: {
          name: 'sample-app',
          framework: {
            name: 'next',
            version: '14.2.0',
            router: 'app-router',
            confidence: 'CONFIRMED',
            evidence: ['dependency:next@14.2.0', 'directory:src/app'],
          },
          language: {
            primary: 'typescript',
            hasTsConfig: true,
            strictMode: true,
          },
          runtime: {
            detected: 'node',
            confidence: 'CONFIRMED',
          },
          packageManager: {
            name: 'pnpm',
            lockfilePresent: true,
            lockfilePath: 'pnpm-lock.yaml',
          },
          workspace: {
            isMonorepo: false,
            type: 'none',
            rootPath: '.',
            packagesCount: 1,
          },
        },
        dependencies: {
          direct: { next: '14.2.0', react: '18.3.1' },
          devDependencies: { typescript: '^5.7.0' },
          scripts: { build: 'next build', dev: 'next dev' },
          tools: {
            buildTools: ['next'],
            testFrameworks: ['vitest'],
            linters: ['eslint'],
          },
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
          components: [
            {
              name: 'Button',
              filePath: 'src/components/Button.tsx',
              exportType: 'named',
              propsInterface: 'ButtonProps',
              renderedComponents: [],
              importedModules: ['react'],
              hasInlineStyles: false,
              usesCssClasses: true,
            },
          ],
          styling: {
            primaryEngine: 'tailwind',
            tailwindVersion: 'v4',
            cssVariablesCount: 12,
            cssFiles: ['src/app/globals.css'],
            hasDesignTokens: false,
            tokenFiles: [],
            iconLibraries: ['lucide-react'],
            detectedDesignSystems: ['shadcn/ui'],
          },
        },
        signals: {
          responsive: {
            hasViewportMeta: true,
            mediaQueriesCount: 2,
            responsiveUtilityClassesCount: 15,
          },
          accessibility: {
            ariaAttributesCount: 4,
            explicitRolesCount: 1,
            semanticElementsCount: 8,
            buttonsWithoutTypeCount: 1,
            imagesWithoutAltCount: 0,
            divButtonsCount: 0,
          },
          designTokens: {
            colorLiteralsCount: 3,
            spacingLiteralsCount: 2,
            samples: ['#3b82f6', '24px'],
          },
        },
        git: {
          isGitRepository: true,
          currentBranch: 'main',
          isWorktreeDirty: false,
        },
        coverage: {
          totalFilesFound: 25,
          totalFilesScanned: 22,
          totalDirectoriesScanned: 6,
          skippedFiles: [
            {
              filePath: '.env.local',
              reason: 'SENSITIVE_SECRET',
              detail: 'Secret-bearing file shielded',
            },
          ],
          limitsHit: [],
        },
        findings: [
          {
            id: 'FND-8f3b1a20',
            detector: 'ast:jsx-accessibility',
            nature: 'DETECTED_FACT',
            category: 'ACCESSIBILITY',
            severity: 'CRITICAL',
            title: 'Inaccessible interactive non-semantic element',
            description:
              'A <div> element has an onClick handler without an explicit ARIA role or keyboard handling.',
            location: { filePath: 'src/components/Button.tsx', line: 12, column: 5 },
            antiPatternId: 'ANTI-A11Y-002',
            evidence: ['node:<div>', 'attribute:onClick', 'missingAttribute:role'],
            confidence: 'CONFIRMED',
          },
        ],
        recommendations: [
          {
            id: 'REC-01',
            title: 'Refactor non-semantic div/span click handlers to native <button> elements',
            description:
              'Use native <button> elements or attach explicit role, tabIndex, and keyboard handlers.',
            suggestedAction: 'Replace <div> on line 12 in Button.tsx with <button type="button">',
            relatedFindingIds: ['FND-8f3b1a20'],
            antiPatternId: 'ANTI-A11Y-002',
          },
        ],
        warnings: [],
        status: 'SUCCESS',
      },
    };
    expect(ProjectAnalysisResultSchema.parse(valid)).toMatchObject(valid);

    // Extended additive Phase 06 v1 fields remain valid and backwards-compatible
    const extended = {
      ...valid,
      analysis: {
        ...valid.analysis,
        projectIdentity: {
          ...valid.analysis.projectIdentity,
          framework: {
            ...valid.analysis.projectIdentity.framework,
            versionSource: 'dependency-range' as const,
            ambiguousFrameworks: ['vue'],
          },
        },
        architecture: {
          ...valid.analysis.architecture,
          routes: [
            {
              routePath: '/docs/[...slug]',
              filePath: 'src/app/docs/[...slug]/page.tsx',
              type: 'page' as const,
              routerType: 'app-router' as const,
              hasDynamicSegments: true,
              isCatchAll: true,
              classification: 'confirmed-route' as const,
            },
          ],
          components: [
            {
              name: 'Card',
              filePath: 'src/Card.tsx',
              exportType: 'named' as const,
              componentKind: 'memo' as const,
              propsShape: ['title'],
              renderedComponents: ['Badge'],
              importedModules: ['./Badge'],
              fileImports: ['./Badge', './unused'],
              localDependencies: ['Badge'],
              unresolvedDependencies: [],
              hasInlineStyles: false,
              usesCssClasses: true,
            },
          ],
          styling: {
            ...valid.analysis.architecture.styling,
            cssImportsCount: 1,
            fonts: [
              {
                family: 'Inter',
                source: 'next-font' as const,
                location: { filePath: 'src/app/layout.tsx', line: 2 },
                confidence: 'CONFIRMED' as const,
                usageStatus: 'imported' as const,
              },
            ],
            tokenDetails: {
              cssVariables: 4,
              tailwindThemeTokens: 2,
              totalTokensDetected: 6,
              byCategory: {
                color: 3,
                typography: 1,
                spacing: 1,
                sizing: 0,
                radius: 1,
                shadow: 0,
                other: 0,
              },
              files: [],
            },
          },
        },
        signals: {
          ...valid.analysis.signals,
          responsive: {
            ...valid.analysis.signals.responsive,
            containerQueriesCount: 2,
          },
          accessibility: {
            ...valid.analysis.signals.accessibility,
            keyboardHandlersCount: 1,
            inputsWithoutLabelCount: 0,
          },
          designTokens: {
            ...valid.analysis.signals.designTokens,
            typographyLiteralsCount: 1,
          },
        },
        coverage: {
          ...valid.analysis.coverage,
          totalBytesRead: 1024,
        },
        duplicatePatterns: [
          {
            id: 'DUP-12345678',
            kind: 'jsx-subtree' as const,
            matchType: 'EXACT' as const,
            fingerprint: '123456789abc',
            summary: 'div > [span, button]',
            occurrenceCount: 2,
            locations: [
              { filePath: 'src/A.tsx', line: 4, column: 3 },
              { filePath: 'src/B.tsx', line: 7, column: 3 },
            ],
          },
        ],
        limitations: ['Static analysis observation only.'],
      },
    };
    expect(ProjectAnalysisResultSchema.parse(extended)).toMatchObject(extended);
  });

  it('30: validates RequirementIntelligenceResult contract (positive and negative)', () => {
    const valid = {
      execution: {
        analysisId: uuid,
        timestamp: isoTime,
        durationMs: 12,
        engineVersion: '0.1.0',
      },
      requirements: {
        productIdentity: {
          name: 'Sample Clothing Store',
          summary: 'Modern website for clothing business',
          mode: 'GREENFIELD' as const,
          inputFormat: 'ONE_LINE' as const,
          detectedLanguageHint: 'en' as const,
          revision: 1,
          hasUnresolvedIdentity: false,
        },
        productCategory: {
          primary: 'ecommerce' as const,
          secondary: [],
          evidence: ['cue:clothing'],
          confidence: 'MEDIUM' as const,
          origin: 'INFERRED_REQUIREMENT' as const,
          phase05Patterns: ['PATT-ECM-001'],
        },
        targetAudience: {
          status: 'UNRESOLVED' as const,
          segmentType: 'UNKNOWN' as const,
          primaryUsers: [],
          secondaryUsers: [],
          goals: [],
          needs: [],
          technicalFamiliarity: 'UNKNOWN' as const,
          experienceLevel: 'UNRESOLVED',
          accessibilityNeeds: [],
          deviceContext: [],
          geographicOrLanguage: [],
        },
        businessGoals: {
          status: 'UNRESOLVED' as const,
          goals: [],
          proposedMetrics: [],
        },
        websiteType: {
          primary: 'ecommerce-store' as const,
          secondary: [],
          engagementMode: 'NEW_PROJECT' as const,
          evidence: ['cue:clothing'],
          confidence: 'MEDIUM' as const,
          origin: 'INFERRED_REQUIREMENT' as const,
        },
        pages: {
          status: 'PARTIALLY_PROPOSED' as const,
          items: [],
        },
        functionalRequirements: [],
        brandPersonality: {
          status: 'STATED' as const,
          attributes: [],
          avoidPrescriptionsNote: 'Contextual intentions only.',
        },
        contentRequirements: {
          status: 'UNRESOLVED' as const,
          items: [],
        },
        visualPreferences: {
          status: 'UNRESOLVED' as const,
          themeMode: 'UNRESOLVED' as const,
          preserveExistingIdentity: false,
          items: [],
        },
        existingConstraints: {
          status: 'UNKNOWN' as const,
          items: [],
        },
        technologyRestrictions: {
          status: 'UNKNOWN' as const,
          items: [],
        },
        priorities: {
          mandatory: [],
          preferred: [],
          optional: [],
          prohibited: [],
        },
        assumptions: [],
        ambiguities: [],
        conflicts: [],
        clarificationQuestions: [],
        traceability: [],
        acceptanceCriteria: [],
        readiness: {
          status: 'CLARIFICATION_REQUIRED' as const,
          reasons: ['Blocking clarification needed.'],
          blockingCount: 1,
          openQuestionsCount: 1,
          conflictCount: 0,
        },
        securityFlags: [],
        processingBoundaries: {
          deterministicStages: ['input-normalization'],
          agentAssistedAdapterUsed: false,
          limitations: ['Deterministic local processing.'],
        },
      },
    };
    expect(RequirementIntelligenceResultSchema.parse(valid)).toMatchObject(valid);

    // Negative check: reject invalid readiness status and missing REQ- prefix
    expect(() =>
      RequirementIntelligenceResultSchema.parse({
        ...valid,
        requirements: {
          ...valid.requirements,
          readiness: { ...valid.requirements.readiness, status: 'PERFECT_100' },
        },
      }),
    ).toThrow();
    expect(() =>
      RequirementIntelligenceResultSchema.parse({
        ...valid,
        requirements: {
          ...valid.requirements,
          functionalRequirements: [
            {
              id: 'BAD-ID',
              title: 'Invalid',
              description: 'Invalid',
              actor: 'User',
              expectedBehavior: 'Invalid',
              category: 'misc',
              priority: 'MANDATORY',
              dependencies: [],
              constraints: [],
              acceptanceCriteria: [],
              origin: 'EXPLICIT_USER_REQUIREMENT',
              confidence: 'HIGH',
              approvalStatus: 'USER_STATED',
              sourceEvidence: 'test',
            },
          ],
        },
      }),
    ).toThrow();
  });

  it('31: validates ProductSpecification, ValidationReport, and Snapshot contracts (positive and negative)', () => {
    const validSpec = {
      specificationVersion: '1.0.0' as const,
      revision: 1,
      productContext: {
        name: 'Sample Store',
        summary: 'Modern clothing storefront',
        originalUserIntent: 'Build a modern website for my clothing business.',
        mode: 'GREENFIELD' as const,
        engagementMode: 'NEW_PROJECT' as const,
        inputFormat: 'ONE_LINE' as const,
        primaryCategory: 'ecommerce' as const,
        secondaryCategories: [],
        websiteType: 'ecommerce-store' as const,
        phase05Patterns: ['PATT-ECM-001'],
        origin: 'INFERRED_REQUIREMENT' as const,
        confidence: 'MEDIUM' as const,
        provenanceTag: 'INFERRED' as const,
      },
      targetAudience: {
        status: 'UNRESOLVED' as const,
        segmentType: 'UNKNOWN' as const,
        technicalFamiliarity: 'UNKNOWN' as const,
        primaryUsers: [],
        secondaryUsers: [],
        accessibilityNeeds: [],
        deviceContext: [],
        geographicOrLanguage: [],
        provenanceTag: 'UNRESOLVED' as const,
      },
      userPersonas: {
        status: 'UNRESOLVED' as const,
        items: [],
        unresolvedReason: 'No stated roles.',
        fabricationGuard: 'Never fabricates personas.',
      },
      businessGoals: {
        status: 'UNRESOLVED' as const,
        goals: [],
        proposedMetrics: [],
      },
      requiredPages: {
        status: 'UNRESOLVED' as const,
        confirmed: [],
        proposed: [],
        outOfScope: [],
        unresolved: [],
      },
      userJourneys: {
        status: 'UNRESOLVED' as const,
        items: [],
      },
      functionalRequirements: {
        status: 'UNRESOLVED' as const,
        items: [],
      },
      nonFunctionalRequirements: {
        items: [],
      },
      visualConstraints: {
        status: 'UNRESOLVED' as const,
        themeMode: 'UNRESOLVED' as const,
        preserveExistingIdentity: false,
        brandPersonality: [],
        items: [],
        contentAssets: [],
        provenanceTag: 'UNRESOLVED' as const,
      },
      technicalConstraints: {
        status: 'UNKNOWN' as const,
        technologies: [],
        constraints: [],
        dataIntegrations: [],
        provenanceTag: 'UNRESOLVED' as const,
      },
      acceptanceCriteria: {
        items: [],
      },
      openQuestions: {
        questions: [],
        missingDetails: [],
        conflicts: [],
        assumptions: [],
        deferredDecisions: [],
        rejectedDecisions: [],
      },
      readiness: {
        status: 'CLARIFICATION_REQUIRED' as const,
        reasons: ['Needs clarification.'],
        blockingCount: 1,
        openQuestionsCount: 1,
        conflictCount: 0,
      },
      provenanceSummary: {
        confirmedCount: 0,
        inferredCount: 1,
        proposedCount: 0,
        unresolvedCount: 5,
        confirmedDecisions: [],
        supersededDecisions: [],
        traceabilityChains: [],
        securityFlags: [],
        limitations: ['Deterministic local processing.'],
      },
    };
    const parsedSpec = ProductSpecificationSchema.parse(validSpec);
    expect(parsedSpec.specificationVersion).toBe('1.0.0');

    const validReport = SpecificationValidationReportSchema.parse({
      valid: true,
      status: 'VALID_WITH_WARNINGS',
      checkedAt: isoTime,
      schemaVersion: '1.0.0',
      summary: {
        errorCount: 0,
        warningCount: 1,
        infoCount: 0,
        confirmedItems: 0,
        inferredItems: 1,
        proposedItems: 0,
        unresolvedItems: 5,
      },
      checks: {
        schemaValid: true,
        semanticsValid: true,
        contradictionsDetected: false,
        coverageGapsDetected: true,
        provenanceVerified: true,
        assumptionsSafe: true,
        traceabilityComplete: true,
        readinessConsistent: true,
      },
      issues: [],
      limitations: ['Deterministic check.'],
    });
    const validSnap = ProductSpecificationSnapshotSchema.parse({
      snapshotId: uuid,
      revision: 1,
      contentHash: sha256,
      createdAt: isoTime,
      sourceAnalysisId: uuid,
      specification: parsedSpec,
      validation: validReport,
      changesFromPrevious: [],
    });
    expect(validSnap.contentHash).toBe(sha256);

    // Negative: reject extra unknown field (.strict()) and invalid hash length
    expect(() => ProductSpecificationSchema.parse({ ...validSpec, unknownKey: 123 })).toThrow();
    expect(() =>
      ProductSpecificationSnapshotSchema.parse({ ...validSnap, contentHash: 'not-a-sha256' }),
    ).toThrow();
  });

  it('supports additive v1 TechRestrictionStatus intent values without breaking existing shapes', () => {
    for (const status of [
      'USER_REQUIRED',
      'USER_PROHIBITED',
      'USER_PERMITTED',
      'USER_OPTIONAL',
      'USER_CONDITIONAL',
      'USER_UNRESOLVED',
      'PROJECT_EXISTING',
    ] as const) {
      expect(TechRestrictionStatusSchema.parse(status)).toBe(status);
    }
    expect(() => TechRestrictionStatusSchema.parse('USER_INVALID_STATUS')).toThrow();
  });

  it('validates Contract 32 VisualDirectionProfile, comparison, and hybrid schemas strictly', () => {
    const profile = VisualDirectionProfileSchema.parse({
      id: 'VDIR-TEST-LAB',
      slug: 'test-lab',
      name: 'Test Lab',
      version: '1.0.0',
      status: 'CUSTOM',
      coreArchetype: 'Clean experimental fixture verifying strict Contract 32 validation.',
      philosophy: {
        designPhilosophy: 'Structured test language prioritizing legibility and precision.',
        definingCharacteristics: ['High clarity', 'Strict alignment', 'Minimal chrome'],
        emotionalImpact: ['Clear', 'Calm'],
        antiStereotypes: [
          'Avoid forcing dark mode on technical tools.',
          'Avoid empty whitespace bloat.',
        ],
      },
      applicability: {
        suitableProductCategories: ['developer-tools'],
        cautionedProductCategories: ['ecommerce'],
        unsuitableProductCategories: ['editorial'],
        targetAudiences: ['Engineers', 'Design system maintainers'],
        businessGoals: ['Speed comprehension', 'Reduce errors'],
        engagementModes: ['NEW_PROJECT'],
        contextualLimitations: ['Not intended for narrative magazines.', 'Requires clear labels.'],
      },
      composition: {
        hierarchyStrategy: 'Lead with concise section headers and aligned content tracks.',
        gridSystem: '12-column responsive CSS Grid.',
        alignmentDiscipline: 'Flush-left alignment.',
        whitespaceStrategy: 'Functional grouping spacing.',
        densityGuidance: 'Moderate balanced density.',
        layoutPatterns: ['Two-pane workspace', 'Ruled index table'],
        responsiveAdaptation: ['Stack panes cleanly on mobile.', 'Wrap wide tables locally.'],
      },
      typography: {
        strategy: 'Humanist sans paired with tabular monospace for identifiers.',
        pairingPrinciples: ['Readable body sans', 'Balanced code monospace'],
        scaleApproach: 'Compact 1.2 ratio.',
        measureGuidance: '45–75ch prose measure.',
        numeralTreatment: 'Tabular lining numerals.',
        antiPatterns: ['Tiny low-contrast captions'],
      },
      color: {
        strategy: 'Neutral canvas with restrained accent hues.',
        themeCompatibility: ['LIGHT', 'DARK'],
        contrastFloor: 'WCAG 2.2 AA 4.5:1 text and 3:1 UI controls.',
        accentDiscipline: 'One primary accent.',
        semanticColorRules: ['Pair status hue with text.', 'Never invert error semantics.'],
        paletteModes: ['Neutral light', 'Low-glare dark slate'],
      },
      imageryAndTexture: {
        imageryStrategy: 'Diagrams and UI captures over stock filler.',
        iconographyStyle: 'Crisp monoline icons.',
        visualTexture: 'Flat hairline-ruled planes.',
        mediaConstraints: ['Explicit aspect ratios on media.'],
      },
      surfacesAndGeometry: {
        componentGeometry: 'Rectilinear controls.',
        borderTreatment: '1px neutral borders.',
        elevationStyle: 'HAIRLINE_RULED',
        surfaceHierarchy: 'Canvas, surface, overlay.',
        cornerRadiusStrategy: '4px uniform corners.',
      },
      interactionAndMotion: {
        interactionStyle: 'Direct predictable controls.',
        feedbackPatterns: ['Inline status confirmation', 'Actionable empty states'],
        motionPhilosophy: 'Fast functional transitions only.',
        timingGuidance: '100–180ms.',
        reducedMotionBehavior: 'Disable non-essential motion on prefers-reduced-motion: reduce.',
        keyboardAndFocusStandards: ['Visible :focus-visible outline', 'Full keyboard operability'],
      },
      accessibilityAndUsability: {
        normativeFloors: [
          'WCAG 2.2 AA 4.5:1 text contrast',
          'WCAG 2.2 AA 3:1 non-text contrast',
          'SC 2.5.8 24x24px pointer target minimum',
        ],
        aestheticConflictGuardrails: ['Never remove labels.', 'Never suppress focus rings.'],
        usabilityConstraints: ['No hover-only critical info.', 'Clear error recovery.'],
        cognitiveLoadNotes: 'Keep navigation chunked into small groups.',
      },
      adaptability: {
        variations: ['Light docs mode', 'Dark diagnostics mode'],
        compatibleHybrids: [
          {
            directionId: 'VDIR-SWISS',
            blendRationale: 'Reinforces grid discipline.',
            balanceRule: 'Primary governs tone; Swiss governs alignment.',
          },
        ],
        contextualExceptions: ['Compact rows OK with >= 24px target spacing.'],
        commonMisuses: ['Pitch-black neon clutter', 'Truncating error codes'],
      },
      antiGenericGuidance: {
        antiPatternIds: ['ANTI-COL-003', 'ANTI-RSP-003'],
        designDirectives: ['Support light mode cleanly.', 'Avoid decorative blur blobs.'],
        contextualAllowances: ['Dense tables justified for log inspection.'],
      },
      evaluationCriteria: [
        {
          id: 'VEVAL-TST-01',
          metric: 'ContrastFloor',
          target: '>= 4.5:1 body text',
          epistemicTier: 'NORMATIVE_STANDARD',
          verificationMethod: 'AUTOMATED_BROWSER',
        },
        {
          id: 'VEVAL-TST-02',
          metric: 'Measure',
          target: '45–75ch prose',
          epistemicTier: 'EVIDENCE_SUPPORTED_HEURISTIC',
          verificationMethod: 'AUTOMATED_BROWSER',
        },
        {
          id: 'VEVAL-TST-03',
          metric: 'Alignment',
          target: 'Consistent grid rails',
          epistemicTier: 'CONTEXTUAL_CONVENTION',
          verificationMethod: 'HUMAN_REVIEW',
        },
      ],
      positivePatternIds: ['PATT-DEV-001'],
      evidence: [
        { evidenceId: 'EVID-A11Y-001', relevance: 'Contrast baseline.' },
        { evidenceId: 'EVID-TYP-001', relevance: 'Reading measure.' },
      ],
      claims: [
        {
          statement: 'Body text meets 4.5:1 contrast.',
          epistemicTier: 'NORMATIVE_STANDARD',
          confidence: 'HIGH',
          evidenceIds: ['EVID-A11Y-001'],
        },
        {
          statement: '45–75ch measure improves readability.',
          epistemicTier: 'EVIDENCE_SUPPORTED_HEURISTIC',
          confidence: 'HIGH',
          evidenceIds: ['EVID-TYP-001'],
        },
        {
          statement: 'Hairline borders fit documentation layouts.',
          epistemicTier: 'CONTEXTUAL_CONVENTION',
          confidence: 'MEDIUM',
          evidenceIds: [],
        },
        {
          statement: 'Blue vs slate accent hue is subjective.',
          epistemicTier: 'SUBJECTIVE_PREFERENCE',
          confidence: 'HIGH',
          evidenceIds: [],
        },
      ],
      dimensions: {
        informationDensity: 3,
        whitespaceRatio: 3,
        typographicContrast: 2,
        structuralRigidity: 4,
        colorChroma: 2,
        surfaceElevation: 1,
        motionExpressiveness: 1,
        cornerGeometry: 2,
        ornamentation: 1,
        contentScannabilityFocus: 'TASK_EXECUTION',
      },
      brownfieldCompatibility: {
        identityPreservationRule: 'Preserve existing brand tokens during incremental polish.',
        safeTokenAdjustments: ['Contrast fixes', 'Tabular numerals'],
        requiresExplicitApproval: ['Theme switch', 'Font swap'],
      },
      provenance: {
        source: 'USER_EXTENSION',
        authoredVersion: '1.0.0',
        lastReviewed: '2026-12-30',
      },
    });
    expect(profile.id).toBe('VDIR-TEST-LAB');

    // Negative: reject bad ID, out-of-range axis, and extra unknown property (.strict())
    expect(() => VisualDirectionProfileSchema.parse({ ...profile, id: 'bad-id' })).toThrow();
    expect(() =>
      VisualDirectionProfileSchema.parse({
        ...profile,
        dimensions: { ...profile.dimensions, informationDensity: 6 },
      }),
    ).toThrow();
    expect(() => VisualDirectionProfileSchema.parse({ ...profile, sneaky: true })).toThrow();

    expect(
      VisualDirectionComparisonSchema.parse({
        leftId: 'VDIR-EDITORIAL',
        rightId: 'VDIR-DATA-DENSE',
        normalizedDistance: 0.55,
        distinctivenessLevel: 'HIGH',
        axisDeltas: { informationDensity: -3 },
        sharedSuitableCategories: [],
        leftOnlyCategories: ['editorial'],
        rightOnlyCategories: ['dashboards'],
        explicitHybridCompatible: false,
        sharedAccessibilityFloor: 'WCAG 2.2 AA',
      }).distinctivenessLevel,
    ).toBe('HIGH');

    expect(() =>
      VisualDirectionHybridSchema.parse({
        hybridId: 'HYB-BAD',
        primaryId: 'VDIR-EDITORIAL',
        secondaryId: 'VDIR-SWISS',
        secondaryWeight: 0.8,
        compatibilityStatus: 'COMPATIBLE',
        blendedDimensions: profile.dimensions,
        inheritedFromPrimary: [],
        borrowedFromSecondary: [],
        conflictNotes: [],
        accessibilityFloor: 'WCAG 2.2 AA',
        balanceRule: 'Primary leads.',
      }),
    ).toThrow();
  });

  it('33: validates DesignContext contract (uiforge.contract.design-context.v1)', () => {
    const baseDim = {
      summary: 'Test dimension summary.',
      confidence: 'HIGH' as const,
      origin: 'EXPLICIT_USER_REQUIREMENT' as const,
      findings: [
        {
          id: 'DCXF-TST-01',
          statement: 'Verified test fact.',
          factStatus: 'VERIFIED_FACT' as const,
          epistemicTier: 'NORMATIVE_STANDARD' as const,
          confidence: 'HIGH' as const,
          sourceEvidence: 'test-fixture',
          evidenceIds: ['EVID-A11Y-001'],
        },
      ],
      constraints: [],
      unresolvedQuestions: [],
      implications: [
        {
          id: 'DCXI-TST-01',
          implication: 'Keep contrast compliant.',
          reason: 'WCAG 2.2 AA requires 4.5:1 normal text contrast.',
          affectedDimensions: ['accessibilityRequirements' as const],
          factStatus: 'VERIFIED_FACT' as const,
          directionGuidanceHint: 'Filter non-compliant contrast styles.',
        },
      ],
      downstreamDesignGuidance: ['Preserve 4.5:1 contrast floor.'],
      limitations: [],
    };

    const validContext = {
      $schema: 'https://schemas.uiforge.dev/v1/design-context.json' as const,
      contextVersion: '1.0.0' as const,
      engineVersion: '0.1.0',
      sourceSpecificationRevision: 1,
      mode: 'GREENFIELD' as const,
      engagementMode: 'NEW_PROJECT' as const,
      productName: 'Sample Context App',
      originalUserIntent: 'Build a clear sample app.',
      dimensions: {
        industry: {
          ...baseDim,
          dimension: 'industry' as const,
          status: 'STATED' as const,
          primaryIndustry: 'fintech' as const,
          secondaryIndustries: [],
          isMultiIndustry: false,
          isUnconventionalOrUnknown: false,
          domainConventions: ['Tabular numerals'],
          regulatoryConsiderations: [],
          userExpectations: ['Clear state feedback'],
          trustRequirements: ['Explicit confirmation'],
          antiStereotypeGuard: 'Fintech does not mandate corporate blue palettes.',
        },
        brandIdentity: {
          ...baseDim,
          dimension: 'brandIdentity' as const,
          status: 'UNKNOWN' as const,
          personalityAttributes: [],
          explicitAvoidances: [],
          positioningSignals: [],
          differentiationSignals: [],
          visualExpressionNotes: [],
          brandRestrictions: [],
          antiStereotypeGuard: 'Never reduce brand tone to fixed color templates.',
        },
        audience: {
          ...baseDim,
          dimension: 'audience' as const,
          status: 'UNRESOLVED' as const,
          segmentType: 'UNKNOWN' as const,
          technicalFamiliarity: 'UNKNOWN' as const,
          primaryRoles: [],
          secondaryRoles: [],
          accessibilityNeeds: [],
          behavioralExpectations: [],
          interactionPreferences: [],
          deviceContext: [],
          geographicOrLanguage: [],
          fabricationGuard: 'Zero fabricated demographics allowed in audience analysis.',
        },
        productMaturity: {
          ...baseDim,
          dimension: 'productMaturity' as const,
          status: 'UNKNOWN' as const,
          stage: 'UNKNOWN' as const,
          evidenceSignals: [],
          isUncertain: true,
          qualityIndependenceNote: 'Maturity reflects lifecycle scale only, never visual quality.',
        },
        contentVolume: {
          ...baseDim,
          dimension: 'contentVolume' as const,
          status: 'UNKNOWN' as const,
          tier: 'UNKNOWN' as const,
          estimatedPageCount: 0,
          estimatedDataEntityCount: 0,
          estimatedComponentCount: 0,
          contentTypes: [],
          densityExpectation: 'UNKNOWN' as const,
          hierarchyNeeds: [],
          discoverabilityNeeds: [],
          scalabilityNotes: [],
        },
        conversionGoal: {
          ...baseDim,
          dimension: 'conversionGoal' as const,
          status: 'UNRESOLVED' as const,
          primaryOutcomes: [],
          secondaryOutcomes: [],
          taskCompletionFlows: [],
          commercialObjectives: [],
          statedMeasurableCriteria: [],
          proposedEvaluationCriteria: [],
          fabricationGuard: 'Zero fabricated KPI targets allowed in conversion analysis.',
        },
        interactionComplexity: {
          ...baseDim,
          dimension: 'interactionComplexity' as const,
          status: 'UNKNOWN' as const,
          tier: 'UNKNOWN' as const,
          activeRequirementCount: 0,
          excludedRequirementCount: 0,
          workflowDepth: 'UNKNOWN' as const,
          navigationComplexity: 'UNKNOWN' as const,
          capabilities: {
            hasForms: false,
            hasSearchOrFilter: false,
            hasCrud: false,
            hasAuthOrRbac: false,
            hasPayments: false,
            hasDataTablesOrCharts: false,
            hasRealTimeOrNotifications: false,
          },
          requiredInteractionStates: ['default'],
          dataDependencies: [],
          cognitiveLoadLevel: 'UNKNOWN' as const,
        },
        accessibilityRequirements: {
          ...baseDim,
          dimension: 'accessibilityRequirements' as const,
          status: 'BASELINE_ONLY' as const,
          baselineStandard: 'WCAG_2_2_AA' as const,
          normativeRequirements: [
            {
              statement: '4.5:1 normal text contrast',
              criterion: 'WCAG 2.2 SC 1.4.3',
              evidenceId: 'EVID-A11Y-001',
              epistemicTier: 'NORMATIVE_STANDARD' as const,
            },
            {
              statement: '3:1 non-text contrast',
              criterion: 'WCAG 2.2 SC 1.4.11',
              evidenceId: 'EVID-A11Y-002',
              epistemicTier: 'NORMATIVE_STANDARD' as const,
            },
            {
              statement: '24x24 CSS px target size',
              criterion: 'WCAG 2.2 SC 2.5.8',
              evidenceId: 'EVID-A11Y-003',
              epistemicTier: 'NORMATIVE_STANDARD' as const,
            },
          ],
          recommendedEnhancements: [
            {
              statement: '44x44px touch targets',
              criterion: 'WCAG 2.2 SC 2.5.5 AAA / Apple HIG',
              evidenceId: 'EVID-SYS-003',
              epistemicTier: 'EVIDENCE_SUPPORTED_HEURISTIC' as const,
            },
          ],
          explicitUserNeeds: [],
          knownBrownfieldSignals: [],
          inclusiveInteractionNotes: ['Never encode status with color alone.'],
          normativeVsRecommendationNote:
            'WCAG 2.2 AA normative floor is distinct from AAA heuristics.',
        },
        existingVisualIdentity: {
          ...baseDim,
          dimension: 'existingVisualIdentity' as const,
          status: 'NOT_APPLICABLE_GREENFIELD' as const,
          preservationRequired: false,
          declaredFonts: [],
          detectedDesignSystems: [],
          iconLibraries: [],
          componentCount: 0,
          routeCount: 0,
          layoutConventions: [],
          preservationRequirements: [],
        },
      },
      crossDimensionAnalysis: {
        relationships: [],
        conflicts: [],
        tradeOffs: [],
      },
      directionPreparation: {
        phaseBoundaryNote: 'Prepares compatibility constraints only; does not pick a winner.',
        requiredConstraints: ['WCAG 2.2 AA'],
        explicitAvoidances: [],
        preferredThemeMode: 'UNRESOLVED' as const,
        brownfieldPreservationRequired: false,
        compatibleDirectionIds: ['VDIR-SWISS'],
        conditionalBrownfieldDirectionIds: [],
        cautionedDirectionIds: [],
        unsuitableDirectionIds: [],
        contextSignalsForSelection: [],
      },
      preservedConstraints: {
        explicitRequirements: [],
        explicitExclusions: [],
        unresolvedItems: [],
        deferredDecisions: [],
        rejectedDecisions: [],
      },
      provenanceSummary: {
        verifiedFactCount: 9,
        contextualInferenceCount: 0,
        recommendationCount: 0,
        unknownCount: 0,
        evidenceIds: ['EVID-A11Y-001', 'EVID-A11Y-002', 'EVID-A11Y-003', 'EVID-SYS-003'],
        phase05Patterns: [],
        limitations: [],
      },
    };

    const parsed = DesignContextSchema.parse(validContext);
    expect(parsed.contextVersion).toBe('1.0.0');
    expect(parsed.dimensions.accessibilityRequirements.baselineStandard).toBe('WCAG_2_2_AA');

    // Negative: reject unknown top-level key, invalid factStatus, missing normative floor (<3),
    // invalid evidenceId format, and non-boolean maturity uncertainty.
    expect(() => DesignContextSchema.parse({ ...validContext, sneaky: true })).toThrow();
    expect(() =>
      DesignContextSchema.parse({
        ...validContext,
        dimensions: {
          ...validContext.dimensions,
          industry: { ...validContext.dimensions.industry, primaryIndustry: 'crypto-magic' },
        },
      }),
    ).toThrow();
    expect(() =>
      DesignContextSchema.parse({
        ...validContext,
        dimensions: {
          ...validContext.dimensions,
          accessibilityRequirements: {
            ...validContext.dimensions.accessibilityRequirements,
            normativeRequirements:
              validContext.dimensions.accessibilityRequirements.normativeRequirements.slice(0, 2),
          },
        },
      }),
    ).toThrow();
    expect(() =>
      DesignContextSchema.parse({
        ...validContext,
        provenanceSummary: {
          ...validContext.provenanceSummary,
          evidenceIds: ['FAKE-999'],
        },
      }),
    ).toThrow();
  });

  it('34: validates VisualDirectionCandidateSet contract (uiforge.contract.visual-direction-candidates.v1)', () => {
    const baseStrategy = {
      whatToDo: ['First concrete action.', 'Second concrete action.'],
      whyItSuitsProject: 'Aligned with product reading and scanning priorities.',
      governingConstraints: ['WCAG 2.2 AA contrast >= 4.5:1 text / >= 3:1 non-text.'],
      factStatus: 'CONTEXTUAL_INFERENCE' as const,
      epistemicTier: 'EVIDENCE_SUPPORTED_HEURISTIC' as const,
      evidenceIds: ['EVID-A11Y-001'],
    };

    const validSet = {
      $schema: 'https://schemas.uiforge.dev/v1/visual-direction-candidates.json' as const,
      bundleVersion: '1.0.0' as const,
      engineVersion: '0.1.0',
      sourceSpecificationRevision: 1,
      mode: 'GREENFIELD' as const,
      engagementMode: 'NEW_PROJECT' as const,
      productName: 'Editorial Test Site',
      status: 'LIMITED_VIABLE_CANDIDATES' as const,
      targetCandidateCount: 3,
      generatedCount: 1,
      phaseBoundaryNote:
        'Unranked candidates only; no winner selection, ranking, or token compilation.',
      candidates: [
        {
          candidateId: 'VDC-01',
          title: 'Editorial Direction (Editorial)',
          summary: 'Editorial single-direction candidate for reading clarity.',
          approach: 'SINGLE_DIRECTION' as const,
          primaryDirectionId: 'VDIR-EDITORIAL',
          brownfieldPreservationMode: 'NONE' as const,
          confidence: 'MEDIUM' as const,
          dimensions: {
            informationDensity: 2,
            whitespaceRatio: 4,
            typographicContrast: 5,
            structuralRigidity: 3,
            colorChroma: 2,
            surfaceElevation: 1,
            motionExpressiveness: 2,
            cornerGeometry: 1,
            ornamentation: 2,
            contentScannabilityFocus: 'READING_IMMERSION' as const,
          },
          strategies: {
            designPhilosophy: {
              ...baseStrategy,
              creativeIntent: 'Reading-first publication calm.',
              brandExpression: 'Express restrained editorial authority.',
              emotionalCharacter: ['Composed', 'Thoughtful'],
              audienceSuitability: 'Long-form readers evaluating structured articles.',
              contextualRationale: 'Publication goals reward pacing over boxed chrome.',
            },
            layoutStrategy: {
              ...baseStrategy,
              composition: 'Asymmetric column grid with bounded prose.',
              gridSystem: '12-column publication grid',
              alignment: 'Strict left-edge baseline',
              spatialRelationships: 'Low density with calm section cadence.',
              density: 'Low-to-moderate',
              whitespace: 'Generous vertical separation',
              recommendedPageStructures: ['65ch reading column', 'Ruled index list'],
            },
            typographyStrategy: {
              ...baseStrategy,
              hierarchyApproach: 'Display-to-body contrast leads structure.',
              fontCharacteristics: ['Open counters', 'Clear optical rhythm'],
              weightStrategy: 'Proportional scale before borders',
              pairingPrinciples: ['Distinct display face', 'Fatigue-free body face'],
              readabilityRules: ['45-75ch prose measure', 'Scaled leading'],
              contentSpecificBehavior: ['Keep caption metadata clearly separated.'],
              numeralTreatment: 'Oldstyle in prose, tabular in tables',
            },
            colorStrategy: {
              ...baseStrategy,
              semanticRelationships: ['Neutral text surface pair', 'Non-color-only status'],
              brandAlignment: 'Semantic slots only without invented hex values.',
              contrastFloor: 'WCAG 2.2 AA >= 4.5:1 normal text',
              surfaceHierarchy: 'Flat hairline-ruled planes',
              accentDiscipline: 'Restrained single accent',
              themeBehavior: 'Honor dual or light reading themes.',
              allowedThemeModes: ['LIGHT' as const, 'DUAL' as const],
            },
            componentStrategy: {
              ...baseStrategy,
              selectionPrinciples: ['Native semantic controls', 'Minimal chrome'],
              geometryAndElevation: 'Hairline ruled flat surfaces.',
              variantPrinciples: ['Primary action emphasis', 'Quiet secondary'],
              requiredStates: ['default', 'focus-visible'],
              reuseStrategy: ['Composable shared primitives'],
              interactionPatterns: ['Inline disclosure', 'Subtle link underlines'],
            },
            motionStrategy: {
              ...baseStrategy,
              transitionPhilosophy: 'Restrained continuity transitions.',
              feedbackPatterns: ['Opacity confirm', 'Subtle panel reveal'],
              motionRestraint: 'No parallax or scroll hijacking.',
              performanceConstraints: ['Transform and opacity only'],
              reducedMotionAlternative: 'Clamp to instant/opacity under reduced motion.',
            },
            contentHierarchy: {
              ...baseStrategy,
              informationPrioritization: ['Headline orientation', 'Primary prose'],
              readingOrder: 'Title -> prose -> caption -> cross-link.',
              progressiveDisclosure: ['Collapse marginalia into disclosure on mobile.'],
              primaryActionEmphasis: 'One unmistakable primary action per section.',
              taskOrientedEmphasis: ['Keep navigation concise.'],
            },
            responsiveBehavior: {
              ...baseStrategy,
              reflowStrategy: ['Single-column prose', 'Container queries'],
              navigationAdaptation: 'Collapse sticky index to top disclosure on narrow screens.',
              layoutTransformations: ['Zero horizontal overflow at 320px', 'Stack splits cleanly'],
              densityAdjustments: ['Relax mobile tap spacing'],
              touchAndKeyboardUsability: ['24x24 CSS px minimum SC 2.5.8', 'Visible focus'],
            },
            risksAndTradeOffs: {
              ...baseStrategy,
              usabilityRisks: ['Avoid excessive whitespace pushing actions too far down.'],
              implementationComplexity: 'LOW' as const,
              implementationNotes: 'Straightforward single-direction implementation.',
              accessibilityConsiderations: ['Maintain 4.5:1 contrast', 'Verify keyboard focus'],
              brandConflicts: [],
              uncertainties: ['Brand hue unconfirmed.'],
              mitigations: ['Lock contrast before styling', 'Confirm brand voice'],
            },
          },
          antiGenericGuardrails: [
            'Avoid three identical teaser cards under a centered cover hero.',
            'Allow uniform grids strictly when browsing uniform catalog indexes.',
          ],
          traceability: {
            userRequirementRefs: ['REQ-01'],
            designContextDimensions: ['industry', 'contentVolume'],
            phase05EvidenceIds: ['EVID-A11Y-001'],
            phase05AntiPatternIds: ['ANTI-LAY-001'],
            phase05PositivePatternIds: ['PATT-EDT-001'],
            phase08DirectionIds: ['VDIR-EDITORIAL'],
            preservedExclusions: [],
            unresolvedDependencies: [],
          },
        },
      ],
      pairwiseDifferentiation: [],
      excludedOrDeferredDirections: [],
      preservedConstraints: {
        requiredConstraints: ['WCAG 2.2 AA'],
        explicitExclusions: [],
        unresolvedItems: [],
        deferredDecisions: [],
        rejectedDecisions: [],
      },
      insufficientInformation: [],
      conflictingConstraints: [],
      limitations: ['Unranked conceptual candidates only.'],
      provenanceSummary: {
        verifiedEvidenceIds: ['EVID-A11Y-001'],
        verifiedAntiPatternIds: ['ANTI-LAY-001'],
        verifiedPositivePatternIds: ['PATT-EDT-001'],
        referencedDirectionIds: ['VDIR-EDITORIAL'],
      },
    };

    const parsed = VisualDirectionCandidateSetSchema.parse(validSet);
    expect(parsed.generatedCount).toBe(1);
    expect(parsed.candidates[0]?.candidateId).toBe('VDC-01');

    // Negative: reject unknown property (.strict()), bad candidateId, and out-of-range hybrid weight
    expect(() =>
      VisualDirectionCandidateSetSchema.parse({ ...validSet, winner: 'VDC-01' }),
    ).toThrow();
    expect(() =>
      VisualDirectionCandidateSetSchema.parse({
        ...validSet,
        candidates: [{ ...validSet.candidates[0]!, candidateId: 'BAD' }],
      }),
    ).toThrow();
    expect(() =>
      VisualDirectionCandidateSetSchema.parse({
        ...validSet,
        candidates: [{ ...validSet.candidates[0]!, secondaryWeight: 0.9 }],
      }),
    ).toThrow();
  });

  it('35-37: validates ReferenceIntelligenceReport, DirectionSelectionResult, and DesignDecisionRecord contracts', () => {
    const refReport = ReferenceIntelligenceReportSchema.parse({
      $schema: 'https://schemas.uiforge.dev/v1/reference-intelligence.json',
      reportVersion: '1.0.0',
      engineVersion: '0.1.0',
      references: [],
      mandatoryBrandRules: [],
      optionalInspirationGuidance: [],
      inferredCharacteristicsSummary: [],
      conflicts: [],
      originalityGuardrail: 'Translate principles into original designs without copying.',
      attributionNotes: [],
      securityFlags: [],
      unavailableCapabilities: [],
      limitations: [],
    });
    expect(refReport.reportVersion).toBe('1.0.0');
    expect(() => ReferenceIntelligenceReportSchema.parse({ ...refReport, extra: 1 })).toThrow();

    const weights = {
      brandFit: 0.15,
      audienceFit: 0.14,
      readability: 0.13,
      contentFit: 0.12,
      usability: 0.14,
      distinctiveness: 0.08,
      technicalFeasibility: 0.1,
      accessibility: 0.14,
    };
    const sel = DirectionSelectionResultSchema.parse({
      $schema: 'https://schemas.uiforge.dev/v1/direction-selection.json',
      selectionVersion: '1.0.0',
      engineVersion: '0.1.0',
      outcome: 'NO_SELECTION_INSUFFICIENT_EVIDENCE',
      weights,
      weightJustifications: {
        brandFit: 'Default brand fit justification.',
        audienceFit: 'Default audience fit justification.',
        readability: 'Default readability justification.',
        contentFit: 'Default content fit justification.',
        usability: 'Default usability justification.',
        distinctiveness: 'Default distinctiveness justification.',
        technicalFeasibility: 'Default feasibility justification.',
        accessibility: 'Default accessibility justification.',
      },
      evaluations: [],
      tieAnalysis: {
        isTie: false,
        tieThreshold: 0.15,
        tiedCandidateIds: [],
        resolution: 'Insufficient context.',
      },
      sensitivityAnalysis: {
        perturbationDelta: 0.1,
        stableTopCandidate: true,
        flipTriggers: [],
        notes: [],
      },
      alternativeCandidateIds: [],
      heuristicDisclaimer: 'Heuristic comparative scores are NOT objective aesthetic truth.',
      abstentionReason: 'Insufficient context.',
      warnings: [],
    });
    expect(sel.outcome).toBe('NO_SELECTION_INSUFFICIENT_EVIDENCE');
    expect(() =>
      DirectionSelectionResultSchema.parse({ ...sel, weights: { ...weights, brandFit: 2 } }),
    ).toThrow();

    const ddr = DesignDecisionRecordSchema.parse({
      $schema: 'https://schemas.uiforge.dev/v1/design-decision-record.json',
      recordVersion: '1.0.0',
      decisionId: 'DDR-ABCDEF012345',
      decisionHash: sha256,
      engineVersion: '0.1.0',
      productName: 'Sample',
      mode: 'GREENFIELD',
      engagementMode: 'NEW_PROJECT',
      outcome: 'NO_SELECTION_INSUFFICIENT_EVIDENCE',
      selectedDirectionIds: [],
      provenance: {
        specificationRevision: 1,
        specificationHash: sha256,
        contextHash: sha256,
        candidateSetHash: sha256,
      },
      evaluation: sel,
      selectionRationale: ['Abstained due to insufficient evidence.'],
      rejectedOrDeferredAlternatives: [],
      referenceInfluence: {
        appliedMandatoryBrandRules: [],
        optionalInspirationsConsidered: [],
        conflictingReferenceSignals: [],
        originalityGuardrail: 'Never clone proprietary layouts or brand assets.',
      },
      constraintsAndAssumptions: {
        hardConstraints: ['WCAG 2.2 AA'],
        preservedExclusions: [],
        assumptions: [],
        brownfieldPreservationRequired: false,
      },
      confidence: 'LOW',
      risksAndTradeOffs: [],
      requiredApprovals: [],
      unresolvedQuestions: [],
      limitations: [],
    });
    expect(ddr.decisionId).toBe('DDR-ABCDEF012345');
    expect(() => DesignDecisionRecordSchema.parse({ ...ddr, decisionId: 'BAD' })).toThrow();
    expect(() => DesignDecisionRecordSchema.parse({ ...ddr, sneaky: true })).toThrow();

    // Additive v1 optional fields: backward-compatible omission + positive/negative validation
    for (const status of ['VERIFIED', 'VIOLATED', 'UNVERIFIED'] as const) {
      expect(
        HardConstraintCheckSchema.parse({
          constraintId: 'HC-BRAND-MANDATE',
          description: 'Brand mandate check',
          passed: status !== 'VIOLATED',
          verificationStatus: status,
          nonCompensable: true,
          evidence: `Status: ${status}`,
        }).verificationStatus,
      ).toBe(status);
    }
    expect(
      HardConstraintCheckSchema.parse({
        constraintId: 'HC-BRAND-MANDATE',
        description: 'Legacy v1 check without verificationStatus',
        passed: true,
        nonCompensable: true,
        evidence: 'Legacy payload remains valid.',
      }).verificationStatus,
    ).toBeUndefined();
    expect(() =>
      HardConstraintCheckSchema.parse({
        constraintId: 'HC-BRAND-MANDATE',
        description: 'Invalid status',
        passed: true,
        verificationStatus: 'BOGUS',
        nonCompensable: true,
        evidence: 'Should fail.',
      }),
    ).toThrow();
    const ddrWithUnverified = DesignDecisionRecordSchema.parse({
      ...ddr,
      constraintsAndAssumptions: {
        ...ddr.constraintsAndAssumptions,
        unverifiedMandatoryRules: ['[HC-BRAND-MANDATE] Never use serif fonts.'],
      },
    });
    expect(ddrWithUnverified.constraintsAndAssumptions.unverifiedMandatoryRules).toHaveLength(1);
    expect(() =>
      DesignDecisionRecordSchema.parse({
        ...ddr,
        constraintsAndAssumptions: {
          ...ddr.constraintsAndAssumptions,
          unverifiedMandatoryRules: [''],
        },
      }),
    ).toThrow();
  });

  it('38: validates DesignTokenArchitecture contract strictly with zero z.any() and rejects malformed payloads', () => {
    const validArch = {
      architectureId: 'DTA-ABCDEF123456',
      architectureHash: sha256,
      engineVersion: '0.1.0',
      readinessStatus: 'IMPLEMENTATION_READY' as const,
      isConcretePalette: false as const,
      seedNote: 'Representative structural token architecture seed for Contract 38 testing.',
      provenance: {
        decisionId: 'DDR-ABCDEF123456',
        decisionHash: sha256,
        specificationRevision: 1,
        specificationHash: sha256,
        contextHash: sha256,
        selectedDirectionIds: ['VDIR-SWISS' as const],
        brownfieldDetected: false,
        brownfieldPreservationRequired: false,
        brownfieldInventoryComplete: true,
      },
      decisionGate: {
        eligible: true,
        readinessStatus: 'IMPLEMENTATION_READY' as const,
        integrityValid: true,
        outcome: 'SELECTED' as const,
        blockingReasons: [],
        warnings: [],
        prohibitedThemeModes: [],
        zeroMotionEnforced: false,
        brownfieldPreservationRequired: false,
      },
      governance: {
        maxTokensPerComponent: 24,
        maxComponentToSemanticRatio: 3,
        namingConvention: 'dot-separated lowercase kebab-case segments',
        tierDependencyPolicy: 'primitive -> semantic -> component',
      },
      categories: {
        primitive: [
          {
            id: 'TOK-PRI-COLOR-NEUTRAL-0',
            path: 'primitive.color.neutral.0',
            tier: 'primitive' as const,
            category: 'primitive' as const,
            $type: 'color' as const,
            $value: '#ffffff',
            $description: 'Pure white neutral primitive.',
            origin: 'ARCHITECTURE_SEED' as const,
            evidenceIds: ['EVID-TOK-001'],
          },
        ],
        semantic: [
          {
            id: 'TOK-SEM-SURFACE-CARD',
            path: 'semantic.surface.card',
            tier: 'semantic' as const,
            category: 'semantic' as const,
            $type: 'color' as const,
            $value: '{primitive.color.neutral.0}',
            $description: 'Card surface role.',
            origin: 'ARCHITECTURE_SEED' as const,
            evidenceIds: ['EVID-TOK-001'],
            semanticRole: 'surface' as const,
          },
        ],
        component: [
          {
            id: 'TOK-CMP-CARD-DEFAULT-SURFACE',
            path: 'component.card.default.surface',
            tier: 'component' as const,
            category: 'component' as const,
            $type: 'color' as const,
            $value: '{semantic.surface.card}',
            $description: 'Card default surface.',
            origin: 'ARCHITECTURE_SEED' as const,
            evidenceIds: ['EVID-TOK-001'],
            componentMeta: {
              component: 'card',
              anatomy: 'container',
              variant: 'default',
              state: 'default' as const,
            },
          },
        ],
        themes: [
          {
            themeId: 'light',
            label: 'Light',
            mode: 'light' as const,
            polarity: 'light' as const,
            isBase: true,
            description: 'Default light polarity.',
            overrides: {},
          },
        ],
        responsive: {
          breakpoints: [
            {
              name: 'content-split',
              minWidth: '40rem',
              rationale: 'Transitions single-column content to balanced two-column flow.',
              contentDriven: true,
            },
          ],
          containers: [],
          fluidScales: [],
          densityModes: [
            {
              mode: 'default' as const,
              touchTargetMin: '44px',
              description: 'Balanced default touch target.',
              overrides: {},
            },
          ],
          adaptations: [],
        },
        motion: {
          zeroMotionEnforced: false,
          durations: [
            {
              id: 'TOK-MOT-DURATION-INSTANT',
              path: 'motion.duration.instant',
              tier: 'primitive' as const,
              category: 'motion' as const,
              $type: 'duration' as const,
              $value: '0ms',
              $description: 'Instant state change.',
              origin: 'ARCHITECTURE_SEED' as const,
              evidenceIds: [],
            },
          ],
          easings: [
            {
              id: 'TOK-MOT-EASING-ENTER',
              path: 'motion.easing.enter',
              tier: 'primitive' as const,
              category: 'motion' as const,
              $type: 'cubicBezier' as const,
              $value: [0, 0, 0.2, 1] as [number, number, number, number],
              $description: 'Decelerating entrance curve.',
              origin: 'ARCHITECTURE_SEED' as const,
              evidenceIds: ['EVID-SYS-006'],
            },
          ],
          transitions: [],
          reducedMotionProfile: {
            mode: 'zero-motion' as const,
            durationCapMs: 0,
            allowedProperties: [],
            overrides: {},
            note: 'Zero motion reduced profile.',
          },
          performancePolicy: {
            forbiddenAnimatedProperties: ['width', 'height'],
            preferCompositorOnly: true,
          },
        },
      },
      contrastPairs: [],
      brownfieldMappings: [],
      validation: {
        valid: true,
        errorCount: 0,
        warningCount: 0,
        infoCount: 0,
        issues: [],
        resolvedCount: 5,
        contrastEvaluations: [],
        categoryCounts: {
          primitive: 1,
          semantic: 1,
          component: 1,
          theme: 1,
          responsive: 2,
          motion: 2,
        },
      },
      compatibility: {
        dtcgSpecVersion: '2025.10-community-group-report' as const,
        dtcgStatusNote: 'Community Group report, not a formal W3C Recommendation.',
        contractTokenSchemaLimitation:
          'Legacy Contract 3 omits array values for cubicBezier/fontFamily.',
        deferredCapabilities: ['Style Dictionary compilation'],
      },
      limitations: ['Representative architecture seed only.'],
    };

    const parsed = DesignTokenArchitectureSchema.parse(validArch);
    expect(parsed.$schema).toBe('https://schemas.uiforge.dev/v1/design-token-architecture.json');
    expect(parsed.isConcretePalette).toBe(false);
    expect(TokenValueSchema.parse([0, 0, 0.2, 1])).toEqual([0, 0, 0.2, 1]);
    expect(TokenValueSchema.parse(['Inter', 'sans-serif'])).toEqual(['Inter', 'sans-serif']);

    // Negative: reject concrete palette misrepresentation, unknown key, leading $, invalid ID
    expect(() =>
      DesignTokenArchitectureSchema.parse({ ...validArch, isConcretePalette: true }),
    ).toThrow();
    expect(() => DesignTokenArchitectureSchema.parse({ ...validArch, extraKey: true })).toThrow();
    expect(() =>
      TokenDefinitionSchema.parse({
        ...validArch.categories.primitive[0],
        path: '$reserved.color',
      }),
    ).toThrow();
    expect(() =>
      DesignTokenArchitectureSchema.parse({ ...validArch, architectureId: 'BAD-ID' }),
    ).toThrow();
  });

  it('39: validates TypographySystem contract strictly and supports additive DTCG typography composite', () => {
    expect(
      TokenValueSchema.parse({
        fontFamily: ['Source Serif 4', 'Georgia', 'serif'],
        fontSize: '1rem',
        fontWeight: 400,
        letterSpacing: '0rem',
        lineHeight: 1.65,
      }),
    ).toEqual({
      fontFamily: ['Source Serif 4', 'Georgia', 'serif'],
      fontSize: '1rem',
      fontWeight: 400,
      letterSpacing: '0rem',
      lineHeight: 1.65,
    });
    expect(() => TypographySystemSchema.parse({ invalid: true })).toThrow();
    expect(() => TypographySystemSchema.parse({ typographyId: 'BAD' })).toThrow();
  });

  it('40: rejects malformed ColorSystem payloads strictly', () => {
    expect(() => ColorSystemSchema.parse({ invalid: true })).toThrow();
    expect(() => ColorSystemSchema.parse({ colorId: 'BAD' })).toThrow();
  });

  it('41 & 42: reject malformed LayoutSystem and MotionSystem payloads strictly', () => {
    expect(() => LayoutSystemSchema.parse({ invalid: true })).toThrow();
    expect(() => LayoutSystemSchema.parse({ layoutId: 'BAD' })).toThrow();
    expect(() => MotionSystemSchema.parse({ invalid: true })).toThrow();
    expect(() => MotionSystemSchema.parse({ motionId: 'BAD' })).toThrow();
  });

  it('43 & 44: reject malformed export manifest, traversal paths, and consistency report payloads strictly', () => {
    expect(() => DesignSystemExportManifestSchema.parse({ invalid: true })).toThrow();
    expect(() => DesignSystemExportManifestSchema.parse({ exportId: 'BAD' })).toThrow();
    expect(() => SafeRelativeArtifactPathSchema.parse('../escape.css')).toThrow();
    expect(() => SafeRelativeArtifactPathSchema.parse('/etc/passwd')).toThrow();
    expect(() => SafeRelativeArtifactPathSchema.parse('a\\b.css')).toThrow();
    expect(SafeRelativeArtifactPathSchema.parse('themes/dark.tokens.json')).toBe(
      'themes/dark.tokens.json',
    );
    expect(() => ConsistencyValidationReportSchema.parse({ invalid: true })).toThrow();
    expect(() => ConsistencyValidationReportSchema.parse({ reportId: 'BAD' })).toThrow();
  });

  it('45: validates ComponentRegistry taxonomy IDs, descriptor round-trip, queries, and rejects invalid shapes', () => {
    expect(ComponentCategoryIdSchema.options).toHaveLength(16);
    expect(ComponentIdSchema.parse('CMP-MODL-CONFIRMATION')).toBe('CMP-MODL-CONFIRMATION');
    expect(() => ComponentIdSchema.parse('CMP-UNKNOWN-FOO')).toThrow();
    expect(() => ComponentIdSchema.parse('bad-id')).toThrow();

    const validDescriptor = {
      version: '1.0.0',
      id: 'CMP-INT-BUTTON',
      name: 'Button',
      description: 'Native interactive button trigger for user-initiated actions.',
      primaryCategory: 'interactive' as const,
      secondaryCategories: ['forms' as const],
      family: 'action-control',
      granularity: 'control' as const,
      semanticPurpose: 'Triggers an immediate action or form submission.',
      problemAddressed: 'Provides an accessible clickable and keyboard-activatable action control.',
      searchTerms: ['button', 'cta', 'action', 'submit'],
      aliases: ['btn', 'action-button'],
      capabilities: ['click-action', 'keyboard-activation', 'loading-state'],
      suitableContexts: ['Form submissions', 'Dialog confirmations'],
      discouragedContexts: ['Pure navigation links to distinct URLs'],
      misuseWarnings: ['Never use a div or span as a clickable button (ANTI-A11Y-002).'],
      compatibleVisualDirections: ['VDIR-SWISS', 'VDIR-EDITORIAL'],
      directionAdaptationNotes: 'Adapts corner radius, weight, and density via semantic tokens.',
      contentSlots: [
        {
          name: 'label',
          description: 'Action verb text or accessible icon name.',
          required: true,
          acceptedContent: 'Short verb phrase',
        },
      ],
      variants: [
        { id: 'primary', label: 'Primary', purpose: 'Highest-emphasis committed action.' },
      ],
      interactionComplexity: 'LOW' as const,
      interactionStates: [
        { state: 'default', trigger: 'Initial render', visualCue: 'Semantic action fill token' },
      ],
      compositionRelations: [],
      accessibility: {
        nativeElementPreferred: '<button type="button|submit|reset">',
        accessibleNameRequirement: 'Visible label or explicit aria-label for icon-only actions.',
        semanticStructure: 'Single native button element.',
        keyboardInteractions: ['Enter activates', 'Space activates on keyup'],
        focusBehavior: 'Visible focus-visible outline using semantic.focus.ring.',
        screenReaderNotes: 'Exposed as button role with state announcements.',
        touchTargetPolicy: 'WCAG 2.2 SC 2.5.8 24x24px AA minimum; 44x44px AAA/policy for touch.',
        reducedMotionBehavior: 'Suppress transform/scale; retain instant color/border change.',
        responsiveIntegrity: 'Wraps cleanly without clipping at 320 CSS px.',
        epistemicClassification: 'MIXED' as const,
        normativeStandards: ['WCAG 2.2 SC 2.1.1', 'WCAG 2.2 SC 2.4.7', 'WCAG 2.2 SC 2.5.8'],
        requiresRuntimeVerification: ['Verify actual rendered contrast and focus-visible ring.'],
      },
      responsiveBehavior: 'Adapts horizontal padding while maintaining touch target floor.',
      tokenDependencies: {
        color: ['component.button.primary.bg', 'component.button.primary.fg'],
        typography: ['semantic.typography.control'],
        spacing: ['semantic.space.inline-md'],
        radius: ['semantic.radius.control'],
        elevation: ['semantic.elevation.none'],
        layout: ['semantic.layout.target-min'],
        responsive: ['semantic.sizing.control-height'],
        motion: ['motion.duration.hover-press'],
        focus: ['semantic.focus.ring'],
        theme: ['semantic.action.primary-action.solid'],
        noHardcodedValues: true as const,
      },
      frameworkSupport: [{ framework: 'html', status: 'FRAMEWORK_AGNOSTIC_SPEC' as const }],
      stylingSupport: [
        { system: 'css-custom-properties', status: 'COMPATIBLE_VIA_TOKENS' as const },
      ],
      runtimeDependencies: [],
      availabilityStatus: 'UIFORGE_DESCRIPTOR' as const,
      verificationStatus: 'STATIC_METADATA_VERIFIED' as const,
      sourceProvenance: { originType: 'uiforge-original' as const },
      license: {
        status: 'OWNED_ORIGINAL' as const,
        spdxId: 'Apache-2.0',
        obligations: ['Preserve Apache-2.0 header when copied.'],
      },
      evidenceRefs: ['EVID-A11Y-003'],
      antiPatternRefs: ['ANTI-A11Y-002'],
      knownLimitations: ['Metadata descriptor only; contains no executable component source.'],
    };
    expect(ComponentDescriptorSchema.parse(validDescriptor).id).toBe('CMP-INT-BUTTON');
    expect(() =>
      ComponentDescriptorSchema.parse({
        ...validDescriptor,
        tokenDependencies: { ...validDescriptor.tokenDependencies, noHardcodedValues: false },
      }),
    ).toThrow();
    expect(() => ComponentQuerySchema.parse({ maxResults: 999 })).toThrow();
    expect(() => ComponentRegistrySnapshotSchema.parse({ registryId: 'BAD' })).toThrow();
  });

  it('45: validates ComponentRegistry taxonomy IDs, descriptor round-trip, queries, and rejects invalid shapes', () => {
    expect(ComponentCategoryIdSchema.options).toHaveLength(16);
    expect(ComponentIdSchema.parse('CMP-MODL-CONFIRMATION')).toBe('CMP-MODL-CONFIRMATION');
    expect(() => ComponentIdSchema.parse('CMP-UNKNOWN-FOO')).toThrow();
    expect(() => ComponentIdSchema.parse('bad-id')).toThrow();

    const validDescriptor = {
      version: '1.0.0',
      id: 'CMP-INT-BUTTON',
      name: 'Button',
      description: 'Native interactive button trigger for user-initiated actions.',
      primaryCategory: 'interactive' as const,
      secondaryCategories: ['forms' as const],
      family: 'action-control',
      granularity: 'control' as const,
      semanticPurpose: 'Triggers an immediate action or form submission.',
      problemAddressed: 'Provides an accessible clickable and keyboard-activatable action control.',
      searchTerms: ['button', 'cta', 'action', 'submit'],
      aliases: ['btn', 'action-button'],
      capabilities: ['click-action', 'keyboard-activation', 'loading-state'],
      suitableContexts: ['Form submissions', 'Dialog confirmations'],
      discouragedContexts: ['Pure navigation links to distinct URLs'],
      misuseWarnings: ['Never use a div or span as a clickable button (ANTI-A11Y-002).'],
      compatibleVisualDirections: ['VDIR-SWISS', 'VDIR-EDITORIAL'],
      directionAdaptationNotes: 'Adapts corner radius, weight, and density via semantic tokens.',
      contentSlots: [
        {
          name: 'label',
          description: 'Action verb text or accessible icon name.',
          required: true,
          acceptedContent: 'Short verb phrase',
        },
      ],
      variants: [
        { id: 'primary', label: 'Primary', purpose: 'Highest-emphasis committed action.' },
      ],
      interactionComplexity: 'LOW' as const,
      interactionStates: [
        { state: 'default', trigger: 'Initial render', visualCue: 'Semantic action fill token' },
      ],
      compositionRelations: [],
      accessibility: {
        nativeElementPreferred: '<button type="button|submit|reset">',
        accessibleNameRequirement: 'Visible label or explicit aria-label for icon-only actions.',
        semanticStructure: 'Single native button element.',
        keyboardInteractions: ['Enter activates', 'Space activates on keyup'],
        focusBehavior: 'Visible focus-visible outline using semantic.focus.ring.',
        screenReaderNotes: 'Exposed as button role with state announcements.',
        touchTargetPolicy: 'WCAG 2.2 SC 2.5.8 24x24px AA minimum; 44x44px AAA/policy for touch.',
        reducedMotionBehavior: 'Suppress transform/scale; retain instant color/border change.',
        responsiveIntegrity: 'Wraps cleanly without clipping at 320 CSS px.',
        epistemicClassification: 'MIXED' as const,
        normativeStandards: ['WCAG 2.2 SC 2.1.1', 'WCAG 2.2 SC 2.4.7', 'WCAG 2.2 SC 2.5.8'],
        requiresRuntimeVerification: ['Verify actual rendered contrast and focus-visible ring.'],
      },
      responsiveBehavior: 'Adapts horizontal padding while maintaining touch target floor.',
      tokenDependencies: {
        color: ['component.button.primary.bg', 'component.button.primary.fg'],
        typography: ['semantic.typography.control'],
        spacing: ['semantic.space.inline-md'],
        radius: ['semantic.radius.control'],
        elevation: ['semantic.elevation.none'],
        layout: ['semantic.layout.target-min'],
        responsive: ['semantic.sizing.control-height'],
        motion: ['motion.duration.hover-press'],
        focus: ['semantic.focus.ring'],
        theme: ['semantic.action.primary-action.solid'],
        noHardcodedValues: true as const,
      },
      frameworkSupport: [{ framework: 'html', status: 'FRAMEWORK_AGNOSTIC_SPEC' as const }],
      stylingSupport: [
        { system: 'css-custom-properties', status: 'COMPATIBLE_VIA_TOKENS' as const },
      ],
      runtimeDependencies: [],
      availabilityStatus: 'UIFORGE_DESCRIPTOR' as const,
      verificationStatus: 'STATIC_METADATA_VERIFIED' as const,
      sourceProvenance: { originType: 'uiforge-original' as const },
      license: {
        status: 'OWNED_ORIGINAL' as const,
        spdxId: 'Apache-2.0',
        obligations: ['Preserve Apache-2.0 header when copied.'],
      },
      evidenceRefs: ['EVID-A11Y-003'],
      antiPatternRefs: ['ANTI-A11Y-002'],
      knownLimitations: ['Metadata descriptor only; contains no executable component source.'],
    };
    expect(ComponentDescriptorSchema.parse(validDescriptor).id).toBe('CMP-INT-BUTTON');
    expect(() =>
      ComponentDescriptorSchema.parse({
        ...validDescriptor,
        tokenDependencies: { ...validDescriptor.tokenDependencies, noHardcodedValues: false },
      }),
    ).toThrow();
    expect(() => ComponentQuerySchema.parse({ maxResults: 999 })).toThrow();
    expect(() => ComponentRegistrySnapshotSchema.parse({ registryId: 'BAD' })).toThrow();
  });

  it('46: validates Contract 46 component intelligence metadata & discovery schemas', () => {
    const query = DiscoveryQuerySchema.parse({
      naturalLanguageQuery: 'mobile account recovery form with no extra dependencies',
      categories: ['authentication', 'forms'],
      requiredAccessibilityCapabilities: ['keyboard-operable', 'form-error-identification'],
      zeroDependenciesOnly: true,
      maxResults: 10,
    });
    expect(query.categoryMatchMode).toBe('OR');
    expect(query.strictAccessibilityVerification).toBe(false);
    expect(() => DiscoveryQuerySchema.parse({ maxResults: 500 })).toThrow();
    expect(() => DiscoveryQuerySchema.parse({ unknownFlag: true })).toThrow();
    expect(() =>
      ComponentMetadataProfileSchema.parse({
        metadataVersion: '1.0.0',
      }),
    ).toThrow();
    const emptyResult = DiscoveryResultSchema.parse({
      status: 'NO_COMPATIBLE_COMPONENTS',
      registryId: 'REG-0123456789AB',
      registryHash: sha256,
      totalCandidatesEvaluated: 113,
      totalMatched: 0,
      returnedCount: 0,
      excludedCount: 113,
      matches: [],
      eliminatedByConstraint: [
        {
          constraint: 'zeroDependenciesOnly',
          eliminatedCount: 2,
          reason: 'Requires external package installation.',
        },
      ],
      conflicts: [],
      missingInformation: [],
      alternativeSuggestions: [],
      queryWarnings: [],
      determinismNote: 'Deterministic ASCII ID tie-break.',
    });
    expect(emptyResult.status).toBe('NO_COMPATIBLE_COMPONENTS');
    expect(() =>
      MetadataCoverageReportSchema.parse({
        totalComponents: -1,
      }),
    ).toThrow();
  });

  it('validates Contract 47 (Ranking) and Contract 48 (Composition) schemas and rejects malformed payloads', () => {
    const validWeights = RankingWeightsSchema.parse({
      functionalSuitability: 0.25,
      designCompatibility: 0.15,
      technicalCompatibility: 0.15,
      accessibility: 0.15,
      responsiveness: 0.1,
      customization: 0.08,
      dependencyCost: 0.07,
      maintenanceStatus: 0.05,
    });
    expect(validWeights.functionalSuitability).toBe(0.25);
    expect(
      RawRankingWeightsSchema.parse({
        ...validWeights,
        accessibility: 1e9,
      }).accessibility,
    ).toBe(1e9);
    expect(() =>
      RawRankingWeightsSchema.parse({
        ...validWeights,
        accessibility: -1,
      }),
    ).toThrow();
    expect(() =>
      RankingWeightsSchema.parse({
        ...validWeights,
        customization: -0.05,
      }),
    ).toThrow();
    expect(() =>
      RankingWeightsSchema.parse({
        ...validWeights,
        unknownKey: 0.1,
      }),
    ).toThrow();
    expect(() =>
      ComponentRankingResultSchema.parse({
        rankingId: 'BAD-ID',
      }),
    ).toThrow();
    expect(() =>
      MultiSlotRankingResultSchema.parse({
        slotRankings: [],
      }),
    ).toThrow();
    expect(() =>
      CompositionDecisionRecordSchema.parse({
        decisionId: 'DDR-0123456789AB',
      }),
    ).toThrow();
  });

  it('49-50: validates ComponentIngestionRecord and ComponentVerificationReport contracts', () => {
    const rev = {
      revisionId: 'REV-0123456789AB',
      implementationId: 'IMP-0123456789AB',
      canonicalComponentId: 'CMP-INT-BUTTON',
      sourceId: 'SRC-UIFORGE-SPEC',
      packageVersion: '1.0.0',
      isPinned: true,
      contentDigest: sha256,
      manifestHash: sha256,
      metadataRevision: '1.0.0',
      registrySchemaVersion: '1.0.0',
      verificationPolicyVersion: '1.0.0',
      licensePolicyVersion: '1.0.0',
      environmentFingerprint: sha256,
      dependencyFingerprint: sha256,
      revisionStatus: 'PENDING_UPDATE',
      files: [
        {
          relativePath: 'button.tsx',
          role: 'entry',
          byteSize: 120,
          sha256,
        },
      ],
      integrityDisclaimer:
        'Content hashes provide integrity evidence only and are not cryptographic signatures.',
    };
    const att = {
      attributionId: 'ATT-0123456789AB',
      implementationId: 'IMP-0123456789AB',
      canonicalComponentId: 'CMP-INT-BUTTON',
      sourceId: 'SRC-UIFORGE-SPEC',
      sourceRevision: '1.0.0',
      sourceName: 'UIForge Specimen',
      spdxExpression: 'Apache-2.0',
      licenseScope: 'SOURCE',
      consumptionMode: 'OWNED_ORIGINAL',
      copyrightNotices: ['Copyright UIForge'],
      requiredLicenseTextIncluded: true,
      noticeFileRequired: false,
      obligations: ['Preserve Apache-2.0 notice'],
      redistributionPermitted: true,
      modificationPermitted: true,
    };
    expect(AttributionLedgerEntrySchema.parse(att).attributionId).toBe('ATT-0123456789AB');
    expect(ComponentLifecycleStateSchema.parse('VERIFICATION_PENDING')).toBe(
      'VERIFICATION_PENDING',
    );
    const ing = {
      ingestionId: 'ING-0123456789AB',
      implementationId: 'IMP-0123456789AB',
      canonicalComponentId: 'CMP-INT-BUTTON',
      componentName: 'Button',
      artifactKind: 'VERIFICATION_SPECIMEN',
      lifecycleState: 'VERIFICATION_PENDING',
      sourceId: 'SRC-UIFORGE-SPEC',
      sourceType: 'LOCAL_DIRECTORY',
      sourceLocation: 'fixtures/specimens/spec-button',
      entryFile: 'button.tsx',
      files: rev.files,
      framework: 'react',
      variantTag: 'default',
      duplicateClassification: 'UNIQUE_NEW',
      revision: rev,
      extractedMetadata: {
        extractionVersion: '1.0.0',
        parserId: 'typescript-ast',
        status: 'COMPLETE_STATIC',
        componentName: 'Button',
        framework: 'react',
        directive: 'none',
        namedExports: ['Button'],
        reExports: [],
        imports: [],
        localFileEdges: [],
        props: [],
        events: ['onClick'],
        slots: ['children'],
        controlMode: 'STATIC',
        variants: ['primary'],
        cssCustomPropsUsed: ['--uif-color-surface'],
        tokenRefsUsed: ['semantic.surface.canvas'],
        responsiveDeclarations: [],
        motionDeclarations: [],
        themeHints: ['light'],
        semanticElements: ['button'],
        ariaAttributes: [],
        unsupportedPatterns: [],
        contradictions: [],
        originBreakdown: { STATIC_EXTRACTED: 1 },
        limitations: ['Static AST only; runtime unverified.'],
      },
      licenseEvaluation: {
        policyVersion: '1.0.0',
        disposition: 'APPROVED',
        spdxExpression: 'Apache-2.0',
        parsedSpdxTokens: ['Apache-2.0'],
        sourceLicense: 'Apache-2.0',
        fileSpecificLicenses: {},
        assetLicenses: {},
        fontLicenses: {},
        aliasMatchDetected: false,
        missingLicenseFile: false,
        conflictingSignals: [],
        blockingReasons: [],
        conditions: [],
        attributionEntries: [att],
        legalCertificationDisclaimer:
          'Policy enforcement check only; not automated legal certification.',
      },
      dependencyValidation: {
        valid: true,
        dependencyFingerprint: sha256,
        zeroAdditionalDependencies: true,
        lockfileParity: 'NOT_PROVIDED',
        entries: [],
        missingRequired: [],
        undeclaredImports: [],
        peerConflicts: [],
        versionConflicts: [],
        quarantinedPackages: [],
        prohibitedPackages: [],
        restrictedPackages: [],
        externalNetworkDependencies: [],
        duplicatePackages: [],
        brokenLocalImports: [],
        dynamicUnknownImports: [],
        vulnerabilitySummary: 'Offline mode: vulnerability advisory scan unverified.',
        blockingReasons: [],
        warnings: [],
      },
      attributionLedger: [att],
      screenshots: [],
      eligibleForAdoption: false,
      eligibilityBlockers: ['Mandatory verification gates pending.'],
      limitations: ['Static ingestion does not verify runtime behavior.'],
    };
    expect(ComponentIngestionRecordSchema.parse(ing).implementationId).toBe('IMP-0123456789AB');
    expect(() => ComponentIngestionRecordSchema.parse({ ...ing, extraField: true })).toThrow();
    expect(() =>
      ComponentIngestionRecordSchema.parse({ ...ing, entryFile: '../escape.tsx' }),
    ).toThrow();

    const gateIds = VerificationGateIdSchema.options;
    const gateResults = gateIds.map((gateId) => ({
      gateId,
      status: VerificationGateStatusSchema.parse('PASSED'),
      method: 'test-method',
      toolExecuted: true,
      toolIdentity: 'unit-test',
      evidenceSummary: ['ok'],
      diagnostics: [],
      artifactRefs: [],
      remediationSuggestions: [],
      limitations: ['Scoped check only.'],
    }));
    const report = {
      verificationId: 'VER-0123456789AB',
      reportHash: sha256,
      canonicalComponentId: 'CMP-INT-BUTTON',
      implementationId: 'IMP-0123456789AB',
      sourceId: 'SRC-UIFORGE-SPEC',
      revisionId: 'REV-0123456789AB',
      sourceContentHash: sha256,
      extractedMetadataRevision: '1.0.0',
      registrySnapshotHash: sha256,
      licensePolicyVersion: '1.0.0',
      dependencyFingerprint: sha256,
      designSystemFingerprint: sha256,
      verificationPolicyVersion: '1.0.0',
      fixtureIdentity: 'spec-button',
      environmentFingerprint: sha256,
      trustTier: 'CONTROLLED_TRUSTED_SPECIMEN',
      gateResults,
      responsiveMeasurements: [],
      accessibilityFindings: [],
      axeCoreStatus: 'NOT_INSTALLED',
      manualVerificationRequired: ['Screen-reader comprehension'],
      screenshotArtifacts: [],
      visualDiffs: [],
      visualCritique: [],
      attributionLedger: [att],
      requiredApprovals: [],
      unresolvedIssues: [],
      verificationScope: 'Specimen verification only.',
      publicationEligibility: {
        eligible: true,
        targetLifecycleState: 'ELIGIBLE_FOR_ADOPTION',
        passedChecks: ['all-six-gates'],
        blockingReasons: [],
        requiredApprovals: [],
        conditions: [],
      },
      limitations: ['Automated checks do not prove complete WCAG conformance.'],
    };
    expect(ComponentVerificationReportSchema.parse(report).verificationId).toBe('VER-0123456789AB');
    const enrichedReport = ComponentVerificationReportSchema.parse({
      ...report,
      buildProofLevel: 'RUNTIME_MOUNT_PASSED',
      adoptionTier: 'TRUSTED_FIXTURE_VERIFIED',
      sourceRenderProvenance: {
        sourceContentHash: sha256,
        emittedJsHash: sha256,
        runtimeKind: 'UIFORGE_COMPILED_JSX_DOM_SHIM',
        mountedExport: 'ActionButton',
        propsJson: '{"label":"Save"}',
        phase09VarsHash: sha256,
      },
    });
    expect(enrichedReport.buildProofLevel).toBe('RUNTIME_MOUNT_PASSED');
    expect(enrichedReport.adoptionTier).toBe('TRUSTED_FIXTURE_VERIFIED');
    expect(enrichedReport.sourceRenderProvenance?.runtimeKind).toBe(
      'UIFORGE_COMPILED_JSX_DOM_SHIM',
    );
    const fullReactReport = ComponentVerificationReportSchema.parse({
      ...report,
      axeCoreStatus: 'EXECUTED',
      axeVersion: '4.14.1',
      axeSummary: {
        passes: 12,
        violations: 0,
        incomplete: 1,
        inapplicable: 48,
        tags: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'],
      },
      buildProofLevel: 'FRAMEWORK_BUILD_PASSED',
      adoptionTier: 'PRODUCTION_ELIGIBLE',
      sourceRenderProvenance: {
        sourceContentHash: sha256,
        emittedJsHash: sha256,
        runtimeKind: 'REACT_DOM',
        mountedExport: 'ActionButton',
        propsJson: '{"label":"Save"}',
        fixturePropsHash: sha256,
        phase09VarsHash: sha256,
        designSystemHash: sha256,
        dependencyLockfileHash: sha256,
        reactVersion: '19.2.0',
        reactDomVersion: '19.2.0',
        buildTool: 'esbuild@0.28.2',
      },
    });
    expect(fullReactReport.axeVersion).toBe('4.14.1');
    expect(fullReactReport.sourceRenderProvenance?.reactVersion).toBe('19.2.0');
    expect(() =>
      ComponentVerificationReportSchema.parse({
        ...report,
        axeSummary: {
          passes: -1,
          violations: 0,
          incomplete: 0,
          inapplicable: 0,
          tags: [],
        },
      }),
    ).toThrow();
    expect(() =>
      ComponentVerificationReportSchema.parse({
        ...report,
        adoptionTier: 'FAKE_CERTIFIED',
      }),
    ).toThrow();
    expect(() =>
      ComponentVerificationReportSchema.parse({
        ...report,
        sourceRenderProvenance: {
          sourceContentHash: sha256,
          emittedJsHash: 'not-a-hash',
          runtimeKind: 'UIFORGE_COMPILED_JSX_DOM_SHIM',
          mountedExport: 'ActionButton',
          propsJson: '{}',
          phase09VarsHash: sha256,
        },
      }),
    ).toThrow();
    expect(() =>
      ComponentVerificationReportSchema.parse({ ...report, gateResults: gateResults.slice(0, 5) }),
    ).toThrow();
    const sbxEvidence = SandboxExecutionEvidenceSchema.parse({
      sessionId: 'SBX-0123456789AB',
      implementationId: 'IMP-0123456789AB',
      revisionId: 'REV-0123456789AB',
      sourceContentHash: sha256,
      runtime: 'docker',
      image: `node@sha256:${sha256}`,
      imageDigestPinned: true,
      imageDigest: `sha256:${sha256}`,
      osType: 'linux',
      serverVersion: '27.5.1',
      securityFlags: ['--read-only', '--network=none', '--cap-drop=ALL'],
      stagesExecuted: ['BUILD', 'TYPE'],
      sessionDigest: sha256,
    });
    const approvalRec = BaselineApprovalRecordSchema.parse({
      approvalId: 'APR-0123456789AB',
      approvalScope: 'SIMULATED_FIXTURE_APPROVAL',
      implementationId: 'IMP-0123456789AB',
      revisionId: 'REV-0123456789AB',
      sourceContentHash: sha256,
      scenarioId: 'SCN-BUTTON01',
      artifactId: 'SCR-0123456789AB',
      artifactContentHash: sha256,
      environmentFingerprint: sha256,
      runtimeKind: 'REACT_DOM',
      runtimeVersion: '19.2.0',
      approverAuthority: 'vitest:component-verification-harness',
      approverKind: 'TEST_HARNESS_SIMULATION',
      policyVersion: '2026-ph10.7-v1',
      rationale: 'Simulated fixture baseline approval for deterministic regression check.',
      approvalDigest: sha256,
    });
    const hardenedReport = ComponentVerificationReportSchema.parse({
      ...fullReactReport,
      sandboxExecutionEvidence: sbxEvidence,
      baselineApprovals: [approvalRec],
    });
    expect(hardenedReport.sandboxExecutionEvidence?.imageDigestPinned).toBe(true);
    expect(hardenedReport.baselineApprovals?.[0]?.approvalScope).toBe('SIMULATED_FIXTURE_APPROVAL');
    expect(() =>
      SandboxExecutionEvidenceSchema.parse({ ...sbxEvidence, osType: 'windows' }),
    ).toThrow();
    expect(() =>
      SandboxExecutionEvidenceSchema.parse({ ...sbxEvidence, imageDigest: 'sha256:bad' }),
    ).toThrow();
    expect(() =>
      BaselineApprovalRecordSchema.parse({ ...approvalRec, approvalScope: 'AUTO_APPROVED' }),
    ).toThrow();
    expect(() =>
      BaselineApprovalRecordSchema.parse({ ...approvalRec, extraField: true }),
    ).toThrow();
    expect(UxFormFieldStateSchema.options).toHaveLength(11);
    expect(UxInteractionStateSchema.options).toHaveLength(14);
    expect(UxPolicyApplicabilitySchema.options).toEqual([
      'APPLICABLE',
      'POTENTIALLY_APPLICABLE',
      'NOT_APPLICABLE',
      'UNVERIFIED',
    ]);
    expect(
      UxDarkPatternCheckSchema.parse({
        patternId: 'DP-05',
        label: 'Artificial urgency',
        status: 'INSUFFICIENT_EVIDENCE',
        detail: 'Absence of flagged keywords does not prove absence.',
        guidanceClass: 'INTERNAL_POLICY',
      }).status,
    ).toBe('INSUFFICIENT_EVIDENCE');
    expect(() =>
      UxDarkPatternCheckSchema.parse({
        patternId: 'DP-05',
        label: 'Artificial urgency',
        status: 'CERTIFIED_CLEAN',
        detail: 'Invalid status.',
        guidanceClass: 'INTERNAL_POLICY',
      }),
    ).toThrow();
    expect(UxFormArchitectureSchema.shape.pattern.parse('TRANSFER_PAYMENT')).toBe(
      'TRANSFER_PAYMENT',
    );
    expect(UxFormArchitectureSchema.shape.pattern.parse('APPROVAL_WORKFLOW')).toBe(
      'APPROVAL_WORKFLOW',
    );
    expect(() => UxFormArchitectureSchema.shape.pattern.parse('CRYPTO_MAGIC')).toThrow();
    expect(() =>
      UxArchitectureSchema.parse({
        architectureId: 'BAD-ID',
      }),
    ).toThrow();
    expect(() =>
      ScreenshotArtifactRecordSchema.parse({
        artifactId: 'BAD',
      }),
    ).toThrow();
    expect(
      UpdateDetectionResultSchema.parse({
        implementationId: 'IMP-0123456789AB',
        previousRevisionId: 'REV-0123456789AB',
        classification: 'COMPATIBLE_UPDATE',
        changedFiles: ['button.tsx'],
        changedDimensions: ['source'],
        invalidatedCacheScopes: ['build-verification'],
        breakingReasons: [],
        requiresReVerification: true,
        upstreamChecked: false,
        offlineMode: true,
        summary: 'Local source file changed.',
      }).requiresReVerification,
    ).toBe(true);
    expect(
      DiscoveryQuerySchema.parse({
        executableOnly: true,
        verifiedOnly: true,
        screenshotAvailableOnly: true,
      }).verifiedOnly,
    ).toBe(true);
  });

  it('52-55: validates Interaction, Accessibility, UX Verification, and Functional UX Score contracts', () => {
    expect(InteractionCategorySchema.options).toHaveLength(21);
    expect(InteractionTargetIdSchema.options).toHaveLength(6);
    expect(AccessibilityTargetIdSchema.options).toHaveLength(11);
    expect(UxVerificationTargetIdSchema.options).toHaveLength(8);
    expect(FunctionalUxDimensionKeySchema.options).toHaveLength(9);
    expect(WcagEpistemicClassSchema.options).toContain('WCAG_AAA_ENHANCEMENT');

    // Negative: reject malformed IDs, fabricated WCAG conformance claims, and non-finite scores
    expect(() => InteractionIntelligenceReportSchema.parse({ reportId: 'BAD' })).toThrow();
    expect(() =>
      AccessibilityEngineeringReportSchema.parse({
        wcagConformanceClaimed: true,
      }),
    ).toThrow();
    expect(() => UxVerificationReportSchema.parse({ reportId: 'BAD-ID' })).toThrow();
    expect(() =>
      FunctionalUxScoreReportSchema.parse({
        architecturalCompletenessScore: Number.NaN,
      }),
    ).toThrow();
    expect(() =>
      FunctionalUxScoreReportSchema.parse({
        runtimeFunctionalQualityScore: 105,
      }),
    ).toThrow();
  });

  it('validates Phase 12 Contracts 56–62 positive and negative cases', () => {
    const hash = 'a'.repeat(64);
    const now = '2027-01-02T12:00:00.000Z';

    const det = AgentDetectionResultSchema.parse({
      agentId: 'opencode',
      installed: true,
      executablePath: '/usr/bin/opencode',
      version: '1.19.6',
      platform: 'linux',
      multipleInstallations: [],
      projectConfigPaths: ['opencode.json'],
      userConfigPaths: [],
      detectionState: 'DETECTED',
      diagnostics: [],
      probedAt: now,
    });
    expect(det.agentId).toBe('opencode');
    expect(() => AgentDetectionResultSchema.parse({ ...det, agentId: 'unknown-agent' })).toThrow();
    expect(() => AgentCapabilitiesSchema.parse({ agentId: 'opencode', entries: {} })).toThrow();

    const manifest = OwnershipManifestSchema.parse({
      agentId: 'opencode',
      scope: 'PROJECT',
      authorizedRoot: '/tmp/proj',
      entries: [
        {
          artifactId: 'skill:design-intelligence',
          kind: 'SKILL',
          agentId: 'opencode',
          scope: 'PROJECT',
          relativePath: '.opencode/skills/design-intelligence/SKILL.md',
          installedVersion: '1.0.0',
          installedContentHash: hash,
          owner: 'uiforge',
          agentVersionAtInstall: '1.19.6',
          provenanceNote: 'Installed in test.',
        },
      ],
      updatedAt: now,
    });
    expect(manifest.entries).toHaveLength(1);
    expect(() => OwnershipManifestSchema.parse({ ...manifest, extra: true })).toThrow();

    const plan = InstallPlanSchema.parse({
      planId: 'IPL-ABCDEF123456',
      planHash: hash,
      agentId: 'codex',
      scope: 'PROJECT',
      authorizedRoot: '/tmp/proj',
      mode: 'INSTALL',
      dryRun: true,
      operations: [],
      conflicts: [],
      requiredPermissions: [],
      configMergeLimitations: [],
      valid: true,
    });
    expect(plan.valid).toBe(true);
    expect(() => InstallPlanSchema.parse({ ...plan, planId: 'BAD' })).toThrow();

    expect(
      InstallTransactionResultSchema.parse({
        planId: 'IPL-ABCDEF123456',
        agentId: 'codex',
        scope: 'PROJECT',
        status: 'DRY_RUN_ONLY',
        appliedOpIds: [],
        skippedOpIds: [],
        failedOpIds: [],
        rolledBackOpIds: [],
        backupsCreated: [],
        diagnostics: [],
        recoveryInstructions: [],
      }).status,
    ).toBe('DRY_RUN_ONLY');
    expect(() =>
      IntegrationValidationReportSchema.parse({
        agentId: 'codex',
        scope: 'PROJECT',
        valid: true,
        integrityStatus: 'CLEAN',
        evidenceLevelAchieved: 'LEVEL_9',
        nativeRuntimeVerified: false,
        checks: [],
        diagnostics: [],
      }),
    ).toThrow();

    const ctx = AgentProjectContextSchema.parse({
      contextHash: hash,
      projectRoot: '/tmp/proj',
      framework: 'next',
      packageManager: 'pnpm',
      stylingSystems: ['tailwind'],
      importantSourceDirs: ['src'],
      componentSystems: [],
      repositoryInstructionFiles: ['AGENTS.md'],
      brownfieldConstraints: [],
      designSystemArtifacts: [],
      uiforgeConfigPresent: true,
      excludedPatterns: ['.env*'],
      truncated: false,
      secretsRedacted: true,
      collectedAt: now,
    });
    expect(ctx.secretsRedacted).toBe(true);
    expect(() => AgentProjectContextSchema.parse({ ...ctx, secretsRedacted: false })).toThrow();

    const meta = PortableSkillMetadataSchema.parse({
      skillId: 'design-intelligence',
      version: '1.0.0',
      description: 'Valid portable design intelligence skill.',
      canonicalPath: 'skills/design-intelligence/SKILL.md',
      contentHash: hash,
      mandatorySectionsFound: ['Purpose'],
      referencedTools: ['scan_project'],
      relatedSkills: ['anti-generic-ui'],
      stages: ['discovery'],
      estimatedBytes: 2048,
    });
    expect(meta.version).toBe('1.0.0');
    expect(() => PortableSkillMetadataSchema.parse({ ...meta, version: 'v1' })).toThrow();
    expect(() =>
      SkillRoutingDecisionSchema.parse({
        taskIntent: 'hi',
        selectedSkillIds: ['non-existent-skill'],
        omittedSkillIds: [],
        rationales: {},
        warnings: [],
      }),
    ).toThrow();
    expect(() =>
      RenderedSkillArtifactSchema.parse({
        skillId: 'design-intelligence',
        agentId: 'opencode',
        targetRelativePath: '.opencode/skills/design-intelligence/SKILL.md',
        canonicalHash: hash,
        renderedHash: hash,
        nativeFrontmatterFormat: 'OPENCODE_YAML',
        content: 'too short',
      }),
    ).toThrow();

    const compat = AgentCompatibilityReportSchema.parse({
      reportId: 'ACR-123456ABCDEF',
      reportHash: hash,
      agentId: 'generic-mcp',
      agentVersion: '@modelcontextprotocol/sdk@1.5.0',
      checks: [],
      highestEvidenceLevel: 'LEVEL_4_MCP_PROTOCOL',
      nativeRuntimeComplete: false,
      overallStatus: 'RUNTIME_VERIFICATION_PENDING',
      generatedAt: now,
    });
    expect(compat.highestEvidenceLevel).toBe('LEVEL_4_MCP_PROTOCOL');
    expect(() => AgentCompatibilityReportSchema.parse({ ...compat, reportId: 'BAD-ID' })).toThrow();

    const caps = ModelCapabilitiesSchema.parse({
      providerId: 'mock',
      modelId: 'mock-1',
      textInput: 'VERIFIED',
      textOutput: 'VERIFIED',
      imageInput: 'UNSUPPORTED',
      toolCalling: 'VERIFIED',
      parallelToolCalling: 'UNSUPPORTED',
      structuredOutputMode: 'NATIVE_STRICT_SCHEMA',
      streaming: 'VERIFIED',
      reasoningConfig: 'UNSUPPORTED',
      supportsTemperature: 'VERIFIED',
      isLocal: true,
      evidenceSource: 'unit-test',
    });
    expect(caps.isLocal).toBe(true);
    expect(() =>
      LlmPricingSchema.parse({
        providerId: 'x',
        modelId: 'y',
        currency: 'EUR',
        pricingVersion: 'v1',
        source: 'test',
        effectiveDate: '2027-01-02',
        inputMicroUsdPer1M: 100,
        outputMicroUsdPer1M: 200,
      }),
    ).toThrow();
    expect(LlmTokenUsageSchema.parse({ status: 'UNAVAILABLE' }).status).toBe('UNAVAILABLE');
    expect(
      LlmCostEstimateSchema.parse({
        status: 'UNKNOWN_COST',
        currency: 'USD',
        note: 'No pricing configured.',
      }).status,
    ).toBe('UNKNOWN_COST');
    expect(() =>
      LlmToolCallSchema.parse({
        callId: 'c1',
        toolName: 'scan_project',
        argumentsJson: '{}',
        providerId: 'mock',
        requestId: 'r1',
        executionStatus: 'AUTO_EXECUTED',
      }),
    ).toThrow();
    expect(
      LlmStreamEventSchema.parse({
        type: 'text_delta',
        requestId: 'r1',
        index: 0,
        delta: 'hello',
      }).type,
    ).toBe('text_delta');
    expect(
      LlmResponseSchema.parse({
        requestId: 'r1',
        providerId: 'mock',
        modelId: 'm1',
        text: 'ok',
        toolCalls: [],
        finishReason: 'stop',
        usage: { status: 'UNAVAILABLE' },
        cost: { status: 'UNKNOWN_COST', currency: 'USD', note: 'Unknown pricing.' },
        attempts: 1,
        fallbackDecisions: [],
        liveVerified: false,
      }).liveVerified,
    ).toBe(false);

    const env = McpToolEnvelopeSchema.parse({
      toolName: 'analyze_requirements',
      outputContract: 'uiforge.contract.requirement-intelligence.v1',
      ok: true,
      readOnly: true,
      data: { ok: true },
      provenance: {
        engineVersion: '0.1.0',
        protocolRevision: '2024-11-05',
        agentNeutral: true,
      },
    });
    expect(env.provenance.agentNeutral).toBe(true);
    expect(() =>
      McpToolEnvelopeSchema.parse({
        ...env,
        provenance: { ...env.provenance, agentNeutral: false },
      }),
    ).toThrow();
  });

  it('instantiates and serializes UIForgeError with correct taxonomy', () => {
    const err = new UIForgeError({
      code: ErrorCode.ERR_SECURITY_PATH_TRAVERSAL,
      category: ErrorCategory.SECURITY,
      message: 'Access denied: path traverses outside root',
      fatal: true,
      remediationHint: 'Pass a relative path located within rootPath',
    });

    expect(err.name).toBe('UIForgeError');
    expect(err.code).toBe('ERR-SECURITY-PATH_TRAVERSAL');
    expect(err.category).toBe('SECURITY');
    expect(err.fatal).toBe(true);

    const json = err.toJSON();
    expect(json.code).toBe('ERR-SECURITY-PATH_TRAVERSAL');
    expect(json.remediationHint).toBe('Pass a relative path located within rootPath');
  });

  it('validates Phase 13 Contracts 63-71 positive round-trip and negative constraints', () => {
    const hashA = 'a'.repeat(64);
    const hashB = 'b'.repeat(64);

    // 63: FrameworkImplementationCapabilities
    const caps = FrameworkImplementationCapabilitiesSchema.parse({
      frameworkId: 'react-esbuild',
      displayName: 'React 19 + esbuild',
      versionConstraint: '^19.2.0',
      overallStatus: 'BROWSER_VERIFIED',
      detected: true,
      documented: true,
      planningSupported: true,
      sourceGenerationSupported: true,
      buildVerified: true,
      browserVerified: true,
      runtimeVerificationPending: false,
      supportedStyling: ['css-custom-properties'],
      supportedRouting: ['history-api-spa'],
      requiredTooling: ['esbuild'],
      limitations: ['Client-side SPA only in test fixture.'],
      evidenceRefs: ['packages/component-registry/package.json'],
    });
    expect(caps.browserVerified).toBe(true);
    expect(() =>
      FrameworkImplementationCapabilitiesSchema.parse({ ...caps, buildVerified: false }),
    ).toThrow();
    expect(() =>
      FrameworkImplementationCapabilitiesSchema.parse({
        ...caps,
        overallStatus: 'UNSUPPORTED',
      }),
    ).toThrow();

    // 64: SafeImplRelativePath & FileChangePlan
    expect(SafeImplRelativePathSchema.parse('src/components/Button.tsx')).toBe(
      'src/components/Button.tsx',
    );
    expect(() => SafeImplRelativePathSchema.parse('../escape.ts')).toThrow();
    expect(() => SafeImplRelativePathSchema.parse('C:/Windows/file.ts')).toThrow();
    expect(() => SafeImplRelativePathSchema.parse('src/CON.ts')).toThrow();
    expect(() => SafeImplRelativePathSchema.parse('src/file.ts:stream')).toThrow();

    const fcp = FileChangePlanSchema.parse({
      planId: 'FCP-123456',
      expectedBaseRevision: 'rev-1',
      authorizedWriteScope: ['src/App.tsx'],
      operations: [
        {
          operationId: 'FOP-111111',
          relativePath: 'src/App.tsx',
          operation: 'MODIFY',
          expectedBaseHash: hashA,
          proposedNewHash: hashB,
          changePurpose: 'Apply refined semantic token references.',
          relatedRequirementIds: ['REQ-01'],
          relatedComponentIds: ['CMP-01'],
          relatedRouteIds: ['RTE-000001'],
          expectedSideEffects: ['Scoped stylesheet update'],
          risk: 'LOW',
          dependsOnOperationIds: [],
          validationMethod: 'esbuild + typecheck',
          rollbackImplication: 'WAL backup restore',
        },
      ],
      summary: {
        createCount: 0,
        modifyCount: 1,
        renameCount: 0,
        deleteCount: 0,
        noChangeCount: 0,
        protectedTouches: 0,
      },
      integrityHash: hashA,
    });
    expect(fcp.summary.modifyCount).toBe(1);
    // Reject missing expectedBaseHash on MODIFY
    expect(() =>
      FileChangePlanSchema.parse({
        ...fcp,
        operations: [{ ...fcp.operations[0]!, expectedBaseHash: undefined }],
      }),
    ).toThrow();
    // Reject duplicate conflicting paths
    expect(() =>
      FileChangePlanSchema.parse({
        ...fcp,
        operations: [fcp.operations[0]!, { ...fcp.operations[0]!, operationId: 'FOP-222222' }],
        summary: { ...fcp.summary, modifyCount: 2 },
      }),
    ).toThrow();
    // Reject unapproved DELETE
    expect(() =>
      FileChangePlanSchema.parse({
        ...fcp,
        operations: [
          { ...fcp.operations[0]!, operation: 'DELETE', requiresExplicitApproval: false },
        ],
        summary: { ...fcp.summary, modifyCount: 0, deleteCount: 1 },
      }),
    ).toThrow();

    // 65: ComponentImplementationBinding
    const binding = ComponentImplementationBindingSchema.parse({
      bindingId: 'CIB-123456',
      componentId: 'CMP-BTN',
      role: 'action-button',
      action: 'REUSE_UNCHANGED',
      sourceKind: 'PROJECT_EXISTING',
      sourcePath: 'src/Button.tsx',
      licenseSpdx: 'MIT',
      attributionRequired: false,
      trustStatus: 'VERIFIED',
      apiCompatible: true,
      requiredProps: ['label'],
      variants: ['primary'],
      interactionStates: ['default', 'focus-visible'],
      tokenDependencies: ['--accent'],
      targetRouteIds: ['RTE-000001'],
      existingCallers: ['src/App.tsx'],
      breakingApiChange: false,
      rationale: 'Reuses existing button unchanged.',
      alternativesConsidered: ['Duplicate button rejected'],
      accessibilityNotes: ['Preserve aria-label support'],
      responsiveNotes: ['Minimum 44px height'],
      testRequirements: ['Verify click interaction'],
      regressionRisk: 'LOW',
      requiresApproval: false,
    });
    expect(binding.action).toBe('REUSE_UNCHANGED');

    // 66: ImplementationPlan (reject unknown fields via .strict())
    const implPlan = ImplementationPlanSchema.parse({
      planId: 'IPL-123456',
      planRevision: 1,
      planHash: hashA,
      engineVersion: '1.0.0',
      projectIdentity: 'demo',
      projectMode: 'GREENFIELD',
      status: 'PLAN_READY',
      expectedBaseRevision: 'rev-1',
      upstreamProvenance: {
        productSpecificationHash: hashA,
        productSpecificationRevision: 1,
        projectAnalysisStatus: 'NONE',
        phase05EvidenceRefs: [],
        agentNeutral: true,
      },
      existingArchitecture: {
        baselineKind: 'VERIFIED_NEW_PROJECT',
        framework: 'none',
        language: 'TypeScript',
        routingMechanism: 'history-api-spa',
        packageManager: 'pnpm',
        stylingArchitecture: 'css-custom-properties',
        designSystemArtifacts: [],
        componentOrganization: 'src/components',
        existingUiLibraries: [],
        stateManagement: 'react-local-state',
        dataFetching: 'synthetic-demo-local',
        businessLogicBoundaries: [],
        authDependencies: [],
        testingInfrastructure: ['vitest'],
        buildProcess: 'esbuild',
        environmentConstraints: [],
        projectInstructions: ['GEMINI.md'],
        accessibilityConventions: ['WCAG 2.2 AA'],
        existingRoutes: [],
        existingComponents: [],
        facts: [],
      },
      targetArchitecture: {
        frameworkId: 'react-esbuild',
        capabilities: caps,
        archetype: 'EDITORIAL_WEBSITE',
        visualDirectionId: 'editorial',
        densityMode: 'SPACIOUS',
        textDirection: 'ltr',
        themeMode: 'light',
        motionMode: 'STANDARD',
        contentVolume: 'MODERATE',
        routingStrategy: 'History API SPA routing',
        stylingStrategy: 'Semantic CSS custom properties',
        stateStrategy: 'Local state',
        preservationRequired: false,
        migrationProposed: false,
        rationale: 'Minimal runnable editorial architecture.',
      },
      requiredRoutes: [],
      componentsToCreate: [],
      componentsToReuse: [binding],
      componentsToModify: [],
      dependencies: [],
      designSystemMapping: [],
      interactionRequirements: [],
      responsiveRequirements: [],
      testingRequirements: [],
      fileChangePlan: fcp,
      decisionNotes: [],
      blockingIssues: [],
      warnings: [],
      pendingApprovals: [],
      integrityNote: 'SHA-256 planHash is tamper-evidence only.',
    });
    expect(implPlan.projectMode).toBe('GREENFIELD');
    expect(() => ImplementationPlanSchema.parse({ ...implPlan, unexpectedField: true })).toThrow();

    // 67: PatchSet (reject previewOnly=true + applied=true)
    const ps = ImplementationPatchSetSchema.parse({
      patchSetId: 'PST-123456',
      planId: 'IPL-123456',
      planHash: hashA,
      baseRevision: 'rev-1',
      patchHash: hashB,
      previewOnly: true,
      applied: false,
      entries: [],
      totalLinesAdded: 0,
      totalLinesRemoved: 0,
      integrityNote: 'Preview-only patch set note.',
    });
    expect(ps.previewOnly).toBe(true);
    expect(() => ImplementationPatchSetSchema.parse({ ...ps, applied: true })).toThrow();

    // 68 & 69: ChangeManifest & ExecutionResult
    const manifest = ImplementationChangeManifestSchema.parse({
      manifestId: 'CMN-123456',
      planId: 'IPL-123456',
      planHash: hashA,
      baseRevision: 'rev-1',
      appliedRevisionHash: hashB,
      observedAtIso: '2027-01-01T00:00:00.000Z',
      plannedCount: 0,
      appliedCount: 0,
      actualObservedCount: 0,
      changes: [],
      reconciliation: {
        matchedPlannedPaths: [],
        unplannedNewFiles: [],
        unexpectedModifications: [],
        missingPlannedChanges: [],
        unexpectedDeletions: [],
        protectedFileChanges: [],
        cleanReconciliation: true,
      },
      manifestHash: hashA,
    });
    const exec = ImplementationExecutionResultSchema.parse({
      executionId: 'IEX-123456',
      planId: 'IPL-123456',
      planHash: hashA,
      mode: 'GREENFIELD',
      executionMechanism: 'PREVIEW_ENGINE',
      lifecycleStatus: 'PREVIEW_ONLY',
      previewOnly: true,
      filesWritten: 0,
      rolledBack: false,
      rollbackErrors: [],
      patchSet: ps,
      manifest,
      generatedArtifactHashes: {},
      blockingErrors: [],
      warnings: [],
      limitations: ['Preview only'],
      pendingApprovals: [],
      executionNote: 'Preview execution recorded cleanly.',
    });
    expect(exec.lifecycleStatus).toBe('PREVIEW_ONLY');

    // 70: VerificationReport (wcagConformanceClaimed locked to false)
    const ver = ImplementationVerificationReportSchema.parse({
      reportId: 'IVR-123456',
      planId: 'IPL-123456',
      planHash: hashA,
      sourceRevisionHash: hashB,
      sourceManifestHashes: {},
      targetFramework: 'react-esbuild',
      buildConfigHash: hashA,
      lockfileStatus: 'UNCHANGED_VERIFIED',
      buildStatus: 'PASS',
      typecheckStatus: 'PASS',
      browserStatus: 'PASS',
      backendMode: 'SYNTHETIC_DEMO',
      routeChecks: [],
      screenshots: [],
      designSystemConsistency: {
        checked: true,
        errorCount: 0,
        warningCount: 0,
        hardcodedTokenOverrides: 0,
      },
      businessLogicPreserved: 'NOT_APPLICABLE',
      manualReviewStatus: 'MANUAL_REVIEW_PENDING',
      phase12NativeStatus: 'RUNTIME_VERIFICATION_PENDING',
      wcagConformanceClaimed: false,
      blockers: [],
      limitations: [],
      reportHash: hashA,
    });
    expect(ver.wcagConformanceClaimed).toBe(false);
    expect(() =>
      ImplementationVerificationReportSchema.parse({ ...ver, wcagConformanceClaimed: true }),
    ).toThrow();

    // 71: ReadinessReport (manualVerification cannot be PASS; blockers prevent VERIFIED_WITH_LIMITATIONS)
    const dims = [
      'planningCompleteness',
      'sourceArtifactCompleteness',
      'applicationBuildCorrectness',
      'runtimeInteractionCorrectness',
      'designSystemConsistency',
      'automatedAccessibilityResults',
      'manualVerification',
      'brownfieldPreservation',
      'changeManifestIntegrity',
      'releaseReadiness',
    ].map((dimension) => ({
      dimension,
      status: dimension === 'manualVerification' ? 'MANUAL_REVIEW_PENDING' : 'PASS',
      evidenceRefs: ['ev-1'],
      summary: 'Evidence recorded.',
      nonCompensable: dimension !== 'manualVerification',
    }));
    const rd = ImplementationReadinessReportSchema.parse({
      readinessId: 'IRD-123456',
      planId: 'IPL-123456',
      planHash: hashA,
      infrastructureVerdict: 'ACCEPTED_WITHIN_SCOPE',
      applicationVerdict: 'VERIFIED_WITH_LIMITATIONS',
      productionReleaseVerdict: 'PENDING_MANUAL_AND_BACKEND',
      dimensions: dims,
      nonCompensableBlockers: [],
      carriedForwardPending: {
        phase11ManualAccessibilityReview: 'MANUAL_REVIEW_PENDING',
        phase12NativeAgentWorkflows: 'RUNTIME_VERIFICATION_PENDING',
        liveLlmProviderVerification: 'PENDING_AUTHORIZED_CREDENTIALS',
      },
      limitations: [],
      reportHash: hashA,
    });
    expect(rd.dimensions.length).toBe(10);
    expect(() =>
      ImplementationReadinessReportSchema.parse({
        ...rd,
        dimensions: dims.map((d) =>
          d.dimension === 'manualVerification' ? { ...d, status: 'PASS' } : d,
        ),
      }),
    ).toThrow();
    expect(() =>
      ImplementationReadinessReportSchema.parse({
        ...rd,
        nonCompensableBlockers: ['Broken build'],
      }),
    ).toThrow();
  });
});
