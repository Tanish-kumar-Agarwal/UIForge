import type {
  ComponentAdoptionReadiness,
  ComponentDescriptor,
  DiscoveryQuery,
  DiscoveryResponsiveRequirement,
} from '@uiforge/contracts';
import {
  findBlockedExternalMatch,
  isExternalCandidateBlocked,
} from '../shared/external-ecosystem.js';
import { matchesDiscoveryToken, normalizeDiscoveryText } from './normalize.js';

export interface HardFilterResult {
  passed: boolean;
  eliminatedBy?: string;
  eliminatedReason?: string;
  dependencyStatus: ComponentAdoptionReadiness;
  frameworkCompatibilityNote: string;
}

export function checkResponsiveCapability(
  d: ComponentDescriptor,
  req: DiscoveryResponsiveRequirement,
): boolean {
  const m = d.metadata;
  if (!m) {
    const rb = d.responsiveBehavior.toLowerCase();
    switch (req) {
      case 'mobile':
      case 'narrow-container':
      case 'reflow':
        return rb.length > 0 && !rb.includes('unverified');
      case 'touch-friendly':
        return rb.includes('touch') || rb.includes('44');
      case 'adaptive-navigation':
        return d.primaryCategory === 'navigation' && rb.includes('drawer');
      case 'localized-scroll-2d':
        return rb.includes('scroll');
      default:
        return false;
    }
  }
  const r = m.responsive;
  if (r.verificationStatus === 'UNVERIFIED') return false;
  switch (req) {
    case 'mobile':
      return r.mobileBehavior.length > 0;
    case 'desktop':
      return true;
    case 'narrow-container':
      return r.narrowContainerAdaptation.length > 0 && r.reflowStrategy !== 'STATIC_FLOW'
        ? true
        : r.narrowContainerAdaptation.length > 0;
    case 'touch-friendly':
      return r.touchFriendly;
    case 'reflow':
      return (
        r.reflowStrategy === 'STACK' ||
        r.reflowStrategy === 'WRAP' ||
        r.reflowStrategy === 'FLUID_SCALE' ||
        r.reflowStrategy === 'COLLAPSE_TO_DRAWER'
      );
    case 'adaptive-navigation':
      return (
        (d.primaryCategory === 'navigation' || d.secondaryCategories.includes('navigation')) &&
        r.reflowStrategy === 'COLLAPSE_TO_DRAWER'
      );
    case 'rtl':
      return r.rtlSupport === 'DESIGNED_LOGICAL_PROPERTIES';
    case 'localized-scroll-2d':
      return r.reflowStrategy === 'LOCALIZED_SCROLL_2D';
    case 'data-heavy':
      return (
        d.primaryCategory === 'tables' ||
        d.primaryCategory === 'charts' ||
        d.primaryCategory === 'dashboards' ||
        r.reflowStrategy === 'LOCALIZED_SCROLL_2D'
      );
    case 'large-screen':
      return r.largeScreenSuitable;
  }
}

export function evaluateDependencyStatus(
  d: ComponentDescriptor,
  installedDeps: ReadonlySet<string>,
): {
  status: ComponentAdoptionReadiness;
  details: string;
  hasExternalDeps: boolean;
  requiresApproval: boolean;
} {
  const m = d.metadata;
  const reqDeps = m?.dependencyProfile.requiredDependencies ?? [];
  const optDeps = m?.dependencyProfile.optionalDependencies ?? [];
  const rawDeps = d.runtimeDependencies;

  if (reqDeps.length === 0 && optDeps.length === 0 && rawDeps.length === 0) {
    return {
      status: 'IMMEDIATELY_COMPATIBLE',
      details: 'Zero external runtime dependencies declared for this descriptor.',
      hasExternalDeps: false,
      requiresApproval: false,
    };
  }

  const missingReq = reqDeps.filter(
    (dep) =>
      dep.localAvailability !== 'INSTALLED' && !installedDeps.has(dep.packageName.toLowerCase()),
  );
  const missingOpt = optDeps.filter(
    (dep) =>
      dep.localAvailability !== 'INSTALLED' && !installedDeps.has(dep.packageName.toLowerCase()),
  );

  if (missingReq.length > 0) {
    return {
      status: 'APPROVAL_REQUIRED',
      details: `Requires uninstalled package(s): ${missingReq.map((x) => x.packageName).join(', ')}. Explicit approval required before installation.`,
      hasExternalDeps: true,
      requiresApproval: true,
    };
  }
  if (missingOpt.length > 0) {
    return {
      status: 'OPTIONAL_INSTALL_AVAILABLE',
      details: `Optional package(s) not installed locally: ${missingOpt.map((x) => x.packageName).join(', ')}. Core pattern remains usable without installing them.`,
      hasExternalDeps: true,
      requiresApproval: true,
    };
  }
  return {
    status: 'IMMEDIATELY_COMPATIBLE',
    details: 'All declared dependencies are locally installed in the supplied project context.',
    hasExternalDeps: reqDeps.length > 0 || optDeps.length > 0,
    requiresApproval: false,
  };
}

