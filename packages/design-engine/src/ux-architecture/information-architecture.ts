import type {
  UxEvidenceRef,
  UxIaDestination,
  UxIaIssue,
  UxIaModel,
  UxInformationArchitecture,
} from '@uiforge/contracts';
import { PHASE05_EVIDENCE } from '../design-context/shared.js';
import type { NormalizedUxContext } from './types.js';

function selectIaModel(ctx: NormalizedUxContext): {
  model: UxIaModel;
  rationale: string;
  alternatives: Array<{ model: UxIaModel; tradeoff: string }>;
} {
  switch (ctx.posture) {
    case 'EDITORIAL_READING':
      return {
        model: 'TOPIC_ORIENTED',
        rationale:
          'Editorial publications prioritize topics, reading archives, and story discovery over transactional entity CRUD.',
        alternatives: [
          { model: 'HIERARCHICAL', tradeoff: 'Rigid trees obscure cross-topic editorial essays.' },
          { model: 'TASK_ORIENTED', tradeoff: 'Over-emphasizes actions rather than reading flow.' },
        ],
      };
    case 'DOCUMENTATION_REFERENCE':
      return {
        model: 'HIERARCHICAL',
        rationale:
          'Technical documentation maps cleanly to conceptual hierarchy (Quick Start, Guides, API Reference) with stable deep links.',
        alternatives: [
          { model: 'TOPIC_ORIENTED', tradeoff: 'Can blur progressive learning order.' },
        ],
      };
    case 'OPERATIONAL_CONSOLE':
      return {
        model: 'TASK_ORIENTED',
        rationale:
          'Operational consoles organize around monitoring, actionable exceptions, and high-frequency workflows instead of marketing sections.',
        alternatives: [
          { model: 'OBJECT_ORIENTED', tradeoff: 'Useful secondary pivot for entity drill-downs.' },
          { model: 'HIERARCHICAL', tradeoff: 'Adds extra clicks before critical alerts.' },
        ],
      };
    case 'ADMIN_GOVERNANCE':
      return {
        model: 'OBJECT_ORIENTED',
        rationale:
          'Administrative interfaces center on managed entities (users, roles, policies, audit logs) with scoped workflows and permissions.',
        alternatives: [
          { model: 'TASK_ORIENTED', tradeoff: 'Strong complement for approval queues.' },
        ],
      };
    case 'CONSUMER_EXPLORATION':
      return {
        model: 'HYBRID',
        rationale:
          'Catalogue and consumer discovery combine hierarchical categories with object details and task-driven purchase/save flows.',
        alternatives: [
          {
            model: 'HIERARCHICAL',
            tradeoff: 'Misses cross-category browsing and recommendations.',
          },
        ],
      };
    case 'TRANSACTIONAL_WORKFLOW':
    case 'AUTHENTICATION_SECURITY':
      return {
        model: 'SEQUENTIAL',
        rationale:
          'High-focus transactional and authentication flows guide users step by step with minimal lateral distraction.',
        alternatives: [
          {
            model: 'TASK_ORIENTED',
            tradeoff: 'Acceptable once returning users unlock account dashboards.',
          },
        ],
      };
    case 'LEARNING_FLOW':
      return {
        model: 'HYBRID',
        rationale:
          'Learning platforms pair sequential lesson progression with topic-based reference lookup.',
        alternatives: [
          {
            model: 'SEQUENTIAL',
            tradeoff: 'Limits learners revisiting specific topics out of order.',
          },
        ],
      };
    case 'MARKETING_CONVERSION':
    default:
      return {
        model: 'AUDIENCE_ORIENTED',
        rationale:
          'Marketing sites structure value, proof, and conversion paths around visitor evaluation goals.',
        alternatives: [
          {
            model: 'TASK_ORIENTED',
            tradeoff: 'Better suited to logged-in product consoles than discovery pages.',
          },
        ],
      };
  }
}

