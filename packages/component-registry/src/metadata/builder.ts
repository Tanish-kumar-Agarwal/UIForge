import type {
  ComponentDescriptor,
  ComponentExternalReference,
  ComponentMetadataProfile,
  ComponentVisualPreview,
} from '@uiforge/contracts';
import { CATEGORY_PREFIX_BY_ID } from '../shared/catalog-helpers.js';
import { PHASE02_EXTERNAL_REFERENCES } from '../shared/external-ecosystem.js';
import { C38_SEED_TOKEN_PATHS } from '../shared/validation.js';
import { CATEGORY_METADATA_PROFILES } from './category-profiles.js';
import { OVERRIDES_DASH_AUTH_ECOM_FOOT } from './overrides-dash-auth-ecom-foot.js';
import { OVERRIDES_MODL_OVRL_DATA_INT } from './overrides-modl-ovrl-data-int.js';
import { OVERRIDES_NAV_HERO_FORMS } from './overrides-nav-hero-forms.js';
import { OVERRIDES_TABLES_CHARTS_CARDS_PRICING_TEST } from './overrides-tables-charts-cards-pricing-test.js';
import type { ComponentMetadataOverride } from './overrides-types.js';

export const ALL_METADATA_OVERRIDES: Readonly<Record<string, ComponentMetadataOverride>> =
  Object.freeze({
    ...OVERRIDES_NAV_HERO_FORMS,
    ...OVERRIDES_TABLES_CHARTS_CARDS_PRICING_TEST,
    ...OVERRIDES_DASH_AUTH_ECOM_FOOT,
    ...OVERRIDES_MODL_OVRL_DATA_INT,
  });

const EXT_BY_ID: ReadonlyMap<string, ComponentExternalReference> = new Map(
  PHASE02_EXTERNAL_REFERENCES.map((r) => [r.candidateId, r]),
);

const UNAVAILABLE_CANONICAL_PREVIEW: ComponentVisualPreview = Object.freeze({
  status: 'UNAVAILABLE' as const,
  unavailableReason:
    'No executable component implementation or authorized rendered component screenshot exists in the UIForge repository yet (Phase 10.2 metadata foundation only).',
  authorizationStatus: 'NOT_APPLICABLE' as const,
  verificationStatus: 'MISSING' as const,
});

function toMachineName(id: string): string {
  return id.replace(/^CMP-/, '').toLowerCase();
}

function collectTokenCountAndSeeds(d: ComponentDescriptor): {
  declaredTokenRoleCount: number;
  baseArchitectureSeedRoles: string[];
} {
  const uniqueRoles = new Set<string>();
  const seedRoles = new Set<string>();
  for (const [key, val] of Object.entries(d.tokenDependencies)) {
    if (key === 'noHardcodedValues') continue;
    for (const role of val as string[]) {
      uniqueRoles.add(role);
      if (C38_SEED_TOKEN_PATHS.has(role)) seedRoles.add(role);
    }
  }
  return {
    declaredTokenRoleCount: uniqueRoles.size,
    baseArchitectureSeedRoles: [...seedRoles].sort((a, b) => a.localeCompare(b)),
  };
}

function buildFrameworkCompat(
  d: ComponentDescriptor,
  serverClientSuitability: ComponentMetadataProfile['frameworkCompatibility']['serverClientSuitability'],
): ComponentMetadataProfile['frameworkCompatibility'] {
  const baseClassMap = {
    FRAMEWORK_AGNOSTIC_SPEC: 'FRAMEWORK_AGNOSTIC_PATTERN',
    SUPPORTED_BLUEPRINT: 'POTENTIAL_ADAPTATION',
    REQUIRES_ADAPTER: 'POTENTIAL_ADAPTATION',
    NOT_VERIFIED: 'UNKNOWN',
    INCOMPATIBLE: 'UNSUPPORTED',
  } as const;

  const entries = d.frameworkSupport.map((f) => ({
    framework: f.framework,
    compatibilityClass: baseClassMap[f.status],
    ...(f.framework === 'react' ? { versionConstraints: 'React 18/19 when implemented' } : {}),
    notes:
      f.notes ??
      'Conceptual descriptor only; verify actual framework implementation before claiming compatibility.',
  }));

  if (!entries.some((e) => e.framework === 'nextjs')) {
    entries.push({
      framework: 'nextjs',
      compatibilityClass: 'POTENTIAL_ADAPTATION',
      notes:
        serverClientSuitability === 'SERVER_SAFE'
          ? 'Suitable for React Server Components when implemented without client hooks.'
          : 'Interactive state/effects require explicit Client Component boundary when implemented.',
    });
  }
  if (!entries.some((e) => e.framework === 'angular')) {
    entries.push({
      framework: 'angular',
      compatibilityClass: 'POTENTIAL_ADAPTATION',
      notes:
        'Semantics and tokens translate; Angular templates/state bindings require dedicated adaptation.',
    });
  }
  if (!entries.some((e) => e.framework === 'vanilla-js')) {
    entries.push({
      framework: 'vanilla-js',
      compatibilityClass:
        serverClientSuitability === 'SERVER_SAFE'
          ? 'FRAMEWORK_AGNOSTIC_PATTERN'
          : 'POTENTIAL_ADAPTATION',
      notes:
        serverClientSuitability === 'SERVER_SAFE'
          ? 'Semantic HTML + CSS custom properties pattern with zero JS framework dependency.'
          : 'Implementable with progressive enhancement / native DOM APIs without React.',
    });
  }

  return {
    conceptualPortability: 'FRAMEWORK_AGNOSTIC',
    serverClientSuitability,
    frameworks: entries,
  };
}

