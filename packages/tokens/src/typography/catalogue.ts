import type { FontCapabilityProfile, TypographyScript } from '@uiforge/contracts';

/**
 * Curated, honest font capability catalogue.
 *
 * Rules:
 * - Contains ONLY widely verified SIL OFL 1.1 / OS system font stacks.
 * - Never fabricates commercial licensing, exact byte sizes, remote CDN availability,
 *   or claims that non-system fonts are installed in a user's repository.
 * - Unknown / commercial / unverified families resolve to `buildUnverifiedProfile()`,
 *   never silently defaulting to SIL OFL.
 */
const CATALOGUE_ENTRIES: ReadonlyArray<FontCapabilityProfile> = [
  // ---- System OS Font Stacks (Zero Download, Offline-Safe) ----
  {
    catalogueId: 'system-ui-stack',
    familyName: 'system-ui',
    fallbackChain: [
      'system-ui',
      '-apple-system',
      'BlinkMacSystemFont',
      'Segoe UI',
      'Roboto',
      'sans-serif',
    ],
    classification: 'system-ui',
    isVariable: false,
    variableAxes: [],
    supportedWeights: [400, 500, 600, 700],
    styles: ['normal', 'italic'],
    scripts: ['latin', 'latin-ext', 'cyrillic', 'greek', 'vietnamese'],
    xHeight: 'tall',
    tabularNumerals: false,
    opticalSizeAxis: false,
    disambiguatedGlyphs: false,
    licenseName: 'OS-provided system font stack (no redistribution)',
    licenseStatus: 'SYSTEM_OS_STACK',
    availabilityStatus: 'SYSTEM_LOCAL',
    externalNetworkRequired: false,
    relativeFootprint: 'ZERO_DOWNLOAD',
    provenance:
      'CSS Fonts Module Level 4 system-ui generic family. Weight/script support varies by OS (macOS/iOS, Windows, Linux); verify installed glyphs on target platforms.',
    verificationStatus: 'VERIFIED_CATALOGUE',
  },
  {
    catalogueId: 'system-serif-stack',
    familyName: 'Georgia',
    fallbackChain: ['Georgia', 'Iowan Old Style', 'Times New Roman', 'serif'],
    classification: 'system-serif',
    isVariable: false,
    variableAxes: [],
    supportedWeights: [400, 700],
    styles: ['normal', 'italic'],
    scripts: ['latin', 'latin-ext', 'cyrillic', 'greek'],
    xHeight: 'medium',
    tabularNumerals: false,
    opticalSizeAxis: false,
    disambiguatedGlyphs: false,
    licenseName: 'OS-provided system serif stack (no redistribution)',
    licenseStatus: 'SYSTEM_OS_STACK',
    availabilityStatus: 'SYSTEM_LOCAL',
    externalNetworkRequired: false,
    relativeFootprint: 'ZERO_DOWNLOAD',
    provenance: 'Standard OS serif stack; exact glyph coverage and weights vary by OS.',
    verificationStatus: 'VERIFIED_CATALOGUE',
  },
  {
    catalogueId: 'system-mono-stack',
    familyName: 'ui-monospace',
    fallbackChain: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'Consolas', 'monospace'],
    classification: 'system-mono',
    isVariable: false,
    variableAxes: [],
    supportedWeights: [400, 700],
    styles: ['normal'],
    scripts: ['latin', 'latin-ext'],
    xHeight: 'medium',
    tabularNumerals: true,
    opticalSizeAxis: false,
    disambiguatedGlyphs: true,
    licenseName: 'OS-provided system monospace stack (no redistribution)',
    licenseStatus: 'SYSTEM_OS_STACK',
    availabilityStatus: 'SYSTEM_LOCAL',
    externalNetworkRequired: false,
    relativeFootprint: 'ZERO_DOWNLOAD',
    provenance: 'CSS Fonts Module Level 4 ui-monospace fallback stack.',
    verificationStatus: 'VERIFIED_CATALOGUE',
  },

  // ---- Verified Open-Source Typefaces (SIL OFL 1.1; self-host or package required) ----
  {
    catalogueId: 'ibm-plex-sans',
    familyName: 'IBM Plex Sans',
    fallbackChain: ['IBM Plex Sans', 'system-ui', 'Segoe UI', 'sans-serif'],
    classification: 'sans-humanist',
    isVariable: false,
    variableAxes: [],
    supportedWeights: [100, 200, 300, 400, 450, 500, 600, 700],
    styles: ['normal', 'italic'],
    scripts: ['latin', 'latin-ext', 'cyrillic', 'greek', 'vietnamese'],
    xHeight: 'tall',
    tabularNumerals: true,
    opticalSizeAxis: false,
    disambiguatedGlyphs: true,
    licenseName: 'SIL Open Font License 1.1',
    licenseStatus: 'VERIFIED_OPEN_SOURCE',
    availabilityStatus: 'PACKAGE_OR_SELF_HOST_REQUIRED',
    externalNetworkRequired: false,
    relativeFootprint: 'MODERATE_STATIC_SUBSET',
    provenance:
      'IBM Plex Sans static release (github.com/IBM/plex; 100-700 incl. 450 Text + italics, Greek subset in @fontsource/ibm-plex-sans). Verify local assets before shipping.',
    verificationStatus: 'VERIFIED_CATALOGUE',
  },
  {
    catalogueId: 'ibm-plex-serif',
    familyName: 'IBM Plex Serif',
    fallbackChain: ['IBM Plex Serif', 'Georgia', 'serif'],
    classification: 'serif-transitional',
    isVariable: false,
    variableAxes: [],
    supportedWeights: [100, 200, 300, 400, 450, 500, 600, 700],
    styles: ['normal', 'italic'],
    scripts: ['latin', 'latin-ext', 'cyrillic', 'vietnamese'],
    xHeight: 'medium',
    tabularNumerals: true,
    opticalSizeAxis: false,
    disambiguatedGlyphs: false,
    licenseName: 'SIL Open Font License 1.1',
    licenseStatus: 'VERIFIED_OPEN_SOURCE',
    availabilityStatus: 'PACKAGE_OR_SELF_HOST_REQUIRED',
    externalNetworkRequired: false,
    relativeFootprint: 'MODERATE_STATIC_SUBSET',
    provenance:
      'IBM Plex Serif static release (100-700 incl. 450 Text + italics; no dedicated Greek subset in @fontsource/ibm-plex-serif).',
    verificationStatus: 'VERIFIED_CATALOGUE',
  },
  {
    catalogueId: 'ibm-plex-mono',
    familyName: 'IBM Plex Mono',
    fallbackChain: ['IBM Plex Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
    classification: 'mono-coding',
    isVariable: false,
    variableAxes: [],
    supportedWeights: [100, 200, 300, 400, 450, 500, 600, 700],
    styles: ['normal', 'italic'],
    scripts: ['latin', 'latin-ext', 'cyrillic', 'vietnamese'],
    xHeight: 'medium',
    tabularNumerals: true,
    opticalSizeAxis: false,
    disambiguatedGlyphs: true,
    licenseName: 'SIL Open Font License 1.1',
    licenseStatus: 'VERIFIED_OPEN_SOURCE',
    availabilityStatus: 'PACKAGE_OR_SELF_HOST_REQUIRED',
    externalNetworkRequired: false,
    relativeFootprint: 'MODERATE_STATIC_SUBSET',
    provenance:
      'IBM Plex Mono static release (100-700 incl. 450 Text + italics; no Greek subset in @fontsource/ibm-plex-mono).',
    verificationStatus: 'VERIFIED_CATALOGUE',
  },
  {
    catalogueId: 'atkinson-hyperlegible',
    familyName: 'Atkinson Hyperlegible',
    fallbackChain: ['Atkinson Hyperlegible', 'system-ui', 'Segoe UI', 'sans-serif'],
    classification: 'accessible-sans',
    isVariable: false,
    variableAxes: [],
    supportedWeights: [400, 700],
    styles: ['normal', 'italic'],
    scripts: ['latin', 'latin-ext'],
    xHeight: 'tall',
    tabularNumerals: true,
    opticalSizeAxis: false,
    disambiguatedGlyphs: true,
    licenseName: 'SIL Open Font License 1.1',
    licenseStatus: 'VERIFIED_OPEN_SOURCE',
    availabilityStatus: 'PACKAGE_OR_SELF_HOST_REQUIRED',
    externalNetworkRequired: false,
    relativeFootprint: 'MODERATE_STATIC_SUBSET',
    provenance:
      'Braille Institute Atkinson Hyperlegible (static 400/700 + italics only; tnum supported). Note: Atkinson Hyperlegible Next is a separate variable release.',
    verificationStatus: 'VERIFIED_CATALOGUE',
  },
  {
    catalogueId: 'source-serif-4',
    familyName: 'Source Serif 4',
    fallbackChain: ['Source Serif 4', 'Georgia', 'serif'],
    classification: 'serif-transitional',
    isVariable: true,
    variableAxes: [
      { tag: 'wght', min: 200, max: 900 },
      { tag: 'opsz', min: 8, max: 60 },
    ],
    supportedWeights: [200, 300, 400, 500, 600, 700, 800, 900],
    styles: ['normal', 'italic'],
    scripts: ['latin', 'latin-ext', 'cyrillic', 'greek', 'vietnamese'],
    xHeight: 'medium',
    tabularNumerals: true,
    opticalSizeAxis: true,
    disambiguatedGlyphs: false,
    licenseName: 'SIL Open Font License 1.1',
    licenseStatus: 'VERIFIED_OPEN_SOURCE',
    availabilityStatus: 'PACKAGE_OR_SELF_HOST_REQUIRED',
    externalNetworkRequired: false,
    relativeFootprint: 'LIGHT_SINGLE_VARIABLE',
    provenance: 'Adobe Source Serif 4 variable release (github.com/adobe-fonts/source-serif).',
    verificationStatus: 'VERIFIED_CATALOGUE',
  },
  {
    catalogueId: 'source-sans-3',
    familyName: 'Source Sans 3',
    fallbackChain: ['Source Sans 3', 'system-ui', 'Segoe UI', 'sans-serif'],
    classification: 'sans-humanist',
    isVariable: true,
    variableAxes: [{ tag: 'wght', min: 200, max: 900 }],
    supportedWeights: [200, 300, 400, 500, 600, 700, 800, 900],
    styles: ['normal', 'italic'],
    scripts: ['latin', 'latin-ext', 'cyrillic', 'greek', 'vietnamese'],
    xHeight: 'medium',
    tabularNumerals: true,
    opticalSizeAxis: false,
    disambiguatedGlyphs: false,
    licenseName: 'SIL Open Font License 1.1',
    licenseStatus: 'VERIFIED_OPEN_SOURCE',
    availabilityStatus: 'PACKAGE_OR_SELF_HOST_REQUIRED',
    externalNetworkRequired: false,
    relativeFootprint: 'LIGHT_SINGLE_VARIABLE',
    provenance: 'Adobe Source Sans 3 variable release (github.com/adobe-fonts/source-sans).',
    verificationStatus: 'VERIFIED_CATALOGUE',
  },
  {
    catalogueId: 'newsreader',
    familyName: 'Newsreader',
    fallbackChain: ['Newsreader', 'Georgia', 'serif'],
    classification: 'serif-oldstyle',
    isVariable: true,
    variableAxes: [
      { tag: 'wght', min: 200, max: 800 },
      { tag: 'opsz', min: 6, max: 72 },
    ],
    supportedWeights: [200, 300, 400, 500, 600, 700, 800],
    styles: ['normal', 'italic'],
    scripts: ['latin', 'latin-ext', 'vietnamese'],
    xHeight: 'medium',
    tabularNumerals: true,
    opticalSizeAxis: true,
    disambiguatedGlyphs: false,
    licenseName: 'SIL Open Font License 1.1',
    licenseStatus: 'VERIFIED_OPEN_SOURCE',
    availabilityStatus: 'PACKAGE_OR_SELF_HOST_REQUIRED',
    externalNetworkRequired: false,
    relativeFootprint: 'LIGHT_SINGLE_VARIABLE',
    provenance: 'Production Type Newsreader variable release (OFL 1.1).',
    verificationStatus: 'VERIFIED_CATALOGUE',
  },
  {
    catalogueId: 'fraunces',
    familyName: 'Fraunces',
    fallbackChain: ['Fraunces', 'Georgia', 'serif'],
    classification: 'serif-oldstyle',
    isVariable: true,
    variableAxes: [
      { tag: 'wght', min: 100, max: 900 },
      { tag: 'opsz', min: 9, max: 144 },
      { tag: 'SOFT', min: 0, max: 100 },
      { tag: 'WONK', min: 0, max: 1 },
    ],
    supportedWeights: [100, 200, 300, 400, 500, 600, 700, 800, 900],
    styles: ['normal', 'italic'],
    scripts: ['latin', 'latin-ext', 'vietnamese'],
    xHeight: 'medium',
    tabularNumerals: true,
    opticalSizeAxis: true,
    disambiguatedGlyphs: false,
    licenseName: 'SIL Open Font License 1.1',
    licenseStatus: 'VERIFIED_OPEN_SOURCE',
    availabilityStatus: 'PACKAGE_OR_SELF_HOST_REQUIRED',
    externalNetworkRequired: false,
    relativeFootprint: 'LIGHT_SINGLE_VARIABLE',
    provenance:
      'Undercase Type Fraunces variable release (OFL 1.1; wght/opsz/SOFT/WONK axes; tnum supported).',
    verificationStatus: 'VERIFIED_CATALOGUE',
  },
  {
    catalogueId: 'plus-jakarta-sans',
    familyName: 'Plus Jakarta Sans',
    fallbackChain: ['Plus Jakarta Sans', 'system-ui', 'Segoe UI', 'sans-serif'],
    classification: 'sans-geometric',
    isVariable: true,
    variableAxes: [{ tag: 'wght', min: 200, max: 800 }],
    supportedWeights: [200, 300, 400, 500, 600, 700, 800],
    styles: ['normal', 'italic'],
    scripts: ['latin', 'latin-ext', 'vietnamese'],
    xHeight: 'tall',
    tabularNumerals: true,
    opticalSizeAxis: false,
    disambiguatedGlyphs: false,
    licenseName: 'SIL Open Font License 1.1',
    licenseStatus: 'VERIFIED_OPEN_SOURCE',
    availabilityStatus: 'PACKAGE_OR_SELF_HOST_REQUIRED',
    externalNetworkRequired: false,
    relativeFootprint: 'LIGHT_SINGLE_VARIABLE',
    provenance: 'Tokotype Plus Jakarta Sans variable release (OFL 1.1).',
    verificationStatus: 'VERIFIED_CATALOGUE',
  },
  {
    catalogueId: 'space-grotesk',
    familyName: 'Space Grotesk',
    fallbackChain: ['Space Grotesk', 'system-ui', 'sans-serif'],
    classification: 'sans-grotesk',
    isVariable: true,
    variableAxes: [{ tag: 'wght', min: 300, max: 700 }],
    supportedWeights: [300, 400, 500, 600, 700],
    styles: ['normal'], // No native italic style — guards synthetic italic synthesis!
    scripts: ['latin', 'latin-ext', 'vietnamese'],
    xHeight: 'tall',
    tabularNumerals: true,
    opticalSizeAxis: false,
    disambiguatedGlyphs: false,
    licenseName: 'SIL Open Font License 1.1',
    licenseStatus: 'VERIFIED_OPEN_SOURCE',
    availabilityStatus: 'PACKAGE_OR_SELF_HOST_REQUIRED',
    externalNetworkRequired: false,
    relativeFootprint: 'LIGHT_SINGLE_VARIABLE',
    provenance: 'Florian Karsten Space Grotesk variable release (no italic axis).',
    verificationStatus: 'VERIFIED_CATALOGUE',
  },
  {
    catalogueId: 'jetbrains-mono',
    familyName: 'JetBrains Mono',
    fallbackChain: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
    classification: 'mono-coding',
    isVariable: true,
    variableAxes: [{ tag: 'wght', min: 100, max: 800 }],
    supportedWeights: [100, 200, 300, 400, 500, 600, 700, 800],
    styles: ['normal', 'italic'],
    scripts: ['latin', 'latin-ext', 'cyrillic', 'greek', 'vietnamese'],
    xHeight: 'tall',
    tabularNumerals: true,
    opticalSizeAxis: false,
    disambiguatedGlyphs: true,
    licenseName: 'SIL Open Font License 1.1',
    licenseStatus: 'VERIFIED_OPEN_SOURCE',
    availabilityStatus: 'PACKAGE_OR_SELF_HOST_REQUIRED',
    externalNetworkRequired: false,
    relativeFootprint: 'LIGHT_SINGLE_VARIABLE',
    provenance: 'JetBrains Mono variable release (OFL 1.1).',
    verificationStatus: 'VERIFIED_CATALOGUE',
  },
  {
    catalogueId: 'inter',
    familyName: 'Inter',
    fallbackChain: ['Inter', 'system-ui', 'Segoe UI', 'sans-serif'],
    classification: 'sans-grotesk',
    isVariable: true,
    variableAxes: [
      { tag: 'wght', min: 100, max: 900 },
      { tag: 'opsz', min: 14, max: 32 },
    ],
    supportedWeights: [100, 200, 300, 400, 500, 600, 700, 800, 900],
    styles: ['normal', 'italic'],
    scripts: ['latin', 'latin-ext', 'cyrillic', 'greek', 'vietnamese'],
    xHeight: 'tall',
    tabularNumerals: true,
    opticalSizeAxis: true,
    disambiguatedGlyphs: true,
    licenseName: 'SIL Open Font License 1.1',
    licenseStatus: 'VERIFIED_OPEN_SOURCE',
    availabilityStatus: 'PACKAGE_OR_SELF_HOST_REQUIRED',
    externalNetworkRequired: false,
    relativeFootprint: 'LIGHT_SINGLE_VARIABLE',
    provenance:
      'Rasmus Andersson Inter variable release (OFL 1.1; one option, not a universal default).',
    verificationStatus: 'VERIFIED_CATALOGUE',
  },

  // ---- Multilingual / Non-Latin Script Companions (SIL OFL 1.1) ----
  {
    catalogueId: 'noto-sans',
    familyName: 'Noto Sans',
    fallbackChain: ['Noto Sans', 'system-ui', 'sans-serif'],
    classification: 'sans-humanist',
    isVariable: true,
    variableAxes: [{ tag: 'wght', min: 100, max: 900 }],
    supportedWeights: [100, 200, 300, 400, 500, 600, 700, 800, 900],
    styles: ['normal', 'italic'],
    scripts: ['latin', 'latin-ext', 'cyrillic', 'greek', 'vietnamese'],
    xHeight: 'medium',
    tabularNumerals: true,
    opticalSizeAxis: false,
    disambiguatedGlyphs: false,
    licenseName: 'SIL Open Font License 1.1',
    licenseStatus: 'VERIFIED_OPEN_SOURCE',
    availabilityStatus: 'PACKAGE_OR_SELF_HOST_REQUIRED',
    externalNetworkRequired: false,
    relativeFootprint: 'LIGHT_SINGLE_VARIABLE',
    provenance: 'Google Noto Sans open-source release (Latin/Cyrillic/Greek/Vietnamese subset).',
    verificationStatus: 'VERIFIED_CATALOGUE',
  },
  {
    catalogueId: 'noto-sans-arabic',
    familyName: 'Noto Sans Arabic',
    fallbackChain: ['Noto Sans Arabic', 'Tahoma', 'Arial', 'sans-serif'],
    classification: 'sans-humanist',
    isVariable: true,
    variableAxes: [{ tag: 'wght', min: 100, max: 900 }],
    supportedWeights: [100, 200, 300, 400, 500, 600, 700, 800, 900],
    styles: ['normal'],
    scripts: ['arabic'],
    xHeight: 'unknown',
    tabularNumerals: false,
    opticalSizeAxis: false,
    disambiguatedGlyphs: false,
    licenseName: 'SIL Open Font License 1.1',
    licenseStatus: 'VERIFIED_OPEN_SOURCE',
    availabilityStatus: 'PACKAGE_OR_SELF_HOST_REQUIRED',
    externalNetworkRequired: false,
    relativeFootprint: 'HEAVY_MULTISCRIPT',
    provenance:
      'Google Noto Sans Arabic variable release (RTL connected script; disable letter-spacing).',
    verificationStatus: 'VERIFIED_CATALOGUE',
  },
  {
    catalogueId: 'noto-sans-devanagari',
    familyName: 'Noto Sans Devanagari',
    fallbackChain: ['Noto Sans Devanagari', 'Nirmala UI', 'Kohinoor Devanagari', 'sans-serif'],
    classification: 'sans-humanist',
    isVariable: true,
    variableAxes: [
      { tag: 'wght', min: 100, max: 900 },
      { tag: 'wdth', min: 62.5, max: 100 },
    ],
    supportedWeights: [100, 200, 300, 400, 500, 600, 700, 800, 900],
    styles: ['normal'],
    scripts: ['devanagari'],
    xHeight: 'unknown',
    tabularNumerals: false,
    opticalSizeAxis: false,
    disambiguatedGlyphs: false,
    licenseName: 'SIL Open Font License 1.1',
    licenseStatus: 'VERIFIED_OPEN_SOURCE',
    availabilityStatus: 'PACKAGE_OR_SELF_HOST_REQUIRED',
    externalNetworkRequired: false,
    relativeFootprint: 'HEAVY_MULTISCRIPT',
    provenance:
      'Google Noto Sans Devanagari variable release (complex conjuncts; disable tracking).',
    verificationStatus: 'VERIFIED_CATALOGUE',
  },
  {
    catalogueId: 'noto-sans-jp',
    familyName: 'Noto Sans JP',
    fallbackChain: ['Noto Sans JP', 'Hiragino Kaku Gothic ProN', 'Yu Gothic', 'sans-serif'],
    classification: 'sans-humanist',
    isVariable: true,
    variableAxes: [{ tag: 'wght', min: 100, max: 900 }],
    supportedWeights: [100, 200, 300, 400, 500, 600, 700, 800, 900],
    styles: ['normal'],
    scripts: ['cjk'],
    xHeight: 'unknown',
    tabularNumerals: false,
    opticalSizeAxis: false,
    disambiguatedGlyphs: false,
    licenseName: 'SIL Open Font License 1.1',
    licenseStatus: 'VERIFIED_OPEN_SOURCE',
    availabilityStatus: 'PACKAGE_OR_SELF_HOST_REQUIRED',
    externalNetworkRequired: false,
    relativeFootprint: 'HEAVY_MULTISCRIPT',
    provenance: 'Google Noto Sans JP variable release (subset by unicode-range before bundling).',
    verificationStatus: 'VERIFIED_CATALOGUE',
  },
  {
    catalogueId: 'noto-sans-hebrew',
    familyName: 'Noto Sans Hebrew',
    fallbackChain: ['Noto Sans Hebrew', 'Arial Hebrew', 'sans-serif'],
    classification: 'sans-humanist',
    isVariable: true,
    variableAxes: [
      { tag: 'wght', min: 100, max: 900 },
      { tag: 'wdth', min: 62.5, max: 100 },
    ],
    supportedWeights: [100, 200, 300, 400, 500, 600, 700, 800, 900],
    styles: ['normal'],
    scripts: ['hebrew'],
    xHeight: 'unknown',
    tabularNumerals: false,
    opticalSizeAxis: false,
    disambiguatedGlyphs: false,
    licenseName: 'SIL Open Font License 1.1',
    licenseStatus: 'VERIFIED_OPEN_SOURCE',
    availabilityStatus: 'PACKAGE_OR_SELF_HOST_REQUIRED',
    externalNetworkRequired: false,
    relativeFootprint: 'HEAVY_MULTISCRIPT',
    provenance: 'Google Noto Sans Hebrew variable release (RTL script; disable tracking).',
    verificationStatus: 'VERIFIED_CATALOGUE',
  },
  {
    catalogueId: 'noto-sans-thai',
    familyName: 'Noto Sans Thai',
    fallbackChain: ['Noto Sans Thai', 'Leelawadee UI', 'Thonburi', 'sans-serif'],
    classification: 'sans-humanist',
    isVariable: true,
    variableAxes: [
      { tag: 'wght', min: 100, max: 900 },
      { tag: 'wdth', min: 62.5, max: 100 },
    ],
    supportedWeights: [100, 200, 300, 400, 500, 600, 700, 800, 900],
    styles: ['normal'],
    scripts: ['thai'],
    xHeight: 'unknown',
    tabularNumerals: false,
    opticalSizeAxis: false,
    disambiguatedGlyphs: false,
    licenseName: 'SIL Open Font License 1.1',
    licenseStatus: 'VERIFIED_OPEN_SOURCE',
    availabilityStatus: 'PACKAGE_OR_SELF_HOST_REQUIRED',
    externalNetworkRequired: false,
    relativeFootprint: 'HEAVY_MULTISCRIPT',
    provenance:
      'Google Noto Sans Thai variable release (stacked vowel/tone marks; taller leading).',
    verificationStatus: 'VERIFIED_CATALOGUE',
  },
];

