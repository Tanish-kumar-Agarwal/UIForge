import {
  ErrorCategory,
  ErrorCode,
  MotionSystemSchema,
  UIForgeError,
  type ColorSystem,
  type DesignDecisionRecord,
  type LayoutSystem,
  type MotionSystem,
  type MotionTokenSystem,
  type ProductSpecification,
  type ProjectAnalysisResult,
  type ResponsiveTokenSystem,
  type ThemeDefinition,
  type TokenDefinition,
  type TypographySystem,
} from '@uiforge/contracts';
import { assertDecisionEligible, evaluateDecisionEligibility } from '../decision-gate.js';
import { serializeValueToDtcg202510 } from '../dtcg.js';
import {
  verifyUpstreamColor,
  verifyUpstreamLayout,
  verifyUpstreamTypography,
} from '../shared/upstream-verify.js';
import type { EvaluateDecisionEligibilityOptions, ExistingTokenEntry } from '../types.js';
import { buildTokenId, dedupeStrings, deepFreeze, parseDurationToMs, sha256 } from '../utils.js';
import { validateTokenSystem } from '../validator.js';
import {
  buildAnimationPolicy,
  buildDurationRoles,
  buildEasingRoles,
  buildTransitions,
  extractMotionConstraints,
  type MotionGenerationOverrides,
} from './selectors.js';
import { validateMotionSystem } from './validator.js';

export interface BuildMotionSystemOptions
  extends EvaluateDecisionEligibilityOptions, MotionGenerationOverrides {
  typographySystem?: TypographySystem;
  colorSystem?: ColorSystem;
  layoutSystem?: LayoutSystem;
  projectAnalysis?: ProjectAnalysisResult;
  existingTokens?: ReadonlyArray<ExistingTokenEntry>;
  allowArchitecturalPreview?: boolean;
  engineVersion?: string;
}

const MOTION_TOKEN_HINT_RE = /(?:duration|delay|ease|easing|motion|transition|anim|spring)/i;
const ANIMATION_LIB_RE =
  /^(?:framer-motion|motion|gsap|animejs|react-spring|@react-spring\/|lottie|@formkit\/auto-animate)/i;

function evaluateBrownfieldMotion(
  existingTokens: ReadonlyArray<ExistingTokenEntry> | undefined,
  projectAnalysis: ProjectAnalysisResult | undefined,
  durationRoles: ReadonlyArray<{ role: string; ms: number; tokenPath: string }>,
  zeroMotionEnforced: boolean,
  allowRedesign: boolean,
): {
  decision: MotionSystem['brownfieldPreservation'];
  conflicts: string[];
} {
  const motionEntries = (existingTokens ?? []).filter(
    (t) =>
      MOTION_TOKEN_HINT_RE.test(t.name) ||
      t.typeHint === 'duration' ||
      t.typeHint === 'cubicBezier',
  );
  const detectedLibraries: string[] = [];
  if (projectAnalysis) {
    const depRecord = projectAnalysis.analysis.dependencies.direct ?? {};
    for (const dep of Object.keys(depRecord)) {
      if (ANIMATION_LIB_RE.test(dep)) detectedLibraries.push(dep);
    }
  }
  const brownfieldDetected = Boolean(
    projectAnalysis || motionEntries.length > 0 || detectedLibraries.length > 0,
  );
  const preservationRequired = brownfieldDetected && !allowRedesign;
  const conflicts: string[] = [];
  const notes: string[] = [];
  const mappedTokens: MotionSystem['brownfieldPreservation']['mappedTokens'] = [];

  for (const entry of motionEntries) {
    const ms = parseDurationToMs(entry.rawValue);
    if (zeroMotionEnforced && ms !== null && ms > 0) {
      mappedTokens.push({
        existingName: entry.name,
        existingValue: entry.rawValue,
        sourceFile: entry.sourceFile,
        disposition: 'CONFLICT',
        note: `Existing non-zero duration '${entry.rawValue}' conflicts with explicit zero-motion requirement.`,
      });
      conflicts.push(
        `Existing motion token '${entry.name}' (${entry.rawValue}) conflicts with explicit zero-motion requirement.`,
      );
    } else if (ms !== null && durationRoles.some((d) => d.ms === ms)) {
      mappedTokens.push({
        existingName: entry.name,
        existingValue: entry.rawValue,
        sourceFile: entry.sourceFile,
        disposition: 'MAPPED_ALIAS',
        note: `Matches generated duration role (${ms}ms).`,
      });
    } else if (preservationRequired) {
      mappedTokens.push({
        existingName: entry.name,
        existingValue: entry.rawValue,
        sourceFile: entry.sourceFile,
        disposition: 'CONFLICT',
        note: `Existing motion token '${entry.rawValue}' diverges from generated system while preservation is required.`,
      });
      conflicts.push(
        `Existing motion token '${entry.name}' (${entry.rawValue} in ${entry.sourceFile}) diverges from generated motion scale.`,
      );
    } else {
      mappedTokens.push({
        existingName: entry.name,
        existingValue: entry.rawValue,
        sourceFile: entry.sourceFile,
        disposition: 'PRESERVED',
        note: 'Retained in brownfield inventory.',
      });
    }
  }

  if (detectedLibraries.length > 0) {
    notes.push(
      `Existing animation dependencies detected (no new library introduced): ${detectedLibraries.join(', ')}.`,
    );
    if (zeroMotionEnforced) {
      conflicts.push(
        `Detected brownfield animation library (${detectedLibraries.join(', ')}) conflicts with explicit zero-motion requirement; verify runtime disablement.`,
      );
    }
  }

  return {
    decision: {
      brownfieldDetected,
      preservationRequired,
      detectedLibraries: dedupeStrings(detectedLibraries),
      mappedTokens,
      conflicts,
      notes,
    },
    conflicts,
  };
}

