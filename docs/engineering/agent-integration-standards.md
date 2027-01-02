# UIForge Engineering Standards: Agent Integration & MCP Compliance

**Document ID:** `UIF-ENG-STD-009`  
**Contract:** `uiforge.contract.mcp-tool-envelope.v1` (Contract 62)  
**Owner Package:** `@uiforge/mcp-server` (Level 6)

---

## 1. Model Context Protocol Implementation Reality

- UIForge exposes `@uiforge/mcp-server` (`uiforge-mcp` binary) built on `@modelcontextprotocol/sdk@^1.5.0` over stdio JSON-RPC framing.
- The server reports the actual `LATEST_PROTOCOL_VERSION` negotiated by the installed SDK 1.x package rather than claiming unimplemented 2.x revisions or Streamable HTTP transports.
- Real subprocess stdio compatibility is verified by spawning `node packages/mcp-server/dist/cli.js` over `StdioClientTransport` in `packages/mcp-server/tests/mcp-protocol.test.ts`.
- All diagnostic logging goes strictly to `process.stderr`; `process.stdout` belongs exclusively to JSON-RPC frames.

## 2. Authoritative Read-Only MCP Tools

All five tools are strictly read-only, validate inputs with `.strict()` Zod schemas, and delegate directly to `UIForgeCoordinator`:

1. `scan_project` — Preserves the shipped legacy `{ task, analysis }` payload shape for backward compatibility. (Do not rename to `analyze_project`.)
2. `analyze_requirements` — Returns Contract 62 `McpToolEnvelope` wrapping Contract 30 outputs.
3. `build_product_specification` — Returns Contract 62 `McpToolEnvelope` wrapping Contract 31 specification, validation, and snapshot lineage.
4. `build_ux_architecture` — Returns Contract 62 `McpToolEnvelope` wrapping Contract 51 `UxArchitecture`.
5. `evaluate_ux_intelligence` — Returns Contract 62 `McpToolEnvelope` wrapping Contracts 51–55 UX intelligence bundle.

## 3. Ingress Boundary Isolation

- MCP tools never import filesystem mutation engines or LLM provider SDKs.
- All outputs remain agent-neutral (`provenance.agentNeutral: true`).
- Errors return `isError: true` with structured remediation hints and never fabricate approval or WCAG conformance claims.

## 4. Native Host Conventions

| Agent | Skills Path | Rules File | MCP Config | Native Commands | Hooks |
| --- | --- | --- | --- | --- | --- |
| OpenCode | `.opencode/skills/<name>/SKILL.md` | `AGENTS.md` | `opencode.json` (`mcp.servers.<name>`) | `.opencode/commands/<name>.md` | Unsupported |
| Claude Code | `.claude/skills/<name>/SKILL.md` | `CLAUDE.md` | `.mcp.json` (`mcpServers`) | `.claude/commands/<name>.md` | Opt-in only |
| Codex CLI | `.agents/skills/<name>/SKILL.md` | `AGENTS.md` | `.codex/config.toml` (`[mcp_servers.<name>]`) | Unsupported | Unsupported |
| Generic MCP | Reference only (`skills/`) | None assumed | `mcp.json` (`mcpServers`) | Unsupported | Unsupported |
