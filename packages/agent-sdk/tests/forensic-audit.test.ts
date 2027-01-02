import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { UIForgeCoordinator } from '@uiforge/core';
import {
  AGENT_CONVENTIONS,
  MANDATORY_SKILL_SECTIONS,
  NODE_FS_PORT,
  assertSafeRelativePath,
  createClaudeCodeAdapter,
  createCodexAdapter,
  createGenericMcpAdapter,
  createOpenCodeAdapter,
  mergeCodexTomlMcp,
  mergeOpenCodeMcpJson,
  validateSkillMarkdown,
  type AgentSdkPorts,
  type FsPort,
  type ProcessPort,
} from '../src/index.js';

const CATALOG_ROOT = path.resolve(import.meta.dirname, '..', '..', '..', 'skills');
const FIXED_NOW = () => '2027-01-02T12:00:00.000Z';

const NO_BIN_PROCESS: ProcessPort = {
  findExecutables: () => [],
  run: async () => ({ exitCode: 1, stdout: '', stderr: '' }),
};

describe('Phase 12 Forensic — containment, epistemic honesty, skill depth & cross-agent equivalence', () => {
  let tmpRoot: string;
  let tmpHome: string;

  beforeEach(() => {
    tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'uiforge-ph12-for-'));
    tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'uiforge-ph12-home-'));
  });

  afterEach(() => {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
    fs.rmSync(tmpHome, { recursive: true, force: true });
  });

  const makePorts = (fsOverride?: FsPort): AgentSdkPorts => ({
    fs: fsOverride ?? NODE_FS_PORT,
    process: NO_BIN_PROCESS,
    catalogRoot: CATALOG_ROOT,
    userHome: tmpHome,
    platform: 'linux',
    now: FIXED_NOW,
  });

  it.each([
    'file.txt:stream',
    'skills/foo:bar/SKILL.md',
    'trailing-dot.',
    'dir/trailing-space ',
    'sub/con.txt',
    'a\\..\\b',
  ])('containment rejects unsafe cross-platform path: %s', (bad) => {
    expect(() => assertSafeRelativePath(bad)).toThrow();
  });

  it('rejects heading-only stub skill even when all 10 headers exist', () => {
    const stub = [
      '---',
      'name: design-intelligence',
      'version: "1.0.0"',
      'description: "Valid description string for stub rejection test."',
      'tools: ["scan_project"]',
      'related: []',
      'stages: ["discovery"]',
      '---',
      ...MANDATORY_SKILL_SECTIONS.flatMap((s, i) => [`## ${i + 1}. ${s}`, 'short', '']),
    ].join('\n');
    const res = validateSkillMarkdown(
      'design-intelligence',
      stub,
      'skills/design-intelligence/SKILL.md',
    );
    expect(res.valid).toBe(false);
    expect(res.errors.some((e) => /empty or too thin/i.test(e))).toBe(true);
  });

  it('epistemic honesty: installed CLI detection alone NEVER claims LEVEL_5_NATIVE_HOST_RUNTIME', async () => {
    const adapter = createOpenCodeAdapter(makePorts());
    const det = {
      agentId: 'opencode' as const,
      installed: true,
      executablePath: '/usr/bin/opencode',
      version: '1.19.6',
      platform: 'linux' as const,
      multipleInstallations: [],
      projectConfigPaths: [],
      userConfigPaths: [],
      detectionState: 'DETECTED' as const,
      diagnostics: [],
      probedAt: FIXED_NOW(),
    };
    const val = await adapter.validate({ projectRoot: tmpRoot, scope: 'PROJECT' });
    const rep = adapter.buildCompatibilityReport({ detection: det, validation: val });
    const verCheck = rep.checks.find((c) => c.dimension === 'VERSION_COMPATIBILITY');
    expect(verCheck?.evidenceLevel).toBe('LEVEL_2_STATIC_SCHEMA');
    expect(rep.highestEvidenceLevel).not.toBe('LEVEL_5_NATIVE_HOST_RUNTIME');
    expect(rep.nativeRuntimeComplete).toBe(false);
  });

  it('OpenCode config emits ONLY official mcp.servers.<name> schema (no duplicate mcp.<name>)', () => {
    const merged = mergeOpenCodeMcpJson({
      existing: JSON.stringify({ provider: { anthropic: { options: { timeout: 5000 } } } }),
      serverName: 'uiforge',
      command: ['node', 'dist/cli.js'],
      action: 'UPSERT',
    });
    const parsed = JSON.parse(merged.content);
    expect(parsed.provider.anthropic.options.timeout).toBe(5000);
    expect(parsed.mcp.servers.uiforge).toEqual({ type: 'local', command: ['node', 'dist/cli.js'] });
    expect(parsed.mcp.uiforge).toBeUndefined();
    expect(AGENT_CONVENTIONS.opencode.mcpConfigFormat).toBe('OPENCODE_JSON');
  });

  it('Codex TOML preserves unrelated env refs, comments, and sandbox policy verbatim', () => {
    const original = [
      '# team codex config',
      'model = "o3"',
      'sandbox_mode = "workspace-write"',
      'approval_policy = "on-request"',
      '',
      '[mcp_servers.docs]',
      'url = "https://developers.openai.com/mcp"',
      'env = { TOKEN = "${DOCS_TOKEN}" }',
    ].join('\n');
    const merged = mergeCodexTomlMcp({
      existing: original,
      serverName: 'uiforge',
      command: ['node', 'C:\\repo\\dist\\cli.js'],
      action: 'UPSERT',
    });
    expect(merged.content).toContain('# team codex config');
    expect(merged.content).toContain('sandbox_mode = "workspace-write"');
    expect(merged.content).toContain('TOKEN = "${DOCS_TOKEN}"');
    expect(merged.content).toContain('[mcp_servers.uiforge]');
  });

  it('ProjectContextProvider excludes escaping symlinked AGENTS.md and tokens.json', async () => {
    const outside = path.join(tmpHome, 'outside-secret.md');
    fs.writeFileSync(outside, 'TOP SECRET', 'utf8');
    const symFs: FsPort = {
      ...NODE_FS_PORT,
      exists: (p) => p.endsWith('AGENTS.md') || p.endsWith('tokens.json') || NODE_FS_PORT.exists(p),
      isSymlink: (p) => p.endsWith('AGENTS.md') || p.endsWith('tokens.json'),
      realpath: (p) =>
        p.endsWith('AGENTS.md') || p.endsWith('tokens.json') ? outside : NODE_FS_PORT.realpath(p),
    };
    const ctx = await createOpenCodeAdapter(makePorts(symFs)).contextProvider.collect({
      projectRoot: tmpRoot,
    });
    expect(ctx.repositoryInstructionFiles).not.toContain('AGENTS.md');
    expect(ctx.designSystemArtifacts).not.toContain('tokens.json');

    // Also verify in-root symlink is excluded purely by !resolved.symlinkDetected (kills D14)
    const insideTarget = path.join(tmpRoot, 'real-inside.md');
    fs.writeFileSync(insideTarget, 'INSIDE', 'utf8');
    const inRootSymFs: FsPort = {
      ...NODE_FS_PORT,
      exists: (p) => p.endsWith('AGENTS.md') || NODE_FS_PORT.exists(p),
      isSymlink: (p) => p.endsWith('AGENTS.md'),
      realpath: (p) => (p.endsWith('AGENTS.md') ? insideTarget : NODE_FS_PORT.realpath(p)),
    };
    const ctx2 = await createOpenCodeAdapter(makePorts(inRootSymFs)).contextProvider.collect({
      projectRoot: tmpRoot,
    });
    expect(ctx2.repositoryInstructionFiles).not.toContain('AGENTS.md');
  });

  it('cross-agent shared workflow equivalence: all 4 adapters share identical deterministic UIForge contract hashes', async () => {
    fs.writeFileSync(
      path.join(tmpRoot, 'package.json'),
      JSON.stringify({
        name: 'shared-fixture',
        dependencies: { next: '15.1.0', tailwindcss: '^4.0.0' },
      }),
    );
    fs.mkdirSync(path.join(tmpRoot, 'app'));
    fs.writeFileSync(
      path.join(tmpRoot, 'app/page.tsx'),
      'export default () => <main>Shared</main>;',
    );

    const coord = new UIForgeCoordinator();
    const specRun = await coord.executeSpecificationWorkflow({
      input: 'Build a B2B billing portal with WCAG keyboard support and no dark patterns',
      rootPath: tmpRoot,
    });

    const adapters = [
      createOpenCodeAdapter(makePorts()),
      createClaudeCodeAdapter(makePorts()),
      createCodexAdapter(makePorts()),
      createGenericMcpAdapter(makePorts()),
    ];
    const contexts = await Promise.all(
      adapters.map((a) => a.contextProvider.collect({ projectRoot: tmpRoot })),
    );
    const hashes = new Set(contexts.map((c) => c.contextHash));
    expect(hashes.size).toBe(1);
    expect(contexts[0]?.framework).toBe('next');
    expect(specRun.snapshot.contentHash).toMatch(/^[a-f0-9]{64}$/);
    expect(specRun.productSpecification.productContext.mode).toBe('BROWNFIELD');
  });
});
