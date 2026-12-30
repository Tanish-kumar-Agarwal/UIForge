import {
  DesignTokenArchitectureSchema,
  ErrorCategory,
  ErrorCode,
  UIForgeError,
  type BrownfieldTokenMapping,
  type ContrastPairCheck,
  type DesignDecisionRecord,
  type DesignTokenArchitecture,
  type DtcgTokenType,
  type MotionTokenSystem,
  type ProjectAnalysisResult,
  type ResponsiveTokenSystem,
  type ThemeDefinition,
  type TokenDefinition,
  type TokenSemanticRole,
  type TokenValue,
} from '@uiforge/contracts';
import { assertDecisionEligible, evaluateDecisionEligibility } from './decision-gate.js';
import type { BuildTokenArchitectureOptions, ExistingTokenEntry } from './types.js';
import {
  buildTokenId,
  dedupeStrings,
  deepFreeze,
  extractAliasTarget,
  inferTypeFromRawValue,
  normalizeCssVarName,
  sha256,
} from './utils.js';
import { validateTokenSystem } from './validator.js';

interface DirectionProfileDefaults {
  label: string;
  radiusSm: string;
  radiusMd: string;
  radiusLg: string;
  borderWidthDefault: string;
  spaceSm: string;
  spaceMd: string;
  spaceLg: string;
  fontDisplay: string[];
  fontBody: string[];
  fontMono: string[];
  lineHeightDisplay: number;
  lineHeightBody: number;
  rowHeightCompact: string;
  rowHeightDefault: string;
  rowHeightComfortable: string;
  durationFast: string;
  durationStandard: string;
  durationSlow: string;
  shadowCard: { color: string; offsetX: string; offsetY: string; blur: string; spread: string };
  measureMax: string;
}

function selectDirectionDefaults(
  selectedDirectionIds: ReadonlyArray<string>,
): DirectionProfileDefaults {
  const primary = selectedDirectionIds[0] ?? 'VDIR-SWISS';
  const secondary = selectedDirectionIds[1];

  let base: DirectionProfileDefaults;
  if (primary === 'VDIR-DATA-DENSE' || primary === 'VDIR-TECHNICAL') {
    base = {
      label: `${primary} compact precision seed`,
      radiusSm: '2px',
      radiusMd: '4px',
      radiusLg: '6px',
      borderWidthDefault: '1px',
      spaceSm: '4px',
      spaceMd: '12px',
      spaceLg: '20px',
      fontDisplay: ['system-ui', 'sans-serif'],
      fontBody: ['system-ui', 'sans-serif'],
      fontMono: ['ui-monospace', 'SFMono-Regular', 'monospace'],
      lineHeightDisplay: 1.2,
      lineHeightBody: 1.45,
      rowHeightCompact: '32px',
      rowHeightDefault: '36px',
      rowHeightComfortable: '44px',
      durationFast: '100ms',
      durationStandard: '150ms',
      durationSlow: '200ms',
      shadowCard: {
        color: '#0b122014',
        offsetX: '0px',
        offsetY: '1px',
        blur: '2px',
        spread: '0px',
      },
      measureMax: '38rem',
    };
  } else if (primary === 'VDIR-EDITORIAL' || primary === 'VDIR-LUXURY') {
    base = {
      label: `${primary} narrative rhythm seed`,
      radiusSm: '0px',
      radiusMd: '2px',
      radiusLg: '4px',
      borderWidthDefault: '1px',
      spaceSm: '8px',
      spaceMd: '20px',
      spaceLg: '40px',
      fontDisplay: ['Georgia', 'serif'],
      fontBody: ['system-ui', 'sans-serif'],
      fontMono: ['ui-monospace', 'monospace'],
      lineHeightDisplay: 1.15,
      lineHeightBody: 1.65,
      rowHeightCompact: '40px',
      rowHeightDefault: '48px',
      rowHeightComfortable: '56px',
      durationFast: '160ms',
      durationStandard: '240ms',
      durationSlow: '320ms',
      shadowCard: {
        color: '#0b12200d',
        offsetX: '0px',
        offsetY: '2px',
        blur: '8px',
        spread: '0px',
      },
      measureMax: '41rem',
    };
  } else if (
    primary === 'VDIR-BRUTALIST' ||
    primary === 'VDIR-INDUSTRIAL' ||
    primary === 'VDIR-SWISS'
  ) {
    base = {
      label: `${primary} rectilinear hairline seed`,
      radiusSm: '0px',
      radiusMd: '0px',
      radiusLg: '0px',
      borderWidthDefault: primary === 'VDIR-BRUTALIST' ? '2px' : '1px',
      spaceSm: '8px',
      spaceMd: '16px',
      spaceLg: '32px',
      fontDisplay: ['system-ui', 'sans-serif'],
      fontBody: ['system-ui', 'sans-serif'],
      fontMono: ['ui-monospace', 'monospace'],
      lineHeightDisplay: 1.18,
      lineHeightBody: 1.5,
      rowHeightCompact: '36px',
      rowHeightDefault: '44px',
      rowHeightComfortable: '52px',
      durationFast: '80ms',
      durationStandard: '120ms',
      durationSlow: '180ms',
      shadowCard: {
        color: '#00000000',
        offsetX: '0px',
        offsetY: '0px',
        blur: '0px',
        spread: '0px',
      },
      measureMax: '39rem',
    };
  } else if (primary === 'VDIR-CONSUMER-FRIENDLY' || primary === 'VDIR-PLAYFUL') {
    base = {
      label: `${primary} approachable rounded seed`,
      radiusSm: '6px',
      radiusMd: '12px',
      radiusLg: '16px',
      borderWidthDefault: '1px',
      spaceSm: '8px',
      spaceMd: '16px',
      spaceLg: '28px',
      fontDisplay: ['system-ui', 'sans-serif'],
      fontBody: ['system-ui', 'sans-serif'],
      fontMono: ['ui-monospace', 'monospace'],
      lineHeightDisplay: 1.22,
      lineHeightBody: 1.55,
      rowHeightCompact: '40px',
      rowHeightDefault: '44px',
      rowHeightComfortable: '52px',
      durationFast: '120ms',
      durationStandard: '200ms',
      durationSlow: '280ms',
      shadowCard: {
        color: '#0b12201a',
        offsetX: '0px',
        offsetY: '4px',
        blur: '12px',
        spread: '-2px',
      },
      measureMax: '37rem',
    };
  } else {
    base = {
      label: `${primary} balanced neutral seed`,
      radiusSm: '4px',
      radiusMd: '8px',
      radiusLg: '12px',
      borderWidthDefault: '1px',
      spaceSm: '8px',
      spaceMd: '16px',
      spaceLg: '24px',
      fontDisplay: ['system-ui', 'sans-serif'],
      fontBody: ['system-ui', 'sans-serif'],
      fontMono: ['ui-monospace', 'monospace'],
      lineHeightDisplay: 1.2,
      lineHeightBody: 1.5,
      rowHeightCompact: '36px',
      rowHeightDefault: '44px',
      rowHeightComfortable: '52px',
      durationFast: '120ms',
      durationStandard: '180ms',
      durationSlow: '260ms',
      shadowCard: {
        color: '#0b122014',
        offsetX: '0px',
        offsetY: '2px',
        blur: '6px',
        spread: '0px',
      },
      measureMax: '40rem',
    };
  }

  // Hybrid adaptation: reflect secondary direction structural traits without overwriting primary identity
  if (secondary) {
    base = {
      ...base,
      label: `${primary} + ${secondary} hybrid architectural seed`,
    };
    if (secondary === 'VDIR-EDITORIAL' && primary !== 'VDIR-EDITORIAL') {
      base.fontDisplay = ['Georgia', 'serif'];
      base.lineHeightBody = Math.max(base.lineHeightBody, 1.55);
    } else if (secondary === 'VDIR-SWISS' || secondary === 'VDIR-INDUSTRIAL') {
      base.radiusSm = '0px';
      base.borderWidthDefault = '1px';
    } else if (secondary === 'VDIR-DATA-DENSE') {
      base.rowHeightCompact = '32px';
    }
  }

  return base;
}

