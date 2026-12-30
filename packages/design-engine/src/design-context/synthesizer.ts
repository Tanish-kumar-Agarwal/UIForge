import {
  CrossDimensionConflictSchema,
  CrossDimensionRelationshipSchema,
  CrossDimensionTradeOffSchema,
  DesignContextSchema,
  ErrorCategory,
  ErrorCode,
  ProductSpecificationSchema,
  ProjectAnalysisResultSchema,
  UIForgeError,
  type CrossDimensionConflict,
  type CrossDimensionRelationship,
  type CrossDimensionTradeOff,
  type DesignContext,
  type DesignContextFinding,
  type ProductSpecification,
  type ProjectAnalysisResult,
} from '@uiforge/contracts';
import { canonicalVisualDirectionRegistry } from '../visual-directions/registry.js';
import {
  buildAudienceDimension,
  buildBrandIdentityDimension,
  buildContentVolumeDimension,
  buildIndustryDimension,
  buildProductMaturityDimension,
} from './dimensions-domain.js';
import {
  buildAccessibilityDimension,
  buildConversionGoalDimension,
  buildExistingVisualIdentityDimension,
  buildInteractionComplexityDimension,
} from './dimensions-experience.js';
import {
  buildSpecCorpusText,
  dedupeStrings,
  deepFreeze,
  isNegativeVisualStatement,
  type AnalyzeDesignContextOptions,
  type DimensionBuilderContext,
} from './shared.js';

function seqId(prefix: string, index: number): string {
  return `${prefix}-${String(index).padStart(2, '0')}`;
}

const TECH_ALIAS_MAP: Record<string, string[]> = {
  'tailwind css': ['tailwindcss', 'tailwind'],
  tailwind: ['tailwindcss', 'tailwind'],
  'next.js': ['next'],
  nextjs: ['next'],
  'react.js': ['react'],
  'vue.js': ['vue'],
  'styled-components': ['styled-components'],
  'css-modules': ['css-modules'],
  'vanilla css': ['vanilla-css'],
};

