import type {
  DesignDecisionRecord,
  MotionDurationEntry,
  MotionDurationRole,
  MotionEasingEntry,
  MotionEasingRole,
  MotionInteractionKey,
  MotionTransitionRule,
  ProductSpecification,
} from '@uiforge/contracts';
import { detectZeroMotionIntent, hasActiveExclusion } from '../shared/polarity.js';
import { dedupeStrings } from '../utils.js';

export interface MotionGenerationOverrides {
  explicitMotionProhibited?: boolean;
  userPreferenceMode?: 'default' | 'reduced' | 'prohibited';
  allowOvershoot?: boolean;
  includeSpringApprox?: boolean;
  allowRedesign?: boolean;
  customDurations?: ReadonlyArray<MotionDurationEntry>;
  customEasings?: ReadonlyArray<MotionEasingEntry>;
  customTransitions?: ReadonlyArray<MotionTransitionRule>;
  explicitExclusions?: ReadonlyArray<string>;
}

export interface ExtractedMotionConstraints {
  productCategory: string;
  primaryDirection: string;
  secondaryDirection?: string;
  corpus: string;
  explicitMotionProhibited: boolean;
  userPreferenceMode: 'default' | 'reduced' | 'prohibited';
  prohibitsOvershoot: boolean;
  prohibitsBounce: boolean;
  prohibitsParallax: boolean;
  prohibitsAutoplay: boolean;
  prohibitsInfiniteDecorative: boolean;
  prohibitsScaleOnHover: boolean;
  prohibitsLayoutTransitions: boolean;
  hasMediaOrCarousel: boolean;
  hasHighFrequencyOperational: boolean;
  allowsOvershootByContext: boolean;
  includeSpringApprox: boolean;
  preservedExclusions: string[];
  contradictions: string[];
}

const REDUCED_DEFAULT_RE =
  /\b(?:reduced[- ]motion|prefers[- ]reduced[- ]motion|minimal\s+motion|vestibular|motion[- ]sensitive|calm\s+motion)\b/i;
const OVERSHOOT_SUBJ_RE = /\b(?:overshoot|spring|elastic)\b/i;
const BOUNCE_SUBJ_RE = /\bbounc(?:e|y|ing)\b/i;
const PARALLAX_SUBJ_RE = /\bparallax\b/i;
const AUTOPLAY_SUBJ_RE = /\bauto[- ]?play\b/i;
const INFINITE_SUBJ_RE =
  /\b(?:infinite|looping|continuous|pulsing)\s+(?:decorat(?:ive|ion)|animat|motion|spin)\b/i;
const SCALE_HOVER_SUBJ_RE = /\bscale\s+(?:on\s+)?hover\b/i;
const LAYOUT_ANIM_SUBJ_RE = /\blayout\s+(?:animations?|transitions?)\b/i;
const MEDIA_CAROUSEL_RE =
  /\b(?:carousel|slider|ticker|marquee|video|auto[- ]?rotat|slideshow|live\s+feed|animated\s+banner)\b/i;
const OPERATIONAL_RE =
  /\b(?:dashboard|console|terminal|trading|monitoring|telemetry|admin|crm|erp|ledger|healthcare|clinical|medical|accessibility[- ]first)\b/i;

function collectCorpus(
  decision: DesignDecisionRecord,
  spec: ProductSpecification | undefined,
  overrides: MotionGenerationOverrides,
): { corpus: string; exclusions: string[] } {
  const parts: string[] = [];
  const exclusions: string[] = [...decision.constraintsAndAssumptions.preservedExclusions];
  if (overrides.explicitExclusions) {
    exclusions.push(...overrides.explicitExclusions);
  }
  parts.push(decision.productName);
  parts.push(...decision.selectionRationale);
  parts.push(...exclusions);

  if (spec) {
    parts.push(spec.productContext.originalUserIntent);
    parts.push(spec.productContext.name);
    parts.push(spec.productContext.primaryCategory);
    parts.push(spec.productContext.summary);
    for (const p of [...spec.requiredPages.confirmed, ...spec.requiredPages.proposed]) {
      parts.push(p.name, p.purpose);
    }
    for (const fr of spec.functionalRequirements.items) {
      parts.push(fr.title, fr.description);
    }
    for (const nfr of spec.nonFunctionalRequirements.items) {
      parts.push(nfr.statement);
    }
    for (const vc of spec.visualConstraints.items) {
      parts.push(vc.statement);
      if (vc.bindingLevel === 'MANDATORY') {
        if (
          /\b(?:no|never|avoid|exclude|forbid|prohibit|ban|without|zero|static)\b/i.test(
            vc.statement,
          )
        ) {
          exclusions.push(vc.statement);
        }
      }
    }
    for (const tc of spec.technicalConstraints.constraints) {
      parts.push(tc.statement);
    }
  }

  return {
    corpus: parts.join(' | '),
    exclusions: dedupeStrings(exclusions),
  };
}

