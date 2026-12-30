import {
  DesignContextSchema,
  DirectionSelectionResultSchema,
  ErrorCategory,
  ErrorCode,
  UIForgeError,
  VisualDirectionCandidateSetSchema,
  type CandidateEvaluation,
  type CriterionScore,
  type DesignContext,
  type DirectionSelectionResult,
  type GeneratedVisualDirectionCandidate,
  type ReferenceIntelligenceReport,
  type RequirementConfidence,
  type SelectionCriterionKey,
  type SelectionWeights,
  type SensitivityAnalysis,
  type VisualDirectionCandidateSet,
} from '@uiforge/contracts';
import { deepFreeze } from '../design-context/shared.js';
import {
  CRITERION_KEYS,
  computeContextualWeights,
  evaluateHardConstraints,
} from './constraints-and-weights.js';

export interface EvaluateCandidatesOptions {
  referenceReport?: ReferenceIntelligenceReport;
  weightOverrides?: Partial<SelectionWeights>;
  tieThreshold?: number;
  engineVersion?: string;
}

const HEURISTIC_DISCLAIMER =
  'Heuristic comparative scores (0–10 rubric) support transparent trade-off reasoning ONLY — they are NOT objective aesthetic truth and do NOT verify runtime accessibility, usability, or visual quality.';

function clamp10(value: number): number {
  return Number(Math.max(0, Math.min(10, value)).toFixed(2));
}

