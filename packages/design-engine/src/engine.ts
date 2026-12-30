import { randomUUID } from 'node:crypto';
import {
  DesignBriefSchema,
  ErrorCategory,
  ErrorCode,
  RequirementIntelligenceResultSchema,
  UIForgeError,
  type DesignBrief,
  type DesignContext,
  type DesignDecisionRecord,
  type DirectionSelectionResult,
  type ProductSpecification,
  type ProductSpecificationSnapshot,
  type ProjectAnalysisResult,
  type ReferenceInput,
  type ReferenceIntelligenceReport,
  type RequirementDecomposition,
  type RequirementIntelligenceContent,
  type RequirementIntelligenceResult,
  type SecurityFlag,
  type SpecificationValidationReport,
  type VisualDirectionCandidateSet,
} from '@uiforge/contracts';
import { sanitizeClarificationAnswers } from './clarifier.js';
import { decomposeRequirements } from './decomposer.js';
import { buildPriorityBuckets, extractAllDimensions } from './extractor.js';
import {
  DEFAULT_MAX_INPUT_CHARS,
  normalizeRequirementInput,
  sanitizeUntrustedText,
  scanProjectContextForInjection,
} from './normalizer.js';
import { reconcileRequirements } from './reconciler.js';
import { renderRequirementSpecification } from './reporter.js';
import {
  buildProductSpecification,
  createSpecificationSnapshot,
  renderProductSpecificationMarkdown,
  verifySnapshotIntegrity,
} from './spec-builder.js';
import {
  validateProductSpecification,
  type ValidateSpecificationOptions,
} from './spec-validator.js';
import { analyzeDesignContext, renderDesignContextMarkdown } from './design-context/index.js';
import type { AnalyzeDesignContextOptions } from './design-context/shared.js';
import {
  generateVisualDirectionCandidates,
  renderDirectionCandidatesMarkdown,
  type GenerateDirectionCandidatesOptions,
} from './direction-generation/index.js';
import {
  analyzeDesignReferences,
  type AnalyzeReferencesOptions,
} from './reference-intelligence/index.js';
import {
  evaluateAndSelectDirection,
  type EvaluateCandidatesOptions,
} from './direction-selection/index.js';
import {
  renderDesignDecisionMarkdown,
  selectDirectionAndRecordDecision,
  verifyDecisionRecordIntegrity,
  type SelectAndRecordDecisionOptions,
} from './decision-record/index.js';
import {
  StructuredRequirementInputSchema,
  type AnalyzeRequirementsOptions,
  type NormalizedRequirementContext,
  type StructuredRequirementInput,
} from './types.js';

const DETERMINISTIC_STAGES = [
  'input-normalization',
  'secret-redaction',
  'prompt-injection-neutralization',
  '11-dimension-extraction',
  'ambiguity-detection',
  'conflict-detection',
  'clarification-answer-processing',
  'clarification-generation',
  'missing-detail-classification',
  'brownfield-reconciliation',
  'readiness-evaluation',
  '8-level-requirement-decomposition',
  'contract-30-validation',
  'markdown-specification-generation',
];

/**
 * UIForge Requirement Intelligence Engine (@uiforge/design-engine).
 * Transforms unstructured, incomplete, or structured requirements (plus optional Phase 06
 * ProjectAnalysisResult context) into validated Contract 30 intelligence without requiring an LLM.
 */
