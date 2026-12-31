import type {
  ComponentAccessibilitySpec,
  ComponentCategoryId,
  ComponentCompositionRelation,
  ComponentContentSlot,
  ComponentDescriptor,
  ComponentFrameworkSupport,
  ComponentGranularity,
  ComponentId,
  ComponentInteractionComplexity,
  ComponentInteractionState,
  ComponentRuntimeDependency,
  ComponentStateTransition,
  ComponentStylingSupport,
  ComponentTokenDependencies,
  ComponentVariant,
  VisualDirectionId,
} from '@uiforge/contracts';

export interface CategoryMeta {
  id: ComponentCategoryId;
  prefix: string;
  label: string;
  roadmapTarget: string;
  summary: string;
}

export const CANONICAL_CATEGORIES: ReadonlyArray<CategoryMeta> = Object.freeze([
  {
    id: 'navigation',
    prefix: 'NAV',
    label: 'Navigation',
    roadmapTarget: 'PH10.1-01',
    summary:
      'Wayfinding, hierarchy, headers, sidebars, breadcrumbs, tabs, pagination, and command palettes.',
  },
  {
    id: 'hero',
    prefix: 'HERO',
    label: 'Hero',
    roadmapTarget: 'PH10.1-02',
    summary:
      'Opening page compositions communicating purpose, primary action, and editorial or product framing.',
  },
  {
    id: 'forms',
    prefix: 'FORM',
    label: 'Forms',
    roadmapTarget: 'PH10.1-03',
    summary:
      'Structured data input, filtering, search, settings, multi-step flows, and validation feedback.',
  },
  {
    id: 'tables',
    prefix: 'TBL',
    label: 'Tables',
    roadmapTarget: 'PH10.1-04',
    summary:
      'Semantic tabular data presentation, sorting, filtering, selection, comparison, and high-density grids.',
  },
  {
    id: 'charts',
    prefix: 'CHRT',
    label: 'Charts',
    roadmapTarget: 'PH10.1-05',
    summary:
      'Quantitative data visualization families with honest scales, alternatives, and accessible summaries.',
  },
  {
    id: 'cards',
    prefix: 'CARD',
    label: 'Cards',
    roadmapTarget: 'PH10.1-06',
    summary:
      'Bounded self-contained content, media, metric, product, and action containers used selectively.',
  },
  {
    id: 'pricing',
    prefix: 'PRIC',
    label: 'Pricing',
    roadmapTarget: 'PH10.1-07',
    summary:
      'Honest tier, feature comparison, usage-based, billing interval, and enterprise inquiry structures.',
  },
  {
    id: 'testimonials',
    prefix: 'TEST',
    label: 'Testimonials',
    roadmapTarget: 'PH10.1-08',
    summary:
      'Verified customer proof, quotes, case studies, and reviews requiring authentic attribution.',
  },
  {
    id: 'dashboards',
    prefix: 'DASH',
    label: 'Dashboards',
    roadmapTarget: 'PH10.1-09',
    summary:
      'Multi-region compositions uniting navigation, filters, KPIs, charts, tables, and status states.',
  },
  {
    id: 'authentication',
    prefix: 'AUTH',
    label: 'Authentication',
    roadmapTarget: 'PH10.1-10',
    summary:
      'Frontend UI flows for sign-in, registration, recovery, verification, MFA, account selection, and expiry.',
  },
  {
    id: 'ecommerce',
    prefix: 'ECOM',
    label: 'Ecommerce',
    roadmapTarget: 'PH10.1-11',
    summary:
      'Catalog, product detail, variants, filtering, cart, checkout, order summary, and availability patterns.',
  },
  {
    id: 'footers',
    prefix: 'FOOT',
    label: 'Footers',
    roadmapTarget: 'PH10.1-12',
    summary:
      'Closing landmark regions providing legal links, contacts, and proportionate secondary navigation.',
  },
  {
    id: 'modals',
    prefix: 'MODL',
    label: 'Modals',
    roadmapTarget: 'PH10.1-13',
    summary:
      'True modal dialog flows enforcing focus containment, keyboard dismissal, and focus restoration.',
  },
  {
    id: 'overlays',
    prefix: 'OVRL',
    label: 'Overlays',
    roadmapTarget: 'PH10.1-14',
    summary:
      'Positioned non-modal tooltips, popovers, menus, notifications, and contextual drawers/sheets.',
  },
  {
    id: 'data-display',
    prefix: 'DATA',
    label: 'Data Display',
    roadmapTarget: 'PH10.1-15',
    summary:
      'Badges, avatars, metadata, status/progress indicators, statistics, timelines, and async states.',
  },
  {
    id: 'interactive',
    prefix: 'INT',
    label: 'Interactive',
    roadmapTarget: 'PH10.1-16',
    summary:
      'Reusable controls, toggles, disclosures, segmented controls, carousels, and drag-and-drop descriptors.',
  },
]);

