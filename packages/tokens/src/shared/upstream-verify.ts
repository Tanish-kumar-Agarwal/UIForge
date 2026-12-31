import {
  ColorSystemSchema,
  LayoutSystemSchema,
  MotionSystemSchema,
  TypographySystemSchema,
  type ColorSystem,
  type DesignDecisionRecord,
  type DesignTokenArchitecture,
  type LayoutSystem,
  type MotionSystem,
  type TokenDefinition,
  type TypographySystem,
} from '@uiforge/contracts';
import { extractAliasTarget, sha256 } from '../utils.js';

export interface IntegrityCheckResult {
  valid: boolean;
  reason?: string;
}

function checkBaseIntegrity(
  parsed: {
    id: string;
    hash: string;
    readinessStatus: string;
    provenance: {
      decisionId: string;
      decisionHash: string;
      specificationRevision: number;
      specificationHash: string;
    };
    body: Record<string, unknown>;
  },
  label: string,
  prefix: string,
  decision: DesignDecisionRecord,
): IntegrityCheckResult {
  const recomputed = sha256(parsed.body);
  if (recomputed !== parsed.hash) {
    return {
      valid: false,
      reason: `Supplied ${label} SHA-256 hash mismatch (tampered payload).`,
    };
  }
  const expectedId = `${prefix}-${recomputed.slice(0, 12).toUpperCase()}`;
  if (expectedId !== parsed.id) {
    return {
      valid: false,
      reason: `Supplied ${label} ID '${parsed.id}' does not match hash prefix '${expectedId}'.`,
    };
  }
  if (parsed.readinessStatus !== 'IMPLEMENTATION_READY') {
    return {
      valid: false,
      reason: `Supplied ${label} readinessStatus is '${parsed.readinessStatus}', not 'IMPLEMENTATION_READY'.`,
    };
  }
  if (
    parsed.provenance.decisionId !== decision.decisionId ||
    parsed.provenance.decisionHash !== decision.decisionHash
  ) {
    return {
      valid: false,
      reason: `Supplied ${label} belongs to a different DesignDecisionRecord (${parsed.provenance.decisionId} != ${decision.decisionId}).`,
    };
  }
  if (
    parsed.provenance.specificationRevision !== decision.provenance.specificationRevision ||
    parsed.provenance.specificationHash !== decision.provenance.specificationHash
  ) {
    return {
      valid: false,
      reason: `Supplied ${label} is stale or belongs to a different ProductSpecification (${parsed.provenance.specificationRevision} != ${decision.provenance.specificationRevision}).`,
    };
  }
  return { valid: true };
}

export function verifyUpstreamTypography(
  raw: TypographySystem,
  decision: DesignDecisionRecord,
): IntegrityCheckResult {
  const parsed = TypographySystemSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      valid: false,
      reason: `Supplied TypographySystem failed Contract 39 validation: ${parsed.error.issues[0]?.message ?? 'invalid structure'}`,
    };
  }
  const { typographyId, typographyHash, ...body } = parsed.data;
  return checkBaseIntegrity(
    {
      id: typographyId,
      hash: typographyHash,
      readinessStatus: parsed.data.readinessStatus,
      provenance: parsed.data.provenance,
      body,
    },
    'TypographySystem',
    'TYP',
    decision,
  );
}

export function verifyUpstreamColor(
  raw: ColorSystem,
  decision: DesignDecisionRecord,
): IntegrityCheckResult {
  const parsed = ColorSystemSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      valid: false,
      reason: `Supplied ColorSystem failed Contract 40 validation: ${parsed.error.issues[0]?.message ?? 'invalid structure'}`,
    };
  }
  const { colorId, colorHash, ...body } = parsed.data;
  return checkBaseIntegrity(
    {
      id: colorId,
      hash: colorHash,
      readinessStatus: parsed.data.readinessStatus,
      provenance: parsed.data.provenance,
      body,
    },
    'ColorSystem',
    'CLR',
    decision,
  );
}

export function verifyUpstreamLayout(
  raw: LayoutSystem,
  decision: DesignDecisionRecord,
): IntegrityCheckResult {
  const parsed = LayoutSystemSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      valid: false,
      reason: `Supplied LayoutSystem failed Contract 41 validation: ${parsed.error.issues[0]?.message ?? 'invalid structure'}`,
    };
  }
  const { layoutId, layoutHash, ...body } = parsed.data;
  return checkBaseIntegrity(
    {
      id: layoutId,
      hash: layoutHash,
      readinessStatus: parsed.data.readinessStatus,
      provenance: parsed.data.provenance,
      body,
    },
    'LayoutSystem',
    'LAY',
    decision,
  );
}

