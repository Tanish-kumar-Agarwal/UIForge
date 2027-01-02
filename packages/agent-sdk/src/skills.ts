import * as path from 'node:path';
import {
  CanonicalSkillIdSchema,
  PortableSkillMetadataSchema,
  RenderedSkillArtifactSchema,
  SkillRoutingDecisionSchema,
  type CanonicalSkillId,
  type InstallConflict,
  type InstallOperation,
  type OwnershipManifest,
  type PortableSkillMetadata,
  type RenderedSkillArtifact,
  type SkillRoutingDecision,
} from '@uiforge/contracts';
import { AGENT_CONVENTIONS } from './compatibility-kb.js';
import { resolveAuthorizedTarget, sha256Hex } from './security.js';
import type { FsPort, InstallPlanOptions, SkillInstaller } from './types.js';

export const MANDATORY_SKILL_SECTIONS: ReadonlyArray<string> = [
  'Purpose',
  'Activation Conditions',
  'Required Inputs',
  'Workflow',
  'Constraints',
  'Good Examples',
  'Bad Examples',
  'Validation Rules',
  'Expected Outputs',
  'Related Skills',
];

export const REAL_UIFORGE_MCP_TOOLS: ReadonlySet<string> = new Set([
  'scan_project',
  'analyze_requirements',
  'build_product_specification',
  'build_ux_architecture',
  'evaluate_ux_intelligence',
]);

function parseFrontmatter(markdown: string): Record<string, string> {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n/.exec(markdown);
  if (!m) return {};
  const map: Record<string, string> = {};
  for (const line of m[1]!.split(/\r?\n/)) {
    const idx = line.indexOf(':');
    if (idx <= 0) continue;
    const key = line.slice(0, idx).trim();
    const val = line.slice(idx + 1).trim();
    map[key] = val;
  }
  return map;
}

