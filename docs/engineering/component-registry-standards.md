# Component Registry & Taxonomy Standards (Phase 10.1)

Canonical contract: **Contract 45** (`uiforge.contract.component-registry.v1`, `ComponentDescriptorSchema`, `ComponentRegistrySnapshotSchema`, ID `REG-<12 HEX>`).  
Owner package: `@uiforge/component-registry` ([ADR-002](../architecture/ADR-002-package-boundaries.md) Level 2 Engine; [ADR-006](../architecture/ADR-006-component-registry.md) source-copy & supply-chain model).  
Dependencies: `@uiforge/contracts` and `@uiforge/config` only (zero external runtime dependencies, Apache-2.0, local-first).

## 1. Sixteen Canonical Taxonomy Categories

Every descriptor resides under `packages/component-registry/src/components/<category>/` with a matching `CMP-<PREFIX>-<SLUG>` identifier:

| Target | Category ID | Prefix | Scope Summary |
| :--- | :--- | :--- | :--- |
| `PH10.1-01` | `navigation` | `NAV` | Headers, sidebars, breadcrumbs, mobile nav, tabs, pagination, command interfaces, multi-level nav |
| `PH10.1-02` | `hero` | `HERO` | Product, editorial, split, media-led, conversion, minimal, portfolio, announcement |
| `PH10.1-03` | `forms` | `FORM` | Field controls, groups, search, multi-step, settings, filtering, submission/validation states |
| `PH10.1-04` | `tables` | `TBL` | Basic semantic, sortable, filterable, selectable, comparison, dense ARIA grid, paginated/virtual |
| `PH10.1-05` | `charts` | `CHRT` | Line, bar, area, pie/donut, scatter, distribution, KPI sparkline (library-optional) |
| `PH10.1-06` | `cards` | `CARD` | Content, product, summary, metric, media, action, selectable (non-monotony guidance) |
| `PH10.1-07` | `pricing` | `PRIC` | Single-plan, multi-tier, feature matrix, usage-based, enterprise inquiry, billing interval |
| `PH10.1-08` | `testimonials` | `TEST` | Quotes, static lists, case studies, reviews, authorized customer proof |
| `PH10.1-09` | `dashboards` | `DASH` | Analytical, operational, administrative, monitoring, KPI summary, reporting compositions |
| `PH10.1-10` | `authentication` | `AUTH` | Sign-in, registration, recovery, verification, MFA, account selection, session expiry (UI only) |
| `PH10.1-11` | `ecommerce` | `ECOM` | Listing, detail, variants, filters, cart, checkout, order summary, availability/delivery |
| `PH10.1-12` | `footers` | `FOOT` | Minimal, multi-column, corporate, editorial, ecommerce, contact/legal |
| `PH10.1-13` | `modals` | `MODL` | Dialog, confirmation, destructive confirm, form dialog, alert dialog, task flow |
| `PH10.1-14` | `overlays` | `OVRL` | Tooltip, popover, dropdown menu, context menu, notification, drawer/sheet |
| `PH10.1-15` | `data-display` | `DATA` | Badge, avatar, metadata list, status, progress, statistic, description list, timeline, async states |
| `PH10.1-16` | `interactive` | `INT` | Button, switch, checkbox, radio group, slider, accordion, segmented control, carousel, disclosure, drag-and-drop |

## 2. Classification, Availability & Supply-Chain Governance

1. **Descriptors ≠ executable code:** Every canonical entry carries `availabilityStatus: 'UIFORGE_DESCRIPTOR'` and `verificationStatus: 'STATIC_METADATA_VERIFIED'`. Claiming `LOCAL_IMPLEMENTATION` or `VERIFIED_PROJECT_COMPONENT` requires a verified safe relative `sourceProvenance.implementationPath`.
2. **Cross-category composition over duplication:** Components declare `secondaryCategories` and validated acyclic `compositionRelations` (e.g., modal sign-in composes `CMP-MODL-FORM-DIALOG` + `CMP-AUTH-SIGN-IN`; dashboards compose `navigation`, `forms`, `cards`, `charts`, `tables`, and `data-display`).
3. **Fail-closed Phase 02.4/02.5 gating:** External references record `installedInWorkspace: false` and verified SPDX identifiers (e.g., `lucide` = `ISC`, `react-spectrum` = `Apache-2.0`). All 7 Tier 5 rejected candidates (`OS-COMP-15`, `OS-MKT-08`, `OS-DASH-08`, `OS-ANIM-08`, `OS-D2C-08`, `OS-VREG-04`, `OS-VREG-05`) are quarantined and blocked across `candidateId`, `sourceRegistryId`, `repositoryUrl`, `externalReferenceIds`, and `runtimeDependencies` via `findBlockedExternalMatch()`.
4. **Functional compatibility vs stylistic recommendations:** Do not encode stylistic preferences as hard visual-direction exclusions. All functional component descriptors stay listed in `compatibleVisualDirections` across all 12 `VDIR-*` directions, while optional `recommendedVisualDirections` captures contextual defaults (e.g., a playful app may still need a dense operational table; a data-dense product may still include an editorial landing page).
5. **Non-fabrication guards:** Pricing, testimonials, ecommerce, and auth descriptors prohibit fabricated prices, urgency timers, fake customers/reviews, stock claims, compliance assertions, and backend security claims.

## 3. Design System & Accessibility Boundaries

- **Phase 09 integration:** All 10 token dimensions (`color`, `typography`, `spacing`, `radius`, `elevation`, `layout`, `responsive`, `motion`, `focus`, `theme`) reference **verified Phase 09 `C38–C42` canonical token paths** (`noHardcodedValues: true`). Raw hex/rgb/oklch/function literals and standalone unit segments (e.g., `semantic.layout.16px`) fail validation, while hyphenated token slugs (e.g., `primitive.color.neutral.s500`, `semantic.layout.measure-2rem`) are permitted. Use `checkTokenDependencies()` to align against exported Phase 09 token paths without importing `@uiforge/tokens` (Level 2 isolation).
- **Discovery precision:** Queries use word-boundary token matching (exact word for `<=3` char tokens to prevent `'car'` matching `'card'`) with attribute-tagged `matchReasons[]` and deterministic ID sorting.
- **Accessibility honesty:** Every descriptor carries component-specific accessibility metadata (avoiding copy-pasted identical blocks across categories) and distinguishes normative WCAG 2.2 AA standards (e.g., `SC 2.5.8` 24×24px minimum, `SC 1.4.1`, `SC 1.4.3`, `SC 2.4.7`, `SC 2.4.11`, `SC 2.5.7`, `SC 3.3.8`) from APG recommended patterns and internal policies (`44×44px` touch ergonomics). Assigning ARIA metadata never proves accessibility; `requiresRuntimeVerification[]` is mandatory on every descriptor.

## 4. Security, Immutability & Extensibility

- Rejects prototype-pollution keys (`__proto__`, `constructor`, `prototype`), path traversal, Windows reserved basenames (`CON`/`PRN`/`AUX`/`NUL`/`COM1-9`/`LPT1-9`), unbounded nesting, duplicate IDs, duplicate semantic entries, duplicate `(targetId, relation)` pairs, contradictory structural-vs-`alternative-to` edges, broken composition targets, and structural composition cycles.
- Canonical singleton entries are deeply frozen (`Object.freeze`). `extend()` returns a brand-new validated `ComponentRegistry` without mutating the canonical registry.
- Phase 10.1 covers taxonomy, metadata, integrity, and deterministic discovery only — **not** recommendation ranking, vector search, component adaptation, or source code emission.
