import * as path from 'node:path';
import {
  InstallPlanSchema,
  InstallTransactionResultSchema,
  OwnershipManifestSchema,
  type InstallConflict,
  type InstallOperation,
  type InstallPlan,
  type InstallTransactionResult,
  type OwnershipEntry,
  type OwnershipManifest,
} from '@uiforge/contracts';
import { canonicalJson, resolveAuthorizedTarget, sha256Hex } from './security.js';
import type { FsPort } from './types.js';

export interface BuiltPlanBundle {
  plan: InstallPlan;
  contents: Map<string, string>;
  canonicalHashes: Map<string, string>;
}

export function finalizeInstallPlan(args: {
  agentId: InstallPlan['agentId'];
  scope: InstallPlan['scope'];
  authorizedRoot: string;
  mode: InstallPlan['mode'];
  dryRun: boolean;
  operations: InstallOperation[];
  conflicts: InstallConflict[];
  configMergeLimitations: string[];
  contents: Map<string, string>;
  canonicalHashes: Map<string, string>;
}): BuiltPlanBundle {
  const hasBlockingConflict = args.conflicts.some((c) => c.severity === 'BLOCKING');
  const needsAuth = args.operations.some((o) => o.requiresAuthorization);
  const body = {
    agentId: args.agentId,
    scope: args.scope,
    authorizedRoot: path.resolve(args.authorizedRoot),
    mode: args.mode,
    dryRun: args.dryRun,
    operations: args.operations,
    conflicts: args.conflicts,
    requiredPermissions: needsAuth ? ['fs:write:authorized-root'] : [],
    configMergeLimitations: args.configMergeLimitations,
    valid: !hasBlockingConflict,
  };
  const planHash = sha256Hex(canonicalJson(body));
  const planId = `IPL-${planHash.slice(0, 12).toUpperCase()}`;
  return {
    plan: InstallPlanSchema.parse({ planId, planHash, ...body }),
    contents: args.contents,
    canonicalHashes: args.canonicalHashes,
  };
}

/**
 * Applies a validated install plan with precondition-hash integrity checks, lockfile guard against
 * concurrent installers, per-file backups, best-effort rollback on partial failure, and
 * explicit partial-recovery diagnostics. SHA-256 hashes detect accidental or out-of-band drift
 * (integrity checksums, not cryptographic authentication against a caller holding the adapter process).
 * NEVER claims multi-file FS writes are inherently atomic.
 */
