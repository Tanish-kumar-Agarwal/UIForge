import type {
  RankedComponentCandidate,
  RankingCriterionKey,
  RankingSensitivityAnalysis,
  RankingTieAnalysis,
  RankingWeights,
} from '@uiforge/contracts';
import { RANKING_CRITERION_KEYS, normalizeWeights } from './weights.js';

function asciiCompare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function compareRankedCandidates(
  a: RankedComponentCandidate,
  b: RankedComponentCandidate,
): number {
  if (b.totalWeightedScore !== a.totalWeightedScore) {
    return b.totalWeightedScore - a.totalWeightedScore;
  }
  const discA = a.discoveryRelevanceScore ?? 0;
  const discB = b.discoveryRelevanceScore ?? 0;
  if (discB !== discA) return discB - discA;
  return asciiCompare(a.componentId, b.componentId);
}

export function recomputeWeightedScore(
  candidate: RankedComponentCandidate,
  weights: RankingWeights,
): number {
  let total = 0;
  for (const evalItem of candidate.criterionEvaluations) {
    total += evalItem.score * weights[evalItem.criterion];
  }
  return Math.round(total * 10000) / 10000;
}

export function analyzeRankingTie(
  ranked: ReadonlyArray<RankedComponentCandidate>,
  tieThreshold: number,
): RankingTieAnalysis {
  if (ranked.length <= 1) {
    return {
      isTie: false,
      tieThreshold,
      tiedComponentIds: [],
      resolution:
        ranked.length === 1
          ? 'Single eligible candidate; no tie exists.'
          : 'No eligible candidates available.',
    };
  }
  const topScore = ranked[0]!.totalWeightedScore;
  const tied = ranked.filter((c) => Math.abs(topScore - c.totalWeightedScore) <= tieThreshold);
  if (tied.length > 1) {
    return {
      isTie: true,
      tieThreshold,
      tiedComponentIds: tied.map((c) => c.componentId),
      resolution: `${tied.length} candidates fall within tieThreshold (${tieThreshold.toFixed(2)}) of top score ${topScore.toFixed(2)}; explicit approval or additional slot constraints recommended.`,
    };
  }
  return {
    isTie: false,
    tieThreshold,
    tiedComponentIds: [],
    resolution: `Top candidate '${ranked[0]!.componentId}' leads runner-up '${ranked[1]!.componentId}' by ${(topScore - ranked[1]!.totalWeightedScore).toFixed(2)} points (> tieThreshold ${tieThreshold.toFixed(2)}).`,
  };
}

export function analyzeRankingSensitivity(
  ranked: ReadonlyArray<RankedComponentCandidate>,
  baseWeights: RankingWeights,
  perturbationDelta: number,
): RankingSensitivityAnalysis {
  if (ranked.length <= 1) {
    return {
      perturbationDelta,
      stableTopCandidate: true,
      flipTriggers: [],
      notes: ['Zero or one eligible candidate; weight perturbation cannot change ordering.'],
    };
  }
  const baselineTopId = ranked[0]!.componentId;
  const flipTriggers: Array<{
    criterion: RankingCriterionKey;
    direction: 'UP' | 'DOWN';
    newTopComponentId: string;
  }> = [];

  for (const criterion of RANKING_CRITERION_KEYS) {
    for (const direction of ['UP', 'DOWN'] as const) {
      const perturbed = { ...baseWeights };
      const delta = direction === 'UP' ? perturbationDelta : -perturbationDelta;
      perturbed[criterion] = Math.max(0, perturbed[criterion] + delta);
      const totalPos = Object.values(perturbed).reduce((s, v) => s + v, 0);
      if (totalPos <= 0) continue;
      const norm = normalizeWeights(perturbed);
      let bestId = ranked[0]!.componentId;
      let bestScore = -1;
      for (const c of ranked) {
        const sc = recomputeWeightedScore(c, norm);
        if (sc > bestScore || (sc === bestScore && asciiCompare(c.componentId, bestId) < 0)) {
          bestScore = sc;
          bestId = c.componentId;
        }
      }
      if (bestId !== baselineTopId) {
        flipTriggers.push({
          criterion,
          direction,
          newTopComponentId: bestId,
        });
      }
    }
  }

  return {
    perturbationDelta,
    stableTopCandidate: flipTriggers.length === 0,
    flipTriggers,
    notes:
      flipTriggers.length === 0
        ? [
            `Top candidate '${baselineTopId}' remained stable under +/-${perturbationDelta.toFixed(2)} perturbation on all 8 criteria.`,
          ]
        : [
            `Top candidate '${baselineTopId}' flipped under ${flipTriggers.length} +/-${perturbationDelta.toFixed(2)} weight perturbation(s).`,
          ],
  };
}
