import type {
  AudienceContextDimension,
  BrandIdentityContextDimension,
  ContentVolumeContextDimension,
  DesignContextConstraint,
  DesignContextFinding,
  DesignContextImplication,
  IndustryContextDimension,
  ProductCategoryEnum,
  ProductMaturityContextDimension,
  ProductMaturityStage,
} from '@uiforge/contracts';
import { splitPolaritySegments } from '../polarity.js';
import {
  PHASE05_EVIDENCE,
  dedupeStrings,
  isNegativeVisualStatement,
  makeConstraint,
  makeFinding,
  makeImplication,
  mapProvenanceToFactStatus,
  type DimensionBuilderContext,
} from './shared.js';

interface IndustryProfile {
  conventions: string[];
  expectations: string[];
  trustRequirements: string[];
  antiStereotype: string;
}

const INDUSTRY_PROFILES: Partial<Record<ProductCategoryEnum, IndustryProfile>> = {
  fintech: {
    conventions: [
      'Explicit currency/unit formatting with right-aligned tabular numerals in ledgers.',
      'Reversible vs irreversible action separation before authorizing transfers or commitments.',
    ],
    expectations: [
      'Transparent fees, calculation breakdowns, and clear audit trails.',
      'Unambiguous success, pending, and failure states for monetary workflows.',
    ],
    trustRequirements: [
      'Explicit confirmation steps for irreversible financial actions (never silent optimistic commits).',
      'Plain-language error recovery with reference IDs for transaction issues.',
    ],
    antiStereotype:
      'Fintech does not mandate corporate blue, navy gradients, or conservative serifs; trust comes from clarity, auditability, and accurate state feedback rather than color clichés.',
  },
  healthcare: {
    conventions: [
      'Plain-language clinical labels avoiding unexplained jargon for patient-facing views.',
      'Clear severity differentiation pairing icons/text with color for triage or alert states.',
    ],
    expectations: [
      'High legibility across clinical, mobile, and assistive environments.',
      'Predictable, calm navigation that reduces error risk under cognitive stress.',
    ],
    trustRequirements: [
      'Privacy-preserving defaults on sensitive health records and session cues.',
      'Zero reliance on color alone for clinical status or dosage distinctions.',
    ],
    antiStereotype:
      'Healthcare does not mandate sterile cyan or generic medical stock imagery; clarity, dignity, and zero color-only status cues define clinical trust.',
  },
  ecommerce: {
    conventions: [
      'Scannable product attributes, transparent pricing, shipping/return policies, and cart summary.',
      'Consistent thumbnail framing and clear primary purchase/inquiry hierarchy.',
    ],
    expectations: [
      'Low-friction discovery, filtering, variant selection, and checkout error recovery.',
      'Honest imagery and real product specifications rather than stock filler.',
    ],
    trustRequirements: [
      'Clear pricing totals before commitment and accessible return/privacy disclosures.',
      'Explicit confirmation states for order placement and payment failures.',
    ],
    antiStereotype:
      'E-commerce does not mandate urgency countdowns, dark hero banners, or uniform card grids everywhere; match product discovery rhythm to actual catalog structure.',
  },
  'developer-tools': {
    conventions: [
      'Monospace rendering for code, identifiers, paths, and CLI snippets with copy affordances.',
      'Predictable keyboard-friendly documentation and inspector navigation.',
    ],
    expectations: [
      'Direct access to examples, API specs, error codes, and version context.',
      'High signal-to-noise ratio without marketing clutter inside working tools.',
    ],
    trustRequirements: [
      'Accurate technical output with clear distinctions between experimental and stable APIs.',
      'Readable syntax and code contrast across supported light and dark themes.',
    ],
    antiStereotype:
      'Developer tools do not require dark mode, neon purple accents, or terminal clichés; light-mode readability and light/dark parity are equally valid.',
  },
  'enterprise-saas': {
    conventions: [
      'Consistent workspace navigation, role-aware actions, and filterable multi-record views.',
      'Explicit empty, loading, error, and permission-denied states across workspaces.',
    ],
    expectations: [
      'Reliable task completion speed across repeated daily workflows.',
      'Clear onboarding paths without obstructing experienced operators.',
    ],
    trustRequirements: [
      'Predictable destructive-action confirmation and clear audit/account visibility.',
      'Consistent keyboard operation and focus preservation inside dialogs and tables.',
    ],
    antiStereotype:
      'Enterprise SaaS does not require bland gray cards or generic hero illustrations; visual voice should reflect actual product positioning and operator workflows.',
  },
  editorial: {
    conventions: [
      'Comfortable reading measure (45–75ch for prose) and optical vertical rhythm.',
      'Clear distinction between headings, body copy, metadata, captions, and pull quotes.',
    ],
    expectations: [
      'Low distraction reading flow and easy cross-navigation between articles and sections.',
      'Typographic hierarchy carrying primary structure instead of heavy box chrome.',
    ],
    trustRequirements: [
      'Accurate attribution, publication dates, and readable contrast across long-form content.',
    ],
    antiStereotype:
      'Editorial design does not require serif fonts or cream paper backgrounds; expressive sans-serif and structured modern systems work equally well when pacing and measure hold.',
  },
  dashboards: {
    conventions: [
      'Preattentive anomaly cues paired with tabular numerals and explicit units/axes.',
      'Clear filtering scope and data freshness timestamps alongside visualized metrics.',
    ],
    expectations: [
      'Fast multi-metric comparison and drill-down without unnecessary scrolling or chrome.',
    ],
    trustRequirements: [
      'Never present truncated, stale, or color-only status data without textual labels and timestamps.',
    ],
    antiStereotype:
      'Dashboards do not require dark glassmorphic grids or rainbow charts; restrained neutral chrome lets real data anomalies command attention.',
  },
  administration: {
    conventions: [
      'Predictable CRUD tables, batch-selection confirmation, and role-scoped controls.',
      'Explicit status labels, validation summaries, and undo/confirmation affordances.',
    ],
    expectations: [
      'Efficient record lookup, reliable state persistence, and clear permission boundaries.',
    ],
    trustRequirements: [
      'Safe handling of privileged actions and clear audit cues for configuration changes.',
    ],
    antiStereotype:
      'Administration interfaces do not have to feel neglected or dated; utilitarian clarity and ergonomic consistency deliver operational speed without clutter.',
  },
  education: {
    conventions: [
      'Clear learning progression, plain-language instructions, and digestible content chunking.',
      'Consistent feedback distinguishing correct, incorrect, and in-progress states.',
    ],
    expectations: [
      'Accessible reading pace, distraction-free lessons, and clear progress visibility.',
    ],
    trustRequirements: [
      'Supportive, non-punitive error feedback and inclusive readability for diverse learners.',
    ],
    antiStereotype:
      'Education does not mandate childish primary colors or mascot cartoons; tailor expression strictly to learner context and subject matter.',
  },
  marketplace: {
    conventions: [
      'Clear separation between supply/listing details and buyer discovery/comparison controls.',
      'Transparent seller/provider attribution and pricing breakdown.',
    ],
    expectations: [
      'Reliable search, faceted filtering, comparison cues, and inquiry/checkout clarity.',
    ],
    trustRequirements: [
      'Authentic reviews/provenance cues (never fabricated testimonials) and clear policy links.',
    ],
    antiStereotype:
      'Marketplaces do not mandate cluttered card carousels; tailor listing geometry to what buyers actually compare.',
  },
  portfolio: {
    conventions: [
      'Project-first presentation giving authored artifacts clear visual prominence and context.',
      'Simple contact and navigation paths avoiding buried essentials.',
    ],
    expectations: [
      'Authentic visual identity reflecting creator craft while staying readable and fast.',
    ],
    trustRequirements: [
      'Accurate attribution, real project metadata, and accessible navigation fallbacks.',
    ],
    antiStereotype:
      'Portfolios do not mandate stark minimalism or experimental scroll hijacking; choose structure that serves the actual body of work.',
  },
  'business-website': {
    conventions: [
      'Clear articulation of offering, audience fit, proof points, and primary contact/next action.',
    ],
    expectations: ['Fast orientation answering who the organization serves and how to engage.'],
    trustRequirements: [
      'Authentic credentials, transparent contact details, and accurate claims without fake testimonials.',
    ],
    antiStereotype:
      'Business websites do not mandate generic stock hero banners with three-column icon cards; align layout with actual services and content.',
  },
  community: {
    conventions: [
      'Readable thread hierarchy, attribution clarity, and lightweight participation affordances.',
    ],
    expectations: [
      'Low-friction discovery of active topics alongside clear moderation/safety reporting.',
    ],
    trustRequirements: [
      'Clear author vs moderator distinction and transparent privacy/reporting controls.',
    ],
    antiStereotype:
      'Community platforms do not require social-feed gamification loops or noisy badges.',
  },
  'consumer-applications': {
    conventions: [
      'Forgiving interaction recovery, thumb-friendly mobile ergonomics, and plain-language microcopy.',
    ],
    expectations: ['Immediate orientation and low learning curve without sacrificing control.'],
    trustRequirements: [
      'Transparent pricing/permissions and honest defaults without dark patterns.',
    ],
    antiStereotype:
      'Consumer apps do not require bubbly rounded gradients or mascots; tone follows actual brand intent.',
  },
};

