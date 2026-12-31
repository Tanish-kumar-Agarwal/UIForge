import type { ComponentDescriptor } from '@uiforge/contracts';
import { TOKEN_PRESETS, defineDescriptor } from '../../shared/catalog-helpers.js';

const heroA11y = (extra: string[] = []) => ({
  nativeElementPreferred: '<section aria-labelledby="..."> with single <h1>',
  landmarkOrRole: 'region (when titled)',
  accessibleNameRequirement: 'Primary hero <h1> establishes page topic clearly.',
  semanticStructure:
    'Heading precedes supporting summary and primary/secondary actions in DOM order.',
  keyboardInteractions: ['Tab reaches primary and secondary actions in reading order'],
  focusBehavior: 'Visible focus-visible ring on CTA links/buttons.',
  screenReaderNotes:
    'Decorative hero media carries empty alt=""; informative media carries concise alt text.',
  touchTargetPolicy: 'WCAG 2.2 SC 2.5.8 24x24px AA minimum; 44x44px recommended for hero CTAs.',
  reducedMotionBehavior: 'Disable parallax, entrance slides, and looping background videos.',
  responsiveIntegrity:
    'Maintain readable headline scale and zero horizontal overflow at 320 CSS px.',
  epistemicClassification: 'MIXED' as const,
  normativeStandards: ['WCAG 2.2 SC 1.1.1', 'WCAG 2.2 SC 1.4.3', 'WCAG 2.2 SC 1.4.10'],
  requiresRuntimeVerification: [
    'Rendered text contrast over media/surface',
    '320px headline wrapping',
    ...extra,
  ],
});

