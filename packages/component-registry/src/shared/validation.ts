import {
  ComponentDescriptorSchema,
  ErrorCategory,
  ErrorCode,
  UIForgeError,
  type ComponentCategoryId,
  type ComponentDescriptor,
  type ComponentExternalReference,
  type ComponentRegistrySnapshot,
} from '@uiforge/contracts';
import { CANONICAL_CATEGORY_IDS, CATEGORY_PREFIX_BY_ID } from './catalog-helpers.js';
import {
  APPROVED_EXTERNAL_REFERENCE_MAP,
  findBlockedExternalMatch,
  isExternalCandidateBlocked,
} from './external-ecosystem.js';
import {
  MAX_RECURSION_DEPTH,
  assertNoDangerousKeys,
  assertSafeRelativePath,
  normalizeTextToken,
  sha256,
} from './security.js';

export interface RegistryValidationIssue {
  code: string;
  severity: 'ERROR' | 'WARNING';
  componentId?: string;
  message: string;
}

export interface RegistryValidationReport {
  valid: boolean;
  issues: RegistryValidationIssue[];
  snapshot?: ComponentRegistrySnapshot;
}

const RAW_CSS_COLOR_OR_FUNC_RE =
  /#[0-9a-fA-F]{3,8}\b|\b(?:rgb|rgba|hsl|hsla|oklch|oklab|color)\s*\(|\s/i;
const STANDALONE_LITERAL_SEGMENT_RE = /^\d+(?:\.\d+)?(?:px|rem|em|vh|vw|ms|s)$/i;

const GENERIC_NON_SEMANTIC_PLACEHOLDERS = new Set([
  'todo',
  'tbd',
  'placeholder',
  'lorem ipsum',
  'test',
  'example',
  'n/a',
]);

export const C38_SEED_TOKEN_PATHS: ReadonlySet<string> = new Set([
  'semantic.elevation.card',
  'semantic.radius.control',
  'semantic.sizing.control-height',
  'semantic.sizing.measure',
]);

