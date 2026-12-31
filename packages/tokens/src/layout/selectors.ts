import type {
  AlignmentRule,
  ContainerRule,
  ContainerThreshold,
  ContentWidthContext,
  ContentWidthRule,
  DesignDecisionRecord,
  FluidScaleToken,
  GridSystemRule,
  ProductSpecification,
  ResponsiveBreakpoint,
  SectionRhythmRule,
  TypographySystem,
} from '@uiforge/contracts';
import { hasActiveExclusion } from '../shared/polarity.js';
import { buildTokenId, dedupeStrings } from '../utils.js';

export interface LayoutGenerationOverrides {
  densityMode?: 'compact' | 'balanced' | 'spacious';
  scaleKind?: '4px-8px' | 'modular' | 'compact-operational' | 'custom';
  baseUnitPx?: number;
  mobileFirst?: boolean;
  direction?: 'ltr' | 'rtl';
  touchTargetMinPx?: number;
  narrowContainerEmbedded?: boolean;
  desktopDenseWorkstation?: boolean;
  allowRedesign?: boolean;
  customContentWidths?: ReadonlyArray<Partial<ContentWidthRule> & { context: ContentWidthContext }>;
  customGridSystems?: ReadonlyArray<GridSystemRule>;
  customBreakpoints?: ReadonlyArray<ResponsiveBreakpoint>;
  customContainers?: ReadonlyArray<ContainerThreshold>;
  customFluidScales?: ReadonlyArray<FluidScaleToken>;
  customSpacingSteps?: ReadonlyArray<{ name: string; valuePx: number; usage: string }>;
  customAlignmentRules?: ReadonlyArray<AlignmentRule>;
  explicitExclusions?: ReadonlyArray<string>;
}

export interface ExtractedLayoutConstraints {
  productCategory: string;
  primaryDirection: string;
  secondaryDirection?: string;
  corpus: string;
  direction: 'ltr' | 'rtl';
  densityMode: 'compact' | 'balanced' | 'spacious';
  scaleKind: '4px-8px' | 'modular' | 'compact-operational' | 'custom';
  baseUnitPx: number;
  mobileFirst: boolean;
  touchTargetMinPx: number;
  hasDataTables: boolean;
  hasCodeOrDocs: boolean;
  hasEditorialLongform: boolean;
  hasFormsOrCheckout: boolean;
  hasDashboard: boolean;
  hasSidebarNav: boolean;
  narrowContainerEmbedded: boolean;
  desktopDenseWorkstation: boolean;
  preservedExclusions: string[];
  prohibitedBento: boolean;
  prohibited12ColumnMonotony: boolean;
  prohibitedCenteredBody: boolean;
  prohibitedFixedPxContainers: boolean;
  prohibitedFullBleed: boolean;
  prohibitedHorizontalScrollPage: boolean;
  contradictions: string[];
}

export interface SpacingStepInternal {
  name: string;
  tokenPath: string;
  valuePx: number;
  valueRem: number;
  usage: string;
}

export interface SpacingSemanticInternal {
  role: string;
  tokenPath: string;
  primitiveRef: string;
  valuePx: number;
  distinguishesTargetSize: boolean;
  rationale: string;
}

const BENTO_SUBJ_RE = /\bbento\b/i;
const COL12_SUBJ_RE = /\b(?:12[- ]col(?:umn)?|twelve[- ]column)\b/i;
const CENTERED_BODY_SUBJ_RE = /\bcenter(?:ed)?\s+(?:body|paragraph|reading)\b/i;
const FIXED_PX_SUBJ_RE =
  /\b(?:fixed(?:[- ]px|[- ]pixel|[- ]width)|rigid)\s+(?:containers?|widths?|shells?|layouts?)\b/i;
const FULL_BLEED_SUBJ_RE = /\bfull[- ]bleed\b/i;
const HORIZ_SCROLL_SUBJ_RE = /\bhorizontal\s+(?:page\s+)?scroll/i;
const RTL_CUE_RE = /\b(?:rtl|right[- ]to[- ]left|arabic|hebrew|persian|farsi|urdu)\b/i;
const NARROW_EMBED_RE =
  /\b(?:embed(?:ded)?|iframe|widget|sidebar[- ]plugin|micro[- ]frontend|narrow\s+container|browser\s+extension)\b/i;
const DESKTOP_WORKSTATION_RE =
  /\b(?:desktop[- ]only|workstation|operator\s+console|trading\s+desk|control\s+room|cad\s+tool|ide\b)\b/i;
const DATA_TABLE_RE =
  /\b(?:table|tabular|grid\s+data|ledger|analytics|metric|telemetry|dashboard|monitoring|admin|crm|erp|inventory|spreadsheet)\b/i;
const DOCS_CODE_RE =
  /\b(?:doc(?:s|umentation)?|api\s+ref|developer|sdk|cli|code|changelog|technical\s+guide|handbook|wiki)\b/i;
const EDITORIAL_RE =
  /\b(?:editorial|magazine|journal|essay|article|blog|publication|story|news|longform|press|archive)\b/i;
const FORMS_RE =
  /\b(?:form|checkout|onboarding|signup|settings|intake|application|survey|wizard|booking|invoice)\b/i;

function round2(n: number): number {
  return Number(n.toFixed(2));
}

function pxToRem(px: number): number {
  return Number((px / 16).toFixed(4));
}

function collectCorpus(
  decision: DesignDecisionRecord,
  spec: ProductSpecification | undefined,
  overrides: LayoutGenerationOverrides,
): { corpus: string; exclusions: string[] } {
  const parts: string[] = [];
  const exclusions: string[] = [...decision.constraintsAndAssumptions.preservedExclusions];
  if (overrides.explicitExclusions) {
    exclusions.push(...overrides.explicitExclusions);
  }
  parts.push(decision.productName);
  parts.push(...decision.selectionRationale);
  parts.push(...exclusions);

  if (spec) {
    parts.push(spec.productContext.originalUserIntent);
    parts.push(spec.productContext.name);
    parts.push(spec.productContext.primaryCategory);
    parts.push(spec.productContext.summary);
    for (const p of [...spec.requiredPages.confirmed, ...spec.requiredPages.proposed]) {
      parts.push(p.name, p.purpose);
    }
    for (const fr of spec.functionalRequirements.items) {
      parts.push(fr.title, fr.description);
    }
    for (const nfr of spec.nonFunctionalRequirements.items) {
      parts.push(nfr.statement);
    }
    for (const vc of spec.visualConstraints.items) {
      parts.push(vc.statement);
      if (vc.bindingLevel === 'MANDATORY') {
        if (/\b(?:no|never|avoid|exclude|forbid|prohibit|ban|without)\b/i.test(vc.statement)) {
          exclusions.push(vc.statement);
        }
      }
    }
    for (const tc of spec.technicalConstraints.constraints) {
      parts.push(tc.statement);
    }
  }

  return {
    corpus: parts.join(' | '),
    exclusions: dedupeStrings(exclusions),
  };
}

export function extractLayoutConstraints(
  decision: DesignDecisionRecord,
  spec: ProductSpecification | undefined,
  typographySystem: TypographySystem | undefined,
  overrides: LayoutGenerationOverrides = {},
): ExtractedLayoutConstraints {
  const primaryDirection = decision.selectedDirectionIds[0] ?? 'VDIR-MINIMALIST';
  const secondaryDirection = decision.selectedDirectionIds[1];
  const productCategory = spec?.productContext.primaryCategory ?? decision.productName;
  const { corpus, exclusions } = collectCorpus(decision, spec, overrides);
  const exclText = exclusions.join(' | ');
  const fullCheckText = `${exclText} | ${corpus}`;

  const direction: 'ltr' | 'rtl' =
    overrides.direction ??
    typographySystem?.provenance.direction ??
    (RTL_CUE_RE.test(corpus) ? 'rtl' : 'ltr');

  const contradictions: string[] = [];
  if (
    overrides.direction &&
    typographySystem &&
    overrides.direction !== typographySystem.provenance.direction
  ) {
    contradictions.push(
      `Requested layout direction '${overrides.direction}' conflicts with TypographySystem direction '${typographySystem.provenance.direction}'.`,
    );
  }

  const hasDashboard =
    DATA_TABLE_RE.test(corpus) ||
    primaryDirection === 'VDIR-DATA-DENSE' ||
    primaryDirection === 'VDIR-INDUSTRIAL';
  const hasDataTables =
    /\b(?:table|tabular|ledger|spreadsheet|invoice|monitoring|telemetry|matrix)\b/i.test(corpus) ||
    primaryDirection === 'VDIR-DATA-DENSE';
  const hasCodeOrDocs = DOCS_CODE_RE.test(corpus) || primaryDirection === 'VDIR-TECHNICAL';
  const hasEditorialLongform =
    EDITORIAL_RE.test(corpus) ||
    primaryDirection === 'VDIR-EDITORIAL' ||
    primaryDirection === 'VDIR-LUXURY';
  const hasFormsOrCheckout = FORMS_RE.test(corpus) || primaryDirection === 'VDIR-CONSUMER';
  const hasSidebarNav =
    hasDashboard ||
    hasCodeOrDocs ||
    /\b(?:sidebar|workspace|nav(?:igation)?\s+rail|tree|docs)\b/i.test(corpus);
  const narrowContainerEmbedded = overrides.narrowContainerEmbedded ?? NARROW_EMBED_RE.test(corpus);
  const desktopDenseWorkstation =
    overrides.desktopDenseWorkstation ??
    (DESKTOP_WORKSTATION_RE.test(corpus) && !/\bmobile[- ]first\b/i.test(corpus));

  // Contextual density & base unit (4px/8px treated as contextual, never universal law)
  let densityMode: 'compact' | 'balanced' | 'spacious';
  if (overrides.densityMode) {
    densityMode = overrides.densityMode;
  } else if (
    primaryDirection === 'VDIR-DATA-DENSE' ||
    primaryDirection === 'VDIR-INDUSTRIAL' ||
    desktopDenseWorkstation
  ) {
    densityMode = 'compact';
  } else if (
    primaryDirection === 'VDIR-LUXURY' ||
    primaryDirection === 'VDIR-EDITORIAL' ||
    primaryDirection === 'VDIR-MINIMALIST'
  ) {
    densityMode = 'spacious';
  } else {
    densityMode = 'balanced';
  }

  let scaleKind: '4px-8px' | 'modular' | 'compact-operational' | 'custom';
  if (overrides.scaleKind) {
    scaleKind = overrides.scaleKind;
  } else if (densityMode === 'compact') {
    scaleKind = 'compact-operational';
  } else if (
    primaryDirection === 'VDIR-LUXURY' ||
    primaryDirection === 'VDIR-EDITORIAL' ||
    primaryDirection === 'VDIR-EXPERIMENTAL'
  ) {
    scaleKind = 'modular';
  } else {
    scaleKind = '4px-8px';
  }

  const baseUnitPx =
    overrides.baseUnitPx ?? (densityMode === 'compact' ? 4 : scaleKind === 'modular' ? 4 : 8);

  const mobileFirst = overrides.mobileFirst ?? (desktopDenseWorkstation ? false : true);

  // Distinguish WCAG 2.2 AA SC 2.5.8 (24x24px) from AAA SC 2.5.5 / touch-first HIG (44x44px)
  const coarseTouch =
    /\b(?:mobile|touch|kiosk|consumer|tablet|field\s+app|accessibility[- ]first)\b/i.test(corpus) ||
    primaryDirection === 'VDIR-CONSUMER' ||
    primaryDirection === 'VDIR-PLAYFUL';
  const touchTargetMinPx = overrides.touchTargetMinPx ?? (coarseTouch ? 44 : 24);

  const prohibitedBento = hasActiveExclusion(fullCheckText, BENTO_SUBJ_RE);
  const prohibited12ColumnMonotony = hasActiveExclusion(fullCheckText, COL12_SUBJ_RE);
  const prohibitedCenteredBody = hasActiveExclusion(fullCheckText, CENTERED_BODY_SUBJ_RE);
  const prohibitedFixedPxContainers = hasActiveExclusion(fullCheckText, FIXED_PX_SUBJ_RE);
  const prohibitedFullBleed = hasActiveExclusion(fullCheckText, FULL_BLEED_SUBJ_RE);
  const prohibitedHorizontalScrollPage = hasActiveExclusion(fullCheckText, HORIZ_SCROLL_SUBJ_RE);

  return {
    productCategory,
    primaryDirection,
    secondaryDirection,
    corpus,
    direction,
    densityMode,
    scaleKind,
    baseUnitPx,
    mobileFirst,
    touchTargetMinPx,
    hasDataTables,
    hasCodeOrDocs,
    hasEditorialLongform,
    hasFormsOrCheckout,
    hasDashboard,
    hasSidebarNav,
    narrowContainerEmbedded,
    desktopDenseWorkstation,
    preservedExclusions: exclusions,
    prohibitedBento,
    prohibited12ColumnMonotony,
    prohibitedCenteredBody,
    prohibitedFixedPxContainers,
    prohibitedFullBleed,
    prohibitedHorizontalScrollPage,
    contradictions,
  };
}

