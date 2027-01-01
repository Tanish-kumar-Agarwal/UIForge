import {
  ComponentRankingResultSchema,
  ErrorCategory,
  ErrorCode,
  MultiSlotRankingResultSchema,
  RankingSlotRequestSchema,
  UIForgeError,
  type ComponentDescriptor,
  type ComponentRankingResult,
  type DiscoveryMatch,
  type MultiSlotRankingResult,
  type RankedComponentCandidate,
  type RankingOutcomeStatus,
  type RankingSlotRequest,
  type RequirementConfidence,
} from '@uiforge/contracts';
import { assertNoDangerousKeys, deepFreeze, sha256 } from '../shared/security.js';
import { evaluateEightCriteria } from './criteria.js';
import { evaluateCandidateHardGates, evaluateUpstreamProvenance } from './gates.js';
import {
  analyzeRankingSensitivity,
  analyzeRankingTie,
  compareRankedCandidates,
} from './sensitivity.js';
import { resolveRankingWeights } from './weights.js';

const HEURISTIC_DISCLAIMER =
  'Phase 10.4 scores are bounded deterministic heuristics (0-10) over static descriptor metadata and supplied DTOs. They never prove runtime visual quality, DOM accessibility, or live upstream package maintenance.';

function aggregateConfidence(
  evals: ReadonlyArray<{ confidence: RequirementConfidence; effectiveWeight: number }>,
): RequirementConfidence {
  const rank: Record<RequirementConfidence, number> = {
    HIGH: 4,
    MEDIUM: 3,
    LOW: 2,
    UNKNOWN: 1,
  };
  let weighted = 0;
  let wSum = 0;
  for (const e of evals) {
    weighted += rank[e.confidence] * e.effectiveWeight;
    wSum += e.effectiveWeight;
  }
  const avg = wSum > 0 ? weighted / wSum : 1;
  if (avg >= 3.5) return 'HIGH';
  if (avg >= 2.6) return 'MEDIUM';
  if (avg >= 1.8) return 'LOW';
  return 'UNKNOWN';
}

function makeRankingId(payload: unknown): string {
  return `RNK-${sha256(payload).slice(0, 12).toUpperCase()}`;
}

/**
 * Ranks discovered candidates for a single page slot across all 8 mandatory Phase 10.4 criteria.
 * Non-compensable hard gates and provenance checks always execute strictly before scoring.
 */
