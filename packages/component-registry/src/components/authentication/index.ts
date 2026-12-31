import type { ComponentDescriptor } from '@uiforge/contracts';
import { TOKEN_PRESETS, defineDescriptor } from '../../shared/catalog-helpers.js';

const authBoundaryNote = [
  'UI pattern ONLY: does NOT implement authentication services, password hashing, session/token storage, OAuth/SSO protocol flows, rate limiting, CSRF, or authorization enforcement.',
];

const authA11y = (extra: string[] = []) => ({
  nativeElementPreferred:
    '<main><form> with <label>, proper autocomplete, and role="alert" error region',
  landmarkOrRole: 'main / form',
  accessibleNameRequirement:
    'Page/modal heading names exact task (Sign in, Create account, Verify code).',
  semanticStructure:
    'Standard autocomplete attributes enable password managers and reduce cognitive load (WCAG 2.2 SC 3.3.8).',
  keyboardInteractions: [
    'Tab traverses fields → show-password toggle → submit → recovery links',
    'Enter submits form',
  ],
  focusBehavior: 'Visible focus ring; focus moves to error summary on failed submission.',
  screenReaderNotes:
    'Generic neutral error messages protect account enumeration while remaining clear.',
  errorCommunication:
    'Plain-language feedback without revealing sensitive account existence unnecessarily.',
  nonColorStatusCues: 'Error banner pairs icon + text + semantic border.',
  touchTargetPolicy: '44x44px recommended on mobile auth inputs and submit buttons.',
  reducedMotionBehavior: 'No shake/bounce animation on failed credentials.',
  responsiveIntegrity: 'Centered narrow measure fits comfortably above mobile virtual keyboard.',
  epistemicClassification: 'MIXED' as const,
  normativeStandards: ['WCAG 2.2 SC 1.3.5', 'WCAG 2.2 SC 3.3.1', 'WCAG 2.2 SC 3.3.8'],
  requiresRuntimeVerification: [
    'Password manager autofill compatibility',
    'Allow paste on password/MFA fields (SC 3.3.8)',
    ...extra,
  ],
});

