---
name: uiforge-package-boundaries
description: "Use when adding an import between @uiforge/* packages, deciding which package owns code, or creating a package in the UIForge monorepo. Keeps imports pointing down the level hierarchy."
---

# Package boundaries

A package imports only from levels below its own. Same level counts as a violation.

| Level | Packages |
| --- | --- |
| 6 Ingress | `cli`, `mcp-server`, `studio` |
| 5 Agent SDK | `agent-sdk` |
| 4 Orchestration | `core` |
| 3 Design | `design-engine` |
| 2 Engines | `project-analyzer`, `llm-sdk`, `tokens`, `component-registry`, `safe-modifier`, `browser-eval`, `eval`, `reporting` |
| 1 Infrastructure | `storage`, `security` |
| 0 Ground | `contracts` |

`contracts` imports `zod` and nothing else. `config` is tooling and sits outside the levels. Currently implemented packages registered in `scripts/check-boundaries.mjs`: `config`, `contracts`, `project-analyzer`, `llm-sdk`, `tokens`, `component-registry`, `design-engine`, `core`, `agent-sdk`, `mcp-server`.

## Place the code

1. Name the data the code owns. The package that owns the data owns the code.
2. Two packages at one level need the same type → move the type to `contracts`.
3. Two engines need to cooperate → `core` calls both. Engines never call each other.
4. An ingress package holds transport and argument parsing. Anything a second ingress would also need goes in `core`.

## Add a package

1. Copy the shape of `packages/core/package.json`: `type: module`, `exports` with `types` and `import`, and `workspace:*` for internal dependencies. Add `"license": "Apache-2.0"`, which the existing manifests lack.
2. Declare every import in that package's own `package.json`. pnpm does not hoist.
3. Add the package to `ALLOWED_INTERNAL_IMPORTS` in `scripts/check-boundaries.mjs` in the same change. An unlisted package only prints `[WARN]`, and its illegal imports pass.
4. Add its tests to `allowDefaultProject` in `eslint.config.mjs`.
5. Run `pnpm test:boundaries` and read the output for `[WARN]`. Exit code 0 is not enough.

The checker matches `@uiforge/*` import strings. It does not see a relative path into another package, so never write one.

## Known conflicts

- The docs say `project-intelligence`. The package is `project-analyzer`. Use the real name.

**Added here, not in the docs:** register the package in the checker, read `[WARN]`, and no relative paths across packages.

**Sources:** [architecture standards](../../../docs/engineering/architecture-standards.md), [monorepo standards](../../../docs/engineering/monorepo-standards.md), [ADR-001](../../../docs/architecture/ADR-001-monorepo.md), [ADR-002](../../../docs/architecture/ADR-002-package-boundaries.md).
