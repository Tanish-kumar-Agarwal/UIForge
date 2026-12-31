import { ErrorCategory, ErrorCode, UIForgeError } from '@uiforge/contracts';
import {
  formatCssLiteralValue,
  type CanonicalDesignSystemGraph,
  type CanonicalTokenEntry,
} from './canonical-graph.js';

export interface CssExportValidationResult {
  valid: boolean;
  errors: string[];
}

const CSS_INJECTION_PATTERNS = [
  /javascript\s*:/i,
  /vbscript\s*:/i,
  /expression\s*\(/i,
  /@import\b/i,
  /<script/i,
];

function emitColorWithWideGamut(
  entry: CanonicalTokenEntry,
  graph: CanonicalDesignSystemGraph,
): { baseline: string; oklchEnhanced?: string } {
  const baseline = formatCssLiteralValue(
    'color',
    entry.token.$value,
    graph.entryByPath,
    true,
    entry.token.path,
  );
  if (
    !entry.isAlias &&
    typeof entry.resolvedValue === 'string' &&
    /^#(?:[0-9a-f]{6})$/i.test(entry.resolvedValue) &&
    graph.colorSystem &&
    graph.colorSystem.colorScience.wideGamutMode !== 'srgb-only'
  ) {
    // Check if an exact matching ColorRepresentation carries oklch/display-p3 metadata
    const lower = entry.resolvedValue.toLowerCase();
    for (const theme of graph.colorSystem.themes) {
      const s = theme.surfaces.find((x) => x.color.hex.toLowerCase() === lower);
      if (s && s.color.oklch) {
        return {
          baseline,
          oklchEnhanced: `oklch(${s.color.oklch.l} ${s.color.oklch.c} ${s.color.oklch.h})`,
        };
      }
      const f = theme.foregrounds.find((x) => x.color.hex.toLowerCase() === lower);
      if (f && f.color.oklch) {
        return {
          baseline,
          oklchEnhanced: `oklch(${f.color.oklch.l} ${f.color.oklch.c} ${f.color.oklch.h})`,
        };
      }
    }
  }
  return { baseline };
}

/**
 * Generates deterministic, collision-safe CSS custom properties (`tokens.css`)
 * and explicit theme overrides (`themes.css`) from one canonical token graph.
 */
export function emitCssExports(graph: CanonicalDesignSystemGraph): {
  tokensCss: string;
  themesCss: string;
  warnings: string[];
  unsupportedRepresentations: string[];
} {
  const warnings: string[] = [];
  const unsupportedRepresentations: string[] = [];
  const lines: string[] = [
    `/* UIForge Canonical Design System Tokens — Graph ${graph.canonicalGraphHash.slice(0, 12)} */`,
    `/* Readiness: ${graph.readinessStatus} | Zero-Motion: ${graph.zeroMotionEnforced} */`,
    '/* Note: tokens derive from one canonical graph (C39–C42 > C38 seed). */',
    '',
    ':root {',
  ];

  const oklchOverrides: Array<{ varName: string; value: string }> = [];

  for (const entry of graph.entries) {
    if (entry.token.$type === 'color') {
      const { baseline, oklchEnhanced } = emitColorWithWideGamut(entry, graph);
      lines.push(`  ${entry.varName}: ${baseline};`);
      if (oklchEnhanced) {
        oklchOverrides.push({ varName: entry.varName, value: oklchEnhanced });
      }
      continue;
    }

    if (
      entry.token.$type === 'typography' &&
      typeof entry.token.$value === 'object' &&
      entry.token.$value !== null &&
      'lineHeight' in entry.token.$value
    ) {
      const v = entry.token.$value;
      const ff = formatCssLiteralValue(
        'fontFamily',
        v.fontFamily,
        graph.entryByPath,
        true,
        `${entry.token.path}.fontFamily`,
      );
      const fs = formatCssLiteralValue(
        'dimension',
        v.fontSize,
        graph.entryByPath,
        true,
        `${entry.token.path}.fontSize`,
      );
      const fw = formatCssLiteralValue(
        'fontWeight',
        v.fontWeight,
        graph.entryByPath,
        true,
        `${entry.token.path}.fontWeight`,
      );
      const ls = formatCssLiteralValue(
        'dimension',
        v.letterSpacing,
        graph.entryByPath,
        true,
        `${entry.token.path}.letterSpacing`,
      );
      const lh = formatCssLiteralValue(
        'number',
        v.lineHeight,
        graph.entryByPath,
        true,
        `${entry.token.path}.lineHeight`,
      );
      lines.push(`  ${entry.varName}: ${fw} ${fs}/${lh} ${ff};`);
      lines.push(`  ${entry.varName}-family: ${ff};`);
      lines.push(`  ${entry.varName}-size: ${fs};`);
      lines.push(`  ${entry.varName}-weight: ${fw};`);
      lines.push(`  ${entry.varName}-line-height: ${lh};`);
      lines.push(`  ${entry.varName}-letter-spacing: ${ls};`);
      continue;
    }

    const cssVal = formatCssLiteralValue(
      entry.token.$type,
      entry.token.$value,
      graph.entryByPath,
      true,
      entry.token.path,
    );
    lines.push(`  ${entry.varName}: ${cssVal};`);
  }

  // Preserved CSS-only fluid scales from LayoutSystem / BaseArchitecture
  const fluidScales =
    graph.layoutSystem?.responsiveStrategy.responsiveTokens.fluidScales ??
    graph.baseArchitecture?.categories.responsive.fluidScales ??
    [];
  if (fluidScales.length > 0) {
    lines.push('  /* Fluid responsive scales (CSS clamp(), outside DTCG dimension) */');
    for (const f of [...fluidScales].sort((a, b) => a.path.localeCompare(b.path))) {
      const varName = `--${f.path.replace(/\./g, '-').toLowerCase()}`;
      lines.push(`  ${varName}: clamp(${f.min}, ${f.preferred}, ${f.max});`);
    }
  }

  // Preserved non-DTCG native CSS easings (`steps()`, `linear()`) from MotionSystem
  if (graph.motionSystem) {
    const nonDtcg = graph.motionSystem.easingRoles.filter((e) => !e.dtcgCompatible);
    if (nonDtcg.length > 0) {
      lines.push('  /* Non-DTCG CSS easings preserved natively (never flattened to linear) */');
      for (const e of nonDtcg) {
        const varName = `--motion-easing-${e.role.toLowerCase()}`;
        lines.push(`  ${varName}: ${e.cssExpression};`);
        unsupportedRepresentations.push(
          `motion.easing.${e.role} (${e.kind}): kept natively in CSS and $extensions["dev.uiforge"]`,
        );
      }
    }
  }

  lines.push('}');

  // Progressive wide-gamut OKLCH enhancement (sRGB hex baseline remains active everywhere)
  if (oklchOverrides.length > 0) {
    lines.push('', '@supports (color: oklch(0 0 0)) {', '  :root {');
    for (const o of oklchOverrides) {
      lines.push(`    ${o.varName}: ${o.value};`);
    }
    lines.push('  }', '}');
  }

  // Responsive breakpoint adaptations
  const resp =
    graph.layoutSystem?.responsiveStrategy.responsiveTokens ??
    graph.baseArchitecture?.categories.responsive;
  if (resp) {
    const bpMap = new Map(resp.breakpoints.map((b) => [b.name, b.minWidth]));
    const containerMap = new Map(resp.containers.map((c) => [c.name, c]));
    for (const adapt of resp.adaptations) {
      const overrideLines = Object.entries(adapt.overrides)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => {
          const targetEntry = graph.entryByPath.get(k);
          if (!targetEntry) return null;
          const val = formatCssLiteralValue(
            targetEntry.token.$type,
            v,
            graph.entryByPath,
            true,
            `adaptation.${adapt.scopeName}.${k}`,
          );
          return `    ${targetEntry.varName}: ${val};`;
        })
        .filter((l): l is string => l !== null);
      if (overrideLines.length === 0) continue;

      if (adapt.scopeType === 'breakpoint') {
        const minW = bpMap.get(adapt.scopeName);
        if (minW) {
          lines.push(
            '',
            `@media (min-width: ${minW}) {`,
            '  :root {',
            ...overrideLines,
            '  }',
            '}',
          );
        }
      } else {
        const c = containerMap.get(adapt.scopeName);
        if (c) {
          lines.push(
            '',
            `@container ${c.containerName} (min-width: ${c.minInlineSize}) {`,
            `  [data-container-scope="${c.containerName}"] {`,
            ...overrideLines,
            '  }',
            '}',
          );
        }
      }
    }
  }

  // Zero-motion hard safety rule when explicitly prohibited (covers animations, delays, loops, smooth scroll)
  if (graph.zeroMotionEnforced) {
    lines.push(
      '',
      '/* Explicit zero-motion prohibition active: neutralizes CSS animations, delays, loops, and smooth scrolling */',
      ':where(*, *::before, *::after) {',
      '  animation-duration: 0ms !important;',
      '  animation-delay: 0ms !important;',
      '  animation-iteration-count: 1 !important;',
      '  transition-duration: 0ms !important;',
      '  transition-delay: 0ms !important;',
      '  scroll-behavior: auto !important;',
      '}',
    );
  }

  // Reduced-motion & zero-motion enforcement block
  lines.push('', '@media (prefers-reduced-motion: reduce) {', '  :root {');
  if (graph.zeroMotionEnforced) {
    for (const e of graph.entries) {
      if (e.token.$type === 'duration') {
        lines.push(`    ${e.varName}: 0ms;`);
      }
    }
  } else {
    const motionDurs = graph.entries.filter((e) => e.token.$type === 'duration');
    for (const e of motionDurs) {
      const capped =
        e.token.path.endsWith('.instant') ||
        e.token.path.endsWith('.micro') ||
        e.token.path.endsWith('.hover-press')
          ? '0ms'
          : '120ms';
      lines.push(`    ${e.varName}: ${capped};`);
    }
  }
  lines.push('  }', '}');

  const tokensCss = `${lines.join('\n')}\n`;

  // Themes stylesheet — strictly authorized themes ONLY, zero prohibited polarities!
  const themeLines: string[] = [
    `/* UIForge Authorized Theme Definitions — Graph ${graph.canonicalGraphHash.slice(0, 12)} */`,
    `/* Authorized: [${graph.authorizedThemeIds.join(', ')}] | Prohibited: [${graph.prohibitedThemeModes.join(', ') || 'none'}] */`,
    '',
  ];

  const baseTheme = graph.themes.find((t) => t.theme.isBase) ?? graph.themes[0]!;
  themeLines.push(`:root, [data-theme="${baseTheme.theme.themeId}"] {`);
  for (const [semPath, val] of Object.entries(baseTheme.theme.overrides).sort(([a], [b]) =>
    a.localeCompare(b),
  )) {
    const target = graph.entryByPath.get(semPath);
    if (!target) continue;
    const cssVal = formatCssLiteralValue(
      target.token.$type,
      val,
      graph.entryByPath,
      true,
      `theme.${baseTheme.theme.themeId}.${semPath}`,
    );
    themeLines.push(`  ${target.varName}: ${cssVal};`);
  }
  themeLines.push('}');

  const emitComponentRebindings = (overriddenSemPaths: Set<string>, indent: string): string[] => {
    const rebound: string[] = [];
    for (const entry of graph.entries) {
      if (entry.token.tier !== 'component') continue;
      const target = entry.rawAliasTarget;
      if (target && overriddenSemPaths.has(target)) {
        const cssVal = formatCssLiteralValue(
          entry.token.$type,
          entry.token.$value,
          graph.entryByPath,
          true,
          `theme-rebind.${entry.token.path}`,
        );
        rebound.push(`${indent}${entry.varName}: ${cssVal};`);
      }
    }
    return rebound;
  };

  for (const t of graph.themes) {
    if (t.theme.themeId === baseTheme.theme.themeId) continue;
    const overriddenPaths = new Set<string>(Object.keys(t.theme.overrides));
    themeLines.push('', `[data-theme="${t.theme.themeId}"] {`);
    for (const [semPath, val] of Object.entries(t.theme.overrides).sort(([a], [b]) =>
      a.localeCompare(b),
    )) {
      const target = graph.entryByPath.get(semPath);
      if (!target) continue;
      const cssVal = formatCssLiteralValue(
        target.token.$type,
        val,
        graph.entryByPath,
        true,
        `theme.${t.theme.themeId}.${semPath}`,
      );
      themeLines.push(`  ${target.varName}: ${cssVal};`);
    }
    const rebound = emitComponentRebindings(overriddenPaths, '  ');
    if (rebound.length > 0) {
      themeLines.push(
        '  /* Rebind component aliases so nested [data-theme] scopes resolve correctly */',
      );
      themeLines.push(...rebound);
    }
    themeLines.push('}');
  }

  // System preference media query ONLY when explicitly supported AND DARK is authorized
  if (graph.systemPreferenceSupported && !graph.prohibitedThemeModes.includes('DARK')) {
    const darkTheme = graph.themes.find((t) => t.theme.polarity === 'dark');
    if (darkTheme) {
      themeLines.push(
        '',
        '@media (prefers-color-scheme: dark) {',
        `  :root:not([data-theme="${baseTheme.theme.themeId}"]) {`,
      );
      for (const [semPath, val] of Object.entries(darkTheme.theme.overrides).sort(([a], [b]) =>
        a.localeCompare(b),
      )) {
        const target = graph.entryByPath.get(semPath);
        if (!target) continue;
        const cssVal = formatCssLiteralValue(
          target.token.$type,
          val,
          graph.entryByPath,
          true,
          `prefers-color-scheme.dark.${semPath}`,
        );
        themeLines.push(`    ${target.varName}: ${cssVal};`);
      }
      themeLines.push('  }', '}');
    }
  }

  const themesCss = `${themeLines.join('\n')}\n`;

  for (const [label, css] of [
    ['tokens.css', tokensCss],
    ['themes.css', themesCss],
  ] as const) {
    const check = validateGeneratedCss(css, {
      prohibitedThemeModes: graph.prohibitedThemeModes,
      zeroMotionEnforced: graph.zeroMotionEnforced,
    });
    if (!check.valid) {
      throw new UIForgeError({
        code: ErrorCode.ERR_VALIDATION_TOKEN_SYNTAX,
        category: ErrorCategory.VALIDATION,
        message: `Generated ${label} failed CSS validation: ${check.errors.join('; ')}`,
      });
    }
  }

  return { tokensCss, themesCss, warnings, unsupportedRepresentations };
}

