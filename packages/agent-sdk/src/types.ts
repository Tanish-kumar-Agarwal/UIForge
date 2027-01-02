import type {
  AgentCapabilities,
  AgentCompatibilityReport,
  AgentDetectionResult,
  AgentId,
  AgentProjectContext,
  CanonicalSkillId,
  InstallConflict,
  InstallOperation,
  InstallPlan,
  InstallScope,
  InstallTransactionResult,
  IntegrationValidationReport,
  OwnershipManifest,
  PortableSkillMetadata,
  RenderedSkillArtifact,
  SkillRoutingDecision,
} from '@uiforge/contracts';

export interface FsPort {
  exists(absPath: string): boolean;
  isSymlink(absPath: string): boolean;
  realpath(absPath: string): string;
  readFile(absPath: string): string;
  writeFile(absPath: string, content: string): void;
  mkdir(absPath: string): void;
  removeFile(absPath: string): void;
  readdir(absPath: string): ReadonlyArray<string>;
}

export interface ProcessRunResult {
  exitCode: number;
  stdout: string;
  stderr: string;
  timedOut?: boolean;
  permissionDenied?: boolean;
}

export interface ProcessPort {
  findExecutables(binaryName: string): ReadonlyArray<string>;
  run(
    executable: string,
    args: ReadonlyArray<string>,
    options: { cwd?: string; timeoutMs: number },
  ): Promise<ProcessRunResult>;
}

export interface McpToolInvocationEvidence {
  toolName: string;
  invoked: boolean;
  succeeded: boolean;
  contractId: string;
  contractValidated: boolean;
  isMocked?: boolean;
  agentVersion?: string;
  scope?: InstallScope | 'PROTOCOL';
  revision?: string;
  error?: string;
}

export interface McpProbeResult {
  connected: boolean;
  protocolRevision?: string;
  tools: ReadonlyArray<string>;
  toolInvocations?: ReadonlyArray<McpToolInvocationEvidence>;
  error?: string;
  isMocked?: boolean;
}

export interface NativeEvidenceItem {
  verified: boolean;
  isMocked?: boolean;
  agentVersion: string;
  scope: InstallScope | 'PROTOCOL';
  revision: string;
  evidenceRef: string;
  observed: string;
}

/**
 * Structured caller-supplied native runtime evidence (attestation record, NOT independently
 * authenticated cryptographic proof of host-agent execution).
 */
export interface NativeRuntimeEvidence {
  agentId: AgentId;
  agentVersion: string;
  scope: InstallScope | 'PROTOCOL';
  revision: string;
  skillDiscovery?: NativeEvidenceItem;
  ruleLoading?: NativeEvidenceItem;
  mcpInvocation?: NativeEvidenceItem & {
    toolInvocations?: ReadonlyArray<McpToolInvocationEvidence>;
  };
  sharedWorkflow?: NativeEvidenceItem & {
    workflowContractHashes?: ReadonlyArray<string>;
  };
}

export interface McpProbePort {
  probe(args: {
    agentId: AgentId;
    command: ReadonlyArray<string>;
    cwd?: string;
    timeoutMs: number;
  }): Promise<McpProbeResult>;
}

export interface AgentContextOptions {
  projectRoot: string;
  maxDirs?: number;
  includeBrownfieldAnalysis?: boolean;
}

export interface InstallPlanOptions {
  projectRoot: string;
  scope: InstallScope;
  mode: 'INSTALL' | 'UPDATE' | 'REPAIR' | 'UNINSTALL';
  dryRun?: boolean;
  skillIds?: ReadonlyArray<CanonicalSkillId>;
  includeCommands?: boolean;
  includeHooks?: boolean;
  mcpCommand?: ReadonlyArray<string>;
  mcpServerName?: string;
  existingManifest?: OwnershipManifest;
  authorized?: boolean;
  allowOverwriteUserModified?: boolean;
}

export interface SkillInstaller {
  discoverCanonical(): ReadonlyArray<PortableSkillMetadata>;
  renderForAgent(skillId: CanonicalSkillId, agentId: AgentId): RenderedSkillArtifact;
  planSkills(args: {
    agentId: AgentId;
    targetRoot: string;
    scope: InstallScope;
    skillIds?: ReadonlyArray<CanonicalSkillId>;
    mode: InstallPlanOptions['mode'];
    existingManifest?: OwnershipManifest;
    allowOverwriteUserModified?: boolean;
  }): {
    operations: InstallOperation[];
    conflicts: InstallConflict[];
    contents: Map<string, string>;
    canonicalHashes: Map<string, string>;
  };
}

