---
name: uiforge-registry-management
description: "Use when ingesting, extracting AST metadata from, validating licenses/attribution for, versioning, caching, indexing, or detecting updates on executable UIForge component implementations (Phase 10.6, Contract 49)."
---

# Component Registry Management

`ManagedComponentRegistry` in `@uiforge/component-registry` (zero new runtime deps) wraps the canonical 113-descriptor `ComponentRegistry` to manage actual executable component implementations without mutating conceptual descriptors.

## Workflow

1. **Preserve epistemic boundaries:** Keep `CONCEPTUAL_DESCRIPTOR`, `PROJECT_DISCOVERED`, `EXTERNAL_REFERENCE`, `IMPORTED_IMPLEMENTATION`, `VERIFICATION_SPECIMEN`, and `RESEARCH_EXPERIMENT_FIXTURE` distinct. Never jump directly from `INGESTED` to `ELIGIBLE_FOR_ADOPTION`.
2. **Ingest safely (`ingestComponentImplementation`):** Validate relative POSIX paths, Windows reserved names, symlinks/junctions, case-insensitive NTFS collisions, size/count/depth bounds, prototype-pollution keys, and ZIP central directories (`inspectZipArchiveSafety`, zero extraction). Flag/quarantine lifecycle scripts (`preinstall`/`postinstall`/etc.) and executable config files (`vite.config.*`, `next.config.*`, `postcss.config.*`, `.eslintrc*` via `detectUntrustedConfigFiles`); never execute imported code. Support shadcn `registry-item` JSON manifests via `parseShadcnRegistryManifest`.
3. **Extract real AST metadata (`createTypeScriptAstAdapter`):** Parse with host `typescript` Compiler API including `forwardRef`/`memo` prop unwrapping and local re-export target validation (missing local barrel downgrades to `PARTIAL_EXTRACTION`); tag origins (`STATIC_EXTRACTED`, `UNKNOWN`, `CONTRADICTORY`). Preserve contradictions against proposed manifest metadata. Mark `.vue`/`.svelte` honestly as `PARTIAL_EXTRACTION`.
4. **Enforce licenses & attribution ledger (`evaluateLicenseAndAttribution`):** Block all 7 quarantined Phase 02.5 Tier 5 sources across IDs, URLs, aliases, imports, filenames, and file headers. Keep `OS-DASH-05` restricted and `REFERENCE_ONLY` non-executable. Separate repo/package license from file, asset, and font licenses (OFL-1.1 RFN, MPL-2.0 dev-only). Never strip `attributionLedger` across updates, ranking, or composition.
5. **Pin versions & guard rollback:** Reject floating `latest`/`*`/ranges from verified pins. Keep volatile `observedAt` out of deterministic `revisionId`/`contentDigest`. Block rollback (`rollbackToRevision`) whenever updated security, license, or revocation policy rejects the revision.
6. **Validate dependencies & cache selectively:** Reconcile declared vs imported deps (`runtime`, `type-only`, `peer`, `optional`, `local`, `external-url`), semver ranges, lockfile parity, and child closure; report offline vulns as `UNVERIFIED_OFFLINE`. Use `DependencyAwareRegistryCache` with composite SHA-256 keys and selective trigger invalidation. Use explicit offline-safe `detectComponentUpdate()` — failed updates must preserve the last known-good revision.
7. **Reuse Phase 10.3 search:** Call `ManagedComponentRegistry.discover(...)` with additive filters (`executableOnly`, `verifiedOnly`, `verifiedResponsiveOnly`, `verifiedAccessibilityOnly`, `screenshotAvailableOnly`, `approvedLicenseOnly`, `sourceRevision`, `updateAvailableOnly`, `staleVerificationOnly`, `existingProjectComponentOnly`).

## Verification

- Run `pnpm vitest run packages/component-registry/tests/registry-management.test.ts` and `pnpm test:boundaries`.
- Never claim automated legal certification, live CVE checks in offline mode, or live upstream currency without checking an authorized source.
- For Phase 10.7 six-gate verification, see **uiforge-component-verification**.

**Sources:** [Registry Management Standards](../../../docs/engineering/registry-management-standards.md), [Component Verification Standards](../../../docs/engineering/component-verification-standards.md), [ADR-002](../../../docs/architecture/ADR-002-package-boundaries.md), [ADR-006](../../../docs/architecture/ADR-006-component-registry.md).
