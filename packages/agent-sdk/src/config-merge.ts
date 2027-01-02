import { ErrorCategory, ErrorCode, UIForgeError } from '@uiforge/contracts';
import { assertNoDangerousKeys, assertSafeCommandArgArray } from './security.js';

export const UIFORGE_RULE_BEGIN =
  '<!-- UIFORGE:BEGIN (managed block — do not edit inside markers) -->';
export const UIFORGE_RULE_END = '<!-- UIFORGE:END -->';

export interface MergeResult {
  content: string;
  changed: boolean;
  collision?: boolean;
  collisionMessage?: string;
  limitations: string[];
}

export function mergeOwnedMarkdownBlock(
  existing: string | undefined,
  blockBody: string,
  action: 'UPSERT' | 'REMOVE',
): MergeResult {
  const managed = `${UIFORGE_RULE_BEGIN}\n${blockBody.trim()}\n${UIFORGE_RULE_END}`;
  if (existing === undefined) {
    if (action === 'REMOVE') return { content: '', changed: false, limitations: [] };
    return { content: `${managed}\n`, changed: true, limitations: [] };
  }

  const beginIdx = existing.indexOf(UIFORGE_RULE_BEGIN);
  const endIdx = existing.indexOf(UIFORGE_RULE_END);
  if (beginIdx !== -1 && endIdx !== -1 && endIdx > beginIdx) {
    const before = existing.slice(0, beginIdx);
    const after = existing.slice(endIdx + UIFORGE_RULE_END.length);
    const next =
      action === 'REMOVE'
        ? `${before.replace(/\s+$/, '')}${after.trim() ? `\n\n${after.replace(/^\s+/, '')}` : ''}\n`.replace(
            /^\n$/,
            '',
          )
        : `${before}${managed}${after}`;
    return { content: next, changed: next !== existing, limitations: [] };
  }

  if (beginIdx !== -1 || endIdx !== -1) {
    return {
      content: existing,
      changed: false,
      collision: true,
      collisionMessage:
        'Corrupted or incomplete UIFORGE rule block markers detected; preserving file untouched.',
      limitations: [],
    };
  }

  if (action === 'REMOVE') {
    return { content: existing, changed: false, limitations: [] };
  }
  const sep = existing.endsWith('\n') ? '\n' : '\n\n';
  return { content: `${existing}${sep}${managed}\n`, changed: true, limitations: [] };
}

function parseJsonSafe(raw: string, fileLabel: string): Record<string, unknown> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    throw new UIForgeError({
      code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
      category: ErrorCategory.VALIDATION,
      message: `Malformed JSON in '${fileLabel}': ${(err as Error).message}`,
      cause: err,
    });
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new UIForgeError({
      code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
      category: ErrorCategory.VALIDATION,
      message: `Expected top-level JSON object in '${fileLabel}'.`,
    });
  }
  assertNoDangerousKeys(parsed);
  return parsed as Record<string, unknown>;
}

export function mergeOpenCodeMcpJson(args: {
  existing: string | undefined;
  serverName: string;
  command: ReadonlyArray<string>;
  action: 'UPSERT' | 'REMOVE';
  isOwnedExisting?: boolean;
}): MergeResult {
  assertSafeCommandArgArray(args.command);
  const limitations = [
    'Standard JSON serialization does not preserve JSONC comments or custom whitespace; original file is backed up prior to write.',
  ];
  const root: Record<string, unknown> =
    args.existing !== undefined
      ? parseJsonSafe(args.existing, 'opencode.json')
      : { $schema: 'https://opencode.ai/config.json' };
  const mcpObj =
    root['mcp'] && typeof root['mcp'] === 'object' && !Array.isArray(root['mcp'])
      ? { ...(root['mcp'] as Record<string, unknown>) }
      : {};
  const serversObj =
    mcpObj['servers'] && typeof mcpObj['servers'] === 'object' && !Array.isArray(mcpObj['servers'])
      ? { ...(mcpObj['servers'] as Record<string, unknown>) }
      : {};

  const existingEntry = serversObj[args.serverName];
  const targetEntry = {
    type: 'local',
    command: [...args.command],
  };

  if (args.action === 'UPSERT') {
    if (existingEntry !== undefined && !args.isOwnedExisting) {
      if (JSON.stringify(existingEntry) === JSON.stringify(targetEntry)) {
        return { content: args.existing ?? '', changed: false, limitations };
      }
      return {
        content: args.existing ?? '',
        changed: false,
        collision: true,
        collisionMessage: `MCP server '${args.serverName}' already exists in opencode.json and is not UIForge-owned.`,
        limitations,
      };
    }
    serversObj[args.serverName] = targetEntry;
    mcpObj['servers'] = serversObj;
    root['mcp'] = mcpObj;
  } else {
    if (existingEntry === undefined) {
      return { content: args.existing ?? '', changed: false, limitations };
    }
    if (!args.isOwnedExisting) {
      return {
        content: args.existing ?? '',
        changed: false,
        collision: true,
        collisionMessage: `Refusing to remove non-UIForge-owned MCP server '${args.serverName}'.`,
        limitations,
      };
    }
    delete serversObj[args.serverName];
    mcpObj['servers'] = serversObj;
    root['mcp'] = mcpObj;
  }

  const next = `${JSON.stringify(root, null, 2)}\n`;
  return { content: next, changed: next !== args.existing, limitations };
}

