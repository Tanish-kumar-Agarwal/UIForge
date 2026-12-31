---
name: uiforge-planned-packages
description: "Use for any question or change about how UIForge should store, save, cache, or persist data (.uiforge/, SQLite, snapshots, history), handle design tokens or themes, suggest or copy UI components, or take screenshots, diff pixels, and check accessibility in a browser. Those packages are decided in ADRs and not built yet."
---

# Planned packages

These packages are decided in ADRs and have no code. Nothing here has been tested against an implementation. Run `ls packages` first. If the package exists now, trust its code over this skill.

Open only the reference you need.

| Building | Read |
| --- | --- |
| Anything that persists under `.uiforge/` | [storage](references/storage.md) |
| Token compiling or CSS/Tailwind output (`@uiforge/tokens` exists for Phase 09.1 architecture) | [tokens](references/tokens.md) |
| Component search, ingest, or emit (`@uiforge/component-registry` exists for Phase 10.1 taxonomy & registry foundation; emission deferred) | [component-registry](references/component-registry.md) |
| Rendering, pixel diffs, or accessibility audits | [browser-eval](references/browser-eval.md) |

`safe-modifier` is also unbuilt. **uiforge-project-safety** covers it.

## Start

1. Read the ADR the reference links to. Confirm the versions it names still exist and still work together.
2. Check `packages/contracts/src/schemas.ts`. The schema for your data is often there already.
3. Create the package with **uiforge-package-boundaries**. Add dependencies with **uiforge-dependencies**.
4. Build one path from end to end on a real project before you add a second feature.
5. Correct the reference when the code proves it wrong, in the same change.
