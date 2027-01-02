# UIForge Engineering Standards: Independent LLM Provider SDK

**Document ID:** `UIF-ENG-STD-033`  
**Contract:** `uiforge.contract.llm-provider.v1` (Contract 61)  
**Owner Package:** `@uiforge/llm-sdk` (Level 2)

---

## 1. Strict Independence from Coding Agents

`@uiforge/llm-sdk` imports only `@uiforge/contracts`, `@uiforge/config`, and `zod`. It holds zero dependencies on `@uiforge/agent-sdk`, OpenCode, Claude Code, Codex, or external provider SDK packages. UIForge's deterministic core engines run completely without any LLM provider configured.

## 2. Capability-Aware Request Execution

- `ProviderRegistry` stores adapter instances and per-model `ModelCapabilities` (`VERIFIED`, `DECLARED`, `UNSUPPORTED`, `UNKNOWN`).
- Requests are checked against privacy policy (`localOnly`, `allowRemoteProviders`, `allowedProviderIds`) and model capabilities (image input, tool calling, structured output mode, streaming, temperature) before any network/provider call is made.
- Three built-in adapters demonstrate multi-protocol extensibility without adding external npm dependencies:
  - `MockProviderAdapter` (deterministic offline testing, `liveVerified: false`).
  - `OpenAiCompatibleProviderAdapter` (REST/SSE protocol via injected `fetchImpl`).
  - `OllamaLocalProviderAdapter` (local NDJSON protocol via injected `fetchImpl`, `isLocal: true`).

## 3. Genuine Incremental Streaming, Structured Output & Tool Calls

- `OpenAiCompatibleProviderAdapter.stream()` sends `stream: true` and `stream_options: { include_usage: true }`, parsing SSE frames incrementally via `sse-parser.ts` (`readBodyChunks` + `decodeUtf8Chunks` + `parseSseEvents`). First deltas reach consumers before the server finishes transmitting. Requires both `data: [DONE]` and `finish_reason` before reporting completion.
- `OllamaLocalProviderAdapter.stream()` sends `stream: true`, parsing NDJSON lines incrementally via `ndjson-parser.ts`, normalizing native object `tool_calls[].function.arguments`, and requiring `done: true` before reporting completion.
- Both adapters enforce `redirect: 'manual'` (blocking `3xx` redirects against SSRF), `timeToFirstOutputMs`, `streamIdleTimeoutMs`, abort propagation, and `reader.cancel()` / `releaseLock()` cleanup in `finally`. DNS resolution/rebinding cannot be guaranteed by URL parsing alone and is documented as a transport limitation.
- Structured output validates JSON against strict Zod schemas, distinguishes native strict schema vs JSON-only vs prompt-requested modes, rejects truncated/refused/oversized payloads, and validates streamed JSON only after clean completion.
- `ToolCallNormalizer` validates registered tool names, parses JSON arguments safely against Zod schemas, rejects repeat mutating call IDs and conflicting payloads for identical call IDs (`REJECTED_DUPLICATE`), and marks valid calls `NORMALIZED_PENDING_AUTH`. In-memory deduplication does not guarantee distributed exactly-once execution.
- `assertSafeProviderEndpoint` blocks plaintext non-loopback HTTP, IPv4-mapped IPv6 (`::ffff:...`), RFC1918, CGNAT (`100.64.0.0/10`), link-local, `0.0.0.0/8`, IPv6 ULA/link-local, trailing-dot `localhost.`, embedded credentials, and invalid ports.

## 4. Timeouts, Retries, Fallbacks & Cost Tracking

- Uses an injectable `ClockPort` for deterministic retry backoff/jitter and deadline testing.
- Never retries or falls back on caller cancellation (`USER_CANCELLED`), `BUDGET_EXCEEDED`, or `REFUSAL`.
- Prevents fallback cycles via `visitedKeys` and verifies capability + privacy compatibility on every fallback hop.
- Tracks token usage (`PROVIDER_REPORTED`, `LOCAL_ESTIMATE`, `PARTIAL`, `UNAVAILABLE`) and integer micro-USD cost estimates using `BigInt` ceiling math with `Number.MAX_SAFE_INTEGER` overflow protection (`LOCAL_NO_PROVIDER_FEE` for local adapters; `UNKNOWN_COST` when pricing is absent — distinct from explicit `$0` pricing).
- Error messages pass secret redaction before escaping.
- `stream()` and `invoke()` both enforce `maxCostMicroUsd` and `workflowBudgetMicroUsd` post-response; pre-call exact cost guarantees are not claimed where provider billing is unavailable or uncertain.
