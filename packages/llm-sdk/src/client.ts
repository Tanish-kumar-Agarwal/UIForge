import {
  LlmResponseSchema,
  type LlmFallbackDecision,
  type LlmResponse,
  type LlmStreamEvent,
} from '@uiforge/contracts';
import { LlmProviderError, normalizeProviderError } from './errors.js';
import {
  computeBackoffDelayMs,
  createTimeoutSignal,
  resolveEligibleFallbacks,
  shouldRetryAttempt,
  waitWithClock,
} from './execution.js';
import {
  assertModelCompatibility,
  assertPrivacyAllowed,
  type ProviderRegistry,
} from './registry.js';
import { consumeNormalizedStream } from './streaming.js';
import { validateStructuredOutput } from './structured-output.js';
import { ToolCallNormalizer } from './tool-calls.js';
import {
  SYSTEM_CLOCK,
  type ClockPort,
  type LlmClientOptions,
  type LlmRequest,
  type LlmRetryPolicy,
} from './types.js';
import { CostEstimator, UsageAccumulator } from './usage-cost.js';

export class UIForgeLlmClient {
  public readonly registry: ProviderRegistry;
  public readonly costEstimator: CostEstimator;
  public readonly usageAccumulator = new UsageAccumulator();
  public readonly toolNormalizer = new ToolCallNormalizer();
  private readonly clock: ClockPort;
  private readonly defaultRetry: LlmRetryPolicy;
  private readonly workflowBudgetMicroUsd?: number;
  private readonly random: () => number;
  private reqCounter = 0;

  constructor(registry: ProviderRegistry, options: LlmClientOptions = {}) {
    this.registry = registry;
    this.clock = options.clock ?? SYSTEM_CLOCK;
    this.costEstimator = new CostEstimator(options.pricing ?? []);
    this.defaultRetry = options.defaultRetry ?? {
      maxAttempts: 2,
      baseDelayMs: 50,
      maxDelayMs: 1_000,
      jitterRatio: 0.1,
    };
    this.workflowBudgetMicroUsd = options.workflowBudgetMicroUsd;
    this.random = options.random ?? Math.random;
  }