export interface RuleInstaller {
  renderRules(args: {
    agentId: AgentId;
    context?: AgentProjectContext;
    canonicalSkillIds: ReadonlyArray<CanonicalSkillId>;
  }): string;
  planRules(args: {
    agentId: AgentId;
    targetRoot: string;
    scope: InstallScope;
    mode: InstallPlanOptions['mode'];
    context?: AgentProjectContext;
    canonicalSkillIds: ReadonlyArray<CanonicalSkillId>;
    existingManifest?: OwnershipManifest;
    allowOverwriteUserModified?: boolean;
  }): {
    operations: InstallOperation[];
    conflicts: InstallConflict[];
    contents: Map<string, string>;
  };
}

export interface MCPConfigurator {
  getConfigPath(agentId: AgentId, targetRoot: string, scope: InstallScope): string;
  planMcp(args: {
    agentId: AgentId;
    targetRoot: string;
    scope: InstallScope;
    mode: InstallPlanOptions['mode'];
    serverName: string;
    command: ReadonlyArray<string>;
    existingManifest?: OwnershipManifest;
    allowOverwriteUserModified?: boolean;
  }): {
    operations: InstallOperation[];
    conflicts: InstallConflict[];
    contents: Map<string, string>;
    limitations: string[];
  };
  testConnectivity(args: {
    agentId: AgentId;
    command: ReadonlyArray<string>;
    cwd?: string;
    timeoutMs?: number;
  }): Promise<McpProbeResult>;
}

export interface CommandInstaller {
  planCommands(args: {
    agentId: AgentId;
    targetRoot: string;
    scope: InstallScope;
    mode: InstallPlanOptions['mode'];
    existingManifest?: OwnershipManifest;
    allowOverwriteUserModified?: boolean;
  }): {
    operations: InstallOperation[];
    conflicts: InstallConflict[];
    contents: Map<string, string>;
    unsupportedNote?: string;
  };
}

export interface ProjectContextProvider {
  collect(options: AgentContextOptions): Promise<AgentProjectContext>;
  isStale(previous: AgentProjectContext): Promise<boolean>;
}

export interface IntegrationValidator {
  validate(args: {
    agentId: AgentId;
    targetRoot: string;
    scope: InstallScope;
    detection: AgentDetectionResult;
    capabilities: AgentCapabilities;
    manifest?: OwnershipManifest;
    mcpProbe?: McpProbeResult;
    /**
     * @deprecated Bare booleans cannot establish Level 5 native verification.
     * Pass bound {@link NativeRuntimeEvidence} instead.
     */
    nativeDiscoveryVerified?: boolean;
    nativeEvidence?: NativeRuntimeEvidence;
    expectedRevision?: string;
  }): IntegrationValidationReport;
  buildCompatibilityReport(args: {
    agentId: AgentId;
    detection: AgentDetectionResult;
    validation: IntegrationValidationReport;
    mcpProbe?: McpProbeResult;
    /**
     * @deprecated Bare booleans cannot establish Level 5 native verification.
     * Pass bound {@link NativeRuntimeEvidence} instead.
     */
    nativeDiscoveryVerified?: boolean;
    nativeEvidence?: NativeRuntimeEvidence;
    expectedRevision?: string;
    platform?: 'win32' | 'linux' | 'darwin' | 'cross-platform';
  }): AgentCompatibilityReport;
}

export interface AgentAdapter {
  readonly agentId: AgentId;
  detect(
    projectRoot: string,
    options?: { checkUserScope?: boolean; timeoutMs?: number },
  ): Promise<AgentDetectionResult>;
  assessCapabilities(detection: AgentDetectionResult, projectRoot: string): AgentCapabilities;
  plan(
    options: InstallPlanOptions,
    detection?: AgentDetectionResult,
    context?: AgentProjectContext,
  ): InstallPlan;
  apply(
    plan: InstallPlan,
    options: { authorized: boolean; agentVersion: string; existingManifest?: OwnershipManifest },
  ): InstallTransactionResult;
  validate(args: {
    projectRoot: string;
    scope: InstallScope;
    manifest?: OwnershipManifest;
    mcpCommand?: ReadonlyArray<string>;
    probeMcp?: boolean;
    /** @deprecated Cannot establish Level 5 by itself; pass nativeEvidence. */
    nativeDiscoveryVerified?: boolean;
    nativeEvidence?: NativeRuntimeEvidence;
    expectedRevision?: string;
  }): Promise<IntegrationValidationReport>;
  routeSkills(taskIntent: string, stage?: string): SkillRoutingDecision;
}

export interface AgentSdkPorts {
  fs: FsPort;
  process: ProcessPort;
  mcpProbe?: McpProbePort;
  catalogRoot: string;
  userHome?: string;
  platform?: 'win32' | 'linux' | 'darwin' | 'other';
  now?: () => string;
}
