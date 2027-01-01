import {
  ErrorCategory,
  ErrorCode,
  UIForgeError,
  type AttributionLedgerEntry,
  type ComponentId,
  type ComponentIngestionRecord,
  type ComponentLifecycleState,
  type ComponentRankingResult,
  type ComponentVerificationReport,
  type CompositionDecisionRecord,
  type DiscoveryQuery,
  type DiscoveryResult,
  type PageCompositionRequest,
  type RankingSlotRequest,
  type SourceRevisionRecord,
  type UpdateDetectionResult,
} from '@uiforge/contracts';
import type { ComponentRegistry } from '../registry.js';
import { deepFreeze, sha256 } from '../shared/security.js';
import { DependencyAwareRegistryCache, type InvalidationTrigger } from './cache.js';
import { isRecordVerifiedAndEligible } from './lifecycle.js';
import {
  DEFAULT_LICENSE_POLICY_VERSION,
  evaluateLicenseAndAttribution,
  type LicensePolicyConfig,
} from './license-governance.js';
import { detectComponentUpdate } from './updates.js';
import { VERIFICATION_POLICY_VERSION, canRollbackToRevision } from './versioning.js';

export interface ManagedImplementationState {
  current: ComponentIngestionRecord;
  history: ReadonlyArray<SourceRevisionRecord>;
  verificationByRevision: Readonly<Record<string, ComponentVerificationReport>>;
  latestObservedUpdate?: UpdateDetectionResult;
  pendingCandidate?: ComponentIngestionRecord;
}

export interface ManagedRegistrySnapshot {
  snapshotHash: string;
  canonicalRegistryHash: string;
  canonicalDescriptorCount: number;
  managedImplementationCount: number;
  verifiedImplementationCount: number;
  partiallyVerifiedCount: number;
  failedCount: number;
  quarantinedCount: number;
  pendingUpdateCount: number;
  licensePolicyVersion: string;
  verificationPolicyVersion: string;
  implementationIds: ReadonlyArray<string>;
}

interface InternalImplEntry {
  current: ComponentIngestionRecord;
  history: SourceRevisionRecord[];
  verificationByRevision: Map<string, ComponentVerificationReport>;
  latestObservedUpdate?: UpdateDetectionResult;
  pendingCandidate?: ComponentIngestionRecord;
}

/**
 * ManagedComponentRegistry (Phase 10.6 & 10.7).
 *
 * Wraps the immutable canonical 16-category `ComponentRegistry` WITHOUT mutating or
 * silently converting any of the 113 conceptual descriptors into executable components.
 * Enforces:
 * - Atomic candidate publication (failed updates never overwrite last known-good revision!)
 * - Dependency-aware cache invalidation
 * - Controlled rollback blocked by updated security/license/quarantine policies
 * - Single authoritative discovery/ranking/composition path (reusing Phases 10.3–10.5!)
 * - Surviving attribution ledger across import -> update -> index -> discover -> rank -> compose
 */
export class ManagedComponentRegistry {
  public readonly base: ComponentRegistry;
  private readonly entries = new Map<string, InternalImplEntry>();
  private readonly byCanonicalId = new Map<string, Set<string>>();
  private readonly cache: DependencyAwareRegistryCache;
  private licensePolicyVersion: string;
  private verificationPolicyVersion: string;
  private revokedRevisionIds = new Set<string>();
  private revokedContentDigests = new Set<string>();
  private snapshotHash = '';

  constructor(
    base: ComponentRegistry,
    options: {
      licensePolicyVersion?: string;
      verificationPolicyVersion?: string;
      cacheMaxEntries?: number;
    } = {},
  ) {
    this.base = base;
    this.licensePolicyVersion = options.licensePolicyVersion ?? DEFAULT_LICENSE_POLICY_VERSION;
    this.verificationPolicyVersion =
      options.verificationPolicyVersion ?? VERIFICATION_POLICY_VERSION;
    this.cache = new DependencyAwareRegistryCache({ maxEntries: options.cacheMaxEntries ?? 512 });
    this.rebuildIndex();
  }

  getCache(): DependencyAwareRegistryCache {
    return this.cache;
  }