function matchesPackageToken(depName: string, prohibitedTech: string): boolean {
  const dep = depName.toLowerCase().trim();
  const raw = prohibitedTech.toLowerCase().trim();
  if (!dep || !raw) return false;
  const candidates = new Set<string>([raw, ...(TECH_ALIAS_MAP[raw] ?? [])]);
  const depWithoutScope = dep.replace(/^@[^/]+\//, '');
  const depSegments = depWithoutScope.split(/[-_/]/).filter(Boolean);

  for (const cand of candidates) {
    if (dep === cand || depWithoutScope === cand) return true;
    // Match exact package-name segments (e.g., 'framer' matches 'framer-motion',
    // while 'form' does NOT match 'performance-monitor' and 'next' matches 'next' not 'next-themes')
    if (cand.length >= 5 && depSegments.includes(cand)) return true;
    if (cand === 'framer' && dep === 'framer-motion') return true;
    if (cand === 'react' && dep === 'react-dom') return true;
  }
  return false;
}

function analyzeCrossDimensions(
  spec: ProductSpecification,
  dimensions: DesignContext['dimensions'],
  projectAnalysis?: ProjectAnalysisResult,
): DesignContext['crossDimensionAnalysis'] {
  const relationships: CrossDimensionRelationship[] = [];
  const conflicts: CrossDimensionConflict[] = [];
  const tradeOffs: CrossDimensionTradeOff[] = [];

  let rIdx = 1;
  let kIdx = 1;
  let tIdx = 1;

  // Baseline structural relationships
  relationships.push(
    CrossDimensionRelationshipSchema.parse({
      id: seqId('DCXR', rIdx++),
      dimensions: ['audience', 'accessibilityRequirements'],
      kind: 'REINFORCES',
      summary:
        'Audience expertise and explicit accessibility needs reinforce interaction ergonomics.',
      reason:
        'Normative WCAG 2.2 AA floors serve baseline inclusion while stated audience needs and device contexts dictate enhanced ergonomic targets.',
    }),
  );

  if (
    dimensions.contentVolume.tier !== 'UNKNOWN' &&
    dimensions.interactionComplexity.tier !== 'UNKNOWN'
  ) {
    relationships.push(
      CrossDimensionRelationshipSchema.parse({
        id: seqId('DCXR', rIdx++),
        dimensions: ['contentVolume', 'interactionComplexity'],
        kind: 'DEPENDS_ON',
        summary: `Content volume (${dimensions.contentVolume.tier}) shapes navigation depth for interaction tier (${dimensions.interactionComplexity.tier}).`,
        reason:
          'High content volume paired with multi-step workflows compounds discoverability requirements and working-memory demands.',
      }),
    );
  }

  if (dimensions.existingVisualIdentity.preservationRequired) {
    relationships.push(
      CrossDimensionRelationshipSchema.parse({
        id: seqId('DCXR', rIdx++),
        dimensions: ['existingVisualIdentity', 'brandIdentity', 'productMaturity'],
        kind: 'CONSTRAINS',
        summary: 'Brownfield identity preservation constrains fresh brand expression.',
        reason:
          'Extending an existing codebase without explicit redesign approval requires aligning new surfaces with existing tokens, fonts, and components.',
      }),
    );
  }

  // 1. Greenfield declaration vs supplied Phase 06 analysis
  if (spec.productContext.mode === 'GREENFIELD' && projectAnalysis) {
    conflicts.push(
      CrossDimensionConflictSchema.parse({
        id: seqId('DCXK', kIdx++),
        dimensions: ['existingVisualIdentity', 'productMaturity'],
        severity: 'HIGH',
        summary:
          'Specification declares GREENFIELD mode, yet a Phase 06 brownfield ProjectAnalysisResult was supplied.',
        leftSignal: 'spec.productContext.mode === GREENFIELD',
        rightSignal: `ProjectAnalysisResult provided (${projectAnalysis.analysis.projectIdentity.name})`,
        consequence:
          'Ignoring real codebase evidence risks overwriting existing files/tokens, while blindly applying brownfield locks may restrict an intended greenfield starter.',
        resolutionOptions: [
          'Confirm whether this task modifies the analyzed repository (switch mode to BROWNFIELD) or targets a brand-new project (remove projectAnalysis).',
        ],
        preservesExplicitRequirement: true,
      }),
    );
  }

  // 1b. Mismatched brownfieldProduct metadata vs supplied ProjectAnalysisResult
  if (projectAnalysis && spec.productContext.brownfieldProject) {
    const bf = spec.productContext.brownfieldProject;
    const paId = projectAnalysis.analysis.projectIdentity;
    const paStyling = projectAnalysis.analysis.architecture.styling;
    if (bf.projectName.toLowerCase() !== paId.name.toLowerCase()) {
      conflicts.push(
        CrossDimensionConflictSchema.parse({
          id: seqId('DCXK', kIdx++),
          dimensions: ['existingVisualIdentity', 'productMaturity'],
          severity: 'CRITICAL',
          summary: `Mismatched brownfield project identity: spec references '${bf.projectName}', while ProjectAnalysisResult is for '${paId.name}'.`,
          leftSignal: `spec.brownfieldProject.projectName === ${bf.projectName}`,
          rightSignal: `projectAnalysis.projectIdentity.name === ${paId.name}`,
          consequence:
            'Applying design context from mismatched project records risks corrupting identity preservation and stack constraints.',
          resolutionOptions: [
            'Pass the ProjectAnalysisResult matching the target specification project, or regenerate the specification against the intended repository.',
          ],
          preservesExplicitRequirement: true,
        }),
      );
    }
    if (bf.framework.toLowerCase() !== paId.framework.name.toLowerCase()) {
      conflicts.push(
        CrossDimensionConflictSchema.parse({
          id: seqId('DCXK', kIdx++),
          dimensions: ['existingVisualIdentity', 'productMaturity'],
          severity: 'HIGH',
          summary: `Mismatched framework between spec ('${bf.framework}') and ProjectAnalysisResult ('${paId.framework.name}').`,
          leftSignal: `spec.brownfieldProject.framework === ${bf.framework}`,
          rightSignal: `projectAnalysis.framework.name === ${paId.framework.name}`,
          consequence:
            'Framework-specific conventions and token tooling assumptions may be invalid.',
          resolutionOptions: [
            'Re-run Phase 06 analysis on the intended repository and rebuild the ProductSpecification.',
          ],
          preservesExplicitRequirement: true,
        }),
      );
    }
    if (bf.stylingEngine.toLowerCase() !== paStyling.primaryEngine.toLowerCase()) {
      conflicts.push(
        CrossDimensionConflictSchema.parse({
          id: seqId('DCXK', kIdx++),
          dimensions: ['existingVisualIdentity', 'brandIdentity'],
          severity: 'HIGH',
          summary: `Mismatched styling engine between spec ('${bf.stylingEngine}') and ProjectAnalysisResult ('${paStyling.primaryEngine}').`,
          leftSignal: `spec.brownfieldProject.stylingEngine === ${bf.stylingEngine}`,
          rightSignal: `projectAnalysis.styling.primaryEngine === ${paStyling.primaryEngine}`,
          consequence:
            'Token reuse and styling preservation guidance could target the wrong pipeline.',
          resolutionOptions: [
            'Reconcile spec metadata with the live Phase 06 styling engine scan before downstream implementation.',
          ],
          preservesExplicitRequirement: true,
        }),
      );
    }
    if (bf.router.toLowerCase() !== paId.framework.router.toLowerCase()) {
      conflicts.push(
        CrossDimensionConflictSchema.parse({
          id: seqId('DCXK', kIdx++),
          dimensions: ['existingVisualIdentity', 'contentVolume'],
          severity: 'MEDIUM',
          summary: `Mismatched router between spec ('${bf.router}') and ProjectAnalysisResult ('${paId.framework.router}').`,
          leftSignal: `spec.brownfieldProject.router === ${bf.router}`,
          rightSignal: `projectAnalysis.framework.router === ${paId.framework.router}`,
          consequence:
            'Navigation and layout-route expectations may diverge from the actual codebase.',
          resolutionOptions: ['Refresh specification from the matching Phase 06 scan.'],
          preservesExplicitRequirement: true,
        }),
      );
    }
  }

  // 1c. Contradictory explicit prototype/POC claim on an established-scale brownfield codebase
  if (
    projectAnalysis &&
    dimensions.productMaturity.stage === 'PROTOTYPE' &&
    dimensions.productMaturity.isUncertain &&
    (projectAnalysis.analysis.architecture.routes.length >= 8 ||
      projectAnalysis.analysis.architecture.components.length >= 15) &&
    (projectAnalysis.analysis.dependencies.tools.testFrameworks.length > 0 ||
      Boolean(projectAnalysis.analysis.dependencies.scripts['test'])) &&
    (projectAnalysis.analysis.architecture.styling.detectedDesignSystems.length > 0 ||
      (projectAnalysis.analysis.architecture.styling.hasDesignTokens &&
        (projectAnalysis.analysis.architecture.styling.tokenDetails?.totalTokensDetected ?? 0) >=
          10))
  ) {
    conflicts.push(
      CrossDimensionConflictSchema.parse({
        id: seqId('DCXK', kIdx++),
        dimensions: ['productMaturity', 'existingVisualIdentity'],
        severity: 'HIGH',
        summary:
          'User described a prototype/POC, yet Phase 06 evidence shows established-scale routes, components, tests, and design tokens.',
        leftSignal: 'Specification text contains prototype/POC lifecycle claim',
        rightSignal: `Phase 06 scan: ${projectAnalysis.analysis.architecture.routes.length} routes, ${projectAnalysis.analysis.architecture.components.length} components, tests & tokens present`,
        consequence:
          'Treating an active established system as a throwaway prototype risks breaking shared components and regression coverage.',
        resolutionOptions: [
          'Confirm whether work targets an isolated throwaway sandbox branch or an existing production system.',
        ],
        preservesExplicitRequirement: true,
      }),
    );
  }

  // 2. Brownfield preserveExistingIdentity vs explicit REDESIGN engagement mode
  if (
    spec.visualConstraints.preserveExistingIdentity &&
    spec.productContext.engagementMode === 'REDESIGN'
  ) {
    conflicts.push(
      CrossDimensionConflictSchema.parse({
        id: seqId('DCXK', kIdx++),
        dimensions: ['existingVisualIdentity', 'brandIdentity'],
        severity: 'HIGH',
        summary: 'Specification requests both REDESIGN and preserveExistingIdentity.',
        leftSignal: 'engagementMode === REDESIGN',
        rightSignal: 'visualConstraints.preserveExistingIdentity === true',
        consequence:
          'Unclear whether to retain existing visual tokens/fonts while restructuring layouts, or replace visual identity entirely.',
        resolutionOptions: [
          'Preserve brand palette/typography while redesigning information architecture.',
          'Explicitly approve full visual identity replacement.',
        ],
        preservesExplicitRequirement: true,
      }),
    );
  }

  // 3. Partial Phase 06 scan coverage limiting identity confidence
  if (
    projectAnalysis &&
    (projectAnalysis.analysis.status === 'PARTIAL' || projectAnalysis.analysis.status === 'FAILED')
  ) {
    conflicts.push(
      CrossDimensionConflictSchema.parse({
        id: seqId('DCXK', kIdx++),
        dimensions: ['existingVisualIdentity', 'productMaturity'],
        severity: 'MEDIUM',
        summary: `Incomplete Phase 06 scan (${projectAnalysis.analysis.status}) limits confidence in existing identity and maturity.`,
        leftSignal: `coverage status=${projectAnalysis.analysis.status}`,
        rightSignal: `limitsHit=[${projectAnalysis.analysis.coverage.limitsHit.join(', ') || 'unspecified'}]`,
        consequence:
          'Unscanned tokens, fonts, tests, or components could be misclassified as absent.',
        resolutionOptions: [
          'Re-run Phase 06 scan with expanded limits on the target app workspace before making destructive identity changes.',
        ],
        preservesExplicitRequirement: true,
      }),
    );
  }

  // 4. Explicit prohibited technologies vs existing brownfield stack
  if (projectAnalysis) {
    const brownfieldDeps = new Set(
      [
        ...Object.keys(projectAnalysis.analysis.dependencies.direct),
        ...Object.keys(projectAnalysis.analysis.dependencies.devDependencies),
        projectAnalysis.analysis.architecture.styling.primaryEngine,
        projectAnalysis.analysis.projectIdentity.framework.name,
      ].map((s) => s.toLowerCase()),
    );
    const prohibitedTechs = spec.technicalConstraints.technologies.filter(
      (t) => t.status === 'USER_PROHIBITED',
    );
    for (const pt of prohibitedTechs) {
      const matched = Array.from(brownfieldDeps).find((d) => matchesPackageToken(d, pt.technology));
      if (matched) {
        conflicts.push(
          CrossDimensionConflictSchema.parse({
            id: seqId('DCXK', kIdx++),
            dimensions: ['existingVisualIdentity', 'productMaturity'],
            severity: 'CRITICAL',
            summary: `User prohibits '${pt.technology}', yet the existing brownfield codebase already uses '${matched}'.`,
            leftSignal: `USER_PROHIBITED: ${pt.technology} (${pt.id})`,
            rightSignal: `Phase 06 detected: ${matched}`,
            consequence:
              'Adding changes without resolving this conflict either violates an explicit prohibition or triggers an unplanned stack migration.',
            resolutionOptions: [
              `Grant explicit scoped exception for existing '${matched}' code while avoiding new usage.`,
              `Approve an explicit migration plan away from '${matched}' prior to UI implementation.`,
            ],
            preservesExplicitRequirement: true,
          }),
        );
      }
    }
  }

  // 5. High interaction complexity vs ultra-minimal/sparse/experimental/brutalist brand expression
  const brandLower = dimensions.brandIdentity.personalityAttributes.join(' ').toLowerCase();
  const visualLower = spec.visualConstraints.items
    .map((v) => v.statement)
    .join(' ')
    .toLowerCase();
  const wantsMinimalOrExperimental =
    /\b(?:minimal|minimalist|ultra[- ]?minimal|sparse|brutal|brutalist|experimental)\b/.test(
      `${brandLower} ${visualLower}`,
    );
  if (
    (dimensions.interactionComplexity.tier === 'HIGH' ||
      dimensions.interactionComplexity.tier === 'CRITICAL') &&
    wantsMinimalOrExperimental
  ) {
    tradeOffs.push(
      CrossDimensionTradeOffSchema.parse({
        id: seqId('DCXT', tIdx++),
        dimensions: ['interactionComplexity', 'brandIdentity'],
        tension: `High interaction complexity (${dimensions.interactionComplexity.tier}) vs expressive minimal/sparse/experimental brand cues.`,
        guidance:
          'Apply subtraction to decorative chrome and visual noise only — never strip labels, boundaries, state cues, or navigation landmarks needed for complex workflows.',
        reason:
          'Users executing multi-step or CRUD workflows require visible boundaries and clear recovery states; excessive stripping hurts usability.',
      }),
    );
  }

  // 6. High/massive content volume vs single-page / landing-page website type
  if (
    (dimensions.contentVolume.tier === 'HIGH' || dimensions.contentVolume.tier === 'MASSIVE') &&
    spec.productContext.websiteType === 'landing-page'
  ) {
    conflicts.push(
      CrossDimensionConflictSchema.parse({
        id: seqId('DCXK', kIdx++),
        dimensions: ['contentVolume', 'interactionComplexity'],
        severity: 'MEDIUM',
        summary: `High content volume (${dimensions.contentVolume.tier}) conflicts with single landing-page format.`,
        leftSignal: `contentVolume.tier === ${dimensions.contentVolume.tier}`,
        rightSignal: 'websiteType === landing-page',
        consequence:
          'Cramming extensive entities or pages onto one scrolling view degrades discoverability, performance, and scannability.',
        resolutionOptions: [
          'Expand scope to a multi-page website or web application with progressive disclosure.',
          'Trim landing-page scope to summary highlights while deferring full catalog/records.',
        ],
        preservesExplicitRequirement: true,
      }),
    );
  }

  // 7. Playful / whimsical / experimental brand tone inside high-stakes clinical/financial/admin contexts
  const highStakesSet = new Set<string>(['healthcare', 'fintech', 'administration']);
  const highStakesDomain =
    highStakesSet.has(dimensions.industry.primaryIndustry) ||
    dimensions.industry.secondaryIndustries.some((d) => highStakesSet.has(d));
  if (
    highStakesDomain &&
    /\b(?:playful|whimsical|experimental|chaotic|edgy)\b/.test(`${brandLower} ${visualLower}`)
  ) {
    tradeOffs.push(
      CrossDimensionTradeOffSchema.parse({
        id: seqId('DCXT', tIdx++),
        dimensions: ['brandIdentity', 'industry', 'accessibilityRequirements'],
        tension: `Expressive playful/experimental tone inside a high-stakes domain (${dimensions.industry.primaryIndustry}).`,
        guidance:
          'Scope warmth and personality to onboarding, illustrations, or non-critical feedback while keeping clinical/financial alerts, numbers, and confirmations calm and unambiguous.',
        reason:
          'Playful styling is not banned categorically, yet unrestrained novelty in error or triage states undermines user trust and raises error risk.',
      }),
    );
  }

  // 8. Conflicting theme mode vs explicit avoidance
  const avoidancesJoined = dimensions.brandIdentity.explicitAvoidances.join(' | ').toLowerCase();
  if (
    (spec.visualConstraints.themeMode === 'DARK' &&
      /\bdark(?:\s+mode|\s+theme)?\b/.test(avoidancesJoined)) ||
    (spec.visualConstraints.themeMode === 'LIGHT' &&
      /\blight(?:\s+mode|\s+theme)?\b/.test(avoidancesJoined))
  ) {
    conflicts.push(
      CrossDimensionConflictSchema.parse({
        id: seqId('DCXK', kIdx++),
        dimensions: ['brandIdentity', 'existingVisualIdentity'],
        severity: 'CRITICAL',
        summary: `Requested themeMode '${spec.visualConstraints.themeMode}' directly conflicts with an explicit user avoidance.`,
        leftSignal: `visualConstraints.themeMode === ${spec.visualConstraints.themeMode}`,
        rightSignal: `explicitAvoidances: ${dimensions.brandIdentity.explicitAvoidances.join(' | ')}`,
        consequence:
          'Downstream theme and direction selection cannot satisfy both constraints simultaneously.',
        resolutionOptions: [
          'Confirm whether light, dark, or user-selectable dual theme mode governs.',
        ],
        preservesExplicitRequirement: true,
      }),
    );
  }

  // 9. Aesthetic preferences threatening WCAG 2.2 AA contrast / focus / reduced-motion
  // Exclude negative/avoidance statements so "Avoid low contrast" or "Do not remove focus outline"
  // never trigger false-positive WCAG conflict alerts.
  const positiveVisualText = spec.visualConstraints.items
    .filter((v) => !isNegativeVisualStatement(v.statement))
    .map((v) => v.statement)
    .join(' ')
    .toLowerCase();
  if (
    /\b(?:low\s+contrast|ultra[- ]?light\s+gray|remove\s+focus|no\s+focus\s+outline|borderless\s+inputs|disable\s+keyboard)\b/.test(
      positiveVisualText,
    )
  ) {
    conflicts.push(
      CrossDimensionConflictSchema.parse({
        id: seqId('DCXK', kIdx++),
        dimensions: ['brandIdentity', 'accessibilityRequirements'],
        severity: 'CRITICAL',
        summary:
          'Visual preference threatens mandatory WCAG 2.2 AA accessibility floors (contrast, focus visibility, or keyboard access).',
        leftSignal:
          'Visual preference mentions low-contrast / missing focus / borderless control / keyboard restriction',
        rightSignal: 'WCAG 2.2 AA normative floor (SC 1.4.3, 1.4.11, 2.4.7, 2.1.1)',
        consequence:
          'Implementing the preference literally creates critical accessibility failures and excludes assistive/keyboard users.',
        resolutionOptions: [
          'Achieve understated visual softness via hue harmony, spacing, and typography rather than failing 4.5:1 / 3:1 contrast or hiding focus outlines.',
        ],
        preservesExplicitRequirement: true,
      }),
    );
  }

  // 10. Conversion optimization requested with zero stated measurable criteria
  if (
    dimensions.conversionGoal.commercialObjectives.length > 0 &&
    dimensions.conversionGoal.statedMeasurableCriteria.length === 0
  ) {
    tradeOffs.push(
      CrossDimensionTradeOffSchema.parse({
        id: seqId('DCXT', tIdx++),
        dimensions: ['conversionGoal', 'contentVolume'],
        tension:
          'Commercial conversion objectives are stated without numeric baseline or target criteria.',
        guidance:
          'Prioritize clarity of primary user flows and instrumentation hooks without fabricating KPI percentage targets.',
        reason:
          'Without real baselines, asserting arbitrary numeric conversion targets produces misleading success criteria.',
      }),
    );
  }

  // 11. Early maturity vs high/critical interaction complexity
  if (
    (dimensions.productMaturity.stage === 'PROTOTYPE' ||
      dimensions.productMaturity.stage === 'MVP') &&
    (dimensions.interactionComplexity.tier === 'HIGH' ||
      dimensions.interactionComplexity.tier === 'CRITICAL')
  ) {
    tradeOffs.push(
      CrossDimensionTradeOffSchema.parse({
        id: seqId('DCXT', tIdx++),
        dimensions: ['productMaturity', 'interactionComplexity'],
        tension: `Early lifecycle maturity (${dimensions.productMaturity.stage}) paired with ${dimensions.interactionComplexity.tier} interaction complexity.`,
        guidance:
          'Sequence critical safety, auth, and error-recovery states first while avoiding over-engineered component-token abstractions.',
        reason:
          'Attempting full enterprise system abstraction during an MVP slows iteration while omitting critical workflow error states breaks core usability.',
      }),
    );
  }

  // 12. Carry forward unresolved upstream Phase 07 conflicts verbatim
  for (const upstream of spec.openQuestions.conflicts) {
    conflicts.push(
      CrossDimensionConflictSchema.parse({
        id: seqId('DCXK', kIdx++),
        dimensions:
          upstream.category === 'DESIGN'
            ? ['brandIdentity', 'existingVisualIdentity']
            : upstream.category === 'SECURITY'
              ? ['industry', 'interactionComplexity']
              : upstream.category === 'BROWNFIELD_CONSTRAINT'
                ? ['existingVisualIdentity', 'productMaturity']
                : ['interactionComplexity', 'contentVolume'],
        severity: upstream.impact,
        summary: `[Upstream ${upstream.id}] ${upstream.summary}`,
        leftSignal: upstream.leftRequirement,
        rightSignal: upstream.rightRequirement,
        consequence: upstream.consequences ?? upstream.summary,
        resolutionOptions:
          upstream.resolutionOptions && upstream.resolutionOptions.length > 0
            ? upstream.resolutionOptions
            : [upstream.resolutionGuidance],
        preservesExplicitRequirement: true,
      }),
    );
  }

  return { relationships, conflicts, tradeOffs };
}

function buildPreservedConstraints(
  spec: ProductSpecification,
): DesignContext['preservedConstraints'] {
  const explicitRequirements = dedupeStrings([
    ...spec.requiredPages.confirmed.map((p) => `[PAGE ${p.id}] ${p.name} (${p.route})`),
    ...spec.functionalRequirements.items
      .filter((r) => r.priority === 'MANDATORY' && r.provenanceTag === 'CONFIRMED')
      .map((r) => `[${r.id}] ${r.title}: ${r.description}`),
    ...spec.technicalConstraints.technologies
      .filter((t) => t.status === 'USER_REQUIRED')
      .map((t) => `[TECH-REQ ${t.id}] ${t.technology}`),
    ...spec.technicalConstraints.constraints
      .filter((c) => c.binding)
      .map((c) => `[CONSTRAINT ${c.id}] ${c.statement}`),
    ...spec.visualConstraints.items
      .filter((v) => v.bindingLevel === 'MANDATORY' && !isNegativeVisualStatement(v.statement))
      .map((v) => `[VISUAL ${v.id}] ${v.statement}`),
  ]);

  const explicitExclusions = dedupeStrings([
    ...spec.requiredPages.outOfScope.map(
      (p) => `[OUT-OF-SCOPE PAGE ${p.id}] ${p.name} (${p.route})`,
    ),
    ...spec.functionalRequirements.items
      .filter((r) => r.priority === 'PROHIBITED')
      .map((r) => `[PROHIBITED ${r.id}] ${r.title}: ${r.description}`),
    ...spec.technicalConstraints.technologies
      .filter((t) => t.status === 'USER_PROHIBITED')
      .map((t) => `[PROHIBITED TECH ${t.id}] ${t.technology}`),
    ...spec.visualConstraints.items
      .filter((v) => isNegativeVisualStatement(v.statement))
      .map((v) => `[AVOID ${v.id}] ${v.statement}`),
  ]);

  const permittedItems = dedupeStrings(
    spec.technicalConstraints.technologies
      .filter((t) => t.status === 'USER_PERMITTED')
      .map((t) => `[TECH-PERMITTED ${t.id}] ${t.technology}`),
  );

  const optionalItems = dedupeStrings([
    ...spec.requiredPages.proposed
      .filter((p) => p.classification === 'OPTIONAL')
      .map((p) => `[OPTIONAL PAGE ${p.id}] ${p.name} (${p.route})`),
    ...spec.functionalRequirements.items
      .filter((r) => r.priority === 'OPTIONAL')
      .map((r) => `[OPTIONAL ${r.id}] ${r.title}: ${r.description}`),
    ...spec.technicalConstraints.technologies
      .filter((t) => t.status === 'USER_OPTIONAL')
      .map((t) => `[TECH-OPTIONAL ${t.id}] ${t.technology}`),
  ]);

  const conditionalItems = dedupeStrings(
    spec.technicalConstraints.technologies
      .filter((t) => t.status === 'USER_CONDITIONAL')
      .map((t) => `[TECH-CONDITIONAL ${t.id}] ${t.technology}: ${t.rationale}`),
  );

  const unresolvedItems = dedupeStrings([
    ...spec.technicalConstraints.technologies
      .filter((t) => t.status === 'USER_UNRESOLVED')
      .map((t) => `[TECH-UNRESOLVED ${t.id}] ${t.technology}`),
    ...spec.openQuestions.questions
      .filter((q) => !q.status || q.status === 'OPEN' || q.status === 'DEFERRED')
      .map((q) => `[${q.id}] ${q.question}`),
    ...spec.openQuestions.missingDetails.map((m) => `[${m.id}] ${m.description}`),
    ...spec.requiredPages.unresolved.map((p) => `[PAGE ${p.id}] ${p.name}`),
  ]);

  const deferredDecisions = dedupeStrings(
    spec.openQuestions.deferredDecisions.map((d) => `[${d.id}] ${d.summary}: ${d.value}`),
  );
  const rejectedDecisions = dedupeStrings(
    spec.openQuestions.rejectedDecisions.map((d) => `[${d.id}] ${d.summary}: ${d.value}`),
  );

  return {
    explicitRequirements,
    explicitExclusions,
    permittedItems,
    optionalItems,
    conditionalItems,
    unresolvedItems,
    deferredDecisions,
    rejectedDecisions,
  };
}

function buildDirectionPreparation(
  spec: ProductSpecification,
  dimensions: DesignContext['dimensions'],
  preserved: DesignContext['preservedConstraints'],
  projectAnalysis?: ProjectAnalysisResult,
): DesignContext['directionPreparation'] {
  // Read-only reuse of Phase 08.1 canonical compatibility engine — does NOT select a winner
  const assessments = canonicalVisualDirectionRegistry.assessCompatibility(spec, {
    projectAnalysis,
  });

  const compatibleDirectionIds = assessments
    .filter((a) => a.fit === 'SUITABLE')
    .map((a) => a.directionId);
  const conditionalBrownfieldDirectionIds = assessments
    .filter((a) => a.fit === 'CONDITIONAL_BROWNFIELD')
    .map((a) => a.directionId);
  const cautionedDirectionIds = assessments
    .filter((a) => a.fit === 'CAUTION')
    .map((a) => a.directionId);
  const unsuitableDirectionIds = assessments
    .filter((a) => a.fit === 'UNSUITABLE')
    .map((a) => a.directionId);

  const signals: DesignContext['directionPreparation']['contextSignalsForSelection'] = [
    {
      dimension: 'industry',
      signal: dimensions.industry.isUnconventionalOrUnknown
        ? 'Domain unknown — avoid industry-based pruning.'
        : `Domain=${dimensions.industry.primaryIndustry}${dimensions.industry.isMultiIndustry ? ` + [${dimensions.industry.secondaryIndustries.join(', ')}]` : ''}`,
      reason:
        'Trust invariants and cross-industry expectations guide compatibility without forcing style stereotypes.',
    },
    {
      dimension: 'brandIdentity',
      signal:
        dimensions.brandIdentity.status === 'UNKNOWN'
          ? 'Brand identity unresolved — keep direction choice open pending user input.'
          : `Attributes=[${dimensions.brandIdentity.personalityAttributes.join(', ')}], avoidances=${dimensions.brandIdentity.explicitAvoidances.length}`,
      reason:
        'Explicit brand expression and avoidances are primary user-authority signals for direction selection.',
    },
    {
      dimension: 'contentVolume',
      signal: `tier=${dimensions.contentVolume.tier}, density=${dimensions.contentVolume.densityExpectation}`,
      reason: 'Matches spatial density and navigation grammar to real content volume.',
    },
    {
      dimension: 'interactionComplexity',
      signal: `tier=${dimensions.interactionComplexity.tier}, cognitiveLoad=${dimensions.interactionComplexity.cognitiveLoadLevel}`,
      reason: 'Ensures complex workflows keep explicit state clarity and predictable landmarks.',
    },
    {
      dimension: 'accessibilityRequirements',
      signal: `WCAG 2.2 AA normative floor + ${dimensions.accessibilityRequirements.explicitUserNeeds.length} explicit project need(s)`,
      reason:
        'Every candidate direction must satisfy normative accessibility floors regardless of aesthetic voice.',
    },
    {
      dimension: 'existingVisualIdentity',
      signal: `status=${dimensions.existingVisualIdentity.status}, preserve=${dimensions.existingVisualIdentity.preservationRequired}`,
      reason: 'Prevents destructive restyling when extending an existing brownfield repository.',
    },
  ];

  return {
    phaseBoundaryNote:
      'Phase 08.2 prepares verified context constraints and read-only Phase 08.1 compatibility partitions only; it does NOT rank candidates, pick a winning visual direction, or generate design tokens.',
    requiredConstraints: dedupeStrings([
      'WCAG 2.2 AA normative floor (SC 1.4.3, 1.4.11, 2.5.8, 2.4.7, 2.1.1, 4.1.2).',
      ...dimensions.accessibilityRequirements.explicitUserNeeds,
      ...dimensions.existingVisualIdentity.preservationRequirements,
    ]),
    explicitAvoidances: dedupeStrings([
      ...dimensions.brandIdentity.explicitAvoidances,
      ...preserved.explicitExclusions,
    ]),
    preferredThemeMode: spec.visualConstraints.themeMode,
    brownfieldPreservationRequired: dimensions.existingVisualIdentity.preservationRequired,
    compatibleDirectionIds,
    conditionalBrownfieldDirectionIds,
    cautionedDirectionIds,
    unsuitableDirectionIds,
    contextSignalsForSelection: signals,
  };
}

function computeProvenanceSummary(
  spec: ProductSpecification,
  dimensions: DesignContext['dimensions'],
): DesignContext['provenanceSummary'] {
  const allFindings: DesignContextFinding[] = [
    ...dimensions.industry.findings,
    ...dimensions.brandIdentity.findings,
    ...dimensions.audience.findings,
    ...dimensions.productMaturity.findings,
    ...dimensions.contentVolume.findings,
    ...dimensions.conversionGoal.findings,
    ...dimensions.interactionComplexity.findings,
    ...dimensions.accessibilityRequirements.findings,
    ...dimensions.existingVisualIdentity.findings,
  ];

  let verifiedFactCount = 0;
  let contextualInferenceCount = 0;
  let recommendationCount = 0;
  let unknownCount = 0;
  const evidenceIds: string[] = [];

  for (const f of allFindings) {
    if (f.factStatus === 'VERIFIED_FACT') verifiedFactCount++;
    else if (f.factStatus === 'CONTEXTUAL_INFERENCE') contextualInferenceCount++;
    else if (f.factStatus === 'RECOMMENDATION') recommendationCount++;
    else unknownCount++;
    evidenceIds.push(...f.evidenceIds);
  }

  for (const req of dimensions.accessibilityRequirements.normativeRequirements) {
    evidenceIds.push(req.evidenceId);
  }
  for (const enh of dimensions.accessibilityRequirements.recommendedEnhancements) {
    evidenceIds.push(enh.evidenceId);
  }

  const limitations = dedupeStrings([
    ...dimensions.industry.limitations,
    ...dimensions.brandIdentity.limitations,
    ...dimensions.audience.limitations,
    ...dimensions.productMaturity.limitations,
    ...dimensions.contentVolume.limitations,
    ...dimensions.conversionGoal.limitations,
    ...dimensions.interactionComplexity.limitations,
    ...dimensions.accessibilityRequirements.limitations,
    ...dimensions.existingVisualIdentity.limitations,
    'Deterministic analysis relies on validated Contract 31 specification facts and optional Contract 29 Phase 06 scans; runtime behavior and subjective aesthetics require human/browser review.',
  ]);

  return {
    verifiedFactCount,
    contextualInferenceCount,
    recommendationCount,
    unknownCount,
    evidenceIds: dedupeStrings(evidenceIds).sort(),
    phase05Patterns: dedupeStrings(spec.productContext.phase05Patterns).sort(),
    limitations,
  };
}

/**
 * Analyzes a validated Phase 07 ProductSpecification (and optional Phase 06 ProjectAnalysisResult)
 * across all nine mandatory Design Context Intelligence dimensions (Phase 08.2, Contract 33).
 *
 * Output is deterministic (zero volatile UUIDs or timestamps), strictly Zod-validated,
 * deeply frozen, and strictly scoped prior to direction ranking or token generation.
 */
export function analyzeDesignContext(
  rawSpec: ProductSpecification,
  options: AnalyzeDesignContextOptions = {},
): DesignContext {
  const specCheck = ProductSpecificationSchema.safeParse(rawSpec);
  if (!specCheck.success) {
    throw new UIForgeError({
      code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
      category: ErrorCategory.VALIDATION,
      message: 'Supplied ProductSpecification failed Contract 31 schema validation.',
      fieldErrors: specCheck.error.issues.map((issue) => ({
        path: issue.path.join('.') || 'specification',
        issue: issue.message,
      })),
    });
  }

  let validatedProjectAnalysis: ProjectAnalysisResult | undefined;
  if (options.projectAnalysis !== undefined) {
    const paCheck = ProjectAnalysisResultSchema.safeParse(options.projectAnalysis);
    if (!paCheck.success) {
      throw new UIForgeError({
        code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
        category: ErrorCategory.VALIDATION,
        message: 'Supplied ProjectAnalysisResult failed Contract 29 schema validation.',
        fieldErrors: paCheck.error.issues.map((issue) => ({
          path: issue.path.join('.') || 'projectAnalysis',
          issue: issue.message,
        })),
      });
    }
    validatedProjectAnalysis = paCheck.data;
  }

  const spec = specCheck.data;
  const ctx: DimensionBuilderContext = {
    spec,
    projectAnalysis: validatedProjectAnalysis,
    corpusText: buildSpecCorpusText(spec),
  };

  const dimensions: DesignContext['dimensions'] = {
    industry: buildIndustryDimension(ctx),
    brandIdentity: buildBrandIdentityDimension(ctx),
    audience: buildAudienceDimension(ctx),
    productMaturity: buildProductMaturityDimension(ctx),
    contentVolume: buildContentVolumeDimension(ctx),
    conversionGoal: buildConversionGoalDimension(ctx),
    interactionComplexity: buildInteractionComplexityDimension(ctx),
    accessibilityRequirements: buildAccessibilityDimension(ctx),
    existingVisualIdentity: buildExistingVisualIdentityDimension(ctx),
  };

  const crossDimensionAnalysis = analyzeCrossDimensions(spec, dimensions, validatedProjectAnalysis);
  const preservedConstraints = buildPreservedConstraints(spec);
  const directionPreparation = buildDirectionPreparation(
    spec,
    dimensions,
    preservedConstraints,
    validatedProjectAnalysis,
  );
  const provenanceSummary = computeProvenanceSummary(spec, dimensions);

  const payload = DesignContextSchema.parse({
    $schema: 'https://schemas.uiforge.dev/v1/design-context.json',
    contextVersion: '1.0.0',
    engineVersion: options.engineVersion ?? '0.1.0',
    sourceSpecificationRevision: spec.revision,
    mode: spec.productContext.mode,
    engagementMode: spec.productContext.engagementMode,
    productName: spec.productContext.name,
    originalUserIntent: spec.productContext.originalUserIntent,
    dimensions,
    crossDimensionAnalysis,
    directionPreparation,
    preservedConstraints,
    provenanceSummary,
  });

  return deepFreeze(payload);
}

/**
 * Renders a concise, auditable Markdown summary matching a validated Contract 33 DesignContext.
 */
export function renderDesignContextMarkdown(context: DesignContext): string {
  const lines: string[] = [
    `# Design Context Report: ${context.productName}`,
    '',
    `- **Contract:** \`uiforge.contract.design-context.v1\` (v${context.contextVersion})`,
    `- **Mode:** ${context.mode} / ${context.engagementMode}`,
    `- **Source Spec Revision:** r${context.sourceSpecificationRevision}`,
    `- **Fact Counts:** ${context.provenanceSummary.verifiedFactCount} verified fact(s), ${context.provenanceSummary.contextualInferenceCount} contextual inference(s), ${context.provenanceSummary.recommendationCount} recommendation(s), ${context.provenanceSummary.unknownCount} unknown(s)`,
    '',
    '## Nine Context Dimensions',
    '',
    `1. **Industry:** ${context.dimensions.industry.summary}`,
    `2. **Brand Identity:** ${context.dimensions.brandIdentity.summary}`,
    `3. **Audience:** ${context.dimensions.audience.summary}`,
    `4. **Product Maturity:** ${context.dimensions.productMaturity.summary}`,
    `5. **Content Volume:** ${context.dimensions.contentVolume.summary}`,
    `6. **Conversion Goal:** ${context.dimensions.conversionGoal.summary}`,
    `7. **Interaction Complexity:** ${context.dimensions.interactionComplexity.summary}`,
    `8. **Accessibility Requirements:** ${context.dimensions.accessibilityRequirements.summary}`,
    `9. **Existing Visual Identity:** ${context.dimensions.existingVisualIdentity.summary}`,
    '',
    '## Cross-Dimension Analysis',
    '',
    `- **Relationships:** ${context.crossDimensionAnalysis.relationships.length}`,
    `- **Conflicts:** ${context.crossDimensionAnalysis.conflicts.length}`,
    ...context.crossDimensionAnalysis.conflicts.map(
      (c) => `  - **${c.id} [${c.severity}]** ${c.summary}`,
    ),
    `- **Trade-Offs:** ${context.crossDimensionAnalysis.tradeOffs.length}`,
    ...context.crossDimensionAnalysis.tradeOffs.map((t) => `  - **${t.id}** ${t.tension}`),
    '',
    '## Direction Preparation (Phase 08.1 Compatibility Partitions)',
    '',
    `> ${context.directionPreparation.phaseBoundaryNote}`,
    '',
    `- **Preferred Theme:** ${context.directionPreparation.preferredThemeMode}`,
    `- **Brownfield Preservation Required:** ${context.directionPreparation.brownfieldPreservationRequired ? 'Yes' : 'No'}`,
    `- **Suitable:** ${context.directionPreparation.compatibleDirectionIds.join(', ') || 'None'}`,
    `- **Conditional Brownfield:** ${context.directionPreparation.conditionalBrownfieldDirectionIds.join(', ') || 'None'}`,
    `- **Caution:** ${context.directionPreparation.cautionedDirectionIds.join(', ') || 'None'}`,
    `- **Unsuitable:** ${context.directionPreparation.unsuitableDirectionIds.join(', ') || 'None'}`,
    '',
  ];
  return lines.join('\n');
}
