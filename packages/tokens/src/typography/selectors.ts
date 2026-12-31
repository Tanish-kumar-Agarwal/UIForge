import type {
  DesignDecisionRecord,
  FontCapabilityProfile,
  FontRoleSlot,
  FontSelectionEntry,
  HeadingHierarchyMapping,
  ProductSpecification,
  ReadingMeasureRule,
  TypographyRoleKey,
  TypographyScaleStep,
  TypographyScript,
  WeightMappingEntry,
} from '@uiforge/contracts';
import {
  buildUnverifiedFontProfile,
  isComplexOrNoTrackingScript,
  isRtlScript,
  lookupFontInCatalogue,
  pickNearestSupportedWeight,
  pickScriptCompanion,
} from './catalogue.js';
import { dedupeStrings } from '../utils.js';

export interface FontOverrideInput {
  catalogueId?: string;
  familyName?: string;
  fallbackChain?: ReadonlyArray<string>;
  externalNetworkRequired?: boolean;
  availabilityStatus?: FontCapabilityProfile['availabilityStatus'];
  licenseStatus?: FontCapabilityProfile['licenseStatus'];
  customProfile?: FontCapabilityProfile;
}

export interface TypographyGenerationOverrides {
  scripts?: ReadonlyArray<TypographyScript>;
  /**
   * Explicit primary script driving document writing direction (`dir="ltr" | "rtl"`).
   * Defaults to `scripts[0]`, so mixed `['latin', 'arabic']` stays LTR with RTL regions
   * whereas `['arabic', 'latin']` or `['arabic']` sets `direction: 'rtl'`.
   */
  primaryScript?: TypographyScript;
  /** Explicitly declare whether the product renders code/CLI/technical identifiers needing a webfont monospace. */
  includeCodeFont?: boolean;
  /** Explicit mobile-first/compact viewport emphasis cue for scale & measure adaptation. */
  mobileFirst?: boolean;
  offlineOnly?: boolean;
  prohibitExternalFonts?: boolean;
  scaleStrategy?: 'fixed' | 'modular' | 'fluid';
  ratioFactor?: number;
  baseSizeRem?: number;
  fontOverrides?: Partial<Record<FontRoleSlot, FontOverrideInput>>;
  weightOverrides?: Partial<
    Record<WeightMappingEntry['role'], { weight: number; style?: 'normal' | 'italic' }>
  >;
  lineHeightOverrides?: Partial<Record<TypographyRoleKey, number>>;
  letterSpacingEmOverrides?: Partial<Record<TypographyRoleKey, number>>;
  measureOverrides?: Partial<
    Record<ReadingMeasureRule['context'], { maxWidthRem: number; cssMeasureHint?: string }>
  >;
  headingHierarchyOverrides?: ReadonlyArray<HeadingHierarchyMapping>;
  requireSingleFamily?: boolean;
  disallowSerif?: boolean;
  requireSerif?: boolean;
}

export interface ExtractedTypographyConstraints {
  scripts: TypographyScript[];
  primaryScript: TypographyScript;
  direction: 'ltr' | 'rtl';
  mixedScriptDirectionNote?: string;
  codeContentLikely: boolean;
  mobileFirst: boolean;
  offlineOnly: boolean;
  externalFontsProhibited: boolean;
  disallowSerif: boolean;
  requireSerif: boolean;
  requireSingleFamily: boolean;
  complexScriptPresent: boolean;
  contradictions: string[];
  productCategory: string;
  primaryDirection: string;
  secondaryDirection?: string;
}

function round4(n: number): number {
  return Number(n.toFixed(4));
}

function collectCorpus(decision: DesignDecisionRecord, spec?: ProductSpecification): string {
  const parts: string[] = [...decision.constraintsAndAssumptions.preservedExclusions];
  if (spec) {
    parts.push(spec.productContext.originalUserIntent, spec.productContext.summary);
    for (const v of spec.visualConstraints.items) parts.push(v.statement);
    for (const c of spec.technicalConstraints.constraints) parts.push(c.statement);
    for (const t of spec.technicalConstraints.technologies) {
      parts.push(`${t.status} ${t.technology} ${t.rationale}`);
    }
    for (const n of spec.nonFunctionalRequirements.items) parts.push(n.statement);
  }
  return parts.join('\n').toLowerCase();
}

