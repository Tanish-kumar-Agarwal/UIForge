import {
  LlmStreamEventSchema,
  type LlmResponse,
  type LlmStreamEvent,
  type LlmTokenUsage,
} from '@uiforge/contracts';
import { LlmProviderError } from './errors.js';
import type { RawToolCallInput } from './tool-calls.js';
import { UsageAccumulator } from './usage-cost.js';

export interface AssembledStreamResult {
  text: string;
  rawToolCalls: RawToolCallInput[];
  finishReason: LlmResponse['finishReason'];
  usage: LlmTokenUsage;
  completedCleanly: boolean;
  events: LlmStreamEvent[];
}

/**
 * Consumes a provider stream, validates every normalized event, assembles UTF-8-safe
 * text & fragmented JSON tool-call deltas, prevents duplicate cumulative usage counting,
 * and rejects premature disconnects/truncations instead of reporting completion.
 */
export async function consumeNormalizedStream(
  source: AsyncIterable<LlmStreamEvent>,
  options: {
    requestId: string;
    signal?: AbortSignal;
    onEvent?: (event: LlmStreamEvent) => void;
    maxBytes?: number;
  },
): Promise<AssembledStreamResult> {
  const maxBytes = options.maxBytes ?? 1_048_576;
  const textChunks: string[] = [];
  let textBytes = 0;
  const toolBuffers = new Map<number, { callId: string; toolName: string; args: string }>();
  const seenTextIndices = new Set<string>();
  const usageAcc = new UsageAccumulator();
  const events: LlmStreamEvent[] = [];
  let finishReason: LlmResponse['finishReason'] = 'incomplete';
  let sawCompleted = false;
  let sawFinish = false;
  let cancelled = false;
  let sawError: string | undefined;

  const iter = source[Symbol.asyncIterator]();
  try {
    while (true) {
      if (options.signal?.aborted) {
        cancelled = true;
        finishReason = 'cancelled';
        events.push({
          type: 'cancelled',
          requestId: options.requestId,
          reason: 'Caller aborted stream.',
        });
        break;
      }
      const next = await iter.next();
      if (next.done) break;
      const ev = LlmStreamEventSchema.parse(next.value);
      events.push(ev);
      options.onEvent?.(ev);

      if (ev.type === 'text_delta' || ev.type === 'structured_delta') {
        if (ev.delta.length === 0) continue;
        // Guard against duplicate indexed chunk delivery (scoped per event type to avoid text/structured collisions)
        const dedupeKey = `${ev.type}:${ev.index}`;
        if (seenTextIndices.has(dedupeKey)) continue;
        seenTextIndices.add(dedupeKey);
        textBytes += Buffer.byteLength(ev.delta, 'utf8');
        if (textBytes > maxBytes) {
          throw new LlmProviderError({
            errorClass: 'PAYLOAD_TOO_LARGE',
            message: `Stream output exceeded maxBytes (${maxBytes}).`,
          });
        }
        textChunks.push(ev.delta);
      } else if (ev.type === 'tool_call_delta') {
        const cur = toolBuffers.get(ev.callIndex) ?? {
          callId: ev.callId ?? `call_${ev.callIndex}`,
          toolName: ev.toolName ?? '',
          args: '',
        };
        if (ev.callId) cur.callId = ev.callId;
        if (ev.toolName) cur.toolName = ev.toolName;
        cur.args += ev.argsDelta;
        toolBuffers.set(ev.callIndex, cur);
      } else if (ev.type === 'usage_update') {
        usageAcc.recordStreamUpdate(options.requestId, ev.usage, ev.cumulative);
      } else if (ev.type === 'finish') {
        sawFinish = true;
        finishReason = ev.finishReason;
      } else if (ev.type === 'error') {
        sawError = ev.message;
        finishReason = 'error';
      } else if (ev.type === 'cancelled') {
        cancelled = true;
        finishReason = 'cancelled';
      } else if (ev.type === 'stream_completed') {
        sawCompleted = ev.complete;
      }
    }
  } finally {
    if (typeof iter.return === 'function') {
      await iter.return().catch(() => undefined);
    }
  }

  const completedCleanly = !cancelled && !sawError && sawFinish && sawCompleted;
  if (!completedCleanly && !cancelled && !sawError) {
    finishReason = 'incomplete';
  }

  return {
    text: textChunks.join(''),
    rawToolCalls: [...toolBuffers.entries()]
      .sort(([a], [b]) => a - b)
      .map(([, v]) => ({
        callId: v.callId,
        toolName: v.toolName,
        argumentsJson: v.args,
      })),
    finishReason,
    usage: usageAcc.snapshot().usage,
    completedCleanly,
    events,
  };
}

/**
 * Decodes arbitrary UTF-8 byte chunks safely across multi-byte code point boundaries.
 */
export async function* decodeUtf8Chunks(chunks: AsyncIterable<Uint8Array>): AsyncIterable<string> {
  const decoder = new TextDecoder('utf-8', { fatal: false });
  for await (const chunk of chunks) {
    const decoded = decoder.decode(chunk, { stream: true });
    if (decoded.length > 0) yield decoded;
  }
  const rest = decoder.decode();
  if (rest.length > 0) yield rest;
}