function classifyRoute(route: string, purpose: string): UxIaDestination['contentClassification'] {
  const combined = `${route} ${purpose}`.toLowerCase();
  if (/setting|preference|account|security|billing/.test(combined)) return 'WORKSPACE_SETTINGS';
  if (/checkout|pay|submit|intake|book|schedule|login|register|reset/.test(combined)) {
    return 'TRANSACTIONAL';
  }
  if (/docs|reference|guide|help|support|faq/.test(combined)) return 'REFERENCE';
  if (/archive|history|audit/.test(combined)) return 'ARCHIVE';
  if (/\/:|\{id\}|detail|view|article\//.test(combined)) return 'ENTITY_DETAIL';
  if (
    /list|catalog|table|orders|users|items|patients|tickets|courses|transactions/.test(combined)
  ) {
    return 'ENTITY_COLLECTION';
  }
  return 'CORE_TASK';
}

function slug(s: string): string {
  return (
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'item'
  );
}

function normalizeRouteKey(route: string): string {
  const clean = route
    .trim()
    .toLowerCase()
    .replace(/\/{2,}/g, '/');
  if (clean === '/' || clean === '') return '/';
  return clean.replace(/\/+$/, '') || '/';
}

function routeDepth(route: string): number {
  const clean = route.split('?')[0]?.split('#')[0] ?? '/';
  if (clean === '/' || clean === '') return 0;
  return clean.split('/').filter(Boolean).length;
}

/**
 * Validates IA graph integrity: duplicate routes, duplicate categories, orphaned required pages,
 * circular parentId hierarchies, dead ends, unclear ownership, conflicting destinations, and
 * excessive depth relative to task complexity (never an arbitrary universal depth limit).
 */
export function validateInformationArchitecture(
  destinations: ReadonlyArray<UxIaDestination>,
  ctx: NormalizedUxContext,
): UxIaIssue[] {
  const issues: UxIaIssue[] = [];
  const byId = new Map(destinations.map((d) => [d.id, d]));
  const byRoute = new Map<string, string[]>();
  const byTitle = new Map<string, string[]>();

  for (const d of destinations) {
    const rKey = normalizeRouteKey(d.route);
    byRoute.set(rKey, [...(byRoute.get(rKey) ?? []), d.id]);
    const tKey = `${d.groupId}:${d.title.trim().toLowerCase()}`;
    byTitle.set(tKey, [...(byTitle.get(tKey) ?? []), d.id]);
    if (!d.ownerArea || d.ownerArea.trim().length === 0) {
      issues.push({
        code: 'IA-UNCLEAR-OWNERSHIP',
        severity: 'WARNING',
        message: `Destination '${d.id}' lacks clear content ownership area.`,
        affectedIds: [d.id],
        remediation: 'Assign an explicit product area/owner responsible for this destination.',
      });
    }
    if (d.parentId && !byId.has(d.parentId)) {
      issues.push({
        code: 'IA-MISSING-PARENT',
        severity: 'ERROR',
        message: `Destination '${d.id}' references missing parentId '${d.parentId}'.`,
        affectedIds: [d.id, d.parentId],
        remediation:
          'Attach the destination to an existing parent node or promote it to root level.',
      });
    }
  }

  for (const [route, ids] of byRoute.entries()) {
    if (ids.length > 1) {
      issues.push({
        code: 'IA-DUPLICATE-ROUTE',
        severity: 'ERROR',
        message: `Duplicate/conflicting route '${route}' assigned to multiple destinations: ${ids.join(', ')}.`,
        affectedIds: ids,
        remediation: 'Consolidate duplicate routes or assign distinct unambiguous paths.',
      });
    }
  }

  for (const [key, ids] of byTitle.entries()) {
    if (ids.length > 1) {
      issues.push({
        code: 'IA-DUPLICATE-CATEGORY',
        severity: 'WARNING',
        message: `Duplicate destination title in same group (${key}): ${ids.join(', ')}.`,
        affectedIds: ids,
        remediation: 'Disambiguate sibling labels so users can distinguish destinations cleanly.',
      });
    }
  }

  // Circular parent hierarchy detection (bounded walk)
  for (const d of destinations) {
    const visited = new Set<string>([d.id]);
    let cur = d.parentId;
    let steps = 0;
    while (cur && steps <= destinations.length + 2) {
      if (visited.has(cur)) {
        issues.push({
          code: 'IA-CIRCULAR-HIERARCHY',
          severity: 'ERROR',
          message: `Circular parentId hierarchy detected involving '${d.id}' and '${cur}'.`,
          affectedIds: [...visited],
          remediation: 'Break the parent cycle so the IA graph remains a valid DAG/tree.',
        });
        break;
      }
      visited.add(cur);
      cur = byId.get(cur)?.parentId;
      steps++;
    }
  }

  // Reachability of required destinations from entry/root primary nodes via parent->child + crossLinks
  const incoming = new Map<string, Set<string>>();
  const outgoing = new Map<string, Set<string>>();
  for (const d of destinations) {
    incoming.set(d.id, incoming.get(d.id) ?? new Set());
    outgoing.set(d.id, outgoing.get(d.id) ?? new Set());
  }
  for (const d of destinations) {
    if (d.parentId && byId.has(d.parentId)) {
      outgoing.get(d.parentId)?.add(d.id);
      incoming.get(d.id)?.add(d.parentId);
    }
    for (const target of d.crossLinks) {
      if (byId.has(target) && target !== d.id) {
        outgoing.get(d.id)?.add(target);
        incoming.get(target)?.add(d.id);
      }
    }
  }

  const roots = destinations.filter((d) => !d.parentId && (d.tier === 'PRIMARY' || d.depth === 0));
  const reachable = new Set<string>();
  const queue = roots.map((r) => r.id);
  for (const q of queue) reachable.add(q);
  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const next of outgoing.get(cur) ?? []) {
      if (!reachable.has(next)) {
        reachable.add(next);
        queue.push(next);
      }
    }
  }

  for (const d of destinations) {
    if (d.required && !reachable.has(d.id)) {
      issues.push({
        code: 'IA-ORPHANED-REQUIRED-PAGE',
        severity: 'ERROR',
        message: `Required destination '${d.id}' (${d.route}) is unreachable from primary root navigation.`,
        affectedIds: [d.id],
        remediation:
          'Connect this required page from a primary area, parent node, or workflow link.',
      });
    }
    const outCount = outgoing.get(d.id)?.size ?? 0;
    const isTerminalAllowed =
      d.contentClassification === 'ARCHIVE' ||
      d.contentClassification === 'UNAVAILABLE' ||
      d.contentClassification === 'TRANSACTIONAL' ||
      destinations.length <= 1;
    if (outCount === 0 && !d.parentId && !isTerminalAllowed && destinations.length > 2) {
      issues.push({
        code: 'IA-DEAD-END-DESTINATION',
        severity: 'WARNING',
        message: `Destination '${d.id}' (${d.route}) has no parent, child, or cross-link onward navigation.`,
        affectedIds: [d.id],
        remediation: 'Provide return, related, or contextual links so users do not hit a dead end.',
      });
    }
  }

  // Context-sensitive depth check (never an arbitrary universal max depth!)
  const maxObserved = destinations.reduce((m, d) => Math.max(m, d.depth), 0);
  const expectedComplexityDepth =
    ctx.posture === 'DOCUMENTATION_REFERENCE' || ctx.posture === 'ADMIN_GOVERNANCE'
      ? 5
      : ctx.posture === 'MARKETING_CONVERSION' || ctx.posture === 'AUTHENTICATION_SECURITY'
        ? 2
        : 4;
  if (maxObserved > expectedComplexityDepth) {
    issues.push({
      code: 'IA-EXCESSIVE-DEPTH-FOR-CONTEXT',
      severity: 'WARNING',
      message: `Observed IA depth (${maxObserved}) exceeds typical complexity envelope (${expectedComplexityDepth}) for posture '${ctx.posture}'.`,
      affectedIds: destinations.filter((d) => d.depth > expectedComplexityDepth).map((d) => d.id),
      remediation:
        'Flatten unnecessary intermediate levels or justify the deep hierarchy by explicit taxonomy/compliance needs.',
    });
  }

  return issues;
}

