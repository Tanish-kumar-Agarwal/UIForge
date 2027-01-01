import {
  ErrorCategory,
  ErrorCode,
  UIForgeError,
  type RankingCriterionKey,
  type RankingWeightProfileId,
  type RankingWeights,
} from '@uiforge/contracts';

export const RANKING_CRITERION_KEYS: ReadonlyArray<RankingCriterionKey> = Object.freeze([
  'functionalSuitability',
  'designCompatibility',
  'technicalCompatibility',
  'accessibility',
  'responsiveness',
  'customization',
  'dependencyCost',
  'maintenanceStatus',
]);

/**
 * Authoritative default weight distribution (sum = 1.00).
 */
export const DEFAULT_RANKING_WEIGHTS: Readonly<RankingWeights> = Object.freeze({
  functionalSuitability: 0.25,
  designCompatibility: 0.15,
  technicalCompatibility: 0.15,
  accessibility: 0.15,
  responsiveness: 0.1,
  customization: 0.08,
  dependencyCost: 0.07,
  maintenanceStatus: 0.05,
});

export const WEIGHT_PROFILES: Readonly<
  Record<Exclude<RankingWeightProfileId, 'CUSTOM_OVERRIDE'>, Readonly<RankingWeights>>
> = Object.freeze({
  DEFAULT: DEFAULT_RANKING_WEIGHTS,
  OPERATIONAL_DATA_HEAVY: Object.freeze({
    functionalSuitability: 0.26,
    designCompatibility: 0.1,
    technicalCompatibility: 0.18,
    accessibility: 0.16,
    responsiveness: 0.1,
    customization: 0.06,
    dependencyCost: 0.08,
    maintenanceStatus: 0.06,
  }),
  EDITORIAL_MARKETING: Object.freeze({
    functionalSuitability: 0.2,
    designCompatibility: 0.26,
    technicalCompatibility: 0.1,
    accessibility: 0.15,
    responsiveness: 0.12,
    customization: 0.09,
    dependencyCost: 0.04,
    maintenanceStatus: 0.04,
  }),
  MOBILE_FIRST_CONSUMER: Object.freeze({
    functionalSuitability: 0.22,
    designCompatibility: 0.14,
    technicalCompatibility: 0.12,
    accessibility: 0.16,
    responsiveness: 0.2,
    customization: 0.05,
    dependencyCost: 0.07,
    maintenanceStatus: 0.04,
  }),
  STRICT_ACCESSIBILITY: Object.freeze({
    functionalSuitability: 0.2,
    designCompatibility: 0.1,
    technicalCompatibility: 0.12,
    accessibility: 0.3,
    responsiveness: 0.1,
    customization: 0.06,
    dependencyCost: 0.06,
    maintenanceStatus: 0.06,
  }),
  ZERO_DEPENDENCY_BROWNFIELD: Object.freeze({
    functionalSuitability: 0.22,
    designCompatibility: 0.12,
    technicalCompatibility: 0.22,
    accessibility: 0.14,
    responsiveness: 0.08,
    customization: 0.08,
    dependencyCost: 0.09,
    maintenanceStatus: 0.05,
  }),
});

export interface ResolvedRankingWeights {
  profile: RankingWeightProfileId;
  requestedWeights?: RankingWeights;
  effectiveWeights: RankingWeights;
  justifications: Record<RankingCriterionKey, string>;
}

const VALID_KEY_SET = new Set<string>(RANKING_CRITERION_KEYS);

