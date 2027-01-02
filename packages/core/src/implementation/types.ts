import type {
  AccessibilityEngineeringReport,
  BrowserRouteVerification,
  ComponentDescriptor,
  CompositionDecisionRecord,
  DesignDecisionRecord,
  DesignTokenArchitecture,
  FunctionalUxScoreReport,
  ImplementationChangeManifest,
  ImplementationExecutionResult,
  ImplementationFrameworkId,
  ImplementationPlan,
  ImplementationReadinessReport,
  ImplementationVerificationReport,
  InteractionIntelligenceReport,
  ProductSpecification,
  ProjectAnalysisResult,
  ScreenshotEvidence,
  UxArchitecture,
} from '@uiforge/contracts';
import type { ExportDesignSystemResult } from '@uiforge/tokens';

/**
 * Approval scope passed by an authorized caller (CLI, host agent, or controlled test fixture).
 * Note: SHA-256 planHash provides drift/tamper detection only; human authentication MUST be
 * verified outside this deterministic engine by the host boundary.
 */
export interface ImplementationApprovalScope {
  approverKind: 'HUMAN_EXPLICIT' | 'CONTROLLED_FIXTURE' | 'HOST_POLICY';
  approverLabel: string;
  approvedPlanHash: string;
  /** Optional exact patch-set SHA-256 hash binding approval to reviewed diff bytes. */
  approvedPatchHash?: string;
  authorizedPaths: ReadonlyArray<string>;
  allowDelete?: boolean;
  allowProtectedFiles?: ReadonlyArray<string>;
  allowBusinessLogicChanges?: ReadonlyArray<string>;
  allowDependencyChanges?: boolean;
  allowFrameworkMigration?: boolean;
}

export interface BrownfieldExistingComponentInfo {
  componentId: string;
  name: string;
  filePath: string;
  props: ReadonlyArray<string>;
  variants?: ReadonlyArray<string>;
  supportsTokens?: boolean;
  licenseSpdx?: string;
  accessible?: boolean;
  callers?: ReadonlyArray<string>;
  publicApiSignature?: string;
}

export interface BrownfieldTokenInfo {
  name: string;
  cssVarName: string;
  value: string;
  category:
    | 'color'
    | 'surface'
    | 'text'
    | 'border'
    | 'focus'
    | 'typography'
    | 'spacing'
    | 'layout'
    | 'radius'
    | 'elevation'
    | 'motion'
    | 'responsive'
    | 'theme'
    | 'component';
  sourceFile: string;
}

export interface PlanImplementationInput {
  projectIdentity: string;
  projectMode: 'GREENFIELD' | 'BROWNFIELD';
  expectedBaseRevision: string;
  productSpecification: ProductSpecification;
  productSpecificationHash: string;
  projectAnalysis?: ProjectAnalysisResult;
  projectAnalysisHash?: string;
  designDecision?: DesignDecisionRecord;
  tokenArchitecture?: DesignTokenArchitecture;
  designSystemExport?: ExportDesignSystemResult;
  componentDescriptors?: ReadonlyArray<ComponentDescriptor>;
  compositionRecord?: CompositionDecisionRecord;
  uxArchitecture?: UxArchitecture;
  interactionReport?: InteractionIntelligenceReport;
  accessibilityReport?: AccessibilityEngineeringReport;
  functionalUxScore?: FunctionalUxScoreReport;
  phase05EvidenceRefs?: ReadonlyArray<string>;
  requestedFramework?: ImplementationFrameworkId;
  requestedDependencies?: ReadonlyArray<{
    name: string;
    versionConstraint: string;
    licenseSpdx: string;
    necessity: string;
  }>;
  brownfieldComponents?: ReadonlyArray<BrownfieldExistingComponentInfo>;
  brownfieldTokens?: ReadonlyArray<BrownfieldTokenInfo>;
  brownfieldFiles?: ReadonlyArray<{
    relativePath: string;
    sha256Hash: string;
    protectedBusinessLogic?: boolean;
    uncommittedUserModified?: boolean;
  }>;
  requestedBrownfieldChanges?: ReadonlyArray<{
    relativePath: string;
    componentId?: string;
    changePurpose: string;
    breakingApiChange?: boolean;
    modifiesBusinessLogic?: boolean;
    unrelatedFormattingOnly?: boolean;
  }>;
  requestedRoutesOverride?: ReadonlyArray<{
    path: string;
    purpose: string;
    userTask: string;
    routeKind?: 'STATIC' | 'PARAMETERIZED' | 'NESTED' | 'SHARED_LAYOUT' | 'NOT_FOUND';
  }>;
  requestedArchetype?:
    'EDITORIAL_WEBSITE' | 'OPERATIONAL_DASHBOARD' | 'TRANSACTIONAL_WORKFLOW' | 'DOCUMENTATION_SITE';
  textDirection?: 'ltr' | 'rtl';
  themeMode?: 'light' | 'dark' | 'dual';
  motionMode?: 'STANDARD' | 'REDUCED' | 'ZERO_MOTION';
  densityMode?: 'COMPACT' | 'BALANCED' | 'SPACIOUS';
  contentVolume?: 'SMALL' | 'MODERATE' | 'RICH';
  allowArchitecturalPreview?: boolean;
  /** Optional host-agent context tag; never alters engine intelligence logic. */
  hostAgentContext?: string;
}