export function extractMotionConstraints(
  decision: DesignDecisionRecord,
  spec: ProductSpecification | undefined,
  eligibilityZeroMotion: boolean,
  overrides: MotionGenerationOverrides = {},
): ExtractedMotionConstraints {
  const primaryDirection = decision.selectedDirectionIds[0] ?? 'VDIR-MINIMALIST';
  const secondaryDirection = decision.selectedDirectionIds[1];
  const productCategory = spec?.productContext.primaryCategory ?? decision.productName;
  const { corpus, exclusions } = collectCorpus(decision, spec, overrides);
  const fullCheckText = `${exclusions.join(' | ')} | ${corpus}`;

  const explicitMotionProhibited = Boolean(
    eligibilityZeroMotion ||
    overrides.explicitMotionProhibited ||
    overrides.userPreferenceMode === 'prohibited' ||
    detectZeroMotionIntent(fullCheckText),
  );

  const contradictions: string[] = [];
  if (
    explicitMotionProhibited &&
    overrides.userPreferenceMode &&
    overrides.userPreferenceMode !== 'prohibited'
  ) {
    contradictions.push(
      `Caller requested userPreferenceMode='${overrides.userPreferenceMode}' while explicit motion prohibition is active; prohibition takes precedence.`,
    );
  }

  const userPreferenceMode: 'default' | 'reduced' | 'prohibited' = explicitMotionProhibited
    ? 'prohibited'
    : overrides.userPreferenceMode === 'reduced' || REDUCED_DEFAULT_RE.test(corpus)
      ? 'reduced'
      : 'default';

  const prohibitsOvershoot = hasActiveExclusion(fullCheckText, OVERSHOOT_SUBJ_RE);
  const prohibitsBounce = hasActiveExclusion(fullCheckText, BOUNCE_SUBJ_RE);
  const prohibitsParallax =
    hasActiveExclusion(fullCheckText, PARALLAX_SUBJ_RE) || userPreferenceMode !== 'default';
  const prohibitsAutoplay =
    hasActiveExclusion(fullCheckText, AUTOPLAY_SUBJ_RE) || userPreferenceMode !== 'default';
  const prohibitsInfiniteDecorative =
    hasActiveExclusion(fullCheckText, INFINITE_SUBJ_RE) ||
    explicitMotionProhibited ||
    userPreferenceMode === 'reduced' ||
    OPERATIONAL_RE.test(corpus);
  const prohibitsScaleOnHover = hasActiveExclusion(fullCheckText, SCALE_HOVER_SUBJ_RE);
  const prohibitsLayoutTransitions = hasActiveExclusion(fullCheckText, LAYOUT_ANIM_SUBJ_RE);
  const hasMediaOrCarousel = MEDIA_CAROUSEL_RE.test(corpus);
  const hasHighFrequencyOperational =
    OPERATIONAL_RE.test(corpus) ||
    primaryDirection === 'VDIR-DATA-DENSE' ||
    primaryDirection === 'VDIR-INDUSTRIAL' ||
    primaryDirection === 'VDIR-TECHNICAL';

  const expressiveDir =
    primaryDirection === 'VDIR-PLAYFUL' || primaryDirection === 'VDIR-EXPERIMENTAL';
  const allowsOvershootByContext = Boolean(
    !explicitMotionProhibited &&
    userPreferenceMode === 'default' &&
    !prohibitsOvershoot &&
    !prohibitsBounce &&
    !hasHighFrequencyOperational &&
    (overrides.allowOvershoot ?? expressiveDir),
  );
  const includeSpringApprox = Boolean(
    !explicitMotionProhibited &&
    userPreferenceMode === 'default' &&
    !prohibitsOvershoot &&
    !prohibitsBounce &&
    (overrides.includeSpringApprox ?? expressiveDir),
  );

  return {
    productCategory,
    primaryDirection,
    secondaryDirection,
    corpus,
    explicitMotionProhibited,
    userPreferenceMode,
    prohibitsOvershoot,
    prohibitsBounce,
    prohibitsParallax,
    prohibitsAutoplay,
    prohibitsInfiniteDecorative,
    prohibitsScaleOnHover,
    prohibitsLayoutTransitions,
    hasMediaOrCarousel,
    hasHighFrequencyOperational,
    allowsOvershootByContext,
    includeSpringApprox,
    preservedExclusions: exclusions,
    contradictions,
  };
}

type DurationMap = Record<MotionDurationRole, number>;

const DIRECTION_DURATIONS: Record<string, DurationMap> = {
  'VDIR-EDITORIAL': {
    instant: 0,
    micro: 110,
    'hover-press': 140,
    'state-change': 200,
    'expand-collapse': 260,
    'overlay-dialog': 280,
    navigation: 300,
    'entrance-exit': 340,
  },
  'VDIR-MINIMALIST': {
    instant: 0,
    micro: 90,
    'hover-press': 120,
    'state-change': 160,
    'expand-collapse': 210,
    'overlay-dialog': 230,
    navigation: 240,
    'entrance-exit': 260,
  },
  'VDIR-SWISS': {
    instant: 0,
    micro: 80,
    'hover-press': 100,
    'state-change': 140,
    'expand-collapse': 180,
    'overlay-dialog': 200,
    navigation: 210,
    'entrance-exit': 220,
  },
  'VDIR-BRUTALIST': {
    instant: 0,
    micro: 40,
    'hover-press': 60,
    'state-change': 90,
    'expand-collapse': 110,
    'overlay-dialog': 120,
    navigation: 120,
    'entrance-exit': 140,
  },
  'VDIR-CORPORATE': {
    instant: 0,
    micro: 90,
    'hover-press': 110,
    'state-change': 150,
    'expand-collapse': 200,
    'overlay-dialog': 220,
    navigation: 240,
    'entrance-exit': 250,
  },
  'VDIR-LUXURY': {
    instant: 0,
    micro: 120,
    'hover-press': 150,
    'state-change': 220,
    'expand-collapse': 280,
    'overlay-dialog': 320,
    navigation: 340,
    'entrance-exit': 380,
  },
  'VDIR-TECHNICAL': {
    instant: 0,
    micro: 70,
    'hover-press': 90,
    'state-change': 120,
    'expand-collapse': 160,
    'overlay-dialog': 180,
    navigation: 190,
    'entrance-exit': 200,
  },
  'VDIR-PLAYFUL': {
    instant: 0,
    micro: 100,
    'hover-press': 120,
    'state-change': 170,
    'expand-collapse': 230,
    'overlay-dialog': 250,
    navigation: 260,
    'entrance-exit': 290,
  },
  'VDIR-DATA-DENSE': {
    instant: 0,
    micro: 60,
    'hover-press': 80,
    'state-change': 110,
    'expand-collapse': 150,
    'overlay-dialog': 170,
    navigation: 180,
    'entrance-exit': 180,
  },
  'VDIR-EXPERIMENTAL': {
    instant: 0,
    micro: 110,
    'hover-press': 140,
    'state-change': 210,
    'expand-collapse': 270,
    'overlay-dialog': 300,
    navigation: 320,
    'entrance-exit': 360,
  },
  'VDIR-CONSUMER': {
    instant: 0,
    micro: 90,
    'hover-press': 120,
    'state-change': 160,
    'expand-collapse': 220,
    'overlay-dialog': 240,
    navigation: 260,
    'entrance-exit': 280,
  },
  'VDIR-INDUSTRIAL': {
    instant: 0,
    micro: 60,
    'hover-press': 80,
    'state-change': 110,
    'expand-collapse': 140,
    'overlay-dialog': 160,
    navigation: 160,
    'entrance-exit': 170,
  },
};

