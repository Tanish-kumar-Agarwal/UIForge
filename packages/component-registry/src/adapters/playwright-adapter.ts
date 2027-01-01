import * as fs from 'node:fs';
import { createRequire } from 'node:module';
import * as path from 'node:path';
import type { AccessibilityFinding, ResponsiveMeasurement } from '@uiforge/contracts';
import type {
  BrowserCaptureOutcome,
  BrowserVerificationAdapterPort,
  BrowserVerificationAdapterResult,
  ComputedStyleSnapshot,
  PixelComparatorPort,
  PixelDiffOutcome,
} from '../verification/adapters.js';

interface PlaywrightLike {
  chromium: {
    launch(opts: { headless: boolean; args: string[] }): Promise<BrowserLike>;
  };
}

interface BrowserLike {
  version(): string;
  newContext(opts: Record<string, unknown>): Promise<BrowserContextLike>;
  close(): Promise<void>;
}

interface BrowserContextLike {
  newPage(): Promise<PageLike>;
  route(
    pattern: string,
    handler: (route: {
      request(): { url(): string };
      abort(): Promise<void>;
      continue(): Promise<void>;
    }) => Promise<void>,
  ): Promise<void>;
  close(): Promise<void>;
}

interface PageLike {
  setViewportSize(size: { width: number; height: number }): Promise<void>;
  setContent(html: string, opts?: { waitUntil?: string; timeout?: number }): Promise<void>;
  on(event: 'pageerror' | 'console' | 'requestfailed', handler: (arg: unknown) => void): void;
  evaluate<T, A = undefined>(fn: (arg: A) => T | Promise<T>, arg?: A): Promise<T>;
  screenshot(opts: {
    type: 'png';
    fullPage?: boolean;
    animations?: 'disabled' | 'allow';
  }): Promise<Buffer>;
  keyboard: {
    press(key: string): Promise<void>;
  };
  locator(selector: string): {
    first(): {
      count(): Promise<number>;
      click(): Promise<void>;
      focus(): Promise<void>;
      hover(): Promise<void>;
      getAttribute(name: string): Promise<string | null>;
    };
    count(): Promise<number>;
  };
  close(): Promise<void>;
}

function resolveCandidateModule<T>(
  moduleName: string,
  explicitDir?: string,
): { mod: T; location: string } | null {
  const candidates: string[] = [];
  if (explicitDir) candidates.push(path.join(explicitDir, moduleName));
  if (process.env['UIFORGE_PLAYWRIGHT_PATH'] && moduleName === 'playwright') {
    candidates.push(process.env['UIFORGE_PLAYWRIGHT_PATH']);
  }
  const pkgNodeModules = path.resolve(
    process.cwd(),
    'packages',
    'component-registry',
    'node_modules',
  );
  candidates.push(path.join(pkgNodeModules, moduleName));
  candidates.push(moduleName);
  const repoProtoDir = path.resolve(
    process.cwd(),
    'research',
    'phase-02',
    'phase-02.4-technical-prototypes',
    'node_modules',
  );
  candidates.push(path.join(repoProtoDir, moduleName));

  const pkgReq = (() => {
    try {
      return createRequire(
        path.resolve(process.cwd(), 'packages', 'component-registry', 'package.json'),
      );
    } catch {
      return null;
    }
  })();
  const req = createRequire(import.meta.url);
  for (const c of candidates) {
    try {
      const mod = req(c) as T;
      return { mod, location: c };
    } catch {
      if (pkgReq && c === moduleName) {
        try {
          const mod = pkgReq(c) as T;
          return { mod, location: pkgReq.resolve(c) };
        } catch {
          // continue
        }
      }
    }
  }
  return null;
}

interface AxeBuilderLike {
  withTags(tags: string[]): AxeBuilderLike;
  analyze(): Promise<{
    testEngine?: { name?: string; version?: string };
    passes: Array<{ id: string }>;
    violations: Array<{
      id: string;
      impact?: string | null;
      help: string;
      tags: string[];
      nodes: Array<{ target?: unknown[]; failureSummary?: string }>;
    }>;
    incomplete: Array<{
      id: string;
      impact?: string | null;
      help: string;
      tags: string[];
      nodes: Array<{ target?: unknown[]; failureSummary?: string }>;
    }>;
    inapplicable: Array<{ id: string }>;
  }>;
}

type AxeBuilderCtor = new (opts: { page: PageLike }) => AxeBuilderLike;

function resolveAxeBuilder(explicitDir?: string): AxeBuilderCtor | null {
  const resolved = resolveCandidateModule<
    { AxeBuilder?: AxeBuilderCtor; default?: AxeBuilderCtor } | AxeBuilderCtor
  >('@axe-core/playwright', explicitDir);
  if (!resolved) return null;
  if (typeof resolved.mod === 'function') return resolved.mod;
  if (typeof resolved.mod.AxeBuilder === 'function') return resolved.mod.AxeBuilder;
  if (typeof resolved.mod.default === 'function') return resolved.mod.default;
  return null;
}

export function isLocalPlaywrightAvailable(explicitDir?: string): boolean {
  return resolveCandidateModule<PlaywrightLike>('playwright', explicitDir) !== null;
}

/**
 * Creates a real local pixelmatch + pngjs visual comparator adapter when installed.
 * Zero new dependencies; fails honestly if unavailable.
 */
