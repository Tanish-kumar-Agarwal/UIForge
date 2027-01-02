import { ModelCapabilitiesSchema, type ModelCapabilities } from '@uiforge/contracts';
import { LlmProviderError } from './errors.js';
import type { LlmRequest, ProviderAdapter } from './types.js';

export class ModelCapabilityRegistry {
  private readonly models = new Map<string, ModelCapabilities>();

  private key(providerId: string, modelId: string): string {
    return `${providerId}::${modelId}`;
  }

  public register(capabilities: ModelCapabilities): void {
    const parsed = ModelCapabilitiesSchema.parse(capabilities);
    this.models.set(this.key(parsed.providerId, parsed.modelId), Object.freeze(parsed));
  }

  public get(providerId: string, modelId: string): ModelCapabilities | undefined {
    return this.models.get(this.key(providerId, modelId));
  }

  public list(providerId?: string): ReadonlyArray<ModelCapabilities> {
    const all = [...this.models.values()];
    return providerId ? all.filter((m) => m.providerId === providerId) : all;
  }
}

export class ProviderRegistry {
  private readonly providers = new Map<string, ProviderAdapter>();
  public readonly capabilities = new ModelCapabilityRegistry();

  public register(adapter: ProviderAdapter): void {
    if (this.providers.has(adapter.providerId)) {
      throw new LlmProviderError({
        errorClass: 'INVALID_REQUEST',
        message: `Provider '${adapter.providerId}' is already registered.`,
        providerId: adapter.providerId,
      });
    }
    this.providers.set(adapter.providerId, adapter);
    for (const cap of adapter.listModelCapabilities()) {
      this.capabilities.register(cap);
    }
  }

  public get(providerId: string): ProviderAdapter | undefined {
    return this.providers.get(providerId);
  }

  public listIds(): ReadonlyArray<string> {
    return [...this.providers.keys()].sort();
  }

  public resolveCapabilities(providerId: string, modelId: string): ModelCapabilities {
    const adapter = this.providers.get(providerId);
    const fromReg = this.capabilities.get(providerId, modelId);
    if (fromReg) return fromReg;
    const fromAdapter = adapter?.getModelCapabilities(modelId);
    if (fromAdapter) return fromAdapter;
    return ModelCapabilitiesSchema.parse({
      providerId,
      modelId,
      textInput: 'UNKNOWN',
      textOutput: 'UNKNOWN',
      imageInput: 'UNKNOWN',
      toolCalling: 'UNKNOWN',
      parallelToolCalling: 'UNKNOWN',
      structuredOutputMode: 'UNKNOWN',
      streaming: 'UNKNOWN',
      reasoningConfig: 'UNKNOWN',
      supportsTemperature: 'UNKNOWN',
      isLocal: adapter?.isLocal ?? false,
      evidenceSource: 'No declared or verified capability metadata registered.',
    });
  }
}