export class RequirementIntelligenceEngine {
  public async analyze(
    options: AnalyzeRequirementsOptions,
  ): Promise<RequirementIntelligenceResult> {
    const startTime = performance.now();

    if (options.signal?.aborted) {
      throw new UIForgeError({
        code: ErrorCode.ERR_ORCHESTRATION_CANCELLED,
        category: ErrorCategory.ORCHESTRATION,
        message: 'Requirement intelligence analysis was cancelled before execution.',
      });
    }

    const maxChars = options.maxInputChars ?? DEFAULT_MAX_INPUT_CHARS;
    const deadlineMs = options.timeoutMs ? Date.now() + options.timeoutMs : undefined;

    // 1. Validate, sanitize, and normalize untrusted input, previousResult & clarification answers
    let ctx = normalizeRequirementInput(options.input, maxChars);
    const securityFlags: SecurityFlag[] = [...ctx.securityFlags];
    if (options.previousResult !== undefined) {
      const prevValidation = RequirementIntelligenceResultSchema.safeParse(options.previousResult);
      if (!prevValidation.success) {
        throw new UIForgeError({
          code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
          category: ErrorCategory.VALIDATION,
          message: 'Supplied previousResult failed Contract 30 schema validation.',
          fieldErrors: prevValidation.error.issues.map((issue) => ({
            path: issue.path.join('.') || 'previousResult',
            issue: issue.message,
          })),
        });
      }
    }
    const sanitizedAnswers = sanitizeClarificationAnswers(options.clarificationAnswers);
    securityFlags.push(...sanitizedAnswers.securityFlags);

    // 2. Inspect untrusted brownfield Phase 06 context for prompt injection / secrets
    if (options.projectAnalysis) {
      securityFlags.push(...scanProjectContextForInjection(options.projectAnalysis));
    }

    // 3. Optional provider-neutral agent interpreter adapter (ADR-003 / ADR-004)
    let adapterUsed = false;
    let adapterName: string | undefined;
    if (options.adapter) {
      if (deadlineMs && Date.now() > deadlineMs) {
        throw new UIForgeError({
          code: ErrorCode.ERR_ORCHESTRATION_CANCELLED,
          category: ErrorCategory.ORCHESTRATION,
          message: 'Requirement intelligence analysis exceeded timeout budget.',
        });
      }
      adapterName = options.adapter.name;
      try {
        const rawAgentOutput = await options.adapter.interpret(ctx.sanitizedText, {
          signal: options.signal,
        });
        const validated = StructuredRequirementInputSchema.safeParse(rawAgentOutput);
        if (!validated.success) {
          securityFlags.push({
            code: 'INVALID_EXTERNAL_OUTPUT_REJECTED',
            severity: 'HIGH',
            message: `Rejected malformed structured output from adapter '${adapterName}' (${validated.error.issues.length} validation issue(s)).`,
            source: 'AGENT_OUTPUT',
          });
        } else {
          const sanitizedAgent = sanitizeAgentStructuredOutput(validated.data);
          securityFlags.push(...sanitizedAgent.flags);
          ctx = mergeStructuredIntoContext(ctx, sanitizedAgent.cleaned);
          adapterUsed = true;
        }
      } catch (err) {
        securityFlags.push({
          code: 'INVALID_EXTERNAL_OUTPUT_REJECTED',
          severity: 'HIGH',
          message: `Adapter '${adapterName}' failed cleanly (${(err as Error).message}); continuing with deterministic processing.`,
          source: 'AGENT_OUTPUT',
        });
      }
    }

    if (options.signal?.aborted) {
      throw new UIForgeError({
        code: ErrorCode.ERR_ORCHESTRATION_CANCELLED,
        category: ErrorCategory.ORCHESTRATION,
        message: 'Requirement intelligence analysis was cancelled.',
      });
    }

    // 4. Deterministic 11-dimension extraction
    const dims = extractAllDimensions(ctx, options.projectAnalysis);

    const revision = options.previousResult
      ? options.previousResult.requirements.productIdentity.revision + 1
      : 1;

    // 5. Ambiguity, conflicts, clarification answers/decisions, incremental refinement & readiness
    const reconciled = reconcileRequirements(
      ctx,
      dims,
      options.projectAnalysis,
      options.previousResult,
      sanitizedAnswers.answers,
      revision,
    );

    const priorities = buildPriorityBuckets(dims);
    const brownfield = options.projectAnalysis?.analysis;
    const mode = brownfield ? 'BROWNFIELD' : 'GREENFIELD';

    const derivedName =
      options.projectName ||
      ctx.structured?.projectName ||
      brownfield?.projectIdentity.name ||
      deriveFallbackName(dims.productCategory.primary, dims.websiteType.primary);

    const limitations = [
      'Deterministic local analysis uses structured rules and domain lexicons; subtle nuance in open-ended prose may require human clarification or an optional provider-neutral adapter.',
      'Hinglish support covers a narrow verified phrase subset, not general multilingual comprehension.',
      'Recommended pages, proposed KPIs, and assumptions are never promoted into approved requirements automatically.',
    ];
    if (brownfield?.status === 'PARTIAL') {
      limitations.push(
        `Phase 06 brownfield analysis was PARTIAL (limits: ${brownfield.coverage.limitsHit.join(', ') || 'unspecified'}).`,
      );
    }

    const durationMs = Math.round(performance.now() - startTime);

    const baseRequirements: RequirementIntelligenceContent = {
      productIdentity: {
        name: derivedName,
        summary:
          ctx.sanitizedText.slice(0, 400) || 'Empty after neutralizing untrusted directives.',
        mode,
        inputFormat: ctx.inputFormat,
        detectedLanguageHint: ctx.detectedLanguageHint,
        revision,
        hasUnresolvedIdentity:
          !options.projectName && !ctx.structured?.projectName && !brownfield?.projectIdentity.name,
      },
      ...dims,
      priorities,
      assumptions: reconciled.assumptions,
      ambiguities: reconciled.ambiguities,
      conflicts: reconciled.conflicts,
      clarificationQuestions: reconciled.clarificationQuestions,
      missingDetails: reconciled.missingDetails,
      decisions: reconciled.decisions,
      traceability: reconciled.traceability,
      acceptanceCriteria: reconciled.acceptanceCriteria,
      readiness: reconciled.readiness,
      securityFlags,
      processingBoundaries: {
        deterministicStages: DETERMINISTIC_STAGES,
        agentAssistedAdapterUsed: adapterUsed,
        adapterName,
        limitations,
      },
      brownfieldContext: brownfield ? buildBrownfieldSummary(options.projectAnalysis!) : undefined,
    };

    // 6. Phase 07.3 8-level requirement decomposition & traceability chains
    baseRequirements.decomposition = decomposeRequirements(
      baseRequirements,
      options.projectAnalysis,
    );

    const result: RequirementIntelligenceResult = {
      $schema: 'https://schemas.uiforge.dev/v1/requirement-intelligence.json',
      execution: {
        analysisId: randomUUID(),
        timestamp: new Date().toISOString(),
        durationMs,
        engineVersion: '0.1.0',
      },
      requirements: baseRequirements,
    };

    return RequirementIntelligenceResultSchema.parse(result);
  }