  getActivePolicies(): Readonly<{
    licensePolicyVersion: string;
    verificationPolicyVersion: string;
    registrySnapshotHash: string;
  }> {
    return deepFreeze({
      licensePolicyVersion: this.licensePolicyVersion,
      verificationPolicyVersion: this.verificationPolicyVersion,
      registrySnapshotHash: this.base.getSnapshot().registryHash,
    });
  }

  /**
   * Registers a new component implementation atomically without corrupting existing state.
   * Rejects duplicate identical revisions unless explicitly ignored.
   */
  registerIngestion(record: ComponentIngestionRecord): ComponentIngestionRecord {
    const existing = this.entries.get(record.implementationId);
    if (existing) {
      // Never silently overwrite a verified/approved revision via raw registerIngestion!
      if (existing.current.revision.revisionId === record.revision.revisionId) {
        return deepFreeze(structuredClone(existing.current)) as ComponentIngestionRecord;
      }
      throw new UIForgeError({
        code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
        category: ErrorCategory.VALIDATION,
        message: `Implementation '${record.implementationId}' already exists at revision '${existing.current.revision.revisionId}'. Use stageCandidateUpdate() for new revisions.`,
        remediationHint:
          'Submit newer revisions through stageCandidateUpdate() + publishVerifiedRevision().',
      });
    }

    const cloned = structuredClone(record);
    this.entries.set(cloned.implementationId, {
      current: cloned,
      history: [structuredClone(cloned.revision)],
      verificationByRevision: new Map(),
    });
    this.rebuildIndex();
    return deepFreeze(structuredClone(cloned)) as ComponentIngestionRecord;
  }

  /**
   * Stages a candidate update without replacing the current approved revision.
   * Automatically runs update detection and selectively invalidates affected cache scopes.
   */
  stageCandidateUpdate(
    candidate: ComponentIngestionRecord,
    options: { upstreamChecked?: boolean; offlineMode?: boolean } = {},
  ): UpdateDetectionResult {
    const entry = this.entries.get(candidate.implementationId);
    if (!entry) {
      throw new UIForgeError({
        code: ErrorCode.ERR_STORAGE_SNAPSHOT_NOT_FOUND,
        category: ErrorCategory.STORAGE,
        message: `Cannot stage update for unknown implementation '${candidate.implementationId}'.`,
        remediationHint: 'Register initial implementation via registerIngestion() first.',
      });
    }
    const diff = detectComponentUpdate(entry.current, {
      record: candidate,
      upstreamChecked: options.upstreamChecked ?? false,
      offlineMode: options.offlineMode ?? true,
    });
    entry.latestObservedUpdate = structuredClone(diff);
    entry.pendingCandidate = structuredClone(candidate);
    if (diff.classification === 'SECURITY_RESTRICTION_CHANGE') {
      // Security restriction immediately marks current entry stale/quarantined!
      entry.current = {
        ...entry.current,
        lifecycleState: 'QUARANTINED',
        eligibleForAdoption: false,
        eligibilityBlockers: [
          ...entry.current.eligibilityBlockers,
          'Security restriction change observed.',
        ],
      };
      this.cache.invalidateByTrigger('manual-invalidation', candidate.implementationId);
    } else if (diff.requiresReVerification) {
      if (diff.changedDimensions.includes('source')) {
        this.cache.invalidateByTrigger('source-changed', candidate.implementationId);
      }
      if (diff.changedDimensions.includes('dependencies')) {
        this.cache.invalidateByTrigger('dependencies-changed', candidate.implementationId);
      }
      if (diff.changedDimensions.includes('license')) {
        this.cache.invalidateByTrigger('license-policy-changed', candidate.implementationId);
      }
      if (diff.changedDimensions.includes('verification-policy')) {
        this.cache.invalidateByTrigger('verification-policy-changed', candidate.implementationId);
      }
    }
    this.rebuildIndex();
    return deepFreeze(structuredClone(diff)) as UpdateDetectionResult;
  }