function buildDependencyProfile(
  d: ComponentDescriptor,
): ComponentMetadataProfile['dependencyProfile'] {
  const required = d.runtimeDependencies
    .filter((dep) => dep.scope === 'required-when-implemented')
    .map((dep) => ({
      packageName: dep.packageName,
      ...(dep.candidateId ? { candidateId: dep.candidateId } : {}),
      ...(dep.spdxId ? { spdxId: dep.spdxId } : {}),
      localAvailability: dep.installedInWorkspace
        ? ('INSTALLED' as const)
        : ('NOT_INSTALLED' as const),
      approvalRequired: !dep.installedInWorkspace,
      reason: dep.reason,
    }));
  const optional = d.runtimeDependencies
    .filter((dep) => dep.scope === 'optional-peer' || dep.scope === 'dev-only')
    .map((dep) => ({
      packageName: dep.packageName,
      ...(dep.candidateId ? { candidateId: dep.candidateId } : {}),
      ...(dep.spdxId ? { spdxId: dep.spdxId } : {}),
      localAvailability: dep.installedInWorkspace
        ? ('INSTALLED' as const)
        : ('NOT_INSTALLED' as const),
      approvalRequired: !dep.installedInWorkspace,
      reason: dep.reason,
    }));

  const hasUninstalledRequired = required.some((x) => x.localAvailability !== 'INSTALLED');
  const hasUninstalledOptional = optional.some((x) => x.localAvailability !== 'INSTALLED');

  return {
    zeroDependencyPattern: required.length === 0 && optional.length === 0,
    requiredDependencies: required,
    optionalDependencies: optional,
    peerDependencies: [],
    frameworkRequirements: [],
    ...(required.length > 0 || optional.length > 0
      ? {
          dependencyFreeAlternative:
            'Semantic HTML + CSS custom properties baseline covers core structure without installing optional packages.',
        }
      : {}),
    externalAssetRequirements: [],
    externalNetworkRequired: false,
    approvalRequired: hasUninstalledRequired || hasUninstalledOptional,
    adoptionReadiness: hasUninstalledRequired
      ? 'APPROVAL_REQUIRED'
      : hasUninstalledOptional
        ? 'OPTIONAL_INSTALL_AVAILABLE'
        : 'IMMEDIATELY_COMPATIBLE',
  };
}

const HISTORICAL_RATIONALE_VERSIONS: Readonly<Record<string, string>> = Object.freeze({
  'OS-DASH-05': 'v2.3.0 (Phase 02.5 historical rationale mention; unpinned/not installed)',
  'OS-CHRT-04': 'v4.0.0 (Phase 02.5 historical rationale mention; unpinned/not installed)',
  'OS-VREG-05': 'v6.3.25 (Phase 02.5 historical rationale mention; blocked Tier 5)',
});

