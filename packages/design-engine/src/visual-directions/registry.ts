import {
  DirectionCompatibilityAssessmentSchema,
  ErrorCategory,
  ErrorCode,
  UIForgeError,
  VisualDirectionComparisonSchema,
  VisualDirectionHybridSchema,
  VisualDirectionProfileSchema,
  type DirectionCompatibilityAssessment,
  type DirectionDimensionProfile,
  type DirectionScannabilityFocus,
  type DirectionThemeMode,
  type EngagementMode,
  type EpistemicTier,
  type ProductCategoryEnum,
  type ProductSpecification,
  type ProjectAnalysisResult,
  type VisualDirectionComparison,
  type VisualDirectionHybrid,
  type VisualDirectionId,
  type VisualDirectionProfile,
} from '@uiforge/contracts';
import { classifySegmentIntent } from '../polarity.js';
import { EDITORIAL_GROUP_DIRECTIONS } from './directions-editorial-group.js';
import { PRODUCT_GROUP_DIRECTIONS } from './directions-product-group.js';
import { SPECIALIZED_GROUP_DIRECTIONS } from './directions-specialized-group.js';

export const ORDINAL_DIMENSION_KEYS = [
  'informationDensity',
  'whitespaceRatio',
  'typographicContrast',
  'structuralRigidity',
  'colorChroma',
  'surfaceElevation',
  'motionExpressiveness',
  'cornerGeometry',
  'ornamentation',
] as const satisfies ReadonlyArray<keyof DirectionDimensionProfile>;

export type OrdinalDimensionKey = (typeof ORDINAL_DIMENSION_KEYS)[number];

/** Maximum Euclidean distance across 9 ordinal axes bounded in [1, 5]. */
const MAX_DIMENSION_DISTANCE = Math.sqrt(ORDINAL_DIMENSION_KEYS.length * 16);

const MANDATORY_BASE_ACCESSIBILITY_FLOOR =
  'WCAG 2.2 AA minimum: >= 4.5:1 normal text contrast, >= 3:1 large text & non-text UI contrast, >= 24x24 CSS px target size (SC 2.5.8), keyboard operability (SC 2.1.1), visible :focus-visible outline (SC 2.4.7), and prefers-reduced-motion support.';

/**
 * Canonical Phase 08.1 collection of all 12 core visual languages.
 */
export const CANONICAL_VISUAL_DIRECTIONS: ReadonlyArray<VisualDirectionProfile> = [
  ...EDITORIAL_GROUP_DIRECTIONS,
  ...PRODUCT_GROUP_DIRECTIONS,
  ...SPECIALIZED_GROUP_DIRECTIONS,
];

function deepFreeze<T>(value: T): T {
  if (value === null || typeof value !== 'object') {
    return value;
  }
  Object.freeze(value);
  for (const key of Object.getOwnPropertyNames(value)) {
    const child = (value as Record<string, unknown>)[key];
    if (child !== null && typeof child === 'object' && !Object.isFrozen(child)) {
      deepFreeze(child);
    }
  }
  return value;
}

/**
 * Computes normalized structural axis separation across 9 ordinal design axes.
 *
 * IMPORTANT: `normalizedDistance` measures profile separation for anti-collapse auditing
 * ONLY — it is never an objective aesthetic quality score.
 */
export function computeNormalizedDirectionDistance(
  left: DirectionDimensionProfile,
  right: DirectionDimensionProfile,
): { normalizedDistance: number; axisDeltas: Record<OrdinalDimensionKey, number> } {
  let sqSum = 0;
  const axisDeltas = {} as Record<OrdinalDimensionKey, number>;

  for (const key of ORDINAL_DIMENSION_KEYS) {
    const delta = left[key] - right[key];
    axisDeltas[key] = delta;
    sqSum += delta * delta;
  }

  const normalizedDistance = Number((Math.sqrt(sqSum) / MAX_DIMENSION_DISTANCE).toFixed(4));
  return { normalizedDistance, axisDeltas };
}

export interface VisualDirectionQuery {
  productCategory?: ProductCategoryEnum;
  themeMode?: DirectionThemeMode;
  engagementMode?: EngagementMode;
  scannabilityFocus?: DirectionScannabilityFocus;
  status?: VisualDirectionProfile['status'];
  epistemicTier?: EpistemicTier;
  excludeIds?: VisualDirectionId[];
}

