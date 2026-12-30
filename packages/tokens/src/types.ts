import type {
  BrownfieldTokenMapping,
  ContrastPairCheck,
  DesignTokenArchitecture,
  DtcgTokenType,
  MotionTokenSystem,
  ProductSpecification,
  ProjectAnalysisResult,
  ResponsiveTokenSystem,
  ThemeDefinition,
  TokenDefinition,
  TokenValidationIssue,
} from '@uiforge/contracts';

export interface ExistingTokenEntry {
  /** Existing token identifier (e.g. '--brand-primary' or 'color.brand.primary'). */
  name: string;
  /** Raw literal or alias string detected in the project. */
  rawValue: string;
  /** Project-relative source file where this token was observed. */
  sourceFile: string;
  format: 'css-var' | 'dtcg-json' | 'tailwind-theme' | 'json-tokens';
  /** Optional explicit type hint if parsed from DTCG or JSON. */
  typeHint?: DtcgTokenType;
  /** Optional explicit mapping target path in the UIForge token architecture. */
  targetTokenPath?: string;
}

export interface TokenGovernanceOptions {
  /** Soft budget preventing component-level token explosion. Default: 24. */
  maxTokensPerComponent?: number;
  /** Soft budget comparing component tokens to semantic tokens. Default: 3.0. */
  maxComponentToSemanticRatio?: number;
}

export interface EvaluateDecisionEligibilityOptions {
  sourceSpecification?: ProductSpecification;
  /**
   * Explicitly approved condition strings matching `decision.requiredApprovals`
   * when `outcome === 'SELECTED_WITH_CONDITIONS'`.
   */
  approvedConditions?: ReadonlyArray<string>;
  /**
   * Explicit external verification statements covering every unverified mandatory rule.
   * Each key is the exact rule text; value is a non-empty verification evidence note.
   */
  verifiedMandatoryRules?: Readonly<Record<string, string>>;
}

export interface TokenArchitectureOverrides {
  primitive?: ReadonlyArray<TokenDefinition>;
  semantic?: ReadonlyArray<TokenDefinition>;
  component?: ReadonlyArray<TokenDefinition>;
  themes?: ReadonlyArray<ThemeDefinition>;
  responsive?: ResponsiveTokenSystem;
  motion?: MotionTokenSystem;
  contrastPairs?: ReadonlyArray<ContrastPairCheck>;
}

export interface BuildTokenArchitectureOptions extends EvaluateDecisionEligibilityOptions {
  projectAnalysis?: ProjectAnalysisResult;
  existingTokens?: ReadonlyArray<ExistingTokenEntry>;
  /** Optional custom tokens/variations replacing the representative direction seed. */
  overrides?: TokenArchitectureOverrides;
  governance?: TokenGovernanceOptions;
  /**
   * When true, permits returning a non-implementation-ready architectural preview
   * (`readinessStatus: 'BLOCKED_PREVIEW_ONLY'`) instead of throwing on ineligible DDRs.
   * Default: false (strictly rejects ineligible decisions).
   */
  allowArchitecturalPreview?: boolean;
  /**
   * Optional explicit theme mode request. Never overrides an explicit DDR/spec prohibition.
   */
  includeDualTheme?: boolean;
  /**
   * Explicitly force zero-motion enforcement (additive to DDR/spec detection; cannot relax it).
   */
  forceZeroMotion?: boolean;
  engineVersion?: string;
}

export interface TokenSystemInput {
  primitive: ReadonlyArray<TokenDefinition>;
  semantic: ReadonlyArray<TokenDefinition>;
  component: ReadonlyArray<TokenDefinition>;
  themes: ReadonlyArray<ThemeDefinition>;
  responsive: ResponsiveTokenSystem;
  motion: MotionTokenSystem;
  contrastPairs: ReadonlyArray<ContrastPairCheck>;
  brownfieldMappings?: ReadonlyArray<BrownfieldTokenMapping>;
}

export interface ValidateTokenSystemOptions {
  prohibitedThemeModes?: ReadonlyArray<'LIGHT' | 'DARK'>;
  zeroMotionEnforced?: boolean;
  governance?: TokenGovernanceOptions;
  /** Optional pre-populated decision-gate blocking reasons to include in report. */
  decisionBlockingReasons?: ReadonlyArray<string>;
}

export interface DtcgExportResult {
  $schema: 'https://www.designtokens.org/schemas/2025.10/format.json';
  $description: string;
  $extensions: {
    'dev.uiforge': {
      architectureId: string;
      architectureHash: string;
      architectureVersion: string;
      dtcgSpecVersion: '2025.10-community-group-report';
      readinessStatus: DesignTokenArchitecture['readinessStatus'];
      isConcretePalette: false;
      selectedDirectionIds: string[];
      themes: ThemeDefinition[];
      responsive: ResponsiveTokenSystem;
      contrastPairs: ContrastPairCheck[];
      deferredCapabilities: string[];
    };
  };
  [group: string]: unknown;
}

export type DtcgValidationMode = '2025.10' | 'legacy';

export interface DtcgValidationOptions {
  /**
   * Validation mode. Default `'2025.10'` enforces official DTCG 2025.10 Format & Color
   * Module structured objects (`color`, `dimension`, `duration`, composites).
   * `'legacy'` permits older flat CSS-string forms (`#rrggbb`, `16px`, `150ms`) with warnings.
   */
  mode?: DtcgValidationMode;
}

export interface DtcgValidationResult {
  valid: boolean;
  mode: DtcgValidationMode;
  tokenCount: number;
  resolvedCount: number;
  issues: TokenValidationIssue[];
  resolvedValues: Record<string, unknown>;
}
