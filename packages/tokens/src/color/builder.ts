import {
  ColorSystemSchema,
  ErrorCategory,
  ErrorCode,
  TypographySystemSchema,
  UIForgeError,
  type ColorBrownfieldDecision,
  type ColorSystem,
  type ContrastPairCheck,
  type CvdSimulationDiagnostic,
  type DesignDecisionRecord,
  type ProductSpecification,
  type ProjectAnalysisResult,
  type ThemeDefinition,
  type TokenDefinition,
  type TypographySystem,
} from '@uiforge/contracts';
import { assertDecisionEligible, evaluateDecisionEligibility } from '../decision-gate.js';
import { serializeValueToDtcg202510 } from '../dtcg.js';
import type { EvaluateDecisionEligibilityOptions, ExistingTokenEntry } from '../types.js';
import { buildTokenId, dedupeStrings, deepFreeze, sha256 } from '../utils.js';
import { validateTokenSystem } from '../validator.js';
import {
  buildBrandAndNeutral,
  buildThemeVariant,
  extractColorConstraints,
  isHueInExcludedBand,
  resolveSurfaceStrategyPublic,
  type ColorGenerationOverrides,
} from './palettes.js';
import { parseColorStrict, serializeOklchString, simulateCvdDeltaEOK } from './science.js';
import { evaluateColorContrastMatrixAndValidate } from './validator.js';

export interface BuildColorSystemOptions
  extends EvaluateDecisionEligibilityOptions, ColorGenerationOverrides {
  typographySystem?: TypographySystem;
  projectAnalysis?: ProjectAnalysisResult;
  existingTokens?: ReadonlyArray<ExistingTokenEntry>;
  allowArchitecturalPreview?: boolean;
  engineVersion?: string;
}

function verifyTypographyIntegrityInline(
  raw: TypographySystem,
  decision: DesignDecisionRecord,
): {
  valid: boolean;
  reason?: string;
} {
  const parsed = TypographySystemSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      valid: false,
      reason: `Supplied TypographySystem failed Contract 39 validation: ${parsed.error.issues[0]?.message ?? 'invalid structure'}`,
    };
  }
  const { typographyId, typographyHash, ...body } = parsed.data;
  const recomputed = sha256(body);
  if (recomputed !== typographyHash) {
    return {
      valid: false,
      reason: 'Supplied TypographySystem SHA-256 hash mismatch (tampered payload).',
    };
  }
  const expectedId = `TYP-${recomputed.slice(0, 12).toUpperCase()}`;
  if (expectedId !== typographyId) {
    return {
      valid: false,
      reason: `Supplied TypographySystem typographyId '${typographyId}' does not match hash prefix '${expectedId}'.`,
    };
  }
  if (parsed.data.readinessStatus !== 'IMPLEMENTATION_READY') {
    return {
      valid: false,
      reason: `Supplied TypographySystem readinessStatus is '${parsed.data.readinessStatus}', not 'IMPLEMENTATION_READY'.`,
    };
  }
  if (
    parsed.data.provenance.decisionId !== decision.decisionId ||
    parsed.data.provenance.decisionHash !== decision.decisionHash
  ) {
    return {
      valid: false,
      reason: `Supplied TypographySystem belongs to a different DesignDecisionRecord (${parsed.data.provenance.decisionId} != ${decision.decisionId}).`,
    };
  }
  if (
    parsed.data.provenance.specificationRevision !== decision.provenance.specificationRevision ||
    parsed.data.provenance.specificationHash !== decision.provenance.specificationHash
  ) {
    return {
      valid: false,
      reason: `Supplied TypographySystem is stale or belongs to a different ProductSpecification revision/hash (${parsed.data.provenance.specificationRevision} != ${decision.provenance.specificationRevision}).`,
    };
  }
  return { valid: true };
}

/**
 * Verifies Contract 40 schema validity and SHA-256 tamper-evidence of a ColorSystem.
 * Note: SHA-256 detects accidental/casual drift only — NOT cryptographic authentication.
 */
export function verifyColorSystemIntegrity(raw: unknown): {
  valid: boolean;
  reason?: string;
} {
  const parsed = ColorSystemSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      valid: false,
      reason: `Contract 40 schema validation failed: ${parsed.error.issues[0]?.message ?? 'invalid structure'}`,
    };
  }
  const { colorId, colorHash, ...body } = parsed.data;
  const recomputed = sha256(body);
  if (recomputed !== colorHash) {
    return {
      valid: false,
      reason: 'ColorSystem SHA-256 hash mismatch (payload modified after creation).',
    };
  }
  const expectedId = `CLR-${recomputed.slice(0, 12).toUpperCase()}`;
  if (expectedId !== colorId) {
    return {
      valid: false,
      reason: `ColorSystem colorId '${colorId}' does not match hash prefix '${expectedId}'.`,
    };
  }
  return { valid: true };
}

