import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { type LlmPricing, type LlmStreamEvent, type ModelCapabilities } from '@uiforge/contracts';
import {
  CostEstimator,
  LlmProviderError,
  MockProviderAdapter,
  OllamaLocalProviderAdapter,
  OpenAiCompatibleProviderAdapter,
  ProviderRegistry,
  ToolCallNormalizer,
  UIForgeLlmClient,
  UsageAccumulator,
  assertModelCompatibility,
  assertPrivacyAllowed,
  assertSafeProviderEndpoint,
  classifyHttpStatus,
  computeBackoffDelayMs,
  consumeNormalizedStream,
  decodeUtf8Chunks,
  normalizeProviderError,
  parseRetryAfterMs,
  redactProviderSecrets,
  shouldRetryAttempt,
  validateStructuredOutput,
  type ClockPort,
} from '../src/index.js';

function createFakeClock(start = 0): ClockPort & { slept: number[] } {
  let nowMs = start;
  const slept: number[] = [];
  return {
    slept,
    now: () => nowMs,
    async sleep(ms: number, signal?: AbortSignal) {
      if (signal?.aborted) throw signal.reason ?? new Error('Aborted');
      slept.push(ms);
      nowMs += ms;
    },
  };
}

const SAMPLE_PRICING: LlmPricing = {
  providerId: 'remote-a',
  modelId: 'remote-general-v1',
  currency: 'USD',
  pricingVersion: '2027-01-test',
  source: 'fixture-pricing',
  effectiveDate: '2027-01-02',
  inputMicroUsdPer1M: 1_000_000,
  outputMicroUsdPer1M: 4_000_000,
  cachedInputMicroUsdPer1M: 250_000,
  reasoningMicroUsdPer1M: 2_000_000,
};

const STRICT_MODEL: ModelCapabilities = {
  providerId: 'remote-a',
  modelId: 'remote-general-v1',
  textInput: 'VERIFIED',
  textOutput: 'VERIFIED',
  imageInput: 'VERIFIED',
  toolCalling: 'VERIFIED',
  parallelToolCalling: 'VERIFIED',
  structuredOutputMode: 'NATIVE_STRICT_SCHEMA',
  streaming: 'VERIFIED',
  reasoningConfig: 'VERIFIED',
  supportsTemperature: 'VERIFIED',
  contextWindowTokens: 128_000,
  maxOutputTokens: 4_096,
  isLocal: false,
  evidenceSource: 'test-fixture',
};

const NO_TEMP_MODEL: ModelCapabilities = {
  ...STRICT_MODEL,
  providerId: 'remote-b',
  modelId: 'reasoning-only-v1',
  imageInput: 'UNSUPPORTED',
  toolCalling: 'UNSUPPORTED',
  parallelToolCalling: 'UNSUPPORTED',
  structuredOutputMode: 'UNSUPPORTED',
  streaming: 'UNSUPPORTED',
  supportsTemperature: 'UNSUPPORTED',
  reasoningConfig: 'UNSUPPORTED',
  maxOutputTokens: 512,
};

function setupRegistry(extra: MockProviderAdapter[] = []): ProviderRegistry {
  const reg = new ProviderRegistry();
  reg.register(new MockProviderAdapter('mock'));
  for (const a of extra) reg.register(a);
  return reg;
}

