export {
  UX_INTELLIGENCE_ENGINE_VERSION,
  UX_VERIFICATION_POLICY_VERSION,
  computeContrastRatioUnrounded,
  parseCssColor,
  medianOf,
  type Phase11PipelineInput,
  type UxContrastPairInput,
  type UxManualReviewEvidenceInput,
  type UxStaticMarkupSignal,
} from './types.js';
export { buildInteractionIntelligenceReport } from './interaction-intelligence.js';
export { buildAccessibilityEngineeringReport } from './accessibility-engineering.js';
export { buildUxVerificationReport } from './ux-verification-planner.js';
export {
  DEFAULT_FUNCTIONAL_UX_WEIGHTS,
  buildFunctionalUxScoreReport,
} from './functional-ux-scorer.js';
export {
  Phase11UxIntelligenceEngine,
  renderPhase11IntelligenceReport,
  runPhase11UxIntelligence,
  verifyAccessibilityReportIntegrity,
  verifyFunctionalUxScoreIntegrity,
  verifyInteractionReportIntegrity,
  verifyUxVerificationReportIntegrity,
  type Phase11IntelligenceBundle,
} from './pipeline.js';
