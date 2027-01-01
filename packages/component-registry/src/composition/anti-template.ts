import type {
  AntiTemplateFinding,
  ComponentDescriptor,
  CompositionPageSlotSpec,
  PageCompositionRequest,
} from '@uiforge/contracts';

/**
 * Evaluates all 12 Phase 10.5 anti-template rules contextually (never blindly penalizing
 * legitimate repeated cards, dual header+sidebar nav, or confirmed content volume!).
 */
export function evaluateAntiTemplateRules(
  assignment: ReadonlyArray<{ slot: CompositionPageSlotSpec; descriptor: ComponentDescriptor }>,
  req: PageCompositionRequest,
): AntiTemplateFinding[] {
  const findings: AntiTemplateFinding[] = [];
  const archetype = req.pageArchetype;

  // 1. unnecessary-hero
  const heroes = assignment.filter((a) => a.descriptor.primaryCategory === 'hero');
  if (
    heroes.length > 0 &&
    (archetype === 'DASHBOARD' ||
      archetype === 'OPERATIONAL_CONSOLE' ||
      archetype === 'SETTINGS' ||
      archetype === 'AUTHENTICATION') &&
    heroes.some((h) => !h.slot.isHeroRequired)
  ) {
    findings.push({
      ruleId: 'unnecessary-hero',
      severity: 'WARNING',
      standardClass: 'CONTEXTUAL_HEURISTIC',
      message: `Hero section placed on '${archetype}' page without isHeroRequired=true; pushes operational workflows below the fold.`,
      affectedSlotIds: heroes.map((h) => h.slot.slotId),
      affectedComponentIds: heroes.map((h) => h.descriptor.id),
      evidence: [`pageArchetype=${archetype}`, `heroCount=${heroes.length}`],
      remediation:
        'Remove the marketing hero or mark isHeroRequired=true with explicit product justification.',
    });
  }

  // 2. repeated-generic-dashboard-shell
  const dashes = assignment.filter((a) => a.descriptor.primaryCategory === 'dashboards');
  if (dashes.length > 1) {
    findings.push({
      ruleId: 'repeated-generic-dashboard-shell',
      severity: 'WARNING',
      standardClass: 'CONTEXTUAL_HEURISTIC',
      message: `Multiple dashboard shell descriptors (${dashes.length}) composed on one page.`,
      affectedSlotIds: dashes.map((d) => d.slot.slotId),
      affectedComponentIds: dashes.map((d) => d.descriptor.id),
      evidence: dashes.map((d) => d.descriptor.id),
      remediation:
        'Keep one primary page shell and compose focused charts, tables, and metrics inside it.',
    });
  }

  // 3. excessive-card-fragmentation (ONLY flag when unjustified; confirmed item/comparison sets stay clean!)
  const cards = assignment.filter((a) => a.descriptor.primaryCategory === 'cards');
  const unconfirmedCards = cards.filter(
    (c) =>
      c.slot.hasConfirmedData === false ||
      (c.slot.confirmedItemCount === undefined && cards.length >= 4),
  );
  if (cards.length >= 4 && unconfirmedCards.length >= 3) {
    findings.push({
      ruleId: 'excessive-card-fragmentation',
      severity: 'WARNING',
      standardClass: 'CONTEXTUAL_HEURISTIC',
      message: `${cards.length} separate card slots composed without confirmed comparison/list item counts; risks monotonous box soup.`,
      affectedSlotIds: unconfirmedCards.map((c) => c.slot.slotId),
      affectedComponentIds: unconfirmedCards.map((c) => c.descriptor.id),
      evidence: [`cardSlotCount=${cards.length}`, `unconfirmed=${unconfirmedCards.length}`],
      remediation:
        'Confirm content volume or consolidate adjacent cards into a description list, table, or typographic section.',
    });
  }

  // 4. unjustified-bento-grid
  const bentoSlots = assignment.filter((a) => a.slot.isBentoRequested);
  if (
    bentoSlots.length > 0 &&
    (archetype === 'OPERATIONAL_CONSOLE' ||
      archetype === 'SETTINGS' ||
      archetype === 'AUTHENTICATION')
  ) {
    findings.push({
      ruleId: 'unjustified-bento-grid',
      severity: 'INFO',
      standardClass: 'AESTHETIC_PREFERENCE',
      message: `Bento-grid layout requested on functional '${archetype}' workflow where uniform scan alignment typically outperforms asymmetric tiles.`,
      affectedSlotIds: bentoSlots.map((b) => b.slot.slotId),
      affectedComponentIds: bentoSlots.map((b) => b.descriptor.id),
      evidence: [`pageArchetype=${archetype}`, `bentoSlots=${bentoSlots.length}`],
      remediation:
        'Use structured grid rows aligned to task hierarchy unless editorial showcase is explicitly desired.',
    });
  }

  // 5. competing-primary-actions
  const primaryActions = assignment.filter((a) => a.slot.actionEmphasis === 'PRIMARY');
  if (primaryActions.length > 1 && !req.allowMultiplePrimaryActions) {
    findings.push({
      ruleId: 'competing-primary-actions',
      severity: 'WARNING',
      standardClass: 'CONTEXTUAL_HEURISTIC',
      message: `${primaryActions.length} competing PRIMARY action regions present on '${req.pageTitle}'.`,
      affectedSlotIds: primaryActions.map((p) => p.slot.slotId),
      affectedComponentIds: primaryActions.map((p) => p.descriptor.id),
      evidence: primaryActions.map((p) => `${p.slot.slotId}:PRIMARY`),
      remediation:
        'Demote secondary calls-to-action to SECONDARY/TERTIARY or enable allowMultiplePrimaryActions when explicitly justified.',
    });
  }

  // 6. repetitive-section-sequencing
  const mainCats = assignment
    .filter((a) => a.slot.pageRegion === 'main')
    .map((a) => a.descriptor.primaryCategory);
  for (let i = 0; i + 2 < mainCats.length; i++) {
    if (mainCats[i] === mainCats[i + 1] && mainCats[i + 1] === mainCats[i + 2]) {
      const triple = assignment.filter((a) => a.slot.pageRegion === 'main').slice(i, i + 3);
      const allConfirmed = triple.every(
        (t) => (t.slot.confirmedItemCount ?? 0) > 0 || t.slot.hasConfirmedData === true,
      );
      if (!allConfirmed) {
        findings.push({
          ruleId: 'repetitive-section-sequencing',
          severity: 'INFO',
          standardClass: 'AESTHETIC_PREFERENCE',
          message: `Three consecutive '${mainCats[i]}' main-region slots lack confirmed differentiation or alternating rhythm.`,
          affectedSlotIds: triple.map((t) => t.slot.slotId),
          affectedComponentIds: triple.map((t) => t.descriptor.id),
          evidence: [`consecutiveCategory=${mainCats[i]}`],
          remediation:
            'Confirm content necessity or vary rhythm across layout density and component granularity.',
        });
        break;
      }
    }
  }

  // 7. unnecessary-overlays
  const overlays = assignment.filter(
    (a) => a.descriptor.primaryCategory === 'overlays' || a.descriptor.primaryCategory === 'modals',
  );
  if (overlays.length >= 4 && archetype !== 'OPERATIONAL_CONSOLE' && archetype !== 'DASHBOARD') {
    findings.push({
      ruleId: 'unnecessary-overlays',
      severity: 'WARNING',
      standardClass: 'CONTEXTUAL_HEURISTIC',
      message: `${overlays.length} overlay/modal slots composed on '${archetype}' page; risks alert fatigue and hidden workflow state.`,
      affectedSlotIds: overlays.map((o) => o.slot.slotId),
      affectedComponentIds: overlays.map((o) => o.descriptor.id),
      evidence: [`overlayModalCount=${overlays.length}`],
      remediation:
        'Move persistent tasks inline or to dedicated routes rather than layering overlays.',
    });
  }

  // 8. redundant-visualizations
  const seenVizMetric = new Map<string, { slotId: string; id: string }>();
  for (const a of assignment) {
    const vs = a.slot.visualizationSpec;
    if (!vs?.metricKey) continue;
    const key = `${vs.metricKey.toLowerCase()}::${vs.dataShape}`;
    const prev = seenVizMetric.get(key);
    if (prev) {
      findings.push({
        ruleId: 'redundant-visualizations',
        severity: 'WARNING',
        standardClass: 'CONTEXTUAL_HEURISTIC',
        message: `Duplicate '${vs.dataShape}' visualization for metric '${vs.metricKey}' across slots '${prev.slotId}' and '${a.slot.slotId}'.`,
        affectedSlotIds: [prev.slotId, a.slot.slotId],
        affectedComponentIds: [prev.id, a.descriptor.id],
        evidence: [`metricKey=${vs.metricKey}`, `dataShape=${vs.dataShape}`],
        remediation:
          'Keep one primary chart for the metric or complement it with a sortable tabular breakdown.',
      });
    } else {
      seenVizMetric.set(key, { slotId: a.slot.slotId, id: a.descriptor.id });
    }
  }

  // 9. decorative-statistics-without-data
  const statWithoutData = assignment.filter(
    (a) =>
      (a.descriptor.id === 'CMP-DATA-STATISTIC' ||
        a.descriptor.id === 'CMP-CARD-METRIC' ||
        a.descriptor.id === 'CMP-DASH-KPI-SUMMARY' ||
        a.descriptor.id === 'CMP-CHRT-KPI-TREND') &&
      a.slot.hasConfirmedData === false,
  );
  if (statWithoutData.length > 0) {
    findings.push({
      ruleId: 'decorative-statistics-without-data',
      severity: 'ERROR',
      standardClass: 'INTERNAL_POLICY',
      message:
        'KPI/statistic component placed without confirmed backing data (anti-fabrication guardrail).',
      affectedSlotIds: statWithoutData.map((s) => s.slot.slotId),
      affectedComponentIds: statWithoutData.map((s) => s.descriptor.id),
      evidence: statWithoutData.map((s) => `${s.slot.slotId}:hasConfirmedData=false`),
      remediation:
        'Remove unverified metrics or supply confirmed data sources before rendering statistics.',
    });
  }

  // 10. irrelevant-marketing-components
  const marketingOnApp = assignment.filter(
    (a) =>
      (a.slot.isMarketingSlot ||
        a.descriptor.primaryCategory === 'testimonials' ||
        a.descriptor.primaryCategory === 'pricing') &&
      (archetype === 'OPERATIONAL_CONSOLE' ||
        archetype === 'SETTINGS' ||
        archetype === 'AUTHENTICATION'),
  );
  if (marketingOnApp.length > 0) {
    findings.push({
      ruleId: 'irrelevant-marketing-components',
      severity: 'WARNING',
      standardClass: 'CONTEXTUAL_HEURISTIC',
      message: `Marketing component(s) placed on focused '${archetype}' workflow page.`,
      affectedSlotIds: marketingOnApp.map((m) => m.slot.slotId),
      affectedComponentIds: marketingOnApp.map((m) => m.descriptor.id),
      evidence: marketingOnApp.map((m) => `${m.slot.slotId}:${m.descriptor.primaryCategory}`),
      remediation:
        'Keep pricing/testimonial proof on landing or upgrade flows unless explicitly needed.',
    });
  }

  // 11. overcomplicated-simple-page
  if (archetype === 'SIMPLE_UTILITY' && assignment.length >= 6) {
    findings.push({
      ruleId: 'overcomplicated-simple-page',
      severity: 'WARNING',
      standardClass: 'CONTEXTUAL_HEURISTIC',
      message: `SIMPLE_UTILITY page includes ${assignment.length} component slots, exceeding focused utility scope.`,
      affectedSlotIds: assignment.map((a) => a.slot.slotId),
      affectedComponentIds: assignment.map((a) => a.descriptor.id),
      evidence: [`slotCount=${assignment.length}`],
      remediation:
        'Trim non-essential chrome and optional widgets to keep simple utilities direct and fast.',
    });
  }

  // 12. arbitrary-variation-without-justification
  const distinctFamilies = new Map<string, Set<string>>();
  for (const a of assignment) {
    const s = distinctFamilies.get(a.descriptor.primaryCategory) ?? new Set<string>();
    s.add(a.descriptor.id);
    distinctFamilies.set(a.descriptor.primaryCategory, s);
  }
  const navVariants = distinctFamilies.get('navigation');
  // Header + sidebar are legitimate dual responsibilities; flag only 4+ distinct nav widgets
  if (navVariants && navVariants.size >= 4) {
    findings.push({
      ruleId: 'arbitrary-variation-without-justification',
      severity: 'INFO',
      standardClass: 'AESTHETIC_PREFERENCE',
      message: `${navVariants.size} distinct navigation component types composed on one page; verify each serves a distinct wayfinding purpose.`,
      affectedSlotIds: assignment
        .filter((a) => a.descriptor.primaryCategory === 'navigation')
        .map((a) => a.slot.slotId),
      affectedComponentIds: [...navVariants].sort(),
      evidence: [`distinctNavTypes=${navVariants.size}`],
      remediation:
        'Consolidate overlapping navigation widgets while preserving legitimate distinct nav landmarks (e.g., header + sidebar).',
    });
  }

  return findings;
}

