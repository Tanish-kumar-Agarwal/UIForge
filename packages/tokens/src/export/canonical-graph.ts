import {
  ErrorCategory,
  ErrorCode,
  UIForgeError,
  type ColorSystem,
  type DecisionEligibilityResult,
  type DesignDecisionRecord,
  type DesignTokenArchitecture,
  type DtcgTokenType,
  type LayoutSystem,
  type MotionSystem,
  type ProductSpecification,
  type ProjectAnalysisResult,
  type ThemeDefinition,
  type TokenDefinition,
  type TokenValue,
  type TypographySystem,
} from '@uiforge/contracts';
import { assertDecisionEligible, evaluateDecisionEligibility } from '../decision-gate.js';
import {
  mergeAndVerifyDesignSystemTokens,
  verifyMotionSystemIntegrity,
  verifyUpstreamColor,
  verifyUpstreamLayout,
  verifyUpstreamTypography,
} from '../shared/upstream-verify.js';
import type { EvaluateDecisionEligibilityOptions } from '../types.js';
import { checkSafeTokenString, dedupeStrings, extractAliasTarget, sha256 } from '../utils.js';

export interface CanonicalTokenEntry {
  token: TokenDefinition;
  varName: string;
  resolvedValue: TokenValue;
  isAlias: boolean;
  rawAliasTarget?: string;
}

export interface CanonicalThemeEntry {
  theme: ThemeDefinition;
  overridesResolved: Record<string, TokenValue>;
  isAuthorized: boolean;
}

export interface CanonicalDesignSystemGraph {
  canonicalGraphHash: string;
  decision: DesignDecisionRecord;
  eligibility: DecisionEligibilityResult;
  readinessStatus: 'IMPLEMENTATION_READY' | 'BLOCKED' | 'BLOCKED_PREVIEW_ONLY';
  baseArchitecture?: DesignTokenArchitecture;
  typographySystem?: TypographySystem;
  colorSystem?: ColorSystem;
  layoutSystem?: LayoutSystem;
  motionSystem?: MotionSystem;
  entries: CanonicalTokenEntry[];
  entryByPath: Map<string, CanonicalTokenEntry>;
  entryByVarName: Map<string, CanonicalTokenEntry>;
  themes: CanonicalThemeEntry[];
  authorizedThemeIds: string[];
  prohibitedThemeModes: Array<'LIGHT' | 'DARK'>;
  requestedThemeMode: 'LIGHT' | 'DARK' | 'DUAL' | 'SYSTEM' | 'UNRESOLVED';
  modeResolution: 'EXPLICIT' | 'PROPOSED_DEFAULT';
  systemPreferenceSupported: boolean;
  themeParityVerified: boolean;
  zeroMotionEnforced: boolean;
  supersededSeedPaths: string[];
  warnings: string[];
  upstreamErrors: string[];
}

export interface AssembleCanonicalGraphOptions extends EvaluateDecisionEligibilityOptions {
  baseArchitecture?: DesignTokenArchitecture;
  typographySystem?: TypographySystem;
  colorSystem?: ColorSystem;
  layoutSystem?: LayoutSystem;
  motionSystem?: MotionSystem;
  projectAnalysis?: ProjectAnalysisResult;
  allowArchitecturalPreview?: boolean;
  engineVersion?: string;
}

const MAX_ALIAS_DEPTH = 16;

export function toCssVarName(tokenPath: string): string {
  const cleaned = tokenPath
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9.-]+/g, '-')
    .replace(/\./g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (!cleaned || !/^[a-z][a-z0-9-]*$/.test(cleaned)) {
    throw new UIForgeError({
      code: ErrorCode.ERR_VALIDATION_TOKEN_SYNTAX,
      category: ErrorCategory.VALIDATION,
      message: `Cannot derive safe CSS custom property name from token path '${tokenPath}'.`,
    });
  }
  return `--${cleaned}`;
}

export function assertSafeCssTokenValue(raw: string, context: string): string {
  const err = checkSafeTokenString(raw, { allowAlias: true });
  if (err) {
    throw new UIForgeError({
      code: ErrorCode.ERR_SECURITY_TOKEN_TAMPERED,
      category: ErrorCategory.SECURITY,
      message: `Unsafe CSS value blocked at '${context}': ${err}`,
    });
  }
  return raw;
}

const WINDOWS_RESERVED_BASENAME_RE = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?$/i;

