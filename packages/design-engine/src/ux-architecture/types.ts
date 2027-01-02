import type {
  ColorSystem,
  ComponentDescriptor,
  ComponentVerificationReport,
  CompositionDecisionRecord,
  DesignContext,
  DesignDecisionRecord,
  DesignTokenArchitecture,
  LayoutSystem,
  MotionSystem,
  ProductSpecification,
  ProjectAnalysisResult,
  TypographySystem,
  UxFactStatus,
  UxFormArchitecture,
  UxIaDestination,
  UxJourneyEdge,
  UxJourneyNode,
} from '@uiforge/contracts';

export const UX_ENGINE_VERSION = '1.0.0';

export const UX_GRAPH_BOUNDS = Object.freeze({
  maxPages: 250,
  maxDestinations: 300,
  maxJourneyNodes: 100,
  maxJourneyEdges: 250,
  maxForms: 40,
  maxFieldsPerForm: 80,
  maxSearchDepth: 16,
  maxRecursionDepth: 16,
});

export interface UxBackendCapabilities {
  search?: {
    supported: boolean;
    scopes?: ReadonlyArray<'GLOBAL' | 'LOCAL' | 'ENTITY' | 'CATALOGUE' | 'CONTENT'>;
    exactMatch?: boolean;
    suggestions?: boolean;
    fuzzyMatching?: boolean;
    semanticSearch?: boolean;
    recentSearches?: boolean;
    queryCorrection?: boolean;
    resultGrouping?: boolean;
    estimatedLatencyMs?: number;
  };
  filtering?: {
    supported: boolean;
    serverSide?: boolean;
    expensiveQuery?: boolean;
    preciseCountsAvailable?: boolean;
    faceted?: boolean;
  };
  sorting?: {
    supported: boolean;
    scope: 'GLOBAL_SERVER' | 'FULL_CLIENT_DATASET' | 'PAGE_LOCAL_ONLY' | 'UNVERIFIED';
    supportedModes?: ReadonlyArray<
      | 'RELEVANCE'
      | 'DATE'
      | 'ALPHABETICAL'
      | 'NUMERICAL'
      | 'PRIORITY'
      | 'STATUS'
      | 'CUSTOM_ORDER'
      | 'MULTI_COLUMN'
    >;
  };
  pagination?: {
    supported: boolean;
    totalCountKnown?: boolean;
    cursorBased?: boolean;
    supportsDirectPageJump?: boolean;
    estimatedDatasetSize?: number;
  };
  supportsDraftPersistence?: boolean;
  supportsAsyncValidation?: boolean;
  supportsUndo?: boolean;
  supportsBackgroundJobs?: boolean;
  supportsAuthAndPermissions?: boolean;
  isIdempotentSubmit?: boolean;
}

export interface UxDeviceAndOperatingHints {
  deviceProfile?: 'MOBILE_FIRST' | 'DESKTOP_FIRST' | 'RESPONSIVE_BALANCED';
  pointerType?: 'COARSE_TOUCH' | 'FINE_MOUSE' | 'MIXED';
  connectivityProfile?: 'RELIABLE' | 'INTERMITTENT' | 'OFFLINE_FIRST';
  direction?: 'ltr' | 'rtl' | 'mixed';
  locales?: ReadonlyArray<string>;
  reducedMotion?: boolean;
  zeroMotionRequired?: boolean;
  glovedOperator?: boolean;
  lowBandwidth?: boolean;
}

export interface UxExplicitJourneyOverride {
  journeyId: string;
  title: string;
  userGoal: string;
  workflowKind:
    | 'LINEAR'
    | 'BRANCHING'
    | 'REPEATED_OPERATIONAL'
    | 'MULTI_STEP_FORM'
    | 'REVIEW_AND_CONFIRM'
    | 'ASYNC_PROCESS'
    | 'RETURNING_USER'
    | 'INTERRUPTED_RESUME'
    | 'PERMISSION_CONSTRAINED';
  entryPoints: ReadonlyArray<string>;
  preconditions?: ReadonlyArray<string>;
  successCriteria: ReadonlyArray<string>;
  externalDependencies?: ReadonlyArray<string>;
  nodes: ReadonlyArray<UxJourneyNode>;
  edges: ReadonlyArray<UxJourneyEdge>;
}

