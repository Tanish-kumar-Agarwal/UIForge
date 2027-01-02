import type { LlmStreamEvent, ModelCapabilities } from '@uiforge/contracts';
import { LlmProviderError, assertSafeProviderEndpoint, classifyHttpStatus } from '../errors.js';
import { parseNdjsonObjects } from '../ndjson-parser.js';
import { readBodyChunks } from '../sse-parser.js';
import { decodeUtf8Chunks } from '../streaming.js';
import type { LlmRequest, ProviderAdapter, ProviderRawResult } from '../types.js';

export interface OllamaLocalProviderConfig {
  providerId?: string;
  baseUrl?: string;
  models?: ReadonlyArray<ModelCapabilities>;
  fetchImpl?: typeof fetch;
}

interface OllamaChatChunk {
  model?: string;
  error?: string;
  done?: boolean;
  done_reason?: string;
  message?: {
    role?: string;
    content?: string;
    tool_calls?: Array<{
      id?: string;
      function?: {
        name?: string;
        arguments?: Record<string, unknown> | string;
      };
    }>;
  };
  prompt_eval_count?: number;
  eval_count?: number;
}

function mapOllamaFinishReason(
  doneReason: string | undefined,
  sawToolCalls: boolean,
): 'stop' | 'length' | 'tool_calls' {
  if (doneReason === 'length') return 'length';
  if (sawToolCalls) return 'tool_calls';
  return 'stop';
}

function mapOllamaUsage(chunk: OllamaChatChunk) {
  if (chunk.prompt_eval_count !== undefined && chunk.eval_count !== undefined) {
    return {
      status: 'PROVIDER_REPORTED' as const,
      inputTokens: chunk.prompt_eval_count,
      outputTokens: chunk.eval_count,
      totalTokens: chunk.prompt_eval_count + chunk.eval_count,
    };
  }
  return { status: 'UNAVAILABLE' as const };
}

/**
 * Second independent protocol adapter (Ollama local POST /api/chat NDJSON streaming protocol).
 * Uses newline-delimited JSON objects with terminal done: true (distinct from OpenAI SSE [DONE]).
 * Blocks HTTP redirects to prevent SSRF escapes from local endpoints.
 */
export class OllamaLocalProviderAdapter implements ProviderAdapter {
  public readonly providerId: string;
  public readonly isLocal = true;
  public readonly liveCapable = true;
  private readonly endpoint: URL;
  private readonly models = new Map<string, ModelCapabilities>();
  private readonly fetchImpl: typeof fetch;

  constructor(config: OllamaLocalProviderConfig = {}) {
    this.providerId = config.providerId ?? 'ollama-local';
    this.endpoint = assertSafeProviderEndpoint(config.baseUrl ?? 'http://127.0.0.1:11434', true);
    this.fetchImpl = config.fetchImpl ?? fetch;
    for (const m of config.models ?? []) {
      this.models.set(m.modelId, Object.freeze(m));
    }
  }

