import {
  ErrorCategory,
  ErrorCode,
  ReferenceInputSchema,
  ReferenceIntelligenceReportSchema,
  UIForgeError,
  type AnalyzedReferenceItem,
  type ReferenceConflict,
  type ReferenceInput,
  type ReferenceIntelligenceReport,
  type SecurityFlag,
} from '@uiforge/contracts';
import { dedupeStrings, deepFreeze } from '../design-context/shared.js';
import { analyzeSingleReference, type ReferenceAnalyzerAdapters } from './extractors.js';
import { MAX_REFERENCE_COUNT } from './security.js';

export interface AnalyzeReferencesOptions {
  adapters?: ReferenceAnalyzerAdapters;
  engineVersion?: string;
}

function detectReferenceConflicts(
  items: ReadonlyArray<AnalyzedReferenceItem>,
): ReferenceConflict[] {
  const conflicts: ReferenceConflict[] = [];
  let idx = 1;
  const active = items.filter((i) => i.status === 'ANALYZED' || i.status === 'PARTIAL_EXTRACTION');

  // 1. Theme-mode contradictions across references (especially mandatory brand vs inspiration)
  for (let i = 0; i < active.length; i++) {
    for (let j = i + 1; j < active.length; j++) {
      const a = active[i]!;
      const b = active[j]!;
      if (
        (a.detectedThemeHint === 'LIGHT' && b.detectedThemeHint === 'DARK') ||
        (a.detectedThemeHint === 'DARK' && b.detectedThemeHint === 'LIGHT')
      ) {
        const isBrandConflict =
          a.authority === 'MANDATORY_BRAND_REQUIREMENT' ||
          b.authority === 'MANDATORY_BRAND_REQUIREMENT';
        conflicts.push({
          id: `RCF-${String(idx++).padStart(2, '0')}`,
          severity: isBrandConflict ? 'HIGH' : 'MEDIUM',
          summary: `Theme hint conflict: '${a.label}' signals ${a.detectedThemeHint} while '${b.label}' signals ${b.detectedThemeHint}.`,
          leftReferenceId: a.referenceId,
          rightReferenceId: b.referenceId,
          resolutionGuidance: isBrandConflict
            ? 'Mandatory user-approved brand guideline takes precedence over optional inspiration.'
            : 'Clarify whether LIGHT, DARK, or DUAL theme should govern.',
        });
      }
    }
  }

  // 2. Mandatory brand prohibition ("never use dark mode", "no playful") vs inspiration cue
  const mandatories = active.filter((i) => i.authority === 'MANDATORY_BRAND_REQUIREMENT');
  const others = active.filter((i) => i.authority !== 'MANDATORY_BRAND_REQUIREMENT');
  for (const m of mandatories) {
    const mLower = m.mandatoryConstraints.join(' | ').toLowerCase();
    for (const o of others) {
      const oLower = [
        ...o.extractedCharacteristics.brandExpression,
        ...o.extractedCharacteristics.colorRelationships,
        ...o.extractedCharacteristics.motionCues,
      ]
        .join(' | ')
        .toLowerCase();
      if (
        /\b(?:never|no|do\s+not|prohibit)\b[^|]{0,30}\bdark\s+mode\b/.test(mLower) &&
        o.detectedThemeHint === 'DARK'
      ) {
        conflicts.push({
          id: `RCF-${String(idx++).padStart(2, '0')}`,
          severity: 'HIGH',
          summary: `Approved brand rule in '${m.label}' prohibits dark mode, conflicting with dark-theme cue in '${o.label}'.`,
          leftReferenceId: m.referenceId,
          rightReferenceId: o.referenceId,
          resolutionGuidance:
            'Discard dark-theme styling from the optional reference and honor approved brand rules.',
        });
      }
      if (
        /\b(?:never|no|do\s+not|prohibit)\b[^|]{0,30}\bplayful\b/.test(mLower) &&
        /\bplayful\b/.test(oLower)
      ) {
        conflicts.push({
          id: `RCF-${String(idx++).padStart(2, '0')}`,
          severity: 'HIGH',
          summary: `Approved brand rule in '${m.label}' prohibits playful tone, conflicting with '${o.label}'.`,
          leftReferenceId: m.referenceId,
          rightReferenceId: o.referenceId,
          resolutionGuidance:
            'Preserve approved brand restraint and borrow only neutral structural principles.',
        });
      }
    }
  }

  return conflicts;
}

/**
 * Analyzes up to 20 untrusted design references across all five Phase 08.5 source types
 * (uploaded screenshots, website URLs, design inspirations, Figma exports, brand guidelines).
 *
 * Security guarantees:
 * - Strictly local-first: zero silent network retrieval or proprietary Figma API calls.
 * - Rejects SSRF/private IPs, unsafe schemes, embedded credentials, path traversal, and spoofed image headers.
 * - Sanitizes prompt injections and redacts secrets via `sanitizeUntrustedText()`.
 * - Translates cues into original adaptable guidance without cloning proprietary designs.
 */
