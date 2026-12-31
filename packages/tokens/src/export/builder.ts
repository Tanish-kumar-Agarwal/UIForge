import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  DesignSystemExportManifestSchema,
  ErrorCategory,
  ErrorCode,
  UIForgeError,
  type DesignDecisionRecord,
  type DesignSystemExportManifest,
  type ExportArtifactEntry,
  type ExportTargetKind,
} from '@uiforge/contracts';
import { dedupeStrings, deepFreeze, sha256 } from '../utils.js';
import {
  assembleCanonicalTokenGraph,
  assertSafeArtifactFileName,
  type AssembleCanonicalGraphOptions,
  type CanonicalDesignSystemGraph,
} from './canonical-graph.js';
import { emitCssExports } from './css-emitter.js';
import { emitDtcgExports } from './dtcg-emitter.js';
import { emitTailwindExport, type TailwindTargetOption } from './tailwind-emitter.js';
import { emitTypeScriptExport } from './ts-emitter.js';

export interface ExportDesignSystemOptions extends AssembleCanonicalGraphOptions {
  tailwindTarget?: TailwindTargetOption;
  allowOverwriteExistingConfig?: boolean;
  includeManifestFile?: boolean;
}

export interface ExportDesignSystemResult {
  manifest: DesignSystemExportManifest;
  files: Record<string, string>;
  graph: CanonicalDesignSystemGraph;
}

export interface SafeWritePlanEntry {
  fileName: string;
  destinationPath: string;
  action: 'CREATE' | 'COLLISION_BLOCKED' | 'OVERWRITE_AUTHORIZED';
  byteLength: number;
  contentHash: string;
}

export interface SafeExportWritePlan {
  targetDir: string;
  safeToApply: boolean;
  dryRun: true;
  entries: SafeWritePlanEntry[];
  collisions: string[];
  errors: string[];
}

function makeArtifactEntry(
  target: ExportTargetKind,
  fileName: string,
  mediaType: string,
  content: string,
  tokenCount: number,
  warnings: string[] = [],
  unsupportedRepresentations: string[] = [],
): ExportArtifactEntry {
  assertSafeArtifactFileName(fileName);
  return {
    target,
    fileName,
    mediaType,
    contentHash: sha256(content),
    byteLength: Buffer.byteLength(content, 'utf8'),
    tokenCount,
    warnings: dedupeStrings(warnings),
    unsupportedRepresentations: dedupeStrings(unsupportedRepresentations),
  };
}

/**
 * Generates all authorized Phase 09.6 export targets in memory from ONE canonical
 * validated token graph (Contracts 38–42). Zero filesystem mutations occur here.
 */
