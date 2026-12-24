import type {
  ClarificationQuestion,
  ProjectAnalysisResult,
  RequirementAmbiguity,
  RequirementAssumption,
  RequirementConflict,
  RequirementIntelligenceContent,
  RequirementIntelligenceResult,
  RequirementTraceEntry,
} from '@uiforge/contracts';
import type { ExtractedDimensions } from './extractor.js';
import type { NormalizedRequirementContext } from './types.js';

const AMBIGUOUS_PHRASES: Array<{
  phrase: string;
  regex: RegExp;
  dimension: string;
  possibleInterpretation: string;
  unresolvedAspect: string;
  impact: RequirementAmbiguity['impact'];
}> = [
  {
    phrase: 'modern design',
    regex: /\bmodern\s+(?:design|website|ui|look|interface)\b/i,
    dimension: 'visualPreferences',
    possibleInterpretation: 'Clean hierarchy, fluid responsive layout, and disciplined typography.',
    unresolvedAspect:
      'Exact aesthetic direction (editorial, minimalist, bold, high-density), palette, and typography.',
    impact: 'NON_BLOCKING',
  },
  {
    phrase: 'professional website',
    regex: /\bprofessional\s+(?:design|website|ui|look|interface)\b/i,
    dimension: 'brandPersonality',
    possibleInterpretation:
      'Structured alignment, restrained palette, readable contrast, and credible tone.',
    unresolvedAspect: 'Industry-specific positioning and brand personality boundaries.',
    impact: 'NON_BLOCKING',
  },
  {
    phrase: 'make it premium',
    regex: /\b(?:make\s+it\s+)?(?:premium|high-?end|luxury)\b/i,
    dimension: 'brandPersonality',
    possibleInterpretation:
      'Refined typography, intentional composition, and strong product imagery.',
    unresolvedAspect:
      'Color mood, imagery style, and visual density (never assumed to be black/gold).',
    impact: 'NON_BLOCKING',
  },
  {
    phrase: 'fast and lightweight',
    regex: /\bfast\s+and\s+lightweight\b/i,
    dimension: 'existingConstraints',
    possibleInterpretation:
      'Minimize client JS bundle, defer heavy assets, and optimize loading states.',
    unresolvedAspect:
      'Measurable performance targets (e.g., LCP/bundle budget) and target devices/networks.',
    impact: 'NON_BLOCKING',
  },
  {
    phrase: 'fully responsive',
    regex: /\bfully\s+responsive\b/i,
    dimension: 'visualPreferences',
    possibleInterpretation:
      'Support mobile, tablet, and desktop layouts without horizontal overflow.',
    unresolvedAspect:
      'Priority viewports and any mobile-specific navigation or data-table compromises.',
    impact: 'OPTIONAL',
  },
  {
    phrase: 'improve everything',
    regex: /\bimprove\s+everything\b/i,
    dimension: 'scope',
    possibleInterpretation:
      'General UX, visual hierarchy, responsiveness, and accessibility polish.',
    unresolvedAspect:
      'Specific pages, workflows, or metrics in scope vs code areas that must remain untouched.',
    impact: 'BLOCKING',
  },
  {
    phrase: 'add all necessary features',
    regex: /\badd\s+all\s+(?:necessary|needed|standard)\s+features\b/i,
    dimension: 'functionalRequirements',
    possibleInterpretation: 'Include core features typical of the product category.',
    unresolvedAspect:
      'Exact MVP feature boundary (auth, payments, search, admin, backend integrations).',
    impact: 'BLOCKING',
  },
  {
    phrase: 'like a popular application',
    regex:
      /\b(?:like|similar\s+to)\s+(?:a\s+popular\s+app(?:lication)?|the\s+best\s+app|amazon|stripe|linear|notion|apple|zara|airbnb)\b/i,
    dimension: 'visualPreferences',
    possibleInterpretation: 'Reference benchmark indicating usability or aesthetic qualities.',
    unresolvedAspect:
      'Which specific interaction, layout, or visual qualities to draw from (without copying branding/assets).',
    impact: 'NON_BLOCKING',
  },
];

export interface ReconciliationResult {
  ambiguities: RequirementAmbiguity[];
  conflicts: RequirementConflict[];
  assumptions: RequirementAssumption[];
  clarificationQuestions: ClarificationQuestion[];
  readiness: RequirementIntelligenceContent['readiness'];
  traceability: RequirementTraceEntry[];
  acceptanceCriteria: string[];
}

