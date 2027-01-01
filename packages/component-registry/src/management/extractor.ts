import type {
  EvidenceOriginKind,
  ExtractedImportEvidence,
  ExtractedMetadataEvidence,
  ExtractedPropEvidence,
} from '@uiforge/contracts';
import { deepFreeze } from '../shared/security.js';
import type { SafeNormalizedFile } from './source-security.js';

export const EXTRACTOR_VERSION = '1.0.0';

/**
 * Port separating pure registry extraction logic from optional TypeScript Compiler API execution.
 * Host supplies real `ts` AST adapter (`createTypeScriptAstAdapter`); never uses eval or import().
 */
export interface AstParserPort {
  readonly parserId: string;
  extractFromFiles(args: {
    entryFile: string;
    files: ReadonlyArray<SafeNormalizedFile>;
    frameworkHint?: string;
  }): ExtractedMetadataEvidence;
}

export function countOriginBreakdown(
  props: ReadonlyArray<ExtractedPropEvidence>,
  baseStaticCount: number,
  contradictions: ReadonlyArray<string>,
): Record<EvidenceOriginKind, number> {
  const counts: Record<EvidenceOriginKind, number> = {
    EXPLICIT_DECLARED: 0,
    STATIC_EXTRACTED: baseStaticCount,
    INFERRED: 0,
    USER_PROVIDED: 0,
    RUNTIME_OBSERVED: 0,
    UNKNOWN: 0,
    CONTRADICTORY: contradictions.length,
  };
  for (const p of props) {
    counts[p.origin] = (counts[p.origin] ?? 0) + 1;
  }
  return counts;
}

