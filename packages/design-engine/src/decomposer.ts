import type {
  DecomposedAccessibilitySpec,
  DecomposedComponentSpec,
  DecomposedDataSpec,
  DecomposedInteractionSpec,
  DecomposedPageSpec,
  DecomposedResponsiveSpec,
  DecomposedSectionSpec,
  DecomposedTestSpec,
  NonApplicableDimension,
  ProjectAnalysisResult,
  RequirementDecomposition,
  RequirementIntelligenceContent,
  TraceabilityChain,
} from '@uiforge/contracts';

/**
 * UIForge Phase 07.3 Requirement Decomposition Engine.
 * Transforms clarified Contract 30 requirements (plus optional Phase 06 brownfield context)
 * into eight interconnected specification levels with end-to-end traceability chains.
 *
 * Guarantees:
 * - Zero invented pages, backend APIs, databases, or unrequested features.
 * - Reuses existing Phase 06 components/routes before proposing new ones.
 * - Marks genuinely non-applicable dimensions explicitly with reasons.
 * - Produces specifications only (never emits application source code).
 */
export function decomposeRequirements(
  requirements: RequirementIntelligenceContent,
  projectAnalysis?: ProjectAnalysisResult,
): RequirementDecomposition {
  const existingComponents = projectAnalysis?.analysis.architecture.components ?? [];
  const existingRoutes = projectAnalysis?.analysis.architecture.routes ?? [];
  const brownfield = projectAnalysis?.analysis;
  const activeDecisions = (requirements.decisions ?? []).filter((d) => d.status === 'CONFIRMED');

  const status: RequirementDecomposition['status'] =
    requirements.readiness.status === 'BLOCKED'
      ? 'BLOCKED'
      : requirements.readiness.status === 'CLARIFICATION_REQUIRED'
        ? 'PARTIAL_PENDING_CLARIFICATION'
        : 'COMPLETE';

  const statusReason =
    status === 'BLOCKED'
      ? `Blocked: ${requirements.readiness.conflictCount} unresolved conflict(s) prevent implementation-ready decomposition.`
      : status === 'PARTIAL_PENDING_CLARIFICATION'
        ? `Partial specification only: ${requirements.readiness.blockingCount} blocking clarification item(s) remain open; proposed items are not approved scope.`
        : requirements.readiness.status === 'READY_WITH_ASSUMPTIONS'
          ? `Decomposition complete with ${requirements.assumptions.length} tracked low-risk assumption(s).`
          : 'Decomposition complete across all applicable specification levels with zero blocking items.';

  const pages: DecomposedPageSpec[] = [];
  const sections: DecomposedSectionSpec[] = [];
  const components: DecomposedComponentSpec[] = [];
  const interactions: DecomposedInteractionSpec[] = [];
  const dataRequirements: DecomposedDataSpec[] = [];
  const accessibility: DecomposedAccessibilitySpec[] = [];
  const responsive: DecomposedResponsiveSpec[] = [];
  const tests: DecomposedTestSpec[] = [];
  const nonApplicableDimensions: NonApplicableDimension[] = [];
  const traceabilityChains: TraceabilityChain[] = [];

  const inScopePages = requirements.pages.items.filter((p) => p.classification !== 'OUT_OF_SCOPE');
  const activeFunctionalReqs = requirements.functionalRequirements.filter(
    (r) => r.priority !== 'PROHIBITED' && r.priority !== 'OPTIONAL',
  );
  const audienceRoles =
    requirements.targetAudience.primaryUsers.length > 0
      ? requirements.targetAudience.primaryUsers.map((u) => u.value)
      : ['End user (role unresolved)'];

  // ------------------------------------------------------------------
  // 1. PAGE-LEVEL SPECIFICATIONS (DPG-*)
  // ------------------------------------------------------------------
  for (const page of inScopePages) {
    const route = page.routeHint ?? `/${page.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
    const existingRoute = existingRoutes.find((r) => r.routePath === route)?.filePath;
    const isApproved =
      page.classification === 'REQUIRED' &&
      (page.approvalStatus === 'CONFIRMED' || page.approvalStatus === 'USER_STATED');
    const primaryActions = derivePageActions(page.name, requirements);

    const pagePriority =
      page.classification === 'REQUIRED'
        ? 'MANDATORY'
        : page.classification === 'RECOMMENDED'
          ? 'PREFERRED'
          : page.classification === 'OUT_OF_SCOPE'
            ? 'PROHIBITED'
            : 'OPTIONAL';

    pages.push({
      id: `DPG-${String(pages.length + 1).padStart(2, '0')}`,
      name: page.name,
      route,
      purpose: page.purpose,
      contentSummary: derivePageContent(page.name, requirements),
      userRoles: audienceRoles,
      primaryActions,
      existingRouteMatch: existingRoute,
      parentRequirementIds: [page.id],
      priority: pagePriority,
      origin: page.origin,
      approvalStatus: page.approvalStatus,
      dependencies: existingRoute ? [`existing-route:${existingRoute}`] : [],
      acceptanceCriteria: [
        `Route '${route}' renders '${page.name}' with clear heading hierarchy and landmark structure.`,
        isApproved
          ? `Approved scope item '${page.id}' is navigable and matches confirmed requirements.`
          : `Unapproved proposal '${page.id}' remains flagged as ${page.classification} until explicitly confirmed.`,
      ],
    });
  }

  if (pages.length === 0) {
    nonApplicableDimensions.push({
      level: 'pages',
      reason:
        'No pages or routes were explicitly stated or safely recommended; UIForge will not invent unrequested pages.',
    });
  }

  // ------------------------------------------------------------------
  // 2. SECTION-LEVEL SPECIFICATIONS (DSEC-*)
  // ------------------------------------------------------------------
  for (const dpg of pages) {
    const sectionTemplates = deriveSectionsForPage(dpg, requirements);
    sectionTemplates.forEach((tpl, idx) => {
      sections.push({
        id: `DSEC-${String(sections.length + 1).padStart(2, '0')}`,
        pageId: dpg.id,
        name: tpl.name,
        purpose: tpl.purpose,
        hierarchyOrder: idx + 1,
        contentItems: tpl.contentItems,
        layoutIntention: tpl.layoutIntention,
        relationships:
          idx === 0
            ? ['Top-level entry section; anchors primary page intent.']
            : [`Follows section ${idx} in vertical reading order on ${dpg.name}.`],
        parentRequirementIds: dpg.parentRequirementIds,
        priority: dpg.priority,
        origin: 'RECOMMENDATION',
        approvalStatus: dpg.approvalStatus === 'CONFIRMED' ? 'PROPOSED' : dpg.approvalStatus,
        dependencies: [dpg.id],
        acceptanceCriteria: [
          `Section '${tpl.name}' communicates its purpose cleanly within ${dpg.name} without placeholder claims.`,
        ],
      });
    });
  }

  if (sections.length === 0) {
    nonApplicableDimensions.push({
      level: 'sections',
      reason: 'No in-scope pages exist to decompose into page sections.',
    });
  }

  // ------------------------------------------------------------------
  // 3. COMPONENT REQUIREMENTS (DCMP-*) — reuse Phase 06 components first!
  // ------------------------------------------------------------------
  const componentMapByKey = new Map<string, DecomposedComponentSpec>();
  const priorityRank: Record<DecomposedComponentSpec['priority'], number> = {
    PROHIBITED: 0,
    OPTIONAL: 1,
    PREFERRED: 2,
    MANDATORY: 3,
  };
  const registerComponent = (spec: Omit<DecomposedComponentSpec, 'id'>): string => {
    const key = spec.name.toLowerCase();
    const existing = componentMapByKey.get(key);
    if (existing) {
      for (const sid of spec.sectionIds) {
        if (!existing.sectionIds.includes(sid)) existing.sectionIds.push(sid);
        if (!existing.dependencies.includes(sid)) existing.dependencies.push(sid);
      }
      for (const pid of spec.parentRequirementIds) {
        if (!existing.parentRequirementIds.includes(pid)) existing.parentRequirementIds.push(pid);
      }
      if (priorityRank[spec.priority] > priorityRank[existing.priority]) {
        existing.priority = spec.priority;
      }
      if (existing.approvalStatus === 'PROPOSED' && spec.approvalStatus === 'CONFIRMED') {
        existing.approvalStatus = 'CONFIRMED';
      }
      return existing.id;
    }

    // Strict Phase 06 component reuse matching (avoid false positives like 'App' matching 'AppHeader')
    const stripAppPrefix = (s: string): string => s.replace(/^app(?=[a-z])/, '');
    const matchedExisting = existingComponents.find((c) => {
      const cName = c.name.toLowerCase();
      if (cName === key) return true;
      const cStem = stripAppPrefix(cName);
      const kStem = stripAppPrefix(key);
      return cStem.length >= 5 && cStem === kStem;
    });

    const created: DecomposedComponentSpec = {
      id: `DCMP-${String(components.length + 1).padStart(2, '0')}`,
      ...spec,
      reuseStatus: matchedExisting ? 'REUSE_EXISTING' : spec.reuseStatus,
      existingComponentPath: matchedExisting?.filePath,
      dependencies: matchedExisting
        ? Array.from(
            new Set([...spec.dependencies, `existing-component:${matchedExisting.filePath}`]),
          )
        : spec.dependencies,
      acceptanceCriteria: matchedExisting
        ? [
            `Reuses existing component '${matchedExisting.name}' (${matchedExisting.filePath}) without duplicating logic.`,
            ...spec.acceptanceCriteria,
          ]
        : spec.acceptanceCriteria,
    };
    components.push(created);
    componentMapByKey.set(key, created);
    return created.id;
  };

  for (const sec of sections) {
    const compSpecs = deriveComponentsForSection(sec, requirements);
    for (const c of compSpecs) {
      registerComponent(c);
    }
  }

  for (const req of activeFunctionalReqs) {
    const linkedSections = sections.filter((s) =>
      matchesRequirementToSection(req.id, req.title, s.name),
    );
    const compName = deriveComponentNameForRequirement(req.id, req.title);
    registerComponent({
      name: compName,
      sectionIds: linkedSections.map((s) => s.id),
      responsibility: req.expectedBehavior,
      inputs: ['Confirmed requirement configuration', 'User interaction events'],
      outputs: ['Updated view state', 'Accessible status feedback'],
      variants: ['default', 'compact'],
      states: ['default', 'hover', 'focus-visible', 'loading', 'empty', 'error', 'success'],
      reuseStatus: 'NEW_PROPOSED',
      parentRequirementIds: [req.id],
      priority: req.priority,
      origin: req.origin,
      approvalStatus: req.approvalStatus,
      dependencies: linkedSections.map((s) => s.id),
      acceptanceCriteria: req.acceptanceCriteria,
    });
  }

  if (components.length === 0) {
    nonApplicableDimensions.push({
      level: 'components',
      reason: 'No pages or interactive requirements exist yet to derive component contracts.',
    });
  }

  // ------------------------------------------------------------------
  // 4. INTERACTION REQUIREMENTS (DINT-*)
  // ------------------------------------------------------------------
  for (const req of activeFunctionalReqs) {
    const linkedComponents = components
      .filter((c) => c.parentRequirementIds.includes(req.id))
      .map((c) => c.id);

    const cartPageRoute = pages.find((p) => /cart/i.test(p.name))?.route;
    interactions.push({
      id: `DINT-${String(interactions.length + 1).padStart(2, '0')}`,
      componentIds: linkedComponents,
      userAction: `User interacts with ${req.title.toLowerCase()}`,
      navigationTarget: req.id === 'REQ-CART' ? cartPageRoute : undefined,
      feedback: `Provides immediate, accessible visual and status confirmation for '${req.title}'.`,
      validationRules:
        req.id === 'REQ-FORMS' || req.id === 'REQ-AUTH' || req.id === 'REQ-SEARCH'
          ? ['Validate required/format constraints before submission with inline error messaging.']
          : ['Guard against duplicate rapid triggers and invalid input values.'],
      states: {
        loading: `Show non-shifting loading indicator while '${req.title}' operation is pending.`,
        empty: `Show clear empty state with actionable next step when '${req.title}' returns zero items.`,
        success: `Confirm completion clearly via inline feedback or aria-live polite status region.`,
        error: `Render human-readable error message with safe retry option; never fail silently.`,
      },
      parentRequirementIds: [req.id],
      priority: req.priority,
      origin: req.origin,
      approvalStatus: req.approvalStatus,
      dependencies: linkedComponents,
      acceptanceCriteria: req.acceptanceCriteria,
    });
  }

  // Navigation interaction when multiple pages exist
  if (pages.length >= 2) {
    const navCompIds = components.filter((c) => /nav|header/i.test(c.name)).map((c) => c.id);
    interactions.push({
      id: `DINT-${String(interactions.length + 1).padStart(2, '0')}`,
      componentIds: navCompIds,
      userAction: 'Navigate between in-scope pages via primary navigation links',
      navigationTarget: pages.map((p) => p.route).join(', '),
      feedback: 'Current route is visually highlighted and marked with aria-current="page".',
      validationRules: [
        'All links resolve to defined in-scope routes; no dead placeholder buttons.',
      ],
      states: {
        loading: 'Preserve shell layout during client-side route transitions.',
        empty: 'Fallback to clear not-found message for unknown routes.',
        success: 'Route updates cleanly and transfers focus to page heading or main landmark.',
        error: 'Display recoverable navigation error boundary if route loading fails.',
      },
      parentRequirementIds: pages.flatMap((p) => p.parentRequirementIds),
      priority: 'MANDATORY',
      origin: 'INFERRED_REQUIREMENT',
      approvalStatus: 'PROPOSED',
      dependencies: pages.map((p) => p.id),
      acceptanceCriteria: [
        'Every primary navigation link activates a valid route and sets aria-current="page" on active item.',
      ],
    });
  }

  if (interactions.length === 0) {
    nonApplicableDimensions.push({
      level: 'interactions',
      reason:
        'No explicit interactive workflows or multi-page navigation requirements are defined.',
    });
  }

  // ------------------------------------------------------------------
  // 5. DATA REQUIREMENTS (DDAT-*) — never invent backend APIs/databases!
  // ------------------------------------------------------------------
  const addDataIf = (condition: boolean, spec: Omit<DecomposedDataSpec, 'id'>): void => {
    if (condition) {
      dataRequirements.push({
        id: `DDAT-${String(dataRequirements.length + 1).padStart(2, '0')}`,
        ...spec,
      });
    }
  };

  const hasCatalog =
    requirements.productCategory.primary === 'ecommerce' ||
    pages.some((p) => /product|catalog|lookbook/i.test(p.name));
  const hasCart = requirements.functionalRequirements.some((r) => r.id === 'REQ-CART');
  const hasSearchOrFilter = requirements.functionalRequirements.some(
    (r) => r.id === 'REQ-SEARCH' || r.id === 'REQ-FILTER' || r.id === 'REQ-SORT',
  );
  const hasContactOrForm =
    activeFunctionalReqs.some((r) => r.id === 'REQ-FORMS') ||
    pages.some((p) => /contact/i.test(p.name));
  const hasAuth = activeFunctionalReqs.some((r) => r.id === 'REQ-AUTH');

  addDataIf(hasCatalog, {
    entity: 'CatalogItem',
    fields: [
      'id',
      'title',
      'category',
      'description',
      'mediaAssetRef',
      'price (optional if showcase)',
    ],
    dataSourceStatus: 'UNRESOLVED_INTEGRATION',
    validationRules: [
      'Media references must come from verified/provided assets or marked placeholders.',
    ],
    unresolvedIntegrationNote:
      'Product feed source (static JSON vs CMS vs backend API) is unspecified; do not invent endpoints.',
    parentRequirementIds:
      pages
        .filter((p) => /product|catalog|lookbook/i.test(p.name))
        .flatMap((p) => p.parentRequirementIds).length > 0
        ? pages
            .filter((p) => /product|catalog|lookbook/i.test(p.name))
            .flatMap((p) => p.parentRequirementIds)
        : ['productCategory'],
    priority: 'PREFERRED',
    origin: 'INFERRED_REQUIREMENT',
    approvalStatus: 'PENDING_CLARIFICATION',
    dependencies: [],
    acceptanceCriteria: ['Catalog data structure is explicitly typed with empty-catalog handling.'],
  });

  addDataIf(hasCart, {
    entity: 'CartLineItem',
    fields: ['itemId', 'quantity', 'unitPrice', 'variantSelection'],
    dataSourceStatus: 'UNRESOLVED_INTEGRATION',
    validationRules: [
      'quantity must be a positive integer; prices must be non-negative numeric values.',
    ],
    unresolvedIntegrationNote:
      'Persistence, tax/shipping calculation, and payment gateway integration are unresolved and require explicit approval.',
    parentRequirementIds: ['REQ-CART'],
    priority: 'MANDATORY',
    origin: 'EXPLICIT_USER_REQUIREMENT',
    approvalStatus: 'CONFIRMED',
    dependencies: ['REQ-CART'],
    acceptanceCriteria: [
      'Line-item quantities and totals validate non-negative numeric constraints.',
    ],
  });

  addDataIf(hasSearchOrFilter, {
    entity: 'QueryFilterState',
    fields: ['queryText', 'activeFilters', 'sortKey', 'sortDirection'],
    dataSourceStatus: 'CLIENT_ONLY_PROPOSED',
    validationRules: [
      'Trimmed query strings; safe serialization when reflected in URL parameters.',
    ],
    parentRequirementIds: requirements.functionalRequirements
      .filter((r) => ['REQ-SEARCH', 'REQ-FILTER', 'REQ-SORT'].includes(r.id))
      .map((r) => r.id),
    priority: 'PREFERRED',
    origin: 'INFERRED_REQUIREMENT',
    approvalStatus: 'PROPOSED',
    dependencies: [],
    acceptanceCriteria: [
      'Filter/sort state updates deterministically and resets cleanly to defaults.',
    ],
  });

  addDataIf(hasContactOrForm, {
    entity: 'InquirySubmission',
    fields: ['name', 'email', 'message'],
    dataSourceStatus: 'UNRESOLVED_INTEGRATION',
    validationRules: ['Validate required fields and email format; sanitize untrusted text.'],
    unresolvedIntegrationNote:
      'Submission destination (email relay, backend API, or external service) is not specified; do not invent backend endpoints.',
    parentRequirementIds: activeFunctionalReqs
      .filter((r) => r.id === 'REQ-FORMS')
      .map((r) => r.id)
      .concat(pages.filter((p) => /contact/i.test(p.name)).flatMap((p) => p.parentRequirementIds)),
    priority: 'PREFERRED',
    origin: 'INFERRED_REQUIREMENT',
    approvalStatus: 'PENDING_CLARIFICATION',
    dependencies: [],
    acceptanceCriteria: [
      'Form rejects invalid inputs with clear field-level messages without losing entered data.',
    ],
  });

  const hasPay = requirements.functionalRequirements.some((r) => r.id === 'REQ-PAY');
  const hasRbac = requirements.functionalRequirements.some((r) => r.id === 'REQ-RBAC');

  addDataIf(hasPay, {
    entity: 'PaymentIntent',
    fields: ['orderRef', 'amount', 'currency', 'status'],
    dataSourceStatus: 'UNRESOLVED_INTEGRATION',
    validationRules: ['Never handle or store raw card details in client state or browser storage.'],
    unresolvedIntegrationNote:
      'Payment provider, PCI scope, webhook verification, and refund rules require explicit confirmation (never assumed).',
    parentRequirementIds: ['REQ-PAY'],
    priority: 'MANDATORY',
    origin: 'EXPLICIT_USER_REQUIREMENT',
    approvalStatus: 'PENDING_CLARIFICATION',
    dependencies: ['REQ-PAY'],
    acceptanceCriteria: [
      'Payment submission delegates to an explicitly approved external payment processor.',
    ],
  });

  addDataIf(hasRbac, {
    entity: 'RolePermissionPolicy',
    fields: ['roleId', 'allowedActions[]', 'resourceScope'],
    dataSourceStatus: 'UNRESOLVED_INTEGRATION',
    validationRules: ['Default-deny access when role or permission claim is missing or unknown.'],
    unresolvedIntegrationNote:
      'Role matrix and server-side enforcement rules require explicit security confirmation (never assumed).',
    parentRequirementIds: ['REQ-RBAC'],
    priority: 'MANDATORY',
    origin: 'EXPLICIT_USER_REQUIREMENT',
    approvalStatus: 'PENDING_CLARIFICATION',
    dependencies: ['REQ-RBAC'],
    acceptanceCriteria: ['Restricted controls fail closed for unauthorized roles.'],
  });

  addDataIf(hasAuth, {
    entity: 'SessionContext',
    fields: ['userId', 'role', 'authStatus'],
    dataSourceStatus: 'UNRESOLVED_INTEGRATION',
    validationRules: ['Never store plaintext passwords or raw tokens in client logs or reports.'],
    unresolvedIntegrationNote:
      'Identity provider, session lifetime, and RBAC permission matrix require explicit security confirmation (never assumed).',
    parentRequirementIds: ['REQ-AUTH'],
    priority: 'MANDATORY',
    origin: 'EXPLICIT_USER_REQUIREMENT',
    approvalStatus: 'PENDING_CLARIFICATION',
    dependencies: ['REQ-AUTH'],
    acceptanceCriteria: [
      'Protected views block unauthorized states and handle expired sessions gracefully.',
    ],
  });

  if (dataRequirements.length === 0) {
    nonApplicableDimensions.push({
      level: 'data',
      reason:
        'No stateful entities, forms, catalogs, or backend data integrations were requested; UIForge will not invent APIs or databases.',
    });
  }

  // ------------------------------------------------------------------
  // 6. ACCESSIBILITY REQUIREMENTS (DA11Y-*) — Accurate WCAG 2.2 AA
  // ------------------------------------------------------------------
  if (pages.length > 0 || components.length > 0) {
    accessibility.push({
      id: 'DA11Y-01',
      targetIds: pages.map((p) => p.id),
      semanticStructure:
        'Use semantic landmarks (<header>, <nav>, <main>, <footer>) and single logical <h1> per page without skipping heading levels.',
      accessibleNames:
        'Every interactive control, icon button, image, and form field has a clear accessible name or meaningful alt text (alt="" only for decorative imagery).',
      keyboardBehavior:
        'All navigation, filters, dialogs, and actions are operable via Tab, Shift+Tab, Enter, Space, and Escape with zero keyboard traps.',
      focusManagement:
        'Maintain visible :focus-visible outline across light/dark surfaces; restore focus cleanly after closing modals/drawers.',
      contrastRequirement:
        'WCAG 2.2 AA contrast: >= 4.5:1 normal text, >= 3:1 large text (18pt+/24px+ or bold 14pt+/18.67px+), >= 3:1 non-text UI components & focus indicators. Interactive target size >= 24x24 CSS px per SC 2.5.8 (AA); 44x44 CSS px is AAA SC 2.5.5.',
      wcagCriteria: ['1.1.1', '1.3.1', '1.4.3', '1.4.11', '2.1.1', '2.4.7', '2.5.8', '4.1.2'],
      parentRequirementIds: pages.flatMap((p) => p.parentRequirementIds),
      priority: 'MANDATORY',
      origin: 'INFERRED_REQUIREMENT',
      approvalStatus: 'PROPOSED',
      dependencies: pages.map((p) => p.id),
      acceptanceCriteria: [
        'Automated axe-core audit reports zero serious or critical WCAG 2.2 AA violations on core pages.',
        'Manual keyboard pass confirms logical tab order and visible focus indicator on every interactive element.',
      ],
    });
  } else {
    nonApplicableDimensions.push({
      level: 'accessibility',
      reason: 'No pages or components defined yet to bind accessibility specifications.',
    });
  }

  // ------------------------------------------------------------------
  // 7. RESPONSIVE REQUIREMENTS (DRSP-*)
  // ------------------------------------------------------------------
  if (pages.length > 0 || components.length > 0) {
    responsive.push({
      id: 'DRSP-01',
      targetIds: pages.map((p) => p.id),
      mobileBehavior:
        'Single-column intrinsic stack (~320px–639px) prioritizing primary task CTA and core content above secondary chrome.',
      tabletBehavior:
        'Adaptive 2-column grid (~640px–1023px) preserving comfortable reading measure (45–75ch) and balanced whitespace.',
      desktopBehavior:
        'Constrained multi-column layout (>=1024px) preventing overly wide prose lines and excessive empty gutters.',
      layoutTransformations: [
        'Use intrinsic CSS Grid (auto-fit / minmax) and Flexbox wrapping rather than rigid fixed pixel widths.',
        'Stack split editorial or detail layouts vertically on mobile viewports.',
      ],
      contentPriorities: [
        'Primary heading and core action first',
        'Supporting content second',
        'Secondary/auxiliary navigation collapsed gracefully',
      ],
      navigationChanges:
        'Primary horizontal navigation collapses into an accessible mobile menu/drawer with explicit focus trap and Escape dismissal when links exceed available width.',
      overflowHandling:
        'Zero unintended horizontal document scrolling at 320px viewport width; wide tables scroll inside labeled overflow-x-auto containers.',
      parentRequirementIds: pages.flatMap((p) => p.parentRequirementIds),
      priority: 'MANDATORY',
      origin: 'INFERRED_REQUIREMENT',
      approvalStatus: 'PROPOSED',
      dependencies: pages.map((p) => p.id),
      acceptanceCriteria: [
        'No horizontal page overflow at 320px, 768px, or 1280px viewports.',
        'Primary actions remain reachable and legible without pinch-zooming.',
      ],
    });
  } else {
    nonApplicableDimensions.push({
      level: 'responsive',
      reason: 'No pages or components defined yet to bind responsive transformation rules.',
    });
  }

  // ------------------------------------------------------------------
  // 8. TESTING REQUIREMENTS (DTST-*)
  // ------------------------------------------------------------------
  for (const req of activeFunctionalReqs) {
    tests.push({
      id: `DTST-${String(tests.length + 1).padStart(2, '0')}`,
      targetIds: [
        req.id,
        ...components.filter((c) => c.parentRequirementIds.includes(req.id)).map((c) => c.id),
      ],
      category: req.id === 'REQ-AUTH' || req.id === 'REQ-RBAC' ? 'SECURITY' : 'FUNCTIONAL',
      criterion: req.acceptanceCriteria[0] ?? `Verify '${req.title}' matches specified behavior.`,
      verificationMethod: 'E2E_BROWSER',
      parentRequirementIds: [req.id],
      priority: req.priority,
      origin: req.origin,
      approvalStatus: req.approvalStatus,
      dependencies: components
        .filter((c) => c.parentRequirementIds.includes(req.id))
        .map((c) => c.id),
      acceptanceCriteria: req.acceptanceCriteria,
    });
  }

  if (interactions.length > 0) {
    tests.push({
      id: `DTST-${String(tests.length + 1).padStart(2, '0')}`,
      targetIds: interactions.map((i) => i.id),
      category: 'FAILURE_STATE',
      criterion:
        'Verify loading, empty, and recoverable error states render cleanly without unhandled runtime exceptions.',
      verificationMethod: 'INTEGRATION',
      failureStateCovered: 'Empty data, validation error, and failed async request',
      parentRequirementIds: Array.from(
        new Set(interactions.flatMap((i) => i.parentRequirementIds)),
      ),
      priority: 'MANDATORY',
      origin: 'INFERRED_REQUIREMENT',
      approvalStatus: 'PROPOSED',
      dependencies: interactions.map((i) => i.id),
      acceptanceCriteria: [
        'Empty/error states display clear user guidance and retry/reset controls.',
      ],
    });
  }

  if (accessibility.length > 0) {
    tests.push({
      id: `DTST-${String(tests.length + 1).padStart(2, '0')}`,
      targetIds: accessibility.map((a) => a.id),
      category: 'ACCESSIBILITY',
      criterion:
        'Verify WCAG 2.2 AA compliance (contrast 4.5:1/3:1, SC 2.5.8 target size >= 24x24px, keyboard navigation, accessible names).',
      verificationMethod: 'AXE_A11Y',
      parentRequirementIds: accessibility.flatMap((a) => a.parentRequirementIds),
      priority: 'MANDATORY',
      origin: 'INFERRED_REQUIREMENT',
      approvalStatus: 'PROPOSED',
      dependencies: accessibility.map((a) => a.id),
      acceptanceCriteria: [
        'Zero critical/serious axe-core violations and verified keyboard tab flow.',
      ],
    });
  }

  if (responsive.length > 0) {
    tests.push({
      id: `DTST-${String(tests.length + 1).padStart(2, '0')}`,
      targetIds: responsive.map((r) => r.id),
      category: 'RESPONSIVE',
      criterion:
        'Verify layout integrity, zero document horizontal overflow, and mobile navigation at 320px, 768px, and 1280px.',
      verificationMethod: 'E2E_BROWSER',
      parentRequirementIds: responsive.flatMap((r) => r.parentRequirementIds),
      priority: 'MANDATORY',
      origin: 'INFERRED_REQUIREMENT',
      approvalStatus: 'PROPOSED',
      dependencies: responsive.map((r) => r.id),
      acceptanceCriteria: [
        'Zero horizontal overflow across tested breakpoints and intact primary CTA visibility.',
      ],
    });
  }

  if (brownfield) {
    tests.push({
      id: `DTST-${String(tests.length + 1).padStart(2, '0')}`,
      targetIds: pages.filter((p) => p.existingRouteMatch).map((p) => p.id),
      category: 'BROWNFIELD_REGRESSION',
      criterion: `Verify existing ${brownfield.projectIdentity.framework.name} routes (${brownfield.architecture.routes.length}) and unrelated components remain unbroken.`,
      verificationMethod: 'INTEGRATION',
      parentRequirementIds: ['existingConstraints'],
      priority: 'MANDATORY',
      origin: 'EXISTING_PROJECT_FACT',
      approvalStatus: 'CONFIRMED',
      dependencies: [],
      acceptanceCriteria: [
        'Existing test suite, build, and unaffected routes continue passing without regression.',
      ],
    });
  }

  if (tests.length === 0) {
    nonApplicableDimensions.push({
      level: 'testing',
      reason: 'No functional pages, interactions, or constraints exist yet to bind test criteria.',
    });
  }

  // ------------------------------------------------------------------
  // COMPLETE TRACEABILITY CHAINS (Requirement -> Decision -> Page -> Section -> Component -> Behavior -> Test)
  // ------------------------------------------------------------------
  const rootReqIds = Array.from(
    new Set([...activeFunctionalReqs.map((r) => r.id), ...inScopePages.map((p) => p.id)]),
  );

  for (const reqId of rootReqIds) {
    const isPageReq = reqId.startsWith('PAGE-');
    const isFuncReq = reqId.startsWith('REQ-');
    const matchedDecisions = activeDecisions
      .filter((d) => {
        if (d.affectedRequirementIds.includes(reqId)) return true;
        if (
          isPageReq &&
          (d.affectedRequirementIds.includes('pages') ||
            d.affectedRequirementIds.includes('productCategory'))
        ) {
          return true;
        }
        if (
          isFuncReq &&
          (d.affectedRequirementIds.includes('functionalRequirements') ||
            ((reqId === 'REQ-CART' || reqId === 'REQ-PAY') &&
              d.affectedRequirementIds.includes('productCategory')))
        ) {
          return true;
        }
        return false;
      })
      .map((d) => d.id);
    const matchedPages = pages
      .filter((p) => p.parentRequirementIds.includes(reqId))
      .map((p) => p.id);
    const matchedSections = sections
      .filter((s) => matchedPages.includes(s.pageId) || s.parentRequirementIds.includes(reqId))
      .map((s) => s.id);
    const matchedComponents = components
      .filter(
        (c) =>
          c.parentRequirementIds.includes(reqId) ||
          c.sectionIds.some((sid) => matchedSections.includes(sid)),
      )
      .map((c) => c.id);
    const matchedInteractions = interactions
      .filter(
        (i) =>
          i.parentRequirementIds.includes(reqId) ||
          i.componentIds.some((cid) => matchedComponents.includes(cid)),
      )
      .map((i) => i.id);
    const matchedTests = tests
      .filter(
        (t) =>
          t.parentRequirementIds.includes(reqId) ||
          t.targetIds.some(
            (tid) =>
              tid === reqId ||
              matchedComponents.includes(tid) ||
              matchedInteractions.includes(tid) ||
              matchedPages.includes(tid),
          ),
      )
      .map((t) => t.id);

    traceabilityChains.push({
      chainId: `TRC-${String(traceabilityChains.length + 1).padStart(2, '0')}`,
      userRequirementId: reqId,
      clarifiedDecisionIds: matchedDecisions,
      pageIds: matchedPages,
      sectionIds: matchedSections,
      componentIds: matchedComponents,
      interactionIds: matchedInteractions,
      testIds: matchedTests,
    });
  }

  return {
    status,
    statusReason,
    pages,
    sections,
    components,
    interactions,
    dataRequirements,
    accessibility,
    responsive,
    tests,
    nonApplicableDimensions,
    traceabilityChains,
    limitations: [
      'Decomposition specifies frontend architecture contracts only — no application source code is generated in Phase 07.3.',
      'Data integration specs mark external APIs/databases as UNRESOLVED_INTEGRATION rather than inventing backend endpoints.',
      'Phase 06 component reuse matching compares static component names; semantic prop compatibility must be verified before implementation.',
    ],
  };
}

function derivePageActions(pageName: string, r: RequirementIntelligenceContent): string[] {
  const lower = pageName.toLowerCase();
  if (lower.includes('home') || lower.includes('landing')) {
    return r.productCategory.primary === 'ecommerce'
      ? ['Browse featured collection', 'Navigate to catalog']
      : ['Understand primary value proposition', 'Follow primary CTA'];
  }
  if (lower.includes('catalog') || lower.includes('products') || lower.includes('lookbook')) {
    return ['Inspect product items', 'Filter or navigate to item detail'];
  }
  if (lower.includes('detail'))
    return ['Review item details', 'Trigger primary inquiry or cart action'];
  if (lower.includes('cart'))
    return ['Adjust item quantity', 'Remove item', 'Proceed to checkout confirmation'];
  if (lower.includes('contact')) return ['Review contact options', 'Submit inquiry'];
  if (lower.includes('pricing')) return ['Compare plans', 'Select plan or contact'];
  return [`Review ${pageName} content`, 'Navigate to related workflow'];
}

function derivePageContent(pageName: string, r: RequirementIntelligenceContent): string[] {
  const lower = pageName.toLowerCase();
  if (lower.includes('home') || lower.includes('landing')) {
    return ['Primary headline & value proposition', 'Primary navigation', 'Core workflow preview'];
  }
  if (lower.includes('catalog') || lower.includes('products')) {
    return ['Item collection list/grid', 'Category or filter controls (only if requested)'];
  }
  if (lower.includes('contact'))
    return ['Contact details or inquiry form', 'Policy links when supplied'];
  if (r.contentRequirements.items.length > 0 && lower.includes('detail')) {
    return r.contentRequirements.items.slice(0, 3).map((c) => `${c.type} (${c.classification})`);
  }
  return [`Core ${pageName} content blocks`];
}

function deriveSectionsForPage(
  page: DecomposedPageSpec,
  r: RequirementIntelligenceContent,
): Array<{ name: string; purpose: string; contentItems: string[]; layoutIntention: string }> {
  const patterns = r.productCategory.phase05Patterns.join(', ');
  const patternHint = patterns ? ` Informed by Phase 05 pattern(s): ${patterns}.` : '';
  const lower = page.name.toLowerCase();

  if (lower.includes('home') || lower.includes('landing')) {
    return [
      {
        name: 'Primary Header & Navigation',
        purpose: 'Provide persistent orientation and clear route navigation.',
        contentItems: ['Brand identifier', 'Primary route links'],
        layoutIntention: 'Balanced horizontal bar collapsing cleanly on mobile viewports.',
      },
      {
        name: 'Hero / Introduction',
        purpose: 'Establish product identity and primary user task immediately.',
        contentItems: ['Headline', 'Concise supporting summary', 'Primary CTA'],
        layoutIntention: `Clear visual hierarchy with disciplined measure and whitespace.${patternHint}`,
      },
      {
        name: 'Core Offering Overview',
        purpose: 'Direct users into primary approved workflows without filler sections.',
        contentItems: page.contentSummary,
        layoutIntention:
          'Intrinsic responsive grid adapting to item count (avoid identical filler card walls).',
      },
    ];
  }

  return [
    {
      name: 'Primary Header & Navigation',
      purpose: 'Consistent page orientation and return navigation.',
      contentItems: ['Brand identifier', 'Active route indicator'],
      layoutIntention: 'Shared navigation landmark across pages.',
    },
    {
      name: `${page.name} Main Content`,
      purpose: page.purpose,
      contentItems: page.contentSummary,
      layoutIntention: `Task-appropriate content hierarchy preserving readable measure.${patternHint}`,
    },
  ];
}

function deriveComponentsForSection(
  sec: DecomposedSectionSpec,
  r: RequirementIntelligenceContent,
): Array<Omit<DecomposedComponentSpec, 'id'>> {
  const baseMeta = {
    sectionIds: [sec.id],
    parentRequirementIds: sec.parentRequirementIds,
    priority: sec.priority,
    origin: 'RECOMMENDATION' as const,
    approvalStatus: sec.approvalStatus,
    dependencies: [sec.id],
  };

  if (/header|navigation/i.test(sec.name)) {
    return [
      {
        name: 'AppHeader',
        responsibility:
          'Renders brand link, primary navigation routes, and responsive mobile drawer toggle.',
        inputs: ['routes[]', 'activeRoute', 'brandName'],
        outputs: ['onNavigate(route)'],
        variants: ['default', 'compact'],
        states: ['default', 'mobile-menu-open', 'focus-visible'],
        reuseStatus: 'NEW_PROPOSED',
        acceptanceCriteria: [
          'Marks active route with aria-current="page" and collapses cleanly on narrow viewports.',
        ],
        ...baseMeta,
      },
    ];
  }

  if (/hero/i.test(sec.name)) {
    return [
      {
        name: 'HeroSection',
        responsibility:
          'Communicates product value proposition and primary CTA with clear hierarchy.',
        inputs: ['heading', 'summary', 'primaryCta'],
        outputs: ['onPrimaryAction()'],
        variants: r.productCategory.primary === 'editorial' ? ['editorial'] : ['split', 'stacked'],
        states: ['default', 'focus-visible'],
        reuseStatus: 'NEW_PROPOSED',
        acceptanceCriteria: [
          'Contains single <h1> and meets WCAG 2.2 AA contrast on all text overlays.',
        ],
        ...baseMeta,
      },
    ];
  }

  return [
    {
      name: 'ContentSection',
      responsibility: `Presents structured content for '${sec.name}' with consistent spacing tokens.`,
      inputs: ['title', 'items[]'],
      outputs: ['onItemSelect(id)'],
      variants: ['list', 'grid'],
      states: ['default', 'loading', 'empty', 'error'],
      reuseStatus: 'NEW_PROPOSED',
      acceptanceCriteria: ['Handles empty and loading states explicitly without shifting layout.'],
      ...baseMeta,
    },
  ];
}

function deriveComponentNameForRequirement(reqId: string, title: string): string {
  if (reqId === 'REQ-SEARCH') return 'SearchBar';
  if (reqId === 'REQ-FILTER') return 'FilterControls';
  if (reqId === 'REQ-SORT') return 'SortControl';
  if (reqId === 'REQ-CART') return 'CartDrawer';
  if (reqId === 'REQ-FORMS') return 'ValidatedForm';
  if (reqId === 'REQ-AUTH') return 'AuthGate';
  if (reqId === 'REQ-RBAC') return 'PermissionGuard';
  const cleaned = title
    .replace(/[^a-zA-Z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .slice(0, 2);
  return cleaned.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join('') || 'FeatureWidget';
}

function matchesRequirementToSection(reqId: string, title: string, sectionName: string): boolean {
  const s = sectionName.toLowerCase();
  if (reqId === 'REQ-SEARCH' || reqId === 'REQ-FILTER' || reqId === 'REQ-SORT') {
    return /catalog|content|main|overview/.test(s);
  }
  if (title.toLowerCase().includes('contact')) return /contact|main/.test(s);
  return /main|overview/.test(s);
}
