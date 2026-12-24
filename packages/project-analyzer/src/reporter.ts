import { type ProjectAnalysisResult } from '@uiforge/contracts';

export class MarkdownReporter {
  /**
   * Generates a comprehensive, deterministic GitHub Flavored Markdown analysis report.
   */
  public generate(result: ProjectAnalysisResult): string {
    const { analysis, execution } = result;
    const {
      projectIdentity,
      dependencies,
      architecture,
      signals,
      git,
      coverage,
      duplicatePatterns,
      findings,
      recommendations,
      warnings,
      limitations,
    } = analysis;

    const lines: string[] = [];

    // Header
    lines.push('# UIForge Project Analysis Report');
    lines.push('## Architectural Intelligence, Framework Detection & Ergonomic Quality Audit');
    lines.push('');
    lines.push(`- **Project Name:** \`${projectIdentity.name}\``);
    lines.push(`- **Analyzer Version:** \`${execution.analyzerVersion}\``);
    lines.push(`- **Analysis Status:** \`${analysis.status}\``);
    lines.push(`- **Execution Duration:** \`${execution.durationMs}ms\``);
    if (projectIdentity.workspace.targetApplication) {
      lines.push(
        `- **Target Application (Isolated):** \`${projectIdentity.workspace.targetApplication}\``,
      );
    }
    lines.push('');
    lines.push('---');
    lines.push('');

    // 1. Executive Summary & Identity
    const versionLabel =
      projectIdentity.framework.versionSource === 'dependency-range'
        ? `specifier \`${projectIdentity.framework.version}\` (range)`
        : projectIdentity.framework.versionSource === 'exact-dependency'
          ? `\`${projectIdentity.framework.version}\` (exact specifier)`
          : `\`${projectIdentity.framework.version}\``;

    lines.push('## 1. Project Identity & Technology Stack');
    lines.push('');
    lines.push('| Dimension | Value | Confidence | Evidence / Details |');
    lines.push('| :--- | :--- | :---: | :--- |');
    lines.push(
      `| **Framework** | \`${projectIdentity.framework.name}\` (${versionLabel}) | \`${projectIdentity.framework.confidence}\` | ${projectIdentity.framework.evidence.join(', ') || 'N/A'} |`,
    );
    lines.push(
      `| **Router Architecture** | \`${projectIdentity.framework.router}\` | \`${projectIdentity.framework.confidence}\` | ${architecture.routes.length} routes detected |`,
    );
    lines.push(
      `| **Primary Language** | \`${projectIdentity.language.primary}\` | \`CONFIRMED\` | tsconfig: ${projectIdentity.language.hasTsConfig ? 'Yes' : 'No'}, strict: ${projectIdentity.language.strictMode ?? 'N/A'} |`,
    );
    lines.push(
      `| **Runtime Environment** | \`${projectIdentity.runtime.detected}\` | \`${projectIdentity.runtime.confidence}\` | ${projectIdentity.runtime.versionConstraint ?? 'default'} |`,
    );
    lines.push(
      `| **Package Manager** | \`${projectIdentity.packageManager.name}\` | \`CONFIRMED\` | Lockfile: ${projectIdentity.packageManager.lockfilePresent ? `Yes (\`${projectIdentity.packageManager.lockfilePath}\`)` : 'None'} |`,
    );
    lines.push(
      `| **Monorepo Structure** | \`${projectIdentity.workspace.isMonorepo ? 'Yes (' + projectIdentity.workspace.type + ')' : 'Single Application'}\` | \`CONFIRMED\` | Packages/Apps: ${projectIdentity.workspace.packagesCount} |`,
    );
    lines.push('');

    if (
      projectIdentity.framework.ambiguousFrameworks &&
      projectIdentity.framework.ambiguousFrameworks.length > 0
    ) {
      lines.push(
        `> [!WARNING] Ambiguous Framework Indicators: Competing signals detected for ${projectIdentity.framework.ambiguousFrameworks.map((f) => `\`${f}\``).join(', ')}.`,
      );
      lines.push('');
    }
    if (projectIdentity.framework.limitations) {
      lines.push(`> [!NOTE] Framework Boundary: ${projectIdentity.framework.limitations}`);
      lines.push('');
    }

    // 2. Dependencies & Tooling
    lines.push('## 2. Dependencies & Tooling');
    lines.push('');
    const directCount = Object.keys(dependencies.direct).length;
    const devCount = Object.keys(dependencies.devDependencies).length;
    const scriptNames = Object.keys(dependencies.scripts).sort();
    lines.push(`- **Direct Dependencies:** ${directCount}`);
    lines.push(`- **Development Dependencies:** ${devCount}`);
    lines.push(`- **Build Tools:** ${dependencies.tools.buildTools.join(', ') || 'None detected'}`);
    lines.push(
      `- **Test Frameworks:** ${dependencies.tools.testFrameworks.join(', ') || 'None detected'}`,
    );
    lines.push(
      `- **Linters / Formatters:** ${dependencies.tools.linters.join(', ') || 'None detected'}`,
    );
    lines.push(
      `- **Scripts:** ${scriptNames.length > 0 ? scriptNames.map((s) => `\`${s}\``).join(', ') : 'None'}`,
    );
    lines.push('');

    // 3. Routing Architecture
    lines.push('## 3. Discovered Routes & Page Architecture');
    lines.push('');
    if (architecture.routes.length === 0) {
      lines.push('*No static or file-system routes detected in this project.*');
    } else {
      lines.push('| Route Path | Router Type | Kind | Classification | Source File | Dynamic |');
      lines.push('| :--- | :--- | :--- | :--- | :--- | :---: |');
      for (const r of architecture.routes.slice(0, 25)) {
        lines.push(
          `| \`${r.routePath}\` | \`${r.routerType}\` | \`${r.type}\` | \`${r.classification ?? 'confirmed-route'}\` | \`${r.filePath}\` | ${r.hasDynamicSegments ? 'Yes' : 'No'} |`,
        );
      }
      if (architecture.routes.length > 25) {
        lines.push(`| *...and ${architecture.routes.length - 25} additional routes* | | | | | |`);
      }
    }
    lines.push('');

    // 4. Components & UI Inventory
    lines.push('## 4. Component Census & Relationships');
    lines.push('');
    lines.push(`- **Total Detected Components:** ${architecture.components.length}`);
    lines.push('');
    if (architecture.components.length > 0) {
      lines.push(
        '| Component | Kind | Export | Props | Local Deps | Unresolved Deps | Source File |',
      );
      lines.push('| :--- | :--- | :--- | :--- | :--- | :--- | :--- |');
      for (const c of architecture.components.slice(0, 20)) {
        const localDeps = c.localDependencies?.length ? c.localDependencies.join(', ') : '-';
        const unresolvedDeps = c.unresolvedDependencies?.length
          ? c.unresolvedDependencies.join(', ')
          : '-';
        lines.push(
          `| \`<${c.name} />\` | \`${c.componentKind ?? 'function'}\` | \`${c.exportType}\` | \`${c.propsInterface ?? (c.propsShape?.join(', ') || 'None')}\` | ${localDeps} | ${unresolvedDeps} | \`${c.filePath}\` |`,
        );
      }
      if (architecture.components.length > 20) {
        lines.push(
          `| *...and ${architecture.components.length - 20} additional components* | | | | | | |`,
        );
      }
    }
    lines.push('');

    // 5. Styling, Fonts & Design Token Profile
    lines.push('## 5. Styling, Fonts & Design Tokens Architecture');
    lines.push('');
    lines.push(
      `- **Styling Engine:** \`${architecture.styling.primaryEngine}\` ${architecture.styling.tailwindVersion && architecture.styling.tailwindVersion !== 'none' ? `(${architecture.styling.tailwindVersion})` : ''}`,
    );
    lines.push(`- **CSS Variables Count:** ${architecture.styling.cssVariablesCount}`);
    if (architecture.styling.cssImportsCount !== undefined) {
      lines.push(`- **Stylesheet Imports Count:** ${architecture.styling.cssImportsCount}`);
    }
    lines.push(
      `- **Design System Indicators:** ${architecture.styling.detectedDesignSystems.join(', ') || 'None detected'}`,
    );
    lines.push(
      `- **Icon Libraries:** ${architecture.styling.iconLibraries.join(', ') || 'None detected'}`,
    );
    lines.push(`- **Token Files:** ${architecture.styling.tokenFiles.join(', ') || 'None'}`);
    if (architecture.styling.tokenDetails) {
      const td = architecture.styling.tokenDetails;
      lines.push(
        `- **Tokens Detected:** ${td.totalTokensDetected} (color: ${td.byCategory.color}, typography: ${td.byCategory.typography}, spacing: ${td.byCategory.spacing}, sizing: ${td.byCategory.sizing}, radius: ${td.byCategory.radius}, shadow: ${td.byCategory.shadow}, other: ${td.byCategory.other})`,
      );
      if (td.files.length > 0) {
        lines.push('');
        lines.push('| Token File | Format | Status | Token Count |');
        lines.push('| :--- | :--- | :--- | :---: |');
        for (const tf of td.files.slice(0, 15)) {
          lines.push(
            `| \`${tf.filePath}\` | \`${tf.format}\` | \`${tf.status}\` | ${tf.tokenCount} |`,
          );
        }
      }
    }
    lines.push('');

    lines.push(
      '### 5.1 Fonts (Static Declarations & References — Not Confirmed Runtime Rendering)',
    );
    const fonts = architecture.styling.fonts ?? [];
    if (fonts.length === 0) {
      lines.push('*No font declarations, font packages, or font assets detected.*');
    } else {
      lines.push('| Family | Source | Usage Status | Confidence | Location |');
      lines.push('| :--- | :--- | :--- | :---: | :--- |');
      for (const font of fonts.slice(0, 20)) {
        const loc = `${font.location.filePath}${font.location.line ? `:${font.location.line}` : ''}`;
        lines.push(
          `| \`${font.family}\` | \`${font.source}\` | \`${font.usageStatus}\` | \`${font.confidence}\` | \`${loc}\` |`,
        );
      }
      if (fonts.length > 20) {
        lines.push(`| *...and ${fonts.length - 20} additional font entries* | | | | |`);
      }
    }
    lines.push('');

    // 6. Quality & Ergonomic Signals
    lines.push('## 6. Quality Signals & Ergonomic Health');
    lines.push('');
    lines.push('### 6.1 Responsive Design Signals');
    lines.push(`- **Viewport Meta Present:** ${signals.responsive.hasViewportMeta ? 'Yes' : 'No'}`);
    lines.push(`- **CSS Media Queries Detected:** ${signals.responsive.mediaQueriesCount}`);
    if (signals.responsive.containerQueriesCount !== undefined) {
      lines.push(
        `- **CSS Container Queries Detected:** ${signals.responsive.containerQueriesCount}`,
      );
    }
    lines.push(
      `- **Tailwind Responsive Utility Classes:** ${signals.responsive.responsiveUtilityClassesCount}`,
    );
    lines.push('');

    lines.push('### 6.2 Accessibility Signals (Observations, Not Compliance Claims)');
    lines.push(
      `- **Semantic HTML Elements Count:** ${signals.accessibility.semanticElementsCount}`,
    );
    lines.push(
      `- **Explicit ARIA Attributes Count:** ${signals.accessibility.ariaAttributesCount}`,
    );
    if (signals.accessibility.keyboardHandlersCount !== undefined) {
      lines.push(
        `- **Keyboard Interaction Handlers / tabIndex:** ${signals.accessibility.keyboardHandlersCount}`,
      );
    }
    lines.push(
      `- **Interactive Div/Span Elements Without Role:** ${signals.accessibility.divButtonsCount}`,
    );
    lines.push(
      `- **Buttons Missing Explicit Type Attribute:** ${signals.accessibility.buttonsWithoutTypeCount}`,
    );
    lines.push(
      `- **Images Missing Alt Attribute:** ${signals.accessibility.imagesWithoutAltCount}`,
    );
    if (signals.accessibility.inputsWithoutLabelCount !== undefined) {
      lines.push(
        `- **Form Controls Missing Statically Detectable Label:** ${signals.accessibility.inputsWithoutLabelCount}`,
      );
    }
    lines.push('');

    lines.push('### 6.3 Hardcoded Design Values (Token Hygiene)');
    lines.push(`- **Hardcoded Color Literals:** ${signals.designTokens.colorLiteralsCount}`);
    lines.push(`- **Hardcoded Spacing Literals:** ${signals.designTokens.spacingLiteralsCount}`);
    if (signals.designTokens.typographyLiteralsCount !== undefined) {
      lines.push(
        `- **Hardcoded Typography Literals:** ${signals.designTokens.typographyLiteralsCount}`,
      );
    }
    if (signals.designTokens.samples.length > 0) {
      lines.push(
        `- **Sample Hardcoded Literals:** \`${signals.designTokens.samples.join('`, `')}\``,
      );
    }
    lines.push('');

    // 7. Duplicate Structural Patterns
    lines.push('## 7. Duplicate Structural Patterns (Observations)');
    lines.push('');
    const dups = duplicatePatterns ?? [];
    if (dups.length === 0) {
      lines.push('*No repeated structural patterns detected above thresholds.*');
    } else {
      lines.push('| ID | Kind | Match | Count | Summary | Locations |');
      lines.push('| :--- | :--- | :---: | :---: | :--- | :--- |');
      for (const d of dups.slice(0, 15)) {
        const locs = d.locations
          .slice(0, 3)
          .map((l) => `\`${l.filePath}:${l.line}\``)
          .join(', ');
        lines.push(
          `| \`${d.id}\` | \`${d.kind}\` | \`${d.matchType}\` | ${d.occurrenceCount} | ${d.summary} | ${locs} |`,
        );
      }
      if (dups.length > 15) {
        lines.push(`| *...and ${dups.length - 15} additional duplicate groups* | | | | | |`);
      }
    }
    lines.push('');

    // 8. Actionable Findings
    lines.push('## 8. Actionable Findings & Anti-Pattern Indicators');
    lines.push('');
    if (findings.length === 0) {
      lines.push('*Zero high-priority design or accessibility findings detected.*');
    } else {
      lines.push('| ID | Category | Nature | Severity | Anti-Pattern | Title & Location |');
      lines.push('| :--- | :--- | :--- | :--- | :--- | :--- |');
      for (const f of findings.slice(0, 25)) {
        const loc = `${f.location.filePath}${f.location.line ? `:${f.location.line}` : ''}`;
        lines.push(
          `| \`${f.id}\` | \`${f.category}\` | \`${f.nature}\` | \`${f.severity}\` | \`${f.antiPatternId ?? 'N/A'}\` | **${f.title}**<br>\`${loc}\` |`,
        );
      }
      if (findings.length > 25) {
        lines.push(`| *...and ${findings.length - 25} additional findings* | | | | | |`);
      }
    }
    lines.push('');

    // 9. Prioritized Recommendations
    lines.push('## 9. Prioritized Recommendations');
    lines.push('');
    if (recommendations.length === 0) {
      lines.push('*No automated recommendations generated.*');
    } else {
      for (const r of recommendations) {
        lines.push(`### [${r.id}] ${r.title}`);
        lines.push(`${r.description}`);
        lines.push('');
        lines.push(`**Suggested Action:** ${r.suggestedAction}`);
        if (r.antiPatternId) {
          lines.push(`**Governing Anti-Pattern:** \`${r.antiPatternId}\``);
        }
        lines.push('');
      }
    }

    // 10. Filesystem Safety & Scan Coverage
    lines.push('## 10. Filesystem Safety & Scan Coverage');
    lines.push('');
    lines.push(
      `- **Total Files Scanned:** ${coverage.totalFilesScanned} (Found: ${coverage.totalFilesFound})`,
    );
    lines.push(`- **Total Directories Scanned:** ${coverage.totalDirectoriesScanned}`);
    if (coverage.totalBytesRead !== undefined) {
      lines.push(`- **Total Bytes Read:** ${coverage.totalBytesRead}`);
    }
    lines.push(
      `- **Limits Reached:** ${coverage.limitsHit.length > 0 ? coverage.limitsHit.join(', ') : 'None (Full Scan)'}`,
    );
    lines.push(`- **Skipped Files / Exclusions:** ${coverage.skippedFiles.length}`);
    lines.push('');

    if (coverage.skippedFiles.length > 0) {
      lines.push('| Relative Path | Exclusion Reason | Details |');
      lines.push('| :--- | :--- | :--- |');
      for (const s of coverage.skippedFiles.slice(0, 20)) {
        lines.push(`| \`${s.filePath}\` | \`${s.reason}\` | ${s.detail ?? 'N/A'} |`);
      }
      if (coverage.skippedFiles.length > 20) {
        lines.push(
          `| *...and ${coverage.skippedFiles.length - 20} additional skipped files* | | |`,
        );
      }
      lines.push('');
    }

    // 11. Git Status (Read-Only)
    lines.push('## 11. Git Worktree Intelligence');
    lines.push('');
    lines.push(`- **Is Git Repository:** ${git.isGitRepository ? 'Yes' : 'No'}`);
    if (git.isGitRepository) {
      lines.push(`- **Current Branch:** \`${git.currentBranch ?? 'detached'}\``);
      lines.push(`- **HEAD Commit:** \`${git.headCommit?.slice(0, 8) ?? 'N/A'}\``);
      lines.push(
        `- **Worktree Clean Status:** ${
          git.isWorktreeDirty === undefined
            ? 'Unknown'
            : git.isWorktreeDirty
              ? 'Dirty (Uncommitted modifications)'
              : 'Clean'
        }`,
      );
      if (git.isWorktreeDirty) {
        lines.push(`  - Modified files: ${git.modifiedFilesCount ?? 0}`);
        lines.push(`  - Untracked files: ${git.untrackedFilesCount ?? 0}`);
      }
    }
    lines.push('');

    if (warnings.length > 0) {
      lines.push('## 12. Scan Warnings');
      lines.push('');
      for (const w of warnings) {
        lines.push(`- ${w}`);
      }
      lines.push('');
    }

    if (limitations && limitations.length > 0) {
      lines.push('## 13. Known Limitations & Residual Risks');
      lines.push('');
      for (const lim of limitations) {
        lines.push(`- ${lim}`);
      }
      lines.push('');
    }

    return lines.join('\n');
  }
}
