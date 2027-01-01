import {
  ComponentVerificationReportSchema,
  ErrorCategory,
  ErrorCode,
  UIForgeError,
  type ComponentArtifactKind,
  type ComponentIngestionRecord,
  type ComponentLifecycleState,
  type ComponentVerificationReport,
} from '@uiforge/contracts';
import { verifySandboxSession } from '../verification/adapters.js';
import {
  computeCanonicalReportHash,
  evaluateBaselineApprovalCoverage,
  evaluatePublicationEligibility,
  validateMandatoryGateSet,
  validateProductionSourceRenderProvenance,
} from '../verification/report-integrity.js';

/**
 * Valid explicit lifecycle transitions (Phase 10.6 §4).
 * Prevents unverified or quarantined implementations from skipping directly
 * to VERIFIED or ELIGIBLE_FOR_ADOPTION.
 */
const ALLOWED_LIFECYCLE_TRANSITIONS: Readonly<
  Record<ComponentLifecycleState, ReadonlySet<ComponentLifecycleState>>
> = Object.freeze({
  DISCOVERED: new Set<ComponentLifecycleState>([
    'INGESTED',
    'REJECTED',
    'QUARANTINED',
    'DEPRECATED',
  ]),
  INGESTED: new Set<ComponentLifecycleState>([
    'METADATA_EXTRACTED',
    'REJECTED',
    'QUARANTINED',
    'INCOMPLETE_EVIDENCE',
    'DEPRECATED',
  ]),
  METADATA_EXTRACTED: new Set<ComponentLifecycleState>([
    'GOVERNANCE_VALIDATED',
    'REJECTED',
    'QUARANTINED',
    'APPROVAL_REQUIRED',
    'INCOMPLETE_EVIDENCE',
    'DEPRECATED',
  ]),
  GOVERNANCE_VALIDATED: new Set<ComponentLifecycleState>([
    'VERIFICATION_PENDING',
    'APPROVAL_REQUIRED',
    'QUARANTINED',
    'REJECTED',
    'DEPRECATED',
  ]),
  VERIFICATION_PENDING: new Set<ComponentLifecycleState>([
    'VERIFIED',
    'VERIFICATION_FAILED',
    'INCOMPLETE_EVIDENCE',
    'APPROVAL_REQUIRED',
    'QUARANTINED',
    'REJECTED',
    'DEPRECATED',
  ]),
  VERIFIED: new Set<ComponentLifecycleState>([
    'INDEXED',
    'STALE_VERIFICATION',
    'UPDATE_AVAILABLE',
    'QUARANTINED',
    'DEPRECATED',
  ]),
  INDEXED: new Set<ComponentLifecycleState>([
    'ELIGIBLE_FOR_ADOPTION',
    'APPROVAL_REQUIRED',
    'STALE_VERIFICATION',
    'UPDATE_AVAILABLE',
    'QUARANTINED',
    'DEPRECATED',
  ]),
  ELIGIBLE_FOR_ADOPTION: new Set<ComponentLifecycleState>([
    'UPDATE_AVAILABLE',
    'STALE_VERIFICATION',
    'APPROVAL_REQUIRED',
    'QUARANTINED',
    'DEPRECATED',
  ]),
  APPROVAL_REQUIRED: new Set<ComponentLifecycleState>([
    'VERIFICATION_PENDING',
    'GOVERNANCE_VALIDATED',
    'ELIGIBLE_FOR_ADOPTION',
    'REJECTED',
    'QUARANTINED',
    'DEPRECATED',
  ]),
  VERIFICATION_FAILED: new Set<ComponentLifecycleState>([
    'VERIFICATION_PENDING',
    'UPDATE_AVAILABLE',
    'REJECTED',
    'QUARANTINED',
    'DEPRECATED',
  ]),
  INCOMPLETE_EVIDENCE: new Set<ComponentLifecycleState>([
    'METADATA_EXTRACTED',
    'VERIFICATION_PENDING',
    'REJECTED',
    'QUARANTINED',
    'DEPRECATED',
  ]),
  UPDATE_AVAILABLE: new Set<ComponentLifecycleState>([
    'VERIFICATION_PENDING',
    'STALE_VERIFICATION',
    'ELIGIBLE_FOR_ADOPTION',
    'APPROVAL_REQUIRED',
    'QUARANTINED',
    'DEPRECATED',
  ]),
  STALE_VERIFICATION: new Set<ComponentLifecycleState>([
    'VERIFICATION_PENDING',
    'UPDATE_AVAILABLE',
    'VERIFICATION_FAILED',
    'QUARANTINED',
    'DEPRECATED',
  ]),
  REJECTED: new Set<ComponentLifecycleState>(['DEPRECATED']),
  QUARANTINED: new Set<ComponentLifecycleState>(['DEPRECATED']),
  DEPRECATED: new Set<ComponentLifecycleState>([]),
});