export interface HybridCompositionOptions {
  secondaryWeight?: number;
  hybridId?: string;
}

export interface AssessCompatibilityOptions {
  projectAnalysis?: ProjectAnalysisResult;
  includeDeprecated?: boolean;
}

/**
 * Versioned, schema-validated Visual Direction Registry (Phase 08.1).
 *
 * Guarantees:
 * - Validates every canonical and custom profile strictly against Contract 32 (Zod).
 * - Deep-freezes stored entries so callers cannot mutate shared design knowledge.
 * - Rejects duplicate IDs/slugs, invalid hybrid references, and missing normative/epistemic diversity.
 * - Provides deterministic retrieval, structural comparison, hybrid composition, and
 *   read-only Phase 06/07 compatibility assessment without prematurely selecting a final design winner.
 */
export class VisualDirectionRegistry {
  private readonly byId = new Map<VisualDirectionId, VisualDirectionProfile>();
  private readonly bySlug = new Map<string, VisualDirectionId>();

  constructor(
    initialProfiles: ReadonlyArray<VisualDirectionProfile> = CANONICAL_VISUAL_DIRECTIONS,
    options: { validateHybridLinks?: boolean } = {},
  ) {
    for (const profile of initialProfiles) {
      this.register(profile, { validateHybridLinks: false });
    }
    if (options.validateHybridLinks ?? true) {
      this.validateHybridReferences();
    }
  }

  /**
   * Validates and registers a canonical or custom visual direction profile.
   */
  public register(
    rawProfile: unknown,
    options: { validateHybridLinks?: boolean } = {},
  ): VisualDirectionProfile {
    const parsed = VisualDirectionProfileSchema.safeParse(rawProfile);
    if (!parsed.success) {
      throw new UIForgeError({
        code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
        category: ErrorCategory.VALIDATION,
        message: 'Visual direction profile failed Contract 32 schema validation.',
        fieldErrors: parsed.error.issues.map((issue) => ({
          path: issue.path.join('.') || 'profile',
          issue: issue.message,
        })),
      });
    }

    const profile = parsed.data;
    if (this.byId.has(profile.id)) {
      throw new UIForgeError({
        code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
        category: ErrorCategory.VALIDATION,
        message: `Duplicate visual direction ID '${profile.id}' is not permitted.`,
      });
    }
    if (this.bySlug.has(profile.slug)) {
      throw new UIForgeError({
        code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
        category: ErrorCategory.VALIDATION,
        message: `Duplicate visual direction slug '${profile.slug}' is not permitted.`,
      });
    }

    // Require explicit WCAG 2.2 AA normative floor & at least one NORMATIVE_STANDARD claim
    const hasNormativeClaim = profile.claims.some((c) => c.epistemicTier === 'NORMATIVE_STANDARD');
    if (!hasNormativeClaim) {
      throw new UIForgeError({
        code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
        category: ErrorCategory.VALIDATION,
        message: `Visual direction '${profile.id}' must include at least one NORMATIVE_STANDARD epistemic claim.`,
      });
    }

    // Reject contradictory overlapping product category buckets within a single direction
    const suitableSet = new Set(profile.applicability.suitableProductCategories);
    const cautionedSet = new Set(profile.applicability.cautionedProductCategories);
    const unsuitableSet = new Set(profile.applicability.unsuitableProductCategories);
    for (const cat of suitableSet) {
      if (cautionedSet.has(cat) || unsuitableSet.has(cat)) {
        throw new UIForgeError({
          code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
          category: ErrorCategory.VALIDATION,
          message: `Visual direction '${profile.id}' lists category '${cat}' in conflicting applicability buckets.`,
        });
      }
    }
    for (const cat of cautionedSet) {
      if (unsuitableSet.has(cat)) {
        throw new UIForgeError({
          code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
          category: ErrorCategory.VALIDATION,
          message: `Visual direction '${profile.id}' lists category '${cat}' in both cautioned and unsuitable buckets.`,
        });
      }
    }

    // Reject self-referential or duplicate hybrid links
    const seenHybrids = new Set<string>();
    for (const h of profile.adaptability.compatibleHybrids) {
      if (h.directionId === profile.id) {
        throw new UIForgeError({
          code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
          category: ErrorCategory.VALIDATION,
          message: `Visual direction '${profile.id}' cannot list itself as a compatible hybrid.`,
        });
      }
      if (seenHybrids.has(h.directionId)) {
        throw new UIForgeError({
          code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
          category: ErrorCategory.VALIDATION,
          message: `Visual direction '${profile.id}' contains duplicate compatible hybrid '${h.directionId}'.`,
        });
      }
      seenHybrids.add(h.directionId);
      if ((options.validateHybridLinks ?? true) && !this.byId.has(h.directionId)) {
        throw new UIForgeError({
          code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
          category: ErrorCategory.VALIDATION,
          message: `Visual direction '${profile.id}' references unknown compatible hybrid '${h.directionId}'.`,
        });
      }
    }

    const frozen = deepFreeze(structuredClone(profile));
    this.byId.set(frozen.id, frozen);
    this.bySlug.set(frozen.slug, frozen.id);
    return frozen;
  }