function buildMotionTokens(
  durationRoles: ReturnType<typeof buildDurationRoles>,
  easingRoles: ReturnType<typeof buildEasingRoles>,
  transitions: ReturnType<typeof buildTransitions>,
  zeroMotionEnforced: boolean,
  reducedMode: 'default' | 'reduced' | 'prohibited',
): {
  motionTokens: MotionTokenSystem;
  tokenValidation: ReturnType<typeof validateTokenSystem>;
} {
  const durations: TokenDefinition[] = durationRoles.map((d) => ({
    id: buildTokenId('motion', d.tokenPath),
    path: d.tokenPath,
    tier: 'primitive',
    category: 'motion',
    $type: 'duration',
    $value: `${d.ms}ms`,
    $description: d.rationale,
    origin: 'DECISION_DERIVED',
    evidenceIds: ['EVID-SYS-006'],
  }));

  // ONLY DTCG 2025.10 cubicBezier-compatible easings enter the token array;
  // steps() and linear() spring approximations remain exclusively in MotionSystem.easingRoles & $extensions['dev.uiforge'].
  const easings: TokenDefinition[] = easingRoles
    .filter((e) => e.dtcgCompatible && e.cubicBezier && e.tokenPath)
    .map((e) => ({
      id: buildTokenId('motion', e.tokenPath!),
      path: e.tokenPath!,
      tier: 'primitive',
      category: 'motion',
      $type: 'cubicBezier',
      $value: [...e.cubicBezier!] as [number, number, number, number],
      $description: e.rationale,
      origin: 'DECISION_DERIVED',
      evidenceIds: ['EVID-SYS-006'],
    }));

  const easingTokenByRole = new Map(
    easingRoles.filter((e) => e.dtcgCompatible && e.tokenPath).map((e) => [e.role, e.tokenPath!]),
  );

  const transitionTokens: TokenDefinition[] = transitions
    .filter((tr) => tr.transitionTokenPath && easingTokenByRole.has(tr.easingRole))
    .map((tr) => ({
      id: buildTokenId('motion', tr.transitionTokenPath!),
      path: tr.transitionTokenPath!,
      tier: 'semantic',
      category: 'motion',
      $type: 'transition',
      $value: {
        duration: `{motion.duration.${tr.durationRole}}`,
        delay: `${tr.delayMs}ms`,
        timingFunction: `{${easingTokenByRole.get(tr.easingRole)!}}`,
      },
      $description: `${tr.interaction}: ${tr.entryBehavior}`,
      origin: 'DECISION_DERIVED',
      evidenceIds: ['EVID-SYS-006'],
      semanticRole: 'motion',
    }));

  const motionTokens: MotionTokenSystem = {
    zeroMotionEnforced,
    durations,
    easings,
    transitions: transitionTokens,
    reducedMotionProfile: zeroMotionEnforced
      ? {
          mode: 'zero-motion',
          durationCapMs: 0,
          allowedProperties: ['opacity'],
          overrides: {},
          note: 'Explicit zero-motion requirement enforced across every duration and transition token.',
        }
      : reducedMode === 'reduced'
        ? {
            mode: 'opacity-only',
            durationCapMs: 120,
            allowedProperties: ['opacity'],
            overrides: {},
            note: 'Per-interaction reduced-motion policy suppresses spatial movement while keeping subtle <=120ms opacity cues where helpful.',
          }
        : {
            mode: 'opacity-only',
            durationCapMs: 120,
            allowedProperties: ['opacity', 'background-color', 'border-color', 'outline-color'],
            overrides: {},
            note: 'Under prefers-reduced-motion: reduce, transitions apply per-interaction strategies (instant, opacity-only, remove-movement, static-indicator-with-status) rather than one blanket 0.01ms rule.',
          },
    performancePolicy: {
      forbiddenAnimatedProperties: [
        'width',
        'height',
        'top',
        'left',
        'right',
        'bottom',
        'margin',
        'padding',
      ],
      preferCompositorOnly: true,
    },
  };

  // Minimal valid theme + responsive wrapper to reuse Phase 09.1 validateTokenSystem()
  const baseTheme: ThemeDefinition = {
    themeId: 'motion-base',
    label: 'Motion Validation Wrapper',
    mode: 'light',
    polarity: 'light',
    isBase: true,
    description: 'Minimal wrapper for Phase 09.1 motion token validation.',
    overrides: {},
  };
  const baseResp: ResponsiveTokenSystem = {
    breakpoints: [
      {
        name: 'compact',
        minWidth: '20rem',
        rationale: '320px reflow baseline wrapper for motion token validation.',
        contentDriven: true,
      },
    ],
    containers: [],
    fluidScales: [],
    densityModes: [
      {
        mode: 'default',
        touchTargetMin: '24px',
        description: 'Baseline AA target floor wrapper.',
        overrides: {},
      },
    ],
    adaptations: [],
  };

  const tokenValidation = validateTokenSystem(
    {
      primitive: [],
      semantic: [],
      component: [],
      themes: [baseTheme],
      responsive: baseResp,
      motion: motionTokens,
      contrastPairs: [],
    },
    { zeroMotionEnforced },
  );

  return { motionTokens, tokenValidation };
}