const REGULATORY_PATTERNS: ReadonlyArray<{
  name: string;
  regex: RegExp;
  note: string;
}> = [
  {
    name: 'HIPAA',
    regex: /\bhipaa\b/i,
    note: 'Explicitly mentioned in specification; verify PHI handling, access controls, and legal counsel review.',
  },
  {
    name: 'PCI-DSS',
    regex: /\bpci(?:-?\s*dss)?\b/i,
    note: 'Explicitly mentioned in specification; verify payment scope boundaries and avoid handling raw card data in frontend code.',
  },
  {
    name: 'GDPR',
    regex: /\bgdpr\b/i,
    note: 'Explicitly mentioned in specification; verify consent, data minimization, and export/deletion flows.',
  },
  {
    name: 'SOC 2',
    regex: /\bsoc\s*2\b/i,
    note: 'Explicitly mentioned in specification; align UI audit cues and access transparency with security controls.',
  },
  {
    name: 'ADA / Section 508',
    regex: /\b(?:ada|section\s*508|en\s*301\s*549|eaa)\b/i,
    note: 'Explicitly mentioned accessibility/regulatory mandate; verify legal conformance criteria beyond baseline heuristics.',
  },
];

export function buildIndustryDimension(ctx: DimensionBuilderContext): IndustryContextDimension {
  const { spec } = ctx;
  const primary = spec.productContext.primaryCategory;
  const secondary = spec.productContext.secondaryCategories;
  const isUnconventionalOrUnknown = primary === 'unknown' || primary === 'other';
  const isMultiIndustry = secondary.length > 0;
  const allCats = dedupeStrings([primary, ...secondary]) as ProductCategoryEnum[];

  const conventions: string[] = [];
  const expectations: string[] = [];
  const trustRequirements: string[] = [];
  const antiNotes: string[] = [];

  for (const cat of allCats) {
    const profile = INDUSTRY_PROFILES[cat];
    if (!profile) continue;
    conventions.push(...profile.conventions);
    expectations.push(...profile.expectations);
    trustRequirements.push(...profile.trustRequirements);
    antiNotes.push(profile.antiStereotype);
  }

  const regulatoryConsiderations: IndustryContextDimension['regulatoryConsiderations'] = [];
  const handledRegNames = new Set<string>();
  // Split into sentence/line clauses and run the shared Phase 07 6-state polarity analyzer
  // so negated ("do not need HIPAA", "not subject to GDPR") or hedged ("maybe check SOC 2")
  // mentions are never misclassified as user-stated required compliance.
  const rawClauses = [
    ctx.spec.productContext.originalUserIntent,
    ...ctx.spec.technicalConstraints.constraints.map((c) => c.statement),
    ...ctx.spec.nonFunctionalRequirements.items.map((n) => n.statement),
  ]
    .flatMap((text) => text.split(/(?<=[.!?;])\s+|\n+/))
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  const segments = splitPolaritySegments(rawClauses);

  for (const pat of REGULATORY_PATTERNS) {
    const matchedSegments = segments.filter((seg) => pat.regex.test(seg.text));
    if (matchedSegments.length === 0) continue;
    handledRegNames.add(pat.name);

    const hasNegatedApplicability = matchedSegments.some(
      (seg) =>
        seg.intent === 'PROHIBITED' ||
        seg.intent === 'OPTIONAL' ||
        /\b(?:not\s+subject\s+to|does\s+not\s+apply|do\s+not\s+need|don'?t\s+need|exempt\s+from|no\s+\w*\s*compliance)\b/i.test(
          seg.text,
        ),
    );
    const hasHedged = matchedSegments.some(
      (seg) =>
        seg.intent === 'UNRESOLVED' ||
        seg.intent === 'CONDITIONAL' ||
        /\b(?:maybe|check\s+whether|verify\s+whether|if\s+applicable|tbd|possibly)\b/i.test(
          seg.text,
        ),
    );
    const hasPositiveRequired = matchedSegments.some(
      (seg) =>
        seg.intent === 'REQUIRED' &&
        !/\b(?:not\s+subject\s+to|does\s+not\s+apply|do\s+not\s+need|don'?t\s+need|exempt\s+from|check\s+whether|verify\s+whether|maybe|if\s+applicable|tbd)\b/i.test(
          seg.text,
        ),
    );

    if (hasNegatedApplicability && !hasPositiveRequired) {
      regulatoryConsiderations.push({
        regulation: pat.name,
        evidenceBasis:
          'User explicitly stated this regulation does not apply / is not needed — legal applicability remains unverified by UIForge.',
        factStatus: 'VERIFIED_FACT',
        applicabilityStatus: 'USER_STATED_EXCLUDED',
      });
    } else if (hasHedged && !hasPositiveRequired) {
      regulatoryConsiderations.push({
        regulation: pat.name,
        evidenceBasis:
          'Mentioned conditionally or as pending review (TBD/maybe) — do not treat as confirmed requirement until verified.',
        factStatus: 'CONTEXTUAL_INFERENCE',
        applicabilityStatus: 'CONDITIONAL_OR_TBD',
      });
    } else {
      regulatoryConsiderations.push({
        regulation: pat.name,
        evidenceBasis:
          'User explicitly stated this requirement — actual legal applicability and compliance remain unverified by UIForge.',
        factStatus: 'VERIFIED_FACT',
        applicabilityStatus: 'USER_STATED_REQUIRED',
      });
    }
  }

  // Conditional domain inferences — NEVER claim legal applicability as verified fact,
  // and suppress payment-specific inference when payments are explicitly prohibited.
  if (allCats.includes('healthcare') && !handledRegNames.has('HIPAA')) {
    regulatoryConsiderations.push({
      regulation: 'Health-data privacy (e.g., HIPAA / jurisdiction-equivalent)',
      evidenceBasis:
        'Healthcare product category; assess jurisdiction and PHI scope before treating as mandatory.',
      factStatus: 'CONTEXTUAL_INFERENCE',
      applicabilityStatus: 'INFERRED_CONSIDERATION',
    });
  }
  const hasProhibitedPayments =
    spec.functionalRequirements.items.some(
      (r) =>
        r.priority === 'PROHIBITED' &&
        /\b(?:payment|checkout|billing|stripe|card)\b/i.test(`${r.title} ${r.description}`),
    ) ||
    segments.some(
      (seg) =>
        seg.intent === 'PROHIBITED' &&
        /\b(?:payments?|checkout|billing|stripe|cards?)\b/i.test(seg.text),
    );
  const hasActivePayments = spec.functionalRequirements.items.some(
    (r) =>
      r.priority !== 'PROHIBITED' &&
      r.priority !== 'OPTIONAL' &&
      (r.provenanceTag === 'CONFIRMED' || r.provenanceTag === 'INFERRED') &&
      /\b(?:payment|checkout|billing|stripe|card)\b/i.test(`${r.title} ${r.description}`),
  );
  if (
    ((allCats.includes('fintech') && !hasProhibitedPayments) || hasActivePayments) &&
    !handledRegNames.has('PCI-DSS')
  ) {
    regulatoryConsiderations.push({
      regulation: 'Payment/financial compliance (e.g., PCI-DSS / regional financial rules)',
      evidenceBasis: hasActivePayments
        ? 'Active payment/checkout requirements detected; verify actual processor boundary and obligations.'
        : 'Fintech category detected without explicit payment exclusion; verify whether regulated payments or custody are in scope.',
      factStatus: 'CONTEXTUAL_INFERENCE',
      applicabilityStatus: 'INFERRED_CONSIDERATION',
    });
  }
  const hasProhibitedAuth = spec.functionalRequirements.items.some(
    (r) =>
      r.priority === 'PROHIBITED' &&
      /\b(?:auth|login|account)\b/i.test(`${r.title} ${r.description}`),
  );
  const hasActivePiiOrAuth =
    !hasProhibitedAuth &&
    segments.some(
      (seg) =>
        seg.intent !== 'PROHIBITED' &&
        /\b(?:pii|personal\s+data|privacy|login|account|auth(?:enticat\w*)?|user\s+data)\b/i.test(
          seg.text,
        ),
    );
  if (hasActivePiiOrAuth && !handledRegNames.has('GDPR')) {
    regulatoryConsiderations.push({
      regulation: 'Data-privacy obligations (e.g., GDPR / regional privacy law)',
      evidenceBasis:
        'Non-excluded user accounts, authentication, or personal data references detected; verify jurisdiction and data flows.',
      factStatus: 'CONTEXTUAL_INFERENCE',
      applicabilityStatus: 'INFERRED_CONSIDERATION',
    });
  }

  // Distinguish domain/industry from productCategory, interfaceType, and businessModel
  const interfaceOrFormatCategories = new Set<ProductCategoryEnum>([
    'dashboards',
    'administration',
    'portfolio',
  ]);
  const businessModelCategories = new Set<ProductCategoryEnum>([
    'ecommerce',
    'enterprise-saas',
    'marketplace',
    'business-website',
    'community',
    'consumer-applications',
  ]);
  const businessModelSignals = dedupeStrings([
    ...(allCats.includes('enterprise-saas') ? ['B2B SaaS / subscription software'] : []),
    ...(allCats.includes('ecommerce') ? ['E-commerce / direct sales'] : []),
    ...(allCats.includes('marketplace') ? ['Two-sided marketplace'] : []),
    ...(allCats.includes('business-website') ? ['Service / brand marketing site'] : []),
    ...(allCats.includes('community') ? ['Community / participatory platform'] : []),
    ...(allCats.includes('editorial') ? ['Content / editorial publishing'] : []),
    ...(spec.targetAudience.segmentType !== 'UNKNOWN' ? [spec.targetAudience.segmentType] : []),
  ]);
  const categoryConflationWarning =
    interfaceOrFormatCategories.has(primary) || businessModelCategories.has(primary);
  const classificationNote = categoryConflationWarning
    ? `Phase 07 primaryCategory '${primary}' reflects a product category, interface type ('${spec.productContext.websiteType}'), or business model rather than a vertical industry sector; do not treat it as proof of sector-specific regulatory obligations.`
    : `Domain classification '${primary}' is tracked distinctly from interfaceType ('${spec.productContext.websiteType}') and businessModelSignals.`;

  const findings: DesignContextFinding[] = [];
  const constraints: DesignContextConstraint[] = [];
  const unresolvedQuestions: string[] = [];
  const implications: DesignContextImplication[] = [];
  const limitations: string[] = [];

  if (isUnconventionalOrUnknown) {
    findings.push(
      makeFinding('IND', 1, {
        statement: `Product category is '${primary}'; domain conventions remain unconfirmed to avoid imposing unrelated industry stereotypes.`,
        factStatus: 'UNKNOWN',
        epistemicTier: 'CONTEXTUAL_CONVENTION',
        confidence: 'UNKNOWN',
        sourceEvidence: 'spec.productContext.primaryCategory',
        limitations:
          'No reliable domain profile exists when primaryCategory is unknown or unclassified.',
      }),
    );
    unresolvedQuestions.push(
      'What primary domain, sector, or functional category best describes this product and its user expectations?',
    );
  } else {
    findings.push(
      makeFinding('IND', 1, {
        statement: isMultiIndustry
          ? `Multi-industry context identified: primary '${primary}' with secondary [${secondary.join(', ')}].`
          : `Primary industry/product category identified as '${primary}'.`,
        factStatus: mapProvenanceToFactStatus(spec.productContext.provenanceTag),
        epistemicTier: 'CONTEXTUAL_CONVENTION',
        confidence: spec.productContext.confidence,
        sourceEvidence: 'spec.productContext.primaryCategory / secondaryCategories',
      }),
    );
  }

  if (regulatoryConsiderations.length > 0) {
    const regNames = regulatoryConsiderations.map((r) => r.regulation).join('; ');
    const hasExplicitReg = regulatoryConsiderations.some((r) => r.factStatus === 'VERIFIED_FACT');
    findings.push(
      makeFinding('IND', 2, {
        statement: `Regulatory/compliance cues noted: ${regNames}.`,
        factStatus: hasExplicitReg ? 'VERIFIED_FACT' : 'CONTEXTUAL_INFERENCE',
        epistemicTier: hasExplicitReg ? 'NORMATIVE_STANDARD' : 'CONTEXTUAL_CONVENTION',
        confidence: hasExplicitReg ? 'HIGH' : 'LOW',
        sourceEvidence: hasExplicitReg
          ? 'Explicit regulation mention in spec constraints/NFRs/intent'
          : 'Category and feature risk heuristic (non-legal)',
        limitations:
          'UIForge does not provide legal compliance certification; confirm regulatory scope with domain owners.',
      }),
    );
    limitations.push(
      'Regulatory cues highlight UX/trust considerations only and are not legal determinations.',
    );
  }

  if (isMultiIndustry) {
    constraints.push(
      makeConstraint('IND', 1, {
        statement: `Balance expectations across primary '${primary}' and secondary [${secondary.join(', ')}] without letting one domain overwrite critical trust cues of the other.`,
        binding: true,
        source: 'Multi-industry productContext',
        factStatus: 'VERIFIED_FACT',
      }),
    );
  }

  implications.push(
    makeImplication('IND', 1, {
      implication: isUnconventionalOrUnknown
        ? 'Keep downstream visual options open and neutral until product domain and user trust expectations are clarified.'
        : `Prioritize domain trust and usability invariants for '${primary}'${isMultiIndustry ? ` alongside [${secondary.join(', ')}]` : ''} ahead of decorative styling.`,
      reason: isUnconventionalOrUnknown
        ? 'Mapping an unclassified product into a stereotypical sector aesthetic introduces arbitrary visual noise and mismatched user expectations.'
        : `User trust in ${allCats.join(' + ')} depends on predictable domain affordances and honest state feedback rather than category color clichés.`,
      affectedDimensions: ['industry', 'brandIdentity', 'accessibilityRequirements'],
      factStatus: isUnconventionalOrUnknown ? 'UNKNOWN' : 'CONTEXTUAL_INFERENCE',
      directionGuidanceHint: isUnconventionalOrUnknown
        ? 'Do not filter out visual directions solely by industry when domain is unknown.'
        : 'Evaluate visual directions on functional trust and scannability compatibility rather than rigid industry-to-style lookup.',
    }),
  );

  if (isMultiIndustry) {
    implications.push(
      makeImplication('IND', 2, {
        implication:
          'Allow bounded hybrid characteristics where primary and secondary domains serve distinct page zones.',
        reason: `A single rigid visual tone often under-serves products spanning '${primary}' and [${secondary.join(', ')}] (e.g., editorial storytelling paired with analytical/transactional views).`,
        affectedDimensions: ['industry', 'contentVolume', 'interactionComplexity'],
        factStatus: 'RECOMMENDATION',
        directionGuidanceHint:
          'Keep primary domain governing navigation/trust while permitting scoped secondary expression.',
      }),
    );
  }

  const status: IndustryContextDimension['status'] = isUnconventionalOrUnknown
    ? 'UNKNOWN'
    : isMultiIndustry
      ? 'MULTI_INDUSTRY'
      : 'STATED';

  const antiStereotypeGuard =
    antiNotes.length > 0
      ? antiNotes.join(' ')
      : 'Do not infer visual palettes, fonts, or layouts mechanically from product category labels; derive aesthetic decisions from brand intent, audience, content, and usability evidence.';

  return {
    dimension: 'industry',
    status,
    primaryIndustry: primary,
    secondaryIndustries: [...secondary],
    productCategory: primary,
    interfaceType: spec.productContext.websiteType,
    businessModelSignals,
    classificationNote,
    isMultiIndustry,
    isUnconventionalOrUnknown,
    domainConventions: dedupeStrings(conventions),
    regulatoryConsiderations,
    userExpectations: dedupeStrings(expectations),
    trustRequirements: dedupeStrings(trustRequirements),
    antiStereotypeGuard,
    summary: isUnconventionalOrUnknown
      ? `Industry/domain is '${primary}' — no domain stereotype assumptions applied.`
      : isMultiIndustry
        ? `Multi-industry product spanning '${primary}' and [${secondary.join(', ')}].`
        : `Single primary industry context '${primary}' with trust/convention baselines and anti-stereotype guards.`,
    confidence: isUnconventionalOrUnknown ? 'UNKNOWN' : spec.productContext.confidence,
    origin: spec.productContext.origin,
    findings,
    constraints,
    unresolvedQuestions,
    implications,
    downstreamDesignGuidance: isUnconventionalOrUnknown
      ? ['Clarify primary domain and trust risk before narrowing visual directions.']
      : dedupeStrings([
          `Honor trust invariants for '${primary}' before aesthetic decoration.`,
          ...trustRequirements.slice(0, 2),
        ]),
    limitations,
  };
}

