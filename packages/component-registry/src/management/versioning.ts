import type {
  ComponentId,
  IngestionFileEntry,
  LicenseEvaluationRecord,
  SourceRevisionRecord,
} from '@uiforge/contracts';
import { deepFreeze, sha256 } from '../shared/security.js';
import type { SafeNormalizedFile } from './source-security.js';

export const REGISTRY_SCHEMA_VERSION = '1.0.0';
export const VERIFICATION_POLICY_VERSION = '2026-ph10.7-v1';

const EXACT_SEMVER_RE = /^\d+\.\d+\.\d+(?:-[a-zA-Z0-9.-]+)?(?:\+[a-zA-Z0-9.-]+)?$/;
const COMMIT_SHA_RE = /^[a-f0-9]{7,40}$/;
const FLOATING_VERSION_RE = /^(?:latest|next|canary|beta|alpha|main|master|head|\*|x|\^|~|>|<|=)/i;

const INTEGRITY_DISCLAIMER =
  'SHA-256 content hashes establish tamper-evident integrity evidence only; they are NOT cryptographic signatures, author authentication, or proof of user authorization.';

export function isPinnedVersion(packageVersion?: string, commitSha?: string): boolean {
  const pkg = packageVersion?.trim();
  const sha = commitSha?.trim();
  if (sha && COMMIT_SHA_RE.test(sha)) return true;
  if (pkg && !FLOATING_VERSION_RE.test(pkg) && EXACT_SEMVER_RE.test(pkg)) return true;
  return false;
}

export function computeBundleContentDigest(files: ReadonlyArray<SafeNormalizedFile>): string {
  const sorted = [...files]
    .sort((a, b) => a.relativePath.localeCompare(b.relativePath))
    .map((f) => ({ path: f.relativePath, role: f.role, sha256: f.sha256, byteSize: f.byteSize }));
  return sha256(sorted);
}

export function computeDeterministicImplementationId(args: {
  sourceId: string;
  componentName: string;
  framework: string;
  variantTag: string;
}): string {
  return `IMP-${sha256({
    sourceId: args.sourceId.trim().toUpperCase(),
    componentName: args.componentName.trim().toLowerCase(),
    framework: args.framework.trim().toLowerCase(),
    variantTag: args.variantTag.trim().toLowerCase(),
  })
    .slice(0, 12)
    .toUpperCase()}`;
}

export interface CreateRevisionInput {
  implementationId: string;
  canonicalComponentId?: ComponentId;
  sourceId: string;
  packageVersion?: string;
  repositoryCommitSha?: string;
  pinnedArtifactRef?: string;
  metadataRevision: string;
  licensePolicyVersion: string;
  verificationPolicyVersion?: string;
  environmentFingerprint: string;
  dependencyFingerprint: string;
  lockfileFingerprint?: string;
  files: ReadonlyArray<SafeNormalizedFile>;
  parentRevisionId?: string;
  revisionStatus?: SourceRevisionRecord['revisionStatus'];
  verificationId?: string;
  observedAt?: string;
}

/**
 * Creates a deterministic, deeply immutable SourceRevisionRecord separating
 * semantic content identity from volatile operational `observedAt` timestamps.
 */