export function createPixelmatchComparator(
  explicitNodeModulesDir?: string,
): PixelComparatorPort | undefined {
  const pmResolved = resolveCandidateModule<
    { default?: (...a: unknown[]) => number } | ((...a: unknown[]) => number)
  >('pixelmatch', explicitNodeModulesDir);
  const pngResolved = resolveCandidateModule<{
    PNG: {
      new (opts: { width: number; height: number }): {
        data: Buffer;
        width: number;
        height: number;
      };
      sync: {
        read(buf: Buffer): { data: Buffer; width: number; height: number };
        write(png: { data: Buffer; width: number; height: number }): Buffer;
      };
    };
  }>('pngjs', explicitNodeModulesDir);

  if (!pmResolved || !pngResolved) return undefined;
  const pixelmatchFn =
    typeof pmResolved.mod === 'function' ? pmResolved.mod : pmResolved.mod.default;
  if (typeof pixelmatchFn !== 'function') return undefined;
  const { PNG } = pngResolved.mod;

  let pmVersion = '7.x';
  try {
    const pkgPath = path.join(path.dirname(pmResolved.location), 'pixelmatch', 'package.json');
    if (fs.existsSync(pkgPath)) {
      pmVersion = String(JSON.parse(fs.readFileSync(pkgPath, 'utf8')).version ?? pmVersion);
    }
  } catch {
    // non-fatal
  }

  return {
    compare({ baselinePng, candidatePng, threshold = 0.1, includeAA = false }): PixelDiffOutcome {
      try {
        const imgA = PNG.sync.read(baselinePng);
        const imgB = PNG.sync.read(candidatePng);
        if (imgA.width !== imgB.width || imgA.height !== imgB.height) {
          return {
            executed: true,
            toolIdentity: `pixelmatch@${pmVersion}+pngjs`,
            toolVersion: pmVersion,
            errorMessage: `Dimension mismatch: ${imgA.width}x${imgA.height} vs ${imgB.width}x${imgB.height}.`,
          };
        }
        const diff = new PNG({ width: imgA.width, height: imgA.height });
        const mismatched = pixelmatchFn(imgA.data, imgB.data, diff.data, imgA.width, imgA.height, {
          threshold,
          includeAA,
        });
        const total = imgA.width * imgA.height;
        return {
          executed: true,
          toolIdentity: `pixelmatch@${pmVersion}+pngjs`,
          toolVersion: pmVersion,
          widthPx: imgA.width,
          heightPx: imgA.height,
          mismatchedPixels: mismatched,
          totalPixels: total,
          mismatchRatio: total > 0 ? mismatched / total : 0,
          diffPngBuffer: PNG.sync.write(diff),
        };
      } catch (err) {
        return {
          executed: false,
          toolIdentity: `pixelmatch@${pmVersion}+pngjs`,
          errorMessage: err instanceof Error ? err.message : 'Pixel comparison failed.',
        };
      }
    },
  };
}

/**
 * Checks whether a PNG buffer is blank/uniform (e.g., empty white/transparent shell).
 */
function detectBlankPng(pngBuffer: Buffer, explicitNodeModulesDir?: string): boolean | undefined {
  const pngResolved = resolveCandidateModule<{
    PNG: { sync: { read(buf: Buffer): { data: Buffer; width: number; height: number } } };
  }>('pngjs', explicitNodeModulesDir);
  if (!pngResolved) return undefined;
  try {
    const img = pngResolved.mod.PNG.sync.read(pngBuffer);
    const data = img.data;
    if (data.length < 4) return true;
    const r0 = data[0]!;
    const g0 = data[1]!;
    const b0 = data[2]!;
    const a0 = data[3]!;
    const step = Math.max(1, Math.floor((img.width * img.height) / 4000));
    for (let p = 0; p < img.width * img.height; p += step) {
      const i = p * 4;
      if (
        Math.abs(data[i]! - r0) > 2 ||
        Math.abs(data[i + 1]! - g0) > 2 ||
        Math.abs(data[i + 2]! - b0) > 2 ||
        Math.abs(data[i + 3]! - a0) > 2
      ) {
        return false;
      }
    }
    return true;
  } catch {
    return undefined;
  }
}

/**
 * Real headless Playwright Chromium verification adapter (PH10.6-06, PH10.7-03/04/05).
 *
 * Security & determinism invariants:
 * - Blocks `file://` and ALL external network egress via `page.route()`
 * - Uses `--font-render-hinting=none`, fixed DPR, fixed locale, fixed timezone `UTC`
 * - Reports `axeCoreStatus: 'NOT_INSTALLED'` honestly unless axe-core is installed
 * - Fails closed with `executed: false` + `blockedReason` when Playwright/Chromium is unavailable
 */
