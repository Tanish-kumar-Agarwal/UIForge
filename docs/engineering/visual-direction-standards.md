# Visual Direction Intelligence Standards

**Status:** Canonical (Phase 08.1)  
**Contract:** `uiforge.contract.visual-direction-profile.v1` (`https://schemas.uiforge.dev/v1/visual-direction-profile.json`)  
**Owner Package:** `@uiforge/design-engine` (Level 3 per [ADR-002](../architecture/ADR-002-package-boundaries.md))  
**Versioning:** Additive v1 contract evolution per [ADR-011](../architecture/ADR-011-versioning.md) and knowledge representation per [ADR-005](../architecture/ADR-005-design-knowledge-format.md).

---

## 1. Purpose & Phase Boundary

UIForge Phase 08.1 defines a reusable, machine-readable taxonomy of **12 adaptable visual languages** stored inside `canonicalVisualDirectionRegistry` (`@uiforge/design-engine`).

- **In scope (Phase 08.1):** Canonical direction profiles, strict Zod schemas (Contract 32), epistemic claim classification, verified Phase 05 evidence/anti-pattern/pattern references, semantic distinctiveness metrics, bounded hybrid composition, custom profile registration, and read-only compatibility assessment against Phase 07 `ProductSpecification` and Phase 06 `ProjectAnalysisResult`.
- **Out of scope (deferred to later Phase 08 subphases):** Automatic aesthetic winner selection, full DTCG token generation, CSS/theme emission, or component restyling.

---

## 2. Canonical Visual Direction Registry (12 Languages)

| Stable ID | Slug | Primary Scannability Focus | Key Distinction |
| :--- | :--- | :--- | :--- |
| `VDIR-EDITORIAL` | `editorial` | `READING_IMMERSION` | Reading measure (45–75ch), hairline cadence, expressive display vs body contrast |
| `VDIR-MINIMALIST` | `minimalist` | `TASK_EXECUTION` | Signal-first subtraction keeping every label, boundary, and focus state explicit |
| `VDIR-SWISS` | `swiss-inspired` | `DATA_SCANNING` | Modular mathematical grid, flush-left axis alignment, tabular indices |
| `VDIR-BRUTALIST` | `brutalist` | `BRAND_EXPRESSION` | Exposed crisp borders, hard offset planes, stark contrast without hostile UX |
| `VDIR-CORPORATE` | `corporate` | `TASK_EXECUTION` | Institutional trust, predictable landmarks, plain-language error recovery |
| `VDIR-LUXURY` | `luxury` | `BRAND_EXPRESSION` | Material-inspired tonal pacing, tactile imagery, poised motion without clichés |
| `VDIR-TECHNICAL` | `technical` | `TASK_EXECUTION` | Monospace identifiers, multi-pane clarity, light and dark mode parity |
| `VDIR-PLAYFUL` | `playful` | `DISCOVERY_EXPLORATION` | Warm rounded geometry, joyful bounded accents, encouraging reduced-motion feedback |
| `VDIR-DATA-DENSE` | `data-dense` | `DATA_SCANNING` | 32–40px rows, strict `tabular-nums`, right-aligned quantities, quiet anomaly detection |
| `VDIR-EXPERIMENTAL` | `experimental` | `BRAND_EXPRESSION` | Conceptual broken-grid composition framed inside safe navigation and static fallbacks |
| `VDIR-CONSUMER-FRIENDLY` | `consumer-friendly` | `DISCOVERY_EXPLORATION` | Mobile-first thumb-zone ergonomics (44px+ touch), transparent pricing, forgiving recovery |
| `VDIR-INDUSTRIAL` | `industrial` | `DATA_SCANNING` | Instrument bays, explicit units, high-visibility safety cues, two-step interlocks |

---

## 3. Non-Negotiable Quality Invariants

1. **Adaptable Languages, Never Templates:** Profiles specify structural principles and trade-offs, never hardcoded hex palettes, mandatory fonts, or rigid page templates.
2. **Anti-Stereotype Rule:** Luxury does not mandate black and gold; Minimalism does not mandate excessive empty whitespace; Technical does not mandate dark mode; Brutalism never excuses illegible contrast or broken keyboard navigation.
3. **4-Tier Epistemic Separation:** Every profile explicitly distinguishes:
   - `NORMATIVE_STANDARD` (e.g., WCAG 2.2 AA contrast `4.5:1` / `3:1`, `SC 2.5.8` `24×24 CSS px` target size, keyboard focus, reduced motion).
   - `EVIDENCE_SUPPORTED_HEURISTIC` (e.g., 45–75ch reading measure, cognitive chunking, preattentive cues, 44×44px touch ergonomics).
   - `CONTEXTUAL_CONVENTION` (e.g., 8px spatial grid, tabular ledger numerals, hairline dividers).
   - `SUBJECTIVE_PREFERENCE` (e.g., serif vs grotesque, brand hue, corner radius mood).
4. **Brownfield Identity Preservation:** Compatibility checks emit `CONDITIONAL_BROWNFIELD` when `preserveExistingIdentity` is true or a Phase 06 `ProjectAnalysisResult` exists outside an explicit `REDESIGN`. Existing tokens, typography, and theme modes are never overwritten silently.
5. **Contextual Anti-Generic Allowances:** Preventing repetitive card grids, gratuitous gradients, and decorative clutter never bans legitimate uniform product catalogs, pricing comparison matrices, or purposeful structural grids.
6. **Verified Provenance Only:** Every `EVID-*`, `ANTI-*`, and `PATT-*` reference must resolve to an existing canonical entry in `research/phase-05/`. Zero fabricated citations.
7. **Immutability & Extensibility:** Canonical entries in `canonicalVisualDirectionRegistry` are deeply frozen. Custom directions register on cloned instances via `registry.clone().register(...)` and must pass Contract 32 Zod validation, unique ID/slug checks, non-overlapping category applicability buckets, non-self/non-duplicate valid hybrid links, and normative claim requirements.
8. **Distance Metrics Are Structural, Not Quality Scores:** `computeNormalizedDirectionDistance()` and `compare().normalizedDistance` quantify separation across 9 ordinal axes purely for anti-collapse auditing — they are **never** objective aesthetic quality scores.
