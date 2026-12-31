import type {
  MotionDurationEntry,
  MotionEasingEntry,
  MotionTransitionRule,
  MotionValidationIssue,
  MotionValidationIssueCode,
  MotionValidationResult,
  TokenValidationResult,
} from '@uiforge/contracts';
import type { ExtractedMotionConstraints } from './selectors.js';

export interface MotionValidationInput {
  durationRoles: ReadonlyArray<MotionDurationEntry>;
  easingRoles: ReadonlyArray<MotionEasingEntry>;
  transitions: ReadonlyArray<MotionTransitionRule>;
  honorsPrefersReducedMotion: boolean;
  userPreferenceMode: 'default' | 'reduced' | 'prohibited';
  zeroMotionEnforced: boolean;
  contextualCharacter: string;
  flashRiskStatus: 'STATIC_SAFE_DESIGN' | 'UNVERIFIED_RUNTIME' | 'VIOLATED';
  prohibitedPatterns: ReadonlyArray<string>;
  constraints: ExtractedMotionConstraints;
  tokenValidation: TokenValidationResult;
  brownfieldConflicts: ReadonlyArray<string>;
  decisionBlockingReasons?: ReadonlyArray<string>;
  upstreamIntegrityErrors?: ReadonlyArray<string>;
}

const LAYOUT_THRASHING_PROPS = new Set([
  'width',
  'height',
  'top',
  'left',
  'right',
  'bottom',
  'margin',
  'margin-top',
  'margin-bottom',
  'margin-left',
  'margin-right',
  'padding',
  'padding-top',
  'padding-bottom',
  'padding-left',
  'padding-right',
  'grid-template-rows',
  'grid-template-columns',
  'font-size',
  'border-width',
]);

const HIGH_FREQ_INTERACTIONS = new Set([
  'button-hover',
  'button-press',
  'dropdown',
  'dialog',
  'drawer',
  'tooltip',
  'tabs',
]);