export function buildBrandIdentityDimension(
  ctx: DimensionBuilderContext,
): BrandIdentityContextDimension {
  const { spec } = ctx;
  const attrs = dedupeStrings(spec.visualConstraints.brandPersonality.map((b) => b.attribute));
  const stereotypeGuards = dedupeStrings(
    spec.visualConstraints.brandPersonality.flatMap((b) => b.avoidStereotypes),
  );
  const designIntentions = dedupeStrings(
    spec.visualConstraints.brandPersonality.flatMap((b) => b.designIntentions),
  );

  const explicitAvoidances = dedupeStrings(
    spec.visualConstraints.items
      .filter((item) => isNegativeVisualStatement(item.statement))
      .map((item) => item.statement),
  );
  const positiveVisualItems = spec.visualConstraints.items.filter(
    (item) => !isNegativeVisualStatement(item.statement),
  );
  const visualExpressionNotes = dedupeStrings([
    ...designIntentions,
    ...positiveVisualItems.map((i) => `[${i.dimension}] ${i.statement}`),
    ...(spec.visualConstraints.themeMode !== 'UNRESOLVED'
      ? [`Requested theme mode: ${spec.visualConstraints.themeMode}`]
      : []),
  ]);

  const brandRestrictions = dedupeStrings([
    ...spec.technicalConstraints.constraints
      .filter((c) =>
        /\b(?:brand|logo|palette|color|font|typography|identity|style\s+guide|design\s+system|preserve)\b/i.test(
          c.statement,
        ),
      )
      .map((c) => c.statement),
    ...(spec.visualConstraints.preserveExistingIdentity
      ? ['Preserve existing brand and visual identity across modifications.']
      : []),
  ]);

  const positioningSignals = dedupeStrings(
    spec.businessGoals.goals
      .filter((g) =>
        /\b(?:brand|position|trust|premium|authority|differenti|awareness)\b/i.test(g.value),
      )
      .map((g) => g.value),
  );
  const differentiationSignals = dedupeStrings(
    [...attrs, ...positiveVisualItems.map((v) => v.statement)].filter((s) =>
      /\b(?:minimal|bold|editorial|swiss|brutal|luxury|playful|warm|industrial|technical|calm|modern|unique|distinct|bespoke|craft|refined)\b/i.test(
        s,
      ),
    ),
  );

  const hasFullBrand =
    attrs.length > 0 && (positiveVisualItems.length > 0 || explicitAvoidances.length > 0);
  const hasPartialBrand =
    attrs.length > 0 ||
    explicitAvoidances.length > 0 ||
    positiveVisualItems.length > 0 ||
    brandRestrictions.length > 0 ||
    spec.visualConstraints.themeMode !== 'UNRESOLVED';

  const status: BrandIdentityContextDimension['status'] = hasFullBrand
    ? 'STATED'
    : hasPartialBrand
      ? 'PARTIAL'
      : 'UNKNOWN';

  const findings: DesignContextFinding[] = [];
  const constraints: DesignContextConstraint[] = [];
  const unresolvedQuestions: string[] = [];
  const implications: DesignContextImplication[] = [];
  const limitations: string[] = [];

  if (status === 'UNKNOWN') {
    findings.push(
      makeFinding('BRD', 1, {
        statement:
          'No explicit brand personality traits, visual expression cues, or brand restrictions were stated.',
        factStatus: 'UNKNOWN',
        epistemicTier: 'SUBJECTIVE_PREFERENCE',
        confidence: 'UNKNOWN',
        sourceEvidence: 'spec.visualConstraints',
        limitations:
          'Do not fabricate brand tone or aesthetic personality when user input is silent.',
      }),
    );
    unresolvedQuestions.push(
      'What brand personality traits, voice, or visual qualities should the interface express — and which styles should be explicitly avoided?',
    );
  } else {
    if (attrs.length > 0) {
      findings.push(
        makeFinding('BRD', 1, {
          statement: `Brand personality attributes expressed: ${attrs.join(', ')}.`,
          factStatus: mapProvenanceToFactStatus(spec.visualConstraints.provenanceTag),
          epistemicTier: 'SUBJECTIVE_PREFERENCE',
          confidence: spec.visualConstraints.status === 'STATED' ? 'HIGH' : 'MEDIUM',
          sourceEvidence: 'spec.visualConstraints.brandPersonality',
        }),
      );
    }
    if (explicitAvoidances.length > 0) {
      findings.push(
        makeFinding('BRD', 2, {
          statement: `Explicit user visual/style avoidances recorded (${explicitAvoidances.length}): ${explicitAvoidances.join(' | ')}.`,
          factStatus: 'VERIFIED_FACT',
          epistemicTier: 'SUBJECTIVE_PREFERENCE',
          confidence: 'HIGH',
          sourceEvidence: 'spec.visualConstraints.items (negative statements)',
        }),
      );
    }
    if (
      attrs.length === 0 &&
      explicitAvoidances.length === 0 &&
      (brandRestrictions.length > 0 || visualExpressionNotes.length > 0)
    ) {
      findings.push(
        makeFinding('BRD', 1, {
          statement: `Partial brand constraints recorded without full personality traits: ${dedupeStrings([...brandRestrictions, ...visualExpressionNotes]).join(' | ')}.`,
          factStatus: 'VERIFIED_FACT',
          epistemicTier: 'SUBJECTIVE_PREFERENCE',
          confidence: 'MEDIUM',
          sourceEvidence: 'spec.visualConstraints / brand restrictions',
        }),
      );
    }
  }

  let cIdx = 1;
  for (const avoid of explicitAvoidances) {
    constraints.push(
      makeConstraint('BRD', cIdx++, {
        statement: avoid,
        binding: true,
        source: 'User visual constraint (explicit avoidance)',
        factStatus: 'VERIFIED_FACT',
      }),
    );
  }
  for (const br of brandRestrictions) {
    constraints.push(
      makeConstraint('BRD', cIdx++, {
        statement: br,
        binding: true,
        source: 'Specification brand/identity constraint',
        factStatus: 'VERIFIED_FACT',
      }),
    );
  }

  if (explicitAvoidances.length === 0 && status !== 'UNKNOWN') {
    unresolvedQuestions.push(
      'Are there any visual styles, themes, or patterns that would clash with your brand and should be explicitly prohibited?',
    );
  }

  implications.push(
    makeImplication('BRD', 1, {
      implication:
        status === 'UNKNOWN'
          ? 'Keep brand expression unassigned and request explicit direction before committing typography, color mood, or ornamentation.'
          : `Anchor visual direction filtering to stated brand cues (${attrs.join(', ') || 'explicit visual/theme rules'})${explicitAvoidances.length > 0 ? ' while strictly disqualifying explicit avoidances' : ''}.`,
      reason:
        status === 'UNKNOWN'
          ? 'Substituting generic default SaaS styling for missing brand identity collapses differentiation across unrelated products.'
          : 'Brand attributes and prohibitions are subjective user authority signals; downstream directions must express them without resorting to clichéd palettes.',
      affectedDimensions: ['brandIdentity', 'industry', 'existingVisualIdentity'],
      factStatus: status === 'UNKNOWN' ? 'UNKNOWN' : 'VERIFIED_FACT',
      directionGuidanceHint:
        explicitAvoidances.length > 0
          ? 'Enforce all explicit avoidances as hard filters before comparing candidate visual directions.'
          : 'Treat unstated brand preferences as open options, never implicit permissions for cliché styling.',
    }),
  );

  const antiStereotypeGuard =
    stereotypeGuards.length > 0
      ? `Avoid reductive clichés: ${stereotypeGuards.join('; ')}. Brand tone expresses attitude and pacing, not fixed color/font templates.`
      : 'Never reduce brand adjectives (e.g., luxury, minimal, technical, playful) to rigid templates such as black-and-gold, empty whitespace, mandatory dark mode, or neon gradients.';

  return {
    dimension: 'brandIdentity',
    status,
    personalityAttributes: attrs,
    explicitAvoidances,
    positioningSignals,
    differentiationSignals,
    visualExpressionNotes,
    brandRestrictions,
    antiStereotypeGuard,
    summary:
      status === 'UNKNOWN'
        ? 'Brand identity is unspecified; awaiting user direction to prevent generic defaults.'
        : `Brand identity (${status}): ${attrs.length} trait(s), ${explicitAvoidances.length} explicit avoidance(s), ${brandRestrictions.length} restriction(s).`,
    confidence: status === 'STATED' ? 'HIGH' : status === 'PARTIAL' ? 'MEDIUM' : 'UNKNOWN',
    origin: spec.visualConstraints.provenanceTag === 'CONFIRMED' ? 'USER_PREFERENCE' : 'UNRESOLVED',
    findings,
    constraints,
    unresolvedQuestions,
    implications,
    downstreamDesignGuidance: (() => {
      if (status === 'UNKNOWN') {
        return [
          'Request brand adjectives and explicit dislikes before finalizing visual direction.',
        ];
      }
      const items = dedupeStrings([
        ...(attrs.length > 0
          ? [
              `Translate [${attrs.join(', ')}] into typography pacing, surface rhythm, and motion tone — not cliché colors.`,
            ]
          : []),
        ...explicitAvoidances.map((a) => `Honor exclusion: ${a}`),
        ...brandRestrictions.map((r) => `Honor brand restriction: ${r}`),
        ...(attrs.length === 0 && explicitAvoidances.length === 0
          ? visualExpressionNotes.map((n) => `Preserve visual expression cue: ${n}`)
          : []),
      ]);
      return items.length > 0
        ? items
        : ['Clarify brand personality traits before committing final aesthetic tone.'];
    })(),
    limitations,
  };
}

