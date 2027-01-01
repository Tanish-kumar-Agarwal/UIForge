---
name: uiforge-component-verification
description: "Use when planning or executing Phase 10.7 six-gate component verification (Build, Type, Responsive, Accessibility, Visual, Dependency), screenshot/baseline validation, execution trust boundaries, or publication gating (Contract 50)."
---

# Component Verification (Six-Gate Pipeline)

`runComponentVerificationPipeline()` in `@uiforge/component-registry` verifies executable component implementations across six mandatory gates producing an immutable Contract 50 `ComponentVerificationReport` (`VER-<12 HEX>`).

## Workflow

1. **Enforce execution trust boundary first:** Separate `STATIC_INSPECTION`, `CONTROLLED_TRUSTED_SPECIMEN`, `UNTRUSTED_ISOLATED_REQUIRED`, and `REGISTRY_PUBLICATION`. External `IMPORTED_IMPLEMENTATION` records cannot self-declare `CONTROLLED_TRUSTED_SPECIMEN`; `runComponentVerificationPipeline()` enforces record-derived trust and **fails closed to `BLOCKED`** if `osIsolationAvailable=false`. Use `runInContainerSandbox()` (`--read-only`, `--network=none`, `--cap-drop=ALL`, `--security-opt=no-new-privileges`, `--user=65534:65534`, PID/RAM/CPU caps, `/src:ro`, stripped host env, no Docker socket).
2. **Execute all six mandatory gates:**
   - `BUILD` (`createTypeScriptBuildAdapter`): Isolated temp-dir compile + emit using real `@types/react@19.2.0` + `@types/react-dom@19.2.0` plus `esbuild@0.28.2` bundling via `compileAndMountReactDomHtml()` (`buildProofLevel: 'FRAMEWORK_BUILD_PASSED'`, `runtimeKind: 'REACT_DOM'`). Keep `UIFORGE_COMPILED_JSX_DOM_SHIM` strictly for diagnostics.
   - `TYPE` (`createTypeScriptStrictTypeAdapter`): Strict Compiler API against real `@types/react@19.2.0`, positive & negative usage fixtures (requiring genuine semantic type errors, not syntax or `TS2307`), zero `any`/`@ts-ignore`/`@ts-nocheck`/`@ts-expect-error`/`as unknown as` bypasses. Pure JS returns `NOT_APPLICABLE_WITH_JUSTIFICATION`.
   - `RESPONSIVE` (`createPlaywrightBrowserAdapter`): Real `playwright@1.50.1` Chromium matrix (`320`–`1440` + container/RTL), horizontal overflow vs localized 2D scroll, clipping, overlaps, `24x24` AA targets.
   - `ACCESSIBILITY`: Layer A static + Layer B Chromium DOM/ARIA/label/duplicate-ID/contrast/SC 1.4.12 text-spacing probe **+ real `@axe-core/playwright@4.14.1` (MPL-2.0 devDependency ONLY; never install `@axe-core/cli` `OS-A11Y-01` without counsel)** + Layer C keyboard `Tab`/focus-visible/`Enter`/`Escape`/modal `Shift+Tab` trap/restore/non-drag Move/`prefers-reduced-motion` + Layer D manual AT checklist.
   - `VISUAL`: Source-bound mounting via `compileAndMountReactDomHtml()` recording `sourceRenderProvenance` (`sourceContentHash`, `emittedJsHash`, `runtimeKind`, `mountedExport`, `propsJson`, `fixturePropsHash`, `phase09VarsHash`, `designSystemHash`, `dependencyLockfileHash`, `reactVersion`, `reactDomVersion`, `buildTool`), pure PNG signature/IHDR/CRC-32/IEND/SHA-256 + blank check (`validatePngBuffer`), baseline governance (`MISSING_BASELINE` never auto-passes!), `pixelmatch@7.1.0`+`pngjs@7.0.0` diff, and bounded SHORYA-inspired contextual visual critique (`mandatoryBlocker: false`, zero universal mandates).
   - `DEPENDENCY`: Import closure, lockfile parity, peer/prohibited/restricted/external-network checks against actual installed versions.
3. **Block egress & preserve honesty:** Abort `file://` and external network URLs inside Playwright contexts. Bind Phase 09 tokens strictly via `--semantic-action-primary` + `--semantic-foreground-on-action` (never mix dark-mode `--primitive-color-accent-300` with light-mode `#ffffff`). Never fake screenshots, never auto-approve initial baselines, never grant unconditional `PRODUCTION_ELIGIBLE` on `UIFORGE_COMPILED_JSX_DOM_SHIM` or without `axeCoreStatus === 'EXECUTED'`, verify `verificationId === 'VER-' + reportHash.slice(0,12).toUpperCase()`, and never equate zero automated violations with full WCAG conformance or zero pixel diff with aesthetic excellence.
4. **Gate ranking & composition:** Publish via `ManagedComponentRegistry.publishVerification()`. Failed, unverified, quarantined, or stale implementations are blocked by non-compensable `RG-VERIFICATION` (ranking) and `CG-VERIFICATION-CLOSURE` (composition, including locked slots and required DAG children).

## Verification

- Run `UIFORGE_REQUIRE_BROWSER=1 pnpm vitest run --maxWorkers=1 packages/component-registry/tests/component-verification.test.ts packages/component-registry/tests/runtime-axe-sandbox.test.ts`.
- Run `pnpm test:licenses` to verify MPL-2.0 (`@axe-core/playwright` / `axe-core`) remains strictly confined to `devDependencies` and `@axe-core/cli` stays absent.
- CI executes the dedicated `browser-verify` job (`ubuntu-latest` with `UIFORGE_REQUIRE_SANDBOX=1` Docker self-test + `windows-latest` with `UIFORGE_REQUIRE_BROWSER=1`).

**Sources:** [Component Verification Standards](../../../docs/engineering/component-verification-standards.md), [Registry Management Standards](../../../docs/engineering/registry-management-standards.md), [ADR-007](../../../docs/architecture/ADR-007-evaluation-architecture.md), [ADR-008](../../../docs/architecture/ADR-008-project-safety.md).
