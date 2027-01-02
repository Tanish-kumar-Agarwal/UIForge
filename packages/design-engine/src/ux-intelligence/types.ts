import type {
  ColorSystem,
  ComponentDescriptor,
  ComponentVerificationReport,
  InteractionActionObservation,
  LayoutSystem,
  MotionSystem,
  TypographySystem,
  UxArchitecture,
  UxManualReviewItem,
  UxPlaywrightScenarioRun,
} from '@uiforge/contracts';
import { uxSha256 } from '../ux-architecture/normalizer.js';

export const UX_INTELLIGENCE_ENGINE_VERSION = '1.0.0';
export const UX_VERIFICATION_POLICY_VERSION = '2027-ph11.4-v1';

export interface UxContrastPairInput {
  pairId: string;
  theme: 'light' | 'dark';
  role: 'NORMAL_TEXT' | 'LARGE_TEXT' | 'NON_TEXT_UI' | 'FOCUS_INDICATOR';
  foreground: string;
  background: string;
  exceptionNote?: string;
}

export interface UxStaticMarkupSignal {
  hasClickableDiv?: boolean;
  hasLinkAsButton?: boolean;
  hasButtonAsNav?: boolean;
  hasEmptyInteractive?: boolean;
  hasNestedInteractive?: boolean;
  hasConflictingAriaRole?: boolean;
  hasDuplicateIds?: boolean;
  hasPositiveTabindex?: boolean;
  hasPlaceholderOnlyLabel?: boolean;
  hasBrokenLabelAssociation?: boolean;
  hasMissingIconName?: boolean;
  hasLabelInNameMismatch?: boolean;
  hasMissingMainLandmark?: boolean;
  hasRedundantEntry?: boolean;
  hasInaccessibleAuthBarrier?: boolean;
  hasMissingStatusLiveRegion?: boolean;
  hasModalFocusIssues?: boolean;
  hasForbiddenMotionOverride?: boolean;
  measuredTouchTargetFailures?: number;
  subjectId?: string;
}

export interface UxManualReviewEvidenceInput {
  reviewId: string;
  status: UxManualReviewItem['status'];
  sourceRevisionHash: string;
  pageId?: string;
  journeyId?: string;
  reviewerAuthority?: string;
  reviewerKind?: UxManualReviewItem['reviewerKind'];
  reviewDate?: string;
  observedOutput?: string;
  evidenceRef?: string;
  assistiveTech?: string;
  notRequiredJustification?: string;
}

export interface Phase11PipelineInput {
  uxArchitecture: UxArchitecture;
  sourceRevisionHash?: string;
  verificationPolicyVersion?: string;
  typographySystem?: TypographySystem;
  colorSystem?: ColorSystem;
  layoutSystem?: LayoutSystem;
  motionSystem?: MotionSystem;
  componentDescriptors?: ReadonlyArray<ComponentDescriptor>;
  verificationReports?: ReadonlyArray<ComponentVerificationReport>;
  actionObservations?: ReadonlyArray<InteractionActionObservation>;
  playwrightRuns?: ReadonlyArray<UxPlaywrightScenarioRun>;
  contrastPairs?: ReadonlyArray<UxContrastPairInput>;
  staticSignals?: UxStaticMarkupSignal;
  manualReviewEvidence?: ReadonlyArray<UxManualReviewEvidenceInput>;
  authorizedReviewers?: ReadonlyArray<string>;
  requireManualReview?: boolean;
  declareConceptualOnly?: boolean;
  repeatedRowSamples?: ReadonlyArray<{
    pageId: string;
    rowId: string;
    actions: ReadonlyArray<string>;
  }>;
  dynamicOrThirdPartyControls?: ReadonlyArray<string>;
}

export function clampStr(text: string, max = 320): string {
  return text.length <= max ? text : `${text.slice(0, Math.max(0, max - 3))}...`;
}

export function shortHashId(prefix: string, seed: unknown, len = 10): string {
  return `${prefix}-${uxSha256(seed).slice(0, len).toUpperCase()}`;
}

export interface ParsedRgba {
  r: number;
  g: number;
  b: number;
  a: number;
}

export function parseCssColor(raw: string): ParsedRgba | undefined {
  const s = raw.trim().toLowerCase();
  if (!s || /gradient\(|url\(|var\(|transparent|currentcolor|inherit|unset/.test(s)) {
    return undefined;
  }
  const hex3 = /^#([0-9a-f]{3})$/.exec(s);
  if (hex3) {
    const h = hex3[1]!;
    return {
      r: Number.parseInt(h[0]! + h[0]!, 16),
      g: Number.parseInt(h[1]! + h[1]!, 16),
      b: Number.parseInt(h[2]! + h[2]!, 16),
      a: 1,
    };
  }
  const hex6 = /^#([0-9a-f]{6})$/.exec(s);
  if (hex6) {
    const h = hex6[1]!;
    return {
      r: Number.parseInt(h.slice(0, 2), 16),
      g: Number.parseInt(h.slice(2, 4), 16),
      b: Number.parseInt(h.slice(4, 6), 16),
      a: 1,
    };
  }
  const hex8 = /^#([0-9a-f]{8})$/.exec(s);
  if (hex8) {
    const h = hex8[1]!;
    return {
      r: Number.parseInt(h.slice(0, 2), 16),
      g: Number.parseInt(h.slice(2, 4), 16),
      b: Number.parseInt(h.slice(4, 6), 16),
      a: Number.parseInt(h.slice(6, 8), 16) / 255,
    };
  }
  const rgb = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/.exec(s);
  if (rgb) {
    const r = Number.parseFloat(rgb[1]!);
    const g = Number.parseFloat(rgb[2]!);
    const b = Number.parseFloat(rgb[3]!);
    const a = rgb[4] !== undefined ? Number.parseFloat(rgb[4]) : 1;
    if ([r, g, b, a].some((n) => !Number.isFinite(n))) return undefined;
    return { r, g, b, a: Math.max(0, Math.min(1, a)) };
  }
  return undefined;
}

function srgbToLinear(channel255: number): number {
  const c = Math.max(0, Math.min(255, channel255)) / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function relativeLuminance(rgb: { r: number; g: number; b: number }): number {
  return 0.2126 * srgbToLinear(rgb.r) + 0.7152 * srgbToLinear(rgb.g) + 0.0722 * srgbToLinear(rgb.b);
}

/**
 * Exact unrounded WCAG 2.2 relative-luminance contrast ratio.
 * Returns `undefined` when either color is unresolved (gradient/image/var/translucency with alpha<1 on background).
 * Composites semi-transparent foreground cleanly over an opaque resolved background.
 */
export function computeContrastRatioUnrounded(
  foregroundRaw: string,
  backgroundRaw: string,
): number | undefined {
  const fg = parseCssColor(foregroundRaw);
  const bg = parseCssColor(backgroundRaw);
  if (!fg || !bg || bg.a < 1) return undefined;
  const effectiveFg =
    fg.a < 1
      ? {
          r: fg.r * fg.a + bg.r * (1 - fg.a),
          g: fg.g * fg.a + bg.g * (1 - fg.a),
          b: fg.b * fg.a + bg.b * (1 - fg.a),
        }
      : fg;
  const l1 = relativeLuminance(effectiveFg);
  const l2 = relativeLuminance(bg);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

export function medianOf(values: ReadonlyArray<number>): number | undefined {
  if (values.length === 0) return undefined;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}
