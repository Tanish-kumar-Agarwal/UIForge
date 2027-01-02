import type {
  UxIaIssue,
  UxInformationArchitecture,
  UxJourneyEdge,
  UxJourneyNode,
  UxUserJourney,
} from '@uiforge/contracts';
import { PHASE05_EVIDENCE } from '../design-context/shared.js';
import type { NormalizedUxContext } from './types.js';

/**
 * Validates a bounded user-journey graph:
 * - unreachable completion (BFS from ENTRY nodes)
 * - dead ends (non-terminal nodes with zero outgoing edges)
 * - invalid edge references
 * - unbounded loops (cycles lacking an intentional flag or exit path to COMPLETION/CANCELLED)
 * - missing destructive confirmation on irreversible HIGH/CRITICAL nodes
 * - missing recovery on ASYNC_PROCESSING / EXTERNAL_DEPENDENCY / HIGH-risk steps
 * - unverified external backend steps
 */
export function validateJourneyGraph(
  nodes: ReadonlyArray<UxJourneyNode>,
  edges: ReadonlyArray<UxJourneyEdge>,
  journeyId: string,
): { completionReachable: boolean; issues: UxIaIssue[] } {
  const issues: UxIaIssue[] = [];
  const byId = new Map(nodes.map((n) => [n.stepId, n]));
  const adj = new Map<string, UxJourneyEdge[]>();
  for (const n of nodes) adj.set(n.stepId, []);

  for (const e of edges) {
    if (!byId.has(e.fromStepId) || !byId.has(e.toStepId)) {
      issues.push({
        code: 'JRN-INVALID-TRANSITION',
        severity: 'ERROR',
        message: `Journey '${journeyId}' edge '${e.fromStepId}' -> '${e.toStepId}' references missing step.`,
        affectedIds: [e.fromStepId, e.toStepId],
        remediation: 'Fix edge endpoints so every transition targets valid journey steps.',
      });
      continue;
    }
    adj.get(e.fromStepId)?.push(e);
  }

  const entries = nodes.filter((n) => n.kind === 'ENTRY');
  const terminals = new Set(
    nodes.filter((n) => n.kind === 'COMPLETION' || n.kind === 'CANCELLED').map((n) => n.stepId),
  );
  const completions = new Set(nodes.filter((n) => n.kind === 'COMPLETION').map((n) => n.stepId));

  if (entries.length === 0) {
    issues.push({
      code: 'JRN-MISSING-ENTRY',
      severity: 'ERROR',
      message: `Journey '${journeyId}' has no ENTRY step.`,
      affectedIds: [journeyId],
      remediation: 'Declare at least one explicit ENTRY step.',
    });
  }

  // BFS reachability from entries
  const reachable = new Set<string>();
  const q = entries.map((e) => e.stepId);
  for (const id of q) reachable.add(id);
  while (q.length > 0) {
    const cur = q.shift()!;
    for (const e of adj.get(cur) ?? []) {
      if (!reachable.has(e.toStepId)) {
        reachable.add(e.toStepId);
        q.push(e.toStepId);
      }
    }
  }

  const completionReachable = [...completions].some((c) => reachable.has(c));
  if (!completionReachable) {
    issues.push({
      code: 'JRN-UNREACHABLE-COMPLETION',
      severity: 'ERROR',
      message: `Journey '${journeyId}' has no reachable COMPLETION step from its ENTRY points.`,
      affectedIds: [journeyId],
      remediation: 'Connect workflow transitions so users can reach an explicit COMPLETION state.',
    });
  }

  // Reverse BFS: nodes that can still reach a terminal state (used to catch unbounded trap loops!)
  const revAdj = new Map<string, string[]>();
  for (const n of nodes) revAdj.set(n.stepId, []);
  for (const e of edges) {
    if (byId.has(e.fromStepId) && byId.has(e.toStepId)) {
      revAdj.get(e.toStepId)?.push(e.fromStepId);
    }
  }
  const canExit = new Set<string>([...terminals]);
  const rq = [...terminals];
  while (rq.length > 0) {
    const cur = rq.shift()!;
    for (const prev of revAdj.get(cur) ?? []) {
      if (!canExit.has(prev)) {
        canExit.add(prev);
        rq.push(prev);
      }
    }
  }

  for (const n of nodes) {
    const out = adj.get(n.stepId) ?? [];
    if (!terminals.has(n.stepId) && out.length === 0) {
      if (n.kind === 'RECOVERY') {
        issues.push({
          code: 'JRN-ISOLATED-RECOVERY',
          severity: 'ERROR',
          message: `Recovery step '${n.stepId}' in journey '${journeyId}' has no path back to workflow or safe termination.`,
          affectedIds: [n.stepId],
          remediation: 'Connect recovery to a safe retry, edit, or CANCELLED exit step.',
        });
      } else {
        issues.push({
          code: 'JRN-DEAD-END',
          severity: 'ERROR',
          message: `Non-terminal step '${n.stepId}' in journey '${journeyId}' has zero outgoing transitions.`,
          affectedIds: [n.stepId],
          remediation: 'Add forward, cancel, backtrack, or recovery transitions.',
        });
      }
    }
    if (
      n.kind === 'COMPLETION' &&
      /\b(?:failed|error|unconfirmed|timeout|exception|rejected)\b/i.test(n.label) &&
      !/\b(?:resolved|recovered|completed|confirmed|success|succeeded)\b/i.test(n.label)
    ) {
      issues.push({
        code: 'JRN-ERROR-AS-COMPLETION',
        severity: 'ERROR',
        message: `Step '${n.stepId}' is labelled as an error/unconfirmed state ('${n.label}') but typed as COMPLETION.`,
        affectedIds: [n.stepId],
        remediation:
          'Model failure/unconfirmed outcomes as RECOVERY or CANCELLED rather than successful COMPLETION.',
      });
    }
    if (
      !n.reversible &&
      (n.riskLevel === 'HIGH' || n.riskLevel === 'CRITICAL') &&
      n.kind === 'SYSTEM_EFFECT'
    ) {
      const hasConfirmUpstream = edges.some(
        (e) =>
          e.toStepId === n.stepId &&
          (byId.get(e.fromStepId)?.kind === 'CONFIRMATION' ||
            byId.get(e.fromStepId)?.kind === 'REVIEW'),
      );
      if (!hasConfirmUpstream) {
        issues.push({
          code: 'JRN-MISSING-DESTRUCTIVE-CONFIRM',
          severity: 'ERROR',
          message: `Irreversible ${n.riskLevel}-risk step '${n.stepId}' lacks preceding REVIEW or CONFIRMATION step.`,
          affectedIds: [n.stepId],
          remediation:
            'Insert an explicit consequence-explaining CONFIRMATION step before execution.',
        });
      } else {
        // Dominance check (O(V+E)): removing ALL CONFIRMATION/REVIEW nodes must disconnect ENTRY -> n!
        const bypassVisited = new Set<string>();
        const bq = entries
          .filter(
            (en) => en.stepId !== n.stepId && en.kind !== 'CONFIRMATION' && en.kind !== 'REVIEW',
          )
          .map((en) => en.stepId);
        for (const id of bq) bypassVisited.add(id);
        let bypassed = false;
        while (bq.length > 0) {
          const cur = bq.shift()!;
          if (cur === n.stepId) {
            bypassed = true;
            break;
          }
          for (const e of adj.get(cur) ?? []) {
            const targetNode = byId.get(e.toStepId);
            if (!targetNode || targetNode.kind === 'CONFIRMATION' || targetNode.kind === 'REVIEW') {
              continue;
            }
            if (!bypassVisited.has(e.toStepId)) {
              bypassVisited.add(e.toStepId);
              bq.push(e.toStepId);
            }
          }
        }
        if (bypassed) {
          issues.push({
            code: 'JRN-DESTRUCTIVE-BYPASS',
            severity: 'ERROR',
            message: `Irreversible ${n.riskLevel}-risk step '${n.stepId}' can be reached from ENTRY without passing through REVIEW or CONFIRMATION.`,
            affectedIds: [n.stepId],
            remediation:
              'Remove bypass edges so every path from ENTRY to this irreversible effect is dominated by REVIEW or CONFIRMATION.',
          });
        }
      }
    }
    if (
      reachable.has(n.stepId) &&
      !terminals.has(n.stepId) &&
      out.length > 0 &&
      !canExit.has(n.stepId)
    ) {
      issues.push({
        code: 'JRN-UNBOUNDED-LOOP',
        severity: 'ERROR',
        message: `Reachable step '${n.stepId}' in journey '${journeyId}' cannot exit to any COMPLETION or CANCELLED terminal state.`,
        affectedIds: [n.stepId],
        remediation:
          'Add an exit transition from this branch or cycle back toward COMPLETION or CANCELLED.',
      });
    }
    if (n.kind === 'ASYNC_PROCESSING') {
      const hasRecovery = out.some(
        (e) =>
          e.kind === 'RECOVERY' || e.kind === 'RETRY' || byId.get(e.toStepId)?.kind === 'RECOVERY',
      );
      if (!hasRecovery) {
        issues.push({
          code: 'JRN-MISSING-RECOVERY',
          severity: 'WARNING',
          message: `Async processing step '${n.stepId}' lacks an explicit failure/recovery transition.`,
          affectedIds: [n.stepId],
          remediation: 'Add a RECOVERY or safe RETRY branch for timeout/network/server failures.',
        });
      }
    }
    if (n.kind === 'UNVERIFIED_EXTERNAL') {
      issues.push({
        code: 'JRN-UNVERIFIED-BACKEND-DEPENDENCY',
        severity: 'WARNING',
        message: `Step '${n.stepId}' depends on an unverified external/backend capability.`,
        affectedIds: [n.stepId],
        remediation:
          'Confirm backend API contract before implementing automated workflow transitions.',
      });
    }
  }

  // Detect unbounded non-intentional loops OR intentional cycles lacking any exit path!
  const color = new Map<string, 0 | 1 | 2>(); // 0=unvisited, 1=visiting, 2=done
  const dfs = (u: string) => {
    color.set(u, 1);
    for (const e of adj.get(u) ?? []) {
      const v = e.toStepId;
      if (!byId.has(v)) continue;
      if (color.get(v) === 1) {
        const isLegitCycle =
          (e.isIntentionalCycle ||
            e.kind === 'BACKTRACK' ||
            e.kind === 'RETRY' ||
            e.kind === 'ITERATIVE_CYCLE') &&
          canExit.has(u);
        if (!isLegitCycle) {
          issues.push({
            code: 'JRN-UNBOUNDED-LOOP',
            severity: 'ERROR',
            message: `Unbounded cycle detected on '${u}' -> '${v}' in journey '${journeyId}' (lacks intentional iterative exit).`,
            affectedIds: [u, v],
            remediation:
              'Mark legitimate iterative cycles explicitly and guarantee an exit transition to COMPLETION or CANCELLED.',
          });
        }
      } else if (!color.get(v)) {
        dfs(v);
      }
    }
    color.set(u, 2);
  };
  for (const n of nodes) {
    if (!color.get(n.stepId)) dfs(n.stepId);
  }

  return { completionReachable, issues };
}