/**
 * Checks cross-page consistency against previously composed pages without forcing identical layouts.
 */
export function evaluateCrossPageConsistency(
  assignment: ReadonlyArray<{ slot: CompositionPageSlotSpec; descriptor: ComponentDescriptor }>,
  req: PageCompositionRequest,
): { evaluatedAgainstPages: string[]; consistent: boolean; findings: string[] } {
  const prior = req.priorPages ?? [];
  if (prior.length === 0) {
    return { evaluatedAgainstPages: [], consistent: true, findings: [] };
  }
  const findings: string[] = [];
  const navIds = new Set(
    assignment
      .filter((a) => a.descriptor.primaryCategory === 'navigation')
      .map((a) => a.descriptor.id),
  );
  const dirs = new Set(req.designSystemContext?.directionIds ?? []);
  const currencyCodes = new Set(
    assignment.map((a) => a.slot.visualizationSpec?.currencyCode).filter(Boolean) as string[],
  );
  const dateFormats = new Set(
    assignment.map((a) => a.slot.visualizationSpec?.dateFormat).filter(Boolean) as string[],
  );

  for (const prev of prior) {
    if (prev.primaryNavComponentId && navIds.size > 0 && !navIds.has(prev.primaryNavComponentId)) {
      findings.push(
        `Page '${req.pageId}' diverges from '${prev.pageId}' primary navigation '${prev.primaryNavComponentId}'.`,
      );
    }
    if (
      prev.themeMode &&
      req.designSystemContext?.themeMode &&
      prev.themeMode !== req.designSystemContext.themeMode &&
      prev.themeMode !== 'DUAL' &&
      req.designSystemContext.themeMode !== 'DUAL'
    ) {
      findings.push(
        `Theme mode '${req.designSystemContext.themeMode}' conflicts with prior page '${prev.pageId}' ('${prev.themeMode}').`,
      );
    }
    if (prev.directionIds?.length && dirs.size > 0) {
      const overlap = prev.directionIds.some((d) => dirs.has(d));
      if (!overlap) {
        findings.push(
          `Visual direction [${[...dirs].join(', ')}] has zero overlap with prior page '${prev.pageId}' [${prev.directionIds.join(', ')}].`,
        );
      }
    }
    if (prev.currencyCode && currencyCodes.size > 0 && !currencyCodes.has(prev.currencyCode)) {
      findings.push(
        `Currency convention [${[...currencyCodes].join(', ')}] differs from prior page '${prev.pageId}' ('${prev.currencyCode}').`,
      );
    }
    if (prev.dateFormat && dateFormats.size > 0 && !dateFormats.has(prev.dateFormat)) {
      findings.push(
        `Date format [${[...dateFormats].join(', ')}] differs from prior page '${prev.pageId}' ('${prev.dateFormat}').`,
      );
    }
  }

  return {
    evaluatedAgainstPages: prior.map((p) => p.pageId),
    consistent: findings.length === 0,
    findings,
  };
}
