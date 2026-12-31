import type { ComponentDescriptor } from '@uiforge/contracts';
import { TOKEN_PRESETS, defineDescriptor } from '../../shared/catalog-helpers.js';

const noFakePricingGuard =
  'Never fabricate prices, currency conversions, savings percentages, "Most Popular" badges, renewal terms, or artificial scarcity timers. Render only explicitly supplied pricing data.';

export const PRICING_COMPONENTS: ReadonlyArray<ComponentDescriptor> = [
  defineDescriptor({
    id: 'CMP-PRIC-SINGLE-PLAN',
    name: 'Single-Plan Pricing',
    description:
      'Transparent single-offer pricing panel presenting exact supplied price, billing cadence, included capabilities, and action trigger.',
    primaryCategory: 'pricing',
    secondaryCategories: ['cards'],
    family: 'pricing-layouts',
    granularity: 'section',
    semanticPurpose:
      'Communicates a simple flat-rate product offer without artificial decoy tiers.',
    problemAddressed:
      'Eliminates decision paralysis when a product legitimately offers one clear plan.',
    searchTerms: ['single plan', 'flat pricing', 'simple pricing', 'one-time price'],
    aliases: ['flat-rate-pricing', 'single-tier'],
    capabilities: ['clear-price-cadence', 'explicit-currency', 'included-list'],
    suitableContexts: ['Indie software', 'One-time downloads', 'Simple memberships'],
    discouragedContexts: ['Multi-segment enterprise catalogs with distinct feature tiers'],
    misuseWarnings: [noFakePricingGuard],
    directionAdaptationNotes:
      'Uses calm spacing, tabular price numerals, and direct list alignment.',
    contentSlots: [
      {
        name: 'price',
        description: 'Exact supplied amount, currency, and billing interval.',
        required: true,
        acceptedContent: 'Formatted price string',
        fabricationGuard: noFakePricingGuard,
      },
      {
        name: 'inclusions',
        description: 'Honest list of included features/limits.',
        required: true,
        acceptedContent: 'Bullet list',
      },
      {
        name: 'action',
        description: 'Primary purchase/sign-up trigger.',
        required: true,
        acceptedContent: 'Button or link',
      },
    ],
    variants: [
      {
        id: 'split-detail',
        label: 'Split Summary',
        purpose: 'Price + CTA beside included feature list.',
      },
    ],
    interactionComplexity: 'LOW',
    interactionStates: [
      { state: 'default', trigger: 'Rendered', visualCue: 'Tabular price + clear cadence label' },
    ],
    compositionRelations: [{ targetId: 'CMP-INT-BUTTON', relation: 'contains', required: true }],
    accessibility: {
      nativeElementPreferred: '<section aria-labelledby> with <ul> inclusions',
      accessibleNameRequirement:
        'Heading identifies plan; currency and billing interval read unambiguously.',
      semanticStructure:
        'Avoid splitting "$", "29", and "/mo" into disconnected spans that confuse screen readers.',
      keyboardInteractions: ['Tab activates primary action'],
      focusBehavior: 'Visible focus ring on action button.',
      screenReaderNotes: 'Price reads as one coherent phrase (e.g., "29 US dollars per month").',
      touchTargetPolicy: 'WCAG 2.2 SC 2.5.8 24x24px AA minimum.',
      reducedMotionBehavior: 'No animation required.',
      responsiveIntegrity: 'Stacks price and feature list cleanly at 320px.',
      epistemicClassification: 'MIXED',
      normativeStandards: ['WCAG 2.2 SC 1.3.1', 'WCAG 2.2 SC 1.4.3'],
      requiresRuntimeVerification: ['Price contrast and screen-reader cadence announcement'],
    },
    responsiveBehavior: 'Stacks side-by-side summary into single vertical column on mobile.',
    tokenDependencies: TOKEN_PRESETS.card,
    evidenceRefs: ['EVID-DOM-001', 'EVID-A11Y-001'],
    antiPatternRefs: ['ANTI-CNT-001', 'ANTI-TYP-003'],
  }),
  defineDescriptor({
    id: 'CMP-PRIC-MULTI-TIER',
    name: 'Multi-Tier Pricing',
    description:
      'Side-by-side comparison of 2-4 distinct plans emphasizing factual tier differences, target audience, and transparent billing terms.',
    primaryCategory: 'pricing',
    secondaryCategories: ['cards'],
    family: 'pricing-layouts',
    granularity: 'composition',
    semanticPurpose: 'Helps buyers self-select the tier matching their usage and requirements.',
    problemAddressed:
      'Organizes differentiated plans cleanly without hiding limits or billing caveats.',
    searchTerms: ['pricing table', 'pricing tiers', 'plans', 'subscription tiers'],
    aliases: ['pricing-cards', 'plan-tiers'],
    capabilities: ['aligned-tier-columns', 'factual-audience-cue', 'optional-billing-toggle'],
    suitableContexts: ['B2B SaaS', 'Consumer subscriptions', 'API platforms'],
    discouragedContexts: ['Single-price offers or pure custom procurement quotes'],
    misuseWarnings: [
      noFakePricingGuard,
      'Do not visually spotlight a tier as "Recommended" or "Most Popular" unless justified and explicitly approved.',
    ],
    directionAdaptationNotes:
      'Scales from crisp hairline Swiss columns to elevated corporate comparison cards.',
    contentSlots: [
      {
        name: 'tiers',
        description: '2-4 distinct supplied plans.',
        required: true,
        acceptedContent: 'Tier objects',
        cardinality: '2-4',
        fabricationGuard: noFakePricingGuard,
      },
      {
        name: 'billingInterval',
        description: 'Optional monthly/annual toggle when both prices exist.',
        required: false,
        acceptedContent: 'Billing toggle',
      },
    ],
    variants: [
      { id: 'three-column', label: 'Three Tier', purpose: 'Balanced 3-plan comparison.' },
      {
        id: 'bordered-grid',
        label: 'Ruled Columns',
        purpose: 'Shared hairline frame avoiding card-box clutter.',
      },
    ],
    interactionComplexity: 'LOW',
    interactionStates: [
      {
        state: 'default',
        trigger: 'Rendered',
        visualCue: 'Aligned price, summary, CTA, and key differences',
      },
    ],
    compositionRelations: [
      { targetId: 'CMP-PRIC-BILLING-INTERVAL', relation: 'optional-child', required: false },
      { targetId: 'CMP-PRIC-FEATURE-COMPARISON', relation: 'enhances', required: false },
      { targetId: 'CMP-INT-BUTTON', relation: 'contains', required: true },
    ],
    accessibility: {
      nativeElementPreferred: '<section aria-labelledby> with <article> per tier',
      accessibleNameRequirement: 'Each plan CTA identifies the plan (e.g., "Choose Starter plan").',
      semanticStructure: 'Heading hierarchy groups each plan consistently.',
      keyboardInteractions: ['Tab moves logically across billing toggle then plan actions'],
      focusBehavior: 'Visible focus ring on each tier CTA.',
      screenReaderNotes:
        'Distinguish repeated CTA buttons with plan names (aria-label or visually hidden context).',
      touchTargetPolicy: '44x44px recommended on mobile plan actions.',
      reducedMotionBehavior: 'Instant price number update on billing interval toggle.',
      responsiveIntegrity: 'Stacks into readable vertical cards on narrow viewports.',
      epistemicClassification: 'MIXED',
      normativeStandards: ['WCAG 2.2 SC 2.4.4', 'WCAG 2.2 SC 1.4.3'],
      requiresRuntimeVerification: [
        'Distinct link/button purpose across tiers',
        'Tabular price alignment',
      ],
    },
    responsiveBehavior: 'Vertical stack on mobile; equal-height column alignment on desktop.',
    tokenDependencies: TOKEN_PRESETS.card,
    evidenceRefs: ['EVID-DOM-001', 'EVID-HCI-002'],
    antiPatternRefs: ['ANTI-CNT-001', 'ANTI-LAY-001'],
  }),
  defineDescriptor({
    id: 'CMP-PRIC-FEATURE-COMPARISON',
    name: 'Pricing Feature Comparison Matrix',
    description:
      'Semantic table detailing exact feature availability, quotas, and support terms across pricing plans.',
    primaryCategory: 'pricing',
    secondaryCategories: ['tables'],
    family: 'pricing-layouts',
    granularity: 'composition',
    semanticPurpose: 'Resolves detailed procurement comparisons beyond high-level plan cards.',
    problemAddressed: 'Prevents surprise missing limits during evaluation.',
    searchTerms: ['feature comparison', 'plan matrix', 'compare pricing', 'tier features'],
    aliases: ['pricing-matrix'],
    capabilities: ['semantic-table-matrix', 'grouped-feature-rows', 'non-color-cues'],
    suitableContexts: ['B2B SaaS pricing pages', 'Developer platforms'],
    discouragedContexts: ['Single-plan products'],
    misuseWarnings: [
      noFakePricingGuard,
      'Avoid bare checkmark icons without accessible text ("Included" / "Not included").',
    ],
    directionAdaptationNotes:
      'Uses hairline dividers and sticky column headers matching layout tokens.',
    contentSlots: [
      {
        name: 'plans',
        description: 'Column headings matching actual offered tiers.',
        required: true,
        acceptedContent: 'Plan names',
        fabricationGuard: noFakePricingGuard,
      },
      {
        name: 'featureRows',
        description: 'Categorized feature rows with exact limits/status.',
        required: true,
        acceptedContent: 'Feature-by-plan values',
      },
    ],
    variants: [{ id: 'grouped', label: 'Grouped Matrix', purpose: 'Category tbody groupings.' }],
    interactionComplexity: 'LOW',
    interactionStates: [
      {
        state: 'default',
        trigger: 'Rendered',
        visualCue: 'Clear row zebra/rules + icon+text status',
      },
    ],
    compositionRelations: [
      { targetId: 'CMP-TBL-COMPARISON', relation: 'uses-primitive', required: true },
    ],
    accessibility: {
      nativeElementPreferred: '<table> with <caption>, <th scope="col">, and <th scope="row">',
      accessibleNameRequirement: 'Table caption names plan comparison.',
      semanticStructure: 'Screen-reader text accompanies checkmark/dash symbols.',
      keyboardInteractions: ['Standard semantic table navigation'],
      focusBehavior: 'Visible focus ring on optional tooltip explanations or plan CTAs.',
      screenReaderNotes: 'Explicit "Included" / "Not included" / exact quota text.',
      nonColorStatusCues: 'Check/dash glyphs paired with accessible text labels.',
      touchTargetPolicy: 'WCAG 2.2 SC 2.5.8 24x24px AA minimum.',
      reducedMotionBehavior: 'No animation required.',
      responsiveIntegrity:
        'Local horizontal scroll wrapper or single-plan comparison toggle at 320px.',
      epistemicClassification: 'NORMATIVE_STANDARD',
      normativeStandards: ['WCAG 2.2 SC 1.3.1', 'WCAG 2.2 SC 1.4.1', 'WCAG 2.2 SC 1.4.10'],
      requiresRuntimeVerification: ['Icon-only inclusion cells expose accessible text'],
    },
    responsiveBehavior: 'Scrolls horizontally inside container with sticky feature column.',
    tokenDependencies: TOKEN_PRESETS.table,
    evidenceRefs: ['EVID-A11Y-001', 'EVID-DOM-001'],
    antiPatternRefs: ['ANTI-A11Y-001', 'ANTI-CNT-001'],
  }),
  defineDescriptor({
    id: 'CMP-PRIC-USAGE-BASED',
    name: 'Usage-Based Pricing',
    description:
      'Metered pricing presentation clearly stating unit rates, billing tiers, included free allowance (if real), and optional transparent estimator.',
    primaryCategory: 'pricing',
    secondaryCategories: ['forms', 'interactive'],
    family: 'pricing-layouts',
    granularity: 'composition',
    semanticPurpose: 'Explains variable consumption billing without hidden overage math.',
    problemAddressed: 'Helps technical and finance buyers estimate realistic monthly spend.',
    searchTerms: ['usage pricing', 'metered billing', 'pay as you go', 'pricing calculator'],
    aliases: ['metered-pricing', 'unit-pricing'],
    capabilities: ['unit-rate-disclosure', 'transparent-formula', 'optional-estimator'],
    suitableContexts: ['Cloud/API infrastructure', 'SMS/email services', 'Compute platforms'],
    discouragedContexts: ['Simple flat-subscription consumer tools'],
    misuseWarnings: [
      noFakePricingGuard,
      'Always label calculator outputs as estimates, not guaranteed invoices.',
    ],
    directionAdaptationNotes:
      'Tabular unit rates and crisp inline controls suit technical/financial contexts.',
    contentSlots: [
      {
        name: 'unitRates',
        description: 'Exact supplied metric, unit size, and rate.',
        required: true,
        acceptedContent: 'Rate table',
        fabricationGuard: noFakePricingGuard,
      },
      {
        name: 'estimator',
        description: 'Optional interactive slider/number input estimating spend.',
        required: false,
        acceptedContent: 'Accessible input + formula output',
      },
    ],
    variants: [
      { id: 'rate-schedule', label: 'Rate Schedule', purpose: 'Simple transparent unit table.' },
      {
        id: 'interactive-estimator',
        label: 'With Estimator',
        purpose: 'Adds accessible slider/input calculator.',
      },
    ],
    interactionComplexity: 'MEDIUM',
    interactionStates: [
      {
        state: 'estimated',
        trigger: 'User edits volume',
        visualCue: 'Estimated total marked explicitly as Estimate',
      },
    ],
    compositionRelations: [
      { targetId: 'CMP-TBL-BASIC-DATA', relation: 'contains', required: true },
      { targetId: 'CMP-INT-SLIDER', relation: 'optional-child', required: false },
    ],
    accessibility: {
      nativeElementPreferred:
        '<table> rate schedule + labelled <input type="number|range"> + <output>',
      accessibleNameRequirement: 'Estimator inputs name unit clearly; <output> updates politely.',
      semanticStructure: 'Disclose formula and rounding rules in plain text.',
      keyboardInteractions: ['Arrow keys step slider; direct numeric entry supported'],
      focusBehavior: 'Visible focus ring on slider/input.',
      screenReaderNotes: 'Throttle live-region announcements during slider drag.',
      touchTargetPolicy: '44x44px comfortable thumb/input targets on touch.',
      reducedMotionBehavior: 'Instant numeric estimate update.',
      responsiveIntegrity: 'Rate table scrolls cleanly inside wrapper.',
      epistemicClassification: 'MIXED',
      normativeStandards: ['WCAG 2.2 SC 1.3.1', 'WCAG 2.2 SC 4.1.3'],
      requiresRuntimeVerification: [
        '<output> live announcement cadence',
        'Direct numeric input alternative',
      ],
    },
    responsiveBehavior: 'Stacks rate table and estimator vertically on narrow screens.',
    tokenDependencies: TOKEN_PRESETS.form,
    evidenceRefs: ['EVID-DOM-001', 'EVID-SYS-004'],
    antiPatternRefs: ['ANTI-CNT-001', 'ANTI-TYP-003'],
  }),
  defineDescriptor({
    id: 'CMP-PRIC-ENTERPRISE-INQUIRY',
    name: 'Enterprise Inquiry Panel',
    description:
      'Custom-contract procurement section stating verified enterprise capabilities (e.g., SSO, audit logs, SLA) and providing a low-friction contact route.',
    primaryCategory: 'pricing',
    secondaryCategories: ['forms'],
    family: 'pricing-layouts',
    granularity: 'section',
    semanticPurpose:
      'Routes custom-volume and security-review buyers to appropriate sales/procurement intake.',
    problemAddressed: 'Honesty around custom contracts without inventing fake anchor prices.',
    searchTerms: ['enterprise pricing', 'contact sales', 'custom plan', 'quote request'],
    aliases: ['custom-pricing', 'contact-sales-panel'],
    capabilities: ['factual-enterprise-scope', 'contact-routing'],
    suitableContexts: ['B2B SaaS', 'Healthcare/fintech enterprise tiers'],
    discouragedContexts: ['Self-serve indie products with no sales team'],
    misuseWarnings: [
      'Never list compliance certifications (SOC2, HIPAA, ISO) unless verified by the user.',
    ],
    directionAdaptationNotes:
      'Quiet understated band below standard tiers reinforces institutional trust.',
    contentSlots: [
      {
        name: 'summary',
        description: 'Short factual description of custom engagement.',
        required: true,
        acceptedContent: 'Prose',
      },
      {
        name: 'contactAction',
        description: 'Link to contact page or inquiry dialog.',
        required: true,
        acceptedContent: 'Button or link',
      },
    ],
    variants: [
      {
        id: 'horizontal-band',
        label: 'Horizontal Band',
        purpose: 'Compact footer-like band under multi-tier cards.',
      },
    ],
    interactionComplexity: 'LOW',
    interactionStates: [
      {
        state: 'default',
        trigger: 'Rendered',
        visualCue: 'Clean secondary surface contrasting tier cards',
      },
    ],
    compositionRelations: [{ targetId: 'CMP-INT-BUTTON', relation: 'contains', required: true }],
    accessibility: {
      nativeElementPreferred: '<section aria-labelledby> with clear heading and CTA',
      accessibleNameRequirement: 'CTA names outcome ("Contact sales" / "Request custom quote").',
      semanticStructure: 'Concise list of verified enterprise inclusions.',
      keyboardInteractions: ['Tab reaches inquiry link/button'],
      focusBehavior: 'Visible focus ring.',
      screenReaderNotes: 'No hidden qualifying asterisks without adjacent text.',
      touchTargetPolicy: 'WCAG 2.2 SC 2.5.8 24x24px AA minimum.',
      reducedMotionBehavior: 'No animation required.',
      responsiveIntegrity: 'Stacks text and button cleanly on mobile.',
      epistemicClassification: 'MIXED',
      normativeStandards: ['WCAG 2.2 SC 1.4.3', 'WCAG 2.2 SC 2.4.4'],
      requiresRuntimeVerification: ['Contrast and mobile stacking'],
    },
    responsiveBehavior: 'Horizontal split collapses to single vertical block below breakpoint.',
    tokenDependencies: TOKEN_PRESETS.card,
    evidenceRefs: ['EVID-A11Y-001'],
    antiPatternRefs: ['ANTI-CNT-001'],
  }),
  defineDescriptor({
    id: 'CMP-PRIC-BILLING-INTERVAL',
    name: 'Billing Interval Switcher',
    description:
      'Accessible control switching displayed prices between billing cadences (e.g., Monthly vs Annual) with accurate supplied totals.',
    primaryCategory: 'pricing',
    secondaryCategories: ['interactive'],
    family: 'pricing-controls',
    granularity: 'control',
    semanticPurpose: 'Lets buyers compare billing periods transparently inside the same view.',
    problemAddressed:
      'Keeps tier columns compact while exposing both monthly and annual obligations.',
    searchTerms: ['billing toggle', 'monthly annual', 'pricing switch', 'interval switcher'],
    aliases: ['billing-toggle', 'cadence-switcher'],
    capabilities: ['cadence-switch', 'total-billed-clarity', 'live-price-update'],
    suitableContexts: ['Multi-tier pricing pages offering both monthly and annual plans'],
    discouragedContexts: ['Products billed on one cadence only'],
    misuseWarnings: [
      noFakePricingGuard,
      'Always state total billed annually alongside any per-month equivalent so buyers are never misled.',
    ],
    directionAdaptationNotes:
      'Uses segmented control styling matching direction radius and focus tokens.',
    contentSlots: [
      {
        name: 'options',
        description: '2+ real supported billing intervals.',
        required: true,
        acceptedContent: 'Interval labels',
      },
    ],
    variants: [
      {
        id: 'segmented',
        label: 'Segmented Control',
        purpose: 'Clearer than ambiguous binary switch for 2+ intervals.',
      },
    ],
    interactionComplexity: 'LOW',
    interactionStates: [
      {
        state: 'selected',
        trigger: 'Active interval',
        visualCue: 'Elevated surface + high-contrast label',
        ariaOrDomNote: 'aria-checked="true" / aria-pressed="true"',
      },
    ],
    compositionRelations: [
      { targetId: 'CMP-INT-SEGMENTED-CONTROL', relation: 'uses-primitive', required: true },
    ],
    accessibility: {
      nativeElementPreferred:
        '<fieldset><legend>Billing interval</legend> radio group or segmented buttons',
      accessibleNameRequirement: 'Explicitly labels billing cadence options.',
      semanticStructure:
        'Group paired with polite live announcement noting updated billing cadence.',
      keyboardInteractions: ['Arrow keys switch radio options; Space/Enter toggles'],
      focusBehavior: 'Visible focus ring.',
      screenReaderNotes: 'Do not rely solely on badge color to highlight annual option.',
      touchTargetPolicy: 'WCAG 2.2 SC 2.5.8 24x24px AA minimum; 40-44px height recommended.',
      reducedMotionBehavior: 'Instant thumb/price swap.',
      responsiveIntegrity: 'Fits cleanly without wrapping labels weirdly at 320px.',
      epistemicClassification: 'MIXED',
      normativeStandards: ['WCAG 2.2 SC 1.3.1', 'WCAG 2.2 SC 4.1.3'],
      requiresRuntimeVerification: ['Polite announcement of price cadence change'],
    },
    responsiveBehavior: 'Stays inline centered/start-aligned, allowing wrap if 3+ options.',
    tokenDependencies: TOKEN_PRESETS.interactive,
    evidenceRefs: ['EVID-A11Y-005', 'EVID-DOM-002'],
    antiPatternRefs: ['ANTI-CNT-001'],
  }),
];
