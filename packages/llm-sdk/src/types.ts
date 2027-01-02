import type { z } from 'zod';
import type {
  LlmCostEstimate,
  LlmPricing,
  LlmResponse,
  LlmStreamEvent,
  LlmTokenUsage,
  ModelCapabilities,
} from '@uiforge/contracts';

export type LlmErrorClass =
  | 'RATE_LIMITED'
  | 'TEMPORARY_UNAVAILABLE'
  | 'TRANSIENT_NETWORK'
  | 'TIMEOUT'
  | 'INVALID_CREDENTIALS'
  | 'PERMISSION_DENIED'
  | 'UNSUPPORTED_MODEL'
  | 'INVALID_REQUEST'
  | 'CAPABILITY_MISMATCH'
  | 'SCHEMA_VALIDATION_FAILED'
  | 'REFUSAL'
  | 'BILLING_OR_QUOTA'
  | 'USER_CANCELLED'
  | 'PAYLOAD_TOO_LARGE'
  | 'BUDGET_EXCEEDED'
  | 'FALLBACK_CYCLE'
  | 'ENDPOINT_REJECTED'
  | 'PARTIAL_STREAM_FAILURE'
  | 'UNKNOWN';

export interface LlmMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  images?: ReadonlyArray<{ mimeType: string; dataBase64: string }>;
  toolCallId?: string;
}

export interface LlmToolDefinition {
  name: string;
  description: string;
  inputSchema: z.ZodTypeAny;
  jsonSchema: Record<string, unknown>;
  mutatesState?: boolean;
}

export interface LlmStructuredOutputSpec<T = unknown> {
  name: string;
  schema: z.ZodType<T>;
  jsonSchema: Record<string, unknown>;
  requireStrict?: boolean;
  allowRepairAttempt?: boolean;
}

export interface LlmTimeoutPolicy {
  connectionTimeoutMs?: number;
  requestTimeoutMs?: number;
  timeToFirstOutputMs?: number;
  streamIdleTimeoutMs?: number;
  workflowDeadlineMs?: number;
}

export interface LlmRetryPolicy {
  maxAttempts: number;
  baseDelayMs: number;
  maxDelayMs: number;
  jitterRatio?: number;
  retryBudgetMs?: number;
}

export interface LlmFallbackTarget {
  providerId: string;
  modelId: string;
}

export interface LlmPrivacyPolicy {
  localOnly?: boolean;
  allowRemoteProviders?: boolean;
  allowedProviderIds?: ReadonlyArray<string>;
  redactSecretsInErrors?: boolean;
}

export interface LlmRequest<TStruct = unknown> {
  requestId?: string;
  providerId: string;
  modelId: string;
  messages: ReadonlyArray<LlmMessage>;
  tools?: ReadonlyArray<LlmToolDefinition>;
  structuredOutput?: LlmStructuredOutputSpec<TStruct>;
  temperature?: number;
  maxOutputTokens?: number;
  reasoningLevel?: 'none' | 'low' | 'medium' | 'high';
  toolChoice?: 'auto' | 'none' | 'required';
  parallelToolCalls?: boolean;
  providerOptions?: Readonly<Record<string, unknown>>;
  timeouts?: LlmTimeoutPolicy;
  retry?: LlmRetryPolicy;
  fallbacks?: ReadonlyArray<LlmFallbackTarget>;
  privacy?: LlmPrivacyPolicy;
  maxCostMicroUsd?: number;
  signal?: AbortSignal;
  maxResponseBytes?: number;
}

export interface ProviderRawResult {
  text: string;
  rawToolCalls?: ReadonlyArray<{
    callId: string;
    toolName: string;
    argumentsJson: string;
  }>;
  finishReason: LlmResponse['finishReason'];
  usage: LlmTokenUsage;
  reportedCostMicroUsd?: number;
  liveVerified: boolean;
}

export interface ProviderAdapter {
  readonly providerId: string;
  readonly isLocal: boolean;
  readonly liveCapable: boolean;
  isAvailable(): Promise<{ available: boolean; reason?: string }>;
  listModelCapabilities(): ReadonlyArray<ModelCapabilities>;
  getModelCapabilities(modelId: string): ModelCapabilities | undefined;
  invoke(request: LlmRequest, signal: AbortSignal): Promise<ProviderRawResult>;
  stream(request: LlmRequest, signal: AbortSignal): AsyncIterable<LlmStreamEvent>;
}

export interface ClockPort {
  now(): number;
  sleep(ms: number, signal?: AbortSignal): Promise<void>;
}

export const SYSTEM_CLOCK: ClockPort = {
  now: () => Date.now(),
  sleep: (ms, signal) =>
    new Promise<void>((resolve, reject) => {
      if (signal?.aborted) {
        reject(signal.reason ?? new Error('Aborted'));
        return;
      }
      const timer = setTimeout(() => {
        signal?.removeEventListener('abort', onAbort);
        resolve();
      }, ms);
      const onAbort = () => {
        clearTimeout(timer);
        reject(signal?.reason ?? new Error('Aborted'));
      };
      signal?.addEventListener('abort', onAbort, { once: true });
    }),
};

export interface LlmClientOptions {
  clock?: ClockPort;
  pricing?: ReadonlyArray<LlmPricing>;
  defaultRetry?: LlmRetryPolicy;
  defaultTimeout?: LlmTimeoutPolicy;
  workflowBudgetMicroUsd?: number;
  random?: () => number;
}

export interface LlmNormalizedErrorInfo {
  errorClass: LlmErrorClass;
  retryable: boolean;
  retryAfterMs?: number;
  message: string;
}

export type CostComputation = LlmCostEstimate;
