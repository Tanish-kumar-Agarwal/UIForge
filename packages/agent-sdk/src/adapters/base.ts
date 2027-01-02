import {
  type AgentAdapter,
  type AgentSdkPorts,
  type CommandInstaller,
  type InstallPlanOptions,
  type IntegrationValidator,
  type MCPConfigurator,
  type ProjectContextProvider,
  type RuleInstaller,
  type SkillInstaller,
} from '../types.js';
import {
  CanonicalSkillIdSchema,
  InstallTransactionResultSchema,
  type AgentCapabilities,
  type AgentCompatibilityReport,
  type AgentDetectionResult,
  type AgentId,
  type AgentProjectContext,
  type InstallPlan,
  type InstallTransactionResult,
  type IntegrationValidationReport,
  type OwnershipManifest,
  type SkillRoutingDecision,
} from '@uiforge/contracts';
import { DefaultCommandInstaller } from '../commands.js';
import { AGENT_CONVENTIONS } from '../compatibility-kb.js';
import { DefaultProjectContextProvider } from '../context.js';
import { buildAgentCapabilities, detectAgent } from '../detection.js';
import { applyInstallPlan, finalizeInstallPlan, type BuiltPlanBundle } from '../lifecycle.js';
import { DefaultMCPConfigurator } from '../mcp-config.js';
import { DefaultRuleInstaller } from '../rules.js';
import { canonicalJson, sha256Hex } from '../security.js';
import { DefaultSkillInstaller, routeSkillsForTask } from '../skills.js';
import { DefaultIntegrationValidator } from '../validator.js';

export interface FullAgentSdkAdapter extends AgentAdapter {
  readonly skillInstaller: SkillInstaller;
  readonly ruleInstaller: RuleInstaller;
  readonly mcpConfigurator: MCPConfigurator;
  readonly commandInstaller: CommandInstaller;
  readonly contextProvider: ProjectContextProvider;
  readonly integrationValidator: IntegrationValidator;
  buildCompatibilityReport(args: {
    detection: AgentDetectionResult;
    validation: IntegrationValidationReport;
    mcpProbe?: Awaited<ReturnType<MCPConfigurator['testConnectivity']>>;
    /** @deprecated Cannot establish Level 5 by itself; pass nativeEvidence. */
    nativeDiscoveryVerified?: boolean;
    nativeEvidence?: Parameters<
      IntegrationValidator['buildCompatibilityReport']
    >[0]['nativeEvidence'];
    expectedRevision?: string;
    platform?: 'win32' | 'linux' | 'darwin' | 'cross-platform';
  }): AgentCompatibilityReport;
  planWithBundle(
    options: InstallPlanOptions,
    detection?: AgentDetectionResult,
    context?: AgentProjectContext,
  ): BuiltPlanBundle;
}

function computePlanBodyHash(plan: InstallPlan): string {
  const { planId: _id, planHash: _hash, ...body } = plan;
  return sha256Hex(canonicalJson(body));
}