function buildBrownfieldDecision(params: {
  pa?: ProjectAnalysisResult;
  existingTokens?: ReadonlyArray<ExistingTokenEntry>;
  preservationRequired: boolean;
  allowRedesign?: boolean;
  excludedHueBands: ReadonlyArray<{ label: string; minDeg: number; maxDeg: number }>;
  brandOverrideCount: number;
}): { decision: ColorBrownfieldDecision; brandColors: string[]; conflicts: string[] } {
  const mappedTokens: ColorBrownfieldDecision['mappedTokens'] = [];
  const brandColors: string[] = [];
  const conflicts: string[] = [];
  const notes: string[] = [];
  const seenValues = new Map<string, string>();

  const colorEntries = (params.existingTokens ?? []).filter((t) => {
    if (t.typeHint === 'color') return true;
    return parseColorStrict(t.rawValue) !== null;
  });

  for (const tok of colorEntries) {
    const parsed = parseColorStrict(tok.rawValue);
    if (!parsed) continue;
    const isBrandLike =
      /brand|primary|accent/i.test(tok.name) ||
      Boolean(tok.targetTokenPath && /brand|primary|accent/i.test(tok.targetTokenPath));
    const normKey = tok.rawValue.trim().toLowerCase();
    const isRedundant = seenValues.has(normKey);
    if (!isRedundant) seenValues.set(normKey, tok.name);

    const excluded = isHueInExcludedBand(parsed.oklch.h, params.excludedHueBands);
    let disposition: ColorBrownfieldDecision['mappedTokens'][number]['disposition'] = 'PRESERVED';
    let note = `Existing color token from ${tok.sourceFile}.`;

    if (excluded && params.preservationRequired && !params.allowRedesign && isBrandLike) {
      disposition = 'CONFLICT_WITH_EXCLUSION';
      conflicts.push(
        `Preserved brownfield token '${tok.name}' (${tok.rawValue}) conflicts with excluded hue band '${excluded.label}'.`,
      );
      note = `Conflicts with excluded hue band '${excluded.label}'.`;
    } else if (isRedundant) {
      disposition = 'REDUNDANT';
      note = `Duplicate literal matching '${seenValues.get(normKey)}'; consolidate via semantic alias.`;
    } else if (tok.targetTokenPath) {
      disposition = 'MAPPED_ALIAS';
      note = `Mapped into UIForge semantic path '${tok.targetTokenPath}'.`;
    }

    if (
      isBrandLike &&
      disposition !== 'REDUNDANT' &&
      params.preservationRequired &&
      !params.allowRedesign
    ) {
      brandColors.push(tok.rawValue);
    }

    mappedTokens.push({
      existingName: tok.name,
      existingValue: tok.rawValue,
      sourceFile: tok.sourceFile,
      ...(tok.targetTokenPath ? { mappedRole: tok.targetTokenPath } : {}),
      disposition,
      note,
    });
  }

  // Phase 06 designTokens.samples only offers summary samples (never exhaustive!)
  const paSamples = params.pa?.analysis.signals.designTokens.samples ?? [];
  for (const sample of paSamples) {
    const parsed = parseColorStrict(sample);
    if (!parsed) continue;
    const normKey = sample.trim().toLowerCase();
    if (seenValues.has(normKey)) continue;
    seenValues.set(normKey, 'phase06-sample');
    mappedTokens.push({
      existingName: `phase06-sample:${normKey}`,
      existingValue: sample,
      sourceFile: 'phase06-analysis-summary',
      disposition:
        params.preservationRequired && !params.allowRedesign ? 'PRESERVED' : 'MAPPED_ALIAS',
      note: 'Sample color literal reported by Phase 06 summary scan (non-exhaustive inventory).',
    });
  }

  if (
    params.preservationRequired &&
    !params.allowRedesign &&
    params.brandOverrideCount > 0 &&
    brandColors.length > 0
  ) {
    notes.push(
      'Caller supplied explicit brandColors alongside brownfield preservation; caller overrides take priority for evaluation — confirm redesign authorization.',
    );
  }

  const brownfieldDetected = Boolean(params.pa) || mappedTokens.length > 0;
  const inventoryComplete = !params.pa || colorEntries.length > 0;
  if (params.pa && colorEntries.length === 0) {
    notes.push(
      'Phase 06 ProjectAnalysisResult stores summary counts and sample literals only — supply existingTokens[] for an exhaustive brownfield color inventory.',
    );
  }

  return {
    decision: {
      brownfieldDetected,
      preservationRequired: params.preservationRequired && !params.allowRedesign,
      inventoryComplete,
      mappedTokens,
      conflicts,
      notes,
    },
    brandColors: dedupeStrings(brandColors),
    conflicts,
  };
}

