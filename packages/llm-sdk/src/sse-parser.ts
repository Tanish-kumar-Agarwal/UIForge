import { LlmProviderError } from './errors.js';

export interface SseEvent {
  event?: string;
  id?: string;
  retry?: number;
  data: string;
}

/**
 * Incremental Server-Sent Events (SSE) parser conforming to the WHATWG EventSource framing rules.
 * Handles arbitrary chunk boundaries, CRLF/CR/LF endings, comment lines (':'), multiline 'data:'
 * fields joined with '\n', field-value leading single-space stripping, and strict byte bounds.
 */
export async function* parseSseEvents(
  textChunks: AsyncIterable<string>,
  options: { maxEventBytes?: number; signal?: AbortSignal } = {},
): AsyncIterable<SseEvent> {
  const maxEventBytes = options.maxEventBytes ?? 262_144;
  let buffer = '';
  let eventName: string | undefined;
  let eventId: string | undefined;
  let eventRetry: number | undefined;
  let dataLines: string[] = [];
  let currentEventBytes = 0;

  const flushEvent = (): SseEvent | undefined => {
    if (dataLines.length === 0 && eventName === undefined && eventId === undefined) {
      return undefined;
    }
    const ev: SseEvent = {
      ...(eventName !== undefined ? { event: eventName } : {}),
      ...(eventId !== undefined ? { id: eventId } : {}),
      ...(eventRetry !== undefined ? { retry: eventRetry } : {}),
      data: dataLines.join('\n'),
    };
    eventName = undefined;
    eventId = undefined;
    eventRetry = undefined;
    dataLines = [];
    currentEventBytes = 0;
    return ev;
  };

  const processLine = (rawLine: string): SseEvent | undefined => {
    const line = rawLine.endsWith('\r') ? rawLine.slice(0, -1) : rawLine;
    if (line === '') {
      return flushEvent();
    }
    if (line.startsWith(':')) {
      return undefined;
    }
    const colonIdx = line.indexOf(':');
    const field = colonIdx === -1 ? line : line.slice(0, colonIdx);
    let value = colonIdx === -1 ? '' : line.slice(colonIdx + 1);
    if (value.startsWith(' ')) value = value.slice(1);

    currentEventBytes += Buffer.byteLength(value, 'utf8');
    if (currentEventBytes > maxEventBytes) {
      throw new LlmProviderError({
        errorClass: 'PAYLOAD_TOO_LARGE',
        message: `SSE event exceeded maxEventBytes (${maxEventBytes}).`,
      });
    }

    if (field === 'data') {
      dataLines.push(value);
    } else if (field === 'event') {
      eventName = value;
    } else if (field === 'id') {
      if (!value.includes('\0')) eventId = value;
    } else if (field === 'retry' && /^\d+$/.test(value)) {
      eventRetry = Number.parseInt(value, 10);
    }
    return undefined;
  };

  for await (const chunk of textChunks) {
    if (options.signal?.aborted) break;
    buffer += chunk;
    // Handle standalone '\r' or '\r\n' or '\n' without splitting a trailing '\r' across chunks
    let start = 0;
    for (let i = 0; i < buffer.length; i++) {
      const ch = buffer[i];
      if (ch === '\n') {
        const emitted = processLine(buffer.slice(start, i));
        if (emitted) yield emitted;
        start = i + 1;
      } else if (ch === '\r') {
        if (i + 1 >= buffer.length) {
          // Wait for next chunk in case '\n' follows '\r'
          break;
        }
        const emitted = processLine(buffer.slice(start, i));
        if (emitted) yield emitted;
        if (buffer[i + 1] === '\n') i++;
        start = i + 1;
      }
    }
    buffer = buffer.slice(start);
  }

  // Trailing line without final blank separator: flush cleanly only if non-empty
  if (!options.signal?.aborted && buffer.length > 0) {
    const emitted = processLine(buffer);
    if (emitted) yield emitted;
  }
  if (!options.signal?.aborted) {
    const finalEv = flushEvent();
    if (finalEv) yield finalEv;
  }
}

/**
 * Converts a Web ReadableStream<Uint8Array> into an AsyncIterable with guaranteed reader cancellation
 * and lock release on normal finish, abort, thrown error, or abandoned consumer iterator.
 */
export async function* readBodyChunks(
  body: ReadableStream<Uint8Array>,
  options: { signal?: AbortSignal; idleTimeoutMs?: number; firstChunkTimeoutMs?: number } = {},
): AsyncIterable<Uint8Array> {
  const reader = body.getReader();
  let sawFirst = false;
  let completed = false;
  const onAbort = () => {
    void reader
      .cancel(options.signal?.reason ?? new Error('Stream aborted'))
      .catch(() => undefined);
  };
  if (options.signal) {
    if (options.signal.aborted) {
      await reader
        .cancel(options.signal.reason ?? new Error('Stream aborted'))
        .catch(() => undefined);
      reader.releaseLock();
      return;
    }
    options.signal.addEventListener('abort', onAbort, { once: true });
  }

  try {
    while (true) {
      if (options.signal?.aborted) break;
      const waitMs = !sawFirst ? options.firstChunkTimeoutMs : options.idleTimeoutMs;
      let timer: ReturnType<typeof setTimeout> | undefined;
      let result: ReadableStreamReadResult<Uint8Array>;
      try {
        if (waitMs !== undefined && waitMs > 0) {
          result = await Promise.race([
            reader.read(),
            new Promise<never>((_res, rej) => {
              timer = setTimeout(() => {
                rej(
                  new LlmProviderError({
                    errorClass: 'TIMEOUT',
                    message: !sawFirst
                      ? `Stream time-to-first-output exceeded (${waitMs}ms).`
                      : `Stream idle timeout exceeded (${waitMs}ms).`,
                  }),
                );
              }, waitMs);
            }),
          ]);
        } else {
          result = await reader.read();
        }
      } finally {
        if (timer) clearTimeout(timer);
      }
      if (result.done) {
        completed = true;
        break;
      }
      if (result.value && result.value.byteLength > 0) {
        sawFirst = true;
        yield result.value;
      }
    }
  } finally {
    options.signal?.removeEventListener('abort', onAbort);
    if (!completed) {
      await reader.cancel().catch(() => undefined);
    }
    try {
      reader.releaseLock();
    } catch {
      // ignore if already released
    }
  }
}
