/**
 * @uiforge/component-registry
 * Canonical 16-category intelligent component taxonomy, validated descriptor registry,
 * composition DAG resolver, and Phase 02.5 supply-chain governance foundation (ADR-002 / ADR-006).
 * Level 2 Engine: imports only @uiforge/contracts and @uiforge/config.
 */

export * from './components/index.js';
export * from './registry.js';
export {
  ALL_VISUAL_DIRECTIONS,
  CANONICAL_CATEGORIES,
  CANONICAL_CATEGORY_IDS,
  CATEGORY_PREFIX_BY_ID,
  DEFAULT_FRAMEWORK_SUPPORT,
  DEFAULT_STYLING_SUPPORT,
  TOKEN_PRESETS,
  defineDescriptor,
  makeTokens,
  type CategoryMeta,
  type DescriptorInput,
} from './shared/catalog-helpers.js';
export {
  APPROVED_EXTERNAL_REFERENCE_MAP,
  BLOCKED_EXTERNAL_REFERENCE_MAP,
  PHASE02_EXTERNAL_REFERENCES,
  findBlockedExternalMatch,
  getExternalReference,
  isExternalCandidateBlocked,
} from './shared/external-ecosystem.js';
export {
  DANGEROUS_KEYS,
  MAX_RECURSION_DEPTH,
  WINDOWS_RESERVED_BASENAME_RE,
  assertNoDangerousKeys,
  assertSafeRelativePath,
  canonicalJson,
  deepFreeze,
  normalizeTextToken,
  sha256,
} from './shared/security.js';
export {
  C38_SEED_TOKEN_PATHS,
  throwIfInvalidDescriptor,
  validateComponentDescriptor,
  validateRegistryIntegrity,
  type RegistryValidationIssue,
  type RegistryValidationReport,
} from './shared/validation.js';
export {
  ALL_METADATA_OVERRIDES,
  attachCanonicalMetadata,
  buildDiscoveredComponentMetadata,
  buildMetadataProfile,
} from './metadata/builder.js';
export { CATEGORY_METADATA_PROFILES } from './metadata/category-profiles.js';
export {
  FUNCTIONAL_SYNONYMS,
  expandFunctionalSynonyms,
  matchesDiscoveryPhrase,
  matchesDiscoveryToken,
  normalizeDiscoveryText,
  parseNaturalLanguageQuery,
  tokenizeNormalized,
} from './discovery/normalize.js';
export {
  checkResponsiveCapability,
  evaluateDependencyStatus,
  evaluateFrameworkCompatibility,
  evaluateHardConstraints,
} from './discovery/constraints.js';
export { computeMetadataCoverageReport, runDiscoveryPipeline } from './discovery/engine.js';
export {
  DEFAULT_RANKING_WEIGHTS,
  RANKING_CRITERION_KEYS,
  WEIGHT_PROFILES,
  normalizeWeights,
  resolveRankingWeights,
  type ResolvedRankingWeights,
} from './ranking/weights.js';
export {
  evaluateCandidateHardGates,
  evaluateUpstreamProvenance,
  type HardGateResult,
  type ProvenanceEvaluation,
} from './ranking/gates.js';
export { evaluateEightCriteria } from './ranking/criteria.js';
export {
  analyzeRankingSensitivity,
  analyzeRankingTie,
  compareRankedCandidates,
  recomputeWeightedScore,
} from './ranking/sensitivity.js';
export { rankPageSlots, rankSlotCandidates } from './ranking/engine.js';
export {
  evaluateSlotPlacementCompatibility,
  type PlacementEvaluationInput,
  type PlacementEvaluationResult,
} from './shared/placement.js';
export {
  DATA_SHAPE_TO_COMPONENT_HINTS,
  evaluateVisualizationPolicy,
  isVisualizationItem,
  matchesDataShape,
  type VizPolicyEvaluation,
  type VizSlotPair,
} from './composition/viz-policy.js';
export {
  collectRequiredChildIds,
  expandAndBuildLedger,
  evaluateCompositionHardInvariants,
  isBlockedDescriptor,
  type CompositionInvariantResult,
  type ExpandedCompositionInfo,
} from './composition/invariants.js';
export {
  evaluateAntiTemplateRules,
  evaluateCrossPageConsistency,
} from './composition/anti-template.js';
export { evaluateSixCompositionDimensions } from './composition/dimensions.js';
export {
  scoreCompositionAssignment,
  selectCandidatesWithBucketPreservation,
  solvePageComposition,
  type CandidateAssignmentItem,
  type EvaluatedComposition,
  type SolveOutcome,
} from './composition/solver.js';
export { composePage } from './composition/engine.js';
