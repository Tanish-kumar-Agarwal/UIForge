---
name: uiforge-ship
description: "Use before any git write or release in UIForge, and for any question about one: commit, push, merge, get this onto main, open a PR, add a changeset, publish, or release. Enforces the two-phase rule: no git writes until the user explicitly asks."
---

# Ship

Work has two phases. Phase 1 is code and checks, and it ends with uncommitted changes and a summary. Phase 2 is git, and it starts only when the user says so.

The trigger in `GEMINI.md` is "Development is complete. Now commit and push all completed work." A plain request to commit covers a commit. It does not cover a push. "Looks good" covers neither.

## Commit

1. Run **uiforge-verify**. Do not commit on red.
2. Read `git status` and the full diff. Leave out anything you did not write.
3. Split by reason to change. Each commit builds on its own.
4. Stage files by name. Never `git add .` or `git add -A`.
5. Write `<type>(<scope>): <imperative summary>`. Types are `feat`, `fix`, `test`, `refactor`, `docs`, `chore`, `perf`, `build`, and `ci`. The scope is the package name.

## Changeset

A change that users of a package can observe needs `pnpm changeset`. Breaking a contract or an API is major. A new feature or tool is minor. A fix is patch. Docs and tests need none.

## Push

- Never force push. Never rebase shared history.
- Keep synthetic test keys runtime-assembled (not literal high-entropy strings like `api_key=sk-...`), or Gitleaks `Secret Scanning` will fail on push.
- If the push is rejected, stop and report it. Do not reconcile on your own.
- After the push, compare `git rev-parse HEAD origin/<branch>`. They must match.

## Known conflicts

- `GEMINI.md` pushes straight to `main`. The git standard restricts direct pushes and requires a PR. Ask which one applies the first time you push in a session.

**Reply:** the commits with their hashes, the branch, and the CI state you observed.

**Added here, not in the docs:** docs and tests need no changeset.

**Sources:** [git and PR standards](../../../docs/engineering/git-and-pr-standards.md), [publishing standards](../../../docs/engineering/package-publishing-standards.md), [ADR-011](../../../docs/architecture/ADR-011-versioning.md), [`GEMINI.md`](../../../GEMINI.md).