interface DirectionLayoutProfile {
  shellMaxRem: number;
  mainMaxRem: number;
  marketingMaxRem: number;
  editorialMaxRem: number;
  docsMaxRem: number;
  dashboardMaxRem: number;
  formMaxRem: number;
  cardMaxRem: number;
  sidebarMaxRem: number;
  dialogMaxRem: number;
  bpRems: [number, number, number, number];
  bpNames: [string, string, string, string];
  majorGapPx: number;
  subGapPx: number;
  gutterPx: number;
  allowAsymmetry: boolean;
  heroCenterPreferred: boolean;
  primaryGridStrategy: GridSystemRule['strategy'];
  primaryGridColumns: number;
}

const DIRECTION_PROFILES: Record<string, DirectionLayoutProfile> = {
  'VDIR-EDITORIAL': {
    shellMaxRem: 78,
    mainMaxRem: 70,
    marketingMaxRem: 74,
    editorialMaxRem: 41,
    docsMaxRem: 46,
    dashboardMaxRem: 84,
    formMaxRem: 36,
    cardMaxRem: 28,
    sidebarMaxRem: 17,
    dialogMaxRem: 38,
    bpRems: [36, 52, 74, 92],
    bpNames: ['reading-split', 'margin-notes', 'editorial-wide', 'archive-canvas'],
    majorGapPx: 80,
    subGapPx: 40,
    gutterPx: 28,
    allowAsymmetry: true,
    heroCenterPreferred: false,
    primaryGridStrategy: 'editorial',
    primaryGridColumns: 8,
  },
  'VDIR-MINIMALIST': {
    shellMaxRem: 68,
    mainMaxRem: 60,
    marketingMaxRem: 66,
    editorialMaxRem: 40,
    docsMaxRem: 44,
    dashboardMaxRem: 78,
    formMaxRem: 34,
    cardMaxRem: 26,
    sidebarMaxRem: 15.5,
    dialogMaxRem: 34,
    bpRems: [38, 56, 72, 88],
    bpNames: ['stack-to-split', 'quiet-content', 'wide-margin', 'gallery-max'],
    majorGapPx: 88,
    subGapPx: 40,
    gutterPx: 24,
    allowAsymmetry: false,
    heroCenterPreferred: false,
    primaryGridStrategy: 'single-column',
    primaryGridColumns: 1,
  },
  'VDIR-SWISS': {
    shellMaxRem: 80,
    mainMaxRem: 76,
    marketingMaxRem: 78,
    editorialMaxRem: 42,
    docsMaxRem: 46,
    dashboardMaxRem: 88,
    formMaxRem: 36,
    cardMaxRem: 26,
    sidebarMaxRem: 16.5,
    dialogMaxRem: 36,
    bpRems: [40, 60, 80, 96],
    bpNames: ['grid-4col', 'grid-8col', 'grid-12col', 'swiss-wide'],
    majorGapPx: 64,
    subGapPx: 32,
    gutterPx: 24,
    allowAsymmetry: true,
    heroCenterPreferred: false,
    primaryGridStrategy: 'column',
    primaryGridColumns: 12,
  },
  'VDIR-BRUTALIST': {
    shellMaxRem: 90,
    mainMaxRem: 84,
    marketingMaxRem: 88,
    editorialMaxRem: 43,
    docsMaxRem: 48,
    dashboardMaxRem: 96,
    formMaxRem: 38,
    cardMaxRem: 30,
    sidebarMaxRem: 18,
    dialogMaxRem: 40,
    bpRems: [34, 54, 76, 98],
    bpNames: ['slab-split', 'raw-frame', 'broadsheet', 'poster-wall'],
    majorGapPx: 56,
    subGapPx: 24,
    gutterPx: 16,
    allowAsymmetry: true,
    heroCenterPreferred: false,
    primaryGridStrategy: 'asymmetric',
    primaryGridColumns: 6,
  },
  'VDIR-CORPORATE': {
    shellMaxRem: 80,
    mainMaxRem: 74,
    marketingMaxRem: 76,
    editorialMaxRem: 42,
    docsMaxRem: 46,
    dashboardMaxRem: 92,
    formMaxRem: 38,
    cardMaxRem: 27,
    sidebarMaxRem: 17,
    dialogMaxRem: 38,
    bpRems: [40, 58, 76, 94],
    bpNames: ['compact-shell', 'nav-expanded', 'workspace-full', 'enterprise-wide'],
    majorGapPx: 64,
    subGapPx: 32,
    gutterPx: 24,
    allowAsymmetry: false,
    heroCenterPreferred: false,
    primaryGridStrategy: 'content-driven-css-grid',
    primaryGridColumns: 4,
  },
  'VDIR-LUXURY': {
    shellMaxRem: 76,
    mainMaxRem: 68,
    marketingMaxRem: 74,
    editorialMaxRem: 39,
    docsMaxRem: 44,
    dashboardMaxRem: 80,
    formMaxRem: 34,
    cardMaxRem: 28,
    sidebarMaxRem: 16,
    dialogMaxRem: 38,
    bpRems: [38, 56, 78, 96],
    bpNames: ['atelier-split', 'lookbook-pair', 'salon-wide', 'gallery-bleed'],
    majorGapPx: 104,
    subGapPx: 48,
    gutterPx: 36,
    allowAsymmetry: true,
    heroCenterPreferred: true,
    primaryGridStrategy: 'asymmetric',
    primaryGridColumns: 5,
  },
  'VDIR-TECHNICAL': {
    shellMaxRem: 88,
    mainMaxRem: 78,
    marketingMaxRem: 76,
    editorialMaxRem: 44,
    docsMaxRem: 48,
    dashboardMaxRem: 96,
    formMaxRem: 40,
    cardMaxRem: 28,
    sidebarMaxRem: 17.5,
    dialogMaxRem: 42,
    bpRems: [42, 62, 82, 102],
    bpNames: ['docs-toc', 'sidebar-docs', 'dual-pane', 'dev-wide'],
    majorGapPx: 48,
    subGapPx: 24,
    gutterPx: 20,
    allowAsymmetry: false,
    heroCenterPreferred: false,
    primaryGridStrategy: 'sidebar-main',
    primaryGridColumns: 3,
  },
  'VDIR-PLAYFUL': {
    shellMaxRem: 78,
    mainMaxRem: 72,
    marketingMaxRem: 74,
    editorialMaxRem: 40,
    docsMaxRem: 44,
    dashboardMaxRem: 84,
    formMaxRem: 35,
    cardMaxRem: 26,
    sidebarMaxRem: 16,
    dialogMaxRem: 36,
    bpRems: [36, 52, 72, 90],
    bpNames: ['card-pair', 'cluster-grid', 'stage-wide', 'canvas-max'],
    majorGapPx: 72,
    subGapPx: 32,
    gutterPx: 24,
    allowAsymmetry: true,
    heroCenterPreferred: true,
    primaryGridStrategy: 'content-driven-css-grid',
    primaryGridColumns: 3,
  },
  'VDIR-DATA-DENSE': {
    shellMaxRem: 110,
    mainMaxRem: 100,
    marketingMaxRem: 80,
    editorialMaxRem: 44,
    docsMaxRem: 46,
    dashboardMaxRem: 112,
    formMaxRem: 42,
    cardMaxRem: 24,
    sidebarMaxRem: 15,
    dialogMaxRem: 46,
    bpRems: [44, 64, 84, 108],
    bpNames: ['panel-stack', 'split-metrics', 'multi-pane', 'ops-ultrawide'],
    majorGapPx: 32,
    subGapPx: 16,
    gutterPx: 12,
    allowAsymmetry: false,
    heroCenterPreferred: false,
    primaryGridStrategy: 'dashboard',
    primaryGridColumns: 4,
  },
  'VDIR-EXPERIMENTAL': {
    shellMaxRem: 92,
    mainMaxRem: 84,
    marketingMaxRem: 88,
    editorialMaxRem: 41,
    docsMaxRem: 46,
    dashboardMaxRem: 96,
    formMaxRem: 36,
    cardMaxRem: 30,
    sidebarMaxRem: 18,
    dialogMaxRem: 40,
    bpRems: [37, 57, 79, 100],
    bpNames: ['offset-pair', 'canvas-split', 'experimental-stage', 'exhibition-wide'],
    majorGapPx: 76,
    subGapPx: 36,
    gutterPx: 28,
    allowAsymmetry: true,
    heroCenterPreferred: false,
    primaryGridStrategy: 'asymmetric',
    primaryGridColumns: 7,
  },
  'VDIR-CONSUMER': {
    shellMaxRem: 82,
    mainMaxRem: 76,
    marketingMaxRem: 78,
    editorialMaxRem: 41,
    docsMaxRem: 45,
    dashboardMaxRem: 88,
    formMaxRem: 36,
    cardMaxRem: 25,
    sidebarMaxRem: 16.5,
    dialogMaxRem: 36,
    bpRems: [36, 54, 74, 92],
    bpNames: ['thumb-pair', 'browse-grid', 'storefront-wide', 'catalog-max'],
    majorGapPx: 64,
    subGapPx: 28,
    gutterPx: 20,
    allowAsymmetry: false,
    heroCenterPreferred: false,
    primaryGridStrategy: 'content-driven-css-grid',
    primaryGridColumns: 4,
  },
  'VDIR-INDUSTRIAL': {
    shellMaxRem: 100,
    mainMaxRem: 94,
    marketingMaxRem: 82,
    editorialMaxRem: 44,
    docsMaxRem: 48,
    dashboardMaxRem: 104,
    formMaxRem: 40,
    cardMaxRem: 25,
    sidebarMaxRem: 16,
    dialogMaxRem: 44,
    bpRems: [42, 62, 82, 104],
    bpNames: ['bay-stack', 'control-split', 'console-wide', 'monitor-wall'],
    majorGapPx: 36,
    subGapPx: 18,
    gutterPx: 12,
    allowAsymmetry: false,
    heroCenterPreferred: false,
    primaryGridStrategy: 'dashboard',
    primaryGridColumns: 6,
  },
};

