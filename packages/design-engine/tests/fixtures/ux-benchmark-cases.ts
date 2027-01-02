import {
  ProductSpecificationSchema,
  type ProductCategoryEnum,
  type ProductSpecification,
  type WebsiteTypeEnum,
} from '@uiforge/contracts';
import type { UxArchitectureInput, UxPosture } from '../../src/index.js';

function mapCategory(raw: string): ProductCategoryEnum {
  const s = raw.toLowerCase();
  if (s.includes('fintech')) return 'fintech';
  if (s.includes('health')) return 'healthcare';
  if (s.includes('media') || s.includes('editorial')) return 'editorial';
  if (s.includes('dev')) return 'developer-tools';
  if (s.includes('enterprise') || s.includes('analytics')) return 'enterprise-saas';
  if (s.includes('ecom') || s.includes('luxury')) return 'ecommerce';
  if (s.includes('edu')) return 'education';
  if (s.includes('consumer')) return 'consumer-applications';
  if (s.includes('admin')) return 'administration';
  return 'other';
}

function mapWebsiteType(raw: string): WebsiteTypeEnum {
  const s = raw.toLowerCase();
  if (s.includes('marketing')) return 'marketing-website';
  if (s.includes('landing')) return 'landing-page';
  if (s.includes('doc')) return 'documentation-website';
  if (s.includes('admin')) return 'admin-panel';
  if (s.includes('dashboard') || s.includes('console')) return 'dashboard';
  if (s.includes('ecom') || s.includes('catalog') || s.includes('store') || s.includes('shop')) {
    return 'ecommerce-store';
  }
  if (s.includes('editorial') || s.includes('publication') || s.includes('blog')) return 'blog';
  return 'web-application';
}

