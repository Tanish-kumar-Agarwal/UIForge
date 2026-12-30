import { createHash } from 'node:crypto';
import {
  DesignContextSchema,
  DesignDecisionRecordSchema,
  ErrorCategory,
  ErrorCode,
  ProductSpecificationSchema,
  ProjectAnalysisResultSchema,
  ReferenceIntelligenceReportSchema,
  UIForgeError,
  VisualDirectionCandidateSetSchema,
  type DesignContext,
  type DesignDecisionRecord,
  type ProductSpecification,
  type ProjectAnalysisResult,
  type ReferenceInput,
  type ReferenceIntelligenceReport,
  type RejectedAlternativeRecord,
  type SelectionWeights,
  type VisualDirectionCandidateSet,
} from '@uiforge/contracts';
import { analyzeDesignContext } from '../design-context/synthesizer.js';
import { dedupeStrings, deepFreeze } from '../design-context/shared.js';
import { generateVisualDirectionCandidates } from '../direction-generation/generator.js';
import { evaluateAndSelectDirection } from '../direction-selection/evaluator.js';
import { analyzeDesignReferences } from '../reference-intelligence/analyzer.js';
import type { ReferenceAnalyzerAdapters } from '../reference-intelligence/extractors.js';
import type { VisualDirectionRegistry } from '../visual-directions/registry.js';

export interface SelectAndRecordDecisionOptions {
  projectAnalysis?: ProjectAnalysisResult;
  designContext?: DesignContext;
  candidateSet?: VisualDirectionCandidateSet;
  references?: ReadonlyArray<ReferenceInput>;
  referenceReport?: ReferenceIntelligenceReport;
  referenceAdapters?: ReferenceAnalyzerAdapters;
  registry?: VisualDirectionRegistry;
  weightOverrides?: Partial<SelectionWeights>;
  targetCandidateCount?: number;
  allowHybrids?: boolean;
  tieThreshold?: number;
  engineVersion?: string;
}

function canonicalStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalStringify(item)).join(',')}]`;
  }
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => a.localeCompare(b));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalStringify(v)}`).join(',')}}`;
}

function sha256(value: unknown): string {
  return createHash('sha256').update(canonicalStringify(value)).digest('hex');
}

function computeDecisionRecordHash(
  record: Omit<DesignDecisionRecord, 'decisionId' | 'decisionHash'>,
): string {
  return sha256(record);
}

/**
 * Verifies SHA-256 tamper-evidence and Contract 37 schema validity of a DesignDecisionRecord.
 */
export function verifyDecisionRecordIntegrity(raw: unknown): { valid: boolean; reason?: string } {
  const parsed = DesignDecisionRecordSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      valid: false,
      reason: `Schema validation failed: ${parsed.error.issues[0]?.message ?? 'invalid structure'}`,
    };
  }
  const { decisionId, decisionHash, ...body } = parsed.data;
  const recomputedHash = computeDecisionRecordHash(body);
  if (recomputedHash !== decisionHash) {
    return {
      valid: false,
      reason: 'Decision record content hash mismatch (payload was modified after creation).',
    };
  }
  const expectedId = `DDR-${recomputedHash.slice(0, 12).toUpperCase()}`;
  if (expectedId !== decisionId) {
    return {
      valid: false,
      reason: 'Decision ID does not match computed SHA-256 hash prefix.',
    };
  }
  return { valid: true };
}

/**
 * Executes the complete integrated Phase 08.2 -> 08.3 -> 08.5 -> 08.4 -> 08.6 workflow:
 * ProductSpecification -> DesignContext -> Candidate Generation -> Reference Analysis ->
 * Constraint Evaluation -> Scoring -> Direction Selection -> Immutable DesignDecisionRecord.
 */
export async function selectDirectionAndRecordDecision(
  rawSpec: ProductSpecification,
  options: SelectAndRecordDecisionOptions = {},
): Promise<{
  context: DesignContext;
  candidateSet: VisualDirectionCandidateSet;
  referenceReport?: ReferenceIntelligenceReport;
  decision: DesignDecisionRecord;
}> {
  const engineVersion = options.engineVersion ?? '0.1.0';

  const specCheck = ProductSpecificationSchema.safeParse(rawSpec);
  if (!specCheck.success) {
    throw new UIForgeError({
      code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
      category: ErrorCategory.VALIDATION,
      message: 'Supplied ProductSpecification failed Contract 31 schema validation.',
      fieldErrors: specCheck.error.issues.map((i) => ({
        path: i.path.join('.') || 'specification',
        issue: i.message,
      })),
    });
  }
  const spec = specCheck.data;

  let projectAnalysis: ProjectAnalysisResult | undefined;
  if (options.projectAnalysis !== undefined) {
    const paCheck = ProjectAnalysisResultSchema.safeParse(options.projectAnalysis);
    if (!paCheck.success) {
      throw new UIForgeError({
        code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
        category: ErrorCategory.VALIDATION,
        message: 'Supplied ProjectAnalysisResult failed Contract 29 schema validation.',
        fieldErrors: paCheck.error.issues.map((i) => ({
          path: i.path.join('.') || 'projectAnalysis',
          issue: i.message,
        })),
      });
    }
    projectAnalysis = paCheck.data;
  }

  // Deterministic context recomputation & tamper rejection
  const expectedContext = analyzeDesignContext(spec, { projectAnalysis, engineVersion });
  if (options.designContext !== undefined) {
    const ctxCheck = DesignContextSchema.safeParse(options.designContext);
    if (
      !ctxCheck.success ||
      canonicalStringify(ctxCheck.data) !== canonicalStringify(expectedContext)
    ) {
      throw new UIForgeError({
        code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
        category: ErrorCategory.VALIDATION,
        message:
          'Supplied DesignContext failed validation or diverges from live recomputed context (stale or tampered).',
      });
    }
  }
  const context = expectedContext;

  // Deterministic candidate generation & tamper rejection
  const expectedCandidateSet = generateVisualDirectionCandidates(spec, {
    projectAnalysis,
    designContext: context,
    registry: options.registry,
    targetCandidateCount: options.targetCandidateCount,
    allowHybrids: options.allowHybrids,
    engineVersion,
  });
  if (options.candidateSet !== undefined) {
    const csCheck = VisualDirectionCandidateSetSchema.safeParse(options.candidateSet);
    if (
      !csCheck.success ||
      canonicalStringify(csCheck.data) !== canonicalStringify(expectedCandidateSet)
    ) {
      throw new UIForgeError({
        code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
        category: ErrorCategory.VALIDATION,
        message:
          'Supplied VisualDirectionCandidateSet failed validation or diverges from live generated candidates (stale or tampered).',
      });
    }
  }
  const candidateSet = expectedCandidateSet;

  // Reference analysis (optional) & tamper validation
  let referenceReport: ReferenceIntelligenceReport | undefined;
  let referenceReportUnverified = false;
  if (options.references !== undefined) {
    const expectedRefReport = await analyzeDesignReferences(options.references, {
      adapters: options.referenceAdapters,
      engineVersion,
    });
    if (options.referenceReport !== undefined) {
      const rrCheck = ReferenceIntelligenceReportSchema.safeParse(options.referenceReport);
      if (
        !rrCheck.success ||
        canonicalStringify(rrCheck.data) !== canonicalStringify(expectedRefReport)
      ) {
        throw new UIForgeError({
          code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
          category: ErrorCategory.VALIDATION,
          message: 'Supplied ReferenceIntelligenceReport diverges from analyzed reference inputs.',
        });
      }
    }
    referenceReport = expectedRefReport;
  } else if (options.referenceReport !== undefined) {
    const rrCheck = ReferenceIntelligenceReportSchema.safeParse(options.referenceReport);
    if (!rrCheck.success) {
      throw new UIForgeError({
        code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
        category: ErrorCategory.VALIDATION,
        message: 'Supplied ReferenceIntelligenceReport failed Contract 35 schema validation.',
      });
    }
    referenceReport = deepFreeze(rrCheck.data);
    referenceReportUnverified = true;
  }

  // Phase 08.4 evaluation & selection
  const evaluation = evaluateAndSelectDirection(candidateSet, context, {
    referenceReport,
    weightOverrides: options.weightOverrides,
    tieThreshold: options.tieThreshold,
    engineVersion,
  });

  const selectedCandidate = evaluation.selectedCandidateId
    ? candidateSet.candidates.find((c) => c.candidateId === evaluation.selectedCandidateId)
    : undefined;
  const selectedEval = evaluation.selectedCandidateId
    ? evaluation.evaluations.find((e) => e.candidateId === evaluation.selectedCandidateId)
    : undefined;
  const runnerUpEval = evaluation.evaluations.find(
    (e) => e.eligible && e.candidateId !== evaluation.selectedCandidateId,
  );

  // Evidence-backed selection rationale (zero generic post-hoc boilerplate!)
  const selectionRationale: string[] = [];
  if (selectedCandidate && selectedEval) {
    selectionRationale.push(
      `Selected ${selectedCandidate.candidateId} ('${selectedCandidate.title}') with weighted heuristic score ${selectedEval.totalWeightedScore.toFixed(4)}/10 (outcome: ${evaluation.outcome}).`,
    );
    const sortedContributions = [...selectedEval.criterionScores].sort(
      (a, b) => b.weightedContribution - a.weightedContribution,
    );
    for (const c of sortedContributions.slice(0, 3)) {
      const ru = runnerUpEval?.criterionScores.find((x) => x.criterion === c.criterion);
      const deltaNote = ru
        ? ` vs runner-up ${runnerUpEval!.candidateId} (${ru.score.toFixed(2)}/10, delta ${c.score - ru.score >= 0 ? '+' : ''}${(c.score - ru.score).toFixed(2)})`
        : '';
      selectionRationale.push(
        `${c.criterion}: ${c.score.toFixed(2)}/10 × weight ${c.weight.toFixed(4)} = ${c.weightedContribution.toFixed(4)}${deltaNote} — ${c.rubricRationale}`,
      );
    }
    selectionRationale.push(`Tie resolution: ${evaluation.tieAnalysis.resolution}`);
  } else {
    selectionRationale.push(
      `No direction selected (${evaluation.outcome}): ${evaluation.abstentionReason ?? 'see evaluation details'}.`,
    );
  }

  // Record EVERY rejected or deferred candidate + upstream excluded/deferred direction
  const rejectedOrDeferredAlternatives: RejectedAlternativeRecord[] = [];
  for (const ev of evaluation.evaluations) {
    if (ev.candidateId === evaluation.selectedCandidateId) continue;
    if (!ev.eligible) {
      rejectedOrDeferredAlternatives.push({
        identifier: ev.candidateId,
        title: ev.title,
        disposition: 'HARD_CONSTRAINT_FAILURE',
        totalWeightedScore: ev.totalWeightedScore,
        rationale: `Rejected due to non-compensable hard constraint failure(s): ${ev.failedHardConstraints.join(' | ')}`,
        evidenceRefs: ev.hardConstraints.filter((h) => !h.passed).map((h) => h.constraintId),
      });
    } else if (!selectedEval) {
      rejectedOrDeferredAlternatives.push({
        identifier: ev.candidateId,
        title: ev.title,
        disposition: 'TIE_ABSTAINED',
        totalWeightedScore: ev.totalWeightedScore,
        rationale: `Not selected because decision abstained (${evaluation.outcome}); retained as candidate pending approval/clarification.`,
        evidenceRefs: ev.criterionScores.slice(0, 2).flatMap((c) => c.evidenceRefs),
      });
    } else {
      const delta = Number((ev.totalWeightedScore - selectedEval.totalWeightedScore).toFixed(4));
      rejectedOrDeferredAlternatives.push({
        identifier: ev.candidateId,
        title: ev.title,
        disposition: 'LOWER_WEIGHTED_SCORE',
        totalWeightedScore: ev.totalWeightedScore,
        scoreDeltaFromSelected: delta,
        rationale: `Ranked below ${selectedEval.candidateId} (${ev.totalWeightedScore.toFixed(4)} vs ${selectedEval.totalWeightedScore.toFixed(4)}, delta ${delta.toFixed(4)}/10).`,
        evidenceRefs: ev.criterionScores.slice(0, 2).flatMap((c) => c.evidenceRefs),
      });
    }
  }
  for (const ex of candidateSet.excludedOrDeferredDirections) {
    rejectedOrDeferredAlternatives.push({
      identifier: ex.directionId,
      title: ex.name,
      disposition: ex.fit === 'UNSUITABLE' ? 'EXCLUDED_UPSTREAM' : 'DEFERRED_ALTERNATIVE',
      rationale: ex.reason,
      evidenceRefs: [ex.directionId],
    });
  }

  const unverifiedMandatoryRules = selectedEval
    ? selectedEval.hardConstraints
        .filter((h) => h.verificationStatus === 'UNVERIFIED')
        .map((h) => `[${h.constraintId}] ${h.evidence}`)
    : [];

  const requiredApprovals = dedupeStrings([
    ...(evaluation.outcome === 'NO_SELECTION_TIE_REQUIRES_APPROVAL'
      ? ['User decision required to break close tie among eligible directions.']
      : []),
    ...(unverifiedMandatoryRules.length > 0
      ? [
          `Verify ${unverifiedMandatoryRules.length} UNVERIFIED mandatory constraint(s) manually or during token/browser validation before implementation approval.`,
        ]
      : []),
    ...(evaluation.outcome === 'SELECTED_WITH_CONDITIONS'
      ? [
          evaluation.tieAnalysis.isTie || !evaluation.sensitivityAnalysis.stableTopCandidate
            ? 'Review close score margin / weight-sensitivity flip triggers and confirm selected direction before compiling DTCG design tokens.'
            : 'Confirm conditional selection assumptions before compiling DTCG design tokens.',
        ]
      : []),
    ...(referenceReportUnverified
      ? [
          'Pre-computed referenceReport was supplied without raw references; confirm provenance before treating its rules as authoritative.',
        ]
      : []),
    ...(context.dimensions.existingVisualIdentity.preservationRequired
      ? [
          'Explicit approval required before modifying existing brownfield tokens, primary fonts, or theme modes.',
        ]
      : []),
    ...(referenceReport?.conflicts.length
      ? ['Resolve conflicting design reference cues before applying optional inspiration.']
      : []),
    ...(selectedCandidate?.brownfieldPreservationMode === 'EXPLICIT_REDESIGN'
      ? ['Confirm redesign scope covers intended routes without breaking shared layouts.']
      : []),
  ]);

  const unresolvedQuestions = dedupeStrings([
    ...context.preservedConstraints.unresolvedItems,
    ...candidateSet.insufficientInformation,
  ]);

  const risksAndTradeOffs = dedupeStrings([
    ...(selectedCandidate ? selectedCandidate.strategies.risksAndTradeOffs.usabilityRisks : []),
    ...(selectedCandidate ? selectedCandidate.strategies.risksAndTradeOffs.brandConflicts : []),
    ...evaluation.sensitivityAnalysis.notes,
    ...(referenceReport?.conflicts.map((c) => `[${c.id}] ${c.summary}`) ?? []),
  ]);

  const body: Omit<DesignDecisionRecord, 'decisionId' | 'decisionHash'> = {
    $schema: 'https://schemas.uiforge.dev/v1/design-decision-record.json',
    recordVersion: '1.0.0',
    engineVersion,
    productName: spec.productContext.name,
    mode: spec.productContext.mode,
    engagementMode: spec.productContext.engagementMode,
    outcome: evaluation.outcome,
    selectedCandidateId: selectedCandidate?.candidateId,
    selectedTitle: selectedCandidate?.title,
    selectedDirectionIds: selectedCandidate
      ? [...selectedCandidate.traceability.phase08DirectionIds]
      : [],
    provenance: {
      specificationRevision: spec.revision,
      specificationHash: sha256(spec),
      contextHash: sha256(context),
      candidateSetHash: sha256(candidateSet),
      referenceReportHash: referenceReport ? sha256(referenceReport) : undefined,
    },
    evaluation,
    selectionRationale,
    rejectedOrDeferredAlternatives,
    referenceInfluence: {
      appliedMandatoryBrandRules: referenceReport ? [...referenceReport.mandatoryBrandRules] : [],
      optionalInspirationsConsidered: referenceReport
        ? [...referenceReport.optionalInspirationGuidance]
        : [],
      conflictingReferenceSignals: referenceReport
        ? referenceReport.conflicts.map((c) => `[${c.id}] ${c.summary}`)
        : [],
      originalityGuardrail:
        referenceReport?.originalityGuardrail ??
        'No external design references supplied; direction relies strictly on canonical Phase 08.1 profiles and project context.',
    },
    constraintsAndAssumptions: {
      hardConstraints: [
        'WCAG 2.2 AA normative floor (SC 1.4.3, 1.4.11, 2.5.8, 2.4.7, 2.1.1, 4.1.2).',
        'Non-compensable user exclusions, mandatory brand guidelines, and brownfield preservation rules.',
      ],
      preservedExclusions: [...context.preservedConstraints.explicitExclusions],
      assumptions: spec.openQuestions.assumptions.map((a) => `[${a.id}] ${a.statement}`),
      brownfieldPreservationRequired:
        context.dimensions.existingVisualIdentity.preservationRequired,
      ...(unverifiedMandatoryRules.length > 0 ? { unverifiedMandatoryRules } : {}),
    },
    confidence: selectedEval?.overallConfidence ?? 'LOW',
    risksAndTradeOffs,
    requiredApprovals,
    unresolvedQuestions,
    limitations: dedupeStrings([
      evaluation.heuristicDisclaimer,
      ...candidateSet.limitations,
      ...(referenceReport?.limitations ?? []),
      ...(referenceReportUnverified
        ? [
            'Pre-computed referenceReport was schema-validated only and could not be recomputed without raw reference inputs (unverified provenance).',
          ]
        : []),
      'SHA-256 decisionHash provides deterministic tamper detection for accidental or casual edits ONLY — it is NOT cryptographic authentication or a digital signature.',
      'Decision records guide downstream design-system generation; they do not verify runtime accessibility, usability, or visual polish.',
    ]),
  };

  const decisionHash = computeDecisionRecordHash(body);
  const decision = deepFreeze(
    DesignDecisionRecordSchema.parse({
      decisionId: `DDR-${decisionHash.slice(0, 12).toUpperCase()}`,
      decisionHash,
      ...body,
    }),
  );

  return { context, candidateSet, referenceReport, decision };
}

/**
 * Renders a concise, auditable Markdown view matching a validated Contract 37 DesignDecisionRecord.
 */
export function renderDesignDecisionMarkdown(record: DesignDecisionRecord): string {
  const evs = record.evaluation.evaluations;
  const criterionOrder = [
    'brandFit',
    'audienceFit',
    'readability',
    'contentFit',
    'usability',
    'distinctiveness',
    'technicalFeasibility',
    'accessibility',
  ] as const;

  const lines: string[] = [
    `# Design Decision Record: ${record.decisionId}`,
    '',
    `- **Product:** ${record.productName} (${record.mode} / ${record.engagementMode})`,
    `- **Outcome:** ${record.outcome}`,
    `- **Selected:** ${record.selectedCandidateId ? `${record.selectedCandidateId} — ${record.selectedTitle}` : 'None (Abstained)'}`,
    `- **Confidence:** ${record.confidence}`,
    `- **SHA-256 Hash:** \`${record.decisionHash}\``,
    '',
    `> ${record.evaluation.heuristicDisclaimer}`,
    '',
    '## Selection Rationale',
    ...record.selectionRationale.map((r) => `- ${r}`),
    '',
  ];

  // Full 8-criterion evaluation matrix table
  if (evs.length > 0) {
    const header = `| Criterion | Weight | ${evs.map((e) => `${e.candidateId} (score / contrib / conf)`).join(' | ')} |`;
    const sep = `| :--- | ---: | ${evs.map(() => ':---').join(' | ')} |`;
    lines.push('## Eight-Criterion Evaluation Matrix', '', header, sep);
    for (const cKey of criterionOrder) {
      const w = record.evaluation.weights[cKey].toFixed(4);
      const cells = evs.map((e) => {
        const cs = e.criterionScores.find((x) => x.criterion === cKey);
        return cs
          ? `${cs.score.toFixed(2)} / ${cs.weightedContribution.toFixed(4)} (${cs.confidence})`
          : 'n/a';
      });
      lines.push(`| \`${cKey}\` | ${w} | ${cells.join(' | ')} |`);
    }
    const totals = evs.map(
      (e) =>
        `**${e.totalWeightedScore.toFixed(4)}** (${e.eligible ? `rank #${e.rank ?? '-'}` : 'INELIGIBLE'})`,
    );
    lines.push(`| **Total Weighted** | 1.0000 | ${totals.join(' | ')} |`, '');
  }

  // Tie & Sensitivity analysis
  lines.push(
    '## Tie & Sensitivity Analysis',
    `- **Is Tie / Close Margin:** ${record.evaluation.tieAnalysis.isTie} (threshold: ${record.evaluation.tieAnalysis.tieThreshold})`,
    `- **Resolution:** ${record.evaluation.tieAnalysis.resolution}`,
    `- **Stable Top Candidate (±${record.evaluation.sensitivityAnalysis.perturbationDelta}):** ${record.evaluation.sensitivityAnalysis.stableTopCandidate}`,
    ...record.evaluation.sensitivityAnalysis.flipTriggers.map(
      (f) => `- Flip trigger: \`${f.criterion}\` ${f.direction} → ${f.newTopCandidateId}`,
    ),
    '',
  );

  // Hard constraint checks for every evaluated candidate
  if (evs.length > 0) {
    lines.push('## Hard Constraint Verification');
    for (const e of evs) {
      lines.push(`### ${e.candidateId} (${e.eligible ? 'ELIGIBLE' : 'INELIGIBLE'})`);
      for (const hc of e.hardConstraints) {
        const status = hc.verificationStatus ?? (hc.passed ? 'VERIFIED' : 'VIOLATED');
        lines.push(`- **${hc.constraintId} [${status}]:** ${hc.evidence}`);
      }
      lines.push('');
    }
  }

  lines.push(
    '## Rejected or Deferred Alternatives',
    ...(record.rejectedOrDeferredAlternatives.length > 0
      ? record.rejectedOrDeferredAlternatives.map(
          (a) => `- **${a.identifier} (${a.disposition}):** ${a.rationale}`,
        )
      : ['- None']),
    '',
    '## Reference Influence & Originality Guardrail',
    `- **Originality Guardrail:** ${record.referenceInfluence.originalityGuardrail}`,
    `- **Applied Mandatory Brand Rules (${record.referenceInfluence.appliedMandatoryBrandRules.length}):**`,
    ...(record.referenceInfluence.appliedMandatoryBrandRules.length > 0
      ? record.referenceInfluence.appliedMandatoryBrandRules.map((r) => `  - ${r}`)
      : ['  - None']),
    `- **Optional Inspirations Considered (${record.referenceInfluence.optionalInspirationsConsidered.length}):**`,
    ...(record.referenceInfluence.optionalInspirationsConsidered.length > 0
      ? record.referenceInfluence.optionalInspirationsConsidered.map((r) => `  - ${r}`)
      : ['  - None']),
    `- **Conflicting Reference Signals (${record.referenceInfluence.conflictingReferenceSignals.length}):**`,
    ...(record.referenceInfluence.conflictingReferenceSignals.length > 0
      ? record.referenceInfluence.conflictingReferenceSignals.map((r) => `  - ${r}`)
      : ['  - None']),
    '',
    '## Constraints, Preserved Exclusions & Assumptions',
    `- **Brownfield Preservation Required:** ${record.constraintsAndAssumptions.brownfieldPreservationRequired}`,
    '- **Hard Constraints:**',
    ...record.constraintsAndAssumptions.hardConstraints.map((h) => `  - ${h}`),
    `- **Preserved Exclusions (${record.constraintsAndAssumptions.preservedExclusions.length}):**`,
    ...(record.constraintsAndAssumptions.preservedExclusions.length > 0
      ? record.constraintsAndAssumptions.preservedExclusions.map((x) => `  - ${x}`)
      : ['  - None']),
    `- **Assumptions (${record.constraintsAndAssumptions.assumptions.length}):**`,
    ...(record.constraintsAndAssumptions.assumptions.length > 0
      ? record.constraintsAndAssumptions.assumptions.map((a) => `  - ${a}`)
      : ['  - None']),
    `- **Unverified Mandatory Rules (${record.constraintsAndAssumptions.unverifiedMandatoryRules?.length ?? 0}):**`,
    ...(record.constraintsAndAssumptions.unverifiedMandatoryRules &&
    record.constraintsAndAssumptions.unverifiedMandatoryRules.length > 0
      ? record.constraintsAndAssumptions.unverifiedMandatoryRules.map((u) => `  - ${u}`)
      : ['  - None']),
    '',
    '## Risks & Trade-Offs',
    ...(record.risksAndTradeOffs.length > 0
      ? record.risksAndTradeOffs.map((r) => `- ${r}`)
      : ['- None']),
    '',
    '## Required Approvals',
    ...(record.requiredApprovals.length > 0
      ? record.requiredApprovals.map((a) => `- ${a}`)
      : ['- None']),
    '',
    '## Unresolved Questions',
    ...(record.unresolvedQuestions.length > 0
      ? record.unresolvedQuestions.map((q) => `- ${q}`)
      : ['- None']),
    '',
    '## Limitations & Integrity Notice',
    ...record.limitations.map((l) => `- ${l}`),
    '',
  );

  return lines.join('\n');
}