function parseJsonStringArray(raw?: string): string[] {
  if (!raw) return [];
  try {
    const p = JSON.parse(raw);
    return Array.isArray(p) ? p.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function validateSkillMarkdown(
  skillId: string,
  markdown: string,
  canonicalPath: string,
): { valid: boolean; metadata?: PortableSkillMetadata; errors: string[] } {
  const errors: string[] = [];
  const parsedId = CanonicalSkillIdSchema.safeParse(skillId);
  if (!parsedId.success) {
    errors.push(`Unknown canonical skill ID '${skillId}'.`);
  }
  const fm = parseFrontmatter(markdown);
  if (fm['name'] !== skillId) {
    errors.push(`Frontmatter name '${fm['name'] ?? ''}' does not match folder '${skillId}'.`);
  }
  const version = (fm['version'] ?? '').replace(/^["']|["']$/g, '');
  if (!/^\d+\.\d+\.\d+$/.test(version)) {
    errors.push(`Invalid or missing SemVer version '${version}'.`);
  }
  const description = (fm['description'] ?? '').replace(/^["']|["']$/g, '');
  if (description.length < 10) {
    errors.push('Missing or too-short frontmatter description.');
  }

  const foundSections: string[] = [];
  for (const sec of MANDATORY_SKILL_SECTIONS) {
    const re = new RegExp(`^##\\s+(?:\\d+\\.\\s+)?${sec}\\s*$`, 'mi');
    const match = re.exec(markdown);
    if (match) {
      foundSections.push(sec);
      const afterHeader = markdown.slice(match.index + match[0].length);
      const nextHeading = /^##\s+/m.exec(afterHeader);
      const sectionBody = (
        nextHeading ? afterHeader.slice(0, nextHeading.index) : afterHeader
      ).trim();
      if (sectionBody.replace(/\s+/g, ' ').length < 20) {
        errors.push(
          `Mandatory section '${sec}' is empty or too thin (<20 chars substantive content).`,
        );
      }
    } else {
      errors.push(`Missing mandatory section '${sec}'.`);
    }
  }

  const tools = parseJsonStringArray(fm['tools']);
  for (const t of tools) {
    if (!REAL_UIFORGE_MCP_TOOLS.has(t)) {
      errors.push(`References unknown/unimplemented MCP tool '${t}'.`);
    }
  }
  const relatedRaw = parseJsonStringArray(fm['related']);
  const relatedSkills: CanonicalSkillId[] = [];
  for (const r of relatedRaw) {
    const ok = CanonicalSkillIdSchema.safeParse(r);
    if (!ok.success) errors.push(`References unknown related skill '${r}'.`);
    else relatedSkills.push(ok.data);
  }
  const stages = parseJsonStringArray(fm['stages']);
  if (markdown.length > 32_768) {
    errors.push(`Skill exceeds recommended content budget (${markdown.length} > 32768 chars).`);
  }

  if (errors.length > 0 || !parsedId.success) {
    return { valid: false, errors };
  }

  const metadata = PortableSkillMetadataSchema.parse({
    skillId: parsedId.data,
    version,
    description,
    canonicalPath,
    contentHash: sha256Hex(markdown),
    mandatorySectionsFound: foundSections,
    referencedTools: tools,
    relatedSkills,
    stages,
    estimatedBytes: Buffer.byteLength(markdown, 'utf8'),
  });
  return { valid: true, metadata, errors: [] };
}

export function detectSkillGraphIssues(skills: ReadonlyArray<PortableSkillMetadata>): {
  valid: boolean;
  errors: string[];
} {
  const errors: string[] = [];
  const seen = new Set<string>();
  const adj = new Map<string, string[]>();
  for (const s of skills) {
    if (seen.has(s.skillId)) errors.push(`Duplicate skill ID '${s.skillId}'.`);
    seen.add(s.skillId);
    adj.set(s.skillId, [...s.relatedSkills]);
  }
  for (const s of skills) {
    for (const rel of s.relatedSkills) {
      if (!seen.has(rel)) errors.push(`Skill '${s.skillId}' references missing skill '${rel}'.`);
    }
    for (const t of s.referencedTools) {
      if (!REAL_UIFORGE_MCP_TOOLS.has(t))
        errors.push(`Skill '${s.skillId}' references invalid tool '${t}'.`);
    }
  }
  return { valid: errors.length === 0, errors };
}

export function detectCircularMandatoryActivation(
  edges: Readonly<Record<string, ReadonlyArray<string>>>,
): string[] {
  const visiting = new Set<string>();
  const visited = new Set<string>();
  const cycles: string[] = [];
  const dfs = (node: string, stack: string[]) => {
    if (visiting.has(node)) {
      cycles.push([...stack.slice(stack.indexOf(node)), node].join(' -> '));
      return;
    }
    if (visited.has(node)) return;
    visiting.add(node);
    for (const next of edges[node] ?? []) dfs(next, [...stack, node]);
    visiting.delete(node);
    visited.add(node);
  };
  for (const key of Object.keys(edges)) dfs(key, []);
  return cycles;
}

export function routeSkillsForTask(
  skills: ReadonlyArray<PortableSkillMetadata>,
  taskIntent: string,
  stage?: string,
): SkillRoutingDecision {
  const q = taskIntent.toLowerCase();
  const rules: Array<{ id: CanonicalSkillId; re: RegExp; why: string }> = [
    {
      id: 'existing-project-audit',
      re: /\b(existing|brownfield|audit|scan|legacy|repo|codebase)\b/,
      why: 'Existing project context requested.',
    },
    {
      id: 'design-intelligence',
      re: /\b(design|brief|spec|requirement|direction|brand|website|app)\b/,
      why: 'Requirement/direction interpretation needed.',
    },
    {
      id: 'anti-generic-ui',
      re: /\b(generic|slop|cookie|template|cards|boring|distinctive)\b/,
      why: 'Anti-generic pattern review needed.',
    },
    {
      id: 'visual-hierarchy',
      re: /\b(hierarchy|priority|cta|heading|focal|prominence)\b/,
      why: 'Content/heading hierarchy involved.',
    },
    {
      id: 'typography-engineering',
      re: /\b(font|type|typography|scale|weight|reading|measure|arabic|rtl)\b/,
      why: 'Typography engineering requested.',
    },
    {
      id: 'layout-engineering',
      re: /\b(layout|grid|spacing|align|density|rtl|container|sticky)\b/,
      why: 'Layout/spacing engineering requested.',
    },
    {
      id: 'component-selection',
      re: /\b(component|table|dialog|modal|button|form|chart|registry|select)\b/,
      why: 'Component discovery/selection needed.',
    },
    {
      id: 'responsive-engineering',
      re: /\b(responsive|mobile|320|reflow|viewport|breakpoint|zoom|touch)\b/,
      why: 'Responsive/reflow engineering needed.',
    },
    {
      id: 'accessibility-engineering',
      re: /\b(a11y|accessibility|wcag|axe|keyboard|focus|screen reader|contrast|aria)\b/,
      why: 'Accessibility engineering needed.',
    },
    {
      id: 'safe-refactoring',
      re: /\b(refactor|cleanup|migrate|preserve|rename|fix|repair)\b/,
      why: 'Safe bounded refactoring needed.',
    },
    {
      id: 'frontend-implementation',
      re: /\b(build|implement|code|create|develop|wire|submit)\b/,
      why: 'Frontend implementation requested.',
    },
    {
      id: 'visual-quality-audit',
      re: /\b(visual|screenshot|pixel|polish|critique|review|audit)\b/,
      why: 'Visual quality audit requested.',
    },
  ];

  const selected: CanonicalSkillId[] = [];
  const rationales = {} as Record<CanonicalSkillId, string>;
  const available = new Map(skills.map((s) => [s.skillId, s]));

  for (const r of rules) {
    const meta = available.get(r.id);
    if (!meta) continue;
    const stageMatch = stage ? meta.stages.includes(stage.toLowerCase()) : false;
    if (r.re.test(q) || stageMatch) {
      selected.push(r.id);
      rationales[r.id] = r.re.test(q) ? r.why : `Matched workflow stage '${stage}'.`;
    }
  }
  if (selected.length === 0 && available.has('design-intelligence')) {
    selected.push('design-intelligence');
    rationales['design-intelligence'] = 'Default entry skill when task intent is broad.';
  }

  const omitted = skills.map((s) => s.skillId).filter((id) => !selected.includes(id));
  for (const id of omitted) {
    rationales[id] =
      'Omitted by progressive disclosure (not relevant to current task intent/stage).';
  }
  return SkillRoutingDecisionSchema.parse({
    taskIntent: taskIntent.slice(0, 400),
    selectedSkillIds: selected,
    omittedSkillIds: omitted,
    rationales,
    warnings:
      selected.length > 6 ? ['More than 6 skills selected; consider narrowing task scope.'] : [],
  });
}

export class DefaultSkillInstaller implements SkillInstaller {
  constructor(
    private readonly fsPort: FsPort,
    private readonly catalogRoot: string,
  ) {}

  public discoverCanonical(): ReadonlyArray<PortableSkillMetadata> {
    const parsedIds = CanonicalSkillIdSchema.options;
    const out: PortableSkillMetadata[] = [];
    for (const id of parsedIds) {
      const full = path.join(this.catalogRoot, id, 'SKILL.md');
      if (!this.fsPort.exists(full)) continue;
      const md = this.fsPort.readFile(full);
      const res = validateSkillMarkdown(id, md, `skills/${id}/SKILL.md`);
      if (res.valid && res.metadata) out.push(res.metadata);
    }
    return out;
  }

  public renderForAgent(
    skillId: CanonicalSkillId,
    agentId: RenderedSkillArtifact['agentId'],
  ): RenderedSkillArtifact {
    const full = path.join(this.catalogRoot, skillId, 'SKILL.md');
    const md = this.fsPort.readFile(full);
    const val = validateSkillMarkdown(skillId, md, `skills/${skillId}/SKILL.md`);
    if (!val.valid || !val.metadata) {
      throw new Error(`Invalid canonical skill '${skillId}': ${val.errors.join('; ')}`);
    }
    const spec = AGENT_CONVENTIONS[agentId];
    const fmt: RenderedSkillArtifact['nativeFrontmatterFormat'] =
      agentId === 'opencode'
        ? 'OPENCODE_YAML'
        : agentId === 'claude-code'
          ? 'CLAUDE_YAML'
          : agentId === 'codex'
            ? 'CODEX_YAML'
            : 'PORTABLE_ONLY';
    // Inject deterministic canonical provenance comment without mutating instructions
    const body = `${md.trimEnd()}\n\n<!-- uiforge-canonical-skill:${skillId}:${val.metadata.version}:${val.metadata.contentHash.slice(0, 12)} -->\n`;
    return RenderedSkillArtifactSchema.parse({
      skillId,
      agentId,
      targetRelativePath: `${spec.projectSkillsDir}/${skillId}/SKILL.md`,
      canonicalHash: val.metadata.contentHash,
      renderedHash: sha256Hex(body),
      nativeFrontmatterFormat: fmt,
      content: body,
    });
  }

  public planSkills(args: {
    agentId: RenderedSkillArtifact['agentId'];
    targetRoot: string;
    scope: 'PROJECT' | 'USER';
    skillIds?: ReadonlyArray<CanonicalSkillId>;
    mode: InstallPlanOptions['mode'];
    existingManifest?: OwnershipManifest;
    allowOverwriteUserModified?: boolean;
  }) {
    const operations: InstallOperation[] = [];
    const conflicts: InstallConflict[] = [];
    const contents = new Map<string, string>();
    const canonicalHashes = new Map<string, string>();
    const spec = AGENT_CONVENTIONS[args.agentId];
    if (!spec.supportsNativeSkills && args.agentId === 'generic-mcp') {
      return { operations, conflicts, contents, canonicalHashes };
    }

    const baseDir =
      args.scope === 'PROJECT' ? spec.projectSkillsDir : spec.userSkillsDirRelativeToHome;
    const ids = args.skillIds ?? CanonicalSkillIdSchema.options;
    const ownedByPath = new Map(
      (args.existingManifest?.entries ?? [])
        .filter((e) => e.kind === 'SKILL')
        .map((e) => [e.relativePath, e]),
    );

    for (const id of ids) {
      const rendered = this.renderForAgent(id, args.agentId);
      const rel = `${baseDir}/${id}/SKILL.md`;
      const resolved = resolveAuthorizedTarget(args.targetRoot, rel, this.fsPort);
      const exists = this.fsPort.exists(resolved.absPath);
      const currentHash = exists ? sha256Hex(this.fsPort.readFile(resolved.absPath)) : undefined;
      const owned = ownedByPath.get(resolved.normalizedRelative);
      canonicalHashes.set(resolved.normalizedRelative, rendered.canonicalHash);

      if (resolved.symlinkDetected) {
        conflicts.push({
          conflictId: `CNF-SYM-${id}`,
          kind: 'SYMLINK_DETECTED',
          targetPath: resolved.normalizedRelative,
          severity: 'BLOCKING',
          message: `Symlink detected at '${resolved.normalizedRelative}'; refusing automatic write.`,
          resolutionOptions: ['Remove symlink manually or select a different directory.'],
        });
        continue;
      }

      if (args.mode === 'UNINSTALL') {
        if (!exists || !owned) continue;
        if (currentHash !== owned.installedContentHash && !args.allowOverwriteUserModified) {
          conflicts.push({
            conflictId: `CNF-MOD-${id}`,
            kind: 'USER_MODIFIED_ARTIFACT',
            targetPath: resolved.normalizedRelative,
            severity: 'BLOCKING',
            message: `Skill '${id}' was modified by the user; preserving on uninstall.`,
            resolutionOptions: ['Keep file', 'Pass allowOverwriteUserModified=true explicitly'],
          });
          continue;
        }
        operations.push({
          opId: `OP-DEL-SKILL-${id}`,
          action: 'DELETE',
          kind: 'SKILL',
          artifactId: `skill:${id}`,
          targetPath: resolved.normalizedRelative,
          expectedPreconditionHash: currentHash,
          requiresAuthorization: true,
          ownershipStatus: 'OWNED_CLEAN',
          description: `Remove UIForge-owned skill '${id}'.`,
        });
        continue;
      }

      if (!exists) {
        operations.push({
          opId: `OP-ADD-SKILL-${id}`,
          action: 'CREATE',
          kind: 'SKILL',
          artifactId: `skill:${id}`,
          targetPath: resolved.normalizedRelative,
          nextContentHash: rendered.renderedHash,
          requiresAuthorization: true,
          ownershipStatus: 'NEW_UIFORGE',
          description: `Install canonical skill '${id}' for ${spec.displayName}.`,
        });
        contents.set(resolved.normalizedRelative, rendered.content);
      } else if (currentHash === rendered.renderedHash) {
        operations.push({
          opId: `OP-SKIP-SKILL-${id}`,
          action: 'SKIP',
          kind: 'SKILL',
          artifactId: `skill:${id}`,
          targetPath: resolved.normalizedRelative,
          expectedPreconditionHash: currentHash,
          nextContentHash: rendered.renderedHash,
          requiresAuthorization: false,
          ownershipStatus: 'OWNED_CLEAN',
          description: `Skill '${id}' is already up to date (idempotent).`,
        });
      } else if (!owned) {
        conflicts.push({
          conflictId: `CNF-COL-${id}`,
          kind: 'FILE_COLLISION',
          targetPath: resolved.normalizedRelative,
          severity: 'BLOCKING',
          message: `Existing unowned file at '${resolved.normalizedRelative}'; will not overwrite silently.`,
          resolutionOptions: ['Rename existing file', 'Authorize explicit replacement'],
        });
      } else if (currentHash !== owned.installedContentHash && !args.allowOverwriteUserModified) {
        conflicts.push({
          conflictId: `CNF-MOD-${id}`,
          kind: 'USER_MODIFIED_ARTIFACT',
          targetPath: resolved.normalizedRelative,
          severity: 'BLOCKING',
          message: `Installed skill '${id}' has local user modifications; refusing silent repair/update.`,
          resolutionOptions: ['Review diff and merge manually', 'Authorize explicit overwrite'],
        });
      } else {
        operations.push({
          opId: `OP-UPD-SKILL-${id}`,
          action: 'UPDATE',
          kind: 'SKILL',
          artifactId: `skill:${id}`,
          targetPath: resolved.normalizedRelative,
          expectedPreconditionHash: currentHash,
          nextContentHash: rendered.renderedHash,
          requiresAuthorization: true,
          ownershipStatus:
            currentHash === owned.installedContentHash ? 'OWNED_CLEAN' : 'USER_MODIFIED',
          description: `Update UIForge-owned skill '${id}' for ${spec.displayName}.`,
        });
        contents.set(resolved.normalizedRelative, rendered.content);
      }
    }

    return { operations, conflicts, contents, canonicalHashes };
  }
}
