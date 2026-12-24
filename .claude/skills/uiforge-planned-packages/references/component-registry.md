# Component registry

UIForge copies component source into the user's project, and the user owns it from then on. It never ships a runtime component library. The `component-registry` package does not exist yet.

- **Suggest only what the registry approves.** The candidate must be in the approved source registry. "Popular" is not a source.
- **Fail closed on licence.** Unknown, resale-restricted, or copyleft means blocked, with the reason. A rejected source never shows up in search, even with a warning.
- **Build interaction on primitives.** Dialogs, menus, tooltips, and popovers sit on Radix or React Aria. Never hand-roll focus management.
- **Match the project.** Use the user's tokens, alias paths, and component directory. A hardcoded color in emitted code is a bug.
- **Carry provenance.** Keep the SPDX tag, the copyright notice, and the SHA-256 of the source.
- **Scan before you emit.** Look for network calls, `eval`, and telemetry.
- **Emitting is a write.** It goes through **uiforge-project-safety**. If the target file exists, show a diff. The user may have edited it.

Prove it by emitting into a fixture project that has its own tokens. Then type-check the project and render it with the keyboard only.

**Sources:** [ADR-006](../../../../docs/architecture/ADR-006-component-registry.md), [ADR-010](../../../../docs/architecture/ADR-010-open-core-boundaries.md).

**Added here, not in the docs:** show a diff when the target exists, and the fixture proof.
