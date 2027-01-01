import {
  ComponentIngestionRecordSchema,
  ErrorCategory,
  ErrorCode,
  UIForgeError,
  type ComponentArtifactKind,
  type ComponentId,
  type ComponentIngestionRecord,
  type ComponentLifecycleState,
  type DuplicateClassification,
  type IngestionFileEntry,
  type IngestionSourceType,
  type ScreenshotArtifactRecord,
} from '@uiforge/contracts';
import { assertNoDangerousKeys, deepFreeze, sha256 } from '../shared/security.js';
import {
  validateComponentDependencies,
  type DependencyValidationInput,
} from './dependency-validator.js';
import {
  detectMetadataContradictions,
  extractMetadataWithoutTsCompiler,
  type AstParserPort,
} from './extractor.js';
import {
  DEFAULT_LICENSE_POLICY,
  evaluateLicenseAndAttribution,
  type LicensePolicyConfig,
} from './license-governance.js';
import {
  detectUntrustedConfigFiles,
  detectUntrustedLifecycleScripts,
  validateAndNormalizeIngestionFiles,
  type IngestionLimits,
  type RawIngestionFile,
} from './source-security.js';
import {
  computeBundleContentDigest,
  computeDeterministicImplementationId,
  createSourceRevisionRecord,
} from './versioning.js';

export interface ShadcnRegistryItemManifest {
  name: string;
  type: string;
  title?: string;
  description?: string;
  dependencies?: string[];
  devDependencies?: string[];
  registryDependencies?: string[];
  files: Array<{
    path: string;
    content?: string;
    type: string;
    target?: string;
  }>;
  meta?: Record<string, unknown>;
}

/**
 * Parses and validates an authorized shadcn-style registry-item JSON manifest
 * (`OS-COMP-01` / ADR-006 compatibility) without executing any code or fetching remote URLs.
 */
export function parseShadcnRegistryManifest(raw: unknown): {
  componentName: string;
  dependencies: Record<string, string>;
  devDependencies: Record<string, string>;
  filePaths: string[];
  inlineFiles: RawIngestionFile[];
} {
  assertNoDangerousKeys(raw, 'shadcnManifest');
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new UIForgeError({
      code: ErrorCode.ERR_AST_MANIFEST_CORRUPT,
      category: ErrorCategory.VALIDATION,
      message: 'shadcn registry manifest must be a JSON object.',
      remediationHint: 'Supply a valid registry-item JSON object with name and files[].',
    });
  }
  const obj = raw as Record<string, unknown>;
  const name = typeof obj['name'] === 'string' ? obj['name'].trim() : '';
  if (!name || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,119}$/.test(name)) {
    throw new UIForgeError({
      code: ErrorCode.ERR_AST_MANIFEST_CORRUPT,
      category: ErrorCategory.VALIDATION,
      message: `Invalid shadcn manifest name '${name}'.`,
      remediationHint: 'Provide an alphanumeric component name.',
    });
  }
  const rawFiles = obj['files'];
  if (!Array.isArray(rawFiles) || rawFiles.length === 0) {
    throw new UIForgeError({
      code: ErrorCode.ERR_AST_MANIFEST_CORRUPT,
      category: ErrorCategory.VALIDATION,
      message: 'shadcn manifest must declare a non-empty files[] array.',
      remediationHint: 'Include at least one file object with path.',
    });
  }
  const filePaths: string[] = [];
  const inlineFiles: RawIngestionFile[] = [];
  for (const entry of rawFiles) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      throw new UIForgeError({
        code: ErrorCode.ERR_AST_MANIFEST_CORRUPT,
        category: ErrorCategory.VALIDATION,
        message: 'shadcn manifest files[] entries must be objects.',
        remediationHint: 'Fix malformed files[] entry.',
      });
    }
    const f = entry as Record<string, unknown>;
    const fp = typeof f['path'] === 'string' ? f['path'].trim() : '';
    if (!fp) {
      throw new UIForgeError({
        code: ErrorCode.ERR_AST_MANIFEST_CORRUPT,
        category: ErrorCategory.VALIDATION,
        message: 'shadcn manifest file entry is missing path.',
        remediationHint: 'Specify relative POSIX path for every file.',
      });
    }
    filePaths.push(fp);
    if (typeof f['content'] === 'string') {
      inlineFiles.push({ relativePath: fp, content: f['content'] });
    }
  }
  const toMap = (arr: unknown): Record<string, string> => {
    const out: Record<string, string> = {};
    if (!Array.isArray(arr)) return out;
    for (const item of arr) {
      if (typeof item !== 'string' || !item.trim()) continue;
      const spec = item.trim();
      const atIdx = spec.startsWith('@') ? spec.indexOf('@', 1) : spec.indexOf('@');
      if (atIdx > 0) {
        out[spec.slice(0, atIdx)] = spec.slice(atIdx + 1) || '*';
      } else {
        out[spec] = '*';
      }
    }
    return out;
  };
  return {
    componentName: name,
    dependencies: toMap(obj['dependencies']),
    devDependencies: toMap(obj['devDependencies']),
    filePaths,
    inlineFiles,
  };
}

