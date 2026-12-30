import {
  DesignContextSchema,
  ErrorCategory,
  ErrorCode,
  ProductSpecificationSchema,
  ProjectAnalysisResultSchema,
  UIForgeError,
  VisualDirectionCandidateSetSchema,
  type CandidatePairwiseDifferentiation,
  type DesignContext,
  type GeneratedVisualDirectionCandidate,
  type ProductSpecification,
  type ProjectAnalysisResult,
  type VisualDirectionCandidateSet,
} from '@uiforge/contracts';
import { analyzeDesignContext } from '../design-context/synthesizer.js';
import { dedupeStrings, deepFreeze } from '../design-context/shared.js';
import {
  type VisualDirectionRegistry,
  canonicalVisualDirectionRegistry,
  computeNormalizedDirectionDistance,
} from '../visual-directions/registry.js';
import { selectDiverseCandidateBlueprints } from './selector-diversity.js';
import { buildCandidateFromBlueprint } from './strategy-builder.js';

export interface GenerateDirectionCandidatesOptions {
  projectAnalysis?: ProjectAnalysisResult;
  designContext?: DesignContext;
  registry?: VisualDirectionRegistry;
  targetCandidateCount?: number;
  allowHybrids?: boolean;
  engineVersion?: string;
}

const NON_SCORE_DISCLAIMER =
  'normalizedAxisDistance measures structural separation across 9 ordinal axes for anti-collapse auditing ONLY — it is never an objective aesthetic quality score or candidate ranking.';

function buildPairwiseDifferentiation(
  candidates: ReadonlyArray<GeneratedVisualDirectionCandidate>,
): CandidatePairwiseDifferentiation[] {
  const pairs: CandidatePairwiseDifferentiation[] = [];
  for (let i = 0; i < candidates.length; i++) {
    for (let j = i + 1; j < candidates.length; j++) {
      const left = candidates[i]!;
      const right = candidates[j]!;
      const { normalizedDistance, axisDeltas } = computeNormalizedDirectionDistance(
        left.dimensions,
        right.dimensions,
      );
      const distinctivenessLevel: CandidatePairwiseDifferentiation['distinctivenessLevel'] =
        normalizedDistance >= 0.35
          ? 'HIGH'
          : normalizedDistance >= 0.16
            ? 'MODERATE'
            : 'LOW_OVERLAP_RISK';

      pairs.push({
        leftCandidateId: left.candidateId,
        rightCandidateId: right.candidateId,
        normalizedAxisDistance: normalizedDistance,
        distinctivenessLevel,
        compositionDelta: `structuralRigidity delta=${axisDeltas.structuralRigidity}, elevation delta=${axisDeltas.surfaceElevation}, scannability: ${left.dimensions.contentScannabilityFocus} vs ${right.dimensions.contentScannabilityFocus}`,
        densityDelta: `informationDensity ${left.dimensions.informationDensity} vs ${right.dimensions.informationDensity} (whitespace ${left.dimensions.whitespaceRatio} vs ${right.dimensions.whitespaceRatio})`,
        interactionDelta: `motionExpressiveness ${left.dimensions.motionExpressiveness} vs ${right.dimensions.motionExpressiveness}, cornerGeometry ${left.dimensions.cornerGeometry} vs ${right.dimensions.cornerGeometry}`,
        philosophyDelta: `${left.approach === 'HYBRID_DIRECTION' ? 'Hybrid' : 'Single'} (${left.primaryDirectionId}) vs ${right.approach === 'HYBRID_DIRECTION' ? 'Hybrid' : 'Single'} (${right.primaryDirectionId})`,
        structurallyDistinct:
          normalizedDistance >= 0.16 ||
          left.dimensions.contentScannabilityFocus !== right.dimensions.contentScannabilityFocus,
        nonScoreDisclaimer: NON_SCORE_DISCLAIMER,
      });
    }
  }
  return pairs;
}

/**
 * Generates multiple unranked, context-aware, structurally differentiated visual direction
 * candidates across all nine mandatory strategy dimensions (Phase 08.3, Contract 34).
 *
 * Guarantees:
 * - Strict boundary validation of Contract 31, optional Contract 29, and optional Contract 33.
 * - Rejects mismatched pre-computed DesignContext payloads instead of trusting stale context.
 * - Deterministic (zero volatile UUIDs or timestamps) and deeply frozen output.
 * - Never fabricates unsuitable candidates to hit `targetCandidateCount`.
 * - Strictly stops before final ranking, winner selection, DTCG token generation, or UI code.
 */
