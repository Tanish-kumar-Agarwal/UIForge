import {
  ErrorCategory,
  ErrorCode,
  TypographySystemSchema,
  UIForgeError,
  type DesignDecisionRecord,
  type FluidScaleToken,
  type ProductSpecification,
  type ProjectAnalysisResult,
  type TokenDefinition,
  type TypographyAccessibilityFinding,
  type TypographyBrownfieldDecision,
  type TypographySystem,
} from '@uiforge/contracts';
import { assertDecisionEligible, evaluateDecisionEligibility } from '../decision-gate.js';
import { serializeValueToDtcg202510 } from '../dtcg.js';
import type { EvaluateDecisionEligibilityOptions } from '../types.js';
import { buildTokenId, dedupeStrings, deepFreeze, sha256 } from '../utils.js';
import { validateTokenSystem } from '../validator.js';
import {
  buildHeadingHierarchy,
  buildReadingMeasures,
  buildTypeScale,
  buildWeightMappings,
  extractTypographyConstraints,
  getActiveTypographyFamilyIds,
  selectFontPairing,
  type TypographyGenerationOverrides,
} from './selectors.js';
import { validateTypographySystem } from './validator.js';

export interface BuildTypographySystemOptions
  extends EvaluateDecisionEligibilityOptions,
    TypographyGenerationOverrides {
  projectAnalysis?: ProjectAnalysisResult;
  existingFonts?: ReadonlyArray<{
    family: string;
    sourceFile: string;
    usageStatus?: 'declared' | 'imported' | 'asset-only' | 'referenced';
  }>;
  allowArchitecturalPreview?: boolean;
  engineVersion?: string;
}

function kebab(camel: string): string {
  return camel.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
}

/**
 * Verifies Contract 39 schema validity and SHA-256 tamper-evidence of a TypographySystem.
 * Note: SHA-256 detects accidental/casual drift only — NOT cryptographic authentication.
 */
export function verifyTypographySystemIntegrity(raw: unknown): {
  valid: boolean;
  reason?: string;
} {
  const parsed = TypographySystemSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      valid: false,
      reason: `Contract 39 schema validation failed: ${parsed.error.issues[0]?.message ?? 'invalid structure'}`,
    };
  }
  const { typographyId, typographyHash, ...body } = parsed.data;
  const recomputed = sha256(body);
  if (recomputed !== typographyHash) {
    return {
      valid: false,
      reason: 'TypographySystem SHA-256 hash mismatch (payload modified after creation).',
    };
  }
  const expectedId = `TYP-${recomputed.slice(0, 12).toUpperCase()}`;
  if (expectedId !== typographyId) {
    return {
      valid: false,
      reason: `TypographySystem typographyId '${typographyId}' does not match hash prefix '${expectedId}'.`,
    };
  }
  return { valid: true };
}

