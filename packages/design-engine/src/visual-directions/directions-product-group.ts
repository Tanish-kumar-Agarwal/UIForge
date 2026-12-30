import type { VisualDirectionProfile } from '@uiforge/contracts';

const BASE_NORMATIVE_FLOORS = [
  'WCAG 2.2 AA text contrast >= 4.5:1 normal text and >= 3:1 large text (SC 1.4.3).',
  'WCAG 2.2 AA non-text UI component and focus indicator contrast >= 3:1 (SC 1.4.11).',
  'Interactive pointer target size >= 24x24 CSS px (WCAG 2.2 AA SC 2.5.8); 44x44 CSS px recommended for primary coarse-touch actions (SC 2.5.5 AAA / HIG ergonomics).',
  'Keyboard operability (SC 2.1.1) and visible :focus-visible outline (SC 2.4.7) on every interactive control.',
];

/**
 * Canonical Phase 08.1 Visual Direction Group 2:
 * Corporate, Luxury, Technical, Playful.
 */
export const PRODUCT_GROUP_DIRECTIONS: VisualDirectionProfile[] = [
  {
    $schema: 'https://schemas.uiforge.dev/v1/visual-direction-profile.json',
    id: 'VDIR-CORPORATE',
    slug: 'corporate',
    name: 'Corporate',
    version: '1.0.0',
    status: 'CANONICAL',
    coreArchetype:
      'Trustworthy, sober, institutional visual language emphasizing predictable navigation, accessible clarity, and credible business communication.',
    philosophy: {
      designPhilosophy:
        'Builds institutional confidence through consistency, plain-language clarity, balanced composition, and zero gimmicks across diverse enterprise stakeholders.',
      definingCharacteristics: [
        'Predictable landmark navigation and conventional task patterns minimizing learning curves',
        'Sober, accessible color hierarchy with restrained brand accents',
        'Balanced alignment and reliable multi-column page rhythm',
        'Explicit trust signals backed by real evidence, policies, and plain copy (zero fake badges)',
      ],
      emotionalImpact: ['Trustworthy', 'Dependable', 'Composed', 'Credible'],
      antiStereotypes: [
        'Corporate does NOT require sterile stock handshakes, cobalt-blue gradients, or repetitive 3-column icon-card walls.',
        'Professional credibility comes from clarity and honest content, not lifeless visual uniformity.',
      ],
    },
    applicability: {
      suitableProductCategories: [
        'business-website',
        'enterprise-saas',
        'fintech',
        'healthcare',
        'administration',
        'education',
      ],
      cautionedProductCategories: ['ecommerce', 'portfolio', 'editorial'],
      unsuitableProductCategories: [],
      targetAudiences: [
        'Enterprise procurement teams and executives',
        'Regulated-industry stakeholders (finance, legal, healthcare)',
        'Broad mixed-familiarity business operators',
      ],
      businessGoals: [
        'Establish organizational credibility and risk reduction',
        'Support clear lead generation, policy transparency, and task completion',
      ],
      engagementModes: ['NEW_PROJECT', 'EXISTING_IMPROVEMENT', 'REDESIGN', 'FEATURE_ADDITION'],
      contextualLimitations: [
        'Can feel indistinguishable or bland if paired with generic placeholder copy and stock icon grids.',
        'Conservative visual restraint may under-differentiate challenger creative studios or avant-garde cultural brands.',
      ],
    },
    composition: {
      hierarchyStrategy:
        'Lead clearly with product value, verified proof, and unmistakable primary/secondary actions in predictable positions.',
      gridSystem: 'Balanced 12-column responsive grid built on an 8px baseline spatial rhythm.',
      alignmentDiscipline:
        'Consistent horizontal gutters and aligned headings/CTAs across cards and rows.',
      whitespaceStrategy:
        'Comfortable structured breathing room avoiding both crowded walls and sparse empty marketing stretches.',
      densityGuidance: 'Moderate balanced density supporting rapid evaluation and clear forms.',
      layoutPatterns: [
        'Structured split hero with real product screenshot or workflow summary',
        'Single-column accessible forms with GOV.UK-style error summaries',
        'Clear tabular plan comparisons and compliance documentation matrices',
      ],
      responsiveAdaptation: [
        'Predictable collapsing navbar with clear labeled menu button on mobile.',
        'Reflow multi-column comparison grids into clear accessible stacks preserving row headers.',
      ],
    },
    typography: {
      strategy:
        'Dependable, open-counter sans-serif typography prioritizing effortless cross-device legibility.',
      pairingPrinciples: [
        'Use a proven humanist or grotesque sans-serif with robust multi-language glyph coverage.',
        'Optional crisp serif accents solely for institutional reports or legal headings.',
      ],
      scaleApproach: 'Moderate disciplined scale (1.2–1.25) avoiding exaggerated novelty sizes.',
      measureGuidance: '50–72ch for policy docs, guides, and explanatory paragraphs.',
      numeralTreatment: 'Tabular lining numerals across pricing, financial summaries, and KPIs.',
      antiPatterns: [
        'Low-contrast light-grey fine print hiding material terms',
        'Buzzword-filled giant headlines pushing real navigation off-screen',
      ],
    },
    color: {
      strategy:
        'Calm neutral surfaces paired with one sober brand hue and unambiguous semantic status palette.',
      themeCompatibility: ['LIGHT', 'DARK', 'DUAL', 'SYSTEM'],
      contrastFloor:
        'WCAG 2.2 AA 4.5:1 normal text, 3:1 large text and interactive control borders/icons.',
      accentDiscipline:
        'Use brand accent consistently for primary actions and active navigation; avoid competing rainbow banners.',
      semanticColorRules: [
        'Success/warning/danger states pair color with clear icon + text label (never color alone).',
        'Avoid repurposing green for destructive actions or red for positive metrics.',
      ],
      paletteModes: [
        'Clean light neutral canvas with deep navy/slate/forest/graphite brand accent',
        'Sober dark slate executive mode maintaining clear surface contrast steps',
      ],
    },
    imageryAndTexture: {
      imageryStrategy:
        'Authentic workplace, product UI captures, or clear architectural/editorial photography — never fake AI avatars or cheesy handshake tropes.',
      iconographyStyle: 'Consistent neutral stroke icon family paired with readable text labels.',
      visualTexture: 'Clean subtle matte surfaces with restrained border/tonal definition.',
      mediaConstraints: [
        'Never fabricate testimonials, security certifications, or customer logos.',
      ],
    },
    surfacesAndGeometry: {
      componentGeometry:
        'Approachable, disciplined forms with balanced proportion and clear interactive boundaries.',
      borderTreatment:
        'Subtle 1px neutral borders delineating cards, inputs, and comparison matrices.',
      elevationStyle: 'SUBTLE',
      surfaceHierarchy:
        'Canvas, clean white/tinted card plane, subtle toolbar tint, crisp modal elevation.',
      cornerRadiusStrategy: 'Consistent moderate radius (6–8px) across containers and controls.',
    },
    interactionAndMotion: {
      interactionStyle:
        'Predictable, conservative, low-surprise interactions honoring familiar OS/web conventions.',
      feedbackPatterns: [
        'Clear inline form validation paired with top-level error summary on submission failure',
        'Explicit confirmation dialogs for irreversible or billing-impacting actions',
      ],
      motionPhilosophy:
        'Calm functional feedback; never flash or distract during serious workflows.',
      timingGuidance: '120–160ms control states; 180–260ms decelerate panel/modal transitions.',
      reducedMotionBehavior:
        'Disable non-essential slide/zoom effects under prefers-reduced-motion: reduce.',
      keyboardAndFocusStandards: [
        'Full keyboard accessibility on menus, tables, forms, and dialogs (Esc closes modals, focus returns to trigger).',
        'Clear visible 2px+ :focus-visible ring meeting 3:1 contrast.',
      ],
    },
    accessibilityAndUsability: {
      normativeFloors: BASE_NORMATIVE_FLOORS,
      aestheticConflictGuardrails: [
        'Never shrink legal disclosures or form helper copy below readable size or 4.5:1 contrast.',
        'Provide clear recovery instructions on every failed workflow.',
      ],
      usabilityConstraints: [
        'Use persistent visible labels on every form input; avoid placeholder-only fields.',
        'Display clear confirmation and recovery paths for billing, policy, or irreversible account actions.',
      ],
      cognitiveLoadNotes:
        'Predictable page landmarks and concise grouped sections reduce executive decision fatigue.',
    },
    adaptability: {
      variations: [
        'Institutional/regulated corporate (maximum compliance clarity & sober palette)',
        'Modern B2B product corporate (real UI previews paired with crisp balance)',
      ],
      compatibleHybrids: [
        {
          directionId: 'VDIR-SWISS',
          blendRationale: 'Sharpens alignment and typographic rigor on reports and pricing tables.',
          balanceRule: 'Corporate retains approachable tone; Swiss tightens grid discipline.',
        },
        {
          directionId: 'VDIR-DATA-DENSE',
          blendRationale:
            'Supports enterprise reporting consoles inside a consistent corporate shell.',
          balanceRule: 'Corporate frames navigation/forms; Data-dense handles analytical grids.',
        },
      ],
      contextualExceptions: [
        'Standard uniform comparison grids are appropriate for legitimate pricing tiers or plan feature matrices.',
      ],
      commonMisuses: [
        'Generic blue gradient hero with "Supercharge your workflow" copy.',
        'Overusing floating pill badges and identical 3-column icon cards across unrelated sections.',
        'Fabricated client logos or fake compliance seals.',
      ],
    },
    antiGenericGuidance: {
      antiPatternIds: ['ANTI-CNT-001', 'ANTI-CNT-002', 'ANTI-COM-003', 'ANTI-COL-004'],
      designDirectives: [
        'Replace generic icon-and-blurb decks with real product demonstrations, concrete outcomes, and plain prose.',
        'Use distinct layouts matched to content role (tabular pricing, ruled FAQ, split UI preview).',
      ],
      contextualAllowances: [
        'Uniform structured card rows are acceptable when displaying genuinely parallel items like offices, team bios, or plan tiers.',
      ],
    },
    evaluationCriteria: [
      {
        id: 'VEVAL-CRP-01',
        metric: 'AccessibleFormAndErrorFlow',
        target:
          'Persistent labels, inline aria-describedby errors, and top-level error summary on multi-field forms',
        epistemicTier: 'NORMATIVE_STANDARD',
        verificationMethod: 'AUTOMATED_BROWSER',
      },
      {
        id: 'VEVAL-CRP-02',
        metric: 'TruthfulContentAudit',
        target: 'Zero fabricated testimonials, compliance badges, or placeholder superlatives',
        epistemicTier: 'EVIDENCE_SUPPORTED_HEURISTIC',
        verificationMethod: 'HUMAN_REVIEW',
      },
      {
        id: 'VEVAL-CRP-03',
        metric: 'SemanticColorIntegrity',
        target: 'Status indicators pair text/icon cues with consistent semantic hues',
        epistemicTier: 'NORMATIVE_STANDARD',
        verificationMethod: 'AUTOMATED_STATIC',
      },
    ],
    positivePatternIds: ['PATT-ADM-001', 'PATT-ENT-001', 'PATT-MKT-001'],
    evidence: [
      { evidenceId: 'EVID-SYS-004', relevance: 'GOV.UK error messaging & form clarity.' },
      { evidenceId: 'EVID-A11Y-001', relevance: 'Protects body copy and policy contrast.' },
      { evidenceId: 'EVID-DOM-003', relevance: 'Modal focus trap/escape/restore compliance.' },
      { evidenceId: 'EVID-DOM-004', relevance: 'Avoids generic ad-like banner blindness.' },
    ],
    claims: [
      {
        statement:
          'Dialogs must trap focus, dismiss via Escape, and restore focus to their trigger.',
        epistemicTier: 'NORMATIVE_STANDARD',
        confidence: 'HIGH',
        evidenceIds: ['EVID-DOM-003'],
      },
      {
        statement:
          'Plain-language inline errors plus top error summaries significantly improve form completion.',
        epistemicTier: 'EVIDENCE_SUPPORTED_HEURISTIC',
        confidence: 'HIGH',
        evidenceIds: ['EVID-SYS-004'],
      },
      {
        statement:
          'Moderate 6–8px corner radius and subtle elevation convey dependability in B2B software.',
        epistemicTier: 'CONTEXTUAL_CONVENTION',
        confidence: 'MEDIUM',
        evidenceIds: [],
      },
      {
        statement:
          'Selecting navy vs forest green vs slate charcoal as brand primary is subjective.',
        epistemicTier: 'SUBJECTIVE_PREFERENCE',
        confidence: 'HIGH',
        evidenceIds: [],
      },
    ],
    dimensions: {
      informationDensity: 3,
      whitespaceRatio: 3,
      typographicContrast: 2,
      structuralRigidity: 4,
      colorChroma: 2,
      surfaceElevation: 2,
      motionExpressiveness: 2,
      cornerGeometry: 3,
      ornamentation: 2,
      contentScannabilityFocus: 'TASK_EXECUTION',
    },
    brownfieldCompatibility: {
      identityPreservationRule:
        'Preserve existing corporate brand tokens, logo spacing, and approved accessibility patterns during incremental upgrades.',
      safeTokenAdjustments: [
        'Accessible status/error summary tokens',
        'Consistent spacing rhythm on form groups',
      ],
      requiresExplicitApproval: [
        'Changing corporate brand palette or primary typeface',
        'Altering regulated legal/compliance disclosures',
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
    id: 'VDIR-LUXURY',
    slug: 'luxury',
    name: 'Luxury',
    version: '1.0.0',
    status: 'CANONICAL',
    coreArchetype:
      'Refined, restrained visual language driven by disciplined pacing, tactile photography, intentional typography, and effortless composure.',
    philosophy: {
      designPhilosophy:
        'Confidence through restraint: communicates craft, provenance, and exclusivity through material photography, calibrated proportion, and unhurried clarity — never loud gimmicks.',
      definingCharacteristics: [
        'Uncrowded pacing giving hero artifacts and authentic photography room to breathe',
        'Expressive, refined typography with disciplined tracking and clear legibility',
        'Tonal, nuanced neutrals tailored to the material world of the product (stone, linen, alabaster, obsidian, cedar, etc.)',
        'Effortless, friction-free checkout/inquiry details preserving crystal-clear pricing and availability',
      ],
      emotionalImpact: ['Refined', 'Composed', 'Tactile', 'Unrushed'],
      antiStereotypes: [
        'Luxury does NOT always require black backgrounds, metallic gold accents, or ultra-thin unreadable serif italics.',
        'Warm daylight alabaster, mineral stone, deep espresso, or architectural monochrome can feel far more elevated than cliché black-and-gold templates.',
      ],
    },
    applicability: {
      suitableProductCategories: ['ecommerce', 'portfolio', 'business-website', 'editorial'],
      cautionedProductCategories: ['consumer-applications', 'fintech'],
      unsuitableProductCategories: [
        'dashboards',
        'administration',
        'developer-tools',
        'healthcare',
      ],
      targetAudiences: [
        'Discerning shoppers evaluating craft, provenance, and materials',
        'High-consideration service or atelier clients',
      ],
      businessGoals: [
        'Elevate perceived craft and product authenticity',
        'Guide considered discovery and confident high-value inquiries/orders',
      ],
      engagementModes: ['NEW_PROJECT', 'REDESIGN', 'EXISTING_IMPROVEMENT'],
      contextualLimitations: [
        'Over-sparse luxury pacing slows high-volume SKU comparison and repetitive operational tasks.',
        'Relies heavily on authentic high-resolution photography; weak imagery immediately undermines perceived craft.',
      ],
    },
    composition: {
      hierarchyStrategy:
        'Present one exquisite focal subject per band supported by crisp understated details and clear action links.',
      gridSystem:
        'Generous asymmetric 12-column gallery grid supporting alternating tall plates and quiet copy blocks.',
      alignmentDiscipline:
        'Deliberate optical balance and symmetrical calm on product/detail showcases.',
      whitespaceStrategy:
        'Expansive deliberate breathing room framing authentic artifacts cleanly.',
      densityGuidance:
        'Low gallery density; shift to clean structured density inside checkout/sizing drawers.',
      layoutPatterns: [
        'Full-bleed editorial product plate paired with understated sticky detail panel',
        'Curated story-and-craftsmanship progression with material close-ups',
        'Focused minimalist bag/inquiry drawer keeping totals unmistakably legible',
      ],
      responsiveAdaptation: [
        'Preserve sharp high-res aspect ratios and thumb-friendly sticky purchase/inquiry bar on mobile.',
        'Keep generous vertical rhythm without forcing excessive empty scroll screens on phones.',
      ],
    },
    typography: {
      strategy:
        'Balanced interplay between expressive display poise and effortlessly legible utility copy.',
      pairingPrinciples: [
        'Pair a distinctive high-craft display face (refined serif or architectural sans) with a calm legible neutral sans for prices, labels, and checkout.',
        'Never sacrifice legibility of sizing, shipping, or return terms to stylized letter-spacing.',
      ],
      scaleApproach:
        'Poised contrast (1.25–1.5 display jump) keeping micro-labels >= 12–13px with safe contrast.',
      measureGuidance: '40–65ch for brand stories and craftsmanship notes.',
      numeralTreatment:
        'Tabular lining numerals inside price summaries, cart totals, and sizing charts.',
      antiPatterns: [
        'Hairline 10px tracked-out uppercase labels failing contrast and legibility',
        'Using decorative script fonts on checkout forms or error states',
      ],
    },
    color: {
      strategy:
        'Material-inspired tonal neutrals calibrated in OKLCH so light and dark luxury editions stay harmonious and high-contrast.',
      themeCompatibility: ['LIGHT', 'DARK', 'DUAL'],
      contrastFloor:
        'WCAG 2.2 AA 4.5:1 text even on champagne, stone, or charcoal muted labels — never compromise readability for mood.',
      accentDiscipline:
        'Zero loud multi-color accents; let authentic photography and natural tonal shifts carry richness.',
      semanticColorRules: [
        'Reserve clear readable states for out-of-stock, validation errors, and confirmation notices.',
        'Ensure muted neutral tints never lower subtle link or price cues below 4.5:1 contrast.',
      ],
      paletteModes: [
        'Warm daylight stone/linen/alabaster light edition with deep ink',
        'Deep charcoal/obsidian/espresso dark edition avoiding harsh pure #000000 glare',
      ],
    },
    imageryAndTexture: {
      imageryStrategy:
        'Authentic studio, material-detail, and natural-light photography is foundational — never low-grade stock or artificial filler.',
      iconographyStyle: 'Delicate uniform hairline icons (1–1.25px stroke) kept understated.',
      visualTexture:
        'Organic photographic texture and subtle tonal planes rather than synthetic glassmorphism.',
      mediaConstraints: [
        'Flag missing authentic photography explicitly as REQUIRED_BUT_MISSING rather than fabricating visuals.',
      ],
    },
    surfacesAndGeometry: {
      componentGeometry:
        'Poised architectural planes framed by subtle tonal shifts and restrained hairline details.',
      borderTreatment:
        'Delicate 1px low-glare hairline rules (while keeping active inputs >= 3:1 contrast).',
      elevationStyle: 'SUBTLE',
      surfaceHierarchy:
        'Gallery ground, soft tonal secondary panel, refined flat slide-over drawer.',
      cornerRadiusStrategy:
        'Refined 0–4px corners for architectural poise (subtle pill acceptable exclusively for discreet variant chips if brand-aligned).',
    },
    interactionAndMotion: {
      interactionStyle:
        'Unrushed, silky, composed feedback honoring tactile craft — never jittery or frantic.',
      feedbackPatterns: [
        'Smooth image crossfade when toggling product swatches or galleries',
        'Understated sticky purchase bar transitioning crisply as user scrolls detail plates',
      ],
      motionPhilosophy:
        'Poised deceleration without sluggish blocking (never force users to wait >350ms to click Add to Bag).',
      timingGuidance:
        '180–260ms micro-transitions; 280–350ms decelerate easing for drawers/gallery fades.',
      reducedMotionBehavior:
        'Disable parallax and crossfade zoom transforms when prefers-reduced-motion: reduce is active.',
      keyboardAndFocusStandards: [
        'Subtle yet clearly visible >= 3:1 :focus-visible outline matching surface polarity.',
        'Accessible swatch selectors exposing selected state via aria-checked/aria-pressed and visible text.',
      ],
    },
    accessibilityAndUsability: {
      normativeFloors: BASE_NORMATIVE_FLOORS,
      aestheticConflictGuardrails: [
        'Never sacrifice checkout clarity, visible form labels, or 4.5:1 price/shipping contrast for exclusivity.',
        'Avoid hover-only product pricing or variant labels inaccessible on touch devices.',
      ],
      usabilityConstraints: [
        'Expose clear stock, lead-time, and return policies cleanly before purchase commitment.',
        'Keep checkout forms calm, linear, and free of hidden surprise fees or ambiguous navigation.',
      ],
      cognitiveLoadNotes:
        'Sparse gallery views lower cognitive noise, provided core purchasing tasks remain effortlessly discoverable.',
    },
    adaptability: {
      variations: [
        'Daylight architectural luxury (warm stone/ivory ground, natural photography)',
        'Nocturnal atelier luxury (soft deep charcoal/slate ground, poised contrast)',
        'Editorial heritage luxury (narrative craftsmanship interleaved with clean commerce)',
      ],
      compatibleHybrids: [
        {
          directionId: 'VDIR-EDITORIAL',
          blendRationale: 'Enriches provenance storytelling with disciplined reading cadence.',
          balanceRule: 'Luxury shapes pacing and plates; Editorial governs prose readability.',
        },
        {
          directionId: 'VDIR-MINIMALIST',
          blendRationale: 'Sharpens functional clarity across checkout, sizing, and account flows.',
          balanceRule: 'Apply Minimalist utility inside transactional drawers and forms.',
        },
      ],
      contextualExceptions: [
        'Checkout/account views should temporarily increase functional density and clarity above gallery pacing.',
      ],
      commonMisuses: [
        'Reflexively painting every "premium" brand black and metallic gold.',
        'Using pale low-contrast taupe text on white stone backgrounds.',
        'Slow 800ms scroll-jacking intros blocking shopping access.',
      ],
    },
    antiGenericGuidance: {
      antiPatternIds: ['ANTI-INT-002', 'ANTI-COL-001', 'ANTI-RSP-004', 'ANTI-CNT-001'],
      designDirectives: [
        'Build elevated character through authentic materials, measured typography, and spacing — never cliché gold gradients.',
        'Keep motion crisp and dismissible rather than sluggish theatrical curtains.',
      ],
      contextualAllowances: [
        'Deep dark tonal surfaces ARE appropriate when matched to a brand’s physical world and calibrated for >= 4.5:1 contrast without #000000 glare.',
      ],
    },
    evaluationCriteria: [
      {
        id: 'VEVAL-LUX-01',
        metric: 'MutedTextContrast',
        target: 'Prices, captions, sizing, and shipping terms meet >= 4.5:1 contrast',
        epistemicTier: 'NORMATIVE_STANDARD',
        verificationMethod: 'AUTOMATED_BROWSER',
      },
      {
        id: 'VEVAL-LUX-02',
        metric: 'MotionResponsiveness',
        target:
          'Utility controls/drawers complete transitions <= 350ms with reduced-motion fallback',
        epistemicTier: 'EVIDENCE_SUPPORTED_HEURISTIC',
        verificationMethod: 'AUTOMATED_STATIC',
      },
      {
        id: 'VEVAL-LUX-03',
        metric: 'TouchAndHoverParity',
        target: 'Prices, swatch names, and actions visible without desktop hover',
        epistemicTier: 'EVIDENCE_SUPPORTED_HEURISTIC',
        verificationMethod: 'HUMAN_REVIEW',
      },
    ],
    positivePatternIds: ['PATT-ECM-001', 'PATT-EDT-001'],
    evidence: [
      {
        evidenceId: 'EVID-COL-001',
        relevance: 'OKLCH preserves perceptual lightness elegance across tonal neutrals.',
      },
      { evidenceId: 'EVID-A11Y-001', relevance: 'Guards against low-contrast muted luxury copy.' },
      { evidenceId: 'EVID-SYS-006', relevance: 'Caps utility transitions cleanly under 350ms.' },
      { evidenceId: 'EVID-TYP-002', relevance: 'Calibrates display vs caption leading properly.' },
    ],
    claims: [
      {
        statement: 'Pricing, policy, and swatch labels must satisfy >= 4.5:1 WCAG 2.2 AA contrast.',
        epistemicTier: 'NORMATIVE_STANDARD',
        confidence: 'HIGH',
        evidenceIds: ['EVID-A11Y-001'],
      },
      {
        statement:
          'Perceptually uniform OKLCH ramps keep light and dark tonal palettes consistent.',
        epistemicTier: 'EVIDENCE_SUPPORTED_HEURISTIC',
        confidence: 'HIGH',
        evidenceIds: ['EVID-COL-001'],
      },
      {
        statement:
          'Gallery-style breathing room elevates perception for low-SKU high-consideration goods.',
        epistemicTier: 'CONTEXTUAL_CONVENTION',
        confidence: 'MEDIUM',
        evidenceIds: ['EVID-HCI-003'],
      },
      {
        statement:
          'Choosing warm alabaster stone vs deep espresso charcoal is a brand preference, never a mandatory black-and-gold formula.',
        epistemicTier: 'SUBJECTIVE_PREFERENCE',
        confidence: 'HIGH',
        evidenceIds: [],
      },
    ],
    dimensions: {
      informationDensity: 1,
      whitespaceRatio: 5,
      typographicContrast: 4,
      structuralRigidity: 3,
      colorChroma: 1,
      surfaceElevation: 2,
      motionExpressiveness: 3,
      cornerGeometry: 2,
      ornamentation: 3,
      contentScannabilityFocus: 'BRAND_EXPRESSION',
    },
    brownfieldCompatibility: {
      identityPreservationRule:
        'Honor existing photography, heritage palette, and font licensing; never overwrite a daylight luxury identity with dark mode unless instructed.',
      safeTokenAdjustments: [
        'OKLCH calibration of muted secondary text to pass >= 4.5:1',
        'Responsive sticky buy-bar ergonomically sized for mobile touch',
      ],
      requiresExplicitApproval: [
        'Switching light-mode storefront to dark mode',
        'Replacing licensed brand display typography',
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
    id: 'VDIR-TECHNICAL',
    slug: 'technical',
    name: 'Technical',
    version: '1.0.0',
    status: 'CANONICAL',
    coreArchetype:
      'Precision-oriented engineering language emphasizing structured syntax clarity, keyboard-first efficiency, sharp status signals, and high information fidelity.',
    philosophy: {
      designPhilosophy:
        'Respects technical users’ time and cognitive bandwidth: exposes exact identifiers, diffs, logs, API contracts, and keyboard affordances cleanly in either light or dark surfaces.',
      definingCharacteristics: [
        'Crisp monospace accents for code, CLI commands, hashes, versions, and API payloads',
        'Structured multi-pane workspaces (navigation tree, main viewport, inspector/diff split)',
        'Keyboard-first command affordances with visible keycap hints and instant feedback',
        'Calm, high-contrast syntax/status palettes free of decorative fluff',
      ],
      emotionalImpact: ['Precise', 'Capable', 'Transparent', 'Efficient'],
      antiStereotypes: [
        'Technical does NOT require dark mode, glowing cyan borders, or matrix-green hacker aesthetics — crisp light-mode engineering docs and consoles are equally canonical.',
        'Avoid hiding useful documentation behind glossy landing-page marketing hero animations.',
      ],
    },
    applicability: {
      suitableProductCategories: [
        'developer-tools',
        'dashboards',
        'administration',
        'enterprise-saas',
        'education',
      ],
      cautionedProductCategories: ['fintech', 'business-website', 'portfolio', 'ecommerce'],
      unsuitableProductCategories: [],
      targetAudiences: [
        'Software engineers, SREs, and platform operators',
        'API integrators and technical architects',
      ],
      businessGoals: [
        'Accelerate documentation lookup, debugging, and configuration workflows',
        'Minimize operator mistakes with exact diffing and honest status feedback',
      ],
      engagementModes: ['NEW_PROJECT', 'EXISTING_IMPROVEMENT', 'REDESIGN', 'FEATURE_ADDITION'],
      contextualLimitations: [
        'Unadapted monospace density overwhelms non-technical consumers on broad onboarding flows.',
        'Complex multi-pane workspaces require progressive collapse to remain usable on compact mobile screens.',
      ],
    },
    composition: {
      hierarchyStrategy:
        'Anchor orientation with persistent sidebar/breadcrumb path, clear command search, and crisp content panes.',
      gridSystem:
        'Structured shell grid (fixed/collapsible rail + flexible workspace + optional right inspector).',
      alignmentDiscipline:
        'Exact vertical alignment on key/value pairs, diffs, flags, and code blocks.',
      whitespaceStrategy:
        'Compact purposeful spacing maximizing useful visible context while separating distinct code/API blocks clearly.',
      densityGuidance:
        'Medium-high density tailored for precision lookup and side-by-side inspection.',
      layoutPatterns: [
        'Three-column docs layout (tree nav, readable guide, on-page heading index)',
        'Side-by-side AST/code diff split with line numbers and clear status badges',
        'Command-palette quick jump paired with filterable structured log table',
      ],
      responsiveAdaptation: [
        'Wrap long code snippets inside horizontal-scroll containers with copy button (zero document overflow).',
        'Collapse side-by-side diffs into unified diff mode cleanly on narrow viewports.',
      ],
    },
    typography: {
      strategy:
        'Clear pairing of high-legibility neo-grotesque UI type with crisp ligature-optional monospace for code and identifiers.',
      pairingPrinciples: [
        'UI labels, headings, and prose in neutral sans-serif; commands, schemas, IDs, and code in distinct monospace.',
        'Keep code font-size optically balanced to adjacent body copy (typically 0.9–0.95em).',
      ],
      scaleApproach:
        'Compact utility scale (1.125–1.2) keeping workspace headings tight and scannable.',
      measureGuidance:
        'Prose guides 55–75ch; code panes allow scrollable wider width without wrapping identifiers.',
      numeralTreatment:
        'Tabular lining numerals strictly for line numbers, timestamps, latencies, and byte counts.',
      antiPatterns: [
        'Setting long explanatory prose paragraphs entirely in monospace',
        'Truncating hashes, paths, or error codes destructively without copy/expand access',
      ],
    },
    color: {
      strategy:
        'First-class light AND dark neutral surface pairs with perceptually balanced OKLCH syntax/status accents.',
      themeCompatibility: ['LIGHT', 'DARK', 'DUAL', 'SYSTEM'],
      contrastFloor:
        'WCAG 2.2 AA 4.5:1 across UI copy, comments inside code blocks (common failure!), and status labels.',
      accentDiscipline:
        'Semantic status hues (pass, warn, error, diff add/remove) kept distinct from neutral UI accents.',
      semanticColorRules: [
        'Diff added/removed lines pair color tint with +/- markers and ARIA cues (never red/green alone).',
        'Syntax highlighting comments and tokens must remain legible in both light and dark editions.',
      ],
      paletteModes: [
        'Crisp technical light mode (off-white canvas, slate rails, calibrated ink syntax)',
        'Soft low-glare dark IDE mode (slate/graphite ground, never pure #000000)',
      ],
    },
    imageryAndTexture: {
      imageryStrategy:
        'Authentic architecture diagrams (Mermaid/SVG), real terminal/UI output, and diff previews over stock photography.',
      iconographyStyle:
        'Sharp 1.5px monoline technical icons consistent across tree nodes and toolbars.',
      visualTexture: 'Clean flat utilitarian planes differentiated by crisp 1px borders.',
      mediaConstraints: ['Never ship decorative glowing orbs or fake AI terminal screenshots.'],
    },
    surfacesAndGeometry: {
      componentGeometry:
        'Compact crisp controls optimized for keyboard scanning and rapid targeting.',
      borderTreatment:
        '1px crisp neutral borders framing panes, code blocks, and inline kbd badges.',
      elevationStyle: 'SUBTLE',
      surfaceHierarchy:
        'Shell rail, primary canvas, inset code/log plane, subtle elevated command palette.',
      cornerRadiusStrategy: 'Crisp tight radius (4–6px) on controls and code containers.',
    },
    interactionAndMotion: {
      interactionStyle:
        'Instantaneous keyboard-first responsiveness with optimistic low-risk toggles and deterministic rollback.',
      feedbackPatterns: [
        'Copy-to-clipboard confirmation state with aria-live feedback',
        'Keyboard shortcut hints matching real bindings',
        'Explicit loading/empty/error states showing actionable command/retry output',
      ],
      motionPhilosophy: 'Zero decorative delay — utility tools feel instant.',
      timingGuidance: '60–120ms hover/focus/tab transitions; <= 180ms palette/drawer reveal.',
      reducedMotionBehavior:
        'Suppress animated transitions and smooth scroll jumps under prefers-reduced-motion: reduce.',
      keyboardAndFocusStandards: [
        'Consistent arrow/Tab/Escape navigation in tree views, tabs, and command palettes.',
        'Avoid hijacking standard browser shortcuts without clear opt-in.',
      ],
    },
    accessibilityAndUsability: {
      normativeFloors: BASE_NORMATIVE_FLOORS,
      aestheticConflictGuardrails: [
        'Ensure syntax comments, timestamps, and disabled flags stay distinguishable and readable.',
        'Never rely on red/green diff color alone for colorblind engineers.',
      ],
      usabilityConstraints: [
        'Provide non-destructive horizontal scrolling inside code blocks (never truncate vital paths/errors silently).',
        'Offer one-click accessible copy feedback with clear aria-live status announcements.',
      ],
      cognitiveLoadNotes:
        'Progressive disclosure (collapsible request bodies, tabs) prevents API reference walls from overwhelming working memory.',
    },
    adaptability: {
      variations: [
        'Light-mode technical documentation portal (clarity-first reading)',
        'Dual-theme IDE / diagnostics console (precision workspace)',
      ],
      compatibleHybrids: [
        {
          directionId: 'VDIR-MINIMALIST',
          blendRationale:
            'Removes redundant panel borders and badge clutter around developer docs.',
          balanceRule:
            'Minimalist reduces chrome; Technical retains exact identifiers and copy actions.',
        },
        {
          directionId: 'VDIR-DATA-DENSE',
          blendRationale: 'Scales telemetry logs, traces, and metrics tables reliably.',
          balanceRule:
            'Use Data-dense rules inside log/trace tables and Technical rules in code/docs panes.',
        },
      ],
      contextualExceptions: [
        'Inline keyboard shortcut badges and diff markers may sit at compact density while maintaining >= 24x24px clickable targets.',
      ],
      commonMisuses: [
        'Defaulting every dev tool to pitch-black neon glowing sci-fi aesthetics.',
        'Truncating critical stack traces or CLI flags with ellipsis.',
        'Setting dim #555 code comments on #1a1a1a dark themes failing contrast.',
      ],
    },
    antiGenericGuidance: {
      antiPatternIds: ['ANTI-COL-003', 'ANTI-RSP-003', 'ANTI-COM-001', 'ANTI-A11Y-001'],
      designDirectives: [
        'Show real runnable syntax, schemas, and structured API examples instead of floating glowing spheres.',
        'Support light mode properly rather than assuming dark mode is universally superior.',
      ],
      contextualAllowances: [
        'Multiple crisp pill badges or keycap indicators ARE justified when indexing exact metadata (HTTP verb, status code, version, keyboard shortcut).',
      ],
    },
    evaluationCriteria: [
      {
        id: 'VEVAL-TEC-01',
        metric: 'SyntaxAndCommentContrast',
        target: 'Code text, comments, and UI metadata >= 4.5:1 in every supported theme',
        epistemicTier: 'NORMATIVE_STANDARD',
        verificationMethod: 'AUTOMATED_BROWSER',
      },
      {
        id: 'VEVAL-TEC-02',
        metric: 'NonDestructiveOverflow',
        target:
          'Long paths/code scroll inside labeled containers without truncation or document overflow',
        epistemicTier: 'EVIDENCE_SUPPORTED_HEURISTIC',
        verificationMethod: 'AUTOMATED_BROWSER',
      },
      {
        id: 'VEVAL-TEC-03',
        metric: 'DiffColorIndependence',
        target: 'Diff and status cues include explicit +/- or text/icon labels alongside color',
        epistemicTier: 'NORMATIVE_STANDARD',
        verificationMethod: 'AUTOMATED_STATIC',
      },
    ],
    positivePatternIds: ['PATT-DEV-001', 'PATT-ADM-001'],
    evidence: [
      { evidenceId: 'EVID-COL-001', relevance: 'Balances light/dark syntax tokens perceptually.' },
      {
        evidenceId: 'EVID-DOM-002',
        relevance: 'Instant optimistic feedback on high-frequency toggles.',
      },
      { evidenceId: 'EVID-A11Y-001', relevance: 'Guards comment and muted metadata contrast.' },
      { evidenceId: 'EVID-DOM-001', relevance: 'Tabular alignment for timestamps, IDs, and logs.' },
    ],
    claims: [
      {
        statement: 'Status and diff indicators must not communicate meaning through color alone.',
        epistemicTier: 'NORMATIVE_STANDARD',
        confidence: 'HIGH',
        evidenceIds: ['EVID-A11Y-001'],
      },
      {
        statement:
          'Perceived <100ms response improves satisfaction on high-frequency developer toggles.',
        epistemicTier: 'EVIDENCE_SUPPORTED_HEURISTIC',
        confidence: 'HIGH',
        evidenceIds: ['EVID-DOM-002'],
      },
      {
        statement:
          'Monospace accents help visually separate identifiers and code from surrounding prose.',
        epistemicTier: 'CONTEXTUAL_CONVENTION',
        confidence: 'HIGH',
        evidenceIds: [],
      },
      {
        statement:
          'Defaulting a technical product to light vs dark mode is a user/brand preference, not a technical requirement.',
        epistemicTier: 'SUBJECTIVE_PREFERENCE',
        confidence: 'HIGH',
        evidenceIds: [],
      },
    ],
    dimensions: {
      informationDensity: 4,
      whitespaceRatio: 2,
      typographicContrast: 2,
      structuralRigidity: 4,
      colorChroma: 2,
      surfaceElevation: 2,
      motionExpressiveness: 1,
      cornerGeometry: 2,
      ornamentation: 1,
      contentScannabilityFocus: 'TASK_EXECUTION',
    },
    brownfieldCompatibility: {
      identityPreservationRule:
        'Preserve existing docs framework theme modes and syntax highlighters unless contrast audits reveal WCAG failures.',
      safeTokenAdjustments: [
        'Raise failing code-comment contrast tokens',
        'Add tabular-nums and overflow-x-auto containers to raw tables/code blocks',
      ],
      requiresExplicitApproval: [
        'Forcing dark mode as default on a light-mode docs site',
        'Replacing established docs navigation architecture',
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
    id: 'VDIR-PLAYFUL',
    slug: 'playful',
    name: 'Playful',
    version: '1.0.0',
    status: 'CANONICAL',
    coreArchetype:
      'Warm, expressive, encouraging visual language using friendly geometry, purposeful color accents, and crisp celebratory feedback without sacrificing usability.',
    philosophy: {
      designPhilosophy:
        'Invites exploration, confidence, and joy — particularly for learning, creativity, and everyday consumer workflows — while keeping controls crystal-clear and accessible.',
      definingCharacteristics: [
        'Generous, approachable rounded geometry with clear tactile affordances',
        'Warm, joyful accent color pairings anchored inside calm legible surfaces',
        'Encouraging, plain-language microcopy and expressive original illustration',
        'Crisp playful micro-interactions that respect reduced-motion preferences',
      ],
      emotionalImpact: ['Welcoming', 'Energetic', 'Encouraging', 'Human'],
      antiStereotypes: [
        'Playful does NOT mean childish chaos, rainbow neon text on white, dizzying bounces, or patronizing slang in error messages.',
        'Playful surfaces can still feel refined and calm when color energy is anchored deliberately inside accessible neutrals.',
      ],
    },
    applicability: {
      suitableProductCategories: ['education', 'consumer-applications', 'community', 'ecommerce'],
      cautionedProductCategories: ['business-website', 'portfolio', 'editorial'],
      unsuitableProductCategories: ['fintech', 'healthcare', 'administration'],
      targetAudiences: [
        'Learners, students, and everyday consumers',
        'Hobby communities and creative consumer tool users',
      ],
      businessGoals: [
        'Lower intimidation and boost onboarding engagement',
        'Encourage habit formation, discovery, and positive feedback loops',
      ],
      engagementModes: ['NEW_PROJECT', 'REDESIGN', 'FEATURE_ADDITION'],
      contextualLimitations: [
        'Inappropriate for serious clinical triage, regulated financial auditing, or error-sensitive administrative compliance.',
        'Excessive visual playfulness erodes trust quickly during payment failures or account recovery flows.',
      ],
    },
    composition: {
      hierarchyStrategy:
        'Chunked, approachable visual milestones guide users step-by-step with one cheerful focal highlight per screen.',
      gridSystem:
        'Flexible fluid grid allowing gentle rhythmic variation and inviting feature cards.',
      alignmentDiscipline:
        'Maintain clear shared baselines on interactive controls even when surrounding illustrations break frame lightly.',
      whitespaceStrategy:
        'Balanced open breathing room preventing colorful elements from colliding visually.',
      densityGuidance: 'Moderate-to-comfortable density keeping tasks approachable and bite-sized.',
      layoutPatterns: [
        'Stepped progressive lesson/onboarding track with visual progress feedback',
        'Tactile rounded category chips and inviting empty-state illustrations',
        'Warm split discovery band keeping core action buttons obvious',
      ],
      responsiveAdaptation: [
        'Thumb-zone friendly 44px+ primary touch controls and bottom action sheets on mobile.',
        'Scale decorative spot illustrations down cleanly so text stays above the fold.',
      ],
    },
    typography: {
      strategy:
        'Friendly rounded or humanist sans-serif pairings delivering warmth without compromising clarity.',
      pairingPrinciples: [
        'Pair a characterful display face with an exceptionally legible friendly sans for reading and forms.',
        'Avoid novelty comic/script fonts on long copy, numeric tables, or error messages.',
      ],
      scaleApproach: 'Expressive friendly jumps (1.25–1.333) with buoyant line height on headings.',
      measureGuidance: '45–65ch for instructions, quiz prompts, and onboarding guidance.',
      numeralTreatment:
        'Clear friendly figures; tabular numerals on scores, streak counters, and prices.',
      antiPatterns: [
        'Illegible novelty fonts inside form fields and buttons',
        'Sarcastic or dismissive copy inside validation errors',
      ],
    },
    color: {
      strategy:
        'Warm joyful accents balanced intentionally against calm high-contrast neutral grounds using OKLCH chroma control.',
      themeCompatibility: ['LIGHT', 'DARK', 'DUAL'],
      contrastFloor:
        'WCAG 2.2 AA 4.5:1 text even on pastel cards, vibrant CTA buttons, and playful badges.',
      accentDiscipline:
        '1 primary joyful hue + up to 2 curated companion hues anchored on calm off-white/warm neutral grounds.',
      semanticColorRules: [
        'Never invert semantic error/warning clarity with ambiguous pastel pinks or oranges.',
        'Avoid rainbow gradients across functional button labels.',
      ],
      paletteModes: [
        'Warm cream/ivory/soft neutral ground with curated energetic spot accents',
        'Friendly deep indigo/plum/charcoal dark mode with high-contrast bright accents',
      ],
    },
    imageryAndTexture: {
      imageryStrategy:
        'Original approachable illustration, crisp photography of real people/products, and tactile spot visuals.',
      iconographyStyle: 'Friendly rounded-cap stroke or duotone icons paired with clear text.',
      visualTexture:
        'Gentle tactile warmth via soft elevation, layered accents, and playful shapes — zero clutter.',
      mediaConstraints: [
        'Ensure decorative illustrations carry alt="" and never block focus/clicks.',
      ],
    },
    surfacesAndGeometry: {
      componentGeometry:
        'Generous tactile rounding inviting tap interaction with unmistakable button affordance.',
      borderTreatment:
        'Clean soft 1–2px accent/neutral outlines giving buttons and active cards tactile pop.',
      elevationStyle: 'LAYERED',
      surfaceHierarchy:
        'Warm neutral canvas, crisp lifted card surfaces, friendly bottom sheets/toasts.',
      cornerRadiusStrategy:
        'Generous rounded radius (12–20px cards, full pill for discrete filter chips/tags where helpful).',
    },
    interactionAndMotion: {
      interactionStyle:
        'Encouraging, responsive micro-interactions providing satisfying completion cues without slowing tasks.',
      feedbackPatterns: [
        'Brief celebratory feedback upon milestone/quiz completion',
        'Friendly actionable empty states inviting the first step',
      ],
      motionPhilosophy:
        'Lively yet brief — crisp springy micro-feedback strictly under 350ms on interactive widgets.',
      timingGuidance: '120–180ms tap/hover; 200–320ms decelerate/gentle-spring completion cues.',
      reducedMotionBehavior:
        'Swap bouncy/scale celebrations for crisp static badge + text/aria-live confirmation under prefers-reduced-motion: reduce.',
      keyboardAndFocusStandards: [
        'Bold clearly distinguishable :focus-visible ring around rounded cards and pills.',
        'Ensure custom interactive cards expose native button/link semantics.',
      ],
    },
    accessibilityAndUsability: {
      normativeFloors: BASE_NORMATIVE_FLOORS,
      aestheticConflictGuardrails: [
        'Vibrant pastel buttons often fail 4.5:1 with white text — verify exact contrast or switch text ink dark.',
        'Limit continuous animated mascots/confetti that distract cognitive/vestibular users.',
      ],
      usabilityConstraints: [
        'Keep serious account/destructive actions calm, clear, and safeguarded with explicit confirmation.',
        'Ensure encouraging gamification never blocks core task access or forces unskippable animations.',
      ],
      cognitiveLoadNotes:
        'Playful accents help chunking when limited to 2–3 functional roles; excess color overwhelms working memory.',
    },
    adaptability: {
      variations: [
        'Education/learning playful (step-by-step chunking, encouraging explanations)',
        'Everyday consumer playful (warm tactile cards, thumb-zone controls)',
      ],
      compatibleHybrids: [
        {
          directionId: 'VDIR-CONSUMER-FRIENDLY',
          blendRationale:
            'Calms high energy into everyday accessible shopping/lifestyle usability.',
          balanceRule: 'Consumer-friendly anchors flows; Playful adds warmth and delight.',
        },
        {
          directionId: 'VDIR-EDITORIAL',
          blendRationale: 'Pairs friendly storytelling illustration with clean readable prose.',
          balanceRule:
            'Editorial keeps prose calm while Playful animates callouts and empty states.',
        },
      ],
      contextualExceptions: [
        'Full pill rounding and brief spring celebrations ARE appropriate on discrete learning milestones and consumer chips when accessible.',
      ],
      commonMisuses: [
        'Putting white text on pastel yellow/mint buttons failing contrast.',
        'Bouncing modal popups taking 600ms+ to open.',
        'Patronizing error jokes when a user loses work.',
      ],
    },
    antiGenericGuidance: {
      antiPatternIds: ['ANTI-COL-002', 'ANTI-INT-002', 'ANTI-COM-002', 'ANTI-CNT-004'],
      designDirectives: [
        'Channel playfulness through original illustrations, honest friendly copy, and restrained accent pairs — never tacky rainbow text gradients.',
        'Keep pill rounding purposeful on discrete controls rather than every multi-line container.',
      ],
      contextualAllowances: [
        'Expressive rounded geometry and cheerful accent saturation are intentional here when contrast and motion caps are respected.',
      ],
    },
    evaluationCriteria: [
      {
        id: 'VEVAL-PLY-01',
        metric: 'PastelAndButtonContrast',
        target: 'White or dark ink on every vibrant/pastel CTA and chip meets >= 4.5:1',
        epistemicTier: 'NORMATIVE_STANDARD',
        verificationMethod: 'AUTOMATED_BROWSER',
      },
      {
        id: 'VEVAL-PLY-02',
        metric: 'ReducedMotionCelebration',
        target:
          'Celebrations fall back cleanly to static accessible state under prefers-reduced-motion (WCAG 2.3.3 AAA / Fluent 2 guidance)',
        epistemicTier: 'EVIDENCE_SUPPORTED_HEURISTIC',
        verificationMethod: 'AUTOMATED_BROWSER',
      },
      {
        id: 'VEVAL-PLY-03',
        metric: 'ColorRoleRestraint',
        target:
          'Energetic accent hues stay bounded (1 primary + <= 2 companion hues) on calm grounds',
        epistemicTier: 'CONTEXTUAL_CONVENTION',
        verificationMethod: 'HUMAN_REVIEW',
      },
    ],
    positivePatternIds: ['PATT-EDU-001', 'PATT-CON-001'],
    evidence: [
      {
        evidenceId: 'EVID-A11Y-001',
        relevance: 'Guards contrast on pastel buttons and vibrant chips.',
      },
      {
        evidenceId: 'EVID-SYS-003',
        relevance: '44x44px touch comfort for consumer/mobile learning.',
      },
      { evidenceId: 'EVID-SYS-005', relevance: 'Warm actionable empty states guide first steps.' },
      { evidenceId: 'EVID-COL-001', relevance: 'OKLCH keeps energetic accents contrast-balanced.' },
      {
        evidenceId: 'EVID-SYS-006',
        relevance: 'Caps playful feedback animations crisply and honors reduced-motion.',
      },
    ],
    claims: [
      {
        statement:
          'Vibrant pastel buttons, badges, and text labels must meet WCAG 2.2 AA contrast thresholds (>= 4.5:1 normal text).',
        epistemicTier: 'NORMATIVE_STANDARD',
        confidence: 'HIGH',
        evidenceIds: ['EVID-A11Y-001'],
      },
      {
        statement:
          '44x44px minimum touch targets reduce tap errors on mobile playful apps; decorative motion should degrade cleanly on prefers-reduced-motion (WCAG 2.3.3 AAA / Fluent 2 guidance).',
        epistemicTier: 'EVIDENCE_SUPPORTED_HEURISTIC',
        confidence: 'HIGH',
        evidenceIds: ['EVID-SYS-003', 'EVID-SYS-006'],
      },
      {
        statement:
          'Rounded 12–20px geometry communicates warmth and approachability in consumer/edtech contexts.',
        epistemicTier: 'CONTEXTUAL_CONVENTION',
        confidence: 'MEDIUM',
        evidenceIds: [],
      },
      {
        statement: 'Selecting coral/teal vs marigold/cobalt accents is a subjective brand choice.',
        epistemicTier: 'SUBJECTIVE_PREFERENCE',
        confidence: 'HIGH',
        evidenceIds: [],
      },
    ],
    dimensions: {
      informationDensity: 3,
      whitespaceRatio: 3,
      typographicContrast: 3,
      structuralRigidity: 2,
      colorChroma: 5,
      surfaceElevation: 3,
      motionExpressiveness: 4,
      cornerGeometry: 5,
      ornamentation: 4,
      contentScannabilityFocus: 'DISCOVERY_EXPLORATION',
    },
    brownfieldCompatibility: {
      identityPreservationRule:
        'Introduce approachable illustrations or empty-state warmth gently without breaking an existing calm product’s palette or tone.',
      safeTokenAdjustments: [
        '44x44px mobile touch hit padding on primary actions',
        'Actionable empty-state copy and spacing',
      ],
      requiresExplicitApproval: [
        'Replacing neutral corporate palette with high-chroma colors',
        'Adding celebratory animation libraries or heavy rounded geometry globally',
      ],
    },
    provenance: {
      source: 'UIFORGE_PHASE_08_1_CANONICAL',
      authoredVersion: '1.0.0',
      lastReviewed: '2026-12-30',
    },
  },
];
