import type { LlmStreamEvent, ModelCapabilities } from '@uiforge/contracts';
import {
  LlmProviderError,
  assertSafeProviderEndpoint,
  classifyHttpStatus,
  parseRetryAfterMs,
} from '../errors.js';
import { parseSseEvents, readBodyChunks } from '../sse-parser.js';
import { decodeUtf8Chunks } from '../streaming.js';
import type { LlmRequest, ProviderAdapter, ProviderRawResult } from '../types.js';

export interface OpenAiCompatibleProviderConfig {
  providerId?: string;
  baseUrl: string;
  apiKeyEnvVar?: string;
  resolveApiKey?: () => string | undefined;
  allowLocalHttp?: boolean;
  isLocal?: boolean;
  models?: ReadonlyArray<ModelCapabilities>;
  fetchImpl?: typeof fetch;
  /** Sends stream_options: { include_usage: true } when true (default true). */
  includeUsageInStream?: boolean;
}

interface OpenAiStreamChunk {
  id?: string;
  model?: string;
  error?: { message?: string; type?: string; code?: string | number };
  choices?: Array<{
    index?: number;
    delta?: {
      content?: string | null;
      refusal?: string | null;
      tool_calls?: Array<{
        index?: number;
        id?: string;
        function?: { name?: string; arguments?: string };
      }>;
    };
    finish_reason?: string | null;
  }>;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
    prompt_tokens_details?: { cached_tokens?: number };
    completion_tokens_details?: { reasoning_tokens?: number };
  } | null;
}

function mapFinishReason(
  raw?: string | null,
): 'stop' | 'length' | 'tool_calls' | 'safety' | 'refusal' {
  if (raw === 'length') return 'length';
  if (raw === 'tool_calls' || raw === 'function_call') return 'tool_calls';
  if (raw === 'content_filter') return 'safety';
  if (raw === 'refusal') return 'refusal';
  return 'stop';
}

function mapUsage(usage?: OpenAiStreamChunk['usage']) {
  if (usage && usage.prompt_tokens !== undefined && usage.completion_tokens !== undefined) {
    return {
      status: 'PROVIDER_REPORTED' as const,
      inputTokens: usage.prompt_tokens,
      outputTokens: usage.completion_tokens,
      ...(usage.prompt_tokens_details?.cached_tokens !== undefined
        ? { cachedInputTokens: usage.prompt_tokens_details.cached_tokens }
        : {}),
      ...(usage.completion_tokens_details?.reasoning_tokens !== undefined
        ? { reasoningTokens: usage.completion_tokens_details.reasoning_tokens }
        : {}),
      totalTokens: usage.total_tokens ?? usage.prompt_tokens + usage.completion_tokens,
    };
  }
  return { status: 'UNAVAILABLE' as const };
}

/**
 * OpenAI-compatible HTTP + genuine incremental SSE streaming adapter using native fetch.
 * Supported subset: POST /v1/chat/completions (non-streaming JSON and streaming SSE with
 * data: [DONE] framing, incremental tool_call deltas, optional usage, and redirect blocking).
 * NOTE: Local wire-server verified; NOT live-verified against paid production providers.
 */
export class OpenAiCompatibleProviderAdapter implements ProviderAdapter {
  public readonly providerId: string;
  public readonly isLocal: boolean;
  public readonly liveCapable = true;
  private readonly endpoint: URL;
  private readonly apiKeyEnvVar?: string;
  private readonly resolveApiKey?: () => string | undefined;
  private readonly models = new Map<string, ModelCapabilities>();
  private readonly fetchImpl: typeof fetch;
  private readonly includeUsageInStream: boolean;

  constructor(config: OpenAiCompatibleProviderConfig) {
    this.providerId = config.providerId ?? 'openai-compatible';
    this.isLocal = config.isLocal ?? false;
    this.endpoint = assertSafeProviderEndpoint(
      config.baseUrl,
      config.allowLocalHttp ?? this.isLocal,
    );
    this.apiKeyEnvVar = config.apiKeyEnvVar;
    this.resolveApiKey = config.resolveApiKey;
    this.fetchImpl = config.fetchImpl ?? fetch;
    this.includeUsageInStream = config.includeUsageInStream ?? true;
    for (const m of config.models ?? []) {
      this.models.set(m.modelId, Object.freeze(m));
    }
  }

  private getKey(): string | undefined {
    if (this.resolveApiKey) return this.resolveApiKey();
    if (this.apiKeyEnvVar) return process.env[this.apiKeyEnvVar];
    return undefined;
  }

