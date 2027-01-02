import * as http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { type LlmPricing, type LlmStreamEvent, type ModelCapabilities } from '@uiforge/contracts';
import {
  CostEstimator,
  LlmProviderError,
  OllamaLocalProviderAdapter,
  OpenAiCompatibleProviderAdapter,
  ProviderRegistry,
  ToolCallNormalizer,
  UIForgeLlmClient,
  assertSafeProviderEndpoint,
  consumeNormalizedStream,
  parseNdjsonObjects,
  parseSseEvents,
} from '../src/index.js';

function startLocalServer(handler: http.RequestListener): Promise<{
  url: string;
  close: () => Promise<void>;
}> {
  return new Promise((resolve) => {
    const server = http.createServer(handler);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address() as AddressInfo;
      resolve({
        url: `http://127.0.0.1:${addr.port}`,
        close: () =>
          new Promise<void>((done) => {
            server.closeAllConnections?.();
            server.close(() => done());
          }),
      });
    });
  });
}

const STREAM_MODEL: ModelCapabilities = {
  providerId: 'local-wire',
  modelId: 'wire-model-v1',
  textInput: 'VERIFIED',
  textOutput: 'VERIFIED',
  imageInput: 'UNSUPPORTED',
  toolCalling: 'VERIFIED',
  parallelToolCalling: 'VERIFIED',
  structuredOutputMode: 'NATIVE_STRICT_SCHEMA',
  streaming: 'VERIFIED',
  reasoningConfig: 'UNSUPPORTED',
  supportsTemperature: 'VERIFIED',
  contextWindowTokens: 32_768,
  maxOutputTokens: 4_096,
  isLocal: true,
  evidenceSource: 'local-http-wire-fixture',
};

