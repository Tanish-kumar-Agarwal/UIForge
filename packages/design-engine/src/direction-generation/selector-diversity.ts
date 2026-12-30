import type {
  DesignContext,
  DirectionCompatibilityAssessment,
  ExcludedDirectionNote,
  ProductSpecification,
  ProjectAnalysisResult,
  VisualDirectionHybrid,
  VisualDirectionId,
  VisualDirectionProfile,
} from '@uiforge/contracts';
import {
  type VisualDirectionRegistry,
  computeNormalizedDirectionDistance,
} from '../visual-directions/registry.js';

export interface CandidateBlueprint {
  approach: 'SINGLE_DIRECTION' | 'HYBRID_DIRECTION';
  primary: VisualDirectionProfile;
  secondary?: VisualDirectionProfile;
  hybrid?: VisualDirectionHybrid;
  assessment: DirectionCompatibilityAssessment;
}

export interface SelectionOutcome {
  gateStatus: 'READY' | 'NO_VIABLE_CANDIDATES' | 'INSUFFICIENT_CONTEXT';
  isProvisionalUnknownDomain?: boolean;
  blueprints: CandidateBlueprint[];
  excludedOrDeferred: ExcludedDirectionNote[];
  insufficientInformation: string[];
  conflictingConstraints: string[];
}

const MIN_HYBRID_DISTINCT_DISTANCE = 0.16;

function isTrulyContextStarved(context: DesignContext): boolean {
  const d = context.dimensions;
  return (
    d.industry.isUnconventionalOrUnknown &&
    d.brandIdentity.status === 'UNKNOWN' &&
    d.audience.status === 'UNRESOLVED' &&
    d.contentVolume.tier === 'UNKNOWN' &&
    d.interactionComplexity.tier === 'UNKNOWN'
  );
}

function collectInsufficientInfo(context: DesignContext): string[] {
  const notes: string[] = [];
  const d = context.dimensions;
  if (d.industry.isUnconventionalOrUnknown) {
    notes.push('Product domain/industry is unclassified; domain trust rules remain tentative.');
  }
  if (d.brandIdentity.status === 'UNKNOWN') {
    notes.push(
      'Brand personality and visual preferences are unstated; candidates remain exploratory and avoid committing arbitrary palettes.',
    );
  }
  if (d.audience.status === 'UNRESOLVED') {
    notes.push('Target audience roles, expertise, and devices are unresolved.');
  }
  if (d.productMaturity.stage === 'UNKNOWN') {
    notes.push('Product lifecycle maturity is UNKNOWN; token-layer depth remains tentative.');
  }
  if (d.contentVolume.tier === 'UNKNOWN') {
    notes.push(
      'Content volume and entity scale are unconfirmed; grid density assumptions are provisional.',
    );
  }
  if (d.conversionGoal.status === 'UNRESOLVED') {
    notes.push(
      'Primary user/business outcome is unstated; call-to-action emphasis remains general.',
    );
  }
  if (d.interactionComplexity.tier === 'UNKNOWN') {
    notes.push(
      'Active interactive workflows are unspecified; state and navigation complexity are provisional.',
    );
  }
  if (d.existingVisualIdentity.coverageStatus === 'PARTIAL') {
    notes.push(
      d.existingVisualIdentity.coverageWarning ??
        'Phase 06 brownfield scan was PARTIAL; existing tokens or fonts may be incomplete.',
    );
  }
  return notes;
}

function minDistanceToPicked(
  candidateProfile: VisualDirectionProfile,
  picked: CandidateBlueprint[],
): number {
  if (picked.length === 0) return 1;
  let min = Infinity;
  for (const existing of picked) {
    const existingDims = existing.hybrid?.blendedDimensions ?? existing.primary.dimensions;
    const { normalizedDistance } = computeNormalizedDirectionDistance(
      candidateProfile.dimensions,
      existingDims,
    );
    if (normalizedDistance < min) min = normalizedDistance;
  }
  return min;
}

function scannabilityBonus(
  candidateProfile: VisualDirectionProfile,
  picked: CandidateBlueprint[],
): number {
  const usedFocuses = new Set(picked.map((p) => p.primary.dimensions.contentScannabilityFocus));
  return usedFocuses.has(candidateProfile.dimensions.contentScannabilityFocus) ? 0 : 0.08;
}

