import {
  ErrorCategory,
  ErrorCode,
  UIForgeError,
  type DesignContext,
  type GeneratedVisualDirectionCandidate,
  type HardConstraintCheck,
  type ReferenceIntelligenceReport,
  type SelectionCriterionKey,
  type SelectionWeights,
  type VisualDirectionCandidateSet,
} from '@uiforge/contracts';

export const CRITERION_KEYS: ReadonlyArray<SelectionCriterionKey> = [
  'brandFit',
  'audienceFit',
  'readability',
  'contentFit',
  'usability',
  'distinctiveness',
  'technicalFeasibility',
  'accessibility',
];

const DEFAULT_WEIGHTS: SelectionWeights = {
  brandFit: 0.15,
  audienceFit: 0.14,
  readability: 0.13,
  contentFit: 0.12,
  usability: 0.14,
  distinctiveness: 0.08,
  technicalFeasibility: 0.1,
  accessibility: 0.14,
};

function normalizeWeights(raw: SelectionWeights): SelectionWeights {
  let sum = 0;
  for (const key of CRITERION_KEYS) {
    sum += raw[key];
  }
  if (!Number.isFinite(sum) || sum <= 0) {
    throw new UIForgeError({
      code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
      category: ErrorCategory.VALIDATION,
      message: 'Selection weights must sum to a positive finite number.',
    });
  }
  const normalized = {} as SelectionWeights;
  let running = 0;
  for (let i = 0; i < CRITERION_KEYS.length; i++) {
    const k = CRITERION_KEYS[i]!;
    if (i === CRITERION_KEYS.length - 1) {
      normalized[k] = Number((1 - running).toFixed(4));
    } else {
      const val = Number((raw[k] / sum).toFixed(4));
      normalized[k] = val;
      running += val;
    }
  }
  return normalized;
}

/**
 * Computes transparent, context-adjusted selection weights summing strictly to 1.0000,
 * with explicit justification per criterion and validated optional caller overrides.
 */
