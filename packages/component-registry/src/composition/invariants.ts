import type {
  ComponentDescriptor,
  CompositionDependencyLedgerEntry,
  CompositionPageSlotSpec,
  PageCompositionRequest,
  RankingHardGateCheck,
} from '@uiforge/contracts';
import {
  findBlockedExternalMatch,
  isExternalCandidateBlocked,
} from '../shared/external-ecosystem.js';
import { evaluateSlotPlacementCompatibility } from '../shared/placement.js';
import { MAX_RECURSION_DEPTH } from '../shared/security.js';
import { C38_SEED_TOKEN_PATHS } from '../shared/validation.js';
import { evaluateVisualizationPolicy } from './viz-policy.js';

export function collectRequiredChildIds(
  byId: ReadonlyMap<string, ComponentDescriptor>,
  root: ComponentDescriptor,
): string[] {
  const children = new Set<string>();
  const visited = new Set<string>([root.id]);
  const walk = (node: ComponentDescriptor, depth: number): void => {
    if (depth >= MAX_RECURSION_DEPTH) return;
    for (const rel of node.compositionRelations) {
      if (!rel.required || rel.relation === 'alternative-to') continue;
      if (visited.has(rel.targetId)) continue;
      visited.add(rel.targetId);
      children.add(rel.targetId);
      const child = byId.get(rel.targetId);
      if (child) walk(child, depth + 1);
    }
  };
  walk(root, 0);
  return [...children].sort();
}

