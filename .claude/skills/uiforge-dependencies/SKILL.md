---
name: uiforge-dependencies
description: "Use when adding, upgrading, or replacing an npm dependency in UIForge, including any LLM provider SDK, or when deciding what is open source and what is commercial. Covers licences, the lockfile, and the no-model-in-core rule."
---

# Dependencies

First ask whether you need it. Node 22 and the packages already installed cover most small jobs.

## Gate

1. **Read the licence in the installed package.** MIT, Apache-2.0, ISC, and BSD are fine. MPL-2.0 is fine unmodified and with a `NOTICE` entry. GPL, AGPL, LGPL, SSPL, and BUSL are blocked. Anything else goes to the user.
2. **Do not lean solely on `pnpm test:licenses`.** It looks in the root `node_modules` (where pnpm does not hoist package dependencies), uses hardcoded `'MIT'` fallbacks for `zod` and `@modelcontextprotocol/sdk`, and skips `license !== 'UNKNOWN'` without failing on unrecognized dependencies. Check any new dependency yourself:

	```bash
	node -p "require('./packages/<pkg>/node_modules/<dep>/package.json').license"
	```

3. **Declare it where it is imported,** in that package's `package.json`. Runtime goes in `dependencies`. Tests and tooling go in `devDependencies`.
4. **Use `pnpm`** and keep the lockfile change. CI installs with `--frozen-lockfile`, so moving a dependency between sections without `pnpm install` breaks it.

## No model in core

No package imports an LLM provider SDK. The agent that calls UIForge brings its own model, and every core feature works offline with no API key. The single exception ADR-004 allows is an optional `@uiforge/llm-provider`, which nothing in core may import. A feature that needs a model to give the right answer does not belong in core.

## Open core

The scanner, tokens, registry, modifier, evaluation, CLI, and MCP server are Apache-2.0 and stay free and offline. Commercial features plug in through public interfaces. Never add a login, a licence check, or a network call to a local command.

**Added here, not in the docs:** the manual licence check.

**Sources:** [ADR-004](../../../docs/architecture/ADR-004-llm-provider-abstraction.md), [ADR-010](../../../docs/architecture/ADR-010-open-core-boundaries.md), [publishing standards](../../../docs/engineering/package-publishing-standards.md).
