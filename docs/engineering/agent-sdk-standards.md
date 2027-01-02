# UIForge Engineering Standards: Multi-Agent SDK & Safe Lifecycle

**Document ID:** `UIF-ENG-STD-032`  
**Contract:** `uiforge.contract.agent-installation.v1` (Contract 57), `uiforge.contract.agent-context.v1` (Contract 58)  
**Owner Package:** `@uiforge/agent-sdk` (Level 5)

---

## 1. Architectural Separation (ADR-002, ADR-003, ADR-004)

`@uiforge/agent-sdk` sits at Level 5 and may import only `@uiforge/contracts`, `@uiforge/config`, `@uiforge/project-analyzer`, `@uiforge/core`, and `zod`. It must never import `@uiforge/llm-sdk` or any provider SDK.

## 2. Eight Authoritative SDK Interfaces

1. `AgentAdapter` — Top-level lifecycle entry point (`detect`, `assessCapabilities`, `plan`, `apply`, `validate`, `routeSkills`).
2. `AgentCapabilities` — Normalized 8-dimension capability contract (Contract 56).
3. `SkillInstaller` — Canonical skill discovery, validation, per-agent rendering, and planning.
4. `RuleInstaller` — Managed `<!-- UIFORGE:BEGIN -->` / `<!-- UIFORGE:END -->` block merging.
5. `MCPConfigurator` — Format-preserving JSON/TOML MCP merging and connectivity probing.
6. `CommandInstaller` — Native slash-command planning with unsupported-client transparency.
7. `ProjectContextProvider` — Secret-redacted, bounded read-only DTO derived from `ProjectAnalyzer.analyze()`.
8. `IntegrationValidator` — Post-install hash integrity, symlink containment, and Level 1–5 compatibility reports.

## 3. Transactional Lifecycle

All filesystem changes flow through:

`DETECT -> ASSESS -> PLAN (dry-run by default) -> VALIDATE PLAN -> AUTHORIZE -> APPLY -> VERIFY -> REPORT`

Lifecycle guarantees:
- **Plan hash integrity:** `apply()` recomputes the canonical SHA-256 integrity checksum of `plan` and rejects modified or foreign plans with `STALE_PLAN_HASH`. SHA-256 checksums detect accidental/out-of-band drift and are not cryptographic authentication against a caller holding the adapter process.
- **Precondition hashes:** Every existing file is re-hashed before any write; drift since planning aborts the apply step cleanly.
- **Lockfile guard:** Concurrent runs are blocked via `.uiforge/locks/install-<agentId>.lock` (always released in `finally`).
- **Backups & rollback:** Existing files are backed up under `.uiforge/backups/<planId>/` before overwrite. Partial write failures attempt reverse-order rollback and explicitly emit `PARTIAL_FAILURE_ROLLED_BACK` or `PARTIAL_FAILURE_MANUAL_RECOVERY_REQUIRED` — multi-file OS writes are never misrepresented as inherently atomic.
- **Ownership manifest:** Stored at `.uiforge/manifests/<agentId>-<scope>.json`. Uninstall removes only clean UIForge-owned artifacts and preserves user-modified content and unrelated config entries.

## 4. Security Boundaries

- All relative targets pass `assertSafeRelativePath()` and `resolveAuthorizedTarget()` rejecting `..`, absolute/drive/UNC paths, NUL bytes, Windows reserved device names, Alternate Data Streams (`:`), trailing dots/spaces, and escaping symlinks/junctions.
- OpenCode MCP configuration emits only the documented official `mcp.servers.<name>` representation (never duplicate `mcp.<name>` keys).
- JSON merges enforce `assertNoDangerousKeys()` (`__proto__`, `constructor`, `prototype`).
- Command arrays enforce `assertSafeCommandArgArray()` (no empty/NUL/CRLF tokens or single-token shell metacharacters).
- `DefaultIntegrationValidator` revalidates every manifest path through `resolveAuthorizedTarget()` so forged manifests cannot probe files outside `targetRoot`.
- `configMergeLimitations` documents transparently that standard JSON serialization does not preserve JSONC comments or custom whitespace, whereas the TOML table merger preserves unrelated lines and comments verbatim.
