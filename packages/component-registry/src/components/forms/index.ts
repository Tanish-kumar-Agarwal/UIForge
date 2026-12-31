import type { ComponentDescriptor } from '@uiforge/contracts';
import { TOKEN_PRESETS, defineDescriptor } from '../../shared/catalog-helpers.js';

const formBackEndNote = [
  'Backend validation, sanitization, persistence, CSRF protection, rate limiting, and authorization remain server-side responsibilities.',
];

export const FORMS_COMPONENTS: ReadonlyArray<ComponentDescriptor> = [
  defineDescriptor({
    id: 'CMP-FORM-FIELD-CONTROL',
    name: 'Form Field Control',
    description:
      'Atomic accessible input unit combining persistent label, native input/textarea/select, optional helper description, and inline error message.',
    primaryCategory: 'forms',
    secondaryCategories: ['interactive'],
    family: 'form-primitives',
    granularity: 'control',
    semanticPurpose:
      'Collects one typed piece of user input with unambiguous labeling and error feedback.',
    problemAddressed: 'Eliminates placeholder-only inputs and disconnected validation errors.',
    searchTerms: ['input', 'field', 'text field', 'textarea', 'select', 'form control'],
    aliases: ['text-field', 'input-field', 'labeled-input'],
    capabilities: [
      'persistent-label',
      'helper-description',
      'inline-error-link',
      'required-cue',
      'autocomplete-hint',
    ],
    suitableContexts: ['All forms', 'Settings panels', 'Checkout inputs', 'Auth flows'],
    discouragedContexts: ['Read-only display metadata (use description list instead)'],
    misuseWarnings: [
      'Never use placeholders as a substitute for persistent visible <label> elements (ANTI-A11Y-003).',
      'Never indicate errors solely with a red border (ANTI-A11Y-001).',
    ],
    directionAdaptationNotes:
      'Border weight, radius, label spacing, and focus halo derive from form semantic tokens.',
    contentSlots: [
      {
        name: 'label',
        description: 'Visible <label for="..."> element.',
        required: true,
        acceptedContent: 'Concise field name',
      },
      {
        name: 'control',
        description: 'Native <input>, <select>, or <textarea>.',
        required: true,
        acceptedContent: 'Native form element',
      },
      {
        name: 'description',
        description: 'Optional format or privacy guidance linked via aria-describedby.',
        required: false,
        acceptedContent: 'Helper text',
      },
      {
        name: 'error',
        description: 'Inline remediation message linked via aria-describedby when invalid.',
        required: false,
        acceptedContent: 'Plain-language error text',
      },
    ],
    variants: [
      { id: 'text', label: 'Text Input', purpose: 'Single-line string/email/url/number entry.' },
      { id: 'textarea', label: 'Textarea', purpose: 'Multi-line prose input.' },
      { id: 'select', label: 'Native Select', purpose: 'Accessible finite option picker.' },
    ],
    interactionComplexity: 'LOW',
    interactionStates: [
      {
        state: 'default',
        trigger: 'Idle',
        visualCue: 'Semantic input border >=3:1 contrast vs surface',
      },
      { state: 'focus', trigger: 'Keyboard/pointer focus', visualCue: 'Dual-ring focus indicator' },
      {
        state: 'invalid',
        trigger: 'Validation failure',
        visualCue: 'Border + icon + text message',
        ariaOrDomNote: 'aria-invalid="true" + aria-describedby',
      },
      {
        state: 'disabled',
        trigger: 'Non-editable state',
        visualCue: 'Muted surface, native disabled attribute',
      },
    ],
    accessibility: {
      nativeElementPreferred: '<label htmlFor> + <input|textarea|select>',
      accessibleNameRequirement:
        'Programmatically associated persistent <label> for every control.',
      semanticStructure:
        'Link helper & error messages via aria-describedby; set aria-invalid="true" only on validation failure.',
      keyboardInteractions: [
        'Tab focuses control',
        'Native typing/arrow/select behavior preserved',
      ],
      focusBehavior:
        'Visible focus ring using semantic.focus.ring; avoid scrolling errors off-screen.',
      screenReaderNotes: 'Announce label, required state, format description, and error together.',
      errorCommunication: 'Plain language stating what failed and how to fix it (EVID-SYS-004).',
      nonColorStatusCues: 'Pair error/valid border with icon and explicit text message.',
      touchTargetPolicy:
        'WCAG 2.2 SC 2.5.8 24x24px AA minimum; >=40-44px height recommended on touch.',
      reducedMotionBehavior: 'Instant border/ring transitions.',
      responsiveIntegrity: 'Full-width flexible input without overflowing 320px container.',
      epistemicClassification: 'NORMATIVE_STANDARD',
      normativeStandards: [
        'WCAG 2.2 SC 1.3.1',
        'WCAG 2.2 SC 1.3.5',
        'WCAG 2.2 SC 1.4.11',
        'WCAG 2.2 SC 3.3.1',
        'WCAG 2.2 SC 3.3.2',
      ],
      requiresRuntimeVerification: [
        'Border contrast >= 3:1 (SC 1.4.11)',
        'Screen-reader error announcement on submit',
      ],
    },
    responsiveBehavior: 'Fills available column width up to comfortable reading measure.',
    tokenDependencies: TOKEN_PRESETS.form,
    evidenceRefs: ['EVID-SYS-004', 'EVID-A11Y-002', 'EVID-A11Y-003'],
    antiPatternRefs: ['ANTI-A11Y-003', 'ANTI-A11Y-001', 'ANTI-COL-001'],
    externalReferenceIds: ['OS-COMP-03', 'OS-D2C-05'],
    nonFrontendResponsibilities: formBackEndNote,
  }),
  defineDescriptor({
    id: 'CMP-FORM-FIELD-GROUP',
    name: 'Form Field Group',
    description:
      'Semantic grouping container (<fieldset>/<legend>) uniting related inputs such as address lines, checkbox sets, or radio choices.',
    primaryCategory: 'forms',
    family: 'form-structure',
    granularity: 'pattern',
    semanticPurpose: 'Communicates shared topical context across multiple related form controls.',
    problemAddressed:
      'Prevents ambiguous standalone labels when several controls answer one grouped question.',
    searchTerms: ['fieldset', 'legend', 'form group', 'form section', 'related fields'],
    aliases: ['fieldset-group', 'input-group'],
    capabilities: ['semantic-grouping', 'shared-description', 'group-validation'],
    suitableContexts: [
      'Shipping addresses',
      'Radio/checkbox option clusters',
      'Preference sections',
    ],
    discouragedContexts: ['Unrelated fields grouped only for visual grid symmetry'],
    misuseWarnings: ['Never replace <fieldset>/<legend> with unassociated visual <div> cards.'],
    directionAdaptationNotes:
      'Can render as bare ruled section or subtle surface depending on visual density.',
    contentSlots: [
      {
        name: 'legend',
        description: 'Short group prompt (<legend>).',
        required: true,
        acceptedContent: 'Plain question or section title',
      },
      {
        name: 'fields',
        description: 'Child field controls or choice controls.',
        required: true,
        acceptedContent: '2+ related inputs',
      },
    ],
    variants: [
      {
        id: 'stacked',
        label: 'Stacked',
        purpose: 'Single-column vertical scan path (default best readability).',
      },
      {
        id: 'paired-row',
        label: 'Paired Row',
        purpose: 'Short coupled fields (e.g., city + postal code).',
      },
    ],
    interactionComplexity: 'LOW',
    interactionStates: [
      {
        state: 'default',
        trigger: 'Idle',
        visualCue: 'Subtle divider or spacing separating group',
      },
    ],
    compositionRelations: [
      { targetId: 'CMP-FORM-FIELD-CONTROL', relation: 'contains', required: true },
    ],
    accessibility: {
      nativeElementPreferred: '<fieldset> + <legend>',
      landmarkOrRole: 'group',
      accessibleNameRequirement: 'First child <legend> names the entire control group.',
      semanticStructure: 'Group-level error/helper attached to fieldset via aria-describedby.',
      keyboardInteractions: ['Standard sequential Tab order across child fields'],
      focusBehavior: 'Logical top-to-bottom focus flow.',
      screenReaderNotes: 'Legend announced when entering the first field in the group.',
      touchTargetPolicy: 'Minimum spacing prevents accidental adjacent input taps.',
      reducedMotionBehavior: 'No animation required.',
      responsiveIntegrity: 'Paired rows collapse to single column on narrow screens.',
      epistemicClassification: 'NORMATIVE_STANDARD',
      normativeStandards: ['WCAG 2.2 SC 1.3.1', 'WCAG 2.2 SC 3.3.2'],
      requiresRuntimeVerification: ['Verify legend announcement order in NVDA/VoiceOver'],
    },
    responsiveBehavior: 'Always collapses multi-field rows to 1-column stack on mobile.',
    tokenDependencies: TOKEN_PRESETS.form,
    evidenceRefs: ['EVID-HCI-002', 'EVID-SYS-004'],
    antiPatternRefs: ['ANTI-A11Y-003'],
    nonFrontendResponsibilities: formBackEndNote,
  }),
  defineDescriptor({
    id: 'CMP-FORM-SEARCH',
    name: 'Search Form',
    description:
      'Accessible search landmark combining labelled search input, clear button, submit action, and optional live suggestion feedback.',
    primaryCategory: 'forms',
    secondaryCategories: ['navigation'],
    family: 'query-forms',
    granularity: 'pattern',
    semanticPurpose: 'Lets users query content collections directly by keyword or identifier.',
    problemAddressed:
      'Speeds retrieval across documentation, catalogs, tables, and command interfaces.',
    searchTerms: ['search', 'search bar', 'query input', 'find'],
    aliases: ['search-box', 'search-bar'],
    capabilities: [
      'clear-control',
      'submit-action',
      'debounced-optional',
      'keyboard-shortcut-ready',
    ],
    suitableContexts: ['Documentation', 'Ecommerce catalogs', 'Data tables', 'Command palettes'],
    discouragedContexts: ['Short single-screen static pages with minimal content'],
    misuseWarnings: [
      'Always wrap global search forms in <search> or role="search" landmark with accessible label.',
    ],
    directionAdaptationNotes:
      'Compact inline pill or crisp rectangular technical field via tokens.',
    contentSlots: [
      {
        name: 'input',
        description: 'input[type="search"] with explicit label (visible or sr-only).',
        required: true,
        acceptedContent: 'Search input',
      },
      {
        name: 'clearButton',
        description: 'Optional clear control visible when value is non-empty.',
        required: false,
        acceptedContent: 'Labeled button',
      },
      {
        name: 'submitButton',
        description: 'Explicit submit action for discoverability.',
        required: false,
        acceptedContent: 'Button',
      },
    ],
    variants: [
      {
        id: 'instant',
        label: 'Instant Filter',
        purpose: 'Filters client-side rows without submit roundtrip.',
      },
      {
        id: 'submitted',
        label: 'Submitted Query',
        purpose: 'Explicit submit triggers search results page.',
      },
    ],
    interactionComplexity: 'MEDIUM',
    interactionStates: [
      { state: 'empty', trigger: 'No text', visualCue: 'Search icon + placeholder hint' },
      { state: 'populated', trigger: 'User types query', visualCue: 'Clear button appears' },
    ],
    compositionRelations: [
      { targetId: 'CMP-INT-BUTTON', relation: 'optional-child', required: false },
    ],
    accessibility: {
      nativeElementPreferred: '<search><form role="search"><input type="search">',
      landmarkOrRole: 'search',
      accessibleNameRequirement:
        'Explicit label on search input and clear button ("Clear search").',
      semanticStructure: 'Semantic search landmark wrapping form.',
      keyboardInteractions: [
        'Enter submits query',
        'Escape clears query when safe (without unexpectedly closing parent dialog)',
      ],
      focusBehavior: 'Clicking clear restores focus to input.',
      screenReaderNotes: 'Polite live region announces result count after query completes.',
      touchTargetPolicy: 'WCAG 2.2 SC 2.5.8 24x24px AA minimum on clear/submit icons.',
      reducedMotionBehavior: 'No animated loading spinner bounce; static indicator allowed.',
      responsiveIntegrity:
        'Expands cleanly without colliding with adjacent header actions at 320px.',
      epistemicClassification: 'MIXED',
      normativeStandards: ['WCAG 2.2 SC 1.3.1', 'WCAG 2.2 SC 2.1.1', 'WCAG 2.2 SC 4.1.3'],
      requiresRuntimeVerification: ['Live region result-count announcement timing'],
    },
    responsiveBehavior: 'Collapses to trigger icon or full-width bar inside narrow headers.',
    tokenDependencies: TOKEN_PRESETS.form,
    evidenceRefs: ['EVID-A11Y-003', 'EVID-SYS-005'],
    antiPatternRefs: ['ANTI-A11Y-003'],
    externalReferenceIds: ['OS-ICON-01'],
    nonFrontendResponsibilities: [
      'Search indexing, query injection prevention, and server pagination remain backend responsibilities.',
    ],
  }),
  defineDescriptor({
    id: 'CMP-FORM-MULTI-STEP',
    name: 'Multi-Step Form',
    description:
      'Guided sequential workflow splitting extensive data entry into bounded, validated steps with progress indicator and reversible navigation.',
    primaryCategory: 'forms',
    secondaryCategories: ['navigation'],
    family: 'workflow-forms',
    granularity: 'workflow',
    semanticPurpose:
      'Reduces cognitive overload on lengthy onboarding, intake, or checkout processes.',
    problemAddressed:
      'Prevents abandonment and validation fatigue across complex multi-section submissions.',
    searchTerms: ['wizard', 'stepper', 'multi-step', 'onboarding form', 'guided flow'],
    aliases: ['form-wizard', 'stepper-form'],
    capabilities: [
      'step-progression',
      'per-step-validation',
      'draft-state-preservation',
      'review-step',
    ],
    suitableContexts: [
      'Account onboarding',
      'Checkout workflows',
      'Healthcare intake',
      'Complex creation flows',
    ],
    discouragedContexts: ['Simple 2-4 field forms where one screen is faster'],
    misuseWarnings: [
      'Never discard previously entered values when navigating back to an earlier step.',
    ],
    directionAdaptationNotes:
      'Linear step bar or numbered editorial header aligned with direction density.',
    contentSlots: [
      {
        name: 'progress',
        description: 'Step indicator displaying current step and completion.',
        required: true,
        acceptedContent: 'Ordered step list',
      },
      {
        name: 'activeStepFields',
        description: 'Field groups scoped to current step.',
        required: true,
        acceptedContent: 'Form field groups',
      },
      {
        name: 'stepActions',
        description: 'Back, Next/Continue, and final Submit controls.',
        required: true,
        acceptedContent: 'Action buttons',
      },
    ],
    variants: [
      { id: 'linear', label: 'Linear Mandatory', purpose: 'Steps require prior step validity.' },
      {
        id: 'free-jump',
        label: 'Free Navigation',
        purpose: 'Users jump between completed or optional sections.',
      },
    ],
    interactionComplexity: 'HIGH',
    interactionStates: [
      {
        state: 'step-editing',
        trigger: 'Active step',
        visualCue: 'Current step highlighted',
        ariaOrDomNote: 'aria-current="step"',
      },
      {
        state: 'step-invalid',
        trigger: 'Advance fails validation',
        visualCue: 'Error summary + focus on first invalid field',
      },
      {
        state: 'submitting',
        trigger: 'Final submit',
        visualCue: 'Disabled double-submit + status cue',
      },
    ],
    stateTransitions: [
      {
        from: 'step-editing',
        event: 'NEXT_VALID',
        to: 'next-step',
        guard: 'Current step validates',
      },
      { from: 'step-editing', event: 'NEXT_INVALID', to: 'step-invalid' },
      { from: 'step-editing', event: 'BACK', to: 'previous-step' },
    ],
    compositionRelations: [
      { targetId: 'CMP-FORM-FIELD-GROUP', relation: 'contains', required: true },
      { targetId: 'CMP-FORM-SUBMISSION-STATE', relation: 'contains', required: true },
      { targetId: 'CMP-DATA-PROGRESS-INDICATOR', relation: 'contains', required: true },
    ],
    accessibility: {
      nativeElementPreferred: '<form> + <ol> step list with aria-current="step"',
      accessibleNameRequirement:
        'Each step section has heading; progress nav labeled "Form steps".',
      semanticStructure: 'Move focus to new step heading (tabindex="-1") on step change.',
      keyboardInteractions: [
        'Enter submits/advances when appropriate',
        'Tab follows current step controls only',
      ],
      focusBehavior:
        'Focus shifts to step heading on advance/back; to error summary on failed validation.',
      screenReaderNotes: 'Current step announced via aria-current="step" and title update.',
      errorCommunication: 'Combine error summary at top of step with inline field messages.',
      touchTargetPolicy: '44x44px recommended for Back/Continue actions on mobile.',
      reducedMotionBehavior: 'Swap step panels instantaneously without horizontal slide.',
      responsiveIntegrity: 'Collapse full step labels to "Step X of Y" on narrow viewports.',
      epistemicClassification: 'MIXED',
      normativeStandards: [
        'WCAG 2.2 SC 1.3.1',
        'WCAG 2.2 SC 2.4.3',
        'WCAG 2.2 SC 3.3.1',
        'WCAG 2.2 SC 3.3.4',
      ],
      requiresRuntimeVerification: [
        'Focus movement between steps',
        'Back-button data preservation',
      ],
    },
    responsiveBehavior:
      'Vertical compact step summary on mobile; horizontal progress bar on wider layouts.',
    tokenDependencies: TOKEN_PRESETS.form,
    evidenceRefs: ['EVID-SYS-004', 'EVID-HCI-002'],
    antiPatternRefs: ['ANTI-INT-004', 'ANTI-A11Y-003'],
    nonFrontendResponsibilities: formBackEndNote,
  }),
  defineDescriptor({
    id: 'CMP-FORM-SETTINGS',
    name: 'Settings Form',
    description:
      'Structured preference and configuration surface grouping account, notification, security, or workspace settings with explicit save/revert cues.',
    primaryCategory: 'forms',
    secondaryCategories: ['dashboards'],
    family: 'configuration-forms',
    granularity: 'composition',
    semanticPurpose: 'Lets users inspect and update persistent product preferences safely.',
    problemAddressed:
      'Prevents accidental destructive changes and ambiguity between unsaved drafts vs committed settings.',
    searchTerms: [
      'settings',
      'preferences',
      'configuration',
      'account settings',
      'workspace settings',
    ],
    aliases: ['preferences-form', 'config-panel'],
    capabilities: [
      'dirty-state-bar',
      'sectioned-preferences',
      'explicit-save-revert',
      'danger-zone-separation',
    ],
    suitableContexts: [
      'SaaS settings',
      'Developer tooling',
      'Admin configuration',
      'Account portals',
    ],
    discouragedContexts: ['Anonymous one-off marketing inquiries'],
    misuseWarnings: [
      'Mixing auto-saving toggles with manual-save inputs on one screen causes lost edits.',
      'Dangerous destructive settings require isolation and explicit confirmation (ANTI-INT-004).',
    ],
    directionAdaptationNotes:
      'Scales cleanly into two-column label/control rows on desktop and stacked rows on mobile.',
    contentSlots: [
      {
        name: 'sectionHeading',
        description: 'Title and short scope note per setting group.',
        required: true,
        acceptedContent: 'Heading + helper',
      },
      {
        name: 'controls',
        description: 'Grouped inputs, switches, radios, and selects.',
        required: true,
        acceptedContent: 'Form controls',
      },
      {
        name: 'saveBar',
        description: 'Explicit Save/Discard controls or clear auto-save status.',
        required: true,
        acceptedContent: 'Buttons + status text',
      },
    ],
    variants: [
      {
        id: 'manual-save',
        label: 'Manual Save',
        purpose: 'Explicit Save/Discard bar when edits are dirty.',
      },
      {
        id: 'immediate-toggle',
        label: 'Auto-Save Preferences',
        purpose: 'Independent switches with explicit saved confirmation.',
      },
    ],
    interactionComplexity: 'MEDIUM',
    interactionStates: [
      { state: 'clean', trigger: 'Matches stored settings', visualCue: 'Save disabled or hidden' },
      {
        state: 'dirty',
        trigger: 'Unsaved edits present',
        visualCue: 'Explicit unsaved indicator + Save/Reset enabled',
      },
      { state: 'saved', trigger: 'Persist succeeded', visualCue: 'Polite confirmation message' },
    ],
    compositionRelations: [
      { targetId: 'CMP-FORM-FIELD-GROUP', relation: 'contains', required: true },
      { targetId: 'CMP-INT-SWITCH', relation: 'optional-child', required: false },
      {
        targetId: 'CMP-MODL-DESTRUCTIVE-CONFIRM',
        relation: 'optional-child',
        required: false,
        notes: 'Guards destructive settings.',
      },
    ],
    accessibility: {
      nativeElementPreferred: '<form> with <fieldset> sections and role="status" save notice',
      accessibleNameRequirement: 'Each section titled; save/discard buttons state clear action.',
      semanticStructure:
        'Separate standard settings from destructive danger-zone controls visually and semantically.',
      keyboardInteractions: [
        'Tab traverses controls',
        'Save reachable cleanly without obstructing focused controls',
      ],
      focusBehavior: 'Do not trap focus inside sticky dirty-save bar; ensure SC 2.4.11 visibility.',
      screenReaderNotes: 'Announce saved/failed status politely via aria-live="polite".',
      errorCommunication: 'Surface field-level errors and prevent silent discard on failed save.',
      touchTargetPolicy: 'WCAG 2.2 SC 2.5.8 24x24px AA minimum; 44px for touch switches.',
      reducedMotionBehavior: 'Instant dirty-bar appearance.',
      responsiveIntegrity:
        'Collapses description/control split layout to single column on narrow viewports.',
      epistemicClassification: 'MIXED',
      normativeStandards: ['WCAG 2.2 SC 2.4.11', 'WCAG 2.2 SC 3.3.4', 'WCAG 2.2 SC 4.1.3'],
      requiresRuntimeVerification: [
        'Sticky save bar never obscures focused inputs',
        'Unsaved change warning behavior',
      ],
    },
    responsiveBehavior: 'Two-column label/control rows stack vertically on mobile.',
    tokenDependencies: TOKEN_PRESETS.form,
    evidenceRefs: ['EVID-SYS-004', 'EVID-DOM-002'],
    antiPatternRefs: ['ANTI-INT-004', 'ANTI-A11Y-003'],
    nonFrontendResponsibilities: formBackEndNote,
  }),
  defineDescriptor({
    id: 'CMP-FORM-FILTERING',
    name: 'Filtering Form',
    description:
      'Faceted filter bar or sidebar panel narrowing tables, dashboards, or ecommerce catalogs by multiple explicit criteria.',
    primaryCategory: 'forms',
    secondaryCategories: ['tables', 'ecommerce', 'dashboards'],
    family: 'query-forms',
    granularity: 'pattern',
    semanticPurpose:
      'Lets users slice large datasets predictably and reset active criteria easily.',
    problemAddressed: 'Avoids forcing manual browsing through hundreds of records or products.',
    searchTerms: ['filter', 'facets', 'filter bar', 'refine results', 'faceted search'],
    aliases: ['filter-bar', 'facet-panel'],
    capabilities: ['multi-facet-filter', 'active-filter-chips', 'clear-all-reset', 'result-count'],
    suitableContexts: ['Ecommerce listings', 'Analytical dashboards', 'Data tables', 'Logs/audits'],
    discouragedContexts: ['Small static lists with <10 items'],
    misuseWarnings: [
      'Applying filters without surfacing active filter count/chips makes empty results look broken.',
    ],
    directionAdaptationNotes:
      'Horizontal toolbar for compact SaaS tables; left facet rail or drawer for ecommerce.',
    contentSlots: [
      {
        name: 'facets',
        description: 'Checkboxes, selects, date/price ranges.',
        required: true,
        acceptedContent: 'Grouped filter controls',
      },
      {
        name: 'activeSummary',
        description: 'Removable chips + Reset All button.',
        required: true,
        acceptedContent: 'Filter chip list + button',
      },
    ],
    variants: [
      {
        id: 'inline-toolbar',
        label: 'Inline Toolbar',
        purpose: 'Compact row directly above tables/charts.',
      },
      {
        id: 'sidebar-facets',
        label: 'Facet Rail',
        purpose: 'Persistent desktop facet column collapsing to drawer.',
      },
    ],
    interactionComplexity: 'MEDIUM',
    interactionStates: [
      {
        state: 'unfiltered',
        trigger: 'Default',
        visualCue: 'Clean criteria with Clear hidden/disabled',
      },
      {
        state: 'filtered',
        trigger: '1+ active criterion',
        visualCue: 'Active chip count + Clear all visible',
      },
    ],
    compositionRelations: [
      { targetId: 'CMP-FORM-SEARCH', relation: 'optional-child', required: false },
      {
        targetId: 'CMP-DATA-BADGE',
        relation: 'optional-child',
        required: false,
        notes: 'Displays active removable filter tags.',
      },
    ],
    accessibility: {
      nativeElementPreferred: '<form aria-label="Filters"> with <fieldset> per facet group',
      accessibleNameRequirement:
        'Each removable filter chip names both field and value (e.g., "Remove status filter: Open").',
      semanticStructure: 'Group facet checkboxes/radios inside fieldsets.',
      keyboardInteractions: [
        'Tab traverses facets and removable chips',
        'Space toggles checkbox facets',
      ],
      focusBehavior:
        'Removing a chip moves focus safely to next chip, Clear button, or result heading.',
      screenReaderNotes: 'Announce updated matching count politely via aria-live="polite".',
      touchTargetPolicy: 'WCAG 2.2 SC 2.5.8 24x24px AA minimum.',
      reducedMotionBehavior: 'Instant result updates.',
      responsiveIntegrity: 'Moves sidebar facets into labelled Filter drawer button on mobile.',
      epistemicClassification: 'MIXED',
      normativeStandards: ['WCAG 2.2 SC 1.3.1', 'WCAG 2.2 SC 4.1.3'],
      requiresRuntimeVerification: [
        'Focus retention after chip removal',
        'Filter drawer escape handling',
      ],
    },
    responsiveBehavior:
      'Inline bar wraps gracefully; sidebar rail moves behind mobile drawer button.',
    tokenDependencies: TOKEN_PRESETS.form,
    evidenceRefs: ['EVID-SYS-005', 'EVID-HCI-002'],
    antiPatternRefs: ['ANTI-INT-003', 'ANTI-RSP-001'],
    nonFrontendResponsibilities: [
      'Backend filter parameter validation and query performance remain server-side.',
    ],
  }),
  defineDescriptor({
    id: 'CMP-FORM-SUBMISSION-STATE',
    name: 'Form Submission & Validation State',
    description:
      'Coordinated feedback pattern presenting error summaries, submitting/pending states, optimistic cues, and explicit confirmation outcomes.',
    primaryCategory: 'forms',
    secondaryCategories: ['data-display'],
    family: 'form-feedback',
    granularity: 'pattern',
    semanticPurpose: 'Communicates unambiguous form submission lifecycle and recovery actions.',
    problemAddressed:
      'Eliminates silent failures, accidental double-submissions, and cryptic error messages.',
    searchTerms: ['form error', 'validation summary', 'form submit', 'form status', 'feedback'],
    aliases: ['error-summary', 'submit-feedback'],
    capabilities: ['error-summary-links', 'pending-guard', 'success-banner', 'retry-recovery'],
    suitableContexts: ['Any form executing submit/save actions'],
    discouragedContexts: ['Pure read-only search displays without mutating submissions'],
    misuseWarnings: [
      'Never claim submission succeeded unless confirmed by actual response/callback.',
    ],
    directionAdaptationNotes:
      'Uses semantic status color tokens paired with iconography and explicit copy.',
    contentSlots: [
      {
        name: 'statusRegion',
        description: 'Live error summary or success confirmation.',
        required: true,
        acceptedContent: 'Role alert/status block',
      },
      {
        name: 'submitControl',
        description: 'Action button reflecting pending/retry state.',
        required: true,
        acceptedContent: 'Button with busy cue',
      },
    ],
    variants: [
      {
        id: 'error-summary',
        label: 'Error Summary',
        purpose: 'Top anchor list jumping directly to each invalid field.',
      },
      {
        id: 'pending-confirm',
        label: 'Pending + Confirm',
        purpose: 'Busy guard preventing duplicate submissions.',
      },
    ],
    interactionComplexity: 'MEDIUM',
    interactionStates: [
      { state: 'idle', trigger: 'Ready', visualCue: 'Normal submit control' },
      {
        state: 'pending',
        trigger: 'Submitted',
        visualCue: 'Busy state + aria-disabled prevents double submit',
      },
      {
        state: 'error',
        trigger: 'Validation/request failed',
        visualCue: 'Alert banner with linked fields/retry',
      },
      {
        state: 'success',
        trigger: 'Confirmed success',
        visualCue: 'Status confirmation + next step',
      },
    ],
    accessibility: {
      nativeElementPreferred:
        'role="alert" (errors) / role="status" (success) + anchor links to fields',
      accessibleNameRequirement: 'Error summary heading clearly states number of issues.',
      semanticStructure: 'Link each summary bullet directly to its field id.',
      keyboardInteractions: ['Enter on error summary link focuses target field'],
      focusBehavior: 'Focus moves to error summary heading (tabindex="-1") upon failed submit.',
      screenReaderNotes: 'Avoid aria-disabled disappearing button focus while pending.',
      errorCommunication: 'Actionable plain-language remediation (EVID-SYS-004).',
      nonColorStatusCues: 'Icon + bold heading + color token.',
      touchTargetPolicy: 'WCAG 2.2 SC 2.5.8 24x24px AA minimum on anchor error links.',
      reducedMotionBehavior: 'No shake animation on invalid submit.',
      responsiveIntegrity: 'Wraps multi-line errors cleanly without clipping.',
      epistemicClassification: 'NORMATIVE_STANDARD',
      normativeStandards: [
        'WCAG 2.2 SC 1.4.1',
        'WCAG 2.2 SC 3.3.1',
        'WCAG 2.2 SC 3.3.3',
        'WCAG 2.2 SC 4.1.3',
      ],
      requiresRuntimeVerification: ['Live-region announcement without duplicate chatter'],
    },
    responsiveBehavior: 'Full-width inline alert directly above form actions.',
    tokenDependencies: TOKEN_PRESETS.form,
    evidenceRefs: ['EVID-SYS-004', 'EVID-A11Y-001'],
    antiPatternRefs: ['ANTI-A11Y-001'],
    nonFrontendResponsibilities: [
      'Server-side idempotency keys and persistence checks remain backend responsibilities.',
    ],
  }),
];