  /**
   * Generates a Phase 07.3 8-level requirement decomposition for an existing Contract 30 result.
   */
  public decompose(
    result: RequirementIntelligenceResult,
    projectAnalysis?: ProjectAnalysisResult,
  ): RequirementDecomposition {
    return decomposeRequirements(result.requirements, projectAnalysis);
  }

  /**
   * Generates a human-readable Markdown specification matching the JSON output.
   */
  public generateSpecification(result: RequirementIntelligenceResult): string {
    return renderRequirementSpecification(result);
  }

  /**
   * Builds, validates, and snapshots a canonical Contract 31 ProductSpecification
   * (Phase 07.4 Structured Output & Phase 07.5 Specification Validation).
   */
  public buildProductSpecification(
    result: RequirementIntelligenceResult,
    options?: {
      originalUserIntent?: string;
      previousSnapshot?: ProductSpecificationSnapshot;
    },
  ): {
    specification: ProductSpecification;
    validation: SpecificationValidationReport;
    snapshot: ProductSpecificationSnapshot;
    markdown: string;
  } {
    const specification = buildProductSpecification(result, {
      originalUserIntent: options?.originalUserIntent,
    });
    const validation = validateProductSpecification(specification, {
      decomposition: result.requirements.decomposition,
    });
    const snapshot = createSpecificationSnapshot(
      specification,
      validation,
      result.execution.analysisId,
      options?.previousSnapshot,
    );
    const markdown = renderProductSpecificationMarkdown(specification, validation, snapshot);
    return { specification, validation, snapshot, markdown };
  }

  /**
   * Validates any candidate ProductSpecification payload across all six Phase 07.5 checks.
   */
  public validateProductSpecification(
    rawSpec: unknown,
    options?: ValidateSpecificationOptions,
  ): SpecificationValidationReport {
    return validateProductSpecification(rawSpec, options);
  }

  /**
   * Verifies SHA-256 content hash and schema integrity of an immutable snapshot.
   */
  public verifySpecificationSnapshot(snapshot: unknown): { valid: boolean; reason?: string } {
    return verifySnapshotIntegrity(snapshot);
  }