export function verifyLayoutSystemIntegrity(raw: unknown): IntegrityCheckResult {
  const parsed = LayoutSystemSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      valid: false,
      reason: `Contract 41 schema validation failed: ${parsed.error.issues[0]?.message ?? 'invalid structure'}`,
    };
  }
  const { layoutId, layoutHash, ...body } = parsed.data;
  const recomputed = sha256(body);
  if (recomputed !== layoutHash) {
    return { valid: false, reason: 'LayoutSystem SHA-256 hash mismatch.' };
  }
  const expectedId = `LAY-${recomputed.slice(0, 12).toUpperCase()}`;
  if (expectedId !== layoutId) {
    return {
      valid: false,
      reason: `LayoutSystem layoutId '${layoutId}' does not match hash prefix '${expectedId}'.`,
    };
  }
  return { valid: true };
}

export function verifyMotionSystemIntegrity(raw: unknown): IntegrityCheckResult {
  const parsed = MotionSystemSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      valid: false,
      reason: `Contract 42 schema validation failed: ${parsed.error.issues[0]?.message ?? 'invalid structure'}`,
    };
  }
  const { motionId, motionHash, ...body } = parsed.data;
  const recomputed = sha256(body);
  if (recomputed !== motionHash) {
    return { valid: false, reason: 'MotionSystem SHA-256 hash mismatch.' };
  }
  const expectedId = `MOT-${recomputed.slice(0, 12).toUpperCase()}`;
  if (expectedId !== motionId) {
    return {
      valid: false,
      reason: `MotionSystem motionId '${motionId}' does not match hash prefix '${expectedId}'.`,
    };
  }
  return { valid: true };
}

export interface CombinedTokenGraphResult {
  valid: boolean;
  tokens: TokenDefinition[];
  supersededSeedPaths: string[];
  duplicateIds: Array<{ id: string; firstSource: string; secondSource: string }>;
  conflictingPaths: Array<{
    path: string;
    firstSource: string;
    secondSource: string;
    reason: string;
  }>;
  unresolvedAliases: Array<{ path: string; target: string; source: string }>;
  cycles: string[];
}

/**
 * Merges and validates the combined token graph across Contracts 39–42
 * (TypographySystem, ColorSystem, LayoutSystem, MotionSystem) with optional
 * Contract 38 DesignTokenArchitecture seed precedence.
 *
 * Explicit precedence: authoritative specialized domain engines (C39–C42)
 * supersede overlapping Contract 38 representative seed tokens; superseded
 * seed paths are recorded explicitly rather than silently overwritten.
 * Any collision AMONG C39–C42 fails validation (`valid: false`).
 */