export function buildAudienceDimension(ctx: DimensionBuilderContext): AudienceContextDimension {
  const { spec } = ctx;
  const aud = spec.targetAudience;

  const primaryRoles = dedupeStrings(aud.primaryUsers.map((u) => u.value));
  const secondaryRoles = dedupeStrings(aud.secondaryUsers.map((u) => u.value));
  const accessibilityNeeds = dedupeStrings(aud.accessibilityNeeds.map((u) => u.value));
  const deviceContext = dedupeStrings(aud.deviceContext.map((u) => u.value));
  const geographicOrLanguage = dedupeStrings(aud.geographicOrLanguage.map((u) => u.value));

  const behavioralExpectations: string[] = [];
  const interactionPreferences: string[] = [];

  if (aud.segmentType === 'B2B' || aud.segmentType === 'INTERNAL') {
    behavioralExpectations.push(
      'Repeated task efficiency, predictable layout landmarks, and clear status accountability (inferred from B2B/internal segment).',
    );
    interactionPreferences.push(
      'Efficient keyboard traversal, clear tabular comparison, and concise action labels where supported by workflow scope.',
    );
  } else if (aud.segmentType === 'B2C') {
    behavioralExpectations.push(
      'Rapid orientation and plain-language guidance without requiring prior training (inferred from consumer segment).',
    );
    interactionPreferences.push(
      'Forgiving validation feedback, accessible touch ergonomics on mobile devices, and transparent primary actions.',
    );
  } else if (aud.segmentType === 'B2B_AND_B2C') {
    behavioralExpectations.push(
      'Serve both first-time consumer orientation and repeat operator workflows without cluttering either path.',
    );
  }

  if (aud.technicalFamiliarity === 'TECHNICAL') {
    interactionPreferences.push(
      'Expose exact identifiers, keyboard shortcuts, and concise density without condescending helper copy.',
    );
  } else if (aud.technicalFamiliarity === 'BEGINNER') {
    interactionPreferences.push(
      'Prefer plain-language labels, progressive disclosure, and visible next-step guidance.',
    );
  } else if (aud.technicalFamiliarity === 'MIXED') {
    interactionPreferences.push(
      'Keep primary workflows approachable for non-specialists while surfacing advanced filters/details progressively.',
    );
  }

  const findings: DesignContextFinding[] = [];
  const constraints: DesignContextConstraint[] = [];
  const unresolvedQuestions: string[] = [];
  const implications: DesignContextImplication[] = [];
  const limitations: string[] = [
    'No demographic traits (age, gender, income, education, ethnicity) are inferred unless explicitly stated by the user.',
  ];

  if (aud.status === 'UNRESOLVED' && primaryRoles.length === 0) {
    findings.push(
      makeFinding('AUD', 1, {
        statement: 'Target audience roles, segment, and technical familiarity are unresolved.',
        factStatus: 'UNKNOWN',
        epistemicTier: 'EVIDENCE_SUPPORTED_HEURISTIC',
        confidence: 'UNKNOWN',
        sourceEvidence: 'spec.targetAudience',
      }),
    );
    unresolvedQuestions.push(
      'Who are the primary users (roles, expertise level, and primary device context), and are there specific accessibility needs to prioritize?',
    );
  } else {
    findings.push(
      makeFinding('AUD', 1, {
        statement: `Audience roles recorded — primary: [${primaryRoles.join(', ') || 'unspecified'}]; segment: ${aud.segmentType}; technical familiarity: ${aud.technicalFamiliarity}.`,
        factStatus: mapProvenanceToFactStatus(aud.provenanceTag),
        epistemicTier: 'EVIDENCE_SUPPORTED_HEURISTIC',
        confidence: aud.status === 'STATED' ? 'HIGH' : 'MEDIUM',
        sourceEvidence: 'spec.targetAudience.primaryUsers / segmentType / technicalFamiliarity',
      }),
    );
  }

  if (accessibilityNeeds.length > 0) {
    findings.push(
      makeFinding('AUD', 2, {
        statement: `Explicit audience accessibility needs stated: ${accessibilityNeeds.join('; ')}.`,
        factStatus: 'VERIFIED_FACT',
        epistemicTier: 'NORMATIVE_STANDARD',
        confidence: 'HIGH',
        sourceEvidence: 'spec.targetAudience.accessibilityNeeds',
        evidenceIds: [
          PHASE05_EVIDENCE.CONTRAST_TEXT_AA,
          PHASE05_EVIDENCE.KEYBOARD_AND_NAME_ROLE_VALUE,
        ],
      }),
    );
    constraints.push(
      makeConstraint('AUD', 1, {
        statement: `Design directly for stated audience accessibility needs: ${accessibilityNeeds.join('; ')}.`,
        binding: true,
        source: 'spec.targetAudience.accessibilityNeeds',
        factStatus: 'VERIFIED_FACT',
      }),
    );
  }

  if (deviceContext.length === 0) {
    unresolvedQuestions.push(
      'Which primary devices/viewports (mobile-first, desktop workstation, tablet, kiosk) dominate usage?',
    );
  }

  implications.push(
    makeImplication('AUD', 1, {
      implication:
        aud.status === 'UNRESOLVED'
          ? 'Keep information density balanced and copy plain-language until primary user expertise and devices are confirmed.'
          : `Calibrate terminology, density, and ergonomic affordances for ${primaryRoles.join(', ') || aud.segmentType} (familiarity: ${aud.technicalFamiliarity}).`,
      reason:
        aud.status === 'UNRESOLVED'
          ? 'Assuming expert shortcuts or beginner simplification without knowing user familiarity risks alienating the actual audience.'
          : 'Mismatched cognitive density and jargon directly degrade task completion and comprehension (cognitive chunking and Fitts’s law ergonomics).',
      affectedDimensions: ['audience', 'interactionComplexity', 'accessibilityRequirements'],
      factStatus: aud.status === 'UNRESOLVED' ? 'UNKNOWN' : 'CONTEXTUAL_INFERENCE',
      directionGuidanceHint:
        aud.technicalFamiliarity === 'TECHNICAL'
          ? 'Preserve high clarity and compact scannability for specialist workflows without forcing dark-mode clichés.'
          : 'Favor approachable hierarchy, explicit labels, and generous target acquisition.',
    }),
  );

  return {
    dimension: 'audience',
    status: aud.status,
    segmentType: aud.segmentType,
    technicalFamiliarity: aud.technicalFamiliarity,
    primaryRoles,
    secondaryRoles,
    accessibilityNeeds,
    behavioralExpectations,
    interactionPreferences,
    deviceContext,
    geographicOrLanguage,
    fabricationGuard:
      'Zero fabricated demographics: only stated roles, segment, familiarity, accessibility needs, device context, and locale/language are reported.',
    summary:
      primaryRoles.length > 0
        ? `Audience (${aud.status}): ${primaryRoles.join(', ')} (${aud.segmentType}, ${aud.technicalFamiliarity}).`
        : `Audience (${aud.status}): segment=${aud.segmentType}, familiarity=${aud.technicalFamiliarity}.`,
    confidence:
      aud.status === 'STATED' ? 'HIGH' : aud.status === 'PARTIALLY_INFERRED' ? 'MEDIUM' : 'UNKNOWN',
    origin: aud.provenanceTag === 'CONFIRMED' ? 'EXPLICIT_USER_REQUIREMENT' : 'UNRESOLVED',
    findings,
    constraints,
    unresolvedQuestions,
    implications,
    downstreamDesignGuidance: dedupeStrings([
      ...(accessibilityNeeds.length > 0
        ? [
            `Explicit audience accessibility requirements govern contrast, interaction, and motion: ${accessibilityNeeds.join('; ')}.`,
          ]
        : []),
      ...interactionPreferences.slice(0, 2),
      ...(interactionPreferences.length === 0
        ? [
            'Confirm audience expertise and device mix before fixing density or touch-target strategy.',
          ]
        : []),
    ]),
    limitations,
  };
}

