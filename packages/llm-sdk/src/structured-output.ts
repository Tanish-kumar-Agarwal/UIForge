import type { LlmResponse, ModelCapabilities } from '@uiforge/contracts';
import { LlmProviderError } from './errors.js';
import type { LlmStructuredOutputSpec } from './types.js';

export type StructuredOutputGuarantee = ModelCapabilities['structuredOutputMode'];

export function validateStructuredOutput<T>(args: {
  rawText: string;
  finishReason: LlmResponse['finishReason'];
  spec: LlmStructuredOutputSpec<T>;
  modeUsed: StructuredOutputGuarantee;
  maxBytes?: number;
}):
  | { ok: true; value: T; modeUsed: StructuredOutputGuarantee }
  | { ok: false; error: LlmProviderError } {
  const maxBytes = args.maxBytes ?? 262_144;
  if (args.finishReason === 'refusal' || args.finishReason === 'safety') {
    return {
      ok: false,
      error: new LlmProviderError({
        errorClass: 'REFUSAL',
        message: `Provider refused structured response (finishReason='${args.finishReason}').`,
      }),
    };
  }
  if (args.finishReason === 'length' || args.finishReason === 'incomplete') {
    return {
      ok: false,
      error: new LlmProviderError({
        errorClass: 'SCHEMA_VALIDATION_FAILED',
        message: `Structured output truncated/incomplete (finishReason='${args.finishReason}').`,
      }),
    };
  }
  if (Buffer.byteLength(args.rawText, 'utf8') > maxBytes) {
    return {
      ok: false,
      error: new LlmProviderError({
        errorClass: 'PAYLOAD_TOO_LARGE',
        message: `Structured output exceeded maxBytes (${maxBytes}).`,
      }),
    };
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(args.rawText);
  } catch (err) {
    return {
      ok: false,
      error: new LlmProviderError({
        errorClass: 'SCHEMA_VALIDATION_FAILED',
        message: `Structured output is not valid JSON: ${(err as Error).message}`,
        cause: err,
      }),
    };
  }

  const checked = args.spec.schema.safeParse(parsedJson);
  if (!checked.success) {
    const first = checked.error.issues[0];
    return {
      ok: false,
      error: new LlmProviderError({
        errorClass: 'SCHEMA_VALIDATION_FAILED',
        message: `Structured output failed schema '${args.spec.name}' validation at '${first?.path.join('.') || '<root>'}': ${first?.message ?? 'invalid'}.`,
      }),
    };
  }

  return { ok: true, value: checked.data, modeUsed: args.modeUsed };
}
