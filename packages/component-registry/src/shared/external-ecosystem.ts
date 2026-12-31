import type { ComponentExternalReference } from '@uiforge/contracts';
import { deepFreeze } from './security.js';

/**
 * Curated references traced directly to Phase 02.4 (`sources.json`, `licenses.json`)
 * and Phase 02.5 selection/rejection registers.
 *
 * Every entry records `installedInWorkspace: false` honestly — referencing an external
 * ecosystem never implies the package is installed, bundled, or locally executable.
 */
const EXTERNAL_REFERENCES_RAW: ComponentExternalReference[] = [
  {
    candidateId: 'OS-COMP-01',
    sourceId: 'SRC-OS-COMP-01',
    name: 'shadcn-ui/ui',
    repositoryUrl: 'https://github.com/shadcn-ui/ui',
    operationalTier: 'TIER_B',
    selectionTier: 'TIER_0_CORE',
    registryEligibility: 'approved',
    licenseDisposition: 'eligible',
    spdxId: 'MIT',
    consumptionMode: 'SOURCE_COPY',
    installedInWorkspace: false,
    applicableCategories: [
      'navigation',
      'forms',
      'tables',
      'cards',
      'modals',
      'overlays',
      'data-display',
      'interactive',
    ],
    roleSummary:
      'Canonical source-copy component architecture blueprint (ADR-006); zero runtime coupling.',
  },
  {
    candidateId: 'OS-COMP-02',
    sourceId: 'SRC-OS-COMP-02',
    name: 'radix-ui/primitives',
    repositoryUrl: 'https://github.com/radix-ui/primitives',
    operationalTier: 'TIER_A',
    selectionTier: 'TIER_0_CORE',
    registryEligibility: 'approved',
    licenseDisposition: 'eligible',
    spdxId: 'MIT',
    consumptionMode: 'DEPENDENCY',
    installedInWorkspace: false,
    applicableCategories: ['navigation', 'modals', 'overlays', 'interactive', 'forms'],
    roleSummary:
      'Headless unstyled accessible React primitives for dialogs, menus, tooltips, popovers, and tabs.',
  },
  {
    candidateId: 'OS-COMP-03',
    sourceId: 'SRC-OS-COMP-03',
    name: 'adobe/react-spectrum',
    repositoryUrl: 'https://github.com/adobe/react-spectrum',
    operationalTier: 'TIER_A',
    selectionTier: 'TIER_0_CORE',
    registryEligibility: 'approved',
    licenseDisposition: 'eligible',
    spdxId: 'Apache-2.0',
    consumptionMode: 'DEPENDENCY',
    installedInWorkspace: false,
    applicableCategories: ['forms', 'tables', 'modals', 'overlays', 'interactive', 'navigation'],
    roleSummary:
      'React Aria interaction hooks, accessible state management, and touch/keyboard primitives.',
  },
  {
    candidateId: 'OS-COMP-04',
    sourceId: 'SRC-OS-COMP-04',
    name: 'tailwindlabs/headlessui',
    repositoryUrl: 'https://github.com/tailwindlabs/headlessui',
    operationalTier: 'TIER_B',
    selectionTier: 'TIER_1_ADJACENT',
    registryEligibility: 'approved',
    licenseDisposition: 'eligible',
    spdxId: 'MIT',
    consumptionMode: 'DEPENDENCY',
    installedInWorkspace: false,
    applicableCategories: ['modals', 'overlays', 'interactive', 'forms', 'navigation'],
    roleSummary: 'Optional Tailwind-aligned unstyled accessible controls.',
  },
  {
    candidateId: 'OS-COMP-13',
    sourceId: 'SRC-OS-COMP-13',
    name: 'ariakit/ariakit',
    repositoryUrl: 'https://github.com/ariakit/ariakit',
    operationalTier: 'TIER_B',
    selectionTier: 'TIER_1_ADJACENT',
    registryEligibility: 'approved',
    licenseDisposition: 'eligible',
    spdxId: 'MIT',
    consumptionMode: 'DEPENDENCY',
    installedInWorkspace: false,
    applicableCategories: ['modals', 'overlays', 'interactive', 'navigation'],
    roleSummary: 'Optional accessible unstyled dialog, composite widget, and menu primitives.',
  },
  {
    candidateId: 'OS-DASH-02',
    sourceId: 'SRC-OS-DASH-02',
    name: 'tremorlabs/tremor-raw',
    repositoryUrl: 'https://github.com/tremorlabs/tremor-raw',
    operationalTier: 'TIER_B',
    selectionTier: 'TIER_1_ADJACENT',
    registryEligibility: 'approved',
    licenseDisposition: 'eligible',
    spdxId: 'MIT',
    consumptionMode: 'SOURCE_COPY',
    installedInWorkspace: false,
    applicableCategories: ['dashboards', 'charts', 'cards', 'data-display'],
    roleSummary: 'Source-copy dashboard primitives aligned with Tailwind and semantic tokens.',
  },
  {
    candidateId: 'OS-DASH-03',
    sourceId: 'SRC-OS-DASH-03',
    name: 'TanStack/table',
    repositoryUrl: 'https://github.com/TanStack/table',
    operationalTier: 'TIER_A',
    selectionTier: 'TIER_0_CORE',
    registryEligibility: 'approved',
    licenseDisposition: 'eligible',
    spdxId: 'MIT',
    consumptionMode: 'DEPENDENCY',
    installedInWorkspace: false,
    applicableCategories: ['tables', 'dashboards', 'ecommerce'],
    roleSummary:
      'Headless table state machine for sorting, filtering, row selection, and pagination.',
  },
  {
    candidateId: 'OS-DASH-04',
    sourceId: 'SRC-OS-DASH-04',
    name: 'TanStack/virtual',
    repositoryUrl: 'https://github.com/TanStack/virtual',
    operationalTier: 'TIER_B',
    selectionTier: 'TIER_1_ADJACENT',
    registryEligibility: 'approved',
    licenseDisposition: 'eligible',
    spdxId: 'MIT',
    consumptionMode: 'DEPENDENCY',
    installedInWorkspace: false,
    applicableCategories: ['tables', 'data-display', 'dashboards'],
    roleSummary: 'Optional headless virtualization for high-row-count tables and lists.',
  },
  {
    candidateId: 'OS-DASH-05',
    sourceId: 'SRC-OS-DASH-05',
    name: 'react-grid-layout/react-grid-layout',
    repositoryUrl: 'https://github.com/react-grid-layout/react-grid-layout',
    operationalTier: 'TIER_C',
    selectionTier: 'TIER_2_OPTIONAL',
    registryEligibility: 'approved',
    licenseDisposition: 'eligible',
    spdxId: 'MIT',
    consumptionMode: 'DEPENDENCY',
    installedInWorkspace: false,
    applicableCategories: ['dashboards', 'interactive'],
    roleSummary: 'Optional user-rearrangeable dashboard widget grid adapter.',
    restrictionOrBlockReason:
      'Preliminary accessibility estimate (5.5/10 in Phase 02.5) requires 6-test keyboard/focus/live-region/touch/landmark/reduced-motion verification before production adoption.',
  },
  {
    candidateId: 'OS-CHRT-01',
    sourceId: 'SRC-OS-CHRT-01',
    name: 'recharts/recharts',
    repositoryUrl: 'https://github.com/recharts/recharts',
    operationalTier: 'TIER_A',
    selectionTier: 'TIER_0_CORE',
    registryEligibility: 'approved',
    licenseDisposition: 'eligible',
    spdxId: 'MIT',
    consumptionMode: 'DEPENDENCY',
    installedInWorkspace: false,
    applicableCategories: ['charts', 'dashboards'],
    roleSummary: 'Declarative React SVG charting library for standard business charts.',
  },
  {
    candidateId: 'OS-CHRT-04',
    sourceId: 'SRC-OS-CHRT-04',
    name: 'airbnb/visx',
    repositoryUrl: 'https://github.com/airbnb/visx',
    operationalTier: 'TIER_B',
    selectionTier: 'TIER_1_ADJACENT',
    registryEligibility: 'approved',
    licenseDisposition: 'eligible',
    spdxId: 'MIT',
    consumptionMode: 'DEPENDENCY',
    installedInWorkspace: false,
    applicableCategories: ['charts', 'dashboards'],
    roleSummary:
      'Low-level modular SVG visualization primitives (bundle size estimate remains preliminary).',
  },
  {
    candidateId: 'OS-CHRT-05',
    sourceId: 'SRC-OS-CHRT-05',
    name: 'chartjs/Chart.js',
    repositoryUrl: 'https://github.com/chartjs/Chart.js',
    operationalTier: 'TIER_C',
    selectionTier: 'TIER_2_OPTIONAL',
    registryEligibility: 'approved',
    licenseDisposition: 'eligible',
    spdxId: 'MIT',
    consumptionMode: 'DEPENDENCY',
    installedInWorkspace: false,
    applicableCategories: ['charts'],
    roleSummary: 'Optional canvas-based charting library for framework-agnostic visualizations.',
  },
  {
    candidateId: 'OS-CHRT-06',
    sourceId: 'SRC-OS-CHRT-06',
    name: 'observablehq/plot',
    repositoryUrl: 'https://github.com/observablehq/plot',
    operationalTier: 'TIER_C',
    selectionTier: 'TIER_2_OPTIONAL',
    registryEligibility: 'approved',
    licenseDisposition: 'eligible',
    spdxId: 'MIT',
    consumptionMode: 'DEPENDENCY',
    installedInWorkspace: false,
    applicableCategories: ['charts'],
    roleSummary: 'Optional exploratory statistical charting grammar.',
  },
  {
    candidateId: 'OS-ICON-01',
    sourceId: 'SRC-OS-ICON-01',
    name: 'lucide-icons/lucide',
    repositoryUrl: 'https://github.com/lucide-icons/lucide',
    operationalTier: 'TIER_A',
    selectionTier: 'TIER_0_CORE',
    registryEligibility: 'approved',
    licenseDisposition: 'eligible',
    spdxId: 'ISC',
    consumptionMode: 'DEPENDENCY',
    installedInWorkspace: false,
    applicableCategories: ['navigation', 'interactive', 'data-display', 'cards', 'forms'],
    roleSummary: 'Tree-shakeable SVG UI iconography reference (ISC license, not MIT).',
  },
  {
    candidateId: 'OS-MKT-04',
    sourceId: 'SRC-OS-MKT-04',
    name: 'cosscom/originui',
    repositoryUrl: 'https://github.com/cosscom/ui',
    operationalTier: 'TIER_B',
    selectionTier: 'TIER_1_ADJACENT',
    registryEligibility: 'approved',
    licenseDisposition: 'eligible',
    spdxId: 'MIT',
    consumptionMode: 'SOURCE_COPY',
    installedInWorkspace: false,
    applicableCategories: ['forms', 'cards', 'hero', 'pricing', 'interactive'],
    roleSummary: 'Optional source-copy Tailwind/React application building blocks.',
  },
  {
    candidateId: 'OS-LAYT-01',
    sourceId: 'SRC-OS-LAYT-01',
    name: 'bvaughn/react-resizable-panels',
    repositoryUrl: 'https://github.com/bvaughn/react-resizable-panels',
    operationalTier: 'TIER_A',
    selectionTier: 'TIER_0_CORE',
    registryEligibility: 'approved',
    licenseDisposition: 'eligible',
    spdxId: 'MIT',
    consumptionMode: 'DEPENDENCY',
    installedInWorkspace: false,
    applicableCategories: ['dashboards', 'navigation', 'interactive'],
    roleSummary: 'Accessible resizable split-panel layouts for workspaces and sidebars.',
  },
  {
    candidateId: 'OS-LAYT-03',
    sourceId: 'SRC-OS-LAYT-03',
    name: 'radix-ui/primitives (Aspect Ratio)',
    repositoryUrl: 'https://github.com/radix-ui/primitives',
    operationalTier: 'TIER_B',
    selectionTier: 'TIER_1_ADJACENT',
    registryEligibility: 'approved',
    licenseDisposition: 'eligible',
    spdxId: 'MIT',
    consumptionMode: 'DEPENDENCY',
    installedInWorkspace: false,
    applicableCategories: ['hero', 'cards', 'ecommerce'],
    roleSummary: 'Zero-CLS responsive aspect ratio primitive (distinct from OS-DASH-05).',
  },
  {
    candidateId: 'OS-ANIM-01',
    sourceId: 'SRC-OS-ANIM-01',
    name: 'motiondivision/motion',
    repositoryUrl: 'https://github.com/motiondivision/motion',
    operationalTier: 'TIER_A',
    selectionTier: 'TIER_0_CORE',
    registryEligibility: 'approved',
    licenseDisposition: 'eligible',
    spdxId: 'MIT',
    consumptionMode: 'DEPENDENCY',
    installedInWorkspace: false,
    applicableCategories: ['modals', 'overlays', 'interactive', 'hero'],
    roleSummary: 'Optional declarative motion library when CSS transitions are insufficient.',
  },
  {
    candidateId: 'OS-A11Y-08',
    sourceId: 'SRC-OS-A11Y-08',
    name: 'w3c/aria-practices',
    repositoryUrl: 'https://github.com/w3c/aria-practices',
    operationalTier: 'TIER_A',
    selectionTier: 'TIER_0_CORE',
    registryEligibility: 'approved',
    licenseDisposition: 'eligible',
    spdxId: 'MIT',
    consumptionMode: 'REFERENCE_ONLY',
    installedInWorkspace: false,
    applicableCategories: [
      'navigation',
      'forms',
      'tables',
      'modals',
      'overlays',
      'interactive',
      'data-display',
    ],
    roleSummary: 'W3C ARIA Authoring Practices Guide (APG) keyboard & interaction reference.',
  },
  {
    candidateId: 'OS-D2C-05',
    sourceId: 'SRC-OS-D2C-05',
    name: 'WICG/open-ui',
    repositoryUrl: 'https://github.com/WICG/open-ui',
    operationalTier: 'TIER_B',
    selectionTier: 'TIER_1_ADJACENT',
    registryEligibility: 'approved',
    licenseDisposition: 'eligible',
    spdxId: 'MIT',
    consumptionMode: 'REFERENCE_ONLY',
    installedInWorkspace: false,
    applicableCategories: ['forms', 'modals', 'overlays', 'interactive'],
    roleSummary: 'W3C Open UI reference specifications for evolving native browser controls.',
  },
  // --- BLOCKED / REJECTED TIER 5 CANDIDATES (NEVER RETURNED BY REGISTRY QUERIES) ---
  {
    candidateId: 'OS-COMP-15',
    sourceId: 'SRC-OS-COMP-15',
    name: 'saas-js/saas-ui',
    repositoryUrl: 'https://github.com/saas-js/saas-ui',
    operationalTier: 'TIER_C',
    selectionTier: 'TIER_5_REJECTED',
    registryEligibility: 'blocked',
    licenseDisposition: 'eligible',
    spdxId: 'MIT',
    consumptionMode: 'BLOCKED',
    installedInWorkspace: false,
    applicableCategories: ['dashboards', 'authentication', 'forms'],
    roleSummary: 'Quarantined Phase 02.5 rejected candidate.',
    restrictionOrBlockReason:
      'Blocked despite MIT community license due to commercial Pro upsell lock-in (Tier 5 Rejected).',
  },
  {
    candidateId: 'OS-MKT-08',
    sourceId: 'SRC-OS-MKT-08',
    name: 'aceternity/ui',
    operationalTier: 'TIER_D',
    selectionTier: 'TIER_5_REJECTED',
    registryEligibility: 'blocked',
    licenseDisposition: 'ineligible',
    spdxId: 'Commercial',
    consumptionMode: 'BLOCKED',
    installedInWorkspace: false,
    applicableCategories: ['hero', 'cards', 'interactive'],
    roleSummary: 'Quarantined Phase 02.5 rejected candidate.',
    restrictionOrBlockReason:
      'Blocked: proprietary commercial license prohibits redistribution, reselling, or platform embedding.',
  },
  {
    candidateId: 'OS-DASH-08',
    sourceId: 'SRC-OS-DASH-08',
    name: 'tabler/tabler-react',
    repositoryUrl: 'https://github.com/tabler/tabler-react',
    operationalTier: 'TIER_C',
    selectionTier: 'TIER_5_REJECTED',
    registryEligibility: 'blocked',
    licenseDisposition: 'eligible',
    spdxId: 'MIT',
    consumptionMode: 'BLOCKED',
    installedInWorkspace: false,
    applicableCategories: ['dashboards', 'tables', 'cards'],
    roleSummary: 'Quarantined Phase 02.5 rejected candidate.',
    restrictionOrBlockReason:
      'Blocked despite MIT license due to abandoned React 16 legacy wrapper incompatibility (Tier 5 Rejected).',
  },
  {
    candidateId: 'OS-ANIM-08',
    sourceId: 'SRC-OS-ANIM-08',
    name: 'remotion-dev/remotion',
    repositoryUrl: 'https://github.com/remotion-dev/remotion',
    operationalTier: 'TIER_D',
    selectionTier: 'TIER_5_REJECTED',
    registryEligibility: 'blocked',
    licenseDisposition: 'ineligible',
    spdxId: 'Remotion Commercial',
    consumptionMode: 'BLOCKED',
    installedInWorkspace: false,
    applicableCategories: ['hero'],
    roleSummary: 'Quarantined Phase 02.5 rejected candidate.',
    restrictionOrBlockReason:
      'Blocked: programmatic video rendering mission misfit and company-size commercial licensing restrictions.',
  },
  {
    candidateId: 'OS-D2C-08',
    sourceId: 'SRC-OS-D2C-08',
    name: 'locofy/locofy',
    operationalTier: 'TIER_D',
    selectionTier: 'TIER_5_REJECTED',
    registryEligibility: 'blocked',
    licenseDisposition: 'ineligible',
    spdxId: 'Commercial',
    consumptionMode: 'BLOCKED',
    installedInWorkspace: false,
    applicableCategories: ['hero', 'cards'],
    roleSummary: 'Quarantined Phase 02.5 rejected candidate.',
    restrictionOrBlockReason:
      'Blocked: closed proprietary SaaS platform with no open repository or license.',
  },
  {
    candidateId: 'OS-VREG-04',
    sourceId: 'SRC-OS-VREG-04',
    name: 'oblador/loki',
    operationalTier: 'TIER_C',
    selectionTier: 'TIER_5_REJECTED',
    registryEligibility: 'blocked',
    licenseDisposition: 'eligible',
    spdxId: 'MIT',
    consumptionMode: 'BLOCKED',
    installedInWorkspace: false,
    applicableCategories: [],
    roleSummary: 'Quarantined Phase 02.5 rejected candidate (visual regression tool).',
    restrictionOrBlockReason:
      'Blocked: excluded due to Playwright + Pixelmatch capability redundancy and Storybook coupling.',
  },
  {
    candidateId: 'OS-VREG-05',
    sourceId: 'SRC-OS-VREG-05',
    name: 'garris/BackstopJS',
    operationalTier: 'TIER_C',
    selectionTier: 'TIER_5_REJECTED',
    registryEligibility: 'blocked',
    licenseDisposition: 'eligible',
    spdxId: 'MIT',
    consumptionMode: 'BLOCKED',
    installedInWorkspace: false,
    applicableCategories: [],
    roleSummary: 'Quarantined Phase 02.5 rejected candidate (visual regression tool).',
    restrictionOrBlockReason:
      'Blocked: excluded due to Playwright + Pixelmatch capability redundancy.',
  },
];

