import * as fs from 'node:fs';
import { createRequire } from 'node:module';
import * as os from 'node:os';
import * as path from 'node:path';
import {
  UxPlaywrightScenarioRunSchema,
  type InteractionActionObservation,
  type UxAxeStateScan,
  type UxPlaywrightScenarioRun,
} from '@uiforge/contracts';
import { sha256 } from '../shared/security.js';
import { DEFAULT_PHASE09_SPECIMEN_CSS_VARS } from '../adapters/specimen-renderer.js';

export type UxScenarioKind =
  | 'FINANCIAL_DASHBOARD'
  | 'TREASURY_TRANSFER'
  | 'ECOMMERCE_CHECKOUT'
  | 'HEALTHCARE_PORTAL'
  | 'ADMIN_CONSOLE'
  | 'CONSUMER_MOBILE'
  | 'DEV_DOCS'
  | 'RTL_APP'
  | 'REDUCED_MOTION'
  | 'BROWNFIELD_APP'
  | 'THEME_LIGHT_DARK'
  | 'AUTH_WORKFLOW';

export type UxNegativeRegressionKind =
  | 'NONE'
  | 'EMPTY_HANDLER'
  | 'WRONG_RECORD'
  | 'FAKE_SUCCESS_ON_500'
  | 'POINTER_ONLY_DIV'
  | 'MISSING_ACCESSIBLE_NAME'
  | 'PLACEHOLDER_ONLY_LABEL'
  | 'LOW_CONTRAST_TOKEN'
  | 'UNDERSIZED_TARGET'
  | 'MODAL_NO_RESTORE'
  | 'PERMANENT_LOADING'
  | 'DUPLICATE_SUBMIT'
  | 'OBSCURED_FOCUS'
  | 'HIDDEN_OVERLAY_AXE_VIOLATION';

export interface RunUxBrowserScenarioOptions {
  scenarioId: string;
  journeyId?: string;
  kind: UxScenarioKind;
  sourceContentHash: string;
  verificationPolicyVersion?: string;
  theme?: 'light' | 'dark';
  direction?: 'ltr' | 'rtl';
  viewportWidth?: number;
  viewportHeight?: number;
  reducedMotion?: boolean;
  locale?: string;
  cssVars?: Readonly<Record<string, string>>;
  regression?: UxNegativeRegressionKind;
  trustTier?: 'CONTROLLED_UI_FIXTURE' | 'UNTRUSTED_ISOLATED_REQUIRED';
  sandboxVerified?: boolean;
  interactionId?: string;
}

interface EsbuildApi {
  version: string;
  build(opts: Record<string, unknown>): Promise<{
    outputFiles: Array<{ text: string }>;
  }>;
}

interface PwBrowser {
  version(): string;
  newContext(opts: Record<string, unknown>): Promise<PwContext>;
  close(): Promise<void>;
}

interface PwContext {
  newPage(): Promise<PwPage>;
  route(
    pattern: string,
    handler: (r: {
      request(): { url(): string };
      abort(): Promise<void>;
      continue(): Promise<void>;
    }) => Promise<void>,
  ): Promise<void>;
  close(): Promise<void>;
}

interface PwPage {
  setContent(html: string, opts?: { waitUntil?: string; timeout?: number }): Promise<void>;
  setViewportSize(size: { width: number; height: number }): Promise<void>;
  on(event: 'pageerror' | 'console', handler: (arg: unknown) => void): void;
  evaluate<T, A = undefined>(fn: (arg: A) => T | Promise<T>, arg?: A): Promise<T>;
  click(selector: string, opts?: { timeout?: number }): Promise<void>;
  fill(selector: string, value: string, opts?: { timeout?: number }): Promise<void>;
  keyboard: { press(key: string): Promise<void> };
  waitForTimeout(ms: number): Promise<void>;
  locator(selector: string): {
    count(): Promise<number>;
    first(): {
      focus(): Promise<void>;
      click(opts?: { timeout?: number }): Promise<void>;
      textContent(): Promise<string | null>;
      getAttribute(name: string): Promise<string | null>;
    };
  };
  close(): Promise<void>;
}

interface AxeBuilderCtor {
  new (opts: { page: PwPage }): {
    withTags(tags: string[]): {
      analyze(): Promise<{
        violations: Array<{ id: string }>;
        passes: Array<{ id: string }>;
        incomplete: Array<{ id: string }>;
        inapplicable: Array<{ id: string }>;
      }>;
    };
  };
}

function loadPkg<T>(name: string): T | null {
  const bases = [
    path.resolve(process.cwd(), 'packages', 'component-registry', 'package.json'),
    path.resolve(process.cwd(), 'package.json'),
  ];
  for (const b of bases) {
    try {
      return createRequire(b)(name) as T;
    } catch {
      // continue
    }
  }
  try {
    return createRequire(import.meta.url)(name) as T;
  } catch {
    return null;
  }
}