/**
 * Generates a validated, immutable Contract 42 MotionSystem from a Phase 08
 * DesignDecisionRecord and optional upstream Phase 07/06/09.2/09.3/09.4 artifacts.
 */
export function buildMotionSystem(
  rawDecision: DesignDecisionRecord,
  options: BuildMotionSystemOptions = {},
): MotionSystem {
  const eligibility = evaluateDecisionEligibility(rawDecision, options);
  const preview = Boolean(options.allowArchitecturalPreview);
  if (!preview) {
    assertDecisionEligible(rawDecision, eligibility);
  }
  const decision = rawDecision;

  const upstreamIntegrityErrors: string[] = [];
  const checkUpstream = (check: { valid: boolean; reason?: string }): void => {
    if (!check.valid && check.reason) {
      if (!preview) {
        throw new UIForgeError({
          code: ErrorCode.ERR_SECURITY_TOKEN_TAMPERED,
          category: ErrorCategory.SECURITY,
          message: check.reason,
          remediationHint:
            'Supply untampered upstream systems matching the same DDR and ProductSpecification revision.',
        });
      }
      upstreamIntegrityErrors.push(check.reason);
    }
  };
  if (options.typographySystem)
    checkUpstream(verifyUpstreamTypography(options.typographySystem, decision));
  if (options.colorSystem) checkUpstream(verifyUpstreamColor(options.colorSystem, decision));
  if (options.layoutSystem) checkUpstream(verifyUpstreamLayout(options.layoutSystem, decision));

  const constraints = extractMotionConstraints(
    decision,
    options.sourceSpecification as ProductSpecification | undefined,
    eligibility.zeroMotionEnforced,
    options,
  );
  const durationRoles = buildDurationRoles(constraints, options);
  const easingRoles = buildEasingRoles(constraints, options);
  const transitions = buildTransitions(constraints, durationRoles, easingRoles, options);
  const animationPolicy = buildAnimationPolicy(constraints);

  const tokenRes = buildMotionTokens(
    durationRoles,
    easingRoles,
    transitions,
    constraints.explicitMotionProhibited,
    constraints.userPreferenceMode,
  );

  const brownfield = evaluateBrownfieldMotion(
    options.existingTokens,
    options.projectAnalysis,
    durationRoles,
    constraints.explicitMotionProhibited,
    Boolean(options.allowRedesign),
  );

  const validation = validateMotionSystem({
    durationRoles,
    easingRoles,
    transitions,
    honorsPrefersReducedMotion: true,
    userPreferenceMode: constraints.userPreferenceMode,
    zeroMotionEnforced: tokenRes.motionTokens.zeroMotionEnforced,
    contextualCharacter: animationPolicy.contextualCharacter,
    flashRiskStatus: animationPolicy.flashRiskStatus,
    prohibitedPatterns: animationPolicy.prohibitedPatterns,
    constraints,
    tokenValidation: tokenRes.tokenValidation,
    brownfieldConflicts: brownfield.conflicts,
    decisionBlockingReasons: eligibility.blockingReasons,
    upstreamIntegrityErrors,
  });

  if (!validation.valid && !preview) {
    throw new UIForgeError({
      code: ErrorCode.ERR_VALIDATION_TOKEN_SYNTAX,
      category: ErrorCategory.VALIDATION,
      message: `MotionSystem validation failed with ${validation.errorCount} error(s): ${validation.issues
        .filter((i) => i.severity === 'ERROR')
        .map((i) => `[${i.code}] ${i.message}`)
        .join('; ')}`,
      remediationHint:
        'Fix invalid durations, cubic-bezier x1/x2 bounds, blanket transition: all, delayed focus, or bypassed motion prohibitions.',
    });
  }

  const readinessStatus =
    eligibility.eligible && validation.valid && upstreamIntegrityErrors.length === 0
      ? 'IMPLEMENTATION_READY'
      : preview
        ? 'BLOCKED_PREVIEW_ONLY'
        : 'BLOCKED';

  const body: Omit<MotionSystem, 'motionId' | 'motionHash'> = {
    $schema: 'https://schemas.uiforge.dev/v1/motion-system.json',
    motionVersion: '1.0.0',
    engineVersion: options.engineVersion ?? '0.1.0',
    readinessStatus,
    provenance: {
      decisionId: decision.decisionId,
      decisionHash: decision.decisionHash,
      specificationRevision: decision.provenance.specificationRevision,
      specificationHash: decision.provenance.specificationHash,
      selectedDirectionIds: [...decision.selectedDirectionIds],
      productCategory: constraints.productCategory,
      ...(options.typographySystem ? { typographyId: options.typographySystem.typographyId } : {}),
      ...(options.colorSystem ? { colorId: options.colorSystem.colorId } : {}),
      ...(options.layoutSystem ? { layoutId: options.layoutSystem.layoutId } : {}),
      preservedExclusions: constraints.preservedExclusions,
    },
    decisionGate: eligibility,
    durationRoles,
    easingRoles,
    transitions,
    reducedMotionPolicy: {
      honorsPrefersReducedMotion: true,
      explicitMotionProhibited: constraints.explicitMotionProhibited,
      userPreferenceMode: constraints.userPreferenceMode,
      fallbackOverrideGuard: true,
      essentialVsDecorativeNote:
        'Essential state/progress cues remain perceptible via contrast, iconography, and ARIA live announcements even when decorative/spatial motion is suppressed.',
      wcagNonProofNote:
        'prefers-reduced-motion honors WCAG 2.2 SC 2.3.3 (AAA, motion from interactions) and user OS preference; static config cannot prove live SC 2.2.2/2.3.1/2.3.2 runtime behavior.',
    },
    animationPolicy,
    tokenIntegration: tokenRes,
    brownfieldPreservation: brownfield.decision,
    rationale: dedupeStrings([
      `Contextual motion character '${animationPolicy.contextualCharacter}' calibrated for '${constraints.primaryDirection}' (${constraints.productCategory}).`,
      constraints.explicitMotionProhibited
        ? 'Explicit motion prohibition overrides every duration and transition to 0ms/instant with no escape hatch.'
        : 'Every transition specifies targeted properties (never transition: all), interruptibility, cancellation, and a tailored reduced-motion alternative.',
      constraints.includeSpringApprox
        ? 'CSS Easing Level 2 linear() spring approximation included strictly outside DTCG 2025.10 cubicBezier tokens and labeled as an approximation.'
        : 'Standard CSS cubic-bezier curves (and steps() for Brutalist where fitting) avoid speculative physics claims and zero external animation dependencies.',
    ]),
    alternatives: [
      {
        label: 'Blanket global * { transition-duration: 0.01ms !important }',
        summary: 'Single global reduced-motion kill switch across all elements.',
        tradeOff: 'Trivial one-liner CSS snippet.',
        whyNotSelected:
          'Eliminates helpful non-spatial cues (such as opacity fades on modals or static loading status readouts) and can skip JS transitionend listeners; per-interaction rules are safer.',
      },
      {
        label: 'Third-party physics spring library dependency',
        summary: 'Install framer-motion or react-spring for all UI transitions.',
        tradeOff: 'Richer true physics springs on interruptible gestures.',
        whyNotSelected:
          'Violates zero-new-dependency policy and adds bundle weight unnecessary for core semantic UI transitions.',
      },
    ],
    evidenceIds: dedupeStrings(['EVID-SYS-006', 'EVID-A11Y-004', 'EVID-DOM-002']),
    assumptions: dedupeStrings([
      'Duration bands (e.g. 60-380ms) are contextual UX heuristics, NOT normative WCAG standards.',
      'Compositor-friendly claims depend on target browser engines; paint-only color changes are labeled honestly rather than lumped with GPU transform/opacity.',
      ...constraints.contradictions,
    ]),
    unresolvedRequirements: dedupeStrings([
      ...(constraints.hasMediaOrCarousel
        ? [
            'Verify runtime pause/stop/hide control placement and keyboard operation for auto-moving content (SC 2.2.2).',
          ]
        : []),
      ...constraints.contradictions,
    ]),
    confidence:
      readinessStatus === 'IMPLEMENTATION_READY' && options.layoutSystem
        ? 'HIGH'
        : readinessStatus === 'IMPLEMENTATION_READY'
          ? 'MEDIUM'
          : 'LOW',
    accessibilityFindings: [
      {
        id: 'MOTA-SC-247-FOCUS',
        criterion: 'WCAG 2.2 SC 2.4.7 Focus Visible (AA)',
        classification: 'NORMATIVE_STANDARD',
        status:
          transitions.find((t) => t.interaction === 'focus-feedback')?.delayMs === 0
            ? 'PASS_STATIC'
            : 'FAIL_STATIC',
        statement:
          'Focus feedback specifies 0ms delay and instant outline visibility so keyboard users never lose focus tracking.',
        limitation:
          'Runtime focus contrast and unobscured rendering (SC 2.4.11) require browser testing.',
      },
      {
        id: 'MOTA-SC-222-PAUSE',
        criterion: 'WCAG 2.2 SC 2.2.2 Pause, Stop, Hide (A)',
        classification: 'NORMATIVE_STANDARD',
        status: animationPolicy.pauseStopHideRequired ? 'UNVERIFIED_RUNTIME' : 'PASS_STATIC',
        statement: animationPolicy.pauseStopHideRequired
          ? 'Moving/carousel content flagged; pause/stop/hide mechanisms required in runtime UI.'
          : 'No auto-playing >5s content is specified by the static motion system.',
        limitation:
          'Embedded third-party media or dynamic JS animations must be verified in a real browser.',
      },
      {
        id: 'MOTA-SC-231-232-FLASH',
        criterion: 'WCAG 2.2 SC 2.3.1 (A) / SC 2.3.2 (AAA) Three Flashes',
        classification: 'NORMATIVE_STANDARD',
        status:
          animationPolicy.flashRiskStatus === 'STATIC_SAFE_DESIGN'
            ? 'PASS_STATIC'
            : 'UNVERIFIED_RUNTIME',
        statement:
          'Rapid flashing/strobing >3/sec is explicitly prohibited in animation policy; static tokens cannot produce flashes by themselves.',
        limitation:
          'Actual luminance/red-flash rates require rendered video/frame analysis (e.g., PEAT) at runtime.',
      },
      {
        id: 'MOTA-SC-233-REDUCED',
        criterion: 'WCAG 2.2 SC 2.3.3 Animation from Interactions (AAA)',
        classification: 'NORMATIVE_STANDARD',
        status: 'PASS_STATIC',
        statement:
          'Every interaction defines a tailored prefers-reduced-motion alternative preserving essential information.',
        limitation:
          'SC 2.3.3 is Level AAA (enhanced target, not baseline AA); real CSS @media behavior requires browser verification.',
      },
    ],
    performanceConsiderations: {
      preferCompositorProperties: true,
      avoidBlanketTransitionAll: true,
      noNewAnimationDependency: true,
      interruptionNote:
        'All high-frequency interactions declare interruptible=true with immediate reversal/retarget semantics.',
      layoutPaintNote:
        'Paint-only color transitions and discrete grid-template-rows disclosures are labeled honestly as compositorFriendly=false.',
    },
    validation,
    limitations: dedupeStrings([
      'Static motion specs do NOT prove live 60fps performance, absence of dropped frames, SC 2.2.2 pause controls, or SC 2.3.1/2.3.2 flash-rate compliance without browser/video verification.',
      'motionHash is SHA-256 tamper-evidence only — NOT cryptographic authentication or approval attestation.',
      'DTCG 2025.10 export emits standard duration, cubicBezier, and transition objects (Community Group report, not a W3C Recommendation); CSS linear() spring approximations and steps() remain strictly inside $extensions["dev.uiforge"].',
      'CSS/keyframe code generation and true spring physics simulation are deferred to downstream phases.',
    ]),
  };

  const hash = sha256(body);
  const full = {
    ...body,
    motionId: `MOT-${hash.slice(0, 12).toUpperCase()}`,
    motionHash: hash,
  };

  const parsed = MotionSystemSchema.safeParse(full);
  if (!parsed.success) {
    throw new UIForgeError({
      code: ErrorCode.ERR_VALIDATION_TOKEN_SYNTAX,
      category: ErrorCategory.VALIDATION,
      message: `Generated MotionSystem failed Contract 42 validation: ${parsed.error.issues[0]?.message ?? 'invalid schema'}`,
      fieldErrors: parsed.error.issues.map((i) => ({
        path: i.path.join('.') || 'motion',
        issue: i.message,
      })),
    });
  }

  return deepFreeze(parsed.data);
}