function getProfile(directionId: string): DirectionLayoutProfile {
  return DIRECTION_PROFILES[directionId] ?? DIRECTION_PROFILES['VDIR-MINIMALIST']!;
}

function getHybridProfile(constraints: ExtractedLayoutConstraints): DirectionLayoutProfile {
  const p = getProfile(constraints.primaryDirection);
  if (!constraints.secondaryDirection) return p;
  const s = getProfile(constraints.secondaryDirection);
  return {
    ...p,
    shellMaxRem: round2(p.shellMaxRem * 0.7 + s.shellMaxRem * 0.3),
    mainMaxRem: round2(p.mainMaxRem * 0.7 + s.mainMaxRem * 0.3),
    editorialMaxRem: round2(p.editorialMaxRem * 0.7 + s.editorialMaxRem * 0.3),
    majorGapPx: Math.round((p.majorGapPx * 0.7 + s.majorGapPx * 0.3) / 4) * 4,
    subGapPx: Math.round((p.subGapPx * 0.7 + s.subGapPx * 0.3) / 4) * 4,
    gutterPx: Math.round((p.gutterPx * 0.7 + s.gutterPx * 0.3) / 4) * 4,
    allowAsymmetry: p.allowAsymmetry || s.allowAsymmetry,
  };
}

function lookupTypographyMeasureRem(
  typographySystem: TypographySystem | undefined,
  context:
    | 'editorial-article'
    | 'documentation'
    | 'marketing-section'
    | 'form'
    | 'card'
    | 'dashboard-module',
): { maxWidthRem: number; ref: string; evidenceIds: string[] } | undefined {
  if (!typographySystem) return undefined;
  const match = typographySystem.readingMeasures.find((m) => m.context === context);
  if (!match) return undefined;
  return {
    maxWidthRem: match.maxWidthRem,
    ref: `${typographySystem.typographyId}:${match.context}`,
    evidenceIds: [...match.evidenceIds],
  };
}

export function buildContentWidthRules(
  constraints: ExtractedLayoutConstraints,
  typographySystem: TypographySystem | undefined,
  overrides: LayoutGenerationOverrides = {},
): ContentWidthRule[] {
  const prof = getHybridProfile(constraints);
  const typoEd = lookupTypographyMeasureRem(typographySystem, 'editorial-article');
  const typoDoc = lookupTypographyMeasureRem(typographySystem, 'documentation');
  const typoForm = lookupTypographyMeasureRem(typographySystem, 'form');
  const typoCard = lookupTypographyMeasureRem(typographySystem, 'card');
  const typoDash = lookupTypographyMeasureRem(typographySystem, 'dashboard-module');
  const typoMkt = lookupTypographyMeasureRem(typographySystem, 'marketing-section');

  const padRem =
    constraints.densityMode === 'compact' ? 1 : constraints.densityMode === 'spacious' ? 2.25 : 1.5;
  const shellMax = constraints.narrowContainerEmbedded ? 42 : prof.shellMaxRem;
  const availEmbeddedRem = shellMax - 2 * padRem;
  const capWidth = (w: number): number =>
    constraints.narrowContainerEmbedded ? round2(Math.min(w, availEmbeddedRem)) : w;

  const edMax = capWidth(typoEd?.maxWidthRem ?? prof.editorialMaxRem);
  const docMax = capWidth(typoDoc?.maxWidthRem ?? prof.docsMaxRem);
  const formMax = capWidth(typoForm?.maxWidthRem ?? prof.formMaxRem);
  const cardMax = capWidth(typoCard?.maxWidthRem ?? prof.cardMaxRem);
  const mktMax = capWidth(prof.marketingMaxRem);
  const mainMax = capWidth(prof.mainMaxRem);
  const dashMax = constraints.narrowContainerEmbedded
    ? availEmbeddedRem
    : Math.max(prof.dashboardMaxRem, typoDash?.maxWidthRem ?? 0);

  const strategyForShell: ContentWidthRule['strategy'] = constraints.prohibitedFixedPxContainers
    ? 'fluid'
    : 'constrained';

  const rules: ContentWidthRule[] = [
    {
      context: 'app-shell',
      widthKind: 'shell',
      strategy: strategyForShell,
      minWidthRem: 0,
      maxWidthRem: shellMax,
      cssExpression: constraints.prohibitedFixedPxContainers
        ? `min(100%, ${shellMax}rem)`
        : `min(100% - 2 * var(--space-gutter), ${shellMax}rem)`,
      rationale: `Outer shell width caps horizontal sprawl on ultrawide displays while remaining fluid down to the 320 CSS px (20rem) WCAG 2.2 SC 1.4.10 reflow reference viewport (not a minimum device width or proof of live reflow compliance).`,
      evidenceIds: ['EVID-LAY-001'],
    },
    {
      context: 'main-content',
      widthKind: 'shell',
      strategy: 'fluid',
      minWidthRem: 0,
      maxWidthRem: mainMax,
      cssExpression: `min(100%, ${mainMax}rem)`,
      rationale: `Primary content lane separates structural page framing from narrower reading columns so media and structured grids breathe independently.`,
      evidenceIds: ['EVID-LAY-001'],
    },
    {
      context: 'marketing',
      widthKind: 'shell',
      strategy: 'constrained',
      minWidthRem: 0,
      maxWidthRem: mktMax,
      cssExpression: `min(100%, ${mktMax}rem)`,
      ...(typoMkt ? { typographyMeasureRef: typoMkt.ref } : {}),
      rationale: `Marketing section shell accommodates paired visual + copy bands while inner prose remains capped by reading measure.`,
      evidenceIds: ['EVID-HCI-001', 'EVID-TYP-001'],
    },
    {
      context: 'editorial-article',
      widthKind: 'reading',
      strategy: 'constrained',
      minWidthRem: 0,
      maxWidthRem: edMax,
      cssExpression: `min(100%, ${edMax}rem)`,
      ...(typoEd ? { typographyMeasureRef: typoEd.ref } : {}),
      rationale: typoEd
        ? `Directly aligned with Phase 09.2 TypographySystem reading measure (${typoEd.ref}, ${edMax}rem) to avoid conflicting prose widths.`
        : `Constrained Latin prose measure heuristic (45–75ch contextual band; script-dependent for non-Latin) via fluid max-inline-size.`,
      evidenceIds: typoEd?.evidenceIds.length ? typoEd.evidenceIds : ['EVID-TYP-001'],
    },
    {
      context: 'documentation',
      widthKind: 'reading',
      strategy: 'constrained',
      minWidthRem: 0,
      maxWidthRem: docMax,
      cssExpression: `min(100%, ${docMax}rem)`,
      ...(typoDoc ? { typographyMeasureRef: typoDoc.ref } : {}),
      rationale: typoDoc
        ? `Aligned with Phase 09.2 documentation reading measure (${typoDoc.ref}, ${docMax}rem); code blocks and API tables use local scroll wrappers.`
        : `Slightly wider reading measure accommodates inline identifiers and references while keeping prose scannable.`,
      evidenceIds: typoDoc?.evidenceIds.length
        ? typoDoc.evidenceIds
        : ['EVID-TYP-001', 'EVID-LAY-001'],
    },
    {
      context: 'dashboard',
      widthKind: 'shell',
      strategy: 'fluid',
      minWidthRem: 0,
      maxWidthRem: dashMax,
      cssExpression: `min(100%, ${dashMax}rem)`,
      ...(typoDash ? { typographyMeasureRef: typoDash.ref } : {}),
      rationale: `Operational dashboards expand fluidly across wide monitors for tabular visibility and multi-pane scanning without locking minimum width.`,
      evidenceIds: ['EVID-DOM-001', 'EVID-LAY-001'],
    },
    {
      context: 'form',
      widthKind: 'reading',
      strategy: 'constrained',
      minWidthRem: 0,
      maxWidthRem: formMax,
      cssExpression: `min(100%, ${formMax}rem)`,
      ...(typoForm ? { typographyMeasureRef: typoForm.ref } : {}),
      rationale: `Single-column form constraint keeps labels, inputs, and inline error feedback aligned along a predictable vertical scanning axis.`,
      evidenceIds: ['EVID-SYS-004', 'EVID-HCI-001'],
    },
    {
      context: 'card',
      widthKind: 'component',
      strategy: 'intrinsic',
      minWidthRem: 14,
      maxWidthRem: cardMax,
      cssExpression: `minmax(min(100%, 14rem), ${cardMax}rem)`,
      ...(typoCard ? { typographyMeasureRef: typoCard.ref } : {}),
      rationale: `Component width uses intrinsic lower bound guarded by min(100%, 14rem) so narrow containers never overflow horizontally.`,
      evidenceIds: ['EVID-LAY-001'],
    },
    {
      context: 'sidebar',
      widthKind: 'grid-track',
      strategy: 'constrained',
      minWidthRem: 12,
      maxWidthRem: prof.sidebarMaxRem,
      cssExpression: `minmax(12rem, ${prof.sidebarMaxRem}rem)`,
      rationale: `Sidebar navigation track preserves readable labels on wide viewports and collapses into a drawer/disclosure below content-driven split breakpoint.`,
      evidenceIds: ['EVID-LAY-001'],
    },
    {
      context: 'dialog',
      widthKind: 'component',
      strategy: 'constrained',
      minWidthRem: 0,
      maxWidthRem: prof.dialogMaxRem,
      cssExpression: `min(calc(100% - 2rem), ${prof.dialogMaxRem}rem)`,
      rationale: `Modal dialog clamps cleanly inside mobile margins and respects viewport safe areas without overflowing short/landscape screens.`,
      evidenceIds: ['EVID-A11Y-003'],
    },
    {
      context: 'full-bleed',
      widthKind: 'full-bleed',
      strategy: constraints.prohibitedFullBleed ? 'constrained' : 'full-width',
      minWidthRem: 0,
      ...(constraints.prohibitedFullBleed ? { maxWidthRem: shellMax } : {}),
      cssExpression: constraints.prohibitedFullBleed ? `min(100%, ${shellMax}rem)` : '100%',
      rationale: constraints.prohibitedFullBleed
        ? `Full-bleed canvas edge-to-edge bands are excluded by user/spec constraint; clamped to outer shell (${shellMax}rem).`
        : `Background surfaces and 2D media bands may span viewport width while inner text content stays constrained to shell/reading rules.`,
      evidenceIds: ['EVID-LAY-001'],
    },
  ];

  if (overrides.customContentWidths?.length) {
    const byCtx = new Map(rules.map((r) => [r.context, r]));
    for (const ov of overrides.customContentWidths) {
      const base = byCtx.get(ov.context);
      if (base) {
        byCtx.set(ov.context, { ...base, ...ov });
      }
    }
    return [...byCtx.values()];
  }

  return rules;
}