export interface ExecuteImplementationOptions {
  plan: ImplementationPlan;
  workspaceRoot: string;
  mode: 'PREVIEW_ONLY' | 'APPLY';
  executionMechanism?: 'DETERMINISTIC_SCAFFOLD' | 'STRUCTURED_PATCH' | 'HOST_AGENT';
  approval?: ImplementationApprovalScope;
  designSystemExport?: ExportDesignSystemResult;
  /** For brownfield structured patches: exact desired new file contents keyed by relative POSIX path. */
  proposedFileContents?: Readonly<Record<string, string>>;
  /** Optional explicit baseline file snapshot hashes for drift detection beyond plan. */
  expectedBaseSnapshots?: Readonly<Record<string, string>>;
  /** Known uncommitted user-modified paths to protect from overwrite. */
  userModifiedPaths?: ReadonlyArray<string>;
  /** Optional fault-injection hook for testing partial-failure and rollback recovery. */
  injectFailureAfterOperationIndex?: number;
  /** When true, skips disk manifest reconciliation fallback (never used in production). */
  strictManifest?: boolean;
  observedAtIso?: string;
  /** Overrides archetype content customization parameters. */
  appTitle?: string;
  appTagline?: string;
}

export interface BuildEvidenceInput {
  buildStatus: 'PASS' | 'FAIL' | 'NOT_RUN' | 'UNSUPPORTED';
  typecheckStatus: 'PASS' | 'FAIL' | 'NOT_RUN' | 'UNSUPPORTED';
  browserStatus: 'PASS' | 'FAIL' | 'NOT_RUN' | 'UNSUPPORTED';
  browserVersion?: string;
  buildConfigHash: string;
  lockfileStatus:
    'UNCHANGED_VERIFIED' | 'MODIFIED_AUTHORIZED' | 'MODIFIED_UNAUTHORIZED' | 'MISSING';
  sourceRevisionHash: string;
  sourceManifestHashes: Readonly<Record<string, string>>;
  routeChecks: ReadonlyArray<BrowserRouteVerification>;
  screenshots: ReadonlyArray<ScreenshotEvidence>;
  backendMode: 'SYNTHETIC_DEMO' | 'STATIC_LOCAL' | 'EXISTING_MOCKED' | 'LIVE_CONFIRMED';
  businessLogicPreserved: 'PASS' | 'FAIL' | 'NOT_APPLICABLE' | 'UNVERIFIED';
  externalErrors?: ReadonlyArray<string>;
  capturedAtPlanHash?: string;
}

export interface VerifyImplementationInput {
  plan: ImplementationPlan;
  execution: ImplementationExecutionResult;
  workspaceRoot?: string;
  sourceFiles?: Readonly<Record<string, string>>;
  designSystemExport?: ExportDesignSystemResult;
  evidence?: BuildEvidenceInput;
  declareConceptualOnly?: boolean;
  promoteSimulatedBackendAsLive?: boolean;
  syntheticHighVisualScore?: number;
}

export interface CompleteImplementationBundle {
  plan: ImplementationPlan;
  execution: ImplementationExecutionResult;
  verification?: ImplementationVerificationReport;
  readiness: ImplementationReadinessReport;
}

export interface TransactionalApplyFaultOptions {
  injectFailureAfterOperationIndex?: number;
  simulateRollbackFailureOnPath?: string;
  simulatePermissionDeniedOnPath?: string;
}

export interface WalJournalEntry {
  journalId: string;
  planId: string;
  planHash: string;
  status: 'IN_PROGRESS' | 'COMMITTED' | 'ROLLED_BACK' | 'ROLLBACK_PARTIAL';
  createdAtIso: string;
  operations: Array<{
    operationId: string;
    relativePath: string;
    operation: 'CREATE' | 'MODIFY' | 'RENAME' | 'DELETE' | 'NO_CHANGE';
    existedBefore: boolean;
    beforeHash?: string;
    afterHash?: string;
    backupFile?: string;
    targetPath?: string;
    applied: boolean;
  }>;
}

export type ManifestReconcilerInput = {
  plan: ImplementationPlan;
  appliedOperations: ReadonlyArray<{
    operationId: string;
    relativePath: string;
    operation: 'CREATE' | 'MODIFY' | 'RENAME' | 'DELETE' | 'NO_CHANGE';
    beforeHash?: string;
    afterHash?: string;
    walBackupPath?: string;
    executionMechanism: 'DETERMINISTIC_SCAFFOLD' | 'STRUCTURED_PATCH' | 'HOST_AGENT';
  }>;
  baselineDiskHashes: Readonly<Record<string, string>>;
  actualDiskHashes: Readonly<Record<string, string>>;
  authorizationScope: string;
  observedAtIso?: string;
};

export type ManifestReconcilerOutput = ImplementationChangeManifest;
