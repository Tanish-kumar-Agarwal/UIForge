import type { ComponentMetadataOverride } from './overrides-types.js';
import { cst, cx, ex, p } from './overrides-types.js';

export const OVERRIDES_DASH_AUTH_ECOM_FOOT: Readonly<Record<string, ComponentMetadataOverride>> = {
  // ---- DASHBOARDS (6) ----
  'CMP-DASH-ANALYTICAL': {
    functionalSynonyms: ['analytics dashboard', 'bi workspace', 'metrics dashboard'],
    visualCharacteristics: ['structured', 'high-density', 'restrained'],
    serverClientSuitability: 'HYBRID',
    props: [
      p('navigationSlot', 'Slot<SidebarNav>', true, 'Persistent workspace wayfinding.'),
      p('filterBarSlot', 'Slot<FilterBar>', true, 'Shared timeframe/segment filter state.'),
      p(
        'kpiStrip',
        'ReadonlyArray<MetricCardProps>',
        true,
        'Primary summary KPIs paired with timeframes.',
      ),
      p(
        'charts',
        'ReadonlyArray<ChartProps>',
        true,
        'Quantitative visualizations with table fallbacks.',
      ),
    ],
    variantDimensions: {
      density: ['compact', 'balanced'],
      layout: ['sidebar-plus-grid', 'top-tabs-grid'],
      state: ['loading', 'populated', 'partial-error', 'empty'],
    },
    responsive: {
      reflowStrategy: 'STACK',
      narrowContainerAdaptation:
        'Collapses sidebar to drawer, stacks charts single-column, keeps tables in 2D scroll wrappers.',
      overflowStrategy: 'Per-region scroll isolation prevents full-page horizontal overflow.',
      largeScreenSuitable: true,
    },
    a11yCapabilities: [
      'landmark-navigation',
      'keyboard-operable',
      'non-color-status',
      'screen-reader-chart-summary',
      'screen-reader-table',
      'reduced-motion-safe',
    ],
    complexityDims: cx('HIGH', 'HIGH', 'VERY_HIGH', 'MEDIUM', 'HIGH', 'HIGH', 'HIGH'),
    complexityRationale:
      'Composes navigation, shared filter synchronization, KPIs, charts, tables, and distinct async states across regions.',
    usageExample: ex(
      'SaaS revenue analytics workspace',
      'Explore ARR, churn, and cohort tables under shared 90-day filters.',
      'Sidebar nav, filter toolbar, 4 KPI cards, 1 line chart, 1 sortable table.',
      { kpiCount: 4, chartCount: 1 },
      'Propagates timeframe filter across all regions and surfaces partial-load errors honestly.',
      {
        antiUse: 'Do not crowd >12 equal-weight widgets onto one screen without visual hierarchy.',
      },
    ),
  },
  'CMP-DASH-OPERATIONAL': {
    functionalSynonyms: [
      'operations console',
      'live ops dashboard',
      'dispatch workspace',
      'control room ui',
    ],
    visualCharacteristics: ['high-density', 'structured', 'high-contrast', 'flat'],
    serverClientSuitability: 'CLIENT_INTERACTIVE',
    props: [
      p(
        'refreshIntervalSec',
        'number | null',
        false,
        'Explicit polling interval or manual refresh mode.',
        { defaultValue: 'null' },
      ),
      p('queueTable', 'Slot<DataGrid>', true, 'Dense operational queue with keyboard navigation.'),
      p('statusSummary', 'Slot<StatusBand>', true, 'Non-color system/queue state overview.'),
    ],
    variantDimensions: {
      density: ['compact', 'ultra-compact'],
      layout: ['split-pane', 'console-grid'],
      state: ['live', 'paused', 'stale-data', 'degraded'],
    },
    responsive: {
      reflowStrategy: 'LOCALIZED_SCROLL_2D',
      narrowContainerAdaptation:
        'Prioritizes critical queue alerts above fold while preserving 2D table scrolling.',
      overflowStrategy: 'Bounded panes prevent accidental scroll loss during updates.',
      largeScreenSuitable: true,
    },
    a11yCapabilities: [
      'landmark-navigation',
      'keyboard-operable',
      'non-color-status',
      'live-region',
      'screen-reader-table',
      'reduced-motion-safe',
    ],
    complexityDims: cx('VERY_HIGH', 'VERY_HIGH', 'VERY_HIGH', 'HIGH', 'VERY_HIGH', 'HIGH', 'HIGH'),
    complexityRationale:
      'Real-time stale-state honesty, live-region throttling, dense queue controls, and split-pane ergonomics.',
    usageExample: ex(
      'Industrial operations dispatch console',
      'Monitor active alerts and work queues with low motion and clear stale-data warnings.',
      'Split-pane layout with explicit Pause Updates toggle and dense operational grid.',
      { refreshIntervalSec: 30 },
      'Indicates stale timestamp visibly and avoids jarring animated counter resets.',
      { antiUse: 'Never flood aria-live regions on every sub-second tick.' },
    ),
  },
  'CMP-DASH-ADMINISTRATIVE': {
    functionalSynonyms: ['admin panel', 'back office dashboard', 'management console'],
    visualCharacteristics: ['structured', 'restrained', 'flat'],
    serverClientSuitability: 'HYBRID',
    props: [
      p(
        'resourceNav',
        'Slot<SidebarNav>',
        true,
        'Entity management links (Users, Roles, Audit Logs).',
      ),
      p('entityTable', 'Slot<DataTable>', true, 'Paginated/searchable resource table.'),
      p(
        'primaryAction',
        'Slot<ActionButton>',
        false,
        'Explicit create/invite action wired to validated dialog/form.',
      ),
    ],
    variantDimensions: {
      density: ['comfortable', 'compact'],
      layout: ['sidebar-crud'],
      state: ['loading', 'populated', 'permission-denied', 'empty'],
    },
    responsive: {
      reflowStrategy: 'STACK',
      narrowContainerAdaptation: 'Sidebar collapses to drawer; CRUD forms stack single-column.',
      overflowStrategy: 'Table keeps independent 2D scroll.',
    },
    a11yCapabilities: [
      'landmark-navigation',
      'keyboard-operable',
      'screen-reader-table',
      'form-error-identification',
      'non-color-status',
    ],
    complexityDims: cx('HIGH', 'HIGH', 'HIGH', 'LOW', 'HIGH', 'HIGH', 'HIGH'),
    complexityRationale:
      'Unites entity listing, filtering, permission-aware actions, and destructive confirmation flows.',
    usageExample: ex(
      'Team & role administration console',
      'Manage workspace members, roles, and audit trails cleanly.',
      'Sidebar nav, filterable user table, invite dialog, and destructive revoke confirm.',
      { layout: 'sidebar-crud' },
      'Pairs destructive revocations with explicit confirmation modals and honest RBAC empty states.',
      { antiUse: 'UI hiding of buttons does NOT enforce server authorization.' },
    ),
  },
  'CMP-DASH-MONITORING': {
    functionalSynonyms: ['telemetry dashboard', 'observability console', 'system health monitor'],
    visualCharacteristics: ['high-density', 'structured', 'high-contrast'],
    serverClientSuitability: 'CLIENT_INTERACTIVE',
    props: [
      p(
        'serviceStatus',
        'ReadonlyArray<{ name: string; state: string; updatedAt: string }>',
        true,
        'Live status list with non-color state text.',
      ),
      p('metricsSeries', 'ReadonlyArray<ChartProps>', true, 'Time-series telemetry charts.'),
      p(
        'rearrangeable',
        'boolean',
        false,
        'Optional drag-and-drop widget layout (requires Phase 02.5 OS-DASH-05 6-test a11y audit).',
        { defaultValue: 'false', allowedValues: ['true', 'false'] },
      ),
    ],
    variantDimensions: {
      density: ['compact', 'ultra-compact'],
      layout: ['fixed-grid', 'optional-resizable'],
      state: ['healthy', 'degraded', 'incident', 'stale'],
    },
    responsive: {
      reflowStrategy: 'STACK',
      narrowContainerAdaptation:
        'Stacks telemetry panels vertically keeping alert severity text foremost.',
      overflowStrategy: 'Preserves readable time axes.',
      largeScreenSuitable: true,
    },
    a11yCapabilities: [
      'landmark-navigation',
      'keyboard-operable',
      'non-color-status',
      'screen-reader-chart-summary',
      'live-region',
      'reduced-motion-safe',
    ],
    complexityDims: cx(
      'VERY_HIGH',
      'VERY_HIGH',
      'VERY_HIGH',
      'HIGH',
      'VERY_HIGH',
      'VERY_HIGH',
      'HIGH',
    ),
    complexityRationale:
      'Optional OS-DASH-05 grid carries Phase 02.5 RESTRICTED preliminary 5.5/10 a11y caveat requiring full 6-test verification.',
    usageExample: ex(
      'Service uptime & incident telemetry view',
      'Track error rates, latency histograms, and incident status with explicit timestamps.',
      'Fixed responsive grid (rearrangeable=false by default) with low-motion alerts.',
      { rearrangeable: false },
      'Never relies on pulsing red/green dots alone; exposes severity text and last-updated time.',
      {
        antiUse:
          'Do not enable drag-and-drop widget rearrangement without keyboard reorder fallback and OS-DASH-05 audit.',
      },
    ),
    compatibilityConstraints: [
      cst(
        'CMP-CST-MON-RGL',
        'LICENSE',
        'PREFERENCE',
        'Optional OS-DASH-05 widget grid',
        'react-grid-layout is RESTRICTED in Phase 02.5 (5.5/10 preliminary a11y) pending 6-test audit.',
        { ruleType: 'license-restriction', value: 'OS-DASH-05' },
      ),
    ],
  },
  'CMP-DASH-KPI-SUMMARY': {
    functionalSynonyms: ['metrics row', 'kpi strip', 'executive summary band'],
    visualCharacteristics: ['structured', 'minimal', 'high-density'],
    serverClientSuitability: 'SERVER_SAFE',
    props: [
      p(
        'metrics',
        'ReadonlyArray<MetricCardProps>',
        true,
        '3–5 concise top-level indicators with timeframes.',
      ),
    ],
    variantDimensions: {
      density: ['compact', 'balanced'],
      layout: ['responsive-grid', 'divided-strip'],
    },
    responsive: {
      reflowStrategy: 'STACK',
      narrowContainerAdaptation:
        'Wraps cleanly from 4-col desktop to 2-col tablet and 1-col mobile.',
      overflowStrategy: 'Fluid minmax tracks prevent squeezed numerals.',
    },
    a11yCapabilities: ['non-color-status', 'text-alternative'],
    complexityDims: cx('LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'LOW'),
    complexityRationale: 'Lightweight responsive grid of KPI summary cards.',
    usageExample: ex(
      'Executive overview 4-KPI summary strip',
      'Present top 4 quarterly metrics at top of a reporting page.',
      '4 metric cards each declaring unit and measurement window.',
      { metricCount: 4 },
      'Equal-height alignment with readable tabular numerals.',
      { antiUse: 'Avoid dumping >6 competing headline KPIs into one row.' },
    ),
  },
  'CMP-DASH-REPORTING-OVERVIEW': {
    functionalSynonyms: ['reporting dashboard', 'summary report view', 'printable overview'],
    visualCharacteristics: ['editorial', 'structured', 'restrained'],
    serverClientSuitability: 'HYBRID',
    props: [
      p('reportPeriod', 'string', true, 'Explicit reporting window label.'),
      p(
        'sections',
        'ReadonlyArray<ReportSection>',
        true,
        'Ordered executive summary, chart, and table sections.',
      ),
      p('exportTrigger', 'Slot<ActionButton>', false, 'Optional print/CSV export trigger.'),
    ],
    variantDimensions: { visual: ['screen-view', 'print-friendly'], density: ['comfortable'] },
    responsive: {
      reflowStrategy: 'STACK',
      narrowContainerAdaptation: 'Single-column readable flow with print-friendly page breaks.',
      overflowStrategy: 'Tables use 2D scroll on screen and full width in print.',
    },
    a11yCapabilities: [
      'landmark-navigation',
      'screen-reader-chart-summary',
      'screen-reader-table',
      'text-alternative',
    ],
    complexityDims: cx('MEDIUM', 'LOW', 'HIGH', 'LOW', 'MEDIUM', 'MEDIUM', 'MEDIUM'),
    complexityRationale:
      'Structured narrative-plus-data composition balancing screen readability and print layout.',
    usageExample: ex(
      'Monthly finance reporting overview',
      'Summarize period performance with clear narrative, chart, and source table.',
      'reportPeriod="2026-11", narrative summary, bar chart, and line-item table.',
      { reportPeriod: '2026-11' },
      'Pairs every visualization with its exact underlying figures.',
      { antiUse: 'Do not omit source timeframe or currency denomination on printable reports.' },
    ),
  },

  // ---- AUTHENTICATION (7) ----
  'CMP-AUTH-SIGN-IN': {
    functionalSynonyms: ['login form', 'sign in screen', 'user login ui'],
    visualCharacteristics: ['minimal', 'restrained', 'structured'],
    serverClientSuitability: 'CLIENT_INTERACTIVE',
    props: [
      p(
        'onSubmit',
        '(credentials: { email: string; password: string }) => Promise<void>',
        true,
        'Host-app handler connecting real auth backend.',
      ),
      p(
        'allowPaste',
        'boolean',
        false,
        'WCAG 2.2 SC 3.3.8 forbids blocking password paste/managers.',
        { defaultValue: 'true', allowedValues: ['true'] },
      ),
      p('showPasswordToggle', 'boolean', false, 'Accessible reveal toggle button.', {
        defaultValue: 'true',
        allowedValues: ['true', 'false'],
      }),
    ],
    variantDimensions: {
      layout: ['centered-card', 'split-brand', 'inside-modal'],
      state: ['idle', 'submitting', 'invalid-credentials', 'rate-limited'],
    },
    responsive: {
      reflowStrategy: 'STACK',
      narrowContainerAdaptation:
        'Full-width mobile inputs with proper autocomplete and keyboard type hints.',
      overflowStrategy: 'Zero fixed heights that clip inline auth errors.',
    },
    a11yCapabilities: [
      'keyboard-operable',
      'form-error-identification',
      'accessible-naming',
      'live-region',
      'touch-friendly-target',
    ],
    complexityDims: cx('MEDIUM', 'MEDIUM', 'LOW', 'LOW', 'MEDIUM', 'HIGH', 'LOW'),
    complexityRationale:
      'Frontend UI only; autocomplete semantics, password manager/paste freedom (SC 3.3.8), and clear error feedback.',
    usageExample: ex(
      'Application sign-in UI shell',
      'Collect user email and password to submit to an external identity provider.',
      'Standard autocomplete="username"/"current-password", paste enabled, reveal toggle.',
      { allowPaste: true, showPasswordToggle: true },
      'Announces auth errors generically without leaking account existence; UI does NOT verify credentials.',
      {
        antiUse: 'Never claim this descriptor implements hashing, JWTs, CSRF, or session security.',
      },
    ),
    compatibilityConstraints: [
      cst(
        'CMP-CST-AUTH-BACKEND',
        'CAPABILITY',
        'HARD_INCOMPATIBILITY',
        'Requires backend identity provider',
        'Frontend UI descriptor only; cannot authenticate users without real backend service.',
        { ruleType: 'requires-backend-service' },
      ),
    ],
  },
  'CMP-AUTH-REGISTRATION': {
    functionalSynonyms: ['signup form', 'create account ui', 'onboarding registration'],
    visualCharacteristics: ['structured', 'restrained', 'spacious'],
    serverClientSuitability: 'CLIENT_INTERACTIVE',
    props: [
      p('fields', 'ReadonlyArray<FieldSpec>', true, 'Minimal necessary registration fields only.'),
      p('passwordGuidance', 'string', true, 'Plain-language requirements shown before typing.'),
      p(
        'consentLabel',
        'string',
        false,
        'Unchecked explicit opt-in consent copy when legally required.',
      ),
    ],
    variantDimensions: {
      layout: ['single-column-card', 'split-context'],
      state: ['idle', 'validating', 'submitting', 'email-exists', 'succeeded'],
    },
    responsive: {
      reflowStrategy: 'STACK',
      narrowContainerAdaptation: 'Stacks all fields vertically at 100% width.',
      overflowStrategy: 'Inline password guidance wraps cleanly.',
    },
    a11yCapabilities: [
      'keyboard-operable',
      'form-error-identification',
      'accessible-naming',
      'non-color-status',
      'touch-friendly-target',
    ],
    complexityDims: cx('MEDIUM', 'MEDIUM', 'LOW', 'LOW', 'MEDIUM', 'HIGH', 'LOW'),
    complexityRationale:
      'Accessible password rule guidance, paste freedom (SC 3.3.8), and explicit unchecked consent patterns.',
    usageExample: ex(
      'Account creation form UI',
      'Register a new user using minimal required inputs and upfront password guidance.',
      'Email, password with autocomplete="new-password", and visible requirements.',
      { allowPaste: true },
      'Preserves entered values on validation error and delegates creation to backend.',
      {
        antiUse: 'Never pre-check marketing consent or hide password policy until after rejection.',
      },
    ),
    compatibilityConstraints: [
      cst(
        'CMP-CST-REG-BACKEND',
        'CAPABILITY',
        'HARD_INCOMPATIBILITY',
        'Requires backend identity service',
        'Account persistence, hashing, and verification email delivery live outside UI.',
        { ruleType: 'requires-backend-service' },
      ),
    ],
  },
  'CMP-AUTH-PASSWORD-RECOVERY': {
    functionalSynonyms: [
      'account recovery',
      'forgot password',
      'reset password form',
      'password reset ui',
    ],
    visualCharacteristics: ['minimal', 'restrained', 'structured'],
    serverClientSuitability: 'CLIENT_INTERACTIVE',
    props: [
      p(
        'onRequestReset',
        '(email: string) => Promise<void>',
        true,
        'Triggers backend recovery request handler.',
      ),
      p(
        'confirmationCopy',
        'string',
        true,
        'Non-enumerating generic confirmation message ("If an account exists...").',
      ),
      p('backToSignInHref', 'string', true, 'Clear navigation link returning to sign-in.'),
    ],
    variantDimensions: {
      layout: ['request-email', 'set-new-password'],
      state: ['idle', 'submitting', 'sent-generic', 'expired-token', 'error'],
    },
    responsive: {
      reflowStrategy: 'STACK',
      narrowContainerAdaptation:
        'Clean centered single-column mobile form with generous submit touch target.',
      overflowStrategy: 'Natural flow with zero external dependencies.',
    },
    a11yCapabilities: [
      'keyboard-operable',
      'form-error-identification',
      'accessible-naming',
      'live-region',
      'touch-friendly-target',
    ],
    complexityDims: cx('LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'MEDIUM', 'LOW'),
    complexityRationale:
      'Focused single-field UI flow requiring zero extra dependencies and honest non-enumerating confirmation.',
    usageExample: ex(
      'Mobile-friendly account recovery form',
      'Let users request a password reset link without extra dependencies or email enumeration.',
      'Single email field (autocomplete="email"), Submit button, and generic confirmation banner.',
      { layout: 'request-email' },
      'Submits to host handler and displays neutral confirmation regardless of email existence.',
      { antiUse: 'Never reveal "No account found with that email" (account enumeration risk).' },
    ),
    compatibilityConstraints: [
      cst(
        'CMP-CST-REC-BACKEND',
        'CAPABILITY',
        'HARD_INCOMPATIBILITY',
        'Requires backend reset token service',
        'Email dispatch and time-limited reset tokens must be implemented server-side.',
        { ruleType: 'requires-backend-service' },
      ),
    ],
  },
  'CMP-AUTH-VERIFICATION': {
    functionalSynonyms: ['email verification ui', 'otp confirmation screen', 'verify identity'],
    visualCharacteristics: ['minimal', 'restrained', 'structured'],
    serverClientSuitability: 'CLIENT_INTERACTIVE',
    props: [
      p('channelLabel', 'string', true, 'Masked destination description supplied by backend.'),
      p('codeLength', 'number', false, 'Expected verification code length.', {
        defaultValue: '6',
        constraints: ['4 <= codeLength <= 10'],
      }),
      p('onResend', '() => Promise<void>', true, 'Requests new code with honest cooldown readout.'),
    ],
    variantDimensions: {
      layout: ['link-pending', 'code-entry'],
      state: ['awaiting', 'verifying', 'expired', 'invalid-code', 'verified'],
    },
    responsive: {
      reflowStrategy: 'STACK',
      narrowContainerAdaptation:
        'Supports single autocomplete="one-time-code" input for reliable mobile paste/autofill.',
      overflowStrategy: 'Wraps cooldown and support link cleanly.',
    },
    a11yCapabilities: [
      'keyboard-operable',
      'form-error-identification',
      'accessible-naming',
      'live-region',
      'touch-friendly-target',
    ],
    complexityDims: cx('MEDIUM', 'MEDIUM', 'LOW', 'LOW', 'MEDIUM', 'HIGH', 'LOW'),
    complexityRationale:
      'Single OTP input (avoiding fragile 6-box focus traps) plus accessible resend cooldown.',
    usageExample: ex(
      'Email verification code entry',
      'Let users enter or paste a 6-digit verification code effortlessly on mobile.',
      'Single input with inputMode="numeric", autocomplete="one-time-code".',
      { codeLength: 6 },
      'Accepts pasted codes directly without forcing digit-by-digit retyping.',
      { antiUse: 'Do not block paste or auto-submit unexpectedly before review.' },
    ),
  },
  'CMP-AUTH-MFA': {
    functionalSynonyms: ['two factor auth ui', '2fa prompt', 'totp prompt', 'mfa challenge'],
    visualCharacteristics: ['restrained', 'structured', 'high-contrast'],
    serverClientSuitability: 'CLIENT_INTERACTIVE',
    props: [
      p('method', "'totp' | 'passkey' | 'recovery-code'", true, 'Selected second-factor UI path.', {
        allowedValues: ['totp', 'passkey', 'recovery-code'],
        defaultValue: 'totp',
      }),
      p(
        'onVerify',
        '(code: string) => Promise<void>',
        true,
        'Calls host server verification endpoint.',
      ),
      p(
        'onSwitchMethod',
        '() => void',
        true,
        'Exposes accessible fallback factor (e.g., recovery code).',
      ),
    ],
    variantDimensions: {
      interaction: ['totp-code', 'passkey-prompt', 'recovery-code'],
      state: ['awaiting', 'verifying', 'invalid', 'locked-out'],
    },
    responsive: {
      reflowStrategy: 'STACK',
      narrowContainerAdaptation:
        'Full-width input with clear switch-method link and paste support.',
      overflowStrategy: 'Natural stack.',
    },
    a11yCapabilities: [
      'keyboard-operable',
      'form-error-identification',
      'accessible-naming',
      'live-region',
      'touch-friendly-target',
    ],
    complexityDims: cx('HIGH', 'HIGH', 'LOW', 'LOW', 'HIGH', 'HIGH', 'LOW'),
    complexityRationale:
      'Multi-method fallback switching, SC 3.3.8 cognitive/memory compliance, and backend security boundary.',
    usageExample: ex(
      '2FA authenticator prompt with recovery fallback',
      'Prompt users for TOTP code while preserving paste and recovery-code access.',
      'method="totp" with visible "Use a recovery code" action.',
      { method: 'totp' },
      'Supports password manager autofill and delegates cryptographic check to backend.',
      {
        antiUse: 'Never implement client-side TOTP verification secrets or disable MFA copy/paste.',
      },
    ),
    compatibilityConstraints: [
      cst(
        'CMP-CST-MFA-BACKEND',
        'CAPABILITY',
        'HARD_INCOMPATIBILITY',
        'Requires server-side MFA verification',
        'Frontend prompt alone provides zero authentication assurance.',
        { ruleType: 'requires-backend-service' },
      ),
    ],
  },
  'CMP-AUTH-ACCOUNT-SELECTION': {
    functionalSynonyms: ['workspace switcher', 'account picker', 'org selector'],
    visualCharacteristics: ['structured', 'minimal', 'restrained'],
    serverClientSuitability: 'CLIENT_INTERACTIVE',
    props: [
      p(
        'accounts',
        'ReadonlyArray<{ id: string; label: string; roleLabel?: string }>',
        true,
        'Authenticated session accounts supplied by host app.',
      ),
      p('onSelect', '(accountId: string) => void', true, 'Selects active workspace/account.'),
    ],
    variantDimensions: {
      layout: ['list-picker', 'menu-switcher'],
      state: ['default', 'switching'],
    },
    responsive: {
      reflowStrategy: 'STACK',
      narrowContainerAdaptation: 'Generous full-width row buttons for touch selection.',
      overflowStrategy: 'Scrollable list when user belongs to many workspaces.',
      touchFriendly: true,
    },
    a11yCapabilities: ['keyboard-operable', 'accessible-naming', 'touch-friendly-target'],
    complexityDims: cx('LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'LOW', 'LOW'),
    complexityRationale:
      'Simple semantic list of account selection buttons with optional role hint.',
    usageExample: ex(
      'Multi-tenant workspace chooser',
      'Choose between personal and organization workspaces after sign-in.',
      '3 account options with clear org names and role text.',
      { accountCount: 3 },
      'Marks current workspace clearly and announces selection change.',
      { antiUse: 'Never expose internal tenant IDs unmasked or skip server permission checks.' },
    ),
  },
  'CMP-AUTH-SESSION-EXPIRY': {
    functionalSynonyms: ['session timeout notice', 'idle expiry dialog', 're-authenticate modal'],
    visualCharacteristics: ['layered', 'high-contrast', 'restrained'],
    serverClientSuitability: 'CLIENT_INTERACTIVE',
    props: [
      p('secondsRemaining', 'number', true, 'Real server-backed remaining session seconds.'),
      p(
        'onExtend',
        '() => Promise<void>',
        true,
        'Extends active session when permitted by server.',
      ),
      p('onSignOut', '() => void', true, 'Exits cleanly to sign-in screen.'),
    ],
    variantDimensions: {
      visual: ['inline-warning', 'alert-dialog'],
      state: ['warning', 'expired'],
    },
    responsive: {
      reflowStrategy: 'STACK',
      narrowContainerAdaptation:
        'Centered accessible dialog with clear stacked Extend / Sign out actions.',
      overflowStrategy: 'Zero viewport clipping.',
    },
    a11yCapabilities: [
      'keyboard-operable',
      'modal-focus-trap',
      'focus-restoration',
      'live-region',
      'accessible-naming',
      'touch-friendly-target',
    ],
    complexityDims: cx('MEDIUM', 'HIGH', 'LOW', 'LOW', 'MEDIUM', 'HIGH', 'LOW'),
    complexityRationale:
      'WCAG SC 2.2.1 timing adjustable control plus alertdialog focus discipline.',
    usageExample: ex(
      'Idle banking session expiry warning',
      'Give users an accessible way to extend a real expiring session before losing form work.',
      'Alert dialog with Extend Session and Sign Out controls.',
      { secondsRemaining: 120 },
      'Moves focus cleanly, throttles countdown announcements, and respects server session state.',
      { antiUse: 'Never fake countdown timers disconnected from actual backend TTL.' },
    ),
  },

};