const UNSAFE_EXAMPLE_PATTERN_RE =
  /<\s*script\b|javascript\s*:|\bon(?:error|load|click|mouseover)\s*=|\beval\s*\(/i;
const PLACEHOLDER_EXAMPLE_RE = /^use this component to improve the ui\.?$/i;
const STRICT_SEMVER_RE = /^\d+\.\d+\.\d+(?:-[a-zA-Z0-9.-]+)?(?:\+[a-zA-Z0-9.-]+)?$/;
const MEDIA_EXT_MAP: Readonly<Record<string, string[]>> = {
  'image/png': ['.png'],
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/webp': ['.webp'],
  'image/avif': ['.avif'],
  'image/svg+xml': ['.svg'],
};

function validateMetadataProfile(
  d: ComponentDescriptor,
  issues: RegistryValidationIssue[],
  expectedPrefix: string | undefined,
): void {
  const m = d.metadata;
  if (!m) return;

  // PH10.2-01 identity consistency
  if (expectedPrefix && m.identity.categoryPrefix !== expectedPrefix) {
    issues.push({
      code: 'METADATA_ID_PREFIX_MISMATCH',
      severity: 'ERROR',
      componentId: d.id,
      message: `metadata.identity.categoryPrefix '${m.identity.categoryPrefix}' does not match '${expectedPrefix}'.`,
    });
  }

  // PH10.2-04 source record honesty
  if (
    m.sourceRecord.executableCodeShipped &&
    (d.availabilityStatus === 'UIFORGE_DESCRIPTOR' || d.availabilityStatus === 'ABSTRACT_PATTERN')
  ) {
    issues.push({
      code: 'FALSE_EXECUTABLE_METADATA',
      severity: 'ERROR',
      componentId: d.id,
      message: `Descriptor with availabilityStatus '${d.availabilityStatus}' cannot declare executableCodeShipped: true.`,
    });
  }

  // PH10.2-05 source version honesty (reject fabricated pinned versions)
  if (
    m.sourceVersion.versionStatus === 'VERIFIED_PINNED' &&
    (!m.sourceVersion.componentSourceVersion ||
      !STRICT_SEMVER_RE.test(m.sourceVersion.componentSourceVersion))
  ) {
    issues.push({
      code: 'FABRICATED_SOURCE_VERSION',
      severity: 'ERROR',
      componentId: d.id,
      message: `sourceVersion.versionStatus 'VERIFIED_PINNED' requires a strict semver componentSourceVersion (not '${m.sourceVersion.componentSourceVersion ?? 'missing'}').`,
    });
  }
  for (const extVer of m.sourceVersion.externalSourceVersions) {
    if (isExternalCandidateBlocked(extVer.candidateId)) {
      issues.push({
        code: 'BLOCKED_EXTERNAL_REFERENCE',
        severity: 'ERROR',
        componentId: d.id,
        message: `Blocked Phase 02.5 candidate '${extVer.candidateId}' cannot appear in sourceVersion.externalSourceVersions.`,
      });
    }
    if (
      extVer.versionStatus === 'VERIFIED_PINNED' &&
      (!extVer.recordedVersion || !STRICT_SEMVER_RE.test(extVer.recordedVersion))
    ) {
      issues.push({
        code: 'FABRICATED_EXTERNAL_VERSION',
        severity: 'ERROR',
        componentId: d.id,
        message: `External source '${extVer.candidateId}' claims VERIFIED_PINNED without a strict semver version ('${extVer.recordedVersion ?? 'missing'}').`,
      });
    }
  }

  // PH10.2-06 licensing honesty
  if (
    d.license.status === 'BLOCKED_INELIGIBLE' &&
    (m.licensing.classification === 'PERMISSIVE_SOURCE' ||
      m.licensing.classification === 'OWNED_ORIGINAL')
  ) {
    issues.push({
      code: 'FABRICATED_LICENSE_CLAIM',
      severity: 'ERROR',
      componentId: d.id,
      message: `BLOCKED_INELIGIBLE descriptor cannot classify license as '${m.licensing.classification}'.`,
    });
  }
  if (
    m.sourceRecord.sourceReferences.some((ref) => {
      const mBlocked = findBlockedExternalMatch(ref);
      return Boolean(mBlocked);
    })
  ) {
    issues.push({
      code: 'BLOCKED_EXTERNAL_CANDIDATE',
      severity: 'ERROR',
      componentId: d.id,
      message: 'metadata.sourceRecord.sourceReferences references a blocked Phase 02.5 candidate.',
    });
  }

  // PH10.2-07 framework honesty & contradiction check
  const fwCompat = new Map<string, string>();
  for (const entry of m.frameworkCompatibility.frameworks) {
    const key = entry.framework.trim().toLowerCase();
    const prev = fwCompat.get(key);
    if (prev && prev !== entry.compatibilityClass) {
      issues.push({
        code: 'CONTRADICTORY_FRAMEWORK_METADATA',
        severity: 'ERROR',
        componentId: d.id,
        message: `metadata.frameworkCompatibility declares conflicting classes for '${entry.framework}' ('${prev}' vs '${entry.compatibilityClass}').`,
      });
    }
    fwCompat.set(key, entry.compatibilityClass);
    if (
      entry.compatibilityClass === 'VERIFIED_IMPLEMENTATION' &&
      d.availabilityStatus === 'UIFORGE_DESCRIPTOR'
    ) {
      issues.push({
        code: 'FALSE_FRAMEWORK_VERIFICATION',
        severity: 'ERROR',
        componentId: d.id,
        message: `Descriptor-only component cannot claim VERIFIED_IMPLEMENTATION for '${entry.framework}'.`,
      });
    }
  }

  // PH10.2-08 dependency smuggling & adoption honesty
  const allDepEntries = [
    ...m.dependencyProfile.requiredDependencies,
    ...m.dependencyProfile.optionalDependencies,
    ...m.dependencyProfile.peerDependencies,
  ];
  for (const dep of allDepEntries) {
    if (
      (dep.candidateId && isExternalCandidateBlocked(dep.candidateId)) ||
      findBlockedExternalMatch(dep.packageName)
    ) {
      issues.push({
        code: 'BLOCKED_RUNTIME_DEPENDENCY',
        severity: 'ERROR',
        componentId: d.id,
        message: `metadata.dependencyProfile lists blocked Phase 02.5 package '${dep.packageName}'.`,
      });
    }
  }
  const hasUninstalledRequired = m.dependencyProfile.requiredDependencies.some(
    (dep) => dep.localAvailability !== 'INSTALLED',
  );
  if (
    hasUninstalledRequired &&
    m.dependencyProfile.adoptionReadiness === 'IMMEDIATELY_COMPATIBLE'
  ) {
    issues.push({
      code: 'FALSE_DEPENDENCY_READINESS',
      severity: 'ERROR',
      componentId: d.id,
      message:
        'adoptionReadiness cannot be IMMEDIATELY_COMPATIBLE while required dependencies are not locally installed.',
    });
  }

  // PH10.2-09 styling seed-role consistency
  const declaredSeedRoles = new Set<string>();
  for (const [k, vals] of Object.entries(d.tokenDependencies)) {
    if (k === 'noHardcodedValues') continue;
    for (const role of vals as string[]) {
      if (C38_SEED_TOKEN_PATHS.has(role)) declaredSeedRoles.add(role);
    }
  }
  const recordedSeedRoles = new Set(m.stylingRequirements.baseArchitectureSeedRoles);
  for (const expectedSeed of declaredSeedRoles) {
    if (!recordedSeedRoles.has(expectedSeed)) {
      issues.push({
        code: 'MISSING_C38_SEED_DISCLOSURE',
        severity: 'ERROR',
        componentId: d.id,
        message: `Descriptor uses C38-seeded token '${expectedSeed}' without listing it in metadata.stylingRequirements.baseArchitectureSeedRoles.`,
      });
    }
  }
  for (const extraSeed of recordedSeedRoles) {
    if (!declaredSeedRoles.has(extraSeed)) {
      issues.push({
        code: 'EXTRANEOUS_C38_SEED_DISCLOSURE',
        severity: 'ERROR',
        componentId: d.id,
        message: `metadata.stylingRequirements.baseArchitectureSeedRoles lists '${extraSeed}' which is not present in tokenDependencies.`,
      });
    }
  }

  // PH10.2-10 props integrity
  const propNames = new Set<string>();
  for (const prop of m.props) {
    if (propNames.has(prop.name)) {
      issues.push({
        code: 'DUPLICATE_PROP_NAME',
        severity: 'ERROR',
        componentId: d.id,
        message: `Duplicate prop definition '${prop.name}' in metadata.props.`,
      });
    }
    propNames.add(prop.name);
    if (
      prop.allowedValues &&
      prop.allowedValues.length > 0 &&
      prop.defaultValue !== undefined &&
      !prop.allowedValues.includes(prop.defaultValue)
    ) {
      issues.push({
        code: 'INVALID_PROP_DEFAULT',
        severity: 'ERROR',
        componentId: d.id,
        message: `Prop '${prop.name}' defaultValue '${prop.defaultValue}' is not in allowedValues [${prop.allowedValues.join(', ')}].`,
      });
    }
    if (
      prop.verificationStatus === 'VERIFIED_IMPLEMENTATION' &&
      d.availabilityStatus === 'UIFORGE_DESCRIPTOR'
    ) {
      issues.push({
        code: 'FALSE_PROP_VERIFICATION',
        severity: 'ERROR',
        componentId: d.id,
        message: `Descriptor-only component cannot label prop '${prop.name}' as VERIFIED_IMPLEMENTATION.`,
      });
    }
    if (/^on[A-Z]/.test(prop.name) && prop.type.includes('=>') && prop.controlMode === 'STATIC') {
      issues.push({
        code: 'INVALID_CALLBACK_CONTROL_MODE',
        severity: 'ERROR',
        componentId: d.id,
        message: `Event callback prop '${prop.name}' must not declare controlMode 'STATIC'.`,
      });
    }
  }

  // PH10.2-11 structured variants check
  const populatedVariantDims = [
    m.variantDimensions.visual,
    m.variantDimensions.size,
    m.variantDimensions.density,
    m.variantDimensions.layout,
    m.variantDimensions.interaction,
    m.variantDimensions.state,
    m.variantDimensions.theme,
  ].filter((arr) => arr.length > 0).length;
  if (populatedVariantDims < 2) {
    issues.push({
      code: 'INSUFFICIENT_VARIANT_DIMENSIONS',
      severity: 'ERROR',
      componentId: d.id,
      message:
        'metadata.variantDimensions must populate at least 2 distinct variation dimensions (e.g., visual, size, state, theme).',
    });
  }

  // PH10.2-12 responsive verification honesty
  if (
    (m.responsive.verificationStatus === 'RUNTIME_TESTED' ||
      m.responsive.verificationStatus === 'VERIFIED_IMPLEMENTATION') &&
    d.availabilityStatus === 'UIFORGE_DESCRIPTOR'
  ) {
    issues.push({
      code: 'FALSE_RESPONSIVE_VERIFICATION',
      severity: 'ERROR',
      componentId: d.id,
      message: `Descriptor-only component cannot claim responsive verificationStatus '${m.responsive.verificationStatus}'.`,
    });
  }

  // PH10.2-13 accessibility honesty
  if (
    (m.accessibilityStatus.runtimeVerified ||
      m.accessibilityStatus.status === 'VERIFIED_WITHIN_SCOPE') &&
    (d.verificationStatus === 'STATIC_METADATA_VERIFIED' || !d.sourceProvenance.implementationPath)
  ) {
    issues.push({
      code: 'FALSE_A11Y_VERIFICATION',
      severity: 'ERROR',
      componentId: d.id,
      message:
        'Static metadata descriptor without verified implementation cannot claim runtimeVerified accessibility or VERIFIED_WITHIN_SCOPE.',
    });
  }

  // PH10.2-15 visual preview & screenshot security
  const vp = m.visualPreview;
  if (vp.status === 'UNAVAILABLE') {
    if (!vp.unavailableReason) {
      issues.push({
        code: 'MISSING_PREVIEW_REASON',
        severity: 'ERROR',
        componentId: d.id,
        message: 'UNAVAILABLE visualPreview requires an explicit unavailableReason.',
      });
    }
    if (vp.assetRef || vp.contentHash) {
      issues.push({
        code: 'CONTRADICTORY_PREVIEW_ASSET',
        severity: 'ERROR',
        componentId: d.id,
        message: 'UNAVAILABLE visualPreview must not attach assetRef or contentHash.',
      });
    }
  } else {
    if (vp.assetRef) {
      try {
        assertSafeRelativePath(vp.assetRef, 'visualPreview.assetRef');
      } catch (err) {
        issues.push({
          code: 'UNSAFE_PREVIEW_PATH',
          severity: 'ERROR',
          componentId: d.id,
          message: err instanceof Error ? err.message : 'Unsafe visualPreview assetRef.',
        });
      }
      if (vp.mediaType) {
        const allowedExts = MEDIA_EXT_MAP[vp.mediaType] ?? [];
        const lower = vp.assetRef.toLowerCase();
        if (!allowedExts.some((ext) => lower.endsWith(ext))) {
          issues.push({
            code: 'PREVIEW_MEDIA_TYPE_MISMATCH',
            severity: 'ERROR',
            componentId: d.id,
            message: `visualPreview assetRef '${vp.assetRef}' extension does not match mediaType '${vp.mediaType}'.`,
          });
        }
      }
    }
    if (vp.status === 'VERIFIED_LOCAL' || vp.status === 'UI_FORGE_SPECIMEN') {
      if (
        !vp.assetRef ||
        !vp.mediaType ||
        !vp.contentHash ||
        !vp.width ||
        !vp.height ||
        (vp.authorizationStatus !== 'OWNED' && vp.authorizationStatus !== 'AUTHORIZED')
      ) {
        issues.push({
          code: 'INCOMPLETE_VERIFIED_PREVIEW',
          severity: 'ERROR',
          componentId: d.id,
          message: `${vp.status} visualPreview requires assetRef, mediaType, contentHash, width, height, and OWNED/AUTHORIZED status.`,
        });
      }
    }
  }

  // PH10.2-16 usage example honesty & untrusted HTML/JS safety
  for (const ex of m.usageExamples) {
    if (
      ex.classification === 'VERIFIED_EXECUTABLE' &&
      d.availabilityStatus === 'UIFORGE_DESCRIPTOR'
    ) {
      issues.push({
        code: 'FALSE_EXECUTABLE_EXAMPLE',
        severity: 'ERROR',
        componentId: d.id,
        message: `Descriptor-only component cannot mark example '${ex.title}' as VERIFIED_EXECUTABLE.`,
      });
    }
    if (PLACEHOLDER_EXAMPLE_RE.test(ex.useCase.trim())) {
      issues.push({
        code: 'MEANINGLESS_PLACEHOLDER',
        severity: 'ERROR',
        componentId: d.id,
        message: `Usage example '${ex.title}' contains generic non-contextual placeholder prose.`,
      });
    }
    for (const candidateText of [ex.useCase, ex.expectedBehavior, ex.snippet ?? '']) {
      if (UNSAFE_EXAMPLE_PATTERN_RE.test(candidateText)) {
        issues.push({
          code: 'UNSAFE_EXAMPLE_CONTENT',
          severity: 'ERROR',
          componentId: d.id,
          message: `Usage example '${ex.title}' contains active script/handler injection syntax.`,
        });
      }
    }
  }

  // PH10.2-17 compatibility constraints ID uniqueness
  const cstIds = new Set<string>();
  for (const cst of m.compatibilityConstraints) {
    if (cstIds.has(cst.id)) {
      issues.push({
        code: 'DUPLICATE_COMPATIBILITY_CONSTRAINT_ID',
        severity: 'ERROR',
        componentId: d.id,
        message: `Duplicate compatibility constraint id '${cst.id}'.`,
      });
    }
    cstIds.add(cst.id);
  }
}

/**
 * Validates a single untrusted component descriptor payload against Contract 45
 * plus semantic, security, license, provenance, and Phase 09 token invariants.
 */
export function validateComponentDescriptor(
  raw: unknown,
):
  | { valid: true; descriptor: ComponentDescriptor; warnings: RegistryValidationIssue[] }
  | { valid: false; issues: RegistryValidationIssue[] } {
  const issues: RegistryValidationIssue[] = [];
  try {
    assertNoDangerousKeys(raw, 'descriptor');
  } catch (err) {
    return {
      valid: false,
      issues: [
        {
          code: 'UNSAFE_METADATA_KEY',
          severity: 'ERROR',
          message: err instanceof Error ? err.message : 'Unsafe metadata structure.',
        },
      ],
    };
  }

  const parsed = ComponentDescriptorSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      valid: false,
      issues: parsed.error.issues.map((i) => ({
        code: 'SCHEMA_MISMATCH',
        severity: 'ERROR' as const,
        message: `${i.path.join('.') || 'root'}: ${i.message}`,
      })),
    };
  }

  const d = parsed.data;
  const warnings: RegistryValidationIssue[] = [];

  // ID prefix must match primaryCategory prefix
  const expectedPrefix = CATEGORY_PREFIX_BY_ID.get(d.primaryCategory);
  if (expectedPrefix && !d.id.startsWith(`CMP-${expectedPrefix}-`)) {
    issues.push({
      code: 'ID_CATEGORY_PREFIX_MISMATCH',
      severity: 'ERROR',
      componentId: d.id,
      message: `Component ID '${d.id}' does not match primaryCategory '${d.primaryCategory}' prefix 'CMP-${expectedPrefix}-'.`,
    });
  }

  // Secondary categories must not duplicate primary or each other
  const seenSecondary = new Set<ComponentCategoryId>();
  for (const sec of d.secondaryCategories) {
    if (sec === d.primaryCategory) {
      issues.push({
        code: 'DUPLICATE_PRIMARY_IN_SECONDARY',
        severity: 'ERROR',
        componentId: d.id,
        message: `Secondary category '${sec}' duplicates primaryCategory.`,
      });
    }
    if (seenSecondary.has(sec)) {
      issues.push({
        code: 'DUPLICATE_SECONDARY_CATEGORY',
        severity: 'ERROR',
        componentId: d.id,
        message: `Duplicate secondary category '${sec}'.`,
      });
    }
    seenSecondary.add(sec);
  }

  // Guard against empty / meaningless placeholder text
  for (const [label, val] of [
    ['name', d.name],
    ['description', d.description],
    ['semanticPurpose', d.semanticPurpose],
    ['problemAddressed', d.problemAddressed],
  ] as const) {
    if (GENERIC_NON_SEMANTIC_PLACEHOLDERS.has(val.trim().toLowerCase())) {
      issues.push({
        code: 'MEANINGLESS_PLACEHOLDER',
        severity: 'ERROR',
        componentId: d.id,
        message: `Field '${label}' contains meaningless placeholder '${val}'.`,
      });
    }
  }

  // Variant ID uniqueness
  const variantIds = new Set<string>();
  for (const v of d.variants) {
    if (variantIds.has(v.id)) {
      issues.push({
        code: 'DUPLICATE_VARIANT_ID',
        severity: 'ERROR',
        componentId: d.id,
        message: `Duplicate variant id '${v.id}'.`,
      });
    }
    variantIds.add(v.id);
  }

  // Slot name uniqueness
  const slotNames = new Set<string>();
  for (const s of d.contentSlots) {
    if (slotNames.has(s.name)) {
      issues.push({
        code: 'DUPLICATE_SLOT_NAME',
        severity: 'ERROR',
        componentId: d.id,
        message: `Duplicate content slot '${s.name}'.`,
      });
    }
    slotNames.add(s.name);
  }

  // Token dependencies must be semantic/component roles — never hardcoded colors/px/ms literals
  for (const [dim, refs] of Object.entries(d.tokenDependencies)) {
    if (dim === 'noHardcodedValues') continue;
    for (const ref of refs as string[]) {
      const hasRawLiteral =
        RAW_CSS_COLOR_OR_FUNC_RE.test(ref) ||
        ref.split('.').some((seg) => STANDALONE_LITERAL_SEGMENT_RE.test(seg));
      if (hasRawLiteral) {
        issues.push({
          code: 'HARDCODED_TOKEN_VALUE',
          severity: 'ERROR',
          componentId: d.id,
          message: `Token dependency '${ref}' in '${dim}' embeds a raw literal instead of a semantic/component token reference.`,
        });
      }
      if (!/^(?:semantic|component|motion|primitive)\.[a-z0-9.-]+$/i.test(ref)) {
        issues.push({
          code: 'INVALID_TOKEN_ROLE_REF',
          severity: 'ERROR',
          componentId: d.id,
          message: `Token dependency '${ref}' in '${dim}' is not a valid canonical token role identifier.`,
        });
      }
    }
  }

  // Honest availability & provenance invariants
  if (
    d.availabilityStatus === 'LOCAL_IMPLEMENTATION' ||
    d.availabilityStatus === 'VERIFIED_PROJECT_COMPONENT'
  ) {
    if (!d.sourceProvenance.implementationPath) {
      issues.push({
        code: 'FALSE_EXECUTABLE_AVAILABILITY',
        severity: 'ERROR',
        componentId: d.id,
        message: `availabilityStatus '${d.availabilityStatus}' requires a verified relative sourceProvenance.implementationPath.`,
      });
    } else {
      try {
        assertSafeRelativePath(d.sourceProvenance.implementationPath, 'implementationPath');
      } catch (err) {
        issues.push({
          code: 'UNSAFE_IMPLEMENTATION_PATH',
          severity: 'ERROR',
          componentId: d.id,
          message: err instanceof Error ? err.message : 'Unsafe implementationPath.',
        });
      }
    }
  } else if (d.sourceProvenance.implementationPath) {
    try {
      assertSafeRelativePath(d.sourceProvenance.implementationPath, 'implementationPath');
    } catch (err) {
      issues.push({
        code: 'UNSAFE_IMPLEMENTATION_PATH',
        severity: 'ERROR',
        componentId: d.id,
        message: err instanceof Error ? err.message : 'Unsafe implementationPath.',
      });
    }
  }

  // License & Phase 02.5 fail-closed governance
  if (
    d.license.status === 'BLOCKED_INELIGIBLE' &&
    d.availabilityStatus !== 'FUTURE_CANDIDATE' &&
    d.availabilityStatus !== 'ABSTRACT_PATTERN'
  ) {
    issues.push({
      code: 'BLOCKED_LICENSE_EXPOSED',
      severity: 'ERROR',
      componentId: d.id,
      message: `Descriptor with BLOCKED_INELIGIBLE license cannot claim '${d.availabilityStatus}'.`,
    });
  }
  if (
    d.sourceProvenance.originType === 'uiforge-original' &&
    d.sourceProvenance.repositoryUrl &&
    !d.sourceProvenance.repositoryUrl.includes('UIForge')
  ) {
    issues.push({
      code: 'FABRICATED_ORIGIN_PROVENANCE',
      severity: 'ERROR',
      componentId: d.id,
      message: `uiforge-original provenance must not cite external repository '${d.sourceProvenance.repositoryUrl}'.`,
    });
  }
  if (
    d.license.status === 'OWNED_ORIGINAL' &&
    d.sourceProvenance.originType === 'phase-02.4-reference'
  ) {
    issues.push({
      code: 'FABRICATED_LICENSE_CLAIM',
      severity: 'ERROR',
      componentId: d.id,
      message: 'External Phase 02.4 reference cannot be labeled OWNED_ORIGINAL.',
    });
  }
  if (
    d.sourceProvenance.candidateId &&
    isExternalCandidateBlocked(d.sourceProvenance.candidateId)
  ) {
    issues.push({
      code: 'BLOCKED_EXTERNAL_CANDIDATE',
      severity: 'ERROR',
      componentId: d.id,
      message: `Blocked Phase 02.5 Tier 5 candidate '${d.sourceProvenance.candidateId}' cannot be registered as an approved component.`,
    });
  }
  for (const [label, val] of [
    ['sourceProvenance.sourceRegistryId', d.sourceProvenance.sourceRegistryId],
    ['sourceProvenance.repositoryUrl', d.sourceProvenance.repositoryUrl],
  ] as const) {
    if (!val) continue;
    const blockedMatch = findBlockedExternalMatch(val);
    if (blockedMatch) {
      issues.push({
        code: 'BLOCKED_EXTERNAL_CANDIDATE',
        severity: 'ERROR',
        componentId: d.id,
        message: `${label} '${val}' matches blocked Phase 02.5 Tier 5 candidate '${blockedMatch.candidateId}' (${blockedMatch.name}).`,
      });
    }
  }
  for (const refId of d.externalReferenceIds ?? []) {
    if (isExternalCandidateBlocked(refId)) {
      issues.push({
        code: 'BLOCKED_EXTERNAL_REFERENCE',
        severity: 'ERROR',
        componentId: d.id,
        message: `Blocked Phase 02.5 Tier 5 reference '${refId}' must never appear in component descriptors.`,
      });
    } else if (!APPROVED_EXTERNAL_REFERENCE_MAP.has(refId)) {
      warnings.push({
        code: 'UNKNOWN_EXTERNAL_REFERENCE',
        severity: 'WARNING',
        componentId: d.id,
        message: `External reference '${refId}' is not in the curated Phase 02.4 reference snapshot.`,
      });
    }
  }
  for (const dep of d.runtimeDependencies) {
    if (
      (dep.candidateId && isExternalCandidateBlocked(dep.candidateId)) ||
      findBlockedExternalMatch(dep.packageName)
    ) {
      issues.push({
        code: 'BLOCKED_RUNTIME_DEPENDENCY',
        severity: 'ERROR',
        componentId: d.id,
        message: `Runtime dependency '${dep.packageName}' references blocked Phase 02.5 candidate${dep.candidateId ? ` '${dep.candidateId}'` : ''}.`,
      });
    }
  }

  // Contradictory framework compatibility check (duplicate framework with conflicting status)
  const fwStatus = new Map<string, string>();
  for (const fw of d.frameworkSupport) {
    const key = fw.framework.trim().toLowerCase();
    const prev = fwStatus.get(key);
    if (prev && prev !== fw.status) {
      issues.push({
        code: 'CONTRADICTORY_FRAMEWORK_SUPPORT',
        severity: 'ERROR',
        componentId: d.id,
        message: `Framework '${fw.framework}' declares contradictory statuses ('${prev}' vs '${fw.status}').`,
      });
    }
    fwStatus.set(key, fw.status);
  }

  // Self-composition, duplicate relation, and contradictory relation guards
  const seenRelPairs = new Set<string>();
  const relsByTarget = new Map<string, Set<string>>();
  const structuralRelNames = new Set(['contains', 'optional-child', 'uses-primitive', 'wraps']);
  for (const rel of d.compositionRelations) {
    if (rel.targetId === d.id && rel.relation !== 'optional-child') {
      issues.push({
        code: 'SELF_COMPOSITION_CYCLE',
        severity: 'ERROR',
        componentId: d.id,
        message: `Descriptor '${d.id}' cannot compose itself with relation '${rel.relation}'.`,
      });
    }
    const pairKey = `${rel.targetId}::${rel.relation}`;
    if (seenRelPairs.has(pairKey)) {
      issues.push({
        code: 'DUPLICATE_COMPOSITION_RELATION',
        severity: 'ERROR',
        componentId: d.id,
        message: `Duplicate composition relation '${rel.relation}' targeting '${rel.targetId}'.`,
      });
    }
    seenRelPairs.add(pairKey);
    const tSet = relsByTarget.get(rel.targetId) ?? new Set<string>();
    tSet.add(rel.relation);
    relsByTarget.set(rel.targetId, tSet);
  }
  for (const [targetId, relSet] of relsByTarget.entries()) {
    if (relSet.has('alternative-to') && [...relSet].some((r) => structuralRelNames.has(r))) {
      issues.push({
        code: 'CONTRADICTORY_COMPOSITION_RELATION',
        severity: 'ERROR',
        componentId: d.id,
        message: `Target '${targetId}' cannot simultaneously be a structural child/primitive and 'alternative-to' on '${d.id}'.`,
      });
    }
  }

  // Modal/interactive runtime verification reminder
  if (d.accessibility.requiresRuntimeVerification.length === 0) {
    issues.push({
      code: 'MISSING_RUNTIME_VERIFICATION_BOUNDARY',
      severity: 'ERROR',
      componentId: d.id,
      message: 'Accessibility spec must explicitly list properties requiring runtime verification.',
    });
  }

  // Phase 10.2 17-dimension metadata invariants
  validateMetadataProfile(d, issues, expectedPrefix);

  if (issues.length > 0) {
    return { valid: false, issues };
  }
  return { valid: true, descriptor: d, warnings };
}

