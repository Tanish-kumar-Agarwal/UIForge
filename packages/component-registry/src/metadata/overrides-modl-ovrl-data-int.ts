import type { ComponentMetadataOverride } from './overrides-types.js';
import { cst, cx, ex, p } from './overrides-types.js';

export const OVERRIDES_MODL_OVRL_DATA_INT: Readonly<Record<string, ComponentMetadataOverride>> = {
  // ---- MODALS (6) ----
  'CMP-MODL-DIALOG': {
    functionalSynonyms: ['modal dialog', 'modal window', 'popup dialog'],
    visualCharacteristics: ['layered', 'high-contrast', 'structured'],
    serverClientSuitability: 'CLIENT_INTERACTIVE',
    motionRole: 'OVERLAY_DIALOG',
    props: [
      p('open', 'boolean', true, 'Controls open modal state.', {
        controlMode: 'CONTROLLED',
        allowedValues: ['true', 'false'],
      }),
      p('title', 'string', true, 'Visible dialog heading linked via aria-labelledby.'),
      p(
        'onOpenChange',
        '(open: boolean) => void',
        true,
        'Invoked on Escape, close button, or backdrop dismiss.',
      ),
      p('initialFocusRef', 'string', false, 'Optional focus target selector/ref inside dialog.'),
    ],
    variantDimensions: {
      size: ['small', 'medium', 'large'],
      layout: ['centered', 'mobile-sheet'],
      state: ['closed', 'open'],
    },
    responsive: {
      reflowStrategy: 'STACK',
      narrowContainerAdaptation: 'Expands safely to viewport width with internal body scrolling.',
      overflowStrategy: 'Keeps header close button and footer actions visible.',
      touchFriendly: true,
    },
    a11yCapabilities: [
      'keyboard-operable',
      'modal-focus-trap',
      'focus-restoration',
      'accessible-naming',
      'reduced-motion-safe',
      'touch-friendly-target',
    ],
    complexityDims: cx('HIGH', 'HIGH', 'LOW', 'LOW', 'MEDIUM', 'VERY_HIGH', 'MEDIUM'),
    complexityRationale:
      'Native <dialog>.showModal() or audited focus-trap, inert background, Escape dismissal, and trigger focus return.',
    usageExample: ex(
      'Focused modal dialog',
      'Present secondary settings or item details without losing underlying route context.',
      'open=true, visible title, close button, and Escape handler.',
      { open: true, size: 'medium' },
      'Traps focus inside dialog, marks background inert, and returns focus to opener on close.',
      { antiUse: 'Do not stack modal dialogs on top of other modal dialogs.' },
    ),
    compatibilityConstraints: [
      cst(
        'CMP-CST-DLG-CLIENT',
        'SERVER_CLIENT',
        'HARD_INCOMPATIBILITY',
        'Client focus lifecycle',
        'Requires browser dialog API / client JS to trap and restore focus.',
        { ruleType: 'requires-client-runtime' },
      ),
    ],
  },
  'CMP-MODL-CONFIRMATION': {
    functionalSynonyms: ['confirm dialog', 'confirmation modal', 'yes no prompt'],
    visualCharacteristics: ['layered', 'structured', 'high-contrast'],
    serverClientSuitability: 'CLIENT_INTERACTIVE',
    motionRole: 'OVERLAY_DIALOG',
    props: [
      p('title', 'string', true, 'Direct action question (e.g., "Publish draft?").'),
      p('description', 'string', true, 'Concise consequence summary.'),
      p('confirmLabel', 'string', true, 'Specific verb (never vague "OK").'),
      p('cancelLabel', 'string', false, 'Clear exit label.', { defaultValue: 'Cancel' }),
    ],
    variantDimensions: { visual: ['neutral-confirm'], state: ['open', 'confirming', 'error'] },
    responsive: {
      reflowStrategy: 'STACK',
      narrowContainerAdaptation: 'Stacks Cancel and Confirm buttons cleanly on narrow viewports.',
      overflowStrategy: 'Compact readable width.',
    },
    a11yCapabilities: [
      'keyboard-operable',
      'modal-focus-trap',
      'focus-restoration',
      'accessible-naming',
      'reduced-motion-safe',
      'touch-friendly-target',
    ],
    complexityDims: cx('MEDIUM', 'HIGH', 'LOW', 'LOW', 'MEDIUM', 'HIGH', 'LOW'),
    complexityRationale: 'Modal confirmation with clear explicit verbs and safe Cancel affordance.',
    usageExample: ex(
      'Publish changes confirmation',
      'Confirm a non-destructive state change that impacts external readers.',
      'title="Publish article?", confirmLabel="Publish article", cancelLabel="Keep draft".',
      { confirmLabel: 'Publish article' },
      'Returns focus on cancel and exposes pending feedback while confirming.',
      { antiUse: 'Never overuse confirmations for trivial easily reversible actions.' },
    ),
  },
  'CMP-MODL-DESTRUCTIVE-CONFIRM': {
    functionalSynonyms: [
      'delete confirmation',
      'destructive modal',
      'irreversible confirm',
      'danger dialog',
    ],
    visualCharacteristics: ['layered', 'high-contrast', 'restrained'],
    serverClientSuitability: 'CLIENT_INTERACTIVE',
    motionRole: 'OVERLAY_DIALOG',
    props: [
      p('title', 'string', true, 'Names exact resource being removed or destroyed.'),
      p(
        'consequence',
        'string',
        true,
        'States irreversibility and affected downstream records clearly.',
      ),
      p('confirmLabel', 'string', true, 'Explicit destructive verb (e.g., "Delete project").'),
      p(
        'requireTypedName',
        'string',
        false,
        'Optional exact-match guard for high-impact deletions.',
      ),
    ],
    variantDimensions: {
      visual: ['danger-accent'],
      interaction: ['button-confirm', 'type-to-confirm'],
      state: ['open', 'locked', 'deleting', 'error'],
    },
    responsive: {
      reflowStrategy: 'STACK',
      narrowContainerAdaptation:
        'Stacks Cancel (safe default focus) prominently above/beside destructive button.',
      overflowStrategy: 'Wraps resource names without clipping.',
    },
    a11yCapabilities: [
      'keyboard-operable',
      'modal-focus-trap',
      'focus-restoration',
      'accessible-naming',
      'non-color-status',
      'reduced-motion-safe',
      'touch-friendly-target',
    ],
    complexityDims: cx('HIGH', 'HIGH', 'LOW', 'LOW', 'MEDIUM', 'VERY_HIGH', 'LOW'),
    complexityRationale:
      'Uses alertdialog semantics, safe initial focus on Cancel, non-color danger cue, and optional type-to-confirm.',
    usageExample: ex(
      'Accessible destructive-action confirmation modal',
      'Confirm permanent deletion of a production workspace safely.',
      'role="alertdialog", safe focus on Cancel, explicit consequence copy, and "Delete workspace" label.',
      { confirmLabel: 'Delete workspace', requireTypedName: 'prod-billing' },
      'Initial focus lands on Cancel preventing accidental Enter deletion; announces error cleanly if request fails.',
      { antiUse: 'Never focus the Delete button automatically or use vague "Yes / No" labels.' },
    ),
    compatibilityConstraints: [
      cst(
        'CMP-CST-DEST-CLIENT',
        'SERVER_CLIENT',
        'HARD_INCOMPATIBILITY',
        'Client alertdialog lifecycle',
        'Requires interactive focus management and cancellation handling.',
        { ruleType: 'requires-client-runtime' },
      ),
    ],
  },
  'CMP-MODL-FORM-DIALOG': {
    functionalSynonyms: ['dialog form', 'create modal', 'edit modal', 'modal form'],
    visualCharacteristics: ['layered', 'structured', 'restrained'],
    serverClientSuitability: 'CLIENT_INTERACTIVE',
    props: [
      p('title', 'string', true, 'Concise task heading (e.g., "Invite member").'),
      p('formSlot', 'Slot<Form>', true, 'Bounded compact form (avoid long multi-section forms).'),
      p(
        'dirtyGuard',
        'boolean',
        false,
        'Warns before discarding unsaved edits on Escape/backdrop.',
        { defaultValue: 'true', allowedValues: ['true', 'false'] },
      ),
    ],
    variantDimensions: {
      size: ['small', 'medium'],
      state: ['clean', 'dirty', 'submitting', 'invalid'],
    },
    responsive: {
      reflowStrategy: 'STACK',
      narrowContainerAdaptation: 'Scrollable modal body above keyboard-safe footer actions.',
      overflowStrategy: 'Never clip form validation errors.',
    },
    a11yCapabilities: [
      'keyboard-operable',
      'modal-focus-trap',
      'focus-restoration',
      'form-error-identification',
      'accessible-naming',
      'reduced-motion-safe',
    ],
    complexityDims: cx('HIGH', 'HIGH', 'LOW', 'LOW', 'MEDIUM', 'HIGH', 'MEDIUM'),
    complexityRationale:
      'Combines modal focus containment with form error recovery and unsaved-edit guard.',
    usageExample: ex(
      'Invite workspace member dialog',
      'Collect email and role without navigating away from the members table.',
      '2 compact fields, dirtyGuard=true, Submit/Cancel footer.',
      { dirtyGuard: true },
      'Keeps dialog open on validation error and restores trigger focus on close.',
      {
        antiUse:
          'Avoid placing sprawling 20-field forms inside a narrow modal; use a dedicated page.',
      },
    ),
  },
  'CMP-MODL-ALERT-DIALOG': {
    functionalSynonyms: ['alert modal', 'blocking warning dialog', 'critical alert'],
    visualCharacteristics: ['layered', 'high-contrast', 'restrained'],
    serverClientSuitability: 'CLIENT_INTERACTIVE',
    motionRole: 'OVERLAY_DIALOG',
    props: [
      p('title', 'string', true, 'Urgent decision title announced via role="alertdialog".'),
      p('message', 'string', true, 'Clear factual explanation linked via aria-describedby.'),
      p(
        'actions',
        'ReadonlyArray<DialogAction>',
        true,
        'Explicit resolution buttons (disables accidental backdrop dismiss).',
      ),
    ],
    variantDimensions: { visual: ['warning', 'critical-error'], state: ['open'] },
    responsive: {
      reflowStrategy: 'STACK',
      narrowContainerAdaptation:
        'Centered readable dialog with full-width stacked actions on mobile.',
      overflowStrategy: 'Unclipped text wrapping.',
    },
    a11yCapabilities: [
      'keyboard-operable',
      'modal-focus-trap',
      'focus-restoration',
      'accessible-naming',
      'non-color-status',
      'reduced-motion-safe',
    ],
    complexityDims: cx('MEDIUM', 'HIGH', 'LOW', 'LOW', 'MEDIUM', 'VERY_HIGH', 'LOW'),
    complexityRationale:
      'Strict alertdialog ARIA semantics requiring immediate assistive announcement and explicit user choice.',
    usageExample: ex(
      'Unsaved work conflict alertdialog',
      'Interrupt navigation when a concurrent edit conflict requires explicit resolution.',
      'role="alertdialog" with "Reload latest" and "Keep editing" buttons.',
      { dismissOnBackdrop: false },
      'Blocks background interaction until user makes an explicit safe choice.',
      { antiUse: 'Do not use alertdialog for passive informational notices.' },
    ),
  },
  'CMP-MODL-TASK-FLOW': {
    functionalSynonyms: ['modal wizard', 'guided task dialog', 'multi-step modal'],
    visualCharacteristics: ['layered', 'structured', 'spacious'],
    serverClientSuitability: 'CLIENT_INTERACTIVE',
    motionRole: 'OVERLAY_DIALOG',
    props: [
      p('steps', 'ReadonlyArray<StepDef>', true, 'Bounded 2–4 step guided task.'),
      p('currentStep', 'number', true, 'Active step index.', { controlMode: 'CONTROLLED' }),
      p('onComplete', '() => Promise<void>', true, 'Final action handler.'),
    ],
    variantDimensions: {
      size: ['medium', 'large'],
      state: ['step-active', 'step-error', 'completing'],
    },
    responsive: {
      reflowStrategy: 'STACK',
      narrowContainerAdaptation:
        'Expands to full-screen sheet on mobile with sticky step progress header.',
      overflowStrategy: 'Independent step body scroll.',
    },
    a11yCapabilities: [
      'keyboard-operable',
      'modal-focus-trap',
      'focus-restoration',
      'form-error-identification',
      'live-region',
      'accessible-naming',
      'reduced-motion-safe',
    ],
    complexityDims: cx('VERY_HIGH', 'VERY_HIGH', 'MEDIUM', 'LOW', 'HIGH', 'VERY_HIGH', 'HIGH'),
    complexityRationale:
      'Stacks modal focus trapping, multi-step state persistence, validation focus shifts, and mobile sheet conversion.',
    usageExample: ex(
      'Quick CSV import wizard modal',
      'Upload, map columns, and preview rows in 3 guided modal steps.',
      '3 validated steps with persistent Back/Next and Cancel confirmation.',
      { stepCount: 3 },
      'Transfers focus to each new step heading and preserves state on Back.',
      { antiUse: 'Promote complex workflows (>4 steps) to dedicated full-page routes.' },
    ),
  },

  // ---- OVERLAYS (6) ----
  'CMP-OVRL-TOOLTIP': {
    functionalSynonyms: ['hover hint', 'icon label tooltip', 'info tooltip'],
    visualCharacteristics: ['layered', 'minimal', 'high-contrast'],
    serverClientSuitability: 'CLIENT_INTERACTIVE',
    motionRole: 'OPTIONAL_SUBTLE',
    props: [
      p(
        'content',
        'string',
        true,
        'Short plain-text supplementary label (never interactive controls).',
      ),
      p(
        'placement',
        "'top' | 'bottom' | 'start' | 'end'",
        false,
        'Preferred side with automatic viewport flip.',
        { defaultValue: 'top', allowedValues: ['top', 'bottom', 'start', 'end'] },
      ),
    ],
    variantDimensions: { layout: ['top', 'bottom', 'start', 'end'], state: ['hidden', 'visible'] },
    responsive: {
      reflowStrategy: 'FLUID_SCALE',
      narrowContainerAdaptation:
        'Collision-flips inside viewport edges; never relies purely on hover for critical facts.',
      overflowStrategy: 'Wraps short text neatly.',
      pointerAssumptions: 'POINTER_WITH_KEYBOARD_ALT',
    },
    a11yCapabilities: ['keyboard-operable', 'accessible-naming', 'reduced-motion-safe'],
    complexityDims: cx('MEDIUM', 'MEDIUM', 'LOW', 'LOW', 'LOW', 'HIGH', 'LOW'),
    complexityRationale:
      'WCAG SC 1.4.13 requires tooltips to be dismissible (Escape), hoverable, and persistent until dismissed.',
    usageExample: ex(
      'Collapsed icon-rail button tooltip',
      'Clarify icon-only toolbar action on keyboard focus and pointer hover.',
      'content="Toggle sidebar", triggered on focus/hover and dismissed via Escape.',
      { placement: 'end' },
      'Exposes text via aria-describedby without blocking clicks or trapping focus.',
      {
        antiUse:
          'Never put links, buttons, or essential instructions inside a non-interactive tooltip (use popover).',
      },
    ),
  },
  'CMP-OVRL-POPOVER': {
    functionalSynonyms: ['floating panel', 'anchored popover', 'interactive overlay'],
    visualCharacteristics: ['layered', 'structured', 'high-contrast'],
    serverClientSuitability: 'CLIENT_INTERACTIVE',
    motionRole: 'OVERLAY_DIALOG',
    props: [
      p('open', 'boolean', false, 'Controlled open state.', {
        controlMode: 'DUAL',
        allowedValues: ['true', 'false'],
      }),
      p('triggerLabel', 'string', true, 'Accessible trigger control label with aria-expanded.'),
      p(
        'placement',
        "'top' | 'bottom' | 'start' | 'end'",
        false,
        'Collision-aware anchor placement.',
        { defaultValue: 'bottom', allowedValues: ['top', 'bottom', 'start', 'end'] },
      ),
    ],
    variantDimensions: { layout: ['anchored-bottom', 'anchored-top'], state: ['closed', 'open'] },
    responsive: {
      reflowStrategy: 'FLUID_SCALE',
      narrowContainerAdaptation:
        'Clamps to viewport margins or converts to bottom sheet on very narrow screens.',
      overflowStrategy: 'Internal max-height scroll.',
    },
    a11yCapabilities: [
      'keyboard-operable',
      'focus-restoration',
      'accessible-naming',
      'reduced-motion-safe',
    ],
    complexityDims: cx('HIGH', 'HIGH', 'LOW', 'LOW', 'MEDIUM', 'HIGH', 'MEDIUM'),
    complexityRationale:
      'Non-modal anchored positioning, outside-click dismissal, Escape handling, and focus restoration.',
    usageExample: ex(
      'Date range filter popover',
      'Open compact quick-select date controls anchored under toolbar button.',
      'Button with aria-expanded + interactive radio/date inputs inside popover.',
      { placement: 'bottom' },
      'Moves focus cleanly inside popover, dismisses on Escape, and returns focus to trigger.',
      { antiUse: 'Use a modal dialog instead for blocking irreversible confirmations.' },
    ),
  },
  'CMP-OVRL-DROPDOWN-MENU': {
    functionalSynonyms: ['action menu', 'menu button', 'dropdown actions'],
    visualCharacteristics: ['layered', 'structured', 'restrained'],
    serverClientSuitability: 'CLIENT_INTERACTIVE',
    props: [
      p('triggerLabel', 'string', true, 'Button label opening action list.'),
      p(
        'items',
        'ReadonlyArray<{ id: string; label: string; destructive?: boolean; disabled?: boolean }>',
        true,
        'Discrete command menu items.',
      ),
      p('onAction', '(id: string) => void', true, 'Executes selected command and closes menu.'),
    ],
    variantDimensions: {
      visual: ['default', 'with-separator'],
      state: ['closed', 'open', 'item-focused'],
    },
    responsive: {
      reflowStrategy: 'FLUID_SCALE',
      narrowContainerAdaptation:
        'Flips upward/inward near viewport edge and preserves 44px touch rows on mobile.',
      overflowStrategy: 'Scrollable menu container if items exceed viewport.',
    },
    a11yCapabilities: [
      'keyboard-operable',
      'focus-restoration',
      'accessible-naming',
      'reduced-motion-safe',
      'touch-friendly-target',
    ],
    complexityDims: cx('HIGH', 'HIGH', 'LOW', 'LOW', 'MEDIUM', 'HIGH', 'MEDIUM'),
    complexityRationale:
      'APG Menu Button roving arrow navigation, typeahead, Home/End, and Escape restoration.',
    usageExample: ex(
      'Table row contextual actions menu',
      'Expose Edit, Duplicate, and Delete commands under an overflow button.',
      'Row-specific trigger aria-label="Actions for Invoice #1042".',
      { itemCount: 3 },
      'Supports ArrowUp/Down navigation, Enter activation, and Escape focus return.',
      { antiUse: 'Never use role="menu" for ordinary website navigation links.' },
    ),
  },
  'CMP-OVRL-CONTEXT-MENU': {
    functionalSynonyms: ['right-click menu', 'context actions menu', 'secondary click menu'],
    visualCharacteristics: ['layered', 'high-density', 'restrained'],
    serverClientSuitability: 'CLIENT_INTERACTIVE',
    props: [
      p('items', 'ReadonlyArray<MenuItem>', true, 'Context actions scoped to target node.'),
      p(
        'visibleButtonAlternative',
        'boolean',
        true,
        'Guarantees touch/keyboard users reach identical actions without right-click.',
        { allowedValues: ['true'] },
      ),
    ],
    variantDimensions: { state: ['closed', 'open-at-pointer', 'open-at-element'] },
    responsive: {
      reflowStrategy: 'FLUID_SCALE',
      narrowContainerAdaptation: 'Pairs with visible "..." action button on touch devices.',
      pointerAssumptions: 'POINTER_WITH_KEYBOARD_ALT',
    },
    a11yCapabilities: [
      'keyboard-operable',
      'focus-restoration',
      'accessible-naming',
      'reduced-motion-safe',
    ],
    complexityDims: cx('HIGH', 'HIGH', 'LOW', 'LOW', 'MEDIUM', 'HIGH', 'MEDIUM'),
    complexityRationale:
      'Pointer-coordinate clamping plus Shift+F10/ContextMenu key and visible fallback trigger.',
    usageExample: ex(
      'Workspace file tree context menu',
      'Provide Rename and Move actions on right-click plus visible keyboard menu button.',
      'items and visibleButtonAlternative=true.',
      { visibleButtonAlternative: true },
      'Never hides unique actions exclusively behind right-click.',
      { antiUse: 'Avoid overriding browser native right-click menu on ordinary text paragraphs.' },
    ),
  },
  'CMP-OVRL-NOTIFICATION': {
    functionalSynonyms: ['toast', 'snackbar', 'alert banner', 'status notification'],
    visualCharacteristics: ['layered', 'high-contrast', 'minimal'],
    serverClientSuitability: 'CLIENT_INTERACTIVE',
    props: [
      p('message', 'string', true, 'Concise factual notification message.'),
      p(
        'severity',
        "'info' | 'success' | 'warning' | 'error'",
        true,
        'Semantic tone paired with icon + prefix text.',
        { allowedValues: ['info', 'success', 'warning', 'error'], defaultValue: 'info' },
      ),
      p('persist', 'boolean', false, 'Prevents auto-dismiss on errors/actionable notices.', {
        defaultValue: 'false',
        allowedValues: ['true', 'false'],
      }),
    ],
    variantDimensions: {
      visual: ['inline-alert', 'floating-toast'],
      state: ['entering', 'visible', 'dismissed'],
    },
    responsive: {
      reflowStrategy: 'FLUID_SCALE',
      narrowContainerAdaptation:
        'Full-width safe-area banner that never covers primary submit buttons.',
      overflowStrategy: 'Wraps message text neatly.',
    },
    a11yCapabilities: [
      'live-region',
      'non-color-status',
      'keyboard-operable',
      'reduced-motion-safe',
      'touch-friendly-target',
    ],
    complexityDims: cx('MEDIUM', 'MEDIUM', 'LOW', 'LOW', 'LOW', 'HIGH', 'LOW'),
    complexityRationale:
      'Polite vs assertive live-region selection, pause-on-hover/focus, and non-dismissing error persistence.',
    usageExample: ex(
      'Save-confirmed status toast',
      'Notify user politely after settings save returns HTTP 200.',
      'severity="success", message="Preferences saved", persist=false.',
      { severity: 'success', persist: false },
      'Uses role="status" polite announcement without stealing keyboard focus.',
      {
        antiUse:
          'Never put critical form validation errors exclusively inside auto-dismissing toasts.',
      },
    ),
  },
  'CMP-OVRL-DRAWER-SHEET': {
    functionalSynonyms: ['side sheet', 'slide-over drawer', 'bottom sheet', 'panel overlay'],
    visualCharacteristics: ['layered', 'structured', 'spacious'],
    serverClientSuitability: 'CLIENT_INTERACTIVE',
    motionRole: 'OVERLAY_DIALOG',
    props: [
      p('open', 'boolean', true, 'Drawer visibility state.', {
        controlMode: 'CONTROLLED',
        allowedValues: ['true', 'false'],
      }),
      p('side', "'start' | 'end' | 'bottom'", false, 'Logical slide edge respecting RTL.', {
        defaultValue: 'end',
        allowedValues: ['start', 'end', 'bottom'],
      }),
      p('modal', 'boolean', false, 'Toggles focus-trapped modal vs non-modal inspector sheet.', {
        defaultValue: 'true',
        allowedValues: ['true', 'false'],
      }),
    ],
    variantDimensions: {
      layout: ['side-sheet', 'bottom-sheet'],
      interaction: ['modal', 'non-modal-inspector'],
      state: ['closed', 'open'],
    },
    responsive: {
      reflowStrategy: 'STACK',
      narrowContainerAdaptation:
        'Uses logical side properties and switches side drawers to full-width or bottom sheets on mobile.',
      overflowStrategy: 'Scrollable body with fixed accessible close header.',
      rtlSupport: 'DESIGNED_LOGICAL_PROPERTIES',
    },
    a11yCapabilities: [
      'keyboard-operable',
      'modal-focus-trap',
      'focus-restoration',
      'accessible-naming',
      'reduced-motion-safe',
      'touch-friendly-target',
    ],
    complexityDims: cx('HIGH', 'HIGH', 'LOW', 'LOW', 'MEDIUM', 'HIGH', 'HIGH'),
    complexityRationale:
      'Logical RTL edges, optional modal/non-modal semantics, scroll locking, and focus return.',
    usageExample: ex(
      'Order details slide-over inspector',
      'Inspect selected row details without losing table filter state.',
      'side="end", modal=true, explicit Close button.',
      { side: 'end', modal: true },
      'Slides from inline-end (right in LTR, left in RTL) and restores row focus on close.',
      { antiUse: 'Avoid using a narrow bottom sheet for dense multi-field data entry.' },
    ),
  },

  // ---- DATA DISPLAY (9) ----
  'CMP-DATA-BADGE': {
    functionalSynonyms: ['status pill', 'tag', 'chip label', 'metadata badge'],
    visualCharacteristics: ['minimal', 'flat', 'geometric'],
    serverClientSuitability: 'SERVER_SAFE',
    props: [
      p('label', 'string', true, 'Short unambiguous text label.'),
      p(
        'tone',
        "'neutral' | 'info' | 'success' | 'warning' | 'error'",
        false,
        'Semantic color intent paired with text.',
        {
          defaultValue: 'neutral',
          allowedValues: ['neutral', 'info', 'success', 'warning', 'error'],
        },
      ),
    ],
    variantDimensions: { visual: ['subtle', 'outline', 'solid'], size: ['small', 'default'] },
    responsive: {
      reflowStrategy: 'WRAP',
      narrowContainerAdaptation: 'Wraps cleanly inside flex lists without clipping.',
      overflowStrategy: 'Concise labels only.',
    },
    a11yCapabilities: ['non-color-status', 'text-alternative'],
    complexityDims: cx('LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'LOW'),
    complexityRationale: 'Smallest static inline label primitive with zero runtime state.',
    usageExample: ex(
      'Static issue priority badge',
      'Tag table rows with clear text priority ("High", "Normal").',
      'label="High", tone="warning".',
      { label: 'High', tone: 'warning' },
      'Non-interactive text label meeting 4.5:1 text contrast.',
      { antiUse: 'Never attach click handlers to a static <span> badge instead of a <button>.' },
    ),
  },
  'CMP-DATA-AVATAR': {
    functionalSynonyms: ['user avatar', 'profile image', 'initials badge'],
    visualCharacteristics: ['soft', 'minimal', 'geometric'],
    serverClientSuitability: 'SERVER_SAFE',
    props: [
      p('name', 'string', true, 'User/entity name used for alt or initials fallback.'),
      p(
        'src',
        'string',
        false,
        'Optional authorized image URL (never external unverified tracking).',
      ),
      p('size', "'sm' | 'md' | 'lg'", false, 'Consistent diameter.', {
        defaultValue: 'md',
        allowedValues: ['sm', 'md', 'lg'],
      }),
    ],
    variantDimensions: { size: ['sm', 'md', 'lg'], state: ['image-loaded', 'initials-fallback'] },
    responsive: {
      reflowStrategy: 'STATIC_FLOW',
      narrowContainerAdaptation: 'Fixed intrinsic square ratio prevents distortion.',
      overflowStrategy: 'Centered crisp initials fallback.',
    },
    a11yCapabilities: ['text-alternative'],
    complexityDims: cx('LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'LOW'),
    complexityRationale: 'Simple media-with-initials fallback primitive.',
    usageExample: ex(
      'Author attribution avatar',
      'Display authorized collaborator avatar alongside visible name.',
      'name="Priya Nair", size="md", empty alt when adjacent name repeats.',
      { size: 'md' },
      'Falls back cleanly to initials when image is unavailable.',
      {
        antiUse:
          'Do not fetch external third-party Gravatar/tracking URLs when no-external-assets is enforced.',
      },
    ),
    compatibilityConstraints: [
      cst(
        'CMP-CST-AVT-NET',
        'RUNTIME',
        'PREFERENCE',
        'Optional remote image src',
        'Use local/authorized asset or initials fallback when external network assets are prohibited.',
        { ruleType: 'no-external-network' },
      ),
    ],
  },
  'CMP-DATA-METADATA-LIST': {
    functionalSynonyms: ['metadata row', 'key value summary', 'attribute list'],
    visualCharacteristics: ['minimal', 'structured', 'flat'],
    serverClientSuitability: 'SERVER_SAFE',
    props: [
      p(
        'items',
        'ReadonlyArray<{ label: string; value: string }>',
        true,
        'Ordered label/value metadata pairs.',
      ),
    ],
    variantDimensions: {
      layout: ['inline-wrap', 'vertical-compact'],
      density: ['compact', 'default'],
    },
    responsive: {
      reflowStrategy: 'WRAP',
      narrowContainerAdaptation: 'Wraps cleanly without orphaned separators.',
      overflowStrategy: 'Breaks long hashes/IDs gracefully.',
    },
    a11yCapabilities: ['accessible-naming'],
    complexityDims: cx('LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'LOW'),
    complexityRationale: 'Static semantic metadata pairs.',
    usageExample: ex(
      'Document build metadata strip',
      'Display Author, Updated date, and Schema Version succinctly.',
      '3 factual label/value pairs.',
      { itemCount: 3 },
      'Uses clean semantic <dl> markup.',
      { antiUse: 'Avoid using unlabelled icon strings alone for dates or owners.' },
    ),
  },
  'CMP-DATA-STATUS-INDICATOR': {
    functionalSynonyms: ['health status', 'state indicator', 'online offline badge'],
    visualCharacteristics: ['minimal', 'high-contrast', 'flat'],
    serverClientSuitability: 'SERVER_SAFE',
    props: [
      p(
        'status',
        "'operational' | 'degraded' | 'offline' | 'unknown'",
        true,
        'Verified system status.',
        {
          allowedValues: ['operational', 'degraded', 'offline', 'unknown'],
          defaultValue: 'unknown',
        },
      ),
      p('label', 'string', true, 'Explicit human-readable state label.'),
    ],
    variantDimensions: {
      visual: ['dot-plus-label', 'icon-plus-label'],
      state: ['operational', 'degraded', 'offline', 'unknown'],
    },
    responsive: {
      reflowStrategy: 'WRAP',
      narrowContainerAdaptation: 'Keeps icon and label together cleanly on wrap.',
      overflowStrategy: 'Unclipped text.',
    },
    a11yCapabilities: ['non-color-status', 'text-alternative', 'reduced-motion-safe'],
    complexityDims: cx('LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'LOW'),
    complexityRationale: 'Minimal indicator enforcing non-color status communication.',
    usageExample: ex(
      'API service status indicator',
      'Display current verified health alongside explicit word label.',
      'status="degraded", label="Degraded performance".',
      { status: 'degraded' },
      'Pairs shape/icon + text label + semantic color with zero mandatory pulse animation.',
      { antiUse: 'Never render a bare colored dot with no text label (WCAG SC 1.4.1).' },
    ),
  },
  'CMP-DATA-PROGRESS-INDICATOR': {
    functionalSynonyms: ['progress bar', 'step progress', 'completion indicator'],
    visualCharacteristics: ['minimal', 'geometric', 'restrained'],
    serverClientSuitability: 'SERVER_SAFE',
    props: [
      p('label', 'string', true, 'Visible task/process name.'),
      p('value', 'number | null', false, '0–100 numeric percent, or null for indeterminate.'),
      p('max', 'number', false, 'Maximum bound.', { defaultValue: '100' }),
    ],
    variantDimensions: {
      visual: ['linear-bar', 'step-dots'],
      state: ['determinate', 'indeterminate', 'complete'],
    },
    responsive: {
      reflowStrategy: 'FLUID_SCALE',
      narrowContainerAdaptation: 'Expands track width fluidly with readable label/value text.',
      overflowStrategy: 'No clipped percent text.',
    },
    a11yCapabilities: ['accessible-naming', 'non-color-status', 'reduced-motion-safe'],
    complexityDims: cx('LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'LOW'),
    complexityRationale:
      'Uses native <progress> with accessible name and reduced-motion static indeterminate fallback.',
    usageExample: ex(
      'File import progress bar',
      'Report verified row-import completion percentage.',
      'label="Importing records", value=64, max=100.',
      { value: 64, max: 100 },
      'Exposes native progress semantics and numeric text readout.',
      { antiUse: 'Never fabricate smooth fake progress disconnected from actual job state.' },
    ),
  },
  'CMP-DATA-STATISTIC': {
    functionalSynonyms: ['single metric', 'kpi value', 'stat display', 'numeric callout'],
    visualCharacteristics: ['minimal', 'structured', 'high-contrast'],
    serverClientSuitability: 'SERVER_SAFE',
    props: [
      p('label', 'string', true, 'Clear metric name.'),
      p('value', 'string', true, 'Verified formatted value with unit.'),
      p('caption', 'string', false, 'Timeframe or methodology qualifier.'),
    ],
    variantDimensions: { size: ['compact', 'large'], visual: ['plain', 'tabular'] },
    responsive: {
      reflowStrategy: 'FLUID_SCALE',
      narrowContainerAdaptation: 'Fluid size scales down cleanly to prevent horizontal overflow.',
      overflowStrategy: 'tabular-nums stabilizes layout.',
    },
    a11yCapabilities: ['text-alternative'],
    complexityDims: cx('LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'LOW'),
    complexityRationale: 'Pure semantic figure display without card chrome.',
    usageExample: ex(
      'Inline SLA metric figure',
      'Display verified uptime percentage cleanly inside an overview header.',
      'label="Measured uptime", value="99.94%", caption="Past 90 days".',
      { value: '99.94%' },
      'Pairs figure explicitly with label and window.',
      { antiUse: 'Never display unverified placeholder percentages.' },
    ),
  },
  'CMP-DATA-DESCRIPTION-LIST': {
    functionalSynonyms: ['definition list', 'key value table', 'dl details', 'specification list'],
    visualCharacteristics: ['structured', 'editorial', 'flat'],
    serverClientSuitability: 'SERVER_SAFE',
    props: [
      p(
        'entries',
        'ReadonlyArray<{ term: string; detail: string }>',
        true,
        'Ordered semantic <dt>/<dd> pairs.',
      ),
    ],
    variantDimensions: {
      layout: ['stacked', 'two-column-grid'],
      density: ['compact', 'comfortable'],
    },
    responsive: {
      reflowStrategy: 'STACK',
      narrowContainerAdaptation: 'Stacks term above detail on narrow viewports.',
      overflowStrategy: 'Wraps long tokens/URLs cleanly.',
    },
    a11yCapabilities: ['screen-reader-table', 'accessible-naming'],
    complexityDims: cx('LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'LOW'),
    complexityRationale: 'Native HTML <dl>/<dt>/<dd> semantics.',
    usageExample: ex(
      'API resource specification list',
      'Show Endpoint, Auth Scope, Rate Limit, and Owner clearly.',
      '4 term/detail pairs in 2-column desktop layout.',
      { layout: 'two-column-grid' },
      'Screen readers pair each term and description accurately.',
      { antiUse: 'Avoid rebuilding key-value pairs with unlinked sibling <div>s.' },
    ),
  },
  'CMP-DATA-TIMELINE': {
    functionalSynonyms: ['activity timeline', 'audit trail', 'chronological history', 'event feed'],
    visualCharacteristics: ['structured', 'restrained', 'editorial'],
    serverClientSuitability: 'SERVER_SAFE',
    props: [
      p(
        'events',
        'ReadonlyArray<{ timestamp: string; title: string; detail?: string }>',
        true,
        'Chronologically ordered verified events.',
      ),
    ],
    variantDimensions: {
      visual: ['vertical-rail', 'compact-log'],
      density: ['compact', 'comfortable'],
    },
    responsive: {
      reflowStrategy: 'STACK',
      narrowContainerAdaptation: 'Places timestamp cleanly above event title on narrow containers.',
      overflowStrategy: 'Natural vertical list growth.',
    },
    a11yCapabilities: ['accessible-naming', 'non-color-status'],
    complexityDims: cx('LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'LOW'),
    complexityRationale: 'Semantic ordered list <ol> with native <time> elements.',
    usageExample: ex(
      'Deployment audit timeline',
      'Display ordered release and rollback history with ISO timestamps.',
      '5 verified events with <time dateTime="..."> markup.',
      { eventCount: 5 },
      'Readable sequentially with clear chronological order.',
      { antiUse: 'Never fabricate activity timestamps or simulate live events.' },
    ),
  },
  'CMP-DATA-ASYNC-STATES': {
    functionalSynonyms: [
      'empty state',
      'loading state',
      'error state',
      'skeleton state',
      'zero results',
    ],
    visualCharacteristics: ['minimal', 'restrained', 'structured'],
    serverClientSuitability: 'HYBRID',
    props: [
      p(
        'state',
        "'loading' | 'empty' | 'error' | 'zero-results'",
        true,
        'Explicit async lifecycle state.',
        { allowedValues: ['loading', 'empty', 'error', 'zero-results'], defaultValue: 'empty' },
      ),
      p('title', 'string', true, 'Honest plain-language heading explaining the state.'),
      p(
        'recoveryAction',
        '{ label: string; onClick: () => void }',
        false,
        'Optional Retry / Clear Filters / Create CTA.',
      ),
    ],
    variantDimensions: {
      state: ['loading', 'empty', 'error', 'zero-results'],
      visual: ['inline-region', 'full-panel'],
    },
    responsive: {
      reflowStrategy: 'STACK',
      narrowContainerAdaptation: 'Centered readable measure with clear recovery button.',
      overflowStrategy: 'Prevents collapsed zero-height flashes.',
    },
    a11yCapabilities: [
      'live-region',
      'non-color-status',
      'accessible-naming',
      'reduced-motion-safe',
      'touch-friendly-target',
    ],
    complexityDims: cx('LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'MEDIUM', 'LOW'),
    complexityRationale:
      'Polite loading/empty announcements, static shimmer fallback under reduced motion, and actionable recovery.',
    usageExample: ex(
      'Filtered table zero-results state',
      'Explain clearly why no rows matched and offer Reset Filters.',
      'state="zero-results", title, recoveryAction="Reset filters".',
      { state: 'zero-results' },
      'Announces state politely and distinguishes zero-results from network failure.',
      { antiUse: 'Never show a generic blank white box or endless spinner with zero explanation.' },
    ),
  },

};