function resolveAllowedThemesToGenerate(
  requestedMode: 'LIGHT' | 'DARK' | 'DUAL' | 'SYSTEM' | 'UNRESOLVED',
  prohibited: ReadonlyArray<'LIGHT' | 'DARK'>,
  includeHighContrast: boolean,
): Array<{
  themeId: string;
  label: string;
  polarity: 'light' | 'dark';
  mode: 'light' | 'dark' | 'high-contrast';
  isBase: boolean;
}> {
  const proh = new Set(prohibited);
  const out: Array<{
    themeId: string;
    label: string;
    polarity: 'light' | 'dark';
    mode: 'light' | 'dark' | 'high-contrast';
    isBase: boolean;
  }> = [];

  const allowLight = !proh.has('LIGHT');
  const allowDark = !proh.has('DARK');

  if (requestedMode === 'UNRESOLVED') {
    // Do NOT silently upgrade unresolved intent into an unauthorized DUAL commitment!
    // Emit a single safe proposed default theme respecting any explicit polarity prohibition.
    if (allowLight) {
      out.push({
        themeId: 'light',
        label: 'Light (proposed default)',
        polarity: 'light',
        mode: 'light',
        isBase: true,
      });
    } else if (allowDark) {
      out.push({
        themeId: 'dark',
        label: 'Dark (proposed default)',
        polarity: 'dark',
        mode: 'dark',
        isBase: true,
      });
    }
  } else if (requestedMode === 'LIGHT') {
    if (allowLight) {
      out.push({
        themeId: 'light',
        label: 'Light',
        polarity: 'light',
        mode: 'light',
        isBase: true,
      });
    }
  } else if (requestedMode === 'DARK') {
    if (allowDark) {
      out.push({ themeId: 'dark', label: 'Dark', polarity: 'dark', mode: 'dark', isBase: true });
    }
  } else {
    // DUAL or SYSTEM: strictly omit any prohibited polarity (never activate indirectly!)
    if (allowLight) {
      out.push({
        themeId: 'light',
        label: 'Light',
        polarity: 'light',
        mode: 'light',
        isBase: true,
      });
    }
    if (allowDark) {
      out.push({
        themeId: 'dark',
        label: 'Dark',
        polarity: 'dark',
        mode: 'dark',
        isBase: !allowLight,
      });
    }
  }

  if (includeHighContrast && allowLight) {
    out.push({
      themeId: 'high-contrast-light',
      label: 'High Contrast Light',
      polarity: 'light',
      mode: 'high-contrast',
      isBase: false,
    });
  }

  // Fallback safe stub ONLY when both themes are prohibited so validation blocks cleanly with schema validity
  if (out.length === 0) {
    out.push({
      themeId: 'blocked-light',
      label: 'Blocked (Conflicting Theme Prohibitions)',
      polarity: 'light',
      mode: 'light',
      isBase: true,
    });
  }

  return out;
}

function buildCvdDiagnostics(themes: ColorSystem['themes']): CvdSimulationDiagnostic[] {
  const diagnostics: CvdSimulationDiagnostic[] = [];
  const base = themes[0];
  if (!base) return diagnostics;
  const err = base.semantics.find((s) => s.family === 'error')?.solidBg;
  const suc = base.semantics.find((s) => s.family === 'success')?.solidBg;
  const warn = base.semantics.find((s) => s.family === 'warning')?.solidBg;
  if (!err || !suc) return diagnostics;

  for (const def of ['protanopia', 'deuteranopia', 'tritanopia'] as const) {
    const res = simulateCvdDeltaEOK(err, suc, def);
    if (res) {
      diagnostics.push({
        deficiency: def,
        pairLabel: 'error.solidBg vs success.solidBg',
        deltaEOkOriginal: res.original,
        deltaEOkSimulated: res.simulated,
        distinguishableWarning: res.simulated < 0.08,
        note:
          res.simulated < 0.08
            ? 'Low simulated perceptual separation under CVD; pair status hues with distinct icons and text labels (SC 1.4.1).'
            : 'Moderate simulated separation; non-color cues (icons + labels) remain mandatory (SC 1.4.1).',
        isCertification: false,
      });
    }
    if (warn) {
      const rw = simulateCvdDeltaEOK(warn, suc, def);
      if (rw) {
        diagnostics.push({
          deficiency: def,
          pairLabel: 'warning.solidBg vs success.solidBg',
          deltaEOkOriginal: rw.original,
          deltaEOkSimulated: rw.simulated,
          distinguishableWarning: rw.simulated < 0.08,
          note: 'Diagnostic simulation only (not accessibility certification); maintain SC 1.4.1 non-color cues.',
          isCertification: false,
        });
      }
    }
  }
  return diagnostics;
}

function sanitizeHexPathSeg(hex: string): string {
  return `h${hex.toLowerCase().replace(/[^0-9a-f]/g, '')}`;
}

/**
 * Transforms an eligible Phase 08 DesignDecisionRecord (plus optional Phase 07
 * ProductSpecification, Phase 09.2 TypographySystem, Phase 06 ProjectAnalysisResult,
 * and caller overrides) into a deterministic, deeply frozen Contract 40 ColorSystem.
 */