export function extractTypographyConstraints(
  decision: DesignDecisionRecord,
  spec?: ProductSpecification,
  overrides: TypographyGenerationOverrides = {},
): ExtractedTypographyConstraints {
  const corpus = collectCorpus(decision, spec);
  const contradictions: string[] = [];

  const detectedScripts = new Set<TypographyScript>(overrides.scripts ?? []);
  if (detectedScripts.size === 0) {
    if (/\b(?:arabic|rtl|right-to-left)\b/.test(corpus)) detectedScripts.add('arabic');
    if (/\b(?:devanagari|hindi|marathi|sanskrit|hinglish)\b/.test(corpus))
      detectedScripts.add('devanagari');
    if (/\b(?:cjk|japanese|chinese|kanji|korean|hangul|mandarin)\b/.test(corpus))
      detectedScripts.add('cjk');
    if (/\bhebrew\b/.test(corpus)) detectedScripts.add('hebrew');
    if (/\bthai\b/.test(corpus)) detectedScripts.add('thai');
    if (/\bcyrillic|russian|ukrainian\b/.test(corpus)) detectedScripts.add('cyrillic');
    if (/\bgreek\b/.test(corpus)) detectedScripts.add('greek');
    if (/\bvietnamese\b/.test(corpus)) detectedScripts.add('vietnamese');
    if (detectedScripts.size === 0) detectedScripts.add('latin');
  }
  const scripts = [...detectedScripts];
  const primaryScript: TypographyScript = overrides.primaryScript ?? scripts[0]!;
  const direction: 'ltr' | 'rtl' = isRtlScript(primaryScript) ? 'rtl' : 'ltr';
  const hasSecondaryRtl =
    direction === 'ltr' && scripts.some((s) => s !== primaryScript && isRtlScript(s));
  const hasSecondaryLtr =
    direction === 'rtl' && scripts.some((s) => s !== primaryScript && !isRtlScript(s));
  const mixedScriptDirectionNote = hasSecondaryRtl
    ? 'Primary document flow is LTR; wrap secondary Arabic/Hebrew regions in dir="rtl" or <bdi> elements.'
    : hasSecondaryLtr
      ? 'Primary document flow is RTL; wrap embedded Latin/numeric code or URLs in dir="ltr" or <bdi> elements.'
      : undefined;
  const complexScriptPresent = scripts.some(isComplexOrNoTrackingScript);

  const primaryDirection = decision.selectedDirectionIds[0] ?? 'VDIR-SWISS';
  const productCategory = spec?.productContext.primaryCategory ?? 'unknown';

  const codeContentLikely =
    overrides.includeCodeFont !== undefined
      ? overrides.includeCodeFont
      : productCategory === 'developer-tools' ||
        productCategory === 'fintech' ||
        primaryDirection === 'VDIR-TECHNICAL' ||
        primaryDirection === 'VDIR-INDUSTRIAL' ||
        /\b(?:code\s+(?:block|snippet|tutorial|example|editor|syntax)|api\s+(?:docs|reference)|cli\b|sdk\b|terminal|json|sql|programming|software\s+engineering|telemetry\s+readout|account\s+code|ticker)\b/.test(
          corpus,
        );

  const mobileFirst = Boolean(
    overrides.mobileFirst ||
    productCategory === 'consumer-applications' ||
    /\b(?:mobile[\s-](?:first|app|reader|editorial|news)|commuters?\s+on\s+phones|handheld|smartphone)\b/.test(
      corpus,
    ),
  );

  const offlineOnly = Boolean(
    overrides.offlineOnly ||
    /\b(?:offline[\s-]only|air[\s-]?gapped|no\s+internet|without\s+network|local\s+fonts?\s+only)\b/.test(
      corpus,
    ),
  );
  const externalFontsProhibited = Boolean(
    offlineOnly ||
    overrides.prohibitExternalFonts ||
    /\b(?:no|never|avoid|prohibit|forbid|ban|without)\s+(?:any\s+)?(?:external|remote|cdn|google)\s+fonts?\b|\b(?:external|remote|cdn|google)\s+fonts?\s+(?:prohibited|forbidden|banned|not\s+allowed)\b/.test(
      corpus,
    ),
  );

  const disallowSerif = Boolean(
    overrides.disallowSerif ||
    /\b(?:no|never|avoid|prohibit|forbid|ban|without)\s+(?:any\s+)?serif(?:\s+fonts?)?\b|\bserif(?:\s+fonts?)?\s+(?:prohibited|forbidden|banned|not\s+allowed)\b/.test(
      corpus,
    ),
  );
  const requireSerif = Boolean(
    overrides.requireSerif ||
    /\b(?:serif\s+only|must\s+use\s+serif|require\s+serif)\b/.test(corpus),
  );
  const requireSingleFamily = Boolean(
    overrides.requireSingleFamily ||
    /\b(?:single[\s-]family\s+only|one\s+font\s+family\s+only|only\s+one\s+font)\b/.test(corpus),
  );

  if (disallowSerif && requireSerif) {
    contradictions.push(
      'Conflicting font classification requirements: serif typography is simultaneously required and prohibited.',
    );
  }

  return {
    scripts,
    primaryScript,
    direction,
    ...(mixedScriptDirectionNote ? { mixedScriptDirectionNote } : {}),
    codeContentLikely,
    mobileFirst,
    offlineOnly,
    externalFontsProhibited,
    disallowSerif,
    requireSerif,
    requireSingleFamily,
    complexScriptPresent,
    contradictions,
    productCategory,
    primaryDirection,
    secondaryDirection: decision.selectedDirectionIds[1],
  };
}

interface PairingSelectionResult {
  selections: FontSelectionEntry[];
  capabilities: FontCapabilityProfile[];
  pairingMode: 'SINGLE_FAMILY' | 'DUAL_FAMILY' | 'TRI_FAMILY' | 'UNRESOLVED';
  pairingRationale: string;
  alternatives: Array<{
    label: string;
    families: string[];
    tradeOff: string;
    whyNotSelected: string;
  }>;
  assumptions: string[];
  unresolvedRequirements: string[];
}

function appendScriptFallbacks(
  baseChain: string[],
  scripts: ReadonlyArray<TypographyScript>,
  profilesById: Map<string, FontCapabilityProfile>,
  offlineOnly: boolean,
): string[] {
  const out = [...baseChain];
  for (const script of scripts) {
    const companion = pickScriptCompanion(script);
    if (!companion) continue;
    if (offlineOnly) {
      for (const osFallback of companion.fallbackChain.slice(1)) {
        if (!out.includes(osFallback)) out.push(osFallback);
      }
    } else {
      profilesById.set(companion.catalogueId, companion);
      const insertAt = Math.max(1, out.length - 1);
      if (!out.includes(companion.familyName)) {
        out.splice(insertAt, 0, companion.familyName);
      }
    }
  }
  return dedupeStrings(out);
}

