import {
  AgentCompatibilityDocSourceSchema,
  type AgentCompatibilityDocSource,
  type AgentId,
} from '@uiforge/contracts';

export interface AgentConventionSpec {
  agentId: AgentId;
  displayName: string;
  supportedVersionRange: string;
  testedExactVersions: ReadonlyArray<string>;
  binaryNames: ReadonlyArray<string>;
  projectSkillsDir: string;
  userSkillsDirRelativeToHome: string;
  projectRulesFile: string;
  userRulesFileRelativeToHome: string;
  projectMcpConfigFile: string;
  userMcpConfigRelativeToHome: string;
  mcpConfigFormat: 'OPENCODE_JSON' | 'CLAUDE_MCP_JSON' | 'CODEX_TOML' | 'GENERIC_MCP_JSON';
  projectCommandsDir?: string;
  userCommandsDirRelativeToHome?: string;
  supportsHooks: boolean;
  hooksConfigFile?: string;
  supportsNativeSkills: boolean;
  supportsNativeRules: boolean;
  supportsNativeCommands: boolean;
  supportedTransports: ReadonlyArray<'stdio' | 'streamable-http' | 'sse'>;
  docSources: ReadonlyArray<AgentCompatibilityDocSource>;
}

const RAW_SOURCES: ReadonlyArray<AgentCompatibilityDocSource> = [
  {
    agentId: 'opencode',
    versionRange: '>=1.0.0 <2.0.0',
    url: 'https://opencode.ai/docs/skills/',
    section: 'Skills discovery (.opencode/skills, .claude/skills, ~/.config/opencode/skills)',
    verifiedAt: '2027-01-02',
    scope: 'BOTH',
    syntaxFormat: 'MARKDOWN_YAML',
    capabilityImplications:
      'Native on-demand skill discovery via SKILL.md frontmatter (name + description).',
    knownRestrictions: ['Skill folder name must match lowercase-hyphenated frontmatter name.'],
    verificationMethod: 'OFFICIAL_DOCS',
    confidence: 'HIGH',
  },
  {
    agentId: 'opencode',
    versionRange: '>=1.0.0 <2.0.0',
    url: 'https://opencode.ai/docs/mcp-servers/',
    section: 'Local MCP servers (opencode.json mcp.servers.<name> type: local)',
    verifiedAt: '2027-01-02',
    scope: 'BOTH',
    syntaxFormat: 'JSON',
    capabilityImplications: 'Supports local stdio MCP servers via command array in opencode.json.',
    knownRestrictions: [
      'Existing opencode.json keys and comments (if JSONC) must be preserved or backed up.',
    ],
    verificationMethod: 'CLI_HELP_PROBE',
    confidence: 'HIGH',
  },
  {
    agentId: 'opencode',
    versionRange: '>=1.0.0 <2.0.0',
    url: 'https://opencode.ai/docs/commands/',
    section: 'Custom slash commands (.opencode/commands/<name>.md)',
    verifiedAt: '2027-01-02',
    scope: 'BOTH',
    syntaxFormat: 'MARKDOWN_YAML',
    capabilityImplications: 'Native slash-command prompt templates with $ARGUMENTS support.',
    knownRestrictions: ['Name collisions with user commands must be flagged before overwriting.'],
    verificationMethod: 'OFFICIAL_DOCS',
    confidence: 'HIGH',
  },
  {
    agentId: 'claude-code',
    versionRange: '>=1.0.0',
    url: 'https://docs.anthropic.com/en/docs/claude-code/overview',
    section: 'CLAUDE.md, .claude/skills/, .claude/commands/, .mcp.json, hooks in settings.json',
    verifiedAt: '2027-01-02',
    scope: 'BOTH',
    syntaxFormat: 'JSON',
    capabilityImplications:
      'Full native support for skills, CLAUDE.md rules, .mcp.json stdio MCP, commands, and lifecycle hooks.',
    knownRestrictions: [
      'Hooks are opt-in only; claude binary not installed locally in this test environment.',
    ],
    verificationMethod: 'OFFICIAL_DOCS',
    confidence: 'HIGH',
  },
  {
    agentId: 'codex',
    versionRange: '>=0.100.0 <1.0.0',
    url: 'https://developers.openai.com/codex/mcp',
    section: 'AGENTS.md, .agents/skills/, config.toml [mcp_servers.<name>]',
    verifiedAt: '2027-01-02',
    scope: 'BOTH',
    syntaxFormat: 'TOML',
    capabilityImplications:
      'Hierarchical AGENTS.md instructions, .agents/skills/, TOML MCP server blocks, strict workspace sandboxing.',
    knownRestrictions: [
      'Sandbox and approval policies must never be bypassed by installer or tests.',
    ],
    verificationMethod: 'CLI_HELP_PROBE',
    confidence: 'HIGH',
  },
  {
    agentId: 'generic-mcp',
    versionRange: 'MCP 2024-11-05 / 2025-11-25 (SDK 1.x)',
    url: 'https://modelcontextprotocol.io/specification',
    section: 'Standard stdio transport JSON-RPC tool discovery & execution',
    verifiedAt: '2027-01-02',
    scope: 'PROTOCOL',
    syntaxFormat: 'JSON',
    capabilityImplications:
      'Standards-based MCP tool discovery/call only; no invented native skills/commands/hooks.',
    knownRestrictions: [
      'Protocol interoperability does not imply native support in every third-party client.',
    ],
    verificationMethod: 'PROTOCOL_TEST',
    confidence: 'HIGH',
  },
];