export function generateVisualDirectionCandidates(
  rawSpec: ProductSpecification,
  options: GenerateDirectionCandidatesOptions = {},
): VisualDirectionCandidateSet {
  const specCheck = ProductSpecificationSchema.safeParse(rawSpec);
  if (!specCheck.success) {
    throw new UIForgeError({
      code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
      category: ErrorCategory.VALIDATION,
      message: 'Supplied ProductSpecification failed Contract 31 schema validation.',
      fieldErrors: specCheck.error.issues.map((issue) => ({
        path: issue.path.join('.') || 'specification',
        issue: issue.message,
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
        fieldErrors: paCheck.error.issues.map((issue) => ({
          path: issue.path.join('.') || 'projectAnalysis',
          issue: issue.message,
        })),
      });
    }
    projectAnalysis = paCheck.data;
  }

  const expectedContext = analyzeDesignContext(spec, {
    projectAnalysis,
    engineVersion: options.engineVersion,
  });

  let context: DesignContext;
  if (options.designContext !== undefined) {
    const ctxCheck = DesignContextSchema.safeParse(options.designContext);
    if (!ctxCheck.success) {
      throw new UIForgeError({
        code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
        category: ErrorCategory.VALIDATION,
        message: 'Supplied DesignContext failed Contract 33 schema validation.',
        fieldErrors: ctxCheck.error.issues.map((issue) => ({
          path: issue.path.join('.') || 'designContext',
          issue: issue.message,
        })),
      });
    }
    if (
      ctxCheck.data.productName !== spec.productContext.name ||
      ctxCheck.data.sourceSpecificationRevision !== spec.revision
    ) {
      throw new UIForgeError({
        code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
        category: ErrorCategory.VALIDATION,
        message: `Supplied DesignContext ('${ctxCheck.data.productName}' r${ctxCheck.data.sourceSpecificationRevision}) does not match ProductSpecification ('${spec.productContext.name}' r${spec.revision}).`,
      });
    }
    // Reject any tampered, stale, or stripped pre-computed DesignContext by comparing
    // deterministically against the live recomputed Contract 33 payload.
    if (JSON.stringify(ctxCheck.data) !== JSON.stringify(expectedContext)) {
      throw new UIForgeError({
        code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
        category: ErrorCategory.VALIDATION,
        message:
          'Supplied DesignContext diverges from the deterministically recomputed context for this specification/project analysis (stale or tampered context rejected).',
      });
    }
    context = expectedContext;
  } else {
    context = expectedContext;
  }

  const targetCount = options.targetCandidateCount ?? 3;
  if (!Number.isInteger(targetCount) || targetCount < 1 || targetCount > 5) {
    throw new UIForgeError({
      code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
      category: ErrorCategory.VALIDATION,
      message: 'targetCandidateCount must be an integer between 1 and 5.',
    });
  }

  const registry = options.registry ?? canonicalVisualDirectionRegistry;
  const selection = selectDiverseCandidateBlueprints({
    spec,
    context,
    registry,
    projectAnalysis,
    targetCount,
    allowHybrids: options.allowHybrids ?? true,
  });

  const candidates = selection.blueprints.map((blueprint, idx) =>
    buildCandidateFromBlueprint({
      candidateId: `VDC-${String(idx + 1).padStart(2, '0')}`,
      blueprint,
      spec,
      context,
      projectAnalysis,
    }),
  );

  const status: VisualDirectionCandidateSet['status'] =
    selection.gateStatus !== 'READY'
      ? selection.gateStatus
      : selection.isProvisionalUnknownDomain || candidates.length < targetCount
        ? 'LIMITED_VIABLE_CANDIDATES'
        : 'CANDIDATES_GENERATED';

  const pairwiseDifferentiation = buildPairwiseDifferentiation(candidates);

  const verifiedEvidenceIds = dedupeStrings(
    candidates.flatMap((c) => c.traceability.phase05EvidenceIds),
  ).sort();
  const verifiedAntiPatternIds = dedupeStrings(
    candidates.flatMap((c) => c.traceability.phase05AntiPatternIds),
  ).sort();
  const verifiedPositivePatternIds = dedupeStrings(
    candidates.flatMap((c) => c.traceability.phase05PositivePatternIds),
  ).sort();
  const referencedDirectionIds = dedupeStrings(
    candidates.flatMap((c) => c.traceability.phase08DirectionIds),
  ).sort();

  const limitations = dedupeStrings([
    ...context.provenanceSummary.limitations,
    'Generated candidates are unranked conceptual directions without hardcoded hex palettes, final token compilation, or UI code.',
    'Differentiation metrics reflect ordinal axis distance only and never substitute for human art-direction review or runtime usability testing.',
    ...(status === 'LIMITED_VIABLE_CANDIDATES'
      ? [
          `Only ${candidates.length} viable candidate(s) satisfied constraints (target ${targetCount}); unsuitable alternatives were intentionally omitted.`,
        ]
      : []),
  ]);

  const parsedPayload = VisualDirectionCandidateSetSchema.safeParse({
    $schema: 'https://schemas.uiforge.dev/v1/visual-direction-candidates.json',
    bundleVersion: '1.0.0',
    engineVersion: options.engineVersion ?? '0.1.0',
    sourceSpecificationRevision: spec.revision,
    mode: spec.productContext.mode,
    engagementMode: spec.productContext.engagementMode,
    productName: spec.productContext.name,
    status,
    targetCandidateCount: targetCount,
    generatedCount: candidates.length,
    phaseBoundaryNote:
      'Phase 08.3 generates unranked, context-aware visual direction candidates across 9 strategy dimensions only; it does NOT rank candidates, select a winner, compile DTCG tokens, or emit UI code.',
    candidates,
    pairwiseDifferentiation,
    excludedOrDeferredDirections: selection.excludedOrDeferred,
    preservedConstraints: {
      requiredConstraints: [...context.directionPreparation.requiredConstraints],
      explicitExclusions: [...context.preservedConstraints.explicitExclusions],
      unresolvedItems: [...context.preservedConstraints.unresolvedItems],
      deferredDecisions: [...context.preservedConstraints.deferredDecisions],
      rejectedDecisions: [...context.preservedConstraints.rejectedDecisions],
    },
    insufficientInformation: selection.insufficientInformation,
    conflictingConstraints: selection.conflictingConstraints,
    limitations,
    provenanceSummary: {
      verifiedEvidenceIds,
      verifiedAntiPatternIds,
      verifiedPositivePatternIds,
      referencedDirectionIds,
    },
  });
  if (!parsedPayload.success) {
    throw new UIForgeError({
      code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
      category: ErrorCategory.VALIDATION,
      message: 'Generated VisualDirectionCandidateSet failed Contract 34 schema validation.',
      fieldErrors: parsedPayload.error.issues.map((issue) => ({
        path: issue.path.join('.') || 'candidateSet',
        issue: issue.message,
      })),
    });
  }

  return deepFreeze(parsedPayload.data);
}

/**
 * Renders a concise, auditable Markdown view matching a validated Contract 34 candidate set.
 */
export function renderDirectionCandidatesMarkdown(set: VisualDirectionCandidateSet): string {
  const lines: string[] = [
    `# Visual Direction Candidates: ${set.productName}`,
    '',
    `- **Contract:** \`uiforge.contract.visual-direction-candidates.v1\` (v${set.bundleVersion})`,
    `- **Status:** ${set.status} (${set.generatedCount}/${set.targetCandidateCount} generated)`,
    `- **Mode:** ${set.mode} / ${set.engagementMode} (spec r${set.sourceSpecificationRevision})`,
    '',
    `> ${set.phaseBoundaryNote}`,
    '',
  ];

  if (set.conflictingConstraints.length > 0) {
    lines.push('## Conflicting Constraints (Blocking)');
    for (const c of set.conflictingConstraints) lines.push(`- ${c}`);
    lines.push('');
  }
  if (set.insufficientInformation.length > 0) {
    lines.push('## Insufficient Information');
    for (const info of set.insufficientInformation) lines.push(`- ${info}`);
    lines.push('');
  }

  for (const c of set.candidates) {
    lines.push(`## ${c.candidateId}: ${c.title}`);
    lines.push(
      `- **Approach:** ${c.approach}${c.secondaryDirectionId ? ` (${c.primaryDirectionId} + ${c.secondaryDirectionId}, weight ${c.secondaryWeight})` : ` (${c.primaryDirectionId})`}`,
    );
    lines.push(
      `- **Brownfield Mode:** ${c.brownfieldPreservationMode} | **Confidence:** ${c.confidence}`,
    );
    lines.push(`- **Summary:** ${c.summary}`);
    lines.push(`- **Philosophy:** ${c.strategies.designPhilosophy.creativeIntent}`);
    lines.push(
      `- **Layout:** ${c.strategies.layoutStrategy.gridSystem} — ${c.strategies.layoutStrategy.spatialRelationships}`,
    );
    lines.push(`- **Typography:** ${c.strategies.typographyStrategy.hierarchyApproach}`);
    lines.push(`- **Color:** ${c.strategies.colorStrategy.themeBehavior}`);
    lines.push(`- **Components:** ${c.strategies.componentStrategy.geometryAndElevation}`);
    lines.push(`- **Motion:** ${c.strategies.motionStrategy.motionRestraint}`);
    lines.push(`- **Content Hierarchy:** ${c.strategies.contentHierarchy.readingOrder}`);
    lines.push(`- **Responsive:** ${c.strategies.responsiveBehavior.navigationAdaptation}`);
    lines.push(
      `- **Risks/Complexity:** ${c.strategies.risksAndTradeOffs.implementationComplexity} — ${c.strategies.risksAndTradeOffs.implementationNotes}`,
    );
    lines.push('');
  }

  if (set.pairwiseDifferentiation.length > 0) {
    lines.push('## Pairwise Structural Differentiation');
    for (const p of set.pairwiseDifferentiation) {
      lines.push(
        `- **${p.leftCandidateId} vs ${p.rightCandidateId}:** distance=${p.normalizedAxisDistance} (${p.distinctivenessLevel}, structurallyDistinct=${p.structurallyDistinct}) — ${p.densityDelta}`,
      );
    }
    lines.push('');
  }

  return lines.join('\n');
}
