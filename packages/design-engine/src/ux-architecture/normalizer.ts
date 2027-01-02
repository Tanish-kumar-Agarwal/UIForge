import { createHash } from 'node:crypto';
import {
  ColorSystemSchema,
  ComponentDescriptorSchema,
  ComponentVerificationReportSchema,
  CompositionDecisionRecordSchema,
  DesignContextSchema,
  DesignDecisionRecordSchema,
  DesignTokenArchitectureSchema,
  ErrorCategory,
  ErrorCode,
  LayoutSystemSchema,
  MotionSystemSchema,
  ProductSpecificationSchema,
  ProjectAnalysisResultSchema,
  TypographySystemSchema,
  UIForgeError,
  type DesignContext,
  type DesignDecisionRecord,
  type ProjectAnalysisResult,
} from '@uiforge/contracts';
import { verifyDecisionRecordIntegrity } from '../decision-record/builder.js';
import { dedupeStrings } from '../design-context/shared.js';
import { classifySegmentIntent } from '../polarity.js';
import {
  UX_GRAPH_BOUNDS,
  type BrownfieldRouteRecord,
  type NormalizedUxContext,
  type UxArchitectureInput,
  type UxPosture,
} from './types.js';

const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function canonicalUxJson(value: unknown, depth = 0): string {
  if (depth > UX_GRAPH_BOUNDS.maxRecursionDepth * 2) {
    throw new UIForgeError({
      code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
      category: ErrorCategory.VALIDATION,
      message: 'UX architecture canonical serialization exceeded safe recursion depth.',
      remediationHint: 'Flatten cyclic or excessively nested input structures.',
    });
  }
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'boolean' || typeof value === 'number') {
    if (typeof value === 'number' && !Number.isFinite(value)) return 'null';
    return JSON.stringify(value);
  }
  if (typeof value === 'string') return JSON.stringify(value);
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalUxJson(item, depth + 1)).join(',')}]`;
  }
  if (typeof value === 'object') {
    const rec = value as Record<string, unknown>;
    const keys = Object.keys(rec)
      .filter((k) => !DANGEROUS_KEYS.has(k) && rec[k] !== undefined)
      .sort((a, b) => a.localeCompare(b));
    return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalUxJson(rec[k], depth + 1)}`).join(',')}}`;
  }
  return 'null';
}

export function uxSha256(value: unknown): string {
  return createHash('sha256').update(canonicalUxJson(value)).digest('hex');
}

export function assertNoDangerousKeysUx(value: unknown, pathPrefix = 'root', depth = 0): void {
  if (depth > UX_GRAPH_BOUNDS.maxRecursionDepth) {
    throw new UIForgeError({
      code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
      category: ErrorCategory.SECURITY,
      message: `UX input exceeded maximum nesting depth (${UX_GRAPH_BOUNDS.maxRecursionDepth}) at '${pathPrefix}'.`,
      remediationHint: 'Provide bounded, acyclic input payloads.',
    });
  }
  if (value === null || typeof value !== 'object') return;
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      assertNoDangerousKeysUx(value[i], `${pathPrefix}[${i}]`, depth + 1);
    }
    return;
  }
  for (const key of Object.keys(value as Record<string, unknown>)) {
    if (DANGEROUS_KEYS.has(key)) {
      throw new UIForgeError({
        code: ErrorCode.ERR_SECURITY_TOKEN_TAMPERED,
        category: ErrorCategory.SECURITY,
        message: `Blocked prototype-pollution key '${key}' at '${pathPrefix}'.`,
        remediationHint: 'Remove __proto__, constructor, and prototype keys from untrusted input.',
      });
    }
    assertNoDangerousKeysUx(
      (value as Record<string, unknown>)[key],
      `${pathPrefix}.${key}`,
      depth + 1,
    );
  }
}

function getSpecPages(spec: UxArchitectureInput['specification']) {
  return [...spec.requiredPages.confirmed, ...spec.requiredPages.proposed];
}

function collectCorpus(input: UxArchitectureInput): string {
  const s = input.specification;
  const pages = getSpecPages(s);
  const parts: string[] = [
    s.productContext.name,
    s.productContext.primaryCategory,
    s.productContext.websiteType,
    s.productContext.summary,
    s.productContext.originalUserIntent,
    ...s.businessGoals.goals.map((g) => g.value),
    ...pages.map((p) => `${p.name} ${p.purpose} ${p.route}`),
    ...s.userJourneys.items.map(
      (j) =>
        `${j.title} ${j.actor} ${j.goal} ${j.successOutcome} ${j.steps.map((st) => st.action).join(' ')}`,
    ),
    ...s.functionalRequirements.items.map(
      (f) => `${f.title} ${f.description} ${f.expectedBehavior}`,
    ),
    ...s.nonFunctionalRequirements.items.map((n) => n.statement),
    ...s.visualConstraints.items.map((v) => v.statement),
    ...s.technicalConstraints.constraints.map((t) => t.statement),
  ];
  return parts.join('\n').toLowerCase();
}

function extractExclusions(input: UxArchitectureInput): string[] {
  const s = input.specification;
  const candidates = [
    ...s.requiredPages.outOfScope.map((p) => `out of scope: ${p.name}`),
    ...s.functionalRequirements.items
      .filter((i) => classifySegmentIntent(`${i.title} ${i.description}`) === 'PROHIBITED')
      .map((i) => `${i.title}: ${i.description}`),
    ...s.nonFunctionalRequirements.items
      .filter((i) => classifySegmentIntent(i.statement) === 'PROHIBITED')
      .map((i) => i.statement),
    ...s.visualConstraints.items
      .filter((i) => classifySegmentIntent(i.statement) === 'PROHIBITED')
      .map((i) => i.statement),
    ...s.technicalConstraints.constraints
      .filter((i) => classifySegmentIntent(i.statement) === 'PROHIBITED')
      .map((i) => i.statement),
  ];
  return dedupeStrings(candidates);
}

function hasExclusionMatching(exclusions: ReadonlyArray<string>, re: RegExp): boolean {
  return exclusions.some((e) => re.test(e));
}

function inferPosture(input: UxArchitectureInput, corpusLower: string): UxPosture {
  const s = input.specification;
  const pages = getSpecPages(s);
  const pageSignals = pages
    .map((p) => `${p.name} ${p.route} ${p.purpose}`)
    .join(' ')
    .toLowerCase();
  const typeLower =
    `${s.productContext.websiteType} ${s.productContext.primaryCategory} ${s.productContext.summary}`.toLowerCase();

  if (
    /\b(?:login|sign[\s-]?in|register|password reset|account recovery|mfa|authentication)\b/.test(
      typeLower,
    ) ||
    (pages.length <= 4 &&
      /\b(?:login|sign[\s-]?in|password|recovery|mfa)\b/.test(pageSignals) &&
      !/dashboard|catalog|article|docs/.test(pageSignals))
  ) {
    return 'AUTHENTICATION_SECURITY';
  }
  if (
    s.productContext.websiteType === 'marketing-website' ||
    s.productContext.websiteType === 'landing-page' ||
    /\b(?:marketing|landing|promotional|showcase|brand site|campaign)\b/.test(typeLower) ||
    (/\b(?:pricing|hero|features|waitlist|demo)\b/.test(pageSignals) &&
      !/\b(?:treasury|warehouse|ledger|audit log|admin|patient chart|tickets|console)\b/.test(
        pageSignals,
      ))
  ) {
    return 'MARKETING_CONVERSION';
  }
  if (
    /\b(?:checkout|appointment|booking|scheduling|multi-step application|intake|onboarding wizard|inspection workflow|report submission|submit report)\b/.test(
      `${typeLower} ${pageSignals}`,
    ) &&
    !/\b(?:dashboard|console|warehouse|admin)\b/.test(s.productContext.summary.toLowerCase())
  ) {
    return 'TRANSACTIONAL_WORKFLOW';
  }
  if (
    s.productContext.websiteType === 'documentation-website' ||
    /\b(?:documentation|docs|api reference|knowledge base|sdk guide)\b/.test(typeLower)
  ) {
    return 'DOCUMENTATION_REFERENCE';
  }
  if (
    s.productContext.websiteType === 'blog' ||
    s.productContext.primaryCategory === 'editorial' ||
    /\b(?:editorial|magazine|journal|publication|newspaper|blog|essay)\b/.test(typeLower)
  ) {
    return 'EDITORIAL_READING';
  }
  if (
    s.productContext.websiteType === 'admin-panel' ||
    s.productContext.primaryCategory === 'administration' ||
    /\b(?:admin|administration|governance|back[\s-]?office|rbac|roles and permissions)\b/.test(
      typeLower,
    )
  ) {
    return 'ADMIN_GOVERNANCE';
  }
  if (
    s.productContext.primaryCategory === 'education' ||
    /\b(?:learning|education|course|lms|curriculum|student|lesson)\b/.test(typeLower)
  ) {
    return 'LEARNING_FLOW';
  }
  if (
    s.productContext.websiteType === 'dashboard' ||
    s.productContext.primaryCategory === 'dashboards' ||
    /\b(?:dashboard|console|warehouse|treasury|operations|monitoring|reporting|analytics|observability)\b/.test(
      `${typeLower} ${pageSignals}`,
    )
  ) {
    return 'OPERATIONAL_CONSOLE';
  }
  if (
    s.productContext.websiteType === 'ecommerce-store' ||
    s.productContext.websiteType === 'marketplace' ||
    s.productContext.primaryCategory === 'ecommerce' ||
    /\b(?:ecommerce|e-commerce|catalog|catalogue|store|shop|marketplace|consumer)\b/.test(typeLower)
  ) {
    return 'CONSUMER_EXPLORATION';
  }
  if (/\b(?:article|reading|archive)\b/.test(corpusLower)) return 'EDITORIAL_READING';
  if (/\b(?:dashboard|metrics|alerts)\b/.test(corpusLower)) return 'OPERATIONAL_CONSOLE';
  return 'CONSUMER_EXPLORATION';
}

function inferRiskProfile(
  input: UxArchitectureInput,
  corpusLower: string,
  posture: UxPosture,
): NormalizedUxContext['riskProfile'] {
  if (input.explicitFlags?.dataCollectionRisk) return input.explicitFlags.dataCollectionRisk;
  if (
    input.explicitFlags?.requiresDestructiveActions &&
    /\b(?:irreversible|permanent|delete account|wire transfer|settlement|clinical|prescri|drop database|production)\b/.test(
      corpusLower,
    )
  ) {
    return 'CRITICAL';
  }
  if (
    /\b(?:treasury|wire|settlement|payment|checkout|billing|patient|clinical|ehr|hipaa|medical|phi|pii|password|mfa|irreversible|destructive|delete account|rbac|permissions)\b/.test(
      corpusLower,
    ) ||
    posture === 'AUTHENTICATION_SECURITY'
  ) {
    return 'HIGH';
  }
  if (
    posture === 'ADMIN_GOVERNANCE' ||
    posture === 'TRANSACTIONAL_WORKFLOW' ||
    posture === 'OPERATIONAL_CONSOLE' ||
    /\b(?:form|application|settings|account|order)\b/.test(corpusLower)
  ) {
    return 'MEDIUM';
  }
  return 'LOW';
}

function inferDirection(
  input: UxArchitectureInput,
  corpusLower: string,
): { direction: 'ltr' | 'rtl' | 'mixed'; locales: string[] } {
  const hintDir = input.operatingHints?.direction;
  const hintLocales = input.operatingHints?.locales ? [...input.operatingHints.locales] : [];
  const layoutDir = input.layoutSystem?.alignmentConventions?.direction;
  const isRtlMention = /\b(?:arabic|hebrew|persian|farsi|urdu|rtl|right-to-left)\b/.test(
    corpusLower,
  );
  const isMixed = /\b(?:mixed[\s-]?direction|bidi|bidirectional|bilingual.*arabic)\b/.test(
    corpusLower,
  );

  let direction: 'ltr' | 'rtl' | 'mixed' = 'ltr';
  if (hintDir) direction = hintDir;
  else if (isMixed) direction = 'mixed';
  else if (isRtlMention || layoutDir === 'rtl') direction = 'rtl';

  const locales =
    hintLocales.length > 0
      ? hintLocales
      : direction === 'rtl'
        ? ['ar']
        : direction === 'mixed'
          ? ['en-US', 'ar']
          : ['en-US'];

  return { direction, locales };
}

function inferMotionMode(
  input: UxArchitectureInput,
  exclusions: ReadonlyArray<string>,
  corpusLower: string,
): NormalizedUxContext['reducedMotionMode'] {
  if (
    input.operatingHints?.zeroMotionRequired ||
    input.motionSystem?.reducedMotionPolicy?.userPreferenceMode === 'prohibited' ||
    input.motionSystem?.reducedMotionPolicy?.explicitMotionProhibited === true ||
    hasExclusionMatching(exclusions, /\b(?:motion|animation|animations|transitions|parallax)\b/i) ||
    /\b(?:zero[\s-]?motion|no[\s-]+motion|no[\s-]+animations?|disable[\s-]+animations?)\b/.test(
      corpusLower,
    )
  ) {
    return 'ZERO_MOTION';
  }
  if (
    input.operatingHints?.reducedMotion ||
    input.motionSystem?.reducedMotionPolicy?.userPreferenceMode === 'reduced' ||
    /\b(?:reduced[\s-]?motion|vestibular|motion[\s-]?sensitive)\b/.test(corpusLower)
  ) {
    return 'REDUCED';
  }
  return 'STANDARD';
}

function buildBrownfieldRoutes(input: UxArchitectureInput): BrownfieldRouteRecord[] {
  const routes = input.projectAnalysis?.analysis.architecture.routes ?? [];
  const preserveSet = new Set(input.explicitFlags?.preserveBrownfieldRoutes ?? []);
  const replaceSet = new Set(input.explicitFlags?.replaceBrownfieldRoutes ?? []);
  const out: BrownfieldRouteRecord[] = [];
  const seen = new Set<string>();
  for (const r of routes) {
    const p = r.routePath;
    if (!p || seen.has(p)) continue;
    seen.add(p);
    if (replaceSet.has(p)) {
      out.push({
        path: p,
        disposition: 'REQUIRES_APPROVAL',
        reason: `Explicit replacement requested for existing route '${p}'; requires migration approval to protect deep links.`,
      });
    } else if (preserveSet.has(p) || routes.length > 0) {
      out.push({
        path: p,
        disposition: preserveSet.has(p) ? 'PRESERVE' : 'IMPROVE',
        reason: preserveSet.has(p)
          ? `Route '${p}' explicitly marked for brownfield preservation.`
          : `Existing route '${p}' discovered by Phase 06 analysis; preserve URL contract while applying incremental UX improvements.`,
      });
    }
  }
  // Ensure explicitly named preserved routes appear even if Phase 06 route list was partial.
  for (const p of preserveSet) {
    if (!seen.has(p)) {
      seen.add(p);
      out.push({
        path: p,
        disposition: 'PRESERVE',
        reason: `Explicitly requested route preservation '${p}' (not present in Phase 06 route scan; confirm route path).`,
      });
    }
  }
  return out;
}

/**
 * Validates all supplied upstream Contracts (29, 31, 33, 37, 38-42, 45, 48, 50),
 * guards against prototype pollution & unbounded graphs, checks cross-artifact
 * revision/hash consistency, and produces a normalized context for all 14 UX engines.
 */
export function normalizeUxArchitectureInput(input: UxArchitectureInput): NormalizedUxContext {
  assertNoDangerousKeysUx(input, 'uxInput');

  const specRes = ProductSpecificationSchema.safeParse(input.specification);
  if (!specRes.success) {
    throw new UIForgeError({
      code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
      category: ErrorCategory.VALIDATION,
      message: 'ProductSpecification failed Contract 31 validation.',
      fieldErrors: specRes.error.issues.map((i) => ({
        path: i.path.join('.') || 'specification',
        issue: i.message,
      })),
    });
  }
  const spec = specRes.data;

  const specPages = getSpecPages(spec);
  if (specPages.length > UX_GRAPH_BOUNDS.maxPages) {
    throw new UIForgeError({
      code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
      category: ErrorCategory.VALIDATION,
      message: `Specification page count (${specPages.length}) exceeds safe bound (${UX_GRAPH_BOUNDS.maxPages}).`,
      remediationHint: 'Decompose oversized applications into bounded module specifications.',
    });
  }
  if (
    input.explicitFlags?.overrideDestinations &&
    input.explicitFlags.overrideDestinations.length > UX_GRAPH_BOUNDS.maxDestinations
  ) {
    throw new UIForgeError({
      code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
      category: ErrorCategory.VALIDATION,
      message: `Destination count exceeds safe bound (${UX_GRAPH_BOUNDS.maxDestinations}).`,
      remediationHint: 'Split destinations by product area.',
    });
  }
  if (input.explicitFlags?.overrideJourneys) {
    for (const j of input.explicitFlags.overrideJourneys) {
      if (j.nodes.length > UX_GRAPH_BOUNDS.maxJourneyNodes) {
        throw new UIForgeError({
          code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
          category: ErrorCategory.VALIDATION,
          message: `Journey '${j.journeyId}' node count exceeds bound (${UX_GRAPH_BOUNDS.maxJourneyNodes}).`,
          remediationHint: 'Decompose oversized journeys into linked sub-journeys.',
        });
      }
      if (j.edges.length > UX_GRAPH_BOUNDS.maxJourneyEdges) {
        throw new UIForgeError({
          code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
          category: ErrorCategory.VALIDATION,
          message: `Journey '${j.journeyId}' edge count exceeds bound (${UX_GRAPH_BOUNDS.maxJourneyEdges}).`,
          remediationHint: 'Reduce branching edges or split into sub-journeys.',
        });
      }
    }
  }

  const upstreamBlockers: string[] = [];
  const unresolvedQuestions: string[] = [];
  const assumptions: string[] = [];
  const requiredApprovals: string[] = [];

  // Validate optional upstream artifacts strictly & check staleness/mismatch!
  let projectAnalysis: ProjectAnalysisResult | undefined;
  if (input.projectAnalysis !== undefined) {
    const r = ProjectAnalysisResultSchema.safeParse(input.projectAnalysis);
    if (!r.success) {
      throw new UIForgeError({
        code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
        category: ErrorCategory.VALIDATION,
        message: 'ProjectAnalysisResult failed Contract 29 validation.',
      });
    }
    projectAnalysis = r.data;
    if (projectAnalysis.analysis.status === 'FAILED') {
      upstreamBlockers.push(
        'Phase 06 ProjectAnalysisResult status is FAILED; brownfield inventory unavailable.',
      );
    }
  }

  let designContext: DesignContext | undefined;
  if (input.designContext !== undefined) {
    const r = DesignContextSchema.safeParse(input.designContext);
    if (!r.success) {
      throw new UIForgeError({
        code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
        category: ErrorCategory.VALIDATION,
        message: 'DesignContext failed Contract 33 validation.',
      });
    }
    designContext = r.data;
    if (designContext.sourceSpecificationRevision !== spec.revision) {
      upstreamBlockers.push(
        `Stale DesignContext: revision ${designContext.sourceSpecificationRevision} does not match ProductSpecification revision ${spec.revision}.`,
      );
    }
  }

  let designDecisionRecord: DesignDecisionRecord | undefined;
  if (input.designDecisionRecord !== undefined) {
    const integrity = verifyDecisionRecordIntegrity(input.designDecisionRecord);
    if (!integrity.valid) {
      upstreamBlockers.push(
        `Tampered or invalid DesignDecisionRecord: ${integrity.reason ?? 'hash mismatch'}.`,
      );
    }
    const r = DesignDecisionRecordSchema.safeParse(input.designDecisionRecord);
    if (r.success) {
      designDecisionRecord = r.data;
      if (designDecisionRecord.provenance.specificationRevision !== spec.revision) {
        upstreamBlockers.push(
          `Stale DesignDecisionRecord '${designDecisionRecord.decisionId}': spec revision ${designDecisionRecord.provenance.specificationRevision} !== ${spec.revision}.`,
        );
      }
      if (designDecisionRecord.outcome.startsWith('NO_SELECTION_')) {
        upstreamBlockers.push(
          `Upstream DesignDecisionRecord outcome '${designDecisionRecord.outcome}' blocks unconditional UX approval.`,
        );
      }
    } else {
      throw new UIForgeError({
        code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
        category: ErrorCategory.VALIDATION,
        message: 'DesignDecisionRecord failed Contract 37 validation.',
      });
    }
  }

  const tokenArchitecture = input.tokenArchitecture
    ? DesignTokenArchitectureSchema.parse(input.tokenArchitecture)
    : undefined;
  const typographySystem = input.typographySystem
    ? TypographySystemSchema.parse(input.typographySystem)
    : undefined;
  const colorSystem = input.colorSystem ? ColorSystemSchema.parse(input.colorSystem) : undefined;
  const layoutSystem = input.layoutSystem
    ? LayoutSystemSchema.parse(input.layoutSystem)
    : undefined;
  const motionSystem = input.motionSystem
    ? MotionSystemSchema.parse(input.motionSystem)
    : undefined;
  const componentDescriptors = (input.componentDescriptors ?? []).map((c) =>
    ComponentDescriptorSchema.parse(c),
  );
  const compositions = (input.compositions ?? []).map((c) =>
    CompositionDecisionRecordSchema.parse(c),
  );
  const verificationReports = (input.verificationReports ?? []).map((v) =>
    ComponentVerificationReportSchema.parse(v),
  );

  for (const comp of compositions) {
    if (
      comp.provenance.specificationRevision !== undefined &&
      comp.provenance.specificationRevision !== spec.revision
    ) {
      upstreamBlockers.push(
        `Stale CompositionDecisionRecord '${comp.decisionId}': spec revision ${comp.provenance.specificationRevision} !== ${spec.revision}.`,
      );
    }
  }

  const corpusLower = collectCorpus(input);
  const explicitExclusions = extractExclusions(input);
  const posture = inferPosture(input, corpusLower);
  const riskProfile = inferRiskProfile(input, corpusLower, posture);
  const { direction, locales } = inferDirection(input, corpusLower);
  const reducedMotionMode = inferMotionMode(input, explicitExclusions, corpusLower);

  const engagementMode: 'GREENFIELD' | 'BROWNFIELD' =
    projectAnalysis !== undefined ||
    (input.explicitFlags?.preserveBrownfieldRoutes?.length ?? 0) > 0 ||
    spec.productContext.mode === 'BROWNFIELD'
      ? 'BROWNFIELD'
      : 'GREENFIELD';

  const taskFrequency =
    input.explicitFlags?.taskFrequency ??
    (posture === 'OPERATIONAL_CONSOLE' || posture === 'ADMIN_GOVERNANCE'
      ? 'CONTINUOUS'
      : posture === 'DOCUMENTATION_REFERENCE' || posture === 'EDITORIAL_READING'
        ? 'FREQUENT'
        : posture === 'AUTHENTICATION_SECURITY'
          ? 'OCCASIONAL'
          : 'OCCASIONAL');

  const expertiseLevel =
    input.explicitFlags?.expertiseLevel ??
    (posture === 'ADMIN_GOVERNANCE' ||
    /\b(?:expert|operator|analyst|engineer|treasury|warehouse|developer)\b/.test(corpusLower)
      ? 'EXPERT'
      : posture === 'CONSUMER_EXPLORATION' ||
          posture === 'MARKETING_CONVERSION' ||
          /\b(?:beginner|first-time|patient|novice|consumer)\b/.test(corpusLower)
        ? 'NOVICE'
        : 'UNKNOWN');

  const deviceProfile: NormalizedUxContext['deviceProfile'] =
    input.operatingHints?.deviceProfile ??
    (posture === 'OPERATIONAL_CONSOLE' || posture === 'ADMIN_GOVERNANCE'
      ? /\bmobile\b/.test(corpusLower)
        ? 'RESPONSIVE_BALANCED'
        : 'DESKTOP_FIRST'
      : /\b(?:mobile[\s-]?first|ios|android|phone|handheld)\b/.test(corpusLower)
        ? 'MOBILE_FIRST'
        : 'RESPONSIVE_BALANCED');

  const pointerType: NormalizedUxContext['pointerType'] =
    input.operatingHints?.pointerType ??
    (deviceProfile === 'MOBILE_FIRST' || input.operatingHints?.glovedOperator
      ? 'COARSE_TOUCH'
      : deviceProfile === 'DESKTOP_FIRST'
        ? 'FINE_MOUSE'
        : 'MIXED');

  const connectivityProfile: NormalizedUxContext['connectivityProfile'] =
    input.operatingHints?.connectivityProfile ??
    (/\b(?:offline[\s-]?first|no internet)\b/.test(corpusLower)
      ? 'OFFLINE_FIRST'
      : /\b(?:intermittent|unstable network|poor connectivity|field|warehouse)\b/.test(corpusLower)
        ? 'INTERMITTENT'
        : 'RELIABLE');

  const idempotencyStatus: NormalizedUxContext['idempotencyStatus'] =
    input.backendCapabilities?.isIdempotentSubmit === true
      ? 'CONFIRMED_IDEMPOTENT'
      : input.backendCapabilities?.isIdempotentSubmit === false
        ? 'NON_IDEMPOTENT'
        : 'UNKNOWN';

  const prohibitedFeatures = {
    search: hasExclusionMatching(explicitExclusions, /\bsearch\b/i),
    filtering: hasExclusionMatching(explicitExclusions, /\bfilter(?:ing|s)?\b/i),
    sorting: hasExclusionMatching(explicitExclusions, /\bsort(?:ing)?\b/i),
    pagination: hasExclusionMatching(explicitExclusions, /\bpaginat(?:ion|ed|ing)\b/i),
    infiniteScroll: hasExclusionMatching(explicitExclusions, /\binfinite\s+scroll/i),
    motion: reducedMotionMode === 'ZERO_MOTION',
    darkMode: hasExclusionMatching(explicitExclusions, /\bdark\s*(?:mode|theme)\b/i),
    accountCreation: hasExclusionMatching(
      explicitExclusions,
      /\b(?:account\s+creation|registration|sign[\s-]?up|login)\b/i,
    ),
    autoRetryNonIdempotent:
      idempotencyStatus !== 'CONFIRMED_IDEMPOTENT' ||
      hasExclusionMatching(explicitExclusions, /\bauto[\s-]?retry\b/i),
    modals: hasExclusionMatching(explicitExclusions, /\bmodal(?:s)?\b/i),
  };

  const brownfieldRoutes = buildBrownfieldRoutes(input);
  const preservedBrownfieldRoutes = brownfieldRoutes
    .filter((r) => r.disposition === 'PRESERVE' || r.disposition === 'IMPROVE')
    .map((r) => r.path);

  const hasFormsNeed =
    (input.explicitFlags?.overrideForms?.length ?? 0) > 0 ||
    posture === 'AUTHENTICATION_SECURITY' ||
    posture === 'TRANSACTIONAL_WORKFLOW' ||
    posture === 'ADMIN_GOVERNANCE' ||
    /\b(?:form|input|login|sign[\s-]?in|register|checkout|payment|transfer|approve|approval|invoice|payout|intake|settings|application|create|submit|schedule|book|contact)\b/.test(
      corpusLower,
    );

  const hasSearchNeed =
    !prohibitedFeatures.search &&
    (input.backendCapabilities?.search?.supported === true ||
      posture === 'DOCUMENTATION_REFERENCE' ||
      posture === 'CONSUMER_EXPLORATION' ||
      posture === 'OPERATIONAL_CONSOLE' ||
      posture === 'ADMIN_GOVERNANCE' ||
      posture === 'EDITORIAL_READING' ||
      posture === 'LEARNING_FLOW' ||
      /\b(?:search|find|lookup|query|catalogue|catalog)\b/.test(corpusLower));

  const hasFilterNeed =
    !prohibitedFeatures.filtering &&
    (input.backendCapabilities?.filtering?.supported === true ||
      posture === 'OPERATIONAL_CONSOLE' ||
      posture === 'ADMIN_GOVERNANCE' ||
      posture === 'CONSUMER_EXPLORATION' ||
      /\b(?:filter|facet|date range|status filter|category filter|reporting)\b/.test(corpusLower));

  const hasSortNeed =
    !prohibitedFeatures.sorting &&
    (input.backendCapabilities?.sorting?.supported === true ||
      posture === 'OPERATIONAL_CONSOLE' ||
      posture === 'ADMIN_GOVERNANCE' ||
      posture === 'CONSUMER_EXPLORATION' ||
      /\b(?:sort|order by|rank|priority|table|reporting|catalog)\b/.test(corpusLower));

  const hasPaginationNeed =
    !prohibitedFeatures.pagination &&
    (input.backendCapabilities?.pagination?.supported === true ||
      posture === 'OPERATIONAL_CONSOLE' ||
      posture === 'ADMIN_GOVERNANCE' ||
      posture === 'CONSUMER_EXPLORATION' ||
      (input.backendCapabilities?.pagination?.estimatedDatasetSize ?? 0) > 25 ||
      /\b(?:paginat|cursor|infinite|table|archive|results|catalog|reporting|orders|transactions)\b/.test(
        corpusLower,
      ));

  const hasDestructiveActions =
    input.explicitFlags?.requiresDestructiveActions === true ||
    /\b(?:delete|destroy|terminate|wire transfer|irreversible|cancel subscription|revoke|purge|archive forever|drop)\b/.test(
      corpusLower,
    );

  const hasAsyncProcess =
    input.backendCapabilities?.supportsBackgroundJobs === true ||
    /\b(?:upload|export|import|settlement|processing|async|background job|sync|queue|report generation)\b/.test(
      corpusLower,
    );

  const hasAuthSystem =
    !prohibitedFeatures.accountCreation &&
    (input.explicitFlags?.hasAccountSystem === true ||
      input.backendCapabilities?.supportsAuthAndPermissions === true ||
      posture === 'AUTHENTICATION_SECURITY' ||
      /\b(?:login|auth|password|account|mfa|session|portal|admin|treasury|patient)\b/.test(
        corpusLower,
      ));

  const hasPermissionConstraints =
    input.backendCapabilities?.supportsAuthAndPermissions === true ||
    posture === 'ADMIN_GOVERNANCE' ||
    /\b(?:permission|role|rbac|authorized|restricted|patient|treasury|audit)\b/.test(corpusLower);

  const hasMultiStepFlow =
    input.explicitFlags?.requiresMultiStepApplication === true ||
    posture === 'TRANSACTIONAL_WORKFLOW' ||
    /\b(?:multi-step|wizard|checkout|onboarding|application form|intake|scheduling)\b/.test(
      corpusLower,
    );

  const hasMinimalContext =
    specPages.length <= 1 &&
    spec.userJourneys.items.length === 0 &&
    spec.functionalRequirements.items.length <= 1;

  const hasConflictingRequirements =
    spec.openQuestions.conflicts.length > 0 ||
    spec.readiness.conflictCount > 0 ||
    (prohibitedFeatures.search &&
      input.backendCapabilities?.search?.supported === true &&
      /\bsearch\b/.test(
        spec.businessGoals.goals
          .map((g) => g.value)
          .join(' ')
          .toLowerCase(),
      ));

  // Authoritative Phase 10 Contract 50 trust-integrity check (ADR-002 safe: exact mirror of
  // report-integrity.ts canonical digest & eligibility gates using only Level 0 DTO fields).
  const MANDATORY_GATES = ['BUILD', 'TYPE', 'RESPONSIVE', 'ACCESSIBILITY', 'VISUAL', 'DEPENDENCY'];
  const verifiedSet = new Set<string>();
  const unverifiedReports: string[] = [];
  const attributionSet = new Set<string>();
  for (const r of verificationReports) {
    for (const a of r.attributionLedger) attributionSet.add(a.attributionId);

    const expectedHash = uxSha256({
      implementationId: r.implementationId,
      sourceId: r.sourceId,
      revisionId: r.revisionId,
      sourceContentHash: r.sourceContentHash,
      extractedMetadataRevision: r.extractedMetadataRevision,
      registrySnapshotHash: r.registrySnapshotHash,
      licensePolicyVersion: r.licensePolicyVersion,
      dependencyFingerprint: r.dependencyFingerprint,
      designSystemFingerprint: r.designSystemFingerprint,
      verificationPolicyVersion: r.verificationPolicyVersion,
      fixtureIdentity: r.fixtureIdentity,
      environmentFingerprint: r.environmentFingerprint,
      trustTier: r.trustTier,
      axeCoreStatus: r.axeCoreStatus,
      axeVersion: r.axeVersion ?? null,
      axeSummary: r.axeSummary ?? null,
      buildProofLevel: r.buildProofLevel ?? null,
      adoptionTier: r.adoptionTier ?? null,
      sourceRenderProvenance: r.sourceRenderProvenance ?? null,
      sandboxExecutionEvidence: r.sandboxExecutionEvidence ?? null,
      baselineApprovals: [...(r.baselineApprovals ?? [])]
        .map((a) => ({
          approvalId: a.approvalId,
          approvalScope: a.approvalScope,
          implementationId: a.implementationId,
          revisionId: a.revisionId,
          sourceContentHash: a.sourceContentHash,
          scenarioId: a.scenarioId,
          artifactId: a.artifactId,
          artifactContentHash: a.artifactContentHash,
          environmentFingerprint: a.environmentFingerprint,
          runtimeKind: a.runtimeKind,
          runtimeVersion: a.runtimeVersion,
          approverAuthority: a.approverAuthority,
          approverKind: a.approverKind,
          policyVersion: a.policyVersion,
          rationale: a.rationale,
          approvalDigest: a.approvalDigest,
        }))
        .sort(
          (x, y) =>
            x.scenarioId.localeCompare(y.scenarioId) || x.approvalId.localeCompare(y.approvalId),
        ),
      gates: [...r.gateResults]
        .map((g) => ({
          gateId: g.gateId,
          status: g.status,
          method: g.method,
          toolExecuted: g.toolExecuted,
          toolIdentity: g.toolIdentity,
          toolVersion: g.toolVersion ?? null,
          entryParticipated: g.entryParticipated ?? null,
          commandSummary: g.commandSummary ?? null,
          exitCode: g.exitCode ?? null,
          notApplicableJustification: g.notApplicableJustification ?? null,
          failureReason: g.failureReason ?? null,
          diagnostics: g.diagnostics.map((d) => ({
            code: d.code,
            severity: d.severity,
            message: d.message,
            file: d.file ?? null,
            line: d.line ?? null,
          })),
          artifactRefs: [...g.artifactRefs].sort(),
        }))
        .sort((x, y) => x.gateId.localeCompare(y.gateId)),
      screenshotArtifacts: [...r.screenshotArtifacts]
        .map((s) => ({
          artifactId: s.artifactId,
          scenarioId: s.spec.scenarioId,
          status: s.status,
          revisionId: s.spec.revisionId,
          sourceContentHash: s.spec.sourceContentHash,
          contentHash: s.contentHash ?? null,
          widthPx: s.widthPx ?? null,
          heightPx: s.heightPx ?? null,
          browserName: s.browserName ?? null,
          browserVersion: s.browserVersion ?? null,
          isBlankOrDegenerate: s.isBlankOrDegenerate ?? null,
        }))
        .sort((x, y) => x.artifactId.localeCompare(y.artifactId)),
      visualDiffs: [...r.visualDiffs]
        .map((d) => ({
          scenarioId: d.scenarioId,
          baselineStatus: d.baselineStatus,
          baselineArtifactId: d.baselineArtifactId ?? null,
          baselineHash: d.baselineHash ?? null,
          candidateHash: d.candidateHash ?? null,
          mismatchedPixels: d.mismatchedPixels ?? null,
          totalPixels: d.totalPixels ?? null,
          passed: d.passed,
        }))
        .sort((x, y) => x.scenarioId.localeCompare(y.scenarioId)),
      attributionLedger: [...r.attributionLedger]
        .map((l) => ({
          attributionId: l.attributionId,
          sourceId: l.sourceId,
          sourceRevision: l.sourceRevision,
          spdxExpression: l.spdxExpression,
          consumptionMode: l.consumptionMode,
          copyrightNotices: [...l.copyrightNotices].sort(),
        }))
        .sort((x, y) => x.attributionId.localeCompare(y.attributionId)),
      requiredApprovals: [...r.requiredApprovals].sort(),
      publicationEligibility: {
        eligible: r.publicationEligibility.eligible,
        targetLifecycleState: r.publicationEligibility.targetLifecycleState,
      },
    });

    const reportReasons: string[] = [];
    if (expectedHash !== r.reportHash) {
      reportReasons.push('reportHash mismatch (tampered or forged verification report)');
      upstreamBlockers.push(
        `Tampered ComponentVerificationReport '${r.verificationId}' for '${r.canonicalComponentId}': reportHash mismatch.`,
      );
    }
    const seenGates = new Set(r.gateResults.map((g) => g.gateId));
    if (
      r.gateResults.length !== MANDATORY_GATES.length ||
      !MANDATORY_GATES.every((id) => seenGates.has(id as (typeof r.gateResults)[number]['gateId']))
    ) {
      reportReasons.push('incomplete or duplicated mandatory 6-gate set');
    }
    for (const g of r.gateResults) {
      if (g.status === 'NOT_APPLICABLE_WITH_JUSTIFICATION') {
        if (g.gateId !== 'TYPE' || !g.notApplicableJustification) {
          reportReasons.push(`unjustified N/A on gate ${g.gateId}`);
        }
        continue;
      }
      if (g.status !== 'PASSED' || !g.toolExecuted) {
        reportReasons.push(`gate ${g.gateId} not tool-executed PASSED`);
      }
      if (
        (g.gateId === 'BUILD' || g.gateId === 'TYPE') &&
        (g.entryParticipated !== true || g.exitCode !== 0)
      ) {
        reportReasons.push(`gate ${g.gateId} lacks entryParticipated/exitCode=0`);
      }
    }
    if (r.axeCoreStatus !== 'EXECUTED') {
      reportReasons.push(`axeCoreStatus is ${r.axeCoreStatus}`);
    }
    const prov = r.sourceRenderProvenance;
    if (
      !prov ||
      prov.runtimeKind !== 'REACT_DOM' ||
      prov.sourceContentHash !== r.sourceContentHash ||
      prov.designSystemHash !== r.designSystemFingerprint ||
      !prov.reactVersion ||
      !prov.reactDomVersion ||
      !prov.buildTool ||
      !prov.fixturePropsHash ||
      !prov.phase09VarsHash
    ) {
      reportReasons.push('incomplete or non-REACT_DOM sourceRenderProvenance');
    }
    if (r.attributionLedger.length === 0) {
      reportReasons.push('missing attributionLedger');
    }
    if (r.trustTier === 'UNTRUSTED_ISOLATED_REQUIRED') {
      const sbx = r.sandboxExecutionEvidence;
      if (
        !sbx ||
        !sbx.imageDigestPinned ||
        sbx.osType !== 'linux' ||
        sbx.implementationId !== r.implementationId ||
        sbx.revisionId !== r.revisionId ||
        sbx.sourceContentHash !== r.sourceContentHash ||
        !['BUILD', 'TYPE', 'BROWSER'].every((st) =>
          sbx.stagesExecuted.includes(st as (typeof sbx.stagesExecuted)[number]),
        )
      ) {
        reportReasons.push('untrusted report lacks pinned Linux sandbox session evidence');
      }
    }
    const approvals = r.baselineApprovals ?? [];
    if (
      r.screenshotArtifacts.length === 0 ||
      r.visualDiffs.length === 0 ||
      approvals.length === 0
    ) {
      reportReasons.push('missing screenshot/diff/baseline approval coverage');
    } else if (approvals.some((a) => a.approvalScope !== 'PRODUCTION_APPROVAL')) {
      reportReasons.push('simulated or non-production baseline approval');
    } else {
      for (const art of r.screenshotArtifacts) {
        const matched = approvals.find(
          (a) =>
            a.scenarioId === art.spec.scenarioId &&
            a.implementationId === r.implementationId &&
            a.revisionId === r.revisionId &&
            a.sourceContentHash === r.sourceContentHash,
        );
        if (!matched) {
          reportReasons.push(`missing bound PRODUCTION_APPROVAL for ${art.spec.scenarioId}`);
        }
      }
    }
    if (
      !r.publicationEligibility.eligible ||
      r.adoptionTier !== 'PRODUCTION_ELIGIBLE' ||
      r.requiredApprovals.length > 0
    ) {
      reportReasons.push('not PRODUCTION_ELIGIBLE');
    }

    if (reportReasons.length === 0 && r.canonicalComponentId) {
      verifiedSet.add(r.canonicalComponentId);
    } else {
      unverifiedReports.push(
        `${r.canonicalComponentId}:${r.verificationId} (${reportReasons.join('; ')})`,
      );
    }
  }
  // Note: CompositionDecisionRecord.verifiedImplementationIds are only honored if backed by a
  // verified Contract 50 report in this invocation (never blindly trusted from summary lists).

  const descriptorIds = new Set(componentDescriptors.map((c) => c.id));
  const conceptualOnly: string[] = [];
  const unavailableGaps: string[] = [];
  for (const c of componentDescriptors) {
    if (!verifiedSet.has(c.id)) conceptualOnly.push(c.id);
  }
  for (const reqId of input.explicitFlags?.requiredComponentIds ?? []) {
    if (!descriptorIds.has(reqId) && !verifiedSet.has(reqId)) {
      unavailableGaps.push(reqId);
    }
  }

  const designSystemRefs = dedupeStrings([
    ...(tokenArchitecture ? [tokenArchitecture.architectureId] : []),
    ...(typographySystem ? [typographySystem.typographyId] : []),
    ...(colorSystem ? [colorSystem.colorId] : []),
    ...(layoutSystem ? [layoutSystem.layoutId] : []),
    ...(motionSystem ? [motionSystem.motionId] : []),
  ]);

  if (hasMinimalContext) {
    unresolvedQuestions.push(
      'Minimal specification lacks complete pages, user journeys, and task frequencies; confirm primary user goals before final implementation.',
    );
    assumptions.push(
      'Conservative default UX architecture applied; mark unconfirmed capabilities as PROPOSED/UNVERIFIED.',
    );
  }
  if (input.explicitFlags?.unresolvedPermissions) {
    unresolvedQuestions.push(
      'Role and permission matrix is unresolved; do not assume client visibility rules enforce access control.',
    );
  }
  if (spec.openQuestions.conflicts.length > 0) {
    for (const c of spec.openQuestions.conflicts) {
      unresolvedQuestions.push(`Unresolved specification conflict (${c.id}): ${c.summary}`);
    }
  }
  if (brownfieldRoutes.some((r) => r.disposition === 'REQUIRES_APPROVAL')) {
    requiredApprovals.push(
      'Approve migration plan for existing brownfield routes marked REQUIRES_APPROVAL before altering URLs or deep links.',
    );
  }
  if (unavailableGaps.length > 0) {
    unresolvedQuestions.push(
      `Required component capabilities unavailable in supplied registry descriptors: ${unavailableGaps.join(', ')}.`,
    );
  }
  if (engagementMode === 'BROWNFIELD' && !projectAnalysis) {
    assumptions.push(
      'Brownfield mode requested without Phase 06 ProjectAnalysisResult; route preservation relies strictly on explicit caller hints.',
    );
  }

  return {
    spec,
    specificationHash: input.specificationHash,
    projectAnalysis,
    designContext,
    designDecisionRecord,
    tokenArchitecture,
    typographySystem,
    colorSystem,
    layoutSystem,
    motionSystem,
    componentDescriptors,
    compositions,
    verificationReports,
    backendCapabilities: input.backendCapabilities ?? {},
    productName: spec.productContext.name,
    domainLabel: spec.productContext.primaryCategory || posture,
    corpusLower,
    engagementMode,
    posture,
    riskProfile,
    taskFrequency,
    expertiseLevel,
    deviceProfile,
    pointerType,
    connectivityProfile,
    idempotencyStatus,
    direction,
    locales,
    reducedMotionMode,
    glovedOperator: Boolean(input.operatingHints?.glovedOperator),
    lowBandwidth: Boolean(input.operatingHints?.lowBandwidth),
    explicitExclusions,
    prohibitedFeatures,
    brownfieldRoutes,
    preservedBrownfieldRoutes,
    hasFormsNeed,
    hasSearchNeed,
    hasFilterNeed,
    hasSortNeed,
    hasPaginationNeed,
    hasDestructiveActions,
    hasAsyncProcess,
    hasAuthSystem,
    hasPermissionConstraints,
    unresolvedPermissions: Boolean(input.explicitFlags?.unresolvedPermissions),
    hasMultiStepFlow,
    hasMinimalContext,
    hasConflictingRequirements,
    verifiedComponentIds: [...verifiedSet].sort(),
    conceptualOnlyComponentIds: [...new Set(conceptualOnly)].sort(),
    unverifiedComponentReports: [...new Set(unverifiedReports)].sort(),
    unavailableComponentGaps: [...new Set(unavailableGaps)].sort(),
    attributionLedgerRefs: [...attributionSet].sort(),
    designSystemRefs,
    selectedDirectionIds: designDecisionRecord
      ? [...designDecisionRecord.selectedDirectionIds]
      : [],
    componentCapabilityRefs: componentDescriptors.map((c) => c.id).sort(),
    upstreamValidationBlockers: upstreamBlockers,
    unresolvedQuestions: dedupeStrings([
      ...unresolvedQuestions,
      ...spec.openQuestions.questions.map((q) => q.question),
    ]),
    assumptions: dedupeStrings([
      ...assumptions,
      ...spec.openQuestions.assumptions.map((a) => a.statement),
    ]),
    requiredApprovals: dedupeStrings(requiredApprovals),
    explicitFlags: input.explicitFlags ?? {},
  };
}