export const CANONICAL_CATEGORY_IDS: ReadonlyArray<ComponentCategoryId> = Object.freeze(
  CANONICAL_CATEGORIES.map((c) => c.id),
);

export const CATEGORY_PREFIX_BY_ID: ReadonlyMap<ComponentCategoryId, string> = new Map(
  CANONICAL_CATEGORIES.map((c) => [c.id, c.prefix]),
);

export const ALL_VISUAL_DIRECTIONS: ReadonlyArray<VisualDirectionId> = Object.freeze([
  'VDIR-EDITORIAL',
  'VDIR-MINIMALIST',
  'VDIR-SWISS',
  'VDIR-BRUTALIST',
  'VDIR-CORPORATE',
  'VDIR-LUXURY',
  'VDIR-TECHNICAL',
  'VDIR-PLAYFUL',
  'VDIR-DATA-DENSE',
  'VDIR-EXPERIMENTAL',
  'VDIR-CONSUMER-FRIENDLY',
  'VDIR-INDUSTRIAL',
]);

export const DEFAULT_FRAMEWORK_SUPPORT: ReadonlyArray<ComponentFrameworkSupport> = Object.freeze([
  {
    framework: 'html',
    status: 'FRAMEWORK_AGNOSTIC_SPEC',
    notes: 'Semantic HTML pattern descriptor; contains no shipped runtime code.',
  },
  {
    framework: 'react',
    status: 'SUPPORTED_BLUEPRINT',
    notes:
      'Compatible with React 18/19 composition & approved headless primitives when implemented.',
  },
  {
    framework: 'vue',
    status: 'REQUIRES_ADAPTER',
    notes: 'Semantics translate cleanly; interactive state bindings require Vue implementation.',
  },
  {
    framework: 'svelte',
    status: 'REQUIRES_ADAPTER',
    notes: 'Semantics translate cleanly; interactive state bindings require Svelte implementation.',
  },
]);

export const DEFAULT_STYLING_SUPPORT: ReadonlyArray<ComponentStylingSupport> = Object.freeze([
  {
    system: 'css-custom-properties',
    status: 'COMPATIBLE_VIA_TOKENS',
    notes: 'Consumes Phase 09.6 tokens.css and themes.css custom properties directly.',
  },
  {
    system: 'tailwind-v4',
    status: 'COMPATIBLE_VIA_TOKENS',
    notes: 'Maps via Phase 09.6 @theme inline utility bindings referencing runtime var(--*).',
  },
  {
    system: 'tailwind-v3',
    status: 'COMPATIBLE_VIA_TOKENS',
    notes: 'Maps via optional Phase 09.6 tailwind.uiforge.config.js theme.extend preset.',
  },
  {
    system: 'css-modules',
    status: 'COMPATIBLE_VIA_TOKENS',
    notes: 'Consumes CSS custom properties without framework coupling.',
  },
]);

export function makeTokens(
  overrides: Partial<Omit<ComponentTokenDependencies, 'noHardcodedValues'>> = {},
): ComponentTokenDependencies {
  return {
    color: overrides.color ?? [
      'semantic.surface.primary',
      'semantic.foreground.primary',
      'semantic.border.subtle',
    ],
    typography: overrides.typography ?? [
      'semantic.typography.body.family',
      'semantic.typography.body.size',
      'semantic.typography.body.leading',
    ],
    spacing: overrides.spacing ?? ['semantic.space.stack-md', 'semantic.space.inline-md'],
    radius: overrides.radius ?? ['semantic.radius.control'],
    elevation: overrides.elevation ?? [],
    layout: overrides.layout ?? ['semantic.layout.container-padding'],
    responsive: overrides.responsive ?? ['semantic.layout.gutter', 'semantic.layout.section-gap'],
    motion: overrides.motion ?? ['motion.duration.state-change', 'motion.easing.ease-out'],
    focus: overrides.focus ?? ['semantic.focus.ring', 'semantic.focus.halo'],
    theme: overrides.theme ?? ['semantic.surface.canvas', 'semantic.foreground.primary'],
    noHardcodedValues: true,
  };
}