export function exportDesignSystem(
  rawDecision: DesignDecisionRecord,
  options: ExportDesignSystemOptions = {},
): ExportDesignSystemResult {
  const graph = assembleCanonicalTokenGraph(rawDecision, options);
  const files: Record<string, string> = {};
  const artifacts: ExportArtifactEntry[] = [];
  const targetsSet = new Set<ExportTargetKind>();
  const globalWarnings: string[] = [...graph.warnings];

  // 1. PH09.6-01 & PH09.6-05: CSS Custom Properties & Theme Definitions
  const cssRes = emitCssExports(graph);
  files['tokens.css'] = cssRes.tokensCss;
  targetsSet.add('css');
  artifacts.push(
    makeArtifactEntry(
      'css',
      'tokens.css',
      'text/css',
      cssRes.tokensCss,
      graph.entries.length,
      cssRes.warnings,
      cssRes.unsupportedRepresentations,
    ),
  );

  files['themes.css'] = cssRes.themesCss;
  targetsSet.add('themes');
  artifacts.push(
    makeArtifactEntry(
      'themes',
      'themes.css',
      'text/css',
      cssRes.themesCss,
      graph.themes.reduce((acc, t) => acc + Object.keys(t.theme.overrides).length, 0),
    ),
  );
  globalWarnings.push(...cssRes.warnings);

  // 2. PH09.6-02: Conditional Tailwind v4 / v3 integration
  const twRes = emitTailwindExport(graph, {
    projectAnalysis: options.projectAnalysis,
    tailwindTarget: options.tailwindTarget,
    allowOverwriteExistingConfig: options.allowOverwriteExistingConfig,
  });
  if (twRes.policy.emitted && twRes.fileName && twRes.content) {
    const targetKind: ExportTargetKind =
      twRes.policy.detectedVersion === 'v4' ? 'tailwind-v4' : 'tailwind-v3';
    files[twRes.fileName] = twRes.content;
    targetsSet.add(targetKind);
    artifacts.push(
      makeArtifactEntry(
        targetKind,
        twRes.fileName,
        targetKind === 'tailwind-v4' ? 'text/css' : 'application/javascript',
        twRes.content,
        graph.entries.length,
        twRes.warnings,
        twRes.unsupportedRepresentations,
      ),
    );
  }
  globalWarnings.push(...twRes.warnings);

  // 3. PH09.6-03: DTCG 2025.10 Format & Color Module JSON + per-theme docs
  const dtcgRes = emitDtcgExports(graph);
  files[dtcgRes.mainFileName] = dtcgRes.mainJson;
  targetsSet.add('dtcg-json');
  artifacts.push(
    makeArtifactEntry(
      'dtcg-json',
      dtcgRes.mainFileName,
      'application/json',
      dtcgRes.mainJson,
      dtcgRes.tokenCount,
      dtcgRes.warnings,
      dtcgRes.unsupportedRepresentations,
    ),
  );
  for (const [themeFile, content] of Object.entries(dtcgRes.themeFiles).sort(([a], [b]) =>
    a.localeCompare(b),
  )) {
    files[themeFile] = content;
    artifacts.push(
      makeArtifactEntry(
        'themes',
        themeFile,
        'application/json',
        content,
        Object.keys(
          graph.themes.find((t) => themeFile === `themes/${t.theme.themeId}.tokens.json`)?.theme
            .overrides ?? {},
        ).length,
      ),
    );
  }

  // 4. PH09.6-04: Strongly typed TypeScript token objects
  const tsRes = emitTypeScriptExport(graph);
  files[tsRes.fileName] = tsRes.content;
  targetsSet.add('typescript');
  artifacts.push(
    makeArtifactEntry(
      'typescript',
      tsRes.fileName,
      'text/typescript',
      tsRes.content,
      tsRes.tokenCount,
    ),
  );

  // Deterministic artifact sort
  artifacts.sort((a, b) => a.fileName.localeCompare(b.fileName));

  const body: Omit<DesignSystemExportManifest, 'exportId' | 'integrityHash'> = {
    $schema: 'https://schemas.uiforge.dev/v1/design-system-export.json',
    exportVersion: '1.0.0',
    engineVersion: options.engineVersion ?? '0.1.0',
    readinessStatus: graph.readinessStatus,
    provenance: {
      decisionId: graph.decision.decisionId,
      decisionHash: graph.decision.decisionHash,
      specificationRevision: graph.decision.provenance.specificationRevision,
      specificationHash: graph.decision.provenance.specificationHash,
      selectedDirectionIds: [...graph.decision.selectedDirectionIds],
      canonicalGraphHash: graph.canonicalGraphHash,
      ...(graph.baseArchitecture
        ? { baseArchitectureId: graph.baseArchitecture.architectureId }
        : {}),
      ...(graph.typographySystem ? { typographyId: graph.typographySystem.typographyId } : {}),
      ...(graph.colorSystem ? { colorId: graph.colorSystem.colorId } : {}),
      ...(graph.layoutSystem ? { layoutId: graph.layoutSystem.layoutId } : {}),
      ...(graph.motionSystem ? { motionId: graph.motionSystem.motionId } : {}),
    },
    decisionGate: graph.eligibility,
    dtcgSpecVersion: '2025.10-community-group-report',
    tailwindPolicy: twRes.policy,
    themePolicy: {
      requestedMode: graph.requestedThemeMode,
      modeResolution: graph.modeResolution,
      authorizedThemeIds: [...graph.authorizedThemeIds],
      prohibitedThemeModes: [...graph.prohibitedThemeModes],
      systemPreferenceSupported: graph.systemPreferenceSupported,
      parityVerified: graph.themeParityVerified,
    },
    zeroMotionEnforced: graph.zeroMotionEnforced,
    targets: [...targetsSet].sort(),
    artifacts,
    supersededSeedPaths: [...graph.supersededSeedPaths],
    preservedMetadataKeys: [
      'dev.uiforge.canonicalGraphHash',
      'dev.uiforge.provenance',
      'dev.uiforge.layout',
      'dev.uiforge.nonDtcgEasings',
      'dev.uiforge.motionPolicy',
      'dev.uiforge.reducedMotionPolicy',
    ],
    warnings: dedupeStrings(globalWarnings),
    deferredCapabilities: [
      'Style Dictionary v5.8.0 CLI compilation is deferred (not installed in this zero-new-dependency milestone); emitted DTCG 2025.10 JSON is formatted for native consumption.',
      'Live browser computed-style verification via Playwright is deferred unless a browser runner is installed.',
    ],
    limitations: [
      'Export artifacts derive from static validated tokens; runtime browser rendering, zoom reflow, and flash rates remain unverified.',
      'integrityHash and contentHash provide SHA-256 tamper-evidence/reproducibility only — NOT cryptographic user-approval authentication.',
      'DTCG 2025.10 is a Design Tokens Community Group specification/report (not a W3C Recommendation).',
    ],
  };

  const hash = sha256(body);
  const full = {
    ...body,
    exportId: `EXP-${hash.slice(0, 12).toUpperCase()}`,
    integrityHash: hash,
  };

  const parsed = DesignSystemExportManifestSchema.safeParse(full);
  if (!parsed.success) {
    throw new UIForgeError({
      code: ErrorCode.ERR_VALIDATION_TOKEN_SYNTAX,
      category: ErrorCategory.VALIDATION,
      message: `Generated export manifest failed Contract 43 validation: ${parsed.error.issues[0]?.message ?? 'invalid schema'}`,
    });
  }

  if (options.includeManifestFile) {
    files['export-manifest.json'] = `${JSON.stringify(parsed.data, null, 2)}\n`;
  }

  return {
    manifest: deepFreeze(parsed.data),
    files: deepFreeze(files),
    graph,
  };
}

