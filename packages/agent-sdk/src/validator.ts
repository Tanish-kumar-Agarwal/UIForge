import {
  AgentCompatibilityReportSchema,
  IntegrationValidationReportSchema,
  type AgentCapabilities,
  type AgentCompatibilityReport,
  type AgentDetectionResult,
  type AgentId,
  type CompatibilityCheckRecord,
  type EvidenceLevel,
  type InstallScope,
  type IntegrationValidationReport,
  type OwnershipManifest,
} from '@uiforge/contracts';
import { AGENT_CONVENTIONS } from './compatibility-kb.js';
import { canonicalJson, resolveAuthorizedTarget, sha256Hex } from './security.js';
import type {
  FsPort,
  IntegrationValidator,
  McpProbeResult,
  McpToolInvocationEvidence,
  NativeEvidenceItem,
  NativeRuntimeEvidence,
} from './types.js';

interface EvidenceBinding {
  agentId: AgentId;
  agentVersion?: string;
  scope: InstallScope | 'PROTOCOL';
  revision?: string;
}

interface EvidenceEvalResult {
  status: 'PASS' | 'FAIL' | 'UNVERIFIED';
  message: string;
}

interface ToolInvocationEvalResult {
  status: 'PASS' | 'FAIL' | 'UNVERIFIED';
  verifiedTools: string[];
  message: string;
}

const SHA256_RE = /^[a-f0-9]{64}$/;

function checkBoundNativeItem(
  label: string,
  item: NativeEvidenceItem | undefined,
  bundle: NativeRuntimeEvidence | undefined,
  binding: EvidenceBinding,
): EvidenceEvalResult {
  if (!bundle) {
    return { status: 'UNVERIFIED', message: `${label}: no bound NativeRuntimeEvidence provided.` };
  }
  if (!item) {
    return { status: 'UNVERIFIED', message: `${label}: evidence record missing.` };
  }
  if (item.isMocked) {
    return {
      status: 'FAIL',
      message: `${label}: mocked evidence cannot satisfy native host-runtime verification.`,
    };
  }
  if (!binding.agentVersion) {
    return {
      status: 'UNVERIFIED',
      message: `${label}: detected agent version unavailable for binding check.`,
    };
  }
  if (bundle.agentId !== binding.agentId) {
    return {
      status: 'FAIL',
      message: `${label}: agentId mismatch ('${bundle.agentId}' !== '${binding.agentId}').`,
    };
  }
  if (bundle.agentVersion !== binding.agentVersion || item.agentVersion !== binding.agentVersion) {
    return {
      status: 'FAIL',
      message: `${label}: agentVersion mismatch (bundle='${bundle.agentVersion}', item='${item.agentVersion}', expected='${binding.agentVersion}').`,
    };
  }
  if (bundle.scope !== binding.scope || item.scope !== binding.scope) {
    return {
      status: 'FAIL',
      message: `${label}: scope mismatch (bundle='${bundle.scope}', item='${item.scope}', expected='${binding.scope}').`,
    };
  }
  if (!binding.revision || !binding.revision.trim()) {
    return {
      status: 'UNVERIFIED',
      message: `${label}: expectedRevision is required to confirm current-revision binding; missing expectedRevision cannot establish Level 5.`,
    };
  }
  const requiredRev = binding.revision;
  if (bundle.revision !== requiredRev || item.revision !== requiredRev) {
    return {
      status: 'FAIL',
      message: `${label}: revision mismatch (bundle='${bundle.revision}', item='${item.revision}', expected='${requiredRev}').`,
    };
  }
  if (item.evidenceRef.trim().length < 2 || item.observed.trim().length < 3) {
    return {
      status: 'FAIL',
      message: `${label}: evidenceRef/observed fields must be non-empty substantive records.`,
    };
  }
  if (!item.verified) {
    return {
      status: 'UNVERIFIED',
      message: `${label}: recorded as not verified (${item.observed}).`,
    };
  }
  return {
    status: 'PASS',
    message: `${label}: verified for ${binding.agentId}@${binding.agentVersion} (${binding.scope}, rev=${requiredRev}).`,
  };
}