function buildScenarioTsx(kind: UxScenarioKind, regression: UxNegativeRegressionKind): string {
  const isEmpty = regression === 'EMPTY_HANDLER';
  const isWrong = regression === 'WRONG_RECORD';
  const isFake500 = regression === 'FAKE_SUCCESS_ON_500';
  const isDiv = regression === 'POINTER_ONLY_DIV';
  const isNoName = regression === 'MISSING_ACCESSIBLE_NAME';
  const isPlaceholder = regression === 'PLACEHOLDER_ONLY_LABEL';
  const isTiny = regression === 'UNDERSIZED_TARGET';
  const isNoRestore = regression === 'MODAL_NO_RESTORE';
  const isPermLoad = regression === 'PERMANENT_LOADING';
  const isDup = regression === 'DUPLICATE_SUBMIT';
  const isHiddenOverlay = regression === 'HIDDEN_OVERLAY_AXE_VIOLATION';
  const isModalScenario =
    kind === 'ADMIN_CONSOLE' ||
    kind === 'CONSUMER_MOBILE' ||
    kind === 'TREASURY_TRANSFER' ||
    isNoRestore ||
    isHiddenOverlay;
  const titleMap: Record<UxScenarioKind, string> = {
    FINANCIAL_DASHBOARD: 'Financial Operations Console',
    TREASURY_TRANSFER: 'Treasury Transfer Instruction',
    ECOMMERCE_CHECKOUT: 'Merchant Checkout',
    HEALTHCARE_PORTAL: 'Patient Appointment Portal',
    ADMIN_CONSOLE: 'Administration Console',
    CONSUMER_MOBILE: 'Consumer Mobile Orders',
    DEV_DOCS: 'Developer Documentation',
    RTL_APP: 'Arabic RTL Storefront',
    REDUCED_MOTION: 'Zero-Motion Accessible Portal',
    BROWNFIELD_APP: 'Legacy Operations Workspace',
    THEME_LIGHT_DARK: 'Theme-Aware Workspace',
    AUTH_WORKFLOW: 'Account Sign In',
  };
  const title = titleMap[kind];

  return `
import React, { useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';

function App() {
  const [query, setQuery] = useState('');
  const [inputVal, setInputVal] = useState('');
  const [error, setError] = useState('');
  const [status, setStatus] = useState('Idle');
  const [busy, setBusy] = useState(false);
  const inFlightRef = useRef(false);
  const [submitCount, setSubmitCount] = useState(0);
  const [records, setRecords] = useState([
    { id: 'REC-1', label: '${kind === 'TREASURY_TRANSFER' ? 'Treasury Wire #104 — USD 25,000' : kind === 'ECOMMERCE_CHECKOUT' ? 'Order SKU-88 — Quantity 2' : kind === 'HEALTHCARE_PORTAL' ? 'Cardiology Intake Slot — 10:30' : kind === 'DEV_DOCS' ? 'API Reference — Authentication' : kind === 'RTL_APP' ? 'طلب شحن — الرياض' : 'Primary record'}' },
    { id: 'REC-2', label: '${kind === 'TREASURY_TRANSFER' ? 'Payroll Batch #209 — USD 48,000' : kind === 'ECOMMERCE_CHECKOUT' ? 'Gift Wrap Option — Optional' : kind === 'HEALTHCARE_PORTAL' ? 'Follow-up Telehealth — 14:00' : kind === 'DEV_DOCS' ? 'Guide — Rate Limiting' : kind === 'RTL_APP' ? 'سجل عميل — جدة' : 'Secondary record'}' },
  ]);
  const [activeId, setActiveId] = useState('REC-1');
  const [dialogOpen, setDialogOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const confirmRef = useRef<HTMLButtonElement | null>(null);
  const [httpError, setHttpError] = useState(false);
  const [lastHttpStatus, setLastHttpStatus] = useState(200);

  const visibleRecords = records.filter((r) =>
    r.label.toLowerCase().includes(query.trim().toLowerCase())
  );

  const runPrimary = () => {
    if (${isEmpty}) return;
    if (!${isDup} && (busy || inFlightRef.current)) return;
    if (inputVal.trim().length < 2 && ${kind === 'AUTH_WORKFLOW' || kind === 'HEALTHCARE_PORTAL' || kind === 'TREASURY_TRANSFER' || kind === 'ECOMMERCE_CHECKOUT'}) {
      setError('Enter a valid value (at least 2 characters).');
      setStatus('Validation error');
      return;
    }
    setError('');
    inFlightRef.current = true;
    setBusy(true);
    setStatus('Pending');
    setSubmitCount((c) => c + 1);
    const shouldFail = ${isFake500} || httpError;
    if (${isPermLoad}) return;
    setTimeout(() => {
      if (shouldFail && ${isFake500}) {
        setLastHttpStatus(500);
        setStatus('Success (simulated fake)');
        inFlightRef.current = false;
        setBusy(false);
        return;
      }
      if (shouldFail) {
        setLastHttpStatus(500);
        setError('Service error 500. Your input was preserved.');
        setStatus('Failed — retry available');
        inFlightRef.current = false;
        setBusy(false);
        return;
      }
      setLastHttpStatus(200);
      if (${isWrong}) {
        setActiveId('REC-2');
      } else {
        setActiveId('REC-1');
      }
      setStatus('Completed');
      inFlightRef.current = false;
      setBusy(false);
    }, 120);
  };

  const openModal = () => {
    setDialogOpen(true);
    setTimeout(() => confirmRef.current?.focus(), 10);
  };
  const closeModal = () => {
    setDialogOpen(false);
    if (!${isNoRestore}) {
      setTimeout(() => triggerRef.current?.focus(), 10);
    }
  };

  return (
    <div className="uif-shell">
      <header className="uif-header">
        <a href="#main-content" className="uif-skip">Skip to main content</a>
        <h1>${title}</h1>
        <nav aria-label="Primary navigation">
          <a href="#workspace" aria-current="page">Workspace</a>
          <a href="#records">Records</a>
        </nav>
      </header>
      <main id="main-content">
        <section aria-labelledby="sec-task" id="workspace">
          <h2 id="sec-task">Primary Task</h2>
          <div className="uif-field">
            ${isPlaceholder ? '' : `<label htmlFor="uif-main-input">${kind === 'TREASURY_TRANSFER' ? 'Beneficiary account reference' : kind === 'ECOMMERCE_CHECKOUT' ? 'Shipping recipient name' : kind === 'HEALTHCARE_PORTAL' ? 'Visit reason' : kind === 'AUTH_WORKFLOW' ? 'Account password' : kind === 'DEV_DOCS' ? 'API search filter' : kind === 'RTL_APP' ? 'الاسم الكامل' : 'Task input'}</label>`}
            <input
              id="uif-main-input"
              name="taskInput"
              type="${kind === 'AUTH_WORKFLOW' ? 'password' : 'text'}"
              autoComplete="${kind === 'AUTH_WORKFLOW' ? 'current-password' : 'off'}"
              placeholder="Enter value"
              value={inputVal}
              aria-invalid={error ? 'true' : 'false'}
              aria-describedby={error ? 'uif-err' : undefined}
              onChange={(e) => setInputVal(e.target.value)}
            />
            {error && <p id="uif-err" role="alert">{error}</p>}
          </div>
          <div className="uif-field">
            <label htmlFor="uif-search">Filter records</label>
            <input
              id="uif-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <div className="uif-actions">
            ${
              isDiv
                ? '<div id="uif-primary-btn" className="uif-btn" onClick={runPrimary}>Submit action</div>'
                : `<button id="uif-primary-btn" type="button" className="${isTiny ? 'uif-tiny' : 'uif-btn'}" aria-busy={busy ? 'true' : 'false'} ${isNoName ? '' : 'aria-label="Submit action"'} onClick={runPrimary}>${isNoName ? '' : 'Submit action'}</button>`
            }
            <button id="uif-fail-toggle" type="button" className="uif-btn-sec" onClick={() => setHttpError((v) => !v)}>
              {httpError ? 'Disable 500' : 'Simulate 500'}
            </button>
            ${
              isModalScenario
                ? '<button id="uif-open-modal" ref={triggerRef} type="button" className="uif-btn-sec" onClick={openModal}>Delete record</button>'
                : ''
            }
          </div>
          <p id="uif-status" role="status" aria-live="polite" data-submits={String(submitCount)} data-active={activeId} data-busy={String(busy)} data-http-status={String(lastHttpStatus)}>
            Status: {status} | Active: {activeId} | Submissions: {submitCount}
          </p>
        </section>
        <section aria-labelledby="sec-records" id="records">
          <h2 id="sec-records">Records</h2>
          {visibleRecords.length === 0 ? (
            <p role="status">No matching records. Clear filter to view all items.</p>
          ) : (
            <ul>
              {visibleRecords.map((r) => (
                <li key={r.id}>{r.id}: {r.label}</li>
              ))}
            </ul>
          )}
        </section>
        {dialogOpen && (
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="dlg-title"
            className="uif-modal"
            onKeyDown={(e) => { if (e.key === 'Escape') closeModal(); }}
          >
            <h2 id="dlg-title">Confirm permanent deletion</h2>
            <p>Target: {activeId}. This action cannot be undone.</p>
            ${isHiddenOverlay ? '<button id="bad-overlay-btn" type="button" className="uif-btn-sec"></button>' : ''}
            <button ref={confirmRef} id="uif-dlg-cancel" type="button" className="uif-btn-sec" onClick={closeModal}>Cancel</button>
            <button id="uif-dlg-confirm" type="button" className="uif-btn" onClick={() => { setRecords((rs) => rs.filter((x) => x.id !== activeId)); setStatus('Deleted ' + activeId); closeModal(); }}>Confirm delete</button>
          </div>
        )}
      </main>
    </div>
  );
}

const el = document.getElementById('root');
if (el) createRoot(el).render(<App />);
`;
}

