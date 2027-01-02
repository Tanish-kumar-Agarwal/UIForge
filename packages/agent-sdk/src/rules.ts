import type {
  AgentId,
  AgentProjectContext,
  CanonicalSkillId,
  InstallConflict,
  InstallOperation,
  OwnershipManifest,
} from '@uiforge/contracts';
import { AGENT_CONVENTIONS } from './compatibility-kb.js';
import { mergeOwnedMarkdownBlock } from './config-merge.js';
import { resolveAuthorizedTarget, sha256Hex } from './security.js';
import type { FsPort, InstallPlanOptions, RuleInstaller } from './types.js';

export class DefaultRuleInstaller implements RuleInstaller {
  constructor(private readonly fsPort: FsPort) {}

  public renderRules(args: {
    agentId: AgentId;
    context?: AgentProjectContext;
    canonicalSkillIds: ReadonlyArray<CanonicalSkillId>;
  }): string {
    const spec = AGENT_CONVENTIONS[args.agentId];
    const fw = args.context
      ? `Detected stack: ${args.context.framework} (${args.context.packageManager})`
      : 'Run `scan_project` before proposing edits.';
    return [
      `## UIForge Frontend Intelligence Rules (${spec.displayName})`,
      '',
      `- ${fw}`,
      '- Use authoritative UIForge MCP tools (`scan_project`, `analyze_requirements`, `build_product_specification`, `build_ux_architecture`, `evaluate_ux_intelligence`) rather than guessing.',
      '- Preserve brownfield routes, tokens, user-modified files, and explicit exclusions.',
      '- Never claim WCAG 2.2 AA conformance from automated checks alone; keep manual review status honest (`MANUAL_REVIEW_PENDING`).',
      '- Never fabricate design approvals or upgrade conceptual components to production-verified status.',
      `- Available canonical skills: ${args.canonicalSkillIds.map((s) => `\`${s}\``).join(', ')}.`,
    ].join('\n');
  }

  public planRules(args: {
    agentId: AgentId;
    targetRoot: string;
    scope: 'PROJECT' | 'USER';
    mode: InstallPlanOptions['mode'];
    context?: AgentProjectContext;
    canonicalSkillIds: ReadonlyArray<CanonicalSkillId>;
    existingManifest?: OwnershipManifest;
    allowOverwriteUserModified?: boolean;
  }) {
    const operations: InstallOperation[] = [];
    const conflicts: InstallConflict[] = [];
    const contents = new Map<string, string>();
    const spec = AGENT_CONVENTIONS[args.agentId];
    if (!spec.supportsNativeRules) {
      return { operations, conflicts, contents };
    }

    const rel = args.scope === 'PROJECT' ? spec.projectRulesFile : spec.userRulesFileRelativeToHome;
    const resolved = resolveAuthorizedTarget(args.targetRoot, rel, this.fsPort);
    if (resolved.symlinkDetected) {
      conflicts.push({
        conflictId: 'CNF-RULE-SYM',
        kind: 'SYMLINK_DETECTED',
        targetPath: resolved.normalizedRelative,
        severity: 'BLOCKING',
        message: `Symlink detected at '${resolved.normalizedRelative}'.`,
        resolutionOptions: ['Remove symlink or choose safe workspace root.'],
      });
      return { operations, conflicts, contents };
    }

    const exists = this.fsPort.exists(resolved.absPath);
    const existing = exists ? this.fsPort.readFile(resolved.absPath) : undefined;
    const currentHash = existing !== undefined ? sha256Hex(existing) : undefined;
    const body = this.renderRules({
      agentId: args.agentId,
      context: args.context,
      canonicalSkillIds: args.canonicalSkillIds,
    });
    const merged = mergeOwnedMarkdownBlock(
      existing,
      body,
      args.mode === 'UNINSTALL' ? 'REMOVE' : 'UPSERT',
    );

    if (merged.collision) {
      conflicts.push({
        conflictId: 'CNF-RULE-MARKERS',
        kind: 'RULE_CONFLICT',
        targetPath: resolved.normalizedRelative,
        severity: 'BLOCKING',
        message: merged.collisionMessage ?? 'Rule block conflict detected.',
        resolutionOptions: ['Repair UIFORGE marker delimiters manually.'],
      });
      return { operations, conflicts, contents };
    }

    if (!merged.changed) {
      operations.push({
        opId: 'OP-SKIP-RULES',
        action: 'SKIP',
        kind: 'RULE_BLOCK',
        artifactId: `rules:${args.agentId}`,
        targetPath: resolved.normalizedRelative,
        expectedPreconditionHash: currentHash,
        nextContentHash: currentHash,
        requiresAuthorization: false,
        ownershipStatus: 'OWNED_CLEAN',
        description: 'Managed UIForge instruction block already synchronized (idempotent).',
      });
      return { operations, conflicts, contents };
    }

    operations.push({
      opId: args.mode === 'UNINSTALL' ? 'OP-REM-RULES' : exists ? 'OP-MRG-RULES' : 'OP-ADD-RULES',
      action: args.mode === 'UNINSTALL' ? 'MERGE' : exists ? 'MERGE' : 'CREATE',
      kind: 'RULE_BLOCK',
      artifactId: `rules:${args.agentId}`,
      targetPath: resolved.normalizedRelative,
      expectedPreconditionHash: currentHash,
      nextContentHash: sha256Hex(merged.content),
      requiresAuthorization: true,
      ownershipStatus: exists ? 'OWNED_CLEAN' : 'NEW_UIFORGE',
      description:
        args.mode === 'UNINSTALL'
          ? 'Remove managed UIForge rule block while preserving user instructions.'
          : 'Insert or update managed UIForge rule block preserving existing user instructions.',
    });
    contents.set(resolved.normalizedRelative, merged.content);
    return { operations, conflicts, contents };
  }
}