function buildBrownfieldDecision(params: {
  pa?: ProjectAnalysisResult;
  existingFonts?: BuildTypographySystemOptions['existingFonts'];
  preservationRequired: boolean;
  fontOverrides?: TypographyGenerationOverrides['fontOverrides'];
}): { decision: TypographyBrownfieldDecision; preservedFamilies: string[]; conflicts: string[] } {
  const detected: TypographyBrownfieldDecision['detectedFonts'] = [];
  const preservedFamilies: string[] = [];
  const conflicts: string[] = [];
  const notes: string[] = [];

  const paFonts = params.pa?.analysis.architecture.styling.fonts ?? [];
  for (const f of paFonts) {
    const isUnused = f.usageStatus === 'asset-only';
    const overridden =
      params.fontOverrides?.body?.familyName || params.fontOverrides?.body?.catalogueId;
    const isConflict =
      params.preservationRequired &&
      Boolean(overridden) &&
      f.family.toLowerCase() !== (params.fontOverrides?.body?.familyName ?? '').toLowerCase() &&
      f.family.toLowerCase() !== (params.fontOverrides?.body?.catalogueId ?? '').toLowerCase();

    if (isConflict) {
      conflicts.push(
        `Brownfield preservation requires keeping '${f.family}' (${f.location.filePath}), contradicting override.`,
      );
    }
    const disposition = isUnused
      ? 'IGNORED_UNUSED'
      : isConflict
        ? 'CONFLICT_WITH_OVERRIDE'
        : 'PRESERVED';
    if (disposition === 'PRESERVED') preservedFamilies.push(f.family);
    detected.push({
      family: f.family,
      source: f.source,
      usageStatus: f.usageStatus,
      disposition,
      note: isUnused
        ? 'Asset-only font file detected without active declaration/reference.'
        : `Detected from Phase 06 ${f.source} at ${f.location.filePath}.`,
    });
  }

  for (const ef of params.existingFonts ?? []) {
    if (detected.some((d) => d.family.toLowerCase() === ef.family.toLowerCase())) continue;
    preservedFamilies.push(ef.family);
    detected.push({
      family: ef.family,
      source: ef.sourceFile,
      usageStatus: ef.usageStatus ?? 'declared',
      disposition: 'PRESERVED',
      note: `Caller-supplied existing font inventory entry (${ef.sourceFile}).`,
    });
  }

  const brownfieldDetected = detected.length > 0 || Boolean(params.pa);
  const inventoryComplete =
    !params.pa ||
    (params.existingFonts !== undefined && params.existingFonts.length > 0) ||
    paFonts.length > 0;

  if (params.pa && paFonts.length === 0 && !params.existingFonts?.length) {
    notes.push(
      'Phase 06 analysis reported zero explicit font declarations; cannot assume no custom fonts exist in external stylesheets or runtime assets.',
    );
  }
  if (paFonts.length > 0) {
    notes.push(
      'Phase 06 detects declared/imported font names only — it does not verify installed .woff2 file integrity, license ownership, or glyph subsets.',
    );
  }

  return {
    decision: {
      brownfieldDetected,
      preservationRequired: params.preservationRequired,
      inventoryComplete,
      detectedFonts: detected,
      notes,
    },
    preservedFamilies: dedupeStrings(preservedFamilies),
    conflicts,
  };
}

/**
 * Transforms an eligible Phase 08 DesignDecisionRecord (plus optional Phase 07
 * ProductSpecification, Phase 06 ProjectAnalysisResult, and caller overrides)
 * into a deterministic, deeply frozen Contract 39 TypographySystem integrated
 * directly with Phase 09.1 tokens and DTCG 2025.10 composite `typography` tokens.
 */
