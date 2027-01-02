import {
  UxArchitectureSchema,
  type UxArchitecture,
  type UxArchitectureTargetId,
} from '@uiforge/contracts';
import { deepFreeze } from '../design-context/shared.js';
import {
  buildAccessibilityPolicies,
  evaluateDarkPatterns,
  evaluateUxHardConstraints,
} from './checks.js';
import {
  buildFilterArchitecture,
  buildPaginationArchitecture,
  buildSearchArchitecture,
  buildSortArchitecture,
} from './data-interaction.js';
import { evaluateUxArchitecture } from './evaluator.js';
import {
  buildConfirmationPolicies,
  buildEmptyStates,
  buildErrorStates,
  buildLoadingStates,
} from './feedback-states.js';
import { buildFormsAndValidation } from './forms-validation.js';
import { buildInformationArchitecture } from './information-architecture.js';
import { buildUserJourneys } from './journeys.js';
import { buildNavigationArchitecture } from './navigation.js';
import { normalizeUxArchitectureInput, uxSha256 } from './normalizer.js';
import { buildPageHierarchies } from './page-hierarchy.js';
import { buildInteractionStateModel } from './state-model.js';
import { UX_ENGINE_VERSION, type UxArchitectureInput } from './types.js';

/**
 * Computes canonical tamper-evidence SHA-256 digest over all deterministic UX architecture content
 * (excludes `architectureId`, `architectureHash`, and volatile display timestamps).
 * NOTE: Tamper-evidence ONLY — NOT cryptographic authentication or digital signature.
 */
export function computeUxArchitectureHash(
  payload: Omit<UxArchitecture, 'architectureId' | 'architectureHash'>,
): string {
  return uxSha256(payload);
}

/**
 * Verifies Contract 51 schema validity and SHA-256 tamper-evidence integrity of a `UxArchitecture`.
 */
export function verifyUxArchitectureIntegrity(raw: unknown): {
  valid: boolean;
  reason?: string;
} {
  const parsed = UxArchitectureSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      valid: false,
      reason: `Schema validation failed: ${parsed.error.issues[0]?.message ?? 'invalid UxArchitecture'}`,
    };
  }
  const { architectureId, architectureHash, ...body } = parsed.data;
  const expectedHash = computeUxArchitectureHash(body);
  if (expectedHash !== architectureHash) {
    return {
      valid: false,
      reason: 'UxArchitecture content hash mismatch (payload modified after generation).',
    };
  }
  const expectedId = `UXA-${expectedHash.slice(0, 12).toUpperCase()}`;
  if (expectedId !== architectureId) {
    return {
      valid: false,
      reason: `UxArchitecture ID '${architectureId}' does not match hash prefix '${expectedId}'.`,
    };
  }
  return { valid: true };
}

/**
 * Generates a complete, deterministic, immutable Contract 51 `UxArchitecture` covering
 * all 14 mandatory targets (PH11.1-01 through PH11.1-14) with cross-phase traceability.
 */
