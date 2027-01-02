import * as fs from 'node:fs';
import {
  ImplementationExecutionResultSchema,
  ImplementationPatchSetSchema,
  type ImplementationExecutionResult,
  type ImplementationPatchEntry,
  type ImplementationPatchSet,
} from '@uiforge/contracts';
import { generateGreenfieldSourceFiles } from './greenfield-executor.js';
import {
  applyTransactionalOperations,
  assertSafeImplPath,
  buildObservedChangeManifest,
  createUnifiedDiff,
  detectProtectedDiffRisks,
  isProtectedPath,
  resolveContainedTarget,
  snapshotWorkspaceHashes,
} from './security-fs.js';
import type { ExecuteImplementationOptions } from './types.js';
import { canonicalJson, deepFreeze, makeImplId, sha256 } from './utils.js';

function buildPatchSet(params: {
  plan: ExecuteImplementationOptions['plan'];
  workspaceRoot: string;
  desiredContents: Readonly<Record<string, string>>;
  previewOnly: boolean;
  applied: boolean;
}): ImplementationPatchSet {
  const { plan, workspaceRoot, desiredContents, previewOnly, applied } = params;
  const entries: ImplementationPatchEntry[] = [];
  let totalAdded = 0;
  let totalRemoved = 0;

  for (const op of plan.fileChangePlan.operations) {
    if (op.operation === 'NO_CHANGE') continue;
    const safeRel = assertSafeImplPath(op.relativePath);
    const abs = resolveContainedTarget(workspaceRoot, safeRel);
    const beforeText = fs.existsSync(abs) ? fs.readFileSync(abs, 'utf8') : undefined;
    const afterText =
      op.operation === 'DELETE'
        ? undefined
        : op.operation === 'RENAME'
          ? beforeText
          : desiredContents[safeRel];

    const { diff, linesAdded, linesRemoved } = createUnifiedDiff(safeRel, beforeText, afterText);
    totalAdded += linesAdded;
    totalRemoved += linesRemoved;

    entries.push({
      operationId: op.operationId,
      relativePath: safeRel,
      targetPath: op.targetPath,
      operation: op.operation,
      beforeHash: beforeText !== undefined ? sha256(beforeText) : undefined,
      afterHash: afterText !== undefined ? sha256(afterText) : undefined,
      unifiedDiff: diff,
      linesAdded,
      linesRemoved,
      rationale: op.changePurpose,
      risk: op.risk,
      verificationRequirement: op.validationMethod,
      rollbackNote: op.rollbackImplication,
      protectedFile: op.protectedFile || isProtectedPath(safeRel),
      binaryArtifact: false,
    });
  }

  const partial = {
    $schema: 'https://schemas.uiforge.dev/v1/implementation-patch-set.json' as const,
    contractVersion: '1.0.0' as const,
    patchSetId: makeImplId('PST', [
      plan.planId,
      plan.planHash,
      previewOnly ? 'P' : 'A',
      entries.length,
    ]),
    planId: plan.planId,
    planHash: plan.planHash,
    baseRevision: plan.expectedBaseRevision,
    previewOnly,
    applied,
    entries,
    totalLinesAdded: totalAdded,
    totalLinesRemoved: totalRemoved,
    integrityNote:
      'Unified diff set generated deterministically. A generated diff is NOT an applied patch; verify execution.manifest for observed disk changes.',
  };

  return ImplementationPatchSetSchema.parse({
    ...partial,
    patchHash: sha256(canonicalJson(partial)),
  });
}

/**
 * Executes Phase 13.2 (greenfield scaffold) or Phase 13.3 (brownfield structured patch)
 * safely with explicit scope authorization, stale-hash checks, protected-file guards,
 * PREVIEW_ONLY zero-write semantics, WAL backups, rollback, and observed disk manifests.
 */
