# UIForge Component Verification Standards (Phase 10.7)

## 1. Six-Gate Mandatory Verification Architecture

Every executable component implementation must satisfy all six mandatory verification gates (**Contract 50**, `uiforge.contract.component-verification.v1`) before earning `ELIGIBLE_FOR_ADOPTION`:

| Gate ID | Target | Execution Method |
| :--- | :--- | :--- |
| `BUILD` | `PH10.7-01` | Isolated TypeScript compile + emit (`createTypeScriptBuildAdapter` using real `@types/react@19.2.0` + `@types/react-dom@19.2.0`) plus `esbuild@0.28.2` bundling of real `react@19.2.0`/`react-dom@19.2.0` (`buildProofLevel: 'FRAMEWORK_BUILD_PASSED'`, distinct from diagnostic `UIFORGE_COMPILED_JSX_DOM_SHIM` `RUNTIME_MOUNT_PASSED`) |
| `TYPE` | `PH10.7-02` | Strict TypeScript Compiler API (`strict`, `noImplicitAny`, `noUncheckedIndexedAccess`) against real `@types/react@19.2.0` when installed, bypass detector (`any`, `@ts-ignore`, `@ts-nocheck`, `@ts-expect-error`, `as unknown as`), positive & negative usage fixtures (requiring genuine semantic type errors rather than syntax or `TS2307` missing-module errors) |
| `RESPONSIVE` | `PH10.7-03` | Headless Playwright Chromium (`playwright@1.50.1`) geometry matrix (`320`, `375`, `390`, `768`, `1024`, `1440` + container/RTL): horizontal overflow vs localized 2D scroll, clipping, overlaps, `24x24` AA targets |
| `ACCESSIBILITY` | `PH10.7-04` | Layered: Layer A static source, Layer B Chromium DOM/ARIA/label/duplicate-ID/contrast/SC 1.4.12 text-spacing override probe **plus real `@axe-core/playwright@4.14.1` (`axe-core@4.14.1`, MPL-2.0 devDependency ONLY)** recording `axeVersion`/`axeSummary`/`violations`/`incomplete`, Layer C keyboard `Tab`/focus-visible/`Enter`/`Escape`/modal `Shift+Tab` trap/restore/non-drag Move/`prefers-reduced-motion`, Layer D manual AT checklist |
| `VISUAL` | `PH10.7-05` | Genuine PNG validation, approved baseline governance, `pixelmatch@7.1.0`+`pngjs@7.0.0` pixel diff, Phase 09 semantic token computed-style checks (`--semantic-action-primary` + `--semantic-foreground-on-action`), and bounded contextual visual critique |
| `DEPENDENCY` | `PH10.7-06` | Source-aware import closure, lockfile parity, peer/version compatibility against real installed `node_modules` (e.g., `react@19.2.0`), quarantine/prohibition/restriction gates, external network checks |

Allowed statuses: `PASSED`, `FAILED`, `BLOCKED`, `NOT_EXECUTED`, `UNVERIFIED`, `NOT_APPLICABLE_WITH_JUSTIFICATION` (never used to silently bypass a required check; requires explicit justification).

## 2. Execution Trust Boundary & Isolation