export const TOKEN_PRESETS = Object.freeze({
  navigation: makeTokens({
    color: ['semantic.surface.canvas', 'semantic.foreground.primary', 'semantic.border.subtle'],
    typography: ['semantic.typography.control.family', 'semantic.typography.control.size'],
    layout: ['semantic.sizing.control-height', 'semantic.layout.target-min'],
    motion: ['motion.duration.hover-press', 'motion.easing.ease-out'],
  }),
  hero: makeTokens({
    color: [
      'semantic.surface.canvas',
      'semantic.foreground.heading',
      'semantic.foreground.secondary',
    ],
    typography: [
      'semantic.typography.display.family',
      'semantic.typography.display.size',
      'semantic.typography.body.size',
    ],
    spacing: ['semantic.layout.section-gap', 'semantic.space.stack-lg'],
    radius: ['semantic.radius.control'],
    layout: ['semantic.layout.container-padding', 'semantic.layout.gutter'],
    motion: ['motion.duration.entrance-exit', 'motion.easing.enter'],
  }),
  form: makeTokens({
    color: [
      'component.input.bg',
      'component.input.border',
      'semantic.foreground.primary',
      'semantic.action.error.fg',
    ],
    typography: [
      'semantic.typography.label.size',
      'semantic.typography.body.size',
      'semantic.typography.caption.size',
    ],
    spacing: ['component.form.gap', 'semantic.space.stack-sm', 'semantic.space.stack-md'],
    layout: ['semantic.sizing.measure', 'semantic.layout.target-min'],
    motion: ['motion.duration.micro', 'motion.easing.ease-out'],
  }),
  table: makeTokens({
    color: [
      'semantic.surface.canvas',
      'semantic.surface.secondary',
      'semantic.foreground.primary',
      'semantic.border.subtle',
    ],
    typography: [
      'component.table.numeric.family',
      'semantic.typography.body-small.size',
      'semantic.typography.label.weight',
    ],
    spacing: ['semantic.space.inline-sm', 'semantic.space.stack-sm'],
    radius: ['semantic.radius.control'],
    layout: ['semantic.layout.container-padding', 'semantic.layout.target-min'],
    motion: ['motion.duration.micro', 'motion.easing.ease-out'],
  }),
  chart: makeTokens({
    color: [
      'semantic.surface.primary',
      'semantic.foreground.primary',
      'semantic.border.subtle',
      'semantic.action.primary-action.solid',
    ],
    typography: ['semantic.typography.caption.size', 'semantic.typography.label.size'],
    spacing: ['semantic.space.stack-sm', 'semantic.space.inline-sm'],
    radius: ['semantic.radius.control'],
    layout: ['semantic.layout.card-padding'],
    motion: ['motion.duration.state-change', 'motion.easing.ease-out'],
  }),
  card: makeTokens({
    color: ['component.card.bg', 'component.card.border', 'semantic.foreground.primary'],
    typography: ['semantic.typography.subheading.size', 'semantic.typography.body.size'],
    spacing: ['component.card.padding', 'semantic.space.stack-sm'],
    radius: ['semantic.radius.control'],
    elevation: ['semantic.elevation.card'],
    layout: ['semantic.layout.card-padding'],
  }),
  modal: makeTokens({
    color: ['semantic.surface.elevated', 'semantic.foreground.primary', 'semantic.border.default'],
    typography: ['semantic.typography.section-heading.size', 'semantic.typography.body.size'],
    spacing: ['component.dialog.padding', 'semantic.space.stack-lg'],
    radius: ['semantic.radius.control'],
    elevation: ['semantic.elevation.card'],
    layout: ['semantic.layout.container-padding', 'semantic.layout.target-min'],
    motion: ['motion.duration.overlay-dialog', 'motion.easing.enter'],
  }),
  overlay: makeTokens({
    color: ['semantic.surface.elevated', 'semantic.foreground.primary', 'semantic.border.default'],
    typography: ['semantic.typography.control.size', 'semantic.typography.caption.size'],
    spacing: ['semantic.space.inline-sm', 'semantic.space.stack-sm'],
    radius: ['semantic.radius.control'],
    elevation: ['semantic.elevation.card'],
    layout: ['semantic.layout.target-min'],
    motion: ['motion.duration.micro', 'motion.easing.ease-out'],
  }),
  dataDisplay: makeTokens({
    color: ['semantic.surface.secondary', 'semantic.foreground.primary', 'semantic.border.subtle'],
    typography: ['semantic.typography.label.size', 'semantic.typography.caption.size'],
    spacing: ['semantic.space.inline-sm', 'semantic.space.stack-sm'],
    radius: ['semantic.radius.control'],
  }),
  interactive: makeTokens({
    color: [
      'component.button.primary.bg',
      'component.button.primary.fg',
      'semantic.border.strong',
      'semantic.foreground.primary',
    ],
    typography: ['component.button.label.size', 'component.button.label.weight'],
    spacing: ['semantic.space.inline-md', 'semantic.space.stack-sm'],
    radius: ['semantic.radius.control'],
    layout: ['semantic.layout.target-min'],
    motion: ['motion.duration.hover-press', 'motion.easing.ease-out'],
  }),
});

