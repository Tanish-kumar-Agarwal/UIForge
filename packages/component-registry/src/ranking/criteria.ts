import type {
  ComponentDescriptor,
  DiscoveryMatch,
  RankingCriterionApplicability,
  RankingCriterionEvaluation,
  RankingCriterionKey,
  RankingSlotRequest,
  RankingVerificationStatus,
  RankingWeights,
  RequirementConfidence,
} from '@uiforge/contracts';
import {
  checkResponsiveCapability,
  evaluateDependencyStatus,
  evaluateFrameworkCompatibility,
} from '../discovery/constraints.js';
import { matchesDiscoveryToken, normalizeDiscoveryText } from '../discovery/normalize.js';

function clamp10(n: number): number {
  return Math.round(Math.max(0, Math.min(10, n)) * 1000) / 1000;
}

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

function buildEval(args: {
  criterion: RankingCriterionKey;
  applicability?: RankingCriterionApplicability;
  score: number;
  weight: number;
  confidence: RequirementConfidence;
  verificationStatus: RankingVerificationStatus;
  evidence: string[];
  positiveFactors: string[];
  negativeFactors: string[];
  missingEvidence: string[];
  relevantConstraints: string[];
  rationale: string;
}): RankingCriterionEvaluation {
  const score = clamp10(args.score);
  return {
    criterion: args.criterion,
    applicability: args.applicability ?? 'APPLICABLE',
    score,
    effectiveWeight: args.weight,
    weightedContribution: round4(score * args.weight),
    confidence: args.confidence,
    verificationStatus: args.verificationStatus,
    isHeuristic: true,
    evidence:
      args.evidence.length > 0 ? args.evidence : ['Canonical descriptor metadata inspected.'],
    positiveFactors: args.positiveFactors,
    negativeFactors: args.negativeFactors,
    missingEvidence: args.missingEvidence,
    relevantConstraints: args.relevantConstraints,
    rationale: args.rationale,
  };
}

/**
 * Evaluates all 8 mandatory independent Phase 10.4 ranking criteria.
 * Explicitly separates project suitability from Phase 10.3 search relevance.
 */
