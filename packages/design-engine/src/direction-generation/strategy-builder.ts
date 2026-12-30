import type {
  DesignContext,
  DirectionThemeMode,
  GeneratedVisualDirectionCandidate,
  ProductSpecification,
  ProjectAnalysisResult,
} from '@uiforge/contracts';
import { PHASE05_EVIDENCE, dedupeStrings } from '../design-context/shared.js';
import type { CandidateBlueprint } from './selector-diversity.js';

function baseConstraints(context: DesignContext, blueprint: CandidateBlueprint): string[] {
  const constraints = [
    'WCAG 2.2 AA normative floor (SC 1.4.3, 1.4.11, 2.5.8, 2.4.7, 2.1.1, 4.1.2).',
    ...context.directionPreparation.explicitAvoidances,
  ];
  if (blueprint.assessment.brownfieldPreservationRequired) {
    constraints.push(blueprint.primary.brownfieldCompatibility.identityPreservationRule);
  }
  return dedupeStrings(constraints);
}

function buildTitle(blueprint: CandidateBlueprint, context: DesignContext): string {
  const sector = context.dimensions.industry.isUnconventionalOrUnknown
    ? 'Exploratory'
    : context.dimensions.industry.interfaceType &&
        context.dimensions.industry.interfaceType !== 'unknown'
      ? context.dimensions.industry.interfaceType.replaceAll('-', ' ')
      : context.dimensions.industry.primaryIndustry.replaceAll('-', ' ');
  const capSector = sector.charAt(0).toUpperCase() + sector.slice(1);
  if (blueprint.approach === 'HYBRID_DIRECTION' && blueprint.secondary) {
    return `${blueprint.primary.name} + ${blueprint.secondary.name} Hybrid (${capSector})`;
  }
  return `${blueprint.primary.name} Direction (${capSector})`;
}

/**
 * Generates a single complete, context-woven, traceable Contract 34 candidate covering
 * all nine mandatory visual direction strategy dimensions.
 */