const DURATION_ORDER: ReadonlyArray<{
  role: MotionDurationRole;
  travelContext: MotionDurationEntry['travelContext'];
  rationale: string;
}> = [
  {
    role: 'instant',
    travelContext: 'none',
    rationale: 'Immediate state switches, focus visibility, and explicit zero-motion compliance.',
  },
  {
    role: 'micro',
    travelContext: 'in-place',
    rationale: 'Subtle color/opacity cues on high-frequency toggles and indicators.',
  },
  {
    role: 'hover-press',
    travelContext: 'in-place',
    rationale: 'Tactile pointer feedback without delaying action perception.',
  },
  {
    role: 'state-change',
    travelContext: 'small-element',
    rationale: 'Selection rings, tabs, and checked states communicating change clearly.',
  },
  {
    role: 'expand-collapse',
    travelContext: 'medium-panel',
    rationale: 'Disclosures and accordions reflecting spatial reveal size.',
  },
  {
    role: 'overlay-dialog',
    travelContext: 'medium-panel',
    rationale: 'Modal/popover appearance anchoring attention without sluggish gating.',
  },
  {
    role: 'navigation',
    travelContext: 'viewport-region',
    rationale: 'Drawer or view transitions oriented without blocking task flow.',
  },
  {
    role: 'entrance-exit',
    travelContext: 'viewport-region',
    rationale:
      'Largest contextual travel allowance; still bounded to avoid sluggishness (UX heuristic, not normative WCAG limit).',
  },
];

export function buildDurationRoles(
  constraints: ExtractedMotionConstraints,
  overrides: MotionGenerationOverrides = {},
): MotionDurationEntry[] {
  if (overrides.customDurations?.length) {
    return overrides.customDurations.map((d) => ({ ...d }));
  }

  const base =
    DIRECTION_DURATIONS[constraints.primaryDirection] ?? DIRECTION_DURATIONS['VDIR-MINIMALIST']!;
  const sec = constraints.secondaryDirection
    ? DIRECTION_DURATIONS[constraints.secondaryDirection]
    : undefined;

  return DURATION_ORDER.map((meta) => {
    let ms: number;
    if (constraints.explicitMotionProhibited) {
      ms = 0;
    } else {
      const blended = sec
        ? Math.round((base[meta.role] * 0.7 + sec[meta.role] * 0.3) / 10) * 10
        : base[meta.role];
      ms =
        constraints.userPreferenceMode === 'reduced'
          ? meta.role === 'instant' || meta.role === 'micro' || meta.role === 'hover-press'
            ? 0
            : Math.min(120, Math.round(blended * 0.45))
          : blended;
    }

    return {
      role: meta.role,
      ms,
      tokenPath: `motion.duration.${meta.role}`,
      travelContext: meta.travelContext,
      epistemicCategory: constraints.explicitMotionProhibited
        ? 'ENGINEERING_POLICY'
        : 'EVIDENCE_HEURISTIC',
      rationale: constraints.explicitMotionProhibited
        ? 'Zero duration strictly enforced by explicit motion prohibition constraint.'
        : constraints.userPreferenceMode === 'reduced'
          ? `Reduced-motion preference clamps '${meta.role}' to ${ms}ms with non-spatial fallback.`
          : `${meta.rationale} (Contextual duration tuned for '${constraints.primaryDirection}'.)`,
    };
  });
}

