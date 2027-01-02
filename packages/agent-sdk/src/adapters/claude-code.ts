import type { AgentSdkPorts } from '../types.js';
import { createAgentAdapter, type FullAgentSdkAdapter } from './base.js';

/**
 * Adapter implementation for Claude Code.
 * Documented native conventions: .claude/skills/<name>/SKILL.md, CLAUDE.md,
 * .mcp.json (mcpServers), .claude/commands/<name>.md, optional opt-in hooks.
 */
export function createClaudeCodeAdapter(ports: AgentSdkPorts): FullAgentSdkAdapter {
  return createAgentAdapter('claude-code', ports);
}
