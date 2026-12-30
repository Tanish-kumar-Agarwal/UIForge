import {
  DesignDecisionRecordSchema,
  ErrorCategory,
  ErrorCode,
  ProductSpecificationSchema,
  UIForgeError,
  type DecisionEligibilityResult,
  type DesignDecisionRecord,
} from '@uiforge/contracts';
import type { EvaluateDecisionEligibilityOptions } from './types.js';
import { dedupeStrings, sha256 } from './utils.js';

const DARK_PROHIBITED_REGEX =
  /\b(?:no|never|neither|avoid|forbid|prohibit|exclude|without|ban|do\s+not|don'?t)\b[^|.]{0,30}\bdark(?:\s+mode|\s+theme)?\b|\bdark(?:\s+mode|\s+theme)?\s+(?:is\s+)?(?:prohibited|forbidden|banned|excluded|disallowed|not\s+allowed)\b/i;

const LIGHT_PROHIBITED_REGEX =
  /\b(?:no|never|neither|avoid|forbid|prohibit|exclude|without|ban|do\s+not|don'?t)\b[^|.]{0,30}\blight(?:\s+mode|\s+theme)?\b|\blight(?:\s+mode|\s+theme)?\s+(?:is\s+)?(?:prohibited|forbidden|banned|excluded|disallowed|not\s+allowed)\b/i;

const MOTION_PROHIBITED_REGEX =
  /\b(?:(?:no|never|avoid|zero|disable|without|forbid|prohibit|ban)\s+(?:any\s+)?(?:animations?|motion)|static\s+(?:ui|interface)\s+only|(?:animations?|motion)\s+(?:is\s+)?(?:prohibited|forbidden|banned|disabled|not\s+allowed)|0ms\s+only)\b/i;

function computeDecisionRecordHash(
  record: Omit<DesignDecisionRecord, 'decisionId' | 'decisionHash'>,
): string {
  return sha256(record);
}

/**
 * Verifies canonical Contract 37 SHA-256 tamper-evidence without importing @uiforge/design-engine
 * (preserving strict ADR-002 Level 2 DAG purity).
 * Note: SHA-256 detects accidental/casual tampering only; it is NOT cryptographic authentication.
 */
export function verifyDecisionHash(raw: unknown): {
  valid: boolean;
  decision?: DesignDecisionRecord;
  reason?: string;
} {
  const parsed = DesignDecisionRecordSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      valid: false,
      reason: `Contract 37 schema validation failed: ${parsed.error.issues[0]?.message ?? 'invalid structure'}`,
    };
  }
  const { decisionId, decisionHash, ...body } = parsed.data;
  const recomputed = computeDecisionRecordHash(body);
  if (recomputed !== decisionHash) {
    return {
      valid: false,
      reason: 'DesignDecisionRecord SHA-256 hash mismatch (payload modified after creation).',
    };
  }
  const expectedId = `DDR-${recomputed.slice(0, 12).toUpperCase()}`;
  if (expectedId !== decisionId) {
    return {
      valid: false,
      reason: `DesignDecisionRecord decisionId '${decisionId}' does not match hash prefix '${expectedId}'.`,
    };
  }
  return { valid: true, decision: parsed.data };
}

function extractProhibitedThemes(
  decision: DesignDecisionRecord,
  options: EvaluateDecisionEligibilityOptions,
): Array<'LIGHT' | 'DARK'> {
  const corpus: string[] = [...decision.constraintsAndAssumptions.preservedExclusions];
  if (options.sourceSpecification) {
    corpus.push(options.sourceSpecification.productContext.originalUserIntent);
    for (const item of options.sourceSpecification.visualConstraints.items) {
      if (item.statement) {
        corpus.push(item.statement);
      }
    }
  }
  const prohibited: Array<'LIGHT' | 'DARK'> = [];
  if (corpus.some((line) => DARK_PROHIBITED_REGEX.test(line))) prohibited.push('DARK');
  if (corpus.some((line) => LIGHT_PROHIBITED_REGEX.test(line))) prohibited.push('LIGHT');
  return prohibited;
}

