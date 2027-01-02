import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';
import { CanonicalSkillIdSchema } from '@uiforge/contracts';
import {
  MANDATORY_SKILL_SECTIONS,
  NODE_FS_PORT,
  NODE_PROCESS_PORT,
  OFFICIAL_DOC_SOURCES,
  REAL_UIFORGE_MCP_TOOLS,
  createCodexAdapter,
  createOpenCodeAdapter,
  detectCircularMandatoryActivation,
  detectSkillGraphIssues,
  routeSkillsForTask,
  validateSkillMarkdown,
} from '../src/index.js';

const CATALOG_ROOT = path.resolve(import.meta.dirname, '..', '..', '..', 'skills');

function makeValidSample(
  id: string,
  overrides: {
    tools?: string[];
    related?: string[];
    bodyExtra?: string;
    version?: string;
    desc?: string;
  } = {},
): string {
  return [
    '---',
    `name: ${id}`,
    `version: "${overrides.version ?? '1.0.0'}"`,
    `description: "${overrides.desc ?? 'Valid sample portable skill description for testing.'}"`,
    `tools: ${JSON.stringify(overrides.tools ?? ['scan_project'])}`,
    `related: ${JSON.stringify(overrides.related ?? [])}`,
    'stages: ["discovery"]',
    '---',
    '',
    ...MANDATORY_SKILL_SECTIONS.flatMap((s, i) => [
      `## ${i + 1}. ${s}`,
      `Substantive guidance describing ${s} for validation testing purposes.`,
      '',
    ]),
    overrides.bodyExtra ?? '',
  ].join('\n');
}

