import type {
  AntiTemplateFinding,
  ComponentDescriptor,
  CompositionDimensionEvaluation,
  CompositionPageSlotSpec,
  CompositionRejectedAlternative,
  CompositionSearchReport,
  PageCompositionRequest,
  RankedComponentCandidate,
} from '@uiforge/contracts';
import { evaluateAntiTemplateRules } from './anti-template.js';
import { evaluateSixCompositionDimensions } from './dimensions.js';
import {
  evaluateCompositionHardInvariants,
  type CompositionInvariantResult,
} from './invariants.js';

export interface CandidateAssignmentItem {
  slot: CompositionPageSlotSpec;
  descriptor: ComponentDescriptor;
  ranked: RankedComponentCandidate;
}

export interface EvaluatedComposition {
  assignment: CandidateAssignmentItem[];
  assignmentKey: string;
  invariant: CompositionInvariantResult;
  dimensions: CompositionDimensionEvaluation[];
  antiTemplate: AntiTemplateFinding[];
  visualCoherenceScore: number;
  technicalFitScore: number;
  slotSuitabilityAverage: number;
  antiTemplatePenalty: number;
  dependencyBloatPenalty: number;
  optionalAccumulationPenalty: number;
  uncoveredRequirementIds: string[];
  totalGlobalScore: number;
  a11yFindings: Array<{
    code: string;
    severity: 'INFO' | 'WARNING' | 'ERROR';
    standardClass:
      | 'WCAG_NORMATIVE'
      | 'APG_GUIDANCE'
      | 'INTERNAL_POLICY'
      | 'CONTEXTUAL_HEURISTIC'
      | 'AESTHETIC_PREFERENCE';
    message: string;
  }>;
  responsiveFindings: string[];
}

function clamp10(n: number): number {
  return Math.round(Math.max(0, Math.min(10, n)) * 1000) / 1000;
}

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

