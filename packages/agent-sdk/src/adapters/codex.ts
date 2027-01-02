import type { AgentSdkPorts } from '../types.js';
import { createAgentAdapter, type FullAgentSdkAdapter } from './base.js';

/**
 * Adapter implementation for OpenAI Codex CLI.
 * Verified native conventions: .agents/skills/<name>/SKILL.md, AGENTS.md,
 * .codex/config.toml ([mcp_servers.<name>]). No slash-command or hook auto-install.
 */
export function createCodexAdapter(ports: AgentSdkPorts): FullAgentSdkAdapter {
  return createAgentAdapter('codex', ports);
}
