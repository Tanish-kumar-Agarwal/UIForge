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
// Phase 10.6 — Intelligent Component Registry Management
export {
  assertLifecycleTransition,
  canTransitionLifecycle,
  describeArtifactKind,
  isRecordVerifiedAndEligible,
  type EpistemicClassificationSummary,
} from './management/lifecycle.js';
export {
  DEFAULT_INGESTION_LIMITS,
  classifyFileRole,
  detectUntrustedConfigFiles,
  detectUntrustedLifecycleScripts,
  inspectZipArchiveSafety,
  sha256Bytes,
  validateAndNormalizeIngestionFiles,
  type ArchiveEntryInspection,
  type ArchiveSafetyReport,
  type IngestionLimits,
  type RawIngestionFile,
  type SafeNormalizedFile,
} from './management/source-security.js';
export {
  DEFAULT_LICENSE_POLICY,
  DEFAULT_LICENSE_POLICY_VERSION,
  evaluateLicenseAndAttribution,
  parseSpdxExpression,
  type EvaluateLicenseInput,
  type LicensePolicyConfig,
} from './management/license-governance.js';
export {
  REGISTRY_SCHEMA_VERSION,
  VERIFICATION_POLICY_VERSION,
  canRollbackToRevision,
  computeBundleContentDigest,
  computeDeterministicImplementationId,
  createSourceRevisionRecord,
  isPinnedVersion,
  type CreateRevisionInput,
} from './management/versioning.js';
export {
  doesVersionSatisfyRange,
  extractPackageName,
  parseSemver,
  validateComponentDependencies,
  type DependencyValidationInput,
  type ParsedSemver,
} from './management/dependency-validator.js';
export {
  EXTRACTOR_VERSION,
  countOriginBreakdown,
  detectMetadataContradictions,
  extractMetadataWithoutTsCompiler,
  extractStyleSignalsFromCss,
  type AstParserPort,
} from './management/extractor.js';
export {
  DependencyAwareRegistryCache,
  INVALIDATION_SCOPES_BY_TRIGGER,
  computeCompositeCacheId,
  type CacheEntry,
  type InvalidationTrigger,
} from './management/cache.js';
export { detectComponentUpdate, type ObservedCandidateUpdate } from './management/updates.js';
export {
  classifyDuplicateIngestion,
  ingestComponentImplementation,
  parseShadcnRegistryManifest,
  type IngestComponentRequest,
  type ShadcnRegistryItemManifest,
} from './management/ingestion.js';
export {
  ManagedComponentRegistry,
  type ManagedImplementationState,
  type ManagedRegistrySnapshot,
} from './management/managed-registry.js';
// Phase 10.7 — Production-Grade Component Verification
export {
  DEFAULT_MAX_SCREENSHOT_BYTES,
  validatePngBuffer,
  type PngValidationResult,
} from './verification/png-validator.js';
export {
  REQUIRED_SANDBOX_SECURITY_FLAGS,
  computeSandboxSessionDigest,
  evaluateExecutionTrustBoundary,
  extractImageDigest,
  isDigestPinnedImage,
  verifySandboxSession,
  type AdapterExecutionMode,
  type BrowserCaptureOutcome,
  type BrowserVerificationAdapterPort,
  type BrowserVerificationAdapterResult,
  type BuildAdapterResult,
  type CompilerBuildAdapterPort,
  type ComputedStyleSnapshot,
  type PixelComparatorPort,
  type PixelDiffOutcome,
  type StrictTypeCheckAdapterPort,
  type TrustBoundaryContext,
  type TypeAdapterResult,
  type VisualCritiqueEvaluator,
  type VisualCritiqueInput,
} from './verification/adapters.js';
export {
  DEFAULT_RESPONSIVE_VIEWPORTS,
  buildVerifiedScreenshotArtifact,
  computeBaselineApprovalDigest,
  createBaselineApprovalRecord,
  evaluateVisualBaselineComparison,
  planScreenshotScenarios,
  verifyBaselineApprovalRecord,
  type ApprovedBaselineInput,
  type ScreenshotPlanOptions,
} from './verification/screenshot-policy.js';
export {
  MANDATORY_VERIFICATION_GATE_IDS,
  computeCanonicalReportHash,
  evaluateBaselineApprovalCoverage,
  evaluatePublicationEligibility,
  isJsOnlySourceBundle,
  validateMandatoryGateSet,
  validateProductionSourceRenderProvenance,
} from './verification/report-integrity.js';
export { evaluateContextualVisualCritique } from './verification/critique.js';
export {
  runComponentVerificationPipeline,
  type RunComponentVerificationOptions,
} from './verification/pipeline.js';
export {
  runUxBrowserVerification,
  type RunUxBrowserScenarioOptions,
  type UxNegativeRegressionKind,
  type UxScenarioKind,
} from './verification/ux-browser-runner.js';
// Controlled host adapters (zero new runtime dependencies)
export {
  readBoundedLocalComponentDir,
  writeBoundedArtifactAtomic,
} from './adapters/local-fs-adapter.js';
export {
  createTypeScriptAstAdapter,
  createTypeScriptBuildAdapter,
  createTypeScriptStrictTypeAdapter,
} from './adapters/ts-adapter.js';
export {
  createPixelmatchComparator,
  createPlaywrightBrowserAdapter,
  isLocalPlaywrightAvailable,
} from './adapters/playwright-adapter.js';
export {
  DEFAULT_PHASE09_SPECIMEN_CSS_VARS,
  renderSpecimenHtml,
  type SpecimenRenderOptions,
} from './adapters/specimen-renderer.js';
export {
  compileAndMountComponentHtml,
  type CompiledMountBundle,
} from './adapters/source-mount-runtime.js';
export {
  REACT_DOM_RUNTIME_EXECUTION_MODE,
  compileAndMountReactDomHtml,
  getRealReactRuntimeAvailability,
  type ReactDomMountBundle,
} from './adapters/react-dom-runtime.js';
export {
  DEFAULT_SANDBOX_LIMITS,
  buildHardenedDockerArgs,
  createVerifiedSandboxSession,
  probeContainerSandbox,
  runInContainerSandbox,
  runSandboxAdversarialSelfTest,
  runVerifiedSyntheticComponentInSandbox,
  type ContainerSandboxLimits,
  type ContainerSandboxProbe,
  type ContainerSandboxRunRequest,
  type ContainerSandboxRunResult,
  type IsolatedSyntheticRunOutcome,
  type SandboxAdversarialProbeSummary,
} from './adapters/container-sandbox-adapter.js';
