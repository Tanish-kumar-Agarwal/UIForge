import { createHash, randomUUID } from 'node:crypto';
import {
  ProductSpecificationSchema,
  ProductSpecificationSnapshotSchema,
  RequirementIntelligenceResultSchema,
  ErrorCategory,
  ErrorCode,
  UIForgeError,
  type ProductSpecification,
  type ProductSpecificationSnapshot,
  type RequirementApprovalStatus,
  type RequirementIntelligenceResult,
  type RequirementOrigin,
  type SpecAcceptanceCriterion,
  type SpecFunctionalReq,
  type SpecNonFunctionalReq,
  type SpecPageItem,
  type SpecPersonaItem,
  type SpecProvenanceTag,
  type SpecUserJourney,
  type SpecificationChangeEntry,
  type SpecificationValidationReport,
} from '@uiforge/contracts';
import { sanitizeUntrustedText } from './normalizer.js';

export function deriveProvenanceTag(
  origin: RequirementOrigin,
  approvalStatus?: RequirementApprovalStatus,
): SpecProvenanceTag {
  if (origin === 'UNRESOLVED' || approvalStatus === 'PENDING_CLARIFICATION') {
    return 'UNRESOLVED';
  }
  if (
    origin === 'EXISTING_PROJECT_FACT' ||
    approvalStatus === 'CONFIRMED' ||
    approvalStatus === 'USER_STATED'
  ) {
    return 'CONFIRMED';
  }
  if (origin === 'EXPLICIT_USER_REQUIREMENT' || origin === 'USER_PREFERENCE') {
    return 'CONFIRMED';
  }
  if (origin === 'INFERRED_REQUIREMENT') {
    return 'INFERRED';
  }
  return 'PROPOSED';
}

function canonicalStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalStringify(item)).join(',')}]`;
  }
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => a.localeCompare(b));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalStringify(v)}`).join(',')}}`;
}

export function computeSpecificationHash(spec: ProductSpecification): string {
  return createHash('sha256').update(canonicalStringify(spec)).digest('hex');
}

/**
 * Independently computes provenance tag counts across all core ProductSpecification items.
 * Shared by both buildProductSpecification() and validateProductSpecification() so counts never drift.
 */
export function computeProvenanceCounts(spec: {
  productContext: { provenanceTag: SpecProvenanceTag };
  targetAudience: { provenanceTag: SpecProvenanceTag };
  userPersonas: { items: Array<{ provenanceTag: SpecProvenanceTag }> };
  businessGoals: { goals: Array<{ provenanceTag: SpecProvenanceTag }> };
  requiredPages: {
    confirmed: Array<{ provenanceTag: SpecProvenanceTag }>;
    proposed: Array<{ provenanceTag: SpecProvenanceTag }>;
    outOfScope: Array<{ provenanceTag: SpecProvenanceTag }>;
    unresolved: Array<{ provenanceTag: SpecProvenanceTag }>;
  };
  userJourneys: { items: Array<{ provenanceTag: SpecProvenanceTag }> };
  functionalRequirements: { items: Array<{ provenanceTag: SpecProvenanceTag }> };
  nonFunctionalRequirements: { items: Array<{ provenanceTag: SpecProvenanceTag }> };
  visualConstraints: { provenanceTag: SpecProvenanceTag };
  technicalConstraints: { provenanceTag: SpecProvenanceTag };
  acceptanceCriteria: { items: Array<{ provenanceTag: SpecProvenanceTag }> };
}): {
  confirmedCount: number;
  inferredCount: number;
  proposedCount: number;
  unresolvedCount: number;
} {
  const tags: SpecProvenanceTag[] = [
    spec.productContext.provenanceTag,
    spec.targetAudience.provenanceTag,
    ...spec.userPersonas.items.map((x) => x.provenanceTag),
    ...spec.businessGoals.goals.map((x) => x.provenanceTag),
    ...spec.requiredPages.confirmed.map((x) => x.provenanceTag),
    ...spec.requiredPages.proposed.map((x) => x.provenanceTag),
    ...spec.requiredPages.outOfScope.map((x) => x.provenanceTag),
    ...spec.requiredPages.unresolved.map((x) => x.provenanceTag),
    ...spec.userJourneys.items.map((x) => x.provenanceTag),
    ...spec.functionalRequirements.items.map((x) => x.provenanceTag),
    ...spec.nonFunctionalRequirements.items.map((x) => x.provenanceTag),
    spec.visualConstraints.provenanceTag,
    spec.technicalConstraints.provenanceTag,
    ...spec.acceptanceCriteria.items.map((x) => x.provenanceTag),
  ];

  return {
    confirmedCount: tags.filter((t) => t === 'CONFIRMED').length,
    inferredCount: tags.filter((t) => t === 'INFERRED').length,
    proposedCount: tags.filter((t) => t === 'PROPOSED').length,
    unresolvedCount: tags.filter((t) => t === 'UNRESOLVED').length,
  };
}

function deepFreeze<T>(obj: T): T {
  if (obj === null || typeof obj !== 'object') {
    return obj;
  }
  Object.freeze(obj);
  for (const key of Object.getOwnPropertyNames(obj)) {
    const val = (obj as Record<string, unknown>)[key];
    if (val !== null && typeof val === 'object' && !Object.isFrozen(val)) {
      deepFreeze(val);
    }
  }
  return obj;
}

export interface BuildProductSpecOptions {
  originalUserIntent?: string;
}

/**
 * Builds a canonical Contract 31 ProductSpecification containing all 12 mandatory sections
 * from a validated Phase 07.1–07.3 RequirementIntelligenceResult without fabricating
 * personas, business goals, journeys, or unapproved scope.
 */
export function buildProductSpecification(
  rawResult: RequirementIntelligenceResult,
  options: BuildProductSpecOptions = {},
): ProductSpecification {
  const parsed = RequirementIntelligenceResultSchema.safeParse(rawResult);
  if (!parsed.success) {
    throw new UIForgeError({
      code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
      category: ErrorCategory.VALIDATION,
      message: 'Cannot build ProductSpecification from invalid Contract 30 result.',
      fieldErrors: parsed.error.issues.map((i) => ({
        path: i.path.join('.') || 'result',
        issue: i.message,
      })),
    });
  }

  const result = parsed.data;
  const r = result.requirements;
  const decomp = r.decomposition;

  const rawIntent = options.originalUserIntent ?? r.productIdentity.summary;
  const sanitizedIntent =
    sanitizeUntrustedText(rawIntent, 'USER_INPUT').sanitized ||
    r.productIdentity.summary ||
    'Unspecified user request';

  // ------------------------------------------------------------------
  // 1. ProductContext
  // ------------------------------------------------------------------
  const productContext: ProductSpecification['productContext'] = {
    name: r.productIdentity.name,
    summary: r.productIdentity.summary,
    originalUserIntent: sanitizedIntent,
    mode: r.productIdentity.mode,
    engagementMode: r.websiteType.engagementMode,
    inputFormat: r.productIdentity.inputFormat,
    primaryCategory: r.productCategory.primary,
    secondaryCategories: r.productCategory.secondary,
    websiteType: r.websiteType.primary,
    phase05Patterns: r.productCategory.phase05Patterns,
    brownfieldProject: r.brownfieldContext
      ? {
          projectName: r.brownfieldContext.projectName,
          framework: r.brownfieldContext.framework,
          router: r.brownfieldContext.router,
          language: r.brownfieldContext.language,
          stylingEngine: r.brownfieldContext.stylingEngine,
          existingRoutesCount: r.brownfieldContext.existingRoutesCount,
          existingComponentsCount: r.brownfieldContext.existingComponentsCount,
          analysisStatus: r.brownfieldContext.analysisStatus,
        }
      : undefined,
    origin: r.productCategory.origin,
    confidence: r.productCategory.confidence,
    provenanceTag: deriveProvenanceTag(r.productCategory.origin),
  };

  // ------------------------------------------------------------------
  // 2. TargetAudience
  // ------------------------------------------------------------------
  const targetAudience: ProductSpecification['targetAudience'] = {
    status: r.targetAudience.status,
    segmentType: r.targetAudience.segmentType,
    technicalFamiliarity: r.targetAudience.technicalFamiliarity,
    primaryUsers: r.targetAudience.primaryUsers,
    secondaryUsers: r.targetAudience.secondaryUsers,
    accessibilityNeeds: r.targetAudience.accessibilityNeeds,
    deviceContext: r.targetAudience.deviceContext,
    geographicOrLanguage: r.targetAudience.geographicOrLanguage,
    provenanceTag:
      r.targetAudience.status === 'STATED'
        ? 'CONFIRMED'
        : r.targetAudience.status === 'PARTIALLY_INFERRED'
          ? 'INFERRED'
          : 'UNRESOLVED',
  };

  // ------------------------------------------------------------------
  // 3. UserPersonas (NEVER fabricate demographics, names, or bios!)
  // ------------------------------------------------------------------
  const personaItems: SpecPersonaItem[] = [];
  if (r.targetAudience.status !== 'UNRESOLVED' && r.targetAudience.primaryUsers.length > 0) {
    r.targetAudience.primaryUsers.forEach((user, idx) => {
      personaItems.push({
        id: `PER-${String(idx + 1).padStart(2, '0')}`,
        roleLabel: user.value,
        goals: r.targetAudience.goals.map((g) => g.value),
        needs: r.targetAudience.needs.map((n) => n.value),
        technicalFamiliarity: r.targetAudience.technicalFamiliarity,
        origin: user.origin,
        confidence: user.confidence,
        approvalStatus: user.approvalStatus,
        provenanceTag: deriveProvenanceTag(user.origin, user.approvalStatus),
        sourceEvidence: user.sourceEvidence,
      });
    });
  }
  const userPersonas: ProductSpecification['userPersonas'] = {
    status: personaItems.length > 0 ? 'DERIVED_FROM_STATED_ROLES' : 'UNRESOLVED',
    items: personaItems,
    unresolvedReason:
      personaItems.length === 0
        ? 'No user roles or audiences were explicitly stated; UIForge never fabricates personas or demographics.'
        : undefined,
    fabricationGuard:
      'Grounded strictly in stated user roles; no synthetic names, ages, incomes, or fictional quotes generated.',
  };

  // ------------------------------------------------------------------
  // 4. BusinessGoals (NEVER fabricate KPIs or targets!)
  // ------------------------------------------------------------------
  const businessGoals: ProductSpecification['businessGoals'] = {
    status: r.businessGoals.status,
    goals: r.businessGoals.goals.map((g) => ({
      ...g,
      provenanceTag: deriveProvenanceTag(g.origin, g.approvalStatus),
    })),
    proposedMetrics: r.businessGoals.proposedMetrics,
    unresolvedReason:
      r.businessGoals.goals.length === 0
        ? 'No business goals were explicitly stated; UIForge will not fabricate KPIs or conversion targets.'
        : undefined,
  };

  // ------------------------------------------------------------------
  // 5. RequiredPages (segregated by approval classification)
  // ------------------------------------------------------------------
  const toSpecPage = (p: (typeof r.pages.items)[number]): SpecPageItem => {
    const fallbackSlug = p.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    const route =
      p.routeHint && p.routeHint.startsWith('/')
        ? p.routeHint
        : !fallbackSlug || fallbackSlug === 'home' || fallbackSlug === 'landing'
          ? '/'
          : `/${fallbackSlug}`;
    const existingRouteMatch = decomp?.pages.find((dp) => dp.route === route)?.existingRouteMatch;
    return {
      id: p.id,
      name: p.name,
      route,
      purpose: p.purpose,
      classification: p.classification,
      origin: p.origin,
      confidence: p.confidence,
      approvalStatus: p.approvalStatus,
      provenanceTag: deriveProvenanceTag(p.origin, p.approvalStatus),
      dependencies: p.dependencies,
      existingRouteMatch,
      sourceEvidence: p.sourceEvidence,
    };
  };

  const allSpecPages = r.pages.items.map(toSpecPage);
  const requiredPages: ProductSpecification['requiredPages'] = {
    status: r.pages.status,
    confirmed: allSpecPages.filter((p) => p.classification === 'REQUIRED'),
    proposed: allSpecPages.filter((p) => p.classification === 'RECOMMENDED'),
    outOfScope: allSpecPages.filter((p) => p.classification === 'OUT_OF_SCOPE'),
    unresolved: allSpecPages.filter(
      (p) => p.classification === 'UNRESOLVED' || p.classification === 'OPTIONAL',
    ),
  };

  // ------------------------------------------------------------------
  // 6. UserJourneys (grounded strictly in real in-scope pages & requirements)
  // ------------------------------------------------------------------
  const activePages = [...requiredPages.confirmed, ...requiredPages.proposed];
  const journeyItems: SpecUserJourney[] = [];

  if (activePages.length > 0) {
    const primaryActor = personaItems[0]?.roleLabel ?? 'Visitor (role unresolved)';
    const entryPage = activePages.find((p) => p.route === '/') ?? activePages[0]!;
    const coreSteps: SpecUserJourney['steps'] = activePages.slice(0, 20).map((p, idx) => ({
      order: idx + 1,
      action:
        idx === 0
          ? `Open '${p.name}' (${p.route}) to understand the product offering.`
          : `Navigate to '${p.name}' (${p.route}) to continue the workflow.`,
      pageId: p.id,
      expectedFeedback: `Route '${p.route}' renders with logical heading structure and active navigation indicator.`,
    }));
    const allConfirmed = activePages.every((p) => p.classification === 'REQUIRED');
    journeyItems.push({
      id: `JRN-${String(journeyItems.length + 1).padStart(2, '0')}`,
      title: `Primary navigation & discovery flow (${r.productIdentity.name})`,
      actor: primaryActor,
      goal: 'Complete primary orientation and move across in-scope pages cleanly.',
      entryPageId: entryPage.id,
      steps: coreSteps,
      successOutcome: 'User reaches intended in-scope view with clear orientation and feedback.',
      failureStates: ['Unknown route fallback (not found)', 'Recoverable route-loading error'],
      origin: allConfirmed ? 'INFERRED_REQUIREMENT' : 'RECOMMENDATION',
      approvalStatus: allConfirmed ? 'PROPOSED' : 'PENDING_CLARIFICATION',
      provenanceTag: allConfirmed ? 'INFERRED' : 'PROPOSED',
    });

    for (const req of r.functionalRequirements.filter(
      (item) => item.priority !== 'PROHIBITED' && item.priority !== 'OPTIONAL',
    )) {
      const targetPage =
        activePages.find((p) =>
          req.id === 'REQ-CART'
            ? /cart|product/i.test(p.name)
            : req.id === 'REQ-SEARCH' || req.id === 'REQ-FILTER' || req.id === 'REQ-SORT'
              ? /catalog|product|home|search|api/i.test(p.name)
              : /contact|form|login|account/i.test(p.name),
        ) ?? entryPage;

      journeyItems.push({
        id: `JRN-${String(journeyItems.length + 1).padStart(2, '0')}`,
        title: req.title,
        actor: req.actor,
        goal: req.expectedBehavior,
        entryPageId: targetPage.id,
        steps: [
          {
            order: 1,
            action: `Open '${targetPage.name}' (${targetPage.route}) containing '${req.title}'.`,
            pageId: targetPage.id,
            expectedFeedback: 'Control is visibly labeled and keyboard focusable.',
          },
          {
            order: 2,
            action: `Execute '${req.title}' action.`,
            pageId: targetPage.id,
            requirementId: req.id,
            expectedFeedback: req.expectedBehavior,
          },
        ],
        successOutcome:
          req.acceptanceCriteria[0] ?? `'${req.title}' completes with accessible feedback.`,
        failureStates: [
          'Loading state displayed without layout shift',
          'Empty / zero-result state with reset guidance',
          'Recoverable validation or request error state',
        ],
        origin: req.origin,
        approvalStatus: req.approvalStatus,
        provenanceTag: deriveProvenanceTag(req.origin, req.approvalStatus),
      });
    }
  }

  const userJourneys: ProductSpecification['userJourneys'] = {
    status:
      journeyItems.length === 0
        ? 'UNRESOLVED'
        : requiredPages.confirmed.length > 0
          ? 'DERIVED'
          : 'PARTIAL',
    items: journeyItems,
    unresolvedReason:
      journeyItems.length === 0
        ? 'No in-scope pages exist yet to ground user journeys; UIForge will not invent journeys.'
        : undefined,
  };

  // ------------------------------------------------------------------
  // 7. FunctionalRequirements
  // ------------------------------------------------------------------
  const functionalItems: SpecFunctionalReq[] = r.functionalRequirements.map((req) => ({
    ...req,
    provenanceTag: deriveProvenanceTag(req.origin, req.approvalStatus),
    decomposedComponentIds:
      decomp?.components.filter((c) => c.parentRequirementIds.includes(req.id)).map((c) => c.id) ??
      [],
    decomposedInteractionIds:
      decomp?.interactions
        .filter((i) => i.parentRequirementIds.includes(req.id))
        .map((i) => i.id) ?? [],
    testIds:
      decomp?.tests.filter((t) => t.parentRequirementIds.includes(req.id)).map((t) => t.id) ?? [],
  }));

  const functionalRequirements: ProductSpecification['functionalRequirements'] = {
    status:
      functionalItems.length === 0
        ? 'UNRESOLVED'
        : functionalItems.some((f) => f.origin === 'EXPLICIT_USER_REQUIREMENT')
          ? 'STATED'
          : 'PARTIALLY_INFERRED',
    items: functionalItems,
  };

  // ------------------------------------------------------------------
  // 8. NonFunctionalRequirements
  // ------------------------------------------------------------------
  const nfrItems: SpecNonFunctionalReq[] = [];
  const pushNfr = (nfr: Omit<SpecNonFunctionalReq, 'id'>): void => {
    nfrItems.push({ id: `NFR-${String(nfrItems.length + 1).padStart(2, '0')}`, ...nfr });
  };

  for (const a11y of decomp?.accessibility ?? []) {
    pushNfr({
      category: 'accessibility',
      statement: a11y.contrastRequirement,
      measurableTarget: `WCAG 2.2 AA (${a11y.wcagCriteria.join(', ')})`,
      priority: a11y.priority,
      origin: a11y.origin,
      confidence: 'HIGH',
      approvalStatus: a11y.approvalStatus,
      provenanceTag: deriveProvenanceTag(a11y.origin, a11y.approvalStatus),
      sourceEvidence: `decomposition:${a11y.id}`,
    });
  }
  for (const rsp of decomp?.responsive ?? []) {
    pushNfr({
      category: 'responsive',
      statement: `${rsp.mobileBehavior} ${rsp.overflowHandling}`,
      measurableTarget: 'Zero document horizontal overflow at 320px, 768px, and 1280px',
      priority: rsp.priority,
      origin: rsp.origin,
      confidence: 'HIGH',
      approvalStatus: rsp.approvalStatus,
      provenanceTag: deriveProvenanceTag(rsp.origin, rsp.approvalStatus),
      sourceEvidence: `decomposition:${rsp.id}`,
    });
  }
  for (const c of r.existingConstraints.items) {
    const mappedCat: SpecNonFunctionalReq['category'] =
      c.category === 'accessibility'
        ? 'accessibility'
        : c.category === 'performance'
          ? 'performance'
          : c.category === 'security'
            ? 'security'
            : c.category === 'browser-compatibility'
              ? 'browser-compatibility'
              : 'other';
    pushNfr({
      category: mappedCat,
      statement: c.statement,
      priority: c.binding ? 'MANDATORY' : 'PREFERRED',
      origin: c.origin,
      confidence: c.confidence,
      approvalStatus: c.origin === 'EXISTING_PROJECT_FACT' ? 'CONFIRMED' : 'USER_STATED',
      provenanceTag: deriveProvenanceTag(c.origin),
      sourceEvidence: c.sourceEvidence,
    });
  }

  // ------------------------------------------------------------------
  // 9. VisualConstraints
  // ------------------------------------------------------------------
  const visualConstraints: ProductSpecification['visualConstraints'] = {
    status: r.visualPreferences.status,
    themeMode: r.visualPreferences.themeMode,
    preserveExistingIdentity: r.visualPreferences.preserveExistingIdentity,
    brandPersonality: r.brandPersonality.attributes,
    items: r.visualPreferences.items,
    contentAssets: r.contentRequirements.items,
    provenanceTag:
      r.visualPreferences.status === 'STATED'
        ? 'CONFIRMED'
        : r.visualPreferences.status === 'PARTIALLY_INFERRED'
          ? 'INFERRED'
          : 'UNRESOLVED',
  };

  // ------------------------------------------------------------------
  // 10. TechnicalConstraints
  // ------------------------------------------------------------------
  const technicalConstraints: ProductSpecification['technicalConstraints'] = {
    status: r.technologyRestrictions.status,
    technologies: r.technologyRestrictions.items,
    constraints: r.existingConstraints.items,
    dataIntegrations: decomp?.dataRequirements ?? [],
    provenanceTag:
      r.technologyRestrictions.status === 'STATED' ||
      r.technologyRestrictions.status === 'PROJECT_DERIVED'
        ? 'CONFIRMED'
        : r.technologyRestrictions.status === 'CONFLICTED'
          ? 'INFERRED'
          : 'UNRESOLVED',
  };

  // ------------------------------------------------------------------
  // 11. AcceptanceCriteria
  // ------------------------------------------------------------------
  const acItems: SpecAcceptanceCriterion[] = [];
  const pushAc = (ac: Omit<SpecAcceptanceCriterion, 'id'>): void => {
    if (acItems.some((e) => e.statement === ac.statement)) return;
    acItems.push({ id: `AC-${String(acItems.length + 1).padStart(2, '0')}`, ...ac });
  };

  for (const t of decomp?.tests ?? []) {
    pushAc({
      category: t.category,
      statement: t.criterion,
      verificationMethod: t.verificationMethod,
      linkedRequirementIds: t.parentRequirementIds.filter((id) => id.startsWith('REQ-')),
      linkedTestIds: [t.id],
      origin: t.origin,
      approvalStatus: t.approvalStatus,
      provenanceTag: deriveProvenanceTag(t.origin, t.approvalStatus),
    });
  }
  for (const criterion of r.acceptanceCriteria) {
    pushAc({
      category: 'GOVERNANCE',
      statement: criterion,
      verificationMethod: 'MANUAL_REVIEW',
      linkedRequirementIds: [],
      linkedTestIds: [],
      origin: 'INFERRED_REQUIREMENT',
      approvalStatus: 'PROPOSED',
      provenanceTag: 'INFERRED',
    });
  }

  // ------------------------------------------------------------------
  // 12. OpenQuestions
  // ------------------------------------------------------------------
  const decisions = r.decisions ?? [];
  const openQuestions: ProductSpecification['openQuestions'] = {
    questions: r.clarificationQuestions,
    missingDetails: r.missingDetails ?? [],
    conflicts: r.conflicts,
    assumptions: r.assumptions,
    deferredDecisions: decisions.filter((d) => d.status === 'DEFERRED'),
    rejectedDecisions: decisions.filter((d) => d.status === 'REJECTED'),
  };

  // ------------------------------------------------------------------
  // Provenance summary counts across core specification items
  // ------------------------------------------------------------------
  const provenanceCounts = computeProvenanceCounts({
    productContext,
    targetAudience,
    userPersonas,
    businessGoals,
    requiredPages,
    userJourneys,
    functionalRequirements,
    nonFunctionalRequirements: { items: nfrItems },
    visualConstraints,
    technicalConstraints,
    acceptanceCriteria: { items: acItems },
  });

  const spec: ProductSpecification = {
    $schema: 'https://schemas.uiforge.dev/v1/product-specification.json',
    specificationVersion: '1.0.0',
    revision: r.productIdentity.revision,
    productContext,
    targetAudience,
    userPersonas,
    businessGoals,
    requiredPages,
    userJourneys,
    functionalRequirements,
    nonFunctionalRequirements: { items: nfrItems },
    visualConstraints,
    technicalConstraints,
    acceptanceCriteria: { items: acItems },
    openQuestions,
    readiness: r.readiness,
    provenanceSummary: {
      ...provenanceCounts,
      confirmedDecisions: decisions.filter((d) => d.status === 'CONFIRMED'),
      supersededDecisions: decisions.filter((d) => d.status === 'SUPERSEDED'),
      traceabilityChains: decomp?.traceabilityChains ?? [],
      securityFlags: r.securityFlags,
      limitations: [
        ...r.processingBoundaries.limitations,
        'UserPersonas are strictly derived from stated roles and never fabricated with synthetic demographics.',
      ],
    },
  };

  return ProductSpecificationSchema.parse(spec);
}

/**
 * Computes a deterministic change list between two ProductSpecification revisions.
 */
export function diffSpecifications(
  prev: ProductSpecification,
  next: ProductSpecification,
): SpecificationChangeEntry[] {
  const changes: SpecificationChangeEntry[] = [];

  if (prev.readiness.status !== next.readiness.status) {
    changes.push({
      kind: 'MODIFIED',
      section: 'readiness',
      itemId: 'readiness.status',
      summary: `Readiness changed from ${prev.readiness.status} to ${next.readiness.status}.`,
    });
  }
  if (prev.visualConstraints.themeMode !== next.visualConstraints.themeMode) {
    changes.push({
      kind: 'MODIFIED',
      section: 'visualConstraints',
      itemId: 'visualConstraints.themeMode',
      summary: `Theme mode changed from ${prev.visualConstraints.themeMode} to ${next.visualConstraints.themeMode}.`,
    });
  }
  if (prev.targetAudience.status !== next.targetAudience.status) {
    changes.push({
      kind: 'MODIFIED',
      section: 'targetAudience',
      itemId: 'targetAudience.status',
      summary: `Target audience status changed from ${prev.targetAudience.status} to ${next.targetAudience.status}.`,
    });
  }

  const diffList = (
    section: string,
    prevItems: Array<{ id: string; label: string }>,
    nextItems: Array<{ id: string; label: string }>,
  ): void => {
    const prevMap = new Map(prevItems.map((i) => [i.id, i.label]));
    const nextMap = new Map(nextItems.map((i) => [i.id, i.label]));
    for (const [id, label] of nextMap) {
      if (!prevMap.has(id)) {
        changes.push({ kind: 'ADDED', section, itemId: id, summary: `Added ${label}.` });
      } else if (prevMap.get(id) !== label) {
        changes.push({
          kind: 'MODIFIED',
          section,
          itemId: id,
          summary: `Updated from '${prevMap.get(id)}' to '${label}'.`,
        });
      }
    }
    for (const [id, label] of prevMap) {
      if (!nextMap.has(id)) {
        changes.push({ kind: 'REMOVED', section, itemId: id, summary: `Removed ${label}.` });
      }
    }
  };

  diffList(
    'requiredPages',
    [...prev.requiredPages.confirmed, ...prev.requiredPages.proposed].map((p) => ({
      id: p.id,
      label: `${p.name} (${p.route}) [${p.classification}]`,
    })),
    [...next.requiredPages.confirmed, ...next.requiredPages.proposed].map((p) => ({
      id: p.id,
      label: `${p.name} (${p.route}) [${p.classification}]`,
    })),
  );

  diffList(
    'functionalRequirements',
    prev.functionalRequirements.items.map((r) => ({ id: r.id, label: r.title })),
    next.functionalRequirements.items.map((r) => ({ id: r.id, label: r.title })),
  );

  diffList(
    'openQuestions',
    prev.openQuestions.questions.map((q) => ({ id: q.id, label: q.question })),
    next.openQuestions.questions.map((q) => ({ id: q.id, label: q.question })),
  );

  diffList(
    'decisions',
    [
      ...prev.provenanceSummary.confirmedDecisions,
      ...prev.provenanceSummary.supersededDecisions,
    ].map((d) => ({ id: d.id, label: `${d.status}: ${d.value}` })),
    [
      ...next.provenanceSummary.confirmedDecisions,
      ...next.provenanceSummary.supersededDecisions,
    ].map((d) => ({ id: d.id, label: `${d.status}: ${d.value}` })),
  );

  diffList(
    'conflicts',
    prev.openQuestions.conflicts.map((c) => ({ id: c.id, label: c.summary })),
    next.openQuestions.conflicts.map((c) => ({ id: c.id, label: c.summary })),
  );

  return changes;
}

/**
 * Creates a deeply frozen, SHA-256 content-hashed immutable ProductSpecificationSnapshot
 * with revision lineage and deterministic change tracking.
 */
export function createSpecificationSnapshot(
  spec: ProductSpecification,
  validation: SpecificationValidationReport,
  sourceAnalysisId: string = randomUUID(),
  previousSnapshot?: ProductSpecificationSnapshot,
): ProductSpecificationSnapshot {
  const contentHash = computeSpecificationHash(spec);
  const revision = previousSnapshot ? previousSnapshot.revision + 1 : spec.revision;
  const changesFromPrevious = previousSnapshot
    ? diffSpecifications(previousSnapshot.specification, spec)
    : [];

  const snapshot = ProductSpecificationSnapshotSchema.parse({
    $schema: 'https://schemas.uiforge.dev/v1/product-specification-snapshot.json',
    snapshotId: randomUUID(),
    revision,
    contentHash,
    parentSnapshotHash: previousSnapshot?.contentHash,
    createdAt: new Date().toISOString(),
    sourceAnalysisId,
    specification: spec,
    validation,
    changesFromPrevious,
  });

  return deepFreeze(snapshot);
}

/**
 * Verifies a snapshot's structural integrity and SHA-256 content hash.
 */
export function verifySnapshotIntegrity(snapshot: unknown): {
  valid: boolean;
  reason?: string;
} {
  const parsed = ProductSpecificationSnapshotSchema.safeParse(snapshot);
  if (!parsed.success) {
    return {
      valid: false,
      reason: `Snapshot failed Contract 31 schema validation (${parsed.error.issues.length} issue(s)).`,
    };
  }
  const actualHash = computeSpecificationHash(parsed.data.specification);
  if (actualHash !== parsed.data.contentHash) {
    return {
      valid: false,
      reason: `Snapshot hash mismatch: expected ${parsed.data.contentHash}, computed ${actualHash}.`,
    };
  }
  return { valid: true };
}

/**
 * Renders a readable Markdown document covering all 12 mandatory ProductSpecification
 * sections, validation status, provenance counts, and optional snapshot metadata.
 */
export function renderProductSpecificationMarkdown(
  spec: ProductSpecification,
  validation?: SpecificationValidationReport,
  snapshot?: ProductSpecificationSnapshot,
): string {
  const lines: string[] = [];
  lines.push('# UIForge Structured Product Specification');
  lines.push('');
  lines.push(`- **Specification Version:** \`${spec.specificationVersion}\``);
  lines.push(`- **Revision:** \`${spec.revision}\``);
  lines.push(`- **Readiness:** \`${spec.readiness.status}\``);
  if (validation) {
    lines.push(
      `- **Validation:** \`${validation.status}\` (Errors: ${validation.summary.errorCount}, Warnings: ${validation.summary.warningCount})`,
    );
  }
  if (snapshot) {
    lines.push(`- **Snapshot Hash (SHA-256):** \`${snapshot.contentHash}\``);
    if (snapshot.parentSnapshotHash) {
      lines.push(`- **Parent Snapshot Hash:** \`${snapshot.parentSnapshotHash}\``);
    }
  }
  lines.push(
    `- **Provenance Summary:** Confirmed: ${spec.provenanceSummary.confirmedCount}, Inferred: ${spec.provenanceSummary.inferredCount}, Proposed: ${spec.provenanceSummary.proposedCount}, Unresolved: ${spec.provenanceSummary.unresolvedCount}`,
  );
  lines.push('');

  lines.push('## 1. ProductContext');
  lines.push(`- **Name:** ${spec.productContext.name}`);
  lines.push(
    `- **Mode:** \`${spec.productContext.mode}\` (\`${spec.productContext.engagementMode}\`)`,
  );
  lines.push(
    `- **Category / Type:** \`${spec.productContext.primaryCategory}\` / \`${spec.productContext.websiteType}\``,
  );
  lines.push(`- **Original Intent:** ${spec.productContext.originalUserIntent}`);
  lines.push('');

  lines.push('## 2. TargetAudience');
  lines.push(
    `- **Status:** \`${spec.targetAudience.status}\` (\`${spec.targetAudience.segmentType}\`, familiarity: \`${spec.targetAudience.technicalFamiliarity}\`)`,
  );
  lines.push('');

  lines.push('## 3. UserPersonas');
  lines.push(`- **Status:** \`${spec.userPersonas.status}\``);
  if (spec.userPersonas.items.length === 0) {
    lines.push(`*${spec.userPersonas.unresolvedReason}*`);
  } else {
    for (const p of spec.userPersonas.items) {
      lines.push(`- **${p.id}** ${p.roleLabel} [\`${p.provenanceTag}\`]`);
    }
  }
  lines.push('');

  lines.push('## 4. BusinessGoals');
  lines.push(`- **Status:** \`${spec.businessGoals.status}\``);
  if (spec.businessGoals.goals.length === 0) {
    lines.push(`*${spec.businessGoals.unresolvedReason}*`);
  } else {
    for (const g of spec.businessGoals.goals) {
      lines.push(
        `- **${g.id}** [\`${g.provenanceTag}\`, measurable: ${g.measurable ? 'Yes' : 'No'}]: ${g.value}`,
      );
    }
  }
  lines.push('');

  lines.push('## 5. RequiredPages');
  lines.push(
    `- **Status:** \`${spec.requiredPages.status}\` (Confirmed: ${spec.requiredPages.confirmed.length}, Proposed: ${spec.requiredPages.proposed.length}, OutOfScope: ${spec.requiredPages.outOfScope.length})`,
  );
  for (const p of [...spec.requiredPages.confirmed, ...spec.requiredPages.proposed]) {
    lines.push(
      `- **${p.id}** \`${p.route}\` — ${p.name} [\`${p.classification}\` / \`${p.provenanceTag}\`]`,
    );
  }
  lines.push('');

  lines.push('## 6. UserJourneys');
  lines.push(`- **Status:** \`${spec.userJourneys.status}\``);
  if (spec.userJourneys.items.length === 0) {
    lines.push(`*${spec.userJourneys.unresolvedReason}*`);
  } else {
    for (const j of spec.userJourneys.items) {
      lines.push(
        `- **${j.id}** ${j.title} (actor: ${j.actor}, entry: \`${j.entryPageId}\`, [\`${j.provenanceTag}\`])`,
      );
    }
  }
  lines.push('');

  lines.push('## 7. FunctionalRequirements');
  if (spec.functionalRequirements.items.length === 0) {
    lines.push('*No explicit functional requirements stated (`UNRESOLVED`).*');
  } else {
    for (const req of spec.functionalRequirements.items) {
      lines.push(`- **${req.id}** ${req.title} [\`${req.priority}\` / \`${req.provenanceTag}\`]`);
    }
  }
  lines.push('');

  lines.push('## 8. NonFunctionalRequirements');
  for (const nfr of spec.nonFunctionalRequirements.items) {
    lines.push(
      `- **${nfr.id}** [\`${nfr.category}\` / \`${nfr.provenanceTag}\`]: ${nfr.statement}`,
    );
  }
  lines.push('');

  lines.push('## 9. VisualConstraints');
  lines.push(
    `- **Status:** \`${spec.visualConstraints.status}\`, Theme: \`${spec.visualConstraints.themeMode}\`, Preserve Existing: ${spec.visualConstraints.preserveExistingIdentity ? 'Yes' : 'No'}`,
  );
  lines.push('');

  lines.push('## 10. TechnicalConstraints');
  lines.push(
    `- **Status:** \`${spec.technicalConstraints.status}\` (Technologies: ${spec.technicalConstraints.technologies.length}, Constraints: ${spec.technicalConstraints.constraints.length}, DataIntegrations: ${spec.technicalConstraints.dataIntegrations.length})`,
  );
  lines.push('');

  lines.push('## 11. AcceptanceCriteria');
  for (const ac of spec.acceptanceCriteria.items) {
    lines.push(
      `- **${ac.id}** [\`${ac.category}\` / \`${ac.verificationMethod}\`]: ${ac.statement}`,
    );
  }
  lines.push('');

  lines.push('## 12. OpenQuestions');
  lines.push(
    `- Open Questions: ${spec.openQuestions.questions.length}, Missing Details: ${spec.openQuestions.missingDetails.length}, Conflicts: ${spec.openQuestions.conflicts.length}, Assumptions: ${spec.openQuestions.assumptions.length}`,
  );
  for (const q of spec.openQuestions.questions) {
    lines.push(`- **${q.id}** [\`${q.severity}\`]: ${q.question}`);
  }
  lines.push('');

  return lines.join('\n');
}