/**
 * Verifies Contract 43 schema validity and SHA-256 integrity of an export manifest.
 */
export function verifyExportManifestIntegrity(raw: unknown): {
  valid: boolean;
  reason?: string;
} {
  const parsed = DesignSystemExportManifestSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      valid: false,
      reason: `Contract 43 validation failed: ${parsed.error.issues[0]?.message ?? 'invalid manifest'}`,
    };
  }
  const { exportId, integrityHash, ...body } = parsed.data;
  const recomputed = sha256(body);
  if (recomputed !== integrityHash) {
    return { valid: false, reason: 'Export manifest SHA-256 integrityHash mismatch.' };
  }
  const expectedId = `EXP-${recomputed.slice(0, 12).toUpperCase()}`;
  if (expectedId !== exportId) {
    return {
      valid: false,
      reason: `Export manifest exportId '${exportId}' does not match hash prefix '${expectedId}'.`,
    };
  }
  return { valid: true };
}

/**
 * Produces a read-only filesystem write plan checking path traversal, symlink
 * escapes, and existing file collisions. Performs zero disk writes.
 */
export function planSafeExportWrites(
  exportResult: ExportDesignSystemResult,
  targetDir: string,
  options: { allowOverwrite?: boolean } = {},
): SafeExportWritePlan {
  const resolvedRoot = path.resolve(targetDir);
  const rootExists = fs.existsSync(resolvedRoot);
  const realRoot = rootExists ? fs.realpathSync(resolvedRoot) : resolvedRoot;

  const entries: SafeWritePlanEntry[] = [];
  const collisions: string[] = [];
  const errors: string[] = [];
  const seenLowerPaths = new Set<string>();

  for (const [fileName, content] of Object.entries(exportResult.files).sort(([a], [b]) =>
    a.localeCompare(b),
  )) {
    try {
      assertSafeArtifactFileName(fileName);
    } catch (err) {
      errors.push(err instanceof Error ? err.message : `Unsafe filename '${fileName}'.`);
      continue;
    }

    const lowerKey = fileName.toLowerCase();
    if (seenLowerPaths.has(lowerKey)) {
      collisions.push(fileName);
      errors.push(`Case-insensitive filename collision detected for '${fileName}'.`);
      continue;
    }
    seenLowerPaths.add(lowerKey);

    const dest = path.resolve(realRoot, fileName);
    if (!dest.startsWith(realRoot + path.sep) && dest !== realRoot) {
      errors.push(`Path traversal escape blocked for '${fileName}'.`);
      continue;
    }

    if (fs.existsSync(dest)) {
      try {
        const lstat = fs.lstatSync(dest);
        if (lstat.isSymbolicLink()) {
          errors.push(`Symlink destination blocked for '${fileName}'.`);
          continue;
        }
        const realDest = fs.realpathSync(dest);
        if (!realDest.startsWith(realRoot + path.sep)) {
          errors.push(`Symlink escape detected for '${fileName}'.`);
          continue;
        }
      } catch {
        errors.push(`Cannot safely stat destination '${fileName}'.`);
        continue;
      }

      if (options.allowOverwrite) {
        entries.push({
          fileName,
          destinationPath: dest,
          action: 'OVERWRITE_AUTHORIZED',
          byteLength: Buffer.byteLength(content, 'utf8'),
          contentHash: sha256(content),
        });
      } else {
        collisions.push(fileName);
        entries.push({
          fileName,
          destinationPath: dest,
          action: 'COLLISION_BLOCKED',
          byteLength: Buffer.byteLength(content, 'utf8'),
          contentHash: sha256(content),
        });
      }
    } else {
      entries.push({
        fileName,
        destinationPath: dest,
        action: 'CREATE',
        byteLength: Buffer.byteLength(content, 'utf8'),
        contentHash: sha256(content),
      });
    }
  }

  return {
    targetDir: realRoot,
    safeToApply: errors.length === 0 && collisions.length === 0,
    dryRun: true,
    entries,
    collisions,
    errors,
  };
}