function extractZeroMotionEnforced(
  decision: DesignDecisionRecord,
  options: EvaluateDecisionEligibilityOptions,
): boolean {
  const corpus: string[] = [...decision.constraintsAndAssumptions.preservedExclusions];
  if (options.sourceSpecification) {
    corpus.push(options.sourceSpecification.productContext.originalUserIntent);
    for (const item of options.sourceSpecification.visualConstraints.items) {
      corpus.push(item.statement);
    }
  }
  return corpus.some((line) => MOTION_PROHIBITED_REGEX.test(line));
}

/**
 * Evaluates whether a Phase 08 DesignDecisionRecord is eligible to produce
 * implementation-ready design tokens. Never approves tampered, stale,
 * contradictory, NO_SELECTION_*, or conditionally accepted DDRs with unresolved
 * mandatory constraints or approvals.
 */
const TRIVIAL_VERIFICATION_REGEX =
  /^(?:ok|okay|yes|yep|sure|done|pass|passed|approved|verified|confirmed|fine|looks\s+good|lgtm|n\/a|na|none|tbd|todo|checked|good)\.?$/i;

function isSubstantiveVerificationNote(note: unknown): boolean {
  if (typeof note !== 'string') return false;
  const trimmed = note.trim();
  if (trimmed.length < 15) return false;
  if (TRIVIAL_VERIFICATION_REGEX.test(trimmed)) return false;
  return true;
}

/**
 * Evaluates whether a Phase 08 DesignDecisionRecord is eligible to produce
 * implementation-ready design tokens. Never approves tampered, stale,
 * internally inconsistent, contradictory, NO_SELECTION_*, or conditionally
 * accepted DDRs with unresolved approvals or unverified mandatory constraints.
 */