function buildSourceAndLicensing(d: ComponentDescriptor): {
  sourceRecord: ComponentMetadataProfile['sourceRecord'];
  sourceVersion: ComponentMetadataProfile['sourceVersion'];
  licensing: ComponentMetadataProfile['licensing'];
} {
  const extRefs = (d.externalReferenceIds ?? [])
    .map((cid) => EXT_BY_ID.get(cid))
    .filter((r): r is ComponentExternalReference => Boolean(r));
  const hasRestricted = extRefs.some((r) => r.scorecardEligibility === 'RESTRICTED');

  const sourceReferences = [
    `uiforge://component-registry/components/${d.primaryCategory}/${d.id}`,
    ...extRefs.map((r) => `${r.candidateId}:${r.repositoryUrl ?? r.name}`),
  ];

  const restrictions = [
    'Metadata descriptor only; contains no executable component source code.',
    ...extRefs
      .filter((r) => Boolean(r.restrictionOrBlockReason))
      .map((r) => `${r.candidateId}: ${r.restrictionOrBlockReason}`),
  ];

  return {
    sourceRecord: {
      classification: 'ORIGINAL_DESIGN_PATTERN',
      consumptionMode: 'DESCRIPTOR_ONLY',
      sourceReferences,
      verificationStatus: d.verificationStatus,
      restrictions,
      executableCodeShipped: false,
    },
    sourceVersion: {
      registrySchemaVersion: '1.0.0',
      packageVersion: '0.1.0',
      catalogueRevision: d.version,
      versionStatus: 'CATALOGUE_REVISION',
      externalSourceVersions: extRefs.map((r) => {
        const hist = HISTORICAL_RATIONALE_VERSIONS[r.candidateId];
        return {
          candidateId: r.candidateId,
          versionStatus: r.sourceVersionStatus ?? 'UNVERIFIED_LATEST',
          note: hist
            ? `Phase 02.4 packages.json records "latest-stable"; historical note: ${hist}.`
            : 'Phase 02.4 packages.json records "latest-stable" without a pinned verified upstream semver release.',
        };
      }),
      notes:
        'Separates registry schema (1.0.0), @uiforge/component-registry package (0.1.0), catalogue descriptor revision (1.0.0), and unpinned external references.',
    },
    licensing: {
      classification: hasRestricted ? 'RESTRICTED_OPTIONAL' : 'OWNED_ORIGINAL',
      spdxId: d.license.spdxId ?? 'Apache-2.0',
      verificationStatus: 'VERIFIED',
      consumptionPermissions: [
        'Use, adapt, and cite original UIForge descriptor metadata under Apache-2.0.',
        ...(extRefs.length > 0
          ? [
              'External ecosystem references require separate upstream license compliance prior to adoption.',
            ]
          : []),
      ],
      attributionRequired: true,
      redistributionRestrictions: hasRestricted
        ? [
            'Referenced optional candidate OS-DASH-05 is RESTRICTED in Phase 02.5 pending 6-test accessibility verification.',
          ]
        : [],
      phase025Restrictions: extRefs
        .filter((r) => Boolean(r.restrictionOrBlockReason))
        .map(
          (r) =>
            `${r.candidateId} (${r.scorecardEligibility ?? 'ELIGIBLE'}): ${r.restrictionOrBlockReason}`,
        ),
      scorecardPrecedence: 'PHASE_02_5_FINAL',
    },
  };
}

function buildCompatibilityConstraints(
  d: ComponentDescriptor,
  override: ComponentMetadataOverride,
): ComponentMetadataProfile['compatibilityConstraints'] {
  const list = [...(override.compatibilityConstraints ?? [])];
  const hasA11yRule = list.some((c) => c.machineRule?.ruleType === 'runtime-a11y-verification');
  if (!hasA11yRule) {
    list.push({
      id: `CMP-CST-${d.id.replace(/^CMP-/, '')}-A11Y`,
      kind: 'ACCESSIBILITY',
      enforcement: 'UNVERIFIED',
      condition: 'Rendered runtime accessibility',
      explanation: `Static metadata documents requirements only; runtime verification pending for: ${d.accessibility.requiresRuntimeVerification.join('; ')}.`,
      machineRule: { ruleType: 'runtime-a11y-verification' },
    });
  }
  const hasDepRule = list.some((c) => c.machineRule?.ruleType === 'dependency-approval-required');
  if (!hasDepRule && d.runtimeDependencies.some((dep) => !dep.installedInWorkspace)) {
    const first = d.runtimeDependencies.find((dep) => !dep.installedInWorkspace)!;
    list.push({
      id: `CMP-CST-${d.id.replace(/^CMP-/, '')}-DEP`,
      kind: 'DEPENDENCY',
      enforcement: 'PREFERENCE',
      condition: `Optional/required package ${first.packageName}`,
      explanation: `Package '${first.packageName}' is not installed in workspace; obtain explicit approval prior to installation.`,
      machineRule: { ruleType: 'dependency-approval-required', value: first.packageName },
    });
  }
  return list;
}

