import * as path from 'node:path';
import {
  classifyFileRole,
  compileAndMountReactDomHtml,
  computeBundleContentDigest,
  readBoundedLocalComponentDir,
  sha256Bytes,
  type ReactDomMountBundle,
  type SafeNormalizedFile,
} from '../../src/index.js';

export interface SpecimenDefinition {
  id: string;
  canonicalComponentId:
    | 'CMP-INT-BUTTON'
    | 'CMP-FORM-TEXT-INPUT'
    | 'CMP-NAV-TOPBAR'
    | 'CMP-CARD-METRIC'
    | 'CMP-TBL-SORTABLE'
    | 'CMP-MODL-DESTRUCTIVE-CONFIRM'
    | 'CMP-CHRT-BAR'
    | 'CMP-INT-DRAG-AND-DROP';
  dir: string;
  entryFile: string;
  componentName: string;
  interactionKind: 'button' | 'form' | 'nav' | 'card' | 'table' | 'modal' | 'chart' | 'stateful';
  states: string[];
  variants: string[];
  includeDarkTheme: boolean;
  includeRtl: boolean;
  defaultProps: Record<string, unknown>;
  positiveUsageFixture: string;
  negativeUsageFixture: string;
  compileReactBundle(options?: {
    filesOverride?: ReadonlyArray<SafeNormalizedFile>;
    sourceContentHashOverride?: string;
    propsOverride?: Record<string, unknown>;
    phase09CssVars?: string;
    designSystemHash?: string;
    dependencyLockfileHash?: string;
    styleOverrideCss?: string;
  }): Promise<ReactDomMountBundle>;
}

export function loadSafeFilesForSpecimen(dir: string, entryFile: string): SafeNormalizedFile[] {
  const fullDir = path.resolve(process.cwd(), 'packages/component-registry', dir);
  const raw = readBoundedLocalComponentDir(fullDir);
  return raw.map((r) => {
    const bytes =
      typeof r.content === 'string' ? Buffer.from(r.content, 'utf8') : Buffer.from(r.content);
    return {
      relativePath: r.relativePath,
      bytes,
      sha256: sha256Bytes(bytes),
      byteSize: bytes.byteLength,
      role: r.relativePath === entryFile ? 'entry' : classifyFileRole(r.relativePath),
    };
  });
}

function makeSpecimenDef(cfg: Omit<SpecimenDefinition, 'compileReactBundle'>): SpecimenDefinition {
  return {
    ...cfg,
    compileReactBundle: async (options = {}) => {
      const files = options.filesOverride ?? loadSafeFilesForSpecimen(cfg.dir, cfg.entryFile);
      const sourceContentHash =
        options.sourceContentHashOverride ?? computeBundleContentDigest(files);
      return compileAndMountReactDomHtml({
        title: `UIForge Specimen — ${cfg.componentName}`,
        entryFile: cfg.entryFile,
        exportName: cfg.componentName,
        props: options.propsOverride ?? cfg.defaultProps,
        files,
        sourceContentHash,
        ...(options.phase09CssVars ? { phase09CssVars: options.phase09CssVars } : {}),
        ...(options.designSystemHash ? { designSystemHash: options.designSystemHash } : {}),
        ...(options.dependencyLockfileHash
          ? { dependencyLockfileHash: options.dependencyLockfileHash }
          : {}),
        ...(options.styleOverrideCss ? { styleOverrideCss: options.styleOverrideCss } : {}),
      });
    },
  };
}

