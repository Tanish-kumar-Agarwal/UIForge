import type { VisualDirectionProfile } from '@uiforge/contracts';

const BASE_NORMATIVE_FLOORS = [
  'WCAG 2.2 AA text contrast >= 4.5:1 normal text and >= 3:1 large text (SC 1.4.3).',
  'WCAG 2.2 AA non-text UI component and focus indicator contrast >= 3:1 (SC 1.4.11).',
  'Interactive pointer target size >= 24x24 CSS px (WCAG 2.2 AA SC 2.5.8); 44x44 CSS px recommended for primary coarse-touch actions (SC 2.5.5 AAA / HIG ergonomics).',
  'Keyboard operability (SC 2.1.1) and visible :focus-visible outline (SC 2.4.7) on every interactive control.',
];

/**
 * Canonical Phase 08.1 Visual Direction Group 1:
 * Editorial, Minimalist, Swiss-inspired, Brutalist.
 */
export const EDITORIAL_GROUP_DIRECTIONS: VisualDirectionProfile[] = [
  {
    $schema: 'https://schemas.uiforge.dev/v1/visual-direction-profile.json',
    id: 'VDIR-EDITORIAL',
    slug: 'editorial',
    name: 'Editorial',
    version: '1.0.0',
    status: 'CANONICAL',
    coreArchetype:
      'Reading-first visual language guided by typographic cadence, curated media pacing, and calm structural framing.',
    philosophy: {
      designPhilosophy:
        'Treats the screen like a thoughtfully typeset publication where hierarchy, pacing, and narrative clarity lead before interface chrome.',
      definingCharacteristics: [
        'Strong display-to-body typographic contrast with deliberate vertical rhythm',
        'Bounded reading columns framed by calm negative space rather than boxed cards',
        'Curated media integrated with captions, pull quotes, and clear metadata rules',
        'Low chrome elevation using hairline rules and tonal shifts over drop shadows',
      ],
      emotionalImpact: ['Thoughtful', 'Composed', 'Authoritative', 'Inviting to read'],
      antiStereotypes: [
        'Editorial does not mandate serif headlines paired with cream paper backgrounds; crisp grotesque sans or warm dark reading editions are equally valid.',
        'Avoid defaulting every section into a centered magazine cover hero followed by three identical teaser cards.',
      ],
    },
    applicability: {
      suitableProductCategories: [
        'editorial',
        'portfolio',
        'business-website',
        'education',
        'ecommerce',
      ],
      cautionedProductCategories: ['enterprise-saas', 'consumer-applications', 'healthcare'],
      unsuitableProductCategories: ['dashboards', 'administration', 'fintech'],
      targetAudiences: [
        'Long-form readers and researchers',
        'Prospective clients evaluating narrative case studies',
        'Design-conscious shoppers browsing curated collections',
      ],
      businessGoals: [
        'Deepen reading comprehension and dwell quality',
        'Communicate craft, perspective, and institutional credibility',
        'Guide discovery through structured storytelling',
      ],
      engagementModes: ['NEW_PROJECT', 'REDESIGN', 'EXISTING_IMPROVEMENT', 'FEATURE_ADDITION'],
      contextualLimitations: [
        'Low suitability for high-frequency operational monitoring or dense tabular editing.',
        'Over-dramatic display scales waste above-the-fold space on utilitarian task pages.',
      ],
    },
    composition: {
      hierarchyStrategy:
        'Lead with clear typographic scale, publication metadata, and a single dominant focal point per viewport fold.',
      gridSystem:
        'Asymmetric 12-column publication grid mixing narrow marginalia, 60–68ch reading column, and occasional full-bleed media spans.',
      alignmentDiscipline:
        'Strict left-edge baseline anchor for body prose; deliberate edge breaks reserved for captions, callouts, or lead media.',
      whitespaceStrategy:
        'Generous inter-section cadence separating distinct arguments while keeping related caption/media pairs tightly grouped.',
      densityGuidance:
        'Low-to-moderate density tuned for sustained reading rather than rapid widget scanning.',
      layoutPatterns: [
        'Bounded 65ch reading column with sticky section index on wide viewports',
        'Asymmetric lead story split paired with hairline-ruled archive lists',
        'Alternating full-bleed image plate and calm text column',
      ],
      responsiveAdaptation: [
        'Collapse marginalia and sticky TOC into an inline expandable disclosure above the article on narrow viewports.',
        'Maintain 16px+ comfortable body size and fluid clamp() display titles without clipping.',
      ],
    },
    typography: {
      strategy:
        'Expressive typographic hierarchy carries structural meaning instead of heavy borders or background fills.',
      pairingPrinciples: [
        'Pair a distinct display face (high optical clarity at large size) with a fatigue-free body text face (generous x-height and open counters).',
        'Reserve monospace strictly for metadata indices, publication dates, or code excerpts.',
      ],
      scaleApproach:
        'High modular scale (1.25–1.414 on desktop, compressed fluidly on mobile) with tight display leading (1.08–1.2) and relaxed body leading (1.55–1.7).',
      measureGuidance: 'Constrain single-column prose to 45–75 characters per line (~65ch target).',
      numeralTreatment:
        'Oldstyle or proportional figures inside running prose; tabular figures inside index tables, dates, and pricing.',
      antiPatterns: [
        'Full-bleed paragraphs spanning 120+ characters on widescreen displays',
        'Ultra-thin hairline display weights dropping below readable contrast at mobile sizes',
      ],
    },
    color: {
      strategy:
        'Restrained ink-and-ground foundation where photography and occasional semantic accent marks carry chroma.',
      themeCompatibility: ['LIGHT', 'DARK', 'DUAL', 'SYSTEM'],
      contrastFloor:
        'WCAG 2.2 AA minimum 4.5:1 on body copy and bylines, 3:1 on display headings >= 24px (18.67px bold) and divider icons.',
      accentDiscipline:
        'One disciplined primary accent reserved for links, active section indicators, or primary CTAs — never rainbow decorative washes.',
      semanticColorRules: [
        'Never replace accessible ink contrast with pale grey metadata text.',
        'Keep link underlines or distinct non-color cues clear within running prose.',
      ],
      paletteModes: [
        'Crisp neutral light ground with deep charcoal ink (not mandatory cream)',
        'Soft low-glare dark reading surface (avoid pure #000000 with pure #FFFFFF glare)',
      ],
    },
    imageryAndTexture: {
      imageryStrategy:
        'Authentic, art-directed photography or original editorial illustration cropped intentionally with meaningful captions and aspect ratios.',
      iconographyStyle:
        'Minimal linear icons used sparingly for navigation controls; avoid decorative icons beside every heading.',
      visualTexture:
        'Clean typographic texture created by white space, rules, and photography — subtle grain only as an explicit brand choice.',
      mediaConstraints: [
        'Never fabricate stock claims or AI testimonial portraits.',
        'Prevent layout shift by declaring explicit aspect-ratio containers.',
      ],
    },
    surfacesAndGeometry: {
      componentGeometry:
        'Rectilinear, calm planes anchored by hairline rules and whitespace instead of nested rounded cards.',
      borderTreatment: '1px horizontal and vertical hairline dividers separating entries cleanly.',
      elevationStyle: 'HAIRLINE_RULED',
      surfaceHierarchy:
        'Primary ground, subtle tonal band for callouts/footnotes, and clean flat modal overlays when required.',
      cornerRadiusStrategy:
        'Sharp 0–2px corners on frames and plates by default; small radius optional on functional inputs and pills.',
    },
    interactionAndMotion: {
      interactionStyle:
        'Unobtrusive, respectful transitions supporting reading continuity and quick section jumps.',
      feedbackPatterns: [
        'Subtle underline/ink shift on links and archive rows',
        'Persistent active-section marker in table of contents',
      ],
      motionPhilosophy:
        'Restrained page-turn pacing; motion never interrupts reading or forces users to wait for scrolled prose to fade in.',
      timingGuidance:
        '120–180ms hover/focus states; 200–280ms decelerate transitions on drawers and image lightboxes.',
      reducedMotionBehavior:
        'Disable parallax, scroll-linked reveals, and transform motion when prefers-reduced-motion: reduce is active; keep instant opacity/focus updates.',
      keyboardAndFocusStandards: [
        'Provide a Skip to Content link and logical heading outline (single h1 per page).',
        'High-contrast 2px :focus-visible outline with offset around links, footnotes, and TOC buttons.',
      ],
    },
    accessibilityAndUsability: {
      normativeFloors: BASE_NORMATIVE_FLOORS,
      aestheticConflictGuardrails: [
        'Never lower caption or byline contrast below 4.5:1 to achieve a delicate editorial look.',
        'Do not justify body text without hyphenation control where large rivers harm dyslexic readability.',
      ],
      usabilityConstraints: [
        'Keep primary navigation predictable and persistent regardless of decorative layout breaks.',
        'Ensure footnotes, pull quotes, and captions read logically in DOM/screen-reader order.',
      ],
      cognitiveLoadNotes:
        'Single-column reading flow minimizes visual competition; keep sticky sidebars concise (3–5 section anchors visible without clutter).',
    },
    adaptability: {
      variations: [
        'Long-form journalism & essays (maximum reading measure discipline)',
        'Editorial commerce / lookbook (paired storytelling with clean purchase controls)',
        'Warm dark reading edition (low-glare evening reading surface)',
      ],
      compatibleHybrids: [
        {
          directionId: 'VDIR-SWISS',
          blendRationale:
            'Combines expressive editorial storytelling with disciplined modular grid structure for archive indexes.',
          balanceRule:
            'Keep Editorial typography/measure on reading views and Swiss grid rigor on directory/index sections.',
        },
        {
          directionId: 'VDIR-LUXURY',
          blendRationale:
            'Elevates curated product storytelling with calm pacing and generous imagery frames.',
          balanceRule:
            'Editorial remains primary for clarity; Luxury adds restrained tonal pacing.',
        },
      ],
      contextualExceptions: [
        'Long-form photo essays may intentionally widen media plates beyond 65ch while keeping captions and prose constrained.',
      ],
      commonMisuses: [
        'Using decorative serif body fonts at 12px with cramped line height.',
        'Hiding core product links or purchase controls inside ambiguous prose links.',
        'Applying editorial sparsity to an urgent operational console.',
      ],
    },
    antiGenericGuidance: {
      antiPatternIds: ['ANTI-LAY-001', 'ANTI-TYP-001', 'ANTI-TYP-002', 'ANTI-CNT-001'],
      designDirectives: [
        'Use varied section rhythms (lead plate, ruled list, single-column essay) instead of uniform 3-column card decks.',
        'Replace vague marketing hype with concrete, grounded copy and real metadata.',
      ],
      contextualAllowances: [
        'A uniform archive grid IS appropriate when displaying homogeneous issues or photographic plates with consistent aspect ratios.',
      ],
    },
    evaluationCriteria: [
      {
        id: 'VEVAL-EDT-01',
        metric: 'BodyTextMeasure',
        target: '45–75 characters per line on desktop reading columns',
        epistemicTier: 'EVIDENCE_SUPPORTED_HEURISTIC',
        verificationMethod: 'AUTOMATED_BROWSER',
      },
      {
        id: 'VEVAL-EDT-02',
        metric: 'TextContrastFloor',
        target: 'Body, bylines, and captions >= 4.5:1; large headings >= 3:1',
        epistemicTier: 'NORMATIVE_STANDARD',
        verificationMethod: 'AUTOMATED_BROWSER',
      },
      {
        id: 'VEVAL-EDT-03',
        metric: 'RhythmVariation',
        target:
          'Consecutive content sections avoid identical card-grid templates without justification',
        epistemicTier: 'CONTEXTUAL_CONVENTION',
        verificationMethod: 'HUMAN_REVIEW',
      },
    ],
    positivePatternIds: ['PATT-EDT-001', 'PATT-MKT-001'],
    evidence: [
      {
        evidenceId: 'EVID-TYP-001',
        relevance: 'Governs 45–75ch reading measure.',
      },
      {
        evidenceId: 'EVID-TYP-002',
        relevance: 'Scales line height inversely with measure and font size.',
      },
      {
        evidenceId: 'EVID-A11Y-001',
        relevance: 'Enforces readable contrast on body copy and captions.',
      },
      {
        evidenceId: 'EVID-HCI-001',
        relevance: 'Supports F-pattern text foraging on article indexes.',
      },
    ],
    claims: [
      {
        statement: 'All prose, captions, and bylines must meet WCAG 2.2 AA contrast thresholds.',
        epistemicTier: 'NORMATIVE_STANDARD',
        confidence: 'HIGH',
        evidenceIds: ['EVID-A11Y-001'],
      },
      {
        statement: 'Single-column prose performs best between 45 and 75 characters per line.',
        epistemicTier: 'EVIDENCE_SUPPORTED_HEURISTIC',
        confidence: 'HIGH',
        evidenceIds: ['EVID-TYP-001', 'EVID-TYP-002'],
      },
      {
        statement:
          'Hairline dividers often communicate hierarchy more cleanly than nested card shadows in publication layouts.',
        epistemicTier: 'CONTEXTUAL_CONVENTION',
        confidence: 'MEDIUM',
        evidenceIds: ['EVID-HCI-002'],
      },
      {
        statement:
          'Choosing warm serif vs modern grotesque headlines is a brand expression choice.',
        epistemicTier: 'SUBJECTIVE_PREFERENCE',
        confidence: 'HIGH',
        evidenceIds: [],
      },
    ],
    dimensions: {
      informationDensity: 2,
      whitespaceRatio: 4,
      typographicContrast: 5,
      structuralRigidity: 3,
      colorChroma: 2,
      surfaceElevation: 1,
      motionExpressiveness: 2,
      cornerGeometry: 1,
      ornamentation: 2,
      contentScannabilityFocus: 'READING_IMMERSION',
    },
    brownfieldCompatibility: {
      identityPreservationRule:
        'Adopt editorial measure and hairline hierarchy incrementally without replacing an existing brand font stack unless approved.',
      safeTokenAdjustments: [
        'Prose max-width constraint (65ch) on long-form views',
        'Vertical section spacing tokens aligned to existing scale',
      ],
      requiresExplicitApproval: [
        'Replacing core site typography families',
        'Converting dark/light brand theme mode globally',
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
    id: 'VDIR-MINIMALIST',
    slug: 'minimalist',
    name: 'Minimalist',
    version: '1.0.0',
    status: 'CANONICAL',
    coreArchetype:
      'Signal-focused visual language that strips non-essential chrome while keeping every necessary label, boundary, and state explicit.',
    philosophy: {
      designPhilosophy:
        'Every visual mark must justify its existence by clarifying hierarchy, grouping, or task completion — subtraction in service of comprehension, never emptiness.',
      definingCharacteristics: [
        'High signal-to-noise ratio removing gratuitous gradients, badges, and decorative frames',
        'Crisp spatial grouping via proximity and alignment instead of repetitive box outlines',
        'Restrained monochrome or near-neutral palette with surgical semantic emphasis',
        'Direct, uncluttered primary workflows keeping essential labels permanently visible',
      ],
      emotionalImpact: ['Calm', 'Focused', 'Intentional', 'Effortless'],
      antiStereotypes: [
        'Minimalism does NOT require excessive empty whitespace that pushes critical controls below the fold or hides core actions.',
        'Minimalism never excuses placeholder-only inputs, low-contrast pale grey text, or invisible focus rings.',
      ],
    },
    applicability: {
      suitableProductCategories: [
        'enterprise-saas',
        'developer-tools',
        'portfolio',
        'business-website',
        'editorial',
      ],
      cautionedProductCategories: ['ecommerce', 'community', 'education'],
      unsuitableProductCategories: ['dashboards'],
      targetAudiences: [
        'Focused knowledge workers',
        'Readers and creators preferring low visual noise',
        'Buyers evaluating clarity-oriented products',
      ],
      businessGoals: [
        'Reduce cognitive friction and task completion time',
        'Direct attention cleanly to one primary user action per view',
        'Establish calm product confidence',
      ],
      engagementModes: ['NEW_PROJECT', 'EXISTING_IMPROVEMENT', 'REDESIGN', 'TARGETED_MODIFICATION'],
      contextualLimitations: [
        'Stripping visual grouping cues too aggressively degrades scannability in multi-domain workflows.',
        'Poor fit where users need simultaneous multi-metric monitoring at a glance.',
      ],
    },
    composition: {
      hierarchyStrategy:
        'Establish clear visual priority using disciplined alignment, modest typographic weight contrast, and tight proximity.',
      gridSystem: 'Clean 8px spatial rhythm on a restrained 4–12 column fluid grid.',
      alignmentDiscipline:
        'Obsessive optical alignment sharing strict vertical axes across headers, inputs, and action bars.',
      whitespaceStrategy:
        'Functional negative space calibrated to content density — spacious where calm focus helps, compact inside repeatable lists and toolbars.',
      densityGuidance: 'Low-to-medium functional density without artificial page inflation.',
      layoutPatterns: [
        'Focused single-column workflow or centered task canvas',
        'Clean two-pane master-detail split without heavy card borders',
        'Hairline-aligned settings or profile stacks',
      ],
      responsiveAdaptation: [
        'Preserve generous tap separation and uncrowded stacking on mobile viewports.',
        'Avoid hiding primary actions behind mystery kebab icons on narrow screens.',
      ],
    },
    typography: {
      strategy:
        'One versatile, highly legible typeface family carrying hierarchy through weight, size, and tracking.',
      pairingPrinciples: [
        'Favor a single well-crafted sans-serif family with clear regular/medium/semibold weights over unnecessary pairings.',
        'Add monospace only where code, IDs, or exact aligned values require it.',
      ],
      scaleApproach:
        'Restrained modular scale (1.125–1.25) emphasizing proportion and legibility over dramatic display size.',
      measureGuidance: '45–75ch for prose; compact 30–50ch for focused single-column forms.',
      numeralTreatment:
        'Tabular numerals for aligned settings values, prices, and numeric summaries.',
      antiPatterns: [
        'Using ultra-light weights (100–300) for body copy or micro-labels',
        'Relying on tiny 11px grey captions to look minimal',
      ],
    },
    color: {
      strategy:
        'Achromatic foundation where one primary accent or ink inversion marks active focus and primary intent.',
      themeCompatibility: ['LIGHT', 'DARK', 'DUAL', 'SYSTEM'],
      contrastFloor:
        'WCAG 2.2 AA 4.5:1 text contrast, 3:1 input borders/controls (never invisible #f0f0f0 ghost borders on #ffffff).',
      accentDiscipline:
        'Maximum one primary brand accent plus standard semantic status hues (error/warning/success).',
      semanticColorRules: [
        'Destructive actions retain explicit warning hue + text label.',
        'Never sacrifice focus-ring contrast to preserve a clean surface.',
      ],
      paletteModes: [
        'Light neutral canvas with crisp slate/charcoal text and hairline borders',
        'Calm charcoal dark canvas with clear luminance step differentiation',
      ],
    },
    imageryAndTexture: {
      imageryStrategy:
        'Sparse, high-purpose visuals; omit decorative filler stock images completely when typography and layout suffice.',
      iconographyStyle: 'Crisp single-weight stroke icons paired with visible text labels.',
      visualTexture:
        'Matte flat surfaces with subtle tonal separation; zero decorative mesh blurs.',
      mediaConstraints: [
        'Only render imagery that directly supports user decision-making or portfolio proof.',
      ],
    },
    surfacesAndGeometry: {
      componentGeometry:
        'Clean geometric controls differentiated by subtle tonal shifts and precise spacing.',
      borderTreatment:
        'Minimal 1px neutral borders restricted strictly to interactive inputs and necessary dividers.',
      elevationStyle: 'FLAT',
      surfaceHierarchy: '2–3 distinct surface tiers maximum (canvas, subtle inset, overlay modal).',
      cornerRadiusStrategy:
        'Subtle, consistent radius (4–6px) applied uniformly without excessive pill rounding.',
    },
    interactionAndMotion: {
      interactionStyle:
        'Direct, crisp, predictable interaction states with subtle tonal feedback layers.',
      feedbackPatterns: [
        'Subtle 8–12% state overlay on hover/active controls',
        'Immediate inline confirmation and actionable empty states',
      ],
      motionPhilosophy:
        'Motion should be nearly invisible — fast state clarification without flourish.',
      timingGuidance: '100–150ms micro-interactions; 180–240ms decelerate transitions on overlays.',
      reducedMotionBehavior:
        'Eliminate non-essential sliding/scaling transitions under prefers-reduced-motion: reduce.',
      keyboardAndFocusStandards: [
        'Visible high-contrast focus indicator on every control (never outline: none).',
        'Complete keyboard operability with logical tab order.',
      ],
    },
    accessibilityAndUsability: {
      normativeFloors: BASE_NORMATIVE_FLOORS,
      aestheticConflictGuardrails: [
        'Never remove visible form labels, field borders, or button affordances in pursuit of visual purity.',
        'Do not hide core navigation behind ambiguous unlabelled icons.',
      ],
      usabilityConstraints: [
        'Distinguish interactive controls unambiguously from static labels.',
        'Keep empty states actionable rather than blank white screens.',
      ],
      cognitiveLoadNotes:
        'Directly minimizes extraneous visual load by chunking 3–5 controls per group.',
    },
    adaptability: {
      variations: [
        'Product utility minimalism (tighter task layouts with clear form boundaries)',
        'Gallery/portfolio minimalism (higher breathing room framing authentic work)',
      ],
      compatibleHybrids: [
        {
          directionId: 'VDIR-TECHNICAL',
          blendRationale:
            'Pairs calm clutter-free surfaces with crisp developer-tool density and monospace affordances.',
          balanceRule:
            'Minimalist governs chrome removal; Technical governs information precision.',
        },
        {
          directionId: 'VDIR-SWISS',
          blendRationale: 'Adds mathematical grid rigor to minimalist restraint.',
          balanceRule: 'Keep spacing restrained while adopting strict column alignment.',
        },
      ],
      contextualExceptions: [
        'Utility modals and forms may intentionally use tighter vertical spacing than marketing surfaces.',
      ],
      commonMisuses: [
        'Shipping a blank canvas and calling it minimalist.',
        'Using pale #9ca3af text on white backgrounds failing 4.5:1 contrast.',
        'Replacing real field labels with disappearing placeholders.',
      ],
    },
    antiGenericGuidance: {
      antiPatternIds: ['ANTI-COM-001', 'ANTI-COL-001', 'ANTI-A11Y-003', 'ANTI-INT-001'],
      designDirectives: [
        'Eliminate floating blur blobs, nested cards, and unnecessary pill badges.',
        'Use proximity and alignment before adding another wrapper border.',
      ],
      contextualAllowances: [
        'Subtle elevated surfaces remain valid for floating popovers, command palettes, and modal dialogs that require stacking separation.',
      ],
    },
    evaluationCriteria: [
      {
        id: 'VEVAL-MIN-01',
        metric: 'FormLabelAndControlContrast',
        target: '100% persistent visible labels and >= 3:1 interactive input boundary contrast',
        epistemicTier: 'NORMATIVE_STANDARD',
        verificationMethod: 'AUTOMATED_BROWSER',
      },
      {
        id: 'VEVAL-MIN-02',
        metric: 'SurfaceNestingDepth',
        target: 'Avoid nested bordered cards beyond 2 levels',
        epistemicTier: 'CONTEXTUAL_CONVENTION',
        verificationMethod: 'AUTOMATED_STATIC',
      },
      {
        id: 'VEVAL-MIN-03',
        metric: 'PrimaryActionClarity',
        target: 'One unmistakable primary CTA per focused view fold',
        epistemicTier: 'EVIDENCE_SUPPORTED_HEURISTIC',
        verificationMethod: 'HUMAN_REVIEW',
      },
    ],
    positivePatternIds: ['PATT-ADM-001', 'PATT-ENT-001'],
    evidence: [
      { evidenceId: 'EVID-HCI-002', relevance: 'Supports 3–5 item cognitive chunking.' },
      { evidenceId: 'EVID-A11Y-002', relevance: 'Protects visible 3:1 input/control boundaries.' },
      {
        evidenceId: 'EVID-A11Y-004',
        relevance: 'Mandates visible keyboard focus instead of outline removal.',
      },
      { evidenceId: 'EVID-SYS-001', relevance: 'Anchors consistent 8px/4px spatial cadence.' },
    ],
    claims: [
      {
        statement: 'Interactive input boundaries and focus rings require >= 3:1 contrast.',
        epistemicTier: 'NORMATIVE_STANDARD',
        confidence: 'HIGH',
        evidenceIds: ['EVID-A11Y-002', 'EVID-A11Y-004'],
      },
      {
        statement: 'Grouping controls into 3–5 chunks lowers working-memory load.',
        epistemicTier: 'EVIDENCE_SUPPORTED_HEURISTIC',
        confidence: 'HIGH',
        evidenceIds: ['EVID-HCI-002'],
      },
      {
        statement: 'Single-family typography with flat surfaces suits focused productivity tools.',
        epistemicTier: 'CONTEXTUAL_CONVENTION',
        confidence: 'MEDIUM',
        evidenceIds: ['EVID-SYS-001'],
      },
      {
        statement: 'Preferring 0px vs 6px corner radius is a subjective stylistic choice.',
        epistemicTier: 'SUBJECTIVE_PREFERENCE',
        confidence: 'HIGH',
        evidenceIds: [],
      },
    ],
    dimensions: {
      informationDensity: 2,
      whitespaceRatio: 5,
      typographicContrast: 3,
      structuralRigidity: 4,
      colorChroma: 1,
      surfaceElevation: 1,
      motionExpressiveness: 1,
      cornerGeometry: 2,
      ornamentation: 1,
      contentScannabilityFocus: 'TASK_EXECUTION',
    },
    brownfieldCompatibility: {
      identityPreservationRule:
        'Remove redundant wrappers and decorative clutter inside targeted components while keeping existing brand tokens intact.',
      safeTokenAdjustments: [
        'Tighten redundant elevation shadows to clean tonal surfaces',
        'Standardize inconsistent spacing values onto existing grid tokens',
      ],
      requiresExplicitApproval: [
        'Removing brand accent colors globally',
        'Collapsing existing multi-panel workflows into single-column views',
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
    id: 'VDIR-SWISS',
    slug: 'swiss-inspired',
    name: 'Swiss-inspired',
    version: '1.0.0',
    status: 'CANONICAL',
    coreArchetype:
      'International Typographic Style translated for responsive web UI: mathematical grids, objective hierarchy, sharp alignment, and high-contrast legibility.',
    philosophy: {
      designPhilosophy:
        'Order, objectivity, and rapid comprehension achieved through strict modular grids, crisp neo-grotesque typography, and purposeful negative space.',
      definingCharacteristics: [
        'Visible or strongly implied mathematical column-and-row grid',
        'Strict flush-left alignment with deliberate asymmetric balance',
        'Objective neo-grotesque sans typography with strong weight/size contrast',
        'Orthogonal geometry punctuated sparingly by a decisive structural accent',
      ],
      emotionalImpact: ['Objective', 'Orderly', 'Crisp', 'Confident'],
      antiStereotypes: [
        'Swiss-inspired does NOT require Helvetica, pure white backgrounds, and signal red accents on every interface.',
        'Responsive grids must adapt fluidly across containers rather than forcing rigid fixed-pixel posters onto mobile viewports.',
      ],
    },
    applicability: {
      suitableProductCategories: [
        'business-website',
        'editorial',
        'developer-tools',
        'portfolio',
        'education',
        'fintech',
      ],
      cautionedProductCategories: ['consumer-applications', 'community'],
      unsuitableProductCategories: [],
      targetAudiences: [
        'Analytically minded decision-makers',
        'Design, architecture, and engineering audiences',
        'Users navigating structured directories and schedules',
      ],
      businessGoals: [
        'Project clarity, precision, and intellectual credibility',
        'Enable instant visual scanning across multi-part catalogs and schedules',
      ],
      engagementModes: ['NEW_PROJECT', 'REDESIGN', 'EXISTING_IMPROVEMENT', 'FEATURE_ADDITION'],
      contextualLimitations: [
        'Strict poster-like asymmetry breaks easily if content lengths vary unpredictably or localize to longer languages.',
        'Can feel overly rigid or formal on warm lifestyle, entertainment, or playful community products.',
      ],
    },
    composition: {
      hierarchyStrategy:
        'Scale contrast paired with strict grid coordinates communicates importance objectively without ornament.',
      gridSystem:
        'Explicit 12-column or 16-column modular grid with consistent gutters and optional visible 1px structural rules.',
      alignmentDiscipline:
        'Flush-left, ragged-right typography locked strictly to shared grid rails across sibling rows.',
      whitespaceStrategy:
        'Intentional geometric counter-space balancing asymmetric typographic anchors.',
      densityGuidance:
        'Moderate, balanced density organizing information into crisp indexed cells.',
      layoutPatterns: [
        'Asymmetric headline band over ruled multi-column content index',
        'CSS Subgrid aligned directory rows with numeric index markers',
        'Balanced split poster introduction paired with structured specs',
      ],
      responsiveAdaptation: [
        'Use container queries and intrinsic CSS Grid tracks so rigid column ratios collapse gracefully without horizontal overflow.',
        'Keep tabular indices stacked cleanly above descriptions at 320px width.',
      ],
    },
    typography: {
      strategy:
        'Clear, objective neo-grotesque or humanist sans type system where weight and scale enforce order.',
      pairingPrinciples: [
        'Rely primarily on one strong grotesque family across multiple weights.',
        'Pair with monospace exclusively for indexes, version labels, or technical figures.',
      ],
      scaleApproach:
        'Assertive contrast between oversized section index titles and crisp compact body/label rows.',
      measureGuidance:
        '45–70ch inside prose cells; avoid stretching headlines awkwardly across 16 columns on ultrawide displays.',
      numeralTreatment: 'Tabular lining numerals for index markers, schedules, metrics, and dates.',
      antiPatterns: [
        'Centered decorative display stacks breaking the grid axis',
        'Uncontrolled variable font stretching causing illegible kerning',
      ],
    },
    color: {
      strategy:
        'High-contrast neutral structural plane punctuated by one decisive geometric accent hue.',
      themeCompatibility: ['LIGHT', 'DARK', 'DUAL', 'SYSTEM'],
      contrastFloor:
        'WCAG 2.2 AA 4.5:1 text and >= 3:1 structural interactive dividers and focus outlines.',
      accentDiscipline:
        'Reserve the structural accent strictly for active states, directional markers, or key anchors.',
      semanticColorRules: [
        'Keep error/warning/success indicators distinct from decorative structural accents.',
        'Maintain clear non-color labels/icons alongside status hues across compact indexed cells.',
      ],
      paletteModes: [
        'High-contrast neutral light plane with charcoal ink and cobalt/amber/vermilion accent',
        'Dark architectural slate plane with crisp light ink and disciplined signal accent',
      ],
    },
    imageryAndTexture: {
      imageryStrategy:
        'Crisp objective photography cropped flush to grid cells; high-contrast geometric diagrams where informative.',
      iconographyStyle: 'Geometric, monoline, strictly aligned to x-height and grid baseline.',
      visualTexture:
        'Clean flat plane with razor-sharp 1px structural rules; zero blur/shadow haze.',
      mediaConstraints: ['Align every image edge cleanly to a grid column rail.'],
    },
    surfacesAndGeometry: {
      componentGeometry:
        'Orthogonal precision using rectangles, ruled bands, and crisp aligned rows.',
      borderTreatment: '1px structural grid lines and bottom rules instead of soft box shadows.',
      elevationStyle: 'HAIRLINE_RULED',
      surfaceHierarchy: 'Flat structural canvas with crisp contrasting header/accent bands.',
      cornerRadiusStrategy:
        '0px sharp orthogonal geometry as canonical baseline (2px permissible on compact form inputs).',
    },
    interactionAndMotion: {
      interactionStyle:
        'Instant, precise mechanical responses highlighting grid cell or row boundaries cleanly.',
      feedbackPatterns: [
        'Crisp background inversion or edge indicator on hover/focus',
        'Clear active tab underline aligned to container width',
      ],
      motionPhilosophy:
        'Zero bounce; crisp architectural transitions only where orientation helps.',
      timingGuidance: '80–140ms hover/focus; 180–220ms linear/decelerate drawer transitions.',
      reducedMotionBehavior:
        'Disable sliding grid transitions under prefers-reduced-motion: reduce.',
      keyboardAndFocusStandards: [
        'Bold orthogonal :focus-visible outline matching or exceeding 3:1 contrast.',
        'Grid cells containing links preserve logical left-to-right, top-to-bottom DOM order.',
      ],
    },
    accessibilityAndUsability: {
      normativeFloors: BASE_NORMATIVE_FLOORS,
      aestheticConflictGuardrails: [
        'Visual asymmetry must never scramble DOM tab/reading order.',
        'Ensure compact ruled index rows maintain at least 24x24px AA target height/spacing.',
      ],
      usabilityConstraints: [
        'Protect long German/French/translated strings from clipping inside tight grid tracks.',
        'Keep interactive targets inside narrow indexed rows >= 24x24 CSS px with clear hover/focus states.',
      ],
      cognitiveLoadNotes:
        'Consistent column coordinates accelerate visual lookup via preattentive alignment.',
    },
    adaptability: {
      variations: [
        'Cultural/exhibition Swiss (higher display scale and asymmetric plates)',
        'Product/documentation Swiss (balanced density with ruled index rails)',
      ],
      compatibleHybrids: [
        {
          directionId: 'VDIR-EDITORIAL',
          blendRationale: 'Adds warmth and long-form reading cadence to Swiss grid precision.',
          balanceRule: 'Swiss dictates grid rails; Editorial dictates body reading rhythm.',
        },
        {
          directionId: 'VDIR-DATA-DENSE',
          blendRationale:
            'Extends grid precision into dense tables, ledgers, and operational indices.',
          balanceRule:
            'Reserve compact tabular alignment for data cells while keeping top-level headers crisp.',
        },
      ],
      contextualExceptions: [
        'Touch-heavy mobile workflows may add 2–4px touch hit padding beyond visible 0px rule edges.',
      ],
      commonMisuses: [
        'Forcing literal red/black/white Swiss posters onto unrelated friendly brands.',
        'Allowing rigid fixed columns to overflow horizontally at 320px.',
      ],
    },
    antiGenericGuidance: {
      antiPatternIds: ['ANTI-LAY-001', 'ANTI-LAY-003', 'ANTI-RSP-001', 'ANTI-COM-004'],
      designDirectives: [
        'Use shared CSS Subgrid baselines across rows rather than wrapping independent cards in fuzzy shadows.',
        'Let grid alignment carry structure instead of stacked rounded rectangles.',
      ],
      contextualAllowances: [
        'Visible 1px structural grids are intentional here and should not be misclassified as container clutter when nesting stays shallow.',
      ],
    },
    evaluationCriteria: [
      {
        id: 'VEVAL-SWS-01',
        metric: 'ZeroHorizontalOverflow',
        target: 'No document overflow at 320px, 768px, or 1280px viewports',
        epistemicTier: 'NORMATIVE_STANDARD',
        verificationMethod: 'AUTOMATED_BROWSER',
      },
      {
        id: 'VEVAL-SWS-02',
        metric: 'GridAxisConsistency',
        target:
          'Sibling headings, values, and rules share consistent column tracks via CSS Grid/Subgrid',
        epistemicTier: 'CONTEXTUAL_CONVENTION',
        verificationMethod: 'HUMAN_REVIEW',
      },
      {
        id: 'VEVAL-SWS-03',
        metric: 'TabularAlignment',
        target: 'Index numbers, dates, and metrics use tabular-nums',
        epistemicTier: 'EVIDENCE_SUPPORTED_HEURISTIC',
        verificationMethod: 'AUTOMATED_STATIC',
      },
    ],
    positivePatternIds: ['PATT-DSB-001', 'PATT-FIN-001', 'PATT-EDT-001'],
    evidence: [
      {
        evidenceId: 'EVID-LAY-001',
        relevance: 'Container queries prevent rigid Swiss grids breaking in varied slots.',
      },
      { evidenceId: 'EVID-SYS-001', relevance: '8px/4px baseline modular grid grounding.' },
      { evidenceId: 'EVID-HCI-004', relevance: 'Preattentive alignment speeds visual scanning.' },
      {
        evidenceId: 'EVID-DOM-001',
        relevance: 'Supports tabular numerals for aligned numeric indices.',
      },
    ],
    claims: [
      {
        statement:
          'Logical DOM order must match visual reading flow regardless of CSS grid placement.',
        epistemicTier: 'NORMATIVE_STANDARD',
        confidence: 'HIGH',
        evidenceIds: ['EVID-A11Y-005'],
      },
      {
        statement: 'Container-aware grid tracks prevent breakage across narrow and wide slots.',
        epistemicTier: 'EVIDENCE_SUPPORTED_HEURISTIC',
        confidence: 'HIGH',
        evidenceIds: ['EVID-LAY-001'],
      },
      {
        statement:
          'Hairline-ruled orthogonal grids express objectivity well in structured indexes.',
        epistemicTier: 'CONTEXTUAL_CONVENTION',
        confidence: 'HIGH',
        evidenceIds: ['EVID-SYS-001'],
      },
      {
        statement:
          'Using vermilion red vs cobalt blue as the sole grid accent is a subjective brand choice.',
        epistemicTier: 'SUBJECTIVE_PREFERENCE',
        confidence: 'HIGH',
        evidenceIds: [],
      },
    ],
    dimensions: {
      informationDensity: 3,
      whitespaceRatio: 3,
      typographicContrast: 4,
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
        'Apply modular grid alignment and tabular numerals without forcing 0px corners onto a soft rounded consumer brand.',
      safeTokenAdjustments: [
        'CSS Subgrid alignment for sibling card decks and metric rows',
        'Tabular numeral utility on dates and numeric tables',
      ],
      requiresExplicitApproval: [
        'Replacing established brand color tokens or radii globally',
        'Refactoring legacy float/flex pages into visible ruled grids',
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
    id: 'VDIR-BRUTALIST',
    slug: 'brutalist',
    name: 'Brutalist',
    version: '1.0.0',
    status: 'CANONICAL',
    coreArchetype:
      'Raw, unapologetically structural web language exposing honest borders, high contrast, assertive scale, and zero cosmetic softening.',
    philosophy: {
      designPhilosophy:
        'Exposes the honest skeleton of HTML and CSS — direct, bold, unvarnished utility paired with unmistakable interactive contrast — without ever breaking usability or accessibility.',
      definingCharacteristics: [
        'Thick crisp borders (2–4px) and sharp unblurred offset shadows or flat high-contrast slabs',
        'Unapologetic typographic scale pairing heavy grotesques or utilitarian monospace',
        'Direct, unadorned copy and candid structural hierarchy',
        'Deliberately raw interactive inversion/shift states rather than glossy gradients',
      ],
      emotionalImpact: ['Bold', 'Unfiltered', 'Distinctive', 'Direct'],
      antiStereotypes: [
        'Brutalist does NOT mean broken layouts, unreadable neon-on-neon clashes, hostile navigation, or ignoring WCAG 2.2 AA.',
        'Avoid reducing brutalism solely to comic-book yellow cards with 4px black borders (neobrutalist cliché).',
      ],
    },
    applicability: {
      suitableProductCategories: [
        'portfolio',
        'editorial',
        'developer-tools',
        'community',
        'business-website',
      ],
      cautionedProductCategories: ['ecommerce', 'education', 'consumer-applications'],
      unsuitableProductCategories: ['healthcare', 'fintech', 'administration'],
      targetAudiences: [
        'Creative studios, independent makers, and cultural brands',
        'Technical communities valuing raw candor over polish',
      ],
      businessGoals: [
        'Create unmistakable brand memorability in saturated markets',
        'Signal transparency, defiance of generic SaaS gloss, or creative edge',
      ],
      engagementModes: ['NEW_PROJECT', 'REDESIGN'],
      contextualLimitations: [
        'Inappropriate for safety-critical healthcare, anxious financial flows, or conservative compliance portals.',
        'Heavy visual assertion can fatigue users during multi-hour data entry or long reading sessions.',
      ],
    },
    composition: {
      hierarchyStrategy:
        'Heavy typographic blocks and hard-edged contrasting bands establish hierarchy immediately without subtle gradients.',
      gridSystem: 'Raw visible modular or split-frame grid with exposed structural boundaries.',
      alignmentDiscipline:
        'Direct left/edge-locked alignment; intentional raw tension only when reading sequence stays unambiguous.',
      whitespaceStrategy:
        'Compact-to-balanced tension; bold dense blocks alternating with stark clear gutters.',
      densityGuidance: 'Moderate-to-high purposeful density displaying raw structure upfront.',
      layoutPatterns: [
        'Exposed thick-bordered split panels with solid slab headers',
        'Oversized typographic marquee/header over tight utilitarian index',
        'Single-page manifest/directory structure using high-contrast dividers',
      ],
      responsiveAdaptation: [
        'Keep heavy borders and offset shadows scaled down safely on 320px screens so they never induce horizontal overflow.',
        'Maintain clear legible button labels and non-overlapping stacked slabs.',
      ],
    },
    typography: {
      strategy:
        'Assertive, unapologetic display scale paired with plain utilitarian body or monospace metadata.',
      pairingPrinciples: [
        'Combine heavyweight grotesque/condensed display type with crisp sans or monospace body copy.',
        'Keep body text legible at 15–17px; reserve extreme uppercase strictly for short tags/labels.',
      ],
      scaleApproach:
        'High contrast jump between heavy display headings and compact functional text.',
      measureGuidance:
        '45–75ch for reading sections; wider OK strictly inside tabular raw indexes.',
      numeralTreatment: 'Tabular lining monospace numerals reinforcing raw mechanical honesty.',
      antiPatterns: [
        'Long uppercase body paragraphs impairing reading speed',
        'Overlapping text layers that render controls unreadable',
      ],
    },
    color: {
      strategy:
        'Stark high-contrast ink/ground pairs with optional raw flat spot accents — zero muddy shadows or multi-stop gloss.',
      themeCompatibility: ['LIGHT', 'DARK', 'DUAL'],
      contrastFloor:
        'WCAG 2.2 AA 4.5:1 text and 3:1 interactive controls — raw aesthetic never justifies vibrating low-contrast neon pairs.',
      accentDiscipline:
        '1–2 flat high-saturation spot hues anchored cleanly against stark neutral grounds.',
      semanticColorRules: [
        'Preserve unmistakable semantic distinction on errors and destructive actions alongside text labels.',
        'Never sacrifice contrast on spot-colored banners or inverted hover slabs.',
      ],
      paletteModes: [
        'Stark newsprint/concrete light surface with black ink and one flat spot hue',
        'Raw terminal charcoal dark surface with crisp off-white ink and controlled accent',
      ],
    },
    imageryAndTexture: {
      imageryStrategy:
        'High-contrast documentary photography, raw screenshots, halftone/duotone plates when brand-justified.',
      iconographyStyle: 'Sharp solid or heavy-stroke utilitarian glyphs; minimal decoration.',
      visualTexture:
        'Hard-edged flat slabs and crisp offset planes; optional deliberate halftone strictly as brand choice.',
      mediaConstraints: ['Never obscure text readability over un-scrimmed raw photography.'],
    },
    surfacesAndGeometry: {
      componentGeometry:
        'Sharp rectangular slabs with crisp exposed borders and unmistakable physical presence.',
      borderTreatment:
        '2–3px solid high-contrast borders directly outlining interactive containers.',
      elevationStyle: 'OFFSET_HARD',
      surfaceHierarchy:
        'Hard-edged plane steps (0px blur solid offset shadows or full color inversion).',
      cornerRadiusStrategy: '0px sharp orthogonal corners canonically.',
    },
    interactionAndMotion: {
      interactionStyle: 'Immediate tactile press/invert feedback evoking mechanical switches.',
      feedbackPatterns: [
        'Crisp color inversion on hover/focus',
        '2px hard offset translation on button press (zero bouncy overshoot)',
      ],
      motionPhilosophy: 'Snappy mechanical immediacy — zero soft floaty animations.',
      timingGuidance: '0–100ms instant/crisp state flips; <= 160ms overlay transitions.',
      reducedMotionBehavior:
        'Replace offset jump translations with clean outline/color shifts under prefers-reduced-motion: reduce.',
      keyboardAndFocusStandards: [
        'Thick unmistakable :focus-visible outline distinct from resting border color/thickness.',
        'All raw links and buttons must use semantic <a>/<button> elements.',
      ],
    },
    accessibilityAndUsability: {
      normativeFloors: BASE_NORMATIVE_FLOORS,
      aestheticConflictGuardrails: [
        'Raw/anti-design expression must never violate SC 1.4.3 contrast, SC 2.1.1 keyboard access, or SC 2.4.7 focus visibility.',
        'Never sacrifice clear form labels or error messages for irony or minimalism.',
      ],
      usabilityConstraints: [
        'Keep navigation landmarks standard so novelty never traps users.',
        'Avoid rapid flashing/strobing effects (WCAG SC 2.3.1 safety).',
      ],
      cognitiveLoadNotes:
        'Heavy borders across every element create visual noise; limit thick outlines to primary structural zones and interactive controls.',
    },
    adaptability: {
      variations: [
        'Utilitarian web-raw brutalism (system/mono type, minimal color, stark honesty)',
        'Graphic poster brutalism (bold condensed display + restrained spot accent)',
      ],
      compatibleHybrids: [
        {
          directionId: 'VDIR-TECHNICAL',
          blendRationale:
            'Combines raw exposed structural honesty with sharp developer-tool usability.',
          balanceRule: 'Technical protects scannability; Brutalist brings distinct character.',
        },
        {
          directionId: 'VDIR-EDITORIAL',
          blendRationale: 'Grounds assertive graphic tension inside readable publication pacing.',
          balanceRule: 'Keep body essays calm while letting mastheads and index plates stay bold.',
        },
      ],
      contextualExceptions: [
        'Hard offset shadows (e.g., 4px 4px 0 #111) are intentional stylistic signatures here — distinct from muddy blurred shadow clutter.',
      ],
      commonMisuses: [
        'Putting thick black borders around every single nested span/badge (box soup).',
        'Shipping illegible neon yellow/pink text combinations.',
        'Applying brutalist shock tactics to healthcare or banking checkouts.',
      ],
    },
    antiGenericGuidance: {
      antiPatternIds: ['ANTI-COM-001', 'ANTI-COM-004', 'ANTI-COL-002', 'ANTI-A11Y-001'],
      designDirectives: [
        'Use flat solid contrast and structural boldness instead of generic glossy SaaS gradients and glassmorphism.',
        'Expose genuine craft and candid copy rather than corporate buzzwords.',
      ],
      contextualAllowances: [
        'Zero-blur hard offset shadows are valid expressive tools when contrast and layout stability stay intact.',
      ],
    },
    evaluationCriteria: [
      {
        id: 'VEVAL-BRT-01',
        metric: 'SafeContrastAndFocus',
        target:
          'All stark ink/accent pairs >= 4.5:1 text contrast with distinct focus-visible ring',
        epistemicTier: 'NORMATIVE_STANDARD',
        verificationMethod: 'AUTOMATED_BROWSER',
      },
      {
        id: 'VEVAL-BRT-02',
        metric: 'ZeroOverflowWithHeavyBorders',
        target: 'Exposed borders and offset shadows cause zero horizontal scroll at 320px',
        epistemicTier: 'NORMATIVE_STANDARD',
        verificationMethod: 'AUTOMATED_BROWSER',
      },
      {
        id: 'VEVAL-BRT-03',
        metric: 'BorderRestraint',
        target: 'Heavy outlines group major zones/actions instead of creating unreadable box soup',
        epistemicTier: 'CONTEXTUAL_CONVENTION',
        verificationMethod: 'HUMAN_REVIEW',
      },
    ],
    positivePatternIds: ['PATT-MKT-001', 'PATT-DEV-001'],
    evidence: [
      {
        evidenceId: 'EVID-A11Y-001',
        relevance: 'Constrains raw color choices to safe readable contrast.',
      },
      {
        evidenceId: 'EVID-A11Y-005',
        relevance: 'Prevents raw styling from breaking native keyboard semantics.',
      },
      {
        evidenceId: 'EVID-HCI-003',
        relevance: 'Distinctive aesthetics cannot compensate for broken task usability.',
      },
      {
        evidenceId: 'EVID-SYS-006',
        relevance: 'Supports crisp short feedback transitions respecting reduced motion.',
      },
    ],
    claims: [
      {
        statement:
          'Anti-design aesthetics never override WCAG 2.2 AA contrast or keyboard operability.',
        epistemicTier: 'NORMATIVE_STANDARD',
        confidence: 'HIGH',
        evidenceIds: ['EVID-A11Y-001', 'EVID-A11Y-005'],
      },
      {
        statement: 'Distinctive visual novelty fails quickly if navigation or checkout breaks.',
        epistemicTier: 'EVIDENCE_SUPPORTED_HEURISTIC',
        confidence: 'HIGH',
        evidenceIds: ['EVID-HCI-003'],
      },
      {
        statement:
          'Hard offset shadows and 2–3px exposed borders communicate raw structural honesty.',
        epistemicTier: 'CONTEXTUAL_CONVENTION',
        confidence: 'MEDIUM',
        evidenceIds: [],
      },
      {
        statement:
          'Selecting bright spot accents vs stark monochrome is a brand-identity preference.',
        epistemicTier: 'SUBJECTIVE_PREFERENCE',
        confidence: 'HIGH',
        evidenceIds: [],
      },
    ],
    dimensions: {
      informationDensity: 4,
      whitespaceRatio: 2,
      typographicContrast: 5,
      structuralRigidity: 4,
      colorChroma: 3,
      surfaceElevation: 3,
      motionExpressiveness: 1,
      cornerGeometry: 1,
      ornamentation: 1,
      contentScannabilityFocus: 'BRAND_EXPRESSION',
    },
    brownfieldCompatibility: {
      identityPreservationRule:
        'Never impose brutalist borders or offset shadows onto an existing soft/corporate codebase without explicit redesign authorization.',
      safeTokenAdjustments: [
        'Crisp high-contrast focus ring tokens',
        'Direct tabular monospace metadata accents where requested',
      ],
      requiresExplicitApproval: [
        'Full redesign to 0px sharp geometry and heavy borders',
        'Replacing existing soft elevation system globally',
      ],
    },
    provenance: {
      source: 'UIFORGE_PHASE_08_1_CANONICAL',
      authoredVersion: '1.0.0',
      lastReviewed: '2026-12-30',
    },
  },
];