export function evaluateDecisionEligibility(
  rawDecision: unknown,
  options: EvaluateDecisionEligibilityOptions = {},
): DecisionEligibilityResult {
  const blockingReasons: string[] = [];
  const warnings: string[] = [];

  const hashCheck = verifyDecisionHash(rawDecision);
  if (!hashCheck.valid || !hashCheck.decision) {
    return {
      eligible: false,
      readinessStatus: 'BLOCKED',
      integrityValid: false,
      blockingReasons: [hashCheck.reason ?? 'Invalid DesignDecisionRecord.'],
      warnings: [],
      prohibitedThemeModes: [],
      zeroMotionEnforced: false,
      brownfieldPreservationRequired: false,
    };
  }

  const decision = hashCheck.decision;
  const prohibitedThemeModes = extractProhibitedThemes(decision, options);
  const zeroMotionEnforced = extractZeroMotionEnforced(decision, options);
  const brownfieldPreservationRequired =
    decision.constraintsAndAssumptions.brownfieldPreservationRequired;

  // 1. Outcome gate & internal record parity (blocks re-hashed contradictory DDRs)
  if (decision.outcome !== decision.evaluation.outcome) {
    blockingReasons.push(
      `Inconsistent decision outcome: record outcome '${decision.outcome}' does not match evaluation.outcome '${decision.evaluation.outcome}'.`,
    );
  }
  if (decision.selectedCandidateId !== decision.evaluation.selectedCandidateId) {
    blockingReasons.push(
      `Inconsistent selectedCandidateId: record '${decision.selectedCandidateId ?? 'none'}' does not match evaluation '${decision.evaluation.selectedCandidateId ?? 'none'}'.`,
    );
  }
  if (!decision.outcome.startsWith('SELECTED')) {
    blockingReasons.push(
      `Decision outcome '${decision.outcome}' did not select a viable direction; implementation-ready tokens are blocked.`,
    );
  }
  if (!decision.selectedCandidateId || decision.selectedDirectionIds.length === 0) {
    blockingReasons.push('Decision record is missing selectedCandidateId or selectedDirectionIds.');
  }

  // 2. Selected candidate hard constraints (VIOLATED or UNVERIFIED) and direction parity
  const selectedEval = decision.evaluation.evaluations.find(
    (e) => e.candidateId === decision.selectedCandidateId,
  );
  if (decision.selectedCandidateId && !selectedEval) {
    blockingReasons.push(
      `Selected candidate '${decision.selectedCandidateId}' is absent from evaluation results.`,
    );
  }
  if (selectedEval) {
    const expectedDirIds = [
      selectedEval.primaryDirectionId,
      ...(selectedEval.secondaryDirectionId ? [selectedEval.secondaryDirectionId] : []),
    ];
    const actualDirsMatch =
      decision.selectedDirectionIds.length === expectedDirIds.length &&
      decision.selectedDirectionIds.every((id, idx) => id === expectedDirIds[idx]);
    if (!actualDirsMatch) {
      blockingReasons.push(
        `Inconsistent selectedDirectionIds: record claims [${decision.selectedDirectionIds.join(', ')}] while selected evaluation evaluated [${expectedDirIds.join(', ')}].`,
      );
    }
    if (!selectedEval.eligible) {
      blockingReasons.push(
        `Selected candidate '${selectedEval.candidateId}' is marked ineligible.`,
      );
    }
    for (const hc of selectedEval.hardConstraints) {
      if (!hc.passed || hc.verificationStatus === 'VIOLATED') {
        blockingReasons.push(
          `Hard constraint '${hc.constraintId}' failed on selected candidate: ${hc.evidence}`,
        );
      } else if (hc.verificationStatus === 'UNVERIFIED') {
        warnings.push(
          `Hard constraint '${hc.constraintId}' is UNVERIFIED on selected candidate: ${hc.evidence}`,
        );
      }
    }
  }

  // 3. Unverified mandatory rules gate (rejects trivial/forged placeholder strings)
  const unverifiedRules = decision.constraintsAndAssumptions.unverifiedMandatoryRules ?? [];
  const verifiedMap = options.verifiedMandatoryRules ?? {};
  const stillUnverified: string[] = [];
  const rejectedEvidence: string[] = [];
  for (const rule of unverifiedRules) {
    const note = verifiedMap[rule];
    if (typeof note === 'string' && isSubstantiveVerificationNote(note)) {
      warnings.push(
        `Mandatory rule '${rule}' marked externally verified (caller-supplied, not cryptographically attested): ${note.trim()}`,
      );
    } else {
      if (typeof note === 'string' && note.trim().length > 0) {
        rejectedEvidence.push(rule);
      }
      stillUnverified.push(rule);
    }
  }
  if (rejectedEvidence.length > 0) {
    blockingReasons.push(
      `Insufficient or placeholder verification evidence rejected for mandatory rule(s): ${rejectedEvidence.join(' | ')} (minimum 15 descriptive characters required).`,
    );
  }
  if (stillUnverified.length > 0) {
    blockingReasons.push(
      `Unverified mandatory constraint(s) remain unresolved (${stillUnverified.length}): ${stillUnverified.join(' | ')}`,
    );
  }
  if (
    stillUnverified.length === 0 &&
    unverifiedRules.length === 0 &&
    selectedEval?.hardConstraints.some((hc) => hc.verificationStatus === 'UNVERIFIED')
  ) {
    blockingReasons.push(
      'Selected candidate contains UNVERIFIED hard constraint(s) without itemized verification evidence.',
    );
  }

  // 4. Conditional approval gate (ignores empty/trivial approval entries)
  if (decision.outcome === 'SELECTED_WITH_CONDITIONS' && decision.requiredApprovals.length > 0) {
    const approvedSet = new Set(
      (options.approvedConditions ?? [])
        .map((s) => s.trim().toLowerCase())
        .filter((s) => s.length >= 3 && !TRIVIAL_VERIFICATION_REGEX.test(s)),
    );
    const missingApprovals = decision.requiredApprovals.filter(
      (req) => !approvedSet.has(req.trim().toLowerCase()),
    );
    if (missingApprovals.length > 0) {
      blockingReasons.push(
        `Conditional decision has ${missingApprovals.length} unresolved approval requirement(s): ${missingApprovals.join(' | ')}`,
      );
    }
  }

  // 5. Optional source ProductSpecification staleness & contradiction checks
  if (options.sourceSpecification !== undefined) {
    const parsedSpec = ProductSpecificationSchema.safeParse(options.sourceSpecification);
    if (!parsedSpec.success) {
      blockingReasons.push(
        `Supplied sourceSpecification failed Contract 31 validation: ${parsedSpec.error.issues[0]?.message ?? 'invalid schema'}`,
      );
    } else {
      const spec = parsedSpec.data;
      if (spec.revision !== decision.provenance.specificationRevision) {
        blockingReasons.push(
          `Stale decision: DDR provenance specificationRevision (${decision.provenance.specificationRevision}) does not match current specification revision (${spec.revision}).`,
        );
      }
      const specHash = sha256(spec);
      if (specHash !== decision.provenance.specificationHash) {
        blockingReasons.push(
          'Stale or mismatched decision: sourceSpecification SHA-256 hash does not match DDR provenance.specificationHash.',
        );
      }
      if (spec.readiness.status === 'BLOCKED') {
        blockingReasons.push('Source ProductSpecification readiness status is BLOCKED.');
      } else if (spec.readiness.blockingCount > 0) {
        blockingReasons.push(
          `Source ProductSpecification has ${spec.readiness.blockingCount} unresolved blocking requirement item(s) (status='${spec.readiness.status}').`,
        );
      }
      const criticalConflicts = spec.openQuestions.conflicts.filter(
        (c) => c.impact === 'CRITICAL' || c.impact === 'HIGH',
      );
      if (criticalConflicts.length > 0) {
        blockingReasons.push(
          `Source ProductSpecification contains ${criticalConflicts.length} unresolved CRITICAL/HIGH conflict(s).`,
        );
      }
    }
  }

  const eligible = blockingReasons.length === 0;
  return {
    eligible,
    readinessStatus: eligible ? 'IMPLEMENTATION_READY' : 'BLOCKED',
    integrityValid: true,
    outcome: decision.outcome,
    blockingReasons: dedupeStrings(blockingReasons),
    warnings: dedupeStrings(warnings),
    prohibitedThemeModes,
    zeroMotionEnforced,
    brownfieldPreservationRequired,
  };
}