  /**
   * Attaches a ComponentVerificationReport to an exact implementation + revision and
   * atomically publishes eligibility ONLY if all mandatory checks and policies pass.
   * On failure, preserves the last known-good approved revision when updating!
   */
  publishVerification(
    implementationId: string,
    report: ComponentVerificationReport,
    options: { isPendingCandidate?: boolean } = {},
  ): {
    published: boolean;
    lifecycleState: ComponentLifecycleState;
    eligibleForAdoption: boolean;
    blockers: string[];
    preservedLastKnownGood: boolean;
  } {
    const entry = this.entries.get(implementationId);
    if (!entry) {
      throw new UIForgeError({
        code: ErrorCode.ERR_STORAGE_SNAPSHOT_NOT_FOUND,
        category: ErrorCategory.STORAGE,
        message: `Unknown implementation '${implementationId}'.`,
        remediationHint: 'Register the component implementation before attaching verification.',
      });
    }

    const target = options.isPendingCandidate ? entry.pendingCandidate : entry.current;
    if (!target) {
      throw new UIForgeError({
        code: ErrorCode.ERR_STORAGE_SNAPSHOT_NOT_FOUND,
        category: ErrorCategory.STORAGE,
        message: `No ${options.isPendingCandidate ? 'pending candidate' : 'current'} revision found for '${implementationId}'.`,
        remediationHint: 'Call stageCandidateUpdate() first when publishing a candidate revision.',
      });
    }

    const check = isRecordVerifiedAndEligible(target, report, this.getActivePolicies());
    const verifiedClone = structuredClone(report);

    if (options.isPendingCandidate) {
      // Failed candidate update MUST preserve last known-good current revision!
      if (!check.eligible) {
        entry.verificationByRevision.set(target.revision.revisionId, verifiedClone);
        entry.pendingCandidate = {
          ...target,
          latestVerificationId: report.verificationId,
          lifecycleState:
            target.lifecycleState === 'QUARANTINED' || target.lifecycleState === 'REJECTED'
              ? target.lifecycleState
              : report.gateResults.some((g) => g.status === 'FAILED')
                ? 'VERIFICATION_FAILED'
                : 'INCOMPLETE_EVIDENCE',
          eligibleForAdoption: false,
          eligibilityBlockers: check.blockers,
        };
        this.rebuildIndex();
        return {
          published: false,
          lifecycleState: entry.pendingCandidate.lifecycleState,
          eligibleForAdoption: false,
          blockers: check.blockers,
          preservedLastKnownGood: entry.current.eligibleForAdoption,
        };
      }

      // Eligible update: demote previous revision to VERIFIED_HISTORICAL and publish atomically!
      const prevRev = structuredClone({
        ...entry.current.revision,
        revisionStatus: 'VERIFIED_HISTORICAL' as const,
      });
      const updatedHistory = entry.history.map((h) =>
        h.revisionId === prevRev.revisionId ? prevRev : h,
      );
      const nextRev = structuredClone({
        ...target.revision,
        revisionStatus: 'CURRENT_APPROVED' as const,
        verificationId: report.verificationId,
        parentRevisionId: prevRev.revisionId,
      });
      if (!updatedHistory.some((h) => h.revisionId === nextRev.revisionId)) {
        updatedHistory.push(nextRev);
      }

      const nextCurrent: ComponentIngestionRecord = {
        ...structuredClone(target),
        revision: nextRev,
        latestVerificationId: report.verificationId,
        lifecycleState: 'ELIGIBLE_FOR_ADOPTION',
        eligibleForAdoption: true,
        eligibilityBlockers: [],
        screenshots: structuredClone(report.screenshotArtifacts),
        attributionLedger: structuredClone(
          report.attributionLedger.length > 0 ? report.attributionLedger : target.attributionLedger,
        ),
      };
      entry.current = nextCurrent;
      entry.history = updatedHistory;
      entry.verificationByRevision.set(nextRev.revisionId, verifiedClone);
      delete entry.pendingCandidate;
      this.rebuildIndex();
      return {
        published: true,
        lifecycleState: 'ELIGIBLE_FOR_ADOPTION',
        eligibleForAdoption: true,
        blockers: [],
        preservedLastKnownGood: true,
      };
    }

    // Direct initial verification
    entry.verificationByRevision.set(target.revision.revisionId, verifiedClone);
    const hasHardFail = report.gateResults.some((g) => g.status === 'FAILED');
    const nextState: ComponentLifecycleState = check.eligible
      ? 'ELIGIBLE_FOR_ADOPTION'
      : target.lifecycleState === 'QUARANTINED' || target.lifecycleState === 'REJECTED'
        ? target.lifecycleState
        : hasHardFail
          ? 'VERIFICATION_FAILED'
          : report.gateResults.some((g) => g.status === 'BLOCKED' || g.status === 'UNVERIFIED')
            ? 'INCOMPLETE_EVIDENCE'
            : 'APPROVAL_REQUIRED';
    const nextRev = {
      ...target.revision,
      verificationId: report.verificationId,
      revisionStatus: check.eligible
        ? ('CURRENT_APPROVED' as const)
        : target.revision.revisionStatus,
    };
    entry.current = {
      ...target,
      revision: nextRev,
      latestVerificationId: report.verificationId,
      lifecycleState: nextState,
      eligibleForAdoption: check.eligible,
      eligibilityBlockers: check.blockers,
      screenshots: structuredClone(report.screenshotArtifacts),
    };
    entry.history = entry.history.map((h) => (h.revisionId === nextRev.revisionId ? nextRev : h));
    this.rebuildIndex();
    return {
      published: check.eligible,
      lifecycleState: nextState,
      eligibleForAdoption: check.eligible,
      blockers: check.blockers,
      preservedLastKnownGood: false,
    };
  }

