import type { ComponentDescriptor } from '@uiforge/contracts';
import { TOKEN_PRESETS, defineDescriptor } from '../../shared/catalog-helpers.js';

const footerA11y = (extraChecks: string[] = []) => ({
  nativeElementPreferred: '<footer> with named <nav aria-label="..."> link groups',
  landmarkOrRole: 'contentinfo',
  accessibleNameRequirement:
    'Each grouped link column has a heading or aria-label distinguishing it from header nav.',
  semanticStructure:
    'Use semantic <ul> lists of links; preserve logical reading order on collapse.',
  keyboardInteractions: ['Tab traverses footer links sequentially'],
  focusBehavior: 'Visible focus-visible ring respecting footer surface contrast.',
  screenReaderNotes: 'Single top-level <footer> landmark per page.',
  touchTargetPolicy: 'WCAG 2.2 SC 2.5.8 24x24px AA minimum via vertical padding.',
  reducedMotionBehavior: 'No animation required.',
  responsiveIntegrity: 'Columns collapse cleanly into stacked groups at 320px.',
  epistemicClassification: 'MIXED' as const,
  normativeStandards: ['WCAG 2.2 SC 1.3.1', 'WCAG 2.2 SC 1.4.3', 'WCAG 2.2 SC 2.5.8'],
  requiresRuntimeVerification: [
    'Contrast of muted legal/secondary links (SC 1.4.3)',
    '320px column stacking',
    ...extraChecks,
  ],
});

const noBoilerplateWarning =
  'Do not force newsletter sign-up forms, social-icon walls, or decorative filler into footers where the product does not need them.';

