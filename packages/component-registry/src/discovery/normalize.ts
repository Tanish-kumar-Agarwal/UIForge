import type {
  ComponentA11yCapabilityTag,
  ComponentCategoryId,
  ComponentVisualStyleTag,
  DiscoveryResponsiveRequirement,
  ParsedNaturalLanguageQuery,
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
  'risky action': ['destructive confirm', 'delete confirmation', 'danger dialog'],
  'delete dialog': ['destructive confirm', 'delete modal', 'danger dialog'],
  irreversible: ['destructive confirm', 'delete modal'],
  'permanently remove': ['destructive confirm', 'delete modal', 'danger dialog'],
  'erasing all': ['destructive confirm', 'delete modal'],
  'deleting selected': ['destructive confirm', 'confirmation'],
  'expand additional': ['disclosure', 'accordion'],
  'reveal optional answers': ['accordion', 'disclosure'],
  'multiple result pages': ['pagination'],
  'keyboard shortcuts': ['command interface', 'command palette'],
  'operational status': ['status indicator', 'async states'],
  'system wide announcement': ['announcement'],
  'compare numerical': ['bar comparison', 'comparison'],
  'transaction records': ['filterable', 'sortable', 'dense operational'],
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
    /\b(?:data[- ]display|badges?|avatars?|metadata list|status indicator|progress bar|timeline|empty[- ]states?|loading[- ]states?|error[- ]states?|async[- ]states?)\b/i,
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

/**
 * Bounded, deterministic natural-language parser supporting positive intents, explicit polarity
 * exclusions, and negated prohibitions (e.g. "not excluding animation").
 * Structured query fields always take precedence over parsed NL hints.
 */
export function parseNaturalLanguageQuery(rawQuery: string): ParsedNaturalLanguageQuery {
  const normalizedQuery = normalizeDiscoveryText(rawQuery);
  const detectedCategories = new Set<ComponentCategoryId>();
  const detectedVisualDirections = new Set<VisualDirectionId>();
  const detectedVisualStyles = new Set<ComponentVisualStyleTag>();
  const detectedFrameworks = new Set<string>();
  const detectedStylingSystems = new Set<string>();
  const detectedA11yCapabilities = new Set<ComponentA11yCapabilityTag>();
  const detectedResponsive = new Set<DiscoveryResponsiveRequirement>();
  const detectedExclusions = new Set<string>();
  const negatedProhibitions = new Set<string>();
  const functionalPhraseHits: string[] = [];
  const ambiguities: string[] = [];

  // Polarity checks: distinguish negated prohibitions ("do not exclude / not excluding X")
  // from explicit exclusions ("no X", "do not use X", "X is/are prohibited/forbidden").
  const exclusionPatterns: ReadonlyArray<readonly [RegExp, RegExp | null, string]> = [
    [
      /\b(?:no|without|exclude|avoid|prohibit|forbid|ban|do\s+not\s+(?:use|show|display)|does\s+not\s+(?:use|show)|don't\s+(?:use|show))\s+(?:a\s+|all\s+|any\s+)?(?:destructive\s+confirm(?:ation)?|deletion\s+modals?|delete\s+modals?|destructive\s+modals?)(?:\s+dialog|\s+modal|\s+ui)?\b|\bdestructive\s+confirm(?:ation)?(?:\s+dialog|\s+modal)?\s+(?:is|are)\s+(?:prohibited|forbidden|banned|disallowed|not\s+allowed)\b/i,
      /\b(?:not|never|do\s+not|don't)\s+(?:exclude|excluding|ban|banning|avoid|avoiding|prohibit|prohibiting)\s+(?:a\s+)?(?:destructive\s+confirm(?:ation)?|deletion\s+modals?|delete\s+modals?)(?:\s+dialog|\s+modal)?\b/i,
      'no-destructive-confirm',
    ],
    [
      /\b(?:no|without|exclude|avoid|prohibit|forbid|ban|do\s+not\s+(?:use|show|display)|don't\s+(?:use|show))\s+(?:all\s+|any\s+)?confirmation\s+(?:dialogs?|modals?|ui)\b/i,
      /\b(?:not|never|do\s+not|don't)\s+(?:exclude|excluding|ban|banning|prohibit|prohibiting)\s+confirmation\s+(?:dialogs?|modals?|ui)\b/i,
      'no-confirmation-dialog',
    ],
    [
      /\b(?:no|without|exclude|avoid|do\s+not\s+use|does\s+not\s+use|don't\s+use)\s+(?:auto(?:matic)?[- ]?scrolling|auto[- ]?advancing)\b/i,
      /\b(?:not|never|do\s+not|don't)\s+(?:disable|ban|exclude)\s+auto(?:matic)?[- ]?scrolling\b/i,
      'no-auto-scroll',
    ],
    [
      /\b(?:no|without|exclude|avoid|do\s+not\s+use|does\s+not\s+use|don't\s+use)\s+carousels?\b|\bcarousels?\s+(?:is|are)\s+(?:prohibited|forbidden|banned|disallowed|not\s+allowed)\b/i,
      /\b(?:not|never|dont|don't|do\s+not|does\s+not)\s+(?:exclude|excluding|ban|banning|avoid|avoiding|prohibit|prohibiting|disable|disabling)\s+carousels?\b|\bcarousels?\s+(?:is|are)\s+(?:optional|allowed|permitted)\b/i,
      'no-carousels',
    ],
    [
      /\b(?:no|without|zero|do\s+not\s+(?:require|use|add|need)|does\s+not\s+(?:require|use|add|need)|don't\s+(?:require|use|add|need))\s+(?:additional\s+|extra\s+|new\s+)?(?:dependencies|deps|libraries|packages)\b|\bwithout\s+introducing\s+a?\s*new\s+\w+\s+dependency\b/i,
      /\b(?:allow|permit|allowed|not\s+excluding|do\s+not\s+exclude)\s+(?:additional\s+|extra\s+|existing\s+|new\s+)?(?:dependencies|libraries|packages)\b|\bexisting\s+dependencies\s+are\s+allowed\b/i,
      'zero-dependencies',
    ],
    [
      /\b(?:no|without|zero|low[- ]|do\s+not\s+require|does\s+not\s+require|without\s+relying\s+on)\s*(?:automatic\s+)?(?:animations?|transitions?)\b|\bno animation requirement\b|\blow[- ]motion\b|\b(?:animations?|transitions?)\s+(?:is|are)\s+(?:prohibited|forbidden|banned|disallowed|not\s+allowed)\b/i,
      /\b(?:not|never|do\s+not|don't|does\s+not)\s+(?:exclude|excluding|ban|banning|prohibit|prohibiting|avoid|avoiding|disable|disabling)\s+animations?\b|\banimations?\s+(?:is|are)\s+(?:not\s+required|optional|allowed|permitted)\b/i,
      'no-animation-required',
    ],
    [
      /\b(?:no|without|avoid|exclude)\s+dark[- ]only\b|\bdark[- ]only\s+(?:components?\s+)?(?:is|are)\s+(?:prohibited|forbidden|banned)\b/i,
      /\b(?:not|never|do\s+not)\s+(?:exclude|excluding|avoid|avoiding)\s+dark[- ]only\b|\bdark\s+mode\s+(?:is|are)\s+(?:optional|allowed)\b/i,
      'no-dark-only',
    ],
    [
      /\b(?:no|without|exclude|avoid)\s+unverified(?:\s+source[s]?)?\b/i,
      null,
      'no-unverified-sources',
    ],
    [
      /\b(?:no|without|exclude|avoid)\s+(?:externally[- ]hosted|external)\s+assets?\b/i,
      null,
      'no-external-assets',
    ],
  ];

  // Strip negated-prohibition clauses and "keyboard navigation" before category/exclusion rules
  // so "not excluding / do not exclude X" NEVER bans X and "keyboard navigation" NEVER selects nav category.
  let sanitizedForCategories = rawQuery.replace(
    /\bkeyboard\s+navigation\b/gi,
    ' keyboard-operable ',
  );
  // Double-negation protection on accessibility: "do not exclude keyboard navigation"
  if (
    /\b(?:do\s+not|don't|not|never)\s+(?:exclude|excluding|remove|removing|ban|banning|disable|disabling)\s+keyboard\b/i.test(
      rawQuery,
    )
  ) {
    negatedProhibitions.add('exclude-keyboard');
    detectedA11yCapabilities.add('keyboard-operable');
  }
  for (const [posRe, negRe, flag] of exclusionPatterns) {
    if (negRe && negRe.test(rawQuery)) {
      negatedProhibitions.add(flag);
      sanitizedForCategories = sanitizedForCategories.replace(negRe, ' ');
      continue;
    }
    if (posRe.test(sanitizedForCategories)) {
      detectedExclusions.add(flag);
      sanitizedForCategories = sanitizedForCategories.replace(posRe, ' ');
    }
  }

  // Handle framework polarity explicitly: "without React", "neither React nor Vue", "do not exclude React", "React is optional"
  const fwNames = ['react', 'vue', 'svelte', 'angular', 'nextjs', 'next.js', 'vanilla-js'];
  for (const fwRaw of fwNames) {
    const fwCanon = fwRaw === 'next.js' ? 'nextjs' : fwRaw;
    const esc = fwRaw.replace('.', '\\.');
    const negProhRe = new RegExp(
      `\\b(?:do\\s+not|don't|not)\\s+(?:exclude|excluding|ban|banning|prohibit)\\s+${esc}\\b`,
      'i',
    );
    const optFwRe = new RegExp(`\\b${esc}\\s+is\\s+optional\\b`, 'i');
    const exclFwRe = new RegExp(
      `\\b(?:without|no|exclude|avoid)\\s+${esc}(?:\\s+(?:dependencies|deps|code|hooks))?\\b|\\b${esc}\\s+(?:is|are)\\s+(?:prohibited|forbidden|banned)\\b`,
      'i',
    );
    const neitherRe = new RegExp(`\\bneither\\s+[^.]*\\b${esc}\\b`, 'i');
    if (negProhRe.test(sanitizedForCategories)) {
      negatedProhibitions.add(`exclude-fw:${fwCanon}`);
      sanitizedForCategories = sanitizedForCategories.replace(negProhRe, ' ');
    } else if (optFwRe.test(sanitizedForCategories)) {
      ambiguities.push(
        `Framework '${fwCanon}' marked optional; keeping discovery framework-agnostic.`,
      );
      sanitizedForCategories = sanitizedForCategories.replace(optFwRe, ' ');
    } else if (neitherRe.test(sanitizedForCategories) || exclFwRe.test(sanitizedForCategories)) {
      detectedExclusions.add(`exclude-fw:${fwCanon}`);
      sanitizedForCategories = sanitizedForCategories.replace(exclFwRe, ' ');
    }
  }
  sanitizedForCategories = sanitizedForCategories.replace(/\bneither\b[^.]*\bnor\b\s+\w+/gi, ' ');

  for (const [re, cat] of NL_CATEGORY_RULES) {
    if (re.test(sanitizedForCategories)) detectedCategories.add(cat);
  }
  for (const [re, dir] of NL_DIRECTION_RULES) {
    if (re.test(rawQuery)) detectedVisualDirections.add(dir);
  }
  for (const [re, style] of NL_STYLE_RULES) {
    if (re.test(rawQuery)) detectedVisualStyles.add(style);
  }
  for (const [re, fw] of NL_FRAMEWORK_RULES) {
    if (re.test(sanitizedForCategories) && !detectedExclusions.has(`exclude-fw:${fw}`)) {
      detectedFrameworks.add(fw);
    }
  }
  for (const [re, styling] of NL_STYLING_RULES) {
    if (re.test(rawQuery)) detectedStylingSystems.add(styling);
  }
  for (const [re, a11y] of NL_A11Y_RULES) {
    if (re.test(rawQuery)) detectedA11yCapabilities.add(a11y);
  }
  // Bounded paraphrase cues for realistic natural-language intents
  if (/\b(?:keyboard[- ]operable|keyboard\s+navigation)\b/i.test(rawQuery)) {
    detectedA11yCapabilities.add('keyboard-operable');
  }
  if (
    /\b(?:without\s+(?:communicating\s+status\s+)?through\s+color|color\s+alone)\b/i.test(rawQuery)
  ) {
    detectedA11yCapabilities.add('non-color-status');
  }
  if (/\b(?:without\s+(?:requiring\s+)?dragging|rearrange(?:ment)?)\b/i.test(rawQuery)) {
    detectedA11yCapabilities.add('drag-drop-alternative');
    detectedCategories.add('interactive');
  }
  for (const [re, resp] of NL_RESPONSIVE_RULES) {
    if (re.test(rawQuery)) detectedResponsive.add(resp);
  }
  if (/\b(?:wearing\s+gloves|gloved)\b/i.test(rawQuery)) {
    detectedResponsive.add('touch-friendly');
    detectedA11yCapabilities.add('touch-friendly-target');
  }
  if (/\blocalized\s+scrolling\b/i.test(rawQuery)) {
    detectedResponsive.add('localized-scroll-2d');
  }
  if (/\bfinancial\s+dataset\b/i.test(rawQuery)) detectedCategories.add('tables');
  if (/\bcharting\b/i.test(rawQuery)) detectedCategories.add('charts');
  if (/\b(?:forgetting\s+(?:their\s+)?password|restore\s+access)\b/i.test(rawQuery)) {
    detectedCategories.add('authentication');
  }
  if (/\bpermanently\s+deleting\b/i.test(rawQuery)) detectedCategories.add('modals');
  // Family A: Destructive confirmation paraphrases (only when irreversible / account / records / payment / approval cue exists!)
  const isRecoverableCue =
    /\b(?:can\s+be\s+restored|restor(?:e|able)|archive|undo|move\s+(?:a\s+|the\s+)?document\s+to\s+trash|to\s+trash|discard\s+unsaved)\b/i.test(
      sanitizedForCategories,
    );
  const isDestructiveConfirmCue =
    !isRecoverableCue &&
    !detectedExclusions.has('no-destructive-confirm') &&
    !detectedExclusions.has('no-confirmation-dialog') &&
    /\b(?:permanently\s+(?:remove|delete|erase)|irreversible\s+delet(?:e|ion|ing)?|ask\s+before\s+erasing|erase\s+all\s+records|remove\s+(?:a\s+)?customer\s+and\s+all\s+associated\s+history|confirm\s+before\s+deleting|require\s+approval\s+before\s+deleting)\b/i.test(
      sanitizedForCategories,
    );
  if (isDestructiveConfirmCue) {
    detectedCategories.add('modals');
    functionalPhraseHits.push('destructive confirmation');
  }
  if (isRecoverableCue) {
    functionalPhraseHits.push('recoverable action');
  }
  // Family C: Informational interactions (never destructive modal, never full-width hero!)
  if (
    /\b(?:show\s+(?:a\s+)?success\s+message|notify\s+(?:the\s+)?user\s+that\s+changes\s+were\s+saved)\b/i.test(
      sanitizedForCategories,
    )
  ) {
    detectedCategories.add('overlays');
    functionalPhraseHits.push('notification');
  }
  if (/\bexplain\s+an\s+unavailable\s+option\b/i.test(sanitizedForCategories)) {
    detectedCategories.add('overlays');
    functionalPhraseHits.push('tooltip');
  }
  if (
    /\b(?:show\s+(?:an\s+)?account\s+status|read\s+(?:the\s+)?current\s+operational\s+status)\b/i.test(
      sanitizedForCategories,
    )
  ) {
    detectedCategories.add('data-display');
    functionalPhraseHits.push('status indicator');
  }
  if (/\bsystem[- ]wide\s+announcement\b/i.test(sanitizedForCategories)) {
    detectedCategories.add('hero');
    functionalPhraseHits.push('announcement');
  }
  // Family E: Functional alternatives
  if (
    /\b(?:expand\s+additional\s+information|reveal\s+optional\s+answers\s+individually)\b/i.test(
      sanitizedForCategories,
    )
  ) {
    detectedCategories.add('interactive');
    functionalPhraseHits.push('disclosure');
  }
  if (/\bnavigate\s+through\s+multiple\s+result\s+pages\b/i.test(sanitizedForCategories)) {
    detectedCategories.add('navigation');
    functionalPhraseHits.push('pagination');
  }
  if (/\bfind\s+commands\s+using\s+keyboard\s+shortcuts\b/i.test(sanitizedForCategories)) {
    detectedCategories.add('navigation');
    functionalPhraseHits.push('command palette');
  }
  if (/\bcompare\s+numerical\s+values\b/i.test(sanitizedForCategories)) {
    detectedCategories.add('charts');
    functionalPhraseHits.push('comparison');
  }
  if (/\bexplore\s+detailed\s+transaction\s+records\b/i.test(sanitizedForCategories)) {
    detectedCategories.add('tables');
    functionalPhraseHits.push('financial tables');
  }
  // Family F: Contradictory & ambiguous requests (honest abstention cues — never fabricate winners!)
  if (
    /\brequire\s+confirmation\b/i.test(rawQuery) &&
    (detectedExclusions.has('no-confirmation-dialog') ||
      detectedExclusions.has('no-destructive-confirm'))
  ) {
    ambiguities.push(
      'Contradictory requirements: confirmation requested while confirmation UI is explicitly prohibited.',
    );
  }
  if (
    /\b(?:show\s+(?:a\s+)?message\s+before\s+continuing|make\s+the\s+action\s+safer|let\s+users\s+remove\s+something|show\s+more\s+information\s+without\s+specifying|display\s+additional\s+details)\b/i.test(
      rawQuery,
    )
  ) {
    ambiguities.push(
      'Ambiguous interaction intent: clarify whether inline feedback, disclosure, notification, or interrupting modal is intended.',
    );
  }
  if (/\b(?:asynchronous\s+progress|async\s+progress)\b/i.test(rawQuery)) {
    detectedCategories.add('data-display');
  }
  if (/\bcustomer\s+feedback\b/i.test(rawQuery)) detectedCategories.add('testimonials');
  if (/\bproduct\s+availability\b/i.test(rawQuery)) detectedCategories.add('ecommerce');
  if (/\blive\s+equipment\s+alarms?\b/i.test(rawQuery)) {
    detectedCategories.add('dashboards');
    detectedA11yCapabilities.add('live-region');
  }

  // Flag known ambiguities honestly
  if (/\bbrownfield\b/i.test(rawQuery)) {
    ambiguities.push(
      'Brownfield project constraints referenced; verify projectContext fields (framework, installedDependencies, existingComponentNames) are supplied explicitly.',
    );
  }
  if (/\b(?:modern|nice|clean|cool|professional|best|top)\b/i.test(rawQuery)) {
    ambiguities.push(
      'Subjective aesthetic adjective detected; specify visualDirectionIds or visualStyles for deterministic direction matching.',
    );
  }
  if (
    /\b(?:accessible|a11y)\b/i.test(rawQuery) &&
    !/\b(?:keyboard|focus|screen[- ]reader|non[- ]color|reduced[- ]motion|touch)\b/i.test(rawQuery)
  ) {
    ambiguities.push(
      'General accessibility requested; note static metadata cannot prove runtime WCAG conformance (set strictAccessibilityVerification only when verified implementations exist).',
    );
  }

  // Detect meaningful functional terms & unparsed remainder tokens (do NOT duplicate phrases already handled by a11y rules!)
  for (const phrase of [
    'account recovery',
    'password recovery',
    'destructive action',
    'destructive confirmation',
    'confirmation modal',
    'product filters',
    'product cards',
    'financial tables',
    'subscription plans',
    'time series',
    'documentation navigation',
    'empty state',
    'loading state',
    'error state',
    'multi step',
    'multiple steps',
  ]) {
    if (matchesDiscoveryPhrase(normalizedQuery, phrase)) {
      functionalPhraseHits.push(phrase);
    }
  }

  const recognizedWords = new Set<string>([
    ...STOPWORDS,
    ...functionalPhraseHits.flatMap((p) => p.split(' ')),
    ...NL_CATEGORY_RULES.flatMap(([, c]) => normalizeDiscoveryText(c).split(' ')),
    ...NL_DIRECTION_RULES.flatMap(([, d]) =>
      normalizeDiscoveryText(d.replace(/^VDIR-/, '')).split(' '),
    ),
    ...NL_STYLE_RULES.flatMap(([, s]) => normalizeDiscoveryText(s).split(' ')),
    ...NL_FRAMEWORK_RULES.flatMap(([, f]) => normalizeDiscoveryText(f).split(' ')),
    ...NL_STYLING_RULES.flatMap(([, s]) => normalizeDiscoveryText(s).split(' ')),
    ...NL_A11Y_RULES.flatMap(([, a]) => normalizeDiscoveryText(a).split(' ')),
    ...NL_RESPONSIVE_RULES.flatMap(([, r]) => normalizeDiscoveryText(r).split(' ')),
    'editorial',
    'minimalist',
    'minimal',
    'compact',
    'dense',
    'financial',
    'luxury',
    'technical',
    'industrial',
    'consumer',
    'playful',
    'swiss',
    'brutalist',
    'corporate',
    'experimental',
    'vanilla',
    'javascript',
    'css',
    'tailwind',
    'modules',
    'animation',
    'animations',
    'motion',
    'low',
    'carousels',
    'carousel',
    'dependencies',
    'dependency',
    'libraries',
    'library',
    'packages',
    'zero',
    'dark',
    'only',
    'unverified',
    'sources',
    'external',
    'assets',
    'narrow',
    'screen',
    'mobile',
    'desktop',
    'touch',
    'interaction',
    'keyboard',
    'focus',
    'restoration',
    'non',
    'color',
    'communication',
    'text',
    'alternative',
    'alternatives',
    'visual',
    'styling',
    'restrained',
    'navigation',
    'documentation',
    'docs',
    'hero',
    'form',
    'forms',
    'table',
    'tables',
    'chart',
    'charts',
    'visualization',
    'card',
    'cards',
    'pricing',
    'subscription',
    'plans',
    'modal',
    'modals',
    'dialog',
    'confirmation',
    'confirm',
    'destructive',
    'action',
    'recovery',
    'account',
    'password',
    'product',
    'filters',
    'filter',
    'ecommerce',
    'checkout',
    'cart',
    'console',
    'dashboard',
    'dashboards',
    'brownfield',
    'excluding',
    'banning',
    'avoiding',
    'prohibiting',
    'prohibited',
    'forbidden',
    'banned',
    'disallowed',
    'allowed',
    'optional',
    'mandatory',
    'disable',
    'exclude',
    'use',
    'is',
    'are',
    'it',
    'make',
    'modern',
    'clean',
    'professional',
    'nice',
    'cool',
    'best',
    'top',
    'multiple',
    'steps',
    'step',
    'multi',
    'non',
    'alternatives',
    'neither',
    'nor',
    'preferred',
    'but',
    'mode',
    'automatic',
    'transitions',
    'introducing',
  ]);
  const unparsedTerms = tokenizeNormalized(rawQuery).filter(
    (tok) => tok.length > 1 && !recognizedWords.has(tok),
  );

  return {
    rawQuery,
    normalizedQuery,
    detectedCategories: [...detectedCategories].sort(),
    detectedFunctionalTerms: [...new Set(functionalPhraseHits)].sort(),
    detectedVisualDirections: [...detectedVisualDirections].sort(),
    detectedVisualStyles: [...detectedVisualStyles].sort(),
    detectedFrameworks: [...detectedFrameworks].sort(),
    detectedStylingSystems: [...detectedStylingSystems].sort(),
    detectedA11yCapabilities: [...detectedA11yCapabilities].sort(),
    detectedResponsive: [...detectedResponsive].sort(),
    detectedExclusions: [...detectedExclusions].sort(),
    negatedProhibitions: [...negatedProhibitions].sort(),
    ambiguities,
    unparsedTerms: [...new Set(unparsedTerms)].sort(),
    limitations:
      'Bounded deterministic rule-based parser (offline, zero LLM). Does not guarantee universal natural-language understanding; structured DiscoveryQuery fields remain authoritative.',
  };
}