function scoreCriterion(params: {
  criterion: SelectionCriterionKey;
  candidate: GeneratedVisualDirectionCandidate;
  context: DesignContext;
  referenceReport?: ReferenceIntelligenceReport;
  brandMandateStatus?: 'VERIFIED' | 'VIOLATED' | 'UNVERIFIED';
  weight: number;
  otherCandidates: ReadonlyArray<GeneratedVisualDirectionCandidate>;
}): CriterionScore {
  const {
    criterion,
    candidate,
    context,
    referenceReport,
    brandMandateStatus,
    weight,
    otherCandidates,
  } = params;
  const d = context.dimensions;
  const dims = candidate.dimensions;
  const missing: string[] = [];
  const refs: string[] = [...candidate.traceability.phase08DirectionIds];
  let score = 6.0;
  let confidence: RequirementConfidence = 'MEDIUM';
  let rationale = '';

  if (criterion === 'brandFit') {
    if (d.brandIdentity.status === 'UNKNOWN') {
      score = 5.0;
      confidence = 'LOW';
      missing.push('Brand personality and visual identity cues are unstated.');
      rationale =
        'Neutral 5.0 baseline because brand identity is UNKNOWN; refusing to fabricate brand alignment.';
    } else {
      const attrs = d.brandIdentity.personalityAttributes.join(' ').toLowerCase();
      const stem = candidate.primaryDirectionId.slice(5).toLowerCase().split('-')[0]!;
      const genericStems = new Set(['data', 'consumer', 'business', 'product', 'system']);
      const fullSlug = candidate.primaryDirectionId.slice(5).toLowerCase().replaceAll('-', ' ');
      const hits =
        attrs.includes(fullSlug) || (!genericStems.has(stem) && attrs.includes(stem)) ? 1 : 0;
      const conflictPenalty =
        candidate.strategies.risksAndTradeOffs.brandConflicts.length > 0 ? 1.5 : 0;
      // Award evidence-backed refBoost ONLY when mandatory brand rules were actually
      // checked and VERIFIED compliant (never unconditionally or when UNVERIFIED).
      const hasVerifiedBrandRules =
        Boolean(referenceReport && referenceReport.mandatoryBrandRules.length > 0) &&
        brandMandateStatus === 'VERIFIED';
      const refBoost = hasVerifiedBrandRules ? 0.4 : 0;
      score = clamp10(7.0 + hits * 1.5 + refBoost - conflictPenalty);
      confidence =
        candidate.strategies.risksAndTradeOffs.brandConflicts.length > 0 ||
        brandMandateStatus === 'UNVERIFIED'
          ? 'MEDIUM'
          : 'HIGH';
      if (brandMandateStatus === 'UNVERIFIED') {
        missing.push(
          'One or more mandatory approved brand guideline rules could not be verified statically.',
        );
      }
      rationale = `Evaluated against stated brand traits [${d.brandIdentity.personalityAttributes.join(', ') || 'restrictions only'}], ${candidate.strategies.risksAndTradeOffs.brandConflicts.length} brand conflict(s), and ${referenceReport?.mandatoryBrandRules.length ?? 0} approved brand rule(s) (verificationStatus=${brandMandateStatus ?? 'VERIFIED'}).`;
      refs.push('DCX:brandIdentity');
    }
  } else if (criterion === 'audienceFit') {
    if (d.audience.status === 'UNRESOLVED') {
      score = 5.0;
      confidence = 'LOW';
      missing.push('Target audience roles, expertise, and devices are unresolved.');
      rationale =
        'Neutral 5.0 baseline because audience is UNRESOLVED; avoiding assumed user demographics.';
    } else {
      let s = 6.8;
      if (
        d.audience.technicalFamiliarity === 'TECHNICAL' &&
        (candidate.primaryDirectionId === 'VDIR-TECHNICAL' ||
          candidate.primaryDirectionId === 'VDIR-DATA-DENSE' ||
          candidate.primaryDirectionId === 'VDIR-SWISS')
      ) {
        s += 1.6;
      } else if (
        (d.audience.segmentType === 'B2C' || d.audience.technicalFamiliarity === 'BEGINNER') &&
        (candidate.primaryDirectionId === 'VDIR-CONSUMER-FRIENDLY' ||
          candidate.primaryDirectionId === 'VDIR-CORPORATE' ||
          candidate.primaryDirectionId === 'VDIR-PLAYFUL')
      ) {
        s += 1.5;
      }
      if (d.audience.accessibilityNeeds.length > 0) {
        s +=
          candidate.strategies.responsiveBehavior.touchAndKeyboardUsability.length >= 3 ? 0.5 : -1;
      }
      score = clamp10(s);
      confidence = d.audience.status === 'STATED' ? 'HIGH' : 'MEDIUM';
      rationale = `Scored ${candidate.primaryDirectionId} ergonomics against audience segment=${d.audience.segmentType}, familiarity=${d.audience.technicalFamiliarity}, and ${d.audience.accessibilityNeeds.length} explicit accessibility need(s).`;
      refs.push('DCX:audience');
    }
  } else if (criterion === 'readability') {
    let s = 6.5;
    if (
      d.industry.primaryIndustry === 'editorial' &&
      dims.contentScannabilityFocus === 'READING_IMMERSION'
    ) {
      s += 2.0;
    } else if (
      (d.contentVolume.densityExpectation === 'DENSE' ||
        d.industry.primaryIndustry === 'fintech' ||
        d.industry.secondaryIndustries.includes('dashboards')) &&
      dims.contentScannabilityFocus === 'DATA_SCANNING'
    ) {
      s += 1.6;
    }
    if (dims.typographicContrast >= 4) s += 0.5;
    if (dims.motionExpressiveness >= 4) s -= 0.9;
    if (candidate.strategies.typographyStrategy.readabilityRules.some((r) => /45–75ch/.test(r))) {
      s += 0.5;
    }
    score = clamp10(s);
    confidence = 'MEDIUM';
    rationale = `Based on scannability focus '${dims.contentScannabilityFocus}', typographic contrast ${dims.typographicContrast}/5, motion restraint ${dims.motionExpressiveness}/5, and measure rules.`;
    refs.push('EVID-TYP-001', 'EVID-TYP-002');
  } else if (criterion === 'contentFit') {
    if (d.contentVolume.tier === 'UNKNOWN') {
      score = 5.5;
      confidence = 'LOW';
      missing.push('Content volume and entity counts are unconfirmed.');
      rationale = 'Provisional 5.5 baseline because contentVolume is UNKNOWN.';
    } else {
      const targetDensity =
        d.contentVolume.densityExpectation === 'DENSE'
          ? 4.5
          : d.contentVolume.densityExpectation === 'BALANCED'
            ? 3.0
            : 2.0;
      const gap = Math.abs(dims.informationDensity - targetDensity);
      score = clamp10(8.8 - gap * 1.1);
      confidence = 'MEDIUM';
      rationale = `Compares direction density (${dims.informationDensity}/5) against '${d.contentVolume.densityExpectation}' target for '${d.contentVolume.tier}' content volume.`;
      refs.push('DCX:contentVolume');
    }
  } else if (criterion === 'usability') {
    let s = 6.6;
    if (
      (d.interactionComplexity.tier === 'HIGH' || d.interactionComplexity.tier === 'CRITICAL') &&
      dims.contentScannabilityFocus === 'BRAND_EXPRESSION'
    ) {
      s -= 1.5;
    } else if (
      (d.interactionComplexity.tier === 'HIGH' || d.interactionComplexity.tier === 'CRITICAL') &&
      (dims.contentScannabilityFocus === 'TASK_EXECUTION' ||
        dims.contentScannabilityFocus === 'DATA_SCANNING')
    ) {
      s += 1.6;
    }
    if (candidate.strategies.componentStrategy.requiredStates.length >= 4) s += 0.6;
    if (dims.motionExpressiveness >= 4 && d.interactionComplexity.cognitiveLoadLevel === 'HIGH') {
      s -= 0.7;
    }
    score = clamp10(s);
    confidence = d.interactionComplexity.tier === 'UNKNOWN' ? 'LOW' : 'MEDIUM';
    if (d.interactionComplexity.tier === 'UNKNOWN') {
      missing.push('Active interactive workflows are unspecified.');
    }
    rationale = `Evaluates '${dims.contentScannabilityFocus}' focus, ${candidate.strategies.componentStrategy.requiredStates.length} required interaction state(s), and motion restraint against '${d.interactionComplexity.tier}' complexity.`;
    refs.push('DCX:interactionComplexity', 'EVID-HCI-002');
  } else if (criterion === 'distinctiveness') {
    // Context-sensitive distinctiveness without blanket bias toward rigid OR expressive styles:
    // reward alignment between visual character and product intent plus sibling separation.
    const isHighStakes =
      ['healthcare', 'fintech', 'administration'].includes(d.industry.primaryIndustry) ||
      d.industry.secondaryIndustries.some((s) =>
        ['healthcare', 'fintech', 'administration'].includes(s),
      );
    const prefersExpressive =
      ['portfolio', 'editorial', 'education', 'community'].includes(d.industry.primaryIndustry) ||
      /\b(?:bold|expressive|playful|avant[- ]garde|experimental|distinctive|vibrant|luxury|bespoke)\b/i.test(
        d.brandIdentity.personalityAttributes.join(' '),
      );
    const hasExpressiveAxes =
      dims.typographicContrast >= 4 ||
      dims.colorChroma >= 4 ||
      dims.ornamentation >= 4 ||
      dims.motionExpressiveness >= 4;
    const hasRestrainedAxes =
      dims.colorChroma <= 2 && dims.ornamentation <= 2 && dims.motionExpressiveness <= 2;
    const isBalancedHybrid = candidate.approach === 'HYBRID_DIRECTION';
    const contextFitBonus =
      isHighStakes && dims.motionExpressiveness >= 4
        ? -0.6
        : isBalancedHybrid
          ? 0.6
          : prefersExpressive && hasExpressiveAxes
            ? 0.6
            : !prefersExpressive && hasRestrainedAxes
              ? 0.5
              : 0.25;
    let separationBonus = 0;
    if (otherCandidates.length > 0) {
      // Measure average separation across key structural axes (not aesthetic quality)
      const diffs = otherCandidates.map((o) => {
        const d1 = Math.abs(dims.informationDensity - o.dimensions.informationDensity);
        const d2 = Math.abs(dims.whitespaceRatio - o.dimensions.whitespaceRatio);
        const d3 = Math.abs(dims.colorChroma - o.dimensions.colorChroma);
        const d4 = Math.abs(dims.cornerGeometry - o.dimensions.cornerGeometry);
        const d5 = Math.abs(dims.motionExpressiveness - o.dimensions.motionExpressiveness);
        const d6 = dims.contentScannabilityFocus !== o.dimensions.contentScannabilityFocus ? 2 : 0;
        return (d1 + d2 + d3 + d4 + d5 + d6) / 22;
      });
      separationBonus = (diffs.reduce((a, b) => a + b, 0) / diffs.length) * 2.2;
    }
    score = clamp10(5.8 + contextFitBonus + separationBonus);
    confidence = 'LOW';
    rationale = `Context-sensitive differentiation (${candidate.approach}, prefersExpressive=${prefersExpressive}, type=${dims.typographicContrast}/5, chroma=${dims.colorChroma}/5, ornament=${dims.ornamentation}/5, motion=${dims.motionExpressiveness}/5) and structural separation vs siblings — NOT objective aesthetic truth.`;
  } else if (criterion === 'technicalFeasibility') {
    const cx = candidate.strategies.risksAndTradeOffs.implementationComplexity;
    let s = cx === 'LOW' ? 8.6 : cx === 'MODERATE' ? 7.2 : cx === 'HIGH' ? 5.6 : 6.0;
    if (candidate.brownfieldPreservationMode === 'EVOLVE_EXISTING') s += 0.6;
    if (candidate.approach === 'HYBRID_DIRECTION') s -= 0.5;
    if (d.existingVisualIdentity.coverageStatus === 'PARTIAL') {
      s -= 0.8;
      missing.push('Phase 06 brownfield scan was PARTIAL; migration effort may differ.');
    }
    score = clamp10(s);
    confidence =
      cx === 'UNKNOWN' || d.existingVisualIdentity.coverageStatus === 'PARTIAL' ? 'LOW' : 'MEDIUM';
    rationale = `Reflects implementation complexity '${cx}', brownfield mode '${candidate.brownfieldPreservationMode}', and hybrid coordination overhead (${candidate.approach}).`;
    refs.push('DCX:existingVisualIdentity');
  } else {
    // accessibility
    let s = 7.4;
    if (candidate.strategies.colorStrategy.contrastFloor.includes('4.5:1')) s += 0.8;
    if (
      candidate.strategies.responsiveBehavior.touchAndKeyboardUsability
        .join(' ')
        .includes('44×44 CSS px')
    ) {
      s += 0.6;
    }
    if (
      /0ms \/ NO ANIMATIONS/i.test(candidate.strategies.motionStrategy.motionRestraint) ||
      dims.motionExpressiveness <= 2
    ) {
      s += 0.6;
    } else if (dims.motionExpressiveness >= 4) {
      s -= 0.8;
    }
    if (
      candidate.primaryDirectionId === 'VDIR-BRUTALIST' ||
      candidate.primaryDirectionId === 'VDIR-EXPERIMENTAL'
    ) {
      s -= 0.5;
    }
    score = clamp10(s);
    confidence = 'MEDIUM';
    rationale = `Reflects normative WCAG 2.2 AA floor coverage, motion expressiveness (${dims.motionExpressiveness}/5), and 44×44px ergonomic guidance. Static evaluation does NOT verify runtime WCAG compliance.`;
    refs.push('EVID-A11Y-001', 'EVID-A11Y-002', 'EVID-A11Y-003');
  }

  return {
    criterion,
    score,
    weight,
    weightedContribution: Number((score * weight).toFixed(4)),
    confidence,
    isHeuristic: true,
    evidenceRefs: Array.from(new Set(refs)).sort(),
    rubricRationale: rationale,
    missingEvidenceNotes: missing,
  };
}