  /**
   * Controlled rollback blocked if active license/security/quarantine policy revokes the revision.
   */
  rollbackToRevision(
    implementationId: string,
    targetRevisionId: string,
    policy?: LicensePolicyConfig,
  ): { rolledBack: boolean; reasons: string[] } {
    const entry = this.entries.get(implementationId);
    if (!entry) {
      return { rolledBack: false, reasons: [`Unknown implementation '${implementationId}'.`] };
    }
    const targetRev = entry.history.find((h) => h.revisionId === targetRevisionId);
    if (!targetRev) {
      return {
        rolledBack: false,
        reasons: [`Revision '${targetRevisionId}' not found in history for '${implementationId}'.`],
      };
    }
    const reEvalLicense = evaluateLicenseAndAttribution({
      implementationId,
      canonicalComponentId: entry.current.canonicalComponentId,
      sourceId: targetRev.sourceId,
      sourceName: entry.current.componentName,
      sourceRevision: targetRev.packageVersion ?? targetRev.repositoryCommitSha ?? 'UNPINNED',
      repositoryUrl: entry.current.repositoryUrl,
      isOwnedOriginal: entry.current.artifactKind === 'VERIFICATION_SPECIMEN',
      isExternalSource: entry.current.sourceType !== 'LOCAL_DIRECTORY',
      declaredSpdxExpression: entry.current.licenseEvaluation.spdxExpression,
      consumptionMode: entry.current.attributionLedger[0]?.consumptionMode ?? 'SOURCE_COPY',
      copyrightNotices: entry.current.attributionLedger[0]?.copyrightNotices ?? [],
      files: entry.current.files.map((f) => ({
        relativePath: f.relativePath,
        bytes: Buffer.alloc(0),
        sha256: f.sha256,
        byteSize: f.byteSize,
        role: f.role,
        ...(f.mediaType ? { mediaType: f.mediaType } : {}),
        ...(f.declaredLicense ? { declaredLicense: f.declaredLicense } : {}),
      })),
      ...(policy ? { policy } : {}),
    });

    const guard = canRollbackToRevision(targetRev, reEvalLicense, {
      revokedRevisionIds: this.revokedRevisionIds,
      revokedContentDigests: this.revokedContentDigests,
      licensePolicyVersion: this.licensePolicyVersion,
      verificationPolicyVersion: this.verificationPolicyVersion,
    });
    if (!guard.allowed) {
      return { rolledBack: false, reasons: guard.reasons };
    }

    const ver = entry.verificationByRevision.get(targetRev.revisionId);
    const candidateRecord: ComponentIngestionRecord = {
      ...entry.current,
      revision: { ...targetRev, revisionStatus: 'CURRENT_APPROVED' },
      latestVerificationId: ver?.verificationId,
      lifecycleState: 'VERIFICATION_PENDING',
      eligibleForAdoption: false,
      eligibilityBlockers: [],
    };
    const eligCheck = isRecordVerifiedAndEligible(candidateRecord, ver, this.getActivePolicies());
    entry.current = {
      ...candidateRecord,
      lifecycleState: eligCheck.eligible ? 'ELIGIBLE_FOR_ADOPTION' : 'VERIFICATION_PENDING',
      eligibleForAdoption: eligCheck.eligible,
      eligibilityBlockers: eligCheck.blockers,
    };
    this.rebuildIndex();
    return { rolledBack: true, reasons: [] };
  }

