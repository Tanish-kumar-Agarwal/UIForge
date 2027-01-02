---
name: uiforge-llm-sdk
description: "Use when modifying @uiforge/llm-sdk, model capabilities, structured output validation, streaming normalization, tool-call normalization, retries/fallbacks, or token/cost tracking (Phase 12)."
---

# Independent LLM SDK (`@uiforge/llm-sdk`)

`@uiforge/llm-sdk` is a Level 2 provider-neutral abstraction. It must never import `@uiforge/agent-sdk`, coding-agent adapters, or external provider SDK packages without explicit governance approval.

## Rules

1. Enforce privacy policies (`localOnly`, `allowRemoteProviders`, `allowedProviderIds`) and `ModelCapabilities` checks before invoking any adapter.
2. Never retry or fall back on `USER_CANCELLED`, `BUDGET_EXCEEDED`, or `REFUSAL`. Guard fallback chains with `visitedKeys` to block cycles and re-verify compatibility per hop.
3. Validate structured outputs with strict Zod schemas; reject truncated, refused, or oversized payloads. Mark normalized tool calls `NORMALIZED_PENDING_AUTH` — never auto-execute mutating tools.
4. Use integer micro-USD cost tracking with explicit status (`LOCAL_NO_PROVIDER_FEE`, `UNKNOWN_COST`, `ESTIMATED`, `PROVIDER_REPORTED`). Never fabricate zero costs for unknown remote pricing.
5. Keep `liveVerified: false` on mocked/fake-fetch adapters and inject `ClockPort` for deterministic timeout/retry tests.

## Verification

Run `pnpm build`, `pnpm typecheck`, `pnpm test:boundaries`, `pnpm test:licenses`, and the `@uiforge/llm-sdk` Vitest suite.

**Sources:** [LLM SDK standards](../../../docs/engineering/llm-sdk-standards.md), [ADR-004](../../../docs/architecture/ADR-004-llm-provider-abstraction.md).