function makeTok(params: {
  path: string;
  tier: 'primitive' | 'semantic' | 'component';
  category: 'primitive' | 'semantic' | 'component' | 'motion';
  $type: DtcgTokenType;
  $value: TokenValue;
  $description: string;
  origin?: TokenDefinition['origin'];
  evidenceIds?: string[];
  semanticRole?: TokenSemanticRole;
  componentMeta?: TokenDefinition['componentMeta'];
}): TokenDefinition {
  return {
    id: buildTokenId(params.category, params.path),
    path: params.path,
    tier: params.tier,
    category: params.category,
    $type: params.$type,
    $value: params.$value,
    $description: params.$description,
    origin: params.origin ?? 'ARCHITECTURE_SEED',
    evidenceIds: params.evidenceIds ?? [],
    ...(params.semanticRole ? { semanticRole: params.semanticRole } : {}),
    ...(params.componentMeta ? { componentMeta: params.componentMeta } : {}),
  };
}

function buildRepresentativePrimitives(d: DirectionProfileDefaults): TokenDefinition[] {
  return [
    makeTok({
      path: 'primitive.color.neutral.0',
      tier: 'primitive',
      category: 'primitive',
      $type: 'color',
      $value: '#ffffff',
      $description: 'Representative pure light neutral stop (non-final architecture seed).',
      evidenceIds: ['EVID-TOK-001'],
    }),
    makeTok({
      path: 'primitive.color.neutral.50',
      tier: 'primitive',
      category: 'primitive',
      $type: 'color',
      $value: '#f8fafc',
      $description: 'Representative light canvas neutral stop.',
      evidenceIds: ['EVID-TOK-001'],
    }),
    makeTok({
      path: 'primitive.color.neutral.200',
      tier: 'primitive',
      category: 'primitive',
      $type: 'color',
      $value: '#e2e8f0',
      $description: 'Representative subtle divider neutral stop.',
    }),
    makeTok({
      path: 'primitive.color.neutral.300',
      tier: 'primitive',
      category: 'primitive',
      $type: 'color',
      $value: '#cbd5e1',
      $description: 'Representative muted text neutral stop on dark surfaces.',
    }),
    makeTok({
      path: 'primitive.color.neutral.400',
      tier: 'primitive',
      category: 'primitive',
      $type: 'color',
      $value: '#94a3b8',
      $description: 'Representative strong border stop on dark surfaces (>= 3:1 contrast).',
      evidenceIds: ['EVID-A11Y-002'],
    }),
    makeTok({
      path: 'primitive.color.neutral.500',
      tier: 'primitive',
      category: 'primitive',
      $type: 'color',
      $value: '#64748b',
      $description: 'Representative strong border stop on light surfaces (>= 3:1 contrast).',
      evidenceIds: ['EVID-A11Y-002'],
    }),
    makeTok({
      path: 'primitive.color.neutral.600',
      tier: 'primitive',
      category: 'primitive',
      $type: 'color',
      $value: '#475569',
      $description: 'Representative secondary text stop on light surfaces (>= 4.5:1 contrast).',
      evidenceIds: ['EVID-A11Y-001'],
    }),
    makeTok({
      path: 'primitive.color.neutral.900',
      tier: 'primitive',
      category: 'primitive',
      $type: 'color',
      $value: '#0f172a',
      $description: 'Representative elevated dark surface neutral stop.',
    }),
    makeTok({
      path: 'primitive.color.neutral.950',
      tier: 'primitive',
      category: 'primitive',
      $type: 'color',
      $value: '#0b1220',
      $description: 'Representative deep neutral ink / dark canvas stop.',
      evidenceIds: ['EVID-A11Y-001'],
    }),
    makeTok({
      path: 'primitive.color.accent.300',
      tier: 'primitive',
      category: 'primitive',
      $type: 'color',
      $value: '#93c5fd',
      $description: 'Representative high-legibility dark-mode accent placeholder.',
      evidenceIds: ['EVID-A11Y-001'],
    }),
    makeTok({
      path: 'primitive.color.accent.600',
      tier: 'primitive',
      category: 'primitive',
      $type: 'color',
      $value: '#1d4ed8',
      $description: 'Representative light-mode action accent placeholder (>= 4.5:1 with white).',
      evidenceIds: ['EVID-A11Y-001'],
    }),
    makeTok({
      path: 'primitive.color.accent.700',
      tier: 'primitive',
      category: 'primitive',
      $type: 'color',
      $value: '#1e40af',
      $description: 'Representative hover/active accent placeholder.',
    }),
    makeTok({
      path: 'primitive.color.danger.700',
      tier: 'primitive',
      category: 'primitive',
      $type: 'color',
      $value: '#b91c1c',
      $description: 'Representative light-mode error status placeholder.',
    }),
    makeTok({
      path: 'primitive.color.danger.300',
      tier: 'primitive',
      category: 'primitive',
      $type: 'color',
      $value: '#fca5a5',
      $description: 'Representative dark-mode error status placeholder.',
    }),
    // Typography
    makeTok({
      path: 'primitive.font.family.display',
      tier: 'primitive',
      category: 'primitive',
      $type: 'fontFamily',
      $value: d.fontDisplay,
      $description: `Display font family slot (${d.label}).`,
    }),
    makeTok({
      path: 'primitive.font.family.body',
      tier: 'primitive',
      category: 'primitive',
      $type: 'fontFamily',
      $value: d.fontBody,
      $description: 'Body font family slot.',
    }),
    makeTok({
      path: 'primitive.font.family.mono',
      tier: 'primitive',
      category: 'primitive',
      $type: 'fontFamily',
      $value: d.fontMono,
      $description: 'Monospace/tabular numeral font family slot.',
      evidenceIds: ['EVID-DOM-001'],
    }),
    makeTok({
      path: 'primitive.font.size.sm',
      tier: 'primitive',
      category: 'primitive',
      $type: 'dimension',
      $value: '0.875rem',
      $description: 'Small body/metadata type size primitive.',
    }),
    makeTok({
      path: 'primitive.font.size.base',
      tier: 'primitive',
      category: 'primitive',
      $type: 'dimension',
      $value: '1rem',
      $description: 'Base body text size primitive.',
    }),
    makeTok({
      path: 'primitive.font.size.lg',
      tier: 'primitive',
      category: 'primitive',
      $type: 'dimension',
      $value: '1.25rem',
      $description: 'Section heading size primitive.',
    }),
    makeTok({
      path: 'primitive.font.weight.regular',
      tier: 'primitive',
      category: 'primitive',
      $type: 'fontWeight',
      $value: 400,
      $description: 'Regular body weight primitive.',
    }),
    makeTok({
      path: 'primitive.font.weight.semibold',
      tier: 'primitive',
      category: 'primitive',
      $type: 'fontWeight',
      $value: 600,
      $description: 'Semibold emphasis weight primitive.',
    }),
    makeTok({
      path: 'primitive.font.leading.display',
      tier: 'primitive',
      category: 'primitive',
      $type: 'number',
      $value: d.lineHeightDisplay,
      $description: 'Compact display line-height multiplier.',
      evidenceIds: ['EVID-TYP-002'],
    }),
    makeTok({
      path: 'primitive.font.leading.body',
      tier: 'primitive',
      category: 'primitive',
      $type: 'number',
      $value: d.lineHeightBody,
      $description: 'Body copy line-height multiplier.',
      evidenceIds: ['EVID-TYP-002'],
    }),
    // Spacing & Sizing
    makeTok({
      path: 'primitive.space.sm',
      tier: 'primitive',
      category: 'primitive',
      $type: 'dimension',
      $value: d.spaceSm,
      $description: `Compact spatial step (${d.label}).`,
      evidenceIds: ['EVID-SYS-001'],
    }),
    makeTok({
      path: 'primitive.space.md',
      tier: 'primitive',
      category: 'primitive',
      $type: 'dimension',
      $value: d.spaceMd,
      $description: 'Base component padding/gap step.',
      evidenceIds: ['EVID-SYS-001'],
    }),
    makeTok({
      path: 'primitive.space.lg',
      tier: 'primitive',
      category: 'primitive',
      $type: 'dimension',
      $value: d.spaceLg,
      $description: 'Section rhythm spacing step.',
    }),
    makeTok({
      path: 'primitive.size.touch-min',
      tier: 'primitive',
      category: 'primitive',
      $type: 'dimension',
      $value: '24px',
      $description: 'WCAG 2.2 SC 2.5.8 minimum pointer target floor.',
      evidenceIds: ['EVID-A11Y-003'],
    }),
    makeTok({
      path: 'primitive.size.row-compact',
      tier: 'primitive',
      category: 'primitive',
      $type: 'dimension',
      $value: d.rowHeightCompact,
      $description: 'Compact interactive row height.',
      evidenceIds: ['EVID-DOM-001'],
    }),
    makeTok({
      path: 'primitive.size.row-default',
      tier: 'primitive',
      category: 'primitive',
      $type: 'dimension',
      $value: d.rowHeightDefault,
      $description: 'Default interactive control height.',
      evidenceIds: ['EVID-SYS-003'],
    }),
    makeTok({
      path: 'primitive.size.row-comfortable',
      tier: 'primitive',
      category: 'primitive',
      $type: 'dimension',
      $value: d.rowHeightComfortable,
      $description: 'Comfortable touch-first control height.',
      evidenceIds: ['EVID-SYS-003'],
    }),
    makeTok({
      path: 'primitive.size.measure-prose',
      tier: 'primitive',
      category: 'primitive',
      $type: 'dimension',
      $value: d.measureMax,
      $description:
        'Portable DTCG 2025.10 reading measure cap in rem (approximates 45-75ch optical measure per EVID-TYP-001; exact ch varies by typeface x-width).',
      evidenceIds: ['EVID-TYP-001'],
    }),
    // Border widths, Radii, Elevation, Opacity, Z-Index
    makeTok({
      path: 'primitive.border.width.default',
      tier: 'primitive',
      category: 'primitive',
      $type: 'dimension',
      $value: d.borderWidthDefault,
      $description: `Default border thickness (${d.label}).`,
    }),
    makeTok({
      path: 'primitive.border.width.focus',
      tier: 'primitive',
      category: 'primitive',
      $type: 'dimension',
      $value: '2px',
      $description: 'Focus indicator perimeter width (SC 2.4.13 enhanced guidance).',
      evidenceIds: ['EVID-A11Y-004'],
    }),
    makeTok({
      path: 'primitive.radius.sm',
      tier: 'primitive',
      category: 'primitive',
      $type: 'dimension',
      $value: d.radiusSm,
      $description: 'Small corner radius primitive.',
    }),
    makeTok({
      path: 'primitive.radius.md',
      tier: 'primitive',
      category: 'primitive',
      $type: 'dimension',
      $value: d.radiusMd,
      $description: 'Medium corner radius primitive.',
    }),
    makeTok({
      path: 'primitive.radius.lg',
      tier: 'primitive',
      category: 'primitive',
      $type: 'dimension',
      $value: d.radiusLg,
      $description: 'Large corner radius primitive.',
    }),
    makeTok({
      path: 'primitive.elevation.card',
      tier: 'primitive',
      category: 'primitive',
      $type: 'shadow',
      $value: d.shadowCard,
      $description: `Base surface shadow primitive (${d.label}).`,
    }),
    makeTok({
      path: 'primitive.opacity.disabled',
      tier: 'primitive',
      category: 'primitive',
      $type: 'number',
      $value: 0.5,
      $description: 'Disabled interactive opacity primitive.',
    }),
    makeTok({
      path: 'primitive.z-index.overlay',
      tier: 'primitive',
      category: 'primitive',
      $type: 'number',
      $value: 50,
      $description: 'Modal/overlay stacking context primitive.',
    }),
  ];
}