export interface UxExplicitFormOverride {
  formId: string;
  title: string;
  pattern: UxFormArchitecture['pattern'];
  pageId?: string;
  isMultiStep?: boolean;
  stepCount?: number;
  fields: ReadonlyArray<{
    fieldId: string;
    label: string;
    purpose: string;
    required: boolean;
    hiddenWhenInactive?: boolean;
    disabledWhenRequired?: boolean;
    inputType:
      | 'text'
      | 'email'
      | 'password'
      | 'tel'
      | 'url'
      | 'number'
      | 'date'
      | 'search'
      | 'select'
      | 'checkbox'
      | 'radio'
      | 'textarea';
    privacySensitive?: boolean;
    conditionalDependsOn?: string;
    hasLabel?: boolean;
    placeholderOnly?: boolean;
    justification?: string;
    factStatus?: UxFactStatus;
  }>;
  hasServerSideValidation?: boolean;
}

export interface UxArchitectureInput {
  specification: ProductSpecification;
  specificationHash?: string;
  projectAnalysis?: ProjectAnalysisResult;
  designContext?: DesignContext;
  designDecisionRecord?: DesignDecisionRecord;
  tokenArchitecture?: DesignTokenArchitecture;
  typographySystem?: TypographySystem;
  colorSystem?: ColorSystem;
  layoutSystem?: LayoutSystem;
  motionSystem?: MotionSystem;
  componentDescriptors?: ReadonlyArray<ComponentDescriptor>;
  compositions?: ReadonlyArray<CompositionDecisionRecord>;
  verificationReports?: ReadonlyArray<ComponentVerificationReport>;
  backendCapabilities?: UxBackendCapabilities;
  operatingHints?: UxDeviceAndOperatingHints;
  /** Optional explicit user/product flags (never fabricated when absent). */
  explicitFlags?: {
    hasAccountSystem?: boolean;
    requiresDestructiveActions?: boolean;
    destructiveActionLabel?: string;
    destructiveObjectScope?: string;
    requiresMultiStepApplication?: boolean;
    dataCollectionRisk?: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
    expertiseLevel?: 'NOVICE' | 'MIXED' | 'EXPERT';
    taskFrequency?: 'RARE' | 'OCCASIONAL' | 'FREQUENT' | 'CONTINUOUS';
    hasDarkPatternSignals?: ReadonlyArray<{
      patternId: string;
      detail: string;
    }>;
    preserveBrownfieldRoutes?: ReadonlyArray<string>;
    replaceBrownfieldRoutes?: ReadonlyArray<string>;
    unresolvedPermissions?: boolean;
    requiredComponentIds?: ReadonlyArray<string>;
    /** Optional explicit known progress fraction availability for uploads/tasks. */
    knownProgressAvailable?: boolean;
    /** Optional override for IA destinations (for adversarial graph validation tests). */
    overrideDestinations?: ReadonlyArray<UxIaDestination>;
    /** Optional override for journey graphs (for adversarial journey validation tests). */
    overrideJourneys?: ReadonlyArray<UxExplicitJourneyOverride>;
    /** Optional override for forms (for adversarial form/validation tests). */
    overrideForms?: ReadonlyArray<UxExplicitFormOverride>;
    /** Optional custom page titles/routes needing specific hierarchy checks. */
    extraPageActions?: Readonly<
      Record<
        string,
        { primaryActions: ReadonlyArray<string>; destructiveActions?: ReadonlyArray<string> }
      >
    >;
  };
  /** Optional timestamp metadata ONLY for report display (excluded from identity hash). */
  generatedAt?: string;
}

export type UxPosture =
  | 'MARKETING_CONVERSION'
  | 'OPERATIONAL_CONSOLE'
  | 'TRANSACTIONAL_WORKFLOW'
  | 'EDITORIAL_READING'
  | 'DOCUMENTATION_REFERENCE'
  | 'ADMIN_GOVERNANCE'
  | 'LEARNING_FLOW'
  | 'CONSUMER_EXPLORATION'
  | 'AUTHENTICATION_SECURITY';