export function makeSpec(args: {
  name: string;
  category: string;
  websiteType: string;
  summary: string;
  intent?: string;
  mode?: 'GREENFIELD' | 'BROWNFIELD';
  revision?: number;
  goals?: string[];
  exclusions?: string[];
  pages?: Array<{ id?: string; name: string; route: string; purpose: string }>;
  journeys?: Array<{ id?: string; name: string; actor?: string; steps: string[]; outcome: string }>;
  functionalReqs?: string[];
  nfrs?: string[];
  conflicts?: Array<{ id: string; description: string }>;
  questions?: Array<{ id: string; question: string }>;
}): ProductSpecification {
  const pages = (args.pages ?? [{ name: 'Home', route: '/', purpose: 'Primary page' }]).map(
    (p, i) => ({
      id: p.id ?? `PG-${String(i + 1).padStart(2, '0')}`,
      name: p.name,
      route: p.route,
      purpose: p.purpose,
      classification: 'REQUIRED' as const,
      origin: 'EXPLICIT_USER_REQUIREMENT' as const,
      confidence: 'HIGH' as const,
      approvalStatus: 'CONFIRMED' as const,
      provenanceTag: 'CONFIRMED' as const,
      dependencies: [],
      sourceEvidence: 'fixture-spec',
    }),
  );
  const outOfScope = (args.exclusions ?? []).map((ex, i) => ({
    id: `PG-OUT-${i + 1}`,
    name: ex,
    route: `/excluded-${i + 1}`,
    purpose: `Excluded by explicit user constraint: ${ex}`,
    classification: 'OUT_OF_SCOPE' as const,
    origin: 'EXPLICIT_USER_REQUIREMENT' as const,
    confidence: 'HIGH' as const,
    approvalStatus: 'CONFIRMED' as const,
    provenanceTag: 'CONFIRMED' as const,
    dependencies: [],
    sourceEvidence: 'fixture-exclusion',
  }));
  const journeys = (args.journeys ?? []).map((j, i) => ({
    id: j.id ?? `JRN-${String(i + 1).padStart(2, '0')}`,
    title: j.name,
    actor: j.actor ?? 'Primary user',
    goal: j.outcome,
    entryPageId: pages[0]?.id ?? 'PG-01',
    steps: j.steps.map((action, sIdx) => ({
      order: sIdx + 1,
      action,
      expectedFeedback: 'Clear state update shown.',
    })),
    successOutcome: j.outcome,
    failureStates: ['Recoverable error with preserved input'],
    origin: 'EXPLICIT_USER_REQUIREMENT' as const,
    approvalStatus: 'CONFIRMED' as const,
    provenanceTag: 'CONFIRMED' as const,
  }));
  const frs = (args.functionalReqs ?? []).map((s, i) => ({
    id: `REQ-UX-${String(i + 1).padStart(2, '0')}`,
    title: s.slice(0, 60),
    description: s,
    actor: 'Primary user',
    expectedBehavior: s,
    category: 'core',
    priority: 'MANDATORY' as const,
    dependencies: [],
    constraints: [],
    acceptanceCriteria: ['Behavior verified'],
    origin: 'EXPLICIT_USER_REQUIREMENT' as const,
    confidence: 'HIGH' as const,
    approvalStatus: 'CONFIRMED' as const,
    provenanceTag: 'CONFIRMED' as const,
    sourceEvidence: 'fixture-spec',
    decomposedComponentIds: [],
    decomposedInteractionIds: [],
    testIds: [],
  }));
  const nfrs = (args.nfrs ?? []).map((s, i) => ({
    id: `NFR-${String(i + 1).padStart(2, '0')}`,
    category: 'accessibility' as const,
    statement: s,
    priority: 'MANDATORY' as const,
    origin: 'EXPLICIT_USER_REQUIREMENT' as const,
    confidence: 'HIGH' as const,
    approvalStatus: 'CONFIRMED' as const,
    provenanceTag: 'CONFIRMED' as const,
    sourceEvidence: 'fixture-spec',
  }));
  const visualItems = (args.exclusions ?? []).map((ex, i) => ({
    id: `VIS-EX-${i + 1}`,
    dimension: 'style' as const,
    statement: ex,
    bindingLevel: 'MANDATORY' as const,
    origin: 'EXPLICIT_USER_REQUIREMENT' as const,
    confidence: 'HIGH' as const,
    sourceEvidence: 'fixture-exclusion',
  }));
  const conflicts = (args.conflicts ?? []).map((c, i) => ({
    id: /^CNF-[0-9]+$/.test(c.id) ? c.id : `CNF-${String(i + 1).padStart(2, '0')}`,
    summary: c.description,
    leftRequirement: 'User requested feature',
    rightRequirement: 'User excluded feature',
    impact: 'CRITICAL' as const,
    category: 'SCOPE' as const,
    resolutionGuidance: 'Clarify requirement before build.',
  }));
  const questions = (args.questions ?? []).map((q, i) => ({
    id: /^CLR-[0-9]+$/.test(q.id) ? q.id : `CLR-${String(i + 1).padStart(2, '0')}`,
    question: q.question,
    reason: 'Resolve ambiguity before final build.',
    affectedRequirements: ['REQ-UX-01'],
    suggestedOptions: ['Option A', 'Option B'],
    blocking: true,
    severity: 'BLOCKING' as const,
    status: 'OPEN' as const,
  }));

  return ProductSpecificationSchema.parse({
    specificationVersion: '1.0.0',
    revision: args.revision ?? 1,
    productContext: {
      name: args.name,
      summary: `${args.summary} (${args.websiteType})`,
      originalUserIntent: args.intent ?? `${args.websiteType}: ${args.summary}`,
      mode: args.mode ?? 'GREENFIELD',
      engagementMode: args.mode === 'BROWNFIELD' ? 'EXISTING_IMPROVEMENT' : 'NEW_PROJECT',
      inputFormat: 'DETAILED_TEXT',
      primaryCategory: mapCategory(args.category),
      secondaryCategories: [],
      websiteType: mapWebsiteType(args.websiteType),
      phase05Patterns: [],
      origin: 'EXPLICIT_USER_REQUIREMENT',
      confidence: 'HIGH',
      provenanceTag: 'CONFIRMED',
    },
    targetAudience: {
      status: 'STATED',
      segmentType: 'B2B_AND_B2C',
      technicalFamiliarity: 'MIXED',
      primaryUsers: [],
      secondaryUsers: [],
      accessibilityNeeds: [],
      deviceContext: [],
      geographicOrLanguage: [],
      provenanceTag: 'CONFIRMED',
    },
    userPersonas: {
      status: 'UNRESOLVED',
      items: [],
      fabricationGuard: 'No fabricated personas created.',
    },
    businessGoals: {
      status: 'STATED',
      goals: (args.goals ?? ['Support user goal reliably']).map((v, i) => ({
        id: `BG-${i + 1}`,
        value: v,
        origin: 'EXPLICIT_USER_REQUIREMENT' as const,
        priority: 'MANDATORY' as const,
        confidence: 'HIGH' as const,
        approvalStatus: 'CONFIRMED' as const,
        sourceEvidence: 'fixture-spec',
        goalType: 'usability',
        measurable: false,
        provenanceTag: 'CONFIRMED' as const,
      })),
      proposedMetrics: [],
    },
    requiredPages: {
      status: 'STATED',
      confirmed: pages,
      proposed: [],
      outOfScope,
      unresolved: [],
    },
    userJourneys: {
      status: journeys.length > 0 ? 'DERIVED' : 'UNRESOLVED',
      items: journeys,
    },
    functionalRequirements: {
      status: frs.length > 0 ? 'STATED' : 'UNRESOLVED',
      items: frs,
    },
    nonFunctionalRequirements: { items: nfrs },
    visualConstraints: {
      status: 'STATED',
      themeMode: 'LIGHT',
      preserveExistingIdentity: args.mode === 'BROWNFIELD',
      brandPersonality: [],
      items: visualItems,
      contentAssets: [],
      provenanceTag: 'CONFIRMED',
    },
    technicalConstraints: {
      status: 'UNKNOWN',
      technologies: [],
      constraints: [],
      dataIntegrations: [],
      provenanceTag: 'CONFIRMED',
    },
    acceptanceCriteria: { items: [] },
    openQuestions: {
      questions,
      missingDetails: [],
      conflicts,
      assumptions: [],
      deferredDecisions: [],
      rejectedDecisions: [],
    },
    readiness: {
      status: conflicts.length > 0 ? 'CLARIFICATION_REQUIRED' : 'READY',
      reasons: [],
      blockingCount: conflicts.length,
      openQuestionsCount: questions.length,
      conflictCount: conflicts.length,
    },
    provenanceSummary: {
      confirmedCount: pages.length + journeys.length + frs.length,
      inferredCount: 0,
      proposedCount: 0,
      unresolvedCount: conflicts.length + questions.length,
      confirmedDecisions: [],
      supersededDecisions: [],
      traceabilityChains: [],
      securityFlags: [],
      limitations: [],
    },
  });
}

