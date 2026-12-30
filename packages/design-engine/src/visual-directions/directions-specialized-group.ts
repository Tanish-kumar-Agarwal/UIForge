import type { VisualDirectionProfile } from '@uiforge/contracts';

const BASE_NORMATIVE_FLOORS = [
  'WCAG 2.2 AA text contrast >= 4.5:1 normal text and >= 3:1 large text (SC 1.4.3).',
  'WCAG 2.2 AA non-text UI component and focus indicator contrast >= 3:1 (SC 1.4.11).',
  'Interactive pointer target size >= 24x24 CSS px (WCAG 2.2 AA SC 2.5.8); 44x44 CSS px recommended for primary coarse-touch actions (SC 2.5.5 AAA / HIG ergonomics).',
  'Keyboard operability (SC 2.1.1) and visible :focus-visible outline (SC 2.4.7) on every interactive control.',
];

/**
 * Canonical Phase 08.1 Visual Direction Group 3:
 * Data-dense, Experimental, Consumer-friendly, Industrial.
 */
export const SPECIALIZED_GROUP_DIRECTIONS: VisualDirectionProfile[] = [
  {
    $schema: 'https://schemas.uiforge.dev/v1/visual-direction-profile.json',
    id: 'VDIR-DATA-DENSE',
    slug: 'data-dense',
    name: 'Data-dense',
    version: '1.0.0',
    status: 'CANONICAL',
    coreArchetype:
      'High-bandwidth analytical language engineered for rapid anomaly detection, multi-column comparison, decimal alignment, and sustained operational focus.',
    philosophy: {
      designPhilosophy:
        'Maximizes information per square inch without inducing visual chaos by leveraging tabular numerals, CSS Subgrid baselines, quiet chrome, and preattentive anomaly cues.',
      definingCharacteristics: [
        'Compact 32–40px row heights with pinned columns and sticky headers',
        'Strict tabular-nums alignment and right-aligned numeric columns',
        'Quiet muted surfaces so real status anomalies pop preattentively (<200ms)',
        'Configurable density/filter controls preventing duplicate clutter',
      ],
      emotionalImpact: ['Commanding', 'Analytical', 'Calm under pressure', 'Efficient'],
      antiStereotypes: [
        'Data-dense does NOT mean cramming 40 mismatched neon charts onto one rainbow dashboard or sacrificing text contrast at 10px.',
        'Professional analytical workspaces are often calm light or muted slate neutral — not glowing sci-fi dark grids.',
      ],
    },
    applicability: {
      suitableProductCategories: [
        'dashboards',
        'fintech',
        'enterprise-saas',
        'administration',
        'healthcare',
        'developer-tools',
      ],
      cautionedProductCategories: ['marketplace', 'education'],
      unsuitableProductCategories: ['editorial', 'portfolio', 'business-website'],
      targetAudiences: [
        'Financial analysts, traders, and accountants',
        'Clinical triage teams, SREs, and operations managers',
      ],
      businessGoals: [
        'Speed anomaly detection and comparative decision-making',
        'Reduce page-switching overhead during repetitive multi-record workflows',
      ],
      engagementModes: ['NEW_PROJECT', 'EXISTING_IMPROVEMENT', 'REDESIGN', 'FEATURE_ADDITION'],
      contextualLimitations: [
        'Inappropriate for first-time consumer storytelling, marketing landing pages, or mobile-only leisure browsing.',
        'Dense tables require thoughtful mobile summarization so key identifiers remain readable at 320px.',
      ],
    },
    composition: {
      hierarchyStrategy:
        'Top-level KPI summary strip anchored via CSS Subgrid, followed by filterable primary data table and progressive drill-down drawer.',
      gridSystem: 'Tight 4px/8px micro-grid supporting CSS Subgrid alignment and resizable panes.',
      alignmentDiscipline:
        'Text left-aligned, numbers/currency/percentages strictly right-aligned, headers aligned directly over data.',
      whitespaceStrategy:
        'Tight internal cell economy balanced with clear structural margins separating unrelated modules.',
      densityGuidance:
        'High analytical density (32–40px desktop table rows) with optional comfortable toggle.',
      layoutPatterns: [
        'Subgrid KPI metric strip paired with temporal sparklines and clear baseline labels',
        'Sticky-header filterable ledger with pinned identifier column and row drill-down drawer',
        'Progressive disclosure inspector revealing full record metadata on selection',
      ],
      responsiveAdaptation: [
        'Wrap wide ledgers inside labeled overflow-x-auto containers with pinned key identifier column.',
        'Provide priority-column collapse or compact record card summaries on mobile viewports without truncating vital values.',
      ],
    },
    typography: {
      strategy:
        'Ultra-legible neutral sans paired with strict tabular lining numerals for zero horizontal jitter.',
      pairingPrinciples: [
        'Single crisp grotesque/humanist family with clear small-size legibility (12–13px floor on dense tables, 14px+ preferred for primary prose).',
        'Monospace reserved strictly for IDs, tickers, hashes, and timestamps.',
      ],
      scaleApproach:
        'Very tight disciplined hierarchy (1.1–1.15) conserving vertical viewport budget.',
      measureGuidance: 'Tight labeled cells with expand-on-select drawers for long notes.',
      numeralTreatment:
        'Mandatory font-variant-numeric: tabular-nums; right-align comparable quantities and currencies.',
      antiPatterns: [
        'Proportional numerals causing misaligned decimal points in ledgers',
        'Shrinking financial amounts or dosage units below readable sizes',
      ],
    },
    color: {
      strategy:
        'Ultra-quiet neutral surface grid reserving saturated chroma strictly for anomalies, alerts, and categorical chart series.',
      themeCompatibility: ['LIGHT', 'DARK', 'DUAL', 'SYSTEM'],
      contrastFloor:
        'WCAG 2.2 AA 4.5:1 on table cells, headers, sparkline labels, and status pills (3:1 on graphical lines/bars).',
      accentDiscipline:
        'Zero decorative background gradients; categorical chart series capped cleanly with colorblind-safe differentiation.',
      semanticColorRules: [
        'Anomalies, negative deltas, and clinical alerts pair hue with directional arrows (+/-), shapes, or explicit text.',
        'Preserve consistent neutral surface contrast across Zebra/hover row states.',
      ],
      paletteModes: [
        'Calm daylight crisp white/cool-grey neutral analytical plane',
        'Low-glare dark slate monitoring console (avoid pure #000000)',
      ],
    },
    imageryAndTexture: {
      imageryStrategy:
        'Information graphics (sparklines, histograms, categorical plots) strictly grounded in real units/axes — zero decorative filler.',
      iconographyStyle: 'Crisp compact 14–16px monoline icons for sort/filter/alert affordances.',
      visualTexture: 'Clean flat ledger rules without heavy drop shadows.',
      mediaConstraints: [
        'Never fabricate uniform placeholder dashboard numbers to mimic real analytics.',
      ],
    },
    surfacesAndGeometry: {
      componentGeometry:
        'Compact orthogonal cells separated by hairline rules maximizing readable area.',
      borderTreatment:
        'Subtle 1px horizontal row dividers (avoid heavy full vertical grid cages unless spreadsheet mode).',
      elevationStyle: 'HAIRLINE_RULED',
      surfaceHierarchy:
        'Flat analytical plane with sticky header band and clean slide-over inspector drawer.',
      cornerRadiusStrategy: 'Sharp/tight 0–4px corners preventing wasted gutter space.',
    },
    interactionAndMotion: {
      interactionStyle:
        'High-speed precision filtering, sorting, multi-select, and keyboard row navigation.',
      feedbackPatterns: [
        'Instant sort direction indicator and clear active filter chips with Clear All',
        'Optimistic low-risk UI toggles; two-step confirmation for irreversible/financial actions',
      ],
      motionPhilosophy: 'Zero theatrical motion — instantaneous data comprehension.',
      timingGuidance: '0–100ms row hover/selection; <= 180ms drawer/filter popover reveal.',
      reducedMotionBehavior:
        'Disable animated chart re-draws and slide drawers under prefers-reduced-motion: reduce.',
      keyboardAndFocusStandards: [
        'Keyboard-operable sort headers, row selection, pagination, and Escape dismissal on detail drawers.',
        'Clear high-contrast :focus-visible outline inside compact cells.',
      ],
    },
    accessibilityAndUsability: {
      normativeFloors: BASE_NORMATIVE_FLOORS,
      aestheticConflictGuardrails: [
        'Ensure compact 32px desktop rows meet SC 2.5.8 24x24px target size/spacing minimum on row actions.',
        'Never encode chart series or profit/loss solely by red vs green.',
      ],
      usabilityConstraints: [
        'Always expose explicit units, time zones, and empty/zero-result filter guidance.',
        'Avoid ellipsis truncation on vital currency, medical dosage, or account identifiers.',
      ],
      cognitiveLoadNotes:
        'Use preattentive cues sparingly so genuine alerts pop immediately against calm neutral baselines.',
    },
    adaptability: {
      variations: [
        'Financial ledger density (strict decimal alignment, audit trails, two-step confirmation)',
        'Operational monitoring density (sparklines, alert banners, live status badges)',
        'Clinical triage density (high-legibility hyper-clear dosage/vitals alerts)',
      ],
      compatibleHybrids: [
        {
          directionId: 'VDIR-SWISS',
          blendRationale: 'Reinforces grid precision and baseline discipline across KPI decks.',
          balanceRule: 'Data-dense governs row compactness; Swiss strengthens alignment hierarchy.',
        },
        {
          directionId: 'VDIR-CORPORATE',
          blendRationale:
            'Wraps dense analytical tools in predictable enterprise navigation and forms.',
          balanceRule: 'Corporate handles outer shell and forms; Data-dense handles data views.',
        },
      ],
      contextualExceptions: [
        'Micro-spacing of 2px is legitimate inside inline badge padding and ledger row borders.',
      ],
      commonMisuses: [
        'Populating dashboards with fabricated symmetric fake numbers.',
        'Using proportional fonts in financial columns.',
        'Rendering blank white boxes when filters match zero records.',
      ],
    },
    antiGenericGuidance: {
      antiPatternIds: ['ANTI-TYP-003', 'ANTI-A11Y-001', 'ANTI-INT-003', 'ANTI-RSP-003'],
      designDirectives: [
        'Align numeric columns using tabular-nums and provide actionable zero-result filter recovery.',
        'Pair every status delta and chart series with non-color labels/shapes anchored to real scales and units.',
      ],
      contextualAllowances: [
        'Dense repeating rows and crisp metric strips ARE core functional structures here — distinct from gratuitous unrelated card grids.',
      ],
    },
    evaluationCriteria: [
      {
        id: 'VEVAL-DDN-01',
        metric: 'TabularNumericAlignment',
        target: '100% of comparable ledger/metric columns use tabular-nums and right alignment',
        epistemicTier: 'CONTEXTUAL_CONVENTION',
        verificationMethod: 'AUTOMATED_STATIC',
      },
      {
        id: 'VEVAL-DDN-02',
        metric: 'MinimumActionTargetSize',
        target: 'All row actions satisfy >= 24x24 CSS px target or spacing (WCAG 2.2 AA SC 2.5.8)',
        epistemicTier: 'NORMATIVE_STANDARD',
        verificationMethod: 'AUTOMATED_BROWSER',
      },
      {
        id: 'VEVAL-DDN-03',
        metric: 'AlertNonColorEncoding',
        target: 'Status deltas/anomalies include directional symbol or text label alongside color',
        epistemicTier: 'NORMATIVE_STANDARD',
        verificationMethod: 'AUTOMATED_STATIC',
      },
    ],
    positivePatternIds: ['PATT-DSB-001', 'PATT-FIN-001', 'PATT-HLT-001'],
    evidence: [
      { evidenceId: 'EVID-DOM-001', relevance: 'Tabular nums, right-alignment, 32–40px rows.' },
      { evidenceId: 'EVID-HCI-004', relevance: 'Preattentive anomaly scanning (<200ms).' },
      {
        evidenceId: 'EVID-A11Y-003',
        relevance: 'WCAG 2.2 AA 24x24px target minimum on dense rows.',
      },
      {
        evidenceId: 'EVID-SYS-005',
        relevance: 'Actionable Clear Filters zero-result empty states.',
      },
    ],
    claims: [
      {
        statement:
          'Dense interactive row actions must satisfy WCAG 2.2 AA SC 2.5.8 (24x24 CSS px minimum or equivalent spacing).',
        epistemicTier: 'NORMATIVE_STANDARD',
        confidence: 'HIGH',
        evidenceIds: ['EVID-A11Y-003'],
      },
      {
        statement:
          'Preattentive visual cues (color, size, position) accelerate anomaly spotting under 200ms.',
        epistemicTier: 'EVIDENCE_SUPPORTED_HEURISTIC',
        confidence: 'HIGH',
        evidenceIds: ['EVID-HCI-004'],
      },
      {
        statement:
          'Right-aligned tabular numerals and 32–40px row heights are strong conventions for analytical tables.',
        epistemicTier: 'CONTEXTUAL_CONVENTION',
        confidence: 'HIGH',
        evidenceIds: ['EVID-DOM-001'],
      },
      {
        statement:
          'Choosing a daylight ledger vs slate dark monitoring console is a team/operator preference.',
        epistemicTier: 'SUBJECTIVE_PREFERENCE',
        confidence: 'HIGH',
        evidenceIds: [],
      },
    ],
    dimensions: {
      informationDensity: 5,
      whitespaceRatio: 1,
      typographicContrast: 2,
      structuralRigidity: 5,
      colorChroma: 2,
      surfaceElevation: 1,
      motionExpressiveness: 1,
      cornerGeometry: 1,
      ornamentation: 1,
      contentScannabilityFocus: 'DATA_SCANNING',
    },
    brownfieldCompatibility: {
      identityPreservationRule:
        'Enhance existing tables with tabular-nums, sticky headers, and accessible empty states without rewriting outer app chrome.',
      safeTokenAdjustments: [
        'Add tabular-nums utility tokens',
        'Add labeled overflow-x-auto wrappers around wide legacy tables',
      ],
      requiresExplicitApproval: [
        'Compacting comfortable user-facing tables below 40px rows',
        'Replacing established charting library tokens',
      ],
    },
    provenance: {
      source: 'UIFORGE_PHASE_08_1_CANONICAL',
      authoredVersion: '1.0.0',
      lastReviewed: '2026-12-30',
    },
  },
  {
    $schema: 'https://schemas.uiforge.dev/v1/visual-direction-profile.json',
    id: 'VDIR-EXPERIMENTAL',
    slug: 'experimental',
    name: 'Experimental',
    version: '1.0.0',
    status: 'CANONICAL',
    coreArchetype:
      'Avant-garde, expressive visual language exploring unconventional composition, sculptural typography, and choreographed interaction strictly within safe usability guardrails.',
    philosophy: {
      designPhilosophy:
        'Challenges predictable layout formulas through intentional spatial tension, expressive media choreography, and original visual identity — while keeping core navigation, keyboard access, and readability rock-solid.',
      definingCharacteristics: [
        'Deliberately asymmetric, broken-grid, or layered showcase compositions',
        'Sculptural typographic contrast, expressive variable axes, or editorial juxtapositions',
        'Choreographed motion responding purposefully to scroll or user intent',
        'Clear architectural seam separating expressive showcase canvas from usable controls',
      ],
      emotionalImpact: ['Inventive', 'Memorable', 'Boundary-pushing', 'Artistic'],
      antiStereotypes: [
        'Experimental does NOT mean random floating purple blobs, gratuitous glassmorphism, unreadable low-contrast text, or hijacked scrollbars.',
        'Novelty without concept or accessible fallback is merely disorientation.',
      ],
    },
    applicability: {
      suitableProductCategories: ['portfolio', 'editorial', 'business-website'],
      cautionedProductCategories: ['ecommerce', 'community', 'education'],
      unsuitableProductCategories: ['fintech', 'healthcare', 'administration', 'dashboards'],
      targetAudiences: [
        'Design-forward creative patrons, festival audiences, and cultural visitors',
        'Studios and artists showcasing original conceptual work',
      ],
      businessGoals: [
        'Establish unforgettable creative differentiation and authorship',
        'Frame artistic concepts through interactive storytelling',
      ],
      engagementModes: ['NEW_PROJECT', 'REDESIGN'],
      contextualLimitations: [
        'High risk of hurting conversion, error safety, and cognitive orientation on utilitarian or high-stakes workflows.',
        'Custom choreography adds maintenance and QA burden requiring explicit static/reduced-motion verification.',
      ],
    },
    composition: {
      hierarchyStrategy:
        'Deliberate focal disruption inside a clear spatial anchor so users admire novelty without losing orientation.',
      gridSystem:
        'Fluid freeform/layered composition anchored by a persistent predictable navigation seam.',
      alignmentDiscipline:
        'Intentional asymmetric tension governed by visual balance and optical weight rather than arbitrary placement.',
      whitespaceStrategy:
        'Dramatic sculptural negative space juxtaposed against rich layered focal plates.',
      densityGuidance:
        'Low-to-moderate expressive pacing; avoid hiding basic nav links inside mystery puzzles.',
      layoutPatterns: [
        'Persistent minimal navigation rail framing a freeform interactive exhibition canvas',
        'Layered typographic collage collapsing gracefully to a clear linear reading stack',
        'Full-viewport conceptual plate interleaved with grounded case-study specs',
      ],
      responsiveAdaptation: [
        'Decompose layered desktop art pieces cleanly into readable linear mobile narrative without overlapping text.',
        'Keep mobile touch targets >= 44px and completely free of hover-only puzzles.',
      ],
    },
    typography: {
      strategy:
        'Sculptural display experimentation paired firmly with crisp legible functional copy on UI controls.',
      pairingPrinciples: [
        'Allow expressive variable/experimental display typography on focal headings only; keep nav, captions, and forms in highly legible neutral type.',
        'Limit simultaneous experimental font families to preserve visual coherence and fast page loads.',
      ],
      scaleApproach:
        'Dramatic wide ratio (1.5–2.0x showcase headlines) scaled safely with fluid clamp().',
      measureGuidance: 'Case-study prose strictly stays 45–70ch even inside experimental frames.',
      numeralTreatment:
        'Expressive display numerals for chapter indices; tabular numerals inside metadata/forms.',
      antiPatterns: [
        'Rotating/skewing body paragraphs or form labels',
        'Requiring custom cursor gimmicks to discover clickable items',
      ],
    },
    color: {
      strategy:
        'Conceptual palette derived from the subject matter — high chroma OR stark duotone — strictly respecting readability floors.',
      themeCompatibility: ['LIGHT', 'DARK', 'DUAL'],
      contrastFloor:
        'WCAG 2.2 AA 4.5:1 text and 3:1 controls even across layered textures and translucent surfaces.',
      accentDiscipline:
        'Intentional artistic tension using controlled color planes rather than cliché AI rainbow washes.',
      semanticColorRules: [
        'Core navigation, errors, and form controls obey clear unambiguous contrast regardless of canvas mood.',
        'Verify foreground contrast against actual backdrop planes/scrims rather than nominal base colors.',
      ],
      paletteModes: [
        'High-contrast artistic light/duotone exhibition canvas',
        'Moody conceptual dark gallery with verified luminous text contrast',
      ],
    },
    imageryAndTexture: {
      imageryStrategy:
        'Original bespoke artwork, sculptural photography, generative canvas art with clear fallback poster frames.',
      iconographyStyle:
        'Bespoke minimal geometric glyphs with explicit text labels on core actions.',
      visualTexture:
        'Intentional tactile surface craft (paper grain, subtle translucency ONLY with verified contrast scrims).',
      mediaConstraints: [
        'Always provide static fallback states for heavy WebGL/Canvas scenes and respect WCAG SC 2.3.1 flashing limits.',
      ],
    },
    surfacesAndGeometry: {
      componentGeometry:
        'Sculptural mixed planes contrasting expressive showcase frames with calm, unmistakable interactive controls.',
      borderTreatment:
        'Deliberate mix of borderless atmospheric plates and sharp structural frames.',
      elevationStyle: 'LAYERED',
      surfaceHierarchy:
        'Conceptual backdrop layer, curated plate layers, unmistakable flat UI control chrome.',
      cornerRadiusStrategy:
        'Context-driven mixed geometry kept coherent per concept (never random mismatched radii).',
    },
    interactionAndMotion: {
      interactionStyle:
        'Thoughtful, conceptual choreography responding directly to pointer/scroll intent — never trapping users.',
      feedbackPatterns: [
        'Purposeful tactile transition revealing artwork metadata or chapter progress',
        'Unmistakable semantic focus state cutting cleanly through expressive canvases',
      ],
      motionPhilosophy:
        'Motion carries artistic concept on showcase layers while core navigation stays instantaneous and predictable.',
      timingGuidance:
        '120–180ms UI controls; expressive showcase transitions remain interruptible and smoothly skippable.',
      reducedMotionBehavior:
        'Mandatory complete static fallback (zero scroll-jacking, parallax, or continuous animation) under prefers-reduced-motion: reduce.',
      keyboardAndFocusStandards: [
        'Never lock keyboard focus inside decorative canvases or custom cursor effects.',
        'All interactive discoveries remain operable strictly via Tab/Enter/Space/Escape.',
      ],
    },
    accessibilityAndUsability: {
      normativeFloors: BASE_NORMATIVE_FLOORS,
      aestheticConflictGuardrails: [
        'Never replace native scrollbars, hide links behind mystery-meat hover puzzles, or flash >3 times/sec.',
        'Separate artistic canvas decoration (`aria-hidden`) cleanly from semantic content DOM.',
      ],
      usabilityConstraints: [
        'Always offer an obvious navigation menu and clear Escape/close paths.',
        'Degrade gracefully if WebGL or JS motion fails.',
      ],
      cognitiveLoadNotes:
        'Bounding experimentation inside predictable navigation rails protects orientation while liberating visual expression.',
    },
    adaptability: {
      variations: [
        'Architectural collage portfolio (layered static plates, calm prose)',
        'Kinetic exhibition web experience (choreographed canvas with complete static fallback)',
      ],
      compatibleHybrids: [
        {
          directionId: 'VDIR-EDITORIAL',
          blendRationale: 'Grounds avant-garde visual plates inside legible storytelling.',
          balanceRule: 'Editorial keeps essays readable; Experimental shapes showcase openings.',
        },
        {
          directionId: 'VDIR-BRUTALIST',
          blendRationale: 'Amplifies conceptual rawness and sharp structural contrast.',
          balanceRule:
            'Keep navigation plain and semantic while combining bold spatial composition.',
        },
      ],
      contextualExceptions: [
        'Decorative backdrop blur or layered translucency IS acceptable strictly over static backgrounds when foreground contrast >= 4.5:1 is verified.',
      ],
      commonMisuses: [
        'Calling random floating pastel blobs "experimental".',
        'Hijacking native scroll speed on content pages.',
        'Rendering unreadable glowing text over dynamic video without scrims.',
      ],
    },
    antiGenericGuidance: {
      antiPatternIds: ['ANTI-COM-001', 'ANTI-COL-002', 'ANTI-INT-002', 'ANTI-A11Y-004'],
      designDirectives: [
        'Ground every unconventional visual move in a specific product/artistic concept rather than generic trend clichés.',
        'Ensure zero keyboard traps and instant native-scroll usability.',
      ],
      contextualAllowances: [
        'Expressive asymmetric/freeform layout breaks and bespoke kinetic moments ARE valid when framed inside accessible navigation and reduced-motion fallbacks.',
      ],
    },
    evaluationCriteria: [
      {
        id: 'VEVAL-EXP-01',
        metric: 'ZeroKeyboardTrapAndNativeScroll',
        target: 'Full keyboard operability and native scrolling across showcase and UI controls',
        epistemicTier: 'NORMATIVE_STANDARD',
        verificationMethod: 'AUTOMATED_BROWSER',
      },
      {
        id: 'VEVAL-EXP-02',
        metric: 'ReducedMotionStaticFallback',
        target:
          'Coherent static composition rendered with zero continuous motion when prefers-reduced-motion is active (WCAG 2.3.3 AAA / Fluent 2 guidance)',
        epistemicTier: 'EVIDENCE_SUPPORTED_HEURISTIC',
        verificationMethod: 'AUTOMATED_BROWSER',
      },
      {
        id: 'VEVAL-EXP-03',
        metric: 'ConceptIntentionality',
        target:
          'Expressive composition traces to explicit product concept rather than generic decorative blobs',
        epistemicTier: 'SUBJECTIVE_PREFERENCE',
        verificationMethod: 'HUMAN_REVIEW',
      },
    ],
    positivePatternIds: ['PATT-EDT-001', 'PATT-MKT-001'],
    evidence: [
      { evidenceId: 'EVID-A11Y-005', relevance: 'Guards keyboard access inside creative widgets.' },
      { evidenceId: 'EVID-DOM-003', relevance: 'Prevents focus traps inside layered overlays.' },
      { evidenceId: 'EVID-HCI-003', relevance: 'Novelty fails once task comprehension breaks.' },
      { evidenceId: 'EVID-SYS-006', relevance: 'Enforces reduced-motion safety.' },
    ],
    claims: [
      {
        statement:
          'Expressive widgets and layered overlays must remain keyboard operable without trapping focus (WCAG 2.2 SC 2.1.1 / ARIA APG).',
        epistemicTier: 'NORMATIVE_STANDARD',
        confidence: 'HIGH',
        evidenceIds: ['EVID-A11Y-005', 'EVID-DOM-003'],
      },
      {
        statement:
          'Visual attractiveness cannot rescue confusing navigation or inaccessible controls; showcase motion should offer static fallbacks on prefers-reduced-motion.',
        epistemicTier: 'EVIDENCE_SUPPORTED_HEURISTIC',
        confidence: 'HIGH',
        evidenceIds: ['EVID-HCI-003', 'EVID-SYS-006'],
      },
      {
        statement:
          'Framing an experimental canvas inside a persistent predictable nav rail lowers disorientation.',
        epistemicTier: 'CONTEXTUAL_CONVENTION',
        confidence: 'MEDIUM',
        evidenceIds: [],
      },
      {
        statement:
          'Specific sculptural display choices and conceptual textures remain purely subjective creative preferences.',
        epistemicTier: 'SUBJECTIVE_PREFERENCE',
        confidence: 'HIGH',
        evidenceIds: [],
      },
    ],
    dimensions: {
      informationDensity: 2,
      whitespaceRatio: 4,
      typographicContrast: 5,
      structuralRigidity: 1,
      colorChroma: 4,
      surfaceElevation: 4,
      motionExpressiveness: 5,
      cornerGeometry: 3,
      ornamentation: 5,
      contentScannabilityFocus: 'BRAND_EXPRESSION',
    },
    brownfieldCompatibility: {
      identityPreservationRule:
        'Isolate experimental showcase zones inside dedicated campaign/editorial routes; never disrupt existing core utility screens without explicit redesign approval.',
      safeTokenAdjustments: [
        'Scoped showcase typography/motion variables behind prefers-reduced-motion guards',
        'Isolated aspect-ratio and scrim tokens preserving foreground contrast on expressive plates',
      ],
      requiresExplicitApproval: [
        'Global layout or navigation paradigm replacement',
        'Introducing WebGL/heavy animation runtime dependencies',
      ],
    },
    provenance: {
      source: 'UIFORGE_PHASE_08_1_CANONICAL',
      authoredVersion: '1.0.0',
      lastReviewed: '2026-12-30',
    },
  },
  {
    $schema: 'https://schemas.uiforge.dev/v1/visual-direction-profile.json',
    id: 'VDIR-CONSUMER-FRIENDLY',
    slug: 'consumer-friendly',
    name: 'Consumer-friendly',
    version: '1.0.0',
    status: 'CANONICAL',
    coreArchetype:
      'Accessible, intuitive, mobile-first language built for effortless discovery, immediate familiarity, tactile comfort, and clear everyday decision-making.',
    philosophy: {
      designPhilosophy:
        'Removes friction for broad everyday audiences using familiar thumb-zone navigation, transparent pricing/actions, warm natural imagery, and forgiving feedback.',
      definingCharacteristics: [
        'Mobile-first thumb-zone ergonomics with generous 44px+ tap targets',
        'Clear product/content discovery with faceted filters, reset chips, and sticky actions',
        'Warm approachable neutrals paired with vivid clear primary action cues',
        'Forgiving error recovery and helpful empty states guiding next steps',
      ],
      emotionalImpact: ['Approachable', 'Effortless', 'Reassuring', 'Clear'],
      antiStereotypes: [
        'Consumer-friendly does NOT mean bland generic app templates, manipulative dark patterns, or patronizing cartoon fluff.',
        'Everyday clarity demands honest pricing, visible return policies, and zero deceptive urgency timers.',
      ],
    },
    applicability: {
      suitableProductCategories: [
        'consumer-applications',
        'ecommerce',
        'marketplace',
        'community',
        'education',
        'healthcare',
      ],
      cautionedProductCategories: ['business-website', 'fintech'],
      unsuitableProductCategories: ['administration', 'developer-tools'],
      targetAudiences: [
        'General public and non-technical everyday consumers',
        'Mobile-first shoppers, travelers, and household users',
      ],
      businessGoals: [
        'Maximize intuitive first-visit comprehension and task success',
        'Drive confident discovery, bookings, or everyday repeat usage',
      ],
      engagementModes: ['NEW_PROJECT', 'EXISTING_IMPROVEMENT', 'REDESIGN', 'FEATURE_ADDITION'],
      contextualLimitations: [
        'Insufficient information density for high-volume institutional back-office auditing or multi-pane coding workflows.',
        'Excessive step-by-step hand-holding can slow expert repeat operators needing bulk actions.',
      ],
    },
    composition: {
      hierarchyStrategy:
        'Put the most frequent consumer task immediately within thumb reach with clear scannable categories and visual reassurance.',
      gridSystem:
        'Responsive card-and-rail grid tuned cleanly from 320px single/2-up mobile to balanced desktop columns.',
      alignmentDiscipline:
        'Uniform baselines across product cards, pricing lines, ratings, and CTA buttons.',
      whitespaceStrategy:
        'Comfortable generous touch separation preventing accidental taps between neighboring items.',
      densityGuidance:
        'Balanced everyday density supporting quick visual browsing without fatigue.',
      layoutPatterns: [
        'Faceted catalog index with clear-all filter chips and sticky mobile purchase bar',
        'Thumb-zone bottom sheet for filters, variants, or contextual actions on mobile',
        'Friendly step-by-step booking/checkout flow with clear progress and itemized totals',
      ],
      responsiveAdaptation: [
        'Prioritize mobile touch targets >= 44x44px and single-hand navigation ergonomics.',
        'Transform desktop filter sidebars smoothly into accessible bottom sheets/drawers.',
      ],
    },
    typography: {
      strategy:
        'Clear humanist sans-serif with generous x-height, comfortable 16px body baseline, and crisp price/label scannability.',
      pairingPrinciples: [
        'Primary warm readable sans-serif with bold friendly headings and plain sentence-case labels.',
        'Pair with tabular lining figures whenever displaying prices, totals, or booking durations.',
      ],
      scaleApproach:
        'Approachable moderate scale (1.2–1.25) ensuring high legibility outdoors on phone screens.',
      measureGuidance: '45–65ch for descriptions, policies, and help articles.',
      numeralTreatment:
        'Clear legible pricing and quantities; tabular numerals inside carts, totals, and receipts.',
      antiPatterns: [
        'Sub-14px body text forcing pinch-zoom on mobile devices',
        'Truncating product variant names or final prices',
      ],
    },
    color: {
      strategy:
        'Warm clean neutral backdrop paired with an unmistakable high-contrast primary action hue and honest semantic signals.',
      themeCompatibility: ['LIGHT', 'DARK', 'DUAL', 'SYSTEM'],
      contrastFloor:
        'WCAG 2.2 AA 4.5:1 across prices, button labels, badges, and helper copy (even in bright sunlight contexts).',
      accentDiscipline:
        '1 unmistakable conversion accent separated clearly from neutral secondary controls and destructive actions.',
      semanticColorRules: [
        'In-stock / low-stock / error states always pair icon/text labels with semantic color.',
        'Never mimic urgent error red for ordinary promotions.',
      ],
      paletteModes: [
        'Clean inviting warm-white/light canvas with confident primary CTA hue',
        'Comfortable soft dark mode matching evening consumer app usage',
      ],
    },
    imageryAndTexture: {
      imageryStrategy:
        'Real, relatable, well-lit photography clearly depicting product scale, texture, and everyday context.',
      iconographyStyle:
        'Familiar recognizable rounded icons always paired with short labels for key tabs/actions.',
      visualTexture: 'Clean soft elevation with tactile interactive cues.',
      mediaConstraints: [
        'Never invent fake star ratings, fabricated reviews, or stock AI customer avatars.',
      ],
    },
    surfacesAndGeometry: {
      componentGeometry:
        'Warm approachable controls designed for effortless thumb targeting and gentle elevation.',
      borderTreatment:
        'Subtle clean card edges or gentle neutral borders framing active selections clearly.',
      elevationStyle: 'LAYERED',
      surfaceHierarchy:
        'Calm canvas, elevated crisp content cards, tactile bottom sheets and sticky bars.',
      cornerRadiusStrategy: 'Approachable rounded corners (10–16px cards, 8–12px buttons/inputs).',
    },
    interactionAndMotion: {
      interactionStyle:
        'Natural, fluid, forgiving interaction with instant feedback, easy undo, and clear swipe/tap alternatives.',
      feedbackPatterns: [
        'Sticky mobile action bar confirming selected variant and total price',
        'Undo toast for non-destructive cart/list removals',
        'Actionable empty states with quick browse or Clear Filters buttons',
      ],
      motionPhilosophy: 'Helpful tactile fluidity matching direct touch manipulation.',
      timingGuidance: '120–160ms taps; 200–300ms decelerate easing for bottom sheets and drawers.',
      reducedMotionBehavior:
        'Replace sheet slides and bounce gestures with clean instant fade/state change.',
      keyboardAndFocusStandards: [
        'Bottom sheets trap focus cleanly, dismiss on Escape/backdrop, and restore trigger focus.',
        'Provide button alternatives for every swipe gesture.',
      ],
    },
    accessibilityAndUsability: {
      normativeFloors: BASE_NORMATIVE_FLOORS,
      aestheticConflictGuardrails: [
        'Ensure mobile sticky bars never cover focused form fields or final checkout legal notices.',
        'Never require fine swipe gestures without accessible tap/click buttons.',
      ],
      usabilityConstraints: [
        'Display full itemized fees, shipping, and cancellation details transparently before payment.',
        'Preserve filter state, scroll position, and safe undo paths during catalog exploration.',
      ],
      cognitiveLoadNotes:
        'Limit visible category/filter chips per fold via progressive disclosure so everyday shoppers decide calmly.',
    },
    adaptability: {
      variations: [
        'Everyday mobile commerce (sticky buy box, filter bottom sheets)',
        'Community & lifestyle app (bottom nav, approachable feed, clear creation CTA)',
      ],
      compatibleHybrids: [
        {
          directionId: 'VDIR-PLAYFUL',
          blendRationale: 'Adds warmth and delight for youth, learning, or hobby products.',
          balanceRule:
            'Consumer-friendly safeguards checkout/navigation; Playful energizes moments.',
        },
        {
          directionId: 'VDIR-MINIMALIST',
          blendRationale: 'Calms visual clutter for serene wellness or everyday utility apps.',
          balanceRule: 'Keep tactile 44px comfort while stripping unnecessary card borders.',
        },
      ],
      contextualExceptions: [
        'Homogeneous product catalog grids ARE legitimate core patterns when aspect ratios, prices, and actions align cleanly.',
      ],
      commonMisuses: [
        'Using deceptive countdown timers or fake review stars.',
        'Tiny close buttons (<24px) on promotional overlays.',
        'Hiding core cart/navigation labels behind cryptic unlabelled icons.',
      ],
    },
    antiGenericGuidance: {
      antiPatternIds: ['ANTI-RSP-002', 'ANTI-CNT-002', 'ANTI-INT-003', 'ANTI-RSP-004'],
      designDirectives: [
        'Design for genuine everyday tasks with real product photos and transparent pricing — zero fake social proof.',
        'Ensure primary mobile targets reach comfortable 44x44px ergonomics.',
      ],
      contextualAllowances: [
        'Consistent multi-column catalog cards are proper UX when representing parallel shoppable/browsable items.',
      ],
    },
    evaluationCriteria: [
      {
        id: 'VEVAL-CON-01',
        metric: 'MobileTouchErgonomics',
        target: 'Primary touch actions >= 44x44px; all controls >= 24x24px AA minimum (SC 2.5.8)',
        epistemicTier: 'EVIDENCE_SUPPORTED_HEURISTIC',
        verificationMethod: 'AUTOMATED_BROWSER',
      },
      {
        id: 'VEVAL-CON-02',
        metric: 'TransparentCheckoutAndEmptyStates',
        target:
          'Zero fabricated ratings/reviews; empty/zero-filter views include explicit recovery CTA',
        epistemicTier: 'EVIDENCE_SUPPORTED_HEURISTIC',
        verificationMethod: 'HUMAN_REVIEW',
      },
      {
        id: 'VEVAL-CON-03',
        metric: 'SwipeGestureAlternative',
        target:
          'Every swipe-dismiss sheet offers a keyboard-focusable Close button and Escape dismissal',
        epistemicTier: 'NORMATIVE_STANDARD',
        verificationMethod: 'AUTOMATED_BROWSER',
      },
    ],
    positivePatternIds: ['PATT-CON-001', 'PATT-ECM-001'],
    evidence: [
      { evidenceId: 'EVID-SYS-003', relevance: '44x44px touch ergonomics for adult finger taps.' },
      {
        evidenceId: 'EVID-HCI-005',
        relevance: 'Fitts’s Law supports bottom/edge-anchored mobile CTAs.',
      },
      { evidenceId: 'EVID-SYS-005', relevance: 'Actionable empty states prevent abandonment.' },
      { evidenceId: 'EVID-A11Y-003', relevance: 'WCAG 2.2 AA 24x24px normative target floor.' },
    ],
    claims: [
      {
        statement:
          'Touch-gesture sheets must provide keyboard Escape and button dismissal alternatives.',
        epistemicTier: 'NORMATIVE_STANDARD',
        confidence: 'HIGH',
        evidenceIds: ['EVID-A11Y-005', 'EVID-DOM-003'],
      },
      {
        statement:
          'Placing primary mobile actions in thumb reach with 44x44px hit areas cuts input errors.',
        epistemicTier: 'EVIDENCE_SUPPORTED_HEURISTIC',
        confidence: 'HIGH',
        evidenceIds: ['EVID-SYS-003', 'EVID-HCI-005'],
      },
      {
        statement:
          'Moderate 10–16px rounding and soft layered surfaces feel familiar in consumer mobile apps.',
        epistemicTier: 'CONTEXTUAL_CONVENTION',
        confidence: 'MEDIUM',
        evidenceIds: [],
      },
      {
        statement:
          'Selecting warm terracotta vs ocean teal as primary brand accent is a subjective preference.',
        epistemicTier: 'SUBJECTIVE_PREFERENCE',
        confidence: 'HIGH',
        evidenceIds: [],
      },
    ],
    dimensions: {
      informationDensity: 3,
      whitespaceRatio: 3,
      typographicContrast: 3,
      structuralRigidity: 3,
      colorChroma: 4,
      surfaceElevation: 3,
      motionExpressiveness: 3,
      cornerGeometry: 4,
      ornamentation: 2,
      contentScannabilityFocus: 'DISCOVERY_EXPLORATION',
    },
    brownfieldCompatibility: {
      identityPreservationRule:
        'Preserve existing consumer storefront brand identity while prioritizing touch targets, sticky actions, and transparent empty/error states.',
      safeTokenAdjustments: [
        'Touch-target padding tokens (>= 44px on coarse pointers)',
        'Sticky mobile action bar safe-area-inset handling',
      ],
      requiresExplicitApproval: [
        'Replacing established brand rounding/elevation tokens',
        'Overhauling checkout step flow',
      ],
    },
    provenance: {
      source: 'UIFORGE_PHASE_08_1_CANONICAL',
      authoredVersion: '1.0.0',
      lastReviewed: '2026-12-30',
    },
  },
  {
    $schema: 'https://schemas.uiforge.dev/v1/visual-direction-profile.json',
    id: 'VDIR-INDUSTRIAL',
    slug: 'industrial',
    name: 'Industrial',
    version: '1.0.0',
    status: 'CANONICAL',
    coreArchetype:
      'Utilitarian, rugged, instrument-inspired language favoring unmistakable operational status, machined grid structure, high-visibility safety cues, and gloved/field readability.',
    philosophy: {
      designPhilosophy:
        'Draws from aviation cockpits, field instruments, hardware panels, and logistics terminals: zero ornamentation, extreme operational legibility, crisp mechanical feedback, and fail-safe affordances.',
      definingCharacteristics: [
        'Precision instrument framing with structured bezels, crisp dividers, and explicit units',
        'High-visibility safety status signaling (nominal, caution, fault, offline) paired with distinct iconography',
        'Durable, glare-resistant typography engineered for bright warehouses or dim control rooms',
        'Unambiguous physical-feeling controls with two-step interlocks on hazardous actions',
      ],
      emotionalImpact: ['Rugged', 'Dependable', 'Instrument-grade', 'Direct'],
      antiStereotypes: [
        'Industrial does NOT mean dark grungy rust textures, stencil military gimmicks, or unreadable caution-stripe wallpaper.',
        'Real field and control-room UIs rely on calm glare-free neutrality so safety amber/red indicators stand out immediately.',
      ],
    },
    applicability: {
      suitableProductCategories: [
        'administration',
        'dashboards',
        'developer-tools',
        'enterprise-saas',
        'business-website',
      ],
      cautionedProductCategories: ['ecommerce', 'healthcare', 'fintech'],
      unsuitableProductCategories: ['editorial', 'portfolio', 'community', 'consumer-applications'],
      targetAudiences: [
        'Field technicians, logistics operators, and warehouse supervisors',
        'Manufacturing, energy, robotics, and hardware telemetry teams',
      ],
      businessGoals: [
        'Prevent operator error in high-consequence or harsh-lighting environments',
        'Surface machine health, alerts, and explicit override controls instantly',
      ],
      engagementModes: ['NEW_PROJECT', 'EXISTING_IMPROVEMENT', 'REDESIGN', 'FEATURE_ADDITION'],
      contextualLimitations: [
        'Stark instrument aesthetics feel overly severe or mechanical on consumer lifestyle, editorial, or boutique luxury experiences.',
        'High-contrast safety palettes lose effectiveness rapidly if abused for ordinary promotional chrome.',
      ],
    },
    composition: {
      hierarchyStrategy:
        'System status banner and critical faults pinned permanently at the top; segmented control/telemetry modules aligned symmetrically beneath.',
      gridSystem:
        'Rigid modular panel grid echoing physical instrument bays with strict aligned rails.',
      alignmentDiscipline:
        'Locked label-value alignment pairing every numeric readout explicitly with its unit and timestamp.',
      whitespaceStrategy:
        'Tight, uncluttered separation protecting rapid scanning and large-button isolation on field screens.',
      densityGuidance:
        'High structured density with oversized touch separation on hazardous/primary actions.',
      layoutPatterns: [
        'Pinned top telemetry/fault header bar over segmented control bay panels',
        'Explicit state-machine readout cards with interlocked confirmation controls',
        'Tabular batch/inventory log paired with barcode/filter quick bar',
      ],
      responsiveAdaptation: [
        'High-glare tablet/handheld layouts scale critical readouts and stop/confirm controls >= 48px for gloved touch.',
        'Reflow multi-bay panels vertically keeping fault banners persistently visible.',
      ],
    },
    typography: {
      strategy:
        'Robust industrial grotesque or semi-condensed sans paired with crisp tabular monospace readouts for sensors, SKUs, and coordinates.',
      pairingPrinciples: [
        'Favor unambiguous glyph differentiation (0 vs O, 1 vs l vs I) across SKUs, serial numbers, and fault codes.',
        'Pair uppercase micro-labels (strictly >= 11–12px, high contrast) with bold numeric readouts.',
      ],
      scaleApproach:
        'Functional hierarchy spotlighting critical live readouts above compact metadata.',
      measureGuidance:
        'Short concise operational directives; never hide emergency instructions in prose walls.',
      numeralTreatment:
        'Mandatory tabular lining numerals with explicit fixed decimal precision and unit suffixes.',
      antiPatterns: [
        'Ambiguous font glyphs confusing 0/O or 1/l on serial/part numbers',
        'Gimmicky stencil display fonts destroying quick readability',
      ],
    },
    color: {
      strategy:
        'Matte utilitarian neutral chassis (light concrete/daylight OR low-glare slate control room) reserving vivid safety colors strictly for real operational state.',
      themeCompatibility: ['LIGHT', 'DARK', 'DUAL'],
      contrastFloor:
        'WCAG 2.2 AA 4.5:1 minimum (prefer >= 7:1 on critical fault/safety readouts for harsh lighting conditions).',
      accentDiscipline:
        'Never use safety amber, caution orange, or fault red as decorative brand wallpaper.',
      semanticColorRules: [
        'Every safety/fault state pairs distinct shape/icon + uppercase word (FAULT, WARN, OK, OFFLINE) + high-contrast color.',
        'Always render dark high-contrast ink over safety amber/yellow warning backgrounds.',
      ],
      paletteModes: [
        'High-visibility daylight industrial light gray/chalk chassis (warehouse/outdoor)',
        'Low-glare control-room slate dark chassis (avoid pure #000000)',
      ],
    },
    imageryAndTexture: {
      imageryStrategy:
        'Technical schematics, real equipment photography, crisp wiring/topology diagrams over lifestyle imagery.',
      iconographyStyle:
        'Crisp bold geometric technical glyphs unmistakable at small sizes and low light.',
      visualTexture:
        'Matte machined flatness with crisp bevel/rule framing — zero rust/grunge noise or glass blur.',
      mediaConstraints: ['Never obscure live sensor metrics behind textured backgrounds.'],
    },
    surfacesAndGeometry: {
      componentGeometry: 'Rugged orthogonal panels echoing physical hardware modules and switches.',
      borderTreatment: 'Crisp 1–2px structural borders clearly isolating independent control bays.',
      elevationStyle: 'SUBTLE',
      surfaceHierarchy:
        'Chassis ground, segmented module bays, recessed readout wells, unmistakable elevated confirm interlocks.',
      cornerRadiusStrategy:
        'Sharp 0–2px chamfered/orthogonal corners reinforcing engineered precision.',
    },
    interactionAndMotion: {
      interactionStyle:
        'Deliberate, unmistakable mechanical confirmation — zero accidental single-tap destructive execution.',
      feedbackPatterns: [
        'Explicit state-change acknowledgement with timestamp and actor',
        'Two-step confirmation interlock (typed identifier or hold/confirm dialog) for hazardous commands',
      ],
      motionPhilosophy:
        'Minimal crisp indicator shifts — never slow or distract during urgent alarms.',
      timingGuidance: '0–100ms switch/toggle state change; <= 160ms alert/interlock dialog.',
      reducedMotionBehavior:
        'Replace blinking/pulsing alarm borders with static high-contrast indicators under prefers-reduced-motion: reduce.',
      keyboardAndFocusStandards: [
        'High-visibility thick :focus-visible outline for rugged keyboard/scanner workflows.',
        'Barcode scanner/Enter-key input handling guarded against premature destructive submits.',
      ],
    },
    accessibilityAndUsability: {
      normativeFloors: BASE_NORMATIVE_FLOORS,
      aestheticConflictGuardrails: [
        'Never use flashing/strobing fault lights (>3Hz violates WCAG SC 2.3.1 seizure safety).',
        'Ensure safety yellow/amber text uses dark ink (white on yellow fails contrast severely).',
      ],
      usabilityConstraints: [
        'Always display exact measurement units, last-updated timestamps, and offline/stale-data banners.',
        'Guard hazardous or batch-control submissions against accidental barcode-scanner Enter triggers.',
      ],
      cognitiveLoadNotes:
        'Calm matte neutrals allow real operational faults to hijack visual attention in <200ms without alert fatigue.',
    },
    adaptability: {
      variations: [
        'Daylight field/warehouse terminal (high-glare light mode, 48px gloved targets)',
        'Control-room telemetry console (low-glare slate dark mode, dense live readouts)',
        'Industrial hardware showcase (clean technical specs + authentic schematics)',
      ],
      compatibleHybrids: [
        {
          directionId: 'VDIR-DATA-DENSE',
          blendRationale:
            'Extends instrument framing across high-volume telemetry tables and logs.',
          balanceRule:
            'Industrial frames safety/interlocks; Data-dense organizes sortable ledgers.',
        },
        {
          directionId: 'VDIR-TECHNICAL',
          blendRationale: 'Sharpens configuration schemas, diagnostics, and CLI/firmware views.',
          balanceRule:
            'Technical guides docs/config; Industrial governs status bays and hardware clarity.',
        },
      ],
      contextualExceptions: [
        'Critical hazardous override controls legitimately use large isolated margins (>= 48px) even inside otherwise compact panels.',
      ],
      commonMisuses: [
        'Decorating non-urgent buttons with safety hazard stripes or fake caution yellow.',
        'Putting white text on warning yellow/amber backgrounds.',
        'Single-click irreversible equipment/deployment shutdowns without interlock confirmation.',
      ],
    },
    antiGenericGuidance: {
      antiPatternIds: ['ANTI-INT-004', 'ANTI-A11Y-001', 'ANTI-COL-004', 'ANTI-COM-001'],
      designDirectives: [
        'Reserve high-visibility safety hues exclusively for real operational state with non-color icon/label redundancy.',
        'Protect every destructive command with explicit two-step interlock confirmation.',
      ],
      contextualAllowances: [
        'Sharp orthogonal bezels and bold state badges ARE functional safety conventions inside hardware/field control rooms.',
      ],
    },
    evaluationCriteria: [
      {
        id: 'VEVAL-IND-01',
        metric: 'DestructiveActionInterlock',
        target: '100% of hazardous/irreversible actions require explicit two-step confirmation',
        epistemicTier: 'EVIDENCE_SUPPORTED_HEURISTIC',
        verificationMethod: 'HUMAN_REVIEW',
      },
      {
        id: 'VEVAL-IND-02',
        metric: 'SafetyStatusContrastAndLabels',
        target:
          'All status badges (OK/WARN/FAULT) >= 4.5:1 text contrast with non-color shape/word cue',
        epistemicTier: 'NORMATIVE_STANDARD',
        verificationMethod: 'AUTOMATED_BROWSER',
      },
      {
        id: 'VEVAL-IND-03',
        metric: 'ExplicitUnitsAndStaleState',
        target: 'Numeric telemetry pairs tabular-nums with units and last-updated/offline state',
        epistemicTier: 'CONTEXTUAL_CONVENTION',
        verificationMethod: 'HUMAN_REVIEW',
      },
    ],
    positivePatternIds: ['PATT-DSB-001', 'PATT-HLT-001', 'PATT-ADM-001'],
    evidence: [
      {
        evidenceId: 'EVID-HCI-004',
        relevance: 'Reserves safety hues for preattentive fault detection.',
      },
      { evidenceId: 'EVID-DOM-001', relevance: 'Tabular alignment for live telemetry readouts.' },
      {
        evidenceId: 'EVID-A11Y-001',
        relevance: 'Prevents low-contrast white-on-amber hazard tags.',
      },
      {
        evidenceId: 'EVID-SYS-003',
        relevance: 'Oversized 44–48px touch comfort for field/gloved use.',
      },
    ],
    claims: [
      {
        statement:
          'Status alerts must never rely solely on color and must avoid seizure-inducing flashing.',
        epistemicTier: 'NORMATIVE_STANDARD',
        confidence: 'HIGH',
        evidenceIds: ['EVID-A11Y-001'],
      },
      {
        statement:
          'Isolating vivid safety colors on neutral matte planes enables <200ms fault spotting.',
        epistemicTier: 'EVIDENCE_SUPPORTED_HEURISTIC',
        confidence: 'HIGH',
        evidenceIds: ['EVID-HCI-004'],
      },
      {
        statement:
          'Sharp 0–2px orthogonal module bays with explicit unit labels suit field control software.',
        epistemicTier: 'CONTEXTUAL_CONVENTION',
        confidence: 'HIGH',
        evidenceIds: ['EVID-DOM-001'],
      },
      {
        statement:
          'Selecting safety amber vs international orange vs signal cyan for status accents is a domain/brand choice.',
        epistemicTier: 'SUBJECTIVE_PREFERENCE',
        confidence: 'HIGH',
        evidenceIds: [],
      },
    ],
    dimensions: {
      informationDensity: 4,
      whitespaceRatio: 2,
      typographicContrast: 3,
      structuralRigidity: 5,
      colorChroma: 4,
      surfaceElevation: 2,
      motionExpressiveness: 2,
      cornerGeometry: 1,
      ornamentation: 1,
      contentScannabilityFocus: 'DATA_SCANNING',
    },
    brownfieldCompatibility: {
      identityPreservationRule:
        'Apply unit clarity, glyph disambiguation, and two-step confirmation interlocks without replacing existing approved brand shells.',
      safeTokenAdjustments: [
        'Explicit warning/fault contrast token fixes (dark ink on amber)',
        'Tabular monospace tokens on SKUs, serial numbers, and telemetry',
      ],
      requiresExplicitApproval: [
        'Replacing soft consumer shell with rugged orthogonal bezels',
        'Switching outdoor light theme to control-room dark theme',
      ],
    },
    provenance: {
      source: 'UIFORGE_PHASE_08_1_CANONICAL',
      authoredVersion: '1.0.0',
      lastReviewed: '2026-12-30',
    },
  },
];