export interface BrownfieldRouteRecord {
  path: string;
  disposition: 'PRESERVE' | 'IMPROVE' | 'REPLACE' | 'REQUIRES_APPROVAL' | 'UNKNOWN';
  reason: string;
}

export interface NormalizedUxContext {
  spec: ProductSpecification;
  specificationHash?: string;
  projectAnalysis?: ProjectAnalysisResult;
  designContext?: DesignContext;
  designDecisionRecord?: DesignDecisionRecord;
  tokenArchitecture?: DesignTokenArchitecture;
  typographySystem?: TypographySystem;
  colorSystem?: ColorSystem;
  layoutSystem?: LayoutSystem;
  motionSystem?: MotionSystem;
  componentDescriptors: ReadonlyArray<ComponentDescriptor>;
  compositions: ReadonlyArray<CompositionDecisionRecord>;
  verificationReports: ReadonlyArray<ComponentVerificationReport>;
  backendCapabilities: UxBackendCapabilities;
  productName: string;
  domainLabel: string;
  corpusLower: string;
  engagementMode: 'GREENFIELD' | 'BROWNFIELD';
  posture: UxPosture;
  riskProfile: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  taskFrequency: 'RARE' | 'OCCASIONAL' | 'FREQUENT' | 'CONTINUOUS';
  expertiseLevel: 'NOVICE' | 'MIXED' | 'EXPERT' | 'UNKNOWN';
  deviceProfile: 'MOBILE_FIRST' | 'DESKTOP_FIRST' | 'RESPONSIVE_BALANCED';
  pointerType: 'COARSE_TOUCH' | 'FINE_MOUSE' | 'MIXED';
  connectivityProfile: 'RELIABLE' | 'INTERMITTENT' | 'OFFLINE_FIRST';
  idempotencyStatus: 'CONFIRMED_IDEMPOTENT' | 'NON_IDEMPOTENT' | 'UNKNOWN';
  direction: 'ltr' | 'rtl' | 'mixed';
  locales: ReadonlyArray<string>;
  reducedMotionMode: 'STANDARD' | 'REDUCED' | 'ZERO_MOTION';
  glovedOperator: boolean;
  lowBandwidth: boolean;
  explicitExclusions: ReadonlyArray<string>;
  prohibitedFeatures: {
    search: boolean;
    filtering: boolean;
    sorting: boolean;
    pagination: boolean;
    infiniteScroll: boolean;
    motion: boolean;
    darkMode: boolean;
    accountCreation: boolean;
    autoRetryNonIdempotent: boolean;
    modals: boolean;
  };
  brownfieldRoutes: ReadonlyArray<BrownfieldRouteRecord>;
  preservedBrownfieldRoutes: ReadonlyArray<string>;
  hasFormsNeed: boolean;
  hasSearchNeed: boolean;
  hasFilterNeed: boolean;
  hasSortNeed: boolean;
  hasPaginationNeed: boolean;
  hasDestructiveActions: boolean;
  hasAsyncProcess: boolean;
  hasAuthSystem: boolean;
  hasPermissionConstraints: boolean;
  unresolvedPermissions: boolean;
  hasMultiStepFlow: boolean;
  hasMinimalContext: boolean;
  hasConflictingRequirements: boolean;
  verifiedComponentIds: ReadonlyArray<string>;
  conceptualOnlyComponentIds: ReadonlyArray<string>;
  unverifiedComponentReports: ReadonlyArray<string>;
  unavailableComponentGaps: ReadonlyArray<string>;
  attributionLedgerRefs: ReadonlyArray<string>;
  designSystemRefs: ReadonlyArray<string>;
  selectedDirectionIds: ReadonlyArray<string>;
  componentCapabilityRefs: ReadonlyArray<string>;
  upstreamValidationBlockers: ReadonlyArray<string>;
  unresolvedQuestions: ReadonlyArray<string>;
  assumptions: ReadonlyArray<string>;
  requiredApprovals: ReadonlyArray<string>;
  explicitFlags: NonNullable<UxArchitectureInput['explicitFlags']>;
}