export function rankSlotCandidates(
  byId: ReadonlyMap<string, ComponentDescriptor>,
  registryId: string,
  registryHash: string,
  rawRequest: RankingSlotRequest,
): ComponentRankingResult {
  assertNoDangerousKeys(rawRequest, 'rankingSlotRequest');
  const parsed = RankingSlotRequestSchema.safeParse(rawRequest);
  if (!parsed.success) {
    throw new UIForgeError({
      code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
      category: ErrorCategory.VALIDATION,
      message: `Invalid RankingSlotRequest: ${parsed.error.issues.map((i) => `${i.path.join('.') || 'root'}: ${i.message}`).join('; ')}`,
      remediationHint: 'Pass a valid Contract 47 RankingSlotRequest payload.',
    });
  }
  const req = parsed.data;

  // Validate weight profile & strict overrides (never silently clamps invalid weights!)
  const weightInfo = resolveRankingWeights(
    req.weightProfile,
    req.weightOverrides,
    req.weightJustification,
  );

  const effectiveDirs =
    req.visualDirectionIds && req.visualDirectionIds.length > 0
      ? req.visualDirectionIds
      : req.designSystemContext?.directionIds;
  const effectiveMotionProhibited = Boolean(
    req.noAnimationRequired ||
    req.designSystemContext?.motionProhibited ||
    req.expectedProvenance?.declaredMotionProhibited,
  );
  const effectiveNoCarousels = Boolean(
    req.noCarousels || req.expectedProvenance?.declaredExclusions?.includes('no-carousels'),
  );

  // Stage 1: Provenance & semantic consistency gate (fail-closed)
  const prov = evaluateUpstreamProvenance({
    actualRegistryHash: registryHash,
    suppliedRegistryHash: req.discoveryResult.registryHash,
    upstream: req.upstreamProvenance,
    expected: req.expectedProvenance,
    designSystem: req.designSystemContext,
    project: req.projectContext,
    slotDirections: effectiveDirs,
    slotMotionProhibited: effectiveMotionProhibited,
    slotExclusions: req.noCarousels ? ['no-carousels'] : [],
  });

  const warnings: string[] = [...prov.warnings, ...req.discoveryResult.queryWarnings];
  if (req.discoveryResult.status === 'CONFLICTING_CONSTRAINTS') {
    warnings.push(
      `Upstream discovery returned CONFLICTING_CONSTRAINTS: ${req.discoveryResult.conflicts.join(' ')}`,
    );
  }

  const finalize = (
    partial: Omit<
      ComponentRankingResult,
      '$schema' | 'rankingVersion' | 'rankingId' | 'rankingHash'
    >,
  ): ComponentRankingResult => {
    const hashInput = {
      slotId: partial.slotId,
      slotRole: partial.slotRole,
      outcome: partial.outcome,
      registryHash: partial.registryHash,
      selectedTopComponentId: partial.selectedTopComponentId,
      effectiveWeights: partial.effectiveWeights,
      ranked: partial.rankedCandidates.map((c) => ({
        id: c.componentId,
        rank: c.rank,
        score: c.totalWeightedScore,
      })),
      eliminated: partial.eliminatedCandidates.map((c) => ({
        id: c.componentId,
        failedGates: c.failedGates,
      })),
      provenanceChecks: partial.provenanceChecks,
      upstream: req.upstreamProvenance ?? null,
    };
    const rankingHash = sha256(hashInput);
    const rankingId = makeRankingId(hashInput);
    const result = ComponentRankingResultSchema.parse({
      ...partial,
      rankingId,
      rankingHash,
    });
    return deepFreeze(result) as ComponentRankingResult;
  };

  if (prov.blocked) {
    return finalize({
      slotId: req.slotId,
      slotRole: req.slotRole,
      ...(req.pageRegion ? { pageRegion: req.pageRegion } : {}),
      required: req.required,
      outcome: 'BLOCKED_PROVENANCE',
      registryId,
      registryHash,
      weightProfile: weightInfo.profile,
      ...(weightInfo.requestedWeights ? { requestedWeights: weightInfo.requestedWeights } : {}),
      effectiveWeights: weightInfo.effectiveWeights,
      weightJustifications: weightInfo.justifications,
      rankedCandidates: [],
      eliminatedCandidates: [],
      tieAnalysis: {
        isTie: false,
        tieThreshold: req.tieThreshold,
        tiedComponentIds: [],
        resolution: 'Blocked by upstream provenance or semantic consistency gate failure.',
      },
      sensitivityAnalysis: {
        perturbationDelta: req.perturbationDelta,
        stableTopCandidate: true,
        flipTriggers: [],
        notes: ['Not evaluated because upstream provenance check failed.'],
      },
      provenanceChecks: prov.checks,
      warnings,
      abstentionReason: prov.checks
        .filter((c) => !c.passed)
        .map((c) => `[${c.gateId}] ${c.evidence}`)
        .join(' '),
      heuristicDisclaimer: HEURISTIC_DISCLAIMER,
      determinismNote: 'Deterministic SHA-256 rankingHash with ASCII ID tie-break.',
    });
  }

  // Stage 2: Collect unique candidate pool from discoveryResult (+ lockedComponentId if present)
  const discById = new Map<string, DiscoveryMatch>();
  const candidatePool: ComponentDescriptor[] = [];
  const seen = new Set<string>();

  for (const dm of req.discoveryResult.matches) {
    const id = dm.descriptor.id;
    discById.set(id, dm);
    const live = byId.get(id);
    if (!live) {
      warnings.push(`Discovery match '${id}' does not exist in active ComponentRegistry; skipped.`);
      continue;
    }
    if (!seen.has(id)) {
      seen.add(id);
      candidatePool.push(live);
    }
  }
  if (req.lockedComponentId && !seen.has(req.lockedComponentId)) {
    const locked = byId.get(req.lockedComponentId);
    if (locked) {
      seen.add(locked.id);
      candidatePool.push(locked);
      warnings.push(
        `Locked brownfield component '${locked.id}' added to candidate evaluation pool explicitly.`,
      );
    } else {
      warnings.push(`Locked component '${req.lockedComponentId}' not found in active registry.`);
    }
  }

  if (candidatePool.length === 0) {
    const outcome: RankingOutcomeStatus =
      req.discoveryResult.status === 'INSUFFICIENT_QUERY_CONTEXT'
        ? 'INSUFFICIENT_CONTEXT'
        : 'NO_VIABLE_CANDIDATES';
    return finalize({
      slotId: req.slotId,
      slotRole: req.slotRole,
      ...(req.pageRegion ? { pageRegion: req.pageRegion } : {}),
      required: req.required,
      outcome,
      registryId,
      registryHash,
      weightProfile: weightInfo.profile,
      ...(weightInfo.requestedWeights ? { requestedWeights: weightInfo.requestedWeights } : {}),
      effectiveWeights: weightInfo.effectiveWeights,
      weightJustifications: weightInfo.justifications,
      rankedCandidates: [],
      eliminatedCandidates: [],
      tieAnalysis: {
        isTie: false,
        tieThreshold: req.tieThreshold,
        tiedComponentIds: [],
        resolution: 'Zero candidates received from discovery result.',
      },
      sensitivityAnalysis: {
        perturbationDelta: req.perturbationDelta,
        stableTopCandidate: true,
        flipTriggers: [],
        notes: ['No candidates available for weight perturbation.'],
      },
      provenanceChecks: prov.checks,
      warnings,
      abstentionReason:
        outcome === 'INSUFFICIENT_CONTEXT'
          ? 'Upstream discovery reported INSUFFICIENT_QUERY_CONTEXT.'
          : 'Zero eligible candidates returned by discovery; cannot rank.',
      heuristicDisclaimer: HEURISTIC_DISCLAIMER,
      determinismNote: 'Deterministic SHA-256 rankingHash with ASCII ID tie-break.',
    });
  }

  // Stage 3: Non-compensable hard gates FIRST, then independent 8-criterion evaluation
  const installedDeps = new Set(
    (req.projectContext?.installedDependencies ?? []).map((p) => p.trim().toLowerCase()),
  );

  const eligibleRaw: RankedComponentCandidate[] = [];
  const eliminated: RankedComponentCandidate[] = [];

  for (const d of candidatePool) {
    const dm = discById.get(d.id);
    const gateRes = evaluateCandidateHardGates(
      d,
      req,
      installedDeps,
      effectiveMotionProhibited,
      effectiveNoCarousels,
    );
    const criterionEvaluations = evaluateEightCriteria(
      d,
      req,
      dm,
      weightInfo.effectiveWeights,
      installedDeps,
    );
    const totalWeightedScore =
      Math.round(
        criterionEvaluations.reduce((acc, item) => acc + item.weightedContribution, 0) * 10000,
      ) / 10000;
    const missingEvidence = [...new Set(criterionEvaluations.flatMap((e) => e.missingEvidence))];
    const tradeOffs = criterionEvaluations
      .filter((e) => e.negativeFactors.length > 0)
      .map((e) => `${e.criterion}: ${e.negativeFactors[0]}`);
    const confidence = aggregateConfidence(criterionEvaluations);

    const record: RankedComponentCandidate = {
      componentId: d.id,
      name: d.name,
      primaryCategory: d.primaryCategory,
      availabilityStatus: d.availabilityStatus,
      eligible: gateRes.passed,
      totalWeightedScore: gateRes.passed ? totalWeightedScore : 0,
      ...(dm ? { discoveryRelevanceScore: dm.score.totalScore, discoveryRank: dm.rank } : {}),
      overallConfidence: confidence,
      hardGates: gateRes.gates,
      failedGates: gateRes.failedGates,
      criterionEvaluations,
      conditions: gateRes.conditions,
      missingEvidence,
      tradeOffs,
      selectionSummary: gateRes.passed
        ? `Eligible (${totalWeightedScore.toFixed(2)}/10, confidence ${confidence})${gateRes.conditions.length > 0 ? ' with explicit conditions' : ''}.`
        : `Eliminated by hard gate(s) [${gateRes.failedGates.join(', ')}] before weighted scoring.`,
    };

    if (gateRes.passed) eligibleRaw.push(record);
    else eliminated.push(record);
  }

  // Stage 4: Deterministic ordering & discovery rank-delta reporting
  eligibleRaw.sort(compareRankedCandidates);
  const rankedAll: RankedComponentCandidate[] = eligibleRaw.map((c, idx) => {
    const rank = idx + 1;
    return {
      ...c,
      rank,
      ...(c.discoveryRank !== undefined ? { rankDeltaFromDiscovery: c.discoveryRank - rank } : {}),
    };
  });
  const eliminatedSorted = eliminated.sort((a, b) =>
    a.componentId < b.componentId ? -1 : a.componentId > b.componentId ? 1 : 0,
  );
  const limited = req.maxRanked ? rankedAll.slice(0, req.maxRanked) : rankedAll;

  // Stage 5: Tie analysis, sensitivity analysis & honest outcome selection
  const tieAnalysis = analyzeRankingTie(rankedAll, req.tieThreshold);
  const sensitivityAnalysis = analyzeRankingSensitivity(
    rankedAll,
    weightInfo.effectiveWeights,
    req.perturbationDelta,
  );

  let outcome: RankingOutcomeStatus;
  let abstentionReason: string | undefined;
  let selectedTopComponentId: string | undefined;

  if (rankedAll.length === 0) {
    outcome = 'NO_VIABLE_CANDIDATES';
    abstentionReason = `All ${eliminatedSorted.length} candidate(s) failed non-compensable hard gates.`;
  } else if (req.lockedComponentId) {
    const lockedMatch = rankedAll.find((c) => c.componentId === req.lockedComponentId);
    if (!lockedMatch) {
      outcome = 'NO_VIABLE_CANDIDATES';
      abstentionReason = `Locked brownfield component '${req.lockedComponentId}' failed non-compensable hard gates.`;
    } else {
      selectedTopComponentId = lockedMatch.componentId;
      outcome = lockedMatch.conditions.length > 0 ? 'RANKED_WITH_CONDITIONS' : 'RANKED';
    }
  } else if (tieAnalysis.isTie) {
    outcome = 'TIE_REQUIRES_APPROVAL';
    abstentionReason = tieAnalysis.resolution;
  } else {
    selectedTopComponentId = rankedAll[0]!.componentId;
    const hasCond =
      rankedAll[0]!.conditions.length > 0 ||
      req.upstreamProvenance?.ddrOutcome === 'SELECTED_WITH_CONDITIONS' ||
      !sensitivityAnalysis.stableTopCandidate;
    outcome = hasCond ? 'RANKED_WITH_CONDITIONS' : 'RANKED';
  }

  return finalize({
    slotId: req.slotId,
    slotRole: req.slotRole,
    ...(req.pageRegion ? { pageRegion: req.pageRegion } : {}),
    required: req.required,
    outcome,
    registryId,
    registryHash,
    ...(selectedTopComponentId ? { selectedTopComponentId } : {}),
    weightProfile: weightInfo.profile,
    ...(weightInfo.requestedWeights ? { requestedWeights: weightInfo.requestedWeights } : {}),
    effectiveWeights: weightInfo.effectiveWeights,
    weightJustifications: weightInfo.justifications,
    rankedCandidates: limited,
    eliminatedCandidates: eliminatedSorted,
    tieAnalysis,
    sensitivityAnalysis,
    provenanceChecks: prov.checks,
    warnings,
    ...(abstentionReason ? { abstentionReason } : {}),
    heuristicDisclaimer: HEURISTIC_DISCLAIMER,
    determinismNote: 'Deterministic SHA-256 rankingHash with ASCII ID tie-break.',
  });
}

