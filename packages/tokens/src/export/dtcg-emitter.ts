import { ErrorCategory, ErrorCode, UIForgeError } from '@uiforge/contracts';
import { serializeValueToDtcg202510, validateDtcgDocument } from '../dtcg.js';
import type { CanonicalDesignSystemGraph } from './canonical-graph.js';

export interface DtcgBundleResult {
  mainFileName: string;
  mainJson: string;
  mainDocument: Record<string, unknown>;
  themeFiles: Record<string, string>;
  themeDocuments: Record<string, Record<string, unknown>>;
  tokenCount: number;
  warnings: string[];
  unsupportedRepresentations: string[];
}

function setNested(
  root: Record<string, unknown>,
  path: string,
  leaf: Record<string, unknown>,
): void {
  const parts = path.split('.');
  let cursor = root;
  for (let i = 0; i < parts.length - 1; i++) {
    const seg = parts[i]!;
    if (seg === '__proto__' || seg === 'constructor' || seg === 'prototype') {
      throw new UIForgeError({
        code: ErrorCode.ERR_SECURITY_TOKEN_TAMPERED,
        category: ErrorCategory.SECURITY,
        message: `Forbidden DTCG path segment '${seg}' in '${path}'.`,
      });
    }
    const existing = cursor[seg];
    if (
      existing !== undefined &&
      (typeof existing !== 'object' || existing === null || '$value' in existing)
    ) {
      throw new UIForgeError({
        code: ErrorCode.ERR_VALIDATION_TOKEN_SYNTAX,
        category: ErrorCategory.VALIDATION,
        message: `DTCG leaf/group collision at segment '${seg}' in path '${path}'.`,
      });
    }
    if (existing === undefined) cursor[seg] = {};
    cursor = cursor[seg] as Record<string, unknown>;
  }
  const leafKey = parts[parts.length - 1]!;
  if (leafKey in cursor) {
    throw new UIForgeError({
      code: ErrorCode.ERR_VALIDATION_TOKEN_SYNTAX,
      category: ErrorCategory.VALIDATION,
      message: `Duplicate DTCG leaf token '${path}'.`,
    });
  }
  cursor[leafKey] = leaf;
}

/**
 * Generates one portable DTCG 2025.10 Format & Color Module JSON document
 * plus standalone per-theme override documents from the canonical token graph.
 * Strictly validates every emitted document with `validateDtcgDocument(..., { mode: '2025.10' })`.
 */
