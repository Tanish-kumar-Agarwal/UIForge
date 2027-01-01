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
import { MAX_RECURSION_DEPTH } from '../shared/security.js';
import { C38_SEED_TOKEN_PATHS } from '../shared/validation.js';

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

