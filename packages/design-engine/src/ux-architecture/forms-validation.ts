import type {
  UxFormArchitecture,
  UxFormField,
  UxFormFieldState,
  UxIaIssue,
  UxValidationRule,
} from '@uiforge/contracts';
import { PHASE05_EVIDENCE } from '../design-context/shared.js';
import type { NormalizedUxContext } from './types.js';

const ALL_FIELD_STATES: ReadonlyArray<UxFormFieldState> = [
  'PRISTINE',
  'EDITING',
  'VALIDATING',
  'VALID',
  'INVALID',
  'WARNING',
  'DISABLED',
  'READ_ONLY',
  'SUBMITTING',
  'SUBMITTED',
  'SUBMISSION_FAILED',
];

function buildValidationRule(args: {
  ruleId: string;
  formId: string;
  fieldId?: string;
  relatedFieldIds?: string[];
  kind: UxValidationRule['kind'];
  timing: UxValidationRule['timing'];
  messageTemplate: string;
  staleResponseGuard?: boolean;
}): UxValidationRule {
  return {
    ruleId: args.ruleId,
    formId: args.formId,
    ...(args.fieldId ? { fieldId: args.fieldId } : {}),
    relatedFieldIds: args.relatedFieldIds ?? (args.fieldId ? [args.fieldId] : []),
    kind: args.kind,
    timing: args.timing,
    messageTemplate: args.messageTemplate,
    accessibleAssociation: 'aria-describedby+aria-invalid',
    staleResponseGuard: args.staleResponseGuard ?? args.kind === 'ASYNC',
    redactsSensitiveBackendDetails: true,
    clientOnlyCannotEnforceTrust: true,
  };
}

