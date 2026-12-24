# Storage

State lives in the user's project, under `.uiforge/`. Nothing leaves the machine and nothing needs a network. The `storage` package does not exist yet.

## Pick the store

| Data | Store | Rule |
| --- | --- | --- |
| Config and tokens a person edits | JSON file | The user commits it. Keep the diff readable. |
| Snapshots | `snapshots/SNAP-<hash>.json` | Never edited. The name is the content hash. |
| Audit trail | `audit.jsonl` | Append only. Each line hashes the one before it. |
| Pre-image journal | `wal/` | **uiforge-project-safety** owns it. |
| Findings, routes, and components you query | `state.db` | An index. |
| Parse trees | `cache/` | Safe to delete at any time. |

A person reads it or git tracks it → a file. You filter or join it → SQLite. Both → the file owns it and SQLite indexes it. Never let the two own the same fact.

## Rules

- `state.db` can be rebuilt from the files. If deleting it loses data, that data is in the wrong store.
- Write a file by writing a temporary file and renaming it.
- Migrations go up on startup, tracked by `PRAGMA user_version`. Never edit a migration that shipped.
- An old snapshot must still parse. Shape changes follow **uiforge-contracts**.
- Keep secrets out of all of it, including the audit log.
- Two processes will open the same project. Return `ERR_STORAGE_DATABASE_LOCKED` with a hint. Do not hang.

**Sources:** [ADR-009](../../../../docs/architecture/ADR-009-storage.md), [ADR-011](../../../../docs/architecture/ADR-011-versioning.md).

**Added here, not in the docs:** the rebuild test for `state.db`, and one owner per fact.