/**
 * Exports standard-compliant duration, cubicBezier, and transition tokens into
 * DTCG 2025.10 Format Module JSON. Non-DTCG easings (`linear()` spring approx,
 * `steps()`) and per-interaction reduced-motion rules live strictly under
 * `$extensions['dev.uiforge']`.
 */
export function exportMotionToDtcgDocument(system: MotionSystem): Record<string, unknown> {
  const root: Record<string, unknown> = {
    $schema: 'https://www.designtokens.org/schemas/2025.10/format.json',
    $description:
      'UIForge Phase 09.5 Intelligent Motion System exported in DTCG 2025.10 Format Module JSON (Community Group report, not a W3C Recommendation).',
    $extensions: {
      'dev.uiforge': {
        motionId: system.motionId,
        motionHash: system.motionHash,
        motionVersion: system.motionVersion,
        readinessStatus: system.readinessStatus,
        zeroMotionEnforced: system.tokenIntegration.motionTokens.zeroMotionEnforced,
        contextualCharacter: system.animationPolicy.contextualCharacter,
        nonDtcgEasings: system.easingRoles.filter((e) => !e.dtcgCompatible),
        transitions: system.transitions,
        reducedMotionPolicy: system.reducedMotionPolicy,
        animationPolicy: system.animationPolicy,
      },
    },
  };

  const all: TokenDefinition[] = [
    ...system.tokenIntegration.motionTokens.durations,
    ...system.tokenIntegration.motionTokens.easings,
    ...system.tokenIntegration.motionTokens.transitions,
  ];

  for (const tok of all) {
    const parts = tok.path.split('.');
    let cursor = root;
    for (let i = 0; i < parts.length - 1; i++) {
      const seg = parts[i]!;
      if (!(seg in cursor)) cursor[seg] = {};
      cursor = cursor[seg] as Record<string, unknown>;
    }
    const leafKey = parts[parts.length - 1]!;
    cursor[leafKey] = {
      $type: tok.$type,
      $value: serializeValueToDtcg202510(tok.$type, tok.$value, tok.path),
      $description: tok.$description,
      $extensions: {
        'dev.uiforge': {
          id: tok.id,
          tier: tok.tier,
          origin: tok.origin,
          evidenceIds: [...tok.evidenceIds],
        },
      },
    };
  }

  return root;
}
