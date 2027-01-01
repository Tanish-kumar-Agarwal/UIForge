import * as fs from 'node:fs';
import { createRequire } from 'node:module';
import * as os from 'node:os';
import * as path from 'node:path';
import type { SafeNormalizedFile } from '../management/source-security.js';
import { sha256 } from '../shared/security.js';
import { DEFAULT_PHASE09_SPECIMEN_CSS_VARS } from './specimen-renderer.js';

interface EsbuildApi {
  version: string;
  build(options: Record<string, unknown>): Promise<{
    outputFiles: Array<{ text: string; contents: Uint8Array }>;
    errors: Array<{ text: string }>;
    warnings: Array<{ text: string }>;
  }>;
}

const ALLOWED_RUNTIME_BARE_IMPORTS = new Set([
  'react',
  'react/jsx-runtime',
  'react/jsx-dev-runtime',
  'react-dom',
  'react-dom/client',
]);

function resolvePackageDir(pkgName: string): string | null {
  const req = createRequire(import.meta.url);
  const candidates = [
    path.resolve(process.cwd(), 'packages', 'component-registry', 'package.json'),
    path.resolve(process.cwd(), 'package.json'),
  ];
  for (const base of candidates) {
    try {
      const r = createRequire(base);
      return path.dirname(r.resolve(`${pkgName}/package.json`));
    } catch {
      // try next
    }
  }
  try {
    return path.dirname(req.resolve(`${pkgName}/package.json`));
  } catch {
    return null;
  }
}

function readPackageVersion(pkgName: string): string | null {
  const dir = resolvePackageDir(pkgName);
  if (!dir) return null;
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')) as {
      version?: string;
    };
    return pkg.version ?? null;
  } catch {
    return null;
  }
}

function loadEsbuild(): EsbuildApi | null {
  const candidates = [
    path.resolve(process.cwd(), 'packages', 'component-registry', 'package.json'),
    path.resolve(process.cwd(), 'package.json'),
  ];
  for (const base of candidates) {
    try {
      return createRequire(base)('esbuild') as EsbuildApi;
    } catch {
      // try next
    }
  }
  try {
    return createRequire(import.meta.url)('esbuild') as EsbuildApi;
  } catch {
    return null;
  }
}

export function getRealReactRuntimeAvailability(): {
  available: boolean;
  reactVersion?: string;
  reactDomVersion?: string;
  esbuildVersion?: string;
  missing: string[];
} {
  const reactVersion = readPackageVersion('react');
  const reactDomVersion = readPackageVersion('react-dom');
  const esbuild = loadEsbuild();
  const missing: string[] = [];
  if (!reactVersion) missing.push('react');
  if (!reactDomVersion) missing.push('react-dom');
  if (!esbuild) missing.push('esbuild');
  return {
    available: missing.length === 0,
    ...(reactVersion ? { reactVersion } : {}),
    ...(reactDomVersion ? { reactDomVersion } : {}),
    ...(esbuild ? { esbuildVersion: esbuild.version } : {}),
    missing,
  };
}

export interface ReactDomMountBundle {
  htmlContent: string;
  sourceContentHash: string;
  emittedJsHash: string;
  runtimeKind: 'REACT_DOM';
  reactVersion: string;
  reactDomVersion: string;
  buildTool: string;
  mountedExport: string;
  propsJson: string;
  fixturePropsHash: string;
  componentCssHash?: string;
  phase09VarsHash: string;
  designSystemHash: string;
  dependencyLockfileHash?: string;
  emittedModuleCount: number;
}

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function escapeInlineScript(js: string): string {
  return js.replace(/<\/script/gi, '<\\/script');
}

function normalizePosix(p: string): string {
  return p.split(path.sep).join('/');
}

export const REACT_DOM_RUNTIME_EXECUTION_MODE = 'HOST_CONTROLLED' as const;

/**
 * Bundles and mounts REAL React 19 + React DOM (`createRoot`) components inside headless
 * Chromium using `esbuild` with strict import allowlisting (only bundled component files
 * plus `react` / `react-dom` / `react/jsx-runtime`).
 *
 * Security boundary: executes on the host Node toolchain (`HOST_CONTROLLED`); MUST NOT
 * be used for untrusted external component sources without OS-level container isolation.
 *
 * Guarantees genuine source-to-render provenance: actual emitted JS executes through upstream
 * `react-dom/client` with a real React ErrorBoundary capturing mount/render failures.
 */