export function computeContextualWeights(
  context: DesignContext,
  overrides?: Partial<SelectionWeights>,
): {
  weights: SelectionWeights;
  justifications: Record<SelectionCriterionKey, string>;
  warnings: string[];
} {
  const warnings: string[] = [];
  const raw: SelectionWeights = { ...DEFAULT_WEIGHTS };
  const d = context.dimensions;

  const justifications: Record<SelectionCriterionKey, string> = {
    brandFit: 'Default weight reflects alignment with stated brand identity and visual exclusions.',
    audienceFit: 'Default weight measures suitability for user roles, expertise, and devices.',
    readability: 'Default weight protects hierarchy, measure, and low cognitive load.',
    contentFit: 'Default weight reflects alignment with real content volume and density.',
    usability: 'Default weight ensures clear journeys, interaction states, and error recovery.',
    distinctiveness:
      'Bounded lower default so aesthetic novelty never outranks usability or accessibility.',
    technicalFeasibility: 'Default weight captures stack alignment and implementation risk.',
    accessibility: 'Elevated baseline weight reflects mandatory WCAG 2.2 AA inclusion goals.',
  };

  const isHighStakes =
    ['healthcare', 'fintech', 'administration'].includes(d.industry.primaryIndustry) ||
    d.industry.secondaryIndustries.some((s) =>
      ['healthcare', 'fintech', 'administration'].includes(s),
    );
  if (isHighStakes) {
    raw.accessibility += 0.04;
    raw.readability += 0.03;
    raw.usability += 0.03;
    raw.distinctiveness -= 0.03;
    justifications.accessibility = `Boosted for high-stakes '${d.industry.primaryIndustry}' trust and inclusion expectations.`;
    justifications.readability = `Boosted for unambiguous reading and numeric/clinical comprehension in '${d.industry.primaryIndustry}'.`;
    justifications.usability = `Boosted for error-resistant workflows in '${d.industry.primaryIndustry}'.`;
    justifications.distinctiveness = `Tempered for '${d.industry.primaryIndustry}' so novelty does not erode user trust.`;
  }

  if (d.industry.primaryIndustry === 'editorial') {
    raw.readability += 0.05;
    raw.contentFit += 0.03;
    justifications.readability = 'Boosted for sustained long-form editorial reading comprehension.';
    justifications.contentFit = 'Boosted to prioritize editorial pacing and prose structure.';
  }

  if (d.industry.primaryIndustry === 'portfolio') {
    raw.distinctiveness += 0.05;
    raw.brandFit += 0.04;
    justifications.distinctiveness =
      'Boosted because portfolio differentiation directly supports creative presentation.';
    justifications.brandFit = 'Boosted to preserve authentic creator voice.';
  }

  if (d.existingVisualIdentity.preservationRequired) {
    raw.technicalFeasibility += 0.05;
    raw.brandFit += 0.03;
    justifications.technicalFeasibility =
      'Boosted because brownfield preservation favors low-churn alignment with existing stack/components.';
    justifications.brandFit =
      'Boosted to honor existing brownfield brand tokens, fonts, and design systems.';
  }

  if (d.accessibilityRequirements.explicitUserNeeds.length > 0) {
    raw.accessibility += 0.05;
    justifications.accessibility =
      'Boosted further to reflect explicit project accessibility requirements beyond baseline AA.';
  }

  if (overrides) {
    const validKeySet = new Set<string>(CRITERION_KEYS);
    for (const [k, v] of Object.entries(overrides)) {
      if (!validKeySet.has(k)) {
        throw new UIForgeError({
          code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
          category: ErrorCategory.VALIDATION,
          message: `Unknown selection criterion weight override '${k}'.`,
        });
      }
      if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) {
        throw new UIForgeError({
          code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
          category: ErrorCategory.VALIDATION,
          message: `Weight override for '${k}' must be a finite non-negative number.`,
        });
      }
      raw[k as SelectionCriterionKey] = v;
      justifications[k as SelectionCriterionKey] =
        `Caller-supplied weight override (${v}) applied and normalized across criteria.`;
    }
  }

  // Clamp tiny negatives before normalizing
  for (const k of CRITERION_KEYS) {
    if (raw[k] < 0) raw[k] = 0;
  }

  const weights = normalizeWeights(raw);

  // Validate safety thresholds strictly against NORMALIZED weights so extreme
  // caller ratios (e.g., { brandFit: 100, usability: 100 }) cannot suppress warnings
  // and uniformly scaled overrides (e.g., all 0.05 -> 0.125 each) do not false-alarm.
  if (overrides) {
    if (weights.accessibility < 0.08) {
      warnings.push(
        `Low normalized accessibility weight (${weights.accessibility.toFixed(4)}) after overrides; non-compensable WCAG 2.2 AA hard constraint still blocks violating candidates.`,
      );
    }
    if (weights.usability < 0.08) {
      warnings.push(
        `Low normalized usability weight (${weights.usability.toFixed(4)}) after overrides; verify interaction usability is not overshadowed by aesthetic weights.`,
      );
    }
    if (weights.distinctiveness > 0.35) {
      warnings.push(
        `High normalized distinctiveness weight (${weights.distinctiveness.toFixed(4)}) after overrides; verify aesthetic bias does not overshadow usability or readability.`,
      );
    }
  }

  return {
    weights,
    justifications,
    warnings,
  };
}

/**
 * Evaluates all six non-compensable hard constraints for a single candidate.
 * A high weighted heuristic score can NEVER override a failed hard constraint.
 */