export function createAgentAdapter(agentId: AgentId, ports: AgentSdkPorts): FullAgentSdkAdapter {
  const skillInstaller = new DefaultSkillInstaller(ports.fs, ports.catalogRoot);
  const ruleInstaller = new DefaultRuleInstaller(ports.fs);
  const mcpConfigurator = new DefaultMCPConfigurator(ports.fs, ports.mcpProbe);
  const commandInstaller = new DefaultCommandInstaller(ports.fs);
  const contextProvider = new DefaultProjectContextProvider(ports.fs, ports.now);
  const integrationValidator = new DefaultIntegrationValidator(ports.fs, ports.now);
  const planBundles = new Map<string, BuiltPlanBundle>();

  const resolveScopeRoot = (projectRoot: string, scope: InstallPlanOptions['scope']): string => {
    if (scope === 'USER' && ports.userHome) return ports.userHome;
    return projectRoot;
  };

  const planWithBundle = (
    options: InstallPlanOptions,
    _detection?: AgentDetectionResult,
    context?: AgentProjectContext,
  ): BuiltPlanBundle => {
    const spec = AGENT_CONVENTIONS[agentId];
    const targetRoot = resolveScopeRoot(options.projectRoot, options.scope);
    const operations: InstallPlan['operations'] = [];
    const conflicts: InstallPlan['conflicts'] = [];
    const contents = new Map<string, string>();
    const canonicalHashes = new Map<string, string>();
    const limitations: string[] = [];

    const skillIds = options.skillIds ?? CanonicalSkillIdSchema.options;
    const skillPlan = skillInstaller.planSkills({
      agentId,
      targetRoot,
      scope: options.scope,
      skillIds,
      mode: options.mode,
      existingManifest: options.existingManifest,
      allowOverwriteUserModified: options.allowOverwriteUserModified,
    });
    operations.push(...skillPlan.operations);
    conflicts.push(...skillPlan.conflicts);
    for (const [k, v] of skillPlan.contents) contents.set(k, v);
    for (const [k, v] of skillPlan.canonicalHashes) canonicalHashes.set(k, v);

    const rulePlan = ruleInstaller.planRules({
      agentId,
      targetRoot,
      scope: options.scope,
      mode: options.mode,
      context,
      canonicalSkillIds: skillIds,
      existingManifest: options.existingManifest,
      allowOverwriteUserModified: options.allowOverwriteUserModified,
    });
    operations.push(...rulePlan.operations);
    conflicts.push(...rulePlan.conflicts);
    for (const [k, v] of rulePlan.contents) contents.set(k, v);

    if (options.mcpCommand && options.mcpCommand.length > 0) {
      const mcpPlan = mcpConfigurator.planMcp({
        agentId,
        targetRoot,
        scope: options.scope,
        mode: options.mode,
        serverName: options.mcpServerName ?? 'uiforge',
        command: options.mcpCommand,
        existingManifest: options.existingManifest,
        allowOverwriteUserModified: options.allowOverwriteUserModified,
      });
      operations.push(...mcpPlan.operations);
      conflicts.push(...mcpPlan.conflicts);
      limitations.push(...mcpPlan.limitations);
      for (const [k, v] of mcpPlan.contents) contents.set(k, v);
    }

    if (options.includeCommands) {
      const cmdPlan = commandInstaller.planCommands({
        agentId,
        targetRoot,
        scope: options.scope,
        mode: options.mode,
        existingManifest: options.existingManifest,
        allowOverwriteUserModified: options.allowOverwriteUserModified,
      });
      operations.push(...cmdPlan.operations);
      conflicts.push(...cmdPlan.conflicts);
      if (cmdPlan.unsupportedNote) limitations.push(cmdPlan.unsupportedNote);
      for (const [k, v] of cmdPlan.contents) contents.set(k, v);
    }

    if (options.includeHooks) {
      limitations.push(
        spec.supportsHooks
          ? `Hooks for ${spec.displayName} are opt-in only; @uiforge/agent-sdk never auto-installs mutating, commit, or push hooks.`
          : `${spec.displayName} does not support native hooks in this adapter.`,
      );
    }

    if (options.scope === 'USER' && !ports.userHome) {
      conflicts.push({
        conflictId: 'CNF-NO-HOME',
        kind: 'SCOPE_CONFLICT',
        targetPath: targetRoot,
        severity: 'BLOCKING',
        message: 'USER scope requested without an explicit authorized userHome directory.',
        resolutionOptions: ['Use PROJECT scope', 'Pass an isolated userHome in AgentSdkPorts'],
      });
    }

    const bundle = finalizeInstallPlan({
      agentId,
      scope: options.scope,
      authorizedRoot: targetRoot,
      mode: options.mode,
      dryRun: options.dryRun ?? true,
      operations,
      conflicts,
      configMergeLimitations: limitations,
      contents,
      canonicalHashes,
    });
    planBundles.set(bundle.plan.planHash, bundle);
    return bundle;
  };

  return {
    agentId,
    skillInstaller,
    ruleInstaller,
    mcpConfigurator,
    commandInstaller,
    contextProvider,
    integrationValidator,
    planWithBundle,

    detect(
      projectRoot: string,
      options?: { checkUserScope?: boolean; timeoutMs?: number },
    ): Promise<AgentDetectionResult> {
      return detectAgent({
        agentId,
        projectRoot,
        fsPort: ports.fs,
        processPort: ports.process,
        userHome: ports.userHome,
        platform: ports.platform,
        checkUserScope: options?.checkUserScope,
        timeoutMs: options?.timeoutMs,
        now: ports.now,
      });
    },

    assessCapabilities(detection: AgentDetectionResult, projectRoot: string): AgentCapabilities {
      return buildAgentCapabilities({
        detection,
        projectRoot,
        fsPort: ports.fs,
        now: ports.now,
      });
    },

    plan(
      options: InstallPlanOptions,
      detection?: AgentDetectionResult,
      context?: AgentProjectContext,
    ): InstallPlan {
      return planWithBundle(options, detection, context).plan;
    },

    apply(
      plan: InstallPlan,
      options: { authorized: boolean; agentVersion: string; existingManifest?: OwnershipManifest },
    ): InstallTransactionResult {
      const recomputedHash = computePlanBodyHash(plan);
      if (recomputedHash !== plan.planHash) {
        return InstallTransactionResultSchema.parse({
          planId: plan.planId,
          agentId: plan.agentId,
          scope: plan.scope,
          status: 'BLOCKED_CONFLICT',
          appliedOpIds: [],
          skippedOpIds: [],
          failedOpIds: [],
          rolledBackOpIds: [],
          backupsCreated: [],
          diagnostics: [
            'STALE_PLAN_HASH: Plan object hash mismatch (plan was modified after planning).',
          ],
          recoveryInstructions: ['Regenerate a fresh plan and re-authorize before applying.'],
        });
      }
      const bundle = planBundles.get(plan.planHash);
      if (!bundle) {
        return InstallTransactionResultSchema.parse({
          planId: plan.planId,
          agentId: plan.agentId,
          scope: plan.scope,
          status: 'BLOCKED_CONFLICT',
          appliedOpIds: [],
          skippedOpIds: [],
          failedOpIds: [],
          rolledBackOpIds: [],
          backupsCreated: [],
          diagnostics: [
            'Plan was not produced by this adapter instance or rendered payloads are unavailable.',
          ],
          recoveryInstructions: [
            'Generate the plan via adapter.plan() immediately before adapter.apply().',
          ],
        });
      }
      return applyInstallPlan({
        bundle,
        fsPort: ports.fs,
        authorized: options.authorized,
        agentVersion: options.agentVersion,
        existingManifest: options.existingManifest,
        now: ports.now,
      });
    },

    async validate(args): Promise<IntegrationValidationReport> {
      const detection = await detectAgent({
        agentId,
        projectRoot: args.projectRoot,
        fsPort: ports.fs,
        processPort: ports.process,
        userHome: ports.userHome,
        platform: ports.platform,
        now: ports.now,
      });
      const capabilities = buildAgentCapabilities({
        detection,
        projectRoot: args.projectRoot,
        fsPort: ports.fs,
        now: ports.now,
      });
      const mcpProbe =
        args.probeMcp && args.mcpCommand
          ? await mcpConfigurator.testConnectivity({
              agentId,
              command: args.mcpCommand,
              cwd: args.projectRoot,
            })
          : undefined;
      return integrationValidator.validate({
        agentId,
        targetRoot: resolveScopeRoot(args.projectRoot, args.scope),
        scope: args.scope,
        detection,
        capabilities,
        manifest: args.manifest,
        mcpProbe,
        nativeDiscoveryVerified: args.nativeDiscoveryVerified,
        nativeEvidence: args.nativeEvidence,
        expectedRevision: args.expectedRevision,
      });
    },

    buildCompatibilityReport(args): AgentCompatibilityReport {
      return integrationValidator.buildCompatibilityReport({
        agentId,
        detection: args.detection,
        validation: args.validation,
        mcpProbe: args.mcpProbe,
        nativeDiscoveryVerified: args.nativeDiscoveryVerified,
        nativeEvidence: args.nativeEvidence,
        expectedRevision: args.expectedRevision,
        platform: args.platform,
      });
    },

    routeSkills(taskIntent: string, stage?: string): SkillRoutingDecision {
      return routeSkillsForTask(skillInstaller.discoverCanonical(), taskIntent, stage);
    },
  };
}
