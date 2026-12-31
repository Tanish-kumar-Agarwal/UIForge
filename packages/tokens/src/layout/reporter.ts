import type { LayoutSystem } from '@uiforge/contracts';

export function renderLayoutSystemMarkdown(system: LayoutSystem): string {
  const lines: string[] = [
    `# Layout System — \`${system.layoutId}\``,
    '',
    `- **Readiness:** \`${system.readinessStatus}\` | **Confidence:** \`${system.confidence}\``,
    `- **Directions:** ${system.provenance.selectedDirectionIds.join(', ')} | **Category:** \`${system.provenance.productCategory}\` | **Direction:** \`${system.provenance.direction}\``,
    `- **Spacing:** \`${system.spacingScale.densityMode}\` / \`${system.spacingScale.scaleKind}\` (base \`${system.spacingScale.baseUnitPx}px\`, touch target floor \`${system.spacingScale.touchTargetMinPx}px\`)`,
    `- **Mobile-First:** \`${system.responsiveStrategy.mobileFirst}\` | **Breakpoints:** [${system.responsiveStrategy.responsiveTokens.breakpoints.map((b) => `${b.name}:${b.minWidth}`).join(', ')}]`,
    `- **Integrity Hash (SHA-256 tamper-evidence only):** \`${system.layoutHash}\``,
    '',
    '## 1. Content Width Rules (11 Contexts)',
    '',
    '| Context | Kind | Strategy | Min | Max | Typography Ref |',
    '| :--- | :--- | :--- | ---: | ---: | :--- |',
  ];

  for (const w of system.contentWidths) {
    lines.push(
      `| \`${w.context}\` | ${w.widthKind} | ${w.strategy} | ${w.minWidthRem}rem | ${w.maxWidthRem !== undefined ? `${w.maxWidthRem}rem` : 'fluid'} | ${w.typographyMeasureRef ?? '-'} |`,
    );
  }

  lines.push('', '## 2. Grid Systems', '');
  for (const g of system.gridSystems) {
    lines.push(
      `- **\`${g.name}\`** (\`${g.strategy}\`, ${g.columns} cols, gutter \`${g.gutterPxNominal}px\`, subgrid \`${g.subgridRecommended}\`): \`${g.trackTemplate}\` — ${g.purpose}`,
    );
  }

  lines.push('', '## 3. Section Rhythm', '');
  lines.push(system.sectionRhythm.rationale, '');
  for (const sr of system.sectionRhythm.rules) {
    lines.push(`- **\`${sr.context}\`**: \`${sr.valuePx}px\` (\`${sr.blockSpacingTokenPath}\`)`);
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
