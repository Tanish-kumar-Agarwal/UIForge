import type {
  DesignContextConstraint,
  DesignContextDimensionKey,
  DesignContextFactStatus,
  DesignContextFinding,
  DesignContextImplication,
  EpistemicTier,
  ProductSpecification,
  ProjectAnalysisResult,
  RequirementConfidence,
} from '@uiforge/contracts';

/**
 * Verified canonical Phase 05 evidence IDs referenced by Phase 08.2 context intelligence.
 * Every entry matches research/phase-05/06-research-and-evidence/EVIDENCE-REGISTER.json.
 */
export const PHASE05_EVIDENCE = {
  CONTRAST_TEXT_AA: 'EVID-A11Y-001',
  CONTRAST_NON_TEXT_AA: 'EVID-A11Y-002',
  TARGET_SIZE_AA: 'EVID-A11Y-003',
  FOCUS_VISIBLE: 'EVID-A11Y-004',
  KEYBOARD_AND_NAME_ROLE_VALUE: 'EVID-A11Y-005',
  READING_MEASURE: 'EVID-TYP-001',
  LINE_HEIGHT: 'EVID-TYP-002',
  F_PATTERN_SCANNING: 'EVID-HCI-001',
  COGNITIVE_CHUNKING: 'EVID-HCI-002',
  AESTHETIC_USABILITY: 'EVID-HCI-003',
  PREATTENTIVE_FEATURES: 'EVID-HCI-004',
  FITTS_LAW: 'EVID-HCI-005',
  DTCG_THREE_TIER: 'EVID-TOK-001',
  OKLCH_PERCEPTUAL: 'EVID-COL-001',
  CONTAINER_QUERIES: 'EVID-LAY-001',
  BASELINE_GRID_8PX: 'EVID-SYS-001',
  TOUCH_TARGET_44PX: 'EVID-SYS-003',
  ERROR_MESSAGES: 'EVID-SYS-004',
  EMPTY_STATES: 'EVID-SYS-005',
  MOTION_CURVES: 'EVID-SYS-006',
  DATA_TABLE_DENSITY: 'EVID-DOM-001',
  OPTIMISTIC_UI_GUARD: 'EVID-DOM-002',
  MODAL_FOCUS_TRAP: 'EVID-DOM-003',
} as const;

import { classifySegmentIntent } from '../polarity.js';

export const NEGATIVE_VISUAL_REGEX =
  /^(?:avoid|no|never|neither|exclude|without|do\s+not|don't|forbid|prohibit|ban)\b/i;

export interface AnalyzeDesignContextOptions {
  projectAnalysis?: ProjectAnalysisResult;
  engineVersion?: string;
}

export interface DimensionBuilderContext {
  spec: ProductSpecification;
  projectAnalysis?: ProjectAnalysisResult;
  corpusText: string;
}

export function dedupeStrings(items: ReadonlyArray<string>): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of items) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
  }
  return result;
}

export function makeFinding(
  prefix: string,
  index: number,
  params: {
    statement: string;
    factStatus: DesignContextFactStatus;
    epistemicTier: EpistemicTier;
    confidence: RequirementConfidence;
    sourceEvidence: string;
    evidenceIds?: string[];
    limitations?: string;
  },
): DesignContextFinding {
  const seq = String(index).padStart(2, '0');
  return {
    id: `DCXF-${prefix}-${seq}`,
    statement: params.statement,
    factStatus: params.factStatus,
    epistemicTier: params.epistemicTier,
    confidence: params.confidence,
    sourceEvidence: params.sourceEvidence,
    evidenceIds: params.evidenceIds ?? [],
    limitations: params.limitations,
  };
}

export function makeConstraint(
  prefix: string,
  index: number,
  params: {
    statement: string;
    binding: boolean;
    source: string;
    factStatus: DesignContextFactStatus;
    preservedFromId?: string;
  },
): DesignContextConstraint {
  const seq = String(index).padStart(2, '0');
  return {
    id: `DCXC-${prefix}-${seq}`,
    statement: params.statement,
    binding: params.binding,
    source: params.source,
    factStatus: params.factStatus,
    preservedFromId: params.preservedFromId,
  };
}

export function makeImplication(
  prefix: string,
  index: number,
  params: {
    implication: string;
    reason: string;
    affectedDimensions: DesignContextDimensionKey[];
    factStatus: DesignContextFactStatus;
    directionGuidanceHint: string;
  },
): DesignContextImplication {
  const seq = String(index).padStart(2, '0');
  return {
    id: `DCXI-${prefix}-${seq}`,
    implication: params.implication,
    reason: params.reason,
    affectedDimensions: params.affectedDimensions,
    factStatus: params.factStatus,
    directionGuidanceHint: params.directionGuidanceHint,
  };
}

export function buildSpecCorpusText(spec: ProductSpecification): string {
  const parts: string[] = [
    spec.productContext.originalUserIntent,
    spec.productContext.summary,
    ...spec.technicalConstraints.constraints.map((c) => c.statement),
    ...spec.nonFunctionalRequirements.items.map((n) => n.statement),
    ...spec.visualConstraints.items.map((v) => v.statement),
    ...spec.businessGoals.goals.map((g) => g.value),
  ];
  return parts.join('\n').toLowerCase();
}

export function isNegativeVisualStatement(statement: string): boolean {
  const trimmed = statement.trim();
  if (!trimmed) return false;
  if (NEGATIVE_VISUAL_REGEX.test(trimmed)) return true;
  return classifySegmentIntent(trimmed) === 'PROHIBITED';
}

export function deepFreeze<T>(value: T): T {
  if (value === null || typeof value !== 'object') {
    return value;
  }
  Object.freeze(value);
  for (const key of Object.getOwnPropertyNames(value)) {
    const child = (value as Record<string, unknown>)[key];
    if (child !== null && typeof child === 'object' && !Object.isFrozen(child)) {
      deepFreeze(child);
    }
  }
  return value;
}

export function mapProvenanceToFactStatus(
  provenanceTag: 'CONFIRMED' | 'INFERRED' | 'PROPOSED' | 'UNRESOLVED',
): DesignContextFactStatus {
  if (provenanceTag === 'CONFIRMED') return 'VERIFIED_FACT';
  if (provenanceTag === 'INFERRED') return 'CONTEXTUAL_INFERENCE';
  if (provenanceTag === 'PROPOSED') return 'RECOMMENDATION';
  return 'UNKNOWN';
}
