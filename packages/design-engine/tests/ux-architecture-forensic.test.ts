import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  ComponentVerificationReportSchema,
  UxArchitectureSchema,
  VerificationGateIdSchema,
} from '@uiforge/contracts';
import {
  canonicalUxJson,
  generateUxArchitecture,
  validateInteractionTransition,
  validateJourneyGraph,
  validateOperationStateSnapshot,
  validateOperationTransition,
  verifyUxArchitectureIntegrity,
} from '../src/index.js';
import { makeSpec } from './fixtures/ux-benchmark-cases.js';

function sha(v: unknown): string {
  return createHash('sha256').update(canonicalUxJson(v)).digest('hex');
}

function buildValidPhase10Report(overrides: {
  reportHash?: string;
  trustTier?: 'CONTROLLED_TRUSTED_SPECIMEN' | 'UNTRUSTED_ISOLATED_REQUIRED';
  approvalScope?: 'PRODUCTION_APPROVAL' | 'SIMULATED_FIXTURE_APPROVAL';
  runtimeKind?: 'REACT_DOM' | 'UIFORGE_COMPILED_JSX_DOM_SHIM';
  axeCoreStatus?: 'EXECUTED' | 'NOT_INSTALLED';
  hasAttribution?: boolean;
}) {
  const digest = 'b'.repeat(64);
  const gates = VerificationGateIdSchema.options.map((gateId) => ({
    gateId,
    status: 'PASSED' as const,
    method: 'forensic-test',
    toolExecuted: true,
    toolIdentity: 'vitest-fixture',
    ...(gateId === 'BUILD' || gateId === 'TYPE' ? { entryParticipated: true, exitCode: 0 } : {}),
    evidenceSummary: ['ok'],
    diagnostics: [],
    artifactRefs: [],
    remediationSuggestions: [],
    limitations: ['Scoped fixture.'],
  }));
  const screenshotArtifacts = [
    {
      artifactId: 'SCR-0123456789AB',
      spec: {
        scenarioId: 'SCN-FORENSIC',
        componentId: 'CMP-INT-BUTTON',
        implementationId: 'IMP-0123456789AB',
        revisionId: 'REV-0123456789AB',
        sourceContentHash: digest,
        fixtureId: 'spec-button',
        variant: 'default',
        interactionState: 'default',
        theme: 'light' as const,
        viewportWidth: 1280,
        viewportHeight: 720,
        deviceScaleFactor: 1,
        locale: 'en-US',
        direction: 'ltr' as const,
        timezone: 'UTC',
        reducedMotion: false,
        fontConfig: 'system-ui',
        propsSummary: {},
      },
      status: 'CAPTURED_VERIFIED' as const,
      contentHash: digest,
      widthPx: 1280,
      heightPx: 720,
      browserName: 'chromium',
      browserVersion: '130.0',
      isBlankOrDegenerate: false,
      assetAuthorized: true,
      limitations: ['Fixture only.'],
    },
  ];
  const visualDiffs = [
    {
      scenarioId: 'SCN-FORENSIC',
      baselineStatus: 'VERIFIED_MATCH' as const,
      baselineArtifactId: 'SCR-0123456789AB',
      baselineHash: digest,
      candidateHash: digest,
      mismatchedPixels: 0,
      totalPixels: 921600,
      passed: true,
      notes: ['Pixel match.'],
    },
  ];
  const baselineApprovals = [
    {
      approvalId: 'APR-0123456789AB',
      approvalScope: overrides.approvalScope ?? ('PRODUCTION_APPROVAL' as const),
      implementationId: 'IMP-0123456789AB',
      revisionId: 'REV-0123456789AB',
      sourceContentHash: digest,
      scenarioId: 'SCN-FORENSIC',
      artifactId: 'SCR-0123456789AB',
      artifactContentHash: digest,
      environmentFingerprint: digest,
      runtimeKind: overrides.runtimeKind ?? ('REACT_DOM' as const),
      runtimeVersion: '19.2.0',
      approverAuthority: 'qa:lead',
      approverKind:
        overrides.approvalScope === 'SIMULATED_FIXTURE_APPROVAL'
          ? ('TEST_HARNESS_SIMULATION' as const)
          : ('HUMAN_REVIEWER' as const),
      policyVersion: '2026-ph10.7-v1',
      rationale: 'Forensic regression test approval record.',
      approvalDigest: digest,
    },
  ];
  const sourceRenderProvenance = {
    sourceContentHash: digest,
    emittedJsHash: digest,
    runtimeKind: overrides.runtimeKind ?? ('REACT_DOM' as const),
    mountedExport: 'Button',
    propsJson: '{}',
    fixturePropsHash: digest,
    phase09VarsHash: digest,
    designSystemHash: digest,
    reactVersion: '19.2.0',
    reactDomVersion: '19.2.0',
    buildTool: 'esbuild@0.28.2',
  };
  const attributionLedger =
    overrides.hasAttribution === false
      ? []
      : [
          {
            attributionId: 'ATT-ABCDEF012345',
            implementationId: 'IMP-0123456789AB',
            canonicalComponentId: 'CMP-INT-BUTTON' as const,
            sourceId: 'SRC-FORENSIC',
            sourceRevision: '1.0.0',
            sourceName: 'Forensic Specimen',
            spdxExpression: 'Apache-2.0',
            licenseScope: 'SOURCE' as const,
            consumptionMode: 'OWNED_ORIGINAL' as const,
            copyrightNotices: ['Copyright UIForge'],
            requiredLicenseTextIncluded: true,
            noticeFileRequired: false,
            obligations: ['Preserve notice.'],
            redistributionPermitted: true,
            modificationPermitted: true,
          },
        ];
  const computedHash = sha({
    implementationId: 'IMP-0123456789AB',
    sourceId: 'SRC-FORENSIC',
    revisionId: 'REV-0123456789AB',
    sourceContentHash: digest,
    extractedMetadataRevision: '1.0.0',
    registrySnapshotHash: digest,
    licensePolicyVersion: '1.0.0',
    dependencyFingerprint: digest,
    designSystemFingerprint: digest,
    verificationPolicyVersion: '1.0.0',
    fixtureIdentity: 'spec-button',
    environmentFingerprint: digest,
    trustTier: overrides.trustTier ?? 'CONTROLLED_TRUSTED_SPECIMEN',
    axeCoreStatus: overrides.axeCoreStatus ?? 'EXECUTED',
    axeVersion: null,
    axeSummary: null,
    buildProofLevel: null,
    adoptionTier: 'PRODUCTION_ELIGIBLE',
    sourceRenderProvenance,
    sandboxExecutionEvidence: null,
    baselineApprovals,
    gates: [...gates]
      .map((g) => ({
        gateId: g.gateId,
        status: g.status,
        method: g.method,
        toolExecuted: g.toolExecuted,
        toolIdentity: g.toolIdentity,
        toolVersion: null,
        entryParticipated: 'entryParticipated' in g ? g.entryParticipated : null,
        commandSummary: null,
        exitCode: 'exitCode' in g ? g.exitCode : null,
        notApplicableJustification: null,
        failureReason: null,
        diagnostics: [],
        artifactRefs: [],
      }))
      .sort((x, y) => x.gateId.localeCompare(y.gateId)),
    screenshotArtifacts: screenshotArtifacts.map((s) => ({
      artifactId: s.artifactId,
      scenarioId: s.spec.scenarioId,
      status: s.status,
      revisionId: s.spec.revisionId,
      sourceContentHash: s.spec.sourceContentHash,
      contentHash: s.contentHash,
      widthPx: s.widthPx,
      heightPx: s.heightPx,
      browserName: s.browserName,
      browserVersion: s.browserVersion,
      isBlankOrDegenerate: s.isBlankOrDegenerate,
    })),
    visualDiffs: visualDiffs.map((d) => ({
      scenarioId: d.scenarioId,
      baselineStatus: d.baselineStatus,
      baselineArtifactId: d.baselineArtifactId,
      baselineHash: d.baselineHash,
      candidateHash: d.candidateHash,
      mismatchedPixels: d.mismatchedPixels,
      totalPixels: d.totalPixels,
      passed: d.passed,
    })),
    attributionLedger: attributionLedger.map((l) => ({
      attributionId: l.attributionId,
      sourceId: l.sourceId,
      sourceRevision: l.sourceRevision,
      spdxExpression: l.spdxExpression,
      consumptionMode: l.consumptionMode,
      copyrightNotices: [...l.copyrightNotices].sort(),
    })),
    requiredApprovals: [],
    publicationEligibility: {
      eligible: true,
      targetLifecycleState: 'ELIGIBLE_FOR_ADOPTION',
    },
  });

  return ComponentVerificationReportSchema.parse({
    verificationId: 'VER-ABCDEF012345',
    reportHash: overrides.reportHash ?? computedHash,
    canonicalComponentId: 'CMP-INT-BUTTON',
    implementationId: 'IMP-0123456789AB',
    sourceId: 'SRC-FORENSIC',
    revisionId: 'REV-0123456789AB',
    sourceContentHash: digest,
    extractedMetadataRevision: '1.0.0',
    registrySnapshotHash: digest,
    licensePolicyVersion: '1.0.0',
    dependencyFingerprint: digest,
    designSystemFingerprint: digest,
    verificationPolicyVersion: '1.0.0',
    fixtureIdentity: 'spec-button',
    environmentFingerprint: digest,
    trustTier: overrides.trustTier ?? 'CONTROLLED_TRUSTED_SPECIMEN',
    gateResults: gates,
    responsiveMeasurements: [],
    accessibilityFindings: [],
    axeCoreStatus: overrides.axeCoreStatus ?? 'EXECUTED',
    manualVerificationRequired: ['Screen-reader review'],
    screenshotArtifacts,
    visualDiffs,
    visualCritique: [],
    attributionLedger,
    requiredApprovals: [],
    unresolvedIssues: [],
    verificationScope: 'Forensic verification test scope.',
    adoptionTier: 'PRODUCTION_ELIGIBLE',
    sourceRenderProvenance,
    baselineApprovals,
    publicationEligibility: {
      eligible: true,
      targetLifecycleState: 'ELIGIBLE_FOR_ADOPTION',
      passedChecks: ['all-six-gates'],
      blockingReasons: [],
      requiredApprovals: [],
      conditions: [],
    },
    limitations: ['Automated checks do not prove complete WCAG conformance.'],
  });
}