  private validateHybridReferences(): void {
    for (const profile of this.byId.values()) {
      for (const h of profile.adaptability.compatibleHybrids) {
        if (!this.byId.has(h.directionId)) {
          throw new UIForgeError({
            code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
            category: ErrorCategory.VALIDATION,
            message: `Visual direction '${profile.id}' references unknown compatible hybrid '${h.directionId}'.`,
          });
        }
      }
    }
  }

  /**
   * Returns a cloned registry instance so extensions never mutate global canonical state.
   */
  public clone(): VisualDirectionRegistry {
    return new VisualDirectionRegistry(this.list());
  }

  /**
   * Deterministically lists all registered directions sorted by ID.
   */
  public list(): VisualDirectionProfile[] {
    return Array.from(this.byId.values()).sort((a, b) => a.id.localeCompare(b.id));
  }

  /**
   * Retrieves a direction by stable ID (e.g. 'VDIR-EDITORIAL') or slug (e.g. 'editorial').
   */
  public get(idOrSlug: string): VisualDirectionProfile | undefined {
    const asId = this.byId.get(idOrSlug as VisualDirectionId);
    if (asId) return asId;
    const mappedId = this.bySlug.get(idOrSlug.toLowerCase());
    return mappedId ? this.byId.get(mappedId) : undefined;
  }

  /**
   * Deterministically filters directions by contextual criteria.
   */
  public query(filter: VisualDirectionQuery = {}): VisualDirectionProfile[] {
    const excluded = new Set(filter.excludeIds ?? []);
    return this.list().filter((dir) => {
      if (excluded.has(dir.id)) return false;
      if (filter.status && dir.status !== filter.status) return false;
      if (
        filter.productCategory &&
        !dir.applicability.suitableProductCategories.includes(filter.productCategory)
      ) {
        return false;
      }
      if (filter.themeMode && !dir.color.themeCompatibility.includes(filter.themeMode)) {
        return false;
      }
      if (
        filter.engagementMode &&
        !dir.applicability.engagementModes.includes(filter.engagementMode)
      ) {
        return false;
      }
      if (
        filter.scannabilityFocus &&
        dir.dimensions.contentScannabilityFocus !== filter.scannabilityFocus
      ) {
        return false;
      }
      if (
        filter.epistemicTier &&
        !dir.claims.some((c) => c.epistemicTier === filter.epistemicTier)
      ) {
        return false;
      }
      return true;
    });
  }

  /**
   * Compares two visual directions across all 9 ordinal design axes and product applicability.
   */
  public compare(leftIdOrSlug: string, rightIdOrSlug: string): VisualDirectionComparison {
    const left = this.requireDirection(leftIdOrSlug);
    const right = this.requireDirection(rightIdOrSlug);

    const { normalizedDistance, axisDeltas } = computeNormalizedDirectionDistance(
      left.dimensions,
      right.dimensions,
    );
    const distinctivenessLevel: VisualDirectionComparison['distinctivenessLevel'] =
      normalizedDistance >= 0.35
        ? 'HIGH'
        : normalizedDistance >= 0.16
          ? 'MODERATE'
          : 'LOW_OVERLAP_RISK';

    const leftCats = new Set(left.applicability.suitableProductCategories);
    const rightCats = new Set(right.applicability.suitableProductCategories);

    const leftHybrid = left.adaptability.compatibleHybrids.find((h) => h.directionId === right.id);
    const rightHybrid = right.adaptability.compatibleHybrids.find((h) => h.directionId === left.id);
    const matchedHybrid = leftHybrid ?? rightHybrid;

    return VisualDirectionComparisonSchema.parse({
      leftId: left.id,
      rightId: right.id,
      normalizedDistance,
      distinctivenessLevel,
      axisDeltas,
      sharedSuitableCategories: Array.from(leftCats)
        .filter((c) => rightCats.has(c))
        .sort(),
      leftOnlyCategories: Array.from(leftCats)
        .filter((c) => !rightCats.has(c))
        .sort(),
      rightOnlyCategories: Array.from(rightCats)
        .filter((c) => !leftCats.has(c))
        .sort(),
      explicitHybridCompatible: Boolean(matchedHybrid),
      hybridNote: matchedHybrid?.blendRationale,
      sharedAccessibilityFloor: MANDATORY_BASE_ACCESSIBILITY_FLOOR,
    });
  }