function buildRepresentativeSemantics(basePolarity: 'light' | 'dark'): TokenDefinition[] {
  const isDarkBase = basePolarity === 'dark';
  return [
    makeTok({
      path: 'semantic.surface.canvas',
      tier: 'semantic',
      category: 'semantic',
      $type: 'color',
      $value: isDarkBase ? '{primitive.color.neutral.950}' : '{primitive.color.neutral.50}',
      $description: 'Primary page canvas surface.',
      semanticRole: 'surface',
      evidenceIds: ['EVID-TOK-001'],
    }),
    makeTok({
      path: 'semantic.surface.card',
      tier: 'semantic',
      category: 'semantic',
      $type: 'color',
      $value: isDarkBase ? '{primitive.color.neutral.900}' : '{primitive.color.neutral.0}',
      $description: 'Raised card or panel container surface.',
      semanticRole: 'surface',
    }),
    makeTok({
      path: 'semantic.foreground.primary',
      tier: 'semantic',
      category: 'semantic',
      $type: 'color',
      $value: isDarkBase ? '{primitive.color.neutral.50}' : '{primitive.color.neutral.950}',
      $description: 'Primary reading text color.',
      semanticRole: 'foreground',
      evidenceIds: ['EVID-A11Y-001'],
    }),
    makeTok({
      path: 'semantic.foreground.secondary',
      tier: 'semantic',
      category: 'semantic',
      $type: 'color',
      $value: isDarkBase ? '{primitive.color.neutral.300}' : '{primitive.color.neutral.600}',
      $description: 'Supporting descriptive text color.',
      semanticRole: 'foreground',
      evidenceIds: ['EVID-A11Y-001'],
    }),
    makeTok({
      path: 'semantic.foreground.on-action',
      tier: 'semantic',
      category: 'semantic',
      $type: 'color',
      $value: isDarkBase ? '{primitive.color.neutral.950}' : '{primitive.color.neutral.0}',
      $description: 'Foreground text/icon rendered over primary action fills.',
      semanticRole: 'foreground',
      evidenceIds: ['EVID-A11Y-001'],
    }),
    makeTok({
      path: 'semantic.action.primary',
      tier: 'semantic',
      category: 'semantic',
      $type: 'color',
      $value: isDarkBase ? '{primitive.color.accent.300}' : '{primitive.color.accent.600}',
      $description: 'Primary interactive action fill.',
      semanticRole: 'action',
    }),
    makeTok({
      path: 'semantic.action.primary-hover',
      tier: 'semantic',
      category: 'semantic',
      $type: 'color',
      $value: isDarkBase ? '{primitive.color.accent.300}' : '{primitive.color.accent.700}',
      $description: 'Primary action hover fill.',
      semanticRole: 'interactive',
    }),
    makeTok({
      path: 'semantic.border.subtle',
      tier: 'semantic',
      category: 'semantic',
      $type: 'color',
      $value: isDarkBase ? '{primitive.color.neutral.400}' : '{primitive.color.neutral.200}',
      $description: 'Decorative hairline divider color.',
      semanticRole: 'border',
    }),
    makeTok({
      path: 'semantic.border.strong',
      tier: 'semantic',
      category: 'semantic',
      $type: 'color',
      $value: isDarkBase ? '{primitive.color.neutral.400}' : '{primitive.color.neutral.500}',
      $description: 'Interactive control boundary color (>= 3:1 SC 1.4.11).',
      semanticRole: 'border',
      evidenceIds: ['EVID-A11Y-002'],
    }),
    makeTok({
      path: 'semantic.focus.ring',
      tier: 'semantic',
      category: 'semantic',
      $type: 'color',
      $value: isDarkBase ? '{primitive.color.accent.300}' : '{primitive.color.accent.600}',
      $description: 'Visible keyboard focus ring color.',
      semanticRole: 'focus',
      evidenceIds: ['EVID-A11Y-004'],
    }),
    makeTok({
      path: 'semantic.status.error',
      tier: 'semantic',
      category: 'semantic',
      $type: 'color',
      $value: isDarkBase ? '{primitive.color.danger.300}' : '{primitive.color.danger.700}',
      $description: 'Error/destructive semantic status color.',
      semanticRole: 'status',
      evidenceIds: ['EVID-SYS-004'],
    }),
    makeTok({
      path: 'semantic.border.control',
      tier: 'semantic',
      category: 'semantic',
      $type: 'border',
      $value: {
        color: '{semantic.border.strong}',
        width: '{primitive.border.width.default}',
        style: 'solid',
      },
      $description: 'Composite border contract for interactive controls.',
      semanticRole: 'border',
    }),
    makeTok({
      path: 'semantic.spacing.control-inline',
      tier: 'semantic',
      category: 'semantic',
      $type: 'dimension',
      $value: '{primitive.space.md}',
      $description: 'Default horizontal padding inside interactive controls.',
      semanticRole: 'spacing',
    }),
    makeTok({
      path: 'semantic.spacing.control-block',
      tier: 'semantic',
      category: 'semantic',
      $type: 'dimension',
      $value: '{primitive.space.sm}',
      $description: 'Default vertical padding inside interactive controls.',
      semanticRole: 'spacing',
    }),
    makeTok({
      path: 'semantic.spacing.section-gap',
      tier: 'semantic',
      category: 'semantic',
      $type: 'dimension',
      $value: '{primitive.space.lg}',
      $description: 'Default vertical spacing between layout sections.',
      semanticRole: 'layout',
    }),
    makeTok({
      path: 'semantic.sizing.control-height',
      tier: 'semantic',
      category: 'semantic',
      $type: 'dimension',
      $value: '{primitive.size.row-default}',
      $description: 'Default semantic height for interactive rows and buttons.',
      semanticRole: 'sizing',
    }),
    makeTok({
      path: 'semantic.sizing.measure',
      tier: 'semantic',
      category: 'semantic',
      $type: 'dimension',
      $value: '{primitive.size.measure-prose}',
      $description: 'Maximum reading line width.',
      semanticRole: 'layout',
      evidenceIds: ['EVID-TYP-001'],
    }),
    makeTok({
      path: 'semantic.radius.control',
      tier: 'semantic',
      category: 'semantic',
      $type: 'dimension',
      $value: '{primitive.radius.md}',
      $description: 'Default corner radius for buttons and inputs.',
      semanticRole: 'radius',
    }),
    makeTok({
      path: 'semantic.elevation.card',
      tier: 'semantic',
      category: 'semantic',
      $type: 'shadow',
      $value: '{primitive.elevation.card}',
      $description: 'Card surface elevation.',
      semanticRole: 'elevation',
    }),
    makeTok({
      path: 'semantic.typography.body-family',
      tier: 'semantic',
      category: 'semantic',
      $type: 'fontFamily',
      $value: '{primitive.font.family.body}',
      $description: 'Body prose font family role.',
      semanticRole: 'typography',
    }),
    makeTok({
      path: 'semantic.typography.body-size',
      tier: 'semantic',
      category: 'semantic',
      $type: 'dimension',
      $value: '{primitive.font.size.base}',
      $description: 'Body prose font size role.',
      semanticRole: 'typography',
    }),
    makeTok({
      path: 'semantic.typography.body-leading',
      tier: 'semantic',
      category: 'semantic',
      $type: 'number',
      $value: '{primitive.font.leading.body}',
      $description: 'Body prose line-height role.',
      semanticRole: 'typography',
    }),
    makeTok({
      path: 'semantic.opacity.disabled',
      tier: 'semantic',
      category: 'semantic',
      $type: 'number',
      $value: '{primitive.opacity.disabled}',
      $description: 'Disabled component opacity role.',
      semanticRole: 'opacity',
    }),
  ];
}

