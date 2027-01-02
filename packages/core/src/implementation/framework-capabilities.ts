import {
  FrameworkImplementationCapabilitiesSchema,
  type FrameworkImplementationCapabilities,
  type ImplementationFrameworkId,
} from '@uiforge/contracts';

/**
 * Evidence-based framework implementation capability matrix.
 * Never claims runtime/browser support merely because source text can be emitted.
 */
const CAPABILITY_TABLE: Readonly<
  Record<ImplementationFrameworkId, FrameworkImplementationCapabilities>
> = {
  'react-esbuild': FrameworkImplementationCapabilitiesSchema.parse({
    frameworkId: 'react-esbuild',
    displayName: 'React 19 + TypeScript + esbuild',
    versionConstraint: 'react@^19.2.0, esbuild@^0.28.2',
    overallStatus: 'BROWSER_VERIFIED',
    detected: true,
    documented: true,
    planningSupported: true,
    sourceGenerationSupported: true,
    buildVerified: true,
    browserVerified: true,
    runtimeVerificationPending: false,
    supportedStyling: ['css-custom-properties', 'css-modules'],
    supportedRouting: ['history-api-spa', 'parameterized-routes', 'not-found'],
    requiredTooling: ['typescript@5.x', 'esbuild@0.28.x', 'react@19.x', 'playwright@1.50.x'],
    limitations: [
      'Client-side SPA rendering only; SSR/RSC streaming is not supported in react-esbuild mode.',
      'Generated backend interactions use explicit SYNTHETIC_DEMO fixtures unless real endpoints are supplied.',
    ],
    evidenceRefs: [
      'packages/component-registry/package.json (pinned react@19.2.0, esbuild@0.28.2, playwright@1.50.1)',
      'packages/core/tests/implementation-browser-e2e.test.ts',
    ],
  }),
  'react-vite': FrameworkImplementationCapabilitiesSchema.parse({
    frameworkId: 'react-vite',
    displayName: 'React + TypeScript + Vite',
    versionConstraint: 'react@^18.2.0 || ^19.0.0, vite@^5 || ^6',
    overallStatus: 'SOURCE_PREVIEW_ONLY',
    detected: true,
    documented: true,
    planningSupported: true,
    sourceGenerationSupported: true,
    buildVerified: false,
    browserVerified: false,
    runtimeVerificationPending: true,
    supportedStyling: ['css-custom-properties', 'tailwind', 'css-modules'],
    supportedRouting: ['history-api-spa', 'react-router-compatible'],
    requiredTooling: ['vite (not installed in UIForge repo devDependencies)'],
    limitations: [
      'Vite CLI is not bundled inside UIForge; greenfield Vite builds are runtime-verification-pending.',
      'Use react-esbuild for in-repo verified build and Chromium E2E proof.',
    ],
    evidenceRefs: ['packages/core/src/implementation/framework-capabilities.ts'],
  }),
  nextjs: FrameworkImplementationCapabilitiesSchema.parse({
    frameworkId: 'nextjs',
    displayName: 'Next.js (App / Pages Router)',
    versionConstraint: 'next@^14 || ^15',
    overallStatus: 'RUNTIME_VERIFICATION_PENDING',
    detected: true,
    documented: true,
    planningSupported: true,
    sourceGenerationSupported: false,
    buildVerified: false,
    browserVerified: false,
    runtimeVerificationPending: true,
    supportedStyling: ['css-custom-properties', 'tailwind', 'css-modules'],
    supportedRouting: ['app-router', 'pages-router'],
    requiredTooling: ['next (not installed in UIForge repo)'],
    limitations: [
      'Brownfield planning and structured patch proposals are supported for detected Next.js projects.',
      'Greenfield Next.js scaffold generation and runtime build verification are not implemented in Phase 13.1–13.3.',
    ],
    evidenceRefs: ['packages/core/src/implementation/framework-capabilities.ts'],
  }),
  'vue-vite': FrameworkImplementationCapabilitiesSchema.parse({
    frameworkId: 'vue-vite',
    displayName: 'Vue 3 + Vite',
    versionConstraint: 'vue@^3.4',
    overallStatus: 'UNSUPPORTED',
    detected: true,
    documented: true,
    planningSupported: true,
    sourceGenerationSupported: false,
    buildVerified: false,
    browserVerified: false,
    runtimeVerificationPending: true,
    supportedStyling: ['css-custom-properties', 'scoped-css'],
    supportedRouting: ['vue-router'],
    requiredTooling: ['vue', 'vite (not installed in UIForge repo)'],
    limitations: [
      'Only architectural planning and read-only brownfield preservation checks are supported for Vue.',
      'No Vue runtime compiler or browser verification pipeline is provisioned.',
    ],
    evidenceRefs: ['packages/core/src/implementation/framework-capabilities.ts'],
  }),
  sveltekit: FrameworkImplementationCapabilitiesSchema.parse({
    frameworkId: 'sveltekit',
    displayName: 'SvelteKit',
    versionConstraint: 'svelte@^5',
    overallStatus: 'UNSUPPORTED',
    detected: true,
    documented: true,
    planningSupported: true,
    sourceGenerationSupported: false,
    buildVerified: false,
    browserVerified: false,
    runtimeVerificationPending: true,
    supportedStyling: ['css-custom-properties', 'scoped-css'],
    supportedRouting: ['file-system-routing'],
    requiredTooling: ['@sveltejs/kit (not installed in UIForge repo)'],
    limitations: [
      'Only planning and brownfield preservation are supported; SvelteKit source generation is unsupported.',
    ],
    evidenceRefs: ['packages/core/src/implementation/framework-capabilities.ts'],
  }),
  angular: FrameworkImplementationCapabilitiesSchema.parse({
    frameworkId: 'angular',
    displayName: 'Angular',
    versionConstraint: '@angular/core@^18 || ^19',
    overallStatus: 'UNSUPPORTED',
    detected: true,
    documented: true,
    planningSupported: false,
    sourceGenerationSupported: false,
    buildVerified: false,
    browserVerified: false,
    runtimeVerificationPending: true,
    supportedStyling: ['css-custom-properties', 'scss'],
    supportedRouting: ['angular-router'],
    requiredTooling: ['@angular/cli (not installed in UIForge repo)'],
    limitations: ['Angular implementation generation and runtime verification are unsupported.'],
    evidenceRefs: ['packages/core/src/implementation/framework-capabilities.ts'],
  }),
  'vanilla-web': FrameworkImplementationCapabilitiesSchema.parse({
    frameworkId: 'vanilla-web',
    displayName: 'Vanilla HTML / CSS / TypeScript',
    versionConstraint: 'ES2022',
    overallStatus: 'SOURCE_PREVIEW_ONLY',
    detected: true,
    documented: true,
    planningSupported: true,
    sourceGenerationSupported: true,
    buildVerified: false,
    browserVerified: false,
    runtimeVerificationPending: true,
    supportedStyling: ['css-custom-properties'],
    supportedRouting: ['static-pages'],
    requiredTooling: ['browser'],
    limitations: [
      'Planning and static source preview only; multi-route React 19 apps use react-esbuild.',
    ],
    evidenceRefs: ['packages/core/src/implementation/framework-capabilities.ts'],
  }),
  unknown: FrameworkImplementationCapabilitiesSchema.parse({
    frameworkId: 'unknown',
    displayName: 'Unknown / Unclassified Stack',
    versionConstraint: 'unknown',
    overallStatus: 'UNSUPPORTED',
    detected: false,
    documented: false,
    planningSupported: false,
    sourceGenerationSupported: false,
    buildVerified: false,
    browserVerified: false,
    runtimeVerificationPending: true,
    supportedStyling: [],
    supportedRouting: [],
    requiredTooling: ['requires project identification'],
    limitations: [
      'Framework is unknown; UIForge refuses to classify an unknown project as greenfield or fabricate runtime support.',
    ],
    evidenceRefs: ['packages/core/src/implementation/framework-capabilities.ts'],
  }),
};

export function resolveFrameworkCapabilities(
  frameworkId: ImplementationFrameworkId,
): FrameworkImplementationCapabilities {
  return CAPABILITY_TABLE[frameworkId];
}

export function listFrameworkCapabilities(): ReadonlyArray<FrameworkImplementationCapabilities> {
  return Object.values(CAPABILITY_TABLE);
}

/**
 * Maps a detected Phase 06 framework name onto a canonical ImplementationFrameworkId.
 */
export function mapDetectedFramework(rawFramework?: string): ImplementationFrameworkId {
  if (!rawFramework) return 'unknown';
  const f = rawFramework.trim().toLowerCase();
  if (f.includes('next')) return 'nextjs';
  if (f.includes('svelte')) return 'sveltekit';
  if (f.includes('vue') || f.includes('nuxt')) return 'vue-vite';
  if (f.includes('angular')) return 'angular';
  if (f.includes('react') && f.includes('esbuild')) return 'react-esbuild';
  if (f.includes('react') && f.includes('vite')) return 'react-vite';
  if (f.includes('react')) return 'react-esbuild';
  if (f.includes('vanilla') || f.includes('html')) return 'vanilla-web';
  return 'unknown';
}
