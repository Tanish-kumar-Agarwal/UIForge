---
name: uiforge-agent-sdk
description: "Use when modifying @uiforge/agent-sdk, canonical portable skills under skills/, agent capability detection, transactional installers, config mergers, or cross-agent compatibility reports (Phase 12)."
---

# Multi-Agent SDK (`@uiforge/agent-sdk`)

One intelligence engine, multiple thin native adapters (`opencode`, `claude-code`, `codex`, `generic-mcp`). Keep `@uiforge/agent-sdk` strictly free of `@uiforge/llm-sdk` and provider SDK imports.

## Rules

1. Follow the transactional lifecycle: `DETECT -> ASSESS -> PLAN -> VALIDATE PLAN -> AUTHORIZE -> APPLY -> VERIFY -> REPORT`. Dry-run is default; `apply()` must verify recomputed `planHash` and precondition file hashes.
2. Never overwrite unowned files, user-modified artifacts, or unrelated JSON/TOML entries. Back up existing files under `.uiforge/backups/<planId>/` and document JSONC comment limitations honestly.
3. Pass every relative target (including manifest paths inside `DefaultIntegrationValidator`) through `resolveAuthorizedTarget()` to block traversal, drive prefixes, Windows reserved names, and escaping symlinks.
4. Keep the 12 canonical product skills in `skills/<name>/SKILL.md` strictly separate from internal `.claude/skills/uiforge-*` skills. Every canonical skill must contain all 10 mandatory sections and reference only implemented MCP tools.
5. Never elevate mocked MCP probes (`isMocked: true`) to `LEVEL_4_MCP_PROTOCOL` or `LEVEL_5_NATIVE_HOST_RUNTIME`. Record absent CLIs (e.g. `claude-code`) as `RUNTIME_VERIFICATION_PENDING` and unsupported native features as `NOT_APPLICABLE_WITH_JUSTIFICATION`.
6. Never auto-install mutating, commit, or push hooks.

## Verification

Run `pnpm build`, `pnpm typecheck`, `pnpm test:boundaries`, `pnpm test:licenses`, `pnpm test:skills`, and the Vitest suites for `@uiforge/agent-sdk` and `@uiforge/mcp-server`.

**Sources:** [agent capability standards](../../../docs/engineering/agent-capability-standards.md), [agent SDK standards](../../../docs/engineering/agent-sdk-standards.md), [portable skill standards](../../../docs/engineering/portable-skill-standards.md), [agent compatibility standards](../../../docs/engineering/agent-compatibility-standards.md), [ADR-003](../../../docs/architecture/ADR-003-agent-abstraction.md).