/**
 * Ranks candidate slates independently for every requested page slot.
 */
export function rankPageSlots(
  byId: ReadonlyMap<string, ComponentDescriptor>,
  registryId: string,
  registryHash: string,
  requests: ReadonlyArray<RankingSlotRequest>,
): MultiSlotRankingResult {
  if (requests.length === 0) {
    throw new UIForgeError({
      code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
      category: ErrorCategory.VALIDATION,
      message: 'rankPageSlots requires at least one RankingSlotRequest.',
      remediationHint: 'Provide one or more page slot ranking requests.',
    });
  }
  const seenSlots = new Set<string>();
  const slotRankings: ComponentRankingResult[] = [];
  for (const r of requests) {
    if (seenSlots.has(r.slotId)) {
      throw new UIForgeError({
        code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
        category: ErrorCategory.VALIDATION,
        message: `Duplicate slotId '${r.slotId}' in rankPageSlots.`,
        remediationHint: 'Assign a unique slotId to every page slot.',
      });
    }
    seenSlots.add(r.slotId);
    slotRankings.push(rankSlotCandidates(byId, registryId, registryHash, r));
  }

  const blockedSlots = slotRankings
    .filter((s) => s.outcome === 'BLOCKED_PROVENANCE')
    .map((s) => s.slotId);
  const noViableSlots = slotRankings
    .filter((s) => s.outcome === 'NO_VIABLE_CANDIDATES' || s.outcome === 'INSUFFICIENT_CONTEXT')
    .map((s) => s.slotId);
  const tiedSlots = slotRankings
    .filter((s) => s.outcome === 'TIE_REQUIRES_APPROVAL')
    .map((s) => s.slotId);

  const warnings: string[] = [];
  if (blockedSlots.length > 0)
    warnings.push(`Blocked provenance slot(s): ${blockedSlots.join(', ')}.`);
  if (noViableSlots.length > 0)
    warnings.push(`Slots with no viable candidates: ${noViableSlots.join(', ')}.`);
  if (tiedSlots.length > 0)
    warnings.push(`Slots with unresolved ties requiring approval: ${tiedSlots.join(', ')}.`);

  const rankingSetHash = sha256({
    registryHash,
    slotHashes: slotRankings.map((s) => ({ slotId: s.slotId, hash: s.rankingHash })),
  });

  const out = MultiSlotRankingResultSchema.parse({
    rankingSetHash,
    registryId,
    registryHash,
    slotRankings,
    blockedSlots,
    noViableSlots,
    tiedSlots,
    warnings,
  });
  return deepFreeze(out) as MultiSlotRankingResult;
}
