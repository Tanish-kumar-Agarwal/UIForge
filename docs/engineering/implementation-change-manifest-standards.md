# Implementation Change Manifest & Transactional Recovery Standards

**Status:** Active (Phases 13.1–13.3 only)  
**Contracts:** Contract 68 (`uiforge.contract.implementation-change-manifest.v1`), Contract 69 (`uiforge.contract.implementation-execution-result.v1`)  
**Owner:** `@uiforge/core` (`packages/core/src/implementation/security-fs.ts`)

## Transactional Execution Model (Honest Boundaries)

UIForge applies validated file operations in strict order:
1. Pre-flight check every path (`assertSafeImplPath` + `resolveContainedTarget` rejecting traversal, drive/UNC, ADS `:`, NUL, reserved Windows names, trailing dots/spaces, and escaping/in-root symlinks/junctions).
2. Enforce bounded output limits (`1 MiB` per file, `8 MiB` per batch).
3. Reject duplicate apply when `.uiforge/wal/<journalId>.json` is already `COMMITTED`.
4. Verify `expectedBaseHash` for every `MODIFY`/`RENAME`/`DELETE` and non-existence for `CREATE` before writing.
5. Write byte-exact pre-image backups (`<opId>.bin`) and journal metadata under `.uiforge/wal/`.
6. Re-verify containment and file hash immediately prior to each write (TOCTOU guard).
7. Write `<target>.uiforge-tmp`, `fsync`, and `renameSync` over the target.
8. On any error, invoke `rollbackJournal`, which **refuses to blindly overwrite or delete files edited after application** and records `ROLLBACK_PARTIAL` if any restoration cannot proceed safely.

**Important:** Per-file temp+fsync+rename does **not** guarantee multi-file OS atomicity. Partial failures always report exact recovery state honestly.

## Observed-Disk Manifest Reconciliation

`buildObservedChangeManifest` reconciles three sets without hiding anomalies:
- **Planned operations** (`plan.fileChangePlan.operations`)
- **Applied operations** (recorded by transactional writer)
- **Actual observed disk hashes** (re-walked after execution)

Discrepancies surface explicitly in `reconciliation`:
- `matchedPlannedPaths`
- `unplannedNewFiles`
- `unexpectedModifications`
- `missingPlannedChanges`
- `unexpectedDeletions`
- `protectedFileChanges`
- `cleanReconciliation` (`true` only when all four anomaly arrays are empty)

Any anomaly raises a non-compensable blocker in `ImplementationVerificationReport` and `ImplementationReadinessReport`.