function computeWeightedTotal(
  scores: ReadonlyArray<CriterionScore>,
  weights: SelectionWeights,
  useDisplayedContributions = false,
): number {
  let sum = 0;
  for (const s of scores) {
    sum += useDisplayedContributions ? s.weightedContribution : s.score * weights[s.criterion];
  }
  return Number(sum.toFixed(4));
}

function runSensitivityAnalysis(
  eligible: ReadonlyArray<CandidateEvaluation>,
  baseWeights: SelectionWeights,
): SensitivityAnalysis {
  const delta = 0.1;
  const flipTriggers: SensitivityAnalysis['flipTriggers'] = [];
  const notes: string[] = [];

  if (eligible.length < 2) {
    return {
      perturbationDelta: delta,
      stableTopCandidate: true,
      flipTriggers: [],
      notes: ['Fewer than two eligible candidates; sensitivity flips cannot occur.'],
    };
  }

  const baseWinner = eligible[0]!.candidateId;
  for (const key of CRITERION_KEYS) {
    for (const dir of ['UP', 'DOWN'] as const) {
      const shifted: SelectionWeights = { ...baseWeights };
      shifted[key] = Math.max(0, shifted[key] + (dir === 'UP' ? delta : -delta));
      let total = 0;
      for (const k of CRITERION_KEYS) total += shifted[k];
      if (total <= 0) continue;
      for (const k of CRITERION_KEYS) shifted[k] = shifted[k] / total;

      let bestId = baseWinner;
      let bestScore = -1;
      for (const e of eligible) {
        const sc = computeWeightedTotal(e.criterionScores, shifted);
        if (sc > bestScore + 1e-6 || (Math.abs(sc - bestScore) <= 1e-6 && e.candidateId < bestId)) {
          bestScore = sc;
          bestId = e.candidateId;
        }
      }
      if (bestId !== baseWinner) {
        flipTriggers.push({ criterion: key, direction: dir, newTopCandidateId: bestId });
      }
    }
  }

  if (flipTriggers.length === 0) {
    notes.push(
      `Top candidate '${baseWinner}' remains stable under ±${delta} single-criterion weight perturbations.`,
    );
  } else {
    notes.push(
      `Ranking is sensitive: ${flipTriggers.length} single-criterion ±${delta} shift(s) switch the top candidate away from '${baseWinner}'.`,
    );
  }

  return {
    perturbationDelta: delta,
    stableTopCandidate: flipTriggers.length === 0,
    flipTriggers,
    notes,
  };
}