export const PHASE02_EXTERNAL_REFERENCES: ReadonlyArray<ComponentExternalReference> = deepFreeze(
  structuredClone(
    EXTERNAL_REFERENCES_RAW.map((ref) => {
      const scorecardEligibility: ComponentExternalReference['scorecardEligibility'] =
        ref.registryEligibility === 'blocked'
          ? 'INELIGIBLE'
          : ref.candidateId === 'OS-DASH-05'
            ? 'RESTRICTED'
            : 'ELIGIBLE';
      return {
        ...ref,
        scorecardEligibility,
        sourceVersionStatus: 'UNVERIFIED_LATEST' as const,
        attributionRequired: true,
        redistributionNotes:
          ref.registryEligibility === 'blocked'
            ? 'Adoption, bundling, and redistribution prohibited under Phase 02.5 Tier 5 rejection.'
            : ref.consumptionMode === 'REFERENCE_ONLY'
              ? 'Reference-only material; do not copy protected source assets without explicit license review.'
              : `Preserve ${ref.spdxId} license & attribution notices when adopting upstream code.`,
      };
    }),
  ),
);

export const APPROVED_EXTERNAL_REFERENCE_MAP: ReadonlyMap<string, ComponentExternalReference> =
  new Map(
    PHASE02_EXTERNAL_REFERENCES.filter((r) => r.registryEligibility === 'approved').map((r) => [
      r.candidateId,
      r,
    ]),
  );