const BY_ID = new Map<string, FontCapabilityProfile>();
const BY_NORMALIZED_NAME = new Map<string, FontCapabilityProfile>();

for (const entry of CATALOGUE_ENTRIES) {
  BY_ID.set(entry.catalogueId, entry);
  BY_NORMALIZED_NAME.set(entry.familyName.toLowerCase(), entry);
}

export function listFontCatalogue(): ReadonlyArray<FontCapabilityProfile> {
  return CATALOGUE_ENTRIES;
}

export function lookupFontInCatalogue(idOrFamily: string): FontCapabilityProfile | null {
  const trimmed = idOrFamily.trim();
  if (!trimmed) return null;
  return BY_ID.get(trimmed.toLowerCase()) ?? BY_NORMALIZED_NAME.get(trimmed.toLowerCase()) ?? null;
}

export function pickScriptCompanion(script: TypographyScript): FontCapabilityProfile | null {
  switch (script) {
    case 'arabic':
      return BY_ID.get('noto-sans-arabic') ?? null;
    case 'devanagari':
      return BY_ID.get('noto-sans-devanagari') ?? null;
    case 'cjk':
      return BY_ID.get('noto-sans-jp') ?? null;
    case 'hebrew':
      return BY_ID.get('noto-sans-hebrew') ?? null;
    case 'thai':
      return BY_ID.get('noto-sans-thai') ?? null;
    default:
      return null;
  }
}