export function buildColorSystem(
  rawDecision: DesignDecisionRecord,
  options: BuildColorSystemOptions = {},
): ColorSystem {
  const engineVersion = options.engineVersion ?? '0.1.0';
  const eligibility = evaluateDecisionEligibility(rawDecision, options);

  if (!options.allowArchitecturalPreview) {
    assertDecisionEligible(rawDecision, eligibility);
  } else if (!eligibility.integrityValid) {
    throw new UIForgeError({
      code: ErrorCode.ERR_SECURITY_TOKEN_TAMPERED,
      category: ErrorCategory.SECURITY,
      message: `Cannot build even a color preview from a tampered DesignDecisionRecord: ${eligibility.blockingReasons.join('; ')}`,
    });
  }

  let typographyIntegrityError: string | undefined;
  let validTypography: TypographySystem | undefined;
  if (options.typographySystem) {
    const check = verifyTypographyIntegrityInline(options.typographySystem, rawDecision);
    if (!check.valid) {
      typographyIntegrityError = check.reason ?? 'Invalid TypographySystem.';
    } else {
      validTypography = options.typographySystem;
    }
  }

  const decision = rawDecision;
  const spec: ProductSpecification | undefined = options.sourceSpecification;
  const constraints = extractColorConstraints({
    decision,
    spec,
    prohibitedThemeModes: eligibility.prohibitedThemeModes,
    overrides: options,
  });

  const brownfield = buildBrownfieldDecision({
    pa: options.projectAnalysis,
    existingTokens: options.existingTokens,
    preservationRequired: eligibility.brownfieldPreservationRequired,
    allowRedesign: options.allowRedesign,
    excludedHueBands: constraints.excludedHueBands,
    brandOverrideCount: options.brandColors?.length ?? 0,
  });

  // Reuse buildBrandAndNeutral from palettes module cleanly via helper call
  const wideGamutMode = options.wideGamutMode ?? 'oklch-with-srgb-fallback';
  const surfaceStrategy = resolveSurfaceStrategyPublic(constraints.primaryDirection);

  // Build brand + neutral using palettes.ts internal via buildBrandPaletteAndNeutral export
  const paletteRes = buildBrandAndNeutral({
    constraints,
    overrides: options,
    brownfieldBrandColors: brownfield.brandColors,
    preservationRequired: eligibility.brownfieldPreservationRequired && !options.allowRedesign,
  });

  const themeSpecs = resolveAllowedThemesToGenerate(
    constraints.requestedMode,
    constraints.prohibitedThemeModes,
    Boolean(options.includeHighContrastVariant),
  );

  const themes = themeSpecs.map(
    (ts) =>
      buildThemeVariant({
        themeId: ts.themeId,
        label: ts.label,
        polarity: ts.polarity,
        mode: ts.mode,
        isBase: ts.isBase,
        neutralPalette: paletteRes.neutralPalette,
        brandPalette: paletteRes.brandPalette,
        surfaceStrategy,
        constraints,
        overrides: options,
        typographySystem: validTypography,
      }).theme,
  );

  const validated = evaluateColorContrastMatrixAndValidate({
    constraints,
    brandPalette: paletteRes.brandPalette,
    neutralRamp: paletteRes.neutralPalette.ramp,
    themes,
    typographySystem: validTypography,
    decisionBlockingReasons: eligibility.eligible ? [] : eligibility.blockingReasons,
    exclusionConflicts: paletteRes.exclusionConflicts,
    brandContrastConflicts: paletteRes.brandContrastConflicts,
    brownfieldConflicts: brownfield.conflicts,
    typographyIntegrityError,
  });

  // Build Phase 09.1-compatible primitive / semantic / component / themeOverride tokens
  // Deduplicate exact hex literals cleanly so zero duplicate primitive constants are emitted
  const primitiveTokens: TokenDefinition[] = [];
  const semanticTokens: TokenDefinition[] = [];
  const componentTokens: TokenDefinition[] = [];
  const themeOverrides: ThemeDefinition[] = [];
  const contrastChecks: ContrastPairCheck[] = [];

  const primPathByHex = new Map<string, string>();
  const ensurePrimitiveForHex = (
    hex: string,
    suggestedPath: string,
    description: string,
    origin: TokenDefinition['origin'] = 'DECISION_DERIVED',
    evidenceIds: string[] = ['EVID-COL-001'],
  ): string => {
    const key = hex.toLowerCase();
    const existing = primPathByHex.get(key);
    if (existing) return existing;
    const parsed = parseColorStrict(hex);
    const val =
      wideGamutMode === 'srgb-only' || !parsed
        ? key
        : serializeOklchString(parsed.oklch, parsed.alpha);
    primPathByHex.set(key, suggestedPath);
    primitiveTokens.push({
      id: buildTokenId('primitive', suggestedPath),
      path: suggestedPath,
      tier: 'primitive',
      category: 'primitive',
      $type: 'color',
      $value: val,
      $description: `${description} (sRGB fallback: ${key}).`,
      origin,
      evidenceIds,
    });
    return suggestedPath;
  };

  // Seed neutral & brand ramps into primitive pool first for stable readable paths
  for (const s of paletteRes.neutralPalette.ramp.stops) {
    ensurePrimitiveForHex(
      s.hex,
      `primitive.color.neutral.s${s.step}`,
      `Neutral tonal ramp stop ${s.step}`,
      'DECISION_DERIVED',
      ['EVID-COL-001'],
    );
  }
  for (const bp of paletteRes.brandPalette) {
    const slug = bp.role.toLowerCase().replace(/[^a-z0-9-]+/g, '-');
    for (const s of bp.ramp.stops) {
      ensurePrimitiveForHex(
        s.hex,
        `primitive.color.brand.${slug}.s${s.step}`,
        `Brand '${bp.role}' ramp stop ${s.step}`,
        bp.origin === 'BROWNFIELD_PRESERVED' ? 'BROWNFIELD_PRESERVED' : 'DECISION_DERIVED',
        ['EVID-COL-001'],
      );
    }
  }

  const baseTheme = themes.find((t) => t.isBase) ?? themes[0]!;
  const baseSemanticHexByPath = new Map<string, string>();
  const recordSemanticFromBase = (
    path: string,
    hex: string,
    role: NonNullable<TokenDefinition['semanticRole']>,
    description: string,
    evidenceIds: string[] = [],
  ) => {
    const primPath = ensurePrimitiveForHex(
      hex,
      `primitive.color.palette.${sanitizeHexPathSeg(hex)}`,
      description,
      'DECISION_DERIVED',
      evidenceIds.length ? evidenceIds : ['EVID-COL-001'],
    );
    baseSemanticHexByPath.set(path, hex.toLowerCase());
    semanticTokens.push({
      id: buildTokenId('semantic', path),
      path,
      tier: 'semantic',
      category: 'semantic',
      $type: 'color',
      $value: `{${primPath}}`,
      $description: description,
      origin: 'DECISION_DERIVED',
      evidenceIds,
      semanticRole: role,
    });
  };

  for (const s of baseTheme.surfaces) {
    if (s.isTranslucent) continue;
    const rolePath = s.role === 'canvas' ? 'semantic.surface.canvas' : `semantic.${s.role}`;
    recordSemanticFromBase(rolePath, s.color.hex, 'surface', s.note);
  }
  for (const fg of baseTheme.foregrounds) {
    recordSemanticFromBase(`semantic.${fg.role}`, fg.color.hex, 'foreground', fg.note, [
      'EVID-A11Y-001',
    ]);
  }
  for (const br of baseTheme.borders) {
    recordSemanticFromBase(
      `semantic.${br.role}`,
      br.color.hex,
      'border',
      br.note,
      br.wcagApplicable ? ['EVID-A11Y-002'] : [],
    );
  }
  const baseFocus = baseTheme.focusIndicators[0]!;
  recordSemanticFromBase(
    'semantic.focus.ring',
    baseFocus.primaryColor.hex,
    'focus',
    baseFocus.note,
    ['EVID-A11Y-004'],
  );
  if (baseFocus.outerHaloColor) {
    recordSemanticFromBase(
      'semantic.focus.halo',
      baseFocus.outerHaloColor.hex,
      'focus',
      'High-contrast outer focus halo ring for dual-color visibility across dark/saturated surfaces.',
      ['EVID-A11Y-004'],
    );
  }
  for (const sem of baseTheme.semantics) {
    const slug = sem.family;
    recordSemanticFromBase(
      `semantic.action.${slug}.solid`,
      sem.solidBg,
      sem.family === 'primary-action' ? 'action' : 'status',
      `${sem.family} solid fill.`,
    );
    recordSemanticFromBase(
      `semantic.action.${slug}.subtle`,
      sem.subtleBg,
      'surface',
      `${sem.family} subtle background.`,
    );
    recordSemanticFromBase(
      `semantic.action.${slug}.fg`,
      sem.textFg,
      'foreground',
      `${sem.family} text/icon foreground.`,
      ['EVID-A11Y-001'],
    );
    recordSemanticFromBase(
      `semantic.action.${slug}.on-solid`,
      sem.onSolidFg,
      'foreground',
      `${sem.family} foreground on solid fill.`,
      ['EVID-A11Y-001'],
    );
    recordSemanticFromBase(
      `semantic.action.${slug}.border`,
      sem.border,
      'border',
      `${sem.family} boundary color.`,
      ['EVID-A11Y-002'],
    );
    recordSemanticFromBase(
      `semantic.action.${slug}.hover`,
      sem.hoverBg,
      'interactive',
      `${sem.family} hover fill.`,
    );
    recordSemanticFromBase(
      `semantic.action.${slug}.active`,
      sem.activeBg,
      'interactive',
      `${sem.family} pressed/active fill.`,
    );
  }

  // Per-theme overrides (referencing primitives — zero raw literal hacks)
  for (const theme of themes) {
    const overridesMap: Record<string, string> = {};
    const maybeOverride = (semPath: string, hex: string, desc: string) => {
      const baseHex = baseSemanticHexByPath.get(semPath);
      if (!theme.isBase || baseHex !== hex.toLowerCase()) {
        const primPath = ensurePrimitiveForHex(
          hex,
          `primitive.color.palette.${sanitizeHexPathSeg(hex)}`,
          desc,
        );
        if (baseHex !== hex.toLowerCase()) {
          overridesMap[semPath] = `{${primPath}}`;
        }
      }
    };
    if (!theme.isBase) {
      for (const s of theme.surfaces) {
        if (s.isTranslucent) continue;
        const rolePath = s.role === 'canvas' ? 'semantic.surface.canvas' : `semantic.${s.role}`;
        maybeOverride(rolePath, s.color.hex, s.note);
      }
      for (const fg of theme.foregrounds) {
        maybeOverride(`semantic.${fg.role}`, fg.color.hex, fg.note);
      }
      for (const br of theme.borders) {
        maybeOverride(`semantic.${br.role}`, br.color.hex, br.note);
      }
      const fi = theme.focusIndicators[0]!;
      maybeOverride('semantic.focus.ring', fi.primaryColor.hex, fi.note);
      if (fi.outerHaloColor && baseSemanticHexByPath.has('semantic.focus.halo')) {
        maybeOverride('semantic.focus.halo', fi.outerHaloColor.hex, 'Dual-color focus outer halo.');
      }
      for (const sem of theme.semantics) {
        const slug = sem.family;
        maybeOverride(`semantic.action.${slug}.solid`, sem.solidBg, `${sem.family} solid fill.`);
        maybeOverride(
          `semantic.action.${slug}.subtle`,
          sem.subtleBg,
          `${sem.family} subtle background.`,
        );
        maybeOverride(`semantic.action.${slug}.fg`, sem.textFg, `${sem.family} text foreground.`);
        maybeOverride(
          `semantic.action.${slug}.on-solid`,
          sem.onSolidFg,
          `${sem.family} on-solid foreground.`,
        );
        maybeOverride(`semantic.action.${slug}.border`, sem.border, `${sem.family} border.`);
        maybeOverride(`semantic.action.${slug}.hover`, sem.hoverBg, `${sem.family} hover fill.`);
        maybeOverride(`semantic.action.${slug}.active`, sem.activeBg, `${sem.family} active fill.`);
      }
    }
    themeOverrides.push({
      themeId: theme.themeId,
      label: theme.label,
      mode: theme.mode,
      polarity: theme.polarity,
      isBase: theme.isBase,
      description: theme.designStrategy,
      overrides: overridesMap,
    });
  }

  // Concise, non-exploding component color bindings (alias semantic tokens only!)
  const cmpDefs: Array<[string, string, string, NonNullable<TokenDefinition['componentMeta']>]> = [
    [
      'component.button.primary.bg',
      '{semantic.action.primary-action.solid}',
      'Primary button background.',
      { component: 'button', variant: 'primary', anatomy: 'background', state: 'default' },
    ],
    [
      'component.button.primary.fg',
      '{semantic.action.primary-action.on-solid}',
      'Primary button label ink.',
      { component: 'button', variant: 'primary', anatomy: 'label', state: 'default' },
    ],
    [
      'component.button.primary.bg-hover',
      '{semantic.action.primary-action.hover}',
      'Primary button hover fill.',
      { component: 'button', variant: 'primary', anatomy: 'background', state: 'hover' },
    ],
    [
      'component.button.primary.bg-active',
      '{semantic.action.primary-action.active}',
      'Primary button active fill.',
      { component: 'button', variant: 'primary', anatomy: 'background', state: 'active' },
    ],
    [
      'component.input.bg',
      '{semantic.surface.inset}',
      'Form input background.',
      { component: 'input', anatomy: 'background', state: 'default' },
    ],
    [
      'component.input.border',
      '{semantic.border.default}',
      'Form input interactive boundary (SC 1.4.11).',
      { component: 'input', anatomy: 'border', state: 'default' },
    ],
    [
      'component.input.placeholder',
      '{semantic.foreground.placeholder}',
      'Form input placeholder ink.',
      { component: 'input', anatomy: 'label', state: 'default' },
    ],
    [
      'component.link.fg',
      '{semantic.action.link.fg}',
      'Inline link foreground (pair with underline).',
      { component: 'link', anatomy: 'label', state: 'default' },
    ],
    [
      'component.card.bg',
      '{semantic.surface.primary}',
      'Card container surface.',
      { component: 'card', anatomy: 'background', state: 'default' },
    ],
    [
      'component.card.border',
      '{semantic.border.subtle}',
      'Decorative card hairline border.',
      { component: 'card', anatomy: 'border', state: 'default' },
    ],
  ];
  for (const [path, value, desc, meta] of cmpDefs) {
    componentTokens.push({
      id: buildTokenId('component', path),
      path,
      tier: 'component',
      category: 'component',
      $type: 'color',
      $value: value,
      $description: desc,
      origin: 'DECISION_DERIVED',
      evidenceIds: [],
      componentMeta: meta,
    });
  }

  contrastChecks.push(
    {
      pairId: 'CTR-PRIMARY-CANVAS',
      foregroundRef: '{semantic.foreground.primary}',
      backgroundRef: '{semantic.surface.canvas}',
      minimumRatio: constraints.contrastTarget === 'AAA' ? 7 : 4.5,
      wcagCriterion: 'SC 1.4.3',
      purpose: 'Primary reading text on canvas.',
    },
    {
      pairId: 'CTR-BTN-PRIMARY',
      foregroundRef: '{semantic.action.primary-action.on-solid}',
      backgroundRef: '{semantic.action.primary-action.solid}',
      minimumRatio: constraints.contrastTarget === 'AAA' ? 7 : 4.5,
      wcagCriterion: 'SC 1.4.3',
      purpose: 'Primary button label on solid brand fill.',
    },
    {
      pairId: 'CTR-INPUT-BORDER',
      foregroundRef: '{semantic.border.default}',
      backgroundRef: '{semantic.surface.primary}',
      minimumRatio: 3,
      wcagCriterion: 'SC 1.4.11',
      purpose: 'Interactive control boundary.',
    },
    {
      pairId: 'CTR-FOCUS-RING',
      foregroundRef: '{semantic.focus.ring}',
      backgroundRef: '{semantic.surface.canvas}',
      minimumRatio: 3,
      wcagCriterion: 'SC 2.4.13',
      purpose: 'Keyboard focus indicator ring contrast target.',
    },
  );

  // Use sRGB-only hex fallback values for Phase 09.1 validateTokenSystem when needed
  const tokenValidation = validateTokenSystem(
    {
      primitive: primitiveTokens,
      semantic: semanticTokens,
      component: componentTokens,
      themes: themeOverrides,
      responsive: {
        breakpoints: [
          {
            name: 'content-split',
            minWidth: '40rem',
            rationale: 'Standard container progression alongside color theme tokens.',
            contentDriven: true,
          },
        ],
        containers: [],
        fluidScales: [],
        densityModes: [
          { mode: 'default', touchTargetMin: '44px', description: 'Default mode.', overrides: {} },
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
          note: 'Color system carries no motion animations.',
        },
        performancePolicy: {
          forbiddenAnimatedProperties: ['width', 'height'],
          preferCompositorOnly: true,
        },
      },
      contrastPairs: contrastChecks,
    },
    { prohibitedThemeModes: constraints.prohibitedThemeModes },
  );

  const mergedIssues = [...validated.validation.issues];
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
  const finalValidation = {
    valid: mergedIssues.every((i) => i.severity !== 'ERROR'),
    errorCount: mergedIssues.filter((i) => i.severity === 'ERROR').length,
    warningCount: mergedIssues.filter((i) => i.severity === 'WARNING').length,
    infoCount: mergedIssues.filter((i) => i.severity === 'INFO').length,
    issues: mergedIssues,
  };

  const readinessStatus = !eligibility.eligible
    ? 'BLOCKED_PREVIEW_ONLY'
    : finalValidation.valid
      ? 'IMPLEMENTATION_READY'
      : 'BLOCKED';

  const hasUnverifiedCustom = validated.contrastMatrix.some(
    (m) => m.status === 'UNVERIFIED' && m.compositingContext === 'unknown-translucent',
  );
  const unresolvedRequirements = [
    ...(paletteRes.brandPalette.some((b) => b.approvalStatus === 'GENERATED_PROPOSAL')
      ? [
          'Generated brand palette proposal awaits explicit user/brand approval before final shipping.',
        ]
      : []),
    ...(hasUnverifiedCustom
      ? [
          'One or more translucent surfaces lack a known compositing background and remain UNVERIFIED.',
        ]
      : []),
    ...(constraints.requestedMode === 'UNRESOLVED'
      ? [
          'Theme mode is UNRESOLVED; emitted a single proposed default theme pending explicit user choice (never silently promoted to DUAL).',
        ]
      : []),
    ...(!spec
      ? ['No ProductSpecification supplied; theme policy and hue keywords inferred conservatively.']
      : []),
    ...(!validTypography
      ? [
          'No valid Phase 09.2 TypographySystem supplied; heading contrast defaulted conservatively to normal-text thresholds.',
        ]
      : []),
  ];

  const confidence =
    hasUnverifiedCustom ||
    !spec ||
    !brownfield.decision.inventoryComplete ||
    Boolean(typographyIntegrityError)
      ? 'LOW'
      : eligibility.eligible && finalValidation.valid
        ? validTypography && constraints.requestedMode !== 'UNRESOLVED'
          ? 'HIGH'
          : 'MEDIUM'
        : 'LOW';

  const cvdDiagnostics = buildCvdDiagnostics(themes);

  const body: Omit<ColorSystem, 'colorId' | 'colorHash'> = {
    $schema: 'https://schemas.uiforge.dev/v1/color-system.json',
    colorVersion: '1.0.0',
    engineVersion,
    readinessStatus,
    provenance: {
      decisionId: decision.decisionId,
      decisionHash: decision.decisionHash,
      specificationRevision: decision.provenance.specificationRevision,
      specificationHash: decision.provenance.specificationHash,
      selectedDirectionIds: [...decision.selectedDirectionIds],
      productCategory: constraints.productCategory,
      ...(validTypography
        ? {
            typographyId: validTypography.typographyId,
            typographyHash: validTypography.typographyHash,
          }
        : {}),
      preservedExclusions: [...decision.constraintsAndAssumptions.preservedExclusions],
    },
    decisionGate: eligibility,
    colorScience: {
      workingSpace: 'oklch',
      perceptualDiffMetric: 'deltaEOK',
      baselineGamut: 'srgb',
      wideGamutMode,
      gamutMappingAlgorithm: 'css-color-4-binary-search-minde-jnd-0.02',
      srgbLinearizationThreshold: 0.04045,
      compositingSpace: 'srgb-source-over',
      roundingPolicy: 'exact-unrounded-comparison-floor-display-2dp',
      metricLimitationNote:
        'OKLCH equal numerical lightness steps improve over HSL but do not guarantee exact human perceptual uniformity across all viewing conditions; deltaEOK is NOT a measure of beauty or design quality.',
    },
    brandPalette: paletteRes.brandPalette,
    neutralPalette: paletteRes.neutralPalette,
    semanticPalette: baseTheme.semantics,
    themePolicy: {
      requestedMode: constraints.requestedMode,
      modeResolution: constraints.requestedMode === 'UNRESOLVED' ? 'PROPOSED_DEFAULT' : 'EXPLICIT',
      generatedThemeIds: themes.map((t) => t.themeId),
      prohibitedThemeModes: constraints.prohibitedThemeModes,
      systemPreferenceSupported:
        constraints.requestedMode === 'SYSTEM' &&
        !constraints.prohibitedThemeModes.includes('LIGHT') &&
        !constraints.prohibitedThemeModes.includes('DARK'),
      parityVerified: validated.parityVerified,
    },
    surfaceStrategy,
    themes,
    contrastMatrix: validated.contrastMatrix,
    cvdDiagnostics,
    ...(constraints.categoricalRequired
      ? {
          categoricalNote:
            'Categorical data-visualization colors are required by specification; ensure every chart series pairs color with distinct shapes, dash patterns, or direct labels (SC 1.4.1). Dedicated visualization engine remains deferred.',
        }
      : {}),
    tokenIntegration: {
      primitiveTokens,
      semanticTokens,
      componentTokens,
      themeOverrides,
      contrastChecks,
      tokenValidation,
    },
    rationale: dedupeStrings([
      paletteRes.seed.rationale,
      paletteRes.neutralPalette.surfaceRationale,
      surfaceStrategy.rationale,
      'Dark themes use progressive elevated surface lightening (no pure #000000 inversion) and ~20% chroma reduction.',
      'All contrast decisions use unrounded ratios against quantized 6-digit sRGB fallback hex values.',
    ]),
    alternatives: [
      {
        label: 'Strict monochrome neutral system',
        paletteSummary: 'Near-achromatic neutral ramp + single high-contrast ink accent.',
        tradeOff: 'Maximum restraint and glare reduction, less distinct brand expression.',
        whyNotSelected: options.monochrome
          ? 'Selected as primary strategy.'
          : 'Contextual brand/direction cues support purposeful chromatic accenting.',
      },
      {
        label: 'Legacy sRGB/HSL palette interpolation',
        paletteSummary: 'Uniform HSL lightness ramp across hues.',
        tradeOff:
          'Familiar authoring syntax, but breaks perceived brightness across blues and yellows.',
        whyNotSelected: 'Rejected in favor of OKLCH perceptual ramp generation (EVID-COL-001).',
      },
    ],
    evidenceIds: dedupeStrings([
      'EVID-COL-001',
      'EVID-A11Y-001',
      'EVID-A11Y-002',
      'EVID-A11Y-004',
      'EVID-SYS-002',
      'EVID-SYS-004',
    ]),
    assumptions: dedupeStrings([
      ...paletteRes.assumptions,
      'sRGB IEC 61966-2-1 transfer threshold (0.04045) used for linear luminance.',
      'Alpha compositing assumes standard CSS sRGB source-over over known opaque backdrops.',
    ]),
    unresolvedRequirements: dedupeStrings(unresolvedRequirements),
    confidence,
    brownfieldPreservation: brownfield.decision,
    validation: finalValidation,
    limitations: dedupeStrings([
      'Static color token validation does NOT prove live browser anti-aliasing, subpixel rendering, image overlays, or SC 2.4.11 Focus Not Obscured.',
      'colorHash is SHA-256 tamper-evidence only, not cryptographic authentication or proof of brand/user approval.',
      'CVD simulation matrices are approximate supporting diagnostics only — never accessibility certification.',
      'Wide-gamut Display P3 values remain optional metadata; sRGB 6-digit hex serves as the guaranteed compatibility baseline.',
      'DTCG 2025.10 export targets the Design Tokens Community Group specification/report (not a W3C Recommendation); local validator does not fetch remote schemas.',
    ]),
  };

  const hash = sha256(body);
  const full = {
    ...body,
    colorId: `CLR-${hash.slice(0, 12).toUpperCase()}`,
    colorHash: hash,
  };

  const parsed = ColorSystemSchema.safeParse(full);
  if (!parsed.success) {
    throw new UIForgeError({
      code: ErrorCode.ERR_VALIDATION_TOKEN_SYNTAX,
      category: ErrorCategory.VALIDATION,
      message: `Generated ColorSystem failed Contract 40 validation: ${parsed.error.issues[0]?.message ?? 'invalid schema'}`,
      fieldErrors: parsed.error.issues.map((i) => ({
        path: i.path.join('.') || 'color',
        issue: i.message,
      })),
    });
  }

  return deepFreeze(parsed.data);
}

