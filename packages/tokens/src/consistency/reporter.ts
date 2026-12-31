import type { ConsistencyValidationReport } from '@uiforge/contracts';

export function renderConsistencyReportMarkdown(report: ConsistencyValidationReport): string {
  const lines: string[] = [
    `# Consistency Validation Report — \`${report.reportId}\``,
    '',
    `- **Status:** \`${report.readinessStatus}\` | **Non-Compensable Blocked:** \`${report.summary.nonCompensableBlocked}\``,
    `- **Coverage:** ${report.coverage.filesInspected} files, ${report.coverage.declarationsInspected} declarations, complete=\`${report.coverage.completeCoverage}\`${report.summary.staticConformancePercent !== undefined ? `, staticConformance=\`${report.summary.staticConformancePercent}%\`` : ''}`,
    `- **Findings:** ${report.summary.errorCount} errors, ${report.summary.warningCount} warnings, ${report.summary.infoCount} info (${report.summary.confirmedViolations} confirmed, ${report.summary.approvedExceptions} approved exceptions, ${report.summary.unresolvedCount} unresolved)`,
    `- **Reference Graph Hash (tamper-evidence only):** \`${report.provenance.referenceGraphHash}\``,
    '',
    '## Findings',
    '',
    '| ID | Category | Severity | Status | Location | Observed | Remediation |',
    '| :--- | :--- | :--- | :--- | :--- | :--- | :--- |',
  ];

  for (const f of report.findings.slice(0, 50)) {
    lines.push(
      `| \`${f.diagnosticId}\` | ${f.category} | ${f.severity} | ${f.status} | \`${f.filePath}:${f.line}\` | \`${f.observedValue}\` | ${f.remediation} |`,
    );
  }

  lines.push('', '## Limitations', '');
  for (const l of report.limitations) {
    lines.push(`- ${l}`);
  }
  return lines.join('\n');
}