export function selectFontPairing(params: {
  constraints: ExtractedTypographyConstraints;
  overrides: TypographyGenerationOverrides;
  preservedBrownfieldFamilies: ReadonlyArray<string>;
  preservationRequired: boolean;
}): PairingSelectionResult {
  const { constraints, overrides, preservedBrownfieldFamilies, preservationRequired } = params;
  const assumptions: string[] = [];
  const unresolvedRequirements: string[] = [];
  const profilesById = new Map<string, FontCapabilityProfile>();

  if (constraints.mixedScriptDirectionNote) {
    assumptions.push(constraints.mixedScriptDirectionNote);
  }

  const registerProfile = (p: FontCapabilityProfile): FontCapabilityProfile => {
    profilesById.set(p.catalogueId, p);
    return p;
  };

  const resolveById = (id: string): FontCapabilityProfile => {
    const found = lookupFontInCatalogue(id);
    if (!found) {
      throw new Error(`Catalogue missing required built-in entry '${id}'.`);
    }
    return registerProfile(found);
  };

  const category = constraints.productCategory;
  const primary = constraints.primaryDirection;
  const isHealthcare = category === 'healthcare';
  const isFintech = category === 'fintech';
  const isDevTools = category === 'developer-tools';
  const isEditorial = primary === 'VDIR-EDITORIAL' || category === 'editorial';
  const isLuxury = primary === 'VDIR-LUXURY';
  const isIndustrial = primary === 'VDIR-INDUSTRIAL';
  const isBrutalistOrExp = primary === 'VDIR-BRUTALIST' || primary === 'VDIR-EXPERIMENTAL';
  const isConsumerOrPlayful = primary === 'VDIR-CONSUMER-FRIENDLY' || primary === 'VDIR-PLAYFUL';

  // Code slot ALWAYS resolves to a genuine monospace family: webfont mono ONLY when code content is likely,
  // otherwise zero-download OS `system-mono-stack` (never falsely assigns proportional sans to code!).
  const defaultCodeProf = (): FontCapabilityProfile => {
    if (constraints.offlineOnly || !constraints.codeContentLikely) {
      return resolveById('system-mono-stack');
    }
    if (isDevTools || primary === 'VDIR-TECHNICAL' || isBrutalistOrExp) {
      return resolveById('jetbrains-mono');
    }
    return resolveById('ibm-plex-mono');
  };

  let displayProf: FontCapabilityProfile;
  let bodyProf: FontCapabilityProfile;
  let controlProf: FontCapabilityProfile;
  let codeProf: FontCapabilityProfile;
  let pairingRationale: string;

  // 1. Strict brownfield preservation when authorized redesign is absent
  if (preservationRequired && preservedBrownfieldFamilies.length > 0) {
    const primaryBrownfield = preservedBrownfieldFamilies[0]!;
    const found =
      lookupFontInCatalogue(primaryBrownfield) ??
      buildUnverifiedFontProfile(primaryBrownfield, { source: 'brownfield' });
    registerProfile(found);
    displayProf = found;
    bodyProf = found;
    controlProf = found;
    const secondaryBrownfield = preservedBrownfieldFamilies[1];
    if (secondaryBrownfield) {
      const sec =
        lookupFontInCatalogue(secondaryBrownfield) ??
        buildUnverifiedFontProfile(secondaryBrownfield, { source: 'brownfield' });
      registerProfile(sec);
      displayProf = sec.classification.includes('serif') ? sec : found;
      codeProf = sec.classification.includes('mono') ? sec : defaultCodeProf();
    } else {
      codeProf = defaultCodeProf();
    }
    if (found.verificationStatus === 'UNVERIFIED') {
      unresolvedRequirements.push(
        `Preserved brownfield font '${found.familyName}' is not in UIForge's verified open-source catalogue; confirm license, exact weights, and script coverage manually.`,
      );
    }
    pairingRationale = `Preserved existing brownfield font identity (${preservedBrownfieldFamilies.join(', ')}) because redesign was not authorized.`;
  } else if (constraints.offlineOnly) {
    const useSerifDisplay =
      !constraints.disallowSerif && (isEditorial || isLuxury || constraints.requireSerif);
    displayProf = resolveById(useSerifDisplay ? 'system-serif-stack' : 'system-ui-stack');
    bodyProf = resolveById(
      constraints.requireSerif && !constraints.disallowSerif
        ? 'system-serif-stack'
        : 'system-ui-stack',
    );
    controlProf = resolveById('system-ui-stack');
    codeProf = resolveById('system-mono-stack');
    pairingRationale =
      'Selected zero-download OS system font stacks to honor offline-only / no-external-font constraints; exact glyph metrics vary by operating system.';
    assumptions.push(
      'Assumed target OS provides system-ui/Georgia/ui-monospace with required script coverage; verify local glyphs on deployment devices.',
    );
  } else if (isHealthcare) {
    const base = resolveById('atkinson-hyperlegible');
    displayProf = base;
    bodyProf = base;
    controlProf = base;
    codeProf = resolveById('system-mono-stack');
    pairingRationale =
      'Single-family Atkinson Hyperlegible prioritizes disambiguated clinical glyphs (0/O, 1/l/I, 5/6, 8/B) for low-vision readability. The code slot retains zero-download system monospace fallback rather than falsely assigning a proportional sans.';
  } else if (isEditorial && !constraints.disallowSerif && !constraints.requireSingleFamily) {
    if (constraints.mobileFirst) {
      displayProf = resolveById('newsreader');
      bodyProf = resolveById('source-sans-3');
      controlProf = bodyProf;
      codeProf = defaultCodeProf();
      pairingRationale =
        'Mobile-first editorial pairing uses Newsreader for headlines with compact-screen-friendly Source Sans 3 for body/UI to reduce download count and improve small-screen scanning.';
    } else {
      if (constraints.codeContentLikely) {
        displayProf = resolveById('source-serif-4');
        bodyProf = displayProf;
        controlProf = resolveById('source-sans-3');
        codeProf = defaultCodeProf();
        pairingRationale =
          'Source Serif 4 (optical-size variable opsz 8-60 covering both headlines and sustained reading), Source Sans 3 for UI chrome, and IBM Plex Mono justified by detected code/technical content — keeps active webfonts to 3 families.';
      } else {
        displayProf = resolveById('newsreader');
        bodyProf = resolveById('source-serif-4');
        controlProf = resolveById('source-sans-3');
        codeProf = defaultCodeProf();
        pairingRationale =
          'Optical-size variable Newsreader display, Source Serif 4 body for sustained long-form reading, and Source Sans 3 for UI chrome. Zero-download system-mono fallback avoids loading an unused code webfont.';
      }
    }
  } else if (isLuxury && !constraints.disallowSerif && !constraints.requireSingleFamily) {
    displayProf = resolveById('fraunces');
    bodyProf = resolveById('plus-jakarta-sans');
    controlProf = bodyProf;
    codeProf = defaultCodeProf();
    pairingRationale =
      'Expressive variable Fraunces headlines paired with readable Plus Jakarta Sans body/controls (minimum body weight 400 — no fragile ultra-light prose).';
  } else if (isDevTools || (primary === 'VDIR-TECHNICAL' && !constraints.requireSerif)) {
    bodyProf = resolveById('ibm-plex-sans');
    displayProf = bodyProf;
    controlProf = bodyProf;
    codeProf = defaultCodeProf();
    pairingRationale =
      codeProf.catalogueId === 'system-mono-stack'
        ? 'IBM Plex Sans handles scanning-oriented prose and UI controls consistently; code slot uses zero-download system monospace fallback.'
        : `IBM Plex Sans handles scanning-oriented prose and UI controls consistently while ${codeProf.familyName} provides crisp, tabular, disambiguated code blocks and CLI snippets.`;
  } else if (primary === 'VDIR-DATA-DENSE' || isFintech) {
    bodyProf = resolveById('ibm-plex-sans');
    displayProf = bodyProf;
    controlProf = bodyProf;
    codeProf = defaultCodeProf();
    pairingRationale = constraints.codeContentLikely
      ? 'IBM Plex Sans workhorse UI/body family with native tabular numerals and disambiguated glyphs for financial/analytical tables, paired with IBM Plex Mono for identifiers/codes.'
      : 'Single-family IBM Plex Sans with native tabular numerals and disambiguated glyphs; code slot falls back to zero-download system monospace.';
  } else if (isIndustrial) {
    bodyProf = resolveById('ibm-plex-sans');
    displayProf = bodyProf;
    controlProf = bodyProf;
    codeProf = defaultCodeProf();
    pairingRationale =
      codeProf.catalogueId === 'system-mono-stack'
        ? 'High-legibility IBM Plex Sans with disambiguated characters supports rapid recognition under industrial operating conditions; code slot uses zero-download system monospace fallback.'
        : `High-legibility IBM Plex Sans with disambiguated characters supports rapid recognition under industrial operating conditions; ${codeProf.familyName} added for telemetry/code readouts.`;
  } else if (isBrutalistOrExp && !constraints.requireSingleFamily) {
    displayProf = resolveById('space-grotesk');
    bodyProf = resolveById('ibm-plex-sans');
    controlProf = bodyProf;
    codeProf = defaultCodeProf();
    pairingRationale =
      'Space Grotesk (upright variable only — no native italic axis) delivers architectural display character while IBM Plex Sans protects sustained body legibility.';
  } else if (isConsumerOrPlayful) {
    bodyProf = resolveById('plus-jakarta-sans');
    displayProf = bodyProf;
    controlProf = bodyProf;
    codeProf = defaultCodeProf();
    pairingRationale =
      'Single-family Plus Jakarta Sans creates approachable, consistent mobile/consumer typography without introducing unnecessary webfont downloads; code slot stays on OS monospace fallback.';
  } else if (constraints.requireSerif && !constraints.disallowSerif) {
    bodyProf = resolveById('ibm-plex-serif');
    displayProf = bodyProf;
    controlProf = bodyProf;
    codeProf = defaultCodeProf();
    pairingRationale =
      'Explicit serif requirement honored with single-family IBM Plex Serif for consistent metrics and open licensing.';
  } else {
    bodyProf = resolveById('source-sans-3');
    displayProf = bodyProf;
    controlProf = bodyProf;
    codeProf = defaultCodeProf();
    pairingRationale =
      'Single-family Source Sans 3 variable font provides neutral, high-clarity corporate/Swiss hierarchy with low download footprint without defaulting reflexively to Inter or Geist.';
  }

  // Secondary hybrid adjustment (subtle & principled, never overriding bans)
  if (
    constraints.secondaryDirection === 'VDIR-EDITORIAL' &&
    !constraints.disallowSerif &&
    !constraints.requireSingleFamily &&
    !constraints.offlineOnly &&
    !preservationRequired &&
    displayProf.catalogueId === bodyProf.catalogueId &&
    !isHealthcare
  ) {
    displayProf = resolveById('source-serif-4');
    pairingRationale +=
      ' Hybrid VDIR-EDITORIAL influence introduces Source Serif 4 for display/headings.';
  }

  // Non-Latin primary substitution when the sole/dominant script is non-Latin
  const primaryNonLatin = isComplexOrNoTrackingScript(constraints.primaryScript)
    ? constraints.primaryScript
    : undefined;
  if (primaryNonLatin && !constraints.offlineOnly && !preservationRequired) {
    const companion = pickScriptCompanion(primaryNonLatin);
    if (companion) {
      registerProfile(companion);
      displayProf = companion;
      bodyProf = companion;
      controlProf = companion;
      pairingRationale = `Selected ${companion.familyName} as primary family to guarantee genuine glyph coverage for primary script '${primaryNonLatin}'.`;
    }
  }

  if (constraints.requireSingleFamily) {
    displayProf = bodyProf;
    controlProf = bodyProf;
    // Note: keep codeProf on system-mono-stack ONLY if codeContentLikely is false so single-family constraint stays honest!
    codeProf = resolveById('system-mono-stack');
  }

  const slotDefaults: Record<
    FontRoleSlot,
    { prof: FontCapabilityProfile; origin: FontSelectionEntry['origin']; rationale: string }
  > = {
    display: {
      prof: displayProf,
      origin:
        preservationRequired && preservedBrownfieldFamilies.length > 0
          ? 'BROWNFIELD_PRESERVED'
          : 'DIRECTION_DERIVED',
      rationale: pairingRationale,
    },
    heading: {
      prof: displayProf,
      origin:
        preservationRequired && preservedBrownfieldFamilies.length > 0
          ? 'BROWNFIELD_PRESERVED'
          : 'DIRECTION_DERIVED',
      rationale: 'Aligned with display family for coherent hierarchical progression.',
    },
    body: {
      prof: bodyProf,
      origin:
        preservationRequired && preservedBrownfieldFamilies.length > 0
          ? 'BROWNFIELD_PRESERVED'
          : 'DIRECTION_DERIVED',
      rationale: 'Optimized for sustained reading legibility and script coverage.',
    },
    control: {
      prof: controlProf,
      origin:
        preservationRequired && preservedBrownfieldFamilies.length > 0
          ? 'BROWNFIELD_PRESERVED'
          : 'DIRECTION_DERIVED',
      rationale: 'Matches UI legibility and compact interactive clarity.',
    },
    numeric: {
      prof: bodyProf.tabularNumerals ? bodyProf : codeProf,
      origin: 'DIRECTION_DERIVED',
      rationale: bodyProf.tabularNumerals
        ? `${bodyProf.familyName} supports tabular lining numerals natively.`
        : `Uses ${codeProf.familyName} fallback so tabular figures align cleanly across columns.`,
    },
    code: {
      prof: codeProf,
      origin: 'DIRECTION_DERIVED',
      rationale:
        codeProf.catalogueId === 'system-mono-stack'
          ? 'Zero-download OS monospace fallback reserves true monospace alignment without incurring an unnecessary webfont download.'
          : 'Selected monospace webfont justified by code/CLI/identifier content.',
    },
  };

  const selections: FontSelectionEntry[] = [];
  for (const slot of [
    'display',
    'heading',
    'body',
    'control',
    'numeric',
    'code',
  ] as FontRoleSlot[]) {
    const def = slotDefaults[slot];
    const ov = overrides.fontOverrides?.[slot];
    let chosen = def.prof;
    let origin = def.origin;
    let rationale = def.rationale;
    if (ov) {
      origin = 'EXPLICIT_OVERRIDE';
      if (ov.customProfile) {
        chosen = registerProfile(ov.customProfile);
      } else if (ov.catalogueId) {
        chosen = registerProfile(
          lookupFontInCatalogue(ov.catalogueId) ??
            buildUnverifiedFontProfile(ov.catalogueId, {
              source: 'override',
              externalNetworkRequired: ov.externalNetworkRequired,
              availabilityStatus: ov.availabilityStatus,
              licenseStatus: ov.licenseStatus,
            }),
        );
      } else if (ov.familyName) {
        const hit = lookupFontInCatalogue(ov.familyName);
        chosen = registerProfile(
          hit && !ov.externalNetworkRequired && !ov.availabilityStatus && !ov.licenseStatus
            ? hit
            : buildUnverifiedFontProfile(ov.familyName, {
                source: 'override',
                externalNetworkRequired: ov.externalNetworkRequired,
                availabilityStatus: ov.availabilityStatus,
                licenseStatus: ov.licenseStatus,
              }),
        );
      }
      rationale = `Explicit caller override for '${slot}' slot (${chosen.familyName}).`;
    }

    const baseChain = ov?.fallbackChain ? [...ov.fallbackChain] : [...chosen.fallbackChain];
    const familyStack = appendScriptFallbacks(
      baseChain,
      constraints.scripts,
      profilesById,
      constraints.offlineOnly,
    );

    const numericFeatures =
      slot === 'numeric' || ((isFintech || primary === 'VDIR-DATA-DENSE') && slot === 'body')
        ? ['tabular-nums', 'lining-nums']
        : [];

    selections.push({
      slot,
      catalogueId: chosen.catalogueId,
      familyStack,
      verificationStatus: chosen.verificationStatus,
      availabilityStatus: chosen.availabilityStatus,
      licenseStatus: chosen.licenseStatus,
      numericFeatures,
      selectionRationale: rationale,
      origin,
      confidence: chosen.verificationStatus === 'VERIFIED_CATALOGUE' ? 'HIGH' : 'LOW',
    });
  }

  // Strictly consistent familyCount & pairingMode via shared helper (excludes zero-download OS monospace fallback)
  const activeFamilyIds = getActiveTypographyFamilyIds(selections, bodyProf.catalogueId);
  const coreCount = activeFamilyIds.size;
  const pairingMode: PairingSelectionResult['pairingMode'] =
    coreCount === 0
      ? 'UNRESOLVED'
      : coreCount === 1
        ? 'SINGLE_FAMILY'
        : coreCount === 2
          ? 'DUAL_FAMILY'
          : 'TRI_FAMILY';

  const alternatives = [
    {
      label: 'Zero-download OS system stacks',
      families: ['system-ui', 'Georgia', 'ui-monospace'],
      tradeOff:
        'Zero network/bundle cost and immediate rendering, but metrics vary across macOS/Windows/Linux.',
      whyNotSelected: constraints.offlineOnly
        ? 'Selected as primary strategy.'
        : 'Open-source self-hosted families provide tighter cross-platform optical consistency.',
    },
    {
      label: 'Single-family Source Sans 3 system',
      families: ['Source Sans 3'],
      tradeOff:
        'Smallest single-variable payload and unified metrics, less expressive editorial contrast.',
      whyNotSelected:
        bodyProf.catalogueId === 'source-sans-3' && coreCount === 1
          ? 'Selected as primary strategy.'
          : 'Selected pairing better matches the product category, density, script, or brand voice.',
    },
  ];

  return {
    selections,
    capabilities: [...profilesById.values()],
    pairingMode,
    pairingRationale,
    alternatives,
    assumptions,
    unresolvedRequirements,
  };
}

