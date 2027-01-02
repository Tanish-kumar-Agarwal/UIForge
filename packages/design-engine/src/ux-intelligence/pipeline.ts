import {
  AccessibilityEngineeringReportSchema,
  FunctionalUxScoreReportSchema,
  InteractionIntelligenceReportSchema,
  UxVerificationReportSchema,
  type AccessibilityEngineeringReport,
  type FunctionalUxScoreReport,
  type InteractionIntelligenceReport,
  type UxVerificationReport,
} from '@uiforge/contracts';
import { assertNoDangerousKeysUx, uxSha256 } from '../ux-architecture/normalizer.js';
import { buildAccessibilityEngineeringReport } from './accessibility-engineering.js';
import { buildFunctionalUxScoreReport } from './functional-ux-scorer.js';
import { buildInteractionIntelligenceReport } from './interaction-intelligence.js';
import { buildUxVerificationReport } from './ux-verification-planner.js';
import type { Phase11PipelineInput } from './types.js';

export interface Phase11IntelligenceBundle {
  interactionReport: InteractionIntelligenceReport;
  accessibilityReport: AccessibilityEngineeringReport;
  verificationReport: UxVerificationReport;
  functionalUxScoreReport: FunctionalUxScoreReport;
  markdownSummary: string;
}

function verifyByHash<T extends { reportId: string; reportHash: string }>(
  raw: unknown,
  schema: {
    safeParse(
      v: unknown,
    ):
      | { success: true; data: T }
      | { success: false; error: { issues: Array<{ message: string }> } };
  },
  prefix: string,
  semanticCheck?: (data: T) => string | undefined,
): { valid: boolean; reason?: string } {
  try {
    assertNoDangerousKeysUx(raw);
  } catch (err) {
    return { valid: false, reason: `Unsafe payload key rejected: ${(err as Error).message}` };
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    return {
      valid: false,
      reason: `Schema invalid: ${parsed.error.issues[0]?.message ?? 'malformed'}`,
    };
  }
  const { reportId, reportHash, ...body } = parsed.data;
  const expectedHash = uxSha256(body);
  if (expectedHash !== reportHash) {
    return { valid: false, reason: `${prefix} reportHash mismatch (tampered payload).` };
  }
  const expectedId = `${prefix}-${expectedHash.slice(0, 12).toUpperCase()}`;
  if (expectedId !== reportId) {
    return { valid: false, reason: `${prefix} reportId '${reportId}' !== '${expectedId}'.` };
  }
  if (semanticCheck) {
    const semErr = semanticCheck(parsed.data);
    if (semErr) return { valid: false, reason: `${prefix} semantic inconsistency: ${semErr}` };
  }
  return { valid: true };
}

export const verifyInteractionReportIntegrity = (raw: unknown) =>
  verifyByHash(raw, InteractionIntelligenceReportSchema, 'IXR', (r) => {
    if (r.failedCount > r.interactions.length) {
      return `failedCount (${r.failedCount}) > interactions.length (${r.interactions.length}).`;
    }
    return undefined;
  });

export const verifyAccessibilityReportIntegrity = (raw: unknown) =>
  verifyByHash(raw, AccessibilityEngineeringReportSchema, 'A11YR');

export const verifyUxVerificationReportIntegrity = (raw: unknown) =>
  verifyByHash(raw, UxVerificationReportSchema, 'UXVR', (r) => {
    const pending = r.manualReviewPacket.filter((m) => m.status === 'PENDING').length;
    const passed = r.manualReviewPacket.filter((m) => m.status === 'PASSED').length;
    const failed = r.manualReviewPacket.filter((m) => m.status === 'FAILED').length;
    const blocked = r.manualReviewPacket.filter((m) => m.status === 'BLOCKED').length;
    const needsRetest = r.manualReviewPacket.filter((m) => m.status === 'NEEDS_RETEST').length;
    if (
      r.manualReviewSummary.pending !== pending ||
      r.manualReviewSummary.passed !== passed ||
      r.manualReviewSummary.failed !== failed ||
      r.manualReviewSummary.blocked !== blocked ||
      r.manualReviewSummary.needsRetest !== needsRetest
    ) {
      return 'manualReviewSummary counts do not match manualReviewPacket entries.';
    }
    return undefined;
  });