export const EIGHT_SPECIMENS: ReadonlyArray<SpecimenDefinition> = [
  makeSpecimenDef({
    id: 'spec-button',
    canonicalComponentId: 'CMP-INT-BUTTON',
    dir: 'fixtures/specimens/spec-button',
    entryFile: 'ActionButton.tsx',
    componentName: 'ActionButton',
    interactionKind: 'button',
    states: ['default', 'focus-visible', 'hover', 'disabled', 'loading'],
    variants: ['primary', 'secondary'],
    includeDarkTheme: true,
    includeRtl: false,
    defaultProps: { label: 'Save changes', variant: 'primary' },
    positiveUsageFixture: `import { ActionButton } from './ActionButton'; export const ok = <ActionButton label="Save" variant="secondary" />;`,
    negativeUsageFixture: `import { ActionButton } from './ActionButton'; export const bad = <ActionButton variant="ghost-invalid" />;`,
  }),
  makeSpecimenDef({
    id: 'spec-form',
    canonicalComponentId: 'CMP-FORM-TEXT-INPUT',
    dir: 'fixtures/specimens/spec-form',
    entryFile: 'ValidationForm.tsx',
    componentName: 'ValidationForm',
    interactionKind: 'form',
    states: ['default', 'error'],
    variants: ['standard'],
    includeDarkTheme: true,
    includeRtl: true,
    defaultProps: { emailLabel: 'Work email address', submitLabel: 'Save changes' },
    positiveUsageFixture: `import { ValidationForm } from './ValidationForm'; export const ok = <ValidationForm emailLabel="Work email" />;`,
    negativeUsageFixture: `import { ValidationForm } from './ValidationForm'; export const bad = <ValidationForm submitLabel={42} />;`,
  }),
  makeSpecimenDef({
    id: 'spec-nav',
    canonicalComponentId: 'CMP-NAV-TOPBAR',
    dir: 'fixtures/specimens/spec-nav',
    entryFile: 'SiteNavigation.tsx',
    componentName: 'SiteNavigation',
    interactionKind: 'nav',
    states: ['default', 'focus-visible'],
    variants: ['horizontal-wrap'],
    includeDarkTheme: false,
    includeRtl: true,
    defaultProps: {
      ariaLabel: 'Primary navigation',
      items: [
        { href: '#overview', label: 'Overview', current: true },
        { href: '#components', label: 'Components' },
        { href: '#reports', label: 'Reports' },
      ],
    },
    positiveUsageFixture: `import { SiteNavigation } from './SiteNavigation'; export const ok = <SiteNavigation ariaLabel="Primary" items={[{ href: '/', label: 'Home', current: true }]} />;`,
    negativeUsageFixture: `import { SiteNavigation } from './SiteNavigation'; export const bad = <SiteNavigation ariaLabel={123} items="bad" />;`,
  }),
  makeSpecimenDef({
    id: 'spec-card',
    canonicalComponentId: 'CMP-CARD-METRIC',
    dir: 'fixtures/specimens/spec-card',
    entryFile: 'MetricCard.tsx',
    componentName: 'MetricCard',
    interactionKind: 'card',
    states: ['default'],
    variants: ['standard'],
    includeDarkTheme: true,
    includeRtl: false,
    defaultProps: {
      title: 'Median Response Latency (International Region)',
      value: '42 ms',
      deltaLabel: '▼ 12% vs prior 7 days',
      status: 'positive',
    },
    positiveUsageFixture: `import { MetricCard } from './MetricCard'; export const ok = <MetricCard title="Latency" value="42 ms" status="positive" />;`,
    negativeUsageFixture: `import { MetricCard } from './MetricCard'; export const bad = <MetricCard title="Latency" value={99} status="unknown" />;`,
  }),
  makeSpecimenDef({
    id: 'spec-table',
    canonicalComponentId: 'CMP-TBL-SORTABLE',
    dir: 'fixtures/specimens/spec-table',
    entryFile: 'ResponsiveTable.tsx',
    componentName: 'ResponsiveTable',
    interactionKind: 'table',
    states: ['default'],
    variants: ['localized-scroll'],
    includeDarkTheme: false,
    includeRtl: true,
    defaultProps: {
      caption: 'Service Latency Summary',
      rows: [
        { id: '1', service: 'Auth API', region: 'us-east-1', latencyMs: 18 },
        { id: '2', service: 'Registry Sync', region: 'eu-central-1', latencyMs: 42 },
      ],
    },
    positiveUsageFixture: `import { ResponsiveTable } from './ResponsiveTable'; export const ok = <ResponsiveTable caption="Services" rows={[{ id: '1', service: 'Auth', region: 'us-east', latencyMs: 18 }]} />;`,
    negativeUsageFixture: `import { ResponsiveTable } from './ResponsiveTable'; export const bad = <ResponsiveTable caption="Services" rows={[{ id: '1', service: 'Auth', latencyMs: 'fast' }]} />;`,
  }),
  makeSpecimenDef({
    id: 'spec-modal',
    canonicalComponentId: 'CMP-MODL-DESTRUCTIVE-CONFIRM',
    dir: 'fixtures/specimens/spec-modal',
    entryFile: 'ConfirmModal.tsx',
    componentName: 'ConfirmModal',
    interactionKind: 'modal',
    states: ['default', 'open'],
    variants: ['destructive'],
    includeDarkTheme: false,
    includeRtl: false,
    defaultProps: {
      triggerLabel: 'Revoke API key',
      title: 'Revoke API key?',
      body: 'This action is permanent. Connected agents will stop authenticating immediately.',
    },
    positiveUsageFixture: `import { ConfirmModal } from './ConfirmModal'; export const ok = <ConfirmModal triggerLabel="Revoke" title="Revoke key?" body="Action cannot be undone." />;`,
    negativeUsageFixture: `import { ConfirmModal } from './ConfirmModal'; export const bad = <ConfirmModal triggerLabel="Revoke" title="Missing body" />;`,
  }),
  makeSpecimenDef({
    id: 'spec-chart',
    canonicalComponentId: 'CMP-CHRT-BAR',
    dir: 'fixtures/specimens/spec-chart',
    entryFile: 'AccessibleBarChart.tsx',
    componentName: 'AccessibleBarChart',
    interactionKind: 'chart',
    states: ['default'],
    variants: ['bar-summary'],
    includeDarkTheme: true,
    includeRtl: false,
    defaultProps: {
      title: 'Quarterly Latency (ms)',
      summary: 'Q1 42 ms, Q2 38 ms, Q3 31 ms, Q4 29 ms.',
      points: [
        { label: 'Q1', value: 42 },
        { label: 'Q2', value: 38 },
        { label: 'Q3', value: 31 },
        { label: 'Q4', value: 29 },
      ],
    },
    positiveUsageFixture: `import { AccessibleBarChart } from './AccessibleBarChart'; export const ok = <AccessibleBarChart title="Latency" summary="Q1 latency trend" points={[{ label: 'Jan', value: 40 }]} />;`,
    negativeUsageFixture: `import { AccessibleBarChart } from './AccessibleBarChart'; export const bad = <AccessibleBarChart title="Latency" points={[{ label: 'Jan', value: 'high' }]} />;`,
  }),
  makeSpecimenDef({
    id: 'spec-stateful',
    canonicalComponentId: 'CMP-INT-DRAG-AND-DROP',
    dir: 'fixtures/specimens/spec-stateful',
    entryFile: 'StatefulReorderList.tsx',
    componentName: 'StatefulReorderList',
    interactionKind: 'stateful',
    states: ['default'],
    variants: ['non-drag-accessible'],
    includeDarkTheme: false,
    includeRtl: false,
    defaultProps: {
      heading: 'Priority Queue',
      items: [
        { id: 'a', label: '1. Auth verification' },
        { id: 'b', label: '2. Billing webhook' },
      ],
    },
    positiveUsageFixture: `import { StatefulReorderList } from './StatefulReorderList'; export const ok = <StatefulReorderList heading="Queue" items={[{ id: 'a', label: 'First' }]} />;`,
    negativeUsageFixture: `import { StatefulReorderList } from './StatefulReorderList'; export const bad = <StatefulReorderList heading="Queue" items={[{ id: 1, label: 'First' }]} />;`,
  }),
];