export function evaluateFrameworkCompatibility(
  d: ComponentDescriptor,
  targetFramework: string,
): { compatible: boolean; exact: boolean; note: string; status: string } {
  const target = targetFramework.trim().toLowerCase();
  const normalizedTarget =
    target === 'javascript' || target === 'vanilla-javascript' || target === 'vanilla'
      ? 'vanilla-js'
      : target === 'next' || target === 'next.js'
        ? 'nextjs'
        : target;

  const metaEntry = d.metadata?.frameworkCompatibility.frameworks.find(
    (f) => f.framework.toLowerCase() === normalizedTarget,
  );
  if (metaEntry) {
    if (metaEntry.compatibilityClass === 'UNSUPPORTED') {
      return {
        compatible: false,
        exact: false,
        status: metaEntry.compatibilityClass,
        note: `${metaEntry.framework}: UNSUPPORTED — ${metaEntry.notes}`,
      };
    }
    if (metaEntry.compatibilityClass === 'UNKNOWN') {
      return {
        compatible: false,
        exact: false,
        status: metaEntry.compatibilityClass,
        note: `${metaEntry.framework}: UNKNOWN — ${metaEntry.notes}`,
      };
    }
    return {
      compatible: true,
      exact:
        metaEntry.compatibilityClass === 'VERIFIED_IMPLEMENTATION' ||
        metaEntry.compatibilityClass === 'FRAMEWORK_AGNOSTIC_PATTERN',
      status: metaEntry.compatibilityClass,
      note: `${metaEntry.framework}: ${metaEntry.compatibilityClass} — ${metaEntry.notes}`,
    };
  }

  const baseEntry = d.frameworkSupport.find((f) => f.framework.toLowerCase() === normalizedTarget);
  if (baseEntry) {
    if (baseEntry.status === 'INCOMPATIBLE' || baseEntry.status === 'NOT_VERIFIED') {
      return {
        compatible: false,
        exact: false,
        status: baseEntry.status,
        note: `${baseEntry.framework}: ${baseEntry.status}`,
      };
    }
    return {
      compatible: true,
      exact: baseEntry.status === 'FRAMEWORK_AGNOSTIC_SPEC',
      status: baseEntry.status,
      note: `${baseEntry.framework}: ${baseEntry.status}`,
    };
  }

  // Honest fallback for unknown framework: framework-agnostic descriptors may adapt; executable React components cannot claim native compatibility
  if (d.availabilityStatus === 'UIFORGE_DESCRIPTOR' && normalizedTarget === 'html') {
    return {
      compatible: true,
      exact: true,
      status: 'FRAMEWORK_AGNOSTIC_PATTERN',
      note: 'HTML semantic pattern descriptor.',
    };
  }
  return {
    compatible: false,
    exact: false,
    status: 'UNKNOWN',
    note: `${targetFramework}: compatibility unknown/unverified for '${d.id}'.`,
  };
}

