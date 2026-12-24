import type { RequirementIntelligenceResult } from '@uiforge/contracts';

/**
 * Generates a deterministic, human-readable GitHub-Flavored Markdown specification
 * reflecting every section of Contract 30 (uiforge.contract.requirement-intelligence.v1).
 */
export function renderRequirementSpecification(result: RequirementIntelligenceResult): string {
  const { requirements: r, execution } = result;
  const lines: string[] = [];

  lines.push('# UIForge Requirement Intelligence Specification');
  lines.push('');
  lines.push(`- **Project:** \`${r.productIdentity.name}\``);
  lines.push(`- **Mode:** \`${r.productIdentity.mode}\` (\`${r.websiteType.engagementMode}\`)`);
  lines.push(`- **Input Format:** \`${r.productIdentity.inputFormat}\``);
  lines.push(`- **Language Hint:** \`${r.productIdentity.detectedLanguageHint}\``);
  lines.push(`- **Revision:** \`${r.productIdentity.revision}\``);
  lines.push(`- **Readiness:** \`${r.readiness.status}\``);
  lines.push(`- **Engine Version:** \`${execution.engineVersion}\``);
  lines.push('');

  lines.push('## 1. Implementation Readiness');
  lines.push('');
  lines.push(`- **Status:** \`${r.readiness.status}\``);
  lines.push(`- **Blocking Items:** ${r.readiness.blockingCount}`);
  lines.push(`- **Open Clarification Questions:** ${r.readiness.openQuestionsCount}`);
  lines.push(`- **Conflicts Detected:** ${r.readiness.conflictCount}`);
  for (const reason of r.readiness.reasons) {
    lines.push(`- ${reason}`);
  }
  lines.push('');

  lines.push('## 2. Product Category & Website Type');
  lines.push('');
  lines.push(
    `- **Primary Category:** \`${r.productCategory.primary}\` (origin: \`${r.productCategory.origin}\`, confidence: \`${r.productCategory.confidence}\`)`,
  );
  lines.push(
    `- **Secondary Categories:** ${r.productCategory.secondary.length > 0 ? r.productCategory.secondary.map((c) => `\`${c}\``).join(', ') : 'None'}`,
  );
  lines.push(
    `- **Phase 05 Positive Patterns:** ${r.productCategory.phase05Patterns.length > 0 ? r.productCategory.phase05Patterns.map((p) => `\`${p}\``).join(', ') : 'None'}`,
  );
  lines.push(
    `- **Website Type:** \`${r.websiteType.primary}\` (engagement: \`${r.websiteType.engagementMode}\`, confidence: \`${r.websiteType.confidence}\`)`,
  );
  if (r.productCategory.unresolvedAmbiguity) {
    lines.push(`- **Unresolved Ambiguity:** ${r.productCategory.unresolvedAmbiguity}`);
  }
  lines.push('');

  lines.push('## 3. Target Audience');
  lines.push('');
  lines.push(`- **Status:** \`${r.targetAudience.status}\``);
  lines.push(`- **Segment:** \`${r.targetAudience.segmentType}\``);
  lines.push(`- **Technical Familiarity:** \`${r.targetAudience.technicalFamiliarity}\``);
  if (r.targetAudience.primaryUsers.length === 0) {
    lines.push('- **Primary Users:** `UNRESOLVED` (no demographics fabricated)');
  } else {
    for (const u of r.targetAudience.primaryUsers) {
      lines.push(`- **${u.id}:** ${u.value} (\`${u.origin}\`, \`${u.confidence}\`)`);
    }
  }
  if (r.targetAudience.accessibilityNeeds.length > 0) {
    lines.push(
      `- **Accessibility Needs:** ${r.targetAudience.accessibilityNeeds.map((a) => a.value).join('; ')}`,
    );
  }
  lines.push('');

  lines.push('## 4. Business Goals');
  lines.push('');
  lines.push(`- **Status:** \`${r.businessGoals.status}\``);
  if (r.businessGoals.goals.length === 0) {
    lines.push('*No business goals stated or inferred (`UNRESOLVED`).*');
  } else {
    for (const g of r.businessGoals.goals) {
      lines.push(
        `- **${g.id}** (${g.goalType}, measurable: ${g.measurable ? 'Yes' : 'No'}, \`${g.origin}\`): ${g.value}`,
      );
    }
  }
  for (const pm of r.businessGoals.proposedMetrics) {
    lines.push(`- _Proposal (${pm.id}):_ ${pm.value}`);
  }
  lines.push('');

  lines.push('## 5. Pages & Scope');
  lines.push('');
  lines.push(`- **Status:** \`${r.pages.status}\``);
  if (r.pages.items.length === 0) {
    lines.push('*No pages specified (`UNRESOLVED`).*');
  } else {
    lines.push('| ID | Page | Route Hint | Classification | Origin | Approval |');
    lines.push('| :--- | :--- | :--- | :--- | :--- | :--- |');
    for (const p of r.pages.items) {
      lines.push(
        `| \`${p.id}\` | ${p.name} | \`${p.routeHint ?? '-'}\` | \`${p.classification}\` | \`${p.origin}\` | \`${p.approvalStatus}\` |`,
      );
    }
  }
  lines.push('');

  lines.push('## 6. Functional Requirements');
  lines.push('');
  if (r.functionalRequirements.length === 0) {
    lines.push('*No explicit functional requirements extracted (`UNRESOLVED`).*');
  } else {
    lines.push('| ID | Title | Priority | Origin | Approval |');
    lines.push('| :--- | :--- | :--- | :--- | :--- |');
    for (const req of r.functionalRequirements) {
      lines.push(
        `| \`${req.id}\` | ${req.title} | \`${req.priority}\` | \`${req.origin}\` | \`${req.approvalStatus}\` |`,
      );
    }
  }
  lines.push('');

  lines.push('## 7. Brand Personality');
  lines.push('');
  lines.push(`- **Status:** \`${r.brandPersonality.status}\``);
  lines.push(`- _Note:_ ${r.brandPersonality.avoidPrescriptionsNote}`);
  for (const b of r.brandPersonality.attributes) {
    lines.push(`- **${b.attribute}:** ${b.designIntentions.join('; ')}`);
  }
  lines.push('');

  lines.push('## 8. Content Requirements');
  lines.push('');
  lines.push(`- **Status:** \`${r.contentRequirements.status}\``);
  if (r.contentRequirements.items.length === 0) {
    lines.push('*No content requirements or assets identified (`UNRESOLVED`).*');
  } else {
    for (const c of r.contentRequirements.items) {
      lines.push(`- **${c.id}** [\`${c.classification}\`, \`${c.type}\`]: ${c.description}`);
    }
  }
  lines.push('');

  lines.push('## 9. Visual Preferences');
  lines.push('');
  lines.push(`- **Status:** \`${r.visualPreferences.status}\``);
  lines.push(`- **Theme Mode:** \`${r.visualPreferences.themeMode}\``);
  lines.push(
    `- **Preserve Existing Identity:** ${r.visualPreferences.preserveExistingIdentity ? 'Yes' : 'No'}`,
  );
  for (const v of r.visualPreferences.items) {
    lines.push(
      `- **${v.id}** [\`${v.dimension}\`, \`${v.bindingLevel}\`, \`${v.origin}\`]: ${v.statement}`,
    );
  }
  lines.push('');

  lines.push('## 10. Existing Constraints');
  lines.push('');
  lines.push(`- **Status:** \`${r.existingConstraints.status}\``);
  if (r.existingConstraints.items.length === 0) {
    lines.push('*No explicit constraints supplied (`UNKNOWN`).*');
  } else {
    for (const c of r.existingConstraints.items) {
      lines.push(
        `- **${c.id}** [\`${c.category}\`, binding: ${c.binding ? 'Yes' : 'No'}, \`${c.origin}\`]: ${c.statement}`,
      );
    }
  }
  lines.push('');

  lines.push('## 11. Technology Restrictions');
  lines.push('');
  lines.push(`- **Status:** \`${r.technologyRestrictions.status}\``);
  if (r.technologyRestrictions.items.length === 0) {
    lines.push('*No technology restrictions stated (`UNKNOWN`).*');
  } else {
    lines.push('| ID | Area | Technology | Status | Origin |');
    lines.push('| :--- | :--- | :--- | :--- | :--- |');
    for (const t of r.technologyRestrictions.items) {
      lines.push(
        `| \`${t.id}\` | \`${t.area}\` | ${t.technology} | \`${t.status}\` | \`${t.origin}\` |`,
      );
    }
  }
  lines.push('');

  lines.push('## 12. Brownfield Project Context (Phase 06 Ground Truth)');
  lines.push('');
  if (r.brownfieldContext) {
    lines.push(`- **Project:** \`${r.brownfieldContext.projectName}\``);
    lines.push(
      `- **Framework / Router:** \`${r.brownfieldContext.framework}\` / \`${r.brownfieldContext.router}\``,
    );
    lines.push(
      `- **Language / Styling:** \`${r.brownfieldContext.language}\` / \`${r.brownfieldContext.stylingEngine}\``,
    );
    lines.push(
      `- **Existing Routes / Components:** ${r.brownfieldContext.existingRoutesCount} / ${r.brownfieldContext.existingComponentsCount}`,
    );
    lines.push(`- **Analysis Status:** \`${r.brownfieldContext.analysisStatus}\``);
    if (r.brownfieldContext.incompleteEvidenceWarning) {
      lines.push(`- **Warning:** ${r.brownfieldContext.incompleteEvidenceWarning}`);
    }
  } else {
    lines.push('*Greenfield project — no Phase 06 brownfield context attached (`N/A`).*');
  }
  lines.push('');

  lines.push('## 13. Ambiguities, Conflicts, Assumptions & Clarifications');
  lines.push('');
  lines.push(`### Ambiguities (${r.ambiguities.length})`);
  for (const a of r.ambiguities) {
    lines.push(`- **${a.id}** [\`${a.impact}\`] "${a.phrase}": ${a.unresolvedAspect}`);
  }
  lines.push('');

  lines.push(`### Conflicts (${r.conflicts.length})`);
  for (const c of r.conflicts) {
    lines.push(
      `- **${c.id}** [\`${c.impact}\`, \`${c.category}\`]: ${c.summary} — _${c.resolutionGuidance}_`,
    );
  }
  lines.push('');

  lines.push(`### Assumptions (${r.assumptions.length})`);
  for (const asm of r.assumptions) {
    lines.push(`- **${asm.id}** (reversible: ${asm.reversible ? 'Yes' : 'No'}): ${asm.statement}`);
  }
  lines.push('');

  lines.push(`### Clarification Questions (${r.clarificationQuestions.length})`);
  for (const q of r.clarificationQuestions) {
    lines.push(`- **${q.id}** [\`${q.severity}\`]: ${q.question}`);
    lines.push(`  - Reason: ${q.reason}`);
    if (q.suggestedOptions.length > 0) {
      lines.push(`  - Options: ${q.suggestedOptions.join(' | ')}`);
    }
  }
  lines.push('');

  lines.push('## 14. Acceptance Criteria');
  lines.push('');
  for (const ac of r.acceptanceCriteria) {
    lines.push(`- ${ac}`);
  }
  lines.push('');

  lines.push('## 15. Security Flags');
  lines.push('');
  if (r.securityFlags.length > 0) {
    for (const f of r.securityFlags) {
      lines.push(`- **[\`${f.code}\` | \`${f.severity}\` | \`${f.source}\`]:** ${f.message}`);
    }
  } else {
    lines.push('*No security flags detected.*');
  }
  lines.push('');

  lines.push('## 16. Processing Boundaries & Limitations');
  lines.push('');
  lines.push(
    `- **Deterministic Stages:** ${r.processingBoundaries.deterministicStages.join(', ')}`,
  );
  lines.push(
    `- **Agent-Assisted Adapter Used:** ${r.processingBoundaries.agentAssistedAdapterUsed ? `Yes (${r.processingBoundaries.adapterName})` : 'No (100% deterministic local execution)'}`,
  );
  for (const lim of r.processingBoundaries.limitations) {
    lines.push(`- ${lim}`);
  }
  lines.push('');

  lines.push('## 17. Clarification Decisions & Missing Details');
  lines.push('');
  const decisions = r.decisions ?? [];
  lines.push(`### Recorded Decisions (${decisions.length})`);
  if (decisions.length === 0) {
    lines.push('*No clarification answers or decisions recorded yet.*');
  } else {
    for (const dec of decisions) {
      const sup = dec.supersedesDecisionId ? `, supersedes: \`${dec.supersedesDecisionId}\`` : '';
      lines.push(
        `- **${dec.id}** [\`${dec.status}\`, rev ${dec.revision}${sup}]: ${dec.summary} — ${dec.value}`,
      );
    }
  }
  lines.push('');
  const gaps = r.missingDetails ?? [];
  lines.push(`### Missing Details Classification (${gaps.length})`);
  if (gaps.length === 0) {
    lines.push('*No critical missing details classified.*');
  } else {
    for (const gap of gaps) {
      const qRef = gap.relatedQuestionId ? ` → \`${gap.relatedQuestionId}\`` : '';
      lines.push(
        `- **${gap.id}** [\`${gap.impact}\` | \`${gap.category}\`]: ${gap.description}${qRef}`,
      );
    }
  }
  lines.push('');

  lines.push('## 18. Requirement Decomposition & Traceability');
  lines.push('');
  if (!r.decomposition) {
    lines.push('*No decomposition generated.*');
  } else {
    const d = r.decomposition;
    lines.push(`- **Status:** \`${d.status}\` — ${d.statusReason}`);
    lines.push(
      `- **Counts:** Pages: ${d.pages.length}, Sections: ${d.sections.length}, Components: ${d.components.length}, Interactions: ${d.interactions.length}, Data: ${d.dataRequirements.length}, Accessibility: ${d.accessibility.length}, Responsive: ${d.responsive.length}, Tests: ${d.tests.length}`,
    );
    lines.push('');

    if (d.pages.length > 0) {
      lines.push('### Pages');
      for (const p of d.pages) {
        const match = p.existingRouteMatch ? ` (matches \`${p.existingRouteMatch}\`)` : '';
        lines.push(`- **${p.id}** \`${p.route}\` — ${p.name} [\`${p.approvalStatus}\`]${match}`);
      }
      lines.push('');
    }
    if (d.components.length > 0) {
      lines.push('### Components');
      for (const c of d.components) {
        const reuse = c.existingComponentPath
          ? ` (\`${c.reuseStatus}\`: \`${c.existingComponentPath}\`)`
          : ` (\`${c.reuseStatus}\`)`;
        lines.push(`- **${c.id}** ${c.name}${reuse}: ${c.responsibility}`);
      }
      lines.push('');
    }
    if (d.dataRequirements.length > 0) {
      lines.push('### Data Requirements');
      for (const dr of d.dataRequirements) {
        lines.push(
          `- **${dr.id}** ${dr.entity} [\`${dr.dataSourceStatus}\`]: ${dr.fields.join(', ')}`,
        );
      }
      lines.push('');
    }
    if (d.nonApplicableDimensions.length > 0) {
      lines.push('### Non-Applicable Dimensions');
      for (const na of d.nonApplicableDimensions) {
        lines.push(`- **\`${na.level}\`:** ${na.reason}`);
      }
      lines.push('');
    }
    if (d.traceabilityChains.length > 0) {
      lines.push('### End-to-End Traceability Chains');
      for (const tc of d.traceabilityChains) {
        lines.push(
          `- **${tc.chainId}:** \`${tc.userRequirementId}\` → DEC[${tc.clarifiedDecisionIds.join(', ') || '-'}] → DPG[${tc.pageIds.join(', ') || '-'}] → DSEC[${tc.sectionIds.join(', ') || '-'}] → DCMP[${tc.componentIds.join(', ') || '-'}] → DINT[${tc.interactionIds.join(', ') || '-'}] → DTST[${tc.testIds.join(', ') || '-'}]`,
        );
      }
      lines.push('');
    }
  }

  return lines.join('\n');
}