export function assertModelCompatibility(
  request: LlmRequest,
  caps: ModelCapabilities,
  options: { streaming?: boolean } = {},
): string[] {
  const warnings: string[] = [];
  const hasImages = request.messages.some((m) => (m.images?.length ?? 0) > 0);
  if (hasImages && caps.imageInput !== 'VERIFIED' && caps.imageInput !== 'DECLARED') {
    throw new LlmProviderError({
      errorClass: 'CAPABILITY_MISMATCH',
      providerId: caps.providerId,
      modelId: caps.modelId,
      message: `Model '${caps.providerId}/${caps.modelId}' does not support required image input (status=${caps.imageInput}).`,
    });
  }
  if (
    request.tools &&
    request.tools.length > 0 &&
    caps.toolCalling !== 'VERIFIED' &&
    caps.toolCalling !== 'DECLARED'
  ) {
    throw new LlmProviderError({
      errorClass: 'CAPABILITY_MISMATCH',
      providerId: caps.providerId,
      modelId: caps.modelId,
      message: `Model '${caps.providerId}/${caps.modelId}' does not support required tool calling (status=${caps.toolCalling}).`,
    });
  }
  if (
    request.parallelToolCalls &&
    caps.parallelToolCalling !== 'VERIFIED' &&
    caps.parallelToolCalling !== 'DECLARED'
  ) {
    throw new LlmProviderError({
      errorClass: 'CAPABILITY_MISMATCH',
      providerId: caps.providerId,
      modelId: caps.modelId,
      message: `Model '${caps.providerId}/${caps.modelId}' does not support parallel tool calls (status=${caps.parallelToolCalling}).`,
    });
  }
  if (request.structuredOutput) {
    if (caps.structuredOutputMode === 'UNSUPPORTED') {
      throw new LlmProviderError({
        errorClass: 'CAPABILITY_MISMATCH',
        providerId: caps.providerId,
        modelId: caps.modelId,
        message: `Model '${caps.providerId}/${caps.modelId}' does not support structured output.`,
      });
    }
    if (
      request.structuredOutput.requireStrict &&
      caps.structuredOutputMode !== 'NATIVE_STRICT_SCHEMA'
    ) {
      throw new LlmProviderError({
        errorClass: 'CAPABILITY_MISMATCH',
        providerId: caps.providerId,
        modelId: caps.modelId,
        message: `Strict structured output required, but '${caps.providerId}/${caps.modelId}' offers '${caps.structuredOutputMode}'.`,
      });
    }
    if (caps.structuredOutputMode === 'UNKNOWN') {
      warnings.push(
        'Model structured-output capability is UNKNOWN; output will be schema-validated post-response.',
      );
    }
  }
  if (
    options.streaming &&
    caps.streaming !== 'VERIFIED' &&
    caps.streaming !== 'DECLARED' &&
    caps.streaming !== 'UNKNOWN'
  ) {
    throw new LlmProviderError({
      errorClass: 'CAPABILITY_MISMATCH',
      providerId: caps.providerId,
      modelId: caps.modelId,
      message: `Model '${caps.providerId}/${caps.modelId}' does not support streaming.`,
    });
  }
  if (request.temperature !== undefined && caps.supportsTemperature === 'UNSUPPORTED') {
    throw new LlmProviderError({
      errorClass: 'INVALID_REQUEST',
      providerId: caps.providerId,
      modelId: caps.modelId,
      message: `Model '${caps.providerId}/${caps.modelId}' rejects 'temperature' parameter.`,
    });
  }
  if (request.reasoningLevel !== undefined && caps.reasoningConfig === 'UNSUPPORTED') {
    throw new LlmProviderError({
      errorClass: 'INVALID_REQUEST',
      providerId: caps.providerId,
      modelId: caps.modelId,
      message: `Model '${caps.providerId}/${caps.modelId}' rejects 'reasoningLevel' parameter.`,
    });
  }
  if (
    request.maxOutputTokens !== undefined &&
    caps.maxOutputTokens !== undefined &&
    request.maxOutputTokens > caps.maxOutputTokens
  ) {
    throw new LlmProviderError({
      errorClass: 'INVALID_REQUEST',
      providerId: caps.providerId,
      modelId: caps.modelId,
      message: `Requested maxOutputTokens (${request.maxOutputTokens}) exceeds model limit (${caps.maxOutputTokens}).`,
    });
  }
  return warnings;
}

export function assertPrivacyAllowed(request: LlmRequest, adapter: ProviderAdapter): void {
  const priv = request.privacy;
  if (!priv) return;
  if (priv.localOnly && !adapter.isLocal) {
    throw new LlmProviderError({
      errorClass: 'PERMISSION_DENIED',
      providerId: adapter.providerId,
      modelId: request.modelId,
      message: `Request requires localOnly=true; remote provider '${adapter.providerId}' blocked.`,
    });
  }
  if (priv.allowRemoteProviders === false && !adapter.isLocal) {
    throw new LlmProviderError({
      errorClass: 'PERMISSION_DENIED',
      providerId: adapter.providerId,
      modelId: request.modelId,
      message: `Remote providers disabled by privacy policy; '${adapter.providerId}' blocked.`,
    });
  }
  if (
    priv.allowedProviderIds &&
    priv.allowedProviderIds.length > 0 &&
    !priv.allowedProviderIds.includes(adapter.providerId)
  ) {
    throw new LlmProviderError({
      errorClass: 'PERMISSION_DENIED',
      providerId: adapter.providerId,
      modelId: request.modelId,
      message: `Provider '${adapter.providerId}' is not in privacy.allowedProviderIds.`,
    });
  }
}