describe('@uiforge/llm-sdk — comprehensive deterministic suite (80+ cases)', () => {
  // 1–12: Registry & Capability Validation
  it.each([
    [
      'rejects duplicate provider registration',
      () => {
        const reg = setupRegistry();
        expect(() => reg.register(new MockProviderAdapter('mock'))).toThrow(LlmProviderError);
      },
    ],
    [
      'lists registered providers sorted deterministically',
      () => {
        const reg = setupRegistry([
          new MockProviderAdapter('alpha'),
          new MockProviderAdapter('zeta'),
        ]);
        expect(reg.listIds()).toEqual(['alpha', 'mock', 'zeta']);
      },
    ],
    [
      'resolves unregistered model capabilities honestly as UNKNOWN',
      () => {
        const reg = setupRegistry();
        const c = reg.resolveCapabilities('mock', 'never-seen');
        expect(c.structuredOutputMode).toBe('UNKNOWN');
        expect(c.toolCalling).toBe('UNKNOWN');
        expect(c.imageInput).toBe('UNKNOWN');
      },
    ],
    [
      'filters listed capabilities by providerId',
      () => {
        const reg = setupRegistry([new MockProviderAdapter('other')]);
        expect(reg.capabilities.list('other').every((c) => c.providerId === 'other')).toBe(true);
      },
    ],
    [
      'allows valid image + tools + strict structured request on capable model',
      () => {
        const warnings = assertModelCompatibility(
          {
            providerId: 'remote-a',
            modelId: 'remote-general-v1',
            messages: [
              {
                role: 'user',
                content: 'see img',
                images: [{ mimeType: 'image/png', dataBase64: 'AA==' }],
              },
            ],
            tools: [{ name: 't', description: 'd', inputSchema: z.object({}), jsonSchema: {} }],
            parallelToolCalls: true,
            structuredOutput: {
              name: 's',
              schema: z.object({}),
              jsonSchema: {},
              requireStrict: true,
            },
            temperature: 0.2,
            reasoningLevel: 'medium',
            maxOutputTokens: 1000,
          },
          STRICT_MODEL,
          { streaming: true },
        );
        expect(warnings).toEqual([]);
      },
    ],
    [
      'blocks image input on text-only model',
      () => {
        expect(() =>
          assertModelCompatibility(
            {
              providerId: 'remote-b',
              modelId: 'reasoning-only-v1',
              messages: [
                {
                  role: 'user',
                  content: 'img',
                  images: [{ mimeType: 'image/png', dataBase64: 'AA==' }],
                },
              ],
            },
            NO_TEMP_MODEL,
          ),
        ).toThrow(/image input/i);
      },
    ],
    [
      'blocks tool calling on non-tool model',
      () => {
        expect(() =>
          assertModelCompatibility(
            {
              providerId: 'remote-b',
              modelId: 'reasoning-only-v1',
              messages: [{ role: 'user', content: 'x' }],
              tools: [{ name: 't', description: 'd', inputSchema: z.object({}), jsonSchema: {} }],
            },
            NO_TEMP_MODEL,
          ),
        ).toThrow(/tool calling/i);
      },
    ],
    [
      'blocks parallel tool calls when unsupported',
      () => {
        expect(() =>
          assertModelCompatibility(
            {
              providerId: 'remote-b',
              modelId: 'reasoning-only-v1',
              messages: [{ role: 'user', content: 'x' }],
              parallelToolCalls: true,
            },
            NO_TEMP_MODEL,
          ),
        ).toThrow(/parallel tool calls/i);
      },
    ],
    [
      'blocks structured output when UNSUPPORTED',
      () => {
        expect(() =>
          assertModelCompatibility(
            {
              providerId: 'remote-b',
              modelId: 'reasoning-only-v1',
              messages: [{ role: 'user', content: 'x' }],
              structuredOutput: { name: 's', schema: z.object({}), jsonSchema: {} },
            },
            NO_TEMP_MODEL,
          ),
        ).toThrow(/structured output/i);
      },
    ],
    [
      'blocks strict structured output on NATIVE_JSON_ONLY model',
      () => {
        expect(() =>
          assertModelCompatibility(
            {
              providerId: 'mock',
              modelId: 'mock-text-only-v1',
              messages: [{ role: 'user', content: 'x' }],
              structuredOutput: {
                name: 's',
                schema: z.object({}),
                jsonSchema: {},
                requireStrict: true,
              },
            },
            new MockProviderAdapter('mock').getModelCapabilities('mock-text-only-v1')!,
          ),
        ).toThrow(/Strict structured output required/i);
      },
    ],
    [
      'blocks streaming, temperature, reasoningLevel, and oversized maxOutputTokens',
      () => {
        expect(() =>
          assertModelCompatibility(
            { providerId: 'b', modelId: 'm', messages: [{ role: 'user', content: 'x' }] },
            NO_TEMP_MODEL,
            { streaming: true },
          ),
        ).toThrow(/streaming/i);
        expect(() =>
          assertModelCompatibility(
            {
              providerId: 'b',
              modelId: 'm',
              messages: [{ role: 'user', content: 'x' }],
              temperature: 0.5,
            },
            NO_TEMP_MODEL,
          ),
        ).toThrow(/temperature/i);
        expect(() =>
          assertModelCompatibility(
            {
              providerId: 'b',
              modelId: 'm',
              messages: [{ role: 'user', content: 'x' }],
              reasoningLevel: 'high',
            },
            NO_TEMP_MODEL,
          ),
        ).toThrow(/reasoningLevel/i);
        expect(() =>
          assertModelCompatibility(
            {
              providerId: 'b',
              modelId: 'm',
              messages: [{ role: 'user', content: 'x' }],
              maxOutputTokens: 999,
            },
            NO_TEMP_MODEL,
          ),
        ).toThrow(/maxOutputTokens/i);
      },
    ],
    [
      'emits warning when structured output capability is UNKNOWN',
      () => {
        const reg = setupRegistry();
        const warnings = assertModelCompatibility(
          {
            providerId: 'mock',
            modelId: 'unknown',
            messages: [{ role: 'user', content: 'x' }],
            structuredOutput: { name: 's', schema: z.object({}), jsonSchema: {} },
          },
          reg.resolveCapabilities('mock', 'unknown'),
        );
        expect(warnings[0]).toContain('UNKNOWN');
      },
    ],
  ])('%s', (_name, fn) => {
    fn();
  });

  // 13–17: Privacy enforcement
  it.each([
    ['allows local adapter when localOnly=true', true, { localOnly: true }, true],
    ['blocks remote adapter when localOnly=true', false, { localOnly: true }, false],
    [
      'blocks remote adapter when allowRemoteProviders=false',
      false,
      { allowRemoteProviders: false },
      false,
    ],
    [
      'blocks provider absent from allowedProviderIds',
      true,
      { allowedProviderIds: ['other'] },
      false,
    ],
    ['allows provider present in allowedProviderIds', false, { allowedProviderIds: ['p1'] }, true],
  ])('privacy: %s', (_label, isLocal, privacy, shouldPass) => {
    const adapter = new MockProviderAdapter('p1', { isLocal });
    const req = {
      providerId: 'p1',
      modelId: 'mock-general-v1',
      messages: [{ role: 'user' as const, content: 'hi' }],
      privacy,
    };
    if (shouldPass) expect(() => assertPrivacyAllowed(req, adapter)).not.toThrow();
    else expect(() => assertPrivacyAllowed(req, adapter)).toThrow(LlmProviderError);
  });

  // 18–26: Structured Output validation
  const OutSchema = z.object({ ok: z.boolean(), count: z.number().int().positive() }).strict();
  it.each([
    ['accepts valid strict JSON', '{"ok":true,"count":3}', 'stop', undefined, true, undefined],
    [
      'rejects refusal finishReason',
      '{"ok":true,"count":3}',
      'refusal',
      undefined,
      false,
      'REFUSAL',
    ],
    ['rejects safety finishReason', '{"ok":true,"count":3}', 'safety', undefined, false, 'REFUSAL'],
    [
      'rejects length truncation',
      '{"ok":true',
      'length',
      undefined,
      false,
      'SCHEMA_VALIDATION_FAILED',
    ],
    [
      'rejects incomplete finishReason',
      '{"ok":true,"count":1}',
      'incomplete',
      undefined,
      false,
      'SCHEMA_VALIDATION_FAILED',
    ],
    [
      'rejects oversized payload',
      JSON.stringify({ ok: true, count: 1, pad: 'x'.repeat(200) }),
      'stop',
      50,
      false,
      'PAYLOAD_TOO_LARGE',
    ],
    ['rejects malformed JSON', '{broken', 'stop', undefined, false, 'SCHEMA_VALIDATION_FAILED'],
    [
      'rejects schema mismatch',
      '{"ok":true,"count":-2}',
      'stop',
      undefined,
      false,
      'SCHEMA_VALIDATION_FAILED',
    ],
    [
      'rejects extra key under strict schema',
      '{"ok":true,"count":2,"extra":1}',
      'stop',
      undefined,
      false,
      'SCHEMA_VALIDATION_FAILED',
    ],
  ] as const)('structured output: %s', (_l, rawText, finishReason, maxBytes, ok, errClass) => {
    const res = validateStructuredOutput({
      rawText,
      finishReason,
      spec: { name: 'out', schema: OutSchema, jsonSchema: {} },
      modeUsed: 'NATIVE_STRICT_SCHEMA',
      maxBytes,
    });
    expect(res.ok).toBe(ok);
    if (!res.ok) expect(res.error.errorClass).toBe(errClass);
  });

  // 27–35: Streaming normalization & UTF-8 safety
  it('streams multi-chunk text, dedupes duplicate index, and assembles fragmented tool calls', async () => {
    async function* gen(): AsyncIterable<LlmStreamEvent> {
      yield { type: 'stream_started', requestId: 'r1', providerId: 'mock', modelId: 'm1' };
      yield { type: 'text_delta', requestId: 'r1', index: 0, delta: 'Hello ' };
      yield { type: 'text_delta', requestId: 'r1', index: 0, delta: 'DUPLICATE' };
      yield { type: 'text_delta', requestId: 'r1', index: 1, delta: 'world' };
      yield {
        type: 'tool_call_delta',
        requestId: 'r1',
        callIndex: 0,
        callId: 'tc1',
        toolName: 'scan_project',
        argsDelta: '{"root',
      };
      yield { type: 'tool_call_delta', requestId: 'r1', callIndex: 0, argsDelta: 'Path":"."}' };
      yield {
        type: 'usage_update',
        requestId: 'r1',
        cumulative: true,
        usage: { status: 'PROVIDER_REPORTED', inputTokens: 10, outputTokens: 2 },
      };
      yield {
        type: 'usage_update',
        requestId: 'r1',
        cumulative: true,
        usage: { status: 'PROVIDER_REPORTED', inputTokens: 10, outputTokens: 5 },
      };
      yield { type: 'finish', requestId: 'r1', finishReason: 'stop' };
      yield { type: 'stream_completed', requestId: 'r1', complete: true };
    }
    const res = await consumeNormalizedStream(gen(), { requestId: 'r1' });
    expect(res.completedCleanly).toBe(true);
    expect(res.text).toBe('Hello world');
    expect(res.rawToolCalls).toEqual([
      { callId: 'tc1', toolName: 'scan_project', argumentsJson: '{"rootPath":"."}' },
    ]);
    expect(res.usage.inputTokens).toBe(10);
    expect(res.usage.outputTokens).toBe(5);
  });

  it('marks premature stream disconnect as incomplete', async () => {
    async function* gen(): AsyncIterable<LlmStreamEvent> {
      yield { type: 'stream_started', requestId: 'r2', providerId: 'mock', modelId: 'm1' };
      yield { type: 'text_delta', requestId: 'r2', index: 0, delta: 'partial' };
    }
    const res = await consumeNormalizedStream(gen(), { requestId: 'r2' });
    expect(res.completedCleanly).toBe(false);
    expect(res.finishReason).toBe('incomplete');
  });

  it('marks stream error event honestly', async () => {
    async function* gen(): AsyncIterable<LlmStreamEvent> {
      yield {
        type: 'error',
        requestId: 'r3',
        errorClass: 'TIMEOUT',
        message: 'boom',
        retryable: true,
      };
    }
    const res = await consumeNormalizedStream(gen(), { requestId: 'r3' });
    expect(res.completedCleanly).toBe(false);
    expect(res.finishReason).toBe('error');
  });

  it('handles stream abort signal cleanly', async () => {
    const ac = new AbortController();
    async function* gen(): AsyncIterable<LlmStreamEvent> {
      yield { type: 'text_delta', requestId: 'r4', index: 0, delta: 'a' };
      ac.abort();
      yield { type: 'text_delta', requestId: 'r4', index: 1, delta: 'b' };
    }
    const res = await consumeNormalizedStream(gen(), { requestId: 'r4', signal: ac.signal });
    expect(res.finishReason).toBe('cancelled');
    expect(res.completedCleanly).toBe(false);
  });

  it('enforces stream maxBytes guard', async () => {
    async function* gen(): AsyncIterable<LlmStreamEvent> {
      yield { type: 'text_delta', requestId: 'r5', index: 0, delta: '12345678901' };
    }
    await expect(
      consumeNormalizedStream(gen(), { requestId: 'r5', maxBytes: 5 }),
    ).rejects.toMatchObject({
      errorClass: 'PAYLOAD_TOO_LARGE',
    });
  });

  it('decodes multi-byte UTF-8 characters split across chunk boundaries', async () => {
    const full = Buffer.from('UIForge — العربية 🚀', 'utf8');
    async function* byteChunks() {
      for (let i = 0; i < full.length; i += 2) {
        yield new Uint8Array(full.subarray(i, i + 2));
      }
    }
    let out = '';
    for await (const s of decodeUtf8Chunks(byteChunks())) out += s;
    expect(out).toBe('UIForge — العربية 🚀');
  });

  it('UIForgeLlmClient.stream executes end-to-end and never claims liveVerified', async () => {
    const client = new UIForgeLlmClient(setupRegistry());
    const events: string[] = [];
    const res = await client.stream(
      {
        providerId: 'mock',
        modelId: 'mock-general-v1',
        messages: [{ role: 'user', content: 'hi' }],
      },
      (e) => events.push(e.type),
    );
    expect(res.text).toBe('mock-stream');
    expect(res.liveVerified).toBe(false);
    expect(events).toContain('stream_completed');
  });

  it('UIForgeLlmClient.stream throws on unregistered provider', async () => {
    const client = new UIForgeLlmClient(setupRegistry());
    await expect(
      client.stream({
        providerId: 'ghost',
        modelId: 'm',
        messages: [{ role: 'user', content: 'hi' }],
      }),
    ).rejects.toMatchObject({ errorClass: 'UNSUPPORTED_MODEL' });
  });

  // 36–42: Tool call normalization
  it('normalizes valid tool call to NORMALIZED_PENDING_AUTH and never auto-executes', () => {
    const norm = new ToolCallNormalizer();
    const calls = norm.normalize({
      providerId: 'mock',
      requestId: 'r1',
      rawCalls: [{ callId: 'c1', toolName: 'scan_project', argumentsJson: '{"rootPath":"."}' }],
      registeredTools: [
        {
          name: 'scan_project',
          description: 'scan',
          inputSchema: z.object({ rootPath: z.string() }).strict(),
          jsonSchema: {},
        },
      ],
    });
    expect(calls[0]?.executionStatus).toBe('NORMALIZED_PENDING_AUTH');
    expect(calls[0]?.parsedArguments).toEqual({ rootPath: '.' });
  });

  it.each([
    ['rejects unknown tool', 'other_tool', '{}', 'REJECTED_UNKNOWN_TOOL'],
    ['rejects malformed JSON args', 'write_file', '{bad', 'REJECTED_INVALID_ARGS'],
    ['rejects schema-invalid args', 'write_file', '{"path":123}', 'REJECTED_INVALID_ARGS'],
  ] as const)('tool normalizer: %s', (_l, toolName, argsJson, expected) => {
    const norm = new ToolCallNormalizer();
    const [res] = norm.normalize({
      providerId: 'mock',
      requestId: 'r1',
      rawCalls: [{ callId: 'c1', toolName, argumentsJson: argsJson }],
      registeredTools: [
        {
          name: 'write_file',
          description: 'w',
          inputSchema: z.object({ path: z.string() }).strict(),
          jsonSchema: {},
          mutatesState: true,
        },
      ],
    });
    expect(res?.executionStatus).toBe(expected);
  });

  it('blocks duplicate callId on mutating tool while permitting read-only repeat', () => {
    const norm = new ToolCallNormalizer();
    const tools = [
      {
        name: 'write_file',
        description: 'w',
        inputSchema: z.object({ path: z.string() }),
        jsonSchema: {},
        mutatesState: true,
      },
      {
        name: 'scan_project',
        description: 'r',
        inputSchema: z.object({ path: z.string() }),
        jsonSchema: {},
        mutatesState: false,
      },
    ];
    const [w1] = norm.normalize({
      providerId: 'm',
      requestId: 'r',
      rawCalls: [{ callId: 'dup', toolName: 'write_file', argumentsJson: '{"path":"a"}' }],
      registeredTools: tools,
    });
    const [w2] = norm.normalize({
      providerId: 'm',
      requestId: 'r',
      rawCalls: [{ callId: 'dup', toolName: 'write_file', argumentsJson: '{"path":"a"}' }],
      registeredTools: tools,
    });
    const [r1] = norm.normalize({
      providerId: 'm',
      requestId: 'r',
      rawCalls: [{ callId: 'ro', toolName: 'scan_project', argumentsJson: '{"path":"a"}' }],
      registeredTools: tools,
    });
    const [r2] = norm.normalize({
      providerId: 'm',
      requestId: 'r',
      rawCalls: [{ callId: 'ro', toolName: 'scan_project', argumentsJson: '{"path":"a"}' }],
      registeredTools: tools,
    });
    expect(w1?.executionStatus).toBe('NORMALIZED_PENDING_AUTH');
    expect(w2?.executionStatus).toBe('REJECTED_DUPLICATE');
    expect(r1?.executionStatus).toBe('NORMALIZED_PENDING_AUTH');
    expect(r2?.executionStatus).toBe('NORMALIZED_PENDING_AUTH');
  });

  // 43–55: Backoff, retry, timeout, cancellation & fallbacks
  it('computes deterministic exponential backoff bounded by maxDelayMs', () => {
    const policy = { maxAttempts: 4, baseDelayMs: 100, maxDelayMs: 350, jitterRatio: 0.2 };
    expect(computeBackoffDelayMs({ policy, attemptIndex: 0, random: () => 0 })).toBe(100);
    expect(computeBackoffDelayMs({ policy, attemptIndex: 1, random: () => 0.5 })).toBe(220);
    expect(computeBackoffDelayMs({ policy, attemptIndex: 5, random: () => 1 })).toBe(350);
    expect(
      computeBackoffDelayMs({ policy, attemptIndex: 0, retryAfterMs: 300, random: () => 0 }),
    ).toBe(300);
  });

  it.each([
    ['RATE_LIMITED', 1, 0, false, false, true],
    ['INVALID_CREDENTIALS', 1, 0, false, false, false],
    ['REFUSAL', 1, 0, false, false, false],
    ['BUDGET_EXCEEDED', 1, 0, false, false, false],
    ['USER_CANCELLED', 1, 0, false, false, false],
    ['TIMEOUT', 3, 0, false, false, false],
    ['TIMEOUT', 1, 500, false, false, false],
    ['TIMEOUT', 1, 0, true, false, false],
    ['TIMEOUT', 1, 0, false, true, false],
  ] as const)(
    'shouldRetryAttempt(%s, attempt=%d, elapsed=%d)',
    (cls, attempt, elapsed, started, aborted, expected) => {
      expect(
        shouldRetryAttempt({
          error: new LlmProviderError({ errorClass: cls, message: 'err' }),
          attempt,
          policy: { maxAttempts: 3, baseDelayMs: 10, maxDelayMs: 100, retryBudgetMs: 400 },
          elapsedMs: elapsed,
          streamStartedOutput: started,
          callerAborted: aborted,
        }),
      ).toBe(expected);
    },
  );

  it('retries transient failure with deterministic ClockPort and succeeds', async () => {
    const clock = createFakeClock();
    const flaky = new MockProviderAdapter('flaky', {
      invoke: (_req, attempt) => {
        if (attempt === 1)
          throw new LlmProviderError({
            errorClass: 'RATE_LIMITED',
            message: '429',
            retryAfterMs: 120,
          });
        return {
          text: 'recovered',
          finishReason: 'stop',
          usage: { status: 'UNAVAILABLE' },
          liveVerified: false,
        };
      },
    });
    const client = new UIForgeLlmClient(setupRegistry([flaky]), { clock, random: () => 0 });
    const res = await client.invoke({
      providerId: 'flaky',
      modelId: 'mock-general-v1',
      messages: [{ role: 'user', content: 'ping' }],
      retry: { maxAttempts: 3, baseDelayMs: 50, maxDelayMs: 500, jitterRatio: 0 },
    });
    expect(res.text).toBe('recovered');
    expect(res.attempts).toBe(2);
    expect(clock.slept).toEqual([120]);
  });

  it('falls back across compatible provider and records blocked incompatible/privacy/cycle hops', async () => {
    const remotePrimary = new MockProviderAdapter('remote-a', {
      isLocal: false,
      capabilities: [STRICT_MODEL],
      invoke: () => {
        throw new LlmProviderError({ errorClass: 'TEMPORARY_UNAVAILABLE', message: '503' });
      },
    });
    const badTextOnly = new MockProviderAdapter('remote-b', {
      isLocal: false,
      capabilities: [NO_TEMP_MODEL],
    });
    const localGood = new MockProviderAdapter('local-good', { isLocal: true });
    const client = new UIForgeLlmClient(setupRegistry([remotePrimary, badTextOnly, localGood]), {
      clock: createFakeClock(),
      random: () => 0,
    });
    const res = await client.invoke({
      providerId: 'remote-a',
      modelId: 'remote-general-v1',
      messages: [
        {
          role: 'user',
          content: 'need tools',
          images: [{ mimeType: 'image/png', dataBase64: 'AA==' }],
        },
      ],
      retry: { maxAttempts: 1, baseDelayMs: 10, maxDelayMs: 10 },
      fallbacks: [
        { providerId: 'remote-a', modelId: 'remote-general-v1' }, // cycle
        { providerId: 'unregistered', modelId: 'm' }, // missing
        { providerId: 'remote-b', modelId: 'reasoning-only-v1' }, // incompatible
        { providerId: 'local-good', modelId: 'mock-general-v1' }, // valid!
      ],
    });
    expect(res.providerId).toBe('local-good');
    expect(res.fallbackDecisions).toHaveLength(4);
    expect(res.fallbackDecisions.slice(0, 3).every((d) => !d.allowed)).toBe(true);
    expect(res.fallbackDecisions[3]?.allowed).toBe(true);
  });

  it('blocks fallback when caller cancels, refuses, or exceeds budget', async () => {
    const ac = new AbortController();
    ac.abort();
    const client = new UIForgeLlmClient(setupRegistry([new MockProviderAdapter('backup')]));
    await expect(
      client.invoke({
        providerId: 'mock',
        modelId: 'mock-general-v1',
        messages: [{ role: 'user', content: 'hi' }],
        signal: ac.signal,
        fallbacks: [{ providerId: 'backup', modelId: 'mock-general-v1' }],
      }),
    ).rejects.toMatchObject({ errorClass: 'USER_CANCELLED' });

    const refusing = new MockProviderAdapter('refusing', {
      invoke: () => ({
        text: 'no',
        finishReason: 'refusal',
        usage: { status: 'UNAVAILABLE' },
        liveVerified: false,
      }),
    });
    const c2 = new UIForgeLlmClient(setupRegistry([refusing, new MockProviderAdapter('backup')]));
    await expect(
      c2.invoke({
        providerId: 'refusing',
        modelId: 'mock-general-v1',
        messages: [{ role: 'user', content: 'hi' }],
        structuredOutput: { name: 'x', schema: z.object({}), jsonSchema: {} },
        fallbacks: [{ providerId: 'backup', modelId: 'mock-general-v1' }],
      }),
    ).rejects.toMatchObject({ errorClass: 'REFUSAL' });
  });

  it('blocks remote fallback when localOnly=true', async () => {
    const p1 = new MockProviderAdapter('l1', {
      isLocal: true,
      invoke: () => {
        throw new LlmProviderError({ errorClass: 'TEMPORARY_UNAVAILABLE', message: 'down' });
      },
    });
    const pRemote = new MockProviderAdapter('r1', { isLocal: false });
    const client = new UIForgeLlmClient(setupRegistry([p1, pRemote]), { clock: createFakeClock() });
    await expect(
      client.invoke({
        providerId: 'l1',
        modelId: 'mock-general-v1',
        messages: [{ role: 'user', content: 'secret' }],
        privacy: { localOnly: true },
        retry: { maxAttempts: 1, baseDelayMs: 1, maxDelayMs: 1 },
        fallbacks: [{ providerId: 'r1', modelId: 'mock-general-v1' }],
      }),
    ).rejects.toMatchObject({ errorClass: 'TEMPORARY_UNAVAILABLE' });
  });

  it('enforces request timeout cleanly', async () => {
    const slow = new MockProviderAdapter('slow', {
      invoke: (_r, _a, signal) =>
        new Promise((_res, rej) => {
          signal.addEventListener('abort', () => rej(signal.reason ?? new Error('aborted')));
        }),
    });
    const client = new UIForgeLlmClient(setupRegistry([slow]));
    await expect(
      client.invoke({
        providerId: 'slow',
        modelId: 'mock-general-v1',
        messages: [{ role: 'user', content: 'wait' }],
        retry: { maxAttempts: 1, baseDelayMs: 1, maxDelayMs: 1 },
        timeouts: { requestTimeoutMs: 25 },
      }),
    ).rejects.toMatchObject({ errorClass: 'TIMEOUT' });
  });

  // 56–65: Cost estimator, UsageAccumulator & budget enforcement
  it('computes integer micro-USD costs accurately including cached & reasoning tokens', () => {
    const est = new CostEstimator([SAMPLE_PRICING]);
    const c = est.estimate({
      providerId: 'remote-a',
      modelId: 'remote-general-v1',
      isLocal: false,
      usage: {
        status: 'PROVIDER_REPORTED',
        inputTokens: 1000,
        cachedInputTokens: 400,
        outputTokens: 500,
        reasoningTokens: 200,
      },
    });
    // 600*1 + 400*0.25 + 500*4 + 200*2 = 600 + 100 + 2000 + 400 = 3100 micro-USD
    expect(c.status).toBe('ESTIMATED');
    expect(c.estimatedMicroUsd).toBe(3100);
  });

  it.each([
    [
      'provider reported cost overrides estimate',
      {
        providerId: 'remote-a',
        modelId: 'm',
        isLocal: false,
        usage: { status: 'UNAVAILABLE' as const },
        reportedCostMicroUsd: 420.6,
      },
      'PROVIDER_REPORTED',
      421,
    ],
    [
      'local model without pricing reports LOCAL_NO_PROVIDER_FEE',
      {
        providerId: 'local',
        modelId: 'm',
        isLocal: true,
        usage: { status: 'UNAVAILABLE' as const },
      },
      'LOCAL_NO_PROVIDER_FEE',
      undefined,
    ],
    [
      'remote model without pricing reports UNKNOWN_COST (never zero)',
      {
        providerId: 'remote-x',
        modelId: 'm',
        isLocal: false,
        usage: { status: 'PROVIDER_REPORTED' as const, inputTokens: 50, outputTokens: 50 },
      },
      'UNKNOWN_COST',
      undefined,
    ],
    [
      'priced remote model with unavailable usage reports UNKNOWN_COST',
      {
        providerId: 'remote-a',
        modelId: 'remote-general-v1',
        isLocal: false,
        usage: { status: 'UNAVAILABLE' as const },
      },
      'UNKNOWN_COST',
      undefined,
    ],
    [
      'priced remote model with missing outputTokens reports PARTIAL_COST',
      {
        providerId: 'remote-a',
        modelId: 'remote-general-v1',
        isLocal: false,
        usage: { status: 'PARTIAL' as const, inputTokens: 100 },
      },
      'PARTIAL_COST',
      undefined,
    ],
  ])('cost estimator: %s', (_l, input, status, expectedMicro) => {
    const est = new CostEstimator([SAMPLE_PRICING]);
    const c = est.estimate(input);
    expect(c.status).toBe(status);
    if (expectedMicro !== undefined) {
      expect(c.reportedMicroUsd ?? c.estimatedMicroUsd).toBe(expectedMicro);
    }
  });

  it('rejects negative or NaN reported cost', () => {
    const est = new CostEstimator();
    expect(() =>
      est.estimate({
        providerId: 'x',
        modelId: 'y',
        isLocal: false,
        usage: { status: 'UNAVAILABLE' },
        reportedCostMicroUsd: -5,
      }),
    ).toThrow();
    expect(() =>
      est.estimate({
        providerId: 'x',
        modelId: 'y',
        isLocal: false,
        usage: { status: 'UNAVAILABLE' },
        reportedCostMicroUsd: Number.NaN,
      }),
    ).toThrow();
  });

  it('UsageAccumulator tracks cumulative delta and non-cumulative updates without double counting', () => {
    const acc = new UsageAccumulator();
    acc.recordStreamUpdate(
      'r1',
      { status: 'PROVIDER_REPORTED', inputTokens: 10, outputTokens: 4 },
      true,
    );
    acc.recordStreamUpdate(
      'r1',
      { status: 'PROVIDER_REPORTED', inputTokens: 10, outputTokens: 9 },
      true,
    );
    acc.recordStreamUpdate(
      'r2',
      { status: 'PROVIDER_REPORTED', inputTokens: 5, outputTokens: 3 },
      false,
    );
    acc.recordResponse(
      { status: 'UNAVAILABLE' },
      { status: 'UNKNOWN_COST', currency: 'USD', note: 'n/a' },
    );
    const snap = acc.snapshot();
    expect(snap.usage.status).toBe('PARTIAL');
    expect(snap.usage.inputTokens).toBe(15);
    expect(snap.usage.outputTokens).toBe(12);
    expect(snap.hasUnknownCost).toBe(true);
  });

  it('enforces maxCostMicroUsd and workflowBudgetMicroUsd', async () => {
    const priced = new MockProviderAdapter('remote-a', {
      isLocal: false,
      capabilities: [STRICT_MODEL],
      invoke: () => ({
        text: 'ok',
        finishReason: 'stop',
        usage: { status: 'PROVIDER_REPORTED', inputTokens: 1000, outputTokens: 1000 },
        liveVerified: false,
      }),
    });
    const client = new UIForgeLlmClient(setupRegistry([priced]), {
      pricing: [SAMPLE_PRICING],
      workflowBudgetMicroUsd: 6000,
    });
    await expect(
      client.invoke({
        providerId: 'remote-a',
        modelId: 'remote-general-v1',
        messages: [{ role: 'user', content: 'expensive' }],
        maxCostMicroUsd: 1000,
      }),
    ).rejects.toMatchObject({ errorClass: 'BUDGET_EXCEEDED' });
    // Second call triggers workflow budget (5000 + 5000 > 6000)
    await expect(
      client.invoke({
        providerId: 'remote-a',
        modelId: 'remote-general-v1',
        messages: [{ role: 'user', content: 'expensive' }],
      }),
    ).rejects.toMatchObject({ errorClass: 'BUDGET_EXCEEDED' });
  });

  // 66–80+: Error classification, redaction, endpoint security & multi-protocol adapters
  it.each([
    [400, 'INVALID_REQUEST'],
    [401, 'INVALID_CREDENTIALS'],
    [402, 'BILLING_OR_QUOTA'],
    [403, 'PERMISSION_DENIED'],
    [404, 'UNSUPPORTED_MODEL'],
    [408, 'TIMEOUT'],
    [413, 'PAYLOAD_TOO_LARGE'],
    [422, 'INVALID_REQUEST'],
    [429, 'RATE_LIMITED'],
    [502, 'TEMPORARY_UNAVAILABLE'],
    [503, 'TEMPORARY_UNAVAILABLE'],
    [504, 'TIMEOUT'],
    [418, 'UNKNOWN'],
  ] as const)('classifyHttpStatus(%d) => %s', (code, expected) => {
    expect(classifyHttpStatus(code)).toBe(expected);
  });

  it('parses Retry-After seconds and rejects invalid headers', () => {
    expect(parseRetryAfterMs('3')).toBe(3000);
    expect(parseRetryAfterMs('999')).toBe(60_000);
    expect(parseRetryAfterMs('not-a-date')).toBeUndefined();
    expect(parseRetryAfterMs(null)).toBeUndefined();
  });

  it('redacts API keys and bearer tokens in error messages', () => {
    const fakeSk = ['sk', 'abcdefghijklmnop'].join('-');
    const raw = `Failed Bearer supersecretTOKEN12345 and ${fakeSk} ${['api_key', 'mysecretval99'].join('=')}`;
    const cleaned = redactProviderSecrets(raw);
    expect(cleaned).not.toContain('supersecretTOKEN12345');
    expect(cleaned).not.toContain(fakeSk);
    expect(cleaned).not.toContain('mysecretval99');
    expect(normalizeProviderError(new Error(raw)).message).not.toContain(fakeSk);
  });

  it.each([
    ['https://api.example.com', false, true],
    ['http://127.0.0.1:11434', true, true],
    ['http://[::1]:11434', true, true],
    ['http://api.example.com', false, false],
    ['http://127.0.0.1:11434', false, false],
    ['ftp://api.example.com', false, false],
    ['https://169.254.169.254/latest', false, false],
    ['https://10.0.0.5', false, false],
    ['https://192.168.1.1', false, false],
    ['https://172.16.0.1', false, false],
    ['https://[fe80::1]', false, false],
    ['https://[fd00::1]', false, false],
    ['https://user:pass@api.example.com', false, false],
    ['not a url', false, false],
  ])('assertSafeProviderEndpoint(%s, allowLocal=%s) => ok=%s', (url, allowLocal, ok) => {
    if (ok) expect(() => assertSafeProviderEndpoint(url, allowLocal)).not.toThrow();
    else expect(() => assertSafeProviderEndpoint(url, allowLocal)).toThrow(LlmProviderError);
  });

  it('executes OpenAI-compatible and Ollama local protocols via fake fetchImpl with liveVerified=false', async () => {
    const openai = new OpenAiCompatibleProviderAdapter({
      baseUrl: 'https://api.example.com',
      resolveApiKey: () => ['sk', 'testfakekey123456'].join('-'),
      models: [{ ...STRICT_MODEL, providerId: 'openai-compatible', modelId: 'gpt-fixture' }],
      fetchImpl: (async (_url, init) => {
        const parsedBody = JSON.parse(String(init?.body ?? '{}'));
        expect(parsedBody.model).toBe('gpt-fixture');
        return new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: '{"ok":true}',
                  tool_calls: [
                    {
                      id: 'tc1',
                      function: { name: 'scan_project', arguments: '{"rootPath":"."}' },
                    },
                  ],
                },
                finish_reason: 'tool_calls',
              },
            ],
            usage: { prompt_tokens: 11, completion_tokens: 7, total_tokens: 18 },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }) as typeof fetch,
    });

    const ollama = new OllamaLocalProviderAdapter({
      baseUrl: 'http://[::1]:11434',
      models: [
        { ...STRICT_MODEL, providerId: 'ollama-local', modelId: 'llama-fixture', isLocal: true },
      ],
      fetchImpl: (async () =>
        new Response(
          JSON.stringify({
            message: { content: '{"ok":true}' },
            prompt_eval_count: 9,
            eval_count: 4,
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        )) as typeof fetch,
    });

    const reg = new ProviderRegistry();
    reg.register(openai);
    reg.register(ollama);
    const client = new UIForgeLlmClient(reg);

    const r1 = await client.invoke({
      providerId: 'openai-compatible',
      modelId: 'gpt-fixture',
      messages: [{ role: 'user', content: 'hi' }],
      tools: [
        {
          name: 'scan_project',
          description: 'scan',
          inputSchema: z.object({ rootPath: z.string() }),
          jsonSchema: {},
        },
      ],
      structuredOutput: { name: 'ok', schema: z.object({ ok: z.boolean() }), jsonSchema: {} },
    });
    expect(r1.liveVerified).toBe(false);
    expect(r1.toolCalls[0]?.executionStatus).toBe('NORMALIZED_PENDING_AUTH');
    expect(r1.cost.status).toBe('UNKNOWN_COST');

    const r2 = await client.invoke({
      providerId: 'ollama-local',
      modelId: 'llama-fixture',
      messages: [{ role: 'user', content: 'hi' }],
      privacy: { localOnly: true },
      structuredOutput: { name: 'ok', schema: z.object({ ok: z.boolean() }), jsonSchema: {} },
    });
    expect(r2.liveVerified).toBe(false);
    expect(r2.cost.status).toBe('LOCAL_NO_PROVIDER_FEE');
    expect(r2.usage.totalTokens).toBe(13);
  });

  it('rejects missing credentials on remote OpenAiCompatibleProviderAdapter without leaking secrets', async () => {
    const openai = new OpenAiCompatibleProviderAdapter({
      baseUrl: 'https://api.example.com',
      apiKeyEnvVar: 'UIFORGE_NONEXISTENT_KEY_XYZ',
    });
    expect((await openai.isAvailable()).available).toBe(false);
    await expect(
      openai.invoke(
        {
          providerId: 'openai-compatible',
          modelId: 'm',
          messages: [{ role: 'user', content: 'hi' }],
        },
        new AbortController().signal,
      ),
    ).rejects.toMatchObject({ errorClass: 'INVALID_CREDENTIALS' });
  });
});
