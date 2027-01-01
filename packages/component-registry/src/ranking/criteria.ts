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
        score += 0.1;
        posNote(
          positive,
          `Secondary category includes '${req.expectedCategory}' (lower precedence than primary category match).`,
        );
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
  // 2. DESIGN COMPATIBILITY (default 15% — direction + design system + style)
  // =========================================================================
  {
    const ds = req.designSystemContext;
    const dirs =
      req.visualDirectionIds && req.visualDirectionIds.length > 0
        ? req.visualDirectionIds
        : (ds?.directionIds ?? []);
    const styles =
      req.visualStyles && req.visualStyles.length > 0
        ? req.visualStyles
        : (ds?.preferredVisualStyles ?? []);

    let score = 5.5;
    const evidence: string[] = [];
    const positive: string[] = [];
    const negative: string[] = [];
    const missing: string[] = [];
    const constraints: string[] = [];

    if (dirs.length > 0) {
      const rec = d.recommendedVisualDirections ?? [];
      let bestDirDelta = -1.2;
      let dirLabel = 'No declared compatibility';
      for (const dir of dirs) {
        const idx = rec.indexOf(dir);
        if (idx === 0 && bestDirDelta < 2.6) {
          bestDirDelta = 2.6;
          dirLabel = `Primary recommended direction '${dir}'`;
        } else if (idx > 0 && bestDirDelta < 1.8) {
          bestDirDelta = 1.8;
          dirLabel = `Secondary recommended direction '${dir}' (rank ${idx + 1})`;
        } else if (d.compatibleVisualDirections.includes(dir) && bestDirDelta < 0.1) {
          bestDirDelta = 0.1;
          dirLabel = `Compatible (non-default) direction '${dir}'`;
        }
      }
      score += bestDirDelta;
      evidence.push(`directionFit=${dirLabel}`);
      if (bestDirDelta >= 1.8) posNote(positive, dirLabel);
      else if (bestDirDelta < 0)
        posNote(negative, `Direction(s) [${dirs.join(', ')}] not listed compatible.`);
    } else {
      missing.push(
        'No target visualDirectionIds supplied from Phase 08 DDR or designSystemContext.',
      );
    }

    if (styles.length > 0 && m) {
      const owned = new Set(m.stylingRequirements.visualCharacteristics);
      const hits = styles.filter((s) => owned.has(s));
      const ratio = hits.length / styles.length;
      score += ratio * 0.9 - (1 - ratio) * 0.3;
      evidence.push(`styleTagHits=${hits.length}/${styles.length}`);
      if (hits.length > 0) posNote(positive, `Matches style tags: ${hits.join(', ')}.`);
      else
        posNote(
          negative,
          `Visual characteristics [${m.stylingRequirements.visualCharacteristics.join(', ')}] do not overlap requested [${styles.join(', ')}].`,
        );
    }

    if (ds?.targetDensity && m) {
      const densitySet = new Set(m.variantDimensions.density.map((x) => x.toLowerCase()));
      const want = ds.targetDensity.toLowerCase();
      const matched =
        densitySet.has(want) ||
        (want === 'dense' &&
          (densitySet.has('compact') ||
            densitySet.has('high-density') ||
            m.stylingRequirements.visualCharacteristics.includes('high-density'))) ||
        (want === 'airy' &&
          (densitySet.has('spacious') ||
            densitySet.has('comfortable') ||
            m.stylingRequirements.visualCharacteristics.includes('spacious'))) ||
        (want === 'compact' && densitySet.has('compact')) ||
        (want === 'balanced' &&
          (densitySet.has('default') ||
            densitySet.has('standard') ||
            densitySet.has('comfortable') ||
            densitySet.has('balanced')));
      if (matched) {
        score += 0.9;
        posNote(positive, `Supports target density '${ds.targetDensity}'.`);
      } else {
        score -= 0.7;
        posNote(negative, `No explicit '${ds.targetDensity}' density variant declared.`);
      }
      evidence.push(`targetDensity=${ds.targetDensity}`);
    }

    if (ds?.themeMode && m) {
      const tc = m.stylingRequirements.themeCompatibility;
      if (tc === 'DUAL_THEME_CAPABLE' || tc === 'THEME_AGNOSTIC') {
        score += 0.6;
        posNote(positive, `Theme compatibility '${tc}' aligns with '${ds.themeMode}'.`);
      } else if (
        (ds.themeMode === 'LIGHT' && tc === 'DARK_PREFERRED') ||
        (ds.themeMode === 'DARK' && tc === 'LIGHT_PREFERRED')
      ) {
        score -= 1.5;
        posNote(negative, `Theme preference '${tc}' conflicts with target '${ds.themeMode}'.`);
      }
    }

    if (ds?.motionProhibited && m) {
      constraints.push('motion-prohibited');
      if (
        m.stylingRequirements.motionRole === 'NONE' ||
        m.stylingRequirements.motionRole === 'OPTIONAL_SUBTLE'
      ) {
        score += 0.5;
        posNote(positive, `Minimal motion role '${m.stylingRequirements.motionRole}'.`);
      } else if (m.accessibilityStatus.capabilities.includes('reduced-motion-safe')) {
        score += 0.1;
        posNote(positive, 'Motion role has documented reduced-motion-safe fallback.');
      } else {
        score -= 1.6;
        posNote(negative, 'Motion role lacks reduced-motion-safe fallback.');
      }
    }

    if (ds?.availableTokenPaths && ds.availableTokenPaths.length > 0) {
      const available = new Set(ds.availableTokenPaths);
      const declared: string[] = [];
      for (const [k, v] of Object.entries(d.tokenDependencies)) {
        if (k === 'noHardcodedValues') continue;
        declared.push(...(v as string[]));
      }
      const unique = [...new Set(declared)];
      const hitCount = unique.filter((p) => available.has(p)).length;
      const ratio = unique.length > 0 ? hitCount / unique.length : 1;
      score += ratio * 1.1 - (1 - ratio) * 1.2;
      evidence.push(`tokenRoleAlignment=${hitCount}/${unique.length}`);
      if (hitCount === unique.length) {
        posNote(positive, '100% of declared C38-C42 token roles exist in supplied design system.');
      } else {
        posNote(
          negative,
          `${unique.length - hitCount} declared token role(s) missing from supplied design system.`,
        );
      }
    } else {
      missing.push(
        'No exported Phase 09 token path inventory supplied for exact token-role coverage.',
      );
    }

    if (m && m.stylingRequirements.baseArchitectureSeedRoles.length > 0) {
      if (ds?.allowC38SeedTokens === false) {
        score -= 1.2;
        posNote(
          negative,
          `Uses C38-seeded tokens [${m.stylingRequirements.baseArchitectureSeedRoles.join(', ')}] while allowC38SeedTokens=false.`,
        );
      } else {
        missing.push(
          `Relies on C38 base-architecture seed token(s): ${m.stylingRequirements.baseArchitectureSeedRoles.join(', ')}.`,
        );
      }
    }

    results.push(
      buildEval({
        criterion: 'designCompatibility',
        score,
        weight: weights.designCompatibility,
        confidence: dirs.length > 0 && ds?.availableTokenPaths?.length ? 'MEDIUM' : 'LOW',
        verificationStatus: 'STATIC_METADATA',
        evidence,
        positiveFactors: positive,
        negativeFactors: negative,
        missingEvidence: missing,
        relevantConstraints: constraints,
        rationale:
          'Integrates visual direction fit, style tags, density, theme, motion restraint, and Phase 09 C38-C42 token-role alignment.',
      }),
    );
  }

  // =========================================================================
  // 3. TECHNICAL COMPATIBILITY (default 15% — framework, RSC, styling, reuse)
  // =========================================================================
  {
    const pc = req.projectContext;
    let score = 6.2;
    const evidence: string[] = [];
    const positive: string[] = [];
    const negative: string[] = [];
    const missing: string[] = [];
    const constraints: string[] = [];

    if (pc?.framework) {
      const fw = evaluateFrameworkCompatibility(d, pc.framework);
      evidence.push(`framework=${fw.status}`);
      if (fw.exact) {
        score += 1.6;
        posNote(positive, `Framework compatibility: ${fw.status} for '${pc.framework}'.`);
      } else if (fw.compatible) {
        score += 0.6;
        posNote(positive, `Adaptable to '${pc.framework}' (${fw.status}).`);
      } else {
        score -= 3.5;
        posNote(negative, fw.note);
      }
    } else {
      missing.push('No target project framework supplied.');
    }

    if (pc?.serverClientRequirement && pc.serverClientRequirement !== 'ANY' && m) {
      const suit = m.frameworkCompatibility.serverClientSuitability;
      evidence.push(`serverClient=${suit}`);
      if (pc.serverClientRequirement === 'SERVER_SAFE' && suit === 'SERVER_SAFE') {
        score += 0.9;
        posNote(positive, 'SERVER_SAFE compatible (zero client JS boundary required).');
      } else if (
        pc.serverClientRequirement === 'CLIENT_INTERACTIVE' &&
        suit === 'CLIENT_INTERACTIVE'
      ) {
        score += 0.8;
        posNote(positive, 'Matches CLIENT_INTERACTIVE boundary.');
      } else if (suit === 'HYBRID') {
        score += 0.5;
        posNote(positive, 'HYBRID server/client pattern.');
      }
    }

    if (pc?.stylingSystem) {
      const target = pc.stylingSystem.trim().toLowerCase();
      const hit = d.stylingSupport.find(
        (s) => s.system.toLowerCase() === target && s.status !== 'INCOMPATIBLE',
      );
      if (hit) {
        score += 0.8;
        posNote(positive, `Compatible with styling system '${pc.stylingSystem}'.`);
      } else {
        score -= 1.5;
        posNote(negative, `Styling system '${pc.stylingSystem}' not listed compatible.`);
      }
      evidence.push(`styling=${pc.stylingSystem}:${hit ? hit.status : 'MISSING'}`);
    }

    if (pc?.isBrownfield) {
      constraints.push('brownfield-preservation');
      const existingHit =
        (pc.existingComponentIds?.includes(d.id) ?? false) ||
        (pc.existingComponentNames?.some(
          (n) => normalizeDiscoveryText(n) === normalizeDiscoveryText(d.name),
        ) ??
          false);
      if (existingHit) {
        score += 1.4;
        posNote(
          positive,
          'Existing brownfield project already owns/uses a matching component (reuse bonus).',
        );
        evidence.push('brownfieldReuse=true');
      } else {
        missing.push(
          'No matching existing brownfield component detected; integration/migration required.',
        );
      }
    }

    if (d.interactionComplexity === 'VERY_HIGH') {
      score -= 0.4;
      posNote(negative, 'VERY_HIGH interaction complexity increases integration engineering risk.');
    } else if (d.interactionComplexity === 'LOW') {
      score += 0.3;
      posNote(positive, 'Low interaction complexity reduces integration risk.');
    }

    results.push(
      buildEval({
        criterion: 'technicalCompatibility',
        score,
        weight: weights.technicalCompatibility,
        confidence: pc?.framework && pc?.stylingSystem ? 'MEDIUM' : 'LOW',
        verificationStatus:
          d.availabilityStatus === 'UIFORGE_DESCRIPTOR' ? 'STATIC_METADATA' : 'PROJECT_VERIFIED',
        evidence,
        positiveFactors: positive,
        negativeFactors: negative,
        missingEvidence: missing,
        relevantConstraints: constraints,
        rationale:
          'Evaluates framework portability, server/client boundary, styling stack, brownfield reuse, and interaction complexity.',
      }),
    );
  }

  // =========================================================================
  // 4. ACCESSIBILITY (default 15% — honest static vs runtime separation)
  // =========================================================================
  {
    const mA11y = m?.accessibilityStatus;
    let score = 5.4;
    const evidence: string[] = [];
    const positive: string[] = [];
    const negative: string[] = [];
    const missing: string[] = [];
    const constraints: string[] = [];

    const targets = [
      ...(req.requiredAccessibilityCapabilities ?? []),
      ...(req.preferredAccessibilityCapabilities ?? []),
    ];
    const owned = new Set(mA11y?.capabilities ?? []);
    if (targets.length > 0) {
      const hits = targets.filter((t) => owned.has(t));
      const ratio = hits.length / targets.length;
      score += ratio * 2.2 - (1 - ratio) * 1.4;
      evidence.push(`a11yTagHits=${hits.length}/${targets.length}`);
      if (hits.length > 0) posNote(positive, `Static metadata covers: ${hits.join(', ')}.`);
      if (hits.length < targets.length) {
        posNote(
          negative,
          `Missing requested/preferred a11y tag(s): ${targets.filter((t) => !owned.has(t)).join(', ')}.`,
        );
      }
    } else {
      score += Math.min(1.2, owned.size * 0.25);
    }

    if ((mA11y?.wcagNormativeCriteria.length ?? 0) >= 3) {
      score += 0.5;
      posNote(
        positive,
        `Documents ${mA11y!.wcagNormativeCriteria.length} normative WCAG 2.2 criteria.`,
      );
    }
    if ((mA11y?.apgPatterns.length ?? 0) > 0) {
      score += 0.3;
      posNote(positive, `References APG pattern(s): ${mA11y!.apgPatterns.join(', ')}.`);
    }
    if ((mA11y?.knownIssues.length ?? 0) > 0) {
      score -= Math.min(2.5, mA11y!.knownIssues.length * 1.0);
      posNote(negative, `Known accessibility issue(s): ${mA11y!.knownIssues.join('; ')}.`);
    }

    if (mA11y?.runtimeVerified) {
      score += 1.4;
      posNote(positive, 'Runtime accessibility verified within documented scope.');
    } else {
      // Static descriptors NEVER claim 10/10 accessibility!
      score = Math.min(score, 8.2);
      constraints.push('runtime-a11y-verification-required');
      missing.push(
        'Runtime DOM, keyboard focus, screen-reader, and contrast checks remain unverified (runtimeVerified=false).',
      );
    }

    results.push(
      buildEval({
        criterion: 'accessibility',
        score,
        weight: weights.accessibility,
        confidence: mA11y?.runtimeVerified ? 'HIGH' : 'MEDIUM',
        verificationStatus: mA11y?.runtimeVerified ? 'PROJECT_VERIFIED' : 'STATIC_METADATA',
        evidence: [...evidence, `runtimeVerified=${Boolean(mA11y?.runtimeVerified)}`],
        positiveFactors: positive,
        negativeFactors: negative,
        missingEvidence: missing,
        relevantConstraints: constraints,
        rationale:
          'Evaluates static WCAG/APG coverage, known issues, and runtime verification status honestly.',
      }),
    );
  }

  // =========================================================================
  // 5. RESPONSIVENESS (default 10%)
  // =========================================================================
  {
    const r = m?.responsive;
    let score = 5.5;
    const evidence: string[] = [];
    const positive: string[] = [];
    const negative: string[] = [];
    const missing: string[] = [];

    const targets = [...(req.requiredResponsive ?? []), ...(req.preferredResponsive ?? [])];
    if (targets.length > 0) {
      const hits = targets.filter((t) => checkResponsiveCapability(d, t));
      const ratio = hits.length / targets.length;
      score += ratio * 2.4 - (1 - ratio) * 1.5;
      evidence.push(`responsiveHits=${hits.length}/${targets.length}`);
      if (hits.length > 0)
        posNote(positive, `Supports designed responsive behaviors: ${hits.join(', ')}.`);
      if (hits.length < targets.length) {
        posNote(
          negative,
          `Missing responsive behavior(s): ${targets.filter((t) => !checkResponsiveCapability(d, t)).join(', ')}.`,
        );
      }
    }

    if (r) {
      evidence.push(`reflow=${r.reflowStrategy}`);
      if (r.touchFriendly) {
        score += 0.6;
        posNote(positive, 'Touch-friendly ergonomics designed.');
      } else {
        score -= 0.4;
        posNote(negative, 'touchFriendly=false (review target sizes for mobile/touch).');
      }
      if (r.containerQuerySuitable) {
        score += 0.4;
        posNote(positive, 'Suitable for container-query narrow adaptation.');
      }
      if (r.rtlSupport === 'DESIGNED_LOGICAL_PROPERTIES') {
        score += 0.4;
        posNote(positive, 'Uses logical CSS properties for RTL parity.');
      }
      if (r.verificationStatus === 'DESIGNED_BEHAVIOR' || r.verificationStatus === 'UNVERIFIED') {
        missing.push(
          `Responsive behavior status is '${r.verificationStatus}' (not browser-tested).`,
        );
      }
    }

    results.push(
      buildEval({
        criterion: 'responsiveness',
        score,
        weight: weights.responsiveness,
        confidence: r?.verificationStatus === 'RUNTIME_TESTED' ? 'HIGH' : 'MEDIUM',
        verificationStatus:
          r?.verificationStatus === 'RUNTIME_TESTED' ? 'PROJECT_VERIFIED' : 'STATIC_METADATA',
        evidence,
        positiveFactors: positive,
        negativeFactors: negative,
        missingEvidence: missing,
        relevantConstraints: [],
        rationale:
          'Evaluates narrow-container adaptation, reflow strategy, touch ergonomics, container queries, and RTL logical properties.',
      }),
    );
  }

  // =========================================================================
  // 6. CUSTOMIZATION (default 8% — independent deep evaluation!)
  // =========================================================================
  {
    let score = 5.0;
    const evidence: string[] = [];
    const positive: string[] = [];
    const negative: string[] = [];
    const missing: string[] = [];
    const constraints: string[] = [];

    if (d.tokenDependencies.noHardcodedValues) {
      score += 1.3;
      posNote(
        positive,
        'Token-driven styling (noHardcodedValues=true) supports rebranding without forks.',
      );
    } else {
      score -= 2.2;
      posNote(
        negative,
        'Contains hardcoded styling values requiring manual source edits to customize.',
      );
    }

    if (m) {
      const seedCount = m.stylingRequirements.baseArchitectureSeedRoles.length;
      if (seedCount === 0) {
        score += 0.5;
        posNote(positive, 'Zero C38 seed-token overrides needed for full customization.');
      } else {
        score -= Math.min(0.8, seedCount * 0.2);
        posNote(negative, `Depends on ${seedCount} C38 base-architecture seed token(s).`);
      }

      const populatedDims = [
        m.variantDimensions.visual,
        m.variantDimensions.size,
        m.variantDimensions.density,
        m.variantDimensions.layout,
        m.variantDimensions.interaction,
        m.variantDimensions.state,
        m.variantDimensions.theme,
      ].filter((a) => a.length > 0).length;
      score += Math.min(1.4, (populatedDims - 2) * 0.3);
      evidence.push(`variantDimensions=${populatedDims}/7`);
      if (populatedDims >= 5) {
        posNote(positive, `High variant flexibility (${populatedDims}/7 structured dimensions).`);
      } else if (req.requireVariantFlexibility && populatedDims < 4) {
        score -= 1.0;
        posNote(
          negative,
          `Limited variant flexibility (${populatedDims}/7) for requireVariantFlexibility=true.`,
        );
      }

      const totalVariantOpts =
        m.variantDimensions.visual.length +
        m.variantDimensions.size.length +
        m.variantDimensions.density.length +
        m.variantDimensions.layout.length;
      if (totalVariantOpts >= 8) {
        score += 0.4;
        posNote(
          positive,
          `Rich preset matrix (${totalVariantOpts} visual/size/density/layout options).`,
        );
      }

      if (
        m.stylingRequirements.themeCompatibility === 'DUAL_THEME_CAPABLE' ||
        m.stylingRequirements.themeCompatibility === 'THEME_AGNOSTIC'
      ) {
        score += 0.6;
        posNote(positive, 'Full theme adaptability without custom overrides.');
      } else if (req.requireThemingFlexibility) {
        score -= 1.5;
        posNote(
          negative,
          `Theme mode '${m.stylingRequirements.themeCompatibility}' restricts theming flexibility.`,
        );
      }

      if (!m.stylingRequirements.tailwindRequired) {
        score += 0.5;
        posNote(positive, 'Styling-system agnostic (Tailwind not required).');
      } else {
        score -= 0.7;
        posNote(negative, 'Tightly coupled to Tailwind utility classes.');
      }

      if (m.stylingRequirements.brownfieldAdaptable) {
        score += 0.4;
        posNote(positive, 'Explicitly adaptable to brownfield token systems.');
      }

      const configurableProps = m.props.filter(
        (p) =>
          p.controlMode === 'CONTROLLED' ||
          p.controlMode === 'DUAL' ||
          (p.allowedValues?.length ?? 0) > 0,
      ).length;
      score += Math.min(0.8, configurableProps * 0.25);
      evidence.push(`configurableProps=${configurableProps}/${m.props.length}`);
      if (m.props.some((p) => Boolean(p.a11yImplications))) {
        score += 0.3;
        posNote(positive, 'Documents accessibility-preserving prop constraints.');
      }

      // Integration coupling via required composition children
      const reqChildren = d.compositionRelations.filter((r) => r.required).length;
      if (reqChildren >= 2) {
        score -= Math.min(1.0, reqChildren * 0.35);
        posNote(
          negative,
          `Coupled to ${reqChildren} required child component(s); customization affects composite subtree.`,
        );
      }

      if (req.customizationPriority === 'HIGH' && m.variantDimensions.density.length === 0) {
        score -= 0.6;
        posNote(negative, 'No density configurability declared under HIGH customizationPriority.');
      }
      constraints.push(`customizationPriority=${req.customizationPriority}`);
    }

    if (d.availabilityStatus === 'UIFORGE_DESCRIPTOR') {
      missing.push(
        'Descriptor-only: source-copy modification effort cannot be measured until emitted.',
      );
    }

    results.push(
      buildEval({
        criterion: 'customization',
        score,
        weight: weights.customization,
        confidence: m ? 'MEDIUM' : 'LOW',
        verificationStatus: 'STATIC_METADATA',
        evidence,
        positiveFactors: positive,
        negativeFactors: negative,
        missingEvidence: missing,
        relevantConstraints: constraints,
        rationale:
          'Evaluates token adaptability, variant flexibility, theme/density/typography configurability, a11y-safe props, Tailwind coupling, and child integration coupling.',
      }),
    );
  }

  // =========================================================================
  // 7. DEPENDENCY COST (default 7%)
  // =========================================================================
  {
    const depEval = evaluateDependencyStatus(d, installedDeps);
    let score = 9.0;
    const evidence: string[] = [`adoptionReadiness=${depEval.status}`];
    const positive: string[] = [];
    const negative: string[] = [];
    const missing: string[] = [];
    const constraints: string[] = [];

    const reqDeps = m?.dependencyProfile.requiredDependencies ?? [];
    const optDeps = m?.dependencyProfile.optionalDependencies ?? [];
    const peerDeps = m?.dependencyProfile.peerDependencies ?? [];
    const totalDeclared = Math.max(d.runtimeDependencies.length, reqDeps.length + optDeps.length);

    if (!depEval.hasExternalDeps) {
      score = 9.4;
      posNote(
        positive,
        'Zero external runtime dependencies (minimal bundle and supply-chain cost).',
      );
    } else if (depEval.status === 'IMMEDIATELY_COMPATIBLE') {
      score = 8.4;
      posNote(positive, 'All declared dependencies are already locally installed.');
    } else if (depEval.status === 'OPTIONAL_INSTALL_AVAILABLE') {
      score = Math.max(5.5, 7.6 - optDeps.length * 0.5);
      posNote(positive, 'Core pattern works without installing optional package(s).');
      posNote(negative, depEval.details);
    } else if (depEval.status === 'APPROVAL_REQUIRED') {
      score = Math.max(2.0, 4.6 - reqDeps.length * 0.7);
      posNote(negative, depEval.details);
      constraints.push('dependency-install-approval-required');
    }

    if (totalDeclared > 2) {
      score -= Math.min(1.5, (totalDeclared - 2) * 0.4);
      posNote(
        negative,
        `High incremental package footprint (${totalDeclared} declared dependencies).`,
      );
    }

    // Version conflict inspection against projectContext.installedDepVersions
    const versionMap = req.projectContext?.installedDepVersions ?? {};
    for (const dep of [...reqDeps, ...optDeps, ...peerDeps]) {
      const installedVer = versionMap[dep.packageName];
      if (installedVer && dep.versionConstraint) {
        if (!dep.versionConstraint.includes(installedVer.split('.')[0]!)) {
          score -= 1.8;
          posNote(
            negative,
            `Potential version mismatch for '${dep.packageName}': installed '${installedVer}' vs constraint '${dep.versionConstraint}'.`,
          );
          evidence.push(`versionConflict=${dep.packageName}`);
        } else {
          evidence.push(`versionAligned=${dep.packageName}:${installedVer}`);
        }
      }
    }

    if (m?.dependencyProfile.externalNetworkRequired) {
      score -= 1.2;
      posNote(negative, 'Requires external network assets/requests.');
    }
    if (d.license.status === 'APPROVED_WITH_RESTRICTIONS') {
      score -= 1.0;
      posNote(negative, 'Restricted optional candidate introduces legal/review overhead.');
    }

    if (totalDeclared > 0 && Object.keys(versionMap).length === 0) {
      missing.push(
        'No installedDepVersions map supplied for transitive version-conflict checking.',
      );
    }

    results.push(
      buildEval({
        criterion: 'dependencyCost',
        score,
        weight: weights.dependencyCost,
        confidence:
          Object.keys(versionMap).length > 0 || !depEval.hasExternalDeps ? 'MEDIUM' : 'LOW',
        verificationStatus: !depEval.hasExternalDeps ? 'CATALOGUE_VERIFIED' : 'STATIC_METADATA',
        evidence,
        positiveFactors: positive,
        negativeFactors: negative,
        missingEvidence: missing,
        relevantConstraints: constraints,
        rationale:
          'Evaluates zero-dep advantage, already-installed reuse, optional vs required install burden, version conflicts, and external network overhead.',
      }),
    );
  }

  // =========================================================================
  // 8. MAINTENANCE STATUS (default 5% — honest, NEVER auto-maxed!)
  // =========================================================================
  {
    const ver = m?.sourceVersion;
    const isProjectOwned = req.projectContext?.projectOwnedComponentIds?.includes(d.id) ?? false;
    const depNote = req.projectContext?.deprecationNotes?.[d.id];
    const ageDays = req.projectContext?.maintenanceEvidenceAgeDays?.[d.id];
    const verifiedUpstream = req.projectContext?.verifiedUpstreamVersions?.[d.id];

    let score = 4.5;
    let confidence: RequirementConfidence = 'UNKNOWN';
    let verificationStatus: RankingVerificationStatus = 'UNKNOWN';
    const evidence: string[] = [];
    const positive: string[] = [];
    const negative: string[] = [];
    const missing: string[] = [];
    const constraints: string[] = [];

    if (depNote) {
      score = 2.0;
      confidence = 'HIGH';
      verificationStatus = 'PROJECT_VERIFIED';
      posNote(negative, `Deprecated/superseded: ${depNote}`);
      constraints.push('deprecated-component');
      evidence.push('deprecated=true');
    } else if (isProjectOwned) {
      score = 7.8;
      confidence = 'MEDIUM';
      verificationStatus = 'PROJECT_VERIFIED';
      posNote(
        positive,
        'Owned directly inside the project repository (clear maintenance ownership).',
      );
      evidence.push('projectOwned=true');
    } else if (ver?.versionStatus === 'CATALOGUE_REVISION') {
      // Conceptual UIForge descriptor — explicitly NOT granted 10/10!
      score = 6.2;
      confidence = 'MEDIUM';
      verificationStatus = 'CATALOGUE_VERIFIED';
      posNote(positive, `Tracked internally at catalogue revision ${ver.catalogueRevision}.`);
      posNote(
        negative,
        'Conceptual descriptor only — no executable implementation lifecycle or release cadence exists yet.',
      );
      missing.push(
        'No executable component package maintenance metrics exist for conceptual descriptors.',
      );
      evidence.push(`versionStatus=CATALOGUE_REVISION:${ver.catalogueRevision}`);
    } else if (verifiedUpstream) {
      score = 7.2;
      confidence = 'MEDIUM';
      verificationStatus = 'PROJECT_VERIFIED';
      posNote(positive, `Caller supplied verified upstream version '${verifiedUpstream}'.`);
      evidence.push(`verifiedUpstreamVersion=${verifiedUpstream}`);
    } else if (
      ver?.versionStatus === 'UNVERIFIED_LATEST' ||
      (ver?.externalSourceVersions.length ?? 0) > 0
    ) {
      score = 4.6;
      confidence = 'LOW';
      verificationStatus = 'UNVERIFIED';
      posNote(
        negative,
        'External reference upstream version is UNVERIFIED_LATEST (live maintenance status unverified).',
      );
      missing.push(
        'Upstream npm/GitHub commit freshness, release cadence, and CVE status were not queried offline.',
      );
      evidence.push(`versionStatus=${ver?.versionStatus ?? 'UNVERIFIED_LATEST'}`);
    } else {
      score = 4.0;
      confidence = 'UNKNOWN';
      verificationStatus = 'UNKNOWN';
      posNote(negative, 'No verifiable maintenance or version evidence available.');
      missing.push('Source revision and maintenance evidence unknown.');
      evidence.push('versionStatus=UNKNOWN');
    }

    if (m?.licensing.classification === 'RESTRICTED_OPTIONAL') {
      score -= 0.7;
      posNote(
        negative,
        'Restricted Phase 02.5 candidate requires ongoing legal/a11y review tracking.',
      );
    }
    if (ageDays !== undefined) {
      evidence.push(`evidenceAgeDays=${ageDays}`);
      if (ageDays > 365) {
        score -= 1.4;
        posNote(negative, `Maintenance evidence is stale (${ageDays} days old > 365).`);
      } else if (ageDays <= 90) {
        score += 0.5;
        posNote(positive, `Recent maintenance evidence (${ageDays} days old).`);
      }
    }

    if (d.compositionRelations.filter((r) => r.required).length >= 2) {
      score -= 0.4;
      posNote(negative, 'Multi-child composite increases future migration/upgrade surface.');
    }

    results.push(
      buildEval({
        criterion: 'maintenanceStatus',
        applicability: ver ? 'APPLICABLE' : 'PARTIAL',
        score,
        weight: weights.maintenanceStatus,
        confidence,
        verificationStatus,
        evidence,
        positiveFactors: positive,
        negativeFactors: negative,
        missingEvidence: missing,
        relevantConstraints: constraints,
        rationale:
          'Distinguishes project-owned, deprecated, catalogue-only descriptor, and unverified external maintenance honestly without fabricating upstream health.',
      }),
    );
  }

  return results;
}