export function applyInstallPlan(args: {
  bundle: BuiltPlanBundle;
  fsPort: FsPort;
  authorized: boolean;
  agentVersion: string;
  existingManifest?: OwnershipManifest;
  now?: () => string;
}): InstallTransactionResult {
  const { plan, contents, canonicalHashes } = args.bundle;
  const now = (args.now ?? (() => new Date().toISOString()))();
  const absRoot = path.resolve(plan.authorizedRoot);

  if (plan.dryRun) {
    return InstallTransactionResultSchema.parse({
      planId: plan.planId,
      agentId: plan.agentId,
      scope: plan.scope,
      status: 'DRY_RUN_ONLY',
      appliedOpIds: [],
      skippedOpIds: plan.operations.map((o) => o.opId),
      failedOpIds: [],
      rolledBackOpIds: [],
      backupsCreated: [],
      diagnostics: ['Dry-run plan validated; zero files modified.'],
      recoveryInstructions: [],
    });
  }

  if (plan.conflicts.some((c) => c.severity === 'BLOCKING')) {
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
      diagnostics: plan.conflicts.map((c) => `${c.kind}: ${c.message}`),
      recoveryInstructions: ['Resolve reported blocking conflicts before re-running plan & apply.'],
    });
  }

  const actionable = plan.operations.filter((o) => o.action !== 'SKIP');
  if (actionable.length === 0) {
    return InstallTransactionResultSchema.parse({
      planId: plan.planId,
      agentId: plan.agentId,
      scope: plan.scope,
      status: 'NO_OP_IDEMPOTENT',
      appliedOpIds: [],
      skippedOpIds: plan.operations.map((o) => o.opId),
      failedOpIds: [],
      rolledBackOpIds: [],
      backupsCreated: [],
      diagnostics: ['All artifacts already synchronized (idempotent no-op).'],
      recoveryInstructions: [],
    });
  }

  if (!args.authorized && actionable.some((o) => o.requiresAuthorization)) {
    return InstallTransactionResultSchema.parse({
      planId: plan.planId,
      agentId: plan.agentId,
      scope: plan.scope,
      status: 'BLOCKED_UNAUTHORIZED',
      appliedOpIds: [],
      skippedOpIds: [],
      failedOpIds: [],
      rolledBackOpIds: [],
      backupsCreated: [],
      diagnostics: ['Explicit write authorization required to apply non-dry-run plan.'],
      recoveryInstructions: ['Inspect the dry-run plan and rerun apply with authorized=true.'],
    });
  }

  // Re-verify preconditions before ANY write (detect stale plan!)
  for (const op of actionable) {
    const resolved = resolveAuthorizedTarget(absRoot, op.targetPath, args.fsPort);
    const exists = args.fsPort.exists(resolved.absPath);
    const actualHash = exists ? sha256Hex(args.fsPort.readFile(resolved.absPath)) : undefined;
    if (op.expectedPreconditionHash !== undefined && actualHash !== op.expectedPreconditionHash) {
      return InstallTransactionResultSchema.parse({
        planId: plan.planId,
        agentId: plan.agentId,
        scope: plan.scope,
        status: 'BLOCKED_CONFLICT',
        appliedOpIds: [],
        skippedOpIds: [],
        failedOpIds: [op.opId],
        rolledBackOpIds: [],
        backupsCreated: [],
        diagnostics: [`STALE_PLAN_HASH: '${op.targetPath}' changed between planning and applying.`],
        recoveryInstructions: ['Re-generate a fresh installation plan and re-authorize.'],
      });
    }
    if (op.action === 'CREATE' && exists) {
      return InstallTransactionResultSchema.parse({
        planId: plan.planId,
        agentId: plan.agentId,
        scope: plan.scope,
        status: 'BLOCKED_CONFLICT',
        appliedOpIds: [],
        skippedOpIds: [],
        failedOpIds: [op.opId],
        rolledBackOpIds: [],
        backupsCreated: [],
        diagnostics: [`STALE_PLAN_HASH: '${op.targetPath}' was created after plan generation.`],
        recoveryInstructions: ['Re-generate installation plan before applying.'],
      });
    }
  }

  // Lockfile guard against concurrent installer runs
  const lockRel = `.uiforge/locks/install-${plan.agentId}.lock`;
  const lockPath = resolveAuthorizedTarget(absRoot, lockRel, args.fsPort).absPath;
  if (args.fsPort.exists(lockPath)) {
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
      diagnostics: [`Concurrent install lock present at '${lockRel}'.`],
      recoveryInstructions: [
        'Wait for active installer to complete or verify stale lock before removing.',
      ],
    });
  }

  const appliedOpIds: string[] = [];
  const failedOpIds: string[] = [];
  const skippedOpIds = plan.operations.filter((o) => o.action === 'SKIP').map((o) => o.opId);
  const backupsCreated: string[] = [];
  const rollbackLog: Array<{
    opId: string;
    absPath: string;
    existed: boolean;
    prevContent?: string;
  }> = [];
  const manifestEntries = new Map<string, OwnershipEntry>(
    (args.existingManifest?.entries ?? []).map((e) => [`${e.kind}::${e.relativePath}`, e]),
  );

  try {
    args.fsPort.writeFile(lockPath, JSON.stringify({ planId: plan.planId, startedAt: now }));

    for (const op of actionable) {
      const resolved = resolveAuthorizedTarget(absRoot, op.targetPath, args.fsPort);
      const existed = args.fsPort.exists(resolved.absPath);
      const prevContent = existed ? args.fsPort.readFile(resolved.absPath) : undefined;
      let opBackupPath: string | undefined;
      try {
        if (existed && prevContent !== undefined) {
          const backupRel = `.uiforge/backups/${plan.planId}/${op.targetPath}`;
          const backupTarget = resolveAuthorizedTarget(absRoot, backupRel, args.fsPort);
          args.fsPort.writeFile(backupTarget.absPath, prevContent);
          backupsCreated.push(backupRel);
          opBackupPath = backupRel;
        }

        if (op.action === 'DELETE') {
          if (existed) args.fsPort.removeFile(resolved.absPath);
          manifestEntries.delete(`${op.kind}::${resolved.normalizedRelative}`);
        } else {
          const content = contents.get(resolved.normalizedRelative);
          if (content === undefined) {
            throw new Error(`Missing rendered content for operation '${op.opId}'.`);
          }
          args.fsPort.writeFile(resolved.absPath, content);
          const writtenHash = sha256Hex(content);
          if (plan.mode === 'UNINSTALL') {
            manifestEntries.delete(`${op.kind}::${resolved.normalizedRelative}`);
          } else {
            manifestEntries.set(`${op.kind}::${resolved.normalizedRelative}`, {
              artifactId: op.artifactId,
              kind: op.kind,
              agentId: plan.agentId,
              scope: plan.scope,
              relativePath: resolved.normalizedRelative,
              installedVersion: '1.0.0',
              installedContentHash: writtenHash,
              ...(canonicalHashes.get(resolved.normalizedRelative)
                ? { canonicalContentHash: canonicalHashes.get(resolved.normalizedRelative) }
                : {}),
              owner: 'uiforge',
              agentVersionAtInstall: args.agentVersion,
              ...(opBackupPath ? { backupPath: opBackupPath } : {}),
              provenanceNote: `Installed by @uiforge/agent-sdk plan ${plan.planId}.`,
            });
          }
        }
        rollbackLog.push({ opId: op.opId, absPath: resolved.absPath, existed, prevContent });
        appliedOpIds.push(op.opId);
      } catch (err) {
        failedOpIds.push(op.opId);
        // Attempt compensating rollback in reverse order
        const rolledBackOpIds: string[] = [];
        let rollbackFailed = false;
        for (const entry of [...rollbackLog].reverse()) {
          try {
            if (entry.existed && entry.prevContent !== undefined) {
              args.fsPort.writeFile(entry.absPath, entry.prevContent);
            } else if (!entry.existed && args.fsPort.exists(entry.absPath)) {
              args.fsPort.removeFile(entry.absPath);
            }
            rolledBackOpIds.push(entry.opId);
          } catch {
            rollbackFailed = true;
          }
        }
        return InstallTransactionResultSchema.parse({
          planId: plan.planId,
          agentId: plan.agentId,
          scope: plan.scope,
          status: rollbackFailed
            ? 'PARTIAL_FAILURE_MANUAL_RECOVERY_REQUIRED'
            : 'PARTIAL_FAILURE_ROLLED_BACK',
          appliedOpIds,
          skippedOpIds,
          failedOpIds,
          rolledBackOpIds,
          backupsCreated,
          diagnostics: [`Operation '${op.opId}' failed: ${(err as Error).message}`],
          recoveryInstructions: rollbackFailed
            ? [`Restore backed-up files from .uiforge/backups/${plan.planId}/ manually.`]
            : [
                'All prior writes were restored to pre-transaction state; resolve root error and retry.',
              ],
        });
      }
    }

    // Persist ownership manifest
    const manifestRel = `.uiforge/manifests/${plan.agentId}-${plan.scope.toLowerCase()}.json`;
    const manifestPath = resolveAuthorizedTarget(absRoot, manifestRel, args.fsPort).absPath;
    const manifest: OwnershipManifest = OwnershipManifestSchema.parse({
      $schema: 'https://schemas.uiforge.dev/v1/agent-ownership-manifest.json',
      manifestVersion: '1.0.0',
      agentId: plan.agentId,
      scope: plan.scope,
      authorizedRoot: absRoot,
      entries: [...manifestEntries.values()],
      updatedAt: now,
    });
    const manifestJson = `${JSON.stringify(manifest, null, 2)}\n`;
    args.fsPort.writeFile(manifestPath, manifestJson);

    return InstallTransactionResultSchema.parse({
      planId: plan.planId,
      agentId: plan.agentId,
      scope: plan.scope,
      status: 'APPLIED',
      appliedOpIds,
      skippedOpIds,
      failedOpIds: [],
      rolledBackOpIds: [],
      backupsCreated,
      diagnostics: [`Applied ${appliedOpIds.length} operation(s) cleanly.`],
      recoveryInstructions: [],
      manifestHash: sha256Hex(manifestJson),
    });
  } finally {
    if (args.fsPort.exists(lockPath)) {
      try {
        args.fsPort.removeFile(lockPath);
      } catch {
        // leave diagnostic if lock cleanup fails
      }
    }
  }
}
