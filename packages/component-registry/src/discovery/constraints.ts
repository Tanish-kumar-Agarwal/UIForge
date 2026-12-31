import type {
  ComponentAdoptionReadiness,
  ComponentDescriptor,
  DiscoveryResponsiveRequirement,
} from '@uiforge/contracts';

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