function asciiCompare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function scoreCompositionAssignment(
  byId: ReadonlyMap<string, ComponentDescriptor>,
  assignment: CandidateAssignmentItem[],
  req: PageCompositionRequest,
): EvaluatedComposition {
  const invariant = evaluateCompositionHardInvariants(byId, assignment, req);
  const dimensions = evaluateSixCompositionDimensions(assignment, req);
  const antiTemplate = evaluateAntiTemplateRules(assignment, req);

  // Average slot suitability (NOT summed — prevents optional-slot inflation!)
  const slotSuitabilityAverage =
    assignment.length > 0
      ? assignment.reduce((acc, a) => acc + a.ranked.totalWeightedScore, 0) / assignment.length
      : 0;

  // Visual coherence = mean of applicable dimensions among the 6 Phase 10.5 dimensions
  const applicableDims = dimensions.filter((d) => d.applicability !== 'NOT_APPLICABLE');
  const visualCoherenceScore =
    applicableDims.length > 0
      ? applicableDims.reduce((acc, d) => acc + d.score, 0) / applicableDims.length
      : 0;

  // Technical fit = a11y + responsive + dependency efficiency + requirement traceability
  const a11yFindings: EvaluatedComposition['a11yFindings'] = [];
  const responsiveFindings: string[] = [];

  // Nuanced landmark inspection: multiple labelled <nav> are VALID!
  const navSlots = assignment.filter((a) => a.descriptor.primaryCategory === 'navigation');
  if (navSlots.length > 1) {
    const labels = navSlots.map((n) => n.slot.landmarkLabel?.trim()).filter(Boolean) as string[];
    const uniqueLabels = new Set(labels.map((l) => l.toLowerCase()));
    if (labels.length === navSlots.length && uniqueLabels.size === navSlots.length) {
      a11yFindings.push({
        code: 'A11Y-NAV-LABELLED-MULTI',
        severity: 'INFO',
        standardClass: 'APG_GUIDANCE',
        message: `${navSlots.length} distinct labelled <nav> landmarks [${labels.join(', ')}] coexist validly.`,
      });
    } else {
      a11yFindings.push({
        code: 'A11Y-NAV-UNLABELLED-MULTI',
        severity: 'WARNING',
        standardClass: 'APG_GUIDANCE',
        message: `${navSlots.length} navigation landmarks lack distinct landmarkLabel values; add unique aria-label attributes.`,
      });
    }
  }

  // Managed nested dialogs vs concurrent unmanaged traps
  const nestedManaged = assignment.filter((a) => a.slot.isNestedDialogManaged);
  if (nestedManaged.length > 0) {
    a11yFindings.push({
      code: 'A11Y-NESTED-DIALOG-MANAGED',
      severity: 'INFO',
      standardClass: 'APG_GUIDANCE',
      message: `Nested dialog flow declared managed on [${nestedManaged.map((x) => x.slot.slotId).join(', ')}]; verify focus-trap handoff and Escape stacking at runtime.`,
    });
  }

  // Static descriptor runtime honesty
  const unverifiedA11yCount = assignment.filter(
    (a) => !a.descriptor.metadata?.accessibilityStatus.runtimeVerified,
  ).length;
  if (unverifiedA11yCount > 0) {
    a11yFindings.push({
      code: 'A11Y-RUNTIME-PENDING',
      severity: 'INFO',
      standardClass: 'WCAG_NORMATIVE',
      message: `${unverifiedA11yCount}/${assignment.length} composed components require runtime DOM/focus/SR/contrast verification.`,
    });
  }

  // Responsive findings
  const nonTouch = assignment.filter(
    (a) => a.descriptor.metadata && !a.descriptor.metadata.responsive.touchFriendly,
  );
  if (nonTouch.length > 0) {
    responsiveFindings.push(
      `Review touch target sizes on mobile for: ${nonTouch.map((x) => `${x.slot.slotId}(${x.descriptor.id})`).join(', ')}.`,
    );
  }
  const scroll2d = assignment.filter(
    (a) => a.descriptor.metadata?.responsive.reflowStrategy === 'LOCALIZED_SCROLL_2D',
  );
  if (scroll2d.length > 0) {
    responsiveFindings.push(
      `Provide explicit horizontal scroll wrapper with keyboard focusability for: ${scroll2d.map((x) => x.descriptor.id).join(', ')}.`,
    );
  }

  // Requirement traceability
  const coveredReqs = new Set<string>();
  for (const a of assignment) {
    for (const r of a.slot.requirementIds) coveredReqs.add(r);
  }
  const uncoveredRequirementIds = req.requiredRequirementIds.filter((r) => !coveredReqs.has(r));
  const reqRatio =
    req.requiredRequirementIds.length > 0
      ? (req.requiredRequirementIds.length - uncoveredRequirementIds.length) /
        req.requiredRequirementIds.length
      : 1;

  // Deduplicated dependency efficiency (zero-dep = 9.2, installed = 8.6, uninstalled optional = 7.4, required = 5.0)
  const exp = invariant.expanded;
  let techScore = 7.2 + reqRatio * 1.6;
  if (!invariant.passed) techScore -= 3.5;
  if (exp.externalPackageCount === 0) techScore += 0.7;
  else if (exp.approvalRequiredDeps.length > 0) {
    techScore -= Math.min(2.2, exp.approvalRequiredDeps.length * 0.9);
  }
  techScore -= Math.min(1.5, nonTouch.length * 0.25);
  techScore -= a11yFindings.filter((f) => f.severity === 'WARNING').length * 0.5;
  techScore -= a11yFindings.filter((f) => f.severity === 'ERROR').length * 1.8;

  // Penalties (anti-template, dependency bloat, optional accumulation)
  const antiTemplatePenalty = clamp10(
    antiTemplate.reduce(
      (acc, f) => acc + (f.severity === 'ERROR' ? 2.0 : f.severity === 'WARNING' ? 0.7 : 0.2),
      0,
    ),
  );
  const uninstalledOptCount = exp.ledger.filter(
    (e) => e.kind === 'OPTIONAL' && e.localAvailability !== 'INSTALLED',
  ).length;
  const dependencyBloatPenalty = clamp10(
    exp.approvalRequiredDeps.length * 1.0 + uninstalledOptCount * 0.45,
  );
  const unlinkedOptionalSlots = assignment.filter(
    (a) => !a.slot.required && !a.slot.lockedComponentId && a.slot.requirementIds.length === 0,
  ).length;
  const optionalAccumulationPenalty = clamp10(unlinkedOptionalSlots * 0.8);

  const totalGlobalScore = invariant.passed
    ? clamp10(
        0.4 * slotSuitabilityAverage +
          0.3 * visualCoherenceScore +
          0.3 * clamp10(techScore) -
          0.12 * antiTemplatePenalty -
          0.1 * dependencyBloatPenalty -
          0.08 * optionalAccumulationPenalty,
      )
    : 0;

  const assignmentKey = assignment
    .map((a) => `${a.slot.slotId}=${a.descriptor.id}`)
    .sort()
    .join('|');

  return {
    assignment,
    assignmentKey,
    invariant,
    dimensions,
    antiTemplate,
    visualCoherenceScore: round4(clamp10(visualCoherenceScore)),
    technicalFitScore: round4(clamp10(techScore)),
    slotSuitabilityAverage: round4(clamp10(slotSuitabilityAverage)),
    antiTemplatePenalty: round4(antiTemplatePenalty),
    dependencyBloatPenalty: round4(dependencyBloatPenalty),
    optionalAccumulationPenalty: round4(optionalAccumulationPenalty),
    uncoveredRequirementIds,
    totalGlobalScore: round4(totalGlobalScore),
    a11yFindings,
    responsiveFindings,
  };
}