export function buildEasingRoles(
  constraints: ExtractedMotionConstraints,
  overrides: MotionGenerationOverrides = {},
): MotionEasingEntry[] {
  if (overrides.customEasings?.length) {
    return overrides.customEasings.map((e) => ({ ...e }));
  }

  if (constraints.explicitMotionProhibited) {
    return [
      {
        role: 'linear',
        kind: 'linear',
        cubicBezier: [0, 0, 1, 1],
        cssExpression: 'linear',
        tokenPath: 'motion.easing.linear',
        allowsOvershoot: false,
        isSpringApproximation: false,
        dtcgCompatible: true,
        rationale:
          'Static identity curve emitted for schema completeness while all durations are strictly 0ms.',
      },
      {
        role: 'state',
        kind: 'steps',
        cssExpression: 'steps(1, end)',
        allowsOvershoot: false,
        isSpringApproximation: false,
        dtcgCompatible: false,
        rationale:
          'Immediate single-step transition guarantees zero interpolation when motion is prohibited.',
      },
    ];
  }

  const isBrutalist = constraints.primaryDirection === 'VDIR-BRUTALIST';
  const isCrisp =
    constraints.primaryDirection === 'VDIR-SWISS' ||
    constraints.primaryDirection === 'VDIR-TECHNICAL' ||
    constraints.primaryDirection === 'VDIR-DATA-DENSE' ||
    constraints.primaryDirection === 'VDIR-INDUSTRIAL';
  const isComposed =
    constraints.primaryDirection === 'VDIR-EDITORIAL' ||
    constraints.primaryDirection === 'VDIR-LUXURY';

  const enterCurve: [number, number, number, number] = isCrisp
    ? [0.16, 1, 0.3, 1]
    : isComposed
      ? [0.22, 0.61, 0.36, 1]
      : constraints.allowsOvershootByContext
        ? [0.34, 1.32, 0.64, 1]
        : [0.2, 0, 0, 1];

  const exitCurve: [number, number, number, number] = isCrisp
    ? [0.4, 0, 1, 1]
    : isComposed
      ? [0.32, 0, 0.67, 0]
      : [0.4, 0, 1, 1];

  const stateCurve: [number, number, number, number] = isCrisp
    ? [0.2, 0, 0.2, 1]
    : [0.4, 0, 0.2, 1];

  const roles: MotionEasingEntry[] = [
    {
      role: 'linear',
      kind: 'linear',
      cubicBezier: [0, 0, 1, 1],
      cssExpression: 'linear',
      tokenPath: 'motion.easing.linear',
      allowsOvershoot: false,
      isSpringApproximation: false,
      dtcgCompatible: true,
      rationale:
        'Appropriate for continuous progress indicators, color ramps, and pure opacity fades (not blindly forbidden).',
    },
    {
      role: 'ease-in',
      kind: 'cubic-bezier',
      cubicBezier: [0.42, 0, 1, 1],
      cssExpression: 'cubic-bezier(0.42, 0, 1, 1)',
      tokenPath: 'motion.easing.ease-in',
      allowsOvershoot: false,
      isSpringApproximation: false,
      dtcgCompatible: true,
      rationale: 'Accelerates gently when elements leave the viewport or collapse out of view.',
    },
    {
      role: 'ease-out',
      kind: 'cubic-bezier',
      cubicBezier: [0, 0, 0.2, 1],
      cssExpression: 'cubic-bezier(0, 0, 0.2, 1)',
      tokenPath: 'motion.easing.ease-out',
      allowsOvershoot: false,
      isSpringApproximation: false,
      dtcgCompatible: true,
      rationale: 'Decelerates into resting state so arriving controls feel responsive and settled.',
    },
    {
      role: 'ease-in-out',
      kind: 'cubic-bezier',
      cubicBezier: [0.4, 0, 0.2, 1],
      cssExpression: 'cubic-bezier(0.4, 0, 0.2, 1)',
      tokenPath: 'motion.easing.ease-in-out',
      allowsOvershoot: false,
      isSpringApproximation: false,
      dtcgCompatible: true,
      rationale:
        'Balanced acceleration/deceleration for in-place repositioning and symmetric state toggles.',
    },
    {
      role: 'enter',
      kind: isBrutalist ? 'steps' : 'cubic-bezier',
      ...(isBrutalist ? {} : { cubicBezier: enterCurve }),
      cssExpression: isBrutalist ? 'steps(2, end)' : `cubic-bezier(${enterCurve.join(', ')})`,
      ...(isBrutalist ? {} : { tokenPath: 'motion.easing.enter' }),
      allowsOvershoot: !isBrutalist && (enterCurve[1] > 1 || enterCurve[3] > 1),
      isSpringApproximation: false,
      dtcgCompatible: !isBrutalist,
      rationale: isBrutalist
        ? 'Stepped mechanical snap matches Brutalist visual voice; stored outside DTCG cubicBezier.'
        : constraints.allowsOvershootByContext
          ? 'Permitted subtle overshoot (y1=1.32 > 1, valid per CSS Easing Level 1 where only x1,x2 are clamped to [0,1]) for expressive micro-arrivals.'
          : 'Asymmetric decelerate entry easing (EVID-SYS-006 heuristic) brings arriving panels quickly to legibility.',
    },
    {
      role: 'exit',
      kind: isBrutalist ? 'steps' : 'cubic-bezier',
      ...(isBrutalist ? {} : { cubicBezier: exitCurve }),
      cssExpression: isBrutalist ? 'steps(1, end)' : `cubic-bezier(${exitCurve.join(', ')})`,
      ...(isBrutalist ? {} : { tokenPath: 'motion.easing.exit' }),
      allowsOvershoot: false,
      isSpringApproximation: false,
      dtcgCompatible: !isBrutalist,
      rationale: isBrutalist
        ? 'Immediate stepped dismissal eliminates lingering blur on stark layouts.'
        : 'Faster exit acceleration clears dismissed overlays cleanly without competing for attention.',
    },
    {
      role: 'state',
      kind: 'cubic-bezier',
      cubicBezier: stateCurve,
      cssExpression: `cubic-bezier(${stateCurve.join(', ')})`,
      tokenPath: 'motion.easing.state',
      allowsOvershoot: false,
      isSpringApproximation: false,
      dtcgCompatible: true,
      rationale: 'Predictable non-overshooting curve for tabs, selection rings, and toggles.',
    },
    {
      role: 'continuous',
      kind: 'linear',
      cubicBezier: [0, 0, 1, 1],
      cssExpression: 'linear',
      tokenPath: 'motion.easing.continuous',
      allowsOvershoot: false,
      isSpringApproximation: false,
      dtcgCompatible: true,
      rationale:
        'Constant rate progression ideal for determinate progress bars and smooth opacity fades.',
    },
  ];

  if (constraints.includeSpringApprox) {
    roles.push({
      role: 'spring-approx',
      kind: 'spring-linear-approx',
      cssExpression:
        'linear(0, 0.009, 0.035 2.1%, 0.141, 0.281 6.7%, 0.723 12.9%, 0.938 16.7%, 1.017, 1.077, 1.121, 1.149 24.3%, 1.159, 1.163, 1.161, 1.154 29.9%, 1.129 32.8%, 1.051 39.6%, 1.017 43.1%, 0.991, 0.977 51%, 0.974 53.8%, 0.975 57.1%, 0.997 69.8%, 1.003 76.9%, 1)',
      allowsOvershoot: true,
      isSpringApproximation: true,
      dtcgCompatible: false,
      rationale:
        'CSS Easing Functions Level 2 linear() piecewise approximation of a damped spring — NOT exact physics simulation and NOT a DTCG 2025.10 cubicBezier token.',
    });
  }

  return roles;
}

