import type { ImplementationPlan } from '@uiforge/contracts';
import type { ExportDesignSystemResult } from '@uiforge/tokens';
import { escapeJsString, escapeTsxText } from './utils.js';

export interface GreenfieldAppCustomization {
  appTitle?: string;
  appTagline?: string;
  designSystemExport?: ExportDesignSystemResult;
}

/**
 * Generates a genuinely distinct, runnable React 19 + TypeScript + CSS-custom-properties
 * frontend application derived directly from the validated ImplementationPlan.
 * Every synthetic record is labeled SYNTHETIC_DEMO — never presented as live production data.
 */
export function generateGreenfieldSourceFiles(
  plan: ImplementationPlan,
  custom: GreenfieldAppCustomization = {},
): Record<string, string> {
  const { archetype, textDirection, themeMode, motionMode, densityMode, contentVolume } =
    plan.targetArchitecture;
  const title = custom.appTitle ?? plan.projectIdentity;
  const tagline =
    custom.appTagline ??
    (archetype === 'OPERATIONAL_DASHBOARD'
      ? 'Operational ledger monitoring with deterministic search, filtering, and recovery states.'
      : archetype === 'TRANSACTIONAL_WORKFLOW'
        ? 'Multi-step request workflow with inline validation, duplicate-submit guard, and recovery.'
        : archetype === 'DOCUMENTATION_SITE'
          ? 'Structured technical reference organized for rapid scanning and direct deep links.'
          : 'Reading-led editorial publication designed for clarity, measure, and calm hierarchy.');

  const files: Record<string, string> = {};

  files['package.json'] = JSON.stringify(
    {
      name:
        title
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '') || 'uiforge-app',
      version: '0.1.0',
      private: true,
      type: 'module',
      scripts: {
        build: 'esbuild src/main.tsx --bundle --format=esm --outfile=dist/bundle.js',
        typecheck: 'tsc --noEmit',
        test: 'node scripts/check.mjs',
      },
      dependencies: {
        react: '^19.2.0',
        'react-dom': '^19.2.0',
      },
      devDependencies: {
        '@types/react': '^19.2.0',
        '@types/react-dom': '^19.2.0',
        esbuild: '^0.28.2',
        typescript: '^5.9.3',
      },
    },
    null,
    2,
  );

  files['tsconfig.json'] = JSON.stringify(
    {
      compilerOptions: {
        target: 'ES2022',
        lib: ['ES2022', 'DOM', 'DOM.Iterable'],
        module: 'ESNext',
        moduleResolution: 'bundler',
        jsx: 'react-jsx',
        strict: true,
        noEmit: true,
        skipLibCheck: true,
        isolatedModules: true,
      },
      include: ['src/**/*'],
    },
    null,
    2,
  );

  files['index.html'] = `<!doctype html>
<html lang="en" dir="${textDirection}" data-theme="${themeMode === 'dark' ? 'dark' : 'light'}" data-motion="${motionMode.toLowerCase()}">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeTsxText(title)}</title>
    <link rel="stylesheet" href="/styles/tokens.css" />
    <link rel="stylesheet" href="/styles/themes.css" />
    <link rel="stylesheet" href="/styles/app.css" />
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/bundle.js"></script>
  </body>
</html>
`;

  // Consume authoritative Phase 09 exported tokens when provided, keeping semantic aliases intact.
  const isDark = themeMode === 'dark';
  const accentLight =
    archetype === 'OPERATIONAL_DASHBOARD'
      ? '#0b5cad'
      : archetype === 'TRANSACTIONAL_WORKFLOW'
        ? '#0f5c4d'
        : archetype === 'DOCUMENTATION_SITE'
          ? '#1e40af'
          : '#6f2d1f';
  const accentDark =
    archetype === 'OPERATIONAL_DASHBOARD'
      ? '#6fb1ff'
      : archetype === 'TRANSACTIONAL_WORKFLOW'
        ? '#60d6b8'
        : archetype === 'DOCUMENTATION_SITE'
          ? '#8ab4ff'
          : '#f0a58e';

  const padScale =
    densityMode === 'COMPACT'
      ? { sm: '0.375rem', md: '0.75rem', lg: '1.125rem', xl: '1.5rem' }
      : densityMode === 'SPACIOUS'
        ? { sm: '0.625rem', md: '1.25rem', lg: '2rem', xl: '3rem' }
        : { sm: '0.5rem', md: '1rem', lg: '1.5rem', xl: '2.25rem' };

  const phase09TokensCss = custom.designSystemExport?.files['tokens.css'];
  const ph09Entries = custom.designSystemExport?.graph.entries ?? [];
  const ph09VarNames = new Set(ph09Entries.map((e) => e.varName));
  const resolvePh09OrFallback = (
    targetVar: string,
    matchRe: RegExp,
    fallback: string,
  ): string | null => {
    // Never overwrite a variable already declared identically in Phase 09 tokens.css!
    if (ph09VarNames.has(targetVar)) return null;
    const hit = ph09Entries.find((e) => matchRe.test(e.varName) || matchRe.test(e.token.path));
    if (hit && hit.varName !== targetVar) {
      return `var(${hit.varName}, ${fallback})`;
    }
    return fallback;
  };
  const emitSemanticLine = (
    targetVar: string,
    matchRe: RegExp,
    fallback: string,
  ): string | null => {
    const val = resolvePh09OrFallback(targetVar, matchRe, fallback);
    return val === null ? null : `  ${targetVar}: ${val};`;
  };
  const semanticLines = [
    emitSemanticLine(
      '--color-surface-canvas',
      /(?:surface[.-]?(?:canvas|page|base|bg)|color[.-]bg)/i,
      isDark ? '#0f1419' : archetype === 'EDITORIAL_WEBSITE' ? '#faf8f4' : '#f6f8fa',
    ),
    emitSemanticLine(
      '--color-surface-elevated',
      /surface[.-]?(?:elevated|card|panel)/i,
      isDark ? '#182028' : '#ffffff',
    ),
    emitSemanticLine(
      '--color-surface-subtle',
      /surface[.-]?(?:subtle|muted|secondary)/i,
      isDark ? '#1f2933' : archetype === 'EDITORIAL_WEBSITE' ? '#f2ede4' : '#edf1f5',
    ),
    emitSemanticLine(
      '--color-text-primary',
      /text[.-]?primary|fg[.-]?primary/i,
      isDark ? '#f0f4f8' : '#14181f',
    ),
    emitSemanticLine(
      '--color-text-muted',
      /text[.-]?(?:muted|secondary)/i,
      isDark ? '#b4c0cc' : '#4a5562',
    ),
    emitSemanticLine(
      '--color-border-subtle',
      /border[.-]?(?:subtle|default|muted)/i,
      isDark ? '#32414f' : '#cbd2d9',
    ),
    emitSemanticLine(
      '--color-accent-primary',
      /(?:accent|brand|interactive)[.-]?primary/i,
      isDark ? accentDark : accentLight,
    ),
    `  --color-accent-contrast: ${isDark ? '#0d1117' : '#ffffff'};`,
    emitSemanticLine('--color-focus-ring', /focus[.-]?ring/i, isDark ? '#9bd0ff' : '#0b4f9c'),
    emitSemanticLine(
      '--color-status-danger',
      /(?:danger|error)[.-]?(?:fg|text|base)?$/i,
      isDark ? '#ff9494' : '#a61b1b',
    ),
    `  --color-status-danger-bg: ${isDark ? '#3b1818' : '#fdecec'};`,
    emitSemanticLine(
      '--color-status-success',
      /success[.-]?(?:fg|text|base)?$/i,
      isDark ? '#7ce8a6' : '#065f46',
    ),
    `  --color-status-success-bg: ${isDark ? '#123124' : '#e6f7f0'};`,
    `  --color-status-warning: ${isDark ? '#f7c948' : '#8a5200'};`,
    emitSemanticLine('--space-sm', /spac(?:e|ing)[.-]?(?:sm|2)$/i, padScale.sm),
    emitSemanticLine('--space-md', /spac(?:e|ing)[.-]?(?:md|4)$/i, padScale.md),
    emitSemanticLine('--space-lg', /spac(?:e|ing)[.-]?(?:lg|6)$/i, padScale.lg),
    emitSemanticLine('--space-xl', /spac(?:e|ing)[.-]?(?:xl|8)$/i, padScale.xl),
    emitSemanticLine(
      '--radius-control',
      /radius[.-]?(?:control|md|base)/i,
      archetype === 'EDITORIAL_WEBSITE' ? '0.25rem' : '0.375rem',
    ),
    emitSemanticLine(
      '--font-body',
      /font[.-]?(?:family[.-]?)?(?:body|sans)$/i,
      archetype === 'EDITORIAL_WEBSITE'
        ? 'Georgia, "Times New Roman", serif'
        : 'system-ui, -apple-system, "Segoe UI", sans-serif',
    ),
    `  --font-mono: ui-monospace, SFMono-Regular, Consolas, monospace;`,
    emitSemanticLine(
      '--font-display',
      /font[.-]?(?:family[.-]?)?(?:display|heading|serif)$/i,
      archetype === 'EDITORIAL_WEBSITE'
        ? 'Georgia, "Times New Roman", serif'
        : 'system-ui, -apple-system, "Segoe UI", sans-serif',
    ),
    `  --measure-reading: 65ch;`,
    `  --motion-duration-standard: ${motionMode === 'ZERO_MOTION' ? '0ms' : '160ms'};`,
  ].filter((l): l is string => l !== null);

  const semanticAliasCss = `/* UIForge Semantic Role Aliases — Plan ${plan.planId} (${plan.planHash.slice(0, 12)}) */
:root {
${semanticLines.join('\n')}
}
`;
  files['src/styles/tokens.css'] = phase09TokensCss
    ? `${phase09TokensCss}\n\n${semanticAliasCss}`
    : semanticAliasCss;

  const phase09ThemesCss = custom.designSystemExport?.files['themes.css'];
  files['src/styles/themes.css'] =
    `${phase09ThemesCss ? `${phase09ThemesCss}\n\n` : ''}[data-theme="dark"] {
  --color-surface-canvas: #0f1419;
  --color-surface-elevated: #182028;
  --color-surface-subtle: #1f2933;
  --color-text-primary: #f0f4f8;
  --color-text-muted: #b4c0cc;
  --color-border-subtle: #32414f;
  --color-accent-primary: ${accentDark};
  --color-accent-contrast: #0d1117;
  --color-focus-ring: #9bd0ff;
  --color-status-danger: #ff9494;
  --color-status-danger-bg: #3b1818;
  --color-status-success: #7ce8a6;
  --color-status-success-bg: #123124;
}

[data-theme="light"] {
  --color-surface-canvas: ${archetype === 'EDITORIAL_WEBSITE' ? '#faf8f4' : '#f6f8fa'};
  --color-surface-elevated: #ffffff;
  --color-surface-subtle: ${archetype === 'EDITORIAL_WEBSITE' ? '#f2ede4' : '#edf1f5'};
  --color-text-primary: #14181f;
  --color-text-muted: #4a5562;
  --color-border-subtle: #cbd2d9;
  --color-accent-primary: ${accentLight};
  --color-accent-contrast: #ffffff;
  --color-focus-ring: #0b4f9c;
  --color-status-danger: #a61b1b;
  --color-status-danger-bg: #fdecec;
  --color-status-success: #065f46;
  --color-status-success-bg: #e6f7f0;
}
`;

  files['src/styles/app.css'] =
    `/* Generated from ImplementationPlan ${plan.planId} — strictly consumes semantic tokens */
*,
*::before,
*::after {
  box-sizing: border-box;
}

html,
body {
  margin: 0;
  padding: 0;
  background-color: var(--color-surface-canvas);
  color: var(--color-text-primary);
  font-family: var(--font-body);
  font-size: 16px;
  line-height: ${archetype === 'EDITORIAL_WEBSITE' ? '1.65' : '1.45'};
}

.skip-link {
  position: absolute;
  inset-inline-start: -9999px;
  top: var(--space-sm);
  background: var(--color-accent-primary);
  color: var(--color-accent-contrast);
  padding: var(--space-sm) var(--space-md);
  border-radius: var(--radius-control);
  z-index: 100;
}

.skip-link:focus {
  inset-inline-start: var(--space-md);
}

:focus-visible {
  outline: 3px solid var(--color-focus-ring);
  outline-offset: 2px;
}

.app-shell {
  min-height: 100vh;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: auto 1fr auto;
}

.app-shell > * {
  min-width: 0;
}

.app-header {
  background-color: var(--color-surface-elevated);
  border-block-end: 1px solid var(--color-border-subtle);
  padding: var(--space-md) var(--space-lg);
}

.header-inner {
  max-width: ${archetype === 'OPERATIONAL_DASHBOARD' ? '82rem' : '68rem'};
  margin-inline: auto;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-md);
  min-width: 0;
}

.brand-link {
  font-family: var(--font-display);
  font-weight: 700;
  font-size: 1.15rem;
  color: var(--color-text-primary);
  text-decoration: none;
}

.primary-nav {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-sm);
  min-width: 0;
}

.nav-link {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  padding-inline: var(--space-md);
  border-radius: var(--radius-control);
  color: var(--color-text-primary);
  text-decoration: none;
  font-family: system-ui, -apple-system, sans-serif;
  font-size: 0.95rem;
  border: 1px solid transparent;
  transition: background-color var(--motion-duration-standard) ease;
}

.nav-link:hover {
  background-color: var(--color-surface-subtle);
}

.nav-link[aria-current="page"] {
  background-color: var(--color-accent-primary);
  color: var(--color-accent-contrast);
  font-weight: 600;
}

.main-content {
  width: 100%;
  min-width: 0;
  max-width: ${archetype === 'OPERATIONAL_DASHBOARD' ? '82rem' : '68rem'};
  margin-inline: auto;
  padding: var(--space-lg);
}

.demo-banner {
  margin-block-end: var(--space-lg);
  padding: var(--space-sm) var(--space-md);
  background-color: var(--color-surface-subtle);
  border-inline-start: 4px solid var(--color-accent-primary);
  color: var(--color-text-primary);
  font-family: system-ui, -apple-system, sans-serif;
  font-size: 0.875rem;
}

h1,
h2,
h3 {
  font-family: var(--font-display);
  color: var(--color-text-primary);
  margin-block-start: 0;
  line-height: 1.25;
}

h1 {
  font-size: clamp(1.6rem, 3vw, 2.3rem);
  margin-block-end: var(--space-sm);
}

.prose {
  max-width: var(--measure-reading);
}

.muted {
  color: var(--color-text-muted);
}

.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  padding-inline: var(--space-md);
  border-radius: var(--radius-control);
  border: 1px solid var(--color-border-subtle);
  background-color: var(--color-surface-elevated);
  color: var(--color-text-primary);
  font-family: system-ui, -apple-system, sans-serif;
  font-size: 0.95rem;
  font-weight: 600;
  text-decoration: none;
  cursor: pointer;
  transition: background-color var(--motion-duration-standard) ease;
}

.btn:hover:not(:disabled) {
  background-color: var(--color-surface-subtle);
}

.btn:disabled {
  opacity: 0.65;
  cursor: not-allowed;
}

.btn-primary {
  background-color: var(--color-accent-primary);
  border-color: var(--color-accent-primary);
  color: var(--color-accent-contrast);
}

.btn-primary:hover:not(:disabled) {
  filter: brightness(0.92);
}

.kpi-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr));
  gap: var(--space-md);
  margin-block: var(--space-lg);
}

.kpi-cell {
  background-color: var(--color-surface-elevated);
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-control);
  padding: var(--space-md);
}

.kpi-value {
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
  font-size: 1.5rem;
  font-weight: 700;
  margin-block: var(--space-sm) 0;
}

.controls-bar {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-md);
  align-items: flex-end;
  margin-block-end: var(--space-md);
}

.field {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  min-width: 0;
  flex: 1 1 12rem;
}

.field label {
  font-family: system-ui, -apple-system, sans-serif;
  font-weight: 600;
  font-size: 0.875rem;
}

.field input,
.field select,
.field textarea {
  min-height: 44px;
  padding: var(--space-sm) var(--space-md);
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-control);
  background-color: var(--color-surface-elevated);
  color: var(--color-text-primary);
  font-family: system-ui, -apple-system, sans-serif;
  font-size: 1rem;
  width: 100%;
}

.field-error {
  color: var(--color-status-danger);
  font-family: system-ui, -apple-system, sans-serif;
  font-size: 0.875rem;
  margin: 0;
}

.table-scroll {
  width: 100%;
  overflow-x: auto;
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-control);
  background-color: var(--color-surface-elevated);
}

table {
  width: 100%;
  border-collapse: collapse;
  font-family: system-ui, -apple-system, sans-serif;
  font-size: 0.9rem;
}

caption {
  caption-side: top;
  text-align: start;
  padding: var(--space-sm) var(--space-md);
  color: var(--color-text-muted);
  font-weight: 600;
  font-size: 0.85rem;
  border-block-end: 1px solid var(--color-border-subtle);
}

th,
td {
  text-align: start;
  padding: var(--space-sm) var(--space-md);
  border-block-end: 1px solid var(--color-border-subtle);
}

th {
  background-color: var(--color-surface-subtle);
  font-weight: 700;
}

.numeric {
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
}

.article-list {
  list-style: none;
  padding: 0;
  margin: 0;
}

.article-item {
  padding-block: var(--space-lg);
  border-block-end: 1px solid var(--color-border-subtle);
}

.article-item a {
  color: var(--color-accent-primary);
  font-weight: 700;
  text-decoration: none;
  padding-inline: 0;
  min-height: auto;
  display: inline;
}

.article-item a:hover {
  text-decoration: underline;
}

.alert-error {
  background-color: var(--color-status-danger-bg);
  color: var(--color-status-danger);
  border: 1px solid var(--color-status-danger);
  border-radius: var(--radius-control);
  padding: var(--space-md);
  margin-block: var(--space-md);
  font-family: system-ui, -apple-system, sans-serif;
}

.alert-success {
  background-color: var(--color-status-success-bg);
  color: var(--color-status-success);
  border: 1px solid var(--color-status-success);
  border-radius: var(--radius-control);
  padding: var(--space-md);
  margin-block: var(--space-md);
  font-family: system-ui, -apple-system, sans-serif;
}

.steps-list {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-sm);
  list-style: none;
  padding: 0;
  margin-block-end: var(--space-lg);
}

.step-item {
  padding: var(--space-sm) var(--space-md);
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-control);
  font-family: system-ui, -apple-system, sans-serif;
  font-size: 0.9rem;
}

.step-item[aria-current="step"] {
  background-color: var(--color-accent-primary);
  color: var(--color-accent-contrast);
  border-color: var(--color-accent-primary);
  font-weight: 700;
}

.dialog-backdrop {
  position: fixed;
  inset: 0;
  background-color: rgba(10, 14, 20, 0.65);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--space-md);
  z-index: 50;
}

.dialog-panel {
  width: min(32rem, 100%);
  background-color: var(--color-surface-elevated);
  color: var(--color-text-primary);
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-control);
  padding: var(--space-lg);
}

.docs-layout {
  display: grid;
  grid-template-columns: minmax(12rem, 16rem) minmax(0, 1fr);
  gap: var(--space-lg);
}

.docs-layout > * {
  min-width: 0;
}

.app-footer {
  border-block-start: 1px solid var(--color-border-subtle);
  padding: var(--space-md) var(--space-lg);
  color: var(--color-text-muted);
  font-family: system-ui, -apple-system, sans-serif;
  font-size: 0.875rem;
}

.footer-inner {
  max-width: ${archetype === 'OPERATIONAL_DASHBOARD' ? '82rem' : '68rem'};
  margin-inline: auto;
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: var(--space-sm);
}

@media (max-width: 720px) {
  .main-content,
  .app-header,
  .app-footer {
    padding-inline: var(--space-md);
  }
  .docs-layout {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    transition-duration: 0ms !important;
    animation-duration: 0ms !important;
  }
}
`;

  const articleCount = contentVolume === 'RICH' ? 5 : contentVolume === 'SMALL' ? 2 : 3;
  files['src/data/demo-data.ts'] = `/**
 * Controlled SYNTHETIC_DEMO data fixture.
 * Never represents live customer metrics, real financial accounts, or production persistence.
 */
export const DATA_ORIGIN = 'SYNTHETIC_DEMO' as const;

export interface DemoArticle {
  slug: string;
  title: string;
  topic: 'Architecture' | 'Typography' | 'Accessibility';
  readMinutes: number;
  excerpt: string;
  body: string[];
}

const ALL_DEMO_ARTICLES: DemoArticle[] = [
  {
    slug: 'semantic-tokens-over-hardcoded-values',
    title: 'Semantic Tokens Over Hardcoded Values',
    topic: 'Architecture',
    readMinutes: 6,
    excerpt: 'Separating meaning from raw hex values lets teams evolve themes without churn.',
    body: [
      'A semantic token names intent — surface, primary text, focus ring — instead of repeating raw literals across stylesheets.',
      'During brownfield adoption, mapping onto existing custom properties protects working pages while preventing drift.',
    ],
  },
  {
    slug: 'comfortable-reading-measure',
    title: 'Designing Comfortable Reading Measure',
    topic: 'Typography',
    readMinutes: 5,
    excerpt: 'Capping body prose around 65 characters preserves rhythm across desktop displays.',
    body: [
      'Line length governs reading stamina more reliably than decorative containers or drop shadows.',
      'Using CSS logical properties keeps measure and navigation symmetrical across LTR and RTL editions.',
    ],
  },
  {
    slug: 'keyboard-first-overlays',
    title: 'Keyboard-First Dialogs and Focus Return',
    topic: 'Accessibility',
    readMinutes: 4,
    excerpt: 'Escape handling and focus restoration prevent disorienting jumps after inspection.',
    body: [
      'Automated scanners catch missing labels, but end-to-end keyboard flows require deterministic focus handoff.',
      'Manual screen-reader verification always remains required beyond automated axe-core checks.',
    ],
  },
  {
    slug: 'progressive-disclosure-in-ops',
    title: 'Progressive Disclosure in Dense Workspaces',
    topic: 'Architecture',
    readMinutes: 5,
    excerpt: 'Keep sortable tables legible by revealing deep metadata inside an accessible drawer.',
    body: [
      'Compressing twenty fields into a single row destroys scannability on narrow laptops.',
      'An inspect dialog preserves table scroll position while allowing keyboard-safe dismissal.',
    ],
  },
  {
    slug: 'logical-properties-for-bidi',
    title: 'CSS Logical Properties for Bidirectional Layouts',
    topic: 'Typography',
    readMinutes: 4,
    excerpt: 'Using inline-start and block-end removes fragile directional overrides.',
    body: [
      'Switching dir from ltr to rtl flips alignment cleanly when rules avoid left and right literals.',
    ],
  },
];

export const DEMO_ARTICLES: DemoArticle[] = ALL_DEMO_ARTICLES.slice(0, ${articleCount});

export interface DemoLedgerRecord {
  id: string;
  account: string;
  category: 'Settlement' | 'Transfer' | 'Adjustment';
  status: 'Completed' | 'Pending' | 'Flagged';
  amountCents: number;
  date: string;
  note: string;
}

export const DEMO_RECORDS: DemoLedgerRecord[] = [
  { id: 'SYN-1001', account: 'Northwind Operations', category: 'Settlement', status: 'Completed', amountCents: 425000, date: '2026-12-01', note: 'Synthetic demo settlement batch.' },
  { id: 'SYN-1002', account: 'Contoso Logistics', category: 'Transfer', status: 'Pending', amountCents: 189500, date: '2026-12-02', note: 'Awaiting simulated review window.' },
  { id: 'SYN-1003', account: 'Fabrikam Clearing', category: 'Adjustment', status: 'Flagged', amountCents: 94000, date: '2026-12-03', note: 'Synthetic variance check item.' },
  { id: 'SYN-1004', account: 'Litware Treasury', category: 'Settlement', status: 'Completed', amountCents: 712000, date: '2026-12-04', note: 'Synthetic periodic settlement.' },
  { id: 'SYN-1005', account: 'Alpine Retail', category: 'Transfer', status: 'Completed', amountCents: 56200, date: '2026-12-05', note: 'Synthetic domestic transfer.' },
  { id: 'SYN-1006', account: 'Beacon Supply', category: 'Adjustment', status: 'Pending', amountCents: 132000, date: '2026-12-06', note: 'Synthetic reconciliation item.' },
];

export interface DemoDocTopic {
  slug: string;
  title: string;
  summary: string;
  code: string;
}

export const DEMO_DOC_TOPICS: DemoDocTopic[] = [
  { slug: 'routing', title: 'History Routing', summary: 'Client-side SPA routing without fake hash placeholders.', code: 'window.history.pushState({}, "", path);' },
  { slug: 'tokens', title: 'Token Mapping', summary: 'Consuming semantic CSS custom properties across themes.', code: 'background: var(--color-surface-canvas);' },
  { slug: 'recovery', title: 'Failure Recovery', summary: 'Explicit inline alerts preserving user input on retry.', code: 'if (simulateFailure) return setStatus("failed");' },
];
`;

  files['src/router.tsx'] = `import * as React from 'react';

export interface RouteMatch {
  pathname: string;
  navigate: (to: string) => void;
}

export function useHistoryRouter(): RouteMatch {
  const [pathname, setPathname] = React.useState<string>(() => window.location.pathname || '/');

  React.useEffect(() => {
    const onPop = () => setPathname(window.location.pathname || '/');
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigate = React.useCallback((to: string) => {
    if (to === window.location.pathname) return;
    window.history.pushState({}, '', to);
    setPathname(to);
    window.scrollTo(0, 0);
    const heading = document.querySelector('main h1') as HTMLElement | null;
    heading?.focus?.();
  }, []);

  return { pathname, navigate };
}

export function NavLink(props: {
  to: string;
  currentPath: string;
  onNavigate: (to: string) => void;
  className?: string;
  children: React.ReactNode;
}) {
  const active =
    props.to === '/'
      ? props.currentPath === '/'
      : props.currentPath === props.to || props.currentPath.startsWith(props.to + '/');

  return (
    <a
      href={props.to}
      className={props.className ?? 'nav-link'}
      aria-current={active ? 'page' : undefined}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
        e.preventDefault();
        props.onNavigate(props.to);
      }}
    >
      {props.children}
    </a>
  );
}
`;

  const baseNavItems =
    archetype === 'OPERATIONAL_DASHBOARD'
      ? [
          { path: '/', label: 'Overview' },
          { path: '/records', label: 'Records' },
          { path: '/reports', label: 'Reports' },
          { path: '/settings', label: 'Settings' },
        ]
      : archetype === 'TRANSACTIONAL_WORKFLOW'
        ? [
            { path: '/', label: 'Overview' },
            { path: '/new', label: 'New Request' },
            { path: '/history', label: 'History' },
            { path: '/help', label: 'Help' },
          ]
        : archetype === 'DOCUMENTATION_SITE'
          ? [
              { path: '/', label: 'Home' },
              { path: '/guides', label: 'Guides' },
              { path: '/reference/routing', label: 'Reference' },
            ]
          : [
              { path: '/', label: 'Home' },
              { path: '/articles', label: 'Articles' },
              { path: '/about', label: 'About' },
              { path: '/contact', label: 'Contact' },
            ];

  const builtInPaths = new Set([
    ...baseNavItems.map((n) => n.path),
    '/articles/:slug',
    '/reference/:topic',
    '/not-found',
  ]);
  const extraPlannedRoutes = plan.requiredRoutes.filter(
    (r) => r.routeKind !== 'NOT_FOUND' && !builtInPaths.has(r.path),
  );
  const labelFromPath = (p: string): string => {
    const seg = p.split('/').filter(Boolean)[0] ?? 'Page';
    return seg.replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  };
  const navItems = [
    ...baseNavItems,
    ...extraPlannedRoutes
      .filter((r) => r.routeKind !== 'PARAMETERIZED')
      .map((r) => ({ path: r.path, label: labelFromPath(r.path) })),
  ];
  const extraRouteBranches = extraPlannedRoutes
    .map((r) => {
      const heading = labelFromPath(r.path);
      if (r.routeKind === 'PARAMETERIZED') {
        const prefix = r.path.split(':')[0]!;
        return `else if (pathname.startsWith(${escapeJsString(prefix)})) { const paramVal = decodeURIComponent(pathname.slice(${prefix.length}) || 'overview'); content = <section className="prose"><p className="muted">Parameterized Route · ${escapeTsxText(r.path)}</p><h1 tabIndex={-1}>${escapeTsxText(heading)}: {paramVal}</h1><p>${escapeTsxText(r.purpose)}</p><p className="muted">Task: ${escapeTsxText(r.userTask)}</p><p><NavLink to="/" currentPath={pathname} onNavigate={navigate}>Return Home</NavLink></p></section>; }`;
      }
      return `else if (pathname === ${escapeJsString(r.path)}) content = <section className="prose"><h1 tabIndex={-1}>${escapeTsxText(heading)}</h1><p>${escapeTsxText(r.purpose)}</p><p className="muted">Task: ${escapeTsxText(r.userTask)}</p><ul>${r.requiredContent.map((c) => `<li>${escapeTsxText(c)}</li>`).join('')}</ul><p><NavLink to="/" currentPath={pathname} onNavigate={navigate}>Return Home</NavLink></p></section>;`;
    })
    .join('\n  ');

  files['src/components/AppShell.tsx'] = `import * as React from 'react';
import { NavLink } from '../router';

export const APP_NAV = ${JSON.stringify(navItems)};

export function AppShell(props: {
  title: string;
  currentPath: string;
  onNavigate: (to: string) => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">Skip to main content</a>
      <header className="app-header">
        <div className="header-inner">
          <NavLink
            to="/"
            currentPath={props.currentPath}
            onNavigate={props.onNavigate}
            className="brand-link"
          >
            {props.title}
          </NavLink>
          <nav className="primary-nav" aria-label="Primary">
            {APP_NAV.map((item) => (
              <NavLink
                key={item.path}
                to={item.path}
                currentPath={props.currentPath}
                onNavigate={props.onNavigate}
              >
                {item.label}
              </NavLink>
            ))}
            <button
              type="button"
              className="btn"
              onClick={props.onToggleTheme}
              aria-label={props.theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme'}
            >
              {props.theme === 'light' ? 'Dark' : 'Light'}
            </button>
          </nav>
        </div>
      </header>
      <main id="main-content" className="main-content" tabIndex={-1}>
        <p className="demo-banner" role="note">
          <strong>SYNTHETIC_DEMO:</strong> Controlled local demonstration fixtures only. No live backend persistence or external transactions occur.
        </p>
        {props.children}
      </main>
      <footer className="app-footer">
        <div className="footer-inner">
          <span>{props.title} — Plan ${plan.planId}</span>
          <span>Direction: ${plan.targetArchitecture.visualDirectionId} · Density: ${densityMode} · Motion: ${motionMode}</span>
        </div>
      </footer>
    </div>
  );
}
`;

  if (archetype === 'OPERATIONAL_DASHBOARD') {
    files['src/components/Features.tsx'] = `import * as React from 'react';
import { DEMO_RECORDS, type DemoLedgerRecord } from '../data/demo-data';

function formatMoney(cents: number): string {
  return '$' + (cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function DashboardOverview(props: { onOpenRecords: () => void }) {
  const total = DEMO_RECORDS.reduce((acc, r) => acc + r.amountCents, 0);
  const flagged = DEMO_RECORDS.filter((r) => r.status === 'Flagged').length;
  const pending = DEMO_RECORDS.filter((r) => r.status === 'Pending').length;
  return (
    <section aria-labelledby="overview-heading">
      <h1 id="overview-heading" tabIndex={-1}>Operational Overview</h1>
      <p className="muted prose">${escapeTsxText(tagline)}</p>
      <div className="kpi-grid">
        <div className="kpi-cell">
          <div className="muted">Demo Volume</div>
          <p className="kpi-value">{formatMoney(total)}</p>
        </div>
        <div className="kpi-cell">
          <div className="muted">Pending Review</div>
          <p className="kpi-value">{pending}</p>
        </div>
        <div className="kpi-cell">
          <div className="muted">Flagged Items</div>
          <p className="kpi-value">{flagged}</p>
        </div>
        <div className="kpi-cell">
          <div className="muted">Total Records</div>
          <p className="kpi-value">{DEMO_RECORDS.length}</p>
        </div>
      </div>
      <button type="button" className="btn btn-primary" onClick={props.onOpenRecords}>
        Inspect Ledger Records
      </button>
    </section>
  );
}

export function RecordsWorkspace() {
  const [query, setQuery] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<'ALL' | DemoLedgerRecord['status']>('ALL');
  const [sortBy, setSortBy] = React.useState<'date-desc' | 'amount-desc' | 'amount-asc'>('date-desc');
  const [loadState, setLoadState] = React.useState<'ready' | 'error'>('ready');
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const triggerRef = React.useRef<HTMLButtonElement | null>(null);
  const closeRef = React.useRef<HTMLButtonElement | null>(null);

  const selected = DEMO_RECORDS.find((r) => r.id === selectedId) ?? null;

  React.useEffect(() => {
    if (!selected) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedId(null);
        triggerRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selected]);

  const rows = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = DEMO_RECORDS.filter((r) => {
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
      if (!q) return true;
      return r.account.toLowerCase().includes(q) || r.id.toLowerCase().includes(q) || r.category.toLowerCase().includes(q);
    });
    return [...filtered].sort((a, b) => {
      if (sortBy === 'amount-desc') return b.amountCents - a.amountCents;
      if (sortBy === 'amount-asc') return a.amountCents - b.amountCents;
      return b.date.localeCompare(a.date);
    });
  }, [query, statusFilter, sortBy]);

  return (
    <section aria-labelledby="records-heading">
      <h1 id="records-heading" tabIndex={-1}>Ledger Records</h1>
      <div className="controls-bar">
        <div className="field">
          <label htmlFor="record-search">Search records</label>
          <input
            id="record-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Account, ID, or category"
          />
        </div>
        <div className="field">
          <label htmlFor="status-filter">Status filter</label>
          <select
            id="status-filter"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | DemoLedgerRecord['status'])}
          >
            <option value="ALL">All statuses</option>
            <option value="Completed">Completed</option>
            <option value="Pending">Pending</option>
            <option value="Flagged">Flagged</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="sort-order">Sort by</label>
          <select
            id="sort-order"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'date-desc' | 'amount-desc' | 'amount-asc')}
          >
            <option value="date-desc">Newest first</option>
            <option value="amount-desc">Amount high to low</option>
            <option value="amount-asc">Amount low to high</option>
          </select>
        </div>
        <button
          type="button"
          className="btn"
          onClick={() => {
            setQuery('');
            setStatusFilter('ALL');
            setSortBy('date-desc');
          }}
        >
          Clear Filters
        </button>
        <button
          type="button"
          className="btn"
          onClick={() => setLoadState('error')}
        >
          Simulate Error
        </button>
      </div>

      {loadState === 'error' ? (
        <div className="alert-error" role="alert">
          <p><strong>Unable to refresh ledger records (simulated deterministic failure).</strong></p>
          <button type="button" className="btn btn-primary" onClick={() => setLoadState('ready')}>
            Retry Load
          </button>
        </div>
      ) : (
        <>
          <p role="status" className="muted">Showing {rows.length} of {DEMO_RECORDS.length} synthetic records.</p>
          {rows.length === 0 ? (
            <div className="kpi-cell">
              <p>No records match the current query and filter.</p>
              <button type="button" className="btn" onClick={() => { setQuery(''); setStatusFilter('ALL'); }}>
                Reset search
              </button>
            </div>
          ) : (
            <div className="table-scroll">
              <table>
                <caption>Synthetic demo ledger entries</caption>
                <thead>
                  <tr>
                    <th scope="col">ID</th>
                    <th scope="col">Account</th>
                    <th scope="col">Category</th>
                    <th scope="col">Status</th>
                    <th scope="col">Amount</th>
                    <th scope="col">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id}>
                      <td className="numeric">{r.id}</td>
                      <td>{r.account}</td>
                      <td>{r.category}</td>
                      <td>{r.status}</td>
                      <td className="numeric">{formatMoney(r.amountCents)}</td>
                      <td>
                        <button
                          type="button"
                          className="btn"
                          onClick={(e) => {
                            triggerRef.current = e.currentTarget;
                            setSelectedId(r.id);
                          }}
                        >
                          Inspect {r.id}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {selected && (
        <div className="dialog-backdrop" role="presentation" onClick={() => { setSelectedId(null); triggerRef.current?.focus(); }}>
          <div
            className="dialog-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="drawer-title"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="drawer-title">Record {selected.id}</h2>
            <p><strong>Account:</strong> {selected.account}</p>
            <p><strong>Category:</strong> {selected.category}</p>
            <p><strong>Status:</strong> {selected.status}</p>
            <p><strong>Amount:</strong> <span className="numeric">{formatMoney(selected.amountCents)}</span></p>
            <p><strong>Date:</strong> {selected.date}</p>
            <p className="muted">{selected.note}</p>
            <button
              ref={closeRef}
              type="button"
              className="btn btn-primary"
              onClick={() => {
                setSelectedId(null);
                triggerRef.current?.focus();
              }}
            >
              Close Detail
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
`;
  } else if (archetype === 'TRANSACTIONAL_WORKFLOW') {
    files['src/components/Features.tsx'] = `import * as React from 'react';

export interface SubmittedReceipt {
  receiptId: string;
  recipient: string;
  amount: string;
  reference: string;
  createdAt: string;
}

export function WorkflowWizard(props: {
  onSubmitted: (receipt: SubmittedReceipt) => void;
}) {
  const [step, setStep] = React.useState<1 | 2 | 3>(1);
  const [recipient, setRecipient] = React.useState('');
  const [amount, setAmount] = React.useState('');
  const [reference, setReference] = React.useState('');
  const [simulateFail, setSimulateFail] = React.useState(false);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [status, setStatus] = React.useState<'idle' | 'pending' | 'failed' | 'confirmed'>('idle');
  const [receipt, setReceipt] = React.useState<SubmittedReceipt | null>(null);
  const inFlightRef = React.useRef(false);
  const errorHeadingRef = React.useRef<HTMLDivElement | null>(null);
  const receiptRef = React.useRef<HTMLHeadingElement | null>(null);

  const validateStep = (targetStep: 1 | 2): boolean => {
    const nextErrors: Record<string, string> = {};
    if (targetStep === 1 && recipient.trim().length < 2) {
      nextErrors.recipient = 'Enter a recipient name of at least 2 characters.';
    }
    if (targetStep === 2) {
      const n = Number(amount);
      if (!amount.trim() || !Number.isFinite(n) || n <= 0) {
        nextErrors.amount = 'Enter a positive numeric amount.';
      }
      if (reference.trim().length < 3) {
        nextErrors.reference = 'Provide a short reference note (minimum 3 characters).';
      }
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      setTimeout(() => errorHeadingRef.current?.focus(), 0);
      return false;
    }
    return true;
  };

  const submitRequest = () => {
    if (inFlightRef.current || status === 'pending') return;
    inFlightRef.current = true;
    setStatus('pending');
    window.setTimeout(() => {
      inFlightRef.current = false;
      if (simulateFail) {
        setStatus('failed');
        setTimeout(() => errorHeadingRef.current?.focus(), 0);
        return;
      }
      const next: SubmittedReceipt = {
        receiptId: 'SYN-RCPT-' + String(Date.now()).slice(-6),
        recipient: recipient.trim(),
        amount: Number(amount).toFixed(2),
        reference: reference.trim(),
        createdAt: new Date().toISOString(),
      };
      setReceipt(next);
      setStatus('confirmed');
      props.onSubmitted(next);
      setTimeout(() => receiptRef.current?.focus(), 0);
    }, 120);
  };

  if (status === 'confirmed' && receipt) {
    return (
      <section aria-labelledby="receipt-heading">
        <h1 id="receipt-heading" ref={receiptRef} tabIndex={-1}>Request Confirmed (SYNTHETIC_DEMO)</h1>
        <div className="alert-success" role="status">
          <p><strong>Receipt ID:</strong> <span className="numeric">{receipt.receiptId}</span></p>
          <p><strong>Recipient:</strong> {receipt.recipient}</p>
          <p><strong>Amount:</strong> <span className="numeric">{receipt.amount}</span></p>
          <p><strong>Reference:</strong> {receipt.reference}</p>
        </div>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => {
            setStep(1);
            setRecipient('');
            setAmount('');
            setReference('');
            setReceipt(null);
            setStatus('idle');
            setSimulateFail(false);
          }}
        >
          Start Another Request
        </button>
      </section>
    );
  }

  return (
    <section aria-labelledby="wizard-heading">
      <h1 id="wizard-heading" tabIndex={-1}>New Request Wizard</h1>
      <ol className="steps-list" aria-label="Progress">
        <li className="step-item" aria-current={step === 1 ? 'step' : undefined}>1. Recipient</li>
        <li className="step-item" aria-current={step === 2 ? 'step' : undefined}>2. Details</li>
        <li className="step-item" aria-current={step === 3 ? 'step' : undefined}>3. Review &amp; Submit</li>
      </ol>

      {Object.keys(errors).length > 0 && (
        <div className="alert-error" role="alert" tabIndex={-1} ref={errorHeadingRef}>
          <strong>Please fix the highlighted fields:</strong>
          <ul>
            {Object.values(errors).map((msg) => <li key={msg}>{msg}</li>)}
          </ul>
        </div>
      )}

      {status === 'failed' && (
        <div className="alert-error" role="alert" tabIndex={-1} ref={errorHeadingRef}>
          <p><strong>Submission failed (simulated deterministic error). Your entered values are preserved.</strong></p>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setSimulateFail(false);
              setStatus('idle');
            }}
          >
            Clear Fault &amp; Retry
          </button>
        </div>
      )}

      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (step === 1 && validateStep(1)) setStep(2);
          else if (step === 2 && validateStep(2)) setStep(3);
          else if (step === 3) submitRequest();
        }}
      >
        {step === 1 && (
          <div className="field">
            <label htmlFor="recipient">Recipient name</label>
            <input
              id="recipient"
              value={recipient}
              onChange={(e) => setRecipient(e.target.value)}
              aria-invalid={Boolean(errors.recipient)}
              aria-describedby={errors.recipient ? 'recipient-error' : undefined}
            />
            {errors.recipient && <p id="recipient-error" className="field-error">{errors.recipient}</p>}
          </div>
        )}

        {step === 2 && (
          <>
            <div className="field">
              <label htmlFor="amount">Amount (USD synthetic)</label>
              <input
                id="amount"
                type="number"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                aria-invalid={Boolean(errors.amount)}
                aria-describedby={errors.amount ? 'amount-error' : undefined}
              />
              {errors.amount && <p id="amount-error" className="field-error">{errors.amount}</p>}
            </div>
            <div className="field">
              <label htmlFor="reference">Reference note</label>
              <input
                id="reference"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                aria-invalid={Boolean(errors.reference)}
                aria-describedby={errors.reference ? 'reference-error' : undefined}
              />
              {errors.reference && <p id="reference-error" className="field-error">{errors.reference}</p>}
            </div>
          </>
        )}

        {step === 3 && (
          <div className="kpi-cell">
            <h2>Review details</h2>
            <p><strong>Recipient:</strong> {recipient}</p>
            <p><strong>Amount:</strong> <span className="numeric">{amount}</span></p>
            <p><strong>Reference:</strong> {reference}</p>
            <label>
              <input
                type="checkbox"
                checked={simulateFail}
                onChange={(e) => setSimulateFail(e.target.checked)}
              />{' '}
              Simulate deterministic backend failure on submit
            </label>
          </div>
        )}

        <div className="controls-bar" style={{ marginBlockStart: 'var(--space-md)' }}>
          {step > 1 && (
            <button type="button" className="btn" onClick={() => setStep((s) => (s === 3 ? 2 : 1))}>
              Back
            </button>
          )}
          <button
            type="submit"
            className="btn btn-primary"
            disabled={status === 'pending'}
            aria-busy={status === 'pending'}
          >
            {status === 'pending' ? 'Submitting...' : step === 3 ? 'Submit Demo Request' : 'Continue'}
          </button>
        </div>
      </form>
    </section>
  );
}
`;
  } else if (archetype === 'DOCUMENTATION_SITE') {
    files['src/components/Features.tsx'] = `import * as React from 'react';
import { DEMO_DOC_TOPICS } from '../data/demo-data';
import { NavLink } from '../router';

export function DocsView(props: { slug: string; currentPath: string; onNavigate: (to: string) => void }) {
  const topic = DEMO_DOC_TOPICS.find((t) => t.slug === props.slug) ?? DEMO_DOC_TOPICS[0]!;
  return (
    <div className="docs-layout">
      <aside aria-label="Documentation topics">
        <h2>Topics</h2>
        <nav className="primary-nav" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
          {DEMO_DOC_TOPICS.map((t) => (
            <NavLink key={t.slug} to={'/reference/' + t.slug} currentPath={props.currentPath} onNavigate={props.onNavigate}>
              {t.title}
            </NavLink>
          ))}
        </nav>
      </aside>
      <article className="prose">
        <h1 tabIndex={-1}>{topic.title}</h1>
        <p className="muted">{topic.summary}</p>
        <pre className="kpi-cell" style={{ fontFamily: 'var(--font-mono)', overflowX: 'auto' }}><code>{topic.code}</code></pre>
      </article>
    </div>
  );
}
`;
  } else {
    files['src/components/Features.tsx'] = `import * as React from 'react';
import { DEMO_ARTICLES, type DemoArticle } from '../data/demo-data';
import { NavLink } from '../router';

export function ArticleIndexView(props: { currentPath: string; onNavigate: (to: string) => void }) {
  const [topic, setTopic] = React.useState<'ALL' | DemoArticle['topic']>('ALL');
  const filtered = DEMO_ARTICLES.filter((a) => topic === 'ALL' || a.topic === topic);

  return (
    <section aria-labelledby="articles-heading">
      <h1 id="articles-heading" tabIndex={-1}>Essays &amp; Notes</h1>
      <div className="controls-bar">
        <div className="field" style={{ maxWidth: '16rem' }}>
          <label htmlFor="topic-select">Filter by topic</label>
          <select id="topic-select" value={topic} onChange={(e) => setTopic(e.target.value as 'ALL' | DemoArticle['topic'])}>
            <option value="ALL">All topics</option>
            <option value="Architecture">Architecture</option>
            <option value="Typography">Typography</option>
            <option value="Accessibility">Accessibility</option>
          </select>
        </div>
      </div>
      <ul className="article-list">
        {filtered.map((a) => (
          <li key={a.slug} className="article-item prose">
            <p className="muted" style={{ margin: 0 }}>{a.topic} · {a.readMinutes} min read</p>
            <h2 style={{ marginBlock: '0.25rem' }}>
              <NavLink to={'/articles/' + a.slug} currentPath={props.currentPath} onNavigate={props.onNavigate} className="article-link">
                {a.title}
              </NavLink>
            </h2>
            <p style={{ marginBlock: 0 }}>{a.excerpt}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function InquiryFormView() {
  const [name, setName] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [message, setMessage] = React.useState('');
  const [error, setError] = React.useState('');
  const [sent, setSent] = React.useState(false);

  return (
    <section aria-labelledby="contact-heading" className="prose">
      <h1 id="contact-heading" tabIndex={-1}>Editorial Inquiry</h1>
      {error && <div className="alert-error" role="alert">{error}</div>}
      {sent && <div className="alert-success" role="status">Inquiry recorded locally (SYNTHETIC_DEMO). No external email was sent.</div>}
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim().length < 2 || !email.includes('@') || message.trim().length < 8) {
            setError('Enter your name, a valid email address, and a message of at least 8 characters.');
            setSent(false);
            return;
          }
          setError('');
          setSent(true);
        }}
      >
        <div className="field">
          <label htmlFor="contact-name">Your name</label>
          <input id="contact-name" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="contact-email">Email address</label>
          <input id="contact-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="contact-message">Message</label>
          <textarea id="contact-message" rows={4} value={message} onChange={(e) => setMessage(e.target.value)} />
        </div>
        <button type="submit" className="btn btn-primary" style={{ marginBlockStart: 'var(--space-md)' }}>
          Send Demo Inquiry
        </button>
      </form>
    </section>
  );
}
`;
  }

  // Root App.tsx tailored to archetype + dynamic planned routes
  const appBody =
    archetype === 'OPERATIONAL_DASHBOARD'
      ? `
  let content: React.ReactNode;
  if (pathname === '/') content = <DashboardOverview onOpenRecords={() => navigate('/records')} />;
  else if (pathname === '/records') content = <RecordsWorkspace />;
  else if (pathname === '/reports') content = <section><h1 tabIndex={-1}>Summary Reports</h1><p className="prose muted">Synthetic reporting summary derived from local fixture data. External CSV/PDF export is not wired in this demo.</p></section>;
  else if (pathname === '/settings') content = <section><h1 tabIndex={-1}>Workspace Preferences</h1><p className="prose">Active theme: <strong>{theme}</strong>. Motion mode: <strong>${motionMode}</strong>. Direction: <strong>${textDirection.toUpperCase()}</strong>.</p><button type="button" className="btn btn-primary" onClick={toggleTheme}>Toggle Theme</button></section>;
  ${extraRouteBranches}
  else content = <section><h1 tabIndex={-1}>Route Not Found</h1><p className="muted">No operational view exists at {pathname}.</p><NavLink to="/" currentPath={pathname} onNavigate={navigate}>Return to Overview</NavLink></section>;`
      : archetype === 'TRANSACTIONAL_WORKFLOW'
        ? `
  const [history, setHistory] = React.useState<SubmittedReceipt[]>([]);
  let content: React.ReactNode;
  if (pathname === '/') content = <section className="prose"><h1 tabIndex={-1}>${escapeTsxText(title)}</h1><p className="muted">${escapeTsxText(tagline)}</p><p><NavLink to="/new" currentPath={pathname} onNavigate={navigate} className="btn btn-primary">Start New Request</NavLink></p></section>;
  else if (pathname === '/new') content = <WorkflowWizard onSubmitted={(r) => setHistory((prev) => [r, ...prev])} />;
  else if (pathname === '/history') content = <section><h1 tabIndex={-1}>Session History</h1>{history.length === 0 ? <p className="muted">No synthetic receipts submitted in this browser session yet.</p> : <ul>{history.map((h) => <li key={h.receiptId}><span className="numeric">{h.receiptId}</span> — {h.recipient} ({h.amount})</li>)}</ul>}</section>;
  else if (pathname === '/help') content = <section className="prose"><h1 tabIndex={-1}>Help &amp; Boundaries</h1><p>This workflow operates solely in local browser memory as a SYNTHETIC_DEMO fixture. No funds move and no external service is contacted.</p></section>;
  ${extraRouteBranches}
  else content = <section><h1 tabIndex={-1}>Route Not Found</h1><NavLink to="/" currentPath={pathname} onNavigate={navigate}>Return to Overview</NavLink></section>;`
        : archetype === 'DOCUMENTATION_SITE'
          ? `
  let content: React.ReactNode;
  if (pathname === '/') content = <section className="prose"><h1 tabIndex={-1}>${escapeTsxText(title)}</h1><p className="muted">${escapeTsxText(tagline)}</p><NavLink to="/reference/routing" currentPath={pathname} onNavigate={navigate} className="btn btn-primary">Open Reference</NavLink></section>;
  else if (pathname === '/guides') content = <section className="prose"><h1 tabIndex={-1}>Implementation Guides</h1><ul>{DEMO_DOC_TOPICS.map((t) => <li key={t.slug}><NavLink to={'/reference/' + t.slug} currentPath={pathname} onNavigate={navigate}>{t.title}</NavLink> — {t.summary}</li>)}</ul></section>;
  else if (pathname.startsWith('/reference/')) content = <DocsView slug={pathname.replace('/reference/', '')} currentPath={pathname} onNavigate={navigate} />;
  ${extraRouteBranches}
  else content = <section><h1 tabIndex={-1}>Route Not Found</h1><NavLink to="/" currentPath={pathname} onNavigate={navigate}>Return Home</NavLink></section>;`
          : `
  let content: React.ReactNode;
  if (pathname === '/') content = <section className="prose"><h1 tabIndex={-1}>${escapeTsxText(title)}</h1><p className="muted">${escapeTsxText(tagline)}</p><p><NavLink to="/articles" currentPath={pathname} onNavigate={navigate} className="btn btn-primary">Browse Essays</NavLink></p><ul className="article-list">{DEMO_ARTICLES.slice(0, 2).map((a) => <li key={a.slug} className="article-item"><h2><NavLink to={'/articles/' + a.slug} currentPath={pathname} onNavigate={navigate} className="article-link">{a.title}</NavLink></h2><p className="muted">{a.excerpt}</p></li>)}</ul></section>;
  else if (pathname === '/articles') content = <ArticleIndexView currentPath={pathname} onNavigate={navigate} />;
  else if (pathname.startsWith('/articles/')) { const slug = pathname.replace('/articles/', ''); const art = DEMO_ARTICLES.find((a) => a.slug === slug); content = art ? <article className="prose"><p className="muted">{art.topic} · {art.readMinutes} min read</p><h1 tabIndex={-1}>{art.title}</h1>{art.body.map((p, i) => <p key={i}>{p}</p>)}<p><NavLink to="/articles" currentPath={pathname} onNavigate={navigate}>Back to all articles</NavLink></p></article> : <section><h1 tabIndex={-1}>Article Not Found</h1><NavLink to="/articles" currentPath={pathname} onNavigate={navigate}>Browse all articles</NavLink></section>; }
  else if (pathname === '/about') content = <section className="prose"><h1 tabIndex={-1}>About</h1><p>This publication demonstrates calm typographic hierarchy and comfortable reading measure using SYNTHETIC_DEMO content.</p></section>;
  else if (pathname === '/contact') content = <InquiryFormView />;
  ${extraRouteBranches}
  else content = <section><h1 tabIndex={-1}>Page Not Found</h1><NavLink to="/" currentPath={pathname} onNavigate={navigate}>Return Home</NavLink></section>;`;

  const imports =
    archetype === 'OPERATIONAL_DASHBOARD'
      ? `import { DashboardOverview, RecordsWorkspace } from './components/Features';`
      : archetype === 'TRANSACTIONAL_WORKFLOW'
        ? `import { WorkflowWizard, type SubmittedReceipt } from './components/Features';`
        : archetype === 'DOCUMENTATION_SITE'
          ? `import { DocsView } from './components/Features';\nimport { DEMO_DOC_TOPICS } from './data/demo-data';`
          : `import { ArticleIndexView, InquiryFormView } from './components/Features';\nimport { DEMO_ARTICLES } from './data/demo-data';`;

  files['src/App.tsx'] = `import * as React from 'react';
import { AppShell } from './components/AppShell';
import { NavLink, useHistoryRouter } from './router';
${imports}

export function App() {
  const { pathname, navigate } = useHistoryRouter();
  const [theme, setTheme] = React.useState<'light' | 'dark'>(${escapeJsString(themeMode === 'dark' ? 'dark' : 'light')});

  React.useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  const toggleTheme = () => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
${appBody}

  return (
    <AppShell
      title=${escapeJsString(title)}
      currentPath={pathname}
      onNavigate={navigate}
      theme={theme}
      onToggleTheme={toggleTheme}
    >
      {content}
    </AppShell>
  );
}
`;

  files['src/main.tsx'] = `import { createRoot } from 'react-dom/client';
import { App } from './App';

const container = document.getElementById('root');
if (!container) {
  throw new Error('Root mount container #root is missing.');
}
createRoot(container).render(<App />);
`;

  files['tests/app.test.ts'] =
    `import { DEMO_ARTICLES, DEMO_RECORDS, DATA_ORIGIN } from '../src/data/demo-data';

export function verifyGeneratedFixtureInvariants(): boolean {
  return DATA_ORIGIN === 'SYNTHETIC_DEMO' && DEMO_ARTICLES.length > 0 && DEMO_RECORDS.length > 0;
}
`;

  files['scripts/check.mjs'] = `import * as fs from 'node:fs';
import * as path from 'node:path';
import assert from 'node:assert/strict';

const root = path.resolve(import.meta.dirname, '..');
const appTsx = fs.readFileSync(path.join(root, 'src/App.tsx'), 'utf8');
const demoData = fs.readFileSync(path.join(root, 'src/data/demo-data.ts'), 'utf8');
const appCss = fs.readFileSync(path.join(root, 'src/styles/app.css'), 'utf8');
assert.ok(demoData.includes("SYNTHETIC_DEMO"), 'Missing SYNTHETIC_DEMO marker');
assert.ok(!appTsx.includes('href="#"'), 'Fake href="#" placeholder detected');
assert.ok(appCss.includes('var(--'), 'Stylesheet must consume semantic CSS variables');
assert.ok(!appCss.includes('overflow-x: hidden'), 'Root overflow-x masking prohibited');
for (const expectedRoute of ${JSON.stringify(navItems.map((n) => n.path))}) {
  assert.ok(
    expectedRoute === '/' || appTsx.includes(expectedRoute),
    'Planned route missing from src/App.tsx: ' + expectedRoute,
  );
}
console.log('Generated app self-check PASSED (' + ${navItems.length} + ' nav routes checked).');
`;

  files['README.md'] = `# ${title}

Generated deterministically by UIForge Phase 13 (Plan \`${plan.planId}\`, hash \`${plan.planHash.slice(0, 16)}\`).

- **Archetype:** \`${archetype}\`
- **Visual Direction:** \`${plan.targetArchitecture.visualDirectionId}\`
- **Text Direction:** \`${textDirection}\`
- **Theme Mode:** \`${themeMode}\`
- **Motion Mode:** \`${motionMode}\`
- **Density Mode:** \`${densityMode}\`
- **Data Origin:** \`SYNTHETIC_DEMO\` (no real backend persistence, auth, or payments)
- **Dependencies:** Declared as semver ranges (\`^19.2.0\`), NOT exact immutable pins.

## Scripts
- \`npm test\` — runs standalone Node check (\`node scripts/check.mjs\`)
- \`npm run typecheck\` — runs \`tsc --noEmit\`
- \`npm run build\` — bundles with \`esbuild\` to \`dist/bundle.js\`

## Verification Limitations
- Automated axe-core checks do not establish full WCAG 2.2 AA conformance; manual review remains \`MANUAL_REVIEW_PENDING\`.
`;

  return files;
}