function rankViableAnchorOrder(
  viable: Array<{ profile: VisualDirectionProfile; assessment: DirectionCompatibilityAssessment }>,
  context: DesignContext,
): Array<{ profile: VisualDirectionProfile; assessment: DirectionCompatibilityAssessment }> {
  const desiredFocus =
    context.dimensions.contentVolume.densityExpectation === 'DENSE'
      ? 'DATA_SCANNING'
      : context.dimensions.industry.primaryIndustry === 'editorial'
        ? 'READING_IMMERSION'
        : context.dimensions.interactionComplexity.tier === 'HIGH' ||
            context.dimensions.interactionComplexity.tier === 'CRITICAL'
          ? 'TASK_EXECUTION'
          : 'DISCOVERY_EXPLORATION';

  const brandLower = context.dimensions.brandIdentity.personalityAttributes.join(' ').toLowerCase();

  return [...viable].sort((a, b) => {
    const aBrandHit = brandLower && brandLower.includes(a.profile.slug.split('-')[0]!) ? 1 : 0;
    const bBrandHit = brandLower && brandLower.includes(b.profile.slug.split('-')[0]!) ? 1 : 0;
    if (aBrandHit !== bBrandHit) return bBrandHit - aBrandHit;

    const aFocusHit = a.profile.dimensions.contentScannabilityFocus === desiredFocus ? 1 : 0;
    const bFocusHit = b.profile.dimensions.contentScannabilityFocus === desiredFocus ? 1 : 0;
    if (aFocusHit !== bFocusHit) return bFocusHit - aFocusHit;

    return a.profile.id.localeCompare(b.profile.id);
  });
}

function tryBuildCompatibleHybrid(
  anchor: { profile: VisualDirectionProfile; assessment: DirectionCompatibilityAssessment },
  viableMap: Map<VisualDirectionId, VisualDirectionProfile>,
  picked: CandidateBlueprint[],
  registry: VisualDirectionRegistry,
): CandidateBlueprint | undefined {
  const sortedPartners = [...anchor.profile.adaptability.compatibleHybrids].sort((a, b) =>
    a.directionId.localeCompare(b.directionId),
  );
  for (const link of sortedPartners) {
    const secondary = viableMap.get(link.directionId);
    if (!secondary) continue;
    if (secondary.id === anchor.profile.id) continue;

    // Avoid duplicating exact primary-secondary unordered pairs already selected
    const pairKey = [anchor.profile.id, secondary.id].sort().join('+');
    const duplicatePair = picked.some((p) => {
      if (!p.secondary) return false;
      return [p.primary.id, p.secondary.id].sort().join('+') === pairKey;
    });
    if (duplicatePair) continue;

    const hybrid = registry.composeHybrid(anchor.profile.id, secondary.id, {
      secondaryWeight: 0.3,
    });
    if (hybrid.compatibilityStatus !== 'COMPATIBLE') continue;

    const tooClose = picked.some((existing) => {
      const existingDims = existing.hybrid?.blendedDimensions ?? existing.primary.dimensions;
      const { normalizedDistance } = computeNormalizedDirectionDistance(
        hybrid.blendedDimensions,
        existingDims,
      );
      return normalizedDistance < MIN_HYBRID_DISTINCT_DISTANCE;
    });
    if (tooClose) continue;

    return {
      approach: 'HYBRID_DIRECTION',
      primary: anchor.profile,
      secondary,
      hybrid,
      assessment: anchor.assessment,
    };
  }
  return undefined;
}

/**
 * Selects up to `targetCount` genuinely viable, structurally distinct candidate blueprints
 * strictly from Phase 08.1 directions compatible with Phase 08.2 context & Phase 07 constraints.
 *
 * Guarantees:
 * - Never fabricates UNSUITABLE or CAUTION filler just to hit `targetCount`.
 * - Stops immediately with NO_VIABLE_CANDIDATES when CRITICAL blocking conflicts exist.
 * - Stops immediately with INSUFFICIENT_CONTEXT when scan failed/0-files or context is empty.
 * - Deterministically maximizes composition/hierarchy/density/interaction/philosophy diversity.
 */