/**
 * Computes active unique font families for pairing count and request estimation,
 * excluding zero-download OS monospace fallbacks (`system-mono-stack`) on `code`/`numeric`
 * slots unless `system-mono-stack` is itself the body family.
 */
export function getActiveTypographyFamilyIds(
  selections: ReadonlyArray<FontSelectionEntry>,
  bodyCatalogueId?: string,
): Set<string> {
  return new Set(
    selections
      .filter(
        (s) =>
          !(
            (s.slot === 'code' || s.slot === 'numeric') &&
            s.catalogueId === 'system-mono-stack' &&
            bodyCatalogueId !== 'system-mono-stack'
          ),
      )
      .map((s) => s.catalogueId),
  );
}

export function buildWeightMappings(params: {
  selections: ReadonlyArray<FontSelectionEntry>;
  capabilities: ReadonlyArray<FontCapabilityProfile>;
  overrides: TypographyGenerationOverrides;
}): WeightMappingEntry[] {
  const capById = new Map(params.capabilities.map((c) => [c.catalogueId, c]));
  const selBySlot = new Map(params.selections.map((s) => [s.slot, s]));

  const desired: Array<{
    role: WeightMappingEntry['role'];
    slot: FontRoleSlot;
    weight: number;
    style: 'normal' | 'italic';
    rationale: string;
  }> = [
    {
      role: 'body',
      slot: 'body',
      weight: 400,
      style: 'normal',
      rationale: 'Optimal regular reading weight avoiding ultra-light thinning.',
    },
    {
      role: 'secondary',
      slot: 'body',
      weight: 400,
      style: 'normal',
      rationale: 'Uses size/color hierarchy instead of thinning secondary text.',
    },
    {
      role: 'emphasis',
      slot: 'body',
      weight: 600,
      style: 'normal',
      rationale: 'Clear inline emphasis without heavy bold clutter.',
    },
    {
      role: 'control',
      slot: 'control',
      weight: 500,
      style: 'normal',
      rationale: 'Subtle crisp weight for buttons, nav links, and form labels.',
    },
    {
      role: 'heading',
      slot: 'heading',
      weight: 600,
      style: 'normal',
      rationale: 'Establishes section hierarchy cleanly without indiscriminate 800-900 bold.',
    },
    {
      role: 'display',
      slot: 'display',
      weight: 700,
      style: 'normal',
      rationale: 'Anchored display weight for page/hero headlines.',
    },
    {
      role: 'numeric',
      slot: 'numeric',
      weight: 500,
      style: 'normal',
      rationale: 'Balanced legibility for aligned tabular metrics and totals.',
    },
    {
      role: 'code',
      slot: 'code',
      weight: 400,
      style: 'normal',
      rationale: 'Regular monospace preserves crisp glyph counters.',
    },
  ];

  return desired.map((d) => {
    const sel = selBySlot.get(d.slot);
    const prof = sel ? capById.get(sel.catalogueId) : undefined;
    const ov = params.overrides.weightOverrides?.[d.role];
    const targetWeight = ov?.weight ?? d.weight;
    const targetStyle = ov?.style ?? d.style;

    if (!prof) {
      return {
        role: d.role,
        fontSlot: d.slot,
        weight: targetWeight,
        style: targetStyle,
        supportedByFont: false,
        isSyntheticRisk: true,
        rationale: 'Missing font capability profile; weight cannot be verified.',
      };
    }

    const finalWeight = ov ? targetWeight : pickNearestSupportedWeight(prof, targetWeight);
    const supportedWeight =
      prof.supportedWeights.includes(finalWeight) ||
      (prof.isVariable &&
        prof.variableAxes.some(
          (a) => a.tag === 'wght' && finalWeight >= a.min && finalWeight <= a.max,
        ));
    const supportedStyle = prof.styles.includes(targetStyle);
    const supported = supportedWeight && supportedStyle;

    return {
      role: d.role,
      fontSlot: d.slot,
      weight: finalWeight,
      style: targetStyle,
      supportedByFont: supported,
      isSyntheticRisk: !supported,
      rationale:
        finalWeight !== targetWeight
          ? `${prof.familyName} lacks static weight ${targetWeight}; mapped cleanly to verified weight ${finalWeight} to prevent browser faux-bold.`
          : d.rationale,
    };
  });
}

