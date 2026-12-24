---
name: uiforge-project-safety
description: "Use when UIForge code reads, scans, patches, or writes files in a user's project, or checks permissions and approval tokens. Covers path containment, secret shields, slice patches, the pre-image journal, and rollback."
---

# Project safety

The user's repo has uncommitted work in it, and their editor is open. Assume both on every path.

## Read

New code goes through `SecurityBoundaryManager` in `packages/project-analyzer/src/security.ts`. Do not add a direct `fs` read of a user path.

- Call `checkEntry` before you descend or open. It stops secrets, binaries, ignored files, and symlinks that leave the root.
- Read with `safeReadFile`. It resolves the real path again before it opens the file and caps the size. It returns `null` for every refusal, so record that the file was skipped.
- A path outside the root is `ERR_SECURITY_PATH_TRAVERSAL`. Stop there. Do not clamp the path and continue.
- Scans write nothing, including caches and lockfiles.

## Write

`safe-modifier` is designed and not built. When you build it, a write runs in this order, and any failure stops it:

1. **Hash.** Record the SHA-256 of the file when you analyze it.
2. **Diff.** Patch by character span: `slice(0, start) + next + slice(end)`. Never reprint a file from its AST.
3. **Approve.** Require a token bound to the SHA-256 of that exact diff. A changed diff needs a new token.
4. **Journal.** Write the original bytes and their hash to `.uiforge/wal/`, then `fsync`.
5. **Recheck.** Hash the file on disk again. If it differs from step 1, abort and leave it alone.
6. **Replace.** Write `<target>.uiforge-tmp`, then rename it over the target.
7. **Compare.** Diff the TypeScript diagnostics against the baseline. One new error restores the journal.
8. **Commit.** Clear the journal entry.

On startup, restore any journal entry that was never committed. Test this by killing the process between each pair of steps. Every restart must give the old file or the new file, whole.

SQLite's WAL protects `state.db`. It does nothing for the user's files.

A clean type check proves that no new type errors appeared. It does not prove the page works. Never report it as more.

## Permission levels

Use the five in `PermissionSchema`: `LEVEL_1_READ`, `LEVEL_2_EVAL`, `LEVEL_3_STAGED`, `LEVEL_4_APPLY`, `LEVEL_5_DANGEROUS`. Applying a patch needs a human at level 4. Shell, git, and installs need separate authorization at level 5.

## Known conflicts

- Phase 06 moved `detector.ts` and `workspace.ts` onto `this.security.safeReadFileDetailed(...)` (zero direct `fs.readFileSync` reads remain in `packages/project-analyzer/src/*.ts`). Keep all new untrusted reads on `SecurityBoundaryManager`.
- `ApprovalSchema` accepts `ci-bot` as an approver and numeric levels 2 to 4. The security standard requires a human, and `PermissionSchema` uses five names. Ask the user before you build approval on either.
- ADR-008 numbers the ladder 0 to 4 and puts writes at 3. The code and the security standard use 1 to 5 and put writes at 4. Use the enum name and never a bare number.
- ADR-008 names the journal `.bin` and ADR-009 names it `.log` text. The journal must restore bytes exactly, so store bytes.

**Added here, not in the docs:** the kill-between-steps test.

**Sources:** [ADR-008](../../../docs/architecture/ADR-008-project-safety.md), [security standards](../../../docs/engineering/security-standards.md).
