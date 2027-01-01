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