/**
 * Stage 4: Non-compensable hard constraint evaluation.
 * Runs BEFORE relevance scoring — no high score may override a failed hard requirement.
 */
export function evaluateHardConstraints(
  d: ComponentDescriptor,
  q: DiscoveryQuery,
  installedDeps: ReadonlySet<string>,
  effectiveCategories: ReadonlySet<string>,
  effectiveExclusions: ReadonlySet<string>,
): HardFilterResult {
  const depEval = evaluateDependencyStatus(d, installedDeps);
  const fwTarget = q.requiredFramework ?? q.projectContext?.framework;
  const fwEval = fwTarget
    ? evaluateFrameworkCompatibility(d, fwTarget)
    : {
        compatible: true,
        exact: false,
        status: 'NOT_FILTERED',
        note: 'No target framework filter supplied; conceptual portability is framework-agnostic.',
      };

  // 1. Quarantined Phase 02.5 source safety (always non-compensable)
  if (
    d.license.status === 'BLOCKED_INELIGIBLE' ||
    (d.sourceProvenance.candidateId &&
      isExternalCandidateBlocked(d.sourceProvenance.candidateId)) ||
    (d.externalReferenceIds ?? []).some((ref) => isExternalCandidateBlocked(ref)) ||
    (d.sourceProvenance.repositoryUrl &&
      Boolean(findBlockedExternalMatch(d.sourceProvenance.repositoryUrl))) ||
    d.runtimeDependencies.some(
      (dep) =>
        (dep.candidateId && isExternalCandidateBlocked(dep.candidateId)) ||
        Boolean(findBlockedExternalMatch(dep.packageName)),
    )
  ) {
    return {
      passed: false,
      eliminatedBy: 'quarantinedSource',
      eliminatedReason: 'References a quarantined Phase 02.5 Tier 5 blocked source or license.',
      dependencyStatus: 'INCOMPATIBLE',
      frameworkCompatibilityNote: fwEval.note,
    };
  }

  // 2. Explicit ID exclusions
  if (q.excludeIds?.includes(d.id)) {
    return {
      passed: false,
      eliminatedBy: 'excludeIds',
      eliminatedReason: `Explicitly excluded component ID '${d.id}'.`,
      dependencyStatus: depEval.status,
      frameworkCompatibilityNote: fwEval.note,
    };
  }

  // 3. Explicit category exclusions (override inclusions)
  if (q.excludeCategories?.includes(d.primaryCategory)) {
    return {
      passed: false,
      eliminatedBy: 'excludeCategories',
      eliminatedReason: `Primary category '${d.primaryCategory}' is explicitly excluded.`,
      dependencyStatus: depEval.status,
      frameworkCompatibilityNote: fwEval.note,
    };
  }

  // 4. Explicit tag exclusions
  if (q.excludeTags && q.excludeTags.length > 0) {
    const tagWords = [
      ...d.searchTerms,
      ...d.aliases,
      ...d.capabilities,
      d.family,
      ...(d.metadata?.naming.functionalSynonyms ?? []),
    ]
      .map(normalizeDiscoveryText)
      .flatMap((s) => s.split(' '))
      .filter(Boolean);
    for (const exTag of q.excludeTags) {
      const tok = normalizeDiscoveryText(exTag);
      if (tok && matchesDiscoveryToken(tagWords, tok)) {
        return {
          passed: false,
          eliminatedBy: 'excludeTags',
          eliminatedReason: `Matches excluded tag '${exTag}'.`,
          dependencyStatus: depEval.status,
          frameworkCompatibilityNote: fwEval.note,
        };
      }
    }
  }

  // 5. Explicit polarity exclusions
  const noDestructiveConfirm = effectiveExclusions.has('no-destructive-confirm');
  if (
    noDestructiveConfirm &&
    (d.id === 'CMP-MODL-DESTRUCTIVE-CONFIRM' ||
      d.capabilities.some(
        (c) => c.includes('cancel-default-focus') || c.includes('danger-semantics'),
      ))
  ) {
    return {
      passed: false,
      eliminatedBy: 'noDestructiveConfirm',
      eliminatedReason: 'Excluded by explicit no-destructive-confirm constraint.',
      dependencyStatus: depEval.status,
      frameworkCompatibilityNote: fwEval.note,
    };
  }
  const noConfirmDialog = effectiveExclusions.has('no-confirmation-dialog');
  if (
    noConfirmDialog &&
    d.primaryCategory === 'modals' &&
    (d.family.toLowerCase().includes('confirm') ||
      d.family.toLowerCase().includes('alert') ||
      d.name.toLowerCase().includes('confirm'))
  ) {
    return {
      passed: false,
      eliminatedBy: 'noConfirmationDialog',
      eliminatedReason: 'Excluded by explicit no-confirmation-dialog constraint.',
      dependencyStatus: depEval.status,
      frameworkCompatibilityNote: fwEval.note,
    };
  }
  const noCarousels =
    q.noCarousels ||
    effectiveExclusions.has('no-carousels') ||
    effectiveExclusions.has('no-auto-scroll');
  if (
    noCarousels &&
    (d.id === 'CMP-INT-CAROUSEL' ||
      d.searchTerms.some((t) => normalizeDiscoveryText(t).includes('carousel')) ||
      d.family.toLowerCase().includes('carousel'))
  ) {
    return {
      passed: false,
      eliminatedBy: 'noCarousels',
      eliminatedReason: 'Excluded by explicit no-carousels constraint.',
      dependencyStatus: depEval.status,
      frameworkCompatibilityNote: fwEval.note,
    };
  }

  const noAnim =
    q.noAnimationRequired ||
    q.projectContext?.motionProhibited === true ||
    effectiveExclusions.has('no-animation-required');
  if (
    noAnim &&
    d.metadata &&
    d.metadata.responsive.verificationStatus !== 'UNVERIFIED' &&
    (d.metadata.stylingRequirements.motionRole === 'STATE_TRANSITION' ||
      d.metadata.stylingRequirements.motionRole === 'OVERLAY_DIALOG') &&
    !d.metadata.accessibilityStatus.capabilities.includes('reduced-motion-safe')
  ) {
    return {
      passed: false,
      eliminatedBy: 'noAnimationRequired',
      eliminatedReason:
        'Component uses state/overlay motion without documented reduced-motion-safe fallback.',
      dependencyStatus: depEval.status,
      frameworkCompatibilityNote: fwEval.note,
    };
  }

  const noDarkOnly = q.noDarkOnly || effectiveExclusions.has('no-dark-only');
  if (noDarkOnly && d.metadata?.stylingRequirements.themeCompatibility === 'DARK_PREFERRED') {
    return {
      passed: false,
      eliminatedBy: 'noDarkOnly',
      eliminatedReason: 'Component is dark-theme-only/preferred while noDarkOnly is active.',
      dependencyStatus: depEval.status,
      frameworkCompatibilityNote: fwEval.note,
    };
  }

  const noUnverified = q.noUnverifiedSources || effectiveExclusions.has('no-unverified-sources');
  if (
    noUnverified &&
    (d.verificationStatus === 'UNVERIFIED' ||
      d.verificationStatus === 'REQUIRES_RUNTIME_VERIFICATION' ||
      d.metadata?.sourceRecord.classification === 'REQUIRES_SOURCE_VERIFICATION' ||
      d.license.status === 'UNKNOWN')
  ) {
    return {
      passed: false,
      eliminatedBy: 'noUnverifiedSources',
      eliminatedReason: `Component verification/license status ('${d.verificationStatus}' / '${d.license.status}') fails noUnverifiedSources.`,
      dependencyStatus: depEval.status,
      frameworkCompatibilityNote: fwEval.note,
    };
  }

  const noExternalAssets = q.noExternalAssets || effectiveExclusions.has('no-external-assets');
  if (
    noExternalAssets &&
    d.metadata &&
    (d.metadata.dependencyProfile.externalNetworkRequired ||
      d.metadata.dependencyProfile.externalAssetRequirements.length > 0)
  ) {
    return {
      passed: false,
      eliminatedBy: 'noExternalAssets',
      eliminatedReason: 'Component requires externally hosted assets or network fetches.',
      dependencyStatus: depEval.status,
      frameworkCompatibilityNote: fwEval.note,
    };
  }

  // 6. IDs filter
  if (q.ids && q.ids.length > 0 && !q.ids.includes(d.id)) {
    return {
      passed: false,
      eliminatedBy: 'ids',
      eliminatedReason: 'Component ID not in requested ids list.',
      dependencyStatus: depEval.status,
      frameworkCompatibilityNote: fwEval.note,
    };
  }

  // 7. Category filter (OR / AND semantics)
  if (effectiveCategories.size > 0) {
    const owned = new Set<string>([
      d.primaryCategory,
      ...(q.includeSecondaryCategories ? d.secondaryCategories : []),
    ]);
    const reqList = [...effectiveCategories];
    const matchedAll =
      q.categoryMatchMode === 'AND'
        ? reqList.every((c) => owned.has(c))
        : reqList.some((c) => owned.has(c));
    if (!matchedAll) {
      return {
        passed: false,
        eliminatedBy: 'categories',
        eliminatedReason: `Does not satisfy ${q.categoryMatchMode} category filter [${reqList.join(', ')}].`,
        dependencyStatus: depEval.status,
        frameworkCompatibilityNote: fwEval.note,
      };
    }
  }

  // 8. Availability filter
  if (q.availabilityStatus && q.availabilityStatus.length > 0) {
    if (!q.availabilityStatus.includes(d.availabilityStatus)) {
      return {
        passed: false,
        eliminatedBy: 'availabilityStatus',
        eliminatedReason: `Availability '${d.availabilityStatus}' not in [${q.availabilityStatus.join(', ')}].`,
        dependencyStatus: depEval.status,
        frameworkCompatibilityNote: fwEval.note,
      };
    }
  }

  // 9. License filter
  if (q.allowedLicenseStatuses && q.allowedLicenseStatuses.length > 0) {
    if (!q.allowedLicenseStatuses.includes(d.license.status)) {
      return {
        passed: false,
        eliminatedBy: 'allowedLicenseStatuses',
        eliminatedReason: `License status '${d.license.status}' not in allowed list.`,
        dependencyStatus: depEval.status,
        frameworkCompatibilityNote: fwEval.note,
      };
    }
  }

  // 10. Framework hard requirement & exclusions
  if (q.requiredFramework && !fwEval.compatible) {
    return {
      passed: false,
      eliminatedBy: 'requiredFramework',
      eliminatedReason: fwEval.note,
      dependencyStatus: depEval.status,
      frameworkCompatibilityNote: fwEval.note,
    };
  }
  if (q.excludeFrameworks && q.excludeFrameworks.length > 0) {
    for (const exFw of q.excludeFrameworks) {
      const target = exFw.trim().toLowerCase();
      const entry = d.metadata?.frameworkCompatibility.frameworks.find(
        (f) => f.framework.toLowerCase() === target,
      );
      if (entry?.compatibilityClass === 'VERIFIED_IMPLEMENTATION') {
        return {
          passed: false,
          eliminatedBy: 'excludeFrameworks',
          eliminatedReason: `Component is specifically bound to excluded framework '${exFw}'.`,
          dependencyStatus: depEval.status,
          frameworkCompatibilityNote: fwEval.note,
        };
      }
    }
  }

  // 11. Server/client runtime suitability
  if (q.serverClientRequirement && q.serverClientRequirement !== 'ANY') {
    const suit = d.metadata?.frameworkCompatibility.serverClientSuitability ?? 'UNKNOWN';
    if (q.serverClientRequirement === 'SERVER_SAFE' && suit !== 'SERVER_SAFE') {
      return {
        passed: false,
        eliminatedBy: 'serverClientRequirement',
        eliminatedReason: `Requires SERVER_SAFE suitability, but descriptor is '${suit}'.`,
        dependencyStatus: depEval.status,
        frameworkCompatibilityNote: fwEval.note,
      };
    }
    if (
      q.serverClientRequirement === 'CLIENT_INTERACTIVE' &&
      suit !== 'CLIENT_INTERACTIVE' &&
      suit !== 'HYBRID'
    ) {
      return {
        passed: false,
        eliminatedBy: 'serverClientRequirement',
        eliminatedReason: `Requires client interactivity, but descriptor is '${suit}'.`,
        dependencyStatus: depEval.status,
        frameworkCompatibilityNote: fwEval.note,
      };
    }
  }

  // 12. Styling compatibility
  if (q.stylingSystem) {
    const stTarget = q.stylingSystem.trim().toLowerCase();
    const st = d.stylingSupport.find(
      (s) => s.system.toLowerCase() === stTarget && s.status !== 'INCOMPATIBLE',
    );
    if (!st) {
      return {
        passed: false,
        eliminatedBy: 'stylingSystem',
        eliminatedReason: `Styling system '${q.stylingSystem}' is not declared compatible.`,
        dependencyStatus: depEval.status,
        frameworkCompatibilityNote: fwEval.note,
      };
    }
  }

  // 13. Dependency hard constraints
  const zeroDeps = q.zeroDependenciesOnly || effectiveExclusions.has('zero-dependencies');
  const allDepNames = [
    ...d.runtimeDependencies.map((x) => x.packageName.toLowerCase()),
    ...(d.metadata?.dependencyProfile.requiredDependencies.map((x) =>
      x.packageName.toLowerCase(),
    ) ?? []),
    ...(d.metadata?.dependencyProfile.optionalDependencies.map((x) =>
      x.packageName.toLowerCase(),
    ) ?? []),
  ];
  if (zeroDeps && depEval.hasExternalDeps) {
    return {
      passed: false,
      eliminatedBy: 'zeroDependenciesOnly',
      eliminatedReason: `Declares optional/required external package dependency (${[...new Set(allDepNames)].join(', ')}).`,
      dependencyStatus: depEval.status,
      frameworkCompatibilityNote: fwEval.note,
    };
  }
  if (q.prohibitedDependencies && q.prohibitedDependencies.length > 0) {
    const prohibited = new Set(q.prohibitedDependencies.map((p) => p.trim().toLowerCase()));
    const hit = allDepNames.find((name) => prohibited.has(name));
    if (hit) {
      return {
        passed: false,
        eliminatedBy: 'prohibitedDependencies',
        eliminatedReason: `Declares prohibited dependency '${hit}'.`,
        dependencyStatus: depEval.status,
        frameworkCompatibilityNote: fwEval.note,
      };
    }
  }
  if (q.allowedDependencies) {
    const allowed = new Set([
      ...q.allowedDependencies.map((p) => p.trim().toLowerCase()),
      ...installedDeps,
    ]);
    const disallowed = (d.metadata?.dependencyProfile.requiredDependencies ?? []).find(
      (dep) => !allowed.has(dep.packageName.toLowerCase()),
    );
    if (disallowed) {
      return {
        passed: false,
        eliminatedBy: 'allowedDependencies',
        eliminatedReason: `Required dependency '${disallowed.packageName}' is not in allowedDependencies.`,
        dependencyStatus: depEval.status,
        frameworkCompatibilityNote: fwEval.note,
      };
    }
  }
  if (q.excludeApprovalRequired && depEval.requiresApproval) {
    return {
      passed: false,
      eliminatedBy: 'excludeApprovalRequired',
      eliminatedReason: 'Requires explicit dependency installation approval.',
      dependencyStatus: depEval.status,
      frameworkCompatibilityNote: fwEval.note,
    };
  }

  // 14. Accessibility hard requirements (NEVER compensate unknown/unverified with relevance!)
  if (q.strictAccessibilityVerification) {
    const verified =
      d.metadata?.accessibilityStatus.runtimeVerified === true &&
      d.metadata.accessibilityStatus.status === 'VERIFIED_WITHIN_SCOPE';
    if (!verified) {
      return {
        passed: false,
        eliminatedBy: 'strictAccessibilityVerification',
        eliminatedReason:
          'Strict runtime accessibility verification required; static metadata descriptors are unverified at runtime.',
        dependencyStatus: depEval.status,
        frameworkCompatibilityNote: fwEval.note,
      };
    }
  }
  if (q.requiredAccessibilityCapabilities && q.requiredAccessibilityCapabilities.length > 0) {
    const ownedA11y = new Set(d.metadata?.accessibilityStatus.capabilities ?? []);
    if (d.metadata?.accessibilityStatus.status === 'UNVERIFIED') {
      return {
        passed: false,
        eliminatedBy: 'requiredAccessibilityCapabilities',
        eliminatedReason:
          'Component accessibility status is UNVERIFIED and cannot satisfy required capabilities.',
        dependencyStatus: depEval.status,
        frameworkCompatibilityNote: fwEval.note,
      };
    }
    const missing = q.requiredAccessibilityCapabilities.filter((cap) => !ownedA11y.has(cap));
    if (missing.length > 0) {
      return {
        passed: false,
        eliminatedBy: 'requiredAccessibilityCapabilities',
        eliminatedReason: `Missing required accessibility capability tag(s): ${missing.join(', ')}.`,
        dependencyStatus: depEval.status,
        frameworkCompatibilityNote: fwEval.note,
      };
    }
  }

  // 15. Required responsive capabilities
  if (q.requiredResponsive && q.requiredResponsive.length > 0) {
    const missingResp = q.requiredResponsive.filter((r) => !checkResponsiveCapability(d, r));
    if (missingResp.length > 0) {
      return {
        passed: false,
        eliminatedBy: 'requiredResponsive',
        eliminatedReason: `Does not declare required responsive behavior(s): ${missingResp.join(', ')}.`,
        dependencyStatus: depEval.status,
        frameworkCompatibilityNote: fwEval.note,
      };
    }
  }

  // 16. Required capabilities filter
  if (q.requiredCapabilities && q.requiredCapabilities.length > 0) {
    const dCaps = d.capabilities.map(normalizeDiscoveryText);
    const missingCap = q.requiredCapabilities.find(
      (c) => !dCaps.some((dc) => dc.includes(normalizeDiscoveryText(c))),
    );
    if (missingCap) {
      return {
        passed: false,
        eliminatedBy: 'requiredCapabilities',
        eliminatedReason: `Missing required capability '${missingCap}'.`,
        dependencyStatus: depEval.status,
        frameworkCompatibilityNote: fwEval.note,
      };
    }
  }

  // 17. Aliases / tags hard filters
  if (q.aliases && q.aliases.length > 0) {
    const dAliases = [...d.aliases, ...(d.metadata?.naming.functionalSynonyms ?? [])].map(
      normalizeDiscoveryText,
    );
    const hasAlias = q.aliases.some((a) => dAliases.includes(normalizeDiscoveryText(a)));
    if (!hasAlias) {
      return {
        passed: false,
        eliminatedBy: 'aliases',
        eliminatedReason: `No matching alias in [${q.aliases.join(', ')}].`,
        dependencyStatus: depEval.status,
        frameworkCompatibilityNote: fwEval.note,
      };
    }
  }
  if (q.tags && q.tags.length > 0) {
    const words = [...d.searchTerms, ...d.aliases, ...d.capabilities, d.family]
      .map(normalizeDiscoveryText)
      .flatMap((s) => s.split(' '))
      .filter(Boolean);
    const missingTag = q.tags.find((t) => !matchesDiscoveryToken(words, normalizeDiscoveryText(t)));
    if (missingTag) {
      return {
        passed: false,
        eliminatedBy: 'tags',
        eliminatedReason: `Missing required tag '${missingTag}'.`,
        dependencyStatus: depEval.status,
        frameworkCompatibilityNote: fwEval.note,
      };
    }
  }

  return {
    passed: true,
    dependencyStatus: depEval.status,
    frameworkCompatibilityNote: fwEval.note,
  };
}