  /**
   * Evaluates all nine Phase 08.2 Design Context Intelligence dimensions against a validated
   * Contract 31 ProductSpecification and optional Phase 06 ProjectAnalysisResult.
   */
  public analyzeDesignContext(
    spec: ProductSpecification,
    options?: AnalyzeDesignContextOptions,
  ): DesignContext {
    return analyzeDesignContext(spec, options);
  }

  /**
   * Renders a readable Markdown summary matching a validated Contract 33 DesignContext.
   */
  public renderDesignContextMarkdown(context: DesignContext): string {
    return renderDesignContextMarkdown(context);
  }

  /**
   * Generates unranked, structurally differentiated Phase 08.3 visual direction candidates
   * across all nine mandatory strategy dimensions (Contract 34).
   */
  public generateVisualDirectionCandidates(
    spec: ProductSpecification,
    options?: GenerateDirectionCandidatesOptions,
  ): VisualDirectionCandidateSet {
    return generateVisualDirectionCandidates(spec, options);
  }

  /**
   * Renders a readable Markdown summary matching a validated Contract 34 candidate set.
   */
  public renderDirectionCandidatesMarkdown(set: VisualDirectionCandidateSet): string {
    return renderDirectionCandidatesMarkdown(set);
  }

  /**
   * Analyzes untrusted design references across all five Phase 08.5 source types (Contract 35).
   */
  public async analyzeDesignReferences(
    inputs: ReadonlyArray<ReferenceInput>,
    options?: AnalyzeReferencesOptions,
  ): Promise<ReferenceIntelligenceReport> {
    return analyzeDesignReferences(inputs, options);
  }

  /**
   * Evaluates candidates across all 8 Phase 08.4 criteria with non-compensable hard constraints (Contract 36).
   */
  public evaluateAndSelectDirection(
    candidateSet: VisualDirectionCandidateSet,
    context: DesignContext,
    options?: EvaluateCandidatesOptions,
  ): DirectionSelectionResult {
    return evaluateAndSelectDirection(candidateSet, context, options);
  }

  /**
   * Executes the full Phase 08.2 -> 08.3 -> 08.5 -> 08.4 -> 08.6 workflow and produces an
   * immutable, SHA-256 tamper-evident Contract 37 DesignDecisionRecord.
   */
  public async selectDirectionAndRecordDecision(
    spec: ProductSpecification,
    options?: SelectAndRecordDecisionOptions,
  ): Promise<{
    context: DesignContext;
    candidateSet: VisualDirectionCandidateSet;
    referenceReport?: ReferenceIntelligenceReport;
    decision: DesignDecisionRecord;
  }> {
    return selectDirectionAndRecordDecision(spec, options);
  }

  /**
   * Verifies SHA-256 integrity and Contract 37 schema validity of a DesignDecisionRecord.
   */
  public verifyDecisionRecordIntegrity(record: unknown): { valid: boolean; reason?: string } {
    return verifyDecisionRecordIntegrity(record);
  }

  /**
   * Renders a readable Markdown summary matching a validated Contract 37 DesignDecisionRecord.
   */
  public renderDesignDecisionMarkdown(record: DesignDecisionRecord): string {
    return renderDesignDecisionMarkdown(record);
  }

  /**
   * Maps Requirement Intelligence into a valid backwards-compatible Contract 11 DesignBrief.
   */
  public toDesignBrief(
    result: RequirementIntelligenceResult,
    projectId: string = randomUUID(),
  ): DesignBrief {
    const { requirements: r } = result;
    const modeMap: Record<
      typeof r.visualPreferences.themeMode,
      DesignBrief['colorPreferences']['mode']
    > = {
      LIGHT: 'LIGHT',
      DARK: 'DARK',
      SYSTEM: 'SYSTEM',
      DUAL: 'DUAL',
      UNRESOLVED: 'LIGHT',
    };

    const brief: DesignBrief = {
      briefId: randomUUID(),
      projectId,
      title: r.productIdentity.name,
      description: r.productIdentity.summary,
      targetAudience: r.targetAudience.primaryUsers.map((u) => u.value).join(', ') || undefined,
      brandValues: r.brandPersonality.attributes.map((b) => b.attribute),
      aestheticKeywords: r.visualPreferences.items
        .filter((v) => v.origin === 'USER_PREFERENCE')
        .map((v) => v.dimension),
      colorPreferences: {
        mode: modeMap[r.visualPreferences.themeMode],
        contrastTarget: 'WCAG_AA',
      },
      createdAt: result.execution.timestamp,
    };

    return DesignBriefSchema.parse(brief);
  }
}

