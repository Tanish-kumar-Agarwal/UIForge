import { createRequire } from 'node:module';
import * as path from 'node:path';
import type * as TS from 'typescript';
import type { SafeNormalizedFile } from '../management/source-security.js';
import { sha256 } from '../shared/security.js';
import { DEFAULT_PHASE09_SPECIMEN_CSS_VARS } from './specimen-renderer.js';

type TsModule = typeof TS;

function loadTypeScript(): TsModule | null {
  try {
    const req = createRequire(import.meta.url);
    return req('typescript') as TsModule;
  } catch {
    try {
      const req = createRequire(path.join(process.cwd(), 'package.json'));
      return req('typescript') as TsModule;
    } catch {
      return null;
    }
  }
}

export interface CompiledMountBundle {
  htmlContent: string;
  sourceContentHash: string;
  emittedJsHash: string;
  runtimeKind: 'UIFORGE_COMPILED_JSX_DOM_SHIM';
  mountedExport: string;
  propsJson: string;
  componentCssHash?: string;
  phase09VarsHash: string;
  emittedModuleCount: number;
}

/**
 * Deterministic in-browser JSX-to-DOM micro-runtime.
 * Executes REAL compiled TypeScript/TSX modules emitted by `ts.transpileModule()`
 * inside an egress-blocked headless Chromium page context — zero hand-authored HTML
 * substitute for component rendering!
 *
 * Honesty boundary: this is NOT upstream `react@19`/`react-dom@19`. It proves that
 * actual compiled component JS executes, renders DOM, handles state/events/CSS vars,
 * and responds to real source mutations. Production framework certification still
 * requires mounting with the target project's real framework runtime.
 */