export function assertSafeArtifactFileName(fileName: string): string {
  const segments = fileName.split('/');
  if (
    !fileName ||
    fileName.startsWith('/') ||
    fileName.includes('\\') ||
    fileName.includes(':') ||
    /[\x00-\x1f\x7f]/.test(fileName) ||
    segments.some(
      (seg) =>
        seg === '' ||
        seg === '.' ||
        seg === '..' ||
        seg.endsWith('.') ||
        seg.endsWith(' ') ||
        WINDOWS_RESERVED_BASENAME_RE.test(seg),
    ) ||
    !/^[a-zA-Z0-9._-]+(?:\/[a-zA-Z0-9._-]+)*$/.test(fileName)
  ) {
    throw new UIForgeError({
      code: ErrorCode.ERR_SECURITY_PATH_TRAVERSAL,
      category: ErrorCategory.SECURITY,
      message: `Unsafe or reserved export artifact path rejected: '${fileName}'.`,
    });
  }
  return fileName;
}

function resolveValueRecursive(
  value: TokenValue,
  tokenMap: Map<string, TokenDefinition>,
  stack: Set<string>,
  depth: number,
): TokenValue {
  if (depth > MAX_ALIAS_DEPTH) {
    throw new UIForgeError({
      code: ErrorCode.ERR_VALIDATION_TOKEN_SYNTAX,
      category: ErrorCategory.VALIDATION,
      message: `Alias resolution depth exceeded (${MAX_ALIAS_DEPTH}) — possible expansion abuse or cycle.`,
    });
  }
  if (typeof value === 'string') {
    const target = extractAliasTarget(value);
    if (!target) return value;
    if (stack.has(target)) {
      throw new UIForgeError({
        code: ErrorCode.ERR_VALIDATION_TOKEN_SYNTAX,
        category: ErrorCategory.VALIDATION,
        message: `Circular token alias detected: ${[...stack, target].join(' -> ')}`,
      });
    }
    const next = tokenMap.get(target);
    if (!next) {
      throw new UIForgeError({
        code: ErrorCode.ERR_VALIDATION_TOKEN_SYNTAX,
        category: ErrorCategory.VALIDATION,
        message: `Unresolved token alias '{${target}}'.`,
      });
    }
    stack.add(target);
    const resolved = resolveValueRecursive(next.$value, tokenMap, stack, depth + 1);
    stack.delete(target);
    return resolved;
  }
  if (Array.isArray(value)) {
    return value;
  }
  if (typeof value === 'object' && value !== null) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (typeof v === 'string') {
        const target = extractAliasTarget(v);
        if (target) {
          out[k] = resolveValueRecursive(v, tokenMap, stack, depth + 1);
          continue;
        }
      }
      out[k] = v;
    }
    return out as TokenValue;
  }
  return value;
}