/**
 * Exports base color tokens (primitive, semantic, component) into an official
 * DTCG 2025.10 Format & Color Module JSON document (structured `{ colorSpace, components, hex }`).
 */
export function exportColorToDtcgDocument(system: ColorSystem): Record<string, unknown> {
  const root: Record<string, unknown> = {
    $schema: 'https://www.designtokens.org/schemas/2025.10/format.json',
    $description:
      'UIForge Phase 09.3 Intelligent Color System exported in DTCG 2025.10 Format & Color Module JSON (Community Group report, not a W3C Recommendation).',
    $extensions: {
      'dev.uiforge': {
        colorId: system.colorId,
        colorHash: system.colorHash,
        colorVersion: system.colorVersion,
        readinessStatus: system.readinessStatus,
        workingSpace: system.colorScience.workingSpace,
        wideGamutMode: system.colorScience.wideGamutMode,
        themeIds: system.themePolicy.generatedThemeIds,
        prohibitedThemeModes: system.themePolicy.prohibitedThemeModes,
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

/**
 * Exports one standalone DTCG 2025.10 Color Module document per generated theme
 * so theme overrides stay standard-compliant without inventing non-standard `$theme` keys.
 */
export function exportColorThemeDtcgDocuments(
  system: ColorSystem,
): Record<string, Record<string, unknown>> {
  const docs: Record<string, Record<string, unknown>> = {};
  const primByPath = new Map(system.tokenIntegration.primitiveTokens.map((t) => [t.path, t]));

  for (const themeDef of system.tokenIntegration.themeOverrides) {
    const doc: Record<string, unknown> = {
      $schema: 'https://www.designtokens.org/schemas/2025.10/format.json',
      $description: `Theme '${themeDef.themeId}' (${themeDef.polarity} / ${themeDef.mode}) override document for ColorSystem ${system.colorId}.`,
      $extensions: {
        'dev.uiforge': {
          colorId: system.colorId,
          themeId: themeDef.themeId,
          polarity: themeDef.polarity,
          mode: themeDef.mode,
          isBase: themeDef.isBase,
        },
      },
    };

    const entries = themeDef.isBase
      ? system.tokenIntegration.semanticTokens.map((t) => [t.path, t.$value] as const)
      : Object.entries(themeDef.overrides);

    for (const [semPath, refValue] of entries) {
      if (typeof refValue !== 'string') continue;
      const targetPath = refValue.replace(/^\{|\}$/g, '');
      const prim = primByPath.get(targetPath);
      const resolvedValue = prim?.$value ?? refValue;
      const parts = semPath.split('.');
      let cursor = doc;
      for (let i = 0; i < parts.length - 1; i++) {
        const seg = parts[i]!;
        if (!(seg in cursor)) cursor[seg] = {};
        cursor = cursor[seg] as Record<string, unknown>;
      }
      const leafKey = parts[parts.length - 1]!;
      cursor[leafKey] = {
        $type: 'color',
        $value: serializeValueToDtcg202510('color', resolvedValue, semPath),
        $description: `Resolved '${themeDef.themeId}' theme value (source alias: ${refValue}).`,
      };
    }

    docs[themeDef.themeId] = doc;
  }

  return docs;
}
