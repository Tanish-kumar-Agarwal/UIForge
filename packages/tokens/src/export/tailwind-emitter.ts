import type { ExportTailwindPolicy, ProjectAnalysisResult } from '@uiforge/contracts';
import type { CanonicalDesignSystemGraph } from './canonical-graph.js';

export type TailwindTargetOption = 'auto' | 'v4' | 'v3' | 'none';

export interface TailwindExportResult {
  policy: ExportTailwindPolicy;
  fileName?: string;
  content?: string;
  warnings: string[];
  unsupportedRepresentations: string[];
}

function detectTailwindVersion(
  pa: ProjectAnalysisResult | undefined,
  explicit: TailwindTargetOption,
): 'v4' | 'v3' | 'none' {
  if (explicit === 'none') return 'none';
  if (explicit === 'v4' || explicit === 'v3') return explicit;
  if (!pa) return 'none';
  const engine = pa.analysis.architecture.styling.primaryEngine;
  if (engine !== 'tailwind') return 'none';
  const tv = pa.analysis.architecture.styling.tailwindVersion;
  if (tv === 'v4') return 'v4';
  if (tv === 'v3') return 'v3';
  return 'none';
}

function slug(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Generates Tailwind v4 CSS-first `@theme` or Tailwind v3 `tailwind.config.js`
 * strictly when Tailwind is detected/requested. Never introduces Tailwind into
 * non-Tailwind projects and never overwrites existing config without authorization.
 */
export function emitTailwindExport(
  graph: CanonicalDesignSystemGraph,
  options: {
    projectAnalysis?: ProjectAnalysisResult;
    tailwindTarget?: TailwindTargetOption;
    allowOverwriteExistingConfig?: boolean;
  } = {},
): TailwindExportResult {
  const warnings: string[] = [];
  const unsupportedRepresentations: string[] = [];
  const detected = detectTailwindVersion(options.projectAnalysis, options.tailwindTarget ?? 'auto');

  if (detected === 'none') {
    return {
      policy: {
        detectedVersion: 'none',
        strategy: 'not-applicable',
        emitted: false,
        preservesExistingConfig: true,
        reason: options.projectAnalysis
          ? `Project styling engine is '${options.projectAnalysis.analysis.architecture.styling.primaryEngine}'; Tailwind export skipped intentionally.`
          : 'No Tailwind project detected or explicitly requested; framework-independent CSS tokens exported instead.',
      },
      warnings,
      unsupportedRepresentations,
    };
  }

  const hasExisting = Boolean(
    options.projectAnalysis?.analysis.architecture.styling.primaryEngine === 'tailwind' &&
    !options.allowOverwriteExistingConfig,
  );
  if (hasExisting) {
    warnings.push(
      'Existing Tailwind project detected: emitted additive integration artifact only; do NOT overwrite existing config without explicit authorization.',
    );
  }

  // Collect canonical utility mappings referencing runtime CSS variables (never self-referential!)
  const colorVars: Array<{ twKey: string; cssRef: string }> = [];
  const fontVars: Array<{ twKey: string; cssRef: string }> = [];
  const spaceVars: Array<{ twKey: string; cssRef: string }> = [];
  const radiusVars: Array<{ twKey: string; cssRef: string }> = [];
  const shadowVars: Array<{ twKey: string; cssRef: string }> = [];
  const easeVars: Array<{ twKey: string; cssRef: string }> = [];

  for (const e of graph.entries) {
    const p = e.token.path;
    if (e.token.$type === 'color' && p.startsWith('semantic.')) {
      colorVars.push({ twKey: slug(p.slice('semantic.'.length)), cssRef: `var(${e.varName})` });
    } else if (e.token.$type === 'fontFamily' && p.startsWith('semantic.typography.')) {
      fontVars.push({
        twKey: slug(p.slice('semantic.typography.'.length).replace(/\.family$/, '')),
        cssRef: `var(${e.varName})`,
      });
    } else if (e.token.$type === 'dimension' && p.startsWith('primitive.space.')) {
      spaceVars.push({
        twKey: slug(p.slice('primitive.space.'.length)),
        cssRef: `var(${e.varName})`,
      });
    } else if (
      e.token.$type === 'dimension' &&
      (p.startsWith('primitive.radius.') || p.startsWith('semantic.radius.'))
    ) {
      radiusVars.push({
        twKey: slug(p.replace(/^(?:primitive|semantic)\.radius\./, '')),
        cssRef: `var(${e.varName})`,
      });
    } else if (e.token.$type === 'shadow') {
      shadowVars.push({
        twKey: slug(p.replace(/^(?:primitive|semantic)\.(?:shadow|elevation)\./, '')),
        cssRef: `var(${e.varName})`,
      });
    } else if (e.token.$type === 'cubicBezier' && p.startsWith('motion.easing.')) {
      easeVars.push({ twKey: slug(p.slice('motion.easing.'.length)), cssRef: `var(${e.varName})` });
    }
  }

  const breakpoints =
    graph.layoutSystem?.responsiveStrategy.responsiveTokens.breakpoints ??
    graph.baseArchitecture?.categories.responsive.breakpoints ??
    [];

  if (graph.motionSystem) {
    for (const e of graph.motionSystem.easingRoles.filter((x) => !x.dtcgCompatible)) {
      easeVars.push({ twKey: slug(e.role), cssRef: `var(--motion-easing-${slug(e.role)})` });
      unsupportedRepresentations.push(
        `Tailwind utility maps '${e.role}' via var(--motion-easing-${slug(e.role)}) referencing native CSS expression.`,
      );
    }
  }

  const darkAuthorized =
    graph.themes.some((t) => t.theme.polarity === 'dark') &&
    !graph.prohibitedThemeModes.includes('DARK');

  if (detected === 'v4') {
    const lines: string[] = [
      `/* UIForge Tailwind CSS v4 Theme Integration — Graph ${graph.canonicalGraphHash.slice(0, 12)} */`,
      '/* Additive file: import AFTER tokens.css and themes.css so runtime var(--...) aliases resolve cleanly. */',
      '@import "tailwindcss";',
    ];
    if (darkAuthorized) {
      lines.push('@custom-variant dark (&:where([data-theme="dark"], [data-theme="dark"] *));');
    }
    lines.push('', '@theme inline {');
    for (const c of colorVars) lines.push(`  --color-${c.twKey}: ${c.cssRef};`);
    for (const f of fontVars) lines.push(`  --font-${f.twKey}: ${f.cssRef};`);
    for (const s of spaceVars) lines.push(`  --spacing-${s.twKey}: ${s.cssRef};`);
    for (const r of radiusVars) lines.push(`  --radius-${r.twKey}: ${r.cssRef};`);
    for (const sh of shadowVars) lines.push(`  --shadow-${sh.twKey}: ${sh.cssRef};`);
    for (const bp of breakpoints) lines.push(`  --breakpoint-${slug(bp.name)}: ${bp.minWidth};`);
    for (const e of easeVars) lines.push(`  --ease-${e.twKey}: ${e.cssRef};`);
    lines.push('}');

    return {
      policy: {
        detectedVersion: 'v4',
        strategy: 'v4-css-first',
        emitted: true,
        preservesExistingConfig: hasExisting,
        reason:
          'Emitted Tailwind CSS v4 @theme inline mapping utility namespaces directly to canonical runtime CSS custom properties (avoids stale intermediate :root snapshots in nested theme scopes).',
      },
      fileName: 'tailwind-theme.css',
      content: `${lines.join('\n')}\n`,
      warnings,
      unsupportedRepresentations,
    };
  }

  // Tailwind v3 JS config (no obsolete v2 keys like purge/variants!)
  const obj = (pairs: ReadonlyArray<{ twKey: string; cssRef: string }>): Record<string, string> =>
    Object.fromEntries(pairs.map((p) => [p.twKey, p.cssRef]));

  const configObj: Record<string, unknown> = {
    ...(darkAuthorized ? { darkMode: ['selector', '[data-theme="dark"]'] } : {}),
    theme: {
      extend: {
        colors: obj(colorVars),
        fontFamily: obj(fontVars),
        spacing: obj(spaceVars),
        borderRadius: obj(radiusVars),
        boxShadow: obj(shadowVars),
        screens: Object.fromEntries(breakpoints.map((b) => [slug(b.name), b.minWidth])),
        transitionTimingFunction: obj(easeVars),
      },
    },
  };

  const content = [
    `/* UIForge Tailwind CSS v3 Integration Preset — Graph ${graph.canonicalGraphHash.slice(0, 12)} */`,
    '/* Additive ESM preset (use module.exports = ... in CommonJS repos without "type": "module"). */',
    `export default ${JSON.stringify(configObj, null, 2)};`,
    '',
  ].join('\n');

  return {
    policy: {
      detectedVersion: 'v3',
      strategy: 'v3-js-config',
      emitted: true,
      preservesExistingConfig: hasExisting,
      reason:
        'Emitted Tailwind CSS v3 theme.extend preset referencing canonical CSS custom properties (no obsolete v2 keys).',
    },
    fileName: 'tailwind.uiforge.config.js',
    content,
    warnings,
    unsupportedRepresentations,
  };
}
