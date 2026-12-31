import type { ComponentDescriptor } from '@uiforge/contracts';
import { TOKEN_PRESETS, defineDescriptor } from '../../shared/catalog-helpers.js';

const modalA11y = (role: 'dialog' | 'alertdialog', extra: string[] = []) => ({
  nativeElementPreferred: `<dialog> (native showModal()) or role="${role}" via Radix/React Aria headless primitive`,
  landmarkOrRole: `${role} (aria-modal="true")`,
  accessibleNameRequirement:
    'aria-labelledby pointing to visible dialog heading; optional aria-describedby for summary.',
  semanticStructure:
    'True modal marks background inert, contains Tab focus inside, and restores focus to trigger on close.',
  keyboardInteractions: [
    'Tab/Shift+Tab cycles strictly inside dialog',
    role === 'alertdialog'
      ? 'Escape dismissal policy explicit; primary safe action easy to reach'
      : 'Escape dismisses cleanly',
  ],
  focusBehavior:
    'Initial focus enters logical safe element (never destructive Confirm automatically); closing restores trigger focus.',
  screenReaderNotes: `Announces ${role} role and title immediately on open. Metadata alone never proves runtime accessibility.`,
  touchTargetPolicy: '44x44px recommended on mobile dialog action buttons and Close trigger.',
  reducedMotionBehavior: 'Disable zoom/fade/backdrop blur animations; open/close instantly.',
  responsiveIntegrity:
    'Scrollable inner body with fixed/reachable footer actions at 320px and short viewports.',
  epistemicClassification: 'MIXED' as const,
  normativeStandards: [
    'WCAG 2.2 SC 2.1.1',
    'WCAG 2.2 SC 2.1.2',
    'WCAG 2.2 SC 2.4.3',
    'WCAG 2.2 SC 4.1.2',
  ],
  requiresRuntimeVerification: [
    'Actual focus trap containment & no escape into inert background',
    'Focus restoration to trigger element after close',
    'Screen-reader announcement on open in NVDA/VoiceOver',
    ...extra,
  ],
});

const modalTransitions = [
  { from: 'closed', event: 'OPEN', to: 'open' },
  { from: 'open', event: 'ESCAPE_OR_DISMISS', to: 'closed' },
  { from: 'open', event: 'SUBMIT_OR_CONFIRM', to: 'submitting' },
  { from: 'submitting', event: 'SUCCEED', to: 'closed' },
  { from: 'submitting', event: 'FAIL', to: 'error' },
  { from: 'error', event: 'RETRY_OR_CANCEL', to: 'open' },
];