export function buildGridSystems(
  constraints: ExtractedLayoutConstraints,
  overrides: LayoutGenerationOverrides = {},
  contentWidths?: ReadonlyArray<ContentWidthRule>,
): GridSystemRule[] {
  if (overrides.customGridSystems?.length) {
    return overrides.customGridSystems.map((g) => ({ ...g }));
  }

  const prof = getHybridProfile(constraints);
  const padPx =
    constraints.densityMode === 'compact' ? 16 : constraints.densityMode === 'spacious' ? 36 : 24;
  const shellMaxPx =
    (contentWidths?.find((w) => w.context === 'app-shell')?.maxWidthRem ?? prof.shellMaxRem) * 16;
  const edMax =
    contentWidths?.find((w) => w.context === 'editorial-article')?.maxWidthRem ??
    prof.editorialMaxRem;
  const edFlankPx = (shellMaxPx - 2 * padPx - edMax * 16 - 2 * prof.gutterPx) / 2;
  const editorial3TrackFeasible = !constraints.narrowContainerEmbedded && edFlankPx >= 12 * 16;
  const gutterPath = 'semantic.layout.gutter';
  const bp1 = prof.bpNames[0];
  const bp2 = prof.bpNames[1];
  const bp3 = prof.bpNames[2];

  const grids: GridSystemRule[] = [];

  // Primary page/content grid — genuinely tailored by direction, container space & exclusions (never blind 12-col!)
  if (constraints.narrowContainerEmbedded) {
    grids.push({
      name: 'embedded-single-column',
      purpose:
        'Single-column intrinsic flow sized safely inside a narrow padded embedded container.',
      strategy: 'single-column',
      columns: 1,
      trackTemplate: 'minmax(0, 1fr)',
      gutterTokenPath: gutterPath,
      gutterPxNominal: Math.min(16, prof.gutterPx),
      spans: [
        {
          slot: 'embedded-flow',
          spanColumns: 1,
          rationale: 'Eliminates horizontal overflow inside narrow iframe/widget containers.',
        },
      ],
      responsiveTransitions: [
        {
          atBreakpoint: 'base',
          columns: 1,
          trackTemplate: 'minmax(0, 1fr)',
          rationale: 'Single column throughout narrow embedded slot.',
        },
      ],
      logicalDomOrderPreserved: true,
      allowAsymmetry: false,
      subgridRecommended: false,
      nestedGridSafe: true,
      rationale:
        'Container width minus inline padding cannot safely hold multi-track editorial/dashboard columns without compressing content below readable minimums.',
    });
  } else if (prof.primaryGridStrategy === 'column' && !constraints.prohibited12ColumnMonotony) {
    grids.push({
      name: 'primary-page-grid',
      purpose:
        'Disciplined proportional page grid supporting asymmetrical 4+8 and 5+7 compositions.',
      strategy: 'column',
      columns: 12,
      trackTemplate: 'repeat(12, minmax(0, 1fr))',
      gutterTokenPath: gutterPath,
      gutterPxNominal: prof.gutterPx,
      minItemWidthRem: 4,
      spans: [
        {
          slot: 'lead-summary',
          startColumn: 1,
          spanColumns: 4,
          rationale: 'Compact anchoring column.',
        },
        {
          slot: 'primary-stage',
          startColumn: 5,
          spanColumns: 8,
          rationale: 'Main visual and prose area.',
        },
      ],
      responsiveTransitions: [
        {
          atBreakpoint: 'base',
          columns: 1,
          trackTemplate: 'minmax(0, 1fr)',
          rationale: 'Single column reflow on narrow viewports.',
        },
        {
          atBreakpoint: bp1,
          columns: 4,
          trackTemplate: 'repeat(4, minmax(0, 1fr))',
          rationale: 'Intermediate proportional subdivision.',
        },
        {
          atBreakpoint: bp2,
          columns: 8,
          trackTemplate: 'repeat(8, minmax(0, 1fr))',
          rationale: 'Tablet split grid.',
        },
        {
          atBreakpoint: bp3,
          columns: 12,
          trackTemplate: 'repeat(12, minmax(0, 1fr))',
          rationale: 'Full 12-column Swiss alignment justified by multi-span asymmetric modules.',
        },
      ],
      logicalDomOrderPreserved: true,
      allowAsymmetry: prof.allowAsymmetry,
      subgridRecommended: true,
      nestedGridSafe: true,
      rationale:
        '12-column grid is explicitly justified here by Swiss-inspired multi-span editorial alignment (not applied blindly across unrelated apps).',
    });
  } else if (
    (prof.primaryGridStrategy === 'editorial' ||
      (constraints.hasEditorialLongform && !constraints.hasDashboard)) &&
    editorial3TrackFeasible
  ) {
    grids.push({
      name: 'editorial-article-grid',
      purpose:
        'Reading-first layout with optional margin-note rail and wide figure breakout tracks.',
      strategy: 'editorial',
      columns: 3,
      trackTemplate: `minmax(0, 1fr) minmax(0, ${edMax}rem) minmax(0, 1fr)`,
      gutterTokenPath: gutterPath,
      gutterPxNominal: prof.gutterPx,
      minItemWidthRem: 12,
      spans: [
        {
          slot: 'prose',
          startColumn: 2,
          spanColumns: 1,
          rationale: 'Central prose keeps optimal reading line length.',
        },
        {
          slot: 'margin-note',
          startColumn: 3,
          spanColumns: 1,
          rationale: 'Secondary annotations sit in outer track without disrupting reading flow.',
        },
        {
          slot: 'breakout-figure',
          startColumn: 1,
          spanColumns: 3,
          rationale: 'High-impact photography/charts expand cleanly across all three tracks.',
        },
      ],
      responsiveTransitions: [
        {
          atBreakpoint: 'base',
          columns: 1,
          trackTemplate: 'minmax(0, 1fr)',
          rationale: 'Inline flow keeps margin notes below relevant paragraphs.',
        },
        {
          atBreakpoint: bp2,
          columns: 3,
          trackTemplate: `minmax(0, 1fr) minmax(0, ${edMax}rem) minmax(0, 1fr)`,
          rationale: 'Flanking whitespace unlocks true editorial breakout tracks.',
        },
      ],
      logicalDomOrderPreserved: true,
      allowAsymmetry: true,
      subgridRecommended: false,
      nestedGridSafe: true,
      rationale:
        'Named editorial 3-track grid outperforms a rigid 12-column system for long-form reading clarity and figure breakouts.',
    });
  } else if (prof.primaryGridStrategy === 'dashboard' || constraints.hasDashboard) {
    grids.push({
      name: 'operational-panel-grid',
      purpose:
        'Multi-pane operational canvas scaling metrics and tabular panels intrinsically without bento clichés.',
      strategy: 'dashboard',
      columns: Math.max(2, Math.min(6, prof.primaryGridColumns)),
      trackTemplate: `repeat(auto-fit, minmax(min(100%, 16rem), 1fr))`,
      gutterTokenPath: gutterPath,
      gutterPxNominal: prof.gutterPx,
      minItemWidthRem: 16,
      spans: [
        {
          slot: 'kpi-strip',
          startColumn: 1,
          spanColumns: 1,
          rationale: 'Single track prevents cramped metric truncation.',
        },
        {
          slot: 'primary-table-panel',
          startColumn: 1,
          spanColumns: 2,
          rationale: 'Data tables span two tracks when available.',
        },
      ],
      responsiveTransitions: [
        {
          atBreakpoint: 'base',
          columns: 1,
          trackTemplate: 'minmax(0, 1fr)',
          rationale: 'Linear stacked panels on narrow screens.',
        },
        {
          atBreakpoint: bp1,
          columns: 2,
          trackTemplate: 'repeat(2, minmax(0, 1fr))',
          rationale: 'Paired metric/chart rows.',
        },
        {
          atBreakpoint: bp3,
          columns: Math.max(2, Math.min(6, prof.primaryGridColumns)),
          trackTemplate: `repeat(${Math.max(2, Math.min(6, prof.primaryGridColumns))}, minmax(0, 1fr))`,
          rationale: 'Wide-screen operational overview without forcing decorative bento asymmetry.',
        },
      ],
      logicalDomOrderPreserved: true,
      allowAsymmetry: false,
      subgridRecommended: true,
      nestedGridSafe: true,
      rationale:
        'Content-sized dashboard grid matches real panel widths and tabular data needs while avoiding gratuitous bento mosaics.',
    });
  } else if (prof.primaryGridStrategy === 'asymmetric' && !constraints.prohibitedBento) {
    grids.push({
      name: 'asymmetric-feature-grid',
      purpose:
        'Intentional asymmetric pairing between anchor content and supporting visual/copy column.',
      strategy: 'asymmetric',
      columns: prof.primaryGridColumns,
      trackTemplate: `repeat(${prof.primaryGridColumns}, minmax(0, 1fr))`,
      gutterTokenPath: gutterPath,
      gutterPxNominal: prof.gutterPx,
      minItemWidthRem: 6,
      spans: [
        {
          slot: 'anchor-column',
          startColumn: 1,
          spanColumns: Math.max(2, Math.floor(prof.primaryGridColumns * 0.6)),
          rationale: 'Dominant focal area establishes clear hierarchy.',
        },
        {
          slot: 'counterweight',
          startColumn: Math.max(3, Math.floor(prof.primaryGridColumns * 0.6) + 1),
          spanColumns: Math.max(
            1,
            prof.primaryGridColumns - Math.max(2, Math.floor(prof.primaryGridColumns * 0.6)),
          ),
          rationale: 'Quiet counterweight holds supporting metadata or imagery.',
        },
      ],
      responsiveTransitions: [
        {
          atBreakpoint: 'base',
          columns: 1,
          trackTemplate: 'minmax(0, 1fr)',
          rationale: 'Logical reading order preserved vertically on small screens.',
        },
        {
          atBreakpoint: bp2,
          columns: prof.primaryGridColumns,
          trackTemplate: `repeat(${prof.primaryGridColumns}, minmax(0, 1fr))`,
          rationale: 'Asymmetry activates only when viewport supports balanced whitespace.',
        },
      ],
      logicalDomOrderPreserved: true,
      allowAsymmetry: true,
      subgridRecommended: false,
      nestedGridSafe: true,
      rationale:
        'Non-12-column asymmetric subdivision delivers strong directional voice without defaulting to generic 12-column templates.',
    });
  } else if (prof.primaryGridStrategy === 'single-column') {
    grids.push({
      name: 'focused-single-column',
      purpose:
        'Calm vertical flow for minimalist or focus-sensitive interfaces eliminating visual competition.',
      strategy: 'single-column',
      columns: 1,
      trackTemplate: 'minmax(0, 1fr)',
      gutterTokenPath: gutterPath,
      gutterPxNominal: prof.gutterPx,
      spans: [
        { slot: 'primary-flow', spanColumns: 1, rationale: 'Uninterrupted vertical progression.' },
      ],
      responsiveTransitions: [
        {
          atBreakpoint: 'base',
          columns: 1,
          trackTemplate: 'minmax(0, 1fr)',
          rationale:
            'Consistent single-column hierarchy across breakpoints with wider margins on large displays.',
        },
      ],
      logicalDomOrderPreserved: true,
      allowAsymmetry: false,
      subgridRecommended: false,
      nestedGridSafe: true,
      rationale:
        'Single-column flow removes arbitrary grid scaffolding where focused comprehension matters most.',
    });
  } else {
    grids.push({
      name: 'content-driven-grid',
      purpose: 'Auto-fitting CSS Grid adapting track count to actual item minimum inline size.',
      strategy: 'content-driven-css-grid',
      columns: Math.max(2, Math.min(4, prof.primaryGridColumns)),
      trackTemplate: 'repeat(auto-fit, minmax(min(100%, 16rem), 1fr))',
      gutterTokenPath: gutterPath,
      gutterPxNominal: prof.gutterPx,
      minItemWidthRem: 16,
      spans: [
        {
          slot: 'content-item',
          spanColumns: 1,
          rationale: 'Each item grows cleanly without awkward orphan compression.',
        },
      ],
      responsiveTransitions: [
        {
          atBreakpoint: 'base',
          columns: 1,
          trackTemplate: 'minmax(0, 1fr)',
          rationale: 'Zero horizontal overflow below 16rem.',
        },
        {
          atBreakpoint: bp1,
          columns: 2,
          trackTemplate: 'repeat(2, minmax(0, 1fr))',
          rationale: 'Natural 2-up pairing when container supports >= 34rem.',
        },
        {
          atBreakpoint: bp2,
          columns: Math.max(2, Math.min(4, prof.primaryGridColumns)),
          trackTemplate: `repeat(auto-fit, minmax(min(100%, 16rem), 1fr))`,
          rationale: 'Intrinsic expansion up to shell maximum.',
        },
      ],
      logicalDomOrderPreserved: true,
      allowAsymmetry: false,
      subgridRecommended: true,
      nestedGridSafe: true,
      rationale:
        'Content-driven repeat(auto-fit, minmax(...)) eliminates brittle viewport breakpoint micromanagement.',
    });
  }

  // Secondary structural grid: sidebar-main when app/docs/dashboard warrants navigation rail
  if (constraints.hasSidebarNav && !constraints.narrowContainerEmbedded) {
    grids.push({
      name: 'sidebar-main-shell',
      purpose: 'App/documentation navigation rail paired with fluid primary workspace.',
      strategy: 'sidebar-main',
      columns: 2,
      trackTemplate: `minmax(12rem, ${prof.sidebarMaxRem}rem) minmax(0, 1fr)`,
      gutterTokenPath: 'semantic.layout.section-gap',
      gutterPxNominal: prof.gutterPx,
      spans: [
        {
          slot: 'nav-rail',
          startColumn: 1,
          spanColumns: 1,
          rationale: 'Persistent logical-start navigation rail.',
        },
        {
          slot: 'workspace',
          startColumn: 2,
          spanColumns: 1,
          rationale: 'Fluid primary area guarded by minmax(0, 1fr) against child overflow.',
        },
      ],
      responsiveTransitions: [
        {
          atBreakpoint: 'base',
          columns: 1,
          trackTemplate: 'minmax(0, 1fr)',
          rationale: 'Sidebar collapses to accessible drawer/disclosure below split breakpoint.',
        },
        {
          atBreakpoint: bp2,
          columns: 2,
          trackTemplate: `minmax(12rem, ${prof.sidebarMaxRem}rem) minmax(0, 1fr)`,
          rationale:
            'Side-by-side rail activates only when workspace keeps comfortable inline size.',
        },
      ],
      logicalDomOrderPreserved: true,
      allowAsymmetry: true,
      subgridRecommended: false,
      nestedGridSafe: true,
      rationale:
        'Using minmax(0, 1fr) prevents wide code blocks or tables inside the main pane from blowing out the shell.',
    });
  }

  // Utility intrinsic grid for cards/collections (never bento when prohibited)
  grids.push({
    name: 'collection-intrinsic-grid',
    purpose: 'Reusable card/module collection grid governed by minimum legible item width.',
    strategy: 'intrinsic-auto',
    columns: 4,
    trackTemplate: 'repeat(auto-fill, minmax(min(100%, 15rem), 1fr))',
    gutterTokenPath: gutterPath,
    gutterPxNominal: prof.gutterPx,
    minItemWidthRem: 15,
    spans: [
      {
        slot: 'card-item',
        spanColumns: 1,
        rationale: 'Consistent card proportions without forced empty-slot distortion.',
      },
    ],
    responsiveTransitions: [
      {
        atBreakpoint: 'base',
        columns: 1,
        trackTemplate: 'minmax(0, 1fr)',
        rationale: 'Single column inside narrow containers or embedded widgets.',
      },
      {
        atBreakpoint: bp1,
        columns: 2,
        trackTemplate: 'repeat(auto-fill, minmax(min(100%, 15rem), 1fr))',
        rationale: 'Fluid wrapping driven by available container width.',
      },
    ],
    logicalDomOrderPreserved: true,
    allowAsymmetry: false,
    subgridRecommended: true,
    nestedGridSafe: true,
    rationale:
      'auto-fill keeps card widths predictable even when the collection contains fewer items than the maximum row capacity; subgrid aligns card footers cleanly.',
  });

  // Linear flex utility for toolbars, chips, and inline action groups
  grids.push({
    name: 'toolbar-flex-linear',
    purpose: 'One-dimensional wrapping row for actions, filters, tabs, and breadcrumb clusters.',
    strategy: 'flex-linear',
    columns: 1,
    trackTemplate: 'flex-wrap: wrap; align-items: center;',
    gutterTokenPath: 'semantic.space.inline-sm',
    gutterPxNominal: Math.max(8, Math.round(prof.gutterPx * 0.5)),
    spans: [
      {
        slot: 'action-item',
        spanColumns: 1,
        rationale: 'Natural intrinsic item width wraps cleanly on zoom/resize.',
      },
    ],
    responsiveTransitions: [
      {
        atBreakpoint: 'base',
        columns: 1,
        trackTemplate: 'flex-wrap: wrap; align-items: center;',
        rationale: 'Wrapping avoids clipping actions at 200%-400% zoom.',
      },
    ],
    logicalDomOrderPreserved: true,
    allowAsymmetry: false,
    subgridRecommended: false,
    nestedGridSafe: true,
    rationale:
      '1D flex-wrap outperforms CSS Grid for variable-width buttons, chips, and navigation links.',
  });

  return grids;
}