export function renderExportManifestMarkdown(manifest: DesignSystemExportManifest): string {
  const lines: string[] = [
    `# Design System Export Manifest — \`${manifest.exportId}\``,
    '',
    `- **Readiness:** \`${manifest.readinessStatus}\` | **DTCG:** \`${manifest.dtcgSpecVersion}\``,
    `- **Canonical Graph Hash (tamper-evidence only):** \`${manifest.provenance.canonicalGraphHash}\``,
    `- **Targets:** [${manifest.targets.join(', ')}] | **Zero-Motion:** \`${manifest.zeroMotionEnforced}\``,
    `- **Themes:** authorized [${manifest.themePolicy.authorizedThemeIds.join(', ')}], prohibited [${manifest.themePolicy.prohibitedThemeModes.join(', ') || 'none'}], parity \`${manifest.themePolicy.parityVerified}\``,
    `- **Tailwind Policy:** \`${manifest.tailwindPolicy.strategy}\` (detected \`${manifest.tailwindPolicy.detectedVersion}\`, emitted \`${manifest.tailwindPolicy.emitted}\`)`,
    '',
    '## Generated Artifacts',
    '',
    '| File | Target | Bytes | Tokens | SHA-256 (prefix) |',
    '| :--- | :--- | ---: | ---: | :--- |',
  ];
  for (const a of manifest.artifacts) {
    lines.push(
      `| \`${a.fileName}\` | ${a.target} | ${a.byteLength} | ${a.tokenCount} | \`${a.contentHash.slice(0, 12)}\` |`,
    );
  }
  return lines.join('\n');
}