export function buildCandidateFromBlueprint(params: {
  candidateId: string;
  blueprint: CandidateBlueprint;
  spec: ProductSpecification;
  context: DesignContext;
  projectAnalysis?: ProjectAnalysisResult;
}): GeneratedVisualDirectionCandidate {
  const { candidateId, blueprint, spec, context } = params;
  const primary = blueprint.primary;
  const secondary = blueprint.secondary;
  const isHybrid =
    blueprint.approach === 'HYBRID_DIRECTION' && Boolean(secondary && blueprint.hybrid);
  const dims = blueprint.hybrid?.blendedDimensions ?? primary.dimensions;
  const d = context.dimensions;

  const preserveBrownfield = blueprint.assessment.brownfieldPreservationRequired;
  const isExplicitRedesign =
    context.mode === 'BROWNFIELD' && context.engagementMode === 'REDESIGN' && !preserveBrownfield;
  const brownfieldMode: GeneratedVisualDirectionCandidate['brownfieldPreservationMode'] =
    preserveBrownfield ? 'EVOLVE_EXISTING' : isExplicitRedesign ? 'EXPLICIT_REDESIGN' : 'NONE';

  const brandUnknown = d.brandIdentity.status === 'UNKNOWN';
  const audienceRoles = d.audience.primaryRoles.join(', ') || d.audience.segmentType;
  const primaryOutcome = d.conversionGoal.primaryOutcomes[0];
  const caps = d.interactionComplexity.capabilities;
  const isDataFocused =
    caps.hasDataTablesOrCharts ||
    d.contentVolume.densityExpectation === 'DENSE' ||
    d.contentVolume.estimatedDataEntityCount >= 2 ||
    d.industry.primaryIndustry === 'dashboards' ||
    d.industry.secondaryIndustries.includes('dashboards') ||
    /\b(?:ledger|reconciliation|cashflow|telemetry|multi[- ]currency|audit\s+log|metrics?\s+table)\b/i.test(
      spec.productContext.originalUserIntent,
    );
  const isHighStakes =
    ['healthcare', 'fintech', 'administration'].includes(d.industry.primaryIndustry) ||
    d.industry.secondaryIndustries.some((s) =>
      ['healthcare', 'fintech', 'administration'].includes(s),
    );
  const declaredFonts = dedupeStrings(d.existingVisualIdentity.declaredFonts.map((f) => f.family));
  const existingDs = d.existingVisualIdentity.detectedDesignSystems;
  const existingIcons = d.existingVisualIdentity.iconLibraries;
  const tokens = d.existingVisualIdentity.tokensSummary;

  const commonConstraints = baseConstraints(context, blueprint);
  const profileEvidenceIds = primary.evidence.map((e) => e.evidenceId);
  const secondaryEvidenceIds = secondary ? secondary.evidence.map((e) => e.evidenceId) : [];

  const preferredTheme = spec.visualConstraints.themeMode;
  const avoidanceCorpus = [
    ...context.dimensions.brandIdentity.explicitAvoidances,
    ...context.preservedConstraints.explicitExclusions,
  ]
    .join(' | ')
    .toLowerCase();
  const avoidsDark =
    /\b(?:dark(?:\s+mode|\s+theme)?)\b/.test(avoidanceCorpus) ||
    /\b(?:no|never|avoid|forbid|prohibit|exclude|without)\b[^|.]{0,20}\bdark(?:\s+mode|\s+theme)?\b|\bdark(?:\s+mode|\s+theme)?\s+(?:prohibited|forbidden|banned|excluded|not\s+allowed)\b/i.test(
      spec.productContext.originalUserIntent,
    );
  const avoidsLight =
    /\b(?:light(?:\s+mode|\s+theme)?)\b/.test(avoidanceCorpus) ||
    /\b(?:no|never|avoid|forbid|prohibit|exclude|without)\b[^|.]{0,20}\blight(?:\s+mode|\s+theme)?\b|\blight(?:\s+mode|\s+theme)?\s+(?:prohibited|forbidden|banned|excluded|not\s+allowed)\b/i.test(
      spec.productContext.originalUserIntent,
    );
  const intentCorpus = [
    spec.productContext.originalUserIntent,
    ...context.dimensions.brandIdentity.explicitAvoidances,
    ...context.preservedConstraints.explicitExclusions,
  ]
    .join(' | ')
    .toLowerCase();
  const motionProhibited =
    /\b(?:(?:no|avoid|zero|disable|without)\s+(?:any\s+)?(?:animations?|motion)|static\s+(?:ui|interface)\s+only|(?:animations?|motion)\s+(?:prohibited|forbidden|banned|disabled))\b/.test(
      intentCorpus,
    );
  // General operating-environment ergonomic cues (protective handwear, harsh outdoor/industrial lighting, field conditions)
  const harshEnvironment =
    /\b(?:gloves?|gloved|mittens?|protective\s+gear|rugged|field\s+(?:engineers?|operators?|technicians?|screens?|terminals?)|warehouse|outdoor\s+glare|bright\s+sunlight|extreme\s+cold|wet\s+hands|low[- ]light\s+control|control\s+room|plant\s+floor)\b/.test(
      intentCorpus,
    );
  // General emotional-tone tension between empathetic/calm framing and stark/aggressive styling
  const sereneVsStarkTension =
    /\b(?:serene|dignified|compassionate|gentle|calm|empathetic|supportive|reassuring|grief|bereavement|memorial|funeral|clinical)\b/.test(
      intentCorpus,
    ) &&
    /\b(?:brutal|brutalist|brutally\s+stark|aggressive|abrasive|chaotic|confrontational)\b/.test(
      intentCorpus,
    );

  const baseThemeCompat: DirectionThemeMode[] =
    isHybrid && secondary
      ? primary.color.themeCompatibility.filter((t) =>
          secondary.color.themeCompatibility.includes(t),
        )
      : [...primary.color.themeCompatibility];
  // Strictly exclude DUAL and SYSTEM whenever dark or light mode is prohibited, because
  // both modes can activate the prohibited appearance.
  const filteredThemeModes = baseThemeCompat.filter((mode) => {
    if (avoidsDark && (mode === 'DARK' || mode === 'DUAL' || mode === 'SYSTEM')) return false;
    if (avoidsLight && (mode === 'LIGHT' || mode === 'DUAL' || mode === 'SYSTEM')) return false;
    return true;
  });
  const allowedThemeModes: DirectionThemeMode[] =
    preferredTheme !== 'UNRESOLVED' &&
    filteredThemeModes.includes(preferredTheme as DirectionThemeMode)
      ? [preferredTheme as DirectionThemeMode]
      : filteredThemeModes;

  const candidateConfidence: GeneratedVisualDirectionCandidate['confidence'] =
    d.industry.isUnconventionalOrUnknown ||
    brandUnknown ||
    d.audience.status === 'UNRESOLVED' ||
    d.contentVolume.tier === 'UNKNOWN' ||
    d.interactionComplexity.tier === 'UNKNOWN'
      ? 'LOW'
      : preserveBrownfield && d.existingVisualIdentity.status === 'PARTIAL_EVIDENCE'
        ? 'LOW'
        : 'MEDIUM';

  // 1. Design philosophy
  const designPhilosophy = {
    creativeIntent:
      isHybrid && secondary
        ? `${primary.coreArchetype} Moderated by scoped ${secondary.name} influence (weight ${blueprint.hybrid!.secondaryWeight}): ${blueprint.hybrid!.balanceRule}`
        : primary.coreArchetype,
    brandExpression: brandUnknown
      ? `Brand personality is currently unstated; hold expressive tone neutral within the ${primary.name} framework until brand traits are confirmed.`
      : `Express stated brand traits [${d.brandIdentity.personalityAttributes.join(', ')}] through ${primary.name} pacing, hierarchy, and restraint rather than template clichés.`,
    emotionalCharacter: dedupeStrings([
      ...primary.philosophy.emotionalImpact,
      ...(secondary ? secondary.philosophy.emotionalImpact.slice(0, 1) : []),
    ]),
    audienceSuitability:
      d.audience.status === 'UNRESOLVED'
        ? `Target audience is unresolved; favor approachable ${primary.name} clarity without assuming specialist shortcuts or novice oversimplification.`
        : `Calibrated for ${audienceRoles} (technical familiarity: ${d.audience.technicalFamiliarity}) with ${primary.dimensions.contentScannabilityFocus.toLowerCase().replaceAll('_', ' ')} emphasis.`,
    contextualRationale: `${primary.name} aligns with '${d.industry.primaryIndustry}' trust expectations and '${d.contentVolume.tier}' content scale${primaryOutcome ? ` while supporting primary outcome: "${primaryOutcome}"` : ''}.`,
    whatToDo: dedupeStrings([
      ...primary.philosophy.definingCharacteristics.slice(0, 3),
      ...(isHybrid && secondary
        ? [
            `Apply ${secondary.name} cues strictly to secondary details (${blueprint.hybrid!.balanceRule}).`,
          ]
        : []),
    ]),
    whyItSuitsProject: `Selected from Phase 08.1 compatible directions because ${primary.name} satisfies project trust, density (${dims.informationDensity}/5), and scannability (${dims.contentScannabilityFocus}) needs without relying on category stereotypes.`,
    governingConstraints: commonConstraints,
    factStatus: brandUnknown ? ('CONTEXTUAL_INFERENCE' as const) : ('VERIFIED_FACT' as const),
    epistemicTier: 'SUBJECTIVE_PREFERENCE' as const,
    evidenceIds: dedupeStrings([
      ...profileEvidenceIds.slice(0, 2),
      ...secondaryEvidenceIds.slice(0, 1),
    ]),
  };

  // 2. Layout strategy (genuine semantic synthesis for HYBRID_DIRECTION)
  const layoutStrategy = {
    composition:
      isHybrid && secondary
        ? `Synthesized ${primary.name} (${Math.round((1 - blueprint.hybrid!.secondaryWeight) * 100)}%) / ${secondary.name} (${Math.round(blueprint.hybrid!.secondaryWeight * 100)}%) composition: primary views apply "${primary.composition.hierarchyStrategy}" while secondary zones adopt "${secondary.composition.hierarchyStrategy}"`
        : primary.composition.hierarchyStrategy,
    gridSystem:
      isHybrid && secondary
        ? `Primary shell: ${primary.composition.gridSystem} | Secondary modules (${secondary.name}): ${secondary.composition.gridSystem}`
        : primary.composition.gridSystem,
    alignment:
      isHybrid && secondary
        ? `${primary.composition.alignmentDiscipline} Secondary ${secondary.name} slots preserve: ${secondary.composition.alignmentDiscipline}`
        : primary.composition.alignmentDiscipline,
    spatialRelationships: `Density ${dims.informationDensity}/5 paired with whitespace ratio ${dims.whitespaceRatio}/5 and structural rigidity ${dims.structuralRigidity}/5${d.contentVolume.tier !== 'UNKNOWN' ? ` tuned for ${d.contentVolume.tier} content volume` : ''}.`,
    density:
      isHybrid && secondary
        ? `Blended density (${dims.informationDensity}/5): ${primary.composition.densityGuidance} Secondary ${secondary.name} regions shift toward: ${secondary.composition.densityGuidance}`
        : primary.composition.densityGuidance,
    whitespace:
      isHybrid && secondary
        ? `Balanced negative space (${dims.whitespaceRatio}/5) combining ${primary.name} cadence (${primary.composition.whitespaceStrategy}) with ${secondary.name} framing (${secondary.composition.whitespaceStrategy})`
        : primary.composition.whitespaceStrategy,
    recommendedPageStructures: dedupeStrings([
      ...primary.composition.layoutPatterns,
      ...(d.interactionComplexity.navigationComplexity === 'MULTI_WORKSPACE'
        ? ['Persistent collapsible workspace rail paired with container-responsive main canvas.']
        : []),
      ...spec.requiredPages.confirmed
        .slice(0, 2)
        .map(
          (p) =>
            `Adapt primary composition specifically for confirmed route '${p.route}' (${p.name}).`,
        ),
    ]),
    whatToDo: dedupeStrings([
      primary.composition.gridSystem,
      primary.composition.alignmentDiscipline,
      `Use container queries (EVID-LAY-001) so modules adapt cleanly across layout slots rather than brittle global breakpoints alone.`,
      ...(isHybrid && secondary
        ? [
            `Apply ${secondary.name} spatial cues strictly within secondary zones (${blueprint.hybrid!.balanceRule}).`,
          ]
        : []),
    ]),
    whyItSuitsProject: `Balances '${d.contentVolume.tier}' content volume (~${d.contentVolume.estimatedPageCount} confirmed/brownfield page(s)) and '${d.interactionComplexity.navigationComplexity}' navigation without defaulting to repetitive uniform card grids.`,
    governingConstraints: dedupeStrings([
      ...commonConstraints,
      ...(d.contentVolume.tier === 'HIGH' || d.contentVolume.tier === 'MASSIVE'
        ? [
            'Keep navigation chunked into 3–5 clear groups to prevent working-memory overload (EVID-HCI-002).',
          ]
        : []),
    ]),
    factStatus: 'CONTEXTUAL_INFERENCE' as const,
    epistemicTier: 'EVIDENCE_SUPPORTED_HEURISTIC' as const,
    evidenceIds: dedupeStrings([
      PHASE05_EVIDENCE.CONTAINER_QUERIES,
      PHASE05_EVIDENCE.COGNITIVE_CHUNKING,
    ]),
  };

  // 3. Typography strategy (genuine semantic synthesis for HYBRID_DIRECTION)
  const typographyStrategy = {
    hierarchyApproach:
      isHybrid && secondary
        ? `Dual-register hierarchy: primary copy and navigation follow ${primary.name} (${primary.typography.strategy}); secondary metadata, indices, or callouts adopt ${secondary.name} (${secondary.typography.strategy}).`
        : primary.typography.strategy,
    fontCharacteristics: dedupeStrings([
      ...(preserveBrownfield && declaredFonts.length > 0
        ? [
            `Preserve declared brownfield font family/families: ${declaredFonts.join(', ')} (approval required to replace).`,
          ]
        : []),
      ...primary.typography.pairingPrinciples,
    ]),
    weightStrategy: `Scale contrast axis ${dims.typographicContrast}/5 — establish hierarchy via weight and proportional size jumps before adding decorative boxes.`,
    pairingPrinciples: dedupeStrings([
      ...(preserveBrownfield && declaredFonts.length > 0
        ? [
            `Anchor any secondary pairing against existing ${declaredFonts.join(' / ')} font declarations.`,
          ]
        : []),
      ...primary.typography.pairingPrinciples,
    ]),
    readabilityRules: dedupeStrings([
      primary.typography.measureGuidance,
      'Keep single-column reading prose within 45–75ch with leading scaled inversely to display size (EVID-TYP-001, EVID-TYP-002).',
      'Support browser zoom and relative typography units without clipping or truncation.',
    ]),
    contentSpecificBehavior: dedupeStrings([
      ...(isDataFocused
        ? [
            'Apply font-variant-numeric: tabular-nums and right-aligned quantities across financial/metric columns (EVID-DOM-001).',
          ]
        : ['Preserve crisp optical line spacing across headings, captions, and calls to action.']),
      ...(caps.hasForms
        ? [
            'Keep permanent visible input labels above fields with plain-language error guidance (EVID-SYS-004).',
          ]
        : []),
    ]),
    numeralTreatment: isDataFocused
      ? 'Mandatory tabular-nums with decimal alignment for comparative data, metrics, and ledgers.'
      : primary.typography.numeralTreatment,
    whatToDo: dedupeStrings([
      primary.typography.strategy,
      primary.typography.scaleApproach,
      ...(preserveBrownfield && declaredFonts.length > 0
        ? [
            `Retain existing font(s) (${declaredFonts.join(', ')}) unless explicit redesign approval is granted.`,
          ]
        : []),
      ...(isHybrid && secondary
        ? [
            `Borrow ${secondary.name} typographic treatment strictly for secondary identifiers/metadata while keeping ${primary.name} primary hierarchy dominant.`,
          ]
        : []),
    ]),
    whyItSuitsProject: `Matches ${primary.name} typographic discipline to '${d.industry.primaryIndustry}' reading/scanning demands${preserveBrownfield && declaredFonts.length > 0 ? ` while protecting existing ${declaredFonts.join(', ')} identity` : ''}.`,
    governingConstraints: dedupeStrings([
      ...commonConstraints,
      ...primary.typography.antiPatterns.slice(0, 2),
    ]),
    factStatus:
      preserveBrownfield && declaredFonts.length > 0
        ? ('VERIFIED_FACT' as const)
        : ('CONTEXTUAL_INFERENCE' as const),
    epistemicTier: 'EVIDENCE_SUPPORTED_HEURISTIC' as const,
    evidenceIds: dedupeStrings([
      PHASE05_EVIDENCE.READING_MEASURE,
      PHASE05_EVIDENCE.LINE_HEIGHT,
      ...(isDataFocused ? [PHASE05_EVIDENCE.DATA_TABLE_DENSITY] : []),
    ]),
  };

  // 4. Color strategy (ZERO fabricated hex codes!)
  const colorStrategy = {
    semanticRelationships: dedupeStrings([
      ...primary.color.semanticColorRules,
      'Separate neutral surface/text tokens from semantic status roles (success, warning, error, info) — never encode meaning with color alone (ANTI-A11Y-001).',
      'Adopt perceptually uniform OKLCH lightness separation conceptually with sRGB fallbacks for broad support (EVID-COL-001).',
    ]),
    brandAlignment: brandUnknown
      ? 'Brand hue is unspecified; define semantic role slots only and defer concrete palette selection until brand inputs exist (no invented hex codes).'
      : preserveBrownfield && tokens && tokens.hasDesignTokens
        ? `Bind directly to existing brownfield design tokens (${tokens.totalTokensDetected} detected across ${tokens.tokenFileCount} file(s); ${tokens.cssVariablesCount} CSS vars) before proposing extensions.`
        : `Align semantic accent intent with stated brand traits [${d.brandIdentity.personalityAttributes.join(', ')}] and palette modes [${primary.color.paletteModes.join(', ')}].`,
    contrastFloor: `${primary.color.contrastFloor} (WCAG 2.2 AA SC 1.4.3 >= 4.5:1 normal text, >= 3:1 large text; SC 1.4.11 >= 3:1 non-text UI boundaries).`,
    surfaceHierarchy: `${primary.surfacesAndGeometry.surfaceHierarchy} (color chroma level ${dims.colorChroma}/5).`,
    accentDiscipline:
      isHybrid && secondary
        ? `Unified accent discipline combining ${primary.name} (${primary.color.accentDiscipline}) with restrained ${secondary.name} cueing (${secondary.color.accentDiscipline}) — never stacking competing brand hues.`
        : primary.color.accentDiscipline,
    themeBehavior:
      preferredTheme === 'UNRESOLVED'
        ? `Theme mode is UNRESOLVED${avoidsDark ? ' (DARK explicitly excluded)' : avoidsLight ? ' (LIGHT explicitly excluded)' : ''}; compatible modes${isHybrid && secondary ? ` across ${primary.name} + ${secondary.name}` : ` for ${primary.name}`}: [${allowedThemeModes.join(', ')}].${harshEnvironment ? ' Support glare-safe / low-light control-room contrast parity.' : ''} Do not hardcode an unrequested mode.`
        : `Honor requested theme mode '${preferredTheme}' across semantic surfaces while preserving contrast parity.`,
    allowedThemeModes,
    whatToDo: dedupeStrings([
      primary.color.strategy,
      'Define primitive and semantic role intent before introducing component-level overrides (DTCG draft community report 3-tier guidance, EVID-TOK-001).',
      ...(d.productMaturity.stage === 'PROTOTYPE' || d.productMaturity.stage === 'MVP'
        ? [
            'Keep token layers lean (primitive + semantic) to avoid premature component-token over-abstraction.',
          ]
        : []),
    ]),
    whyItSuitsProject: `Preserves WCAG 2.2 AA perceptual contrast and ${primary.name} accent restraint (chroma ${dims.colorChroma}/5) without manufacturing arbitrary brand hex codes or cliché sector palettes.`,
    governingConstraints: dedupeStrings([
      ...commonConstraints,
      ...(preferredTheme !== 'UNRESOLVED' ? [`Honor requested themeMode: ${preferredTheme}.`] : []),
    ]),
    factStatus:
      preserveBrownfield && tokens?.hasDesignTokens
        ? ('VERIFIED_FACT' as const)
        : ('CONTEXTUAL_INFERENCE' as const),
    epistemicTier: 'EVIDENCE_SUPPORTED_HEURISTIC' as const,
    evidenceIds: dedupeStrings([
      PHASE05_EVIDENCE.CONTRAST_TEXT_AA,
      PHASE05_EVIDENCE.CONTRAST_NON_TEXT_AA,
      PHASE05_EVIDENCE.OKLCH_PERCEPTUAL,
      PHASE05_EVIDENCE.DTCG_THREE_TIER,
    ]),
  };

  // 5. Component strategy
  const componentStrategy = {
    selectionPrinciples: dedupeStrings([
      ...(preserveBrownfield && existingDs.length > 0
        ? [
            `Reuse detected brownfield design system(s) (${existingDs.join(', ')}) before introducing new primitives.`,
          ]
        : []),
      ...(preserveBrownfield && existingIcons.length > 0
        ? [
            `Continue using existing icon library/libraries (${existingIcons.join(', ')}) to maintain consistent stroke weight.`,
          ]
        : []),
      `Prefer native semantic HTML controls (<button>, <a>, <input>, <dialog>) over clickable div/span elements (SC 2.1.1 / 4.1.2, EVID-A11Y-005).`,
      `Match ornamentation (${dims.ornamentation}/5) and corner geometry (${dims.cornerGeometry}/5) across interactive primitives.`,
    ]),
    geometryAndElevation:
      isHybrid && secondary
        ? `Blended surfaces (elevation ${dims.surfaceElevation}/5, corner ${dims.cornerGeometry}/5): primary controls use ${primary.surfacesAndGeometry.elevationStyle} (${primary.surfacesAndGeometry.cornerRadiusStrategy}); scoped ${secondary.name} surfaces adapt ${secondary.surfacesAndGeometry.borderTreatment}`
        : `${primary.surfacesAndGeometry.componentGeometry} Elevation: ${primary.surfacesAndGeometry.elevationStyle} (${dims.surfaceElevation}/5). Borders: ${primary.surfacesAndGeometry.borderTreatment} Radii: ${primary.surfacesAndGeometry.cornerRadiusStrategy}`,
    variantPrinciples: dedupeStrings([
      'Distinguish primary, secondary, subtle/ghost, and destructive actions unambiguously without relying on hue alone.',
      ...(isHighStakes
        ? [
            'Require explicit visual separation and two-step confirmation for irreversible or high-risk actions (EVID-DOM-002).',
          ]
        : [
            'Keep secondary variants calm so primary workflow actions remain immediately scannable.',
          ]),
    ]),
    requiredStates: dedupeStrings(d.interactionComplexity.requiredInteractionStates),
    reuseStrategy: dedupeStrings([
      ...(preserveBrownfield
        ? [
            `Extend the ${d.existingVisualIdentity.componentCount} detected brownfield component(s) incrementally with regression checks.`,
          ]
        : [
            'Build composable primitive controls sharing consistent border, focus, and state contracts.',
          ]),
      ...(caps.hasSearchOrFilter
        ? [
            'Provide reusable zero-results empty state with explicit clear-filters recovery (EVID-SYS-005).',
          ]
        : []),
    ]),
    interactionPatterns: dedupeStrings([
      primary.interactionAndMotion.interactionStyle,
      ...primary.interactionAndMotion.feedbackPatterns.slice(0, 2),
      ...(caps.hasForms
        ? [
            'Inline validation paired with top-of-form error summary linked via aria-describedby (EVID-SYS-004).',
          ]
        : []),
      ...(caps.hasPayments
        ? [
            'Block optimistic UI commits on payment/authorization actions; show explicit server-confirmed pending/success/failure states (EVID-DOM-002).',
          ]
        : []),
    ]),
    whatToDo: dedupeStrings([
      `Implement all ${d.interactionComplexity.requiredInteractionStates.length} required state(s) derived from active Phase 08.2 workflows.`,
      'Enforce visible :focus-visible rings and ARIA APG modal focus trapping where dialogs apply (EVID-DOM-003).',
      ...(isHybrid && secondary
        ? [
            `Apply ${secondary.name} component accents strictly inside secondary/supporting slots without breaking ${primary.name} state grammar.`,
          ]
        : []),
    ]),
    whyItSuitsProject: `Fits '${d.interactionComplexity.tier}' interaction complexity (${d.interactionComplexity.activeRequirementCount} active requirement(s)) while avoiding prohibited features and maintaining consistent ${primary.name} geometry.`,
    governingConstraints: dedupeStrings([
      ...commonConstraints,
      ...(caps.hasPayments
        ? ['Prohibit optimistic commits on irreversible financial actions (EVID-DOM-002).']
        : []),
    ]),
    factStatus: 'CONTEXTUAL_INFERENCE' as const,
    epistemicTier: 'EVIDENCE_SUPPORTED_HEURISTIC' as const,
    evidenceIds: dedupeStrings([
      PHASE05_EVIDENCE.KEYBOARD_AND_NAME_ROLE_VALUE,
      PHASE05_EVIDENCE.MODAL_FOCUS_TRAP,
      ...(caps.hasForms ? [PHASE05_EVIDENCE.ERROR_MESSAGES] : []),
      ...(caps.hasSearchOrFilter ? [PHASE05_EVIDENCE.EMPTY_STATES] : []),
      ...(caps.hasPayments ? [PHASE05_EVIDENCE.OPTIMISTIC_UI_GUARD] : []),
    ]),
  };

  // 6. Motion strategy
  const motionStrategy = motionProhibited
    ? {
        transitionPhilosophy:
          'Static interface explicitly requested: eliminate decorative animations and animated transitions; use instant state switches (0ms) with clear non-motion cues.',
        feedbackPatterns: [
          'Instant border, contrast, icon, and text state confirmation (0ms transition duration).',
          'Static focus outlines and immediate status banner updates with zero sliding or fading choreography.',
        ],
        motionRestraint:
          '0ms / NO ANIMATIONS enforced by explicit user exclusion — overrides default direction motion curves and expressiveness.',
        performanceConstraints: [
          'Zero CSS transition/animation loops or keyframe choreography emitted for standard interactions.',
        ],
        reducedMotionAlternative:
          'Matches static 0ms behavior unconditionally (no separate reduced-motion animation branch required; aligns with SC 2.3.3 AAA).',
        whatToDo: [
          'Render all state changes instantaneously (0ms) using contrast, borders, icons, and text rather than movement.',
          'Prohibit parallax, scroll-linked animations, auto-playing transitions, and animated spinners where static progress cues suffice.',
        ],
        whyItSuitsProject:
          'Directly honors the explicit user prohibition against animations/motion while maintaining clear, immediate state feedback.',
        governingConstraints: dedupeStrings([
          ...commonConstraints,
          'Explicit user motion prohibition (static / 0ms transitions only).',
          'WCAG 2.2 AA SC 2.3.1 (no flashing > 3Hz) & SC 2.2.2 (pause/stop/hide auto-updating content) where applicable.',
        ]),
        factStatus: 'VERIFIED_FACT' as const,
        epistemicTier: 'EVIDENCE_SUPPORTED_HEURISTIC' as const,
        evidenceIds: [PHASE05_EVIDENCE.MOTION_CURVES],
      }
    : {
        transitionPhilosophy:
          isHybrid && secondary
            ? `Blended motion (expressiveness ${dims.motionExpressiveness}/5): primary navigation follows ${primary.name} (${primary.interactionAndMotion.motionPhilosophy}); secondary feedback incorporates ${secondary.name} pacing (${secondary.interactionAndMotion.motionPhilosophy}).`
            : isHighStakes
              ? `Calm, functional ${primary.name} transitions prioritizing rapid state comprehension over decorative choreography.`
              : primary.interactionAndMotion.motionPhilosophy,
        feedbackPatterns: dedupeStrings([
          ...primary.interactionAndMotion.feedbackPatterns.slice(0, 2),
          'Keep asymmetric enter (decelerate 150–300ms) / exit (accelerate 100–200ms) motion heuristic (EVID-SYS-006).',
        ]),
        motionRestraint: `Motion expressiveness level ${dims.motionExpressiveness}/5. ${primary.interactionAndMotion.timingGuidance} Avoid scroll-jacking, looping background motion, or distracting parallax.`,
        performanceConstraints: [
          'Animate compositor-friendly properties (transform, opacity) only; avoid animating layout width/height/top/left.',
          'Defer or disable non-essential transitions on low-power devices and large repeating lists.',
        ],
        reducedMotionAlternative:
          isHybrid && secondary
            ? `${primary.interactionAndMotion.reducedMotionBehavior} Secondary ${secondary.name} states also honor static fallbacks (${secondary.interactionAndMotion.reducedMotionBehavior}) (SC 2.3.3 AAA heuristic).`
            : `${primary.interactionAndMotion.reducedMotionBehavior} (Note: prefers-reduced-motion aligns with WCAG 2.2 SC 2.3.3 Level AAA heuristic enhancement, distinct from AA baseline.)`,
        whatToDo: [
          'Use motion strictly to clarify spatial continuity, state change, or action confirmation.',
          'Provide instant or opacity-only fallback whenever prefers-reduced-motion: reduce is active.',
        ],
        whyItSuitsProject: `Balances ${primary.name} character (expressiveness ${dims.motionExpressiveness}/5) with '${d.industry.primaryIndustry}' trust requirements and runtime performance discipline.`,
        governingConstraints: dedupeStrings([
          ...commonConstraints,
          'WCAG 2.2 AA SC 2.3.1 (no flashing > 3Hz) & SC 2.2.2 (pause/stop/hide auto-updating content) where applicable.',
        ]),
        factStatus: 'RECOMMENDATION' as const,
        epistemicTier: 'EVIDENCE_SUPPORTED_HEURISTIC' as const,
        evidenceIds: [PHASE05_EVIDENCE.MOTION_CURVES],
      };

  // 7. Content hierarchy (guarantee >= 2 honest entries to satisfy Contract 34 schema invariants)
  const rawInfoPrioritization = dedupeStrings([
    ...(primaryOutcome
      ? [`1. Primary outcome cue: ${primaryOutcome}`]
      : ['1. Clarify core value/task orientation immediately above the fold.']),
    ...d.contentVolume.hierarchyNeeds.slice(0, 2),
    ...d.industry.trustRequirements.slice(0, 1).map((t) => `Trust invariant: ${t}`),
  ]);
  const informationPrioritization =
    rawInfoPrioritization.length >= 2
      ? rawInfoPrioritization
      : [
          ...rawInfoPrioritization,
          '2. Group supporting evidence and secondary actions progressively below the primary task or value cue (avoid unconfirmed filler sections).',
        ];
  const contentHierarchy = {
    informationPrioritization,
    readingOrder:
      primary.dimensions.contentScannabilityFocus === 'DATA_SCANNING'
        ? 'Summary KPI/anomaly strip -> scoped filter bar -> aligned tabular/detail inspection (preattentive cue priority, EVID-HCI-004).'
        : primary.dimensions.contentScannabilityFocus === 'READING_IMMERSION'
          ? 'Title/metadata -> bounded primary prose column -> supporting figures/captions -> contextual cross-links.'
          : 'Clear orientation headline -> primary task/action path -> progressive supporting proof and details (EVID-HCI-001).',
    progressiveDisclosure: dedupeStrings([
      'Keep primary actions visible; fold rare secondary configuration behind accessible disclosures or drawers.',
      ...(d.interactionComplexity.tier === 'HIGH' || d.interactionComplexity.tier === 'CRITICAL'
        ? ['Group complex forms and workspace panels into 3–5 digestible chunks (EVID-HCI-002).']
        : []),
    ]),
    primaryActionEmphasis: primaryOutcome
      ? `Establish one unmistakable primary action per viewport aligned with "${primaryOutcome}", avoiding manipulative urgency cues.`
      : 'Maintain a single clear primary action per workflow section without inventing unconfirmed commercial CTAs.',
    taskOrientedEmphasis: dedupeStrings([
      ...d.conversionGoal.taskCompletionFlows.slice(0, 2),
      ...d.audience.interactionPreferences.slice(0, 1),
      ...(d.conversionGoal.taskCompletionFlows.length === 0
        ? ['Structure sections around verifiable user tasks once journeys are confirmed.']
        : []),
    ]),
    whatToDo: [
      'Order headings semantically (single H1 per view, non-skipping H2/H3 outline).',
      'Present real domain data, units, and honest disclosures rather than fabricated testimonials or placeholder stats.',
    ],
    whyItSuitsProject: `Adapts ${primary.dimensions.contentScannabilityFocus} scanning rhythm directly to '${d.contentVolume.tier}' content volume and '${d.audience.technicalFamiliarity}' familiarity.`,
    governingConstraints: commonConstraints,
    factStatus: 'CONTEXTUAL_INFERENCE' as const,
    epistemicTier: 'EVIDENCE_SUPPORTED_HEURISTIC' as const,
    evidenceIds: dedupeStrings([
      PHASE05_EVIDENCE.F_PATTERN_SCANNING,
      PHASE05_EVIDENCE.COGNITIVE_CHUNKING,
      PHASE05_EVIDENCE.PREATTENTIVE_FEATURES,
    ]),
  };

  // 8. Responsive behavior
  const responsiveBehavior = {
    reflowStrategy: dedupeStrings([
      ...primary.composition.responsiveAdaptation,
      'Use CSS container queries for modular components moved across sidebar, main, and drawer slots (EVID-LAY-001).',
    ]),
    navigationAdaptation:
      d.interactionComplexity.navigationComplexity === 'MULTI_WORKSPACE' ||
      d.interactionComplexity.navigationComplexity === 'HIERARCHICAL'
        ? 'Collapse persistent desktop sidebar/rail into an accessible labeled navigation drawer with Escape dismiss and focus return on narrow viewports.'
        : 'Keep flat top navigation concise; wrap into a clean accessible menu toggle on narrow viewports without hiding active primary actions.',
    layoutTransformations: dedupeStrings([
      'Multi-column grids collapse gracefully to single-column vertical cadence with zero horizontal overflow at 320px CSS width.',
      ...(isDataFocused
        ? [
            'Convert wide data tables cleanly via pinned key columns, scoped horizontal scroll wrappers, or mobile summary cards with explicit labels.',
          ]
        : ['Stack asymmetric media/text splits with logical DOM reading order preserved.']),
    ]),
    densityAdjustments: [
      'Relax vertical spacing slightly on coarse-pointer mobile viewports while preserving desktop scannability.',
      ...(d.contentVolume.densityExpectation === 'DENSE'
        ? [
            'Keep critical numeric labels and units visible on narrow viewports rather than truncating to unreadable ellipses.',
          ]
        : []),
    ],
    touchAndKeyboardUsability: [
      'Normative minimum pointer target: >= 24×24 CSS px or equivalent spacing offset (WCAG 2.2 AA SC 2.5.8, EVID-A11Y-003).',
      'Recommended coarse-touch ergonomics: >= 44×44 CSS px for primary mobile actions (SC 2.5.5 AAA / Apple HIG, EVID-SYS-003).',
      'Maintain full keyboard reachability and visible :focus-visible outline across every viewport (SC 2.1.1, SC 2.4.7).',
      ...(harshEnvironment
        ? [
            'Rugged/gloved field context noted: exceed 44px targets with generous inter-control spacing and crisp glare-safe borders to prevent accidental activations.',
          ]
        : []),
    ],
    whatToDo: dedupeStrings([
      ...primary.composition.responsiveAdaptation.slice(0, 2),
      'Test layout reflow, touch targets, and focus traversal at 320px, 768px, 1280px, and wide viewports.',
    ]),
    whyItSuitsProject: `Ensures '${d.contentVolume.tier}' content and '${d.interactionComplexity.navigationComplexity}' navigation remain usable across desktop, tablet, mobile, and keyboard contexts.`,
    governingConstraints: dedupeStrings([
      ...commonConstraints,
      ...(d.audience.deviceContext.length > 0
        ? [`Stated device context: ${d.audience.deviceContext.join(', ')}.`]
        : []),
    ]),
    factStatus: 'CONTEXTUAL_INFERENCE' as const,
    epistemicTier: 'EVIDENCE_SUPPORTED_HEURISTIC' as const,
    evidenceIds: dedupeStrings([
      PHASE05_EVIDENCE.CONTAINER_QUERIES,
      PHASE05_EVIDENCE.TARGET_SIZE_AA,
      PHASE05_EVIDENCE.TOUCH_TARGET_44PX,
      PHASE05_EVIDENCE.FITTS_LAW,
    ]),
  };

  // 9. Risks and trade-offs
  const implementationComplexity: GeneratedVisualDirectionCandidate['strategies']['risksAndTradeOffs']['implementationComplexity'] =
    preserveBrownfield && (d.existingVisualIdentity.componentCount >= 15 || isHybrid)
      ? 'HIGH'
      : isHybrid ||
          d.interactionComplexity.tier === 'HIGH' ||
          d.interactionComplexity.tier === 'CRITICAL'
        ? 'MODERATE'
        : d.interactionComplexity.tier === 'UNKNOWN'
          ? 'UNKNOWN'
          : 'LOW';

  const brandConflicts = dedupeStrings([
    ...context.crossDimensionAnalysis.tradeOffs
      .filter((t) => t.dimensions.includes('brandIdentity'))
      .map((t) => t.tension),
    ...(sereneVsStarkTension
      ? [
          'Stated emotional cues ("serene/dignified/compassionate") contrast with stark/brutalist aesthetic wording; resolve explicitly so harsh geometry does not undermine empathy and dignity.',
        ]
      : []),
    ...(isHybrid && blueprint.hybrid ? blueprint.hybrid.conflictNotes : []),
  ]);

  const uncertainties = dedupeStrings([
    ...(brandUnknown
      ? ['Brand personality, color identity, and typographic mood remain unconfirmed.']
      : []),
    ...(d.audience.status === 'UNRESOLVED'
      ? ['Target audience expertise and primary device mix are unconfirmed.']
      : []),
    ...(d.productMaturity.isUncertain
      ? [`Product maturity (${d.productMaturity.stage}) carries uncertainty.`]
      : []),
    ...(d.existingVisualIdentity.coverageWarning ? [d.existingVisualIdentity.coverageWarning] : []),
  ]);

  const risksAndTradeOffs = {
    usabilityRisks: dedupeStrings([
      ...primary.philosophy.antiStereotypes.slice(0, 1),
      ...primary.adaptability.commonMisuses.slice(0, 2),
    ]),
    implementationComplexity,
    implementationNotes: preserveBrownfield
      ? `Evolves existing ${d.existingVisualIdentity.stylingEngine ?? 'unknown'} codebase (${d.existingVisualIdentity.componentCount} component(s)); requires explicit approval before touching core tokens, fonts, or theme modes.`
      : isHybrid && secondary
        ? `Hybrid coordinates ${primary.name} base with 30% ${secondary.name} influence; enforce balance rule strictly to prevent visual drift.`
        : `Single-direction ${primary.name} keeps implementation coherent across ${d.interactionComplexity.tier} workflows.`,
    accessibilityConsiderations: dedupeStrings([
      ...primary.accessibilityAndUsability.aestheticConflictGuardrails,
      'Static analysis and candidate specs never certify runtime WCAG conformance; run browser/axe and keyboard audits after implementation.',
    ]),
    brandConflicts,
    uncertainties,
    mitigations: dedupeStrings([
      ...(preserveBrownfield && primary.brownfieldCompatibility.requiresExplicitApproval[0]
        ? [
            `Obtain explicit user approval before: ${primary.brownfieldCompatibility.requiresExplicitApproval[0]}`,
          ]
        : ['Confirm concrete color, typography, and motion parameters before token compilation.']),
      'Lock semantic contrast (>= 4.5:1 text / >= 3:1 UI) before tuning accent expression.',
      'Re-run direction generation after clarifying unresolved brand, audience, or content inputs.',
      ...(isHybrid && secondary
        ? [
            `Audit every secondary ${secondary.name} detail against the ${primary.name} primary structure before scaling.`,
          ]
        : []),
    ]),
    whatToDo: [
      'Review listed usability risks and brand conflicts explicitly before advancing to winner selection or token generation.',
      'Confirm all unresolved brand, audience, and brownfield approval items.',
    ],
    whyItSuitsProject: `Makes trade-offs explicit for '${d.industry.primaryIndustry}' / '${d.productMaturity.stage}' rather than disguising uncertainty behind an arbitrary aesthetic score.`,
    governingConstraints: commonConstraints,
    factStatus: 'CONTEXTUAL_INFERENCE' as const,
    epistemicTier: 'EVIDENCE_SUPPORTED_HEURISTIC' as const,
    evidenceIds: dedupeStrings([
      PHASE05_EVIDENCE.AESTHETIC_USABILITY,
      ...profileEvidenceIds.slice(0, 1),
    ]),
  };

  // Deduplicate verified Phase 05 IDs strictly sourced from canonical Phase 08.1 profiles + verified constants
  const allEvidenceIds = dedupeStrings([
    ...profileEvidenceIds,
    ...secondaryEvidenceIds,
    ...designPhilosophy.evidenceIds,
    ...layoutStrategy.evidenceIds,
    ...typographyStrategy.evidenceIds,
    ...colorStrategy.evidenceIds,
    ...componentStrategy.evidenceIds,
    ...motionStrategy.evidenceIds,
    ...contentHierarchy.evidenceIds,
    ...responsiveBehavior.evidenceIds,
    ...risksAndTradeOffs.evidenceIds,
  ]).sort();

  const antiPatternIds = dedupeStrings([
    ...primary.antiGenericGuidance.antiPatternIds,
    ...(secondary ? secondary.antiGenericGuidance.antiPatternIds : []),
  ]).sort();

  const positivePatternIds = dedupeStrings([
    ...primary.positivePatternIds,
    ...(secondary ? secondary.positivePatternIds : []),
  ]).sort();

  const antiGenericGuardrails = dedupeStrings([
    ...primary.antiGenericGuidance.designDirectives,
    ...primary.antiGenericGuidance.contextualAllowances.slice(0, 1),
    ...(secondary ? secondary.antiGenericGuidance.designDirectives.slice(0, 1) : []),
  ]);

  const userRequirementRefs = dedupeStrings([
    ...spec.requiredPages.confirmed.map((p) => p.id),
    ...spec.functionalRequirements.items
      .filter((r) => r.priority === 'MANDATORY' && r.provenanceTag === 'CONFIRMED')
      .map((r) => r.id),
    ...spec.technicalConstraints.technologies
      .filter((t) => t.status === 'USER_REQUIRED' || t.status === 'USER_PROHIBITED')
      .map((t) => t.id),
  ]);

  return {
    candidateId,
    title: buildTitle(blueprint, context),
    summary:
      isHybrid && secondary
        ? `${primary.name} base blended with bounded ${secondary.name} influence (0.3 weight) for ${context.productName} (${brownfieldMode}).`
        : `${primary.name} single-direction architecture tailored to ${context.productName} (${brownfieldMode}).`,
    approach: blueprint.approach,
    primaryDirectionId: primary.id,
    secondaryDirectionId: secondary?.id,
    secondaryWeight: blueprint.hybrid?.secondaryWeight,
    hybridBalanceRule: blueprint.hybrid?.balanceRule,
    brownfieldPreservationMode: brownfieldMode,
    confidence: candidateConfidence,
    dimensions: dims,
    strategies: {
      designPhilosophy,
      layoutStrategy,
      typographyStrategy,
      colorStrategy,
      componentStrategy,
      motionStrategy,
      contentHierarchy,
      responsiveBehavior,
      risksAndTradeOffs,
    },
    antiGenericGuardrails,
    traceability: {
      userRequirementRefs,
      designContextDimensions: [
        'industry',
        'brandIdentity',
        'audience',
        'productMaturity',
        'contentVolume',
        'conversionGoal',
        'interactionComplexity',
        'accessibilityRequirements',
        'existingVisualIdentity',
      ],
      phase05EvidenceIds: allEvidenceIds,
      phase05AntiPatternIds: antiPatternIds,
      phase05PositivePatternIds: positivePatternIds,
      phase08DirectionIds: secondary ? [primary.id, secondary.id] : [primary.id],
      preservedExclusions: [...context.preservedConstraints.explicitExclusions],
      unresolvedDependencies: [...context.preservedConstraints.unresolvedItems],
    },
  };
}