export function buildUserJourneys(
  ctx: NormalizedUxContext,
  ia: UxInformationArchitecture,
): UxUserJourney[] {
  const defaultPageId = ia.destinations[0]?.id;

  if (ctx.explicitFlags.overrideJourneys && ctx.explicitFlags.overrideJourneys.length > 0) {
    return ctx.explicitFlags.overrideJourneys.map((j) => {
      const nodes = j.nodes.map((n) => ({
        ...n,
        requiredInformation: [...n.requiredInformation],
        requirementIds: [...n.requirementIds],
      }));
      const edges = j.edges.map((e) => ({ ...e }));
      const { completionReachable, issues } = validateJourneyGraph(nodes, edges, j.journeyId);
      const traceMap = new Map<string, string[]>();
      for (const n of nodes) {
        for (const rId of n.requirementIds) {
          traceMap.set(rId, [...(traceMap.get(rId) ?? []), n.stepId]);
        }
      }
      return {
        journeyId: j.journeyId,
        title: j.title,
        userGoal: j.userGoal,
        workflowKind: j.workflowKind,
        entryPoints: [...j.entryPoints],
        preconditions: [...(j.preconditions ?? [])],
        successCriteria: [...j.successCriteria],
        completionReachable,
        supportsCancellation: nodes.some((n) => n.kind === 'CANCELLED'),
        supportsBacktracking: edges.some((e) => e.kind === 'BACKTRACK'),
        supportsResume: Boolean(
          ctx.backendCapabilities.supportsDraftPersistence ||
          j.workflowKind === 'INTERRUPTED_RESUME',
        ),
        supportsRecovery:
          nodes.some((n) => n.kind === 'RECOVERY') || edges.some((e) => e.kind === 'RECOVERY'),
        requiresDestructiveConfirmation: nodes.some(
          (n) => !n.reversible && (n.riskLevel === 'HIGH' || n.riskLevel === 'CRITICAL'),
        ),
        externalDependencies: [...(j.externalDependencies ?? [])],
        unresolvedRequirements: nodes
          .filter((n) => n.kind === 'UNVERIFIED_EXTERNAL')
          .map((n) => n.label),
        nodes,
        edges,
        requirementTraceability: [...traceMap.entries()].map(([requirementId, stepIds]) => ({
          requirementId,
          stepIds,
        })),
        issues,
        evidence: [
          {
            id: PHASE05_EVIDENCE.OPTIMISTIC_UI_GUARD,
            guidanceClass: 'EVIDENCE_BASED_USABILITY',
            rationale:
              'Prevents premature optimistic success on irreversible or high-risk actions and models explicit recovery.',
          },
        ],
      };
    });
  }

  const specJourneys = ctx.spec.userJourneys.items;
  const reqIds = ctx.spec.functionalRequirements.items.map((r) => r.id);

  if (specJourneys.length === 0) {
    // Minimal synthetic journey derived honestly from product posture — zero invented backend workflows!
    const nodes: UxJourneyNode[] = [
      {
        stepId: 'STP-01-ENTRY',
        label: `Enter ${ctx.productName}`,
        kind: 'ENTRY',
        pageId: defaultPageId,
        requiredInformation: [],
        actor: 'USER',
        reversible: true,
        riskLevel: 'LOW',
        factStatus: 'INFERRED',
        requirementIds: reqIds.slice(0, 1),
      },
      {
        stepId: 'STP-02-TASK',
        label: ctx.hasMinimalContext
          ? 'Clarify & perform primary task (UNVERIFIED)'
          : 'Perform primary user task',
        kind: ctx.hasMinimalContext ? 'UNVERIFIED_EXTERNAL' : 'INPUT',
        pageId: defaultPageId,
        requiredInformation: ctx.hasMinimalContext ? ['Primary user task definition'] : [],
        actor: 'USER',
        reversible: !ctx.hasDestructiveActions,
        riskLevel: ctx.riskProfile,
        factStatus: ctx.hasMinimalContext ? 'UNVERIFIED' : 'PROPOSED',
        requirementIds: reqIds.slice(0, 2),
      },
      ...(ctx.hasDestructiveActions || ctx.riskProfile === 'HIGH' || ctx.riskProfile === 'CRITICAL'
        ? [
            {
              stepId: 'STP-03-CONFIRM',
              label: 'Review consequences & explicitly confirm',
              kind: 'CONFIRMATION' as const,
              pageId: defaultPageId,
              requiredInformation: ['Affected object scope', 'Consequence summary'],
              actor: 'USER' as const,
              reversible: true,
              riskLevel: ctx.riskProfile,
              factStatus: 'PROPOSED' as const,
              requirementIds: [],
            },
          ]
        : []),
      {
        stepId: 'STP-04-COMPLETE',
        label: 'Confirmed outcome displayed',
        kind: 'COMPLETION',
        pageId: defaultPageId,
        requiredInformation: [],
        actor: 'SYSTEM',
        reversible: true,
        riskLevel: 'LOW',
        factStatus: 'PROPOSED',
        requirementIds: [],
      },
      {
        stepId: 'STP-05-RECOVERY',
        label: 'Recover safely without losing input',
        kind: 'RECOVERY',
        pageId: defaultPageId,
        requiredInformation: [],
        actor: 'USER',
        reversible: true,
        riskLevel: 'LOW',
        factStatus: 'PROPOSED',
        requirementIds: [],
      },
      {
        stepId: 'STP-06-CANCEL',
        label: 'Cancel safely without side effects',
        kind: 'CANCELLED',
        pageId: defaultPageId,
        requiredInformation: [],
        actor: 'USER',
        reversible: true,
        riskLevel: 'LOW',
        factStatus: 'PROPOSED',
        requirementIds: [],
      },
    ];
    const hasConfirm = nodes.some((n) => n.stepId === 'STP-03-CONFIRM');
    const edges: UxJourneyEdge[] = [
      {
        fromStepId: 'STP-01-ENTRY',
        toStepId: 'STP-02-TASK',
        trigger: 'Start task',
        kind: 'PRIMARY',
        isIntentionalCycle: false,
      },
      ...(hasConfirm
        ? [
            {
              fromStepId: 'STP-02-TASK',
              toStepId: 'STP-03-CONFIRM',
              trigger: 'Review action',
              kind: 'PRIMARY' as const,
              isIntentionalCycle: false,
            },
            {
              fromStepId: 'STP-03-CONFIRM',
              toStepId: 'STP-04-COMPLETE',
              trigger: 'Confirm & succeed',
              kind: 'PRIMARY' as const,
              isIntentionalCycle: false,
            },
            {
              fromStepId: 'STP-03-CONFIRM',
              toStepId: 'STP-02-TASK',
              trigger: 'Edit before commit',
              kind: 'BACKTRACK' as const,
              isIntentionalCycle: true,
            },
            {
              fromStepId: 'STP-03-CONFIRM',
              toStepId: 'STP-06-CANCEL',
              trigger: 'Cancel',
              kind: 'CANCEL' as const,
              isIntentionalCycle: false,
            },
          ]
        : [
            {
              fromStepId: 'STP-02-TASK',
              toStepId: 'STP-04-COMPLETE',
              trigger: 'Complete task',
              kind: 'PRIMARY' as const,
              isIntentionalCycle: false,
            },
            {
              fromStepId: 'STP-02-TASK',
              toStepId: 'STP-06-CANCEL',
              trigger: 'Cancel',
              kind: 'CANCEL' as const,
              isIntentionalCycle: false,
            },
          ]),
      {
        fromStepId: 'STP-02-TASK',
        toStepId: 'STP-05-RECOVERY',
        trigger: 'Failure or offline',
        kind: 'RECOVERY',
        isIntentionalCycle: false,
      },
      {
        fromStepId: 'STP-05-RECOVERY',
        toStepId: 'STP-02-TASK',
        trigger: 'Retry with preserved input',
        kind: 'RETRY',
        isIntentionalCycle: true,
      },
      {
        fromStepId: 'STP-05-RECOVERY',
        toStepId: 'STP-06-CANCEL',
        trigger: 'Abort safely',
        kind: 'CANCEL',
        isIntentionalCycle: false,
      },
    ];
    const { completionReachable, issues } = validateJourneyGraph(nodes, edges, 'JRN-PRIMARY');
    const rawGoal = ctx.spec.businessGoals.goals[0]?.value?.trim() ?? '';
    const safeUserGoal =
      rawGoal.length >= 5 ? rawGoal : `Complete primary task in ${ctx.productName}.`;
    return [
      {
        journeyId: 'JRN-PRIMARY',
        title: `Primary ${ctx.productName} workflow`,
        userGoal: safeUserGoal,
        workflowKind:
          ctx.connectivityProfile !== 'RELIABLE'
            ? 'INTERRUPTED_RESUME'
            : ctx.hasMultiStepFlow
              ? 'MULTI_STEP_FORM'
              : ctx.hasDestructiveActions
                ? 'REVIEW_AND_CONFIRM'
                : 'LINEAR',
        entryPoints: [ia.destinations[0]?.route ?? '/'],
        preconditions: ctx.hasAuthSystem
          ? ['Authenticated session required (server-verified).']
          : [],
        successCriteria: ['Confirmed system outcome matches user goal without silent data loss.'],
        completionReachable,
        supportsCancellation: true,
        supportsBacktracking: hasConfirm,
        supportsResume:
          Boolean(ctx.backendCapabilities.supportsDraftPersistence) ||
          ctx.connectivityProfile !== 'RELIABLE',
        supportsRecovery: true,
        requiresDestructiveConfirmation: hasConfirm,
        externalDependencies: [],
        unresolvedRequirements: ctx.hasMinimalContext
          ? [
              'Specific user journey steps were omitted in ProductSpecification; confirm before implementation.',
            ]
          : [],
        nodes,
        edges,
        requirementTraceability:
          reqIds.length > 0
            ? [{ requirementId: reqIds[0]!, stepIds: ['STP-01-ENTRY', 'STP-02-TASK'] }]
            : [],
        issues,
        evidence: [
          {
            id: PHASE05_EVIDENCE.OPTIMISTIC_UI_GUARD,
            guidanceClass: 'EVIDENCE_BASED_USABILITY',
            rationale:
              'High-risk/irreversible actions require explicit confirmation rather than unconfirmed optimistic execution.',
          },
        ],
      },
    ];
  }

  return specJourneys.map((sj, jIdx) => {
    const jId = sj.id || `JRN-${String(jIdx + 1).padStart(2, '0')}`;
    const stepTexts = sj.steps.map((s) => s.action);
    const sjText = `${sj.title} ${sj.successOutcome} ${stepTexts.join(' ')}`;
    const isDestructive =
      /\b(?:delete|destroy|terminate|wire|transfer|irreversible|cancel\s+subscription|purge|drop|checkout|pay)\b/i.test(
        sjText,
      ) ||
      (ctx.explicitFlags.requiresDestructiveActions === true && specJourneys.length === 1);
    const isAsync =
      ctx.hasAsyncProcess ||
      /\b(?:upload|export|process|settlement|sync|queue)\b/i.test(stepTexts.join(' '));
    const nodes: UxJourneyNode[] = [];
    const edges: UxJourneyEdge[] = [];

    nodes.push({
      stepId: `${jId}-S0`,
      label: `Start: ${sj.title}`,
      kind: 'ENTRY',
      pageId: defaultPageId,
      requiredInformation: [],
      actor: 'USER',
      reversible: true,
      riskLevel: 'LOW',
      factStatus: sj.provenanceTag === 'CONFIRMED' ? 'CONFIRMED' : 'INFERRED',
      requirementIds: reqIds.slice(0, 1),
    });

    sj.steps.forEach((st, sIdx) => {
      const sid = `${jId}-S${sIdx + 1}`;
      const isLast = sIdx === sj.steps.length - 1;
      nodes.push({
        stepId: sid,
        label: st.action,
        kind: isLast && isAsync ? 'ASYNC_PROCESSING' : 'INPUT',
        pageId:
          st.pageId ??
          ia.destinations[Math.min(sIdx, ia.destinations.length - 1)]?.id ??
          defaultPageId,
        requiredInformation: [],
        actor: isAsync && isLast ? 'SYSTEM' : 'USER',
        reversible: !(isDestructive && isLast),
        riskLevel: isDestructive && isLast ? ctx.riskProfile : 'MEDIUM',
        factStatus: sj.provenanceTag === 'CONFIRMED' ? 'CONFIRMED' : 'INFERRED',
        requirementIds: st.requirementId ? [st.requirementId] : reqIds[sIdx] ? [reqIds[sIdx]!] : [],
      });
      edges.push({
        fromStepId: sIdx === 0 ? `${jId}-S0` : `${jId}-S${sIdx}`,
        toStepId: sid,
        trigger: `Proceed to step ${sIdx + 1}`,
        kind: 'PRIMARY',
        isIntentionalCycle: false,
      });
      if (sIdx > 0) {
        edges.push({
          fromStepId: sid,
          toStepId: `${jId}-S${sIdx}`,
          trigger: 'Go back preserving input',
          kind: 'BACKTRACK',
          isIntentionalCycle: true,
        });
      }
    });

    const lastStepId = nodes[nodes.length - 1]!.stepId;
    if (isDestructive) {
      const revId = `${jId}-CONFIRM`;
      const effId = `${jId}-EFFECT`;
      nodes.push({
        stepId: revId,
        label: 'Review consequences & explicitly confirm',
        kind: 'CONFIRMATION',
        pageId: defaultPageId,
        requiredInformation: ['Affected object scope', 'Consequence disclosure'],
        actor: 'USER',
        reversible: true,
        riskLevel: ctx.riskProfile,
        factStatus: 'PROPOSED',
        requirementIds: [],
      });
      nodes.push({
        stepId: effId,
        label: 'Execute confirmed action server-side',
        kind: 'SYSTEM_EFFECT',
        pageId: defaultPageId,
        requiredInformation: [],
        actor: 'SYSTEM',
        reversible: false,
        riskLevel: ctx.riskProfile,
        factStatus: 'PROPOSED',
        requirementIds: [],
      });
      edges.push({
        fromStepId: lastStepId,
        toStepId: revId,
        trigger: 'Review action',
        kind: 'PRIMARY',
        isIntentionalCycle: false,
      });
      edges.push({
        fromStepId: revId,
        toStepId: effId,
        trigger: 'Explicitly confirm',
        kind: 'PRIMARY',
        isIntentionalCycle: false,
      });
      edges.push({
        fromStepId: revId,
        toStepId: lastStepId,
        trigger: 'Back to edit',
        kind: 'BACKTRACK',
        isIntentionalCycle: true,
      });
    }

    const preCompleteId = nodes[nodes.length - 1]!.stepId;
    const compId = `${jId}-DONE`;
    const recId = `${jId}-RECOVER`;
    const canId = `${jId}-CANCEL`;
    nodes.push(
      {
        stepId: compId,
        label: sj.successOutcome,
        kind: 'COMPLETION',
        pageId: defaultPageId,
        requiredInformation: [],
        actor: 'SYSTEM',
        reversible: true,
        riskLevel: 'LOW',
        factStatus: 'CONFIRMED',
        requirementIds: [],
      },
      {
        stepId: recId,
        label: 'Error recovery with preserved input',
        kind: 'RECOVERY',
        pageId: defaultPageId,
        requiredInformation: [],
        actor: 'USER',
        reversible: true,
        riskLevel: 'LOW',
        factStatus: 'PROPOSED',
        requirementIds: [],
      },
      {
        stepId: canId,
        label: 'Cancel safely',
        kind: 'CANCELLED',
        pageId: defaultPageId,
        requiredInformation: [],
        actor: 'USER',
        reversible: true,
        riskLevel: 'LOW',
        factStatus: 'PROPOSED',
        requirementIds: [],
      },
    );
    edges.push(
      {
        fromStepId: preCompleteId,
        toStepId: compId,
        trigger: 'Confirmed success',
        kind: 'PRIMARY',
        isIntentionalCycle: false,
      },
      {
        fromStepId: preCompleteId,
        toStepId: recId,
        trigger: 'Failure or interrupted network',
        kind: 'RECOVERY',
        isIntentionalCycle: false,
      },
      {
        fromStepId: recId,
        toStepId: lastStepId,
        trigger: 'Safe retry / adjust input',
        kind: 'RETRY',
        isIntentionalCycle: true,
      },
      {
        fromStepId: recId,
        toStepId: canId,
        trigger: 'Abort workflow',
        kind: 'CANCEL',
        isIntentionalCycle: false,
      },
      {
        fromStepId: lastStepId,
        toStepId: canId,
        trigger: 'Cancel',
        kind: 'CANCEL',
        isIntentionalCycle: false,
      },
    );

    const { completionReachable, issues } = validateJourneyGraph(nodes, edges, jId);
    const traceMap = new Map<string, string[]>();
    for (const n of nodes) {
      for (const rId of n.requirementIds) {
        traceMap.set(rId, [...(traceMap.get(rId) ?? []), n.stepId]);
      }
    }

    return {
      journeyId: jId,
      title: sj.title,
      userGoal: sj.goal,
      workflowKind: isAsync
        ? 'ASYNC_PROCESS'
        : isDestructive
          ? 'REVIEW_AND_CONFIRM'
          : ctx.hasMultiStepFlow
            ? 'MULTI_STEP_FORM'
            : ctx.taskFrequency === 'CONTINUOUS'
              ? 'REPEATED_OPERATIONAL'
              : ctx.hasPermissionConstraints
                ? 'PERMISSION_CONSTRAINED'
                : sj.steps.length > 3
                  ? 'BRANCHING'
                  : 'LINEAR',
      entryPoints: [ia.destinations[0]?.route ?? '/'],
      preconditions: ctx.hasAuthSystem ? ['Authenticated session required (server-verified).'] : [],
      successCriteria: [sj.successOutcome],
      completionReachable,
      supportsCancellation: true,
      supportsBacktracking: edges.some((e) => e.kind === 'BACKTRACK'),
      supportsResume:
        Boolean(ctx.backendCapabilities.supportsDraftPersistence) ||
        ctx.connectivityProfile !== 'RELIABLE',
      supportsRecovery: true,
      requiresDestructiveConfirmation: isDestructive,
      externalDependencies: isAsync
        ? ['Backend async job status endpoint (UNVERIFIED if absent).']
        : [],
      unresolvedRequirements: [],
      nodes,
      edges,
      requirementTraceability: [...traceMap.entries()].map(([requirementId, stepIds]) => ({
        requirementId,
        stepIds,
      })),
      issues,
      evidence: [
        {
          id: PHASE05_EVIDENCE.OPTIMISTIC_UI_GUARD,
          guidanceClass: 'EVIDENCE_BASED_USABILITY',
          rationale:
            'Prevents unconfirmed execution of irreversible or high-risk steps and models explicit failure recovery.',
        },
      ],
    };
  });
}