export interface IngestComponentRequest {
  componentName: string;
  canonicalComponentId?: ComponentId;
  artifactKind: ComponentArtifactKind;
  sourceId: string;
  sourceType: IngestionSourceType;
  sourceLocation: string;
  repositoryUrl?: string;
  candidateId?: string;
  packageName?: string;
  entryFile: string;
  framework: string;
  variantTag?: string;
  packageVersion?: string;
  repositoryCommitSha?: string;
  pinnedArtifactRef?: string;
  metadataRevision?: string;
  isOwnedOriginal?: boolean;
  isExternalSource?: boolean;
  declaredSpdxExpression: string;
  packageLicense?: string;
  consumptionMode: ComponentIngestionRecord['attributionLedger'][number]['consumptionMode'];
  copyrightNotices?: ReadonlyArray<string>;
  manifestReferences?: ReadonlyArray<string>;
  files: ReadonlyArray<RawIngestionFile>;
  proposedMetadata?: {
    componentName?: string;
    framework?: string;
    requiredProps?: ReadonlyArray<string>;
    zeroDependenciesClaim?: boolean;
    serverSafeClaim?: boolean;
  };
  declaredDependencies?: Readonly<Record<string, string>>;
  declaredDevDependencies?: Readonly<Record<string, string>>;
  declaredPeerDependencies?: Readonly<Record<string, string>>;
  declaredOptionalDependencies?: Readonly<Record<string, string>>;
  installedVersions?: Readonly<Record<string, string>>;
  lockfileVersions?: Readonly<Record<string, string>>;
  lockfileFingerprint?: string;
  existingProjectDeps?: Readonly<Record<string, string>>;
  prohibitedPackages?: ReadonlyArray<string>;
  allowedPackages?: ReadonlyArray<string>;
  approvedPlanPackages?: ReadonlyArray<string>;
  allowRestrictedOptional?: boolean;
  allowExternalNetwork?: boolean;
  requiredChildDependencies?: ReadonlyArray<string>;
  reservedFontNamePreserved?: boolean;
  mplDevOnly?: boolean;
  offlineMode?: boolean;
  advisoryFindings?: DependencyValidationInput['advisoryFindings'];
  environmentFingerprint?: string;
  limits?: Partial<IngestionLimits>;
  licensePolicy?: LicensePolicyConfig;
  astParser?: AstParserPort;
  screenshots?: ReadonlyArray<ScreenshotArtifactRecord>;
  ingestionTimestamp?: string;
}

export function classifyDuplicateIngestion(
  existing: ReadonlyArray<ComponentIngestionRecord>,
  candidate: {
    implementationId: string;
    componentName: string;
    sourceId: string;
    framework: string;
    variantTag: string;
    sourceType: IngestionSourceType;
    revisionId: string;
    contentDigest: string;
  },
): DuplicateClassification {
  const sameImpl = existing.filter((r) => r.implementationId === candidate.implementationId);
  if (sameImpl.length > 0) {
    if (
      sameImpl.some(
        (r) =>
          r.revision.revisionId === candidate.revisionId &&
          r.revision.contentDigest === candidate.contentDigest,
      )
    ) {
      return 'EXACT_SAME_REVISION';
    }
    return 'NEWER_REVISION';
  }
  const sameName = existing.filter(
    (r) => r.componentName.trim().toLowerCase() === candidate.componentName.trim().toLowerCase(),
  );
  if (sameName.length === 0) return 'UNIQUE_NEW';
  if (
    sameName.some(
      (r) =>
        r.sourceId === candidate.sourceId &&
        r.framework.toLowerCase() !== candidate.framework.toLowerCase(),
    )
  ) {
    return 'DIFFERENT_FRAMEWORK';
  }
  if (
    sameName.some(
      (r) =>
        r.sourceId === candidate.sourceId &&
        r.variantTag.toLowerCase() !== candidate.variantTag.toLowerCase(),
    )
  ) {
    return 'DIFFERENT_VARIANT';
  }
  if (
    candidate.sourceType === 'PROJECT_COMPONENT' &&
    sameName.some((r) => r.revision.contentDigest === candidate.contentDigest)
  ) {
    return 'REUSED_LOCAL_IMPLEMENTATION';
  }
  return 'SAME_NAME_DIFFERENT_SOURCE';
}

