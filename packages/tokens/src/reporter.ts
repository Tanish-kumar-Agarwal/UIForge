import type { DesignTokenArchitecture } from '@uiforge/contracts';

/**
 * Renders a concise, deterministic Markdown architectural summary matching
 * the underlying Contract 38 DesignTokenArchitecture record.
 */
export function renderTokenArchitectureMarkdown(arch: DesignTokenArchitecture): string {
  const { categoryCounts } = arch.validation;
  const lines: string[] = [
    `# Design Token Architecture — \`${arch.architectureId}\``,
    '',
    `- **Readiness:** \`${arch.readinessStatus}\``,
    `- **Concrete Palette:** \`${arch.isConcretePalette}\` (structural architecture seed only)`,
    `- **Directions:** ${arch.provenance.selectedDirectionIds.join(', ') || 'None'}`,
    `- **Source Decision:** \`${arch.provenance.decisionId}\` (spec rev ${arch.provenance.specificationRevision})`,
    `- **Integrity Hash (SHA-256 tamper-evidence only, not authentication):** \`${arch.architectureHash}\``,
    `- **DTCG Interoperability:** \`${arch.compatibility.dtcgSpecVersion}\``,
    '',
    '## 1. Six Mandatory Token Categories',
    '',
    '| Category | Role in Architecture | Count |',
    '| :--- | :--- | ---: |',
    `| Primitive | Tier 1 raw foundational values | ${categoryCounts.primitive} |`,
    `| Semantic | Tier 2 intent-based aliases | ${categoryCounts.semantic} |`,
    `| Component | Tier 3 anatomy/variant/size/state aliases | ${categoryCounts.component} |`,
    `| Theme | Orthogonal polarity & role override mechanism | ${categoryCounts.theme} |`,
    `| Responsive | Content-driven breakpoints, containers, fluid & density | ${categoryCounts.responsive} |`,
    `| Motion | Duration, easing, transition & reduced-motion system | ${categoryCounts.motion} |`,
    '',
    '## 2. Decision Gate & Validation',
    '',
    `- **Eligible:** \`${arch.decisionGate.eligible}\``,
    `- **Prohibited Theme Modes:** ${arch.decisionGate.prohibitedThemeModes.join(', ') || 'None'}`,
    `- **Zero-Motion Enforced:** \`${arch.decisionGate.zeroMotionEnforced}\``,
    `- **Validation Valid:** \`${arch.validation.valid}\` (${arch.validation.errorCount} error(s), ${arch.validation.warningCount} warning(s), ${arch.validation.resolvedCount} resolved)`,
  ];

  if (arch.decisionGate.blockingReasons.length > 0) {
    lines.push('', '### Blocking Reasons');
    for (const reason of arch.decisionGate.blockingReasons) {
      lines.push(`- ${reason}`);
    }
  }

  lines.push('', '## 3. Per-Theme WCAG 2.2 Contrast Evaluations', '');
  lines.push('| Theme | Pair | Criterion | Required | Measured | Status |');
  lines.push('| :--- | :--- | :--- | ---: | ---: | :--- |');
  for (const c of arch.validation.contrastEvaluations) {
    lines.push(
      `| ${c.themeId} | ${c.pairId} | ${c.wcagCriterion} | ${c.minimumRatio}:1 | ${c.measuredRatio !== undefined ? `${c.measuredRatio}:1` : 'n/a'} | \`${c.status}\` |`,
    );
  }

  lines.push('', '## 4. Brownfield Token Preservation', '');
  if (arch.brownfieldMappings.length === 0) {
    lines.push('- No individual brownfield token entries supplied.');
  } else {
    for (const m of arch.brownfieldMappings) {
      lines.push(
        `- \`${m.existingName}\` (${m.sourceFile}) → \`${m.status}\`${m.targetTokenPath ? ` → \`${m.targetTokenPath}\`` : ''}: ${m.note}`,
      );
    }
  }

  lines.push('', '## 5. Limitations & Deferred Capabilities', '');
  for (const lim of arch.limitations) {
    lines.push(`- ${lim}`);
  }
  lines.push(`- **DTCG Note:** ${arch.compatibility.dtcgStatusNote}`);
  lines.push(`- **Contract 3 Note:** ${arch.compatibility.contractTokenSchemaLimitation}`);
  for (const def of arch.compatibility.deferredCapabilities) {
    lines.push(`- **Deferred:** ${def}`);
  }

  return lines.join('\n');
}