export function buildTypographySystem(
  rawDecision: DesignDecisionRecord,
  options: BuildTypographySystemOptions = {},
): TypographySystem {
  const engineVersion = options.engineVersion ?? '0.1.0';
  const eligibility = evaluateDecisionEligibility(rawDecision, options);

  if (!options.allowArchitecturalPreview) {
    assertDecisionEligible(rawDecision, eligibility);
  } else if (!eligibility.integrityValid) {
    throw new UIForgeError({
      code: ErrorCode.ERR_SECURITY_TOKEN_TAMPERED,
      category: ErrorCategory.SECURITY,
      message: `Cannot build even a typography preview from a tampered DesignDecisionRecord: ${eligibility.blockingReasons.join('; ')}`,
    });
  }

  const decision = rawDecision;
  const spec: ProductSpecification | undefined = options.sourceSpecification;
  const constraints = extractTypographyConstraints(decision, spec, options);

  const prelimBrownfield = buildBrownfieldDecision({
    pa: options.projectAnalysis,
    existingFonts: options.existingFonts,
    preservationRequired: eligibility.brownfieldPreservationRequired,
    fontOverrides: options.fontOverrides,
  });

  const pairing = selectFontPairing({
    constraints,
    overrides: options,
    preservedBrownfieldFamilies: prelimBrownfield.preservedFamilies,
    preservationRequired: eligibility.brownfieldPreservationRequired,
  });

  const brownfield = buildBrownfieldDecision({
    pa: options.projectAnalysis,
    existingFonts: options.existingFonts,
    preservationRequired: eligibility.brownfieldPreservationRequired,
    fontOverrides: options.fontOverrides,
  });

  const bodySel = pairing.selections.find((s) => s.slot === 'body');
  const bodyCap = pairing.capabilities.find((c) => c.catalogueId === bodySel?.catalogueId);

  const weightMappings = buildWeightMappings({
    selections: pairing.selections,
    capabilities: pairing.capabilities,
    overrides: options,
  });

  const scale = buildTypeScale({
    constraints,
    weightMappings,
    bodyFontProfile: bodyCap,
    overrides: options,
  });

  const readingMeasures = buildReadingMeasures(constraints, bodyCap, options);
  const headingHierarchy = buildHeadingHierarchy(spec, options);

  // Token integration with Phase 09.1 3-tier hierarchy + deduplicated primitives (no redundant 0rem or duplicate family primitives!)
  const primitiveTokens: TokenDefinition[] = [];
  const semanticTokens: TokenDefinition[] = [];
  const componentTokens: TokenDefinition[] = [];
  const compositeTypographyTokens: TokenDefinition[] = [];
  const fluidScales: FluidScaleToken[] = [];

  const familyPathBySlot = new Map<string, string>();
  const emittedFamilyPaths = new Set<string>();
  for (const sel of pairing.selections) {
    const famSlug = sel.catalogueId.toLowerCase().replace(/[^a-z0-9-]+/g, '-');
    const path = `primitive.font.family.${famSlug}`;
    familyPathBySlot.set(sel.slot, path);
    if (!emittedFamilyPaths.has(path)) {
      emittedFamilyPaths.add(path);
      primitiveTokens.push({
        id: buildTokenId('primitive', path),
        path,
        tier: 'primitive',
        category: 'primitive',
        $type: 'fontFamily',
        $value: sel.familyStack,
        $description: `Deduplicated font stack primitive for '${sel.catalogueId}'.`,
        origin: sel.origin === 'BROWNFIELD_PRESERVED' ? 'BROWNFIELD_PRESERVED' : 'DECISION_DERIVED',
        evidenceIds: [],
      });
    }
  }

  const emittedWeights = new Set<number>();
  let zeroTrackingEmitted = false;
  const zeroTrackingPath = 'primitive.font.tracking.zero';

  for (const step of scale.steps) {
    const slug = kebab(step.role);
    if (!emittedWeights.has(step.weight)) {
      emittedWeights.add(step.weight);
      primitiveTokens.push({
        id: buildTokenId('primitive', `primitive.font.weight.w${step.weight}`),
        path: `primitive.font.weight.w${step.weight}`,
        tier: 'primitive',
        category: 'primitive',
        $type: 'fontWeight',
        $value: step.weight,
        $description: `Verified font weight primitive (${step.weight}).`,
        origin: 'DECISION_DERIVED',
        evidenceIds: [],
      });
    }

    let trackingRef = zeroTrackingPath;
    if (step.letterSpacingRem === 0) {
      if (!zeroTrackingEmitted) {
        zeroTrackingEmitted = true;
        primitiveTokens.push({
          id: buildTokenId('primitive', zeroTrackingPath),
          path: zeroTrackingPath,
          tier: 'primitive',
          category: 'primitive',
          $type: 'dimension',
          $value: '0rem',
          $description: 'Shared neutral zero letter-spacing primitive (avoids duplicate 0rem tokens).',
          origin: 'DECISION_DERIVED',
          evidenceIds: [],
        });
      }
    } else {
      trackingRef = `primitive.font.tracking.${slug}`;
      primitiveTokens.push({
        id: buildTokenId('primitive', trackingRef),
        path: trackingRef,
        tier: 'primitive',
        category: 'primitive',
        $type: 'dimension',
        $value: `${step.letterSpacingRem}rem`,
        $description: `Optical letter spacing for '${step.role}' (${step.letterSpacingEm}em resolved at ${step.sizeRem}rem for DTCG 2025.10 portability).`,
        origin: 'DECISION_DERIVED',
        evidenceIds: [],
      });
    }

    primitiveTokens.push(
      {
        id: buildTokenId('primitive', `primitive.font.size.${slug}`),
        path: `primitive.font.size.${slug}`,
        tier: 'primitive',
        category: 'primitive',
        $type: 'dimension',
        $value: `${step.sizeRem}rem`,
        $description: `Type scale step '${step.role}' (${step.sizePxNominal}px nominal at 16px root).`,
        origin: 'DECISION_DERIVED',
        evidenceIds: ['EVID-TYP-002'],
      },
      {
        id: buildTokenId('primitive', `primitive.font.leading.${slug}`),
        path: `primitive.font.leading.${slug}`,
        tier: 'primitive',
        category: 'primitive',
        $type: 'number',
        $value: step.lineHeight,
        $description: `Role line-height multiplier for '${step.role}'.`,
        origin: 'DECISION_DERIVED',
        evidenceIds: ['EVID-TYP-002'],
      },
    );

    const famPrimPath = familyPathBySlot.get(step.fontSlot)!;
    semanticTokens.push(
      {
        id: buildTokenId('semantic', `semantic.typography.${slug}.family`),
        path: `semantic.typography.${slug}.family`,
        tier: 'semantic',
        category: 'semantic',
        $type: 'fontFamily',
        $value: `{${famPrimPath}}`,
        $description: `Semantic font family role for '${step.role}'.`,
        origin: 'DECISION_DERIVED',
        evidenceIds: [],
        semanticRole: 'typography',
      },
      {
        id: buildTokenId('semantic', `semantic.typography.${slug}.size`),
        path: `semantic.typography.${slug}.size`,
        tier: 'semantic',
        category: 'semantic',
        $type: 'dimension',
        $value: `{primitive.font.size.${slug}}`,
        $description: `Semantic font size role for '${step.role}'.`,
        origin: 'DECISION_DERIVED',
        evidenceIds: ['EVID-TYP-002'],
        semanticRole: 'typography',
      },
      {
        id: buildTokenId('semantic', `semantic.typography.${slug}.weight`),
        path: `semantic.typography.${slug}.weight`,
        tier: 'semantic',
        category: 'semantic',
        $type: 'fontWeight',
        $value: `{primitive.font.weight.w${step.weight}}`,
        $description: `Semantic font weight role for '${step.role}'.`,
        origin: 'DECISION_DERIVED',
        evidenceIds: [],
        semanticRole: 'typography',
      },
      {
        id: buildTokenId('semantic', `semantic.typography.${slug}.leading`),
        path: `semantic.typography.${slug}.leading`,
        tier: 'semantic',
        category: 'semantic',
        $type: 'number',
        $value: `{primitive.font.leading.${slug}}`,
        $description: `Semantic line-height role for '${step.role}'.`,
        origin: 'DECISION_DERIVED',
        evidenceIds: ['EVID-TYP-002'],
        semanticRole: 'typography',
      },
      {
        id: buildTokenId('semantic', `semantic.typography.${slug}.tracking`),
        path: `semantic.typography.${slug}.tracking`,
        tier: 'semantic',
        category: 'semantic',
        $type: 'dimension',
        $value: `{${trackingRef}}`,
        $description: `Semantic letter-spacing role for '${step.role}'.`,
        origin: 'DECISION_DERIVED',
        evidenceIds: [],
        semanticRole: 'typography',
      },
    );

    compositeTypographyTokens.push({
      id: buildTokenId('semantic', `typography.role.${slug}`),
      path: `typography.role.${slug}`,
      tier: 'semantic',
      category: 'semantic',
      $type: 'typography',
      $value: {
        fontFamily: `{semantic.typography.${slug}.family}`,
        fontSize: `{semantic.typography.${slug}.size}`,
        fontWeight: `{semantic.typography.${slug}.weight}`,
        letterSpacing: `{semantic.typography.${slug}.tracking}`,
        lineHeight: `{semantic.typography.${slug}.leading}`,
      },
      $description: `Official DTCG 2025.10 composite typography token for '${step.role}'.`,
      origin: 'DECISION_DERIVED',
      evidenceIds: ['EVID-TYP-002'],
      semanticRole: 'typography',
    });

    if (step.fluid) {
      fluidScales.push({
        id: buildTokenId('responsive', `responsive.fluid.type-${slug}`),
        path: `responsive.fluid.type-${slug}`,
        min: `${step.fluid.minRem}rem`,
        preferred: step.fluid.preferred,
        max: `${step.fluid.maxRem}rem`,
        $description: `Fluid CSS clamp representation for '${step.role}' kept outside DTCG 2025.10 static dimension tokens.`,
      });
    }
  }

  for (const m of readingMeasures) {
    primitiveTokens.push({
      id: buildTokenId('primitive', `primitive.font.measure.${m.context}`),
      path: `primitive.font.measure.${m.context}`,
      tier: 'primitive',
      category: 'primitive',
      $type: 'dimension',
      $value: `${m.maxWidthRem}rem`,
      $description: `Portable max-width measure for '${m.context}'${m.cssMeasureHint ? ` (CSS hint: ${m.cssMeasureHint})` : ''}.`,
      origin: 'DECISION_DERIVED',
      evidenceIds: m.evidenceIds,
    });
  }

  componentTokens.push(
    {
      id: buildTokenId('component', 'component.button.label.size'),
      path: 'component.button.label.size',
      tier: 'component',
      category: 'component',
      $type: 'dimension',
      $value: '{semantic.typography.control.size}',
      $description: 'Button label font size mapped to semantic control role.',
      origin: 'DECISION_DERIVED',
      evidenceIds: [],
      componentMeta: { component: 'button', anatomy: 'label', state: 'default' },
    },
    {
      id: buildTokenId('component', 'component.button.label.weight'),
      path: 'component.button.label.weight',
      tier: 'component',
      category: 'component',
      $type: 'fontWeight',
      $value: '{semantic.typography.control.weight}',
      $description: 'Button label font weight.',
      origin: 'DECISION_DERIVED',
      evidenceIds: [],
      componentMeta: { component: 'button', anatomy: 'label', state: 'default' },
    },
    {
      id: buildTokenId('component', 'component.input.value.size'),
      path: 'component.input.value.size',
      tier: 'component',
      category: 'component',
      $type: 'dimension',
      $value: '{semantic.typography.body.size}',
      $description: 'Input value size mapped to body role to prevent mobile auto-zoom friction.',
      origin: 'DECISION_DERIVED',
      evidenceIds: [],
      componentMeta: { component: 'input', anatomy: 'label', state: 'default' },
    },
    {
      id: buildTokenId('component', 'component.table.numeric.family'),
      path: 'component.table.numeric.family',
      tier: 'component',
      category: 'component',
      $type: 'fontFamily',
      $value: '{semantic.typography.numeric.family}',
      $description: 'Numeric table column font family supporting tabular alignment.',
      origin: 'DECISION_DERIVED',
      evidenceIds: ['EVID-DOM-001'],
      componentMeta: { component: 'table', anatomy: 'value', state: 'default' },
    },
  );

  const tokenValidation = validateTokenSystem({
    primitive: primitiveTokens,
    semantic: [...semanticTokens, ...compositeTypographyTokens],
    component: componentTokens,
    themes: [],
    responsive: {
      breakpoints: [
        {
          name: 'content-split',
          minWidth: '40rem',
          rationale: 'Supports fluid type progression and reading measure adaptation.',
          contentDriven: true,
        },
      ],
      containers: [],
      fluidScales,
      densityModes: [
        {
          mode: 'default',
          touchTargetMin: '44px',
          description: 'Default readable control density.',
          overrides: {},
        },
      ],
      adaptations: [],
    },
    motion: {
      zeroMotionEnforced: false,
      durations: [],
      easings: [],
      transitions: [],
      reducedMotionProfile: {
        mode: 'zero-motion',
        durationCapMs: 0,
        allowedProperties: [],
        overrides: {},
        note: 'Typography system carries no motion animations.',
      },
      performancePolicy: {
        forbiddenAnimatedProperties: ['font-size'],
        preferCompositorOnly: true,
      },
    },
    contrastPairs: [],
  });

  const typographyValidation = validateTypographySystem({
    constraints,
    fontSelections: pairing.selections,
    fontCapabilities: pairing.capabilities,
    weightMappings,
    scaleSteps: scale.steps,
    readingMeasures,
    headingMappings: headingHierarchy.mappings,
    decisionBlockingReasons: eligibility.eligible ? [] : eligibility.blockingReasons,
    brownfieldConflicts: brownfield.conflicts,
    requireSingleFamily: constraints.requireSingleFamily,
  });

  const mergedIssues = [...typographyValidation.issues];
  for (const ti of tokenValidation.issues) {
    if (ti.severity === 'ERROR') {
      mergedIssues.push({
        code: 'TOKEN_VALIDATION_ERROR',
        severity: 'ERROR',
        target: ti.tokenPath ?? 'tokenIntegration',
        message: `${ti.code}: ${ti.message}`,
        remediation: ti.remediation,
      });
    }
  }
  const validation = {
    valid: mergedIssues.every((i) => i.severity !== 'ERROR'),
    errorCount: mergedIssues.filter((i) => i.severity === 'ERROR').length,
    warningCount: mergedIssues.filter((i) => i.severity === 'WARNING').length,
    infoCount: mergedIssues.filter((i) => i.severity === 'INFO').length,
    issues: mergedIssues,
  };

  const readinessStatus = !eligibility.eligible
    ? 'BLOCKED_PREVIEW_ONLY'
    : validation.valid
      ? 'IMPLEMENTATION_READY'
      : 'BLOCKED';

  const accessibilityFindings: TypographyAccessibilityFinding[] = [
    {
      id: 'TYPA-SC-1412',
      criterion: 'WCAG 2.2 SC 1.4.12 Text Spacing (Level AA)',
      classification: 'NORMATIVE_STANDARD',
      status: 'UNVERIFIED_RUNTIME',
      statement:
        'UI must tolerate user overrides (line-height >= 1.5x, paragraph spacing >= 2x, letter-spacing >= 0.12x, word-spacing >= 0.16x) without loss of content or functionality.',
      exceptionOrLimitation:
        'These thresholds are user-override resilience requirements, NOT universally mandatory author defaults. Generated spacing tokens do NOT prove runtime override tolerance. Scripts that do not use a property are exempt.',
    },
    {
      id: 'TYPA-SC-144',
      criterion: 'WCAG 2.2 SC 1.4.4 Resize Text (Level AA)',
      classification: 'NORMATIVE_STANDARD',
      status: 'UNVERIFIED_RUNTIME',
      statement:
        'All fontSize tokens emit rem units to preserve compatibility with browser text sizing and 200% zoom.',
      exceptionOrLimitation:
        'Using rem alone is NOT proof of SC 1.4.4 conformance; fixed-height containers or clipped overflow can still break 200% zoom at runtime.',
    },
    {
      id: 'TYPA-SC-1410',
      criterion: 'WCAG 2.2 SC 1.4.10 Reflow (Level AA)',
      classification: 'NORMATIVE_STANDARD',
      status: 'UNVERIFIED_RUNTIME',
      statement:
        'Reading measure rules emit max-width (never rigid width) to support wrapping down to 320 CSS px.',
      exceptionOrLimitation:
        'Using max-width alone is NOT proof of SC 1.4.10 conformance. 2D content (data tables, code blocks) is exempt via isolated horizontal scroll containers; runtime reflow must be verified in a browser.',
    },
    {
      id: 'TYPA-SC-131',
      criterion: 'WCAG 2.2 SC 1.3.1 Info & Relationships / SC 2.4.6 Headings & Labels',
      classification: 'NORMATIVE_STANDARD',
      status: validation.issues.some(
        (i) => i.code === 'DECORATIVE_HEADING_MISUSE',
      )
        ? 'FAIL'
        : 'PASS_STATIC',
      statement:
        'Heading outline separates semantic HTML tags (h1-h6) from visual scale and flags decorative heading misuse.',
      exceptionOrLimitation:
        'Single <h1> per page is an architectural convention for screen-reader clarity, NOT a universal normative WCAG requirement; multiple <h1> tags do not violate SC 1.3.1/2.4.6 when each describes its section. Runtime DOM outline still requires browser verification.',
    },
    {
      id: 'TYPA-MEASURE',
      criterion: 'Optical Reading Measure (Bringhurst, EVID-TYP-001)',
      classification: 'EVIDENCE_HEURISTIC',
      status: 'PASS_STATIC',
      statement: constraints.complexScriptPresent
        ? 'Applied script-aware rem widths instead of Latin 45-75ch character rules.'
        : 'Bounded Latin narrative measure near 45-75 characters using context-derived rem max-width tokens.',
      exceptionOrLimitation: 'Heuristic guidance, not a normative WCAG failure threshold.',
    },
    {
      id: 'TYPA-SC-143',
      criterion: 'WCAG 2.2 SC 1.4.3 Contrast Minimum (Level AA)',
      classification: 'NORMATIVE_STANDARD',
      status: 'UNVERIFIED_RUNTIME',
      statement:
        'Typography legibility depends on pairing size/weight with >= 4.5:1 normal text or >= 3:1 large text (>= 24px regular / >= 18.66px bold) contrast.',
      exceptionOrLimitation:
        'Concrete foreground/background color pairs are evaluated in DesignTokenArchitecture (Phase 09.1) and rendered browsers.',
    },
  ];

  // Consistent familyCount & estimatedRequestCount via shared helper (excludes zero-download OS fallbacks)
  const activeUniqueFamilies = getActiveTypographyFamilyIds(
    pairing.selections,
    bodySel?.catalogueId,
  );
  const estimatedRequestCount = [...activeUniqueFamilies].reduce((acc, id) => {
    const cap = pairing.capabilities.find((c) => c.catalogueId === id);
    if (!cap || cap.availabilityStatus === 'SYSTEM_LOCAL') return acc;
    if (cap.isVariable) return acc + 1;
    return acc + Math.min(cap.supportedWeights.length, 4);
  }, 0);

  const unresolvedRequirements = [...pairing.unresolvedRequirements];
  if (!spec) {
    unresolvedRequirements.push(
      'No ProductSpecification supplied; scripts, product category, and page heading trees were inferred conservatively.',
    );
  }
  if (!headingHierarchy.pageAware && headingHierarchy.unresolvedPagesNote) {
    unresolvedRequirements.push(headingHierarchy.unresolvedPagesNote);
  }

  const confidence =
    !spec ||
    pairing.selections.some((s) => s.verificationStatus === 'UNVERIFIED') ||
    !brownfield.decision.inventoryComplete
      ? 'LOW'
      : eligibility.eligible && validation.valid
        ? 'HIGH'
        : 'MEDIUM';

  const body: Omit<TypographySystem, 'typographyId' | 'typographyHash'> = {
    $schema: 'https://schemas.uiforge.dev/v1/typography-system.json',
    typographyVersion: '1.0.0',
    engineVersion,
    readinessStatus,
    provenance: {
      decisionId: decision.decisionId,
      decisionHash: decision.decisionHash,
      specificationRevision: decision.provenance.specificationRevision,
      specificationHash: decision.provenance.specificationHash,
      selectedDirectionIds: [...decision.selectedDirectionIds],
      productCategory: constraints.productCategory,
      scripts: constraints.scripts,
      direction: constraints.direction,
      offlineOnly: constraints.offlineOnly,
      externalFontsProhibited: constraints.externalFontsProhibited,
    },
    decisionGate: eligibility,
    pairingStrategy: {
      mode: pairing.pairingMode,
      familyCount: activeUniqueFamilies.size,
      rationale: pairing.pairingRationale,
      classification: 'CONTEXTUAL_CONVENTION',
    },
    fontSelections: pairing.selections,
    fontCapabilities: pairing.capabilities,
    weightMappings,
    typeScale: {
      strategy: scale.strategy,
      ratioName: scale.ratioName,
      ratioFactor: scale.ratioFactor,
      baseSizeRem: scale.baseSizeRem,
      unitPolicy: 'rem-for-browser-text-resize',
      steps: scale.steps,
    },
    lineHeightStrategy: {
      rationale:
        'Role-specific unitless multipliers scale inversely with font size and adapt to x-height, reading immersion, density, and script metrics.',
      wcagTextSpacingOverrideNote:
        'WCAG 2.2 SC 1.4.12 (1.5x line-height, 2x paragraph spacing, 0.12x letter-spacing, 0.16x word-spacing) governs tolerance of user overrides without clipping — not mandatory author defaults.',
      scriptAdjustmentApplied: constraints.complexScriptPresent
        ? `Added +0.15 leading headroom for complex/non-Latin script(s): ${constraints.scripts.join(', ')}.`
        : bodyCap?.xHeight === 'tall'
          ? 'Applied +0.05 body leading adjustment for tall x-height typeface.'
          : 'No complex-script leading adjustment required for Latin-only baseline.',
    },
    letterSpacingStrategy: {
      rationale:
        'Optical tracking stays restrained (slight negative on large display/headings, neutral on body/numeric/code, positive only on short uppercase labels). Zero tracking on complex scripts is an author-default shaping safeguard — never a restriction on user-controlled accessibility overrides.',
      complexScriptTrackingDisabled: constraints.complexScriptPresent,
      dtcgRepresentationNote:
        'Exact em tracking ratios are preserved in Contract 39 metadata; DTCG 2025.10 tokens export resolved rem values because DTCG 2025.10 dimension units allow only px or rem.',
    },
    readingMeasures,
    headingHierarchy,
    tokenIntegration: {
      primitiveTokens,
      semanticTokens,
      componentTokens,
      compositeTypographyTokens,
      fluidScales,
      tokenValidation,
    },
    rationale: dedupeStrings([
      pairing.pairingRationale,
      `Type scale uses '${scale.strategy}' strategy with ${scale.ratioName} (factor ${scale.ratioFactor}, base ${scale.baseSizeRem}rem).`,
      'Weight mapping snaps static families to verified weights to prevent browser faux-bold synthesis.',
    ]),
    alternatives: pairing.alternatives,
    evidenceIds: dedupeStrings([
      'EVID-TYP-001',
      'EVID-TYP-002',
      'EVID-DOM-001',
      'EVID-LAY-001',
      'EVID-SYS-004',
    ]),
    assumptions: dedupeStrings([
      ...pairing.assumptions,
      'Nominal pixel equivalents assume standard 16px browser root font size.',
      'No remote font downloads or CDN links are injected automatically.',
    ]),
    unresolvedRequirements: dedupeStrings(unresolvedRequirements),
    confidence,
    accessibilityFindings,
    performanceConsiderations: {
      fontDisplayStrategy: constraints.offlineOnly ? 'fallback' : 'swap',
      estimatedRequestCount,
      preloadRoles: bodyCap?.availabilityStatus === 'SYSTEM_LOCAL' ? [] : ['body', 'display'],
      subsetRecommendation: constraints.complexScriptPresent
        ? 'Subset heavy multilingual/CJK webfonts by unicode-range before self-hosting.'
        : 'Subset webfonts to required scripts (e.g. latin + latin-ext) as WOFF2.',
      clsMitigation:
        'Declare metric-matched system fallbacks (size-adjust / ascent-override during stylesheet compilation).',
      noSilentDownloadGuarantee: true,
    },
    brownfieldPreservation: brownfield.decision,
    validation,
    limitations: dedupeStrings([
      'Static typography system analysis does NOT verify live browser rendering, font-file integrity, optical kerning, or runtime WCAG 2.2 conformance (SC 1.4.4, SC 1.4.10, SC 1.4.12).',
      'typographyHash is SHA-256 tamper-evidence only, not cryptographic authentication or proof of user authorization.',
      'Non-system open-source fonts require explicit self-hosting or local package installation; UIForge never downloads font binaries silently.',
      'Fluid clamp() representations are stored under tokenIntegration.fluidScales because DTCG 2025.10 dimension tokens allow static px/rem objects only.',
      'DTCG 2025.10 validation runs locally against UIForge encoding of the Format & Color Module rules, not live remote JSON Schema fetching.',
    ]),
  };

  const hash = sha256(body);
  const full = {
    ...body,
    typographyId: `TYP-${hash.slice(0, 12).toUpperCase()}`,
    typographyHash: hash,
  };

  const parsed = TypographySystemSchema.safeParse(full);
  if (!parsed.success) {
    throw new UIForgeError({
      code: ErrorCode.ERR_VALIDATION_TOKEN_SYNTAX,
      category: ErrorCategory.VALIDATION,
      message: `Generated TypographySystem failed Contract 39 validation: ${parsed.error.issues[0]?.message ?? 'invalid schema'}`,
      fieldErrors: parsed.error.issues.map((i) => ({
        path: i.path.join('.') || 'typography',
        issue: i.message,
      })),
    });
  }

  return deepFreeze(parsed.data);
}

