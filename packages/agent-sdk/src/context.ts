import * as path from 'node:path';
import { AgentProjectContextSchema, type AgentProjectContext } from '@uiforge/contracts';
import { ProjectAnalyzer } from '@uiforge/project-analyzer';
import { canonicalJson, resolveAuthorizedTarget, sha256Hex } from './security.js';
import type { AgentContextOptions, FsPort, ProjectContextProvider } from './types.js';

const EXCLUDED_PATTERNS = [
  'node_modules',
  '.git',
  'dist',
  'coverage',
  '.env*',
  '*.pem',
  '*.key',
  'secrets/**',
];

const INSTRUCTION_CANDIDATES = [
  'AGENTS.md',
  'CLAUDE.md',
  'GEMINI.md',
  '.github/copilot-instructions.md',
];

export class DefaultProjectContextProvider implements ProjectContextProvider {
  constructor(
    private readonly fsPort: FsPort,
    private readonly now: () => string = () => new Date().toISOString(),
  ) {}

  public async collect(options: AgentContextOptions): Promise<AgentProjectContext> {
    const absRoot = path.resolve(options.projectRoot);
    const maxDirs = options.maxDirs ?? 25;
    let framework = 'unknown';
    let packageManager = 'unknown';
    const stylingSystems: string[] = [];
    const componentSystems: string[] = [];
    const brownfieldConstraints: string[] = [];
    let analysisSourceHash: string | undefined;

    if (options.includeBrownfieldAnalysis !== false) {
      try {
        const analyzer = new ProjectAnalyzer({ rootPath: absRoot });
        const result = await analyzer.analyze();
        const { projectIdentity, architecture } = result.analysis;
        framework = projectIdentity.framework.name;
        packageManager = projectIdentity.packageManager.name;
        if (architecture.styling.primaryEngine !== 'unknown') {
          stylingSystems.push(architecture.styling.primaryEngine);
        }
        for (const ds of architecture.styling.detectedDesignSystems) {
          if (!stylingSystems.includes(ds)) stylingSystems.push(ds);
        }
        for (const c of architecture.components.slice(0, 15)) {
          componentSystems.push(c.name);
        }
        if (architecture.routes.length > 0) {
          brownfieldConstraints.push(`Preserve ${architecture.routes.length} detected route(s).`);
        }
        analysisSourceHash = sha256Hex(
          canonicalJson({
            framework,
            packageManager,
            stylingSystems,
            routeCount: architecture.routes.length,
          }),
        );
      } catch {
        brownfieldConstraints.push(
          'Read-only project analysis unavailable; context derived from bounded root listing.',
        );
      }
    }

    const entries = this.fsPort.exists(absRoot) ? [...this.fsPort.readdir(absRoot)].sort() : [];
    const excludedSet = new Set(['node_modules', '.git', 'dist', 'coverage', '.turbo']);
    const visible = entries.filter((e) => !excludedSet.has(e) && !e.startsWith('.env'));
    const truncated = visible.length > maxDirs;
    const importantSourceDirs = visible.slice(0, maxDirs);
    const safeExisting = (candidates: ReadonlyArray<string>): string[] =>
      candidates.filter((f) => {
        try {
          const resolved = resolveAuthorizedTarget(absRoot, f, this.fsPort);
          return !resolved.symlinkDetected && this.fsPort.exists(resolved.absPath);
        } catch {
          return false;
        }
      });
    const repositoryInstructionFiles = safeExisting(INSTRUCTION_CANDIDATES);
    const designSystemArtifacts = safeExisting([
      'tokens.json',
      'tailwind.config.js',
      'tailwind.config.ts',
      'design-tokens.json',
    ]);
    const uiforgeConfigPresent =
      safeExisting(['opencode.json', '.mcp.json', '.codex/config.toml']).length > 0;

    const hashSeed = {
      framework,
      packageManager,
      stylingSystems,
      importantSourceDirs,
      repositoryInstructionFiles,
      designSystemArtifacts,
      uiforgeConfigPresent,
    };

    return AgentProjectContextSchema.parse({
      $schema: 'https://schemas.uiforge.dev/v1/agent-context.json',
      contractVersion: '1.0.0',
      contextHash: sha256Hex(canonicalJson(hashSeed)),
      projectRoot: absRoot,
      framework,
      packageManager,
      stylingSystems,
      importantSourceDirs,
      componentSystems,
      repositoryInstructionFiles,
      brownfieldConstraints,
      designSystemArtifacts,
      uiforgeConfigPresent,
      excludedPatterns: EXCLUDED_PATTERNS,
      truncated,
      ...(truncated
        ? { truncationNote: `Root listing truncated to ${maxDirs} of ${visible.length} entries.` }
        : {}),
      secretsRedacted: true,
      ...(analysisSourceHash ? { analysisSourceHash } : {}),
      collectedAt: this.now(),
    });
  }

  public async isStale(previous: AgentProjectContext): Promise<boolean> {
    const fresh = await this.collect({
      projectRoot: previous.projectRoot,
      includeBrownfieldAnalysis: Boolean(previous.analysisSourceHash),
    });
    return fresh.contextHash !== previous.contextHash;
  }
}