export function buildTypeScale(params: {
  constraints: ExtractedTypographyConstraints;
  weightMappings: ReadonlyArray<WeightMappingEntry>;
  bodyFontProfile?: FontCapabilityProfile;
  overrides: TypographyGenerationOverrides;
}): {
  strategy: 'fixed' | 'modular' | 'fluid';
  ratioName: string;
  ratioFactor: number;
  baseSizeRem: number;
  steps: TypographyScaleStep[];
} {
  const { constraints, weightMappings, bodyFontProfile, overrides } = params;
  const primary = constraints.primaryDirection;
  const isDense = primary === 'VDIR-DATA-DENSE' || constraints.productCategory === 'fintech';
  const isEditorial = primary === 'VDIR-EDITORIAL' || constraints.productCategory === 'editorial';
  const isLuxury = primary === 'VDIR-LUXURY';
  const isExpressive = primary === 'VDIR-EXPERIMENTAL' || primary === 'VDIR-BRUTALIST';
  const isTechOrCorp =
    primary === 'VDIR-TECHNICAL' ||
    primary === 'VDIR-CORPORATE' ||
    primary === 'VDIR-INDUSTRIAL' ||
    constraints.productCategory === 'developer-tools';

  let ratioFactor = overrides.ratioFactor ?? 1.2;
  let ratioName = 'Minor Third';
  let strategy: 'fixed' | 'modular' | 'fluid' = overrides.scaleStrategy ?? 'modular';
  let baseSizeRem = overrides.baseSizeRem ?? 1;

  if (overrides.ratioFactor === undefined) {
    if (isDense) {
      ratioFactor = 1.067;
      ratioName = 'Minor Second (compact density)';
      strategy = overrides.scaleStrategy ?? 'fixed';
      baseSizeRem = overrides.baseSizeRem ?? 0.875;
    } else if (isEditorial && constraints.mobileFirst) {
      ratioFactor = 1.2;
      ratioName = 'Minor Third (mobile editorial reading)';
      strategy = overrides.scaleStrategy ?? 'modular';
      baseSizeRem = overrides.baseSizeRem ?? 1;
    } else if (isTechOrCorp) {
      ratioFactor = 1.125;
      ratioName = 'Major Second (productive scanning)';
      strategy = overrides.scaleStrategy ?? 'modular';
      baseSizeRem = overrides.baseSizeRem ?? 1;
    } else if (isEditorial || isLuxury) {
      ratioFactor = 1.25;
      ratioName = 'Major Third (editorial hierarchy)';
      strategy = overrides.scaleStrategy ?? 'fluid';
      baseSizeRem = overrides.baseSizeRem ?? 1;
    } else if (isExpressive) {
      ratioFactor = 1.333;
      ratioName = 'Perfect Fourth (expressive display)';
      strategy = overrides.scaleStrategy ?? 'fluid';
      baseSizeRem = overrides.baseSizeRem ?? 1;
    } else {
      ratioFactor = 1.2;
      ratioName = 'Minor Third (balanced web)';
      strategy = overrides.scaleStrategy ?? 'modular';
      baseSizeRem = overrides.baseSizeRem ?? 1;
    }
  } else {
    ratioName = `Custom Ratio (${ratioFactor})`;
  }

  const wMap = new Map(weightMappings.map((w) => [w.role, w.weight]));
  const scriptLeadingBoost = constraints.complexScriptPresent ? 0.15 : 0;
  // Optical x-height leading adjustment (EVID-TYP-002): tall x-heights benefit from slightly taller interlinear channels
  const xHeightBoost = bodyFontProfile?.xHeight === 'tall' ? 0.05 : 0;

  const roleSpecs: Array<{
    role: TypographyRoleKey;
    fontSlot: FontRoleSlot;
    stepPow: number;
    weightRole: WeightMappingEntry['role'];
    baseLeading: number;
    baseTrackingEm: number;
    textTransform?: 'none' | 'uppercase';
    fluidRange?: boolean;
    variantNumeric?: string[];
    alignEnd?: boolean;
    floorRem?: number;
  }> = [
    {
      role: 'caption',
      fontSlot: 'control',
      stepPow: -2,
      weightRole: 'secondary',
      baseLeading: 1.35,
      baseTrackingEm: 0.01,
      floorRem: 0.75,
    },
    {
      role: 'label',
      fontSlot: 'control',
      stepPow: -1,
      weightRole: 'control',
      baseLeading: 1.3,
      baseTrackingEm: isIndustrialOrDense(primary) ? 0.04 : 0.02,
      textTransform: primary === 'VDIR-INDUSTRIAL' ? 'uppercase' : 'none',
      floorRem: 0.75,
    },
    {
      role: 'control',
      fontSlot: 'control',
      stepPow: -0.5,
      weightRole: 'control',
      baseLeading: 1.25,
      baseTrackingEm: 0,
      floorRem: 0.875,
    },
    {
      role: 'bodySmall',
      fontSlot: 'body',
      stepPow: -1,
      weightRole: 'body',
      baseLeading: 1.45,
      baseTrackingEm: 0,
      floorRem: 0.8125,
    },
    {
      role: 'body',
      fontSlot: 'body',
      stepPow: 0,
      weightRole: 'body',
      baseLeading: (isEditorial ? 1.65 : isDense ? 1.45 : 1.5) + xHeightBoost,
      baseTrackingEm: 0,
      floorRem: 0.875,
    },
    {
      role: 'bodyLarge',
      fontSlot: 'body',
      stepPow: 1,
      weightRole: 'body',
      baseLeading: isEditorial ? 1.6 : 1.5,
      baseTrackingEm: 0,
    },
    {
      role: 'subheading',
      fontSlot: 'heading',
      stepPow: 1.5,
      weightRole: 'heading',
      baseLeading: 1.3,
      baseTrackingEm: -0.005,
    },
    {
      role: 'sectionHeading',
      fontSlot: 'heading',
      stepPow: 2,
      weightRole: 'heading',
      baseLeading: 1.25,
      baseTrackingEm: -0.01,
      fluidRange: true,
    },
    {
      role: 'pageHeading',
      fontSlot: 'heading',
      stepPow: 3,
      weightRole: 'display',
      baseLeading: 1.18,
      baseTrackingEm: -0.015,
      fluidRange: true,
    },
    {
      role: 'display',
      fontSlot: 'display',
      stepPow: 4,
      weightRole: 'display',
      baseLeading: 1.12,
      baseTrackingEm: -0.02,
      fluidRange: true,
    },
    {
      role: 'numeric',
      fontSlot: 'numeric',
      stepPow: 0,
      weightRole: 'numeric',
      baseLeading: 1.3,
      baseTrackingEm: 0,
      variantNumeric: ['tabular-nums', 'lining-nums'],
      alignEnd: true,
    },
    {
      role: 'code',
      fontSlot: 'code',
      stepPow: -0.5,
      weightRole: 'code',
      baseLeading: 1.55,
      baseTrackingEm: 0,
      floorRem: 0.8125,
    },
  ];

  const steps: TypographyScaleStep[] = roleSpecs.map((spec) => {
    const rawRem = baseSizeRem * ratioFactor ** spec.stepPow;
    const boundedRem = spec.floorRem ? Math.max(spec.floorRem, rawRem) : rawRem;
    const sizeRem = round4(boundedRem);
    const sizePxNominal = round4(sizeRem * 16);
    const lineHeight = round4(
      overrides.lineHeightOverrides?.[spec.role] ?? spec.baseLeading + scriptLeadingBoost,
    );
    const rawEm = overrides.letterSpacingEmOverrides?.[spec.role] ?? spec.baseTrackingEm;
    const letterSpacingEm =
      constraints.complexScriptPresent &&
      overrides.letterSpacingEmOverrides?.[spec.role] === undefined
        ? 0
        : rawEm;
    const letterSpacingRem = round4(letterSpacingEm * sizeRem);

    const fluid =
      strategy === 'fluid' && spec.fluidRange
        ? {
            minRem: round4(Math.max(1, sizeRem * 0.78)),
            preferred: `${round4(sizeRem * 0.55)}rem + 1.2vw`,
            maxRem: sizeRem,
          }
        : undefined;

    return {
      role: spec.role,
      fontSlot: spec.fontSlot,
      sizeRem,
      sizePxNominal,
      ...(fluid ? { fluid } : {}),
      weight: wMap.get(spec.weightRole) ?? 400,
      lineHeight,
      letterSpacingEm,
      letterSpacingRem,
      textTransform: constraints.complexScriptPresent ? 'none' : (spec.textTransform ?? 'none'),
      fontVariantNumeric: spec.variantNumeric ?? [],
      textAlignDefault: spec.alignEnd ? 'end' : 'start',
      tokenPath: `typography.role.${kebab(spec.role)}`,
    };
  });

  if (overrides.ratioFactor === undefined) {
    const ladder: TypographyRoleKey[] = [
      'caption',
      'label',
      'bodySmall',
      'control',
      'body',
      'bodyLarge',
      'subheading',
      'sectionHeading',
      'pageHeading',
      'display',
    ];
    let prev = 0;
    for (const key of ladder) {
      const step = steps.find((s) => s.role === key);
      if (!step) continue;
      if (step.sizeRem < prev) {
        step.sizeRem = prev;
        step.sizePxNominal = round4(prev * 16);
        step.letterSpacingRem = round4(step.letterSpacingEm * step.sizeRem);
      }
      prev = step.sizeRem;
    }
  }

  return { strategy, ratioName, ratioFactor, baseSizeRem, steps };
}

