import type {
  BaselineApprovalRecord,
  ComponentIngestionRecord,
  ComponentVerificationReport,
  ExecutionTrustTier,
  PublicationEligibilityResult,
  SandboxExecutionEvidence,
  ScreenshotArtifactRecord,
  VerificationGateId,
  VerificationGateResult,
  VisualDiffResult,
} from '@uiforge/contracts';
import { deepFreeze, sha256 } from '../shared/security.js';
import { verifySandboxSession } from './adapters.js';
import { verifyBaselineApprovalRecord } from './screenshot-policy.js';

export const MANDATORY_VERIFICATION_GATE_IDS: ReadonlyArray<VerificationGateId> = Object.freeze([
  'BUILD',
  'TYPE',
  'RESPONSIVE',
  'ACCESSIBILITY',
  'VISUAL',
  'DEPENDENCY',
]);

export function isJsOnlySourceBundle(record: ComponentIngestionRecord): boolean {
  return (
    /\.(?:js|jsx|mjs|cjs)$/i.test(record.entryFile) &&
    !record.files.some((f) => /\.(?:ts|tsx|d\.ts)$/i.test(f.relativePath))
  );
}

/**
 * Validates that `gateResults` contains ALL six distinct mandatory gate IDs exactly once,
 * forbids unjustified `NOT_APPLICABLE_WITH_JUSTIFICATION` escapes on mandatory gates
 * (permitted strictly for `TYPE` on JS-only bundles without TypeScript declarations),
 * and checks execution proof fields.
 */
export function validateMandatoryGateSet(
  gates: ReadonlyArray<VerificationGateResult>,
  record: ComponentIngestionRecord,
): { valid: boolean; blockers: string[] } {
  const blockers: string[] = [];
  const seen = new Map<VerificationGateId, number>();
  for (const g of gates) {
    seen.set(g.gateId, (seen.get(g.gateId) ?? 0) + 1);
  }
  for (const id of MANDATORY_VERIFICATION_GATE_IDS) {
    const count = seen.get(id) ?? 0;
    if (count === 0) {
      blockers.push(`Mandatory verification gate '${id}' is omitted from report.`);
    } else if (count > 1) {
      blockers.push(`Mandatory verification gate '${id}' is duplicated (${count} entries).`);
    }
  }
  if (gates.length !== MANDATORY_VERIFICATION_GATE_IDS.length) {
    blockers.push(
      `Expected exactly ${MANDATORY_VERIFICATION_GATE_IDS.length} mandatory gate entries; found ${gates.length}.`,
    );
  }

  const jsOnly = isJsOnlySourceBundle(record);
  for (const g of gates) {
    if (g.status === 'NOT_APPLICABLE_WITH_JUSTIFICATION') {
      if (g.gateId !== 'TYPE' || !jsOnly) {
        blockers.push(
          `Gate '${g.gateId}' cannot use NOT_APPLICABLE_WITH_JUSTIFICATION escape on this component.`,
        );
      } else if (!g.notApplicableJustification || g.notApplicableJustification.trim().length < 10) {
        blockers.push(`Gate '${g.gateId}' claims NOT_APPLICABLE without sufficient justification.`);
      }
      continue;
    }
    if (g.status !== 'PASSED') {
      blockers.push(
        `Mandatory gate '${g.gateId}' status is '${g.status}'${g.failureReason ? `: ${g.failureReason}` : ''}.`,
      );
      continue;
    }
    if (!g.toolExecuted) {
      blockers.push(`Mandatory gate '${g.gateId}' reports PASSED without toolExecuted=true.`);
    }
    if (g.gateId === 'BUILD' || g.gateId === 'TYPE') {
      if (g.entryParticipated !== true) {
        blockers.push(`Mandatory gate '${g.gateId}' lacks entryParticipated=true evidence.`);
      }
      if (g.exitCode !== 0) {
        blockers.push(`Mandatory gate '${g.gateId}' exitCode is '${g.exitCode}' (expected 0).`);
      }
    }
  }

  return { valid: blockers.length === 0, blockers };
}

/**
 * Validates complete production `sourceRenderProvenance` binding against the record
 * and report design-system / lockfile fingerprints.
 */