export function buildInformationArchitecture(ctx: NormalizedUxContext): UxInformationArchitecture {
  const selection = selectIaModel(ctx);
  const bfMap = new Map(ctx.brownfieldRoutes.map((r) => [r.path, r.disposition]));

  let destinations: UxIaDestination[];
  if (ctx.explicitFlags.overrideDestinations && ctx.explicitFlags.overrideDestinations.length > 0) {
    destinations = ctx.explicitFlags.overrideDestinations.map((d) => ({
      ...d,
      crossLinks: [...d.crossLinks],
    }));
  } else {
    const pages = [...ctx.spec.requiredPages.confirmed, ...ctx.spec.requiredPages.proposed];
    const rawDest: UxIaDestination[] = [];
    if (pages.length === 0) {
      rawDest.push({
        id: 'DST-HOME',
        title: ctx.productName,
        route: '/',
        groupId: 'area-core',
        tier: 'PRIMARY',
        contentClassification: 'CORE_TASK',
        depth: 0,
        required: true,
        ownerArea: 'Core Experience',
        progressiveDisclosurePriority: 1,
        crossLinks: [],
        factStatus: 'PROPOSED',
      });
    } else {
      pages.forEach((p, idx) => {
        const route = p.route || `/${slug(p.name)}`;
        const cls = classifyRoute(route, p.purpose);
        const tier: UxIaDestination['tier'] =
          cls === 'WORKSPACE_SETTINGS' || cls === 'REFERENCE'
            ? 'UTILITY'
            : idx < 5
              ? 'PRIMARY'
              : 'SECONDARY';
        const groupId =
          cls === 'WORKSPACE_SETTINGS'
            ? 'area-settings'
            : cls === 'REFERENCE'
              ? 'area-reference'
              : cls === 'TRANSACTIONAL'
                ? 'area-workflows'
                : cls === 'ENTITY_COLLECTION' || cls === 'ENTITY_DETAIL'
                  ? 'area-workspace'
                  : 'area-core';
        rawDest.push({
          id: `DST-${String(idx + 1).padStart(2, '0')}-${slug(p.name).toUpperCase().slice(0, 12)}`,
          title: p.name,
          route,
          groupId,
          tier,
          contentClassification: cls,
          depth: routeDepth(route),
          required: p.classification === 'REQUIRED',
          ownerArea:
            groupId === 'area-settings'
              ? 'Workspace & Access'
              : groupId === 'area-reference'
                ? 'Documentation & Support'
                : groupId === 'area-workflows'
                  ? 'Core Workflows'
                  : 'Primary Product Area',
          ...(ctx.hasPermissionConstraints
            ? {
                roleVisibilityNote:
                  'Visibility depends on verified server-side role policy; client navigation hiding is presentation only.',
              }
            : {}),
          progressiveDisclosurePriority: tier === 'PRIMARY' ? 1 : tier === 'SECONDARY' ? 2 : 3,
          crossLinks: [],
          factStatus:
            p.provenanceTag === 'CONFIRMED'
              ? 'CONFIRMED'
              : p.provenanceTag === 'INFERRED'
                ? 'INFERRED'
                : 'PROPOSED',
          ...(bfMap.has(route) ? { brownfieldDisposition: bfMap.get(route) } : {}),
        });
      });

      // Establish deterministic parent/child links for nested routes & cross-links so navigation stays connected
      const rootId = rawDest[0]?.id;
      for (const d of rawDest) {
        if (d.id === rootId) continue;
        const segments = d.route.split('/').filter(Boolean);
        if (segments.length > 1) {
          const parentPath = `/${segments.slice(0, -1).join('/')}`;
          const parentMatch = rawDest.find((cand) => cand.route === parentPath && cand.id !== d.id);
          if (parentMatch) {
            d.parentId = parentMatch.id;
            continue;
          }
        }
        if (rootId && d.tier !== 'PRIMARY') {
          d.parentId = rootId;
        }
        if (rootId && !rawDest[0]!.crossLinks.includes(d.id)) {
          rawDest[0]!.crossLinks.push(d.id);
        }
      }
      if (rawDest.length > 1) {
        for (let i = 1; i < rawDest.length; i++) {
          const prev = rawDest[i - 1]!;
          const cur = rawDest[i]!;
          if (cur.crossLinks.length === 0 && prev.id !== cur.id) {
            cur.crossLinks.push(prev.id);
          }
        }
      }
    }

    // Surface preserved brownfield routes absent from the new spec so deep links aren't silently dropped
    for (const bf of ctx.brownfieldRoutes) {
      if (rawDest.some((d) => d.route === bf.path)) continue;
      rawDest.push({
        id: `DST-BF-${slug(bf.path).toUpperCase().slice(0, 14)}`,
        title: `Existing route (${bf.path})`,
        route: bf.path,
        groupId: 'area-brownfield',
        parentId: rawDest[0]?.id,
        tier: 'SECONDARY',
        contentClassification: classifyRoute(bf.path, bf.reason),
        depth: routeDepth(bf.path),
        required: bf.disposition === 'PRESERVE',
        ownerArea: 'Brownfield Compatibility',
        progressiveDisclosurePriority: 2,
        crossLinks: rawDest[0] ? [rawDest[0].id] : [],
        factStatus: 'CONFIRMED',
        brownfieldDisposition: bf.disposition,
      });
    }
    destinations = rawDest;
  }

  // Build cognitive-chunked product areas (referencing EVID-HCI-002!)
  const areaMap = new Map<string, UxIaDestination[]>();
  for (const d of destinations) {
    areaMap.set(d.groupId, [...(areaMap.get(d.groupId) ?? []), d]);
  }
  const productAreas = [...areaMap.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([id, items]) => ({
      id,
      label: items[0]?.ownerArea ?? id,
      purpose: `Groups ${items.length} destination(s) supporting ${items[0]?.ownerArea ?? id}.`,
      chunkSize: items.length,
      destinationIds: items.map((i) => i.id),
    }));

  const contentInventory = destinations.map((d) => ({
    id: `CNT-${d.id}`,
    label: d.title,
    kind: d.contentClassification,
    ownerArea: d.ownerArea,
    priority: d.required
      ? ('CRITICAL' as const)
      : d.tier === 'PRIMARY'
        ? ('HIGH' as const)
        : ('MEDIUM' as const),
    factStatus: d.factStatus,
  }));

  const issues = validateInformationArchitecture(destinations, ctx);
  const maxObservedDepth = destinations.reduce((m, d) => Math.max(m, d.depth), 0);

  const evidence: UxEvidenceRef[] = [
    {
      id: PHASE05_EVIDENCE.COGNITIVE_CHUNKING,
      guidanceClass: 'EVIDENCE_BASED_USABILITY',
      rationale:
        'Groups navigation/content areas into cognitively manageable chunks (around 3–5 peer items where feasible).',
      limitations:
        'Chunk size can exceed 5 when strong semantic familiarity or exhaustive catalogues require it.',
    },
    {
      id: 'INT-IA-COMPLEXITY-DEPTH',
      guidanceClass: 'CONTEXTUAL_RECOMMENDATION',
      rationale: `Assesses hierarchy depth (${maxObservedDepth}) relative to '${ctx.posture}' task complexity rather than a universal depth limit.`,
    },
  ];

  return {
    selectedModel: selection.model,
    modelRationale: selection.rationale,
    alternativeModels: selection.alternatives,
    productAreas,
    contentInventory,
    destinations,
    maxObservedDepth,
    depthAssessment:
      maxObservedDepth <= 3
        ? `Observed max depth ${maxObservedDepth} keeps core tasks quickly discoverable for '${ctx.posture}'.`
        : `Observed max depth ${maxObservedDepth} relies on breadcrumbs/sub-navigation to preserve orientation.`,
    issues,
    roleVisibilityDisclaimer:
      'Role-sensitive IA visibility controls presentation only; actual authorization MUST be enforced server-side.',
    evidence,
  };
}
