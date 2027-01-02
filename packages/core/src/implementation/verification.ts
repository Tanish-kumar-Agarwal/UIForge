import {
  ImplementationReadinessReportSchema,
  ImplementationVerificationReportSchema,
  type ImplementationReadinessReport,
  type ImplementationVerificationReport,
  type ReadinessDimensionReport,
} from '@uiforge/contracts';
import { validateProjectConsistency } from '@uiforge/tokens';
import type { VerifyImplementationInput } from './types.js';
import { canonicalJson, deepFreeze, makeImplId, sha256 } from './utils.js';

/**
 * Evaluates source-to-render verification evidence and Phase 09 token consistency
 * against actual implemented source files. Rejects stale, foreign, or conceptual-only claims.
 */
export function verifyImplementation(input: VerifyImplementationInput): {
  verification: ImplementationVerificationReport;
  readiness: ImplementationReadinessReport;
} {
  const { plan, execution, evidence, sourceFiles, designSystemExport } = input;
  const blockers: string[] = [];
  const limitations: string[] = [
    'Automated axe-core checks do not prove full WCAG 2.2 AA conformance; manual review remains MANUAL_REVIEW_PENDING.',
    'Phase 12 live native OpenCode/Claude Code/Codex workflow verification remains RUNTIME_VERIFICATION_PENDING.',
    'Live production LLM provider compatibility remains pending authorized endpoints/credentials.',
  ];

  // Recompute tamper-evidence hashes to catch forged/mutated plan, patchSet, or manifest objects.
  const { planHash: claimedPlanHash, ...planBody } = plan;
  if (sha256(canonicalJson(planBody)) !== claimedPlanHash) {
    blockers.push(
      'Tampered ImplementationPlan rejected: recomputed planHash does not match claimed planHash.',
    );
  }
  if (execution.manifest) {
    const { manifestHash: claimedManifestHash, ...manifestBody } = execution.manifest;
    if (sha256(canonicalJson(manifestBody)) !== claimedManifestHash) {
      blockers.push(
        'Tampered ImplementationChangeManifest rejected: recomputed manifestHash mismatch.',
      );
    }
  }
  if (execution.patchSet) {
    const { patchHash: claimedPatchHash, ...patchBody } = execution.patchSet;
    if (sha256(canonicalJson(patchBody)) !== claimedPatchHash) {
      blockers.push('Tampered ImplementationPatchSet rejected: recomputed patchHash mismatch.');
    }
  }

  // Reject unsupported framework promotion even if caller claims buildStatus/browserStatus=PASS.
  if (
    plan.targetArchitecture.capabilities.overallStatus === 'UNSUPPORTED' &&
    (evidence?.buildStatus === 'PASS' || evidence?.browserStatus === 'PASS')
  ) {
    blockers.push(
      `Unsupported framework '${plan.targetArchitecture.frameworkId}' cannot be promoted via caller-claimed PASS evidence.`,
    );
  }

  // Check if conceptual-only or fake simulated-backend promotion was attempted.
  if (input.declareConceptualOnly) {
    blockers.push('Conceptual-only output cannot be certified as a runnable application.');
  }
  if (input.promoteSimulatedBackendAsLive && evidence?.backendMode === 'SYNTHETIC_DEMO') {
    blockers.push(
      'Simulated SYNTHETIC_DEMO backend cannot be promoted as a live production service.',
    );
  }

  // Re-run real Phase 09 token consistency validator when a CanonicalDesignSystemGraph is supplied.
  let dsChecked = false;
  let dsErrorCount = 0;
  let dsWarningCount = 0;
  let hardcodedOverrides = 0;
  let dsReportHash: string | undefined;

  if (designSystemExport && sourceFiles && Object.keys(sourceFiles).length > 0) {
    const filesToScan = Object.entries(sourceFiles)
      .filter(
        ([p]) =>
          /\.(?:css|tsx|jsx|html)$/i.test(p) &&
          !p.endsWith('tokens.css') &&
          !p.endsWith('themes.css'),
      )
      .map(([p, content]) => ({ path: p, content }));
    if (filesToScan.length > 0) {
      const report = validateProjectConsistency({
        graph: designSystemExport.graph,
        files: filesToScan,
      });
      dsChecked = true;
      dsErrorCount = report.findings.filter((f) => f.severity === 'ERROR').length;
      dsWarningCount = report.findings.filter((f) => f.severity === 'WARNING').length;
      hardcodedOverrides = report.findings.filter(
        (f) => f.category === 'unapproved-color' || f.category === 'inconsistent-spacing',
      ).length;
      dsReportHash = report.reportHash;
    }
  } else if (sourceFiles) {
    // Minimal check: ensure generated app CSS consumes CSS custom properties rather than ignoring tokens.
    const appCss = sourceFiles['src/styles/app.css'] ?? '';
    const usesVars = appCss.includes('var(--');
    const hexHits = (appCss.match(/#[0-9a-fA-F]{3,8}\b/g) ?? []).length;
    dsChecked = appCss.length > 0;
    hardcodedOverrides = hexHits;
    if (dsChecked && !usesVars) {
      dsErrorCount += 1;
      blockers.push(
        'Missing design-token binding: src/styles/app.css references zero CSS custom properties.',
      );
    }
    if (hexHits > 0) {
      dsWarningCount += hexHits;
    }
  }

  // Validate source-to-render binding against actual execution manifest hashes!
  const sourceManifestHashes: Record<string, string> = evidence
    ? { ...evidence.sourceManifestHashes }
    : { ...execution.generatedArtifactHashes };

  if (Object.keys(sourceManifestHashes).length === 0) {
    blockers.push('Missing actual source artifact manifest hashes.');
  }

  const expectedRevisionHash = execution.manifest?.appliedRevisionHash;
  if (evidence) {
    if (evidence.capturedAtPlanHash && evidence.capturedAtPlanHash !== plan.planHash) {
      blockers.push(
        'Verification report rejected: capturedAtPlanHash does not match current ImplementationPlan hash.',
      );
    }
    if (expectedRevisionHash && evidence.sourceRevisionHash !== expectedRevisionHash) {
      blockers.push(
        'Stale build/browser evidence rejected: sourceRevisionHash differs from applied disk revision.',
      );
    }
    if (
      Object.keys(execution.generatedArtifactHashes).length > 0 &&
      Object.keys(evidence.sourceManifestHashes).length > 0
    ) {
      for (const [rel, genHash] of Object.entries(execution.generatedArtifactHashes)) {
        const evHash = evidence.sourceManifestHashes[rel];
        if (evHash && evHash !== genHash) {
          blockers.push(
            `Foreign build evidence rejected: sourceManifestHashes['${rel}'] differs from generated artifact hash.`,
          );
        }
      }
    }
    for (const s of evidence.screenshots) {
      if (s.sourceRevisionHash !== evidence.sourceRevisionHash) {
        blockers.push(
          `Foreign screenshot rejected on route '${s.routePath}': screenshot sourceRevisionHash mismatches build revision.`,
        );
      }
    }
    if (evidence.buildStatus === 'FAIL') {
      blockers.push('Broken application build detected.');
    }
    if (evidence.typecheckStatus === 'FAIL') {
      blockers.push('TypeScript typecheck failed.');
    }
    if (evidence.lockfileStatus === 'MODIFIED_UNAUTHORIZED') {
      blockers.push('Unauthorized dependency lockfile modification detected.');
    }
    if (evidence.businessLogicPreserved === 'FAIL') {
      blockers.push('Protected business-logic regression detected.');
    }
    if (evidence.externalErrors && evidence.externalErrors.length > 0) {
      blockers.push(...evidence.externalErrors.map((e) => `Runtime error: ${e}`));
    }
    for (const rc of evidence.routeChecks) {
      if (!rc.loaded || rc.httpStatus >= 400) {
        blockers.push(
          `Critical route failed to load: '${rc.routePath}' (status ${rc.httpStatus}).`,
        );
      }
      if (rc.overflowMobile || rc.overflowDesktop) {
        blockers.push(`Responsive overflow detected on route '${rc.routePath}'.`);
      }
      if (rc.axeCriticalCount > 0) {
        blockers.push(
          `Critical automated accessibility violation(s) (${rc.axeCriticalCount}) on route '${rc.routePath}'.`,
        );
      }
      if (rc.interactionsFailed.length > 0) {
        blockers.push(
          `Nonfunctional primary interaction(s) on '${rc.routePath}': ${rc.interactionsFailed.join(', ')}.`,
        );
      }
      if (!rc.tokenVarsResolved) {
        blockers.push(
          `Design-token CSS custom properties failed to resolve on route '${rc.routePath}'.`,
        );
      }
      if (rc.pageErrors.length > 0) {
        blockers.push(`Uncaught page error on '${rc.routePath}': ${rc.pageErrors[0]}`);
      }
    }
  }

  // Reconcile manifest anomalies as non-compensable blockers.
  if (execution.manifest && !execution.manifest.reconciliation.cleanReconciliation) {
    const r = execution.manifest.reconciliation;
    if (r.unplannedNewFiles.length > 0) {
      blockers.push(`Unplanned disk files detected: ${r.unplannedNewFiles.join(', ')}.`);
    }
    if (r.unexpectedModifications.length > 0) {
      blockers.push(
        `Unexpected disk modifications detected: ${r.unexpectedModifications.join(', ')}.`,
      );
    }
    if (r.unexpectedDeletions.length > 0) {
      blockers.push(`Unexpected deletions detected: ${r.unexpectedDeletions.join(', ')}.`);
    }
    if (r.protectedFileChanges.length > 0) {
      blockers.push(`Protected file changes observed: ${r.protectedFileChanges.join(', ')}.`);
    }
  }

  // Check execution blocking errors and plan blockers.
  if (plan.status === 'PLAN_BLOCKED') {
    blockers.push(...plan.blockingIssues);
  }
  if (execution.blockingErrors.length > 0) {
    blockers.push(...execution.blockingErrors);
  }
  if (execution.lifecycleStatus === 'ROLLBACK_REQUIRED') {
    blockers.push('Unrecoverable file-application rollback state requires manual recovery.');
  }
  if (input.syntheticHighVisualScore !== undefined && blockers.length > 0) {
    limitations.push(
      `Supplied aesthetic score (${input.syntheticHighVisualScore}) does NOT override ${blockers.length} non-compensable blocker(s).`,
    );
  }

  const dedupedBlockers = Array.from(new Set(blockers));
  const sourceRevHash =
    evidence?.sourceRevisionHash ??
    expectedRevisionHash ??
    sha256(canonicalJson(sourceManifestHashes));
  const buildCfgHash =
    evidence?.buildConfigHash ?? sha256(sourceFiles?.['tsconfig.json'] ?? 'no-build-config');

  const verPartial = {
    $schema: 'https://schemas.uiforge.dev/v1/implementation-verification-report.json' as const,
    contractVersion: '1.0.0' as const,
    reportId: makeImplId('IVR', [plan.planId, sourceRevHash]),
    planId: plan.planId,
    planHash: plan.planHash,
    sourceRevisionHash: sourceRevHash,
    sourceManifestHashes,
    targetFramework: plan.targetArchitecture.frameworkId,
    designSystemHash: designSystemExport?.graph.canonicalGraphHash,
    buildConfigHash: buildCfgHash,
    lockfileStatus: evidence?.lockfileStatus ?? 'UNCHANGED_VERIFIED',
    buildStatus: evidence?.buildStatus ?? 'NOT_RUN',
    typecheckStatus: evidence?.typecheckStatus ?? 'NOT_RUN',
    browserStatus: evidence?.browserStatus ?? 'NOT_RUN',
    browserVersion: evidence?.browserVersion,
    backendMode: evidence?.backendMode ?? 'SYNTHETIC_DEMO',
    routeChecks: evidence ? [...evidence.routeChecks] : [],
    screenshots: evidence ? [...evidence.screenshots] : [],
    designSystemConsistency: {
      checked: dsChecked,
      errorCount: dsErrorCount,
      warningCount: dsWarningCount,
      hardcodedTokenOverrides: hardcodedOverrides,
      reportHash: dsReportHash,
    },
    businessLogicPreserved:
      evidence?.businessLogicPreserved ??
      (plan.projectMode === 'BROWNFIELD' ? 'UNVERIFIED' : 'NOT_APPLICABLE'),
    manualReviewStatus: 'MANUAL_REVIEW_PENDING' as const,
    phase12NativeStatus: 'RUNTIME_VERIFICATION_PENDING' as const,
    wcagConformanceClaimed: false as const,
    blockers: dedupedBlockers,
    limitations,
  };

  const verification = deepFreeze(
    ImplementationVerificationReportSchema.parse({
      ...verPartial,
      reportHash: sha256(canonicalJson(verPartial)),
    }),
  );

  // Build 10 strictly separated readiness dimensions (never one opaque score).
  const hasRuntimePass =
    verification.buildStatus === 'PASS' &&
    verification.typecheckStatus === 'PASS' &&
    verification.browserStatus === 'PASS';

  const requiredLiveRoutes = plan.requiredRoutes.filter((r) => r.routeKind !== 'NOT_FOUND');
  const testedRoutePaths = new Set(verification.routeChecks.map((r) => r.routePath));
  const missingVerifiedRoutes = requiredLiveRoutes.filter(
    (r) =>
      !testedRoutePaths.has(r.path) &&
      !(
        r.routeKind === 'PARAMETERIZED' &&
        Array.from(testedRoutePaths).some((t) => t.startsWith(r.path.split(':')[0]!))
      ),
  );

  const dimensions: ReadinessDimensionReport[] = [
    {
      dimension: 'planningCompleteness',
      status: plan.status === 'PLAN_BLOCKED' ? 'BLOCKED' : 'PASS',
      evidenceRefs: [plan.planId, `hash:${plan.planHash.slice(0, 12)}`],
      summary:
        plan.status === 'PLAN_BLOCKED'
          ? `Plan blocked by ${plan.blockingIssues.length} issue(s).`
          : 'All 12 mandatory ImplementationPlan sections populated and validated.',
      nonCompensable: true,
    },
    {
      dimension: 'sourceArtifactCompleteness',
      status: input.declareConceptualOnly
        ? 'PREVIEW_ONLY'
        : execution.previewOnly
          ? 'PREVIEW_ONLY'
          : Object.keys(sourceManifestHashes).length > 0
            ? 'PASS'
            : 'FAIL',
      evidenceRefs: [execution.executionId],
      summary: execution.previewOnly
        ? 'Source artifacts previewed only; zero disk writes applied.'
        : `${Object.keys(sourceManifestHashes).length} source artifact(s) hashed.`,
      nonCompensable: true,
    },
    {
      dimension: 'applicationBuildCorrectness',
      status:
        verification.buildStatus === 'PASS' && verification.typecheckStatus === 'PASS'
          ? 'PASS'
          : verification.buildStatus === 'FAIL' || verification.typecheckStatus === 'FAIL'
            ? 'FAIL'
            : verification.buildStatus === 'UNSUPPORTED'
              ? 'BLOCKED'
              : 'UNVERIFIED',
      evidenceRefs: [`build:${verification.buildStatus}`, `tsc:${verification.typecheckStatus}`],
      summary: `Build=${verification.buildStatus}, TypeScript=${verification.typecheckStatus}.`,
      nonCompensable: true,
    },
    {
      dimension: 'runtimeInteractionCorrectness',
      status:
        verification.browserStatus === 'PASS' &&
        !dedupedBlockers.some(
          (b) => b.includes('interaction') || b.includes('route') || b.includes('overflow'),
        )
          ? missingVerifiedRoutes.length > 0
            ? 'PARTIAL'
            : 'PASS'
          : verification.browserStatus === 'FAIL' ||
              dedupedBlockers.some((b) => b.includes('interaction') || b.includes('route'))
            ? 'FAIL'
            : 'UNVERIFIED',
      evidenceRefs: verification.routeChecks.map((r) => `${r.routePath}:${r.httpStatus}`),
      summary:
        missingVerifiedRoutes.length > 0
          ? `Verified ${verification.routeChecks.length} route(s); ${missingVerifiedRoutes.length} planned route(s) not directly exercised (${missingVerifiedRoutes.map((r) => r.path).join(', ')}).`
          : `Verified all ${verification.routeChecks.length} route(s) in browser=${verification.browserStatus}.`,
      nonCompensable: true,
    },
    {
      dimension: 'designSystemConsistency',
      status: !dsChecked
        ? 'UNVERIFIED'
        : dsErrorCount > 0
          ? 'FAIL'
          : dsWarningCount > 0
            ? 'PARTIAL'
            : 'PASS',
      evidenceRefs: dsReportHash
        ? [`consistency:${dsReportHash.slice(0, 12)}`]
        : ['static-css-check'],
      summary: dsChecked
        ? `${dsErrorCount} error(s), ${dsWarningCount} warning(s), ${hardcodedOverrides} literal(s).`
        : 'Token consistency scan not executed.',
      nonCompensable: false,
    },
    {
      dimension: 'automatedAccessibilityResults',
      status:
        verification.routeChecks.length === 0
          ? 'UNVERIFIED'
          : verification.routeChecks.some((r) => r.axeCriticalCount > 0)
            ? 'FAIL'
            : verification.routeChecks.some(
                  (r) => r.axeViolationCount > 0 || r.axeIncompleteCount > 0,
                )
              ? 'PARTIAL'
              : 'PASS',
      evidenceRefs: verification.routeChecks.map(
        (r) => `axe:${r.routePath}=${r.axeViolationCount}`,
      ),
      summary:
        'Automated axe-core checks only; zero violations never establishes full WCAG 2.2 AA conformance.',
      nonCompensable: true,
    },
    {
      dimension: 'manualVerification',
      status: 'MANUAL_REVIEW_PENDING',
      evidenceRefs: ['phase11:MANUAL_REVIEW_PENDING'],
      summary: 'Human screen-reader, visual polish, and usability verification remain pending.',
      nonCompensable: false,
    },
    {
      dimension: 'brownfieldPreservation',
      status:
        plan.projectMode === 'GREENFIELD'
          ? 'NOT_APPLICABLE_WITH_JUSTIFICATION'
          : verification.businessLogicPreserved === 'PASS'
            ? 'PASS'
            : verification.businessLogicPreserved === 'FAIL'
              ? 'FAIL'
              : 'UNVERIFIED',
      evidenceRefs: [`mode:${plan.projectMode}`, `logic:${verification.businessLogicPreserved}`],
      summary:
        plan.projectMode === 'GREENFIELD'
          ? 'Greenfield target has no pre-existing business logic to preserve.'
          : `Brownfield business-logic preservation=${verification.businessLogicPreserved}.`,
      nonCompensable: plan.projectMode === 'BROWNFIELD',
    },
    {
      dimension: 'changeManifestIntegrity',
      status: !execution.manifest
        ? execution.previewOnly
          ? 'PREVIEW_ONLY'
          : 'UNVERIFIED'
        : execution.manifest.reconciliation.cleanReconciliation
          ? 'PASS'
          : 'FAIL',
      evidenceRefs: execution.manifest ? [execution.manifest.manifestId] : ['no-manifest'],
      summary: execution.manifest
        ? `cleanReconciliation=${execution.manifest.reconciliation.cleanReconciliation} (observed=${execution.manifest.actualObservedCount}).`
        : 'No disk change manifest recorded.',
      nonCompensable: true,
    },
    {
      dimension: 'releaseReadiness',
      status: dedupedBlockers.length > 0 ? 'BLOCKED' : 'MANUAL_REVIEW_PENDING',
      evidenceRefs: ['phase11:MANUAL_REVIEW_PENDING', 'phase12:RUNTIME_VERIFICATION_PENDING'],
      summary:
        dedupedBlockers.length > 0
          ? `${dedupedBlockers.length} non-compensable blocker(s) prevent release.`
          : 'Runnable within fixture scope; pending manual review and live backend verification.',
      nonCompensable: true,
    },
  ];

  const infrastructureVerdict: ImplementationReadinessReport['infrastructureVerdict'] =
    plan.status === 'PLAN_BLOCKED'
      ? 'BLOCKED'
      : execution.previewOnly || hasRuntimePass || execution.filesWritten > 0
        ? 'ACCEPTED_WITHIN_SCOPE'
        : 'PARTIAL';

  const applicationVerdict: ImplementationReadinessReport['applicationVerdict'] =
    dedupedBlockers.length > 0
      ? evidence?.browserVersion || evidence?.buildStatus === 'FAIL'
        ? 'VERIFICATION_FAILED'
        : 'BLOCKED'
      : execution.previewOnly || input.declareConceptualOnly
        ? 'PREVIEW_ONLY'
        : hasRuntimePass
          ? 'VERIFIED_WITH_LIMITATIONS'
          : 'IMPLEMENTED_UNVERIFIED';

  const productionReleaseVerdict: ImplementationReadinessReport['productionReleaseVerdict'] =
    dedupedBlockers.length > 0
      ? 'BLOCKED'
      : verification.backendMode === 'SYNTHETIC_DEMO'
        ? 'PENDING_MANUAL_AND_BACKEND'
        : 'NOT_READY';

  const rdPartial = {
    $schema: 'https://schemas.uiforge.dev/v1/implementation-readiness-report.json' as const,
    contractVersion: '1.0.0' as const,
    readinessId: makeImplId('IRD', [plan.planId, verification.reportId]),
    planId: plan.planId,
    planHash: plan.planHash,
    sourceRevisionHash: sourceRevHash,
    infrastructureVerdict,
    applicationVerdict,
    productionReleaseVerdict,
    dimensions,
    nonCompensableBlockers: dedupedBlockers,
    carriedForwardPending: {
      phase11ManualAccessibilityReview: 'MANUAL_REVIEW_PENDING' as const,
      phase12NativeAgentWorkflows: 'RUNTIME_VERIFICATION_PENDING' as const,
      liveLlmProviderVerification: 'PENDING_AUTHORIZED_CREDENTIALS' as const,
    },
    limitations,
  };

  const readiness = deepFreeze(
    ImplementationReadinessReportSchema.parse({
      ...rdPartial,
      reportHash: sha256(canonicalJson(rdPartial)),
    }),
  );

  return { verification, readiness };
}
