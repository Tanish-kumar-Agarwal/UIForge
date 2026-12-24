import {
  type AnalysisFinding,
  type AnalysisRecommendation,
  type DuplicatePattern,
  type StylingArchitecture,
  type AccessibilitySignals,
  type HardcodedDesignValues,
  type PackageManagerMetadata,
} from '@uiforge/contracts';

export class QualityEvaluator {
  /**
   * Generates actionable, evidence-linked recommendations referencing canonical Phase 05 definitions.
   * Avoids disruptive defaults and does not present static observations as proven defects.
   */
  public generateRecommendations(
    findings: AnalysisFinding[],
    styling: StylingArchitecture,
    _a11y: AccessibilitySignals,
    tokens: HardcodedDesignValues,
    pkgManager: PackageManagerMetadata,
    duplicatePatterns: DuplicatePattern[] = [],
  ): AnalysisRecommendation[] {
    const recs: AnalysisRecommendation[] = [];

    // 1. Interactive div/span button refactoring (Phase 05 ANTI-A11Y-002)
    const divButtonFindings = findings.filter(
      (f) => f.antiPatternId === 'ANTI-A11Y-002' && f.severity === 'CRITICAL',
    );
    if (divButtonFindings.length > 0) {
      recs.push({
        id: 'REC-A11Y-01',
        title: 'Refactor non-semantic div/span click handlers to native <button> elements',
        description:
          'Detected interactive <div> or <span> elements with click handlers lacking explicit ARIA roles and keyboard semantics (ANTI-A11Y-002, EVID-A11Y-005).',
        suggestedAction:
          'Replace <div>/<span> click targets with <button type="button"> or provide role="button", tabIndex={0}, and keyboard handlers.',
        relatedFindingIds: divButtonFindings.map((f) => f.id).sort(),
        antiPatternId: 'ANTI-A11Y-002',
      });
    }

    // 2. Button type attribute signal (Non-disruptive, no unsupported Phase 05 ID)
    const buttonTypeFindings = findings.filter(
      (f) => f.nature === 'INFERRED_SIGNAL' && f.title.includes('missing explicit type'),
    );
    if (buttonTypeFindings.length > 0) {
      recs.push({
        id: 'REC-A11Y-02',
        title: 'Specify explicit type attribute on <button> elements',
        description:
          'In standard HTML forms, buttons default to type="submit". Specifying type="button" for non-submit actions avoids unintended form submissions.',
        suggestedAction:
          'Add type="button" to action buttons where form submission is not desired.',
        relatedFindingIds: buttonTypeFindings.map((f) => f.id).sort(),
      });
    }

    // 3. Image alt attribute recommendation (WCAG 2.2 SC 1.1.1, no unsupported Phase 05 ID)
    const imgFindings = findings.filter((f) => f.title.includes('Image element missing alt'));
    if (imgFindings.length > 0) {
      recs.push({
        id: 'REC-A11Y-03',
        title: 'Provide meaningful alt attributes on <img> elements',
        description:
          'Images missing alt attributes present critical barriers to screen reader users (WCAG 2.2 SC 1.1.1).',
        suggestedAction:
          'Add informative alt="description" or alt="" for purely decorative images.',
        relatedFindingIds: imgFindings.map((f) => f.id).sort(),
      });
    }

    // 4. Placeholder-only form control labels (Phase 05 ANTI-A11Y-003)
    const placeholderLabelFindings = findings.filter((f) => f.antiPatternId === 'ANTI-A11Y-003');
    if (placeholderLabelFindings.length > 0) {
      recs.push({
        id: 'REC-A11Y-04',
        title: 'Associate visible labels with placeholder-only form controls',
        description:
          'Detected form controls with placeholder text and no statically detectable <label>, aria-label, or aria-labelledby association (ANTI-A11Y-003).',
        suggestedAction:
          'Add a visible <label htmlFor="..."> element or verify that a custom wrapper provides an accessible label.',
        relatedFindingIds: placeholderLabelFindings.map((f) => f.id).sort(),
        antiPatternId: 'ANTI-A11Y-003',
      });
    }

    // 5. Hardcoded color & design token consolidation (EVID-TOK-001)
    if (tokens.colorLiteralsCount >= 5) {
      recs.push({
        id: 'REC-TOK-01',
        title: 'Extract hardcoded color literals into semantic design tokens',
        description: `Found ${tokens.colorLiteralsCount} hardcoded color literals in source code. Centralizing raw values into primitive and semantic design token tiers (EVID-TOK-001, DTCG Community Group Draft Report 2025.10) improves themeability and maintainability.`,
        suggestedAction:
          'Extract repeated colors into CSS custom properties or a structured token file aligned with the project design system.',
        relatedFindingIds: [],
      });
    }

    // 6. Tailwind v3 considerations (Nuanced, non-disruptive)
    if (styling.primaryEngine === 'tailwind' && styling.tailwindVersion === 'v3') {
      recs.push({
        id: 'REC-STY-01',
        title: 'Evaluate Tailwind CSS v4 upgrade when compatibility allows',
        description:
          'Project uses Tailwind CSS v3. Tailwind v4 introduces a CSS-first @theme architecture; upgrading is optional and not required for existing v3 projects.',
        suggestedAction:
          'Review project plugins and browser targets before upgrading. Tailwind v3 remains supported; migrate only when project requirements justify it.',
        relatedFindingIds: [],
      });
    }

    // 7. Missing lockfile warning
    if (!pkgManager.lockfilePresent) {
      recs.push({
        id: 'REC-PKG-01',
        title: 'Generate and commit a package manager lockfile',
        description:
          'No lockfile (pnpm-lock.yaml, package-lock.json, yarn.lock, or bun.lock) was detected. Lockfiles support reproducible installs across development and CI.',
        suggestedAction:
          'Run your package manager install command and commit the resulting lockfile.',
        relatedFindingIds: [],
      });
    }

    // 8. Structural duplicate observation (maintainability signal, not automatically a defect)
    const repeatedSubtrees = duplicatePatterns.filter(
      (d) =>
        (d.kind === 'jsx-subtree' || d.kind === 'component-composition') && d.occurrenceCount >= 3,
    );
    if (repeatedSubtrees.length > 0) {
      recs.push({
        id: 'REC-STR-01',
        title: 'Review repeated JSX structures for potential component reuse',
        description: `Observed ${repeatedSubtrees.length} repeated structural pattern group(s) appearing 3+ times. Repetition may be intentional; review before abstracting.`,
        suggestedAction:
          'Inspect listed duplicate locations and extract a shared component only where semantics and evolution match.',
        relatedFindingIds: [],
      });
    }

    return recs.sort((a, b) => a.id.localeCompare(b.id));
  }
}
