---
name: uiforge-mcp-tools
description: "Use when adding or changing a tool, handler, transport, or protocol version in the UIForge MCP server (packages/mcp-server). Keeps handlers thin, inputs parsed, and writes behind approval."
---

# MCP tools

A tool handler does three things: parse the arguments, call `UIForgeCoordinator`, return JSON. If it does a fourth, move that to `core`.

## Add a tool

1. Write the coordinator method in `packages/core` first and test it there.
2. Define the input as a Zod schema. Treat every argument as hostile. A cast such as `args as { rootPath?: string }` checks nothing.
3. Name the tool `verb_noun`. Write the description for an agent that must choose between tools: what it returns, and whether it changes anything.
4. Return a payload that parses against a schema in `@uiforge/contracts`. On failure, set `isError: true` and return the error's `toJSON()`.
5. Extend `packages/mcp-server/tests/mcp-protocol.test.ts`. Drive a real client over `InMemoryTransport`: list the tools, call yours, then call it with bad input.

## Fences

- Never import a filesystem writer or a mutation engine here.
- A tool that would write returns `ERR_SECURITY_APPROVAL_REQUIRED` with the diff to approve. The agent cannot approve its own diff. See **uiforge-project-safety**.
- Under stdio, stdout belongs to the protocol. Log to `process.stderr`. One `console.log` corrupts the stream.
- No code for one specific agent. Claude Code, Cursor, and the rest get the same tool.
- No model calls. UIForge answers the agent and never reasons for it.

## Known conflicts

- The ADRs specify `@modelcontextprotocol/server` 2.x with `versionNegotiation` and Streamable HTTP. The code uses `@modelcontextprotocol/sdk` 1.x over stdio only, and `mcp-protocol.test.ts` covers both `InMemoryTransport` and a live `StdioClientTransport` subprocess spawning `dist/cli.js`. Check the installed SDK before you write to an API an ADR names.
- ADR-003 calls the scan tool `analyze_project`. It shipped as `scan_project`. Do not rename it, because clients call it. Keep its legacy `{ task, analysis }` payload shape; the four Phase 12 tools (`analyze_requirements`, `build_product_specification`, `build_ux_architecture`, `evaluate_ux_intelligence`) return Contract 62 `McpToolEnvelope`.

**Added here, not in the docs:** `verb_noun` names, stderr logging, and the bad-input test.

**Sources:** [agent integration standards](../../../docs/engineering/agent-integration-standards.md), [ADR-003](../../../docs/architecture/ADR-003-agent-abstraction.md), [ADR-004](../../../docs/architecture/ADR-004-llm-provider-abstraction.md).
