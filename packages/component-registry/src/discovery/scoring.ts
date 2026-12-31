import type {
  ComponentDescriptor,
  DiscoveryQuery,
  DiscoveryResultExplanation,
  DiscoveryScoreBreakdown,
} from '@uiforge/contracts';
import {
  checkResponsiveCapability,
  evaluateDependencyStatus,
  evaluateFrameworkCompatibility,
} from './constraints.js';
import {
  expandFunctionalSynonyms,
  matchesDiscoveryPhrase,
  matchesDiscoveryToken,
  normalizeDiscoveryText,
  tokenizeNormalized,
} from './normalize.js';

export interface IndexedDescriptorWords {
  idNorm: string;
  nameNorm: string;
  nameWords: string[];
  identityWords: string[];
  aliasPhrases: string[];
  aliasWords: string[];
  capabilityWords: string[];
  termWords: string[];
  synonymWords: string[];
  proseWords: string[];
}

export function buildDescriptorWordIndex(d: ComponentDescriptor): IndexedDescriptorWords {
  const nameNorm = normalizeDiscoveryText(d.name);
  const aliasPhrases = [...d.aliases, ...(d.metadata?.naming.functionalSynonyms ?? [])].map(
    normalizeDiscoveryText,
  );
  return {
    idNorm: normalizeDiscoveryText(d.id),
    nameNorm,
    nameWords: tokenizeNormalized(d.name),
    identityWords: tokenizeNormalized(`${d.id} ${d.name} ${d.family} ${d.primaryCategory}`),
    aliasPhrases,
    aliasWords: aliasPhrases.flatMap((p) => p.split(' ')).filter(Boolean),
    capabilityWords: d.capabilities.flatMap(tokenizeNormalized),
    termWords: d.searchTerms.flatMap(tokenizeNormalized),
    synonymWords: (d.metadata?.naming.functionalSynonyms ?? []).flatMap(tokenizeNormalized),
    proseWords: tokenizeNormalized(`${d.description} ${d.semanticPurpose} ${d.problemAddressed}`),
  };
}

export interface ScoringContext {
  query: DiscoveryQuery;
  effectiveTextTokens: string[];
  expandedPhrases: string[];
  effectiveCategories: ReadonlySet<string>;
  effectiveDirections: ReadonlyArray<string>;
  effectiveStyles: ReadonlyArray<string>;
  effectivePreferredA11y: ReadonlyArray<string>;
  effectivePreferredResp: ReadonlyArray<string>;
  installedDeps: ReadonlySet<string>;
}

const DIMENSION_WEIGHTS: Readonly<Record<string, number>> = {
  functionalText: 0.36,
  category: 0.18,
  visualDirection: 0.12,
  visualStyle: 0.1,
  framework: 0.08,
  dependency: 0.06,
  accessibility: 0.05,
  responsive: 0.05,
};

/**
 * Stage 5 & 6: Normalized contextual relevance scorer (bounded [0,1]).
 * - Only active query dimensions contribute to the denominator.
 * - Verbose descriptions or longer metadata arrays NEVER inflate relevance.
 * - Distinguishes primary identity/alias/capability hits from incidental prose mentions.
 */