export interface RealWorldScenarioDef {
  id: string;
  label: string;
  input: UxArchitectureInput;
  expectedPosture: UxPosture;
  expectedIaModel?: string;
}

export const TWENTY_FOUR_SCENARIOS: ReadonlyArray<RealWorldScenarioDef> = [
  {
    id: 'S01',
    label: 'Fintech treasury dashboard',
    expectedPosture: 'OPERATIONAL_CONSOLE',
    expectedIaModel: 'TASK_ORIENTED',
    input: {
      specification: makeSpec({
        name: 'TreasuryOps',
        category: 'fintech',
        websiteType: 'treasury dashboard',
        summary:
          'Real-time treasury cash position monitoring, settlement approvals, and exception alerts.',
        pages: [
          { name: 'Cash Overview', route: '/', purpose: 'Balances and critical settlement alerts' },
          { name: 'Payments Queue', route: '/payments', purpose: 'Approve pending wire transfers' },
          { name: 'Audit Log', route: '/audit', purpose: 'Review immutable transaction history' },
          { name: 'Policies', route: '/settings/policies', purpose: 'Manage dual-approval rules' },
        ],
        journeys: [
          {
            name: 'Approve Wire Transfer',
            steps: ['Open queue', 'Inspect wire details', 'Verify limits'],
            outcome: 'Wire transfer queued for settlement',
          },
        ],
        functionalReqs: [
          'Filter pending wire transfers by status and date',
          'Sort transactions numerically by amount',
        ],
      }),
      backendCapabilities: {
        search: { supported: true, scopes: ['ENTITY'], exactMatch: true },
        filtering: {
          supported: true,
          serverSide: true,
          expensiveQuery: true,
          preciseCountsAvailable: true,
        },
        sorting: { supported: true, scope: 'GLOBAL_SERVER' },
        pagination: { supported: true, totalCountKnown: true, supportsDirectPageJump: true },
        isIdempotentSubmit: false,
      },
      explicitFlags: {
        expertiseLevel: 'EXPERT',
        taskFrequency: 'CONTINUOUS',
        requiresDestructiveActions: true,
        dataCollectionRisk: 'CRITICAL',
      },
    },
  },
  {
    id: 'S02',
    label: 'Fintech marketing website',
    expectedPosture: 'MARKETING_CONVERSION',
    expectedIaModel: 'AUDIENCE_ORIENTED',
    input: {
      specification: makeSpec({
        name: 'TreasuryFlow Marketing',
        category: 'fintech',
        websiteType: 'marketing website',
        summary:
          'Public product showcase explaining features, security overview, pricing, and demo requests.',
        pages: [
          { name: 'Home', route: '/', purpose: 'Value proposition and product overview' },
          { name: 'Pricing', route: '/pricing', purpose: 'Transparent tier comparison' },
          { name: 'Security', route: '/security', purpose: 'Compliance and encryption facts' },
        ],
        journeys: [
          {
            name: 'Request Demo',
            steps: ['Review product', 'Submit demo inquiry'],
            outcome: 'Inquiry received',
          },
        ],
      }),
    },
  },
  {
    id: 'S03',
    label: 'Healthcare patient portal',
    expectedPosture: 'OPERATIONAL_CONSOLE',
    input: {
      specification: makeSpec({
        name: 'CareConnect Portal',
        category: 'healthcare',
        websiteType: 'patient portal dashboard',
        summary:
          'Patients review lab results, medications, messages, and upcoming care visits safely.',
        pages: [
          {
            name: 'Health Summary',
            route: '/',
            purpose: 'Urgent care notices and upcoming visits',
          },
          { name: 'Lab Results', route: '/labs', purpose: 'View diagnostic reports' },
          { name: 'Messages', route: '/messages', purpose: 'Message care team' },
        ],
        functionalReqs: [
          'Show lab results clearly with accessible status labels',
          'Filter results by date',
        ],
      }),
      operatingHints: { deviceProfile: 'RESPONSIVE_BALANCED' },
      explicitFlags: {
        hasAccountSystem: true,
        dataCollectionRisk: 'HIGH',
        expertiseLevel: 'NOVICE',
      },
    },
  },
  {
    id: 'S04',
    label: 'Healthcare appointment scheduling',
    expectedPosture: 'TRANSACTIONAL_WORKFLOW',
    expectedIaModel: 'SEQUENTIAL',
    input: {
      specification: makeSpec({
        name: 'BookCare Scheduler',
        category: 'healthcare',
        websiteType: 'appointment scheduling',
        summary:
          'Multi-step patient intake and appointment booking workflow with clear visit reason.',
        pages: [
          { name: 'Select Visit Type', route: '/', purpose: 'Choose appointment reason' },
          { name: 'Pick Slot', route: '/slots', purpose: 'Select clinician and time' },
          { name: 'Patient Intake', route: '/intake', purpose: 'Enter contact and visit info' },
          { name: 'Confirm', route: '/confirm', purpose: 'Review and confirm booking' },
        ],
        journeys: [
          {
            name: 'Schedule Appointment',
            steps: ['Select visit', 'Pick slot', 'Complete intake'],
            outcome: 'Appointment confirmed',
          },
        ],
      }),
      explicitFlags: { requiresMultiStepApplication: true, dataCollectionRisk: 'HIGH' },
    },
  },
  {
    id: 'S05',
    label: 'Editorial publication',
    expectedPosture: 'EDITORIAL_READING',
    expectedIaModel: 'TOPIC_ORIENTED',
    input: {
      specification: makeSpec({
        name: 'Meridian Review',
        category: 'media',
        websiteType: 'editorial publication',
        summary:
          'Long-form essays, investigative reports, topic archives, and calm reading experience.',
        pages: [
          { name: 'Front Page', route: '/', purpose: 'Curated editorial stories' },
          { name: 'Topics', route: '/topics', purpose: 'Browse essays by topic' },
          { name: 'Article', route: '/articles/sample', purpose: 'Focused long-form reading' },
        ],
        functionalReqs: ['Provide readable article typography and topic archive search'],
      }),
    },
  },
  {
    id: 'S06',
    label: 'Technical documentation website',
    expectedPosture: 'DOCUMENTATION_REFERENCE',
    expectedIaModel: 'HIERARCHICAL',
    input: {
      specification: makeSpec({
        name: 'KitDocs',
        category: 'developer-tools',
        websiteType: 'technical documentation',
        summary:
          'Quick starts, guides, and API reference for an SDK with fast documentation search.',
        pages: [
          { name: 'Overview', route: '/', purpose: 'Quick start entry' },
          { name: 'Guides', route: '/guides', purpose: 'Task tutorials' },
          { name: 'API Reference', route: '/reference/api', purpose: 'Symbol reference' },
        ],
        functionalReqs: ['Search guides and API reference accurately'],
      }),
      backendCapabilities: {
        search: {
          supported: true,
          scopes: ['GLOBAL', 'CONTENT'],
          exactMatch: true,
          suggestions: true,
        },
      },
    },
  },
  {
    id: 'S07',
    label: 'Developer tools SaaS',
    expectedPosture: 'OPERATIONAL_CONSOLE',
    input: {
      specification: makeSpec({
        name: 'TracePulse',
        category: 'developer-tools',
        websiteType: 'observability console',
        summary:
          'Log queries, error traces, service health dashboard, and alert rules for engineers.',
        pages: [
          { name: 'Services', route: '/', purpose: 'Health and error rates' },
          { name: 'Traces', route: '/traces', purpose: 'Inspect distributed traces' },
          { name: 'Alerts', route: '/alerts', purpose: 'Manage escalation rules' },
        ],
      }),
      explicitFlags: { expertiseLevel: 'EXPERT', taskFrequency: 'CONTINUOUS' },
    },
  },
  {
    id: 'S08',
    label: 'Enterprise administrative console',
    expectedPosture: 'ADMIN_GOVERNANCE',
    expectedIaModel: 'OBJECT_ORIENTED',
    input: {
      specification: makeSpec({
        name: 'TenantAdmin',
        category: 'enterprise',
        websiteType: 'administrative console',
        summary: 'Manage organization users, RBAC roles, SSO settings, and audit exports.',
        pages: [
          { name: 'Users', route: '/users', purpose: 'Directory and status' },
          { name: 'Roles', route: '/roles', purpose: 'Permission policies' },
          { name: 'Audit Logs', route: '/audit', purpose: 'Immutable admin log' },
          { name: 'Settings', route: '/settings', purpose: 'Tenant configuration' },
        ],
      }),
      backendCapabilities: {
        supportsAuthAndPermissions: true,
        pagination: { supported: true, totalCountKnown: true, supportsDirectPageJump: true },
      },
    },
  },
  {
    id: 'S09',
    label: 'Industrial warehouse operations',
    expectedPosture: 'OPERATIONAL_CONSOLE',
    input: {
      specification: makeSpec({
        name: 'YardOps Handheld',
        category: 'industrial',
        websiteType: 'warehouse operations console',
        summary:
          'Barcode picking, dock status, and intermittent-network inventory adjustments for gloved operators.',
        pages: [
          { name: 'Pick Queue', route: '/', purpose: 'Active pallet tasks' },
          { name: 'Dock Status', route: '/docks', purpose: 'Inbound/outbound bays' },
        ],
      }),
      operatingHints: {
        deviceProfile: 'MOBILE_FIRST',
        pointerType: 'COARSE_TOUCH',
        glovedOperator: true,
        connectivityProfile: 'INTERMITTENT',
      },
      explicitFlags: { expertiseLevel: 'EXPERT', taskFrequency: 'CONTINUOUS' },
    },
  },
  {
    id: 'S10',
    label: 'Consumer ecommerce catalogue',
    expectedPosture: 'CONSUMER_EXPLORATION',
    expectedIaModel: 'HYBRID',
    input: {
      specification: makeSpec({
        name: 'NorthStar Goods',
        category: 'ecommerce',
        websiteType: 'ecommerce catalogue',
        summary:
          'Browse apparel categories, filter by size and price, sort items, and view product details.',
        pages: [
          { name: 'Catalogue', route: '/', purpose: 'Category browsing and search' },
          { name: 'Product Detail', route: '/products/coat', purpose: 'Item specs and sizing' },
        ],
      }),
      backendCapabilities: {
        search: {
          supported: true,
          scopes: ['CATALOGUE'],
          exactMatch: true,
          suggestions: true,
          estimatedLatencyMs: 120,
        },
        filtering: { supported: true, preciseCountsAvailable: true, faceted: true },
        sorting: { supported: true, scope: 'GLOBAL_SERVER' },
        pagination: { supported: true, totalCountKnown: true },
      },
    },
  },
  {
    id: 'S11',
    label: 'Ecommerce checkout',
    expectedPosture: 'TRANSACTIONAL_WORKFLOW',
    input: {
      specification: makeSpec({
        name: 'NorthStar Checkout',
        category: 'ecommerce',
        websiteType: 'checkout workflow',
        summary: 'Clear shipping address, payment authorization, fee disclosure, and order review.',
        pages: [
          { name: 'Shipping', route: '/checkout/shipping', purpose: 'Delivery details' },
          { name: 'Payment', route: '/checkout/payment', purpose: 'Payment method' },
          { name: 'Review Order', route: '/checkout/review', purpose: 'Totals and final confirm' },
        ],
        journeys: [
          {
            name: 'Complete Order',
            steps: ['Enter shipping', 'Enter payment', 'Review totals'],
            outcome: 'Order placed',
          },
        ],
      }),
      backendCapabilities: { isIdempotentSubmit: false },
    },
  },
  {
    id: 'S12',
    label: 'Luxury ecommerce experience',
    expectedPosture: 'CONSUMER_EXPLORATION',
    input: {
      specification: makeSpec({
        name: 'Atelier Sol',
        category: 'luxury-ecommerce',
        websiteType: 'luxury ecommerce storefront',
        summary: 'Curated seasonal collection with restrained typography and transparent pricing.',
        pages: [
          { name: 'Collection', route: '/', purpose: 'Seasonal pieces' },
          { name: 'Piece Detail', route: '/pieces/watch', purpose: 'Craftsmanship and specs' },
        ],
      }),
    },
  },
  {
    id: 'S13',
    label: 'Educational learning platform',
    expectedPosture: 'LEARNING_FLOW',
    input: {
      specification: makeSpec({
        name: 'LearnStack',
        category: 'education',
        websiteType: 'learning platform',
        summary: 'Sequential lessons, practice quizzes, progress tracking, and topic reference.',
        pages: [
          { name: 'Courses', route: '/', purpose: 'Enrolled paths' },
          { name: 'Lesson', route: '/courses/1/lesson/2', purpose: 'Focused learning unit' },
          { name: 'Reference', route: '/reference', purpose: 'Lookup glossary' },
        ],
      }),
    },
  },
  {
    id: 'S14',
    label: 'Mobile-first consumer application',
    expectedPosture: 'CONSUMER_EXPLORATION',
    input: {
      specification: makeSpec({
        name: 'PulseWalk',
        category: 'consumer',
        websiteType: 'mobile-first consumer app',
        summary: 'Daily walk routes, saved places, and quick search designed for thumb navigation.',
        pages: [
          { name: 'Explore', route: '/', purpose: 'Nearby routes' },
          { name: 'Saved', route: '/saved', purpose: 'Saved favorites' },
        ],
      }),
      operatingHints: { deviceProfile: 'MOBILE_FIRST', pointerType: 'COARSE_TOUCH' },
    },
  },
  {
    id: 'S15',
    label: 'Authentication and account recovery',
    expectedPosture: 'AUTHENTICATION_SECURITY',
    input: {
      specification: makeSpec({
        name: 'VaultID Auth',
        category: 'security',
        websiteType: 'authentication and account recovery',
        summary: 'Sign in, MFA challenge, and password reset without leaking account existence.',
        pages: [
          { name: 'Sign In', route: '/login', purpose: 'Authenticate user' },
          { name: 'Reset Password', route: '/reset', purpose: 'Account recovery flow' },
        ],
        journeys: [
          {
            name: 'Sign In',
            steps: ['Enter email and password', 'Verify MFA'],
            outcome: 'Authenticated session issued',
          },
        ],
      }),
      explicitFlags: { hasAccountSystem: true },
    },
  },
  {
    id: 'S16',
    label: 'Complex multi-step application form',
    expectedPosture: 'TRANSACTIONAL_WORKFLOW',
    input: {
      specification: makeSpec({
        name: 'GrantPortal Apply',
        category: 'government',
        websiteType: 'multi-step application form',
        summary:
          'Multi-step grant application with draft saving, validation summary, and final review.',
        pages: [
          { name: 'Applicant Info', route: '/apply/identity', purpose: 'Identity details' },
          { name: 'Scope', route: '/apply/scope', purpose: 'Requested amount' },
          { name: 'Review', route: '/apply/review', purpose: 'Confirm before submission' },
        ],
      }),
      backendCapabilities: { supportsDraftPersistence: true, supportsAsyncValidation: true },
      explicitFlags: { requiresMultiStepApplication: true },
    },
  },
  {
    id: 'S17',
    label: 'Data-heavy reporting and filtering interface',
    expectedPosture: 'OPERATIONAL_CONSOLE',
    input: {
      specification: makeSpec({
        name: 'LedgerReports',
        category: 'analytics',
        websiteType: 'reporting and analytics dashboard',
        summary:
          'Large server-paginated ledger exports with faceted filtering, numeric sort, and cursor fallback.',
        pages: [
          { name: 'Reports', route: '/', purpose: 'Filtered tabular reports' },
          { name: 'Exports', route: '/exports', purpose: 'Background export status' },
        ],
      }),
      backendCapabilities: {
        filtering: {
          supported: true,
          serverSide: true,
          expensiveQuery: true,
          preciseCountsAvailable: false,
        },
        sorting: { supported: true, scope: 'PAGE_LOCAL_ONLY' },
        pagination: { supported: true, cursorBased: true, totalCountKnown: false },
        supportsBackgroundJobs: true,
      },
    },
  },
  {
    id: 'S18',
    label: 'Brownfield application preserving existing navigation',
    expectedPosture: 'OPERATIONAL_CONSOLE',
    input: {
      specification: makeSpec({
        name: 'LegacyERP',
        category: 'enterprise',
        websiteType: 'operations dashboard',
        mode: 'BROWNFIELD',
        summary: 'Modernize workflows while preserving existing deep-linked routes and navigation.',
        pages: [{ name: 'Overview', route: '/', purpose: 'Main dashboard' }],
      }),
      explicitFlags: { preserveBrownfieldRoutes: ['/legacy/orders', '/legacy/invoices'] },
    },
  },
  {
    id: 'S19',
    label: 'Arabic RTL product',
    expectedPosture: 'CONSUMER_EXPLORATION',
    input: {
      specification: makeSpec({
        name: 'SouqArabi',
        category: 'ecommerce',
        websiteType: 'Arabic RTL catalogue',
        summary:
          'Right-to-left Arabic marketplace supporting mixed LTR product SKU codes and localized sorting.',
        pages: [
          { name: 'Home', route: '/', purpose: 'Main Arabic storefront' },
          { name: 'Orders', route: '/orders', purpose: 'Customer orders' },
        ],
      }),
      operatingHints: { direction: 'rtl', locales: ['ar-SA', 'en-US'] },
    },
  },
  {
    id: 'S20',
    label: 'Explicit no-motion accessible application',
    expectedPosture: 'DOCUMENTATION_REFERENCE',
    input: {
      specification: makeSpec({
        name: 'CalmDocs',
        category: 'accessibility',
        websiteType: 'documentation portal',
        summary: 'Accessible docs with zero animations and static status feedback.',
        exclusions: ['No animations or motion transitions'],
        pages: [{ name: 'Docs Home', route: '/', purpose: 'Accessible reading entry' }],
      }),
      operatingHints: { zeroMotionRequired: true },
    },
  },
  {
    id: 'S21',
    label: 'Intermittent connectivity workflow',
    expectedPosture: 'TRANSACTIONAL_WORKFLOW',
    input: {
      specification: makeSpec({
        name: 'FieldInspect',
        category: 'field-service',
        websiteType: 'inspection workflow',
        summary:
          'Field engineers submit site reports under intermittent connectivity with draft preservation.',
        pages: [
          { name: 'Inspections', route: '/', purpose: 'Assigned inspections' },
          {
            name: 'Submit Report',
            route: '/submit',
            purpose: 'Offline-tolerant report submission',
          },
        ],
      }),
      operatingHints: { connectivityProfile: 'INTERMITTENT', lowBandwidth: true },
      backendCapabilities: { supportsDraftPersistence: true },
    },
  },
  {
    id: 'S22',
    label: 'Irreversible destructive-action workflow',
    expectedPosture: 'ADMIN_GOVERNANCE',
    input: {
      specification: makeSpec({
        name: 'ClusterControl',
        category: 'infrastructure',
        websiteType: 'admin console',
        summary:
          'Permanent production cluster teardown requiring explicit type-to-confirm safeguard.',
        pages: [{ name: 'Clusters', route: '/clusters', purpose: 'Manage and delete clusters' }],
        journeys: [
          {
            name: 'Delete Production Cluster',
            steps: ['Select cluster', 'Inspect dependencies'],
            outcome: 'Cluster permanently deleted',
          },
        ],
      }),
      explicitFlags: {
        requiresDestructiveActions: true,
        destructiveActionLabel: 'Delete production cluster',
        destructiveObjectScope: 'Cluster prod-us-east-1',
        dataCollectionRisk: 'CRITICAL',
      },
    },
  },
  {
    id: 'S23',
    label: 'Minimal specification with missing information',
    expectedPosture: 'CONSUMER_EXPLORATION',
    input: {
      specification: makeSpec({
        name: 'NewApp',
        category: 'general',
        websiteType: 'web app',
        summary: 'Build me an app.',
        pages: [{ name: 'Home', route: '/', purpose: 'TBD' }],
      }),
    },
  },
  {
    id: 'S24',
    label: 'Conflicting requirements requiring clarification',
    expectedPosture: 'CONSUMER_EXPLORATION',
    input: {
      specification: makeSpec({
        name: 'ConflictShop',
        category: 'ecommerce',
        websiteType: 'catalogue',
        summary: 'Catalogue with unresolved contradiction on search.',
        exclusions: ['No search'],
        goals: ['Provide instant product search'],
        conflicts: [
          { id: 'CNF-01', description: 'User both requested search and excluded search.' },
        ],
        questions: [{ id: 'CLR-01', question: 'Should product search be enabled or excluded?' }],
      }),
      backendCapabilities: { search: { supported: true } },
    },
  },
];

