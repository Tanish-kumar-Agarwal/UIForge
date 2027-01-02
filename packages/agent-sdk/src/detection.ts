import { execFile } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  AgentCapabilitiesSchema,
  AgentDetectionResultSchema,
  type AgentCapabilities,
  type AgentCapabilityEntry,
  type AgentCapabilityId,
  type AgentDetectionResult,
  type AgentId,
} from '@uiforge/contracts';
import { AGENT_CONVENTIONS, evaluateVersionCompatibility } from './compatibility-kb.js';
import { redactSecrets } from './security.js';
import type { FsPort, ProcessPort, ProcessRunResult } from './types.js';

export const NODE_PROCESS_PORT: ProcessPort = {
  findExecutables(binaryName: string): ReadonlyArray<string> {
    const pathEnv = process.env['PATH'] ?? '';
    const sep = process.platform === 'win32' ? ';' : ':';
    const exts = process.platform === 'win32' ? ['.exe', '.cmd', '.ps1', ''] : [''];
    const found: string[] = [];
    for (const dir of pathEnv.split(sep)) {
      if (!dir) continue;
      for (const ext of exts) {
        const cand = path.join(dir, `${binaryName}${ext}`);
        if (fs.existsSync(cand)) {
          found.push(cand);
          break;
        }
      }
    }
    return found;
  },
  run(executable: string, args: ReadonlyArray<string>, options): Promise<ProcessRunResult> {
    return new Promise((resolve) => {
      const isWinScript = process.platform === 'win32' && /\.(ps1|cmd|bat)$/i.test(executable);
      const bin = isWinScript
        ? executable.endsWith('.ps1')
          ? 'powershell.exe'
          : 'cmd.exe'
        : executable;
      const runArgs = isWinScript
        ? executable.endsWith('.ps1')
          ? ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', executable, ...args]
          : ['/d', '/s', '/c', executable, ...args]
        : [...args];
      execFile(
        bin,
        runArgs,
        { cwd: options.cwd, timeout: options.timeoutMs, windowsHide: true, maxBuffer: 65_536 },
        (err, stdout, stderr) => {
          if (err) {
            const e = err as NodeJS.ErrnoException & { killed?: boolean };
            resolve({
              exitCode: typeof e.code === 'number' ? e.code : 1,
              stdout: redactSecrets(String(stdout ?? '')),
              stderr: redactSecrets(String(stderr ?? e.message)),
              timedOut: Boolean(e.killed),
              permissionDenied: e.code === 'EACCES' || e.code === 'EPERM',
            });
            return;
          }
          resolve({
            exitCode: 0,
            stdout: redactSecrets(String(stdout ?? '')),
            stderr: redactSecrets(String(stderr ?? '')),
          });
        },
      );
    });
  },
};

