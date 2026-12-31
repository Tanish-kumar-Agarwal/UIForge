import type {
  ContrastEvaluation,
  DtcgTokenType,
  TokenDefinition,
  TokenValidationIssue,
  TokenValidationResult,
  TokenValue,
} from '@uiforge/contracts';
import { computeContrastRatio } from './color-contrast.js';
import type { TokenSystemInput, ValidateTokenSystemOptions } from './types.js';
import {
  checkSafeTokenString,
  detectNamingViolation,
  extractAliasTarget,
  hasForbiddenPathSegment,
  parseDimensionToPx,
  parseDurationToMs,
  validateLiteralValueForType,
} from './utils.js';

const LAYOUT_THRASHING_PROPS = new Set([
  'width',
  'height',
  'top',
  'left',
  'right',
  'bottom',
  'margin',
  'padding',
  'font-size',
  'border-width',
]);

function inferValueKindMatchesType(type: DtcgTokenType, value: TokenValue): boolean {
  if (type === 'color') return typeof value === 'string';
  if (type === 'dimension') return typeof value === 'string';
  if (type === 'duration') return typeof value === 'string';
  if (type === 'number') return typeof value === 'number';
  if (type === 'fontWeight') return typeof value === 'number' || typeof value === 'string';
  if (type === 'fontFamily') {
    return (
      typeof value === 'string' ||
      (Array.isArray(value) && value.every((v) => typeof v === 'string'))
    );
  }
  if (type === 'cubicBezier') return Array.isArray(value) && value.length === 4;
  if (type === 'shadow')
    return typeof value === 'object' && value !== null && !Array.isArray(value) && 'blur' in value;
  if (type === 'border')
    return typeof value === 'object' && value !== null && !Array.isArray(value) && 'style' in value;
  if (type === 'transition') {
    return (
      typeof value === 'object' &&
      value !== null &&
      !Array.isArray(value) &&
      'timingFunction' in value
    );
  }
  if (type === 'typography') {
    return (
      typeof value === 'object' && value !== null && !Array.isArray(value) && 'lineHeight' in value
    );
  }
  return false;
}

function collectCompositeAliases(
  value: TokenValue,
): Array<{ field: string; target: string; expectedType?: DtcgTokenType }> {
  const refs: Array<{ field: string; target: string; expectedType?: DtcgTokenType }> = [];
  if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
    if ('blur' in value) {
      const c = extractAliasTarget(value.color);
      if (c) refs.push({ field: 'color', target: c, expectedType: 'color' });
      for (const dimField of ['offsetX', 'offsetY', 'blur', 'spread'] as const) {
        const d = extractAliasTarget(value[dimField]);
        if (d) refs.push({ field: dimField, target: d, expectedType: 'dimension' });
      }
    } else if ('style' in value) {
      const c = extractAliasTarget(value.color);
      if (c) refs.push({ field: 'color', target: c, expectedType: 'color' });
      const w = extractAliasTarget(value.width);
      if (w) refs.push({ field: 'width', target: w, expectedType: 'dimension' });
    } else if ('timingFunction' in value) {
      const d = extractAliasTarget(value.duration);
      if (d) refs.push({ field: 'duration', target: d, expectedType: 'duration' });
      const dl = extractAliasTarget(value.delay);
      if (dl) refs.push({ field: 'delay', target: dl, expectedType: 'duration' });
      if (typeof value.timingFunction === 'string') {
        const tf = extractAliasTarget(value.timingFunction);
        if (tf) refs.push({ field: 'timingFunction', target: tf, expectedType: 'cubicBezier' });
      }
    } else if ('lineHeight' in value) {
      if (typeof value.fontFamily === 'string') {
        const ff = extractAliasTarget(value.fontFamily);
        if (ff) refs.push({ field: 'fontFamily', target: ff, expectedType: 'fontFamily' });
      }
      const fs = extractAliasTarget(value.fontSize);
      if (fs) refs.push({ field: 'fontSize', target: fs, expectedType: 'dimension' });
      if (typeof value.fontWeight === 'string') {
        const fw = extractAliasTarget(value.fontWeight);
        if (fw) refs.push({ field: 'fontWeight', target: fw, expectedType: 'fontWeight' });
      }
      const ls = extractAliasTarget(value.letterSpacing);
      if (ls) refs.push({ field: 'letterSpacing', target: ls, expectedType: 'dimension' });
      if (typeof value.lineHeight === 'string') {
        const lh = extractAliasTarget(value.lineHeight);
        if (lh) refs.push({ field: 'lineHeight', target: lh, expectedType: 'number' });
      }
    }
  }
  return refs;
}

function isThemeSensitiveSemanticRole(token: TokenDefinition): boolean {
  if (token.$type !== 'color') return false;
  return (
    token.semanticRole === 'surface' ||
    token.semanticRole === 'foreground' ||
    token.semanticRole === 'border' ||
    token.semanticRole === 'action' ||
    token.semanticRole === 'focus' ||
    token.semanticRole === 'status'
  );
}

/**
 * Resolves an alias chain from `startPath` against `tokenMap`, optionally overlaying
 * theme overrides. Detects cycles (with exact path trace) and missing targets.
 */
