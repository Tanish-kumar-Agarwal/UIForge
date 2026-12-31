import type {
  FontCapabilityProfile,
  FontSelectionEntry,
  HeadingHierarchyMapping,
  ReadingMeasureRule,
  TypographyScaleStep,
  TypographyValidationIssue,
  TypographyValidationResult,
  WeightMappingEntry,
} from '@uiforge/contracts';
import { isComplexOrNoTrackingScript } from './catalogue.js';
import type { ExtractedTypographyConstraints } from './selectors.js';

export interface ValidateTypographySystemInput {
  constraints: ExtractedTypographyConstraints;
  fontSelections: ReadonlyArray<FontSelectionEntry>;
  fontCapabilities: ReadonlyArray<FontCapabilityProfile>;
  weightMappings: ReadonlyArray<WeightMappingEntry>;
  scaleSteps: ReadonlyArray<TypographyScaleStep>;
  readingMeasures: ReadonlyArray<ReadingMeasureRule>;
  headingMappings: ReadonlyArray<HeadingHierarchyMapping>;
  decisionBlockingReasons?: ReadonlyArray<string>;
  brownfieldConflicts?: ReadonlyArray<string>;
  requireSingleFamily?: boolean;
}

/**
 * Zero-trust semantic validator covering all seven Phase 09.2 mandatory targets.
 * Collects ALL violations in one pass (never short-circuits after the first error).
 */