export const verifyFunctionalUxScoreIntegrity = (raw: unknown) =>
  verifyByHash(raw, FunctionalUxScoreReportSchema, 'FUXR', (r) => {
    const weightSum = r.dimensions.reduce((s, d) => s + d.weight, 0);
    if (Math.abs(weightSum - 1) > 1e-6) {
      return `dimension weights sum to ${weightSum}, expected 1.0.`;
    }
    for (const d of r.dimensions) {
      if (d.numerator > d.denominator) {
        return `dimension ${d.dimension} numerator (${d.numerator}) > denominator (${d.denominator}).`;
      }
    }
    if (
      r.combinedCompletionGate.passed &&
      (r.nonCompensableBlockers.length > 0 || !r.combinedCompletionGate.manualA11yVerified)
    ) {
      return 'combinedCompletionGate.passed=true contradicts active blockers or pending manual review.';
    }
    return undefined;
  });

export function renderPhase11IntelligenceReport(bundle: Phase11IntelligenceBundle): string {
  const {
    interactionReport: ix,
    accessibilityReport: a11y,
    verificationReport: vr,
    functionalUxScoreReport: fux,
  } = bundle;
  return [
    `# Phase 11.2–11.5 UX & Accessibility Intelligence Report`,
    '',
    `- **Interaction Report:** \`${ix.reportId}\` (\`${ix.status}\`, verified=${ix.runtimeVerifiedCount}, conceptual=${ix.conceptualOnlyCount}, failed=${ix.failedCount})`,
    `- **Accessibility Report:** \`${a11y.reportId}\` (\`${a11y.overallStatus}\`, WCAG conformance claimed: \`false\`)`,
    `- **Verification Report:** \`${vr.reportId}\` (\`${vr.status}\`, axe scans=${vr.axeVerificationSummary.scansExecuted}, manual pending=${vr.manualReviewSummary.pending})`,
    `- **Functional UX Score:** \`${fux.reportId}\` (arch=${fux.architecturalCompletenessScore}/100, runtime=${fux.runtimeFunctionalQualityScore ?? 'UNVERIFIED'}, confirmedSubset=${fux.confirmedSubsetScore ?? 'UNVERIFIED'}, releaseStatus=\`${fux.releaseStatus}\`)`,
    `- **Combined Completion Gate:** \`${fux.combinedCompletionGate.passed ? 'PASSED' : 'INCOMPLETE/BLOCKED'}\``,
    ...fux.combinedCompletionGate.blockingReasons.map((r) => `  - Blocker: ${r}`),
    '',
    `> ${fux.integrityNote}`,
  ].join('\n');
}

export function runPhase11UxIntelligence(input: Phase11PipelineInput): Phase11IntelligenceBundle {
  const interactionReport = buildInteractionIntelligenceReport(input);
  const accessibilityReport = buildAccessibilityEngineeringReport(input, interactionReport);
  const verificationReport = buildUxVerificationReport(
    input,
    interactionReport,
    accessibilityReport,
  );
  const functionalUxScoreReport = buildFunctionalUxScoreReport(
    input,
    interactionReport,
    accessibilityReport,
    verificationReport,
  );
  const bundle: Phase11IntelligenceBundle = {
    interactionReport,
    accessibilityReport,
    verificationReport,
    functionalUxScoreReport,
    markdownSummary: '',
  };
  bundle.markdownSummary = renderPhase11IntelligenceReport(bundle);
  return bundle;
}

export class Phase11UxIntelligenceEngine {
  evaluate(input: Phase11PipelineInput): Phase11IntelligenceBundle {
    return runPhase11UxIntelligence(input);
  }
}
