import type { ColorSystem } from '@uiforge/contracts';

/**
 * Renders a concise, deterministic Markdown summary of a Phase 09.3 ColorSystem.
 */
export function renderColorSystemMarkdown(system: ColorSystem): string {
  const lines: string[] = [
    `# Color System — \`${system.colorId}\``,
    '',
    `- **Readiness:** \`${system.readinessStatus}\` | **Confidence:** \`${system.confidence}\``,
    `- **Directions:** ${system.provenance.selectedDirectionIds.join(', ')} | **Category:** \`${system.provenance.productCategory}\``,
    `- **Working Space / Gamut:** \`${system.colorScience.workingSpace}\` / \`${system.colorScience.wideGamutMode}\` (baseline \`${system.colorScience.baselineGamut}\`, JND \`0.02\`)`,
    `- **Theme Policy:** requested \`${system.themePolicy.requestedMode}\` → generated [${system.themePolicy.generatedThemeIds.join(', ')}] (prohibited: [${system.themePolicy.prohibitedThemeModes.join(', ') || 'none'}])`,
    `- **Surface Strategy:** \`${system.surfaceStrategy.kind}\` (card elevation default: \`${system.surfaceStrategy.cardElevationDefault}\`)`,
    `- **Integrity Hash (SHA-256 tamper-evidence only, not authentication):** \`${system.colorHash}\``,
    '',
    '## 1. Brand & Neutral Palettes',
    '',
  ];

  for (const bp of system.brandPalette) {
    lines.push(
      `- **Brand \`${bp.role}\`** (\`${bp.approvalStatus}\`, origin \`${bp.origin}\`): hue \`${bp.ramp.baseHue}°\`, maxChroma \`${bp.ramp.maxChroma}\`${bp.originalColor ? `, preserved \`${bp.originalColor.hex}\`` : ''} — ${bp.rationale}`,
    );
    for (const alt of bp.accessibleAlternatives) {
      lines.push(
        `  - Role alternative \`${alt.targetRole}\`: \`${alt.originalHex}\` (${alt.originalExactRatio.toFixed(2)}:1) → \`${alt.alternativeHex}\` (${alt.alternativeExactRatio.toFixed(2)}:1) on \`${alt.againstHex}\` (req ${alt.requiredRatio}:1)`,
      );
    }
  }
  lines.push(
    `- **Neutral (\`${system.neutralPalette.temperature}\`, chromaCap \`${system.neutralPalette.chromaCap}\`):** ${system.neutralPalette.surfaceRationale}`,
  );

  lines.push('', '## 2. Themes & Contrast Matrix Summary', '');
  for (const t of system.themes) {
    const entries = system.contrastMatrix.filter((c) => c.themeId === t.themeId);
    const verified = entries.filter((c) => c.status === 'VERIFIED').length;
    const violated = entries.filter((c) => c.status === 'VIOLATED').length;
    const unverified = entries.filter((c) => c.status === 'UNVERIFIED').length;
    const na = entries.filter((c) => c.status === 'NOT_APPLICABLE').length;
    const canvas = t.surfaces.find((s) => s.role === 'canvas')?.color.hex;
    const fg = t.foregrounds.find((f) => f.role === 'foreground.primary')?.color.hex;
    const fi = t.focusIndicators[0];
    lines.push(
      `- **\`${t.themeId}\`** (\`${t.polarity}\` / \`${t.mode}\`): canvas \`${canvas}\`, fg \`${fg}\`, focus \`${fi?.primaryColor.hex}\`${fi?.dualColorRequired ? ` + halo \`${fi.outerHaloColor?.hex}\`` : ''} — VERIFIED: ${verified}, VIOLATED: ${violated}, UNVERIFIED: ${unverified}, N/A: ${na}`,
    );
  }

  lines.push('', '## 3. Sample Contrast Evidence (Display Floored 2dp)', '');
  lines.push('| Theme | Pair | FG | BG | Criterion | Req | Display | Exact | Status |');
  lines.push('| :--- | :--- | :--- | :--- | :--- | ---: | ---: | ---: | :--- |');
  for (const c of system.contrastMatrix.slice(0, 18)) {
    lines.push(
      `| ${c.themeId} | \`${c.pairId}\` | \`${c.resolvedForeground}\` | \`${c.resolvedBackground}\` | ${c.wcagCriterion} | ${c.requiredRatio ?? '-'} | ${c.displayRatio ?? '-'} | ${c.exactRatio ?? '-'} | \`${c.status}\` |`,
    );
  }

  lines.push('', '## 4. Validation & Limitations', '');
  lines.push(
    `- **Validation:** valid=\`${system.validation.valid}\` (${system.validation.errorCount} errors, ${system.validation.warningCount} warnings, ${system.validation.infoCount} info)`,
  );
  for (const l of system.limitations) {
    lines.push(`- ${l}`);
  }

  return lines.join('\n');
}
