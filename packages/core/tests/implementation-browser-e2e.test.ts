import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as http from 'node:http';
import { createRequire } from 'node:module';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import type { BrowserRouteVerification, ScreenshotEvidence } from '@uiforge/contracts';
import {
  RequirementIntelligenceEngine,
  selectDirectionAndRecordDecision,
} from '@uiforge/design-engine';
import { exportDesignSystem } from '@uiforge/tokens';
import {
  executeImplementation,
  planImplementation,
  sha256,
  snapshotWorkspaceHashes,
  verifyImplementation,
} from '../src/index.js';

const ROOT = path.resolve(import.meta.dirname, '../../..');
const REGISTRY_PKG = path.resolve(ROOT, 'packages/component-registry/package.json');
const reqFromRegistry = createRequire(REGISTRY_PKG);

const REQUIRE_BROWSER = process.env.UIFORGE_REQUIRE_BROWSER === '1';
const SCREENSHOT_DIR = path.resolve(ROOT, '.uiforge/implementation-verification/screenshots');

const tempDirs: string[] = [];
function makeTempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterAll(() => {
  for (const d of tempDirs) {
    fs.rmSync(d, { recursive: true, force: true });
  }
});

interface EsbuildLike {
  build(opts: Record<string, unknown>): Promise<unknown>;
}

interface TsLike {
  sys: { readFile(path: string): string | undefined };
  readConfigFile(
    path: string,
    readFile: (path: string) => string | undefined,
  ): { config: Record<string, unknown>; error?: { messageText: unknown } };
  flattenDiagnosticMessageText(diag: unknown, newLine: string): string;
  parseJsonConfigFileContent(
    json: Record<string, unknown>,
    host: unknown,
    basePath: string,
  ): { fileNames: string[]; options: Record<string, unknown> };
  createProgram(fileNames: string[], options: Record<string, unknown>): unknown;
  getPreEmitDiagnostics(program: unknown): Array<{
    file?: { fileName: string };
    messageText: unknown;
  }>;
}

interface LocatorLike {
  textContent(): Promise<string | null>;
  click(): Promise<void>;
  waitFor(opts?: { state?: string }): Promise<void>;
  check(): Promise<void>;
}

interface PageLike {
  on(event: 'console', cb: (msg: { type(): string; text(): string }) => void): void;
  on(event: 'pageerror', cb: (err: Error) => void): void;
  goto(url: string, opts?: { waitUntil?: string }): Promise<unknown>;
  locator(selector: string): LocatorLike;
  getByRole(role: string, opts?: { name?: string | RegExp }): LocatorLike;
  getByTestId(id: string): LocatorLike;
  fill(selector: string, value: string): Promise<void>;
  selectOption(selector: string, value: string): Promise<unknown>;
  goBack(): Promise<unknown>;
  keyboard: { press(key: string): Promise<void> };
  setViewportSize(size: { width: number; height: number }): Promise<void>;
  screenshot(opts: { path: string; fullPage: boolean }): Promise<Buffer>;
  evaluate<T>(fn: () => T): Promise<T>;
}

interface BrowserContextLike {
  newPage(): Promise<PageLike>;
  close(): Promise<void>;
}

interface BrowserLike {
  version(): string;
  newContext(opts: { viewport: { width: number; height: number } }): Promise<BrowserContextLike>;
  close(): Promise<void>;
}

interface AxeBuilderLike {
  new (opts: { page: PageLike }): {
    analyze(): Promise<{
      violations: Array<{ id?: string; impact?: string; nodes?: unknown[] }>;
      incomplete: unknown[];
    }>;
  };
}

interface LoadedRuntime {
  esbuild: EsbuildLike;
  ts: TsLike;
  chromium: { launch(opts: { headless: boolean }): Promise<BrowserLike> };
  AxeBuilder: AxeBuilderLike;
}

function loadRuntimeTooling(): LoadedRuntime | null {
  try {
    const esbuild = reqFromRegistry('esbuild') as EsbuildLike;
    const ts = createRequire(import.meta.url)('typescript') as TsLike;
    const { chromium } = reqFromRegistry('playwright') as {
      chromium: { launch(opts: { headless: boolean }): Promise<BrowserLike> };
    };
    const axeMod = reqFromRegistry('@axe-core/playwright') as {
      default?: AxeBuilderLike;
    };
    const AxeBuilder = (axeMod.default ?? axeMod) as AxeBuilderLike;
    return { esbuild, ts, chromium, AxeBuilder };
  } catch (err) {
    if (REQUIRE_BROWSER) {
      throw new Error(`Required browser/build tooling unavailable: ${(err as Error).message}`);
    }
    return null;
  }
}

