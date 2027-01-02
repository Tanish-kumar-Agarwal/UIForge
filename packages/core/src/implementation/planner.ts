import {
  ErrorCategory,
  ErrorCode,
  ImplementationPlanSchema,
  UIForgeError,
  type ComponentImplementationBinding,
  type DependencyDecision,
  type DesignSystemMappingEntry,
  type EpistemicFact,
  type FileChangeOperation,
  type FileChangePlan,
  type ImplementationPlan,
  type ImplementationRoutePlan,
  type InteractionRequirementItem,
  type PlanDecisionNote,
  type ResponsiveRequirementItem,
  type TestingRequirementItem,
} from '@uiforge/contracts';
import { mapDetectedFramework, resolveFrameworkCapabilities } from './framework-capabilities.js';
import { assertSafeImplPath, isProtectedPath } from './security-fs.js';
import type { PlanImplementationInput } from './types.js';
import {
  canonicalJson,
  dedupeStrings,
  deepFreeze,
  IMPLEMENTATION_ENGINE_VERSION,
  makeImplId,
  sha256,
  toCssCustomPropName,
} from './utils.js';

const DUPLICATE_COMPONENT_PATTERNS =
  /^(?:new|updated|custom|alt|v2|copy|temp)(?:button|card|input|modal|dialog|table|nav|header|footer)\d*$/i;
const VALID_SEMVER_RANGE_RE =
  /^(?:\^|~|>=|<=|>|<|=)?\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\s+\|\|\s+(?:\^|~|>=|<=|>|<|=)?\d+\.\d+\.\d+)?$|^workspace:\*$|^latest$/;
const BLOCKED_LICENSES = new Set([
  'GPL-2.0',
  'GPL-3.0',
  'AGPL-3.0',
  'PROPRIETARY-RESALE',
  'UNKNOWN',
]);

function inferArchetype(
  input: PlanImplementationInput,
): ImplementationPlan['targetArchitecture']['archetype'] {
  if (input.requestedArchetype) return input.requestedArchetype;
  const posture = input.uxArchitecture?.contextSummary.posture;
  if (posture === 'OPERATIONAL_CONSOLE' || posture === 'ADMIN_GOVERNANCE') {
    return 'OPERATIONAL_DASHBOARD';
  }
  if (posture === 'TRANSACTIONAL_WORKFLOW') return 'TRANSACTIONAL_WORKFLOW';
  if (posture === 'DOCUMENTATION_REFERENCE') return 'DOCUMENTATION_SITE';
  if (posture === 'EDITORIAL_READING' || posture === 'MARKETING_CONVERSION') {
    return 'EDITORIAL_WEBSITE';
  }
  const cat = input.productSpecification.productContext.primaryCategory;
  if (
    cat === 'fintech' ||
    cat === 'dashboards' ||
    cat === 'administration' ||
    cat === 'enterprise-saas'
  ) {
    return 'OPERATIONAL_DASHBOARD';
  }
  if (cat === 'developer-tools') return 'DOCUMENTATION_SITE';
  if (cat === 'ecommerce' || cat === 'healthcare') return 'TRANSACTIONAL_WORKFLOW';
  return 'EDITORIAL_WEBSITE';
}

function inferThemeMode(input: PlanImplementationInput): 'light' | 'dark' | 'dual' {
  if (input.themeMode) return input.themeMode;
  const specMode = input.productSpecification.visualConstraints.themeMode;
  if (specMode === 'DARK') return 'dark';
  if (specMode === 'DUAL') return 'dual';
  return 'light';
}

function inferMotionMode(input: PlanImplementationInput): 'STANDARD' | 'REDUCED' | 'ZERO_MOTION' {
  if (input.motionMode) return input.motionMode;
  const uxMotion = input.uxArchitecture?.contextSummary.reducedMotionMode;
  if (uxMotion) return uxMotion;
  const exclusions = input.designDecision?.constraintsAndAssumptions.preservedExclusions ?? [];
  if (exclusions.some((e) => /no\s+motion|zero[- ]motion|no\s+animation/i.test(e))) {
    return 'ZERO_MOTION';
  }
  return 'STANDARD';
}

function inferDensityMode(
  input: PlanImplementationInput,
  archetype: ImplementationPlan['targetArchitecture']['archetype'],
): 'COMPACT' | 'BALANCED' | 'SPACIOUS' {
  if (input.densityMode) return input.densityMode;
  if (archetype === 'OPERATIONAL_DASHBOARD') return 'COMPACT';
  if (archetype === 'EDITORIAL_WEBSITE') return 'SPACIOUS';
  return 'BALANCED';
}

function defaultRoutesForArchetype(
  archetype: ImplementationPlan['targetArchitecture']['archetype'],
  productName: string,
): Array<{
  path: string;
  purpose: string;
  userTask: string;
  routeKind: ImplementationRoutePlan['routeKind'];
}> {
  if (archetype === 'OPERATIONAL_DASHBOARD') {
    return [
      {
        path: '/',
        purpose: `Operational overview for ${productName}`,
        userTask: 'Monitor key operational metrics and inspect recent activity',
        routeKind: 'STATIC',
      },
      {
        path: '/records',
        purpose: 'Searchable, filterable, sortable ledger records view',
        userTask: 'Locate, filter, sort, and inspect individual records',
        routeKind: 'STATIC',
      },
      {
        path: '/reports',
        purpose: 'Summary breakdowns and export preview status',
        userTask: 'Review category totals and period summaries',
        routeKind: 'STATIC',
      },
      {
        path: '/settings',
        purpose: 'Workspace theme, density, and reduced-motion preferences',
        userTask: 'Adjust display preferences and review environment status',
        routeKind: 'STATIC',
      },
      {
        path: '/not-found',
        purpose: 'Fallback view for unmatched application paths',
        userTask: 'Return safely to the primary overview route',
        routeKind: 'NOT_FOUND',
      },
    ];
  }
  if (archetype === 'TRANSACTIONAL_WORKFLOW') {
    return [
      {
        path: '/',
        purpose: `Workflow intake overview for ${productName}`,
        userTask: 'Start a new request or review recent submission outcomes',
        routeKind: 'STATIC',
      },
      {
        path: '/new',
        purpose: 'Multi-step validated submission wizard with failure recovery',
        userTask: 'Complete, validate, submit, and recover a transactional request',
        routeKind: 'STATIC',
      },
      {
        path: '/history',
        purpose: 'Local session submission history and receipt lookup',
        userTask: 'Inspect confirmed demo receipts and pending/failed attempts',
        routeKind: 'STATIC',
      },
      {
        path: '/help',
        purpose: 'Policy guidance and explicit synthetic-demo boundary note',
        userTask: 'Understand validation rules and data persistence boundaries',
        routeKind: 'STATIC',
      },
      {
        path: '/not-found',
        purpose: 'Fallback view for unmatched application paths',
        userTask: 'Return to the workflow overview',
        routeKind: 'NOT_FOUND',
      },
    ];
  }
  if (archetype === 'DOCUMENTATION_SITE') {
    return [
      {
        path: '/',
        purpose: `Technical documentation entry for ${productName}`,
        userTask: 'Orient quickly and jump into core reference topics',
        routeKind: 'STATIC',
      },
      {
        path: '/guides',
        purpose: 'Structured task-oriented engineering guides',
        userTask: 'Browse and filter implementation guides',
        routeKind: 'STATIC',
      },
      {
        path: '/reference/:topic',
        purpose: 'Detailed API or configuration reference view',
        userTask: 'Read structured technical specifications for a selected topic',
        routeKind: 'PARAMETERIZED',
      },
      {
        path: '/not-found',
        purpose: 'Fallback view for unknown documentation paths',
        userTask: 'Return to documentation home',
        routeKind: 'NOT_FOUND',
      },
    ];
  }
  return [
    {
      path: '/',
      purpose: `Editorial front page for ${productName}`,
      userTask: 'Understand the publication focus and select a featured essay',
      routeKind: 'STATIC',
    },
    {
      path: '/articles',
      purpose: 'Curated reading index with topic filter',
      userTask: 'Browse and filter published articles',
      routeKind: 'STATIC',
    },
    {
      path: '/articles/:slug',
      purpose: 'Long-form reading layout with comfortable measure',
      userTask: 'Read an individual essay and navigate to related pieces',
      routeKind: 'PARAMETERIZED',
    },
    {
      path: '/about',
      purpose: 'Editorial charter and transparent disclosure note',
      userTask: 'Review principles and demo content origin',
      routeKind: 'STATIC',
    },
    {
      path: '/contact',
      purpose: 'Validated reader inquiry form (synthetic local submission)',
      userTask: 'Send a structured editorial inquiry with validation feedback',
      routeKind: 'STATIC',
    },
    {
      path: '/not-found',
      purpose: 'Fallback view for unmatched paths',
      userTask: 'Return cleanly to the front page',
      routeKind: 'NOT_FOUND',
    },
  ];
}