export function buildSpacingScale(
  constraints: ExtractedLayoutConstraints,
  overrides: LayoutGenerationOverrides = {},
): {
  densityMode: 'compact' | 'balanced' | 'spacious';
  scaleKind: '4px-8px' | 'modular' | 'compact-operational' | 'custom';
  baseUnitPx: number;
  touchTargetMinPx: number;
  rationale: string;
  steps: SpacingStepInternal[];
  semanticRoles: SpacingSemanticInternal[];
} {
  let rawSteps: Array<{ name: string; valuePx: number; usage: string }>;

  if (overrides.customSpacingSteps?.length) {
    rawSteps = overrides.customSpacingSteps.map((s) => ({ ...s }));
  } else if (constraints.densityMode === 'compact') {
    rawSteps = [
      { name: '0', valuePx: 0, usage: 'Reset / flush hairline joins.' },
      { name: '1', valuePx: 2, usage: 'Tight optical nudge between micro-badges and icons.' },
      {
        name: '2',
        valuePx: 4,
        usage: 'Compact inline icon-to-label gap and table cell tight padding.',
      },
      { name: '3', valuePx: 6, usage: 'Operational control vertical micro-inset.' },
      { name: '4', valuePx: 8, usage: 'Default compact intra-component gap.' },
      { name: '5', valuePx: 12, usage: 'Compact card padding and toolbar cluster gutter.' },
      { name: '6', valuePx: 16, usage: 'Related control group separation and panel inset.' },
      {
        name: '7',
        valuePx: 24,
        usage: 'Subsection separation (also baseline AA target size reference).',
      },
      { name: '8', valuePx: 32, usage: 'Major dashboard band separation.' },
      {
        name: '9',
        valuePx: 44,
        usage: 'Enhanced touch-target size option (AAA SC 2.5.5 / mobile HIG).',
      },
      { name: '10', valuePx: 56, usage: 'Page shell outer vertical margin on large monitors.' },
    ];
  } else if (constraints.scaleKind === 'modular') {
    rawSteps = [
      { name: '0', valuePx: 0, usage: 'Flush alignment.' },
      { name: '1', valuePx: 4, usage: 'Hairline caption offset.' },
      { name: '2', valuePx: 8, usage: 'Tight inline icon/label spacing.' },
      { name: '3', valuePx: 12, usage: 'Small vertical stack inside metadata rows.' },
      { name: '4', valuePx: 16, usage: 'Default body paragraph rhythm baseline.' },
      { name: '5', valuePx: 24, usage: 'Form group separation and standard card inset.' },
      { name: '6', valuePx: 36, usage: 'Generous editorial subsection breathing room.' },
      { name: '7', valuePx: 48, usage: 'Featured card/figure vertical buffer.' },
      { name: '8', valuePx: 64, usage: 'Primary editorial band gap.' },
      { name: '9', valuePx: 88, usage: 'Major narrative chapter separation.' },
      { name: '10', valuePx: 112, usage: 'Hero/gallery top-and-bottom theatrical breathing room.' },
    ];
  } else {
    rawSteps = [
      { name: '0', valuePx: 0, usage: 'Flush joins and resets.' },
      { name: '1', valuePx: 4, usage: 'Fine 4px sub-increment for optical alignment and badges.' },
      { name: '2', valuePx: 8, usage: 'Base inline gap for controls and tight stacks.' },
      { name: '3', valuePx: 12, usage: 'Intermediate gap for dense forms and list rows.' },
      { name: '4', valuePx: 16, usage: 'Standard component padding and paragraph rhythm.' },
      { name: '5', valuePx: 24, usage: 'Card inset, gutter baseline, and subsection offset.' },
      { name: '6', valuePx: 32, usage: 'Group-level separation inside page regions.' },
      { name: '7', valuePx: 48, usage: 'Expanded container padding on desktop viewports.' },
      { name: '8', valuePx: 64, usage: 'Major section break on balanced pages.' },
      { name: '9', valuePx: 80, usage: 'Hero and marquee band buffer.' },
      { name: '10', valuePx: 96, usage: 'Wide-viewport editorial/marketing vertical cadence.' },
    ];
  }

  const steps: SpacingStepInternal[] = rawSteps.map((s) => ({
    name: s.name,
    tokenPath: `primitive.space.${s.name}`,
    valuePx: s.valuePx,
    valueRem: pxToRem(s.valuePx),
    usage: s.usage,
  }));

  const pickNearest = (targetPx: number): SpacingStepInternal => {
    let best = steps[0]!;
    let bestDiff = Math.abs(best.valuePx - targetPx);
    for (const s of steps) {
      const diff = Math.abs(s.valuePx - targetPx);
      if (diff < bestDiff) {
        best = s;
        bestDiff = diff;
      }
    }
    return best;
  };

  const prof = getHybridProfile(constraints);
  const inlineSm = pickNearest(constraints.densityMode === 'compact' ? 4 : 8);
  const inlineMd = pickNearest(constraints.densityMode === 'compact' ? 8 : 12);
  const stackSm = pickNearest(constraints.densityMode === 'compact' ? 6 : 12);
  const stackMd = pickNearest(constraints.densityMode === 'compact' ? 12 : 16);
  const stackLg = pickNearest(constraints.densityMode === 'compact' ? 16 : 24);
  const cardPad = pickNearest(
    constraints.densityMode === 'compact' ? 12 : constraints.densityMode === 'spacious' ? 32 : 24,
  );
  const containerPad = pickNearest(
    constraints.densityMode === 'compact' ? 16 : constraints.densityMode === 'spacious' ? 36 : 24,
  );
  const gutter = pickNearest(prof.gutterPx);
  const sectionGap = pickNearest(prof.majorGapPx);
  const subSectionGap = pickNearest(prof.subGapPx);

  const semanticRoles: SpacingSemanticInternal[] = [
    {
      role: 'inline-sm',
      tokenPath: 'semantic.space.inline-sm',
      primitiveRef: `{${inlineSm.tokenPath}}`,
      valuePx: inlineSm.valuePx,
      distinguishesTargetSize: false,
      rationale:
        'Compact inline icon-to-label gap; does NOT constrain interactive target hit area.',
    },
    {
      role: 'inline-md',
      tokenPath: 'semantic.space.inline-md',
      primitiveRef: `{${inlineMd.tokenPath}}`,
      valuePx: inlineMd.valuePx,
      distinguishesTargetSize: true,
      rationale:
        'Separation between adjacent controls so smaller icons maintain WCAG 2.2 SC 2.5.8 target-offset spacing when needed.',
    },
    {
      role: 'stack-sm',
      tokenPath: 'semantic.space.stack-sm',
      primitiveRef: `{${stackSm.tokenPath}}`,
      valuePx: stackSm.valuePx,
      distinguishesTargetSize: false,
      rationale:
        'Tight vertical pairing between labels and their associated inputs or headings and lead-ins.',
    },
    {
      role: 'stack-md',
      tokenPath: 'semantic.space.stack-md',
      primitiveRef: `{${stackMd.tokenPath}}`,
      valuePx: stackMd.valuePx,
      distinguishesTargetSize: false,
      rationale: 'Standard vertical separation between peer items or body paragraphs.',
    },
    {
      role: 'stack-lg',
      tokenPath: 'semantic.space.stack-lg',
      primitiveRef: `{${stackLg.tokenPath}}`,
      valuePx: stackLg.valuePx,
      distinguishesTargetSize: false,
      rationale: 'Clear separation between distinct form groups or content clusters.',
    },
    {
      role: 'card-padding',
      tokenPath: 'semantic.layout.card-padding',
      primitiveRef: `{${cardPad.tokenPath}}`,
      valuePx: cardPad.valuePx,
      distinguishesTargetSize: false,
      rationale: 'Default internal surface inset matched to direction density mode.',
    },
    {
      role: 'container-padding',
      tokenPath: 'semantic.layout.container-padding',
      primitiveRef: `{${containerPad.tokenPath}}`,
      valuePx: containerPad.valuePx,
      distinguishesTargetSize: false,
      rationale:
        'Outer page container inline margin preventing edge collision on narrow viewports.',
    },
    {
      role: 'gutter',
      tokenPath: 'semantic.layout.gutter',
      primitiveRef: `{${gutter.tokenPath}}`,
      valuePx: gutter.valuePx,
      distinguishesTargetSize: false,
      rationale: 'Default grid column/row gap aligned with primary direction rhythm.',
    },
    {
      role: 'subsection-gap',
      tokenPath: 'semantic.layout.subsection-gap',
      primitiveRef: `{${subSectionGap.tokenPath}}`,
      valuePx: subSectionGap.valuePx,
      distinguishesTargetSize: false,
      rationale: 'Intermediate break separating related subsections inside one major band.',
    },
    {
      role: 'section-gap',
      tokenPath: 'semantic.layout.section-gap',
      primitiveRef: `{${sectionGap.tokenPath}}`,
      valuePx: sectionGap.valuePx,
      distinguishesTargetSize: false,
      rationale:
        'Major band boundary delivering stronger separation than intra-section gaps (Gestalt proximity).',
    },
  ];

  const rationale =
    constraints.scaleKind === '4px-8px'
      ? `Contextual 4px/8px spatial progression (${constraints.densityMode}) chosen as a pragmatic heuristic (not a universal standard) — interactive target sizes are governed independently by touchTargetMinPx (${constraints.touchTargetMinPx}px).`
      : constraints.scaleKind === 'compact-operational'
        ? `Compact operational spacing progression prioritizes information scanning density while keeping interactive target sizes >= ${constraints.touchTargetMinPx}px independent from tight visual padding.`
        : `Modular non-uniform spacing scale (${constraints.densityMode}) creates stronger editorial contrast between micro-gaps and major band breaks; treated as contextual design guidance, not a universal law.`;

  return {
    densityMode: constraints.densityMode,
    scaleKind: constraints.scaleKind,
    baseUnitPx: constraints.baseUnitPx,
    touchTargetMinPx: constraints.touchTargetMinPx,
    rationale,
    steps,
    semanticRoles,
  };
}