export function formatCssLiteralValue(
  type: DtcgTokenType,
  value: TokenValue,
  entryByPath: Map<string, CanonicalTokenEntry>,
  preferVarAlias: boolean,
  context: string,
): string {
  if (typeof value === 'string') {
    const alias = extractAliasTarget(value);
    if (alias) {
      const target = entryByPath.get(alias);
      if (!target) {
        throw new UIForgeError({
          code: ErrorCode.ERR_VALIDATION_TOKEN_SYNTAX,
          category: ErrorCategory.VALIDATION,
          message: `Missing CSS alias target '{${alias}}' referenced by '${context}'.`,
        });
      }
      if (preferVarAlias) {
        return `var(${target.varName})`;
      }
      return formatCssLiteralValue(type, target.resolvedValue, entryByPath, false, context);
    }
    assertSafeCssTokenValue(value, context);
    if (type === 'fontFamily') {
      return /\s/.test(value) && !/^["']/.test(value) ? JSON.stringify(value) : value;
    }
    return value;
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      throw new UIForgeError({
        code: ErrorCode.ERR_VALIDATION_TOKEN_SYNTAX,
        category: ErrorCategory.VALIDATION,
        message: `Non-finite numeric value at '${context}'.`,
      });
    }
    return String(value);
  }
  if (Array.isArray(value)) {
    if (type === 'cubicBezier' && value.length === 4) {
      return `cubic-bezier(${value.join(', ')})`;
    }
    if (type === 'fontFamily') {
      return value
        .map((fam) => {
          const str = String(fam);
          assertSafeCssTokenValue(str, context);
          const trimmed = str.trim();
          const isGeneric =
            /^(?:serif|sans-serif|monospace|cursive|fantasy|system-ui|ui-sans-serif|ui-serif|ui-monospace|ui-rounded|math|emoji|fangsong)$/i.test(
              trimmed,
            );
          return !isGeneric && /[^a-zA-Z0-9-]/.test(trimmed) && !/^["']/.test(trimmed)
            ? JSON.stringify(trimmed)
            : trimmed;
        })
        .join(', ');
    }
    return value.join(', ');
  }
  if (typeof value === 'object' && value !== null) {
    if ('blur' in value) {
      const ox = formatCssLiteralValue(
        'dimension',
        value.offsetX,
        entryByPath,
        preferVarAlias,
        `${context}.offsetX`,
      );
      const oy = formatCssLiteralValue(
        'dimension',
        value.offsetY,
        entryByPath,
        preferVarAlias,
        `${context}.offsetY`,
      );
      const blur = formatCssLiteralValue(
        'dimension',
        value.blur,
        entryByPath,
        preferVarAlias,
        `${context}.blur`,
      );
      const spread = formatCssLiteralValue(
        'dimension',
        value.spread,
        entryByPath,
        preferVarAlias,
        `${context}.spread`,
      );
      const color = formatCssLiteralValue(
        'color',
        value.color,
        entryByPath,
        preferVarAlias,
        `${context}.color`,
      );
      return `${value.inset ? 'inset ' : ''}${ox} ${oy} ${blur} ${spread} ${color}`;
    }
    if ('style' in value) {
      const w = formatCssLiteralValue(
        'dimension',
        value.width,
        entryByPath,
        preferVarAlias,
        `${context}.width`,
      );
      const c = formatCssLiteralValue(
        'color',
        value.color,
        entryByPath,
        preferVarAlias,
        `${context}.color`,
      );
      return `${w} ${value.style} ${c}`;
    }
    if ('timingFunction' in value) {
      const dur = formatCssLiteralValue(
        'duration',
        value.duration,
        entryByPath,
        preferVarAlias,
        `${context}.duration`,
      );
      const delay = formatCssLiteralValue(
        'duration',
        value.delay,
        entryByPath,
        preferVarAlias,
        `${context}.delay`,
      );
      const tf =
        typeof value.timingFunction === 'string'
          ? formatCssLiteralValue(
              'cubicBezier',
              value.timingFunction,
              entryByPath,
              preferVarAlias,
              `${context}.timingFunction`,
            )
          : `cubic-bezier(${value.timingFunction.join(', ')})`;
      return `${dur} ${tf} ${delay}`;
    }
    if ('lineHeight' in value) {
      // Composite typography shorthand: "<weight> <size>/<lineHeight> <family>"
      const wt = formatCssLiteralValue(
        'fontWeight',
        value.fontWeight,
        entryByPath,
        preferVarAlias,
        `${context}.fontWeight`,
      );
      const sz = formatCssLiteralValue(
        'dimension',
        value.fontSize,
        entryByPath,
        preferVarAlias,
        `${context}.fontSize`,
      );
      const lh = formatCssLiteralValue(
        'number',
        value.lineHeight,
        entryByPath,
        preferVarAlias,
        `${context}.lineHeight`,
      );
      const ff = formatCssLiteralValue(
        'fontFamily',
        value.fontFamily,
        entryByPath,
        preferVarAlias,
        `${context}.fontFamily`,
      );
      return `${wt} ${sz}/${lh} ${ff}`;
    }
  }
  throw new UIForgeError({
    code: ErrorCode.ERR_VALIDATION_TOKEN_SYNTAX,
    category: ErrorCategory.VALIDATION,
    message: `Unsupported token value shape for CSS serialization at '${context}'.`,
  });
}

function verifyMotionUpstream(
  motion: MotionSystem,
  decision: DesignDecisionRecord,
): { valid: boolean; reason?: string } {
  const integrity = verifyMotionSystemIntegrity(motion);
  if (!integrity.valid) return integrity;
  if (motion.readinessStatus !== 'IMPLEMENTATION_READY') {
    return {
      valid: false,
      reason: `Supplied MotionSystem readinessStatus is '${motion.readinessStatus}', not 'IMPLEMENTATION_READY'.`,
    };
  }
  if (
    motion.provenance.decisionId !== decision.decisionId ||
    motion.provenance.decisionHash !== decision.decisionHash
  ) {
    return {
      valid: false,
      reason: `Supplied MotionSystem belongs to a different DesignDecisionRecord (${motion.provenance.decisionId} != ${decision.decisionId}).`,
    };
  }
  if (
    motion.provenance.specificationRevision !== decision.provenance.specificationRevision ||
    motion.provenance.specificationHash !== decision.provenance.specificationHash
  ) {
    return {
      valid: false,
      reason: `Supplied MotionSystem belongs to a different ProductSpecification revision/hash.`,
    };
  }
  return { valid: true };
}

/**
 * Assembles the single authoritative canonical token graph from Contracts 38–42,
 * enforcing eligibility, cross-phase provenance, zero collisions among C39–C42,
 * bounded alias resolution, prohibited theme guards, and zero-motion precedence.
 */
export function assembleCanonicalTokenGraph(
  rawDecision: DesignDecisionRecord,
  options: AssembleCanonicalGraphOptions = {},
): CanonicalDesignSystemGraph {
  const eligibility = evaluateDecisionEligibility(rawDecision, options);
  const preview = Boolean(options.allowArchitecturalPreview);
  if (!preview) {
    assertDecisionEligible(rawDecision, eligibility);
  }
  const decision = rawDecision;
  const upstreamErrors: string[] = [];
  const warnings: string[] = [];

  const checkUp = (res: { valid: boolean; reason?: string }): void => {
    if (!res.valid && res.reason) {
      if (!preview) {
        throw new UIForgeError({
          code: ErrorCode.ERR_SECURITY_TOKEN_TAMPERED,
          category: ErrorCategory.SECURITY,
          message: res.reason,
          remediationHint:
            'Re-generate upstream design systems from the matching untampered DDR and ProductSpecification revision.',
        });
      }
      upstreamErrors.push(res.reason);
    }
  };

  if (options.typographySystem)
    checkUp(verifyUpstreamTypography(options.typographySystem, decision));
  if (options.colorSystem) checkUp(verifyUpstreamColor(options.colorSystem, decision));
  if (options.layoutSystem) checkUp(verifyUpstreamLayout(options.layoutSystem, decision));
  if (options.motionSystem) checkUp(verifyMotionUpstream(options.motionSystem, decision));

  if (options.baseArchitecture) {
    if (
      options.baseArchitecture.provenance.decisionId !== decision.decisionId ||
      options.baseArchitecture.provenance.decisionHash !== decision.decisionHash
    ) {
      checkUp({
        valid: false,
        reason: `Supplied base DesignTokenArchitecture belongs to a different DDR (${options.baseArchitecture.provenance.decisionId} != ${decision.decisionId}).`,
      });
    }
    if (options.baseArchitecture.readinessStatus !== 'IMPLEMENTATION_READY') {
      checkUp({
        valid: false,
        reason: `Supplied base DesignTokenArchitecture readinessStatus is '${options.baseArchitecture.readinessStatus}', not 'IMPLEMENTATION_READY'.`,
      });
    }
  }

  const merged = mergeAndVerifyDesignSystemTokens({
    baseArchitecture: options.baseArchitecture,
    typographySystem: options.typographySystem,
    colorSystem: options.colorSystem,
    layoutSystem: options.layoutSystem,
    motionSystem: options.motionSystem,
  });

  if (!merged.valid) {
    const details = [
      ...(merged.duplicateIds.length
        ? [`duplicate IDs: ${merged.duplicateIds.map((d) => d.id).join(', ')}`]
        : []),
      ...(merged.conflictingPaths.length
        ? [`conflicting paths: ${merged.conflictingPaths.map((p) => p.path).join(', ')}`]
        : []),
      ...(merged.unresolvedAliases.length
        ? [
            `unresolved aliases: ${merged.unresolvedAliases.map((a) => `${a.path}->${a.target}`).join(', ')}`,
          ]
        : []),
      ...(merged.cycles.length ? [`cycles: ${merged.cycles.join('; ')}`] : []),
    ];
    throw new UIForgeError({
      code: ErrorCode.ERR_VALIDATION_TOKEN_SYNTAX,
      category: ErrorCategory.VALIDATION,
      message: `Canonical token graph assembly failed: ${details.join(' | ')}.`,
      remediationHint:
        'Resolve conflicting domain tokens, duplicate IDs, missing aliases, or cycles before exporting.',
    });
  }

  // Build deterministic sorted token entries + detect CSS variable name collisions
  const sortedTokens = [...merged.tokens].sort((a, b) => a.path.localeCompare(b.path));
  const tokenMap = new Map(sortedTokens.map((t) => [t.path, t]));
  const entryByPath = new Map<string, CanonicalTokenEntry>();
  const entryByVarName = new Map<string, CanonicalTokenEntry>();
  const entries: CanonicalTokenEntry[] = [];

  for (const tok of sortedTokens) {
    const varName = toCssVarName(tok.path);
    const existingVar = entryByVarName.get(varName);
    if (existingVar) {
      throw new UIForgeError({
        code: ErrorCode.ERR_VALIDATION_TOKEN_SYNTAX,
        category: ErrorCategory.VALIDATION,
        message: `CSS custom property name collision: '${tok.path}' and '${existingVar.token.path}' both map to '${varName}'.`,
        remediationHint: 'Rename one token path so every exported CSS variable name is unique.',
      });
    }
    const rawTarget = extractAliasTarget(tok.$value);
    const resolvedValue = resolveValueRecursive(tok.$value, tokenMap, new Set([tok.path]), 0);
    const entry: CanonicalTokenEntry = {
      token: tok,
      varName,
      resolvedValue,
      isAlias: Boolean(rawTarget),
      ...(rawTarget ? { rawAliasTarget: rawTarget } : {}),
    };
    entries.push(entry);
    entryByPath.set(tok.path, entry);
    entryByVarName.set(varName, entry);
  }

  // Theme governance: merge prohibited polarities strictly (additive only, never relaxed!)
  const prohibitedSet = new Set<'LIGHT' | 'DARK'>(eligibility.prohibitedThemeModes);
  if (options.colorSystem) {
    for (const p of options.colorSystem.themePolicy.prohibitedThemeModes) {
      prohibitedSet.add(p);
    }
  }
  const prohibitedThemeModes = [...prohibitedSet];

  const sourceThemes: ThemeDefinition[] = options.colorSystem?.tokenIntegration.themeOverrides ??
    options.baseArchitecture?.categories.themes ?? [
      {
        themeId: 'light-default',
        label: 'Default Light',
        mode: 'light',
        polarity: 'light',
        isBase: true,
        description: 'Fallback base theme wrapper when no ColorSystem is supplied.',
        overrides: {},
      },
    ];

  const baseThemesByPolarity = new Map<'light' | 'dark', ThemeDefinition>();
  if (options.baseArchitecture && options.colorSystem) {
    for (const bt of options.baseArchitecture.categories.themes) {
      if (!baseThemesByPolarity.has(bt.polarity)) {
        baseThemesByPolarity.set(bt.polarity, bt);
      }
    }
  }

  const themes: CanonicalThemeEntry[] = [];
  for (const t of sourceThemes) {
    const polarityUpper = t.polarity === 'dark' ? 'DARK' : 'LIGHT';
    if (prohibitedSet.has(polarityUpper)) {
      warnings.push(
        `Excluded prohibited theme '${t.themeId}' (${polarityUpper}) from all export targets.`,
      );
      continue;
    }
    const mergedOverrides: Record<string, TokenValue> = { ...t.overrides };
    const matchingBase = baseThemesByPolarity.get(t.polarity);
    if (matchingBase) {
      for (const [k, v] of Object.entries(matchingBase.overrides)) {
        if (k in mergedOverrides) continue;
        if (!tokenMap.has(k)) continue;
        const aliasTarget = extractAliasTarget(v);
        if (aliasTarget && !tokenMap.has(aliasTarget)) continue;
        mergedOverrides[k] = v;
      }
    }
    const overridesResolved: Record<string, TokenValue> = {};
    for (const [k, v] of Object.entries(mergedOverrides).sort(([a], [b]) => a.localeCompare(b))) {
      overridesResolved[k] = resolveValueRecursive(
        v,
        tokenMap,
        new Set([`theme:${t.themeId}:${k}`]),
        0,
      );
    }
    themes.push({
      theme: { ...t, overrides: mergedOverrides },
      overridesResolved,
      isAuthorized: true,
    });
  }

  if (themes.length === 0) {
    throw new UIForgeError({
      code: ErrorCode.ERR_VALIDATION_TOKEN_SYNTAX,
      category: ErrorCategory.VALIDATION,
      message: 'No authorized theme remains after enforcing prohibitedThemeModes.',
    });
  }

  // Theme semantic parity check across non-base themes
  let themeParityVerified = true;
  if (themes.length > 1) {
    const nonBase = themes.filter((t) => !t.theme.isBase);
    if (nonBase.length > 1) {
      const baselineKeys = new Set(Object.keys(nonBase[0]!.theme.overrides));
      for (const other of nonBase.slice(1)) {
        const otherKeys = new Set(Object.keys(other.theme.overrides));
        const missing = [...baselineKeys].filter((k) => !otherKeys.has(k));
        if (missing.length > 0) {
          themeParityVerified = false;
          warnings.push(
            `Theme parity gap on '${other.theme.themeId}': missing ${missing.length} override(s) (${missing.slice(0, 5).join(', ')}).`,
          );
        }
      }
    }
  }

  const zeroMotionEnforced = Boolean(
    eligibility.zeroMotionEnforced ||
    options.motionSystem?.tokenIntegration.motionTokens.zeroMotionEnforced ||
    options.baseArchitecture?.categories.motion.zeroMotionEnforced,
  );

  // Guard against a non-zero motion token slipping in while zeroMotionEnforced is active
  if (zeroMotionEnforced) {
    for (const e of entries) {
      if (e.token.$type === 'duration' && typeof e.resolvedValue === 'string') {
        const num = Number.parseFloat(e.resolvedValue);
        if (Number.isFinite(num) && num > 0) {
          throw new UIForgeError({
            code: ErrorCode.ERR_VALIDATION_TOKEN_SYNTAX,
            category: ErrorCategory.VALIDATION,
            message: `Zero-motion violation in canonical graph: '${e.token.path}' resolves to '${e.resolvedValue}'.`,
          });
        }
      }
    }
  }

  const requestedThemeMode =
    options.colorSystem?.themePolicy.requestedMode ??
    (options.sourceSpecification as ProductSpecification | undefined)?.visualConstraints
      .themeMode ??
    'UNRESOLVED';
  const modeResolution: 'EXPLICIT' | 'PROPOSED_DEFAULT' =
    options.colorSystem?.themePolicy.modeResolution ??
    (requestedThemeMode === 'UNRESOLVED' ? 'PROPOSED_DEFAULT' : 'EXPLICIT');
  const hasDarkAuthorized =
    themes.some((t) => t.theme.polarity === 'dark') && !prohibitedSet.has('DARK');
  const systemPreferenceSupported = Boolean(
    (options.colorSystem?.themePolicy.systemPreferenceSupported ?? false) && hasDarkAuthorized,
  );

  const canonicalGraphHash = sha256({
    decisionId: decision.decisionId,
    decisionHash: decision.decisionHash,
    tokens: entries.map((e) => ({ p: e.token.path, t: e.token.$type, v: e.token.$value })),
    themes: themes.map((t) => ({ id: t.theme.themeId, o: t.theme.overrides })),
    prohibitedThemeModes,
    zeroMotionEnforced,
  });

  const readinessStatus =
    eligibility.eligible && upstreamErrors.length === 0
      ? 'IMPLEMENTATION_READY'
      : preview
        ? 'BLOCKED_PREVIEW_ONLY'
        : 'BLOCKED';

  return {
    canonicalGraphHash,
    decision,
    eligibility,
    readinessStatus,
    ...(options.baseArchitecture ? { baseArchitecture: options.baseArchitecture } : {}),
    ...(options.typographySystem ? { typographySystem: options.typographySystem } : {}),
    ...(options.colorSystem ? { colorSystem: options.colorSystem } : {}),
    ...(options.layoutSystem ? { layoutSystem: options.layoutSystem } : {}),
    ...(options.motionSystem ? { motionSystem: options.motionSystem } : {}),
    entries,
    entryByPath,
    entryByVarName,
    themes,
    authorizedThemeIds: themes.map((t) => t.theme.themeId),
    prohibitedThemeModes,
    requestedThemeMode,
    modeResolution,
    systemPreferenceSupported,
    themeParityVerified,
    zeroMotionEnforced,
    supersededSeedPaths: merged.supersededSeedPaths,
    warnings: dedupeStrings(warnings),
    upstreamErrors,
  };
}