function typecheckApp(ts: TsLike, appDir: string): { ok: boolean; errors: string[] } {
  const cfgPath = path.join(appDir, 'tsconfig.json');
  const rawCfg = ts.readConfigFile(cfgPath, ts.sys.readFile);
  if (rawCfg.error) {
    return { ok: false, errors: [ts.flattenDiagnosticMessageText(rawCfg.error.messageText, '\n')] };
  }
  const typesReactDir = path.dirname(reqFromRegistry.resolve('@types/react/package.json'));
  const typesReactDomDir = path.dirname(reqFromRegistry.resolve('@types/react-dom/package.json'));
  const typesBase = path.dirname(typesReactDir);
  const compilerOptions =
    (rawCfg.config.compilerOptions as Record<string, unknown> | undefined) ?? {};
  const parsed = ts.parseJsonConfigFileContent(
    {
      ...rawCfg.config,
      compilerOptions: {
        ...compilerOptions,
        typeRoots: [typesBase],
        paths: {
          react: [path.join(typesReactDir, 'index.d.ts')],
          'react-dom/client': [path.join(typesReactDomDir, 'client.d.ts')],
        },
      },
    },
    ts.sys,
    appDir,
  );
  const program = ts.createProgram(parsed.fileNames, parsed.options);
  const diags = ts.getPreEmitDiagnostics(program);
  const errors = diags.map(
    (d) =>
      `${d.file ? path.relative(appDir, d.file.fileName) : 'global'}: ${ts.flattenDiagnosticMessageText(d.messageText, ' ')}`,
  );
  return { ok: errors.length === 0, errors };
}

async function bundleApp(esbuild: EsbuildLike, appDir: string): Promise<string> {
  const outfile = path.join(appDir, 'dist/bundle.js');
  const reactEntry = reqFromRegistry.resolve('react');
  const reactDomEntry = reqFromRegistry.resolve('react-dom');
  const reactDomClientEntry = reqFromRegistry.resolve('react-dom/client');
  const reactJsxEntry = reqFromRegistry.resolve('react/jsx-runtime');

  await esbuild.build({
    entryPoints: [path.join(appDir, 'src/main.tsx')],
    bundle: true,
    format: 'esm',
    platform: 'browser',
    outfile,
    jsx: 'automatic',
    define: { 'process.env.NODE_ENV': '"production"' },
    alias: {
      react: reactEntry,
      'react-dom': reactDomEntry,
      'react-dom/client': reactDomClientEntry,
      'react/jsx-runtime': reactJsxEntry,
    },
  });
  return outfile;
}

function startStaticServer(appDir: string): Promise<{ url: string; close: () => Promise<void> }> {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const reqPath = (req.url ?? '/').split('?')[0]!;
      if (reqPath === '/bundle.js') {
        res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' });
        res.end(fs.readFileSync(path.join(appDir, 'dist/bundle.js')));
        return;
      }
      if (reqPath.startsWith('/styles/')) {
        const cssFile = path.join(appDir, 'src', reqPath.slice(1));
        if (fs.existsSync(cssFile)) {
          res.writeHead(200, { 'Content-Type': 'text/css; charset=utf-8' });
          res.end(fs.readFileSync(cssFile));
          return;
        }
      }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(fs.readFileSync(path.join(appDir, 'index.html')));
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address() as { port: number };
      resolve({
        url: `http://127.0.0.1:${addr.port}`,
        close: () => new Promise<void>((r) => server.close(() => r())),
      });
    });
  });
}

async function capturePng(
  page: PageLike,
  name: string,
  routePath: string,
  viewport: '1280x800' | '375x812',
  theme: 'light' | 'dark',
  stateLabel: string,
  sourceRevisionHash: string,
): Promise<ScreenshotEvidence> {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  const filePath = path.join(SCREENSHOT_DIR, name);
  const buf = await page.screenshot({ path: filePath, fullPage: true });
  return {
    routePath,
    viewport,
    theme,
    stateLabel,
    filePath: path.relative(ROOT, filePath).replace(/\\/g, '/'),
    imageSha256: sha256(buf),
    sourceRevisionHash,
    capturedAtIso: new Date().toISOString(),
  };
}

