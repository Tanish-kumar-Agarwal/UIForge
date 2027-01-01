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

