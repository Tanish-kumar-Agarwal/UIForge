/**
 * Deterministic, self-contained HTML/CSS/JS specimen renderer bound to actual Phase 09
 * design-system CSS custom properties (zero external CDN requests, zero arbitrary scripts).
 */

export interface SpecimenRenderOptions {
  title: string;
  bodyHtml: string;
  extraCss?: string;
  extraScript?: string;
  /** Optional Phase 09 CSS custom properties block (`:root { --uif-... }`) */
  designSystemCssVars?: string;
  /** Optional intentional style override for visual-regression / counterfactual tests */
  styleOverrideCss?: string;
}

export const DEFAULT_PHASE09_SPECIMEN_CSS_VARS = `
:root, [data-theme="light"] {
  --uif-surface-canvas: #f8fafc;
  --uif-surface-elevated: #ffffff;
  --uif-surface-muted: #e2e8f0;
  --uif-fg-primary: #0f172a;
  --uif-fg-secondary: #334155;
  --uif-fg-inverse: #ffffff;
  --uif-action-primary: #1d4ed8;
  --uif-action-primary-hover: #1e40af;
  --uif-action-danger: #b91c1c;
  --uif-border-default: #64748b;
  --uif-focus-ring: #2563eb;
  --uif-font-sans: "Segoe UI", system-ui, -apple-system, sans-serif;
  --uif-font-mono: ui-monospace, SFMono-Regular, Consolas, monospace;
  --uif-radius-control: 0.375rem;
  --uif-radius-card: 0.5rem;
  --uif-space-2: 0.5rem;
  --uif-space-3: 0.75rem;
  --uif-space-4: 1rem;
  --uif-space-6: 1.5rem;
  --uif-control-height: 2.5rem;
}
[data-theme="dark"] {
  --uif-surface-canvas: #0f172a;
  --uif-surface-elevated: #1e293b;
  --uif-surface-muted: #334155;
  --uif-fg-primary: #f8fafc;
  --uif-fg-secondary: #cbd5e1;
  --uif-fg-inverse: #0f172a;
  --uif-action-primary: #60a5fa;
  --uif-action-primary-hover: #93c5fd;
  --uif-action-danger: #f87171;
  --uif-border-default: #94a3b8;
  --uif-focus-ring: #93c5fd;
}
`;

export function renderSpecimenHtml(options: SpecimenRenderOptions): string {
  const vars = options.designSystemCssVars ?? DEFAULT_PHASE09_SPECIMEN_CSS_VARS;
  return `<!doctype html>
<html lang="en" dir="ltr" data-theme="light">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(options.title)}</title>
<style>
${vars}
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
#specimen-root {
  padding: var(--uif-space-4);
  margin-inline: auto;
  max-width: 100%;
}
button, input, select, textarea, a {
  font-family: inherit;
  font-size: 0.9375rem;
}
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
.uif-btn-secondary {
  background: var(--uif-surface-elevated);
  color: var(--uif-fg-primary);
  border-color: var(--uif-border-default);
}
.uif-btn-danger {
  background: var(--uif-action-danger);
  color: var(--uif-fg-inverse);
}
[data-variant="secondary"] .uif-btn[data-primary] {
  background: var(--uif-surface-elevated);
  color: var(--uif-fg-primary);
  border-color: var(--uif-border-default);
}
.uif-card {
  background: var(--uif-surface-elevated);
  border: 1px solid var(--uif-border-default);
  border-radius: var(--uif-radius-card);
  padding: var(--uif-space-4);
}
.uif-scroll-2d {
  overflow-x: auto;
  max-width: 100%;
}
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.001ms !important;
    transition-duration: 0.001ms !important;
  }
}
${options.extraCss ?? ''}
${options.styleOverrideCss ?? ''}
</style>
</head>
<body>
<main id="specimen-root">${options.bodyHtml}</main>
${options.extraScript ? `<script>${options.extraScript}</script>` : ''}
</body>
</html>`;
}

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}
