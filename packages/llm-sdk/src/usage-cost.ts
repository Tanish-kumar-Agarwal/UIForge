import {
  LlmCostEstimateSchema,
  LlmPricingSchema,
  LlmTokenUsageSchema,
  type LlmCostEstimate,
  type LlmPricing,
  type LlmTokenUsage,
} from '@uiforge/contracts';
import { LlmProviderError } from './errors.js';

export class CostEstimator {
  private readonly pricingTable = new Map<string, LlmPricing>();

  constructor(initialPricing: ReadonlyArray<LlmPricing> = []) {
    for (const p of initialPricing) this.registerPricing(p);
  }

  private key(providerId: string, modelId: string): string {
    return `${providerId}::${modelId}`;
  }

  public registerPricing(pricing: LlmPricing): void {
    const parsed = LlmPricingSchema.parse(pricing);
    this.pricingTable.set(this.key(parsed.providerId, parsed.modelId), Object.freeze(parsed));
  }

  public estimate(args: {
    providerId: string;
    modelId: string;
    isLocal: boolean;
    usage: LlmTokenUsage;
    reportedCostMicroUsd?: number;
  }): LlmCostEstimate {
    if (args.reportedCostMicroUsd !== undefined) {
      if (!Number.isFinite(args.reportedCostMicroUsd) || args.reportedCostMicroUsd < 0) {
        throw new LlmProviderError({
          errorClass: 'INVALID_REQUEST',
          message: `Invalid reported cost value: ${args.reportedCostMicroUsd}`,
        });
      }
      return LlmCostEstimateSchema.parse({
        status: 'PROVIDER_REPORTED',
        currency: 'USD',
        reportedMicroUsd: Math.round(args.reportedCostMicroUsd),
        note: 'Provider-reported billing figure (integer micro-USD).',
      });
    }

    const pricing = this.pricingTable.get(this.key(args.providerId, args.modelId));
    if (!pricing) {
      if (args.isLocal) {
        return LlmCostEstimateSchema.parse({
          status: 'LOCAL_NO_PROVIDER_FEE',
          currency: 'USD',
          note: 'Local execution incurs no provider request fee; compute/infrastructure costs are separate.',
        });
      }
      return LlmCostEstimateSchema.parse({
        status: 'UNKNOWN_COST',
        currency: 'USD',
        note: `No versioned pricing registered for '${args.providerId}/${args.modelId}'; unknown pricing is never treated as zero/free.`,
      });
    }

    if (args.usage.status === 'UNAVAILABLE') {
      return LlmCostEstimateSchema.parse({
        status: 'UNKNOWN_COST',
        currency: 'USD',
        pricingVersion: pricing.pricingVersion,
        note: 'Token usage unavailable; cost cannot be computed.',
      });
    }

    const inTok = args.usage.inputTokens;
    const outTok = args.usage.outputTokens;
    if (inTok === undefined || outTok === undefined) {
      return LlmCostEstimateSchema.parse({
        status: 'PARTIAL_COST',
        currency: 'USD',
        pricingVersion: pricing.pricingVersion,
        note: 'Partial token usage reported; complete cost unavailable.',
      });
    }

    const cachedTok = args.usage.cachedInputTokens ?? 0;
    const reasoningTok = args.usage.reasoningTokens ?? 0;
    for (const [label, v] of [
      ['inputTokens', inTok],
      ['outputTokens', outTok],
      ['cachedInputTokens', cachedTok],
      ['reasoningTokens', reasoningTok],
    ] as const) {
      if (!Number.isSafeInteger(v) || v < 0) {
        throw new LlmProviderError({
          errorClass: 'INVALID_REQUEST',
          message: `Invalid ${label} count: ${v}. Expected non-negative safe integer.`,
        });
      }
    }

    const ceilPer1M = (tokens: number, ratePer1M: number): bigint => {
      if (tokens === 0 || ratePer1M === 0) return 0n;
      return (BigInt(tokens) * BigInt(ratePer1M) + 999_999n) / 1_000_000n;
    };

    const nonCachedIn = Math.max(0, inTok - cachedTok);
    const cachedRate = pricing.cachedInputMicroUsdPer1M ?? pricing.inputMicroUsdPer1M;
    const totalMicroBig =
      ceilPer1M(nonCachedIn, pricing.inputMicroUsdPer1M) +
      ceilPer1M(cachedTok, cachedRate) +
      ceilPer1M(outTok, pricing.outputMicroUsdPer1M) +
      (pricing.reasoningMicroUsdPer1M !== undefined
        ? ceilPer1M(reasoningTok, pricing.reasoningMicroUsdPer1M)
        : 0n);

    if (totalMicroBig > BigInt(Number.MAX_SAFE_INTEGER)) {
      throw new LlmProviderError({
        errorClass: 'INVALID_REQUEST',
        message: 'Computed micro-USD cost exceeds Number.MAX_SAFE_INTEGER.',
      });
    }

    return LlmCostEstimateSchema.parse({
      status: 'ESTIMATED',
      currency: 'USD',
      pricingVersion: pricing.pricingVersion,
      estimatedMicroUsd: Number(totalMicroBig),
      note: `Estimated from versioned pricing '${pricing.pricingVersion}' (${pricing.source}).`,
    });
  }
}