export function buildTransitions(
  constraints: ExtractedMotionConstraints,
  durationRoles: ReadonlyArray<MotionDurationEntry>,
  easingRoles: ReadonlyArray<MotionEasingEntry>,
  overrides: MotionGenerationOverrides = {},
): MotionTransitionRule[] {
  if (overrides.customTransitions?.length) {
    return overrides.customTransitions.map((t) => ({ ...t }));
  }

  const dur = new Map(durationRoles.map((d) => [d.role, d.ms]));
  const hasRole = (r: MotionEasingRole): MotionEasingRole =>
    easingRoles.some((e) => e.role === r) ? r : 'linear';

  const zero = constraints.explicitMotionProhibited;
  const reduced = constraints.userPreferenceMode === 'reduced';
  const getMs = (role: MotionDurationRole): number => (zero ? 0 : (dur.get(role) ?? 0));

  const mk = (
    interaction: MotionInteractionKey,
    purpose: MotionTransitionRule['purpose'],
    trigger: string,
    properties: string[],
    durationRole: MotionDurationRole,
    easingRole: MotionEasingRole,
    opts: {
      delayMs?: number;
      entry: string;
      exit: string;
      interruptible?: boolean;
      cancellation: string;
      reducedStrategy: MotionTransitionRule['reducedMotionAlternative']['strategy'];
      reducedMs: number;
      reducedProps: string[];
      reducedNote: string;
      compositorFriendly: boolean;
      a11yNote: string;
      perfNote: string;
      emitToken?: boolean;
    },
  ): MotionTransitionRule => {
    const ms = getMs(durationRole);
    const delayMs = zero ? 0 : (opts.delayMs ?? 0);
    const resolvedEasing = hasRole(easingRole);
    const actualProps = zero ? [] : properties;
    const safeProps = actualProps.length > 0 ? actualProps : ['opacity'];
    const tokenEligible =
      opts.emitToken !== false &&
      easingRoles.find((e) => e.role === resolvedEasing)?.dtcgCompatible === true;

    return {
      interaction,
      purpose,
      trigger,
      properties: zero ? ['opacity'] : safeProps,
      durationRole,
      durationMs: ms,
      easingRole: resolvedEasing,
      delayMs,
      entryBehavior: zero ? 'Instant state swap (0ms).' : opts.entry,
      exitBehavior: zero ? 'Instant state swap (0ms).' : opts.exit,
      interruptible: opts.interruptible ?? true,
      cancellationBehavior: zero ? 'No active interpolation to cancel.' : opts.cancellation,
      reducedMotionAlternative: {
        strategy: zero ? 'instant' : opts.reducedStrategy,
        durationMs: zero ? 0 : Math.min(opts.reducedMs, reduced ? 100 : opts.reducedMs),
        properties: zero ? [] : opts.reducedProps,
        preservesInformation: true,
        note: zero
          ? 'Explicit zero-motion policy overrides interpolation to instant 0ms change while retaining visual state contrast.'
          : opts.reducedNote,
      },
      compositorFriendly: zero ? true : opts.compositorFriendly,
      preservesTargetSize: true,
      preservesFocusVisibility: true,
      blocksTaskCompletion: false,
      accessibilityNote: opts.a11yNote,
      performanceNote: zero ? 'Zero runtime animation cost.' : opts.perfNote,
      ...(tokenEligible ? { transitionTokenPath: `motion.transition.${interaction}` } : {}),
    };
  };

  return [
    mk(
      'button-hover',
      'interaction-feedback',
      'pointerenter / hover (fine pointer)',
      constraints.prohibitsScaleOnHover || reduced
        ? ['background-color', 'color', 'border-color']
        : ['background-color', 'color', 'border-color', 'opacity'],
      'hover-press',
      'ease-out',
      {
        entry: 'Smooth surface/ink contrast shift on hover without inflating layout bounds.',
        exit: 'Returns promptly to resting style on pointerleave.',
        cancellation: 'Reverses immediately from current interpolated value on rapid hover exit.',
        reducedStrategy: 'instant',
        reducedMs: 0,
        reducedProps: ['background-color', 'color'],
        reducedNote: 'Instant hover color shift preserves affordance with zero delay.',
        compositorFriendly: false,
        a11yNote:
          'Never changes hit target dimensions or relies solely on hover for essential actions.',
        perfNote:
          'Paint-only color transitions on small surfaces avoid layout reflow; never use transition: all.',
      },
    ),
    mk(
      'button-press',
      'interaction-feedback',
      'pointerdown / :active',
      constraints.prohibitsScaleOnHover || reduced
        ? ['background-color', 'opacity']
        : ['transform', 'background-color'],
      'micro',
      'ease-out',
      {
        entry:
          'Subtle crisp feedback (<= 2% visual inset transform or tone shift; hit box unchanged).',
        exit: 'Settles immediately on release/cancel without sluggish rebound.',
        cancellation: 'Snaps cleanly on pointercancel or drag exit.',
        reducedStrategy: 'instant',
        reducedMs: 0,
        reducedProps: ['background-color'],
        reducedNote: 'Tone darkening confirms press without spatial movement.',
        compositorFriendly: !reduced && !constraints.prohibitsScaleOnHover,
        a11yNote: 'Visual transform never shrinks interactive hit area below SC 2.5.8 floor.',
        perfNote: 'Transform/opacity preferred; avoid box-shadow churn.',
      },
    ),
    mk(
      'focus-feedback',
      'interaction-feedback',
      'focus-visible',
      ['outline-color', 'opacity'],
      'instant',
      'linear',
      {
        delayMs: 0,
        entry: 'Focus indicator appears immediately (0ms duration, 0ms delay) on keyboard focus.',
        exit: 'Clears immediately on blur without ghost trails.',
        cancellation: 'Instant transition; never leaves stale focus rings behind.',
        reducedStrategy: 'instant',
        reducedMs: 0,
        reducedProps: ['outline-color'],
        reducedNote: 'Focus visibility is always instant regardless of motion mode.',
        compositorFriendly: true,
        a11yNote:
          'Protects WCAG 2.2 SC 2.4.7 Focus Visible and never delays keyboard navigation feedback.',
        perfNote: 'Zero transition delay guarantees responsive tabbing across dense forms.',
      },
    ),
    mk(
      'selection-change',
      'state-communication',
      'click / arrow-key selection',
      ['background-color', 'border-color', 'opacity'],
      'state-change',
      'state',
      {
        entry: 'Highlight confirms active selection without shifting adjacent items.',
        exit: 'Previous item deselects concurrently with new item selection.',
        cancellation: 'Rapid arrow-key navigation retargets instantly to latest active item.',
        reducedStrategy: 'instant',
        reducedMs: 0,
        reducedProps: ['background-color', 'border-color'],
        reducedNote:
          'Instant high-contrast indicator avoids strobing during rapid keyboard traversal.',
        compositorFriendly: false,
        a11yNote: 'Paired with non-color cues (checkmark, border weight, aria-selected).',
        perfNote: 'Avoids width/margin animations that trigger list reflow.',
      },
    ),
    mk(
      'tabs',
      'continuity',
      'tab activation',
      reduced ? ['opacity'] : ['transform', 'opacity'],
      'state-change',
      'state',
      {
        entry: 'Active underline/indicator translates smoothly via transform; panel fades subtly.',
        exit: 'Outgoing panel exits without retaining focusable hidden controls.',
        cancellation:
          'Mid-flight tab switches jump transform target smoothly to the newly selected tab.',
        reducedStrategy: 'remove-movement',
        reducedMs: 80,
        reducedProps: ['opacity'],
        reducedNote:
          'Replaces sliding indicator with instant swap and short optional opacity crossfade.',
        compositorFriendly: true,
        a11yNote: 'Immediate aria-selected update; focus stays unblocked during tab transition.',
        perfNote: 'GPU-composited transform + opacity only — zero layout shift.',
      },
    ),
    mk(
      'accordion',
      'spatial-orientation',
      'disclosure toggle',
      constraints.prohibitsLayoutTransitions || reduced
        ? ['opacity', 'transform']
        : ['grid-template-rows', 'opacity'],
      'expand-collapse',
      'ease-in-out',
      {
        entry: 'Content reveals smoothly while chevron rotates <= 180deg.',
        exit: 'Collapses cleanly without clipping focus inside closing region.',
        cancellation: 'Double-toggle reverses smoothly from current progress.',
        reducedStrategy: 'instant',
        reducedMs: 0,
        reducedProps: [],
        reducedNote:
          'Immediate expand/collapse preserves all content disclosure without spatial sliding.',
        compositorFriendly: constraints.prohibitsLayoutTransitions || reduced,
        a11yNote:
          'Sets inert/hidden immediately on close so keyboard focus cannot enter collapsed content.',
        perfNote:
          constraints.prohibitsLayoutTransitions || reduced
            ? 'Strict compositor-only opacity/transform fallback honors layout-transition exclusion.'
            : 'Honest trade-off: grid-template-rows triggers layout pass; reserve for discrete low-frequency disclosures (never falsely labeled compositor-friendly).',
      },
    ),
    mk(
      'dropdown',
      'spatial-orientation',
      'menu open / close',
      reduced ? ['opacity'] : ['opacity', 'transform'],
      'micro',
      'enter',
      {
        entry: 'Short opacity + 4px origin-anchored translate reveals popover context.',
        exit: 'Rapid opacity fade clears view without blocking clicks below.',
        cancellation: 'Escape or outside click cancels immediately and restores trigger focus.',
        reducedStrategy: 'opacity-only',
        reducedMs: 80,
        reducedProps: ['opacity'],
        reducedNote: 'Drops positional translation; keeps brief opacity cue or instant display.',
        compositorFriendly: true,
        a11yNote: 'Focus enters menu immediately without waiting for animation end.',
        perfNote: 'Composited opacity + transform avoids viewport repaint.',
      },
    ),
    mk(
      'dialog',
      'attention-guidance',
      'modal open / dismiss',
      reduced ? ['opacity'] : ['opacity', 'transform'],
      'overlay-dialog',
      'enter',
      {
        entry:
          'Backdrop fades gently while dialog eases from subtle 98% scale/offset to resting center.',
        exit: 'Faster exit easing clears overlay promptly on Escape/dismiss.',
        cancellation:
          'Repeated open/close cancels cleanly; backdrop click never waits for enter completion.',
        reducedStrategy: 'opacity-only',
        reducedMs: 120,
        reducedProps: ['opacity'],
        reducedNote:
          'Eliminates zoom/slide motion (vestibular-safe) while retaining soft backdrop fade.',
        compositorFriendly: true,
        a11yNote: 'Focus moves inside dialog immediately; inert background restored on close.',
        perfNote: 'Composited backdrop opacity and dialog transform only.',
      },
    ),
    mk(
      'drawer',
      'spatial-orientation',
      'side panel open / dismiss',
      reduced ? ['opacity'] : ['transform', 'opacity'],
      'navigation',
      'enter',
      {
        entry:
          'Translates cleanly from logical inline-start/end edge reflecting RTL/LTR direction.',
        exit: 'Accelerates out via exit easing to restore canvas swiftly.',
        cancellation: 'Swipe or Escape interrupts mid-transition without focus lock.',
        reducedStrategy: 'opacity-only',
        reducedMs: 120,
        reducedProps: ['opacity'],
        reducedNote: 'Removes large viewport-spanning slide movement for vestibular comfort.',
        compositorFriendly: true,
        a11yNote: 'Direction-aware logical edge slide; Escape always dismisses immediately.',
        perfNote: 'GPU-composited transform avoids shifting underlying page layout.',
      },
    ),
    mk(
      'tooltip',
      'attention-guidance',
      'hover / focus after brief intent delay',
      ['opacity'],
      'micro',
      'ease-out',
      {
        delayMs: 0,
        entry:
          'Pure opacity fade keeps supplementary hint unobtrusive and dismissible (WCAG 1.4.13).',
        exit: 'Fades out immediately on Escape/blur/pointerleave.',
        cancellation: 'Escape dismisses tooltip immediately without blocking underlying content.',
        reducedStrategy: 'instant',
        reducedMs: 0,
        reducedProps: ['opacity'],
        reducedNote: 'Appears and hides instantly on demand.',
        compositorFriendly: true,
        a11yNote:
          'Supports WCAG 2.2 SC 1.4.13 hoverable/dismissible/persistent behavior (runtime verification required).',
        perfNote: 'Opacity-only transition on floating layer.',
      },
    ),
    mk(
      'notification',
      'attention-guidance',
      'status / toast appearance',
      reduced ? ['opacity'] : ['opacity', 'transform'],
      'overlay-dialog',
      'enter',
      {
        entry:
          'Enters quietly without flashing or shaking; announces politely via ARIA live region.',
        exit: 'Dismisses smoothly on user close without auto-dismissing critical errors.',
        cancellation: 'User dismiss cancels any pending exit timer immediately.',
        reducedStrategy: 'opacity-only',
        reducedMs: 100,
        reducedProps: ['opacity'],
        reducedNote:
          'Suppresses slide-in movement; retains readable static card with live-region announcement.',
        compositorFriendly: true,
        a11yNote: 'Error/critical notifications persist until dismissed; respects SC 2.2.1/2.2.2.',
        perfNote: 'Compositor-only opacity + transform.',
      },
    ),
    mk(
      'loading-completion',
      'progress-communication',
      'async pending -> complete / error',
      ['opacity'],
      'state-change',
      'continuous',
      {
        entry:
          'Smooth linear opacity/progress readout communicates pending status without frantic spinning.',
        exit: 'Crossfades cleanly to loaded content or error state without layout jump.',
        cancellation: 'Abort/retry replaces pending state immediately.',
        reducedStrategy: 'static-indicator-with-status',
        reducedMs: 0,
        reducedProps: [],
        reducedNote:
          'Replaces animated spinner/shimmer with static progress indicator and text status ("Loading...").',
        compositorFriendly: true,
        a11yNote: 'Never flashes > 3 times/sec; pairs visual indicator with aria-live/status text.',
        perfNote: 'Linear progress uses scaleX transform or opacity rather than width reflow.',
      },
    ),
    mk(
      'navigation',
      'continuity',
      'route / view transition',
      reduced ? ['opacity'] : ['opacity', 'transform'],
      'entrance-exit',
      'ease-out',
      {
        entry:
          'Subtle short entrance crossfade anchors orientation without stalling route usability.',
        exit: 'Immediate/fast departure prevents sluggish multi-page traversal.',
        cancellation: 'Clicking a new link cancels any running route transition immediately.',
        reducedStrategy: 'instant',
        reducedMs: 0,
        reducedProps: [],
        reducedNote:
          'Immediate page swap preserves instant navigation clarity with zero disorienting parallax.',
        compositorFriendly: true,
        a11yNote: 'Never blocks keyboard interaction, focus management, or scroll restoration.',
        perfNote: 'No heavy WebGL/bundle-bloating motion library required.',
      },
    ),
  ];
}