describe('Phase 12 Forensic — Genuine Incremental Streaming (SSE & NDJSON) + Hardening', () => {
  const closers: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (closers.length > 0) {
      await closers.pop()!();
    }
  });

  it('SSE: emits first text_delta BEFORE server sends final chunk (proves non-buffered streaming)', async () => {
    let releaseTail!: () => void;
    const tailGate = new Promise<void>((res) => {
      releaseTail = res;
    });
    let sawStreamFlag = false;
    let sawIncludeUsage = false;

    const srv = await startLocalServer((req, res) => {
      let body = '';
      req.on('data', (d) => (body += String(d)));
      req.on('end', async () => {
        const parsed = JSON.parse(body);
        sawStreamFlag = parsed.stream === true;
        sawIncludeUsage = parsed.stream_options?.include_usage === true;
        res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' });
        res.write(': keep-alive comment\r\n\r\n');
        res.write('data: {"choices":[{"index":0,"delta":{"content":"first-"}}]}\r\n\r\n');
        await tailGate;
        res.write(
          'data: {"choices":[{"index":0,"delta":{"content":"second"},"finish_reason":"stop"}]}\n\n',
        );
        res.write(
          'data: {"choices":[],"usage":{"prompt_tokens":12,"completion_tokens":4,"total_tokens":16}}\n\n',
        );
        res.write('data: [DONE]\n\n');
        res.end();
      });
    });
    closers.push(srv.close);

    const adapter = new OpenAiCompatibleProviderAdapter({
      providerId: 'local-wire',
      baseUrl: srv.url,
      allowLocalHttp: true,
      isLocal: true,
      models: [STREAM_MODEL],
    });

    const ac = new AbortController();
    const iter = adapter
      .stream(
        {
          requestId: 'sse-live-1',
          providerId: 'local-wire',
          modelId: 'wire-model-v1',
          messages: [{ role: 'user', content: 'stream' }],
        },
        ac.signal,
      )
      [Symbol.asyncIterator]();

    const ev1 = await iter.next();
    expect(ev1.value?.type).toBe('stream_started');
    const ev2 = await iter.next();
    // Critical proof: ev2 arrived while tailGate is STILL locked!
    // A buffered invoke() wrapper deadlocks forever here.
    expect(ev2.value).toMatchObject({ type: 'text_delta', index: 0, delta: 'first-' });
    expect(sawStreamFlag).toBe(true);
    expect(sawIncludeUsage).toBe(true);

    releaseTail();
    const remaining: LlmStreamEvent[] = [];
    while (true) {
      const n = await iter.next();
      if (n.done) break;
      remaining.push(n.value);
    }
    expect(remaining.some((e) => e.type === 'text_delta' && e.delta === 'second')).toBe(true);
    expect(remaining.some((e) => e.type === 'usage_update' && e.usage.totalTokens === 16)).toBe(
      true,
    );
    expect(remaining.some((e) => e.type === 'finish' && e.finishReason === 'stop')).toBe(true);
    expect(remaining.some((e) => e.type === 'stream_completed' && e.complete === true)).toBe(true);
  }, 15_000);

  it('SSE: handles fragmented UTF-8 bytes and multi-tool-call argument assembly across chunks', async () => {
    const srv = await startLocalServer((_req, res) => {
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      const payload = [
        'data: {"choices":[{"index":0,"delta":{"content":"العربية 🚀"}}]}\r\n\r\n',
        'data: {"choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"id":"cA","function":{"name":"scan_project","arguments":"{\\"root"}}]}}]}\n\n',
        'data: {"choices":[{"index":0,"delta":{"tool_calls":[{"index":1,"id":"cB","function":{"name":"analyze_requirements","arguments":"{\\"input\\":"}}]}}]}\n\n',
        'data: {"choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"function":{"arguments":"Path\\":\\".\\"}"}}]}}]}\n\n',
        'data: {"choices":[{"index":0,"delta":{"tool_calls":[{"index":1,"function":{"arguments":"\\"hi\\"}"}}]},"finish_reason":"tool_calls"}]}\n\n',
        'data: [DONE]\n\n',
      ].join('');
      const bytes = Buffer.from(payload, 'utf8');
      // Deliberately slice every 3 bytes to split multi-byte UTF-8 and JSON boundaries!
      let offset = 0;
      const timer = setInterval(() => {
        if (offset >= bytes.length) {
          clearInterval(timer);
          res.end();
          return;
        }
        res.write(bytes.subarray(offset, offset + 3));
        offset += 3;
      }, 2);
    });
    closers.push(srv.close);

    const adapter = new OpenAiCompatibleProviderAdapter({
      providerId: 'local-wire',
      baseUrl: srv.url,
      allowLocalHttp: true,
      isLocal: true,
      models: [STREAM_MODEL],
    });
    const assembled = await consumeNormalizedStream(
      adapter.stream(
        {
          requestId: 'sse-frag',
          providerId: 'local-wire',
          modelId: 'wire-model-v1',
          messages: [{ role: 'user', content: 'multi' }],
        },
        new AbortController().signal,
      ),
      { requestId: 'sse-frag' },
    );
    expect(assembled.completedCleanly).toBe(true);
    expect(assembled.text).toBe('العربية 🚀');
    expect(assembled.finishReason).toBe('tool_calls');
    expect(assembled.rawToolCalls).toEqual([
      { callId: 'cA', toolName: 'scan_project', argumentsJson: '{"rootPath":"."}' },
      { callId: 'cB', toolName: 'analyze_requirements', argumentsJson: '{"input":"hi"}' },
    ]);
  }, 15_000);

  it('SSE: detects truncated stream (missing [DONE]), mid-stream error, and cancellation cleanly', async () => {
    const truncatedSrv = await startLocalServer((_req, res) => {
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      res.write('data: {"choices":[{"index":0,"delta":{"content":"half"}}]}\n\n');
      res.end();
    });
    closers.push(truncatedSrv.close);

    const truncAdapter = new OpenAiCompatibleProviderAdapter({
      providerId: 'local-wire',
      baseUrl: truncatedSrv.url,
      allowLocalHttp: true,
      isLocal: true,
      models: [STREAM_MODEL],
    });
    const trunc = await consumeNormalizedStream(
      truncAdapter.stream(
        {
          requestId: 't1',
          providerId: 'local-wire',
          modelId: 'wire-model-v1',
          messages: [{ role: 'user', content: 'x' }],
        },
        new AbortController().signal,
      ),
      { requestId: 't1' },
    );
    expect(trunc.completedCleanly).toBe(false);
    expect(trunc.finishReason).toBe('incomplete');

    const errSrv = await startLocalServer((_req, res) => {
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      res.write('data: {"error":{"message":"upstream overloaded"}}\n\n');
      res.end();
    });
    closers.push(errSrv.close);
    const errAdapter = new OpenAiCompatibleProviderAdapter({
      providerId: 'local-wire',
      baseUrl: errSrv.url,
      allowLocalHttp: true,
      isLocal: true,
      models: [STREAM_MODEL],
    });
    const errRes = await consumeNormalizedStream(
      errAdapter.stream(
        {
          requestId: 'e1',
          providerId: 'local-wire',
          modelId: 'wire-model-v1',
          messages: [{ role: 'user', content: 'x' }],
        },
        new AbortController().signal,
      ),
      { requestId: 'e1' },
    );
    expect(errRes.completedCleanly).toBe(false);
    expect(errRes.finishReason).toBe('error');

    let serverClosed = false;
    const cancelSrv = await startLocalServer((_req, res) => {
      res.on('close', () => {
        serverClosed = true;
      });
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      res.write('data: {"choices":[{"index":0,"delta":{"content":"a"}}]}\n\n');
      const iv = setInterval(() => {
        if (!res.destroyed) res.write(': ping\n\n');
        else clearInterval(iv);
      }, 20);
    });
    closers.push(cancelSrv.close);
    const cancelAdapter = new OpenAiCompatibleProviderAdapter({
      providerId: 'local-wire',
      baseUrl: cancelSrv.url,
      allowLocalHttp: true,
      isLocal: true,
      models: [STREAM_MODEL],
    });
    const ac = new AbortController();
    const it2 = cancelAdapter
      .stream(
        {
          requestId: 'ab1',
          providerId: 'local-wire',
          modelId: 'wire-model-v1',
          messages: [{ role: 'user', content: 'x' }],
        },
        ac.signal,
      )
      [Symbol.asyncIterator]();
    await it2.next(); // stream_started
    await it2.next(); // text_delta 'a'
    ac.abort();
    await it2.return?.();
    await new Promise((r) => setTimeout(r, 80));
    expect(serverClosed).toBe(true);
  }, 15_000);

  it('SSE: abandoned consumer iterator cancels stream without leaking server connection', async () => {
    let closed = false;
    const srv = await startLocalServer((_req, res) => {
      res.on('close', () => {
        closed = true;
      });
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      res.write('data: {"choices":[{"index":0,"delta":{"content":"early"}}]}\n\n');
      const iv = setInterval(() => {
        if (!res.destroyed)
          res.write('data: {"choices":[{"index":0,"delta":{"content":"."}}]}\n\n');
        else clearInterval(iv);
      }, 25);
    });
    closers.push(srv.close);

    const adapter = new OpenAiCompatibleProviderAdapter({
      providerId: 'local-wire',
      baseUrl: srv.url,
      allowLocalHttp: true,
      isLocal: true,
      models: [STREAM_MODEL],
    });
    for await (const ev of adapter.stream(
      {
        requestId: 'abandon',
        providerId: 'local-wire',
        modelId: 'wire-model-v1',
        messages: [{ role: 'user', content: 'x' }],
      },
      new AbortController().signal,
    )) {
      if (ev.type === 'text_delta') break;
    }
    await new Promise((r) => setTimeout(r, 80));
    expect(closed).toBe(true);
  }, 15_000);

  it('SSE: parser supports multiline data fields, comments, standalone CR, and maxEventBytes', async () => {
    async function* chunks() {
      yield ': comment\r';
      yield 'event: custom\r\n';
      yield 'id: 42\n';
      yield 'data: line1\n';
      yield 'data: line2\n\n';
    }
    const events = [];
    for await (const ev of parseSseEvents(chunks())) events.push(ev);
    expect(events).toEqual([{ event: 'custom', id: '42', data: 'line1\nline2' }]);

    async function* big() {
      yield `data: ${'x'.repeat(200)}\n\n`;
    }
    await expect(async () => {
      for await (const _e of parseSseEvents(big(), { maxEventBytes: 50 })) {
        // consume
      }
    }).rejects.toMatchObject({ errorClass: 'PAYLOAD_TOO_LARGE' });
  });

  it('Ollama NDJSON: streams incrementally before done:true, parses object tool_calls, and rejects missing done', async () => {
    let releaseTail!: () => void;
    const tailGate = new Promise<void>((res) => {
      releaseTail = res;
    });
    let sawStreamTrue = false;

    const srv = await startLocalServer((req, res) => {
      let body = '';
      req.on('data', (d) => (body += String(d)));
      req.on('end', async () => {
        sawStreamTrue = JSON.parse(body).stream === true;
        res.writeHead(200, { 'content-type': 'application/x-ndjson' });
        res.write(
          `${JSON.stringify({ message: { role: 'assistant', content: 'hi-' }, done: false })}\n`,
        );
        await tailGate;
        res.write(
          `${JSON.stringify({
            message: {
              role: 'assistant',
              content: 'ollama',
              tool_calls: [{ function: { name: 'scan_project', arguments: { rootPath: '.' } } }],
            },
            done: false,
          })}\n`,
        );
        res.write(
          `${JSON.stringify({ message: { content: '' }, done: true, done_reason: 'stop', prompt_eval_count: 14, eval_count: 6 })}\n`,
        );
        res.end();
      });
    });
    closers.push(srv.close);

    const ollama = new OllamaLocalProviderAdapter({
      providerId: 'local-wire',
      baseUrl: srv.url,
      models: [STREAM_MODEL],
    });
    const iter = ollama
      .stream(
        {
          requestId: 'ol-1',
          providerId: 'local-wire',
          modelId: 'wire-model-v1',
          messages: [{ role: 'user', content: 'hi' }],
        },
        new AbortController().signal,
      )
      [Symbol.asyncIterator]();
    await iter.next(); // stream_started
    const first = await iter.next();
    expect(first.value).toMatchObject({ type: 'text_delta', delta: 'hi-' });
    expect(sawStreamTrue).toBe(true);
    releaseTail();

    const rest: LlmStreamEvent[] = [];
    while (true) {
      const n = await iter.next();
      if (n.done) break;
      rest.push(n.value);
    }
    expect(
      rest.some((e) => e.type === 'tool_call_delta' && e.argsDelta === '{"rootPath":"."}'),
    ).toBe(true);
    expect(rest.some((e) => e.type === 'usage_update' && e.usage.totalTokens === 20)).toBe(true);
    expect(rest.some((e) => e.type === 'stream_completed' && e.complete === true)).toBe(true);

    // Truncated NDJSON without done:true MUST NOT report complete
    const truncSrv = await startLocalServer((_req, res) => {
      res.writeHead(200, { 'content-type': 'application/x-ndjson' });
      res.write(`${JSON.stringify({ message: { content: 'cut' }, done: false })}\n`);
      res.end();
    });
    closers.push(truncSrv.close);
    const truncOllama = new OllamaLocalProviderAdapter({
      providerId: 'local-wire',
      baseUrl: truncSrv.url,
      models: [STREAM_MODEL],
    });
    const truncRes = await consumeNormalizedStream(
      truncOllama.stream(
        {
          requestId: 'ol-trunc',
          providerId: 'local-wire',
          modelId: 'wire-model-v1',
          messages: [{ role: 'user', content: 'x' }],
        },
        new AbortController().signal,
      ),
      { requestId: 'ol-trunc' },
    );
    expect(truncRes.completedCleanly).toBe(false);
    expect(truncRes.finishReason).toBe('incomplete');

    // Malformed NDJSON throws PARTIAL_STREAM_FAILURE
    async function* badNdjson() {
      yield '{"ok":true}\n{broken\n';
    }
    await expect(async () => {
      for await (const _o of parseNdjsonObjects(badNdjson())) {
        // consume
      }
    }).rejects.toMatchObject({ errorClass: 'PARTIAL_STREAM_FAILURE' });
  }, 15_000);

  it('blocks HTTP 302 redirects on both OpenAI-compatible and Ollama adapters (SSRF defense)', async () => {
    const redirSrv = await startLocalServer((_req, res) => {
      res.writeHead(302, { location: 'http://169.254.169.254/latest/meta-data/' });
      res.end();
    });
    closers.push(redirSrv.close);

    const oa = new OpenAiCompatibleProviderAdapter({
      baseUrl: redirSrv.url,
      allowLocalHttp: true,
      isLocal: true,
    });
    await expect(
      oa.invoke(
        {
          providerId: 'openai-compatible',
          modelId: 'm',
          messages: [{ role: 'user', content: 'hi' }],
        },
        new AbortController().signal,
      ),
    ).rejects.toMatchObject({ errorClass: 'ENDPOINT_REJECTED' });

    const ol = new OllamaLocalProviderAdapter({ baseUrl: redirSrv.url });
    await expect(
      ol.invoke(
        { providerId: 'ollama-local', modelId: 'm', messages: [{ role: 'user', content: 'hi' }] },
        new AbortController().signal,
      ),
    ).rejects.toMatchObject({ errorClass: 'ENDPOINT_REJECTED' });
  });

  it('SSRF hardens IPv4-mapped IPv6, CGNAT, 127.0.0.2 remote, trailing-dot localhost, and invalid ports', () => {
    expect(() => assertSafeProviderEndpoint('https://[::ffff:169.254.169.254]', false)).toThrow(
      LlmProviderError,
    );
    expect(() => assertSafeProviderEndpoint('https://[::ffff:127.0.0.1]', false)).toThrow(
      LlmProviderError,
    );
    expect(() => assertSafeProviderEndpoint('https://100.64.0.1', false)).toThrow(LlmProviderError);
    expect(() => assertSafeProviderEndpoint('https://0.0.0.0', false)).toThrow(LlmProviderError);
    expect(() => assertSafeProviderEndpoint('http://localhost.:11434', false)).toThrow(
      LlmProviderError,
    );
    expect(() => assertSafeProviderEndpoint('http://127.0.0.2:11434', false)).toThrow(
      LlmProviderError,
    );
    expect(() => assertSafeProviderEndpoint('http://127.0.0.2:11434', true)).not.toThrow();
    expect(() => assertSafeProviderEndpoint('https://api.example.com:0', false)).toThrow(
      LlmProviderError,
    );
  });

  it('keeps text_delta and structured_delta indices distinct in consumeNormalizedStream', async () => {
    async function* gen(): AsyncIterable<LlmStreamEvent> {
      yield { type: 'text_delta', requestId: 'd1', index: 0, delta: 'A' };
      yield { type: 'structured_delta', requestId: 'd1', index: 0, delta: 'B' };
      yield { type: 'finish', requestId: 'd1', finishReason: 'stop' };
      yield { type: 'stream_completed', requestId: 'd1', complete: true };
    }
    const res = await consumeNormalizedStream(gen(), { requestId: 'd1' });
    expect(res.text).toBe('AB');
  });

  it('rejects identical callId with conflicting payload in ToolCallNormalizer', () => {
    const norm = new ToolCallNormalizer();
    const tools = [
      {
        name: 'scan_project',
        description: 'scan',
        inputSchema: z.object({ rootPath: z.string() }),
        jsonSchema: {},
        mutatesState: false,
      },
    ];
    const [ok] = norm.normalize({
      providerId: 'p1',
      requestId: 'r1',
      rawCalls: [{ callId: 'same', toolName: 'scan_project', argumentsJson: '{"rootPath":"a"}' }],
      registeredTools: tools,
    });
    const [conflict] = norm.normalize({
      providerId: 'p1',
      requestId: 'r2',
      rawCalls: [{ callId: 'same', toolName: 'scan_project', argumentsJson: '{"rootPath":"b"}' }],
      registeredTools: tools,
    });
    expect(ok?.executionStatus).toBe('NORMALIZED_PENDING_AUTH');
    expect(conflict?.executionStatus).toBe('REJECTED_DUPLICATE');
  });

  it('CostEstimator uses BigInt precision, rejects overflow/non-integer tokens, and distinguishes $0 from UNKNOWN_COST', () => {
    const zeroPricing: LlmPricing = {
      providerId: 'free-tier',
      modelId: 'm0',
      currency: 'USD',
      pricingVersion: 'v0',
      source: 'explicit-zero',
      effectiveDate: '2027-01-02',
      inputMicroUsdPer1M: 0,
      outputMicroUsdPer1M: 0,
    };
    const est = new CostEstimator([zeroPricing]);
    const free = est.estimate({
      providerId: 'free-tier',
      modelId: 'm0',
      isLocal: false,
      usage: { status: 'PROVIDER_REPORTED', inputTokens: 1000, outputTokens: 500 },
    });
    expect(free.status).toBe('ESTIMATED');
    expect(free.estimatedMicroUsd).toBe(0);

    const unk = est.estimate({
      providerId: 'unpriced',
      modelId: 'm1',
      isLocal: false,
      usage: { status: 'PROVIDER_REPORTED', inputTokens: 1000, outputTokens: 500 },
    });
    expect(unk.status).toBe('UNKNOWN_COST');
    expect(unk.estimatedMicroUsd).toBeUndefined();

    expect(() =>
      est.estimate({
        providerId: 'free-tier',
        modelId: 'm0',
        isLocal: false,
        usage: { status: 'PROVIDER_REPORTED', inputTokens: 1.5, outputTokens: 10 },
      }),
    ).toThrow(LlmProviderError);

    const hugePricing: LlmPricing = {
      providerId: 'huge',
      modelId: 'mh',
      currency: 'USD',
      pricingVersion: 'vh',
      source: 'overflow-test',
      effectiveDate: '2027-01-02',
      inputMicroUsdPer1M: 1_000_000_000_000,
      outputMicroUsdPer1M: 1_000_000_000_000,
    };
    const est2 = new CostEstimator([hugePricing]);
    expect(() =>
      est2.estimate({
        providerId: 'huge',
        modelId: 'mh',
        isLocal: false,
        usage: { status: 'PROVIDER_REPORTED', inputTokens: 10_000_000_000, outputTokens: 1 },
      }),
    ).toThrow(/MAX_SAFE_INTEGER/);
  });

  it('UIForgeLlmClient.stream enforces structuredOutput completeness even when partial JSON parses validly', async () => {
    const truncSrv = await startLocalServer((_req, res) => {
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      // Valid JSON object, but stream ends prematurely without finish_reason or [DONE]!
      res.write('data: {"choices":[{"index":0,"delta":{"content":"{\\"ok\\":true}"}}]}\n\n');
      res.end();
    });
    closers.push(truncSrv.close);

    const reg = new ProviderRegistry();
    reg.register(
      new OpenAiCompatibleProviderAdapter({
        providerId: 'local-wire',
        baseUrl: truncSrv.url,
        allowLocalHttp: true,
        isLocal: true,
        models: [STREAM_MODEL],
      }),
    );
    const client = new UIForgeLlmClient(reg);
    await expect(
      client.stream({
        providerId: 'local-wire',
        modelId: 'wire-model-v1',
        messages: [{ role: 'user', content: 'json' }],
        structuredOutput: { name: 'out', schema: z.object({ ok: z.boolean() }), jsonSchema: {} },
      }),
    ).rejects.toMatchObject({ errorClass: 'SCHEMA_VALIDATION_FAILED' });
  });
});