export const OFFICIAL_DOC_SOURCES: ReadonlyArray<AgentCompatibilityDocSource> = Object.freeze(
  RAW_SOURCES.map((s) => Object.freeze(AgentCompatibilityDocSourceSchema.parse(s))),
);

export const AGENT_CONVENTIONS: Readonly<Record<AgentId, AgentConventionSpec>> = Object.freeze({
  opencode: Object.freeze({
    agentId: 'opencode',
    displayName: 'OpenCode',
    supportedVersionRange: '>=1.0.0 <2.0.0',
    testedExactVersions: ['1.19.6'],
    binaryNames: ['opencode'],
    projectSkillsDir: '.opencode/skills',
    userSkillsDirRelativeToHome: '.config/opencode/skills',
    projectRulesFile: 'AGENTS.md',
    userRulesFileRelativeToHome: '.config/opencode/AGENTS.md',
    projectMcpConfigFile: 'opencode.json',
    userMcpConfigRelativeToHome: '.config/opencode/opencode.json',
    mcpConfigFormat: 'OPENCODE_JSON',
    projectCommandsDir: '.opencode/commands',
    userCommandsDirRelativeToHome: '.config/opencode/commands',
    supportsHooks: false,
    supportsNativeSkills: true,
    supportsNativeRules: true,
    supportsNativeCommands: true,
    supportedTransports: ['stdio', 'streamable-http'] as const,
    docSources: OFFICIAL_DOC_SOURCES.filter((d) => d.agentId === 'opencode'),
  }),
  'claude-code': Object.freeze({
    agentId: 'claude-code',
    displayName: 'Claude Code',
    supportedVersionRange: '>=1.0.0',
    testedExactVersions: [],
    binaryNames: ['claude'],
    projectSkillsDir: '.claude/skills',
    userSkillsDirRelativeToHome: '.claude/skills',
    projectRulesFile: 'CLAUDE.md',
    userRulesFileRelativeToHome: '.claude/CLAUDE.md',
    projectMcpConfigFile: '.mcp.json',
    userMcpConfigRelativeToHome: '.claude.json',
    mcpConfigFormat: 'CLAUDE_MCP_JSON',
    projectCommandsDir: '.claude/commands',
    userCommandsDirRelativeToHome: '.claude/commands',
    supportsHooks: true,
    hooksConfigFile: '.claude/settings.json',
    supportsNativeSkills: true,
    supportsNativeRules: true,
    supportsNativeCommands: true,
    supportedTransports: ['stdio', 'streamable-http', 'sse'] as const,
    docSources: OFFICIAL_DOC_SOURCES.filter((d) => d.agentId === 'claude-code'),
  }),
  codex: Object.freeze({
    agentId: 'codex',
    displayName: 'OpenAI Codex CLI',
    supportedVersionRange: '>=0.100.0 <1.0.0',
    testedExactVersions: ['0.180.0'],
    binaryNames: ['codex'],
    projectSkillsDir: '.agents/skills',
    userSkillsDirRelativeToHome: '.agents/skills',
    projectRulesFile: 'AGENTS.md',
    userRulesFileRelativeToHome: '.codex/AGENTS.md',
    projectMcpConfigFile: '.codex/config.toml',
    userMcpConfigRelativeToHome: '.codex/config.toml',
    mcpConfigFormat: 'CODEX_TOML',
    supportsHooks: false,
    supportsNativeSkills: true,
    supportsNativeRules: true,
    supportsNativeCommands: false,
    supportedTransports: ['stdio', 'streamable-http'] as const,
    docSources: OFFICIAL_DOC_SOURCES.filter((d) => d.agentId === 'codex'),
  }),
  'generic-mcp': Object.freeze({
    agentId: 'generic-mcp',
    displayName: 'Generic MCP Client',
    supportedVersionRange: 'MCP 2024-11-05 / 2025-11-25 (SDK 1.x)',
    testedExactVersions: ['@modelcontextprotocol/sdk@1.5.0'],
    binaryNames: [],
    projectSkillsDir: 'skills',
    userSkillsDirRelativeToHome: '.uiforge/skills',
    projectRulesFile: 'AGENTS.md',
    userRulesFileRelativeToHome: '.uiforge/AGENTS.md',
    projectMcpConfigFile: 'mcp.json',
    userMcpConfigRelativeToHome: '.uiforge/mcp.json',
    mcpConfigFormat: 'GENERIC_MCP_JSON',
    supportsHooks: false,
    supportsNativeSkills: false,
    supportsNativeRules: false,
    supportsNativeCommands: false,
    supportedTransports: ['stdio'] as const,
    docSources: OFFICIAL_DOC_SOURCES.filter((d) => d.agentId === 'generic-mcp'),
  }),
});