function buildRouteDiagnostics(
  rawRoutes: ReadonlyArray<{
    path: string;
    purpose: string;
    userTask: string;
    routeKind?: ImplementationRoutePlan['routeKind'];
  }>,
  blockingIssues: string[],
): { routes: ImplementationRoutePlan[]; duplicateDetected: boolean } {
  const seenExact = new Set<string>();
  const seenParamPattern = new Set<string>();
  const routes: ImplementationRoutePlan[] = [];
  let duplicateDetected = false;

  for (const r of rawRoutes) {
    if (!/^\/[a-zA-Z0-9/_:-]*$/.test(r.path) || r.path.includes('..') || r.path.includes('//')) {
      blockingIssues.push(`Invalid route path rejected: '${r.path}'.`);
      continue;
    }
    const normalized = r.path.length > 1 && r.path.endsWith('/') ? r.path.slice(0, -1) : r.path;
    const paramNormalized = normalized.replace(/:[a-zA-Z0-9_]+/g, ':param');
    if (seenExact.has(normalized)) {
      duplicateDetected = true;
      blockingIssues.push(`Duplicate route path rejected: '${normalized}'.`);
      continue;
    }
    if (seenParamPattern.has(paramNormalized)) {
      duplicateDetected = true;
      blockingIssues.push(`Conflicting dynamic route pattern rejected: '${normalized}'.`);
      continue;
    }
    seenExact.add(normalized);
    seenParamPattern.add(paramNormalized);

    const routeParams = Array.from(normalized.matchAll(/:([a-zA-Z0-9_]+)/g)).map((m) => m[1]!);
    const inferredKind: ImplementationRoutePlan['routeKind'] =
      r.routeKind ??
      (normalized === '/not-found'
        ? 'NOT_FOUND'
        : routeParams.length > 0
          ? 'PARAMETERIZED'
          : 'STATIC');

    routes.push({
      routeId: makeImplId('RTE', [normalized, r.purpose]),
      path: normalized,
      routeKind: inferredKind,
      purpose: r.purpose,
      userTask: r.userTask,
      requiredContent: [`Primary task view: ${r.userTask}`, 'Explicit demo/data origin disclosure'],
      requiredComponentIds: [],
      layoutRole: inferredKind === 'NOT_FOUND' ? 'error-fallback' : 'primary-shell',
      entryPoints:
        normalized === '/'
          ? ['initial-load', 'brand-link']
          : inferredKind === 'NOT_FOUND'
            ? ['router-fallback']
            : inferredKind === 'PARAMETERIZED'
              ? ['index-item-link', 'direct-url']
              : ['primary-nav', 'direct-url'],
      routeParams,
      searchParams:
        normalized.includes('articles') || normalized.includes('records') ? ['q', 'filter'] : [],
      dataOrigin: 'SYNTHETIC_DEMO',
      loadingBehavior: 'Accessible status region announced before data settles.',
      errorBehavior: 'Inline recoverable error alert with explicit retry action.',
      emptyBehavior: 'Clear empty-state guidance explaining filter reset or next step.',
      authStateUi: 'No authentication backend configured; guest/demo workspace banner shown.',
      responsiveBehavior:
        'Adapts navigation, grids, and tables across mobile (375px) to desktop (1280px+).',
      accessibilityNotes:
        'Single h1 per route, aria-current on active nav link, skip link to main.',
      verificationMethod:
        'Playwright History navigation, heading check, overflow check, and axe-core scan.',
      preservedExistingRoute: false,
    });
  }

  // Flag unreachable static routes (no entry point and not root/not-found)
  for (const route of routes) {
    if (route.path !== '/' && route.routeKind !== 'NOT_FOUND' && route.entryPoints.length === 0) {
      blockingIssues.push(`Unreachable route detected with zero entry points: '${route.path}'.`);
    }
  }

  return { routes, duplicateDetected };
}

function buildDesignSystemMapping(
  input: PlanImplementationInput,
  themeMode: 'light' | 'dark' | 'dual',
  motionMode: 'STANDARD' | 'REDUCED' | 'ZERO_MOTION',
  warnings: string[],
): DesignSystemMappingEntry[] {
  const entries: DesignSystemMappingEntry[] = [];

  if (
    input.projectMode === 'BROWNFIELD' &&
    input.brownfieldTokens &&
    input.brownfieldTokens.length > 0
  ) {
    for (const bt of input.brownfieldTokens) {
      entries.push({
        semanticRole: bt.name,
        category: bt.category,
        tokenPath: bt.name,
        cssVarName: bt.cssVarName.startsWith('--')
          ? bt.cssVarName
          : toCssCustomPropName(bt.cssVarName),
        resolvedValuePreview: bt.value.slice(0, 120),
        mappingStatus: 'EXISTING_COMPATIBLE',
        sourcePhase: 'PHASE_06_EXISTING',
        rationale: `Preserves existing project CSS token declared in ${bt.sourceFile}.`,
      });
    }
  }

  if (input.designSystemExport) {
    for (const entry of input.designSystemExport.graph.entries.slice(0, 60)) {
      const existing = entries.find((e) => e.cssVarName === entry.varName);
      if (existing) continue;
      const cat: DesignSystemMappingEntry['category'] =
        entry.token.$type === 'color'
          ? entry.token.path.includes('surface')
            ? 'surface'
            : entry.token.path.includes('text')
              ? 'text'
              : entry.token.path.includes('border')
                ? 'border'
                : 'color'
          : entry.token.$type === 'typography'
            ? 'typography'
            : entry.token.$type === 'duration'
              ? 'motion'
              : entry.token.path.includes('radius')
                ? 'radius'
                : entry.token.path.includes('space') || entry.token.path.includes('spacing')
                  ? 'spacing'
                  : 'component';

      entries.push({
        semanticRole: entry.token.path,
        category: cat,
        tokenPath: entry.token.path,
        cssVarName: entry.varName,
        resolvedValuePreview:
          typeof entry.resolvedValue === 'string'
            ? entry.resolvedValue.slice(0, 120)
            : JSON.stringify(entry.resolvedValue).slice(0, 120),
        mappingStatus:
          input.projectMode === 'BROWNFIELD' ? 'EXISTING_ALIAS_MAPPED' : 'NEW_FROM_PHASE09',
        sourcePhase: 'PHASE_09_CANONICAL',
        rationale: 'Bound directly from authoritative Phase 09 CanonicalDesignSystemGraph.',
      });
    }
  }

  if (entries.length === 0) {
    warnings.push(
      'No Phase 09 exported token graph or existing CSS token inventory was supplied; plan uses clearly tagged PLAN_FALLBACK semantic roles.',
    );
    const fallback: Array<[string, DesignSystemMappingEntry['category'], string, string]> = [
      [
        'color.surface.canvas',
        'surface',
        '--color-surface-canvas',
        themeMode === 'dark' ? '#0f1419' : '#f8f7f4',
      ],
      [
        'color.surface.elevated',
        'surface',
        '--color-surface-elevated',
        themeMode === 'dark' ? '#171f27' : '#ffffff',
      ],
      [
        'color.text.primary',
        'text',
        '--color-text-primary',
        themeMode === 'dark' ? '#eef2f6' : '#16181d',
      ],
      [
        'color.text.muted',
        'text',
        '--color-text-muted',
        themeMode === 'dark' ? '#a6b2c0' : '#4f5763',
      ],
      [
        'color.border.subtle',
        'border',
        '--color-border-subtle',
        themeMode === 'dark' ? '#2c3743' : '#d6d9df',
      ],
      [
        'color.accent.primary',
        'color',
        '--color-accent-primary',
        themeMode === 'dark' ? '#6cb2ff' : '#164d8c',
      ],
      [
        'color.focus.ring',
        'focus',
        '--color-focus-ring',
        themeMode === 'dark' ? '#8ec5ff' : '#0f56a3',
      ],
      [
        'color.status.danger',
        'color',
        '--color-status-danger',
        themeMode === 'dark' ? '#ff8b8b' : '#b42318',
      ],
      [
        'color.status.success',
        'color',
        '--color-status-success',
        themeMode === 'dark' ? '#6ce9a6' : '#067647',
      ],
      ['spacing.unit.md', 'spacing', '--space-md', '1rem'],
      ['spacing.unit.lg', 'spacing', '--space-lg', '1.5rem'],
      ['radius.control', 'radius', '--radius-control', '0.375rem'],
      ['typography.font.body', 'typography', '--font-body', 'system-ui, -apple-system, sans-serif'],
      [
        'motion.duration.standard',
        'motion',
        '--motion-duration-standard',
        motionMode === 'ZERO_MOTION' ? '0ms' : '180ms',
      ],
    ];
    for (const [role, category, cssVarName, preview] of fallback) {
      entries.push({
        semanticRole: role,
        category,
        tokenPath: role,
        cssVarName,
        resolvedValuePreview: preview,
        mappingStatus: 'NEW_FROM_PHASE09',
        sourcePhase: 'PLAN_FALLBACK',
        rationale:
          'Semantic fallback role emitted because no Phase 09 export artifact was provided.',
      });
    }
  }

  return entries;
}

/**
 * Phase 13.1 — Deterministic, cross-phase Implementation Planner (`PH13.1-01`–`12`).
 * Pure planning function: performs zero filesystem writes.
 */