  /**
   * Computes the full pairwise distance matrix across all registered directions.
   */
  public computeDistanceMatrix(): VisualDirectionComparison[] {
    const all = this.list();
    const pairs: VisualDirectionComparison[] = [];
    for (let i = 0; i < all.length; i++) {
      for (let j = i + 1; j < all.length; j++) {
        pairs.push(this.compare(all[i]!.id, all[j]!.id));
      }
    }
    return pairs;
  }

  /**
   * Composes a bounded hybrid direction profile combining a primary base direction
   * with a weighted secondary influence (0.1–0.45) while preserving WCAG 2.2 AA floors.
   */
  public composeHybrid(
    primaryIdOrSlug: string,
    secondaryIdOrSlug: string,
    options: HybridCompositionOptions = {},
  ): VisualDirectionHybrid {
    const primary = this.requireDirection(primaryIdOrSlug);
    const secondary = this.requireDirection(secondaryIdOrSlug);

    if (primary.id === secondary.id) {
      throw new UIForgeError({
        code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
        category: ErrorCategory.VALIDATION,
        message: 'Cannot compose a hybrid from a visual direction and itself.',
      });
    }

    const weight = options.secondaryWeight ?? 0.3;
    if (!Number.isFinite(weight) || weight < 0.1 || weight > 0.45) {
      throw new UIForgeError({
        code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
        category: ErrorCategory.VALIDATION,
        message:
          'secondaryWeight must be between 0.1 and 0.45 so the primary direction remains dominant.',
      });
    }

    const explicit =
      primary.adaptability.compatibleHybrids.find((h) => h.directionId === secondary.id) ??
      secondary.adaptability.compatibleHybrids.find((h) => h.directionId === primary.id);

    const blendedDimensions = { ...primary.dimensions };
    const borrowedFromSecondary: string[] = [];
    const inheritedFromPrimary: string[] = [];
    const conflictNotes: string[] = [];

    for (const key of ORDINAL_DIMENSION_KEYS) {
      const pVal = primary.dimensions[key];
      const sVal = secondary.dimensions[key];
      const blended = Math.min(5, Math.max(1, Math.round(pVal * (1 - weight) + sVal * weight)));
      blendedDimensions[key] = blended;
      if (Math.abs(pVal - sVal) >= 3) {
        conflictNotes.push(
          `Strong tension on '${key}' (${primary.name}: ${pVal} vs ${secondary.name}: ${sVal}); resolved toward primary (${blended}).`,
        );
      }
      if (blended !== pVal) {
        borrowedFromSecondary.push(`${key}: ${pVal} -> ${blended} (from ${secondary.name})`);
      } else {
        inheritedFromPrimary.push(`${key}: ${pVal} (from ${primary.name})`);
      }
    }

    const sharedThemes = primary.color.themeCompatibility.filter((t) =>
      secondary.color.themeCompatibility.includes(t),
    );
    if (sharedThemes.length === 0) {
      conflictNotes.push(
        `Incompatible theme compatibility between '${primary.name}' ([${primary.color.themeCompatibility.join(', ')}]) and '${secondary.name}' ([${secondary.color.themeCompatibility.join(', ')}]).`,
      );
    }

    if (!explicit) {
      conflictNotes.push(
        `'${primary.name}' and '${secondary.name}' are not listed as canonical compatible hybrids; apply extra human review to prevent visual dissonance.`,
      );
    }

    return VisualDirectionHybridSchema.parse({
      hybridId: options.hybridId ?? `HYB-${primary.id.slice(5)}-${secondary.id.slice(5)}`,
      primaryId: primary.id,
      secondaryId: secondary.id,
      secondaryWeight: weight,
      compatibilityStatus:
        explicit && sharedThemes.length > 0 ? 'COMPATIBLE' : 'EXPERIMENTAL_CAUTION',
      blendedDimensions,
      inheritedFromPrimary,
      borrowedFromSecondary,
      conflictNotes,
      accessibilityFloor: MANDATORY_BASE_ACCESSIBILITY_FLOOR,
      balanceRule:
        explicit?.balanceRule ??
        `${primary.name} governs overall structure, accessibility, and navigation; ${secondary.name} informs scoped secondary details only.`,
    });
  }