export function buildResponsiveStrategy(
  constraints: ExtractedLayoutConstraints,
  contentWidths: ReadonlyArray<ContentWidthRule>,
  overrides: LayoutGenerationOverrides = {},
): {
  mobileFirst: boolean;
  contentDrivenBreakpoints: boolean;
  prefersCssOverJs: true;
  zoomSupportNote: string;
  rtlCompatible: true;
  orientationRestriction: 'none';
  intervalCoverageVerified: boolean;
  breakpoints: ResponsiveBreakpoint[];
  containers: ContainerThreshold[];
  fluidScales: FluidScaleToken[];
} {
  const prof = getHybridProfile(constraints);
  const edWidth = contentWidths.find((w) => w.context === 'editorial-article')?.maxWidthRem ?? 41;
  const sidebarWidth = contentWidths.find((w) => w.context === 'sidebar')?.maxWidthRem ?? 16;

  const breakpoints: ResponsiveBreakpoint[] = overrides.customBreakpoints?.length
    ? overrides.customBreakpoints.map((b) => ({ ...b }))
    : [
        {
          name: prof.bpNames[0],
          minWidth: `${prof.bpRems[0]}rem`,
          rationale: `Content-driven split where paired cards (2 x 15rem + gutter) or compact forms fit comfortably without truncation (base single-column applies unqueried down to 320px/20rem).`,
          contentDriven: true,
        },
        {
          name: prof.bpNames[1],
          minWidth: `${prof.bpRems[1]}rem`,
          rationale: `Content-driven transition allowing reading column (${edWidth}rem) + sidebar (${sidebarWidth}rem) or multi-column tables.`,
          contentDriven: true,
        },
        {
          name: prof.bpNames[2],
          minWidth: `${prof.bpRems[2]}rem`,
          rationale: `Desktop structural layout threshold aligned to ${constraints.primaryDirection} outer shell framing.`,
          contentDriven: true,
        },
        {
          name: prof.bpNames[3],
          minWidth: `${prof.bpRems[3]}rem`,
          rationale: `Wide-monitor ceiling threshold managing outer breathing room or expanded operational panes.`,
          contentDriven: true,
        },
      ];

  const containers: ContainerThreshold[] = overrides.customContainers?.length
    ? overrides.customContainers.map((c) => ({ ...c }))
    : [
        {
          name: 'card-compact',
          containerName: 'card-surface',
          minInlineSize: '18rem',
          rationale:
            'Switches card anatomy from stacked header/media to horizontal media-aside when container fits comfortably.',
        },
        {
          name: 'card-expanded',
          containerName: 'card-surface',
          minInlineSize: '30rem',
          rationale:
            'Enables metadata footer grid and inline actions inside wide reusable cards regardless of viewport width.',
        },
        {
          name: 'panel-split',
          containerName: 'data-panel',
          minInlineSize: '36rem',
          rationale:
            'Reflows filter toolbar and KPI summary alongside tabular content inside independent dashboard panels.',
        },
        {
          name: 'toolbar-inline',
          containerName: 'toolbar-region',
          minInlineSize: '28rem',
          rationale:
            'Promotes overflow menu actions to visible inline controls when toolbar container permits.',
        },
      ];

  const fluidScales: FluidScaleToken[] = overrides.customFluidScales?.length
    ? overrides.customFluidScales.map((f) => ({ ...f }))
    : [
        {
          id: buildTokenId('responsive', 'responsive.fluid.section-gap'),
          path: 'responsive.fluid.section-gap',
          min: `${pxToRem(Math.max(24, Math.round(prof.majorGapPx * 0.5)))}rem`,
          preferred: '4vw + 1rem',
          max: `${pxToRem(prof.majorGapPx)}rem`,
          $description:
            'Fluid major section vertical spacing interpolating gently between mobile and desktop without JS listeners.',
        },
        {
          id: buildTokenId('responsive', 'responsive.fluid.container-pad'),
          path: 'responsive.fluid.container-pad',
          min: '1rem',
          preferred: '2.5vw + 0.5rem',
          max: `${pxToRem(Math.min(48, Math.max(20, Math.round(prof.gutterPx * 1.4))))}rem`,
          $description:
            'Fluid inline shell padding eliminating abrupt breakpoint jumps while keeping 1rem minimum mobile margin.',
        },
        {
          id: buildTokenId('responsive', 'responsive.fluid.gutter'),
          path: 'responsive.fluid.gutter',
          min: `${pxToRem(Math.max(8, Math.round(prof.gutterPx * 0.6)))}rem`,
          preferred: '1.5vw + 0.5rem',
          max: `${pxToRem(prof.gutterPx)}rem`,
          $description:
            'Fluid grid gutter protecting narrow layouts from excessive horizontal whitespace loss.',
        },
      ];

  return {
    mobileFirst: constraints.mobileFirst,
    contentDrivenBreakpoints: true,
    prefersCssOverJs: true,
    zoomSupportNote:
      'rem-based breakpoints and fluid max-inline-size rules preserve WCAG 2.2 SC 1.4.10 reflow at 320px/400% zoom and SC 1.4.4 text resize; runtime browser verification remains required.',
    rtlCompatible: true,
    orientationRestriction: 'none',
    intervalCoverageVerified: true,
    breakpoints,
    containers,
    fluidScales,
  };
}