export function planImplementation(input: PlanImplementationInput): ImplementationPlan {
  const blockingIssues: string[] = [];
  const warnings: string[] = [];
  const pendingApprovals: string[] = [];

  // 1. Validate upstream provenance & prevent stale / unresolved / misclassified execution.
  if (!input.productSpecificationHash || !/^[a-f0-9]{64}$/.test(input.productSpecificationHash)) {
    throw new UIForgeError({
      code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
      category: ErrorCategory.VALIDATION,
      message: 'Valid SHA-256 productSpecificationHash is required to build an ImplementationPlan.',
    });
  }

  const analysis = input.projectAnalysis?.analysis;
  if (input.projectMode === 'BROWNFIELD' && !analysis) {
    blockingIssues.push(
      'Brownfield mode requires verified Phase 06 ProjectAnalysisResult evidence; missing existing architecture.',
    );
  }
  if (
    input.projectMode === 'GREENFIELD' &&
    analysis &&
    (analysis.architecture.components.length > 0 ||
      analysis.architecture.routes.length > 0 ||
      Object.keys(analysis.dependencies.direct).length > 0)
  ) {
    blockingIssues.push(
      'Incorrect GREENFIELD classification blocked: existing project files, routes, or dependencies were detected.',
    );
  }

  // Check DesignDecisionRecord readiness and stale hash linkage.
  if (input.designDecision) {
    if (input.designDecision.provenance.specificationHash !== input.productSpecificationHash) {
      blockingIssues.push(
        `Stale DesignDecisionRecord blocked: decision specificationHash differs from current ProductSpecification hash.`,
      );
    }
    if (
      input.designDecision.outcome !== 'SELECTED' &&
      input.designDecision.outcome !== 'SELECTED_WITH_CONDITIONS'
    ) {
      blockingIssues.push(
        `Unresolved DesignDecisionRecord outcome '${input.designDecision.outcome}' blocks implementation planning.`,
      );
    }
    if (
      input.designDecision.outcome === 'SELECTED_WITH_CONDITIONS' &&
      (input.designDecision.constraintsAndAssumptions.unverifiedMandatoryRules?.length ?? 0) > 0 &&
      !input.allowArchitecturalPreview
    ) {
      blockingIssues.push(
        'Unverified mandatory rules in DesignDecisionRecord block implementation readiness.',
      );
    }
  }

  // Check Phase 09 token export freshness / readiness.
  if (input.designSystemExport) {
    if (
      input.designSystemExport.graph.readinessStatus !== 'IMPLEMENTATION_READY' &&
      !input.allowArchitecturalPreview
    ) {
      blockingIssues.push(
        `Phase 09 design system export status '${input.designSystemExport.graph.readinessStatus}' blocks implementation.`,
      );
    }
    if (
      input.designDecision &&
      input.designSystemExport.graph.decision.decisionHash !== input.designDecision.decisionHash
    ) {
      blockingIssues.push(
        'Stale Phase 09 token artifact blocked: designSystemExport decisionHash does not match current DesignDecisionRecord.',
      );
    }
  }

  // 2. Resolve ExistingArchitecture (PH13.1-01).
  const existingFacts: EpistemicFact[] = [];
  if (input.projectMode === 'GREENFIELD') {
    existingFacts.push({
      fact: 'Verified empty/new greenfield target baseline with zero pre-existing routes or components.',
      classification: analysis ? 'CONFIRMED' : 'INFERRED',
      evidenceRef: analysis ? input.projectAnalysisHash : undefined,
    });
  } else if (analysis) {
    existingFacts.push(
      {
        fact: `Detected framework: ${analysis.projectIdentity.framework.name}`,
        classification:
          analysis.projectIdentity.framework.confidence === 'CONFIRMED' ? 'CONFIRMED' : 'INFERRED',
        evidenceRef: 'phase06.projectIdentity.framework',
      },
      {
        fact: `Existing routes discovered: ${analysis.architecture.routes.length}`,
        classification: 'CONFIRMED',
        evidenceRef: 'phase06.architecture.routes',
      },
      {
        fact: `Existing components discovered: ${analysis.architecture.components.length}`,
        classification: 'CONFIRMED',
        evidenceRef: 'phase06.architecture.components',
      },
      {
        fact: `Primary styling engine: ${analysis.architecture.styling.primaryEngine}`,
        classification: 'CONFIRMED',
        evidenceRef: 'phase06.architecture.styling',
      },
    );
    if (analysis.status !== 'SUCCESS') {
      existingFacts.push({
        fact: `Project analysis finished with status '${analysis.status}'; some architectural facts may be incomplete.`,
        classification: 'UNKNOWN',
      });
      warnings.push(`Phase 06 analysis status is '${analysis.status}'.`);
    }
  } else {
    existingFacts.push({
      fact: 'Existing project architecture is unverified (no Phase 06 analysis supplied).',
      classification: 'UNKNOWN',
    });
  }

  const detectedFrameworkId = mapDetectedFramework(analysis?.projectIdentity.framework.name);
  const targetFrameworkId =
    input.projectMode === 'BROWNFIELD'
      ? input.requestedFramework &&
        input.requestedFramework !== detectedFrameworkId &&
        detectedFrameworkId !== 'unknown'
        ? detectedFrameworkId
        : detectedFrameworkId !== 'unknown'
          ? detectedFrameworkId
          : (input.requestedFramework ?? 'unknown')
      : (input.requestedFramework ?? 'react-esbuild');

  const migrationProposed = Boolean(
    input.projectMode === 'BROWNFIELD' &&
    input.requestedFramework &&
    detectedFrameworkId !== 'unknown' &&
    input.requestedFramework !== detectedFrameworkId,
  );
  if (migrationProposed) {
    pendingApprovals.push(
      `Framework migration proposal (${detectedFrameworkId} -> ${input.requestedFramework}) requires explicit approval; existing architecture is preserved by default.`,
    );
  }

  const capabilities = resolveFrameworkCapabilities(targetFrameworkId);
  if (input.projectMode === 'GREENFIELD' && capabilities.overallStatus === 'UNSUPPORTED') {
    blockingIssues.push(
      `Unsupported target framework '${targetFrameworkId}' for greenfield implementation.`,
    );
  }
  if (
    input.projectMode === 'GREENFIELD' &&
    capabilities.runtimeVerificationPending &&
    capabilities.overallStatus !== 'UNSUPPORTED'
  ) {
    warnings.push(
      `Framework '${targetFrameworkId}' is '${capabilities.overallStatus}': runtime build/browser verification is pending.`,
    );
  }

  const archetype =
    capabilities.overallStatus === 'UNSUPPORTED' && input.projectMode === 'GREENFIELD'
      ? 'UNSUPPORTED_STACK'
      : input.projectMode === 'BROWNFIELD'
        ? 'BROWNFIELD_PRESERVED'
        : inferArchetype(input);

  const densityMode = inferDensityMode(
    input,
    archetype === 'BROWNFIELD_PRESERVED' ? 'OPERATIONAL_DASHBOARD' : archetype,
  );
  const textDirection: 'ltr' | 'rtl' =
    input.textDirection ??
    (input.uxArchitecture?.contextSummary.direction === 'rtl' ? 'rtl' : 'ltr');
  const themeMode = inferThemeMode(input);
  const motionMode = inferMotionMode(input);
  const contentVolume = input.contentVolume ?? 'MODERATE';
  const visualDirectionId =
    input.designDecision?.selectedDirectionIds[0] ??
    (archetype === 'OPERATIONAL_DASHBOARD'
      ? 'data-dense'
      : archetype === 'TRANSACTIONAL_WORKFLOW'
        ? 'minimalist'
        : archetype === 'DOCUMENTATION_SITE'
          ? 'technical'
          : 'editorial');

  // 3. RequiredRoutes (PH13.1-03).
  const specRoutes =
    input.requestedRoutesOverride ??
    (input.projectMode === 'BROWNFIELD' && analysis && analysis.architecture.routes.length > 0
      ? analysis.architecture.routes.map((r) => ({
          path: r.routePath.startsWith('/') ? r.routePath : `/${r.routePath}`,
          purpose: `Preserved existing ${r.type} route (${r.filePath})`,
          userTask: 'Maintain existing route contract without regression',
          routeKind: r.hasDynamicSegments ? ('PARAMETERIZED' as const) : ('STATIC' as const),
        }))
      : defaultRoutesForArchetype(
          archetype === 'BROWNFIELD_PRESERVED' || archetype === 'UNSUPPORTED_STACK'
            ? 'EDITORIAL_WEBSITE'
            : archetype,
          input.productSpecification.productContext.name,
        ));

  const { routes: requiredRoutes } = buildRouteDiagnostics(specRoutes, blockingIssues);
  if (input.projectMode === 'BROWNFIELD' && analysis) {
    const existingSet = new Set(analysis.architecture.routes.map((r) => r.routePath));
    for (const r of requiredRoutes) {
      if (existingSet.has(r.path)) {
        r.preservedExistingRoute = true;
        r.dataOrigin = 'EXISTING_API';
      }
    }
  }

  // 4. Component create / reuse / modify intelligence (PH13.1-04 / 05 / 06).
  const componentsToCreate: ComponentImplementationBinding[] = [];
  const componentsToReuse: ComponentImplementationBinding[] = [];
  const componentsToModify: ComponentImplementationBinding[] = [];

  if (input.componentDescriptors) {
    for (const desc of input.componentDescriptors) {
      const licenseBlocked =
        desc.license.status === 'BLOCKED_INELIGIBLE' ||
        (desc.license.spdxId !== undefined &&
          BLOCKED_LICENSES.has(desc.license.spdxId.toUpperCase()));
      const isQuarantined =
        desc.sourceProvenance.originType === 'external-untrusted' &&
        desc.license.status === 'UNKNOWN';

      const tokenDeps = [
        ...desc.tokenDependencies.color,
        ...desc.tokenDependencies.spacing,
        ...desc.tokenDependencies.typography,
      ].slice(0, 20);
      const interactionStateNames = desc.interactionStates.map((s) => s.state);
      const keyboardNote =
        desc.accessibility.keyboardInteractions.join('; ') || desc.accessibility.focusBehavior;

      const forgedExternalVerification =
        desc.verificationStatus === 'EXTERNALLY_VERIFIED' &&
        !desc.sourceProvenance.sourceRegistryId &&
        !desc.sourceProvenance.implementationPath;

      const verified =
        desc.verificationStatus === 'EXTERNALLY_VERIFIED' &&
        !forgedExternalVerification &&
        Boolean(desc.sourceProvenance.implementationPath);

      if (forgedExternalVerification) {
        blockingIssues.push(
          `Component '${desc.id}' rejected: claims EXTERNALLY_VERIFIED without verifiable provenance (sourceRegistryId or implementationPath).`,
        );
      }

      if (licenseBlocked || isQuarantined || forgedExternalVerification) {
        blockingIssues.push(
          `Component '${desc.id}' rejected due to license/trust restriction (${desc.license.status} / ${desc.license.spdxId ?? 'unspecified'}).`,
        );
        componentsToReuse.push({
          $schema: 'https://schemas.uiforge.dev/v1/component-implementation-binding.json',
          contractVersion: '1.0.0',
          bindingId: makeImplId('CIB', ['reject', desc.id]),
          componentId: desc.id,
          role: desc.primaryCategory,
          action: 'REJECT_REUSE',
          sourceKind: 'REGISTRY_CONCEPTUAL',
          licenseSpdx: desc.license.spdxId ?? 'UNKNOWN',
          attributionRequired: desc.license.obligations.length > 0,
          trustStatus: licenseBlocked ? 'UNLICENSED' : 'QUARANTINED',
          apiCompatible: false,
          requiredProps: [],
          variants: desc.variants.map((v) => v.label),
          interactionStates: interactionStateNames,
          tokenDependencies: tokenDeps,
          targetRouteIds: requiredRoutes.slice(0, 1).map((r) => r.routeId),
          existingCallers: [],
          breakingApiChange: false,
          rationale: `Blocked reuse: license status '${desc.license.status}' is ineligible for automatic implementation.`,
          alternativesConsidered: [
            'Author an original semantic HTML/React component under Apache-2.0',
          ],
          accessibilityNotes: [keyboardNote],
          responsiveNotes: [desc.responsiveBehavior],
          testRequirements: ['Verify blocked component is never imported into generated source'],
          regressionRisk: 'CRITICAL',
          requiresApproval: true,
        });
        continue;
      }

      componentsToReuse.push({
        $schema: 'https://schemas.uiforge.dev/v1/component-implementation-binding.json',
        contractVersion: '1.0.0',
        bindingId: makeImplId('CIB', ['reuse', desc.id]),
        componentId: desc.id,
        role: desc.primaryCategory,
        action: verified ? 'REUSE_UNCHANGED' : 'REUSE_WITH_WRAPPER',
        sourceKind: verified ? 'REGISTRY_VERIFIED' : 'REGISTRY_CONCEPTUAL',
        licenseSpdx: desc.license.spdxId ?? 'Apache-2.0',
        attributionRequired: desc.license.obligations.length > 0,
        trustStatus: verified ? 'VERIFIED' : 'CONCEPTUAL_ONLY',
        apiCompatible: true,
        requiredProps: desc.contentSlots.filter((s) => s.required).map((s) => s.name),
        variants: desc.variants.map((v) => v.label),
        interactionStates: interactionStateNames,
        tokenDependencies: tokenDeps,
        targetRouteIds: requiredRoutes.slice(0, 2).map((r) => r.routeId),
        existingCallers: [],
        breakingApiChange: false,
        rationale: verified
          ? `Reuses verified registry descriptor ${desc.id} (${desc.sourceProvenance.implementationPath}) aligned with ${visualDirectionId}.`
          : `Conceptual pattern reference ${desc.id} only — greenfield generator emits an original semantic component; no external source package is imported.`,
        alternativesConsidered: ['Build one-off inline markup without shared semantics'],
        accessibilityNotes: [keyboardNote],
        responsiveNotes: [desc.responsiveBehavior],
        testRequirements: [`Verify ${desc.name} keyboard behavior and rendered states`],
        regressionRisk: 'LOW',
        requiresApproval: false,
      });
    }
  }

  if (input.brownfieldComponents) {
    for (const bc of input.brownfieldComponents) {
      const safePath = assertSafeImplPath(bc.filePath);
      const isModifyTarget = input.requestedBrownfieldChanges?.some(
        (chg) => chg.componentId === bc.componentId || chg.relativePath === safePath,
      );
      if (isModifyTarget) {
        const req = input.requestedBrownfieldChanges!.find(
          (chg) => chg.componentId === bc.componentId || chg.relativePath === safePath,
        )!;
        if (req.breakingApiChange) {
          blockingIssues.push(
            `Unauthorized public API break blocked on shared component '${bc.name}' (${safePath}).`,
          );
          pendingApprovals.push(`Explicit approval required for API break on ${bc.name}.`);
        }
        componentsToModify.push({
          $schema: 'https://schemas.uiforge.dev/v1/component-implementation-binding.json',
          contractVersion: '1.0.0',
          bindingId: makeImplId('CIB', ['mod', bc.componentId, safePath]),
          componentId: bc.componentId,
          role: bc.name,
          action: 'MODIFY',
          sourceKind: 'PROJECT_EXISTING',
          sourcePath: safePath,
          licenseSpdx: bc.licenseSpdx ?? 'PROJECT_OWNED',
          attributionRequired: false,
          trustStatus: 'VERIFIED',
          apiCompatible: !req.breakingApiChange,
          requiredProps: [...bc.props],
          variants: [...(bc.variants ?? [])],
          interactionStates: ['default', 'hover', 'focus-visible', 'disabled'],
          tokenDependencies: [],
          targetRouteIds: requiredRoutes.slice(0, 1).map((r) => r.routeId),
          existingCallers: [...(bc.callers ?? [])].map((c) => assertSafeImplPath(c)),
          breakingApiChange: Boolean(req.breakingApiChange),
          rationale: req.changePurpose,
          alternativesConsidered: ['Wrap component externally instead of modifying callers'],
          accessibilityNotes: [
            bc.accessible === false
              ? 'Existing component flagged for accessibility improvement.'
              : 'Preserve existing accessible semantics.',
          ],
          responsiveNotes: ['Verify layout stability across all existing callers.'],
          testRequirements: ['Regression test all callers of modified component.'],
          regressionRisk: req.breakingApiChange
            ? 'CRITICAL'
            : (bc.callers?.length ?? 0) > 2
              ? 'HIGH'
              : 'MEDIUM',
          requiresApproval: Boolean(req.breakingApiChange || req.modifiesBusinessLogic),
        });
      } else {
        componentsToReuse.push({
          $schema: 'https://schemas.uiforge.dev/v1/component-implementation-binding.json',
          contractVersion: '1.0.0',
          bindingId: makeImplId('CIB', ['existing', bc.componentId]),
          componentId: bc.componentId,
          role: bc.name,
          action: 'REUSE_UNCHANGED',
          sourceKind: 'PROJECT_EXISTING',
          sourcePath: safePath,
          licenseSpdx: bc.licenseSpdx ?? 'PROJECT_OWNED',
          attributionRequired: false,
          trustStatus: 'VERIFIED',
          apiCompatible: true,
          requiredProps: [...bc.props],
          variants: [...(bc.variants ?? [])],
          interactionStates: ['default', 'focus-visible'],
          tokenDependencies: [],
          targetRouteIds: requiredRoutes.slice(0, 2).map((r) => r.routeId),
          existingCallers: [...(bc.callers ?? [])].map((c) => assertSafeImplPath(c)),
          breakingApiChange: false,
          rationale: `Reuses existing project component '${bc.name}' unchanged to minimize change surface.`,
          alternativesConsidered: ['Duplicate component (rejected — violates PH13.3-02)'],
          accessibilityNotes: ['Preserve verified project accessibility contract.'],
          responsiveNotes: ['Reuse existing container responsiveness.'],
          testRequirements: ['Verify reused component props and rendered output on target routes.'],
          regressionRisk: 'LOW',
          requiresApproval: false,
        });
      }
    }
  }

  // Greenfield semantic component set (distinct per archetype!)
  if (input.projectMode === 'GREENFIELD' && archetype !== 'UNSUPPORTED_STACK') {
    const newSpecs: Array<{ name: string; role: string; props: string[]; states: string[] }> =
      archetype === 'OPERATIONAL_DASHBOARD'
        ? [
            {
              name: 'AppShell',
              role: 'navigation-shell',
              props: ['activePath', 'onNavigate', 'children'],
              states: ['default', 'mobile-drawer-open'],
            },
            {
              name: 'KpiStrip',
              role: 'summary-metrics',
              props: ['metrics'],
              states: ['ready', 'loading', 'error'],
            },
            {
              name: 'RecordsTable',
              role: 'data-table',
              props: ['rows', 'query', 'filter', 'sortBy', 'onSelect'],
              states: ['ready', 'empty', 'loading', 'error'],
            },
            {
              name: 'RecordDrawer',
              role: 'detail-dialog',
              props: ['record', 'onClose'],
              states: ['closed', 'open'],
            },
          ]
        : archetype === 'TRANSACTIONAL_WORKFLOW'
          ? [
              {
                name: 'AppShell',
                role: 'workflow-shell',
                props: ['activePath', 'onNavigate', 'children'],
                states: ['default'],
              },
              {
                name: 'StepIndicator',
                role: 'progress-tracker',
                props: ['steps', 'currentStep'],
                states: ['incomplete', 'active', 'complete'],
              },
              {
                name: 'RequestWizard',
                role: 'multi-step-form',
                props: ['onComplete'],
                states: ['editing', 'invalid', 'pending', 'failed', 'confirmed'],
              },
              {
                name: 'ReceiptCard',
                role: 'confirmation-view',
                props: ['receipt', 'onReset'],
                states: ['confirmed'],
              },
            ]
          : archetype === 'DOCUMENTATION_SITE'
            ? [
                {
                  name: 'DocsShell',
                  role: 'documentation-shell',
                  props: ['activePath', 'onNavigate', 'children'],
                  states: ['default'],
                },
                {
                  name: 'TopicSidebar',
                  role: 'reference-nav',
                  props: ['topics', 'activeSlug', 'onNavigate'],
                  states: ['default', 'active'],
                },
                {
                  name: 'CodeSnippetBlock',
                  role: 'technical-display',
                  props: ['title', 'code'],
                  states: ['default', 'copied'],
                },
              ]
            : [
                {
                  name: 'EditorialShell',
                  role: 'editorial-shell',
                  props: ['activePath', 'onNavigate', 'children'],
                  states: ['default'],
                },
                {
                  name: 'ArticleIndex',
                  role: 'content-list',
                  props: ['articles', 'topic', 'onSelect'],
                  states: ['ready', 'empty'],
                },
                {
                  name: 'InquiryForm',
                  role: 'contact-form',
                  props: ['onSubmitted'],
                  states: ['idle', 'invalid', 'pending', 'failed', 'success'],
                },
              ];

    for (const s of newSpecs) {
      componentsToCreate.push({
        $schema: 'https://schemas.uiforge.dev/v1/component-implementation-binding.json',
        contractVersion: '1.0.0',
        bindingId: makeImplId('CIB', ['create', archetype, s.name]),
        componentId: `CMP-GEN-${s.name.toUpperCase()}`,
        role: s.role,
        action: 'CREATE',
        sourceKind: 'NEW_GENERATED',
        sourcePath: `src/components/${s.name}.tsx`,
        licenseSpdx: 'Apache-2.0',
        attributionRequired: false,
        // Planned-not-yet-built generated components are UNKNOWN until built & verified in Chromium.
        trustStatus: 'UNKNOWN',
        apiCompatible: true,
        requiredProps: s.props,
        variants: [densityMode.toLowerCase(), themeMode],
        interactionStates: s.states,
        tokenDependencies: [
          '--color-surface-canvas',
          '--color-text-primary',
          '--color-accent-primary',
          '--color-focus-ring',
        ],
        targetRouteIds: requiredRoutes
          .filter((r) => r.routeKind !== 'NOT_FOUND')
          .map((r) => r.routeId),
        existingCallers: [],
        breakingApiChange: false,
        rationale: `Required semantic component for ${archetype} user workflows; no existing component covers this role.`,
        alternativesConsidered: [
          'Inline monolithic App.tsx markup (rejected — reduces reuse and testability)',
        ],
        accessibilityNotes: [
          'Semantic landmarks, visible :focus-visible ring, Escape/focus return for overlays.',
        ],
        responsiveNotes: ['Reflows without horizontal overflow at 375px and 1280px viewports.'],
        testRequirements: [
          `Verify ${s.name} rendered state transitions and keyboard accessibility`,
        ],
        regressionRisk: 'LOW',
        requiresApproval: false,
      });
    }
  }

  // Detect unnecessary duplicate component creation requests in brownfield mode.
  for (const chg of input.requestedBrownfieldChanges ?? []) {
    const baseName =
      chg.relativePath
        .split('/')
        .pop()
        ?.replace(/\.(?:tsx|jsx|ts|js)$/, '') ?? '';
    if (DUPLICATE_COMPONENT_PATTERNS.test(baseName)) {
      blockingIssues.push(
        `Unnecessary duplicate component creation blocked: '${chg.relativePath}' duplicates an existing standard component role.`,
      );
    }
    if (chg.modifiesBusinessLogic) {
      blockingIssues.push(
        `Protected business-logic change blocked on '${chg.relativePath}' without explicit authorization.`,
      );
      pendingApprovals.push(
        `Explicit human approval required to alter business logic in ${chg.relativePath}.`,
      );
    }
    if (chg.unrelatedFormattingOnly) {
      blockingIssues.push(`Unrelated formatting churn blocked on '${chg.relativePath}'.`);
    }
  }

  // 5. Dependency Governance (PH13.1-07).
  const dependencies: DependencyDecision[] = [
    {
      name: 'react',
      versionConstraint: '^19.2.0',
      classification: 'EXISTING_REUSED',
      necessity: 'Core UI runtime already pinned in repository devDependencies.',
      frameworkCompatible: targetFrameworkId.startsWith('react'),
      licenseSpdx: 'MIT',
      risk: 'LOW',
      approved: true,
    },
    {
      name: 'react-dom',
      versionConstraint: '^19.2.0',
      classification: 'EXISTING_REUSED',
      necessity: 'DOM renderer matching pinned React 19 runtime.',
      frameworkCompatible: targetFrameworkId.startsWith('react'),
      licenseSpdx: 'MIT',
      risk: 'LOW',
      approved: true,
    },
    {
      name: 'esbuild',
      versionConstraint: '^0.28.2',
      classification: 'EXISTING_REUSED',
      necessity: 'Zero-new-dependency bundler already pinned in workspace.',
      frameworkCompatible: targetFrameworkId === 'react-esbuild',
      licenseSpdx: 'MIT',
      risk: 'LOW',
      approved: true,
    },
  ];
  for (const reqDep of input.requestedDependencies ?? []) {
    const safeNecessity =
      reqDep.necessity.trim().length >= 5
        ? reqDep.necessity.trim()
        : `Requested dependency rationale: ${reqDep.necessity.trim() || 'unspecified'}`;
    if (!VALID_SEMVER_RANGE_RE.test(reqDep.versionConstraint)) {
      blockingIssues.push(
        `Invalid dependency version constraint rejected: '${reqDep.name}@${reqDep.versionConstraint}'.`,
      );
      dependencies.push({
        name: reqDep.name,
        versionConstraint: reqDep.versionConstraint,
        classification: 'REJECTED',
        necessity: safeNecessity,
        frameworkCompatible: false,
        licenseSpdx: reqDep.licenseSpdx,
        risk: 'HIGH',
        approved: false,
      });
      continue;
    }
    const licBlocked = BLOCKED_LICENSES.has(reqDep.licenseSpdx.toUpperCase());
    dependencies.push({
      name: reqDep.name,
      versionConstraint: reqDep.versionConstraint,
      classification: licBlocked ? 'REJECTED' : 'REQUIRES_AUTHORIZATION',
      necessity: safeNecessity,
      frameworkCompatible: !licBlocked,
      licenseSpdx: reqDep.licenseSpdx,
      nativeAlternative:
        'Prefer platform HTML/CSS/Fetch APIs or already-installed workspace tooling.',
      risk: licBlocked ? 'CRITICAL' : 'MEDIUM',
      approved: false,
    });
    if (licBlocked) {
      blockingIssues.push(
        `Dependency '${reqDep.name}' blocked due to license '${reqDep.licenseSpdx}'.`,
      );
    } else {
      blockingIssues.push(
        `Unapproved new dependency '${reqDep.name}@${reqDep.versionConstraint}' requires authorization.`,
      );
      pendingApprovals.push(
        `Authorize dependency '${reqDep.name}@${reqDep.versionConstraint}' before installing.`,
      );
    }
  }

  // 6. DesignSystemMapping (PH13.1-08).
  const designSystemMapping = buildDesignSystemMapping(input, themeMode, motionMode, warnings);

  // 7. InteractionRequirements (PH13.1-09).
  const primaryRouteId = requiredRoutes[0]?.routeId ?? makeImplId('RTE', ['/']);
  const interactionRequirements: InteractionRequirementItem[] =
    archetype === 'OPERATIONAL_DASHBOARD'
      ? [
          {
            interactionId: makeImplId('IXR', ['search-filter-sort']),
            routeId: requiredRoutes.find((r) => r.path === '/records')?.routeId ?? primaryRouteId,
            targetControl: 'Records search input, status filter, and sort selector',
            userGoal: 'Narrow and order ledger records deterministically',
            trigger: 'input / change / Enter',
            keyboardBehavior: 'Full Tab order; labels linked via htmlFor/id.',
            pendingState: 'Status line announces updating view during simulated refresh.',
            successState: 'Filtered count and rows update synchronously from local demo dataset.',
            failureState: 'Simulated load error renders retry alert without crashing shell.',
            recoveryBehavior: 'Clicking Retry restores rows and moves focus safely.',
            cancellationBehavior: 'Clear Filters resets query, filter, and sort state.',
            focusManagement: 'Focus remains on active control during filter updates.',
            affectedState: 'query, statusFilter, sortField, loadState',
            functionalityOrigin: 'CONTROLLED_DEMO',
            testAssertions: [
              'Typing into search narrows visible row count.',
              'Changing status filter shows only matching status rows.',
              'Simulated failure shows alert and Retry recovers rows.',
            ],
          },
          {
            interactionId: makeImplId('IXR', ['record-drawer']),
            routeId: requiredRoutes.find((r) => r.path === '/records')?.routeId ?? primaryRouteId,
            targetControl: 'Record row inspect button & Detail dialog',
            userGoal: 'Inspect full record attributes without losing table position',
            trigger: 'click / Enter / Escape',
            keyboardBehavior: 'Dialog closes on Escape; focus returns to triggering button.',
            pendingState: 'Instant local record lookup.',
            successState: 'Accessible dialog opens with role="dialog" and aria-modal="true".',
            failureState: 'Missing record shows safe fallback message.',
            recoveryBehavior: 'Close button dismisses dialog and restores focus.',
            cancellationBehavior: 'Escape cancels inspection safely.',
            focusManagement: 'Move focus into dialog close button on open; return on close.',
            affectedState: 'selectedRecordId',
            functionalityOrigin: 'CONTROLLED_DEMO',
            testAssertions: ['Opening dialog sets focus inside; Escape restores trigger focus.'],
          },
        ]
      : archetype === 'TRANSACTIONAL_WORKFLOW'
        ? [
            {
              interactionId: makeImplId('IXR', ['wizard-submit']),
              routeId: requiredRoutes.find((r) => r.path === '/new')?.routeId ?? primaryRouteId,
              targetControl: 'Three-step request wizard & submit button',
              userGoal: 'Complete, validate, submit, and recover a request safely',
              trigger: 'click / Enter / Tab',
              keyboardBehavior: 'Logical tab flow; error summary receives focus on invalid step.',
              pendingState:
                'Submit button disabled with aria-busy="true" preventing duplicate submission.',
              successState: 'Confirmation receipt renders with explicit SYNTHETIC_DEMO ID.',
              failureState: 'Controllable simulated failure displays inline recovery alert.',
              recoveryBehavior: 'Retry preserves entered values and completes cleanly.',
              cancellationBehavior: 'Back button returns to previous step preserving fields.',
              focusManagement: 'Moves focus to error summary, failure alert, or receipt heading.',
              affectedState: 'step, formData, errors, submitState, receipt, history',
              functionalityOrigin: 'CONTROLLED_DEMO',
              testAssertions: [
                'Invalid fields block advancement with linked error messages.',
                'Duplicate rapid clicks produce only one submission.',
                'Simulated failure retains fields and Retry produces confirmation receipt.',
              ],
            },
          ]
        : [
            {
              interactionId: makeImplId('IXR', ['route-nav-inquiry']),
              routeId: primaryRouteId,
              targetControl: 'Primary navigation links and inquiry form',
              userGoal: 'Navigate articles/pages and submit validated inquiries',
              trigger: 'click / Enter / PopState',
              keyboardBehavior: 'Skip link, aria-current on active link, accessible labels.',
              pendingState: 'Form submit button disables while pending.',
              successState: 'Confirmation note labeled SYNTHETIC_DEMO confirms local submission.',
              failureState: 'Validation errors link via aria-describedby.',
              recoveryBehavior: 'Correcting fields clears error and enables clean retry.',
              cancellationBehavior: 'Reset clears form fields.',
              focusManagement: 'Heading focus updated cleanly on route changes.',
              affectedState: 'currentPath, topicFilter, inquiryState',
              functionalityOrigin: 'CONTROLLED_DEMO',
              testAssertions: [
                'Navigation updates URL/heading and browser back/forward restores route.',
              ],
            },
          ];

  // 8. ResponsiveRequirements (PH13.1-10).
  const rtlSupport: ResponsiveRequirementItem['rtlSupport'] =
    textDirection === 'rtl' ? 'RTL_SUPPORTED' : 'LTR_ONLY';
  const responsiveRequirements: ResponsiveRequirementItem[] = [
    {
      requirementId: makeImplId('RSP', ['mobile', archetype]),
      viewportFamily: 'MOBILE_NARROW',
      widthRangePx: '320-639',
      navigationAdaptation: 'Single-column stacked or compact wrapped nav with >=44px tap targets.',
      gridAdaptation: 'Single column flow; no horizontal document overflow.',
      typographyAdjustment: 'Readable 16px body size with bounded heading clamp.',
      contentPriority: 'Primary task and headline visible first above secondary metadata.',
      tableChartAdaptation: 'Data tables wrapped inside horizontal scroll container with caption.',
      overflowStrategy: 'Zero body scrollWidth > innerWidth overflow.',
      touchTargetPolicy: 'Minimum 44x44 CSS px recommended (>=24x24 WCAG 2.2 AA 2.5.8 floor).',
      rtlSupport,
      zoomReflowPolicy:
        'Logical CSS properties (inline-start/end) reflow cleanly at 200%-400% zoom.',
    },
    {
      requirementId: makeImplId('RSP', ['tablet', archetype]),
      viewportFamily: 'TABLET',
      widthRangePx: '640-1023',
      navigationAdaptation: 'Inline horizontal nav bar wrapping gracefully when narrow.',
      gridAdaptation: 'Two-column grid where content density supports pairing.',
      typographyAdjustment: 'Balanced reading measure capped near 65ch for editorial prose.',
      contentPriority: 'Keep primary filters and summary metrics visible without crowding.',
      tableChartAdaptation: 'Scrollable table wrapper preserves legible column widths.',
      overflowStrategy: 'Prevent clipped controls and fixed-width containers.',
      touchTargetPolicy: 'Consistent >=36-44px hit areas across controls.',
      rtlSupport,
      zoomReflowPolicy: 'Preserve task completion with flexible min-width: 0 grid children.',
    },
    {
      requirementId: makeImplId('RSP', ['desktop', archetype]),
      viewportFamily: 'DESKTOP',
      widthRangePx: '1024-1440',
      navigationAdaptation:
        archetype === 'OPERATIONAL_DASHBOARD' || archetype === 'DOCUMENTATION_SITE'
          ? 'Persistent side or compact top rail maximizing working area.'
          : 'Restrained editorial top navigation bar with clear masthead.',
      gridAdaptation:
        densityMode === 'COMPACT'
          ? 'Dense multi-column metric and table workspace.'
          : 'Measured reading-led max-width container with calm rhythm.',
      typographyAdjustment: 'Scale hierarchy via semantic CSS custom properties.',
      contentPriority: 'Full primary task hierarchy visible with minimal scroll.',
      tableChartAdaptation: 'Full multi-column sortable ledger with tabular numerals.',
      overflowStrategy: 'Bounded main container preventing unreadable ultra-wide lines.',
      touchTargetPolicy: 'Keyboard-first focus indicators plus comfortable pointer sizing.',
      rtlSupport,
      zoomReflowPolicy: 'CSS custom property scales adapt cleanly under browser zoom.',
    },
  ];

  // 9. TestingRequirements (PH13.1-11).
  const reqIds = dedupeStrings(
    input.productSpecification.functionalRequirements.items.map((f) => f.id),
  );
  const baseReqIds = reqIds.length > 0 ? reqIds.slice(0, 8) : ['REQ-CORE-01'];
  const testingRequirements: TestingRequirementItem[] = [
    {
      testReqId: makeImplId('TST', ['build']),
      layer: 'BUILD',
      relatedRequirementIds: baseReqIds,
      verificationMethod: 'Run esbuild bundle on actual generated source tree.',
      expectedOutcome: 'Exit code 0 with zero missing imports.',
      automated: true,
      manualReviewRequired: false,
      status: 'PLANNED',
    },
    {
      testReqId: makeImplId('TST', ['tsc']),
      layer: 'TYPECHECK',
      relatedRequirementIds: baseReqIds,
      verificationMethod: 'Run tsc --noEmit against generated tsconfig.json.',
      expectedOutcome: 'Zero TypeScript diagnostics without ts-ignore.',
      automated: true,
      manualReviewRequired: false,
      status: 'PLANNED',
    },
    {
      testReqId: makeImplId('TST', ['routes']),
      layer: 'ROUTE',
      relatedRequirementIds: baseReqIds,
      verificationMethod:
        'Playwright loads initial route, navigates links, checks back/forward and not-found.',
      expectedOutcome: 'Every planned route renders expected heading without console errors.',
      automated: true,
      manualReviewRequired: false,
      status: 'PLANNED',
    },
    {
      testReqId: makeImplId('TST', ['interactions']),
      layer: 'INTERACTION_STATE',
      relatedRequirementIds: baseReqIds,
      verificationMethod:
        'Exercise search/filter/sort, dialogs, wizard validation, pending, failure, and retry.',
      expectedOutcome: 'Visible DOM state changes match intended outcomes.',
      automated: true,
      manualReviewRequired: false,
      status: 'PLANNED',
    },
    {
      testReqId: makeImplId('TST', ['recovery']),
      layer: 'FAILURE_RECOVERY',
      relatedRequirementIds: baseReqIds,
      verificationMethod:
        'Trigger deterministic failure mode and verify retry recovery without data loss.',
      expectedOutcome: 'Recoverable alert shown and retry succeeds.',
      automated: true,
      manualReviewRequired: false,
      status: 'PLANNED',
    },
    {
      testReqId: makeImplId('TST', ['a11y']),
      layer: 'ACCESSIBILITY',
      relatedRequirementIds: baseReqIds,
      verificationMethod: 'Run @axe-core/playwright across routes and open dialog/error states.',
      expectedOutcome:
        'Zero critical automated violations; manual review stays MANUAL_REVIEW_PENDING.',
      automated: true,
      manualReviewRequired: true,
      status: 'UNRESOLVED_EVIDENCE',
    },
    {
      testReqId: makeImplId('TST', ['responsive']),
      layer: 'RESPONSIVE',
      relatedRequirementIds: baseReqIds,
      verificationMethod: 'Measure scrollWidth <= innerWidth at 375x812 and 1280x800.',
      expectedOutcome: 'No horizontal overflow or hidden primary controls.',
      automated: true,
      manualReviewRequired: false,
      status: 'PLANNED',
    },
    {
      testReqId: makeImplId('TST', ['tokens']),
      layer: 'DESIGN_SYSTEM_CONSISTENCY',
      relatedRequirementIds: baseReqIds,
      verificationMethod:
        'Run @uiforge/tokens validateProjectConsistency and check computed CSS vars.',
      expectedOutcome: 'Generated CSS consumes semantic tokens without unauthorized drift.',
      automated: true,
      manualReviewRequired: false,
      status: 'PLANNED',
    },
    {
      testReqId: makeImplId('TST', ['visual']),
      layer: 'VISUAL_REVIEW',
      relatedRequirementIds: baseReqIds,
      verificationMethod: 'Capture PNG screenshots bound to sourceRevisionHash and route.',
      expectedOutcome: 'Reviewable desktop/mobile visual evidence recorded.',
      automated: false,
      manualReviewRequired: true,
      status: 'UNRESOLVED_EVIDENCE',
    },
  ];
  if (input.projectMode === 'BROWNFIELD') {
    testingRequirements.push({
      testReqId: makeImplId('TST', ['protected']),
      layer: 'PROTECTED_BEHAVIOR',
      relatedRequirementIds: baseReqIds,
      verificationMethod:
        'Verify existing business-logic functions and untouched routes remain unchanged.',
      expectedOutcome: 'Before/after characterization tests pass with zero unauthorized edits.',
      automated: true,
      manualReviewRequired: false,
      status: 'PLANNED',
    });
  }

  // 10. FileChangePlan (PH13.1-12).
  const operations: FileChangeOperation[] = [];
  const seenOpPaths = new Set<string>();

  const pushOp = (op: FileChangeOperation): void => {
    const key = op.relativePath.toLowerCase();
    if (seenOpPaths.has(key)) {
      blockingIssues.push(
        `Duplicate conflicting FileChangePlan operation rejected: '${op.relativePath}'.`,
      );
      return;
    }
    seenOpPaths.add(key);
    operations.push(op);
  };

  if (input.projectMode === 'GREENFIELD' && archetype !== 'UNSUPPORTED_STACK') {
    const greenfieldFiles: Array<{
      path: string;
      purpose: string;
      risk: FileChangeOperation['risk'];
    }> = [
      {
        path: 'package.json',
        purpose: 'Minimal runnable package manifest using pinned React 19/esbuild.',
        risk: 'LOW',
      },
      {
        path: 'tsconfig.json',
        purpose: 'Strict TypeScript compiler configuration for React 19 JSX.',
        risk: 'LOW',
      },
      {
        path: 'index.html',
        purpose: 'Semantic HTML entry with dir/lang metadata and root container.',
        risk: 'LOW',
      },
      {
        path: 'src/styles/tokens.css',
        purpose: 'Design token custom properties bound to Phase 09 export or fallback.',
        risk: 'LOW',
      },
      {
        path: 'src/styles/themes.css',
        purpose: 'Authorized light/dark theme override custom properties.',
        risk: 'LOW',
      },
      {
        path: 'src/styles/app.css',
        purpose: 'Logical-property responsive stylesheet consuming semantic CSS variables.',
        risk: 'LOW',
      },
      {
        path: 'src/data/demo-data.ts',
        purpose: 'Explicit SYNTHETIC_DEMO fixtures separated from real persistence.',
        risk: 'LOW',
      },
      {
        path: 'src/router.tsx',
        purpose: 'History API SPA router supporting parameterized routes and not-found.',
        risk: 'MEDIUM',
      },
      {
        path: 'src/components/AppShell.tsx',
        purpose: 'Shared semantic navigation shell with skip link and theme/motion attributes.',
        risk: 'LOW',
      },
      {
        path: 'src/components/Features.tsx',
        purpose: 'Archetype-specific reusable interactive components.',
        risk: 'MEDIUM',
      },
      {
        path: 'src/App.tsx',
        purpose: 'Root application wiring router, layouts, and page routes.',
        risk: 'LOW',
      },
      {
        path: 'src/main.tsx',
        purpose: 'React 19 createRoot browser bootstrap entry.',
        risk: 'LOW',
      },
      {
        path: 'tests/app.test.ts',
        purpose: 'Executable sanity checks for routes and demo data invariants.',
        risk: 'LOW',
      },
      {
        path: 'scripts/check.mjs',
        purpose: 'Standalone zero-dependency Node verification script wired to npm test.',
        risk: 'LOW',
      },
      {
        path: 'README.md',
        purpose: 'Run instructions, synthetic-demo disclosure, and limitations.',
        risk: 'LOW',
      },
    ];
    for (const f of greenfieldFiles) {
      pushOp({
        operationId: makeImplId('FOP', [input.projectIdentity, f.path, 'CREATE']),
        relativePath: assertSafeImplPath(f.path),
        operation: 'CREATE',
        changePurpose: f.purpose,
        relatedRequirementIds: baseReqIds,
        relatedComponentIds: componentsToCreate.slice(0, 2).map((c) => c.componentId),
        relatedRouteIds: requiredRoutes.slice(0, 2).map((r) => r.routeId),
        expectedSideEffects: ['Creates new greenfield project source file.'],
        risk: f.risk,
        dependsOnOperationIds: [],
        validationMethod: 'esbuild bundle + tsc --noEmit + Playwright Chromium verification',
        rollbackImplication: 'Remove created file via WAL rollback if not subsequently edited.',
        protectedFile: isProtectedPath(f.path),
        requiresExplicitApproval: false,
      });
    }
  } else if (input.projectMode === 'BROWNFIELD') {
    const fileMap = new Map((input.brownfieldFiles ?? []).map((bf) => [bf.relativePath, bf]));
    for (const chg of input.requestedBrownfieldChanges ?? []) {
      let safePath: string;
      try {
        safePath = assertSafeImplPath(chg.relativePath);
      } catch (err) {
        blockingIssues.push((err as Error).message);
        continue;
      }
      const existing = fileMap.get(safePath);
      const protectedFile =
        isProtectedPath(safePath) ||
        Boolean(existing?.protectedBusinessLogic) ||
        Boolean(existing?.uncommittedUserModified) ||
        Boolean(chg.modifiesBusinessLogic);

      if (protectedFile) {
        blockingIssues.push(
          `Protected or user-modified file cannot be modified without explicit override: '${safePath}'.`,
        );
        pendingApprovals.push(
          `Explicit authorization required to modify protected file '${safePath}'.`,
        );
      }

      if (existing) {
        pushOp({
          operationId: makeImplId('FOP', [input.projectIdentity, safePath, existing.sha256Hash]),
          relativePath: safePath,
          operation: 'MODIFY',
          existingFileIdentity: safePath,
          expectedBaseHash: existing.sha256Hash,
          changePurpose: chg.changePurpose,
          relatedRequirementIds: baseReqIds,
          relatedComponentIds: chg.componentId ? [chg.componentId] : [],
          relatedRouteIds: requiredRoutes.slice(0, 1).map((r) => r.routeId),
          expectedSideEffects: ['Scoped unified-diff patch preserving unrelated lines.'],
          risk: protectedFile || chg.breakingApiChange ? 'CRITICAL' : 'MEDIUM',
          dependsOnOperationIds: [],
          validationMethod: 'Before/after hash check, build, typecheck, and regression test',
          rollbackImplication:
            'Restore byte-exact pre-image from .uiforge/wal/ if unmodified post-apply.',
          protectedFile,
          requiresExplicitApproval: protectedFile || Boolean(chg.breakingApiChange),
        });
      } else {
        pushOp({
          operationId: makeImplId('FOP', [input.projectIdentity, safePath, 'CREATE']),
          relativePath: safePath,
          operation: 'CREATE',
          changePurpose: chg.changePurpose,
          relatedRequirementIds: baseReqIds,
          relatedComponentIds: chg.componentId ? [chg.componentId] : [],
          relatedRouteIds: requiredRoutes.slice(0, 1).map((r) => r.routeId),
          expectedSideEffects: ['Adds new file within authorized brownfield scope.'],
          risk: protectedFile ? 'HIGH' : 'LOW',
          dependsOnOperationIds: [],
          validationMethod: 'Build, typecheck, and manifest reconciliation',
          rollbackImplication: 'Unlink newly created file if not edited post-apply.',
          protectedFile,
          requiresExplicitApproval: protectedFile,
        });
      }
    }
  }

  let createCount = 0;
  let modifyCount = 0;
  let renameCount = 0;
  let deleteCount = 0;
  let noChangeCount = 0;
  let protectedTouches = 0;
  for (const op of operations) {
    if (op.operation === 'CREATE') createCount++;
    else if (op.operation === 'MODIFY') modifyCount++;
    else if (op.operation === 'RENAME') renameCount++;
    else if (op.operation === 'DELETE') deleteCount++;
    else noChangeCount++;
    if (op.protectedFile) protectedTouches++;
  }

  const fcpPartial = {
    $schema: 'https://schemas.uiforge.dev/v1/implementation-file-change-plan.json' as const,
    contractVersion: '1.0.0' as const,
    planId: makeImplId('FCP', [
      input.projectIdentity,
      input.expectedBaseRevision,
      operations.length,
    ]),
    expectedBaseRevision: input.expectedBaseRevision,
    authorizedWriteScope: operations.map((o) => o.relativePath),
    operations,
    summary: {
      createCount,
      modifyCount,
      renameCount,
      deleteCount,
      noChangeCount,
      protectedTouches,
    },
  };
  const fileChangePlan: FileChangePlan = {
    ...fcpPartial,
    integrityHash: sha256(canonicalJson(fcpPartial)),
  };

  const decisionNotes: PlanDecisionNote[] = [
    {
      decisionId: 'DEC-ARCH',
      area: 'targetArchitecture',
      context: `Mode=${input.projectMode}, requested=${input.requestedFramework ?? 'auto'}, detected=${detectedFrameworkId}`,
      rationale:
        input.projectMode === 'BROWNFIELD'
          ? 'Preserves existing project architecture and routing rather than scaffolding a replacement.'
          : `Selects smallest runnable architecture (${archetype}) matching confirmed posture and pinned repo tooling.`,
      evidence: [`framework=${targetFrameworkId}`, `capability=${capabilities.overallStatus}`],
      affectedRequirementIds: baseReqIds,
      constraints:
        input.designDecision?.constraintsAndAssumptions.hardConstraints.slice(0, 6) ?? [],
      alternativesConsidered: [
        input.projectMode === 'BROWNFIELD'
          ? 'Full framework rewrite (rejected without explicit migration approval)'
          : 'Next.js SSR scaffold (deferred — runtime CLI not provisioned in repo)',
      ],
      uncertainty: capabilities.runtimeVerificationPending ? 'MEDIUM' : 'LOW',
      approvalRequired: migrationProposed,
      expectedValidation: 'Build, typecheck, and Chromium route verification.',
    },
    {
      decisionId: 'DEC-TOKENS',
      area: 'designSystemMapping',
      context: `Mapped ${designSystemMapping.length} semantic roles (theme=${themeMode}, motion=${motionMode}, dir=${textDirection})`,
      rationale:
        input.projectMode === 'BROWNFIELD'
          ? 'Prioritizes existing project CSS custom properties before introducing aliases.'
          : 'Binds generated styles to semantic CSS variables from Phase 09 export graph (or explicit fallback).',
      evidence: [
        input.designSystemExport
          ? `phase09Graph=${input.designSystemExport.graph.canonicalGraphHash.slice(0, 12)}`
          : 'fallback-semantic-roles',
      ],
      affectedRequirementIds: baseReqIds,
      constraints: [
        motionMode === 'ZERO_MOTION' ? 'zero-motion enforced' : 'prefers-reduced-motion honored',
      ],
      alternativesConsidered: ['Hardcoded inline styles (rejected — violates consistency gates)'],
      uncertainty: input.designSystemExport ? 'LOW' : 'MEDIUM',
      approvalRequired: false,
      expectedValidation: 'validateProjectConsistency + computed browser variable inspection.',
    },
  ];

  const status: ImplementationPlan['status'] =
    blockingIssues.length > 0
      ? 'PLAN_BLOCKED'
      : pendingApprovals.length > 0
        ? 'AWAITING_APPROVAL'
        : input.allowArchitecturalPreview
          ? 'PREVIEW_ONLY'
          : 'PLAN_READY';

  const partialPlan = {
    $schema: 'https://schemas.uiforge.dev/v1/implementation-plan.json' as const,
    contractVersion: '1.0.0' as const,
    planId: makeImplId('IPL', [
      input.projectIdentity,
      input.projectMode,
      input.productSpecificationHash,
      input.expectedBaseRevision,
      archetype,
      textDirection,
      themeMode,
      motionMode,
      densityMode,
    ]),
    planRevision: input.productSpecification.revision,
    engineVersion: IMPLEMENTATION_ENGINE_VERSION,
    projectIdentity: input.projectIdentity,
    projectMode: input.projectMode,
    status,
    expectedBaseRevision: input.expectedBaseRevision,
    upstreamProvenance: {
      productSpecificationHash: input.productSpecificationHash,
      productSpecificationRevision: input.productSpecification.revision,
      projectAnalysisHash: input.projectAnalysisHash,
      projectAnalysisStatus: analysis?.status ?? 'NONE',
      designDecisionId: input.designDecision?.decisionId,
      designDecisionHash: input.designDecision?.decisionHash,
      designDecisionOutcome: input.designDecision?.outcome,
      designSystemHash: input.designSystemExport?.graph.canonicalGraphHash,
      componentCompositionHash: input.compositionRecord?.provenance.registryHash,
      uxArchitectureHash: input.uxArchitecture?.architectureHash,
      phase05EvidenceRefs: dedupeStrings(input.phase05EvidenceRefs ?? []),
      agentNeutral: true as const,
    },
    existingArchitecture: {
      baselineKind:
        input.projectMode === 'GREENFIELD'
          ? 'VERIFIED_NEW_PROJECT'
          : analysis
            ? 'EXISTING_PROJECT'
            : 'UNKNOWN_UNVERIFIED',
      framework:
        analysis?.projectIdentity.framework.name ??
        (input.projectMode === 'GREENFIELD' ? 'none (new project)' : 'unknown'),
      frameworkVersion: analysis?.projectIdentity.framework.version,
      language: analysis?.projectIdentity.language.primary ?? 'TypeScript',
      routingMechanism:
        analysis?.architecture.routes[0]?.routerType ??
        (input.projectMode === 'GREENFIELD' ? 'history-api-spa' : 'unknown'),
      packageManager: analysis?.projectIdentity.packageManager.name ?? 'pnpm',
      stylingArchitecture: analysis?.architecture.styling.primaryEngine ?? 'css-custom-properties',
      designSystemArtifacts: analysis?.architecture.styling.tokenFiles ?? [],
      componentOrganization:
        analysis && analysis.architecture.components.length > 0
          ? `${analysis.architecture.components.length} existing component(s)`
          : 'src/components',
      existingUiLibraries: analysis?.architecture.styling.detectedDesignSystems ?? [],
      stateManagement: 'react-local-state',
      dataFetching:
        input.projectMode === 'BROWNFIELD' ? 'preserve-existing' : 'synthetic-demo-local',
      businessLogicBoundaries: (input.brownfieldFiles ?? [])
        .filter((f) => f.protectedBusinessLogic)
        .map((f) => f.relativePath),
      authDependencies: Object.keys(analysis?.dependencies.direct ?? {}).filter((d) =>
        /auth|jwt|oauth|session|clerk|next-auth/i.test(d),
      ),
      testingInfrastructure: analysis?.dependencies.tools.testFrameworks ?? ['vitest'],
      buildProcess: analysis?.dependencies.tools.buildTools.join(', ') || 'esbuild + tsc',
      environmentConstraints: [
        'Offline-friendly pinned workspace tooling; zero silent npm installs.',
      ],
      projectInstructions: ['GEMINI.md', 'AGENTS.md'],
      accessibilityConventions: [
        'WCAG 2.2 AA target (manual review remains MANUAL_REVIEW_PENDING).',
      ],
      existingRoutes: analysis?.architecture.routes.map((r) => r.routePath) ?? [],
      existingComponents: analysis?.architecture.components.map((c) => c.name) ?? [],
      facts: existingFacts,
    },
    targetArchitecture: {
      frameworkId: targetFrameworkId,
      capabilities,
      archetype,
      visualDirectionId,
      densityMode,
      textDirection,
      themeMode,
      motionMode,
      contentVolume,
      routingStrategy:
        input.projectMode === 'BROWNFIELD'
          ? 'Preserve existing project routing contract without replacement.'
          : 'History API SPA routing with parameterized routes, aria-current, and not-found fallback.',
      stylingStrategy:
        input.projectMode === 'BROWNFIELD'
          ? 'Reuse existing CSS custom properties and minimal scoped diffs.'
          : 'Semantic CSS custom properties derived from Phase 09 export graph with logical RTL properties.',
      stateStrategy: 'Explicit local React state machines; zero premature global state library.',
      preservationRequired: input.projectMode === 'BROWNFIELD',
      migrationProposed,
      migrationProposal: migrationProposed
        ? `Proposed migration from ${detectedFrameworkId} to ${input.requestedFramework}; requires separate approval and is NOT auto-executed.`
        : undefined,
      rationale:
        input.projectMode === 'BROWNFIELD'
          ? 'Smallest coherent change preserving existing architecture, routes, tokens, and business logic.'
          : `Tailored ${archetype} architecture honoring ${visualDirectionId} direction, ${densityMode.toLowerCase()} density, ${themeMode} theme, ${textDirection.toUpperCase()} layout, and ${motionMode} motion policy.`,
    },
    requiredRoutes,
    componentsToCreate,
    componentsToReuse,
    componentsToModify,
    dependencies,
    designSystemMapping,
    interactionRequirements,
    responsiveRequirements,
    testingRequirements,
    fileChangePlan,
    decisionNotes,
    blockingIssues: dedupeStrings(blockingIssues),
    warnings: dedupeStrings(warnings),
    pendingApprovals: dedupeStrings(pendingApprovals),
    integrityNote:
      'planHash is a SHA-256 tamper-evidence checksum only; it does not prove human authentication or grant write permission.',
  };

  const fullPlan = ImplementationPlanSchema.parse({
    ...partialPlan,
    planHash: sha256(canonicalJson(partialPlan)),
  });

  return deepFreeze(fullPlan);
}