export function createSourceRevisionRecord(input: CreateRevisionInput): SourceRevisionRecord {
  const fileEntries: IngestionFileEntry[] = [...input.files]
    .sort((a, b) => a.relativePath.localeCompare(b.relativePath))
    .map((f) => ({
      relativePath: f.relativePath,
      role: f.role,
      byteSize: f.byteSize,
      sha256: f.sha256,
      ...(f.mediaType ? { mediaType: f.mediaType } : {}),
      ...(f.declaredLicense ? { declaredLicense: f.declaredLicense } : {}),
    }));
  const contentDigest = computeBundleContentDigest(input.files);
  const manifestHash = sha256({
    implementationId: input.implementationId,
    sourceId: input.sourceId,
    packageVersion: input.packageVersion ?? null,
    repositoryCommitSha: input.repositoryCommitSha ?? null,
    contentDigest,
    fileCount: fileEntries.length,
    dependencyFingerprint: input.dependencyFingerprint,
  });
  const isPinned = isPinnedVersion(input.packageVersion, input.repositoryCommitSha);
  const verPolicy = input.verificationPolicyVersion ?? VERIFICATION_POLICY_VERSION;
  const revisionId = `REV-${sha256({
    implementationId: input.implementationId,
    packageVersion: input.packageVersion ?? null,
    repositoryCommitSha: input.repositoryCommitSha ?? null,
    contentDigest,
  })
    .slice(0, 12)
    .toUpperCase()}`;

  return deepFreeze({
    revisionId,
    implementationId: input.implementationId,
    ...(input.canonicalComponentId ? { canonicalComponentId: input.canonicalComponentId } : {}),
    sourceId: input.sourceId,
    ...(input.packageVersion ? { packageVersion: input.packageVersion } : {}),
    ...(input.repositoryCommitSha ? { repositoryCommitSha: input.repositoryCommitSha } : {}),
    ...(input.pinnedArtifactRef ? { pinnedArtifactRef: input.pinnedArtifactRef } : {}),
    isPinned,
    contentDigest,
    manifestHash,
    metadataRevision: input.metadataRevision,
    registrySchemaVersion: REGISTRY_SCHEMA_VERSION,
    verificationPolicyVersion: verPolicy,
    licensePolicyVersion: input.licensePolicyVersion,
    environmentFingerprint: input.environmentFingerprint,
    dependencyFingerprint: input.dependencyFingerprint,
    ...(input.lockfileFingerprint ? { lockfileFingerprint: input.lockfileFingerprint } : {}),
    revisionStatus: input.revisionStatus ?? (isPinned ? 'PENDING_UPDATE' : 'UNVERIFIED_UPSTREAM'),
    ...(input.parentRevisionId ? { parentRevisionId: input.parentRevisionId } : {}),
    ...(input.verificationId ? { verificationId: input.verificationId } : {}),
    ...(input.observedAt ? { observedAt: input.observedAt } : {}),
    files: fileEntries,
    integrityDisclaimer: INTEGRITY_DISCLAIMER,
  }) as SourceRevisionRecord;
}

/**
 * Controlled rollback guard: permits restoring a historical verified revision ONLY when
 * it still satisfies current active license, security, and quarantine policies.
 */
export function canRollbackToRevision(
  targetRevision: SourceRevisionRecord,
  currentLicenseEval: LicenseEvaluationRecord,
  activePolicies: {
    revokedRevisionIds?: ReadonlySet<string>;
    revokedContentDigests?: ReadonlySet<string>;
    licensePolicyVersion: string;
    verificationPolicyVersion: string;
  },
): { allowed: boolean; reasons: string[] } {
  const reasons: string[] = [];
  if (targetRevision.revisionStatus === 'REVOKED_ELIGIBILITY') {
    reasons.push(`Revision '${targetRevision.revisionId}' eligibility was revoked.`);
  }
  if (targetRevision.revisionStatus === 'DEPRECATED') {
    reasons.push(`Revision '${targetRevision.revisionId}' is deprecated.`);
  }
  if (!targetRevision.isPinned) {
    reasons.push(`Revision '${targetRevision.revisionId}' is not pinned.`);
  }
  if (activePolicies.revokedRevisionIds?.has(targetRevision.revisionId)) {
    reasons.push(`Revision '${targetRevision.revisionId}' is revoked by active security policy.`);
  }
  if (activePolicies.revokedContentDigests?.has(targetRevision.contentDigest)) {
    reasons.push(
      `Content digest '${targetRevision.contentDigest.slice(0, 12)}' is revoked by active security policy.`,
    );
  }
  if (
    currentLicenseEval.disposition === 'BLOCKED' ||
    currentLicenseEval.disposition === 'UNKNOWN' ||
    currentLicenseEval.quarantineMatchedCandidateId
  ) {
    reasons.push(
      `Active license/quarantine policy '${activePolicies.licensePolicyVersion}' blocks rollback to '${targetRevision.revisionId}'.`,
    );
  }
  if (!targetRevision.verificationId) {
    reasons.push(
      `Historical revision '${targetRevision.revisionId}' has no recorded verificationId.`,
    );
  }
  if (targetRevision.licensePolicyVersion !== activePolicies.licensePolicyVersion) {
    reasons.push(
      `Historical revision requires re-evaluation under active license policy '${activePolicies.licensePolicyVersion}' (was '${targetRevision.licensePolicyVersion}').`,
    );
  }
  if (targetRevision.verificationPolicyVersion !== activePolicies.verificationPolicyVersion) {
    reasons.push(
      `Historical revision requires re-verification under active policy '${activePolicies.verificationPolicyVersion}' (was '${targetRevision.verificationPolicyVersion}').`,
    );
  }
  return { allowed: reasons.length === 0, reasons };
}
