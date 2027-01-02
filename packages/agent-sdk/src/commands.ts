import type {
  AgentId,
  InstallConflict,
  InstallOperation,
  OwnershipManifest,
} from '@uiforge/contracts';
import { AGENT_CONVENTIONS } from './compatibility-kb.js';
import { resolveAuthorizedTarget, sha256Hex } from './security.js';
import type { CommandInstaller, FsPort, InstallPlanOptions } from './types.js';

const CANONICAL_COMMANDS: ReadonlyArray<{ name: string; description: string; body: string }> = [
  {
    name: 'uiforge-audit',
    description: 'Run read-only UIForge project scan and UX/accessibility audit',
    body: 'Call `scan_project` on the current repository root, then summarize detected stack, brownfield constraints, and recommended UIForge skills. Do not modify files.',
  },
  {
    name: 'uiforge-spec',
    description: 'Analyze user requirements into a validated ProductSpecification',
    body: 'Call `analyze_requirements` followed by `build_product_specification` for `$ARGUMENTS`. Preserve explicit exclusions and open questions honestly.',
  },
];

export class DefaultCommandInstaller implements CommandInstaller {
  constructor(private readonly fsPort: FsPort) {}

  public planCommands(args: {
    agentId: AgentId;
    targetRoot: string;
    scope: 'PROJECT' | 'USER';
    mode: InstallPlanOptions['mode'];
    existingManifest?: OwnershipManifest;
    allowOverwriteUserModified?: boolean;
  }) {
    const operations: InstallOperation[] = [];
    const conflicts: InstallConflict[] = [];
    const contents = new Map<string, string>();
    const spec = AGENT_CONVENTIONS[args.agentId];
    if (!spec.supportsNativeCommands || !spec.projectCommandsDir) {
      return {
        operations,
        conflicts,
        contents,
        unsupportedNote: `${spec.displayName} does not declare native custom slash-command files; invoke UIForge MCP tools or skills directly instead.`,
      };
    }

    const baseDir =
      args.scope === 'PROJECT'
        ? spec.projectCommandsDir
        : (spec.userCommandsDirRelativeToHome ?? spec.projectCommandsDir);
    const owned = new Map(
      (args.existingManifest?.entries ?? [])
        .filter((e) => e.kind === 'COMMAND')
        .map((e) => [e.relativePath, e]),
    );

    for (const cmd of CANONICAL_COMMANDS) {
      const rel = `${baseDir}/${cmd.name}.md`;
      const resolved = resolveAuthorizedTarget(args.targetRoot, rel, this.fsPort);
      if (resolved.symlinkDetected) {
        conflicts.push({
          conflictId: `CNF-CMD-SYM-${cmd.name}`,
          kind: 'SYMLINK_DETECTED',
          targetPath: resolved.normalizedRelative,
          severity: 'BLOCKING',
          message: `Symlink detected at '${resolved.normalizedRelative}'; refusing automatic write.`,
          resolutionOptions: ['Remove symlink manually or select a different directory.'],
        });
        continue;
      }
      const exists = this.fsPort.exists(resolved.absPath);
      const currentHash = exists ? sha256Hex(this.fsPort.readFile(resolved.absPath)) : undefined;
      const ownedEntry = owned.get(resolved.normalizedRelative);
      const rendered = `---\ndescription: "${cmd.description}"\n---\n\n${cmd.body}\n`;
      const nextHash = sha256Hex(rendered);

      if (args.mode === 'UNINSTALL') {
        if (!exists || !ownedEntry) continue;
        if (currentHash !== ownedEntry.installedContentHash && !args.allowOverwriteUserModified) {
          conflicts.push({
            conflictId: `CNF-CMD-MOD-${cmd.name}`,
            kind: 'USER_MODIFIED_ARTIFACT',
            targetPath: resolved.normalizedRelative,
            severity: 'BLOCKING',
            message: `Command '${cmd.name}' was modified by the user; preserving on uninstall.`,
            resolutionOptions: ['Keep file', 'Authorize explicit removal'],
          });
          continue;
        }
        operations.push({
          opId: `OP-DEL-CMD-${cmd.name}`,
          action: 'DELETE',
          kind: 'COMMAND',
          artifactId: `command:${cmd.name}`,
          targetPath: resolved.normalizedRelative,
          expectedPreconditionHash: currentHash,
          requiresAuthorization: true,
          ownershipStatus: 'OWNED_CLEAN',
          description: `Remove UIForge-owned command '${cmd.name}'.`,
        });
        continue;
      }

      if (!exists) {
        operations.push({
          opId: `OP-ADD-CMD-${cmd.name}`,
          action: 'CREATE',
          kind: 'COMMAND',
          artifactId: `command:${cmd.name}`,
          targetPath: resolved.normalizedRelative,
          nextContentHash: nextHash,
          requiresAuthorization: true,
          ownershipStatus: 'NEW_UIFORGE',
          description: `Install slash command '/${cmd.name}' for ${spec.displayName}.`,
        });
        contents.set(resolved.normalizedRelative, rendered);
      } else if (currentHash === nextHash) {
        operations.push({
          opId: `OP-SKIP-CMD-${cmd.name}`,
          action: 'SKIP',
          kind: 'COMMAND',
          artifactId: `command:${cmd.name}`,
          targetPath: resolved.normalizedRelative,
          expectedPreconditionHash: currentHash,
          nextContentHash: nextHash,
          requiresAuthorization: false,
          ownershipStatus: 'OWNED_CLEAN',
          description: `Command '/${cmd.name}' already synchronized (idempotent).`,
        });
      } else if (!ownedEntry) {
        conflicts.push({
          conflictId: `CNF-CMD-COL-${cmd.name}`,
          kind: 'COMMAND_COLLISION',
          targetPath: resolved.normalizedRelative,
          severity: 'BLOCKING',
          message: `Existing unowned command collides at '${resolved.normalizedRelative}'.`,
          resolutionOptions: ['Rename existing command', 'Skip command installation'],
        });
      } else {
        operations.push({
          opId: `OP-UPD-CMD-${cmd.name}`,
          action: 'UPDATE',
          kind: 'COMMAND',
          artifactId: `command:${cmd.name}`,
          targetPath: resolved.normalizedRelative,
          expectedPreconditionHash: currentHash,
          nextContentHash: nextHash,
          requiresAuthorization: true,
          ownershipStatus: 'OWNED_CLEAN',
          description: `Update UIForge-owned command '/${cmd.name}'.`,
        });
        contents.set(resolved.normalizedRelative, rendered);
      }
    }

    return { operations, conflicts, contents };
  }
}