function buildRepresentativeComponents(): TokenDefinition[] {
  return [
    makeTok({
      path: 'component.button.primary.background',
      tier: 'component',
      category: 'component',
      $type: 'color',
      $value: '{semantic.action.primary}',
      $description: 'Primary button container fill.',
      componentMeta: {
        component: 'button',
        anatomy: 'container',
        variant: 'primary',
        state: 'default',
      },
      evidenceIds: ['EVID-TOK-001'],
    }),
    makeTok({
      path: 'component.button.primary.background-hover',
      tier: 'component',
      category: 'component',
      $type: 'color',
      $value: '{semantic.action.primary-hover}',
      $description: 'Primary button container hover fill.',
      componentMeta: {
        component: 'button',
        anatomy: 'container',
        variant: 'primary',
        state: 'hover',
      },
    }),
    makeTok({
      path: 'component.button.primary.label',
      tier: 'component',
      category: 'component',
      $type: 'color',
      $value: '{semantic.foreground.on-action}',
      $description: 'Primary button foreground label.',
      componentMeta: {
        component: 'button',
        anatomy: 'label',
        variant: 'primary',
        state: 'default',
      },
    }),
    makeTok({
      path: 'component.button.md.height',
      tier: 'component',
      category: 'component',
      $type: 'dimension',
      $value: '{semantic.sizing.control-height}',
      $description: 'Medium button height aligned with density mode.',
      componentMeta: { component: 'button', anatomy: 'container', size: 'md', state: 'default' },
    }),
    makeTok({
      path: 'component.button.md.radius',
      tier: 'component',
      category: 'component',
      $type: 'dimension',
      $value: '{semantic.radius.control}',
      $description: 'Medium button corner radius.',
      componentMeta: { component: 'button', anatomy: 'container', size: 'md', state: 'default' },
    }),
    makeTok({
      path: 'component.button.focus.ring-color',
      tier: 'component',
      category: 'component',
      $type: 'color',
      $value: '{semantic.focus.ring}',
      $description: 'Button keyboard focus indicator color.',
      componentMeta: { component: 'button', anatomy: 'indicator', state: 'focus' },
      evidenceIds: ['EVID-A11Y-004'],
    }),
    makeTok({
      path: 'component.input.default.border',
      tier: 'component',
      category: 'component',
      $type: 'border',
      $value: '{semantic.border.control}',
      $description: 'Input field boundary contract.',
      componentMeta: {
        component: 'input',
        anatomy: 'border',
        variant: 'default',
        state: 'default',
      },
      evidenceIds: ['EVID-A11Y-002'],
    }),
    makeTok({
      path: 'component.card.default.surface',
      tier: 'component',
      category: 'component',
      $type: 'color',
      $value: '{semantic.surface.card}',
      $description: 'Card container background surface.',
      componentMeta: {
        component: 'card',
        anatomy: 'container',
        variant: 'default',
        state: 'default',
      },
    }),
    makeTok({
      path: 'component.card.default.elevation',
      tier: 'component',
      category: 'component',
      $type: 'shadow',
      $value: '{semantic.elevation.card}',
      $description: 'Card container elevation shadow.',
      componentMeta: {
        component: 'card',
        anatomy: 'container',
        variant: 'default',
        state: 'default',
      },
    }),
  ];
}

