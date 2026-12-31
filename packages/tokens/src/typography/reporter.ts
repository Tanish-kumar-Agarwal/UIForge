import type { TypographySystem } from '@uiforge/contracts';

/**
 * Renders a concise, deterministic Markdown summary of a Phase 09.2 TypographySystem.
 */
export function renderTypographySystemMarkdown(system: TypographySystem): string {
  const lines: string[] = [
    `# Typography System — \`${system.typographyId}\``,
    '',
    `- **Readiness:** \`${system.readinessStatus}\` | **Confidence:** \`${system.confidence}\``,
    `- **Directions:** ${system.provenance.selectedDirectionIds.join(', ')} | **Category:** \`${system.provenance.productCategory}\``,
    `- **Scripts / Direction:** ${system.provenance.scripts.join(', ')} (\`${system.provenance.direction}\`)`,
    `- **Pairing:** \`${system.pairingStrategy.mode}\` (${system.pairingStrategy.familyCount} ${system.pairingStrategy.familyCount === 1 ? 'family' : 'families'})`,
    `- **Scale:** \`${system.typeScale.strategy}\` — ${system.typeScale.ratioName} (factor ${system.typeScale.ratioFactor}, base ${system.typeScale.baseSizeRem}rem)`,
    `- **Offline Only / No External Fonts:** \`${system.provenance.offlineOnly}\` / \`${system.provenance.externalFontsProhibited}\``,
    `- **Integrity Hash (SHA-256 tamper-evidence only, not authentication):** \`${system.typographyHash}\``,
    '',
    '## 1. Font Selections & Licensing',
    '',
    '| Slot | Catalogue ID | Stack | License | Availability | Verification |',
    '| :--- | :--- | :--- | :--- | :--- | :--- |',
  ];

  for (const s of system.fontSelections) {
    lines.push(
      `| ${s.slot} | \`${s.catalogueId}\` | ${s.familyStack.slice(0, 3).join(', ')} | \`${s.licenseStatus}\` | \`${s.availabilityStatus}\` | \`${s.verificationStatus}\` |`,
    );
  }

  lines.push('', '## 2. Type Scale, Leading & Tracking', '');
  lines.push('| Role | Size (rem / px) | Weight | Line Height | Tracking (em / rem) | Transform |');
  lines.push('| :--- | :--- | ---: | ---: | :--- | :--- |');
  for (const st of system.typeScale.steps) {
    lines.push(
      `| ${st.role} | ${st.sizeRem}rem / ${st.sizePxNominal}px | ${st.weight} | ${st.lineHeight} | ${st.letterSpacingEm}em / ${st.letterSpacingRem}rem | ${st.textTransform} |`,
    );
  }

  lines.push('', '## 3. Reading Measures', '');
  for (const m of system.readingMeasures) {
    lines.push(
      `- **${m.context}:** \`max-width: ${m.maxWidthRem}rem\`${m.cssMeasureHint ? ` (hint: \`${m.cssMeasureHint}\`)` : ''} [${m.measureUnitBasis}] — ${m.overflowStrategy}`,
    );
  }

  lines.push('', '## 4. Accessibility Findings & WCAG Classification', '');
  for (const a of system.accessibilityFindings) {
    lines.push(`- **${a.criterion}** [${a.classification}] (\`${a.status}\`): ${a.statement}`);
  }

  lines.push('', '## 5. Limitations', '');
  for (const l of system.limitations) {
    lines.push(`- ${l}`);
  }

  return lines.join('\n');
}