/**
 * Constructs a validated, substantive 17-dimension Phase 10.2 metadata profile for a canonical descriptor.
 */
export function buildMetadataProfile(d: ComponentDescriptor): ComponentMetadataProfile {
  const cat = CATEGORY_METADATA_PROFILES[d.primaryCategory];
  const ov = ALL_METADATA_OVERRIDES[d.id];
  if (!ov) {
    throw new Error(
      `Missing bespoke Phase 10.2 metadata override for canonical component '${d.id}'.`,
    );
  }
  const prefix = (CATEGORY_PREFIX_BY_ID.get(d.primaryCategory) ??
    'INT') as ComponentMetadataProfile['identity']['categoryPrefix'];
  const { declaredTokenRoleCount, baseArchitectureSeedRoles } = collectTokenCountAndSeeds(d);
  const { sourceRecord, sourceVersion, licensing } = buildSourceAndLicensing(d);
  const serverClientSuitability = ov.serverClientSuitability ?? cat.serverClientSuitability;

  const variantIds = d.variants.map((v) => v.id);
  const stateNames = d.interactionStates.map((s) => s.state);

  return {
    $schema: 'https://schemas.uiforge.dev/v1/component-metadata.json',
    metadataVersion: '1.0.0',
    identity: {
      namespace: 'canonical',
      stable: true,
      categoryPrefix: prefix,
      idPolicy:
        'Stable deterministic CMP-<PREFIX>-<SLUG> identifier; never derived from timestamps, UUIDs, or array order.',
    },
    naming: {
      machineName: ov.machineName ?? toMachineName(d.id),
      functionalSynonyms: ov.functionalSynonyms ?? [...d.searchTerms.slice(0, 3)],
      deprecatedNames: ov.deprecatedNames ?? [],
    },
    functionalClassifications: ov.functionalClassifications ?? [...cat.functionalClassifications],
    sourceRecord,
    sourceVersion,
    licensing,
    frameworkCompatibility: buildFrameworkCompat(d, serverClientSuitability),
    dependencyProfile: buildDependencyProfile(d),
    stylingRequirements: {
      declaredTokenRoleCount,
      baseArchitectureSeedRoles,
      themeCompatibility: ov.themeCompatibility ?? 'DUAL_THEME_CAPABLE',
      focusIndicatorRequired: cat.focusIndicatorRequired,
      motionRole: ov.motionRole ?? cat.motionRole,
      tailwindRequired: false,
      brownfieldAdaptable: true,
      visualCharacteristics: ov.visualCharacteristics ?? [...cat.visualCharacteristics],
      adaptationBoundaryNote:
        'Intrinsic structural pattern stays independent of aesthetic direction; surface, color, type, spacing, radius, and motion adapt via Phase 09 tokens.',
    },
    props: ov.props,
    variantDimensions: {
      visual: ov.variantDimensions.visual ?? variantIds,
      size: ov.variantDimensions.size ?? [],
      density: ov.variantDimensions.density ?? [],
      layout: ov.variantDimensions.layout ?? [],
      interaction: ov.variantDimensions.interaction ?? [],
      state: ov.variantDimensions.state ?? stateNames,
      theme: ov.variantDimensions.theme ?? ['light', 'dark'],
      incompatibleCombinations: ov.variantDimensions.incompatibleCombinations ?? [],
    },
    responsive: {
      verificationStatus: 'DESIGNED_BEHAVIOR',
      narrowContainerAdaptation: ov.responsive?.narrowContainerAdaptation ?? d.responsiveBehavior,
      mobileBehavior: ov.responsive?.mobileBehavior ?? d.responsiveBehavior,
      reflowStrategy: ov.responsive?.reflowStrategy ?? cat.reflowStrategy,
      overflowStrategy:
        ov.responsive?.overflowStrategy ??
        'Prevents document-level horizontal overflow at 320 CSS px (WCAG 2.2 SC 1.4.10).',
      touchFriendly: ov.responsive?.touchFriendly ?? cat.touchFriendlyDefault,
      pointerAssumptions: ov.responsive?.pointerAssumptions ?? 'ANY',
      containerQuerySuitable: ov.responsive?.containerQuerySuitable ?? true,
      longContentHandling:
        ov.responsive?.longContentHandling ??
        'Wraps long translated labels gracefully without fixed-height clipping.',
      rtlSupport: ov.responsive?.rtlSupport ?? 'DESIGNED_LOGICAL_PROPERTIES',
      textScalingNotes:
        ov.responsive?.textScalingNotes ??
        'Designed to reflow cleanly up to 200% browser text zoom without clipped text.',
      orientationNotes:
        ov.responsive?.orientationNotes ??
        'Adapts smoothly across portrait and landscape viewports without locked orientation.',
      largeScreenSuitable: ov.responsive?.largeScreenSuitable ?? cat.largeScreenSuitable,
    },
    accessibilityStatus: {
      status: 'RUNTIME_VERIFICATION_REQUIRED',
      capabilities: ov.a11yCapabilities ?? [...cat.baseA11yCapabilities],
      wcagNormativeCriteria: [...d.accessibility.normativeStandards],
      apgPatterns: [...cat.apgPatterns],
      uiForgePolicies: [...cat.uiForgePolicies],
      aaaEnhancements: [...cat.aaaEnhancements],
      contextualHeuristics: [...cat.contextualHeuristics],
      runtimeVerified: false,
      knownIssues: [],
      justification:
        'Static requirements documented; rendered DOM, focus, screen-reader, and visual contrast remain unverified until runtime browser evaluation.',
    },
    complexity: {
      overallLevel: d.interactionComplexity,
      dimensions: ov.complexityDims,
      rationale: ov.complexityRationale,
      contextualNote:
        'Actual implementation complexity depends on project framework, existing primitives, and data-integration scope.',
      effortClaimDisclaimer:
        'Qualitative structural/interaction complexity only; no hour or sprint estimate without project context.',
    },
    visualPreview: { ...UNAVAILABLE_CANONICAL_PREVIEW },
    usageExamples: [ov.usageExample],
    compatibilityConstraints: buildCompatibilityConstraints(d, ov),
  };
}