function buildDefaultFieldsForPattern(
  pattern: UxFormArchitecture['pattern'],
  ctx: NormalizedUxContext,
): UxFormField[] {
  const mk = (
    idx: number,
    f: Pick<UxFormField, 'fieldId' | 'label' | 'purpose' | 'inputType' | 'required'> &
      Partial<UxFormField>,
  ): UxFormField => ({
    fieldId: f.fieldId,
    purpose: f.purpose,
    label: f.label,
    labelPlacement: 'ABOVE_INPUT',
    required: f.required,
    hiddenWhenInactive: f.hiddenWhenInactive ?? false,
    inputType: f.inputType,
    ...(f.inputMode ? { inputMode: f.inputMode } : {}),
    ...(f.autocomplete ? { autocomplete: f.autocomplete } : {}),
    ...(f.helpText ? { helpText: f.helpText } : {}),
    nativeControlPreferred: true,
    groupId: f.groupId ?? 'grp-primary',
    order: idx,
    privacySensitive: f.privacySensitive ?? false,
    ...(f.localeNeutralRule ? { localeNeutralRule: f.localeNeutralRule } : {}),
    ...(f.conditionalDependsOn ? { conditionalDependsOn: f.conditionalDependsOn } : {}),
    statesSupported: [...ALL_FIELD_STATES],
    justification:
      f.justification ?? `Supports ${pattern.toLowerCase().replace(/_/g, ' ')} requirement.`,
    factStatus: f.factStatus ?? 'PROPOSED',
  });

  if (pattern === 'AUTHENTICATION') {
    return [
      mk(1, {
        fieldId: 'email',
        label: 'Email address',
        purpose: 'Account identifier',
        inputType: 'email',
        inputMode: 'email',
        autocomplete: 'username',
        required: true,
        privacySensitive: true,
        localeNeutralRule: 'Allow Unicode/international domains; avoid overly strict ASCII regex.',
      }),
      mk(2, {
        fieldId: 'password',
        label: 'Password',
        purpose: 'Account secret credential',
        inputType: 'password',
        autocomplete: 'current-password',
        required: true,
        privacySensitive: true,
        helpText: 'Do not block paste or password managers.',
      }),
    ];
  }
  if (pattern === 'CHECKOUT') {
    return [
      mk(1, {
        fieldId: 'fullName',
        label: 'Full name',
        purpose: 'Delivery recipient',
        inputType: 'text',
        autocomplete: 'name',
        required: true,
        privacySensitive: true,
        localeNeutralRule: 'Accept single-word names, hyphens, diacritics, and non-Latin scripts.',
      }),
      mk(2, {
        fieldId: 'addressLine',
        label: 'Street address',
        purpose: 'Shipping destination',
        inputType: 'text',
        autocomplete: 'street-address',
        required: true,
        groupId: 'grp-delivery',
        privacySensitive: true,
        localeNeutralRule: 'Support flexible international address lines and postal formats.',
      }),
      mk(3, {
        fieldId: 'postalCode',
        label: 'Postal / ZIP code',
        purpose: 'Carrier routing',
        inputType: 'text',
        autocomplete: 'postal-code',
        required: false,
        groupId: 'grp-delivery',
        localeNeutralRule: 'Do not enforce 5-digit US-only postal validation.',
      }),
      mk(4, {
        fieldId: 'paymentRef',
        label: 'Payment method (hosted provider token)',
        purpose: 'Secure payment authorization',
        inputType: 'text',
        required: true,
        groupId: 'grp-payment',
        privacySensitive: true,
        helpText: 'Never log raw card PAN/CVV in UI state or error summaries.',
      }),
    ];
  }
  if (pattern === 'TRANSFER_PAYMENT') {
    return [
      mk(1, {
        fieldId: 'beneficiaryRef',
        label: 'Recipient / beneficiary reference',
        purpose: 'Identify payment or transfer destination (exact schema UNVERIFIED)',
        inputType: 'text',
        required: true,
        privacySensitive: true,
        factStatus: 'PROPOSED',
        helpText:
          'Confirm required banking/account identifiers and country-specific formats against backend contract.',
      }),
      mk(2, {
        fieldId: 'transferAmount',
        label: 'Transfer amount',
        purpose: 'Payment instruction value',
        inputType: 'number',
        inputMode: 'decimal',
        required: true,
        localeNeutralRule:
          'Respect locale decimal separators and pair with explicit ISO currency; do NOT invent transaction limits.',
      }),
      mk(3, {
        fieldId: 'currencyCode',
        label: 'Currency',
        purpose: 'Unambiguous denomination for payment instruction',
        inputType: 'select',
        required: true,
        factStatus: 'PROPOSED',
      }),
      mk(4, {
        fieldId: 'paymentNote',
        label: 'Reference / memo',
        purpose: 'Optional reconciliation reference',
        inputType: 'text',
        required: false,
        helpText: 'Do not collect unnecessary personal or unrelated checkout/shipping fields.',
      }),
    ];
  }
  if (pattern === 'APPROVAL_WORKFLOW') {
    return [
      mk(1, {
        fieldId: 'recordReference',
        label: 'Item or request reference',
        purpose: 'Identify item under review',
        inputType: 'text',
        required: true,
        factStatus: 'PROPOSED',
      }),
      mk(2, {
        fieldId: 'decision',
        label: 'Approval decision',
        purpose: 'Capture explicit approve / reject / request-changes action',
        inputType: 'radio',
        required: true,
        helpText: 'Do not preselect destructive or commitment options.',
      }),
      mk(3, {
        fieldId: 'decisionRationale',
        label: 'Decision note',
        purpose: 'Audit-friendly rationale (confirm whether policy mandates comment on rejection)',
        inputType: 'textarea',
        required: false,
        factStatus: 'UNVERIFIED',
      }),
    ];
  }
  if (pattern === 'OPERATIONAL_DATA_ENTRY' || pattern === 'TRANSACTIONAL_GENERIC') {
    return [
      mk(1, {
        fieldId: 'recordTitle',
        label: 'Record identifier or summary',
        purpose: 'Core operational entry (refine fields once domain schema is confirmed)',
        inputType: 'text',
        required: true,
        factStatus: 'PROPOSED',
      }),
      mk(2, {
        fieldId: 'details',
        label: 'Details',
        purpose: 'Supporting workflow input',
        inputType: 'textarea',
        required: false,
        factStatus: 'UNVERIFIED',
      }),
    ];
  }
  if (pattern === 'ACCOUNT_MANAGEMENT') {
    return [
      mk(1, {
        fieldId: 'displayName',
        label: 'Display name',
        purpose: 'Account identity',
        inputType: 'text',
        autocomplete: 'name',
        required: true,
        localeNeutralRule: 'Accept mononyms, diacritics, and non-Latin scripts.',
      }),
      mk(2, {
        fieldId: 'contactEmail',
        label: 'Account email address',
        purpose: 'Account notifications and recovery',
        inputType: 'email',
        inputMode: 'email',
        autocomplete: 'email',
        required: true,
        privacySensitive: true,
      }),
    ];
  }
  if (pattern === 'HEALTHCARE_INTAKE') {
    return [
      mk(1, {
        fieldId: 'patientName',
        label: 'Patient full name',
        purpose: 'Clinical identity verification',
        inputType: 'text',
        autocomplete: 'name',
        required: true,
        privacySensitive: true,
        localeNeutralRule: 'Accept mononyms, accented characters, and international scripts.',
      }),
      mk(2, {
        fieldId: 'contactPhone',
        label: 'Preferred contact number',
        purpose: 'Appointment updates',
        inputType: 'tel',
        inputMode: 'tel',
        autocomplete: 'tel',
        required: true,
        privacySensitive: true,
        localeNeutralRule: 'Accept E.164 international prefixes and optional extensions.',
      }),
      mk(3, {
        fieldId: 'visitReason',
        label: 'Reason for visit',
        purpose: 'Scheduling triage context',
        inputType: 'textarea',
        required: true,
        privacySensitive: true,
        helpText:
          'Only provide clinically necessary details; urgent emergencies require immediate phone care.',
      }),
    ];
  }
  if (pattern === 'DESTRUCTIVE_CONFIRMATION') {
    return [
      mk(1, {
        fieldId: 'confirmObjectName',
        label: 'Type the resource name to confirm permanent deletion',
        purpose: 'Prevent accidental irreversible action',
        inputType: 'text',
        required: true,
        justification: 'High-risk irreversible operation safeguard.',
      }),
    ];
  }
  if (pattern === 'MULTI_STEP_APPLICATION') {
    return [
      mk(1, {
        fieldId: 'applicantName',
        label: 'Full name',
        purpose: 'Applicant identity',
        inputType: 'text',
        autocomplete: 'name',
        required: true,
        groupId: 'step-identity',
        privacySensitive: true,
        localeNeutralRule: 'Support non-ASCII names, spaces, apostrophes, and single names.',
      }),
      mk(2, {
        fieldId: 'applicantEmail',
        label: 'Email address',
        purpose: 'Application status communication',
        inputType: 'email',
        inputMode: 'email',
        autocomplete: 'email',
        required: true,
        groupId: 'step-identity',
        privacySensitive: true,
      }),
      mk(3, {
        fieldId: 'requestedAmount',
        label: 'Requested amount or scope',
        purpose: 'Application details',
        inputType: 'number',
        inputMode: 'decimal',
        required: false,
        groupId: 'step-details',
        localeNeutralRule: 'Respect locale decimal separators and explicit currency codes.',
      }),
      mk(4, {
        fieldId: 'confirmAccuracy',
        label: 'I confirm the reviewed details are accurate',
        purpose: 'Explicit review acknowledgement before commitment',
        inputType: 'checkbox',
        required: true,
        groupId: 'step-review',
      }),
    ];
  }
  if (pattern === 'SETTINGS' || pattern === 'ADMIN_FORM') {
    return [
      mk(1, {
        fieldId: 'displayName',
        label: 'Name',
        purpose: 'Identify resource or policy',
        inputType: 'text',
        required: true,
      }),
      ...(ctx.hasPermissionConstraints
        ? [
            mk(2, {
              fieldId: 'roleAssignment',
              label: 'Assigned role',
              purpose: 'Server-enforced access control tier',
              inputType: 'select',
              required: true,
              helpText: 'Actual access is verified server-side regardless of UI selection.',
            }),
          ]
        : []),
    ];
  }
  return [
    mk(1, {
      fieldId: 'primaryField',
      label: 'Primary input',
      purpose: 'Capture confirmed user task input (refine once schema confirmed)',
      inputType: 'text',
      required: true,
      factStatus: ctx.hasMinimalContext ? 'UNVERIFIED' : 'PROPOSED',
    }),
  ];
}