  /**
   * Revokes a revision or content digest globally (prevents rollback bypass!).
   */
  revokeRevision(revisionId: string, contentDigest?: string): void {
    this.revokedRevisionIds.add(revisionId);
    if (contentDigest) this.revokedContentDigests.add(contentDigest);
    for (const entry of this.entries.values()) {
      if (
        entry.current.revision.revisionId === revisionId ||
        (contentDigest && entry.current.revision.contentDigest === contentDigest)
      ) {
        entry.current = {
          ...entry.current,
          lifecycleState: 'QUARANTINED',
          eligibleForAdoption: false,
          eligibilityBlockers: [
            ...entry.current.eligibilityBlockers,
            `Revision '${revisionId}' revoked by policy.`,
          ],
          revision: { ...entry.current.revision, revisionStatus: 'REVOKED_ELIGIBILITY' },
        };
        this.cache.invalidateByTrigger('manual-invalidation', entry.current.implementationId);
      }
      entry.history = entry.history.map((h) =>
        h.revisionId === revisionId || (contentDigest && h.contentDigest === contentDigest)
          ? { ...h, revisionStatus: 'REVOKED_ELIGIBILITY' }
          : h,
      );
    }
    this.rebuildIndex();
  }

  /**
   * Updates active policy version and selectively marks affected implementations stale.
   */
  updatePolicyVersions(next: {
    licensePolicyVersion?: string;
    verificationPolicyVersion?: string;
  }): { markedStaleCount: number; triggerList: InvalidationTrigger[] } {
    const triggers: InvalidationTrigger[] = [];
    if (next.licensePolicyVersion && next.licensePolicyVersion !== this.licensePolicyVersion) {
      this.licensePolicyVersion = next.licensePolicyVersion;
      triggers.push('license-policy-changed');
    }
    if (
      next.verificationPolicyVersion &&
      next.verificationPolicyVersion !== this.verificationPolicyVersion
    ) {
      this.verificationPolicyVersion = next.verificationPolicyVersion;
      triggers.push('verification-policy-changed');
    }
    let markedStaleCount = 0;
    if (triggers.length > 0) {
      for (const trigger of triggers) {
        this.cache.invalidateByTrigger(trigger);
      }
      for (const entry of this.entries.values()) {
        if (entry.current.eligibleForAdoption) {
          entry.current = {
            ...entry.current,
            lifecycleState: 'STALE_VERIFICATION',
            eligibleForAdoption: false,
            eligibilityBlockers: [
              ...entry.current.eligibilityBlockers,
              `Policy updated (${triggers.join(', ')}); re-verification required.`,
            ],
          };
          markedStaleCount++;
        }
      }
      this.rebuildIndex();
    }
    return { markedStaleCount, triggerList: triggers };
  }

  removeImplementation(implementationId: string): boolean {
    const existed = this.entries.delete(implementationId);
    if (existed) {
      this.cache.invalidateByTrigger('manual-invalidation', implementationId);
      this.rebuildIndex();
    }
    return existed;
  }