const BROWSER_JSX_DOM_RUNTIME = String.raw`
(function() {
  var SVG_NS = 'http://www.w3.org/2000/svg';
  var SVG_TAGS = { svg: 1, path: 1, rect: 1, circle: 1, line: 1, polyline: 1, polygon: 1, text: 1, g: 1, title: 1, desc: 1, defs: 1, linearGradient: 1, stop: 1, ellipse: 1 };
  var FRAGMENT = Symbol('uiforge.fragment');
  var stateSlots = [];
  var stateIdx = 0;
  var refSlots = [];
  var refIdx = 0;
  var pendingEffects = [];
  var activeRender = null;
  var idCounter = 0;

  function toKebab(k) {
    return k.replace(/[A-Z]/g, function(m) { return '-' + m.toLowerCase(); });
  }

  function applyProps(el, props, isSvg) {
    if (!props) return;
    for (var key in props) {
      if (!Object.prototype.hasOwnProperty.call(props, key)) continue;
      if (key === 'children' || key === 'key' || key === 'ref') continue;
      var val = props[key];
      if (val === undefined || val === null || val === false) continue;
      if (key === 'className') {
        el.setAttribute('class', String(val));
      } else if (key === 'htmlFor') {
        el.setAttribute('for', String(val));
      } else if (key === 'defaultValue') {
        el.value = String(val);
      } else if (key === 'value' && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT')) {
        el.value = String(val);
      } else if (key === 'style' && typeof val === 'object') {
        for (var sk in val) {
          if (!Object.prototype.hasOwnProperty.call(val, sk)) continue;
          var sv = val[sk];
          if (sv === undefined || sv === null) continue;
          if (sk.indexOf('--') === 0) el.style.setProperty(sk, String(sv));
          else el.style[sk] = String(sv);
        }
      } else if (/^on[A-Z]/.test(key) && typeof val === 'function') {
        var evtName = key.slice(2).toLowerCase();
        if (evtName === 'doubleclick') evtName = 'dblclick';
        el.addEventListener(evtName, val);
      } else if (key === 'hidden' || key === 'disabled' || key === 'required' || key === 'checked' || key === 'open') {
        if (val === true) el.setAttribute(key, '');
        else el.removeAttribute(key);
        try { el[key] = Boolean(val); } catch (_) {}
      } else if (key === 'tabIndex') {
        el.setAttribute('tabindex', String(val));
      } else if (key === 'viewBox' || isSvg) {
        el.setAttribute(key, String(val));
      } else if (key.indexOf('aria-') === 0 || key.indexOf('data-') === 0) {
        el.setAttribute(key, val === true ? 'true' : String(val));
      } else {
        el.setAttribute(key === 'maxLength' ? 'maxlength' : key === 'autoComplete' ? 'autocomplete' : toKebab(key), String(val));
      }
    }
  }

  function appendChild(parent, child, inSvg) {
    if (child === null || child === undefined || child === false || child === true) return;
    if (Array.isArray(child)) {
      for (var i = 0; i < child.length; i++) appendChild(parent, child[i], inSvg);
      return;
    }
    if (typeof child === 'string' || typeof child === 'number') {
      parent.appendChild(document.createTextNode(String(child)));
      return;
    }
    if (child && child.__vnode) {
      var node = buildDom(child, inSvg);
      if (node) parent.appendChild(node);
    }
  }

  function buildDom(vnode, parentInSvg) {
    if (!vnode) return null;
    if (typeof vnode === 'string' || typeof vnode === 'number') {
      return document.createTextNode(String(vnode));
    }
    if (vnode.type === FRAGMENT) {
      var frag = document.createDocumentFragment();
      appendChild(frag, vnode.props && vnode.props.children, parentInSvg);
      return frag;
    }
    if (typeof vnode.type === 'function') {
      var rendered = vnode.type(vnode.props || {});
      return buildDom(rendered, parentInSvg);
    }
    if (typeof vnode.type === 'string') {
      var isSvg = Boolean(parentInSvg || SVG_TAGS[vnode.type]);
      var el = isSvg ? document.createElementNS(SVG_NS, vnode.type) : document.createElement(vnode.type);
      applyProps(el, vnode.props, isSvg);
      appendChild(el, vnode.props && vnode.props.children, isSvg);
      return el;
    }
    return null;
  }

  function createVnode(type, props, key) {
    return { __vnode: true, type: type, props: props || {}, key: key };
  }

  function flushEffects() {
    var effs = pendingEffects.slice();
    pendingEffects = [];
    for (var i = 0; i < effs.length; i++) {
      try { effs[i](); } catch (err) { console.error(err); }
    }
  }

  function rerender() {
    if (!activeRender) return;
    stateIdx = 0;
    refIdx = 0;
    idCounter = 0;
    var root = document.getElementById('specimen-root');
    if (!root) return;
    var activeId = document.activeElement && document.activeElement.id ? document.activeElement.id : null;
    var activeAttr = document.activeElement && document.activeElement.getAttribute ? document.activeElement.getAttribute('data-focus-key') : null;
    root.innerHTML = '';
    var dom = buildDom(createVnode(activeRender.Comp, activeRender.props), false);
    if (dom) root.appendChild(dom);
    flushEffects();
    var currentFocus = document.activeElement;
    var effectMovedFocus = Boolean(currentFocus && currentFocus !== document.body && currentFocus !== document.documentElement);
    if (!effectMovedFocus) {
      if (activeId) {
        var el = document.getElementById(activeId);
        if (el && el.focus && !el.disabled && !el.closest('[hidden]')) el.focus();
      } else if (activeAttr) {
        var el2 = document.querySelector('[data-focus-key="' + activeAttr + '"]');
        if (el2 && el2.focus && !el2.disabled && !el2.closest('[hidden]')) el2.focus();
      }
    }
  }

  var reactExports = {
    Fragment: FRAGMENT,
    useState: function(init) {
      var idx = stateIdx++;
      if (stateSlots.length <= idx) {
        stateSlots[idx] = typeof init === 'function' ? init() : init;
      }
      var setState = function(next) {
        var resolved = typeof next === 'function' ? next(stateSlots[idx]) : next;
        if (!Object.is(stateSlots[idx], resolved)) {
          stateSlots[idx] = resolved;
          rerender();
        }
      };
      return [stateSlots[idx], setState];
    },
    useRef: function(init) {
      var idx = refIdx++;
      if (refSlots.length <= idx) refSlots[idx] = { current: init };
      return refSlots[idx];
    },
    useEffect: function(fn) {
      pendingEffects.push(fn);
    },
    useId: function() {
      return 'uif-id-' + (++idCounter);
    },
    forwardRef: function(renderFn) {
      return function(props) { return renderFn(props, null); };
    }
  };

  var jsxRuntimeExports = {
    Fragment: FRAGMENT,
    jsx: createVnode,
    jsxs: createVnode,
    jsxDEV: createVnode
  };

  window.__UIFORGE_MODULES__ = {};
  window.__UIFORGE_REQUIRE__ = function(fromPath, spec) {
    if (spec === 'react') return reactExports;
    if (spec === 'react/jsx-runtime' || spec === 'react/jsx-dev-runtime') return jsxRuntimeExports;
    if (/\.css$/i.test(spec)) return {};
    if (spec.indexOf('./') === 0 || spec.indexOf('../') === 0) {
      var parts = fromPath.split('/'); parts.pop();
      var sp = spec.split('/');
      for (var i = 0; i < sp.length; i++) {
        if (sp[i] === '.' || sp[i] === '') continue;
        if (sp[i] === '..') parts.pop();
        else parts.push(sp[i]);
      }
      var base = parts.join('/');
      var cands = [base, base.replace(/\.js$/, '.ts'), base.replace(/\.js$/, '.tsx'), base + '.ts', base + '.tsx', base + '.js', base + '.jsx', base + '/index.ts', base + '/index.tsx'];
      for (var j = 0; j < cands.length; j++) {
        if (window.__UIFORGE_MODULES__[cands[j]]) return window.__UIFORGE_MODULES__[cands[j]]();
      }
    }
    throw new Error('Unresolved runtime module "' + spec + '" required from "' + fromPath + '"');
  };

  window.__UIFORGE_MOUNT__ = function(entryPath, exportName, props) {
    var factory = window.__UIFORGE_MODULES__[entryPath];
    if (!factory) throw new Error('Entry module not compiled: ' + entryPath);
    var mod = factory();
    var Comp = exportName === 'default' ? (mod.default || mod) : mod[exportName];
    if (typeof Comp !== 'function') throw new Error('Export "' + exportName + '" is not a callable component function.');
    stateSlots = [];
    refSlots = [];
    pendingEffects = [];
    activeRender = { Comp: Comp, props: props || {} };
    rerender();
  };
})();
`;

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