/**
 * Exports all typography tokens (primitives, semantics, component bindings, and
 * official DTCG 2025.10 composite `typography` tokens) into a DTCG 2025.10 JSON document.
 */
export function exportTypographyToDtcgDocument(system: TypographySystem): Record<string, unknown> {
  const root: Record<string, unknown> = {
    $schema: 'https://www.designtokens.org/schemas/2025.10/format.json',
    $description:
      'UIForge Phase 09.2 Intelligent Typography System exported in DTCG 2025.10 Format Module JSON (Community Group report, not a W3C Recommendation).',
    $extensions: {
      'dev.uiforge': {
        typographyId: system.typographyId,
        typographyHash: system.typographyHash,
        typographyVersion: system.typographyVersion,
        readinessStatus: system.readinessStatus,
        selectedDirectionIds: [...system.provenance.selectedDirectionIds],
        scripts: [...system.provenance.scripts],
        direction: system.provenance.direction,
        fluidScales: system.tokenIntegration.fluidScales,
        emTrackingRatios: Object.fromEntries(
          system.typeScale.steps.map((s) => [s.role, s.letterSpacingEm]),
        ),
        readingMeasures: system.readingMeasures,
        headingHierarchy: system.headingHierarchy,
      },
    },
  };

  const all: TokenDefinition[] = [
    ...system.tokenIntegration.primitiveTokens,
    ...system.tokenIntegration.semanticTokens,
    ...system.tokenIntegration.componentTokens,
    ...system.tokenIntegration.compositeTypographyTokens,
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