/**
 * Validates balanced braces/parens, blocks injection payloads, prevents prohibited
 * theme selectors, and verifies zero-motion duration constraints in emitted CSS.
 */
export function validateGeneratedCss(
  css: string,
  options: {
    prohibitedThemeModes?: ReadonlyArray<'LIGHT' | 'DARK'>;
    zeroMotionEnforced?: boolean;
  } = {},
): CssExportValidationResult {
  const errors: string[] = [];
  let braceDepth = 0;
  let parenDepth = 0;
  let inComment = false;
  let quote: '"' | "'" | null = null;

  for (let i = 0; i < css.length; i++) {
    const ch = css[i]!;
    const next = css[i + 1];
    if (inComment) {
      if (ch === '*' && next === '/') {
        inComment = false;
        i++;
      }
      continue;
    }
    if (quote) {
      if (ch === '\\') {
        i++;
        continue;
      }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '/' && next === '*') {
      inComment = true;
      i++;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === '{') braceDepth++;
    else if (ch === '}') {
      braceDepth--;
      if (braceDepth < 0) errors.push(`Unmatched '}' at offset ${i}.`);
    } else if (ch === '(') parenDepth++;
    else if (ch === ')') {
      parenDepth--;
      if (parenDepth < 0) errors.push(`Unmatched ')' at offset ${i}.`);
    }
  }
  if (inComment) errors.push('Unterminated CSS comment.');
  if (quote) errors.push(`Unterminated CSS string literal (${quote}).`);
  if (braceDepth !== 0) errors.push(`Unbalanced CSS braces (depth=${braceDepth}).`);
  if (parenDepth !== 0) errors.push(`Unbalanced CSS parentheses (depth=${parenDepth}).`);

  const stripped = css.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const pat of CSS_INJECTION_PATTERNS) {
    if (pat.test(stripped)) {
      errors.push(`Forbidden CSS injection pattern detected: ${pat.source}`);
    }
  }

  for (const mode of options.prohibitedThemeModes ?? []) {
    const lower = mode.toLowerCase();
    if (new RegExp(`\\[data-theme=["'][^"']*${lower}[^"']*["']\\]`, 'i').test(stripped)) {
      errors.push(`Prohibited theme selector (${mode}) leaked into emitted CSS.`);
    }
    if (new RegExp(`prefers-color-scheme\\s*:\\s*${lower}\\b`, 'i').test(stripped)) {
      errors.push(`Prohibited prefers-color-scheme: ${lower} leaked into emitted CSS.`);
    }
  }

  if (options.zeroMotionEnforced) {
    const durRe = /--[a-z0-9-]*duration[a-z0-9-]*\s*:\s*([0-9.]+)(ms|s)\b/gi;
    for (const m of stripped.matchAll(durRe)) {
      const val = Number.parseFloat(m[1]!);
      if (Number.isFinite(val) && val > 0) {
        errors.push(`Zero-motion violation in CSS: non-zero duration '${m[0]}'.`);
      }
    }
  }

  return { valid: errors.length === 0, errors };
}
