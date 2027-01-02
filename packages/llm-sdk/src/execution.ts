import type { LlmFallbackDecision } from '@uiforge/contracts';
import { type LlmProviderError, isRetryableErrorClass } from './errors.js';
import {
  assertModelCompatibility,
  assertPrivacyAllowed,
  type ProviderRegistry,
} from './registry.js';
import type { ClockPort, LlmFallbackTarget, LlmRequest, LlmRetryPolicy } from './types.js';

export function computeBackoffDelayMs(args: {
  policy: LlmRetryPolicy;
  attemptIndex: number;
  retryAfterMs?: number;
  random: () => number;
}): number {
  const base = Math.min(
    args.policy.maxDelayMs,
    args.policy.baseDelayMs * 2 ** Math.max(0, args.attemptIndex),
  );
  const jitterRatio = Math.max(0, Math.min(0.5, args.policy.jitterRatio ?? 0.2));
  const jitter = Math.round(base * jitterRatio * args.random());
  const raw = args.retryAfterMs !== undefined ? Math.max(base, args.retryAfterMs) : base + jitter;
  return Math.min(args.policy.maxDelayMs, raw);
}

export function shouldRetryAttempt(args: {
  error: LlmProviderError;
  attempt: number;
  policy: LlmRetryPolicy;
  elapsedMs: number;
  deadlineMs?: number;
  streamStartedOutput: boolean;
  callerAborted: boolean;
}): boolean {
  if (args.callerAborted) return false;
  if (args.streamStartedOutput) return false;
  if (!isRetryableErrorClass(args.error.errorClass)) return false;
  if (args.attempt >= args.policy.maxAttempts) return false;
  if (args.policy.retryBudgetMs !== undefined && args.elapsedMs >= args.policy.retryBudgetMs) {
    return false;
  }
  if (args.deadlineMs !== undefined && args.elapsedMs >= args.deadlineMs) {
    return false;
  }
  return true;
}

export function createTimeoutSignal(args: { timeoutMs?: number; parentSignal?: AbortSignal }): {
  signal: AbortSignal;
  cleanup: () => void;
  didTimeout: () => boolean;
} {
  const controller = new AbortController();
  let timedOut = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const onParentAbort = () => {
    controller.abort(args.parentSignal?.reason ?? new Error('Caller aborted'));
  };
  if (args.parentSignal) {
    if (args.parentSignal.aborted) {
      controller.abort(args.parentSignal.reason ?? new Error('Caller aborted'));
    } else {
      args.parentSignal.addEventListener('abort', onParentAbort, { once: true });
    }
  }
  if (args.timeoutMs !== undefined && args.timeoutMs > 0) {
    timer = setTimeout(() => {
      timedOut = true;
      controller.abort(new Error(`Timeout exceeded (${args.timeoutMs}ms)`));
    }, args.timeoutMs);
  }
  return {
    signal: controller.signal,
    didTimeout: () => timedOut,
    cleanup: () => {
      if (timer) clearTimeout(timer);
      args.parentSignal?.removeEventListener('abort', onParentAbort);
    },
  };
}

export function resolveEligibleFallbacks(args: {
  request: LlmRequest;
  registry: ProviderRegistry;
  visitedKeys: Set<string>;
  candidates: ReadonlyArray<LlmFallbackTarget>;
  reason: string;
}): { next?: LlmFallbackTarget; decisions: LlmFallbackDecision[] } {
  const decisions: LlmFallbackDecision[] = [];
  for (const cand of args.candidates) {
    const key = `${cand.providerId}::${cand.modelId}`;
    if (args.visitedKeys.has(key)) {
      decisions.push({
        fromProviderId: args.request.providerId,
        fromModelId: args.request.modelId,
        toProviderId: cand.providerId,
        toModelId: cand.modelId,
        reason: `Fallback cycle detected: '${key}' already attempted.`,
        allowed: false,
        capabilityCompatible: false,
      });
      continue;
    }
    const adapter = args.registry.get(cand.providerId);
    if (!adapter) {
      decisions.push({
        fromProviderId: args.request.providerId,
        fromModelId: args.request.modelId,
        toProviderId: cand.providerId,
        toModelId: cand.modelId,
        reason: `Fallback provider '${cand.providerId}' is not registered.`,
        allowed: false,
        capabilityCompatible: false,
      });
      continue;
    }
    try {
      assertPrivacyAllowed(args.request, adapter);
    } catch (err) {
      decisions.push({
        fromProviderId: args.request.providerId,
        fromModelId: args.request.modelId,
        toProviderId: cand.providerId,
        toModelId: cand.modelId,
        reason: (err as Error).message,
        allowed: false,
        capabilityCompatible: false,
      });
      continue;
    }
    const caps = args.registry.resolveCapabilities(cand.providerId, cand.modelId);
    try {
      assertModelCompatibility(
        { ...args.request, providerId: cand.providerId, modelId: cand.modelId },
        caps,
      );
    } catch (err) {
      decisions.push({
        fromProviderId: args.request.providerId,
        fromModelId: args.request.modelId,
        toProviderId: cand.providerId,
        toModelId: cand.modelId,
        reason: (err as Error).message,
        allowed: false,
        capabilityCompatible: false,
      });
      continue;
    }
    decisions.push({
      fromProviderId: args.request.providerId,
      fromModelId: args.request.modelId,
      toProviderId: cand.providerId,
      toModelId: cand.modelId,
      reason: args.reason,
      allowed: true,
      capabilityCompatible: true,
    });
    return { next: cand, decisions };
  }
  return { decisions };
}

export async function waitWithClock(
  clock: ClockPort,
  ms: number,
  signal?: AbortSignal,
): Promise<void> {
  if (ms <= 0) return;
  await clock.sleep(ms, signal);
}