export const MODALS_COMPONENTS: ReadonlyArray<ComponentDescriptor> = [
  defineDescriptor({
    id: 'CMP-MODL-DIALOG',
    name: 'Modal Dialog',
    description:
      'General-purpose modal dialog interrupting the current page to present focused contextual details or a bounded secondary task.',
    primaryCategory: 'modals',
    secondaryCategories: ['overlays', 'interactive'],
    family: 'modal-dialogs',
    granularity: 'pattern',
    semanticPurpose:
      'Focuses complete user attention on a brief interrupting task without losing underlying page context.',
    problemAddressed:
      'Keeps quick detail views or decisions scoped cleanly without full-page navigation.',
    searchTerms: ['modal', 'dialog', 'popup', 'lightbox', 'overlay dialog'],
    aliases: ['dialog', 'modal-window'],
    capabilities: ['focus-containment', 'escape-dismiss', 'focus-restoration', 'inert-background'],
    suitableContexts: [
      'Focused inspections',
      'Short secondary actions',
      'Keyboard command wrapper',
    ],
    discouragedContexts: [
      'Long multi-section pages',
      'Passive marketing announcements or newsletter popups',
    ],
    misuseWarnings: [
      'Never hand-roll modal focus traps when native <dialog> or Radix/React Aria primitives are available (ADR-006).',
      'Never stack modal dialogs inside modal dialogs.',
    ],
    contentSlots: [
      {
        name: 'title',
        description: 'Dialog heading referenced by aria-labelledby.',
        required: true,
        acceptedContent: 'Heading text',
      },
      {
        name: 'body',
        description: 'Scrollable task or information content.',
        required: true,
        acceptedContent: 'Prose/content',
      },
      {
        name: 'actions',
        description: 'Explicit close/confirm footer actions.',
        required: true,
        acceptedContent: 'Buttons',
      },
    ],
    variants: [
      {
        id: 'standard',
        label: 'Centered Dialog',
        purpose: 'Bounded desktop dialog with clean backdrop.',
      },
      { id: 'wide', label: 'Wide Inspection', purpose: 'Rich preview/media modal.' },
    ],
    interactionComplexity: 'HIGH',
    interactionStates: [
      {
        state: 'closed',
        trigger: 'Default / Escape / Close',
        visualCue: 'Unmounted or hidden, background interactive',
      },
      {
        state: 'open',
        trigger: 'User trigger',
        visualCue: 'Elevated surface + dim backdrop + inert background',
      },
    ],
    stateTransitions: modalTransitions,
    accessibility: modalA11y('dialog'),
    responsiveBehavior: 'Full-width safe-margin sheet on mobile with scrollable inner body.',
    tokenDependencies: TOKEN_PRESETS.modal,
    evidenceRefs: ['EVID-DOM-003', 'EVID-A11Y-005'],
    antiPatternRefs: ['ANTI-A11Y-004'],
    externalReferenceIds: ['OS-COMP-02', 'OS-COMP-03', 'OS-A11Y-08'],
  }),
  defineDescriptor({
    id: 'CMP-MODL-CONFIRMATION',
    name: 'Confirmation Dialog',
    description:
      'Concise reversible-action confirmation modal stating exact action effect with unambiguous Cancel and Confirm controls.',
    primaryCategory: 'modals',
    secondaryCategories: ['interactive'],
    family: 'modal-dialogs',
    granularity: 'pattern',
    semanticPurpose: 'Confirms significant state changes before execution.',
    problemAddressed: 'Prevents accidental submissions, publishing, or billing commitments.',
    searchTerms: ['confirm dialog', 'confirmation modal', 'are you sure', 'confirm action'],
    aliases: ['confirm-modal', 'confirm-dialog'],
    capabilities: ['explicit-verb-labels', 'safe-initial-focus', 'escape-cancel'],
    suitableContexts: ['Publishing changes', 'Sending emails', 'Submitting high-impact operations'],
    discouragedContexts: ['Trivial reversible actions where Undo toast is smoother'],
    misuseWarnings: [
      'Label buttons with concrete verbs ("Publish report" / "Cancel"), never vague "Yes" / "No" or "OK".',
    ],
    contentSlots: [
      {
        name: 'title',
        description: 'Question naming exact action.',
        required: true,
        acceptedContent: 'Heading',
      },
      {
        name: 'consequence',
        description: 'Brief factual explanation of impact.',
        required: true,
        acceptedContent: '1-2 sentences',
      },
      {
        name: 'actions',
        description: 'Cancel + explicit verb Confirm.',
        required: true,
        acceptedContent: '2 buttons',
      },
    ],
    variants: [
      {
        id: 'standard',
        label: 'Standard Confirmation',
        purpose: 'Cancel secondary + explicit primary action.',
      },
    ],
    interactionComplexity: 'HIGH',
    interactionStates: [
      {
        state: 'open',
        trigger: 'Action initiated',
        visualCue: 'Cancel/neutral action easy to reach',
      },
      {
        state: 'submitting',
        trigger: 'Confirmed',
        visualCue: 'Busy lock prevents duplicate execution',
      },
    ],
    stateTransitions: modalTransitions,
    compositionRelations: [
      { targetId: 'CMP-MODL-DIALOG', relation: 'uses-primitive', required: true },
    ],
    accessibility: modalA11y('alertdialog', ['Verify explicit verb button names']),
    responsiveBehavior: 'Stacks buttons vertically full-width on narrow screens.',
    tokenDependencies: TOKEN_PRESETS.modal,
    evidenceRefs: ['EVID-DOM-003', 'EVID-SYS-004'],
    antiPatternRefs: ['ANTI-INT-004', 'ANTI-A11Y-004'],
    externalReferenceIds: ['OS-COMP-02', 'OS-COMP-03', 'OS-A11Y-08'],
  }),
  defineDescriptor({
    id: 'CMP-MODL-DESTRUCTIVE-CONFIRM',
    name: 'Destructive-Action Confirmation',
    description:
      'High-safeguard alert dialog confirming irreversible deletions or account resets, defaulting initial focus to Cancel and optionally requiring typed name confirmation.',
    primaryCategory: 'modals',
    secondaryCategories: ['forms', 'interactive'],
    family: 'modal-dialogs',
    granularity: 'pattern',
    semanticPurpose:
      'Protects users against catastrophic accidental deletion or irreversible loss.',
    problemAddressed: 'Slows down irreversible actions proportionally to blast radius.',
    searchTerms: ['delete modal', 'destructive confirm', 'danger dialog', 'type to confirm'],
    aliases: ['delete-confirmation', 'danger-dialog'],
    capabilities: [
      'cancel-default-focus',
      'danger-semantics',
      'optional-typed-confirmation',
      'exact-impact-count',
    ],
    suitableContexts: [
      'Deleting workspaces/records',
      'Revoking production keys',
      'Account closure',
    ],
    discouragedContexts: ['Low-impact reversible removals (prefer Undo)'],
    misuseWarnings: [
      'Never place initial focus on the destructive Delete button.',
      'Always state exact item name or selected row count affected (ANTI-INT-004).',
    ],
    contentSlots: [
      {
        name: 'warning',
        description: 'Exact irreversible consequence and affected item/count.',
        required: true,
        acceptedContent: 'Plain text',
      },
      {
        name: 'verificationInput',
        description: 'Optional exact-name typed input for severe actions.',
        required: false,
        acceptedContent: 'Form field control',
      },
      {
        name: 'actions',
        description: 'Cancel (default focus) + destructive verb button.',
        required: true,
        acceptedContent: '2 buttons',
      },
    ],
    variants: [
      {
        id: 'standard-destructive',
        label: 'Standard Delete',
        purpose: 'Cancel-focused confirmation.',
      },
      {
        id: 'typed-name',
        label: 'Type-to-Confirm',
        purpose: 'Requires exact resource name for irreversible loss.',
      },
    ],
    interactionComplexity: 'HIGH',
    interactionStates: [
      {
        state: 'awaiting-phrase',
        trigger: 'Typed confirmation mismatch',
        visualCue: 'Delete disabled with clear instruction',
      },
      {
        state: 'ready',
        trigger: 'Phrase matched',
        visualCue: 'Explicit destructive verb button enabled',
      },
    ],
    stateTransitions: modalTransitions,
    compositionRelations: [
      { targetId: 'CMP-MODL-ALERT-DIALOG', relation: 'uses-primitive', required: true },
      { targetId: 'CMP-FORM-FIELD-CONTROL', relation: 'optional-child', required: false },
    ],
    accessibility: modalA11y('alertdialog', [
      'Initial focus lands on Cancel, NEVER destructive button',
    ]),
    responsiveBehavior: 'Full-width safe margin with Cancel and Delete stacked cleanly.',
    tokenDependencies: TOKEN_PRESETS.modal,
    evidenceRefs: ['EVID-DOM-003', 'EVID-SYS-004', 'EVID-A11Y-001'],
    antiPatternRefs: ['ANTI-INT-004', 'ANTI-A11Y-001'],
    externalReferenceIds: ['OS-COMP-02', 'OS-COMP-03', 'OS-A11Y-08'],
  }),
  defineDescriptor({
    id: 'CMP-MODL-FORM-DIALOG',
    name: 'Modal Form Dialog',
    description:
      'Dialog container hosting concise create/edit/sign-in forms cleanly with dirty-close protection and preserved form semantics.',
    primaryCategory: 'modals',
    secondaryCategories: ['forms', 'authentication'],
    family: 'modal-dialogs',
    granularity: 'composition',
    semanticPurpose:
      'Executes brief contextual forms (e.g., quick-create, rename, modal sign-in) without leaving current view.',
    problemAddressed:
      'Reuses form & auth patterns inside modal focus containment rather than duplicating descriptors.',
    searchTerms: ['modal form', 'create dialog', 'edit modal', 'modal login', 'dialog form'],
    aliases: ['form-modal', 'modal-auth-wrapper'],
    capabilities: ['unsaved-guard', 'form-validation-in-dialog', 'auth-composition'],
    suitableContexts: [
      'Quick-create item',
      'Rename record',
      'Contextual sign-in (wraps CMP-AUTH-SIGN-IN)',
    ],
    discouragedContexts: ['Long multi-section forms (use dedicated page route instead)'],
    misuseWarnings: [
      'Clicking outside backdrop must not silently discard unsaved user input without confirmation or warning.',
    ],
    contentSlots: [
      {
        name: 'title',
        description: 'Dialog task title.',
        required: true,
        acceptedContent: 'Heading',
      },
      {
        name: 'form',
        description: 'Composed form fields or auth flow.',
        required: true,
        acceptedContent: 'Form component',
      },
    ],
    variants: [{ id: 'quick-form', label: 'Compact Form', purpose: '1-5 fields max.' }],
    interactionComplexity: 'HIGH',
    interactionStates: [
      {
        state: 'editing',
        trigger: 'Dirty form inside dialog',
        visualCue: 'Accidental outside-click guarded',
      },
      {
        state: 'error',
        trigger: 'Validation failure',
        visualCue: 'Summary + inline errors inside modal scroll body',
      },
    ],
    stateTransitions: modalTransitions,
    compositionRelations: [
      { targetId: 'CMP-MODL-DIALOG', relation: 'uses-primitive', required: true },
      { targetId: 'CMP-FORM-FIELD-CONTROL', relation: 'optional-child', required: false },
      {
        targetId: 'CMP-AUTH-SIGN-IN',
        relation: 'optional-child',
        required: false,
        notes: 'Enables modal authentication without duplicating auth entry.',
      },
    ],
    accessibility: modalA11y('dialog', [
      'Scrolls form error messages into view inside dialog body',
    ]),
    responsiveBehavior: 'Becomes full-height mobile sheet so virtual keyboard never hides Submit.',
    tokenDependencies: TOKEN_PRESETS.modal,
    evidenceRefs: ['EVID-DOM-003', 'EVID-SYS-004'],
    antiPatternRefs: ['ANTI-A11Y-003', 'ANTI-A11Y-004'],
    externalReferenceIds: ['OS-COMP-02', 'OS-COMP-03'],
  }),
  defineDescriptor({
    id: 'CMP-MODL-ALERT-DIALOG',
    name: 'Alert Dialog',
    description:
      'Urgent interrupting dialog (role="alertdialog") demanding explicit user acknowledgement or decision before proceeding.',
    primaryCategory: 'modals',
    family: 'modal-dialogs',
    granularity: 'primitive',
    semanticPurpose:
      'Guarantees critical system warnings (session expiry, fatal conflict) are perceived and acknowledged.',
    problemAddressed:
      'Prevents users from silently dismissing high-stakes warnings via accidental backdrop click.',
    searchTerms: ['alert dialog', 'critical alert', 'modal alert', 'blocking notice'],
    aliases: ['alertdialog', 'blocking-alert'],
    capabilities: ['alertdialog-role', 'explicit-acknowledgement', 'no-accidental-backdrop-close'],
    suitableContexts: ['Session timeout', 'Unsaved-work conflict', 'Destructive confirmations'],
    discouragedContexts: ['Routine success confirmations (use polite status/toast instead)'],
    misuseWarnings: [
      'Use role="alertdialog" sparingly — overusing urgent interruptions causes alert fatigue.',
    ],
    contentSlots: [
      {
        name: 'title',
        description: 'Short urgent heading.',
        required: true,
        acceptedContent: 'Heading',
      },
      {
        name: 'description',
        description: 'Plain-language reason and required choice.',
        required: true,
        acceptedContent: 'Prose',
      },
      {
        name: 'actions',
        description: 'Explicit acknowledgement or choice buttons.',
        required: true,
        acceptedContent: 'Buttons',
      },
    ],
    variants: [
      { id: 'acknowledge', label: 'Acknowledge / Choose', purpose: 'Explicit response required.' },
    ],
    interactionComplexity: 'HIGH',
    interactionStates: [
      {
        state: 'open',
        trigger: 'Critical condition',
        visualCue: 'High-contrast surface + inert background',
      },
    ],
    stateTransitions: modalTransitions,
    accessibility: modalA11y('alertdialog'),
    responsiveBehavior:
      'Centered bounded dialog expanding comfortably up to safe viewport margins.',
    tokenDependencies: TOKEN_PRESETS.modal,
    evidenceRefs: ['EVID-DOM-003', 'EVID-SYS-004'],
    antiPatternRefs: ['ANTI-A11Y-004'],
    externalReferenceIds: ['OS-COMP-02', 'OS-COMP-03', 'OS-A11Y-08'],
  }),
  defineDescriptor({
    id: 'CMP-MODL-TASK-FLOW',
    name: 'Modal Task Flow',
    description:
      'Bounded multi-step mini-workflow inside a modal (e.g., 2-3 quick setup steps) with clear step indicator, Back/Next, and exit confirmation.',
    primaryCategory: 'modals',
    secondaryCategories: ['forms'],
    family: 'modal-dialogs',
    granularity: 'workflow',
    semanticPurpose:
      'Completes a self-contained short multi-step wizard without discarding workspace context.',
    problemAddressed: 'Keeps compact guided setup inside a predictable modal container.',
    searchTerms: ['modal wizard', 'modal flow', 'multi-step modal', 'setup dialog'],
    aliases: ['wizard-modal', 'task-dialog'],
    capabilities: ['bounded-steps', 'dirty-exit-guard', 'focus-step-heading'],
    suitableContexts: ['2-3 step import wizard', 'Invite teammates dialog'],
    discouragedContexts: [
      '4+ step complex processes requiring deep linking or printing (use dedicated page)',
    ],
    misuseWarnings: [
      'Prefer a dedicated route whenever a workflow exceeds 3 short steps or users benefit from browser Back history.',
    ],
    contentSlots: [
      {
        name: 'stepHeader',
        description: 'Modal title + concise step counter.',
        required: true,
        acceptedContent: 'Heading + progress',
      },
      {
        name: 'stepBody',
        description: 'Active step content.',
        required: true,
        acceptedContent: 'Form/choice panel',
      },
      {
        name: 'controls',
        description: 'Back / Continue / Finish controls.',
        required: true,
        acceptedContent: 'Buttons',
      },
    ],
    variants: [
      { id: 'compact-wizard', label: '2-3 Step Flow', purpose: 'Short contextual setup.' },
    ],
    interactionComplexity: 'VERY_HIGH',
    interactionStates: [
      {
        state: 'step-active',
        trigger: 'Step switch',
        visualCue: 'Step heading focused + progress updated',
      },
    ],
    stateTransitions: modalTransitions,
    compositionRelations: [
      { targetId: 'CMP-MODL-DIALOG', relation: 'uses-primitive', required: true },
      { targetId: 'CMP-DATA-PROGRESS-INDICATOR', relation: 'contains', required: true },
    ],
    accessibility: modalA11y('dialog', ['Focus moves to new step heading inside modal']),
    responsiveBehavior: 'Expands to full-screen dialog on narrow mobile viewports.',
    tokenDependencies: TOKEN_PRESETS.modal,
    evidenceRefs: ['EVID-DOM-003', 'EVID-HCI-002'],
    antiPatternRefs: ['ANTI-A11Y-004'],
    externalReferenceIds: ['OS-COMP-02', 'OS-COMP-03'],
  }),
];