export function selectDiverseCandidateBlueprints(params: {
  spec: ProductSpecification;
  context: DesignContext;
  registry: VisualDirectionRegistry;
  projectAnalysis?: ProjectAnalysisResult;
  targetCount: number;
  allowHybrids: boolean;
}): SelectionOutcome {
  const { spec, context, registry, projectAnalysis, targetCount, allowHybrids } = params;

  const insufficientInformation = collectInsufficientInfo(context);
  const criticalConflicts = context.crossDimensionAnalysis.conflicts.filter(
    (c) => c.severity === 'CRITICAL',
  );
  const conflictingConstraints = criticalConflicts.map((c) => `[${c.id}] ${c.summary}`);

  // Detect mutually exclusive dual-theme prohibitions cleanly before blueprint synthesis
  const avoidCorpus = [
    ...context.dimensions.brandIdentity.explicitAvoidances,
    ...context.preservedConstraints.explicitExclusions,
  ]
    .join(' | ')
    .toLowerCase();
  const intentLower = spec.productContext.originalUserIntent.toLowerCase();
  const prohibitsDark =
    /\bdark(?:\s+mode|\s+theme)?\b/.test(avoidCorpus) ||
    /\b(?:no|never|neither|avoid|forbid|prohibit|exclude|without)\b[^|.]{0,25}\bdark(?:\s+mode|\s+theme)?\b|\bdark(?:\s+mode|\s+theme)?\s+(?:prohibited|forbidden|banned|excluded|not\s+allowed)\b/.test(
      intentLower,
    );
  const prohibitsLight =
    /\blight(?:\s+mode|\s+theme)?\b/.test(avoidCorpus) ||
    /\b(?:no|never|neither|avoid|forbid|prohibit|exclude|without)\b[^|.]{0,25}\blight(?:\s+mode|\s+theme)?\b|\blight(?:\s+mode|\s+theme)?\s+(?:prohibited|forbidden|banned|excluded|not\s+allowed)\b/.test(
      intentLower,
    );

  const assessments = registry.assessCompatibility(spec, { projectAnalysis });
  const excludedOrDeferred: ExcludedDirectionNote[] = [];

  if (prohibitsDark && prohibitsLight) {
    for (const a of assessments) {
      excludedOrDeferred.push({
        directionId: a.directionId,
        name: a.name,
        fit: a.fit,
        reason:
          'Blocked by contradictory theme exclusions: both dark mode and light mode are prohibited, leaving zero valid theme modes.',
      });
    }
    return {
      gateStatus: 'NO_VIABLE_CANDIDATES',
      blueprints: [],
      excludedOrDeferred,
      insufficientInformation,
      conflictingConstraints: [
        ...conflictingConstraints,
        'Contradictory theme exclusions: both dark mode and light mode are prohibited, leaving zero valid theme modes.',
      ],
    };
  }

  // Hard gate 1: FAILED or 0-file brownfield scan leaves visual context unusable
  if (
    projectAnalysis &&
    (projectAnalysis.analysis.status === 'FAILED' ||
      projectAnalysis.analysis.coverage.totalFilesScanned === 0)
  ) {
    for (const a of assessments) {
      excludedOrDeferred.push({
        directionId: a.directionId,
        name: a.name,
        fit: a.fit,
        reason: 'Deferred because Phase 06 brownfield analysis failed or scanned zero files.',
      });
    }
    return {
      gateStatus: 'INSUFFICIENT_CONTEXT',
      blueprints: [],
      excludedOrDeferred,
      insufficientInformation: [
        ...insufficientInformation,
        `Phase 06 scan status is '${projectAnalysis.analysis.status}' with ${projectAnalysis.analysis.coverage.totalFilesScanned} file(s) scanned; rerun analyzer before generating brownfield directions.`,
      ],
      conflictingConstraints,
    };
  }

  // Hard gate 2: CRITICAL cross-dimension conflicts block honest generation
  if (criticalConflicts.length > 0) {
    for (const a of assessments) {
      excludedOrDeferred.push({
        directionId: a.directionId,
        name: a.name,
        fit: a.fit,
        reason: `Blocked by CRITICAL conflict(s): ${criticalConflicts.map((c) => c.id).join(', ')}.`,
      });
    }
    return {
      gateStatus: 'NO_VIABLE_CANDIDATES',
      blueprints: [],
      excludedOrDeferred,
      insufficientInformation,
      conflictingConstraints,
    };
  }

  // Hard gate 3: Truly empty context with zero product signal
  if (isTrulyContextStarved(context)) {
    for (const a of assessments) {
      excludedOrDeferred.push({
        directionId: a.directionId,
        name: a.name,
        fit: a.fit,
        reason:
          'Deferred because product domain, brand, audience, content, and workflows are all unknown.',
      });
    }
    return {
      gateStatus: 'INSUFFICIENT_CONTEXT',
      blueprints: [],
      excludedOrDeferred,
      insufficientInformation: [
        ...insufficientInformation,
        'Insufficient product context to propose defensible visual directions without guessing.',
      ],
      conflictingConstraints,
    };
  }

  const viable: Array<{
    profile: VisualDirectionProfile;
    assessment: DirectionCompatibilityAssessment;
  }> = [];
  const provisionalNeutral: Array<{
    profile: VisualDirectionProfile;
    assessment: DirectionCompatibilityAssessment;
  }> = [];

  for (const a of assessments) {
    const profile = registry.get(a.directionId);
    if (!profile) continue;
    if (a.fit === 'SUITABLE' || a.fit === 'CONDITIONAL_BROWNFIELD') {
      viable.push({ profile, assessment: a });
    } else if (
      context.dimensions.industry.isUnconventionalOrUnknown &&
      a.fit === 'CAUTION' &&
      a.preservesUserConstraints &&
      a.themeCompatible
    ) {
      // Unclassified/unconventional domains receive neutral 'CAUTION' from Phase 08.1
      // rather than 'UNSUITABLE'; keep constraint-preserving options available provisionally.
      provisionalNeutral.push({ profile, assessment: a });
    } else {
      excludedOrDeferred.push({
        directionId: a.directionId,
        name: a.name,
        fit: a.fit,
        reason:
          a.warnings[0] ??
          a.reasons[0] ??
          `Direction marked '${a.fit}' against current context and constraints.`,
      });
    }
  }

  const isProvisionalUnknownDomain = viable.length === 0 && provisionalNeutral.length > 0;
  const activePool = isProvisionalUnknownDomain ? provisionalNeutral : viable;

  if (activePool.length === 0) {
    return {
      gateStatus: 'NO_VIABLE_CANDIDATES',
      blueprints: [],
      excludedOrDeferred,
      insufficientInformation,
      conflictingConstraints: [
        ...conflictingConstraints,
        'Zero registered visual directions satisfied all current product, theme, and avoidance constraints.',
      ],
    };
  }

  // If non-empty viable directions existed, move unused neutral directions into excludedOrDeferred
  if (!isProvisionalUnknownDomain) {
    for (const n of provisionalNeutral) {
      excludedOrDeferred.push({
        directionId: n.profile.id,
        name: n.profile.name,
        fit: n.assessment.fit,
        reason: n.assessment.reasons[0] ?? 'Neutral direction deferred in favor of suitable pool.',
      });
    }
  }

  const viableMap = new Map<VisualDirectionId, VisualDirectionProfile>(
    activePool.map((v) => [v.profile.id, v.profile]),
  );

  // Pick first anchor deterministically based on brand/scannability alignment
  const ordered = rankViableAnchorOrder(activePool, context);
  const first = ordered[0]!;
  const remaining = ordered.slice(1);
  const picked: CandidateBlueprint[] = [
    {
      approach: 'SINGLE_DIRECTION',
      primary: first.profile,
      assessment: first.assessment,
    },
  ];

  // Greedy max-min structural distance selection across the remaining pool
  while (picked.length < targetCount && remaining.length > 0) {
    let bestIdx = 0;
    let bestScore = -1;

    for (let i = 0; i < remaining.length; i++) {
      const candidate = remaining[i]!;
      const score =
        minDistanceToPicked(candidate.profile, picked) +
        scannabilityBonus(candidate.profile, picked);
      const currentBest = remaining[bestIdx]!;
      if (
        score > bestScore + 1e-6 ||
        (Math.abs(score - bestScore) <= 1e-6 &&
          candidate.profile.id.localeCompare(currentBest.profile.id) < 0)
      ) {
        bestScore = score;
        bestIdx = i;
      }
    }

    const [chosen] = remaining.splice(bestIdx, 1);
    if (!chosen) break;

    // On the 3rd slot (when pool allows), prefer a bounded COMPATIBLE hybrid if it preserves separation
    const tryHybrid = allowHybrids && picked.length >= 2 && activePool.length >= 3;
    const hybridBlueprint = tryHybrid
      ? tryBuildCompatibleHybrid(chosen, viableMap, picked, registry)
      : undefined;

    picked.push(
      hybridBlueprint ?? {
        approach: 'SINGLE_DIRECTION',
        primary: chosen.profile,
        assessment: chosen.assessment,
      },
    );
  }

  for (const leftover of remaining) {
    excludedOrDeferred.push({
      directionId: leftover.profile.id,
      name: leftover.profile.name,
      fit: leftover.assessment.fit,
      reason: `Viable alternative deferred to maintain a focused set of ${picked.length} structurally distinct candidate(s).`,
    });
  }

  return {
    gateStatus: 'READY',
    isProvisionalUnknownDomain,
    blueprints: picked,
    excludedOrDeferred: excludedOrDeferred.sort((a, b) =>
      a.directionId.localeCompare(b.directionId),
    ),
    insufficientInformation: isProvisionalUnknownDomain
      ? [
          ...insufficientInformation,
          'Domain category is unclassified (unknown); candidates are drawn provisionally from constraint-preserving neutral directions — confirm primary sector before locking visual direction.',
        ]
      : insufficientInformation,
    conflictingConstraints,
  };
}