export function validateProductionSourceRenderProvenance(args: {
  record: ComponentIngestionRecord;
  designSystemFingerprint: string;
  provenance: ComponentVerificationReport['sourceRenderProvenance'];
}): { valid: boolean; blockers: string[] } {
  const blockers: string[] = [];
  const p = args.provenance;
  if (!p) {
    return {
      valid: false,
      blockers: ['Production eligibility requires complete sourceRenderProvenance evidence.'],
    };
  }
  if (p.runtimeKind !== 'REACT_DOM') {
    blockers.push(
      `Rendered runtime '${p.runtimeKind}' is diagnostic/fixture-only; production eligibility requires REACT_DOM runtime provenance.`,
    );
  }
  if (!p.reactVersion || !p.reactDomVersion || !p.buildTool) {
    blockers.push(
      'Production sourceRenderProvenance requires reactVersion, reactDomVersion, and buildTool.',
    );
  }
  if (!p.fixturePropsHash || !p.phase09VarsHash || !p.designSystemHash) {
    blockers.push(
      'Production sourceRenderProvenance requires fixturePropsHash, phase09VarsHash, and designSystemHash.',
    );
  }
  if (p.sourceContentHash !== args.record.revision.contentDigest) {
    blockers.push(
      'Rendered screenshot provenance sourceContentHash does not match current contentDigest.',
    );
  }
  if (p.designSystemHash && p.designSystemHash !== args.designSystemFingerprint) {
    blockers.push(
      'Rendered provenance designSystemHash does not match report designSystemFingerprint.',
    );
  }
  if (args.record.revision.lockfileFingerprint) {
    if (!p.dependencyLockfileHash) {
      blockers.push(
        'Production sourceRenderProvenance missing dependencyLockfileHash required by pinned revision.',
      );
    } else if (p.dependencyLockfileHash !== args.record.revision.lockfileFingerprint) {
      blockers.push(
        'Rendered provenance dependencyLockfileHash does not match current revision lockfileFingerprint.',
      );
    }
  }
  return { valid: blockers.length === 0, blockers };
}

/**
 * Verifies complete visual baseline approval binding across every captured screenshot
 * scenario and visual diff entry. Distinguishes `SIMULATED_FIXTURE_APPROVAL` from
 * `PRODUCTION_APPROVAL`.
 */
