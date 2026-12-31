import {
  ErrorCategory,
  ErrorCode,
  LayoutSystemSchema,
  UIForgeError,
  type ColorSystem,
  type DesignDecisionRecord,
  type LayoutSystem,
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
import { verifyUpstreamColor, verifyUpstreamTypography } from '../shared/upstream-verify.js';
import type { EvaluateDecisionEligibilityOptions, ExistingTokenEntry } from '../types.js';
import { buildTokenId, dedupeStrings, deepFreeze, parseDimensionToPx, sha256 } from '../utils.js';
import { validateTokenSystem } from '../validator.js';
import {
  buildAlignmentRules,
  buildContainers,
  buildContentWidthRules,
  buildGridSystems,
  buildResponsiveStrategy,
  buildSectionRhythm,
  buildSpacingScale,
  extractLayoutConstraints,
  type LayoutGenerationOverrides,
} from './selectors.js';
import { validateLayoutSystem } from './validator.js';

export interface BuildLayoutSystemOptions
  extends EvaluateDecisionEligibilityOptions, LayoutGenerationOverrides {
  typographySystem?: TypographySystem;
  colorSystem?: ColorSystem;
  projectAnalysis?: ProjectAnalysisResult;
  existingTokens?: ReadonlyArray<ExistingTokenEntry>;
  allowArchitecturalPreview?: boolean;
  engineVersion?: string;
}

const SPACING_TOKEN_HINT_RE =
  /(?:space|spacing|gap|gutter|pad|margin|container|width|breakpoint|grid)/i;

function evaluateBrownfieldLayout(
  existingTokens: ReadonlyArray<ExistingTokenEntry> | undefined,
  projectAnalysis: ProjectAnalysisResult | undefined,
  spacingSteps: ReadonlyArray<{ tokenPath: string; valuePx: number }>,
  allowRedesign: boolean,
): {
  decision: LayoutSystem['brownfieldPreservation'];
  conflicts: string[];
} {
  const layoutEntries = (existingTokens ?? []).filter(
    (t) => SPACING_TOKEN_HINT_RE.test(t.name) || t.typeHint === 'dimension',
  );
  const brownfieldDetected = Boolean(projectAnalysis || layoutEntries.length > 0);
  const preservationRequired = brownfieldDetected && !allowRedesign;
  const conflicts: string[] = [];
  const notes: string[] = [];
  const mappedTokens: LayoutSystem['brownfieldPreservation']['mappedTokens'] = [];

  for (const entry of layoutEntries) {
    const px = parseDimensionToPx(entry.rawValue);
    const matching =
      px !== null ? spacingSteps.find((s) => Math.abs(s.valuePx - px) < 0.01) : undefined;
    if (matching) {
      mappedTokens.push({
        existingName: entry.name,
        existingValue: entry.rawValue,
        sourceFile: entry.sourceFile,
        mappedRole: matching.tokenPath,
        disposition: 'MAPPED_ALIAS',
        note: `Matches generated spacing step '${matching.tokenPath}' (${matching.valuePx}px).`,
      });
    } else if (preservationRequired) {
      mappedTokens.push({
        existingName: entry.name,
        existingValue: entry.rawValue,
        sourceFile: entry.sourceFile,
        disposition: 'CONFLICT',
        note: `Existing dimension token '${entry.rawValue}' differs from generated scale; preserved rather than overwritten.`,
      });
      conflicts.push(
        `Existing layout token '${entry.name}' (${entry.rawValue} in ${entry.sourceFile}) diverges from generated layout scale while preservation is required.`,
      );
    } else {
      mappedTokens.push({
        existingName: entry.name,
        existingValue: entry.rawValue,
        sourceFile: entry.sourceFile,
        disposition: 'PRESERVED',
        note: allowRedesign
          ? `Redesign authorized; existing token kept in reference inventory.`
          : `Retained in brownfield inventory.`,
      });
    }
  }

  if (projectAnalysis) {
    const cssSys = projectAnalysis.analysis.architecture.styling.primaryEngine ?? 'unknown';
    notes.push(`Detected brownfield styling engine '${cssSys}' (read-only analysis).`);
  }
  if (
    preservationRequired &&
    conflicts.length === 0 &&
    layoutEntries.length === 0 &&
    projectAnalysis
  ) {
    notes.push(
      'Brownfield project analyzed with no conflicting spacing/layout token inventory supplied; inventory may be incomplete.',
    );
  }

  return {
    decision: {
      brownfieldDetected,
      preservationRequired,
      inventoryComplete: !projectAnalysis || layoutEntries.length > 0,
      mappedTokens,
      conflicts,
      notes,
    },
    conflicts,
  };
}

function buildLayoutTokens(
  spacingSteps: ReturnType<typeof buildSpacingScale>['steps'],
  semanticRoles: ReturnType<typeof buildSpacingScale>['semanticRoles'],
  contentWidths: ReturnType<typeof buildContentWidthRules>,
  touchTargetMinPx: number,
  responsive: ResponsiveTokenSystem,
): {
  primitiveTokens: TokenDefinition[];
  semanticTokens: TokenDefinition[];
  componentTokens: TokenDefinition[];
  tokenValidation: ReturnType<typeof validateTokenSystem>;
} {
  const primitiveTokens: TokenDefinition[] = spacingSteps.map((s) => ({
    id: buildTokenId('primitive', s.tokenPath),
    path: s.tokenPath,
    tier: 'primitive',
    category: 'primitive',
    $type: 'dimension',
    $value: `${s.valuePx}px`,
    $description: s.usage,
    origin: 'DECISION_DERIVED',
    evidenceIds: ['EVID-SYS-001'],
  }));

  primitiveTokens.push({
    id: buildTokenId('primitive', 'primitive.layout.target-min'),
    path: 'primitive.layout.target-min',
    tier: 'primitive',
    category: 'primitive',
    $type: 'dimension',
    $value: `${touchTargetMinPx}px`,
    $description:
      'Minimum interactive pointer target size (WCAG 2.2 AA SC 2.5.8 floor = 24px; enhanced AAA SC 2.5.5 = 44px).',
    origin: 'DECISION_DERIVED',
    evidenceIds: touchTargetMinPx >= 44 ? ['EVID-A11Y-003', 'EVID-SYS-003'] : ['EVID-A11Y-003'],
  });

  for (const w of contentWidths) {
    if (w.maxWidthRem !== undefined && w.widthKind !== 'full-bleed') {
      const pPath = `primitive.layout.max-width.${w.context}`;
      primitiveTokens.push({
        id: buildTokenId('primitive', pPath),
        path: pPath,
        tier: 'primitive',
        category: 'primitive',
        $type: 'dimension',
        $value: `${w.maxWidthRem}rem`,
        $description: `Canonical max-inline-size for '${w.context}' (${w.widthKind}).`,
        origin: 'DECISION_DERIVED',
        evidenceIds: w.evidenceIds.length ? [...w.evidenceIds] : ['EVID-LAY-001'],
      });
    }
  }

  const semanticTokens: TokenDefinition[] = semanticRoles.map((r) => ({
    id: buildTokenId('semantic', r.tokenPath),
    path: r.tokenPath,
    tier: 'semantic',
    category: 'semantic',
    $type: 'dimension',
    $value: r.primitiveRef,
    $description: r.rationale,
    origin: 'DECISION_DERIVED',
    evidenceIds: r.distinguishesTargetSize ? ['EVID-A11Y-003'] : ['EVID-SYS-001'],
    semanticRole: r.tokenPath.startsWith('semantic.layout.') ? 'layout' : 'spacing',
  }));

  semanticTokens.push({
    id: buildTokenId('semantic', 'semantic.layout.target-min'),
    path: 'semantic.layout.target-min',
    tier: 'semantic',
    category: 'semantic',
    $type: 'dimension',
    $value: '{primitive.layout.target-min}',
    $description:
      'Semantic minimum interactive target size, intentionally decoupled from visual spacing padding.',
    origin: 'DECISION_DERIVED',
    evidenceIds: touchTargetMinPx >= 44 ? ['EVID-A11Y-003', 'EVID-SYS-003'] : ['EVID-A11Y-003'],
    semanticRole: 'sizing',
  });

  const componentTokens: TokenDefinition[] = [
    {
      id: buildTokenId('component', 'component.card.padding'),
      path: 'component.card.padding',
      tier: 'component',
      category: 'component',
      $type: 'dimension',
      $value: '{semantic.layout.card-padding}',
      $description:
        'Card internal padding alias; nested cards step down via semantic.space.stack-md.',
      origin: 'DECISION_DERIVED',
      evidenceIds: ['EVID-LAY-001'],
      componentMeta: { component: 'card', anatomy: 'container' },
    },
    {
      id: buildTokenId('component', 'component.form.gap'),
      path: 'component.form.gap',
      tier: 'component',
      category: 'component',
      $type: 'dimension',
      $value: '{semantic.space.stack-lg}',
      $description: 'Vertical spacing between distinct form groups.',
      origin: 'DECISION_DERIVED',
      evidenceIds: ['EVID-SYS-004'],
      componentMeta: { component: 'form', anatomy: 'group' },
    },
    {
      id: buildTokenId('component', 'component.dialog.padding'),
      path: 'component.dialog.padding',
      tier: 'component',
      category: 'component',
      $type: 'dimension',
      $value: '{semantic.layout.card-padding}',
      $description: 'Dialog container inner padding.',
      origin: 'DECISION_DERIVED',
      evidenceIds: ['EVID-LAY-001'],
      componentMeta: { component: 'dialog', anatomy: 'container' },
    },
  ];

  // Minimal placeholder theme & motion wrappers to reuse Phase 09.1 validateTokenSystem()
  const baseTheme: ThemeDefinition = {
    themeId: 'layout-base',
    label: 'Layout Structural Base',
    mode: 'light',
    polarity: 'light',
    isBase: true,
    description: 'Minimal base context for Phase 09.1 token validation of layout tiers.',
    overrides: {},
  };
  const zeroMotionWrapper: MotionTokenSystem = {
    zeroMotionEnforced: false,
    durations: [],
    easings: [],
    transitions: [],
    reducedMotionProfile: {
      mode: 'instant-state-change',
      durationCapMs: 0,
      allowedProperties: ['opacity'],
      overrides: {},
      note: 'Layout token validation wrapper only; authoritative motion rules live in Phase 09.5 MotionSystem.',
    },
    performancePolicy: {
      forbiddenAnimatedProperties: ['width', 'height', 'top', 'left'],
      preferCompositorOnly: true,
    },
  };

  const tokenValidation = validateTokenSystem({
    primitive: primitiveTokens,
    semantic: semanticTokens,
    component: componentTokens,
    themes: [baseTheme],
    responsive,
    motion: zeroMotionWrapper,
    contrastPairs: [],
  });

  return { primitiveTokens, semanticTokens, componentTokens, tokenValidation };
}

/**
 * Generates a validated, immutable Contract 41 LayoutSystem from a Phase 08
 * DesignDecisionRecord and optional upstream Phase 07/06/09.2/09.3 artifacts.
 */
export function buildLayoutSystem(
  rawDecision: DesignDecisionRecord,
  options: BuildLayoutSystemOptions = {},
): LayoutSystem {
  const eligibility = evaluateDecisionEligibility(rawDecision, options);
  const preview = Boolean(options.allowArchitecturalPreview);
  if (!preview) {
    assertDecisionEligible(rawDecision, eligibility);
  }
  const decision = rawDecision;

  const upstreamIntegrityErrors: string[] = [];
  if (options.typographySystem) {
    const check = verifyUpstreamTypography(options.typographySystem, decision);
    if (!check.valid && check.reason) {
      if (!preview) {
        throw new UIForgeError({
          code: ErrorCode.ERR_SECURITY_TOKEN_TAMPERED,
          category: ErrorCategory.SECURITY,
          message: check.reason,
          remediationHint:
            'Supply a valid, untampered TypographySystem matching the same DDR and ProductSpecification revision.',
        });
      }
      upstreamIntegrityErrors.push(check.reason);
    }
  }
  if (options.colorSystem) {
    const check = verifyUpstreamColor(options.colorSystem, decision);
    if (!check.valid && check.reason) {
      if (!preview) {
        throw new UIForgeError({
          code: ErrorCode.ERR_SECURITY_TOKEN_TAMPERED,
          category: ErrorCategory.SECURITY,
          message: check.reason,
          remediationHint:
            'Supply a valid, untampered ColorSystem matching the same DDR and ProductSpecification revision.',
        });
      }
      upstreamIntegrityErrors.push(check.reason);
    }
  }

  const constraints = extractLayoutConstraints(
    decision,
    options.sourceSpecification as ProductSpecification | undefined,
    options.typographySystem,
    options,
  );
  const contentWidths = buildContentWidthRules(constraints, options.typographySystem, options);
  const gridSystems = buildGridSystems(constraints, options, contentWidths);
  const spacingScale = buildSpacingScale(constraints, options);
  const respRaw = buildResponsiveStrategy(constraints, contentWidths, options);
  const sectionRhythm = buildSectionRhythm(
    constraints,
    spacingScale.steps,
    options.typographySystem,
  );
  const containers = buildContainers(constraints, contentWidths);
  const alignmentRules = buildAlignmentRules(constraints, options);

  const responsiveTokens: ResponsiveTokenSystem = {
    breakpoints: respRaw.breakpoints,
    containers: respRaw.containers,
    fluidScales: respRaw.fluidScales,
    densityModes: [
      {
        mode:
          constraints.densityMode === 'spacious'
            ? 'comfortable'
            : constraints.densityMode === 'compact'
              ? 'compact'
              : 'default',
        touchTargetMin: `${Math.max(24, spacingScale.touchTargetMinPx)}px`,
        description: `Active ${constraints.densityMode} layout density decoupled from minimum interactive target size.`,
        overrides: {
          'semantic.layout.card-padding': `{${spacingScale.semanticRoles.find((r) => r.role === 'card-padding')?.primitiveRef.replace(/^\{|\}$/g, '') ?? 'primitive.space.4'}}`,
        },
      },
      {
        mode: 'comfortable',
        touchTargetMin: '44px',
        description:
          'Touch-friendly density profile meeting WCAG 2.2 AAA SC 2.5.5 (44x44px target).',
        overrides: {
          'semantic.layout.card-padding': `{${spacingScale.steps[Math.min(spacingScale.steps.length - 1, 6)]!.tokenPath}}`,
        },
      },
    ],
    adaptations:
      respRaw.breakpoints.length >= 3
        ? [
            {
              scopeType: 'breakpoint',
              scopeName: respRaw.breakpoints[2]!.name,
              rationale:
                'Expands outer page shell padding when viewport supports wider framing margins.',
              overrides: {
                'semantic.layout.container-padding': `{${spacingScale.steps[Math.min(spacingScale.steps.length - 1, 6)]!.tokenPath}}`,
              },
            },
          ]
        : [],
  };

  // Validate token tier dependencies + Phase 09.1 responsive rules
  const tokenRes = buildLayoutTokens(
    spacingScale.steps,
    spacingScale.semanticRoles,
    contentWidths,
    spacingScale.touchTargetMinPx,
    responsiveTokens,
  );

  const brownfield = evaluateBrownfieldLayout(
    options.existingTokens,
    options.projectAnalysis,
    spacingScale.steps,
    Boolean(options.allowRedesign),
  );

  const containerPadPx =
    spacingScale.semanticRoles.find((r) => r.role === 'container-padding')?.valuePx ?? 24;

  const validation = validateLayoutSystem({
    contentWidths,
    gridSystems,
    spacingSteps: spacingScale.steps,
    touchTargetMinPx: spacingScale.touchTargetMinPx,
    responsive: responsiveTokens,
    sectionRhythm: sectionRhythm.rules,
    containers,
    alignmentDirection: constraints.direction,
    alignmentRules,
    constraints,
    typographySystem: options.typographySystem,
    tokenValidation: tokenRes.tokenValidation,
    brownfieldConflicts: brownfield.conflicts,
    containerPaddingPx: containerPadPx,
    narrowContainerEmbedded: constraints.narrowContainerEmbedded,
    decisionBlockingReasons: eligibility.blockingReasons,
    upstreamIntegrityErrors,
  });

  if (!validation.valid && !preview) {
    throw new UIForgeError({
      code: ErrorCode.ERR_VALIDATION_TOKEN_SYNTAX,
      category: ErrorCategory.VALIDATION,
      message: `LayoutSystem validation failed with ${validation.errorCount} error(s): ${validation.issues
        .filter((i) => i.severity === 'ERROR')
        .map((i) => `[${i.code}] ${i.message}`)
        .join('; ')}`,
      remediationHint:
        'Fix invalid dimensions, grid spans, reversed breakpoints, RTL leaks, target-size violations, or exclusion conflicts.',
    });
  }

  const readinessStatus =
    eligibility.eligible && validation.valid && upstreamIntegrityErrors.length === 0
      ? 'IMPLEMENTATION_READY'
      : preview
        ? 'BLOCKED_PREVIEW_ONLY'
        : 'BLOCKED';

  const body: Omit<LayoutSystem, 'layoutId' | 'layoutHash'> = {
    $schema: 'https://schemas.uiforge.dev/v1/layout-system.json',
    layoutVersion: '1.0.0',
    engineVersion: options.engineVersion ?? '0.1.0',
    readinessStatus,
    provenance: {
      decisionId: decision.decisionId,
      decisionHash: decision.decisionHash,
      specificationRevision: decision.provenance.specificationRevision,
      specificationHash: decision.provenance.specificationHash,
      selectedDirectionIds: [...decision.selectedDirectionIds],
      productCategory: constraints.productCategory,
      ...(options.typographySystem
        ? {
            typographyId: options.typographySystem.typographyId,
            typographyHash: options.typographySystem.typographyHash,
          }
        : {}),
      ...(options.colorSystem
        ? {
            colorId: options.colorSystem.colorId,
            colorHash: options.colorSystem.colorHash,
          }
        : {}),
      direction: constraints.direction,
      preservedExclusions: constraints.preservedExclusions,
    },
    decisionGate: eligibility,
    contentWidths,
    gridSystems,
    spacingScale: {
      densityMode: spacingScale.densityMode,
      scaleKind: spacingScale.scaleKind,
      baseUnitPx: spacingScale.baseUnitPx,
      touchTargetMinPx: Math.max(24, spacingScale.touchTargetMinPx),
      rationale: spacingScale.rationale,
      steps: spacingScale.steps,
      semanticRoles: spacingScale.semanticRoles,
    },
    responsiveStrategy: {
      mobileFirst: respRaw.mobileFirst,
      contentDrivenBreakpoints: respRaw.contentDrivenBreakpoints,
      prefersCssOverJs: true,
      zoomSupportNote: respRaw.zoomSupportNote,
      rtlCompatible: true,
      orientationRestriction: 'none',
      intervalCoverageVerified: validation.issues.every(
        (i) =>
          i.code !== 'REVERSED_BREAKPOINTS' &&
          i.code !== 'OVERLAPPING_RESPONSIVE_RANGE' &&
          i.code !== 'DUPLICATE_BREAKPOINT',
      ),
      responsiveTokens,
    },
    sectionRhythm,
    containers,
    alignmentConventions: {
      direction: constraints.direction,
      rules: alignmentRules,
    },
    tokenIntegration: {
      primitiveTokens: tokenRes.primitiveTokens,
      semanticTokens: tokenRes.semanticTokens,
      componentTokens: tokenRes.componentTokens,
      tokenValidation: tokenRes.tokenValidation,
    },
    brownfieldPreservation: brownfield.decision,
    rationale: dedupeStrings([
      `Primary direction '${constraints.primaryDirection}'${constraints.secondaryDirection ? ` + secondary '${constraints.secondaryDirection}'` : ''} drives shell framing, grid strategy ('${gridSystems[0]?.strategy}'), and '${spacingScale.densityMode}' density mode.`,
      options.typographySystem
        ? `Reading widths and paragraph rhythm integrated directly with TypographySystem ${options.typographySystem.typographyId}.`
        : 'No TypographySystem supplied; reading measures use directional Latin-prose heuristic defaults pending Phase 09.2 integration.',
      constraints.direction === 'rtl'
        ? 'RTL writing direction active: all alignment rules and container paddings use logical inline-start/end properties.'
        : 'LTR writing direction active with logical inline-start/end properties preserved for zero-cost RTL mirroring.',
    ]),
    alternatives: [
      {
        label: 'Uniform 12-column CSS Grid across all views',
        summary:
          'Conventional 12-column grid for every page and module regardless of content type.',
        tradeOff: 'Predictable familiarity for teams used to Bootstrap-like grids.',
        whyNotSelected:
          gridSystems[0]?.strategy === 'column'
            ? 'Kept only for the primary Swiss-inspired canvas; collection and toolbar layouts still use intrinsic CSS Grid and 1D Flexbox.'
            : `Less suited than '${gridSystems[0]?.strategy}' for '${constraints.productCategory}' content structure and risks repetitive template monotony.`,
      },
      {
        label: 'Rigid fixed-pixel desktop wrapper',
        summary: 'Centered 1280px fixed-width shell with non-wrapping sections.',
        tradeOff: 'Pixel-identical layout at one laptop resolution.',
        whyNotSelected:
          'Breaks 320px/400% zoom reflow (WCAG 2.2 SC 1.4.10) and wastes ultrawide operational canvases.',
      },
    ],
    evidenceIds: dedupeStrings([
      'EVID-LAY-001',
      'EVID-SYS-001',
      'EVID-TYP-001',
      'EVID-A11Y-003',
      'EVID-DOM-001',
      ...(spacingScale.touchTargetMinPx >= 44 ? ['EVID-SYS-003'] : []),
    ]),
    assumptions: dedupeStrings([
      'Root font size defaults to 16px nominal (1rem = 16px) for static px/rem parity checks; runtime user font-size scaling adjusts rem dynamically.',
      '4px/8px and modular spacing scales are contextual engineering heuristics, not normative standards.',
      ...constraints.contradictions,
    ]),
    unresolvedRequirements: dedupeStrings([
      ...(!options.typographySystem
        ? ['TypographySystem not linked; verify readingMeasures alignment before implementation.']
        : []),
      ...(!options.colorSystem
        ? [
            'ColorSystem not linked; surface borders/dividers and container elevation pairing remain independent.',
          ]
        : []),
      ...constraints.contradictions,
    ]),
    confidence:
      options.typographySystem && options.colorSystem && readinessStatus === 'IMPLEMENTATION_READY'
        ? 'HIGH'
        : readinessStatus === 'IMPLEMENTATION_READY'
          ? 'MEDIUM'
          : 'LOW',
    accessibilityFindings: [
      {
        id: 'LAYA-SC-1410-REFLOW',
        criterion: 'WCAG 2.2 SC 1.4.10 Reflow (AA)',
        classification: 'NORMATIVE_STANDARD',
        status: 'UNVERIFIED_RUNTIME',
        statement:
          'Fluid max-inline-size containers avoid rigid >320px min-widths; 2D tables and code blocks declare local horizontal scroll wrappers.',
        limitation:
          'Static layout tokens cannot verify live 320px/400% zoom reflow, sticky chrome overlap, or dynamic content overflow without a real browser.',
      },
      {
        id: 'LAYA-SC-258-TARGET',
        criterion: 'WCAG 2.2 SC 2.5.8 Target Size Minimum (AA) vs SC 2.5.5 (AAA)',
        classification: 'NORMATIVE_STANDARD',
        status: spacingScale.touchTargetMinPx >= 24 ? 'PASS_STATIC' : 'FAIL_STATIC',
        statement: `Minimum interactive target floor is ${spacingScale.touchTargetMinPx}px (AA floor 24x24 CSS px; AAA enhanced 44x44 CSS px).`,
        limitation:
          'Actual rendered hit boxes depend on component markup, icon-button sizing, and spacing-offset exceptions in the DOM.',
      },
      {
        id: 'LAYA-SC-134-ORIENTATION',
        criterion: 'WCAG 2.2 SC 1.3.4 Orientation (AA)',
        classification: 'NORMATIVE_STANDARD',
        status: 'PASS_STATIC',
        statement: 'No portrait or landscape orientation lock is imposed.',
        limitation:
          'Runtime viewport-height behavior under mobile virtual keyboards requires browser verification.',
      },
    ],
    validation,
    limitations: dedupeStrings([
      'Static layout specs do NOT prove live browser rendering, WCAG 2.2 SC 1.4.10 reflow, sticky-element occlusion, or SC 2.4.11 Focus Not Obscured.',
      'layoutHash is SHA-256 tamper-evidence only — NOT cryptographic authentication or approval attestation.',
      'DTCG 2025.10 export emits portable px/rem dimension tokens only (Community Group report, not a W3C Recommendation); clamp(), fr, minmax(), and @container rules live in $extensions["dev.uiforge"].',
      'CSS/Tailwind code emission and Style Dictionary compilation are deferred to downstream generation phases.',
    ]),
  };

  const hash = sha256(body);
  const full = {
    ...body,
    layoutId: `LAY-${hash.slice(0, 12).toUpperCase()}`,
    layoutHash: hash,
  };

  const parsed = LayoutSystemSchema.safeParse(full);
  if (!parsed.success) {
    throw new UIForgeError({
      code: ErrorCode.ERR_VALIDATION_TOKEN_SYNTAX,
      category: ErrorCategory.VALIDATION,
      message: `Generated LayoutSystem failed Contract 41 validation: ${parsed.error.issues[0]?.message ?? 'invalid schema'}`,
      fieldErrors: parsed.error.issues.map((i) => ({
        path: i.path.join('.') || 'layout',
        issue: i.message,
      })),
    });
  }

  return deepFreeze(parsed.data);
}

/**
 * Exports portable spacing, sizing, and width tokens into official DTCG 2025.10 Format Module JSON.
 * Non-portable CSS expressions (clamp(), fr, minmax(), @container) are stored strictly under
 * `$extensions['dev.uiforge']`, never inside DTCG `$value`.
 */
export function exportLayoutToDtcgDocument(system: LayoutSystem): Record<string, unknown> {
  const root: Record<string, unknown> = {
    $schema: 'https://www.designtokens.org/schemas/2025.10/format.json',
    $description:
      'UIForge Phase 09.4 Intelligent Layout System exported in DTCG 2025.10 Format Module JSON (Community Group report, not a W3C Recommendation).',
    $extensions: {
      'dev.uiforge': {
        layoutId: system.layoutId,
        layoutHash: system.layoutHash,
        layoutVersion: system.layoutVersion,
        readinessStatus: system.readinessStatus,
        direction: system.provenance.direction,
        densityMode: system.spacingScale.densityMode,
        scaleKind: system.spacingScale.scaleKind,
        touchTargetMinPx: system.spacingScale.touchTargetMinPx,
        contentWidths: system.contentWidths,
        gridSystems: system.gridSystems,
        responsive: system.responsiveStrategy.responsiveTokens,
        containers: system.containers,
        alignmentConventions: system.alignmentConventions,
      },
    },
  };

  const all: TokenDefinition[] = [
    ...system.tokenIntegration.primitiveTokens,
    ...system.tokenIntegration.semanticTokens,
    ...system.tokenIntegration.componentTokens,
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