export function mergeAndVerifyDesignSystemTokens(input: {
  baseArchitecture?: DesignTokenArchitecture;
  typographySystem?: TypographySystem;
  colorSystem?: ColorSystem;
  layoutSystem?: LayoutSystem;
  motionSystem?: MotionSystem;
}): CombinedTokenGraphResult {
  const domainGroups: Array<{ label: string; tokens: ReadonlyArray<TokenDefinition> }> = [];
  if (input.typographySystem) {
    domainGroups.push({
      label: 'C39-Typography',
      tokens: [
        ...input.typographySystem.tokenIntegration.primitiveTokens,
        ...input.typographySystem.tokenIntegration.semanticTokens,
        ...input.typographySystem.tokenIntegration.componentTokens,
        ...input.typographySystem.tokenIntegration.compositeTypographyTokens,
      ],
    });
  }
  if (input.colorSystem) {
    domainGroups.push({
      label: 'C40-Color',
      tokens: [
        ...input.colorSystem.tokenIntegration.primitiveTokens,
        ...input.colorSystem.tokenIntegration.semanticTokens,
        ...input.colorSystem.tokenIntegration.componentTokens,
      ],
    });
  }
  if (input.layoutSystem) {
    domainGroups.push({
      label: 'C41-Layout',
      tokens: [
        ...input.layoutSystem.tokenIntegration.primitiveTokens,
        ...input.layoutSystem.tokenIntegration.semanticTokens,
        ...input.layoutSystem.tokenIntegration.componentTokens,
      ],
    });
  }
  if (input.motionSystem) {
    domainGroups.push({
      label: 'C42-Motion',
      tokens: [
        ...input.motionSystem.tokenIntegration.motionTokens.durations,
        ...input.motionSystem.tokenIntegration.motionTokens.easings,
        ...input.motionSystem.tokenIntegration.motionTokens.transitions,
      ],
    });
  }

  const byPath = new Map<string, { source: string; token: TokenDefinition }>();
  const byId = new Map<string, { source: string; token: TokenDefinition }>();
  const duplicateIds: CombinedTokenGraphResult['duplicateIds'] = [];
  const conflictingPaths: CombinedTokenGraphResult['conflictingPaths'] = [];
  const supersededSeedPaths: string[] = [];

  for (const group of domainGroups) {
    for (const tok of group.tokens) {
      const existingPath = byPath.get(tok.path);
      if (existingPath) {
        const sameType = existingPath.token.$type === tok.$type;
        const sameVal = JSON.stringify(existingPath.token.$value) === JSON.stringify(tok.$value);
        if (!sameType || !sameVal) {
          conflictingPaths.push({
            path: tok.path,
            firstSource: existingPath.source,
            secondSource: group.label,
            reason: !sameType
              ? `Type mismatch (${existingPath.token.$type} vs ${tok.$type})`
              : 'Value mismatch between authoritative domain engines',
          });
        }
      } else {
        byPath.set(tok.path, { source: group.label, token: tok });
      }
      const existingId = byId.get(tok.id);
      if (existingId) {
        duplicateIds.push({
          id: tok.id,
          firstSource: existingId.source,
          secondSource: group.label,
        });
      } else {
        byId.set(tok.id, { source: group.label, token: tok });
      }
    }
  }

  // Optionally fill non-overlapping gaps from Contract 38 seed (never overwriting C39–C42)
  if (input.baseArchitecture) {
    const seedToks: TokenDefinition[] = [
      ...input.baseArchitecture.categories.primitive,
      ...input.baseArchitecture.categories.semantic,
      ...input.baseArchitecture.categories.component,
      ...input.baseArchitecture.categories.motion.durations,
      ...input.baseArchitecture.categories.motion.easings,
      ...input.baseArchitecture.categories.motion.transitions,
    ];
    for (const tok of seedToks) {
      if (byPath.has(tok.path) || byId.has(tok.id)) {
        supersededSeedPaths.push(tok.path);
        continue;
      }
      byPath.set(tok.path, { source: 'C38-Seed', token: tok });
      byId.set(tok.id, { source: 'C38-Seed', token: tok });
    }
  }

  // Verify alias targets and cycle freedom across the merged graph
  const unresolvedAliases: CombinedTokenGraphResult['unresolvedAliases'] = [];
  const collectAliases = (val: unknown): string[] => {
    const out: string[] = [];
    if (typeof val === 'string') {
      const target = extractAliasTarget(val);
      if (target) out.push(target);
    } else if (val && typeof val === 'object' && !Array.isArray(val)) {
      for (const child of Object.values(val)) {
        out.push(...collectAliases(child));
      }
    }
    return out;
  };

  for (const [p, entry] of byPath.entries()) {
    for (const target of collectAliases(entry.token.$value)) {
      if (!byPath.has(target)) {
        unresolvedAliases.push({ path: p, target, source: entry.source });
      }
    }
  }

  const cycles: string[] = [];
  const state = new Map<string, 0 | 1 | 2>();
  const dfs = (node: string, trail: string[]): void => {
    state.set(node, 1);
    const entry = byPath.get(node);
    if (entry) {
      for (const target of collectAliases(entry.token.$value)) {
        if (!byPath.has(target)) continue;
        const st = state.get(target) ?? 0;
        if (st === 1) {
          cycles.push([...trail, target].join(' -> '));
        } else if (st === 0) {
          dfs(target, [...trail, target]);
        }
      }
    }
    state.set(node, 2);
  };
  for (const p of byPath.keys()) {
    if ((state.get(p) ?? 0) === 0) dfs(p, [p]);
  }

  const valid =
    duplicateIds.length === 0 &&
    conflictingPaths.length === 0 &&
    unresolvedAliases.length === 0 &&
    cycles.length === 0;

  return {
    valid,
    tokens: [...byPath.values()].map((e) => e.token),
    supersededSeedPaths,
    duplicateIds,
    conflictingPaths,
    unresolvedAliases,
    cycles,
  };
}