export function generateUxArchitecture(input: UxArchitectureInput): UxArchitecture {
  const ctx = normalizeUxArchitectureInput(input);
  const informationArchitecture = buildInformationArchitecture(ctx);
  const navigation = buildNavigationArchitecture(ctx, informationArchitecture);
  const pageHierarchies = buildPageHierarchies(ctx, informationArchitecture);
  const userJourneys = buildUserJourneys(ctx, informationArchitecture);
  const forms = buildFormsAndValidation(ctx);
  const emptyStates = buildEmptyStates(ctx);
  const errorStates = buildErrorStates(ctx);
  const loadingStates = buildLoadingStates(ctx);
  const confirmations = buildConfirmationPolicies(ctx);
  const search = buildSearchArchitecture(ctx);
  const filtering = buildFilterArchitecture(ctx);
  const sorting = buildSortArchitecture(ctx);
  const pagination = buildPaginationArchitecture(ctx);
  const interactionStateModel = buildInteractionStateModel();
  const accessibilityPolicies = buildAccessibilityPolicies(ctx);
  const darkPatternChecks = evaluateDarkPatterns(ctx, confirmations);

  const hardConstraints = evaluateUxHardConstraints({
    ctx,
    ia: informationArchitecture,
    navigation,
    pageHierarchies,
    journeys: userJourneys,
    forms,
    confirmations,
    search,
    filtering,
    sorting,
    pagination,
    darkPatterns: darkPatternChecks,
  });

  const { evaluation, outcome } = evaluateUxArchitecture({
    ctx,
    ia: informationArchitecture,
    navigation,
    pageHierarchies,
    journeys: userJourneys,
    forms,
    emptyStates,
    errorStates,
    loadingStates,
    confirmations,
    search,
    filtering,
    sorting,
    pagination,
    hardConstraints,
  });

  const targetCoverage: Record<
    UxArchitectureTargetId,
    {
      status: 'GENERATED' | 'NOT_APPLICABLE_WITH_JUSTIFICATION' | 'CLARIFICATION_REQUIRED';
      summary: string;
    }
  > = {
    'PH11.1-01': {
      status: ctx.hasMinimalContext ? 'CLARIFICATION_REQUIRED' : 'GENERATED',
      summary: `Model '${informationArchitecture.selectedModel}' across ${informationArchitecture.destinations.length} destination(s).`,
    },
    'PH11.1-02': {
      status: 'GENERATED',
      summary: `Selected minimal patterns: ${navigation.selectedPatterns.join(', ')}.`,
    },
    'PH11.1-03': {
      status: 'GENERATED',
      summary: `Built task-driven hierarchy for ${pageHierarchies.length} page(s).`,
    },
    'PH11.1-04': {
      status: ctx.hasMinimalContext ? 'CLARIFICATION_REQUIRED' : 'GENERATED',
      summary: `Modelled ${userJourneys.length} bounded user journey graph(s).`,
    },
    'PH11.1-05':
      forms.length > 0
        ? {
            status: 'GENERATED',
            summary: `Architected ${forms.length} form(s) with 11-state field model.`,
          }
        : {
            status: 'NOT_APPLICABLE_WITH_JUSTIFICATION',
            summary: `Posture '${ctx.posture}' has no transactional input forms in current specification.`,
          },
    'PH11.1-06':
      forms.length > 0
        ? {
            status: 'GENERATED',
            summary: `Attached ${forms.reduce((n, f) => n + f.validationRules.length, 0)} validation rule(s) with server-side note.`,
          }
        : {
            status: 'NOT_APPLICABLE_WITH_JUSTIFICATION',
            summary: 'No forms present; form validation rules not applicable.',
          },
    'PH11.1-07': {
      status: 'GENERATED',
      summary: `Defined ${emptyStates.length} distinct empty-state policy(ies).`,
    },
    'PH11.1-08': {
      status: 'GENERATED',
      summary: `Defined ${errorStates.length} scoped error-recovery policy(ies).`,
    },
    'PH11.1-09': {
      status: 'GENERATED',
      summary: `Defined ${loadingStates.length} loading-feedback policy(ies).`,
    },
    'PH11.1-10': {
      status: 'GENERATED',
      summary: `Defined ${confirmations.length} risk-proportional confirmation policy(ies).`,
    },
    'PH11.1-11': search.applicable
      ? {
          status: 'GENERATED',
          summary: `Search scopes: ${search.scopes.join(', ')} (${search.submissionMode}).`,
        }
      : {
          status: 'NOT_APPLICABLE_WITH_JUSTIFICATION',
          summary: search.inapplicabilityJustification ?? 'Not applicable.',
        },
    'PH11.1-12': filtering.applicable
      ? {
          status: 'GENERATED',
          summary: `Filter mode: ${filtering.applyMode} (${filtering.filterTypes.join(', ')}).`,
        }
      : {
          status: 'NOT_APPLICABLE_WITH_JUSTIFICATION',
          summary: filtering.inapplicabilityJustification ?? 'Not applicable.',
        },
    'PH11.1-13': sorting.applicable
      ? {
          status: 'GENERATED',
          summary: `Sort scope: ${sorting.scope} (${sorting.supportedModes.join(', ')}).`,
        }
      : {
          status: 'NOT_APPLICABLE_WITH_JUSTIFICATION',
          summary: sorting.inapplicabilityJustification ?? 'Not applicable.',
        },
    'PH11.1-14': pagination.applicable
      ? {
          status: 'GENERATED',
          summary: `Strategy: ${pagination.strategy} (totalCountKnown=${pagination.totalCountKnown}).`,
        }
      : {
          status: 'NOT_APPLICABLE_WITH_JUSTIFICATION',
          summary: pagination.inapplicabilityJustification ?? 'Not applicable.',
        },
  };

  const designIntegrationNotes: string[] = [
    ...(ctx.designDecisionRecord
      ? [
          `Honors Phase 08 DDR '${ctx.designDecisionRecord.decisionId}' directions: ${ctx.designDecisionRecord.selectedDirectionIds.join(', ')}.`,
        ]
      : ['No Phase 08 DesignDecisionRecord supplied; visual direction coupling remains deferred.']),
    ...(ctx.typographySystem
      ? [
          `Uses Phase 09 typography scale ratio ${ctx.typographySystem.typeScale.ratioFactor} while preserving sequential semantic h1-h6 order.`,
        ]
      : []),
    ...(ctx.motionSystem || ctx.reducedMotionMode !== 'STANDARD'
      ? [
          `Motion policy '${ctx.reducedMotionMode}' overrides animated skeletons/spinners with static status indicators.`,
        ]
      : []),
    'SHORYA balance rule: UX clarity and task completion strictly override decorative heroes, card clutter, or gratuitous motion.',
  ];

  const localizationRules: string[] = [
    `Active direction mode: '${ctx.direction}'; locales: ${ctx.locales.join(', ')}.`,
    'Use CSS logical properties (margin-inline, padding-inline, inset-inline) and avoid fixed English text-width assumptions.',
    'Format dates, numbers, and currencies via locale-aware Intl APIs; use Intl.Collator for alphabetical sorting.',
    'Do not enforce US-centric regex assumptions on names, addresses, phones, or postal codes.',
  ];

  const body: Omit<UxArchitecture, 'architectureId' | 'architectureHash'> = {
    $schema: 'https://schemas.uiforge.dev/v1/ux-architecture.json',
    contractVersion: '1.0.0',
    engineVersion: UX_ENGINE_VERSION,
    productName: ctx.productName,
    engagementMode: ctx.engagementMode,
    outcome,
    contextSummary: {
      domainLabel: ctx.domainLabel,
      posture: ctx.posture,
      riskProfile: ctx.riskProfile,
      taskFrequency: ctx.taskFrequency,
      expertiseLevel: ctx.expertiseLevel,
      deviceProfile: ctx.deviceProfile,
      direction: ctx.direction,
      locales: [...ctx.locales],
      reducedMotionMode: ctx.reducedMotionMode,
      connectivityProfile: ctx.connectivityProfile,
      idempotencyStatus: ctx.idempotencyStatus,
      explicitExclusions: [...ctx.explicitExclusions],
      preservedBrownfieldRoutes: [...ctx.preservedBrownfieldRoutes],
    },
    upstreamProvenance: {
      specificationRevision: ctx.spec.revision,
      ...(ctx.specificationHash ? { specificationHash: ctx.specificationHash } : {}),
      projectAnalysisStatus: ctx.projectAnalysis?.analysis.status ?? 'NONE',
      ...(ctx.designDecisionRecord ? { ddrDecisionId: ctx.designDecisionRecord.decisionId } : {}),
      ...(ctx.designDecisionRecord
        ? { ddrDecisionHash: ctx.designDecisionRecord.decisionHash }
        : {}),
      selectedDirectionIds: [...ctx.selectedDirectionIds],
      designSystemRefs: [...ctx.designSystemRefs],
      componentCapabilityRefs: [...ctx.componentCapabilityRefs],
      verifiedComponentIds: [...ctx.verifiedComponentIds],
      conceptualOnlyComponentIds: [...ctx.conceptualOnlyComponentIds],
      ...(ctx.unverifiedComponentReports.length > 0
        ? { unverifiedComponentReports: [...ctx.unverifiedComponentReports] }
        : {}),
      unavailableComponentGaps: [...ctx.unavailableComponentGaps],
      attributionLedgerRefs: [...ctx.attributionLedgerRefs],
    },
    targetCoverage,
    informationArchitecture,
    navigation,
    pageHierarchies,
    userJourneys,
    forms,
    emptyStates,
    errorStates,
    loadingStates,
    confirmations,
    search,
    filtering,
    sorting,
    pagination,
    interactionStateModel,
    accessibilityPolicies,
    darkPatternChecks,
    designIntegrationNotes,
    localizationRules,
    evaluation,
    alternatives: informationArchitecture.alternativeModels.map((a) => ({
      area: 'information-architecture',
      alternative: a.model,
      reasonNotSelected: a.tradeoff,
    })),
    assumptions: [...ctx.assumptions],
    unresolvedQuestions: [...ctx.unresolvedQuestions],
    requiredApprovals: [...ctx.requiredApprovals],
    evidence: [
      ...informationArchitecture.evidence,
      ...navigation.evidence,
      ...accessibilityPolicies.slice(0, 4),
    ],
    limitations: [
      'UX architecture specifications are deterministic structural rules — NOT executable UI components or runtime browser conformance proof.',
      'Heuristic evaluation scores NEVER substitute for empirical human usability testing or task-success studies.',
      'Client-side navigation hiding and form validation NEVER enforce backend authorization or security trust boundaries.',
      'Conceptual component descriptors referenced here are NOT certified production implementations unless backed by verified Phase 10 reports.',
    ],
    integrityNote:
      'SHA-256 architectureHash provides tamper-evidence only (detects drift or unhashed edits) — NOT cryptographic authentication or digital signature.',
  };

  const architectureHash = computeUxArchitectureHash(body);
  const architectureId = `UXA-${architectureHash.slice(0, 12).toUpperCase()}`;
  const parsed = UxArchitectureSchema.parse({
    architectureId,
    architectureHash,
    ...body,
  });
  return deepFreeze(parsed) as UxArchitecture;
}

