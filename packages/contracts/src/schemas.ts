/**
 * @uiforge/contracts - Canonical Zod Schemas & TypeScript Definitions
 * Single source of truth implementing Contracts 01 to 28
 */

import { z } from 'zod';

// ============================================================================
// 1. PROJECT SCHEMA (uiforge.contract.project.v1)
// ============================================================================

export const FrameworkMetadataSchema = z.object({
  name: z.enum(['next', 'react-vite', 'remix', 'sveltekit', 'vue-vite', 'unknown']),
  version: z.string(),
  router: z.enum(['app-router', 'pages-router', 'file-system', 'spa-hash', 'none']),
});
export type FrameworkMetadata = z.infer<typeof FrameworkMetadataSchema>;

export const StylingMetadataSchema = z.object({
  engine: z.enum(['tailwind', 'css-modules', 'sass', 'vanilla-css', 'styled-components']),
  tailwindVersion: z.enum(['v3', 'v4', 'none']).optional(),
  cssVariablesDetected: z.boolean(),
});
export type StylingMetadata = z.infer<typeof StylingMetadataSchema>;

export const ProjectSchema = z.object({
  $schema: z
    .literal('https://schemas.uiforge.dev/v1/project.json')
    .default('https://schemas.uiforge.dev/v1/project.json'),
  id: z.string().regex(/^PRJ-[a-f0-9]{8}$/),
  name: z.string().min(1).max(128),
  rootPath: z.string().min(1),
  createdAt: z.string().datetime(),
  framework: FrameworkMetadataSchema,
  styling: StylingMetadataSchema,
  activeSnapshotId: z
    .string()
    .regex(/^SNAP-[a-f0-9]{8}$/)
    .optional(),
});
export type Project = z.infer<typeof ProjectSchema>;

// ============================================================================
// 2. PROJECT SNAPSHOT SCHEMA (uiforge.contract.project-snapshot.v1)
// ============================================================================

export const ProjectSnapshotSchema = z.object({
  $schema: z
    .literal('https://schemas.uiforge.dev/v1/project-snapshot.json')
    .default('https://schemas.uiforge.dev/v1/project-snapshot.json'),
  snapshotId: z.string().regex(/^SNAP-[a-f0-9]{8}$/),
  projectId: z.string().regex(/^PRJ-[a-f0-9]{8}$/),
  timestamp: z.string().datetime(),
  gitCommit: z
    .string()
    .regex(/^[a-f0-9]{7,40}$/)
    .optional(),
  tokensDigest: z.string().regex(/^[a-f0-9]{64}$/),
  componentInventoryDigest: z.string().regex(/^[a-f0-9]{64}$/),
  packageLockDigest: z.string().regex(/^[a-f0-9]{64}$/),
  evaluationSummary: z
    .object({
      overallScore: z.number().min(0).max(100),
      criticalFindingsCount: z.number().int().min(0),
      pixelDeltaRatio: z.number().min(0).max(1),
    })
    .optional(),
});
export type ProjectSnapshot = z.infer<typeof ProjectSnapshotSchema>;

// ============================================================================
// 3. W3C DTCG DESIGN TOKEN SCHEMA (uiforge.contract.token.v1)
// ============================================================================

export const DtcgTokenTypeSchema = z.enum([
  'color',
  'dimension',
  'fontFamily',
  'fontWeight',
  'duration',
  'cubicBezier',
  'number',
  'shadow',
  'border',
  'transition',
  'typography',
]);
export type DtcgTokenType = z.infer<typeof DtcgTokenTypeSchema>;

export const DtcgTokenSchema = z.object({
  $type: DtcgTokenTypeSchema,
  $value: z.union([z.string(), z.number(), z.record(z.unknown())]),
  $description: z.string().optional(),
  $extensions: z.record(z.unknown()).optional(),
});
export type DtcgToken = z.infer<typeof DtcgTokenSchema>;

// ============================================================================
// 4. FINDING SCHEMA (uiforge.contract.finding.v1)
// ============================================================================

export const FindingSeveritySchema = z.enum(['CRITICAL', 'SERIOUS', 'MODERATE', 'MINOR']);
export type FindingSeverity = z.infer<typeof FindingSeveritySchema>;

export const FindingCategorySchema = z.enum(['A11Y', 'UX', 'RESPONSIVE', 'COMPILE', 'SECURITY']);
export type FindingCategory = z.infer<typeof FindingCategorySchema>;

export const FindingSchema = z.object({
  id: z.string().regex(/^FND-[a-f0-9]{8}$/),
  evaluationId: z.string().regex(/^EVAL-[a-f0-9]{8}$/),
  category: FindingCategorySchema,
  severity: FindingSeveritySchema,
  title: z.string().min(1),
  description: z.string().min(1),
  selector: z.string().min(1),
  viewport: z.enum(['375px', '768px', '1280px', '1920px', 'all']),
  wcagCriteria: z.string().optional(),
  filePath: z.string().optional(),
  lineNumber: z.number().int().positive().optional(),
  remediationPatch: z.string().optional(),
  screenshotHash: z
    .string()
    .regex(/^[a-f0-9]{64}$/)
    .optional(),
});
export type Finding = z.infer<typeof FindingSchema>;

// ============================================================================
// 5. EVALUATION SCHEMA (uiforge.contract.evaluation.v1)
// ============================================================================

export const EvaluationSchema = z.object({
  $schema: z
    .literal('https://schemas.uiforge.dev/v1/evaluation.json')
    .default('https://schemas.uiforge.dev/v1/evaluation.json'),
  id: z.string().regex(/^EVAL-[a-f0-9]{8}$/),
  projectId: z.string().regex(/^PRJ-[a-f0-9]{8}$/),
  targetUrl: z.string().url(),
  timestamp: z.string().datetime(),
  overallScore: z.number().min(0).max(100),
  findings: z.array(FindingSchema),
  consoleErrors: z.array(z.string()),
  networkFailures: z.array(z.object({ url: z.string(), status: z.number() })),
  visualDeltaRatio: z.number().min(0).max(1).optional(),
});
export type Evaluation = z.infer<typeof EvaluationSchema>;

// ============================================================================
// 6. APPROVAL AUTHORIZATION SCHEMA (uiforge.contract.approval.v1)
// ============================================================================

export const ApprovalSchema = z.object({
  id: z.string().regex(/^AUTH-[a-f0-9]{8}$/),
  permissionLevel: z.union([z.literal(2), z.literal(3), z.literal(4)]),
  targetFiles: z.array(z.string()).min(1),
  diffSha256: z.string().regex(/^[a-f0-9]{64}$/),
  issuedAt: z.string().datetime(),
  expiresAt: z.string().datetime(),
  signatureSha256: z.string().regex(/^[a-f0-9]{64}$/),
  approverIdentity: z.enum(['cli-local-user', 'studio-admin', 'ci-bot']),
});
export type Approval = z.infer<typeof ApprovalSchema>;

// ============================================================================
// 7. PROPOSED MODIFICATION SCHEMA (uiforge.contract.proposed-mod.v1)
// ============================================================================

export const ProposedModificationSchema = z.object({
  id: z.string().regex(/^MOD-[a-f0-9]{8}$/),
  projectId: z.string().regex(/^PRJ-[a-f0-9]{8}$/),
  targetFilePath: z.string().min(1),
  characterSpan: z.tuple([z.number().int().min(0), z.number().int().min(0)]),
  originalTextDigest: z.string().regex(/^[a-f0-9]{64}$/),
  replacementText: z.string(),
  unifiedDiff: z.string(),
  resolvedFindingId: z
    .string()
    .regex(/^FND-[a-f0-9]{8}$/)
    .optional(),
});
export type ProposedModification = z.infer<typeof ProposedModificationSchema>;

// ============================================================================
// 8. MODIFICATION RESULT SCHEMA (uiforge.contract.mod-result.v1)
// ============================================================================

export const ModificationResultSchema = z.object({
  id: z.string().regex(/^RES-[a-f0-9]{8}$/),
  modificationId: z.string().regex(/^MOD-[a-f0-9]{8}$/),
  committed: z.boolean(),
  walJournalId: z.string(),
  baselineErrorsCount: z.number().int().min(0),
  postErrorsCount: z.number().int().min(0),
  deltaRegressionsCount: z.number().int().min(0),
  rollbackExecuted: z.boolean(),
  rollbackReason: z.string().optional(),
});
export type ModificationResult = z.infer<typeof ModificationResultSchema>;

// ============================================================================
// 9. ERROR SCHEMA (uiforge.contract.error.v1)
// ============================================================================

export const ErrorCategorySchema = z.enum([
  'VALIDATION',
  'SECURITY',
  'AST_PARSER',
  'BROWSER',
  'STORAGE',
  'NETWORK',
  'ORCHESTRATION',
  'SAFE_MOD',
]);

export const ErrorSchema = z.object({
  code: z.string().regex(/^ERR-[A-Z_]+$/),
  category: ErrorCategorySchema,
  message: z.string().min(1),
  fatal: z.boolean(),
  timestamp: z.string().datetime(),
  remediationHint: z.string().optional(),
  fieldErrors: z.array(z.object({ path: z.string(), issue: z.string() })).optional(),
});
export type ErrorPayload = z.infer<typeof ErrorSchema>;

// ============================================================================
// 10. ANALYSIS RUN SCHEMA (uiforge.contract.analysis-run.v1)
// ============================================================================

export const AnalysisRunSchema = z.object({
  analysisId: z.string().uuid(),
  projectId: z.string().uuid(),
  timestamp: z.string().datetime(),
  analyzerVersion: z.string().min(1),
  detectedFramework: z.string(),
  detectedRouter: z.string(),
  stylingStrategy: z.string(),
  componentCount: z.number().int().nonnegative(),
  routeCount: z.number().int().nonnegative(),
  durationMs: z.number().nonnegative(),
  status: z.enum(['SUCCESS', 'PARTIAL', 'FAILED']),
  warnings: z.array(z.string()),
});
export type AnalysisRun = z.infer<typeof AnalysisRunSchema>;

// ============================================================================
// 11. DESIGN BRIEF SCHEMA (uiforge.contract.design-brief.v1)
// ============================================================================

export const DesignBriefSchema = z.object({
  briefId: z.string().uuid(),
  projectId: z.string().uuid(),
  title: z.string().min(1),
  description: z.string().min(1),
  targetAudience: z.string().optional(),
  brandValues: z.array(z.string()),
  aestheticKeywords: z.array(z.string()),
  colorPreferences: z.object({
    dominantHue: z.string().optional(),
    mode: z.enum(['LIGHT', 'DARK', 'SYSTEM', 'DUAL']),
    contrastTarget: z.enum(['WCAG_AA', 'WCAG_AAA']),
  }),
  createdAt: z.string().datetime(),
});
export type DesignBrief = z.infer<typeof DesignBriefSchema>;

// ============================================================================
// 12. VISUAL DIRECTION SCHEMA (uiforge.contract.visual-direction.v1)
// ============================================================================

export const VisualDirectionSchema = z.object({
  directionId: z.string().uuid(),
  briefId: z.string().uuid(),
  name: z.string().min(1),
  moodboardKeywords: z.array(z.string()),
  fontPairing: z.object({
    heading: z.string(),
    body: z.string(),
    code: z.string().optional(),
  }),
  primaryPalette: z.array(z.string()),
  radiusScale: z.string(),
  elevationStyle: z.enum(['FLAT', 'SUBTLE', 'LAYERED', 'NEUMORPHIC']),
  status: z.enum(['PROPOSED', 'SELECTED', 'REJECTED']),
});
export type VisualDirection = z.infer<typeof VisualDirectionSchema>;

// ============================================================================
// 13. DESIGN SYSTEM SCHEMA (uiforge.contract.design-system.v1)
// ============================================================================

export const DesignSystemSchema = z.object({
  systemId: z.string().uuid(),
  projectId: z.string().uuid(),
  name: z.string().min(1),
  version: z.string().regex(/^\d+\.\d+\.\d+$/),
  tokenCollectionCount: z.number().int().nonnegative(),
  componentCount: z.number().int().nonnegative(),
  supportedThemes: z.array(z.string()),
  w3cCompliant: z.boolean(),
  lastUpdated: z.string().datetime(),
});
export type DesignSystem = z.infer<typeof DesignSystemSchema>;

// ============================================================================
// 14. COMPONENT DEFINITION SCHEMA (uiforge.contract.component-def.v1)
// ============================================================================

export const ComponentDefinitionSchema = z.object({
  componentId: z.string().uuid(),
  name: z.string().min(1),
  category: z.enum(['PRIMITIVE', 'COMPOSITE', 'LAYOUT', 'TEMPLATE']),
  description: z.string(),
  propsInterface: z.record(
    z.object({
      type: z.string(),
      required: z.boolean(),
      defaultValue: z.any().optional(),
      description: z.string().optional(),
    }),
  ),
  accessibilityRoles: z.array(z.string()),
  sourceRegistry: z.string().optional(),
});
export type ComponentDefinition = z.infer<typeof ComponentDefinitionSchema>;

// ============================================================================
// 15. COMPONENT IMPLEMENTATION SCHEMA (uiforge.contract.component-impl.v1)
// ============================================================================

export const ComponentImplementationSchema = z.object({
  implementationId: z.string().uuid(),
  componentId: z.string().uuid(),
  filePath: z.string(),
  language: z.enum(['TSX', 'JSX', 'VUE', 'SVELTE']),
  sourceCode: z.string(),
  dependencies: z.array(z.string()),
  internalTokensUsed: z.array(z.string()),
  astSpanCoordinates: z
    .object({
      startOffset: z.number().int().nonnegative(),
      endOffset: z.number().int().nonnegative(),
    })
    .optional(),
});
export type ComponentImplementation = z.infer<typeof ComponentImplementationSchema>;

// ============================================================================
// 16. COMPONENT VERIFICATION SCHEMA (uiforge.contract.component-verif.v1)
// ============================================================================

export const ComponentVerificationSchema = z.object({
  verificationId: z.string().uuid(),
  componentId: z.string().uuid(),
  typeCheckPass: z.boolean(),
  diagnosticCount: z.number().int().nonnegative(),
  a11yScore: z.number().min(0).max(100),
  wcagCompliant: z.boolean(),
  renderTestPass: z.boolean(),
  verifiedAt: z.string().datetime(),
});
export type ComponentVerification = z.infer<typeof ComponentVerificationSchema>;

// ============================================================================
// 17. REGISTRY SOURCE SCHEMA (uiforge.contract.registry-source.v1)
// ============================================================================

export const RegistrySourceSchema = z.object({
  registryId: z.string(),
  name: z.string().min(1),
  version: z.string(),
  baseUrl: z.string().url().optional(),
  license: z.string(),
  componentCount: z.number().int().nonnegative(),
  verifiedCompatibility: z.array(z.string()),
});
export type RegistrySource = z.infer<typeof RegistrySourceSchema>;

// ============================================================================
// 18. PROVENANCE SCHEMA (uiforge.contract.provenance.v1)
// ============================================================================

export const ProvenanceSchema = z.object({
  recordId: z.string().uuid(),
  targetEntityId: z.string().uuid(),
  entityType: z.enum(['COMPONENT', 'TOKEN', 'MUTATION', 'SNAPSHOT']),
  origin: z.enum(['AUTHOR_HUMAN', 'AGENT_GENERATED', 'REGISTRY_ADOPTED', 'MIGRATED']),
  authorIdentifier: z.string(),
  parentCommitSha: z.string().optional(),
  signatureHmac: z.string(),
  timestamp: z.string().datetime(),
});
export type ProvenanceRecord = z.infer<typeof ProvenanceSchema>;

// ============================================================================
// 19. EVIDENCE SCHEMA (uiforge.contract.evidence.v1)
// ============================================================================

export const EvidenceSchema = z.object({
  evidenceId: z.string().uuid(),
  evaluationId: z.string().uuid(),
  classification: z.enum([
    'PHASE_02_DECIDED',
    'SOURCE_VERIFIED',
    'REPO_VERIFIED',
    'ARCHITECTURE_DECISION',
    'PROPOSED',
    'ASSUMPTION',
    'NOT_ESTABLISHED',
  ]),
  claim: z.string().min(1),
  sourceArtifact: z.string(),
  sha256Digest: z.string(),
  timestamp: z.string().datetime(),
});
export type Evidence = z.infer<typeof EvidenceSchema>;

// ============================================================================
// 20. AGENT SCHEMA (uiforge.contract.agent.v1)
// ============================================================================

export const AgentSchema = z.object({
  agentId: z.string(),
  name: z.string().min(1),
  protocolVersion: z.string(),
  clientType: z.enum(['CLAUDE_CODE', 'CURSOR', 'OPENCODE', 'WINDSURF', 'GENERIC_MCP']),
  supportedTools: z.array(z.string()),
  authenticated: z.boolean(),
  connectedAt: z.string().datetime(),
});
export type Agent = z.infer<typeof AgentSchema>;

// ============================================================================
// 21. AGENT SESSION SCHEMA (uiforge.contract.agent-session.v1)
// ============================================================================

export const AgentSessionSchema = z.object({
  sessionId: z.string().uuid(),
  agentId: z.string(),
  projectId: z.string().uuid(),
  activePermissions: z.array(z.string()),
  allocatedMemoryMb: z.number().nonnegative(),
  startedAt: z.string().datetime(),
  expiresAt: z.string().datetime(),
});
export type AgentSession = z.infer<typeof AgentSessionSchema>;

// ============================================================================
// 22. TASK SCHEMA (uiforge.contract.task.v1)
// ============================================================================

export const TaskSchema = z.object({
  taskId: z.string().uuid(),
  sessionId: z.string().uuid().optional(),
  type: z.enum([
    'ANALYZE',
    'DESIGN',
    'GENERATE',
    'AUDIT',
    'IMPROVE',
    'COMPARE',
    'VALIDATE',
    'EXPORT',
  ]),
  status: z.enum([
    'IDLE',
    'INITIALIZING',
    'EXECUTING',
    'AWAITING_APPROVAL',
    'COMMITTING',
    'COMPLETED',
    'FAILED',
  ]),
  progressPercentage: z.number().min(0).max(100),
  error: ErrorSchema.optional(),
  createdAt: z.string().datetime(),
  completedAt: z.string().datetime().optional(),
});
export type Task = z.infer<typeof TaskSchema>;

// ============================================================================
// 23. TOOL EXECUTION SCHEMA (uiforge.contract.tool-execution.v1)
// ============================================================================

export const ToolExecutionSchema = z.object({
  executionId: z.string().uuid(),
  toolName: z.string().min(1),
  agentId: z.string(),
  parameters: z.record(z.any()),
  result: z.any().optional(),
  durationMs: z.number().nonnegative(),
  requiresAuth: z.boolean(),
  authToken: z.string().optional(),
  status: z.enum(['SUCCESS', 'DENIED', 'ERROR']),
});
export type ToolExecution = z.infer<typeof ToolExecutionSchema>;

// ============================================================================
// 24. PERMISSION SCHEMA (uiforge.contract.permission.v1)
// ============================================================================

export const PermissionSchema = z.object({
  permissionLevel: z.enum([
    'LEVEL_1_READ',
    'LEVEL_2_EVAL',
    'LEVEL_3_STAGED',
    'LEVEL_4_APPLY',
    'LEVEL_5_DANGEROUS',
  ]),
  targetResource: z.string(),
  grantedTo: z.string(),
  expiresAt: z.string().datetime(),
  singleUse: z.boolean(),
});
export type Permission = z.infer<typeof PermissionSchema>;

// ============================================================================
// 25. VALIDATION RUN SCHEMA (uiforge.contract.validation-run.v1)
// ============================================================================

export const ValidationRunSchema = z.object({
  runId: z.string().uuid(),
  projectId: z.string().uuid(),
  typecheckPassed: z.boolean(),
  lintPassed: z.boolean(),
  unitTestsPassed: z.boolean(),
  a11yPassed: z.boolean(),
  visualPassed: z.boolean(),
  exitCode: z.number().int(),
  executedAt: z.string().datetime(),
});
export type ValidationRun = z.infer<typeof ValidationRunSchema>;

// ============================================================================
// 26. COMPARISON SCHEMA (uiforge.contract.comparison.v1)
// ============================================================================

export const ComparisonSchema = z.object({
  comparisonId: z.string().uuid(),
  baselineSnapshotId: z.string().uuid(),
  candidateSnapshotId: z.string().uuid(),
  changedComponentCount: z.number().int().nonnegative(),
  visualDiffPercentage: z.number().min(0).max(100),
  a11yScoreDelta: z.number(),
  breakingChangesDetected: z.boolean(),
  comparedAt: z.string().datetime(),
});
export type Comparison = z.infer<typeof ComparisonSchema>;

// ============================================================================
// 27. EXPORT ARTIFACT SCHEMA (uiforge.contract.export-artifact.v1)
// ============================================================================

export const ExportArtifactSchema = z.object({
  artifactId: z.string().uuid(),
  format: z.enum(['HTML_REPORT', 'JSON_DATASET', 'DTCG_TOKENS', 'TAILWIND_CONFIG', 'CSS_VARS']),
  destinationPath: z.string(),
  fileSizeBufferBytes: z.number().int().nonnegative(),
  sha256Hash: z.string(),
  generatedAt: z.string().datetime(),
});
export type ExportArtifact = z.infer<typeof ExportArtifactSchema>;

// ============================================================================
// 28. WORKFLOW SCHEMA (uiforge.contract.workflow.v1)
// ============================================================================

export const WorkflowSchema = z.object({
  workflowId: z.string().uuid(),
  type: z.enum([
    'GREENFIELD_CREATION',
    'BROWNFIELD_IMPROVEMENT',
    'MCP_TOOL_LOOP',
    'CI_QUALITY_GATE',
  ]),
  activeStep: z.number().int().positive(),
  totalSteps: z.number().int().positive(),
  stateMachineStatus: z.string(),
  walTransactionActive: z.boolean(),
  startedAt: z.string().datetime(),
});
export type Workflow = z.infer<typeof WorkflowSchema>;

// ============================================================================
// 29. PROJECT ANALYSIS RESULT SCHEMA (uiforge.contract.project-analysis.v1)
// ============================================================================

export const FrameworkConfidenceSchema = z.enum(['CONFIRMED', 'PROBABLE', 'UNKNOWN']);
export type FrameworkConfidence = z.infer<typeof FrameworkConfidenceSchema>;

export const FrameworkDetectionResultSchema = z.object({
  name: z.enum([
    'next',
    'react-vite',
    'react',
    'vue-vite',
    'vue',
    'sveltekit',
    'svelte',
    'unknown',
  ]),
  version: z.string(),
  versionSource: z.enum(['exact-dependency', 'dependency-range', 'unknown']).optional(),
  router: z.enum(['app-router', 'pages-router', 'file-system', 'spa-hash', 'react-router', 'none']),
  confidence: FrameworkConfidenceSchema,
  evidence: z.array(z.string()),
  ambiguousFrameworks: z.array(z.string()).optional(),
  limitations: z.string().optional(),
});
export type FrameworkDetectionResult = z.infer<typeof FrameworkDetectionResultSchema>;

export const LanguageMetadataSchema = z.object({
  primary: z.enum(['typescript', 'javascript', 'mixed']),
  hasTsConfig: z.boolean(),
  strictMode: z.boolean().optional(),
  target: z.string().optional(),
});
export type LanguageMetadata = z.infer<typeof LanguageMetadataSchema>;

export const RuntimeMetadataSchema = z.object({
  detected: z.enum(['node', 'bun', 'deno', 'browser-only', 'unknown']),
  versionConstraint: z.string().optional(),
  confidence: FrameworkConfidenceSchema,
});
export type RuntimeMetadata = z.infer<typeof RuntimeMetadataSchema>;

export const PackageManagerMetadataSchema = z.object({
  name: z.enum(['pnpm', 'npm', 'yarn', 'bun', 'unknown']),
  lockfilePresent: z.boolean(),
  lockfilePath: z.string().optional(),
});
export type PackageManagerMetadata = z.infer<typeof PackageManagerMetadataSchema>;

export const WorkspaceMetadataSchema = z.object({
  isMonorepo: z.boolean(),
  type: z.enum([
    'pnpm-workspace',
    'npm-workspaces',
    'yarn-workspaces',
    'turborepo',
    'lerna',
    'none',
  ]),
  rootPath: z.string(),
  packagesCount: z.number().int().nonnegative(),
  applications: z.array(z.string()).optional(),
  targetApplication: z.string().optional(),
});
export type WorkspaceMetadata = z.infer<typeof WorkspaceMetadataSchema>;

export const DiscoveredRouteSchema = z.object({
  routePath: z.string(),
  filePath: z.string(),
  type: z.enum(['page', 'layout', 'api', 'route-handler', 'static']),
  routerType: z.enum(['app-router', 'pages-router', 'react-router', 'file-system', 'custom']),
  hasDynamicSegments: z.boolean(),
  isCatchAll: z.boolean().optional(),
  isOptionalCatchAll: z.boolean().optional(),
  routeGroup: z.string().optional(),
  classification: z.enum(['confirmed-route', 'inferred-candidate']).optional(),
  application: z.string().optional(),
});
export type DiscoveredRoute = z.infer<typeof DiscoveredRouteSchema>;

export const DiscoveredComponentSchema = z.object({
  name: z.string(),
  filePath: z.string(),
  exportType: z.enum(['default', 'named', 'internal']),
  componentKind: z.enum(['function', 'arrow', 'class', 'memo', 'forwardRef']).optional(),
  propsInterface: z.string().optional(),
  propsShape: z.array(z.string()).optional(),
  renderedComponents: z.array(z.string()),
  importedModules: z.array(z.string()),
  fileImports: z.array(z.string()).optional(),
  localDependencies: z.array(z.string()).optional(),
  unresolvedDependencies: z.array(z.string()).optional(),
  hasInlineStyles: z.boolean(),
  usesCssClasses: z.boolean(),
  application: z.string().optional(),
});
export type DiscoveredComponent = z.infer<typeof DiscoveredComponentSchema>;

export const FontSourceSchema = z.enum([
  'css-font-family',
  'font-face',
  'css-variable',
  'tailwind-config',
  'tailwind-theme',
  'next-font',
  'package-dependency',
  'font-asset',
  'html-link',
  'css-import',
]);
export type FontSource = z.infer<typeof FontSourceSchema>;

export const FontDeclarationSchema = z.object({
  family: z.string(),
  source: FontSourceSchema,
  location: z.object({
    filePath: z.string(),
    line: z.number().int().positive().optional(),
  }),
  confidence: FrameworkConfidenceSchema,
  usageStatus: z.enum(['declared', 'imported', 'asset-only', 'referenced']),
  detail: z.string().optional(),
});
export type FontDeclaration = z.infer<typeof FontDeclarationSchema>;

export const TokenCategoryCountsSchema = z.object({
  color: z.number().int().nonnegative(),
  typography: z.number().int().nonnegative(),
  spacing: z.number().int().nonnegative(),
  sizing: z.number().int().nonnegative(),
  radius: z.number().int().nonnegative(),
  shadow: z.number().int().nonnegative(),
  other: z.number().int().nonnegative(),
});
export type TokenCategoryCounts = z.infer<typeof TokenCategoryCountsSchema>;

export const DesignTokenFileSchema = z.object({
  filePath: z.string(),
  format: z.enum(['dtcg-json', 'json-tokens', 'tailwind-config', 'css-theme', 'unknown']),
  status: z.enum(['dtcg-compatible', 'parsed', 'candidate', 'invalid']),
  tokenCount: z.number().int().nonnegative(),
  categories: TokenCategoryCountsSchema,
  error: z.string().optional(),
});
export type DesignTokenFile = z.infer<typeof DesignTokenFileSchema>;

export const TokenSummarySchema = z.object({
  cssVariables: z.number().int().nonnegative(),
  tailwindThemeTokens: z.number().int().nonnegative(),
  totalTokensDetected: z.number().int().nonnegative(),
  byCategory: TokenCategoryCountsSchema,
  files: z.array(DesignTokenFileSchema),
});
export type TokenSummary = z.infer<typeof TokenSummarySchema>;

export const StylingArchitectureSchema = z.object({
  primaryEngine: z.enum([
    'tailwind',
    'css-modules',
    'sass',
    'styled-components',
    'vanilla-css',
    'unknown',
  ]),
  tailwindVersion: z.enum(['v3', 'v4', 'none']).optional(),
  cssVariablesCount: z.number().int().nonnegative(),
  cssFiles: z.array(z.string()),
  cssImportsCount: z.number().int().nonnegative().optional(),
  hasDesignTokens: z.boolean(),
  tokenFiles: z.array(z.string()),
  tokenDetails: TokenSummarySchema.optional(),
  fonts: z.array(FontDeclarationSchema).optional(),
  iconLibraries: z.array(z.string()),
  detectedDesignSystems: z.array(z.string()),
});
export type StylingArchitecture = z.infer<typeof StylingArchitectureSchema>;

export const ResponsiveSignalsSchema = z.object({
  hasViewportMeta: z.boolean(),
  mediaQueriesCount: z.number().int().nonnegative(),
  containerQueriesCount: z.number().int().nonnegative().optional(),
  responsiveUtilityClassesCount: z.number().int().nonnegative(),
});
export type ResponsiveSignals = z.infer<typeof ResponsiveSignalsSchema>;

export const AccessibilitySignalsSchema = z.object({
  ariaAttributesCount: z.number().int().nonnegative(),
  explicitRolesCount: z.number().int().nonnegative(),
  semanticElementsCount: z.number().int().nonnegative(),
  keyboardHandlersCount: z.number().int().nonnegative().optional(),
  buttonsWithoutTypeCount: z.number().int().nonnegative(),
  imagesWithoutAltCount: z.number().int().nonnegative(),
  divButtonsCount: z.number().int().nonnegative(),
  inputsWithoutLabelCount: z.number().int().nonnegative().optional(),
});
export type AccessibilitySignals = z.infer<typeof AccessibilitySignalsSchema>;

export const HardcodedDesignValuesSchema = z.object({
  colorLiteralsCount: z.number().int().nonnegative(),
  spacingLiteralsCount: z.number().int().nonnegative(),
  typographyLiteralsCount: z.number().int().nonnegative().optional(),
  samples: z.array(z.string()),
});
export type HardcodedDesignValues = z.infer<typeof HardcodedDesignValuesSchema>;

export const DuplicatePatternSchema = z.object({
  id: z.string(),
  kind: z.enum([
    'jsx-subtree',
    'component-composition',
    'inline-style',
    'design-value-combination',
  ]),
  matchType: z.enum(['EXACT', 'APPROXIMATE']),
  fingerprint: z.string(),
  summary: z.string(),
  occurrenceCount: z.number().int().min(2),
  locations: z.array(
    z.object({
      filePath: z.string(),
      line: z.number().int().positive(),
      column: z.number().int().positive().optional(),
    }),
  ),
});
export type DuplicatePattern = z.infer<typeof DuplicatePatternSchema>;

export const SkippedFileReasonSchema = z.enum([
  'GITIGNORE',
  'SENSITIVE_SECRET',
  'BINARY_FILE',
  'EXCEEDS_FILE_SIZE',
  'MAX_TOTAL_BYTES_EXCEEDED',
  'SCAN_TIMEOUT_EXCEEDED',
  'CANCELLED',
  'SYMLINK_SKIPPED',
  'SYMLINK_OUTSIDE_ROOT',
  'SYMLINK_LOOP',
  'PERMISSION_DENIED',
  'PARSE_FAILURE',
  'NOT_FOUND',
]);
export type SkippedFileReason = z.infer<typeof SkippedFileReasonSchema>;

export const SkippedFileSchema = z.object({
  filePath: z.string(),
  reason: SkippedFileReasonSchema,
  detail: z.string().optional(),
});
export type SkippedFile = z.infer<typeof SkippedFileSchema>;

export const ScanCoverageSchema = z.object({
  totalFilesFound: z.number().int().nonnegative(),
  totalFilesScanned: z.number().int().nonnegative(),
  totalDirectoriesScanned: z.number().int().nonnegative(),
  totalBytesRead: z.number().int().nonnegative().optional(),
  skippedFiles: z.array(SkippedFileSchema),
  limitsHit: z.array(z.string()),
});
export type ScanCoverage = z.infer<typeof ScanCoverageSchema>;

export const GitIntelligenceSchema = z.object({
  isGitRepository: z.boolean(),
  currentBranch: z.string().optional(),
  headCommit: z.string().optional(),
  isWorktreeDirty: z.boolean().optional(),
  modifiedFilesCount: z.number().int().nonnegative().optional(),
  untrackedFilesCount: z.number().int().nonnegative().optional(),
});
export type GitIntelligence = z.infer<typeof GitIntelligenceSchema>;

export const FindingNatureSchema = z.enum(['DETECTED_FACT', 'INFERRED_SIGNAL', 'OBSERVATION']);
export type FindingNature = z.infer<typeof FindingNatureSchema>;

export const AnalysisFindingSchema = z.object({
  id: z.string(),
  detector: z.string(),
  nature: FindingNatureSchema,
  category: z.enum(['SECURITY', 'ACCESSIBILITY', 'RESPONSIVE', 'DESIGN_TOKENS', 'STRUCTURE']),
  severity: z.enum(['CRITICAL', 'SERIOUS', 'MODERATE', 'MINOR', 'INFO']),
  title: z.string(),
  description: z.string(),
  location: z.object({
    filePath: z.string(),
    line: z.number().int().positive().optional(),
    column: z.number().int().positive().optional(),
  }),
  antiPatternId: z.string().optional(),
  evidence: z.array(z.string()),
  confidence: FrameworkConfidenceSchema,
  limitations: z.string().optional(),
});
export type AnalysisFinding = z.infer<typeof AnalysisFindingSchema>;

export const AnalysisRecommendationSchema = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string(),
  suggestedAction: z.string(),
  relatedFindingIds: z.array(z.string()),
  antiPatternId: z.string().optional(),
});
export type AnalysisRecommendation = z.infer<typeof AnalysisRecommendationSchema>;

export const ExecutionMetadataSchema = z.object({
  analysisId: z.string().uuid(),
  timestamp: z.string().datetime(),
  durationMs: z.number().nonnegative(),
  analyzerVersion: z.string(),
  environment: z
    .object({
      nodeVersion: z.string().optional(),
      platform: z.string().optional(),
    })
    .optional(),
});
export type ExecutionMetadata = z.infer<typeof ExecutionMetadataSchema>;

export const ProjectAnalysisContentSchema = z.object({
  projectIdentity: z.object({
    name: z.string(),
    framework: FrameworkDetectionResultSchema,
    language: LanguageMetadataSchema,
    runtime: RuntimeMetadataSchema,
    packageManager: PackageManagerMetadataSchema,
    workspace: WorkspaceMetadataSchema,
    monorepoApp: z.string().optional(),
  }),
  dependencies: z.object({
    direct: z.record(z.string()),
    devDependencies: z.record(z.string()),
    scripts: z.record(z.string()),
    tools: z.object({
      buildTools: z.array(z.string()),
      testFrameworks: z.array(z.string()),
      linters: z.array(z.string()),
    }),
  }),
  architecture: z.object({
    routes: z.array(DiscoveredRouteSchema),
    components: z.array(DiscoveredComponentSchema),
    styling: StylingArchitectureSchema,
  }),
  signals: z.object({
    responsive: ResponsiveSignalsSchema,
    accessibility: AccessibilitySignalsSchema,
    designTokens: HardcodedDesignValuesSchema,
  }),
  git: GitIntelligenceSchema,
  coverage: ScanCoverageSchema,
  duplicatePatterns: z.array(DuplicatePatternSchema).optional(),
  findings: z.array(AnalysisFindingSchema),
  recommendations: z.array(AnalysisRecommendationSchema),
  warnings: z.array(z.string()),
  limitations: z.array(z.string()).optional(),
  status: z.enum(['SUCCESS', 'PARTIAL', 'FAILED']),
});
export type ProjectAnalysisContent = z.infer<typeof ProjectAnalysisContentSchema>;

export const ProjectAnalysisResultSchema = z.object({
  $schema: z
    .literal('https://schemas.uiforge.dev/v1/project-analysis.json')
    .default('https://schemas.uiforge.dev/v1/project-analysis.json'),
  execution: ExecutionMetadataSchema,
  analysis: ProjectAnalysisContentSchema,
});
export type ProjectAnalysisResult = z.infer<typeof ProjectAnalysisResultSchema>;

// ============================================================================
// 30. REQUIREMENT INTELLIGENCE RESULT SCHEMA
//     (uiforge.contract.requirement-intelligence.v1)
// ============================================================================

export const RequirementOriginSchema = z.enum([
  'EXPLICIT_USER_REQUIREMENT',
  'USER_PREFERENCE',
  'EXISTING_PROJECT_FACT',
  'INFERRED_REQUIREMENT',
  'RECOMMENDATION',
  'ASSUMPTION',
  'UNRESOLVED',
]);
export type RequirementOrigin = z.infer<typeof RequirementOriginSchema>;

export const RequirementPrioritySchema = z.enum([
  'MANDATORY',
  'PREFERRED',
  'OPTIONAL',
  'PROHIBITED',
]);
export type RequirementPriority = z.infer<typeof RequirementPrioritySchema>;

export const RequirementApprovalStatusSchema = z.enum([
  'USER_STATED',
  'PROPOSED',
  'PENDING_CLARIFICATION',
  'CONFIRMED',
  'REJECTED',
  'CONFLICTED',
]);
export type RequirementApprovalStatus = z.infer<typeof RequirementApprovalStatusSchema>;

export const RequirementConfidenceSchema = z.enum(['HIGH', 'MEDIUM', 'LOW', 'UNKNOWN']);
export type RequirementConfidence = z.infer<typeof RequirementConfidenceSchema>;

export const ProductCategoryEnumSchema = z.enum([
  'ecommerce',
  'enterprise-saas',
  'fintech',
  'healthcare',
  'education',
  'developer-tools',
  'consumer-applications',
  'administration',
  'editorial',
  'dashboards',
  'business-website',
  'portfolio',
  'marketplace',
  'community',
  'other',
  'unknown',
]);
export type ProductCategoryEnum = z.infer<typeof ProductCategoryEnumSchema>;

export const WebsiteTypeEnumSchema = z.enum([
  'landing-page',
  'marketing-website',
  'corporate-website',
  'web-application',
  'ecommerce-store',
  'dashboard',
  'admin-panel',
  'documentation-website',
  'portfolio',
  'blog',
  'marketplace',
  'multi-purpose-application',
  'unknown',
]);
export type WebsiteTypeEnum = z.infer<typeof WebsiteTypeEnumSchema>;

export const EngagementModeSchema = z.enum([
  'NEW_PROJECT',
  'EXISTING_IMPROVEMENT',
  'REDESIGN',
  'FEATURE_ADDITION',
  'TARGETED_MODIFICATION',
  'UNKNOWN',
]);
export type EngagementMode = z.infer<typeof EngagementModeSchema>;

export const PageClassificationSchema = z.enum([
  'REQUIRED',
  'RECOMMENDED',
  'OPTIONAL',
  'OUT_OF_SCOPE',
  'UNRESOLVED',
]);
export type PageClassification = z.infer<typeof PageClassificationSchema>;

export const ContentClassificationSchema = z.enum([
  'PROVIDED',
  'REQUIRED_BUT_MISSING',
  'RECOMMENDED',
  'OPTIONAL',
  'PLACEHOLDER_ALLOWED',
]);
export type ContentClassification = z.infer<typeof ContentClassificationSchema>;

export const TechRestrictionStatusSchema = z.enum([
  'USER_REQUIRED',
  'USER_PROHIBITED',
  'USER_PERMITTED',
  'USER_OPTIONAL',
  'USER_CONDITIONAL',
  'USER_UNRESOLVED',
  'PROJECT_EXISTING',
  'PROJECT_COMPATIBLE',
  'RECOMMENDED',
  'UNKNOWN',
]);
export type TechRestrictionStatus = z.infer<typeof TechRestrictionStatusSchema>;

export const ImplementationReadinessSchema = z.enum([
  'READY',
  'READY_WITH_ASSUMPTIONS',
  'CLARIFICATION_REQUIRED',
  'BLOCKED',
]);
export type ImplementationReadiness = z.infer<typeof ImplementationReadinessSchema>;

export const RequirementProvenanceItemSchema = z.object({
  id: z.string().min(1),
  value: z.string().min(1),
  origin: RequirementOriginSchema,
  priority: RequirementPrioritySchema,
  confidence: RequirementConfidenceSchema,
  approvalStatus: RequirementApprovalStatusSchema,
  sourceEvidence: z.string().min(1),
});
export type RequirementProvenanceItem = z.infer<typeof RequirementProvenanceItemSchema>;

export const PlannedPageSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  routeHint: z.string().optional(),
  purpose: z.string().min(1),
  classification: PageClassificationSchema,
  pageMode: z.enum(['static', 'dynamic', 'unknown']),
  requiredContent: z.array(z.string()),
  keyActions: z.array(z.string()),
  dependencies: z.array(z.string()),
  navigationPlacement: z.enum([
    'primary',
    'secondary',
    'footer',
    'authenticated',
    'contextual',
    'unknown',
  ]),
  roles: z.array(z.string()),
  origin: RequirementOriginSchema,
  confidence: RequirementConfidenceSchema,
  approvalStatus: RequirementApprovalStatusSchema,
  sourceEvidence: z.string().min(1),
});
export type PlannedPage = z.infer<typeof PlannedPageSchema>;

export const FunctionalRequirementItemSchema = z.object({
  id: z.string().regex(/^REQ-[A-Z0-9-]+$/),
  title: z.string().min(1),
  description: z.string().min(1),
  actor: z.string().min(1),
  expectedBehavior: z.string().min(1),
  category: z.string().min(1),
  priority: RequirementPrioritySchema,
  dependencies: z.array(z.string()),
  constraints: z.array(z.string()),
  acceptanceCriteria: z.array(z.string()),
  origin: RequirementOriginSchema,
  confidence: RequirementConfidenceSchema,
  approvalStatus: RequirementApprovalStatusSchema,
  sourceEvidence: z.string().min(1),
});
export type FunctionalRequirementItem = z.infer<typeof FunctionalRequirementItemSchema>;

export const BrandAttributeSchema = z.object({
  attribute: z.string().min(1),
  designIntentions: z.array(z.string()),
  avoidStereotypes: z.array(z.string()),
  origin: RequirementOriginSchema,
  confidence: RequirementConfidenceSchema,
  sourceEvidence: z.string().min(1),
});
export type BrandAttribute = z.infer<typeof BrandAttributeSchema>;

export const ContentRequirementItemSchema = z.object({
  id: z.string().min(1),
  type: z.enum([
    'headings-and-copy',
    'product-information',
    'calls-to-action',
    'images-and-media',
    'tables-and-charts',
    'testimonials',
    'legal-content',
    'forms-and-labels',
    'navigation-content',
    'localization',
    'user-generated-content',
    'brand-assets',
  ]),
  description: z.string().min(1),
  classification: ContentClassificationSchema,
  origin: RequirementOriginSchema,
  confidence: RequirementConfidenceSchema,
  sourceEvidence: z.string().min(1),
});
export type ContentRequirementItem = z.infer<typeof ContentRequirementItemSchema>;

export const VisualPreferenceItemSchema = z.object({
  id: z.string().min(1),
  dimension: z.enum([
    'color',
    'typography',
    'layout',
    'reference',
    'theme',
    'density',
    'components',
    'motion',
    'style',
    'responsiveness',
  ]),
  statement: z.string().min(1),
  bindingLevel: z.enum(['MANDATORY', 'FLEXIBLE', 'SUGGESTED', 'CONFLICTING', 'UNRESOLVED']),
  origin: RequirementOriginSchema,
  confidence: RequirementConfidenceSchema,
  sourceEvidence: z.string().min(1),
});
export type VisualPreferenceItem = z.infer<typeof VisualPreferenceItemSchema>;

export const ConstraintItemSchema = z.object({
  id: z.string().min(1),
  category: z.enum([
    'budget',
    'timeline',
    'existing-codebase',
    'architecture',
    'browser-compatibility',
    'accessibility',
    'performance',
    'device',
    'hosting',
    'security',
    'business-logic',
    'assets',
    'licensing',
    'resources',
    'other',
  ]),
  statement: z.string().min(1),
  binding: z.boolean(),
  origin: RequirementOriginSchema,
  confidence: RequirementConfidenceSchema,
  sourceEvidence: z.string().min(1),
});
export type ConstraintItem = z.infer<typeof ConstraintItemSchema>;

export const TechnologyRestrictionItemSchema = z.object({
  id: z.string().min(1),
  area: z.enum([
    'framework',
    'language',
    'styling',
    'dependency',
    'backend',
    'database',
    'hosting',
    'package-installation',
    'licensing',
    'third-party-service',
    'architecture-boundary',
  ]),
  technology: z.string().min(1),
  status: TechRestrictionStatusSchema,
  rationale: z.string().min(1),
  origin: RequirementOriginSchema,
  confidence: RequirementConfidenceSchema,
  sourceEvidence: z.string().min(1),
});
export type TechnologyRestrictionItem = z.infer<typeof TechnologyRestrictionItemSchema>;

export const RequirementAssumptionSchema = z.object({
  id: z.string().regex(/^ASM-[0-9]+$/),
  statement: z.string().min(1),
  rationale: z.string().min(1),
  reversible: z.boolean(),
  affectedRequirementIds: z.array(z.string()),
  confidence: RequirementConfidenceSchema,
  riskLevel: z.enum(['LOW']).optional(),
  implications: z.array(z.string()).optional(),
});
export type RequirementAssumption = z.infer<typeof RequirementAssumptionSchema>;

export const RequirementAmbiguitySchema = z.object({
  id: z.string().regex(/^AMB-[0-9]+$/),
  phrase: z.string().min(1),
  dimension: z.string().min(1),
  possibleInterpretation: z.string().min(1),
  unresolvedAspect: z.string().min(1),
  impact: z.enum(['BLOCKING', 'NON_BLOCKING', 'OPTIONAL']),
});
export type RequirementAmbiguity = z.infer<typeof RequirementAmbiguitySchema>;

export const RequirementConflictSchema = z.object({
  id: z.string().regex(/^CNF-[0-9]+$/),
  summary: z.string().min(1),
  leftRequirement: z.string().min(1),
  rightRequirement: z.string().min(1),
  impact: z.enum(['CRITICAL', 'HIGH', 'MEDIUM']),
  category: z.enum(['TECHNOLOGY', 'SCOPE', 'DESIGN', 'SECURITY', 'BROWNFIELD_CONSTRAINT']),
  resolutionGuidance: z.string().min(1),
  consequences: z.string().optional(),
  resolutionOptions: z.array(z.string()).optional(),
});
export type RequirementConflict = z.infer<typeof RequirementConflictSchema>;

export const ClarificationClassificationSchema = z.enum([
  'BLOCKING',
  'IMPORTANT',
  'OPTIONAL',
  'SAFELY_INFERABLE',
]);
export type ClarificationClassification = z.infer<typeof ClarificationClassificationSchema>;

export const ClarificationQuestionSchema = z.object({
  id: z.string().regex(/^CLR-[0-9]+$/),
  question: z.string().min(1),
  reason: z.string().min(1),
  affectedRequirements: z.array(z.string()),
  suggestedOptions: z.array(z.string()),
  blocking: z.boolean(),
  severity: z.enum(['BLOCKING', 'IMPORTANT', 'OPTIONAL']),
  currentAssumption: z.string().optional(),
  classification: ClarificationClassificationSchema.optional(),
  status: z.enum(['OPEN', 'ANSWERED', 'DEFERRED', 'SUPERSEDED']).optional(),
  answerSummary: z.string().optional(),
});
export type ClarificationQuestion = z.infer<typeof ClarificationQuestionSchema>;

export const MissingDetailSchema = z.object({
  id: z.string().regex(/^GAP-[0-9]+$/),
  dimension: z.string().min(1),
  category: z.enum([
    'functionality',
    'workflow',
    'architecture',
    'content',
    'accessibility',
    'security',
    'implementation',
  ]),
  description: z.string().min(1),
  impact: ClarificationClassificationSchema,
  relatedQuestionId: z
    .string()
    .regex(/^CLR-[0-9]+$/)
    .optional(),
});
export type MissingDetail = z.infer<typeof MissingDetailSchema>;

export const ClarificationAnswerSchema = z
  .object({
    questionId: z.string().regex(/^CLR-[0-9]+$/),
    answer: z.string().min(1).max(4_000),
    selectedOption: z.string().min(1).max(500).optional(),
    action: z
      .enum(['ANSWER', 'CONFIRM_ASSUMPTION', 'REJECT_ASSUMPTION', 'DEFER', 'CORRECT'])
      .default('ANSWER'),
    supersedesRequirementId: z.string().min(1).max(120).optional(),
    affectedPages: z.array(z.string().min(1).max(200)).max(50).optional(),
    author: z.enum(['USER', 'STAKEHOLDER']).default('USER'),
  })
  .strict();
export type ClarificationAnswer = z.infer<typeof ClarificationAnswerSchema>;

export const ClarificationDecisionSchema = z.object({
  id: z.string().regex(/^DEC-[0-9]+$/),
  questionId: z
    .string()
    .regex(/^CLR-[0-9]+$/)
    .optional(),
  summary: z.string().min(1),
  value: z.string().min(1),
  status: z.enum(['CONFIRMED', 'SUPERSEDED', 'DEFERRED', 'REJECTED']),
  revision: z.number().int().positive(),
  origin: RequirementOriginSchema,
  supersedesDecisionId: z
    .string()
    .regex(/^DEC-[0-9]+$/)
    .optional(),
  affectedRequirementIds: z.array(z.string()),
  rationale: z.string().min(1),
});
export type ClarificationDecision = z.infer<typeof ClarificationDecisionSchema>;

const DecompositionMetaBase = {
  parentRequirementIds: z.array(z.string().min(1)),
  priority: RequirementPrioritySchema,
  origin: RequirementOriginSchema,
  approvalStatus: RequirementApprovalStatusSchema,
  dependencies: z.array(z.string()),
  acceptanceCriteria: z.array(z.string()).min(1),
};

export const DecomposedPageSpecSchema = z.object({
  id: z.string().regex(/^DPG-[0-9]+$/),
  name: z.string().min(1),
  route: z.string().min(1),
  purpose: z.string().min(1),
  contentSummary: z.array(z.string()),
  userRoles: z.array(z.string()),
  primaryActions: z.array(z.string()),
  existingRouteMatch: z.string().optional(),
  ...DecompositionMetaBase,
});
export type DecomposedPageSpec = z.infer<typeof DecomposedPageSpecSchema>;

export const DecomposedSectionSpecSchema = z.object({
  id: z.string().regex(/^DSEC-[0-9]+$/),
  pageId: z.string().regex(/^DPG-[0-9]+$/),
  name: z.string().min(1),
  purpose: z.string().min(1),
  hierarchyOrder: z.number().int().positive(),
  contentItems: z.array(z.string()),
  layoutIntention: z.string().min(1),
  relationships: z.array(z.string()),
  ...DecompositionMetaBase,
});
export type DecomposedSectionSpec = z.infer<typeof DecomposedSectionSpecSchema>;

export const DecomposedComponentSpecSchema = z.object({
  id: z.string().regex(/^DCMP-[0-9]+$/),
  name: z.string().min(1),
  sectionIds: z.array(z.string().regex(/^DSEC-[0-9]+$/)),
  responsibility: z.string().min(1),
  inputs: z.array(z.string()),
  outputs: z.array(z.string()),
  variants: z.array(z.string()),
  states: z.array(z.string()),
  reuseStatus: z.enum(['REUSE_EXISTING', 'EXTEND_EXISTING', 'NEW_PROPOSED']),
  existingComponentPath: z.string().optional(),
  ...DecompositionMetaBase,
});
export type DecomposedComponentSpec = z.infer<typeof DecomposedComponentSpecSchema>;

export const DecomposedInteractionSpecSchema = z.object({
  id: z.string().regex(/^DINT-[0-9]+$/),
  componentIds: z.array(z.string().regex(/^DCMP-[0-9]+$/)),
  userAction: z.string().min(1),
  navigationTarget: z.string().optional(),
  feedback: z.string().min(1),
  validationRules: z.array(z.string()),
  states: z.object({
    loading: z.string().min(1),
    empty: z.string().min(1),
    success: z.string().min(1),
    error: z.string().min(1),
  }),
  ...DecompositionMetaBase,
});
export type DecomposedInteractionSpec = z.infer<typeof DecomposedInteractionSpecSchema>;

export const DecomposedDataSpecSchema = z.object({
  id: z.string().regex(/^DDAT-[0-9]+$/),
  entity: z.string().min(1),
  fields: z.array(z.string()),
  dataSourceStatus: z.enum([
    'EXISTING_SOURCE',
    'USER_SPECIFIED',
    'CLIENT_ONLY_PROPOSED',
    'UNRESOLVED_INTEGRATION',
  ]),
  validationRules: z.array(z.string()),
  unresolvedIntegrationNote: z.string().optional(),
  ...DecompositionMetaBase,
});
export type DecomposedDataSpec = z.infer<typeof DecomposedDataSpecSchema>;

export const DecomposedAccessibilitySpecSchema = z.object({
  id: z.string().regex(/^DA11Y-[0-9]+$/),
  targetIds: z.array(z.string()),
  semanticStructure: z.string().min(1),
  accessibleNames: z.string().min(1),
  keyboardBehavior: z.string().min(1),
  focusManagement: z.string().min(1),
  contrastRequirement: z.string().min(1),
  wcagCriteria: z.array(z.string()).min(1),
  ...DecompositionMetaBase,
});
export type DecomposedAccessibilitySpec = z.infer<typeof DecomposedAccessibilitySpecSchema>;

export const DecomposedResponsiveSpecSchema = z.object({
  id: z.string().regex(/^DRSP-[0-9]+$/),
  targetIds: z.array(z.string()),
  mobileBehavior: z.string().min(1),
  tabletBehavior: z.string().min(1),
  desktopBehavior: z.string().min(1),
  layoutTransformations: z.array(z.string()),
  contentPriorities: z.array(z.string()),
  navigationChanges: z.string().min(1),
  overflowHandling: z.string().min(1),
  ...DecompositionMetaBase,
});
export type DecomposedResponsiveSpec = z.infer<typeof DecomposedResponsiveSpecSchema>;

export const DecomposedTestSpecSchema = z.object({
  id: z.string().regex(/^DTST-[0-9]+$/),
  targetIds: z.array(z.string()),
  category: z.enum([
    'FUNCTIONAL',
    'ACCESSIBILITY',
    'RESPONSIVE',
    'FAILURE_STATE',
    'SECURITY',
    'BROWNFIELD_REGRESSION',
  ]),
  criterion: z.string().min(1),
  verificationMethod: z.enum(['UNIT', 'INTEGRATION', 'E2E_BROWSER', 'AXE_A11Y', 'MANUAL_REVIEW']),
  failureStateCovered: z.string().optional(),
  ...DecompositionMetaBase,
});
export type DecomposedTestSpec = z.infer<typeof DecomposedTestSpecSchema>;

export const NonApplicableDimensionSchema = z.object({
  level: z.enum([
    'pages',
    'sections',
    'components',
    'interactions',
    'data',
    'accessibility',
    'responsive',
    'testing',
  ]),
  reason: z.string().min(1),
});
export type NonApplicableDimension = z.infer<typeof NonApplicableDimensionSchema>;

export const TraceabilityChainSchema = z.object({
  chainId: z.string().regex(/^TRC-[0-9]+$/),
  userRequirementId: z.string().min(1),
  clarifiedDecisionIds: z.array(z.string().regex(/^DEC-[0-9]+$/)),
  pageIds: z.array(z.string().regex(/^DPG-[0-9]+$/)),
  sectionIds: z.array(z.string().regex(/^DSEC-[0-9]+$/)),
  componentIds: z.array(z.string().regex(/^DCMP-[0-9]+$/)),
  interactionIds: z.array(z.string().regex(/^DINT-[0-9]+$/)),
  testIds: z.array(z.string().regex(/^DTST-[0-9]+$/)),
});
export type TraceabilityChain = z.infer<typeof TraceabilityChainSchema>;

export const RequirementDecompositionSchema = z.object({
  status: z.enum(['COMPLETE', 'PARTIAL_PENDING_CLARIFICATION', 'BLOCKED']),
  statusReason: z.string().min(1),
  pages: z.array(DecomposedPageSpecSchema),
  sections: z.array(DecomposedSectionSpecSchema),
  components: z.array(DecomposedComponentSpecSchema),
  interactions: z.array(DecomposedInteractionSpecSchema),
  dataRequirements: z.array(DecomposedDataSpecSchema),
  accessibility: z.array(DecomposedAccessibilitySpecSchema),
  responsive: z.array(DecomposedResponsiveSpecSchema),
  tests: z.array(DecomposedTestSpecSchema),
  nonApplicableDimensions: z.array(NonApplicableDimensionSchema),
  traceabilityChains: z.array(TraceabilityChainSchema),
  limitations: z.array(z.string()),
});
export type RequirementDecomposition = z.infer<typeof RequirementDecompositionSchema>;

export const RequirementTraceEntrySchema = z.object({
  requirementId: z.string().min(1),
  dimension: z.string().min(1),
  origin: RequirementOriginSchema,
  sourceExcerpt: z.string().min(1),
  approvalStatus: RequirementApprovalStatusSchema,
  linkedPhase05Patterns: z.array(z.string()).optional(),
});
export type RequirementTraceEntry = z.infer<typeof RequirementTraceEntrySchema>;

export const SecurityFlagSchema = z.object({
  code: z.enum([
    'PROMPT_INJECTION_DETECTED',
    'SECRET_REDACTED',
    'UNTRUSTED_TOOL_INSTRUCTION',
    'PATH_TRAVERSAL_ATTEMPT',
    'INPUT_TRUNCATED_LIMIT',
    'INVALID_EXTERNAL_OUTPUT_REJECTED',
  ]),
  severity: z.enum(['CRITICAL', 'HIGH', 'MEDIUM', 'INFO']),
  message: z.string().min(1),
  source: z.enum(['USER_INPUT', 'PROJECT_CONTEXT', 'AGENT_OUTPUT']),
});
export type SecurityFlag = z.infer<typeof SecurityFlagSchema>;

export const RequirementIntelligenceContentSchema = z.object({
  productIdentity: z.object({
    name: z.string(),
    summary: z.string(),
    mode: z.enum(['GREENFIELD', 'BROWNFIELD']),
    inputFormat: z.enum([
      'ONE_LINE',
      'DETAILED_TEXT',
      'BULLET_LIST',
      'CONVERSATION',
      'STRUCTURED_JSON',
      'MIXED',
    ]),
    detectedLanguageHint: z.enum(['en', 'hinglish', 'unknown']),
    revision: z.number().int().positive(),
    hasUnresolvedIdentity: z.boolean(),
  }),
  productCategory: z.object({
    primary: ProductCategoryEnumSchema,
    secondary: z.array(ProductCategoryEnumSchema),
    evidence: z.array(z.string()),
    confidence: RequirementConfidenceSchema,
    unresolvedAmbiguity: z.string().optional(),
    origin: RequirementOriginSchema,
    phase05Patterns: z.array(z.string()),
  }),
  targetAudience: z.object({
    status: z.enum(['STATED', 'PARTIALLY_INFERRED', 'UNRESOLVED']),
    segmentType: z.enum(['B2B', 'B2C', 'B2B_AND_B2C', 'INTERNAL', 'UNKNOWN']),
    primaryUsers: z.array(RequirementProvenanceItemSchema),
    secondaryUsers: z.array(RequirementProvenanceItemSchema),
    goals: z.array(RequirementProvenanceItemSchema),
    needs: z.array(RequirementProvenanceItemSchema),
    technicalFamiliarity: z.enum(['BEGINNER', 'INTERMEDIATE', 'TECHNICAL', 'MIXED', 'UNKNOWN']),
    experienceLevel: z.string(),
    accessibilityNeeds: z.array(RequirementProvenanceItemSchema),
    deviceContext: z.array(RequirementProvenanceItemSchema),
    geographicOrLanguage: z.array(RequirementProvenanceItemSchema),
  }),
  businessGoals: z.object({
    status: z.enum(['STATED', 'PARTIALLY_INFERRED', 'UNRESOLVED']),
    goals: z.array(
      RequirementProvenanceItemSchema.extend({
        goalType: z.string(),
        measurable: z.boolean(),
      }),
    ),
    proposedMetrics: z.array(RequirementProvenanceItemSchema),
  }),
  websiteType: z.object({
    primary: WebsiteTypeEnumSchema,
    secondary: z.array(WebsiteTypeEnumSchema),
    engagementMode: EngagementModeSchema,
    evidence: z.array(z.string()),
    confidence: RequirementConfidenceSchema,
    origin: RequirementOriginSchema,
  }),
  pages: z.object({
    status: z.enum(['STATED', 'PARTIALLY_PROPOSED', 'UNRESOLVED']),
    items: z.array(PlannedPageSchema),
  }),
  functionalRequirements: z.array(FunctionalRequirementItemSchema),
  brandPersonality: z.object({
    status: z.enum(['STATED', 'UNRESOLVED']),
    attributes: z.array(BrandAttributeSchema),
    avoidPrescriptionsNote: z.string(),
  }),
  contentRequirements: z.object({
    status: z.enum(['STATED', 'MISSING_CRITICAL_ASSETS', 'UNRESOLVED']),
    items: z.array(ContentRequirementItemSchema),
  }),
  visualPreferences: z.object({
    status: z.enum(['STATED', 'PARTIALLY_INFERRED', 'UNRESOLVED']),
    themeMode: z.enum(['LIGHT', 'DARK', 'SYSTEM', 'DUAL', 'UNRESOLVED']),
    preserveExistingIdentity: z.boolean(),
    items: z.array(VisualPreferenceItemSchema),
  }),
  existingConstraints: z.object({
    status: z.enum(['STATED', 'PROJECT_DERIVED', 'UNKNOWN']),
    items: z.array(ConstraintItemSchema),
  }),
  technologyRestrictions: z.object({
    status: z.enum(['STATED', 'PROJECT_DERIVED', 'CONFLICTED', 'UNKNOWN']),
    items: z.array(TechnologyRestrictionItemSchema),
  }),
  priorities: z.object({
    mandatory: z.array(z.string()),
    preferred: z.array(z.string()),
    optional: z.array(z.string()),
    prohibited: z.array(z.string()),
  }),
  assumptions: z.array(RequirementAssumptionSchema),
  ambiguities: z.array(RequirementAmbiguitySchema),
  conflicts: z.array(RequirementConflictSchema),
  clarificationQuestions: z.array(ClarificationQuestionSchema),
  missingDetails: z.array(MissingDetailSchema).optional(),
  decisions: z.array(ClarificationDecisionSchema).optional(),
  decomposition: RequirementDecompositionSchema.optional(),
  traceability: z.array(RequirementTraceEntrySchema),
  acceptanceCriteria: z.array(z.string()),
  readiness: z.object({
    status: ImplementationReadinessSchema,
    reasons: z.array(z.string()),
    blockingCount: z.number().int().nonnegative(),
    openQuestionsCount: z.number().int().nonnegative(),
    conflictCount: z.number().int().nonnegative(),
  }),
  securityFlags: z.array(SecurityFlagSchema),
  processingBoundaries: z.object({
    deterministicStages: z.array(z.string()),
    agentAssistedAdapterUsed: z.boolean(),
    adapterName: z.string().optional(),
    limitations: z.array(z.string()),
  }),
  brownfieldContext: z
    .object({
      projectName: z.string(),
      framework: z.string(),
      router: z.string(),
      language: z.string(),
      stylingEngine: z.string(),
      tailwindVersion: z.string().optional(),
      existingRoutesCount: z.number().int().nonnegative(),
      existingComponentsCount: z.number().int().nonnegative(),
      analysisStatus: z.enum(['SUCCESS', 'PARTIAL', 'FAILED']),
      monorepoApp: z.string().optional(),
      incompleteEvidenceWarning: z.string().optional(),
    })
    .optional(),
});
export type RequirementIntelligenceContent = z.infer<typeof RequirementIntelligenceContentSchema>;

export const RequirementIntelligenceResultSchema = z.object({
  $schema: z
    .literal('https://schemas.uiforge.dev/v1/requirement-intelligence.json')
    .default('https://schemas.uiforge.dev/v1/requirement-intelligence.json'),
  execution: z.object({
    analysisId: z.string().uuid(),
    timestamp: z.string().datetime(),
    durationMs: z.number().nonnegative(),
    engineVersion: z.string(),
  }),
  requirements: RequirementIntelligenceContentSchema,
});
export type RequirementIntelligenceResult = z.infer<typeof RequirementIntelligenceResultSchema>;

export const StructuredRequirementInputSchema = z
  .object({
    projectName: z.string().min(1).max(160).optional(),
    summary: z.string().min(1).max(20_000).optional(),
    productCategory: z
      .union([ProductCategoryEnumSchema, z.array(ProductCategoryEnumSchema)])
      .optional(),
    websiteType: z.union([WebsiteTypeEnumSchema, z.array(WebsiteTypeEnumSchema)]).optional(),
    engagementMode: EngagementModeSchema.optional(),
    targetAudience: z.array(z.string().min(1).max(500)).max(50).optional(),
    businessGoals: z.array(z.string().min(1).max(500)).max(50).optional(),
    requiredPages: z.array(z.string().min(1).max(200)).max(100).optional(),
    excludedPages: z.array(z.string().min(1).max(200)).max(100).optional(),
    functionalRequirements: z
      .array(
        z.union([
          z.string().min(1).max(1000),
          z.object({
            title: z.string().min(1).max(300),
            description: z.string().min(1).max(1000).optional(),
            actor: z.string().min(1).max(120).optional(),
            priority: RequirementPrioritySchema.optional(),
            acceptanceCriteria: z.array(z.string().min(1).max(500)).max(20).optional(),
          }),
        ]),
      )
      .max(100)
      .optional(),
    brandPersonality: z.array(z.string().min(1).max(120)).max(30).optional(),
    contentRequirements: z.array(z.string().min(1).max(500)).max(100).optional(),
    providedAssets: z.array(z.string().min(1).max(500)).max(100).optional(),
    visualPreferences: z.array(z.string().min(1).max(500)).max(100).optional(),
    dislikedStyles: z.array(z.string().min(1).max(500)).max(50).optional(),
    constraints: z.array(z.string().min(1).max(500)).max(100).optional(),
    requiredTechnologies: z.array(z.string().min(1).max(200)).max(50).optional(),
    prohibitedTechnologies: z.array(z.string().min(1).max(200)).max(50).optional(),
    rawText: z.string().max(100_000).optional(),
  })
  .strict();
export type StructuredRequirementInput = z.infer<typeof StructuredRequirementInputSchema>;

// ============================================================================
// 31. PRODUCT SPECIFICATION & VALIDATION SCHEMAS
//     (uiforge.contract.product-specification.v1)
// ============================================================================

export const SpecProvenanceTagSchema = z.enum(['CONFIRMED', 'INFERRED', 'PROPOSED', 'UNRESOLVED']);
export type SpecProvenanceTag = z.infer<typeof SpecProvenanceTagSchema>;

export const SpecPageItemSchema = z
  .object({
    id: z.string().min(1),
    name: z.string().min(1),
    route: z.string().regex(/^\//, 'Route must start with "/"'),
    purpose: z.string().min(1),
    classification: PageClassificationSchema,
    origin: RequirementOriginSchema,
    confidence: RequirementConfidenceSchema,
    approvalStatus: RequirementApprovalStatusSchema,
    provenanceTag: SpecProvenanceTagSchema,
    dependencies: z.array(z.string()),
    existingRouteMatch: z.string().optional(),
    sourceEvidence: z.string().min(1),
  })
  .strict();
export type SpecPageItem = z.infer<typeof SpecPageItemSchema>;

export const SpecPersonaItemSchema = z
  .object({
    id: z.string().regex(/^PER-[0-9]+$/),
    roleLabel: z.string().min(1),
    goals: z.array(z.string()),
    needs: z.array(z.string()),
    technicalFamiliarity: z.enum(['BEGINNER', 'INTERMEDIATE', 'TECHNICAL', 'MIXED', 'UNKNOWN']),
    origin: RequirementOriginSchema,
    confidence: RequirementConfidenceSchema,
    approvalStatus: RequirementApprovalStatusSchema,
    provenanceTag: SpecProvenanceTagSchema,
    sourceEvidence: z.string().min(1),
  })
  .strict();
export type SpecPersonaItem = z.infer<typeof SpecPersonaItemSchema>;

export const SpecUserJourneySchema = z
  .object({
    id: z.string().regex(/^JRN-[0-9]+$/),
    title: z.string().min(1),
    actor: z.string().min(1),
    goal: z.string().min(1),
    entryPageId: z.string().min(1),
    steps: z
      .array(
        z
          .object({
            order: z.number().int().positive(),
            action: z.string().min(1),
            pageId: z.string().optional(),
            requirementId: z.string().optional(),
            expectedFeedback: z.string().min(1),
          })
          .strict(),
      )
      .min(1),
    successOutcome: z.string().min(1),
    failureStates: z.array(z.string()),
    origin: RequirementOriginSchema,
    approvalStatus: RequirementApprovalStatusSchema,
    provenanceTag: SpecProvenanceTagSchema,
  })
  .strict();
export type SpecUserJourney = z.infer<typeof SpecUserJourneySchema>;

export const SpecFunctionalReqSchema = z
  .object({
    id: z.string().regex(/^REQ-[A-Z0-9-]+$/),
    title: z.string().min(1),
    description: z.string().min(1),
    actor: z.string().min(1),
    expectedBehavior: z.string().min(1),
    category: z.string().min(1),
    priority: RequirementPrioritySchema,
    dependencies: z.array(z.string()),
    constraints: z.array(z.string()),
    acceptanceCriteria: z.array(z.string()),
    origin: RequirementOriginSchema,
    confidence: RequirementConfidenceSchema,
    approvalStatus: RequirementApprovalStatusSchema,
    provenanceTag: SpecProvenanceTagSchema,
    sourceEvidence: z.string().min(1),
    decomposedComponentIds: z.array(z.string()),
    decomposedInteractionIds: z.array(z.string()),
    testIds: z.array(z.string()),
  })
  .strict();
export type SpecFunctionalReq = z.infer<typeof SpecFunctionalReqSchema>;

export const SpecNonFunctionalReqSchema = z
  .object({
    id: z.string().regex(/^NFR-[0-9]+$/),
    category: z.enum([
      'accessibility',
      'responsive',
      'performance',
      'security',
      'privacy',
      'browser-compatibility',
      'reliability',
      'other',
    ]),
    statement: z.string().min(1),
    measurableTarget: z.string().optional(),
    priority: RequirementPrioritySchema,
    origin: RequirementOriginSchema,
    confidence: RequirementConfidenceSchema,
    approvalStatus: RequirementApprovalStatusSchema,
    provenanceTag: SpecProvenanceTagSchema,
    sourceEvidence: z.string().min(1),
  })
  .strict();
export type SpecNonFunctionalReq = z.infer<typeof SpecNonFunctionalReqSchema>;

export const SpecAcceptanceCriterionSchema = z
  .object({
    id: z.string().regex(/^AC-[0-9]+$/),
    category: z.enum([
      'FUNCTIONAL',
      'ACCESSIBILITY',
      'RESPONSIVE',
      'FAILURE_STATE',
      'SECURITY',
      'BROWNFIELD_REGRESSION',
      'GOVERNANCE',
    ]),
    statement: z.string().min(1),
    verificationMethod: z.enum(['UNIT', 'INTEGRATION', 'E2E_BROWSER', 'AXE_A11Y', 'MANUAL_REVIEW']),
    linkedRequirementIds: z.array(z.string()),
    linkedTestIds: z.array(z.string()),
    origin: RequirementOriginSchema,
    approvalStatus: RequirementApprovalStatusSchema,
    provenanceTag: SpecProvenanceTagSchema,
  })
  .strict();
export type SpecAcceptanceCriterion = z.infer<typeof SpecAcceptanceCriterionSchema>;

export const ProductSpecificationSchema = z
  .object({
    $schema: z
      .literal('https://schemas.uiforge.dev/v1/product-specification.json')
      .default('https://schemas.uiforge.dev/v1/product-specification.json'),
    specificationVersion: z.literal('1.0.0').default('1.0.0'),
    revision: z.number().int().positive(),
    productContext: z
      .object({
        name: z.string().min(1),
        summary: z.string().min(1),
        originalUserIntent: z.string().min(1),
        mode: z.enum(['GREENFIELD', 'BROWNFIELD']),
        engagementMode: EngagementModeSchema,
        inputFormat: z.enum([
          'ONE_LINE',
          'DETAILED_TEXT',
          'BULLET_LIST',
          'CONVERSATION',
          'STRUCTURED_JSON',
          'MIXED',
        ]),
        primaryCategory: ProductCategoryEnumSchema,
        secondaryCategories: z.array(ProductCategoryEnumSchema),
        websiteType: WebsiteTypeEnumSchema,
        phase05Patterns: z.array(z.string()),
        brownfieldProject: z
          .object({
            projectName: z.string().min(1),
            framework: z.string().min(1),
            router: z.string().min(1),
            language: z.string().min(1),
            stylingEngine: z.string().min(1),
            existingRoutesCount: z.number().int().nonnegative(),
            existingComponentsCount: z.number().int().nonnegative(),
            analysisStatus: z.enum(['SUCCESS', 'PARTIAL', 'FAILED']),
          })
          .strict()
          .optional(),
        origin: RequirementOriginSchema,
        confidence: RequirementConfidenceSchema,
        provenanceTag: SpecProvenanceTagSchema,
      })
      .strict(),
    targetAudience: z
      .object({
        status: z.enum(['STATED', 'PARTIALLY_INFERRED', 'UNRESOLVED']),
        segmentType: z.enum(['B2B', 'B2C', 'B2B_AND_B2C', 'INTERNAL', 'UNKNOWN']),
        technicalFamiliarity: z.enum(['BEGINNER', 'INTERMEDIATE', 'TECHNICAL', 'MIXED', 'UNKNOWN']),
        primaryUsers: z.array(RequirementProvenanceItemSchema),
        secondaryUsers: z.array(RequirementProvenanceItemSchema),
        accessibilityNeeds: z.array(RequirementProvenanceItemSchema),
        deviceContext: z.array(RequirementProvenanceItemSchema),
        geographicOrLanguage: z.array(RequirementProvenanceItemSchema),
        provenanceTag: SpecProvenanceTagSchema,
      })
      .strict(),
    userPersonas: z
      .object({
        status: z.enum(['DERIVED_FROM_STATED_ROLES', 'UNRESOLVED']),
        items: z.array(SpecPersonaItemSchema),
        unresolvedReason: z.string().optional(),
        fabricationGuard: z.string().min(1),
      })
      .strict(),
    businessGoals: z
      .object({
        status: z.enum(['STATED', 'PARTIALLY_INFERRED', 'UNRESOLVED']),
        goals: z.array(
          RequirementProvenanceItemSchema.extend({
            goalType: z.string(),
            measurable: z.boolean(),
            provenanceTag: SpecProvenanceTagSchema,
          }),
        ),
        proposedMetrics: z.array(RequirementProvenanceItemSchema),
        unresolvedReason: z.string().optional(),
      })
      .strict(),
    requiredPages: z
      .object({
        status: z.enum(['STATED', 'PARTIALLY_PROPOSED', 'UNRESOLVED']),
        confirmed: z.array(SpecPageItemSchema),
        proposed: z.array(SpecPageItemSchema),
        outOfScope: z.array(SpecPageItemSchema),
        unresolved: z.array(SpecPageItemSchema),
      })
      .strict(),
    userJourneys: z
      .object({
        status: z.enum(['DERIVED', 'PARTIAL', 'UNRESOLVED']),
        items: z.array(SpecUserJourneySchema),
        unresolvedReason: z.string().optional(),
      })
      .strict(),
    functionalRequirements: z
      .object({
        status: z.enum(['STATED', 'PARTIALLY_INFERRED', 'UNRESOLVED']),
        items: z.array(SpecFunctionalReqSchema),
      })
      .strict(),
    nonFunctionalRequirements: z
      .object({
        items: z.array(SpecNonFunctionalReqSchema),
      })
      .strict(),
    visualConstraints: z
      .object({
        status: z.enum(['STATED', 'PARTIALLY_INFERRED', 'UNRESOLVED']),
        themeMode: z.enum(['LIGHT', 'DARK', 'SYSTEM', 'DUAL', 'UNRESOLVED']),
        preserveExistingIdentity: z.boolean(),
        brandPersonality: z.array(BrandAttributeSchema),
        items: z.array(VisualPreferenceItemSchema),
        contentAssets: z.array(ContentRequirementItemSchema),
        provenanceTag: SpecProvenanceTagSchema,
      })
      .strict(),
    technicalConstraints: z
      .object({
        status: z.enum(['STATED', 'PROJECT_DERIVED', 'CONFLICTED', 'UNKNOWN']),
        technologies: z.array(TechnologyRestrictionItemSchema),
        constraints: z.array(ConstraintItemSchema),
        dataIntegrations: z.array(DecomposedDataSpecSchema),
        provenanceTag: SpecProvenanceTagSchema,
      })
      .strict(),
    acceptanceCriteria: z
      .object({
        items: z.array(SpecAcceptanceCriterionSchema),
      })
      .strict(),
    openQuestions: z
      .object({
        questions: z.array(ClarificationQuestionSchema),
        missingDetails: z.array(MissingDetailSchema),
        conflicts: z.array(RequirementConflictSchema),
        assumptions: z.array(RequirementAssumptionSchema),
        deferredDecisions: z.array(ClarificationDecisionSchema),
        rejectedDecisions: z.array(ClarificationDecisionSchema),
      })
      .strict(),
    readiness: z
      .object({
        status: ImplementationReadinessSchema,
        reasons: z.array(z.string()),
        blockingCount: z.number().int().nonnegative(),
        openQuestionsCount: z.number().int().nonnegative(),
        conflictCount: z.number().int().nonnegative(),
      })
      .strict(),
    provenanceSummary: z
      .object({
        confirmedCount: z.number().int().nonnegative(),
        inferredCount: z.number().int().nonnegative(),
        proposedCount: z.number().int().nonnegative(),
        unresolvedCount: z.number().int().nonnegative(),
        confirmedDecisions: z.array(ClarificationDecisionSchema),
        supersededDecisions: z.array(ClarificationDecisionSchema),
        traceabilityChains: z.array(TraceabilityChainSchema),
        securityFlags: z.array(SecurityFlagSchema),
        limitations: z.array(z.string()),
      })
      .strict(),
  })
  .strict();
export type ProductSpecification = z.infer<typeof ProductSpecificationSchema>;

export const ValidationIssueSchema = z
  .object({
    id: z.string().regex(/^VAL-[0-9]+$/),
    check: z.enum([
      'SCHEMA',
      'REQUIRED_SEMANTIC',
      'CONTRADICTION',
      'COVERAGE',
      'PROVENANCE_ASSUMPTION',
      'TRACEABILITY',
      'READINESS',
      'SNAPSHOT_INTEGRITY',
    ]),
    severity: z.enum(['ERROR', 'WARNING', 'INFO']),
    path: z.string().min(1),
    message: z.string().min(1),
    relatedIds: z.array(z.string()),
    remediation: z.string().min(1),
  })
  .strict();
export type ValidationIssue = z.infer<typeof ValidationIssueSchema>;

export const SpecificationValidationReportSchema = z
  .object({
    $schema: z
      .literal('https://schemas.uiforge.dev/v1/specification-validation.json')
      .default('https://schemas.uiforge.dev/v1/specification-validation.json'),
    valid: z.boolean(),
    status: z.enum(['VALID', 'VALID_WITH_WARNINGS', 'INVALID']),
    checkedAt: z.string().datetime(),
    schemaVersion: z.literal('1.0.0'),
    summary: z
      .object({
        errorCount: z.number().int().nonnegative(),
        warningCount: z.number().int().nonnegative(),
        infoCount: z.number().int().nonnegative(),
        confirmedItems: z.number().int().nonnegative(),
        inferredItems: z.number().int().nonnegative(),
        proposedItems: z.number().int().nonnegative(),
        unresolvedItems: z.number().int().nonnegative(),
      })
      .strict(),
    checks: z
      .object({
        schemaValid: z.boolean(),
        semanticsValid: z.boolean(),
        contradictionsDetected: z.boolean(),
        coverageGapsDetected: z.boolean(),
        provenanceVerified: z.boolean(),
        assumptionsSafe: z.boolean(),
        traceabilityComplete: z.boolean(),
        readinessConsistent: z.boolean(),
        snapshotIntegrityValid: z.boolean().optional(),
      })
      .strict(),
    issues: z.array(ValidationIssueSchema),
    limitations: z.array(z.string()),
  })
  .strict();
export type SpecificationValidationReport = z.infer<typeof SpecificationValidationReportSchema>;

export const SpecificationChangeEntrySchema = z
  .object({
    kind: z.enum(['ADDED', 'REMOVED', 'MODIFIED']),
    section: z.string().min(1),
    itemId: z.string().min(1),
    summary: z.string().min(1),
  })
  .strict();
export type SpecificationChangeEntry = z.infer<typeof SpecificationChangeEntrySchema>;

export const ProductSpecificationSnapshotSchema = z
  .object({
    $schema: z
      .literal('https://schemas.uiforge.dev/v1/product-specification-snapshot.json')
      .default('https://schemas.uiforge.dev/v1/product-specification-snapshot.json'),
    snapshotId: z.string().uuid(),
    revision: z.number().int().positive(),
    contentHash: z.string().regex(/^[a-f0-9]{64}$/),
    parentSnapshotHash: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
    createdAt: z.string().datetime(),
    sourceAnalysisId: z.string().uuid(),
    specification: ProductSpecificationSchema,
    validation: SpecificationValidationReportSchema,
    changesFromPrevious: z.array(SpecificationChangeEntrySchema),
  })
  .strict();
export type ProductSpecificationSnapshot = z.infer<typeof ProductSpecificationSnapshotSchema>;

// ============================================================================
// 32. VISUAL DIRECTION PROFILE SCHEMA (uiforge.contract.visual-direction-profile.v1)
// ============================================================================

export const EpistemicTierSchema = z.enum([
  'NORMATIVE_STANDARD',
  'EVIDENCE_SUPPORTED_HEURISTIC',
  'CONTEXTUAL_CONVENTION',
  'SUBJECTIVE_PREFERENCE',
]);
export type EpistemicTier = z.infer<typeof EpistemicTierSchema>;

export const VisualDirectionIdSchema = z.string().regex(/^VDIR-[A-Z0-9]+(?:-[A-Z0-9]+)*$/);
export type VisualDirectionId = z.infer<typeof VisualDirectionIdSchema>;

export const DirectionScannabilityFocusSchema = z.enum([
  'READING_IMMERSION',
  'TASK_EXECUTION',
  'DATA_SCANNING',
  'DISCOVERY_EXPLORATION',
  'BRAND_EXPRESSION',
]);
export type DirectionScannabilityFocus = z.infer<typeof DirectionScannabilityFocusSchema>;

export const DirectionThemeModeSchema = z.enum(['LIGHT', 'DARK', 'DUAL', 'SYSTEM']);
export type DirectionThemeMode = z.infer<typeof DirectionThemeModeSchema>;

export const DirectionDimensionProfileSchema = z
  .object({
    informationDensity: z.number().int().min(1).max(5),
    whitespaceRatio: z.number().int().min(1).max(5),
    typographicContrast: z.number().int().min(1).max(5),
    structuralRigidity: z.number().int().min(1).max(5),
    colorChroma: z.number().int().min(1).max(5),
    surfaceElevation: z.number().int().min(1).max(5),
    motionExpressiveness: z.number().int().min(1).max(5),
    cornerGeometry: z.number().int().min(1).max(5),
    ornamentation: z.number().int().min(1).max(5),
    contentScannabilityFocus: DirectionScannabilityFocusSchema,
  })
  .strict();
export type DirectionDimensionProfile = z.infer<typeof DirectionDimensionProfileSchema>;

export const DirectionEvidenceRefSchema = z
  .object({
    evidenceId: z.string().regex(/^EVID-[A-Z0-9]+-\d{3}$/),
    relevance: z.string().min(1),
  })
  .strict();
export type DirectionEvidenceRef = z.infer<typeof DirectionEvidenceRefSchema>;

export const DirectionEpistemicClaimSchema = z
  .object({
    statement: z.string().min(1),
    epistemicTier: EpistemicTierSchema,
    confidence: RequirementConfidenceSchema,
    evidenceIds: z.array(z.string().regex(/^EVID-[A-Z0-9]+-\d{3}$/)),
    limitations: z.string().min(1).optional(),
  })
  .strict();
export type DirectionEpistemicClaim = z.infer<typeof DirectionEpistemicClaimSchema>;

export const DirectionHybridCompatibilitySchema = z
  .object({
    directionId: VisualDirectionIdSchema,
    blendRationale: z.string().min(1),
    balanceRule: z.string().min(1),
  })
  .strict();
export type DirectionHybridCompatibility = z.infer<typeof DirectionHybridCompatibilitySchema>;

export const DirectionEvaluationCriterionSchema = z
  .object({
    id: z.string().regex(/^VEVAL-[A-Z0-9]+-\d{2}$/),
    metric: z.string().min(1),
    target: z.string().min(1),
    epistemicTier: EpistemicTierSchema,
    verificationMethod: z.enum(['AUTOMATED_STATIC', 'AUTOMATED_BROWSER', 'HUMAN_REVIEW']),
  })
  .strict();
export type DirectionEvaluationCriterion = z.infer<typeof DirectionEvaluationCriterionSchema>;

export const VisualDirectionProfileSchema = z
  .object({
    $schema: z
      .literal('https://schemas.uiforge.dev/v1/visual-direction-profile.json')
      .default('https://schemas.uiforge.dev/v1/visual-direction-profile.json'),
    id: VisualDirectionIdSchema,
    slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
    name: z.string().min(1),
    version: z.string().regex(/^\d+\.\d+\.\d+$/),
    status: z.enum(['CANONICAL', 'CUSTOM', 'DEPRECATED']),
    coreArchetype: z.string().min(10),
    philosophy: z
      .object({
        designPhilosophy: z.string().min(10),
        definingCharacteristics: z.array(z.string().min(1)).min(3),
        emotionalImpact: z.array(z.string().min(1)).min(2),
        antiStereotypes: z.array(z.string().min(1)).min(2),
      })
      .strict(),
    applicability: z
      .object({
        suitableProductCategories: z.array(ProductCategoryEnumSchema).min(1),
        cautionedProductCategories: z.array(ProductCategoryEnumSchema),
        unsuitableProductCategories: z.array(ProductCategoryEnumSchema),
        targetAudiences: z.array(z.string().min(1)).min(2),
        businessGoals: z.array(z.string().min(1)).min(2),
        engagementModes: z.array(EngagementModeSchema).min(1),
        contextualLimitations: z.array(z.string().min(1)).min(2),
      })
      .strict(),
    composition: z
      .object({
        hierarchyStrategy: z.string().min(10),
        gridSystem: z.string().min(5),
        alignmentDiscipline: z.string().min(5),
        whitespaceStrategy: z.string().min(5),
        densityGuidance: z.string().min(5),
        layoutPatterns: z.array(z.string().min(1)).min(2),
        responsiveAdaptation: z.array(z.string().min(1)).min(2),
      })
      .strict(),
    typography: z
      .object({
        strategy: z.string().min(10),
        pairingPrinciples: z.array(z.string().min(1)).min(2),
        scaleApproach: z.string().min(5),
        measureGuidance: z.string().min(5),
        numeralTreatment: z.string().min(5),
        antiPatterns: z.array(z.string().min(1)).min(1),
      })
      .strict(),
    color: z
      .object({
        strategy: z.string().min(10),
        themeCompatibility: z.array(DirectionThemeModeSchema).min(1),
        contrastFloor: z.string().min(10),
        accentDiscipline: z.string().min(5),
        semanticColorRules: z.array(z.string().min(1)).min(2),
        paletteModes: z.array(z.string().min(1)).min(2),
      })
      .strict(),
    imageryAndTexture: z
      .object({
        imageryStrategy: z.string().min(5),
        iconographyStyle: z.string().min(5),
        visualTexture: z.string().min(5),
        mediaConstraints: z.array(z.string().min(1)).min(1),
      })
      .strict(),
    surfacesAndGeometry: z
      .object({
        componentGeometry: z.string().min(5),
        borderTreatment: z.string().min(5),
        elevationStyle: z.enum(['FLAT', 'SUBTLE', 'LAYERED', 'HAIRLINE_RULED', 'OFFSET_HARD']),
        surfaceHierarchy: z.string().min(5),
        cornerRadiusStrategy: z.string().min(5),
      })
      .strict(),
    interactionAndMotion: z
      .object({
        interactionStyle: z.string().min(5),
        feedbackPatterns: z.array(z.string().min(1)).min(2),
        motionPhilosophy: z.string().min(5),
        timingGuidance: z.string().min(5),
        reducedMotionBehavior: z.string().min(10),
        keyboardAndFocusStandards: z.array(z.string().min(1)).min(2),
      })
      .strict(),
    accessibilityAndUsability: z
      .object({
        normativeFloors: z.array(z.string().min(1)).min(3),
        aestheticConflictGuardrails: z.array(z.string().min(1)).min(2),
        usabilityConstraints: z.array(z.string().min(1)).min(2),
        cognitiveLoadNotes: z.string().min(5),
      })
      .strict(),
    adaptability: z
      .object({
        variations: z.array(z.string().min(1)).min(2),
        compatibleHybrids: z.array(DirectionHybridCompatibilitySchema).min(1),
        contextualExceptions: z.array(z.string().min(1)).min(1),
        commonMisuses: z.array(z.string().min(1)).min(2),
      })
      .strict(),
    antiGenericGuidance: z
      .object({
        antiPatternIds: z.array(z.string().regex(/^ANTI-[A-Z0-9]+-\d{3}$/)).min(2),
        designDirectives: z.array(z.string().min(1)).min(2),
        contextualAllowances: z.array(z.string().min(1)).min(1),
      })
      .strict(),
    evaluationCriteria: z.array(DirectionEvaluationCriterionSchema).min(3),
    positivePatternIds: z.array(z.string().regex(/^PATT-[A-Z]+-\d{3}$/)).min(1),
    evidence: z.array(DirectionEvidenceRefSchema).min(2),
    claims: z.array(DirectionEpistemicClaimSchema).min(4),
    dimensions: DirectionDimensionProfileSchema,
    brownfieldCompatibility: z
      .object({
        identityPreservationRule: z.string().min(10),
        safeTokenAdjustments: z.array(z.string().min(1)).min(2),
        requiresExplicitApproval: z.array(z.string().min(1)).min(2),
      })
      .strict(),
    provenance: z
      .object({
        source: z.enum(['UIFORGE_PHASE_08_1_CANONICAL', 'USER_EXTENSION', 'PROJECT_DERIVED']),
        authoredVersion: z.string().regex(/^\d+\.\d+\.\d+$/),
        lastReviewed: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      })
      .strict(),
  })
  .strict();
export type VisualDirectionProfile = z.infer<typeof VisualDirectionProfileSchema>;

export const VisualDirectionComparisonSchema = z
  .object({
    leftId: VisualDirectionIdSchema,
    rightId: VisualDirectionIdSchema,
    normalizedDistance: z.number().min(0).max(1),
    distinctivenessLevel: z.enum(['HIGH', 'MODERATE', 'LOW_OVERLAP_RISK']),
    axisDeltas: z.record(z.string(), z.number().int().min(-4).max(4)),
    sharedSuitableCategories: z.array(ProductCategoryEnumSchema),
    leftOnlyCategories: z.array(ProductCategoryEnumSchema),
    rightOnlyCategories: z.array(ProductCategoryEnumSchema),
    explicitHybridCompatible: z.boolean(),
    hybridNote: z.string().optional(),
    sharedAccessibilityFloor: z.string().min(1),
  })
  .strict();
export type VisualDirectionComparison = z.infer<typeof VisualDirectionComparisonSchema>;

export const VisualDirectionHybridSchema = z
  .object({
    hybridId: z.string().min(1),
    primaryId: VisualDirectionIdSchema,
    secondaryId: VisualDirectionIdSchema,
    secondaryWeight: z.number().min(0.1).max(0.45),
    compatibilityStatus: z.enum(['COMPATIBLE', 'EXPERIMENTAL_CAUTION']),
    blendedDimensions: DirectionDimensionProfileSchema,
    inheritedFromPrimary: z.array(z.string().min(1)),
    borrowedFromSecondary: z.array(z.string().min(1)),
    conflictNotes: z.array(z.string()),
    accessibilityFloor: z.string().min(1),
    balanceRule: z.string().min(1),
  })
  .strict();
export type VisualDirectionHybrid = z.infer<typeof VisualDirectionHybridSchema>;

export const DirectionCompatibilityAssessmentSchema = z
  .object({
    directionId: VisualDirectionIdSchema,
    name: z.string().min(1),
    fit: z.enum(['SUITABLE', 'CAUTION', 'UNSUITABLE', 'CONDITIONAL_BROWNFIELD']),
    reasons: z.array(z.string().min(1)).min(1),
    warnings: z.array(z.string()),
    themeCompatible: z.boolean(),
    brownfieldPreservationRequired: z.boolean(),
    preservesUserConstraints: z.boolean(),
    matchedPositivePatterns: z.array(z.string()),
  })
  .strict();
export type DirectionCompatibilityAssessment = z.infer<
  typeof DirectionCompatibilityAssessmentSchema
>;

// ============================================================================
// 33. DESIGN CONTEXT INTELLIGENCE SCHEMA (uiforge.contract.design-context.v1)
// ============================================================================

export const DesignContextFactStatusSchema = z.enum([
  'VERIFIED_FACT',
  'CONTEXTUAL_INFERENCE',
  'RECOMMENDATION',
  'UNKNOWN',
]);
export type DesignContextFactStatus = z.infer<typeof DesignContextFactStatusSchema>;

export const DesignContextDimensionKeySchema = z.enum([
  'industry',
  'brandIdentity',
  'audience',
  'productMaturity',
  'contentVolume',
  'conversionGoal',
  'interactionComplexity',
  'accessibilityRequirements',
  'existingVisualIdentity',
]);
export type DesignContextDimensionKey = z.infer<typeof DesignContextDimensionKeySchema>;

export const ProductMaturityStageSchema = z.enum([
  'PROTOTYPE',
  'MVP',
  'GROWING_PRODUCT',
  'ESTABLISHED_SYSTEM',
  'UNKNOWN',
]);
export type ProductMaturityStage = z.infer<typeof ProductMaturityStageSchema>;

export const ContentVolumeTierSchema = z.enum([
  'MINIMAL',
  'MODERATE',
  'HIGH',
  'MASSIVE',
  'UNKNOWN',
]);
export type ContentVolumeTier = z.infer<typeof ContentVolumeTierSchema>;

export const InteractionComplexityTierSchema = z.enum([
  'LOW',
  'MODERATE',
  'HIGH',
  'CRITICAL',
  'UNKNOWN',
]);
export type InteractionComplexityTier = z.infer<typeof InteractionComplexityTierSchema>;

export const ExistingIdentityStatusSchema = z.enum([
  'VERIFIED_PRESENT',
  'PARTIAL_EVIDENCE',
  'MINIMAL_DETECTED',
  'NOT_APPLICABLE_GREENFIELD',
  'UNKNOWN',
]);
export type ExistingIdentityStatus = z.infer<typeof ExistingIdentityStatusSchema>;

export const DesignContextFindingSchema = z
  .object({
    id: z.string().regex(/^DCXF-[A-Z0-9]+-\d{2}$/),
    statement: z.string().min(1),
    factStatus: DesignContextFactStatusSchema,
    epistemicTier: EpistemicTierSchema,
    confidence: RequirementConfidenceSchema,
    sourceEvidence: z.string().min(1),
    evidenceIds: z.array(z.string().regex(/^EVID-[A-Z0-9]+-\d{3}$/)),
    limitations: z.string().min(1).optional(),
  })
  .strict();
export type DesignContextFinding = z.infer<typeof DesignContextFindingSchema>;

export const DesignContextConstraintSchema = z
  .object({
    id: z.string().regex(/^DCXC-[A-Z0-9]+-\d{2}$/),
    statement: z.string().min(1),
    binding: z.boolean(),
    source: z.string().min(1),
    factStatus: DesignContextFactStatusSchema,
    preservedFromId: z.string().min(1).optional(),
  })
  .strict();
export type DesignContextConstraint = z.infer<typeof DesignContextConstraintSchema>;

export const DesignContextImplicationSchema = z
  .object({
    id: z.string().regex(/^DCXI-[A-Z0-9]+-\d{2}$/),
    implication: z.string().min(1),
    reason: z.string().min(10),
    affectedDimensions: z.array(DesignContextDimensionKeySchema).min(1),
    factStatus: DesignContextFactStatusSchema,
    directionGuidanceHint: z.string().min(1),
  })
  .strict();
export type DesignContextImplication = z.infer<typeof DesignContextImplicationSchema>;

const DesignContextDimensionBaseFields = {
  summary: z.string().min(1),
  confidence: RequirementConfidenceSchema,
  origin: RequirementOriginSchema,
  findings: z.array(DesignContextFindingSchema),
  constraints: z.array(DesignContextConstraintSchema),
  unresolvedQuestions: z.array(z.string().min(1)),
  implications: z.array(DesignContextImplicationSchema).min(1),
  downstreamDesignGuidance: z.array(z.string().min(1)).min(1),
  limitations: z.array(z.string().min(1)),
};

export const IndustryContextDimensionSchema = z
  .object({
    dimension: z.literal('industry'),
    status: z.enum(['STATED', 'MULTI_INDUSTRY', 'UNCONVENTIONAL', 'UNKNOWN']),
    primaryIndustry: ProductCategoryEnumSchema,
    secondaryIndustries: z.array(ProductCategoryEnumSchema),
    productCategory: ProductCategoryEnumSchema.optional(),
    interfaceType: WebsiteTypeEnumSchema.optional(),
    businessModelSignals: z.array(z.string().min(1)).optional(),
    classificationNote: z.string().min(1).optional(),
    isMultiIndustry: z.boolean(),
    isUnconventionalOrUnknown: z.boolean(),
    domainConventions: z.array(z.string().min(1)),
    regulatoryConsiderations: z.array(
      z
        .object({
          regulation: z.string().min(1),
          evidenceBasis: z.string().min(1),
          factStatus: DesignContextFactStatusSchema,
          applicabilityStatus: z
            .enum([
              'USER_STATED_REQUIRED',
              'USER_STATED_EXCLUDED',
              'CONDITIONAL_OR_TBD',
              'INFERRED_CONSIDERATION',
            ])
            .optional(),
        })
        .strict(),
    ),
    userExpectations: z.array(z.string().min(1)),
    trustRequirements: z.array(z.string().min(1)),
    antiStereotypeGuard: z.string().min(10),
    ...DesignContextDimensionBaseFields,
  })
  .strict();
export type IndustryContextDimension = z.infer<typeof IndustryContextDimensionSchema>;

export const BrandIdentityContextDimensionSchema = z
  .object({
    dimension: z.literal('brandIdentity'),
    status: z.enum(['STATED', 'PARTIAL', 'UNKNOWN']),
    personalityAttributes: z.array(z.string().min(1)),
    explicitAvoidances: z.array(z.string().min(1)),
    positioningSignals: z.array(z.string().min(1)),
    differentiationSignals: z.array(z.string().min(1)),
    visualExpressionNotes: z.array(z.string().min(1)),
    brandRestrictions: z.array(z.string().min(1)),
    antiStereotypeGuard: z.string().min(10),
    ...DesignContextDimensionBaseFields,
  })
  .strict();
export type BrandIdentityContextDimension = z.infer<typeof BrandIdentityContextDimensionSchema>;

export const AudienceContextDimensionSchema = z
  .object({
    dimension: z.literal('audience'),
    status: z.enum(['STATED', 'PARTIALLY_INFERRED', 'UNRESOLVED']),
    segmentType: z.enum(['B2B', 'B2C', 'B2B_AND_B2C', 'INTERNAL', 'UNKNOWN']),
    technicalFamiliarity: z.enum(['BEGINNER', 'INTERMEDIATE', 'TECHNICAL', 'MIXED', 'UNKNOWN']),
    primaryRoles: z.array(z.string().min(1)),
    secondaryRoles: z.array(z.string().min(1)),
    accessibilityNeeds: z.array(z.string().min(1)),
    behavioralExpectations: z.array(z.string().min(1)),
    interactionPreferences: z.array(z.string().min(1)),
    deviceContext: z.array(z.string().min(1)),
    geographicOrLanguage: z.array(z.string().min(1)),
    fabricationGuard: z.string().min(10),
    ...DesignContextDimensionBaseFields,
  })
  .strict();
export type AudienceContextDimension = z.infer<typeof AudienceContextDimensionSchema>;

export const ProductMaturityContextDimensionSchema = z
  .object({
    dimension: z.literal('productMaturity'),
    status: z.enum(['EVIDENCE_SUPPORTED', 'PARTIAL_EVIDENCE', 'UNKNOWN']),
    stage: ProductMaturityStageSchema,
    evidenceSignals: z.array(z.string().min(1)),
    isUncertain: z.boolean(),
    qualityIndependenceNote: z.string().min(10),
    ...DesignContextDimensionBaseFields,
  })
  .strict();
export type ProductMaturityContextDimension = z.infer<typeof ProductMaturityContextDimensionSchema>;

export const ContentVolumeContextDimensionSchema = z
  .object({
    dimension: z.literal('contentVolume'),
    status: z.enum(['EVIDENCE_SUPPORTED', 'PARTIAL_EVIDENCE', 'UNKNOWN']),
    tier: ContentVolumeTierSchema,
    estimatedPageCount: z.number().int().nonnegative(),
    estimatedDataEntityCount: z.number().int().nonnegative(),
    estimatedComponentCount: z.number().int().nonnegative(),
    contentTypes: z.array(z.string().min(1)),
    densityExpectation: z.enum(['SPACIOUS', 'BALANCED', 'DENSE', 'UNKNOWN']),
    hierarchyNeeds: z.array(z.string().min(1)),
    discoverabilityNeeds: z.array(z.string().min(1)),
    scalabilityNotes: z.array(z.string().min(1)),
    ...DesignContextDimensionBaseFields,
  })
  .strict();
export type ContentVolumeContextDimension = z.infer<typeof ContentVolumeContextDimensionSchema>;

export const ConversionGoalContextDimensionSchema = z
  .object({
    dimension: z.literal('conversionGoal'),
    status: z.enum(['STATED', 'PARTIALLY_INFERRED', 'UNRESOLVED']),
    primaryOutcomes: z.array(z.string().min(1)),
    secondaryOutcomes: z.array(z.string().min(1)),
    taskCompletionFlows: z.array(z.string().min(1)),
    commercialObjectives: z.array(z.string().min(1)),
    statedMeasurableCriteria: z.array(z.string().min(1)),
    proposedEvaluationCriteria: z.array(z.string().min(1)),
    fabricationGuard: z.string().min(10),
    ...DesignContextDimensionBaseFields,
  })
  .strict();
export type ConversionGoalContextDimension = z.infer<typeof ConversionGoalContextDimensionSchema>;

export const InteractionComplexityContextDimensionSchema = z
  .object({
    dimension: z.literal('interactionComplexity'),
    status: z.enum(['EVIDENCE_SUPPORTED', 'PARTIAL_EVIDENCE', 'UNKNOWN']),
    tier: InteractionComplexityTierSchema,
    activeRequirementCount: z.number().int().nonnegative(),
    excludedRequirementCount: z.number().int().nonnegative(),
    workflowDepth: z.enum(['SHALLOW', 'MULTI_STEP', 'DEEP_BRANCHING', 'UNKNOWN']),
    navigationComplexity: z.enum([
      'SINGLE_PAGE',
      'FLAT',
      'HIERARCHICAL',
      'MULTI_WORKSPACE',
      'UNKNOWN',
    ]),
    capabilities: z
      .object({
        hasForms: z.boolean(),
        hasSearchOrFilter: z.boolean(),
        hasCrud: z.boolean(),
        hasAuthOrRbac: z.boolean(),
        hasPayments: z.boolean(),
        hasDataTablesOrCharts: z.boolean(),
        hasRealTimeOrNotifications: z.boolean(),
      })
      .strict(),
    requiredInteractionStates: z.array(z.string().min(1)),
    dataDependencies: z.array(z.string().min(1)),
    cognitiveLoadLevel: z.enum(['LOW', 'MODERATE', 'HIGH', 'UNKNOWN']),
    ...DesignContextDimensionBaseFields,
  })
  .strict();
export type InteractionComplexityContextDimension = z.infer<
  typeof InteractionComplexityContextDimensionSchema
>;

export const AccessibilityContextRequirementSchema = z
  .object({
    statement: z.string().min(1),
    criterion: z.string().min(1),
    evidenceId: z.string().regex(/^EVID-[A-Z0-9]+-\d{3}$/),
    epistemicTier: EpistemicTierSchema,
  })
  .strict();
export type AccessibilityContextRequirement = z.infer<typeof AccessibilityContextRequirementSchema>;

export const AccessibilityContextDimensionSchema = z
  .object({
    dimension: z.literal('accessibilityRequirements'),
    status: z.enum(['BASELINE_AND_EXPLICIT', 'BASELINE_ONLY']),
    baselineStandard: z.literal('WCAG_2_2_AA'),
    normativeRequirements: z.array(AccessibilityContextRequirementSchema).min(3),
    recommendedEnhancements: z.array(AccessibilityContextRequirementSchema).min(1),
    explicitUserNeeds: z.array(z.string().min(1)),
    knownBrownfieldSignals: z.array(z.string().min(1)),
    inclusiveInteractionNotes: z.array(z.string().min(1)),
    normativeVsRecommendationNote: z.string().min(10),
    ...DesignContextDimensionBaseFields,
  })
  .strict();
export type AccessibilityContextDimension = z.infer<typeof AccessibilityContextDimensionSchema>;

export const ExistingVisualIdentityDimensionSchema = z
  .object({
    dimension: z.literal('existingVisualIdentity'),
    status: ExistingIdentityStatusSchema,
    preservationRequired: z.boolean(),
    frameworkSummary: z.string().min(1).optional(),
    stylingEngine: z.string().min(1).optional(),
    tailwindVersion: z.enum(['v3', 'v4', 'none']).optional(),
    declaredFonts: z.array(
      z
        .object({
          family: z.string().min(1),
          source: FontSourceSchema,
          usageStatus: z.enum(['declared', 'imported', 'asset-only', 'referenced']),
          confidence: FrameworkConfidenceSchema,
        })
        .strict(),
    ),
    tokensSummary: z
      .object({
        cssVariablesCount: z.number().int().nonnegative(),
        tailwindThemeTokens: z.number().int().nonnegative(),
        totalTokensDetected: z.number().int().nonnegative(),
        tokenFileCount: z.number().int().nonnegative(),
        hasDesignTokens: z.boolean(),
        dtcgCompatibleFiles: z.number().int().nonnegative(),
        byCategory: TokenCategoryCountsSchema.optional(),
      })
      .strict()
      .optional(),
    hardcodedValues: z
      .object({
        colorLiteralsCount: z.number().int().nonnegative(),
        spacingLiteralsCount: z.number().int().nonnegative(),
        typographyLiteralsCount: z.number().int().nonnegative().optional(),
      })
      .strict()
      .optional(),
    detectedDesignSystems: z.array(z.string().min(1)),
    iconLibraries: z.array(z.string().min(1)),
    componentCount: z.number().int().nonnegative(),
    routeCount: z.number().int().nonnegative(),
    layoutConventions: z.array(z.string().min(1)),
    coverageStatus: z.enum(['SUCCESS', 'PARTIAL', 'FAILED']).optional(),
    coverageWarning: z.string().min(1).optional(),
    preservationRequirements: z.array(z.string().min(1)),
    ...DesignContextDimensionBaseFields,
  })
  .strict();
export type ExistingVisualIdentityDimension = z.infer<typeof ExistingVisualIdentityDimensionSchema>;

export const CrossDimensionRelationshipSchema = z
  .object({
    id: z.string().regex(/^DCXR-\d{2}$/),
    dimensions: z.array(DesignContextDimensionKeySchema).min(2),
    kind: z.enum(['REINFORCES', 'CONSTRAINS', 'DEPENDS_ON', 'TRADEOFF']),
    summary: z.string().min(1),
    reason: z.string().min(10),
  })
  .strict();
export type CrossDimensionRelationship = z.infer<typeof CrossDimensionRelationshipSchema>;

export const CrossDimensionConflictSchema = z
  .object({
    id: z.string().regex(/^DCXK-\d{2}$/),
    dimensions: z.array(DesignContextDimensionKeySchema).min(1),
    severity: z.enum(['CRITICAL', 'HIGH', 'MEDIUM']),
    summary: z.string().min(1),
    leftSignal: z.string().min(1),
    rightSignal: z.string().min(1),
    consequence: z.string().min(1),
    resolutionOptions: z.array(z.string().min(1)).min(1),
    preservesExplicitRequirement: z.boolean(),
  })
  .strict();
export type CrossDimensionConflict = z.infer<typeof CrossDimensionConflictSchema>;

export const CrossDimensionTradeOffSchema = z
  .object({
    id: z.string().regex(/^DCXT-\d{2}$/),
    dimensions: z.array(DesignContextDimensionKeySchema).min(2),
    tension: z.string().min(1),
    guidance: z.string().min(1),
    reason: z.string().min(10),
  })
  .strict();
export type CrossDimensionTradeOff = z.infer<typeof CrossDimensionTradeOffSchema>;

export const DesignContextSchema = z
  .object({
    $schema: z
      .literal('https://schemas.uiforge.dev/v1/design-context.json')
      .default('https://schemas.uiforge.dev/v1/design-context.json'),
    contextVersion: z.literal('1.0.0').default('1.0.0'),
    engineVersion: z.string().min(1),
    sourceSpecificationRevision: z.number().int().positive(),
    mode: z.enum(['GREENFIELD', 'BROWNFIELD']),
    engagementMode: EngagementModeSchema,
    productName: z.string().min(1),
    originalUserIntent: z.string().min(1),
    dimensions: z
      .object({
        industry: IndustryContextDimensionSchema,
        brandIdentity: BrandIdentityContextDimensionSchema,
        audience: AudienceContextDimensionSchema,
        productMaturity: ProductMaturityContextDimensionSchema,
        contentVolume: ContentVolumeContextDimensionSchema,
        conversionGoal: ConversionGoalContextDimensionSchema,
        interactionComplexity: InteractionComplexityContextDimensionSchema,
        accessibilityRequirements: AccessibilityContextDimensionSchema,
        existingVisualIdentity: ExistingVisualIdentityDimensionSchema,
      })
      .strict(),
    crossDimensionAnalysis: z
      .object({
        relationships: z.array(CrossDimensionRelationshipSchema),
        conflicts: z.array(CrossDimensionConflictSchema),
        tradeOffs: z.array(CrossDimensionTradeOffSchema),
      })
      .strict(),
    directionPreparation: z
      .object({
        phaseBoundaryNote: z.string().min(10),
        requiredConstraints: z.array(z.string().min(1)),
        explicitAvoidances: z.array(z.string().min(1)),
        preferredThemeMode: z.enum(['LIGHT', 'DARK', 'SYSTEM', 'DUAL', 'UNRESOLVED']),
        brownfieldPreservationRequired: z.boolean(),
        compatibleDirectionIds: z.array(VisualDirectionIdSchema),
        conditionalBrownfieldDirectionIds: z.array(VisualDirectionIdSchema),
        cautionedDirectionIds: z.array(VisualDirectionIdSchema),
        unsuitableDirectionIds: z.array(VisualDirectionIdSchema),
        contextSignalsForSelection: z.array(
          z
            .object({
              dimension: DesignContextDimensionKeySchema,
              signal: z.string().min(1),
              reason: z.string().min(10),
            })
            .strict(),
        ),
      })
      .strict(),
    preservedConstraints: z
      .object({
        explicitRequirements: z.array(z.string().min(1)),
        explicitExclusions: z.array(z.string().min(1)),
        permittedItems: z.array(z.string().min(1)).optional(),
        optionalItems: z.array(z.string().min(1)).optional(),
        conditionalItems: z.array(z.string().min(1)).optional(),
        unresolvedItems: z.array(z.string().min(1)),
        deferredDecisions: z.array(z.string().min(1)),
        rejectedDecisions: z.array(z.string().min(1)),
      })
      .strict(),
    provenanceSummary: z
      .object({
        verifiedFactCount: z.number().int().nonnegative(),
        contextualInferenceCount: z.number().int().nonnegative(),
        recommendationCount: z.number().int().nonnegative(),
        unknownCount: z.number().int().nonnegative(),
        evidenceIds: z.array(z.string().regex(/^EVID-[A-Z0-9]+-\d{3}$/)),
        phase05Patterns: z.array(z.string().min(1)),
        limitations: z.array(z.string().min(1)),
      })
      .strict(),
  })
  .strict();
export type DesignContext = z.infer<typeof DesignContextSchema>;

// ============================================================================
// 34. VISUAL DIRECTION CANDIDATES SCHEMA
//     (uiforge.contract.visual-direction-candidates.v1)
// ============================================================================

export const CandidateGenerationStatusSchema = z.enum([
  'CANDIDATES_GENERATED',
  'LIMITED_VIABLE_CANDIDATES',
  'NO_VIABLE_CANDIDATES',
  'INSUFFICIENT_CONTEXT',
]);
export type CandidateGenerationStatus = z.infer<typeof CandidateGenerationStatusSchema>;

const CandidateStrategyBaseFields = {
  whatToDo: z.array(z.string().min(1)).min(2),
  whyItSuitsProject: z.string().min(15),
  governingConstraints: z.array(z.string().min(1)).min(1),
  factStatus: DesignContextFactStatusSchema,
  epistemicTier: EpistemicTierSchema,
  evidenceIds: z.array(z.string().regex(/^EVID-[A-Z0-9]+-\d{3}$/)),
};

export const CandidateDesignPhilosophyStrategySchema = z
  .object({
    creativeIntent: z.string().min(10),
    brandExpression: z.string().min(10),
    emotionalCharacter: z.array(z.string().min(1)).min(2),
    audienceSuitability: z.string().min(10),
    contextualRationale: z.string().min(15),
    ...CandidateStrategyBaseFields,
  })
  .strict();
export type CandidateDesignPhilosophyStrategy = z.infer<
  typeof CandidateDesignPhilosophyStrategySchema
>;

export const CandidateLayoutStrategySchema = z
  .object({
    composition: z.string().min(10),
    gridSystem: z.string().min(5),
    alignment: z.string().min(5),
    spatialRelationships: z.string().min(10),
    density: z.string().min(5),
    whitespace: z.string().min(5),
    recommendedPageStructures: z.array(z.string().min(1)).min(2),
    ...CandidateStrategyBaseFields,
  })
  .strict();
export type CandidateLayoutStrategy = z.infer<typeof CandidateLayoutStrategySchema>;

export const CandidateTypographyStrategySchema = z
  .object({
    hierarchyApproach: z.string().min(10),
    fontCharacteristics: z.array(z.string().min(1)).min(2),
    weightStrategy: z.string().min(5),
    pairingPrinciples: z.array(z.string().min(1)).min(2),
    readabilityRules: z.array(z.string().min(1)).min(2),
    contentSpecificBehavior: z.array(z.string().min(1)).min(1),
    numeralTreatment: z.string().min(5),
    ...CandidateStrategyBaseFields,
  })
  .strict();
export type CandidateTypographyStrategy = z.infer<typeof CandidateTypographyStrategySchema>;

export const CandidateColorStrategySchema = z
  .object({
    semanticRelationships: z.array(z.string().min(1)).min(2),
    brandAlignment: z.string().min(10),
    contrastFloor: z.string().min(10),
    surfaceHierarchy: z.string().min(5),
    accentDiscipline: z.string().min(5),
    themeBehavior: z.string().min(5),
    allowedThemeModes: z.array(DirectionThemeModeSchema).min(1),
    ...CandidateStrategyBaseFields,
  })
  .strict();
export type CandidateColorStrategy = z.infer<typeof CandidateColorStrategySchema>;

export const CandidateComponentStrategySchema = z
  .object({
    selectionPrinciples: z.array(z.string().min(1)).min(2),
    geometryAndElevation: z.string().min(10),
    variantPrinciples: z.array(z.string().min(1)).min(2),
    requiredStates: z.array(z.string().min(1)).min(2),
    reuseStrategy: z.array(z.string().min(1)).min(1),
    interactionPatterns: z.array(z.string().min(1)).min(2),
    ...CandidateStrategyBaseFields,
  })
  .strict();
export type CandidateComponentStrategy = z.infer<typeof CandidateComponentStrategySchema>;

export const CandidateMotionStrategySchema = z
  .object({
    transitionPhilosophy: z.string().min(10),
    feedbackPatterns: z.array(z.string().min(1)).min(2),
    motionRestraint: z.string().min(10),
    performanceConstraints: z.array(z.string().min(1)).min(1),
    reducedMotionAlternative: z.string().min(10),
    ...CandidateStrategyBaseFields,
  })
  .strict();
export type CandidateMotionStrategy = z.infer<typeof CandidateMotionStrategySchema>;

export const CandidateContentHierarchyStrategySchema = z
  .object({
    informationPrioritization: z.array(z.string().min(1)).min(2),
    readingOrder: z.string().min(10),
    progressiveDisclosure: z.array(z.string().min(1)).min(1),
    primaryActionEmphasis: z.string().min(10),
    taskOrientedEmphasis: z.array(z.string().min(1)).min(1),
    ...CandidateStrategyBaseFields,
  })
  .strict();
export type CandidateContentHierarchyStrategy = z.infer<
  typeof CandidateContentHierarchyStrategySchema
>;

export const CandidateResponsiveStrategySchema = z
  .object({
    reflowStrategy: z.array(z.string().min(1)).min(2),
    navigationAdaptation: z.string().min(10),
    layoutTransformations: z.array(z.string().min(1)).min(2),
    densityAdjustments: z.array(z.string().min(1)).min(1),
    touchAndKeyboardUsability: z.array(z.string().min(1)).min(2),
    ...CandidateStrategyBaseFields,
  })
  .strict();
export type CandidateResponsiveStrategy = z.infer<typeof CandidateResponsiveStrategySchema>;

export const CandidateRisksAndTradeOffsStrategySchema = z
  .object({
    usabilityRisks: z.array(z.string().min(1)).min(1),
    implementationComplexity: z.enum(['LOW', 'MODERATE', 'HIGH', 'UNKNOWN']),
    implementationNotes: z.string().min(10),
    accessibilityConsiderations: z.array(z.string().min(1)).min(2),
    brandConflicts: z.array(z.string().min(1)),
    uncertainties: z.array(z.string().min(1)),
    mitigations: z.array(z.string().min(1)).min(2),
    ...CandidateStrategyBaseFields,
  })
  .strict();
export type CandidateRisksAndTradeOffsStrategy = z.infer<
  typeof CandidateRisksAndTradeOffsStrategySchema
>;

export const GeneratedVisualDirectionCandidateSchema = z
  .object({
    candidateId: z.string().regex(/^VDC-\d{2}$/),
    title: z.string().min(3),
    summary: z.string().min(15),
    approach: z.enum(['SINGLE_DIRECTION', 'HYBRID_DIRECTION']),
    primaryDirectionId: VisualDirectionIdSchema,
    secondaryDirectionId: VisualDirectionIdSchema.optional(),
    secondaryWeight: z.number().min(0.1).max(0.45).optional(),
    hybridBalanceRule: z.string().min(1).optional(),
    brownfieldPreservationMode: z.enum(['NONE', 'EVOLVE_EXISTING', 'EXPLICIT_REDESIGN']),
    confidence: RequirementConfidenceSchema,
    dimensions: DirectionDimensionProfileSchema,
    strategies: z
      .object({
        designPhilosophy: CandidateDesignPhilosophyStrategySchema,
        layoutStrategy: CandidateLayoutStrategySchema,
        typographyStrategy: CandidateTypographyStrategySchema,
        colorStrategy: CandidateColorStrategySchema,
        componentStrategy: CandidateComponentStrategySchema,
        motionStrategy: CandidateMotionStrategySchema,
        contentHierarchy: CandidateContentHierarchyStrategySchema,
        responsiveBehavior: CandidateResponsiveStrategySchema,
        risksAndTradeOffs: CandidateRisksAndTradeOffsStrategySchema,
      })
      .strict(),
    antiGenericGuardrails: z.array(z.string().min(1)).min(2),
    traceability: z
      .object({
        userRequirementRefs: z.array(z.string().min(1)),
        designContextDimensions: z.array(DesignContextDimensionKeySchema).min(1),
        phase05EvidenceIds: z.array(z.string().regex(/^EVID-[A-Z0-9]+-\d{3}$/)),
        phase05AntiPatternIds: z.array(z.string().regex(/^ANTI-[A-Z0-9]+-\d{3}$/)),
        phase05PositivePatternIds: z.array(z.string().regex(/^PATT-[A-Z]+-\d{3}$/)),
        phase08DirectionIds: z.array(VisualDirectionIdSchema).min(1),
        preservedExclusions: z.array(z.string().min(1)),
        unresolvedDependencies: z.array(z.string().min(1)),
      })
      .strict(),
  })
  .strict();
export type GeneratedVisualDirectionCandidate = z.infer<
  typeof GeneratedVisualDirectionCandidateSchema
>;

export const CandidatePairwiseDifferentiationSchema = z
  .object({
    leftCandidateId: z.string().regex(/^VDC-\d{2}$/),
    rightCandidateId: z.string().regex(/^VDC-\d{2}$/),
    normalizedAxisDistance: z.number().min(0).max(1),
    distinctivenessLevel: z.enum(['HIGH', 'MODERATE', 'LOW_OVERLAP_RISK']),
    compositionDelta: z.string().min(1),
    densityDelta: z.string().min(1),
    interactionDelta: z.string().min(1),
    philosophyDelta: z.string().min(1),
    structurallyDistinct: z.boolean(),
    nonScoreDisclaimer: z.string().min(10),
  })
  .strict();
export type CandidatePairwiseDifferentiation = z.infer<
  typeof CandidatePairwiseDifferentiationSchema
>;

export const ExcludedDirectionNoteSchema = z
  .object({
    directionId: VisualDirectionIdSchema,
    name: z.string().min(1),
    fit: z.enum(['SUITABLE', 'CAUTION', 'UNSUITABLE', 'CONDITIONAL_BROWNFIELD']),
    reason: z.string().min(1),
  })
  .strict();
export type ExcludedDirectionNote = z.infer<typeof ExcludedDirectionNoteSchema>;

export const VisualDirectionCandidateSetSchema = z
  .object({
    $schema: z
      .literal('https://schemas.uiforge.dev/v1/visual-direction-candidates.json')
      .default('https://schemas.uiforge.dev/v1/visual-direction-candidates.json'),
    bundleVersion: z.literal('1.0.0').default('1.0.0'),
    engineVersion: z.string().min(1),
    sourceSpecificationRevision: z.number().int().positive(),
    mode: z.enum(['GREENFIELD', 'BROWNFIELD']),
    engagementMode: EngagementModeSchema,
    productName: z.string().min(1),
    status: CandidateGenerationStatusSchema,
    targetCandidateCount: z.number().int().min(1).max(5),
    generatedCount: z.number().int().nonnegative(),
    phaseBoundaryNote: z.string().min(15),
    candidates: z.array(GeneratedVisualDirectionCandidateSchema),
    pairwiseDifferentiation: z.array(CandidatePairwiseDifferentiationSchema),
    excludedOrDeferredDirections: z.array(ExcludedDirectionNoteSchema),
    preservedConstraints: z
      .object({
        requiredConstraints: z.array(z.string().min(1)),
        explicitExclusions: z.array(z.string().min(1)),
        unresolvedItems: z.array(z.string().min(1)),
        deferredDecisions: z.array(z.string().min(1)),
        rejectedDecisions: z.array(z.string().min(1)),
      })
      .strict(),
    insufficientInformation: z.array(z.string().min(1)),
    conflictingConstraints: z.array(z.string().min(1)),
    limitations: z.array(z.string().min(1)),
    provenanceSummary: z
      .object({
        verifiedEvidenceIds: z.array(z.string().regex(/^EVID-[A-Z0-9]+-\d{3}$/)),
        verifiedAntiPatternIds: z.array(z.string().regex(/^ANTI-[A-Z0-9]+-\d{3}$/)),
        verifiedPositivePatternIds: z.array(z.string().regex(/^PATT-[A-Z]+-\d{3}$/)),
        referencedDirectionIds: z.array(VisualDirectionIdSchema),
      })
      .strict(),
  })
  .strict();
export type VisualDirectionCandidateSet = z.infer<typeof VisualDirectionCandidateSetSchema>;

// ============================================================================
// 35. REFERENCE INTELLIGENCE SCHEMA
//     (uiforge.contract.reference-intelligence.v1)
// ============================================================================

export const ReferenceSourceTypeSchema = z.enum([
  'UPLOADED_SCREENSHOT',
  'WEBSITE_REFERENCE_URL',
  'DESIGN_INSPIRATION',
  'FIGMA_EXPORT',
  'BRAND_GUIDELINES',
]);
export type ReferenceSourceType = z.infer<typeof ReferenceSourceTypeSchema>;

export const ReferenceAuthoritySchema = z.enum([
  'MANDATORY_BRAND_REQUIREMENT',
  'OPTIONAL_INSPIRATION',
  'INFERRED_CHARACTERISTIC',
]);
export type ReferenceAuthority = z.infer<typeof ReferenceAuthoritySchema>;

export const ReferenceInputSchema = z
  .object({
    referenceId: z.string().regex(/^REF-[A-Z0-9-]+$/),
    sourceType: ReferenceSourceTypeSchema,
    label: z.string().min(1).max(200),
    userApprovedMandatory: z.boolean().optional(),
    licenseOrAttribution: z.string().min(1).max(500).optional(),
    url: z.string().min(1).max(2000).optional(),
    networkAuthorized: z.boolean().optional(),
    fileName: z.string().min(1).max(260).optional(),
    mimeType: z.string().min(1).max(120).optional(),
    contentBase64: z.string().max(10_000_000).optional(),
    textContent: z.string().max(200_000).optional(),
    jsonContent: z.unknown().optional(),
    annotations: z.array(z.string().min(1).max(500)).max(50).optional(),
  })
  .strict();
export type ReferenceInput = z.infer<typeof ReferenceInputSchema>;

export const ReferenceCharacteristicsSchema = z
  .object({
    composition: z.array(z.string().min(1)),
    hierarchy: z.array(z.string().min(1)),
    typography: z.array(z.string().min(1)),
    colorRelationships: z.array(z.string().min(1)),
    spacing: z.array(z.string().min(1)),
    informationDensity: z.array(z.string().min(1)),
    componentCharacteristics: z.array(z.string().min(1)),
    imagery: z.array(z.string().min(1)),
    motionCues: z.array(z.string().min(1)),
    brandExpression: z.array(z.string().min(1)),
  })
  .strict();
export type ReferenceCharacteristics = z.infer<typeof ReferenceCharacteristicsSchema>;

export const AnalyzedReferenceItemSchema = z
  .object({
    referenceId: z.string().regex(/^REF-[A-Z0-9-]+$/),
    sourceType: ReferenceSourceTypeSchema,
    label: z.string().min(1),
    status: z.enum([
      'ANALYZED',
      'PARTIAL_EXTRACTION',
      'UNSUPPORTED_FORMAT',
      'NETWORK_AUTHORIZATION_REQUIRED',
      'REJECTED_SECURITY',
      'REJECTED_INVALID_INPUT',
    ]),
    authority: ReferenceAuthoritySchema,
    confidence: RequirementConfidenceSchema,
    provenance: z.string().min(1),
    licenseOrAttribution: z.string().min(1),
    extractedCharacteristics: ReferenceCharacteristicsSchema,
    originalAdaptableGuidance: z.array(z.string().min(1)),
    mandatoryConstraints: z.array(z.string().min(1)),
    detectedThemeHint: z.enum(['LIGHT', 'DARK', 'DUAL', 'UNKNOWN']),
    securityFlags: z.array(SecurityFlagSchema),
    limitations: z.array(z.string().min(1)),
    rejectionReason: z.string().min(1).optional(),
    metadata: z
      .object({
        widthPx: z.number().int().positive().optional(),
        heightPx: z.number().int().positive().optional(),
        byteSize: z.number().int().nonnegative().optional(),
        detectedFormat: z.string().min(1).optional(),
        sanitizedUrl: z.string().min(1).optional(),
        externalAdapterUsed: z.boolean().optional(),
        externalAdapterName: z.string().min(1).optional(),
      })
      .strict()
      .optional(),
  })
  .strict();
export type AnalyzedReferenceItem = z.infer<typeof AnalyzedReferenceItemSchema>;

export const ReferenceConflictSchema = z
  .object({
    id: z.string().regex(/^RCF-\d{2}$/),
    severity: z.enum(['HIGH', 'MEDIUM']),
    summary: z.string().min(1),
    leftReferenceId: z.string().min(1),
    rightReferenceId: z.string().min(1),
    resolutionGuidance: z.string().min(1),
  })
  .strict();
export type ReferenceConflict = z.infer<typeof ReferenceConflictSchema>;

export const ReferenceIntelligenceReportSchema = z
  .object({
    $schema: z
      .literal('https://schemas.uiforge.dev/v1/reference-intelligence.json')
      .default('https://schemas.uiforge.dev/v1/reference-intelligence.json'),
    reportVersion: z.literal('1.0.0').default('1.0.0'),
    engineVersion: z.string().min(1),
    references: z.array(AnalyzedReferenceItemSchema),
    mandatoryBrandRules: z.array(z.string().min(1)),
    optionalInspirationGuidance: z.array(z.string().min(1)),
    inferredCharacteristicsSummary: z.array(z.string().min(1)),
    conflicts: z.array(ReferenceConflictSchema),
    originalityGuardrail: z.string().min(15),
    attributionNotes: z.array(z.string().min(1)),
    securityFlags: z.array(SecurityFlagSchema),
    unavailableCapabilities: z.array(z.string().min(1)),
    limitations: z.array(z.string().min(1)),
  })
  .strict();
export type ReferenceIntelligenceReport = z.infer<typeof ReferenceIntelligenceReportSchema>;

// ============================================================================
// 36. DIRECTION SELECTION & EVALUATION SCHEMA
//     (uiforge.contract.direction-selection.v1)
// ============================================================================

export const SelectionCriterionKeySchema = z.enum([
  'brandFit',
  'audienceFit',
  'readability',
  'contentFit',
  'usability',
  'distinctiveness',
  'technicalFeasibility',
  'accessibility',
]);
export type SelectionCriterionKey = z.infer<typeof SelectionCriterionKeySchema>;

export const SelectionWeightsSchema = z
  .object({
    brandFit: z.number().min(0).max(1),
    audienceFit: z.number().min(0).max(1),
    readability: z.number().min(0).max(1),
    contentFit: z.number().min(0).max(1),
    usability: z.number().min(0).max(1),
    distinctiveness: z.number().min(0).max(1),
    technicalFeasibility: z.number().min(0).max(1),
    accessibility: z.number().min(0).max(1),
  })
  .strict();
export type SelectionWeights = z.infer<typeof SelectionWeightsSchema>;

export const HardConstraintCheckSchema = z
  .object({
    constraintId: z.string().regex(/^HC-[A-Z0-9-]+$/),
    description: z.string().min(1),
    passed: z.boolean(),
    verificationStatus: z.enum(['VERIFIED', 'VIOLATED', 'UNVERIFIED']).optional(),
    nonCompensable: z.literal(true),
    evidence: z.string().min(1),
  })
  .strict();
export type HardConstraintCheck = z.infer<typeof HardConstraintCheckSchema>;

export const CriterionScoreSchema = z
  .object({
    criterion: SelectionCriterionKeySchema,
    score: z.number().min(0).max(10),
    weight: z.number().min(0).max(1),
    weightedContribution: z.number().min(0).max(10),
    confidence: RequirementConfidenceSchema,
    isHeuristic: z.literal(true),
    evidenceRefs: z.array(z.string().min(1)),
    rubricRationale: z.string().min(10),
    missingEvidenceNotes: z.array(z.string().min(1)),
  })
  .strict();
export type CriterionScore = z.infer<typeof CriterionScoreSchema>;

export const CandidateEvaluationSchema = z
  .object({
    candidateId: z.string().regex(/^VDC-\d{2}$/),
    title: z.string().min(1),
    primaryDirectionId: VisualDirectionIdSchema,
    secondaryDirectionId: VisualDirectionIdSchema.optional(),
    eligible: z.boolean(),
    hardConstraints: z.array(HardConstraintCheckSchema).min(5),
    failedHardConstraints: z.array(z.string().min(1)),
    criterionScores: z.array(CriterionScoreSchema).length(8),
    totalWeightedScore: z.number().min(0).max(10),
    overallConfidence: RequirementConfidenceSchema,
    rank: z.number().int().positive().optional(),
  })
  .strict();
export type CandidateEvaluation = z.infer<typeof CandidateEvaluationSchema>;

export const SensitivityAnalysisSchema = z
  .object({
    perturbationDelta: z.number().positive(),
    stableTopCandidate: z.boolean(),
    flipTriggers: z.array(
      z
        .object({
          criterion: SelectionCriterionKeySchema,
          direction: z.enum(['UP', 'DOWN']),
          newTopCandidateId: z.string().regex(/^VDC-\d{2}$/),
        })
        .strict(),
    ),
    notes: z.array(z.string().min(1)),
  })
  .strict();
export type SensitivityAnalysis = z.infer<typeof SensitivityAnalysisSchema>;

export const SelectionOutcomeStatusSchema = z.enum([
  'SELECTED',
  'SELECTED_WITH_CONDITIONS',
  'NO_SELECTION_NO_VIABLE',
  'NO_SELECTION_INSUFFICIENT_EVIDENCE',
  'NO_SELECTION_CRITICAL_CONFLICT',
  'NO_SELECTION_TIE_REQUIRES_APPROVAL',
]);
export type SelectionOutcomeStatus = z.infer<typeof SelectionOutcomeStatusSchema>;

export const DirectionSelectionResultSchema = z
  .object({
    $schema: z
      .literal('https://schemas.uiforge.dev/v1/direction-selection.json')
      .default('https://schemas.uiforge.dev/v1/direction-selection.json'),
    selectionVersion: z.literal('1.0.0').default('1.0.0'),
    engineVersion: z.string().min(1),
    outcome: SelectionOutcomeStatusSchema,
    selectedCandidateId: z
      .string()
      .regex(/^VDC-\d{2}$/)
      .optional(),
    weights: SelectionWeightsSchema,
    weightJustifications: z.record(SelectionCriterionKeySchema, z.string().min(10)),
    evaluations: z.array(CandidateEvaluationSchema),
    tieAnalysis: z
      .object({
        isTie: z.boolean(),
        tieThreshold: z.number().min(0).max(2),
        tiedCandidateIds: z.array(z.string().regex(/^VDC-\d{2}$/)),
        resolution: z.string().min(1),
      })
      .strict(),
    sensitivityAnalysis: SensitivityAnalysisSchema,
    alternativeCandidateIds: z.array(z.string().regex(/^VDC-\d{2}$/)),
    heuristicDisclaimer: z.string().min(20),
    abstentionReason: z.string().min(1).optional(),
    warnings: z.array(z.string().min(1)),
  })
  .strict();
export type DirectionSelectionResult = z.infer<typeof DirectionSelectionResultSchema>;

// ============================================================================
// 37. DESIGN DECISION RECORD SCHEMA
//     (uiforge.contract.design-decision-record.v1)
// ============================================================================

export const RejectedAlternativeRecordSchema = z
  .object({
    identifier: z.string().min(1),
    title: z.string().min(1),
    disposition: z.enum([
      'HARD_CONSTRAINT_FAILURE',
      'LOWER_WEIGHTED_SCORE',
      'TIE_ABSTAINED',
      'EXCLUDED_UPSTREAM',
      'DEFERRED_ALTERNATIVE',
    ]),
    totalWeightedScore: z.number().min(0).max(10).optional(),
    scoreDeltaFromSelected: z.number().optional(),
    rationale: z.string().min(10),
    evidenceRefs: z.array(z.string().min(1)),
  })
  .strict();
export type RejectedAlternativeRecord = z.infer<typeof RejectedAlternativeRecordSchema>;

export const DesignDecisionRecordSchema = z
  .object({
    $schema: z
      .literal('https://schemas.uiforge.dev/v1/design-decision-record.json')
      .default('https://schemas.uiforge.dev/v1/design-decision-record.json'),
    recordVersion: z.literal('1.0.0').default('1.0.0'),
    decisionId: z.string().regex(/^DDR-[A-F0-9]{12}$/),
    decisionHash: z.string().regex(/^[a-f0-9]{64}$/),
    engineVersion: z.string().min(1),
    productName: z.string().min(1),
    mode: z.enum(['GREENFIELD', 'BROWNFIELD']),
    engagementMode: EngagementModeSchema,
    outcome: SelectionOutcomeStatusSchema,
    selectedCandidateId: z
      .string()
      .regex(/^VDC-\d{2}$/)
      .optional(),
    selectedTitle: z.string().min(1).optional(),
    selectedDirectionIds: z.array(VisualDirectionIdSchema),
    provenance: z
      .object({
        specificationRevision: z.number().int().positive(),
        specificationHash: z.string().regex(/^[a-f0-9]{64}$/),
        contextHash: z.string().regex(/^[a-f0-9]{64}$/),
        candidateSetHash: z.string().regex(/^[a-f0-9]{64}$/),
        referenceReportHash: z
          .string()
          .regex(/^[a-f0-9]{64}$/)
          .optional(),
      })
      .strict(),
    evaluation: DirectionSelectionResultSchema,
    selectionRationale: z.array(z.string().min(1)).min(1),
    rejectedOrDeferredAlternatives: z.array(RejectedAlternativeRecordSchema),
    referenceInfluence: z
      .object({
        appliedMandatoryBrandRules: z.array(z.string().min(1)),
        optionalInspirationsConsidered: z.array(z.string().min(1)),
        conflictingReferenceSignals: z.array(z.string().min(1)),
        originalityGuardrail: z.string().min(15),
      })
      .strict(),
    constraintsAndAssumptions: z
      .object({
        hardConstraints: z.array(z.string().min(1)),
        preservedExclusions: z.array(z.string().min(1)),
        assumptions: z.array(z.string().min(1)),
        brownfieldPreservationRequired: z.boolean(),
        unverifiedMandatoryRules: z.array(z.string().min(1)).optional(),
      })
      .strict(),
    confidence: RequirementConfidenceSchema,
    risksAndTradeOffs: z.array(z.string().min(1)),
    requiredApprovals: z.array(z.string().min(1)),
    unresolvedQuestions: z.array(z.string().min(1)),
    limitations: z.array(z.string().min(1)),
  })
  .strict();
export type DesignDecisionRecord = z.infer<typeof DesignDecisionRecordSchema>;

// ============================================================================
// 38. DESIGN TOKEN ARCHITECTURE SCHEMA
//     (uiforge.contract.design-token-architecture.v1)
// ============================================================================

export const TokenTierSchema = z.enum(['primitive', 'semantic', 'component']);
export type TokenTier = z.infer<typeof TokenTierSchema>;

export const TokenCategorySchema = z.enum([
  'primitive',
  'semantic',
  'component',
  'theme',
  'responsive',
  'motion',
]);
export type TokenCategory = z.infer<typeof TokenCategorySchema>;

export const TokenPathSchema = z
  .string()
  .regex(
    /^[a-z][a-zA-Z0-9-]*(?:\.[a-z0-9][a-zA-Z0-9-]*)+$/,
    'Token path must be dot-separated segments without leading "$", "{", "}", or spaces.',
  );
export type TokenPath = z.infer<typeof TokenPathSchema>;

export const TokenIdSchema = z
  .string()
  .regex(/^TOK-[A-Z]{3}-[A-Z0-9-]+$/, 'Token ID must follow TOK-<CAT>-<SLUG> format.');
export type TokenId = z.infer<typeof TokenIdSchema>;

export const TokenAliasSchema = z
  .string()
  .regex(/^\{[a-z][a-zA-Z0-9-]*(?:\.[a-z0-9][a-zA-Z0-9-]*)+\}$/);
export type TokenAlias = z.infer<typeof TokenAliasSchema>;

export const TokenCubicBezierValueSchema = z.tuple([
  z.number().finite(),
  z.number().finite(),
  z.number().finite(),
  z.number().finite(),
]);
export type TokenCubicBezierValue = z.infer<typeof TokenCubicBezierValueSchema>;

export const TokenShadowValueSchema = z
  .object({
    color: z.string().min(1),
    offsetX: z.string().min(1),
    offsetY: z.string().min(1),
    blur: z.string().min(1),
    spread: z.string().min(1),
    inset: z.boolean().optional(),
  })
  .strict();
export type TokenShadowValue = z.infer<typeof TokenShadowValueSchema>;

export const TokenBorderValueSchema = z
  .object({
    color: z.string().min(1),
    width: z.string().min(1),
    style: z.enum(['solid', 'dashed', 'dotted', 'double', 'none']),
  })
  .strict();
export type TokenBorderValue = z.infer<typeof TokenBorderValueSchema>;

export const TokenTransitionValueSchema = z
  .object({
    duration: z.string().min(1),
    delay: z.string().min(1),
    timingFunction: z.union([z.string().min(1), TokenCubicBezierValueSchema]),
  })
  .strict();
export type TokenTransitionValue = z.infer<typeof TokenTransitionValueSchema>;

export const TokenTypographyValueSchema = z
  .object({
    fontFamily: z.union([z.string().min(1), z.array(z.string().min(1)).min(1)]),
    fontSize: z.string().min(1),
    fontWeight: z.union([z.string().min(1), z.number().finite()]),
    letterSpacing: z.string().min(1),
    lineHeight: z.union([z.string().min(1), z.number().finite()]),
  })
  .strict();
export type TokenTypographyValue = z.infer<typeof TokenTypographyValueSchema>;

export const TokenValueSchema = z.union([
  z.string().min(1),
  z.number().finite(),
  TokenCubicBezierValueSchema,
  z.array(z.string().min(1)).min(1),
  TokenShadowValueSchema,
  TokenBorderValueSchema,
  TokenTransitionValueSchema,
  TokenTypographyValueSchema,
]);
export type TokenValue = z.infer<typeof TokenValueSchema>;

export const TokenOriginSchema = z.enum([
  'ARCHITECTURE_SEED',
  'DECISION_DERIVED',
  'BROWNFIELD_PRESERVED',
  'EXPLICIT_OVERRIDE',
]);
export type TokenOrigin = z.infer<typeof TokenOriginSchema>;

export const TokenSemanticRoleSchema = z.enum([
  'surface',
  'foreground',
  'action',
  'border',
  'status',
  'focus',
  'interactive',
  'typography',
  'spacing',
  'sizing',
  'radius',
  'elevation',
  'opacity',
  'zIndex',
  'layout',
  'motion',
]);
export type TokenSemanticRole = z.infer<typeof TokenSemanticRoleSchema>;

export const TokenInteractionStateSchema = z.enum([
  'default',
  'hover',
  'focus',
  'active',
  'disabled',
  'loading',
  'success',
  'error',
  'empty',
]);
export type TokenInteractionState = z.infer<typeof TokenInteractionStateSchema>;

export const TokenComponentMetaSchema = z
  .object({
    component: z.string().regex(/^[a-z][a-z0-9-]*$/),
    anatomy: z.string().regex(/^[a-z][a-z0-9-]*$/),
    variant: z
      .string()
      .regex(/^[a-z][a-z0-9-]*$/)
      .optional(),
    size: z
      .string()
      .regex(/^[a-z0-9][a-z0-9-]*$/)
      .optional(),
    state: TokenInteractionStateSchema.optional(),
  })
  .strict();
export type TokenComponentMeta = z.infer<typeof TokenComponentMetaSchema>;

export const TokenDefinitionSchema = z
  .object({
    id: TokenIdSchema,
    path: TokenPathSchema,
    tier: TokenTierSchema,
    category: TokenCategorySchema,
    $type: DtcgTokenTypeSchema,
    $value: TokenValueSchema,
    $description: z.string().min(1),
    deprecated: z.boolean().optional(),
    deprecationMessage: z.string().min(1).optional(),
    origin: TokenOriginSchema,
    evidenceIds: z.array(z.string().regex(/^EVID-[A-Z0-9]+-\d{3}$/)),
    semanticRole: TokenSemanticRoleSchema.optional(),
    componentMeta: TokenComponentMetaSchema.optional(),
  })
  .strict();
export type TokenDefinition = z.infer<typeof TokenDefinitionSchema>;

export const ThemeDefinitionSchema = z
  .object({
    themeId: z.string().regex(/^[a-z][a-z0-9-]*$/),
    label: z.string().min(1),
    mode: z.enum(['light', 'dark', 'high-contrast', 'custom']),
    polarity: z.enum(['light', 'dark']),
    isBase: z.boolean(),
    description: z.string().min(1),
    overrides: z.record(z.string().min(1), TokenValueSchema),
  })
  .strict();
export type ThemeDefinition = z.infer<typeof ThemeDefinitionSchema>;

export const ContrastPairCheckSchema = z
  .object({
    pairId: z.string().regex(/^CTR-[A-Z0-9-]+$/),
    foregroundRef: TokenAliasSchema,
    backgroundRef: TokenAliasSchema,
    minimumRatio: z.union([z.literal(3), z.literal(4.5), z.literal(7)]),
    wcagCriterion: z.enum(['SC 1.4.3', 'SC 1.4.11', 'SC 2.4.13']),
    purpose: z.string().min(1),
  })
  .strict();
export type ContrastPairCheck = z.infer<typeof ContrastPairCheckSchema>;

export const ContrastEvaluationSchema = z
  .object({
    themeId: z.string().min(1),
    pairId: z.string().min(1),
    wcagCriterion: z.enum(['SC 1.4.3', 'SC 1.4.11', 'SC 2.4.13']),
    minimumRatio: z.number().positive(),
    measuredRatio: z.number().nonnegative().optional(),
    resolvedForeground: z.string().optional(),
    resolvedBackground: z.string().optional(),
    status: z.enum(['PASS', 'FAIL', 'UNVERIFIED']),
    note: z.string().min(1),
  })
  .strict();
export type ContrastEvaluation = z.infer<typeof ContrastEvaluationSchema>;

export const ResponsiveBreakpointSchema = z
  .object({
    name: z.string().regex(/^[a-z][a-z0-9-]*$/),
    minWidth: z.string().min(1),
    rationale: z.string().min(10),
    contentDriven: z.boolean(),
  })
  .strict();
export type ResponsiveBreakpoint = z.infer<typeof ResponsiveBreakpointSchema>;

export const ContainerThresholdSchema = z
  .object({
    name: z.string().regex(/^[a-z][a-z0-9-]*$/),
    containerName: z.string().regex(/^[a-z][a-z0-9-]*$/),
    minInlineSize: z.string().min(1),
    rationale: z.string().min(10),
  })
  .strict();
export type ContainerThreshold = z.infer<typeof ContainerThresholdSchema>;

export const FluidScaleTokenSchema = z
  .object({
    id: TokenIdSchema,
    path: TokenPathSchema,
    min: z.string().min(1),
    preferred: z.string().min(1),
    max: z.string().min(1),
    $description: z.string().min(1),
  })
  .strict();
export type FluidScaleToken = z.infer<typeof FluidScaleTokenSchema>;

export const DensityModeSchema = z
  .object({
    mode: z.enum(['compact', 'default', 'comfortable']),
    touchTargetMin: z.string().min(1),
    description: z.string().min(1),
    overrides: z.record(z.string().min(1), TokenValueSchema),
  })
  .strict();
export type DensityMode = z.infer<typeof DensityModeSchema>;

export const ResponsiveAdaptationSchema = z
  .object({
    scopeType: z.enum(['breakpoint', 'container']),
    scopeName: z.string().min(1),
    rationale: z.string().min(5),
    overrides: z.record(z.string().min(1), TokenValueSchema),
  })
  .strict();
export type ResponsiveAdaptation = z.infer<typeof ResponsiveAdaptationSchema>;

export const ResponsiveTokenSystemSchema = z
  .object({
    breakpoints: z.array(ResponsiveBreakpointSchema).min(1),
    containers: z.array(ContainerThresholdSchema),
    fluidScales: z.array(FluidScaleTokenSchema),
    densityModes: z.array(DensityModeSchema).min(1),
    adaptations: z.array(ResponsiveAdaptationSchema),
  })
  .strict();
export type ResponsiveTokenSystem = z.infer<typeof ResponsiveTokenSystemSchema>;

export const MotionTokenSystemSchema = z
  .object({
    zeroMotionEnforced: z.boolean(),
    durations: z.array(TokenDefinitionSchema),
    easings: z.array(TokenDefinitionSchema),
    transitions: z.array(TokenDefinitionSchema),
    reducedMotionProfile: z
      .object({
        mode: z.enum(['zero-motion', 'opacity-only', 'instant-state-change']),
        durationCapMs: z.number().int().nonnegative(),
        allowedProperties: z.array(z.string().min(1)),
        overrides: z.record(z.string().min(1), TokenValueSchema),
        note: z.string().min(1),
      })
      .strict(),
    performancePolicy: z
      .object({
        forbiddenAnimatedProperties: z.array(z.string().min(1)),
        preferCompositorOnly: z.boolean(),
      })
      .strict(),
  })
  .strict();
export type MotionTokenSystem = z.infer<typeof MotionTokenSystemSchema>;

export const BrownfieldTokenMappingStatusSchema = z.enum([
  'PRESERVED',
  'MAPPED_WITH_ALIAS',
  'CONFLICT_TYPE_MISMATCH',
  'CONFLICT_VALUE_DRIFT',
  'CONFLICT_NAME_COLLISION',
  'UNMAPPED_EXISTING',
]);
export type BrownfieldTokenMappingStatus = z.infer<typeof BrownfieldTokenMappingStatusSchema>;

export const BrownfieldTokenMappingSchema = z
  .object({
    existingName: z.string().min(1),
    existingValue: z.string(),
    sourceFile: z.string().min(1),
    format: z.enum(['css-var', 'dtcg-json', 'tailwind-theme', 'json-tokens']),
    targetTokenPath: z.string().min(1).optional(),
    status: BrownfieldTokenMappingStatusSchema,
    note: z.string().min(1),
  })
  .strict();
export type BrownfieldTokenMapping = z.infer<typeof BrownfieldTokenMappingSchema>;

export const TokenValidationIssueCodeSchema = z.enum([
  'CIRCULAR_REFERENCE',
  'MISSING_REFERENCE',
  'TYPE_MISMATCH',
  'TIER_VIOLATION',
  'DUPLICATE_ID',
  'DUPLICATE_PATH',
  'NAMING_VIOLATION',
  'INVALID_VALUE',
  'UNSAFE_VALUE',
  'PROHIBITED_THEME',
  'THEME_PARITY_GAP',
  'CONTRAST_FAILURE',
  'CONTRAST_UNVERIFIED',
  'INVALID_RESPONSIVE',
  'INVALID_MOTION',
  'ZERO_MOTION_VIOLATION',
  'TOKEN_EXPLOSION_RISK',
  'BROWNFIELD_CONFLICT',
  'BROWNFIELD_UNMAPPED',
  'DECISION_GATE_BLOCKED',
  'DUPLICATE_PRIMITIVE_VALUE',
]);
export type TokenValidationIssueCode = z.infer<typeof TokenValidationIssueCodeSchema>;

export const TokenValidationIssueSchema = z
  .object({
    code: TokenValidationIssueCodeSchema,
    severity: z.enum(['ERROR', 'WARNING', 'INFO']),
    tokenPath: z.string().min(1).optional(),
    message: z.string().min(1),
    aliasChain: z.array(z.string().min(1)).optional(),
    remediation: z.string().min(1),
  })
  .strict();
export type TokenValidationIssue = z.infer<typeof TokenValidationIssueSchema>;

export const TokenValidationResultSchema = z
  .object({
    valid: z.boolean(),
    errorCount: z.number().int().nonnegative(),
    warningCount: z.number().int().nonnegative(),
    infoCount: z.number().int().nonnegative(),
    issues: z.array(TokenValidationIssueSchema),
    resolvedCount: z.number().int().nonnegative(),
    contrastEvaluations: z.array(ContrastEvaluationSchema),
    categoryCounts: z
      .object({
        primitive: z.number().int().nonnegative(),
        semantic: z.number().int().nonnegative(),
        component: z.number().int().nonnegative(),
        theme: z.number().int().nonnegative(),
        responsive: z.number().int().nonnegative(),
        motion: z.number().int().nonnegative(),
      })
      .strict(),
  })
  .strict();
export type TokenValidationResult = z.infer<typeof TokenValidationResultSchema>;

export const TokenReadinessStatusSchema = z.enum([
  'IMPLEMENTATION_READY',
  'BLOCKED',
  'BLOCKED_PREVIEW_ONLY',
]);
export type TokenReadinessStatus = z.infer<typeof TokenReadinessStatusSchema>;

export const DecisionEligibilityResultSchema = z
  .object({
    eligible: z.boolean(),
    readinessStatus: TokenReadinessStatusSchema,
    integrityValid: z.boolean(),
    outcome: SelectionOutcomeStatusSchema.optional(),
    blockingReasons: z.array(z.string().min(1)),
    warnings: z.array(z.string().min(1)),
    prohibitedThemeModes: z.array(z.enum(['LIGHT', 'DARK'])),
    zeroMotionEnforced: z.boolean(),
    brownfieldPreservationRequired: z.boolean(),
  })
  .strict();
export type DecisionEligibilityResult = z.infer<typeof DecisionEligibilityResultSchema>;

export const DesignTokenArchitectureSchema = z
  .object({
    $schema: z
      .literal('https://schemas.uiforge.dev/v1/design-token-architecture.json')
      .default('https://schemas.uiforge.dev/v1/design-token-architecture.json'),
    architectureVersion: z.literal('1.0.0').default('1.0.0'),
    architectureId: z.string().regex(/^DTA-[A-F0-9]{12}$/),
    architectureHash: z.string().regex(/^[a-f0-9]{64}$/),
    engineVersion: z.string().min(1),
    readinessStatus: TokenReadinessStatusSchema,
    isConcretePalette: z.literal(false),
    seedNote: z.string().min(15),
    provenance: z
      .object({
        decisionId: z.string().regex(/^DDR-[A-F0-9]{12}$/),
        decisionHash: z.string().regex(/^[a-f0-9]{64}$/),
        specificationRevision: z.number().int().positive(),
        specificationHash: z.string().regex(/^[a-f0-9]{64}$/),
        contextHash: z.string().regex(/^[a-f0-9]{64}$/),
        selectedDirectionIds: z.array(VisualDirectionIdSchema),
        brownfieldDetected: z.boolean(),
        brownfieldPrimaryEngine: z.string().min(1).optional(),
        brownfieldTailwindVersion: z.string().min(1).optional(),
        brownfieldPreservationRequired: z.boolean(),
        brownfieldInventoryComplete: z.boolean(),
      })
      .strict(),
    decisionGate: DecisionEligibilityResultSchema,
    governance: z
      .object({
        maxTokensPerComponent: z.number().int().positive(),
        maxComponentToSemanticRatio: z.number().positive(),
        namingConvention: z.string().min(1),
        tierDependencyPolicy: z.string().min(1),
      })
      .strict(),
    categories: z
      .object({
        primitive: z.array(TokenDefinitionSchema),
        semantic: z.array(TokenDefinitionSchema),
        component: z.array(TokenDefinitionSchema),
        themes: z.array(ThemeDefinitionSchema),
        responsive: ResponsiveTokenSystemSchema,
        motion: MotionTokenSystemSchema,
      })
      .strict(),
    contrastPairs: z.array(ContrastPairCheckSchema),
    brownfieldMappings: z.array(BrownfieldTokenMappingSchema),
    validation: TokenValidationResultSchema,
    compatibility: z
      .object({
        dtcgSpecVersion: z.literal('2025.10-community-group-report'),
        dtcgStatusNote: z.string().min(15),
        contractTokenSchemaLimitation: z.string().min(15),
        deferredCapabilities: z.array(z.string().min(1)),
      })
      .strict(),
    limitations: z.array(z.string().min(1)),
  })
  .strict();
export type DesignTokenArchitecture = z.infer<typeof DesignTokenArchitectureSchema>;

// ============================================================================
// 39. INTELLIGENT TYPOGRAPHY SYSTEM SCHEMA
//     (uiforge.contract.typography-system.v1)
// ============================================================================

export const TypographyScriptSchema = z.enum([
  'latin',
  'latin-ext',
  'cyrillic',
  'greek',
  'vietnamese',
  'arabic',
  'devanagari',
  'cjk',
  'hebrew',
  'thai',
]);
export type TypographyScript = z.infer<typeof TypographyScriptSchema>;

export const TypographyRoleKeySchema = z.enum([
  'caption',
  'label',
  'control',
  'bodySmall',
  'body',
  'bodyLarge',
  'subheading',
  'sectionHeading',
  'pageHeading',
  'display',
  'numeric',
  'code',
]);
export type TypographyRoleKey = z.infer<typeof TypographyRoleKeySchema>;

export const FontRoleSlotSchema = z.enum([
  'display',
  'heading',
  'body',
  'control',
  'numeric',
  'code',
]);
export type FontRoleSlot = z.infer<typeof FontRoleSlotSchema>;

export const FontAvailabilityStatusSchema = z.enum([
  'SYSTEM_LOCAL',
  'PACKAGE_OR_SELF_HOST_REQUIRED',
  'EXTERNAL_CDN_OPTIONAL',
  'UNVERIFIED_BROWNFIELD',
  'UNAVAILABLE',
  'UNRESOLVED',
]);
export type FontAvailabilityStatus = z.infer<typeof FontAvailabilityStatusSchema>;

export const FontLicenseStatusSchema = z.enum([
  'VERIFIED_OPEN_SOURCE',
  'SYSTEM_OS_STACK',
  'UNVERIFIED_LICENSE',
  'COMMERCIAL_LICENSE_REQUIRED',
  'UNKNOWN',
]);
export type FontLicenseStatus = z.infer<typeof FontLicenseStatusSchema>;

export const FontClassificationSchema = z.enum([
  'sans-humanist',
  'sans-grotesk',
  'sans-geometric',
  'serif-transitional',
  'serif-oldstyle',
  'mono-coding',
  'system-ui',
  'system-serif',
  'system-mono',
  'accessible-sans',
  'unknown',
]);
export type FontClassification = z.infer<typeof FontClassificationSchema>;

export const FontVariableAxisSchema = z
  .object({
    tag: z.string().regex(/^[a-zA-Z]{4}$/),
    min: z.number().finite(),
    max: z.number().finite(),
  })
  .strict();
export type FontVariableAxis = z.infer<typeof FontVariableAxisSchema>;

export const FontCapabilityProfileSchema = z
  .object({
    catalogueId: z.string().min(1),
    familyName: z.string().min(1),
    fallbackChain: z.array(z.string().min(1)).min(1),
    classification: FontClassificationSchema,
    isVariable: z.boolean(),
    variableAxes: z.array(FontVariableAxisSchema),
    supportedWeights: z.array(z.number().int().min(1).max(1000)).min(1),
    styles: z.array(z.enum(['normal', 'italic'])).min(1),
    scripts: z.array(TypographyScriptSchema).min(1),
    xHeight: z.enum(['compact', 'medium', 'tall', 'unknown']),
    tabularNumerals: z.boolean(),
    opticalSizeAxis: z.boolean(),
    disambiguatedGlyphs: z.boolean(),
    licenseName: z.string().min(1),
    licenseStatus: FontLicenseStatusSchema,
    availabilityStatus: FontAvailabilityStatusSchema,
    externalNetworkRequired: z.boolean(),
    relativeFootprint: z.enum([
      'ZERO_DOWNLOAD',
      'LIGHT_SINGLE_VARIABLE',
      'MODERATE_STATIC_SUBSET',
      'HEAVY_MULTISCRIPT',
      'UNKNOWN',
    ]),
    provenance: z.string().min(1),
    verificationStatus: z.enum(['VERIFIED_CATALOGUE', 'RECOMMENDED', 'UNVERIFIED', 'UNAVAILABLE']),
  })
  .strict();
export type FontCapabilityProfile = z.infer<typeof FontCapabilityProfileSchema>;

export const FontSelectionEntrySchema = z
  .object({
    slot: FontRoleSlotSchema,
    catalogueId: z.string().min(1),
    familyStack: z.array(z.string().min(1)).min(1),
    verificationStatus: z.enum(['VERIFIED_CATALOGUE', 'RECOMMENDED', 'UNVERIFIED', 'UNAVAILABLE']),
    availabilityStatus: FontAvailabilityStatusSchema,
    licenseStatus: FontLicenseStatusSchema,
    numericFeatures: z.array(z.string().min(1)),
    selectionRationale: z.string().min(10),
    origin: z.enum(['DIRECTION_DERIVED', 'BROWNFIELD_PRESERVED', 'EXPLICIT_OVERRIDE', 'FALLBACK']),
    confidence: RequirementConfidenceSchema,
  })
  .strict();
export type FontSelectionEntry = z.infer<typeof FontSelectionEntrySchema>;

export const WeightMappingEntrySchema = z
  .object({
    role: z.enum([
      'body',
      'secondary',
      'emphasis',
      'control',
      'heading',
      'display',
      'numeric',
      'code',
    ]),
    fontSlot: FontRoleSlotSchema,
    weight: z.number().int().min(1).max(1000),
    style: z.enum(['normal', 'italic']),
    supportedByFont: z.boolean(),
    isSyntheticRisk: z.boolean(),
    rationale: z.string().min(5),
  })
  .strict();
export type WeightMappingEntry = z.infer<typeof WeightMappingEntrySchema>;

export const TypographyScaleStepSchema = z
  .object({
    role: TypographyRoleKeySchema,
    fontSlot: FontRoleSlotSchema,
    sizeRem: z.number().positive().finite(),
    sizePxNominal: z.number().positive().finite(),
    fluid: z
      .object({
        minRem: z.number().positive().finite(),
        preferred: z.string().min(1),
        maxRem: z.number().positive().finite(),
      })
      .strict()
      .optional(),
    weight: z.number().int().min(1).max(1000),
    lineHeight: z.number().positive().finite(),
    letterSpacingEm: z.number().finite(),
    letterSpacingRem: z.number().finite(),
    textTransform: z.enum(['none', 'uppercase']).default('none'),
    fontVariantNumeric: z.array(z.string().min(1)),
    textAlignDefault: z.enum(['start', 'end']).default('start'),
    tokenPath: TokenPathSchema,
  })
  .strict();
export type TypographyScaleStep = z.infer<typeof TypographyScaleStepSchema>;

export const ReadingMeasureRuleSchema = z
  .object({
    context: z.enum([
      'editorial-article',
      'documentation',
      'marketing-section',
      'form',
      'card',
      'dashboard-module',
      'mobile-reading',
    ]),
    maxWidthRem: z.number().positive().finite(),
    cssMeasureHint: z.string().min(1).optional(),
    measureUnitBasis: z.enum(['latin-ch-range', 'script-aware-rem', 'container-constrained']),
    useMaxWidthOnly: z.literal(true),
    overflowStrategy: z.enum(['wrap', 'scroll-container-for-2d-content', 'clamp-with-full-access']),
    rationale: z.string().min(10),
    evidenceIds: z.array(z.string().regex(/^EVID-[A-Z0-9]+-\d{3}$/)),
  })
  .strict();
export type ReadingMeasureRule = z.infer<typeof ReadingMeasureRuleSchema>;

export const HeadingHierarchyMappingSchema = z
  .object({
    scope: z.string().min(1),
    semanticElement: z.enum([
      'h1',
      'h2',
      'h3',
      'h4',
      'h5',
      'h6',
      'p',
      'span',
      'label',
      'legend',
      'caption',
    ]),
    visualRole: TypographyRoleKeySchema,
    componentRole: z.string().min(1),
    level: z.number().int().min(1).max(6).optional(),
    isDecorativeOnly: z.boolean(),
    pageRoute: z.string().min(1).optional(),
    rationale: z.string().min(5),
  })
  .strict();
export type HeadingHierarchyMapping = z.infer<typeof HeadingHierarchyMappingSchema>;

export const TypographyEpistemicCategorySchema = z.enum([
  'NORMATIVE_STANDARD',
  'ENHANCED_TARGET',
  'EVIDENCE_HEURISTIC',
  'CONTEXTUAL_CONVENTION',
  'INTERNAL_POLICY',
  'SUBJECTIVE_PREFERENCE',
]);
export type TypographyEpistemicCategory = z.infer<typeof TypographyEpistemicCategorySchema>;

export const TypographyAccessibilityFindingSchema = z
  .object({
    id: z.string().regex(/^TYPA-[A-Z0-9-]+$/),
    criterion: z.string().min(1),
    classification: TypographyEpistemicCategorySchema,
    status: z.enum(['PASS_STATIC', 'WARNING', 'FAIL', 'UNVERIFIED_RUNTIME']),
    statement: z.string().min(1),
    exceptionOrLimitation: z.string().min(1),
  })
  .strict();
export type TypographyAccessibilityFinding = z.infer<typeof TypographyAccessibilityFindingSchema>;

export const TypographyValidationIssueCodeSchema = z.enum([
  'UNSUPPORTED_WEIGHT',
  'SYNTHETIC_STYLE_RISK',
  'MISSING_FONT_FILE',
  'UNKNOWN_LICENSE',
  'INVALID_FONT_CAPABILITY',
  'INVALID_VARIABLE_AXIS',
  'MISSING_SCRIPT_COVERAGE',
  'PROHIBITED_EXTERNAL_FONT',
  'INVALID_SCALE_VALUE',
  'REVERSED_SCALE_ORDER',
  'DUPLICATE_ROLE',
  'INVALID_LINE_HEIGHT',
  'INVALID_LETTER_SPACING',
  'SCRIPT_TRACKING_VIOLATION',
  'INVALID_READING_WIDTH',
  'RESPONSIVE_SCALING_FAILURE',
  'INVALID_HEADING_HIERARCHY',
  'DECORATIVE_HEADING_MISUSE',
  'CONTRADICTORY_TYPOGRAPHY',
  'BROWNFIELD_FONT_CONFLICT',
  'TOKEN_VALIDATION_ERROR',
  'DECISION_GATE_BLOCKED',
  'ULTRA_LIGHT_BODY_RISK',
]);
export type TypographyValidationIssueCode = z.infer<typeof TypographyValidationIssueCodeSchema>;

export const TypographyValidationIssueSchema = z
  .object({
    code: TypographyValidationIssueCodeSchema,
    severity: z.enum(['ERROR', 'WARNING', 'INFO']),
    target: z.string().min(1),
    message: z.string().min(1),
    remediation: z.string().min(1),
  })
  .strict();
export type TypographyValidationIssue = z.infer<typeof TypographyValidationIssueSchema>;

export const TypographyValidationResultSchema = z
  .object({
    valid: z.boolean(),
    errorCount: z.number().int().nonnegative(),
    warningCount: z.number().int().nonnegative(),
    infoCount: z.number().int().nonnegative(),
    issues: z.array(TypographyValidationIssueSchema),
  })
  .strict();
export type TypographyValidationResult = z.infer<typeof TypographyValidationResultSchema>;

export const TypographyBrownfieldDecisionSchema = z
  .object({
    brownfieldDetected: z.boolean(),
    preservationRequired: z.boolean(),
    inventoryComplete: z.boolean(),
    detectedFonts: z.array(
      z
        .object({
          family: z.string().min(1),
          source: z.string().min(1),
          usageStatus: z.string().min(1),
          disposition: z.enum([
            'PRESERVED',
            'UNVERIFIED_LICENSE',
            'CONFLICT_WITH_OVERRIDE',
            'IGNORED_UNUSED',
          ]),
          note: z.string().min(1),
        })
        .strict(),
    ),
    notes: z.array(z.string().min(1)),
  })
  .strict();
export type TypographyBrownfieldDecision = z.infer<typeof TypographyBrownfieldDecisionSchema>;

export const TypographySystemSchema = z
  .object({
    $schema: z
      .literal('https://schemas.uiforge.dev/v1/typography-system.json')
      .default('https://schemas.uiforge.dev/v1/typography-system.json'),
    typographyVersion: z.literal('1.0.0').default('1.0.0'),
    typographyId: z.string().regex(/^TYP-[A-F0-9]{12}$/),
    typographyHash: z.string().regex(/^[a-f0-9]{64}$/),
    engineVersion: z.string().min(1),
    readinessStatus: TokenReadinessStatusSchema,
    provenance: z
      .object({
        decisionId: z.string().regex(/^DDR-[A-F0-9]{12}$/),
        decisionHash: z.string().regex(/^[a-f0-9]{64}$/),
        specificationRevision: z.number().int().positive(),
        specificationHash: z.string().regex(/^[a-f0-9]{64}$/),
        selectedDirectionIds: z.array(VisualDirectionIdSchema),
        productCategory: z.string().min(1),
        scripts: z.array(TypographyScriptSchema).min(1),
        direction: z.enum(['ltr', 'rtl']),
        offlineOnly: z.boolean(),
        externalFontsProhibited: z.boolean(),
      })
      .strict(),
    decisionGate: DecisionEligibilityResultSchema,
    pairingStrategy: z
      .object({
        mode: z.enum(['SINGLE_FAMILY', 'DUAL_FAMILY', 'TRI_FAMILY', 'UNRESOLVED']),
        familyCount: z.number().int().nonnegative(),
        rationale: z.string().min(10),
        classification: TypographyEpistemicCategorySchema,
      })
      .strict(),
    fontSelections: z.array(FontSelectionEntrySchema).min(1),
    fontCapabilities: z.array(FontCapabilityProfileSchema),
    weightMappings: z.array(WeightMappingEntrySchema).min(1),
    typeScale: z
      .object({
        strategy: z.enum(['fixed', 'modular', 'fluid']),
        ratioName: z.string().min(1),
        ratioFactor: z.number().positive().finite(),
        baseSizeRem: z.number().positive().finite(),
        unitPolicy: z.literal('rem-for-browser-text-resize'),
        steps: z.array(TypographyScaleStepSchema).min(1),
      })
      .strict(),
    lineHeightStrategy: z
      .object({
        rationale: z.string().min(10),
        wcagTextSpacingOverrideNote: z.string().min(15),
        scriptAdjustmentApplied: z.string().min(1),
      })
      .strict(),
    letterSpacingStrategy: z
      .object({
        rationale: z.string().min(10),
        complexScriptTrackingDisabled: z.boolean(),
        dtcgRepresentationNote: z.string().min(15),
      })
      .strict(),
    readingMeasures: z.array(ReadingMeasureRuleSchema).min(1),
    headingHierarchy: z
      .object({
        pageAware: z.boolean(),
        unresolvedPagesNote: z.string().min(1).optional(),
        mappings: z.array(HeadingHierarchyMappingSchema).min(1),
      })
      .strict(),
    tokenIntegration: z
      .object({
        primitiveTokens: z.array(TokenDefinitionSchema),
        semanticTokens: z.array(TokenDefinitionSchema),
        componentTokens: z.array(TokenDefinitionSchema),
        compositeTypographyTokens: z.array(TokenDefinitionSchema),
        fluidScales: z.array(FluidScaleTokenSchema),
        tokenValidation: TokenValidationResultSchema,
      })
      .strict(),
    rationale: z.array(z.string().min(1)).min(1),
    alternatives: z.array(
      z
        .object({
          label: z.string().min(1),
          families: z.array(z.string().min(1)).min(1),
          tradeOff: z.string().min(10),
          whyNotSelected: z.string().min(10),
        })
        .strict(),
    ),
    evidenceIds: z.array(z.string().regex(/^EVID-[A-Z0-9]+-\d{3}$/)),
    assumptions: z.array(z.string().min(1)),
    unresolvedRequirements: z.array(z.string().min(1)),
    confidence: RequirementConfidenceSchema,
    accessibilityFindings: z.array(TypographyAccessibilityFindingSchema).min(1),
    performanceConsiderations: z
      .object({
        fontDisplayStrategy: z.enum(['swap', 'optional', 'fallback']),
        estimatedRequestCount: z.number().int().nonnegative(),
        preloadRoles: z.array(z.string().min(1)),
        subsetRecommendation: z.string().min(10),
        clsMitigation: z.string().min(10),
        noSilentDownloadGuarantee: z.literal(true),
      })
      .strict(),
    brownfieldPreservation: TypographyBrownfieldDecisionSchema,
    validation: TypographyValidationResultSchema,
    limitations: z.array(z.string().min(1)).min(1),
  })
  .strict();
export type TypographySystem = z.infer<typeof TypographySystemSchema>;

// ============================================================================
// 40. INTELLIGENT COLOR SYSTEM SCHEMA
//     (uiforge.contract.color-system.v1)
// ============================================================================

export const ColorEpistemicCategorySchema = z.enum([
  'NORMATIVE_STANDARD',
  'EVIDENCE_HEURISTIC',
  'ENGINEERING_POLICY',
  'CONTEXTUAL_CONVENTION',
  'SUBJECTIVE_PREFERENCE',
]);
export type ColorEpistemicCategory = z.infer<typeof ColorEpistemicCategorySchema>;

export const ColorOklchSchema = z
  .object({
    l: z.number().min(0).max(1).finite(),
    c: z.number().min(0).max(0.6).finite(),
    h: z.number().min(0).lt(360).finite(),
  })
  .strict();
export type ColorOklch = z.infer<typeof ColorOklchSchema>;

export const ColorOklabSchema = z
  .object({
    l: z.number().min(0).max(1).finite(),
    a: z.number().min(-0.6).max(0.6).finite(),
    b: z.number().min(-0.6).max(0.6).finite(),
  })
  .strict();
export type ColorOklab = z.infer<typeof ColorOklabSchema>;

export const ColorSrgbTupleSchema = z
  .object({
    r: z.number().min(0).max(1).finite(),
    g: z.number().min(0).max(1).finite(),
    b: z.number().min(0).max(1).finite(),
  })
  .strict();
export type ColorSrgbTuple = z.infer<typeof ColorSrgbTupleSchema>;

export const ColorRepresentationSchema = z
  .object({
    raw: z.string().min(1),
    oklch: ColorOklchSchema,
    oklab: ColorOklabSchema,
    srgb: ColorSrgbTupleSchema,
    hex: z.string().regex(/^#[0-9a-f]{6}$/),
    alpha: z.number().min(0).max(1).finite(),
    relativeLuminance: z.number().min(0).max(1).finite(),
    inSrgbGamut: z.boolean(),
    gamutMappedToSrgb: z.boolean(),
    deltaEFromIntended: z.number().min(0).finite(),
    intendedOklch: ColorOklchSchema.optional(),
    displayP3: z
      .object({
        r: z.number().finite(),
        g: z.number().finite(),
        b: z.number().finite(),
        inGamut: z.boolean(),
      })
      .strict()
      .optional(),
    fallbackReason: z.string().min(1).optional(),
  })
  .strict();
export type ColorRepresentation = z.infer<typeof ColorRepresentationSchema>;

export const ColorRampStepNumberSchema = z.union([
  z.literal(50),
  z.literal(100),
  z.literal(200),
  z.literal(300),
  z.literal(400),
  z.literal(500),
  z.literal(600),
  z.literal(700),
  z.literal(800),
  z.literal(900),
  z.literal(950),
]);
export type ColorRampStepNumber = z.infer<typeof ColorRampStepNumberSchema>;

export const ColorRampStopSchema = z
  .object({
    step: ColorRampStepNumberSchema,
    oklch: ColorOklchSchema,
    hex: z.string().regex(/^#[0-9a-f]{6}$/),
    relativeLuminance: z.number().min(0).max(1).finite(),
    inSrgbGamut: z.boolean(),
    gamutMapped: z.boolean(),
    intendedOklch: ColorOklchSchema.optional(),
  })
  .strict();
export type ColorRampStop = z.infer<typeof ColorRampStopSchema>;

export const ColorSourceKindSchema = z.enum([
  'USER_PROVIDED',
  'BROWNFIELD_PRESERVED',
  'DIRECTION_DERIVED',
  'SEMANTIC_DERIVED',
  'EXPLICIT_OVERRIDE',
]);
export type ColorSourceKind = z.infer<typeof ColorSourceKindSchema>;

export const ColorRampSchema = z
  .object({
    role: z.string().min(1),
    label: z.string().min(1),
    source: ColorSourceKindSchema,
    userApproved: z.boolean(),
    baseHue: z.number().min(0).lt(360).finite(),
    maxChroma: z.number().min(0).max(0.45).finite(),
    stops: z.array(ColorRampStopSchema).min(2),
  })
  .strict();
export type ColorRamp = z.infer<typeof ColorRampSchema>;

export const AccessibleRoleAlternativeSchema = z
  .object({
    targetRole: z.string().min(1),
    againstHex: z.string().regex(/^#[0-9a-f]{6}$/),
    requiredRatio: z.number().positive(),
    originalHex: z.string().regex(/^#[0-9a-f]{6}$/),
    originalExactRatio: z.number().nonnegative(),
    alternativeHex: z.string().regex(/^#[0-9a-f]{6}$/),
    alternativeOklch: ColorOklchSchema,
    alternativeExactRatio: z.number().nonnegative(),
    reason: z.string().min(10),
  })
  .strict();
export type AccessibleRoleAlternative = z.infer<typeof AccessibleRoleAlternativeSchema>;

export const BrandPaletteEntrySchema = z
  .object({
    role: z.string().min(1),
    originalColor: ColorRepresentationSchema.optional(),
    originalPreserved: z.boolean(),
    ramp: ColorRampSchema,
    accessibleAlternatives: z.array(AccessibleRoleAlternativeSchema),
    origin: ColorSourceKindSchema,
    approvalStatus: z.enum([
      'USER_APPROVED',
      'BROWNFIELD_PRESERVED',
      'GENERATED_PROPOSAL',
      'CONFLICT_UNRESOLVED',
    ]),
    rationale: z.string().min(10),
  })
  .strict();
export type BrandPaletteEntry = z.infer<typeof BrandPaletteEntrySchema>;

export const NeutralPaletteSchema = z
  .object({
    temperature: z.enum(['cool', 'warm', 'achromatic', 'brand-tinted']),
    chromaCap: z.number().min(0).max(0.05).finite(),
    surfaceRationale: z.string().min(10),
    ramp: ColorRampSchema,
  })
  .strict();
export type NeutralPalette = z.infer<typeof NeutralPaletteSchema>;

export const SemanticColorFamilySchema = z.enum([
  'primary-action',
  'secondary-action',
  'success',
  'error',
  'warning',
  'info',
  'selected',
  'disabled',
  'link',
  'link-visited',
]);
export type SemanticColorFamily = z.infer<typeof SemanticColorFamilySchema>;

export const SemanticFamilyStateSetSchema = z
  .object({
    family: SemanticColorFamilySchema,
    textFg: z.string().min(1),
    iconFg: z.string().min(1),
    subtleBg: z.string().min(1),
    solidBg: z.string().min(1),
    onSolidFg: z.string().min(1),
    border: z.string().min(1),
    hoverBg: z.string().min(1),
    activeBg: z.string().min(1),
    focusRing: z.string().min(1),
    selectedBg: z.string().min(1).optional(),
    nonColorCueRequired: z.boolean(),
    supportingCues: z.array(z.string().min(1)),
    culturalNote: z.string().min(1),
    ramp: ColorRampSchema,
  })
  .strict();
export type SemanticFamilyStateSet = z.infer<typeof SemanticFamilyStateSetSchema>;

export const SurfaceRoleEntrySchema = z
  .object({
    role: z.string().min(1),
    themeId: z.string().min(1),
    color: ColorRepresentationSchema,
    elevationStrategy: z.enum(['flat', 'tonal-step', 'lightened-dark-surface', 'scrim-overlay']),
    isTranslucent: z.boolean(),
    compositingBackground: z.string().min(1).optional(),
    note: z.string().min(1),
  })
  .strict();
export type SurfaceRoleEntry = z.infer<typeof SurfaceRoleEntrySchema>;

export const ForegroundRoleEntrySchema = z
  .object({
    role: z.string().min(1),
    themeId: z.string().min(1),
    color: ColorRepresentationSchema,
    typographyRole: z.string().min(1).optional(),
    textClassification: z.enum([
      'normal-text',
      'large-text',
      'non-text',
      'inactive-exempt',
      'unresolved-conservative',
    ]),
    isOpacityDerived: z.boolean(),
    note: z.string().min(1),
  })
  .strict();
export type ForegroundRoleEntry = z.infer<typeof ForegroundRoleEntrySchema>;

export const BorderRoleEntrySchema = z
  .object({
    role: z.string().min(1),
    themeId: z.string().min(1),
    color: ColorRepresentationSchema,
    isDecorative: z.boolean(),
    wcagApplicable: z.boolean(),
    note: z.string().min(1),
  })
  .strict();
export type BorderRoleEntry = z.infer<typeof BorderRoleEntrySchema>;

export const FocusIndicatorRoleSchema = z
  .object({
    role: z.string().min(1),
    themeId: z.string().min(1),
    primaryColor: ColorRepresentationSchema,
    outerHaloColor: ColorRepresentationSchema.optional(),
    dualColorRequired: z.boolean(),
    ringArrangement: z.string().min(1).optional(),
    perimeterWidthPx: z.number().min(2).finite(),
    offsetPx: z.number().min(0).finite(),
    againstSurfaces: z.array(z.string().min(1)).min(1),
    wcagLevelClassification: z.enum([
      'AA_FOCUS_VISIBLE_PLUS_AAA_FOCUS_APPEARANCE_TARGET',
      'AA_FOCUS_VISIBLE',
    ]),
    runtimeVerificationRequired: z.literal(true),
    note: z.string().min(1),
  })
  .strict();
export type FocusIndicatorRole = z.infer<typeof FocusIndicatorRoleSchema>;

export const ColorThemeVariantSchema = z
  .object({
    themeId: z.string().regex(/^[a-z][a-z0-9-]*$/),
    label: z.string().min(1),
    polarity: z.enum(['light', 'dark']),
    mode: z.enum(['light', 'dark', 'high-contrast']),
    isBase: z.boolean(),
    designStrategy: z.string().min(10),
    surfaces: z.array(SurfaceRoleEntrySchema).min(1),
    foregrounds: z.array(ForegroundRoleEntrySchema).min(1),
    borders: z.array(BorderRoleEntrySchema).min(1),
    focusIndicators: z.array(FocusIndicatorRoleSchema).min(1),
    semantics: z.array(SemanticFamilyStateSetSchema).min(1),
    interactiveStateRules: z
      .object({
        hoverOverlayAlpha: z.number().min(0).max(0.3),
        activeOverlayAlpha: z.number().min(0).max(0.35),
        disabledStrategy: z.string().min(10),
      })
      .strict(),
    parityExceptions: z.array(z.string().min(1)),
  })
  .strict();
export type ColorThemeVariant = z.infer<typeof ColorThemeVariantSchema>;

export const ColorWcagCriterionSchema = z.enum([
  'SC 1.4.1',
  'SC 1.4.3',
  'SC 1.4.6',
  'SC 1.4.11',
  'SC 2.4.7',
  'SC 2.4.11',
  'SC 2.4.13',
]);
export type ColorWcagCriterion = z.infer<typeof ColorWcagCriterionSchema>;

export const ColorContrastStatusSchema = z.enum([
  'VERIFIED',
  'VIOLATED',
  'UNVERIFIED',
  'NOT_APPLICABLE',
]);
export type ColorContrastStatus = z.infer<typeof ColorContrastStatusSchema>;

export const ColorContrastMatrixEntrySchema = z
  .object({
    pairId: z.string().regex(/^CLRCTR-[A-Z0-9-]+$/),
    themeId: z.string().min(1),
    foregroundRole: z.string().min(1),
    resolvedForeground: z.string().min(1),
    backgroundRole: z.string().min(1),
    resolvedBackground: z.string().min(1),
    interactionState: z.enum(['default', 'hover', 'active', 'focus', 'selected', 'disabled']),
    classification: z.enum([
      'normal-text',
      'large-text',
      'non-text-ui',
      'focus-indicator',
      'decorative-exempt',
      'inactive-exempt',
      'unresolved-conservative',
    ]),
    wcagCriterion: ColorWcagCriterionSchema,
    epistemicCategory: ColorEpistemicCategorySchema,
    requiredRatio: z.number().nonnegative().optional(),
    exactRatio: z.number().nonnegative().optional(),
    displayRatio: z.number().nonnegative().optional(),
    compositingContext: z.enum(['opaque', 'composited-known-bg', 'unknown-translucent']),
    status: ColorContrastStatusSchema,
    repairApplied: z.boolean(),
    failureReason: z.string().min(1).optional(),
    remediation: z.string().min(1).optional(),
    assumptions: z.array(z.string().min(1)),
    runtimeLimitations: z.array(z.string().min(1)),
  })
  .strict();
export type ColorContrastMatrixEntry = z.infer<typeof ColorContrastMatrixEntrySchema>;

export const CvdSimulationDiagnosticSchema = z
  .object({
    deficiency: z.enum(['protanopia', 'deuteranopia', 'tritanopia']),
    pairLabel: z.string().min(1),
    deltaEOkOriginal: z.number().min(0).finite(),
    deltaEOkSimulated: z.number().min(0).finite(),
    distinguishableWarning: z.boolean(),
    note: z.string().min(1),
    isCertification: z.literal(false),
  })
  .strict();
export type CvdSimulationDiagnostic = z.infer<typeof CvdSimulationDiagnosticSchema>;

export const ColorBrownfieldDecisionSchema = z
  .object({
    brownfieldDetected: z.boolean(),
    preservationRequired: z.boolean(),
    inventoryComplete: z.boolean(),
    mappedTokens: z.array(
      z
        .object({
          existingName: z.string().min(1),
          existingValue: z.string().min(1),
          sourceFile: z.string().min(1),
          mappedRole: z.string().min(1).optional(),
          disposition: z.enum([
            'PRESERVED',
            'MAPPED_ALIAS',
            'REMEDIATED_ROLE_ALTERNATIVE',
            'REDUNDANT',
            'CONFLICT_WITH_EXCLUSION',
          ]),
          note: z.string().min(1),
        })
        .strict(),
    ),
    conflicts: z.array(z.string().min(1)),
    notes: z.array(z.string().min(1)),
  })
  .strict();
export type ColorBrownfieldDecision = z.infer<typeof ColorBrownfieldDecisionSchema>;

export const ColorValidationIssueCodeSchema = z.enum([
  'DECISION_GATE_BLOCKED',
  'INVALID_COLOR_VALUE',
  'OUT_OF_GAMUT_COLOR',
  'CONTRAST_VIOLATED',
  'CONTRAST_UNVERIFIED',
  'BRAND_CONTRAST_CONFLICT',
  'UNAUTHORIZED_BRAND_MUTATION',
  'MISSING_SEMANTIC_ROLE',
  'REVERSED_OR_DUPLICATE_RAMP',
  'COLOR_ONLY_COMMUNICATION',
  'INVISIBLE_FOCUS_INDICATOR',
  'PROHIBITED_THEME_GENERATED',
  'THEME_PARITY_VIOLATION',
  'SEMANTIC_HUE_COLLISION',
  'PITCH_BLACK_DARK_SURFACE',
  'OPACITY_TEXT_HIERARCHY',
  'BROWNFIELD_COLOR_CONFLICT',
  'EXCLUSION_CONFLICT',
  'TOKEN_VALIDATION_ERROR',
  'TYPOGRAPHY_INTEGRITY_ERROR',
]);
export type ColorValidationIssueCode = z.infer<typeof ColorValidationIssueCodeSchema>;

export const ColorValidationIssueSchema = z
  .object({
    code: ColorValidationIssueCodeSchema,
    severity: z.enum(['ERROR', 'WARNING', 'INFO']),
    target: z.string().min(1),
    message: z.string().min(1),
    remediation: z.string().min(1),
  })
  .strict();
export type ColorValidationIssue = z.infer<typeof ColorValidationIssueSchema>;

export const ColorValidationResultSchema = z
  .object({
    valid: z.boolean(),
    errorCount: z.number().int().nonnegative(),
    warningCount: z.number().int().nonnegative(),
    infoCount: z.number().int().nonnegative(),
    issues: z.array(ColorValidationIssueSchema),
  })
  .strict();
export type ColorValidationResult = z.infer<typeof ColorValidationResultSchema>;

export const ColorSystemSchema = z
  .object({
    $schema: z
      .literal('https://schemas.uiforge.dev/v1/color-system.json')
      .default('https://schemas.uiforge.dev/v1/color-system.json'),
    colorVersion: z.literal('1.0.0').default('1.0.0'),
    colorId: z.string().regex(/^CLR-[A-F0-9]{12}$/),
    colorHash: z.string().regex(/^[a-f0-9]{64}$/),
    engineVersion: z.string().min(1),
    readinessStatus: TokenReadinessStatusSchema,
    provenance: z
      .object({
        decisionId: z.string().regex(/^DDR-[A-F0-9]{12}$/),
        decisionHash: z.string().regex(/^[a-f0-9]{64}$/),
        specificationRevision: z.number().int().positive(),
        specificationHash: z.string().regex(/^[a-f0-9]{64}$/),
        selectedDirectionIds: z.array(VisualDirectionIdSchema),
        productCategory: z.string().min(1),
        typographyId: z
          .string()
          .regex(/^TYP-[A-F0-9]{12}$/)
          .optional(),
        typographyHash: z
          .string()
          .regex(/^[a-f0-9]{64}$/)
          .optional(),
        preservedExclusions: z.array(z.string().min(1)),
      })
      .strict(),
    decisionGate: DecisionEligibilityResultSchema,
    colorScience: z
      .object({
        workingSpace: z.literal('oklch'),
        perceptualDiffMetric: z.literal('deltaEOK'),
        baselineGamut: z.literal('srgb'),
        wideGamutMode: z.enum(['srgb-only', 'oklch-with-srgb-fallback', 'display-p3-optional']),
        gamutMappingAlgorithm: z.literal('css-color-4-binary-search-minde-jnd-0.02'),
        srgbLinearizationThreshold: z.literal(0.04045),
        compositingSpace: z.literal('srgb-source-over'),
        roundingPolicy: z.literal('exact-unrounded-comparison-floor-display-2dp'),
        metricLimitationNote: z.string().min(15),
      })
      .strict(),
    brandPalette: z.array(BrandPaletteEntrySchema).min(1),
    neutralPalette: NeutralPaletteSchema,
    semanticPalette: z.array(SemanticFamilyStateSetSchema).min(1),
    themePolicy: z
      .object({
        requestedMode: z.enum(['LIGHT', 'DARK', 'DUAL', 'SYSTEM', 'UNRESOLVED']),
        modeResolution: z.enum(['EXPLICIT', 'PROPOSED_DEFAULT']).optional(),
        generatedThemeIds: z.array(z.string().min(1)).min(1),
        prohibitedThemeModes: z.array(z.enum(['LIGHT', 'DARK'])),
        systemPreferenceSupported: z.boolean(),
        parityVerified: z.boolean(),
      })
      .strict(),
    surfaceStrategy: z
      .object({
        kind: z.enum(['flat', 'editorial', 'layered', 'high-density', 'restrained']),
        rationale: z.string().min(10),
        cardElevationDefault: z.boolean(),
      })
      .strict(),
    themes: z.array(ColorThemeVariantSchema).min(1),
    contrastMatrix: z.array(ColorContrastMatrixEntrySchema).min(1),
    cvdDiagnostics: z.array(CvdSimulationDiagnosticSchema),
    categoricalNote: z.string().min(1).optional(),
    tokenIntegration: z
      .object({
        primitiveTokens: z.array(TokenDefinitionSchema),
        semanticTokens: z.array(TokenDefinitionSchema),
        componentTokens: z.array(TokenDefinitionSchema),
        themeOverrides: z.array(ThemeDefinitionSchema),
        contrastChecks: z.array(ContrastPairCheckSchema),
        tokenValidation: TokenValidationResultSchema,
      })
      .strict(),
    rationale: z.array(z.string().min(1)).min(1),
    alternatives: z.array(
      z
        .object({
          label: z.string().min(1),
          paletteSummary: z.string().min(1),
          tradeOff: z.string().min(10),
          whyNotSelected: z.string().min(10),
        })
        .strict(),
    ),
    evidenceIds: z.array(z.string().regex(/^EVID-[A-Z0-9]+-\d{3}$/)),
    assumptions: z.array(z.string().min(1)),
    unresolvedRequirements: z.array(z.string().min(1)),
    confidence: RequirementConfidenceSchema,
    brownfieldPreservation: ColorBrownfieldDecisionSchema,
    validation: ColorValidationResultSchema,
    limitations: z.array(z.string().min(1)).min(1),
  })
  .strict();
export type ColorSystem = z.infer<typeof ColorSystemSchema>;

// ============================================================================
// 41. INTELLIGENT LAYOUT SYSTEM SCHEMA
//     (uiforge.contract.layout-system.v1)
// ============================================================================

export const LayoutEpistemicCategorySchema = z.enum([
  'NORMATIVE_STANDARD',
  'EVIDENCE_HEURISTIC',
  'ENGINEERING_POLICY',
  'CONTEXTUAL_CONVENTION',
  'SUBJECTIVE_PREFERENCE',
]);
export type LayoutEpistemicCategory = z.infer<typeof LayoutEpistemicCategorySchema>;

export const ContentWidthContextSchema = z.enum([
  'app-shell',
  'main-content',
  'marketing',
  'editorial-article',
  'documentation',
  'dashboard',
  'form',
  'card',
  'sidebar',
  'dialog',
  'full-bleed',
]);
export type ContentWidthContext = z.infer<typeof ContentWidthContextSchema>;

export const ContentWidthRuleSchema = z
  .object({
    context: ContentWidthContextSchema,
    widthKind: z.enum(['shell', 'reading', 'component', 'grid-track', 'full-bleed']),
    strategy: z.enum(['fluid', 'constrained', 'full-width', 'intrinsic']),
    minWidthRem: z.number().nonnegative().finite(),
    maxWidthRem: z.number().positive().finite().optional(),
    cssExpression: z.string().min(1).optional(),
    typographyMeasureRef: z.string().min(1).optional(),
    rationale: z.string().min(10),
    evidenceIds: z.array(z.string().regex(/^EVID-[A-Z0-9]+-\d{3}$/)),
  })
  .strict();
export type ContentWidthRule = z.infer<typeof ContentWidthRuleSchema>;

export const GridSpanRuleSchema = z
  .object({
    slot: z.string().min(1),
    startColumn: z.number().int().positive().optional(),
    spanColumns: z.number().int().positive(),
    rationale: z.string().min(5),
  })
  .strict();

export const GridSystemRuleSchema = z
  .object({
    name: z.string().regex(/^[a-z][a-z0-9-]*$/),
    purpose: z.string().min(5),
    strategy: z.enum([
      'column',
      'editorial',
      'content-driven-css-grid',
      'asymmetric',
      'dashboard',
      'sidebar-main',
      'intrinsic-auto',
      'flex-linear',
      'single-column',
    ]),
    columns: z.number().int().positive().max(24),
    trackTemplate: z.string().min(1),
    gutterTokenPath: TokenPathSchema,
    gutterPxNominal: z.number().nonnegative().finite(),
    minItemWidthRem: z.number().positive().finite().optional(),
    spans: z.array(GridSpanRuleSchema),
    responsiveTransitions: z
      .array(
        z
          .object({
            atBreakpoint: z.string().min(1),
            columns: z.number().int().positive().max(24),
            trackTemplate: z.string().min(1),
            rationale: z.string().min(5),
          })
          .strict(),
      )
      .min(1),
    logicalDomOrderPreserved: z.literal(true),
    allowAsymmetry: z.boolean(),
    subgridRecommended: z.boolean(),
    nestedGridSafe: z.boolean(),
    rationale: z.string().min(10),
  })
  .strict();
export type GridSystemRule = z.infer<typeof GridSystemRuleSchema>;

export const SpacingScaleStepSchema = z
  .object({
    name: z.string().regex(/^[a-z0-9-]+$/),
    tokenPath: TokenPathSchema,
    valuePx: z.number().nonnegative().finite(),
    valueRem: z.number().nonnegative().finite(),
    usage: z.string().min(5),
  })
  .strict();

export const SpacingSemanticRoleSchema = z
  .object({
    role: z.string().min(1),
    tokenPath: TokenPathSchema,
    primitiveRef: TokenAliasSchema,
    valuePx: z.number().nonnegative().finite(),
    distinguishesTargetSize: z.boolean(),
    rationale: z.string().min(5),
  })
  .strict();

export const SectionRhythmRuleSchema = z
  .object({
    context: z.enum([
      'major-section',
      'related-subsection',
      'heading-to-content',
      'paragraph-group',
      'form-group',
      'card-collection',
      'navigation-boundary',
    ]),
    blockSpacingTokenPath: TokenPathSchema,
    valuePx: z.number().nonnegative().finite(),
    lineHeightMultipleHint: z.number().positive().finite().optional(),
    rationale: z.string().min(10),
  })
  .strict();
export type SectionRhythmRule = z.infer<typeof SectionRhythmRuleSchema>;

export const ContainerRuleSchema = z
  .object({
    role: z.string().min(1),
    minInlineSize: z.string().min(1),
    maxInlineSize: z.string().min(1).optional(),
    inlinePaddingTokenPath: TokenPathSchema,
    nestedPaddingGuard: z.string().min(10),
    overflowInline: z.enum(['wrap-break-word', 'local-scroll-2d', 'intrinsic-shrink']),
    useIndiscriminateOverflowHidden: z.literal(false),
    intrinsicSizing: z.boolean(),
    fullBleedAllowed: z.boolean(),
    containerQueryName: z
      .string()
      .regex(/^[a-z][a-z0-9-]*$/)
      .optional(),
    safeAreaAware: z.boolean(),
    rtlLogicalProperties: z.literal(true),
    rationale: z.string().min(10),
  })
  .strict();
export type ContainerRule = z.infer<typeof ContainerRuleSchema>;

export const AlignmentRuleSchema = z
  .object({
    context: z.enum([
      'content',
      'grid',
      'typography',
      'component',
      'baseline',
      'numeric',
      'form-control',
      'icon-text',
      'responsive',
    ]),
    inlineAlign: z.enum(['start', 'end', 'center', 'stretch']),
    blockAlign: z.enum(['start', 'end', 'center', 'stretch', 'baseline']),
    usesLogicalProperties: z.literal(true),
    opticalAdjustmentNote: z.string().min(1).optional(),
    rationale: z.string().min(10),
  })
  .strict();
export type AlignmentRule = z.infer<typeof AlignmentRuleSchema>;

export const LayoutValidationIssueCodeSchema = z.enum([
  'DECISION_GATE_BLOCKED',
  'UPSTREAM_INTEGRITY_ERROR',
  'INVALID_DIMENSION',
  'NEGATIVE_SPACING',
  'INVALID_GRID_SPAN',
  'IMPOSSIBLE_TRACK_ALLOCATION',
  'REVERSED_BREAKPOINTS',
  'DUPLICATE_BREAKPOINT',
  'OVERLAPPING_RESPONSIVE_RANGE',
  'INVERTED_FLUID_RANGE',
  'CONTAINER_CONFLICT',
  'EXCESSIVE_RIGID_WIDTH',
  'TYPOGRAPHY_MEASURE_CONFLICT',
  'TOUCH_TARGET_VIOLATION',
  'ALIGNMENT_VIOLATION',
  'RTL_ASSUMPTION_VIOLATION',
  'BROWNFIELD_LAYOUT_CONFLICT',
  'EXCLUSION_CONFLICT',
  'TOKEN_VALIDATION_ERROR',
]);
export type LayoutValidationIssueCode = z.infer<typeof LayoutValidationIssueCodeSchema>;

export const LayoutValidationIssueSchema = z
  .object({
    code: LayoutValidationIssueCodeSchema,
    severity: z.enum(['ERROR', 'WARNING', 'INFO']),
    target: z.string().min(1),
    message: z.string().min(1),
    remediation: z.string().min(1),
  })
  .strict();
export type LayoutValidationIssue = z.infer<typeof LayoutValidationIssueSchema>;

export const LayoutValidationResultSchema = z
  .object({
    valid: z.boolean(),
    errorCount: z.number().int().nonnegative(),
    warningCount: z.number().int().nonnegative(),
    infoCount: z.number().int().nonnegative(),
    issues: z.array(LayoutValidationIssueSchema),
  })
  .strict();
export type LayoutValidationResult = z.infer<typeof LayoutValidationResultSchema>;

export const LayoutAccessibilityFindingSchema = z
  .object({
    id: z.string().min(1),
    criterion: z.string().min(1),
    classification: LayoutEpistemicCategorySchema,
    status: z.enum(['PASS_STATIC', 'FAIL_STATIC', 'UNVERIFIED_RUNTIME']),
    statement: z.string().min(10),
    limitation: z.string().min(10),
  })
  .strict();

export const LayoutBrownfieldDecisionSchema = z
  .object({
    brownfieldDetected: z.boolean(),
    preservationRequired: z.boolean(),
    inventoryComplete: z.boolean(),
    mappedTokens: z.array(
      z
        .object({
          existingName: z.string().min(1),
          existingValue: z.string().min(1),
          sourceFile: z.string().min(1),
          mappedRole: z.string().min(1).optional(),
          disposition: z.enum(['PRESERVED', 'MAPPED_ALIAS', 'CONFLICT', 'REDUNDANT']),
          note: z.string().min(1),
        })
        .strict(),
    ),
    conflicts: z.array(z.string().min(1)),
    notes: z.array(z.string().min(1)),
  })
  .strict();

export const LayoutSystemSchema = z
  .object({
    $schema: z
      .literal('https://schemas.uiforge.dev/v1/layout-system.json')
      .default('https://schemas.uiforge.dev/v1/layout-system.json'),
    layoutVersion: z.literal('1.0.0').default('1.0.0'),
    layoutId: z.string().regex(/^LAY-[A-F0-9]{12}$/),
    layoutHash: z.string().regex(/^[a-f0-9]{64}$/),
    engineVersion: z.string().min(1),
    readinessStatus: TokenReadinessStatusSchema,
    provenance: z
      .object({
        decisionId: z.string().regex(/^DDR-[A-F0-9]{12}$/),
        decisionHash: z.string().regex(/^[a-f0-9]{64}$/),
        specificationRevision: z.number().int().positive(),
        specificationHash: z.string().regex(/^[a-f0-9]{64}$/),
        selectedDirectionIds: z.array(VisualDirectionIdSchema),
        productCategory: z.string().min(1),
        typographyId: z
          .string()
          .regex(/^TYP-[A-F0-9]{12}$/)
          .optional(),
        typographyHash: z
          .string()
          .regex(/^[a-f0-9]{64}$/)
          .optional(),
        colorId: z
          .string()
          .regex(/^CLR-[A-F0-9]{12}$/)
          .optional(),
        colorHash: z
          .string()
          .regex(/^[a-f0-9]{64}$/)
          .optional(),
        direction: z.enum(['ltr', 'rtl']),
        preservedExclusions: z.array(z.string().min(1)),
      })
      .strict(),
    decisionGate: DecisionEligibilityResultSchema,
    contentWidths: z.array(ContentWidthRuleSchema).min(1),
    gridSystems: z.array(GridSystemRuleSchema).min(1),
    spacingScale: z
      .object({
        densityMode: z.enum(['compact', 'balanced', 'spacious']),
        scaleKind: z.enum(['4px-8px', 'modular', 'compact-operational', 'custom']),
        baseUnitPx: z.number().positive().finite(),
        touchTargetMinPx: z.number().min(24).finite(),
        rationale: z.string().min(10),
        steps: z.array(SpacingScaleStepSchema).min(4),
        semanticRoles: z.array(SpacingSemanticRoleSchema).min(1),
      })
      .strict(),
    responsiveStrategy: z
      .object({
        mobileFirst: z.boolean(),
        contentDrivenBreakpoints: z.boolean(),
        prefersCssOverJs: z.literal(true),
        zoomSupportNote: z.string().min(10),
        rtlCompatible: z.literal(true),
        orientationRestriction: z.literal('none'),
        intervalCoverageVerified: z.boolean(),
        responsiveTokens: ResponsiveTokenSystemSchema,
      })
      .strict(),
    sectionRhythm: z
      .object({
        rationale: z.string().min(10),
        rules: z.array(SectionRhythmRuleSchema).min(1),
      })
      .strict(),
    containers: z.array(ContainerRuleSchema).min(1),
    alignmentConventions: z
      .object({
        direction: z.enum(['ltr', 'rtl']),
        rules: z.array(AlignmentRuleSchema).min(1),
      })
      .strict(),
    tokenIntegration: z
      .object({
        primitiveTokens: z.array(TokenDefinitionSchema),
        semanticTokens: z.array(TokenDefinitionSchema),
        componentTokens: z.array(TokenDefinitionSchema),
        tokenValidation: TokenValidationResultSchema,
      })
      .strict(),
    brownfieldPreservation: LayoutBrownfieldDecisionSchema,
    rationale: z.array(z.string().min(1)).min(1),
    alternatives: z.array(
      z
        .object({
          label: z.string().min(1),
          summary: z.string().min(1),
          tradeOff: z.string().min(10),
          whyNotSelected: z.string().min(10),
        })
        .strict(),
    ),
    evidenceIds: z.array(z.string().regex(/^EVID-[A-Z0-9]+-\d{3}$/)),
    assumptions: z.array(z.string().min(1)),
    unresolvedRequirements: z.array(z.string().min(1)),
    confidence: RequirementConfidenceSchema,
    accessibilityFindings: z.array(LayoutAccessibilityFindingSchema).min(1),
    validation: LayoutValidationResultSchema,
    limitations: z.array(z.string().min(1)).min(1),
  })
  .strict();
export type LayoutSystem = z.infer<typeof LayoutSystemSchema>;

// ============================================================================
// 42. INTELLIGENT MOTION SYSTEM SCHEMA
//     (uiforge.contract.motion-system.v1)
// ============================================================================

export const MotionDurationRoleSchema = z.enum([
  'instant',
  'micro',
  'hover-press',
  'state-change',
  'expand-collapse',
  'overlay-dialog',
  'navigation',
  'entrance-exit',
]);
export type MotionDurationRole = z.infer<typeof MotionDurationRoleSchema>;

export const MotionDurationEntrySchema = z
  .object({
    role: MotionDurationRoleSchema,
    ms: z.number().int().nonnegative(),
    tokenPath: TokenPathSchema,
    travelContext: z.enum(['none', 'in-place', 'small-element', 'medium-panel', 'viewport-region']),
    epistemicCategory: LayoutEpistemicCategorySchema,
    rationale: z.string().min(10),
  })
  .strict();
export type MotionDurationEntry = z.infer<typeof MotionDurationEntrySchema>;

export const MotionEasingRoleSchema = z.enum([
  'linear',
  'ease-in',
  'ease-out',
  'ease-in-out',
  'enter',
  'exit',
  'state',
  'continuous',
  'spring-approx',
]);
export type MotionEasingRole = z.infer<typeof MotionEasingRoleSchema>;

export const MotionEasingEntrySchema = z
  .object({
    role: MotionEasingRoleSchema,
    kind: z.enum(['cubic-bezier', 'linear', 'steps', 'spring-linear-approx']),
    cubicBezier: z.tuple([z.number(), z.number(), z.number(), z.number()]).optional(),
    cssExpression: z.string().min(1),
    tokenPath: TokenPathSchema.optional(),
    allowsOvershoot: z.boolean(),
    isSpringApproximation: z.boolean(),
    dtcgCompatible: z.boolean(),
    rationale: z.string().min(10),
  })
  .strict();
export type MotionEasingEntry = z.infer<typeof MotionEasingEntrySchema>;

export const MotionInteractionKeySchema = z.enum([
  'button-hover',
  'button-press',
  'focus-feedback',
  'selection-change',
  'tabs',
  'accordion',
  'dropdown',
  'dialog',
  'drawer',
  'tooltip',
  'notification',
  'loading-completion',
  'navigation',
]);
export type MotionInteractionKey = z.infer<typeof MotionInteractionKeySchema>;

export const MotionTransitionRuleSchema = z
  .object({
    interaction: MotionInteractionKeySchema,
    purpose: z.enum([
      'interaction-feedback',
      'state-communication',
      'spatial-orientation',
      'continuity',
      'attention-guidance',
      'progress-communication',
      'visual-expression',
    ]),
    trigger: z.string().min(3),
    properties: z.array(z.string().min(1)).min(1),
    durationRole: MotionDurationRoleSchema,
    durationMs: z.number().int().nonnegative(),
    easingRole: MotionEasingRoleSchema,
    delayMs: z.number().int().nonnegative(),
    entryBehavior: z.string().min(3),
    exitBehavior: z.string().min(3),
    interruptible: z.boolean(),
    cancellationBehavior: z.string().min(5),
    reducedMotionAlternative: z
      .object({
        strategy: z.enum([
          'instant',
          'opacity-only',
          'remove-movement',
          'static-indicator-with-status',
        ]),
        durationMs: z.number().int().nonnegative(),
        properties: z.array(z.string().min(1)),
        preservesInformation: z.literal(true),
        note: z.string().min(5),
      })
      .strict(),
    compositorFriendly: z.boolean(),
    preservesTargetSize: z.literal(true),
    preservesFocusVisibility: z.literal(true),
    blocksTaskCompletion: z.literal(false),
    accessibilityNote: z.string().min(5),
    performanceNote: z.string().min(5),
    transitionTokenPath: TokenPathSchema.optional(),
  })
  .strict();
export type MotionTransitionRule = z.infer<typeof MotionTransitionRuleSchema>;

export const MotionValidationIssueCodeSchema = z.enum([
  'DECISION_GATE_BLOCKED',
  'UPSTREAM_INTEGRITY_ERROR',
  'INVALID_DURATION',
  'NEGATIVE_DELAY',
  'INVALID_CUBIC_BEZIER',
  'UNSUPPORTED_EASING',
  'EXCESSIVE_DURATION',
  'BLANKET_TRANSITION_ALL',
  'DELAYED_FOCUS_FEEDBACK',
  'MISSING_REDUCED_MOTION',
  'MOTION_RESTRICTION_BYPASSED',
  'MISSING_INTERRUPTION_POLICY',
  'UNSAFE_FLASH_RISK',
  'INFINITE_DECORATIVE_MOTION',
  'CONFLICTING_TRANSITION_RULE',
  'BROWNFIELD_MOTION_CONFLICT',
  'TOKEN_VALIDATION_ERROR',
]);
export type MotionValidationIssueCode = z.infer<typeof MotionValidationIssueCodeSchema>;

export const MotionValidationIssueSchema = z
  .object({
    code: MotionValidationIssueCodeSchema,
    severity: z.enum(['ERROR', 'WARNING', 'INFO']),
    target: z.string().min(1),
    message: z.string().min(1),
    remediation: z.string().min(1),
  })
  .strict();
export type MotionValidationIssue = z.infer<typeof MotionValidationIssueSchema>;

export const MotionValidationResultSchema = z
  .object({
    valid: z.boolean(),
    errorCount: z.number().int().nonnegative(),
    warningCount: z.number().int().nonnegative(),
    infoCount: z.number().int().nonnegative(),
    issues: z.array(MotionValidationIssueSchema),
  })
  .strict();
export type MotionValidationResult = z.infer<typeof MotionValidationResultSchema>;

export const MotionSystemSchema = z
  .object({
    $schema: z
      .literal('https://schemas.uiforge.dev/v1/motion-system.json')
      .default('https://schemas.uiforge.dev/v1/motion-system.json'),
    motionVersion: z.literal('1.0.0').default('1.0.0'),
    motionId: z.string().regex(/^MOT-[A-F0-9]{12}$/),
    motionHash: z.string().regex(/^[a-f0-9]{64}$/),
    engineVersion: z.string().min(1),
    readinessStatus: TokenReadinessStatusSchema,
    provenance: z
      .object({
        decisionId: z.string().regex(/^DDR-[A-F0-9]{12}$/),
        decisionHash: z.string().regex(/^[a-f0-9]{64}$/),
        specificationRevision: z.number().int().positive(),
        specificationHash: z.string().regex(/^[a-f0-9]{64}$/),
        selectedDirectionIds: z.array(VisualDirectionIdSchema),
        productCategory: z.string().min(1),
        typographyId: z
          .string()
          .regex(/^TYP-[A-F0-9]{12}$/)
          .optional(),
        colorId: z
          .string()
          .regex(/^CLR-[A-F0-9]{12}$/)
          .optional(),
        layoutId: z
          .string()
          .regex(/^LAY-[A-F0-9]{12}$/)
          .optional(),
        preservedExclusions: z.array(z.string().min(1)),
      })
      .strict(),
    decisionGate: DecisionEligibilityResultSchema,
    durationRoles: z.array(MotionDurationEntrySchema).min(1),
    easingRoles: z.array(MotionEasingEntrySchema).min(1),
    transitions: z.array(MotionTransitionRuleSchema).min(1),
    reducedMotionPolicy: z
      .object({
        honorsPrefersReducedMotion: z.literal(true),
        explicitMotionProhibited: z.boolean(),
        userPreferenceMode: z.enum(['default', 'reduced', 'prohibited']),
        fallbackOverrideGuard: z.literal(true),
        essentialVsDecorativeNote: z.string().min(15),
        wcagNonProofNote: z.string().min(15),
      })
      .strict(),
    animationPolicy: z
      .object({
        contextualCharacter: z.enum([
          'static-only',
          'restrained-functional',
          'crisp-precise',
          'composed-editorial',
          'approachable-micro',
          'expressive-bounded',
        ]),
        allowedPurposes: z.array(z.string().min(1)),
        discouragedPatterns: z.array(z.string().min(1)),
        conditionalPatterns: z.array(z.string().min(1)),
        prohibitedPatterns: z.array(z.string().min(1)).min(1),
        flashRiskStatus: z.enum(['STATIC_SAFE_DESIGN', 'UNVERIFIED_RUNTIME', 'VIOLATED']),
        pauseStopHideRequired: z.boolean(),
        pauseStopHideMechanisms: z.array(z.string().min(1)),
        runtimeVerificationRequired: z.literal(true),
        rationale: z.string().min(10),
      })
      .strict(),
    tokenIntegration: z
      .object({
        motionTokens: MotionTokenSystemSchema,
        tokenValidation: TokenValidationResultSchema,
      })
      .strict(),
    brownfieldPreservation: z
      .object({
        brownfieldDetected: z.boolean(),
        preservationRequired: z.boolean(),
        detectedLibraries: z.array(z.string().min(1)),
        mappedTokens: z.array(
          z
            .object({
              existingName: z.string().min(1),
              existingValue: z.string().min(1),
              sourceFile: z.string().min(1),
              disposition: z.enum(['PRESERVED', 'MAPPED_ALIAS', 'CONFLICT', 'REDUNDANT']),
              note: z.string().min(1),
            })
            .strict(),
        ),
        conflicts: z.array(z.string().min(1)),
        notes: z.array(z.string().min(1)),
      })
      .strict(),
    rationale: z.array(z.string().min(1)).min(1),
    alternatives: z.array(
      z
        .object({
          label: z.string().min(1),
          summary: z.string().min(1),
          tradeOff: z.string().min(10),
          whyNotSelected: z.string().min(10),
        })
        .strict(),
    ),
    evidenceIds: z.array(z.string().regex(/^EVID-[A-Z0-9]+-\d{3}$/)),
    assumptions: z.array(z.string().min(1)),
    unresolvedRequirements: z.array(z.string().min(1)),
    confidence: RequirementConfidenceSchema,
    accessibilityFindings: z.array(LayoutAccessibilityFindingSchema).min(1),
    performanceConsiderations: z
      .object({
        preferCompositorProperties: z.literal(true),
        avoidBlanketTransitionAll: z.literal(true),
        noNewAnimationDependency: z.literal(true),
        interruptionNote: z.string().min(10),
        layoutPaintNote: z.string().min(10),
      })
      .strict(),
    validation: MotionValidationResultSchema,
    limitations: z.array(z.string().min(1)).min(1),
  })
  .strict();
export type MotionSystem = z.infer<typeof MotionSystemSchema>;

// ============================================================================
// 43. DESIGN SYSTEM EXPORT MANIFEST SCHEMA
//     (uiforge.contract.design-system-export.v1)
// ============================================================================

export const ExportTargetKindSchema = z.enum([
  'css',
  'tailwind-v4',
  'tailwind-v3',
  'dtcg-json',
  'typescript',
  'themes',
]);
export type ExportTargetKind = z.infer<typeof ExportTargetKindSchema>;

export const SafeRelativeArtifactPathSchema = z
  .string()
  .min(1)
  .max(200)
  .refine(
    (p) =>
      !p.startsWith('/') &&
      !p.includes('\\') &&
      !p.includes(':') &&
      !p.split('/').some((seg) => seg === '' || seg === '.' || seg === '..') &&
      /^[a-zA-Z0-9._-]+(?:\/[a-zA-Z0-9._-]+)*$/.test(p),
    { message: 'Artifact fileName must be a safe relative POSIX path without traversal.' },
  );

export const ExportArtifactEntrySchema = z
  .object({
    target: ExportTargetKindSchema,
    fileName: SafeRelativeArtifactPathSchema,
    mediaType: z.string().min(1),
    contentHash: z.string().regex(/^[a-f0-9]{64}$/),
    byteLength: z.number().int().nonnegative(),
    tokenCount: z.number().int().nonnegative(),
    warnings: z.array(z.string().min(1)),
    unsupportedRepresentations: z.array(z.string().min(1)),
  })
  .strict();
export type ExportArtifactEntry = z.infer<typeof ExportArtifactEntrySchema>;

export const ExportTailwindPolicySchema = z
  .object({
    detectedVersion: z.enum(['v4', 'v3', 'none']),
    strategy: z.enum(['v4-css-first', 'v3-js-config', 'not-applicable']),
    emitted: z.boolean(),
    preservesExistingConfig: z.boolean(),
    reason: z.string().min(10),
  })
  .strict();
export type ExportTailwindPolicy = z.infer<typeof ExportTailwindPolicySchema>;

export const DesignSystemExportManifestSchema = z
  .object({
    $schema: z
      .literal('https://schemas.uiforge.dev/v1/design-system-export.json')
      .default('https://schemas.uiforge.dev/v1/design-system-export.json'),
    exportVersion: z.literal('1.0.0').default('1.0.0'),
    exportId: z.string().regex(/^EXP-[A-F0-9]{12}$/),
    integrityHash: z.string().regex(/^[a-f0-9]{64}$/),
    engineVersion: z.string().min(1),
    readinessStatus: TokenReadinessStatusSchema,
    provenance: z
      .object({
        decisionId: z.string().regex(/^DDR-[A-F0-9]{12}$/),
        decisionHash: z.string().regex(/^[a-f0-9]{64}$/),
        specificationRevision: z.number().int().positive(),
        specificationHash: z.string().regex(/^[a-f0-9]{64}$/),
        selectedDirectionIds: z.array(VisualDirectionIdSchema),
        canonicalGraphHash: z.string().regex(/^[a-f0-9]{64}$/),
        baseArchitectureId: z
          .string()
          .regex(/^DTA-[A-F0-9]{12}$/)
          .optional(),
        typographyId: z
          .string()
          .regex(/^TYP-[A-F0-9]{12}$/)
          .optional(),
        colorId: z
          .string()
          .regex(/^CLR-[A-F0-9]{12}$/)
          .optional(),
        layoutId: z
          .string()
          .regex(/^LAY-[A-F0-9]{12}$/)
          .optional(),
        motionId: z
          .string()
          .regex(/^MOT-[A-F0-9]{12}$/)
          .optional(),
      })
      .strict(),
    decisionGate: DecisionEligibilityResultSchema,
    dtcgSpecVersion: z.literal('2025.10-community-group-report'),
    tailwindPolicy: ExportTailwindPolicySchema,
    themePolicy: z
      .object({
        requestedMode: z.enum(['LIGHT', 'DARK', 'DUAL', 'SYSTEM', 'UNRESOLVED']),
        modeResolution: z.enum(['EXPLICIT', 'PROPOSED_DEFAULT']),
        authorizedThemeIds: z.array(z.string().min(1)).min(1),
        prohibitedThemeModes: z.array(z.enum(['LIGHT', 'DARK'])),
        systemPreferenceSupported: z.boolean(),
        parityVerified: z.boolean(),
      })
      .strict(),
    zeroMotionEnforced: z.boolean(),
    targets: z.array(ExportTargetKindSchema).min(1),
    artifacts: z.array(ExportArtifactEntrySchema).min(1),
    supersededSeedPaths: z.array(z.string().min(1)),
    preservedMetadataKeys: z.array(z.string().min(1)),
    warnings: z.array(z.string().min(1)),
    deferredCapabilities: z.array(z.string().min(1)),
    limitations: z.array(z.string().min(1)).min(1),
  })
  .strict();
export type DesignSystemExportManifest = z.infer<typeof DesignSystemExportManifestSchema>;

// ============================================================================
// 44. CONSISTENCY VALIDATION REPORT SCHEMA
//     (uiforge.contract.consistency-report.v1)
// ============================================================================

export const ConsistencyCategorySchema = z.enum([
  'unapproved-color',
  'inconsistent-spacing',
  'duplicate-token-value',
  'typography-drift',
  'radius-inconsistency',
  'theme-mismatch',
  'component-token-override',
  'motion-violation',
  'unresolved-analysis',
]);
export type ConsistencyCategory = z.infer<typeof ConsistencyCategorySchema>;

export const ConsistencyFindingStatusSchema = z.enum([
  'CONFIRMED_VIOLATION',
  'APPROVED_EXCEPTION',
  'UNRESOLVED',
  'AMBIGUOUS_DYNAMIC',
  'UNSUPPORTED_PATTERN',
]);
export type ConsistencyFindingStatus = z.infer<typeof ConsistencyFindingStatusSchema>;

export const ConsistencyFindingSchema = z
  .object({
    diagnosticId: z.string().regex(/^CND-[A-F0-9]{8}$/),
    category: ConsistencyCategorySchema,
    severity: z.enum(['ERROR', 'WARNING', 'INFO']),
    status: ConsistencyFindingStatusSchema,
    filePath: z.string().min(1),
    line: z.number().int().positive(),
    column: z.number().int().positive(),
    observedValue: z.string().min(1),
    expectedTokenOrRule: z.string().min(1).optional(),
    semanticRole: z.string().min(1).optional(),
    themeContext: z.string().min(1).optional(),
    responsiveContext: z.string().min(1).optional(),
    explanation: z.string().min(1),
    evidence: z.string().min(1),
    confidence: RequirementConfidenceSchema,
    remediation: z.string().min(1),
    safeAutoFix: z.boolean(),
    limitation: z.string().min(1).optional(),
  })
  .strict();
export type ConsistencyFinding = z.infer<typeof ConsistencyFindingSchema>;

export const ConsistencyReadinessStatusSchema = z.enum([
  'CONSISTENT',
  'VIOLATIONS_FOUND',
  'INCOMPLETE_COVERAGE',
  'BLOCKED',
]);
export type ConsistencyReadinessStatus = z.infer<typeof ConsistencyReadinessStatusSchema>;

export const ConsistencyValidationReportSchema = z
  .object({
    $schema: z
      .literal('https://schemas.uiforge.dev/v1/consistency-report.json')
      .default('https://schemas.uiforge.dev/v1/consistency-report.json'),
    reportVersion: z.literal('1.0.0').default('1.0.0'),
    reportId: z.string().regex(/^CNS-[A-F0-9]{12}$/),
    reportHash: z.string().regex(/^[a-f0-9]{64}$/),
    engineVersion: z.string().min(1),
    readinessStatus: ConsistencyReadinessStatusSchema,
    provenance: z
      .object({
        referenceGraphHash: z.string().regex(/^[a-f0-9]{64}$/),
        decisionId: z
          .string()
          .regex(/^DDR-[A-F0-9]{12}$/)
          .optional(),
        typographyId: z
          .string()
          .regex(/^TYP-[A-F0-9]{12}$/)
          .optional(),
        colorId: z
          .string()
          .regex(/^CLR-[A-F0-9]{12}$/)
          .optional(),
        layoutId: z
          .string()
          .regex(/^LAY-[A-F0-9]{12}$/)
          .optional(),
        motionId: z
          .string()
          .regex(/^MOT-[A-F0-9]{12}$/)
          .optional(),
        brownfieldBaselineUsed: z.boolean(),
      })
      .strict(),
    coverage: z
      .object({
        categoriesCovered: z.array(ConsistencyCategorySchema).min(1),
        filesInspected: z.number().int().nonnegative(),
        declarationsInspected: z.number().int().nonnegative(),
        dynamicExpressionsSkipped: z.number().int().nonnegative(),
        unsupportedSources: z.array(z.string().min(1)),
        approvedExceptionsCount: z.number().int().nonnegative(),
        unresolvedCount: z.number().int().nonnegative(),
        completeCoverage: z.boolean(),
        limitations: z.array(z.string().min(1)),
      })
      .strict(),
    findings: z.array(ConsistencyFindingSchema),
    summary: z
      .object({
        errorCount: z.number().int().nonnegative(),
        warningCount: z.number().int().nonnegative(),
        infoCount: z.number().int().nonnegative(),
        confirmedViolations: z.number().int().nonnegative(),
        approvedExceptions: z.number().int().nonnegative(),
        unresolvedCount: z.number().int().nonnegative(),
        nonCompensableBlocked: z.boolean(),
        staticConformancePercent: z.number().min(0).max(100).optional(),
      })
      .strict(),
    limitations: z.array(z.string().min(1)).min(1),
  })
  .strict();
export type ConsistencyValidationReport = z.infer<typeof ConsistencyValidationReportSchema>;

// ============================================================================
// 45. COMPONENT TAXONOMY, DESCRIPTOR & REGISTRY FOUNDATION SCHEMAS
//     (uiforge.contract.component-registry.v1)
// ============================================================================

export const ComponentCategoryIdSchema = z.enum([
  'navigation',
  'hero',
  'forms',
  'tables',
  'charts',
  'cards',
  'pricing',
  'testimonials',
  'dashboards',
  'authentication',
  'ecommerce',
  'footers',
  'modals',
  'overlays',
  'data-display',
  'interactive',
]);
export type ComponentCategoryId = z.infer<typeof ComponentCategoryIdSchema>;

export const ComponentIdSchema = z
  .string()
  .regex(
    /^CMP-(?:NAV|HERO|FORM|TBL|CHRT|CARD|PRIC|TEST|DASH|AUTH|ECOM|FOOT|MODL|OVRL|DATA|INT)-[A-Z0-9]+(?:-[A-Z0-9]+)*$/,
  );
export type ComponentId = z.infer<typeof ComponentIdSchema>;

export const ComponentGranularitySchema = z.enum([
  'primitive',
  'control',
  'pattern',
  'section',
  'composition',
  'workflow',
]);
export type ComponentGranularity = z.infer<typeof ComponentGranularitySchema>;

export const ComponentAvailabilityStatusSchema = z.enum([
  'ABSTRACT_PATTERN',
  'UIFORGE_DESCRIPTOR',
  'VERIFIED_PROJECT_COMPONENT',
  'APPROVED_EXTERNAL_REFERENCE',
  'LOCAL_IMPLEMENTATION',
  'FUTURE_CANDIDATE',
]);
export type ComponentAvailabilityStatus = z.infer<typeof ComponentAvailabilityStatusSchema>;

export const ComponentVerificationStatusSchema = z.enum([
  'STATIC_METADATA_VERIFIED',
  'EXTERNALLY_VERIFIED',
  'REQUIRES_RUNTIME_VERIFICATION',
  'UNVERIFIED',
]);
export type ComponentVerificationStatus = z.infer<typeof ComponentVerificationStatusSchema>;

export const ComponentLicenseStatusSchema = z.enum([
  'OWNED_ORIGINAL',
  'APPROVED_PERMISSIVE',
  'APPROVED_WITH_RESTRICTIONS',
  'BLOCKED_INELIGIBLE',
  'UNKNOWN',
]);
export type ComponentLicenseStatus = z.infer<typeof ComponentLicenseStatusSchema>;

export const ComponentInteractionComplexitySchema = z.enum(['LOW', 'MEDIUM', 'HIGH', 'VERY_HIGH']);
export type ComponentInteractionComplexity = z.infer<typeof ComponentInteractionComplexitySchema>;

export const ComponentCompositionRelationTypeSchema = z.enum([
  'contains',
  'optional-child',
  'uses-primitive',
  'alternative-to',
  'enhances',
  'triggers',
  'wraps',
]);
export type ComponentCompositionRelationType = z.infer<
  typeof ComponentCompositionRelationTypeSchema
>;

export const ComponentCompositionRelationSchema = z
  .object({
    targetId: ComponentIdSchema,
    relation: ComponentCompositionRelationTypeSchema,
    required: z.boolean(),
    notes: z.string().min(1).optional(),
  })
  .strict();
export type ComponentCompositionRelation = z.infer<typeof ComponentCompositionRelationSchema>;

export const ComponentContentSlotSchema = z
  .object({
    name: z.string().regex(/^[a-z][a-zA-Z0-9-]*$/),
    description: z.string().min(1),
    required: z.boolean(),
    acceptedContent: z.string().min(1),
    cardinality: z.string().min(1).optional(),
    fabricationGuard: z.string().min(1).optional(),
  })
  .strict();
export type ComponentContentSlot = z.infer<typeof ComponentContentSlotSchema>;

export const ComponentVariantSchema = z
  .object({
    id: z.string().regex(/^[a-z][a-z0-9-]*$/),
    label: z.string().min(1),
    purpose: z.string().min(1),
    suitableFor: z.array(z.string().min(1)).optional(),
    tokenModifiers: z.array(z.string().min(1)).optional(),
  })
  .strict();
export type ComponentVariant = z.infer<typeof ComponentVariantSchema>;

export const ComponentInteractionStateSchema = z
  .object({
    state: z.string().min(1),
    trigger: z.string().min(1),
    visualCue: z.string().min(1),
    ariaOrDomNote: z.string().min(1).optional(),
    reducedMotionBehavior: z.string().min(1).optional(),
  })
  .strict();
export type ComponentInteractionState = z.infer<typeof ComponentInteractionStateSchema>;

export const ComponentStateTransitionSchema = z
  .object({
    from: z.string().min(1),
    event: z.string().min(1),
    to: z.string().min(1),
    guard: z.string().min(1).optional(),
  })
  .strict();
export type ComponentStateTransition = z.infer<typeof ComponentStateTransitionSchema>;

export const ComponentA11yEpistemicSchema = z.enum([
  'NORMATIVE_STANDARD',
  'APG_RECOMMENDED_PATTERN',
  'UIFORGE_INTERNAL_POLICY',
  'MIXED',
]);
export type ComponentA11yEpistemic = z.infer<typeof ComponentA11yEpistemicSchema>;

export const ComponentAccessibilitySpecSchema = z
  .object({
    nativeElementPreferred: z.string().min(1),
    landmarkOrRole: z.string().min(1).optional(),
    accessibleNameRequirement: z.string().min(1),
    semanticStructure: z.string().min(1),
    keyboardInteractions: z.array(z.string().min(1)).min(1),
    focusBehavior: z.string().min(1),
    screenReaderNotes: z.string().min(1),
    errorCommunication: z.string().min(1).optional(),
    nonColorStatusCues: z.string().min(1).optional(),
    touchTargetPolicy: z.string().min(1),
    reducedMotionBehavior: z.string().min(1),
    responsiveIntegrity: z.string().min(1),
    epistemicClassification: ComponentA11yEpistemicSchema,
    normativeStandards: z.array(z.string().min(1)),
    requiresRuntimeVerification: z.array(z.string().min(1)).min(1),
  })
  .strict();
export type ComponentAccessibilitySpec = z.infer<typeof ComponentAccessibilitySpecSchema>;

export const ComponentTokenDependenciesSchema = z
  .object({
    color: z.array(z.string().min(1)).min(1),
    typography: z.array(z.string().min(1)).min(1),
    spacing: z.array(z.string().min(1)).min(1),
    radius: z.array(z.string().min(1)).min(1),
    elevation: z.array(z.string().min(1)),
    layout: z.array(z.string().min(1)).min(1),
    responsive: z.array(z.string().min(1)).min(1),
    motion: z.array(z.string().min(1)).min(1),
    focus: z.array(z.string().min(1)).min(1),
    theme: z.array(z.string().min(1)).min(1),
    noHardcodedValues: z.literal(true),
  })
  .strict();
export type ComponentTokenDependencies = z.infer<typeof ComponentTokenDependenciesSchema>;

export const ComponentFrameworkSupportSchema = z
  .object({
    framework: z.string().min(1),
    status: z.enum([
      'FRAMEWORK_AGNOSTIC_SPEC',
      'SUPPORTED_BLUEPRINT',
      'REQUIRES_ADAPTER',
      'NOT_VERIFIED',
      'INCOMPATIBLE',
    ]),
    notes: z.string().min(1).optional(),
  })
  .strict();
export type ComponentFrameworkSupport = z.infer<typeof ComponentFrameworkSupportSchema>;

export const ComponentStylingSupportSchema = z
  .object({
    system: z.string().min(1),
    status: z.enum([
      'SUPPORTED_BLUEPRINT',
      'COMPATIBLE_VIA_TOKENS',
      'REQUIRES_ADAPTER',
      'NOT_VERIFIED',
      'INCOMPATIBLE',
    ]),
    notes: z.string().min(1).optional(),
  })
  .strict();
export type ComponentStylingSupport = z.infer<typeof ComponentStylingSupportSchema>;

export const ComponentRuntimeDependencySchema = z
  .object({
    packageName: z.string().min(1),
    scope: z.enum([
      'none-for-descriptor',
      'optional-peer',
      'required-when-implemented',
      'dev-only',
    ]),
    candidateId: z.string().min(1).optional(),
    spdxId: z.string().min(1).optional(),
    installedInWorkspace: z.boolean(),
    reason: z.string().min(1),
  })
  .strict();
export type ComponentRuntimeDependency = z.infer<typeof ComponentRuntimeDependencySchema>;

export const ComponentSourceProvenanceSchema = z
  .object({
    originType: z.enum([
      'uiforge-original',
      'project-discovered',
      'phase-02.4-reference',
      'w3c-standard',
      'external-untrusted',
    ]),
    sourceRegistryId: z.string().min(1).optional(),
    candidateId: z.string().min(1).optional(),
    repositoryUrl: z.string().url().optional(),
    authorOrMaintainer: z.string().min(1).optional(),
    implementationPath: SafeRelativeArtifactPathSchema.optional(),
    notes: z.string().min(1).optional(),
  })
  .strict();
export type ComponentSourceProvenance = z.infer<typeof ComponentSourceProvenanceSchema>;

export const ComponentLicenseInfoSchema = z
  .object({
    status: ComponentLicenseStatusSchema,
    spdxId: z.string().min(1).optional(),
    obligations: z.array(z.string().min(1)),
    counselReviewRequired: z.boolean().optional(),
    notes: z.string().min(1).optional(),
  })
  .strict();
export type ComponentLicenseInfo = z.infer<typeof ComponentLicenseInfoSchema>;

// ============================================================================
// 46. INTELLIGENT COMPONENT METADATA & DISCOVERY SCHEMAS (Part A — Metadata)
//     (uiforge.contract.component-intelligence.v1)
// ============================================================================

export const ComponentIdentityNamespaceSchema = z.enum([
  'canonical',
  'external',
  'project-discovered',
]);
export type ComponentIdentityNamespace = z.infer<typeof ComponentIdentityNamespaceSchema>;

export const ComponentIdentityMetadataSchema = z
  .object({
    namespace: ComponentIdentityNamespaceSchema,
    stable: z.literal(true),
    categoryPrefix: z.enum([
      'NAV',
      'HERO',
      'FORM',
      'TBL',
      'CHRT',
      'CARD',
      'PRIC',
      'TEST',
      'DASH',
      'AUTH',
      'ECOM',
      'FOOT',
      'MODL',
      'OVRL',
      'DATA',
      'INT',
    ]),
    idPolicy: z.string().min(10).max(240),
  })
  .strict();
export type ComponentIdentityMetadata = z.infer<typeof ComponentIdentityMetadataSchema>;

export const ComponentNamingMetadataSchema = z
  .object({
    machineName: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
    functionalSynonyms: z.array(z.string().min(1).max(80)).min(1),
    deprecatedNames: z.array(z.string().min(1).max(80)),
  })
  .strict();
export type ComponentNamingMetadata = z.infer<typeof ComponentNamingMetadataSchema>;

export const ComponentSourceClassificationSchema = z.enum([
  'ORIGINAL_DESIGN_PATTERN',
  'VERIFIED_PROJECT_COMPONENT',
  'APPROVED_EXTERNAL_REFERENCE',
  'REFERENCE_ONLY_PATTERN',
  'REQUIRES_SOURCE_VERIFICATION',
]);
export type ComponentSourceClassification = z.infer<typeof ComponentSourceClassificationSchema>;

export const ComponentSourceRecordSchema = z
  .object({
    classification: ComponentSourceClassificationSchema,
    consumptionMode: z.enum([
      'DESCRIPTOR_ONLY',
      'SOURCE_COPY',
      'DEPENDENCY',
      'REFERENCE_ONLY',
      'LOCAL_SOURCE',
      'BLOCKED',
    ]),
    sourceReferences: z.array(z.string().min(1).max(240)).min(1),
    verificationStatus: ComponentVerificationStatusSchema,
    restrictions: z.array(z.string().min(1).max(300)),
    executableCodeShipped: z.boolean(),
  })
  .strict();
export type ComponentSourceRecord = z.infer<typeof ComponentSourceRecordSchema>;

export const ComponentSourceVersionStatusSchema = z.enum([
  'CATALOGUE_REVISION',
  'VERIFIED_PINNED',
  'VERIFIED_COMMIT',
  'PROJECT_DECLARED',
  'UNVERIFIED_LATEST',
  'UNKNOWN',
]);
export type ComponentSourceVersionStatus = z.infer<typeof ComponentSourceVersionStatusSchema>;

export const ComponentExternalSourceVersionSchema = z
  .object({
    candidateId: z.string().regex(/^OS-[A-Z0-9]+-\d{2}$/),
    versionStatus: z.enum(['VERIFIED_PINNED', 'VERIFIED_COMMIT', 'UNVERIFIED_LATEST', 'UNKNOWN']),
    recordedVersion: z.string().min(1).max(80).optional(),
    note: z.string().min(1).max(240),
  })
  .strict();
export type ComponentExternalSourceVersion = z.infer<typeof ComponentExternalSourceVersionSchema>;

export const ComponentSourceVersionSchema = z
  .object({
    registrySchemaVersion: z.string().regex(/^\d+\.\d+\.\d+$/),
    packageVersion: z.string().regex(/^\d+\.\d+\.\d+$/),
    catalogueRevision: z.string().regex(/^\d+\.\d+\.\d+$/),
    componentSourceVersion: z.string().min(1).max(80).optional(),
    versionStatus: ComponentSourceVersionStatusSchema,
    externalSourceVersions: z.array(ComponentExternalSourceVersionSchema),
    notes: z.string().min(1).max(320),
  })
  .strict();
export type ComponentSourceVersion = z.infer<typeof ComponentSourceVersionSchema>;

export const ComponentLicensingClassificationSchema = z.enum([
  'OWNED_ORIGINAL',
  'PERMISSIVE_SOURCE',
  'REFERENCE_ONLY',
  'RESTRICTED_OPTIONAL',
  'QUARANTINED',
  'UNKNOWN',
]);
export type ComponentLicensingClassification = z.infer<
  typeof ComponentLicensingClassificationSchema
>;

export const ComponentLicensingMetadataSchema = z
  .object({
    classification: ComponentLicensingClassificationSchema,
    spdxId: z.string().min(1).max(80).optional(),
    verificationStatus: z.enum(['VERIFIED', 'SNAPSHOT_VERIFIED', 'UNVERIFIED', 'BLOCKED']),
    consumptionPermissions: z.array(z.string().min(1).max(200)).min(1),
    attributionRequired: z.boolean(),
    redistributionRestrictions: z.array(z.string().min(1).max(240)),
    phase025Restrictions: z.array(z.string().min(1).max(300)),
    scorecardPrecedence: z.literal('PHASE_02_5_FINAL'),
  })
  .strict();
export type ComponentLicensingMetadata = z.infer<typeof ComponentLicensingMetadataSchema>;

export const ComponentFrameworkCompatClassSchema = z.enum([
  'FRAMEWORK_AGNOSTIC_PATTERN',
  'VERIFIED_IMPLEMENTATION',
  'POTENTIAL_ADAPTATION',
  'UNSUPPORTED',
  'UNKNOWN',
]);
export type ComponentFrameworkCompatClass = z.infer<typeof ComponentFrameworkCompatClassSchema>;

export const ComponentServerClientSuitabilitySchema = z.enum([
  'SERVER_SAFE',
  'CLIENT_INTERACTIVE',
  'HYBRID',
  'UNKNOWN',
]);
export type ComponentServerClientSuitability = z.infer<
  typeof ComponentServerClientSuitabilitySchema
>;

export const ComponentFrameworkCompatEntrySchema = z
  .object({
    framework: z.string().min(1).max(60),
    compatibilityClass: ComponentFrameworkCompatClassSchema,
    versionConstraints: z.string().min(1).max(120).optional(),
    notes: z.string().min(1).max(260),
  })
  .strict();
export type ComponentFrameworkCompatEntry = z.infer<typeof ComponentFrameworkCompatEntrySchema>;

export const ComponentFrameworkMetadataSchema = z
  .object({
    conceptualPortability: z.enum(['FRAMEWORK_AGNOSTIC', 'MULTI_FRAMEWORK', 'FRAMEWORK_BOUND']),
    serverClientSuitability: ComponentServerClientSuitabilitySchema,
    frameworks: z.array(ComponentFrameworkCompatEntrySchema).min(1),
  })
  .strict();
export type ComponentFrameworkMetadata = z.infer<typeof ComponentFrameworkMetadataSchema>;

export const ComponentAdoptionReadinessSchema = z.enum([
  'IMMEDIATELY_COMPATIBLE',
  'OPTIONAL_INSTALL_AVAILABLE',
  'APPROVAL_REQUIRED',
  'INCOMPATIBLE',
  'UNVERIFIED',
]);
export type ComponentAdoptionReadiness = z.infer<typeof ComponentAdoptionReadinessSchema>;

export const ComponentDependencyEntrySchema = z
  .object({
    packageName: z.string().min(1).max(120),
    versionConstraint: z.string().min(1).max(80).optional(),
    candidateId: z
      .string()
      .regex(/^OS-[A-Z0-9]+-\d{2}$/)
      .optional(),
    spdxId: z.string().min(1).max(80).optional(),
    localAvailability: z.enum(['INSTALLED', 'NOT_INSTALLED', 'UNKNOWN']),
    approvalRequired: z.boolean(),
    reason: z.string().min(1).max(240),
  })
  .strict();
export type ComponentDependencyEntry = z.infer<typeof ComponentDependencyEntrySchema>;

export const ComponentDependencyProfileSchema = z
  .object({
    zeroDependencyPattern: z.boolean(),
    requiredDependencies: z.array(ComponentDependencyEntrySchema),
    optionalDependencies: z.array(ComponentDependencyEntrySchema),
    peerDependencies: z.array(ComponentDependencyEntrySchema),
    frameworkRequirements: z.array(z.string().min(1).max(120)),
    dependencyFreeAlternative: z.string().min(1).max(260).optional(),
    externalAssetRequirements: z.array(z.string().min(1).max(200)),
    externalNetworkRequired: z.boolean(),
    approvalRequired: z.boolean(),
    adoptionReadiness: ComponentAdoptionReadinessSchema,
  })
  .strict();
export type ComponentDependencyProfile = z.infer<typeof ComponentDependencyProfileSchema>;

export const ComponentVisualStyleTagSchema = z.enum([
  'minimal',
  'expressive',
  'editorial',
  'geometric',
  'soft',
  'high-density',
  'spacious',
  'flat',
  'layered',
  'high-contrast',
  'asymmetric',
  'restrained',
  'playful',
  'structured',
]);
export type ComponentVisualStyleTag = z.infer<typeof ComponentVisualStyleTagSchema>;

export const ComponentStylingMetadataSchema = z
  .object({
    declaredTokenRoleCount: z.number().int().positive(),
    baseArchitectureSeedRoles: z.array(z.string().min(1).max(120)),
    themeCompatibility: z.enum([
      'DUAL_THEME_CAPABLE',
      'LIGHT_PREFERRED',
      'DARK_PREFERRED',
      'THEME_AGNOSTIC',
    ]),
    focusIndicatorRequired: z.boolean(),
    motionRole: z.enum(['NONE', 'OPTIONAL_SUBTLE', 'STATE_TRANSITION', 'OVERLAY_DIALOG']),
    tailwindRequired: z.boolean(),
    brownfieldAdaptable: z.boolean(),
    visualCharacteristics: z.array(ComponentVisualStyleTagSchema).min(1),
    adaptationBoundaryNote: z.string().min(1).max(260),
  })
  .strict();
export type ComponentStylingMetadata = z.infer<typeof ComponentStylingMetadataSchema>;

export const ComponentPropSpecSchema = z
  .object({
    name: z.string().regex(/^[a-zA-Z][a-zA-Z0-9_-]*$/),
    type: z.string().min(1).max(160),
    required: z.boolean(),
    description: z.string().min(5).max(300),
    allowedValues: z.array(z.string().min(1).max(80)).optional(),
    defaultValue: z.string().min(1).max(120).optional(),
    eventSemantics: z.string().min(1).max(200).optional(),
    controlMode: z.enum(['CONTROLLED', 'UNCONTROLLED', 'DUAL', 'STATIC', 'NOT_APPLICABLE']),
    validationConstraints: z.array(z.string().min(1).max(160)),
    a11yImplications: z.string().min(1).max(220).optional(),
    verificationStatus: z.enum([
      'PROPOSED_FRAMEWORK_NEUTRAL',
      'VERIFIED_IMPLEMENTATION',
      'UNVERIFIED',
    ]),
  })
  .strict();
export type ComponentPropSpec = z.infer<typeof ComponentPropSpecSchema>;

export const ComponentVariantDimensionsSchema = z
  .object({
    visual: z.array(z.string().min(1).max(60)),
    size: z.array(z.string().min(1).max(60)),
    density: z.array(z.string().min(1).max(60)),
    layout: z.array(z.string().min(1).max(60)),
    interaction: z.array(z.string().min(1).max(60)),
    state: z.array(z.string().min(1).max(60)),
    theme: z.array(z.string().min(1).max(60)),
    incompatibleCombinations: z.array(z.string().min(5).max(220)),
  })
  .strict();
export type ComponentVariantDimensions = z.infer<typeof ComponentVariantDimensionsSchema>;

export const ComponentResponsiveReflowSchema = z.enum([
  'STACK',
  'WRAP',
  'COLLAPSE_TO_DRAWER',
  'LOCALIZED_SCROLL_2D',
  'FLUID_SCALE',
  'CAROUSEL_OR_STACK',
  'STATIC_FLOW',
]);
export type ComponentResponsiveReflow = z.infer<typeof ComponentResponsiveReflowSchema>;

export const ComponentResponsiveSpecSchema = z
  .object({
    verificationStatus: z.enum([
      'DESIGNED_BEHAVIOR',
      'VERIFIED_IMPLEMENTATION',
      'RUNTIME_TESTED',
      'UNVERIFIED',
    ]),
    narrowContainerAdaptation: z.string().min(5).max(260),
    mobileBehavior: z.string().min(5).max(260),
    reflowStrategy: ComponentResponsiveReflowSchema,
    overflowStrategy: z.string().min(5).max(220),
    touchFriendly: z.boolean(),
    pointerAssumptions: z.enum([
      'ANY',
      'FINE_OPTIONAL',
      'TOUCH_FIRST',
      'POINTER_WITH_KEYBOARD_ALT',
    ]),
    containerQuerySuitable: z.boolean(),
    longContentHandling: z.string().min(5).max(240),
    rtlSupport: z.enum(['DESIGNED_LOGICAL_PROPERTIES', 'REQUIRES_ADAPTER', 'NOT_APPLICABLE']),
    textScalingNotes: z.string().min(5).max(220),
    orientationNotes: z.string().min(5).max(200),
    largeScreenSuitable: z.boolean(),
  })
  .strict();
export type ComponentResponsiveSpec = z.infer<typeof ComponentResponsiveSpecSchema>;

export const ComponentA11yCapabilityTagSchema = z.enum([
  'keyboard-operable',
  'focus-restoration',
  'modal-focus-trap',
  'non-color-status',
  'reduced-motion-safe',
  'drag-drop-alternative',
  'screen-reader-table',
  'screen-reader-chart-summary',
  'form-error-identification',
  'touch-friendly-target',
  'live-region',
  'skip-link-pairing',
  'text-alternative',
  'accessible-naming',
  'landmark-navigation',
]);
export type ComponentA11yCapabilityTag = z.infer<typeof ComponentA11yCapabilityTagSchema>;

export const ComponentAccessibilityStatusSchema = z
  .object({
    status: z.enum([
      'STATIC_REQUIREMENTS_DOCUMENTED',
      'RUNTIME_VERIFICATION_REQUIRED',
      'VERIFIED_WITHIN_SCOPE',
      'KNOWN_ISSUE',
      'UNVERIFIED',
      'NOT_APPLICABLE',
    ]),
    capabilities: z.array(ComponentA11yCapabilityTagSchema),
    wcagNormativeCriteria: z.array(z.string().min(1).max(160)),
    apgPatterns: z.array(z.string().min(1).max(160)),
    uiForgePolicies: z.array(z.string().min(1).max(160)),
    aaaEnhancements: z.array(z.string().min(1).max(160)),
    contextualHeuristics: z.array(z.string().min(1).max(160)),
    runtimeVerified: z.boolean(),
    knownIssues: z.array(z.string().min(1).max(240)),
    justification: z.string().min(1).max(240).optional(),
  })
  .strict();
export type ComponentAccessibilityStatus = z.infer<typeof ComponentAccessibilityStatusSchema>;

export const ComponentComplexityAssessmentSchema = z
  .object({
    overallLevel: ComponentInteractionComplexitySchema,
    dimensions: z
      .object({
        structural: ComponentInteractionComplexitySchema,
        interactiveState: ComponentInteractionComplexitySchema,
        dataRequirements: ComponentInteractionComplexitySchema,
        dependencyBurden: ComponentInteractionComplexitySchema,
        integrationCost: ComponentInteractionComplexitySchema,
        accessibilityInteraction: ComponentInteractionComplexitySchema,
        responsiveAdaptation: ComponentInteractionComplexitySchema,
      })
      .strict(),
    rationale: z.string().min(10).max(360),
    contextualNote: z.string().min(5).max(240),
    effortClaimDisclaimer: z.string().min(10).max(200),
  })
  .strict();
export type ComponentComplexityAssessment = z.infer<typeof ComponentComplexityAssessmentSchema>;

export const ComponentVisualPreviewSchema = z
  .object({
    status: z.enum([
      'VERIFIED_LOCAL',
      'USER_PROVIDED',
      'UI_FORGE_SPECIMEN',
      'APPROVED_EXTERNAL_REF',
      'ILLUSTRATIVE_PREVIEW',
      'UNAVAILABLE',
    ]),
    unavailableReason: z.string().min(5).max(300).optional(),
    assetRef: SafeRelativeArtifactPathSchema.optional(),
    mediaType: z
      .enum(['image/png', 'image/jpeg', 'image/webp', 'image/avif', 'image/svg+xml'])
      .optional(),
    width: z.number().int().min(1).max(16384).optional(),
    height: z.number().int().min(1).max(16384).optional(),
    theme: z.enum(['light', 'dark', 'dual', 'neutral']).optional(),
    variant: z.string().min(1).max(80).optional(),
    viewport: z.string().min(1).max(80).optional(),
    sourceProvenance: z.string().min(1).max(240).optional(),
    capturedVersion: z.string().min(1).max(80).optional(),
    contentHash: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
    authorizationStatus: z.enum(['OWNED', 'AUTHORIZED', 'NOT_APPLICABLE', 'UNVERIFIED']),
    verificationStatus: z.enum(['VERIFIED', 'UNVERIFIED', 'MISSING']),
  })
  .strict();
export type ComponentVisualPreview = z.infer<typeof ComponentVisualPreviewSchema>;

export const ComponentUsageExampleSchema = z
  .object({
    title: z.string().min(3).max(120),
    classification: z.enum([
      'FRAMEWORK_NEUTRAL_SPEC',
      'ILLUSTRATIVE_CONFIG',
      'PROPOSED_IMPLEMENTATION',
      'VERIFIED_EXECUTABLE',
    ]),
    useCase: z.string().min(10).max(320),
    expectedInput: z.string().min(5).max(260),
    exampleProps: z.record(
      z.string().min(1).max(80),
      z.union([z.string().max(200), z.number(), z.boolean(), z.null()]),
    ),
    variantConfig: z.string().min(1).max(180).optional(),
    parentComposition: z.string().min(1).max(180).optional(),
    accessibilityConsiderations: z.array(z.string().min(5).max(220)).min(1),
    tokenUsage: z.array(z.string().min(1).max(120)).min(1),
    expectedBehavior: z.string().min(10).max(320),
    antiUseExample: z.string().min(10).max(300).optional(),
    snippet: z.string().min(1).max(1200).optional(),
  })
  .strict();
export type ComponentUsageExample = z.infer<typeof ComponentUsageExampleSchema>;

export const ComponentCompatibilityConstraintKindSchema = z.enum([
  'FRAMEWORK',
  'VERSION',
  'RUNTIME',
  'SERVER_CLIENT',
  'STYLING',
  'CAPABILITY',
  'DEPENDENCY',
  'BROWSER',
  'ACCESSIBILITY',
  'THEME',
  'MOTION',
  'BROWNFIELD',
  'LICENSE',
]);
export type ComponentCompatibilityConstraintKind = z.infer<
  typeof ComponentCompatibilityConstraintKindSchema
>;

export const ComponentCompatibilityConstraintSchema = z
  .object({
    id: z.string().regex(/^CMP-CST-[A-Z0-9]+(?:-[A-Z0-9]+)*$/),
    kind: ComponentCompatibilityConstraintKindSchema,
    enforcement: z.enum(['HARD_INCOMPATIBILITY', 'PREFERENCE', 'UNVERIFIED']),
    condition: z.string().min(5).max(240),
    explanation: z.string().min(5).max(320),
    machineRule: z
      .object({
        ruleType: z.enum([
          'framework-incompatible',
          'requires-client-runtime',
          'requires-motion-alternative',
          'requires-backend-service',
          'no-external-network',
          'dependency-approval-required',
          'license-restriction',
          'runtime-a11y-verification',
          'avoid-dark-only',
          'requires-2d-scroll-container',
        ]),
        value: z.string().min(1).max(120).optional(),
      })
      .strict()
      .optional(),
  })
  .strict();
export type ComponentCompatibilityConstraint = z.infer<
  typeof ComponentCompatibilityConstraintSchema
>;

export const ComponentMetadataProfileSchema = z
  .object({
    $schema: z
      .literal('https://schemas.uiforge.dev/v1/component-metadata.json')
      .default('https://schemas.uiforge.dev/v1/component-metadata.json'),
    metadataVersion: z.literal('1.0.0').default('1.0.0'),
    identity: ComponentIdentityMetadataSchema,
    naming: ComponentNamingMetadataSchema,
    functionalClassifications: z.array(z.string().min(2).max(60)).min(1),
    sourceRecord: ComponentSourceRecordSchema,
    sourceVersion: ComponentSourceVersionSchema,
    licensing: ComponentLicensingMetadataSchema,
    frameworkCompatibility: ComponentFrameworkMetadataSchema,
    dependencyProfile: ComponentDependencyProfileSchema,
    stylingRequirements: ComponentStylingMetadataSchema,
    props: z.array(ComponentPropSpecSchema).min(1),
    variantDimensions: ComponentVariantDimensionsSchema,
    responsive: ComponentResponsiveSpecSchema,
    accessibilityStatus: ComponentAccessibilityStatusSchema,
    complexity: ComponentComplexityAssessmentSchema,
    visualPreview: ComponentVisualPreviewSchema,
    usageExamples: z.array(ComponentUsageExampleSchema).min(1),
    compatibilityConstraints: z.array(ComponentCompatibilityConstraintSchema).min(1),
  })
  .strict();
export type ComponentMetadataProfile = z.infer<typeof ComponentMetadataProfileSchema>;

export const ComponentDescriptorSchema = z
  .object({
    $schema: z
      .literal('https://schemas.uiforge.dev/v1/component-descriptor.json')
      .default('https://schemas.uiforge.dev/v1/component-descriptor.json'),
    version: z.string().regex(/^\d+\.\d+\.\d+$/),
    id: ComponentIdSchema,
    name: z.string().min(2).max(100),
    description: z.string().min(10).max(1200),
    primaryCategory: ComponentCategoryIdSchema,
    secondaryCategories: z.array(ComponentCategoryIdSchema),
    family: z.string().min(2).max(80),
    granularity: ComponentGranularitySchema,
    semanticPurpose: z.string().min(10).max(600),
    problemAddressed: z.string().min(10).max(600),
    searchTerms: z.array(z.string().min(1)).min(1),
    aliases: z.array(z.string().min(1)),
    capabilities: z.array(z.string().min(1)).min(1),
    suitableContexts: z.array(z.string().min(1)).min(1),
    discouragedContexts: z.array(z.string().min(1)).min(1),
    misuseWarnings: z.array(z.string().min(1)).min(1),
    compatibleVisualDirections: z.array(VisualDirectionIdSchema),
    recommendedVisualDirections: z.array(VisualDirectionIdSchema).optional(),
    directionAdaptationNotes: z.string().min(1),
    contentSlots: z.array(ComponentContentSlotSchema).min(1),
    variants: z.array(ComponentVariantSchema).min(1),
    interactionComplexity: ComponentInteractionComplexitySchema,
    interactionStates: z.array(ComponentInteractionStateSchema).min(1),
    stateTransitions: z.array(ComponentStateTransitionSchema).optional(),
    compositionRelations: z.array(ComponentCompositionRelationSchema),
    accessibility: ComponentAccessibilitySpecSchema,
    responsiveBehavior: z.string().min(1),
    tokenDependencies: ComponentTokenDependenciesSchema,
    frameworkSupport: z.array(ComponentFrameworkSupportSchema).min(1),
    stylingSupport: z.array(ComponentStylingSupportSchema).min(1),
    runtimeDependencies: z.array(ComponentRuntimeDependencySchema),
    availabilityStatus: ComponentAvailabilityStatusSchema,
    verificationStatus: ComponentVerificationStatusSchema,
    sourceProvenance: ComponentSourceProvenanceSchema,
    license: ComponentLicenseInfoSchema,
    evidenceRefs: z.array(z.string().regex(/^EVID-[A-Z0-9]+-\d{3}$/)),
    antiPatternRefs: z.array(z.string().regex(/^ANTI-[A-Z0-9]+-\d{3}$/)),
    externalReferenceIds: z.array(z.string().regex(/^OS-[A-Z0-9]+-\d{2}$/)).optional(),
    knownLimitations: z.array(z.string().min(1)).min(1),
    nonFrontendResponsibilities: z.array(z.string().min(1)).optional(),
    metadata: ComponentMetadataProfileSchema.optional(),
  })
  .strict();
export type ComponentDescriptor = z.infer<typeof ComponentDescriptorSchema>;

export const ComponentExternalReferenceSchema = z
  .object({
    candidateId: z.string().regex(/^OS-[A-Z0-9]+-\d{2}$/),
    sourceId: z.string().regex(/^SRC-OS-[A-Z0-9]+-\d{2}$/),
    name: z.string().min(1),
    repositoryUrl: z.string().url().optional(),
    operationalTier: z.enum(['TIER_A', 'TIER_B', 'TIER_C', 'TIER_D']),
    selectionTier: z.enum(['TIER_0_CORE', 'TIER_1_ADJACENT', 'TIER_2_OPTIONAL', 'TIER_5_REJECTED']),
    registryEligibility: z.enum(['approved', 'blocked']),
    licenseDisposition: z.enum(['eligible', 'ineligible']),
    spdxId: z.string().min(1),
    consumptionMode: z.enum([
      'SOURCE_COPY',
      'DEPENDENCY',
      'REFERENCE_ONLY',
      'EXTERNAL_TOOL',
      'BLOCKED',
    ]),
    installedInWorkspace: z.literal(false),
    applicableCategories: z.array(ComponentCategoryIdSchema),
    roleSummary: z.string().min(1),
    restrictionOrBlockReason: z.string().min(1).optional(),
    scorecardEligibility: z.enum(['ELIGIBLE', 'RESTRICTED', 'INELIGIBLE']).optional(),
    sourceVersionStatus: z
      .enum(['VERIFIED_PINNED', 'VERIFIED_COMMIT', 'UNVERIFIED_LATEST', 'UNKNOWN'])
      .optional(),
    verifiedVersion: z.string().min(1).max(80).optional(),
    attributionRequired: z.boolean().optional(),
    redistributionNotes: z.string().min(1).max(260).optional(),
  })
  .strict();
export type ComponentExternalReference = z.infer<typeof ComponentExternalReferenceSchema>;

export const ComponentQuerySchema = z
  .object({
    ids: z.array(ComponentIdSchema).optional(),
    category: ComponentCategoryIdSchema.optional(),
    categories: z.array(ComponentCategoryIdSchema).optional(),
    includeSecondaryCategories: z.boolean().default(true),
    text: z.string().min(1).max(200).optional(),
    aliases: z.array(z.string().min(1)).optional(),
    tags: z.array(z.string().min(1)).optional(),
    granularity: z.array(ComponentGranularitySchema).optional(),
    requiredCapabilities: z.array(z.string().min(1)).optional(),
    visualDirectionId: VisualDirectionIdSchema.optional(),
    framework: z.string().min(1).optional(),
    stylingSystem: z.string().min(1).optional(),
    availabilityStatus: z.array(ComponentAvailabilityStatusSchema).optional(),
    excludeIds: z.array(ComponentIdSchema).optional(),
    excludeCategories: z.array(ComponentCategoryIdSchema).optional(),
    excludeTags: z.array(z.string().min(1)).optional(),
    maxResults: z.number().int().min(1).max(200).optional(),
  })
  .strict();
export type ComponentQuery = z.infer<typeof ComponentQuerySchema>;

export const ComponentQueryMatchSchema = z
  .object({
    descriptor: ComponentDescriptorSchema,
    matchReasons: z.array(z.string().min(1)).min(1),
  })
  .strict();
export type ComponentQueryMatch = z.infer<typeof ComponentQueryMatchSchema>;

export const ComponentQueryResultSchema = z
  .object({
    totalMatched: z.number().int().nonnegative(),
    returnedCount: z.number().int().nonnegative(),
    matches: z.array(ComponentQueryMatchSchema),
    excludedCount: z.number().int().nonnegative(),
    queryWarnings: z.array(z.string().min(1)),
  })
  .strict();
export type ComponentQueryResult = z.infer<typeof ComponentQueryResultSchema>;

export const ComponentRegistrySnapshotSchema = z
  .object({
    $schema: z
      .literal('https://schemas.uiforge.dev/v1/component-registry.json')
      .default('https://schemas.uiforge.dev/v1/component-registry.json'),
    registryVersion: z.literal('1.0.0').default('1.0.0'),
    registryId: z.string().regex(/^REG-[A-F0-9]{12}$/),
    registryHash: z.string().regex(/^[a-f0-9]{64}$/),
    totalDescriptors: z.number().int().nonnegative(),
    categoriesCovered: z.array(ComponentCategoryIdSchema).length(16),
    categoryCounts: z.record(ComponentCategoryIdSchema, z.number().int().nonnegative()),
    crossCategoryCount: z.number().int().nonnegative(),
    approvedExternalReferenceCount: z.number().int().nonnegative(),
    blockedExternalCandidateCount: z.number().int().nonnegative(),
    limitations: z.array(z.string().min(1)).min(1),
  })
  .strict();
export type ComponentRegistrySnapshot = z.infer<typeof ComponentRegistrySnapshotSchema>;

// ============================================================================
// 46. INTELLIGENT COMPONENT METADATA & DISCOVERY SCHEMAS (Part B — Discovery)
//     (uiforge.contract.component-intelligence.v1)
// ============================================================================

export const DiscoveryStatusSchema = z.enum([
  'RESULTS_FOUND',
  'LIMITED_MATCHES',
  'NO_COMPATIBLE_COMPONENTS',
  'INSUFFICIENT_QUERY_CONTEXT',
  'CONFLICTING_CONSTRAINTS',
  'APPROVAL_REQUIRED',
]);
export type DiscoveryStatus = z.infer<typeof DiscoveryStatusSchema>;

export const DiscoveryProjectContextSchema = z
  .object({
    framework: z.string().min(1).max(60).optional(),
    frameworkVersion: z.string().min(1).max(40).optional(),
    stylingSystem: z.string().min(1).max(60).optional(),
    installedDependencies: z.array(z.string().min(1).max(120)).optional(),
    isBrownfield: z.boolean().optional(),
    preserveExistingIdentity: z.boolean().optional(),
    existingComponentNames: z.array(z.string().min(1).max(100)).optional(),
    designDirectionIds: z.array(VisualDirectionIdSchema).optional(),
    themeMode: z.enum(['LIGHT', 'DARK', 'DUAL']).optional(),
    motionProhibited: z.boolean().optional(),
  })
  .strict();
export type DiscoveryProjectContext = z.infer<typeof DiscoveryProjectContextSchema>;

export const DiscoveryResponsiveRequirementSchema = z.enum([
  'mobile',
  'desktop',
  'narrow-container',
  'touch-friendly',
  'reflow',
  'adaptive-navigation',
  'rtl',
  'localized-scroll-2d',
  'data-heavy',
  'large-screen',
]);
export type DiscoveryResponsiveRequirement = z.infer<typeof DiscoveryResponsiveRequirementSchema>;

export const DiscoveryQuerySchema = z
  .object({
    naturalLanguageQuery: z.string().min(1).max(400).optional(),
    ids: z.array(ComponentIdSchema).max(50).optional(),
    categories: z.array(ComponentCategoryIdSchema).max(16).optional(),
    categoryMatchMode: z.enum(['OR', 'AND']).default('OR'),
    includeSecondaryCategories: z.boolean().default(true),
    includeCompositionNeighbors: z.boolean().default(false),
    text: z.string().min(1).max(200).optional(),
    aliases: z.array(z.string().min(1).max(80)).max(20).optional(),
    tags: z.array(z.string().min(1).max(80)).max(20).optional(),
    requiredCapabilities: z.array(z.string().min(1).max(80)).max(20).optional(),
    preferredCapabilities: z.array(z.string().min(1).max(80)).max(20).optional(),
    visualDirectionIds: z.array(VisualDirectionIdSchema).max(4).optional(),
    visualStyles: z.array(ComponentVisualStyleTagSchema).max(10).optional(),
    requiredFramework: z.string().min(1).max(60).optional(),
    preferredFramework: z.string().min(1).max(60).optional(),
    excludeFrameworks: z.array(z.string().min(1).max(60)).max(10).optional(),
    serverClientRequirement: z.enum(['SERVER_SAFE', 'CLIENT_INTERACTIVE', 'ANY']).optional(),
    stylingSystem: z.string().min(1).max(60).optional(),
    requiredAccessibilityCapabilities: z.array(ComponentA11yCapabilityTagSchema).max(15).optional(),
    preferredAccessibilityCapabilities: z
      .array(ComponentA11yCapabilityTagSchema)
      .max(15)
      .optional(),
    strictAccessibilityVerification: z.boolean().default(false),
    zeroDependenciesOnly: z.boolean().default(false),
    preferMinimalDependencies: z.boolean().default(false),
    allowedDependencies: z.array(z.string().min(1).max(120)).max(40).optional(),
    prohibitedDependencies: z.array(z.string().min(1).max(120)).max(40).optional(),
    excludeApprovalRequired: z.boolean().default(false),
    requiredResponsive: z.array(DiscoveryResponsiveRequirementSchema).max(10).optional(),
    preferredResponsive: z.array(DiscoveryResponsiveRequirementSchema).max(10).optional(),
    noCarousels: z.boolean().default(false),
    noAnimationRequired: z.boolean().default(false),
    noDarkOnly: z.boolean().default(false),
    noUnverifiedSources: z.boolean().default(false),
    noExternalAssets: z.boolean().default(false),
    allowedLicenseStatuses: z.array(ComponentLicenseStatusSchema).max(5).optional(),
    availabilityStatus: z.array(ComponentAvailabilityStatusSchema).max(6).optional(),
    excludeIds: z.array(ComponentIdSchema).max(50).optional(),
    excludeCategories: z.array(ComponentCategoryIdSchema).max(16).optional(),
    excludeTags: z.array(z.string().min(1).max(80)).max(30).optional(),
    projectContext: DiscoveryProjectContextSchema.optional(),
    maxResults: z.number().int().min(1).max(120).default(25),
    includeExplanations: z.boolean().default(true),
    // Phase 10.6–10.7 optional registry-management & verification filters (additive v1)
    executableOnly: z.boolean().optional(),
    verifiedOnly: z.boolean().optional(),
    verifiedResponsiveOnly: z.boolean().optional(),
    verifiedAccessibilityOnly: z.boolean().optional(),
    screenshotAvailableOnly: z.boolean().optional(),
    approvedLicenseOnly: z.boolean().optional(),
    sourceRevision: z.string().min(1).max(80).optional(),
    updateAvailableOnly: z.boolean().optional(),
    staleVerificationOnly: z.boolean().optional(),
    existingProjectComponentOnly: z.boolean().optional(),
  })
  .strict();
export type DiscoveryQuery = z.infer<typeof DiscoveryQuerySchema>;

export const ParsedNaturalLanguageQuerySchema = z
  .object({
    rawQuery: z.string(),
    normalizedQuery: z.string(),
    detectedCategories: z.array(ComponentCategoryIdSchema),
    detectedFunctionalTerms: z.array(z.string().min(1)),
    detectedVisualDirections: z.array(VisualDirectionIdSchema),
    detectedVisualStyles: z.array(ComponentVisualStyleTagSchema),
    detectedFrameworks: z.array(z.string().min(1)),
    detectedStylingSystems: z.array(z.string().min(1)),
    detectedA11yCapabilities: z.array(ComponentA11yCapabilityTagSchema),
    detectedResponsive: z.array(DiscoveryResponsiveRequirementSchema),
    detectedExclusions: z.array(z.string().min(1)),
    negatedProhibitions: z.array(z.string().min(1)),
    ambiguities: z.array(z.string().min(1)),
    unparsedTerms: z.array(z.string().min(1)),
    limitations: z.string().min(1),
  })
  .strict();
export type ParsedNaturalLanguageQuery = z.infer<typeof ParsedNaturalLanguageQuerySchema>;

export const DiscoveryScoreBreakdownSchema = z
  .object({
    totalScore: z.number().min(0).max(1),
    activeDimensions: z.array(z.string().min(1)),
    dimensionScores: z.record(z.string().min(1), z.number().min(0).max(1)),
    exactIdentityTier: z.number().int().min(0).max(4),
  })
  .strict();
export type DiscoveryScoreBreakdown = z.infer<typeof DiscoveryScoreBreakdownSchema>;

export const DiscoveryResultExplanationSchema = z
  .object({
    matchedCapabilities: z.array(z.string()),
    matchedCategories: z.array(z.string()),
    matchedTerms: z.array(z.string()),
    matchedVisualDirections: z.array(z.string()),
    matchedVisualStyles: z.array(z.string()),
    frameworkCompatibility: z.string().min(1),
    dependencyStatus: ComponentAdoptionReadinessSchema,
    dependencyDetails: z.string().min(1),
    accessibilitySummary: z.string().min(1),
    responsiveSummary: z.string().min(1),
    sourceRestrictions: z.array(z.string()),
    missingEvidence: z.array(z.string()),
    warnings: z.array(z.string()),
    tradeOffs: z.array(z.string()),
    matchReasons: z.array(z.string().min(1)).min(1),
  })
  .strict();
export type DiscoveryResultExplanation = z.infer<typeof DiscoveryResultExplanationSchema>;

export const DiscoveryMatchSchema = z
  .object({
    descriptor: ComponentDescriptorSchema,
    rank: z.number().int().positive(),
    score: DiscoveryScoreBreakdownSchema,
    explanation: DiscoveryResultExplanationSchema,
  })
  .strict();
export type DiscoveryMatch = z.infer<typeof DiscoveryMatchSchema>;

export const DiscoveryConstraintDiagnosticSchema = z
  .object({
    constraint: z.string().min(1),
    eliminatedCount: z.number().int().nonnegative(),
    reason: z.string().min(1),
  })
  .strict();
export type DiscoveryConstraintDiagnostic = z.infer<typeof DiscoveryConstraintDiagnosticSchema>;

export const DiscoveryAlternativeSuggestionSchema = z
  .object({
    strategy: z.string().min(1),
    description: z.string().min(1),
    relaxesMandatoryConstraint: z.boolean(),
    requiresUserApproval: z.boolean(),
  })
  .strict();
export type DiscoveryAlternativeSuggestion = z.infer<typeof DiscoveryAlternativeSuggestionSchema>;

export const DiscoveryResultSchema = z
  .object({
    $schema: z
      .literal('https://schemas.uiforge.dev/v1/component-discovery-result.json')
      .default('https://schemas.uiforge.dev/v1/component-discovery-result.json'),
    discoveryVersion: z.literal('1.0.0').default('1.0.0'),
    status: DiscoveryStatusSchema,
    registryId: z.string().regex(/^REG-[A-F0-9]{12}$/),
    registryHash: z.string().regex(/^[a-f0-9]{64}$/),
    totalCandidatesEvaluated: z.number().int().nonnegative(),
    totalMatched: z.number().int().nonnegative(),
    returnedCount: z.number().int().nonnegative(),
    excludedCount: z.number().int().nonnegative(),
    matches: z.array(DiscoveryMatchSchema),
    eliminatedByConstraint: z.array(DiscoveryConstraintDiagnosticSchema),
    conflicts: z.array(z.string().min(1)),
    missingInformation: z.array(z.string().min(1)),
    alternativeSuggestions: z.array(DiscoveryAlternativeSuggestionSchema),
    queryWarnings: z.array(z.string().min(1)),
    parsedNaturalLanguage: ParsedNaturalLanguageQuerySchema.optional(),
    determinismNote: z.string().min(1),
  })
  .strict();
export type DiscoveryResult = z.infer<typeof DiscoveryResultSchema>;

export const MetadataCoverageReportSchema = z
  .object({
    $schema: z
      .literal('https://schemas.uiforge.dev/v1/component-metadata-coverage.json')
      .default('https://schemas.uiforge.dev/v1/component-metadata-coverage.json'),
    totalComponents: z.number().int().nonnegative(),
    structuralDimensionCoverage: z.record(z.string().min(1), z.number().int().nonnegative()),
    fullyStructurallyCompleteCount: z.number().int().nonnegative(),
    verifiedSourceCount: z.number().int().nonnegative(),
    verifiedLicenseCount: z.number().int().nonnegative(),
    externalRefsVerifiedCount: z.number().int().nonnegative(),
    externalRefsUnverifiedVersionCount: z.number().int().nonnegative(),
    frameworkAgnosticPatternCount: z.number().int().nonnegative(),
    verifiedImplementationFrameworkCount: z.number().int().nonnegative(),
    propsProposedCount: z.number().int().nonnegative(),
    propsVerifiedExecutableCount: z.number().int().nonnegative(),
    variantsStructuredCount: z.number().int().nonnegative(),
    actualScreenshotCount: z.number().int().nonnegative(),
    illustrativePreviewCount: z.number().int().nonnegative(),
    unavailableScreenshotCount: z.number().int().nonnegative(),
    executableExampleCount: z.number().int().nonnegative(),
    frameworkNeutralExampleCount: z.number().int().nonnegative(),
    runtimeA11yVerifiedCount: z.number().int().nonnegative(),
    unknownValuesSummary: z.record(z.string().min(1), z.number().int().nonnegative()),
  })
  .strict();
export type MetadataCoverageReport = z.infer<typeof MetadataCoverageReportSchema>;

// ============================================================================
// 47. INTELLIGENT COMPONENT RANKING SCHEMAS
//     (uiforge.contract.component-ranking.v1)
// ============================================================================

export const RankingCriterionKeySchema = z.enum([
  'functionalSuitability',
  'designCompatibility',
  'technicalCompatibility',
  'accessibility',
  'responsiveness',
  'customization',
  'dependencyCost',
  'maintenanceStatus',
]);
export type RankingCriterionKey = z.infer<typeof RankingCriterionKeySchema>;

export const RankingWeightsSchema = z
  .object({
    functionalSuitability: z.number().finite().min(0).max(1),
    designCompatibility: z.number().finite().min(0).max(1),
    technicalCompatibility: z.number().finite().min(0).max(1),
    accessibility: z.number().finite().min(0).max(1),
    responsiveness: z.number().finite().min(0).max(1),
    customization: z.number().finite().min(0).max(1),
    dependencyCost: z.number().finite().min(0).max(1),
    maintenanceStatus: z.number().finite().min(0).max(1),
  })
  .strict();
export type RankingWeights = z.infer<typeof RankingWeightsSchema>;

export const RankingWeightProfileIdSchema = z.enum([
  'DEFAULT',
  'OPERATIONAL_DATA_HEAVY',
  'EDITORIAL_MARKETING',
  'MOBILE_FIRST_CONSUMER',
  'STRICT_ACCESSIBILITY',
  'ZERO_DEPENDENCY_BROWNFIELD',
  'CUSTOM_OVERRIDE',
]);
export type RankingWeightProfileId = z.infer<typeof RankingWeightProfileIdSchema>;

export const RankingVerificationStatusSchema = z.enum([
  'STATIC_METADATA',
  'PROJECT_VERIFIED',
  'CATALOGUE_VERIFIED',
  'UNVERIFIED',
  'UNKNOWN',
]);
export type RankingVerificationStatus = z.infer<typeof RankingVerificationStatusSchema>;

export const RankingStandardClassSchema = z.enum([
  'WCAG_NORMATIVE',
  'APG_GUIDANCE',
  'INTERNAL_POLICY',
  'CONTEXTUAL_HEURISTIC',
  'AESTHETIC_PREFERENCE',
]);
export type RankingStandardClass = z.infer<typeof RankingStandardClassSchema>;

export const RankingCriterionApplicabilitySchema = z.enum([
  'APPLICABLE',
  'PARTIAL',
  'NOT_APPLICABLE',
]);
export type RankingCriterionApplicability = z.infer<typeof RankingCriterionApplicabilitySchema>;

export const RankingCriterionEvaluationSchema = z
  .object({
    criterion: RankingCriterionKeySchema,
    applicability: RankingCriterionApplicabilitySchema,
    score: z.number().finite().min(0).max(10),
    effectiveWeight: z.number().finite().min(0).max(1),
    weightedContribution: z.number().finite().min(0).max(10),
    confidence: RequirementConfidenceSchema,
    verificationStatus: RankingVerificationStatusSchema,
    isHeuristic: z.literal(true),
    evidence: z.array(z.string().min(1)),
    positiveFactors: z.array(z.string().min(1)),
    negativeFactors: z.array(z.string().min(1)),
    missingEvidence: z.array(z.string().min(1)),
    relevantConstraints: z.array(z.string().min(1)),
    rationale: z.string().min(10),
  })
  .strict();
export type RankingCriterionEvaluation = z.infer<typeof RankingCriterionEvaluationSchema>;

export const RankingHardGateCheckSchema = z
  .object({
    gateId: z.string().regex(/^(?:RG|CG)-[A-Z0-9-]+$/),
    description: z.string().min(1),
    passed: z.boolean(),
    nonCompensable: z.literal(true),
    verificationStatus: z.enum(['VERIFIED', 'VIOLATED', 'UNVERIFIED']),
    evidence: z.string().min(1),
  })
  .strict();
export type RankingHardGateCheck = z.infer<typeof RankingHardGateCheckSchema>;

export const RankingOutcomeStatusSchema = z.enum([
  'RANKED',
  'RANKED_WITH_CONDITIONS',
  'NO_VIABLE_CANDIDATES',
  'TIE_REQUIRES_APPROVAL',
  'INSUFFICIENT_CONTEXT',
  'BLOCKED_PROVENANCE',
]);
export type RankingOutcomeStatus = z.infer<typeof RankingOutcomeStatusSchema>;

export const ComponentUpstreamProvenanceSchema = z
  .object({
    specificationRevision: z.number().int().positive().optional(),
    specificationHash: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
    ddrDecisionId: z
      .string()
      .regex(/^DDR-[A-F0-9]{12}$/)
      .optional(),
    ddrDecisionHash: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
    ddrOutcome: SelectionOutcomeStatusSchema.optional(),
    ddrUnverifiedMandatoryRules: z.array(z.string().min(1)).optional(),
    projectAnalysisHash: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
    tokenArchitectureHash: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
    typographyHash: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
    colorHash: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
    layoutHash: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
    motionHash: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
    exportIntegrityHash: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
    consistencyReportHash: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
    registryHash: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
    isStale: z.boolean().optional(),
    sourceMode: z.enum(['GREENFIELD', 'BROWNFIELD']).optional(),
  })
  .strict();
export type ComponentUpstreamProvenance = z.infer<typeof ComponentUpstreamProvenanceSchema>;

export const ComponentExpectedProvenanceSchema = z
  .object({
    specificationRevision: z.number().int().positive().optional(),
    specificationHash: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
    ddrDecisionHash: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
    tokenArchitectureHash: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
    typographyHash: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
    colorHash: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
    layoutHash: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
    motionHash: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
    registryHash: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
    declaredDirectionIds: z.array(VisualDirectionIdSchema).optional(),
    declaredThemeMode: z.enum(['LIGHT', 'DARK', 'DUAL']).optional(),
    declaredMotionProhibited: z.boolean().optional(),
    declaredFramework: z.string().min(1).max(60).optional(),
    declaredExclusions: z.array(z.string().min(1)).optional(),
    declaredDataHeavy: z.boolean().optional(),
  })
  .strict();
export type ComponentExpectedProvenance = z.infer<typeof ComponentExpectedProvenanceSchema>;

export const RankingDesignSystemContextSchema = z
  .object({
    availableTokenPaths: z.array(z.string().min(1)).optional(),
    directionIds: z.array(VisualDirectionIdSchema).optional(),
    preferredVisualStyles: z.array(ComponentVisualStyleTagSchema).optional(),
    targetDensity: z.enum(['AIRY', 'BALANCED', 'COMPACT', 'DENSE']).optional(),
    themeMode: z.enum(['LIGHT', 'DARK', 'DUAL']).optional(),
    motionProhibited: z.boolean().optional(),
    reducedMotionRequired: z.boolean().optional(),
    maxMeasureCh: z.number().positive().max(120).optional(),
    gridColumns: z.number().int().min(1).max(24).optional(),
    breakpointsPx: z.array(z.number().int().positive().max(4096)).optional(),
    spacingScaleSteps: z.number().int().min(2).max(32).optional(),
    allowC38SeedTokens: z.boolean().default(true),
    knownConsistencyViolations: z.array(z.string().min(1)).optional(),
  })
  .strict();
export type RankingDesignSystemContext = z.infer<typeof RankingDesignSystemContextSchema>;

export const RankingProjectContextSchema = z
  .object({
    framework: z.string().min(1).max(60).optional(),
    frameworkVersion: z.string().min(1).max(40).optional(),
    stylingSystem: z.string().min(1).max(60).optional(),
    installedDependencies: z.array(z.string().min(1).max(120)).optional(),
    installedDepVersions: z.record(z.string().min(1), z.string().min(1)).optional(),
    existingComponentIds: z.array(z.string().min(1).max(100)).optional(),
    existingComponentNames: z.array(z.string().min(1).max(100)).optional(),
    isBrownfield: z.boolean().optional(),
    preserveExistingIdentity: z.boolean().optional(),
    serverClientRequirement: z.enum(['SERVER_SAFE', 'CLIENT_INTERACTIVE', 'ANY']).optional(),
    projectOwnedComponentIds: z.array(z.string().min(1).max(100)).optional(),
    deprecationNotes: z.record(z.string().min(1), z.string().min(1)).optional(),
    verifiedUpstreamVersions: z.record(z.string().min(1), z.string().min(1)).optional(),
    maintenanceEvidenceAgeDays: z.record(z.string().min(1), z.number().int().min(0)).optional(),
  })
  .strict();
export type RankingProjectContext = z.infer<typeof RankingProjectContextSchema>;

export const SlotPageRegionSchema = z.enum([
  'header',
  'sidebar',
  'hero',
  'main',
  'aside',
  'footer',
  'overlay-layer',
  'inline',
]);
export type SlotPageRegion = z.infer<typeof SlotPageRegionSchema>;

export const SlotOrientationSchema = z.enum(['HORIZONTAL', 'VERTICAL', 'ANY']);
export type SlotOrientation = z.infer<typeof SlotOrientationSchema>;

export const SlotPlacementCompatibilityClassSchema = z.enum([
  'DIRECTLY_COMPATIBLE',
  'SUPPORTED_ADAPTATION',
  'CONDITIONAL_ADAPTATION',
  'UNKNOWN_COMPATIBILITY',
  'INCOMPATIBLE',
]);
export type SlotPlacementCompatibilityClass = z.infer<typeof SlotPlacementCompatibilityClassSchema>;

export const RankingSlotRequestSchema = z
  .object({
    slotId: z.string().regex(/^[a-z0-9][a-z0-9_-]{0,63}$/),
    slotRole: z.string().min(2).max(120),
    pageRegion: SlotPageRegionSchema.optional(),
    orientation: SlotOrientationSchema.optional(),
    preferredRegions: z.array(SlotPageRegionSchema).optional(),
    prohibitedRegions: z.array(SlotPageRegionSchema).optional(),
    containerWidthPx: z.number().int().positive().max(10000).optional(),
    isReadOnlySimpleSlot: z.boolean().optional(),
    allowAdaptedPlacement: z.boolean().optional(),
    required: z.boolean().default(true),
    expectedCategory: ComponentCategoryIdSchema.optional(),
    requiredCapabilities: z.array(z.string().min(1).max(80)).optional(),
    preferredCapabilities: z.array(z.string().min(1).max(80)).optional(),
    requiredAccessibilityCapabilities: z.array(ComponentA11yCapabilityTagSchema).optional(),
    preferredAccessibilityCapabilities: z.array(ComponentA11yCapabilityTagSchema).optional(),
    strictAccessibilityVerification: z.boolean().default(false),
    requiredResponsive: z.array(DiscoveryResponsiveRequirementSchema).optional(),
    preferredResponsive: z.array(DiscoveryResponsiveRequirementSchema).optional(),
    customizationPriority: z.enum(['LOW', 'MEDIUM', 'HIGH']).default('MEDIUM'),
    requireThemingFlexibility: z.boolean().default(false),
    requireVariantFlexibility: z.boolean().default(false),
    zeroDependenciesOnly: z.boolean().default(false),
    allowApprovalRequiredDeps: z.boolean().default(true),
    allowRestrictedLicenses: z.boolean().default(false),
    allowUnknownMaintenance: z.boolean().default(true),
    prohibitedDependencies: z.array(z.string().min(1).max(120)).optional(),
    excludeIds: z.array(ComponentIdSchema).optional(),
    excludeCategories: z.array(ComponentCategoryIdSchema).optional(),
    excludeFrameworks: z.array(z.string().min(1).max(60)).optional(),
    noCarousels: z.boolean().default(false),
    noAnimationRequired: z.boolean().default(false),
    noDarkOnly: z.boolean().default(false),
    isDestructiveContext: z.boolean().default(false),
    isDataHeavy: z.boolean().default(false),
    hasConfirmedContentVolume: z.boolean().optional(),
    expectedItemCount: z.number().int().min(1).max(1000).optional(),
    visualDirectionIds: z.array(VisualDirectionIdSchema).optional(),
    visualStyles: z.array(ComponentVisualStyleTagSchema).optional(),
    weightProfile: RankingWeightProfileIdSchema.default('DEFAULT'),
    weightOverrides: z.record(z.string(), z.unknown()).optional(),
    weightJustification: z.string().min(5).max(300).optional(),
    tieThreshold: z.number().finite().min(0).max(2).default(0.15),
    perturbationDelta: z.number().finite().positive().max(0.25).default(0.05),
    maxRanked: z.number().int().min(1).max(120).optional(),
    lockedComponentId: ComponentIdSchema.optional(),
    discoveryResult: DiscoveryResultSchema,
    designSystemContext: RankingDesignSystemContextSchema.optional(),
    projectContext: RankingProjectContextSchema.optional(),
    upstreamProvenance: ComponentUpstreamProvenanceSchema.optional(),
    expectedProvenance: ComponentExpectedProvenanceSchema.optional(),
    // Phase 10.6–10.7 optional executable-verification eligibility gate (additive v1)
    requireVerifiedImplementation: z.boolean().optional(),
    implementationEligibilityById: z
      .record(
        z.string().min(1),
        z
          .object({
            eligible: z.boolean(),
            lifecycleState: z.string().min(1),
            implementationId: z.string().min(1).optional(),
            sourceRevision: z.string().min(1).optional(),
            verificationId: z.string().min(1).optional(),
            reason: z.string().min(1),
            attributionRefs: z.array(z.string().min(1)).optional(),
          })
          .strict(),
      )
      .optional(),
  })
  .strict();
export type RankingSlotRequest = z.infer<typeof RankingSlotRequestSchema>;

export const RankedComponentCandidateSchema = z
  .object({
    componentId: ComponentIdSchema,
    name: z.string().min(1),
    primaryCategory: ComponentCategoryIdSchema,
    availabilityStatus: ComponentAvailabilityStatusSchema,
    eligible: z.boolean(),
    rank: z.number().int().positive().optional(),
    totalWeightedScore: z.number().finite().min(0).max(10),
    discoveryRelevanceScore: z.number().finite().min(0).max(1).optional(),
    discoveryRank: z.number().int().positive().optional(),
    rankDeltaFromDiscovery: z.number().int().optional(),
    overallConfidence: RequirementConfidenceSchema,
    hardGates: z.array(RankingHardGateCheckSchema).min(5),
    failedGates: z.array(z.string().min(1)),
    criterionEvaluations: z.array(RankingCriterionEvaluationSchema).length(8),
    conditions: z.array(z.string().min(1)),
    missingEvidence: z.array(z.string().min(1)),
    tradeOffs: z.array(z.string().min(1)),
    selectionSummary: z.string().min(10),
  })
  .strict();
export type RankedComponentCandidate = z.infer<typeof RankedComponentCandidateSchema>;

export const RankingSensitivityAnalysisSchema = z
  .object({
    perturbationDelta: z.number().finite().positive(),
    stableTopCandidate: z.boolean(),
    flipTriggers: z.array(
      z
        .object({
          criterion: RankingCriterionKeySchema,
          direction: z.enum(['UP', 'DOWN']),
          newTopComponentId: ComponentIdSchema,
        })
        .strict(),
    ),
    notes: z.array(z.string().min(1)),
  })
  .strict();
export type RankingSensitivityAnalysis = z.infer<typeof RankingSensitivityAnalysisSchema>;

export const RankingTieAnalysisSchema = z
  .object({
    isTie: z.boolean(),
    tieThreshold: z.number().finite().min(0).max(2),
    tiedComponentIds: z.array(ComponentIdSchema),
    resolution: z.string().min(1),
  })
  .strict();
export type RankingTieAnalysis = z.infer<typeof RankingTieAnalysisSchema>;

export const RawRankingWeightsSchema = z
  .object({
    functionalSuitability: z.number().finite().min(0),
    designCompatibility: z.number().finite().min(0),
    technicalCompatibility: z.number().finite().min(0),
    accessibility: z.number().finite().min(0),
    responsiveness: z.number().finite().min(0),
    customization: z.number().finite().min(0),
    dependencyCost: z.number().finite().min(0),
    maintenanceStatus: z.number().finite().min(0),
  })
  .strict();
export type RawRankingWeights = z.infer<typeof RawRankingWeightsSchema>;

export const ComponentRankingResultSchema = z
  .object({
    $schema: z
      .literal('https://schemas.uiforge.dev/v1/component-ranking.json')
      .default('https://schemas.uiforge.dev/v1/component-ranking.json'),
    rankingVersion: z.literal('1.0.0').default('1.0.0'),
    rankingId: z.string().regex(/^RNK-[A-F0-9]{12}$/),
    rankingHash: z.string().regex(/^[a-f0-9]{64}$/),
    slotId: z.string().min(1),
    slotRole: z.string().min(1),
    pageRegion: z
      .enum(['header', 'sidebar', 'hero', 'main', 'aside', 'footer', 'overlay-layer', 'inline'])
      .optional(),
    required: z.boolean(),
    outcome: RankingOutcomeStatusSchema,
    registryId: z.string().regex(/^REG-[A-F0-9]{12}$/),
    registryHash: z.string().regex(/^[a-f0-9]{64}$/),
    selectedTopComponentId: ComponentIdSchema.optional(),
    weightProfile: RankingWeightProfileIdSchema,
    requestedWeights: RawRankingWeightsSchema.optional(),
    effectiveWeights: RankingWeightsSchema,
    weightJustifications: z.record(RankingCriterionKeySchema, z.string().min(5)),
    rankedCandidates: z.array(RankedComponentCandidateSchema),
    eliminatedCandidates: z.array(RankedComponentCandidateSchema),
    tieAnalysis: RankingTieAnalysisSchema,
    sensitivityAnalysis: RankingSensitivityAnalysisSchema,
    provenanceChecks: z.array(RankingHardGateCheckSchema),
    warnings: z.array(z.string().min(1)),
    abstentionReason: z.string().min(1).optional(),
    heuristicDisclaimer: z.string().min(20),
    determinismNote: z.string().min(1),
  })
  .strict();
export type ComponentRankingResult = z.infer<typeof ComponentRankingResultSchema>;

export const MultiSlotRankingResultSchema = z
  .object({
    $schema: z
      .literal('https://schemas.uiforge.dev/v1/component-multi-slot-ranking.json')
      .default('https://schemas.uiforge.dev/v1/component-multi-slot-ranking.json'),
    rankingSetVersion: z.literal('1.0.0').default('1.0.0'),
    rankingSetHash: z.string().regex(/^[a-f0-9]{64}$/),
    registryId: z.string().regex(/^REG-[A-F0-9]{12}$/),
    registryHash: z.string().regex(/^[a-f0-9]{64}$/),
    slotRankings: z.array(ComponentRankingResultSchema).min(1),
    blockedSlots: z.array(z.string().min(1)),
    noViableSlots: z.array(z.string().min(1)),
    tiedSlots: z.array(z.string().min(1)),
    warnings: z.array(z.string().min(1)),
  })
  .strict();
export type MultiSlotRankingResult = z.infer<typeof MultiSlotRankingResultSchema>;

// ============================================================================
// 48. INTELLIGENT COMPONENT COMPOSITION & DECISION RECORD SCHEMAS
//     (uiforge.contract.component-composition.v1)
// ============================================================================

export const CompositionDimensionKeySchema = z.enum([
  'sharedVisualLanguage',
  'layoutBalance',
  'typography',
  'spacing',
  'density',
  'dataVisualizationConsistency',
]);
export type CompositionDimensionKey = z.infer<typeof CompositionDimensionKeySchema>;

export const CompositionDiagnosticEnforcementClassSchema = z.enum([
  'MANDATORY_CONFLICT',
  'CONDITIONAL_EVIDENCE',
  'ADVISORY_WARNING',
]);
export type CompositionDiagnosticEnforcementClass = z.infer<
  typeof CompositionDiagnosticEnforcementClassSchema
>;

export const CompositionReadinessImpactSchema = z.enum([
  'BLOCKS_COMPOSITION',
  'REQUIRES_CONDITION_OR_APPROVAL',
  'ADVISORY_ONLY',
]);
export type CompositionReadinessImpact = z.infer<typeof CompositionReadinessImpactSchema>;

export const CompositionDimensionDiagnosticSchema = z
  .object({
    code: z.string().min(1),
    severity: z.enum(['INFO', 'WARNING', 'ERROR']),
    standardClass: RankingStandardClassSchema,
    message: z.string().min(5),
    affectedSlotIds: z.array(z.string().min(1)),
    antiPatternRef: z.string().min(1).optional(),
    enforcementClass: CompositionDiagnosticEnforcementClassSchema.optional(),
    verificationStatus: RankingVerificationStatusSchema.optional(),
    affectedComponentIds: z.array(ComponentIdSchema).optional(),
    affectedSeries: z.array(z.string().min(1)).optional(),
    requirementRefs: z.array(z.string().min(1)).optional(),
    evidenceRefs: z.array(z.string().min(1)).optional(),
    suggestedCorrection: z.string().min(5).optional(),
    readinessImpact: CompositionReadinessImpactSchema.optional(),
  })
  .strict();
export type CompositionDimensionDiagnostic = z.infer<typeof CompositionDimensionDiagnosticSchema>;

export const CompositionDimensionEvaluationSchema = z
  .object({
    dimension: CompositionDimensionKeySchema,
    applicability: RankingCriterionApplicabilitySchema,
    score: z.number().finite().min(0).max(10),
    confidence: RequirementConfidenceSchema,
    verificationStatus: RankingVerificationStatusSchema,
    isHeuristic: z.literal(true),
    evidence: z.array(z.string().min(1)),
    positiveFactors: z.array(z.string().min(1)),
    negativeFactors: z.array(z.string().min(1)),
    diagnostics: z.array(CompositionDimensionDiagnosticSchema),
    rationale: z.string().min(10),
  })
  .strict();
export type CompositionDimensionEvaluation = z.infer<typeof CompositionDimensionEvaluationSchema>;

export const AntiTemplateRuleIdSchema = z.enum([
  'unnecessary-hero',
  'repeated-generic-dashboard-shell',
  'excessive-card-fragmentation',
  'unjustified-bento-grid',
  'competing-primary-actions',
  'repetitive-section-sequencing',
  'unnecessary-overlays',
  'redundant-visualizations',
  'decorative-statistics-without-data',
  'irrelevant-marketing-components',
  'overcomplicated-simple-page',
  'arbitrary-variation-without-justification',
]);
export type AntiTemplateRuleId = z.infer<typeof AntiTemplateRuleIdSchema>;

export const AntiTemplateFindingSchema = z
  .object({
    ruleId: AntiTemplateRuleIdSchema,
    severity: z.enum(['INFO', 'WARNING', 'ERROR']),
    standardClass: RankingStandardClassSchema,
    message: z.string().min(5),
    affectedSlotIds: z.array(z.string().min(1)),
    affectedComponentIds: z.array(ComponentIdSchema),
    evidence: z.array(z.string().min(1)),
    remediation: z.string().min(5),
  })
  .strict();
export type AntiTemplateFinding = z.infer<typeof AntiTemplateFindingSchema>;

export const VisualizationSlotSpecSchema = z
  .object({
    slotId: z.string().min(1),
    dataShape: z.enum([
      'time-series',
      'category-comparison',
      'part-to-whole',
      'correlation',
      'distribution',
      'single-kpi',
      'tabular-record-set',
    ]),
    semanticColorRole: z.string().min(1).max(60).optional(),
    categoricalPaletteId: z.string().min(1).max(60).optional(),
    numericPrecision: z.number().int().min(0).max(6).optional(),
    currencyCode: z.string().min(3).max(3).optional(),
    unit: z.string().min(1).max(24).optional(),
    dateFormat: z.string().min(1).max(40).optional(),
    timezone: z.string().min(1).max(60).optional(),
    hasLegend: z.boolean().optional(),
    hasDirectLabels: z.boolean().optional(),
    hasAxisLabels: z.boolean().optional(),
    hasAccessibleAlternative: z.boolean().optional(),
    accessibleAlternativeRequired: z.boolean().optional(),
    explicitTimezoneLabel: z.boolean().optional(),
    unitConversionVerified: z.boolean().optional(),
    separateCurrencyContext: z.boolean().optional(),
    isDistinctMetricGroup: z.boolean().optional(),
    isMandatoryTask: z.boolean().optional(),
    metricKey: z.string().min(1).max(80).optional(),
    vizLibrary: z.string().min(1).max(80).optional(),
  })
  .strict();
export type VisualizationSlotSpec = z.infer<typeof VisualizationSlotSpecSchema>;

export const CompositionPageSlotSpecSchema = z
  .object({
    slotId: z.string().regex(/^[a-z0-9][a-z0-9_-]{0,63}$/),
    slotRole: z.string().min(2).max(120),
    pageRegion: SlotPageRegionSchema,
    orientation: SlotOrientationSchema.optional(),
    preferredRegions: z.array(SlotPageRegionSchema).optional(),
    prohibitedRegions: z.array(SlotPageRegionSchema).optional(),
    containerWidthPx: z.number().int().positive().max(10000).optional(),
    isReadOnlySimpleSlot: z.boolean().optional(),
    allowAdaptedPlacement: z.boolean().optional(),
    required: z.boolean().default(true),
    landmarkLabel: z.string().min(1).max(80).optional(),
    headingLevel: z.number().int().min(1).max(6).optional(),
    columnSpan: z.number().int().min(1).max(24).optional(),
    actionEmphasis: z.enum(['PRIMARY', 'SECONDARY', 'TERTIARY', 'NONE']).optional(),
    isModalConcurrent: z.boolean().default(false),
    isNestedDialogManaged: z.boolean().default(false),
    hasConfirmedData: z.boolean().optional(),
    confirmedItemCount: z.number().int().min(1).max(1000).optional(),
    isBentoRequested: z.boolean().default(false),
    isHeroRequired: z.boolean().default(false),
    isMarketingSlot: z.boolean().default(false),
    requirementIds: z.array(z.string().min(1)).default([]),
    lockedComponentId: ComponentIdSchema.optional(),
    visualizationSpec: VisualizationSlotSpecSchema.optional(),
    ranking: ComponentRankingResultSchema,
  })
  .strict();
export type CompositionPageSlotSpec = z.infer<typeof CompositionPageSlotSpecSchema>;

export const CrossPageConventionProfileSchema = z
  .object({
    pageId: z.string().min(1),
    shellPattern: z.string().min(1).optional(),
    primaryNavComponentId: ComponentIdSchema.optional(),
    buttonComponentId: ComponentIdSchema.optional(),
    formControlComponentId: ComponentIdSchema.optional(),
    directionIds: z.array(VisualDirectionIdSchema).optional(),
    themeMode: z.enum(['LIGHT', 'DARK', 'DUAL']).optional(),
    targetDensity: z.enum(['AIRY', 'BALANCED', 'COMPACT', 'DENSE']).optional(),
    currencyCode: z.string().min(3).max(3).optional(),
    dateFormat: z.string().min(1).max(40).optional(),
    spacingTier: z.enum(['TIGHT', 'STANDARD', 'GENEROUS']).optional(),
    sectionOrder: z.array(z.string().min(1)).optional(),
    primaryTypographyScale: z.string().min(1).optional(),
  })
  .strict();
export type CrossPageConventionProfile = z.infer<typeof CrossPageConventionProfileSchema>;

export const PageCompositionRequestSchema = z
  .object({
    pageId: z.string().regex(/^[a-z0-9][a-z0-9_-]{0,63}$/),
    pageTitle: z.string().min(2).max(120),
    pageArchetype: z
      .enum([
        'LANDING',
        'DASHBOARD',
        'OPERATIONAL_CONSOLE',
        'AUTHENTICATION',
        'ECOMMERCE',
        'DOCUMENTATION',
        'SETTINGS',
        'SIMPLE_UTILITY',
        'GENERAL',
      ])
      .default('GENERAL'),
    workflowSummary: z.string().min(5).max(300).optional(),
    slots: z.array(CompositionPageSlotSpecSchema).min(1),
    requiredRequirementIds: z.array(z.string().min(1)).default([]),
    designSystemContext: RankingDesignSystemContextSchema.optional(),
    projectContext: RankingProjectContextSchema.optional(),
    upstreamProvenance: ComponentUpstreamProvenanceSchema.optional(),
    expectedProvenance: ComponentExpectedProvenanceSchema.optional(),
    priorPages: z.array(CrossPageConventionProfileSchema).optional(),
    maxDependencyCount: z.number().int().min(0).max(50).optional(),
    allowApprovalRequiredDeps: z.boolean().default(true),
    allowRestrictedLicenses: z.boolean().default(false),
    allowMultiplePrimaryActions: z.boolean().default(false),
    requireVerifiedImplementations: z.boolean().optional(),
    implementationEligibilityById: z
      .record(
        z.string().min(1),
        z
          .object({
            eligible: z.boolean(),
            lifecycleState: z.string().min(1),
            implementationId: z.string().min(1).optional(),
            sourceRevision: z.string().min(1).optional(),
            verificationId: z.string().min(1).optional(),
            reason: z.string().min(1),
            attributionRefs: z.array(z.string().min(1)).optional(),
          })
          .strict(),
      )
      .optional(),
    excludeIds: z.array(ComponentIdSchema).optional(),
    noCarousels: z.boolean().default(false),
    noAnimationRequired: z.boolean().default(false),
    noDarkOnly: z.boolean().default(false),
    searchOptions: z
      .object({
        exactThreshold: z.number().int().min(1).max(5000).default(512),
        initialBeamPerSlot: z.number().int().min(1).max(20).default(5),
        maxBeamWidth: z.number().int().min(1).max(200).default(64),
        maxSearchStates: z.number().int().min(1).max(20000).default(4096),
      })
      .strict()
      .optional(),
  })
  .strict();
export type PageCompositionRequest = z.infer<typeof PageCompositionRequestSchema>;

export const CompositionDependencyLedgerEntrySchema = z
  .object({
    packageName: z.string().min(1),
    kind: z.enum(['REQUIRED', 'OPTIONAL', 'PEER']),
    localAvailability: z.enum(['INSTALLED', 'NOT_INSTALLED', 'UNKNOWN']),
    approvalRequired: z.boolean(),
    candidateId: z.string().optional(),
    spdxId: z.string().optional(),
    usedByComponentIds: z.array(ComponentIdSchema).min(1),
    versionConflicts: z.array(z.string().min(1)),
  })
  .strict();
export type CompositionDependencyLedgerEntry = z.infer<
  typeof CompositionDependencyLedgerEntrySchema
>;

export const ComposedSlotAssignmentSchema = z
  .object({
    slotId: z.string().min(1),
    slotRole: z.string().min(1),
    pageRegion: z.enum([
      'header',
      'sidebar',
      'hero',
      'main',
      'aside',
      'footer',
      'overlay-layer',
      'inline',
    ]),
    componentId: ComponentIdSchema,
    componentName: z.string().min(1),
    locked: z.boolean(),
    rankingScore: z.number().finite().min(0).max(10),
    rankingRank: z.number().int().positive().optional(),
    requiredChildIds: z.array(ComponentIdSchema),
    tokenRoles: z.array(z.string().min(1)),
    requirementIds: z.array(z.string().min(1)),
  })
  .strict();
export type ComposedSlotAssignment = z.infer<typeof ComposedSlotAssignmentSchema>;

export const CompositionSearchReportSchema = z
  .object({
    strategy: z.enum(['EXACT_EXHAUSTIVE', 'ADAPTIVE_BEAM']),
    exactnessClaim: z.enum([
      'PROVEN_OPTIMAL',
      'BOUNDED_NOT_PROVEN_OPTIMAL',
      'INCOMPLETE_DUE_TO_BUDGET',
    ]),
    budgetExhausted: z.boolean(),
    statesExplored: z.number().int().nonnegative(),
    statesPruned: z.number().int().nonnegative(),
    cartesianSpaceEstimate: z.number().finite().nonnegative(),
    truncatedSlots: z.array(z.string().min(1)),
    expansionPasses: z.number().int().positive(),
    optimalityGap: z.number().finite().min(0).nullable(),
    greedyComparison: z
      .object({
        feasible: z.boolean(),
        totalScore: z.number().finite().min(0).max(10).nullable(),
        scoreDelta: z.number().finite().nullable(),
        differedSlots: z.array(z.string().min(1)),
      })
      .strict(),
    notes: z.array(z.string().min(1)),
  })
  .strict();
export type CompositionSearchReport = z.infer<typeof CompositionSearchReportSchema>;

export const CompositionOutcomeStatusSchema = z.enum([
  'COMPOSED',
  'COMPOSED_WITH_CONDITIONS',
  'NO_VIABLE_COMPOSITION',
  'SEARCH_BUDGET_EXHAUSTED',
  'INCOMPLETE_SLOTS',
  'BLOCKED_PROVENANCE',
  'TIE_REQUIRES_APPROVAL',
]);
export type CompositionOutcomeStatus = z.infer<typeof CompositionOutcomeStatusSchema>;

export const CompositionRejectedAlternativeSchema = z
  .object({
    identifier: z.string().min(1),
    description: z.string().min(5),
    disposition: z.enum([
      'HARD_INVARIANT_FAILURE',
      'LOWER_GLOBAL_SCORE',
      'TIE_ALTERNATIVE',
      'TRUNCATED_NOT_EVALUATED',
    ]),
    totalScore: z.number().finite().min(0).max(10).optional(),
    scoreDeltaFromSelected: z.number().finite().optional(),
    assignmentSummary: z.array(z.string().min(1)),
    rationale: z.string().min(10),
  })
  .strict();
export type CompositionRejectedAlternative = z.infer<typeof CompositionRejectedAlternativeSchema>;

export const CompositionDecisionRecordSchema = z
  .object({
    $schema: z
      .literal('https://schemas.uiforge.dev/v1/component-composition-decision.json')
      .default('https://schemas.uiforge.dev/v1/component-composition-decision.json'),
    recordVersion: z.literal('1.0.0').default('1.0.0'),
    compositionId: z.string().regex(/^CMPG-[A-F0-9]{12}$/),
    decisionId: z.string().regex(/^CDR-[A-F0-9]{12}$/),
    decisionHash: z.string().regex(/^[a-f0-9]{64}$/),
    pageId: z.string().min(1),
    pageTitle: z.string().min(1),
    pageArchetype: z.string().min(1),
    outcome: CompositionOutcomeStatusSchema,
    provenance: z
      .object({
        registryId: z.string().regex(/^REG-[A-F0-9]{12}$/),
        registryHash: z.string().regex(/^[a-f0-9]{64}$/),
        rankingHashes: z.array(z.string().regex(/^[a-f0-9]{64}$/)).min(1),
        specificationRevision: z.number().int().positive().optional(),
        specificationHash: z
          .string()
          .regex(/^[a-f0-9]{64}$/)
          .optional(),
        ddrDecisionHash: z
          .string()
          .regex(/^[a-f0-9]{64}$/)
          .optional(),
        designSystemHash: z
          .string()
          .regex(/^[a-f0-9]{64}$/)
          .optional(),
      })
      .strict(),
    totalGlobalScore: z.number().finite().min(0).max(10).nullable(),
    objectiveBreakdown: z
      .object({
        slotSuitabilityAverage: z.number().finite().min(0).max(10),
        visualCoherenceScore: z.number().finite().min(0).max(10),
        technicalFitScore: z.number().finite().min(0).max(10),
        antiTemplatePenalty: z.number().finite().min(0).max(10),
        dependencyBloatPenalty: z.number().finite().min(0).max(10),
        optionalAccumulationPenalty: z.number().finite().min(0).max(10),
      })
      .strict()
      .nullable(),
    selectedAssignments: z.array(ComposedSlotAssignmentSchema),
    expandedRequiredChildren: z.array(ComponentIdSchema),
    tokenRoleUnion: z.array(z.string().min(1)),
    c38SeedRolesUsed: z.array(z.string().min(1)),
    dimensionEvaluations: z.array(CompositionDimensionEvaluationSchema).length(6),
    visualCoherenceSummary: z
      .object({
        score: z.number().finite().min(0).max(10),
        strengths: z.array(z.string().min(1)),
        concerns: z.array(z.string().min(1)),
      })
      .strict(),
    technicalFitSummary: z
      .object({
        score: z.number().finite().min(0).max(10),
        accessibilityFindings: z.array(
          z
            .object({
              code: z.string().min(1),
              severity: z.enum(['INFO', 'WARNING', 'ERROR']),
              standardClass: RankingStandardClassSchema,
              message: z.string().min(5),
            })
            .strict(),
        ),
        responsiveFindings: z.array(z.string().min(1)),
        uncoveredRequirementIds: z.array(z.string().min(1)),
        dependencySummary: z.string().min(5),
        runtimeVerified: z.literal(false),
      })
      .strict(),
    antiTemplateFindings: z.array(AntiTemplateFindingSchema),
    crossPageConsistency: z
      .object({
        evaluatedAgainstPages: z.array(z.string().min(1)),
        consistent: z.boolean(),
        findings: z.array(z.string().min(1)),
      })
      .strict(),
    dependencyLedger: z.array(CompositionDependencyLedgerEntrySchema),
    hardInvariantChecks: z.array(RankingHardGateCheckSchema),
    provenanceChecks: z.array(RankingHardGateCheckSchema),
    searchReport: CompositionSearchReportSchema,
    rejectedAlternatives: z.array(CompositionRejectedAlternativeSchema),
    requiredApprovals: z.array(z.string().min(1)),
    runtimeVerificationChecklist: z.array(z.string().min(1)),
    warnings: z.array(z.string().min(1)),
    limitations: z.array(z.string().min(1)).min(1),
    selectionRationale: z.array(z.string().min(1)).min(1),
    abstentionReason: z.string().min(1).optional(),
    verifiedImplementationIds: z.array(ComponentIdSchema).optional(),
    attributionLedgerRefs: z.array(z.string().min(1)).optional(),
  })
  .strict();
export type CompositionDecisionRecord = z.infer<typeof CompositionDecisionRecordSchema>;

// ============================================================================
// 49. COMPONENT REGISTRY MANAGEMENT SCHEMA
//     (uiforge.contract.component-registry-management.v1)
// ============================================================================

export const ComponentLifecycleStateSchema = z.enum([
  'DISCOVERED',
  'INGESTED',
  'METADATA_EXTRACTED',
  'GOVERNANCE_VALIDATED',
  'VERIFICATION_PENDING',
  'VERIFIED',
  'INDEXED',
  'ELIGIBLE_FOR_ADOPTION',
  'REJECTED',
  'QUARANTINED',
  'APPROVAL_REQUIRED',
  'VERIFICATION_FAILED',
  'INCOMPLETE_EVIDENCE',
  'UPDATE_AVAILABLE',
  'STALE_VERIFICATION',
  'DEPRECATED',
]);
export type ComponentLifecycleState = z.infer<typeof ComponentLifecycleStateSchema>;

export const ComponentArtifactKindSchema = z.enum([
  'CONCEPTUAL_DESCRIPTOR',
  'PROJECT_DISCOVERED',
  'EXTERNAL_REFERENCE',
  'IMPORTED_IMPLEMENTATION',
  'VERIFICATION_SPECIMEN',
  'RESEARCH_EXPERIMENT_FIXTURE',
]);
export type ComponentArtifactKind = z.infer<typeof ComponentArtifactKindSchema>;

export const IngestionSourceTypeSchema = z.enum([
  'LOCAL_DIRECTORY',
  'PROJECT_COMPONENT',
  'LOCAL_MANIFEST',
  'SHADCN_REGISTRY_MANIFEST',
  'CACHED_UPSTREAM_PACKAGE',
  'PINNED_EXTERNAL_REPO',
  'VERIFIED_ARTIFACT',
]);
export type IngestionSourceType = z.infer<typeof IngestionSourceTypeSchema>;

export const DuplicateClassificationSchema = z.enum([
  'UNIQUE_NEW',
  'EXACT_SAME_REVISION',
  'NEWER_REVISION',
  'SAME_NAME_DIFFERENT_SOURCE',
  'DIFFERENT_VARIANT',
  'DIFFERENT_FRAMEWORK',
  'REUSED_LOCAL_IMPLEMENTATION',
]);
export type DuplicateClassification = z.infer<typeof DuplicateClassificationSchema>;

export const IngestionFileEntrySchema = z
  .object({
    relativePath: SafeRelativeArtifactPathSchema,
    role: z.enum([
      'entry',
      'source',
      'style',
      'type',
      'test',
      'asset',
      'font',
      'manifest',
      'license',
    ]),
    byteSize: z.number().int().nonnegative(),
    sha256: z.string().regex(/^[a-f0-9]{64}$/),
    mediaType: z.string().min(1).max(120).optional(),
    declaredLicense: z.string().min(1).max(120).optional(),
  })
  .strict();
export type IngestionFileEntry = z.infer<typeof IngestionFileEntrySchema>;

export const EvidenceOriginKindSchema = z.enum([
  'EXPLICIT_DECLARED',
  'STATIC_EXTRACTED',
  'INFERRED',
  'USER_PROVIDED',
  'RUNTIME_OBSERVED',
  'UNKNOWN',
  'CONTRADICTORY',
]);
export type EvidenceOriginKind = z.infer<typeof EvidenceOriginKindSchema>;

export const ExtractedPropEvidenceSchema = z
  .object({
    name: z.string().min(1).max(120),
    typeText: z.string().min(1).max(400),
    required: z.boolean(),
    defaultValue: z.string().max(240).optional(),
    isEventHandler: z.boolean(),
    isChildrenOrSlot: z.boolean(),
    isGeneric: z.boolean().optional(),
    isUnionOrIntersection: z.boolean().optional(),
    origin: EvidenceOriginKindSchema,
    sourceFile: SafeRelativeArtifactPathSchema.optional(),
    line: z.number().int().positive().optional(),
    notes: z.string().max(260).optional(),
  })
  .strict();
export type ExtractedPropEvidence = z.infer<typeof ExtractedPropEvidenceSchema>;

export const ExtractedImportEvidenceSchema = z
  .object({
    specifier: z.string().min(1).max(260),
    kind: z.enum(['runtime', 'type-only', 'dynamic', 'css', 'asset', 'local']),
    importedNames: z.array(z.string().min(1)),
    sourceFile: SafeRelativeArtifactPathSchema,
    line: z.number().int().positive().optional(),
    isDynamicNonLiteral: z.boolean().optional(),
  })
  .strict();
export type ExtractedImportEvidence = z.infer<typeof ExtractedImportEvidenceSchema>;

export const ExtractedMetadataEvidenceSchema = z
  .object({
    extractionVersion: z.string().min(1),
    parserId: z.string().min(1),
    status: z.enum(['COMPLETE_STATIC', 'PARTIAL_EXTRACTION', 'UNSUPPORTED_FORMAT', 'FAILED']),
    componentName: z.string().min(1).max(120).optional(),
    framework: z.string().min(1).max(60),
    directive: z.enum(['use client', 'use server', 'none', 'unknown']),
    defaultExport: z.string().min(1).max(120).optional(),
    namedExports: z.array(z.string().min(1)),
    reExports: z.array(z.string().min(1)),
    imports: z.array(ExtractedImportEvidenceSchema),
    localFileEdges: z.array(SafeRelativeArtifactPathSchema),
    props: z.array(ExtractedPropEvidenceSchema),
    events: z.array(z.string().min(1)),
    slots: z.array(z.string().min(1)),
    controlMode: z.enum(['CONTROLLED', 'UNCONTROLLED', 'DUAL', 'STATIC', 'UNKNOWN']),
    variants: z.array(z.string().min(1)),
    cssCustomPropsUsed: z.array(z.string().min(1)),
    tokenRefsUsed: z.array(z.string().min(1)),
    responsiveDeclarations: z.array(z.string().min(1)),
    motionDeclarations: z.array(z.string().min(1)),
    themeHints: z.array(z.string().min(1)),
    semanticElements: z.array(z.string().min(1)),
    ariaAttributes: z.array(z.string().min(1)),
    unsupportedPatterns: z.array(z.string().min(1)),
    contradictions: z.array(z.string().min(1)),
    originBreakdown: z.record(EvidenceOriginKindSchema, z.number().int().nonnegative()),
    limitations: z.array(z.string().min(1)).min(1),
  })
  .strict();
export type ExtractedMetadataEvidence = z.infer<typeof ExtractedMetadataEvidenceSchema>;

export const AttributionLedgerEntrySchema = z
  .object({
    attributionId: z.string().regex(/^ATT-[A-F0-9]{12}$/),
    implementationId: z.string().regex(/^IMP-[A-F0-9]{12}$/),
    canonicalComponentId: ComponentIdSchema.optional(),
    sourceId: z.string().regex(/^SRC-[A-Z0-9-]+$/),
    sourceRevision: z.string().min(1).max(80),
    sourceName: z.string().min(1).max(200),
    repositoryUrl: z.string().url().optional(),
    spdxExpression: z.string().min(1).max(160),
    licenseScope: z.enum(['SOURCE', 'PACKAGE', 'FILE', 'ASSET', 'FONT']),
    consumptionMode: z.enum([
      'OWNED_ORIGINAL',
      'SOURCE_COPY',
      'DEPENDENCY',
      'ASSET_REDISTRIBUTION',
      'EXTERNAL_TOOL',
      'TEMPLATE_ADAPTATION',
      'REFERENCE_ONLY',
      'BLOCKED',
    ]),
    copyrightNotices: z.array(z.string().min(1)),
    requiredLicenseTextIncluded: z.boolean(),
    noticeFileRequired: z.boolean(),
    modificationNotice: z.string().max(400).optional(),
    obligations: z.array(z.string().min(1)),
    redistributionPermitted: z.boolean(),
    modificationPermitted: z.boolean(),
    licenseFileRef: SafeRelativeArtifactPathSchema.optional(),
  })
  .strict();
export type AttributionLedgerEntry = z.infer<typeof AttributionLedgerEntrySchema>;

export const LicenseEvaluationRecordSchema = z
  .object({
    policyVersion: z.string().min(1),
    disposition: z.enum([
      'APPROVED',
      'APPROVED_WITH_CONDITIONS',
      'APPROVAL_REQUIRED',
      'REFERENCE_ONLY',
      'BLOCKED',
      'UNKNOWN',
    ]),
    spdxExpression: z.string().min(1).max(160),
    parsedSpdxTokens: z.array(z.string().min(1)),
    sourceLicense: z.string().min(1).max(160),
    packageLicense: z.string().min(1).max(160).optional(),
    fileSpecificLicenses: z.record(z.string().min(1), z.string().min(1)),
    assetLicenses: z.record(z.string().min(1), z.string().min(1)),
    fontLicenses: z.record(z.string().min(1), z.string().min(1)),
    quarantineMatchedCandidateId: z.string().optional(),
    restrictedMatchedCandidateId: z.string().optional(),
    aliasMatchDetected: z.boolean(),
    missingLicenseFile: z.boolean(),
    conflictingSignals: z.array(z.string().min(1)),
    blockingReasons: z.array(z.string().min(1)),
    conditions: z.array(z.string().min(1)),
    attributionEntries: z.array(AttributionLedgerEntrySchema),
    legalCertificationDisclaimer: z.string().min(20),
  })
  .strict();
export type LicenseEvaluationRecord = z.infer<typeof LicenseEvaluationRecordSchema>;

export const DependencyValidationEntrySchema = z
  .object({
    packageName: z.string().min(1).max(160),
    kind: z.enum([
      'runtime',
      'dev',
      'type-only',
      'peer',
      'optional',
      'local-package',
      'workspace',
      'local-file',
      'css',
      'font',
      'asset',
      'external-url',
    ]),
    declaredSpec: z.string().max(120).optional(),
    resolvedVersion: z.string().max(120).optional(),
    parityStatus: z.enum([
      'DECLARED_AND_IMPORTED',
      'DECLARED_UNUSED',
      'UNDECLARED_IMPORT',
      'TYPE_ONLY_OK',
      'LOCAL_RESOLVED',
      'BROKEN_LOCAL_IMPORT',
      'DYNAMIC_UNKNOWN',
    ]),
    availability: z.enum([
      'EXISTING_COMPATIBLE',
      'ZERO_ADDITIONAL',
      'MISSING_REQUIRED',
      'MISSING_OPTIONAL',
      'INCOMPATIBLE',
      'RESTRICTED',
      'QUARANTINED',
      'UNKNOWN',
    ]),
    spdxId: z.string().max(120).optional(),
    requiresApproval: z.boolean(),
    networkRequired: z.boolean(),
    vulnerabilityStatus: z.enum(['UNVERIFIED_OFFLINE', 'CHECKED_CLEAN', 'ADVISORY_FOUND']),
    conflicts: z.array(z.string().min(1)),
    usedByFiles: z.array(z.string().min(1)),
  })
  .strict();
export type DependencyValidationEntry = z.infer<typeof DependencyValidationEntrySchema>;

export const DependencyValidationResultSchema = z
  .object({
    valid: z.boolean(),
    dependencyFingerprint: z.string().regex(/^[a-f0-9]{64}$/),
    lockfileFingerprint: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
    zeroAdditionalDependencies: z.boolean(),
    lockfileParity: z.enum(['MATCHED', 'MISMATCH', 'NOT_PROVIDED']),
    entries: z.array(DependencyValidationEntrySchema),
    missingRequired: z.array(z.string().min(1)),
    undeclaredImports: z.array(z.string().min(1)),
    peerConflicts: z.array(z.string().min(1)),
    versionConflicts: z.array(z.string().min(1)),
    quarantinedPackages: z.array(z.string().min(1)),
    prohibitedPackages: z.array(z.string().min(1)),
    restrictedPackages: z.array(z.string().min(1)),
    externalNetworkDependencies: z.array(z.string().min(1)),
    duplicatePackages: z.array(z.string().min(1)),
    brokenLocalImports: z.array(z.string().min(1)),
    dynamicUnknownImports: z.array(z.string().min(1)),
    vulnerabilitySummary: z.string().min(10),
    blockingReasons: z.array(z.string().min(1)),
    warnings: z.array(z.string().min(1)),
  })
  .strict();
export type DependencyValidationResult = z.infer<typeof DependencyValidationResultSchema>;

export const SourceRevisionRecordSchema = z
  .object({
    revisionId: z.string().regex(/^REV-[A-F0-9]{12}$/),
    implementationId: z.string().regex(/^IMP-[A-F0-9]{12}$/),
    canonicalComponentId: ComponentIdSchema.optional(),
    sourceId: z.string().regex(/^SRC-[A-Z0-9-]+$/),
    packageVersion: z.string().min(1).max(80).optional(),
    repositoryCommitSha: z
      .string()
      .regex(/^[a-f0-9]{7,40}$/)
      .optional(),
    pinnedArtifactRef: z.string().min(1).max(260).optional(),
    isPinned: z.boolean(),
    contentDigest: z.string().regex(/^[a-f0-9]{64}$/),
    manifestHash: z.string().regex(/^[a-f0-9]{64}$/),
    metadataRevision: z.string().min(1).max(40),
    registrySchemaVersion: z.string().min(1).max(40),
    verificationPolicyVersion: z.string().min(1).max(40),
    licensePolicyVersion: z.string().min(1).max(40),
    environmentFingerprint: z.string().regex(/^[a-f0-9]{64}$/),
    dependencyFingerprint: z.string().regex(/^[a-f0-9]{64}$/),
    lockfileFingerprint: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
    revisionStatus: z.enum([
      'VERIFIED_HISTORICAL',
      'CURRENT_APPROVED',
      'LATEST_OBSERVED_UPSTREAM',
      'UNVERIFIED_UPSTREAM',
      'PENDING_UPDATE',
      'DEPRECATED',
      'REVOKED_ELIGIBILITY',
    ]),
    parentRevisionId: z
      .string()
      .regex(/^REV-[A-F0-9]{12}$/)
      .optional(),
    verificationId: z
      .string()
      .regex(/^VER-[A-F0-9]{12}$/)
      .optional(),
    observedAt: z.string().datetime().optional(),
    files: z.array(IngestionFileEntrySchema).min(1),
    integrityDisclaimer: z.string().min(15),
  })
  .strict();
export type SourceRevisionRecord = z.infer<typeof SourceRevisionRecordSchema>;

export const ScreenshotCaptureSpecSchema = z
  .object({
    scenarioId: z.string().regex(/^SCN-[A-Z0-9-]+$/),
    componentId: z.string().min(1).max(100),
    implementationId: z.string().regex(/^IMP-[A-F0-9]{12}$/),
    revisionId: z.string().regex(/^REV-[A-F0-9]{12}$/),
    sourceContentHash: z.string().regex(/^[a-f0-9]{64}$/),
    fixtureId: z.string().min(1).max(120),
    variant: z.string().min(1).max(80),
    interactionState: z.string().min(1).max(80),
    theme: z.enum(['light', 'dark']),
    viewportWidth: z.number().int().min(200).max(4096),
    viewportHeight: z.number().int().min(120).max(4096),
    containerWidth: z.number().int().min(120).max(4096).optional(),
    deviceScaleFactor: z.number().positive().max(4),
    locale: z.string().min(2).max(20),
    direction: z.enum(['ltr', 'rtl']),
    timezone: z.string().min(1).max(60),
    reducedMotion: z.boolean(),
    fontConfig: z.string().min(1).max(160),
    propsSummary: z.record(
      z.string().min(1),
      z.union([z.string(), z.number(), z.boolean(), z.null()]),
    ),
  })
  .strict();
export type ScreenshotCaptureSpec = z.infer<typeof ScreenshotCaptureSpecSchema>;

export const ScreenshotArtifactRecordSchema = z
  .object({
    artifactId: z.string().regex(/^SCR-[A-F0-9]{12}$/),
    spec: ScreenshotCaptureSpecSchema,
    status: z.enum(['CAPTURED_VERIFIED', 'FAILED', 'BLOCKED', 'MISSING', 'INVALID_ARTIFACT']),
    artifactPath: SafeRelativeArtifactPathSchema.optional(),
    format: z.enum(['png', 'jpeg', 'webp']).optional(),
    widthPx: z.number().int().positive().optional(),
    heightPx: z.number().int().positive().optional(),
    byteSize: z.number().int().nonnegative().optional(),
    contentHash: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
    browserName: z.string().min(1).max(80).optional(),
    browserVersion: z.string().min(1).max(80).optional(),
    isBlankOrDegenerate: z.boolean().optional(),
    assetAuthorized: z.boolean(),
    limitations: z.array(z.string().min(1)),
    errorMessage: z.string().max(400).optional(),
  })
  .strict();
export type ScreenshotArtifactRecord = z.infer<typeof ScreenshotArtifactRecordSchema>;

export const RegistryCacheScopeSchema = z.enum([
  'source-retrieval',
  'metadata-extraction',
  'license-evaluation',
  'dependency-graph',
  'registry-index',
  'discovery-result',
  'ranking-result',
  'composition-result',
  'build-verification',
  'type-verification',
  'browser-render',
  'responsive-verification',
  'accessibility-verification',
  'screenshot-evidence',
  'visual-regression',
]);
export type RegistryCacheScope = z.infer<typeof RegistryCacheScopeSchema>;

export const RegistryCacheKeySchema = z
  .object({
    scope: RegistryCacheScopeSchema,
    implementationId: z.string().min(1).max(80),
    sourceContentDigest: z.string().regex(/^[a-f0-9]{64}$/),
    revisionId: z.string().min(1).max(80),
    metadataSchemaVersion: z.string().min(1),
    extractorVersion: z.string().min(1),
    licensePolicyVersion: z.string().min(1),
    governanceRevision: z.string().min(1),
    dependencyFingerprint: z.string().regex(/^[a-f0-9]{64}$/),
    lockfileFingerprint: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
    designSystemFingerprint: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
    fixtureFingerprint: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
    verificationPolicyVersion: z.string().min(1),
    browserEnvFingerprint: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
    viewport: z.string().max(40).optional(),
    theme: z.string().max(20).optional(),
    locale: z.string().max(20).optional(),
    direction: z.enum(['ltr', 'rtl']).optional(),
    fontConfig: z.string().max(120).optional(),
  })
  .strict();
export type RegistryCacheKey = z.infer<typeof RegistryCacheKeySchema>;

export const UpdateClassificationSchema = z.enum([
  'NO_CHANGE',
  'METADATA_ONLY',
  'COMPATIBLE_UPDATE',
  'POTENTIALLY_BREAKING',
  'DEPENDENCY_CHANGE',
  'LICENSE_CHANGE',
  'SECURITY_RESTRICTION_CHANGE',
  'VERIFICATION_REQUIRED',
  'SOURCE_UNAVAILABLE',
  'UNKNOWN_UPSTREAM',
]);
export type UpdateClassification = z.infer<typeof UpdateClassificationSchema>;

export const UpdateDetectionResultSchema = z
  .object({
    implementationId: z.string().regex(/^IMP-[A-F0-9]{12}$/),
    previousRevisionId: z.string().regex(/^REV-[A-F0-9]{12}$/),
    observedRevisionId: z
      .string()
      .regex(/^REV-[A-F0-9]{12}$/)
      .optional(),
    classification: UpdateClassificationSchema,
    changedFiles: z.array(z.string().min(1)),
    changedDimensions: z.array(z.string().min(1)),
    invalidatedCacheScopes: z.array(RegistryCacheScopeSchema),
    breakingReasons: z.array(z.string().min(1)),
    requiresReVerification: z.boolean(),
    upstreamChecked: z.boolean(),
    offlineMode: z.boolean(),
    summary: z.string().min(5),
  })
  .strict();
export type UpdateDetectionResult = z.infer<typeof UpdateDetectionResultSchema>;

export const ComponentIngestionRecordSchema = z
  .object({
    $schema: z
      .literal('https://schemas.uiforge.dev/v1/component-ingestion-record.json')
      .default('https://schemas.uiforge.dev/v1/component-ingestion-record.json'),
    contractVersion: z.literal('1.0.0').default('1.0.0'),
    ingestionId: z.string().regex(/^ING-[A-F0-9]{12}$/),
    implementationId: z.string().regex(/^IMP-[A-F0-9]{12}$/),
    canonicalComponentId: ComponentIdSchema.optional(),
    componentName: z.string().min(1).max(120),
    artifactKind: ComponentArtifactKindSchema,
    lifecycleState: ComponentLifecycleStateSchema,
    sourceId: z.string().regex(/^SRC-[A-Z0-9-]+$/),
    sourceType: IngestionSourceTypeSchema,
    sourceLocation: z.string().min(1).max(500),
    repositoryUrl: z.string().url().optional(),
    entryFile: SafeRelativeArtifactPathSchema,
    files: z.array(IngestionFileEntrySchema).min(1),
    framework: z.string().min(1).max(60),
    variantTag: z.string().min(1).max(80).default('default'),
    duplicateClassification: DuplicateClassificationSchema,
    revision: SourceRevisionRecordSchema,
    extractedMetadata: ExtractedMetadataEvidenceSchema,
    licenseEvaluation: LicenseEvaluationRecordSchema,
    dependencyValidation: DependencyValidationResultSchema,
    attributionLedger: z.array(AttributionLedgerEntrySchema),
    screenshots: z.array(ScreenshotArtifactRecordSchema),
    latestVerificationId: z
      .string()
      .regex(/^VER-[A-F0-9]{12}$/)
      .optional(),
    eligibleForAdoption: z.boolean(),
    eligibilityBlockers: z.array(z.string().min(1)),
    ingestionTimestamp: z.string().datetime().optional(),
    limitations: z.array(z.string().min(1)).min(1),
  })
  .strict();
export type ComponentIngestionRecord = z.infer<typeof ComponentIngestionRecordSchema>;

// ============================================================================
// 50. COMPONENT VERIFICATION REPORT SCHEMA
//     (uiforge.contract.component-verification.v1)
// ============================================================================

export const VerificationGateIdSchema = z.enum([
  'BUILD',
  'TYPE',
  'RESPONSIVE',
  'ACCESSIBILITY',
  'VISUAL',
  'DEPENDENCY',
]);
export type VerificationGateId = z.infer<typeof VerificationGateIdSchema>;

export const VerificationGateStatusSchema = z.enum([
  'PASSED',
  'FAILED',
  'BLOCKED',
  'NOT_EXECUTED',
  'UNVERIFIED',
  'NOT_APPLICABLE_WITH_JUSTIFICATION',
]);
export type VerificationGateStatus = z.infer<typeof VerificationGateStatusSchema>;

export const ExecutionTrustTierSchema = z.enum([
  'STATIC_INSPECTION',
  'CONTROLLED_TRUSTED_SPECIMEN',
  'UNTRUSTED_ISOLATED_REQUIRED',
  'REGISTRY_PUBLICATION',
]);
export type ExecutionTrustTier = z.infer<typeof ExecutionTrustTierSchema>;

export const SandboxExecutionStageSchema = z.enum(['BUILD', 'TYPE', 'RUNTIME_BUNDLE', 'BROWSER']);
export type SandboxExecutionStage = z.infer<typeof SandboxExecutionStageSchema>;

/**
 * Tamper-evident (non-cryptographically-signed) record of a verified, revision-bound
 * OS-level container sandbox execution session. Detects accidental drift, stale reuse,
 * foreign binding, or unhashed edits; does NOT replace external host attestation.
 */
export const SandboxExecutionEvidenceSchema = z
  .object({
    sessionId: z.string().regex(/^SBX-[A-F0-9]{12}$/),
    implementationId: z.string().regex(/^IMP-[A-F0-9]{12}$/),
    revisionId: z.string().regex(/^REV-[A-F0-9]{12}$/),
    sourceContentHash: z.string().regex(/^[a-f0-9]{64}$/),
    runtime: z.literal('docker'),
    image: z.string().min(1).max(300),
    imageDigestPinned: z.boolean(),
    imageDigest: z
      .string()
      .regex(/^sha256:[a-f0-9]{64}$/)
      .optional(),
    osType: z.literal('linux'),
    serverVersion: z.string().min(1).max(80),
    securityFlags: z.array(z.string().min(1)).min(1),
    stagesExecuted: z.array(SandboxExecutionStageSchema).min(1),
    issuedAt: z.string().datetime().optional(),
    sessionDigest: z.string().regex(/^[a-f0-9]{64}$/),
  })
  .strict();
export type SandboxExecutionEvidence = z.infer<typeof SandboxExecutionEvidenceSchema>;

export const BaselineApprovalScopeSchema = z.enum([
  'SIMULATED_FIXTURE_APPROVAL',
  'PRODUCTION_APPROVAL',
]);
export type BaselineApprovalScope = z.infer<typeof BaselineApprovalScopeSchema>;

export const BaselineApproverKindSchema = z.enum([
  'HUMAN_REVIEWER',
  'AUTHORIZED_RELEASE_POLICY',
  'TEST_HARNESS_SIMULATION',
]);
export type BaselineApproverKind = z.infer<typeof BaselineApproverKindSchema>;

/**
 * Tamper-evident (non-cryptographically-signed) visual baseline approval record bound to
 * exact implementation, revision, source hash, scenario, artifact digest, runtime,
 * environment fingerprint, approval authority, scope, and verification policy version.
 */
export const BaselineApprovalRecordSchema = z
  .object({
    approvalId: z.string().regex(/^APR-[A-F0-9]{12}$/),
    approvalScope: BaselineApprovalScopeSchema,
    implementationId: z.string().regex(/^IMP-[A-F0-9]{12}$/),
    revisionId: z.string().regex(/^REV-[A-F0-9]{12}$/),
    sourceContentHash: z.string().regex(/^[a-f0-9]{64}$/),
    scenarioId: z.string().min(1).max(120),
    artifactId: z.string().min(1).max(120),
    artifactContentHash: z.string().regex(/^[a-f0-9]{64}$/),
    environmentFingerprint: z.string().regex(/^[a-f0-9]{64}$/),
    runtimeKind: z.enum(['REACT_DOM', 'UIFORGE_COMPILED_JSX_DOM_SHIM', 'STATIC_HTML_FIXTURE']),
    runtimeVersion: z.string().min(1).max(60),
    approverAuthority: z.string().min(3).max(160),
    approverKind: BaselineApproverKindSchema,
    policyVersion: z.string().min(1).max(80),
    rationale: z.string().min(5).max(400),
    approvedAt: z.string().datetime().optional(),
    approvalDigest: z.string().regex(/^[a-f0-9]{64}$/),
  })
  .strict();
export type BaselineApprovalRecord = z.infer<typeof BaselineApprovalRecordSchema>;

export const VerificationDiagnosticSchema = z
  .object({
    code: z.string().min(1).max(120),
    severity: z.enum(['ERROR', 'WARNING', 'INFO']),
    message: z.string().min(1).max(800),
    file: z.string().max(260).optional(),
    line: z.number().int().positive().optional(),
    column: z.number().int().positive().optional(),
    remediation: z.string().max(400).optional(),
  })
  .strict();
export type VerificationDiagnostic = z.infer<typeof VerificationDiagnosticSchema>;

export const VisualBaselineStatusSchema = z.enum([
  'APPROVED_BASELINE',
  'BASELINE_CANDIDATE',
  'MISSING_BASELINE',
  'STALE_BASELINE',
  'ENVIRONMENT_INCOMPATIBLE',
  'FAILED_COMPARISON',
  'VERIFIED_MATCH',
]);
export type VisualBaselineStatus = z.infer<typeof VisualBaselineStatusSchema>;

export const VisualDiffResultSchema = z
  .object({
    scenarioId: z.string().min(1),
    baselineStatus: VisualBaselineStatusSchema,
    baselineArtifactId: z.string().optional(),
    baselineHash: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
    candidateHash: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
    widthPx: z.number().int().positive().optional(),
    heightPx: z.number().int().positive().optional(),
    comparatorTool: z.string().min(1).max(120).optional(),
    threshold: z.number().min(0).max(1).optional(),
    includeAA: z.boolean().optional(),
    mismatchedPixels: z.number().int().nonnegative().optional(),
    totalPixels: z.number().int().positive().optional(),
    mismatchRatio: z.number().min(0).max(1).optional(),
    maxAllowedMismatchRatio: z.number().min(0).max(1).optional(),
    diffArtifactPath: SafeRelativeArtifactPathSchema.optional(),
    passed: z.boolean(),
    notes: z.array(z.string().min(1)),
  })
  .strict();
export type VisualDiffResult = z.infer<typeof VisualDiffResultSchema>;

export const VisualCritiqueItemSchema = z
  .object({
    observationId: z.string().regex(/^VCR-\d{2}$/),
    category: z.enum([
      'hierarchy',
      'typography',
      'negative-space',
      'alignment',
      'balance',
      'density',
      'shape-language',
      'surface-treatment',
      'rhythm',
      'focal-clarity',
      'state-differentiation',
      'motion-purpose',
      'anti-repetition',
    ]),
    severity: z.enum(['INFO', 'SUGGESTION', 'CONCERN']),
    mandatoryBlocker: z.boolean(),
    observedIssue: z.string().min(5).max(320),
    evidence: z.string().min(5).max(320),
    affectedStateOrViewport: z.string().min(1).max(120),
    designSystemRequirement: z.string().min(3).max(200),
    suggestedCorrection: z.string().min(5).max(320),
    verificationLimitations: z.string().min(5).max(260),
  })
  .strict();
export type VisualCritiqueItem = z.infer<typeof VisualCritiqueItemSchema>;

export const ResponsiveMeasurementSchema = z
  .object({
    viewportWidth: z.number().int().positive(),
    viewportHeight: z.number().int().positive(),
    containerWidth: z.number().int().positive().optional(),
    direction: z.enum(['ltr', 'rtl']),
    documentScrollWidth: z.number().nonnegative(),
    documentClientWidth: z.number().positive(),
    pageHorizontalOverflowPx: z.number().nonnegative(),
    localizedScrollContainers: z.number().int().nonnegative(),
    clippedElements: z.number().int().nonnegative(),
    overlappingControls: z.number().int().nonnegative(),
    missingPrimaryActions: z.number().int().nonnegative(),
    minInteractiveWidthPx: z.number().nonnegative().optional(),
    minInteractiveHeightPx: z.number().nonnegative().optional(),
    belowAaTarget24PxCount: z.number().int().nonnegative(),
    belowRecommended44PxCount: z.number().int().nonnegative(),
    longTextHandled: z.boolean(),
    passed: z.boolean(),
    issues: z.array(z.string().min(1)),
  })
  .strict();
export type ResponsiveMeasurement = z.infer<typeof ResponsiveMeasurementSchema>;

export const AccessibilityFindingSchema = z
  .object({
    ruleId: z.string().min(1).max(120),
    layer: z.enum([
      'LAYER_A_STATIC',
      'LAYER_B_AUTOMATED_BROWSER',
      'LAYER_C_BEHAVIOR',
      'LAYER_D_MANUAL',
    ]),
    standardClass: RankingStandardClassSchema,
    criterion: z.string().min(1).max(120),
    severity: z.enum(['CRITICAL', 'SERIOUS', 'MODERATE', 'MINOR', 'INFO']),
    status: z.enum(['PASS', 'FAIL', 'INCOMPLETE', 'MANUAL_REQUIRED', 'INAPPLICABLE']),
    message: z.string().min(1).max(400),
    affectedSelector: z.string().max(240).optional(),
    evidence: z.string().max(320).optional(),
  })
  .strict();
export type AccessibilityFinding = z.infer<typeof AccessibilityFindingSchema>;

export const VerificationGateResultSchema = z
  .object({
    gateId: VerificationGateIdSchema,
    status: VerificationGateStatusSchema,
    method: z.string().min(1).max(200),
    toolExecuted: z.boolean(),
    toolIdentity: z.string().min(1).max(160),
    toolVersion: z.string().min(1).max(80).optional(),
    entryParticipated: z.boolean().optional(),
    commandSummary: z.string().max(400).optional(),
    exitCode: z.number().int().optional(),
    durationMs: z.number().nonnegative().optional(),
    notApplicableJustification: z.string().min(10).max(320).optional(),
    evidenceSummary: z.array(z.string().min(1)),
    diagnostics: z.array(VerificationDiagnosticSchema),
    artifactRefs: z.array(z.string().min(1)),
    remediationSuggestions: z.array(z.string().min(1)),
    limitations: z.array(z.string().min(1)).min(1),
    failureReason: z.string().max(400).optional(),
  })
  .strict();
export type VerificationGateResult = z.infer<typeof VerificationGateResultSchema>;

export const PublicationEligibilityResultSchema = z
  .object({
    eligible: z.boolean(),
    targetLifecycleState: ComponentLifecycleStateSchema,
    passedChecks: z.array(z.string().min(1)),
    blockingReasons: z.array(z.string().min(1)),
    requiredApprovals: z.array(z.string().min(1)),
    conditions: z.array(z.string().min(1)),
  })
  .strict();
export type PublicationEligibilityResult = z.infer<typeof PublicationEligibilityResultSchema>;

export const ComponentVerificationReportSchema = z
  .object({
    $schema: z
      .literal('https://schemas.uiforge.dev/v1/component-verification-report.json')
      .default('https://schemas.uiforge.dev/v1/component-verification-report.json'),
    contractVersion: z.literal('1.0.0').default('1.0.0'),
    verificationId: z.string().regex(/^VER-[A-F0-9]{12}$/),
    reportHash: z.string().regex(/^[a-f0-9]{64}$/),
    canonicalComponentId: ComponentIdSchema.optional(),
    implementationId: z.string().regex(/^IMP-[A-F0-9]{12}$/),
    sourceId: z.string().regex(/^SRC-[A-Z0-9-]+$/),
    revisionId: z.string().regex(/^REV-[A-F0-9]{12}$/),
    sourceContentHash: z.string().regex(/^[a-f0-9]{64}$/),
    extractedMetadataRevision: z.string().min(1),
    registrySnapshotHash: z.string().regex(/^[a-f0-9]{64}$/),
    licensePolicyVersion: z.string().min(1),
    dependencyFingerprint: z.string().regex(/^[a-f0-9]{64}$/),
    designSystemFingerprint: z.string().regex(/^[a-f0-9]{64}$/),
    verificationPolicyVersion: z.string().min(1),
    fixtureIdentity: z.string().min(1),
    environmentFingerprint: z.string().regex(/^[a-f0-9]{64}$/),
    trustTier: ExecutionTrustTierSchema,
    gateResults: z.array(VerificationGateResultSchema).length(6),
    responsiveMeasurements: z.array(ResponsiveMeasurementSchema),
    accessibilityFindings: z.array(AccessibilityFindingSchema),
    axeCoreStatus: z.enum(['EXECUTED', 'NOT_INSTALLED', 'BLOCKED']),
    axeVersion: z.string().min(1).max(40).optional(),
    axeSummary: z
      .object({
        passes: z.number().int().nonnegative(),
        violations: z.number().int().nonnegative(),
        incomplete: z.number().int().nonnegative(),
        inapplicable: z.number().int().nonnegative(),
        tags: z.array(z.string().min(1)),
      })
      .strict()
      .optional(),
    manualVerificationRequired: z.array(z.string().min(1)),
    screenshotArtifacts: z.array(ScreenshotArtifactRecordSchema),
    visualDiffs: z.array(VisualDiffResultSchema),
    visualCritique: z.array(VisualCritiqueItemSchema),
    attributionLedger: z.array(AttributionLedgerEntrySchema),
    requiredApprovals: z.array(z.string().min(1)),
    unresolvedIssues: z.array(z.string().min(1)),
    verificationScope: z.string().min(10),
    publicationEligibility: PublicationEligibilityResultSchema,
    executedAt: z.string().datetime().optional(),
    limitations: z.array(z.string().min(1)).min(1),
    // Zero-trust forensic hardening additive optional fields (v1 backward-compatible)
    buildProofLevel: z
      .enum([
        'SOURCE_EMIT_PASSED',
        'FRAMEWORK_BUILD_PASSED',
        'RUNTIME_MOUNT_PASSED',
        'UNSUPPORTED_BUILD_ENVIRONMENT',
      ])
      .optional(),
    adoptionTier: z
      .enum([
        'CONCEPTUAL_ONLY',
        'TRUSTED_FIXTURE_VERIFIED',
        'CONDITIONAL_ADOPTION',
        'PRODUCTION_ELIGIBLE',
        'BLOCKED',
      ])
      .optional(),
    sourceRenderProvenance: z
      .object({
        sourceContentHash: z.string().regex(/^[a-f0-9]{64}$/),
        emittedJsHash: z.string().regex(/^[a-f0-9]{64}$/),
        runtimeKind: z.enum(['UIFORGE_COMPILED_JSX_DOM_SHIM', 'REACT_DOM', 'STATIC_HTML_FIXTURE']),
        mountedExport: z.string().min(1).max(120),
        propsJson: z.string().max(4000),
        componentCssHash: z
          .string()
          .regex(/^[a-f0-9]{64}$/)
          .optional(),
        phase09VarsHash: z
          .string()
          .regex(/^[a-f0-9]{64}$/)
          .optional(),
        reactVersion: z.string().min(1).max(40).optional(),
        reactDomVersion: z.string().min(1).max(40).optional(),
        buildTool: z.string().min(1).max(80).optional(),
        dependencyLockfileHash: z
          .string()
          .regex(/^[a-f0-9]{64}$/)
          .optional(),
        designSystemHash: z
          .string()
          .regex(/^[a-f0-9]{64}$/)
          .optional(),
        fixturePropsHash: z
          .string()
          .regex(/^[a-f0-9]{64}$/)
          .optional(),
      })
      .strict()
      .optional(),
    // Trust-integrity hardening additive optional fields (v1 backward-compatible)
    sandboxExecutionEvidence: SandboxExecutionEvidenceSchema.optional(),
    baselineApprovals: z.array(BaselineApprovalRecordSchema).optional(),
  })
  .strict();
export type ComponentVerificationReport = z.infer<typeof ComponentVerificationReportSchema>;

// ============================================================================
// 51. INTELLIGENT UX ARCHITECTURE SCHEMA
//     (uiforge.contract.ux-architecture.v1)
// ============================================================================

export const UxGuidanceClassSchema = z.enum([
  'WCAG_NORMATIVE',
  'APG_PATTERN',
  'EVIDENCE_BASED_USABILITY',
  'CONTEXTUAL_RECOMMENDATION',
  'PRODUCT_CONVENTION',
  'INTERNAL_POLICY',
  'HEURISTIC',
  'SUBJECTIVE_PREFERENCE',
]);
export type UxGuidanceClass = z.infer<typeof UxGuidanceClassSchema>;

export const UxFactStatusSchema = z.enum([
  'CONFIRMED',
  'INFERRED',
  'PROPOSED',
  'UNVERIFIED',
  'UNKNOWN',
]);
export type UxFactStatus = z.infer<typeof UxFactStatusSchema>;

export const UxOutcomeStatusSchema = z.enum([
  'PASS',
  'PASS_WITH_CONDITIONS',
  'CLARIFICATION_REQUIRED',
  'BLOCKED',
  'INSUFFICIENT_EVIDENCE',
]);
export type UxOutcomeStatus = z.infer<typeof UxOutcomeStatusSchema>;

export const UxPolicyApplicabilitySchema = z.enum([
  'APPLICABLE',
  'POTENTIALLY_APPLICABLE',
  'NOT_APPLICABLE',
  'UNVERIFIED',
]);
export type UxPolicyApplicability = z.infer<typeof UxPolicyApplicabilitySchema>;

export const UxArchitectureTargetIdSchema = z.enum([
  'PH11.1-01',
  'PH11.1-02',
  'PH11.1-03',
  'PH11.1-04',
  'PH11.1-05',
  'PH11.1-06',
  'PH11.1-07',
  'PH11.1-08',
  'PH11.1-09',
  'PH11.1-10',
  'PH11.1-11',
  'PH11.1-12',
  'PH11.1-13',
  'PH11.1-14',
]);
export type UxArchitectureTargetId = z.infer<typeof UxArchitectureTargetIdSchema>;

export const UxEvidenceRefSchema = z
  .object({
    id: z.string().min(1).max(80),
    guidanceClass: UxGuidanceClassSchema,
    rationale: z.string().min(5).max(400),
    limitations: z.string().max(320).optional(),
  })
  .strict();
export type UxEvidenceRef = z.infer<typeof UxEvidenceRefSchema>;

export const UxIaModelSchema = z.enum([
  'HIERARCHICAL',
  'TASK_ORIENTED',
  'TOPIC_ORIENTED',
  'OBJECT_ORIENTED',
  'AUDIENCE_ORIENTED',
  'SEQUENTIAL',
  'HYBRID',
]);
export type UxIaModel = z.infer<typeof UxIaModelSchema>;

export const UxIaDestinationSchema = z
  .object({
    id: z.string().min(1).max(80),
    title: z.string().min(1).max(160),
    route: z.string().min(1).max(200),
    groupId: z.string().min(1).max(80),
    parentId: z.string().min(1).max(80).optional(),
    tier: z.enum(['PRIMARY', 'SECONDARY', 'UTILITY', 'CONTEXTUAL']),
    contentClassification: z.enum([
      'CORE_TASK',
      'ENTITY_COLLECTION',
      'ENTITY_DETAIL',
      'REFERENCE',
      'WORKSPACE_SETTINGS',
      'TRANSACTIONAL',
      'SUPPORT',
      'ARCHIVE',
      'UNAVAILABLE',
    ]),
    depth: z.number().int().min(0).max(12),
    required: z.boolean(),
    ownerArea: z.string().min(1).max(120),
    roleVisibilityNote: z.string().max(240).optional(),
    progressiveDisclosurePriority: z.number().int().min(1).max(5),
    crossLinks: z.array(z.string().min(1).max(80)),
    factStatus: UxFactStatusSchema,
    brownfieldDisposition: z
      .enum(['PRESERVE', 'IMPROVE', 'REPLACE', 'REQUIRES_APPROVAL', 'UNKNOWN'])
      .optional(),
  })
  .strict();
export type UxIaDestination = z.infer<typeof UxIaDestinationSchema>;

export const UxIaIssueSchema = z
  .object({
    code: z.string().min(1).max(80),
    severity: z.enum(['ERROR', 'WARNING', 'INFO']),
    message: z.string().min(5).max(400),
    affectedIds: z.array(z.string().min(1)),
    remediation: z.string().min(5).max(320),
  })
  .strict();
export type UxIaIssue = z.infer<typeof UxIaIssueSchema>;

export const UxInformationArchitectureSchema = z
  .object({
    selectedModel: UxIaModelSchema,
    modelRationale: z.string().min(10).max(500),
    alternativeModels: z.array(
      z
        .object({
          model: UxIaModelSchema,
          tradeoff: z.string().min(5).max(260),
        })
        .strict(),
    ),
    productAreas: z.array(
      z
        .object({
          id: z.string().min(1).max(80),
          label: z.string().min(1).max(120),
          purpose: z.string().min(5).max(240),
          chunkSize: z.number().int().nonnegative(),
          destinationIds: z.array(z.string().min(1)),
        })
        .strict(),
    ),
    contentInventory: z.array(
      z
        .object({
          id: z.string().min(1).max(80),
          label: z.string().min(1).max(160),
          kind: z.string().min(1).max(80),
          ownerArea: z.string().min(1).max(120),
          priority: z.enum(['CRITICAL', 'HIGH', 'MEDIUM', 'LOW']),
          factStatus: UxFactStatusSchema,
        })
        .strict(),
    ),
    destinations: z.array(UxIaDestinationSchema),
    maxObservedDepth: z.number().int().min(0).max(12),
    depthAssessment: z.string().min(5).max(320),
    issues: z.array(UxIaIssueSchema),
    roleVisibilityDisclaimer: z.string().min(10).max(320),
    evidence: z.array(UxEvidenceRefSchema),
  })
  .strict();
export type UxInformationArchitecture = z.infer<typeof UxInformationArchitectureSchema>;

export const UxNavigationPatternSchema = z.enum([
  'GLOBAL_TOP_BAR',
  'SIDEBAR_TWO_TIER',
  'LOCAL_SUBNAV',
  'CONTEXTUAL_LINKS',
  'UTILITY_BAR',
  'BREADCRUMBS',
  'TABS_LOCAL',
  'MOBILE_DRAWER',
  'IN_PAGE_TOC',
  'COMMAND_PALETTE',
  'SEQUENTIAL_STEPPER',
]);
export type UxNavigationPattern = z.infer<typeof UxNavigationPatternSchema>;

export const UxNavigationItemSchema = z
  .object({
    id: z.string().min(1).max(80),
    label: z.string().min(1).max(120),
    semanticElement: z.enum(['LINK', 'BUTTON', 'TAB']),
    route: z.string().max(200).optional(),
    actionId: z.string().max(120).optional(),
    group: UxNavigationPatternSchema,
    parentId: z.string().max(80).optional(),
    activeRule: z.string().min(3).max(200),
    accessibleName: z.string().min(1).max(160),
    iconOnly: z.boolean(),
    permissionHint: z.string().max(160).optional(),
    unavailableBehavior: z.enum(['HIDE_CLIENT_ONLY', 'DISABLE_WITH_REASON', 'EXPLAIN_ACCESS']),
    unsavedChangesGuard: z.boolean(),
    brownfieldDisposition: z
      .enum(['PRESERVE', 'IMPROVE', 'REPLACE', 'REQUIRES_APPROVAL', 'UNKNOWN'])
      .optional(),
  })
  .strict();
export type UxNavigationItem = z.infer<typeof UxNavigationItemSchema>;

export const UxNavigationArchitectureSchema = z
  .object({
    selectedPatterns: z.array(UxNavigationPatternSchema).min(1),
    omittedPatterns: z.array(
      z
        .object({
          pattern: UxNavigationPatternSchema,
          reason: z.string().min(5).max(220),
        })
        .strict(),
    ),
    selectionRationale: z.string().min(10).max(500),
    items: z.array(UxNavigationItemSchema),
    mobileAdaptation: z.string().min(10).max(360),
    backAndDeepLinkPolicy: z.string().min(10).max(360),
    focusAndKeyboardPolicy: z.string().min(10).max(360),
    localizationPolicy: z.string().min(10).max(320),
    clientHidingAuthDisclaimer: z.string().min(10).max(300),
    issues: z.array(UxIaIssueSchema),
    evidence: z.array(UxEvidenceRefSchema),
  })
  .strict();
export type UxNavigationArchitecture = z.infer<typeof UxNavigationArchitectureSchema>;

export const UxPageHierarchyBlockSchema = z
  .object({
    blockId: z.string().min(1).max(80),
    order: z.number().int().min(1),
    role: z.enum([
      'PRIMARY_PURPOSE',
      'CRITICAL_INFO',
      'PRIMARY_ACTION',
      'SECONDARY_ACTION',
      'CONTEXTUAL_ACTION',
      'STATUS_INFO',
      'SUPPORTING_INFO',
      'PROGRESSIVE_DISCLOSURE',
      'RELATED_CONTENT',
      'DESTRUCTIVE_ACTION',
      'DEFERRED_OPTIONAL',
    ]),
    label: z.string().min(1).max(160),
    semanticHeadingLevel: z.number().int().min(1).max(6).optional(),
    visualSizeRole: z.string().max(80).optional(),
    readingPriority: z.enum(['IMMEDIATE', 'SECONDARY', 'ON_DEMAND']),
    componentHintIds: z.array(z.string().min(1)),
    disclosedByDefault: z.boolean(),
    rationale: z.string().min(5).max(300),
  })
  .strict();
export type UxPageHierarchyBlock = z.infer<typeof UxPageHierarchyBlockSchema>;

export const UxPageHierarchySchema = z
  .object({
    pageId: z.string().min(1).max(80),
    route: z.string().min(1).max(200),
    title: z.string().min(1).max(160),
    primaryPurpose: z.string().min(5).max(300),
    allowsMultiplePeerPrimaryActions: z.boolean(),
    semanticVsVisualNote: z.string().min(5).max(260),
    blocks: z.array(UxPageHierarchyBlockSchema).min(1),
    issues: z.array(UxIaIssueSchema),
    evidence: z.array(UxEvidenceRefSchema),
  })
  .strict();
export type UxPageHierarchy = z.infer<typeof UxPageHierarchySchema>;

export const UxJourneyStepKindSchema = z.enum([
  'ENTRY',
  'INPUT',
  'DECISION',
  'REVIEW',
  'CONFIRMATION',
  'ASYNC_PROCESSING',
  'SYSTEM_EFFECT',
  'COMPLETION',
  'CANCELLED',
  'RECOVERY',
  'UNVERIFIED_EXTERNAL',
]);
export type UxJourneyStepKind = z.infer<typeof UxJourneyStepKindSchema>;

export const UxJourneyNodeSchema = z
  .object({
    stepId: z.string().min(1).max(80),
    label: z.string().min(1).max(160),
    kind: UxJourneyStepKindSchema,
    pageId: z.string().max(80).optional(),
    requiredInformation: z.array(z.string().min(1)),
    actor: z.enum(['USER', 'SYSTEM', 'EXTERNAL_DEPENDENCY']),
    reversible: z.boolean(),
    riskLevel: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']),
    factStatus: UxFactStatusSchema,
    requirementIds: z.array(z.string().min(1)),
  })
  .strict();
export type UxJourneyNode = z.infer<typeof UxJourneyNodeSchema>;

export const UxJourneyEdgeSchema = z
  .object({
    fromStepId: z.string().min(1).max(80),
    toStepId: z.string().min(1).max(80),
    trigger: z.string().min(1).max(160),
    condition: z.string().max(240).optional(),
    kind: z.enum([
      'PRIMARY',
      'ALTERNATIVE',
      'BACKTRACK',
      'RETRY',
      'CANCEL',
      'RECOVERY',
      'ITERATIVE_CYCLE',
    ]),
    isIntentionalCycle: z.boolean().default(false),
  })
  .strict();
export type UxJourneyEdge = z.infer<typeof UxJourneyEdgeSchema>;

export const UxUserJourneySchema = z
  .object({
    journeyId: z.string().min(1).max(80),
    title: z.string().min(1).max(160),
    userGoal: z.string().min(5).max(320),
    workflowKind: z.enum([
      'LINEAR',
      'BRANCHING',
      'REPEATED_OPERATIONAL',
      'MULTI_STEP_FORM',
      'REVIEW_AND_CONFIRM',
      'ASYNC_PROCESS',
      'RETURNING_USER',
      'INTERRUPTED_RESUME',
      'PERMISSION_CONSTRAINED',
    ]),
    entryPoints: z.array(z.string().min(1)).min(1),
    preconditions: z.array(z.string().min(1)),
    successCriteria: z.array(z.string().min(1)).min(1),
    completionReachable: z.boolean(),
    supportsCancellation: z.boolean(),
    supportsBacktracking: z.boolean(),
    supportsResume: z.boolean(),
    supportsRecovery: z.boolean(),
    requiresDestructiveConfirmation: z.boolean(),
    externalDependencies: z.array(z.string().min(1)),
    unresolvedRequirements: z.array(z.string().min(1)),
    nodes: z.array(UxJourneyNodeSchema).min(1),
    edges: z.array(UxJourneyEdgeSchema),
    requirementTraceability: z.array(
      z
        .object({
          requirementId: z.string().min(1),
          stepIds: z.array(z.string().min(1)).min(1),
        })
        .strict(),
    ),
    issues: z.array(UxIaIssueSchema),
    evidence: z.array(UxEvidenceRefSchema),
  })
  .strict();
export type UxUserJourney = z.infer<typeof UxUserJourneySchema>;

export const UxFormFieldStateSchema = z.enum([
  'PRISTINE',
  'EDITING',
  'VALIDATING',
  'VALID',
  'INVALID',
  'WARNING',
  'DISABLED',
  'READ_ONLY',
  'SUBMITTING',
  'SUBMITTED',
  'SUBMISSION_FAILED',
]);
export type UxFormFieldState = z.infer<typeof UxFormFieldStateSchema>;

export const UxFormFieldSchema = z
  .object({
    fieldId: z.string().min(1).max(80),
    purpose: z.string().min(3).max(200),
    label: z.string().min(1).max(120),
    labelPlacement: z.literal('ABOVE_INPUT'),
    helpText: z.string().max(260).optional(),
    required: z.boolean(),
    hiddenWhenInactive: z.boolean(),
    inputType: z.enum([
      'text',
      'email',
      'password',
      'tel',
      'url',
      'number',
      'date',
      'search',
      'select',
      'checkbox',
      'radio',
      'textarea',
    ]),
    inputMode: z
      .enum(['text', 'email', 'tel', 'url', 'numeric', 'decimal', 'search', 'none'])
      .optional(),
    autocomplete: z.string().max(80).optional(),
    nativeControlPreferred: z.boolean(),
    groupId: z.string().min(1).max(80),
    order: z.number().int().min(1),
    privacySensitive: z.boolean(),
    localeNeutralRule: z.string().max(240).optional(),
    conditionalDependsOn: z.string().max(80).optional(),
    statesSupported: z.array(UxFormFieldStateSchema).min(1),
    justification: z.string().min(5).max(240),
    factStatus: UxFactStatusSchema,
  })
  .strict();
export type UxFormField = z.infer<typeof UxFormFieldSchema>;

export const UxValidationRuleSchema = z
  .object({
    ruleId: z.string().min(1).max(80),
    formId: z.string().min(1).max(80),
    fieldId: z.string().max(80).optional(),
    relatedFieldIds: z.array(z.string().min(1)),
    kind: z.enum([
      'REQUIRED',
      'TYPE',
      'FORMAT',
      'NUMERIC_BOUND',
      'LENGTH_BOUND',
      'SEMANTIC',
      'CROSS_FIELD',
      'CONDITIONAL',
      'ASYNC',
      'SERVER_SIDE',
      'SUBMISSION',
      'BUSINESS_RULE',
    ]),
    timing: z.enum([
      'ON_INPUT_CORRECTION',
      'ON_BLUR',
      'ON_SUBMIT',
      'ASYNC_DEBOUNCED',
      'SERVER_RESPONSE',
    ]),
    messageTemplate: z.string().min(5).max(320),
    accessibleAssociation: z.literal('aria-describedby+aria-invalid'),
    staleResponseGuard: z.boolean(),
    redactsSensitiveBackendDetails: z.boolean(),
    clientOnlyCannotEnforceTrust: z.boolean(),
  })
  .strict();
export type UxValidationRule = z.infer<typeof UxValidationRuleSchema>;

export const UxFormArchitectureSchema = z
  .object({
    formId: z.string().min(1).max(80),
    title: z.string().min(1).max(160),
    pattern: z.enum([
      'AUTHENTICATION',
      'REGISTRATION',
      'CHECKOUT',
      'TRANSFER_PAYMENT',
      'APPROVAL_WORKFLOW',
      'OPERATIONAL_DATA_ENTRY',
      'ACCOUNT_MANAGEMENT',
      'TRANSACTIONAL_GENERIC',
      'SEARCH',
      'SETTINGS',
      'DATA_ENTRY',
      'ADMIN_FORM',
      'HEALTHCARE_INTAKE',
      'FILTERING',
      'MULTI_STEP_APPLICATION',
      'DESTRUCTIVE_CONFIRMATION',
    ]),
    pageId: z.string().max(80).optional(),
    isMultiStep: z.boolean(),
    stepCount: z.number().int().min(1).max(12),
    supportsDraftPreservation: z.boolean(),
    supportsCancelWithoutLoss: z.boolean(),
    usesErrorSummary: z.boolean(),
    singleColumnFlow: z.boolean(),
    preservesInputOnFailure: z.boolean(),
    preventsHiddenRequiredSubmission: z.boolean(),
    preventsDuplicateSubmit: z.boolean(),
    serverValidationRequiredNote: z.string().min(10).max(260),
    fields: z.array(UxFormFieldSchema),
    validationRules: z.array(UxValidationRuleSchema),
    issues: z.array(UxIaIssueSchema),
    evidence: z.array(UxEvidenceRefSchema),
  })
  .strict();
export type UxFormArchitecture = z.infer<typeof UxFormArchitectureSchema>;

export const UxEmptyStateReasonSchema = z.enum([
  'FIRST_USE',
  'NO_CONTENT',
  'NO_SEARCH_RESULTS',
  'NO_FILTER_MATCHES',
  'NO_ASSIGNED_TASKS',
  'NO_ACCESSIBLE_RECORDS',
  'COMPLETED_WORKFLOW',
  'ARCHIVED_OR_DELETED',
  'DISABLED_FEATURE',
  'UNAVAILABLE_DATA',
]);
export type UxEmptyStateReason = z.infer<typeof UxEmptyStateReasonSchema>;

export const UxEmptyStatePolicySchema = z
  .object({
    policyId: z.string().min(1).max(80),
    reason: UxEmptyStateReasonSchema,
    scope: z.string().min(1).max(120),
    applicability: UxPolicyApplicabilitySchema.optional(),
    appliesTo: z.string().max(160).optional(),
    title: z.string().min(3).max(160),
    explanation: z.string().min(5).max(320),
    primaryAction: z.string().max(160).optional(),
    secondaryAction: z.string().max(160).optional(),
    recoveryOrResetControl: z.string().max(160).optional(),
    distinguishedFromError: z.literal(true),
    noFabricatedRecords: z.literal(true),
    evidence: z.array(UxEvidenceRefSchema),
  })
  .strict();
export type UxEmptyStatePolicy = z.infer<typeof UxEmptyStatePolicySchema>;

export const UxErrorKindSchema = z.enum([
  'FIELD_VALIDATION',
  'NETWORK',
  'TIMEOUT',
  'SERVER',
  'AUTH_EXPIRED',
  'PERMISSION_DENIED',
  'NOT_FOUND',
  'DEPENDENCY_FAILURE',
  'PARTIAL_DATA',
  'STALE_CONFLICT',
  'SUBMISSION_FAILURE',
  'BACKGROUND_JOB',
  'INTERRUPTED_PROCESS',
  'UNKNOWN',
]);
export type UxErrorKind = z.infer<typeof UxErrorKindSchema>;

export const UxErrorScopeSchema = z.enum([
  'FIELD',
  'COMPONENT',
  'SECTION',
  'PAGE',
  'WORKFLOW',
  'APPLICATION',
]);
export type UxErrorScope = z.infer<typeof UxErrorScopeSchema>;

export const UxErrorStatePolicySchema = z
  .object({
    policyId: z.string().min(1).max(80),
    kind: UxErrorKindSchema,
    scope: UxErrorScopeSchema,
    applicability: UxPolicyApplicabilitySchema.optional(),
    appliesTo: z.string().max(160).optional(),
    recoverable: z.boolean(),
    autoRetryAllowed: z.boolean(),
    preservesUserInput: z.boolean(),
    userTitle: z.string().min(3).max(160),
    explanation: z.string().min(5).max(320),
    recoveryAction: z.string().min(3).max(200),
    escalationGuidance: z.string().max(240).optional(),
    ariaLiveRole: z.enum(['alert', 'status']),
    safeDiagnosticRefHint: z.string().min(3).max(160),
    redactsInternalDetails: z.literal(true),
    evidence: z.array(UxEvidenceRefSchema),
  })
  .strict();
export type UxErrorStatePolicy = z.infer<typeof UxErrorStatePolicySchema>;

export const UxLoadingScenarioSchema = z.enum([
  'INITIAL_LOAD',
  'BACKGROUND_REFRESH',
  'INLINE_ACTION',
  'PROGRESSIVE_CONTENT',
  'KNOWN_PROGRESS',
  'UNKNOWN_DURATION',
  'PAGINATION',
  'SEARCH',
  'UPLOAD_OR_PROCESSING',
  'STALE_CACHE',
  'PARTIAL_LOAD',
  'LONG_RUNNING_TASK',
]);
export type UxLoadingScenario = z.infer<typeof UxLoadingScenarioSchema>;

export const UxLoadingPatternSchema = z.enum([
  'SKELETON',
  'SPINNER',
  'DETERMINATE_PROGRESS',
  'INLINE_PENDING',
  'PRESERVE_EXISTING_CONTENT',
  'PROGRESSIVE_REVEAL',
  'BACKGROUND_STATUS',
  'STATIC_REDUCED_MOTION',
]);
export type UxLoadingPattern = z.infer<typeof UxLoadingPatternSchema>;

export const UxLoadingStatePolicySchema = z
  .object({
    policyId: z.string().min(1).max(80),
    scenario: UxLoadingScenarioSchema,
    pattern: UxLoadingPatternSchema,
    applicability: UxPolicyApplicabilitySchema.optional(),
    appliesTo: z.string().max(160).optional(),
    reducedMotionFallback: UxLoadingPatternSchema,
    preservesExistingContent: z.boolean(),
    fabricatesProgress: z.literal(false),
    preventsLayoutShift: z.boolean(),
    preventsDuplicateSubmit: z.boolean(),
    staleResponseGuard: z.boolean(),
    timeoutRecoveryHint: z.string().min(5).max(260),
    proposedDelayThresholdMs: z.number().int().nonnegative().optional(),
    timingRationale: z.string().max(240).optional(),
    evidence: z.array(UxEvidenceRefSchema),
  })
  .strict();
export type UxLoadingStatePolicy = z.infer<typeof UxLoadingStatePolicySchema>;

export const UxConfirmationKindSchema = z.enum([
  'ACKNOWLEDGEMENT',
  'COMPLETION',
  'INFORMATIONAL',
  'REVIEW_BEFORE_COMMIT',
  'DESTRUCTIVE_CONFIRM',
  'IRREVERSIBLE_CONFIRM',
  'DELAYED_PENDING',
  'PARTIAL_COMPLETION',
  'REVERSIBLE_UNDO',
]);
export type UxConfirmationKind = z.infer<typeof UxConfirmationKindSchema>;

export const UxConfirmationPolicySchema = z
  .object({
    policyId: z.string().min(1).max(80),
    actionLabel: z.string().min(1).max(160),
    kind: UxConfirmationKindSchema,
    applicability: UxPolicyApplicabilitySchema.optional(),
    appliesTo: z.string().max(160).optional(),
    riskLevel: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']),
    reversible: z.boolean(),
    requiresModal: z.boolean(),
    requiresTypeToConfirm: z.boolean(),
    consequenceExplanation: z.string().min(5).max(320),
    affectedObjectScope: z.string().min(2).max(200),
    safeCancelLabel: z.string().min(1).max(80),
    distinguishesAcceptedFromCompleted: z.boolean(),
    neverShowsPrematureSuccess: z.literal(true),
    avoidsUnsafeAutoResubmit: z.literal(true),
    evidence: z.array(UxEvidenceRefSchema),
  })
  .strict();
export type UxConfirmationPolicy = z.infer<typeof UxConfirmationPolicySchema>;

export const UxSearchArchitectureSchema = z
  .object({
    applicable: z.boolean(),
    inapplicabilityJustification: z.string().max(260).optional(),
    scopes: z.array(z.enum(['GLOBAL', 'LOCAL', 'ENTITY', 'CATALOGUE', 'CONTENT'])),
    supportedCapabilities: z.array(
      z.enum([
        'EXACT_MATCH',
        'SUGGESTIONS',
        'RESULT_GROUPING',
        'RECENT_SEARCHES',
        'QUERY_CORRECTION',
        'FUZZY_MATCHING',
        'SEMANTIC_SEARCH',
      ]),
    ),
    proposedCapabilitiesNotConfirmed: z.array(z.string().min(1)),
    submissionMode: z.enum(['EXPLICIT_SUBMIT', 'DEBOUNCED_LIVE', 'HYBRID']),
    debounceMs: z.number().int().nonnegative().optional(),
    staleResultGuard: z.literal('ABORT_OR_REQUEST_TOKEN'),
    sensitiveQueryRetentionBlocked: z.boolean(),
    keyboardShortcutHint: z.string().max(80).optional(),
    resetsPaginationOnChange: z.literal(true),
    clearAndResetPolicy: z.string().min(5).max(240),
    noResultRecovery: z.string().min(5).max(240),
    backendStatus: UxFactStatusSchema,
    evidence: z.array(UxEvidenceRefSchema),
  })
  .strict();
export type UxSearchArchitecture = z.infer<typeof UxSearchArchitectureSchema>;

export const UxFilterArchitectureSchema = z
  .object({
    applicable: z.boolean(),
    inapplicabilityJustification: z.string().max(260).optional(),
    filterTypes: z.array(
      z.enum([
        'SINGLE_SELECT',
        'MULTI_SELECT',
        'CATEGORY',
        'NUMERIC_RANGE',
        'DATE_RANGE',
        'STATUS',
        'SEARCH_WITHIN_RESULTS',
        'FACETED',
        'DEPENDENT',
        'PRESETS',
      ]),
    ),
    combinationSemantics: z.object({
      betweenGroups: z.enum(['AND', 'OR', 'EXPLICIT_CUSTOM']),
      withinCompatibleGroups: z.enum(['OR', 'AND', 'SINGLE']),
      note: z.string().min(5).max(260),
    }),
    applyMode: z.enum(['LIVE', 'EXPLICIT_APPLY']),
    applyModeRationale: z.string().min(5).max(260),
    showsActiveFilterChips: z.literal(true),
    supportsClearAll: z.literal(true),
    urlOrSessionPersistence: z.enum(['URL_QUERY', 'SESSION_ONLY', 'NONE']),
    mobileRepresentation: z.enum(['BOTTOM_SHEET_DRAWER', 'COLLAPSIBLE_PANEL', 'INLINE_SCROLL']),
    validatesContradictoryRanges: z.literal(true),
    resetsPaginationOnChange: z.literal(true),
    preciseCountsAvailable: z.boolean(),
    backendStatus: UxFactStatusSchema.optional(),
    evidence: z.array(UxEvidenceRefSchema),
  })
  .strict();
export type UxFilterArchitecture = z.infer<typeof UxFilterArchitectureSchema>;

export const UxSortArchitectureSchema = z
  .object({
    applicable: z.boolean(),
    inapplicabilityJustification: z.string().max(260).optional(),
    supportedModes: z.array(
      z.enum([
        'RELEVANCE',
        'DATE',
        'ALPHABETICAL',
        'NUMERICAL',
        'PRIORITY',
        'STATUS',
        'CUSTOM_ORDER',
        'MULTI_COLUMN',
      ]),
    ),
    defaultSort: z.string().max(120).optional(),
    scope: z.enum(['GLOBAL_SERVER', 'FULL_CLIENT_DATASET', 'PAGE_LOCAL_ONLY', 'UNVERIFIED']),
    honestyDisclosure: z.string().min(5).max(300),
    numericNotLexicographic: z.literal(true),
    localeAwareCollator: z.literal(true),
    tieBreakerPolicy: z.string().min(5).max(240),
    missingValuesPlacement: z.enum(['ALWAYS_LAST', 'ALWAYS_FIRST', 'EXPLICIT_CONFIG']),
    preservesOrderDuringRefresh: z.boolean(),
    ariaSortAnnouncement: z.literal(true),
    backendStatus: UxFactStatusSchema.optional(),
    evidence: z.array(UxEvidenceRefSchema),
  })
  .strict();
export type UxSortArchitecture = z.infer<typeof UxSortArchitectureSchema>;

export const UxPaginationArchitectureSchema = z
  .object({
    applicable: z.boolean(),
    inapplicabilityJustification: z.string().max(260).optional(),
    strategy: z.enum([
      'NUMBERED',
      'PREV_NEXT',
      'LOAD_MORE',
      'CURSOR',
      'INFINITE_SCROLL',
      'VIRTUALIZED_LIST',
      'COMPACT',
      'NONE',
    ]),
    distinguishesVirtualizationNote: z.string().min(5).max(300),
    totalCountKnown: z.boolean(),
    neverFabricatesTotal: z.literal(true),
    supportsDirectDeepLink: z.boolean(),
    pageSizePolicy: z.string().min(5).max(200),
    boundaryAndEmptyBehavior: z.string().min(5).max(260),
    staleCursorRecovery: z.string().min(5).max(260),
    focusPolicy: z.string().min(5).max(240),
    infiniteScrollGuard: z.string().max(260).optional(),
    backendStatus: UxFactStatusSchema.optional(),
    evidence: z.array(UxEvidenceRefSchema),
  })
  .strict();
export type UxPaginationArchitecture = z.infer<typeof UxPaginationArchitectureSchema>;

export const UxInteractionStateSchema = z.enum([
  'INITIAL',
  'READY',
  'EDITING',
  'PENDING',
  'LOADING',
  'VALIDATING',
  'INVALID',
  'EMPTY',
  'PARTIAL',
  'ERROR',
  'STALE',
  'SUCCESS',
  'UNAVAILABLE',
  'CANCELLED',
]);
export type UxInteractionState = z.infer<typeof UxInteractionStateSchema>;

export const UxStateModelSchema = z
  .object({
    states: z.array(UxInteractionStateSchema).length(14),
    transitions: z.array(
      z
        .object({
          from: UxInteractionStateSchema,
          to: UxInteractionStateSchema,
          event: z.string().min(1).max(120),
          guard: z.string().max(200).optional(),
        })
        .strict(),
    ),
    forbiddenCombinations: z.array(
      z
        .object({
          states: z.array(UxInteractionStateSchema).min(2),
          reason: z.string().min(5).max(240),
        })
        .strict(),
    ),
    crossCapabilityInvariants: z.array(z.string().min(5).max(300)).min(1),
  })
  .strict();
export type UxStateModel = z.infer<typeof UxStateModelSchema>;

export const UxDarkPatternCheckSchema = z
  .object({
    patternId: z.string().min(1).max(60),
    label: z.string().min(3).max(160),
    status: z.enum(['PASS', 'FLAGGED', 'NOT_APPLICABLE', 'INSUFFICIENT_EVIDENCE']),
    detail: z.string().min(5).max(300),
    guidanceClass: UxGuidanceClassSchema,
  })
  .strict();
export type UxDarkPatternCheck = z.infer<typeof UxDarkPatternCheckSchema>;

export const UxHardConstraintCheckSchema = z
  .object({
    constraintId: z.string().min(1).max(80),
    description: z.string().min(5).max(300),
    passed: z.boolean(),
    nonCompensable: z.literal(true),
    status: z.enum(['VERIFIED', 'VIOLATED', 'UNVERIFIED']),
    detail: z.string().min(5).max(360),
  })
  .strict();
export type UxHardConstraintCheck = z.infer<typeof UxHardConstraintCheckSchema>;

export const UxEvaluationDimensionKeySchema = z.enum([
  'TASK_COMPLETION_COVERAGE',
  'IA_CLARITY',
  'NAVIGATION_WAYFINDING',
  'PAGE_HIERARCHY',
  'JOURNEY_EFFICIENCY',
  'INTERACTION_CONSISTENCY',
  'ERROR_PREVENTION_RECOVERY',
  'ACCESSIBILITY_READINESS',
  'FEEDBACK_COMPLETENESS',
  'TECHNICAL_FEASIBILITY',
  'DATA_ASYNC_COHERENCE',
  'BROWNFIELD_DS_COMPATIBILITY',
]);
export type UxEvaluationDimensionKey = z.infer<typeof UxEvaluationDimensionKeySchema>;

export const UxDimensionEvaluationSchema = z
  .object({
    dimension: UxEvaluationDimensionKeySchema,
    score: z.number().finite().min(0).max(10),
    weight: z.number().finite().min(0).max(1),
    confidence: z.enum(['HIGH', 'MEDIUM', 'LOW']),
    rationale: z.string().min(5).max(360),
    supportingEvidence: z.array(z.string().min(1)),
    counterevidence: z.array(z.string().min(1)),
    missingEvidence: z.array(z.string().min(1)),
    recommendations: z.array(z.string().min(1)),
    requirementRefs: z.array(z.string().min(1)),
  })
  .strict();
export type UxDimensionEvaluation = z.infer<typeof UxDimensionEvaluationSchema>;

export const UxArchitectureEvaluationSchema = z
  .object({
    weightedScore: z.number().finite().min(0).max(10),
    dimensions: z.array(UxDimensionEvaluationSchema).length(12),
    hardConstraints: z.array(UxHardConstraintCheckSchema),
    heuristicDisclaimer: z.string().min(10).max(320),
  })
  .strict();
export type UxArchitectureEvaluation = z.infer<typeof UxArchitectureEvaluationSchema>;

export const UxArchitectureSchema = z
  .object({
    $schema: z
      .literal('https://schemas.uiforge.dev/v1/ux-architecture.json')
      .default('https://schemas.uiforge.dev/v1/ux-architecture.json'),
    contractVersion: z.literal('1.0.0').default('1.0.0'),
    architectureId: z.string().regex(/^UXA-[A-F0-9]{12}$/),
    architectureHash: z.string().regex(/^[a-f0-9]{64}$/),
    engineVersion: z.string().min(1),
    productName: z.string().min(1).max(160),
    engagementMode: z.enum(['GREENFIELD', 'BROWNFIELD']),
    outcome: UxOutcomeStatusSchema,
    contextSummary: z
      .object({
        domainLabel: z.string().min(1).max(120),
        posture: z.enum([
          'MARKETING_CONVERSION',
          'OPERATIONAL_CONSOLE',
          'TRANSACTIONAL_WORKFLOW',
          'EDITORIAL_READING',
          'DOCUMENTATION_REFERENCE',
          'ADMIN_GOVERNANCE',
          'LEARNING_FLOW',
          'CONSUMER_EXPLORATION',
          'AUTHENTICATION_SECURITY',
        ]),
        riskProfile: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']),
        taskFrequency: z.enum(['RARE', 'OCCASIONAL', 'FREQUENT', 'CONTINUOUS']),
        expertiseLevel: z.enum(['NOVICE', 'MIXED', 'EXPERT', 'UNKNOWN']),
        deviceProfile: z.enum(['MOBILE_FIRST', 'DESKTOP_FIRST', 'RESPONSIVE_BALANCED']),
        direction: z.enum(['ltr', 'rtl', 'mixed']),
        locales: z.array(z.string().min(1)),
        reducedMotionMode: z.enum(['STANDARD', 'REDUCED', 'ZERO_MOTION']),
        connectivityProfile: z.enum(['RELIABLE', 'INTERMITTENT', 'OFFLINE_FIRST']),
        idempotencyStatus: z.enum(['CONFIRMED_IDEMPOTENT', 'NON_IDEMPOTENT', 'UNKNOWN']).optional(),
        explicitExclusions: z.array(z.string().min(1)),
        preservedBrownfieldRoutes: z.array(z.string().min(1)),
      })
      .strict(),
    upstreamProvenance: z
      .object({
        specificationRevision: z.number().int().positive(),
        specificationHash: z
          .string()
          .regex(/^[a-f0-9]{64}$/)
          .optional(),
        projectAnalysisStatus: z.enum(['SUCCESS', 'PARTIAL', 'FAILED', 'NONE']),
        ddrDecisionId: z.string().optional(),
        ddrDecisionHash: z
          .string()
          .regex(/^[a-f0-9]{64}$/)
          .optional(),
        selectedDirectionIds: z.array(z.string().min(1)),
        designSystemRefs: z.array(z.string().min(1)),
        componentCapabilityRefs: z.array(z.string().min(1)),
        verifiedComponentIds: z.array(z.string().min(1)),
        conceptualOnlyComponentIds: z.array(z.string().min(1)),
        unverifiedComponentReports: z.array(z.string().min(1)).optional(),
        unavailableComponentGaps: z.array(z.string().min(1)),
        attributionLedgerRefs: z.array(z.string().min(1)),
      })
      .strict(),
    targetCoverage: z.record(
      UxArchitectureTargetIdSchema,
      z
        .object({
          status: z.enum([
            'GENERATED',
            'NOT_APPLICABLE_WITH_JUSTIFICATION',
            'CLARIFICATION_REQUIRED',
          ]),
          summary: z.string().min(5).max(320),
        })
        .strict(),
    ),
    informationArchitecture: UxInformationArchitectureSchema,
    navigation: UxNavigationArchitectureSchema,
    pageHierarchies: z.array(UxPageHierarchySchema).min(1),
    userJourneys: z.array(UxUserJourneySchema),
    forms: z.array(UxFormArchitectureSchema),
    emptyStates: z.array(UxEmptyStatePolicySchema),
    errorStates: z.array(UxErrorStatePolicySchema),
    loadingStates: z.array(UxLoadingStatePolicySchema),
    confirmations: z.array(UxConfirmationPolicySchema),
    search: UxSearchArchitectureSchema,
    filtering: UxFilterArchitectureSchema,
    sorting: UxSortArchitectureSchema,
    pagination: UxPaginationArchitectureSchema,
    interactionStateModel: UxStateModelSchema,
    accessibilityPolicies: z.array(UxEvidenceRefSchema),
    darkPatternChecks: z.array(UxDarkPatternCheckSchema),
    designIntegrationNotes: z.array(z.string().min(5).max(320)),
    localizationRules: z.array(z.string().min(5).max(320)),
    evaluation: UxArchitectureEvaluationSchema,
    alternatives: z.array(
      z
        .object({
          area: z.string().min(1).max(80),
          alternative: z.string().min(5).max(260),
          reasonNotSelected: z.string().min(5).max(260),
        })
        .strict(),
    ),
    assumptions: z.array(z.string().min(5).max(300)),
    unresolvedQuestions: z.array(z.string().min(5).max(320)),
    requiredApprovals: z.array(z.string().min(5).max(320)),
    evidence: z.array(UxEvidenceRefSchema),
    limitations: z.array(z.string().min(10).max(360)).min(1),
    integrityNote: z.string().min(10).max(320),
  })
  .strict();
export type UxArchitecture = z.infer<typeof UxArchitectureSchema>;

// ============================================================================
// 52. INTERACTION INTELLIGENCE SCHEMA
//     (uiforge.contract.interaction-intelligence.v1)
// ============================================================================

export const InteractionCategorySchema = z.enum([
  'NAVIGATION',
  'DISCLOSURE',
  'SELECTION',
  'TOGGLE_PREFERENCE',
  'FORM_INPUT',
  'FORM_SUBMIT',
  'SEARCH',
  'FILTERING',
  'SORTING',
  'PAGINATION',
  'DIALOG_OVERLAY',
  'DATA_EDIT',
  'CREATE',
  'DELETE',
  'CONFIRMATION',
  'FILE_UPLOAD',
  'AUTH_SESSION',
  'MULTI_STEP_WORKFLOW',
  'ASYNC_REQUEST',
  'COMPOSITE_WIDGET',
  'DATA_EXPLORATION',
]);
export type InteractionCategory = z.infer<typeof InteractionCategorySchema>;

export const InteractionCriticalitySchema = z.enum(['CRITICAL', 'HIGH', 'MEDIUM', 'LOW']);
export type InteractionCriticality = z.infer<typeof InteractionCriticalitySchema>;

export const InteractionModalitySchema = z.enum([
  'POINTER',
  'KEYBOARD',
  'TOUCH',
  'ASSISTIVE_TECH',
  'VOICE_LABEL',
]);
export type InteractionModality = z.infer<typeof InteractionModalitySchema>;

export const InteractionEvidenceStatusSchema = z.enum([
  'CONCEPTUAL_SPEC_ONLY',
  'STATIC_INSPECTED',
  'RUNTIME_VERIFIED',
  'RUNTIME_FAILED',
  'BLOCKED',
  'UNVERIFIED',
  'NOT_APPLICABLE_WITH_JUSTIFICATION',
]);
export type InteractionEvidenceStatus = z.infer<typeof InteractionEvidenceStatusSchema>;

export const InteractionTargetIdSchema = z.enum([
  'PH11.2-01',
  'PH11.2-02',
  'PH11.2-03',
  'PH11.2-04',
  'PH11.2-05',
  'PH11.2-06',
]);
export type InteractionTargetId = z.infer<typeof InteractionTargetIdSchema>;

export const InteractionDefectKindSchema = z.enum([
  'EMPTY_HANDLER',
  'FAKE_HASH_NAV',
  'CONSOLE_ONLY_HANDLER',
  'FAKE_SUCCESS_ON_FAILURE',
  'FABRICATED_PROGRESS',
  'WRONG_TARGET_RECORD',
  'DUPLICATE_SUBMISSION',
  'OVERLAY_OBSTRUCTED',
  'MISSING_KEYBOARD_ACTIVATION',
  'FOCUS_TRAP_UNEXPECTED',
  'MISSING_ESCAPE_DISMISS',
  'PERMANENT_LOADING',
  'STALE_RESPONSE_OVERWRITE',
  'FUTURE_TOKEN_ACCEPTED',
  'POST_CANCEL_MUTATION',
  'UNSAFE_AUTO_RETRY',
  'DESTRUCTIVE_BYPASS',
  'MISSING_STATE_VISIBILITY',
  'MISSING_RECOVERY_ACTION',
  'INVALID_SELECTED_STATE',
  'INACCESSIBLE_EXPANDED_STATE',
  'UNRELATED_STATE_MUTATED',
  'DISABLED_CONTROL_ACTIVATED',
  'UNMAPPED_OBSERVATION_ID',
  'CONTRADICTORY_OBSERVATION',
  'NO_OP_RECOVERY',
]);
export type InteractionDefectKind = z.infer<typeof InteractionDefectKindSchema>;

export const InteractionFailureKindSchema = z.enum([
  'VALIDATION_REJECTION',
  'NETWORK_FAILURE',
  'TIMEOUT',
  'UNAUTHORIZED',
  'PERMISSION_DENIED',
  'SESSION_EXPIRED',
  'NOT_FOUND',
  'CONFLICT',
  'RATE_LIMITED',
  'SERVER_FAILURE',
  'PARTIAL_FAILURE',
  'CANCELLED',
  'UNSUPPORTED_OPERATION',
  'UNKNOWN',
]);
export type InteractionFailureKind = z.infer<typeof InteractionFailureKindSchema>;

export const InteractionRecoveryOptionSchema = z.enum([
  'CORRECT_AND_RESUBMIT',
  'SAFE_RETRY',
  'CANCEL',
  'UNDO',
  'RETURN_PREVIOUS_STEP',
  'RESTORE_SELECTION',
  'REQUEST_PERMISSION',
  'REAUTHENTICATE',
  'CONTINUE_AFTER_RECOVERY',
  'RECOVER_DRAFT_INPUT',
  'ALTERNATIVE_WORKFLOW',
  'CONTACT_SUPPORT',
]);
export type InteractionRecoveryOption = z.infer<typeof InteractionRecoveryOptionSchema>;

export const InteractionInventoryItemSchema = z
  .object({
    interactionId: z.string().regex(/^IX-[A-Z0-9-]{3,60}$/),
    pageId: z.string().min(1).max(80),
    journeyId: z.string().min(1).max(80).optional(),
    rowIdentityTemplate: z.string().max(80).optional(),
    componentId: z.string().max(80).optional(),
    implementationRevision: z.string().max(80).optional(),
    componentProvenance: z.enum([
      'CONCEPTUAL_DESCRIPTOR',
      'FIXTURE_VERIFIED',
      'PRODUCTION_VERIFIED',
      'UNINSPECTED_RUNTIME',
    ]),
    category: InteractionCategorySchema,
    semanticRole: z.string().min(1).max(60),
    accessibleNameRequirement: z.string().min(2).max(200),
    userGoal: z.string().min(3).max(240),
    actionIntent: z.string().min(3).max(240),
    criticality: InteractionCriticalitySchema,
    preconditions: z.array(z.string().min(1).max(200)),
    supportedModalities: z.array(InteractionModalitySchema).min(1),
    pointerBehavior: z
      .object({
        applicable: z.boolean(),
        activationTrigger: z.string().min(1).max(160),
        requiresEnabledTarget: z.boolean(),
        expectedEffect: z.string().min(3).max(240),
        preservesUnrelatedState: z.boolean(),
        duplicateSubmitGuard: z.boolean(),
        targetRecordScoped: z.boolean(),
      })
      .strict(),
    keyboardBehavior: z
      .object({
        applicable: z.boolean(),
        activationKeys: z.array(z.string().min(1).max(40)),
        navigationKeys: z.array(z.string().min(1).max(40)),
        dismissKeys: z.array(z.string().min(1).max(40)),
        focusManagementRule: z.string().min(3).max(240),
        pointerOnlyAlternativeRequired: z.boolean(),
      })
      .strict(),
    loadingBehavior: z
      .object({
        applicable: z.boolean(),
        proportionalPattern: z.enum([
          'NONE_IMMEDIATE',
          'INLINE_PENDING',
          'PRESERVE_EXISTING_CONTENT',
          'SKELETON',
          'SPINNER',
          'DETERMINATE_PROGRESS',
          'BACKGROUND_STATUS',
          'STATIC_REDUCED_MOTION',
        ]),
        fabricatesProgress: z.literal(false),
        operationIdRequired: z.boolean(),
        exactTokenMatchRequired: z.literal(true),
        cancellationSupported: z.boolean(),
        reducedMotionSafe: z.literal(true),
        liveAnnouncementMode: z.enum(['NONE', 'POLITE_DEBOUNCED', 'BUSY_REGION']),
      })
      .strict(),
    failureModes: z.array(
      z
        .object({
          kind: InteractionFailureKindSchema,
          preservesUserInput: z.boolean(),
          autoRetryAllowed: z.boolean(),
          idempotencyStatus: z.enum(['CONFIRMED_IDEMPOTENT', 'NON_IDEMPOTENT', 'UNKNOWN']),
          userMessagePolicy: z.string().min(5).max(240),
          rollsBackOptimisticState: z.boolean(),
          recoveryOptions: z.array(InteractionRecoveryOptionSchema).min(1),
        })
        .strict(),
    ),
    stateVisibility: z
      .object({
        visualCue: z.string().min(3).max(200),
        semanticStateAttribute: z.string().min(2).max(120),
        nonColorOnly: z.literal(true),
        distinguishesAcceptedPendingCompleted: z.boolean(),
        focusRemainsLogical: z.boolean(),
      })
      .strict(),
    stateTransitions: z.array(UxInteractionStateSchema).min(2),
    successCriteria: z.array(z.string().min(3).max(240)).min(1),
    failureCriteria: z.array(z.string().min(3).max(240)).min(1),
    designSystemRefs: z.array(z.string().min(1).max(100)),
    verificationScenarioIds: z.array(z.string().min(1).max(80)),
    evidenceStatus: InteractionEvidenceStatusSchema,
    dynamicOrThirdPartyCaveat: z.string().max(240).optional(),
  })
  .strict();
export type InteractionInventoryItem = z.infer<typeof InteractionInventoryItemSchema>;

export const InteractionActionObservationSchema = z
  .object({
    interactionId: z.string().regex(/^IX-[A-Z0-9-]{3,60}$/),
    scenarioId: z.string().min(1).max(80),
    modality: InteractionModalitySchema,
    activated: z.boolean(),
    enabledAtActivation: z.boolean(),
    handlerExecuted: z.boolean(),
    intendedOperationStarted: z.boolean(),
    expectedStateChanged: z.boolean(),
    targetRecordIdExpected: z.string().max(80).optional(),
    targetRecordIdObserved: z.string().max(80).optional(),
    unrelatedStatePreserved: z.boolean(),
    consoleOnlyEffect: z.boolean(),
    fakeHrefHash: z.boolean(),
    reportedSuccessOnFailure: z.boolean(),
    fabricatedProgressDetected: z.boolean(),
    duplicateSubmissionOccurred: z.boolean(),
    overlayObstructed: z.boolean(),
    keyboardOperable: z.boolean(),
    focusRetainedOrRestored: z.boolean(),
    pendingTerminatedOnFailure: z.boolean(),
    recoverySucceeded: z.boolean(),
    userVisibleFeedbackVerified: z.boolean(),
    nonColorCuePresent: z.boolean(),
    observedOutcome: z.string().min(2).max(280),
    httpStatus: z.number().int().min(100).max(599).optional(),
    requestToken: z.number().int().nonnegative().optional(),
    activeToken: z.number().int().nonnegative().optional(),
    cancelledBeforeResolve: z.boolean().optional(),
  })
  .strict();
export type InteractionActionObservation = z.infer<typeof InteractionActionObservationSchema>;

export const InteractionFindingSchema = z
  .object({
    findingId: z.string().regex(/^IXF-[A-F0-9]{10}$/),
    interactionId: z.string().regex(/^IX-[A-Z0-9-]{3,60}$/),
    targetId: InteractionTargetIdSchema,
    defectKind: InteractionDefectKindSchema,
    severity: z.enum(['CRITICAL', 'HIGH', 'MEDIUM', 'LOW']),
    message: z.string().min(5).max(360),
    remediation: z.string().min(5).max(320),
    evidenceLayer: z.enum([
      'LAYER_A_STATIC',
      'LAYER_B_BROWSER_STRUCTURAL',
      'LAYER_C_RUNTIME_BEHAVIOR',
    ]),
  })
  .strict();
export type InteractionFinding = z.infer<typeof InteractionFindingSchema>;

export const InteractionIntelligenceReportSchema = z
  .object({
    $schema: z
      .literal('https://schemas.uiforge.dev/v1/interaction-intelligence.json')
      .default('https://schemas.uiforge.dev/v1/interaction-intelligence.json'),
    contractVersion: z.literal('1.0.0').default('1.0.0'),
    reportId: z.string().regex(/^IXR-[A-F0-9]{12}$/),
    reportHash: z.string().regex(/^[a-f0-9]{64}$/),
    engineVersion: z.string().min(1),
    uxArchitectureId: z.string().regex(/^UXA-[A-F0-9]{12}$/),
    uxArchitectureHash: z.string().regex(/^[a-f0-9]{64}$/),
    specificationRevision: z.number().int().positive(),
    status: z.enum([
      'PASS',
      'PASS_WITH_CONDITIONS',
      'FAIL',
      'BLOCKED',
      'CONCEPTUAL_ONLY',
      'UNVERIFIED',
    ]),
    targetCoverage: z.record(
      InteractionTargetIdSchema,
      z
        .object({
          status: z.enum([
            'PASS',
            'PARTIAL',
            'FAIL',
            'BLOCKED',
            'NOT_APPLICABLE_WITH_JUSTIFICATION',
            'UNVERIFIED',
          ]),
          summary: z.string().min(5).max(320),
        })
        .strict(),
    ),
    interactions: z.array(InteractionInventoryItemSchema).max(500),
    observationsEvaluated: z.number().int().nonnegative(),
    runtimeVerifiedCount: z.number().int().nonnegative(),
    conceptualOnlyCount: z.number().int().nonnegative(),
    failedCount: z.number().int().nonnegative(),
    findings: z.array(InteractionFindingSchema).max(500),
    stateMachineChecks: z
      .object({
        scenariosEvaluated: z.number().int().nonnegative(),
        illegalTransitionsRejected: z.number().int().nonnegative(),
        staleTokensRejected: z.number().int().nonnegative(),
        futureTokensRejected: z.number().int().nonnegative(),
        postCancelRejected: z.number().int().nonnegative(),
        concurrentOpsVerified: z.boolean(),
        allInvariantsPassed: z.boolean(),
      })
      .strict(),
    limitations: z.array(z.string().min(10).max(360)).min(1),
    integrityNote: z.string().min(10).max(320),
  })
  .strict();
export type InteractionIntelligenceReport = z.infer<typeof InteractionIntelligenceReportSchema>;

// ============================================================================
// 53. ACCESSIBILITY ENGINEERING SCHEMA
//     (uiforge.contract.accessibility-engineering.v1)
// ============================================================================

export const WcagEpistemicClassSchema = z.enum([
  'WCAG_A_NORMATIVE',
  'WCAG_AA_NORMATIVE',
  'WCAG_AAA_ENHANCEMENT',
  'ARIA_APG_PATTERN',
  'ADVISORY_TECHNIQUE',
  'INTERNAL_POLICY',
  'CONTEXTUAL_RECOMMENDATION',
]);
export type WcagEpistemicClass = z.infer<typeof WcagEpistemicClassSchema>;

export const AccessibilityTargetIdSchema = z.enum([
  'PH11.3-01',
  'PH11.3-02',
  'PH11.3-03',
  'PH11.3-04',
  'PH11.3-05',
  'PH11.3-06',
  'PH11.3-07',
  'PH11.3-08',
  'PH11.3-09',
  'PH11.3-10',
  'PH11.3-11',
]);
export type AccessibilityTargetId = z.infer<typeof AccessibilityTargetIdSchema>;

export const AccessibilityCheckStatusSchema = z.enum([
  'PASS',
  'PARTIAL',
  'FAIL',
  'BLOCKED',
  'UNVERIFIED',
  'MANUAL_REVIEW_PENDING',
  'NOT_APPLICABLE_WITH_JUSTIFICATION',
]);
export type AccessibilityCheckStatus = z.infer<typeof AccessibilityCheckStatusSchema>;

export const WcagApplicabilityEntrySchema = z
  .object({
    criterionId: z.string().regex(/^\d+\.\d+\.\d+$/),
    title: z.string().min(3).max(160),
    level: z.enum(['A', 'AA', 'AAA']),
    epistemicClass: WcagEpistemicClassSchema,
    applicable: z.boolean(),
    applicabilityRationale: z.string().min(5).max(280),
    targetId: AccessibilityTargetIdSchema.optional(),
    automatedCoverage: z.enum(['FULL', 'PARTIAL', 'NONE']),
    manualReviewRequired: z.boolean(),
    status: AccessibilityCheckStatusSchema,
    evidenceIds: z.array(z.string().min(1).max(80)),
  })
  .strict();
export type WcagApplicabilityEntry = z.infer<typeof WcagApplicabilityEntrySchema>;

export const ContrastPairAuditSchema = z
  .object({
    pairId: z.string().min(2).max(80),
    theme: z.enum(['light', 'dark']),
    role: z.enum(['NORMAL_TEXT', 'LARGE_TEXT', 'NON_TEXT_UI', 'FOCUS_INDICATOR']),
    foreground: z.string().min(1).max(120),
    background: z.string().min(1).max(120),
    backgroundResolved: z.boolean(),
    requiredRatio: z.number().finite().positive(),
    measuredRatio: z.number().finite().nonnegative().optional(),
    exceptionNote: z.string().max(220).optional(),
    status: z.enum(['PASS', 'FAIL', 'UNVERIFIED', 'NOT_APPLICABLE_WITH_JUSTIFICATION']),
    epistemicClass: WcagEpistemicClassSchema,
  })
  .strict();
export type ContrastPairAudit = z.infer<typeof ContrastPairAuditSchema>;

export const AccessibilityEngineFindingSchema = z
  .object({
    findingId: z.string().regex(/^A11YF-[A-F0-9]{10}$/),
    targetId: AccessibilityTargetIdSchema.optional(),
    criterionId: z
      .string()
      .regex(/^\d+\.\d+\.\d+$/)
      .optional(),
    epistemicClass: WcagEpistemicClassSchema,
    severity: z.enum(['CRITICAL', 'SERIOUS', 'MODERATE', 'MINOR', 'INFO']),
    ruleCode: z.string().min(2).max(80),
    subjectId: z.string().min(1).max(100),
    message: z.string().min(5).max(360),
    remediation: z.string().min(5).max(320),
    requiresHumanReview: z.boolean(),
  })
  .strict();
export type AccessibilityEngineFinding = z.infer<typeof AccessibilityEngineFindingSchema>;

export const AccessibilityEngineeringReportSchema = z
  .object({
    $schema: z
      .literal('https://schemas.uiforge.dev/v1/accessibility-engineering.json')
      .default('https://schemas.uiforge.dev/v1/accessibility-engineering.json'),
    contractVersion: z.literal('1.0.0').default('1.0.0'),
    reportId: z.string().regex(/^A11YR-[A-F0-9]{12}$/),
    reportHash: z.string().regex(/^[a-f0-9]{64}$/),
    engineVersion: z.string().min(1),
    uxArchitectureId: z.string().regex(/^UXA-[A-F0-9]{12}$/),
    uxArchitectureHash: z.string().regex(/^[a-f0-9]{64}$/),
    interactionReportId: z
      .string()
      .regex(/^IXR-[A-F0-9]{12}$/)
      .optional(),
    targetStandard: z.literal('WCAG_2_2_AA'),
    overallStatus: AccessibilityCheckStatusSchema,
    wcagConformanceClaimed: z.literal(false),
    conformanceDisclaimer: z.string().min(10).max(360),
    targetCoverage: z.record(
      AccessibilityTargetIdSchema,
      z
        .object({
          status: AccessibilityCheckStatusSchema,
          normativeReferences: z.array(z.string().min(1)),
          summary: z.string().min(5).max(320),
          manualReviewRequired: z.boolean(),
        })
        .strict(),
    ),
    wcagApplicability: z.array(WcagApplicabilityEntrySchema).min(15),
    semanticHtml: z
      .object({
        preferredLandmarks: z.array(z.string().min(1)),
        detectedIssues: z.array(AccessibilityEngineFindingSchema),
        status: AccessibilityCheckStatusSchema,
      })
      .strict(),
    keyboardNavigation: z
      .object({
        positiveTabindexBanned: z.literal(true),
        skipLinkRequired: z.boolean(),
        tabOrderRule: z.string().min(5).max(260),
        status: AccessibilityCheckStatusSchema,
      })
      .strict(),
    focusVisibility: z
      .object({
        focusNotObscuredMinRequired: z.literal(true),
        focusAppearanceAaaNote: z.string().min(5).max(240),
        stickyOverlayClearanceRequired: z.boolean(),
        themesChecked: z.array(z.enum(['light', 'dark'])),
        status: AccessibilityCheckStatusSchema,
      })
      .strict(),
    accessibleNames: z
      .object({
        labelInNameRequired: z.literal(true),
        iconOnlyControlsRequireName: z.literal(true),
        detectedIssues: z.array(AccessibilityEngineFindingSchema),
        status: AccessibilityCheckStatusSchema,
      })
      .strict(),
    contrast: z
      .object({
        exactUnroundedComparison: z.literal(true),
        pairs: z.array(ContrastPairAuditSchema),
        unresolvedBackgroundCount: z.number().int().nonnegative(),
        failingPairCount: z.number().int().nonnegative(),
        status: AccessibilityCheckStatusSchema,
      })
      .strict(),
    screenReaderCompatibility: z
      .object({
        accessibilityTreeNotScreenReaderNote: z.string().min(10).max(280),
        liveRegionPolicy: z.string().min(5).max(260),
        manualScreenReaderStatus: z.enum(['MANUAL_REVIEW_PENDING', 'PASSED', 'FAILED', 'BLOCKED']),
        status: AccessibilityCheckStatusSchema,
      })
      .strict(),
    formAccessibility: z
      .object({
        redundantEntryChecked: z.boolean(),
        accessibleAuthChecked: z.boolean(),
        detectedIssues: z.array(AccessibilityEngineFindingSchema),
        status: AccessibilityCheckStatusSchema,
      })
      .strict(),
    errorIdentification: z
      .object({
        textIdentifiedNotColorOnly: z.literal(true),
        errorSummaryMode: z.enum(['REQUIRED_MULTI_FIELD', 'CONTEXTUAL', 'NOT_APPLICABLE']),
        status: AccessibilityCheckStatusSchema,
      })
      .strict(),
    modalFocusManagement: z
      .object({
        applicable: z.boolean(),
        lifecycleChecklist: z.array(z.string().min(5).max(220)),
        ariaModalAloneInsufficient: z.literal(true),
        status: AccessibilityCheckStatusSchema,
      })
      .strict(),
    reducedMotion: z
      .object({
        mode: z.enum(['STANDARD', 'REDUCED', 'ZERO_MOTION']),
        sc233IsAaaNote: z.string().min(10).max(260),
        preservesFunctionalStateFeedback: z.literal(true),
        status: AccessibilityCheckStatusSchema,
      })
      .strict(),
    touchTargets: z
      .object({
        aaMinimumCssPx: z.literal(24),
        aaaOrTouchRecommendedCssPx: z.literal(44),
        aaPolicyNote: z.string().min(10).max(260),
        measuredFailures: z.number().int().nonnegative(),
        status: AccessibilityCheckStatusSchema,
      })
      .strict(),
    findings: z.array(AccessibilityEngineFindingSchema),
    limitations: z.array(z.string().min(10).max(360)).min(1),
    integrityNote: z.string().min(10).max(320),
  })
  .strict();
export type AccessibilityEngineeringReport = z.infer<typeof AccessibilityEngineeringReportSchema>;

// ============================================================================
// 54. AUTOMATED & MANUAL UX VERIFICATION SCHEMA
//     (uiforge.contract.ux-verification.v1)
// ============================================================================

export const UxVerificationLayerSchema = z.enum([
  'LAYER_A_STATIC',
  'LAYER_B_BROWSER_STRUCTURAL',
  'LAYER_C_RUNTIME_BEHAVIOR',
  'LAYER_D_AUTOMATED_A11Y',
  'LAYER_E_HUMAN_MANUAL',
]);
export type UxVerificationLayer = z.infer<typeof UxVerificationLayerSchema>;

export const UxVerificationTargetIdSchema = z.enum([
  'PH11.4-01',
  'PH11.4-02',
  'PH11.4-03',
  'PH11.4-04',
  'PH11.4-05',
  'PH11.4-06',
  'PH11.4-07',
  'PH11.4-08',
]);
export type UxVerificationTargetId = z.infer<typeof UxVerificationTargetIdSchema>;

export const UxManualReviewStatusSchema = z.enum([
  'NOT_REQUIRED_WITH_JUSTIFICATION',
  'PENDING',
  'PASSED',
  'FAILED',
  'BLOCKED',
  'NEEDS_RETEST',
]);
export type UxManualReviewStatus = z.infer<typeof UxManualReviewStatusSchema>;

export const UxManualReviewItemSchema = z
  .object({
    reviewId: z.string().regex(/^MREV-[A-Z0-9-]{3,60}$/),
    targetId: UxVerificationTargetIdSchema,
    category: z.enum([
      'KEYBOARD_JOURNEY',
      'SCREEN_READER',
      'FOCUS_ORDER',
      'FORM_USABILITY',
      'DYNAMIC_ANNOUNCEMENTS',
      'ZOOM_REFLOW_SPACING',
    ]),
    pageId: z.string().min(1).max(80),
    journeyId: z.string().max(80).optional(),
    requiredEnvironment: z.string().min(3).max(200),
    assistiveTech: z.string().max(120).optional(),
    startingState: z.string().min(3).max(200),
    steps: z.array(z.string().min(5).max(260)).min(1),
    expectedOutcome: z.string().min(5).max(260),
    observationsToRecord: z.array(z.string().min(3).max(200)).min(1),
    passCondition: z.string().min(5).max(240),
    failCondition: z.string().min(5).max(240),
    standardRefs: z.array(z.string().min(1).max(80)).min(1),
    requiredEvidence: z.array(z.string().min(3).max(160)).min(1),
    sourceRevisionHash: z.string().regex(/^[a-f0-9]{64}$/),
    reviewerAuthority: z.string().max(160).optional(),
    reviewerKind: z.enum(['HUMAN_REVIEWER', 'ASSISTED_AGENT_NOT_INDEPENDENT']).optional(),
    reviewDate: z.string().max(40).optional(),
    observedOutput: z.string().max(600).optional(),
    evidenceRef: z.string().max(160).optional(),
    status: UxManualReviewStatusSchema,
    notRequiredJustification: z.string().max(260).optional(),
  })
  .strict();
export type UxManualReviewItem = z.infer<typeof UxManualReviewItemSchema>;

export const UxAxeStateScanSchema = z
  .object({
    stateLabel: z.string().min(1).max(100),
    theme: z.enum(['light', 'dark']),
    viewportWidth: z.number().int().min(200).max(4096),
    status: z.enum(['EXECUTED', 'SKIPPED', 'FAILED', 'NOT_INSTALLED', 'EMPTY_DOCUMENT', 'INVALID']),
    axeVersion: z.string().max(40).optional(),
    ruleTags: z.array(z.string().min(1)),
    excludedRules: z.array(
      z
        .object({
          ruleId: z.string().min(1).max(80),
          justification: z.string().min(5).max(240),
          authorized: z.boolean(),
        })
        .strict(),
    ),
    passes: z.number().int().nonnegative(),
    violations: z.number().int().nonnegative(),
    violationRuleIds: z.array(z.string().min(1)),
    incomplete: z.number().int().nonnegative(),
    inapplicable: z.number().int().nonnegative(),
    auditedNodeCount: z.number().int().nonnegative(),
    sourceContentHash: z.string().regex(/^[a-f0-9]{64}$/),
  })
  .strict();
export type UxAxeStateScan = z.infer<typeof UxAxeStateScanSchema>;

export const UxLatencySampleSchema = z
  .object({
    label: z.string().min(1).max(100),
    sampleCount: z.number().int().positive(),
    timeToAckMs: z.number().finite().nonnegative(),
    timeToStateChangeMs: z.number().finite().nonnegative(),
    taskCompletionMs: z.number().finite().nonnegative(),
    environmentNote: z.string().min(3).max(200),
    measurementKind: z.literal('LAB_SYNTHETIC'),
  })
  .strict();
export type UxLatencySample = z.infer<typeof UxLatencySampleSchema>;

export const UxPlaywrightScenarioRunSchema = z
  .object({
    scenarioId: z.string().min(2).max(80),
    journeyId: z.string().max(80).optional(),
    sourceContentHash: z.string().regex(/^[a-f0-9]{64}$/),
    verificationPolicyVersion: z.string().min(1).max(40),
    browserName: z.string().min(1).max(60),
    browserVersion: z.string().min(1).max(60),
    viewportWidth: z.number().int().min(200).max(4096),
    viewportHeight: z.number().int().min(120).max(4096),
    deviceScaleFactor: z.number().finite().positive().max(4),
    locale: z.string().min(2).max(20),
    direction: z.enum(['ltr', 'rtl']),
    theme: z.enum(['light', 'dark']),
    reducedMotion: z.boolean(),
    trustTier: z.enum(['CONTROLLED_UI_FIXTURE', 'UNTRUSTED_ISOLATED_REQUIRED']),
    sandboxExecuted: z.boolean(),
    status: z.enum(['PASSED', 'FAILED', 'BLOCKED', 'SKIPPED']),
    actionObservations: z.array(InteractionActionObservationSchema).max(500),
    consoleErrors: z.array(z.string().max(300)).max(200),
    pageErrors: z.array(z.string().max(300)).max(200),
    networkFailuresSimulated: z.number().int().nonnegative(),
    axeScans: z.array(UxAxeStateScanSchema).max(50),
    focusChecks: z
      .object({
        focusVisibleVerified: z.boolean(),
        focusNotObscuredVerified: z.boolean(),
        focusObscurationKind: z.enum(['NONE', 'PARTIAL', 'FULL', 'POINTER_INTERCEPTED']).optional(),
        focusOrderLogical: z.boolean(),
        modalTrapVerified: z.boolean().optional(),
        modalRestoreVerified: z.boolean().optional(),
        keyboardOnlyCompleted: z.boolean(),
      })
      .strict(),
    geometryChecks: z
      .object({
        minTargetWidthPx: z.number().finite().nonnegative(),
        minTargetHeightPx: z.number().finite().nonnegative(),
        targetSizeViolations: z.number().int().nonnegative(),
        horizontalOverflowAt320Px: z.boolean(),
        textResize200PercentClipped: z.boolean(),
        textSpacingOverrideClipped: z.boolean(),
        browserZoomDistinctNote: z.string().min(5).max(240),
      })
      .strict(),
    contrastChecks: z
      .object({
        failingPairs: z.number().int().nonnegative(),
        unresolvedPairs: z.number().int().nonnegative(),
      })
      .strict(),
    placeholderOnlyLabelCount: z.number().int().nonnegative().optional(),
    labelDiagnosticsNote: z.string().max(260).optional(),
    latencySamples: z.array(UxLatencySampleSchema).max(100),
    secretsRedacted: z.literal(true),
  })
  .strict();
export type UxPlaywrightScenarioRun = z.infer<typeof UxPlaywrightScenarioRunSchema>;

export const UxVerificationFindingSchema = z
  .object({
    findingId: z.string().regex(/^UXVF-[A-F0-9]{10}$/),
    layer: UxVerificationLayerSchema,
    checkId: z.string().min(2).max(80),
    standardOrPolicy: z.string().min(2).max(100),
    sourceRevisionHash: z.string().regex(/^[a-f0-9]{64}$/),
    subject: z.string().min(2).max(120),
    environment: z.string().min(2).max(120),
    expected: z.string().min(3).max(260),
    observed: z.string().min(3).max(260),
    result: z.enum(['PASS', 'FAIL', 'BLOCKED', 'INCOMPLETE', 'MANUAL_REVIEW_PENDING']),
    severity: z.enum(['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'INFO']),
    reproductionSteps: z.array(z.string().min(3).max(220)),
    evidenceRef: z.string().max(120).optional(),
    limitation: z.string().max(260).optional(),
    remediation: z.string().min(3).max(260),
  })
  .strict();
export type UxVerificationFinding = z.infer<typeof UxVerificationFindingSchema>;

export const UxVerificationReportSchema = z
  .object({
    $schema: z
      .literal('https://schemas.uiforge.dev/v1/ux-verification.json')
      .default('https://schemas.uiforge.dev/v1/ux-verification.json'),
    contractVersion: z.literal('1.0.0').default('1.0.0'),
    reportId: z.string().regex(/^UXVR-[A-F0-9]{12}$/),
    reportHash: z.string().regex(/^[a-f0-9]{64}$/),
    engineVersion: z.string().min(1),
    verificationPolicyVersion: z.string().min(1),
    sourceRevisionHash: z.string().regex(/^[a-f0-9]{64}$/),
    uxArchitectureId: z.string().regex(/^UXA-[A-F0-9]{12}$/),
    interactionReportId: z.string().regex(/^IXR-[A-F0-9]{12}$/),
    accessibilityReportId: z.string().regex(/^A11YR-[A-F0-9]{12}$/),
    targetCoverage: z.record(
      UxVerificationTargetIdSchema,
      z
        .object({
          status: z.enum([
            'PASS',
            'PARTIAL',
            'FAIL',
            'BLOCKED',
            'MANUAL_REVIEW_PENDING',
            'NOT_APPLICABLE_WITH_JUSTIFICATION',
            'UNVERIFIED',
          ]),
          summary: z.string().min(5).max(320),
        })
        .strict(),
    ),
    layersExecuted: z.array(UxVerificationLayerSchema),
    axeVerificationSummary: z
      .object({
        scansExecuted: z.number().int().nonnegative(),
        scansSkippedOrInvalid: z.number().int().nonnegative(),
        totalViolations: z.number().int().nonnegative(),
        totalIncomplete: z.number().int().nonnegative(),
        axeVersionsObserved: z.array(z.string().min(1)),
        unauthorizedExclusions: z.number().int().nonnegative(),
      })
      .strict(),
    playwrightRuns: z.array(UxPlaywrightScenarioRunSchema).max(100),
    manualReviewPacket: z.array(UxManualReviewItemSchema).max(100),
    manualReviewSummary: z
      .object({
        totalRequired: z.number().int().nonnegative(),
        pending: z.number().int().nonnegative(),
        passed: z.number().int().nonnegative(),
        failed: z.number().int().nonnegative(),
        blocked: z.number().int().nonnegative(),
        needsRetest: z.number().int().nonnegative(),
      })
      .strict(),
    findings: z.array(UxVerificationFindingSchema).max(500),
    status: z.enum(['PASS', 'PASS_WITH_MANUAL_PENDING', 'FAIL', 'BLOCKED', 'INCOMPLETE_EVIDENCE']),
    limitations: z.array(z.string().min(10).max(360)).min(1),
    integrityNote: z.string().min(10).max(320),
  })
  .strict();
export type UxVerificationReport = z.infer<typeof UxVerificationReportSchema>;

// ============================================================================
// 55. FUNCTIONAL UX SCORE SCHEMA
//     (uiforge.contract.functional-ux-score.v1)
// ============================================================================

export const FunctionalUxDimensionKeySchema = z.enum([
  'CRITICAL_JOURNEY_COMPLETION',
  'MEANINGFUL_ACTION_CORRECTNESS',
  'INTERACTION_STATE_CORRECTNESS',
  'KEYBOARD_AND_MODALITY',
  'ACCESSIBILITY_BEHAVIOR',
  'FEEDBACK_CLARITY_VISIBILITY',
  'FAILURE_RECOVERY_RESILIENCE',
  'RESPONSIVE_INTERACTION_QUALITY',
  'RESPONSIVENESS_AND_RELIABILITY',
]);
export type FunctionalUxDimensionKey = z.infer<typeof FunctionalUxDimensionKeySchema>;

export const FunctionalUxDimensionScoreSchema = z
  .object({
    dimension: FunctionalUxDimensionKeySchema,
    weight: z.number().finite().min(0).max(1),
    score: z.number().finite().min(0).max(100).optional(),
    status: z.enum(['VERIFIED', 'PARTIAL', 'UNVERIFIED', 'NOT_APPLICABLE_WITH_JUSTIFICATION']),
    numerator: z.number().int().nonnegative(),
    denominator: z.number().int().nonnegative(),
    rationale: z.string().min(5).max(360),
    evidenceRefs: z.array(z.string().min(1).max(100)),
  })
  .strict();
export type FunctionalUxDimensionScore = z.infer<typeof FunctionalUxDimensionScoreSchema>;

export const FunctionalUxBlockerSchema = z
  .object({
    blockerId: z.string().min(2).max(80),
    rootCauseKey: z.string().min(2).max(100),
    affectedInstanceCount: z.number().int().positive(),
    affectedJourneyIds: z.array(z.string().min(1).max(80)),
    severity: z.enum(['CRITICAL', 'HIGH']),
    standardOrPolicy: z.string().min(2).max(100),
    reason: z.string().min(5).max(360),
    remediation: z.string().min(5).max(320),
    autoRepairSafe: z.boolean(),
    requiresHumanReview: z.boolean(),
    retestScope: z.string().min(3).max(200),
  })
  .strict();
export type FunctionalUxBlocker = z.infer<typeof FunctionalUxBlockerSchema>;

export const FunctionalUxCoverageSchema = z
  .object({
    discoveredInteractiveElements: z.number().int().nonnegative(),
    applicableInteractions: z.number().int().nonnegative(),
    verifiedInteractions: z.number().int().nonnegative(),
    failedInteractions: z.number().int().nonnegative(),
    blockedInteractions: z.number().int().nonnegative(),
    unverifiedInteractions: z.number().int().nonnegative(),
    notApplicableWithJustification: z.number().int().nonnegative(),
    criticalJourneysTotal: z.number().int().nonnegative(),
    criticalJourneysPassed: z.number().int().nonnegative(),
    stateTransitionsCovered: z.number().int().nonnegative(),
    failureBranchesCovered: z.number().int().nonnegative(),
    recoveryPathsCovered: z.number().int().nonnegative(),
    automatedA11yScansExecuted: z.number().int().nonnegative(),
    manualReviewsRequired: z.number().int().nonnegative(),
    manualReviewsCompleted: z.number().int().nonnegative(),
    browserEnvironments: z.array(z.string().min(1)),
  })
  .strict();
export type FunctionalUxCoverage = z.infer<typeof FunctionalUxCoverageSchema>;

export const FunctionalUxScoreReportSchema = z
  .object({
    $schema: z
      .literal('https://schemas.uiforge.dev/v1/functional-ux-score.json')
      .default('https://schemas.uiforge.dev/v1/functional-ux-score.json'),
    contractVersion: z.literal('1.0.0').default('1.0.0'),
    reportId: z.string().regex(/^FUXR-[A-F0-9]{12}$/),
    reportHash: z.string().regex(/^[a-f0-9]{64}$/),
    engineVersion: z.string().min(1),
    uxArchitectureId: z.string().regex(/^UXA-[A-F0-9]{12}$/),
    interactionReportId: z.string().regex(/^IXR-[A-F0-9]{12}$/),
    accessibilityReportId: z.string().regex(/^A11YR-[A-F0-9]{12}$/),
    verificationReportId: z.string().regex(/^UXVR-[A-F0-9]{12}$/),
    scoringProfileId: z.string().min(2).max(80),
    scoringIsInternalRubricDisclaimer: z.string().min(10).max(320),
    // Strictly separated readiness facets (never merged into one opaque score!)
    architecturalCompletenessScore: z.number().finite().min(0).max(100),
    runtimeFunctionalQualityScore: z.number().finite().min(0).max(100).optional(),
    confirmedSubsetScore: z.number().finite().min(0).max(100).optional(),
    automatedA11yQualityStatus: z.enum(['PASS', 'FAIL', 'INCOMPLETE', 'UNVERIFIED']),
    manualReviewStatus: z.enum(['PASSED', 'FAILED', 'PENDING', 'BLOCKED', 'NOT_REQUIRED']),
    coverageConfidence: z.enum(['HIGH', 'MEDIUM', 'LOW', 'CONCEPTUAL_ONLY']),
    releaseStatus: z.enum([
      'READY',
      'READY_WITH_LIMITATIONS',
      'MANUAL_REVIEW_PENDING',
      'INCOMPLETE',
      'BLOCKED',
    ]),
    combinedCompletionGate: z
      .object({
        implementationComplete: z.boolean(),
        functionalInteractionCorrect: z.boolean(),
        automatedA11yVerified: z.boolean(),
        manualA11yVerified: z.boolean(),
        criticalJourneyEvidenceComplete: z.boolean(),
        passed: z.boolean(),
        blockingReasons: z.array(z.string().min(5).max(320)),
      })
      .strict(),
    dimensions: z.array(FunctionalUxDimensionScoreSchema).length(9),
    coverage: FunctionalUxCoverageSchema,
    nonCompensableBlockers: z.array(FunctionalUxBlockerSchema),
    duplicateEvidenceDropped: z.number().int().nonnegative(),
    latencySummary: z
      .object({
        samplesMeasured: z.number().int().nonnegative(),
        medianTimeToAckMs: z.number().finite().nonnegative().optional(),
        medianStateChangeMs: z.number().finite().nonnegative().optional(),
        medianTaskCompletionMs: z.number().finite().nonnegative().optional(),
        labOnlyDisclaimer: z.string().min(10).max(260),
      })
      .strict(),
    limitations: z.array(z.string().min(10).max(360)).min(1),
    integrityNote: z.string().min(10).max(320),
  })
  .strict();
export type FunctionalUxScoreReport = z.infer<typeof FunctionalUxScoreReportSchema>;

// ============================================================================
// 56. AGENT CAPABILITY & DETECTION SCHEMA
//     (uiforge.contract.agent-capability.v1)
// ============================================================================

export const AgentIdSchema = z.enum(['opencode', 'claude-code', 'codex', 'generic-mcp']);
export type AgentId = z.infer<typeof AgentIdSchema>;

export const AgentCapabilityIdSchema = z.enum([
  'SKILLS',
  'RULES',
  'MCP',
  'COMMANDS',
  'PROJECT_CONTEXT',
  'BROWSER',
  'FILE_OPERATIONS',
  'HOOKS',
]);
export type AgentCapabilityId = z.infer<typeof AgentCapabilityIdSchema>;

export const AgentCapabilityStateSchema = z.enum([
  'SUPPORTED',
  'UNSUPPORTED',
  'UNKNOWN',
  'AVAILABLE',
  'DISABLED',
  'BLOCKED_BY_PERMISSION',
  'BLOCKED_BY_CONFIGURATION',
  'REQUIRES_AUTHORIZATION',
  'VERSION_INCOMPATIBLE',
  'DOCUMENTED_ONLY',
  'RUNTIME_VERIFIED',
]);
export type AgentCapabilityState = z.infer<typeof AgentCapabilityStateSchema>;

export const AgentCompatibilityDocSourceSchema = z
  .object({
    agentId: AgentIdSchema,
    versionRange: z.string().min(1).max(80),
    url: z.string().url().max(300),
    section: z.string().min(2).max(160),
    verifiedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    scope: z.enum(['PROJECT', 'USER', 'BOTH', 'PROTOCOL']),
    syntaxFormat: z.enum(['JSON', 'JSONC', 'TOML', 'MARKDOWN_YAML', 'MARKDOWN', 'STDIO_CLI']),
    capabilityImplications: z.string().min(5).max(300),
    knownRestrictions: z.array(z.string().min(3).max(240)).max(20),
    verificationMethod: z.enum([
      'OFFICIAL_DOCS',
      'CLI_HELP_PROBE',
      'PROTOCOL_TEST',
      'LIVE_RUNTIME_PROBE',
      'UNVERIFIED',
    ]),
    confidence: z.enum(['HIGH', 'MEDIUM', 'LOW', 'UNVERIFIED']),
  })
  .strict();
export type AgentCompatibilityDocSource = z.infer<typeof AgentCompatibilityDocSourceSchema>;

export const AgentCapabilityEntrySchema = z
  .object({
    capabilityId: AgentCapabilityIdSchema,
    declaredSupport: AgentCapabilityStateSchema,
    effectiveAvailability: AgentCapabilityStateSchema,
    agentVersion: z.string().min(1).max(80),
    scope: z.enum(['PROJECT', 'USER', 'BOTH', 'NONE']),
    detectionMethod: z.enum([
      'OFFICIAL_SPEC',
      'CLI_PROBE',
      'CONFIG_INSPECTION',
      'MCP_PROBE',
      'STATIC_FALLBACK',
      'NOT_PROBED',
    ]),
    evidenceSource: z.string().min(3).max(260),
    runtimeVerificationStatus: z.enum([
      'RUNTIME_VERIFIED',
      'DOCUMENTED_ONLY',
      'UNVERIFIED',
      'UNSUPPORTED',
      'BLOCKED',
    ]),
    requiredPermissions: z.array(z.string().min(2).max(120)).max(20),
    limitations: z.array(z.string().min(3).max(240)).max(20),
    verifiedAt: z.string().min(1).max(40),
  })
  .strict();
export type AgentCapabilityEntry = z.infer<typeof AgentCapabilityEntrySchema>;

export const AgentCapabilitiesSchema = z
  .object({
    $schema: z
      .literal('https://schemas.uiforge.dev/v1/agent-capabilities.json')
      .default('https://schemas.uiforge.dev/v1/agent-capabilities.json'),
    contractVersion: z.literal('1.0.0').default('1.0.0'),
    agentId: AgentIdSchema,
    installedVersion: z.string().min(1).max(80),
    supportedVersionRange: z.string().min(1).max(80),
    versionStatus: z.enum([
      'TESTED_EXACT',
      'DOCUMENTED_SUPPORTED',
      'EXPECTED_UNVERIFIED',
      'KNOWN_INCOMPATIBLE',
      'UNKNOWN',
      'MIGRATION_REQUIRED',
    ]),
    entries: z.record(AgentCapabilityIdSchema, AgentCapabilityEntrySchema),
    fileOperationDetails: z
      .object({
        read: z.boolean(),
        write: z.boolean(),
        create: z.boolean(),
        rename: z.boolean(),
        delete: z.boolean(),
        applyPatch: z.boolean(),
        workspaceRestricted: z.boolean(),
      })
      .strict(),
    browserMode: z.enum([
      'NATIVE_BROWSER',
      'AUTHORIZED_TOOL',
      'UIFORGE_ADAPTER',
      'NO_BROWSER_ACCESS',
    ]),
    mcpTransportsSupported: z.array(z.enum(['stdio', 'streamable-http', 'sse'])).max(5),
  })
  .strict();
export type AgentCapabilities = z.infer<typeof AgentCapabilitiesSchema>;

export const AgentDetectionResultSchema = z
  .object({
    agentId: AgentIdSchema,
    installed: z.boolean(),
    executablePath: z.string().max(400).optional(),
    version: z.string().max(80).optional(),
    platform: z.enum(['win32', 'linux', 'darwin', 'other']),
    multipleInstallations: z.array(z.string().max(400)).max(10),
    projectConfigPaths: z.array(z.string().max(400)).max(20),
    userConfigPaths: z.array(z.string().max(400)).max(20),
    detectionState: z.enum([
      'DETECTED',
      'NOT_INSTALLED',
      'VERSION_UNSUPPORTED',
      'PERMISSION_DENIED',
      'TIMEOUT',
      'INVALID_CONFIG',
      'MALFORMED_VERSION_OUTPUT',
      'NOT_APPLICABLE',
    ]),
    diagnostics: z.array(z.string().min(2).max(320)).max(30),
    probedAt: z.string().min(1).max(40),
  })
  .strict();
export type AgentDetectionResult = z.infer<typeof AgentDetectionResultSchema>;

// ============================================================================
// 57. AGENT INSTALLATION, OWNERSHIP & VALIDATION SCHEMA
//     (uiforge.contract.agent-installation.v1)
// ============================================================================

export const InstallScopeSchema = z.enum(['PROJECT', 'USER']);
export type InstallScope = z.infer<typeof InstallScopeSchema>;

export const OwnershipArtifactKindSchema = z.enum([
  'SKILL',
  'RULE_BLOCK',
  'MCP_ENTRY',
  'COMMAND',
  'MANIFEST',
  'CONFIG_FILE',
  'HOOK',
]);
export type OwnershipArtifactKind = z.infer<typeof OwnershipArtifactKindSchema>;

export const OwnershipEntrySchema = z
  .object({
    artifactId: z.string().min(2).max(120),
    kind: OwnershipArtifactKindSchema,
    agentId: AgentIdSchema,
    scope: InstallScopeSchema,
    relativePath: z.string().min(1).max(400),
    installedVersion: z.string().min(1).max(40),
    installedContentHash: z.string().regex(/^[a-f0-9]{64}$/),
    canonicalContentHash: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
    owner: z.literal('uiforge'),
    agentVersionAtInstall: z.string().min(1).max(80),
    backupPath: z.string().max(400).optional(),
    provenanceNote: z.string().min(3).max(240),
  })
  .strict();
export type OwnershipEntry = z.infer<typeof OwnershipEntrySchema>;

export const OwnershipManifestSchema = z
  .object({
    $schema: z
      .literal('https://schemas.uiforge.dev/v1/agent-ownership-manifest.json')
      .default('https://schemas.uiforge.dev/v1/agent-ownership-manifest.json'),
    manifestVersion: z.literal('1.0.0').default('1.0.0'),
    agentId: AgentIdSchema,
    scope: InstallScopeSchema,
    authorizedRoot: z.string().min(1).max(400),
    entries: z.array(OwnershipEntrySchema).max(500),
    updatedAt: z.string().min(1).max(40),
  })
  .strict();
export type OwnershipManifest = z.infer<typeof OwnershipManifestSchema>;

export const InstallConflictSchema = z
  .object({
    conflictId: z.string().min(2).max(80),
    kind: z.enum([
      'FILE_COLLISION',
      'USER_MODIFIED_ARTIFACT',
      'MCP_SERVER_COLLISION',
      'RULE_CONFLICT',
      'COMMAND_COLLISION',
      'SCOPE_CONFLICT',
      'ALTERNATIVE_INSTALL',
      'SYMLINK_DETECTED',
      'STALE_PLAN_HASH',
      'STALE_MANIFEST',
      'UNSUPPORTED_MIGRATION',
      'MALFORMED_CONFIG',
    ]),
    targetPath: z.string().min(1).max(400),
    severity: z.enum(['BLOCKING', 'WARNING']),
    message: z.string().min(5).max(320),
    resolutionOptions: z.array(z.string().min(3).max(200)).min(1).max(6),
  })
  .strict();
export type InstallConflict = z.infer<typeof InstallConflictSchema>;

export const InstallOperationSchema = z
  .object({
    opId: z.string().min(2).max(80),
    action: z.enum(['CREATE', 'UPDATE', 'MERGE', 'DELETE', 'SKIP', 'BACKUP']),
    kind: OwnershipArtifactKindSchema,
    artifactId: z.string().min(2).max(120),
    targetPath: z.string().min(1).max(400),
    expectedPreconditionHash: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
    nextContentHash: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
    requiresAuthorization: z.boolean(),
    ownershipStatus: z.enum(['NEW_UIFORGE', 'OWNED_CLEAN', 'USER_MODIFIED', 'UNOWNED_EXISTING']),
    description: z.string().min(3).max(280),
  })
  .strict();
export type InstallOperation = z.infer<typeof InstallOperationSchema>;

export const InstallPlanSchema = z
  .object({
    planId: z.string().regex(/^IPL-[A-F0-9]{12}$/),
    planHash: z.string().regex(/^[a-f0-9]{64}$/),
    agentId: AgentIdSchema,
    scope: InstallScopeSchema,
    authorizedRoot: z.string().min(1).max(400),
    mode: z.enum(['INSTALL', 'UPDATE', 'REPAIR', 'UNINSTALL']),
    dryRun: z.boolean(),
    operations: z.array(InstallOperationSchema).max(500),
    conflicts: z.array(InstallConflictSchema).max(200),
    requiredPermissions: z.array(z.string().min(2).max(120)).max(20),
    configMergeLimitations: z.array(z.string().min(3).max(260)).max(10),
    valid: z.boolean(),
  })
  .strict();
export type InstallPlan = z.infer<typeof InstallPlanSchema>;

export const InstallTransactionResultSchema = z
  .object({
    planId: z.string().regex(/^IPL-[A-F0-9]{12}$/),
    agentId: AgentIdSchema,
    scope: InstallScopeSchema,
    status: z.enum([
      'DRY_RUN_ONLY',
      'APPLIED',
      'NO_OP_IDEMPOTENT',
      'BLOCKED_CONFLICT',
      'BLOCKED_UNAUTHORIZED',
      'PARTIAL_FAILURE_ROLLED_BACK',
      'PARTIAL_FAILURE_MANUAL_RECOVERY_REQUIRED',
      'FAILED',
    ]),
    appliedOpIds: z.array(z.string()).max(500),
    skippedOpIds: z.array(z.string()).max(500),
    failedOpIds: z.array(z.string()).max(500),
    rolledBackOpIds: z.array(z.string()).max(500),
    backupsCreated: z.array(z.string().max(400)).max(200),
    diagnostics: z.array(z.string().min(2).max(320)).max(100),
    recoveryInstructions: z.array(z.string().min(3).max(280)).max(20),
    manifestHash: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
  })
  .strict();
export type InstallTransactionResult = z.infer<typeof InstallTransactionResultSchema>;

export const IntegrationValidationReportSchema = z
  .object({
    agentId: AgentIdSchema,
    scope: InstallScopeSchema,
    versionDetected: z.string().max(80).optional(),
    valid: z.boolean(),
    integrityStatus: z.enum(['CLEAN', 'DRIFT_DETECTED', 'MISSING', 'CONFLICT', 'INVALID']),
    evidenceLevelAchieved: z.enum(['LEVEL_1', 'LEVEL_2', 'LEVEL_3', 'LEVEL_4', 'LEVEL_5']),
    nativeRuntimeVerified: z.boolean(),
    checks: z
      .array(
        z
          .object({
            checkId: z.string().min(2).max(80),
            status: z.enum(['PASS', 'FAIL', 'WARN', 'UNVERIFIED', 'NOT_APPLICABLE']),
            message: z.string().min(3).max(320),
          })
          .strict(),
      )
      .max(100),
    diagnostics: z.array(z.string().min(2).max(320)).max(50),
  })
  .strict();
export type IntegrationValidationReport = z.infer<typeof IntegrationValidationReportSchema>;

// ============================================================================
// 58. AGENT PROJECT CONTEXT SCHEMA
//     (uiforge.contract.agent-context.v1)
// ============================================================================

export const AgentProjectContextSchema = z
  .object({
    $schema: z
      .literal('https://schemas.uiforge.dev/v1/agent-context.json')
      .default('https://schemas.uiforge.dev/v1/agent-context.json'),
    contractVersion: z.literal('1.0.0').default('1.0.0'),
    contextHash: z.string().regex(/^[a-f0-9]{64}$/),
    projectRoot: z.string().min(1).max(400),
    framework: z.string().min(1).max(80),
    packageManager: z.string().min(1).max(40),
    stylingSystems: z.array(z.string().min(1).max(60)).max(20),
    importantSourceDirs: z.array(z.string().min(1).max(200)).max(50),
    componentSystems: z.array(z.string().min(1).max(80)).max(30),
    repositoryInstructionFiles: z.array(z.string().min(1).max(200)).max(30),
    brownfieldConstraints: z.array(z.string().min(3).max(240)).max(40),
    designSystemArtifacts: z.array(z.string().min(1).max(200)).max(40),
    uiforgeConfigPresent: z.boolean(),
    excludedPatterns: z.array(z.string().min(1).max(120)).max(40),
    truncated: z.boolean(),
    truncationNote: z.string().max(240).optional(),
    secretsRedacted: z.literal(true),
    analysisSourceHash: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
    collectedAt: z.string().min(1).max(40),
  })
  .strict();
export type AgentProjectContext = z.infer<typeof AgentProjectContextSchema>;

// ============================================================================
// 59. PORTABLE CANONICAL SKILL SCHEMA
//     (uiforge.contract.portable-skill.v1)
// ============================================================================

export const CanonicalSkillIdSchema = z.enum([
  'design-intelligence',
  'anti-generic-ui',
  'visual-hierarchy',
  'typography-engineering',
  'layout-engineering',
  'component-selection',
  'responsive-engineering',
  'accessibility-engineering',
  'existing-project-audit',
  'safe-refactoring',
  'frontend-implementation',
  'visual-quality-audit',
]);
export type CanonicalSkillId = z.infer<typeof CanonicalSkillIdSchema>;

export const PortableSkillMetadataSchema = z
  .object({
    skillId: CanonicalSkillIdSchema,
    version: z.string().regex(/^\d+\.\d+\.\d+$/),
    description: z.string().min(10).max(320),
    canonicalPath: z.string().min(5).max(240),
    contentHash: z.string().regex(/^[a-f0-9]{64}$/),
    mandatorySectionsFound: z.array(z.string().min(2).max(80)).max(15),
    referencedTools: z.array(z.string().min(2).max(80)).max(20),
    relatedSkills: z.array(CanonicalSkillIdSchema).max(12),
    stages: z.array(z.string().min(2).max(60)).max(12),
    estimatedBytes: z.number().int().positive(),
  })
  .strict();
export type PortableSkillMetadata = z.infer<typeof PortableSkillMetadataSchema>;

export const SkillRoutingDecisionSchema = z
  .object({
    taskIntent: z.string().min(2).max(400),
    selectedSkillIds: z.array(CanonicalSkillIdSchema).max(12),
    omittedSkillIds: z.array(CanonicalSkillIdSchema).max(12),
    rationales: z.record(CanonicalSkillIdSchema, z.string().min(5).max(240)),
    warnings: z.array(z.string().min(3).max(260)).max(30),
  })
  .strict();
export type SkillRoutingDecision = z.infer<typeof SkillRoutingDecisionSchema>;

export const RenderedSkillArtifactSchema = z
  .object({
    skillId: CanonicalSkillIdSchema,
    agentId: AgentIdSchema,
    targetRelativePath: z.string().min(5).max(300),
    canonicalHash: z.string().regex(/^[a-f0-9]{64}$/),
    renderedHash: z.string().regex(/^[a-f0-9]{64}$/),
    nativeFrontmatterFormat: z.enum([
      'OPENCODE_YAML',
      'CLAUDE_YAML',
      'CODEX_YAML',
      'PORTABLE_ONLY',
    ]),
    content: z.string().min(100).max(65_536),
  })
  .strict();
export type RenderedSkillArtifact = z.infer<typeof RenderedSkillArtifactSchema>;

// ============================================================================
// 60. AGENT COMPATIBILITY MATRIX SCHEMA
//     (uiforge.contract.agent-compatibility.v1)
// ============================================================================

export const CompatibilityDimensionSchema = z.enum([
  'INSTALLATION',
  'SKILL_DISCOVERY',
  'RULE_LOADING',
  'MCP_CONNECTIVITY',
  'TOOL_EXECUTION',
  'CONTEXT_HANDLING',
  'ERROR_HANDLING',
  'UPDATE_AND_UNINSTALL',
  'CONFLICT_DETECTION',
  'VERSION_COMPATIBILITY',
]);
export type CompatibilityDimension = z.infer<typeof CompatibilityDimensionSchema>;

export const EvidenceLevelSchema = z.enum([
  'LEVEL_1_OFFICIAL_DOCS',
  'LEVEL_2_STATIC_SCHEMA',
  'LEVEL_3_INSTALLER_LIFECYCLE',
  'LEVEL_4_MCP_PROTOCOL',
  'LEVEL_5_NATIVE_HOST_RUNTIME',
]);
export type EvidenceLevel = z.infer<typeof EvidenceLevelSchema>;

export const CompatibilityCheckRecordSchema = z
  .object({
    agentId: AgentIdSchema,
    dimension: CompatibilityDimensionSchema,
    agentVersion: z.string().min(1).max(80),
    platform: z.enum(['win32', 'linux', 'darwin', 'cross-platform']),
    scope: z.enum(['PROJECT', 'USER', 'PROTOCOL', 'NONE']),
    testMethod: z.string().min(3).max(200),
    evidenceLevel: EvidenceLevelSchema,
    status: z.enum([
      'PASS',
      'PARTIAL',
      'FAIL',
      'BLOCKED',
      'UNVERIFIED',
      'RUNTIME_VERIFICATION_PENDING',
      'NOT_APPLICABLE_WITH_JUSTIFICATION',
    ]),
    expected: z.string().min(3).max(240),
    observed: z.string().min(3).max(320),
    evidenceRef: z.string().min(2).max(240),
    limitations: z.array(z.string().min(3).max(240)).max(10),
  })
  .strict();
export type CompatibilityCheckRecord = z.infer<typeof CompatibilityCheckRecordSchema>;

export const AgentCompatibilityReportSchema = z
  .object({
    $schema: z
      .literal('https://schemas.uiforge.dev/v1/agent-compatibility.json')
      .default('https://schemas.uiforge.dev/v1/agent-compatibility.json'),
    contractVersion: z.literal('1.0.0').default('1.0.0'),
    reportId: z.string().regex(/^ACR-[A-F0-9]{12}$/),
    reportHash: z.string().regex(/^[a-f0-9]{64}$/),
    agentId: AgentIdSchema,
    agentVersion: z.string().min(1).max(80),
    checks: z.array(CompatibilityCheckRecordSchema).max(40),
    highestEvidenceLevel: EvidenceLevelSchema,
    nativeRuntimeComplete: z.boolean(),
    overallStatus: z.enum(['PASS', 'PARTIAL', 'FAIL', 'BLOCKED', 'RUNTIME_VERIFICATION_PENDING']),
    generatedAt: z.string().min(1).max(40),
  })
  .strict();
export type AgentCompatibilityReport = z.infer<typeof AgentCompatibilityReportSchema>;

// ============================================================================
// 61. INDEPENDENT LLM SDK SCHEMA
//     (uiforge.contract.llm-provider.v1)
// ============================================================================

export const ModelCapabilityStatusSchema = z.enum([
  'VERIFIED',
  'DECLARED',
  'UNSUPPORTED',
  'UNKNOWN',
]);
export type ModelCapabilityStatus = z.infer<typeof ModelCapabilityStatusSchema>;

export const ModelCapabilitiesSchema = z
  .object({
    providerId: z.string().min(1).max(60),
    modelId: z.string().min(1).max(120),
    textInput: ModelCapabilityStatusSchema,
    textOutput: ModelCapabilityStatusSchema,
    imageInput: ModelCapabilityStatusSchema,
    toolCalling: ModelCapabilityStatusSchema,
    parallelToolCalling: ModelCapabilityStatusSchema,
    structuredOutputMode: z.enum([
      'NATIVE_STRICT_SCHEMA',
      'NATIVE_JSON_ONLY',
      'TOOL_MEDIATED',
      'PROMPT_REQUESTED',
      'UNSUPPORTED',
      'UNKNOWN',
    ]),
    streaming: ModelCapabilityStatusSchema,
    reasoningConfig: ModelCapabilityStatusSchema,
    supportsTemperature: ModelCapabilityStatusSchema,
    contextWindowTokens: z.number().int().positive().optional(),
    maxOutputTokens: z.number().int().positive().optional(),
    isLocal: z.boolean(),
    evidenceSource: z.string().min(3).max(240),
  })
  .strict();
export type ModelCapabilities = z.infer<typeof ModelCapabilitiesSchema>;

export const LlmPricingSchema = z
  .object({
    providerId: z.string().min(1).max(60),
    modelId: z.string().min(1).max(120),
    currency: z.literal('USD'),
    pricingVersion: z.string().min(1).max(60),
    source: z.string().min(3).max(200),
    effectiveDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    inputMicroUsdPer1M: z.number().int().nonnegative(),
    outputMicroUsdPer1M: z.number().int().nonnegative(),
    cachedInputMicroUsdPer1M: z.number().int().nonnegative().optional(),
    reasoningMicroUsdPer1M: z.number().int().nonnegative().optional(),
  })
  .strict();
export type LlmPricing = z.infer<typeof LlmPricingSchema>;

export const LlmTokenUsageSchema = z
  .object({
    status: z.enum(['PROVIDER_REPORTED', 'LOCAL_ESTIMATE', 'PARTIAL', 'UNAVAILABLE']),
    inputTokens: z.number().int().nonnegative().optional(),
    outputTokens: z.number().int().nonnegative().optional(),
    cachedInputTokens: z.number().int().nonnegative().optional(),
    reasoningTokens: z.number().int().nonnegative().optional(),
    totalTokens: z.number().int().nonnegative().optional(),
  })
  .strict();
export type LlmTokenUsage = z.infer<typeof LlmTokenUsageSchema>;

export const LlmCostEstimateSchema = z
  .object({
    status: z.enum([
      'ESTIMATED',
      'PROVIDER_REPORTED',
      'LOCAL_NO_PROVIDER_FEE',
      'UNKNOWN_COST',
      'PARTIAL_COST',
    ]),
    currency: z.literal('USD'),
    pricingVersion: z.string().max(60).optional(),
    estimatedMicroUsd: z.number().int().nonnegative().optional(),
    reportedMicroUsd: z.number().int().nonnegative().optional(),
    note: z.string().min(3).max(240),
  })
  .strict();
export type LlmCostEstimate = z.infer<typeof LlmCostEstimateSchema>;

export const LlmToolCallSchema = z
  .object({
    callId: z.string().min(1).max(120),
    toolName: z.string().min(1).max(100),
    argumentsJson: z.string().max(65_536),
    parsedArguments: z.unknown().optional(),
    providerId: z.string().min(1).max(60),
    requestId: z.string().min(1).max(120),
    executionStatus: z.enum([
      'NORMALIZED_PENDING_AUTH',
      'REJECTED_UNKNOWN_TOOL',
      'REJECTED_INVALID_ARGS',
      'REJECTED_DUPLICATE',
      'EXECUTED',
      'FAILED',
    ]),
    error: z.string().max(320).optional(),
  })
  .strict();
export type LlmToolCall = z.infer<typeof LlmToolCallSchema>;

export const LlmFallbackDecisionSchema = z
  .object({
    fromProviderId: z.string().min(1).max(60),
    fromModelId: z.string().min(1).max(120),
    toProviderId: z.string().min(1).max(60).optional(),
    toModelId: z.string().min(1).max(120).optional(),
    reason: z.string().min(3).max(280),
    allowed: z.boolean(),
    capabilityCompatible: z.boolean(),
  })
  .strict();
export type LlmFallbackDecision = z.infer<typeof LlmFallbackDecisionSchema>;

export const LlmStreamEventSchema = z.discriminatedUnion('type', [
  z
    .object({
      type: z.literal('stream_started'),
      requestId: z.string(),
      providerId: z.string(),
      modelId: z.string(),
    })
    .strict(),
  z
    .object({
      type: z.literal('text_delta'),
      requestId: z.string(),
      index: z.number().int().nonnegative(),
      delta: z.string(),
    })
    .strict(),
  z
    .object({
      type: z.literal('structured_delta'),
      requestId: z.string(),
      index: z.number().int().nonnegative(),
      delta: z.string(),
    })
    .strict(),
  z
    .object({
      type: z.literal('tool_call_delta'),
      requestId: z.string(),
      callIndex: z.number().int().nonnegative(),
      callId: z.string().optional(),
      toolName: z.string().optional(),
      argsDelta: z.string(),
    })
    .strict(),
  z
    .object({
      type: z.literal('usage_update'),
      requestId: z.string(),
      usage: LlmTokenUsageSchema,
      cumulative: z.boolean(),
    })
    .strict(),
  z
    .object({
      type: z.literal('finish'),
      requestId: z.string(),
      finishReason: z.enum([
        'stop',
        'length',
        'tool_calls',
        'refusal',
        'safety',
        'error',
        'cancelled',
        'incomplete',
      ]),
    })
    .strict(),
  z
    .object({
      type: z.literal('error'),
      requestId: z.string(),
      errorClass: z.string(),
      message: z.string(),
      retryable: z.boolean(),
    })
    .strict(),
  z.object({ type: z.literal('cancelled'), requestId: z.string(), reason: z.string() }).strict(),
  z
    .object({ type: z.literal('stream_completed'), requestId: z.string(), complete: z.boolean() })
    .strict(),
]);
export type LlmStreamEvent = z.infer<typeof LlmStreamEventSchema>;

export const LlmResponseSchema = z
  .object({
    requestId: z.string().min(1).max(120),
    providerId: z.string().min(1).max(60),
    modelId: z.string().min(1).max(120),
    text: z.string(),
    structuredOutput: z.unknown().optional(),
    structuredOutputModeUsed: z
      .enum([
        'NATIVE_STRICT_SCHEMA',
        'NATIVE_JSON_ONLY',
        'TOOL_MEDIATED',
        'PROMPT_REQUESTED',
        'UNSUPPORTED',
        'UNKNOWN',
      ])
      .optional(),
    toolCalls: z.array(LlmToolCallSchema).max(50),
    finishReason: z.enum([
      'stop',
      'length',
      'tool_calls',
      'refusal',
      'safety',
      'error',
      'cancelled',
      'incomplete',
    ]),
    usage: LlmTokenUsageSchema,
    cost: LlmCostEstimateSchema,
    attempts: z.number().int().positive(),
    fallbackDecisions: z.array(LlmFallbackDecisionSchema).max(20),
    liveVerified: z.boolean(),
  })
  .strict();
export type LlmResponse = z.infer<typeof LlmResponseSchema>;

// ============================================================================
// 62. VERSIONED MCP TOOL OUTPUT ENVELOPE SCHEMA
//     (uiforge.contract.mcp-tool-envelope.v1)
// ============================================================================

export const McpToolEnvelopeSchema = z
  .object({
    $schema: z
      .literal('https://schemas.uiforge.dev/v1/mcp-tool-envelope.json')
      .default('https://schemas.uiforge.dev/v1/mcp-tool-envelope.json'),
    envelopeVersion: z.literal('1.0.0').default('1.0.0'),
    toolName: z.string().min(1).max(80),
    outputContract: z.string().min(1).max(100),
    ok: z.boolean(),
    readOnly: z.boolean(),
    data: z.unknown().optional(),
    error: z
      .object({
        code: z.string().min(1).max(80),
        message: z.string().min(1).max(400),
        remediationHint: z.string().max(260).optional(),
      })
      .strict()
      .optional(),
    provenance: z
      .object({
        engineVersion: z.string().min(1).max(40),
        protocolRevision: z.string().min(1).max(40),
        agentNeutral: z.literal(true),
      })
      .strict(),
  })
  .strict();
export type McpToolEnvelope = z.infer<typeof McpToolEnvelopeSchema>;

// ============================================================================
// 63. IMPLEMENTATION FRAMEWORK CAPABILITIES SCHEMA
//     (uiforge.contract.implementation-framework-capabilities.v1)
// ============================================================================

const Sha256HexSchema = z.string().regex(/^[a-f0-9]{64}$/);
const ImplIdPrefixSchema = (prefix: string) =>
  z.string().regex(new RegExp(`^${prefix}-[A-Z0-9]{6,16}$`));

export const ImplementationFrameworkIdSchema = z.enum([
  'react-esbuild',
  'react-vite',
  'nextjs',
  'vue-vite',
  'sveltekit',
  'angular',
  'vanilla-web',
  'unknown',
]);
export type ImplementationFrameworkId = z.infer<typeof ImplementationFrameworkIdSchema>;

export const FrameworkCapabilityStatusSchema = z.enum([
  'DETECTED',
  'DOCUMENTED',
  'PLANNING_SUPPORTED',
  'SOURCE_GENERATION_SUPPORTED',
  'BUILD_VERIFIED',
  'BROWSER_VERIFIED',
  'SOURCE_PREVIEW_ONLY',
  'UNSUPPORTED',
  'RUNTIME_VERIFICATION_PENDING',
]);
export type FrameworkCapabilityStatus = z.infer<typeof FrameworkCapabilityStatusSchema>;

export const FrameworkImplementationCapabilitiesSchema = z
  .object({
    $schema: z
      .literal('https://schemas.uiforge.dev/v1/implementation-framework-capabilities.json')
      .default('https://schemas.uiforge.dev/v1/implementation-framework-capabilities.json'),
    contractVersion: z.literal('1.0.0').default('1.0.0'),
    frameworkId: ImplementationFrameworkIdSchema,
    displayName: z.string().min(1).max(80),
    versionConstraint: z.string().min(1).max(60),
    overallStatus: FrameworkCapabilityStatusSchema,
    detected: z.boolean(),
    documented: z.boolean(),
    planningSupported: z.boolean(),
    sourceGenerationSupported: z.boolean(),
    buildVerified: z.boolean(),
    browserVerified: z.boolean(),
    runtimeVerificationPending: z.boolean(),
    supportedStyling: z.array(z.string().min(1).max(40)).max(12),
    supportedRouting: z.array(z.string().min(1).max(60)).max(8),
    requiredTooling: z.array(z.string().min(1).max(80)).max(16),
    limitations: z.array(z.string().min(5).max(320)).max(20),
    evidenceRefs: z.array(z.string().min(1).max(160)).max(20),
  })
  .strict()
  .superRefine((val, ctx) => {
    if (val.browserVerified && !val.buildVerified) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['browserVerified'],
        message: 'browserVerified cannot be true when buildVerified is false.',
      });
    }
    if (val.buildVerified && !val.sourceGenerationSupported) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['buildVerified'],
        message: 'buildVerified cannot be true when sourceGenerationSupported is false.',
      });
    }
    if (
      val.overallStatus === 'BROWSER_VERIFIED' &&
      (!val.browserVerified || !val.buildVerified || !val.sourceGenerationSupported)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['overallStatus'],
        message: 'BROWSER_VERIFIED overallStatus requires full verified capability flags.',
      });
    }
    if (val.overallStatus === 'UNSUPPORTED' && val.buildVerified) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['overallStatus'],
        message: 'UNSUPPORTED framework cannot report buildVerified=true.',
      });
    }
  });
export type FrameworkImplementationCapabilities = z.infer<
  typeof FrameworkImplementationCapabilitiesSchema
>;

// ============================================================================
// 64. SAFE IMPLEMENTATION RELATIVE PATH & FILE CHANGE PLAN SCHEMA
//     (uiforge.contract.implementation-file-change-plan.v1)
// ============================================================================

const WINDOWS_RESERVED_SEGMENT_RE = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?$/i;

export const SafeImplRelativePathSchema = z
  .string()
  .min(1)
  .max(240)
  .refine(
    (p) => {
      if (p.includes('\0') || p.startsWith('/') || p.includes('\\') || p.includes(':')) {
        return false;
      }
      if (/^[a-zA-Z]:/.test(p) || p.startsWith('//')) return false;
      const segs = p.split('/');
      return segs.every(
        (seg) =>
          seg.length > 0 &&
          seg !== '.' &&
          seg !== '..' &&
          !seg.endsWith('.') &&
          !seg.endsWith(' ') &&
          !WINDOWS_RESERVED_SEGMENT_RE.test(seg) &&
          /^[a-zA-Z0-9._@+[\]-]+$/.test(seg),
      );
    },
    {
      message:
        'Path must be a safe workspace-relative POSIX path without traversal, drive/UNC prefixes, ADS colons, NUL bytes, trailing dots/spaces, or Windows reserved names.',
    },
  );
export type SafeImplRelativePath = z.infer<typeof SafeImplRelativePathSchema>;

export const FileOperationTypeSchema = z.enum([
  'CREATE',
  'MODIFY',
  'RENAME',
  'DELETE',
  'NO_CHANGE',
]);
export type FileOperationType = z.infer<typeof FileOperationTypeSchema>;

export const RiskClassificationSchema = z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']);
export type RiskClassification = z.infer<typeof RiskClassificationSchema>;

export const FileChangeOperationSchema = z
  .object({
    operationId: ImplIdPrefixSchema('FOP'),
    relativePath: SafeImplRelativePathSchema,
    targetPath: SafeImplRelativePathSchema.optional(),
    operation: FileOperationTypeSchema,
    existingFileIdentity: z.string().max(180).optional(),
    expectedBaseHash: Sha256HexSchema.optional(),
    proposedNewHash: Sha256HexSchema.optional(),
    changePurpose: z.string().min(5).max(320),
    relatedRequirementIds: z.array(z.string().min(1).max(80)).max(24),
    relatedComponentIds: z.array(z.string().min(1).max(80)).max(24),
    relatedRouteIds: z.array(z.string().min(1).max(80)).max(24),
    expectedSideEffects: z.array(z.string().min(1).max(200)).max(12),
    risk: RiskClassificationSchema,
    dependsOnOperationIds: z.array(ImplIdPrefixSchema('FOP')).max(24),
    validationMethod: z.string().min(5).max(200),
    rollbackImplication: z.string().min(5).max(240),
    protectedFile: z.boolean().default(false),
    requiresExplicitApproval: z.boolean().default(false),
  })
  .strict()
  .superRefine((op, ctx) => {
    if (op.operation === 'RENAME' && !op.targetPath) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['targetPath'],
        message: 'RENAME operation requires targetPath.',
      });
    }
    if (op.operation === 'RENAME' && op.targetPath === op.relativePath) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['targetPath'],
        message: 'RENAME targetPath must differ from relativePath.',
      });
    }
    if (
      (op.operation === 'MODIFY' || op.operation === 'DELETE' || op.operation === 'RENAME') &&
      !op.expectedBaseHash
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['expectedBaseHash'],
        message: `${op.operation} operation requires expectedBaseHash precondition.`,
      });
    }
    if (op.operation === 'CREATE' && op.expectedBaseHash) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['expectedBaseHash'],
        message: 'CREATE operation must not specify expectedBaseHash.',
      });
    }
    if (op.operation === 'DELETE' && !op.requiresExplicitApproval) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['requiresExplicitApproval'],
        message: 'DELETE operation requires explicit approval.',
      });
    }
  });
export type FileChangeOperation = z.infer<typeof FileChangeOperationSchema>;

export const FileChangePlanSchema = z
  .object({
    $schema: z
      .literal('https://schemas.uiforge.dev/v1/implementation-file-change-plan.json')
      .default('https://schemas.uiforge.dev/v1/implementation-file-change-plan.json'),
    contractVersion: z.literal('1.0.0').default('1.0.0'),
    planId: ImplIdPrefixSchema('FCP'),
    expectedBaseRevision: z.string().min(1).max(80),
    authorizedWriteScope: z.array(SafeImplRelativePathSchema).max(200),
    operations: z.array(FileChangeOperationSchema).max(200),
    summary: z
      .object({
        createCount: z.number().int().nonnegative(),
        modifyCount: z.number().int().nonnegative(),
        renameCount: z.number().int().nonnegative(),
        deleteCount: z.number().int().nonnegative(),
        noChangeCount: z.number().int().nonnegative(),
        protectedTouches: z.number().int().nonnegative(),
      })
      .strict(),
    integrityHash: Sha256HexSchema,
  })
  .strict()
  .superRefine((plan, ctx) => {
    const seenPaths = new Set<string>();
    const seenIds = new Set<string>();
    let c = 0;
    let m = 0;
    let r = 0;
    let d = 0;
    let n = 0;
    let prot = 0;
    for (let i = 0; i < plan.operations.length; i++) {
      const op = plan.operations[i]!;
      if (seenIds.has(op.operationId)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['operations', i, 'operationId'],
          message: `Duplicate operationId '${op.operationId}'.`,
        });
      }
      seenIds.add(op.operationId);
      const normPath = op.relativePath.toLowerCase();
      if (seenPaths.has(normPath)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['operations', i, 'relativePath'],
          message: `Duplicate conflicting operation on path '${op.relativePath}'.`,
        });
      }
      seenPaths.add(normPath);
      if (op.operation === 'CREATE') c++;
      else if (op.operation === 'MODIFY') m++;
      else if (op.operation === 'RENAME') r++;
      else if (op.operation === 'DELETE') d++;
      else n++;
      if (op.protectedFile) prot++;
    }
    if (
      plan.summary.createCount !== c ||
      plan.summary.modifyCount !== m ||
      plan.summary.renameCount !== r ||
      plan.summary.deleteCount !== d ||
      plan.summary.noChangeCount !== n ||
      plan.summary.protectedTouches !== prot
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['summary'],
        message: 'FileChangePlan summary counts do not match operations.',
      });
    }
  });
export type FileChangePlan = z.infer<typeof FileChangePlanSchema>;

// ============================================================================
// 65. COMPONENT IMPLEMENTATION BINDING SCHEMA
//     (uiforge.contract.component-implementation-binding.v1)
// ============================================================================

export const ComponentBindingActionSchema = z.enum([
  'CREATE',
  'REUSE_UNCHANGED',
  'REUSE_WITH_VARIANTS',
  'REUSE_WITH_WRAPPER',
  'MODIFY',
  'REJECT_REUSE',
]);
export type ComponentBindingAction = z.infer<typeof ComponentBindingActionSchema>;

export const ComponentImplementationBindingSchema = z
  .object({
    $schema: z
      .literal('https://schemas.uiforge.dev/v1/component-implementation-binding.json')
      .default('https://schemas.uiforge.dev/v1/component-implementation-binding.json'),
    contractVersion: z.literal('1.0.0').default('1.0.0'),
    bindingId: ImplIdPrefixSchema('CIB'),
    componentId: z.string().min(1).max(120),
    role: z.string().min(2).max(100),
    action: ComponentBindingActionSchema,
    sourceKind: z.enum([
      'PROJECT_EXISTING',
      'REGISTRY_VERIFIED',
      'REGISTRY_CONCEPTUAL',
      'NEW_GENERATED',
    ]),
    sourcePath: SafeImplRelativePathSchema.optional(),
    licenseSpdx: z.string().min(1).max(60),
    attributionRequired: z.boolean(),
    trustStatus: z.enum(['VERIFIED', 'CONCEPTUAL_ONLY', 'QUARANTINED', 'UNLICENSED', 'UNKNOWN']),
    apiCompatible: z.boolean(),
    requiredProps: z.array(z.string().min(1).max(60)).max(32),
    variants: z.array(z.string().min(1).max(60)).max(24),
    interactionStates: z.array(z.string().min(1).max(40)).max(16),
    tokenDependencies: z.array(z.string().min(1).max(100)).max(40),
    targetRouteIds: z.array(z.string().min(1).max(80)).max(24),
    existingCallers: z.array(SafeImplRelativePathSchema).max(50),
    breakingApiChange: z.boolean(),
    rationale: z.string().min(8).max(360),
    alternativesConsidered: z.array(z.string().min(3).max(200)).max(10),
    accessibilityNotes: z.array(z.string().min(3).max(240)).max(12),
    responsiveNotes: z.array(z.string().min(3).max(240)).max(12),
    testRequirements: z.array(z.string().min(3).max(240)).max(12),
    regressionRisk: RiskClassificationSchema,
    requiresApproval: z.boolean(),
  })
  .strict();
export type ComponentImplementationBinding = z.infer<typeof ComponentImplementationBindingSchema>;

// ============================================================================
// 66. AUTHORITATIVE 12-SECTION IMPLEMENTATION PLAN SCHEMA
//     (uiforge.contract.implementation-plan.v1)
// ============================================================================

export const PlanDecisionNoteSchema = z
  .object({
    decisionId: z.string().min(2).max(60),
    area: z.string().min(2).max(80),
    context: z.string().min(5).max(300),
    rationale: z.string().min(5).max(400),
    evidence: z.array(z.string().min(2).max(200)).max(12),
    affectedRequirementIds: z.array(z.string().min(1).max(80)).max(20),
    constraints: z.array(z.string().min(2).max(200)).max(12),
    alternativesConsidered: z.array(z.string().min(2).max(200)).max(8),
    uncertainty: z.enum(['NONE', 'LOW', 'MEDIUM', 'HIGH']),
    approvalRequired: z.boolean(),
    expectedValidation: z.string().min(5).max(240),
  })
  .strict();
export type PlanDecisionNote = z.infer<typeof PlanDecisionNoteSchema>;

export const EpistemicFactSchema = z
  .object({
    fact: z.string().min(3).max(260),
    classification: z.enum(['CONFIRMED', 'INFERRED', 'UNKNOWN', 'CONFLICTING']),
    evidenceRef: z.string().min(1).max(180).optional(),
  })
  .strict();
export type EpistemicFact = z.infer<typeof EpistemicFactSchema>;

export const ImplementationRoutePlanSchema = z
  .object({
    routeId: ImplIdPrefixSchema('RTE'),
    path: z
      .string()
      .min(1)
      .max(160)
      .regex(/^\/[a-zA-Z0-9/_:-]*$/),
    routeKind: z.enum(['STATIC', 'PARAMETERIZED', 'NESTED', 'SHARED_LAYOUT', 'NOT_FOUND']),
    parentRouteId: ImplIdPrefixSchema('RTE').optional(),
    purpose: z.string().min(5).max(260),
    userTask: z.string().min(5).max(260),
    requiredContent: z.array(z.string().min(2).max(180)).max(20),
    requiredComponentIds: z.array(z.string().min(1).max(100)).max(24),
    layoutRole: z.string().min(2).max(80),
    entryPoints: z.array(z.string().min(1).max(120)).max(16),
    routeParams: z.array(z.string().min(1).max(60)).max(8),
    searchParams: z.array(z.string().min(1).max(60)).max(12),
    dataOrigin: z.enum(['STATIC_LOCAL', 'SYNTHETIC_DEMO', 'EXISTING_API', 'UNAVAILABLE_BACKEND']),
    loadingBehavior: z.string().min(3).max(200),
    errorBehavior: z.string().min(3).max(200),
    emptyBehavior: z.string().min(3).max(200),
    authStateUi: z.string().min(3).max(180),
    responsiveBehavior: z.string().min(3).max(220),
    accessibilityNotes: z.string().min(3).max(220),
    verificationMethod: z.string().min(3).max(200),
    preservedExistingRoute: z.boolean().default(false),
  })
  .strict();
export type ImplementationRoutePlan = z.infer<typeof ImplementationRoutePlanSchema>;

export const DependencyDecisionSchema = z
  .object({
    name: z.string().min(1).max(120),
    versionConstraint: z.string().min(1).max(60),
    classification: z.enum([
      'EXISTING_REUSED',
      'EXISTING_INCOMPATIBLE',
      'NEW_REQUIRED',
      'OPTIONAL_ENHANCEMENT',
      'REJECTED',
      'REQUIRES_AUTHORIZATION',
    ]),
    necessity: z.string().min(5).max(260),
    frameworkCompatible: z.boolean(),
    licenseSpdx: z.string().min(1).max(60),
    nativeAlternative: z.string().max(200).optional(),
    risk: RiskClassificationSchema,
    approved: z.boolean(),
  })
  .strict();
export type DependencyDecision = z.infer<typeof DependencyDecisionSchema>;

export const DesignSystemMappingEntrySchema = z
  .object({
    semanticRole: z.string().min(2).max(100),
    category: z.enum([
      'color',
      'surface',
      'text',
      'border',
      'focus',
      'typography',
      'spacing',
      'layout',
      'radius',
      'elevation',
      'motion',
      'responsive',
      'theme',
      'component',
    ]),
    tokenPath: z.string().min(2).max(120),
    cssVarName: z.string().regex(/^--[a-z][a-z0-9-]*$/),
    resolvedValuePreview: z.string().min(1).max(120),
    mappingStatus: z.enum([
      'EXISTING_COMPATIBLE',
      'EXISTING_ALIAS_MAPPED',
      'NEW_FROM_PHASE09',
      'MISSING_ROLE',
      'PROPOSED_NEW_REQUIRES_APPROVAL',
      'CONFLICTING_EXISTING',
    ]),
    sourcePhase: z.enum(['PHASE_06_EXISTING', 'PHASE_09_CANONICAL', 'PLAN_FALLBACK']),
    rationale: z.string().min(3).max(240),
  })
  .strict();
export type DesignSystemMappingEntry = z.infer<typeof DesignSystemMappingEntrySchema>;

export const InteractionRequirementItemSchema = z
  .object({
    interactionId: ImplIdPrefixSchema('IXR'),
    routeId: ImplIdPrefixSchema('RTE'),
    targetControl: z.string().min(2).max(120),
    userGoal: z.string().min(4).max(240),
    trigger: z.string().min(2).max(100),
    keyboardBehavior: z.string().min(4).max(220),
    pendingState: z.string().min(3).max(180),
    successState: z.string().min(3).max(180),
    failureState: z.string().min(3).max(180),
    recoveryBehavior: z.string().min(3).max(180),
    cancellationBehavior: z.string().min(3).max(180),
    focusManagement: z.string().min(3).max(200),
    affectedState: z.string().min(3).max(180),
    functionalityOrigin: z.enum([
      'ACTUAL_LOCAL',
      'CONTROLLED_DEMO',
      'CONFIRMED_BACKEND',
      'UNAVAILABLE_BACKEND',
    ]),
    testAssertions: z.array(z.string().min(4).max(220)).min(1).max(12),
  })
  .strict();
export type InteractionRequirementItem = z.infer<typeof InteractionRequirementItemSchema>;

export const ResponsiveRequirementItemSchema = z
  .object({
    requirementId: ImplIdPrefixSchema('RSP'),
    viewportFamily: z.enum(['MOBILE_NARROW', 'TABLET', 'DESKTOP', 'LARGE_DISPLAY', 'CONTAINER']),
    widthRangePx: z.string().min(3).max(40),
    navigationAdaptation: z.string().min(3).max(200),
    gridAdaptation: z.string().min(3).max(200),
    typographyAdjustment: z.string().min(3).max(200),
    contentPriority: z.string().min(3).max(200),
    tableChartAdaptation: z.string().min(3).max(200),
    overflowStrategy: z.string().min(3).max(200),
    touchTargetPolicy: z.string().min(3).max(180),
    rtlSupport: z.enum(['LTR_ONLY', 'RTL_SUPPORTED', 'BIDI_SUPPORTED']),
    zoomReflowPolicy: z.string().min(3).max(180),
  })
  .strict();
export type ResponsiveRequirementItem = z.infer<typeof ResponsiveRequirementItemSchema>;

export const TestingRequirementItemSchema = z
  .object({
    testReqId: ImplIdPrefixSchema('TST'),
    layer: z.enum([
      'BUILD',
      'TYPECHECK',
      'EXISTING_REGRESSION',
      'ROUTE',
      'COMPONENT',
      'USER_JOURNEY',
      'INTERACTION_STATE',
      'FAILURE_RECOVERY',
      'ACCESSIBILITY',
      'RESPONSIVE',
      'VISUAL_REVIEW',
      'DESIGN_SYSTEM_CONSISTENCY',
      'DEPENDENCY_VALIDATION',
      'PROTECTED_BEHAVIOR',
    ]),
    relatedRequirementIds: z.array(z.string().min(1).max(80)).min(1).max(16),
    verificationMethod: z.string().min(4).max(240),
    expectedOutcome: z.string().min(4).max(240),
    automated: z.boolean(),
    manualReviewRequired: z.boolean(),
    status: z.enum(['PLANNED', 'UNRESOLVED_EVIDENCE']),
  })
  .strict();
export type TestingRequirementItem = z.infer<typeof TestingRequirementItemSchema>;

export const ImplementationPlanSchema = z
  .object({
    $schema: z
      .literal('https://schemas.uiforge.dev/v1/implementation-plan.json')
      .default('https://schemas.uiforge.dev/v1/implementation-plan.json'),
    contractVersion: z.literal('1.0.0').default('1.0.0'),
    planId: ImplIdPrefixSchema('IPL'),
    planRevision: z.number().int().positive(),
    planHash: Sha256HexSchema,
    engineVersion: z.string().min(1).max(40),
    projectIdentity: z.string().min(1).max(160),
    projectMode: z.enum(['GREENFIELD', 'BROWNFIELD']),
    status: z.enum(['PLAN_READY', 'PLAN_BLOCKED', 'PREVIEW_ONLY', 'AWAITING_APPROVAL']),
    expectedBaseRevision: z.string().min(1).max(80),
    upstreamProvenance: z
      .object({
        productSpecificationHash: Sha256HexSchema,
        productSpecificationRevision: z.number().int().positive(),
        projectAnalysisHash: Sha256HexSchema.optional(),
        projectAnalysisStatus: z.enum(['SUCCESS', 'PARTIAL', 'FAILED', 'NONE']),
        designDecisionId: z.string().min(1).max(40).optional(),
        designDecisionHash: Sha256HexSchema.optional(),
        designDecisionOutcome: z.string().min(1).max(60).optional(),
        designSystemHash: Sha256HexSchema.optional(),
        componentCompositionHash: Sha256HexSchema.optional(),
        uxArchitectureHash: Sha256HexSchema.optional(),
        phase05EvidenceRefs: z.array(z.string().min(1).max(80)).max(32),
        agentNeutral: z.literal(true),
      })
      .strict(),
    existingArchitecture: z
      .object({
        baselineKind: z.enum(['VERIFIED_NEW_PROJECT', 'EXISTING_PROJECT', 'UNKNOWN_UNVERIFIED']),
        framework: z.string().min(1).max(80),
        frameworkVersion: z.string().max(40).optional(),
        language: z.string().min(1).max(40),
        routingMechanism: z.string().min(1).max(100),
        packageManager: z.string().min(1).max(40),
        stylingArchitecture: z.string().min(1).max(100),
        designSystemArtifacts: z.array(z.string().min(1).max(160)).max(30),
        componentOrganization: z.string().min(1).max(140),
        existingUiLibraries: z.array(z.string().min(1).max(80)).max(24),
        stateManagement: z.string().min(1).max(100),
        dataFetching: z.string().min(1).max(100),
        businessLogicBoundaries: z.array(z.string().min(1).max(160)).max(30),
        authDependencies: z.array(z.string().min(1).max(120)).max(20),
        testingInfrastructure: z.array(z.string().min(1).max(100)).max(16),
        buildProcess: z.string().min(1).max(120),
        environmentConstraints: z.array(z.string().min(1).max(180)).max(16),
        projectInstructions: z.array(z.string().min(1).max(160)).max(12),
        accessibilityConventions: z.array(z.string().min(1).max(160)).max(16),
        existingRoutes: z.array(z.string().min(1).max(160)).max(80),
        existingComponents: z.array(z.string().min(1).max(160)).max(120),
        facts: z.array(EpistemicFactSchema).max(60),
      })
      .strict(),
    targetArchitecture: z
      .object({
        frameworkId: ImplementationFrameworkIdSchema,
        capabilities: FrameworkImplementationCapabilitiesSchema,
        archetype: z.enum([
          'EDITORIAL_WEBSITE',
          'OPERATIONAL_DASHBOARD',
          'TRANSACTIONAL_WORKFLOW',
          'DOCUMENTATION_SITE',
          'BROWNFIELD_PRESERVED',
          'UNSUPPORTED_STACK',
        ]),
        visualDirectionId: z.string().min(1).max(60),
        densityMode: z.enum(['COMPACT', 'BALANCED', 'SPACIOUS']),
        textDirection: z.enum(['ltr', 'rtl']),
        themeMode: z.enum(['light', 'dark', 'dual']),
        motionMode: z.enum(['STANDARD', 'REDUCED', 'ZERO_MOTION']),
        contentVolume: z.enum(['SMALL', 'MODERATE', 'RICH']),
        routingStrategy: z.string().min(3).max(160),
        stylingStrategy: z.string().min(3).max(160),
        stateStrategy: z.string().min(3).max(160),
        preservationRequired: z.boolean(),
        migrationProposed: z.boolean(),
        migrationProposal: z.string().max(400).optional(),
        rationale: z.string().min(8).max(400),
      })
      .strict(),
    requiredRoutes: z.array(ImplementationRoutePlanSchema).max(60),
    componentsToCreate: z.array(ComponentImplementationBindingSchema).max(60),
    componentsToReuse: z.array(ComponentImplementationBindingSchema).max(80),
    componentsToModify: z.array(ComponentImplementationBindingSchema).max(60),
    dependencies: z.array(DependencyDecisionSchema).max(60),
    designSystemMapping: z.array(DesignSystemMappingEntrySchema).max(160),
    interactionRequirements: z.array(InteractionRequirementItemSchema).max(80),
    responsiveRequirements: z.array(ResponsiveRequirementItemSchema).max(20),
    testingRequirements: z.array(TestingRequirementItemSchema).max(80),
    fileChangePlan: FileChangePlanSchema,
    decisionNotes: z.array(PlanDecisionNoteSchema).max(40),
    blockingIssues: z.array(z.string().min(3).max(320)).max(60),
    warnings: z.array(z.string().min(3).max(320)).max(60),
    pendingApprovals: z.array(z.string().min(3).max(260)).max(30),
    integrityNote: z.string().min(10).max(320),
  })
  .strict();
export type ImplementationPlan = z.infer<typeof ImplementationPlanSchema>;

// ============================================================================
// 67. IMPLEMENTATION PATCH SET SCHEMA
//     (uiforge.contract.implementation-patch-set.v1)
// ============================================================================

export const ImplementationPatchEntrySchema = z
  .object({
    operationId: ImplIdPrefixSchema('FOP'),
    relativePath: SafeImplRelativePathSchema,
    targetPath: SafeImplRelativePathSchema.optional(),
    operation: FileOperationTypeSchema,
    beforeHash: Sha256HexSchema.optional(),
    afterHash: Sha256HexSchema.optional(),
    unifiedDiff: z.string().max(200000),
    linesAdded: z.number().int().nonnegative(),
    linesRemoved: z.number().int().nonnegative(),
    rationale: z.string().min(5).max(320),
    risk: RiskClassificationSchema,
    verificationRequirement: z.string().min(4).max(220),
    rollbackNote: z.string().min(4).max(240),
    protectedFile: z.boolean(),
    binaryArtifact: z.boolean().default(false),
  })
  .strict();
export type ImplementationPatchEntry = z.infer<typeof ImplementationPatchEntrySchema>;

export const ImplementationPatchSetSchema = z
  .object({
    $schema: z
      .literal('https://schemas.uiforge.dev/v1/implementation-patch-set.json')
      .default('https://schemas.uiforge.dev/v1/implementation-patch-set.json'),
    contractVersion: z.literal('1.0.0').default('1.0.0'),
    patchSetId: ImplIdPrefixSchema('PST'),
    planId: ImplIdPrefixSchema('IPL'),
    planHash: Sha256HexSchema,
    baseRevision: z.string().min(1).max(80),
    patchHash: Sha256HexSchema,
    previewOnly: z.boolean(),
    applied: z.boolean(),
    entries: z.array(ImplementationPatchEntrySchema).max(200),
    totalLinesAdded: z.number().int().nonnegative(),
    totalLinesRemoved: z.number().int().nonnegative(),
    integrityNote: z.string().min(10).max(300),
  })
  .strict()
  .superRefine((ps, ctx) => {
    if (ps.previewOnly && ps.applied) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['applied'],
        message: 'A previewOnly patch set cannot be marked applied=true.',
      });
    }
  });
export type ImplementationPatchSet = z.infer<typeof ImplementationPatchSetSchema>;

// ============================================================================
// 68. IMPLEMENTATION CHANGE MANIFEST SCHEMA
//     (uiforge.contract.implementation-change-manifest.v1)
// ============================================================================

export const ObservedFileChangeSchema = z
  .object({
    relativePath: SafeImplRelativePathSchema,
    operation: FileOperationTypeSchema,
    beforeHash: Sha256HexSchema.optional(),
    afterHash: Sha256HexSchema.optional(),
    planOperationId: ImplIdPrefixSchema('FOP').optional(),
    requirementIds: z.array(z.string().min(1).max(80)).max(20),
    componentOrRouteId: z.string().max(120).optional(),
    reason: z.string().min(3).max(280),
    executionMechanism: z.enum([
      'DETERMINISTIC_SCAFFOLD',
      'STRUCTURED_PATCH',
      'HOST_AGENT',
      'OBSERVED_EXTERNAL',
    ]),
    verificationRefs: z.array(z.string().min(1).max(120)).max(16),
    walBackupPath: z.string().max(260).optional(),
    authorizationScope: z.string().min(2).max(120),
    protectedFile: z.boolean(),
  })
  .strict();
export type ObservedFileChange = z.infer<typeof ObservedFileChangeSchema>;

export const ImplementationChangeManifestSchema = z
  .object({
    $schema: z
      .literal('https://schemas.uiforge.dev/v1/implementation-change-manifest.json')
      .default('https://schemas.uiforge.dev/v1/implementation-change-manifest.json'),
    contractVersion: z.literal('1.0.0').default('1.0.0'),
    manifestId: ImplIdPrefixSchema('CMN'),
    planId: ImplIdPrefixSchema('IPL'),
    planHash: Sha256HexSchema,
    baseRevision: z.string().min(1).max(80),
    appliedRevisionHash: Sha256HexSchema,
    observedAtIso: z.string().datetime(),
    plannedCount: z.number().int().nonnegative(),
    appliedCount: z.number().int().nonnegative(),
    actualObservedCount: z.number().int().nonnegative(),
    changes: z.array(ObservedFileChangeSchema).max(400),
    reconciliation: z
      .object({
        matchedPlannedPaths: z.array(SafeImplRelativePathSchema).max(200),
        unplannedNewFiles: z.array(SafeImplRelativePathSchema).max(100),
        unexpectedModifications: z.array(SafeImplRelativePathSchema).max(100),
        missingPlannedChanges: z.array(SafeImplRelativePathSchema).max(100),
        unexpectedDeletions: z.array(SafeImplRelativePathSchema).max(100),
        protectedFileChanges: z.array(SafeImplRelativePathSchema).max(100),
        cleanReconciliation: z.boolean(),
      })
      .strict(),
    manifestHash: Sha256HexSchema,
  })
  .strict();
export type ImplementationChangeManifest = z.infer<typeof ImplementationChangeManifestSchema>;

// ============================================================================
// 69. IMPLEMENTATION EXECUTION RESULT SCHEMA
//     (uiforge.contract.implementation-execution-result.v1)
// ============================================================================

export const ImplementationLifecycleStatusSchema = z.enum([
  'PLAN_READY',
  'PLAN_BLOCKED',
  'PREVIEW_ONLY',
  'AWAITING_APPROVAL',
  'EXECUTION_IN_PROGRESS',
  'IMPLEMENTED_UNVERIFIED',
  'VERIFIED_WITH_LIMITATIONS',
  'VERIFICATION_FAILED',
  'ROLLBACK_REQUIRED',
  'BLOCKED',
  'ACCEPTED_WITHIN_SCOPE',
]);
export type ImplementationLifecycleStatus = z.infer<typeof ImplementationLifecycleStatusSchema>;

export const ImplementationExecutionResultSchema = z
  .object({
    $schema: z
      .literal('https://schemas.uiforge.dev/v1/implementation-execution-result.json')
      .default('https://schemas.uiforge.dev/v1/implementation-execution-result.json'),
    contractVersion: z.literal('1.0.0').default('1.0.0'),
    executionId: ImplIdPrefixSchema('IEX'),
    planId: ImplIdPrefixSchema('IPL'),
    planHash: Sha256HexSchema,
    mode: z.enum(['GREENFIELD', 'BROWNFIELD']),
    executionMechanism: z.enum([
      'DETERMINISTIC_SCAFFOLD',
      'STRUCTURED_PATCH',
      'HOST_AGENT',
      'PREVIEW_ENGINE',
    ]),
    lifecycleStatus: ImplementationLifecycleStatusSchema,
    previewOnly: z.boolean(),
    filesWritten: z.number().int().nonnegative(),
    walJournalId: z.string().max(80).optional(),
    rolledBack: z.boolean(),
    rollbackErrors: z.array(z.string().min(1).max(260)).max(40),
    patchSet: ImplementationPatchSetSchema,
    manifest: ImplementationChangeManifestSchema.optional(),
    generatedArtifactHashes: z.record(SafeImplRelativePathSchema, Sha256HexSchema),
    blockingErrors: z.array(z.string().min(1).max(320)).max(60),
    warnings: z.array(z.string().min(1).max(320)).max(60),
    limitations: z.array(z.string().min(1).max(320)).max(30),
    pendingApprovals: z.array(z.string().min(1).max(260)).max(30),
    executionNote: z.string().min(8).max(320),
  })
  .strict();
export type ImplementationExecutionResult = z.infer<typeof ImplementationExecutionResultSchema>;

// ============================================================================
// 70. IMPLEMENTATION VERIFICATION REPORT SCHEMA
//     (uiforge.contract.implementation-verification-report.v1)
// ============================================================================

export const ScreenshotEvidenceSchema = z
  .object({
    routePath: z.string().min(1).max(160),
    viewport: z.string().regex(/^\d{3,4}x\d{3,4}$/),
    theme: z.enum(['light', 'dark']),
    stateLabel: z.string().min(1).max(60),
    filePath: z.string().min(1).max(260),
    imageSha256: Sha256HexSchema,
    sourceRevisionHash: Sha256HexSchema,
    capturedAtIso: z.string().datetime(),
  })
  .strict();
export type ScreenshotEvidence = z.infer<typeof ScreenshotEvidenceSchema>;

export const BrowserRouteVerificationSchema = z
  .object({
    routePath: z.string().min(1).max(160),
    loaded: z.boolean(),
    httpStatus: z.number().int().min(100).max(599),
    headingPresent: z.boolean(),
    consoleErrors: z.array(z.string().max(300)).max(30),
    pageErrors: z.array(z.string().max(300)).max(30),
    overflowDesktop: z.boolean(),
    overflowMobile: z.boolean(),
    tokenVarsResolved: z.boolean(),
    axeViolationCount: z.number().int().nonnegative(),
    axeIncompleteCount: z.number().int().nonnegative(),
    axeCriticalCount: z.number().int().nonnegative(),
    interactionsPassed: z.array(z.string().min(1).max(140)).max(30),
    interactionsFailed: z.array(z.string().min(1).max(140)).max(30),
  })
  .strict();
export type BrowserRouteVerification = z.infer<typeof BrowserRouteVerificationSchema>;

export const ImplementationVerificationReportSchema = z
  .object({
    $schema: z
      .literal('https://schemas.uiforge.dev/v1/implementation-verification-report.json')
      .default('https://schemas.uiforge.dev/v1/implementation-verification-report.json'),
    contractVersion: z.literal('1.0.0').default('1.0.0'),
    reportId: ImplIdPrefixSchema('IVR'),
    planId: ImplIdPrefixSchema('IPL'),
    planHash: Sha256HexSchema,
    sourceRevisionHash: Sha256HexSchema,
    sourceManifestHashes: z.record(SafeImplRelativePathSchema, Sha256HexSchema),
    targetFramework: ImplementationFrameworkIdSchema,
    designSystemHash: Sha256HexSchema.optional(),
    buildConfigHash: Sha256HexSchema,
    lockfileStatus: z.enum([
      'UNCHANGED_VERIFIED',
      'MODIFIED_AUTHORIZED',
      'MODIFIED_UNAUTHORIZED',
      'MISSING',
    ]),
    buildStatus: z.enum(['PASS', 'FAIL', 'NOT_RUN', 'UNSUPPORTED']),
    typecheckStatus: z.enum(['PASS', 'FAIL', 'NOT_RUN', 'UNSUPPORTED']),
    browserStatus: z.enum(['PASS', 'FAIL', 'NOT_RUN', 'UNSUPPORTED']),
    browserVersion: z.string().max(80).optional(),
    backendMode: z.enum(['SYNTHETIC_DEMO', 'STATIC_LOCAL', 'EXISTING_MOCKED', 'LIVE_CONFIRMED']),
    routeChecks: z.array(BrowserRouteVerificationSchema).max(60),
    screenshots: z.array(ScreenshotEvidenceSchema).max(60),
    designSystemConsistency: z
      .object({
        checked: z.boolean(),
        errorCount: z.number().int().nonnegative(),
        warningCount: z.number().int().nonnegative(),
        hardcodedTokenOverrides: z.number().int().nonnegative(),
        reportHash: Sha256HexSchema.optional(),
      })
      .strict(),
    businessLogicPreserved: z.enum(['PASS', 'FAIL', 'NOT_APPLICABLE', 'UNVERIFIED']),
    manualReviewStatus: z.literal('MANUAL_REVIEW_PENDING'),
    phase12NativeStatus: z.literal('RUNTIME_VERIFICATION_PENDING'),
    wcagConformanceClaimed: z.literal(false),
    blockers: z.array(z.string().min(1).max(320)).max(60),
    limitations: z.array(z.string().min(1).max(320)).max(40),
    reportHash: Sha256HexSchema,
  })
  .strict();
export type ImplementationVerificationReport = z.infer<
  typeof ImplementationVerificationReportSchema
>;

// ============================================================================
// 71. IMPLEMENTATION READINESS REPORT SCHEMA
//     (uiforge.contract.implementation-readiness-report.v1)
// ============================================================================

export const ReadinessDimensionKeySchema = z.enum([
  'planningCompleteness',
  'sourceArtifactCompleteness',
  'applicationBuildCorrectness',
  'runtimeInteractionCorrectness',
  'designSystemConsistency',
  'automatedAccessibilityResults',
  'manualVerification',
  'brownfieldPreservation',
  'changeManifestIntegrity',
  'releaseReadiness',
]);
export type ReadinessDimensionKey = z.infer<typeof ReadinessDimensionKeySchema>;

export const ReadinessDimensionStatusSchema = z.enum([
  'PASS',
  'PARTIAL',
  'FAIL',
  'BLOCKED',
  'UNVERIFIED',
  'PREVIEW_ONLY',
  'MANUAL_REVIEW_PENDING',
  'NOT_APPLICABLE_WITH_JUSTIFICATION',
]);
export type ReadinessDimensionStatus = z.infer<typeof ReadinessDimensionStatusSchema>;

export const ReadinessDimensionReportSchema = z
  .object({
    dimension: ReadinessDimensionKeySchema,
    status: ReadinessDimensionStatusSchema,
    evidenceRefs: z.array(z.string().min(1).max(160)).max(20),
    summary: z.string().min(5).max(320),
    nonCompensable: z.boolean(),
  })
  .strict();
export type ReadinessDimensionReport = z.infer<typeof ReadinessDimensionReportSchema>;

export const ImplementationReadinessReportSchema = z
  .object({
    $schema: z
      .literal('https://schemas.uiforge.dev/v1/implementation-readiness-report.json')
      .default('https://schemas.uiforge.dev/v1/implementation-readiness-report.json'),
    contractVersion: z.literal('1.0.0').default('1.0.0'),
    readinessId: ImplIdPrefixSchema('IRD'),
    planId: ImplIdPrefixSchema('IPL'),
    planHash: Sha256HexSchema,
    sourceRevisionHash: Sha256HexSchema.optional(),
    infrastructureVerdict: z.enum(['ACCEPTED_WITHIN_SCOPE', 'PARTIAL', 'BLOCKED']),
    applicationVerdict: z.enum([
      'VERIFIED_WITH_LIMITATIONS',
      'IMPLEMENTED_UNVERIFIED',
      'VERIFICATION_FAILED',
      'PREVIEW_ONLY',
      'BLOCKED',
    ]),
    productionReleaseVerdict: z.enum(['NOT_READY', 'PENDING_MANUAL_AND_BACKEND', 'BLOCKED']),
    dimensions: z.array(ReadinessDimensionReportSchema).length(10),
    nonCompensableBlockers: z.array(z.string().min(3).max(320)).max(60),
    carriedForwardPending: z
      .object({
        phase11ManualAccessibilityReview: z.literal('MANUAL_REVIEW_PENDING'),
        phase12NativeAgentWorkflows: z.literal('RUNTIME_VERIFICATION_PENDING'),
        liveLlmProviderVerification: z.literal('PENDING_AUTHORIZED_CREDENTIALS'),
      })
      .strict(),
    limitations: z.array(z.string().min(5).max(320)).max(40),
    reportHash: Sha256HexSchema,
  })
  .strict()
  .superRefine((rep, ctx) => {
    const keys = new Set(rep.dimensions.map((d) => d.dimension));
    if (keys.size !== 10) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['dimensions'],
        message: 'Readiness report must include all 10 distinct readiness dimensions.',
      });
    }
    const manualDim = rep.dimensions.find((d) => d.dimension === 'manualVerification');
    if (manualDim && manualDim.status === 'PASS') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['dimensions'],
        message:
          'manualVerification cannot be promoted to PASS while Phase 11 manual review remains pending.',
      });
    }
    if (
      rep.nonCompensableBlockers.length > 0 &&
      rep.applicationVerdict === 'VERIFIED_WITH_LIMITATIONS'
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['applicationVerdict'],
        message: 'Non-compensable blockers prevent VERIFIED_WITH_LIMITATIONS applicationVerdict.',
      });
    }
  });
export type ImplementationReadinessReport = z.infer<typeof ImplementationReadinessReportSchema>;