/**
 * Enriches an existing canonical descriptor array with validated 17-dimension metadata profiles.
 */
export function attachCanonicalMetadata(
  descriptors: ReadonlyArray<ComponentDescriptor>,
): ReadonlyArray<ComponentDescriptor> {
  return descriptors.map((d) => ({
    ...d,
    metadata: d.metadata ?? buildMetadataProfile(d),
  }));
}

/**
 * Builds an honest unverified metadata profile for Phase 06 AST-discovered brownfield components.
 */
export function buildDiscoveredComponentMetadata(
  d: ComponentDescriptor,
  filePath: string,
): ComponentMetadataProfile {
  const prefix = (CATEGORY_PREFIX_BY_ID.get(d.primaryCategory) ??
    'INT') as ComponentMetadataProfile['identity']['categoryPrefix'];
  const { declaredTokenRoleCount, baseArchitectureSeedRoles } = collectTokenCountAndSeeds(d);
  return {
    $schema: 'https://schemas.uiforge.dev/v1/component-metadata.json',
    metadataVersion: '1.0.0',
    identity: {
      namespace: 'project-discovered',
      stable: true,
      categoryPrefix: prefix,
      idPolicy:
        'Mapped from Phase 06 AST discovery; caller supplies deterministic category-prefixed ID.',
    },
    naming: {
      machineName: toMachineName(d.id),
      functionalSynonyms: [d.name.toLowerCase()],
      deprecatedNames: [],
    },
    functionalClassifications: ['project-discovered-component'],
    sourceRecord: {
      classification: 'VERIFIED_PROJECT_COMPONENT',
      consumptionMode: 'LOCAL_SOURCE',
      sourceReferences: [filePath],
      verificationStatus: 'REQUIRES_RUNTIME_VERIFICATION',
      restrictions: ['Read-only AST scan; do not assume accessibility or license compliance.'],
      executableCodeShipped: false,
    },
    sourceVersion: {
      registrySchemaVersion: '1.0.0',
      packageVersion: '0.1.0',
      catalogueRevision: '1.0.0',
      versionStatus: 'UNKNOWN',
      externalSourceVersions: [],
      notes: 'Component source version not declared by static AST symbol discovery.',
    },
    licensing: {
      classification: 'UNKNOWN',
      verificationStatus: 'UNVERIFIED',
      consumptionPermissions: ['Subject to host project repository license ownership.'],
      attributionRequired: false,
      redistributionRestrictions: ['Confirm repository license before external redistribution.'],
      phase025Restrictions: [],
      scorecardPrecedence: 'PHASE_02_5_FINAL',
    },
    frameworkCompatibility: {
      conceptualPortability: 'FRAMEWORK_BOUND',
      serverClientSuitability: 'UNKNOWN',
      frameworks: [
        {
          framework: 'detected-project-framework',
          compatibilityClass: 'UNKNOWN',
          notes: `Discovered statically at ${filePath}; runtime framework behavior unverified.`,
        },
      ],
    },
    dependencyProfile: {
      zeroDependencyPattern: false,
      requiredDependencies: [],
      optionalDependencies: [],
      peerDependencies: [],
      frameworkRequirements: [],
      externalAssetRequirements: [],
      externalNetworkRequired: false,
      approvalRequired: false,
      adoptionReadiness: 'UNVERIFIED',
    },
    stylingRequirements: {
      declaredTokenRoleCount,
      baseArchitectureSeedRoles,
      themeCompatibility: 'THEME_AGNOSTIC',
      focusIndicatorRequired: true,
      motionRole: 'NONE',
      tailwindRequired: false,
      brownfieldAdaptable: true,
      visualCharacteristics: ['structured'],
      adaptationBoundaryNote:
        'Preserve existing brownfield project styling until refactor is authorized.',
    },
    props: [
      {
        name: 'children',
        type: 'unknown',
        required: false,
        description: 'Uninspected runtime props; verify actual TypeScript interface in source AST.',
        controlMode: 'NOT_APPLICABLE',
        validationConstraints: [],
        verificationStatus: 'UNVERIFIED',
      },
    ],
    variantDimensions: {
      visual: ['project-default'],
      size: [],
      density: [],
      layout: [],
      interaction: [],
      state: ['unverified'],
      theme: ['unknown'],
      incompatibleCombinations: [],
    },
    responsive: {
      verificationStatus: 'UNVERIFIED',
      narrowContainerAdaptation: 'Unverified — inspect source stylesheets.',
      mobileBehavior: 'Unverified — test rendered viewport behavior.',
      reflowStrategy: 'STATIC_FLOW',
      overflowStrategy: 'Unverified.',
      touchFriendly: false,
      pointerAssumptions: 'ANY',
      containerQuerySuitable: false,
      longContentHandling: 'Unverified.',
      rtlSupport: 'REQUIRES_ADAPTER',
      textScalingNotes: 'Unverified.',
      orientationNotes: 'Unverified.',
      largeScreenSuitable: true,
    },
    accessibilityStatus: {
      status: 'UNVERIFIED',
      capabilities: [],
      wcagNormativeCriteria: ['WCAG 2.2 AA'],
      apgPatterns: [],
      uiForgePolicies: [],
      aaaEnhancements: [],
      contextualHeuristics: [],
      runtimeVerified: false,
      knownIssues: [],
      justification: 'Static AST discovery confirms symbol existence only, not accessibility.',
    },
    complexity: {
      overallLevel: 'MEDIUM',
      dimensions: {
        structural: 'MEDIUM',
        interactiveState: 'MEDIUM',
        dataRequirements: 'LOW',
        dependencyBurden: 'LOW',
        integrationCost: 'MEDIUM',
        accessibilityInteraction: 'MEDIUM',
        responsiveAdaptation: 'MEDIUM',
      },
      rationale: 'Default unverified complexity pending source-code inspection.',
      contextualNote: 'Project-discovered component.',
      effortClaimDisclaimer: 'No effort estimate available from static symbol discovery alone.',
    },
    visualPreview: {
      status: 'UNAVAILABLE',
      unavailableReason: `No screenshot captured for project-discovered file '${filePath}'.`,
      authorizationStatus: 'NOT_APPLICABLE',
      verificationStatus: 'MISSING',
    },
    usageExamples: [
      {
        title: 'Existing project component inspection',
        classification: 'ILLUSTRATIVE_CONFIG',
        useCase: `Inspect existing implementation at '${filePath}' prior to reuse or modification.`,
        expectedInput: 'Verified source props from project TypeScript declarations.',
        exampleProps: {},
        accessibilityConsiderations: [
          'Run rendered keyboard, focus, and axe checks before claiming compliance.',
        ],
        tokenUsage: ['semantic.foreground.primary', 'semantic.surface.canvas'],
        expectedBehavior:
          'Preserves existing project runtime behavior until explicitly refactored.',
      },
    ],
    compatibilityConstraints: [
      {
        id: `CMP-CST-${d.id.replace(/^CMP-/, '')}-BROWNFIELD`,
        kind: 'BROWNFIELD',
        enforcement: 'UNVERIFIED',
        condition: `Existing file ${filePath}`,
        explanation:
          'Unverified project-discovered component; inspect actual implementation before adoption.',
        machineRule: { ruleType: 'runtime-a11y-verification' },
      },
    ],
  };
}