export async function detectAgent(args: {
  agentId: AgentId;
  projectRoot: string;
  fsPort: FsPort;
  processPort: ProcessPort;
  userHome?: string;
  platform?: 'win32' | 'linux' | 'darwin' | 'other';
  checkUserScope?: boolean;
  timeoutMs?: number;
  now?: () => string;
}): Promise<AgentDetectionResult> {
  const spec = AGENT_CONVENTIONS[args.agentId];
  const now = (args.now ?? (() => new Date().toISOString()))();
  const platform =
    args.platform ??
    (['win32', 'linux', 'darwin'].includes(process.platform)
      ? (process.platform as 'win32' | 'linux' | 'darwin')
      : 'other');
  const absRoot = path.resolve(args.projectRoot);
  const projectConfigPaths = [
    spec.projectMcpConfigFile,
    spec.projectRulesFile,
    spec.projectSkillsDir,
  ].filter((rel) => args.fsPort.exists(path.join(absRoot, rel)));
  const userConfigPaths =
    args.checkUserScope && args.userHome
      ? [spec.userMcpConfigRelativeToHome, spec.userRulesFileRelativeToHome].filter((rel) =>
          args.fsPort.exists(path.join(args.userHome!, rel)),
        )
      : [];

  if (args.agentId === 'generic-mcp') {
    return AgentDetectionResultSchema.parse({
      agentId: 'generic-mcp',
      installed: true,
      version: '@modelcontextprotocol/sdk@1.5.0',
      platform,
      multipleInstallations: [],
      projectConfigPaths,
      userConfigPaths,
      detectionState: 'NOT_APPLICABLE',
      diagnostics: [
        'Generic MCP target has no dedicated CLI binary; uses standard stdio MCP protocol.',
      ],
      probedAt: now,
    });
  }

  const executables: string[] = [];
  for (const name of spec.binaryNames) {
    executables.push(...args.processPort.findExecutables(name));
  }
  if (executables.length === 0) {
    return AgentDetectionResultSchema.parse({
      agentId: args.agentId,
      installed: false,
      platform,
      multipleInstallations: [],
      projectConfigPaths,
      userConfigPaths,
      detectionState: 'NOT_INSTALLED',
      diagnostics: [`Executable '${spec.binaryNames.join('/')}' not found on PATH.`],
      probedAt: now,
    });
  }

  const probe = await args.processPort.run(executables[0]!, ['--version'], {
    cwd: absRoot,
    timeoutMs: args.timeoutMs ?? 5_000,
  });
  if (probe.timedOut) {
    return AgentDetectionResultSchema.parse({
      agentId: args.agentId,
      installed: true,
      executablePath: executables[0],
      platform,
      multipleInstallations: executables.slice(1),
      projectConfigPaths,
      userConfigPaths,
      detectionState: 'TIMEOUT',
      diagnostics: ['Version probe timed out; executable not trusted as runtime-verified.'],
      probedAt: now,
    });
  }
  if (probe.permissionDenied) {
    return AgentDetectionResultSchema.parse({
      agentId: args.agentId,
      installed: true,
      executablePath: executables[0],
      platform,
      multipleInstallations: executables.slice(1),
      projectConfigPaths,
      userConfigPaths,
      detectionState: 'PERMISSION_DENIED',
      diagnostics: ['Permission denied executing version probe.'],
      probedAt: now,
    });
  }

  const combined = `${probe.stdout} ${probe.stderr}`.trim();
  const verMatch = /(\d+\.\d+\.\d+)/.exec(combined);
  if (probe.exitCode !== 0 || !verMatch) {
    return AgentDetectionResultSchema.parse({
      agentId: args.agentId,
      installed: true,
      executablePath: executables[0],
      platform,
      multipleInstallations: executables.slice(1),
      projectConfigPaths,
      userConfigPaths,
      detectionState: 'MALFORMED_VERSION_OUTPUT',
      diagnostics: [
        `Unexpected version output (exit=${probe.exitCode}): ${redactSecrets(combined).slice(0, 200)}`,
      ],
      probedAt: now,
    });
  }

  const version = verMatch[1]!;
  const compat = evaluateVersionCompatibility(args.agentId, version);
  const diagnostics: string[] = [];
  if (executables.length > 1) {
    diagnostics.push(`Multiple executables found (${executables.length}); probed first entry.`);
  }
  if (compat === 'KNOWN_INCOMPATIBLE') {
    diagnostics.push(
      `Version '${version}' is outside supported range '${spec.supportedVersionRange}'.`,
    );
  }

  return AgentDetectionResultSchema.parse({
    agentId: args.agentId,
    installed: true,
    executablePath: executables[0],
    version,
    platform,
    multipleInstallations: executables.slice(1),
    projectConfigPaths,
    userConfigPaths,
    detectionState: compat === 'KNOWN_INCOMPATIBLE' ? 'VERSION_UNSUPPORTED' : 'DETECTED',
    diagnostics,
    probedAt: now,
  });
}