export interface ExpandedCompositionInfo {
  requiredChildrenBySlot: Map<string, string[]>;
  allRequiredChildren: string[];
  allComponentIds: string[];
  tokenRoleUnion: string[];
  c38SeedRolesUsed: string[];
  ledger: CompositionDependencyLedgerEntry[];
  requiredPackageCount: number;
  externalPackageCount: number;
  approvalRequiredDeps: string[];
  restrictedLicenseComponents: string[];
  blockedComponents: string[];
  versionConflictMessages: string[];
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

export function isBlockedDescriptor(d: ComponentDescriptor): boolean {
  return Boolean(
    d.license.status === 'BLOCKED_INELIGIBLE' ||
    (d.sourceProvenance.candidateId &&
      isExternalCandidateBlocked(d.sourceProvenance.candidateId)) ||
    (d.externalReferenceIds ?? []).some((ref) => isExternalCandidateBlocked(ref)) ||
    (d.sourceProvenance.repositoryUrl &&
      findBlockedExternalMatch(d.sourceProvenance.repositoryUrl)) ||
    d.runtimeDependencies.some(
      (dep) =>
        (dep.candidateId && isExternalCandidateBlocked(dep.candidateId)) ||
        findBlockedExternalMatch(dep.packageName),
    ),
  );
}

/**
 * Transitively expands required structural composition DAG children for a component set
 * and builds the deduplicated dependency ledger across slots + children.
 */
export function expandAndBuildLedger(
  byId: ReadonlyMap<string, ComponentDescriptor>,
  assignment: ReadonlyArray<{ slot: CompositionPageSlotSpec; descriptor: ComponentDescriptor }>,
  req: PageCompositionRequest,
): ExpandedCompositionInfo {
  const requiredChildrenBySlot = new Map<string, string[]>();
  const globalChildren = new Set<string>();
  const allComponents = new Map<string, ComponentDescriptor>();
  const blockedComponents: string[] = [];

  for (const item of assignment) {
    allComponents.set(item.descriptor.id, item.descriptor);
    const slotChildren = new Set<string>();
    const visited = new Set<string>([item.descriptor.id]);
    const walk = (node: ComponentDescriptor, depth: number): void => {
      if (depth >= MAX_RECURSION_DEPTH) return;
      for (const rel of node.compositionRelations) {
        if (!rel.required || rel.relation === 'alternative-to') continue;
        if (visited.has(rel.targetId)) continue;
        visited.add(rel.targetId);
        const child = byId.get(rel.targetId);
        if (!child) continue;
        slotChildren.add(child.id);
        globalChildren.add(child.id);
        allComponents.set(child.id, child);
        walk(child, depth + 1);
      }
    };
    walk(item.descriptor, 0);
    requiredChildrenBySlot.set(item.slot.slotId, [...slotChildren].sort());
  }

  const installedDeps = new Set(
    (req.projectContext?.installedDependencies ?? []).map((p) => p.trim().toLowerCase()),
  );
  const installedVersions = req.projectContext?.installedDepVersions ?? {};

  const ledgerMap = new Map<
    string,
    {
      packageName: string;
      kind: 'REQUIRED' | 'OPTIONAL' | 'PEER';
      localAvailability: 'INSTALLED' | 'NOT_INSTALLED' | 'UNKNOWN';
      approvalRequired: boolean;
      candidateId?: string;
      spdxId?: string;
      usedBy: Set<string>;
      constraints: Set<string>;
      versionConflicts: Set<string>;
    }
  >();

  const tokenRoles = new Set<string>();
  const seedRoles = new Set<string>();
  const restrictedLicenseComponents: string[] = [];

  for (const d of allComponents.values()) {
    if (isBlockedDescriptor(d)) blockedComponents.push(d.id);
    if (
      d.license.status === 'APPROVED_WITH_RESTRICTIONS' ||
      d.metadata?.licensing.classification === 'RESTRICTED_OPTIONAL'
    ) {
      restrictedLicenseComponents.push(d.id);
    }

    for (const [k, v] of Object.entries(d.tokenDependencies)) {
      if (k === 'noHardcodedValues') continue;
      for (const role of v as string[]) {
        tokenRoles.add(role);
        if (C38_SEED_TOKEN_PATHS.has(role)) seedRoles.add(role);
      }
    }

    const addDep = (
      packageName: string,
      kind: 'REQUIRED' | 'OPTIONAL' | 'PEER',
      localAvailability: 'INSTALLED' | 'NOT_INSTALLED' | 'UNKNOWN',
      approvalRequired: boolean,
      candidateId?: string,
      spdxId?: string,
      versionConstraint?: string,
    ) => {
      const key = packageName.toLowerCase();
      const installedHere = installedDeps.has(key);
      const effAvail = installedHere ? 'INSTALLED' : localAvailability;
      const existing = ledgerMap.get(key);
      const conflicts = new Set<string>();
      if (versionConstraint) {
        const installedVer = installedVersions[packageName];
        if (installedVer && !versionConstraint.includes(installedVer.split('.')[0]!)) {
          conflicts.add(
            `${packageName}: installed '${installedVer}' conflicts with '${versionConstraint}'`,
          );
        }
      }
      if (!existing) {
        const cs = new Set<string>();
        if (versionConstraint) cs.add(versionConstraint);
        ledgerMap.set(key, {
          packageName,
          kind,
          localAvailability: effAvail,
          approvalRequired: effAvail === 'INSTALLED' ? false : approvalRequired,
          ...(candidateId ? { candidateId } : {}),
          ...(spdxId ? { spdxId } : {}),
          usedBy: new Set([d.id]),
          constraints: cs,
          versionConflicts: conflicts,
        });
      } else {
        existing.usedBy.add(d.id);
        if (kind === 'REQUIRED') existing.kind = 'REQUIRED';
        if (effAvail === 'INSTALLED') {
          existing.localAvailability = 'INSTALLED';
          existing.approvalRequired = false;
        } else if (approvalRequired) {
          existing.approvalRequired = true;
        }
        if (versionConstraint) existing.constraints.add(versionConstraint);
        for (const c of conflicts) existing.versionConflicts.add(c);
        if (existing.constraints.size > 1) {
          const majors = new Set(
            [...existing.constraints].map((c) => c.match(/(\d+)\./)?.[1]).filter(Boolean),
          );
          if (majors.size > 1) {
            existing.versionConflicts.add(
              `${packageName}: incompatible requested constraints [${[...existing.constraints].join(' vs ')}]`,
            );
          }
        }
      }
    };

    if (d.metadata) {
      for (const dep of d.metadata.dependencyProfile.requiredDependencies) {
        addDep(
          dep.packageName,
          'REQUIRED',
          dep.localAvailability,
          dep.approvalRequired,
          dep.candidateId,
          dep.spdxId,
          dep.versionConstraint,
        );
      }
      for (const dep of d.metadata.dependencyProfile.optionalDependencies) {
        addDep(
          dep.packageName,
          'OPTIONAL',
          dep.localAvailability,
          dep.approvalRequired,
          dep.candidateId,
          dep.spdxId,
          dep.versionConstraint,
        );
      }
      for (const dep of d.metadata.dependencyProfile.peerDependencies) {
        addDep(
          dep.packageName,
          'PEER',
          dep.localAvailability,
          dep.approvalRequired,
          dep.candidateId,
          dep.spdxId,
          dep.versionConstraint,
        );
      }
    } else {
      for (const dep of d.runtimeDependencies) {
        addDep(
          dep.packageName,
          dep.scope === 'required-when-implemented' ? 'REQUIRED' : 'OPTIONAL',
          dep.installedInWorkspace ? 'INSTALLED' : 'NOT_INSTALLED',
          true,
          dep.candidateId,
          dep.spdxId,
        );
      }
    }
  }

  const ledger: CompositionDependencyLedgerEntry[] = [...ledgerMap.values()]
    .sort((a, b) => a.packageName.localeCompare(b.packageName))
    .map((e) => ({
      packageName: e.packageName,
      kind: e.kind,
      localAvailability: e.localAvailability,
      approvalRequired: e.approvalRequired,
      ...(e.candidateId ? { candidateId: e.candidateId } : {}),
      ...(e.spdxId ? { spdxId: e.spdxId } : {}),
      usedByComponentIds: [...e.usedBy].sort(),
      versionConflicts: [...e.versionConflicts].sort(),
    }));

  const approvalRequiredDeps = ledger
    .filter((e) => e.kind === 'REQUIRED' && e.localAvailability !== 'INSTALLED')
    .map((e) => e.packageName);
  const versionConflictMessages = ledger.flatMap((e) => e.versionConflicts);

  return {
    requiredChildrenBySlot,
    allRequiredChildren: [...globalChildren].sort(),
    allComponentIds: [...allComponents.keys()].sort(),
    tokenRoleUnion: [...tokenRoles].sort(),
    c38SeedRolesUsed: [...seedRoles].sort(),
    ledger,
    requiredPackageCount: ledger.filter((e) => e.kind === 'REQUIRED').length,
    externalPackageCount: ledger.length,
    approvalRequiredDeps,
    restrictedLicenseComponents: [...new Set(restrictedLicenseComponents)].sort(),
    blockedComponents: [...new Set(blockedComponents)].sort(),
    versionConflictMessages,
  };
}

export interface CompositionInvariantResult {
  passed: boolean;
  checks: RankingHardGateCheck[];
  conditions: string[];
  expanded: ExpandedCompositionInfo;
}

/**
 * Evaluates non-compensable whole-page composition invariants.
 * Carefully avoids false accessibility violations (e.g., distinct labelled <nav> landmarks,
 * header+sidebar shells, managed nested dialogs, and confirmed repeated cards remain VALID).
 */
export function evaluateCompositionHardInvariants(
  byId: ReadonlyMap<string, ComponentDescriptor>,
  assignment: ReadonlyArray<{ slot: CompositionPageSlotSpec; descriptor: ComponentDescriptor }>,
  req: PageCompositionRequest,
): CompositionInvariantResult {
  const expanded = expandAndBuildLedger(byId, assignment, req);
  const checks: RankingHardGateCheck[] = [];
  const conditions: string[] = [];

  // 1. Required slots satisfied
  const assignedIds = new Set(assignment.map((a) => a.slot.slotId));
  const missingReqSlots = req.slots
    .filter((s) => s.required && !assignedIds.has(s.slotId))
    .map((s) => s.slotId);
  checks.push(
    makeGate(
      'CG-REQUIRED-SLOTS',
      'All required page slots must receive a valid component assignment.',
      missingReqSlots.length === 0,
      missingReqSlots.length === 0 ? 'VERIFIED' : 'VIOLATED',
      missingReqSlots.length === 0
        ? `All ${req.slots.filter((s) => s.required).length} required slot(s) filled.`
        : `Missing required slot(s): ${missingReqSlots.join(', ')}.`,
    ),
  );

  // 2. Transitive Phase 02.5 quarantine check
  checks.push(
    makeGate(
      'CG-QUARANTINE-CLOSURE',
      'Neither selected components nor their required composition children may reference blocked Phase 02.5 sources.',
      expanded.blockedComponents.length === 0,
      expanded.blockedComponents.length === 0 ? 'VERIFIED' : 'VIOLATED',
      expanded.blockedComponents.length === 0
        ? `Checked ${expanded.allComponentIds.length} component(s) including required DAG children; zero blocked sources.`
        : `Blocked Phase 02.5 component(s) introduced: ${expanded.blockedComponents.join(', ')}.`,
    ),
  );

  // 3. Restricted licenses
  const licFail = expanded.restrictedLicenseComponents.length > 0 && !req.allowRestrictedLicenses;
  if (expanded.restrictedLicenseComponents.length > 0 && req.allowRestrictedLicenses) {
    conditions.push(
      `Restricted optional component(s) require approval: ${expanded.restrictedLicenseComponents.join(', ')}.`,
    );
  }
  checks.push(
    makeGate(
      'CG-LICENSE-CLOSURE',
      'Restricted license components in slots or children require allowRestrictedLicenses=true.',
      !licFail,
      licFail
        ? 'VIOLATED'
        : expanded.restrictedLicenseComponents.length > 0
          ? 'UNVERIFIED'
          : 'VERIFIED',
      expanded.restrictedLicenseComponents.length === 0
        ? 'No restricted license components present.'
        : licFail
          ? `Restricted license component(s) blocked: ${expanded.restrictedLicenseComponents.join(', ')}.`
          : `Conditionally permitted with approval: ${expanded.restrictedLicenseComponents.join(', ')}.`,
    ),
  );

  // 4. Deduplicated dependency budget & conflicts
  const depOverBudget =
    req.maxDependencyCount !== undefined && expanded.externalPackageCount > req.maxDependencyCount;
  const depUnapproved = !req.allowApprovalRequiredDeps && expanded.approvalRequiredDeps.length > 0;
  const depConflict = expanded.versionConflictMessages.length > 0;
  if (!depUnapproved && expanded.approvalRequiredDeps.length > 0) {
    conditions.push(
      `Uninstalled required package(s) require approval: ${expanded.approvalRequiredDeps.join(', ')}.`,
    );
  }
  const depPass = !depOverBudget && !depUnapproved && !depConflict;
  checks.push(
    makeGate(
      'CG-DEP-BUDGET',
      'Deduplicated page dependencies must respect maxDependencyCount, approval policy, and version compatibility.',
      depPass,
      depPass ? 'VERIFIED' : 'VIOLATED',
      depPass
        ? `${expanded.externalPackageCount} deduplicated package(s) across ${expanded.allComponentIds.length} component(s); zero version conflicts.`
        : [
            depOverBudget
              ? `Deduplicated package count ${expanded.externalPackageCount} exceeds maxDependencyCount ${req.maxDependencyCount}.`
              : '',
            depUnapproved
              ? `Unapproved required package(s): ${expanded.approvalRequiredDeps.join(', ')}.`
              : '',
            depConflict ? expanded.versionConflictMessages.join('; ') : '',
          ]
            .filter(Boolean)
            .join(' '),
    ),
  );

  // 5. Framework & server/client compatibility across whole page
  let fwConflict: string | undefined;
  if (req.projectContext?.framework) {
    const targetFw = req.projectContext.framework.trim().toLowerCase();
    for (const a of assignment) {
      const entry = a.descriptor.metadata?.frameworkCompatibility.frameworks.find(
        (f) => f.framework.toLowerCase() === targetFw,
      );
      if (entry?.compatibilityClass === 'UNSUPPORTED') {
        fwConflict = `Slot '${a.slot.slotId}' ('${a.descriptor.id}') is UNSUPPORTED on '${req.projectContext.framework}'.`;
        break;
      }
    }
  }
  if (!fwConflict && req.projectContext?.serverClientRequirement === 'SERVER_SAFE') {
    for (const a of assignment) {
      const suit = a.descriptor.metadata?.frameworkCompatibility.serverClientSuitability;
      if (suit && suit !== 'SERVER_SAFE') {
        fwConflict = `Slot '${a.slot.slotId}' ('${a.descriptor.id}') requires '${suit}', violating SERVER_SAFE page policy.`;
        break;
      }
    }
  }
  checks.push(
    makeGate(
      'CG-RUNTIME-BOUNDARY',
      'All composed slots must satisfy page framework and server/client boundary constraints.',
      !fwConflict,
      fwConflict ? 'VIOLATED' : 'VERIFIED',
      fwConflict ?? 'All assigned components compatible with page framework/runtime boundary.',
    ),
  );

  // 6. Nuanced landmark & focus-trap accessibility invariants (NO false positives!)
  // - Multiple <nav> landmarks WITH distinct labels (e.g. header nav + sidebar nav) are VALID.
  // - Multiple <main> regions without visibility separation are INVALID (WCAG SC 1.3.1 / 4.1.2).
  // - Concurrent unmanaged modal focus traps are INVALID (WCAG SC 2.1.2); managed nested dialogs are VALID.
  const mainSlots = assignment.filter((a) => a.slot.pageRegion === 'main');
  const distinctMainRegions = mainSlots.length;
  // Treat separate slots assigned to `main` region as sections INSIDE a single <main> landmark,
  // unless two full dashboard shells both declare an independent <main> role!
  const shellMainComponents = assignment.filter(
    (a) =>
      a.descriptor.primaryCategory === 'dashboards' &&
      (a.descriptor.accessibility.landmarkOrRole ?? '').toLowerCase().includes('main'),
  );
  const dupMainLandmark = shellMainComponents.length > 1;

  const concurrentUnmanagedModals = assignment.filter(
    (a) =>
      a.descriptor.primaryCategory === 'modals' &&
      a.slot.isModalConcurrent &&
      !a.slot.isNestedDialogManaged,
  );
  const focusTrapConflict = concurrentUnmanagedModals.length > 1;

  const a11yHardPass = !dupMainLandmark && !focusTrapConflict;
  checks.push(
    makeGate(
      'CG-A11Y-STRUCTURAL',
      'Composed page must avoid duplicate main-landmark shells and concurrent unmanaged modal focus traps.',
      a11yHardPass,
      a11yHardPass ? 'VERIFIED' : 'VIOLATED',
      a11yHardPass
        ? `No duplicate <main> shells (${distinctMainRegions} content slot(s) inside main) and no concurrent unmanaged focus traps.`
        : [
            dupMainLandmark
              ? `Multiple dashboard shells declare separate <main> landmarks: ${shellMainComponents.map((x) => x.descriptor.id).join(', ')}.`
              : '',
            focusTrapConflict
              ? `Concurrent unmanaged modal focus traps: ${concurrentUnmanagedModals.map((x) => `${x.slot.slotId}(${x.descriptor.id})`).join(', ')}.`
              : '',
          ]
            .filter(Boolean)
            .join(' '),
    ),
  );

  // 7. Declared mutual incompatibility, locked-slot respect & page-level exclusions (even on locked!)
  let exclFail: string | undefined;
  for (const a of assignment) {
    const d = a.descriptor;
    if (req.excludeIds?.includes(d.id)) {
      exclFail = `Slot '${a.slot.slotId}' component '${d.id}' violates page excludeIds.`;
      break;
    }
    if (
      req.noCarousels &&
      (d.id === 'CMP-INT-CAROUSEL' ||
        d.searchTerms.some((t) => t.toLowerCase().includes('carousel')))
    ) {
      exclFail = `Slot '${a.slot.slotId}' component '${d.id}' violates page noCarousels exclusion.`;
      break;
    }
    if (
      (req.noAnimationRequired || req.designSystemContext?.motionProhibited) &&
      d.metadata &&
      (d.metadata.stylingRequirements.motionRole === 'STATE_TRANSITION' ||
        d.metadata.stylingRequirements.motionRole === 'OVERLAY_DIALOG') &&
      !d.metadata.accessibilityStatus.capabilities.includes('reduced-motion-safe')
    ) {
      exclFail = `Slot '${a.slot.slotId}' component '${d.id}' lacks reduced-motion-safe fallback.`;
      break;
    }
    if (req.noDarkOnly && d.metadata?.stylingRequirements.themeCompatibility === 'DARK_PREFERRED') {
      exclFail = `Slot '${a.slot.slotId}' component '${d.id}' violates page noDarkOnly exclusion.`;
      break;
    }
  }
  checks.push(
    makeGate(
      'CG-PAGE-EXCLUSIONS',
      'No assigned slot (including locked brownfield slots) may violate active page-level exclusions.',
      !exclFail,
      exclFail ? 'VIOLATED' : 'VERIFIED',
      exclFail ?? 'All active page-level exclusions honored across assigned slots.',
    ),
  );

  let lockFail: string | undefined;
  for (const s of req.slots) {
    if (!s.lockedComponentId) continue;
    const assigned = assignment.find((a) => a.slot.slotId === s.slotId);
    if (assigned && assigned.descriptor.id !== s.lockedComponentId) {
      lockFail = `Locked slot '${s.slotId}' must keep '${s.lockedComponentId}', got '${assigned.descriptor.id}'.`;
      break;
    }
  }
  checks.push(
    makeGate(
      'CG-LOCKED-SLOTS',
      'Locked brownfield slots must preserve their assigned existing component.',
      !lockFail,
      lockFail ? 'VIOLATED' : 'VERIFIED',
      lockFail ?? 'All locked brownfield slots preserved.',
    ),
  );

  // 8. Region, orientation, and structural slot-placement compatibility (enforced even on locked slots!)
  const placementFailures: string[] = [];
  const placementConditions: string[] = [];
  for (const a of assignment) {
    const p = evaluateSlotPlacementCompatibility(a.descriptor, {
      slotRole: a.slot.slotRole,
      pageRegion: a.slot.pageRegion,
      orientation: a.slot.orientation,
      preferredRegions: a.slot.preferredRegions,
      prohibitedRegions: a.slot.prohibitedRegions,
      containerWidthPx: a.slot.containerWidthPx,
      isReadOnlySimpleSlot: a.slot.isReadOnlySimpleSlot,
      hasVisualizationSpec: a.slot.visualizationSpec !== undefined,
      vizDataShape: a.slot.visualizationSpec?.dataShape,
    });
    if (p.status === 'INCOMPATIBLE' && !a.slot.allowAdaptedPlacement) {
      placementFailures.push(`[${a.slot.slotId}:${a.descriptor.id}] ${p.reason}`);
    } else if (p.status === 'INCOMPATIBLE' && a.slot.allowAdaptedPlacement) {
      placementConditions.push(
        `Adapted placement override allowed on slot '${a.slot.slotId}' (${a.descriptor.id}): ${p.reason}`,
      );
    } else if (p.status === 'CONDITIONAL_ADAPTATION' || p.status === 'UNKNOWN_COMPATIBILITY') {
      placementConditions.push(
        `Slot '${a.slot.slotId}' (${a.descriptor.id}) placement is ${p.status}: ${p.reason}`,
      );
    }
  }
  conditions.push(...placementConditions);
  checks.push(
    makeGate(
      'CG-PLACEMENT',
      'Assigned components must be structurally compatible with their target region, orientation, and slot responsibility.',
      placementFailures.length === 0,
      placementFailures.length > 0
        ? 'VIOLATED'
        : placementConditions.length > 0
          ? 'UNVERIFIED'
          : 'VERIFIED',
      placementFailures.length === 0
        ? placementConditions.length > 0
          ? `No hard placement incompatibilities (${placementConditions.length} conditional/unknown note(s)).`
          : `All ${assignment.length} assigned slot(s) compatible with region and structural responsibility.`
        : placementFailures.join(' | '),
    ),
  );

  // 9. Mandatory data visualization correctness & readiness (non-compensable!)
  const vizPolicy = evaluateVisualizationPolicy(assignment);
  for (const cond of vizPolicy.conditionalItems) {
    conditions.push(`[${cond.code}] ${cond.message}`);
  }
  checks.push(
    makeGate(
      'CG-VIZ-READINESS',
      'Mandatory visualization correctness conflicts (incompatible units, unseparated currencies, conflicting semantic colors, wrong chart shape on mandatory task, missing required accessible alternative) block composition readiness.',
      vizPolicy.mandatoryConflicts.length === 0,
      !vizPolicy.applicable
        ? 'VERIFIED'
        : vizPolicy.mandatoryConflicts.length > 0
          ? 'VIOLATED'
          : vizPolicy.conditionalItems.length > 0
            ? 'UNVERIFIED'
            : 'VERIFIED',
      !vizPolicy.applicable
        ? 'Not applicable: zero visualization slots on page.'
        : vizPolicy.mandatoryConflicts.length > 0
          ? vizPolicy.mandatoryConflicts.map((c) => `[${c.code}] ${c.message}`).join(' | ')
          : vizPolicy.conditionalItems.length > 0
            ? `No mandatory visualization conflicts; ${vizPolicy.conditionalItems.length} conditional evidence item(s) require verification/approval.`
            : 'All visualization checks satisfy mandatory correctness requirements (static metadata).',
    ),
  );

  // 10. Phase 10.6–10.7 verified implementation closure (slots + required DAG children + locked slots!)
  const verBlockers: string[] = [];
  const eligMap = req.implementationEligibilityById;
  for (const cid of expanded.allComponentIds) {
    const elig = eligMap?.[cid];
    if (elig && !elig.eligible) {
      verBlockers.push(`${cid} (${elig.lifecycleState}): ${elig.reason}`);
    } else if (!elig && req.requireVerifiedImplementations) {
      // Only enforce on assigned slot roots when no managed impl exists for child patterns,
      // unless explicitly tracked as ineligible above.
      const isAssignedRoot = assignment.some((a) => a.descriptor.id === cid);
      if (isAssignedRoot) {
        verBlockers.push(`${cid}: missing verified executable implementation.`);
      }
    }
  }
  checks.push(
    makeGate(
      'CG-VERIFICATION-CLOSURE',
      'Assigned slots and required composition children must not include failed, unverified, quarantined, or stale managed implementations.',
      verBlockers.length === 0,
      verBlockers.length > 0
        ? 'VIOLATED'
        : req.requireVerifiedImplementations
          ? 'VERIFIED'
          : 'UNVERIFIED',
      verBlockers.length > 0
        ? verBlockers.join(' | ')
        : req.requireVerifiedImplementations
          ? `All ${assignment.length} assigned slot(s) backed by verified eligible implementations.`
          : 'Conceptual plan mode or zero ineligible managed implementations detected.',
    ),
  );

  return {
    passed: checks.every((c) => c.passed),
    checks,
    conditions,
    expanded,
  };
}