function buildRepresentativeThemes(
  prohibitedThemes: ReadonlyArray<'LIGHT' | 'DARK'>,
  includeDualTheme: boolean,
): { themes: ThemeDefinition[]; basePolarity: 'light' | 'dark' } {
  const darkBanned = prohibitedThemes.includes('DARK');
  const lightBanned = prohibitedThemes.includes('LIGHT');

  if (darkBanned && lightBanned) {
    return { themes: [], basePolarity: 'light' };
  }

  if (lightBanned) {
    return {
      basePolarity: 'dark',
      themes: [
        {
          themeId: 'dark',
          label: 'Dark (only permitted polarity)',
          mode: 'dark',
          polarity: 'dark',
          isBase: true,
          description: 'Single dark theme honoring explicit prohibition on light mode.',
          overrides: {},
        },
      ],
    };
  }

  const lightTheme: ThemeDefinition = {
    themeId: 'light',
    label: 'Light',
    mode: 'light',
    polarity: 'light',
    isBase: true,
    description: 'Primary light polarity theme mapping stable semantic roles.',
    overrides: {},
  };

  if (darkBanned || !includeDualTheme) {
    return { basePolarity: 'light', themes: [lightTheme] };
  }

  const darkTheme: ThemeDefinition = {
    themeId: 'dark',
    label: 'Dark',
    mode: 'dark',
    polarity: 'dark',
    isBase: false,
    description: 'Paired dark polarity theme overriding every theme-sensitive semantic role.',
    overrides: {
      'semantic.surface.canvas': '{primitive.color.neutral.950}',
      'semantic.surface.card': '{primitive.color.neutral.900}',
      'semantic.foreground.primary': '{primitive.color.neutral.50}',
      'semantic.foreground.secondary': '{primitive.color.neutral.300}',
      'semantic.foreground.on-action': '{primitive.color.neutral.950}',
      'semantic.action.primary': '{primitive.color.accent.300}',
      'semantic.action.primary-hover': '{primitive.color.accent.300}',
      'semantic.border.subtle': '{primitive.color.neutral.400}',
      'semantic.border.strong': '{primitive.color.neutral.400}',
      'semantic.focus.ring': '{primitive.color.accent.300}',
      'semantic.status.error': '{primitive.color.danger.300}',
    },
  };

  return { basePolarity: 'light', themes: [lightTheme, darkTheme] };
}

function buildRepresentativeContrastPairs(): ContrastPairCheck[] {
  return [
    {
      pairId: 'CTR-TEXT-CANVAS',
      foregroundRef: '{semantic.foreground.primary}',
      backgroundRef: '{semantic.surface.canvas}',
      minimumRatio: 4.5,
      wcagCriterion: 'SC 1.4.3',
      purpose:
        'WCAG 2.2 AA normative SC 1.4.3 normal-text contrast (4.5:1; large text exception 3:1; inactive/decorative/picture exceptions apply at runtime).',
    },
    {
      pairId: 'CTR-TEXT-SECONDARY',
      foregroundRef: '{semantic.foreground.secondary}',
      backgroundRef: '{semantic.surface.card}',
      minimumRatio: 4.5,
      wcagCriterion: 'SC 1.4.3',
      purpose: 'WCAG 2.2 AA normative SC 1.4.3 secondary text on card surface (4.5:1 minimum).',
    },
    {
      pairId: 'CTR-ACTION-LABEL',
      foregroundRef: '{semantic.foreground.on-action}',
      backgroundRef: '{semantic.action.primary}',
      minimumRatio: 4.5,
      wcagCriterion: 'SC 1.4.3',
      purpose:
        'WCAG 2.2 AA normative SC 1.4.3 action label over primary fill (inactive controls exempt).',
    },
    {
      pairId: 'CTR-BORDER-STRONG',
      foregroundRef: '{semantic.border.strong}',
      backgroundRef: '{semantic.surface.card}',
      minimumRatio: 3,
      wcagCriterion: 'SC 1.4.11',
      purpose:
        'WCAG 2.2 AA normative SC 1.4.11 non-text UI component boundary (3:1; essential presentation & inactive controls exempt).',
    },
    {
      pairId: 'CTR-FOCUS-RING',
      foregroundRef: '{semantic.focus.ring}',
      backgroundRef: '{semantic.surface.card}',
      minimumRatio: 3,
      wcagCriterion: 'SC 2.4.13',
      purpose:
        'UIForge enhanced internal target referencing WCAG 2.2 AAA SC 2.4.13 (3:1 perimeter); normative AA floor is SC 2.4.7 Focus Visible and SC 2.4.11 Focus Not Obscured.',
    },
    {
      pairId: 'CTR-STATUS-ERROR',
      foregroundRef: '{semantic.status.error}',
      backgroundRef: '{semantic.surface.card}',
      minimumRatio: 4.5,
      wcagCriterion: 'SC 1.4.3',
      purpose: 'WCAG 2.2 AA normative SC 1.4.3 inline error text on card surface (4.5:1 minimum).',
    },
  ];
}