export const HERO_COMPONENTS: ReadonlyArray<ComponentDescriptor> = [
  defineDescriptor({
    id: 'CMP-HERO-PRODUCT',
    name: 'Product Hero',
    description:
      'Product-focused opening section pairing concise value proposition, real interface artifact/preview, and clear primary action.',
    primaryCategory: 'hero',
    secondaryCategories: ['interactive'],
    family: 'opening-composition',
    granularity: 'section',
    semanticPurpose:
      'Demonstrates what a software or physical product does immediately above the fold.',
    problemAddressed:
      'Helps evaluators understand product workflow without scrolling past generic slogans.',
    searchTerms: ['product hero', 'saas hero', 'feature hero', 'app preview hero'],
    aliases: ['saas-hero', 'showcase-hero'],
    capabilities: ['value-proposition', 'product-preview-slot', 'primary-secondary-cta'],
    suitableContexts: ['SaaS landing pages', 'Developer tools', 'Desktop/mobile app pages'],
    discouragedContexts: [
      'Operational dashboards or docs pages where immediate workspace access matters',
    ],
    misuseWarnings: [
      'Avoid oversized centered gradient headlines with generic SaaS copy (ANTI-LAY-004, ANTI-CNT-001).',
      'Never use fabricated dashboard screenshots presenting invented customer metrics as real data.',
    ],
    recommendedVisualDirections: [
      'VDIR-SWISS',
      'VDIR-TECHNICAL',
      'VDIR-MINIMALIST',
      'VDIR-CORPORATE',
      'VDIR-CONSUMER-FRIENDLY',
      'VDIR-DATA-DENSE',
    ],
    directionAdaptationNotes:
      'Functionally compatible with all 12 visual directions. Can align start or split asymmetrically; never forces centered gradient text.',
    contentSlots: [
      {
        name: 'headline',
        description: 'Concrete product outcome headline (<h1>).',
        required: true,
        acceptedContent: 'Short plain-language headline',
      },
      {
        name: 'summary',
        description: 'Clarifying 1-2 sentence explanation.',
        required: true,
        acceptedContent: 'Prose summary',
      },
      {
        name: 'actions',
        description: 'Primary CTA and optional lower-emphasis secondary action.',
        required: true,
        acceptedContent: '1-2 buttons/links',
        cardinality: '1-2',
      },
      {
        name: 'productVisual',
        description: 'Real interface preview or diagram with explicit aspect ratio.',
        required: false,
        acceptedContent: 'Image/video/live preview',
      },
    ],
    variants: [
      {
        id: 'aligned-start',
        label: 'Start-Aligned',
        purpose: 'Editorial/technical clarity without centered cliche.',
      },
      {
        id: 'stacked-preview',
        label: 'Stacked Preview',
        purpose: 'Full-width interface artifact beneath concise copy.',
      },
    ],
    interactionComplexity: 'LOW',
    interactionStates: [
      {
        state: 'default',
        trigger: 'Page load',
        visualCue: 'Static legible hierarchy without gating scroll',
      },
      {
        state: 'cta-focus',
        trigger: 'Keyboard Tab',
        visualCue: 'Dual-ring/outline focus indicator',
      },
    ],
    compositionRelations: [
      {
        targetId: 'CMP-INT-BUTTON',
        relation: 'contains',
        required: true,
        notes: 'Primary/secondary CTA controls.',
      },
    ],
    accessibility: heroA11y(['Image aspect ratio prevents CLS']),
    responsiveBehavior:
      'Stacks preview cleanly below copy on narrow screens while keeping CTA visible early.',
    tokenDependencies: TOKEN_PRESETS.hero,
    evidenceRefs: ['EVID-HCI-001', 'EVID-A11Y-001'],
    antiPatternRefs: ['ANTI-LAY-004', 'ANTI-COM-003', 'ANTI-CNT-001'],
    externalReferenceIds: ['OS-LAYT-03'],
  }),
  defineDescriptor({
    id: 'CMP-HERO-EDITORIAL',
    name: 'Editorial Hero',
    description:
      'Typography-led masthead or article opener prioritizing headline cadence, kicker/category, byline, and reading measure over promotional CTAs.',
    primaryCategory: 'hero',
    secondaryCategories: ['data-display'],
    family: 'opening-composition',
    granularity: 'section',
    semanticPurpose:
      'Establishes voice, authorship, and subject framing for reading-first publications.',
    problemAddressed:
      'Gives essays, research reports, and editorial features dignified hierarchy without marketing clutter.',
    searchTerms: ['editorial hero', 'article header', 'masthead', 'publication opener'],
    aliases: ['article-hero', 'story-opener'],
    capabilities: ['typographic-hierarchy', 'byline-metadata', 'reading-measure-alignment'],
    suitableContexts: [
      'Editorial publications',
      'Blogs & essays',
      'Case studies',
      'Research reports',
    ],
    discouragedContexts: ['Checkout flows', 'Dense monitoring consoles'],
    misuseWarnings: [
      'Never inject aggressive sales CTA buttons into reading-first editorial openers.',
    ],
    recommendedVisualDirections: [
      'VDIR-EDITORIAL',
      'VDIR-SWISS',
      'VDIR-MINIMALIST',
      'VDIR-LUXURY',
      'VDIR-BRUTALIST',
    ],
    directionAdaptationNotes:
      'Functionally compatible with all 12 visual directions — including data-dense products with editorial landing or release pages. Relies on Phase 09.2 serif/display pairing, fluid measure, and generous negative space.',
    contentSlots: [
      {
        name: 'headline',
        description: 'Article or issue title (<h1>).',
        required: true,
        acceptedContent: 'Editorial headline',
      },
      {
        name: 'deck',
        description: 'Optional standfirst summary.',
        required: false,
        acceptedContent: '1-2 concise sentences',
      },
      {
        name: 'meta',
        description: 'Author, publication date, or section label.',
        required: false,
        acceptedContent: 'Metadata row',
        fabricationGuard: 'Only supplied author/date metadata.',
      },
      {
        name: 'leadMedia',
        description: 'Optional caption-paired lead photograph or illustration.',
        required: false,
        acceptedContent: 'Figure + figcaption',
      },
    ],
    variants: [
      {
        id: 'type-only',
        label: 'Typography Only',
        purpose: 'Pure typographic masthead with zero media.',
      },
      {
        id: 'figure-below',
        label: 'Headline + Figure',
        purpose: 'Headline and deck followed by captioned photography.',
      },
    ],
    interactionComplexity: 'LOW',
    interactionStates: [
      {
        state: 'default',
        trigger: 'Page load',
        visualCue: 'Measure-constrained high-contrast prose',
      },
    ],
    compositionRelations: [
      {
        targetId: 'CMP-DATA-METADATA-LIST',
        relation: 'optional-child',
        required: false,
        notes: 'Author, date, reading time.',
      },
    ],
    accessibility: heroA11y([
      'Byline/date metadata readable order',
      'Measure-constrained standfirst wrapping',
    ]),
    responsiveBehavior:
      'Fluid headline clamp scales down comfortably without orphan wrapping or horizontal scroll.',
    tokenDependencies: TOKEN_PRESETS.hero,
    evidenceRefs: ['EVID-TYP-001', 'EVID-TYP-002'],
    antiPatternRefs: ['ANTI-TYP-001', 'ANTI-LAY-004'],
  }),
  defineDescriptor({
    id: 'CMP-HERO-SPLIT',
    name: 'Split-Content Hero',
    description:
      'Asymmetric two-column hero balancing text hierarchy on one side with contextual media, form, or interactive preview on the opposite side.',
    primaryCategory: 'hero',
    family: 'opening-composition',
    granularity: 'section',
    semanticPurpose: 'Presents narrative and concrete visual proof side-by-side above the fold.',
    problemAddressed: 'Breaks repetitive centered symmetry while keeping copy measure optimal.',
    searchTerms: ['split hero', 'two-column hero', 'asymmetric hero', 'side by side hero'],
    aliases: ['two-col-hero'],
    capabilities: ['asymmetric-grid', 'measure-constrained-copy', 'paired-media'],
    suitableContexts: [
      'B2B SaaS',
      'Healthcare portals',
      'Education platforms',
      'Ecommerce collections',
    ],
    discouragedContexts: ['Ultra-minimal single-message announcement strips'],
    misuseWarnings: [
      'Maintain logical DOM order so visual column reversal never breaks keyboard/screen-reader reading order.',
    ],
    recommendedVisualDirections: [
      'VDIR-EDITORIAL',
      'VDIR-SWISS',
      'VDIR-CORPORATE',
      'VDIR-LUXURY',
      'VDIR-CONSUMER-FRIENDLY',
      'VDIR-TECHNICAL',
    ],
    directionAdaptationNotes:
      'Functionally compatible with all 12 visual directions. Ratio shifts (e.g., 5/7 vs 6/6) per visual direction grid strategy.',
    contentSlots: [
      {
        name: 'narrative',
        description: 'Headline, supporting prose, and actions.',
        required: true,
        acceptedContent: 'Text + CTAs',
      },
      {
        name: 'visual',
        description: 'Photograph, product preview, or concise form slot.',
        required: true,
        acceptedContent: 'Media or compact form',
      },
    ],
    variants: [
      {
        id: 'media-end',
        label: 'Media End',
        purpose: 'Copy start, visual end in LTR/RTL logical order.',
      },
      {
        id: 'asymmetric-7-5',
        label: 'Asymmetric 7/5',
        purpose: 'Editorial emphasis favoring narrative or imagery.',
      },
    ],
    interactionComplexity: 'LOW',
    interactionStates: [
      { state: 'default', trigger: 'Page load', visualCue: 'Two-column balanced alignment' },
    ],
    compositionRelations: [
      { targetId: 'CMP-INT-BUTTON', relation: 'optional-child', required: false },
    ],
    accessibility: heroA11y(['Logical DOM vs CSS visual order check']),
    responsiveBehavior:
      'Collapses cleanly into single-column stack below container/viewport split breakpoint.',
    tokenDependencies: TOKEN_PRESETS.hero,
    evidenceRefs: ['EVID-LAY-001', 'EVID-TYP-001'],
    antiPatternRefs: ['ANTI-LAY-004'],
    externalReferenceIds: ['OS-LAYT-03'],
  }),
  defineDescriptor({
    id: 'CMP-HERO-MEDIA-LED',
    name: 'Media-Led Hero',
    description:
      'Visual-first opening composition showcasing high-craft photography, film poster, or architectural imagery with restrained text overlay or adjacent caption.',
    primaryCategory: 'hero',
    family: 'opening-composition',
    granularity: 'section',
    semanticPurpose:
      'Lets authentic visual work communicate brand character and product materiality.',
    problemAddressed:
      'Serves luxury commerce, hospitality, architecture, and creative portfolios where visuals carry meaning.',
    searchTerms: ['media hero', 'full-bleed hero', 'photo hero', 'image hero', 'banner'],
    aliases: ['full-bleed-hero', 'visual-hero'],
    capabilities: ['scrim-contrast-guard', 'aspect-ratio-stability', 'media-caption'],
    suitableContexts: [
      'Luxury ecommerce',
      'Creative portfolios',
      'Hospitality',
      'Editorial photo essays',
    ],
    discouragedContexts: ['Technical API docs', 'Data-dense operational tools'],
    misuseWarnings: [
      'Overlays placed directly over variable photography fail WCAG SC 1.4.3 without deterministic scrim or solid text backing.',
      'Autoplaying unpausable video violates WCAG 2.2 SC 2.2.2.',
    ],
    recommendedVisualDirections: [
      'VDIR-LUXURY',
      'VDIR-EDITORIAL',
      'VDIR-EXPERIMENTAL',
      'VDIR-MINIMALIST',
    ],
    directionAdaptationNotes:
      'Functionally compatible with all 12 visual directions. Prefer adjacent solid surface captioning when photography varies dynamically.',
    contentSlots: [
      {
        name: 'media',
        description: 'Authorized high-resolution image or paused/controllable video.',
        required: true,
        acceptedContent: 'Image/video with alt/poster',
      },
      {
        name: 'overlayCopy',
        description: 'Minimal headline and optional action on verified contrast surface.',
        required: true,
        acceptedContent: 'Heading + optional link',
      },
    ],
    variants: [
      {
        id: 'scrim-backed',
        label: 'Scrim Backed',
        purpose: 'Gradient/solid scrim guarantees contrast over bottom text.',
      },
      {
        id: 'caption-below',
        label: 'Caption Below',
        purpose: 'Zero text over image; guarantees deterministic contrast.',
      },
    ],
    interactionComplexity: 'LOW',
    interactionStates: [
      {
        state: 'default',
        trigger: 'Page load',
        visualCue: 'Full-frame aspect-ratio preserved media',
      },
    ],
    accessibility: heroA11y([
      'Contrast against brightest pixel beneath overlay text',
      'Pause control if video >5s (SC 2.2.2)',
    ]),
    responsiveBehavior:
      'Uses responsive srcset/object-position focal point so subject stays framed at 320px.',
    tokenDependencies: TOKEN_PRESETS.hero,
    evidenceRefs: ['EVID-A11Y-001', 'EVID-HCI-003'],
    antiPatternRefs: ['ANTI-COL-001', 'ANTI-CNT-003'],
    externalReferenceIds: ['OS-LAYT-03'],
  }),
  defineDescriptor({
    id: 'CMP-HERO-CONVERSION',
    name: 'Conversion-Focused Hero',
    description:
      'Outcome-oriented hero focusing attention on one clear action supported by honest evidence, constraints, or low-friction signup entry.',
    primaryCategory: 'hero',
    secondaryCategories: ['forms', 'interactive'],
    family: 'opening-composition',
    granularity: 'section',
    semanticPurpose:
      'Directs high-intent visitors toward one primary task with minimal competing clutter.',
    problemAddressed:
      'Reduces decision friction on sign-up, waitlist, or lead-inquiry landing pages.',
    searchTerms: ['conversion hero', 'cta hero', 'signup hero', 'landing hero'],
    aliases: ['lead-hero', 'cta-banner'],
    capabilities: ['single-primary-action', 'honest-trust-cue', 'optional-inline-capture'],
    suitableContexts: ['Product sign-up pages', 'Event registrations', 'Consultation inquiries'],
    discouragedContexts: ['Core app workspaces', 'Documentation homepages'],
    misuseWarnings: [
      'Never fabricate urgency countdowns, seat scarcity, or unverifiable savings/customer counts (ANTI-CNT-001).',
    ],
    recommendedVisualDirections: [
      'VDIR-CORPORATE',
      'VDIR-CONSUMER-FRIENDLY',
      'VDIR-SWISS',
      'VDIR-MINIMALIST',
      'VDIR-PLAYFUL',
    ],
    directionAdaptationNotes:
      'Functionally compatible with all 12 visual directions. Restrained visual hierarchy highlights one action without loud multi-color gradients.',
    contentSlots: [
      {
        name: 'headline',
        description: 'Direct value headline (<h1>).',
        required: true,
        acceptedContent: 'Plain outcome statement',
      },
      {
        name: 'primaryAction',
        description: 'Single primary CTA or inline email field.',
        required: true,
        acceptedContent: 'Button or single-field form',
      },
      {
        name: 'factualNote',
        description: 'Optional truthful scope note (e.g., pricing/trial terms provided by user).',
        required: false,
        acceptedContent: 'Verified text',
        fabricationGuard: 'No invented guarantees or scarcity claims.',
      },
    ],
    variants: [
      { id: 'single-cta', label: 'Single Action', purpose: 'One unmistakable primary action.' },
      {
        id: 'inline-form',
        label: 'Inline Entry',
        purpose: 'Pairs one labelled input directly with submit button.',
      },
    ],
    interactionComplexity: 'LOW',
    interactionStates: [
      { state: 'default', trigger: 'Page load', visualCue: 'One elevated primary action' },
    ],
    compositionRelations: [
      { targetId: 'CMP-INT-BUTTON', relation: 'contains', required: true },
      { targetId: 'CMP-FORM-FIELD-CONTROL', relation: 'optional-child', required: false },
    ],
    accessibility: heroA11y([
      'Inline form input carries persistent visible label (SC 3.3.2)',
      'Primary CTA target >= 44x44px recommended on mobile',
    ]),
    responsiveBehavior:
      'Stacks inline input and submit button vertically on narrow viewports with full tap width.',
    tokenDependencies: TOKEN_PRESETS.hero,
    evidenceRefs: ['EVID-HCI-002', 'EVID-A11Y-003'],
    antiPatternRefs: ['ANTI-CNT-001', 'ANTI-COL-002', 'ANTI-LAY-004'],
  }),
  defineDescriptor({
    id: 'CMP-HERO-MINIMAL',
    name: 'Minimal Hero',
    description:
      'Restrained compact header section presenting only page title, one-line summary, and optional link—eliminating marketing inflation.',
    primaryCategory: 'hero',
    family: 'opening-composition',
    granularity: 'section',
    semanticPurpose:
      'Respects user time inside utilities, documentation, tools, and content-first apps.',
    problemAddressed:
      'Avoids pushing actual content or workspace controls below the fold with unnecessary giant banners.',
    searchTerms: ['minimal hero', 'compact header', 'page header', 'intro block'],
    aliases: ['compact-hero', 'page-intro'],
    capabilities: ['low-vertical-footprint', 'content-first-entry', 'zero-decoration'],
    suitableContexts: [
      'Developer docs',
      'Utilities',
      'Settings/admin overviews',
      'Minimalist sites',
    ],
    discouragedContexts: ['Brand launch campaigns explicitly requesting rich storytelling'],
    misuseWarnings: [
      'Adding arbitrary decorative blobs defeats the purpose of a minimal opener (ANTI-COM-001).',
    ],
    recommendedVisualDirections: [
      'VDIR-MINIMALIST',
      'VDIR-SWISS',
      'VDIR-TECHNICAL',
      'VDIR-DATA-DENSE',
      'VDIR-INDUSTRIAL',
    ],
    directionAdaptationNotes:
      'Functionally compatible with all 12 visual directions. Tight vertical rhythm and crisp divider rule keep main content visible immediately.',
    contentSlots: [
      {
        name: 'title',
        description: 'Concise page heading (<h1>).',
        required: true,
        acceptedContent: 'Plain heading',
      },
      {
        name: 'description',
        description: 'Optional 1-line purpose statement.',
        required: false,
        acceptedContent: 'Short summary',
      },
    ],
    variants: [
      {
        id: 'baseline',
        label: 'Baseline Rule',
        purpose: 'Title + summary separated by subtle bottom border.',
      },
    ],
    interactionComplexity: 'LOW',
    interactionStates: [
      { state: 'default', trigger: 'Page load', visualCue: 'Clean static hierarchy' },
    ],
    accessibility: heroA11y(['Skip link reaches primary content immediately below compact opener']),
    responsiveBehavior: 'Scales padding and font clamp smoothly without vertical bloat.',
    tokenDependencies: TOKEN_PRESETS.hero,
    evidenceRefs: ['EVID-TYP-001', 'EVID-HCI-001'],
    antiPatternRefs: ['ANTI-COM-001', 'ANTI-CNT-003'],
  }),
  defineDescriptor({
    id: 'CMP-HERO-PORTFOLIO',
    name: 'Portfolio Hero',
    description:
      'Identity-forward opening framing a creator or studio’s practice, discipline, location/status (if supplied), and selected work entry.',
    primaryCategory: 'hero',
    family: 'opening-composition',
    granularity: 'section',
    semanticPurpose:
      'Establishes authentic authorship and aesthetic character before project index.',
    problemAddressed: 'Differentiates creative portfolios from generic corporate SaaS templates.',
    searchTerms: ['portfolio hero', 'designer intro', 'studio header', 'creative opener'],
    aliases: ['studio-hero', 'creator-hero'],
    capabilities: ['author-identity', 'discipline-statement', 'work-index-jump'],
    suitableContexts: [
      'Creative portfolios',
      'Design studios',
      'Architects',
      'Independent developers',
    ],
    discouragedContexts: ['Enterprise compliance portals', 'Dense back-office software'],
    misuseWarnings: ['Never fabricate awards, client logos, or availability status.'],
    recommendedVisualDirections: [
      'VDIR-EDITORIAL',
      'VDIR-BRUTALIST',
      'VDIR-EXPERIMENTAL',
      'VDIR-LUXURY',
      'VDIR-MINIMALIST',
      'VDIR-SWISS',
    ],
    directionAdaptationNotes:
      'Functionally compatible with all 12 visual directions. Expressive typographic scale and composition derived from chosen visual direction.',
    contentSlots: [
      {
        name: 'identity',
        description: 'Name/studio and role statement (<h1>).',
        required: true,
        acceptedContent: 'Short statement',
      },
      {
        name: 'selectedWorkLink',
        description: 'Optional anchor jumping straight to project index.',
        required: false,
        acceptedContent: 'Anchor link',
      },
    ],
    variants: [
      {
        id: 'statement',
        label: 'Statement-Led',
        purpose: 'Large disciplined type statement anchoring viewport.',
      },
      {
        id: 'index-preview',
        label: 'Index Teaser',
        purpose: 'Pairs short intro with first real project frame.',
      },
    ],
    interactionComplexity: 'LOW',
    interactionStates: [
      {
        state: 'default',
        trigger: 'Page load',
        visualCue: 'Intentional composition without heavy loaders',
      },
    ],
    accessibility: heroA11y(['Selected-work anchor link clearly identifies target index section']),
    responsiveBehavior: 'Preserves dramatic hierarchy without overflowing viewport width at 320px.',
    tokenDependencies: TOKEN_PRESETS.hero,
    evidenceRefs: ['EVID-TYP-001', 'EVID-HCI-003'],
    antiPatternRefs: ['ANTI-LAY-004', 'ANTI-CNT-001'],
  }),
  defineDescriptor({
    id: 'CMP-HERO-ANNOUNCEMENT',
    name: 'Announcement Hero',
    description:
      'Focused notice/release opener pairing a dated milestone label, concise explanation, and link to full release notes or details.',
    primaryCategory: 'hero',
    secondaryCategories: ['data-display'],
    family: 'opening-composition',
    granularity: 'section',
    semanticPurpose: 'Highlights a timely factual release, event, or policy update clearly.',
    problemAddressed:
      'Communicates important updates cleanly without resorting to disruptive modal popups.',
    searchTerms: ['announcement hero', 'release header', 'launch banner', 'changelog opener'],
    aliases: ['release-hero', 'launch-opener'],
    capabilities: ['dated-milestone', 'detail-link', 'non-intrusive-framing'],
    suitableContexts: [
      'Changelog/release pages',
      'Conference announcements',
      'Product launch microsites',
    ],
    discouragedContexts: ['Permanent primary app workspaces'],
    misuseWarnings: ['Only display genuine verified release dates, versions, and terms.'],
    recommendedVisualDirections: [
      'VDIR-TECHNICAL',
      'VDIR-SWISS',
      'VDIR-EDITORIAL',
      'VDIR-PLAYFUL',
      'VDIR-MINIMALIST',
    ],
    directionAdaptationNotes:
      'Functionally compatible with all 12 visual directions. Uses compact badge + clear headline rather than loud flashing banners.',
    contentSlots: [
      {
        name: 'label',
        description: 'Optional factual version/date badge.',
        required: false,
        acceptedContent: 'Badge text',
        fabricationGuard: 'Only supplied version/date.',
      },
      {
        name: 'headline',
        description: 'Clear announcement title (<h1>).',
        required: true,
        acceptedContent: 'Headline',
      },
      {
        name: 'link',
        description: 'Link to release details or documentation.',
        required: false,
        acceptedContent: 'Anchor link',
      },
    ],
    variants: [
      {
        id: 'release',
        label: 'Release Update',
        purpose: 'Date/version badge over concise release summary.',
      },
    ],
    interactionComplexity: 'LOW',
    interactionStates: [
      { state: 'default', trigger: 'Page load', visualCue: 'Static scannable update frame' },
    ],
    compositionRelations: [
      { targetId: 'CMP-DATA-BADGE', relation: 'optional-child', required: false },
    ],
    accessibility: heroA11y(['Date/version badge readable via <time> without color-only urgency']),
    responsiveBehavior: 'Keeps badge, title, and link stacked cleanly on narrow viewports.',
    tokenDependencies: TOKEN_PRESETS.hero,
    evidenceRefs: ['EVID-A11Y-001', 'EVID-HCI-001'],
    antiPatternRefs: ['ANTI-CNT-001', 'ANTI-COL-002'],
  }),
];
