import type { ComponentDescriptor } from '@uiforge/contracts';
import { TOKEN_PRESETS, defineDescriptor } from '../../shared/catalog-helpers.js';

export const OVERLAYS_COMPONENTS: ReadonlyArray<ComponentDescriptor> = [
  defineDescriptor({
    id: 'CMP-OVRL-TOOLTIP',
    name: 'Tooltip',
    description:
      'Non-modal, hover-and-focus-triggered micro-label presenting concise supplementary text for icon buttons or abbreviated controls.',
    primaryCategory: 'overlays',
    secondaryCategories: ['interactive'],
    family: 'floating-overlays',
    granularity: 'primitive',
    semanticPurpose:
      'Reveals brief non-essential clarifying labels on demand without visual clutter.',
    problemAddressed:
      'Labels icon-only toolbar controls concisely (never replacing critical inline instructions).',
    searchTerms: ['tooltip', 'hint', 'hover label', 'popover label'],
    aliases: ['hint-tip'],
    capabilities: [
      'hover-and-focus',
      'escape-dismissible',
      'hoverable-persistent',
      'collision-flip',
    ],
    suitableContexts: ['Collapsed sidebar icons', 'Compact toolbar icons', 'Truncated IDs'],
    discouragedContexts: [
      'Interactive links/buttons (use popover)',
      'Critical form errors or safety instructions',
    ],
    misuseWarnings: [
      'Must satisfy WCAG 2.2 SC 1.4.13: dismissible (Escape), hoverable (pointer can move onto tooltip), and persistent.',
      'Never rely on hover-only tooltips for essential touch-mobile information (ANTI-RSP-004).',
    ],
    contentSlots: [
      {
        name: 'trigger',
        description: 'Focusable control referencing tooltip via aria-describedby.',
        required: true,
        acceptedContent: 'Interactive trigger',
      },
      {
        name: 'content',
        description: 'Short plain-text hint (no interactive children).',
        required: true,
        acceptedContent: 'Text only',
      },
    ],
    variants: [{ id: 'compact', label: 'Compact Label', purpose: 'High-contrast short caption.' }],
    interactionComplexity: 'MEDIUM',
    interactionStates: [
      { state: 'hidden', trigger: 'Default / Escape / blur', visualCue: 'Not rendered or hidden' },
      {
        state: 'visible',
        trigger: 'Focus or delayed hover',
        visualCue: 'Floating positioned bubble',
      },
    ],
    accessibility: {
      nativeElementPreferred: 'role="tooltip" linked via aria-describedby (non-modal)',
      landmarkOrRole: 'tooltip',
      accessibleNameRequirement:
        'Never hide the only accessible name of an icon button solely inside a hover tooltip.',
      semanticStructure: 'Contains zero interactive elements inside tooltip surface.',
      keyboardInteractions: [
        'Focus displays tooltip',
        'Escape dismisses tooltip without moving focus',
      ],
      focusBehavior: 'Never steals focus from trigger.',
      screenReaderNotes: 'Read as supplementary description via aria-describedby.',
      touchTargetPolicy: 'Underlying trigger honors SC 2.5.8 24x24px minimum.',
      reducedMotionBehavior: 'Appear/disappear immediately with zero fade/slide.',
      responsiveIntegrity: 'Viewport collision-flip prevents clipping at edges.',
      epistemicClassification: 'MIXED',
      normativeStandards: ['WCAG 2.2 SC 1.4.13', 'WCAG 2.2 SC 2.1.1'],
      requiresRuntimeVerification: [
        'Hoverable/dismissible/persistent SC 1.4.13 checks',
        'Touch usability',
      ],
    },
    responsiveBehavior: 'Collision-aware flip/shift inside viewport padding.',
    tokenDependencies: TOKEN_PRESETS.overlay,
    evidenceRefs: ['EVID-A11Y-005'],
    antiPatternRefs: ['ANTI-RSP-004'],
    externalReferenceIds: ['OS-COMP-02', 'OS-COMP-03', 'OS-A11Y-08'],
  }),
  defineDescriptor({
    id: 'CMP-OVRL-POPOVER',
    name: 'Popover',
    description:
      'Non-modal floating panel anchored to a trigger control hosting concise rich content, filters, date pickers, or secondary forms.',
    primaryCategory: 'overlays',
    secondaryCategories: ['interactive'],
    family: 'floating-overlays',
    granularity: 'pattern',
    semanticPurpose:
      'Reveals contextual interactive controls on demand without blocking the rest of the page.',
    problemAddressed:
      'Keeps secondary pickers and info panels lightweight relative to full modal dialogs.',
    searchTerms: ['popover', 'floating panel', 'anchored panel', 'dropdown panel'],
    aliases: ['anchored-popover'],
    capabilities: [
      'anchor-positioning',
      'collision-avoidance',
      'non-modal-dismiss',
      'focus-return',
    ],
    suitableContexts: ['Date/color pickers', 'Share sheets', 'Filter popovers', 'Rich definitions'],
    discouragedContexts: ['Critical destructive confirmations (use modal alertdialog instead)'],
    misuseWarnings: ['Never disguise a blocking modal flow as a tiny dismissible popover.'],
    contentSlots: [
      {
        name: 'trigger',
        description: 'Button with aria-expanded.',
        required: true,
        acceptedContent: 'Button',
      },
      {
        name: 'panel',
        description: 'Anchored rich content or controls.',
        required: true,
        acceptedContent: 'Interactive panel',
      },
    ],
    variants: [
      { id: 'anchored', label: 'Anchored Non-Modal', purpose: 'Flips within viewport bounds.' },
    ],
    interactionComplexity: 'HIGH',
    interactionStates: [
      {
        state: 'closed',
        trigger: 'Default / Escape / outside click',
        visualCue: 'Hidden',
        ariaOrDomNote: 'aria-expanded="false"',
      },
      {
        state: 'open',
        trigger: 'Trigger click/Enter',
        visualCue: 'Anchored floating surface',
        ariaOrDomNote: 'aria-expanded="true"',
      },
    ],
    accessibility: {
      nativeElementPreferred: 'Popover API (popover="auto") or Radix/React Aria non-modal popover',
      landmarkOrRole: 'dialog (non-modal) or region',
      accessibleNameRequirement:
        'Trigger button labeled clearly; panel titled via aria-label/aria-labelledby.',
      semanticStructure:
        'Non-modal: underlying page remains interactive; Tab exits cleanly after panel controls.',
      keyboardInteractions: [
        'Enter/Space toggles',
        'Escape dismisses and returns focus to trigger',
      ],
      focusBehavior: 'Restores focus to trigger on Escape/close.',
      screenReaderNotes: 'Exposes aria-expanded state on trigger.',
      touchTargetPolicy: 'WCAG 2.2 SC 2.5.8 24x24px AA minimum.',
      reducedMotionBehavior: 'Instant appearance without scale bounce.',
      responsiveIntegrity: 'Converts cleanly to bounded sheet/max-width panel at 320px.',
      epistemicClassification: 'MIXED',
      normativeStandards: ['WCAG 2.2 SC 2.1.1', 'WCAG 2.2 SC 2.4.3', 'WCAG 2.2 SC 4.1.2'],
      requiresRuntimeVerification: [
        'Collision flip positioning',
        'Z-index stacking context without clipping',
      ],
    },
    responsiveBehavior:
      'Flips placement automatically; constrains max-width within viewport margins.',
    tokenDependencies: TOKEN_PRESETS.overlay,
    evidenceRefs: ['EVID-A11Y-005', 'EVID-DOM-003'],
    antiPatternRefs: ['ANTI-A11Y-004'],
    externalReferenceIds: ['OS-COMP-02', 'OS-COMP-03', 'OS-D2C-05'],
  }),
  defineDescriptor({
    id: 'CMP-OVRL-DROPDOWN-MENU',
    name: 'Dropdown Action Menu',
    description:
      'Anchored non-modal menu listing discrete command actions (Edit, Duplicate, Archive) invoked from an explicit trigger button.',
    primaryCategory: 'overlays',
    secondaryCategories: ['interactive'],
    family: 'menus',
    granularity: 'pattern',
    semanticPurpose:
      'Consolidates secondary contextual actions cleanly without cluttering rows or headers.',
    problemAddressed:
      'Keeps toolbars and table rows uncluttered while preserving keyboard operability.',
    searchTerms: ['dropdown menu', 'action menu', 'kebab menu', 'overflow menu'],
    aliases: ['action-menu', 'overflow-menu'],
    capabilities: ['roving-focus', 'typeahead', 'separators', 'collision-positioning'],
    suitableContexts: ['Table row actions', 'Toolbar overflow menus', 'Account menus'],
    discouragedContexts: ['Primary site navigation links (prefer disclosure/<nav><a>)'],
    misuseWarnings: [
      'Use APG menu semantics strictly for action lists — not general page navigation links.',
    ],
    contentSlots: [
      {
        name: 'trigger',
        description: 'Explicit button ("More actions for <item>").',
        required: true,
        acceptedContent: 'Button',
      },
      {
        name: 'items',
        description: 'Grouped action menu items.',
        required: true,
        acceptedContent: 'Menu items',
      },
    ],
    variants: [
      {
        id: 'row-overflow',
        label: 'Row Overflow',
        purpose: 'Compact kebab trigger naming target row.',
      },
    ],
    interactionComplexity: 'HIGH',
    interactionStates: [
      { state: 'closed', trigger: 'Default / Escape / select', visualCue: 'Menu hidden' },
      {
        state: 'open',
        trigger: 'Click / Enter / ArrowDown',
        visualCue: 'Anchored menu with highlighted item',
      },
    ],
    accessibility: {
      nativeElementPreferred: 'Radix/React Aria Menu primitive (role="menu"/role="menuitem")',
      landmarkOrRole: 'menu / menuitem',
      accessibleNameRequirement:
        'Icon-only trigger names exact target entity ("Actions for Invoice 1042").',
      semanticStructure: 'Separators and sub-group labels marked cleanly.',
      keyboardInteractions: [
        'Up/Down traverses items',
        'Home/End jumps',
        'Enter activates',
        'Escape closes & restores focus',
        'Typeahead jumps by letter',
      ],
      focusBehavior: 'First item focused on open; closes cleanly restoring trigger focus.',
      screenReaderNotes: 'Menu item count and destructive state read clearly.',
      touchTargetPolicy: '44x44px comfortable menu row height on touch.',
      reducedMotionBehavior: 'Instant open/close.',
      responsiveIntegrity: 'Never clips outside viewport horizontally.',
      epistemicClassification: 'APG_RECOMMENDED_PATTERN',
      normativeStandards: ['WCAG 2.2 SC 2.1.1', 'WCAG 2.2 SC 2.4.3', 'WCAG 2.2 SC 4.1.2'],
      requiresRuntimeVerification: ['Arrow-key traversal & typeahead', 'Trigger focus restoration'],
    },
    responsiveBehavior: 'Anchored collision-aware flip; generous hit rows on touch.',
    tokenDependencies: TOKEN_PRESETS.overlay,
    evidenceRefs: ['EVID-A11Y-005', 'EVID-SYS-003'],
    antiPatternRefs: ['ANTI-A11Y-004', 'ANTI-RSP-002'],
    externalReferenceIds: ['OS-COMP-02', 'OS-COMP-03', 'OS-COMP-13', 'OS-A11Y-08'],
  }),
  defineDescriptor({
    id: 'CMP-OVRL-CONTEXT-MENU',
    name: 'Context Menu',
    description:
      'Pointer right-click / long-press shortcut menu duplicating contextual actions that MUST also remain reachable via a visible button or keyboard shortcut.',
    primaryCategory: 'overlays',
    secondaryCategories: ['interactive'],
    family: 'menus',
    granularity: 'pattern',
    semanticPurpose: 'Offers power-user spatial shortcut access at pointer coordinates.',
    problemAddressed:
      'Speeds canvas, file-tree, and operational grid interactions without sacrificing accessibility.',
    searchTerms: ['context menu', 'right-click menu', 'contextual actions'],
    aliases: ['right-click-menu'],
    capabilities: ['pointer-anchored', 'visible-fallback-required', 'keyboard-menu-key'],
    suitableContexts: ['Creative canvases', 'File explorers', 'Dense desktop tables'],
    discouragedContexts: ['Sole location of any critical action (fails discoverability & touch)'],
    misuseWarnings: [
      'Never hide an action exclusively inside a right-click context menu; expose a visible menu/button equivalent.',
    ],
    contentSlots: [
      {
        name: 'targetRegion',
        description: 'Interactive canvas or item row.',
        required: true,
        acceptedContent: 'Target element',
      },
      {
        name: 'items',
        description: 'Duplicate of visible contextual action items.',
        required: true,
        acceptedContent: 'Menu items',
      },
    ],
    variants: [
      {
        id: 'shortcut-mirror',
        label: 'Action Mirror',
        purpose: 'Mirrors visible dropdown menu actions.',
      },
    ],
    interactionComplexity: 'HIGH',
    interactionStates: [
      {
        state: 'open',
        trigger: 'Right-click / Shift+F10 / ContextMenu key',
        visualCue: 'Positioned menu clamped inside viewport',
      },
    ],
    compositionRelations: [
      {
        targetId: 'CMP-OVRL-DROPDOWN-MENU',
        relation: 'enhances',
        required: false,
        notes: 'Visible equivalent menu ensures discoverability.',
      },
    ],
    accessibility: {
      nativeElementPreferred:
        'Radix/React Aria ContextMenu primitive paired with visible dropdown trigger',
      landmarkOrRole: 'menu / menuitem',
      accessibleNameRequirement: 'Menu inherits target entity name.',
      semanticStructure: 'Identical keyboard menu contract to dropdown menu.',
      keyboardInteractions: [
        'Shift+F10 or ContextMenu key opens',
        'Arrow keys navigate',
        'Escape closes',
      ],
      focusBehavior: 'Restores focus to target item on close.',
      screenReaderNotes:
        'Do not suppress native browser context menu blindly on plain text/inputs.',
      touchTargetPolicy: '44x44px menu rows on touch.',
      reducedMotionBehavior: 'Instant appearance.',
      responsiveIntegrity: 'Clamps inside viewport edges.',
      epistemicClassification: 'APG_RECOMMENDED_PATTERN',
      normativeStandards: ['WCAG 2.2 SC 2.1.1', 'WCAG 2.2 SC 2.5.1'],
      requiresRuntimeVerification: ['Visible non-right-click action equivalent exists'],
    },
    responsiveBehavior: 'Clamped coordinate placement; visible overflow button primary on touch.',
    tokenDependencies: TOKEN_PRESETS.overlay,
    evidenceRefs: ['EVID-A11Y-005'],
    antiPatternRefs: ['ANTI-RSP-004'],
    externalReferenceIds: ['OS-COMP-02', 'OS-COMP-13'],
  }),
  defineDescriptor({
    id: 'CMP-OVRL-NOTIFICATION',
    name: 'Notification / Toast',
    description:
      'Transient non-blocking status feedback message confirming completed actions or surfacing non-fatal background notices with persistent fallback option.',
    primaryCategory: 'overlays',
    secondaryCategories: ['data-display'],
    family: 'feedback-overlays',
    granularity: 'pattern',
    semanticPurpose:
      'Provides lightweight non-interrupting confirmation of completed background actions.',
    problemAddressed:
      'Acknowledges actions (saved, copied, archived + optional Undo) without interrupting workflow.',
    searchTerms: ['toast', 'snackbar', 'notification', 'flash message', 'alert banner'],
    aliases: ['toast', 'snackbar'],
    capabilities: ['polite-live-region', 'manual-dismiss', 'pause-on-hover-focus', 'optional-undo'],
    suitableContexts: ['Save confirmations', 'Copy-link feedback', 'Undoable delete notices'],
    discouragedContexts: [
      'Critical form validation errors or fatal security warnings (use inline/persistent alert instead)',
    ],
    misuseWarnings: [
      'Never auto-dismiss critical error messages containing actionable instructions before users read them.',
      'Toasts containing interactive buttons (Undo) must pause auto-dismiss on hover/focus (WCAG 2.2 SC 2.2.1).',
    ],
    contentSlots: [
      {
        name: 'message',
        description: 'Concise factual outcome.',
        required: true,
        acceptedContent: 'Short text',
      },
      {
        name: 'action',
        description: 'Optional Undo/View link.',
        required: false,
        acceptedContent: 'Button/link',
      },
      {
        name: 'dismiss',
        description: 'Explicit close button.',
        required: true,
        acceptedContent: 'Labeled button',
      },
    ],
    variants: [
      { id: 'status-toast', label: 'Polite Toast', purpose: 'Brief confirmation (role="status").' },
      {
        id: 'persistent-banner',
        label: 'Persistent Inline Notice',
        purpose: 'Preferred for actionable errors.',
      },
    ],
    interactionComplexity: 'MEDIUM',
    interactionStates: [
      {
        state: 'visible',
        trigger: 'Outcome emitted',
        visualCue: 'Semantic icon + text + close trigger',
      },
      {
        state: 'paused',
        trigger: 'Pointer hover or focus inside',
        visualCue: 'Timer paused cleanly',
      },
    ],
    accessibility: {
      nativeElementPreferred:
        'role="status" aria-live="polite" (non-urgent); role="alert" only sparingly',
      landmarkOrRole: 'status / alert',
      accessibleNameRequirement: 'Close button labeled "Dismiss notification".',
      semanticStructure:
        'Avoid obscuring focused controls or sticky bottom action bars (SC 2.4.11).',
      keyboardInteractions: ['Dismiss reachable cleanly; optional landmark shortcut'],
      focusBehavior: 'Do NOT steal focus when toast appears.',
      screenReaderNotes: 'Live container exists in DOM before message injection.',
      nonColorStatusCues: 'Icon + status prefix text + semantic color.',
      touchTargetPolicy: 'WCAG 2.2 SC 2.5.8 24x24px minimum on Dismiss/Undo.',
      reducedMotionBehavior: 'Disable slide-in/bounce animations.',
      responsiveIntegrity: 'Full-width safe margin bar on mobile.',
      epistemicClassification: 'MIXED',
      normativeStandards: ['WCAG 2.2 SC 2.2.1', 'WCAG 2.2 SC 2.4.11', 'WCAG 2.2 SC 4.1.3'],
      requiresRuntimeVerification: [
        'No focus stealing',
        'Pause timer on hover/focus',
        'Never covers focused bottom buttons',
      ],
    },
    responsiveBehavior: 'Anchored bottom-center/top-center full-width margin on narrow screens.',
    tokenDependencies: TOKEN_PRESETS.overlay,
    evidenceRefs: ['EVID-SYS-004', 'EVID-A11Y-001'],
    antiPatternRefs: ['ANTI-A11Y-001'],
  }),
  defineDescriptor({
    id: 'CMP-OVRL-DRAWER-SHEET',
    name: 'Drawer / Sheet',
    description:
      'Edge-anchored sliding panel for secondary inspection, mobile navigation, filter controls, or cart review — supporting explicit modal vs non-modal modes.',
    primaryCategory: 'overlays',
    secondaryCategories: ['modals', 'navigation'],
    family: 'edge-overlays',
    granularity: 'pattern',
    semanticPurpose:
      'Reveals spacious secondary UI while hinting at underlying spatial continuity.',
    problemAddressed:
      'Serves mobile filters, cart bags, and record inspectors more naturally than cramped popovers.',
    searchTerms: ['drawer', 'sheet', 'side panel', 'slide over', 'bottom sheet'],
    aliases: ['slide-over', 'bottom-sheet', 'side-sheet'],
    capabilities: [
      'modal-or-non-modal-explicit',
      'edge-anchoring',
      'scroll-body',
      'focus-restoration',
    ],
    suitableContexts: [
      'Cart drawers',
      'Mobile filter sheets',
      'Operational row inspectors',
      'Mobile nav',
    ],
    discouragedContexts: ['Tiny single-sentence hints (use tooltip/popover)'],
    misuseWarnings: [
      'Explicitly declare modal=true (traps focus + inert backdrop) vs modal=false (companion inspector).',
    ],
    contentSlots: [
      {
        name: 'header',
        description: 'Title + explicit Close button.',
        required: true,
        acceptedContent: 'Heading + button',
      },
      {
        name: 'body',
        description: 'Scrollable content area.',
        required: true,
        acceptedContent: 'Content/form/list',
      },
      {
        name: 'footer',
        description: 'Optional sticky Apply/Checkout actions.',
        required: false,
        acceptedContent: 'Buttons',
      },
    ],
    variants: [
      {
        id: 'side-modal',
        label: 'Side Modal Sheet',
        purpose: 'Edge panel with focus trap & inert background.',
      },
      { id: 'bottom-mobile', label: 'Bottom Sheet', purpose: 'Thumb-friendly mobile drawer.' },
      {
        id: 'companion-non-modal',
        label: 'Companion Panel',
        purpose: 'Non-modal inspector allowing simultaneous main-page interaction.',
      },
    ],
    interactionComplexity: 'HIGH',
    interactionStates: [
      { state: 'closed', trigger: 'Default / Escape / Close', visualCue: 'Hidden/inert' },
      {
        state: 'open',
        trigger: 'Trigger activation',
        visualCue: 'Edge panel with clear boundary + optional backdrop',
      },
    ],
    accessibility: {
      nativeElementPreferred:
        '<dialog> / Radix Sheet when modal=true; <aside> complementary when modal=false',
      landmarkOrRole: 'dialog (aria-modal="true") OR complementary (non-modal)',
      accessibleNameRequirement:
        'Clear heading referenced via aria-labelledby; Close button labeled.',
      semanticStructure:
        'Do NOT mix non-modal backdrop dismissal expectations with modal focus trap.',
      keyboardInteractions: [
        'Escape closes & restores focus',
        'Tab contained ONLY when modal=true',
      ],
      focusBehavior: 'Initial focus moves into drawer header/control on modal open.',
      screenReaderNotes: 'Clearly distinguishes modal dialog from complementary side region.',
      touchTargetPolicy: '44x44px recommended on Close/Apply actions.',
      reducedMotionBehavior: 'Instant edge show/hide without slide translation.',
      responsiveIntegrity: 'Full-width safe area inset support on mobile.',
      epistemicClassification: 'MIXED',
      normativeStandards: ['WCAG 2.2 SC 2.1.1', 'WCAG 2.2 SC 2.1.2', 'WCAG 2.2 SC 2.4.3'],
      requiresRuntimeVerification: [
        'Modal vs non-modal focus behavior matches declaration',
        'Inner scroll at short viewport height',
      ],
    },
    responsiveBehavior: 'Full-width or bottom sheet on mobile; bounded side panel on desktop.',
    tokenDependencies: TOKEN_PRESETS.modal,
    evidenceRefs: ['EVID-DOM-003', 'EVID-A11Y-005'],
    antiPatternRefs: ['ANTI-A11Y-004'],
    externalReferenceIds: ['OS-COMP-02', 'OS-COMP-03'],
  }),
];