  private buildBody(request: LlmRequest, stream: boolean): Record<string, unknown> {
    const body: Record<string, unknown> = {
      model: request.modelId,
      stream,
      messages: request.messages.map((m) => ({
        role: m.role,
        content: m.content,
        ...(m.toolCallId ? { tool_call_id: m.toolCallId } : {}),
      })),
    };
    if (stream && this.includeUsageInStream) {
      body['stream_options'] = { include_usage: true };
    }
    if (request.temperature !== undefined) body['temperature'] = request.temperature;
    if (request.maxOutputTokens !== undefined) body['max_tokens'] = request.maxOutputTokens;
    if (request.tools && request.tools.length > 0) {
      body['tools'] = request.tools.map((t) => ({
        type: 'function',
        function: { name: t.name, description: t.description, parameters: t.jsonSchema },
      }));
    }
    if (request.toolChoice !== undefined) body['tool_choice'] = request.toolChoice;
    if (request.parallelToolCalls !== undefined)
      body['parallel_tool_calls'] = request.parallelToolCalls;
    if (request.structuredOutput) {
      body['response_format'] = request.structuredOutput.requireStrict
        ? {
            type: 'json_schema',
            json_schema: {
              name: request.structuredOutput.name,
              strict: true,
              schema: request.structuredOutput.jsonSchema,
            },
          }
        : { type: 'json_object' };
    }
    return body;
  }

