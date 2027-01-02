import { LlmProviderError } from './errors.js';

/**
 * Incremental Newline-Delimited JSON (NDJSON) parser for local streaming protocols (e.g. Ollama /api/chat).
 * Handles arbitrary chunk splits, CRLF/LF line endings, empty heartbeat lines, strict byte caps,
 * and malformed JSON diagnostics without buffering the entire stream.
 */
export async function* parseNdjsonObjects(
  textChunks: AsyncIterable<string>,
  options: { maxLineBytes?: number; signal?: AbortSignal } = {},
): AsyncIterable<unknown> {
  const maxLineBytes = options.maxLineBytes ?? 262_144;
  let buffer = '';

  const parseLine = (raw: string): unknown => {
    const trimmed = raw.trim();
    if (!trimmed) return undefined;
    if (Buffer.byteLength(trimmed, 'utf8') > maxLineBytes) {
      throw new LlmProviderError({
        errorClass: 'PAYLOAD_TOO_LARGE',
        message: `NDJSON line exceeded maxLineBytes (${maxLineBytes}).`,
      });
    }
    try {
      return JSON.parse(trimmed);
    } catch (err) {
      throw new LlmProviderError({
        errorClass: 'PARTIAL_STREAM_FAILURE',
        message: `Malformed NDJSON chunk: ${(err as Error).message}`,
        cause: err,
      });
    }
  };

  for await (const chunk of textChunks) {
    if (options.signal?.aborted) break;
    buffer += chunk;
    if (Buffer.byteLength(buffer, 'utf8') > maxLineBytes && !buffer.includes('\n')) {
      throw new LlmProviderError({
        errorClass: 'PAYLOAD_TOO_LARGE',
        message: `NDJSON buffered line exceeded maxLineBytes (${maxLineBytes}).`,
      });
    }
    let nlIdx = buffer.indexOf('\n');
    while (nlIdx !== -1) {
      const line = buffer.slice(0, nlIdx);
      buffer = buffer.slice(nlIdx + 1);
      const parsed = parseLine(line);
      if (parsed !== undefined) yield parsed;
      nlIdx = buffer.indexOf('\n');
    }
  }

  if (!options.signal?.aborted && buffer.trim().length > 0) {
    const parsed = parseLine(buffer);
    if (parsed !== undefined) yield parsed;
  }
}
