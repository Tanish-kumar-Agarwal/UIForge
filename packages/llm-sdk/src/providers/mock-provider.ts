import type { LlmStreamEvent, ModelCapabilities } from '@uiforge/contracts';
import { LlmProviderError } from '../errors.js';
import type { LlmRequest, ProviderAdapter, ProviderRawResult } from '../types.js';

export interface MockProviderScript {
  invoke?: (
    request: LlmRequest,
    attempt: number,
    signal: AbortSignal,
  ) => Promise<ProviderRawResult> | ProviderRawResult;
  stream?: (request: LlmRequest, signal: AbortSignal) => AsyncIterable<LlmStreamEvent>;
  capabilities?: ReadonlyArray<ModelCapabilities>;
  isLocal?: boolean;
  available?: boolean;
}

export class MockProviderAdapter implements ProviderAdapter {
  public readonly providerId: string;
  public readonly isLocal: boolean;
  public readonly liveCapable = false;
  public invokeCalls = 0;
  private readonly caps = new Map<string, ModelCapabilities>();
  private readonly script: MockProviderScript;

  constructor(providerId = 'mock', script: MockProviderScript = {}) {
    this.providerId = providerId;
    this.isLocal = script.isLocal ?? true;
    this.script = script;
    const defaults: ReadonlyArray<ModelCapabilities> = script.capabilities ?? [
      {
        providerId,
        modelId: 'mock-general-v1',
        textInput: 'VERIFIED',
        textOutput: 'VERIFIED',
        imageInput: 'VERIFIED',
        toolCalling: 'VERIFIED',
        parallelToolCalling: 'VERIFIED',
        structuredOutputMode: 'NATIVE_STRICT_SCHEMA',
        streaming: 'VERIFIED',
        reasoningConfig: 'DECLARED',
        supportsTemperature: 'VERIFIED',
        contextWindowTokens: 128_000,
        maxOutputTokens: 8_192,
        isLocal: this.isLocal,
        evidenceSource: 'Deterministic offline test provider (NOT a live LLM).',
      },
      {
        providerId,
        modelId: 'mock-text-only-v1',
        textInput: 'VERIFIED',
        textOutput: 'VERIFIED',
        imageInput: 'UNSUPPORTED',
        toolCalling: 'UNSUPPORTED',
        parallelToolCalling: 'UNSUPPORTED',
        structuredOutputMode: 'NATIVE_JSON_ONLY',
        streaming: 'VERIFIED',
        reasoningConfig: 'UNSUPPORTED',
        supportsTemperature: 'VERIFIED',
        contextWindowTokens: 16_384,
        maxOutputTokens: 2_048,
        isLocal: this.isLocal,
        evidenceSource: 'Deterministic offline text-only fixture model.',
      },
    ];
    for (const c of defaults) {
      this.caps.set(c.modelId, Object.freeze(c));
    }
  }

  public async isAvailable(): Promise<{ available: boolean; reason?: string }> {
    if (this.script.available === false) {
      return { available: false, reason: 'Mock provider configured unavailable.' };
    }
    return { available: true };
  }

  public listModelCapabilities(): ReadonlyArray<ModelCapabilities> {
    return [...this.caps.values()];
  }

  public getModelCapabilities(modelId: string): ModelCapabilities | undefined {
    return this.caps.get(modelId);
  }

  public async invoke(request: LlmRequest, signal: AbortSignal): Promise<ProviderRawResult> {
    if (signal.aborted) {
      throw new LlmProviderError({
        errorClass: 'USER_CANCELLED',
        providerId: this.providerId,
        modelId: request.modelId,
        message: 'Cancelled before mock invoke.',
      });
    }
    this.invokeCalls++;
    if (this.script.invoke) {
      return await this.script.invoke(request, this.invokeCalls, signal);
    }
    const lastMsg = request.messages[request.messages.length - 1]?.content ?? '';
    return {
      text: request.structuredOutput
        ? JSON.stringify({ ok: true, echo: lastMsg.slice(0, 80) })
        : `mock:${lastMsg.slice(0, 120)}`,
      finishReason: 'stop',
      usage: {
        status: 'PROVIDER_REPORTED',
        inputTokens: 24,
        outputTokens: 12,
        cachedInputTokens: 0,
        reasoningTokens: 0,
        totalTokens: 36,
      },
      liveVerified: false,
    };
  }

  public async *stream(request: LlmRequest, signal: AbortSignal): AsyncIterable<LlmStreamEvent> {
    if (this.script.stream) {
      yield* this.script.stream(request, signal);
      return;
    }
    const reqId = request.requestId ?? 'mock-stream';
    yield {
      type: 'stream_started',
      requestId: reqId,
      providerId: this.providerId,
      modelId: request.modelId,
    };
    if (signal.aborted) {
      yield { type: 'cancelled', requestId: reqId, reason: 'Aborted.' };
      return;
    }
    yield { type: 'text_delta', requestId: reqId, index: 0, delta: 'mock-' };
    yield { type: 'text_delta', requestId: reqId, index: 1, delta: 'stream' };
    yield {
      type: 'usage_update',
      requestId: reqId,
      cumulative: true,
      usage: { status: 'PROVIDER_REPORTED', inputTokens: 10, outputTokens: 2, totalTokens: 12 },
    };
    yield { type: 'finish', requestId: reqId, finishReason: 'stop' };
    yield { type: 'stream_completed', requestId: reqId, complete: true };
  }
}
