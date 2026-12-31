import type {
  ComponentA11yCapabilityTag,
  ComponentCompatibilityConstraint,
  ComponentComplexityAssessment,
  ComponentInteractionComplexity,
  ComponentPropSpec,
  ComponentResponsiveReflow,
  ComponentServerClientSuitability,
  ComponentUsageExample,
  ComponentVariantDimensions,
  ComponentVisualStyleTag,
} from '@uiforge/contracts';

export interface ComponentMetadataOverride {
  machineName?: string;
  functionalSynonyms?: string[];
  deprecatedNames?: string[];
  functionalClassifications?: string[];
  visualCharacteristics?: ComponentVisualStyleTag[];
  serverClientSuitability?: ComponentServerClientSuitability;
  motionRole?: 'NONE' | 'OPTIONAL_SUBTLE' | 'STATE_TRANSITION' | 'OVERLAY_DIALOG';
  themeCompatibility?:
    'DUAL_THEME_CAPABLE' | 'LIGHT_PREFERRED' | 'DARK_PREFERRED' | 'THEME_AGNOSTIC';
  props: ComponentPropSpec[];
  variantDimensions: Partial<ComponentVariantDimensions>;
  responsive?: {
    reflowStrategy?: ComponentResponsiveReflow;
    narrowContainerAdaptation?: string;
    mobileBehavior?: string;
    overflowStrategy?: string;
    touchFriendly?: boolean;
    pointerAssumptions?: 'ANY' | 'FINE_OPTIONAL' | 'TOUCH_FIRST' | 'POINTER_WITH_KEYBOARD_ALT';
    containerQuerySuitable?: boolean;
    longContentHandling?: string;
    rtlSupport?: 'DESIGNED_LOGICAL_PROPERTIES' | 'REQUIRES_ADAPTER' | 'NOT_APPLICABLE';
    textScalingNotes?: string;
    orientationNotes?: string;
    largeScreenSuitable?: boolean;
  };
  a11yCapabilities?: ComponentA11yCapabilityTag[];
  complexityDims: ComponentComplexityAssessment['dimensions'];
  complexityRationale: string;
  usageExample: ComponentUsageExample;
  compatibilityConstraints?: ComponentCompatibilityConstraint[];
}

export function p(
  name: string,
  type: string,
  required: boolean,
  description: string,
  opts: {
    allowedValues?: string[];
    defaultValue?: string;
    eventSemantics?: string;
    controlMode?: ComponentPropSpec['controlMode'];
    constraints?: string[];
    a11y?: string;
  } = {},
): ComponentPropSpec {
  const isCallbackProp = /^on[A-Z]/.test(name) && type.includes('=>');
  return {
    name,
    type,
    required,
    description,
    ...(opts.allowedValues ? { allowedValues: opts.allowedValues } : {}),
    ...(opts.defaultValue !== undefined ? { defaultValue: opts.defaultValue } : {}),
    ...(opts.eventSemantics ? { eventSemantics: opts.eventSemantics } : {}),
    controlMode: opts.controlMode ?? (isCallbackProp ? 'CONTROLLED' : 'STATIC'),
    validationConstraints: opts.constraints ?? [],
    ...(opts.a11y ? { a11yImplications: opts.a11y } : {}),
    verificationStatus: 'PROPOSED_FRAMEWORK_NEUTRAL',
  };
}

export function cx(
  structural: ComponentInteractionComplexity,
  interactiveState: ComponentInteractionComplexity,
  dataRequirements: ComponentInteractionComplexity,
  dependencyBurden: ComponentInteractionComplexity,
  integrationCost: ComponentInteractionComplexity,
  accessibilityInteraction: ComponentInteractionComplexity,
  responsiveAdaptation: ComponentInteractionComplexity,
): ComponentComplexityAssessment['dimensions'] {
  return {
    structural,
    interactiveState,
    dataRequirements,
    dependencyBurden,
    integrationCost,
    accessibilityInteraction,
    responsiveAdaptation,
  };
}

export function ex(
  title: string,
  useCase: string,
  expectedInput: string,
  exampleProps: ComponentUsageExample['exampleProps'],
  expectedBehavior: string,
  opts: {
    classification?: ComponentUsageExample['classification'];
    variantConfig?: string;
    parentComposition?: string;
    a11y?: string[];
    tokens?: string[];
    antiUse?: string;
    snippet?: string;
  } = {},
): ComponentUsageExample {
  return {
    title,
    classification: opts.classification ?? 'FRAMEWORK_NEUTRAL_SPEC',
    useCase,
    expectedInput,
    exampleProps,
    ...(opts.variantConfig ? { variantConfig: opts.variantConfig } : {}),
    ...(opts.parentComposition ? { parentComposition: opts.parentComposition } : {}),
    accessibilityConsiderations: opts.a11y ?? [
      'Preserve semantic role, accessible name, keyboard operability, and runtime contrast verification.',
    ],
    tokenUsage: opts.tokens ?? ['semantic.foreground.primary', 'semantic.surface.canvas'],
    expectedBehavior,
    ...(opts.antiUse ? { antiUseExample: opts.antiUse } : {}),
    ...(opts.snippet ? { snippet: opts.snippet } : {}),
  };
}

export function cst(
  id: string,
  kind: ComponentCompatibilityConstraint['kind'],
  enforcement: ComponentCompatibilityConstraint['enforcement'],
  condition: string,
  explanation: string,
  machineRule?: ComponentCompatibilityConstraint['machineRule'],
): ComponentCompatibilityConstraint {
  return {
    id,
    kind,
    enforcement,
    condition,
    explanation,
    ...(machineRule ? { machineRule } : {}),
  };
}
