import type { VisualCritiqueItem } from '@uiforge/contracts';
import type { VisualCritiqueInput } from './adapters.js';

/**
 * Bounded SHORYA-inspired contextual visual-quality evaluator (Phase 10.7 §24).
 *
 * Principles:
 * - Judges visual craft relative to component purpose & approved Phase 09 design system.
 * - NEVER mandates gradients, glassmorphism, bento grids, huge headings, decorative animation,
 *   excessive shadows, or a universal 70/30 layout ratio.
 * - Subjective observations are strictly non-blocking (`mandatoryBlocker: false`) unless an
 *   explicit design-system or accessibility requirement demands them.
 */
export function evaluateContextualVisualCritique(input: VisualCritiqueInput): VisualCritiqueItem[] {
  const items: VisualCritiqueItem[] = [];
  let seq = 1;
  const nextId = (): string => `VCR-${String(seq++).padStart(2, '0')}`;

  const primary = input.computedStyles[0];
  const heading = input.computedStyles.find((s) => /^h[1-6]\b/i.test(s.selector));
  const body =
    input.computedStyles.find((s) => /^(?:p|td|li|label|body)\b/i.test(s.selector)) ?? primary;
  const interactive = input.computedStyles.find((s) =>
    /^(?:button|a|input|select|summary|\[role="tab"\])\b/i.test(s.selector),
  );

  // 1. Typography alignment with Phase 09 design system (if declared)
  if (input.expectedTokenFontFamily && body) {
    const exp = input.expectedTokenFontFamily.trim().toLowerCase();
    if (!body.fontFamily.toLowerCase().includes(exp)) {
      items.push({
        observationId: nextId(),
        category: 'typography',
        severity: 'CONCERN',
        mandatoryBlocker: false,
        observedIssue: `Computed body font '${body.fontFamily}' does not match expected design-system family '${input.expectedTokenFontFamily}'.`,
        evidence: `Computed style on '${body.selector}': font-family=${body.fontFamily}, font-size=${body.fontSizePx}px.`,
        affectedStateOrViewport: 'default (all viewports)',
        designSystemRequirement: `Typography token family (${input.expectedTokenFontFamily})`,
        suggestedCorrection:
          'Bind component font-family to var(--uif-font-sans) / Phase 09 typography export.',
        verificationLimitations:
          'Font fallback resolution depends on locally installed or bundled font files.',
      });
    }
  }

  // 2. Hierarchy ratio check (contextual: skip for simple button/table cells!)
  if (heading && body && input.specimenKind !== 'button' && input.specimenKind !== 'table') {
    const ratio = body.fontSizePx > 0 ? heading.fontSizePx / body.fontSizePx : 1;
    if (ratio < 1.15) {
      items.push({
        observationId: nextId(),
        category: 'hierarchy',
        severity: 'SUGGESTION',
        mandatoryBlocker: false,
        observedIssue: `Heading/body size ratio (${ratio.toFixed(2)}x) provides subtle separation; verify weight/spacing compensates for hierarchy.`,
        evidence: `'${heading.selector}'=${heading.fontSizePx}px vs '${body.selector}'=${body.fontSizePx}px.`,
        affectedStateOrViewport: 'default',
        designSystemRequirement: 'Phase 09 type scale differentiation (contextual heuristic)',
        suggestedCorrection:
          'Increase weight contrast, vertical spacing, or step the heading up one scale token if scanning speed benefits.',
        verificationLimitations:
          'Compact operational consoles and dense cards legitimately use tight type ratios.',
      });
    }
  }

  // 3. Minimum readable line-height check for prose/body copy
  if (body && body.fontSizePx >= 12 && body.lineHeightPx > 0) {
    const lhRatio = body.lineHeightPx / body.fontSizePx;
    if (lhRatio < 1.3 && !/^(?:button|badge|th)$/i.test(body.selector)) {
      items.push({
        observationId: nextId(),
        category: 'rhythm',
        severity: 'SUGGESTION',
        mandatoryBlocker: false,
        observedIssue: `Line-height ratio (${lhRatio.toFixed(2)}) may feel cramped for multi-line reading copy.`,
        evidence: `'${body.selector}': line-height=${body.lineHeightPx}px, font-size=${body.fontSizePx}px.`,
        affectedStateOrViewport: 'narrow & desktop reading widths',
        designSystemRequirement: 'Contextual legibility guidance (1.4–1.6 for body prose)',
        suggestedCorrection:
          'Apply semantic body leading token for multi-line paragraphs (compact single-line controls excluded).',
        verificationLimitations:
          'Not a WCAG AA blocker on its own; evaluate user SC 1.4.12 text-spacing overrides separately.',
      });
    }
  }

  // 4. Focus indicator visibility observation
  if (interactive && interactive.outlineStyle === 'none' && interactive.outlineWidthPx === 0) {
    items.push({
      observationId: nextId(),
      category: 'state-differentiation',
      severity: 'CONCERN',
      mandatoryBlocker: false,
      observedIssue: `Interactive control '${interactive.selector}' reports outline:none in inspected state; confirm :focus-visible ring or box-shadow replacement exists.`,
      evidence: `outline-style=${interactive.outlineStyle}, outline-width=${interactive.outlineWidthPx}px.`,
      affectedStateOrViewport: 'focus-visible state',
      designSystemRequirement: 'WCAG 2.2 SC 2.4.7 Focus Visible / Phase 09 focus token',
      suggestedCorrection:
        'Provide a crisp 2px focus-visible outline using var(--uif-focus-ring) with >=3:1 contrast against adjacent surfaces.',
      verificationLimitations:
        'Static default snapshot alone may miss :focus-visible rules; verify live keyboard focus state.',
    });
  }

  // 5. Contrast check surfacing (computed-style evidence!)
  for (const s of input.computedStyles) {
    if (s.contrastRatio !== undefined && s.contrastRatio < 4.5 && s.fontSizePx < 24) {
      items.push({
        observationId: nextId(),
        category: 'surface-treatment',
        severity: 'CONCERN',
        mandatoryBlocker: false,
        observedIssue: `Computed text contrast on '${s.selector}' measured ${s.contrastRatio.toFixed(2)}:1 (below 4.5:1 normal text threshold).`,
        evidence: `color=${s.color}, background=${s.backgroundColor}, font-size=${s.fontSizePx}px.`,
        affectedStateOrViewport: 'default',
        designSystemRequirement: 'WCAG 2.2 SC 1.4.3 Contrast (Minimum)',
        suggestedCorrection:
          'Adjust foreground/background semantic tokens to meet >=4.5:1 for normal text or >=3:1 for large text.',
        verificationLimitations:
          'Computed background sampling cannot account for semi-transparent layers or complex imagery without full compositing.',
      });
    }
  }

  // 6. Responsive balance / padding observation
  const narrow = input.responsiveMeasurements.find((m) => m.viewportWidth <= 375);
  if (narrow && narrow.clippedElements > 0) {
    items.push({
      observationId: nextId(),
      category: 'negative-space',
      severity: 'CONCERN',
      mandatoryBlocker: false,
      observedIssue: `${narrow.clippedElements} element(s) show horizontal clipping at ${narrow.viewportWidth}px viewport width.`,
      evidence: `scrollWidth=${narrow.documentScrollWidth}, clientWidth=${narrow.documentClientWidth}.`,
      affectedStateOrViewport: `${narrow.viewportWidth}x${narrow.viewportHeight}`,
      designSystemRequirement: 'WCAG 2.2 SC 1.4.10 Reflow / responsive padding',
      suggestedCorrection:
        'Use flexible wrapping, minmax(0, 1fr) grid tracks, or explicit localized scroll container for tables/charts.',
      verificationLimitations:
        'Geometry check flags overflow boxes; inspect screenshot to confirm visual intent.',
    });
  }

  // 7. Notice on subjective craft limits (honest human judgment boundary)
  if (items.length === 0) {
    items.push({
      observationId: nextId(),
      category: 'balance',
      severity: 'INFO',
      mandatoryBlocker: false,
      observedIssue:
        'Zero automated token, hierarchy, focus, or clipping concerns detected across inspected computed styles.',
      evidence: `Inspected ${input.computedStyles.length} computed style selector(s) and ${input.captures.length} rendered capture(s).`,
      affectedStateOrViewport: 'all inspected scenarios',
      designSystemRequirement: 'Phase 09 token alignment & restrained surface craft',
      suggestedCorrection:
        'Perform human art-direction review before claiming aesthetic distinction — automated metrics do not prove visual artistry.',
      verificationLimitations:
        'Automated critique intentionally avoids universal style mandates (gradients, bento, glass, 70/30, decorative motion).',
    });
  }

  return items;
}
