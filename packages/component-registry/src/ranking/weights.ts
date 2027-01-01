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

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

/**
 * Normalizes a strictly validated positive weight vector to sum to 1.0000.
 * Never clamps invalid, negative, non-finite, unknown, or all-zero weights.
 */
export function normalizeWeights(raw: RankingWeights): RankingWeights {
  let sum = 0;
  for (const key of RANKING_CRITERION_KEYS) {
    const val = raw[key];
    if (typeof val !== 'number' || !Number.isFinite(val) || val < 0) {
      throw new UIForgeError({
        code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
        category: ErrorCategory.VALIDATION,
        message: `Invalid weight for '${key}': expected a finite non-negative number, got ${String(val)}.`,
        remediationHint:
          'Provide finite numbers >= 0 for all ranking criteria; invalid weights are never silently clamped.',
      });
    }
    sum += val;
  }
  if (sum <= 0) {
    throw new UIForgeError({
      code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
      category: ErrorCategory.VALIDATION,
      message: 'All-zero weight vector rejected: total weight sum must be strictly positive.',
      remediationHint: 'Assign a positive weight to at least one ranking criterion.',
    });
  }

  const normalized = {} as Record<RankingCriterionKey, number>;
  let acc = 0;
  for (let i = 0; i < RANKING_CRITERION_KEYS.length; i++) {
    const key = RANKING_CRITERION_KEYS[i]!;
    if (i === RANKING_CRITERION_KEYS.length - 1) {
      normalized[key] = round4(Math.max(0, 1 - acc));
    } else {
      const v = round4(raw[key] / sum);
      normalized[key] = v;
      acc += v;
    }
  }
  return normalized;
}

export function resolveRankingWeights(
  profile: RankingWeightProfileId,
  rawOverrides: Record<string, unknown> | undefined,
  justification?: string,
): ResolvedRankingWeights {
  const baseProfileKey = profile === 'CUSTOM_OVERRIDE' ? 'DEFAULT' : profile;
  const base = WEIGHT_PROFILES[baseProfileKey];

  let merged: RankingWeights = { ...base };
  let requestedWeights: RankingWeights | undefined;
  let effectiveProfile: RankingWeightProfileId = profile;

  if (rawOverrides !== undefined) {
    if (rawOverrides === null || typeof rawOverrides !== 'object' || Array.isArray(rawOverrides)) {
      throw new UIForgeError({
        code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
        category: ErrorCategory.VALIDATION,
        message:
          'weightOverrides must be a plain object mapping RankingCriterionKey to finite numbers >= 0.',
        remediationHint:
          'Pass a valid object containing only the 8 canonical ranking criterion keys.',
      });
    }

    const keys = Object.keys(rawOverrides);
    if (keys.length === 0) {
      throw new UIForgeError({
        code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
        category: ErrorCategory.VALIDATION,
        message: 'Empty weightOverrides object rejected.',
        remediationHint:
          'Omit weightOverrides to use the selected profile, or supply explicit criterion weights.',
      });
    }

    for (const k of keys) {
      if (!VALID_KEY_SET.has(k)) {
        throw new UIForgeError({
          code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
          category: ErrorCategory.VALIDATION,
          message: `Unknown weight override criterion '${k}'.`,
          remediationHint: `Use only canonical criteria: ${RANKING_CRITERION_KEYS.join(', ')}.`,
        });
      }
      const v = rawOverrides[k];
      if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) {
        throw new UIForgeError({
          code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
          category: ErrorCategory.VALIDATION,
          message: `Invalid weightOverride '${k}': expected finite number >= 0, got ${String(v)}.`,
          remediationHint:
            'Supply finite non-negative numbers; UIForge never silently clamps invalid weights.',
        });
      }
    }

    // Detect if caller explicitly provided all 8 keys summing to zero
    const next: Record<RankingCriterionKey, number> = { ...base };
    for (const k of keys as RankingCriterionKey[]) {
      next[k] = rawOverrides[k] as number;
    }
    requestedWeights = { ...next };
    merged = next;
    effectiveProfile = 'CUSTOM_OVERRIDE';
  } else if (profile === 'CUSTOM_OVERRIDE') {
    throw new UIForgeError({
      code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
      category: ErrorCategory.VALIDATION,
      message: "weightProfile 'CUSTOM_OVERRIDE' requires non-empty weightOverrides.",
      remediationHint: 'Supply weightOverrides or select a predefined RankingWeightProfileId.',
    });
  }

  const effectiveWeights = normalizeWeights(merged);
  const note = justification
    ? justification
    : effectiveProfile === 'DEFAULT'
      ? 'Default Phase 10.4 balanced weight model (25/15/15/15/10/8/7/5).'
      : effectiveProfile === 'CUSTOM_OVERRIDE'
        ? 'Caller-supplied override normalized explicitly to sum to 1.0000.'
        : `Context profile '${effectiveProfile}' adjusted from default baseline.`;

  const justifications = {} as Record<RankingCriterionKey, string>;
  for (const key of RANKING_CRITERION_KEYS) {
    justifications[key] = `${key}=${(effectiveWeights[key] * 100).toFixed(2)}%. ${note}`;
  }

  return {
    profile: effectiveProfile,
    ...(requestedWeights ? { requestedWeights } : {}),
    effectiveWeights,
    justifications,
  };
}