  public async invoke<TStruct = unknown>(request: LlmRequest<TStruct>): Promise<LlmResponse> {
    const requestId = request.requestId ?? `llm-req-${++this.reqCounter}`;
    const startMs = this.clock.now();
    const retryPolicy = request.retry ?? this.defaultRetry;
    const deadlineMs = request.timeouts?.workflowDeadlineMs ?? request.timeouts?.requestTimeoutMs;
    const visitedKeys = new Set<string>();
    const fallbackDecisions: LlmFallbackDecision[] = [];

    let activeProviderId = request.providerId;
    let activeModelId = request.modelId;
    let totalAttempts = 0;

    while (true) {
      const adapter = this.registry.get(activeProviderId);
      if (!adapter) {
        throw new LlmProviderError({
          errorClass: 'UNSUPPORTED_MODEL',
          providerId: activeProviderId,
          modelId: activeModelId,
          message: `Provider '${activeProviderId}' is not registered.`,
        });
      }
      assertPrivacyAllowed(request, adapter);
      const caps = this.registry.resolveCapabilities(activeProviderId, activeModelId);
      assertModelCompatibility(
        { ...request, providerId: activeProviderId, modelId: activeModelId },
        caps,
      );
      visitedKeys.add(`${activeProviderId}::${activeModelId}`);

      let lastErr: LlmProviderError | undefined;
      for (let attempt = 1; attempt <= retryPolicy.maxAttempts; attempt++) {
        totalAttempts++;
        const remainingMs =
          deadlineMs !== undefined
            ? Math.max(1, deadlineMs - (this.clock.now() - startMs))
            : undefined;
        const timeout = createTimeoutSignal({
          timeoutMs:
            request.timeouts?.requestTimeoutMs !== undefined && remainingMs !== undefined
              ? Math.min(request.timeouts.requestTimeoutMs, remainingMs)
              : (request.timeouts?.requestTimeoutMs ?? remainingMs),
          parentSignal: request.signal,
        });
        try {
          const raw = await adapter.invoke(
            { ...request, requestId, providerId: activeProviderId, modelId: activeModelId },
            timeout.signal,
          );
          const cost = this.costEstimator.estimate({
            providerId: activeProviderId,
            modelId: activeModelId,
            isLocal: adapter.isLocal,
            usage: raw.usage,
            reportedCostMicroUsd: raw.reportedCostMicroUsd,
          });
          this.usageAccumulator.recordResponse(raw.usage, cost);

          const currentCost = cost.estimatedMicroUsd ?? cost.reportedMicroUsd ?? 0;
          if (request.maxCostMicroUsd !== undefined && currentCost > request.maxCostMicroUsd) {
            throw new LlmProviderError({
              errorClass: 'BUDGET_EXCEEDED',
              providerId: activeProviderId,
              modelId: activeModelId,
              message: `Request cost (${currentCost} micro-USD) exceeded maxCostMicroUsd (${request.maxCostMicroUsd}).`,
            });
          }
          if (
            this.workflowBudgetMicroUsd !== undefined &&
            this.usageAccumulator.getTotalMicroUsd() > this.workflowBudgetMicroUsd
          ) {
            throw new LlmProviderError({
              errorClass: 'BUDGET_EXCEEDED',
              providerId: activeProviderId,
              modelId: activeModelId,
              message: `Workflow budget (${this.workflowBudgetMicroUsd} micro-USD) exceeded.`,
            });
          }

          let structuredOutput: unknown;
          if (request.structuredOutput) {
            const check = validateStructuredOutput({
              rawText: raw.text,
              finishReason: raw.finishReason,
              spec: request.structuredOutput,
              modeUsed: caps.structuredOutputMode,
              maxBytes: request.maxResponseBytes,
            });
            if (!check.ok) throw check.error;
            structuredOutput = check.value;
          }

          const toolCalls =
            raw.rawToolCalls && raw.rawToolCalls.length > 0
              ? this.toolNormalizer.normalize({
                  providerId: activeProviderId,
                  requestId,
                  rawCalls: raw.rawToolCalls,
                  registeredTools: request.tools ?? [],
                })
              : [];

          return LlmResponseSchema.parse({
            requestId,
            providerId: activeProviderId,
            modelId: activeModelId,
            text: raw.text,
            ...(structuredOutput !== undefined ? { structuredOutput } : {}),
            ...(request.structuredOutput
              ? { structuredOutputModeUsed: caps.structuredOutputMode }
              : {}),
            toolCalls,
            finishReason: raw.finishReason,
            usage: raw.usage,
            cost,
            attempts: totalAttempts,
            fallbackDecisions,
            liveVerified: raw.liveVerified,
          });
        } catch (err) {
          const norm = normalizeProviderError(
            timeout.didTimeout()
              ? new LlmProviderError({ errorClass: 'TIMEOUT', message: 'Request timed out.' })
              : err,
            Boolean(request.signal?.aborted),
          );
          lastErr =
            err instanceof LlmProviderError && !request.signal?.aborted && !timeout.didTimeout()
              ? err
              : new LlmProviderError({
                  errorClass: norm.errorClass,
                  retryAfterMs: norm.retryAfterMs,
                  providerId: activeProviderId,
                  modelId: activeModelId,
                  message: norm.message,
                  cause: err,
                });

          const retry = shouldRetryAttempt({
            error: lastErr,
            attempt,
            policy: retryPolicy,
            elapsedMs: this.clock.now() - startMs,
            deadlineMs,
            streamStartedOutput: false,
            callerAborted: Boolean(request.signal?.aborted),
          });
          if (!retry) break;
          const delay = computeBackoffDelayMs({
            policy: retryPolicy,
            attemptIndex: attempt - 1,
            retryAfterMs: lastErr.retryAfterMs,
            random: this.random,
          });
          await waitWithClock(this.clock, delay, request.signal);
        } finally {
          timeout.cleanup();
        }
      }

      if (!lastErr) {
        throw new LlmProviderError({
          errorClass: 'UNKNOWN',
          providerId: activeProviderId,
          modelId: activeModelId,
          message: 'Invoke loop terminated without response or error.',
        });
      }

      // Never fall back on caller cancellation, budget exceeded, or refusal
      if (
        request.signal?.aborted ||
        lastErr.errorClass === 'USER_CANCELLED' ||
        lastErr.errorClass === 'BUDGET_EXCEEDED' ||
        lastErr.errorClass === 'REFUSAL'
      ) {
        throw lastErr;
      }

      const fb = resolveEligibleFallbacks({
        request: { ...request, providerId: activeProviderId, modelId: activeModelId },
        registry: this.registry,
        visitedKeys,
        candidates: request.fallbacks ?? [],
        reason: `Primary failed with ${lastErr.errorClass}: ${lastErr.message}`,
      });
      fallbackDecisions.push(...fb.decisions);
      if (!fb.next) {
        throw lastErr;
      }
      activeProviderId = fb.next.providerId;
      activeModelId = fb.next.modelId;
    }
  }