export function validateMotionSystem(input: MotionValidationInput): MotionValidationResult {
  const issues: MotionValidationIssue[] = [];
  const add = (
    code: MotionValidationIssueCode,
    severity: 'ERROR' | 'WARNING' | 'INFO',
    target: string,
    message: string,
    remediation: string,
  ): void => {
    issues.push({ code, severity, target, message, remediation });
  };

  for (const reason of input.decisionBlockingReasons ?? []) {
    add(
      'DECISION_GATE_BLOCKED',
      'ERROR',
      'decisionGate',
      reason,
      'Resolve blocking DDR issues before generating implementation-ready motion tokens.',
    );
  }
  for (const err of input.upstreamIntegrityErrors ?? []) {
    add(
      'UPSTREAM_INTEGRITY_ERROR',
      'ERROR',
      'provenance',
      err,
      'Pass matching, untampered upstream TypographySystem/ColorSystem/LayoutSystem artifacts.',
    );
  }

  // 1. Reduced-motion global gate
  if (!input.honorsPrefersReducedMotion) {
    add(
      'MISSING_REDUCED_MOTION',
      'ERROR',
      'reducedMotionPolicy',
      'honorsPrefersReducedMotion must be true to respect user vestibular safety preferences.',
      'Enable prefers-reduced-motion handling across all transitions.',
    );
  }

  if (input.constraints.explicitMotionProhibited) {
    if (
      !input.zeroMotionEnforced ||
      input.userPreferenceMode !== 'prohibited' ||
      input.contextualCharacter !== 'static-only'
    ) {
      add(
        'MOTION_RESTRICTION_BYPASSED',
        'ERROR',
        'reducedMotionPolicy',
        'Explicit motion prohibition bypassed: zeroMotionEnforced, userPreferenceMode="prohibited", and contextualCharacter="static-only" are all required.',
        'Remove override attempts and enforce strict 0ms static-only output.',
      );
    }
  }

  // 2. Duration roles validation
  const durMap = new Map<string, number>();
  for (const d of input.durationRoles) {
    if (durMap.has(d.role)) {
      add(
        'CONFLICTING_TRANSITION_RULE',
        'ERROR',
        `durationRoles.${d.role}`,
        `Duplicate duration role '${d.role}'.`,
        'Keep one entry per duration role.',
      );
    }
    durMap.set(d.role, d.ms);

    if (!Number.isFinite(d.ms) || d.ms < 0) {
      add(
        'INVALID_DURATION',
        'ERROR',
        `durationRoles.${d.role}`,
        `Duration role '${d.role}' has invalid/negative value (${d.ms}ms).`,
        'Use non-negative finite integer milliseconds.',
      );
    } else if (input.constraints.explicitMotionProhibited && d.ms > 0) {
      add(
        'MOTION_RESTRICTION_BYPASSED',
        'ERROR',
        `durationRoles.${d.role}`,
        `Explicit zero-motion prohibition violated: duration '${d.role}' is ${d.ms}ms (must be 0ms).`,
        'Set all durations to 0ms when motion is prohibited.',
      );
    } else if (d.role === 'micro' && d.ms > 250) {
      add(
        'EXCESSIVE_DURATION',
        'WARNING',
        `durationRoles.${d.role}`,
        `Micro duration (${d.ms}ms) exceeds typical snappy UX heuristic (<= 250ms; not a normative WCAG limit).`,
        'Shorten micro-feedback duration for responsive feel.',
      );
    } else if (d.ms > 600) {
      add(
        'EXCESSIVE_DURATION',
        'ERROR',
        `durationRoles.${d.role}`,
        `UI duration '${d.role}' (${d.ms}ms) exceeds maximum bounded UI restraint threshold (600ms).`,
        'Reduce transition duration <= 600ms so UI never feels sluggish or blocks tasks.',
      );
    } else if (d.ms > 400) {
      add(
        'EXCESSIVE_DURATION',
        'WARNING',
        `durationRoles.${d.role}`,
        `UI duration '${d.role}' (${d.ms}ms) is noticeably slow (>400ms UX heuristic); verify contextual justification.`,
        'Prefer <= 400ms for routine UI transitions.',
      );
    }
  }

  // 3. Easing roles validation (CSS Easing Level 1: x1,x2 in [0,1], y1,y2 UNBOUNDED!)
  const easingMap = new Map<string, MotionEasingEntry>();
  for (const e of input.easingRoles) {
    if (easingMap.has(e.role)) {
      add(
        'UNSUPPORTED_EASING',
        'ERROR',
        `easingRoles.${e.role}`,
        `Duplicate easing role '${e.role}'.`,
        'Keep one canonical definition per easing role.',
      );
    }
    easingMap.set(e.role, e);

    if (e.kind === 'cubic-bezier') {
      if (
        !e.cubicBezier ||
        e.cubicBezier.length !== 4 ||
        !e.cubicBezier.every((n) => typeof n === 'number' && Number.isFinite(n))
      ) {
        add(
          'INVALID_CUBIC_BEZIER',
          'ERROR',
          `easingRoles.${e.role}`,
          `Easing '${e.role}' requires a finite 4-number cubicBezier tuple [x1, y1, x2, y2].`,
          'Provide valid [x1, y1, x2, y2] numbers.',
        );
      } else {
        const [x1, y1, x2, y2] = e.cubicBezier;
        if (x1 < 0 || x1 > 1 || x2 < 0 || x2 > 1) {
          add(
            'INVALID_CUBIC_BEZIER',
            'ERROR',
            `easingRoles.${e.role}`,
            `Invalid cubic-bezier control points x1=${x1}, x2=${x2}: CSS Easing Level 1 requires x1 and x2 within [0, 1] (y1 and y2 are unbounded).`,
            'Clamp x1 and x2 to [0, 1].',
          );
        }
        const hasOvershoot = y1 < 0 || y1 > 1 || y2 < 0 || y2 > 1 || e.allowsOvershoot;
        if (
          hasOvershoot &&
          (input.constraints.explicitMotionProhibited ||
            input.constraints.prohibitsOvershoot ||
            input.constraints.prohibitsBounce)
        ) {
          add(
            'MOTION_RESTRICTION_BYPASSED',
            'ERROR',
            `easingRoles.${e.role}`,
            `Overshoot easing (${e.cubicBezier.join(', ')}) violates explicit zero-motion, overshoot, or bounce exclusion.`,
            'Clamp y1 and y2 within [0, 1] and remove overshoot.',
          );
        }
      }
    } else if (e.kind === 'spring-linear-approx') {
      if (input.constraints.explicitMotionProhibited) {
        add(
          'MOTION_RESTRICTION_BYPASSED',
          'ERROR',
          `easingRoles.${e.role}`,
          `Spring linear() approximation '${e.role}' is forbidden under explicit zero-motion prohibition.`,
          'Emit only static 0ms identity/stepped easings when motion is prohibited.',
        );
      }
      if (!e.isSpringApproximation || e.dtcgCompatible) {
        add(
          'UNSUPPORTED_EASING',
          'ERROR',
          `easingRoles.${e.role}`,
          `Spring linear() approximation '${e.role}' must set isSpringApproximation=true and dtcgCompatible=false.`,
          'Flag linear() spring approximations honestly outside DTCG 2025.10 cubicBezier tokens.',
        );
      }
      if (!/^linear\(.+\)$/.test(e.cssExpression.trim())) {
        add(
          'UNSUPPORTED_EASING',
          'ERROR',
          `easingRoles.${e.role}`,
          `Malformed CSS linear() expression '${e.cssExpression}'.`,
          'Emit valid CSS Easing Level 2 linear(...) stops.',
        );
      }
    } else if (e.kind === 'steps') {
      if (e.dtcgCompatible) {
        add(
          'UNSUPPORTED_EASING',
          'ERROR',
          `easingRoles.${e.role}`,
          `CSS steps() easing '${e.role}' is not a DTCG 2025.10 cubicBezier token; dtcgCompatible must be false.`,
          'Set dtcgCompatible=false and store outside DTCG cubicBezier.',
        );
      }
      if (
        !/^steps\(\s*[1-9]\d*(?:\s*,\s*(?:jump-start|jump-end|jump-none|jump-both|start|end))?\s*\)$/.test(
          e.cssExpression.trim(),
        )
      ) {
        add(
          'UNSUPPORTED_EASING',
          'ERROR',
          `easingRoles.${e.role}`,
          `Malformed CSS steps() expression '${e.cssExpression}'.`,
          'Use valid CSS steps(n, end|start).',
        );
      }
    }
  }

  // 4. Transition rules validation
  const seenInteractions = new Set<string>();
  for (const tr of input.transitions) {
    if (seenInteractions.has(tr.interaction)) {
      add(
        'CONFLICTING_TRANSITION_RULE',
        'ERROR',
        `transitions.${tr.interaction}`,
        `Duplicate transition rule for interaction '${tr.interaction}'.`,
        'Keep one canonical rule per interaction.',
      );
    }
    seenInteractions.add(tr.interaction);

    // Blanket transition: all check
    if (tr.properties.some((p) => p.trim().toLowerCase() === 'all' || /^all\s+/i.test(p.trim()))) {
      add(
        'BLANKET_TRANSITION_ALL',
        'ERROR',
        `transitions.${tr.interaction}`,
        `Blanket 'transition: all' is forbidden on '${tr.interaction}' because it animates unintended layout/focus/color properties.`,
        'Enumerate explicit targeted properties (e.g. opacity, transform, background-color).',
      );
    }

    if (!Number.isFinite(tr.durationMs) || tr.durationMs < 0) {
      add(
        'INVALID_DURATION',
        'ERROR',
        `transitions.${tr.interaction}`,
        `Invalid negative duration (${tr.durationMs}ms) on '${tr.interaction}'.`,
        'Use non-negative finite ms.',
      );
    }
    if (!Number.isFinite(tr.delayMs) || tr.delayMs < 0) {
      add(
        'NEGATIVE_DELAY',
        'ERROR',
        `transitions.${tr.interaction}`,
        `Negative transition delay (${tr.delayMs}ms) on '${tr.interaction}'.`,
        'Use non-negative delayMs >= 0.',
      );
    }
    if (input.constraints.explicitMotionProhibited && (tr.durationMs > 0 || tr.delayMs > 0)) {
      add(
        'MOTION_RESTRICTION_BYPASSED',
        'ERROR',
        `transitions.${tr.interaction}`,
        `Explicit zero-motion requirement violated on '${tr.interaction}' (duration=${tr.durationMs}ms, delay=${tr.delayMs}ms).`,
        'Set durationMs=0 and delayMs=0 for every interaction.',
      );
    }
    const roleMs = durMap.get(tr.durationRole);
    if (roleMs !== undefined && roleMs !== tr.durationMs) {
      add(
        'CONFLICTING_TRANSITION_RULE',
        'ERROR',
        `transitions.${tr.interaction}`,
        `Transition '${tr.interaction}' durationMs (${tr.durationMs}ms) disagrees with durationRole '${tr.durationRole}' (${roleMs}ms).`,
        'Synchronize transition durationMs with its declared durationRole.',
      );
    }
    if (!easingMap.has(tr.easingRole)) {
      add(
        'UNSUPPORTED_EASING',
        'ERROR',
        `transitions.${tr.interaction}`,
        `Transition '${tr.interaction}' references undeclared easingRole '${tr.easingRole}'.`,
        'Declare the easingRole before referencing it.',
      );
    }

    // Delayed focus feedback check (zero delay alone is insufficient if duration obscures visibility)
    if (tr.interaction === 'focus-feedback' && (tr.delayMs > 0 || tr.durationMs > 0)) {
      add(
        'DELAYED_FOCUS_FEEDBACK',
        'ERROR',
        'transitions.focus-feedback',
        `Focus feedback delayMs=${tr.delayMs}ms / durationMs=${tr.durationMs}ms delays or fades keyboard focus visibility (SC 2.4.7).`,
        'Set focus-feedback delayMs=0 and durationMs=0 so focus indicators appear immediately.',
      );
    }

    // Scroll / parallax / bounce / autoplay / loop bypass under explicit zero-motion
    if (
      input.constraints.explicitMotionProhibited &&
      /\b(?:parallax|scroll[- ]linked|on\s+scroll|autoplay|auto[- ]play|bounce|iteration[- ]count\s*:\s*infinite)\b/i.test(
        `${tr.trigger} ${tr.entryBehavior} ${tr.exitBehavior}`,
      )
    ) {
      add(
        'MOTION_RESTRICTION_BYPASSED',
        'ERROR',
        `transitions.${tr.interaction}`,
        `Transition '${tr.interaction}' reintroduces scroll, parallax, bounce, autoplay, or infinite motion under explicit zero-motion prohibition.`,
        'Remove all prohibited animation triggers and behaviors.',
      );
    }

    // Reduced-motion alternative check
    const rma = tr.reducedMotionAlternative;
    if (!rma || !rma.preservesInformation) {
      add(
        'MISSING_REDUCED_MOTION',
        'ERROR',
        `transitions.${tr.interaction}.reducedMotionAlternative`,
        `Interaction '${tr.interaction}' lacks an information-preserving reduced-motion alternative.`,
        'Provide tailored reducedMotionAlternative with preservesInformation=true.',
      );
    } else {
      if (
        input.constraints.explicitMotionProhibited &&
        (rma.strategy !== 'instant' || rma.durationMs > 0 || rma.properties.length > 0)
      ) {
        add(
          'MOTION_RESTRICTION_BYPASSED',
          'ERROR',
          `transitions.${tr.interaction}.reducedMotionAlternative`,
          `Explicit zero-motion requires instant/0ms reducedMotionAlternative with empty properties (got strategy='${rma.strategy}', ${rma.durationMs}ms, [${rma.properties.join(', ')}]).`,
          'Set strategy="instant", durationMs=0, and properties=[].',
        );
      }
      if (
        rma.strategy === 'opacity-only' &&
        rma.properties.some((p) => p.toLowerCase() === 'transform')
      ) {
        add(
          'MISSING_REDUCED_MOTION',
          'ERROR',
          `transitions.${tr.interaction}.reducedMotionAlternative`,
          `Reduced-motion 'opacity-only' strategy must not retain 'transform' spatial movement.`,
          'Remove transform from reducedMotionAlternative.properties.',
        );
      }
      if (rma.strategy === 'instant' && rma.durationMs > 0) {
        add(
          'INVALID_DURATION',
          'ERROR',
          `transitions.${tr.interaction}.reducedMotionAlternative`,
          `Instant reduced-motion strategy requires durationMs=0 (got ${rma.durationMs}ms).`,
          'Set durationMs to 0.',
        );
      }
      if (rma.durationMs > 150) {
        add(
          'EXCESSIVE_DURATION',
          'WARNING',
          `transitions.${tr.interaction}.reducedMotionAlternative`,
          `Reduced-motion alternative duration (${rma.durationMs}ms) exceeds 150ms restraint guideline.`,
          'Keep reduced opacity fades <= 150ms.',
        );
      }
    }

    // Interruption policy check
    if (!tr.cancellationBehavior || tr.cancellationBehavior.trim().length < 5) {
      add(
        'MISSING_INTERRUPTION_POLICY',
        'ERROR',
        `transitions.${tr.interaction}`,
        `Missing cancellation/interruption policy on '${tr.interaction}'.`,
        'Document how rapid re-triggers or Escape cancel in-flight transitions.',
      );
    }
    if (HIGH_FREQ_INTERACTIONS.has(tr.interaction) && !tr.interruptible) {
      add(
        'MISSING_INTERRUPTION_POLICY',
        'ERROR',
        `transitions.${tr.interaction}`,
        `Interactive transition '${tr.interaction}' must be interruptible so users are never locked waiting for animation completion.`,
        'Set interruptible=true.',
      );
    }

    // Honest compositor-friendly claim check
    if (
      tr.compositorFriendly &&
      tr.properties.some((p) => LAYOUT_THRASHING_PROPS.has(p.toLowerCase()))
    ) {
      add(
        'CONFLICTING_TRANSITION_RULE',
        'ERROR',
        `transitions.${tr.interaction}`,
        `Transition '${tr.interaction}' falsely claims compositorFriendly=true while animating layout property [${tr.properties.join(', ')}].`,
        'Set compositorFriendly=false honestly or switch properties to opacity/transform.',
      );
    }

    // Explicit layout-transition & scale-hover prohibitions
    if (
      input.constraints.prohibitsLayoutTransitions &&
      tr.properties.some((p) => LAYOUT_THRASHING_PROPS.has(p.toLowerCase()))
    ) {
      add(
        'MOTION_RESTRICTION_BYPASSED',
        'ERROR',
        `transitions.${tr.interaction}`,
        `Transition '${tr.interaction}' animates layout property despite explicit layout-transition exclusion.`,
        'Switch to compositor-only opacity/transform fallback.',
      );
    }
    if (
      input.constraints.prohibitsInfiniteDecorative &&
      /infinite|looping|continuous\s+decorat/i.test(`${tr.trigger} ${tr.entryBehavior}`)
    ) {
      add(
        'INFINITE_DECORATIVE_MOTION',
        'ERROR',
        `transitions.${tr.interaction}`,
        `Transition '${tr.interaction}' introduces infinite decorative animation in a prohibited context.`,
        'Remove infinite looping decorative motion.',
      );
    }
  }

  // 5. Flash risk & infinite pattern checks
  if (input.flashRiskStatus === 'VIOLATED') {
    add(
      'UNSAFE_FLASH_RISK',
      'ERROR',
      'animationPolicy.flashRiskStatus',
      'Flash risk status is VIOLATED (potential WCAG 2.2 SC 2.3.1/2.3.2 seizure hazard).',
      'Eliminate rapid flashing (>3/sec) immediately.',
    );
  }
  const hasFlashWarning =
    /\b(?:strobe|rapid\s+flash|flicker|blink\s+fast)\b/i.test(input.constraints.corpus) &&
    !/\b(?:no|never|avoid|forbid|prohibit|ban|without)\b[^|.]{0,20}\b(?:strobe|flash|flicker|blink)\b/i.test(
      input.constraints.corpus,
    );
  if (hasFlashWarning) {
    add(
      'UNSAFE_FLASH_RISK',
      'ERROR',
      'animationPolicy',
      'Product/spec text requests flashing/strobing content risking WCAG 2.2 SC 2.3.1/2.3.2 violation.',
      'Replace flashing/strobing effects with static contrast or gentle low-frequency states.',
    );
  }

  if (
    input.constraints.prohibitsInfiniteDecorative &&
    input.prohibitedPatterns.every((p) => !/infinite/i.test(p))
  ) {
    add(
      'INFINITE_DECORATIVE_MOTION',
      'WARNING',
      'animationPolicy.prohibitedPatterns',
      'Prohibited-patterns list should explicitly record infinite decorative motion ban.',
      'Add explicit infinite decorative animation ban.',
    );
  }

  // 6. Brownfield conflicts
  for (const conflict of input.brownfieldConflicts) {
    add(
      'BROWNFIELD_MOTION_CONFLICT',
      'ERROR',
      'brownfieldPreservation',
      conflict,
      'Preserve existing motion tokens/libraries or authorize allowRedesign: true.',
    );
  }

  // 7. Phase 09.1 token validation pass-through
  if (!input.tokenValidation.valid) {
    for (const ti of input.tokenValidation.issues) {
      if (ti.severity === 'ERROR') {
        add(
          'TOKEN_VALIDATION_ERROR',
          'ERROR',
          ti.tokenPath ?? 'tokenIntegration',
          `Token validation error (${ti.code}): ${ti.message}`,
          ti.remediation,
        );
      }
    }
  }

  const errorCount = issues.filter((i) => i.severity === 'ERROR').length;
  const warningCount = issues.filter((i) => i.severity === 'WARNING').length;
  const infoCount = issues.filter((i) => i.severity === 'INFO').length;

  return {
    valid: errorCount === 0,
    errorCount,
    warningCount,
    infoCount,
    issues,
  };
}