export function buildSectionRhythm(
  constraints: ExtractedLayoutConstraints,
  spacingSteps: ReadonlyArray<SpacingStepInternal>,
  typographySystem: TypographySystem | undefined,
): { rationale: string; rules: SectionRhythmRule[] } {
  const prof = getHybridProfile(constraints);
  const bodyStep = typographySystem?.typeScale.steps.find((s) => s.role === 'body');
  const bodyLinePx = bodyStep ? bodyStep.sizePxNominal * bodyStep.lineHeight : 24;

  const pickPx = (target: number): SpacingStepInternal => {
    let best = spacingSteps[0]!;
    for (const s of spacingSteps) {
      if (Math.abs(s.valuePx - target) < Math.abs(best.valuePx - target)) best = s;
    }
    return best;
  };

  const headingToContent = pickPx(Math.max(8, Math.round(bodyLinePx * 0.5)));
  const paraGroup = pickPx(Math.max(12, Math.round(bodyLinePx * 0.7)));
  const formGroup = pickPx(constraints.densityMode === 'compact' ? 16 : 24);
  const cardColl = pickPx(prof.gutterPx);
  const navBound = pickPx(constraints.densityMode === 'compact' ? 16 : 28);
  const subSection = pickPx(Math.max(headingToContent.valuePx + 12, prof.subGapPx));
  const majorSection = pickPx(Math.max(subSection.valuePx + 16, prof.majorGapPx));

  const rules: SectionRhythmRule[] = [
    {
      context: 'major-section',
      blockSpacingTokenPath: majorSection.tokenPath,
      valuePx: majorSection.valuePx,
      lineHeightMultipleHint: round2(majorSection.valuePx / bodyLinePx),
      rationale:
        'Clear top-level chapter/band separation establishes immediate macro scanning rhythm without uniform boxy gaps.',
    },
    {
      context: 'related-subsection',
      blockSpacingTokenPath: subSection.tokenPath,
      valuePx: subSection.valuePx,
      lineHeightMultipleHint: round2(subSection.valuePx / bodyLinePx),
      rationale:
        'Visibly smaller than major-section gaps so subordinate subsections visually belong to their parent band.',
    },
    {
      context: 'heading-to-content',
      blockSpacingTokenPath: headingToContent.tokenPath,
      valuePx: headingToContent.valuePx,
      lineHeightMultipleHint: round2(headingToContent.valuePx / bodyLinePx),
      rationale:
        'Tighter proximity binds headings firmly to the content they introduce (Gestalt law of proximity).',
    },
    {
      context: 'paragraph-group',
      blockSpacingTokenPath: paraGroup.tokenPath,
      valuePx: paraGroup.valuePx,
      lineHeightMultipleHint: round2(paraGroup.valuePx / bodyLinePx),
      rationale: bodyStep
        ? `Anchored to Phase 09.2 body line box (${round2(bodyLinePx)}px = ${bodyStep.sizePxNominal}px x ${bodyStep.lineHeight}) for continuous vertical rhythm.`
        : 'Anchored to nominal ~24px body line height to preserve comfortable paragraph distinction.',
    },
    {
      context: 'form-group',
      blockSpacingTokenPath: formGroup.tokenPath,
      valuePx: formGroup.valuePx,
      lineHeightMultipleHint: round2(formGroup.valuePx / bodyLinePx),
      rationale:
        'Separates distinct input clusters more strongly than label-to-input gaps to prevent misassociation.',
    },
    {
      context: 'card-collection',
      blockSpacingTokenPath: cardColl.tokenPath,
      valuePx: cardColl.valuePx,
      lineHeightMultipleHint: round2(cardColl.valuePx / bodyLinePx),
      rationale:
        'Matches grid gutter to preserve balanced horizontal-to-vertical spacing density inside collections.',
    },
    {
      context: 'navigation-boundary',
      blockSpacingTokenPath: navBound.tokenPath,
      valuePx: navBound.valuePx,
      lineHeightMultipleHint: round2(navBound.valuePx / bodyLinePx),
      rationale:
        'Establishes unambiguous breathing buffer separating persistent navigation chrome from page content.',
    },
  ];

  return {
    rationale: `Non-uniform vertical rhythm separates major bands (${majorSection.valuePx}px) > subsections (${subSection.valuePx}px) > paragraph groups (${paraGroup.valuePx}px) > heading-to-content (${headingToContent.valuePx}px), anchored to ${typographySystem ? `TypographySystem ${typographySystem.typographyId} body line-height` : 'nominal 1.5x body leading'}.`,
    rules,
  };
}