/**
 * Validates registry-wide invariants: all 16 mandatory categories non-empty (when required),
 * unique IDs, duplicate semantic entry detection, alias collisions, valid composition targets,
 * and bounded DFS cycle detection.
 */
export function validateRegistryIntegrity(
  descriptors: ReadonlyArray<ComponentDescriptor>,
  externalRefs: ReadonlyArray<ComponentExternalReference>,
  options: { requireAllCategories?: boolean } = {},
): RegistryValidationReport {
  const requireAll = options.requireAllCategories ?? true;
  const issues: RegistryValidationIssue[] = [];
  const byId = new Map<string, ComponentDescriptor>();
  const semanticSignatures = new Map<string, string>();
  const aliasOwners = new Map<string, string[]>();
  const counts: Record<ComponentCategoryId, number> = Object.fromEntries(
    CANONICAL_CATEGORY_IDS.map((c) => [c, 0]),
  ) as Record<ComponentCategoryId, number>;

  for (const raw of descriptors) {
    const res = validateComponentDescriptor(raw);
    if (!res.valid) {
      issues.push(...res.issues);
      continue;
    }
    issues.push(...res.warnings);
    const d = res.descriptor;

    if (byId.has(d.id)) {
      issues.push({
        code: 'DUPLICATE_COMPONENT_ID',
        severity: 'ERROR',
        componentId: d.id,
        message: `Duplicate component ID '${d.id}' detected in registry.`,
      });
      continue;
    }
    byId.set(d.id, d);
    counts[d.primaryCategory]++;

    // Duplicate semantic entry check (same category + normalized name)
    const sig = `${d.primaryCategory}::${normalizeTextToken(d.name)}`;
    const prevId = semanticSignatures.get(sig);
    if (prevId) {
      issues.push({
        code: 'DUPLICATE_SEMANTIC_ENTRY',
        severity: 'ERROR',
        componentId: d.id,
        message: `Semantic duplicate detected: '${d.id}' and '${prevId}' share name '${d.name}' in category '${d.primaryCategory}'.`,
      });
    } else {
      semanticSignatures.set(sig, d.id);
    }

    for (const alias of d.aliases) {
      const norm = normalizeTextToken(alias);
      if (!norm) continue;
      const list = aliasOwners.get(norm) ?? [];
      list.push(d.id);
      aliasOwners.set(norm, list);
    }
  }

  for (const [alias, owners] of aliasOwners.entries()) {
    if (owners.length > 1) {
      issues.push({
        code: 'SHARED_ALIAS_AMBIGUITY',
        severity: 'WARNING',
        message: `Alias '${alias}' maps to multiple descriptors: ${owners.join(', ')}.`,
      });
    }
  }

  if (requireAll) {
    for (const cat of CANONICAL_CATEGORY_IDS) {
      if (counts[cat] === 0) {
        issues.push({
          code: 'MISSING_MANDATORY_CATEGORY',
          severity: 'ERROR',
          message: `Mandatory component category '${cat}' has zero descriptors.`,
        });
      }
    }
  }

  // Validate composition targets & detect directed cycles on structural relations
  const structuralRelations = new Set(['contains', 'optional-child', 'uses-primitive', 'wraps']);
  for (const d of byId.values()) {
    for (const rel of d.compositionRelations) {
      if (!byId.has(rel.targetId)) {
        issues.push({
          code: 'BROKEN_COMPOSITION_REF',
          severity: 'ERROR',
          componentId: d.id,
          message: `Composition relation '${rel.relation}' references unknown target '${rel.targetId}'.`,
        });
      }
    }
  }

  const visitState = new Map<string, 0 | 1 | 2>();
  const dfs = (id: string, stack: string[], depth: number): void => {
    if (depth > MAX_RECURSION_DEPTH) {
      issues.push({
        code: 'COMPOSITION_DEPTH_EXCEEDED',
        severity: 'ERROR',
        componentId: id,
        message: `Composition depth exceeded safe limit (${MAX_RECURSION_DEPTH}) along ${stack.join(' -> ')}.`,
      });
      return;
    }
    visitState.set(id, 1);
    const node = byId.get(id);
    if (node) {
      for (const rel of node.compositionRelations) {
        if (!structuralRelations.has(rel.relation)) continue;
        if (!byId.has(rel.targetId)) continue;
        const st = visitState.get(rel.targetId) ?? 0;
        if (st === 1) {
          issues.push({
            code: 'COMPOSITION_CYCLE',
            severity: 'ERROR',
            componentId: id,
            message: `Circular composition detected: ${[...stack, rel.targetId].join(' -> ')}.`,
          });
        } else if (st === 0) {
          dfs(rel.targetId, [...stack, rel.targetId], depth + 1);
        }
      }
    }
    visitState.set(id, 2);
  };
  for (const id of [...byId.keys()].sort((a, b) => a.localeCompare(b))) {
    if ((visitState.get(id) ?? 0) === 0) dfs(id, [id], 0);
  }

  const hasErrors = issues.some((i) => i.severity === 'ERROR');
  if (hasErrors) {
    return { valid: false, issues };
  }

  const sortedDescriptors = [...byId.values()].sort((a, b) => a.id.localeCompare(b.id));
  const approvedRefs = externalRefs.filter((r) => r.registryEligibility === 'approved');
  const blockedRefs = externalRefs.filter((r) => r.registryEligibility === 'blocked');
  const body = {
    $schema: 'https://schemas.uiforge.dev/v1/component-registry.json' as const,
    registryVersion: '1.0.0' as const,
    totalDescriptors: sortedDescriptors.length,
    categoriesCovered: [...CANONICAL_CATEGORY_IDS],
    categoryCounts: counts,
    crossCategoryCount: sortedDescriptors.filter((d) => d.secondaryCategories.length > 0).length,
    approvedExternalReferenceCount: approvedRefs.length,
    blockedExternalCandidateCount: blockedRefs.length,
    limitations: [
      'Taxonomy and metadata descriptors only; no executable UI component source code is bundled or emitted.',
      'External references record installedInWorkspace: false and do not imply local availability.',
      'Accessibility metadata requires rendered DOM, keyboard, screen-reader, and visual contrast verification at runtime.',
      'SHA-256 registryHash provides deterministic tamper-evidence only, not cryptographic authentication.',
    ],
  };
  const registryHash = sha256({
    ...body,
    descriptorDigests: sortedDescriptors.map((d) => ({ id: d.id, h: sha256(d) })),
  });
  return {
    valid: true,
    issues,
    snapshot: {
      ...body,
      registryId: `REG-${registryHash.slice(0, 12).toUpperCase()}`,
      registryHash,
    },
  };
}

export function throwIfInvalidDescriptor(raw: unknown): ComponentDescriptor {
  const res = validateComponentDescriptor(raw);
  if (!res.valid) {
    throw new UIForgeError({
      code: res.issues.some((i) => i.code.includes('BLOCKED') || i.code.includes('UNSAFE'))
        ? ErrorCode.ERR_SECURITY_TOKEN_TAMPERED
        : ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
      category: res.issues.some((i) => i.code.includes('BLOCKED') || i.code.includes('UNSAFE'))
        ? ErrorCategory.SECURITY
        : ErrorCategory.VALIDATION,
      message: `Invalid component descriptor: ${res.issues.map((i) => `[${i.code}] ${i.message}`).join('; ')}`,
      remediationHint:
        'Fix schema, ID prefix, semantic token dependency, availability, or Phase 02.5 provenance errors before registering.',
    });
  }
  return res.descriptor;
}
