import type { MotionSystem } from '@uiforge/contracts';

export function renderMotionSystemMarkdown(system: MotionSystem): string {
  const lines: string[] = [
    `# Motion System — \`${system.motionId}\``,
    '',
    `- **Readiness:** \`${system.readinessStatus}\` | **Confidence:** \`${system.confidence}\``,
    `- **Directions:** ${system.provenance.selectedDirectionIds.join(', ')} | **Category:** \`${system.provenance.productCategory}\``,
    `- **Character:** \`${system.animationPolicy.contextualCharacter}\` | **Mode:** \`${system.reducedMotionPolicy.userPreferenceMode}\` | **Zero-Motion:** \`${system.tokenIntegration.motionTokens.zeroMotionEnforced}\``,
    `- **Integrity Hash (SHA-256 tamper-evidence only):** \`${system.motionHash}\``,
    '',
    '## 1. Duration Roles (8)',
    '',
    '| Role | Duration (ms) | Travel Context | Token Path |',
    '| :--- | ---: | :--- | :--- |',
  ];

  for (const d of system.durationRoles) {
    lines.push(`| \`${d.role}\` | ${d.ms} | ${d.travelContext} | \`${d.tokenPath}\` |`);
  }

  lines.push('', '## 2. Easing Roles', '');
  for (const e of system.easingRoles) {
    lines.push(
      `- **\`${e.role}\`** (\`${e.kind}\`, DTCG \`${e.dtcgCompatible}\`, overshoot \`${e.allowsOvershoot}\`, springApprox \`${e.isSpringApproximation}\`): \`${e.cssExpression}\``,
    );
  }

  lines.push('', '## 3. Interaction Transitions (13)', '');
  lines.push('| Interaction | Properties | Duration | Easing | Compositor | Reduced Strategy |');
  lines.push('| :--- | :--- | ---: | :--- | :--- | :--- |');
  for (const t of system.transitions) {
    lines.push(
      `| \`${t.interaction}\` | ${t.properties.join(', ')} | ${t.durationMs}ms | \`${t.easingRole}\` | \`${t.compositorFriendly}\` | \`${t.reducedMotionAlternative.strategy}\` (${t.reducedMotionAlternative.durationMs}ms) |`,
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