  getImplementation(implementationId: string): ManagedImplementationState | undefined {
    const e = this.entries.get(implementationId);
    if (!e) return undefined;
    const verObj: Record<string, ComponentVerificationReport> = {};
    for (const [k, v] of e.verificationByRevision.entries()) verObj[k] = v;
    return deepFreeze(
      structuredClone({
        current: e.current,
        history: e.history,
        verificationByRevision: verObj,
        ...(e.latestObservedUpdate ? { latestObservedUpdate: e.latestObservedUpdate } : {}),
        ...(e.pendingCandidate ? { pendingCandidate: e.pendingCandidate } : {}),
      }),
    ) as ManagedImplementationState;
  }

  listImplementations(): ReadonlyArray<ComponentIngestionRecord> {
    return deepFreeze(
      [...this.entries.values()]
        .map((e) => structuredClone(e.current))
        .sort((a, b) => a.implementationId.localeCompare(b.implementationId)),
    );
  }

  getAttributionLedgerForCanonicalIds(
    canonicalIds: ReadonlyArray<ComponentId>,
  ): ReadonlyArray<AttributionLedgerEntry> {
    const out: AttributionLedgerEntry[] = [];
    const seen = new Set<string>();
    for (const cid of canonicalIds) {
      const implIds = this.byCanonicalId.get(cid);
      if (!implIds) continue;
      for (const impId of implIds) {
        const entry = this.entries.get(impId);
        if (!entry) continue;
        for (const att of entry.current.attributionLedger) {
          if (seen.has(att.attributionId)) continue;
          seen.add(att.attributionId);
          out.push(structuredClone(att));
        }
      }
    }
    return deepFreeze(out);
  }

  /**
   * Builds the per-canonical-component eligibility map consumed by Phase 10.4 ranking
   * and Phase 10.5 composition so failed/unverified/quarantined/stale implementations
   * can NEVER enter eligible selection via preferred, locked, child, or cached paths.
   */
  buildEligibilityMap(): Record<
    string,
    {
      eligible: boolean;
      lifecycleState: string;
      implementationId?: string;
      sourceRevision?: string;
      verificationId?: string;
      reason: string;
      attributionRefs?: string[];
    }
  > {
    const out: Record<
      string,
      {
        eligible: boolean;
        lifecycleState: string;
        implementationId?: string;
        sourceRevision?: string;
        verificationId?: string;
        reason: string;
        attributionRefs?: string[];
      }
    > = {};
    const policies = this.getActivePolicies();
    for (const [cid, implIds] of this.byCanonicalId.entries()) {
      const records = [...implIds].map((id) => this.entries.get(id)!).filter(Boolean);
      const eligibleRec = records.find((e) => {
        const ver = e.verificationByRevision.get(e.current.revision.revisionId);
        return isRecordVerifiedAndEligible(e.current, ver, policies).eligible;
      });
      if (eligibleRec) {
        const c = eligibleRec.current;
        out[cid] = {
          eligible: true,
          lifecycleState: c.lifecycleState,
          implementationId: c.implementationId,
          sourceRevision: c.revision.revisionId,
          ...(c.latestVerificationId ? { verificationId: c.latestVerificationId } : {}),
          reason: `Verified eligible implementation '${c.implementationId}' at revision '${c.revision.revisionId}'.`,
          attributionRefs: c.attributionLedger.map((a) => a.attributionId),
        };
      } else {
        const sample = records[0]!;
        out[cid] = {
          eligible: false,
          lifecycleState: sample.current.lifecycleState,
          implementationId: sample.current.implementationId,
          sourceRevision: sample.current.revision.revisionId,
          reason:
            sample.current.eligibilityBlockers[0] ??
            `Lifecycle state '${sample.current.lifecycleState}' is not eligible for adoption.`,
          attributionRefs: sample.current.attributionLedger.map((a) => a.attributionId),
        };
      }
    }
    return out;
  }