export function mergeMcpServersJson(args: {
  existing: string | undefined;
  fileLabel: string;
  serverName: string;
  command: ReadonlyArray<string>;
  action: 'UPSERT' | 'REMOVE';
  isOwnedExisting?: boolean;
}): MergeResult {
  assertSafeCommandArgArray(args.command);
  const limitations = [
    'Standard JSON serialization does not preserve custom whitespace; original file is backed up prior to write.',
  ];
  const root: Record<string, unknown> =
    args.existing !== undefined ? parseJsonSafe(args.existing, args.fileLabel) : {};
  const servers =
    root['mcpServers'] &&
    typeof root['mcpServers'] === 'object' &&
    !Array.isArray(root['mcpServers'])
      ? { ...(root['mcpServers'] as Record<string, unknown>) }
      : {};
  const [cmd, ...rest] = args.command;
  const targetEntry = {
    type: 'stdio',
    command: cmd,
    args: rest,
  };
  const existingEntry = servers[args.serverName];

  if (args.action === 'UPSERT') {
    if (existingEntry !== undefined && !args.isOwnedExisting) {
      if (JSON.stringify(existingEntry) === JSON.stringify(targetEntry)) {
        return { content: args.existing ?? '', changed: false, limitations };
      }
      return {
        content: args.existing ?? '',
        changed: false,
        collision: true,
        collisionMessage: `MCP server '${args.serverName}' already exists in ${args.fileLabel} and is not UIForge-owned.`,
        limitations,
      };
    }
    servers[args.serverName] = targetEntry;
    root['mcpServers'] = servers;
  } else {
    if (existingEntry === undefined)
      return { content: args.existing ?? '', changed: false, limitations };
    if (!args.isOwnedExisting) {
      return {
        content: args.existing ?? '',
        changed: false,
        collision: true,
        collisionMessage: `Refusing to remove non-UIForge-owned MCP server '${args.serverName}'.`,
        limitations,
      };
    }
    delete servers[args.serverName];
    root['mcpServers'] = servers;
  }
  const next = `${JSON.stringify(root, null, 2)}\n`;
  return { content: next, changed: next !== args.existing, limitations };
}

function escapeTomlString(s: string): string {
  return `"${s.replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"`;
}

/**
 * Format- and comment-preserving TOML table section merger for Codex `[mcp_servers.<name>]`.
 * Preserves all unrelated lines, comments, model, sandbox_mode, approval_policy, and other servers verbatim!
 */
export function mergeCodexTomlMcp(args: {
  existing: string | undefined;
  serverName: string;
  command: ReadonlyArray<string>;
  action: 'UPSERT' | 'REMOVE';
  isOwnedExisting?: boolean;
}): MergeResult {
  assertSafeCommandArgArray(args.command);
  const [cmd, ...rest] = args.command;
  const header = `[mcp_servers.${args.serverName}]`;
  const block = [
    header,
    `command = ${escapeTomlString(cmd!)}`,
    `args = [${rest.map(escapeTomlString).join(', ')}]`,
  ].join('\n');

  if (args.existing === undefined) {
    if (args.action === 'REMOVE') return { content: '', changed: false, limitations: [] };
    return { content: `${block}\n`, changed: true, limitations: [] };
  }

  const lines = args.existing.replaceAll('\r\n', '\n').split('\n');
  const startIdx = lines.findIndex((l) => l.trim() === header);

  if (startIdx === -1) {
    if (args.action === 'REMOVE')
      return { content: args.existing, changed: false, limitations: [] };
    const sep = args.existing.endsWith('\n') ? '\n' : '\n\n';
    return { content: `${args.existing}${sep}${block}\n`, changed: true, limitations: [] };
  }

  let endIdx = lines.length;
  for (let i = startIdx + 1; i < lines.length; i++) {
    if (/^\s*\[/.test(lines[i]!)) {
      endIdx = i;
      break;
    }
  }
  const existingBlock = lines.slice(startIdx, endIdx).join('\n').trim();

  if (args.action === 'UPSERT') {
    if (!args.isOwnedExisting && existingBlock !== block.trim()) {
      return {
        content: args.existing,
        changed: false,
        collision: true,
        collisionMessage: `TOML section ${header} already exists and is not UIForge-owned.`,
        limitations: [],
      };
    }
    const nextLines = [
      ...lines.slice(0, startIdx),
      ...block.split('\n'),
      '',
      ...lines.slice(endIdx),
    ];
    const next =
      nextLines
        .join('\n')
        .replace(/\n{3,}/g, '\n\n')
        .trimEnd() + '\n';
    return { content: next, changed: next !== args.existing, limitations: [] };
  }

  if (!args.isOwnedExisting) {
    return {
      content: args.existing,
      changed: false,
      collision: true,
      collisionMessage: `Refusing to remove non-UIForge-owned TOML section ${header}.`,
      limitations: [],
    };
  }
  const nextLines = [...lines.slice(0, startIdx), ...lines.slice(endIdx)];
  const next = nextLines
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trimEnd();
  return { content: next ? `${next}\n` : '', changed: true, limitations: [] };
}
