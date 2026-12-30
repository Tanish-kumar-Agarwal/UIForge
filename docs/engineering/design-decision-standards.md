# Design Evaluation, Reference Intelligence & Decision Standards

**Status:** Canonical (Phases 08.4, 08.5, 08.6)  
**Contracts:**
- Phase 08.5: `uiforge.contract.reference-intelligence.v1` (`https://schemas.uiforge.dev/v1/reference-intelligence.json`)
- Phase 08.4: `uiforge.contract.direction-selection.v1` (`https://schemas.uiforge.dev/v1/direction-selection.json`)
- Phase 08.6: `uiforge.contract.design-decision-record.v1` (`https://schemas.uiforge.dev/v1/design-decision-record.json`)  
**Owner Package:** `@uiforge/design-engine` (Level 3 per [ADR-002](../architecture/ADR-002-package-boundaries.md))  
**Versioning:** Additive v1 contracts per [ADR-011](../architecture/ADR-011-versioning.md) and [ADR-005](../architecture/ADR-005-design-knowledge-format.md).

---

## 1. End-to-End Pipeline

`ProductSpecification` (31) → `DesignContext` (33) → `VisualDirectionCandidateSet` (34) → `ReferenceIntelligenceReport` (35, optional) → Hard-Constraint Evaluation & 8-Criterion Weighted Scoring (36) → Immutable SHA-256 `DesignDecisionRecord` (37).

---

## 2. Phase 08.4 — Direction Selection Rules

1. **Eight Mandatory Criteria (weights normalized strictly to `1.0000`):** `brandFit`, `audienceFit`, `readability`, `contentFit`, `usability`, `distinctiveness`, `technicalFeasibility`, `accessibility`.
2. **Non-Compensable Hard Constraints (evaluated before scoring):** `HC-A11Y-FLOOR`, `HC-USER-EXCLUSIONS` (including `DUAL`/`SYSTEM` modes under dark/light prohibitions), `HC-TECH-COMPAT`, `HC-BRAND-MANDATE` (per-rule `VERIFIED` / `VIOLATED` / `UNVERIFIED` tracking — unverified rules never report compliance and block unconditional `SELECTED`), `HC-SUITABILITY`, `HC-BROWNFIELD-PRESERVE`. A failing candidate receives `eligible: false` and **no rank**, regardless of its weighted score.
3. **Honest Missing Evidence & Fair Rubrics:** Unstated `brandIdentity` or `audience` anchors scores neutrally at `5.0` with `confidence: 'LOW'` and records `missingEvidenceNotes`. Weight safety warnings (`accessibility`/`usability < 0.08`, `distinctiveness > 0.35`) validate **normalized** weights. `distinctiveness` does not equate structural rigidity with creative differentiation; `brandFit` boosts apply only when mandatory brand rules are actually verified compliant; totals sum displayed rounded `weightedContribution` values identically.
4. **Abstention, Qualification & Sensitivity:** Abstains explicitly when upstream generation blocked (`NO_SELECTION_NO_VIABLE`, `NO_SELECTION_CRITICAL_CONFLICT`, `NO_SELECTION_INSUFFICIENT_EVIDENCE`), zero candidates pass hard constraints, or a close tie occurs while brand/audience context is unresolved (`NO_SELECTION_TIE_REQUIRES_APPROVAL`). Close margins, unstable rankings (`±0.10` sensitivity flip triggers), or `UNVERIFIED` mandatory constraints qualify outcomes as `SELECTED_WITH_CONDITIONS` with explicit review approval.
5. **Heuristic Disclaimer:** Rubric scores support transparent comparison only; they are **never** objective aesthetic truth or runtime WCAG/usability verification.

---

## 3. Phase 08.5 — Reference Intelligence Security & Scope

All five source types are supported locally without proprietary APIs or silent network requests:

| Source Type | Local Extraction | Explicit Capability Boundary |
| :--- | :--- | :--- |
| `UPLOADED_SCREENSHOT` | Magic-byte validation (PNG/JPEG/WebP/GIF), size limit (`5 MB`), dimension/pixel budget (`16384px` / `64 MP`), sanitized annotations | Reports `PARTIAL_EXTRACTION` without an authorized `visionAdapter` (never falsely `ANALYZED`) |
| `WEBSITE_REFERENCE_URL` | Strict SSRF/private-IP/trailing-dot/NAT64/6to4/Teredo/port (`80`/`443`)/scheme/credential/redirect-hop (`<= 5`)/`resolvedIps`/content-type allowlist/size (`<= 200 KB`) checks + stripped HTML/CSS cue extraction | Never fetches silently; requires `networkAuthorized: true` + caller `urlRetriever`; discloses caller-supplied snapshot text vs live fetch; URL-string checks alone do **not** provide socket-level DNS-rebinding protection |
| `DESIGN_INSPIRATION` | Sanitized extraction across 10 characteristic groups | Always `OPTIONAL_INSPIRATION` — never overrides approved brand mandates |
| `FIGMA_EXPORT` | Bounded local JSON traversal (`500` nodes, depth `12`) extracting auto-layout, spacing, radii, typography, fills count, component names | No proprietary Figma Cloud API required |
| `BRAND_GUIDELINES` | Tone, typography, color roles, accessibility, and mandatory prohibitions | `MANDATORY_BRAND_REQUIREMENT` only when `userApprovedMandatory: true` |

Security invariants: rejects path-traversal filenames, spoofed image bytes, private/loopback/metadata/credentialed/non-HTTP(S) URLs, unsafe redirects, disallowed content-types, oversized bodies, and redacts secrets / flags prompt injection via `sanitizeUntrustedText()`. Always translates cues into original guidance without cloning proprietary layouts, branding, or assets.

---

## 4. Phase 08.6 — Design Decision Record

- **Deterministic integrity (NOT authentication):** `decisionHash` is a SHA-256 over canonical JSON; `decisionId` is `DDR-<first 12 uppercase hex>`. `verifyDecisionRecordIntegrity()` detects accidental or casual post-hoc drift, **not** cryptographic authentication or signing.
- **Anti-stale guard:** Rejects any pre-computed `designContext`, `candidateSet`, or `referenceReport` (when paired with raw `references`) that diverges from deterministic recomputation. Pre-computed `referenceReport` without raw `references` emits an explicit unverified-provenance limitation and approval requirement.
- **Evidence-linked rationale & Markdown parity:** Selection bullets cite actual criterion scores, weights, and deltas vs runner-up. Every rejected/deferred candidate and upstream excluded direction records its specific disposition and rationale. `renderDesignDecisionMarkdown()` mirrors the full JSON record: 8-criterion evaluation matrix, tie/sensitivity results, hard constraint statuses (`VERIFIED`/`VIOLATED`/`UNVERIFIED`), rejected/deferred alternatives, reference influence/originality guardrail, preserved exclusions/unverified rules, risks, approvals, unresolved questions, and all limitations (including the SHA-256 non-authentication notice).