describe('Phase 11.1 — Zero-Trust Forensic Hardening & 32 New Independent Cases', () => {
  it('classifies all 8 contrasting domain form workflows without checkout collisions', () => {
    const cases: Array<{
      label: string;
      input: Parameters<typeof generateUxArchitecture>[0];
      expectedPattern: string;
      forbiddenFields?: string[];
    }> = [
      {
        label: '1. Fintech wire transfer',
        input: {
          specification: makeSpec({
            name: 'TreasuryWire',
            category: 'fintech',
            websiteType: 'dashboard',
            summary: 'Monitor balances and initiate wire transfer payment instructions.',
            reqs: ['Submit wire transfer payment instruction'],
          }),
        },
        expectedPattern: 'TRANSFER_PAYMENT',
        forbiddenFields: ['addressLine', 'postalCode'],
      },
      {
        label: '2. Treasury approval',
        input: {
          specification: makeSpec({
            name: 'TreasuryApprove',
            category: 'fintech',
            websiteType: 'dashboard',
            summary: 'Treasury approval workflow for pending exceptions.',
            reqs: ['Approve pending treasury request'],
          }),
        },
        expectedPattern: 'APPROVAL_WORKFLOW',
        forbiddenFields: ['addressLine', 'paymentRef'],
      },
      {
        label: '3. Merchant checkout',
        input: {
          specification: makeSpec({
            name: 'ShoeStore',
            category: 'ecommerce',
            websiteType: 'ecommerce-store',
            summary: 'Shopping cart, shipping address, and merchant checkout.',
            reqs: ['Complete order checkout'],
          }),
        },
        expectedPattern: 'CHECKOUT',
      },
      {
        label: '4. Ecommerce payment form',
        input: {
          specification: makeSpec({
            name: 'ShopPay',
            category: 'ecommerce',
            websiteType: 'ecommerce-store',
            summary: 'Online store order payment and delivery.',
            reqs: ['Submit payment for cart order'],
          }),
        },
        expectedPattern: 'CHECKOUT',
      },
      {
        label: '5. Invoice payment',
        input: {
          specification: makeSpec({
            name: 'APDesk',
            category: 'enterprise-saas',
            websiteType: 'web-application',
            summary: 'Accounts payable portal to submit invoice payment instructions.',
            reqs: ['Pay invoice by reference'],
          }),
        },
        expectedPattern: 'TRANSFER_PAYMENT',
        forbiddenFields: ['addressLine', 'postalCode'],
      },
      {
        label: '6. Internal expense approval',
        input: {
          specification: makeSpec({
            name: 'ExpenseDesk',
            category: 'enterprise-saas',
            websiteType: 'web-application',
            summary: 'Internal expense approval queue for team managers.',
            reqs: ['Expense approval review'],
          }),
        },
        expectedPattern: 'APPROVAL_WORKFLOW',
        forbiddenFields: ['addressLine', 'paymentRef'],
      },
      {
        label: '7. Healthcare appointment booking',
        input: {
          specification: makeSpec({
            name: 'ClinicBook',
            category: 'healthcare',
            websiteType: 'web-application',
            summary: 'Patient appointment booking and visit intake.',
            reqs: ['Schedule clinical appointment'],
          }),
        },
        expectedPattern: 'HEALTHCARE_INTAKE',
      },
      {
        label: '8. Generic multi-step submission',
        input: {
          specification: makeSpec({
            name: 'PermitPortal',
            category: 'other',
            websiteType: 'multi-step application form',
            summary: 'Generic multi-step submission wizard for permit requests.',
            reqs: ['Submit multi-step application'],
          }),
          explicitFlags: { requiresMultiStepApplication: true },
        },
        expectedPattern: 'MULTI_STEP_APPLICATION',
      },
    ];

    for (const c of cases) {
      const arch = generateUxArchitecture(c.input);
      expect(arch.forms[0]?.pattern, c.label).toBe(c.expectedPattern);
      for (const badField of c.forbiddenFields ?? []) {
        expect(
          arch.forms[0]?.fields.some((f) => f.fieldId === badField),
          `${c.label} leaked forbidden field ${badField}`,
        ).toBe(false);
      }
      expect(UxArchitectureSchema.parse(arch).architectureId).toBe(arch.architectureId);
    }
  });

  it('evaluates 32 genuinely new independent cases covering IA, journeys, state, data, dark patterns, trust, and determinism', () => {
    const results: Array<[string, boolean]> = [];
    const check = (id: string, ok: boolean) => results.push([id, ok]);

    // IND-01..03: IA route normalization, bidirectional crossLinks allowed, missing utility parent caught
    const slashDup = generateUxArchitecture({
      specification: makeSpec({
        name: 'SlashDup',
        category: 'enterprise-saas',
        websiteType: 'dashboard',
        summary: 'Trailing slash duplicate test',
        pages: [
          { name: 'Orders', route: '/orders', purpose: 'Orders' },
          { name: 'Orders Alt', route: '/ORDERS/', purpose: 'Duplicate orders' },
        ],
      }),
    });
    check(
      'IND-01-slash-dup',
      slashDup.informationArchitecture.issues.some((i) => i.code === 'IA-DUPLICATE-ROUTE'),
    );

    const biCross = generateUxArchitecture({
      specification: makeSpec({
        name: 'BiCross',
        category: 'enterprise-saas',
        websiteType: 'dashboard',
        summary: 'Bidirectional crosslinks allowed',
      }),
      explicitFlags: {
        overrideDestinations: [
          {
            id: 'A',
            title: 'Alpha',
            route: '/alpha',
            groupId: 'g',
            tier: 'PRIMARY',
            contentClassification: 'CORE_TASK',
            depth: 0,
            required: true,
            ownerArea: 'Ops',
            progressiveDisclosurePriority: 1,
            crossLinks: ['B'],
            factStatus: 'CONFIRMED',
          },
          {
            id: 'B',
            title: 'Beta',
            route: '/beta',
            groupId: 'g',
            tier: 'PRIMARY',
            contentClassification: 'CORE_TASK',
            depth: 0,
            required: true,
            ownerArea: 'Ops',
            progressiveDisclosurePriority: 1,
            crossLinks: ['A'],
            factStatus: 'CONFIRMED',
          },
        ],
      },
    });
    check(
      'IND-02-crosslink-cycle-allowed',
      !biCross.informationArchitecture.issues.some((i) => i.code === 'IA-CIRCULAR-HIERARCHY'),
    );

    const badUtilParent = generateUxArchitecture({
      specification: makeSpec({
        name: 'BadUtil',
        category: 'enterprise-saas',
        websiteType: 'dashboard',
        summary: 'Missing parent',
      }),
      explicitFlags: {
        overrideDestinations: [
          {
            id: 'UTIL',
            title: 'Help',
            route: '/help',
            groupId: 'area-ref',
            parentId: 'NOPE',
            tier: 'UTILITY',
            contentClassification: 'REFERENCE',
            depth: 1,
            required: false,
            ownerArea: 'Support',
            progressiveDisclosurePriority: 3,
            crossLinks: [],
            factStatus: 'CONFIRMED',
          },
        ],
      },
    });
    check(
      'IND-03-utility-missing-parent',
      badUtilParent.informationArchitecture.issues.some((i) => i.code === 'IA-MISSING-PARENT'),
    );

    // IND-04: 80-page valid enterprise IA succeeds cleanly
    const ent80 = generateUxArchitecture({
      specification: makeSpec({
        name: 'Enterprise80',
        category: 'enterprise-saas',
        websiteType: 'dashboard',
        summary: 'Large enterprise operations platform',
        pages: Array.from({ length: 80 }, (_, i) => ({
          name: `Module ${i + 1}`,
          route: `/modules/${i + 1}`,
          purpose: 'Operational module',
        })),
      }),
    });
    check('IND-04-enterprise-80-pages', ent80.informationArchitecture.destinations.length === 80);

    // IND-05..08: Journey graph dominance, isolated recovery, secondary branch trap, error-as-completion
    const bypass = validateJourneyGraph(
      [
        {
          stepId: 'E',
          label: 'Start',
          kind: 'ENTRY',
          requiredInformation: [],
          actor: 'USER',
          reversible: true,
          riskLevel: 'LOW',
          factStatus: 'CONFIRMED',
          requirementIds: [],
        },
        {
          stepId: 'C',
          label: 'Confirm',
          kind: 'CONFIRMATION',
          requiredInformation: [],
          actor: 'USER',
          reversible: true,
          riskLevel: 'HIGH',
          factStatus: 'CONFIRMED',
          requirementIds: [],
        },
        {
          stepId: 'D',
          label: 'Delete DB',
          kind: 'SYSTEM_EFFECT',
          requiredInformation: [],
          actor: 'SYSTEM',
          reversible: false,
          riskLevel: 'CRITICAL',
          factStatus: 'CONFIRMED',
          requirementIds: [],
        },
        {
          stepId: 'OK',
          label: 'Deleted',
          kind: 'COMPLETION',
          requiredInformation: [],
          actor: 'SYSTEM',
          reversible: true,
          riskLevel: 'LOW',
          factStatus: 'CONFIRMED',
          requirementIds: [],
        },
      ],
      [
        {
          fromStepId: 'E',
          toStepId: 'C',
          trigger: 'review',
          kind: 'PRIMARY',
          isIntentionalCycle: false,
        },
        {
          fromStepId: 'C',
          toStepId: 'D',
          trigger: 'confirm',
          kind: 'PRIMARY',
          isIntentionalCycle: false,
        },
        {
          fromStepId: 'E',
          toStepId: 'D',
          trigger: 'bypass',
          kind: 'ALTERNATIVE',
          isIntentionalCycle: false,
        },
        {
          fromStepId: 'D',
          toStepId: 'OK',
          trigger: 'done',
          kind: 'PRIMARY',
          isIntentionalCycle: false,
        },
      ],
      'J-BYPASS',
    );
    check(
      'IND-05-destructive-bypass',
      bypass.issues.some((i) => i.code === 'JRN-DESTRUCTIVE-BYPASS'),
    );

    const isoRec = validateJourneyGraph(
      [
        {
          stepId: 'E',
          label: 'Start',
          kind: 'ENTRY',
          requiredInformation: [],
          actor: 'USER',
          reversible: true,
          riskLevel: 'LOW',
          factStatus: 'CONFIRMED',
          requirementIds: [],
        },
        {
          stepId: 'R',
          label: 'Recover',
          kind: 'RECOVERY',
          requiredInformation: [],
          actor: 'USER',
          reversible: true,
          riskLevel: 'LOW',
          factStatus: 'CONFIRMED',
          requirementIds: [],
        },
        {
          stepId: 'OK',
          label: 'Done',
          kind: 'COMPLETION',
          requiredInformation: [],
          actor: 'SYSTEM',
          reversible: true,
          riskLevel: 'LOW',
          factStatus: 'CONFIRMED',
          requirementIds: [],
        },
      ],
      [
        {
          fromStepId: 'E',
          toStepId: 'OK',
          trigger: 'ok',
          kind: 'PRIMARY',
          isIntentionalCycle: false,
        },
        {
          fromStepId: 'E',
          toStepId: 'R',
          trigger: 'fail',
          kind: 'RECOVERY',
          isIntentionalCycle: false,
        },
      ],
      'J-ISOREC',
    );
    check(
      'IND-06-isolated-recovery',
      isoRec.issues.some((i) => i.code === 'JRN-ISOLATED-RECOVERY'),
    );

    const branchTrap = validateJourneyGraph(
      [
        {
          stepId: 'E',
          label: 'Start',
          kind: 'ENTRY',
          requiredInformation: [],
          actor: 'USER',
          reversible: true,
          riskLevel: 'LOW',
          factStatus: 'CONFIRMED',
          requirementIds: [],
        },
        {
          stepId: 'T1',
          label: 'Trap A',
          kind: 'INPUT',
          requiredInformation: [],
          actor: 'USER',
          reversible: true,
          riskLevel: 'LOW',
          factStatus: 'CONFIRMED',
          requirementIds: [],
        },
        {
          stepId: 'T2',
          label: 'Trap B',
          kind: 'INPUT',
          requiredInformation: [],
          actor: 'USER',
          reversible: true,
          riskLevel: 'LOW',
          factStatus: 'CONFIRMED',
          requirementIds: [],
        },
        {
          stepId: 'OK',
          label: 'Done',
          kind: 'COMPLETION',
          requiredInformation: [],
          actor: 'SYSTEM',
          reversible: true,
          riskLevel: 'LOW',
          factStatus: 'CONFIRMED',
          requirementIds: [],
        },
      ],
      [
        {
          fromStepId: 'E',
          toStepId: 'OK',
          trigger: 'happy',
          kind: 'PRIMARY',
          isIntentionalCycle: false,
        },
        {
          fromStepId: 'E',
          toStepId: 'T1',
          trigger: 'branch',
          kind: 'ALTERNATIVE',
          isIntentionalCycle: false,
        },
        {
          fromStepId: 'T1',
          toStepId: 'T2',
          trigger: 'loop',
          kind: 'ITERATIVE_CYCLE',
          isIntentionalCycle: true,
        },
        {
          fromStepId: 'T2',
          toStepId: 'T1',
          trigger: 'back',
          kind: 'ITERATIVE_CYCLE',
          isIntentionalCycle: true,
        },
      ],
      'J-TRAP',
    );
    check(
      'IND-07-secondary-branch-trap',
      branchTrap.issues.some((i) => i.code === 'JRN-UNBOUNDED-LOOP'),
    );

    const errComplete = validateJourneyGraph(
      [
        {
          stepId: 'E',
          label: 'Start',
          kind: 'ENTRY',
          requiredInformation: [],
          actor: 'USER',
          reversible: true,
          riskLevel: 'LOW',
          factStatus: 'CONFIRMED',
          requirementIds: [],
        },
        {
          stepId: 'BAD',
          label: 'Payment failed timeout',
          kind: 'COMPLETION',
          requiredInformation: [],
          actor: 'SYSTEM',
          reversible: true,
          riskLevel: 'LOW',
          factStatus: 'CONFIRMED',
          requirementIds: [],
        },
      ],
      [
        {
          fromStepId: 'E',
          toStepId: 'BAD',
          trigger: 'submit',
          kind: 'PRIMARY',
          isIntentionalCycle: false,
        },
      ],
      'J-ERRDONE',
    );
    check(
      'IND-08-error-as-completion',
      errComplete.issues.some((i) => i.code === 'JRN-ERROR-AS-COMPLETION'),
    );

    // IND-09..11: Forms — circular conditional deps, required disabled, missing target
    const advForm = generateUxArchitecture({
      specification: makeSpec({
        name: 'AdvForm',
        category: 'enterprise-saas',
        websiteType: 'web-application',
        summary: 'Form rules test',
      }),
      explicitFlags: {
        overrideForms: [
          {
            formId: 'F-ADV',
            title: 'Adversarial Form',
            pattern: 'DATA_ENTRY',
            fields: [
              {
                fieldId: 'a',
                label: 'A',
                purpose: 'Field A',
                required: true,
                inputType: 'text',
                conditionalDependsOn: 'b',
              },
              {
                fieldId: 'b',
                label: 'B',
                purpose: 'Field B',
                required: true,
                inputType: 'text',
                conditionalDependsOn: 'a',
              },
              {
                fieldId: 'c',
                label: 'C',
                purpose: 'Field C',
                required: true,
                inputType: 'text',
                disabledWhenRequired: true,
                conditionalDependsOn: 'missing',
              },
            ],
            hasServerSideValidation: true,
          },
        ],
      },
    });
    const fi = advForm.forms[0]?.issues.map((i) => i.code) ?? [];
    check('IND-09-circular-conditional', fi.includes('FRM-CIRCULAR-CONDITIONAL-DEPENDENCY'));
    check('IND-10-required-disabled', fi.includes('FRM-REQUIRED-DISABLED'));
    check('IND-11-missing-cond-target', fi.includes('FRM-MISSING-CONDITIONAL-TARGET'));

    // IND-12..17: Operation-scoped async state machine & concurrency
    check(
      'IND-12-future-token-rejected',
      !validateInteractionTransition('LOADING', 'READY', { requestToken: 9, activeToken: 2 })
        .allowed,
    );
    check(
      'IND-13-duplicate-response-rejected',
      !validateInteractionTransition('LOADING', 'READY', { isDuplicateResponse: true }).allowed,
    );
    check(
      'IND-14-post-cancel-rejected',
      !validateInteractionTransition('LOADING', 'SUCCESS', { isCancelled: true }).allowed,
    );
    check(
      'IND-15-cross-op-mismatch-rejected',
      !validateOperationTransition({
        operationId: 'op-search',
        expectedOperationId: 'op-form',
        from: 'LOADING',
        to: 'READY',
        requestToken: 2,
        activeToken: 2,
      }).allowed,
    );
    check(
      'IND-16-concurrent-ops-coexist',
      validateOperationStateSnapshot([
        { operationId: 'search', state: 'LOADING' },
        { operationId: 'form', state: 'SUCCESS' },
        { operationId: 'chart', state: 'ERROR' },
      ]).valid,
    );
    check(
      'IND-17-background-refresh-coexists',
      validateOperationStateSnapshot([
        { operationId: 'table', state: 'READY' },
        { operationId: 'table', state: 'LOADING', isBackgroundRefresh: true },
      ]).valid &&
        !validateOperationStateSnapshot([
          { operationId: 'table', state: 'SUCCESS' },
          { operationId: 'table', state: 'LOADING' },
        ]).valid,
    );

    // IND-18..22: Zero fabricated backend capabilities & unknown idempotency retry safety
    const minOps = generateUxArchitecture({
      specification: makeSpec({
        name: 'MinOps',
        category: 'enterprise-saas',
        websiteType: 'dashboard',
        summary: 'Minimal operational screen without backend declarations.',
      }),
    });
    check(
      'IND-18-no-fabricated-exact-match',
      minOps.search.backendStatus === 'UNVERIFIED' &&
        minOps.search.supportedCapabilities.length === 0,
    );
    check(
      'IND-19-no-fabricated-url-filter',
      minOps.filtering.urlOrSessionPersistence === 'SESSION_ONLY' &&
        minOps.filtering.backendStatus === 'UNVERIFIED',
    );
    check(
      'IND-20-no-fabricated-sort-scope',
      minOps.sorting.scope === 'UNVERIFIED' && minOps.sorting.backendStatus === 'UNVERIFIED',
    );
    check(
      'IND-21-no-fabricated-pagination',
      minOps.pagination.totalCountKnown === false &&
        minOps.pagination.backendStatus === 'UNVERIFIED',
    );
    check(
      'IND-22-unknown-idempotency-blocks-autoretry',
      minOps.contextSummary.idempotencyStatus === 'UNKNOWN' &&
        minOps.errorStates.find((e) => e.kind === 'NETWORK')?.autoRetryAllowed === false,
    );

    // IND-23..25: Feedback applicability, dark-pattern epistemic honesty, zero-CTA reading page
    const blog = generateUxArchitecture({
      specification: makeSpec({
        name: 'StaticBlog',
        category: 'editorial',
        websiteType: 'blog',
        summary: 'Static essays publication archive.',
        pages: [{ name: 'Essay', route: '/essay', purpose: 'Read long-form essay' }],
      }),
    });
    check(
      'IND-23-feedback-applicability',
      blog.emptyStates.every((e) => e.applicability !== undefined) &&
        blog.loadingStates.some((l) => l.applicability === 'NOT_APPLICABLE'),
    );
    check(
      'IND-24-dark-pattern-insufficient-evidence',
      blog.darkPatternChecks.find((d) => d.patternId === 'DP-05')?.status ===
        'INSUFFICIENT_EVIDENCE',
    );
    check(
      'IND-25-zero-cta-reading-page',
      !blog.pageHierarchies[0]?.blocks.some((b) => b.role === 'PRIMARY_ACTION'),
    );

    // IND-26: Short business goal (< 5 chars) no longer crashes with raw ZodError
    const shortGoal = generateUxArchitecture({
      specification: makeSpec({
        name: 'ShortApp',
        category: 'enterprise-saas',
        websiteType: 'dashboard',
        summary: 'Operational monitor',
        goals: ['Ops'],
      }),
    });
    check('IND-26-short-goal-safe', shortGoal.userJourneys[0]!.userGoal.length >= 5);

    // IND-27..30: Phase 10 Contract 50 trust gates (tampered hash, simulated approval, untrusted sandbox-less, missing attribution, shim)
    const specOps = makeSpec({
      name: 'TrustOps',
      category: 'enterprise-saas',
      websiteType: 'dashboard',
      summary: 'Operational dashboard',
    });
    const tampered = generateUxArchitecture({
      specification: specOps,
      verificationReports: [buildValidPhase10Report({ reportHash: '0'.repeat(64) })],
    });
    check(
      'IND-27-tampered-report-blocked',
      tampered.outcome === 'BLOCKED' &&
        tampered.upstreamProvenance.verifiedComponentIds.length === 0,
    );

    const simApproval = generateUxArchitecture({
      specification: specOps,
      verificationReports: [
        buildValidPhase10Report({ approvalScope: 'SIMULATED_FIXTURE_APPROVAL' }),
      ],
    });
    check(
      'IND-28-simulated-approval-not-production',
      simApproval.upstreamProvenance.verifiedComponentIds.length === 0 &&
        (simApproval.upstreamProvenance.unverifiedComponentReports?.length ?? 0) === 1,
    );

    const untrustedNoSbx = generateUxArchitecture({
      specification: specOps,
      verificationReports: [buildValidPhase10Report({ trustTier: 'UNTRUSTED_ISOLATED_REQUIRED' })],
    });
    check(
      'IND-29-untrusted-no-sandbox-excluded',
      untrustedNoSbx.upstreamProvenance.verifiedComponentIds.length === 0,
    );

    const shimRuntime = generateUxArchitecture({
      specification: specOps,
      verificationReports: [
        buildValidPhase10Report({
          runtimeKind: 'UIFORGE_COMPILED_JSX_DOM_SHIM',
          hasAttribution: false,
        }),
      ],
    });
    check(
      'IND-30-shim-no-attribution-excluded',
      shimRuntime.upstreamProvenance.verifiedComponentIds.length === 0,
    );

    // IND-31: Legitimate valid report passes all Phase 10 gates
    const goodP10 = generateUxArchitecture({
      specification: specOps,
      verificationReports: [buildValidPhase10Report({})],
    });
    check(
      'IND-31-valid-p10-accepted',
      goodP10.upstreamProvenance.verifiedComponentIds.includes('CMP-INT-BUTTON') &&
        goodP10.upstreamProvenance.attributionLedgerRefs.includes('ATT-ABCDEF012345'),
    );

    // IND-32: Property-order determinism yields identical hash & passes integrity check
    const a1 = generateUxArchitecture({
      specification: specOps,
      backendCapabilities: {
        search: { supported: true, exactMatch: true },
        sorting: { supported: true, scope: 'GLOBAL_SERVER' },
      },
    });
    const a2 = generateUxArchitecture({
      specification: specOps,
      backendCapabilities: {
        sorting: { scope: 'GLOBAL_SERVER', supported: true },
        search: { exactMatch: true, supported: true },
      },
    });
    check(
      'IND-32-property-order-determinism',
      a1.architectureId === a2.architectureId &&
        a1.architectureHash === a2.architectureHash &&
        verifyUxArchitectureIntegrity(a1).valid,
    );

    const failed = results.filter(([, ok]) => !ok).map(([id]) => id);
    console.info(
      `[UX-INDEPENDENT-EVAL] ${JSON.stringify({ total: results.length, passed: results.length - failed.length, failed })}`,
    );
    expect(results).toHaveLength(32);
    expect(failed).toEqual([]);
  });
});