  private async executeFetch(
    request: LlmRequest,
    stream: boolean,
    signal: AbortSignal,
  ): Promise<Response> {
    const url = new URL('/api/chat', this.endpoint);
    const body: Record<string, unknown> = {
      model: request.modelId,
      stream,
      messages: request.messages.map((m) => ({ role: m.role, content: m.content })),
    };
    if (request.structuredOutput) body['format'] = 'json';
    if (request.tools && request.tools.length > 0) {
      body['tools'] = request.tools.map((t) => ({
        type: 'function',
        function: { name: t.name, description: t.description, parameters: t.jsonSchema },
      }));
    }
    const res = await this.fetchImpl(url, {
      method: 'POST',
      signal,
      redirect: 'manual',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (res.status >= 300 && res.status < 400) {
      throw new LlmProviderError({
        errorClass: 'ENDPOINT_REJECTED',
        providerId: this.providerId,
        modelId: request.modelId,
        message: `Blocked HTTP redirect (${res.status}) from Ollama endpoint.`,
      });
    }
    if (!res.ok) {
      throw new LlmProviderError({
        errorClass: classifyHttpStatus(res.status),
        providerId: this.providerId,
        modelId: request.modelId,
        message: `Ollama HTTP ${res.status}`,
      });
    }
    return res;
  }

  public async isAvailable(): Promise<{ available: boolean; reason?: string }> {
    return { available: false, reason: 'Local Ollama daemon not probed in offline mode.' };
  }

  public listModelCapabilities(): ReadonlyArray<ModelCapabilities> {
    return [...this.models.values()];
  }

  public getModelCapabilities(modelId: string): ModelCapabilities | undefined {
    return this.models.get(modelId);
  }

  public async invoke(request: LlmRequest, signal: AbortSignal): Promise<ProviderRawResult> {
    const res = await this.executeFetch(request, false, signal);
    const data = (await res.json()) as OllamaChatChunk;
    const toolCalls = data.message?.tool_calls;
    return {
      text: data.message?.content ?? '',
      rawToolCalls: toolCalls?.map((tc, i) => ({
        callId: tc.id ?? `ollama_call_${i}`,
        toolName: tc.function?.name ?? '',
        argumentsJson:
          typeof tc.function?.arguments === 'string'
            ? tc.function.arguments
            : JSON.stringify(tc.function?.arguments ?? {}),
      })),
      finishReason: mapOllamaFinishReason(data.done_reason, Boolean(toolCalls?.length)),
      usage: mapOllamaUsage(data),
      liveVerified: false,
    };
  }

  public async *stream(request: LlmRequest, signal: AbortSignal): AsyncIterable<LlmStreamEvent> {
    const reqId = request.requestId ?? 'ollama-stream';
    const res = await this.executeFetch(request, true, signal);
    if (!res.body) {
      throw new LlmProviderError({
        errorClass: 'PARTIAL_STREAM_FAILURE',
        providerId: this.providerId,
        modelId: request.modelId,
        message: 'Ollama returned streaming response without a readable body.',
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
    let nextCallIndex = 0;
    let sawToolCalls = false;
    let sawDone = false;
    let doneReason: string | undefined;

    try {
      for await (const raw of parseNdjsonObjects(textChunks, {
        signal,
        maxLineBytes: request.maxResponseBytes,
      })) {
        if (signal.aborted) {
          yield { type: 'cancelled', requestId: reqId, reason: 'Caller aborted Ollama stream.' };
          return;
        }
        const chunk = raw as OllamaChatChunk;
        if (chunk.error) {
          yield {
            type: 'error',
            requestId: reqId,
            errorClass: 'TEMPORARY_UNAVAILABLE',
            message: String(chunk.error),
            retryable: true,
          };
          return;
        }

        if (chunk.message?.content) {
          yield {
            type: 'text_delta',
            requestId: reqId,
            index: textIndex++,
            delta: chunk.message.content,
          };
        }

        if (chunk.message?.tool_calls) {
          for (const tc of chunk.message.tool_calls) {
            sawToolCalls = true;
            const callIdx = nextCallIndex++;
            const argsJson =
              typeof tc.function?.arguments === 'string'
                ? tc.function.arguments
                : JSON.stringify(tc.function?.arguments ?? {});
            yield {
              type: 'tool_call_delta',
              requestId: reqId,
              callIndex: callIdx,
              callId: tc.id ?? `ollama_call_${callIdx}`,
              ...(tc.function?.name ? { toolName: tc.function.name } : {}),
              argsDelta: argsJson,
            };
          }
        }

        if (chunk.done === true) {
          sawDone = true;
          doneReason = chunk.done_reason;
          if (chunk.prompt_eval_count !== undefined && chunk.eval_count !== undefined) {
            yield {
              type: 'usage_update',
              requestId: reqId,
              usage: mapOllamaUsage(chunk),
              cumulative: true,
            };
          }
          break;
        }
      }
    } catch (err) {
      if (signal.aborted) {
        yield { type: 'cancelled', requestId: reqId, reason: 'Caller aborted Ollama stream.' };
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
      yield { type: 'cancelled', requestId: reqId, reason: 'Caller aborted Ollama stream.' };
      return;
    }
    if (sawDone) {
      yield {
        type: 'finish',
        requestId: reqId,
        finishReason: mapOllamaFinishReason(doneReason, sawToolCalls),
      };
      yield { type: 'stream_completed', requestId: reqId, complete: true };
      return;
    }
    yield { type: 'finish', requestId: reqId, finishReason: 'incomplete' };
    yield { type: 'stream_completed', requestId: reqId, complete: false };
  }
}
