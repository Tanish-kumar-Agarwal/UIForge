import type {
  ComponentDescriptor,
  ComponentExpectedProvenance,
  ComponentUpstreamProvenance,
  RankingDesignSystemContext,
  RankingHardGateCheck,
  RankingProjectContext,
  RankingSlotRequest,
} from '@uiforge/contracts';
import {
  checkResponsiveCapability,
  evaluateDependencyStatus,
  evaluateFrameworkCompatibility,
} from '../discovery/constraints.js';
import { matchesDiscoveryToken, normalizeDiscoveryText } from '../discovery/normalize.js';
import {
  findBlockedExternalMatch,
  isExternalCandidateBlocked,
} from '../shared/external-ecosystem.js';
import { evaluateSlotPlacementCompatibility } from '../shared/placement.js';

export interface ProvenanceEvaluation {
  blocked: boolean;
  checks: RankingHardGateCheck[];
  warnings: string[];
}

function makeGate(
  gateId: string,
  description: string,
  passed: boolean,
  verificationStatus: 'VERIFIED' | 'VIOLATED' | 'UNVERIFIED',
  evidence: string,
): RankingHardGateCheck {
  return {
    gateId,
    description,
    passed,
    nonCompensable: true,
    verificationStatus,
    evidence,
  };
}

/**
 * Validates upstream provenance hashes, staleness, DDR outcome gating, AND semantic consistency
 * between upstream declarations and the current DTO context.
 * A valid hash alone never proves approval or semantic consistency.
 */