export const FOOTERS_COMPONENTS: ReadonlyArray<ComponentDescriptor> = [
  defineDescriptor({
    id: 'CMP-FOOT-MINIMAL',
    name: 'Minimal Footer',
    description:
      'Single-row understated footer containing copyright/ownership note and strictly necessary legal or utility links.',
    primaryCategory: 'footers',
    family: 'page-footers',
    granularity: 'section',
    semanticPurpose:
      'Closes focused utilities, docs, and minimal sites cleanly without vertical bloat.',
    problemAddressed: 'Avoids oversized boilerplate footers distracting from compact applications.',
    searchTerms: ['minimal footer', 'simple footer', 'compact footer', 'bottom bar'],
    aliases: ['compact-footer', 'single-row-footer'],
    capabilities: ['low-footprint', 'essential-links-only'],
    suitableContexts: ['SaaS apps', 'Documentation', 'Minimalist sites', 'Checkout pages'],
    discouragedContexts: ['Deep retail catalogs needing sitemap groupings'],
    misuseWarnings: [noBoilerplateWarning],
    contentSlots: [
      {
        name: 'copyright',
        description: 'Supplied owner/copyright text.',
        required: true,
        acceptedContent: 'Plain text',
      },
      {
        name: 'links',
        description: 'Essential legal/support links.',
        required: false,
        acceptedContent: 'Link list',
      },
    ],
    variants: [
      { id: 'single-line', label: 'Single Row', purpose: 'Wraps cleanly on narrow screens.' },
    ],
    interactionComplexity: 'LOW',
    interactionStates: [
      { state: 'default', trigger: 'Rendered', visualCue: 'Subtle top hairline divider' },
    ],
    accessibility: footerA11y(['Essential legal/utility links remain distinct at single-row wrap']),
    responsiveBehavior: 'Wraps neatly into two stacked rows on mobile.',
    tokenDependencies: TOKEN_PRESETS.navigation,
    evidenceRefs: ['EVID-A11Y-001'],
    antiPatternRefs: ['ANTI-CNT-003', 'ANTI-COL-001'],
  }),
  defineDescriptor({
    id: 'CMP-FOOT-MULTI-COLUMN',
    name: 'Multi-Column Footer',
    description:
      'Structured footer grouping product, documentation, company, and legal destinations across 2-5 labelled columns.',
    primaryCategory: 'footers',
    secondaryCategories: ['navigation'],
    family: 'page-footers',
    granularity: 'section',
    semanticPurpose: 'Provides secondary discovery sitemap without crowding the top header.',
    problemAddressed: 'Organizes broad website hierarchies clearly at page end.',
    searchTerms: ['multi-column footer', 'sitemap footer', 'columns footer'],
    aliases: ['sitemap-footer'],
    capabilities: ['grouped-link-columns', 'responsive-stack'],
    suitableContexts: ['Marketing websites', 'B2B platforms', 'Developer ecosystems'],
    discouragedContexts: ['Single-page utilities with <6 total destinations'],
    misuseWarnings: [
      noBoilerplateWarning,
      'Never invent placeholder social links pointing to "#".',
    ],
    contentSlots: [
      {
        name: 'columns',
        description: '2-5 titled navigation columns.',
        required: true,
        acceptedContent: 'Heading + <ul> links',
        cardinality: '2-5',
      },
      {
        name: 'legalRow',
        description: 'Optional bottom ownership & policy strip.',
        required: false,
        acceptedContent: 'Text + legal links',
      },
    ],
    variants: [
      {
        id: 'four-column',
        label: 'Balanced Columns',
        purpose: 'Scales cleanly 4→2→1 across breakpoints.',
      },
    ],
    interactionComplexity: 'LOW',
    interactionStates: [
      { state: 'default', trigger: 'Rendered', visualCue: 'Clear column heading contrast' },
    ],
    accessibility: footerA11y(['Distinct aria-label per sitemap column <nav> landmark']),
    responsiveBehavior: 'Reflows from 4 columns → 2 columns → 1 column stack cleanly.',
    tokenDependencies: TOKEN_PRESETS.navigation,
    evidenceRefs: ['EVID-HCI-002', 'EVID-A11Y-001'],
    antiPatternRefs: ['ANTI-CNT-003', 'ANTI-COL-001'],
  }),
  defineDescriptor({
    id: 'CMP-FOOT-CORPORATE',
    name: 'Corporate Footer',
    description:
      'Institutional footer organizing investor/press/governance links, compliance notes (only if verified), offices/contact, and legal disclosures.',
    primaryCategory: 'footers',
    secondaryCategories: ['navigation'],
    family: 'page-footers',
    granularity: 'section',
    semanticPurpose: 'Meets institutional transparency and stakeholder wayfinding needs.',
    problemAddressed:
      'Places regulatory disclosures, governance, and official contacts predictably.',
    searchTerms: ['corporate footer', 'enterprise footer', 'legal disclosure footer'],
    aliases: ['enterprise-footer'],
    capabilities: ['disclosure-block', 'region-selector-optional', 'structured-contacts'],
    suitableContexts: ['Financial institutions', 'Healthcare systems', 'Enterprise corporations'],
    discouragedContexts: ['Casual indie portfolios'],
    misuseWarnings: [
      noBoilerplateWarning,
      'Never fabricate regulatory licenses, NMLS/HIPAA claims, or street addresses.',
    ],
    contentSlots: [
      {
        name: 'groups',
        description: 'Corporate navigation groups.',
        required: true,
        acceptedContent: 'Titled link lists',
      },
      {
        name: 'disclosures',
        description: 'Verified legal/regulatory notice block.',
        required: false,
        acceptedContent: 'Prose',
        fabricationGuard: 'Only supplied legal text.',
      },
    ],
    variants: [
      {
        id: 'institutional',
        label: 'Institutional',
        purpose: 'Structured columns + legible disclosure band.',
      },
    ],
    interactionComplexity: 'LOW',
    interactionStates: [
      {
        state: 'default',
        trigger: 'Rendered',
        visualCue: 'Legible muted disclosure prose meeting AA contrast',
      },
    ],
    accessibility: footerA11y(['Long regulatory disclosure text maintains >= 4.5:1 AA contrast']),
    responsiveBehavior: 'Stacks groups and disclosure prose cleanly.',
    tokenDependencies: TOKEN_PRESETS.navigation,
    evidenceRefs: ['EVID-A11Y-001', 'EVID-TYP-001'],
    antiPatternRefs: ['ANTI-COL-001', 'ANTI-CNT-001'],
  }),
  defineDescriptor({
    id: 'CMP-FOOT-EDITORIAL',
    name: 'Editorial Footer',
    description:
      'Calm publication colophon organizing issue/archive index, editorial masthead/credits, RSS/feed link, and optional reader inquiry.',
    primaryCategory: 'footers',
    family: 'page-footers',
    granularity: 'section',
    semanticPurpose: 'Closes reading experiences with publication voice and archival continuity.',
    problemAddressed:
      'Avoids jarring corporate SaaS footers underneath long-form editorial articles.',
    searchTerms: ['editorial footer', 'colophon', 'magazine footer', 'blog footer'],
    aliases: ['colophon'],
    capabilities: ['colophon-credits', 'archive-links', 'restrained-typography'],
    suitableContexts: ['Editorial publications', 'Journals', 'Design studios', 'Essays'],
    discouragedContexts: ['Dense ecommerce checkout funnels'],
    misuseWarnings: [noBoilerplateWarning],
    contentSlots: [
      {
        name: 'colophon',
        description: 'Publication credits/about note.',
        required: true,
        acceptedContent: 'Short prose',
      },
      {
        name: 'links',
        description: 'Archive, RSS, masthead, contact.',
        required: true,
        acceptedContent: 'Link list',
      },
    ],
    variants: [
      {
        id: 'ruled-colophon',
        label: 'Ruled Colophon',
        purpose: 'Generous negative space with single top hairline.',
      },
    ],
    interactionComplexity: 'LOW',
    interactionStates: [
      { state: 'default', trigger: 'Rendered', visualCue: 'Restrained typographic pacing' },
    ],
    accessibility: footerA11y([
      'Colophon credits and RSS/feed links carry clear descriptive labels',
    ]),
    responsiveBehavior: 'Measure-constrained prose stacks above archive links.',
    tokenDependencies: TOKEN_PRESETS.navigation,
    evidenceRefs: ['EVID-TYP-001'],
    antiPatternRefs: ['ANTI-CNT-003'],
  }),
  defineDescriptor({
    id: 'CMP-FOOT-ECOMMERCE',
    name: 'Ecommerce Footer',
    description:
      'Storefront closing region grouping customer service, shipping/returns, policy links, optional locale/currency switcher, and optional verified newsletter.',
    primaryCategory: 'footers',
    secondaryCategories: ['ecommerce', 'navigation'],
    family: 'page-footers',
    granularity: 'section',
    semanticPurpose:
      'Answers post-browse shopper trust questions (returns, sizing, support) predictably.',
    problemAddressed:
      'Surfaces real policies and customer support pathways at the bottom of catalog pages.',
    searchTerms: ['ecommerce footer', 'shop footer', 'store footer'],
    aliases: ['store-footer'],
    capabilities: ['policy-links', 'optional-locale-currency', 'optional-newsletter'],
    suitableContexts: ['Retail and luxury storefronts'],
    discouragedContexts: ['Internal back-office dashboards'],
    misuseWarnings: [
      noBoilerplateWarning,
      'Do not render fake payment-method badges for unsupported processors.',
    ],
    contentSlots: [
      {
        name: 'serviceLinks',
        description: 'Shipping, returns, sizing, contact links.',
        required: true,
        acceptedContent: 'Grouped link lists',
      },
      {
        name: 'localeControls',
        description: 'Optional currency/region switcher.',
        required: false,
        acceptedContent: 'Native select controls',
      },
    ],
    variants: [
      {
        id: 'service-first',
        label: 'Service First',
        purpose: 'Prioritizes support & return policies cleanly.',
      },
    ],
    interactionComplexity: 'LOW',
    interactionStates: [
      {
        state: 'default',
        trigger: 'Rendered',
        visualCue: 'Clear link separation and high legibility',
      },
    ],
    accessibility: footerA11y([
      'Locale/currency <select> controls carry persistent visible labels',
    ]),
    responsiveBehavior:
      'Reflows link groups cleanly; optional accordion only if mobile height warrants.',
    tokenDependencies: TOKEN_PRESETS.navigation,
    evidenceRefs: ['EVID-A11Y-001'],
    antiPatternRefs: ['ANTI-CNT-003', 'ANTI-COL-001'],
  }),
  defineDescriptor({
    id: 'CMP-FOOT-CONTACT-LEGAL',
    name: 'Contact & Legal Strip',
    description:
      'Dedicated closing utility block uniting direct verified contact details (email, hours, address if public) with Privacy, Terms, and Accessibility Statement links.',
    primaryCategory: 'footers',
    family: 'page-footers',
    granularity: 'pattern',
    semanticPurpose:
      'Ensures compliance, accessibility contact, and legal links stay easy to locate.',
    problemAddressed: 'Standardizes accessible legal & contact disclosure across apps and sites.',
    searchTerms: ['legal footer', 'contact footer', 'privacy terms', 'accessibility statement'],
    aliases: ['legal-bar', 'contact-strip'],
    capabilities: ['accessibility-statement-slot', 'policy-links', 'address-semantics'],
    suitableContexts: ['Healthcare portals', 'Education sites', 'Enterprise & public sites'],
    discouragedContexts: ['Standalone decorative divider sections'],
    misuseWarnings: ['Never fabricate phone numbers, legal entity names, or support hours.'],
    contentSlots: [
      {
        name: 'legalLinks',
        description: 'Privacy, Terms, Accessibility Statement.',
        required: true,
        acceptedContent: 'Anchor links',
      },
      {
        name: 'contact',
        description: 'Optional verified contact address/email.',
        required: false,
        acceptedContent: '<address> content',
        fabricationGuard: 'Only supplied contact details.',
      },
    ],
    variants: [
      {
        id: 'inline-strip',
        label: 'Inline Strip',
        purpose: 'Wraps cleanly beneath primary footer.',
      },
    ],
    interactionComplexity: 'LOW',
    interactionStates: [
      { state: 'default', trigger: 'Rendered', visualCue: 'AA contrast links with clear spacing' },
    ],
    accessibility: footerA11y([
      '<address> contact semantics and visible Accessibility Statement link',
    ]),
    responsiveBehavior: 'Wraps links cleanly on narrow screens.',
    tokenDependencies: TOKEN_PRESETS.navigation,
    evidenceRefs: ['EVID-A11Y-001'],
    antiPatternRefs: ['ANTI-COL-001'],
  }),
];