  private async executeFetch(
    request: LlmRequest,
    stream: boolean,
    signal: AbortSignal,
  ): Promise<Response> {
    const key = this.getKey();
    if (!this.isLocal && !key) {
      throw new LlmProviderError({
        errorClass: 'INVALID_CREDENTIALS',
        providerId: this.providerId,
        modelId: request.modelId,
        message: `Credential not configured for provider '${this.providerId}'.`,
      });
    }
    const url = new URL('/v1/chat/completions', this.endpoint);
    const res = await this.fetchImpl(url, {
      method: 'POST',
      signal,
      redirect: 'manual',
      headers: {
        'content-type': 'application/json',
        ...(stream ? { accept: 'text/event-stream' } : {}),
        ...(key ? { authorization: `Bearer ${key}` } : {}),
      },
      body: JSON.stringify(this.buildBody(request, stream)),
    });

    if (res.status >= 300 && res.status < 400) {
      throw new LlmProviderError({
        errorClass: 'ENDPOINT_REJECTED',
        providerId: this.providerId,
        modelId: request.modelId,
        message: `Blocked HTTP redirect (${res.status}) from provider '${this.providerId}' to protect against SSRF.`,
      });
    }
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      throw new LlmProviderError({
        errorClass: classifyHttpStatus(res.status),
        providerId: this.providerId,
        modelId: request.modelId,
        retryAfterMs: parseRetryAfterMs(res.headers.get('retry-after')),
        message: `HTTP ${res.status} from ${this.providerId}: ${txt.slice(0, 200)}`,
      });
    }
    return res;
  }

  public async isAvailable(): Promise<{ available: boolean; reason?: string }> {
    if (!this.isLocal && !this.getKey()) {
      return {
        available: false,
        reason: `Missing credential env var '${this.apiKeyEnvVar ?? 'UNCONFIGURED'}'.`,
      };
    }
    return { available: true };
  }

  public listModelCapabilities(): ReadonlyArray<ModelCapabilities> {
    return [...this.models.values()];
  }

  public getModelCapabilities(modelId: string): ModelCapabilities | undefined {
    return this.models.get(modelId);
  }

  public async invoke(request: LlmRequest, signal: AbortSignal): Promise<ProviderRawResult> {
    const res = await this.executeFetch(request, false, signal);
    const data = (await res.json()) as {
      choices?: Array<{
        message?: {
          content?: string | null;
          refusal?: string | null;
          tool_calls?: Array<{ id?: string; function?: { name?: string; arguments?: string } }>;
        };
        finish_reason?: string;
      }>;
      usage?: OpenAiStreamChunk['usage'];
    };
    const choice = data.choices?.[0];
    const hasRefusal = Boolean(choice?.message?.refusal);
    return {
      text: choice?.message?.content ?? choice?.message?.refusal ?? '',
      rawToolCalls: choice?.message?.tool_calls?.map((tc, i) => ({
        callId: tc.id ?? `call_${i}`,
        toolName: tc.function?.name ?? '',
        argumentsJson: tc.function?.arguments ?? '{}',
      })),
      finishReason: hasRefusal ? 'refusal' : mapFinishReason(choice?.finish_reason),
      usage: mapUsage(data.usage),
      liveVerified: false,
    };
  }

  public async *stream(request: LlmRequest, signal: AbortSignal): AsyncIterable<LlmStreamEvent> {
    const reqId = request.requestId ?? 'openai-stream';
    const res = await this.executeFetch(request, true, signal);
    if (!res.body) {
      throw new LlmProviderError({
        errorClass: 'PARTIAL_STREAM_FAILURE',
        providerId: this.providerId,
        modelId: request.modelId,
        message: 'Provider returned streaming response without a readable body.',
      });
    }

    yield {
      type: 'stream_started',
      requestId: reqId,
      providerId: this.providerId,
      modelId: request.modelId,
    };

    const bodyChunks = readBodyChunks(res.body, {
      signal,
      firstChunkTimeoutMs: request.timeouts?.timeToFirstOutputMs,
      idleTimeoutMs: request.timeouts?.streamIdleTimeoutMs,
    });
    const textChunks = decodeUtf8Chunks(bodyChunks);

    let textIndex = 0;
    let sawDoneSentinel = false;
    let sawFinishReason = false;
    let sawError = false;
    let lastFinishReason: 'stop' | 'length' | 'tool_calls' | 'safety' | 'refusal' = 'stop';

    try {
      for await (const sse of parseSseEvents(textChunks, {
        signal,
        maxEventBytes: request.maxResponseBytes,
      })) {
        if (signal.aborted) {
          yield { type: 'cancelled', requestId: reqId, reason: 'Caller aborted SSE stream.' };
          return;
        }
        if (sse.data === '[DONE]') {
          sawDoneSentinel = true;
          break;
        }
        if (!sse.data || sse.event === 'ping') continue;

        let parsed: OpenAiStreamChunk;
        try {
          parsed = JSON.parse(sse.data) as OpenAiStreamChunk;
        } catch (err) {
          sawError = true;
          yield {
            type: 'error',
            requestId: reqId,
            errorClass: 'PARTIAL_STREAM_FAILURE',
            message: `Malformed SSE JSON frame: ${(err as Error).message}`,
            retryable: false,
          };
          return;
        }

        if (parsed.error) {
          sawError = true;
          yield {
            type: 'error',
            requestId: reqId,
            errorClass: 'TEMPORARY_UNAVAILABLE',
            message: String(parsed.error.message ?? 'Provider stream error'),
            retryable: true,
          };
          return;
        }

        if (parsed.usage) {
          yield {
            type: 'usage_update',
            requestId: reqId,
            usage: mapUsage(parsed.usage),
            cumulative: true,
          };
        }

        const choice = parsed.choices?.[0];
        if (!choice) continue;

        const delta = choice.delta;
        if (delta?.refusal) {
          lastFinishReason = 'refusal';
          sawFinishReason = true;
          yield {
            type: 'text_delta',
            requestId: reqId,
            index: textIndex++,
            delta: delta.refusal,
          };
        } else if (delta?.content) {
          yield {
            type: 'text_delta',
            requestId: reqId,
            index: textIndex++,
            delta: delta.content,
          };
        }

        if (delta?.tool_calls) {
          for (const tc of delta.tool_calls) {
            yield {
              type: 'tool_call_delta',
              requestId: reqId,
              callIndex: tc.index ?? 0,
              ...(tc.id ? { callId: tc.id } : {}),
              ...(tc.function?.name ? { toolName: tc.function.name } : {}),
              argsDelta: tc.function?.arguments ?? '',
            };
          }
        }

        if (choice.finish_reason) {
          sawFinishReason = true;
          lastFinishReason = mapFinishReason(choice.finish_reason);
        }
      }
    } catch (err) {
      if (signal.aborted) {
        yield { type: 'cancelled', requestId: reqId, reason: 'Caller aborted SSE stream.' };
        return;
      }
      const cls = err instanceof LlmProviderError ? err.errorClass : 'PARTIAL_STREAM_FAILURE';
      yield {
        type: 'error',
        requestId: reqId,
        errorClass: cls,
        message: (err as Error).message,
        retryable: cls === 'TIMEOUT' || cls === 'TRANSIENT_NETWORK',
      };
      return;
    }

    if (signal.aborted) {
      yield { type: 'cancelled', requestId: reqId, reason: 'Caller aborted SSE stream.' };
      return;
    }
    if (sawError) return;

    if (sawDoneSentinel && sawFinishReason) {
      yield { type: 'finish', requestId: reqId, finishReason: lastFinishReason };
      yield { type: 'stream_completed', requestId: reqId, complete: true };
      return;
    }

    // Premature termination without terminal [DONE] + finish_reason MUST NOT report success!
    yield { type: 'finish', requestId: reqId, finishReason: 'incomplete' };
    yield { type: 'stream_completed', requestId: reqId, complete: false };
  }
}
