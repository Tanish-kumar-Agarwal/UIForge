import type { AgentSdkPorts } from '../types.js';
import { createAgentAdapter, type FullAgentSdkAdapter } from './base.js';

/**
 * Standards-based fallback adapter for any generic MCP-compatible client.
 * Generates stdio mcp.json snippet only; never invents native skill/command/hook support.
 */
export function createGenericMcpAdapter(ports: AgentSdkPorts): FullAgentSdkAdapter {
  return createAgentAdapter('generic-mcp', ports);
}