export function evaluateHardConstraints(params: {
  candidate: GeneratedVisualDirectionCandidate;
  context: DesignContext;
  candidateSet: VisualDirectionCandidateSet;
  referenceReport?: ReferenceIntelligenceReport;
}): HardConstraintCheck[] {
  const { candidate, context, candidateSet, referenceReport } = params;
  const checks: HardConstraintCheck[] = [];

  // 1. HC-A11Y-FLOOR: WCAG 2.2 AA normative floor & zero unresolved AA-threatening conflicts
  const a11yConflict = context.crossDimensionAnalysis.conflicts.some(
    (c) => c.severity === 'CRITICAL' && c.dimensions.includes('accessibilityRequirements'),
  );
  const contrastMentionsAa =
    candidate.strategies.colorStrategy.contrastFloor.includes('4.5:1') &&
    candidate.strategies.colorStrategy.contrastFloor.includes('3:1');
  const touchText = candidate.strategies.responsiveBehavior.touchAndKeyboardUsability.join(' ');
  const targetMentionsAa = touchText.includes('SC 2.5.8');
  const keyboardAndFocusMentionsAa = /SC 2\.1\.1/i.test(touchText) && /SC 2\.4\.7/i.test(touchText);
  const a11yPassed =
    !a11yConflict && contrastMentionsAa && targetMentionsAa && keyboardAndFocusMentionsAa;
  checks.push({
    constraintId: 'HC-A11Y-FLOOR',
    description: 'WCAG 2.2 AA normative contrast, target size, keyboard, and focus floors intact.',
    passed: a11yPassed,
    verificationStatus: a11yPassed ? 'VERIFIED' : 'VIOLATED',
    nonCompensable: true,
    evidence: a11yConflict
      ? 'CRITICAL accessibility conflict exists in DesignContext.'
      : contrastMentionsAa && targetMentionsAa && keyboardAndFocusMentionsAa
        ? 'Candidate enforces SC 1.4.3 (4.5:1), SC 1.4.11 (3:1), SC 2.5.8 (24×24px), SC 2.1.1 (keyboard), and SC 2.4.7 (visible focus).'
        : 'Candidate is missing explicit WCAG 2.2 AA normative contrast, target-size, keyboard, or focus-visible floor.',
  });

  // 2. HC-USER-EXCLUSIONS: Explicit user avoidances/exclusions (theme, style, motion)
  const avoidLower = [
    ...context.dimensions.brandIdentity.explicitAvoidances,
    ...context.preservedConstraints.explicitExclusions,
  ]
    .join(' | ')
    .toLowerCase();
  const intentLower = context.originalUserIntent.toLowerCase();
  const darkAvoided =
    /\bdark(?:\s+mode|\s+theme)?\b/.test(avoidLower) ||
    /\b(?:no|never|neither|avoid|forbid|prohibit|exclude|without)\b[^|.]{0,25}\bdark(?:\s+mode|\s+theme)?\b|\bdark(?:\s+mode|\s+theme)?\s+(?:prohibited|forbidden|banned|excluded|not\s+allowed)\b/.test(
      intentLower,
    );
  const lightAvoided =
    /\blight(?:\s+mode|\s+theme)?\b/.test(avoidLower) ||
    /\b(?:no|never|neither|avoid|forbid|prohibit|exclude|without)\b[^|.]{0,25}\blight(?:\s+mode|\s+theme)?\b|\blight(?:\s+mode|\s+theme)?\s+(?:prohibited|forbidden|banned|excluded|not\s+allowed)\b/.test(
      intentLower,
    );
  // Every mode capable of activating the prohibited appearance violates the exclusion (including DUAL and SYSTEM!)
  const modes = candidate.strategies.colorStrategy.allowedThemeModes;
  const allowsDarkVariant = modes.some((m) => m === 'DARK' || m === 'DUAL' || m === 'SYSTEM');
  const allowsLightVariant = modes.some((m) => m === 'LIGHT' || m === 'DUAL' || m === 'SYSTEM');
  const motionProhibited =
    /\b(?:(?:no|avoid|zero|disable|without)\s+(?:any\s+)?(?:animations?|motion)|static\s+(?:ui|interface)\s+only|(?:animations?|motion)\s+(?:prohibited|forbidden|banned|disabled))\b/.test(
      `${intentLower} | ${avoidLower}`,
    );
  const honorsStaticMotion =
    !motionProhibited || /0ms/i.test(candidate.strategies.motionStrategy.motionRestraint);

  // Enforce explicit exclusions across ALL 12 canonical directions (plus custom VDIR-* stems)
  const styleBanMap: ReadonlyArray<{ regex: RegExp; dirId: string; label: string }> = [
    { regex: /\beditorial\b/, dirId: 'VDIR-EDITORIAL', label: 'editorial' },
    { regex: /\bminimal(?:ist|ism)?\b/, dirId: 'VDIR-MINIMALIST', label: 'minimalist' },
    { regex: /\bswiss(?:[\s-]inspired)?\b/, dirId: 'VDIR-SWISS', label: 'swiss' },
    { regex: /\bbrutal(?:ist|ism)?\b/, dirId: 'VDIR-BRUTALIST', label: 'brutalist' },
    { regex: /\bcorporate\b/, dirId: 'VDIR-CORPORATE', label: 'corporate' },
    { regex: /\bluxury\b/, dirId: 'VDIR-LUXURY', label: 'luxury' },
    { regex: /\btechnical\b/, dirId: 'VDIR-TECHNICAL', label: 'technical' },
    { regex: /\bplayful\b/, dirId: 'VDIR-PLAYFUL', label: 'playful' },
    { regex: /\bdata[\s-]dense\b/, dirId: 'VDIR-DATA-DENSE', label: 'data-dense' },
    { regex: /\bexperimental\b/, dirId: 'VDIR-EXPERIMENTAL', label: 'experimental' },
    {
      regex: /\bconsumer[\s-]friendly\b/,
      dirId: 'VDIR-CONSUMER-FRIENDLY',
      label: 'consumer-friendly',
    },
    { regex: /\bindustrial\b/, dirId: 'VDIR-INDUSTRIAL', label: 'industrial' },
  ];
  const combinedExclText = `${avoidLower} | ${intentLower}`;
  const violatedStyles: string[] = [];
  for (const ban of styleBanMap) {
    const bannedByUser = new RegExp(
      `\\b(?:avoid|no|never|neither|exclude|forbid|prohibit|do\\s+not|don'?t)\\b[^|.]{0,40}${ban.regex.source}|${ban.regex.source}[^|.]{0,15}\\b(?:prohibited|forbidden|banned|excluded)\\b`,
    ).test(combinedExclText);
    if (
      bannedByUser &&
      (candidate.primaryDirectionId === ban.dirId || candidate.secondaryDirectionId === ban.dirId)
    ) {
      violatedStyles.push(ban.label);
    }
  }
  // Support custom VDIR-* direction bans using their normalized ID slug
  const canonicalIds = new Set(styleBanMap.map((b) => b.dirId));
  for (const dirId of [candidate.primaryDirectionId, candidate.secondaryDirectionId]) {
    if (!dirId || canonicalIds.has(dirId)) continue;
    const slug = dirId.slice(5).toLowerCase();
    const escaped = slug.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replaceAll('-', '[\\s-]');
    const customBanned = new RegExp(
      `\\b(?:avoid|no|never|neither|exclude|forbid|prohibit|do\\s+not|don'?t)\\b[^|.]{0,40}\\b${escaped}\\b|\\b${escaped}\\b[^|.]{0,15}\\b(?:prohibited|forbidden|banned|excluded)\\b`,
    ).test(combinedExclText);
    if (customBanned) violatedStyles.push(slug);
  }

  const themeDarkViolation = darkAvoided && (allowsDarkVariant || modes.length === 0);
  const themeLightViolation = lightAvoided && (allowsLightVariant || modes.length === 0);
  const exclPassed =
    !themeDarkViolation &&
    !themeLightViolation &&
    honorsStaticMotion &&
    violatedStyles.length === 0;

  checks.push({
    constraintId: 'HC-USER-EXCLUSIONS',
    description: 'Zero violations of explicit user theme, style, or motion exclusions.',
    passed: exclPassed,
    verificationStatus: exclPassed ? 'VERIFIED' : 'VIOLATED',
    nonCompensable: true,
    evidence: exclPassed
      ? `Candidate preserves ${candidate.traceability.preservedExclusions.length} explicit exclusion(s) without contradiction (modes=[${modes.join(', ')}]).`
      : `Candidate violated an explicit user exclusion (themeDarkViolation=${themeDarkViolation}, themeLightViolation=${themeLightViolation}, staticMotionOk=${honorsStaticMotion}, violatedStyles=[${violatedStyles.join(', ')}], modes=[${modes.join(', ')}]).`,
  });

  // 3. HC-TECH-COMPAT: No CRITICAL technology or project-identity conflict
  const techConflict = context.crossDimensionAnalysis.conflicts.some(
    (c) =>
      c.severity === 'CRITICAL' &&
      (c.summary.includes('prohibits') ||
        c.summary.includes('Mismatched brownfield project identity') ||
        c.summary.includes('[Upstream CNF-')),
  );
  checks.push({
    constraintId: 'HC-TECH-COMPAT',
    description:
      'No unresolved CRITICAL stack prohibition or mismatched brownfield identity conflict.',
    passed: !techConflict,
    verificationStatus: techConflict ? 'VIOLATED' : 'VERIFIED',
    nonCompensable: true,
    evidence: techConflict
      ? 'CRITICAL technology/project-identity conflict blocks technical feasibility.'
      : 'No unresolved CRITICAL stack or repository-mismatch conflicts detected.',
  });

  // 4. HC-BRAND-MANDATE: Verify each mandatory BRAND_GUIDELINES rule individually;
  // never report an unchecked rule as satisfied!
  const mandatoryRules = referenceReport?.mandatoryBrandRules ?? [];
  const violatedBrandRules: string[] = [];
  const verifiedBrandRules: string[] = [];
  const unverifiedBrandRules: string[] = [];

  for (const rule of mandatoryRules) {
    const rLower = rule.toLowerCase();
    let checked = false;
    let violated = false;

    if (
      /\b(?:never|no|do\s+not|prohibit|forbid|ban)\b[^|]{0,30}\bdark\s+(?:mode|theme)\b/.test(
        rLower,
      ) ||
      /\bdark\s+(?:mode|theme)\s+(?:prohibited|forbidden|banned)\b/.test(rLower)
    ) {
      checked = true;
      if (allowsDarkVariant || modes.length === 0) violated = true;
    }
    if (
      /\b(?:never|no|do\s+not|prohibit|forbid|ban)\b[^|]{0,30}\blight\s+(?:mode|theme)\b/.test(
        rLower,
      ) ||
      /\blight\s+(?:mode|theme)\s+(?:prohibited|forbidden|banned)\b/.test(rLower)
    ) {
      checked = true;
      if (allowsLightVariant || modes.length === 0) violated = true;
    }
    for (const ban of styleBanMap) {
      if (
        new RegExp(
          `\\b(?:never|no|do\\s+not|prohibit|forbid|ban)\\b[^|]{0,30}${ban.regex.source}|${ban.regex.source}[^|]{0,15}\\b(?:prohibited|forbidden|banned)\\b`,
        ).test(rLower)
      ) {
        checked = true;
        if (
          candidate.primaryDirectionId === ban.dirId ||
          candidate.secondaryDirectionId === ban.dirId
        ) {
          violated = true;
        }
      }
    }

    if (!checked) {
      unverifiedBrandRules.push(rule);
    } else if (violated) {
      violatedBrandRules.push(rule);
    } else {
      verifiedBrandRules.push(rule);
    }
  }

  const brandVerificationStatus: 'VERIFIED' | 'VIOLATED' | 'UNVERIFIED' =
    violatedBrandRules.length > 0
      ? 'VIOLATED'
      : unverifiedBrandRules.length > 0
        ? 'UNVERIFIED'
        : 'VERIFIED';
  const brandMandatePassed = violatedBrandRules.length === 0;
  checks.push({
    constraintId: 'HC-BRAND-MANDATE',
    description: 'User-approved mandatory brand guidelines (Phase 08.5) are respected.',
    passed: brandMandatePassed,
    verificationStatus: brandVerificationStatus,
    nonCompensable: true,
    evidence:
      mandatoryRules.length === 0
        ? 'No mandatory user-approved brand guideline exclusions supplied.'
        : violatedBrandRules.length > 0
          ? `VIOLATED ${violatedBrandRules.length} mandatory brand rule(s): ${violatedBrandRules.join(' | ')}`
          : unverifiedBrandRules.length > 0
            ? `${verifiedBrandRules.length} verified, 0 violated, ${unverifiedBrandRules.length} UNVERIFIED (requires human/token verification: ${unverifiedBrandRules.join(' | ')}).`
            : `All ${verifiedBrandRules.length} checkable mandatory brand rule(s) verified compliant.`,
  });

  // 5. HC-SUITABILITY: Candidate was not marked UNSUITABLE in upstream Phase 08.1 assessment
  const upstreamUnsuitable = candidateSet.excludedOrDeferredDirections.some(
    (e) => e.directionId === candidate.primaryDirectionId && e.fit === 'UNSUITABLE',
  );
  checks.push({
    constraintId: 'HC-SUITABILITY',
    description: 'Candidate primary direction is not classified UNSUITABLE for the product.',
    passed: !upstreamUnsuitable,
    verificationStatus: upstreamUnsuitable ? 'VIOLATED' : 'VERIFIED',
    nonCompensable: true,
    evidence: upstreamUnsuitable
      ? `Primary direction '${candidate.primaryDirectionId}' is marked UNSUITABLE in compatibility check.`
      : `Primary direction '${candidate.primaryDirectionId}' passed compatibility gating.`,
  });

  // 6. HC-BROWNFIELD-PRESERVE: Existing brownfield identity respected outside explicit redesign
  const preserveRequired = context.dimensions.existingVisualIdentity.preservationRequired;
  const preservePassed =
    !preserveRequired || candidate.brownfieldPreservationMode === 'EVOLVE_EXISTING';
  checks.push({
    constraintId: 'HC-BROWNFIELD-PRESERVE',
    description:
      'Existing brownfield identity is preserved unless REDESIGN was explicitly authorized.',
    passed: preservePassed,
    verificationStatus: preservePassed ? 'VERIFIED' : 'VIOLATED',
    nonCompensable: true,
    evidence: preserveRequired
      ? preservePassed
        ? 'Candidate operates in EVOLVE_EXISTING mode preserving existing fonts, tokens, and components.'
        : `Brownfield preservation required, yet candidate uses '${candidate.brownfieldPreservationMode}'.`
      : 'Brownfield identity preservation is not required for this engagement.',
  });

  return checks;
}