export class UsageAccumulator {
  private inputTokens = 0;
  private outputTokens = 0;
  private cachedInputTokens = 0;
  private reasoningTokens = 0;
  private estimatedMicroUsd = 0;
  private hasKnownUsage = false;
  private hasUnavailable = false;
  private hasUnknownCost = false;
  private lastCumulativeByRequest = new Map<string, LlmTokenUsage>();

  public recordStreamUpdate(requestId: string, usage: LlmTokenUsage, cumulative: boolean): void {
    const parsed = LlmTokenUsageSchema.parse(usage);
    if (parsed.status === 'UNAVAILABLE') {
      this.hasUnavailable = true;
      return;
    }
    if (cumulative) {
      const prev = this.lastCumulativeByRequest.get(requestId);
      const deltaIn = Math.max(0, (parsed.inputTokens ?? 0) - (prev?.inputTokens ?? 0));
      const deltaOut = Math.max(0, (parsed.outputTokens ?? 0) - (prev?.outputTokens ?? 0));
      const deltaCached = Math.max(
        0,
        (parsed.cachedInputTokens ?? 0) - (prev?.cachedInputTokens ?? 0),
      );
      const deltaReason = Math.max(0, (parsed.reasoningTokens ?? 0) - (prev?.reasoningTokens ?? 0));
      this.inputTokens += deltaIn;
      this.outputTokens += deltaOut;
      this.cachedInputTokens += deltaCached;
      this.reasoningTokens += deltaReason;
      this.lastCumulativeByRequest.set(requestId, parsed);
      this.hasKnownUsage = true;
      return;
    }
    this.inputTokens += parsed.inputTokens ?? 0;
    this.outputTokens += parsed.outputTokens ?? 0;
    this.cachedInputTokens += parsed.cachedInputTokens ?? 0;
    this.reasoningTokens += parsed.reasoningTokens ?? 0;
    this.hasKnownUsage = true;
  }

  public recordResponse(usage: LlmTokenUsage, cost: LlmCostEstimate): void {
    if (usage.status === 'UNAVAILABLE') {
      this.hasUnavailable = true;
    } else {
      this.hasKnownUsage = true;
      this.inputTokens += usage.inputTokens ?? 0;
      this.outputTokens += usage.outputTokens ?? 0;
      this.cachedInputTokens += usage.cachedInputTokens ?? 0;
      this.reasoningTokens += usage.reasoningTokens ?? 0;
    }
    if (cost.status === 'ESTIMATED') {
      this.estimatedMicroUsd += cost.estimatedMicroUsd ?? 0;
    } else if (cost.status === 'PROVIDER_REPORTED') {
      this.estimatedMicroUsd += cost.reportedMicroUsd ?? 0;
    } else if (cost.status === 'UNKNOWN_COST' || cost.status === 'PARTIAL_COST') {
      this.hasUnknownCost = true;
    }
  }

  public getTotalMicroUsd(): number {
    return this.estimatedMicroUsd;
  }

  public snapshot(): {
    usage: LlmTokenUsage;
    estimatedMicroUsd?: number;
    hasUnknownCost: boolean;
  } {
    if (!this.hasKnownUsage) {
      return {
        usage: { status: 'UNAVAILABLE' },
        hasUnknownCost: this.hasUnknownCost,
      };
    }
    return {
      usage: LlmTokenUsageSchema.parse({
        status: this.hasUnavailable ? 'PARTIAL' : 'PROVIDER_REPORTED',
        inputTokens: this.inputTokens,
        outputTokens: this.outputTokens,
        cachedInputTokens: this.cachedInputTokens,
        reasoningTokens: this.reasoningTokens,
        totalTokens: this.inputTokens + this.outputTokens + this.reasoningTokens,
      }),
      estimatedMicroUsd: this.estimatedMicroUsd,
      hasUnknownCost: this.hasUnknownCost,
    };
  }
}