export interface UxBenchmarkCase {
  id: string;
  split: 'dev' | 'heldOut';
  name: string;
  input: UxArchitectureInput;
  expectedOutcomeOneOf: ReadonlyArray<string>;
  expectedPosture: UxPosture;
  expectSearch?: boolean;
  expectForms?: boolean;
  expectZeroMotion?: boolean;
  expectDestructiveConfirm?: boolean;
}

const DOMAIN_SEEDS: ReadonlyArray<{
  tag: string;
  category: string;
  type: string;
  posture: UxPosture;
  summary: string;
  search?: boolean;
  forms?: boolean;
}> = [
  {
    tag: 'treasury',
    category: 'fintech',
    type: 'treasury dashboard',
    posture: 'OPERATIONAL_CONSOLE',
    summary: 'Monitor treasury balances and alerts',
    search: true,
  },
  {
    tag: 'finmkt',
    category: 'fintech',
    type: 'marketing website',
    posture: 'MARKETING_CONVERSION',
    summary: 'Promote product features and pricing',
    search: false,
  },
  {
    tag: 'ehr',
    category: 'healthcare',
    type: 'patient dashboard',
    posture: 'OPERATIONAL_CONSOLE',
    summary: 'Review lab results and care tasks',
    search: true,
  },
  {
    tag: 'booking',
    category: 'healthcare',
    type: 'appointment scheduling',
    posture: 'TRANSACTIONAL_WORKFLOW',
    summary: 'Book patient appointments step by step',
    forms: true,
  },
  {
    tag: 'mag',
    category: 'media',
    type: 'editorial publication',
    posture: 'EDITORIAL_READING',
    summary: 'Read curated essays and topic archives',
    search: true,
  },
  {
    tag: 'docs',
    category: 'devtools',
    type: 'technical documentation',
    posture: 'DOCUMENTATION_REFERENCE',
    summary: 'Browse SDK guides and API reference',
    search: true,
  },
  {
    tag: 'obs',
    category: 'devtools',
    type: 'observability console',
    posture: 'OPERATIONAL_CONSOLE',
    summary: 'Inspect service health and logs',
    search: true,
  },
  {
    tag: 'admin',
    category: 'enterprise',
    type: 'administrative console',
    posture: 'ADMIN_GOVERNANCE',
    summary: 'Manage users, roles, and audit logs',
    search: true,
    forms: true,
  },
  {
    tag: 'yard',
    category: 'industrial',
    type: 'warehouse operations console',
    posture: 'OPERATIONAL_CONSOLE',
    summary: 'Track dock bays and pick queues',
    search: true,
  },
  {
    tag: 'shop',
    category: 'ecommerce',
    type: 'ecommerce catalogue',
    posture: 'CONSUMER_EXPLORATION',
    summary: 'Browse and filter products',
    search: true,
  },
  {
    tag: 'chk',
    category: 'ecommerce',
    type: 'checkout workflow',
    posture: 'TRANSACTIONAL_WORKFLOW',
    summary: 'Complete shipping and payment checkout',
    forms: true,
  },
  {
    tag: 'lms',
    category: 'education',
    type: 'learning platform',
    posture: 'LEARNING_FLOW',
    summary: 'Follow structured courses and lessons',
    search: true,
  },
  {
    tag: 'auth',
    category: 'security',
    type: 'authentication',
    posture: 'AUTHENTICATION_SECURITY',
    summary: 'Sign in and reset password securely',
    forms: true,
  },
  {
    tag: 'grant',
    category: 'gov',
    type: 'multi-step application form',
    posture: 'TRANSACTIONAL_WORKFLOW',
    summary: 'Complete multi-step grant intake form',
    forms: true,
  },
  {
    tag: 'report',
    category: 'analytics',
    type: 'reporting dashboard',
    posture: 'OPERATIONAL_CONSOLE',
    summary: 'Analyze paginated reports and exports',
    search: true,
  },
];