function buildRepresentativeResponsive(d: DirectionProfileDefaults): ResponsiveTokenSystem {
  return {
    breakpoints: [
      {
        name: 'content-split',
        minWidth: '40rem',
        rationale: 'Transitions stacked single-column prose/forms into balanced two-column flow.',
        contentDriven: true,
      },
      {
        name: 'workspace-rail',
        minWidth: '64rem',
        rationale: 'Accommodates persistent navigation rail alongside 45-75ch reading measure.',
        contentDriven: true,
      },
      {
        name: 'wide-data',
        minWidth: '90rem',
        rationale: 'Expands multi-pane analytical grids without forcing excessive line length.',
        contentDriven: true,
      },
    ],
    containers: [
      {
        name: 'card-horizontal',
        containerName: 'card',
        minInlineSize: '28rem',
        rationale:
          'Switches card layout from vertical stack to horizontal split based on slot width.',
      },
    ],
    fluidScales: [
      {
        id: buildTokenId('responsive', 'responsive.fluid.section-gap'),
        path: 'responsive.fluid.section-gap',
        min: '1rem',
        preferred: '2vw + 0.5rem',
        max: '2.5rem',
        $description: 'Fluid vertical section spacing bounded by content rhythm extremes.',
      },
    ],
    densityModes: [
      {
        mode: 'compact',
        touchTargetMin: '24px',
        description: `Compact pointer-oriented density (${d.rowHeightCompact} rows, >= 24px SC 2.5.8).`,
        overrides: {
          'semantic.sizing.control-height': '{primitive.size.row-compact}',
        },
      },
      {
        mode: 'default',
        touchTargetMin: '44px',
        description: `Balanced default density (${d.rowHeightDefault} rows).`,
        overrides: {
          'semantic.sizing.control-height': '{primitive.size.row-default}',
        },
      },
      {
        mode: 'comfortable',
        touchTargetMin: '44px',
        description: `Touch-friendly comfortable density (${d.rowHeightComfortable} rows, Apple HIG 44px).`,
        overrides: {
          'semantic.sizing.control-height': '{primitive.size.row-comfortable}',
        },
      },
    ],
    adaptations: [
      {
        scopeType: 'breakpoint',
        scopeName: 'workspace-rail',
        rationale: 'Increases section rhythm once persistent navigation rail appears.',
        overrides: {
          'semantic.spacing.section-gap': '{primitive.space.lg}',
        },
      },
    ],
  };
}

function buildRepresentativeMotion(
  d: DirectionProfileDefaults,
  zeroMotionEnforced: boolean,
): MotionTokenSystem {
  const zero = zeroMotionEnforced;
  return {
    zeroMotionEnforced: zero,
    durations: [
      makeTok({
        path: 'motion.duration.instant',
        tier: 'primitive',
        category: 'motion',
        $type: 'duration',
        $value: '0ms',
        $description: 'Immediate state change duration (mandatory under zero-motion).',
      }),
      makeTok({
        path: 'motion.duration.fast',
        tier: 'primitive',
        category: 'motion',
        $type: 'duration',
        $value: zero ? '0ms' : d.durationFast,
        $description: 'Micro-interaction hover/focus feedback duration.',
      }),
      makeTok({
        path: 'motion.duration.standard',
        tier: 'primitive',
        category: 'motion',
        $type: 'duration',
        $value: zero ? '0ms' : d.durationStandard,
        $description: 'Standard enter/exit transition duration.',
        evidenceIds: ['EVID-SYS-006'],
      }),
    ],
    easings: [
      makeTok({
        path: 'motion.easing.enter',
        tier: 'primitive',
        category: 'motion',
        $type: 'cubicBezier',
        $value: [0, 0, 0.2, 1],
        $description: 'Decelerating curve for entering elements (EVID-SYS-006 guidance).',
        evidenceIds: ['EVID-SYS-006'],
      }),
      makeTok({
        path: 'motion.easing.exit',
        tier: 'primitive',
        category: 'motion',
        $type: 'cubicBezier',
        $value: [0.4, 0, 1, 1],
        $description: 'Accelerating curve for exiting elements (EVID-SYS-006 guidance).',
        evidenceIds: ['EVID-SYS-006'],
      }),
    ],
    transitions: [
      makeTok({
        path: 'motion.transition.enter',
        tier: 'semantic',
        category: 'motion',
        $type: 'transition',
        $value: {
          duration: zero ? '{motion.duration.instant}' : '{motion.duration.standard}',
          delay: '{motion.duration.instant}',
          timingFunction: '{motion.easing.enter}',
        },
        $description: 'Semantic entrance transition recipe.',
        evidenceIds: ['EVID-SYS-006'],
      }),
      makeTok({
        path: 'motion.transition.exit',
        tier: 'semantic',
        category: 'motion',
        $type: 'transition',
        $value: {
          duration: zero ? '{motion.duration.instant}' : '{motion.duration.fast}',
          delay: '{motion.duration.instant}',
          timingFunction: '{motion.easing.exit}',
        },
        $description: 'Semantic exit transition recipe.',
        evidenceIds: ['EVID-SYS-006'],
      }),
    ],
    reducedMotionProfile: {
      mode: zero ? 'zero-motion' : 'opacity-only',
      durationCapMs: zero ? 0 : 120,
      allowedProperties: zero ? [] : ['opacity'],
      overrides: {
        'motion.transition.enter': {
          duration: '{motion.duration.instant}',
          delay: '{motion.duration.instant}',
          timingFunction: '{motion.easing.enter}',
        },
        'motion.transition.exit': {
          duration: '{motion.duration.instant}',
          delay: '{motion.duration.instant}',
          timingFunction: '{motion.easing.exit}',
        },
      },
      note: zero
        ? 'Explicit zero-motion requirement enforced across all durations and transitions.'
        : 'Respects prefers-reduced-motion: reduce by clamping transitions to instant or brief opacity fades.',
    },
    performancePolicy: {
      forbiddenAnimatedProperties: [
        'width',
        'height',
        'top',
        'left',
        'right',
        'bottom',
        'margin',
        'padding',
      ],
      preferCompositorOnly: true,
    },
  };
}