export function buildProductMaturityDimension(
  ctx: DimensionBuilderContext,
): ProductMaturityContextDimension {
  const { spec, projectAnalysis, corpusText } = ctx;
  const evidenceSignals: string[] = [];
  const findings: DesignContextFinding[] = [];
  const unresolvedQuestions: string[] = [];
  const implications: DesignContextImplication[] = [];
  const limitations: string[] = [
    'Maturity classification reflects observable lifecycle/codebase evidence only and cannot detect unstated org history, user count, or production traffic.',
  ];

  const explicitPrototype =
    /\b(?:prototype|proof\s+of\s+concept|\bpoc\b|hackathon|throwaway|experiment)\b/i.test(
      corpusText,
    );
  const explicitMvp =
    /\b(?:\bmvp\b|minimum\s+viable|early[- ]stage|v0|first\s+version|launch\s+v1)\b/i.test(
      corpusText,
    );
  const explicitEstablished =
    /\b(?:established\s+(?:product|system|platform)|mature\s+(?:product|system)|production\s+(?:system|platform)|legacy\s+(?:app|system|codebase)|multi[- ]year|enterprise\s+design\s+system)\b/i.test(
      corpusText,
    );

  let stage: ProductMaturityStage = 'UNKNOWN';
  let status: ProductMaturityContextDimension['status'] = 'UNKNOWN';
  let isUncertain = true;

  if (projectAnalysis) {
    const a = projectAnalysis.analysis;
    const routes = a.architecture.routes.length;
    const components = a.architecture.components.length;
    const testsCount = a.dependencies.tools.testFrameworks.length;
    const hasTestScript = Boolean(a.dependencies.scripts['test']);
    const lintersCount = a.dependencies.tools.linters.length;
    const hasTokens = a.architecture.styling.hasDesignTokens;
    const tokenTotal = a.architecture.styling.tokenDetails?.totalTokensDetected ?? 0;
    const dsCount = a.architecture.styling.detectedDesignSystems.length;

    evidenceSignals.push(`Phase 06 scan: ${routes} route(s), ${components} component(s).`);
    evidenceSignals.push(
      `Tooling: ${testsCount} test framework(s) (test script: ${hasTestScript ? 'yes' : 'no'}), ${lintersCount} linter(s).`,
    );
    evidenceSignals.push(
      `Design system/tokens: ${dsCount} detected design system(s), hasDesignTokens=${hasTokens}, totalTokensDetected=${tokenTotal}.`,
    );
    if (a.projectIdentity.workspace.isMonorepo) {
      evidenceSignals.push(
        `Monorepo workspace (${a.projectIdentity.workspace.type}, ${a.projectIdentity.workspace.packagesCount} package(s)).`,
      );
    }
    if (a.git.isGitRepository) {
      evidenceSignals.push(
        `Git repository detected (branch: ${a.git.currentBranch ?? 'unknown'}).`,
      );
    }

    const isFailedScan = a.status === 'FAILED' || a.coverage.totalFilesScanned === 0;
    const isPartialScan = a.status === 'PARTIAL' || isFailedScan;
    const hasQualityGate = testsCount > 0 || hasTestScript || lintersCount > 0;
    const hasSubstantialSystem = dsCount > 0 || (hasTokens && tokenTotal >= 10);
    const hasEstablishedFootprint =
      hasSubstantialSystem &&
      (routes >= 8 || components >= 15) &&
      (testsCount > 0 || hasTestScript);

    if (isFailedScan && !explicitPrototype && !explicitMvp && !explicitEstablished) {
      stage = 'UNKNOWN';
      status = 'UNKNOWN';
      isUncertain = true;
      evidenceSignals.push(
        `Phase 06 scan failed or scanned 0 files (status=${a.status}, scanned=${a.coverage.totalFilesScanned}); refusing to infer lifecycle stage.`,
      );
    } else if (explicitPrototype) {
      stage = 'PROTOTYPE';
      status = hasEstablishedFootprint ? 'PARTIAL_EVIDENCE' : 'EVIDENCE_SUPPORTED';
      isUncertain = isPartialScan || hasEstablishedFootprint;
      evidenceSignals.push(
        hasEstablishedFootprint
          ? 'Explicit prototype/POC indicator conflicts with established-scale codebase markers; human clarification required.'
          : 'Explicit prototype/POC indicator stated in specification.',
      );
    } else if (hasEstablishedFootprint) {
      stage = 'ESTABLISHED_SYSTEM';
      status = isPartialScan ? 'PARTIAL_EVIDENCE' : 'EVIDENCE_SUPPORTED';
      isUncertain = isPartialScan;
    } else if (
      (routes >= 4 || components >= 6 || a.projectIdentity.workspace.isMonorepo) &&
      hasQualityGate
    ) {
      stage = 'GROWING_PRODUCT';
      status = isPartialScan ? 'PARTIAL_EVIDENCE' : 'EVIDENCE_SUPPORTED';
      isUncertain = isPartialScan || !hasTokens;
    } else if (isFailedScan && explicitMvp) {
      stage = 'MVP';
      status = 'PARTIAL_EVIDENCE';
      isUncertain = true;
      evidenceSignals.push('Explicit MVP indicator stated in specification; scan failed.');
    } else if (isFailedScan && explicitEstablished) {
      stage = 'ESTABLISHED_SYSTEM';
      status = 'PARTIAL_EVIDENCE';
      isUncertain = true;
      evidenceSignals.push(
        'Explicit established-system indicator stated in specification; scan failed.',
      );
    } else if (routes <= 1 && components <= 2 && !hasQualityGate && !hasTokens) {
      stage = 'PROTOTYPE';
      status = 'PARTIAL_EVIDENCE';
      isUncertain = true;
      evidenceSignals.push(
        'Minimal route/component footprint without tests or tokens suggests early prototype (unconfirmed lifecycle).',
      );
    } else if (explicitMvp) {
      stage = 'MVP';
      status = 'EVIDENCE_SUPPORTED';
      isUncertain = isPartialScan;
      evidenceSignals.push('Explicit MVP indicator stated in specification.');
    } else {
      stage = 'MVP';
      status = 'PARTIAL_EVIDENCE';
      isUncertain = true;
      evidenceSignals.push(
        'Codebase footprint indicates active early-to-mid implementation without full system/test maturity markers.',
      );
    }

    if (isPartialScan) {
      limitations.push(
        `Phase 06 analysis status is '${a.status}'; maturity signals may omit unscanned routes, tests, or tokens.`,
      );
    }
  } else {
    if (spec.productContext.brownfieldProject) {
      const bf = spec.productContext.brownfieldProject;
      evidenceSignals.push(
        `Spec brownfield summary: ${bf.existingRoutesCount} route(s), ${bf.existingComponentsCount} component(s), status=${bf.analysisStatus}.`,
      );
    }
    if (explicitPrototype) {
      stage = 'PROTOTYPE';
      status = 'EVIDENCE_SUPPORTED';
      isUncertain = false;
      evidenceSignals.push('Explicit prototype/POC indicator stated by user.');
    } else if (explicitMvp) {
      stage = 'MVP';
      status = 'EVIDENCE_SUPPORTED';
      isUncertain = false;
      evidenceSignals.push('Explicit MVP/first-version indicator stated by user.');
    } else if (explicitEstablished) {
      stage = 'ESTABLISHED_SYSTEM';
      status = 'EVIDENCE_SUPPORTED';
      isUncertain = false;
      evidenceSignals.push('Explicit established/mature/legacy platform indicator stated by user.');
    } else if (spec.productContext.brownfieldProject) {
      stage = 'UNKNOWN';
      status = 'PARTIAL_EVIDENCE';
      isUncertain = true;
      evidenceSignals.push(
        'Brownfield summary exists without full Phase 06 tooling/token/test scan; refusing to guess lifecycle stage.',
      );
    }
  }

  if (stage === 'UNKNOWN') {
    findings.push(
      makeFinding('MAT', 1, {
        statement:
          'Product maturity stage cannot be determined reliably from available evidence; classified as UNKNOWN rather than guessed.',
        factStatus: 'UNKNOWN',
        epistemicTier: 'CONTEXTUAL_CONVENTION',
        confidence: 'UNKNOWN',
        sourceEvidence: projectAnalysis ? 'Phase 06 scan' : 'spec.productContext',
      }),
    );
    unresolvedQuestions.push(
      'What lifecycle stage is this product in (prototype, MVP, growing product, or established system with active users)?',
    );
  } else {
    findings.push(
      makeFinding('MAT', 1, {
        statement: `Observable product maturity stage: ${stage} (uncertain=${isUncertain}).`,
        factStatus:
          status === 'EVIDENCE_SUPPORTED' && !isUncertain
            ? 'VERIFIED_FACT'
            : 'CONTEXTUAL_INFERENCE',
        epistemicTier: 'CONTEXTUAL_CONVENTION',
        confidence: isUncertain ? 'LOW' : 'HIGH',
        sourceEvidence: evidenceSignals.join(' | '),
      }),
    );
  }

  implications.push(
    makeImplication('MAT', 1, {
      implication:
        stage === 'ESTABLISHED_SYSTEM'
          ? 'Favor incremental token/pattern alignment and regression discipline over disruptive structural rewrites.'
          : stage === 'PROTOTYPE' || stage === 'MVP'
            ? 'Prioritize lean primitive + semantic foundations (avoiding heavy component-token over-abstraction) without compromising accessibility or visual polish.'
            : 'Match design-system abstraction depth to confirmed product lifecycle once maturity is clarified.',
      reason:
        stage === 'ESTABLISHED_SYSTEM'
          ? 'Established systems carry active user habits and shared component dependencies where churn incurs high migration cost.'
          : stage === 'PROTOTYPE' || stage === 'MVP'
            ? 'Small systems (<20 components) remain faster and clearer with primitive and semantic token tiers rather than premature multi-layer abstraction.'
            : 'Right-sizing token and pattern architecture requires distinguishing throwaway exploration from multi-team maintenance.',
      affectedDimensions: ['productMaturity', 'existingVisualIdentity', 'interactionComplexity'],
      factStatus: stage === 'UNKNOWN' ? 'UNKNOWN' : 'CONTEXTUAL_INFERENCE',
      directionGuidanceHint:
        'Never treat early maturity as an excuse for poor contrast, broken states, or generic low-craft UI.',
    }),
  );

  return {
    dimension: 'productMaturity',
    status,
    stage,
    evidenceSignals,
    isUncertain,
    qualityIndependenceNote:
      'Product maturity reflects lifecycle evidence and operational scale ONLY; it is never a measure of visual craft, usability, or accessibility quality.',
    summary:
      stage === 'UNKNOWN'
        ? 'Product maturity is UNKNOWN (insufficient observable lifecycle evidence).'
        : `Product maturity: ${stage} (${status}, uncertain=${isUncertain}).`,
    confidence: stage === 'UNKNOWN' ? 'UNKNOWN' : isUncertain ? 'LOW' : 'HIGH',
    origin: projectAnalysis
      ? 'EXISTING_PROJECT_FACT'
      : stage === 'UNKNOWN'
        ? 'UNRESOLVED'
        : 'EXPLICIT_USER_REQUIREMENT',
    findings,
    constraints: [],
    unresolvedQuestions,
    implications,
    downstreamDesignGuidance:
      stage === 'ESTABLISHED_SYSTEM'
        ? ['Preserve proven patterns and plan changes incrementally with regression coverage.']
        : [
            'Apply full WCAG 2.2 AA and intentional visual direction regardless of lifecycle stage.',
            'Scale token layer count to actual component count (primitive + semantic before component tier).',
          ],
    limitations,
  };
}