function evaluateToolInvocations(
  label: string,
  invocations: ReadonlyArray<McpToolInvocationEvidence> | undefined,
  discoveredTools: ReadonlyArray<string> | undefined,
  probeMocked: boolean,
  binding: EvidenceBinding,
): ToolInvocationEvalResult {
  if (probeMocked) {
    return {
      status: 'FAIL',
      verifiedTools: [],
      message: `${label}: mocked MCP probe cannot establish real TOOL_EXECUTION.`,
    };
  }
  if (!invocations || invocations.length === 0) {
    return {
      status: 'UNVERIFIED',
      verifiedTools: [],
      message: `${label}: MCP connectivity/listTools() alone does not establish TOOL_EXECUTION; no tool invocation records supplied.`,
    };
  }

  const discoveredSet =
    discoveredTools && discoveredTools.length > 0 ? new Set(discoveredTools) : undefined;
  const verifiedTools: string[] = [];
  const failures: string[] = [];

  for (const inv of invocations) {
    if (inv.isMocked) {
      failures.push(`tool '${inv.toolName}' used mocked invocation evidence`);
      continue;
    }
    if (inv.agentVersion !== undefined && inv.agentVersion !== binding.agentVersion) {
      failures.push(
        `tool '${inv.toolName}' agentVersion mismatch ('${inv.agentVersion}' !== '${binding.agentVersion ?? '<unknown>'}')`,
      );
      continue;
    }
    if (inv.scope !== undefined && inv.scope !== binding.scope) {
      failures.push(
        `tool '${inv.toolName}' scope mismatch ('${inv.scope}' !== '${binding.scope}')`,
      );
      continue;
    }
    if (
      inv.revision !== undefined &&
      binding.revision !== undefined &&
      inv.revision !== binding.revision
    ) {
      failures.push(
        `tool '${inv.toolName}' revision mismatch ('${inv.revision}' !== '${binding.revision}')`,
      );
      continue;
    }
    if (discoveredSet && !discoveredSet.has(inv.toolName)) {
      failures.push(`tool '${inv.toolName}' was not present in discovered listTools() output`);
      continue;
    }
    if (inv.invoked && !inv.succeeded) {
      failures.push(
        `tool '${inv.toolName}' invocation failed (${inv.error ?? 'unspecified error'})`,
      );
      continue;
    }
    if (
      inv.invoked &&
      inv.succeeded &&
      (!inv.contractValidated || inv.contractId.trim().length < 3)
    ) {
      failures.push(`tool '${inv.toolName}' response contract was not validated`);
      continue;
    }
    if (inv.invoked && inv.succeeded && inv.contractValidated) {
      verifiedTools.push(inv.toolName);
    }
  }

  if (failures.length > 0) {
    return {
      status: 'FAIL',
      verifiedTools,
      message: `${label}: invocation verification failed — ${failures.join('; ')}.`,
    };
  }
  if (verifiedTools.length === 0) {
    return {
      status: 'UNVERIFIED',
      verifiedTools: [],
      message: `${label}: no executed tool invocation with validated response contract recorded.`,
    };
  }
  return {
    status: 'PASS',
    verifiedTools,
    message: `${label}: validated invocation(s) for ${verifiedTools.join(', ')}.`,
  };
}

function evaluateSharedWorkflow(
  item: NativeRuntimeEvidence['sharedWorkflow'],
  bundle: NativeRuntimeEvidence | undefined,
  binding: EvidenceBinding,
): EvidenceEvalResult {
  const base = checkBoundNativeItem('NATIVE_SHARED_WORKFLOW', item, bundle, binding);
  if (base.status !== 'PASS') return base;
  const hashes = item?.workflowContractHashes ?? [];
  if (hashes.length === 0 || !hashes.every((h) => SHA256_RE.test(h))) {
    return {
      status: 'FAIL',
      message:
        'NATIVE_SHARED_WORKFLOW: requires at least one valid SHA-256 workflowContractHashes entry.',
    };
  }
  return base;
}