export function buildAnimationPolicy(constraints: ExtractedMotionConstraints): {
  contextualCharacter:
    | 'static-only'
    | 'restrained-functional'
    | 'crisp-precise'
    | 'composed-editorial'
    | 'approachable-micro'
    | 'expressive-bounded';
  allowedPurposes: string[];
  discouragedPatterns: string[];
  conditionalPatterns: string[];
  prohibitedPatterns: string[];
  flashRiskStatus: 'STATIC_SAFE_DESIGN' | 'UNVERIFIED_RUNTIME' | 'VIOLATED';
  pauseStopHideRequired: boolean;
  pauseStopHideMechanisms: string[];
  runtimeVerificationRequired: true;
  rationale: string;
} {
  if (constraints.explicitMotionProhibited) {
    return {
      contextualCharacter: 'static-only',
      allowedPurposes: ['Instant state changes with clear contrast/icon/text feedback'],
      discouragedPatterns: ['Any non-zero CSS transition or keyframe animation'],
      conditionalPatterns: [],
      prohibitedPatterns: [
        'All decorative or spatial animations (explicit motion prohibition active)',
        'Blanket transition: all declarations',
        'Rapid flashing or strobing (>3 flashes per second; SC 2.3.1 / SC 2.3.2)',
        'Auto-playing, blinking, or scrolling content lasting >5 seconds without pause/stop/hide (SC 2.2.2)',
        'Infinite decorative loops or parallax motion',
      ],
      flashRiskStatus: 'STATIC_SAFE_DESIGN',
      pauseStopHideRequired: false,
      pauseStopHideMechanisms: [],
      runtimeVerificationRequired: true,
      rationale:
        'Explicit zero-motion requirement disables all interpolation; runtime audit remains required to ensure third-party embeds or media do not introduce flashing/autoplay.',
    };
  }

  let contextualCharacter:
    | 'restrained-functional'
    | 'crisp-precise'
    | 'composed-editorial'
    | 'approachable-micro'
    | 'expressive-bounded';
  if (
    constraints.primaryDirection === 'VDIR-SWISS' ||
    constraints.primaryDirection === 'VDIR-TECHNICAL' ||
    constraints.primaryDirection === 'VDIR-DATA-DENSE' ||
    constraints.primaryDirection === 'VDIR-INDUSTRIAL' ||
    constraints.primaryDirection === 'VDIR-BRUTALIST'
  ) {
    contextualCharacter = 'crisp-precise';
  } else if (
    constraints.primaryDirection === 'VDIR-EDITORIAL' ||
    constraints.primaryDirection === 'VDIR-LUXURY'
  ) {
    contextualCharacter = 'composed-editorial';
  } else if (
    constraints.primaryDirection === 'VDIR-CONSUMER' ||
    constraints.primaryDirection === 'VDIR-PLAYFUL'
  ) {
    contextualCharacter = 'approachable-micro';
  } else if (constraints.primaryDirection === 'VDIR-EXPERIMENTAL') {
    contextualCharacter = 'expressive-bounded';
  } else {
    contextualCharacter = 'restrained-functional';
  }

  const prohibitedPatterns = dedupeStrings([
    'Blanket transition: all declarations',
    'Delayed focus indicators blocking keyboard visibility',
    'Rapid flashing or strobing (>3 flashes/sec; WCAG 2.2 SC 2.3.1 Level A general/red threshold & SC 2.3.2 Level AAA strict)',
    'Auto-playing moving/blinking/scrolling content >5s without pause, stop, or hide mechanism (WCAG 2.2 SC 2.2.2)',
    'Motion blocking task completion or ignoring prefers-reduced-motion',
    ...(constraints.prohibitsParallax ? ['Scroll-linked parallax motion'] : []),
    ...(constraints.prohibitsBounce ? ['Bouncy or rubber-band spring motion'] : []),
    ...(constraints.prohibitsOvershoot
      ? ['Overshoot cubic-bezier curves (y1/y2 outside [0,1])']
      : []),
    ...(constraints.prohibitsAutoplay ? ['Auto-playing background motion or carousels'] : []),
    ...(constraints.prohibitsInfiniteDecorative
      ? ['Infinite decorative loops, pulsing badges, or shimmering idle elements']
      : []),
    ...(constraints.prohibitsScaleOnHover ? ['Scale transforms on button/card hover'] : []),
    ...(constraints.prohibitsLayoutTransitions
      ? ['Layout-property transitions (width/height/grid-template-rows)']
      : []),
  ]);

  const conditionalPatterns = dedupeStrings([
    ...(constraints.hasMediaOrCarousel
      ? [
          'User-initiated carousel/media slides ONLY when paired with visible Pause/Stop/Hide controls (SC 2.2.2).',
        ]
      : []),
    ...(!constraints.prohibitsParallax
      ? [
          'Subtle parallax allowed ONLY as opt-in progressive enhancement disabled under prefers-reduced-motion.',
        ]
      : []),
    ...(constraints.allowsOvershootByContext
      ? [
          'Gentle overshoot micro-motion allowed ONLY on low-frequency non-clinical reveals; disabled under reduced motion.',
        ]
      : []),
    'Layout-property animation (grid-template-rows) restricted to discrete low-frequency disclosures when compositor-only alternatives fail clarity.',
  ]);

  return {
    contextualCharacter,
    allowedPurposes: [
      'Interaction feedback (hover, press, selection)',
      'State communication (tabs, status updates, validation)',
      'Spatial orientation (drawers, modals, popovers)',
      'Progress communication (loading completion)',
    ],
    discouragedPatterns: [
      'Scroll-jacking or hijacked vertical navigation',
      'Repetitive entrance stagger animations on high-frequency operational views',
      'Heavy third-party animation frameworks for simple opacity/transform states',
    ],
    conditionalPatterns,
    prohibitedPatterns,
    flashRiskStatus: 'UNVERIFIED_RUNTIME',
    pauseStopHideRequired: constraints.hasMediaOrCarousel,
    pauseStopHideMechanisms: constraints.hasMediaOrCarousel
      ? [
          'Visible keyboard-operable Pause/Stop button adjacent to moving content',
          'Auto-pause on hover and keyboard focus-within',
          'Suppress automatic advancement when prefers-reduced-motion: reduce is active',
        ]
      : [],
    runtimeVerificationRequired: true,
    rationale: `Policy calibrates '${contextualCharacter}' motion for '${constraints.primaryDirection}' (${constraints.productCategory}); duration ranges are contextual UX heuristics, while SC 2.2.2/2.3.1/2.3.2/2.3.3 distinguish normative vs AAA thresholds honestly.`,
  };
}