function validateFormIssues(
  formId: string,
  fields: ReadonlyArray<UxFormField>,
  rules: ReadonlyArray<UxValidationRule>,
  rawOverrideFields?: ReadonlyArray<{
    fieldId: string;
    hasLabel?: boolean;
    placeholderOnly?: boolean;
    required: boolean;
    hiddenWhenInactive?: boolean;
    disabledWhenRequired?: boolean;
    conditionalDependsOn?: string;
  }>,
): UxIaIssue[] {
  const issues: UxIaIssue[] = [];
  const fieldById = new Map(fields.map((f) => [f.fieldId, f]));
  for (const f of fields) {
    const raw = rawOverrideFields?.find((x) => x.fieldId === f.fieldId);
    if (raw?.placeholderOnly || raw?.hasLabel === false) {
      issues.push({
        code: 'FRM-MISSING-VISIBLE-LABEL',
        severity: 'ERROR',
        message: `Field '${f.fieldId}' in form '${formId}' relies on placeholder or lacks a permanent visible <label>.`,
        affectedIds: [f.fieldId],
        remediation:
          'Provide an explicit visible <label> permanently positioned above the control (WCAG SC 3.3.2).',
      });
    }
    if (f.required && f.hiddenWhenInactive) {
      issues.push({
        code: 'FRM-HIDDEN-REQUIRED-FIELD',
        severity: 'ERROR',
        message: `Field '${f.fieldId}' is marked required while potentially hidden, which can block submission invisibly.`,
        affectedIds: [f.fieldId],
        remediation:
          'Require conditional fields ONLY when their controlling branch is active and visible.',
      });
    }
    if (f.required && raw?.disabledWhenRequired) {
      issues.push({
        code: 'FRM-REQUIRED-DISABLED',
        severity: 'ERROR',
        message: `Field '${f.fieldId}' is both required and disabled, preventing user completion.`,
        affectedIds: [f.fieldId],
        remediation:
          'Use readOnly (with prefilled verified value) or make the control editable/non-required.',
      });
    }
    if (f.conditionalDependsOn && !fieldById.has(f.conditionalDependsOn)) {
      issues.push({
        code: 'FRM-MISSING-CONDITIONAL-TARGET',
        severity: 'WARNING',
        message: `Field '${f.fieldId}' depends on missing controlling field '${f.conditionalDependsOn}'.`,
        affectedIds: [f.fieldId, f.conditionalDependsOn],
        remediation: 'Reference a valid controlling field in the same form.',
      });
    }
    if (f.inputType === 'email' && rules.every((r) => r.fieldId !== f.fieldId)) {
      issues.push({
        code: 'FRM-MISSING-VALIDATION-RULE',
        severity: 'WARNING',
        message: `Email field '${f.fieldId}' lacks an explicit validation rule.`,
        affectedIds: [f.fieldId],
        remediation: 'Attach format + server-side validation rules with clear error guidance.',
      });
    }
  }
  // Detect circular/mutually-dependent conditional visibility rules (bounded walk).
  const reportedCycles = new Set<string>();
  for (const f of fields) {
    if (!f.conditionalDependsOn) continue;
    const seen = new Set<string>([f.fieldId]);
    let cur: string | undefined = f.conditionalDependsOn;
    let steps = 0;
    while (cur && steps <= fields.length + 1) {
      if (seen.has(cur)) {
        const key = [...seen].sort().join(',');
        if (!reportedCycles.has(key)) {
          reportedCycles.add(key);
          issues.push({
            code: 'FRM-CIRCULAR-CONDITIONAL-DEPENDENCY',
            severity: 'ERROR',
            message: `Circular conditional dependency detected in form '${formId}': ${[...seen, cur].join(' -> ')}.`,
            affectedIds: [...seen],
            remediation:
              'Break circular visibility rules so controlling fields precede dependent fields in a DAG.',
          });
        }
        break;
      }
      seen.add(cur);
      cur = fieldById.get(cur)?.conditionalDependsOn;
      steps++;
    }
  }
  const hasServerRule = rules.some((r) => r.kind === 'SERVER_SIDE');
  if (!hasServerRule) {
    issues.push({
      code: 'FRM-CLIENT-ONLY-VALIDATION',
      severity: 'WARNING',
      message: `Form '${formId}' lacks an explicit SERVER_SIDE validation rule; client checks never enforce trust.`,
      affectedIds: [formId],
      remediation:
        'Pair client validation with authoritative server-side validation and safe error mapping.',
    });
  }
  return issues;
}