export function validateTypographySystem(
  input: ValidateTypographySystemInput,
): TypographyValidationResult {
  const issues: TypographyValidationIssue[] = [];
  const add = (issue: TypographyValidationIssue) => issues.push(issue);

  for (const reason of input.decisionBlockingReasons ?? []) {
    add({
      code: 'DECISION_GATE_BLOCKED',
      severity: 'ERROR',
      target: 'decisionGate',
      message: reason,
      remediation:
        'Resolve upstream DDR integrity, conflict, approval, and unverified mandatory constraint blockers.',
    });
  }

  for (const contradiction of input.constraints.contradictions) {
    add({
      code: 'CONTRADICTORY_TYPOGRAPHY',
      severity: 'ERROR',
      target: 'constraints',
      message: contradiction,
      remediation:
        'Resolve contradictory typography instructions before generating implementation-ready tokens.',
    });
  }

  for (const bf of input.brownfieldConflicts ?? []) {
    add({
      code: 'BROWNFIELD_FONT_CONFLICT',
      severity: 'ERROR',
      target: 'brownfieldPreservation',
      message: bf,
      remediation: 'Preserve existing brownfield fonts or obtain explicit redesign authorization.',
    });
  }

  const capById = new Map<string, FontCapabilityProfile>();
  for (const cap of input.fontCapabilities) {
    capById.set(cap.catalogueId, cap);

    // Variable axis sanity check (min <= max, finite)
    for (const axis of cap.variableAxes) {
      if (!Number.isFinite(axis.min) || !Number.isFinite(axis.max) || axis.min > axis.max) {
        add({
          code: 'INVALID_VARIABLE_AXIS',
          severity: 'ERROR',
          target: `fontCapabilities.${cap.catalogueId}.${axis.tag}`,
          message: `Variable axis '${axis.tag}' on '${cap.familyName}' has invalid range [${axis.min}, ${axis.max}].`,
          remediation: 'Provide finite ascending axis bounds (min <= max).',
        });
      }
    }
    if (cap.isVariable && cap.variableAxes.length === 0) {
      add({
        code: 'INVALID_FONT_CAPABILITY',
        severity: 'ERROR',
        target: `fontCapabilities.${cap.catalogueId}`,
        message: `Font '${cap.familyName}' is marked isVariable=true but defines no variableAxes.`,
        remediation: 'Declare actual variableAxes or set isVariable=false.',
      });
    }
    if (cap.supportedWeights.length === 0) {
      add({
        code: 'INVALID_FONT_CAPABILITY',
        severity: 'ERROR',
        target: `fontCapabilities.${cap.catalogueId}`,
        message: `Font '${cap.familyName}' has empty supportedWeights.`,
        remediation: 'Record verified weights or mark font unavailable.',
      });
    }
  }

  // Font selections: external prohibition, missing files, unknown license, serif ban, single-family rule, script coverage
  const activeCoreIds = new Set<string>();
  for (const sel of input.fontSelections) {
    const cap = capById.get(sel.catalogueId);
    if (!cap) {
      add({
        code: 'INVALID_FONT_CAPABILITY',
        severity: 'ERROR',
        target: `fontSelections.${sel.slot}`,
        message: `Selected font '${sel.catalogueId}' has no capability profile.`,
        remediation: 'Attach a verified or unverified capability profile for every selected slot.',
      });
      continue;
    }

    if (sel.slot !== 'code' && sel.slot !== 'numeric') {
      activeCoreIds.add(sel.catalogueId);
    }

    if (sel.slot === 'code' && !cap.classification.includes('mono')) {
      add({
        code: 'INVALID_FONT_CAPABILITY',
        severity: 'WARNING',
        target: `fontSelections.${sel.slot}`,
        message: `Font '${cap.familyName}' (${cap.classification}) assigned to 'code' slot is not monospace; tabular code alignment will suffer.`,
        remediation:
          'Assign a verified monospace family or zero-download system-mono-stack to slot code.',
      });
    }

    if (cap.availabilityStatus === 'UNAVAILABLE') {
      add({
        code: 'MISSING_FONT_FILE',
        severity: 'ERROR',
        target: `fontSelections.${sel.slot}`,
        message: `Font '${cap.familyName}' for slot '${sel.slot}' is marked UNAVAILABLE (missing asset/file).`,
        remediation: 'Install/provide local font files or select an available fallback stack.',
      });
    }

    if (
      cap.licenseStatus === 'UNVERIFIED_LICENSE' ||
      cap.licenseStatus === 'COMMERCIAL_LICENSE_REQUIRED' ||
      cap.licenseStatus === 'UNKNOWN'
    ) {
      add({
        code: 'UNKNOWN_LICENSE',
        severity: 'ERROR',
        target: `fontSelections.${sel.slot}`,
        message: `Font '${cap.familyName}' for slot '${sel.slot}' has licenseStatus='${cap.licenseStatus}' and cannot be assumed freely redistributable.`,
        remediation:
          'Verify commercial/open-source licensing before approving implementation readiness.',
      });
    }

    if (
      input.constraints.externalFontsProhibited &&
      (cap.externalNetworkRequired ||
        cap.availabilityStatus === 'EXTERNAL_CDN_OPTIONAL' ||
        (input.constraints.offlineOnly &&
          cap.availabilityStatus === 'PACKAGE_OR_SELF_HOST_REQUIRED'))
    ) {
      add({
        code: 'PROHIBITED_EXTERNAL_FONT',
        severity: 'ERROR',
        target: `fontSelections.${sel.slot}`,
        message: `Font '${cap.familyName}' violates offline/no-external-fonts constraint (availability='${cap.availabilityStatus}', externalNetworkRequired=${cap.externalNetworkRequired}).`,
        remediation:
          'Use zero-download system OS font stacks or verified pre-bundled local assets.',
      });
    }

    if (input.constraints.disallowSerif && cap.classification.startsWith('serif')) {
      add({
        code: 'CONTRADICTORY_TYPOGRAPHY',
        severity: 'ERROR',
        target: `fontSelections.${sel.slot}`,
        message: `Serif font '${cap.familyName}' violates explicit prohibition on serif typography.`,
        remediation:
          'Replace serif selection with a sans-serif or monospace family matching user constraints.',
      });
    }

    // Script coverage check across primary font + fallback companions
    for (const script of input.constraints.scripts) {
      if (script === 'latin') continue;
      const coveredBySlotOrFallback =
        cap.scripts.includes(script) ||
        input.fontCapabilities.some(
          (fc) => fc.scripts.includes(script) && sel.familyStack.includes(fc.familyName),
        );
      if (!coveredBySlotOrFallback) {
        add({
          code: 'MISSING_SCRIPT_COVERAGE',
          severity: input.constraints.offlineOnly ? 'WARNING' : 'ERROR',
          target: `fontSelections.${sel.slot}`,
          message: `Slot '${sel.slot}' (${cap.familyName}) and its fallback stack do not verify coverage for script '${script}'.`,
          remediation: `Include a script-capable font (e.g. Noto Sans companion for '${script}') in the fallback chain.`,
        });
      }
    }
  }

  if (input.constraints.requireSingleFamily && activeCoreIds.size > 1) {
    add({
      code: 'CONTRADICTORY_TYPOGRAPHY',
      severity: 'ERROR',
      target: 'pairingStrategy',
      message: `Single-family constraint violated: ${activeCoreIds.size} distinct core font families selected (${[...activeCoreIds].join(', ')}).`,
      remediation: 'Consolidate display/heading/body/control slots onto one family.',
    });
  }

  // Weight mappings: unsupported weights, synthetic styles, ultra-light body text
  for (const wm of input.weightMappings) {
    if (!wm.supportedByFont) {
      add({
        code: 'UNSUPPORTED_WEIGHT',
        severity: 'ERROR',
        target: `weightMappings.${wm.role}`,
        message: `Role '${wm.role}' requests weight ${wm.weight} / style '${wm.style}', which is not supported by font slot '${wm.fontSlot}'.`,
        remediation:
          'Select a weight/style actually supported by the assigned font capability profile.',
      });
    } else if (wm.isSyntheticRisk) {
      add({
        code: 'SYNTHETIC_STYLE_RISK',
        severity: 'WARNING',
        target: `weightMappings.${wm.role}`,
        message: `Role '${wm.role}' carries browser synthetic bold/italic risk.`,
        remediation: 'Use an authentic font face for this weight/style.',
      });
    }
    if (
      wm.weight < 300 &&
      (wm.role === 'body' || wm.role === 'secondary' || wm.role === 'control')
    ) {
      add({
        code: 'ULTRA_LIGHT_BODY_RISK',
        severity: 'ERROR',
        target: `weightMappings.${wm.role}`,
        message: `Ultra-light weight (${wm.weight}) on '${wm.role}' degrades stroke legibility and contrast perception.`,
        remediation: 'Use weight >= 400 for body, secondary, and interactive control text.',
      });
    }
  }

  // Type scale: duplicate roles, non-finite/non-positive values, reversed ladder order, fluid bounds
  const seenRoles = new Set<string>();
  const stepByRole = new Map<string, TypographyScaleStep>();
  for (const step of input.scaleSteps) {
    if (seenRoles.has(step.role)) {
      add({
        code: 'DUPLICATE_ROLE',
        severity: 'ERROR',
        target: `typeScale.${step.role}`,
        message: `Duplicate typography scale role '${step.role}'.`,
        remediation: 'Keep exactly one step definition per typography role.',
      });
    }
    seenRoles.add(step.role);
    stepByRole.set(step.role, step);

    if (!Number.isFinite(step.sizeRem) || step.sizeRem <= 0 || step.sizeRem < 0.625) {
      add({
        code: 'INVALID_SCALE_VALUE',
        severity: 'ERROR',
        target: `typeScale.${step.role}`,
        message: `Invalid font size ${step.sizeRem}rem for '${step.role}' (must be finite and >= 0.625rem / 10px floor; 0.75rem+ recommended).`,
        remediation: 'Provide a finite positive rem font size respecting readability floors.',
      });
    }

    if (step.fluid) {
      if (
        !Number.isFinite(step.fluid.minRem) ||
        !Number.isFinite(step.fluid.maxRem) ||
        step.fluid.minRem <= 0 ||
        step.fluid.minRem > step.fluid.maxRem
      ) {
        add({
          code: 'RESPONSIVE_SCALING_FAILURE',
          severity: 'ERROR',
          target: `typeScale.${step.role}.fluid`,
          message: `Fluid scaling on '${step.role}' has invalid bounds (min=${step.fluid.minRem}rem, max=${step.fluid.maxRem}rem).`,
          remediation: 'Ensure finite positive minRem <= maxRem for fluid typography scales.',
        });
      }
      if (step.fluid.maxRem / Math.max(step.fluid.minRem, 0.01) > 2.5) {
        add({
          code: 'RESPONSIVE_SCALING_FAILURE',
          severity: 'WARNING',
          target: `typeScale.${step.role}.fluid`,
          message: `Fluid scaling ratio (${(step.fluid.maxRem / step.fluid.minRem).toFixed(2)}x) on '${step.role}' risks uncontrolled growth across viewports.`,
          remediation:
            'Keep fluid min-to-max expansion moderate and check 200% zoom behavior (SC 1.4.4).',
        });
      }
    }

    // Line-height bounds
    if (!Number.isFinite(step.lineHeight) || step.lineHeight < 0.9 || step.lineHeight > 2.5) {
      add({
        code: 'INVALID_LINE_HEIGHT',
        severity: 'ERROR',
        target: `typeScale.${step.role}.lineHeight`,
        message: `Line height ${step.lineHeight} on '${step.role}' is outside readable bounds [0.9, 2.5].`,
        remediation:
          'Set unitless line-height multipliers within practical typographic bounds (1.1-1.8 typical).',
      });
    } else if (step.role === 'body' && step.lineHeight < 1.35) {
      add({
        code: 'INVALID_LINE_HEIGHT',
        severity: 'ERROR',
        target: `typeScale.${step.role}.lineHeight`,
        message: `Body line height ${step.lineHeight} is overly tight for multi-line reading.`,
        remediation:
          'Increase default body line height (1.45-1.7 typical) and ensure SC 1.4.12 1.5x user override does not clip.',
      });
    }

    // Letter spacing bounds + complex/connected script guard
    if (
      !Number.isFinite(step.letterSpacingEm) ||
      step.letterSpacingEm < -0.05 ||
      step.letterSpacingEm > 0.2
    ) {
      add({
        code: 'INVALID_LETTER_SPACING',
        severity: 'ERROR',
        target: `typeScale.${step.role}.letterSpacing`,
        message: `Letter spacing ${step.letterSpacingEm}em on '${step.role}' is extreme or non-finite (allowed [-0.05em, +0.20em]).`,
        remediation:
          'Constrain optical tracking gently (display -0.02em..0em, body 0em, uppercase labels +0.04em..+0.08em).',
      });
    }
    if (input.constraints.scripts.some(isComplexOrNoTrackingScript) && step.letterSpacingEm !== 0) {
      add({
        code: 'SCRIPT_TRACKING_VIOLATION',
        severity: 'ERROR',
        target: `typeScale.${step.role}.letterSpacing`,
        message: `Non-zero author-default letter spacing (${step.letterSpacingEm}em) on '${step.role}' can break connected/complex script shaping (${input.constraints.scripts.filter(isComplexOrNoTrackingScript).join(', ')}).`,
        remediation:
          'Set author-default letterSpacing to 0em/0rem for Arabic, Devanagari, Hebrew, Thai, and CJK scripts (does not restrict user-controlled accessibility overrides; WCAG 2.2 SC 1.4.12 exempts scripts without letter spacing).',
      });
    }
    if (step.role === 'body' && step.letterSpacingEm < -0.015) {
      add({
        code: 'INVALID_LETTER_SPACING',
        severity: 'ERROR',
        target: `typeScale.${step.role}.letterSpacing`,
        message: `Negative body tracking (${step.letterSpacingEm}em) harms continuous paragraph legibility.`,
        remediation: 'Keep body text tracking neutral (0em).',
      });
    }
  }

  // Strictly non-decreasing visual progression check across canonical ladder
  const ladder = [
    'caption',
    'label',
    'body',
    'bodyLarge',
    'subheading',
    'sectionHeading',
    'pageHeading',
    'display',
  ];
  let prevRole: string | undefined;
  let prevSize = 0;
  for (const r of ladder) {
    const step = stepByRole.get(r);
    if (!step) continue;
    if (prevRole && step.sizeRem < prevSize) {
      add({
        code: 'REVERSED_SCALE_ORDER',
        severity: 'ERROR',
        target: `typeScale.${r}`,
        message: `Reversed hierarchy: '${r}' (${step.sizeRem}rem) is smaller than preceding role '${prevRole}' (${prevSize}rem).`,
        remediation: 'Restore ascending progression across caption -> body -> headings -> display.',
      });
    }
    prevRole = r;
    prevSize = step.sizeRem;
  }

  // Reading measure validation
  for (const m of input.readingMeasures) {
    if (!Number.isFinite(m.maxWidthRem) || m.maxWidthRem < 14 || m.maxWidthRem > 80) {
      add({
        code: 'INVALID_READING_WIDTH',
        severity: 'ERROR',
        target: `readingMeasures.${m.context}`,
        message: `Reading width maxWidthRem=${m.maxWidthRem} for '${m.context}' is outside sane bounds [14rem, 80rem].`,
        remediation:
          'Use balanced max-width bounds (e.g. 36-44rem for Latin prose, 24-32rem for forms/mobile).',
      });
    } else if (m.context === 'editorial-article' && m.maxWidthRem > 52) {
      add({
        code: 'INVALID_READING_WIDTH',
        severity: 'ERROR',
        target: `readingMeasures.${m.context}`,
        message: `Editorial article width (${m.maxWidthRem}rem) risks extreme line measure (>75ch, ANTI-TYP-001).`,
        remediation: 'Constrain editorial prose measure to ~36-44rem (~45-75 Latin chars).',
      });
    }
  }

  // Semantic heading hierarchy validation
  const h1CountByPage = new Map<string, number>();
  const orderedLevels: number[] = [];
  for (const hm of input.headingMappings) {
    const isHeadingTag = /^h[1-6]$/.test(hm.semanticElement);
    if (hm.isDecorativeOnly && isHeadingTag) {
      add({
        code: 'DECORATIVE_HEADING_MISUSE',
        severity: 'ERROR',
        target: `headingHierarchy.${hm.scope}`,
        message: `Decorative element '${hm.scope}' incorrectly uses semantic heading tag <${hm.semanticElement}>.`,
        remediation: 'Use <span> or <p> for decorative labels/eyebrows/KPIs.',
      });
    }
    if (hm.componentRole === 'kpi-value' && isHeadingTag) {
      add({
        code: 'DECORATIVE_HEADING_MISUSE',
        severity: 'ERROR',
        target: `headingHierarchy.${hm.scope}`,
        message: `KPI numeric value '${hm.scope}' incorrectly uses <${hm.semanticElement}> for visual size.`,
        remediation: 'Use <p> or <span> styled with visual display scale instead of heading tags.',
      });
    }
    if (hm.pageRoute && hm.semanticElement === 'h1') {
      h1CountByPage.set(hm.pageRoute, (h1CountByPage.get(hm.pageRoute) ?? 0) + 1);
    }
    if (isHeadingTag) {
      const parsedLevel = Number.parseInt(hm.semanticElement.slice(1), 10);
      if (hm.level !== undefined && hm.level !== parsedLevel) {
        add({
          code: 'INVALID_HEADING_HIERARCHY',
          severity: 'ERROR',
          target: `headingHierarchy.${hm.scope}`,
          message: `Heading '${hm.scope}' declares level=${hm.level} contradicting tag <${hm.semanticElement}>.`,
          remediation: 'Ensure level matches the HTML heading tag number.',
        });
      }
      if (!hm.pageRoute && hm.scope.startsWith('global-')) {
        orderedLevels.push(parsedLevel);
      }
    }
  }
  for (const [route, count] of h1CountByPage.entries()) {
    if (count > 1) {
      add({
        code: 'INVALID_HEADING_HIERARCHY',
        severity: 'WARNING',
        target: `headingHierarchy.page:${route}`,
        message: `Page '${route}' declares ${count} <h1> elements; violates single-<h1> architectural convention (WCAG 2.2 SC 1.3.1/SC 2.4.6 do NOT universally prohibit multiple <h1> elements when each describes its section).`,
        remediation:
          'Prefer one primary <h1> per page for screen-reader outline clarity unless distinct top-level regions justify multiple.',
      });
    }
  }
  for (let i = 1; i < orderedLevels.length; i++) {
    const prev = orderedLevels[i - 1]!;
    const curr = orderedLevels[i]!;
    if (curr > prev + 1) {
      add({
        code: 'INVALID_HEADING_HIERARCHY',
        severity: 'ERROR',
        target: 'headingHierarchy',
        message: `Skipped semantic heading level in global outline: <h${prev}> jumps directly to <h${curr}>.`,
        remediation:
          'Maintain sequential heading nesting (h1 -> h2 -> h3) without skipping levels.',
      });
    }
  }

  const errorCount = issues.filter((i) => i.severity === 'ERROR').length;
  const warningCount = issues.filter((i) => i.severity === 'WARNING').length;
  const infoCount = issues.filter((i) => i.severity === 'INFO').length;

  return {
    valid: errorCount === 0,
    errorCount,
    warningCount,
    infoCount,
    issues,
  };
}