export function buildAgentCapabilities(args: {
  detection: AgentDetectionResult;
  projectRoot: string;
  fsPort: FsPort;
  now?: () => string;
}): AgentCapabilities {
  const spec = AGENT_CONVENTIONS[args.detection.agentId];
  const now = (args.now ?? (() => new Date().toISOString()))();
  const versionStatus = evaluateVersionCompatibility(
    args.detection.agentId,
    args.detection.version,
  );
  const isAvailable =
    args.detection.agentId === 'generic-mcp' ||
    (args.detection.installed && args.detection.detectionState === 'DETECTED');

  const mk = (
    capabilityId: AgentCapabilityId,
    supported: boolean,
    configured: boolean,
    note: string,
    perms: string[] = [],
  ): AgentCapabilityEntry => {
    const declaredSupport = supported ? 'SUPPORTED' : 'UNSUPPORTED';
    const effectiveAvailability = !supported
      ? 'UNSUPPORTED'
      : args.detection.detectionState === 'VERSION_UNSUPPORTED'
        ? 'VERSION_INCOMPATIBLE'
        : args.detection.detectionState === 'PERMISSION_DENIED'
          ? 'BLOCKED_BY_PERMISSION'
          : !isAvailable
            ? 'DOCUMENTED_ONLY'
            : configured
              ? 'AVAILABLE'
              : 'DISABLED';
    return {
      capabilityId,
      declaredSupport,
      effectiveAvailability,
      agentVersion: args.detection.version ?? 'unknown',
      scope: supported ? (args.detection.agentId === 'generic-mcp' ? 'NONE' : 'BOTH') : 'NONE',
      detectionMethod:
        args.detection.agentId === 'generic-mcp'
          ? 'OFFICIAL_SPEC'
          : args.detection.installed
            ? 'CLI_PROBE'
            : 'STATIC_FALLBACK',
      evidenceSource: spec.docSources[0]?.url ?? 'https://modelcontextprotocol.io/specification',
      runtimeVerificationStatus: !supported
        ? 'UNSUPPORTED'
        : args.detection.detectionState === 'PERMISSION_DENIED'
          ? 'BLOCKED'
          : 'DOCUMENTED_ONLY',
      requiredPermissions: perms,
      limitations: [note],
      verifiedAt: now,
    };
  };

  const hasSkills = args.fsPort.exists(path.join(args.projectRoot, spec.projectSkillsDir));
  const hasRules = args.fsPort.exists(path.join(args.projectRoot, spec.projectRulesFile));
  const hasMcp = args.fsPort.exists(path.join(args.projectRoot, spec.projectMcpConfigFile));
  const hasCmds = Boolean(
    spec.projectCommandsDir &&
    args.fsPort.exists(path.join(args.projectRoot, spec.projectCommandsDir)),
  );

  return AgentCapabilitiesSchema.parse({
    $schema: 'https://schemas.uiforge.dev/v1/agent-capabilities.json',
    contractVersion: '1.0.0',
    agentId: args.detection.agentId,
    installedVersion: args.detection.version ?? 'not-installed',
    supportedVersionRange: spec.supportedVersionRange,
    versionStatus,
    entries: {
      SKILLS: mk(
        'SKILLS',
        spec.supportsNativeSkills,
        hasSkills,
        spec.supportsNativeSkills
          ? `Discovered via ${spec.projectSkillsDir}/<name>/SKILL.md`
          : 'Portable references only; not auto-discovered.',
      ),
      RULES: mk(
        'RULES',
        spec.supportsNativeRules,
        hasRules,
        spec.supportsNativeRules
          ? `Loaded from ${spec.projectRulesFile}`
          : 'No native instruction filename assumed.',
      ),
      MCP: mk(
        'MCP',
        true,
        hasMcp,
        `Configured in ${spec.projectMcpConfigFile} (${spec.mcpConfigFormat}).`,
        ['mcp:execute'],
      ),
      COMMANDS: mk(
        'COMMANDS',
        spec.supportsNativeCommands,
        hasCmds,
        spec.supportsNativeCommands
          ? `Slash commands under ${spec.projectCommandsDir}/`
          : 'No native slash-command files declared.',
      ),
      PROJECT_CONTEXT: mk(
        'PROJECT_CONTEXT',
        true,
        true,
        'Bounded read-only context via @uiforge/project-analyzer.',
        ['fs:read'],
      ),
      BROWSER: mk(
        'BROWSER',
        false,
        false,
        'Agent binary browser access is not assumed; use UIForge Phase 10/11 Chromium adapter separately.',
      ),
      FILE_OPERATIONS: mk(
        'FILE_OPERATIONS',
        args.detection.agentId !== 'generic-mcp',
        isAvailable,
        'Workspace-scoped only; never bypasses explicit authorization.',
        ['fs:read', 'fs:write'],
      ),
      HOOKS: mk(
        'HOOKS',
        spec.supportsHooks,
        false,
        spec.supportsHooks
          ? 'Optional opt-in hooks only; never auto-install mutating/pushing hooks.'
          : 'Native hooks not configured or unsupported.',
      ),
    },
    fileOperationDetails: {
      read: args.detection.agentId !== 'generic-mcp',
      write: args.detection.agentId !== 'generic-mcp',
      create: args.detection.agentId !== 'generic-mcp',
      rename: args.detection.agentId !== 'generic-mcp',
      delete: false,
      applyPatch: args.detection.agentId !== 'generic-mcp',
      workspaceRestricted: true,
    },
    browserMode: 'UIFORGE_ADAPTER',
    mcpTransportsSupported: [...spec.supportedTransports],
  });
}
