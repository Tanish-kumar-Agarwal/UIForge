import type {
  UxEvidenceRef,
  UxIaIssue,
  UxInformationArchitecture,
  UxPageHierarchy,
  UxPageHierarchyBlock,
} from '@uiforge/contracts';
import { PHASE05_EVIDENCE } from '../design-context/shared.js';
import type { NormalizedUxContext } from './types.js';

function pickComponentHint(ctx: NormalizedUxContext, keywords: ReadonlyArray<string>): string[] {
  const matched = ctx.componentDescriptors
    .filter((c) => {
      const hay =
        `${c.id} ${c.name} ${c.primaryCategory} ${c.capabilities.join(' ')}`.toLowerCase();
      return keywords.some((k) => hay.includes(k));
    })
    .map((c) => c.id);
  return matched.slice(0, 3);
}

export function buildPageHierarchies(
  ctx: NormalizedUxContext,
  ia: UxInformationArchitecture,
): UxPageHierarchy[] {
  const pages = ia.destinations;
  const h1SizeNote = ctx.typographySystem
    ? `Semantic h1 mapped to typography role (scale ratio ${ctx.typographySystem.typeScale.ratioFactor}) — visual size never dictates semantic heading order.`
    : 'Separate semantic heading hierarchy (h1 -> h2 -> h3 without skipped levels) from visual display sizing.';

  return pages.map((dest) => {
    const extra =
      ctx.explicitFlags.extraPageActions?.[dest.id] ??
      ctx.explicitFlags.extraPageActions?.[dest.route];
    const primaryActions = extra?.primaryActions ?? [];
    const destructiveActions = extra?.destructiveActions ?? [];
    const blocks: UxPageHierarchyBlock[] = [];
    let order = 1;

    const push = (b: Omit<UxPageHierarchyBlock, 'order'>) => {
      blocks.push({ ...b, order: order++ });
    };

    const isOps = ctx.posture === 'OPERATIONAL_CONSOLE' || ctx.posture === 'ADMIN_GOVERNANCE';
    const isReading =
      ctx.posture === 'EDITORIAL_READING' || ctx.posture === 'DOCUMENTATION_REFERENCE';
    const isCheckoutOrTx =
      dest.contentClassification === 'TRANSACTIONAL' || ctx.posture === 'TRANSACTIONAL_WORKFLOW';
    const allowsMultiplePeerPrimary = isOps || ctx.posture === 'ADMIN_GOVERNANCE';

    push({
      blockId: `${dest.id}-purpose`,
      role: 'PRIMARY_PURPOSE',
      label: dest.title,
      semanticHeadingLevel: 1,
      visualSizeRole: isOps ? 'page-title-compact' : 'display-title',
      readingPriority: 'IMMEDIATE',
      componentHintIds: pickComponentHint(ctx, ['header', 'heading', 'hero']),
      disclosedByDefault: true,
      rationale: isOps
        ? 'Compact task-oriented header prioritizes operational content immediately above the fold — no oversized decorative hero.'
        : isCheckoutOrTx
          ? 'Clear step title anchors user commitment and progress without promotional distractions.'
          : 'Single semantic <h1> establishes immediate page purpose and reading orientation.',
    });

    if (isOps) {
      push({
        blockId: `${dest.id}-status`,
        role: 'STATUS_INFO',
        label: 'Critical alerts & operational health',
        semanticHeadingLevel: 2,
        visualSizeRole: 'section-heading',
        readingPriority: 'IMMEDIATE',
        componentHintIds: pickComponentHint(ctx, ['alert', 'badge', 'status']),
        disclosedByDefault: true,
        rationale:
          'Surfaces urgent exceptions, stale-data warnings, and system state ahead of secondary analytics.',
      });
      push({
        blockId: `${dest.id}-critical`,
        role: 'CRITICAL_INFO',
        label: 'Primary metrics & actionable records',
        semanticHeadingLevel: 2,
        visualSizeRole: 'section-heading',
        readingPriority: 'IMMEDIATE',
        componentHintIds: pickComponentHint(ctx, ['table', 'metric', 'chart']),
        disclosedByDefault: true,
        rationale:
          'Places high-value tabular/numeric records (tabular-nums) above decorative summaries.',
      });
    } else if (isCheckoutOrTx) {
      push({
        blockId: `${dest.id}-critical`,
        role: 'CRITICAL_INFO',
        label: 'Order / submission details & review state',
        semanticHeadingLevel: 2,
        visualSizeRole: 'section-heading',
        readingPriority: 'IMMEDIATE',
        componentHintIds: pickComponentHint(ctx, ['form', 'summary', 'stepper']),
        disclosedByDefault: true,
        rationale: 'Keeps entered data, fees/totals, delivery, and required inputs unobstructed.',
      });
    } else if (isReading) {
      push({
        blockId: `${dest.id}-critical`,
        role: 'CRITICAL_INFO',
        label: 'Primary reading prose & structured sections',
        semanticHeadingLevel: 2,
        visualSizeRole: 'body-prose',
        readingPriority: 'IMMEDIATE',
        componentHintIds: pickComponentHint(ctx, ['article', 'prose', 'code']),
        disclosedByDefault: true,
        rationale:
          'Prioritizes comfortable 45–75ch reading measure over surrounding interface chrome.',
      });
    } else {
      push({
        blockId: `${dest.id}-critical`,
        role: 'CRITICAL_INFO',
        label: 'Core value, catalog, or task content',
        semanticHeadingLevel: 2,
        visualSizeRole: 'section-heading',
        readingPriority: 'IMMEDIATE',
        componentHintIds: pickComponentHint(ctx, ['card', 'grid', 'list']),
        disclosedByDefault: true,
        rationale:
          'Core user-relevant content leads the reading flow with meaningful whitespace rather than repetitive card decks.',
      });
    }

    const explicitActionsProvided = extra !== undefined;
    const isZeroCtaByContext =
      (isReading ||
        dest.contentClassification === 'ARCHIVE' ||
        dest.contentClassification === 'REFERENCE') &&
      !isOps &&
      !isCheckoutOrTx &&
      !explicitActionsProvided;

    if (explicitActionsProvided) {
      primaryActions.forEach((act, i) => {
        push({
          blockId: `${dest.id}-primary-act-${i + 1}`,
          role: 'PRIMARY_ACTION',
          label: act,
          readingPriority: 'IMMEDIATE',
          componentHintIds: pickComponentHint(ctx, ['button', 'action']),
          disclosedByDefault: true,
          rationale: allowsMultiplePeerPrimary
            ? 'Peer primary action justified by multi-task operational workflow.'
            : 'Explicit primary action aligned to page goal.',
        });
      });
    } else if (!isZeroCtaByContext) {
      push({
        blockId: `${dest.id}-primary-act`,
        role: 'PRIMARY_ACTION',
        label: isCheckoutOrTx ? 'Continue / Confirm action' : 'Primary task action',
        readingPriority: 'IMMEDIATE',
        componentHintIds: pickComponentHint(ctx, ['button']),
        disclosedByDefault: true,
        rationale:
          'Ensures primary task action is immediately discoverable with clear visual contrast.',
      });
    }

    push({
      blockId: `${dest.id}-secondary-act`,
      role: 'SECONDARY_ACTION',
      label: 'Secondary / export / filter actions',
      readingPriority: 'SECONDARY',
      componentHintIds: pickComponentHint(ctx, ['button', 'menu', 'toolbar']),
      disclosedByDefault: true,
      rationale: 'Visually subordinated below primary action to prevent competing emphasis.',
    });

    push({
      blockId: `${dest.id}-supporting`,
      role: 'SUPPORTING_INFO',
      label: 'Contextual guidance & metadata',
      semanticHeadingLevel: 3,
      visualSizeRole: 'supporting-body',
      readingPriority: 'SECONDARY',
      componentHintIds: pickComponentHint(ctx, ['detail', 'accordion', 'panel']),
      disclosedByDefault: !isOps,
      rationale: 'Supports comprehension without crowding primary task density.',
    });

    if (ctx.hasDestructiveActions || destructiveActions.length > 0) {
      push({
        blockId: `${dest.id}-destructive`,
        role: 'DESTRUCTIVE_ACTION',
        label:
          destructiveActions[0] ??
          ctx.explicitFlags.destructiveActionLabel ??
          'Destructive / irreversible action',
        readingPriority: 'ON_DEMAND',
        componentHintIds: pickComponentHint(ctx, ['modal', 'dialog', 'button']),
        disclosedByDefault: false,
        rationale:
          'Visually isolated from primary affirmative actions and separated into explicit danger zone to prevent accidental activation.',
      });
    }

    push({
      blockId: `${dest.id}-deferred`,
      role: 'PROGRESSIVE_DISCLOSURE',
      label: 'Advanced settings & rarely used diagnostics',
      semanticHeadingLevel: 3,
      visualSizeRole: 'supporting-body',
      readingPriority: 'ON_DEMAND',
      componentHintIds: pickComponentHint(ctx, ['accordion', 'drawer', 'disclosure']),
      disclosedByDefault: false,
      rationale:
        'Disclosed on demand so critical information stays uncluttered without hiding essential workflows.',
    });

    // Validation checks per page
    const issues: UxIaIssue[] = [];
    const primaryCount = blocks.filter((b) => b.role === 'PRIMARY_ACTION').length;
    if (!allowsMultiplePeerPrimary && primaryCount > 2) {
      issues.push({
        code: 'HIER-COMPETING-PRIMARY-ACTIONS',
        severity: 'WARNING',
        message: `Page '${dest.id}' defines ${primaryCount} competing PRIMARY_ACTION blocks outside a multi-task peer console.`,
        affectedIds: blocks.filter((b) => b.role === 'PRIMARY_ACTION').map((b) => b.blockId),
        remediation:
          'Demote secondary tasks to SECONDARY_ACTION or justify explicit peer-task layout.',
      });
    }
    if (!blocks.some((b) => b.role === 'PRIMARY_PURPOSE')) {
      issues.push({
        code: 'HIER-MISSING-PURPOSE',
        severity: 'ERROR',
        message: `Page '${dest.id}' lacks a PRIMARY_PURPOSE block.`,
        affectedIds: [dest.id],
        remediation: 'Define a clear semantic <h1> purpose block.',
      });
    }
    // Check heading-level skips (e.g., h1 -> h3 with no h2!)
    let prevHeading = 0;
    for (const b of blocks) {
      if (b.semanticHeadingLevel !== undefined) {
        if (prevHeading > 0 && b.semanticHeadingLevel > prevHeading + 1) {
          issues.push({
            code: 'HIER-HEADING-SKIP',
            severity: 'WARNING',
            message: `Heading jump from h${prevHeading} to h${b.semanticHeadingLevel} at '${b.blockId}'.`,
            affectedIds: [b.blockId],
            remediation:
              'Keep semantic heading levels sequential; vary visual size using typography tokens.',
          });
        }
        prevHeading = b.semanticHeadingLevel;
      }
    }

    const evidence: UxEvidenceRef[] = [
      {
        id: PHASE05_EVIDENCE.F_PATTERN_SCANNING,
        guidanceClass: 'EVIDENCE_BASED_USABILITY',
        rationale:
          'Places critical information and primary actions where scanning users focus first.',
      },
      ...(isReading
        ? [
            {
              id: PHASE05_EVIDENCE.READING_MEASURE,
              guidanceClass: 'EVIDENCE_BASED_USABILITY' as const,
              rationale:
                'Caps single-column body reading measure to 45–75ch for comfortable reading.',
            },
          ]
        : []),
      ...(isOps
        ? [
            {
              id: PHASE05_EVIDENCE.DATA_TABLE_DENSITY,
              guidanceClass: 'CONTEXTUAL_RECOMMENDATION' as const,
              rationale:
                'Prioritizes scannable operational tables with tabular numerals and compact rows over decorative welcome banners.',
            },
          ]
        : []),
      {
        id: PHASE05_EVIDENCE.AESTHETIC_USABILITY,
        guidanceClass: 'EVIDENCE_BASED_USABILITY',
        rationale:
          'Aesthetic polish never compensates for buried critical tasks or misleading hierarchy.',
      },
    ];

    return {
      pageId: dest.id,
      route: dest.route,
      title: dest.title,
      primaryPurpose: isOps
        ? `Enable efficient monitoring and action on ${dest.title}.`
        : isReading
          ? `Support focused reading and navigation inside ${dest.title}.`
          : isCheckoutOrTx
            ? `Guide accurate completion of ${dest.title} with clear review and recovery.`
            : `Present clear purpose and primary task entry for ${dest.title}.`,
      allowsMultiplePeerPrimaryActions: allowsMultiplePeerPrimary,
      semanticVsVisualNote: h1SizeNote,
      blocks,
      issues,
      evidence,
    };
  });
}
