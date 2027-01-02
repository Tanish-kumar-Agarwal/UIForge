# UIForge Engineering Standards: Portable Canonical Product Skills

**Document ID:** `UIF-ENG-STD-034`  
**Contract:** `uiforge.contract.portable-skill.v1` (Contract 59)  
**Canonical Directory:** `skills/<skill-id>/SKILL.md`

---

## 1. Two Distinct Skill Trees

- **Distributed canonical product skills (`skills/<name>/SKILL.md`)**: 12 portable skills installed into target user projects for OpenCode, Claude Code, and Codex via `@uiforge/agent-sdk`.
- **Internal repository engineering skills (`.claude/skills/uiforge-*/SKILL.md`)**: Repo-only governance skills validated by `pnpm test:skills` (`scripts/check-skills.mjs`). These trees are never merged or conflated.

## 2. Twelve Canonical Product Skills

1. `design-intelligence`
2. `anti-generic-ui`
3. `visual-hierarchy`
4. `typography-engineering`
5. `layout-engineering`
6. `component-selection`
7. `responsive-engineering`
8. `accessibility-engineering`
9. `existing-project-audit`
10. `safe-refactoring`
11. `frontend-implementation`
12. `visual-quality-audit`

## 3. Ten Mandatory Sections (120 Total Across Catalog)

Every canonical skill must include valid YAML frontmatter (`name` matching directory, SemVer `version`, `description`, JSON-array `tools`, `related`, `stages`), remain within the 32,768-character budget, reference only real UIForge MCP tools, and include all 10 mandatory sections:

1. Purpose
2. Activation Conditions
3. Required Inputs
4. Workflow
5. Constraints
6. Good Examples
7. Bad Examples
8. Validation Rules
9. Expected Outputs
10. Related Skills

## 4. Routing & Progressive Disclosure

- `routeSkillsForTask()` selects relevant skills by task intent and optional workflow stage, omitting irrelevant skills with explicit rationales and warning when more than 6 skills are active simultaneously.
- `detectSkillGraphIssues()` checks duplicate IDs, dangling `related` references, and invalid MCP tool names; `detectCircularMandatoryActivation()` flags mandatory activation cycles.
- Rendered per-agent copies append a deterministic `<!-- uiforge-canonical-skill:<id>:<ver>:<hash12> -->` provenance footer without altering instructions.
