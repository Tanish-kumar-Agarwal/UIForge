import { LlmToolCallSchema, type LlmToolCall } from '@uiforge/contracts';
import type { LlmToolDefinition } from './types.js';

export interface RawToolCallInput {
  callId: string;
  toolName: string;
  argumentsJson: string;
}

/**
 * Normalizes and validates provider-emitted tool calls against registered tool schemas.
 * NEVER executes arbitrary functions. In-memory duplicate suppression catches repeat or
 * conflicting callIds within a single normalizer instance, NOT distributed exactly-once execution.
 */
export class ToolCallNormalizer {
  private readonly executedCallIds = new Set<string>();
  private readonly seenCallPayloads = new Map<
    string,
    { toolName: string; argumentsJson: string }
  >();

  public normalize(args: {
    providerId: string;
    requestId: string;
    rawCalls: ReadonlyArray<RawToolCallInput>;
    registeredTools: ReadonlyArray<LlmToolDefinition>;
  }): LlmToolCall[] {
    const toolMap = new Map(args.registeredTools.map((t) => [t.name, t]));
    const out: LlmToolCall[] = [];

    for (const raw of args.rawCalls) {
      const def = toolMap.get(raw.toolName);
      if (!def) {
        out.push(
          LlmToolCallSchema.parse({
            callId: raw.callId,
            toolName: raw.toolName,
            argumentsJson: raw.argumentsJson,
            providerId: args.providerId,
            requestId: args.requestId,
            executionStatus: 'REJECTED_UNKNOWN_TOOL',
            error: `Tool '${raw.toolName}' is not registered or authorized for this request.`,
          }),
        );
        continue;
      }

      const callKey = `${args.providerId}::${raw.callId}`;
      const prior = this.seenCallPayloads.get(callKey);
      if (prior && (prior.toolName !== raw.toolName || prior.argumentsJson !== raw.argumentsJson)) {
        out.push(
          LlmToolCallSchema.parse({
            callId: raw.callId,
            toolName: raw.toolName,
            argumentsJson: raw.argumentsJson,
            providerId: args.providerId,
            requestId: args.requestId,
            executionStatus: 'REJECTED_DUPLICATE',
            error: `Conflicting payload for previously seen callId '${raw.callId}' on provider '${args.providerId}'.`,
          }),
        );
        continue;
      }

      if (def.mutatesState && this.executedCallIds.has(callKey)) {
        out.push(
          LlmToolCallSchema.parse({
            callId: raw.callId,
            toolName: raw.toolName,
            argumentsJson: raw.argumentsJson,
            providerId: args.providerId,
            requestId: args.requestId,
            executionStatus: 'REJECTED_DUPLICATE',
            error: `Duplicate execution blocked for state-changing tool '${raw.toolName}' (callId='${raw.callId}').`,
          }),
        );
        continue;
      }

      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(raw.argumentsJson || '{}');
      } catch (err) {
        out.push(
          LlmToolCallSchema.parse({
            callId: raw.callId,
            toolName: raw.toolName,
            argumentsJson: raw.argumentsJson,
            providerId: args.providerId,
            requestId: args.requestId,
            executionStatus: 'REJECTED_INVALID_ARGS',
            error: `Malformed JSON arguments: ${(err as Error).message}`,
          }),
        );
        continue;
      }

      const checked = def.inputSchema.safeParse(parsedJson);
      if (!checked.success) {
        const issue = checked.error.issues[0];
        out.push(
          LlmToolCallSchema.parse({
            callId: raw.callId,
            toolName: raw.toolName,
            argumentsJson: raw.argumentsJson,
            providerId: args.providerId,
            requestId: args.requestId,
            executionStatus: 'REJECTED_INVALID_ARGS',
            error: `Schema mismatch at '${issue?.path.join('.') || '<root>'}': ${issue?.message ?? 'invalid'}.`,
          }),
        );
        continue;
      }

      this.seenCallPayloads.set(callKey, {
        toolName: raw.toolName,
        argumentsJson: raw.argumentsJson,
      });
      if (def.mutatesState) {
        this.executedCallIds.add(callKey);
      }

      out.push(
        LlmToolCallSchema.parse({
          callId: raw.callId,
          toolName: raw.toolName,
          argumentsJson: raw.argumentsJson,
          parsedArguments: checked.data,
          providerId: args.providerId,
          requestId: args.requestId,
          executionStatus: 'NORMALIZED_PENDING_AUTH',
        }),
      );
    }

    return out;
  }
}