export function buildFormsAndValidation(ctx: NormalizedUxContext): UxFormArchitecture[] {
  const defaultPageId =
    ctx.spec.requiredPages.confirmed[0]?.id ?? ctx.spec.requiredPages.proposed[0]?.id;

  if (ctx.explicitFlags.overrideForms && ctx.explicitFlags.overrideForms.length > 0) {
    return ctx.explicitFlags.overrideForms.map((ov) => {
      const fields: UxFormField[] = ov.fields.map((f, idx) => ({
        fieldId: f.fieldId,
        purpose: f.purpose,
        label: f.label,
        labelPlacement: 'ABOVE_INPUT',
        required: f.required,
        hiddenWhenInactive: f.hiddenWhenInactive ?? false,
        inputType: f.inputType,
        nativeControlPreferred: true,
        groupId: 'grp-default',
        order: idx + 1,
        privacySensitive: f.privacySensitive ?? false,
        ...(f.conditionalDependsOn ? { conditionalDependsOn: f.conditionalDependsOn } : {}),
        statesSupported: [...ALL_FIELD_STATES],
        justification: f.justification ?? `Supports ${ov.title}.`,
        factStatus: f.factStatus ?? 'CONFIRMED',
      }));
      const rules: UxValidationRule[] = [];
      for (const f of fields) {
        if (f.required) {
          rules.push(
            buildValidationRule({
              ruleId: `VAL-${ov.formId}-${f.fieldId}-REQ`,
              formId: ov.formId,
              fieldId: f.fieldId,
              kind: 'REQUIRED',
              timing: 'ON_BLUR',
              messageTemplate: `Enter ${f.label.toLowerCase()} to continue.`,
            }),
          );
        }
        if (f.inputType === 'email') {
          rules.push(
            buildValidationRule({
              ruleId: `VAL-${ov.formId}-${f.fieldId}-FMT`,
              formId: ov.formId,
              fieldId: f.fieldId,
              kind: 'FORMAT',
              timing: 'ON_BLUR',
              messageTemplate: 'Enter a valid email address (for example, name@example.com).',
            }),
          );
        }
        if (f.conditionalDependsOn) {
          rules.push(
            buildValidationRule({
              ruleId: `VAL-${ov.formId}-${f.fieldId}-COND`,
              formId: ov.formId,
              fieldId: f.fieldId,
              relatedFieldIds: [f.fieldId, f.conditionalDependsOn],
              kind: 'CONDITIONAL',
              timing: 'ON_INPUT_CORRECTION',
              messageTemplate: `Complete ${f.label.toLowerCase()} when '${f.conditionalDependsOn}' is selected.`,
            }),
          );
        }
      }
      if (ov.hasServerSideValidation !== false) {
        rules.push(
          buildValidationRule({
            ruleId: `VAL-${ov.formId}-SERVER`,
            formId: ov.formId,
            kind: 'SERVER_SIDE',
            timing: 'SERVER_RESPONSE',
            messageTemplate: 'Changes could not be saved. Review highlighted fields and try again.',
          }),
        );
      }
      const issues = validateFormIssues(ov.formId, fields, rules, ov.fields);
      return {
        formId: ov.formId,
        title: ov.title,
        pattern: ov.pattern,
        ...(ov.pageId ? { pageId: ov.pageId } : {}),
        isMultiStep: ov.isMultiStep ?? fields.length > 6,
        stepCount: ov.stepCount ?? (fields.length > 6 ? Math.ceil(fields.length / 4) : 1),
        supportsDraftPreservation: Boolean(
          ctx.backendCapabilities.supportsDraftPersistence || ov.isMultiStep,
        ),
        supportsCancelWithoutLoss: true,
        usesErrorSummary: fields.length >= 4 || ov.isMultiStep === true,
        singleColumnFlow: true,
        preservesInputOnFailure: true,
        preventsHiddenRequiredSubmission: !fields.some((f) => f.required && f.hiddenWhenInactive),
        preventsDuplicateSubmit: true,
        serverValidationRequiredNote:
          'Frontend validation improves responsiveness only; trusted server-side validation MUST enforce every constraint.',
        fields,
        validationRules: rules,
        issues,
        evidence: [
          {
            id: PHASE05_EVIDENCE.ERROR_MESSAGES,
            guidanceClass: 'EVIDENCE_BASED_USABILITY',
            rationale:
              'Associates clear, plain-language errors via aria-describedby+aria-invalid with an accessible form error summary for longer forms.',
          },
          {
            id: PHASE05_EVIDENCE.COGNITIVE_CHUNKING,
            guidanceClass: 'EVIDENCE_BASED_USABILITY',
            rationale:
              'Chunks multi-field forms into logical groups/steps to reduce cognitive overload.',
          },
        ],
      };
    });
  }

  if (!ctx.hasFormsNeed && !ctx.hasDestructiveActions) {
    return [];
  }

  const forms: UxFormArchitecture[] = [];
  const pushForm = (
    formId: string,
    title: string,
    pattern: UxFormArchitecture['pattern'],
    multiStep = false,
  ) => {
    const fields = buildDefaultFieldsForPattern(pattern, ctx);
    const rules: UxValidationRule[] = [];
    for (const f of fields) {
      if (f.required) {
        rules.push(
          buildValidationRule({
            ruleId: `VAL-${formId}-${f.fieldId}-REQ`,
            formId,
            fieldId: f.fieldId,
            kind: 'REQUIRED',
            timing: 'ON_BLUR',
            messageTemplate: `Provide ${f.label.toLowerCase()} before continuing.`,
          }),
        );
      }
      if (f.inputType === 'email') {
        rules.push(
          buildValidationRule({
            ruleId: `VAL-${formId}-${f.fieldId}-FMT`,
            formId,
            fieldId: f.fieldId,
            kind: 'FORMAT',
            timing: 'ON_BLUR',
            messageTemplate: 'Enter an email address containing @ and a domain.',
          }),
        );
      }
      if (f.inputType === 'number') {
        rules.push(
          buildValidationRule({
            ruleId: `VAL-${formId}-${f.fieldId}-NUM`,
            formId,
            fieldId: f.fieldId,
            kind: 'NUMERIC_BOUND',
            timing: 'ON_INPUT_CORRECTION',
            messageTemplate: 'Enter a valid numeric amount within allowed bounds.',
          }),
        );
      }
      if (ctx.backendCapabilities.supportsAsyncValidation && f.fieldId === 'email') {
        rules.push(
          buildValidationRule({
            ruleId: `VAL-${formId}-${f.fieldId}-ASYNC`,
            formId,
            fieldId: f.fieldId,
            kind: 'ASYNC',
            timing: 'ASYNC_DEBOUNCED',
            messageTemplate: 'Checking availability… discard stale responses if input changes.',
            staleResponseGuard: true,
          }),
        );
      }
    }
    rules.push(
      buildValidationRule({
        ruleId: `VAL-${formId}-SERVER`,
        formId,
        kind: 'SERVER_SIDE',
        timing: 'SERVER_RESPONSE',
        messageTemplate:
          'Submission could not be completed. Your input was preserved — review errors and retry safely.',
      }),
    );

    const stepCount = multiStep ? Math.max(2, new Set(fields.map((f) => f.groupId)).size) : 1;
    forms.push({
      formId,
      title,
      pattern,
      ...(defaultPageId ? { pageId: defaultPageId } : {}),
      isMultiStep: multiStep,
      stepCount,
      supportsDraftPreservation:
        multiStep ||
        ctx.connectivityProfile !== 'RELIABLE' ||
        Boolean(ctx.backendCapabilities.supportsDraftPersistence),
      supportsCancelWithoutLoss: true,
      usesErrorSummary: fields.length >= 3 || multiStep,
      singleColumnFlow: true,
      preservesInputOnFailure: true,
      preventsHiddenRequiredSubmission: true,
      preventsDuplicateSubmit: true,
      serverValidationRequiredNote:
        'Client validation accelerates feedback only; authoritative server-side validation MUST reject invalid, tampered, or unauthorized payloads.',
      fields,
      validationRules: rules,
      issues: validateFormIssues(formId, fields, rules),
      evidence: [
        {
          id: PHASE05_EVIDENCE.ERROR_MESSAGES,
          guidanceClass: 'EVIDENCE_BASED_USABILITY',
          rationale:
            'Validates on blur/correction/submit (never aggressive pre-entry errors) with plain-language remediation and accessible error summary.',
        },
        {
          id: PHASE05_EVIDENCE.COGNITIVE_CHUNKING,
          guidanceClass: 'EVIDENCE_BASED_USABILITY',
          rationale:
            'Uses single-column flow with grouped/multi-step chunking for readability and fewer input errors.',
        },
      ],
    });
  };

  const text = ctx.corpusLower;
  const isMerchantEcommerce =
    ctx.spec.productContext.websiteType === 'ecommerce-store' ||
    ctx.spec.productContext.websiteType === 'marketplace' ||
    ctx.spec.productContext.primaryCategory === 'ecommerce' ||
    /\b(?:cart|shopping\s+cart|shipping\s+address|shipping|merchant\s+checkout|ecommerce\s+checkout|online\s+store)\b/.test(
      text,
    );
  const isTransferOrInvoicePayment =
    /\b(?:wire\s+transfer|wire\s+payment|bank\s+transfer|treasury\s+transfer|ach|sepa|swift|payout|payment\s+instruction|invoice\s+payment|pay\s+invoice)\b/.test(
      text,
    );
  const isApprovalWorkflow =
    /\b(?:expense\s+approval|treasury\s+approval|invoice\s+approval|purchase\s+order\s+approval|approval\s+workflow|approve\s+(?:wire|transfer|expense|invoice|request|payment))\b/.test(
      text,
    );

  if (ctx.posture === 'AUTHENTICATION_SECURITY') {
    pushForm('FRM-AUTH', 'Sign in / Account Access', 'AUTHENTICATION', false);
  } else if (isTransferOrInvoicePayment) {
    pushForm(
      'FRM-TRANSFER-PAYMENT',
      'Transfer / Payment Instruction',
      'TRANSFER_PAYMENT',
      ctx.hasMultiStepFlow || ctx.riskProfile === 'CRITICAL',
    );
  } else if (isApprovalWorkflow && !isMerchantEcommerce) {
    pushForm('FRM-APPROVAL', 'Approval & Review Workflow', 'APPROVAL_WORKFLOW', false);
  } else if (isMerchantEcommerce && /\b(?:checkout|payment|order|cart|buy|purchase)\b/.test(text)) {
    pushForm('FRM-CHECKOUT', 'Merchant Checkout & Delivery', 'CHECKOUT', true);
  } else if (/\b(?:intake|patient|appointment|schedul|booking|clinical)\b/.test(text)) {
    pushForm(
      'FRM-INTAKE',
      'Appointment / Intake Submission',
      'HEALTHCARE_INTAKE',
      ctx.hasMultiStepFlow,
    );
  } else if (ctx.hasMultiStepFlow) {
    pushForm('FRM-APPLICATION', 'Multi-Step Submission', 'MULTI_STEP_APPLICATION', true);
  } else if (ctx.posture === 'ADMIN_GOVERNANCE') {
    pushForm('FRM-ADMIN', 'Resource & Role Management', 'ADMIN_FORM', false);
  } else if (
    /\b(?:account\s+settings|manage\s+account|profile\s+settings|user\s+profile)\b/.test(text)
  ) {
    pushForm('FRM-ACCOUNT', 'Account Management', 'ACCOUNT_MANAGEMENT', false);
  } else if (ctx.posture === 'OPERATIONAL_CONSOLE') {
    pushForm('FRM-OPS-ENTRY', 'Operational Data Entry', 'OPERATIONAL_DATA_ENTRY', false);
  } else if (ctx.posture === 'TRANSACTIONAL_WORKFLOW') {
    pushForm('FRM-TX', 'Transactional Submission', 'TRANSACTIONAL_GENERIC', false);
  } else if (ctx.hasFormsNeed) {
    pushForm('FRM-SETTINGS', 'Settings & Task Input', 'SETTINGS', false);
  }

  if (
    ctx.hasDestructiveActions &&
    ctx.riskProfile === 'CRITICAL' &&
    ctx.explicitFlags.requiresDestructiveActions === true
  ) {
    pushForm(
      'FRM-DESTRUCTIVE-CONFIRM',
      'Irreversible Action Confirmation',
      'DESTRUCTIVE_CONFIRMATION',
      false,
    );
  }

  return forms;
}