export function evaluateBaselineApprovalCoverage(args: {
  record: ComponentIngestionRecord;
  screenshotArtifacts: ReadonlyArray<ScreenshotArtifactRecord>;
  visualDiffs: ReadonlyArray<VisualDiffResult>;
  baselineApprovals: ReadonlyArray<BaselineApprovalRecord>;
  reportEnvironmentFingerprint: string;
  runtimeKind?: 'REACT_DOM' | 'UIFORGE_COMPILED_JSX_DOM_SHIM' | 'STATIC_HTML_FIXTURE';
  runtimeVersion?: string;
  policyVersion: string;
  requireProductionScope: boolean;
}): {
  productionApproved: boolean;
  simulatedFixtureApproved: boolean;
  blockers: string[];
} {
  const blockers: string[] = [];
  if (args.screenshotArtifacts.length === 0) {
    return {
      productionApproved: false,
      simulatedFixtureApproved: false,
      blockers: ['No screenshotArtifacts recorded; visual baseline approval cannot be verified.'],
    };
  }
  if (args.visualDiffs.length === 0) {
    return {
      productionApproved: false,
      simulatedFixtureApproved: false,
      blockers: ['No visualDiffs recorded; visual baseline comparison cannot be verified.'],
    };
  }

  const byScenario = new Map<string, BaselineApprovalRecord>();
  for (const a of args.baselineApprovals) {
    if (byScenario.has(a.scenarioId)) {
      blockers.push(`Duplicate BaselineApprovalRecord for scenario '${a.scenarioId}'.`);
    } else {
      byScenario.set(a.scenarioId, a);
    }
  }

  const diffByScenario = new Map<string, VisualDiffResult>();
  for (const d of args.visualDiffs) {
    diffByScenario.set(d.scenarioId, d);
  }

  let sawSimulated = false;
  let allMatchedAndBound = true;

  for (const art of args.screenshotArtifacts) {
    if (art.status !== 'CAPTURED_VERIFIED' || !art.contentHash) {
      allMatchedAndBound = false;
      blockers.push(`Screenshot artifact '${art.artifactId}' status is '${art.status}'.`);
      continue;
    }
    if (art.spec.revisionId !== args.record.revision.revisionId) {
      allMatchedAndBound = false;
      blockers.push(`Screenshot artifact '${art.artifactId}' revisionId mismatch.`);
      continue;
    }
    if (art.spec.sourceContentHash !== args.record.revision.contentDigest) {
      allMatchedAndBound = false;
      blockers.push(`Screenshot artifact '${art.artifactId}' sourceContentHash mismatch.`);
      continue;
    }
    const diff = diffByScenario.get(art.spec.scenarioId);
    if (!diff || diff.baselineStatus !== 'VERIFIED_MATCH' || !diff.passed || !diff.baselineHash) {
      allMatchedAndBound = false;
      blockers.push(
        `Visual diff for scenario '${art.spec.scenarioId}' is not a VERIFIED_MATCH baseline.`,
      );
      continue;
    }
    const approval = byScenario.get(art.spec.scenarioId);
    const expectedBrowserEnv = sha256({
      browserName: art.browserName ?? 'unknown',
      browserVersion: art.browserVersion ?? 'unknown',
      envFingerprint: args.reportEnvironmentFingerprint,
    });
    const check = verifyBaselineApprovalRecord(approval, {
      implementationId: args.record.implementationId,
      revisionId: args.record.revision.revisionId,
      sourceContentHash: args.record.revision.contentDigest,
      scenarioId: art.spec.scenarioId,
      artifactId: diff.baselineArtifactId ?? art.artifactId,
      artifactContentHash: diff.baselineHash,
      environmentFingerprint: expectedBrowserEnv,
      ...(args.runtimeKind ? { runtimeKind: args.runtimeKind } : {}),
      ...(args.runtimeVersion ? { runtimeVersion: args.runtimeVersion } : {}),
      policyVersion: args.policyVersion,
      requireProductionScope: args.requireProductionScope,
    });
    if (!check.valid) {
      allMatchedAndBound = false;
      blockers.push(
        `Scenario '${art.spec.scenarioId}' approval invalid: ${check.reasons.join(' ')}`,
      );
    } else if (approval?.approvalScope === 'SIMULATED_FIXTURE_APPROVAL') {
      sawSimulated = true;
    }
  }

  return {
    productionApproved: allMatchedAndBound && !sawSimulated && blockers.length === 0,
    simulatedFixtureApproved: allMatchedAndBound && sawSimulated,
    blockers,
  };
}

/**
 * Single authoritative publication-eligibility evaluator shared by BOTH the pipeline
 * (when emitting a report) and `lifecycle.ts` (when recomputing eligibility from verified
 * evidence). Never trusts bare caller booleans (`isProductionBaselineApproved: true`).
 */