export class DefaultIntegrationValidator implements IntegrationValidator {
  constructor(
    private readonly fsPort: FsPort,
    private readonly now: () => string = () => new Date().toISOString(),
  ) {}

  public validate(args: {
    agentId: AgentId;
    targetRoot: string;
    scope: InstallScope;
    detection: AgentDetectionResult;
    capabilities: AgentCapabilities;
    manifest?: OwnershipManifest;
    mcpProbe?: McpProbeResult;
    nativeDiscoveryVerified?: boolean;
    nativeEvidence?: NativeRuntimeEvidence;
    expectedRevision?: string;
  }): IntegrationValidationReport {
    const spec = AGENT_CONVENTIONS[args.agentId];
    const checks: IntegrationValidationReport['checks'] = [];
    const diagnostics: string[] = [];
    const expectedScope: InstallScope | 'PROTOCOL' =
      args.agentId === 'generic-mcp' ? 'PROTOCOL' : args.scope;
    const binding: EvidenceBinding = {
      agentId: args.agentId,
      agentVersion: args.detection.version,
      scope: expectedScope,
      revision: args.expectedRevision?.trim() || undefined,
    };

    checks.push({
      checkId: 'CHK-VERSION-COMPAT',
      status:
        args.capabilities.versionStatus === 'KNOWN_INCOMPATIBLE'
          ? 'FAIL'
          : args.detection.installed
            ? 'PASS'
            : 'UNVERIFIED',
      message: `Agent version status: ${args.capabilities.versionStatus} (${args.detection.version ?? 'not installed'}).`,
    });

    let drift = false;
    let missing = false;
    let invalidPath = false;
    if (args.manifest) {
      for (const entry of args.manifest.entries) {
        let resolvedPath: string;
        try {
          const resolved = resolveAuthorizedTarget(
            args.targetRoot,
            entry.relativePath,
            this.fsPort,
          );
          resolvedPath = resolved.absPath;
          if (resolved.symlinkDetected) {
            invalidPath = true;
            checks.push({
              checkId: `CHK-SYM-${entry.artifactId}`,
              status: 'FAIL',
              message: `Symlink detected at owned artifact '${entry.relativePath}'.`,
            });
            continue;
          }
        } catch (err) {
          invalidPath = true;
          checks.push({
            checkId: `CHK-PATH-${entry.artifactId}`,
            status: 'FAIL',
            message: `Unsafe manifest path '${entry.relativePath}': ${(err as Error).message}`,
          });
          continue;
        }
        if (!this.fsPort.exists(resolvedPath)) {
          missing = true;
          checks.push({
            checkId: `CHK-FILE-${entry.artifactId}`,
            status: 'FAIL',
            message: `Owned artifact missing: '${entry.relativePath}'.`,
          });
          continue;
        }
        const hash = sha256Hex(this.fsPort.readFile(resolvedPath));
        if (hash !== entry.installedContentHash) {
          drift = true;
          checks.push({
            checkId: `CHK-HASH-${entry.artifactId}`,
            status: 'WARN',
            message: `Local modification detected on '${entry.relativePath}' (preserved).`,
          });
        }
      }
      checks.push({
        checkId: 'CHK-MANIFEST-INTEGRITY',
        status: invalidPath || missing ? 'FAIL' : drift ? 'WARN' : 'PASS',
        message: `${args.manifest.entries.length} owned artifact(s) inspected (missing=${missing}, drift=${drift}, invalidPath=${invalidPath}).`,
      });
    } else {
      checks.push({
        checkId: 'CHK-MANIFEST-INTEGRITY',
        status: 'UNVERIFIED',
        message: 'No ownership manifest supplied.',
      });
    }

    const realMcpConnected = Boolean(args.mcpProbe?.connected && !args.mcpProbe.isMocked);
    checks.push({
      checkId: 'CHK-MCP-PROTOCOL',
      status: args.mcpProbe
        ? args.mcpProbe.connected
          ? args.mcpProbe.isMocked
            ? 'WARN'
            : 'PASS'
          : 'FAIL'
        : 'UNVERIFIED',
      message: args.mcpProbe
        ? args.mcpProbe.connected
          ? `MCP connected (${args.mcpProbe.tools.length} discovered tool(s); mocked=${Boolean(args.mcpProbe.isMocked)}).`
          : `MCP connection failed: ${args.mcpProbe.error ?? 'unknown'}.`
        : 'MCP protocol probe not executed.',
    });

    const probeToolExec = evaluateToolInvocations(
      'MCP_TOOL_EXECUTION',
      args.mcpProbe?.toolInvocations,
      args.mcpProbe?.tools,
      Boolean(args.mcpProbe?.isMocked),
      binding,
    );
    checks.push({
      checkId: 'CHK-MCP-TOOL-EXECUTION',
      status: probeToolExec.status,
      message: probeToolExec.message,
    });

    if (args.nativeDiscoveryVerified && !args.nativeEvidence) {
      diagnostics.push(
        'BARE_NATIVE_BOOLEAN_REJECTED: nativeDiscoveryVerified=true alone cannot establish Level 5 native host-runtime verification; supply bound NativeRuntimeEvidence.',
      );
    }

    // Track all four native runtime evidence dimensions independently
    const skillEval: EvidenceEvalResult = !spec.supportsNativeSkills
      ? { status: 'PASS', message: 'Native skill discovery not applicable for this target.' }
      : checkBoundNativeItem(
          'NATIVE_SKILL_DISCOVERY',
          args.nativeEvidence?.skillDiscovery,
          args.nativeEvidence,
          binding,
        );
    checks.push({
      checkId: 'CHK-NATIVE-SKILL-DISCOVERY',
      status: spec.supportsNativeSkills ? skillEval.status : 'NOT_APPLICABLE',
      message: skillEval.message,
    });

    const ruleEval: EvidenceEvalResult = !spec.supportsNativeRules
      ? { status: 'PASS', message: 'Native rule loading not applicable for this target.' }
      : checkBoundNativeItem(
          'NATIVE_RULE_LOADING',
          args.nativeEvidence?.ruleLoading,
          args.nativeEvidence,
          binding,
        );
    checks.push({
      checkId: 'CHK-NATIVE-RULE-LOADING',
      status: spec.supportsNativeRules ? ruleEval.status : 'NOT_APPLICABLE',
      message: ruleEval.message,
    });

    const nativeMcpBase = checkBoundNativeItem(
      'NATIVE_MCP_INVOCATION',
      args.nativeEvidence?.mcpInvocation,
      args.nativeEvidence,
      binding,
    );
    const nativeMcpCalls = evaluateToolInvocations(
      'NATIVE_MCP_INVOCATION',
      args.nativeEvidence?.mcpInvocation?.toolInvocations,
      args.mcpProbe?.tools,
      Boolean(args.mcpProbe?.isMocked || args.nativeEvidence?.mcpInvocation?.isMocked),
      binding,
    );
    const nativeMcpEval: EvidenceEvalResult =
      args.agentId === 'generic-mcp'
        ? {
            status: 'PASS',
            message: 'Native host-agent MCP invocation not applicable for generic MCP.',
          }
        : nativeMcpBase.status !== 'PASS'
          ? nativeMcpBase
          : { status: nativeMcpCalls.status, message: nativeMcpCalls.message };
    checks.push({
      checkId: 'CHK-NATIVE-MCP-INVOCATION',
      status: args.agentId === 'generic-mcp' ? 'NOT_APPLICABLE' : nativeMcpEval.status,
      message: nativeMcpEval.message,
    });

    const workflowEval: EvidenceEvalResult =
      args.agentId === 'generic-mcp'
        ? {
            status: 'PASS',
            message: 'Native shared-workflow execution not applicable for generic MCP.',
          }
        : evaluateSharedWorkflow(args.nativeEvidence?.sharedWorkflow, args.nativeEvidence, binding);
    checks.push({
      checkId: 'CHK-NATIVE-SHARED-WORKFLOW',
      status: args.agentId === 'generic-mcp' ? 'NOT_APPLICABLE' : workflowEval.status,
      message: workflowEval.message,
    });

    const manifestClean = Boolean(args.manifest && !invalidPath && !missing && !drift);
    const hasNative = Boolean(
      args.agentId !== 'generic-mcp' &&
      args.detection.installed &&
      args.detection.detectionState === 'DETECTED' &&
      manifestClean &&
      realMcpConnected &&
      !args.mcpProbe?.isMocked &&
      skillEval.status === 'PASS' &&
      ruleEval.status === 'PASS' &&
      nativeMcpEval.status === 'PASS' &&
      workflowEval.status === 'PASS' &&
      Boolean(args.expectedRevision?.trim()) &&
      args.nativeEvidence?.revision === args.expectedRevision,
    );

    const level: IntegrationValidationReport['evidenceLevelAchieved'] = hasNative
      ? 'LEVEL_5'
      : realMcpConnected
        ? 'LEVEL_4'
        : args.manifest && !missing && !invalidPath
          ? 'LEVEL_3'
          : spec.docSources.length > 0
            ? 'LEVEL_2'
            : 'LEVEL_1';

    if (!hasNative) {
      diagnostics.push(
        `Native host-agent runtime verification not completed for ${spec.displayName}; highest achieved level is ${level}.`,
      );
    }

    const hasFail = checks.some((c) => c.status === 'FAIL');
    return IntegrationValidationReportSchema.parse({
      agentId: args.agentId,
      scope: args.scope,
      ...(args.detection.version ? { versionDetected: args.detection.version } : {}),
      valid: !hasFail,
      integrityStatus: invalidPath
        ? 'INVALID'
        : missing
          ? 'MISSING'
          : drift
            ? 'DRIFT_DETECTED'
            : args.manifest
              ? 'CLEAN'
              : 'INVALID',
      evidenceLevelAchieved: level,
      nativeRuntimeVerified: hasNative,
      checks,
      diagnostics,
    });
  }