describe('canonical 12 portable skills, routing (36+ cases) & local CLI detection', () => {
  const discovered = createOpenCodeAdapter({
    fs: NODE_FS_PORT,
    process: NODE_PROCESS_PORT,
    catalogRoot: CATALOG_ROOT,
  }).skillInstaller.discoverCanonical();

  it('discovers all 12 canonical skills with all 10 mandatory sections each (= 120 sections)', () => {
    expect(discovered).toHaveLength(12);
    const totalSections = discovered.reduce((acc, s) => acc + s.mandatorySectionsFound.length, 0);
    expect(totalSections).toBe(120);
    const ids = new Set(discovered.map((s) => s.skillId));
    for (const expected of CanonicalSkillIdSchema.options) {
      expect(ids.has(expected)).toBe(true);
    }
  });

  it('validates canonical skill graph has zero duplicates, missing links, or unknown tools', () => {
    const graph = detectSkillGraphIssues(discovered);
    expect(graph.valid).toBe(true);
    expect(graph.errors).toEqual([]);
  });

  it('keeps canonical skills/ strictly separate from internal .claude/skills/uiforge-*', () => {
    const internalDir = path.resolve(import.meta.dirname, '..', '..', '..', '.claude', 'skills');
    const internalNames = fs
      .readdirSync(internalDir, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name);
    for (const skill of discovered) {
      expect(internalNames).not.toContain(skill.skillId);
    }
  });

  it('verifies all official compatibility doc sources use HTTPS URLs and valid dates', () => {
    expect(OFFICIAL_DOC_SOURCES.length).toBeGreaterThanOrEqual(6);
    for (const s of OFFICIAL_DOC_SOURCES) {
      expect(s.url.startsWith('https://')).toBe(true);
      expect(s.verifiedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it('exposes exact implemented MCP tool set in REAL_UIFORGE_MCP_TOOLS', () => {
    expect([...REAL_UIFORGE_MCP_TOOLS].sort()).toEqual([
      'analyze_requirements',
      'build_product_specification',
      'build_ux_architecture',
      'evaluate_ux_intelligence',
      'scan_project',
    ]);
  });

  // 12 individual per-skill frontmatter & section checks
  it.each(CanonicalSkillIdSchema.options)('canonical skill %s validates cleanly', (skillId) => {
    const md = fs.readFileSync(path.join(CATALOG_ROOT, skillId, 'SKILL.md'), 'utf8');
    const res = validateSkillMarkdown(skillId, md, `skills/${skillId}/SKILL.md`);
    expect(res.valid).toBe(true);
    expect(res.metadata?.mandatorySectionsFound).toEqual(MANDATORY_SKILL_SECTIONS);
    expect(res.metadata!.estimatedBytes).toBeLessThan(32_768);
  });

  // 12 negative validation & graph cases
  it.each([
    ['unknown skill id', 'not-a-skill', makeValidSample('not-a-skill')],
    ['frontmatter name mismatch', 'design-intelligence', makeValidSample('anti-generic-ui')],
    [
      'bad semver',
      'design-intelligence',
      makeValidSample('design-intelligence', { version: 'v1' }),
    ],
    [
      'short description',
      'design-intelligence',
      makeValidSample('design-intelligence', { desc: 'short' }),
    ],
    [
      'missing section',
      'design-intelligence',
      '---\nname: design-intelligence\nversion: "1.0.0"\ndescription: "Valid long enough description."\n---\n## 1. Purpose\nOnly one.',
    ],
    [
      'unknown MCP tool reference',
      'design-intelligence',
      makeValidSample('design-intelligence', { tools: ['fake_tool_99'] }),
    ],
    [
      'unknown related skill reference',
      'design-intelligence',
      makeValidSample('design-intelligence', { related: ['ghost-skill'] }),
    ],
    [
      'oversized content budget',
      'design-intelligence',
      makeValidSample('design-intelligence', { bodyExtra: 'x'.repeat(33_000) }),
    ],
  ])('rejects invalid skill: %s', (_label, id, md) => {
    const res = validateSkillMarkdown(id, md, `skills/${id}/SKILL.md`);
    expect(res.valid).toBe(false);
    expect(res.errors.length).toBeGreaterThan(0);
  });

  it('detects duplicate skill IDs in skill graph', () => {
    const dup = detectSkillGraphIssues([discovered[0]!, discovered[0]!]);
    expect(dup.valid).toBe(false);
    expect(dup.errors[0]).toContain('Duplicate');
  });

  it('detects circular mandatory activation edges', () => {
    const cycles = detectCircularMandatoryActivation({ a: ['b'], b: ['c'], c: ['a'] });
    expect(cycles.length).toBeGreaterThan(0);
    expect(cycles[0]).toContain('a -> b -> c -> a');
  });

  it('allows acyclic mandatory activation graph', () => {
    expect(detectCircularMandatoryActivation({ a: ['b'], b: ['c'], c: [] })).toEqual([]);
  });

  // 12 task-routing progressive disclosure cases
  it.each([
    ['scan existing legacy repo', 'existing-project-audit'],
    ['design website brief and brand direction', 'design-intelligence'],
    ['remove generic AI slop card templates', 'anti-generic-ui'],
    ['improve CTA focal visual hierarchy', 'visual-hierarchy'],
    ['adjust font weight scale and Arabic measure', 'typography-engineering'],
    ['fix dashboard grid spacing and RTL layout', 'layout-engineering'],
    ['pick accessible table and modal component', 'component-selection'],
    ['fix mobile 320px viewport reflow and zoom', 'responsive-engineering'],
    ['audit WCAG keyboard focus and screen reader contrast', 'accessibility-engineering'],
    ['safe refactor and preserve existing styles', 'safe-refactoring'],
    ['implement and wire new frontend form', 'frontend-implementation'],
    ['review screenshot visual polish critique', 'visual-quality-audit'],
  ])('routes intent "%s" => %s', (intent, expectedSkill) => {
    const dec = routeSkillsForTask(discovered, intent);
    expect(dec.selectedSkillIds).toContain(expectedSkill);
    expect(dec.omittedSkillIds.length).toBeGreaterThan(0);
    for (const omitted of dec.omittedSkillIds) {
      expect(dec.rationales[omitted]).toContain('progressive disclosure');
    }
  });

  it('defaults to design-intelligence for vague intent and warns when >6 skills selected', () => {
    const vague = routeSkillsForTask(discovered, 'hello world');
    expect(vague.selectedSkillIds).toEqual(['design-intelligence']);
    const broad = routeSkillsForTask(
      discovered,
      'audit existing repo design generic hierarchy font layout component responsive a11y refactor build visual',
    );
    expect(broad.selectedSkillIds.length).toBeGreaterThan(6);
    expect(broad.warnings.length).toBeGreaterThan(0);
  });

  it('performs safe read-only detection probe against locally installed CLIs in isolated temp dir', async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'uiforge-cli-probe-'));
    try {
      const opDet = await createOpenCodeAdapter({
        fs: NODE_FS_PORT,
        process: NODE_PROCESS_PORT,
        catalogRoot: CATALOG_ROOT,
      }).detect(tmp, { checkUserScope: false, timeoutMs: 10_000 });
      const cxDet = await createCodexAdapter({
        fs: NODE_FS_PORT,
        process: NODE_PROCESS_PORT,
        catalogRoot: CATALOG_ROOT,
      }).detect(tmp, { checkUserScope: false, timeoutMs: 10_000 });
      expect(['DETECTED', 'NOT_INSTALLED', 'TIMEOUT', 'PERMISSION_DENIED']).toContain(
        opDet.detectionState,
      );
      expect(['DETECTED', 'NOT_INSTALLED', 'TIMEOUT', 'PERMISSION_DENIED']).toContain(
        cxDet.detectionState,
      );
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  }, 20_000);
});