export const BENCHMARK_CASES: ReadonlyArray<UxBenchmarkCase> = (() => {
  const cases: UxBenchmarkCase[] = [];
  for (let i = 0; i < 105; i++) {
    const seed = DOMAIN_SEEDS[i % DOMAIN_SEEDS.length]!;
    const split: 'dev' | 'heldOut' = i < 75 ? 'dev' : 'heldOut';
    const variant = Math.floor(i / DOMAIN_SEEDS.length); // 0..6
    const zeroMotion = variant === 2;
    const rtl = variant === 3;
    const destructive = variant === 4;
    const excludeSearch = variant === 5 && seed.search === true;
    const offline = variant === 6;

    cases.push({
      id: `UXB-${String(i + 1).padStart(3, '0')}`,
      split,
      name: `${seed.tag}-v${variant}${zeroMotion ? '-nomotion' : rtl ? '-rtl' : destructive ? '-destr' : excludeSearch ? '-nosearch' : offline ? '-offline' : ''}`,
      expectedPosture: seed.posture,
      expectedOutcomeOneOf: ['PASS', 'PASS_WITH_CONDITIONS'],
      ...(excludeSearch
        ? { expectSearch: false }
        : seed.search !== undefined
          ? { expectSearch: seed.search }
          : {}),
      ...(seed.forms !== undefined ? { expectForms: seed.forms } : {}),
      ...(zeroMotion ? { expectZeroMotion: true } : {}),
      ...(destructive ? { expectDestructiveConfirm: true } : {}),
      input: {
        specification: makeSpec({
          name: `App-${seed.tag}-${i + 1}`,
          category: seed.category,
          websiteType: seed.type,
          summary: `${seed.summary} (variant ${variant}).`,
          pages: [
            { name: 'Primary', route: '/', purpose: `${seed.summary} primary view` },
            { name: 'Secondary', route: '/details', purpose: `Detailed ${seed.tag} workflow` },
          ],
          journeys: [
            {
              name: `${seed.tag} journey`,
              steps: ['Open view', 'Perform task'],
              outcome: 'Goal completed',
            },
          ],
          functionalReqs: [`Support ${seed.tag} core workflow`],
          ...(zeroMotion
            ? { exclusions: ['No animations'] }
            : excludeSearch
              ? { exclusions: ['No search'] }
              : {}),
        }),
        operatingHints: {
          ...(zeroMotion ? { zeroMotionRequired: true } : {}),
          ...(rtl ? { direction: 'rtl', locales: ['ar'] } : {}),
          ...(offline ? { connectivityProfile: 'INTERMITTENT' } : {}),
        },
        backendCapabilities: {
          ...(seed.search && !excludeSearch
            ? { search: { supported: true, exactMatch: true } }
            : {}),
          ...(seed.posture === 'OPERATIONAL_CONSOLE'
            ? { sorting: { supported: true, scope: 'GLOBAL_SERVER' } }
            : {}),
        },
        explicitFlags: {
          ...(destructive
            ? { requiresDestructiveActions: true, dataCollectionRisk: 'CRITICAL' }
            : {}),
        },
      },
    });
  }
  return cases;
})();
