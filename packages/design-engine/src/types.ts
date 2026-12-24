import {
  ClarificationAnswerSchema,
  StructuredRequirementInputSchema,
  type ClarificationAnswer,
  type ProjectAnalysisResult,
  type RequirementIntelligenceResult,
  type StructuredRequirementInput,
} from '@uiforge/contracts';

export {
  ClarificationAnswerSchema,
  StructuredRequirementInputSchema,
  type ClarificationAnswer,
  type StructuredRequirementInput,
};

export interface ConversationMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

export type RequirementInput = string | StructuredRequirementInput | ConversationMessage[];

/**
 * Provider-neutral optional adapter contract for agent-supplied semantic interpretation
 * (ADR-003 & ADR-004). Core remains 100% functional without any adapter or LLM.
 */
export interface RequirementInterpreterAdapter {
  readonly name: string;
  interpret(sanitizedText: string, context?: { signal?: AbortSignal }): Promise<unknown>;
}

export interface AnalyzeRequirementsOptions {
  input: RequirementInput;
  projectName?: string;
  projectAnalysis?: ProjectAnalysisResult;
  previousResult?: RequirementIntelligenceResult;
  clarificationAnswers?: ClarificationAnswer[];
  adapter?: RequirementInterpreterAdapter;
  maxInputChars?: number;
  timeoutMs?: number;
  signal?: AbortSignal;
}

export interface NormalizedRequirementContext {
  inputFormat:
    'ONE_LINE' | 'DETAILED_TEXT' | 'BULLET_LIST' | 'CONVERSATION' | 'STRUCTURED_JSON' | 'MIXED';
  detectedLanguageHint: 'en' | 'hinglish' | 'unknown';
  sanitizedText: string;
  lowerText: string;
  clauses: string[];
  structured?: StructuredRequirementInput;
  hinglishMatchedTerms: string[];
  securityFlags: Array<{
    code:
      | 'PROMPT_INJECTION_DETECTED'
      | 'SECRET_REDACTED'
      | 'UNTRUSTED_TOOL_INSTRUCTION'
      | 'PATH_TRAVERSAL_ATTEMPT'
      | 'INPUT_TRUNCATED_LIMIT'
      | 'INVALID_EXTERNAL_OUTPUT_REJECTED';
    severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'INFO';
    message: string;
    source: 'USER_INPUT' | 'PROJECT_CONTEXT' | 'AGENT_OUTPUT';
  }>;
  redactedCount: number;
}