  /**
   * Read-only compatibility assessment mapping a Phase 07 ProductSpecification (and optional
   * Phase 06 ProjectAnalysisResult) against every registered visual direction.
   *
   * Intentionally does NOT pick a final winning direction or generate design tokens —
   * that responsibility belongs to downstream Phase 08.2+ selection engines.
   */
  public assessCompatibility(
    spec: ProductSpecification,
    options: AssessCompatibilityOptions = {},
  ): DirectionCompatibilityAssessment[] {
    const primaryCat = spec.productContext.primaryCategory;
    const secondaryCats = spec.productContext.secondaryCategories;
    const requestedTheme = spec.visualConstraints.themeMode;
    const preserveBrownfield =
      spec.visualConstraints.preserveExistingIdentity ||
      Boolean(options.projectAnalysis && spec.productContext.engagementMode !== 'REDESIGN');
    const avoidedText = spec.visualConstraints.items
      .filter((v) => classifySegmentIntent(v.statement) === 'PROHIBITED')
      .map((v) => v.statement.toLowerCase())
      .join(' | ');
    const preferredText = spec.visualConstraints.items
      .filter((v) => classifySegmentIntent(v.statement) !== 'PROHIBITED')
      .map((v) => v.statement.toLowerCase())
      .join(' | ');
    const brandAttrSet = new Set(
      spec.visualConstraints.brandPersonality.map((b) => b.attribute.toLowerCase()),
    );
    const specPatterns = new Set(spec.productContext.phase05Patterns);

    const assessments: DirectionCompatibilityAssessment[] = [];
    for (const dir of this.list()) {
      if (!options.includeDeprecated && dir.status === 'DEPRECATED') continue;

      const reasons: string[] = [];
      const warnings: string[] = [];
      const suitablePrimary = dir.applicability.suitableProductCategories.includes(primaryCat);
      const suitableSecondary = secondaryCats.some((c) =>
        dir.applicability.suitableProductCategories.includes(c),
      );
      const cautioned = dir.applicability.cautionedProductCategories.includes(primaryCat);
      const unsuitable = dir.applicability.unsuitableProductCategories.includes(primaryCat);

      const themeCompatible =
        requestedTheme === 'UNRESOLVED' ||
        dir.color.themeCompatibility.includes(requestedTheme as DirectionThemeMode);

      const terms = getDirectionMatchTerms(dir);
      const avoidedMatch = terms.find((term) => matchesDirectionTerm(avoidedText, term));
      const preferredMatch =
        terms.find((term) => matchesDirectionTerm(preferredText, term)) ??
        terms.find((term) => brandAttrSet.has(term));
      const explicitlyPreferred = Boolean(preferredMatch);

      let preservesUserConstraints = true;
      if (!themeCompatible) {
        preservesUserConstraints = false;
        warnings.push(
          `Requested theme mode '${requestedTheme}' is not listed as compatible with '${dir.name}'.`,
        );
      }
      if (avoidedMatch) {
        preservesUserConstraints = false;
        warnings.push(`User explicitly asked to avoid '${avoidedMatch}' direction cues.`);
      }
      if (avoidedText.includes('dark mode') && requestedTheme === 'DARK') {
        preservesUserConstraints = false;
        warnings.push(
          "Conflicting 'avoid dark mode' vs 'DARK' theme constraint detected in specification.",
        );
      }
      if (
        brandAttrSet.has('playful') &&
        dir.applicability.unsuitableProductCategories.includes('healthcare') &&
        primaryCat === 'healthcare'
      ) {
        warnings.push(
          "Safety warning: 'playful' styling conflicts with clinical acuity expectations in healthcare.",
        );
      }
      if (preferredMatch) {
        reasons.push(
          `Explicit user preference/brand attribute references '${preferredMatch}' direction cues.`,
        );
      }

      if (suitablePrimary) {
        reasons.push(`Suitable for primary product category '${primaryCat}'.`);
      } else if (suitableSecondary) {
        reasons.push(
          `Compatible with secondary product category in [${secondaryCats.join(', ')}].`,
        );
      } else if (unsuitable) {
        reasons.push(`Generally unsuitable for primary product category '${primaryCat}'.`);
      } else if (cautioned) {
        reasons.push(`Requires cautious adaptation for primary product category '${primaryCat}'.`);
      } else {
        reasons.push(
          `Neutral applicability for '${primaryCat}'; evaluate product context explicitly.`,
        );
      }

      if (unsuitable && (suitableSecondary || explicitlyPreferred)) {
        warnings.push(
          `Mixed-context tension: '${dir.name}' is typically unsuitable for '${primaryCat}', yet matches secondary category or explicit user preference. Scope carefully and verify usability/trust.`,
        );
      } else if (unsuitable) {
        warnings.push(
          `Applying '${dir.name}' to '${primaryCat}' risks usability or trust defects.`,
        );
      }

      if (preserveBrownfield) {
        warnings.push(dir.brownfieldCompatibility.identityPreservationRule);
      }

      const matchedPositivePatterns = dir.positivePatternIds.filter((p) => specPatterns.has(p));
      if (matchedPositivePatterns.length > 0) {
        reasons.push(`Aligns with Phase 05 pattern(s): ${matchedPositivePatterns.join(', ')}.`);
      }

      let fit: DirectionCompatibilityAssessment['fit'];
      if (!preservesUserConstraints) {
        fit = 'UNSUITABLE';
      } else if (unsuitable && (suitableSecondary || explicitlyPreferred)) {
        fit = 'CAUTION';
      } else if (unsuitable) {
        fit = 'UNSUITABLE';
      } else if (preserveBrownfield && (suitablePrimary || suitableSecondary)) {
        fit = 'CONDITIONAL_BROWNFIELD';
      } else if (suitablePrimary || suitableSecondary) {
        fit = 'SUITABLE';
      } else {
        fit = 'CAUTION';
      }

      assessments.push(
        DirectionCompatibilityAssessmentSchema.parse({
          directionId: dir.id,
          name: dir.name,
          fit,
          reasons,
          warnings,
          themeCompatible,
          brownfieldPreservationRequired: preserveBrownfield,
          preservesUserConstraints,
          matchedPositivePatterns,
        }),
      );
    }

    const fitRank: Record<DirectionCompatibilityAssessment['fit'], number> = {
      SUITABLE: 0,
      CONDITIONAL_BROWNFIELD: 1,
      CAUTION: 2,
      UNSUITABLE: 3,
    };
    return assessments.sort(
      (a, b) => fitRank[a.fit] - fitRank[b.fit] || a.directionId.localeCompare(b.directionId),
    );
  }

