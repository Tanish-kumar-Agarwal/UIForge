import type { ComponentDescriptor } from '@uiforge/contracts';
import { TOKEN_PRESETS, defineDescriptor } from '../../shared/catalog-helpers.js';

const authenticityGuard =
  'Requires genuine user-supplied customer content or explicitly labelled fixture data. Never fabricate names, quotes, portraits, star ratings, logos, or endorsements (ANTI-CNT-002).';

export const TESTIMONIALS_COMPONENTS: ReadonlyArray<ComponentDescriptor> = [
  defineDescriptor({
    id: 'CMP-TEST-INDIVIDUAL-QUOTE',
    name: 'Attributed Customer Quote',
    description:
      'Editorial blockquote pairing a verified customer statement with clear name, role/organization attribution, and optional portrait.',
    primaryCategory: 'testimonials',
    family: 'social-proof',
    granularity: 'pattern',
    semanticPurpose:
      'Grounds product claims in authentic named perspective without overwhelming copy.',
    problemAddressed: 'Reinforces credibility using genuine voice rather than marketing slogans.',
    searchTerms: ['testimonial', 'quote', 'blockquote', 'customer quote', 'endorsement'],
    aliases: ['quote-block', 'pull-quote'],
    capabilities: ['semantic-blockquote', 'explicit-attribution', 'optional-portrait'],
    suitableContexts: ['Landing pages', 'Case studies', 'Editorial features'],
    discouragedContexts: [
      'When no authentic customer quote has been provided (omit section instead)',
    ],
    misuseWarnings: [authenticityGuard],
    directionAdaptationNotes:
      'Scales from understated serif editorial pull-quote to crisp ruled technical note.',
    contentSlots: [
      {
        name: 'quote',
        description: 'Exact supplied quote text.',
        required: true,
        acceptedContent: '<blockquote> text',
        fabricationGuard: authenticityGuard,
      },
      {
        name: 'attribution',
        description: 'Supplied name, role, and/or organization.',
        required: true,
        acceptedContent: '<figcaption> / <cite>',
        fabricationGuard: authenticityGuard,
      },
      {
        name: 'avatar',
        description: 'Optional verified portrait image.',
        required: false,
        acceptedContent: 'Avatar image',
      },
    ],
    variants: [
      {
        id: 'editorial',
        label: 'Editorial Rule',
        purpose: 'Border-start accent rule without card box.',
      },
    ],
    interactionComplexity: 'LOW',
    interactionStates: [
      { state: 'default', trigger: 'Rendered', visualCue: 'Measured quote width + clean citation' },
    ],
    compositionRelations: [
      { targetId: 'CMP-DATA-AVATAR', relation: 'optional-child', required: false },
    ],
    accessibility: {
      nativeElementPreferred:
        '<figure><blockquote><p>...</p></blockquote><figcaption>...</figcaption></figure>',
      accessibleNameRequirement: 'Attribution clearly linked inside <figure>.',
      semanticStructure: 'Prose constrained to comfortable reading measure.',
      keyboardInteractions: ['Static content; Tab hits optional source link'],
      focusBehavior: 'Visible focus ring on source link if present.',
      screenReaderNotes: 'Avoid decorative giant quotation mark glyphs being announced.',
      touchTargetPolicy: 'WCAG 2.2 SC 2.5.8 24x24px on source link.',
      reducedMotionBehavior: 'No animation required.',
      responsiveIntegrity: 'Wraps cleanly at 320px.',
      epistemicClassification: 'MIXED',
      normativeStandards: ['WCAG 2.2 SC 1.3.1', 'WCAG 2.2 SC 1.4.3'],
      requiresRuntimeVerification: ['Quote and muted attribution contrast'],
    },
    responsiveBehavior: 'Fluid single-column block constrained to reading measure.',
    tokenDependencies: TOKEN_PRESETS.hero,
    evidenceRefs: ['EVID-TYP-001', 'EVID-A11Y-001'],
    antiPatternRefs: ['ANTI-CNT-002', 'ANTI-CNT-001'],
  }),
  defineDescriptor({
    id: 'CMP-TEST-LIST',
    name: 'Testimonial List / Grid',
    description:
      'Static scannable list or responsive multi-column display of verified customer quotes — preferred alternative over auto-advancing carousels.',
    primaryCategory: 'testimonials',
    secondaryCategories: ['cards'],
    family: 'social-proof',
    granularity: 'section',
    semanticPurpose: 'Lets visitors scan multiple authentic viewpoints at their own pace.',
    problemAddressed:
      'Replaces frustrating rotating quote carousels that hide proof behind timers.',
    searchTerms: ['testimonial grid', 'testimonials list', 'customer quotes', 'social proof'],
    aliases: ['quote-grid', 'reviews-list'],
    capabilities: ['self-paced-reading', 'no-auto-rotation', 'flexible-column-flow'],
    suitableContexts: ['Marketing pages with 3+ verified quotes', 'Product landing pages'],
    discouragedContexts: ['When fewer than 2 authentic quotes exist (use single quote or omit)'],
    misuseWarnings: [
      authenticityGuard,
      'Avoid auto-rotating quote carousels that interrupt reading (SC 2.2.2).',
    ],
    directionAdaptationNotes:
      'Alternates cleanly between hairline ruled columns and subtle surface cards.',
    contentSlots: [
      {
        name: 'items',
        description: 'Verified quote entries.',
        required: true,
        acceptedContent: 'Array of attributed quotes',
        fabricationGuard: authenticityGuard,
      },
    ],
    variants: [
      {
        id: 'multi-column',
        label: 'Balanced Grid',
        purpose: '2-3 readable columns with capped measure.',
      },
      {
        id: 'vertical-list',
        label: 'Editorial List',
        purpose: 'Chronological or topic-grouped vertical flow.',
      },
    ],
    interactionComplexity: 'LOW',
    interactionStates: [
      {
        state: 'default',
        trigger: 'Rendered',
        visualCue: 'All quotes readable simultaneously without timers',
      },
    ],
    compositionRelations: [
      { targetId: 'CMP-TEST-INDIVIDUAL-QUOTE', relation: 'contains', required: true },
      {
        targetId: 'CMP-INT-CAROUSEL',
        relation: 'alternative-to',
        required: false,
        notes: 'Static list preferred over rotating carousel.',
      },
    ],
    accessibility: {
      nativeElementPreferred: '<section aria-labelledby><ul><li> wrapping <figure>',
      accessibleNameRequirement: 'Section heading identifies customer feedback.',
      semanticStructure: 'Semantic list communicates exact item count.',
      keyboardInteractions: ['Zero forced carousel controls or pause timers needed'],
      focusBehavior: 'Visible focus ring on any source links.',
      screenReaderNotes: 'All quotes immediately accessible in document flow.',
      touchTargetPolicy: 'WCAG 2.2 SC 2.5.8 24x24px on links.',
      reducedMotionBehavior: 'Zero auto-scroll or marquee motion.',
      responsiveIntegrity: 'Stacks into single column cleanly on narrow screens.',
      epistemicClassification: 'MIXED',
      normativeStandards: ['WCAG 2.2 SC 1.3.1', 'WCAG 2.2 SC 2.2.2'],
      requiresRuntimeVerification: ['Equal legibility across column widths'],
    },
    responsiveBehavior: 'Collapses cleanly from 3 columns to 1 column without horizontal overflow.',
    tokenDependencies: TOKEN_PRESETS.card,
    evidenceRefs: ['EVID-TYP-001', 'EVID-HCI-002'],
    antiPatternRefs: ['ANTI-CNT-002', 'ANTI-LAY-001'],
  }),
  defineDescriptor({
    id: 'CMP-TEST-CASE-STUDY-SUMMARY',
    name: 'Case Study Summary',
    description:
      'Evidence-oriented customer story summary detailing context/challenge, approach, verified outcome, and link to full narrative.',
    primaryCategory: 'testimonials',
    secondaryCategories: ['cards'],
    family: 'case-studies',
    granularity: 'pattern',
    semanticPurpose: 'Offers substantive contextual proof beyond short praise quotes.',
    problemAddressed:
      'Helps B2B and technical evaluators judge fit from comparable real deployments.',
    searchTerms: ['case study', 'customer story', 'success story', 'outcome summary'],
    aliases: ['customer-story', 'case-card'],
    capabilities: ['challenge-outcome-structure', 'verified-metrics-only', 'detail-link'],
    suitableContexts: ['Enterprise SaaS', 'B2B agencies', 'Consulting portfolios'],
    discouragedContexts: ['When no verifiable story or metrics are provided'],
    misuseWarnings: [authenticityGuard, 'Never invent ROI multipliers or percentage improvements.'],
    directionAdaptationNotes:
      'Strong editorial hierarchy highlighting problem statement and link to full report.',
    contentSlots: [
      {
        name: 'organization',
        description: 'Permitted customer name or anonymized sector label.',
        required: true,
        acceptedContent: 'Plain text',
        fabricationGuard: authenticityGuard,
      },
      {
        name: 'challenge',
        description: 'Context and problem faced.',
        required: true,
        acceptedContent: 'Concise prose',
      },
      {
        name: 'outcome',
        description: 'Verified factual result.',
        required: true,
        acceptedContent: 'Prose + optional supplied metric',
        fabricationGuard: authenticityGuard,
      },
    ],
    variants: [
      {
        id: 'split-story',
        label: 'Split Story',
        purpose: 'Context on start, factual outcome + link on end.',
      },
    ],
    interactionComplexity: 'LOW',
    interactionStates: [
      { state: 'default', trigger: 'Rendered', visualCue: 'Structured readable story card' },
    ],
    compositionRelations: [
      { targetId: 'CMP-CARD-CONTENT', relation: 'uses-primitive', required: false },
    ],
    accessibility: {
      nativeElementPreferred: '<article> with heading link and <dl> facts',
      accessibleNameRequirement: 'Link specifies customer story title ("Read <org> case study").',
      semanticStructure: 'Heading precedes challenge/outcome structure.',
      keyboardInteractions: ['Tab reaches Read case study link'],
      focusBehavior: 'Visible focus ring.',
      screenReaderNotes: 'Unique descriptive link names.',
      touchTargetPolicy: 'WCAG 2.2 SC 2.5.8 24x24px AA minimum.',
      reducedMotionBehavior: 'No animation required.',
      responsiveIntegrity: 'Fluid single-column fallback at 320px.',
      epistemicClassification: 'MIXED',
      normativeStandards: ['WCAG 2.2 SC 1.3.1', 'WCAG 2.2 SC 2.4.4'],
      requiresRuntimeVerification: ['Distinct link names across multiple stories'],
    },
    responsiveBehavior: 'Two-column story summary collapses to vertical flow on mobile.',
    tokenDependencies: TOKEN_PRESETS.card,
    evidenceRefs: ['EVID-TYP-001', 'EVID-DOM-001'],
    antiPatternRefs: ['ANTI-CNT-002', 'ANTI-CNT-001'],
  }),
  defineDescriptor({
    id: 'CMP-TEST-REVIEW-DISPLAY',
    name: 'Verified Review Display',
    description:
      'Product/service review entry displaying supplied rating, date, review text, optional verified-purchase status, and helpfulness metadata.',
    primaryCategory: 'testimonials',
    secondaryCategories: ['ecommerce', 'data-display'],
    family: 'reviews',
    granularity: 'pattern',
    semanticPurpose:
      'Communicates unfiltered peer product feedback with transparent attribution and rating breakdown.',
    problemAddressed: 'Builds realistic expectation around fit, quality, and limitations.',
    searchTerms: ['reviews', 'rating', 'star rating', 'customer review', 'feedback'],
    aliases: ['product-review', 'rating-display'],
    capabilities: ['accessible-star-rating', 'verified-badge-honesty', 'date-attribution'],
    suitableContexts: ['Ecommerce product pages', 'Marketplaces', 'Course catalogs'],
    discouragedContexts: ['Pages without genuine review collection/data'],
    misuseWarnings: [
      authenticityGuard,
      'Never mark reviews "Verified Buyer" without actual verified order linkage.',
      'Never render star ratings without accessible text (e.g., "4 out of 5 stars").',
    ],
    directionAdaptationNotes:
      'Compact tabular summary bars alongside restrained readable review prose.',
    contentSlots: [
      {
        name: 'rating',
        description: 'Exact numeric score out of scale max.',
        required: true,
        acceptedContent: 'Number + scale text',
        fabricationGuard: authenticityGuard,
      },
      {
        name: 'body',
        description: 'Authentic review prose.',
        required: true,
        acceptedContent: 'Plain text',
      },
      {
        name: 'dateAndAuthor',
        description: 'Supplied reviewer display name and date.',
        required: true,
        acceptedContent: 'Metadata string',
        fabricationGuard: authenticityGuard,
      },
    ],
    variants: [
      {
        id: 'detailed',
        label: 'Detailed Entry',
        purpose: 'Shows score, date, prose, and optional verified badge.',
      },
    ],
    interactionComplexity: 'LOW',
    interactionStates: [
      { state: 'default', trigger: 'Rendered', visualCue: 'Stars + numeric rating + date' },
    ],
    compositionRelations: [
      { targetId: 'CMP-DATA-BADGE', relation: 'optional-child', required: false },
    ],
    accessibility: {
      nativeElementPreferred:
        '<article> with role="img" aria-label="X out of 5 stars" on star icons',
      accessibleNameRequirement: 'Numeric score read unambiguously ("4.2 out of 5 stars").',
      semanticStructure:
        'Hide individual SVG stars (aria-hidden) beneath single accessible rating label.',
      keyboardInteractions: ['Tab reaches optional sort/helpful actions'],
      focusBehavior: 'Visible focus ring on interactive review controls.',
      screenReaderNotes: 'Never announce "star star star star empty star".',
      nonColorStatusCues: 'Filled vs outline shapes + explicit numeric text.',
      touchTargetPolicy: 'WCAG 2.2 SC 2.5.8 24x24px on filter/helpful buttons.',
      reducedMotionBehavior: 'No animation required.',
      responsiveIntegrity: 'Long review prose respects reading measure.',
      epistemicClassification: 'NORMATIVE_STANDARD',
      normativeStandards: ['WCAG 2.2 SC 1.1.1', 'WCAG 2.2 SC 1.4.1', 'WCAG 2.2 SC 1.4.3'],
      requiresRuntimeVerification: ['Single screen-reader announcement for rating graphic'],
    },
    responsiveBehavior: 'Rating distribution summary stacks above individual reviews on mobile.',
    tokenDependencies: TOKEN_PRESETS.card,
    evidenceRefs: ['EVID-A11Y-001', 'EVID-TYP-001'],
    antiPatternRefs: ['ANTI-CNT-002', 'ANTI-A11Y-001'],
  }),
  defineDescriptor({
    id: 'CMP-TEST-CUSTOMER-PROOF',
    name: 'Customer Proof Band',
    description:
      'Restrained strip showcasing authorized customer organization names/logos or factual deployment milestones with explicit permission.',
    primaryCategory: 'testimonials',
    family: 'social-proof',
    granularity: 'section',
    semanticPurpose: 'Offers fast credibility recognition without cluttering hero narrative.',
    problemAddressed: 'Answers "who uses this?" succinctly using authorized marks only.',
    searchTerms: ['logo wall', 'customer logos', 'trust bar', 'trusted by', 'proof strip'],
    aliases: ['logo-strip', 'trust-band'],
    capabilities: ['monochrome-token-treatment', 'authorized-logos-only'],
    suitableContexts: ['B2B landing pages with explicitly permitted customer marks'],
    discouragedContexts: ['New products with zero real customers (omit cleanly)'],
    misuseWarnings: [
      authenticityGuard,
      'Never include famous brand logos without explicit customer relationship and trademark permission.',
    ],
    directionAdaptationNotes:
      'Consistent optical height and muted foreground token maintain restraint.',
    contentSlots: [
      {
        name: 'heading',
        description: 'Factual context caption (e.g., "Organizations using X").',
        required: true,
        acceptedContent: 'Plain caption',
        fabricationGuard: authenticityGuard,
      },
      {
        name: 'marks',
        description: 'Permitted SVG/image logos with alt text.',
        required: true,
        acceptedContent: 'List of logos',
        fabricationGuard: authenticityGuard,
      },
    ],
    variants: [
      {
        id: 'quiet-row',
        label: 'Quiet Row',
        purpose: 'Wrapping monochrome logo row without marquee scrolling.',
      },
    ],
    interactionComplexity: 'LOW',
    interactionStates: [
      { state: 'default', trigger: 'Rendered', visualCue: 'Static balanced logo row' },
    ],
    accessibility: {
      nativeElementPreferred: '<section aria-labelledby><ul><li><img>',
      accessibleNameRequirement: 'Each logo image carries exact organization name as alt text.',
      semanticStructure:
        'Static wrapping list — avoid continuous marquee ticker motion (SC 2.2.2).',
      keyboardInteractions: ['Static unless logos link to verified case studies'],
      focusBehavior: 'Visible focus ring if linked.',
      screenReaderNotes: 'Logo names read cleanly once without duplicate marquee copies.',
      touchTargetPolicy: 'WCAG 2.2 SC 2.5.8 24x24px if linked.',
      reducedMotionBehavior: 'No infinite horizontal scrolling marquee.',
      responsiveIntegrity: 'Wraps smoothly to 2-3 rows on 320px.',
      epistemicClassification: 'MIXED',
      normativeStandards: ['WCAG 2.2 SC 1.1.1', 'WCAG 2.2 SC 2.2.2'],
      requiresRuntimeVerification: ['Logo contrast and trademark authorization confirmed by user'],
    },
    responsiveBehavior: 'Fluid centered/start flex-wrap grid.',
    tokenDependencies: TOKEN_PRESETS.dataDisplay,
    evidenceRefs: ['EVID-HCI-002'],
    antiPatternRefs: ['ANTI-CNT-002', 'ANTI-CNT-003'],
  }),
];