function resolveTokenValue(
  startPath: string,
  tokenMap: Map<string, TokenDefinition>,
  overrideMap?: Map<string, TokenValue>,
):
  | { ok: true; value: TokenValue; finalType: DtcgTokenType }
  | {
      ok: false;
      code: 'MISSING_REFERENCE' | 'CIRCULAR_REFERENCE' | 'TYPE_MISMATCH';
      chain: string[];
      message: string;
    } {
  const visited = new Map<string, number>();
  const chain: string[] = [];
  let currentPath = startPath;

  while (true) {
    const token = tokenMap.get(currentPath);
    if (!token) {
      return {
        ok: false,
        code: 'MISSING_REFERENCE',
        chain: [...chain, currentPath],
        message: `Alias target '${currentPath}' does not exist (chain: ${[...chain, currentPath].join(' -> ')}).`,
      };
    }
    const existingIdx = visited.get(currentPath);
    if (existingIdx !== undefined) {
      const cycle = [...chain.slice(existingIdx), currentPath];
      return {
        ok: false,
        code: 'CIRCULAR_REFERENCE',
        chain: cycle,
        message: `Circular token reference detected: ${cycle.join(' -> ')}.`,
      };
    }
    visited.set(currentPath, chain.length);
    chain.push(currentPath);

    const rawVal = overrideMap?.has(currentPath) ? overrideMap.get(currentPath)! : token.$value;
    const nextAlias = extractAliasTarget(rawVal);
    if (!nextAlias) {
      return { ok: true, value: rawVal, finalType: token.$type };
    }
    const target = tokenMap.get(nextAlias);
    if (!target) {
      return {
        ok: false,
        code: 'MISSING_REFERENCE',
        chain: [...chain, nextAlias],
        message: `Alias target '${nextAlias}' referenced by '${currentPath}' does not exist (chain: ${[...chain, nextAlias].join(' -> ')}).`,
      };
    }
    if (target.$type !== token.$type) {
      return {
        ok: false,
        code: 'TYPE_MISMATCH',
        chain: [...chain, nextAlias],
        message: `Incompatible alias type: '${currentPath}' (${token.$type}) references '${nextAlias}' (${target.$type}).`,
      };
    }
    currentPath = nextAlias;
  }
}

/**
 * Comprehensive zero-trust validator for all six UIForge token categories,
 * dependency tiers, DTCG safety rules, theme parity & prohibitions, per-theme WCAG 2.2
 * contrast ratios, content-driven responsive rules, motion/zero-motion enforcement,
 * and brownfield mappings.
 */