export const BLOCKED_EXTERNAL_REFERENCE_MAP: ReadonlyMap<string, ComponentExternalReference> =
  new Map(
    PHASE02_EXTERNAL_REFERENCES.filter((r) => r.registryEligibility === 'blocked').flatMap((r) => [
      [r.candidateId, r] as const,
      [r.sourceId, r] as const,
    ]),
  );

export function isExternalCandidateBlocked(candidateOrSourceId: string): boolean {
  return BLOCKED_EXTERNAL_REFERENCE_MAP.has(candidateOrSourceId.trim());
}

export function findBlockedExternalMatch(rawValue: string): ComponentExternalReference | undefined {
  const trimmed = rawValue.trim();
  if (!trimmed) return undefined;
  const direct = BLOCKED_EXTERNAL_REFERENCE_MAP.get(trimmed);
  if (direct) return direct;
  const norm = trimmed.toLowerCase().replace(/\/+$/, '');
  const normTokens = ` ${norm.replace(/[^a-z0-9]+/g, ' ').trim()} `;
  for (const ref of PHASE02_EXTERNAL_REFERENCES) {
    if (ref.registryEligibility !== 'blocked') continue;
    const cidTokens = ` ${ref.candidateId
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim()} `;
    const sidTokens = ` ${ref.sourceId
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim()} `;
    if (normTokens.includes(cidTokens) || normTokens.includes(sidTokens)) return ref;
    if (ref.repositoryUrl && norm.includes(ref.repositoryUrl.toLowerCase().replace(/\/+$/, ''))) {
      return ref;
    }
    const [ownerRaw, slugRaw] = ref.name.toLowerCase().split('/');
    const fullTokens = ` ${ref.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim()} `;
    const slugTokens = slugRaw ? ` ${slugRaw.replace(/[^a-z0-9]+/g, ' ').trim()} ` : '';
    const ownerTokens = ownerRaw ? ` ${ownerRaw.replace(/[^a-z0-9]+/g, ' ').trim()} ` : '';
    const collapsedSlug = slugRaw ? slugRaw.replace(/[^a-z0-9]+/g, '') : '';
    if (normTokens.includes(fullTokens)) return ref;
    if (
      slugRaw &&
      slugRaw.length >= 4 &&
      (normTokens.includes(slugTokens) ||
        (collapsedSlug.length >= 6 && norm.replace(/[^a-z0-9]+/g, '').includes(collapsedSlug)))
    ) {
      return ref;
    }
    // Handle repos with generic slugs like 'aceternity/ui' via distinctive owner name
    if (
      slugRaw &&
      slugRaw.length < 4 &&
      ownerRaw &&
      ownerRaw.length >= 5 &&
      normTokens.includes(ownerTokens)
    ) {
      return ref;
    }
  }
  return undefined;
}

export function getExternalReference(candidateId: string): ComponentExternalReference | undefined {
  return APPROVED_EXTERNAL_REFERENCE_MAP.get(candidateId.trim());
}