/**
 * Throws a typed UIForgeError when a decision record is ineligible for
 * implementation-ready token architecture generation.
 */
export function assertDecisionEligible(
  decision: unknown,
  eligibility: DecisionEligibilityResult,
): asserts decision is DesignDecisionRecord {
  if (!eligibility.integrityValid) {
    throw new UIForgeError({
      code: ErrorCode.ERR_SECURITY_TOKEN_TAMPERED,
      category: ErrorCategory.SECURITY,
      message: `DesignDecisionRecord integrity check failed: ${eligibility.blockingReasons.join('; ')}`,
      remediationHint:
        'Re-run Phase 08 selectDirectionAndRecordDecision() to regenerate an untampered Contract 37 record.',
    });
  }
  if (!eligibility.eligible) {
    const isApprovalIssue = eligibility.blockingReasons.some(
      (r) =>
        r.includes('approval') || r.includes('Unverified mandatory') || r.includes('UNVERIFIED'),
    );
    throw new UIForgeError({
      code: isApprovalIssue
        ? ErrorCode.ERR_SECURITY_APPROVAL_REQUIRED
        : ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
      category: isApprovalIssue ? ErrorCategory.SECURITY : ErrorCategory.VALIDATION,
      message: `DesignDecisionRecord is blocked from generating implementation-ready tokens: ${eligibility.blockingReasons.join('; ')}`,
      remediationHint:
        'Resolve all blocking conflicts, approvals, and unverified mandatory constraints, or pass allowArchitecturalPreview: true for non-implementation exploration.',
    });
  }
}