function isIndustrialOrDense(primary: string): boolean {
  return primary === 'VDIR-INDUSTRIAL' || primary === 'VDIR-DATA-DENSE';
}

function kebab(camel: string): string {
  return camel.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
}

export function buildReadingMeasures(
  constraints: ExtractedTypographyConstraints,
  bodyFontProfile: FontCapabilityProfile | undefined,
  overrides: TypographyGenerationOverrides,
): ReadingMeasureRule[] {
  const isComplex = constraints.complexScriptPresent;
  const isTallX = bodyFontProfile?.xHeight === 'tall';
  const isHealthcare = constraints.productCategory === 'healthcare';
  const isDense =
    constraints.primaryDirection === 'VDIR-DATA-DENSE' || constraints.productCategory === 'fintech';
  const basis: ReadingMeasureRule['measureUnitBasis'] = isComplex
    ? 'script-aware-rem'
    : 'latin-ch-range';

  // Contextually derived widths (NOT identical static constants across unrelated products!)
  const editorialWidthRem = isComplex
    ? 36
    : constraints.mobileFirst
      ? 35
      : isHealthcare
        ? 38
        : isDense
          ? 37
          : isTallX
            ? 39
            : 41;
  const editorialChHint = isComplex
    ? undefined
    : constraints.mobileFirst
      ? '58ch'
      : isHealthcare
        ? '60ch'
        : isDense
          ? '60ch'
          : isTallX
            ? '62ch'
            : '65ch';

  const defaults: ReadingMeasureRule[] = [
    {
      context: 'editorial-article',
      maxWidthRem: editorialWidthRem,
      ...(editorialChHint ? { cssMeasureHint: editorialChHint } : {}),
      measureUnitBasis: basis,
      useMaxWidthOnly: true,
      overflowStrategy: 'wrap',
      rationale: isComplex
        ? 'Script-aware rem width avoids applying Latin 45-75ch character assumptions to full-width CJK or complex scripts.'
        : `Context-derived measure (${editorialWidthRem}rem / ~${editorialChHint}) tuned for ${constraints.mobileFirst ? 'mobile reading' : isHealthcare ? 'clinical clarity' : isDense ? 'compact analytical prose' : isTallX ? 'tall x-height sans' : 'sustained editorial reading'} (EVID-TYP-001).`,
      evidenceIds: ['EVID-TYP-001'],
    },
    {
      context: 'documentation',
      maxWidthRem: isComplex ? 38 : isDense ? 42 : 44,
      ...(isComplex ? {} : { cssMeasureHint: isDense ? '68ch' : '72ch' }),
      measureUnitBasis: basis,
      useMaxWidthOnly: true,
      overflowStrategy: 'scroll-container-for-2d-content',
      rationale:
        'Balances prose readability with wider inline code blocks; horizontal scroll is isolated strictly to 2D code/table blocks (SC 1.4.10).',
      evidenceIds: ['EVID-TYP-001'],
    },
    {
      context: 'marketing-section',
      maxWidthRem: constraints.mobileFirst ? 34 : 38,
      ...(isComplex ? {} : { cssMeasureHint: constraints.mobileFirst ? '54ch' : '60ch' }),
      measureUnitBasis: basis,
      useMaxWidthOnly: true,
      overflowStrategy: 'wrap',
      rationale:
        'Prevents lead copy from spanning full desktop viewports (>100 chars per line, ANTI-TYP-001).',
      evidenceIds: ['EVID-TYP-001'],
    },
    {
      context: 'form',
      maxWidthRem: isHealthcare ? 30 : 32,
      measureUnitBasis: 'container-constrained',
      useMaxWidthOnly: true,
      overflowStrategy: 'wrap',
      rationale:
        'Keeps labels, inputs, and inline error guidance within easy vertical scanning distance.',
      evidenceIds: ['EVID-SYS-004'],
    },
    {
      context: 'card',
      maxWidthRem: isDense ? 24 : 28,
      measureUnitBasis: 'container-constrained',
      useMaxWidthOnly: true,
      overflowStrategy: 'wrap',
      rationale:
        'Adapts via max-width inside flexible grid slots without clipping text on user spacing overrides (SC 1.4.12).',
      evidenceIds: ['EVID-LAY-001'],
    },
    {
      context: 'dashboard-module',
      maxWidthRem: isDense ? 56 : 48,
      measureUnitBasis: 'container-constrained',
      useMaxWidthOnly: true,
      overflowStrategy: 'scroll-container-for-2d-content',
      rationale:
        'Allows multi-column data tables to scroll horizontally within their container while wrapping descriptive headers.',
      evidenceIds: ['EVID-DOM-001'],
    },
    {
      context: 'mobile-reading',
      maxWidthRem: isComplex ? 22 : 24,
      measureUnitBasis: 'container-constrained',
      useMaxWidthOnly: true,
      overflowStrategy: 'wrap',
      rationale:
        'Ensures single-column reading reflows cleanly down to 320 CSS px without 2D scrolling (WCAG 2.2 SC 1.4.10).',
      evidenceIds: ['EVID-TYP-001'],
    },
  ];

  return defaults.map((rule) => {
    const ov = overrides.measureOverrides?.[rule.context];
    if (!ov) return rule;
    return {
      ...rule,
      maxWidthRem: ov.maxWidthRem,
      ...(ov.cssMeasureHint ? { cssMeasureHint: ov.cssMeasureHint } : {}),
    };
  });
}