export function canTransitionLifecycle(
  from: ComponentLifecycleState,
  to: ComponentLifecycleState,
): boolean {
  if (from === to) return true;
  return ALLOWED_LIFECYCLE_TRANSITIONS[from].has(to);
}

export function assertLifecycleTransition(
  from: ComponentLifecycleState,
  to: ComponentLifecycleState,
  context = 'component',
): void {
  if (!canTransitionLifecycle(from, to)) {
    throw new UIForgeError({
      code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
      category: ErrorCategory.VALIDATION,
      message: `Illegal lifecycle transition for '${context}': '${from}' -> '${to}'.`,
      remediationHint:
        'Follow DISCOVERED -> INGESTED -> METADATA_EXTRACTED -> GOVERNANCE_VALIDATED -> VERIFICATION_PENDING -> VERIFIED -> INDEXED -> ELIGIBLE_FOR_ADOPTION. Quarantined or rejected items cannot jump to eligible.',
    });
  }
}

export interface EpistemicClassificationSummary {
  artifactKind: ComponentArtifactKind;
  isExecutableSource: boolean;
  isConceptualDescriptorOnly: boolean;
  isProductionReadyByDefault: false;
  label: string;
}

export function describeArtifactKind(kind: ComponentArtifactKind): EpistemicClassificationSummary {
  switch (kind) {
    case 'CONCEPTUAL_DESCRIPTOR':
      return {
        artifactKind: kind,
        isExecutableSource: false,
        isConceptualDescriptorOnly: true,
        isProductionReadyByDefault: false,
        label: 'Conceptual design-pattern descriptor (no executable source)',
      };
    case 'PROJECT_DISCOVERED':
      return {
        artifactKind: kind,
        isExecutableSource: true,
        isConceptualDescriptorOnly: false,
        isProductionReadyByDefault: false,
        label: 'Project-discovered brownfield component (unverified until tested)',
      };
    case 'EXTERNAL_REFERENCE':
      return {
        artifactKind: kind,
        isExecutableSource: false,
        isConceptualDescriptorOnly: true,
        isProductionReadyByDefault: false,
        label: 'External ecosystem source reference (not installed or verified locally)',
      };
    case 'IMPORTED_IMPLEMENTATION':
      return {
        artifactKind: kind,
        isExecutableSource: true,
        isConceptualDescriptorOnly: false,
        isProductionReadyByDefault: false,
        label: 'Imported executable implementation (requires all applicable mandatory gates)',
      };
    case 'VERIFICATION_SPECIMEN':
      return {
        artifactKind: kind,
        isExecutableSource: true,
        isConceptualDescriptorOnly: false,
        isProductionReadyByDefault: false,
        label: 'UIForge-owned verification specimen (test fixture, not production catalogue entry)',
      };
    case 'RESEARCH_EXPERIMENT_FIXTURE':
      return {
        artifactKind: kind,
        isExecutableSource: true,
        isConceptualDescriptorOnly: false,
        isProductionReadyByDefault: false,
        label: 'Authorized Phase 02 local research fixture (read-only evaluation specimen)',
      };
  }
}

/**
 * Evaluates whether a managed record currently represents an eligible verified executable
 * implementation, preventing stale, failed, quarantined, or revision-mismatched approvals.
 */