function buildBrownfieldMappings(params: {
  existingTokens: ReadonlyArray<ExistingTokenEntry>;
  allTokens: ReadonlyArray<TokenDefinition>;
  preservationRequired: boolean;
}): BrownfieldTokenMapping[] {
  const tokenMap = new Map<string, TokenDefinition>();
  const normalizedNameMap = new Map<string, TokenDefinition>();
  for (const tok of params.allTokens) {
    tokenMap.set(tok.path, tok);
    normalizedNameMap.set(normalizeCssVarName(tok.path.replaceAll('.', '-')), tok);
  }

  const mappings: BrownfieldTokenMapping[] = [];
  const seenTargetByExisting = new Map<string, string>();

  for (const entry of params.existingTokens) {
    const inferredType = entry.typeHint ?? inferTypeFromRawValue(entry.rawValue);
    const norm = normalizeCssVarName(entry.name);
    const target = entry.targetTokenPath
      ? tokenMap.get(entry.targetTokenPath)
      : normalizedNameMap.get(norm);

    if (!target) {
      mappings.push({
        existingName: entry.name,
        existingValue: entry.rawValue,
        sourceFile: entry.sourceFile,
        format: entry.format,
        ...(entry.targetTokenPath ? { targetTokenPath: entry.targetTokenPath } : {}),
        status: 'UNMAPPED_EXISTING',
        note: entry.targetTokenPath
          ? `Declared target '${entry.targetTokenPath}' does not exist in token architecture.`
          : 'No matching UIForge token path mapped; retained in brownfield inventory.',
      });
      continue;
    }

    const prevSource = seenTargetByExisting.get(target.path);
    if (prevSource && prevSource !== entry.name) {
      mappings.push({
        existingName: entry.name,
        existingValue: entry.rawValue,
        sourceFile: entry.sourceFile,
        format: entry.format,
        targetTokenPath: target.path,
        status: 'CONFLICT_NAME_COLLISION',
        note: `Normalized name collides with '${prevSource}' on target '${target.path}'.`,
      });
      continue;
    }
    seenTargetByExisting.set(target.path, entry.name);

    if (inferredType && inferredType !== target.$type) {
      mappings.push({
        existingName: entry.name,
        existingValue: entry.rawValue,
        sourceFile: entry.sourceFile,
        format: entry.format,
        targetTokenPath: target.path,
        status: 'CONFLICT_TYPE_MISMATCH',
        note: `Existing token value looks like '${inferredType}', incompatible with target '${target.path}' ($type='${target.$type}').`,
      });
      continue;
    }

    const targetIsAlias = extractAliasTarget(target.$value) !== null;
    if (
      params.preservationRequired &&
      !targetIsAlias &&
      typeof target.$value === 'string' &&
      target.$value.trim().toLowerCase() !== entry.rawValue.trim().toLowerCase()
    ) {
      mappings.push({
        existingName: entry.name,
        existingValue: entry.rawValue,
        sourceFile: entry.sourceFile,
        format: entry.format,
        targetTokenPath: target.path,
        status: 'CONFLICT_VALUE_DRIFT',
        note: `Brownfield preservation is required, yet target '${target.path}' ('${target.$value}') drifts from existing value '${entry.rawValue}'.`,
      });
      continue;
    }

    mappings.push({
      existingName: entry.name,
      existingValue: entry.rawValue,
      sourceFile: entry.sourceFile,
      format: entry.format,
      targetTokenPath: target.path,
      status:
        norm === normalizeCssVarName(target.path.replaceAll('.', '-'))
          ? 'PRESERVED'
          : 'MAPPED_WITH_ALIAS',
      note: targetIsAlias
        ? `Mapped existing token onto semantic/component alias '${target.path}'.`
        : `Preserved existing token value at '${target.path}'.`,
    });
  }

  return mappings;
}

/**
 * Builds a strict, deterministic, deeply frozen Contract 38 DesignTokenArchitecture
 * from an eligible Phase 08 DesignDecisionRecord.
 *
 * Strictly rejects tampered, stale, contradictory, NO_SELECTION_*, or conditionally
 * accepted DDRs containing unresolved mandatory constraints unless
 * `allowArchitecturalPreview: true` is explicitly passed (producing
 * `readinessStatus: 'BLOCKED_PREVIEW_ONLY'`).
 */