export function executeImplementation(
  options: ExecuteImplementationOptions,
): ImplementationExecutionResult {
  const { plan, workspaceRoot, mode, approval } = options;
  const executionMechanism =
    options.executionMechanism ??
    (plan.projectMode === 'GREENFIELD' ? 'DETERMINISTIC_SCAFFOLD' : 'STRUCTURED_PATCH');

  const blockingErrors: string[] = [];
  const warnings: string[] = [...plan.warnings];
  const limitations: string[] = [
    'Per-file temp+fsync+rename does not provide multi-file OS atomicity; partial failures invoke byte-exact WAL rollback.',
    'SHA-256 planHash provides tamper/drift detection only, not independent cryptographic human authentication.',
  ];
  const pendingApprovals: string[] = [...plan.pendingApprovals];

  if (plan.status === 'PLAN_BLOCKED') {
    blockingErrors.push(...plan.blockingIssues.map((i) => `Plan blocked: ${i}`));
  }

  // Produce deterministic source contents (greenfield generation or brownfield supplied patches).
  const desiredContents: Record<string, string> =
    plan.projectMode === 'GREENFIELD'
      ? generateGreenfieldSourceFiles(plan, {
          appTitle: options.appTitle,
          appTagline: options.appTagline,
          designSystemExport: options.designSystemExport,
        })
      : { ...(options.proposedFileContents ?? {}) };

  const generatedArtifactHashes: Record<string, string> = {};
  // Detect case-insensitive path collisions across proposed contents and authorization scope.
  const seenLowerProposed = new Set<string>();
  for (const rel of Object.keys(desiredContents).sort()) {
    const safe = assertSafeImplPath(rel);
    const lower = safe.toLowerCase();
    if (seenLowerProposed.has(lower)) {
      blockingErrors.push(
        `Case-insensitive path collision rejected in proposed contents: '${safe}'.`,
      );
    }
    seenLowerProposed.add(lower);
    generatedArtifactHashes[safe] = sha256(desiredContents[rel]!);
  }

  // Check user-modified paths and stale expectedBaseSnapshots up front.
  const userModified = new Set((options.userModifiedPaths ?? []).map((p) => assertSafeImplPath(p)));
  for (const op of plan.fileChangePlan.operations) {
    if (op.operation === 'NO_CHANGE') continue;
    if (userModified.has(op.relativePath)) {
      blockingErrors.push(
        `Protected user-modified file '${op.relativePath}' cannot be overwritten.`,
      );
    }
    if (options.expectedBaseSnapshots && op.operation === 'MODIFY') {
      const snapHash = options.expectedBaseSnapshots[op.relativePath];
      if (snapHash && op.expectedBaseHash && snapHash !== op.expectedBaseHash) {
        blockingErrors.push(
          `Stale plan rejected for '${op.relativePath}': snapshot hash differs from plan base hash.`,
        );
      }
    }
  }

  const makeEmptyPatchSet = (previewOnly: boolean): ImplementationPatchSet => {
    const p = {
      $schema: 'https://schemas.uiforge.dev/v1/implementation-patch-set.json' as const,
      contractVersion: '1.0.0' as const,
      patchSetId: makeImplId('PST', [plan.planId, 'EMPTY', previewOnly ? 'P' : 'B']),
      planId: plan.planId,
      planHash: plan.planHash,
      baseRevision: plan.expectedBaseRevision,
      previewOnly,
      applied: false,
      entries: [],
      totalLinesAdded: 0,
      totalLinesRemoved: 0,
      integrityNote:
        'Empty patch set emitted because execution was blocked or contained zero operations.',
    };
    return ImplementationPatchSetSchema.parse({ ...p, patchHash: sha256(canonicalJson(p)) });
  };

  // Validate patch-path containment before building unified diffs.
  let patchSet: ImplementationPatchSet;
  try {
    patchSet = buildPatchSet({
      plan,
      workspaceRoot,
      desiredContents,
      previewOnly: mode === 'PREVIEW_ONLY',
      applied: false,
    });
  } catch (err) {
    blockingErrors.push((err as Error).message);
    return deepFreeze(
      ImplementationExecutionResultSchema.parse({
        $schema: 'https://schemas.uiforge.dev/v1/implementation-execution-result.json',
        contractVersion: '1.0.0',
        executionId: makeImplId('IEX', [plan.planId, 'BLOCKED', blockingErrors.length]),
        planId: plan.planId,
        planHash: plan.planHash,
        mode: plan.projectMode,
        executionMechanism: 'PREVIEW_ENGINE',
        lifecycleStatus: 'BLOCKED',
        previewOnly: true,
        filesWritten: 0,
        rolledBack: false,
        rollbackErrors: [],
        patchSet: makeEmptyPatchSet(true),
        generatedArtifactHashes,
        blockingErrors,
        warnings,
        limitations,
        pendingApprovals,
        executionNote:
          'Execution blocked before writing because path containment or patch generation failed.',
      }),
    );
  }

  // PREVIEW_ONLY mode strictly writes zero files.
  if (mode === 'PREVIEW_ONLY') {
    return deepFreeze(
      ImplementationExecutionResultSchema.parse({
        $schema: 'https://schemas.uiforge.dev/v1/implementation-execution-result.json',
        contractVersion: '1.0.0',
        executionId: makeImplId('IEX', [plan.planId, patchSet.patchHash, 'PREVIEW']),
        planId: plan.planId,
        planHash: plan.planHash,
        mode: plan.projectMode,
        executionMechanism: 'PREVIEW_ENGINE',
        lifecycleStatus: blockingErrors.length > 0 ? 'PLAN_BLOCKED' : 'PREVIEW_ONLY',
        previewOnly: true,
        filesWritten: 0,
        rolledBack: false,
        rollbackErrors: [],
        patchSet,
        generatedArtifactHashes,
        blockingErrors,
        warnings,
        limitations,
        pendingApprovals,
        executionNote: 'Preview-only execution completed with zero filesystem mutations.',
      }),
    );
  }

  // APPLY mode requires valid explicit approval bound to exact planHash, patchHash (when supplied), and authorized paths.
  if (!approval) {
    blockingErrors.push('APPLY mode requires explicit ImplementationApprovalScope.');
  } else {
    if (approval.approvedPlanHash !== plan.planHash) {
      blockingErrors.push('Approval planHash mismatch: re-approval required for modified plan.');
    }
    if (approval.approvedPatchHash && approval.approvedPatchHash !== patchSet.patchHash) {
      blockingErrors.push('Approval patchHash mismatch: patch bytes changed after approval.');
    }
    const allowed = new Set(
      approval.authorizedPaths.map((p) => assertSafeImplPath(p).toLowerCase()),
    );
    const allowedProt = new Set(
      (approval.allowProtectedFiles ?? []).map((p) => assertSafeImplPath(p).toLowerCase()),
    );
    const allowedBiz = new Set(
      (approval.allowBusinessLogicChanges ?? []).map((p) => assertSafeImplPath(p).toLowerCase()),
    );
    for (const op of plan.fileChangePlan.operations) {
      if (op.operation === 'NO_CHANGE') continue;
      const lower = op.relativePath.toLowerCase();
      if (!allowed.has(lower)) {
        blockingErrors.push(`File '${op.relativePath}' is outside approved authorizedPaths scope.`);
      }
      if (op.operation === 'DELETE' && !approval.allowDelete) {
        blockingErrors.push(
          `DELETE operation on '${op.relativePath}' lacks allowDelete authorization.`,
        );
      }
      if ((op.protectedFile || isProtectedPath(op.relativePath)) && !allowedProt.has(lower)) {
        blockingErrors.push(
          `Protected file '${op.relativePath}' lacks explicit allowProtectedFiles authorization.`,
        );
      }
      if (
        plan.projectMode === 'BROWNFIELD' &&
        (op.operation === 'MODIFY' || op.operation === 'DELETE')
      ) {
        const absTarget = resolveContainedTarget(workspaceRoot, op.relativePath);
        const beforeText = fs.existsSync(absTarget)
          ? fs.readFileSync(absTarget, 'utf8')
          : undefined;
        const afterText = op.operation === 'DELETE' ? undefined : desiredContents[op.relativePath];
        const bizRisk = detectProtectedDiffRisks(op.relativePath, beforeText, afterText);
        if (bizRisk && !allowedBiz.has(lower)) {
          blockingErrors.push(bizRisk.reason);
        }
      }
    }
  }

  if (blockingErrors.length > 0) {
    return deepFreeze(
      ImplementationExecutionResultSchema.parse({
        $schema: 'https://schemas.uiforge.dev/v1/implementation-execution-result.json',
        contractVersion: '1.0.0',
        executionId: makeImplId('IEX', [plan.planId, 'AWAIT', blockingErrors.length]),
        planId: plan.planId,
        planHash: plan.planHash,
        mode: plan.projectMode,
        executionMechanism,
        lifecycleStatus: plan.status === 'PLAN_BLOCKED' ? 'PLAN_BLOCKED' : 'BLOCKED',
        previewOnly: false,
        filesWritten: 0,
        rolledBack: false,
        rollbackErrors: [],
        patchSet,
        generatedArtifactHashes,
        blockingErrors,
        warnings,
        limitations,
        pendingApprovals,
        executionNote: 'Execution blocked before first disk write; workspace remains unchanged.',
      }),
    );
  }

  const baselineDiskHashes = snapshotWorkspaceHashes(workspaceRoot);
  const applyRes = applyTransactionalOperations({
    rootDir: workspaceRoot,
    plan,
    desiredContents,
    faults:
      options.injectFailureAfterOperationIndex !== undefined
        ? { injectFailureAfterOperationIndex: options.injectFailureAfterOperationIndex }
        : undefined,
  });
  const actualDiskHashes = snapshotWorkspaceHashes(workspaceRoot);

  const manifest = buildObservedChangeManifest({
    plan,
    appliedOperations: applyRes.appliedOperations.map((op) => ({
      ...op,
      executionMechanism,
    })),
    baselineDiskHashes,
    actualDiskHashes,
    authorizationScope: `${approval!.approverKind}:${approval!.approverLabel}`,
    observedAtIso: options.observedAtIso,
  });

  if (applyRes.error) {
    blockingErrors.push(applyRes.error);
    return deepFreeze(
      ImplementationExecutionResultSchema.parse({
        $schema: 'https://schemas.uiforge.dev/v1/implementation-execution-result.json',
        contractVersion: '1.0.0',
        executionId: makeImplId('IEX', [plan.planId, applyRes.journalId, 'ERR']),
        planId: plan.planId,
        planHash: plan.planHash,
        mode: plan.projectMode,
        executionMechanism,
        lifecycleStatus:
          applyRes.appliedOperations.length === 0 || applyRes.rolledBack
            ? 'BLOCKED'
            : 'ROLLBACK_REQUIRED',
        previewOnly: false,
        filesWritten: 0,
        walJournalId: applyRes.journalId,
        rolledBack: applyRes.rolledBack,
        rollbackErrors: applyRes.rollbackErrors,
        patchSet,
        manifest,
        generatedArtifactHashes,
        blockingErrors,
        warnings,
        limitations,
        pendingApprovals,
        executionNote: applyRes.rolledBack
          ? 'Partial failure rolled back cleanly via .uiforge/wal/ pre-image backup.'
          : 'Partial failure or rollback error occurred; manual inspection required.',
      }),
    );
  }

  const appliedPartial = {
    ...patchSet,
    applied: true,
    previewOnly: false,
  };
  const { patchHash: _oldPatchHash, ...appliedBody } = appliedPartial;
  const appliedPatchSet = ImplementationPatchSetSchema.parse({
    ...appliedBody,
    patchHash: sha256(canonicalJson(appliedBody)),
  });

  return deepFreeze(
    ImplementationExecutionResultSchema.parse({
      $schema: 'https://schemas.uiforge.dev/v1/implementation-execution-result.json',
      contractVersion: '1.0.0',
      executionId: makeImplId('IEX', [plan.planId, applyRes.journalId, manifest.manifestHash]),
      planId: plan.planId,
      planHash: plan.planHash,
      mode: plan.projectMode,
      executionMechanism,
      lifecycleStatus: 'IMPLEMENTED_UNVERIFIED',
      previewOnly: false,
      filesWritten: applyRes.appliedCount,
      walJournalId: applyRes.journalId,
      rolledBack: false,
      rollbackErrors: [],
      patchSet: appliedPatchSet,
      manifest,
      generatedArtifactHashes,
      blockingErrors,
      warnings,
      limitations,
      pendingApprovals,
      executionNote:
        'Files applied and reconciled against observed disk hashes. Runtime build and browser verification are still required before marking verified.',
    }),
  );
}
