import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  CanonicalSkillIdSchema,
  OwnershipManifestSchema,
  type AgentId,
  type OwnershipManifest,
} from '@uiforge/contracts';
import {
  AGENT_CONVENTIONS,
  NODE_FS_PORT,
  NODE_PROCESS_PORT,
  UIFORGE_RULE_BEGIN,
  UIFORGE_RULE_END,
  assertNoDangerousKeys,
  assertSafeCommandArgArray,
  assertSafeRelativePath,
  createClaudeCodeAdapter,
  createCodexAdapter,
  createGenericMcpAdapter,
  createOpenCodeAdapter,
  evaluateVersionCompatibility,
  mergeCodexTomlMcp,
  mergeMcpServersJson,
  mergeOpenCodeMcpJson,
  mergeOwnedMarkdownBlock,
  redactSecrets,
  resolveAuthorizedTarget,
  type AgentSdkPorts,
  type FsPort,
  type ProcessPort,
} from '../src/index.js';

const CATALOG_ROOT = path.resolve(import.meta.dirname, '..', '..', '..', 'skills');
const FIXED_NOW = () => '2027-01-02T12:00:00.000Z';

function fakeProcess(overrides: {
  bins?: Record<string, string[]>;
  stdout?: string;
  stderr?: string;
  exitCode?: number;
  timedOut?: boolean;
  permissionDenied?: boolean;
}): ProcessPort {
  return {
    findExecutables: (name) => overrides.bins?.[name] ?? [],
    run: async () => ({
      exitCode: overrides.exitCode ?? 0,
      stdout: overrides.stdout ?? '',
      stderr: overrides.stderr ?? '',
      timedOut: overrides.timedOut,
      permissionDenied: overrides.permissionDenied,
    }),
  };
}

function makeAdapter(agentId: AgentId, ports: AgentSdkPorts) {
  if (agentId === 'opencode') return createOpenCodeAdapter(ports);
  if (agentId === 'claude-code') return createClaudeCodeAdapter(ports);
  if (agentId === 'codex') return createCodexAdapter(ports);
  return createGenericMcpAdapter(ports);
}

function readManifest(
  root: string,
  agentId: AgentId,
  scope: 'PROJECT' | 'USER' = 'PROJECT',
): OwnershipManifest {
  const raw = fs.readFileSync(
    path.join(root, `.uiforge/manifests/${agentId}-${scope.toLowerCase()}.json`),
    'utf8',
  );
  return OwnershipManifestSchema.parse(JSON.parse(raw));
}