export function emitDtcgExports(graph: CanonicalDesignSystemGraph): DtcgBundleResult {
  const warnings: string[] = [];
  const unsupportedRepresentations: string[] = [];

  const nonDtcgEasings = graph.motionSystem?.easingRoles.filter((e) => !e.dtcgCompatible) ?? [];
  for (const e of nonDtcgEasings) {
    unsupportedRepresentations.push(
      `motion.easing.${e.role} (${e.kind}) stored in $extensions['dev.uiforge'].nonDtcgEasings (outside DTCG 2025.10 cubicBezier).`,
    );
  }

  const fluidScales =
    graph.layoutSystem?.responsiveStrategy.responsiveTokens.fluidScales ??
    graph.baseArchitecture?.categories.responsive.fluidScales ??
    [];
  if (fluidScales.length > 0) {
    unsupportedRepresentations.push(
      `${fluidScales.length} fluid clamp() scale(s) stored in $extensions['dev.uiforge'].responsive.fluidScales (outside DTCG 2025.10 dimension).`,
    );
  }

  const mainDocument: Record<string, unknown> = {
    $schema: 'https://www.designtokens.org/schemas/2025.10/format.json',
    $description:
      'UIForge Canonical Design System exported as DTCG 2025.10 Format & Color Module JSON (Community Group report, not a W3C Recommendation).',
    $extensions: {
      'dev.uiforge': {
        canonicalGraphHash: graph.canonicalGraphHash,
        dtcgSpecVersion: '2025.10-community-group-report',
        readinessStatus: graph.readinessStatus,
        zeroMotionEnforced: graph.zeroMotionEnforced,
        authorizedThemeIds: graph.authorizedThemeIds,
        prohibitedThemeModes: graph.prohibitedThemeModes,
        supersededSeedPaths: graph.supersededSeedPaths,
        provenance: {
          decisionId: graph.decision.decisionId,
          decisionHash: graph.decision.decisionHash,
          specificationRevision: graph.decision.provenance.specificationRevision,
          specificationHash: graph.decision.provenance.specificationHash,
          selectedDirectionIds: graph.decision.selectedDirectionIds,
        },
        ...(graph.layoutSystem
          ? {
              layout: {
                contentWidths: graph.layoutSystem.contentWidths,
                gridSystems: graph.layoutSystem.gridSystems,
                containers: graph.layoutSystem.containers,
                responsive: graph.layoutSystem.responsiveStrategy.responsiveTokens,
              },
            }
          : {}),
        ...(graph.motionSystem
          ? {
              nonDtcgEasings,
              motionPolicy: graph.motionSystem.animationPolicy,
              reducedMotionPolicy: graph.motionSystem.reducedMotionPolicy,
            }
          : {}),
      },
    },
  };

  for (const entry of graph.entries) {
    const t = entry.token;
    setNested(mainDocument, t.path, {
      $type: t.$type,
      $value: serializeValueToDtcg202510(t.$type, t.$value, t.path),
      $description: t.$description,
      ...(t.deprecated ? { $deprecated: t.deprecationMessage ?? true } : {}),
      $extensions: {
        'dev.uiforge': {
          id: t.id,
          tier: t.tier,
          origin: t.origin,
          evidenceIds: [...t.evidenceIds],
        },
      },
    });
  }

  const mainVal = validateDtcgDocument(mainDocument, { mode: '2025.10' });
  if (!mainVal.valid) {
    throw new UIForgeError({
      code: ErrorCode.ERR_VALIDATION_TOKEN_SYNTAX,
      category: ErrorCategory.VALIDATION,
      message: `Exported DTCG 2025.10 main document failed round-trip validation: ${mainVal.issues
        .filter((i) => i.severity === 'ERROR')
        .map((i) => i.message)
        .join('; ')}`,
    });
  }

  // Standalone per-theme DTCG documents (no invented $theme keys!)
  const themeDocuments: Record<string, Record<string, unknown>> = {};
  const themeFiles: Record<string, string> = {};

  for (const t of graph.themes) {
    const doc: Record<string, unknown> = {
      $schema: 'https://www.designtokens.org/schemas/2025.10/format.json',
      $description: `Standalone DTCG 2025.10 theme override document for '${t.theme.themeId}' (${t.theme.polarity}).`,
      $extensions: {
        'dev.uiforge': {
          canonicalGraphHash: graph.canonicalGraphHash,
          themeId: t.theme.themeId,
          polarity: t.theme.polarity,
          mode: t.theme.mode,
          isBase: t.theme.isBase,
        },
      },
    };

    const sourcePairs =
      Object.keys(t.theme.overrides).length > 0
        ? Object.entries(t.theme.overrides).sort(([a], [b]) => a.localeCompare(b))
        : graph.entries
            .filter((e) => e.token.tier === 'semantic' && e.token.$type === 'color')
            .map((e) => [e.token.path, e.token.$value] as const);

    for (const [semPath, rawVal] of sourcePairs) {
      const target = graph.entryByPath.get(semPath);
      if (!target) continue;
      const resolvedVal = t.overridesResolved[semPath] ?? target.resolvedValue;
      setNested(doc, semPath, {
        $type: target.token.$type,
        $value: serializeValueToDtcg202510(target.token.$type, resolvedVal, semPath),
        $description: `Resolved '${t.theme.themeId}' value (source: ${typeof rawVal === 'string' ? rawVal : semPath}).`,
      });
    }

    const tVal = validateDtcgDocument(doc, { mode: '2025.10' });
    if (!tVal.valid) {
      throw new UIForgeError({
        code: ErrorCode.ERR_VALIDATION_TOKEN_SYNTAX,
        category: ErrorCategory.VALIDATION,
        message: `Theme DTCG document '${t.theme.themeId}' failed validation: ${tVal.issues
          .filter((i) => i.severity === 'ERROR')
          .map((i) => i.message)
          .join('; ')}`,
      });
    }

    const fileName = `themes/${t.theme.themeId}.tokens.json`;
    themeDocuments[fileName] = doc;
    themeFiles[fileName] = `${JSON.stringify(doc, null, 2)}\n`;
  }

  return {
    mainFileName: 'design-tokens.tokens.json',
    mainJson: `${JSON.stringify(mainDocument, null, 2)}\n`,
    mainDocument,
    themeFiles,
    themeDocuments,
    tokenCount: graph.entries.length,
    warnings,
    unsupportedRepresentations,
  };
}