export function evaluateUpstreamProvenance(args: {
  actualRegistryHash: string;
  suppliedRegistryHash: string;
  upstream?: ComponentUpstreamProvenance;
  expected?: ComponentExpectedProvenance;
  designSystem?: RankingDesignSystemContext;
  project?: RankingProjectContext;
  slotDirections?: ReadonlyArray<string>;
  slotMotionProhibited?: boolean;
  slotExclusions?: ReadonlyArray<string>;
}): ProvenanceEvaluation {
  const checks: RankingHardGateCheck[] = [];
  const warnings: string[] = [];
  const { actualRegistryHash, suppliedRegistryHash, upstream, expected, designSystem, project } =
    args;

  // 1. Registry hash parity (always checked!)
  const regMatches = suppliedRegistryHash === actualRegistryHash;
  checks.push(
    makeGate(
      'RG-PROV-REGISTRY',
      'Discovery result registryHash matches active ComponentRegistry snapshot.',
      regMatches,
      regMatches ? 'VERIFIED' : 'VIOLATED',
      regMatches
        ? `registryHash '${actualRegistryHash.slice(0, 12)}' verified.`
        : `Tampered or foreign registryHash '${suppliedRegistryHash.slice(0, 12)}' != active '${actualRegistryHash.slice(0, 12)}'.`,
    ),
  );

  if (upstream?.registryHash && upstream.registryHash !== actualRegistryHash) {
    checks.push(
      makeGate(
        'RG-PROV-UPSTREAM-REG',
        'Upstream provenance registryHash matches active ComponentRegistry snapshot.',
        false,
        'VIOLATED',
        `Upstream registryHash '${upstream.registryHash.slice(0, 12)}' != active '${actualRegistryHash.slice(0, 12)}'.`,
      ),
    );
  }

  if (expected?.registryHash && expected.registryHash !== actualRegistryHash) {
    checks.push(
      makeGate(
        'RG-PROV-EXPECTED-REG',
        'Expected registryHash matches active ComponentRegistry snapshot.',
        false,
        'VIOLATED',
        `Expected registryHash '${expected.registryHash.slice(0, 12)}' != active '${actualRegistryHash.slice(0, 12)}'.`,
      ),
    );
  }

  // 2. Staleness flag & DDR outcome gating
  if (upstream?.isStale === true) {
    checks.push(
      makeGate(
        'RG-PROV-FRESHNESS',
        'Upstream artifacts must not be marked stale.',
        false,
        'VIOLATED',
        'Upstream provenance explicitly flagged isStale=true.',
      ),
    );
  }

  if (upstream?.ddrOutcome) {
    const blockedDdr = upstream.ddrOutcome.startsWith('NO_SELECTION_');
    checks.push(
      makeGate(
        'RG-PROV-DDR-OUTCOME',
        'Phase 08 DesignDecisionRecord must not have an unselected/abstained outcome.',
        !blockedDdr,
        blockedDdr ? 'VIOLATED' : 'VERIFIED',
        blockedDdr
          ? `DDR outcome '${upstream.ddrOutcome}' blocks downstream component approval.`
          : `DDR outcome '${upstream.ddrOutcome}' accepted.`,
      ),
    );
    if (
      upstream.ddrOutcome === 'SELECTED_WITH_CONDITIONS' &&
      (upstream.ddrUnverifiedMandatoryRules?.length ?? 0) > 0
    ) {
      checks.push(
        makeGate(
          'RG-PROV-DDR-MANDATORY',
          'Conditional DDR must not carry unresolved mandatory rules for unconditional ranking.',
          false,
          'VIOLATED',
          `Unverified mandatory DDR rules: ${upstream.ddrUnverifiedMandatoryRules!.join(', ')}.`,
        ),
      );
    }
  }

  // 3. Expected hash/revision cross-checks
  if (expected) {
    const pairChecks: ReadonlyArray<
      [string, string | number | undefined, string | number | undefined]
    > = [
      ['RG-PROV-SPEC-REV', upstream?.specificationRevision, expected.specificationRevision],
      ['RG-PROV-SPEC-HASH', upstream?.specificationHash, expected.specificationHash],
      ['RG-PROV-DDR-HASH', upstream?.ddrDecisionHash, expected.ddrDecisionHash],
      ['RG-PROV-TOK-HASH', upstream?.tokenArchitectureHash, expected.tokenArchitectureHash],
      ['RG-PROV-TYP-HASH', upstream?.typographyHash, expected.typographyHash],
      ['RG-PROV-COL-HASH', upstream?.colorHash, expected.colorHash],
      ['RG-PROV-LAY-HASH', upstream?.layoutHash, expected.layoutHash],
      ['RG-PROV-MOT-HASH', upstream?.motionHash, expected.motionHash],
    ];
    for (const [gateId, got, exp] of pairChecks) {
      if (exp === undefined) continue;
      const ok = got === exp;
      checks.push(
        makeGate(
          gateId,
          `Upstream ${gateId.replace('RG-PROV-', '')} matches expected artifact value.`,
          ok,
          ok ? 'VERIFIED' : got === undefined ? 'UNVERIFIED' : 'VIOLATED',
          ok
            ? `Matched expected value '${String(exp).slice(0, 12)}'.`
            : `Expected '${String(exp).slice(0, 12)}', received '${got === undefined ? 'MISSING' : String(got).slice(0, 12)}'.`,
        ),
      );
    }

    // 4. Semantic consistency checks (hash alone is NOT proof of semantic agreement!)
    if (
      expected.declaredMotionProhibited !== undefined &&
      designSystem?.motionProhibited !== undefined &&
      expected.declaredMotionProhibited !== designSystem.motionProhibited
    ) {
      checks.push(
        makeGate(
          'RG-PROV-SEM-MOTION',
          'designSystemContext.motionProhibited must agree with upstream declaredMotionProhibited.',
          false,
          'VIOLATED',
          `Semantic contradiction: upstream declaredMotionProhibited=${expected.declaredMotionProhibited}, context=${designSystem.motionProhibited}.`,
        ),
      );
    }
    if (expected.declaredMotionProhibited === true && args.slotMotionProhibited === false) {
      warnings.push(
        'Upstream declared motionProhibited=true; motion prohibition will be honored despite slot default.',
      );
    }
    if (
      expected.declaredThemeMode !== undefined &&
      designSystem?.themeMode !== undefined &&
      expected.declaredThemeMode !== designSystem.themeMode
    ) {
      checks.push(
        makeGate(
          'RG-PROV-SEM-THEME',
          'designSystemContext.themeMode must agree with upstream declaredThemeMode.',
          false,
          'VIOLATED',
          `Semantic contradiction: upstream declaredThemeMode='${expected.declaredThemeMode}', context='${designSystem.themeMode}'.`,
        ),
      );
    }
    if (
      expected.declaredFramework !== undefined &&
      project?.framework !== undefined &&
      expected.declaredFramework.trim().toLowerCase() !== project.framework.trim().toLowerCase()
    ) {
      checks.push(
        makeGate(
          'RG-PROV-SEM-FW',
          'projectContext.framework must agree with upstream declaredFramework.',
          false,
          'VIOLATED',
          `Semantic contradiction: upstream declaredFramework='${expected.declaredFramework}', context='${project.framework}'.`,
        ),
      );
    }
    if (
      expected.declaredDirectionIds &&
      expected.declaredDirectionIds.length > 0 &&
      designSystem?.directionIds &&
      designSystem.directionIds.length > 0
    ) {
      const expSet = new Set(expected.declaredDirectionIds);
      const conflict = designSystem.directionIds.some((id) => !expSet.has(id));
      if (conflict) {
        checks.push(
          makeGate(
            'RG-PROV-SEM-DIR',
            'designSystemContext.directionIds must not contradict upstream declaredDirectionIds.',
            false,
            'VIOLATED',
            `Upstream directions [${expected.declaredDirectionIds.join(', ')}] conflict with supplied [${designSystem.directionIds.join(', ')}].`,
          ),
        );
      }
    }
    if (
      expected.declaredDirectionIds &&
      expected.declaredDirectionIds.length > 0 &&
      args.slotDirections &&
      args.slotDirections.length > 0
    ) {
      const expSet = new Set(expected.declaredDirectionIds);
      if (args.slotDirections.some((id) => !expSet.has(id as never))) {
        warnings.push(
          `Slot visualDirectionIds [${args.slotDirections.join(', ')}] diverge from upstream [${expected.declaredDirectionIds.join(', ')}].`,
        );
      }
    }
    if (expected.declaredExclusions?.includes('no-carousels') && args.slotExclusions) {
      if (!args.slotExclusions.includes('no-carousels')) {
        warnings.push('Upstream declared exclusion no-carousels applied.');
      }
    }
  }

  return {
    blocked: checks.some((c) => !c.passed),
    checks,
    warnings,
  };
}