Per Phase 10.7 §17 and [ADR-007](../architecture/ADR-007-evaluation-architecture.md) / [ADR-008](../architecture/ADR-008-project-safety.md):
- Separate `STATIC_INSPECTION`, `CONTROLLED_TRUSTED_SPECIMEN`, `UNTRUSTED_ISOLATED_REQUIRED`, and `REGISTRY_PUBLICATION`.
- A subprocess timeout alone is **not** sufficient OS isolation for untrusted code.
- **Caller-supplied booleans (`osIsolationAvailable: true`) NEVER establish isolation.** External `IMPORTED_IMPLEMENTATION` records **cannot** self-declare `CONTROLLED_TRUSTED_SPECIMEN`; `runComponentVerificationPipeline()` enforces record-derived trust and forces them to `UNTRUSTED_ISOLATED_REQUIRED`.
- Untrusted execution requires **both** a valid, revision-bound `SandboxExecutionEvidence` session (`verifySandboxSession()`, requiring a digest-pinned Linux Docker image `repo@sha256:<64hex>`, all hardened flags, matching `implementationId`/`revisionId`/`sourceContentHash`, and coverage of every executed stage) **and** every invoked adapter explicitly declaring `executionMode: 'OS_CONTAINER_ISOLATED'` with a matching `sandboxSessionId`. Ordinary `HOST_CONTROLLED` adapters (or omitted `executionMode`) are **blocked before invocation** — never silently used as a host fallback.
- Real specimen verification bundles and mounts actual `.tsx` source files via `compileAndMountReactDomHtml()` (`esbuild@0.28.2` + upstream `react@19.2.0`/`react-dom@19.2.0` `createRoot` + `UIForgeErrorBoundary`, explicitly tagged `REACT_DOM_RUNTIME_EXECUTION_MODE = 'HOST_CONTROLLED'`, rejecting `isUntrustedSource: true`) and records immutable `sourceRenderProvenance` (`sourceContentHash`, `emittedJsHash`, `runtimeKind`, `mountedExport`, `propsJson`, `fixturePropsHash`, `phase09VarsHash`, `designSystemHash`, `dependencyLockfileHash`, `reactVersion`, `reactDomVersion`, `buildTool`). The legacy `compileAndMountComponentHtml()` (`UIFORGE_COMPILED_JSX_DOM_SHIM`) is retained strictly as an explicitly labelled diagnostic mode and **never** qualifies for unconditional `PRODUCTION_ELIGIBLE`.
- **OS-level container isolation (`container-sandbox-adapter.ts`):** `runInContainerSandbox()` wraps Docker with `--read-only`, `--network=none`, `--cap-drop=ALL`, `--security-opt=no-new-privileges`, `--user=65534:65534`, `--pids-limit=64`, `--memory=512m`, `--memory-swap=512m`, `--cpus=1`, `--ulimit=nofile=256:256`, `--ulimit=fsize=16777216:16777216`, `--tmpfs=/tmp:rw,noexec,nosuid,size=64m`, `--ipc=private`, read-only `/src:ro`, stripped host environment (no credentials, no Docker socket, NUL-byte rejection), symlink-safe bounded `/out` file/byte caps, `ENOBUFS`/timeout reporting, and forced `docker rm -f` cleanup on every failure path before removing temp directories. `createVerifiedSandboxSession()` and `runVerifiedSyntheticComponentInSandbox()` enforce digest-pinned images (`requireDigestPin: true` by default) and fail closed whenever a live Linux Docker daemon is unavailable.

## 3. Honesty, Approval Binding & Report Integrity Boundaries

- **Missing browser / tool = `BLOCKED`**, never `PASSED`. Setting `UIFORGE_REQUIRE_BROWSER=1` (enabled in CI `browser-verify`) throws instead of skipping when Playwright is unavailable. Setting `UIFORGE_REQUIRE_SANDBOX=1` (enabled on Linux CI) requires a live digest-pinned Docker daemon executing both `runSandboxAdversarialSelfTest()` and `runVerifiedSyntheticComponentInSandbox()`.
- **`@axe-core/playwright@4.14.1` (`OS-A11Y-02`, MPL-2.0 devDependency ONLY)** executes real automated WCAG 2.0/2.1/2.2 A/AA checks (`axeCoreStatus: 'EXECUTED'`, recording `axeVersion`, `axeSummary`, `violations`, `incomplete`). `@axe-core/cli` (`OS-A11Y-01`) remains **not installed** pending legal counsel clearance. Zero automated violations **never** proves complete WCAG 2.2 AA conformance; Layer D manual AT verification remains mandatory.
- **Authentic bound baseline approvals (no bare booleans):** Missing visual baselines return `MISSING_BASELINE` (`UNVERIFIED`), and bare `approved: true` / `isProductionBaselineApproved: true` booleans are **never** accepted as production approval. Every baseline match requires a `BaselineApprovalRecord` bound to `implementationId`, `revisionId`, `sourceContentHash`, `scenarioId`, `artifactId`, `artifactContentHash`, `environmentFingerprint`, `runtimeKind`, `runtimeVersion`, `approverAuthority`, `approverKind`, `policyVersion`, and canonical `approvalDigest`. `SIMULATED_FIXTURE_APPROVAL` (`TEST_HARNESS_SIMULATION`) is strictly capped at `TRUSTED_FIXTURE_VERIFIED` (`eligible: false` for production); `PRODUCTION_ELIGIBLE` requires independent `PRODUCTION_APPROVAL` records (`approverKind !== 'TEST_HARNESS_SIMULATION'`), `axeCoreStatus: 'EXECUTED'`, complete `REACT_DOM` `sourceRenderProvenance`, and (for `IMPORTED_IMPLEMENTATION`) verified digest-pinned Linux sandbox evidence.
- **Complete canonical report integrity & recomputation:** `isRecordVerifiedAndEligible()` never trusts a `VER-` prefix or stored `publicationEligibility.eligible` alone. It strictly parses `ComponentVerificationReportSchema`, recomputes `computeCanonicalReportHash()` across all material evidence fields (gates, execution proofs, provenance, sandbox session, approvals, screenshots, diffs, attribution ledger, eligibility), enforces all six distinct mandatory gate IDs with no omitted/duplicated gates and no unjustified `NOT_APPLICABLE` escape (allowed only on `TYPE` for JS-only bundles), verifies `FRAMEWORK_BUILD_PASSED` and `PRODUCTION_ELIGIBLE`, checks exact source/revision/metadata/dependency/design-system/lockfile/policy bindings, and **recomputes** `evaluatePublicationEligibility()` independently.
- **Tamper-evidence vs authentication:** Canonical SHA-256 `reportHash`, `sessionDigest`, and `approvalDigest` values provide **tamper-evidence** only (detecting accidental drift, stale reuse, foreign bindings, or unhashed/inconsistent edits). They are **NOT** cryptographic signatures, asymmetric authentication, or external OS attestation.
- **Environment-incompatible or corrupt baseline** fails cleanly instead of falling back.
- **Zero pixel difference** proves regression stability only — never artistic excellence.
- **Pure JavaScript component** without TS declarations reports `TYPE: NOT_APPLICABLE_WITH_JUSTIFICATION` rather than a fabricated `tsc` pass.

