# UIForge Component Registry Management Standards (Phase 10.6)

## 1. Purpose & Architectural Ownership

`@uiforge/component-registry` (Level 2 Engine per [ADR-002](../architecture/ADR-002-package-boundaries.md) and [ADR-006](../architecture/ADR-006-component-registry.md)) owns both the canonical 16-category conceptual descriptor taxonomy (Contracts 45–48) and the pure, deterministic registry management layer (**Contract 49**, `uiforge.contract.component-registry-management.v1`).

- Zero new external runtime dependencies are added to `@uiforge/component-registry`.
- Pure management logic (`src/management/`) is strictly separated from opt-in host side effects (`src/adapters/`).
- All 113 canonical conceptual descriptors (`UIFORGE_DESCRIPTOR`) remain distinct from executable implementations.

## 2. Epistemic & Lifecycle Classification

Every managed entry explicitly declares its artifact kind (`CONCEPTUAL_DESCRIPTOR`, `PROJECT_DISCOVERED`, `EXTERNAL_REFERENCE`, `IMPORTED_IMPLEMENTATION`, `VERIFICATION_SPECIMEN`, or `RESEARCH_EXPERIMENT_FIXTURE`) and transitions through explicit validated lifecycle states:

`DISCOVERED -> INGESTED -> METADATA_EXTRACTED -> GOVERNANCE_VALIDATED -> VERIFICATION_PENDING -> VERIFIED -> INDEXED -> ELIGIBLE_FOR_ADOPTION`

Alternative fail-closed states: `REJECTED`, `QUARANTINED`, `APPROVAL_REQUIRED`, `VERIFICATION_FAILED`, `INCOMPLETE_EVIDENCE`, `UPDATE_AVAILABLE`, `STALE_VERIFICATION`, and `DEPRECATED`.

An ingested component **never** acquires `VERIFIED` or `ELIGIBLE_FOR_ADOPTION` before all applicable Phase 10.7 verification gates pass.

## 3. Safe Bounded Ingestion (`PH10.6-01`)

Supported sources: local component directories, authorized project components, local manifests, shadcn-style `registry-item` JSON manifests, cached upstream packages, pinned repository records, and previously verified artifacts.

Mandatory controls:
- Reject path traversal (`..`), absolute paths, backslashes, drive letters, Windows reserved basenames (`CON`, `PRN`, `AUX`, `NUL`, `COM1-9`, `LPT1-9`), symlink/junction entries, and case-insensitive NTFS path collisions.
- Enforce bounded file count, per-file bytes, total bundle bytes, and directory depth.
- Inspect ZIP central directories read-only (`inspectZipArchiveSafety`) without extracting or executing entries; block zip-slip, symlinks, executables, duplicates, and compression bombs.
- Block prototype-pollution keys (`__proto__`, `constructor`, `prototype`) and malformed JSON manifests.
- Flag package lifecycle scripts (`preinstall`, `install`, `postinstall`, `prepare`, etc.) and executable project config files (`vite.config.*`, `next.config.*`, `postcss.config.*`, `tailwind.config.*`, `webpack.config.*`, `.eslintrc*`, etc. via `detectUntrustedConfigFiles`), quarantining bundles that include them; **never** execute imported source or lifecycle scripts.
- Differentiate duplicates across 6 classifications: `EXACT_SAME_REVISION`, `NEWER_REVISION`, `SAME_NAME_DIFFERENT_SOURCE`, `DIFFERENT_VARIANT`, `DIFFERENT_FRAMEWORK`, and `REUSED_LOCAL_IMPLEMENTATION`.

## 4. Evidence-Aware Metadata Extraction (`PH10.6-02`)

Reuses the real host `typescript` Compiler API via `createTypeScriptAstAdapter()` (zero `eval`, zero code execution). Extracts exports, re-exports, imports (`runtime`, `type-only`, `dynamic`, `css`, `asset`, `local`), generic/union/intersection/inherited props, defaults, events, slots, control mode, variants, `'use client'`/`'use server'`, CSS custom properties, `@media`/`@container` rules, motion rules, semantic HTML, and ARIA attributes.

- Tags facts honestly by origin (`EXPLICIT_DECLARED`, `STATIC_EXTRACTED`, `INFERRED`, `USER_PROVIDED`, `RUNTIME_OBSERVED`, `UNKNOWN`, `CONTRADICTORY`).
- Preserves contradictions against proposed manifest claims instead of silently overwriting either side.
- Marks `.vue`/`.svelte` templates honestly as `PARTIAL_EXTRACTION` and unsupported languages as `UNSUPPORTED_FORMAT`.

## 5. License Governance & Surviving Attribution Ledger (`PH10.6-03`)