function buildEquivalenceBucketKey(d: ComponentDescriptor): string {
  const reqDeps = (d.metadata?.dependencyProfile.requiredDependencies ?? [])
    .map((x) => x.packageName.toLowerCase())
    .sort()
    .join(',');
  const optDeps = (d.metadata?.dependencyProfile.optionalDependencies ?? [])
    .map((x) => x.packageName.toLowerCase())
    .sort()
    .join(',');
  const suit = d.metadata?.frameworkCompatibility.serverClientSuitability ?? 'UNK';
  const lic = d.license.status;
  return `${d.primaryCategory}|${suit}|${lic}|req:${reqDeps}|opt:${optDeps}`;
}

/**
 * Selects slot candidates preserving top-K ranked items AND one representative from every
 * unique (category, runtime boundary, license, dependency signature) equivalence bucket so
 * a globally necessary rank-6+ candidate is never prematurely discarded!
 */
export function selectCandidatesWithBucketPreservation(
  fullPool: ReadonlyArray<CandidateAssignmentItem>,
  beamLimit: number,
  lockedId?: string,
): { kept: CandidateAssignmentItem[]; truncated: boolean } {
  if (fullPool.length <= beamLimit) {
    return { kept: [...fullPool], truncated: false };
  }
  const chosenIds = new Set<string>();
  const kept: CandidateAssignmentItem[] = [];

  if (lockedId) {
    const lk = fullPool.find((x) => x.descriptor.id === lockedId);
    if (lk) {
      chosenIds.add(lk.descriptor.id);
      kept.push(lk);
    }
  }

  // Always preserve at least one representative per equivalence bucket
  const seenBuckets = new Set<string>();
  for (const item of fullPool) {
    const bKey = buildEquivalenceBucketKey(item.descriptor);
    if (!seenBuckets.has(bKey)) {
      seenBuckets.add(bKey);
      if (!chosenIds.has(item.descriptor.id)) {
        chosenIds.add(item.descriptor.id);
        kept.push(item);
      }
    }
  }

  // Fill remaining slots in strict ranked order up to beamLimit
  for (const item of fullPool) {
    if (kept.length >= beamLimit) break;
    if (!chosenIds.has(item.descriptor.id)) {
      chosenIds.add(item.descriptor.id);
      kept.push(item);
    }
  }

  // Keep deterministic ranked order
  const rankMap = new Map(fullPool.map((item, idx) => [item.descriptor.id, idx]));
  kept.sort((a, b) => (rankMap.get(a.descriptor.id) ?? 0) - (rankMap.get(b.descriptor.id) ?? 0));

  return { kept, truncated: kept.length < fullPool.length };
}

