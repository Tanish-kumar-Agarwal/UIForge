import type {
  ComponentIngestionRecord,
  RegistryCacheScope,
  UpdateClassification,
  UpdateDetectionResult,
} from '@uiforge/contracts';
import { deepFreeze } from '../shared/security.js';
import { INVALIDATION_SCOPES_BY_TRIGGER } from './cache.js';

export interface ObservedCandidateUpdate {
  record: ComponentIngestionRecord;
  upstreamChecked: boolean;
  offlineMode: boolean;
  sourceUnavailable?: boolean;
  upstreamUnknown?: boolean;
}

/**
 * Explicit, offline-safe update detector (PH10.6-10).
 * Never polls in the background and never auto-replaces an approved revision.
 */
export function detectComponentUpdate(
  current: ComponentIngestionRecord,
  observed: ObservedCandidateUpdate,
): UpdateDetectionResult {
  if (observed.sourceUnavailable) {
    return deepFreeze({
      implementationId: current.implementationId,
      previousRevisionId: current.revision.revisionId,
      classification: 'SOURCE_UNAVAILABLE',
      changedFiles: [],
      changedDimensions: [],
      invalidatedCacheScopes: [],
      breakingReasons: [],
      requiresReVerification: false,
      upstreamChecked: observed.upstreamChecked,
      offlineMode: observed.offlineMode,
      summary: 'Authorized source unavailable; preserving last known-good revision.',
    }) as UpdateDetectionResult;
  }

  if (observed.upstreamUnknown) {
    return deepFreeze({
      implementationId: current.implementationId,
      previousRevisionId: current.revision.revisionId,
      classification: 'UNKNOWN_UPSTREAM',
      changedFiles: [],
      changedDimensions: [],
      invalidatedCacheScopes: [],
      breakingReasons: [],
      requiresReVerification: false,
      upstreamChecked: false,
      offlineMode: observed.offlineMode,
      summary:
        'Offline/unverified upstream state: UIForge does NOT claim the component is up to date without checking an authorized source snapshot.',
    }) as UpdateDetectionResult;
  }

  const next = observed.record;
  const changedFiles: string[] = [];
  const changedDimensions: string[] = [];
  const breakingReasons: string[] = [];
  const invalidated = new Set<RegistryCacheScope>();

  const prevFiles = new Map(current.files.map((f) => [f.relativePath, f.sha256]));
  const nextFiles = new Map(next.files.map((f) => [f.relativePath, f.sha256]));
  for (const [p, h] of prevFiles.entries()) {
    if (nextFiles.get(p) !== h) changedFiles.push(p);
  }
  for (const p of nextFiles.keys()) {
    if (!prevFiles.has(p)) changedFiles.push(p);
  }
  changedFiles.sort();

  const sourceChanged =
    changedFiles.length > 0 || current.revision.contentDigest !== next.revision.contentDigest;
  if (sourceChanged) {
    changedDimensions.push('source');
    for (const s of INVALIDATION_SCOPES_BY_TRIGGER['source-changed']) invalidated.add(s);
  }

  const licenseChanged =
    current.licenseEvaluation.spdxExpression !== next.licenseEvaluation.spdxExpression ||
    current.licenseEvaluation.disposition !== next.licenseEvaluation.disposition ||
    current.licenseEvaluation.policyVersion !== next.licenseEvaluation.policyVersion;
  if (licenseChanged) {
    changedDimensions.push('license');
    for (const s of INVALIDATION_SCOPES_BY_TRIGGER['license-policy-changed']) invalidated.add(s);
  }

  const securityChanged =
    next.licenseEvaluation.quarantineMatchedCandidateId !==
      current.licenseEvaluation.quarantineMatchedCandidateId ||
    next.dependencyValidation.quarantinedPackages.length >
      current.dependencyValidation.quarantinedPackages.length ||
    (current.lifecycleState !== 'QUARANTINED' && next.lifecycleState === 'QUARANTINED');
  if (securityChanged) {
    changedDimensions.push('security-restriction');
    for (const s of INVALIDATION_SCOPES_BY_TRIGGER['manual-invalidation']) invalidated.add(s);
  }

  const depsChanged =
    current.dependencyValidation.dependencyFingerprint !==
    next.dependencyValidation.dependencyFingerprint;
  if (depsChanged) {
    changedDimensions.push('dependencies');
    for (const s of INVALIDATION_SCOPES_BY_TRIGGER['dependencies-changed']) invalidated.add(s);
  }

  const policyChanged =
    current.revision.verificationPolicyVersion !== next.revision.verificationPolicyVersion;
  if (policyChanged) {
    changedDimensions.push('verification-policy');
    for (const s of INVALIDATION_SCOPES_BY_TRIGGER['verification-policy-changed']) {
      invalidated.add(s);
    }
  }

  // Detect potentially breaking prop/export removals or newly required props
  const prevExports = new Set([
    ...(current.extractedMetadata.defaultExport ? ['default'] : []),
    ...current.extractedMetadata.namedExports,
  ]);
  const nextExports = new Set([
    ...(next.extractedMetadata.defaultExport ? ['default'] : []),
    ...next.extractedMetadata.namedExports,
  ]);
  for (const exp of prevExports) {
    if (!nextExports.has(exp)) {
      breakingReasons.push(`Removed export '${exp}'.`);
    }
  }
  const prevProps = new Map(current.extractedMetadata.props.map((p) => [p.name, p]));
  const nextProps = new Map(next.extractedMetadata.props.map((p) => [p.name, p]));
  for (const [name, prevProp] of prevProps.entries()) {
    const np = nextProps.get(name);
    if (!np) {
      breakingReasons.push(`Removed prop '${name}'.`);
    } else if (prevProp.typeText !== np.typeText) {
      breakingReasons.push(
        `Changed prop '${name}' type: '${prevProp.typeText}' -> '${np.typeText}'.`,
      );
    }
  }
  for (const [name, nextProp] of nextProps.entries()) {
    const pp = prevProps.get(name);
    if (!pp && nextProp.required) {
      breakingReasons.push(`Added newly required prop '${name}'.`);
    } else if (pp && !pp.required && nextProp.required) {
      breakingReasons.push(`Optional prop '${name}' became required.`);
    }
  }

  const metadataOnlyChange =
    !sourceChanged &&
    !licenseChanged &&
    !securityChanged &&
    !depsChanged &&
    !policyChanged &&
    (current.componentName !== next.componentName ||
      current.revision.metadataRevision !== next.revision.metadataRevision);
  if (metadataOnlyChange) changedDimensions.push('metadata');

  let classification: UpdateClassification;
  let requiresReVerification = false;
  if (securityChanged) {
    classification = 'SECURITY_RESTRICTION_CHANGE';
    requiresReVerification = true;
  } else if (licenseChanged) {
    classification = 'LICENSE_CHANGE';
    requiresReVerification = true;
  } else if (breakingReasons.length > 0) {
    classification = 'POTENTIALLY_BREAKING';
    requiresReVerification = true;
  } else if (depsChanged) {
    classification = 'DEPENDENCY_CHANGE';
    requiresReVerification = true;
  } else if (policyChanged) {
    classification = 'VERIFICATION_REQUIRED';
    requiresReVerification = true;
  } else if (sourceChanged) {
    classification = 'COMPATIBLE_UPDATE';
    requiresReVerification = true;
  } else if (metadataOnlyChange) {
    classification = 'METADATA_ONLY';
    requiresReVerification = false;
  } else {
    classification = 'NO_CHANGE';
    requiresReVerification = false;
  }

  return deepFreeze({
    implementationId: current.implementationId,
    previousRevisionId: current.revision.revisionId,
    observedRevisionId: next.revision.revisionId,
    classification,
    changedFiles,
    changedDimensions,
    invalidatedCacheScopes: [...invalidated].sort(),
    breakingReasons,
    requiresReVerification,
    upstreamChecked: observed.upstreamChecked,
    offlineMode: observed.offlineMode,
    summary:
      classification === 'NO_CHANGE'
        ? 'No source, dependency, license, or policy changes detected.'
        : `Detected ${classification} across [${changedDimensions.join(', ')}]; ${requiresReVerification ? 'candidate revision requires re-verification before publication.' : 'metadata-only difference.'}`,
  }) as UpdateDetectionResult;
}