/**
 * Bundles and mounts FOUR real `.tsx` specimen files (`ActionButton`, `MetricCard`,
 * `ResponsiveTable`, `SiteNavigation`) together via real `react@19.2.0` + `react-dom@19.2.0`
 * (`createRoot`) + `esbuild@0.28.2` inside ONE shared Phase 09 CSS-variable context!
 */
export async function buildIntegrationCompositionSpecimenBundle(
  designSystemCssVars?: string,
  designSystemHash?: string,
): Promise<ReactDomMountBundle> {
  const btn = loadSafeFilesForSpecimen('fixtures/specimens/spec-button', 'ActionButton.tsx');
  const card = loadSafeFilesForSpecimen('fixtures/specimens/spec-card', 'MetricCard.tsx');
  const tbl = loadSafeFilesForSpecimen('fixtures/specimens/spec-table', 'ResponsiveTable.tsx');
  const nav = loadSafeFilesForSpecimen('fixtures/specimens/spec-nav', 'SiteNavigation.tsx');

  const integrationEntry = `
import type { ReactElement } from 'react';
import { ActionButton } from './ActionButton';
import { MetricCard } from './MetricCard';
import { ResponsiveTable } from './ResponsiveTable';
import { SiteNavigation } from './SiteNavigation';

export function OperationsPage(): ReactElement {
  return (
    <div style={{ display: 'grid', gap: '16px', maxWidth: '1120px', marginInline: 'auto' }}>
      <SiteNavigation
        ariaLabel="Primary navigation"
        items={[
          { href: '#metrics', label: 'Metrics', current: true },
          { href: '#services', label: 'Services' },
        ]}
      />
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
        <h1 style={{ fontSize: '1.375rem', margin: 0 }}>Operations Dashboard</h1>
        <ActionButton label="Export report" variant="primary" />
      </div>
      <section id="metrics" aria-label="Key metrics" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px' }}>
        <MetricCard title="P95 Latency" value="42 ms" deltaLabel="Stable" status="positive" />
        <MetricCard title="Availability" value="99.98%" deltaLabel="SLA met" status="neutral" />
      </section>
      <section id="services" aria-label="Active services" style={{ minWidth: 0 }}>
        <ResponsiveTable
          caption="Active Services"
          rows={[
            { id: '1', service: 'Auth API', region: 'us-east-1', latencyMs: 18 },
            { id: '2', service: 'Registry Sync', region: 'eu-central-1', latencyMs: 42 },
          ]}
        />
      </section>
    </div>
  );
}
`;
  const entryBytes = Buffer.from(integrationEntry, 'utf8');
  const entryFile: SafeNormalizedFile = {
    relativePath: 'OperationsPage.tsx',
    bytes: entryBytes,
    sha256: sha256Bytes(entryBytes),
    byteSize: entryBytes.byteLength,
    role: 'entry',
  };
  const allFiles = [...btn, ...card, ...tbl, ...nav, entryFile];
  return compileAndMountReactDomHtml({
    title: 'UIForge Scenario E — Real React 19 Multi-Component Phase 09 Specimen',
    entryFile: 'OperationsPage.tsx',
    exportName: 'OperationsPage',
    props: {},
    files: allFiles,
    sourceContentHash: computeBundleContentDigest(allFiles),
    ...(designSystemCssVars ? { phase09CssVars: designSystemCssVars } : {}),
    ...(designSystemHash ? { designSystemHash } : {}),
  });
}
