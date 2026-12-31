import type { ComponentDescriptor } from '@uiforge/contracts';
import { TOKEN_PRESETS, defineDescriptor } from '../../shared/catalog-helpers.js';

export const CARDS_COMPONENTS: ReadonlyArray<ComponentDescriptor> = [
  defineDescriptor({
    id: 'CMP-CARD-CONTENT',
    name: 'Content Card',
    description:
      'Bounded self-contained summary unit grouping title, concise excerpt, optional metadata, and single navigation destination.',
    primaryCategory: 'cards',
    secondaryCategories: ['data-display'],
    family: 'content-cards',
    granularity: 'pattern',
    semanticPurpose: 'Groups heterogeneous editorial or resource items for browsing.',
    problemAddressed:
      'Creates scannable visual boundaries between distinct articles, guides, or resources.',
    searchTerms: ['content card', 'article card', 'post card', 'resource card'],
    aliases: ['article-card', 'blog-card'],
    capabilities: ['clear-content-hierarchy', 'single-primary-link', 'container-query-ready'],
    suitableContexts: ['Article indexes', 'Documentation cards', 'Resource libraries'],
    discouragedContexts: [
      'Dense attribute comparison (use table)',
      'Long single-column reading lists (plain ruled list is cleaner)',
    ],
    misuseWarnings: [
      'Avoid wrapping unrelated sections inside identical boxed card grids (ANTI-LAY-001).',
      'Avoid nested card-inside-card container inception (ANTI-LAY-003).',
    ],
    directionAdaptationNotes:
      'Can drop borders/shadows entirely in editorial/Swiss layouts, relying on whitespace and rules.',
    contentSlots: [
      {
        name: 'title',
        description: 'Card heading (correct outline level).',
        required: true,
        acceptedContent: 'Heading link',
      },
      {
        name: 'excerpt',
        description: 'Brief 1-3 line summary.',
        required: false,
        acceptedContent: 'Plain text',
      },
      {
        name: 'meta',
        description: 'Optional category/date/author.',
        required: false,
        acceptedContent: 'Metadata row',
      },
    ],
    variants: [
      {
        id: 'bordered',
        label: 'Bordered Flat',
        purpose: 'Clean hairline boundary without heavy drop shadow.',
      },
      {
        id: 'open-ruled',
        label: 'Unboxed Ruled',
        purpose: 'Editorial alternative avoiding card-box monotony.',
      },
    ],
    interactionComplexity: 'LOW',
    interactionStates: [
      { state: 'default', trigger: 'Idle', visualCue: 'Semantic card surface + border' },
      {
        state: 'hover-focus',
        trigger: 'Card link focused/hovered',
        visualCue: 'Subtle border/underline cue without layout jump',
      },
    ],
    accessibility: {
      nativeElementPreferred:
        '<article> with heading link (avoid wrapping whole card text in one giant <a>)',
      accessibleNameRequirement: 'Link text is concise title, not multi-paragraph text blob.',
      semanticStructure: 'Heading level matches surrounding section outline.',
      keyboardInteractions: ['Tab reaches link cleanly without redundant duplicate stops'],
      focusBehavior: 'Visible focus ring on card link or card perimeter.',
      screenReaderNotes: 'Avoid announcing full excerpt + metadata as one unreadable link name.',
      touchTargetPolicy: 'WCAG 2.2 SC 2.5.8 24x24px AA minimum.',
      reducedMotionBehavior: 'Suppress hover lift translation.',
      responsiveIntegrity: 'Fluid width governed by container queries (EVID-LAY-001).',
      epistemicClassification: 'MIXED',
      normativeStandards: ['WCAG 2.2 SC 1.3.1', 'WCAG 2.2 SC 2.4.4', 'WCAG 2.2 SC 2.4.7'],
      requiresRuntimeVerification: ['Card link clickable area vs readable text selection'],
    },
    responsiveBehavior: 'Adapts horizontal-to-vertical layout via container inline size.',
    tokenDependencies: TOKEN_PRESETS.card,
    evidenceRefs: ['EVID-LAY-001', 'EVID-HCI-002'],
    antiPatternRefs: ['ANTI-LAY-001', 'ANTI-LAY-003', 'ANTI-COM-004'],
  }),
  defineDescriptor({
    id: 'CMP-CARD-PRODUCT',
    name: 'Product Card',
    description:
      'Catalog merchandising unit uniting product photograph, name, verified price, optional variant preview, and detail/add action.',
    primaryCategory: 'cards',
    secondaryCategories: ['ecommerce'],
    family: 'commerce-cards',
    granularity: 'pattern',
    semanticPurpose: 'Supports visual browsing and rapid comparison across a product catalog.',
    problemAddressed:
      'Presents core purchase decision facts cleanly without overcrowding product grids.',
    searchTerms: ['product card', 'sku card', 'catalog item', 'shop card'],
    aliases: ['sku-card', 'merchandise-card'],
    capabilities: ['aspect-ratio-media', 'price-display', 'optional-quick-action', 'stock-honesty'],
    suitableContexts: ['Ecommerce listings', 'Search results', 'Related items'],
    discouragedContexts: ['B2B bulk SKU ordering tables (use dense table)'],
    misuseWarnings: [
      'Never fabricate discounts, crossed-out original prices, or "Only 2 left" scarcity claims.',
      'Avoid placing 4+ overlapping hover-only buttons atop product photography.',
    ],
    directionAdaptationNotes:
      'Sharp luxury editorial framing vs soft rounded consumer cards via tokens.',
    contentSlots: [
      {
        name: 'media',
        description: 'Consistent aspect-ratio product image.',
        required: true,
        acceptedContent: 'Image with descriptive alt',
      },
      {
        name: 'name',
        description: 'Product title link.',
        required: true,
        acceptedContent: 'Heading link',
      },
      {
        name: 'price',
        description: 'Supplied formatted price & currency.',
        required: true,
        acceptedContent: 'Price string',
        fabricationGuard: 'Only verified supplied pricing.',
      },
      {
        name: 'availability',
        description: 'Optional honest stock cue.',
        required: false,
        acceptedContent: 'Status text',
        fabricationGuard: 'Never invent inventory status.',
      },
    ],
    variants: [
      {
        id: 'gallery',
        label: 'Gallery Minimal',
        purpose: 'Luxury/editorial focus on photograph + crisp caption.',
      },
      {
        id: 'quick-add',
        label: 'Quick Add',
        purpose: 'Grocery/repeat-purchase catalogs with visible Add button.',
      },
    ],
    interactionComplexity: 'MEDIUM',
    interactionStates: [
      { state: 'in-stock', trigger: 'Available', visualCue: 'Normal price & action' },
      {
        state: 'out-of-stock',
        trigger: 'Unavailable',
        visualCue: 'Explicit Sold out label + disabled/notify action',
      },
    ],
    compositionRelations: [
      { targetId: 'CMP-DATA-BADGE', relation: 'optional-child', required: false },
    ],
    accessibility: {
      nativeElementPreferred: '<article> inside <ul><li>',
      accessibleNameRequirement:
        'Unique product title + accessible price/sale text ("Sale price X, original Y").',
      semanticStructure: 'Strikethrough original prices carry screen-reader text prefix.',
      keyboardInteractions: ['Tab hits product link, then optional Add button'],
      focusBehavior: 'Visible focus ring; no hover-only quick-add controls.',
      screenReaderNotes: 'Price currency and discount semantics clear.',
      nonColorStatusCues: 'Stock and sale tags carry text labels.',
      touchTargetPolicy: '44x44px recommended for Quick Add buttons on mobile.',
      reducedMotionBehavior: 'Disable image zoom hover transitions.',
      responsiveIntegrity: 'Consistent aspect ratio prevents CLS across responsive grid columns.',
      epistemicClassification: 'MIXED',
      normativeStandards: ['WCAG 2.2 SC 1.1.1', 'WCAG 2.2 SC 1.4.1', 'WCAG 2.2 SC 2.5.8'],
      requiresRuntimeVerification: ['Image aspect ratio & alt text accuracy'],
    },
    responsiveBehavior: 'Adapts cleanly from 2-column mobile grid to 3-4 column desktop grid.',
    tokenDependencies: TOKEN_PRESETS.card,
    evidenceRefs: ['EVID-LAY-001', 'EVID-DOM-001'],
    antiPatternRefs: ['ANTI-RSP-004', 'ANTI-CNT-001'],
    externalReferenceIds: ['OS-LAYT-03'],
  }),
  defineDescriptor({
    id: 'CMP-CARD-SUMMARY',
    name: 'Summary Card',
    description:
      'Concise structured snapshot aggregating key metadata, status, and one next action for an entity, order, or workflow.',
    primaryCategory: 'cards',
    secondaryCategories: ['data-display'],
    family: 'informational-cards',
    granularity: 'pattern',
    semanticPurpose: 'Distills a multi-field entity into an easily reviewed checkpoint.',
    problemAddressed: 'Supports account summaries, order recaps, and case overviews.',
    searchTerms: ['summary card', 'overview card', 'entity card', 'recap'],
    aliases: ['overview-card', 'recap-card'],
    capabilities: ['key-value-summary', 'status-cue', 'single-edit-action'],
    suitableContexts: ['Checkout recaps', 'Patient/account summaries', 'Case previews'],
    discouragedContexts: ['Multi-entity sorting/comparison (use table)'],
    misuseWarnings: [
      'Prefer a plain description list (<dl>) without heavy card chrome when there is only one summary on the page.',
    ],
    directionAdaptationNotes: 'Uses hairline dividers or quiet secondary surface.',
    contentSlots: [
      {
        name: 'heading',
        description: 'Entity or summary title.',
        required: true,
        acceptedContent: 'Heading',
      },
      {
        name: 'details',
        description: 'Concise key/value facts.',
        required: true,
        acceptedContent: 'Description list',
      },
    ],
    variants: [{ id: 'flat', label: 'Flat Summary', purpose: 'Minimal chrome for high clarity.' }],
    interactionComplexity: 'LOW',
    interactionStates: [
      { state: 'default', trigger: 'Rendered', visualCue: 'Structured key/value pairs' },
    ],
    compositionRelations: [
      { targetId: 'CMP-DATA-DESCRIPTION-LIST', relation: 'contains', required: true },
    ],
    accessibility: {
      nativeElementPreferred: '<section aria-labelledby> wrapping <dl>',
      accessibleNameRequirement: 'Summary heading identifies entity clearly.',
      semanticStructure: 'Key-value pairs use <dl>/<dt>/<dd>.',
      keyboardInteractions: ['Tab reaches optional Edit/View action'],
      focusBehavior: 'Visible focus ring on interactive links/buttons.',
      screenReaderNotes: 'Key/value relationships preserved programmatically.',
      touchTargetPolicy: 'WCAG 2.2 SC 2.5.8 24x24px AA minimum.',
      reducedMotionBehavior: 'No animation required.',
      responsiveIntegrity: 'Wraps long identifiers without destructive ellipsis truncation.',
      epistemicClassification: 'NORMATIVE_STANDARD',
      normativeStandards: ['WCAG 2.2 SC 1.3.1'],
      requiresRuntimeVerification: ['Long ID/email wrapping at 320px'],
    },
    responsiveBehavior: 'Key/value pairs stack vertically below compact container width.',
    tokenDependencies: TOKEN_PRESETS.card,
    evidenceRefs: ['EVID-LAY-001'],
    antiPatternRefs: ['ANTI-LAY-003', 'ANTI-RSP-003'],
  }),
  defineDescriptor({
    id: 'CMP-CARD-METRIC',
    name: 'Metric / KPI Card',
    description:
      'Focused single-KPI container displaying label, tabular headline value, timeframe, signed delta text, and optional lightweight trend sparkline.',
    primaryCategory: 'cards',
    secondaryCategories: ['dashboards', 'data-display'],
    family: 'metric-cards',
    granularity: 'pattern',
    semanticPurpose:
      'Surfaces a critical numerical indicator for rapid executive or operational scanning.',
    problemAddressed:
      'Summarizes health/performance at a glance without burying numbers in dense prose.',
    searchTerms: ['kpi card', 'metric card', 'stat card', 'number card'],
    aliases: ['kpi-card', 'stat-card'],
    capabilities: ['tabular-numerals', 'delta-with-timeframe', 'optional-sparkline'],
    suitableContexts: ['Dashboards', 'Monitoring overviews', 'Financial summaries'],
    discouragedContexts: [
      'Pages filled blindly with 8+ identical generic KPI cards lacking hierarchy (ANTI-LAY-001)',
    ],
    misuseWarnings: [
      'Use <p>/<span> for the headline numeral, never decorative <h1>–<h3> heading tags (Phase 09.2 rule).',
      'Never display "+12%" without explicitly labeling comparison period and polarity (good vs bad).',
    ],
    directionAdaptationNotes:
      'Dense Swiss/industrial metric strips differ sharply from spacious luxury editorial stats.',
    contentSlots: [
      {
        name: 'label',
        description: 'Metric definition.',
        required: true,
        acceptedContent: 'Plain label',
      },
      {
        name: 'value',
        description: 'Formatted current reading.',
        required: true,
        acceptedContent: 'Tabular numeral string',
        fabricationGuard: 'Only real or marked fixture data.',
      },
      {
        name: 'delta',
        description: 'Optional period comparison with arrow/text cue.',
        required: false,
        acceptedContent: 'Signed change + period',
      },
      {
        name: 'sparkline',
        description: 'Optional mini SVG trend.',
        required: false,
        acceptedContent: 'Sparkline component',
      },
    ],
    variants: [
      {
        id: 'compact-strip',
        label: 'Compact Strip',
        purpose: 'Border-divided metric strip avoiding box sprawl.',
      },
      {
        id: 'with-sparkline',
        label: 'With Sparkline',
        purpose: 'Pairs reading with compact directional trend.',
      },
    ],
    interactionComplexity: 'LOW',
    interactionStates: [
      {
        state: 'default',
        trigger: 'Loaded',
        visualCue: 'Clear hierarchy between label, value, and delta',
      },
    ],
    compositionRelations: [
      { targetId: 'CMP-CHRT-KPI-TREND', relation: 'optional-child', required: false },
    ],
    accessibility: {
      nativeElementPreferred:
        '<div>/<dl> using <p>/<span> for numerals (never decorative headings)',
      accessibleNameRequirement: 'Label precedes value logically in DOM order.',
      semanticStructure: 'Value, unit, and delta read together cleanly.',
      keyboardInteractions: ['Tab activates optional drill-down link only if interactive'],
      focusBehavior: 'Visible focus ring if drill-down enabled.',
      screenReaderNotes:
        'Signed delta states direction in text ("Up 4.2% vs prior 30 days"), not green/red alone.',
      nonColorStatusCues: 'Directional arrow + signed text + semantic status color.',
      touchTargetPolicy: 'WCAG 2.2 SC 2.5.8 24x24px AA minimum if clickable.',
      reducedMotionBehavior: 'Disable count-up number roll animations.',
      responsiveIntegrity: 'Never truncates vital digits with ellipsis.',
      epistemicClassification: 'MIXED',
      normativeStandards: ['WCAG 2.2 SC 1.3.1', 'WCAG 2.2 SC 1.4.1'],
      requiresRuntimeVerification: ['Tabular numeral stability during value updates'],
    },
    responsiveBehavior: 'Flows into 1/2/4 columns or compact divider strip by container width.',
    tokenDependencies: TOKEN_PRESETS.card,
    evidenceRefs: ['EVID-DOM-001', 'EVID-A11Y-001'],
    antiPatternRefs: ['ANTI-TYP-003', 'ANTI-LAY-001', 'ANTI-A11Y-001'],
  }),
  defineDescriptor({
    id: 'CMP-CARD-MEDIA',
    name: 'Media Card',
    description:
      'Visual-anchored card prioritizing photograph, video poster, or artwork with disciplined aspect ratio and concise caption.',
    primaryCategory: 'cards',
    family: 'media-cards',
    granularity: 'pattern',
    semanticPurpose:
      'Showcases visual works, case studies, or video items consistently across a gallery.',
    problemAddressed:
      'Prevents uneven layout shifts and cropped focal subjects across heterogeneous media.',
    searchTerms: ['media card', 'video card', 'gallery card', 'portfolio card'],
    aliases: ['gallery-card', 'thumbnail-card'],
    capabilities: ['aspect-ratio-lock', 'caption-pairing', 'duration-or-format-cue'],
    suitableContexts: ['Portfolios', 'Course catalogs', 'Video libraries', 'Photo essays'],
    discouragedContexts: ['Pure text settings or tabular numeric dashboards'],
    misuseWarnings: [
      'Always reserve intrinsic aspect-ratio to prevent CLS; supply honest alt text or empty decorative alt.',
    ],
    directionAdaptationNotes: 'Can render frameless caption-below in editorial/luxury directions.',
    contentSlots: [
      {
        name: 'media',
        description: 'Image/poster with locked aspect ratio.',
        required: true,
        acceptedContent: 'Media element',
      },
      {
        name: 'caption',
        description: 'Title and brief context below or on safe scrim.',
        required: true,
        acceptedContent: 'Text + optional link',
      },
    ],
    variants: [
      {
        id: 'frameless',
        label: 'Frameless',
        purpose: 'Media + clean caption with zero outer border box.',
      },
    ],
    interactionComplexity: 'LOW',
    interactionStates: [
      { state: 'default', trigger: 'Loaded', visualCue: 'Stable aspect-ratio frame' },
    ],
    accessibility: {
      nativeElementPreferred: '<figure> with <figcaption> or <article>',
      accessibleNameRequirement: 'Descriptive alt text for informative imagery.',
      semanticStructure: 'Caption linked clearly to media item.',
      keyboardInteractions: ['Tab activates media link or play button'],
      focusBehavior: 'Visible focus ring around link/button.',
      screenReaderNotes: 'Video duration or format included cleanly as text.',
      touchTargetPolicy: '44x44px recommended for play button overlays.',
      reducedMotionBehavior: 'Disable autoplay hover previews and zoom transforms.',
      responsiveIntegrity: 'Responsive object-fit framing avoids distortion.',
      epistemicClassification: 'NORMATIVE_STANDARD',
      normativeStandards: ['WCAG 2.2 SC 1.1.1', 'WCAG 2.2 SC 2.4.7'],
      requiresRuntimeVerification: ['CLS=0 aspect ratio and contrast of overlay badges'],
    },
    responsiveBehavior: 'Scales proportionally with container width.',
    tokenDependencies: TOKEN_PRESETS.card,
    evidenceRefs: ['EVID-LAY-001', 'EVID-HCI-003'],
    antiPatternRefs: ['ANTI-LAY-001', 'ANTI-COM-004'],
    externalReferenceIds: ['OS-LAYT-03'],
  }),
  defineDescriptor({
    id: 'CMP-CARD-ACTION',
    name: 'Action Card',
    description:
      'Focused prompt card pairing brief explanation with an explicit action button to launch a workflow or task.',
    primaryCategory: 'cards',
    secondaryCategories: ['interactive'],
    family: 'interactive-cards',
    granularity: 'pattern',
    semanticPurpose: 'Offers a clear, discrete entry point to initiate a task or quick workflow.',
    problemAddressed:
      'Guides users cleanly on onboarding hubs, empty workspaces, or tool launchers.',
    searchTerms: ['action card', 'cta card', 'quick action', 'task card'],
    aliases: ['quick-action-card', 'launcher-card'],
    capabilities: ['clear-action-verb', 'explicit-boundary', 'icon-optional'],
    suitableContexts: ['Workspace home screens', 'Empty-state guidance', 'Integration directories'],
    discouragedContexts: ['Dense lists of 20+ commands (use table or menu list instead)'],
    misuseWarnings: [
      'Never nest clickable buttons inside an outer clickable card wrapper (invalid nested interactive controls).',
    ],
    directionAdaptationNotes:
      'Subtle border elevation shifts on focus/hover without loud gradients.',
    contentSlots: [
      {
        name: 'title',
        description: 'Task name.',
        required: true,
        acceptedContent: 'Short heading',
      },
      {
        name: 'description',
        description: 'Outcome explanation.',
        required: true,
        acceptedContent: '1-2 sentences',
      },
      {
        name: 'action',
        description: 'Explicit button or link.',
        required: true,
        acceptedContent: 'Action control',
      },
    ],
    variants: [
      {
        id: 'explicit-button',
        label: 'Explicit Button',
        purpose: 'Clear CTA inside non-clickable container.',
      },
    ],
    interactionComplexity: 'LOW',
    interactionStates: [
      { state: 'default', trigger: 'Idle', visualCue: 'Clear button contrast and hierarchy' },
    ],
    compositionRelations: [{ targetId: 'CMP-INT-BUTTON', relation: 'contains', required: true }],
    accessibility: {
      nativeElementPreferred: '<article> containing one native <button> or <a> (never nested)',
      accessibleNameRequirement: 'Action verb communicates destination/effect unambiguously.',
      semanticStructure: 'No clickable <div> outer wrapper with role="button".',
      keyboardInteractions: ['Tab reaches internal action button cleanly'],
      focusBehavior: 'Visible focus ring on action button.',
      screenReaderNotes: 'Single concise accessible name per action.',
      touchTargetPolicy: 'WCAG 2.2 SC 2.5.8 24x24px AA minimum.',
      reducedMotionBehavior: 'No bounce/lift hover motion.',
      responsiveIntegrity: 'Stacks title, copy, and action button vertically on narrow widths.',
      epistemicClassification: 'NORMATIVE_STANDARD',
      normativeStandards: ['WCAG 2.2 SC 2.1.1', 'WCAG 2.2 SC 4.1.2'],
      requiresRuntimeVerification: ['No nested interactive elements inside DOM'],
    },
    responsiveBehavior: 'Adapts inline-end CTA to full-width bottom button in narrow containers.',
    tokenDependencies: TOKEN_PRESETS.card,
    evidenceRefs: ['EVID-A11Y-003', 'EVID-SYS-005'],
    antiPatternRefs: ['ANTI-A11Y-002', 'ANTI-LAY-001'],
  }),
  defineDescriptor({
    id: 'CMP-CARD-SELECTABLE',
    name: 'Selectable Choice Card',
    description:
      'Accessible radio- or checkbox-backed choice card presenting richer visual context (description, price, icon) for option selection.',
    primaryCategory: 'cards',
    secondaryCategories: ['forms', 'interactive'],
    family: 'interactive-cards',
    granularity: 'control',
    semanticPurpose:
      'Enhances visual selection when bare radio/checkbox text lacks adequate context.',
    problemAddressed: 'Clarifies plan, shipping method, role, or template selection choices.',
    searchTerms: ['selectable card', 'radio card', 'checkbox card', 'choice card', 'option card'],
    aliases: ['radio-card', 'tile-selector'],
    capabilities: ['single-or-multi-select', 'native-input-backed', 'non-color-selected-cue'],
    suitableContexts: ['Shipping option pickers', 'Billing plan selection', 'Template pickers'],
    discouragedContexts: [
      'Long lists of >8 simple text items (plain radio/checkbox list is faster)',
    ],
    misuseWarnings: [
      'Never convey selected state purely via border tint without checked radio/checkbox indicator.',
    ],
    directionAdaptationNotes:
      'Sharp border + checkmark glyph adapts seamlessly across brutalist to luxury styles.',
    contentSlots: [
      {
        name: 'input',
        description: 'Native <input type="radio|checkbox"> associated with card label.',
        required: true,
        acceptedContent: 'Native input',
      },
      {
        name: 'summary',
        description: 'Option title, concise explanation, optional cost.',
        required: true,
        acceptedContent: 'Label content',
      },
    ],
    variants: [
      {
        id: 'single-radio',
        label: 'Single Select (Radio)',
        purpose: 'Mutually exclusive choices in fieldset.',
      },
      { id: 'multi-checkbox', label: 'Multi Select (Checkbox)', purpose: 'Additive selections.' },
    ],
    interactionComplexity: 'MEDIUM',
    interactionStates: [
      { state: 'unselected', trigger: 'Default', visualCue: 'Subtle border + unchecked indicator' },
      {
        state: 'selected',
        trigger: 'Space/Click',
        visualCue: 'Strong border + filled indicator + tint',
      },
      { state: 'focus', trigger: 'Keyboard Tab/Arrows', visualCue: 'Outer focus-visible ring' },
    ],
    accessibility: {
      nativeElementPreferred: '<fieldset><legend> wrapping <label><input type="radio|checkbox">',
      accessibleNameRequirement:
        'Native input labeled concisely with option title & critical cost/detail.',
      semanticStructure:
        'Uses real radio/checkbox input (visually styled or positioned) — never clickable <div>.',
      keyboardInteractions: ['Arrow keys move between radio cards', 'Space toggles checkbox card'],
      focusBehavior:
        'Visible outer card focus-visible ring driven by :has(:focus-visible) or peer styling.',
      screenReaderNotes: 'Native checked/unchecked semantics preserved.',
      nonColorStatusCues: 'Checkmark/radio dot + strong border + surface tint.',
      touchTargetPolicy: 'Full card hit area exceeds 44x44px comfortably.',
      reducedMotionBehavior: 'Instant border/tint toggle.',
      responsiveIntegrity: 'Collapses multi-column choices into vertical stack at narrow widths.',
      epistemicClassification: 'NORMATIVE_STANDARD',
      normativeStandards: [
        'WCAG 2.2 SC 1.3.1',
        'WCAG 2.2 SC 1.4.1',
        'WCAG 2.2 SC 2.1.1',
        'WCAG 2.2 SC 4.1.2',
      ],
      requiresRuntimeVerification: [
        'Focus-visible styling on keyboard navigation',
        'Arrow-key selection inside fieldset',
      ],
    },
    responsiveBehavior:
      'Vertical stack on mobile; responsive grid only when card text fits comfortably.',
    tokenDependencies: TOKEN_PRESETS.card,
    evidenceRefs: ['EVID-A11Y-005', 'EVID-A11Y-001'],
    antiPatternRefs: ['ANTI-A11Y-001', 'ANTI-A11Y-002'],
  }),
];