  /**
   * Rebuilds the deterministic canonical-ID index and snapshot hash (safe recovery from corruption).
   */
  rebuildIndex(): ManagedRegistrySnapshot {
    this.byCanonicalId.clear();
    const sorted = [...this.entries.values()].sort((a, b) =>
      a.current.implementationId.localeCompare(b.current.implementationId),
    );
    let verifiedCount = 0;
    let partialCount = 0;
    let failedCount = 0;
    let quarantinedCount = 0;
    let pendingUpdates = 0;

    for (const e of sorted) {
      const c = e.current;
      if (c.canonicalComponentId) {
        const set = this.byCanonicalId.get(c.canonicalComponentId) ?? new Set<string>();
        set.add(c.implementationId);
        this.byCanonicalId.set(c.canonicalComponentId, set);
      }
      if (c.eligibleForAdoption) verifiedCount++;
      else if (
        c.lifecycleState === 'INCOMPLETE_EVIDENCE' ||
        c.lifecycleState === 'APPROVAL_REQUIRED'
      )
        partialCount++;
      else if (c.lifecycleState === 'VERIFICATION_FAILED' || c.lifecycleState === 'REJECTED')
        failedCount++;
      else if (c.lifecycleState === 'QUARANTINED') quarantinedCount++;
      if (e.pendingCandidate) pendingUpdates++;
    }

    this.snapshotHash = sha256({
      canonicalHash: this.base.getSnapshot().registryHash,
      licensePolicyVersion: this.licensePolicyVersion,
      verificationPolicyVersion: this.verificationPolicyVersion,
      items: sorted.map((e) => ({
        id: e.current.implementationId,
        rev: e.current.revision.revisionId,
        state: e.current.lifecycleState,
        eligible: e.current.eligibleForAdoption,
      })),
    });

    return deepFreeze({
      snapshotHash: this.snapshotHash,
      canonicalRegistryHash: this.base.getSnapshot().registryHash,
      canonicalDescriptorCount: this.base.listAll().length,
      managedImplementationCount: sorted.length,
      verifiedImplementationCount: verifiedCount,
      partiallyVerifiedCount: partialCount,
      failedCount,
      quarantinedCount,
      pendingUpdateCount: pendingUpdates,
      licensePolicyVersion: this.licensePolicyVersion,
      verificationPolicyVersion: this.verificationPolicyVersion,
      implementationIds: sorted.map((e) => e.current.implementationId),
    });
  }

  getSnapshot(): ManagedRegistrySnapshot {
    return this.rebuildIndex();
  }