export function validateTokenSystem(
  system: TokenSystemInput,
  options: ValidateTokenSystemOptions = {},
): TokenValidationResult {
  const issues: TokenValidationIssue[] = [];
  const addIssue = (issue: TokenValidationIssue) => issues.push(issue);

  const prohibitedThemes = new Set(options.prohibitedThemeModes ?? []);
  const zeroMotionEnforced = options.zeroMotionEnforced ?? system.motion.zeroMotionEnforced;
  const maxPerComponent = options.governance?.maxTokensPerComponent ?? 24;
  const maxRatio = options.governance?.maxComponentToSemanticRatio ?? 3.0;

  for (const reason of options.decisionBlockingReasons ?? []) {
    addIssue({
      code: 'DECISION_GATE_BLOCKED',
      severity: 'ERROR',
      message: reason,
      remediation:
        'Resolve all DDR integrity, conflict, approval, and unverified mandatory constraint blockers before using tokens for implementation.',
    });
  }

  // Combine all token definitions (3 core tiers + motion definitions)
  const coreTokens: TokenDefinition[] = [
    ...system.primitive,
    ...system.semantic,
    ...system.component,
  ];
  const motionTokens: TokenDefinition[] = [
    ...system.motion.durations,
    ...system.motion.easings,
    ...system.motion.transitions,
  ];
  const allTokens: TokenDefinition[] = [...coreTokens, ...motionTokens];

  // 1. Duplicate ID / duplicate path / naming / forbidden segment checks
  const tokenMap = new Map<string, TokenDefinition>();
  const lowerPathMap = new Map<string, string>();
  const idMap = new Map<string, string>();

  for (const token of allTokens) {
    const forbidden = hasForbiddenPathSegment(token.path);
    if (forbidden) {
      addIssue({
        code: 'UNSAFE_VALUE',
        severity: 'ERROR',
        tokenPath: token.path,
        message: forbidden,
        remediation: 'Rename token path without "$", braces, whitespace, or prototype keys.',
      });
    } else {
      const namingErr = detectNamingViolation(token.path);
      if (namingErr) {
        addIssue({
          code: 'NAMING_VIOLATION',
          severity: 'ERROR',
          tokenPath: token.path,
          message: namingErr,
          remediation: 'Use consistent lowercase dot-separated kebab-case or lowerCamelCase paths.',
        });
      }
    }

    const prevIdPath = idMap.get(token.id);
    if (prevIdPath) {
      addIssue({
        code: 'DUPLICATE_ID',
        severity: 'ERROR',
        tokenPath: token.path,
        message: `Duplicate token ID '${token.id}' shared by '${prevIdPath}' and '${token.path}'.`,
        remediation: 'Assign unique deterministic token IDs to every token.',
      });
    } else {
      idMap.set(token.id, token.path);
    }

    const lower = token.path.toLowerCase();
    const prevPath = lowerPathMap.get(lower);
    if (prevPath) {
      addIssue({
        code: 'DUPLICATE_PATH',
        severity: 'ERROR',
        tokenPath: token.path,
        message: `Duplicate or case-colliding token path '${token.path}' conflicts with '${prevPath}'.`,
        remediation:
          'Ensure every token path is unique even case-insensitively (prevents CSS var collisions).',
      });
    } else {
      lowerPathMap.set(lower, token.path);
      tokenMap.set(token.path, token);
    }
  }

  // 2. Duplicate non-zero primitive constant detection
  const seenPrimitiveValues = new Map<string, string>();
  for (const tok of system.primitive) {
    if (typeof tok.$value === 'string' && extractAliasTarget(tok.$value)) continue;
    const isZero =
      tok.$value === 0 ||
      tok.$value === '0px' ||
      tok.$value === '0rem' ||
      tok.$value === '0ms' ||
      tok.$value === '0s';
    if (isZero) continue;
    const groupPrefix = tok.path.split('.').slice(0, 2).join('.');
    const sig = `${tok.$type}|${groupPrefix}|${JSON.stringify(tok.$value)}`;
    const prev = seenPrimitiveValues.get(sig);
    if (prev) {
      addIssue({
        code: 'DUPLICATE_PRIMITIVE_VALUE',
        severity: 'WARNING',
        tokenPath: tok.path,
        message: `Primitive token '${tok.path}' duplicates raw value ${JSON.stringify(tok.$value)} already defined at '${prev}'.`,
        remediation: 'Remove redundant primitive constants or document distinct scale intent.',
      });
    } else {
      seenPrimitiveValues.set(sig, tok.path);
    }
  }

  // 3. Value safety, type validation, tier dependency DAG & reference validation
  let resolvedCount = 0;
  for (const token of allTokens) {
    const aliasTarget = extractAliasTarget(token.$value);

    // String safety check (including malformed braces like "{unclosed" or "javascript:")
    if (typeof token.$value === 'string') {
      const safety = checkSafeTokenString(token.$value, { allowAlias: true });
      if (safety) {
        addIssue({
          code: 'UNSAFE_VALUE',
          severity: 'ERROR',
          tokenPath: token.path,
          message: safety,
          remediation:
            'Remove unsafe CSS directives, URIs, control chars, or stray braces from token value.',
        });
        continue;
      }
    }

    // Tier rules
    if (token.tier === 'primitive') {
      if (aliasTarget) {
        addIssue({
          code: 'TIER_VIOLATION',
          severity: 'ERROR',
          tokenPath: token.path,
          message: `Primitive token '${token.path}' must contain a raw literal value, not alias '{${aliasTarget}}'.`,
          aliasChain: [token.path, aliasTarget],
          remediation:
            'Replace primitive alias with a validated raw value or promote the token to semantic tier.',
        });
        continue;
      }
      const litErr = validateLiteralValueForType(token.$type, token.$value);
      if (litErr) {
        addIssue({
          code: 'INVALID_VALUE',
          severity: 'ERROR',
          tokenPath: token.path,
          message: litErr,
          remediation: `Supply a valid '${token.$type}' literal value.`,
        });
      } else {
        resolvedCount++;
      }
    } else if (token.tier === 'semantic') {
      const isComposite =
        token.$type === 'shadow' ||
        token.$type === 'border' ||
        token.$type === 'transition' ||
        token.$type === 'typography';
      if (!aliasTarget && !isComposite) {
        addIssue({
          code: 'TIER_VIOLATION',
          severity: 'ERROR',
          tokenPath: token.path,
          message: `Semantic token '${token.path}' must reference a primitive or semantic alias, not raw value ${JSON.stringify(token.$value)}.`,
          remediation: 'Define a primitive token and alias it from this semantic role.',
        });
        continue;
      }
      if (isComposite && !aliasTarget) {
        const litErr = validateLiteralValueForType(token.$type, token.$value);
        let compOk = true;
        if (litErr) {
          addIssue({
            code: 'INVALID_VALUE',
            severity: 'ERROR',
            tokenPath: token.path,
            message: litErr,
            remediation: `Supply a valid composite '${token.$type}' structure with alias references.`,
          });
          compOk = false;
        }
        const compRefs = collectCompositeAliases(token.$value);
        for (const ref of compRefs) {
          const target = tokenMap.get(ref.target);
          if (!target) {
            addIssue({
              code: 'MISSING_REFERENCE',
              severity: 'ERROR',
              tokenPath: token.path,
              message: `Composite field '${ref.field}' on '${token.path}' references missing token '${ref.target}'.`,
              aliasChain: [token.path, ref.target],
              remediation: `Define '${ref.target}' or fix the alias path.`,
            });
            compOk = false;
          } else {
            if (target.tier === 'component') {
              addIssue({
                code: 'TIER_VIOLATION',
                severity: 'ERROR',
                tokenPath: token.path,
                message: `Semantic token '${token.path}' cannot reference component-tier token '${ref.target}'.`,
                aliasChain: [token.path, ref.target],
                remediation:
                  'Point semantic composite fields strictly to primitive or semantic tokens.',
              });
              compOk = false;
            }
            if (ref.expectedType && target.$type !== ref.expectedType) {
              addIssue({
                code: 'TYPE_MISMATCH',
                severity: 'ERROR',
                tokenPath: token.path,
                message: `Composite field '${ref.field}' expects '${ref.expectedType}', but '${ref.target}' is '${target.$type}'.`,
                aliasChain: [token.path, ref.target],
                remediation: `Reference a '${ref.expectedType}' token.`,
              });
              compOk = false;
            }
          }
        }
        if (compOk) resolvedCount++;
        continue;
      }

      if (aliasTarget) {
        const directTarget = tokenMap.get(aliasTarget);
        if (directTarget?.tier === 'component') {
          addIssue({
            code: 'TIER_VIOLATION',
            severity: 'ERROR',
            tokenPath: token.path,
            message: `Semantic token '${token.path}' cannot reference component-tier token '${aliasTarget}'.`,
            aliasChain: [token.path, aliasTarget],
            remediation: 'Dependencies flow strictly primitive -> semantic -> component.',
          });
        }
        const resolved = resolveTokenValue(token.path, tokenMap);
        if (!resolved.ok) {
          addIssue({
            code: resolved.code,
            severity: 'ERROR',
            tokenPath: token.path,
            message: resolved.message,
            aliasChain: resolved.chain,
            remediation:
              resolved.code === 'CIRCULAR_REFERENCE'
                ? 'Break the cycle so the chain terminates at a primitive literal.'
                : resolved.code === 'TYPE_MISMATCH'
                  ? `Reference a '${token.$type}' token.`
                  : 'Create the missing target token or fix the alias path.',
          });
        } else {
          resolvedCount++;
        }
      }
    } else if (token.tier === 'component') {
      if (!aliasTarget) {
        addIssue({
          code: 'TIER_VIOLATION',
          severity: 'ERROR',
          tokenPath: token.path,
          message: `Component token '${token.path}' must alias a semantic (or motion) token, not hold raw value ${JSON.stringify(token.$value)}.`,
          remediation: 'Replace raw value with a semantic token alias to prevent tier skipping.',
        });
        continue;
      }
      const target = tokenMap.get(aliasTarget);
      if (!target) {
        addIssue({
          code: 'MISSING_REFERENCE',
          severity: 'ERROR',
          tokenPath: token.path,
          message: `Component token '${token.path}' references missing token '${aliasTarget}'.`,
          aliasChain: [token.path, aliasTarget],
          remediation: 'Define the target semantic token or fix the alias path.',
        });
        continue;
      }
      const isMotionType =
        token.$type === 'duration' || token.$type === 'cubicBezier' || token.$type === 'transition';
      const validMotionRef = isMotionType && target.category === 'motion';
      if (target.tier === 'primitive' && !validMotionRef) {
        addIssue({
          code: 'TIER_VIOLATION',
          severity: 'ERROR',
          tokenPath: token.path,
          message: `Component token '${token.path}' skips semantic tier by referencing primitive '${aliasTarget}'.`,
          aliasChain: [token.path, aliasTarget],
          remediation: 'Create or reuse a semantic token and alias that semantic token instead.',
        });
      }
      const resolved = resolveTokenValue(token.path, tokenMap);
      if (!resolved.ok) {
        addIssue({
          code: resolved.code,
          severity: 'ERROR',
          tokenPath: token.path,
          message: resolved.message,
          aliasChain: resolved.chain,
          remediation: 'Ensure the full alias chain resolves cleanly with matching $type.',
        });
      } else {
        resolvedCount++;
      }
    }
  }

  // 4. Component token-explosion guard
  const perComponentCount = new Map<string, number>();
  for (const tok of system.component) {
    const compName = tok.componentMeta?.component ?? tok.path.split('.')[1] ?? 'unknown';
    perComponentCount.set(compName, (perComponentCount.get(compName) ?? 0) + 1);
  }
  for (const [compName, count] of perComponentCount.entries()) {
    if (count > maxPerComponent) {
      addIssue({
        code: 'TOKEN_EXPLOSION_RISK',
        severity: 'WARNING',
        tokenPath: `component.${compName}`,
        message: `Component '${compName}' defines ${count} tokens (budget: ${maxPerComponent}).`,
        remediation:
          'Consolidate redundant component tokens onto shared semantic roles or variants.',
      });
    }
  }
  if (system.semantic.length > 0 && system.component.length / system.semantic.length > maxRatio) {
    addIssue({
      code: 'TOKEN_EXPLOSION_RISK',
      severity: 'WARNING',
      message: `Component-to-semantic token ratio (${(system.component.length / system.semantic.length).toFixed(2)}) exceeds budget (${maxRatio}).`,
      remediation:
        'Reuse semantic tokens directly rather than wrapping every property per component.',
    });
  }

  // 5. Theme variations: prohibited mode blocking, override integrity, parity & per-theme contrast
  const seenThemeIds = new Set<string>();
  const themeOverrideMaps = new Map<string, Map<string, TokenValue>>();
  const themeOverriddenRolePaths = new Map<string, Set<string>>();

  for (const theme of system.themes) {
    if (seenThemeIds.has(theme.themeId)) {
      addIssue({
        code: 'DUPLICATE_ID',
        severity: 'ERROR',
        tokenPath: `theme.${theme.themeId}`,
        message: `Duplicate theme ID '${theme.themeId}'.`,
        remediation: 'Assign unique themeId values.',
      });
    }
    seenThemeIds.add(theme.themeId);

    const upperPolarity = theme.polarity.toUpperCase() as 'LIGHT' | 'DARK';
    const upperMode = theme.mode.toUpperCase();
    if (
      prohibitedThemes.has(upperPolarity) ||
      (upperMode === 'DARK' && prohibitedThemes.has('DARK')) ||
      (upperMode === 'LIGHT' && prohibitedThemes.has('LIGHT'))
    ) {
      addIssue({
        code: 'PROHIBITED_THEME',
        severity: 'ERROR',
        tokenPath: `theme.${theme.themeId}`,
        message: `Theme '${theme.themeId}' (mode=${theme.mode}, polarity=${theme.polarity}) violates explicit prohibition on ${upperPolarity} mode.`,
        remediation: `Remove theme '${theme.themeId}' or obtain explicit user authorization to reverse the exclusion.`,
      });
    }

    const overrideMap = new Map<string, TokenValue>();
    const overriddenRoles = new Set<string>();
    for (const [targetPath, overrideVal] of Object.entries(theme.overrides)) {
      const target = tokenMap.get(targetPath);
      if (!target) {
        addIssue({
          code: 'MISSING_REFERENCE',
          severity: 'ERROR',
          tokenPath: `theme.${theme.themeId}.${targetPath}`,
          message: `Theme '${theme.themeId}' overrides non-existent token '${targetPath}'.`,
          remediation: 'Target only declared semantic token paths.',
        });
        continue;
      }
      if (target.tier !== 'semantic') {
        addIssue({
          code: 'TIER_VIOLATION',
          severity: 'ERROR',
          tokenPath: `theme.${theme.themeId}.${targetPath}`,
          message: `Theme '${theme.themeId}' cannot override ${target.tier}-tier token '${targetPath}'; themes override semantic tokens only.`,
          remediation: 'Move the override to a semantic role token.',
        });
        continue;
      }
      const alias = extractAliasTarget(overrideVal);
      if (typeof overrideVal === 'string') {
        const safety = checkSafeTokenString(overrideVal, { allowAlias: true });
        if (safety) {
          addIssue({
            code: 'UNSAFE_VALUE',
            severity: 'ERROR',
            tokenPath: `theme.${theme.themeId}.${targetPath}`,
            message: safety,
            remediation: 'Remove unsafe directives from theme override value.',
          });
          continue;
        }
      }
      if (!alias) {
        addIssue({
          code: 'TIER_VIOLATION',
          severity: 'ERROR',
          tokenPath: `theme.${theme.themeId}.${targetPath}`,
          message: `Theme '${theme.themeId}' override for '${targetPath}' must alias a primitive/semantic token, not raw literal ${JSON.stringify(overrideVal)}.`,
          remediation: 'Reference a validated primitive token alias in theme overrides.',
        });
        continue;
      }
      const aliasTok = tokenMap.get(alias);
      if (!aliasTok) {
        addIssue({
          code: 'MISSING_REFERENCE',
          severity: 'ERROR',
          tokenPath: `theme.${theme.themeId}.${targetPath}`,
          message: `Theme '${theme.themeId}' override for '${targetPath}' references missing token '${alias}'.`,
          aliasChain: [`theme.${theme.themeId}.${targetPath}`, alias],
          remediation: `Define '${alias}' or update the override alias.`,
        });
        continue;
      }
      if (
        aliasTok.$type !== target.$type ||
        !inferValueKindMatchesType(target.$type, overrideVal)
      ) {
        addIssue({
          code: 'TYPE_MISMATCH',
          severity: 'ERROR',
          tokenPath: `theme.${theme.themeId}.${targetPath}`,
          message: `Theme '${theme.themeId}' override '${targetPath}' (${target.$type}) cannot alias '${alias}' (${aliasTok.$type}).`,
          remediation: `Use a '${target.$type}' alias.`,
        });
        continue;
      }
      overrideMap.set(targetPath, overrideVal);
      overriddenRoles.add(targetPath);
    }

    // Check override-induced cycles
    for (const targetPath of overrideMap.keys()) {
      const check = resolveTokenValue(targetPath, tokenMap, overrideMap);
      if (!check.ok) {
        addIssue({
          code: check.code,
          severity: 'ERROR',
          tokenPath: `theme.${theme.themeId}.${targetPath}`,
          message: `Theme '${theme.themeId}': ${check.message}`,
          aliasChain: check.chain,
          remediation: 'Ensure theme overrides terminate cleanly at primitive literals.',
        });
      }
    }

    themeOverrideMaps.set(theme.themeId, overrideMap);
    themeOverriddenRolePaths.set(theme.themeId, overriddenRoles);
  }

  // Theme parity check: non-base themes of opposite polarity must override core color roles
  const baseTheme = system.themes.find((t) => t.isBase);
  const coreColorRoles = system.semantic.filter(isThemeSensitiveSemanticRole);
  for (const theme of system.themes) {
    if (baseTheme && !theme.isBase && theme.polarity !== baseTheme.polarity) {
      const overridden = themeOverriddenRolePaths.get(theme.themeId) ?? new Set<string>();
      const missingRoles = coreColorRoles
        .filter((tok) => !overridden.has(tok.path))
        .map((tok) => tok.path);
      if (missingRoles.length > 0) {
        addIssue({
          code: 'THEME_PARITY_GAP',
          severity: 'WARNING',
          tokenPath: `theme.${theme.themeId}`,
          message: `Opposite-polarity theme '${theme.themeId}' does not override ${missingRoles.length} theme-sensitive semantic role(s): ${missingRoles.slice(0, 6).join(', ')}${missingRoles.length > 6 ? '...' : ''}.`,
          remediation: `Explicitly define overrides for these semantic roles in '${theme.themeId}' to guarantee theme parity and contrast.`,
        });
      }
    }
  }

  // Per-theme WCAG 2.2 contrast evaluation on resolved color pairs
  const contrastEvaluations: ContrastEvaluation[] = [];
  const themesToEvaluate =
    system.themes.length > 0
      ? system.themes
      : [
          {
            themeId: 'default',
            label: 'Default',
            mode: 'light' as const,
            polarity: 'light' as const,
            isBase: true,
            description: 'Default base tokens',
            overrides: {},
          },
        ];

  for (const theme of themesToEvaluate) {
    const overrideMap = themeOverrideMaps.get(theme.themeId);
    for (const pair of system.contrastPairs) {
      const fgPath = extractAliasTarget(pair.foregroundRef);
      const bgPath = extractAliasTarget(pair.backgroundRef);
      if (!fgPath || !bgPath) {
        contrastEvaluations.push({
          themeId: theme.themeId,
          pairId: pair.pairId,
          wcagCriterion: pair.wcagCriterion,
          minimumRatio: pair.minimumRatio,
          status: 'UNVERIFIED',
          note: 'Contrast pair must use valid DTCG alias references.',
        });
        addIssue({
          code: 'CONTRAST_UNVERIFIED',
          severity: 'WARNING',
          tokenPath: pair.foregroundRef,
          message: `Contrast pair '${pair.pairId}' uses malformed alias syntax.`,
          remediation: 'Use valid {semantic.role.path} references.',
        });
        continue;
      }

      const fgRes = resolveTokenValue(fgPath, tokenMap, overrideMap);
      const bgRes = resolveTokenValue(bgPath, tokenMap, overrideMap);
      if (
        !fgRes.ok ||
        !bgRes.ok ||
        typeof fgRes.value !== 'string' ||
        typeof bgRes.value !== 'string'
      ) {
        contrastEvaluations.push({
          themeId: theme.themeId,
          pairId: pair.pairId,
          wcagCriterion: pair.wcagCriterion,
          minimumRatio: pair.minimumRatio,
          status: 'UNVERIFIED',
          note: 'Unable to resolve foreground/background token pair to color literals.',
        });
        addIssue({
          code: 'CONTRAST_UNVERIFIED',
          severity: 'WARNING',
          tokenPath: fgPath,
          message: `Theme '${theme.themeId}' contrast pair '${pair.pairId}' could not be resolved.`,
          remediation: 'Fix broken alias targets before claiming contrast compliance.',
        });
        continue;
      }

      const ratio = computeContrastRatio(fgRes.value, bgRes.value);
      if (ratio === null) {
        contrastEvaluations.push({
          themeId: theme.themeId,
          pairId: pair.pairId,
          wcagCriterion: pair.wcagCriterion,
          minimumRatio: pair.minimumRatio,
          resolvedForeground: fgRes.value,
          resolvedBackground: bgRes.value,
          status: 'UNVERIFIED',
          note: 'Translucent or out-of-gamut color literal cannot be evaluated without background compositing.',
        });
        addIssue({
          code: 'CONTRAST_UNVERIFIED',
          severity: 'WARNING',
          tokenPath: fgPath,
          message: `Theme '${theme.themeId}' contrast pair '${pair.pairId}' is translucent or out-of-gamut (${fgRes.value} on ${bgRes.value}).`,
          remediation:
            'Verify composited contrast in a real browser or use opaque in-gamut tokens.',
        });
        continue;
      }

      if (ratio < pair.minimumRatio) {
        contrastEvaluations.push({
          themeId: theme.themeId,
          pairId: pair.pairId,
          wcagCriterion: pair.wcagCriterion,
          minimumRatio: pair.minimumRatio,
          measuredRatio: ratio,
          resolvedForeground: fgRes.value,
          resolvedBackground: bgRes.value,
          status: 'FAIL',
          note: `Measured ${ratio}:1 < required ${pair.minimumRatio}:1 (${pair.wcagCriterion}).`,
        });
        addIssue({
          code: 'CONTRAST_FAILURE',
          severity: 'ERROR',
          tokenPath: fgPath,
          message: `Theme '${theme.themeId}' contrast pair '${pair.pairId}' failed ${pair.wcagCriterion}: ${ratio}:1 < ${pair.minimumRatio}:1 (${fgRes.value} on ${bgRes.value}).`,
          remediation: `Adjust foreground or background primitive tokens for theme '${theme.themeId}' to achieve >= ${pair.minimumRatio}:1.`,
        });
      } else {
        contrastEvaluations.push({
          themeId: theme.themeId,
          pairId: pair.pairId,
          wcagCriterion: pair.wcagCriterion,
          minimumRatio: pair.minimumRatio,
          measuredRatio: ratio,
          resolvedForeground: fgRes.value,
          resolvedBackground: bgRes.value,
          status: 'PASS',
          note: `Measured ${ratio}:1 >= required ${pair.minimumRatio}:1 (${pair.wcagCriterion}).`,
        });
      }
    }
  }

  // 6. Responsive variation validation
  const bpNames = new Set<string>();
  let prevBpPx = -1;
  let hasContentDrivenBp = false;
  for (const bp of system.responsive.breakpoints) {
    if (bpNames.has(bp.name)) {
      addIssue({
        code: 'DUPLICATE_ID',
        severity: 'ERROR',
        tokenPath: `responsive.breakpoint.${bp.name}`,
        message: `Duplicate breakpoint name '${bp.name}'.`,
        remediation: 'Use unique breakpoint names.',
      });
    }
    bpNames.add(bp.name);
    const px = parseDimensionToPx(bp.minWidth);
    if (px === null || px <= 0) {
      addIssue({
        code: 'INVALID_RESPONSIVE',
        severity: 'ERROR',
        tokenPath: `responsive.breakpoint.${bp.name}`,
        message: `Breakpoint '${bp.name}' has invalid minWidth '${bp.minWidth}'. Expected positive px or rem.`,
        remediation: 'Specify a positive px/rem value (e.g. "640px" or "40rem").',
      });
    } else if (px <= prevBpPx) {
      addIssue({
        code: 'INVALID_RESPONSIVE',
        severity: 'ERROR',
        tokenPath: `responsive.breakpoint.${bp.name}`,
        message: `Breakpoint '${bp.name}' (${bp.minWidth}) must be strictly greater than preceding breakpoint (${prevBpPx}px nominal).`,
        remediation: 'Order breakpoints strictly ascending without duplicates.',
      });
    } else {
      prevBpPx = px;
    }
    if (bp.contentDriven) hasContentDrivenBp = true;
  }
  if (!hasContentDrivenBp) {
    addIssue({
      code: 'INVALID_RESPONSIVE',
      severity: 'WARNING',
      tokenPath: 'responsive.breakpoints',
      message: 'No breakpoint is marked content-driven; avoid relying solely on device presets.',
      remediation: 'Tie breakpoints to layout reflow, reading measure, or container content needs.',
    });
  }

  const containerNames = new Set<string>();
  const prevContainerPxByName = new Map<string, number>();
  for (const c of system.responsive.containers) {
    if (containerNames.has(c.name)) {
      addIssue({
        code: 'DUPLICATE_ID',
        severity: 'ERROR',
        tokenPath: `responsive.container.${c.name}`,
        message: `Duplicate container threshold name '${c.name}'.`,
        remediation: 'Use unique container threshold names.',
      });
    }
    containerNames.add(c.name);
    const px = parseDimensionToPx(c.minInlineSize);
    if (px === null || px <= 0) {
      addIssue({
        code: 'INVALID_RESPONSIVE',
        severity: 'ERROR',
        tokenPath: `responsive.container.${c.name}`,
        message: `Container threshold '${c.name}' has invalid minInlineSize '${c.minInlineSize}'.`,
        remediation: 'Specify a positive px or rem inline size.',
      });
    } else {
      const prevPx = prevContainerPxByName.get(c.containerName);
      if (prevPx !== undefined && px <= prevPx) {
        addIssue({
          code: 'INVALID_RESPONSIVE',
          severity: 'ERROR',
          tokenPath: `responsive.container.${c.name}`,
          message: `Container threshold '${c.name}' (${c.minInlineSize}) on container '${c.containerName}' must be strictly greater than preceding threshold (${prevPx}px nominal).`,
          remediation: `Order thresholds for container '${c.containerName}' strictly ascending.`,
        });
      } else {
        prevContainerPxByName.set(c.containerName, px);
      }
    }
  }

  for (const fluid of system.responsive.fluidScales) {
    const minPx = parseDimensionToPx(fluid.min);
    const maxPx = parseDimensionToPx(fluid.max);
    if (minPx === null || maxPx === null || minPx <= 0 || maxPx <= 0) {
      addIssue({
        code: 'INVALID_RESPONSIVE',
        severity: 'ERROR',
        tokenPath: fluid.path,
        message: `Fluid scale '${fluid.path}' requires positive px/rem min and max bounds.`,
        remediation: 'Provide valid positive min and max bounds.',
      });
    } else if (minPx > maxPx) {
      addIssue({
        code: 'INVALID_RESPONSIVE',
        severity: 'ERROR',
        tokenPath: fluid.path,
        message: `Fluid scale '${fluid.path}' has inverted bounds: min (${fluid.min}) > max (${fluid.max}).`,
        remediation: 'Ensure min <= max in nominal CSS pixels.',
      });
    }
    const prefSafety = checkSafeTokenString(fluid.preferred, { allowAlias: false });
    if (prefSafety) {
      addIssue({
        code: 'UNSAFE_VALUE',
        severity: 'ERROR',
        tokenPath: fluid.path,
        message: prefSafety,
        remediation: 'Remove unsafe characters from fluid preferred slope expression.',
      });
    }
  }

  for (const density of system.responsive.densityModes) {
    const minTargetPx = parseDimensionToPx(density.touchTargetMin);
    if (minTargetPx === null || minTargetPx < 24) {
      addIssue({
        code: 'INVALID_RESPONSIVE',
        severity: 'ERROR',
        tokenPath: `responsive.density.${density.mode}`,
        message: `Density mode '${density.mode}' touchTargetMin '${density.touchTargetMin}' violates WCAG 2.2 SC 2.5.8 (24×24 CSS px minimum).`,
        remediation:
          'Set touchTargetMin to at least 24px (44px recommended for coarse touch pointers).',
      });
    }
    for (const [targetPath, val] of Object.entries(density.overrides)) {
      const target = tokenMap.get(targetPath);
      if (!target || target.tier !== 'semantic') {
        addIssue({
          code: 'MISSING_REFERENCE',
          severity: 'ERROR',
          tokenPath: `responsive.density.${density.mode}.${targetPath}`,
          message: `Density override targets missing or non-semantic token '${targetPath}'.`,
          remediation: 'Override existing semantic dimension/number tokens only.',
        });
      } else {
        const alias = extractAliasTarget(val);
        const aliasTok = alias ? tokenMap.get(alias) : null;
        if (!alias || !aliasTok || aliasTok.$type !== target.$type) {
          addIssue({
            code: 'TYPE_MISMATCH',
            severity: 'ERROR',
            tokenPath: `responsive.density.${density.mode}.${targetPath}`,
            message: `Density override for '${targetPath}' must be a valid alias matching '${target.$type}'.`,
            remediation: `Use a valid primitive/semantic alias of type '${target.$type}'.`,
          });
        }
      }
    }
  }

  for (const adapt of system.responsive.adaptations) {
    const validScope =
      adapt.scopeType === 'breakpoint'
        ? bpNames.has(adapt.scopeName)
        : containerNames.has(adapt.scopeName);
    if (!validScope) {
      addIssue({
        code: 'MISSING_REFERENCE',
        severity: 'ERROR',
        tokenPath: `responsive.adaptation.${adapt.scopeName}`,
        message: `Responsive adaptation references undeclared ${adapt.scopeType} '${adapt.scopeName}'.`,
        remediation: `Declare ${adapt.scopeType} '${adapt.scopeName}' before referencing it.`,
      });
    }
    for (const [targetPath, val] of Object.entries(adapt.overrides)) {
      const target = tokenMap.get(targetPath);
      if (!target || target.tier !== 'semantic') {
        addIssue({
          code: 'MISSING_REFERENCE',
          severity: 'ERROR',
          tokenPath: `responsive.adaptation.${adapt.scopeName}.${targetPath}`,
          message: `Responsive adaptation overrides missing or non-semantic token '${targetPath}'.`,
          remediation: 'Target existing semantic tokens only.',
        });
      } else {
        const alias = extractAliasTarget(val);
        const aliasTok = alias ? tokenMap.get(alias) : null;
        if (!alias || !aliasTok || aliasTok.$type !== target.$type) {
          addIssue({
            code: 'TYPE_MISMATCH',
            severity: 'ERROR',
            tokenPath: `responsive.adaptation.${adapt.scopeName}.${targetPath}`,
            message: `Responsive adaptation override for '${targetPath}' must be a valid alias matching '${target.$type}'.`,
            remediation: `Reference a '${target.$type}' token.`,
          });
        }
      }
    }
  }

  // 7. Motion variation validation & zero-motion enforcement
  const reduced = system.motion.reducedMotionProfile;
  if (reduced.mode === 'zero-motion' && reduced.durationCapMs !== 0) {
    addIssue({
      code: 'INVALID_MOTION',
      severity: 'ERROR',
      tokenPath: 'motion.reducedMotionProfile',
      message: `Reduced-motion mode 'zero-motion' requires durationCapMs=0 (received ${reduced.durationCapMs}).`,
      remediation: 'Set reducedMotionProfile.durationCapMs to 0.',
    });
  }
  if (reduced.mode === 'opacity-only' && reduced.durationCapMs > 150) {
    addIssue({
      code: 'INVALID_MOTION',
      severity: 'WARNING',
      tokenPath: 'motion.reducedMotionProfile',
      message: `Reduced-motion 'opacity-only' durationCapMs (${reduced.durationCapMs}ms) exceeds 150ms restraint guideline.`,
      remediation: 'Clamp reduced-motion opacity fades to <= 150ms.',
    });
  }
  for (const prop of reduced.allowedProperties) {
    if (LAYOUT_THRASHING_PROPS.has(prop.toLowerCase())) {
      addIssue({
        code: 'INVALID_MOTION',
        severity: 'ERROR',
        tokenPath: 'motion.reducedMotionProfile.allowedProperties',
        message: `Layout-thrashing property '${prop}' is forbidden inside reducedMotionProfile.allowedProperties.`,
        remediation: 'Restrict reduced motion to opacity or instant state changes.',
      });
    }
  }

  if (zeroMotionEnforced) {
    if (reduced.mode !== 'zero-motion' || reduced.durationCapMs !== 0) {
      addIssue({
        code: 'ZERO_MOTION_VIOLATION',
        severity: 'ERROR',
        tokenPath: 'motion.reducedMotionProfile',
        message: `Explicit zero-motion requirement violated: reducedMotionProfile must be mode='zero-motion' with durationCapMs=0 (got '${reduced.mode}', ${reduced.durationCapMs}ms).`,
        remediation: 'Set reducedMotionProfile to zero-motion with 0ms duration cap.',
      });
    }
    for (const durTok of system.motion.durations) {
      const ms = typeof durTok.$value === 'string' ? parseDurationToMs(durTok.$value) : null;
      if (ms !== null && ms > 0) {
        addIssue({
          code: 'ZERO_MOTION_VIOLATION',
          severity: 'ERROR',
          tokenPath: durTok.path,
          message: `Explicit zero-motion requirement violated: duration token '${durTok.path}' is '${durTok.$value}' (must be 0ms).`,
          remediation: 'Set all motion durations to 0ms when animations/motion are prohibited.',
        });
      }
    }
    for (const trTok of system.motion.transitions) {
      if (typeof trTok.$value === 'object' && trTok.$value !== null && 'duration' in trTok.$value) {
        for (const f of ['duration', 'delay'] as const) {
          const raw = trTok.$value[f];
          const target = extractAliasTarget(raw);
          const resolved = target
            ? resolveTokenValue(target, tokenMap)
            : { ok: true as const, value: raw, finalType: 'duration' as const };
          const ms =
            resolved.ok && typeof resolved.value === 'string'
              ? parseDurationToMs(resolved.value)
              : null;
          if (ms !== null && ms > 0) {
            addIssue({
              code: 'ZERO_MOTION_VIOLATION',
              severity: 'ERROR',
              tokenPath: trTok.path,
              message: `Explicit zero-motion requirement violated: transition '${trTok.path}.${f}' resolves to '${resolved.ok ? String(resolved.value) : raw}' (> 0ms).`,
              remediation: 'Point transition duration and delay to 0ms tokens.',
            });
          }
        }
      }
    }
  }

  for (const [trPath, val] of Object.entries(reduced.overrides)) {
    const tok = tokenMap.get(trPath);
    if (!tok || tok.category !== 'motion') {
      addIssue({
        code: 'MISSING_REFERENCE',
        severity: 'ERROR',
        tokenPath: `motion.reducedMotionProfile.${trPath}`,
        message: `Reduced-motion override references non-existent or non-motion token '${trPath}'.`,
        remediation: 'Target declared motion transition/duration tokens only.',
      });
    } else if (!extractAliasTarget(val)) {
      const err = validateLiteralValueForType(tok.$type, val);
      if (err) {
        addIssue({
          code: 'INVALID_MOTION',
          severity: 'ERROR',
          tokenPath: `motion.reducedMotionProfile.${trPath}`,
          message: err,
          remediation: 'Supply a valid motion value or alias.',
        });
      }
    }
  }

  // 8. Brownfield mappings
  for (const mapping of system.brownfieldMappings ?? []) {
    if (
      mapping.status === 'CONFLICT_TYPE_MISMATCH' ||
      mapping.status === 'CONFLICT_VALUE_DRIFT' ||
      mapping.status === 'CONFLICT_NAME_COLLISION'
    ) {
      addIssue({
        code: 'BROWNFIELD_CONFLICT',
        severity: 'ERROR',
        tokenPath: mapping.targetTokenPath ?? mapping.existingName,
        message: `Brownfield mapping conflict (${mapping.status}) for '${mapping.existingName}' (${mapping.sourceFile}): ${mapping.note}`,
        remediation:
          'Resolve type/value/name conflict or authorize an explicit redesign before replacing existing tokens.',
      });
    } else if (mapping.status === 'UNMAPPED_EXISTING') {
      addIssue({
        code: 'BROWNFIELD_UNMAPPED',
        severity: 'WARNING',
        tokenPath: mapping.existingName,
        message: `Existing project token '${mapping.existingName}' (${mapping.sourceFile}) is unmapped and preserved in inventory.`,
        remediation:
          'Map the existing token to a semantic/primitive path or document intentional deprecation.',
      });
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
    resolvedCount,
    contrastEvaluations,
    categoryCounts: {
      primitive: system.primitive.length,
      semantic: system.semantic.length,
      component: system.component.length,
      theme: system.themes.length,
      responsive:
        system.responsive.breakpoints.length +
        system.responsive.containers.length +
        system.responsive.fluidScales.length +
        system.responsive.densityModes.length +
        system.responsive.adaptations.length,
      motion:
        system.motion.durations.length +
        system.motion.easings.length +
        system.motion.transitions.length,
    },
  };
}
