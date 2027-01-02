import type { AgentSdkPorts } from '../types.js';
import { createAgentAdapter, type FullAgentSdkAdapter } from './base.js';

/**
 * Reference adapter implementation for OpenCode CLI.
 * Verified native conventions: .opencode/skills/<name>/SKILL.md, AGENTS.md,
 * opencode.json (mcp.servers.<name> type: local), .opencode/commands/<name>.md.
 */
export function createOpenCodeAdapter(ports: AgentSdkPorts): FullAgentSdkAdapter {
  return createAgentAdapter('opencode', ports);
}