export function buildContainers(
  constraints: ExtractedLayoutConstraints,
  contentWidths: ReadonlyArray<ContentWidthRule>,
): ContainerRule[] {
  const byCtx = new Map(contentWidths.map((w) => [w.context, w]));
  const shellMax = byCtx.get('app-shell')?.maxWidthRem ?? 78;
  const readingMax = byCtx.get('editorial-article')?.maxWidthRem ?? 41;
  const cardMax = byCtx.get('card')?.maxWidthRem ?? 26;
  const formMax = byCtx.get('form')?.maxWidthRem ?? 36;
  const dialogMax = byCtx.get('dialog')?.maxWidthRem ?? 38;

  const containers: ContainerRule[] = [
    {
      role: 'page-shell',
      minInlineSize: '0',
      maxInlineSize: `${shellMax}rem`,
      inlinePaddingTokenPath: 'semantic.layout.container-padding',
      nestedPaddingGuard:
        'Direct child full-bleed bands reset inline padding via negative margin or outer-track placement; avoid double horizontal guttering.',
      overflowInline: 'intrinsic-shrink',
      useIndiscriminateOverflowHidden: false,
      intrinsicSizing: true,
      fullBleedAllowed: !constraints.prohibitedFullBleed,
      safeAreaAware: true,
      rtlLogicalProperties: true,
      rationale:
        'Root structural wrapper uses logical padding-inline plus env(safe-area-inset-inline-*) on notched devices without rigid min-width locks.',
    },
    {
      role: 'reading-column',
      minInlineSize: '0',
      maxInlineSize: `${readingMax}rem`,
      inlinePaddingTokenPath: 'semantic.space.stack-sm',
      nestedPaddingGuard:
        'Suppress redundant inline padding when already nested inside page-shell padding.',
      overflowInline: 'wrap-break-word',
      useIndiscriminateOverflowHidden: false,
      intrinsicSizing: true,
      fullBleedAllowed: false,
      safeAreaAware: false,
      rtlLogicalProperties: true,
      rationale:
        'Prose wrapper allows long URLs/tokens to wrap safely (overflow-wrap: anywhere) instead of clipping or widening the viewport.',
    },
    {
      role: 'card-module',
      minInlineSize: '0',
      maxInlineSize: `${cardMax}rem`,
      inlinePaddingTokenPath: 'semantic.layout.card-padding',
      nestedPaddingGuard:
        'Nested sub-cards reduce padding one tier (card-padding -> stack-md) to avoid cramped box-in-box nesting.',
      overflowInline: 'wrap-break-word',
      useIndiscriminateOverflowHidden: false,
      intrinsicSizing: true,
      fullBleedAllowed: false,
      containerQueryName: 'card-surface',
      safeAreaAware: false,
      rtlLogicalProperties: true,
      rationale:
        'Declares container-type: inline-size so reusable cards adapt to their actual slot width inside sidebars, drawers, or wide grids.',
    },
    {
      role: 'data-table-wrapper',
      minInlineSize: '0',
      inlinePaddingTokenPath: 'primitive.space.0',
      nestedPaddingGuard:
        'Edge-to-edge inside parent card/panel; table cells own internal padding.',
      overflowInline: 'local-scroll-2d',
      useIndiscriminateOverflowHidden: false,
      intrinsicSizing: true,
      fullBleedAllowed: false,
      containerQueryName: 'data-panel',
      safeAreaAware: false,
      rtlLogicalProperties: true,
      rationale:
        'Data tables qualify for WCAG 2.2 SC 1.4.10 2D-layout exception and scroll strictly inside their own overflow-x: auto wrapper without forcing page scroll.',
    },
    {
      role: 'form-panel',
      minInlineSize: '0',
      maxInlineSize: `${formMax}rem`,
      inlinePaddingTokenPath: 'semantic.layout.card-padding',
      nestedPaddingGuard:
        'Inner fieldsets avoid stacking duplicate inline borders and padding layers.',
      overflowInline: 'wrap-break-word',
      useIndiscriminateOverflowHidden: false,
      intrinsicSizing: true,
      fullBleedAllowed: false,
      safeAreaAware: false,
      rtlLogicalProperties: true,
      rationale:
        'Keeps input groups readable and accessible while permitting long validation messages to wrap cleanly.',
    },
    {
      role: 'dialog-shell',
      minInlineSize: '0',
      maxInlineSize: `${dialogMax}rem`,
      inlinePaddingTokenPath: 'semantic.layout.card-padding',
      nestedPaddingGuard:
        'Scrollable body region preserves pinned header/footer padding without clipping focus rings.',
      overflowInline: 'wrap-break-word',
      useIndiscriminateOverflowHidden: false,
      intrinsicSizing: true,
      fullBleedAllowed: false,
      safeAreaAware: true,
      rtlLogicalProperties: true,
      rationale:
        'Dialogs clamp inside viewport height/width with safe-area insets and avoid clipping keyboard focus outlines.',
    },
    {
      role: 'toolbar-region',
      minInlineSize: '0',
      inlinePaddingTokenPath: 'semantic.space.inline-md',
      nestedPaddingGuard: 'Nested segmented groups share one horizontal padding envelope.',
      overflowInline: 'intrinsic-shrink',
      useIndiscriminateOverflowHidden: false,
      intrinsicSizing: true,
      fullBleedAllowed: false,
      containerQueryName: 'toolbar-region',
      safeAreaAware: false,
      rtlLogicalProperties: true,
      rationale:
        'Allows container-aware overflow collapsing without hiding keyboard-focusable controls offscreen.',
    },
  ];

  if (constraints.hasCodeOrDocs) {
    containers.push({
      role: 'code-block-wrapper',
      minInlineSize: '0',
      inlinePaddingTokenPath: 'semantic.space.stack-md',
      nestedPaddingGuard:
        'Inline code spans receive micro padding only; pre blocks manage own scroll viewport.',
      overflowInline: 'local-scroll-2d',
      useIndiscriminateOverflowHidden: false,
      intrinsicSizing: true,
      fullBleedAllowed: false,
      safeAreaAware: false,
      rtlLogicalProperties: true,
      rationale:
        'Preformatted code preserves syntactic indentation via local horizontal scroll and keyboard-focusable scroll region.',
    });
  }

  return containers;
}

export function buildAlignmentRules(
  constraints: ExtractedLayoutConstraints,
  overrides: LayoutGenerationOverrides = {},
): AlignmentRule[] {
  if (overrides.customAlignmentRules?.length) {
    return overrides.customAlignmentRules.map((a) => ({ ...a }));
  }

  const prof = getHybridProfile(constraints);
  const heroNote =
    prof.heroCenterPreferred && !constraints.prohibitedCenteredBody
      ? 'Display hero titles may opt into center alignment selectively; body prose always stays logical start-aligned.'
      : 'Logical start alignment anchors both headings and prose cleanly across LTR and RTL scripts.';

  return [
    {
      context: 'content',
      inlineAlign: 'start',
      blockAlign: 'start',
      usesLogicalProperties: true,
      opticalAdjustmentNote: heroNote,
      rationale:
        'Body content and paragraphs default to logical inline-start (left in LTR, right in RTL) as a scannability/readability convention — NOT a universal WCAG requirement.',
    },
    {
      context: 'grid',
      inlineAlign: 'stretch',
      blockAlign: 'stretch',
      usesLogicalProperties: true,
      rationale:
        'Peer grid items stretch across track inline/block bounds so card boundaries and aligned footers (via subgrid) feel intentional.',
    },
    {
      context: 'typography',
      inlineAlign: 'start',
      blockAlign: 'baseline',
      usesLogicalProperties: true,
      rationale:
        'Mixed-size headings, metadata, and inline links share a common typographic baseline aligned to logical start.',
    },
    {
      context: 'component',
      inlineAlign: 'start',
      blockAlign: 'center',
      usesLogicalProperties: true,
      rationale:
        'Controls such as buttons, list rows, and chips center icons and text along the cross axis while maintaining predictable start reading edges.',
    },
    {
      context: 'baseline',
      inlineAlign: 'start',
      blockAlign: 'baseline',
      usesLogicalProperties: true,
      opticalAdjustmentNote:
        'Use baseline alignment for label + input readout or price + currency unit pairs.',
      rationale:
        'Prevents vertical jitter when pairing different font sizes or weights in a single horizontal datum.',
    },
    {
      context: 'numeric',
      inlineAlign: 'end',
      blockAlign: 'baseline',
      usesLogicalProperties: true,
      opticalAdjustmentNote:
        'Pair with font-variant-numeric: tabular-nums (EVID-DOM-001) so decimal points and magnitudes scan vertically.',
      rationale:
        'Financial, KPI, and table numbers align to logical inline-end (right in LTR, left in RTL) as a tabular comparison convention (EVID-DOM-001) — NOT a universal WCAG requirement.',
    },
    {
      context: 'form-control',
      inlineAlign: 'start',
      blockAlign: 'center',
      usesLogicalProperties: true,
      rationale:
        'Labels, inputs, helper descriptions, and error messages share one logical start edge for rapid vertical eye traversal.',
    },
    {
      context: 'icon-text',
      inlineAlign: 'start',
      blockAlign: 'center',
      usesLogicalProperties: true,
      opticalAdjustmentNote:
        'Non-square icons may require <= 1px visual-center optical nudge while preserving logical inline-start order.',
      rationale:
        'Center-aligned cross axis keeps inline iconography optically balanced beside single-line labels.',
    },
    {
      context: 'responsive',
      inlineAlign: 'start',
      blockAlign: 'start',
      usesLogicalProperties: true,
      rationale:
        'Logical start/end alignment persists consistently across viewport shifts and LTR/RTL mirroring without hardcoded left/right overrides.',
    },
  ];
}