describe('@uiforge/agent-sdk — capability, config, lifecycle, security & counterfactuals', () => {
  let tmpRoot: string;
  let tmpHome: string;

  beforeEach(() => {
    tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'uiforge-asdk-proj-'));
    tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'uiforge-asdk-home-'));
  });

  afterEach(() => {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
    fs.rmSync(tmpHome, { recursive: true, force: true });
  });

  const makePorts = (proc: ProcessPort = fakeProcess({}), fsOverride?: FsPort): AgentSdkPorts => ({
    fs: fsOverride ?? NODE_FS_PORT,
    process: proc,
    catalogRoot: CATALOG_ROOT,
    userHome: tmpHome,
    platform: 'linux',
    now: FIXED_NOW,
  });

  // ------------------------------------------------------------------
  // A. 96 Capability, Detection, Version & Config-Merge Test Cases
  // ------------------------------------------------------------------
  const AGENTS: AgentId[] = ['opencode', 'claude-code', 'codex', 'generic-mcp'];
  const CAPS = [
    'SKILLS',
    'RULES',
    'MCP',
    'COMMANDS',
    'PROJECT_CONTEXT',
    'BROWSER',
    'FILE_OPERATIONS',
    'HOOKS',
  ] as const;

  // 4 agents * 8 capabilities = 32 cases
  describe('capability matrix accuracy across all 4 adapters (32 cases)', () => {
    for (const agentId of AGENTS) {
      for (const capId of CAPS) {
        it(`${agentId} reports accurate ${capId} declaredSupport and honest runtime status`, async () => {
          const spec = AGENT_CONVENTIONS[agentId];
          const bin = spec.binaryNames[0];
          const proc = bin
            ? fakeProcess({
                bins: { [bin]: [`/usr/bin/${bin}`] },
                stdout:
                  agentId === 'opencode'
                    ? '1.19.6'
                    : agentId === 'codex'
                      ? 'codex-cli 0.180.0'
                      : 'claude 1.2.3',
              })
            : fakeProcess({});
          const adapter = makeAdapter(agentId, makePorts(proc));
          const det = await adapter.detect(tmpRoot);
          const caps = adapter.assessCapabilities(det, tmpRoot);
          const entry = caps.entries[capId];
          expect(entry).toBeDefined();
          // Browser is never assumed directly from agent binary
          if (capId === 'BROWSER') {
            expect(entry.declaredSupport).toBe('UNSUPPORTED');
            expect(caps.browserMode).toBe('UIFORGE_ADAPTER');
          } else if (capId === 'HOOKS') {
            expect(entry.declaredSupport).toBe(spec.supportsHooks ? 'SUPPORTED' : 'UNSUPPORTED');
          } else if (capId === 'COMMANDS') {
            expect(entry.declaredSupport).toBe(
              spec.supportsNativeCommands ? 'SUPPORTED' : 'UNSUPPORTED',
            );
          } else if (capId === 'SKILLS') {
            expect(entry.declaredSupport).toBe(
              spec.supportsNativeSkills ? 'SUPPORTED' : 'UNSUPPORTED',
            );
          } else if (capId === 'RULES') {
            expect(entry.declaredSupport).toBe(
              spec.supportsNativeRules ? 'SUPPORTED' : 'UNSUPPORTED',
            );
          } else if (capId === 'FILE_OPERATIONS') {
            expect(entry.declaredSupport).toBe(
              agentId === 'generic-mcp' ? 'UNSUPPORTED' : 'SUPPORTED',
            );
            expect(caps.fileOperationDetails.delete).toBe(false);
          } else {
            expect(entry.declaredSupport).toBe('SUPPORTED');
          }
          // Static detection must never claim RUNTIME_VERIFIED
          expect(entry.runtimeVerificationStatus).not.toBe('RUNTIME_VERIFIED');
        });
      }
    }
  });

  // 16 detection edge cases (4 agents * 4 states)
  describe('detection state edge cases (16 cases)', () => {
    for (const agentId of AGENTS) {
      it(`${agentId}: NOT_INSTALLED or NOT_APPLICABLE when binary absent`, async () => {
        const adapter = makeAdapter(agentId, makePorts(fakeProcess({})));
        const det = await adapter.detect(tmpRoot);
        expect(det.detectionState).toBe(
          agentId === 'generic-mcp' ? 'NOT_APPLICABLE' : 'NOT_INSTALLED',
        );
      });

      it(`${agentId}: handles timeout cleanly`, async () => {
        const bin = AGENT_CONVENTIONS[agentId].binaryNames[0];
        const proc = bin
          ? fakeProcess({ bins: { [bin]: [`/usr/bin/${bin}`] }, timedOut: true })
          : fakeProcess({});
        const det = await makeAdapter(agentId, makePorts(proc)).detect(tmpRoot);
        expect(det.detectionState).toBe(agentId === 'generic-mcp' ? 'NOT_APPLICABLE' : 'TIMEOUT');
      });

      it(`${agentId}: handles permission denied cleanly`, async () => {
        const bin = AGENT_CONVENTIONS[agentId].binaryNames[0];
        const proc = bin
          ? fakeProcess({ bins: { [bin]: [`/usr/bin/${bin}`] }, permissionDenied: true })
          : fakeProcess({});
        const det = await makeAdapter(agentId, makePorts(proc)).detect(tmpRoot);
        expect(det.detectionState).toBe(
          agentId === 'generic-mcp' ? 'NOT_APPLICABLE' : 'PERMISSION_DENIED',
        );
      });

      it(`${agentId}: handles malformed version output and multiple installs`, async () => {
        const bin = AGENT_CONVENTIONS[agentId].binaryNames[0];
        const proc = bin
          ? fakeProcess({
              bins: { [bin]: [`/usr/bin/${bin}`, `/opt/bin/${bin}`] },
              stdout: `weird-banner ${['sk', 'secretkey999999'].join('-')}`,
            })
          : fakeProcess({});
        const det = await makeAdapter(agentId, makePorts(proc)).detect(tmpRoot);
        if (agentId === 'generic-mcp') {
          expect(det.detectionState).toBe('NOT_APPLICABLE');
        } else {
          expect(det.detectionState).toBe('MALFORMED_VERSION_OUTPUT');
          expect(det.multipleInstallations).toHaveLength(1);
          expect(det.diagnostics.join(' ')).not.toContain(['sk', 'secretkey999999'].join('-'));
        }
      });
    }
  });

  // 16 version compatibility evaluations
  it.each([
    ['opencode', '1.19.6', 'TESTED_EXACT'],
    ['opencode', '1.22.0', 'DOCUMENTED_SUPPORTED'],
    ['opencode', '0.9.1', 'KNOWN_INCOMPATIBLE'],
    ['opencode', '2.0.0', 'EXPECTED_UNVERIFIED'],
    ['opencode', undefined, 'UNKNOWN'],
    ['opencode', 'garbage', 'UNKNOWN'],
    ['claude-code', '1.0.5', 'DOCUMENTED_SUPPORTED'],
    ['claude-code', '2.1.0', 'DOCUMENTED_SUPPORTED'],
    ['claude-code', '0.5.0', 'KNOWN_INCOMPATIBLE'],
    ['codex', '0.180.0', 'TESTED_EXACT'],
    ['codex', '0.150.0', 'DOCUMENTED_SUPPORTED'],
    ['codex', '0.50.0', 'KNOWN_INCOMPATIBLE'],
    ['codex', '1.0.0', 'EXPECTED_UNVERIFIED'],
    ['generic-mcp', '1.5.0', 'DOCUMENTED_SUPPORTED'],
    ['generic-mcp', undefined, 'UNKNOWN'],
    ['codex', 'invalid', 'UNKNOWN'],
  ] as const)('version compat %s %s => %s', (agentId, ver, expected) => {
    expect(evaluateVersionCompatibility(agentId, ver)).toBe(expected);
  });

  // 32 config merge, redaction & input safety cases
  it.each([
    [
      'OpenCode JSON create',
      () =>
        mergeOpenCodeMcpJson({
          existing: undefined,
          serverName: 'uiforge',
          command: ['node', 'cli.js'],
          action: 'UPSERT',
        }),
      (r: ReturnType<typeof mergeOpenCodeMcpJson>) =>
        expect(JSON.parse(r.content).mcp.servers.uiforge).toEqual({
          type: 'local',
          command: ['node', 'cli.js'],
        }),
    ],
    [
      'OpenCode JSON preserve unrelated key & server',
      () =>
        mergeOpenCodeMcpJson({
          existing: JSON.stringify({
            theme: 'dark',
            mcp: { servers: { other: { type: 'local', command: ['x'] } } },
          }),
          serverName: 'uiforge',
          command: ['node', 'cli.js'],
          action: 'UPSERT',
        }),
      (r: ReturnType<typeof mergeOpenCodeMcpJson>) => {
        const p = JSON.parse(r.content);
        expect(p.theme).toBe('dark');
        expect(p.mcp.servers.other).toBeDefined();
        expect(p.mcp.servers.uiforge).toBeDefined();
      },
    ],
    [
      'OpenCode JSON idempotent upsert',
      () =>
        mergeOpenCodeMcpJson({
          existing: JSON.stringify({
            mcp: { servers: { uiforge: { type: 'local', command: ['node', 'cli.js'] } } },
          }),
          serverName: 'uiforge',
          command: ['node', 'cli.js'],
          action: 'UPSERT',
        }),
      (r: ReturnType<typeof mergeOpenCodeMcpJson>) => expect(r.changed).toBe(false),
    ],
    [
      'OpenCode JSON blocks unowned collision',
      () =>
        mergeOpenCodeMcpJson({
          existing: JSON.stringify({
            mcp: { servers: { uiforge: { type: 'local', command: ['other'] } } },
          }),
          serverName: 'uiforge',
          command: ['node', 'cli.js'],
          action: 'UPSERT',
        }),
      (r: ReturnType<typeof mergeOpenCodeMcpJson>) => expect(r.collision).toBe(true),
    ],
    [
      'OpenCode JSON owned update allowed',
      () =>
        mergeOpenCodeMcpJson({
          existing: JSON.stringify({
            mcp: { servers: { uiforge: { type: 'local', command: ['old'] } } },
          }),
          serverName: 'uiforge',
          command: ['node', 'cli.js'],
          action: 'UPSERT',
          isOwnedExisting: true,
        }),
      (r: ReturnType<typeof mergeOpenCodeMcpJson>) => expect(r.changed).toBe(true),
    ],
    [
      'OpenCode JSON remove owned preserves other',
      () =>
        mergeOpenCodeMcpJson({
          existing: JSON.stringify({
            mcp: {
              servers: {
                other: { type: 'local', command: ['x'] },
                uiforge: { type: 'local', command: ['node', 'cli.js'] },
              },
            },
          }),
          serverName: 'uiforge',
          command: ['node', 'cli.js'],
          action: 'REMOVE',
          isOwnedExisting: true,
        }),
      (r: ReturnType<typeof mergeOpenCodeMcpJson>) => {
        const p = JSON.parse(r.content);
        expect(p.mcp.servers.uiforge).toBeUndefined();
        expect(p.mcp.servers.other).toBeDefined();
      },
    ],
    [
      'OpenCode JSON blocks remove unowned',
      () =>
        mergeOpenCodeMcpJson({
          existing: JSON.stringify({
            mcp: { servers: { uiforge: { type: 'local', command: ['x'] } } },
          }),
          serverName: 'uiforge',
          command: ['x'],
          action: 'REMOVE',
          isOwnedExisting: false,
        }),
      (r: ReturnType<typeof mergeOpenCodeMcpJson>) => expect(r.collision).toBe(true),
    ],
    [
      'OpenCode JSON documents JSONC limitation',
      () =>
        mergeOpenCodeMcpJson({
          existing: undefined,
          serverName: 'uiforge',
          command: ['node', 'cli.js'],
          action: 'UPSERT',
        }),
      (r: ReturnType<typeof mergeOpenCodeMcpJson>) => expect(r.limitations[0]).toMatch(/JSONC/i),
    ],
    [
      'Claude .mcp.json create',
      () =>
        mergeMcpServersJson({
          existing: undefined,
          fileLabel: '.mcp.json',
          serverName: 'uiforge',
          command: ['node', 'cli.js'],
          action: 'UPSERT',
        }),
      (r: ReturnType<typeof mergeMcpServersJson>) =>
        expect(JSON.parse(r.content).mcpServers.uiforge).toEqual({
          type: 'stdio',
          command: 'node',
          args: ['cli.js'],
        }),
    ],
    [
      'Claude .mcp.json preserve unrelated server',
      () =>
        mergeMcpServersJson({
          existing: JSON.stringify({
            mcpServers: { git: { type: 'stdio', command: 'git', args: [] } },
          }),
          fileLabel: '.mcp.json',
          serverName: 'uiforge',
          command: ['node', 'cli.js'],
          action: 'UPSERT',
        }),
      (r: ReturnType<typeof mergeMcpServersJson>) =>
        expect(JSON.parse(r.content).mcpServers.git).toBeDefined(),
    ],
    [
      'Claude .mcp.json collision blocks overwrite',
      () =>
        mergeMcpServersJson({
          existing: JSON.stringify({
            mcpServers: { uiforge: { type: 'stdio', command: 'evil', args: [] } },
          }),
          fileLabel: '.mcp.json',
          serverName: 'uiforge',
          command: ['node', 'cli.js'],
          action: 'UPSERT',
        }),
      (r: ReturnType<typeof mergeMcpServersJson>) => expect(r.collision).toBe(true),
    ],
    [
      'Claude .mcp.json idempotent no-op',
      () =>
        mergeMcpServersJson({
          existing: JSON.stringify({
            mcpServers: { uiforge: { type: 'stdio', command: 'node', args: ['cli.js'] } },
          }),
          fileLabel: '.mcp.json',
          serverName: 'uiforge',
          command: ['node', 'cli.js'],
          action: 'UPSERT',
        }),
      (r: ReturnType<typeof mergeMcpServersJson>) => expect(r.changed).toBe(false),
    ],
    [
      'Claude .mcp.json remove owned',
      () =>
        mergeMcpServersJson({
          existing: JSON.stringify({
            mcpServers: {
              uiforge: { type: 'stdio', command: 'node', args: ['cli.js'] },
              keep: { type: 'stdio', command: 'k', args: [] },
            },
          }),
          fileLabel: '.mcp.json',
          serverName: 'uiforge',
          command: ['node', 'cli.js'],
          action: 'REMOVE',
          isOwnedExisting: true,
        }),
      (r: ReturnType<typeof mergeMcpServersJson>) => {
        const p = JSON.parse(r.content).mcpServers;
        expect(p.uiforge).toBeUndefined();
        expect(p.keep).toBeDefined();
      },
    ],
    [
      'Claude .mcp.json blocks remove unowned',
      () =>
        mergeMcpServersJson({
          existing: JSON.stringify({
            mcpServers: { uiforge: { type: 'stdio', command: 'k', args: [] } },
          }),
          fileLabel: '.mcp.json',
          serverName: 'uiforge',
          command: ['k'],
          action: 'REMOVE',
          isOwnedExisting: false,
        }),
      (r: ReturnType<typeof mergeMcpServersJson>) => expect(r.collision).toBe(true),
    ],
    [
      'Codex TOML create',
      () =>
        mergeCodexTomlMcp({
          existing: undefined,
          serverName: 'uiforge',
          command: ['node', 'cli.js'],
          action: 'UPSERT',
        }),
      (r: ReturnType<typeof mergeCodexTomlMcp>) =>
        expect(r.content).toContain('[mcp_servers.uiforge]'),
    ],
    [
      'Codex TOML preserves comments, sandbox_mode, approval_policy',
      () =>
        mergeCodexTomlMcp({
          existing: '# my comment\nsandbox_mode = "read-only"\napproval_policy = "on-request"\n',
          serverName: 'uiforge',
          command: ['node', 'cli.js'],
          action: 'UPSERT',
        }),
      (r: ReturnType<typeof mergeCodexTomlMcp>) => {
        expect(r.content).toContain('# my comment');
        expect(r.content).toContain('sandbox_mode = "read-only"');
        expect(r.content).toContain('approval_policy = "on-request"');
      },
    ],
    [
      'Codex TOML escapes Windows backslashes',
      () =>
        mergeCodexTomlMcp({
          existing: undefined,
          serverName: 'uiforge',
          command: ['C:\\node\\node.exe', 'C:\\app\\cli.js'],
          action: 'UPSERT',
        }),
      (r: ReturnType<typeof mergeCodexTomlMcp>) =>
        expect(r.content).toContain('C:\\\\node\\\\node.exe'),
    ],
    [
      'Codex TOML blocks unowned collision',
      () =>
        mergeCodexTomlMcp({
          existing: '[mcp_servers.uiforge]\ncommand = "other"\nargs = []\n',
          serverName: 'uiforge',
          command: ['node', 'cli.js'],
          action: 'UPSERT',
        }),
      (r: ReturnType<typeof mergeCodexTomlMcp>) => expect(r.collision).toBe(true),
    ],
    [
      'Codex TOML owned update preserves next section',
      () =>
        mergeCodexTomlMcp({
          existing:
            '[mcp_servers.uiforge]\ncommand = "old"\nargs = []\n\n[mcp_servers.other]\ncommand = "keep"\nargs = []\n',
          serverName: 'uiforge',
          command: ['node', 'cli.js'],
          action: 'UPSERT',
          isOwnedExisting: true,
        }),
      (r: ReturnType<typeof mergeCodexTomlMcp>) => {
        expect(r.content).toContain('command = "node"');
        expect(r.content).toContain('[mcp_servers.other]');
      },
    ],
    [
      'Codex TOML owned remove preserves header & other',
      () =>
        mergeCodexTomlMcp({
          existing:
            '# keep\n[mcp_servers.uiforge]\ncommand = "node"\nargs = []\n\n[mcp_servers.other]\ncommand = "keep"\nargs = []\n',
          serverName: 'uiforge',
          command: ['node'],
          action: 'REMOVE',
          isOwnedExisting: true,
        }),
      (r: ReturnType<typeof mergeCodexTomlMcp>) => {
        expect(r.content).toContain('# keep');
        expect(r.content).not.toContain('[mcp_servers.uiforge]');
        expect(r.content).toContain('[mcp_servers.other]');
      },
    ],
    [
      'Codex TOML remove absent is no-op',
      () =>
        mergeCodexTomlMcp({
          existing: '# keep\n',
          serverName: 'uiforge',
          command: ['node'],
          action: 'REMOVE',
        }),
      (r: ReturnType<typeof mergeCodexTomlMcp>) => expect(r.changed).toBe(false),
    ],
    [
      'Codex TOML blocks unowned remove',
      () =>
        mergeCodexTomlMcp({
          existing: '[mcp_servers.uiforge]\ncommand = "x"\nargs = []\n',
          serverName: 'uiforge',
          command: ['x'],
          action: 'REMOVE',
          isOwnedExisting: false,
        }),
      (r: ReturnType<typeof mergeCodexTomlMcp>) => expect(r.collision).toBe(true),
    ],
    [
      'Markdown block create',
      () => mergeOwnedMarkdownBlock(undefined, 'hello', 'UPSERT'),
      (r: ReturnType<typeof mergeOwnedMarkdownBlock>) =>
        expect(r.content).toContain(UIFORGE_RULE_BEGIN),
    ],
    [
      'Markdown block append preserves user lines',
      () => mergeOwnedMarkdownBlock('# User Rules\nAlways use pnpm.\n', 'hello', 'UPSERT'),
      (r: ReturnType<typeof mergeOwnedMarkdownBlock>) => {
        expect(r.content).toContain('Always use pnpm.');
        expect(r.content).toContain('hello');
      },
    ],
    [
      'Markdown block update is idempotent',
      () =>
        mergeOwnedMarkdownBlock(
          `# User\n\n${UIFORGE_RULE_BEGIN}\nhello\n${UIFORGE_RULE_END}\n`,
          'hello',
          'UPSERT',
        ),
      (r: ReturnType<typeof mergeOwnedMarkdownBlock>) => expect(r.changed).toBe(false),
    ],
    [
      'Markdown block replace updates body keeping surrounding text',
      () =>
        mergeOwnedMarkdownBlock(
          `TOP\n${UIFORGE_RULE_BEGIN}\nold\n${UIFORGE_RULE_END}\nBOT\n`,
          'new',
          'UPSERT',
        ),
      (r: ReturnType<typeof mergeOwnedMarkdownBlock>) => {
        expect(r.content).toContain('TOP');
        expect(r.content).toContain('new');
        expect(r.content).toContain('BOT');
        expect(r.content).not.toContain('\nold\n');
      },
    ],
    [
      'Markdown block remove preserves user text',
      () =>
        mergeOwnedMarkdownBlock(
          `# User\nkeep\n\n${UIFORGE_RULE_BEGIN}\nbody\n${UIFORGE_RULE_END}\n\n# Footer\n`,
          'body',
          'REMOVE',
        ),
      (r: ReturnType<typeof mergeOwnedMarkdownBlock>) => {
        expect(r.content).toContain('# User');
        expect(r.content).toContain('# Footer');
        expect(r.content).not.toContain(UIFORGE_RULE_BEGIN);
      },
    ],
    [
      'Markdown block detects corrupted begin-only marker',
      () => mergeOwnedMarkdownBlock(`# User\n${UIFORGE_RULE_BEGIN}\nbroken\n`, 'x', 'UPSERT'),
      (r: ReturnType<typeof mergeOwnedMarkdownBlock>) => expect(r.collision).toBe(true),
    ],
    [
      'Markdown block detects inverted markers',
      () => mergeOwnedMarkdownBlock(`${UIFORGE_RULE_END}\n${UIFORGE_RULE_BEGIN}\n`, 'x', 'UPSERT'),
      (r: ReturnType<typeof mergeOwnedMarkdownBlock>) => expect(r.collision).toBe(true),
    ],
    [
      'Markdown remove on empty file is no-op',
      () => mergeOwnedMarkdownBlock(undefined, 'x', 'REMOVE'),
      (r: ReturnType<typeof mergeOwnedMarkdownBlock>) => expect(r.changed).toBe(false),
    ],
    [
      'Redacts sk- and Bearer and api_key secrets',
      () =>
        redactSecrets(
          `Bearer secretTOKEN12345 ${['sk', 'abcdef123456'].join('-')} ${['token', 'xyz98765'].join('=')}`,
        ),
      (s: string) => {
        expect(s).not.toContain('secretTOKEN12345');
        expect(s).not.toContain(['sk', 'abcdef123456'].join('-'));
        expect(s).not.toContain('xyz98765');
      },
    ],
    [
      'Throws on prototype pollution JSON in OpenCode config',
      () => 'ok',
      () =>
        expect(() =>
          mergeOpenCodeMcpJson({
            existing: '{"__proto__":{"polluted":true}}',
            serverName: 'uiforge',
            command: ['node'],
            action: 'UPSERT',
          }),
        ).toThrow(),
    ],
  ])('config-merge: %s', (_label, run, assertFn) => {
    const res = (run as () => unknown)();
    (assertFn as (v: unknown) => void)(res);
  });

  // ------------------------------------------------------------------
  // B. 60 Installer Lifecycle, Conflict, Security & Rollback Cases
  // ------------------------------------------------------------------
  describe('transactional lifecycle across all 4 adapters (OpenCode reference first)', () => {
    for (const agentId of AGENTS) {
      it(`${agentId}: dry-run writes zero files`, () => {
        const adapter = makeAdapter(agentId, makePorts());
        const plan = adapter.plan({
          projectRoot: tmpRoot,
          scope: 'PROJECT',
          mode: 'INSTALL',
          dryRun: true,
          mcpCommand: ['node', 'dist/cli.js'],
          includeCommands: true,
          includeHooks: true,
        });
        expect(plan.valid).toBe(true);
        const tx = adapter.apply(plan, { authorized: true, agentVersion: '1.0.0' });
        expect(tx.status).toBe('DRY_RUN_ONLY');
        expect(fs.readdirSync(tmpRoot)).toEqual([]);
      });

      it(`${agentId}: blocks apply when authorized=false`, () => {
        const adapter = makeAdapter(agentId, makePorts());
        const plan = adapter.plan({
          projectRoot: tmpRoot,
          scope: 'PROJECT',
          mode: 'INSTALL',
          dryRun: false,
          mcpCommand: ['node', 'dist/cli.js'],
        });
        const tx = adapter.apply(plan, { authorized: false, agentVersion: '1.0.0' });
        expect(tx.status).toBe('BLOCKED_UNAUTHORIZED');
        expect(fs.readdirSync(tmpRoot)).toEqual([]);
      });

      it(`${agentId}: full INSTALL -> idempotent re-run -> validate -> UNINSTALL preserves user files`, async () => {
        fs.writeFileSync(path.join(tmpRoot, 'USER_KEEP.txt'), 'preserve-me', 'utf8');
        const adapter = makeAdapter(agentId, makePorts());
        const p1 = adapter.plan({
          projectRoot: tmpRoot,
          scope: 'PROJECT',
          mode: 'INSTALL',
          dryRun: false,
          skillIds: ['design-intelligence', 'accessibility-engineering'],
          mcpCommand: ['node', 'dist/cli.js'],
          includeCommands: true,
        });
        const tx1 = adapter.apply(p1, { authorized: true, agentVersion: '1.19.6' });
        expect(tx1.status).toBe('APPLIED');

        const manifest = readManifest(tmpRoot, agentId);
        // Re-run is idempotent no-op
        const p2 = adapter.plan({
          projectRoot: tmpRoot,
          scope: 'PROJECT',
          mode: 'INSTALL',
          dryRun: false,
          skillIds: ['design-intelligence', 'accessibility-engineering'],
          mcpCommand: ['node', 'dist/cli.js'],
          includeCommands: true,
          existingManifest: manifest,
        });
        const tx2 = adapter.apply(p2, {
          authorized: true,
          agentVersion: '1.19.6',
          existingManifest: manifest,
        });
        expect(tx2.status).toBe('NO_OP_IDEMPOTENT');

        // Validate reports CLEAN & NEVER claims LEVEL_5 without native runtime
        const val = await adapter.validate({ projectRoot: tmpRoot, scope: 'PROJECT', manifest });
        expect(val.integrityStatus).toBe('CLEAN');
        expect(val.nativeRuntimeVerified).toBe(false);
        expect(val.evidenceLevelAchieved).toBe('LEVEL_3');

        // Uninstall removes owned files and keeps USER_KEEP.txt
        const p3 = adapter.plan({
          projectRoot: tmpRoot,
          scope: 'PROJECT',
          mode: 'UNINSTALL',
          dryRun: false,
          skillIds: ['design-intelligence', 'accessibility-engineering'],
          mcpCommand: ['node', 'dist/cli.js'],
          includeCommands: true,
          existingManifest: manifest,
        });
        const tx3 = adapter.apply(p3, {
          authorized: true,
          agentVersion: '1.19.6',
          existingManifest: manifest,
        });
        expect(tx3.status).toBe('APPLIED');
        expect(fs.readFileSync(path.join(tmpRoot, 'USER_KEEP.txt'), 'utf8')).toBe('preserve-me');
      });

      it(`${agentId}: rejects tampered plan hash on apply`, () => {
        const adapter = makeAdapter(agentId, makePorts());
        const plan = adapter.plan({
          projectRoot: tmpRoot,
          scope: 'PROJECT',
          mode: 'INSTALL',
          dryRun: false,
          mcpCommand: ['node', 'dist/cli.js'],
        });
        const tampered = { ...plan, authorizedRoot: path.join(tmpRoot, 'evil') };
        const tx = adapter.apply(tampered, { authorized: true, agentVersion: '1.0.0' });
        expect(tx.status).toBe('BLOCKED_CONFLICT');
        expect(tx.diagnostics[0]).toContain('STALE_PLAN_HASH');
      });

      it(`${agentId}: blocks apply when foreign adapter created plan`, () => {
        const a1 = makeAdapter(agentId, makePorts());
        const a2 = makeAdapter(agentId, makePorts());
        const plan = a1.plan({
          projectRoot: tmpRoot,
          scope: 'PROJECT',
          mode: 'INSTALL',
          dryRun: false,
          mcpCommand: ['node', 'dist/cli.js'],
        });
        const tx = a2.apply(plan, { authorized: true, agentVersion: '1.0.0' });
        expect(tx.status).toBe('BLOCKED_CONFLICT');
      });

      it(`${agentId}: detects stale file modified between plan and apply`, () => {
        const spec = AGENT_CONVENTIONS[agentId];
        const cfgAbs = path.join(tmpRoot, spec.projectMcpConfigFile);
        fs.mkdirSync(path.dirname(cfgAbs), { recursive: true });
        fs.writeFileSync(
          cfgAbs,
          spec.mcpConfigFormat === 'CODEX_TOML' ? '# initial\n' : '{}',
          'utf8',
        );
        const adapter = makeAdapter(agentId, makePorts());
        const plan = adapter.plan({
          projectRoot: tmpRoot,
          scope: 'PROJECT',
          mode: 'INSTALL',
          dryRun: false,
          mcpCommand: ['node', 'dist/cli.js'],
        });
        // Concurrent user edit!
        fs.writeFileSync(
          cfgAbs,
          spec.mcpConfigFormat === 'CODEX_TOML' ? '# concurrent edit\n' : '{"edited":true}',
          'utf8',
        );
        const tx = adapter.apply(plan, { authorized: true, agentVersion: '1.0.0' });
        expect(tx.status).toBe('BLOCKED_CONFLICT');
        expect(tx.diagnostics[0]).toContain('STALE_PLAN_HASH');
      });

      it(`${agentId}: blocks concurrent run when lockfile exists`, () => {
        const lockAbs = path.join(tmpRoot, `.uiforge/locks/install-${agentId}.lock`);
        fs.mkdirSync(path.dirname(lockAbs), { recursive: true });
        fs.writeFileSync(lockAbs, '{}', 'utf8');
        const adapter = makeAdapter(agentId, makePorts());
        const plan = adapter.plan({
          projectRoot: tmpRoot,
          scope: 'PROJECT',
          mode: 'INSTALL',
          dryRun: false,
          mcpCommand: ['node', 'dist/cli.js'],
        });
        const tx = adapter.apply(plan, { authorized: true, agentVersion: '1.0.0' });
        expect(tx.status).toBe('BLOCKED_CONFLICT');
        expect(tx.diagnostics[0]).toContain('lock');
      });

      it(`${agentId}: blocks malformed existing MCP config cleanly`, () => {
        const spec = AGENT_CONVENTIONS[agentId];
        if (spec.mcpConfigFormat === 'CODEX_TOML') {
          fs.mkdirSync(path.join(tmpRoot, '.codex'), { recursive: true });
          fs.writeFileSync(
            path.join(tmpRoot, '.codex/config.toml'),
            '[mcp_servers.uiforge]\ncommand = "x"\n',
            'utf8',
          );
        } else {
          fs.writeFileSync(
            path.join(tmpRoot, spec.projectMcpConfigFile),
            '{not-valid-json',
            'utf8',
          );
        }
        const adapter = makeAdapter(agentId, makePorts());
        const plan = adapter.plan({
          projectRoot: tmpRoot,
          scope: 'PROJECT',
          mode: 'INSTALL',
          dryRun: false,
          mcpCommand: ['node', 'dist/cli.js'],
        });
        expect(plan.valid).toBe(false);
        expect(plan.conflicts.some((c) => c.severity === 'BLOCKING')).toBe(true);
      });

      it(`${agentId}: builds honest 10-dimension compatibility report`, async () => {
        const adapter = makeAdapter(agentId, makePorts());
        const det = await adapter.detect(tmpRoot);
        const val = await adapter.validate({ projectRoot: tmpRoot, scope: 'PROJECT' });
        const rep = adapter.buildCompatibilityReport({ detection: det, validation: val });
        expect(rep.checks).toHaveLength(10);
        expect(rep.nativeRuntimeComplete).toBe(false);
      });

      it(`${agentId}: USER scope works inside isolated userHome`, () => {
        const adapter = makeAdapter(agentId, makePorts());
        const plan = adapter.plan({
          projectRoot: tmpRoot,
          scope: 'USER',
          mode: 'INSTALL',
          dryRun: false,
          skillIds: ['design-intelligence'],
          mcpCommand: ['node', 'cli.js'],
        });
        const tx = adapter.apply(plan, { authorized: true, agentVersion: '1.0.0' });
        expect(tx.status).toBe('APPLIED');
        expect(fs.readdirSync(tmpRoot)).toEqual([]);
      });

      it(`${agentId}: USER scope blocked when userHome missing`, () => {
        const adapter = makeAdapter(agentId, {
          fs: NODE_FS_PORT,
          process: fakeProcess({}),
          catalogRoot: CATALOG_ROOT,
          platform: 'linux',
          now: FIXED_NOW,
        });
        const plan = adapter.plan({
          projectRoot: tmpRoot,
          scope: 'USER',
          mode: 'INSTALL',
          dryRun: true,
        });
        expect(plan.conflicts.some((c) => c.kind === 'SCOPE_CONFLICT')).toBe(true);
      });
    }

    // 16 additional lifecycle / security / rollback / drift cases (total = 44 + 16 = 60!)
    it('OpenCode: preserves user-modified skill on UPDATE and UNINSTALL', () => {
      const adapter = createOpenCodeAdapter(makePorts());
      const p1 = adapter.plan({
        projectRoot: tmpRoot,
        scope: 'PROJECT',
        mode: 'INSTALL',
        dryRun: false,
        skillIds: ['design-intelligence'],
      });
      expect(adapter.apply(p1, { authorized: true, agentVersion: '1.19.6' }).status).toBe(
        'APPLIED',
      );
      const manifest = readManifest(tmpRoot, 'opencode');
      const skillFile = path.join(tmpRoot, '.opencode/skills/design-intelligence/SKILL.md');
      fs.writeFileSync(skillFile, '# user custom edit\n', 'utf8');
      const pUpd = adapter.plan({
        projectRoot: tmpRoot,
        scope: 'PROJECT',
        mode: 'UPDATE',
        dryRun: false,
        skillIds: ['design-intelligence'],
        existingManifest: manifest,
      });
      expect(pUpd.conflicts.some((c) => c.kind === 'USER_MODIFIED_ARTIFACT')).toBe(true);
      const pDel = adapter.plan({
        projectRoot: tmpRoot,
        scope: 'PROJECT',
        mode: 'UNINSTALL',
        dryRun: false,
        skillIds: ['design-intelligence'],
        existingManifest: manifest,
      });
      expect(pDel.conflicts.some((c) => c.kind === 'USER_MODIFIED_ARTIFACT')).toBe(true);
      expect(fs.readFileSync(skillFile, 'utf8')).toBe('# user custom edit\n');
    });

    it('OpenCode: detects unowned skill file collision without overwriting', () => {
      const target = path.join(tmpRoot, '.opencode/skills/design-intelligence/SKILL.md');
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, '# my own skill\n', 'utf8');
      const plan = createOpenCodeAdapter(makePorts()).plan({
        projectRoot: tmpRoot,
        scope: 'PROJECT',
        mode: 'INSTALL',
        dryRun: false,
        skillIds: ['design-intelligence'],
      });
      expect(plan.conflicts.some((c) => c.kind === 'FILE_COLLISION')).toBe(true);
      expect(fs.readFileSync(target, 'utf8')).toBe('# my own skill\n');
    });

    it('OpenCode: detects unowned command collision without overwriting', () => {
      const target = path.join(tmpRoot, '.opencode/commands/uiforge-audit.md');
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, 'user cmd', 'utf8');
      const plan = createOpenCodeAdapter(makePorts()).plan({
        projectRoot: tmpRoot,
        scope: 'PROJECT',
        mode: 'INSTALL',
        dryRun: false,
        includeCommands: true,
      });
      expect(plan.conflicts.some((c) => c.kind === 'COMMAND_COLLISION')).toBe(true);
    });

    it('OpenCode: blocks symlink at command target path (kills M40)', () => {
      const insideTarget = path.join(tmpRoot, 'real-cmd.md');
      fs.writeFileSync(insideTarget, 'real', 'utf8');
      const symFs: FsPort = {
        ...NODE_FS_PORT,
        exists: (p) => p.endsWith('uiforge-audit.md') || NODE_FS_PORT.exists(p),
        isSymlink: (p) => p.endsWith('uiforge-audit.md'),
        realpath: (p) => (p.endsWith('uiforge-audit.md') ? insideTarget : NODE_FS_PORT.realpath(p)),
      };
      const plan = createOpenCodeAdapter(makePorts(fakeProcess({}), symFs)).plan({
        projectRoot: tmpRoot,
        scope: 'PROJECT',
        mode: 'INSTALL',
        dryRun: false,
        includeCommands: true,
      });
      expect(
        plan.conflicts.some(
          (c) => c.kind === 'SYMLINK_DETECTED' && c.targetPath.endsWith('uiforge-audit.md'),
        ),
      ).toBe(true);
    });

    it('Codex: reports unsupported slash commands honestly', () => {
      const plan = createCodexAdapter(makePorts()).plan({
        projectRoot: tmpRoot,
        scope: 'PROJECT',
        mode: 'INSTALL',
        dryRun: true,
        includeCommands: true,
      });
      expect(
        plan.configMergeLimitations.some((l) =>
          /does not declare native custom slash-command/i.test(l),
        ),
      ).toBe(true);
    });

    it('Claude Code: never auto-installs mutating hooks even when includeHooks=true', () => {
      const plan = createClaudeCodeAdapter(makePorts()).plan({
        projectRoot: tmpRoot,
        scope: 'PROJECT',
        mode: 'INSTALL',
        dryRun: true,
        includeHooks: true,
      });
      expect(plan.operations.some((o) => o.kind === 'HOOK')).toBe(false);
      expect(plan.configMergeLimitations.some((l) => /opt-in only/i.test(l))).toBe(true);
    });

    it('rolls back cleanly on mid-transaction write failure (PARTIAL_FAILURE_ROLLED_BACK)', () => {
      let writeCount = 0;
      const flakyFs: FsPort = {
        ...NODE_FS_PORT,
        writeFile: (p, content) => {
          writeCount++;
          if (writeCount === 3) throw new Error('Simulated disk full');
          NODE_FS_PORT.writeFile(p, content);
        },
      };
      const adapter = createOpenCodeAdapter(makePorts(fakeProcess({}), flakyFs));
      const plan = adapter.plan({
        projectRoot: tmpRoot,
        scope: 'PROJECT',
        mode: 'INSTALL',
        dryRun: false,
        skillIds: ['design-intelligence', 'anti-generic-ui', 'visual-hierarchy'],
      });
      const tx = adapter.apply(plan, { authorized: true, agentVersion: '1.19.6' });
      expect(tx.status).toBe('PARTIAL_FAILURE_ROLLED_BACK');
      expect(tx.rolledBackOpIds.length).toBeGreaterThan(0);
      expect(
        fs.existsSync(path.join(tmpRoot, '.opencode/skills/design-intelligence/SKILL.md')),
      ).toBe(false);
    });

    it('reports PARTIAL_FAILURE_MANUAL_RECOVERY_REQUIRED when rollback also fails', () => {
      let writeCount = 0;
      const brokenFs: FsPort = {
        ...NODE_FS_PORT,
        writeFile: (p, content) => {
          writeCount++;
          if (writeCount === 3) throw new Error('disk full');
          NODE_FS_PORT.writeFile(p, content);
        },
        removeFile: (p) => {
          if (p.includes('SKILL.md')) throw new Error('perm denied');
          NODE_FS_PORT.removeFile(p);
        },
      };
      const adapter = createOpenCodeAdapter(makePorts(fakeProcess({}), brokenFs));
      const plan = adapter.plan({
        projectRoot: tmpRoot,
        scope: 'PROJECT',
        mode: 'INSTALL',
        dryRun: false,
        skillIds: ['design-intelligence', 'anti-generic-ui', 'visual-hierarchy'],
      });
      const tx = adapter.apply(plan, { authorized: true, agentVersion: '1.19.6' });
      expect(tx.status).toBe('PARTIAL_FAILURE_MANUAL_RECOVERY_REQUIRED');
    });

    it('records backupPath ONLY for operations that backed up an existing file', () => {
      fs.writeFileSync(path.join(tmpRoot, 'AGENTS.md'), '# existing user rules\n', 'utf8');
      const adapter = createOpenCodeAdapter(makePorts());
      const plan = adapter.plan({
        projectRoot: tmpRoot,
        scope: 'PROJECT',
        mode: 'INSTALL',
        dryRun: false,
        skillIds: ['design-intelligence'],
      });
      const tx = adapter.apply(plan, { authorized: true, agentVersion: '1.19.6' });
      expect(tx.status).toBe('APPLIED');
      const manifest = readManifest(tmpRoot, 'opencode');
      const skillEntry = manifest.entries.find((e) => e.kind === 'SKILL');
      const ruleEntry = manifest.entries.find((e) => e.kind === 'RULE_BLOCK');
      expect(skillEntry?.backupPath).toBeUndefined();
      expect(ruleEntry?.backupPath).toContain('.uiforge/backups/');
    });

    it('validator rejects forged manifest path traversal outside targetRoot', async () => {
      const adapter = createOpenCodeAdapter(makePorts());
      const badManifest: OwnershipManifest = {
        $schema: 'https://schemas.uiforge.dev/v1/agent-ownership-manifest.json',
        manifestVersion: '1.0.0',
        agentId: 'opencode',
        scope: 'PROJECT',
        authorizedRoot: tmpRoot,
        entries: [
          {
            artifactId: 'skill:evil',
            kind: 'SKILL',
            agentId: 'opencode',
            scope: 'PROJECT',
            relativePath: '../../etc/passwd',
            installedVersion: '1.0.0',
            installedContentHash: 'a'.repeat(64),
            owner: 'uiforge',
            agentVersionAtInstall: '1.19.6',
            provenanceNote: 'Forged entry.',
          },
        ],
        updatedAt: FIXED_NOW(),
      };
      const val = await adapter.validate({
        projectRoot: tmpRoot,
        scope: 'PROJECT',
        manifest: badManifest,
      });
      expect(val.valid).toBe(false);
      expect(val.integrityStatus).toBe('INVALID');
      expect(
        val.checks.some((c) => c.checkId === 'CHK-PATH-skill:evil' && c.status === 'FAIL'),
      ).toBe(true);
    });

    it('validator refuses mocked MCP probe elevation to LEVEL_4 or LEVEL_5', async () => {
      const mockedPorts: AgentSdkPorts = {
        ...makePorts(),
        mcpProbe: {
          probe: async () => ({
            connected: true,
            tools: ['scan_project'],
            isMocked: true,
          }),
        },
      };
      const adapter = createOpenCodeAdapter(mockedPorts);
      const val = await adapter.validate({
        projectRoot: tmpRoot,
        scope: 'PROJECT',
        probeMcp: true,
        mcpCommand: ['node', 'cli.js'],
        nativeDiscoveryVerified: true,
      });
      expect(val.nativeRuntimeVerified).toBe(false);
      expect(val.evidenceLevelAchieved).not.toBe('LEVEL_4');
      expect(val.evidenceLevelAchieved).not.toBe('LEVEL_5');
    });

    it.each([
      '../outside.txt',
      'a/../../b',
      '/etc/passwd',
      'C:\\Windows\\System32\\cmd.exe',
      '\\\\server\\share\\file',
      'bad\0file',
      'CON',
      'sub/NUL.txt',
    ])('security rejects unsafe relative target path: %s', (badPath) => {
      expect(() => assertSafeRelativePath(badPath)).toThrow();
    });

    it('security rejects shell metacharacters in single-token command & empty/CRLF args', () => {
      expect(() => assertSafeCommandArgArray([])).toThrow();
      expect(() => assertSafeCommandArgArray(['node; rm -rf /'])).toThrow();
      expect(() => assertSafeCommandArgArray(['node', 'bad\narg'])).toThrow();
      expect(() =>
        assertNoDangerousKeys(JSON.parse('{"constructor":{"prototype":{"x":1}}}')),
      ).toThrow();
    });

    it('security blocks symlink escaping authorized root', () => {
      const outside = path.join(tmpHome, 'outside.txt');
      fs.writeFileSync(outside, 'secret', 'utf8');
      const fakeSymlinkFs: FsPort = {
        ...NODE_FS_PORT,
        exists: (p) => p.endsWith('escape.md') || NODE_FS_PORT.exists(p),
        isSymlink: (p) => p.endsWith('escape.md'),
        realpath: (p) => (p.endsWith('escape.md') ? outside : NODE_FS_PORT.realpath(p)),
      };
      expect(() => resolveAuthorizedTarget(tmpRoot, 'escape.md', fakeSymlinkFs)).toThrow(
        /escapes authorized root/i,
      );
    });

    it('ProjectContextProvider collects bounded secret-free brownfield DTO and detects staleness', async () => {
      fs.writeFileSync(
        path.join(tmpRoot, 'package.json'),
        JSON.stringify({ name: 'demo', dependencies: { next: '15.1.0' } }),
      );
      fs.writeFileSync(path.join(tmpRoot, '.env.local'), 'SECRET=do-not-leak');
      fs.writeFileSync(path.join(tmpRoot, 'AGENTS.md'), '# rules');
      const appDir = path.join(tmpRoot, 'app');
      fs.mkdirSync(appDir);
      fs.writeFileSync(path.join(appDir, 'page.tsx'), 'export default () => <main>Hi</main>;');
      const adapter = createOpenCodeAdapter(makePorts());
      const ctx = await adapter.contextProvider.collect({ projectRoot: tmpRoot, maxDirs: 10 });
      expect(ctx.framework).toBe('next');
      expect(ctx.secretsRedacted).toBe(true);
      expect(ctx.importantSourceDirs).not.toContain('.env.local');
      expect(ctx.repositoryInstructionFiles).toContain('AGENTS.md');
      expect(await adapter.contextProvider.isStale(ctx)).toBe(false);
      fs.writeFileSync(path.join(tmpRoot, 'tokens.json'), '{}');
      expect(await adapter.contextProvider.isStale(ctx)).toBe(true);
    });

    it('cross-agent equivalence: all 3 native agents install identical canonical skill hashes', () => {
      const ids = CanonicalSkillIdSchema.options;
      const op = createOpenCodeAdapter(makePorts());
      const cl = createClaudeCodeAdapter(makePorts());
      const cx = createCodexAdapter(makePorts());
      for (const id of ids) {
        const h1 = op.skillInstaller.renderForAgent(id, 'opencode').canonicalHash;
        const h2 = cl.skillInstaller.renderForAgent(id, 'claude-code').canonicalHash;
        const h3 = cx.skillInstaller.renderForAgent(id, 'codex').canonicalHash;
        expect(h1).toBe(h2);
        expect(h2).toBe(h3);
      }
    });

    it('architectural independence: @uiforge/agent-sdk never depends on @uiforge/llm-sdk', () => {
      const pkg = JSON.parse(
        fs.readFileSync(path.resolve(import.meta.dirname, '..', 'package.json'), 'utf8'),
      );
      expect(pkg.dependencies['@uiforge/llm-sdk']).toBeUndefined();
      expect(NODE_PROCESS_PORT.findExecutables).toBeTypeOf('function');
    });
  });

  // ------------------------------------------------------------------
  // C. 32 Counterfactual Pairs (changing one input flips outcome)
  // ------------------------------------------------------------------
  describe('counterfactual sensitivity checks (32 pairs)', () => {
    const cases: Array<[string, () => boolean, () => boolean]> = [
      [
        'authorized false vs true blocks vs applies',
        () => {
          const a = createOpenCodeAdapter(makePorts());
          return (
            a.apply(
              a.plan({
                projectRoot: tmpRoot,
                scope: 'PROJECT',
                mode: 'INSTALL',
                dryRun: false,
                skillIds: ['design-intelligence'],
              }),
              { authorized: false, agentVersion: '1.19.6' },
            ).status === 'BLOCKED_UNAUTHORIZED'
          );
        },
        () => {
          const a = createOpenCodeAdapter(makePorts());
          return (
            a.apply(
              a.plan({
                projectRoot: tmpRoot,
                scope: 'PROJECT',
                mode: 'INSTALL',
                dryRun: false,
                skillIds: ['design-intelligence'],
              }),
              { authorized: true, agentVersion: '1.19.6' },
            ).status === 'APPLIED'
          );
        },
      ],
      [
        'dryRun true vs false',
        () =>
          createOpenCodeAdapter(makePorts()).plan({
            projectRoot: tmpRoot,
            scope: 'PROJECT',
            mode: 'INSTALL',
            dryRun: true,
          }).dryRun,
        () =>
          !createOpenCodeAdapter(makePorts()).plan({
            projectRoot: tmpRoot,
            scope: 'PROJECT',
            mode: 'INSTALL',
            dryRun: false,
          }).dryRun,
      ],
      [
        'OpenCode vs Codex native commands support',
        () => AGENT_CONVENTIONS.opencode.supportsNativeCommands,
        () => !AGENT_CONVENTIONS.codex.supportsNativeCommands,
      ],
      [
        'Claude Code vs OpenCode native hooks support',
        () => AGENT_CONVENTIONS['claude-code'].supportsHooks,
        () => !AGENT_CONVENTIONS.opencode.supportsHooks,
      ],
      [
        'OpenCode vs Generic MCP native skills support',
        () => AGENT_CONVENTIONS.opencode.supportsNativeSkills,
        () => !AGENT_CONVENTIONS['generic-mcp'].supportsNativeSkills,
      ],
      [
        'Codex vs Generic MCP native rules support',
        () => AGENT_CONVENTIONS.codex.supportsNativeRules,
        () => !AGENT_CONVENTIONS['generic-mcp'].supportsNativeRules,
      ],
      [
        'opencode 1.19.6 vs 0.9.1 compat',
        () => evaluateVersionCompatibility('opencode', '1.19.6') === 'TESTED_EXACT',
        () => evaluateVersionCompatibility('opencode', '0.9.1') === 'KNOWN_INCOMPATIBLE',
      ],
      [
        'codex 0.180.0 vs 0.50.0 compat',
        () => evaluateVersionCompatibility('codex', '0.180.0') === 'TESTED_EXACT',
        () => evaluateVersionCompatibility('codex', '0.50.0') === 'KNOWN_INCOMPATIBLE',
      ],
      [
        'claude-code 1.5.0 vs 0.5.0 compat',
        () => evaluateVersionCompatibility('claude-code', '1.5.0') === 'DOCUMENTED_SUPPORTED',
        () => evaluateVersionCompatibility('claude-code', '0.5.0') === 'KNOWN_INCOMPATIBLE',
      ],
      [
        'isOwnedExisting false vs true JSON upsert collision',
        () =>
          Boolean(
            mergeOpenCodeMcpJson({
              existing: '{"mcp":{"servers":{"u":{"type":"local","command":["x"]}}}}',
              serverName: 'u',
              command: ['y'],
              action: 'UPSERT',
              isOwnedExisting: false,
            }).collision,
          ),
        () =>
          !mergeOpenCodeMcpJson({
            existing: '{"mcp":{"servers":{"u":{"type":"local","command":["x"]}}}}',
            serverName: 'u',
            command: ['y'],
            action: 'UPSERT',
            isOwnedExisting: true,
          }).collision,
      ],
      [
        'isOwnedExisting false vs true TOML remove collision',
        () =>
          Boolean(
            mergeCodexTomlMcp({
              existing: '[mcp_servers.u]\ncommand = "x"\nargs = []\n',
              serverName: 'u',
              command: ['x'],
              action: 'REMOVE',
              isOwnedExisting: false,
            }).collision,
          ),
        () =>
          !mergeCodexTomlMcp({
            existing: '[mcp_servers.u]\ncommand = "x"\nargs = []\n',
            serverName: 'u',
            command: ['x'],
            action: 'REMOVE',
            isOwnedExisting: true,
          }).collision,
      ],
      [
        'isOwnedExisting false vs true .mcp.json collision',
        () =>
          Boolean(
            mergeMcpServersJson({
              existing: '{"mcpServers":{"u":{"type":"stdio","command":"x","args":[]}}}',
              fileLabel: '.mcp.json',
              serverName: 'u',
              command: ['y'],
              action: 'UPSERT',
              isOwnedExisting: false,
            }).collision,
          ),
        () =>
          !mergeMcpServersJson({
            existing: '{"mcpServers":{"u":{"type":"stdio","command":"x","args":[]}}}',
            fileLabel: '.mcp.json',
            serverName: 'u',
            command: ['y'],
            action: 'UPSERT',
            isOwnedExisting: true,
          }).collision,
      ],
      [
        'markdown complete vs broken markers',
        () =>
          !mergeOwnedMarkdownBlock(`${UIFORGE_RULE_BEGIN}\nx\n${UIFORGE_RULE_END}\n`, 'y', 'UPSERT')
            .collision,
        () =>
          Boolean(mergeOwnedMarkdownBlock(`${UIFORGE_RULE_BEGIN}\nx\n`, 'y', 'UPSERT').collision),
      ],
      [
        'markdown UPSERT vs REMOVE',
        () => mergeOwnedMarkdownBlock('# U\n', 'x', 'UPSERT').content.includes(UIFORGE_RULE_BEGIN),
        () =>
          !mergeOwnedMarkdownBlock(
            `# U\n${UIFORGE_RULE_BEGIN}\nx\n${UIFORGE_RULE_END}\n`,
            'x',
            'REMOVE',
          ).content.includes(UIFORGE_RULE_BEGIN),
      ],
      [
        'safe vs traversal path',
        () => assertSafeRelativePath('skills/a/SKILL.md') === 'skills/a/SKILL.md',
        () => {
          try {
            assertSafeRelativePath('../a');
            return false;
          } catch {
            return true;
          }
        },
      ],
      [
        'array args vs shell string metachar',
        () => {
          assertSafeCommandArgArray(['node', 'cli.js']);
          return true;
        },
        () => {
          try {
            assertSafeCommandArgArray(['node;id']);
            return false;
          } catch {
            return true;
          }
        },
      ],
      [
        'PROJECT vs USER scope target root',
        () =>
          createOpenCodeAdapter(makePorts()).plan({
            projectRoot: tmpRoot,
            scope: 'PROJECT',
            mode: 'INSTALL',
          }).authorizedRoot === path.resolve(tmpRoot),
        () =>
          createOpenCodeAdapter(makePorts()).plan({
            projectRoot: tmpRoot,
            scope: 'USER',
            mode: 'INSTALL',
          }).authorizedRoot === path.resolve(tmpHome),
      ],
      [
        'routeSkills typography vs a11y',
        () =>
          createOpenCodeAdapter(makePorts())
            .routeSkills('fix font scale')
            .selectedSkillIds.includes('typography-engineering'),
        () =>
          createOpenCodeAdapter(makePorts())
            .routeSkills('fix wcag keyboard focus')
            .selectedSkillIds.includes('accessibility-engineering'),
      ],
      [
        'routeSkills brownfield vs visual',
        () =>
          createOpenCodeAdapter(makePorts())
            .routeSkills('audit existing repo')
            .selectedSkillIds.includes('existing-project-audit'),
        () =>
          createOpenCodeAdapter(makePorts())
            .routeSkills('visual screenshot polish')
            .selectedSkillIds.includes('visual-quality-audit'),
      ],
      [
        'routeSkills layout vs component',
        () =>
          createOpenCodeAdapter(makePorts())
            .routeSkills('fix grid spacing rtl')
            .selectedSkillIds.includes('layout-engineering'),
        () =>
          createOpenCodeAdapter(makePorts())
            .routeSkills('select table dialog component')
            .selectedSkillIds.includes('component-selection'),
      ],
      [
        'routeSkills responsive vs refactor',
        () =>
          createOpenCodeAdapter(makePorts())
            .routeSkills('mobile 320px reflow')
            .selectedSkillIds.includes('responsive-engineering'),
        () =>
          createOpenCodeAdapter(makePorts())
            .routeSkills('safe refactor rename')
            .selectedSkillIds.includes('safe-refactoring'),
      ],
      [
        'routeSkills anti-generic vs hierarchy',
        () =>
          createOpenCodeAdapter(makePorts())
            .routeSkills('remove generic slop template')
            .selectedSkillIds.includes('anti-generic-ui'),
        () =>
          createOpenCodeAdapter(makePorts())
            .routeSkills('improve heading cta hierarchy')
            .selectedSkillIds.includes('visual-hierarchy'),
      ],
      [
        'clean JSON vs proto-pollution JSON',
        () => {
          assertNoDangerousKeys({ ok: true });
          return true;
        },
        () => {
          try {
            assertNoDangerousKeys(JSON.parse('{"__proto__":{}}'));
            return false;
          } catch {
            return true;
          }
        },
      ],
      [
        'secret text redacted vs clean preserved',
        () => redactSecrets('sk-1234567890') === '[REDACTED]',
        () => redactSecrets('normal-text') === 'normal-text',
      ],
      [
        'Windows reserved CON rejected vs config.toml accepted',
        () => {
          try {
            assertSafeRelativePath('CON');
            return false;
          } catch {
            return true;
          }
        },
        () => assertSafeRelativePath('.codex/config.toml') === '.codex/config.toml',
      ],
      [
        'mocked vs unmocked MCP probe evidence level',
        () => {
          const d = {
            agentId: 'opencode' as const,
            installed: true,
            version: '1.19.6',
            platform: 'linux' as const,
            multipleInstallations: [],
            projectConfigPaths: [],
            userConfigPaths: [],
            detectionState: 'DETECTED' as const,
            diagnostics: [],
            probedAt: FIXED_NOW(),
          };
          const a = createOpenCodeAdapter(makePorts());
          const c = a.assessCapabilities(d, tmpRoot);
          return (
            a.integrationValidator.validate({
              agentId: 'opencode',
              targetRoot: tmpRoot,
              scope: 'PROJECT',
              detection: d,
              capabilities: c,
              mcpProbe: { connected: true, tools: ['scan_project'], isMocked: true },
            }).evidenceLevelAchieved !== 'LEVEL_4'
          );
        },
        () => {
          const d = {
            agentId: 'opencode' as const,
            installed: true,
            version: '1.19.6',
            platform: 'linux' as const,
            multipleInstallations: [],
            projectConfigPaths: [],
            userConfigPaths: [],
            detectionState: 'DETECTED' as const,
            diagnostics: [],
            probedAt: FIXED_NOW(),
          };
          const a = createOpenCodeAdapter(makePorts());
          const c = a.assessCapabilities(d, tmpRoot);
          return (
            a.integrationValidator.validate({
              agentId: 'opencode',
              targetRoot: tmpRoot,
              scope: 'PROJECT',
              detection: d,
              capabilities: c,
              mcpProbe: { connected: true, tools: ['scan_project'], isMocked: false },
            }).evidenceLevelAchieved === 'LEVEL_4'
          );
        },
      ],
      [
        'OpenCode vs Claude rules filename',
        () => AGENT_CONVENTIONS.opencode.projectRulesFile === 'AGENTS.md',
        () => AGENT_CONVENTIONS['claude-code'].projectRulesFile === 'CLAUDE.md',
      ],
      [
        'OpenCode vs Codex skills folder',
        () => AGENT_CONVENTIONS.opencode.projectSkillsDir === '.opencode/skills',
        () => AGENT_CONVENTIONS.codex.projectSkillsDir === '.agents/skills',
      ],
      [
        'OpenCode vs Codex MCP config format',
        () => AGENT_CONVENTIONS.opencode.mcpConfigFormat === 'OPENCODE_JSON',
        () => AGENT_CONVENTIONS.codex.mcpConfigFormat === 'CODEX_TOML',
      ],
      [
        'Claude vs Codex MCP config path',
        () => AGENT_CONVENTIONS['claude-code'].projectMcpConfigFile === '.mcp.json',
        () => AGENT_CONVENTIONS.codex.projectMcpConfigFile === '.codex/config.toml',
      ],
      [
        'INSTALL vs UNINSTALL action verb',
        () =>
          createOpenCodeAdapter(makePorts()).plan({
            projectRoot: tmpRoot,
            scope: 'PROJECT',
            mode: 'INSTALL',
            skillIds: ['design-intelligence'],
          }).operations[0]?.action === 'CREATE',
        () =>
          createOpenCodeAdapter(makePorts())
            .plan({
              projectRoot: tmpRoot,
              scope: 'PROJECT',
              mode: 'UNINSTALL',
              skillIds: ['design-intelligence'],
            })
            .operations.every((o) => o.action !== 'CREATE'),
      ],
      [
        'generic-mcp vs opencode MCP format',
        () => AGENT_CONVENTIONS['generic-mcp'].mcpConfigFormat === 'GENERIC_MCP_JSON',
        () => AGENT_CONVENTIONS.opencode.mcpConfigFormat === 'OPENCODE_JSON',
      ],
    ];

    it.each(cases)('counterfactual: %s', (_label, condA, condB) => {
      expect(condA()).toBe(true);
      expect(condB()).toBe(true);
    });
  });
});