Enforces authoritative Phase 02.4/02.5 decisions:
- Blocks all 7 quarantined Tier 5 sources (`OS-COMP-15`, `OS-MKT-08`, `OS-DASH-08`, `OS-ANIM-08`, `OS-D2C-08`, `OS-VREG-04`, `OS-VREG-05`) across `candidateId`, `sourceId`, `repositoryUrl`, `packageName`, `manifestReferences`, imports, filenames, and file header comments.
- Preserves `OS-DASH-05` (`react-grid-layout`) as restricted optional pending 6-test accessibility verification.
- Keeps `REFERENCE_ONLY` sources (`OS-A11Y-08`, `OS-D2C-05`) non-executable.
- Separates repo/package licenses from file-specific, asset, and font licenses (e.g., SIL OFL 1.1 Clause 3 Reserved Font Name obligations and MPL-2.0 dev-only scoping).
- Emits an immutable `AttributionLedgerEntry[]` carried through import, update, indexing, discovery, ranking, and composition.
- Explicitly disclaims automated legal certification.

## 6. Reproducible Versioning & Integrity (`PH10.6-04`)

- Separates canonical ID, source identity, implementation ID (`IMP-<12 HEX>`), package version, commit SHA, revision ID (`REV-<12 HEX>`), schema version, policy versions, and environment fingerprint.
- Rejects floating versions (`latest`, `*`, `^`, `~`) from verified pinned identity.
- Computes deterministic SHA-256 content digests excluding volatile `observedAt` timestamps.
- Supports controlled rollback (`rollbackToRevision`) blocked whenever active security, license, or revocation policy rejects the historical revision; recomputes eligibility via `isRecordVerifiedAndEligible()` instead of trusting stored `publicationEligibility.eligible`.
- Content hashes, canonical report hashes, sandbox session digests, and baseline approval digests provide **tamper-evident integrity evidence only** — **not** cryptographic signatures, asymmetric authentication, or external OS attestation.

## 7. Source-Aware Dependency Validation (`PH10.6-05`)

Reconciles manifest declarations against AST-extracted imports across runtime, dev, type-only, peer, optional, local, CSS, font, asset, and external URL categories. Performs bounded semver range checks, lockfile parity checks, duplicate-section detection, broken local import checks, non-literal dynamic import rejection, and composition-child closure checks. Never installs packages or mutates the host `package.json`/lockfile. Offline mode reports vulnerability status honestly as `UNVERIFIED_OFFLINE`.

## 8. Screenshot Generation & Artifact Retention (`PH10.6-06`)

Uses a deterministic, risk-based scenario matrix (`planScreenshotScenarios`) with fixed viewport, DPR, locale, timezone, reduced motion, and network egress blocking. Every capture is verified via pure PNG signature/IHDR/CRC-32/IEND/SHA-256 checks (`validatePngBuffer`) plus blank/uniform degeneracy detection. Disposable test captures are stored under gitignored `.uiforge/component-verification/` with bounded size budgets rather than committed as bulk binaries.

## 9. Indexing, Search, Cache & Update Lifecycle (`PH10.6-07`–`PH10.6-10`)

- **Indexing & Search:** `ManagedComponentRegistry` wraps `ComponentRegistry` and reuses Phase 10.3 `discover()` directly (no parallel search engine), adding filters: `executableOnly`, `verifiedOnly`, `verifiedResponsiveOnly`, `verifiedAccessibilityOnly`, `screenshotAvailableOnly`, `approvedLicenseOnly`, `sourceRevision`, `updateAvailableOnly`, `staleVerificationOnly`, `existingProjectComponentOnly`.
- **Cache Invalidation:** `DependencyAwareRegistryCache` keys artifacts by composite SHA-256 digests spanning source, revision, schema, extractor, license policy, governance rev, dependencies, lockfile, design system, fixture, verification policy, browser env, viewport, theme, locale, dir, and fonts. Supports selective trigger-based invalidation, read-time corruption detection, schema-mismatch eviction, and bounded LRU eviction.
- **Update Detection:** Explicit offline-safe `detectComponentUpdate()` classifies `NO_CHANGE`, `METADATA_ONLY`, `COMPATIBLE_UPDATE`, `POTENTIALLY_BREAKING`, `DEPENDENCY_CHANGE`, `LICENSE_CHANGE`, `SECURITY_RESTRICTION_CHANGE`, `VERIFICATION_REQUIRED`, `SOURCE_UNAVAILABLE`, and `UNKNOWN_UPSTREAM`. Zero background polling. Failed updates preserve the last known-good approved revision.

## 10. Known Limitations

- Static ingestion and offline checks cannot verify live upstream release currency or live CVE databases.
- External upstream UI component repositories were not fetched over the network; local verification covers UIForge-owned original specimens and the authorized read-only Phase 02 `ws1` local fixture.
- No automated legal certification is claimed.