  /**
   * Extends Phase 10.3 `discover()` directly (NO parallel search engine!).
   * Preserves all 8 existing search dimensions AND enforces Phase 10.6–10.7 filters
   * honestly (conceptual descriptors are NEVER falsely reported as executable/verified).
   */
  discover(rawQuery: DiscoveryQuery): DiscoveryResult {
    const baseResult = this.base.discover(rawQuery);
    const hasManagedFilter = Boolean(
      rawQuery.executableOnly ||
      rawQuery.verifiedOnly ||
      rawQuery.verifiedResponsiveOnly ||
      rawQuery.verifiedAccessibilityOnly ||
      rawQuery.screenshotAvailableOnly ||
      rawQuery.approvedLicenseOnly ||
      rawQuery.sourceRevision ||
      rawQuery.updateAvailableOnly ||
      rawQuery.staleVerificationOnly ||
      rawQuery.existingProjectComponentOnly,
    );
    if (!hasManagedFilter) return baseResult;

    const policies = this.getActivePolicies();
    const filtered = baseResult.matches.filter((m) => {
      const implIds = this.byCanonicalId.get(m.descriptor.id);
      if (!implIds || implIds.size === 0) {
        // Conceptual descriptor has NO executable implementation!
        if (rawQuery.approvedLicenseOnly && !rawQuery.executableOnly && !rawQuery.verifiedOnly) {
          return m.descriptor.license.status === 'OWNED_ORIGINAL';
        }
        return false;
      }
      const implEntries = [...implIds].map((id) => this.entries.get(id)!).filter(Boolean);
      return implEntries.some((e) => {
        const c = e.current;
        const ver = e.verificationByRevision.get(c.revision.revisionId);
        const elig = isRecordVerifiedAndEligible(c, ver, policies);
        if (rawQuery.executableOnly && c.artifactKind === 'CONCEPTUAL_DESCRIPTOR') return false;
        if (rawQuery.verifiedOnly && !elig.eligible) return false;
        if (
          rawQuery.verifiedResponsiveOnly &&
          (!ver || ver.gateResults.find((g) => g.gateId === 'RESPONSIVE')?.status !== 'PASSED')
        ) {
          return false;
        }
        if (
          rawQuery.verifiedAccessibilityOnly &&
          (!ver || ver.gateResults.find((g) => g.gateId === 'ACCESSIBILITY')?.status !== 'PASSED')
        ) {
          return false;
        }
        if (
          rawQuery.screenshotAvailableOnly &&
          !c.screenshots.some((s) => s.status === 'CAPTURED_VERIFIED')
        ) {
          return false;
        }
        if (
          rawQuery.approvedLicenseOnly &&
          c.licenseEvaluation.disposition !== 'APPROVED' &&
          c.licenseEvaluation.disposition !== 'APPROVED_WITH_CONDITIONS'
        ) {
          return false;
        }
        if (
          rawQuery.sourceRevision &&
          c.revision.revisionId !== rawQuery.sourceRevision &&
          c.revision.packageVersion !== rawQuery.sourceRevision
        ) {
          return false;
        }
        if (rawQuery.updateAvailableOnly && !e.pendingCandidate) return false;
        if (rawQuery.staleVerificationOnly && c.lifecycleState !== 'STALE_VERIFICATION') {
          return false;
        }
        if (rawQuery.existingProjectComponentOnly && c.artifactKind !== 'PROJECT_DISCOVERED') {
          return false;
        }
        return true;
      });
    });

    const reRanked = filtered.map((m, idx) => ({ ...m, rank: idx + 1 }));
    return deepFreeze({
      ...baseResult,
      status: reRanked.length > 0 ? baseResult.status : 'NO_COMPATIBLE_COMPONENTS',
      totalMatched: reRanked.length,
      returnedCount: reRanked.length,
      excludedCount: baseResult.totalCandidatesEvaluated - reRanked.length,
      matches: reRanked,
      eliminatedByConstraint: [
        ...baseResult.eliminatedByConstraint,
        ...(baseResult.matches.length > reRanked.length
          ? [
              {
                constraint: 'registryManagementFilter',
                eliminatedCount: baseResult.matches.length - reRanked.length,
                reason:
                  'Excluded descriptors lacking matching verified/executable/screenshot/license/revision evidence in ManagedComponentRegistry.',
              },
            ]
          : []),
      ],
    }) as DiscoveryResult;
  }

  /**
   * Passes live verification eligibility directly into Phase 10.4 ranking.
   */
  rankSlotCandidates(
    request: RankingSlotRequest,
    options: { requireVerifiedImplementation?: boolean } = {},
  ): ComponentRankingResult {
    return this.base.rankSlotCandidates({
      ...request,
      ...(options.requireVerifiedImplementation !== undefined
        ? { requireVerifiedImplementation: options.requireVerifiedImplementation }
        : {}),
      implementationEligibilityById: this.buildEligibilityMap(),
    });
  }

  /**
   * Passes live verification eligibility AND surviving attribution ledger directly into Phase 10.5 composition.
   */
  composePage(
    request: PageCompositionRequest,
    options: { requireVerifiedImplementations?: boolean } = {},
  ): CompositionDecisionRecord {
    const eligibilityMap = this.buildEligibilityMap();
    const record = this.base.composePage({
      ...request,
      ...(options.requireVerifiedImplementations !== undefined
        ? { requireVerifiedImplementations: options.requireVerifiedImplementations }
        : {}),
      implementationEligibilityById: eligibilityMap,
    });
    const usedIds = [
      ...record.selectedAssignments.map((a) => a.componentId),
      ...record.expandedRequiredChildren,
    ];
    const verifiedIds = usedIds.filter((id) => eligibilityMap[id]?.eligible === true);
    const attRefs = this.getAttributionLedgerForCanonicalIds(usedIds).map((a) => a.attributionId);
    return deepFreeze({
      ...record,
      ...(verifiedIds.length > 0
        ? { verifiedImplementationIds: [...new Set(verifiedIds)].sort() }
        : {}),
      ...(attRefs.length > 0 ? { attributionLedgerRefs: [...new Set(attRefs)].sort() } : {}),
    }) as CompositionDecisionRecord;
  }
}