## 4. Contextual Visual Critique (SHORYA-Inspired, Non-Dogmatic)

`evaluateContextualVisualCritique()` inspects actual computed styles, focus rules, contrast, typography tokens, line-height rhythm, and clipping relative to the component's purpose and Phase 09 design system.
- Observations are contextual suggestions (`mandatoryBlocker: false`) unless an explicit design-system or accessibility standard requires them.
- **Never** imposes universal style mandates (no forced gradients, glassmorphism, bento grids, huge headings, decorative motion, excessive shadows, or 70/30 splits).

## 5. Publication Gate & Ranking/Composition Reintegration

`evaluatePublicationEligibility()` blocks eligibility if any identity, pin, license, attribution, metadata, dependency, quarantine, approval, or mandatory gate check fails.
- `ManagedComponentRegistry.rankSlotCandidates()` passes `implementationEligibilityById` into non-compensable `RG-VERIFICATION`.
- `ManagedComponentRegistry.composePage()` enforces non-compensable `CG-VERIFICATION-CLOSURE` across assigned slots, locked brownfield slots, and required DAG children, and records `verifiedImplementationIds` and `attributionLedgerRefs` on the immutable `CompositionDecisionRecord`.
- Conceptual descriptors remain usable in planning mode without falsely claiming executable runtime verification.

## 6. Runtime Tooling & CI Notes

- Verification tooling is pinned strictly inside `@uiforge/component-registry` `devDependencies` (zero mandatory consumer runtime dependencies per ADR-006): `react@19.2.0`, `react-dom@19.2.0`, `@types/react@19.2.0`, `@types/react-dom@19.2.0`, `esbuild@0.28.2`, `playwright@1.50.1`, `@axe-core/playwright@4.14.1` (MPL-2.0 dev-only), `pixelmatch@7.1.0`, `pngjs@7.0.0`, `@types/pngjs@6.0.5`.
- GitHub Actions runs three distinct workflows in `.github/workflows/ci.yml`:
  1. `validate` (`ubuntu-latest`, `windows-latest`): formatting, typecheck, lint, unit/contract/benchmark tests, boundaries, licenses, skills, Phase 05 validator, and build.
  2. `browser-verify` (`ubuntu-24.04`, `windows-latest`): provisions pinned Chromium via `playwright install chromium`, runs `UIFORGE_REQUIRE_BROWSER=1` real React 19 + `axe-core` + `pixelmatch` verification (`component-verification.test.ts`, `runtime-axe-sandbox.test.ts`, `trust-integrity.test.ts`), resolves `node:24-alpine`'s immutable `RepoDigests[0]` into `UIFORGE_SANDBOX_IMAGE` and runs `UIFORGE_REQUIRE_SANDBOX=1` hardened Docker container self-tests + isolated synthetic component execution on Linux (production deployments should pin a reviewed digest explicitly), and uploads bounded screenshot artifacts (`retention-days: 7`).
  3. `fresh-clone` (`ubuntu-latest`): cold install, typecheck, tests, and build.
- Full host-application WCAG 2.2 AA (including 200% zoom, screen readers, and cognitive usability) remains a Layer D manual verification requirement.
