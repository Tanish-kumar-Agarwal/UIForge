import type {
  ComponentA11yCapabilityTag,
  ComponentCategoryId,
  ComponentVisualStyleTag,
  DiscoveryResponsiveRequirement,
  VisualDirectionId,
} from '@uiforge/contracts';

/**
 * Unicode NFKC + lowercase + punctuation/hyphen normalization.
 * Never broadens exclusions or alters canonical component IDs.
 */
export function normalizeDiscoveryText(input: string): string {
  return input
    .normalize('NFKC')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function tokenizeNormalized(input: string): string[] {
  const norm = normalizeDiscoveryText(input);
  return norm ? norm.split(' ') : [];
}

/**
 * Strict word-boundary token matching:
 * - Short tokens (<=3 chars) and ambiguous common roots ('form', 'nav', 'tab', 'car') require exact token match
 *   to avoid 'car'->'card', 'form'->'platform', 'nav'->'navigate' false positives.
 * - Longer tokens match exact word or explicit word prefix (never infix substring like 'button' inside 'subbutton').
 */
const EXACT_ONLY_TOKENS = new Set([
  'car',
  'form',
  'nav',
  'tab',
  'bar',
  'box',
  'row',
  'api',
  'key',
  'tag',
  'tip',
]);

export function matchesDiscoveryToken(words: ReadonlyArray<string>, token: string): boolean {
  if (!token) return false;
  if (token.length <= 3 || EXACT_ONLY_TOKENS.has(token)) {
    return words.includes(token);
  }
  return words.some((w) => w === token || w.startsWith(token));
}

export function matchesDiscoveryPhrase(
  normalizedHaystack: string,
  normalizedPhrase: string,
): boolean {
  if (!normalizedPhrase) return false;
  return ` ${normalizedHaystack} `.includes(` ${normalizedPhrase} `);
}

/**
 * Bounded curated synonym expansion for common functional intents (deterministic, offline).
 */
export const FUNCTIONAL_SYNONYMS: Readonly<Record<string, ReadonlyArray<string>>> = Object.freeze({
  'account recovery': ['password recovery', 'forgot password', 'reset password'],
  'forgot password': ['password recovery', 'account recovery'],
  'reset password': ['password recovery', 'account recovery'],
  'subscription plans': ['pricing tiers', 'multi tier pricing', 'pricing'],
  subscription: ['pricing', 'plan', 'tier'],
  'time series': ['line series', 'line chart', 'trend chart', 'temporal'],
  destructive: ['delete', 'irreversible', 'danger', 'remove'],
  documentation: ['docs', 'sidebar', 'reference'],
  docs: ['documentation', 'sidebar'],
  confirm: ['confirmation', 'alertdialog', 'destructive'],
  modal: ['dialog', 'alertdialog'],
  dialog: ['modal'],
  toast: ['notification', 'snackbar', 'alert banner'],
  snackbar: ['notification', 'toast'],
  toggle: ['switch'],
  switch: ['toggle'],
  wizard: ['multi step', 'stepped'],
  stepper: ['multi step'],
  'empty state': ['async states', 'zero results', 'no results'],
  'loading state': ['async states', 'skeleton'],
  'error state': ['async states', 'submission state'],
  financial: ['dense operational', 'ledger', 'tabular', 'data grid'],
  'data visualization': ['chart', 'plot', 'graph', 'histogram', 'sparkline'],
  charts: ['chart', 'plot', 'graph', 'line series', 'bar comparison'],
  '2fa': ['mfa', 'multi factor', 'totp'],
  login: ['sign in'],
  signin: ['sign in'],
  signup: ['registration', 'create account'],
  filter: ['filtering', 'facets', 'product filters'],
  filters: ['filtering', 'facets', 'product filters'],
  cmdk: ['command interface', 'command palette'],
  drawer: ['drawer sheet', 'side sheet', 'slide over'],
  lightbox: ['dialog', 'media'],
  kpi: ['metric', 'statistic', 'summary'],
});

export function expandFunctionalSynonyms(phrase: string): string[] {
  const norm = normalizeDiscoveryText(phrase);
  if (!norm) return [];
  const out = new Set<string>([norm]);
  const direct = FUNCTIONAL_SYNONYMS[norm];
  if (direct) {
    for (const s of direct) out.add(normalizeDiscoveryText(s));
  }
  for (const [k, vals] of Object.entries(FUNCTIONAL_SYNONYMS)) {
    if (matchesDiscoveryPhrase(norm, k)) {
      for (const s of vals) out.add(normalizeDiscoveryText(s));
    }
  }
  return [...out];
}

const NL_CATEGORY_RULES: ReadonlyArray<readonly [RegExp, ComponentCategoryId]> = [
  [
    /\b(?:navigation|navbar|sidebar|breadcrumbs?|menu|pagination|command palette|wayfinding|docs nav)\b/i,
    'navigation',
  ],
  [/\b(?:hero|landing banner|opening section)\b/i, 'hero'],
  [
    /\b(?:forms?|inputs?|fieldset|multi[- ]step|wizard|settings|account recovery form|recovery form)\b/i,
    'forms',
  ],
  [/\b(?:tables?|data ?grids?|ledgers?|spreadsheet)\b/i, 'tables'],
  [
    /\b(?:charts?|visualizations?|graphs?|plots?|sparklines?|histograms?|time[- ]series)\b/i,
    'charts',
  ],
  [/\b(?:cards?|product cards?|metric cards?|kpi cards?)\b/i, 'cards'],
  [/\b(?:pricing|subscription plans?|tiers?|billing)\b/i, 'pricing'],
  [/\b(?:testimonials?|quotes?|reviews?|case stud(?:y|ies)|social proof)\b/i, 'testimonials'],
  [/\b(?:dashboards?|consoles?|telemetry|monitoring|admin panel)\b/i, 'dashboards'],
  [
    /\b(?:authentication|sign[- ]?in|log[- ]?in|registration|sign[- ]?up|account recovery|password reset|mfa|2fa|session expiry|verification)\b/i,
    'authentication',
  ],
  [
    /\b(?:ecommerce|e-commerce|shop|storefront|product listing|product detail|product filters?|checkout|shopping cart|variants?)\b/i,
    'ecommerce',
  ],
  [/\b(?:footers?|colophon|legal strip)\b/i, 'footers'],
  [/\b(?:modals?|dialogs?|alertdialog|confirmation modal)\b/i, 'modals'],
  [
    /\b(?:overlays?|tooltips?|popovers?|dropdown menu|context menu|notifications?|toasts?|drawers?|sheets?)\b/i,
    'overlays',
  ],
  [
    /\b(?:data[- ]display|badges?|avatars?|metadata list|status indicator|progress bar|timeline|empty states?|loading states?|error states?|async states?)\b/i,
    'data-display',
  ],
  [
    /\b(?:buttons?|switch(?:es)?|checkbox(?:es)?|radio group|slider|accordion|disclosure|segmented control|carousels?|drag[- ]and[- ]drop|interactive)\b/i,
    'interactive',
  ],
];

const NL_DIRECTION_RULES: ReadonlyArray<readonly [RegExp, VisualDirectionId]> = [
  [/\beditorial\b/i, 'VDIR-EDITORIAL'],
  [/\bminimalist\b/i, 'VDIR-MINIMALIST'],
  [/\bswiss\b/i, 'VDIR-SWISS'],
  [/\bbrutalist\b/i, 'VDIR-BRUTALIST'],
  [/\bcorporate\b/i, 'VDIR-CORPORATE'],
  [/\bluxury\b/i, 'VDIR-LUXURY'],
  [/\btechnical\b/i, 'VDIR-TECHNICAL'],
  [/\bplayful\b/i, 'VDIR-PLAYFUL'],
  [/\bdata[- ]dense\b/i, 'VDIR-DATA-DENSE'],
  [/\bexperimental\b/i, 'VDIR-EXPERIMENTAL'],
  [/\bconsumer[- ]friendly\b/i, 'VDIR-CONSUMER-FRIENDLY'],
  [/\bindustrial\b/i, 'VDIR-INDUSTRIAL'],
];

const NL_STYLE_RULES: ReadonlyArray<readonly [RegExp, ComponentVisualStyleTag]> = [
  [/\bminimal(?:ist)?\b/i, 'minimal'],
  [/\bexpressive\b/i, 'expressive'],
  [/\beditorial\b/i, 'editorial'],
  [/\bgeometric\b/i, 'geometric'],
  [/\bsoft\b/i, 'soft'],
  [/\b(?:high[- ]density|compact|dense)\b/i, 'high-density'],
  [/\b(?:spacious|airy)\b/i, 'spacious'],
  [/\bflat\b/i, 'flat'],
  [/\blayered\b/i, 'layered'],
  [/\bhigh[- ]contrast\b/i, 'high-contrast'],
  [/\basymmetric\b/i, 'asymmetric'],
  [/\brestrained\b/i, 'restrained'],
  [/\bplayful\b/i, 'playful'],
  [/\bstructured\b/i, 'structured'],
];

const NL_FRAMEWORK_RULES: ReadonlyArray<readonly [RegExp, string]> = [
  [/\bnext\.?js\b/i, 'nextjs'],
  [/\breact\b/i, 'react'],
  [/\bvue\b/i, 'vue'],
  [/\bsvelte\b/i, 'svelte'],
  [/\bangular\b/i, 'angular'],
  [/\b(?:vanilla[- ]?(?:js|javascript)|plain javascript|existing javascript)\b/i, 'vanilla-js'],
  [/\bhtml\b/i, 'html'],
];

const NL_STYLING_RULES: ReadonlyArray<readonly [RegExp, string]> = [
  [/\btailwind[- ]?v4\b/i, 'tailwind-v4'],
  [/\btailwind[- ]?v3\b/i, 'tailwind-v3'],
  [/\btailwind\b/i, 'tailwind-v4'],
  [/\bcss[- ]modules\b/i, 'css-modules'],
  [/\b(?:vanilla css|css custom properties|plain css)\b/i, 'css-custom-properties'],
];

const NL_A11Y_RULES: ReadonlyArray<readonly [RegExp, ComponentA11yCapabilityTag]> = [
  [/\b(?:keyboard|a11y|accessible)\b/i, 'keyboard-operable'],
  [/\bfocus restoration\b/i, 'focus-restoration'],
  [/\bfocus trap\b/i, 'modal-focus-trap'],
  [/\bnon[- ]color\b/i, 'non-color-status'],
  [/\b(?:reduced[- ]motion|low[- ]motion)\b/i, 'reduced-motion-safe'],
  [/\b(?:drag[- ]and[- ]drop alternative|keyboard reorder)\b/i, 'drag-drop-alternative'],
  [/\bscreen[- ]reader\b/i, 'accessible-naming'],
  [/\btext alternative(?:s)?\b/i, 'text-alternative'],
  [/\bform error(?:s)?\b/i, 'form-error-identification'],
  [/\btouch(?:[- ]friendly| interaction)?\b/i, 'touch-friendly-target'],
  [/\blive[- ]region\b/i, 'live-region'],
];

const NL_RESPONSIVE_RULES: ReadonlyArray<readonly [RegExp, DiscoveryResponsiveRequirement]> = [
  [/\bmobile(?:[- ]friendly)?\b/i, 'mobile'],
  [/\bdesktop\b/i, 'desktop'],
  [/\b(?:narrow[- ]screen|narrow[- ]container|small[- ]screen)\b/i, 'narrow-container'],
  [/\btouch(?:[- ]friendly|[- ]first| interaction)?\b/i, 'touch-friendly'],
  [/\breflow\b/i, 'reflow'],
  [/\badaptive nav(?:igation)?\b/i, 'adaptive-navigation'],
  [/\brtl\b/i, 'rtl'],
  [/\b(?:2d scroll|horizontal scroll)\b/i, 'localized-scroll-2d'],
  [/\b(?:data[- ]heavy|financial|large dataset)\b/i, 'data-heavy'],
  [/\blarge[- ]screen\b/i, 'large-screen'],
];

const STOPWORDS = new Set([
  'a',
  'an',
  'the',
  'and',
  'or',
  'for',
  'with',
  'without',
  'using',
  'no',
  'not',
  'to',
  'of',
  'in',
  'on',
  'that',
  'this',
  'my',
  'existing',
  'project',
  'app',
  'application',
  'site',
  'website',
  'ui',
  'component',
  'components',
  'require',
  'requires',
  'required',
  'additional',
  'new',
  'extra',
  'compatible',
  'suitable',
  'friendly',
  'support',
  'supporting',
  'long',
  'translated',
  'labels',
  'brand',
  'work',
  'works',
  'do',
  'does',
  'need',
  'must',
  'should',
  'please',
  'find',
  'show',
  'me',
]);