export const AUTHENTICATION_COMPONENTS: ReadonlyArray<ComponentDescriptor> = [
  defineDescriptor({
    id: 'CMP-AUTH-SIGN-IN',
    name: 'Sign-In Form Pattern',
    description:
      'Accessible credential sign-in UI with email/username, password visibility toggle, password-manager autocomplete, and recovery/registration links.',
    primaryCategory: 'authentication',
    secondaryCategories: ['forms'],
    family: 'auth-flows',
    granularity: 'workflow',
    semanticPurpose: 'Allows returning users to initiate authentication smoothly and accessibly.',
    problemAddressed:
      'Eliminates paste-blocking, missing autocomplete, and unlabeled password toggles.',
    searchTerms: ['sign in', 'login', 'auth form', 'signin'],
    aliases: ['login-form', 'signin'],
    capabilities: [
      'password-manager-friendly',
      'show-password-toggle',
      'sso-slot-optional',
      'neutral-error-feedback',
    ],
    suitableContexts: ['SaaS apps', 'Customer portals', 'Admin consoles', 'Modal sign-in wrapper'],
    discouragedContexts: ['Public read-only content requiring no account'],
    misuseWarnings: [
      'Never block paste or password managers inside password fields (WCAG 2.2 SC 3.3.8 Accessible Authentication).',
      'Can be wrapped inside CMP-MODL-FORM-DIALOG without duplicating this entry.',
    ],
    contentSlots: [
      {
        name: 'identifier',
        description: 'Email/username input (autocomplete="username").',
        required: true,
        acceptedContent: 'Form field control',
      },
      {
        name: 'password',
        description: 'Password input (autocomplete="current-password") + reveal toggle.',
        required: true,
        acceptedContent: 'Password field',
      },
      {
        name: 'actions',
        description: 'Submit button + Forgot password / Create account links.',
        required: true,
        acceptedContent: 'Button + links',
      },
    ],
    variants: [
      { id: 'centered-page', label: 'Standalone Page', purpose: 'Focused full-page sign-in.' },
      {
        id: 'modal-embedded',
        label: 'Modal Embedded',
        purpose: 'Composed inside CMP-MODL-FORM-DIALOG when contextual login is needed.',
      },
    ],
    interactionComplexity: 'MEDIUM',
    interactionStates: [
      { state: 'idle', trigger: 'Initial load', visualCue: 'Clean focused card or open form' },
      {
        state: 'password-visible',
        trigger: 'Toggle activated',
        visualCue: 'Clear eye icon + aria-pressed="true"',
      },
      {
        state: 'invalid',
        trigger: 'Rejected sign-in',
        visualCue: 'Neutral error banner preserving identifier',
      },
    ],
    compositionRelations: [
      { targetId: 'CMP-FORM-FIELD-CONTROL', relation: 'contains', required: true },
      { targetId: 'CMP-FORM-SUBMISSION-STATE', relation: 'contains', required: true },
      {
        targetId: 'CMP-MODL-FORM-DIALOG',
        relation: 'enhances',
        required: false,
        notes: 'Composable into modal auth flow without duplicate entry.',
      },
    ],
    accessibility: authA11y(['Allow passkey/SSO/password-manager without cognitive puzzle']),
    responsiveBehavior: 'Narrow constrained container centered cleanly with safe vertical padding.',
    tokenDependencies: TOKEN_PRESETS.form,
    evidenceRefs: ['EVID-SYS-004', 'EVID-A11Y-003'],
    antiPatternRefs: ['ANTI-A11Y-003', 'ANTI-A11Y-001'],
    nonFrontendResponsibilities: authBoundaryNote,
  }),
  defineDescriptor({
    id: 'CMP-AUTH-REGISTRATION',
    name: 'Registration Form Pattern',
    description:
      'Account creation UI displaying only necessary fields, autocomplete="new-password", transparent password rules, and factual terms/privacy links.',
    primaryCategory: 'authentication',
    secondaryCategories: ['forms'],
    family: 'auth-flows',
    granularity: 'workflow',
    semanticPurpose: 'Onboards new users while minimizing unnecessary data collection.',
    problemAddressed:
      'Reduces abandonment caused by surprise password-rule rejection after submit.',
    searchTerms: ['register', 'sign up', 'create account', 'onboarding auth'],
    aliases: ['signup-form', 'create-account'],
    capabilities: [
      'new-password-autocomplete',
      'upfront-requirements',
      'consent-checkbox-unchecked',
    ],
    suitableContexts: ['Self-serve SaaS', 'Ecommerce accounts', 'Community portals'],
    discouragedContexts: ['Invite-only internal admin systems'],
    misuseWarnings: [
      'Never pre-check marketing opt-in checkboxes. Always reveal password rules before submit.',
    ],
    contentSlots: [
      {
        name: 'identityFields',
        description: 'Minimal required account fields.',
        required: true,
        acceptedContent: 'Form field controls',
      },
      {
        name: 'passwordRules',
        description: 'Upfront requirement text linked via aria-describedby.',
        required: true,
        acceptedContent: 'Helper list',
      },
    ],
    variants: [
      {
        id: 'minimal-signup',
        label: 'Minimal Sign-Up',
        purpose: 'Email + password (or SSO) only.',
      },
    ],
    interactionComplexity: 'MEDIUM',
    interactionStates: [
      {
        state: 'editing',
        trigger: 'Typing password',
        visualCue: 'Non-color checklist feedback on actual policy',
      },
      {
        state: 'error',
        trigger: 'Invalid submission',
        visualCue: 'Error summary + inline field hints',
      },
    ],
    compositionRelations: [
      { targetId: 'CMP-FORM-FIELD-CONTROL', relation: 'contains', required: true },
      { targetId: 'CMP-INT-CHECKBOX', relation: 'optional-child', required: false },
    ],
    accessibility: authA11y(['Password requirement checklist non-color icons']),
    responsiveBehavior: 'Single-column vertical form fitting narrow screens cleanly.',
    tokenDependencies: TOKEN_PRESETS.form,
    evidenceRefs: ['EVID-SYS-004', 'EVID-A11Y-001'],
    antiPatternRefs: ['ANTI-A11Y-003', 'ANTI-A11Y-001'],
    nonFrontendResponsibilities: authBoundaryNote,
  }),
  defineDescriptor({
    id: 'CMP-AUTH-PASSWORD-RECOVERY',
    name: 'Password Recovery Flow',
    description:
      'Reset-request and new-password interface communicating neutral confirmation status and clear next steps.',
    primaryCategory: 'authentication',
    secondaryCategories: ['forms'],
    family: 'auth-flows',
    granularity: 'workflow',
    semanticPurpose: 'Guides locked-out users back into their account safely.',
    problemAddressed: 'Prevents dead-end recovery states while avoiding leaking account existence.',
    searchTerms: ['forgot password', 'password reset', 'recovery', 'reset link'],
    aliases: ['forgot-password', 'reset-password'],
    capabilities: ['neutral-confirmation', 'return-to-signin', 'new-password-entry'],
    suitableContexts: ['Password-authenticated web apps'],
    discouragedContexts: ['Passwordless / external-SSO-only applications'],
    misuseWarnings: [
      'Display neutral confirmation messaging ("If an account exists...") rather than revealing registered emails.',
    ],
    contentSlots: [
      {
        name: 'emailOrNewPassword',
        description: 'Identifier input (step 1) or new password (step 2).',
        required: true,
        acceptedContent: 'Form field control',
      },
      {
        name: 'confirmation',
        description: 'Neutral instruction explaining next email step.',
        required: true,
        acceptedContent: 'Status message',
      },
    ],
    variants: [
      { id: 'request-reset', label: 'Request Link', purpose: 'Step 1 request.' },
      { id: 'set-new', label: 'Set New Password', purpose: 'Step 2 reset completion.' },
    ],
    interactionComplexity: 'LOW',
    interactionStates: [
      {
        state: 'sent',
        trigger: 'Request submitted',
        visualCue: 'Neutral confirmation + resend/back links',
      },
    ],
    compositionRelations: [
      { targetId: 'CMP-FORM-FIELD-CONTROL', relation: 'contains', required: true },
    ],
    accessibility: authA11y(),
    responsiveBehavior: 'Centered single-column layout.',
    tokenDependencies: TOKEN_PRESETS.form,
    evidenceRefs: ['EVID-SYS-004'],
    antiPatternRefs: ['ANTI-A11Y-003'],
    nonFrontendResponsibilities: authBoundaryNote,
  }),
  defineDescriptor({
    id: 'CMP-AUTH-VERIFICATION',
    name: 'Email / Identity Verification UI',
    description:
      'Verification checkpoint prompting code entry or link confirmation with resend timer honesty and clear change-address escape.',
    primaryCategory: 'authentication',
    secondaryCategories: ['forms'],
    family: 'auth-flows',
    granularity: 'workflow',
    semanticPurpose: 'Confirms control of email/phone channel before completing sensitive actions.',
    problemAddressed: 'Gives clear recovery when codes expire or arrive in spam.',
    searchTerms: ['verify email', 'otp', 'verification code', 'confirm email'],
    aliases: ['otp-verification', 'verify-code'],
    capabilities: ['autocomplete-one-time-code', 'paste-enabled', 'resend-cooldown-ui'],
    suitableContexts: ['Account activation', 'Passwordless magic-code flows'],
    discouragedContexts: ['Low-risk anonymous flows'],
    misuseWarnings: [
      'Prefer one single input with autocomplete="one-time-code" over 6 fragile auto-advancing inputs that break paste/screen readers.',
    ],
    contentSlots: [
      {
        name: 'codeInput',
        description: 'Single text input with inputMode="numeric" autocomplete="one-time-code".',
        required: true,
        acceptedContent: 'Input control',
      },
      {
        name: 'recoveryLinks',
        description: 'Resend code and update email address actions.',
        required: true,
        acceptedContent: 'Buttons/links',
      },
    ],
    variants: [
      {
        id: 'single-otp-input',
        label: 'Single OTP Field',
        purpose: 'Most accessible and paste-friendly design.',
      },
    ],
    interactionComplexity: 'MEDIUM',
    interactionStates: [
      {
        state: 'awaiting-code',
        trigger: 'Prompt shown',
        visualCue: 'Clear target destination hint + paste-ready input',
      },
      { state: 'expired', trigger: 'Code expired', visualCue: 'Actionable Resend prompt' },
    ],
    compositionRelations: [
      { targetId: 'CMP-FORM-SUBMISSION-STATE', relation: 'contains', required: true },
    ],
    accessibility: authA11y(['Single OTP field supports SMS/email autofill & paste']),
    responsiveBehavior: 'Centered narrow card.',
    tokenDependencies: TOKEN_PRESETS.form,
    evidenceRefs: ['EVID-SYS-004'],
    antiPatternRefs: ['ANTI-A11Y-003'],
    nonFrontendResponsibilities: authBoundaryNote,
  }),
  defineDescriptor({
    id: 'CMP-AUTH-MFA',
    name: 'Multi-Factor Authentication Prompt',
    description:
      'Second-factor challenge UI supporting authenticator TOTP, passkey/security key prompt, and backup recovery-code fallback.',
    primaryCategory: 'authentication',
    secondaryCategories: ['forms'],
    family: 'auth-flows',
    granularity: 'workflow',
    semanticPurpose:
      'Collects secondary verification cleanly without locking out assistive technology users.',
    problemAddressed:
      'Supports alternative verification factors when a primary device is unavailable.',
    searchTerms: ['mfa', '2fa', 'two-factor', 'totp', 'passkey', 'authenticator'],
    aliases: ['two-factor-auth', '2fa-prompt'],
    capabilities: ['factor-switching', 'recovery-code-fallback', 'one-time-code-autofill'],
    suitableContexts: ['Enterprise SaaS', 'Financial/healthcare portals', 'Admin consoles'],
    discouragedContexts: ['Unauthenticated public marketing'],
    misuseWarnings: ['Never block copy/paste of recovery/TOTP codes (WCAG 2.2 SC 3.3.8).'],
    contentSlots: [
      {
        name: 'challenge',
        description: 'Code/passkey trigger for active factor.',
        required: true,
        acceptedContent: 'Input or WebAuthn button',
      },
      {
        name: 'alternateFactor',
        description: 'Link switching to backup/recovery method.',
        required: true,
        acceptedContent: 'Action link',
      },
    ],
    variants: [
      { id: 'totp', label: 'Authenticator Code', purpose: 'Paste-ready one-time code field.' },
      { id: 'recovery-code', label: 'Recovery Code', purpose: 'Fallback single-use backup code.' },
    ],
    interactionComplexity: 'HIGH',
    interactionStates: [
      {
        state: 'verifying',
        trigger: 'Challenge submitted',
        visualCue: 'Busy indicator avoiding duplicate verification',
      },
    ],
    compositionRelations: [
      { targetId: 'CMP-AUTH-VERIFICATION', relation: 'uses-primitive', required: false },
    ],
    accessibility: authA11y([
      'Supports alternative factor without memorization puzzles (SC 3.3.8)',
    ]),
    responsiveBehavior: 'Narrow vertical layout with prominent alternate-method link.',
    tokenDependencies: TOKEN_PRESETS.form,
    evidenceRefs: ['EVID-SYS-004'],
    antiPatternRefs: ['ANTI-A11Y-003'],
    nonFrontendResponsibilities: authBoundaryNote,
  }),
  defineDescriptor({
    id: 'CMP-AUTH-ACCOUNT-SELECTION',
    name: 'Account / Workspace Selector',
    description:
      'Clean chooser presenting authenticated identities or tenant workspaces alongside "Use another account" and sign-out options.',
    primaryCategory: 'authentication',
    secondaryCategories: ['navigation'],
    family: 'auth-flows',
    granularity: 'pattern',
    semanticPurpose:
      'Lets multi-org or multi-account users enter the intended context unambiguously.',
    problemAddressed:
      'Prevents accidental actions inside the wrong organization or personal account.',
    searchTerms: ['account switcher', 'workspace picker', 'tenant selector', 'choose account'],
    aliases: ['account-picker', 'org-switcher'],
    capabilities: ['clear-identity-cue', 'current-marker', 'add-account-escape'],
    suitableContexts: ['Multi-tenant SaaS', 'Shared devices', 'SSO portals'],
    discouragedContexts: ['Single-user isolated utilities'],
    misuseWarnings: ['Always display clear organization/email identifier — never avatar alone.'],
    contentSlots: [
      {
        name: 'accounts',
        description: 'Supplied list of accounts/tenants with display name + identifier.',
        required: true,
        acceptedContent: 'Button/link list',
      },
      {
        name: 'otherAction',
        description: 'Use another account / sign out.',
        required: true,
        acceptedContent: 'Action links',
      },
    ],
    variants: [
      { id: 'list', label: 'Identity List', purpose: 'Vertical touch-friendly button list.' },
    ],
    interactionComplexity: 'LOW',
    interactionStates: [
      {
        state: 'selected',
        trigger: 'Current workspace',
        visualCue: 'Explicit Current text badge + check',
      },
    ],
    compositionRelations: [
      { targetId: 'CMP-DATA-AVATAR', relation: 'optional-child', required: false },
    ],
    accessibility: authA11y(),
    responsiveBehavior: 'Full-width touch-sized rows on narrow screens.',
    tokenDependencies: TOKEN_PRESETS.interactive,
    evidenceRefs: ['EVID-A11Y-003', 'EVID-A11Y-001'],
    antiPatternRefs: ['ANTI-A11Y-001'],
    nonFrontendResponsibilities: authBoundaryNote,
  }),
  defineDescriptor({
    id: 'CMP-AUTH-SESSION-EXPIRY',
    name: 'Session Expiry Notice',
    description:
      'Calm modal/banner warning communicating session expiration, preserving unsaved draft notice when applicable, and offering re-authentication.',
    primaryCategory: 'authentication',
    secondaryCategories: ['modals', 'overlays'],
    family: 'auth-flows',
    granularity: 'pattern',
    semanticPurpose:
      'Protects users from silently losing form edits when an authenticated session expires.',
    problemAddressed: 'Explains why an action paused and offers clear recovery back to work.',
    searchTerms: ['session expired', 'timeout modal', 'reauthenticate', 'idle warning'],
    aliases: ['timeout-dialog', 'session-timeout'],
    capabilities: ['clear-reason', 'extend-or-signin-action', 'draft-preservation-notice'],
    suitableContexts: ['Healthcare portals', 'Banking/fintech', 'Long-running admin editors'],
    discouragedContexts: ['Public unauthenticated pages'],
    misuseWarnings: [
      'Warn before timeout when feasible (WCAG 2.2 SC 2.2.1 Timing Adjustable) with Extend Session action.',
    ],
    contentSlots: [
      {
        name: 'message',
        description: 'Factual explanation of expiry and draft status.',
        required: true,
        acceptedContent: 'Plain text',
      },
      {
        name: 'actions',
        description: 'Extend session / Sign in again.',
        required: true,
        acceptedContent: 'Buttons',
      },
    ],
    variants: [
      {
        id: 'warning-dialog',
        label: 'Pre-Expiry Warning',
        purpose: 'Offers Extend Session before logout.',
      },
    ],
    interactionComplexity: 'MEDIUM',
    interactionStates: [
      {
        state: 'expiring-soon',
        trigger: 'Timer threshold',
        visualCue: 'Dialog offering Extend / Sign out',
      },
      {
        state: 'expired',
        trigger: 'Session ended',
        visualCue: 'Re-auth prompt preserving context explanation',
      },
    ],
    compositionRelations: [
      { targetId: 'CMP-MODL-ALERT-DIALOG', relation: 'uses-primitive', required: true },
    ],
    accessibility: authA11y(['WCAG 2.2 SC 2.2.1 timing warning & extension']),
    responsiveBehavior: 'Centered alert dialog with clear stacked buttons on mobile.',
    tokenDependencies: TOKEN_PRESETS.modal,
    evidenceRefs: ['EVID-DOM-003', 'EVID-SYS-004'],
    antiPatternRefs: ['ANTI-INT-004'],
    nonFrontendResponsibilities: authBoundaryNote,
  }),
];