export function createPlaywrightBrowserAdapter(
  options: { explicitNodeModulesDir?: string; timeoutMs?: number } = {},
): BrowserVerificationAdapterPort {
  const resolved = resolveCandidateModule<PlaywrightLike>(
    'playwright',
    options.explicitNodeModulesDir,
  );

  return {
    executionMode: 'HOST_CONTROLLED',
    async runSpecimen(args): Promise<BrowserVerificationAdapterResult> {
      const start = performance.now();
      const timeoutMs = args.timeoutMs ?? options.timeoutMs ?? 15_000;

      if (!resolved) {
        return {
          executed: false,
          toolIdentity: 'playwright-unavailable',
          durationMs: 0,
          responsiveMeasurements: [],
          accessibilityFindings: [],
          axeCoreStatus: 'NOT_INSTALLED',
          captures: args.screenshotSpecs.map((spec) => ({
            spec,
            errorMessage: 'Playwright browser runtime is not installed in this environment.',
          })),
          computedStyles: [],
          consoleErrors: [],
          failedNetworkRequests: [],
          blockedReason:
            'Playwright/Chromium unavailable; browser responsive, accessibility, and screenshot gates remain BLOCKED.',
        };
      }

      let browser: BrowserLike | null = null;
      const consoleErrors: string[] = [];
      const failedNetworkRequests: string[] = [];
      const responsiveMeasurements: ResponsiveMeasurement[] = [];
      const accessibilityFindings: AccessibilityFinding[] = [];
      const captures: BrowserCaptureOutcome[] = [];
      let computedStyles: ComputedStyleSnapshot[] = [];
      let axeCoreStatus: BrowserVerificationAdapterResult['axeCoreStatus'] = 'NOT_INSTALLED';
      let axeVersion: string | undefined;
      let axeSummary: BrowserVerificationAdapterResult['axeSummary'];
      const AxeBuilderCtor = resolveAxeBuilder(options.explicitNodeModulesDir);

      try {
        browser = await resolved.mod.chromium.launch({
          headless: true,
          args: [
            '--font-render-hinting=none',
            '--disable-dev-shm-usage',
            '--disable-background-networking',
          ],
        });
        const browserVersion = browser.version();

        const makeContext = async (cfg: {
          width: number;
          height: number;
          dpr?: number;
          locale?: string;
          timezone?: string;
          colorScheme?: 'light' | 'dark';
          reducedMotion?: boolean;
        }): Promise<{ ctx: BrowserContextLike; page: PageLike }> => {
          const ctx = await browser!.newContext({
            viewport: { width: cfg.width, height: cfg.height },
            deviceScaleFactor: cfg.dpr ?? 1,
            locale: cfg.locale ?? 'en-US',
            timezoneId: cfg.timezone ?? 'UTC',
            colorScheme: cfg.colorScheme ?? 'light',
            reducedMotion: cfg.reducedMotion ? 'reduce' : 'no-preference',
            bypassCSP: false,
          });
          // Strict egress & file:// isolation!
          await ctx.route('**/*', async (route) => {
            const url = route.request().url();
            if (url === 'about:blank' || url.startsWith('data:')) {
              await route.continue();
              return;
            }
            failedNetworkRequests.push(url);
            await route.abort();
          });
          const page = await ctx.newPage();
          page.on('pageerror', (err) => consoleErrors.push(String(err)));
          page.on('console', (msg) => {
            const m = msg as { type(): string; text(): string };
            if (m.type() === 'error') consoleErrors.push(m.text());
          });
          page.on('requestfailed', (req) => {
            const r = req as { url(): string };
            const u = r.url();
            if (u && u !== 'about:blank' && !u.startsWith('data:')) {
              if (!failedNetworkRequests.includes(u)) failedNetworkRequests.push(u);
            }
          });
          return { ctx, page };
        };

        // 1. Responsive geometry matrix across all viewports
        const baseCtx = await makeContext({
          width: args.viewports[0]?.width ?? 1024,
          height: args.viewports[0]?.height ?? 768,
          reducedMotion: true,
        });
        try {
          await baseCtx.page.setContent(args.htmlContent, {
            waitUntil: 'load',
            timeout: timeoutMs,
          });
          await baseCtx.page.evaluate(async () => {
            await document.fonts.ready;
            // Allow React 19 concurrent createRoot().render() to commit before measuring DOM
            const deadline = performance.now() + 2000;
            const rootEl = document.getElementById('specimen-root');
            const win = window as unknown as Record<string, unknown>;
            while (
              win['__UIFORGE_RUNTIME_PROVENANCE__'] &&
              rootEl &&
              rootEl.childNodes.length === 0 &&
              !win['__UIFORGE_MOUNT_ERROR__'] &&
              performance.now() < deadline
            ) {
              await new Promise<void>((r) => requestAnimationFrame(() => r()));
            }
          });
          const mountErr = await baseCtx.page.evaluate(() => {
            const win = window as unknown as Record<string, unknown>;
            return typeof win['__UIFORGE_MOUNT_ERROR__'] === 'string'
              ? win['__UIFORGE_MOUNT_ERROR__']
              : null;
          });
          if (mountErr) {
            consoleErrors.push(`React mount error: ${mountErr}`);
          }

          for (const vp of args.viewports) {
            await baseCtx.page.setViewportSize({ width: vp.width, height: vp.height });
            await baseCtx.page.evaluate(
              (cfg) => {
                document.documentElement.setAttribute('dir', cfg.direction);
                const root = document.getElementById('specimen-root');
                if (root) {
                  if (cfg.containerWidth) {
                    root.style.maxWidth = `${cfg.containerWidth}px`;
                    root.style.width = '100%';
                  } else {
                    root.style.maxWidth = '';
                  }
                }
              },
              { direction: vp.direction, containerWidth: vp.containerWidth },
            );
            // Flush layout deterministically using double rAF (no arbitrary sleeps!)
            await baseCtx.page.evaluate(
              () =>
                new Promise<void>((resolve) =>
                  requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
                ),
            );

            const geom = await baseCtx.page.evaluate(
              (cfg) => {
                const docEl = document.documentElement;
                const scrollW = docEl.scrollWidth;
                const clientW = docEl.clientWidth;
                const overflowPx = Math.max(0, scrollW - clientW);

                const scrollContainers = Array.from(document.querySelectorAll('*')).filter((el) => {
                  const cs = getComputedStyle(el);
                  return (
                    (cs.overflowX === 'auto' || cs.overflowX === 'scroll') &&
                    el.scrollWidth > el.clientWidth
                  );
                }).length;

                const interactiveEls = Array.from(
                  document.querySelectorAll<HTMLElement>(
                    'button, a[href], input:not([type="hidden"]), select, textarea, summary, [role="button"], [role="tab"], [role="switch"]',
                  ),
                ).filter((el) => {
                  const r = el.getBoundingClientRect();
                  const cs = getComputedStyle(el);
                  return (
                    r.width > 0 &&
                    r.height > 0 &&
                    cs.visibility !== 'hidden' &&
                    cs.display !== 'none'
                  );
                });

                let minW: number | undefined;
                let minH: number | undefined;
                let below24 = 0;
                let below44 = 0;
                let overlapping = 0;
                const rects = interactiveEls.map((el) => el.getBoundingClientRect());
                for (const r of rects) {
                  if (minW === undefined || r.width < minW) minW = r.width;
                  if (minH === undefined || r.height < minH) minH = r.height;
                  if (r.width < 23.5 || r.height < 23.5) below24++;
                  if (r.width < 43.5 || r.height < 43.5) below44++;
                }
                for (let i = 0; i < rects.length; i++) {
                  for (let j = i + 1; j < rects.length; j++) {
                    const a = rects[i]!;
                    const b = rects[j]!;
                    const overlapW = Math.min(a.right, b.right) - Math.max(a.left, b.left);
                    const overlapH = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
                    if (overlapW > 2 && overlapH > 2) overlapping++;
                  }
                }

                // Clipped elements check (excluding intentional localized scroll containers)
                let clipped = 0;
                const allEls = Array.from(
                  document.querySelectorAll<HTMLElement>('#specimen-root *'),
                );
                for (const el of allEls) {
                  const cs = getComputedStyle(el);
                  if (cs.overflowX === 'auto' || cs.overflowX === 'scroll') continue;
                  const r = el.getBoundingClientRect();
                  if (r.width === 0 || r.height === 0) continue;
                  const inScrollParent = Boolean(el.closest('[data-localized-scroll="true"]'));
                  if (!inScrollParent && r.right > clientW + 2) clipped++;
                }

                const issues: string[] = [];
                if (overflowPx > 1) {
                  issues.push(
                    `Page-level horizontal overflow of ${overflowPx.toFixed(1)}px at ${cfg.width}px (${cfg.direction}).`,
                  );
                }
                if (clipped > 0) {
                  issues.push(`${clipped} element(s) extend/clip past ${clientW}px viewport edge.`);
                }
                if (overlapping > 0) {
                  issues.push(`${overlapping} overlapping interactive control pair(s) detected.`);
                }
                if (below24 > 0) {
                  issues.push(
                    `${below24} interactive control(s) fall below WCAG 2.2 SC 2.5.8 24x24px AA minimum.`,
                  );
                }
                return {
                  documentScrollWidth: Math.round(scrollW),
                  documentClientWidth: Math.round(clientW),
                  pageHorizontalOverflowPx: Math.round(overflowPx * 10) / 10,
                  localizedScrollContainers: scrollContainers,
                  clippedElements: clipped,
                  overlappingControls: overlapping,
                  missingPrimaryActions: 0,
                  ...(minW !== undefined
                    ? { minInteractiveWidthPx: Math.round(minW * 10) / 10 }
                    : {}),
                  ...(minH !== undefined
                    ? { minInteractiveHeightPx: Math.round(minH * 10) / 10 }
                    : {}),
                  belowAaTarget24PxCount: below24,
                  belowRecommended44PxCount: below44,
                  longTextHandled: overflowPx <= 1 && clipped === 0,
                  passed: issues.length === 0,
                  issues,
                };
              },
              { width: vp.width, direction: vp.direction },
            );

            responsiveMeasurements.push({
              viewportWidth: vp.width,
              viewportHeight: vp.height,
              ...(vp.containerWidth ? { containerWidth: vp.containerWidth } : {}),
              direction: vp.direction,
              ...geom,
            });
          }

          // 2. Layer B: Real Chromium DOM / ARIA / Contrast / Semantics check (axe-core NOT installed!)
          await baseCtx.page.setViewportSize({ width: 1024, height: 768 });
          await baseCtx.page.evaluate(() => {
            document.documentElement.setAttribute('dir', 'ltr');
          });
          const layerB = await baseCtx.page.evaluate(() => {
            const findings: Array<{
              ruleId: string;
              criterion: string;
              severity: 'CRITICAL' | 'SERIOUS' | 'MODERATE' | 'MINOR' | 'INFO';
              status: 'PASS' | 'FAIL';
              message: string;
              selector?: string;
            }> = [];

            const parseRgb = (s: string): [number, number, number, number] | null => {
              const m = s.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([0-9.]+))?\)/);
              if (!m) return null;
              return [
                Number(m[1]),
                Number(m[2]),
                Number(m[3]),
                m[4] === undefined ? 1 : Number(m[4]),
              ];
            };
            const relLum = (rgb: [number, number, number, number]): number => {
              const ch = [rgb[0], rgb[1], rgb[2]].map((v) => {
                const c = v / 255;
                return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
              });
              return 0.2126 * ch[0]! + 0.7152 * ch[1]! + 0.0722 * ch[2]!;
            };
            const effectiveBg = (el: Element): [number, number, number, number] => {
              let cur: Element | null = el;
              while (cur) {
                const parsed = parseRgb(getComputedStyle(cur).backgroundColor);
                if (parsed && parsed[3] >= 0.95) return parsed;
                cur = cur.parentElement;
              }
              return [255, 255, 255, 1];
            };
            const contrastRatio = (
              fg: [number, number, number, number],
              bg: [number, number, number, number],
            ): number => {
              const l1 = relLum(fg);
              const l2 = relLum(bg);
              return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
            };

            // Duplicate ID check
            const idCounts = new Map<string, number>();
            for (const el of Array.from(document.querySelectorAll('[id]'))) {
              idCounts.set(el.id, (idCounts.get(el.id) ?? 0) + 1);
            }
            const dupIds = [...idCounts.entries()].filter(([, n]) => n > 1).map(([id]) => id);
            findings.push({
              ruleId: 'LB-DUPLICATE-IDS',
              criterion: 'WCAG 2.2 SC 4.1.1 / DOM integrity',
              severity: dupIds.length > 0 ? 'SERIOUS' : 'INFO',
              status: dupIds.length > 0 ? 'FAIL' : 'PASS',
              message:
                dupIds.length > 0
                  ? `Duplicate DOM IDs found: ${dupIds.join(', ')}.`
                  : 'All DOM IDs unique.',
            });

            // Buttons & links accessible names
            for (const el of Array.from(document.querySelectorAll('button, a[href]'))) {
              const text = (el.textContent ?? '').trim();
              const ariaLabel = el.getAttribute('aria-label')?.trim() ?? '';
              const ariaLabelledBy = el.getAttribute('aria-labelledby');
              const hasName = Boolean(
                text ||
                ariaLabel ||
                (ariaLabelledBy && document.getElementById(ariaLabelledBy)?.textContent?.trim()),
              );
              if (!hasName) {
                findings.push({
                  ruleId: 'LB-ACCESSIBLE-NAME',
                  criterion: 'WCAG 2.2 SC 4.1.2',
                  severity: 'CRITICAL',
                  status: 'FAIL',
                  message: `Interactive <${el.tagName.toLowerCase()}> has no accessible name.`,
                  selector: el.tagName.toLowerCase() + (el.id ? `#${el.id}` : ''),
                });
              }
            }

            // Form input labels
            for (const el of Array.from(
              document.querySelectorAll('input:not([type="hidden"]), select, textarea'),
            )) {
              const id = el.getAttribute('id');
              const ariaLabel = el.getAttribute('aria-label')?.trim();
              const ariaLabelledBy = el.getAttribute('aria-labelledby');
              const wrapped = Boolean(el.closest('label'));
              const explicit = Boolean(
                id && document.querySelector(`label[for="${CSS.escape(id)}"]`),
              );
              if (!wrapped && !explicit && !ariaLabel && !ariaLabelledBy) {
                findings.push({
                  ruleId: 'LB-FORM-LABEL',
                  criterion: 'WCAG 2.2 SC 1.3.1 / 3.3.2',
                  severity: 'CRITICAL',
                  status: 'FAIL',
                  message: `Form control <${el.tagName.toLowerCase()}> lacks associated label or aria-label.`,
                  selector: el.tagName.toLowerCase() + (id ? `#${id}` : ''),
                });
              }
            }

            // Images missing alt
            for (const img of Array.from(document.querySelectorAll('img'))) {
              if (!img.hasAttribute('alt')) {
                findings.push({
                  ruleId: 'LB-IMG-ALT',
                  criterion: 'WCAG 2.2 SC 1.1.1',
                  severity: 'CRITICAL',
                  status: 'FAIL',
                  message: '<img> missing alt attribute.',
                  selector: 'img',
                });
              }
            }

            // Contrast check on visible text-bearing elements
            let contrastChecked = 0;
            let contrastFails = 0;
            for (const el of Array.from(
              document.querySelectorAll<HTMLElement>(
                'button, a, p, h1, h2, h3, label, th, td, span[data-check-contrast], [role="status"]',
              ),
            )) {
              const r = el.getBoundingClientRect();
              const cs = getComputedStyle(el);
              if (
                r.width === 0 ||
                r.height === 0 ||
                cs.visibility === 'hidden' ||
                cs.display === 'none'
              )
                continue;
              if (el.hasAttribute('disabled') || el.getAttribute('aria-disabled') === 'true')
                continue;
              const txt = (el.textContent ?? '').trim();
              if (!txt) continue;
              const fg = parseRgb(cs.color);
              const bg = effectiveBg(el);
              if (!fg) continue;
              const ratio = contrastRatio(fg, bg);
              const fsPx = Number.parseFloat(cs.fontSize);
              const weight = Number.parseInt(cs.fontWeight, 10) || 400;
              const isLarge = fsPx >= 24 || (fsPx >= 18.66 && weight >= 700);
              const minReq = isLarge ? 3.0 : 4.5;
              contrastChecked++;
              if (ratio < minReq) {
                contrastFails++;
                findings.push({
                  ruleId: 'LB-TEXT-CONTRAST',
                  criterion: 'WCAG 2.2 SC 1.4.3',
                  severity: 'SERIOUS',
                  status: 'FAIL',
                  message: `Text contrast ${ratio.toFixed(2)}:1 on <${el.tagName.toLowerCase()}> ('${txt.slice(0, 28)}') is below ${minReq}:1 minimum.`,
                  selector: el.tagName.toLowerCase() + (el.id ? `#${el.id}` : ''),
                });
              }
            }
            if (contrastFails === 0 && contrastChecked > 0) {
              findings.push({
                ruleId: 'LB-TEXT-CONTRAST',
                criterion: 'WCAG 2.2 SC 1.4.3',
                severity: 'INFO',
                status: 'PASS',
                message: `All ${contrastChecked} checked visible text element(s) met WCAG 2.2 SC 1.4.3 contrast minimums.`,
              });
            }

            // WCAG 2.2 SC 1.4.12 Text Spacing override resilience check (reverted cleanly after measure)
            const spacingStyle = document.createElement('style');
            spacingStyle.textContent =
              '#specimen-root, #specimen-root * { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; } #specimen-root p { margin-bottom: 2em !important; }';
            document.head.appendChild(spacingStyle);
            const spacingOverflowPx = Math.max(
              0,
              document.documentElement.scrollWidth - document.documentElement.clientWidth,
            );
            spacingStyle.remove();
            findings.push({
              ruleId: 'LB-TEXT-SPACING-1412',
              criterion: 'WCAG 2.2 SC 1.4.12',
              severity: spacingOverflowPx > 2 ? 'SERIOUS' : 'INFO',
              status: spacingOverflowPx > 2 ? 'FAIL' : 'PASS',
              message:
                spacingOverflowPx > 2
                  ? `Horizontal overflow of ${spacingOverflowPx.toFixed(1)}px observed under SC 1.4.12 text-spacing overrides.`
                  : 'No page-level horizontal overflow observed under SC 1.4.12 text-spacing overrides.',
            });

            // Collect computed styles for visual critique
            const styles: Array<{
              selector: string;
              fontFamily: string;
              fontSizePx: number;
              fontWeight: string;
              lineHeightPx: number;
              color: string;
              backgroundColor: string;
              borderRadiusPx: number;
              outlineStyle: string;
              outlineWidthPx: number;
              paddingTopPx: number;
              paddingLeftPx: number;
              display: string;
              contrastRatio?: number;
            }> = [];
            for (const sel of [
              'h1',
              'h2',
              'h3',
              'p',
              'button',
              'input',
              'table',
              'th',
              'td',
              'nav a',
            ]) {
              const el = document.querySelector<HTMLElement>(sel);
              if (!el) continue;
              const cs = getComputedStyle(el);
              const fg = parseRgb(cs.color);
              const bg = effectiveBg(el);
              styles.push({
                selector: sel,
                fontFamily: cs.fontFamily,
                fontSizePx: Math.round(Number.parseFloat(cs.fontSize) * 100) / 100,
                fontWeight: cs.fontWeight,
                lineHeightPx: Number.isFinite(Number.parseFloat(cs.lineHeight))
                  ? Math.round(Number.parseFloat(cs.lineHeight) * 100) / 100
                  : 0,
                color: cs.color,
                backgroundColor: `rgb(${bg[0]}, ${bg[1]}, ${bg[2]})`,
                borderRadiusPx: Number.parseFloat(cs.borderRadius) || 0,
                outlineStyle: cs.outlineStyle,
                outlineWidthPx: Number.parseFloat(cs.outlineWidth) || 0,
                paddingTopPx: Number.parseFloat(cs.paddingTop) || 0,
                paddingLeftPx: Number.parseFloat(cs.paddingLeft) || 0,
                display: cs.display,
                ...(fg ? { contrastRatio: Math.round(contrastRatio(fg, bg) * 100) / 100 } : {}),
              });
            }
            return { findings, styles };
          });

          computedStyles = layerB.styles;
          for (const f of layerB.findings) {
            accessibilityFindings.push({
              ruleId: f.ruleId,
              layer: 'LAYER_B_AUTOMATED_BROWSER',
              standardClass: 'WCAG_NORMATIVE',
              criterion: f.criterion,
              severity: f.severity,
              status: f.status,
              message: f.message,
              ...(f.selector ? { affectedSelector: f.selector } : {}),
            });
          }

          // 2b. Authoritative @axe-core/playwright execution (devDependency OS-A11Y-02, MPL-2.0)
          if (AxeBuilderCtor) {
            const axeTags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
            try {
              const axeRes = await new AxeBuilderCtor({ page: baseCtx.page })
                .withTags(axeTags)
                .analyze();
              axeCoreStatus = 'EXECUTED';
              axeVersion = axeRes.testEngine?.version ?? 'unknown';
              axeSummary = {
                passes: axeRes.passes.length,
                violations: axeRes.violations.length,
                incomplete: axeRes.incomplete.length,
                inapplicable: axeRes.inapplicable.length,
                tags: axeTags,
              };
              const mapImpact = (
                impact?: string | null,
              ): 'CRITICAL' | 'SERIOUS' | 'MODERATE' | 'MINOR' | 'INFO' => {
                if (impact === 'critical') return 'CRITICAL';
                if (impact === 'serious') return 'SERIOUS';
                if (impact === 'moderate') return 'MODERATE';
                if (impact === 'minor') return 'MINOR';
                return 'SERIOUS';
              };
              accessibilityFindings.push({
                ruleId: 'AXE-CORE-AUDIT',
                layer: 'LAYER_B_AUTOMATED_BROWSER',
                standardClass: 'WCAG_NORMATIVE',
                criterion: axeTags.join(', '),
                severity: axeRes.violations.length > 0 ? 'SERIOUS' : 'INFO',
                status: axeRes.violations.length > 0 ? 'FAIL' : 'PASS',
                message: `axe-core@${axeVersion}: ${axeRes.passes.length} passed rule(s), ${axeRes.violations.length} violation(s), ${axeRes.incomplete.length} incomplete, ${axeRes.inapplicable.length} inapplicable.`,
              });
              for (const v of axeRes.violations) {
                const firstSel = String(v.nodes[0]?.target?.[0] ?? '').slice(0, 220);
                const evText = String(v.nodes[0]?.failureSummary ?? '').slice(0, 300);
                accessibilityFindings.push({
                  ruleId: `AXE-${v.id}`,
                  layer: 'LAYER_B_AUTOMATED_BROWSER',
                  standardClass: 'WCAG_NORMATIVE',
                  criterion: v.tags.filter((t) => /^wcag/i.test(t)).join(', ') || 'WCAG 2.2 AA',
                  severity: mapImpact(v.impact),
                  status: 'FAIL',
                  message: `[axe-core@${axeVersion}] ${v.help} (${v.nodes.length} node(s)).`,
                  ...(firstSel ? { affectedSelector: firstSel } : {}),
                  ...(evText ? { evidence: evText } : {}),
                });
              }
              for (const inc of axeRes.incomplete.slice(0, 15)) {
                const firstSel = String(inc.nodes[0]?.target?.[0] ?? '').slice(0, 220);
                accessibilityFindings.push({
                  ruleId: `AXE-INCOMPLETE-${inc.id}`,
                  layer: 'LAYER_B_AUTOMATED_BROWSER',
                  standardClass: 'WCAG_NORMATIVE',
                  criterion: inc.tags.filter((t) => /^wcag/i.test(t)).join(', ') || 'WCAG 2.2 AA',
                  severity: 'INFO',
                  status: 'INCOMPLETE',
                  message: `[axe-core@${axeVersion}] Manual review needed: ${inc.help} (${inc.nodes.length} node(s)).`,
                  ...(firstSel ? { affectedSelector: firstSel } : {}),
                });
              }
            } catch (axeErr) {
              axeCoreStatus = 'BLOCKED';
              accessibilityFindings.push({
                ruleId: 'AXE-CORE-AUDIT',
                layer: 'LAYER_B_AUTOMATED_BROWSER',
                standardClass: 'WCAG_NORMATIVE',
                criterion: 'WCAG 2.2 AA',
                severity: 'SERIOUS',
                status: 'INCOMPLETE',
                message: `axe-core execution failed: ${axeErr instanceof Error ? axeErr.message : String(axeErr)}`,
              });
            }
          }

          // 3. Layer C: Real keyboard / focus / Escape / dialog trap / reduced-motion behavior checks!
          const firstInteractiveCount = await baseCtx.page
            .locator(
              'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), summary, [tabindex="0"]',
            )
            .count();
          if (firstInteractiveCount > 0) {
            await baseCtx.page.keyboard.press('Tab');
            const focusOk = await baseCtx.page.evaluate(() => {
              const active = document.activeElement;
              if (!active || active === document.body)
                return { focused: false, tag: 'body', visible: false };
              const cs = getComputedStyle(active);
              const hasOutline =
                cs.outlineStyle !== 'none' && Number.parseFloat(cs.outlineWidth) >= 1;
              const hasRingShadow = cs.boxShadow !== 'none' && cs.boxShadow.length > 0;
              return {
                focused: true,
                tag: active.tagName.toLowerCase(),
                visible: hasOutline || hasRingShadow,
              };
            });
            accessibilityFindings.push({
              ruleId: 'LC-KEYBOARD-TAB-FOCUS',
              layer: 'LAYER_C_BEHAVIOR',
              standardClass: 'WCAG_NORMATIVE',
              criterion: 'WCAG 2.2 SC 2.1.1 / 2.4.7',
              severity: focusOk.focused && focusOk.visible ? 'INFO' : 'SERIOUS',
              status: focusOk.focused && focusOk.visible ? 'PASS' : 'FAIL',
              message: focusOk.focused
                ? focusOk.visible
                  ? `Tab moved focus to <${focusOk.tag}> with visible indicator.`
                  : `Tab moved focus to <${focusOk.tag}> but no outline/box-shadow indicator detected.`
                : 'Tab failed to move focus to any interactive control.',
            });
          }

          // Interaction-specific modal check (only for modal/integration specimens with dialog trigger!)
          if (args.interactionKind === 'modal') {
            const trigger = baseCtx.page.locator('[data-dialog-trigger]').first();
            if ((await trigger.count()) > 0) {
              await trigger.focus();
              await baseCtx.page.keyboard.press('Enter');
              const opened = await baseCtx.page.evaluate(() => {
                const dlg = document.querySelector('[role="dialog"][aria-modal="true"]');
                const isHidden =
                  !dlg ||
                  dlg.hasAttribute('hidden') ||
                  Boolean(dlg.closest('[hidden]')) ||
                  getComputedStyle(dlg).display === 'none';
                return {
                  open: !isHidden,
                  focusInside: Boolean(dlg && dlg.contains(document.activeElement)),
                };
              });
              // Check Shift+Tab wraps inside modal dialog rather than leaking behind backdrop
              await baseCtx.page.keyboard.press('Shift+Tab');
              const trappedInside = await baseCtx.page.evaluate(() => {
                const dlg = document.querySelector('[role="dialog"][aria-modal="true"]');
                return Boolean(dlg && dlg.contains(document.activeElement));
              });
              await baseCtx.page.keyboard.press('Escape');
              const closedAndRestored = await baseCtx.page.evaluate(() => {
                const dlg = document.querySelector('[role="dialog"][aria-modal="true"]');
                const trig = document.querySelector('[data-dialog-trigger]');
                const isHidden =
                  !dlg ||
                  dlg.hasAttribute('hidden') ||
                  Boolean(dlg.closest('[hidden]')) ||
                  getComputedStyle(dlg).display === 'none';
                return {
                  closed: isHidden,
                  restored: document.activeElement === trig,
                };
              });
              const modalOk =
                opened.open &&
                opened.focusInside &&
                trappedInside &&
                closedAndRestored.closed &&
                closedAndRestored.restored;
              accessibilityFindings.push({
                ruleId: 'LC-MODAL-FOCUS-ESCAPE-RESTORE',
                layer: 'LAYER_C_BEHAVIOR',
                standardClass: 'APG_GUIDANCE',
                criterion: 'WCAG 2.2 SC 2.1.1 / 2.1.2 / 2.4.3',
                severity: modalOk ? 'INFO' : 'SERIOUS',
                status: modalOk ? 'PASS' : 'FAIL',
                message: modalOk
                  ? 'Modal opened via Enter, moved focus inside, trapped Shift+Tab, closed on Escape, and restored focus to trigger.'
                  : `Modal behavior defect: open=${opened.open}, focusInside=${opened.focusInside}, trapped=${trappedInside}, closed=${closedAndRestored.closed}, focusRestored=${closedAndRestored.restored}.`,
              });
            }
          }

          if (args.interactionKind === 'stateful') {
            const moveBtn = baseCtx.page.locator('[data-move-down]').first();
            if ((await moveBtn.count()) > 0) {
              const beforeOrder = await baseCtx.page.evaluate(() =>
                Array.from(document.querySelectorAll('[data-reorder-item]')).map((e) =>
                  e.getAttribute('data-reorder-item'),
                ),
              );
              await moveBtn.click();
              const afterOrder = await baseCtx.page.evaluate(() =>
                Array.from(document.querySelectorAll('[data-reorder-item]')).map((e) =>
                  e.getAttribute('data-reorder-item'),
                ),
              );
              const moved = beforeOrder.join(',') !== afterOrder.join(',');
              accessibilityFindings.push({
                ruleId: 'LC-NON-DRAG-REORDER',
                layer: 'LAYER_C_BEHAVIOR',
                standardClass: 'WCAG_NORMATIVE',
                criterion: 'WCAG 2.2 SC 2.5.7',
                severity: moved ? 'INFO' : 'SERIOUS',
                status: moved ? 'PASS' : 'FAIL',
                message: moved
                  ? 'Single-pointer / keyboard Move control successfully reordered items without dragging.'
                  : 'Move control did not reorder items.',
              });
            }
          }

          if (args.expectReducedMotionSafe) {
            const badAnim = await baseCtx.page.evaluate(() => {
              const nodes = Array.from(
                document.querySelectorAll<HTMLElement>('#specimen-root, #specimen-root *'),
              );
              for (const n of nodes) {
                const cs = getComputedStyle(n);
                if (Number.parseFloat(cs.animationDuration) > 0.01) return n.tagName.toLowerCase();
              }
              return null;
            });
            accessibilityFindings.push({
              ruleId: 'LC-REDUCED-MOTION',
              layer: 'LAYER_C_BEHAVIOR',
              standardClass: 'WCAG_NORMATIVE',
              criterion: 'WCAG 2.2 SC 2.3.3 / prefers-reduced-motion',
              severity: badAnim ? 'SERIOUS' : 'INFO',
              status: badAnim ? 'FAIL' : 'PASS',
              message: badAnim
                ? `Active animation duration > 0ms remained on <${badAnim}> under prefers-reduced-motion: reduce.`
                : 'Zero active CSS animations observed under prefers-reduced-motion: reduce.',
            });
          }
        } finally {
          await baseCtx.ctx.close();
        }

        // 4. Deterministic Screenshot Captures across planned scenarios
        for (const spec of args.screenshotSpecs) {
          const capCtx = await makeContext({
            width: spec.viewportWidth,
            height: spec.viewportHeight,
            dpr: spec.deviceScaleFactor,
            locale: spec.locale,
            timezone: spec.timezone,
            colorScheme: spec.theme,
            reducedMotion: spec.reducedMotion,
          });
          try {
            await capCtx.page.setContent(args.htmlContent, {
              waitUntil: 'load',
              timeout: timeoutMs,
            });
            await capCtx.page.evaluate(
              async (cfg) => {
                await document.fonts.ready;
                const deadline = performance.now() + 2000;
                const rootEl = document.getElementById('specimen-root');
                const win = window as unknown as Record<string, unknown>;
                while (
                  win['__UIFORGE_RUNTIME_PROVENANCE__'] &&
                  rootEl &&
                  rootEl.childNodes.length === 0 &&
                  !win['__UIFORGE_MOUNT_ERROR__'] &&
                  performance.now() < deadline
                ) {
                  await new Promise<void>((r) => requestAnimationFrame(() => r()));
                }
                document.documentElement.setAttribute('dir', cfg.direction);
                document.documentElement.setAttribute('data-theme', cfg.theme);
                document.documentElement.setAttribute('data-variant', cfg.variant);
                document.documentElement.setAttribute('data-state', cfg.state);
                const root = document.getElementById('specimen-root');
                if (root && cfg.containerWidth) {
                  root.style.maxWidth = `${cfg.containerWidth}px`;
                  root.style.width = '100%';
                }
                if (cfg.state === 'open') {
                  const trig = document.querySelector<HTMLElement>('[data-dialog-trigger]');
                  trig?.click();
                }
                if (cfg.state === 'error') {
                  const form = document.querySelector<HTMLFormElement>('form');
                  form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
                }
                if (cfg.state === 'disabled') {
                  const b = document.querySelector<HTMLButtonElement>('button[data-primary]');
                  if (b) b.disabled = true;
                }
                if (cfg.state === 'loading') {
                  const b = document.querySelector<HTMLButtonElement>('button[data-primary]');
                  if (b) {
                    b.setAttribute('aria-busy', 'true');
                    b.textContent = 'Saving…';
                  }
                }
                await document.fonts.ready;
                await new Promise<void>((r) =>
                  requestAnimationFrame(() => requestAnimationFrame(() => r())),
                );
              },
              {
                direction: spec.direction,
                theme: spec.theme,
                variant: spec.variant,
                state: spec.interactionState,
                containerWidth: spec.containerWidth,
              },
            );

            if (spec.interactionState === 'focus-visible') {
              await capCtx.page.keyboard.press('Tab');
            } else if (spec.interactionState === 'hover') {
              const firstBtn = capCtx.page.locator('button, a').first();
              if ((await firstBtn.count()) > 0) await firstBtn.hover();
            }

            const pngBuffer = await capCtx.page.screenshot({
              type: 'png',
              fullPage: false,
              animations: spec.reducedMotion ? 'disabled' : 'allow',
            });
            const isBlank = detectBlankPng(pngBuffer, options.explicitNodeModulesDir);
            captures.push({
              spec,
              pngBuffer,
              widthPx: spec.viewportWidth * spec.deviceScaleFactor,
              heightPx: spec.viewportHeight * spec.deviceScaleFactor,
              ...(isBlank !== undefined ? { isBlankOrDegenerate: isBlank } : {}),
            });
          } catch (err) {
            captures.push({
              spec,
              errorMessage: err instanceof Error ? err.message : 'Screenshot capture failed.',
            });
          } finally {
            await capCtx.ctx.close();
          }
        }

        return {
          executed: true,
          toolIdentity: 'playwright-chromium',
          toolVersion: browserVersion,
          browserName: 'chromium',
          browserVersion,
          durationMs: Math.round((performance.now() - start) * 100) / 100,
          responsiveMeasurements,
          accessibilityFindings,
          axeCoreStatus,
          ...(axeVersion ? { axeVersion } : {}),
          ...(axeSummary ? { axeSummary } : {}),
          captures,
          computedStyles,
          consoleErrors,
          failedNetworkRequests,
        };
      } catch (err) {
        return {
          executed: false,
          toolIdentity: 'playwright-chromium',
          durationMs: Math.round((performance.now() - start) * 100) / 100,
          responsiveMeasurements,
          accessibilityFindings,
          axeCoreStatus,
          ...(axeVersion ? { axeVersion } : {}),
          ...(axeSummary ? { axeSummary } : {}),
          captures,
          computedStyles,
          consoleErrors,
          failedNetworkRequests,
          blockedReason: err instanceof Error ? err.message : 'Playwright execution error.',
        };
      } finally {
        if (browser) await browser.close();
      }
    },
  };
}