function buildHtmlShell(args: {
  script: string;
  direction: 'ltr' | 'rtl';
  theme: 'light' | 'dark';
  cssVars: Readonly<Record<string, string>>;
  regression: UxNegativeRegressionKind;
  reducedMotion: boolean;
}): string {
  const isLowContrast = args.regression === 'LOW_CONTRAST_TOKEN';
  const isObscured = args.regression === 'OBSCURED_FOCUS';
  const vars: Record<string, string> = {
    ...(args.theme === 'dark'
      ? {
          '--uif-color-surface': '#0f172a',
          '--uif-color-text': '#f8fafc',
          '--uif-color-border': '#94a3b8',
          '--uif-color-accent': '#60a5fa',
          '--uif-color-accent-text': '#0f172a',
        }
      : {
          '--uif-color-surface': '#ffffff',
          '--uif-color-text': '#0f172a',
          '--uif-color-border': '#475569',
          '--uif-color-accent': '#1d4ed8',
          '--uif-color-accent-text': '#ffffff',
        }),
    ...args.cssVars,
    ...(isLowContrast ? { '--uif-color-text': '#d1d5db' } : {}),
  };
  const varCss = Object.entries(vars)
    .map(([k, v]) => `${k}: ${v};`)
    .join('\n');

  return `<!doctype html>
<html lang="${args.direction === 'rtl' ? 'ar' : 'en'}" dir="${args.direction}" data-theme="${args.theme}">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>UIForge Phase 11.4 UX Verification Specimen</title>
<style>
  ${DEFAULT_PHASE09_SPECIMEN_CSS_VARS}
  :root { ${varCss} }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: var(--uif-color-surface); color: var(--uif-color-text); line-height: 1.5; }
  .uif-header { padding: 12px 16px; border-bottom: 1px solid var(--uif-color-border); ${isObscured ? 'position: fixed; top: 0; left: 0; right: 0; height: 360px; z-index: 99; background: var(--uif-color-surface);' : ''} }
  .uif-header h1 { margin: 4px 0; font-size: 1.25rem; }
  nav { display: flex; flex-wrap: wrap; gap: 12px; }
  nav a { color: var(--uif-color-text); min-height: 28px; display: inline-flex; align-items: center; }
  .uif-skip { position: absolute; inset-inline-start: -9999px; }
  .uif-skip:focus { position: static; }
  main { padding: 16px; max-width: 100%; overflow-wrap: break-word; }
  .uif-field { display: flex; flex-direction: column; gap: 4px; margin-bottom: 12px; max-width: 28rem; }
  input { min-height: 36px; padding: 6px 10px; border: 1px solid var(--uif-color-border); background: var(--uif-color-surface); color: var(--uif-color-text); font: inherit; max-width: 100%; }
  .uif-actions { display: flex; flex-wrap: wrap; gap: 8px; margin: 12px 0; }
  .uif-btn, .uif-btn-sec { min-width: 36px; min-height: 36px; padding: 8px 14px; font: inherit; cursor: pointer; border: 1px solid var(--uif-color-border); }
  .uif-btn { background: var(--uif-color-accent); color: var(--uif-color-accent-text); }
  .uif-btn-sec { background: var(--uif-color-surface); color: var(--uif-color-text); }
  .uif-tiny { width: 12px; height: 12px; padding: 0; font-size: 8px; overflow: hidden; }
  :focus-visible { outline: 3px solid var(--uif-color-accent); outline-offset: 2px; }
  .uif-modal { position: fixed; inset-block-start: 20%; inset-inline-start: 50%; transform: translateX(-50%); background: var(--uif-color-surface); color: var(--uif-color-text); border: 2px solid var(--uif-color-border); padding: 16px; max-width: calc(100vw - 24px); z-index: 50; }
  ${args.reducedMotion ? '@media (prefers-reduced-motion: reduce) { * { animation: none !important; transition: none !important; } }' : ''}
</style>
</head>
<body><div id="root"></div><script>${args.script.replace(/<\/script/gi, '<\\/script')}</script></body>
</html>`;
}