export function scoreAndExplainCandidate(
  d: ComponentDescriptor,
  idx: IndexedDescriptorWords,
  ctx: ScoringContext,
  frameworkCompatibilityNote: string,
): {
  score: DiscoveryScoreBreakdown;
  explanation: DiscoveryResultExplanation;
  matchesTextSignal: boolean;
} {
  const dimensionScores: Record<string, number> = {};
  const matchedCapabilities: string[] = [];
  const matchedCategories: string[] = [];
  const matchedTerms: string[] = [];
  const matchedVisualDirections: string[] = [];
  const matchedVisualStyles: string[] = [];
  const matchReasons: string[] = [];
  const missingEvidence: string[] = [];
  const warnings: string[] = [];
  const tradeOffs: string[] = [];
  let exactIdentityTier = 0;
  let matchesTextSignal = true;

  // 1. Functional & text relevance
  if (ctx.effectiveTextTokens.length > 0 || ctx.expandedPhrases.length > 0) {
    let phraseBest = 0;
    for (const phrase of ctx.expandedPhrases) {
      if (idx.nameNorm === phrase || idx.idNorm === phrase) {
        phraseBest = 1.0;
        exactIdentityTier = Math.max(exactIdentityTier, 4);
        matchedTerms.push(`exact:${phrase}`);
      } else if (idx.aliasPhrases.includes(phrase)) {
        phraseBest = Math.max(phraseBest, 0.94);
        exactIdentityTier = Math.max(exactIdentityTier, 3);
        matchedTerms.push(`alias:${phrase}`);
      } else if (matchesDiscoveryPhrase(idx.nameNorm, phrase)) {
        phraseBest = Math.max(phraseBest, 0.88);
        exactIdentityTier = Math.max(exactIdentityTier, 3);
        matchedTerms.push(`name:${phrase}`);
      }
    }

    const tokenCount = ctx.effectiveTextTokens.length || 1;
    let tokenScoreSum = 0;
    let hitCount = 0;
    let strongHitCount = 0;
    for (const tok of ctx.effectiveTextTokens) {
      const syns = expandFunctionalSynonyms(tok)
        .flatMap((s) => s.split(' '))
        .filter(Boolean);
      const candidates = [...new Set([tok, ...syns])];

      let bestTok = 0;
      if (matchesDiscoveryToken(idx.nameWords, tok)) {
        bestTok = 1.0;
        strongHitCount++;
        exactIdentityTier = Math.max(exactIdentityTier, 2);
        matchedTerms.push(`name:${tok}`);
      } else if (
        matchesDiscoveryToken(idx.aliasWords, tok) ||
        matchesDiscoveryToken(idx.synonymWords, tok)
      ) {
        bestTok = 0.9;
        strongHitCount++;
        matchedTerms.push(`alias:${tok}`);
      } else if (matchesDiscoveryToken(idx.capabilityWords, tok)) {
        bestTok = 0.85;
        strongHitCount++;
        matchedTerms.push(`capability:${tok}`);
      } else if (matchesDiscoveryToken(idx.termWords, tok)) {
        bestTok = 0.8;
        strongHitCount++;
        matchedTerms.push(`term:${tok}`);
      } else if (matchesDiscoveryToken(idx.identityWords, tok)) {
        bestTok = 0.72;
        strongHitCount++;
        matchedTerms.push(`identity:${tok}`);
      } else if (
        candidates.some(
          (c) =>
            c !== tok &&
            (matchesDiscoveryToken(idx.nameWords, c) ||
              matchesDiscoveryToken(idx.aliasWords, c) ||
              matchesDiscoveryToken(idx.capabilityWords, c) ||
              matchesDiscoveryToken(idx.termWords, c)),
        )
      ) {
        bestTok = 0.68;
        strongHitCount++;
        matchedTerms.push(`synonym:${tok}`);
      } else if (matchesDiscoveryToken(idx.proseWords, tok)) {
        // Incidental prose mention intentionally weighted low (never dominates functional match!)
        bestTok = 0.22;
        matchedTerms.push(`prose:${tok}`);
      }
      if (bestTok > 0) hitCount++;
      tokenScoreSum += bestTok;
    }

    const tokenMean = ctx.effectiveTextTokens.length > 0 ? tokenScoreSum / tokenCount : 0;
    const textScore = Math.min(1, Math.max(phraseBest, tokenMean));
    dimensionScores['functionalText'] = round4(textScore);
    const strongCoverage =
      ctx.effectiveTextTokens.length <= 1
        ? hitCount > 0
        : phraseBest > 0 || hitCount === ctx.effectiveTextTokens.length;
    matchesTextSignal = strongCoverage;
    if (matchesTextSignal) {
      matchReasons.push(
        `text(${strongHitCount > 0 ? 'functional' : 'prose-only'}):${[...new Set(matchedTerms)].slice(0, 6).join(',')}`,
      );
    }
  }

  // 2. Category relevance (primary > secondary)
  if (ctx.effectiveCategories.size > 0) {
    let catScore = 0;
    if (ctx.effectiveCategories.has(d.primaryCategory)) {
      catScore = 1.0;
      matchedCategories.push(`primary:${d.primaryCategory}`);
      matchReasons.push(`primaryCategory:${d.primaryCategory}`);
    }
    const secHits = d.secondaryCategories.filter((sec) => ctx.effectiveCategories.has(sec));
    if (secHits.length > 0) {
      catScore = Math.max(catScore, 0.72);
      for (const s of secHits) matchedCategories.push(`secondary:${s}`);
      matchReasons.push(`secondaryCategory:${secHits.join(',')}`);
    }
    dimensionScores['category'] = round4(catScore);
  }

  // 3. Visual direction & hybrid relevance (never excludes functional components!)
  // Respects rank order in recommendedVisualDirections (primary fit index 0 > secondary recommended > compatible).
  if (ctx.effectiveDirections.length > 0) {
    const recList = d.recommendedVisualDirections ?? [];
    const compSet = new Set(d.compatibleVisualDirections);
    let dirSum = 0;
    for (const dirId of ctx.effectiveDirections) {
      const recIdx = recList.indexOf(
        dirId as ComponentDescriptor['compatibleVisualDirections'][number],
      );
      if (recIdx === 0) {
        dirSum += 1.0;
        matchedVisualDirections.push(`${dirId}(recommended-primary)`);
      } else if (recIdx > 0) {
        dirSum += 0.85;
        matchedVisualDirections.push(`${dirId}(recommended)`);
      } else if (compSet.has(dirId as ComponentDescriptor['compatibleVisualDirections'][number])) {
        dirSum += 0.5;
        matchedVisualDirections.push(`${dirId}(compatible)`);
      }
    }
    dimensionScores['visualDirection'] = round4(dirSum / ctx.effectiveDirections.length);
    matchReasons.push(`visualDirection:${matchedVisualDirections.join(',')}`);
  }

  // 4. Visual style characteristic relevance
  if (ctx.effectiveStyles.length > 0) {
    const ownedStyles = new Set<string>(
      d.metadata?.stylingRequirements.visualCharacteristics ?? [],
    );
    const hits = ctx.effectiveStyles.filter((s) => ownedStyles.has(s));
    for (const h of hits) matchedVisualStyles.push(h);
    dimensionScores['visualStyle'] = round4(hits.length / ctx.effectiveStyles.length);
    if (hits.length > 0) {
      matchReasons.push(`visualStyles:${hits.join(',')}`);
    }
  }

  // 5. Framework preference suitability
  const prefFw = ctx.query.preferredFramework ?? ctx.query.projectContext?.framework;
  if (prefFw) {
    const fwEval = evaluateFrameworkCompatibility(d, prefFw);
    dimensionScores['framework'] = fwEval.exact ? 1.0 : fwEval.compatible ? 0.65 : 0.0;
    matchReasons.push(`framework:${prefFw}(${fwEval.status})`);
  }

  // 6. Dependency minimization / brownfield suitability
  const depEval = evaluateDependencyStatus(d, ctx.installedDeps);
  if (
    ctx.query.preferMinimalDependencies ||
    ctx.query.zeroDependenciesOnly ||
    ctx.query.projectContext?.installedDependencies
  ) {
    dimensionScores['dependency'] =
      depEval.status === 'IMMEDIATELY_COMPATIBLE'
        ? 1.0
        : depEval.status === 'OPTIONAL_INSTALL_AVAILABLE'
          ? 0.55
          : depEval.status === 'APPROVAL_REQUIRED'
            ? 0.25
            : 0.0;
    matchReasons.push(`dependency:${depEval.status}`);
  }

  // 7. Accessibility capability preference
  if (ctx.effectivePreferredA11y.length > 0) {
    const owned = new Set<string>(d.metadata?.accessibilityStatus.capabilities ?? []);
    const hits = ctx.effectivePreferredA11y.filter((c) => owned.has(c));
    dimensionScores['accessibility'] = round4(hits.length / ctx.effectivePreferredA11y.length);
    if (hits.length > 0) matchReasons.push(`a11y:${hits.join(',')}`);
  }

  // 8. Responsive preference
  if (ctx.effectivePreferredResp.length > 0) {
    const hits = ctx.effectivePreferredResp.filter((r) =>
      checkResponsiveCapability(d, r as Parameters<typeof checkResponsiveCapability>[1]),
    );
    dimensionScores['responsive'] = round4(hits.length / ctx.effectivePreferredResp.length);
    if (hits.length > 0) matchReasons.push(`responsive:${hits.join(',')}`);
  }

  // Preferred capabilities bonus (soft matching inside functionalText if requested)
  if (ctx.query.preferredCapabilities && ctx.query.preferredCapabilities.length > 0) {
    const dCaps = d.capabilities.map(normalizeDiscoveryText);
    for (const c of ctx.query.preferredCapabilities) {
      if (dCaps.some((dc) => dc.includes(normalizeDiscoveryText(c)))) {
        matchedCapabilities.push(c);
      }
    }
    const capRatio = matchedCapabilities.length / ctx.query.preferredCapabilities.length;
    dimensionScores['functionalText'] = round4(
      dimensionScores['functionalText'] !== undefined
        ? (dimensionScores['functionalText'] + capRatio) / 2
        : capRatio,
    );
    if (matchedCapabilities.length > 0) {
      matchReasons.push(`capabilities:${matchedCapabilities.join(',')}`);
    }
  } else {
    matchedCapabilities.push(...d.capabilities.slice(0, 4));
  }

  // Compute normalized weighted score across ONLY active dimensions
  const activeDimensions = Object.keys(dimensionScores).sort(asciiCompare);
  let weightedSum = 0;
  let totalWeight = 0;
  for (const dim of activeDimensions) {
    const w = DIMENSION_WEIGHTS[dim] ?? 0.05;
    weightedSum += (dimensionScores[dim] ?? 0) * w;
    totalWeight += w;
  }
  const totalScore = totalWeight > 0 ? round4(weightedSum / totalWeight) : 0.5;

  // Honest missing evidence, warnings, source restrictions, and trade-offs
  if (d.availabilityStatus === 'UIFORGE_DESCRIPTOR') {
    missingEvidence.push(
      'Descriptor metadata only — no executable implementation or rendered screenshot exists in this workspace.',
    );
  }
  if (d.metadata?.visualPreview.status === 'UNAVAILABLE') {
    missingEvidence.push('Screenshot preview UNAVAILABLE.');
  }
  if (!d.metadata?.accessibilityStatus.runtimeVerified) {
    missingEvidence.push(
      'Runtime accessibility (DOM, focus, screen reader, contrast) remains unverified.',
    );
  }
  const sourceRestrictions = [...(d.metadata?.sourceRecord.restrictions ?? [])];
  if (depEval.requiresApproval) {
    warnings.push(depEval.details);
  }
  if (d.metadata?.licensing.classification === 'RESTRICTED_OPTIONAL') {
    warnings.push(
      'Referenced optional Phase 02.5 candidate carries RESTRICTED status pending audit.',
    );
  }
  if (
    ctx.query.projectContext?.isBrownfield &&
    ctx.query.projectContext.existingComponentNames?.some(
      (name) => normalizeDiscoveryText(name) === idx.nameNorm,
    )
  ) {
    tradeOffs.push(
      'Project context already lists a component with matching name — inspect existing code before replacing.',
    );
  }
  if (d.interactionComplexity === 'VERY_HIGH' || d.interactionComplexity === 'HIGH') {
    tradeOffs.push(
      `Complexity is ${d.interactionComplexity}; review accessibility and responsive verification requirements before adoption.`,
    );
  }
  if (matchReasons.length === 0) matchReasons.push('all-compatible-descriptors');

  return {
    score: {
      totalScore,
      activeDimensions,
      dimensionScores,
      exactIdentityTier,
    },
    explanation: {
      matchedCapabilities: [...new Set(matchedCapabilities)],
      matchedCategories: [...new Set(matchedCategories)],
      matchedTerms: [...new Set(matchedTerms)],
      matchedVisualDirections,
      matchedVisualStyles,
      frameworkCompatibility: frameworkCompatibilityNote,
      dependencyStatus: depEval.status,
      dependencyDetails: depEval.details,
      accessibilitySummary: d.metadata
        ? `${d.metadata.accessibilityStatus.status} (runtimeVerified=${String(d.metadata.accessibilityStatus.runtimeVerified)}): [${d.metadata.accessibilityStatus.capabilities.join(', ')}]`
        : `STATIC_REQUIREMENTS_DOCUMENTED (runtime verification required).`,
      responsiveSummary: d.metadata
        ? `${d.metadata.responsive.reflowStrategy} (${d.metadata.responsive.verificationStatus}, touchFriendly=${String(d.metadata.responsive.touchFriendly)})`
        : d.responsiveBehavior,
      sourceRestrictions,
      missingEvidence,
      warnings,
      tradeOffs,
      matchReasons,
    },
    matchesTextSignal,
  };
}

export function asciiCompare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}