export function evaluatePublicationEligibility(args: {
  record: ComponentIngestionRecord;
  gates: ReadonlyArray<VerificationGateResult>;
  requiredApprovals: ReadonlyArray<string>;
  axeCoreStatus?: ComponentVerificationReport['axeCoreStatus'];
  trustTier?: ExecutionTrustTier;
  designSystemFingerprint?: string;
  sourceRenderProvenance?: ComponentVerificationReport['sourceRenderProvenance'];
  sandboxExecutionEvidence?: SandboxExecutionEvidence;
  screenshotArtifacts?: ReadonlyArray<ScreenshotArtifactRecord>;
  visualDiffs?: ReadonlyArray<VisualDiffResult>;
  baselineApprovals?: ReadonlyArray<BaselineApprovalRecord>;
  environmentFingerprint?: string;
  verificationPolicyVersion?: string;
}): PublicationEligibilityResult {
  const passedChecks: string[] = [];
  const blockingReasons: string[] = [];
  const conditions: string[] = [];

  if (args.record.sourceId && args.record.implementationId) {
    passedChecks.push('source-identity-established');
  } else {
    blockingReasons.push('Missing stable source or implementation identity.');
  }

  if (args.record.revision.isPinned && args.record.revision.contentDigest.length === 64) {
    passedChecks.push('source-integrity-pinned');
  } else {
    blockingReasons.push('Source revision is not pinned to a reproducible version/commit SHA.');
  }

  if (
    args.record.licenseEvaluation.disposition === 'APPROVED' ||
    args.record.licenseEvaluation.disposition === 'APPROVED_WITH_CONDITIONS'
  ) {
    passedChecks.push('license-policy-satisfied');
    if (args.record.licenseEvaluation.disposition === 'APPROVED_WITH_CONDITIONS') {
      conditions.push(...args.record.licenseEvaluation.conditions);
    }
  } else {
    blockingReasons.push(
      `License/governance disposition '${args.record.licenseEvaluation.disposition}' blocks publication.`,
    );
  }

  if (args.record.attributionLedger.length > 0) {
    passedChecks.push('attribution-ledger-preserved');
  } else {
    blockingReasons.push('Mandatory attribution ledger entry missing.');
  }

  if (args.record.extractedMetadata.status === 'COMPLETE_STATIC') {
    passedChecks.push('metadata-extraction-validated');
  } else {
    blockingReasons.push(
      `Metadata extraction status '${args.record.extractedMetadata.status}' is incomplete.`,
    );
  }

  if (args.record.dependencyValidation.valid) {
    passedChecks.push('dependencies-validated');
  } else {
    blockingReasons.push(...args.record.dependencyValidation.blockingReasons);
  }

  if (args.record.licenseEvaluation.quarantineMatchedCandidateId) {
    blockingReasons.push(
      `Overriding Phase 02.5 quarantine active (${args.record.licenseEvaluation.quarantineMatchedCandidateId}).`,
    );
  }

  const gateCheck = validateMandatoryGateSet(args.gates, args.record);
  if (gateCheck.valid) {
    for (const g of args.gates) {
      passedChecks.push(`gate:${g.gateId}:${g.status}`);
      if (g.status === 'NOT_APPLICABLE_WITH_JUSTIFICATION' && g.notApplicableJustification) {
        conditions.push(`Gate ${g.gateId} N/A: ${g.notApplicableJustification}`);
      }
    }
  } else {
    blockingReasons.push(...gateCheck.blockers);
  }

  if (args.requiredApprovals.length > 0) {
    blockingReasons.push(`Pending required approval(s): ${args.requiredApprovals.join(', ')}.`);
  }

  // Honest production eligibility requirements:
  if (args.axeCoreStatus !== 'EXECUTED') {
    conditions.push(
      `Automated axe-core audit is '${args.axeCoreStatus ?? 'MISSING'}'; unconditional production eligibility requires executed axe-core verification.`,
    );
  } else {
    passedChecks.push('axe-core-executed');
  }

  const provCheck = validateProductionSourceRenderProvenance({
    record: args.record,
    designSystemFingerprint:
      args.designSystemFingerprint ?? args.sourceRenderProvenance?.designSystemHash ?? '',
    provenance: args.sourceRenderProvenance,
  });
  if (provCheck.valid) {
    passedChecks.push('source-render-provenance-complete');
  } else {
    conditions.push(...provCheck.blockers);
  }

  // External untrusted implementations require verified Linux Docker sandbox session evidence!
  const requiresSandbox =
    args.record.artifactKind === 'IMPORTED_IMPLEMENTATION' ||
    args.trustTier === 'UNTRUSTED_ISOLATED_REQUIRED';
  if (requiresSandbox) {
    const sbx = verifySandboxSession(args.sandboxExecutionEvidence, {
      implementationId: args.record.implementationId,
      revisionId: args.record.revision.revisionId,
      sourceContentHash: args.record.revision.contentDigest,
      requireDigestPinnedImage: true,
      requiredStages: ['BUILD', 'TYPE', 'BROWSER'],
    });
    if (sbx.valid) {
      passedChecks.push('sandbox-execution-verified');
    } else {
      conditions.push(...sbx.reasons);
    }
  }

  // Authentic bound visual baseline approval record required for production adoption!
  const approvalCheck = evaluateBaselineApprovalCoverage({
    record: args.record,
    screenshotArtifacts: args.screenshotArtifacts ?? [],
    visualDiffs: args.visualDiffs ?? [],
    baselineApprovals: args.baselineApprovals ?? [],
    reportEnvironmentFingerprint:
      args.environmentFingerprint ?? args.record.revision.environmentFingerprint,
    runtimeKind: args.sourceRenderProvenance?.runtimeKind,
    runtimeVersion: args.sourceRenderProvenance?.reactVersion,
    policyVersion: args.verificationPolicyVersion ?? args.record.revision.verificationPolicyVersion,
    requireProductionScope: true,
  });
  if (approvalCheck.productionApproved) {
    passedChecks.push('production-baseline-approved');
  } else {
    if (approvalCheck.simulatedFixtureApproved) {
      conditions.push(
        'Verified against SIMULATED_FIXTURE_APPROVAL baseline(s); independent PRODUCTION_APPROVAL record(s) required for production adoption.',
      );
    } else {
      conditions.push(...approvalCheck.blockers);
    }
  }

  const allCorePassed = blockingReasons.length === 0;
  const productionReady =
    allCorePassed &&
    args.axeCoreStatus === 'EXECUTED' &&
    provCheck.valid &&
    approvalCheck.productionApproved &&
    (!requiresSandbox ||
      verifySandboxSession(args.sandboxExecutionEvidence, {
        implementationId: args.record.implementationId,
        revisionId: args.record.revision.revisionId,
        sourceContentHash: args.record.revision.contentDigest,
        requireDigestPinnedImage: true,
        requiredStages: ['BUILD', 'TYPE', 'BROWSER'],
      }).valid);

  const eligible = productionReady;
  let targetLifecycleState: PublicationEligibilityResult['targetLifecycleState'];
  if (eligible) {
    targetLifecycleState = 'ELIGIBLE_FOR_ADOPTION';
  } else if (args.record.licenseEvaluation.quarantineMatchedCandidateId) {
    targetLifecycleState = 'QUARANTINED';
  } else if (args.record.licenseEvaluation.disposition === 'BLOCKED') {
    targetLifecycleState = 'REJECTED';
  } else if (args.gates.some((g) => g.status === 'FAILED')) {
    targetLifecycleState = 'VERIFICATION_FAILED';
  } else if (
    args.gates.some(
      (g) => g.status === 'BLOCKED' || g.status === 'UNVERIFIED' || g.status === 'NOT_EXECUTED',
    )
  ) {
    targetLifecycleState = 'INCOMPLETE_EVIDENCE';
  } else {
    targetLifecycleState = 'APPROVAL_REQUIRED';
  }

  return deepFreeze({
    eligible,
    targetLifecycleState,
    passedChecks: [...new Set(passedChecks)],
    blockingReasons: [
      ...new Set([...blockingReasons, ...(!eligible && allCorePassed ? conditions : [])]),
    ],
    requiredApprovals: [...args.requiredApprovals],
    conditions: [...new Set(conditions)],
  }) as PublicationEligibilityResult;
}