function buildBrownfieldSummary(projectAnalysis: ProjectAnalysisResult) {
  const b = projectAnalysis.analysis;
  return {
    projectName: b.projectIdentity.name,
    framework: b.projectIdentity.framework.name,
    router: b.projectIdentity.framework.router,
    language: b.projectIdentity.language.primary,
    stylingEngine: b.architecture.styling.primaryEngine,
    tailwindVersion: b.architecture.styling.tailwindVersion,
    existingRoutesCount: b.architecture.routes.length,
    existingComponentsCount: b.architecture.components.length,
    analysisStatus: b.status,
    monorepoApp: b.projectIdentity.monorepoApp,
    incompleteEvidenceWarning:
      b.status === 'PARTIAL'
        ? `Incomplete codebase evidence: Phase 06 limits hit (${b.coverage.limitsHit.join(', ') || 'unspecified'}).`
        : undefined,
  };
}

function deriveFallbackName(category: string, websiteType: string): string {
  if (category !== 'unknown') return `Unnamed ${category} project`;
  if (websiteType !== 'unknown') return `Unnamed ${websiteType} project`;
  return 'Unnamed frontend project';
}

function sanitizeAgentStructuredOutput(raw: StructuredRequirementInput): {
  cleaned: StructuredRequirementInput;
  flags: SecurityFlag[];
} {
  const flags: SecurityFlag[] = [];
  const cleanStr = (s: string): string => {
    const res = sanitizeUntrustedText(s, 'AGENT_OUTPUT');
    flags.push(...res.flags);
    return res.sanitized;
  };
  const cleanArr = (arr?: string[]): string[] | undefined =>
    arr?.map(cleanStr).filter((s) => s.length > 0);

  return {
    cleaned: {
      ...raw,
      projectName: raw.projectName ? cleanStr(raw.projectName) : undefined,
      summary: raw.summary ? cleanStr(raw.summary) : undefined,
      rawText: raw.rawText ? cleanStr(raw.rawText) : undefined,
      targetAudience: cleanArr(raw.targetAudience),
      businessGoals: cleanArr(raw.businessGoals),
      requiredPages: cleanArr(raw.requiredPages),
      excludedPages: cleanArr(raw.excludedPages),
      brandPersonality: cleanArr(raw.brandPersonality),
      contentRequirements: cleanArr(raw.contentRequirements),
      providedAssets: cleanArr(raw.providedAssets),
      visualPreferences: cleanArr(raw.visualPreferences),
      dislikedStyles: cleanArr(raw.dislikedStyles),
      constraints: cleanArr(raw.constraints),
      requiredTechnologies: cleanArr(raw.requiredTechnologies),
      prohibitedTechnologies: cleanArr(raw.prohibitedTechnologies),
    },
    flags,
  };
}

function mergeStructuredIntoContext(
  ctx: NormalizedRequirementContext,
  agentData: StructuredRequirementInput,
): NormalizedRequirementContext {
  const existing = ctx.structured ?? {};
  return {
    ...ctx,
    structured: {
      ...agentData,
      ...existing,
      targetAudience: existing.targetAudience ?? agentData.targetAudience,
      businessGoals: existing.businessGoals ?? agentData.businessGoals,
      requiredPages: existing.requiredPages ?? agentData.requiredPages,
      excludedPages: existing.excludedPages ?? agentData.excludedPages,
      functionalRequirements: existing.functionalRequirements ?? agentData.functionalRequirements,
      brandPersonality: existing.brandPersonality ?? agentData.brandPersonality,
      contentRequirements: existing.contentRequirements ?? agentData.contentRequirements,
      providedAssets: existing.providedAssets ?? agentData.providedAssets,
      visualPreferences: existing.visualPreferences ?? agentData.visualPreferences,
      dislikedStyles: existing.dislikedStyles ?? agentData.dislikedStyles,
      constraints: existing.constraints ?? agentData.constraints,
      requiredTechnologies: existing.requiredTechnologies ?? agentData.requiredTechnologies,
      prohibitedTechnologies: existing.prohibitedTechnologies ?? agentData.prohibitedTechnologies,
    },
  };
}