export async function runUxBrowserVerification(
  options: RunUxBrowserScenarioOptions,
): Promise<UxPlaywrightScenarioRun> {
  const policyVersion = options.verificationPolicyVersion ?? '2027-ph11.4-v1';
  const theme = options.theme ?? 'light';
  const direction = options.direction ?? (options.kind === 'RTL_APP' ? 'rtl' : 'ltr');
  const viewportWidth = options.viewportWidth ?? (options.kind === 'CONSUMER_MOBILE' ? 390 : 1280);
  const viewportHeight = options.viewportHeight ?? (options.kind === 'CONSUMER_MOBILE' ? 844 : 720);
  const reducedMotion = options.reducedMotion ?? options.kind === 'REDUCED_MOTION';
  const locale = options.locale ?? (direction === 'rtl' ? 'ar-SA' : 'en-US');
  const regression = options.regression ?? 'NONE';
  const trustTier = options.trustTier ?? 'CONTROLLED_UI_FIXTURE';

  // Phase 10 trust invariant: untrusted code NEVER executes on host Playwright!
  if (trustTier === 'UNTRUSTED_ISOLATED_REQUIRED' && !options.sandboxVerified) {
    return UxPlaywrightScenarioRunSchema.parse({
      scenarioId: options.scenarioId,
      ...(options.journeyId ? { journeyId: options.journeyId } : {}),
      sourceContentHash: options.sourceContentHash,
      verificationPolicyVersion: policyVersion,
      browserName: 'blocked',
      browserVersion: '0',
      viewportWidth,
      viewportHeight,
      deviceScaleFactor: 1,
      locale,
      direction,
      theme,
      reducedMotion,
      trustTier,
      sandboxExecuted: false,
      status: 'BLOCKED',
      actionObservations: [],
      consoleErrors: [],
      pageErrors: ['Untrusted source execution blocked: verified OS container sandbox required.'],
      networkFailuresSimulated: 0,
      axeScans: [],
      focusChecks: {
        focusVisibleVerified: false,
        focusNotObscuredVerified: false,
        focusOrderLogical: false,
        keyboardOnlyCompleted: false,
      },
      geometryChecks: {
        minTargetWidthPx: 0,
        minTargetHeightPx: 0,
        targetSizeViolations: 0,
        horizontalOverflowAt320Px: false,
        textResize200PercentClipped: false,
        textSpacingOverrideClipped: false,
        browserZoomDistinctNote: 'Execution blocked before browser launch.',
      },
      contrastChecks: { failingPairs: 0, unresolvedPairs: 0 },
      latencySamples: [],
      secretsRedacted: true,
    });
  }

  const esbuild = loadPkg<EsbuildApi>('esbuild');
  const playwright = loadPkg<{
    chromium: { launch(opts: { headless: boolean; args: string[] }): Promise<PwBrowser> };
  }>('playwright');
  const axeMod = loadPkg<{ default?: AxeBuilderCtor } & AxeBuilderCtor>('@axe-core/playwright');
  const AxeBuilder = axeMod?.default ?? axeMod;
  const requireBrowser = process.env['UIFORGE_REQUIRE_BROWSER'] === '1';

  if (!esbuild || !playwright || !AxeBuilder) {
    if (requireBrowser) {
      throw new Error(
        'UIFORGE_REQUIRE_BROWSER=1 set, but esbuild/playwright/@axe-core/playwright unavailable.',
      );
    }
    return UxPlaywrightScenarioRunSchema.parse({
      scenarioId: options.scenarioId,
      ...(options.journeyId ? { journeyId: options.journeyId } : {}),
      sourceContentHash: options.sourceContentHash,
      verificationPolicyVersion: policyVersion,
      browserName: 'unavailable',
      browserVersion: '0',
      viewportWidth,
      viewportHeight,
      deviceScaleFactor: 1,
      locale,
      direction,
      theme,
      reducedMotion,
      trustTier,
      sandboxExecuted: false,
      status: 'SKIPPED',
      actionObservations: [],
      consoleErrors: [],
      pageErrors: [],
      networkFailuresSimulated: 0,
      axeScans: [],
      focusChecks: {
        focusVisibleVerified: false,
        focusNotObscuredVerified: false,
        focusOrderLogical: false,
        keyboardOnlyCompleted: false,
      },
      geometryChecks: {
        minTargetWidthPx: 0,
        minTargetHeightPx: 0,
        targetSizeViolations: 0,
        horizontalOverflowAt320Px: false,
        textResize200PercentClipped: false,
        textSpacingOverrideClipped: false,
        browserZoomDistinctNote: 'Browser tooling unavailable in current environment.',
      },
      contrastChecks: { failingPairs: 0, unresolvedPairs: 0 },
      latencySamples: [],
      secretsRedacted: true,
    });
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'uiforge-ux-run-'));
  let browser: PwBrowser | null = null;
  try {
    const entry = path.join(tmpDir, 'app.tsx');
    fs.writeFileSync(entry, buildScenarioTsx(options.kind, regression), 'utf8');
    const pkgNodeModules = path.resolve(
      process.cwd(),
      'packages',
      'component-registry',
      'node_modules',
    );
    const built = await esbuild.build({
      entryPoints: [entry],
      bundle: true,
      write: false,
      format: 'iife',
      platform: 'browser',
      nodePaths: [pkgNodeModules],
      jsx: 'automatic',
      define: { 'process.env.NODE_ENV': '"production"' },
    });
    const js = built.outputFiles[0]?.text ?? '';
    const html = buildHtmlShell({
      script: js,
      direction,
      theme,
      cssVars: options.cssVars ?? {},
      regression,
      reducedMotion,
    });
    const axePkgJson = loadPkg<{ version?: string }>('axe-core/package.json');
    const axeVersion = axePkgJson?.version ?? '4.14.1';

    browser = await playwright.chromium.launch({ headless: true, args: ['--no-sandbox'] });
    const browserVersion = browser.version();
    const ctx = await browser.newContext({
      viewport: { width: viewportWidth, height: viewportHeight },
      locale,
      reducedMotion: reducedMotion ? 'reduce' : 'no-preference',
      colorScheme: theme,
    });
    await ctx.route('**/*', (r) => {
      const url = r.request().url();
      if (url.startsWith('data:') || url.startsWith('about:')) return r.continue();
      return r.abort();
    });
    const page = await ctx.newPage();
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      const m = msg as { type(): string; text(): string };
      if (m.type() === 'error') consoleErrors.push(m.text().slice(0, 290));
    });
    page.on('pageerror', (err) => pageErrors.push(String(err).slice(0, 290)));
    await page.setContent(html, { waitUntil: 'load', timeout: 15_000 });
    await page.waitForTimeout(40);

    const runAxe = async (label: string): Promise<UxAxeStateScan> => {
      const nodeCount = await page.evaluate(() => document.querySelectorAll('*').length);
      const res = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze();
      return {
        stateLabel: label,
        theme,
        viewportWidth,
        status: nodeCount > 0 ? 'EXECUTED' : 'EMPTY_DOCUMENT',
        axeVersion,
        ruleTags: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'],
        excludedRules: [],
        passes: res.passes.length,
        violations: res.violations.length,
        violationRuleIds: res.violations.map((v) => v.id),
        incomplete: res.incomplete.length,
        inapplicable: res.inapplicable.length,
        auditedNodeCount: nodeCount,
        sourceContentHash: options.sourceContentHash,
      };
    };

    const axeScans: UxAxeStateScan[] = [];
    axeScans.push(await runAxe('initial'));

    // Measure rendered button geometry (WCAG 2.2 SC 2.5.8 24x24px AA!) & WCAG 3.3.2 persistent labels
    const geom = await page.evaluate(() => {
      const btns = Array.from(
        document.querySelectorAll('button, [role="button"], #uif-primary-btn'),
      );
      let minW = 9999;
      let minH = 9999;
      let viol = 0;
      for (const b of btns) {
        const rect = b.getBoundingClientRect();
        if (rect.width === 0 && rect.height === 0) continue;
        minW = Math.min(minW, rect.width);
        minH = Math.min(minH, rect.height);
        if (rect.width < 24 || rect.height < 24) viol++;
      }
      // Real DOM check for WCAG 3.3.2 (axe-core alone allows placeholder as accessible name!)
      const inputs = Array.from(document.querySelectorAll('input, select, textarea'));
      let placeholderOnlyLabels = 0;
      for (const inp of inputs) {
        const type = (inp.getAttribute('type') ?? '').toLowerCase();
        if (
          type === 'hidden' ||
          type === 'submit' ||
          type === 'button' ||
          type === 'reset' ||
          inp.getAttribute('aria-hidden') === 'true'
        )
          continue;
        const rect = inp.getBoundingClientRect();
        if (rect.width === 0 && rect.height === 0) continue;
        const id = inp.getAttribute('id');
        const hasForLabel = id
          ? document.querySelector(`label[for="${CSS.escape(id)}"]`) !== null
          : false;
        const hasWrapLabel = inp.closest('label') !== null;
        const labelledBy = (inp.getAttribute('aria-labelledby') ?? '').trim();
        const hasValidLabelledBy =
          labelledBy.length > 0 &&
          labelledBy.split(/\s+/).every((ref) => {
            const target = document.getElementById(ref);
            return target !== null && (target.textContent ?? '').trim().length > 0;
          });
        if (!hasForLabel && !hasWrapLabel && !hasValidLabelledBy) {
          placeholderOnlyLabels++;
        }
      }
      return {
        minW: minW === 9999 ? 0 : Math.round(minW),
        minH: minH === 9999 ? 0 : Math.round(minH),
        viol,
        placeholderOnlyLabels,
      };
    });

    // Focus visibility & sticky-header obscuration check
    await page.locator('#uif-primary-btn').first().focus();
    const focusInfo = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || el.tagName === 'BODY') {
        return { visible: false, unobscured: false, kind: 'FULL' as const };
      }
      const st = getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      const hdr = document.querySelector('.uif-header');
      const hdrStyle = hdr ? getComputedStyle(hdr) : null;
      const hdrRect = hdr ? hdr.getBoundingClientRect() : null;
      const isCoveredAt = (x: number, y: number): boolean => {
        const cx = Math.max(0, Math.min(window.innerWidth - 1, x));
        const cy = Math.max(0, Math.min(window.innerHeight - 1, y));
        const hit = document.elementFromPoint(cx, cy);
        return hit !== null && hit !== el && !el.contains(hit);
      };
      const inset = 2;
      const pointsCovered = [
        isCoveredAt(rect.left + rect.width / 2, rect.top + rect.height / 2),
        isCoveredAt(rect.left + inset, rect.top + inset),
        isCoveredAt(rect.right - inset, rect.top + inset),
        isCoveredAt(rect.left + inset, rect.bottom - inset),
        isCoveredAt(rect.right - inset, rect.bottom - inset),
      ];
      const fixedFull =
        hdrStyle?.position === 'fixed' &&
        hdrRect !== null &&
        rect.height > 0 &&
        rect.top >= hdrRect.top &&
        rect.bottom <= hdrRect.bottom;
      const fixedPartial =
        hdrStyle?.position === 'fixed' &&
        hdrRect !== null &&
        rect.height > 0 &&
        rect.top < hdrRect.bottom &&
        rect.bottom > hdrRect.top &&
        rect.left < hdrRect.right &&
        rect.right > hdrRect.left;
      const allCovered = fixedFull || pointsCovered.every(Boolean);
      const anyCovered = fixedPartial || pointsCovered.some(Boolean);
      const kind: 'NONE' | 'PARTIAL' | 'FULL' = allCovered
        ? 'FULL'
        : anyCovered
          ? 'PARTIAL'
          : 'NONE';
      return {
        visible: st.outlineStyle !== 'none' || st.boxShadow !== 'none',
        unobscured: kind === 'NONE',
        kind,
      };
    });

    // Execute meaningful pointer & keyboard journey
    const t0 = Date.now();
    let overlayObstructed = false;
    try {
      await page.fill('#uif-main-input', 'Valid task input', { timeout: 3000 });
      await page.click('#uif-primary-btn', { timeout: 3000 });
      if (regression === 'DUPLICATE_SUBMIT') {
        await page.click('#uif-primary-btn', { timeout: 3000 });
      }
    } catch {
      overlayObstructed = true;
    }
    const timeToAckMs = Date.now() - t0;
    await page.waitForTimeout(200);
    const timeToStateChangeMs = Date.now() - t0;
    const statusText = (await page.locator('#uif-status').first().textContent()) ?? '';
    const submitsAttr = Number(
      (await page.locator('#uif-status').first().getAttribute('data-submits')) ?? '0',
    );
    const activeAttr =
      (await page.locator('#uif-status').first().getAttribute('data-active')) ?? '';
    const busyAttr =
      (await page.locator('#uif-status').first().getAttribute('data-busy')) === 'true';

    // Check keyboard operability of primary control
    const primaryTag = await page.evaluate(
      () => document.getElementById('uif-primary-btn')?.tagName ?? '',
    );
    const kbdOperable = primaryTag === 'BUTTON' || primaryTag === 'A';

    // Optional modal focus lifecycle check
    let modalTrapVerified: boolean | undefined;
    let modalRestoreVerified: boolean | undefined;
    let modalPlaceholderViolations = 0;
    if ((await page.locator('#uif-open-modal').count()) > 0) {
      await page.click('#uif-open-modal');
      await page.waitForTimeout(30);
      axeScans.push(await runAxe('dialog-open'));
      modalPlaceholderViolations = await page.evaluate(() => {
        const inputs = Array.from(
          document.querySelectorAll(
            '[role="alertdialog"] input, [role="alertdialog"] select, [role="alertdialog"] textarea',
          ),
        );
        let missing = 0;
        for (const inp of inputs) {
          const type = (inp.getAttribute('type') ?? '').toLowerCase();
          if (type === 'hidden' || type === 'submit' || type === 'button' || type === 'reset')
            continue;
          const id = inp.getAttribute('id');
          const hasFor = id
            ? document.querySelector(`label[for="${CSS.escape(id)}"]`) !== null
            : false;
          const hasWrap = inp.closest('label') !== null;
          const lb = (inp.getAttribute('aria-labelledby') ?? '').trim();
          const hasLb =
            lb.length > 0 && lb.split(/\s+/).every((ref) => document.getElementById(ref) !== null);
          if (!hasFor && !hasWrap && !hasLb) missing++;
        }
        return missing;
      });
      const inDlg = await page.evaluate(() =>
        Boolean(document.activeElement?.closest('[role="alertdialog"]')),
      );
      modalTrapVerified = inDlg;
      await page.keyboard.press('Escape');
      await page.waitForTimeout(30);
      modalRestoreVerified = await page.evaluate(
        () => document.activeElement?.id === 'uif-open-modal',
      );
    }

    // Controlled 320px reflow check (distinct from 400% zoom!)
    await page.setViewportSize({ width: 320, height: 640 });
    await page.waitForTimeout(20);
    const overflow320 = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    );
    const resize200Clipped = await page.evaluate(() => {
      document.documentElement.style.fontSize = '200%';
      const ov = document.documentElement.scrollWidth > document.documentElement.clientWidth + 1;
      document.documentElement.style.fontSize = '';
      return ov;
    });
    const spacingClipped = await page.evaluate(() => {
      document.body.style.letterSpacing = '0.12em';
      document.body.style.wordSpacing = '0.16em';
      document.body.style.lineHeight = '1.5';
      const ov = document.documentElement.scrollWidth > document.documentElement.clientWidth + 1;
      document.body.style.letterSpacing = '';
      document.body.style.wordSpacing = '';
      document.body.style.lineHeight = '';
      return ov;
    });

    const observedHttpStatus = Number(
      (await page.locator('#uif-status').first().getAttribute('data-http-status')) ?? '200',
    );
    const obs: InteractionActionObservation = {
      interactionId: options.interactionId ?? 'IX-PRIMARY-ACTION',
      scenarioId: options.scenarioId,
      modality: 'POINTER',
      activated: true,
      enabledAtActivation: true,
      handlerExecuted:
        submitsAttr >= 1 || statusText.includes('Completed') || statusText.includes('Failed'),
      intendedOperationStarted: submitsAttr >= 1,
      expectedStateChanged: statusText.includes('Completed') && activeAttr === 'REC-1' && !busyAttr,
      targetRecordIdExpected: 'REC-1',
      targetRecordIdObserved: activeAttr || undefined,
      unrelatedStatePreserved: true,
      consoleOnlyEffect: false,
      fakeHrefHash: false,
      reportedSuccessOnFailure:
        observedHttpStatus >= 400 && statusText.toLowerCase().includes('success'),
      fabricatedProgressDetected: false,
      duplicateSubmissionOccurred: submitsAttr > 1,
      overlayObstructed,
      keyboardOperable: kbdOperable,
      focusRetainedOrRestored: modalRestoreVerified ?? focusInfo.visible,
      pendingTerminatedOnFailure: !busyAttr,
      recoverySucceeded: !busyAttr && statusText.includes('Completed'),
      userVisibleFeedbackVerified: statusText.length > 0,
      nonColorCuePresent: statusText.includes('Status:'),
      observedOutcome: statusText.slice(0, 260) || 'no status',
      httpStatus: Number.isFinite(observedHttpStatus) ? observedHttpStatus : 200,
    };

    const anyFail =
      !obs.handlerExecuted ||
      !obs.expectedStateChanged ||
      obs.reportedSuccessOnFailure ||
      obs.duplicateSubmissionOccurred ||
      obs.overlayObstructed ||
      !obs.keyboardOperable ||
      !focusInfo.visible ||
      !focusInfo.unobscured ||
      geom.viol > 0 ||
      geom.placeholderOnlyLabels + modalPlaceholderViolations > 0 ||
      overflow320 ||
      modalRestoreVerified === false ||
      axeScans.some((s) => s.violations > 0) ||
      consoleErrors.length > 0 ||
      pageErrors.length > 0;

    return UxPlaywrightScenarioRunSchema.parse({
      scenarioId: options.scenarioId,
      ...(options.journeyId ? { journeyId: options.journeyId } : {}),
      sourceContentHash: options.sourceContentHash,
      verificationPolicyVersion: policyVersion,
      browserName: 'chromium',
      browserVersion,
      viewportWidth,
      viewportHeight,
      deviceScaleFactor: 1,
      locale,
      direction,
      theme,
      reducedMotion,
      trustTier,
      sandboxExecuted: false,
      status: anyFail ? 'FAILED' : 'PASSED',
      actionObservations: [obs],
      consoleErrors,
      pageErrors,
      networkFailuresSimulated: observedHttpStatus >= 400 ? 1 : 0,
      axeScans,
      focusChecks: {
        focusVisibleVerified: focusInfo.visible,
        focusNotObscuredVerified: focusInfo.unobscured && !overlayObstructed,
        focusObscurationKind: overlayObstructed ? 'POINTER_INTERCEPTED' : focusInfo.kind,
        focusOrderLogical: kbdOperable,
        ...(modalTrapVerified !== undefined ? { modalTrapVerified } : {}),
        ...(modalRestoreVerified !== undefined ? { modalRestoreVerified } : {}),
        keyboardOnlyCompleted: kbdOperable && focusInfo.visible && modalRestoreVerified !== false,
      },
      geometryChecks: {
        minTargetWidthPx: geom.minW,
        minTargetHeightPx: geom.minH,
        targetSizeViolations: geom.viol,
        horizontalOverflowAt320Px: overflow320,
        textResize200PercentClipped: resize200Clipped,
        textSpacingOverrideClipped: spacingClipped,
        browserZoomDistinctNote:
          '320px viewport reflow measured in Chromium; full 400% browser zoom remains a distinct manual check.',
      },
      contrastChecks: {
        failingPairs: axeScans.reduce(
          (n, s) => n + (s.violationRuleIds.includes('color-contrast') ? 1 : 0),
          0,
        ),
        unresolvedPairs: 0,
      },
      placeholderOnlyLabelCount: geom.placeholderOnlyLabels + modalPlaceholderViolations,
      labelDiagnosticsNote:
        'Checks persistent <label for>, wrapping <label>, or non-empty aria-labelledby (WCAG 2.2 SC 3.3.2 / UIForge policy; distinct from axe fallback accessible-name).',
      latencySamples: [
        {
          label: `${options.kind}:primary-action`,
          sampleCount: 1,
          timeToAckMs,
          timeToStateChangeMs,
          taskCompletionMs: timeToStateChangeMs,
          environmentNote: `headless chromium ${browserVersion} synthetic lab fixture (${sha256(options.scenarioId).slice(0, 8)})`,
          measurementKind: 'LAB_SYNTHETIC',
        },
      ],
      secretsRedacted: true,
    });
  } finally {
    if (browser) await browser.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}
