import type {
  AgentId,
  InstallConflict,
  InstallOperation,
  OwnershipManifest,
} from '@uiforge/contracts';
import { AGENT_CONVENTIONS } from './compatibility-kb.js';
import { mergeCodexTomlMcp, mergeMcpServersJson, mergeOpenCodeMcpJson } from './config-merge.js';
import { resolveAuthorizedTarget, sha256Hex } from './security.js';
import type {
  FsPort,
  InstallPlanOptions,
  MCPConfigurator,
  McpProbePort,
  McpProbeResult,
} from './types.js';

export class DefaultMCPConfigurator implements MCPConfigurator {
  constructor(
    private readonly fsPort: FsPort,
    private readonly mcpProbe?: McpProbePort,
  ) {}

  public getConfigPath(agentId: AgentId, _targetRoot: string, scope: 'PROJECT' | 'USER'): string {
    const spec = AGENT_CONVENTIONS[agentId];
    return scope === 'PROJECT' ? spec.projectMcpConfigFile : spec.userMcpConfigRelativeToHome;
  }

  public planMcp(args: {
    agentId: AgentId;
    targetRoot: string;
    scope: 'PROJECT' | 'USER';
    mode: InstallPlanOptions['mode'];
    serverName: string;
    command: ReadonlyArray<string>;
    existingManifest?: OwnershipManifest;
    allowOverwriteUserModified?: boolean;
  }) {
    const operations: InstallOperation[] = [];
    const conflicts: InstallConflict[] = [];
    const contents = new Map<string, string>();
    const spec = AGENT_CONVENTIONS[args.agentId];
    const rel = this.getConfigPath(args.agentId, args.targetRoot, args.scope);
    const resolved = resolveAuthorizedTarget(args.targetRoot, rel, this.fsPort);

    if (resolved.symlinkDetected) {
      conflicts.push({
        conflictId: 'CNF-MCP-SYM',
        kind: 'SYMLINK_DETECTED',
        targetPath: resolved.normalizedRelative,
        severity: 'BLOCKING',
        message: `Symlink detected at MCP config '${resolved.normalizedRelative}'.`,
        resolutionOptions: ['Remove symlink or select authorized root.'],
      });
      return { operations, conflicts, contents, limitations: [] };
    }

    const exists = this.fsPort.exists(resolved.absPath);
    const existing = exists ? this.fsPort.readFile(resolved.absPath) : undefined;
    const currentHash = existing !== undefined ? sha256Hex(existing) : undefined;
    const isOwnedExisting = (args.existingManifest?.entries ?? []).some(
      (e) =>
        e.kind === 'MCP_ENTRY' &&
        e.artifactId === `mcp:${args.serverName}` &&
        e.relativePath === resolved.normalizedRelative,
    );
    const action = args.mode === 'UNINSTALL' ? 'REMOVE' : 'UPSERT';

    let merged;
    try {
      if (spec.mcpConfigFormat === 'OPENCODE_JSON') {
        merged = mergeOpenCodeMcpJson({
          existing,
          serverName: args.serverName,
          command: args.command,
          action,
          isOwnedExisting,
        });
      } else if (spec.mcpConfigFormat === 'CODEX_TOML') {
        merged = mergeCodexTomlMcp({
          existing,
          serverName: args.serverName,
          command: args.command,
          action,
          isOwnedExisting,
        });
      } else {
        merged = mergeMcpServersJson({
          existing,
          fileLabel: resolved.normalizedRelative,
          serverName: args.serverName,
          command: args.command,
          action,
          isOwnedExisting,
        });
      }
    } catch (err) {
      conflicts.push({
        conflictId: 'CNF-MCP-MALFORMED',
        kind: 'MALFORMED_CONFIG',
        targetPath: resolved.normalizedRelative,
        severity: 'BLOCKING',
        message: (err as Error).message,
        resolutionOptions: ['Fix malformed syntax in configuration file before retrying.'],
      });
      return { operations, conflicts, contents, limitations: [] };
    }

    if (merged.collision) {
      conflicts.push({
        conflictId: 'CNF-MCP-COLLISION',
        kind: 'MCP_SERVER_COLLISION',
        targetPath: resolved.normalizedRelative,
        severity: 'BLOCKING',
        message: merged.collisionMessage ?? 'MCP server name collision detected.',
        resolutionOptions: ['Choose a unique serverName', 'Remove conflicting entry manually'],
      });
      return { operations, conflicts, contents, limitations: merged.limitations };
    }

    if (!merged.changed) {
      operations.push({
        opId: 'OP-SKIP-MCP',
        action: 'SKIP',
        kind: 'MCP_ENTRY',
        artifactId: `mcp:${args.serverName}`,
        targetPath: resolved.normalizedRelative,
        expectedPreconditionHash: currentHash,
        nextContentHash: currentHash,
        requiresAuthorization: false,
        ownershipStatus: 'OWNED_CLEAN',
        description: `MCP entry '${args.serverName}' already synchronized (idempotent).`,
      });
      return { operations, conflicts, contents, limitations: merged.limitations };
    }

    operations.push({
      opId: args.mode === 'UNINSTALL' ? 'OP-REM-MCP' : exists ? 'OP-MRG-MCP' : 'OP-ADD-MCP',
      action: args.mode === 'UNINSTALL' ? 'MERGE' : exists ? 'MERGE' : 'CREATE',
      kind: 'MCP_ENTRY',
      artifactId: `mcp:${args.serverName}`,
      targetPath: resolved.normalizedRelative,
      expectedPreconditionHash: currentHash,
      nextContentHash: sha256Hex(merged.content),
      requiresAuthorization: true,
      ownershipStatus: isOwnedExisting ? 'OWNED_CLEAN' : exists ? 'OWNED_CLEAN' : 'NEW_UIFORGE',
      description:
        args.mode === 'UNINSTALL'
          ? `Remove UIForge-owned MCP server '${args.serverName}' while preserving unrelated entries.`
          : `Configure local stdio MCP server '${args.serverName}' for ${spec.displayName}.`,
    });
    contents.set(resolved.normalizedRelative, merged.content);
    return { operations, conflicts, contents, limitations: merged.limitations };
  }

  public async testConnectivity(args: {
    agentId: AgentId;
    command: ReadonlyArray<string>;
    cwd?: string;
    timeoutMs?: number;
  }): Promise<McpProbeResult> {
    if (!this.mcpProbe) {
      return { connected: false, tools: [], error: 'No MCP probe adapter configured.' };
    }
    return this.mcpProbe.probe({
      agentId: args.agentId,
      command: args.command,
      cwd: args.cwd,
      timeoutMs: args.timeoutMs ?? 15_000,
    });
  }
}
