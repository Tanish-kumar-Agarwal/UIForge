# UIForge Engineering Standards: Agent Capability Model

**Document ID:** `UIF-ENG-STD-031`  
**Contract:** `uiforge.contract.agent-capability.v1` (Contract 56)  
**Owner Package:** `@uiforge/agent-sdk`

---

## 1. Eight Mandatory Capability Dimensions

Every coding-agent integration declares and probes eight distinct capability dimensions rather than assuming a single binary "supported" flag:

1. `SKILLS` — Native on-demand `SKILL.md` discovery vs portable reference files only.
2. `RULES` — Native instruction file loading (`AGENTS.md`, `CLAUDE.md`) via managed marker blocks.
3. `MCP` — Local stdio / Streamable HTTP Model Context Protocol configuration.
4. `COMMANDS` — Native custom slash-command markdown templates (never invented for clients lacking them, e.g. Codex CLI or Generic MCP).
5. `PROJECT_CONTEXT` — Bounded, secret-redacted read-only DTO reusing `@uiforge/project-analyzer`.
6. `BROWSER` — Explicitly separated from agent binary access (`browserMode: 'UIFORGE_ADAPTER'`).
7. `FILE_OPERATIONS` — Workspace-restricted file capabilities (`delete: false` by default).
8. `HOOKS` — Optional, opt-in lifecycle hooks only; mutating, commit, or push hooks are never auto-installed.

## 2. Declared Support vs Effective Availability

Each entry separates:
- `declaredSupport`: What official documentation states the client family supports.
- `effectiveAvailability`: What is actually usable in the current environment (`AVAILABLE`, `DISABLED`, `DOCUMENTED_ONLY`, `BLOCKED_BY_PERMISSION`, `VERSION_INCOMPATIBLE`, `UNSUPPORTED`).
- `runtimeVerificationStatus`: Never promoted to `RUNTIME_VERIFIED` by static docs or mocked probes.

## 3. Detection States

CLI probing uses safe `execFile` invocations (zero shell interpolation) with secret redaction and explicit timeout handling, producing one of: `DETECTED`, `NOT_INSTALLED`, `VERSION_UNSUPPORTED`, `PERMISSION_DENIED`, `TIMEOUT`, `INVALID_CONFIG`, `MALFORMED_VERSION_OUTPUT`, or `NOT_APPLICABLE` (Generic MCP).

## 4. Compatibility Evidence Honesty

- `opencode`: `>=1.0.0 <2.0.0`, tested locally at `1.19.6` for `--version` / CLI help discovery.
- `codex`: `>=0.100.0 <1.0.0`, tested locally at `0.180.0` for `--version` / CLI help discovery.
- `claude-code`: `>=1.0.0`, `NOT_INSTALLED` in environments without the `claude` CLI (`DOCUMENTED_ONLY` / `RUNTIME_VERIFICATION_PENDING`).
- `generic-mcp`: `@modelcontextprotocol/sdk@1.5.0` stdio protocol only; no native skills, rules, commands, or hooks are invented.