export function renderUxArchitectureReport(arch: UxArchitecture): string {
  const lines: string[] = [
    `# UX Architecture Report — ${arch.productName}`,
    '',
    `- **Architecture ID:** \`${arch.architectureId}\``,
    `- **Outcome:** \`${arch.outcome}\` (heuristic score: ${arch.evaluation.weightedScore}/10 — not human usability)`,
    `- **Mode / Posture:** \`${arch.engagementMode}\` / \`${arch.contextSummary.posture}\``,
    `- **Risk / Frequency / Device / Direction:** \`${arch.contextSummary.riskProfile}\` / \`${arch.contextSummary.taskFrequency}\` / \`${arch.contextSummary.deviceProfile}\` / \`${arch.contextSummary.direction}\``,
    `- **IA Model:** \`${arch.informationArchitecture.selectedModel}\` (${arch.informationArchitecture.destinations.length} destinations, max depth ${arch.informationArchitecture.maxObservedDepth})`,
    `- **Navigation Patterns:** ${arch.navigation.selectedPatterns.join(', ')}`,
    `- **Journeys / Forms:** ${arch.userJourneys.length} journey(s), ${arch.forms.length} form(s)`,
    `- **Search / Filter / Sort / Pagination:** ${arch.search.applicable ? arch.search.submissionMode : 'N/A'} / ${arch.filtering.applicable ? arch.filtering.applyMode : 'N/A'} / ${arch.sorting.applicable ? arch.sorting.scope : 'N/A'} / ${arch.pagination.strategy}`,
    '',
    '## Hard Constraints',
    ...arch.evaluation.hardConstraints.map(
      (c) => `- [${c.passed ? 'PASS' : 'FAIL'}] \`${c.constraintId}\`: ${c.detail}`,
    ),
    '',
    '## Limitations',
    ...arch.limitations.map((l) => `- ${l}`),
    '',
    `> ${arch.integrityNote}`,
  ];
  return lines.join('\n');
}

export class UxArchitectureEngine {
  generate(input: UxArchitectureInput): UxArchitecture {
    return generateUxArchitecture(input);
  }

  verifyIntegrity(raw: unknown): { valid: boolean; reason?: string } {
    return verifyUxArchitectureIntegrity(raw);
  }

  renderReport(arch: UxArchitecture): string {
    return renderUxArchitectureReport(arch);
  }
}