export function buildContentVolumeDimension(
  ctx: DimensionBuilderContext,
): ContentVolumeContextDimension {
  const { spec, projectAnalysis } = ctx;
  const confirmedPages = spec.requiredPages.confirmed.length;
  const proposedPages = spec.requiredPages.proposed.length;
  const unresolvedPages = spec.requiredPages.unresolved.length;
  const brownfieldPageRoutes =
    projectAnalysis?.analysis.architecture.routes.filter(
      (r) => r.type === 'page' || r.type === 'layout' || r.type === 'static',
    ).length ??
    spec.productContext.brownfieldProject?.existingRoutesCount ??
    0;

  const confirmedOrBrownfieldPages = Math.max(confirmedPages, brownfieldPageRoutes);
  const estimatedPageCount = confirmedOrBrownfieldPages;
  const unresolvedEntityCount = spec.technicalConstraints.dataIntegrations.filter(
    (d) => d.dataSourceStatus === 'UNRESOLVED_INTEGRATION',
  ).length;
  const estimatedDataEntityCount =
    spec.technicalConstraints.dataIntegrations.length - unresolvedEntityCount;
  const uniqueDecomposedComps = new Set(
    spec.functionalRequirements.items.flatMap((r) => r.decomposedComponentIds),
  ).size;
  const estimatedComponentCount = Math.max(
    projectAnalysis?.analysis.architecture.components.length ?? 0,
    uniqueDecomposedComps,
    spec.productContext.brownfieldProject?.existingComponentsCount ?? 0,
  );
  const confirmedContentTypes = dedupeStrings(
    spec.visualConstraints.contentAssets
      .filter((c) => c.classification === 'PROVIDED' || c.origin === 'EXPLICIT_USER_REQUIREMENT')
      .map((c) => c.type),
  );
  const contentTypes = dedupeStrings(spec.visualConstraints.contentAssets.map((c) => c.type));

  const hasAnySignal =
    confirmedPages > 0 ||
    brownfieldPageRoutes > 0 ||
    estimatedDataEntityCount > 0 ||
    estimatedComponentCount > 0 ||
    confirmedContentTypes.length > 0;

  const hasDenseContent =
    contentTypes.includes('tables-and-charts') ||
    estimatedDataEntityCount >= 3 ||
    spec.productContext.primaryCategory === 'dashboards' ||
    spec.productContext.primaryCategory === 'administration' ||
    spec.productContext.secondaryCategories.includes('dashboards') ||
    spec.productContext.secondaryCategories.includes('administration');

  let tier: ContentVolumeContextDimension['tier'] = 'UNKNOWN';
  if (!hasAnySignal) {
    tier = 'UNKNOWN';
  } else if (
    estimatedPageCount >= 20 ||
    estimatedDataEntityCount >= 8 ||
    estimatedComponentCount >= 40
  ) {
    tier = 'MASSIVE';
  } else if (
    estimatedPageCount >= 8 ||
    estimatedDataEntityCount >= 4 ||
    estimatedComponentCount >= 16
  ) {
    tier = 'HIGH';
  } else if (
    estimatedPageCount >= 3 ||
    estimatedDataEntityCount >= 2 ||
    estimatedComponentCount >= 5
  ) {
    tier = 'MODERATE';
  } else {
    tier = 'MINIMAL';
  }

  const densityExpectation: ContentVolumeContextDimension['densityExpectation'] =
    tier === 'UNKNOWN'
      ? 'UNKNOWN'
      : hasDenseContent || tier === 'MASSIVE'
        ? 'DENSE'
        : tier === 'HIGH' || tier === 'MODERATE'
          ? 'BALANCED'
          : 'SPACIOUS';

  const hierarchyNeeds: string[] = [];
  const discoverabilityNeeds: string[] = [];
  const scalabilityNotes: string[] = [];

  if (tier === 'HIGH' || tier === 'MASSIVE') {
    hierarchyNeeds.push(
      'Multi-level headings, scoped section landmarks, and chunked navigation groups (3–5 top-level clusters).',
    );
    discoverabilityNeeds.push(
      'Persistent navigation hierarchy, search/filter affordances, and breadcrumb or section-anchor orientation.',
    );
    scalabilityNotes.push(
      'Use container-responsive cards/panels and pagination/virtualization strategies when record counts grow.',
    );
  } else if (tier === 'MODERATE') {
    hierarchyNeeds.push(
      'Clear primary vs secondary section cadence supporting F-pattern or grid scanning.',
    );
    discoverabilityNeeds.push(
      'Concise top navigation (<= 6 primary links) with predictable route labels.',
    );
    scalabilityNotes.push(
      'Design navigation and token spacing so adding new pages/categories does not require layout rework.',
    );
  } else if (tier === 'MINIMAL') {
    hierarchyNeeds.push(
      'Strong single-view focal hierarchy keeping key message and action immediately scannable.',
    );
    discoverabilityNeeds.push(
      'Flat navigation without unnecessary mega-menus or redundant search bars.',
    );
  }

  if (contentTypes.includes('tables-and-charts')) {
    hierarchyNeeds.push(
      'Tabular numerals, explicit units/labels, and clear chart/table summary hierarchy.',
    );
  }
  if (
    contentTypes.includes('headings-and-copy') ||
    spec.productContext.primaryCategory === 'editorial'
  ) {
    hierarchyNeeds.push(
      'Constrained reading measure (45–75ch) with scaled leading for prose comprehension.',
    );
  }

  const findings: DesignContextFinding[] = [];
  const unresolvedQuestions: string[] = [];
  const implications: DesignContextImplication[] = [];
  const limitations: string[] = [];

  if (tier === 'UNKNOWN') {
    findings.push(
      makeFinding('VOL', 1, {
        statement:
          'Content volume and entity counts are unresolved; refusing to assume brochure vs high-volume scale.',
        factStatus: 'UNKNOWN',
        epistemicTier: 'EVIDENCE_SUPPORTED_HEURISTIC',
        confidence: 'UNKNOWN',
        sourceEvidence:
          'spec.requiredPages / visualConstraints.contentAssets / technicalConstraints.dataIntegrations',
      }),
    );
    if (proposedPages > 0 || unresolvedPages > 0 || unresolvedEntityCount > 0) {
      limitations.push(
        `Excluded ${proposedPages} proposed page(s), ${unresolvedPages} unresolved page(s), and ${unresolvedEntityCount} unresolved data entity/entities from volume sizing so unconfirmed scope does not inflate density estimates.`,
      );
    }
    unresolvedQuestions.push(
      'Roughly how many pages, content types, and repeating records (catalog items, rows, articles) must the interface accommodate?',
    );
  } else {
    findings.push(
      makeFinding('VOL', 1, {
        statement: `Content volume tier '${tier}' derived from ${confirmedPages} confirmed page(s), ${proposedPages} proposed page(s), ${brownfieldPageRoutes} brownfield page/layout route(s), ${estimatedDataEntityCount} data entity/entities, and ${estimatedComponentCount} component(s).`,
        factStatus:
          confirmedPages > 0 || brownfieldPageRoutes > 0 ? 'VERIFIED_FACT' : 'CONTEXTUAL_INFERENCE',
        epistemicTier: 'EVIDENCE_SUPPORTED_HEURISTIC',
        confidence: confirmedPages > 0 || brownfieldPageRoutes > 0 ? 'MEDIUM' : 'LOW',
        sourceEvidence: 'spec.requiredPages / dataIntegrations / Phase 06 routes & components',
        evidenceIds: [PHASE05_EVIDENCE.COGNITIVE_CHUNKING, PHASE05_EVIDENCE.F_PATTERN_SCANNING],
      }),
    );
    if (proposedPages > 0) {
      limitations.push(
        `Estimated page count includes ${proposedPages} proposed (non-confirmed) page(s); confirm scope before locking navigation architecture.`,
      );
    }
  }

  implications.push(
    makeImplication('VOL', 1, {
      implication:
        tier === 'UNKNOWN'
          ? 'Confirm realistic content inventory and record scale before fixing whitespace ratio or navigation depth.'
          : `Plan ${densityExpectation.toLowerCase()} density cadence and ${tier === 'HIGH' || tier === 'MASSIVE' ? 'hierarchical discoverability' : 'concise navigation'} matching actual content volume (${tier}).`,
      reason:
        tier === 'UNKNOWN'
          ? 'Designing a spacious single-page composition for an eventual 200-record catalog forces painful structural rework.'
          : `Working memory parses grouped clusters of 3–5 chunks effectively; matching layout density to '${tier}' content avoids both wasted whitespace and cramped overflow.`,
      affectedDimensions: ['contentVolume', 'interactionComplexity', 'brandIdentity'],
      factStatus: tier === 'UNKNOWN' ? 'UNKNOWN' : 'CONTEXTUAL_INFERENCE',
      directionGuidanceHint:
        densityExpectation === 'DENSE'
          ? 'Favor directions capable of compact scannability and tabular alignment without abandoning contrast.'
          : 'Keep reading rhythm and container responsiveness adaptable to growing content.',
    }),
  );

  return {
    dimension: 'contentVolume',
    status:
      tier === 'UNKNOWN'
        ? 'UNKNOWN'
        : confirmedPages > 0 || brownfieldPageRoutes > 0
          ? 'EVIDENCE_SUPPORTED'
          : 'PARTIAL_EVIDENCE',
    tier,
    estimatedPageCount,
    estimatedDataEntityCount,
    estimatedComponentCount,
    contentTypes,
    densityExpectation,
    hierarchyNeeds,
    discoverabilityNeeds,
    scalabilityNotes,
    summary:
      tier === 'UNKNOWN'
        ? 'Content volume is UNKNOWN; insufficient page, asset, and entity evidence.'
        : `Content volume: ${tier} (~${estimatedPageCount} page(s), ${estimatedDataEntityCount} data entity/entities, density=${densityExpectation}).`,
    confidence:
      tier === 'UNKNOWN'
        ? 'UNKNOWN'
        : confirmedPages > 0 || brownfieldPageRoutes > 0
          ? 'MEDIUM'
          : 'LOW',
    origin:
      brownfieldPageRoutes > 0
        ? 'EXISTING_PROJECT_FACT'
        : confirmedPages > 0
          ? 'EXPLICIT_USER_REQUIREMENT'
          : 'UNRESOLVED',
    findings,
    constraints: [],
    unresolvedQuestions,
    implications,
    downstreamDesignGuidance: dedupeStrings([
      ...hierarchyNeeds.slice(0, 2),
      ...discoverabilityNeeds.slice(0, 1),
      ...(hierarchyNeeds.length === 0 && discoverabilityNeeds.length === 0
        ? ['Confirm page count and content types before fixing layout grid density.']
        : []),
    ]),
    limitations,
  };
}