export function extractStyleSignalsFromCss(files: ReadonlyArray<SafeNormalizedFile>): {
  cssCustomPropsUsed: string[];
  tokenRefsUsed: string[];
  responsiveDeclarations: string[];
  motionDeclarations: string[];
  themeHints: string[];
} {
  const cssVars = new Set<string>();
  const tokenRefs = new Set<string>();
  const responsive = new Set<string>();
  const motion = new Set<string>();
  const themes = new Set<string>();

  for (const f of files) {
    if (f.role !== 'style' && f.role !== 'source' && f.role !== 'entry') continue;
    const text = f.bytes.toString('utf8');
    for (const m of text.matchAll(/var\(\s*(--[a-zA-Z0-9_-]+)/g)) {
      cssVars.add(m[1]!);
    }
    for (const m of text.matchAll(/(?:semantic|component|motion|primitive)\.[a-z0-9.-]+/gi)) {
      tokenRefs.add(m[0]);
    }
    for (const m of text.matchAll(/@(?:media|container)\s*([^{]+)/gi)) {
      responsive.add(`@${m[0].slice(1).split('{')[0]!.trim().slice(0, 80)}`);
    }
    if (/@keyframes\b|transition\s*:|animation\s*:/i.test(text)) {
      if (/prefers-reduced-motion/i.test(text)) motion.add('prefers-reduced-motion-rule');
      if (/@keyframes\b/i.test(text)) motion.add('keyframes');
      if (/transition\s*:/i.test(text)) motion.add('css-transition');
      if (/animation\s*:/i.test(text)) motion.add('css-animation');
    }
    if (/prefers-color-scheme\s*:\s*dark|data-theme\s*=\s*["']dark["']|\.dark\b/i.test(text)) {
      themes.add('dark');
    }
    if (/prefers-color-scheme\s*:\s*light|data-theme\s*=\s*["']light["']|:root\b/i.test(text)) {
      themes.add('light');
    }
  }

  return {
    cssCustomPropsUsed: [...cssVars].sort(),
    tokenRefsUsed: [...tokenRefs].sort(),
    responsiveDeclarations: [...responsive].sort(),
    motionDeclarations: [...motion].sort(),
    themeHints: [...themes].sort(),
  };
}

/**
 * Pure non-executing fallback extractor when no TypeScript Compiler API adapter is supplied,
 * or for unsupported template frameworks (.vue / .svelte) where full TSX AST parsing is invalid.
 */
export function extractMetadataWithoutTsCompiler(args: {
  entryFile: string;
  files: ReadonlyArray<SafeNormalizedFile>;
  frameworkHint?: string;
}): ExtractedMetadataEvidence {
  const entry = args.files.find((f) => f.relativePath === args.entryFile);
  const lower = args.entryFile.toLowerCase();
  const isVue = lower.endsWith('.vue');
  const isSvelte = lower.endsWith('.svelte');
  const styleSignals = extractStyleSignalsFromCss(args.files);

  if (isVue || isSvelte) {
    const text = entry?.bytes.toString('utf8') ?? '';
    const imports: ExtractedImportEvidence[] = [];
    for (const m of text.matchAll(/import\s+(type\s+)?(?:[\s\S]*?)\s+from\s+['"]([^'"]+)['"]/g)) {
      const spec = m[2]!;
      imports.push({
        specifier: spec,
        kind: m[1]
          ? 'type-only'
          : spec.endsWith('.css')
            ? 'css'
            : spec.startsWith('./') || spec.startsWith('../')
              ? 'local'
              : 'runtime',
        importedNames: [],
        sourceFile: args.entryFile,
      });
    }
    return deepFreeze({
      extractionVersion: EXTRACTOR_VERSION,
      parserId: 'bounded-partial-template-scanner',
      status: 'PARTIAL_EXTRACTION',
      framework: isVue ? 'vue' : 'svelte',
      directive: 'unknown',
      namedExports: [],
      reExports: [],
      imports,
      localFileEdges: imports
        .filter((i) => i.kind === 'local')
        .map((i) => i.specifier)
        .filter((s) => !s.startsWith('..') && !s.startsWith('/'))
        .map((s) => s.replace(/^\.\//, '')),
      props: [],
      events: [],
      slots: [],
      controlMode: 'UNKNOWN',
      variants: [],
      ...styleSignals,
      semanticElements: [
        ...new Set(
          [
            ...text.matchAll(
              /<(button|nav|main|header|footer|form|table|dialog|section|article|aside|input|label)\b/gi,
            ),
          ].map((m) => m[1]!.toLowerCase()),
        ),
      ].sort(),
      ariaAttributes: [
        ...new Set([...text.matchAll(/\b(aria-[a-z-]+)\b/gi)].map((m) => m[1]!.toLowerCase())),
      ].sort(),
      unsupportedPatterns: [
        `${isVue ? 'Vue SFC' : 'Svelte'} template/script AST extraction is not fully supported without dedicated compiler; marked PARTIAL_EXTRACTION honestly.`,
      ],
      contradictions: [],
      originBreakdown: countOriginBreakdown([], imports.length, []),
      limitations: [
        'Partial static scan only — no Vue/Svelte compiler executed; props, slots, and types remain unextracted.',
        'Static attributes (aria-*, @media) do not prove runtime accessibility or responsive reflow.',
      ],
    }) as ExtractedMetadataEvidence;
  }

  if (/\.(?:py|rb|go|rs|java|php)$/i.test(lower)) {
    return deepFreeze({
      extractionVersion: EXTRACTOR_VERSION,
      parserId: 'unsupported-format-guard',
      status: 'UNSUPPORTED_FORMAT',
      framework: args.frameworkHint ?? 'unsupported',
      directive: 'unknown',
      namedExports: [],
      reExports: [],
      imports: [],
      localFileEdges: [],
      props: [],
      events: [],
      slots: [],
      controlMode: 'UNKNOWN',
      variants: [],
      ...styleSignals,
      semanticElements: [],
      ariaAttributes: [],
      unsupportedPatterns: [`Unsupported source file format '${args.entryFile}'.`],
      contradictions: [],
      originBreakdown: countOriginBreakdown([], 0, []),
      limitations: ['Unsupported language/format; no code executed and no metadata fabricated.'],
    }) as ExtractedMetadataEvidence;
  }

  // Fallback for JS/TS/JSX/TSX/HTML when TypeScript adapter isn't injected
  const text = entry?.bytes.toString('utf8') ?? '';
  const imports: ExtractedImportEvidence[] = [];
  for (const m of text.matchAll(/import\s+(type\s+)?(?:[\s\S]*?)\s+from\s+['"]([^'"]+)['"]/g)) {
    const spec = m[2]!;
    imports.push({
      specifier: spec,
      kind: m[1]
        ? 'type-only'
        : spec.endsWith('.css')
          ? 'css'
          : spec.startsWith('./') || spec.startsWith('../')
            ? 'local'
            : 'runtime',
      importedNames: [],
      sourceFile: args.entryFile,
    });
  }
  const namedExports = [
    ...new Set(
      [
        ...text.matchAll(
          /export\s+(?:async\s+)?(?:function|const|class|type|interface)\s+([A-Za-z_][A-Za-z0-9_]*)/g,
        ),
      ].map((m) => m[1]!),
    ),
  ].sort();
  const hasDefault = /export\s+default\b/.test(text);
  const semanticElements = [
    ...new Set(
      [
        ...text.matchAll(
          /<(button|nav|main|header|footer|form|table|dialog|section|article|aside|input|select|textarea|label|fieldset|legend|h[1-6])\b/gi,
        ),
      ].map((m) => m[1]!.toLowerCase()),
    ),
  ].sort();
  const ariaAttributes = [
    ...new Set([...text.matchAll(/\b(aria-[a-z-]+|role)\b/gi)].map((m) => m[1]!.toLowerCase())),
  ].sort();
  const directive: ExtractedMetadataEvidence['directive'] = /^\s*['"]use client['"]/.test(text)
    ? 'use client'
    : /^\s*['"]use server['"]/.test(text)
      ? 'use server'
      : 'none';

  return deepFreeze({
    extractionVersion: EXTRACTOR_VERSION,
    parserId: 'regex-fallback-scanner',
    status: lower.endsWith('.html') ? 'PARTIAL_EXTRACTION' : 'PARTIAL_EXTRACTION',
    ...(namedExports[0] ? { componentName: namedExports[0] } : {}),
    framework: args.frameworkHint ?? (lower.endsWith('.html') ? 'html' : 'react'),
    directive,
    ...(hasDefault ? { defaultExport: namedExports[0] ?? 'default' } : {}),
    namedExports,
    reExports: [],
    imports,
    localFileEdges: [],
    props: [],
    events: [],
    slots: [],
    controlMode: 'UNKNOWN',
    variants: [],
    ...styleSignals,
    semanticElements,
    ariaAttributes,
    unsupportedPatterns: [
      'TypeScript Compiler API adapter not supplied; props/types require real AST extraction.',
    ],
    contradictions: [],
    originBreakdown: countOriginBreakdown(
      [],
      imports.length + namedExports.length + semanticElements.length,
      [],
    ),
    limitations: [
      'Fallback scanner provides partial static signals only; inject TypeScript AST adapter for full prop/type/export extraction.',
      'Static ARIA/CSS signals never prove runtime accessibility or responsive behavior.',
    ],
  }) as ExtractedMetadataEvidence;
}

/**
 * Compares user-proposed manifest metadata against statically extracted source evidence
 * and records every contradiction honestly without silently overwriting either side.
 */
export function detectMetadataContradictions(
  extracted: ExtractedMetadataEvidence,
  proposed?: {
    componentName?: string;
    framework?: string;
    requiredProps?: ReadonlyArray<string>;
    zeroDependenciesClaim?: boolean;
    serverSafeClaim?: boolean;
  },
): string[] {
  if (!proposed) return [...extracted.contradictions];
  const out = [...extracted.contradictions];

  if (
    proposed.componentName &&
    ((extracted.componentName && proposed.componentName !== extracted.componentName) ||
      (!extracted.componentName && extracted.namedExports.length > 0)) &&
    !extracted.namedExports.includes(proposed.componentName)
  ) {
    out.push(
      `Proposed componentName '${proposed.componentName}' does not match extracted component/exports [${extracted.namedExports.join(', ') || extracted.componentName}].`,
    );
  }
  if (
    proposed.framework &&
    extracted.framework !== 'unknown' &&
    proposed.framework.trim().toLowerCase() !== extracted.framework.trim().toLowerCase()
  ) {
    out.push(
      `Proposed framework '${proposed.framework}' conflicts with extracted framework '${extracted.framework}'.`,
    );
  }
  if (proposed.serverSafeClaim && extracted.directive === 'use client') {
    out.push(
      `Proposed serverSafeClaim=true contradicts explicit 'use client' directive in source.`,
    );
  }
  if (proposed.zeroDependenciesClaim) {
    const runtimePkgs = extracted.imports.filter(
      (i) => i.kind === 'runtime' && !i.specifier.startsWith('node:'),
    );
    if (runtimePkgs.length > 0) {
      out.push(
        `Proposed zeroDependenciesClaim=true contradicts runtime imports: [${[...new Set(runtimePkgs.map((i) => i.specifier))].join(', ')}].`,
      );
    }
  }
  if (proposed.requiredProps && extracted.props.length > 0) {
    const extractedReq = new Set(extracted.props.filter((p) => p.required).map((p) => p.name));
    const extractedOpt = new Set(extracted.props.filter((p) => !p.required).map((p) => p.name));
    for (const rp of proposed.requiredProps) {
      if (extractedOpt.has(rp)) {
        out.push(`Proposed required prop '${rp}' is optional in extracted AST interface.`);
      } else if (!extractedReq.has(rp)) {
        out.push(`Proposed required prop '${rp}' was not found in extracted AST interface.`);
      }
    }
  }
  return [...new Set(out)];
}