export function buildTokenArchitectureFromDecision(
  rawDecision: DesignDecisionRecord,
  options: BuildTokenArchitectureOptions = {},
): DesignTokenArchitecture {
  const engineVersion = options.engineVersion ?? '0.1.0';
  const eligibility = evaluateDecisionEligibility(rawDecision, options);

  if (!options.allowArchitecturalPreview) {
    assertDecisionEligible(rawDecision, eligibility);
  } else if (!eligibility.integrityValid) {
    throw new UIForgeError({
      code: ErrorCode.ERR_SECURITY_TOKEN_TAMPERED,
      category: ErrorCategory.SECURITY,
      message: `Cannot build even an architectural preview from a tampered DesignDecisionRecord: ${eligibility.blockingReasons.join('; ')}`,
    });
  }

  const decision = rawDecision;
  const zeroMotionEnforced = Boolean(eligibility.zeroMotionEnforced || options.forceZeroMotion);
  const profile = selectDirectionDefaults(decision.selectedDirectionIds);

  const includeDualTheme =
    options.includeDualTheme ??
    (eligibility.prohibitedThemeModes.length === 0 &&
      options.sourceSpecification?.visualConstraints.themeMode !== 'LIGHT');

  const themeBuild = buildRepresentativeThemes(eligibility.prohibitedThemeModes, includeDualTheme);
  const primitive = options.overrides?.primitive
    ? [...options.overrides.primitive]
    : buildRepresentativePrimitives(profile);
  const semantic = options.overrides?.semantic
    ? [...options.overrides.semantic]
    : buildRepresentativeSemantics(themeBuild.basePolarity);
  const component = options.overrides?.component
    ? [...options.overrides.component]
    : buildRepresentativeComponents();
  const themes = options.overrides?.themes ? [...options.overrides.themes] : themeBuild.themes;
  const responsive = options.overrides?.responsive
    ? structuredClone(options.overrides.responsive)
    : buildRepresentativeResponsive(profile);
  const motion = options.overrides?.motion
    ? structuredClone(options.overrides.motion)
    : buildRepresentativeMotion(profile, zeroMotionEnforced);
  const contrastPairs = options.overrides?.contrastPairs
    ? [...options.overrides.contrastPairs]
    : buildRepresentativeContrastPairs();

  const allTokens: TokenDefinition[] = [
    ...primitive,
    ...semantic,
    ...component,
    ...motion.durations,
    ...motion.easings,
    ...motion.transitions,
  ];

  const existingTokens = options.existingTokens ?? [];
  const brownfieldMappings = buildBrownfieldMappings({
    existingTokens,
    allTokens,
    preservationRequired: eligibility.brownfieldPreservationRequired,
  });

  const pa: ProjectAnalysisResult | undefined = options.projectAnalysis;
  const brownfieldDetected = Boolean(
    pa &&
    (pa.analysis.architecture.styling.hasDesignTokens ||
      pa.analysis.architecture.styling.cssVariablesCount > 0 ||
      existingTokens.length > 0),
  );
  const brownfieldInventoryComplete =
    !pa ||
    (pa.analysis.architecture.styling.cssVariablesCount === 0 &&
      !pa.analysis.architecture.styling.hasDesignTokens) ||
    existingTokens.length > 0;

  const governance = {
    maxTokensPerComponent: options.governance?.maxTokensPerComponent ?? 24,
    maxComponentToSemanticRatio: options.governance?.maxComponentToSemanticRatio ?? 3.0,
    namingConvention: 'dot-separated lowercase kebab-case segments (no "$", "{", "}", or "_")',
    tierDependencyPolicy:
      'primitive (raw) -> semantic (alias) -> component (semantic/motion alias); theme/responsive/motion act as orthogonal variation mechanisms.',
  };

  const validation = validateTokenSystem(
    {
      primitive,
      semantic,
      component,
      themes,
      responsive,
      motion,
      contrastPairs,
      brownfieldMappings,
    },
    {
      prohibitedThemeModes: eligibility.prohibitedThemeModes,
      zeroMotionEnforced,
      governance,
      decisionBlockingReasons: eligibility.eligible ? [] : eligibility.blockingReasons,
    },
  );

  const readinessStatus = !eligibility.eligible
    ? 'BLOCKED_PREVIEW_ONLY'
    : validation.valid
      ? 'IMPLEMENTATION_READY'
      : 'BLOCKED';

  const limitations: string[] = [
    'Representative architectural seed only (isConcretePalette: false); concrete brand palette and typography selection remain future roadmap phases.',
    'architectureHash is SHA-256 tamper-evidence only, not cryptographic signing or authentication; caller-supplied verifiedMandatoryRules strings are not cryptographically attested.',
    'Nominal dimension comparison assumes 1rem = 16px when validating breakpoint/fluid ordering.',
    'WCAG classification boundary: SC 1.4.3 (4.5:1 text / 3:1 large text), SC 1.4.11 (3:1 non-text), SC 2.4.7 / SC 2.4.11 (focus), and SC 2.5.8 (24x24px target size with inline/spacing exceptions) are Level AA normative criteria. SC 2.4.13 (focus appearance), SC 2.5.5 (44x44px touch target), and SC 2.3.3 (animation from interactions) are Level AAA enhanced targets adopted selectively as UIForge internal policies alongside maxTokensPerComponent=24 and the 150ms reduced-motion opacity cap.',
    'Runtime conformance limitation: static token contrast checks evaluate declared opaque color pairs only and cannot prove live WCAG conformance, rendered anti-aliasing, translucent layer compositing, focus obstruction (SC 2.4.11), inline target spacing exceptions (SC 2.5.8), or active prefers-reduced-motion stylesheet wiring.',
    'DTCG 2025.10 validation runs locally against UIForge encoding of the published Format & Color Module rules; live remote validation against https://www.designtokens.org/schemas/2025.10/format.json is not executed in offline CI.',
  ];
  if (!brownfieldInventoryComplete && pa) {
    limitations.push(
      `Phase 06 detected ${pa.analysis.architecture.styling.cssVariablesCount} CSS variable(s) / token file(s), but Contract 29 stores summary counts only; pass existingTokens[] for per-token brownfield mapping.`,
    );
  }
  if (validation.contrastEvaluations.some((c) => c.status === 'UNVERIFIED')) {
    limitations.push(
      'One or more contrast pairs are UNVERIFIED (translucent, out-of-gamut, or unresolved) and require browser verification.',
    );
  }

  const body: Omit<DesignTokenArchitecture, 'architectureId' | 'architectureHash'> = {
    $schema: 'https://schemas.uiforge.dev/v1/design-token-architecture.json',
    architectureVersion: '1.0.0',
    engineVersion,
    readinessStatus,
    isConcretePalette: false,
    seedNote:
      'Structural Phase 09.1 token architecture demonstrating all six mandatory categories. Not a finalized brand palette, typography choice, or compiled CSS output.',
    provenance: {
      decisionId: decision.decisionId,
      decisionHash: decision.decisionHash,
      specificationRevision: decision.provenance.specificationRevision,
      specificationHash: decision.provenance.specificationHash,
      contextHash: decision.provenance.contextHash,
      selectedDirectionIds: [...decision.selectedDirectionIds],
      brownfieldDetected,
      ...(pa ? { brownfieldPrimaryEngine: pa.analysis.architecture.styling.primaryEngine } : {}),
      ...(pa?.analysis.architecture.styling.tailwindVersion
        ? { brownfieldTailwindVersion: pa.analysis.architecture.styling.tailwindVersion }
        : {}),
      brownfieldPreservationRequired: eligibility.brownfieldPreservationRequired,
      brownfieldInventoryComplete,
    },
    decisionGate: eligibility,
    governance,
    categories: {
      primitive,
      semantic,
      component,
      themes,
      responsive,
      motion,
    },
    contrastPairs,
    brownfieldMappings,
    validation,
    compatibility: {
      dtcgSpecVersion: '2025.10-community-group-report',
      dtcgStatusNote:
        'Targets the Design Tokens Community Group (DTCG) 2025.10 Format & Color Module specification (schema https://www.designtokens.org/schemas/2025.10/format.json) — a Community Group report, not a formal W3C Recommendation. Exports structured color, dimension (px/rem), duration (ms/s), and composite objects.',
      contractTokenSchemaLimitation:
        'Existing Contract 3 DtcgTokenSchema.$value accepts string/number/object only and does not accept array values for DTCG fontFamily or cubicBezier; exportToDtcgDocument() emits full DTCG-compliant arrays validated by validateDtcgDocument().',
      deferredCapabilities: [
        'Concrete brand palette ramp generation and color-harmony synthesis',
        'Concrete licensed typography selection and pairing optimization',
        'Style Dictionary v5.8.0 compilation to globals.css, Tailwind v4 @theme, and tokens.d.ts',
        'Computed-value browser rendering proof of emitted stylesheets',
      ],
    },
    limitations: dedupeStrings(limitations),
  };

  const hash = sha256(body);
  const full = {
    ...body,
    architectureId: `DTA-${hash.slice(0, 12).toUpperCase()}`,
    architectureHash: hash,
  };

  const parsed = DesignTokenArchitectureSchema.safeParse(full);
  if (!parsed.success) {
    throw new UIForgeError({
      code: ErrorCode.ERR_VALIDATION_TOKEN_SYNTAX,
      category: ErrorCategory.VALIDATION,
      message: `Generated DesignTokenArchitecture failed Contract 38 validation: ${parsed.error.issues[0]?.message ?? 'invalid schema'}`,
      fieldErrors: parsed.error.issues.map((i) => ({
        path: i.path.join('.') || 'architecture',
        issue: i.message,
      })),
    });
  }

  return deepFreeze(parsed.data);
}