export interface HardGateResult {
  passed: boolean;
  gates: RankingHardGateCheck[];
  failedGates: string[];
  conditions: string[];
}

/**
 * Non-compensable hard gates run strictly BEFORE weighted 8-criterion ranking.
 */
export function evaluateCandidateHardGates(
  d: ComponentDescriptor,
  req: RankingSlotRequest,
  installedDeps: ReadonlySet<string>,
  effectiveMotionProhibited: boolean,
  effectiveNoCarousels: boolean,
): HardGateResult {
  const gates: RankingHardGateCheck[] = [];
  const conditions: string[] = [];

  // 1. Phase 02.5 quarantine / license block
  const blockedHit =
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
    );
  gates.push(
    makeGate(
      'RG-QUARANTINE',
      'Candidate must not reference a quarantined Phase 02.5 Tier 5 blocked source.',
      !blockedHit,
      blockedHit ? 'VIOLATED' : 'VERIFIED',
      blockedHit
        ? `Component '${d.id}' references a blocked Phase 02.5 candidate or ineligible license.`
        : 'No quarantined Phase 02.5 references detected.',
    ),
  );

  // 2. Restricted license handling
  const hasRestrictedLicense =
    d.license.status === 'APPROVED_WITH_RESTRICTIONS' ||
    d.metadata?.licensing.classification === 'RESTRICTED_OPTIONAL' ||
    d.metadata?.licensing.classification === 'UNKNOWN';
  const licensePass = !hasRestrictedLicense || req.allowRestrictedLicenses;
  if (hasRestrictedLicense && req.allowRestrictedLicenses) {
    conditions.push(
      `Restricted license/review requirement present (${d.metadata?.licensing.phase025Restrictions.join('; ') || d.license.status}); explicit legal/user approval required before adoption.`,
    );
  }
  gates.push(
    makeGate(
      'RG-LICENSE',
      'Restricted license candidates require explicit allowRestrictedLicenses permission.',
      licensePass,
      licensePass ? (hasRestrictedLicense ? 'UNVERIFIED' : 'VERIFIED') : 'VIOLATED',
      hasRestrictedLicense
        ? req.allowRestrictedLicenses
          ? 'Allowed conditionally pending explicit approval.'
          : `Blocked restricted license/review classification '${d.metadata?.licensing.classification ?? d.license.status}' (descriptor license='${d.license.status}').`
        : `License status '${d.license.status}' permitted.`,
    ),
  );

  // 3. Explicit exclusions
  let exclusionFail: string | undefined;
  if (req.excludeIds?.includes(d.id)) {
    exclusionFail = `Explicitly excluded component ID '${d.id}'.`;
  } else if (req.excludeCategories?.includes(d.primaryCategory)) {
    exclusionFail = `Primary category '${d.primaryCategory}' is explicitly excluded.`;
  } else if (
    effectiveNoCarousels &&
    (d.id === 'CMP-INT-CAROUSEL' ||
      d.searchTerms.some((t) => normalizeDiscoveryText(t).includes('carousel')) ||
      d.family.toLowerCase().includes('carousel'))
  ) {
    exclusionFail = 'Excluded by explicit no-carousels constraint.';
  } else if (
    effectiveMotionProhibited &&
    d.metadata &&
    (d.metadata.stylingRequirements.motionRole === 'STATE_TRANSITION' ||
      d.metadata.stylingRequirements.motionRole === 'OVERLAY_DIALOG') &&
    !d.metadata.accessibilityStatus.capabilities.includes('reduced-motion-safe')
  ) {
    exclusionFail = 'Uses state/overlay motion without documented reduced-motion-safe fallback.';
  } else if (
    req.noDarkOnly &&
    d.metadata?.stylingRequirements.themeCompatibility === 'DARK_PREFERRED'
  ) {
    exclusionFail = 'Component is dark-theme-only/preferred while noDarkOnly is active.';
  }
  gates.push(
    makeGate(
      'RG-EXCLUSION',
      'Candidate must satisfy explicit ID, category, carousel, motion, and dark-only exclusions.',
      !exclusionFail,
      exclusionFail ? 'VIOLATED' : 'VERIFIED',
      exclusionFail ?? 'No explicit exclusion triggered.',
    ),
  );

  // 4. Framework & server/client compatibility
  const fwTarget = req.projectContext?.framework;
  const fwEval = fwTarget
    ? evaluateFrameworkCompatibility(d, fwTarget)
    : { compatible: true, exact: false, status: 'NOT_FILTERED', note: 'No framework constraint.' };
  let fwExclFail: string | undefined;
  if (fwTarget && !fwEval.compatible) {
    fwExclFail = fwEval.note;
  }
  if (!fwExclFail && req.excludeFrameworks && req.excludeFrameworks.length > 0) {
    for (const exFw of req.excludeFrameworks) {
      const target = exFw.trim().toLowerCase();
      const entry = d.metadata?.frameworkCompatibility.frameworks.find(
        (f) => f.framework.toLowerCase() === target,
      );
      if (entry?.compatibilityClass === 'VERIFIED_IMPLEMENTATION') {
        fwExclFail = `Bound to excluded framework '${exFw}'.`;
        break;
      }
    }
  }
  const scReq = req.projectContext?.serverClientRequirement;
  if (!fwExclFail && scReq && scReq !== 'ANY') {
    const suit = d.metadata?.frameworkCompatibility.serverClientSuitability ?? 'UNKNOWN';
    if (scReq === 'SERVER_SAFE' && suit !== 'SERVER_SAFE') {
      fwExclFail = `Requires SERVER_SAFE suitability, but descriptor is '${suit}'.`;
    } else if (
      scReq === 'CLIENT_INTERACTIVE' &&
      suit !== 'CLIENT_INTERACTIVE' &&
      suit !== 'HYBRID'
    ) {
      fwExclFail = `Requires client interactivity, but descriptor is '${suit}'.`;
    }
  }
  gates.push(
    makeGate(
      'RG-FRAMEWORK',
      'Candidate must satisfy target framework, excluded frameworks, and server/client requirements.',
      !fwExclFail,
      fwExclFail ? 'VIOLATED' : fwTarget ? 'VERIFIED' : 'UNVERIFIED',
      fwExclFail ?? fwEval.note,
    ),
  );

  // 5. Required capabilities
  let capFail: string | undefined;
  if (req.requiredCapabilities && req.requiredCapabilities.length > 0) {
    const capWords = [...d.capabilities, ...d.searchTerms, ...d.aliases]
      .map(normalizeDiscoveryText)
      .flatMap((s) => s.split(' '))
      .filter(Boolean);
    const missing = req.requiredCapabilities.filter((rc) => {
      const norm = normalizeDiscoveryText(rc);
      return (
        !d.capabilities.some((c) => normalizeDiscoveryText(c) === norm) &&
        !norm.split(' ').every((tok) => matchesDiscoveryToken(capWords, tok))
      );
    });
    if (missing.length > 0) {
      capFail = `Missing required capabilities: ${missing.join(', ')}.`;
    }
  }
  gates.push(
    makeGate(
      'RG-CAPABILITY',
      'Candidate must satisfy all required functional capabilities.',
      !capFail,
      capFail ? 'VIOLATED' : 'VERIFIED',
      capFail ??
        (req.requiredCapabilities?.length
          ? `Satisfies all ${req.requiredCapabilities.length} required capabilities.`
          : 'No mandatory capability filter supplied.'),
    ),
  );

  // 6. Dependencies & prohibition checks
  const depEval = evaluateDependencyStatus(d, installedDeps);
  let depFail: string | undefined;
  if (req.zeroDependenciesOnly && depEval.hasExternalDeps) {
    depFail = `zeroDependenciesOnly violated: ${depEval.details}`;
  } else if (req.prohibitedDependencies && req.prohibitedDependencies.length > 0) {
    const proh = new Set(req.prohibitedDependencies.map((p) => p.trim().toLowerCase()));
    const allNames = [
      ...d.runtimeDependencies.map((x) => x.packageName),
      ...(d.metadata?.dependencyProfile.requiredDependencies.map((x) => x.packageName) ?? []),
      ...(d.metadata?.dependencyProfile.optionalDependencies.map((x) => x.packageName) ?? []),
    ];
    const hit = allNames.find((n) => proh.has(n.toLowerCase()));
    if (hit) depFail = `Uses prohibited dependency '${hit}'.`;
  }
  if (!depFail && !req.allowApprovalRequiredDeps && depEval.status === 'APPROVAL_REQUIRED') {
    depFail = `Requires unapproved dependency install: ${depEval.details}`;
  }
  if (!depFail && depEval.status === 'APPROVAL_REQUIRED') {
    conditions.push(depEval.details);
  }
  gates.push(
    makeGate(
      'RG-DEPENDENCIES',
      'Candidate must satisfy zero-dependency, prohibited-package, and approval-required policies.',
      !depFail,
      depFail ? 'VIOLATED' : 'VERIFIED',
      depFail ?? depEval.details,
    ),
  );

  // 7. Accessibility hard gate (including strict runtime honesty)
  let a11yFail: string | undefined;
  if (req.requiredAccessibilityCapabilities && req.requiredAccessibilityCapabilities.length > 0) {
    const owned = new Set(d.metadata?.accessibilityStatus.capabilities ?? []);
    const missing = req.requiredAccessibilityCapabilities.filter((c) => !owned.has(c));
    if (missing.length > 0) {
      a11yFail = `Missing required static accessibility capabilities: ${missing.join(', ')}.`;
    }
  }
  if (!a11yFail && req.strictAccessibilityVerification) {
    if (!d.metadata?.accessibilityStatus.runtimeVerified) {
      a11yFail =
        'strictAccessibilityVerification requires runtimeVerified=true; static metadata alone never satisfies runtime verification.';
    }
  }
  gates.push(
    makeGate(
      'RG-ACCESSIBILITY',
      'Candidate must satisfy mandatory accessibility capability and runtime verification requirements.',
      !a11yFail,
      a11yFail
        ? 'VIOLATED'
        : d.metadata?.accessibilityStatus.runtimeVerified
          ? 'VERIFIED'
          : 'UNVERIFIED',
      a11yFail ??
        (d.metadata?.accessibilityStatus.runtimeVerified
          ? 'Runtime accessibility verified within scope.'
          : 'Static accessibility metadata satisfies requested tags; runtime verification still required.'),
    ),
  );

  // 8. Responsive hard gate
  let respFail: string | undefined;
  if (req.requiredResponsive && req.requiredResponsive.length > 0) {
    const missing = req.requiredResponsive.filter((r) => !checkResponsiveCapability(d, r));
    if (missing.length > 0) {
      respFail = `Missing required responsive capabilities: ${missing.join(', ')}.`;
    }
  }
  gates.push(
    makeGate(
      'RG-RESPONSIVE',
      'Candidate must satisfy all mandatory responsive behavior requirements.',
      !respFail,
      respFail ? 'VIOLATED' : req.requiredResponsive?.length ? 'VERIFIED' : 'UNVERIFIED',
      respFail ??
        (req.requiredResponsive?.length
          ? `Satisfies ${req.requiredResponsive.length} required responsive capability checks (designed behavior).`
          : 'No mandatory responsive filter supplied.'),
    ),
  );

  // 9. Maintenance unknown gate
  const verStatus = d.metadata?.sourceVersion.versionStatus;
  const hasUnverifiedExt =
    d.metadata?.sourceVersion.externalSourceVersions.some(
      (e) => e.versionStatus === 'UNVERIFIED_LATEST' || e.versionStatus === 'UNKNOWN',
    ) ?? false;
  const isUnknownMaint =
    verStatus === 'UNKNOWN' || verStatus === 'UNVERIFIED_LATEST' || hasUnverifiedExt;
  const maintFail = !req.allowUnknownMaintenance && isUnknownMaint;
  if (maintFail) {
    gates.push(
      makeGate(
        'RG-MAINTENANCE',
        'Candidate must provide verified maintenance/source version evidence when allowUnknownMaintenance=false.',
        false,
        'VIOLATED',
        `Source version status is '${verStatus ?? 'UNKNOWN'}' with unverified upstream maintenance evidence.`,
      ),
    );
  } else {
    gates.push(
      makeGate(
        'RG-MAINTENANCE',
        'Candidate maintenance status accepted under current policy.',
        true,
        isUnknownMaint ? 'UNVERIFIED' : 'VERIFIED',
        `Source version status '${verStatus ?? 'UNKNOWN'}' accepted.`,
      ),
    );
  }

  const failedGates = gates.filter((g) => !g.passed).map((g) => g.gateId);
  // 10. Structural granularity gate (non-compensable: page shells never masquerade as atomic slots!)
  const focusedCategories = new Set([
    'tables',
    'charts',
    'cards',
    'forms',
    'pricing',
    'testimonials',
    'data-display',
    'interactive',
  ]);
  let granFail: string | undefined;
  if (req.expectedCategory && focusedCategories.has(req.expectedCategory)) {
    if (d.primaryCategory === 'dashboards') {
      granFail = `Page-level dashboard shell '${d.id}' cannot substitute for focused '${req.expectedCategory}' slot.`;
    } else if (d.id === 'CMP-ECOM-CHECKOUT' && req.expectedCategory !== 'forms') {
      granFail = `Full checkout workflow '${d.id}' cannot substitute for focused '${req.expectedCategory}' slot.`;
    } else if (
      req.expectedCategory === 'forms' &&
      d.primaryCategory === 'modals' &&
      !/\b(?:modal|dialog|popup)\b/i.test(req.slotRole)
    ) {
      granFail = `Modal wrapper '${d.id}' cannot substitute for standalone form slot '${req.slotRole}'.`;
    } else if (d.id === 'CMP-ECOM-PRODUCT-DETAIL' && req.expectedCategory === 'cards') {
      granFail = `Full product detail page '${d.id}' cannot substitute for a focused product-card slot.`;
    }
  }
  gates.push(
    makeGate(
      'RG-GRANULARITY',
      'Page-level shells and wrappers must not substitute for focused atomic/pattern component slots.',
      !granFail,
      granFail ? 'VIOLATED' : 'VERIFIED',
      granFail ??
        `Granularity '${d.granularity}' (${d.primaryCategory}) structurally valid for slot.`,
    ),
  );
  if (granFail) failedGates.push('RG-GRANULARITY');

  // 11. Region, orientation, and structural slot-placement compatibility (shared with Phase 10.5!)
  const placement = evaluateSlotPlacementCompatibility(d, {
    slotRole: req.slotRole,
    pageRegion: req.pageRegion,
    expectedCategory: req.expectedCategory,
    orientation: req.orientation,
    preferredRegions: req.preferredRegions,
    prohibitedRegions: req.prohibitedRegions,
    containerWidthPx: req.containerWidthPx,
    isReadOnlySimpleSlot: req.isReadOnlySimpleSlot,
  });
  const placementPass = placement.status !== 'INCOMPATIBLE' || req.allowAdaptedPlacement === true;
  if (placement.status === 'INCOMPATIBLE' && req.allowAdaptedPlacement === true) {
    conditions.push(`Adapted placement override active: ${placement.reason}`);
  } else if (
    placement.status === 'CONDITIONAL_ADAPTATION' ||
    placement.status === 'UNKNOWN_COMPATIBILITY'
  ) {
    conditions.push(`Placement status '${placement.status}': ${placement.reason}`);
  }
  gates.push(
    makeGate(
      'RG-PLACEMENT',
      'Candidate must be structurally compatible with target region, orientation, and slot responsibility.',
      placementPass,
      !placementPass
        ? 'VIOLATED'
        : placement.status === 'CONDITIONAL_ADAPTATION' ||
            placement.status === 'UNKNOWN_COMPATIBILITY'
          ? 'UNVERIFIED'
          : 'VERIFIED',
      placement.reason,
    ),
  );
  if (!placementPass) failedGates.push('RG-PLACEMENT');

  // 12. Phase 10.6–10.7 executable verification & lifecycle eligibility gate (non-compensable!)
  const eligEntry = req.implementationEligibilityById?.[d.id];
  let implVerFail: string | undefined;
  let implVerStatus: 'VERIFIED' | 'VIOLATED' | 'UNVERIFIED' = 'UNVERIFIED';
  if (eligEntry) {
    if (!eligEntry.eligible) {
      implVerFail = `Managed implementation ineligible (${eligEntry.lifecycleState}): ${eligEntry.reason}`;
      implVerStatus = 'VIOLATED';
    } else {
      implVerStatus = 'VERIFIED';
    }
  } else if (req.requireVerifiedImplementation) {
    implVerFail = `requireVerifiedImplementation=true, but '${d.id}' has no verified executable implementation.`;
    implVerStatus = 'VIOLATED';
  }
  gates.push(
    makeGate(
      'RG-VERIFICATION',
      'Managed implementation eligibility and mandatory Phase 10.7 verification status must pass when active or required.',
      !implVerFail,
      implVerStatus,
      implVerFail ??
        (eligEntry
          ? `Verified implementation '${eligEntry.implementationId ?? d.id}' (${eligEntry.lifecycleState}).`
          : 'Conceptual descriptor mode (no verified implementation required).'),
    ),
  );
  if (implVerFail) failedGates.push('RG-VERIFICATION');

  return {
    passed: failedGates.length === 0,
    gates,
    failedGates,
    conditions,
  };
}