  public async stream(
    request: LlmRequest,
    onEvent?: (event: LlmStreamEvent) => void,
  ): Promise<LlmResponse> {
    const requestId = request.requestId ?? `llm-stream-${++this.reqCounter}`;
    const adapter = this.registry.get(request.providerId);
    if (!adapter) {
      throw new LlmProviderError({
        errorClass: 'UNSUPPORTED_MODEL',
        providerId: request.providerId,
        modelId: request.modelId,
        message: `Provider '${request.providerId}' is not registered.`,
      });
    }
    assertPrivacyAllowed(request, adapter);
    const caps = this.registry.resolveCapabilities(request.providerId, request.modelId);
    assertModelCompatibility(request, caps, { streaming: true });

    const timeout = createTimeoutSignal({
      timeoutMs: request.timeouts?.requestTimeoutMs,
      parentSignal: request.signal,
    });
    try {
      const assembled = await consumeNormalizedStream(
        adapter.stream({ ...request, requestId }, timeout.signal),
        {
          requestId,
          signal: timeout.signal,
          onEvent,
          maxBytes: request.maxResponseBytes,
        },
      );
      const cost = this.costEstimator.estimate({
        providerId: request.providerId,
        modelId: request.modelId,
        isLocal: adapter.isLocal,
        usage: assembled.usage,
      });
      this.usageAccumulator.recordResponse(assembled.usage, cost);

      const currentCost = cost.estimatedMicroUsd ?? cost.reportedMicroUsd ?? 0;
      if (request.maxCostMicroUsd !== undefined && currentCost > request.maxCostMicroUsd) {
        throw new LlmProviderError({
          errorClass: 'BUDGET_EXCEEDED',
          providerId: request.providerId,
          modelId: request.modelId,
          message: `Stream cost (${currentCost} micro-USD) exceeded maxCostMicroUsd (${request.maxCostMicroUsd}).`,
        });
      }
      if (
        this.workflowBudgetMicroUsd !== undefined &&
        this.usageAccumulator.getTotalMicroUsd() > this.workflowBudgetMicroUsd
      ) {
        throw new LlmProviderError({
          errorClass: 'BUDGET_EXCEEDED',
          providerId: request.providerId,
          modelId: request.modelId,
          message: `Workflow budget (${this.workflowBudgetMicroUsd} micro-USD) exceeded.`,
        });
      }

      let structuredOutput: unknown;
      if (request.structuredOutput) {
        if (!assembled.completedCleanly) {
          throw new LlmProviderError({
            errorClass: 'SCHEMA_VALIDATION_FAILED',
            providerId: request.providerId,
            modelId: request.modelId,
            message: `Streamed structured output did not complete cleanly (finishReason='${assembled.finishReason}').`,
          });
        }
        const check = validateStructuredOutput({
          rawText: assembled.text,
          finishReason: assembled.finishReason,
          spec: request.structuredOutput,
          modeUsed: caps.structuredOutputMode,
          maxBytes: request.maxResponseBytes,
        });
        if (!check.ok) throw check.error;
        structuredOutput = check.value;
      }

      const toolCalls =
        assembled.rawToolCalls.length > 0
          ? this.toolNormalizer.normalize({
              providerId: request.providerId,
              requestId,
              rawCalls: assembled.rawToolCalls,
              registeredTools: request.tools ?? [],
            })
          : [];
      return LlmResponseSchema.parse({
        requestId,
        providerId: request.providerId,
        modelId: request.modelId,
        text: assembled.text,
        ...(structuredOutput !== undefined ? { structuredOutput } : {}),
        ...(request.structuredOutput
          ? { structuredOutputModeUsed: caps.structuredOutputMode }
          : {}),
        toolCalls,
        finishReason: assembled.finishReason,
        usage: assembled.usage,
        cost,
        attempts: 1,
        fallbackDecisions: [],
        liveVerified: false,
      });
    } finally {
      timeout.cleanup();
    }
  }
}