/**
 * Executes the Phase 10.6 safe ingestion pipeline (PH10.6-01 through PH10.6-05):
 * bounded validation -> static non-executing AST extraction -> license & attribution ledger
 * -> immutable revision pinning -> dependency parity & governance checks.
 *
 * Notice: an ingested component NEVER receives VERIFIED or ELIGIBLE_FOR_ADOPTION here;
 * mandatory Phase 10.7 verification gates must execute separately.
 */
export function ingestComponentImplementation(
  req: IngestComponentRequest,
  existingRecords: ReadonlyArray<ComponentIngestionRecord> = [],
): ComponentIngestionRecord {
  assertNoDangerousKeys(req, 'ingestComponentRequest');
  if (!/^SRC-[A-Z0-9-]+$/.test(req.sourceId)) {
    throw new UIForgeError({
      code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
      category: ErrorCategory.VALIDATION,
      message: `Invalid sourceId '${req.sourceId}'. Must match ^SRC-[A-Z0-9-]+$.`,
      remediationHint: 'Provide a stable deterministic source identifier.',
    });
  }

  // 1. Bounded file validation (zero execution, zero symlink escape, zero reserved names)
  const files = validateAndNormalizeIngestionFiles(req.files, req.entryFile, req.limits);
  const flaggedConfigs = detectUntrustedConfigFiles(files);

  // Inspect package.json (if present in bundle) for untrusted lifecycle scripts & declared deps
  let bundleDeps: Record<string, string> = {};
  let bundleDevDeps: Record<string, string> = {};
  let bundlePeerDeps: Record<string, string> = {};
  let bundleOptDeps: Record<string, string> = {};
  let bundleLicense: string | undefined = req.packageLicense;
  const flaggedScripts: string[] = [];

  const pkgFile = files.find((f) => f.relativePath.toLowerCase() === 'package.json');
  if (pkgFile) {
    const pkgText = pkgFile.bytes.toString('utf8');
    flaggedScripts.push(...detectUntrustedLifecycleScripts(pkgText));
    const parsedPkg = JSON.parse(pkgText) as Record<string, unknown>;
    if (!bundleLicense && typeof parsedPkg['license'] === 'string') {
      bundleLicense = parsedPkg['license'];
    }
    const readDeps = (key: string): Record<string, string> => {
      const obj = parsedPkg[key];
      if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return {};
      const res: Record<string, string> = {};
      for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
        if (typeof v === 'string') res[k] = v;
      }
      return res;
    };
    bundleDeps = readDeps('dependencies');
    bundleDevDeps = readDeps('devDependencies');
    bundlePeerDeps = readDeps('peerDependencies');
    bundleOptDeps = readDeps('optionalDependencies');
  }

  const declaredDeps = { ...bundleDeps, ...(req.declaredDependencies ?? {}) };
  const declaredDevDeps = { ...bundleDevDeps, ...(req.declaredDevDependencies ?? {}) };
  const declaredPeerDeps = { ...bundlePeerDeps, ...(req.declaredPeerDependencies ?? {}) };
  const declaredOptDeps = { ...bundleOptDeps, ...(req.declaredOptionalDependencies ?? {}) };

  const variantTag = req.variantTag?.trim() || 'default';
  const implementationId = computeDeterministicImplementationId({
    sourceId: req.sourceId,
    componentName: req.componentName,
    framework: req.framework,
    variantTag,
  });

  // 2. Non-executing AST metadata extraction (real TS Compiler API when injected!)
  const parser = req.astParser;
  const rawExtracted = parser
    ? parser.extractFromFiles({
        entryFile: req.entryFile,
        files,
        frameworkHint: req.framework,
      })
    : extractMetadataWithoutTsCompiler({
        entryFile: req.entryFile,
        files,
        frameworkHint: req.framework,
      });

  const contradictions = detectMetadataContradictions(rawExtracted, req.proposedMetadata);
  const extractedMetadata = deepFreeze({
    ...rawExtracted,
    contradictions,
    originBreakdown: {
      ...rawExtracted.originBreakdown,
      CONTRADICTORY: contradictions.length,
    },
  });

  // 3. Enforceable license & surviving attribution ledger
  const sourceRevLabel = req.repositoryCommitSha ?? req.packageVersion ?? 'UNPINNED';
  const policy = req.licensePolicy ?? DEFAULT_LICENSE_POLICY;
  const licenseEvaluation = evaluateLicenseAndAttribution({
    implementationId,
    canonicalComponentId: req.canonicalComponentId,
    sourceId: req.sourceId,
    sourceName: req.componentName,
    sourceRevision: sourceRevLabel,
    repositoryUrl: req.repositoryUrl,
    candidateId: req.candidateId,
    packageName: req.packageName,
    isOwnedOriginal: req.isOwnedOriginal ?? false,
    isExternalSource: req.isExternalSource ?? true,
    declaredSpdxExpression: req.declaredSpdxExpression,
    packageLicense: bundleLicense,
    consumptionMode: req.consumptionMode,
    copyrightNotices: req.copyrightNotices,
    manifestReferences: req.manifestReferences,
    importSpecifiers: extractedMetadata.imports.map((i) => i.specifier),
    files,
    policy,
    allowRestrictedOptional: req.allowRestrictedOptional,
    reservedFontNamePreserved: req.reservedFontNamePreserved,
    mplDevOnly: req.mplDevOnly,
  });

  // 4. Source-aware dependency validation
  const dependencyValidation = validateComponentDependencies({
    files,
    extracted: extractedMetadata,
    declaredDependencies: declaredDeps,
    declaredDevDependencies: declaredDevDeps,
    declaredPeerDependencies: declaredPeerDeps,
    declaredOptionalDependencies: declaredOptDeps,
    installedVersions: req.installedVersions,
    lockfileVersions: req.lockfileVersions,
    lockfileFingerprint: req.lockfileFingerprint,
    prohibitedPackages: req.prohibitedPackages,
    allowedPackages: req.allowedPackages,
    allowRestrictedOptional: req.allowRestrictedOptional,
    allowExternalNetwork: req.allowExternalNetwork,
    approvedPlanPackages: req.approvedPlanPackages,
    framework: req.framework,
    existingProjectDeps: req.existingProjectDeps,
    advisoryFindings: req.advisoryFindings,
    offlineMode: req.offlineMode ?? true,
    requiredChildDependencies: req.requiredChildDependencies,
  });

  // 5. Immutable reproducible source revision record
  const envFp =
    req.environmentFingerprint ??
    sha256({ node: 'static-ingestion', parserId: extractedMetadata.parserId });
  const revision = createSourceRevisionRecord({
    implementationId,
    canonicalComponentId: req.canonicalComponentId,
    sourceId: req.sourceId,
    packageVersion: req.packageVersion,
    repositoryCommitSha: req.repositoryCommitSha,
    pinnedArtifactRef: req.pinnedArtifactRef,
    metadataRevision: req.metadataRevision ?? '1.0.0',
    licensePolicyVersion: policy.policyVersion,
    environmentFingerprint: envFp,
    dependencyFingerprint: dependencyValidation.dependencyFingerprint,
    lockfileFingerprint: req.lockfileFingerprint,
    files,
    observedAt: req.ingestionTimestamp,
  });

  const contentDigest = computeBundleContentDigest(files);
  const duplicateClassification = classifyDuplicateIngestion(existingRecords, {
    implementationId,
    componentName: req.componentName,
    sourceId: req.sourceId,
    framework: req.framework,
    variantTag,
    sourceType: req.sourceType,
    revisionId: revision.revisionId,
    contentDigest,
  });

  const eligibilityBlockers: string[] = [];
  if (flaggedConfigs.length > 0) {
    eligibilityBlockers.push(
      `Untrusted executable config file(s) detected and quarantined (never executed): [${flaggedConfigs.join(', ')}].`,
    );
  }
  if (flaggedScripts.length > 0) {
    eligibilityBlockers.push(
      `Untrusted package lifecycle scripts detected and never executed: [${flaggedScripts.join('; ')}].`,
    );
  }
  if (licenseEvaluation.quarantineMatchedCandidateId) {
    eligibilityBlockers.push(...licenseEvaluation.blockingReasons);
  } else if (licenseEvaluation.disposition === 'BLOCKED') {
    eligibilityBlockers.push(...licenseEvaluation.blockingReasons);
  } else if (
    licenseEvaluation.disposition === 'REFERENCE_ONLY' ||
    licenseEvaluation.disposition === 'APPROVAL_REQUIRED' ||
    licenseEvaluation.disposition === 'UNKNOWN'
  ) {
    eligibilityBlockers.push(...licenseEvaluation.blockingReasons);
  }
  if (!dependencyValidation.valid) {
    eligibilityBlockers.push(...dependencyValidation.blockingReasons);
  }
  if (!revision.isPinned) {
    eligibilityBlockers.push('Source revision must be pinned to an exact semver or commit SHA.');
  }
  if (extractedMetadata.status === 'FAILED' || extractedMetadata.status === 'UNSUPPORTED_FORMAT') {
    eligibilityBlockers.push(`Metadata extraction status is '${extractedMetadata.status}'.`);
  }
  if (contradictions.length > 0) {
    eligibilityBlockers.push(`Metadata contradictions detected: ${contradictions.join('; ')}`);
  }
  if (licenseEvaluation.attributionEntries.length === 0) {
    eligibilityBlockers.push('Mandatory attribution entry is missing.');
  }

  // Lifecycle assignment: ALWAYS fail-closed, NEVER eligible before Phase 10.7 verification!
  let lifecycleState: ComponentLifecycleState;
  if (
    licenseEvaluation.quarantineMatchedCandidateId ||
    dependencyValidation.quarantinedPackages.length > 0 ||
    flaggedScripts.length > 0 ||
    flaggedConfigs.length > 0
  ) {
    lifecycleState = 'QUARANTINED';
  } else if (
    licenseEvaluation.disposition === 'BLOCKED' ||
    licenseEvaluation.disposition === 'REFERENCE_ONLY'
  ) {
    lifecycleState = 'REJECTED';
  } else if (
    licenseEvaluation.disposition === 'APPROVAL_REQUIRED' ||
    licenseEvaluation.disposition === 'UNKNOWN' ||
    !revision.isPinned
  ) {
    lifecycleState = 'APPROVAL_REQUIRED';
  } else if (
    extractedMetadata.status === 'FAILED' ||
    extractedMetadata.status === 'UNSUPPORTED_FORMAT' ||
    extractedMetadata.status === 'PARTIAL_EXTRACTION'
  ) {
    lifecycleState = 'INCOMPLETE_EVIDENCE';
  } else if (!dependencyValidation.valid) {
    lifecycleState = 'VERIFICATION_FAILED';
  } else {
    lifecycleState = 'VERIFICATION_PENDING';
    eligibilityBlockers.push('Mandatory Phase 10.7 six-gate verification has not passed yet.');
  }

  const fileEntries: IngestionFileEntry[] = revision.files;
  const ingestionId = `ING-${sha256({
    implementationId,
    revisionId: revision.revisionId,
    contentDigest,
    lifecycleState,
  })
    .slice(0, 12)
    .toUpperCase()}`;

  const limitations = [
    ...extractedMetadata.limitations,
    'Ingestion validates static structure and governance only; it never executes source code or authorizes production readiness.',
    licenseEvaluation.legalCertificationDisclaimer,
  ];
  if (req.offlineMode !== false) {
    limitations.push(
      'Offline ingestion: upstream revision currency and live vulnerability advisories are unverified.',
    );
  }

  const record = ComponentIngestionRecordSchema.parse({
    ingestionId,
    implementationId,
    ...(req.canonicalComponentId ? { canonicalComponentId: req.canonicalComponentId } : {}),
    componentName: req.componentName,
    artifactKind: req.artifactKind,
    lifecycleState,
    sourceId: req.sourceId,
    sourceType: req.sourceType,
    sourceLocation: req.sourceLocation,
    ...(req.repositoryUrl ? { repositoryUrl: req.repositoryUrl } : {}),
    entryFile: req.entryFile,
    files: fileEntries,
    framework: req.framework,
    variantTag,
    duplicateClassification,
    revision,
    extractedMetadata,
    licenseEvaluation,
    dependencyValidation,
    attributionLedger: licenseEvaluation.attributionEntries,
    screenshots: [...(req.screenshots ?? [])],
    eligibleForAdoption: false,
    eligibilityBlockers: [...new Set(eligibilityBlockers)],
    ...(req.ingestionTimestamp ? { ingestionTimestamp: req.ingestionTimestamp } : {}),
    limitations: [...new Set(limitations)],
  });

  return deepFreeze(record) as ComponentIngestionRecord;
}