export function isComplexOrNoTrackingScript(script: TypographyScript): boolean {
  return (
    script === 'arabic' ||
    script === 'devanagari' ||
    script === 'cjk' ||
    script === 'hebrew' ||
    script === 'thai'
  );
}

export function isRtlScript(script: TypographyScript): boolean {
  return script === 'arabic' || script === 'hebrew';
}

export function fontSupportsWeight(profile: FontCapabilityProfile, weight: number): boolean {
  if (profile.supportedWeights.includes(weight)) return true;
  if (profile.isVariable) {
    const wght = profile.variableAxes.find((a) => a.tag === 'wght');
    if (wght && weight >= wght.min && weight <= wght.max) return true;
  }
  return false;
}

export function pickNearestSupportedWeight(
  profile: FontCapabilityProfile,
  desired: number,
): number {
  if (fontSupportsWeight(profile, desired)) return desired;
  let best = profile.supportedWeights[0] ?? 400;
  let bestDist = Math.abs(best - desired);
  for (const w of profile.supportedWeights) {
    const dist = Math.abs(w - desired);
    if (dist < bestDist || (dist === bestDist && w > best)) {
      best = w;
      bestDist = dist;
    }
  }
  return best;
}

export function buildUnverifiedFontProfile(
  familyName: string,
  options: {
    source?: 'brownfield' | 'override';
    externalNetworkRequired?: boolean;
    availabilityStatus?: FontCapabilityProfile['availabilityStatus'];
    licenseStatus?: FontCapabilityProfile['licenseStatus'];
  } = {},
): FontCapabilityProfile {
  const cleanName = familyName.trim();
  const slug =
    cleanName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'custom';
  return {
    catalogueId: `unverified-${slug}`,
    familyName: cleanName,
    fallbackChain: [cleanName, 'system-ui', 'sans-serif'],
    classification: 'unknown',
    isVariable: false,
    variableAxes: [],
    supportedWeights: [400], // Conservative: never fabricate unsupported weights!
    styles: ['normal'],
    scripts: ['latin'],
    xHeight: 'unknown',
    tabularNumerals: false,
    opticalSizeAxis: false,
    disambiguatedGlyphs: false,
    licenseName: 'Unknown — verify font license before redistribution or deployment',
    licenseStatus: options.licenseStatus ?? 'UNVERIFIED_LICENSE',
    availabilityStatus:
      options.availabilityStatus ??
      (options.source === 'brownfield' ? 'UNVERIFIED_BROWNFIELD' : 'UNRESOLVED'),
    externalNetworkRequired: options.externalNetworkRequired ?? false,
    relativeFootprint: 'UNKNOWN',
    provenance: `Unverified ${options.source ?? 'custom'} font declaration; not present in curated open-source catalogue.`,
    verificationStatus: 'UNVERIFIED',
  };
}