/**
 * Computes the complete canonical tamper-evidence SHA-256 digest over ALL material evidence
 * in a `ComponentVerificationReport` (gates, execution proofs, provenance, sandbox session,
 * baseline approvals, screenshots, diffs, attribution ledger, and eligibility verdict).
 *
 * NOTE: Tamper-evidence ONLY — detects unhashed mutations, drift, or inconsistent payloads.
 * It is NOT cryptographic authentication (no asymmetric signature or external CA).
 */
export function computeCanonicalReportHash(
  report: Omit<ComponentVerificationReport, 'verificationId' | 'reportHash'>,
): string {
  return sha256({
    implementationId: report.implementationId,
    sourceId: report.sourceId,
    revisionId: report.revisionId,
    sourceContentHash: report.sourceContentHash,
    extractedMetadataRevision: report.extractedMetadataRevision,
    registrySnapshotHash: report.registrySnapshotHash,
    licensePolicyVersion: report.licensePolicyVersion,
    dependencyFingerprint: report.dependencyFingerprint,
    designSystemFingerprint: report.designSystemFingerprint,
    verificationPolicyVersion: report.verificationPolicyVersion,
    fixtureIdentity: report.fixtureIdentity,
    environmentFingerprint: report.environmentFingerprint,
    trustTier: report.trustTier,
    axeCoreStatus: report.axeCoreStatus,
    axeVersion: report.axeVersion ?? null,
    axeSummary: report.axeSummary ?? null,
    buildProofLevel: report.buildProofLevel ?? null,
    adoptionTier: report.adoptionTier ?? null,
    sourceRenderProvenance: report.sourceRenderProvenance ?? null,
    sandboxExecutionEvidence: report.sandboxExecutionEvidence ?? null,
    baselineApprovals: [...(report.baselineApprovals ?? [])]
      .map((a) => ({
        approvalId: a.approvalId,
        approvalScope: a.approvalScope,
        implementationId: a.implementationId,
        revisionId: a.revisionId,
        sourceContentHash: a.sourceContentHash,
        scenarioId: a.scenarioId,
        artifactId: a.artifactId,
        artifactContentHash: a.artifactContentHash,
        environmentFingerprint: a.environmentFingerprint,
        runtimeKind: a.runtimeKind,
        runtimeVersion: a.runtimeVersion,
        approverAuthority: a.approverAuthority,
        approverKind: a.approverKind,
        policyVersion: a.policyVersion,
        rationale: a.rationale,
        approvalDigest: a.approvalDigest,
      }))
      .sort(
        (x, y) =>
          x.scenarioId.localeCompare(y.scenarioId) || x.approvalId.localeCompare(y.approvalId),
      ),
    gates: [...report.gateResults]
      .map((g) => ({
        gateId: g.gateId,
        status: g.status,
        method: g.method,
        toolExecuted: g.toolExecuted,
        toolIdentity: g.toolIdentity,
        toolVersion: g.toolVersion ?? null,
        entryParticipated: g.entryParticipated ?? null,
        commandSummary: g.commandSummary ?? null,
        exitCode: g.exitCode ?? null,
        notApplicableJustification: g.notApplicableJustification ?? null,
        failureReason: g.failureReason ?? null,
        diagnostics: g.diagnostics.map((d) => ({
          code: d.code,
          severity: d.severity,
          message: d.message,
          file: d.file ?? null,
          line: d.line ?? null,
        })),
        artifactRefs: [...g.artifactRefs].sort(),
      }))
      .sort((x, y) => x.gateId.localeCompare(y.gateId)),
    screenshotArtifacts: [...report.screenshotArtifacts]
      .map((s) => ({
        artifactId: s.artifactId,
        scenarioId: s.spec.scenarioId,
        status: s.status,
        revisionId: s.spec.revisionId,
        sourceContentHash: s.spec.sourceContentHash,
        contentHash: s.contentHash ?? null,
        widthPx: s.widthPx ?? null,
        heightPx: s.heightPx ?? null,
        browserName: s.browserName ?? null,
        browserVersion: s.browserVersion ?? null,
        isBlankOrDegenerate: s.isBlankOrDegenerate ?? null,
      }))
      .sort((x, y) => x.artifactId.localeCompare(y.artifactId)),
    visualDiffs: [...report.visualDiffs]
      .map((d) => ({
        scenarioId: d.scenarioId,
        baselineStatus: d.baselineStatus,
        baselineArtifactId: d.baselineArtifactId ?? null,
        baselineHash: d.baselineHash ?? null,
        candidateHash: d.candidateHash ?? null,
        mismatchedPixels: d.mismatchedPixels ?? null,
        totalPixels: d.totalPixels ?? null,
        passed: d.passed,
      }))
      .sort((x, y) => x.scenarioId.localeCompare(y.scenarioId)),
    attributionLedger: [...report.attributionLedger]
      .map((l) => ({
        attributionId: l.attributionId,
        sourceId: l.sourceId,
        sourceRevision: l.sourceRevision,
        spdxExpression: l.spdxExpression,
        consumptionMode: l.consumptionMode,
        copyrightNotices: [...l.copyrightNotices].sort(),
      }))
      .sort((x, y) => x.attributionId.localeCompare(y.attributionId)),
    requiredApprovals: [...report.requiredApprovals].sort(),
    publicationEligibility: {
      eligible: report.publicationEligibility.eligible,
      targetLifecycleState: report.publicationEligibility.targetLifecycleState,
    },
  });
}