export interface DescriptorInput {
  id: ComponentId;
  name: string;
  description: string;
  primaryCategory: ComponentCategoryId;
  secondaryCategories?: ComponentCategoryId[];
  family: string;
  granularity: ComponentGranularity;
  semanticPurpose: string;
  problemAddressed: string;
  searchTerms: string[];
  aliases?: string[];
  capabilities: string[];
  suitableContexts: string[];
  discouragedContexts: string[];
  misuseWarnings: string[];
  compatibleVisualDirections?: VisualDirectionId[];
  recommendedVisualDirections?: VisualDirectionId[];
  directionAdaptationNotes?: string;
  contentSlots: ComponentContentSlot[];
  variants: ComponentVariant[];
  interactionComplexity: ComponentInteractionComplexity;
  interactionStates: ComponentInteractionState[];
  stateTransitions?: ComponentStateTransition[];
  compositionRelations?: ComponentCompositionRelation[];
  accessibility: ComponentAccessibilitySpec;
  responsiveBehavior: string;
  tokenDependencies: ComponentTokenDependencies;
  frameworkSupport?: ComponentFrameworkSupport[];
  stylingSupport?: ComponentStylingSupport[];
  runtimeDependencies?: ComponentRuntimeDependency[];
  externalReferenceIds?: string[];
  evidenceRefs?: string[];
  antiPatternRefs?: string[];
  knownLimitations?: string[];
  nonFrontendResponsibilities?: string[];
}

export function defineDescriptor(input: DescriptorInput): ComponentDescriptor {
  return {
    $schema: 'https://schemas.uiforge.dev/v1/component-descriptor.json',
    version: '1.0.0',
    id: input.id,
    name: input.name,
    description: input.description,
    primaryCategory: input.primaryCategory,
    secondaryCategories: input.secondaryCategories ?? [],
    family: input.family,
    granularity: input.granularity,
    semanticPurpose: input.semanticPurpose,
    problemAddressed: input.problemAddressed,
    searchTerms: input.searchTerms,
    aliases: input.aliases ?? [],
    capabilities: input.capabilities,
    suitableContexts: input.suitableContexts,
    discouragedContexts: input.discouragedContexts,
    misuseWarnings: input.misuseWarnings,
    compatibleVisualDirections: input.compatibleVisualDirections ?? [...ALL_VISUAL_DIRECTIONS],
    ...(input.recommendedVisualDirections
      ? { recommendedVisualDirections: input.recommendedVisualDirections }
      : {}),
    directionAdaptationNotes:
      input.directionAdaptationNotes ??
      `Functionally compatible with all 12 visual directions; adapts density, typography, color contrast, radius, elevation, and motion for ${input.primaryCategory} through Phase 09 semantic tokens without duplicating per visual direction.`,
    contentSlots: input.contentSlots,
    variants: input.variants,
    interactionComplexity: input.interactionComplexity,
    interactionStates: input.interactionStates,
    ...(input.stateTransitions ? { stateTransitions: input.stateTransitions } : {}),
    compositionRelations: input.compositionRelations ?? [],
    accessibility: input.accessibility,
    responsiveBehavior: input.responsiveBehavior,
    tokenDependencies: input.tokenDependencies,
    frameworkSupport: input.frameworkSupport ?? DEFAULT_FRAMEWORK_SUPPORT.map((f) => ({ ...f })),
    stylingSupport: input.stylingSupport ?? DEFAULT_STYLING_SUPPORT.map((s) => ({ ...s })),
    runtimeDependencies: input.runtimeDependencies ?? [],
    availabilityStatus: 'UIFORGE_DESCRIPTOR',
    verificationStatus: 'STATIC_METADATA_VERIFIED',
    sourceProvenance: {
      originType: 'uiforge-original',
      authorOrMaintainer: 'UIForge Component Taxonomy',
      notes: 'Original semantic descriptor; contains no executable component source code.',
    },
    license: {
      status: 'OWNED_ORIGINAL',
      spdxId: 'Apache-2.0',
      obligations: ['Preserve Apache-2.0 license notice when redistributed.'],
    },
    evidenceRefs: input.evidenceRefs ?? [],
    antiPatternRefs: input.antiPatternRefs ?? [],
    ...(input.externalReferenceIds ? { externalReferenceIds: input.externalReferenceIds } : {}),
    knownLimitations: input.knownLimitations ?? [
      'Descriptor metadata only; does not ship executable UI source code or certify live runtime accessibility.',
    ],
    ...(input.nonFrontendResponsibilities
      ? { nonFrontendResponsibilities: input.nonFrontendResponsibilities }
      : {}),
  };
}