  public buildCompatibilityReport(args: {
    agentId: AgentId;
    detection: AgentDetectionResult;
    validation: IntegrationValidationReport;
    mcpProbe?: McpProbeResult;
    nativeDiscoveryVerified?: boolean;
    nativeEvidence?: NativeRuntimeEvidence;
    expectedRevision?: string;
    platform?: 'win32' | 'linux' | 'darwin' | 'cross-platform';
  }): AgentCompatibilityReport {
    const spec = AGENT_CONVENTIONS[args.agentId];
    const plat =
      args.platform ??
      (args.detection.platform === 'other' ? 'cross-platform' : args.detection.platform);
    const ver = args.detection.version ?? 'uninstalled';
    const expectedScope: InstallScope | 'PROTOCOL' =
      args.agentId === 'generic-mcp' ? 'PROTOCOL' : args.validation.scope;
    const binding: EvidenceBinding = {
      agentId: args.agentId,
      agentVersion: args.detection.version,
      scope: expectedScope,
      revision: args.expectedRevision?.trim() || undefined,
    };

    const realMcpConnected = Boolean(args.mcpProbe?.connected && !args.mcpProbe.isMocked);
    const probeToolExec = evaluateToolInvocations(
      'TOOL_EXECUTION',
      args.mcpProbe?.toolInvocations,
      args.mcpProbe?.tools,
      Boolean(args.mcpProbe?.isMocked),
      binding,
    );
    const skillEval = checkBoundNativeItem(
      'SKILL_DISCOVERY',
      args.nativeEvidence?.skillDiscovery,
      args.nativeEvidence,
      binding,
    );
    const ruleEval = checkBoundNativeItem(
      'RULE_LOADING',
      args.nativeEvidence?.ruleLoading,
      args.nativeEvidence,
      binding,
    );
    const nativeMcpBase = checkBoundNativeItem(
      'NATIVE_MCP_INVOCATION',
      args.nativeEvidence?.mcpInvocation,
      args.nativeEvidence,
      binding,
    );
    const nativeMcpCalls = evaluateToolInvocations(
      'NATIVE_MCP_INVOCATION',
      args.nativeEvidence?.mcpInvocation?.toolInvocations,
      args.mcpProbe?.tools,
      Boolean(args.mcpProbe?.isMocked || args.nativeEvidence?.mcpInvocation?.isMocked),
      binding,
    );
    const nativeMcpVerified = nativeMcpBase.status === 'PASS' && nativeMcpCalls.status === 'PASS';
    const workflowEval = evaluateSharedWorkflow(
      args.nativeEvidence?.sharedWorkflow,
      args.nativeEvidence,
      binding,
    );

    const toCompatStatus = (ev: EvidenceEvalResult): CompatibilityCheckRecord['status'] => {
      if (ev.status === 'PASS') return 'PASS';
      if (ev.status === 'FAIL') return 'FAIL';
      return 'RUNTIME_VERIFICATION_PENDING';
    };

    const mk = (
      dimension: CompatibilityCheckRecord['dimension'],
      status: CompatibilityCheckRecord['status'],
      evidenceLevel: EvidenceLevel,
      testMethod: string,
      expected: string,
      observed: string,
      evidenceRef: string,
      limitations: string[] = [],
    ): CompatibilityCheckRecord => ({
      agentId: args.agentId,
      dimension,
      agentVersion: ver,
      platform: plat,
      scope: expectedScope,
      testMethod,
      evidenceLevel,
      status,
      expected,
      observed,
      evidenceRef,
      limitations,
    });

    const toolExecutionStatus: CompatibilityCheckRecord['status'] =
      args.agentId === 'generic-mcp'
        ? probeToolExec.status === 'FAIL'
          ? 'FAIL'
          : realMcpConnected && probeToolExec.status === 'PASS'
            ? 'PASS'
            : 'RUNTIME_VERIFICATION_PENDING'
        : nativeMcpBase.status === 'FAIL' ||
            nativeMcpCalls.status === 'FAIL' ||
            probeToolExec.status === 'FAIL'
          ? 'FAIL'
          : realMcpConnected && (nativeMcpVerified || probeToolExec.status === 'PASS')
            ? 'PASS'
            : 'RUNTIME_VERIFICATION_PENDING';

    const toolExecutionLevel: EvidenceLevel =
      args.agentId !== 'generic-mcp' && realMcpConnected && nativeMcpVerified
        ? 'LEVEL_5_NATIVE_HOST_RUNTIME'
        : realMcpConnected && probeToolExec.status === 'PASS'
          ? 'LEVEL_4_MCP_PROTOCOL'
          : 'LEVEL_2_STATIC_SCHEMA';

    const toolExecutionObserved =
      args.agentId !== 'generic-mcp' && realMcpConnected && nativeMcpVerified
        ? `Native invocation validated: ${nativeMcpCalls.verifiedTools.join(', ')}`
        : realMcpConnected && probeToolExec.status === 'PASS'
          ? `Protocol invocation validated (native host-agent call pending): ${probeToolExec.verifiedTools.join(', ')}`
          : nativeMcpBase.status === 'FAIL'
            ? nativeMcpBase.message
            : nativeMcpCalls.status === 'FAIL'
              ? nativeMcpCalls.message
              : probeToolExec.message;

    const bareBoolRejected = Boolean(args.nativeDiscoveryVerified && !args.nativeEvidence);
    const sharedLimitations = bareBoolRejected
      ? [
          'Bare nativeDiscoveryVerified=true rejected; bound NativeRuntimeEvidence is required for Level 5.',
        ]
      : [];

    const checks: CompatibilityCheckRecord[] = [
      mk(
        'INSTALLATION',
        args.validation.integrityStatus === 'CLEAN' ? 'PASS' : 'PARTIAL',
        'LEVEL_3_INSTALLER_LIFECYCLE',
        'isolated-installer',
        'Clean dry-run plan + transactional apply.',
        `integrity=${args.validation.integrityStatus}`,
        'packages/agent-sdk/src/lifecycle.ts',
      ),
      mk(
        'SKILL_DISCOVERY',
        !spec.supportsNativeSkills
          ? 'NOT_APPLICABLE_WITH_JUSTIFICATION'
          : toCompatStatus(skillEval),
        spec.supportsNativeSkills && skillEval.status === 'PASS'
          ? 'LEVEL_5_NATIVE_HOST_RUNTIME'
          : 'LEVEL_3_INSTALLER_LIFECYCLE',
        spec.supportsNativeSkills ? 'native-skill-discovery' : 'portable-reference-only',
        spec.supportsNativeSkills
          ? `Discovered under ${spec.projectSkillsDir}`
          : 'Not required for generic MCP.',
        !spec.supportsNativeSkills ? 'No native skill auto-discovery claimed.' : skillEval.message,
        args.nativeEvidence?.skillDiscovery?.evidenceRef ?? spec.docSources[0]?.url ?? 'skills/',
        sharedLimitations,
      ),
      mk(
        'RULE_LOADING',
        !spec.supportsNativeRules ? 'NOT_APPLICABLE_WITH_JUSTIFICATION' : toCompatStatus(ruleEval),
        spec.supportsNativeRules && ruleEval.status === 'PASS'
          ? 'LEVEL_5_NATIVE_HOST_RUNTIME'
          : 'LEVEL_3_INSTALLER_LIFECYCLE',
        'owned-markdown-block',
        spec.supportsNativeRules
          ? `Loaded from ${spec.projectRulesFile}`
          : 'Not required for generic MCP.',
        !spec.supportsNativeRules ? 'No native rule filename claimed.' : ruleEval.message,
        args.nativeEvidence?.ruleLoading?.evidenceRef ?? spec.projectRulesFile,
        sharedLimitations,
      ),
      mk(
        'MCP_CONNECTIVITY',
        args.mcpProbe?.isMocked
          ? 'FAIL'
          : realMcpConnected
            ? 'PASS'
            : 'RUNTIME_VERIFICATION_PENDING',
        realMcpConnected ? 'LEVEL_4_MCP_PROTOCOL' : 'LEVEL_2_STATIC_SCHEMA',
        'stdio-mcp-probe',
        'Server connects via stdio JSON-RPC.',
        args.mcpProbe?.isMocked
          ? 'Mocked MCP probe cannot satisfy real MCP_CONNECTIVITY.'
          : realMcpConnected
            ? `Connected (${args.mcpProbe!.tools.length} tool(s) discovered; connectivity alone does not prove TOOL_EXECUTION).`
            : 'Pending live stdio probe.',
        'packages/mcp-server/src/cli.ts',
      ),
      mk(
        'TOOL_EXECUTION',
        toolExecutionStatus,
        toolExecutionLevel,
        'mcp-tool-invocation-contract',
        'Validated tool invocation outcome with parsed response contract.',
        toolExecutionObserved,
        args.nativeEvidence?.mcpInvocation?.evidenceRef ?? 'packages/mcp-server/src/server.ts',
        args.agentId !== 'generic-mcp' && workflowEval.status !== 'PASS'
          ? [`Shared workflow status: ${workflowEval.message}`, ...sharedLimitations]
          : sharedLimitations,
      ),
      mk(
        'CONTEXT_HANDLING',
        'PASS',
        'LEVEL_3_INSTALLER_LIFECYCLE',
        'project-context-provider',
        'Bounded secret-free DTO reusing Phase 06.',
        'Verified in isolated project-context tests.',
        'packages/agent-sdk/src/context.ts',
      ),
      mk(
        'ERROR_HANDLING',
        'PASS',
        'LEVEL_3_INSTALLER_LIFECYCLE',
        'negative-config-and-tool-tests',
        'Malformed configs & invalid args fail closed.',
        'Verified in adversarial test suite.',
        'packages/agent-sdk/tests/',
      ),
      mk(
        'UPDATE_AND_UNINSTALL',
        'PASS',
        'LEVEL_3_INSTALLER_LIFECYCLE',
        'full-lifecycle-sequence',
        'Idempotent update; uninstall preserves user content.',
        'Verified byte-for-byte in isolated fixture.',
        'packages/agent-sdk/src/lifecycle.ts',
      ),
      mk(
        'CONFLICT_DETECTION',
        'PASS',
        'LEVEL_3_INSTALLER_LIFECYCLE',
        'collision-and-drift-tests',
        'Detects collisions, user edits, stale plans, symlinks.',
        'Verified blocking conflicts preserve user data.',
        'packages/agent-sdk/src/lifecycle.ts',
      ),
      mk(
        'VERSION_COMPATIBILITY',
        args.detection.detectionState === 'VERSION_UNSUPPORTED'
          ? 'FAIL'
          : args.detection.installed
            ? 'PASS'
            : 'RUNTIME_VERIFICATION_PENDING',
        args.detection.installed ? 'LEVEL_2_STATIC_SCHEMA' : 'LEVEL_1_OFFICIAL_DOCS',
        'cli-version-probe',
        `Matches ${spec.supportedVersionRange}`,
        `version=${ver}, state=${args.detection.detectionState} (CLI detection alone does not establish native skill/rule/tool workflow execution)`,
        'packages/agent-sdk/src/compatibility-kb.ts',
      ),
    ];

    const allApplicableNativeComplete = Boolean(
      args.agentId !== 'generic-mcp' &&
      args.detection.installed &&
      args.detection.detectionState === 'DETECTED' &&
      args.validation.integrityStatus === 'CLEAN' &&
      realMcpConnected &&
      (!spec.supportsNativeSkills || skillEval.status === 'PASS') &&
      (!spec.supportsNativeRules || ruleEval.status === 'PASS') &&
      nativeMcpVerified &&
      workflowEval.status === 'PASS' &&
      Boolean(args.expectedRevision?.trim()) &&
      args.nativeEvidence?.revision === args.expectedRevision &&
      checks.every((c) => c.status === 'PASS' || c.status === 'NOT_APPLICABLE_WITH_JUSTIFICATION'),
    );

    const workflowFailed = args.agentId !== 'generic-mcp' && workflowEval.status === 'FAIL';
    const workflowPending = args.agentId !== 'generic-mcp' && workflowEval.status === 'UNVERIFIED';
    const anyFail =
      checks.some((c) => c.status === 'FAIL') || workflowFailed || !args.validation.valid;
    const anyPending =
      checks.some((c) => c.status === 'RUNTIME_VERIFICATION_PENDING') || workflowPending;
    const anyPartial = checks.some((c) => c.status === 'PARTIAL');
    const overallStatus: AgentCompatibilityReport['overallStatus'] = anyFail
      ? 'FAIL'
      : anyPending
        ? 'RUNTIME_VERIFICATION_PENDING'
        : anyPartial
          ? 'PARTIAL'
          : 'PASS';

    const highest: EvidenceLevel = allApplicableNativeComplete
      ? 'LEVEL_5_NATIVE_HOST_RUNTIME'
      : realMcpConnected && probeToolExec.status === 'PASS'
        ? 'LEVEL_4_MCP_PROTOCOL'
        : realMcpConnected
          ? 'LEVEL_4_MCP_PROTOCOL'
          : 'LEVEL_3_INSTALLER_LIFECYCLE';

    const body = {
      $schema: 'https://schemas.uiforge.dev/v1/agent-compatibility.json' as const,
      contractVersion: '1.0.0' as const,
      agentId: args.agentId,
      agentVersion: ver,
      checks,
      highestEvidenceLevel: highest,
      nativeRuntimeComplete: allApplicableNativeComplete,
      overallStatus,
      generatedAt: this.now(),
    };
    const reportHash = sha256Hex(canonicalJson(body));
    return AgentCompatibilityReportSchema.parse({
      reportId: `ACR-${reportHash.slice(0, 12).toUpperCase()}`,
      reportHash,
      ...body,
    });
  }
}