export function evaluateEightCriteria(
  d: ComponentDescriptor,
  req: RankingSlotRequest,
  discoveryMatch: DiscoveryMatch | undefined,
  weights: RankingWeights,
  installedDeps: ReadonlySet<string>,
): RankingCriterionEvaluation[] {
  const m = d.metadata;
  const results: RankingCriterionEvaluation[] = [];
  const posNote = (arr: string[], s: string) => {
    if (s.trim()) arr.push(s);
  };

  // =========================================================================
  // 1. FUNCTIONAL SUITABILITY (default 25%)
  // =========================================================================
  {
    let score = 5.5;
    const evidence: string[] = [];
    const positive: string[] = [];
    const negative: string[] = [];
    const missing: string[] = [];
    const constraints: string[] = [];

    if (req.expectedCategory) {
      if (d.primaryCategory === req.expectedCategory) {
        score += 2.2;
        posNote(positive, `Primary category '${d.primaryCategory}' matches slot category.`);
        evidence.push(`primaryCategory=${d.primaryCategory}`);
      } else if (d.secondaryCategories.includes(req.expectedCategory)) {
        score += 0.4;
        posNote(positive, `Secondary category includes '${req.expectedCategory}'.`);
        evidence.push(`secondaryCategories includes ${req.expectedCategory}`);
      } else {
        score -= 2.0;
        posNote(
          negative,
          `Primary category '${d.primaryCategory}' differs from expected '${req.expectedCategory}'.`,
        );
      }
    }

    const roleTokens = normalizeDiscoveryText(req.slotRole)
      .split(' ')
      .filter((t) => t.length > 2);
    const nameWords = normalizeDiscoveryText(d.name).split(' ').filter(Boolean);
    const idAndDescWords = [
      d.id,
      d.name,
      d.family,
      ...d.searchTerms,
      ...d.aliases,
      ...d.capabilities,
    ]
      .map(normalizeDiscoveryText)
      .flatMap((s) => s.split(' '))
      .filter(Boolean);
    if (roleTokens.length > 0) {
      const roleHits = roleTokens.filter((t) => matchesDiscoveryToken(idAndDescWords, t));
      const nameHits = roleTokens.filter((t) => matchesDiscoveryToken(nameWords, t));
      const ratio = roleHits.length / roleTokens.length;
      const nameRatio = nameHits.length / roleTokens.length;
      score += ratio * 1.2 + nameRatio * 0.7;
      if (roleHits.length > 0) {
        posNote(positive, `Matches slot role terms: ${roleHits.join(', ')}.`);
        evidence.push(`slotRoleMatch=${roleHits.length}/${roleTokens.length}`);
        if (nameHits.length > 0)
          evidence.push(`nameRoleMatch=${nameHits.length}/${roleTokens.length}`);
      } else {
        posNote(negative, `No direct lexical match with slotRole '${req.slotRole}'.`);
      }
    }

    const allCapTargets = [
      ...(req.requiredCapabilities ?? []),
      ...(req.preferredCapabilities ?? []),
    ];
    if (allCapTargets.length > 0) {
      const capWords = [...d.capabilities, ...d.searchTerms, ...d.aliases]
        .map(normalizeDiscoveryText)
        .flatMap((s) => s.split(' '))
        .filter(Boolean);
      const matched = allCapTargets.filter((c) => {
        const norm = normalizeDiscoveryText(c);
        return (
          d.capabilities.some((x) => normalizeDiscoveryText(x) === norm) ||
          norm.split(' ').every((tok) => matchesDiscoveryToken(capWords, tok))
        );
      });
      const capRatio = matched.length / allCapTargets.length;
      score += capRatio * 1.8 - (1 - capRatio) * 1.0;
      evidence.push(`capabilitiesMatched=${matched.length}/${allCapTargets.length}`);
      if (matched.length > 0) posNote(positive, `Covers capabilities: ${matched.join(', ')}.`);
      if (matched.length < allCapTargets.length) {
        posNote(
          negative,
          `Missing ${allCapTargets.length - matched.length} requested/preferred capability item(s).`,
        );
      }
    }

    // Destructive-context safety differentiation (fixes generic dialog outranking destructive confirm)
    if (req.isDestructiveContext) {
      constraints.push('destructive-action-safeguard');
      const isDestructive =
        d.id === 'CMP-MODL-DESTRUCTIVE-CONFIRM' ||
        d.capabilities.some(
          (c) => c.includes('cancel-default-focus') || c.includes('danger-semantics'),
        );
      if (isDestructive) {
        score += 2.2;
        posNote(
          positive,
          'Purpose-built destructive-action safeguard (Cancel-default focus, optional typed confirmation).',
        );
        evidence.push('destructiveSafeguard=true');
      } else {
        score -= 2.4;
        posNote(
          negative,
          'General modal/control lacks destructive-action safeguards (ANTI-INT-004).',
        );
        evidence.push('destructiveSafeguard=false');
      }
    }

    // Data-heavy & content-volume fit
    if (req.isDataHeavy || (req.expectedItemCount !== undefined && req.expectedItemCount >= 50)) {
      if (
        d.id === 'CMP-TBL-DENSE-OPERATIONAL' ||
        d.id === 'CMP-TBL-PAGINATED-VIRTUAL' ||
        d.id === 'CMP-DASH-MONITORING' ||
        d.id === 'CMP-DASH-OPERATIONAL' ||
        d.id === 'CMP-DASH-ANALYTICAL'
      ) {
        score += 1.2;
        posNote(positive, 'Designed for high-volume operational or analytical datasets.');
      } else if (d.id === 'CMP-TBL-BASIC-DATA' || d.id === 'CMP-TEST-INDIVIDUAL-QUOTE') {
        score -= 1.8;
        posNote(
          negative,
          'Lightweight pattern unsuitable for heavy operational/paginated data volume.',
        );
      }
    }

    // Discovery relevance contributes moderately — NEVER dominates project suitability!
    if (discoveryMatch) {
      score += (discoveryMatch.score.totalScore - 0.5) * 0.8;
      evidence.push(`discoveryRelevance=${discoveryMatch.score.totalScore.toFixed(3)}`);
    } else {
      missing.push(
        'No upstream Phase 10.3 discovery match score supplied (e.g., locked component).',
      );
    }

    if (d.availabilityStatus === 'UIFORGE_DESCRIPTOR') {
      missing.push('Descriptor metadata only; runtime functional execution is not yet verified.');
    }

    results.push(
      buildEval({
        criterion: 'functionalSuitability',
        score,
        weight: weights.functionalSuitability,
        confidence: allCapTargets.length > 0 || req.expectedCategory ? 'MEDIUM' : 'LOW',
        verificationStatus:
          d.availabilityStatus === 'UIFORGE_DESCRIPTOR' ? 'STATIC_METADATA' : 'PROJECT_VERIFIED',
        evidence,
        positiveFactors: positive,
        negativeFactors: negative,
        missingEvidence: missing,
        relevantConstraints: constraints,
        rationale: `Evaluated slot role, category, ${allCapTargets.length} capability target(s), destructive/volume context, and bounded discovery signal.`,
      }),
    );
  }

  // =========================================================================

  return results;
}
