---
name: uiforge-mode
description: "Entry point for any work in the UIForge repo. Use at the start of a task that reads, writes, reviews, or plans UIForge code. Sets the non-negotiables and routes to the uiforge-* skill that owns the change."
---

# UIForge mode

UIForge tells coding agents the truth about a frontend codebase. It reads, measures, and gates writes. The agent on the other end does the reasoning.

## Non-negotiables

- First message → restate the goal and the smallest change that meets it, then proceed.
- A task prompt authorizes code and local checks. It never authorizes a commit or a push. See **uiforge-ship**.
- Run `git status` before the first edit. Uncommitted work you did not write belongs to the user. Never reset, stash, or overwrite it.
- Read the code before you trust a doc. Ten packages exist today (`config`, `contracts`, `project-analyzer`, `llm-sdk`, `tokens`, `component-registry`, `design-engine`, `core`, `agent-sdk`, `mcp-server`); most remaining ADR packages do not. `ls packages` is the truth.
- Never report a check you did not run. Paste the failing output when one fails.
- Build a package only when the task is that package. No stubs, empty directories, or `tsconfig` references for later.

## Route

Open the skill at `../<name>/SKILL.md` before you write the code it covers. Open every row that matches.

| You are about to                                                                                                                      | Skill                            |
| ------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| Add an import between packages, move code, or create a package                                                                        | **uiforge-package-boundaries**   |
| Add or change a Zod schema, a contract, or a shared type                                                                              | **uiforge-contracts**            |
| Read, extend, compare, or assess visual directions (Phase 08.1+)                                                                      | **uiforge-visual-directions**    |
| Analyze product context, constraints, or brownfield identity before selection (Phase 08.2+)                                           | **uiforge-design-context**       |
| Generate, differentiate, or audit visual direction candidates (Phase 08.3+)                                                           | **uiforge-direction-generation** |
| Analyze references, score/select directions, or verify decision records (Phase 08.4–08.6)                                             | **uiforge-design-decisions**     |
| Build, validate, or export design token architectures (Phase 09.1+)                                                                   | **uiforge-design-tokens**        |
| Select fonts, weights, scales, measures, heading hierarchies, or composite typography tokens (Phase 09.2+)                            | **uiforge-typography**           |
| Select brand/neutral/semantic palettes, OKLCH ramps, contrast matrices, themes, or DTCG 2025.10 colors (Phase 09.3+)                  | **uiforge-color**                |
| Design or validate content widths, grids, spacing scales, breakpoints, containers, RTL alignment, or DTCG layout tokens (Phase 09.4+) | **uiforge-layout**               |
| Design or validate motion durations, easings, transitions, reduced-motion policies, or DTCG motion tokens (Phase 09.5+)               | **uiforge-motion**               |
| Export canonical design systems to CSS, Tailwind v4/v3, DTCG 2025.10 JSON, TypeScript, or themes (Phase 09.6+)                        | **uiforge-export**               |
| Audit project CSS, Tailwind classes, inline styles, themes, or overrides for design-system consistency (Phase 09.7+)                  | **uiforge-consistency**          |
| Query, enrich, discover, validate, or extend the 16-category component registry, 17-dim metadata, or 7-stage discovery (Phase 10.1–10.3) | **uiforge-component-registry**    |
| Rank discovered components per page slot across the 8 mandatory criteria, weights, provenance, and sensitivity (Phase 10.4)               | **uiforge-component-ranking**     |
| Compose ranked slots into a coherent page, evaluate 6 dimensions / 12 anti-template rules, or emit CDR records (Phase 10.5)           | **uiforge-component-composition** |
| Ingest, extract AST metadata, enforce licenses/attribution, version, cache, index, or detect updates on implementations (Phase 10.6)  | **uiforge-registry-management**   |
| Verify components across Build, Type, Responsive, Accessibility, Visual, and Dependency gates or baseline diffs (Phase 10.7)          | **uiforge-component-verification** |
| Design, evaluate, or audit UX architecture (IA, nav, journeys, forms, states, search/filter/sort/pagination, Contract 51, Phase 11.1) | **uiforge-ux-architecture**        |
| Specify, classify, or audit interaction behaviors, failures, recovery, and runtime defect checks (Contract 52, Phase 11.2)            | **uiforge-interaction-intelligence** |
| Enforce WCAG 2.2 AA targets, exact contrast, focus/modal/motion/touch rules, and applicability (Contract 53, Phase 11.3)              | **uiforge-accessibility**          |
| Run real Chromium + axe-core UX scenarios, sandbox/staleness guards, or manual review packets (Contract 54, Phase 11.4)               | **uiforge-ux-verification**        |
| Compute 9-dimension functional UX scores, anti-inflation rules, blockers, or release gates (Contract 55, Phase 11.5)                  | **uiforge-functional-ux**          |
| Detect agent capabilities, manage safe installers/configs, route canonical `skills/`, or build compatibility reports (Phase 12)       | **uiforge-agent-sdk**              |
| Manage independent LLM adapters, capabilities, structured output, streaming, retries, fallbacks, or micro-USD cost tracking (Phase 12)| **uiforge-llm-sdk**                |
| Plan, scaffold greenfield apps, patch brownfield projects, reconcile WAL/manifests, or verify Phase 13.1–13.3 implementations           | **uiforge-implementation**         |
| Throw, catch, or return an error                                                                                                      | **uiforge-errors**               |
| Add or change an MCP tool, or its transport                                                                                           | **uiforge-mcp-tools**            |
| Read, scan, or write files in a user's project                                                                                        | **uiforge-project-safety**       |
| Build storage, tokens, the component registry, or browser evaluation                                                                  | **uiforge-planned-packages**     |
| Add or upgrade a dependency, including an LLM SDK                                                                                     | **uiforge-dependencies**         |
| Review a diff or a PR, or audit the code                                                                                              | **uiforge-review**               |
| Call the work done                                                                                                                    | **uiforge-verify**               |
| Commit, push, open a PR, or cut a release                                                                                             | **uiforge-ship**                 |

## When sources disagree

Trust them in this order: code and its tests, `docs/engineering/`, `docs/architecture/`, then `research/`. Each skill lists the conflicts already found, and the rules it adds that no doc states. An added rule is advice. A user or a doc overrides it. When you find a new one, follow the higher source, say so in your reply, and add it to that skill.

An accepted ADR is a decision. To go against one, say which ADR and why, and wait for the user.

## Reply

Lead with what changed. Name each check you ran and its result. State that the changes are uncommitted.