export function isRecordVerifiedAndEligible(
  record: ComponentIngestionRecord,
  verification: ComponentVerificationReport | undefined,
  activePolicies: {
    licensePolicyVersion: string;
    verificationPolicyVersion: string;
    registrySnapshotHash: string;
  },
): { eligible: boolean; blockers: string[] } {
  const blockers: string[] = [];

  if (
    record.artifactKind === 'CONCEPTUAL_DESCRIPTOR' ||
    record.artifactKind === 'EXTERNAL_REFERENCE'
  ) {
    blockers.push(`Artifact kind '${record.artifactKind}' is not an executable implementation.`);
  }
  if (record.lifecycleState === 'QUARANTINED' || record.lifecycleState === 'REJECTED') {
    blockers.push(`Lifecycle state '${record.lifecycleState}' blocks adoption.`);
  }
  if (record.lifecycleState === 'DEPRECATED') {
    blockers.push('Implementation revision is deprecated.');
  }
  if (record.lifecycleState === 'STALE_VERIFICATION') {
    blockers.push('Verification evidence is stale and must be re-run.');
  }
  if (record.licenseEvaluation.disposition === 'BLOCKED') {
    blockers.push('License/governance disposition is BLOCKED.');
  } else if (record.licenseEvaluation.disposition === 'REFERENCE_ONLY') {
    blockers.push('Source is REFERENCE_ONLY and cannot be adopted as executable code.');
  } else if (
    record.licenseEvaluation.disposition === 'APPROVAL_REQUIRED' ||
    record.licenseEvaluation.disposition === 'UNKNOWN'
  ) {
    blockers.push(
      `License disposition '${record.licenseEvaluation.disposition}' requires resolution.`,
    );
  }
  if (!record.dependencyValidation.valid) {
    blockers.push('Dependency validation failed.');
  }
  if (!record.revision.isPinned) {
    blockers.push('Source revision is not pinned to an exact version or commit SHA.');
  }
  if (record.attributionLedger.length === 0) {
    blockers.push('Attribution ledger is empty; mandatory provenance/attribution missing.');
  }
  if (!verification) {
    blockers.push('No ComponentVerificationReport attached.');
  } else {
    const parsed = ComponentVerificationReportSchema.safeParse(verification);
    if (!parsed.success) {
      blockers.push(
        `Malformed ComponentVerificationReport: ${parsed.error.issues.map((i) => i.message).join('; ')}`,
      );
      return { eligible: false, blockers: [...new Set(blockers)] };
    }
    const v = parsed.data;
    const expectedHash = computeCanonicalReportHash(v);
    if (v.reportHash !== expectedHash) {
      blockers.push(
        'Canonical reportHash mismatch: report contents were altered or inconsistently hashed (tamper-evidence check failed; note this is NOT cryptographic authentication).',
      );
    }
    const expectedVerificationId = `VER-${v.reportHash.slice(0, 12).toUpperCase()}`;
    if (v.verificationId !== expectedVerificationId) {
      blockers.push(
        `Forged or tampered verificationId '${v.verificationId}' does not match reportHash prefix '${expectedVerificationId}'.`,
      );
    }
    if (v.implementationId !== record.implementationId) {
      blockers.push('Verification report belongs to a different implementationId.');
    }
    if (v.sourceId !== record.sourceId) {
      blockers.push('Verification report belongs to a different sourceId.');
    }
    if (v.revisionId !== record.revision.revisionId) {
      blockers.push('Verification report belongs to a different source revisionId.');
    }
    if (v.sourceContentHash !== record.revision.contentDigest) {
      blockers.push('Verification report sourceContentHash does not match current contentDigest.');
    }
    if (v.extractedMetadataRevision !== record.revision.metadataRevision) {
      blockers.push(
        'Verification report extractedMetadataRevision does not match current metadataRevision.',
      );
    }
    if (v.licensePolicyVersion !== activePolicies.licensePolicyVersion) {
      blockers.push('Verification report was issued under a superseded license policy version.');
    }
    if (v.verificationPolicyVersion !== activePolicies.verificationPolicyVersion) {
      blockers.push(
        'Verification report was issued under a superseded verification policy version.',
      );
    }
    if (v.registrySnapshotHash !== activePolicies.registrySnapshotHash) {
      blockers.push('Verification report registrySnapshotHash does not match active snapshot.');
    }
    if (v.dependencyFingerprint !== record.dependencyValidation.dependencyFingerprint) {
      blockers.push(
        'Verification report dependencyFingerprint does not match current dependencies.',
      );
    }
    if (
      record.artifactKind === 'IMPORTED_IMPLEMENTATION' &&
      v.trustTier !== 'UNTRUSTED_ISOLATED_REQUIRED'
    ) {
      blockers.push(
        'External IMPORTED_IMPLEMENTATION requires UNTRUSTED_ISOLATED_REQUIRED trust tier with verified sandbox session.',
      );
    }
    if (v.buildProofLevel !== 'FRAMEWORK_BUILD_PASSED') {
      blockers.push(
        `Build proof level '${v.buildProofLevel ?? 'MISSING'}' is insufficient; production eligibility requires FRAMEWORK_BUILD_PASSED.`,
      );
    }
    if (v.adoptionTier !== 'PRODUCTION_ELIGIBLE') {
      blockers.push(`Adoption tier '${v.adoptionTier ?? 'MISSING'}' is not PRODUCTION_ELIGIBLE.`);
    }
    if (v.axeCoreStatus !== 'EXECUTED') {
      blockers.push(
        `Automated axe-core audit has status '${v.axeCoreStatus}'; unconditional production eligibility requires axe-core execution.`,
      );
    }

    const gateCheck = validateMandatoryGateSet(v.gateResults, record);
    if (!gateCheck.valid) {
      blockers.push(...gateCheck.blockers);
    }

    const provCheck = validateProductionSourceRenderProvenance({
      record,
      designSystemFingerprint: v.designSystemFingerprint,
      provenance: v.sourceRenderProvenance,
    });
    if (!provCheck.valid) {
      blockers.push(...provCheck.blockers);
    }

    if (
      record.artifactKind === 'IMPORTED_IMPLEMENTATION' ||
      v.trustTier === 'UNTRUSTED_ISOLATED_REQUIRED'
    ) {
      const sbxCheck = verifySandboxSession(v.sandboxExecutionEvidence, {
        implementationId: record.implementationId,
        revisionId: record.revision.revisionId,
        sourceContentHash: record.revision.contentDigest,
        requireDigestPinnedImage: true,
        requiredStages: ['BUILD', 'TYPE', 'BROWSER'],
      });
      if (!sbxCheck.valid) {
        blockers.push(...sbxCheck.reasons);
      }
    }

    const approvalCheck = evaluateBaselineApprovalCoverage({
      record,
      screenshotArtifacts: v.screenshotArtifacts,
      visualDiffs: v.visualDiffs,
      baselineApprovals: v.baselineApprovals ?? [],
      reportEnvironmentFingerprint: v.environmentFingerprint,
      runtimeKind: v.sourceRenderProvenance?.runtimeKind,
      runtimeVersion: v.sourceRenderProvenance?.reactVersion,
      policyVersion: v.verificationPolicyVersion,
      requireProductionScope: true,
    });
    if (!approvalCheck.productionApproved) {
      blockers.push(...approvalCheck.blockers);
    }

    // Recompute current eligibility independently from verified evidence (never trust stored boolean!)
    const recomputed = evaluatePublicationEligibility({
      record,
      gates: v.gateResults,
      requiredApprovals: v.requiredApprovals,
      axeCoreStatus: v.axeCoreStatus,
      trustTier: v.trustTier,
      designSystemFingerprint: v.designSystemFingerprint,
      sourceRenderProvenance: v.sourceRenderProvenance,
      sandboxExecutionEvidence: v.sandboxExecutionEvidence,
      screenshotArtifacts: v.screenshotArtifacts,
      visualDiffs: v.visualDiffs,
      baselineApprovals: v.baselineApprovals,
      environmentFingerprint: v.environmentFingerprint,
      verificationPolicyVersion: v.verificationPolicyVersion,
    });
    if (v.publicationEligibility.eligible !== recomputed.eligible) {
      blockers.push(
        `Forged or inconsistent publicationEligibility.eligible (${v.publicationEligibility.eligible}) disagrees with recomputed eligibility (${recomputed.eligible}).`,
      );
    }
    if (!recomputed.eligible) {
      blockers.push(...recomputed.blockingReasons);
    }
  }

  return {
    eligible: blockers.length === 0,
    blockers: [...new Set(blockers)],
  };
}