export async function compileAndMountReactDomHtml(args: {
  title: string;
  entryFile: string;
  exportName: string;
  props: Record<string, unknown>;
  files: ReadonlyArray<SafeNormalizedFile>;
  sourceContentHash: string;
  phase09CssVars?: string;
  designSystemHash?: string;
  dependencyLockfileHash?: string;
  extraBaseCss?: string;
  styleOverrideCss?: string;
  isUntrustedSource?: boolean;
}): Promise<ReactDomMountBundle> {
  if (args.isUntrustedSource) {
    throw new Error(
      'Host compileAndMountReactDomHtml() refuses untrusted component sources; route untrusted compilation through an OS-isolated container sandbox.',
    );
  }
  const esbuild = loadEsbuild();
  const reactDir = resolvePackageDir('react');
  const reactDomDir = resolvePackageDir('react-dom');
  const reactVersion = readPackageVersion('react');
  const reactDomVersion = readPackageVersion('react-dom');

  if (!esbuild || !reactDir || !reactDomDir || !reactVersion || !reactDomVersion) {
    throw new Error(
      'Real React DOM verification requires installed react, react-dom, and esbuild devDependencies.',
    );
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'uiforge-reactdom-'));
  try {
    const codeFiles = args.files
      .filter((f) => /\.(?:tsx?|jsx?|mts|mjs|cts|cjs)$/i.test(f.relativePath))
      .sort((a, b) => a.relativePath.localeCompare(b.relativePath));
    const cssFiles = args.files
      .filter((f) => f.role === 'style')
      .sort((a, b) => a.relativePath.localeCompare(b.relativePath));

    for (const f of args.files) {
      const dest = path.join(tmpDir, ...f.relativePath.split('/'));
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, f.bytes);
    }

    const entryRel = normalizePosix(args.entryFile);
    const propsJson = JSON.stringify(args.props);
    const fixturePropsHash = sha256(propsJson);
    const phase09Vars = args.phase09CssVars ?? DEFAULT_PHASE09_SPECIMEN_CSS_VARS;
    const phase09VarsHash = sha256(phase09Vars);
    const designSystemHash = args.designSystemHash ?? phase09VarsHash;
    const componentCss = cssFiles.map((f) => f.bytes.toString('utf8')).join('\n');
    const componentCssHash = componentCss ? sha256(componentCss) : undefined;
    const importTarget = `./${entryRel.replace(/\.(?:tsx?|jsx?)$/i, '')}`;
    const safeExportName = JSON.stringify(args.exportName);

    const harnessPath = path.join(tmpDir, '__uiforge_mount_entry.tsx');
    const harnessSource = `
import React from 'react';
import { createRoot } from 'react-dom/client';
import * as TargetModule from ${JSON.stringify(importTarget)};

class UIForgeErrorBoundary extends React.Component<{ children: React.ReactNode }, { error: string | null }> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(err: unknown) {
    return { error: err instanceof Error ? err.message : String(err) };
  }
  componentDidCatch(err: unknown) {
    (window as unknown as Record<string, unknown>).__UIFORGE_MOUNT_ERROR__ = err instanceof Error ? err.message : String(err);
  }
  render() {
    if (this.state.error) {
      return React.createElement('div', { role: 'alert', 'data-uif-mount-error': 'true' }, this.state.error);
    }
    return this.props.children;
  }
}

const exportName = ${safeExportName};
const mod = TargetModule as Record<string, unknown>;
const Comp = (exportName === 'default' ? (mod.default ?? mod) : mod[exportName]) as React.ComponentType<Record<string, unknown>> | undefined;
const container = document.getElementById('specimen-root');
if (!container) {
  (window as unknown as Record<string, unknown>).__UIFORGE_MOUNT_ERROR__ = 'Missing #specimen-root mount element.';
} else if (typeof Comp !== 'function') {
  (window as unknown as Record<string, unknown>).__UIFORGE_MOUNT_ERROR__ = 'Export ' + exportName + ' is not a callable React component.';
} else {
  const root = createRoot(container);
  root.render(
    React.createElement(
      UIForgeErrorBoundary,
      null,
      React.createElement(Comp, ${propsJson}),
    ),
  );
  (window as unknown as Record<string, unknown>).__UIFORGE_MOUNTED__ = true;
}
`;
    fs.writeFileSync(harnessPath, harnessSource, 'utf8');

    const rootReal = fs.realpathSync(tmpDir);
    const registryNodeModules = path.resolve(
      process.cwd(),
      'packages',
      'component-registry',
      'node_modules',
    );
    const rootNodeModules = path.resolve(process.cwd(), 'node_modules');

    // Enforce strict import isolation: allow ONLY bundled relative files, CSS stubs, and React runtime!
    const securityPlugin = {
      name: 'uiforge-strict-import-boundary',
      setup(build: {
        onResolve(
          filter: { filter: RegExp },
          cb: (args: { path: string; resolveDir: string; kind: string }) => unknown,
        ): void;
        onLoad(filter: { filter: RegExp; namespace?: string }, cb: () => unknown): void;
      }) {
        build.onResolve({ filter: /\.css$/i }, () => ({
          path: 'uiforge-css-stub',
          namespace: 'uiforge-stub',
        }));
        build.onLoad({ filter: /.*/, namespace: 'uiforge-stub' }, () => ({
          contents: 'export default {};',
          loader: 'js',
        }));
        build.onResolve({ filter: /.*/ }, (resolveArgs) => {
          const spec = resolveArgs.path;
          if (resolveArgs.kind === 'entry-point') return null;
          // Allow internal relative imports strictly within verified React node_modules packages
          const fromNodeModules =
            resolveArgs.resolveDir.includes(`${path.sep}node_modules${path.sep}`) ||
            resolveArgs.resolveDir.includes('/node_modules/');
          if (fromNodeModules && (spec.startsWith('./') || spec.startsWith('../'))) {
            return null;
          }
          if (spec.startsWith('./') || spec.startsWith('../')) {
            const candidate = path.resolve(resolveArgs.resolveDir, spec);
            const rel = path.relative(rootReal, candidate);
            if (rel.startsWith('..') || path.isAbsolute(rel)) {
              return {
                errors: [{ text: `Blocked traversal import '${spec}' outside component bundle.` }],
              };
            }
            return null;
          }
          // Allow React runtime & React internal scheduler imports resolved from node_modules
          if (ALLOWED_RUNTIME_BARE_IMPORTS.has(spec) || spec === 'scheduler' || fromNodeModules) {
            return null;
          }
          return {
            errors: [
              {
                text: `Disallowed runtime import '${spec}' during controlled React DOM specimen verification.`,
              },
            ],
          };
        });
      },
    };

    const result = await esbuild.build({
      entryPoints: [harnessPath],
      bundle: true,
      format: 'iife',
      platform: 'browser',
      target: ['es2022'],
      jsx: 'automatic',
      jsxImportSource: 'react',
      write: false,
      minify: false,
      define: { 'process.env.NODE_ENV': '"production"' },
      absWorkingDir: tmpDir,
      nodePaths: [registryNodeModules, rootNodeModules],
      plugins: [securityPlugin],
      logLevel: 'silent',
    });

    const bundledJs = result.outputFiles[0]?.text ?? '';
    if (!bundledJs) {
      throw new Error('esbuild emitted empty JavaScript bundle for React DOM mount.');
    }
    const emittedJsHash = sha256(bundledJs);
    const buildTool = `esbuild@${esbuild.version}`;

    const provenancePayload = {
      sourceContentHash: args.sourceContentHash,
      emittedJsHash,
      runtimeKind: 'REACT_DOM' as const,
      mountedExport: args.exportName,
      propsJson,
      fixturePropsHash,
      ...(componentCssHash ? { componentCssHash } : {}),
      phase09VarsHash,
      designSystemHash,
      ...(args.dependencyLockfileHash
        ? { dependencyLockfileHash: args.dependencyLockfileHash }
        : {}),
      reactVersion,
      reactDomVersion,
      buildTool,
    };

    const htmlContent = `<!doctype html>
<html lang="en" dir="ltr" data-theme="light">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(args.title)}</title>
<style>
${phase09Vars}
*, *::before, *::after { box-sizing: border-box; }
[hidden] { display: none !important; }
html, body {
  margin: 0;
  padding: 0;
  background: var(--uif-surface-canvas);
  color: var(--uif-fg-primary);
  font-family: var(--uif-font-sans);
  font-size: 16px;
  line-height: 1.5;
}
#specimen-root { padding: var(--uif-space-4); margin-inline: auto; max-width: 100%; }
button, input, select, textarea, a { font-family: inherit; font-size: 0.9375rem; }
button:focus-visible, a:focus-visible, input:focus-visible, select:focus-visible, summary:focus-visible, [tabindex="0"]:focus-visible {
  outline: 2px solid var(--uif-focus-ring);
  outline-offset: 2px;
}
.uif-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: var(--uif-control-height);
  min-width: 44px;
  padding: var(--uif-space-2) var(--uif-space-4);
  border-radius: var(--uif-radius-control);
  border: 1px solid transparent;
  font-weight: 600;
  cursor: pointer;
  background: var(--uif-action-primary);
  color: var(--uif-fg-inverse);
}
.uif-btn:hover:not(:disabled) { background: var(--uif-action-primary-hover); }
.uif-btn:disabled { opacity: 0.6; cursor: not-allowed; }
.uif-btn-secondary { background: var(--uif-surface-elevated); color: var(--uif-fg-primary); border-color: var(--uif-border-default); }
.uif-btn-danger { background: var(--uif-action-danger); color: var(--uif-fg-inverse); }
.uif-card { background: var(--uif-surface-elevated); border: 1px solid var(--uif-border-default); border-radius: var(--uif-radius-card); padding: var(--uif-space-4); }
.uif-scroll-2d { overflow-x: auto; max-width: 100%; }
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation-duration: 0.001ms !important; transition-duration: 0.001ms !important; }
}
${componentCss}
${args.extraBaseCss ?? ''}
${args.styleOverrideCss ?? ''}
</style>
</head>
<body data-uif-source-hash="${args.sourceContentHash}" data-uif-emitted-hash="${emittedJsHash}" data-uif-runtime="REACT_DOM" data-uif-react-version="${escapeHtml(reactVersion)}" data-uif-ds-hash="${designSystemHash}">
<main id="specimen-root"></main>
<script>window.__UIFORGE_RUNTIME_PROVENANCE__ = ${escapeInlineScript(JSON.stringify(provenancePayload))};</script>
<script>${escapeInlineScript(bundledJs)}</script>
</body>
</html>`;

    return {
      htmlContent,
      ...provenancePayload,
      emittedModuleCount: codeFiles.length,
    };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}