export function evaluateVersionCompatibility(
  agentId: AgentId,
  rawVersion?: string,
):
  | 'TESTED_EXACT'
  | 'DOCUMENTED_SUPPORTED'
  | 'EXPECTED_UNVERIFIED'
  | 'KNOWN_INCOMPATIBLE'
  | 'UNKNOWN' {
  if (!rawVersion) return 'UNKNOWN';
  const spec = AGENT_CONVENTIONS[agentId];
  const m = /(\d+)\.(\d+)\.(\d+)/.exec(rawVersion);
  if (!m) return 'UNKNOWN';
  const ver = `${m[1]}.${m[2]}.${m[3]}`;
  if (spec.testedExactVersions.includes(ver)) return 'TESTED_EXACT';
  const major = Number(m[1]);
  const minor = Number(m[2]);
  if (agentId === 'opencode') {
    if (major === 1) return 'DOCUMENTED_SUPPORTED';
    if (major === 0) return 'KNOWN_INCOMPATIBLE';
    return 'EXPECTED_UNVERIFIED';
  }
  if (agentId === 'claude-code') {
    if (major >= 1) return 'DOCUMENTED_SUPPORTED';
    return 'KNOWN_INCOMPATIBLE';
  }
  if (agentId === 'codex') {
    if (major === 0 && minor >= 100) return 'DOCUMENTED_SUPPORTED';
    if (major === 0 && minor < 100) return 'KNOWN_INCOMPATIBLE';
    return 'EXPECTED_UNVERIFIED';
  }
  return 'DOCUMENTED_SUPPORTED';
}