/**
 * Evaluates every Phase 08.3 candidate across all 8 mandatory criteria using
 * non-compensable hard constraints, transparent context-sensitive weights,
 * honest missing-evidence baselines, tie detection, sensitivity analysis, and abstention.
 */
export function evaluateAndSelectDirection(
  candidateSet: VisualDirectionCandidateSet,
  context: DesignContext,
  options: EvaluateCandidatesOptions = {},
): DirectionSelectionResult {
  const csCheck = VisualDirectionCandidateSetSchema.safeParse(candidateSet);
  if (!csCheck.success) {
    throw new UIForgeError({
      code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
      category: ErrorCategory.VALIDATION,
      message: 'Supplied VisualDirectionCandidateSet failed Contract 34 schema validation.',
      fieldErrors: csCheck.error.issues.map((i) => ({
        path: i.path.join('.') || 'candidateSet',
        issue: i.message,
      })),
    });
  }
  const ctxCheck = DesignContextSchema.safeParse(context);
  if (!ctxCheck.success) {
    throw new UIForgeError({
      code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
      category: ErrorCategory.VALIDATION,
      message: 'Supplied DesignContext failed Contract 33 schema validation.',
      fieldErrors: ctxCheck.error.issues.map((i) => ({
        path: i.path.join('.') || 'designContext',
        issue: i.message,
      })),
    });
  }
  candidateSet = csCheck.data;
  context = ctxCheck.data;

  const tieThreshold = options.tieThreshold ?? 0.15;
  const { weights, justifications, warnings } = computeContextualWeights(
    context,
    options.weightOverrides,
  );

  // Upstream abstention checks
  if (candidateSet.status === 'NO_VIABLE_CANDIDATES') {
    const hasCritical = context.crossDimensionAnalysis.conflicts.some(
      (c) => c.severity === 'CRITICAL',
    );
    return deepFreeze(
      DirectionSelectionResultSchema.parse({
        $schema: 'https://schemas.uiforge.dev/v1/direction-selection.json',
        selectionVersion: '1.0.0',
        engineVersion: options.engineVersion ?? '0.1.0',
        outcome: hasCritical ? 'NO_SELECTION_CRITICAL_CONFLICT' : 'NO_SELECTION_NO_VIABLE',
        weights,
        weightJustifications: justifications,
        evaluations: [],
        tieAnalysis: {
          isTie: false,
          tieThreshold,
          tiedCandidateIds: [],
          resolution: 'No candidates available to compare.',
        },
        sensitivityAnalysis: {
          perturbationDelta: 0.1,
          stableTopCandidate: true,
          flipTriggers: [],
          notes: ['No viable candidates present.'],
        },
        alternativeCandidateIds: [],
        heuristicDisclaimer: HEURISTIC_DISCLAIMER,
        abstentionReason:
          candidateSet.conflictingConstraints[0] ??
          'Zero viable candidates satisfied current project constraints.',
        warnings,
      }),
    );
  }

  if (candidateSet.status === 'INSUFFICIENT_CONTEXT' || candidateSet.candidates.length === 0) {
    return deepFreeze(
      DirectionSelectionResultSchema.parse({
        $schema: 'https://schemas.uiforge.dev/v1/direction-selection.json',
        selectionVersion: '1.0.0',
        engineVersion: options.engineVersion ?? '0.1.0',
        outcome: 'NO_SELECTION_INSUFFICIENT_EVIDENCE',
        weights,
        weightJustifications: justifications,
        evaluations: [],
        tieAnalysis: {
          isTie: false,
          tieThreshold,
          tiedCandidateIds: [],
          resolution: 'Insufficient context to evaluate candidates.',
        },
        sensitivityAnalysis: {
          perturbationDelta: 0.1,
          stableTopCandidate: true,
          flipTriggers: [],
          notes: ['Insufficient context for meaningful direction evaluation.'],
        },
        alternativeCandidateIds: [],
        heuristicDisclaimer: HEURISTIC_DISCLAIMER,
        abstentionReason:
          candidateSet.insufficientInformation[0] ??
          'Insufficient product or codebase context to select a defensible direction.',
        warnings,
      }),
    );
  }

  const rawEvaluations: CandidateEvaluation[] = candidateSet.candidates.map((candidate) => {
    const hardConstraints = evaluateHardConstraints({
      candidate,
      context,
      candidateSet,
      referenceReport: options.referenceReport,
    });
    const failedHardConstraints = hardConstraints
      .filter((hc) => !hc.passed)
      .map((hc) => `[${hc.constraintId}] ${hc.evidence}`);
    const eligible = failedHardConstraints.length === 0;

    const brandMandateStatus = hardConstraints.find(
      (hc) => hc.constraintId === 'HC-BRAND-MANDATE',
    )?.verificationStatus;

    const others = candidateSet.candidates.filter((o) => o.candidateId !== candidate.candidateId);
    const criterionScores = CRITERION_KEYS.map((criterion) =>
      scoreCriterion({
        criterion,
        candidate,
        context,
        referenceReport: options.referenceReport,
        brandMandateStatus,
        weight: weights[criterion],
        otherCandidates: others,
      }),
    );
    // Sum displayed rounded weightedContribution values so totals, deltas, and tables agree identically.
    const totalWeightedScore = computeWeightedTotal(criterionScores, weights, true);

    const overallConfidence: RequirementConfidence =
      criterionScores.some((c) => c.confidence === 'LOW' && c.missingEvidenceNotes.length > 0) ||
      candidate.confidence === 'LOW'
        ? 'LOW'
        : 'MEDIUM';

    return {
      candidateId: candidate.candidateId,
      title: candidate.title,
      primaryDirectionId: candidate.primaryDirectionId,
      secondaryDirectionId: candidate.secondaryDirectionId,
      eligible,
      hardConstraints,
      failedHardConstraints,
      criterionScores,
      totalWeightedScore,
      overallConfidence,
    };
  });

  const eligible = rawEvaluations
    .filter((e) => e.eligible)
    .sort((a, b) => {
      if (Math.abs(b.totalWeightedScore - a.totalWeightedScore) > 1e-6) {
        return b.totalWeightedScore - a.totalWeightedScore;
      }
      // Deterministic tie-break: accessibility -> usability -> readability -> technicalFeasibility -> candidateId
      for (const tbKey of [
        'accessibility',
        'usability',
        'readability',
        'technicalFeasibility',
      ] as const) {
        const av = a.criterionScores.find((c) => c.criterion === tbKey)!.score;
        const bv = b.criterionScores.find((c) => c.criterion === tbKey)!.score;
        if (bv !== av) return bv - av;
      }
      return a.candidateId.localeCompare(b.candidateId);
    });

  // Assign ranks strictly to eligible candidates (failed hard constraints NEVER receive rank!)
  eligible.forEach((e, idx) => {
    e.rank = idx + 1;
  });

  const ineligible = rawEvaluations.filter((e) => !e.eligible);
  const allEvaluations = [...eligible, ...ineligible];

  if (eligible.length === 0) {
    return deepFreeze(
      DirectionSelectionResultSchema.parse({
        $schema: 'https://schemas.uiforge.dev/v1/direction-selection.json',
        selectionVersion: '1.0.0',
        engineVersion: options.engineVersion ?? '0.1.0',
        outcome: 'NO_SELECTION_NO_VIABLE',
        weights,
        weightJustifications: justifications,
        evaluations: allEvaluations,
        tieAnalysis: {
          isTie: false,
          tieThreshold,
          tiedCandidateIds: [],
          resolution: 'All candidates failed one or more non-compensable hard constraints.',
        },
        sensitivityAnalysis: {
          perturbationDelta: 0.1,
          stableTopCandidate: true,
          flipTriggers: [],
          notes: ['Zero eligible candidates passed non-compensable hard constraints.'],
        },
        alternativeCandidateIds: [],
        heuristicDisclaimer: HEURISTIC_DISCLAIMER,
        abstentionReason:
          'Every candidate failed at least one non-compensable hard constraint; aesthetic scores cannot compensate.',
        warnings,
      }),
    );
  }

  const sensitivityAnalysis = runSensitivityAnalysis(eligible, weights);
  const top = eligible[0]!;
  const tied = eligible.filter(
    (e) => top.totalWeightedScore - e.totalWeightedScore <= tieThreshold + 1e-6,
  );
  const isTie = tied.length > 1;
  const missingKeyContext =
    context.dimensions.brandIdentity.status === 'UNKNOWN' ||
    context.dimensions.audience.status === 'UNRESOLVED';

  if (isTie && missingKeyContext) {
    return deepFreeze(
      DirectionSelectionResultSchema.parse({
        $schema: 'https://schemas.uiforge.dev/v1/direction-selection.json',
        selectionVersion: '1.0.0',
        engineVersion: options.engineVersion ?? '0.1.0',
        outcome: 'NO_SELECTION_TIE_REQUIRES_APPROVAL',
        weights,
        weightJustifications: justifications,
        evaluations: allEvaluations,
        tieAnalysis: {
          isTie: true,
          tieThreshold,
          tiedCandidateIds: tied.map((t) => t.candidateId),
          resolution:
            'Abstained due to close tie while brand identity or audience remains unresolved; user approval/clarification required.',
        },
        sensitivityAnalysis,
        alternativeCandidateIds: tied.map((t) => t.candidateId),
        heuristicDisclaimer: HEURISTIC_DISCLAIMER,
        abstentionReason: `Top candidates [${tied.map((t) => t.candidateId).join(', ')}] lie within tieThreshold (${tieThreshold}) while brand or audience context is unresolved.`,
        warnings,
      }),
    );
  }

  const isUnstable = !sensitivityAnalysis.stableTopCandidate;
  if (isTie || isUnstable) {
    warnings.push(
      `Selection '${top.candidateId}' is qualified (${isTie ? 'close margin within tieThreshold' : 'ranking sensitive to ±0.10 weight shifts'}); review runner-up trade-offs before locking tokens.`,
    );
  }

  const hasUnverifiedMandatoryConstraint = top.hardConstraints.some(
    (hc) => hc.verificationStatus === 'UNVERIFIED',
  );
  if (hasUnverifiedMandatoryConstraint) {
    warnings.push(
      `One or more mandatory constraints on '${top.candidateId}' remain UNVERIFIED statically; unconditional selection is blocked pending verification.`,
    );
  }

  const conditionalOutcome =
    candidateSet.status === 'LIMITED_VIABLE_CANDIDATES' ||
    top.overallConfidence === 'LOW' ||
    isTie ||
    isUnstable ||
    hasUnverifiedMandatoryConstraint ||
    context.dimensions.existingVisualIdentity.preservationRequired ||
    Boolean(options.referenceReport?.conflicts.length);

  return deepFreeze(
    DirectionSelectionResultSchema.parse({
      $schema: 'https://schemas.uiforge.dev/v1/direction-selection.json',
      selectionVersion: '1.0.0',
      engineVersion: options.engineVersion ?? '0.1.0',
      outcome: conditionalOutcome ? 'SELECTED_WITH_CONDITIONS' : 'SELECTED',
      selectedCandidateId: top.candidateId,
      weights,
      weightJustifications: justifications,
      evaluations: allEvaluations,
      tieAnalysis: {
        isTie,
        tieThreshold,
        tiedCandidateIds: tied.map((t) => t.candidateId),
        resolution: (() => {
          if (!isTie) {
            return `Clear top weighted score margin (${eligible.length > 1 ? (top.totalWeightedScore - eligible[1]!.totalWeightedScore).toFixed(4) : 'sole eligible'}).`;
          }
          const margin =
            eligible.length > 1 ? top.totalWeightedScore - eligible[1]!.totalWeightedScore : 0;
          if (margin <= 1e-6) {
            return `Resolved exact tie deterministically via accessibility -> usability -> readability -> technicalFeasibility -> candidateId (selected '${top.candidateId}').`;
          }
          return `Close score margin (${margin.toFixed(4)} <= tieThreshold ${tieThreshold}); selected highest weighted candidate '${top.candidateId}' (review sensitivity analysis before final token lock).`;
        })(),
      },
      sensitivityAnalysis,
      alternativeCandidateIds: eligible.slice(1).map((e) => e.candidateId),
      heuristicDisclaimer: HEURISTIC_DISCLAIMER,
      warnings,
    }),
  );
}
