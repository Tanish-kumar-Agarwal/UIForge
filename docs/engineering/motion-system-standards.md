# UIForge Motion System Standards (Phase 09.5)

Canonical contract: **Contract 42** (`uiforge.contract.motion-system.v1`, `MotionSystemSchema`, ID `MOT-<12 HEX>`).  
Owner package: `@uiforge/tokens` (ADR-002 Level 2 — pure engine, zero new external dependencies).

## 1. Epistemic Classification

| Guidance | Classification | Notes |
| :--- | :--- | :--- |
| WCAG 2.2 SC 2.2.2 Pause, Stop, Hide | **Normative standard (A)** | Triggered for auto-moving/blinking/scrolling content lasting >5s; runtime verification required. |
| WCAG 2.2 SC 2.3.1 Three Flashes or Below Threshold | **Normative standard (A)** | >3 flashes/sec threshold with general/red flash definitions; runtime video/frame check required (`UNVERIFIED_RUNTIME`). |
| WCAG 2.2 SC 2.3.2 Three Flashes | **Enhanced target (AAA)** | Strict >3 flashes/sec ban with no exceptions. |
| WCAG 2.2 SC 2.3.3 Animation from Interactions | **Enhanced target (AAA)** | Honors `prefers-reduced-motion`; per-interaction alternatives preserve essential info. |
| WCAG 2.2 SC 2.4.7 Focus Visible | **Normative standard (AA)** | `focus-feedback` enforces **`delayMs === 0` and `durationMs === 0`** (`DELAYED_FOCUS_FEEDBACK` on violation; zero delay alone is insufficient if duration fades/obscures focus). |
| UI duration bands (e.g., 60–380ms) | **Contextual heuristic** | Tuned by visual direction and travel distance — **not** normative WCAG limits. |
| Asymmetric enter/exit curves (`EVID-SYS-006`) | **Evidence heuristic** | `linear` remains valid for progress indicators, opacity, and color fades. |
| CSS Easing Level 1 `cubic-bezier(x1,y1,x2,y2)` | **W3C CSS spec** | `x1, x2 ∈ [0, 1]`; `y1, y2` **unbounded** (overshoot allowed when context-safe and not excluded). |
| CSS Easing Level 2 `linear(...)` spring approx | **CSS approximation** | Flagged `isSpringApproximation: true, dtcgCompatible: false` — never exact physics simulation. |

## 2. Core Invariants

1. **Zero-motion enforcement with zero escape hatch:** Explicit motion prohibition (via clause- and double-negation-aware `detectZeroMotionIntent()`) forces `userPreferenceMode: 'prohibited'`, `contextualCharacter: 'static-only'`, `zeroMotionEnforced: true`, every duration and delay `0ms`, every `reducedMotionAlternative.strategy: 'instant'` with empty `properties: []`, zero overshoot or `spring-linear-approx` easings, and no scroll/parallax/bounce/autoplay/infinite triggers (`MOTION_RESTRICTION_BYPASSED`).
2. **8 duration roles & 13 interaction transitions:** `instant`, `micro`, `hover-press`, `state-change`, `expand-collapse`, `overlay-dialog`, `navigation`, `entrance-exit`; transitions covering `button-hover`, `button-press`, `focus-feedback`, `selection-change`, `tabs`, `accordion`, `dropdown`, `dialog`, `drawer`, `tooltip`, `notification`, `loading-completion`, `navigation`.
3. **No blanket `transition: all` & no false compositor claims:** Every rule enumerates targeted properties (`BLANKET_TRANSITION_ALL`). Paint-only color shifts and discrete `grid-template-rows` disclosures honestly declare `compositorFriendly: false`.
4. **Nuanced reduced-motion (no blanket `0.01ms` kill switch):** Each interaction specifies its own strategy (`instant`, `opacity-only`, `remove-movement`, `static-indicator-with-status`) with `preservesInformation: true`.
5. **Cross-phase provenance & combined graph precedence:** Validates optional `TypographySystem`, `ColorSystem`, and `LayoutSystem` via `shared/upstream-verify.ts`. Use `mergeAndVerifyDesignSystemTokens()` when assembling Contracts 38–42 (`C39–C42` supersede overlapping `C38` representative seed paths such as `motion.easing.enter`).
6. **DTCG 2025.10 export boundary:** Standard `duration` (`{ value, unit: 'ms' | 's' }`), `cubicBezier` (`[x1, y1, x2, y2]`), and `transition` (`{ duration, delay, timingFunction }`) objects emit at the root (**Community Group report**, not a W3C Recommendation). `steps()` and `linear(...)` spring approximations live exclusively in `$extensions['dev.uiforge']`; downstream compilers MUST emit those CSS expressions rather than falling back silently to `linear` or an unrelated `cubic-bezier`.

## 3. Limitations

- Static motion tokens cannot prove 60fps performance, live SC 2.2.2 pause controls, SC 2.3.1/2.3.2 flash rates, or SC 1.4.13 tooltip hover/dismiss behavior without a real browser/video analyzer.
- `motionHash` is SHA-256 tamper-evidence only, not cryptographic authentication.
- Keyframe/CSS generation and true spring physics simulation are deferred.