/**
 * Detects ambiguities, contradictions, and brownfield conflicts; synthesizes reversible
 * assumptions and high-value clarification questions; evaluates deterministic readiness.
 */
export function reconcileRequirements(
  ctx: NormalizedRequirementContext,
  dims: ExtractedDimensions,
  projectAnalysis?: ProjectAnalysisResult,
  previousResult?: RequirementIntelligenceResult,
): ReconciliationResult {
  const text = ctx.lowerText;
  const brownfield = projectAnalysis?.analysis;

  // ------------------------------------------------------------------
  // 1. INCREMENTAL REFINEMENT: preserve confirmed decisions from previousResult
  // ------------------------------------------------------------------
  if (previousResult) {
    mergePreviousConfirmedDecisions(dims, previousResult.requirements);
  }

  // ------------------------------------------------------------------
  // 2. AMBIGUITY DETECTION
  // ------------------------------------------------------------------
  const ambiguities: RequirementAmbiguity[] = [];
  for (const rule of AMBIGUOUS_PHRASES) {
    if (rule.regex.test(text)) {
      ambiguities.push({
        id: `AMB-${String(ambiguities.length + 1).padStart(2, '0')}`,
        phrase: rule.phrase,
        dimension: rule.dimension,
        possibleInterpretation: rule.possibleInterpretation,
        unresolvedAspect: rule.unresolvedAspect,
        impact: rule.impact,
      });
    }
  }
  if (dims.productCategory.unresolvedAmbiguity) {
    ambiguities.push({
      id: `AMB-${String(ambiguities.length + 1).padStart(2, '0')}`,
      phrase: dims.productCategory.primary,
      dimension: 'productCategory',
      possibleInterpretation: `Treated tentatively as '${dims.productCategory.primary}'.`,
      unresolvedAspect: dims.productCategory.unresolvedAmbiguity,
      impact: 'BLOCKING',
    });
  }

  // ------------------------------------------------------------------
  // 3. CONTRADICTION / CONFLICT DETECTION
  // ------------------------------------------------------------------
  const conflicts: RequirementConflict[] = [];
  const addConflict = (c: Omit<RequirementConflict, 'id'>): void => {
    if (conflicts.some((existing) => existing.summary === c.summary)) return;
    conflicts.push({
      id: `CNF-${String(conflicts.length + 1).padStart(2, '0')}`,
      ...c,
    });
  };

  const hasReqTech = (name: string): boolean =>
    dims.technologyRestrictions.items.some(
      (t) => t.status === 'USER_REQUIRED' && t.technology.toLowerCase().includes(name),
    );
  const hasBanTech = (name: string): boolean =>
    dims.technologyRestrictions.items.some(
      (t) => t.status === 'USER_PROHIBITED' && t.technology.toLowerCase().includes(name),
    );

  // Conflict A: React/Next/Vue/Svelte required vs JavaScript prohibited
  if (
    (hasReqTech('react') || hasReqTech('next') || hasReqTech('vue') || hasReqTech('svelte')) &&
    hasBanTech('javascript')
  ) {
    addConflict({
      summary: 'JavaScript-based frontend framework required while JavaScript is prohibited.',
      leftRequirement: 'Use React/Next.js/Vue/Svelte framework',
      rightRequirement: 'Prohibit JavaScript',
      impact: 'CRITICAL',
      category: 'TECHNOLOGY',
      resolutionGuidance:
        'Clarify whether TypeScript source files compiling to JS are acceptable, or choose a non-JS constraint target.',
    });
  }

  // Conflict B: Same technology both required and prohibited
  for (const reqItem of dims.technologyRestrictions.items.filter(
    (t) => t.status === 'USER_REQUIRED',
  )) {
    const banMatch = dims.technologyRestrictions.items.find(
      (t) =>
        t.status === 'USER_PROHIBITED' &&
        t.technology.toLowerCase() === reqItem.technology.toLowerCase(),
    );
    if (banMatch) {
      addConflict({
        summary: `Technology '${reqItem.technology}' is both required and prohibited.`,
        leftRequirement: reqItem.sourceEvidence,
        rightRequirement: banMatch.sourceEvidence,
        impact: 'CRITICAL',
        category: 'TECHNOLOGY',
        resolutionGuidance: `Confirm whether '${reqItem.technology}' is mandatory or banned before implementation.`,
      });
    }
  }

  // Conflict C: Preserve existing layout vs redesign every page
  if (
    /\b(?:preserve|keep|do\s+not\s+change|maintain)\s+(?:the\s+)?existing\s+(?:layout|design|ui)\b/i.test(
      text,
    ) &&
    /\b(?:redesign|replace|rebuild|overhaul)\s+(?:every|all)\s+pages?\b/i.test(text)
  ) {
    addConflict({
      summary: 'Requirement asks to preserve existing layout while also redesigning every page.',
      leftRequirement: 'Preserve existing layout/design',
      rightRequirement: 'Redesign every page',
      impact: 'HIGH',
      category: 'SCOPE',
      resolutionGuidance:
        'Specify which routes/components must be preserved verbatim and which are authorized for redesign.',
    });
  }

  // Conflict D: No authentication vs private user accounts
  if (
    /\b(?:no|without|don'?t\s+need)\s+(?:auth(?:entication)?|login)\b/i.test(text) &&
    /\bprivate\s+(?:user\s+)?accounts?|protected\s+(?:dashboard|routes|pages)|user-specific\s+saved\s+data\b/i.test(
      text,
    )
  ) {
    addConflict({
      summary:
        'Authentication is excluded while private user accounts or protected views are requested.',
      leftRequirement: 'No authentication',
      rightRequirement: 'Private user accounts / protected content',
      impact: 'CRITICAL',
      category: 'SECURITY',
      resolutionGuidance:
        'Private user data requires authentication and access control. Confirm whether accounts are out of scope or auth is required.',
    });
  }

  // Conflict E: No external dependencies vs requiring a specific third-party library
  if (/\b(?:no|zero|without)\s+external\s+(?:dependencies|packages|libraries)\b/i.test(text)) {
    const specificExt = dims.technologyRestrictions.items.filter(
      (t) =>
        t.status === 'USER_REQUIRED' &&
        t.area !== 'package-installation' &&
        t.area !== 'language' &&
        t.area !== 'hosting',
    );
    if (specificExt.length > 0) {
      addConflict({
        summary: `External dependencies are prohibited while '${specificExt.map((e) => e.technology).join(', ')}' is requested.`,
        leftRequirement: 'No external dependencies',
        rightRequirement: `Require ${specificExt.map((e) => e.technology).join(', ')}`,
        impact: 'HIGH',
        category: 'TECHNOLOGY',
        resolutionGuidance:
          'Allowlist required packages explicitly or remove them in favor of native browser/platform APIs.',
      });
    }
  }

  // Conflict F: Dark-only vs light theme
  if (
    /\b(?:dark-?only|only\s+dark(?:\s+mode|\s+theme)?|no\s+light\s+(?:mode|theme))\b/i.test(text) &&
    /\b(?:light\s+(?:mode|theme)|both\s+themes|light\s+and\s+dark)\b/i.test(text)
  ) {
    addConflict({
      summary: 'Dark-only theme conflicts with a requested light-theme experience.',
      leftRequirement: 'Dark-only theme',
      rightRequirement: 'Light theme / dual theme',
      impact: 'MEDIUM',
      category: 'DESIGN',
      resolutionGuidance: 'Choose a single dark theme or approve dual light/dark semantic tokens.',
    });
  }

  // Conflict G: Minimal interface vs excessive simultaneous information
  if (
    /\b(?:minimal|minimalist|ultra[\s-]clean|simple)\b/i.test(text) &&
    /\b(?:all\s+(?:data|metrics|details|information)\s+(?:at\s+once|simultaneously|on\s+one\s+screen)|maximum\s+information\s+density)\b/i.test(
      text,
    )
  ) {
    addConflict({
      summary:
        'Minimal visual aesthetic conflicts with showing all data simultaneously on one screen.',
      leftRequirement: 'Minimal / uncluttered interface',
      rightRequirement: 'Maximum simultaneous information density',
      impact: 'MEDIUM',
      category: 'DESIGN',
      resolutionGuidance:
        'Use progressive disclosure (summary cards with drill-down drawers) or explicitly prioritize dense dashboard layout.',
    });
  }

  // Conflict H: Brownfield existing stack vs conflicting explicit user technology request
  if (brownfield) {
    const existingFw = brownfield.projectIdentity.framework.name;
    const fwLabels: Record<string, string> = {
      next: 'next.js',
      'react-vite': 'react',
      react: 'react',
      vue: 'vue',
      'vue-vite': 'vue',
      svelte: 'svelte',
      sveltekit: 'svelte',
    };
    const existingFwKey = fwLabels[existingFw];

    for (const reqTech of dims.technologyRestrictions.items.filter(
      (t) => t.status === 'USER_REQUIRED' && t.area === 'framework',
    )) {
      const reqLower = reqTech.technology.toLowerCase();
      if (
        existingFwKey &&
        ((existingFw === 'next' && /\b(?:vue|svelte|angular)\b/.test(reqLower)) ||
          (existingFwKey === 'react' && /\b(?:vue|svelte|angular)\b/.test(reqLower)) ||
          (existingFwKey === 'vue' && /\b(?:react|next|svelte|angular)\b/.test(reqLower)) ||
          (existingFwKey === 'svelte' && /\b(?:react|next|vue|angular)\b/.test(reqLower)))
      ) {
        addConflict({
          summary: `Requested framework '${reqTech.technology}' conflicts with existing project framework '${existingFw}'.`,
          leftRequirement: `User requested ${reqTech.technology}`,
          rightRequirement: `Phase 06 detected ${existingFw} (${brownfield.projectIdentity.name})`,
          impact: 'CRITICAL',
          category: 'BROWNFIELD_CONSTRAINT',
          resolutionGuidance:
            'Keep the existing framework unless you explicitly authorize a full framework migration.',
        });
      }
    }

    for (const banTech of dims.technologyRestrictions.items.filter(
      (t) => t.status === 'USER_PROHIBITED',
    )) {
      const banLower = banTech.technology.toLowerCase();
      if (
        (existingFwKey && banLower.includes(existingFwKey)) ||
        (brownfield.architecture.styling.primaryEngine === 'tailwind' &&
          banLower.includes('tailwind'))
      ) {
        addConflict({
          summary: `Prohibited technology '${banTech.technology}' is already used in the existing repository.`,
          leftRequirement: `Prohibited: ${banTech.technology}`,
          rightRequirement: `Existing project uses ${banTech.technology}`,
          impact: 'CRITICAL',
          category: 'BROWNFIELD_CONSTRAINT',
          resolutionGuidance:
            'Clarify whether to keep the existing dependency for compatibility or plan an explicit removal migration.',
        });
      }
    }
  }

  if (conflicts.length > 0) {
    dims.technologyRestrictions.status = conflicts.some(
      (c) => c.category === 'TECHNOLOGY' || c.category === 'BROWNFIELD_CONSTRAINT',
    )
      ? 'CONFLICTED'
      : dims.technologyRestrictions.status;
  }

  // ------------------------------------------------------------------
  // 4. REVERSIBLE ASSUMPTIONS & HIGH-VALUE CLARIFICATION QUESTIONS
  // ------------------------------------------------------------------
  const assumptions: RequirementAssumption[] = [];
  const clarificationQuestions: ClarificationQuestion[] = [];

  const addAssumption = (a: Omit<RequirementAssumption, 'id'>): string => {
    const id = `ASM-${String(assumptions.length + 1).padStart(2, '0')}`;
    assumptions.push({ id, ...a });
    return id;
  };
  const normalizeKey = (value: string): string => value.trim().toLowerCase().replace(/\s+/g, ' ');
  const addQuestion = (q: Omit<ClarificationQuestion, 'id'>): void => {
    const qNorm = normalizeKey(q.question);
    const rNorm = normalizeKey(q.reason);
    const primaryAffected = q.affectedRequirements[0];
    const isDuplicate = clarificationQuestions.some(
      (existing) =>
        normalizeKey(existing.question) === qNorm ||
        (primaryAffected !== undefined &&
          existing.affectedRequirements.includes(primaryAffected) &&
          normalizeKey(existing.reason) === rNorm),
    );
    if (isDuplicate) return;
    clarificationQuestions.push({
      id: `CLR-${String(clarificationQuestions.length + 1).padStart(2, '0')}`,
      ...q,
    });
  };

  // Never ask for info already present in Phase 06 or explicit user input!
  if (dims.productCategory.primary === 'unknown') {
    addQuestion({
      question:
        'What is the primary product domain or category (e.g., SaaS, e-commerce, portfolio, internal tool)?',
      reason: 'Layout, navigation, density, and accessibility patterns depend on product domain.',
      affectedRequirements: ['productCategory', 'pages', 'brandPersonality'],
      suggestedOptions: [
        'E-commerce',
        'Enterprise SaaS',
        'Dashboard',
        'Portfolio',
        'Editorial',
        'Developer tool',
      ],
      blocking: true,
      severity: 'BLOCKING',
    });
  } else if (dims.productCategory.unresolvedAmbiguity) {
    addQuestion({
      question:
        'Should the site support online checkout/cart transactions, or serve as a catalog/showcase without payments?',
      reason: dims.productCategory.unresolvedAmbiguity,
      affectedRequirements: ['productCategory', 'pages', 'functionalRequirements'],
      suggestedOptions: [
        'Full e-commerce (cart + checkout)',
        'Catalog/showcase with inquiry CTA',
        'Hybrid',
      ],
      blocking: true,
      severity: 'BLOCKING',
    });
  }

  if (dims.targetAudience.status === 'UNRESOLVED') {
    const asmId = addAssumption({
      statement:
        'Assume general web audience with mixed technical familiarity and WCAG 2.2 AA baseline accessibility.',
      rationale:
        'Reversible baseline allowing safe structural planning until audience details are confirmed.',
      reversible: true,
      affectedRequirementIds: ['targetAudience'],
      confidence: 'LOW',
    });
    addQuestion({
      question: 'Who is the primary target audience (roles, consumer vs B2B, and key user goals)?',
      reason:
        'Tone, information hierarchy, density, and onboarding differ substantially across audiences.',
      affectedRequirements: ['targetAudience', asmId],
      suggestedOptions: [
        'Individual consumers (B2C)',
        'Business buyers/teams (B2B)',
        'Internal staff',
        'Technical developers',
      ],
      blocking: false,
      severity: 'IMPORTANT',
      currentAssumption: 'General web audience with WCAG 2.2 AA baseline.',
    });
  }

  if (dims.pages.status !== 'STATED') {
    const hasRecs = dims.pages.items.some((p) => p.classification === 'RECOMMENDED');
    if (hasRecs) {
      addAssumption({
        statement:
          'Proposed pages are marked RECOMMENDED only and are NOT added to approved implementation scope until confirmed.',
        rationale:
          'Prevents unauthorized page expansion while offering practical starting structure.',
        reversible: true,
        affectedRequirementIds: dims.pages.items
          .filter((p) => p.classification === 'RECOMMENDED')
          .map((p) => p.id),
        confidence: 'MEDIUM',
      });
    }
    addQuestion({
      question: 'Which specific pages/routes are required in scope for this milestone?',
      reason: 'Prevents building unnecessary pages or omitting required user journeys.',
      affectedRequirements: ['pages'],
      suggestedOptions: dims.pages.items
        .filter((p) => p.classification === 'RECOMMENDED')
        .map((p) => p.name),
      blocking: !brownfield,
      severity: brownfield ? 'IMPORTANT' : 'BLOCKING',
      currentAssumption: hasRecs ? 'Recommended pages remain unapproved proposals.' : undefined,
    });
  }

  if (
    dims.visualPreferences.themeMode === 'UNRESOLVED' &&
    !dims.visualPreferences.preserveExistingIdentity
  ) {
    addAssumption({
      statement:
        'Default to semantic light/neutral theme tokens structured so dark mode can be added later without rework.',
      rationale:
        'Reversible neutral token baseline avoids committing to unrequested visual styling.',
      reversible: true,
      affectedRequirementIds: ['visualPreferences'],
      confidence: 'LOW',
    });
    addQuestion({
      question:
        'Do you prefer a light theme, dark theme, or both, and do you have any brand colors/fonts to preserve?',
      reason: 'Theme mode and palette constraints shape token definitions and contrast checks.',
      affectedRequirements: ['visualPreferences'],
      suggestedOptions: [
        'Light theme',
        'Dark theme',
        'Dual light/dark toggle',
        'Match existing brand guidelines',
      ],
      blocking: false,
      severity: 'OPTIONAL',
      currentAssumption: 'Semantic neutral light theme tokens.',
    });
  }

  if (dims.contentRequirements.status === 'MISSING_CRITICAL_ASSETS') {
    const missingDesc = dims.contentRequirements.items
      .filter((c) => c.classification === 'REQUIRED_BUT_MISSING')
      .map((c) => c.type)
      .join(', ');
    addQuestion({
      question: `Which real content/assets can you provide for: ${missingDesc}? (UIForge will not fabricate stats, testimonials, or business claims.)`,
      reason:
        'Missing authentic content leaves pages dependent on explicit placeholder boundaries.',
      affectedRequirements: dims.contentRequirements.items
        .filter((c) => c.classification === 'REQUIRED_BUT_MISSING')
        .map((c) => c.id),
      suggestedOptions: [
        'Will supply real assets before implementation',
        'Use clearly marked placeholders temporarily',
      ],
      blocking: false,
      severity: 'IMPORTANT',
    });
  }

  for (const amb of ambiguities.filter((a) => a.impact === 'BLOCKING')) {
    const ambNorm = normalizeKey(amb.unresolvedAspect);
    const alreadyCovered = clarificationQuestions.some(
      (existing) =>
        normalizeKey(existing.reason) === ambNorm ||
        (existing.blocking && existing.affectedRequirements[0] === amb.dimension),
    );
    if (alreadyCovered) continue;
    addQuestion({
      question: `Clarify "${amb.phrase}": ${amb.unresolvedAspect}`,
      reason: 'Phrase is too broad to derive a deterministic, verifiable implementation scope.',
      affectedRequirements: [amb.dimension],
      suggestedOptions: [],
      blocking: true,
      severity: 'BLOCKING',
    });
  }

  for (const cnf of conflicts) {
    addQuestion({
      question: `Resolve conflict: ${cnf.summary}`,
      reason: cnf.resolutionGuidance,
      affectedRequirements: [cnf.id, cnf.category],
      suggestedOptions: [cnf.leftRequirement, cnf.rightRequirement],
      blocking: cnf.impact === 'CRITICAL',
      severity: cnf.impact === 'CRITICAL' ? 'BLOCKING' : 'IMPORTANT',
    });
  }

  // ------------------------------------------------------------------
  // 5. TRACEABILITY & ACCEPTANCE CRITERIA
  // ------------------------------------------------------------------
  const traceability: RequirementTraceEntry[] = [];
  for (const r of dims.functionalRequirements) {
    traceability.push({
      requirementId: r.id,
      dimension: 'functionalRequirements',
      origin: r.origin,
      sourceExcerpt: r.sourceEvidence.slice(0, 160),
      approvalStatus: r.approvalStatus,
      linkedPhase05Patterns: dims.productCategory.phase05Patterns,
    });
  }
  for (const p of dims.pages.items) {
    traceability.push({
      requirementId: p.id,
      dimension: 'pages',
      origin: p.origin,
      sourceExcerpt: p.sourceEvidence.slice(0, 160),
      approvalStatus: p.approvalStatus,
    });
  }
  for (const t of dims.technologyRestrictions.items) {
    traceability.push({
      requirementId: t.id,
      dimension: 'technologyRestrictions',
      origin: t.origin,
      sourceExcerpt: t.sourceEvidence.slice(0, 160),
      approvalStatus: t.origin === 'EXISTING_PROJECT_FACT' ? 'CONFIRMED' : 'USER_STATED',
    });
  }

  const acceptanceCriteria = Array.from(
    new Set([
      ...dims.functionalRequirements
        .filter((r) => r.origin === 'EXPLICIT_USER_REQUIREMENT')
        .flatMap((r) => r.acceptanceCriteria),
      'Target WCAG 2.2 AA accessibility baseline (4.5:1 normal text contrast, 3:1 large text/UI contrast, visible focus, keyboard operability).',
      'All unapproved recommendations and assumptions remain visibly separated from confirmed requirements.',
      ...(brownfield
        ? [
            `Preserve existing ${brownfield.projectIdentity.framework.name} architecture and unrelated routes/components unless explicitly authorized.`,
          ]
        : []),
    ]),
  );

  // ------------------------------------------------------------------
  // 6. DETERMINISTIC IMPLEMENTATION READINESS (No arbitrary percentages!)
  // ------------------------------------------------------------------
  const criticalConflicts = conflicts.filter((c) => c.impact === 'CRITICAL');
  const blockingQuestions = clarificationQuestions.filter((q) => q.blocking);
  const reasons: string[] = [];
  let status: RequirementIntelligenceContent['readiness']['status'];

  if (criticalConflicts.length > 0) {
    status = 'BLOCKED';
    reasons.push(
      `Blocked by ${criticalConflicts.length} critical conflict(s) that cannot be resolved automatically.`,
    );
  } else if (blockingQuestions.length > 0) {
    status = 'CLARIFICATION_REQUIRED';
    reasons.push(
      `${blockingQuestions.length} blocking clarification question(s) must be answered before implementation.`,
    );
  } else if (
    assumptions.length > 0 ||
    clarificationQuestions.length > 0 ||
    ambiguities.length > 0
  ) {
    status = 'READY_WITH_ASSUMPTIONS';
    reasons.push(
      `No critical conflicts or blocking gaps remain; proceed carefully while tracking ${assumptions.length} assumption(s) and ${clarificationQuestions.length} non-blocking question(s).`,
    );
  } else {
    status = 'READY';
    reasons.push(
      'All core dimensions are explicitly specified with zero detected conflicts or blocking ambiguities.',
    );
  }

  if (brownfield?.status === 'PARTIAL') {
    reasons.push(
      'Note: Phase 06 brownfield analysis is PARTIAL; verify skipped project files before modifying code.',
    );
  }

  return {
    ambiguities,
    conflicts,
    assumptions,
    clarificationQuestions,
    readiness: {
      status,
      reasons,
      blockingCount: blockingQuestions.length + criticalConflicts.length,
      openQuestionsCount: clarificationQuestions.length,
      conflictCount: conflicts.length,
    },
    traceability,
    acceptanceCriteria,
  };
}

function mergePreviousConfirmedDecisions(
  dims: ExtractedDimensions,
  prev: RequirementIntelligenceContent,
): void {
  // Retain prior confirmed/user-stated pages unless explicitly excluded in the new input
  const excludedNames = new Set(
    dims.pages.items
      .filter((p) => p.classification === 'OUT_OF_SCOPE')
      .map((p) => p.name.toLowerCase()),
  );
  for (const prevPage of prev.pages.items) {
    if (
      prevPage.origin === 'EXPLICIT_USER_REQUIREMENT' &&
      prevPage.classification === 'REQUIRED' &&
      !excludedNames.has(prevPage.name.toLowerCase()) &&
      !dims.pages.items.some((p) => p.name.toLowerCase() === prevPage.name.toLowerCase())
    ) {
      dims.pages.items.push(prevPage);
      dims.pages.status = 'STATED';
    }
  }

  // Retain prior user-stated functional requirements unless negated by ID or replaced
  for (const prevReq of prev.functionalRequirements) {
    if (
      prevReq.origin === 'EXPLICIT_USER_REQUIREMENT' &&
      !dims.functionalRequirements.some((r) => r.id === prevReq.id)
    ) {
      dims.functionalRequirements.push(prevReq);
    }
  }

  // Retain prior user-stated technology restrictions (conflicts are checked after merge!)
  for (const prevTech of prev.technologyRestrictions.items) {
    if (
      prevTech.origin === 'EXPLICIT_USER_REQUIREMENT' &&
      !dims.technologyRestrictions.items.some(
        (t) =>
          t.technology.toLowerCase() === prevTech.technology.toLowerCase() &&
          t.status === prevTech.status,
      )
    ) {
      dims.technologyRestrictions.items.push(prevTech);
      dims.technologyRestrictions.status = 'STATED';
    }
  }

  // Retain prior brand personality attributes
  for (const prevBrand of prev.brandPersonality.attributes) {
    if (
      !dims.brandPersonality.attributes.some(
        (b) => b.attribute.toLowerCase() === prevBrand.attribute.toLowerCase(),
      )
    ) {
      dims.brandPersonality.attributes.push(prevBrand);
      dims.brandPersonality.status = 'STATED';
    }
  }

  // Retain prior explicit product category if new incremental update omitted it
  if (dims.productCategory.primary === 'unknown' && prev.productCategory.primary !== 'unknown') {
    dims.productCategory = prev.productCategory;
  }

  // Retain prior explicit target audience if omitted in update
  if (dims.targetAudience.status === 'UNRESOLVED' && prev.targetAudience.status !== 'UNRESOLVED') {
    dims.targetAudience = prev.targetAudience;
  }
}