/**
 * Compiles the ACTUAL ingested `.ts`/`.tsx`/`.js`/`.jsx` component files using TypeScript's
 * real `transpileModule` API (`jsx: ReactJSX`, `module: CommonJS`) and emits a self-contained
 * Chromium HTML harness that mounts and executes the compiled component code directly!
 *
 * Guarantees genuine source-to-render provenance: mutating `.tsx` text, JSX structure,
 * prop-driven variants, CSS token refs, accessibility attributes, or layout styles directly
 * changes `emittedJsHash`, the live Chromium DOM, gate verdicts, and captured PNG bytes.
 */
export function compileAndMountComponentHtml(args: {
  title: string;
  entryFile: string;
  exportName: string;
  props: Record<string, unknown>;
  files: ReadonlyArray<SafeNormalizedFile>;
  sourceContentHash: string;
  phase09CssVars?: string;
  extraBaseCss?: string;
  styleOverrideCss?: string;
  /** Optional runtime callback wrapper injected inside browser mount (e.g. state hooks) */
  afterMountScript?: string;
}): CompiledMountBundle {
  const ts = loadTypeScript();
  if (!ts) {
    throw new Error('TypeScript compiler is required to transpile executable component source.');
  }

  const codeFiles = args.files
    .filter((f) => /\.(?:tsx?|jsx?|mts|mjs|cts|cjs)$/i.test(f.relativePath))
    .sort((a, b) => a.relativePath.localeCompare(b.relativePath));

  const cssFiles = args.files
    .filter((f) => f.role === 'style')
    .sort((a, b) => a.relativePath.localeCompare(b.relativePath));

  const moduleFactories: string[] = [];
  for (const file of codeFiles) {
    const sourceText = file.bytes.toString('utf8');
    const out = ts.transpileModule(sourceText, {
      fileName: file.relativePath,
      compilerOptions: {
        target: ts.ScriptTarget.ES2020,
        module: ts.ModuleKind.CommonJS,
        jsx: ts.JsxEmit.ReactJSX,
        jsxImportSource: 'react',
        esModuleInterop: true,
      },
    });
    const safePath = JSON.stringify(file.relativePath);
    moduleFactories.push(
      `window.__UIFORGE_MODULES__[${safePath}] = (function() { var cached; return function() { if (cached) return cached; var module = { exports: {} }; var exports = module.exports; var require = function(spec) { return window.__UIFORGE_REQUIRE__(${safePath}, spec); }; (function(require, module, exports) {\n${escapeInlineScript(out.outputText)}\n})(require, module, exports); cached = module.exports; return cached; }; })();`,
    );
  }

  const compiledJs = moduleFactories.join('\n');
  const emittedJsHash = sha256(compiledJs);
  const componentCss = cssFiles.map((f) => f.bytes.toString('utf8')).join('\n');
  const componentCssHash = componentCss ? sha256(componentCss) : undefined;
  const phase09Vars = args.phase09CssVars ?? DEFAULT_PHASE09_SPECIMEN_CSS_VARS;
  const phase09VarsHash = sha256(phase09Vars);
  const propsJson = JSON.stringify(args.props);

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
<body data-uif-source-hash="${args.sourceContentHash}" data-uif-emitted-hash="${emittedJsHash}" data-uif-runtime="UIFORGE_COMPILED_JSX_DOM_SHIM">
<main id="specimen-root"></main>
<script>${BROWSER_JSX_DOM_RUNTIME}</script>
<script>${compiledJs}</script>
<script>
window.__UIFORGE_MOUNT__(${JSON.stringify(args.entryFile)}, ${JSON.stringify(args.exportName)}, ${escapeInlineScript(propsJson)});
${args.afterMountScript ? escapeInlineScript(args.afterMountScript) : ''}
</script>
</body>
</html>`;

  return {
    htmlContent,
    sourceContentHash: args.sourceContentHash,
    emittedJsHash,
    runtimeKind: 'UIFORGE_COMPILED_JSX_DOM_SHIM',
    mountedExport: args.exportName,
    propsJson,
    ...(componentCssHash ? { componentCssHash } : {}),
    phase09VarsHash,
    emittedModuleCount: codeFiles.length,
  };
}