  private requireDirection(idOrSlug: string): VisualDirectionProfile {
    const dir = this.get(idOrSlug);
    if (!dir) {
      throw new UIForgeError({
        code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
        category: ErrorCategory.VALIDATION,
        message: `Visual direction '${idOrSlug}' is not registered.`,
      });
    }
    return dir;
  }
}

function getDirectionMatchTerms(dir: VisualDirectionProfile): string[] {
  const terms = new Set<string>([
    dir.slug.toLowerCase(),
    dir.slug.toLowerCase().replaceAll('-', ' '),
    dir.name.toLowerCase(),
  ]);
  const primaryWord = dir.slug.toLowerCase().split('-')[0] ?? '';
  const genericStems = new Set(['data', 'consumer', 'business', 'product', 'system']);
  if (primaryWord.length >= 5 && !genericStems.has(primaryWord)) {
    terms.add(primaryWord);
  }
  if (dir.slug === 'minimalist') {
    terms.add('minimal');
    terms.add('minimalism');
  }
  if (dir.slug === 'brutalist') {
    terms.add('brutal');
    terms.add('brutalism');
  }
  return Array.from(terms).sort((a, b) => b.length - a.length);
}

function matchesDirectionTerm(text: string, term: string): boolean {
  if (!text || !term) return false;
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`\\b${escaped}\\b`, 'i').test(text);
}

/**
 * Default frozen canonical VisualDirectionRegistry containing all 12 Phase 08.1 languages.
 */
export const canonicalVisualDirectionRegistry = new VisualDirectionRegistry();