describe('Phase 13.2 & 13.3 — Real esbuild + tsc + Chromium + axe-core E2E Proof', () => {
  it('builds, typechecks, serves, and verifies 3 distinct greenfield React 19 apps + RTL/dark/zero-motion + brownfield patches', async () => {
    const tooling = loadRuntimeTooling();
    if (!tooling) {
      return;
    }
    const { esbuild, ts, chromium, AxeBuilder } = tooling;
    const browser = await chromium.launch({ headless: true });

    try {
      const browserVersion = browser.version();
      const engine = new RequirementIntelligenceEngine();

      // ------------------------------------------------------------------
      // APP 1: Editorial Website (with REAL Phase 09 exportDesignSystem + custom routes!)
      // ------------------------------------------------------------------
      const edReqs = await engine.analyze({
        input: 'Build an editorial architecture publication with essays, about, and contact form.',
        projectName: 'Meridian Journal',
      });
      const edSpec = engine.buildProductSpecification(edReqs);
      const edDecision = await selectDirectionAndRecordDecision(edSpec.specification);
      // Controlled test fixture approval enables REAL Phase 09 export + consistency validation!
      const edDsExport =
        edDecision.decision.outcome === 'SELECTED' ||
        edDecision.decision.outcome === 'SELECTED_WITH_CONDITIONS'
          ? exportDesignSystem(edDecision.decision, {
              sourceSpecification: edSpec.specification,
              approvedConditions: edDecision.decision.requiredApprovals,
            })
          : undefined;
      expect(edDsExport?.graph.readinessStatus).toBe('IMPLEMENTATION_READY');

      const edDir = makeTempDir('uiforge-e2e-editorial-');
      const edPlan = planImplementation({
        projectIdentity: 'Meridian Journal',
        projectMode: 'GREENFIELD',
        expectedBaseRevision: 'ed-rev-1',
        productSpecification: edSpec.specification,
        productSpecificationHash: edSpec.snapshot.contentHash,
        designDecision: edDecision.decision,
        designSystemExport: edDsExport,
        requestedArchetype: 'EDITORIAL_WEBSITE',
        requestedRoutesOverride: [
          { path: '/', purpose: 'Front page', userTask: 'Read featured essays' },
          { path: '/articles', purpose: 'Essays index', userTask: 'Filter articles by topic' },
          { path: '/articles/:slug', purpose: 'Article view', userTask: 'Read essay' },
          { path: '/about', purpose: 'Editorial charter', userTask: 'Read charter' },
          { path: '/contact', purpose: 'Reader inquiry', userTask: 'Submit inquiry' },
          { path: '/manifesto', purpose: 'Craft principles', userTask: 'Review craft manifesto' },
          { path: '/not-found', purpose: 'Fallback', userTask: 'Go home', routeKind: 'NOT_FOUND' },
        ],
        allowArchitecturalPreview:
          edDecision.decision.outcome === 'SELECTED_WITH_CONDITIONS' &&
          (edDecision.decision.constraintsAndAssumptions.unverifiedMandatoryRules?.length ?? 0) > 0,
      });
      const edExec = executeImplementation({
        plan: edPlan,
        workspaceRoot: edDir,
        mode: 'APPLY',
        designSystemExport: edDsExport,
        approval: {
          approverKind: 'CONTROLLED_FIXTURE',
          approverLabel: 'e2e-harness',
          approvedPlanHash: edPlan.planHash,
          authorizedPaths: edPlan.fileChangePlan.authorizedWriteScope,
        },
      });
      expect(edExec.lifecycleStatus).toBe('IMPLEMENTED_UNVERIFIED');
      expect(edExec.manifest?.reconciliation.cleanReconciliation).toBe(true);

      // Run standalone generated self-check script (`npm test` equivalent)
      const edSelfCheck = execFileSync(process.execPath, [path.join(edDir, 'scripts/check.mjs')], {
        encoding: 'utf8',
      });
      expect(edSelfCheck).toContain('PASSED');
      // Verify REAL Phase 09 tokens.css flowed into generated app (not silent fallback!).
      const edTokensCss = fs.readFileSync(path.join(edDir, 'src/styles/tokens.css'), 'utf8');
      expect(edTokensCss).toContain('UIForge Canonical Design System Tokens');

      const edTsc = typecheckApp(ts, edDir);
      expect(edTsc.errors, `Editorial tsc errors: ${edTsc.errors.join('\n')}`).toEqual([]);
      await bundleApp(esbuild, edDir);
      const edSrv = await startStaticServer(edDir);
      const edHashes = snapshotWorkspaceHashes(edDir);
      const edRev = edExec.manifest!.appliedRevisionHash;

      try {
        const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
        const page = await ctx.newPage();
        const consoleErrors: string[] = [];
        const pageErrors: string[] = [];
        page.on('console', (m) => {
          if (m.type() === 'error') consoleErrors.push(m.text());
        });
        page.on('pageerror', (e) => pageErrors.push(e.message));

        await page.goto(edSrv.url, { waitUntil: 'networkidle' });
        const h1Text = await page.locator('h1').textContent();
        expect(h1Text).toContain('Meridian Journal');

        const edVar = await page.evaluate(() =>
          getComputedStyle(document.documentElement)
            .getPropertyValue('--color-surface-canvas')
            .trim(),
        );
        expect(edVar.length).toBeGreaterThan(0);

        const edAxe = await new AxeBuilder({ page }).analyze();
        const edCrit = edAxe.violations.filter((v) => v.impact === 'critical').length;
        const edSerious = edAxe.violations.filter((v) => v.impact === 'serious');
        console.log(
          '[AXE-EDITORIAL]',
          JSON.stringify(
            edAxe.violations.map((v) => ({
              id: v.id,
              impact: v.impact,
              nodes: v.nodes?.length ?? 0,
            })),
          ),
        );
        expect(edCrit).toBe(0);
        expect(edSerious).toEqual([]);

        // Verify custom planned route `/manifesto` via direct deep-link!
        await page.goto(`${edSrv.url}/manifesto`, { waitUntil: 'networkidle' });
        expect(await page.locator('h1').textContent()).toContain('Manifesto');
        await page.goto(edSrv.url, { waitUntil: 'networkidle' });

        // 6-width responsive sweep (320, 375, 768, 1024, 1280, 1440px — ZERO overflow-x: hidden!)
        for (const width of [320, 375, 768, 1024, 1280, 1440]) {
          await page.setViewportSize({ width, height: width < 600 ? 812 : 800 });
          const over = await page.evaluate(
            () => document.documentElement.scrollWidth > window.innerWidth + 1,
          );
          expect(over, `Editorial horizontal overflow at ${width}px`).toBe(false);
        }
        await page.setViewportSize({ width: 1280, height: 800 });

        const overflowDesktop = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth + 1,
        );
        const edShotDesk = await capturePng(
          page,
          'ph13-editorial-desktop.png',
          '/',
          '1280x800',
          'light',
          'initial',
          edRev,
        );

        // Navigate to Articles -> Parameterized article -> Back/Forward -> Contact validation -> Submit
        await page.getByRole('link', { name: 'Articles' }).click();
        await page.locator('h1').waitFor();
        expect(await page.locator('h1').textContent()).toContain('Essays');
        await page.getByRole('link', { name: 'Designing Comfortable Reading Measure' }).click();
        expect(await page.locator('h1').textContent()).toContain('Comfortable Reading Measure');
        await page.goBack();
        expect(await page.locator('h1').textContent()).toContain('Essays');
        await page.getByRole('link', { name: 'Contact' }).click();
        await page.getByRole('button', { name: 'Send Demo Inquiry' }).click();
        expect(await page.getByRole('alert').textContent()).toContain('valid email');
        await page.fill('#contact-name', 'Reader One');
        await page.fill('#contact-email', 'reader@example.com');
        await page.fill('#contact-message', 'Thoughtful typography essay note.');
        await page.getByRole('button', { name: 'Send Demo Inquiry' }).click();
        expect(await page.getByRole('status').textContent()).toContain('SYNTHETIC_DEMO');

        // Mobile viewport check
        await page.setViewportSize({ width: 375, height: 812 });
        await page.goto(edSrv.url, { waitUntil: 'networkidle' });
        const overflowMobile = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth + 1,
        );
        const edShotMob = await capturePng(
          page,
          'ph13-editorial-mobile.png',
          '/',
          '375x812',
          'light',
          'initial',
          edRev,
        );

        const edRouteCheck: BrowserRouteVerification = {
          routePath: '/',
          loaded: true,
          httpStatus: 200,
          headingPresent: Boolean(h1Text),
          consoleErrors,
          pageErrors,
          overflowDesktop,
          overflowMobile,
          tokenVarsResolved: edVar.length > 0,
          axeViolationCount: edAxe.violations.length,
          axeIncompleteCount: edAxe.incomplete.length,
          axeCriticalCount: edCrit,
          interactionsPassed: [
            'articles-nav',
            'article-detail',
            'history-back',
            'contact-validation',
            'contact-submit',
          ],
          interactionsFailed: [],
        };

        const edSourceFiles: Record<string, string> = {};
        for (const rel of Object.keys(edExec.generatedArtifactHashes)) {
          const p = path.join(edDir, rel);
          if (fs.existsSync(p)) edSourceFiles[rel] = fs.readFileSync(p, 'utf8');
        }

        const edVer = verifyImplementation({
          plan: edPlan,
          execution: edExec,
          sourceFiles: edSourceFiles,
          designSystemExport: edDsExport,
          evidence: {
            buildStatus: 'PASS',
            typecheckStatus: 'PASS',
            browserStatus: 'PASS',
            browserVersion,
            buildConfigHash: sha256(fs.readFileSync(path.join(edDir, 'tsconfig.json'), 'utf8')),
            lockfileStatus: 'UNCHANGED_VERIFIED',
            sourceRevisionHash: edRev,
            sourceManifestHashes: edHashes,
            backendMode: 'SYNTHETIC_DEMO',
            businessLogicPreserved: 'NOT_APPLICABLE',
            routeChecks: [edRouteCheck],
            screenshots: [edShotDesk, edShotMob],
          },
        });
        expect(edVer.readiness.applicationVerdict).toBe('VERIFIED_WITH_LIMITATIONS');
        expect(edVer.readiness.productionReleaseVerdict).toBe('PENDING_MANUAL_AND_BACKEND');
        await ctx.close();
      } finally {
        await edSrv.close();
      }

      // ------------------------------------------------------------------
      // APP 2: Fintech Operational Dashboard
      // ------------------------------------------------------------------
      const finReqs = await engine.analyze({
        input: 'Build an operational fintech treasury dashboard with searchable ledger records.',
        projectName: 'Northwind Treasury Ops',
      });
      const finSpec = engine.buildProductSpecification(finReqs);
      const finDir = makeTempDir('uiforge-e2e-fintech-');
      const finPlan = planImplementation({
        projectIdentity: 'Northwind Treasury Ops',
        projectMode: 'GREENFIELD',
        expectedBaseRevision: 'fin-rev-1',
        productSpecification: finSpec.specification,
        productSpecificationHash: finSpec.snapshot.contentHash,
        requestedArchetype: 'OPERATIONAL_DASHBOARD',
        densityMode: 'COMPACT',
      });
      const finExec = executeImplementation({
        plan: finPlan,
        workspaceRoot: finDir,
        mode: 'APPLY',
        approval: {
          approverKind: 'CONTROLLED_FIXTURE',
          approverLabel: 'e2e-harness',
          approvedPlanHash: finPlan.planHash,
          authorizedPaths: finPlan.fileChangePlan.authorizedWriteScope,
        },
      });
      expect(typecheckApp(ts, finDir).ok).toBe(true);
      await bundleApp(esbuild, finDir);
      const finSrv = await startStaticServer(finDir);
      const finRev = finExec.manifest!.appliedRevisionHash;

      try {
        const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
        const page = await ctx.newPage();
        await page.goto(finSrv.url, { waitUntil: 'networkidle' });
        expect(await page.locator('h1').textContent()).toContain('Operational Overview');
        await page.getByRole('button', { name: 'Inspect Ledger Records' }).click();
        expect(await page.locator('h1').textContent()).toContain('Ledger Records');

        // Search + status filter + sort + detail dialog Escape focus return + error/retry!
        await page.fill('#record-search', 'Fabrikam');
        expect(await page.getByRole('status').textContent()).toContain('Showing 1 of 6');
        await page.getByRole('button', { name: 'Inspect SYN-1003' }).click();
        await page.getByRole('dialog').waitFor();
        await capturePng(
          page,
          'ph13-fintech-dialog-desktop.png',
          '/records',
          '1280x800',
          'light',
          'dialog-open',
          finRev,
        );
        await page.keyboard.press('Escape');
        await page.getByRole('dialog').waitFor({ state: 'hidden' });

        await page.getByRole('button', { name: 'Clear Filters' }).click();
        await page.selectOption('#status-filter', 'Pending');
        expect(await page.getByRole('status').textContent()).toContain('Showing 2 of 6');
        await page.selectOption('#sort-order', 'amount-desc');
        await page.getByRole('button', { name: 'Simulate Error' }).click();
        expect(await page.getByRole('alert').textContent()).toContain(
          'simulated deterministic failure',
        );
        await page.getByRole('button', { name: 'Retry Load' }).click();
        expect(await page.getByRole('status').textContent()).toContain('Showing 2 of 6');

        const finAxe = await new AxeBuilder({ page }).analyze();
        console.log(
          '[AXE-FINTECH]',
          JSON.stringify(
            finAxe.violations.map((v) => ({
              id: v.id,
              impact: v.impact,
              nodes: v.nodes?.length ?? 0,
            })),
          ),
        );
        expect(
          finAxe.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious'),
        ).toEqual([]);
        for (const width of [320, 375, 768, 1024, 1280, 1440]) {
          await page.setViewportSize({ width, height: width < 600 ? 812 : 800 });
          const over = await page.evaluate(
            () => document.documentElement.scrollWidth > window.innerWidth + 1,
          );
          expect(over, `Fintech horizontal overflow at ${width}px`).toBe(false);
        }
        await page.setViewportSize({ width: 1280, height: 800 });
        await capturePng(
          page,
          'ph13-fintech-records-desktop.png',
          '/records',
          '1280x800',
          'light',
          'filtered',
          finRev,
        );
        await page.setViewportSize({ width: 375, height: 812 });
        await capturePng(
          page,
          'ph13-fintech-records-mobile.png',
          '/records',
          '375x812',
          'light',
          'mobile',
          finRev,
        );
        await ctx.close();
      } finally {
        await finSrv.close();
      }

      // ------------------------------------------------------------------
      // APP 3: Transactional Multi-Step Workflow App
      // ------------------------------------------------------------------
      const txReqs = await engine.analyze({
        input: 'Build a transactional transfer request multi-step form workflow.',
        projectName: 'Cedar Request Desk',
      });
      const txSpec = engine.buildProductSpecification(txReqs);
      const txDir = makeTempDir('uiforge-e2e-tx-');
      const txPlan = planImplementation({
        projectIdentity: 'Cedar Request Desk',
        projectMode: 'GREENFIELD',
        expectedBaseRevision: 'tx-rev-1',
        productSpecification: txSpec.specification,
        productSpecificationHash: txSpec.snapshot.contentHash,
        requestedArchetype: 'TRANSACTIONAL_WORKFLOW',
      });
      const txExec = executeImplementation({
        plan: txPlan,
        workspaceRoot: txDir,
        mode: 'APPLY',
        approval: {
          approverKind: 'CONTROLLED_FIXTURE',
          approverLabel: 'e2e-harness',
          approvedPlanHash: txPlan.planHash,
          authorizedPaths: txPlan.fileChangePlan.authorizedWriteScope,
        },
      });
      expect(typecheckApp(ts, txDir).ok).toBe(true);
      await bundleApp(esbuild, txDir);
      const txSrv = await startStaticServer(txDir);
      const txRev = txExec.manifest!.appliedRevisionHash;

      try {
        const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
        const page = await ctx.newPage();
        await page.goto(txSrv.url, { waitUntil: 'networkidle' });
        await page.getByRole('link', { name: 'Start New Request' }).click();
        // Step 1 invalid -> alert -> fix -> Step 2 invalid -> fix -> Step 3 simulated failure -> retry -> receipt -> History
        await page.getByRole('button', { name: 'Continue' }).click();
        expect(await page.getByRole('alert').textContent()).toContain('recipient name');
        await page.fill('#recipient', 'Global Supply Co');
        await page.getByRole('button', { name: 'Continue' }).click();
        await page.getByRole('button', { name: 'Continue' }).click();
        expect(await page.getByRole('alert').textContent()).toContain('positive numeric amount');
        await page.fill('#amount', '250.50');
        await page.fill('#reference', 'INV-2026-91');
        await page.getByRole('button', { name: 'Continue' }).click();
        // Deterministic failure path preserving inputs
        await page.getByRole('checkbox').check();
        await page.getByRole('button', { name: 'Submit Demo Request' }).click();
        await page.getByRole('alert').waitFor();
        expect(await page.getByRole('alert').textContent()).toContain(
          'Your entered values are preserved',
        );
        await page.getByRole('button', { name: /Clear Fault/i }).click();
        await page.getByRole('button', { name: 'Submit Demo Request' }).click();
        await page.locator('#receipt-heading').waitFor();
        expect(await page.locator('#receipt-heading').textContent()).toContain('SYNTHETIC_DEMO');
        await capturePng(
          page,
          'ph13-tx-receipt-desktop.png',
          '/new',
          '1280x800',
          'light',
          'confirmed',
          txRev,
        );

        const txAxe = await new AxeBuilder({ page }).analyze();
        console.log(
          '[AXE-TRANSACTIONAL]',
          JSON.stringify(
            txAxe.violations.map((v) => ({
              id: v.id,
              impact: v.impact,
              nodes: v.nodes?.length ?? 0,
            })),
          ),
        );
        expect(
          txAxe.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious'),
        ).toEqual([]);

        await page.getByRole('link', { name: 'History' }).click();
        expect(await page.locator('main').textContent()).toContain('Global Supply Co');
        await page.setViewportSize({ width: 375, height: 812 });
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1),
        ).toBe(false);
        await ctx.close();
      } finally {
        await txSrv.close();
      }

      // ------------------------------------------------------------------
      // APP 4: Documentation Site Archetype
      // ------------------------------------------------------------------
      const docDir = makeTempDir('uiforge-e2e-docs-');
      const docPlan = planImplementation({
        projectIdentity: 'Atlas Docs',
        projectMode: 'GREENFIELD',
        expectedBaseRevision: 'doc-rev-1',
        productSpecification: edSpec.specification,
        productSpecificationHash: edSpec.snapshot.contentHash,
        requestedArchetype: 'DOCUMENTATION_SITE',
      });
      const docExec = executeImplementation({
        plan: docPlan,
        workspaceRoot: docDir,
        mode: 'APPLY',
        approval: {
          approverKind: 'CONTROLLED_FIXTURE',
          approverLabel: 'e2e-harness',
          approvedPlanHash: docPlan.planHash,
          authorizedPaths: docPlan.fileChangePlan.authorizedWriteScope,
        },
      });
      expect(docExec.manifest?.reconciliation.cleanReconciliation).toBe(true);
      expect(typecheckApp(ts, docDir).ok).toBe(true);
      execFileSync(process.execPath, [path.join(docDir, 'scripts/check.mjs')], {
        encoding: 'utf8',
      });
      await bundleApp(esbuild, docDir);
      const docSrv = await startStaticServer(docDir);
      try {
        const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
        const page = await ctx.newPage();
        await page.goto(`${docSrv.url}/reference/tokens`, { waitUntil: 'networkidle' });
        expect(await page.locator('h1').textContent()).toContain('Token Mapping');
        await page.getByRole('link', { name: 'History Routing' }).click();
        expect(await page.locator('h1').textContent()).toContain('History Routing');
        const docAxe = await new AxeBuilder({ page }).analyze();
        expect(
          docAxe.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious'),
        ).toEqual([]);
        await page.setViewportSize({ width: 320, height: 812 });
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1),
        ).toBe(false);
        await ctx.close();
      } finally {
        await docSrv.close();
      }

      // ------------------------------------------------------------------
      // COUNTERFACTUAL: RTL + Dark + Zero-Motion Editorial App
      // ------------------------------------------------------------------
      const rtlDir = makeTempDir('uiforge-e2e-rtl-');
      const rtlPlan = planImplementation({
        projectIdentity: 'Qalam Editions',
        projectMode: 'GREENFIELD',
        expectedBaseRevision: 'rtl-rev-1',
        productSpecification: edSpec.specification,
        productSpecificationHash: edSpec.snapshot.contentHash,
        requestedArchetype: 'EDITORIAL_WEBSITE',
        textDirection: 'rtl',
        themeMode: 'dark',
        motionMode: 'ZERO_MOTION',
      });
      const rtlExec = executeImplementation({
        plan: rtlPlan,
        workspaceRoot: rtlDir,
        mode: 'APPLY',
        approval: {
          approverKind: 'CONTROLLED_FIXTURE',
          approverLabel: 'e2e-harness',
          approvedPlanHash: rtlPlan.planHash,
          authorizedPaths: rtlPlan.fileChangePlan.authorizedWriteScope,
        },
      });
      await bundleApp(esbuild, rtlDir);
      const rtlSrv = await startStaticServer(rtlDir);
      try {
        const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
        const page = await ctx.newPage();
        await page.goto(rtlSrv.url, { waitUntil: 'networkidle' });
        const attrs = await page.evaluate(() => ({
          lang: document.documentElement.lang,
          dir: document.documentElement.dir,
          theme: document.documentElement.dataset.theme,
          motion: document.documentElement.dataset.motion,
          duration: getComputedStyle(document.documentElement)
            .getPropertyValue('--motion-duration-standard')
            .trim(),
        }));
        expect(attrs.lang).toBe('en');
        expect(attrs.dir).toBe('rtl');
        expect(attrs.theme).toBe('dark');
        expect(attrs.motion).toBe('zero_motion');
        expect(attrs.duration).toBe('0ms');
        await capturePng(
          page,
          'ph13-editorial-rtl-dark.png',
          '/',
          '1280x800',
          'dark',
          'rtl-zero-motion',
          rtlExec.manifest!.appliedRevisionHash,
        );
        await ctx.close();
      } finally {
        await rtlSrv.close();
      }

      // ------------------------------------------------------------------
      // BROWNFIELD SCENARIO A/B: Real React App Patched & Verified Before/After
      // ------------------------------------------------------------------
      const bfDir = makeTempDir('uiforge-e2e-bf-');
      fs.mkdirSync(path.join(bfDir, 'src/styles'), { recursive: true });
      fs.mkdirSync(path.join(bfDir, 'src/domain'), { recursive: true });
      fs.writeFileSync(
        path.join(bfDir, 'tsconfig.json'),
        JSON.stringify({
          compilerOptions: {
            target: 'ES2022',
            lib: ['ES2022', 'DOM'],
            module: 'ESNext',
            moduleResolution: 'bundler',
            jsx: 'react-jsx',
            strict: true,
            noEmit: true,
          },
          include: ['src/**/*'],
        }),
      );
      fs.writeFileSync(
        path.join(bfDir, 'index.html'),
        '<!doctype html><html lang="en"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><title>BF App</title><link rel="stylesheet" href="/styles/app.css"/></head><body><div id="root"></div><script type="module" src="/bundle.js"></script></body></html>',
      );
      const origBfCss =
        ':root { --brand: #9eb3c2; --bg: #ffffff; --fg: #111111; }\nbody { background: var(--bg); color: var(--fg); font-family: system-ui, sans-serif; padding: 2rem; }\n.cta { background: var(--brand); color: #ffffff; border: 0; padding: 0.75rem 1.25rem; font-weight: 700; }\n';
      const patchedBfCss =
        ':root { --brand: #0b4f9c; --bg: #ffffff; --fg: #111111; }\nbody { background: var(--bg); color: var(--fg); font-family: system-ui, sans-serif; padding: 2rem; }\n.cta { background: var(--brand); color: #ffffff; border: 0; padding: 0.75rem 1.25rem; font-weight: 700; }\n';
      const calcSrc =
        'export function calcFee(amount: number): number { return Math.round(amount * 0.025); }\n';
      fs.writeFileSync(path.join(bfDir, 'src/styles/app.css'), origBfCss);
      fs.writeFileSync(path.join(bfDir, 'src/domain/fee.ts'), calcSrc);
      fs.writeFileSync(
        path.join(bfDir, 'src/main.tsx'),
        'import { createRoot } from "react-dom/client";\nimport { calcFee } from "./domain/fee";\nconst fee = calcFee(400);\ncreateRoot(document.getElementById("root")!).render(<main><h1>Existing Portal</h1><p>Computed fee: <strong data-testid="fee">{fee}</strong></p><button type="button" className="cta">Continue</button></main>);\n',
      );

      await bundleApp(esbuild, bfDir);
      const bfSrv = await startStaticServer(bfDir);
      try {
        const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
        const page = await ctx.newPage();
        await page.goto(bfSrv.url, { waitUntil: 'networkidle' });
        expect(await page.getByTestId('fee').textContent()).toBe('10');
        await capturePng(
          page,
          'ph13-brownfield-before.png',
          '/',
          '1280x800',
          'light',
          'before',
          sha256(origBfCss),
        );

        // Now apply narrow UIForge patch through planner + executor!
        const bfPlan = planImplementation({
          projectIdentity: 'bf-portal',
          projectMode: 'BROWNFIELD',
          expectedBaseRevision: 'bf-1',
          productSpecification: finSpec.specification,
          productSpecificationHash: finSpec.snapshot.contentHash,
          projectAnalysis: {
            $schema: 'https://schemas.uiforge.dev/v1/project-analysis.json',
            execution: {
              analysisId: '00000000-0000-4000-8000-000000000009',
              timestamp: '2027-01-01T00:00:00.000Z',
              durationMs: 4,
              analyzerVersion: '1.0.0',
            },
            analysis: {
              projectIdentity: {
                name: 'bf-portal',
                framework: {
                  name: 'react',
                  version: '19.2.0',
                  router: 'none',
                  confidence: 'CONFIRMED',
                  evidence: ['src/main.tsx'],
                },
                language: { primary: 'typescript', hasTsConfig: true, strictMode: true },
                runtime: { detected: 'browser-only', confidence: 'CONFIRMED' },
                packageManager: { name: 'pnpm', lockfilePresent: true },
                workspace: { isMonorepo: false, type: 'none', rootPath: '.', packagesCount: 0 },
              },
              dependencies: {
                direct: { react: '^19.2.0', 'react-dom': '^19.2.0' },
                devDependencies: { typescript: '^5.9.3' },
                scripts: {},
                tools: { buildTools: ['esbuild'], testFrameworks: [], linters: [] },
              },
              architecture: {
                routes: [
                  {
                    routePath: '/',
                    filePath: 'src/main.tsx',
                    type: 'page',
                    routerType: 'custom',
                    hasDynamicSegments: false,
                  },
                ],
                components: [],
                styling: {
                  primaryEngine: 'vanilla-css',
                  cssVariablesCount: 3,
                  cssFiles: ['src/styles/app.css'],
                  hasDesignTokens: true,
                  tokenFiles: ['src/styles/app.css'],
                  iconLibraries: [],
                  detectedDesignSystems: [],
                },
              },
              signals: {
                responsive: {
                  hasViewportMeta: true,
                  mediaQueriesCount: 0,
                  responsiveUtilityClassesCount: 0,
                },
                accessibility: {
                  ariaAttributesCount: 0,
                  explicitRolesCount: 0,
                  semanticElementsCount: 1,
                  buttonsWithoutTypeCount: 0,
                  imagesWithoutAltCount: 0,
                  divButtonsCount: 0,
                },
                designTokens: { colorLiteralsCount: 0, spacingLiteralsCount: 0 },
              },
              git: { isGitRepository: false },
              coverage: {
                totalFilesFound: 3,
                totalFilesScanned: 3,
                totalDirectoriesScanned: 2,
                skippedFiles: [],
                limitsHit: [],
              },
              findings: [],
              recommendations: [],
              warnings: [],
              status: 'SUCCESS',
            },
          },
          brownfieldFiles: [
            { relativePath: 'src/styles/app.css', sha256Hash: sha256(origBfCss) },
            {
              relativePath: 'src/domain/fee.ts',
              sha256Hash: sha256(calcSrc),
              protectedBusinessLogic: true,
            },
          ],
          requestedBrownfieldChanges: [
            {
              relativePath: 'src/styles/app.css',
              changePurpose: 'Raise CTA --brand contrast ratio above 4.5:1',
            },
          ],
        });
        const bfExec = executeImplementation({
          plan: bfPlan,
          workspaceRoot: bfDir,
          mode: 'APPLY',
          proposedFileContents: { 'src/styles/app.css': patchedBfCss },
          approval: {
            approverKind: 'CONTROLLED_FIXTURE',
            approverLabel: 'e2e-harness',
            approvedPlanHash: bfPlan.planHash,
            authorizedPaths: ['src/styles/app.css'],
          },
        });
        expect(bfExec.manifest?.reconciliation.cleanReconciliation).toBe(true);
        expect(fs.readFileSync(path.join(bfDir, 'src/domain/fee.ts'), 'utf8')).toBe(calcSrc);

        await bundleApp(esbuild, bfDir);
        await page.goto(bfSrv.url, { waitUntil: 'networkidle' });
        expect(await page.getByTestId('fee').textContent()).toBe('10'); // Business logic preserved!
        const ctaBg = await page.evaluate(
          () => getComputedStyle(document.querySelector('.cta')!).backgroundColor,
        );
        expect(ctaBg).toBe('rgb(11, 79, 156)');
        await capturePng(
          page,
          'ph13-brownfield-after.png',
          '/',
          '1280x800',
          'light',
          'after',
          bfExec.manifest!.appliedRevisionHash,
        );
        await ctx.close();
      } finally {
        await bfSrv.close();
      }
    } finally {
      await browser.close();
    }
  }, 180000);
});