export function buildHeadingHierarchy(
  spec: ProductSpecification | undefined,
  overrides: TypographyGenerationOverrides,
): {
  pageAware: boolean;
  unresolvedPagesNote?: string;
  mappings: HeadingHierarchyMapping[];
} {
  if (overrides.headingHierarchyOverrides) {
    return {
      pageAware: true,
      mappings: [...overrides.headingHierarchyOverrides],
    };
  }

  const mappings: HeadingHierarchyMapping[] = [
    {
      scope: 'global-page',
      semanticElement: 'h1',
      visualRole: 'pageHeading',
      componentRole: 'page-title',
      level: 1,
      isDecorativeOnly: false,
      rationale:
        'Architectural convention: one primary <h1> per document improves screen-reader outline clarity (multiple <h1> tags do NOT violate WCAG 2.2 SC 1.3.1 or SC 2.4.6 when each describes its section).',
    },
    {
      scope: 'global-section',
      semanticElement: 'h2',
      visualRole: 'sectionHeading',
      componentRole: 'section-title',
      level: 2,
      isDecorativeOnly: false,
      rationale:
        'Top-level content sections use <h2> sequentially to convey structural relationships (SC 1.3.1).',
    },
    {
      scope: 'global-subsection',
      semanticElement: 'h3',
      visualRole: 'subheading',
      componentRole: 'card-title',
      level: 3,
      isDecorativeOnly: false,
      rationale: 'Nested subsections and card titles inside an <h2> region use <h3>.',
    },
    {
      scope: 'dialog',
      semanticElement: 'h2',
      visualRole: 'sectionHeading',
      componentRole: 'dialog-title',
      level: 2,
      isDecorativeOnly: false,
      rationale:
        'Modal dialog headings are labeled via aria-labelledby without competing with the page <h1>.',
    },
    {
      scope: 'dashboard-kpi',
      semanticElement: 'p',
      visualRole: 'display',
      componentRole: 'kpi-value',
      isDecorativeOnly: false,
      rationale:
        'Large visual KPI numerals MUST use <p>/<span> rather than decorative heading tags (separates visual scale from HTML semantics).',
    },
    {
      scope: 'eyebrow-badge',
      semanticElement: 'span',
      visualRole: 'label',
      componentRole: 'eyebrow-label',
      isDecorativeOnly: true,
      rationale:
        'Decorative category kickers remain <span> text so heading navigation stays uncluttered.',
    },
  ];

  const pages = [...(spec?.requiredPages.confirmed ?? []), ...(spec?.requiredPages.proposed ?? [])];
  if (pages.length === 0) {
    return {
      pageAware: false,
      unresolvedPagesNote:
        'ProductSpecification contains no confirmed or proposed pages; emitted reusable structural rules only without fabricating page-specific heading trees.',
      mappings,
    };
  }

  for (const page of pages.slice(0, 8)) {
    mappings.push({
      scope: `page:${page.route}`,
      semanticElement: 'h1',
      visualRole: page.classification === 'REQUIRED' ? 'pageHeading' : 'sectionHeading',
      componentRole: 'page-title',
      level: 1,
      isDecorativeOnly: false,
      pageRoute: page.route,
      rationale: `Page '${page.name}' (${page.route}) uses a semantic <h1> by architectural convention independent of visual scale.`,
    });
  }

  return { pageAware: true, mappings };
}