export async function analyzeDesignReferences(
  rawInputs: ReadonlyArray<ReferenceInput>,
  options: AnalyzeReferencesOptions = {},
): Promise<ReferenceIntelligenceReport> {
  if (!Array.isArray(rawInputs)) {
    throw new UIForgeError({
      code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
      category: ErrorCategory.VALIDATION,
      message: 'Reference inputs must be an array.',
    });
  }
  if (rawInputs.length > MAX_REFERENCE_COUNT) {
    throw new UIForgeError({
      code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
      category: ErrorCategory.SECURITY,
      message: `Reference count (${rawInputs.length}) exceeds maximum bounded limit (${MAX_REFERENCE_COUNT}).`,
    });
  }

  const seenIds = new Set<string>();
  const validatedInputs: ReferenceInput[] = [];
  for (const raw of rawInputs) {
    const parsed = ReferenceInputSchema.safeParse(raw);
    if (!parsed.success) {
      throw new UIForgeError({
        code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
        category: ErrorCategory.VALIDATION,
        message: 'Reference input failed Contract 35 schema validation.',
        fieldErrors: parsed.error.issues.map((i) => ({
          path: i.path.join('.') || 'reference',
          issue: i.message,
        })),
      });
    }
    if (seenIds.has(parsed.data.referenceId)) {
      throw new UIForgeError({
        code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
        category: ErrorCategory.VALIDATION,
        message: `Duplicate referenceId '${parsed.data.referenceId}' is not permitted.`,
      });
    }
    seenIds.add(parsed.data.referenceId);
    validatedInputs.push(parsed.data);
  }

  const references: AnalyzedReferenceItem[] = [];
  for (const inp of validatedInputs) {
    references.push(await analyzeSingleReference(inp, options.adapters));
  }

  const securityFlags: SecurityFlag[] = references.flatMap((r) => r.securityFlags);
  const mandatoryBrandRules = dedupeStrings(
    references
      .filter((r) => r.authority === 'MANDATORY_BRAND_REQUIREMENT')
      .flatMap((r) => r.mandatoryConstraints),
  );
  const optionalInspirationGuidance = dedupeStrings(
    references
      .filter((r) => r.authority === 'OPTIONAL_INSPIRATION')
      .flatMap((r) => r.originalAdaptableGuidance),
  );
  const inferredCharacteristicsSummary = dedupeStrings(
    references
      .filter((r) => r.authority === 'INFERRED_CHARACTERISTIC')
      .flatMap((r) => r.originalAdaptableGuidance),
  );
  const conflicts = detectReferenceConflicts(references);
  const attributionNotes = dedupeStrings(
    references.map((r) => `[${r.referenceId}] ${r.licenseOrAttribution}`),
  );

  const unavailableCapabilities: string[] = [];
  if (!options.adapters?.visionAdapter) {
    unavailableCapabilities.push(
      'Computer-vision pixel interpretation for UPLOADED_SCREENSHOT requires an optional external visionAdapter (local engine inspects magic bytes, dimensions, and user annotations only, reporting PARTIAL_EXTRACTION).',
    );
  }
  if (!options.adapters?.urlRetriever) {
    unavailableCapabilities.push(
      'Live HTTP retrieval for WEBSITE_REFERENCE_URL requires networkAuthorized=true and an explicit caller-supplied urlRetriever adapter (local engine analyzes sanitized snapshots only).',
    );
  }
  unavailableCapabilities.push(
    'End-to-end socket-level SSRF / DNS-rebinding enforcement (DNS pinning, post-connect IP verification, TLS pinning) must be implemented inside the caller egress proxy/urlRetriever; URL-string and resolvedIps checks alone cannot prevent live network rebinding.',
  );
  unavailableCapabilities.push(
    'Direct proprietary Figma Cloud API access is intentionally not implemented; supply local Figma JSON exports.',
  );

  const limitations = dedupeStrings([
    ...references.flatMap((r) => r.limitations),
    'All extracted reference characteristics remain untrusted input signals translated into original guidance — never verbatim copies.',
  ]);

  const report = ReferenceIntelligenceReportSchema.parse({
    $schema: 'https://schemas.uiforge.dev/v1/reference-intelligence.json',
    reportVersion: '1.0.0',
    engineVersion: options.engineVersion ?? '0.1.0',
    references,
    mandatoryBrandRules,
    optionalInspirationGuidance,
    inferredCharacteristicsSummary,
    conflicts,
    originalityGuardrail:
      'Translate extracted structural, typographic, spacing, and contrast principles into original project-native designs. Never reproduce proprietary layouts, trademarks, photography, or copyrighted assets without explicit permission.',
    attributionNotes,
    securityFlags,
    unavailableCapabilities,
    limitations,
  });

  return deepFreeze(report);
}
