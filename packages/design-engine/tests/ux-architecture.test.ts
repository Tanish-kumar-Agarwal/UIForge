import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  ComponentDescriptorSchema,
  ComponentVerificationReportSchema,
  UxArchitectureSchema,
  VerificationGateIdSchema,
} from '@uiforge/contracts';
import {
  ALL_UX_INTERACTION_STATES,
  UxArchitectureEngine,
  analyzeDesignContext,
  canonicalUxJson,
  generateUxArchitecture,
  renderUxArchitectureReport,
  selectDirectionAndRecordDecision,
  validateInteractionStateSnapshot,
  validateInteractionTransition,
  validateJourneyGraph,
  verifyUxArchitectureIntegrity,
} from '../src/index.js';
import { BENCHMARK_CASES, TWENTY_FOUR_SCENARIOS, makeSpec } from './fixtures/ux-benchmark-cases.js';

const engine = new UxArchitectureEngine();

describe('Phase 11.1 — Intelligent UX Architecture Engine (Contract 51)', () => {
  it('executes all 24 real-world scenarios (S01–S24) with contextual differentiation & valid Contract 51 output', () => {
    const byId = new Map<string, ReturnType<typeof generateUxArchitecture>>();
    for (const sc of TWENTY_FOUR_SCENARIOS) {
      const arch = engine.generate(sc.input);
      expect(UxArchitectureSchema.parse(arch).architectureId).toBe(arch.architectureId);
      expect(engine.verifyIntegrity(arch).valid).toBe(true);
      expect(Object.keys(arch.targetCoverage)).toHaveLength(14);
      expect(arch.contextSummary.posture, sc.id).toBe(sc.expectedPosture);
      if (sc.expectedIaModel) {
        expect(arch.informationArchitecture.selectedModel, sc.id).toBe(sc.expectedIaModel);
      }
      expect(Object.isFrozen(arch)).toBe(true);
      byId.set(sc.id, arch);
    }

    // S01 (fintech treasury) vs S02 (fintech marketing) must differ sharply!
    const s01 = byId.get('S01')!;
    const s02 = byId.get('S02')!;
    expect(s01.contextSummary.posture).not.toBe(s02.contextSummary.posture);
    expect(s01.informationArchitecture.selectedModel).not.toBe(
      s02.informationArchitecture.selectedModel,
    );
    expect(s01.navigation.selectedPatterns).toContain('SIDEBAR_TWO_TIER');
    expect(s02.navigation.selectedPatterns).not.toContain('SIDEBAR_TWO_TIER');
    expect(s01.filtering.applyMode).toBe('EXPLICIT_APPLY');
    expect(s01.search.applicable).toBe(true);
    expect(s02.search.applicable).toBe(false);

    // S09 gloved industrial mobile operator gets coarse touch + 44px guidance + intermittent resume
    const s09 = byId.get('S09')!;
    expect(s09.accessibilityPolicies.some((p) => p.id === 'EVID-SYS-003')).toBe(true);
    expect(s09.contextSummary.connectivityProfile).toBe('INTERMITTENT');

    // S17 unknown cursor totals + page-local sorting honesty
    const s17 = byId.get('S17')!;
    expect(s17.pagination.strategy).toBe('CURSOR');
    expect(s17.pagination.totalCountKnown).toBe(false);
    expect(s17.sorting.scope).toBe('PAGE_LOCAL_ONLY');
    expect(s17.sorting.honestyDisclosure).toMatch(/DISPLAYED PAGE ONLY/i);

    // S18 brownfield route preservation
    const s18 = byId.get('S18')!;
    expect(s18.engagementMode).toBe('BROWNFIELD');
    expect(s18.contextSummary.preservedBrownfieldRoutes).toContain('/legacy/orders');
    expect(s18.navigation.items.some((i) => i.route === '/legacy/orders')).toBe(true);

    // S19 Arabic RTL
    const s19 = byId.get('S19')!;
    expect(s19.contextSummary.direction).toBe('rtl');
    expect(s19.navigation.localizationPolicy).toMatch(/logical properties/i);

    // S20 Zero-motion overrides animated skeletons/spinners
    const s20 = byId.get('S20')!;
    expect(s20.contextSummary.reducedMotionMode).toBe('ZERO_MOTION');
    expect(s20.loadingStates.every((l) => l.pattern === 'STATIC_REDUCED_MOTION')).toBe(true);

    // S22 Irreversible destructive requires modal + type-to-confirm
    const s22 = byId.get('S22')!;
    const destr = s22.confirmations.find((c) => c.kind === 'IRREVERSIBLE_CONFIRM');
    expect(destr).toBeTruthy();
    expect(destr?.requiresTypeToConfirm).toBe(true);

    // S23 Minimal specification reports honest uncertainty
    expect(byId.get('S23')!.outcome).toBe('INSUFFICIENT_EVIDENCE');
    // S24 Conflicting requirements trigger CLARIFICATION_REQUIRED
    expect(byId.get('S24')!.outcome).toBe('CLARIFICATION_REQUIRED');

    // Report rendering check
    const md = renderUxArchitectureReport(s01);
    expect(md).toContain('TreasuryOps');
    expect(md).toContain('tamper-evidence only');
  });

  it('passes 30 counterfactual pairs proving causal responsiveness & irrelevance invariance', () => {
    const baseSpec = (over: Parameters<typeof makeSpec>[0]) => makeSpec(over);

    // Helper returning [pairLabel, cond]
    const pairs: Array<[string, boolean]> = [
      // 1. Same domain (fintech): marketing vs operational
      [
        'fintech-marketing-vs-ops',
        generateUxArchitecture({
          specification: baseSpec({
            name: 'F',
            category: 'fintech',
            websiteType: 'marketing website',
            summary: 'Public product showcase',
          }),
        }).informationArchitecture.selectedModel !==
          generateUxArchitecture({
            specification: baseSpec({
              name: 'F',
              category: 'fintech',
              websiteType: 'treasury dashboard',
              summary: 'Operations alerts',
            }),
          }).informationArchitecture.selectedModel,
      ],
      // 2. Desktop vs mobile
      [
        'desktop-vs-mobile-filter',
        generateUxArchitecture({
          specification: baseSpec({
            name: 'C',
            category: 'ecommerce',
            websiteType: 'catalogue',
            summary: 'Shop',
          }),
          operatingHints: { deviceProfile: 'DESKTOP_FIRST' },
        }).filtering.mobileRepresentation !==
          generateUxArchitecture({
            specification: baseSpec({
              name: 'C',
              category: 'ecommerce',
              websiteType: 'catalogue',
              summary: 'Shop',
            }),
            operatingHints: { deviceProfile: 'MOBILE_FIRST' },
          }).filtering.mobileRepresentation,
      ],
      // 3. Novice vs expert (command palette)
      [
        'novice-vs-expert-cmd-palette',
        (() => {
          const pages = ['A', 'B', 'C', 'D', 'E'].map((n) => ({
            name: n,
            route: `/${n.toLowerCase()}`,
            purpose: `View ${n}`,
          }));
          const nov = generateUxArchitecture({
            specification: baseSpec({
              name: 'O',
              category: 'ops',
              websiteType: 'dashboard',
              summary: 'Ops',
              pages,
            }),
            explicitFlags: { expertiseLevel: 'NOVICE' },
          });
          const exp = generateUxArchitecture({
            specification: baseSpec({
              name: 'O',
              category: 'ops',
              websiteType: 'dashboard',
              summary: 'Ops',
              pages,
            }),
            explicitFlags: { expertiseLevel: 'EXPERT' },
          });
          return (
            !nov.navigation.selectedPatterns.includes('COMMAND_PALETTE') &&
            exp.navigation.selectedPatterns.includes('COMMAND_PALETTE')
          );
        })(),
      ],
      // 4. Low-risk vs irreversible action
      [
        'low-risk-vs-irreversible',
        generateUxArchitecture({
          specification: baseSpec({
            name: 'X',
            category: 'tools',
            websiteType: 'settings',
            summary: 'Edit theme',
          }),
          explicitFlags: { dataCollectionRisk: 'LOW' },
        }).confirmations.some((c) => c.requiresTypeToConfirm) === false &&
          generateUxArchitecture({
            specification: baseSpec({
              name: 'X',
              category: 'tools',
              websiteType: 'admin',
              summary: 'Delete production cluster',
            }),
            explicitFlags: { requiresDestructiveActions: true, dataCollectionRisk: 'CRITICAL' },
          }).confirmations.some((c) => c.requiresTypeToConfirm) === true,
      ],
      // 5. Finite totals vs unknown cursor totals
      [
        'finite-vs-unknown-totals',
        generateUxArchitecture({
          specification: baseSpec({
            name: 'L',
            category: 'ops',
            websiteType: 'dashboard',
            summary: 'Table',
          }),
          backendCapabilities: { pagination: { supported: true, totalCountKnown: true } },
        }).pagination.strategy === 'NUMBERED' &&
          generateUxArchitecture({
            specification: baseSpec({
              name: 'L',
              category: 'ops',
              websiteType: 'dashboard',
              summary: 'Table',
            }),
            backendCapabilities: {
              pagination: { supported: true, totalCountKnown: false, cursorBased: true },
            },
          }).pagination.strategy === 'CURSOR',
      ],
      // 6. Local vs global search shortcut
      [
        'local-vs-global-search',
        generateUxArchitecture({
          specification: baseSpec({
            name: 'S',
            category: 'app',
            websiteType: 'catalogue',
            summary: 'Find',
          }),
          backendCapabilities: { search: { supported: true, scopes: ['LOCAL'] } },
        }).search.keyboardShortcutHint === undefined &&
          Boolean(
            generateUxArchitecture({
              specification: baseSpec({
                name: 'S',
                category: 'app',
                websiteType: 'catalogue',
                summary: 'Find',
              }),
              backendCapabilities: { search: { supported: true, scopes: ['GLOBAL'] } },
            }).search.keyboardShortcutHint,
          ),
      ],
      // 7. Instant vs expensive filter applyMode
      [
        'live-vs-expensive-filter',
        generateUxArchitecture({
          specification: baseSpec({
            name: 'F',
            category: 'ops',
            websiteType: 'dashboard',
            summary: 'Filter',
          }),
          backendCapabilities: { filtering: { supported: true, expensiveQuery: false } },
        }).filtering.applyMode === 'LIVE' &&
          generateUxArchitecture({
            specification: baseSpec({
              name: 'F',
              category: 'ops',
              websiteType: 'dashboard',
              summary: 'Filter',
            }),
            backendCapabilities: { filtering: { supported: true, expensiveQuery: true } },
          }).filtering.applyMode === 'EXPLICIT_APPLY',
      ],
      // 8. Reversible undo vs non-undo minor action
      [
        'undo-vs-ack',
        generateUxArchitecture({
          specification: baseSpec({
            name: 'U',
            category: 'app',
            websiteType: 'settings',
            summary: 'Edit',
          }),
          backendCapabilities: { supportsUndo: true },
        }).confirmations[0]?.kind === 'REVERSIBLE_UNDO' &&
          generateUxArchitecture({
            specification: baseSpec({
              name: 'U',
              category: 'app',
              websiteType: 'settings',
              summary: 'Edit',
            }),
            backendCapabilities: { supportsUndo: false },
          }).confirmations[0]?.kind === 'ACKNOWLEDGEMENT',
      ],
      // 9. Global server sort vs page-local sort
      [
        'global-vs-page-local-sort',
        generateUxArchitecture({
          specification: baseSpec({
            name: 'T',
            category: 'ops',
            websiteType: 'dashboard',
            summary: 'Sort',
          }),
          backendCapabilities: { sorting: { supported: true, scope: 'GLOBAL_SERVER' } },
        }).sorting.scope !==
          generateUxArchitecture({
            specification: baseSpec({
              name: 'T',
              category: 'ops',
              websiteType: 'dashboard',
              summary: 'Sort',
            }),
            backendCapabilities: { sorting: { supported: true, scope: 'PAGE_LOCAL_ONLY' } },
          }).sorting.scope,
      ],
      // 10. Greenfield vs brownfield
      [
        'greenfield-vs-brownfield',
        generateUxArchitecture({
          specification: baseSpec({
            name: 'B',
            category: 'ops',
            websiteType: 'dashboard',
            summary: 'App',
          }),
        }).engagementMode === 'GREENFIELD' &&
          generateUxArchitecture({
            specification: baseSpec({
              name: 'B',
              category: 'ops',
              websiteType: 'dashboard',
              summary: 'App',
              mode: 'BROWNFIELD',
            }),
            explicitFlags: { preserveBrownfieldRoutes: ['/old'] },
          }).engagementMode === 'BROWNFIELD',
      ],
      // 11. Standard motion vs zero motion
      [
        'standard-vs-zero-motion',
        generateUxArchitecture({
          specification: baseSpec({
            name: 'M',
            category: 'docs',
            websiteType: 'documentation',
            summary: 'Docs',
          }),
        }).loadingStates[0]?.pattern === 'SKELETON' &&
          generateUxArchitecture({
            specification: baseSpec({
              name: 'M',
              category: 'docs',
              websiteType: 'documentation',
              summary: 'Docs',
            }),
            operatingHints: { zeroMotionRequired: true },
          }).loadingStates[0]?.pattern === 'STATIC_REDUCED_MOTION',
      ],
      // 12. LTR vs RTL
      [
        'ltr-vs-rtl',
        generateUxArchitecture({
          specification: baseSpec({
            name: 'R',
            category: 'shop',
            websiteType: 'catalogue',
            summary: 'Shop',
          }),
          operatingHints: { direction: 'ltr' },
        }).contextSummary.direction === 'ltr' &&
          generateUxArchitecture({
            specification: baseSpec({
              name: 'R',
              category: 'shop',
              websiteType: 'catalogue',
              summary: 'Shop',
            }),
            operatingHints: { direction: 'rtl' },
          }).contextSummary.direction === 'rtl',
      ],
      // 13. Reliable vs intermittent connectivity
      [
        'reliable-vs-intermittent',
        generateUxArchitecture({
          specification: baseSpec({
            name: 'N',
            category: 'field',
            websiteType: 'intake',
            summary: 'Report',
          }),
          operatingHints: { connectivityProfile: 'RELIABLE' },
        }).contextSummary.connectivityProfile !==
          generateUxArchitecture({
            specification: baseSpec({
              name: 'N',
              category: 'field',
              websiteType: 'intake',
              summary: 'Report',
            }),
            operatingHints: { connectivityProfile: 'INTERMITTENT' },
          }).contextSummary.connectivityProfile,
      ],
      // 14. Available vs unavailable required component
      [
        'available-vs-unavailable-component',
        generateUxArchitecture({
          specification: baseSpec({
            name: 'K',
            category: 'app',
            websiteType: 'dashboard',
            summary: 'Ops',
          }),
        }).outcome !== 'BLOCKED' &&
          generateUxArchitecture({
            specification: baseSpec({
              name: 'K',
              category: 'app',
              websiteType: 'dashboard',
              summary: 'Ops',
            }),
            explicitFlags: { requiredComponentIds: ['CMP-MISSING-999'] },
          }).outcome === 'BLOCKED',
      ],
      // 15. Confirmed vs unresolved permissions
      [
        'confirmed-vs-unresolved-perms',
        generateUxArchitecture({
          specification: baseSpec({
            name: 'P',
            category: 'ent',
            websiteType: 'admin console',
            summary: 'Admin',
            pages: [
              { name: 'Users', route: '/users', purpose: 'Users' },
              { name: 'Roles', route: '/roles', purpose: 'Roles' },
            ],
            journeys: [{ name: 'Manage', steps: ['Open', 'Save'], outcome: 'Saved' }],
          }),
          backendCapabilities: {
            supportsAuthAndPermissions: true,
            search: { supported: true },
            sorting: { supported: true, scope: 'GLOBAL_SERVER' },
          },
        }).outcome === 'PASS' &&
          generateUxArchitecture({
            specification: baseSpec({
              name: 'P',
              category: 'ent',
              websiteType: 'admin console',
              summary: 'Admin',
            }),
            explicitFlags: { unresolvedPermissions: true },
          }).outcome === 'CLARIFICATION_REQUIRED',
      ],
      // 16. Irrelevant wording invariance (same posture, IA, nav, patterns!)
      [
        'irrelevant-wording-invariance',
        (() => {
          const a = generateUxArchitecture({
            specification: baseSpec({
              name: 'Inv',
              category: 'docs',
              websiteType: 'technical documentation',
              summary: 'Clear SDK guides and API docs.',
            }),
          });
          const b = generateUxArchitecture({
            specification: baseSpec({
              name: 'Inv',
              category: 'docs',
              websiteType: 'technical documentation',
              summary: 'Comprehensive guides and API documentation.',
            }),
          });
          return (
            a.contextSummary.posture === b.contextSummary.posture &&
            a.informationArchitecture.selectedModel === b.informationArchitecture.selectedModel &&
            a.navigation.selectedPatterns.join(',') === b.navigation.selectedPatterns.join(',')
          );
        })(),
      ],
      // 17. Search allowed vs prohibited
      [
        'search-allowed-vs-prohibited',
        generateUxArchitecture({
          specification: baseSpec({
            name: 'Q',
            category: 'docs',
            websiteType: 'documentation',
            summary: 'Docs',
          }),
        }).search.applicable === true &&
          generateUxArchitecture({
            specification: baseSpec({
              name: 'Q',
              category: 'docs',
              websiteType: 'documentation',
              summary: 'Docs',
              exclusions: ['No search'],
            }),
          }).search.applicable === false,
      ],
      // 18. Unknown progress vs known progress
      [
        'unknown-vs-known-progress',
        generateUxArchitecture({
          specification: baseSpec({
            name: 'P',
            category: 'ops',
            websiteType: 'dashboard',
            summary: 'Upload',
          }),
        }).loadingStates.find((l) => l.scenario === 'KNOWN_PROGRESS')?.pattern === 'SPINNER' &&
          generateUxArchitecture({
            specification: baseSpec({
              name: 'P',
              category: 'ops',
              websiteType: 'dashboard',
              summary: 'Upload',
            }),
            explicitFlags: { knownProgressAvailable: true },
          }).loadingStates.find((l) => l.scenario === 'KNOWN_PROGRESS')?.pattern ===
            'DETERMINATE_PROGRESS',
      ],
      // 19. Coarse touch vs fine mouse
      [
        'coarse-vs-fine-pointer',
        generateUxArchitecture({
          specification: baseSpec({
            name: 'T',
            category: 'app',
            websiteType: 'catalogue',
            summary: 'Shop',
          }),
          operatingHints: { pointerType: 'COARSE_TOUCH' },
        }).accessibilityPolicies.some((p) => p.id === 'EVID-SYS-003') &&
          !generateUxArchitecture({
            specification: baseSpec({
              name: 'T',
              category: 'app',
              websiteType: 'catalogue',
              summary: 'Shop',
            }),
            operatingHints: { pointerType: 'FINE_MOUSE' },
          }).accessibilityPolicies.some((p) => p.id === 'EVID-SYS-003'),
      ],
      // 20. Low vs high latency search submission mode
      [
        'fast-vs-slow-search-debounce',
        generateUxArchitecture({
          specification: baseSpec({
            name: 'S',
            category: 'shop',
            websiteType: 'catalogue',
            summary: 'Shop',
          }),
          backendCapabilities: { search: { supported: true, estimatedLatencyMs: 100 } },
        }).search.submissionMode === 'DEBOUNCED_LIVE' &&
          generateUxArchitecture({
            specification: baseSpec({
              name: 'S',
              category: 'shop',
              websiteType: 'catalogue',
              summary: 'Shop',
            }),
            backendCapabilities: { search: { supported: true, estimatedLatencyMs: 1200 } },
          }).search.submissionMode === 'EXPLICIT_SUBMIT',
      ],
      // 21. Modals allowed vs prohibited
      [
        'modals-allowed-vs-prohibited',
        generateUxArchitecture({
          specification: baseSpec({
            name: 'D',
            category: 'admin',
            websiteType: 'admin console',
            summary: 'Delete',
          }),
          explicitFlags: { requiresDestructiveActions: true, dataCollectionRisk: 'CRITICAL' },
        }).confirmations.some((c) => c.requiresModal) &&
          !generateUxArchitecture({
            specification: baseSpec({
              name: 'D',
              category: 'admin',
              websiteType: 'admin console',
              summary: 'Delete',
              exclusions: ['No modals'],
            }),
            explicitFlags: { requiresDestructiveActions: true, dataCollectionRisk: 'CRITICAL' },
          }).confirmations.some((c) => c.requiresModal),
      ],
      // 22. Server counts vs unavailable counts
      [
        'precise-counts-honesty',
        generateUxArchitecture({
          specification: baseSpec({
            name: 'C',
            category: 'ops',
            websiteType: 'dashboard',
            summary: 'Filter',
          }),
          backendCapabilities: { filtering: { supported: true, preciseCountsAvailable: true } },
        }).filtering.preciseCountsAvailable === true &&
          generateUxArchitecture({
            specification: baseSpec({
              name: 'C',
              category: 'ops',
              websiteType: 'dashboard',
              summary: 'Filter',
            }),
            backendCapabilities: { filtering: { supported: true, preciseCountsAvailable: false } },
          }).filtering.preciseCountsAvailable === false,
      ],
      // 23. Editorial vs documentation IA model
      [
        'editorial-vs-docs-ia',
        generateUxArchitecture({
          specification: baseSpec({
            name: 'E',
            category: 'media',
            websiteType: 'editorial publication',
            summary: 'Essays',
          }),
        }).informationArchitecture.selectedModel !==
          generateUxArchitecture({
            specification: baseSpec({
              name: 'D',
              category: 'dev',
              websiteType: 'technical documentation',
              summary: 'Guides',
            }),
          }).informationArchitecture.selectedModel,
      ],
      // 24. Idempotent vs non-idempotent auto-retry
      [
        'idempotent-vs-non-idempotent-retry',
        generateUxArchitecture({
          specification: baseSpec({
            name: 'I',
            category: 'media',
            websiteType: 'catalogue',
            summary: 'Browse',
          }),
          backendCapabilities: { isIdempotentSubmit: true },
        }).errorStates.find((e) => e.kind === 'NETWORK')?.autoRetryAllowed === true &&
          generateUxArchitecture({
            specification: baseSpec({
              name: 'I',
              category: 'fintech',
              websiteType: 'checkout',
              summary: 'Pay',
            }),
            backendCapabilities: { isIdempotentSubmit: false },
          }).errorStates.find((e) => e.kind === 'NETWORK')?.autoRetryAllowed === false,
      ],
      // 25. Async job vs synchronous confirmation set
      [
        'async-vs-sync-confirm',
        !generateUxArchitecture({
          specification: baseSpec({
            name: 'A',
            category: 'media',
            websiteType: 'editorial',
            summary: 'Read',
          }),
        }).confirmations.some((c) => c.kind === 'DELAYED_PENDING') &&
          generateUxArchitecture({
            specification: baseSpec({
              name: 'A',
              category: 'ops',
              websiteType: 'dashboard',
              summary: 'Export',
            }),
            backendCapabilities: { supportsBackgroundJobs: true },
          }).confirmations.some((c) => c.kind === 'DELAYED_PENDING'),
      ],
      // 26. Low bandwidth forces explicit filter apply
      [
        'low-bandwidth-explicit-filter',
        generateUxArchitecture({
          specification: baseSpec({
            name: 'W',
            category: 'ops',
            websiteType: 'dashboard',
            summary: 'Data',
          }),
          operatingHints: { lowBandwidth: true },
        }).filtering.applyMode === 'EXPLICIT_APPLY',
      ],
      // 27. Multi-step vs single-step form
      [
        'single-vs-multistep-form',
        generateUxArchitecture({
          specification: baseSpec({
            name: 'M',
            category: 'app',
            websiteType: 'settings',
            summary: 'Settings form',
          }),
        }).forms[0]?.isMultiStep === false &&
          generateUxArchitecture({
            specification: baseSpec({
              name: 'M',
              category: 'gov',
              websiteType: 'multi-step application form',
              summary: 'Apply',
            }),
            explicitFlags: { requiresMultiStepApplication: true },
          }).forms[0]?.isMultiStep === true,
      ],
      // 28. Unfiltered no-search backend status UNVERIFIED vs CONFIRMED
      [
        'backend-search-unverified-vs-confirmed',
        generateUxArchitecture({
          specification: baseSpec({
            name: 'Q',
            category: 'docs',
            websiteType: 'documentation',
            summary: 'Docs',
          }),
        }).search.backendStatus === 'UNVERIFIED' &&
          generateUxArchitecture({
            specification: baseSpec({
              name: 'Q',
              category: 'docs',
              websiteType: 'documentation',
              summary: 'Docs',
            }),
            backendCapabilities: { search: { supported: true } },
          }).search.backendStatus === 'CONFIRMED',
      ],
      // 29. Filtering excluded vs enabled
      [
        'filtering-excluded-vs-enabled',
        generateUxArchitecture({
          specification: baseSpec({
            name: 'F',
            category: 'ops',
            websiteType: 'dashboard',
            summary: 'Ops',
          }),
        }).filtering.applicable === true &&
          generateUxArchitecture({
            specification: baseSpec({
              name: 'F',
              category: 'ops',
              websiteType: 'dashboard',
              summary: 'Ops',
              exclusions: ['No filtering'],
            }),
          }).filtering.applicable === false,
      ],
      // 30. Determinism across identical runs (same ID & hash!)
      [
        'determinism-identical-hash',
        (() => {
          const inp = {
            specification: baseSpec({
              name: 'Det',
              category: 'ops',
              websiteType: 'dashboard',
              summary: 'Stable',
            }),
          };
          const r1 = generateUxArchitecture({ ...inp, generatedAt: '2026-01-01T00:00:00.000Z' });
          const r2 = generateUxArchitecture({ ...inp, generatedAt: '2027-01-01T00:00:00.000Z' });
          return (
            r1.architectureId === r2.architectureId && r1.architectureHash === r2.architectureHash
          );
        })(),
      ],
    ];

    expect(pairs).toHaveLength(30);
    for (const [label, ok] of pairs) {
      expect(ok, `Counterfactual pair failed: ${label}`).toBe(true);
    }
  });

  it('evaluates 105 labelled benchmark cases (75 dev + 30 held-out) with exact denominators & zero hard-invariant violations', () => {
    let passed = 0;
    let hardViolations = 0;
    const failures: string[] = [];
    const devTotal = BENCHMARK_CASES.filter((c) => c.split === 'dev').length;
    const heldOutTotal = BENCHMARK_CASES.filter((c) => c.split === 'heldOut').length;

    const start = performance.now();
    for (const c of BENCHMARK_CASES) {
      const arch = generateUxArchitecture(c.input);
      const hv = arch.evaluation.hardConstraints.filter((h) => !h.passed).length;
      hardViolations += hv;
      const ok =
        arch.contextSummary.posture === c.expectedPosture &&
        c.expectedOutcomeOneOf.includes(arch.outcome) &&
        (c.expectSearch === undefined || arch.search.applicable === c.expectSearch) &&
        (c.expectForms === undefined || arch.forms.length > 0 === c.expectForms) &&
        (!c.expectZeroMotion ||
          arch.loadingStates.every((l) => l.pattern === 'STATIC_REDUCED_MOTION')) &&
        (!c.expectDestructiveConfirm ||
          arch.confirmations.some((x) => x.kind === 'IRREVERSIBLE_CONFIRM'));
      if (ok && hv === 0) passed++;
      else
        failures.push(
          `${c.id}(${c.name}): posture=${arch.contextSummary.posture} outcome=${arch.outcome} hv=${hv}`,
        );
    }
    const elapsedMs = Math.round((performance.now() - start) * 100) / 100;
    console.info(
      `[UX-BENCHMARK] ${JSON.stringify({ total: BENCHMARK_CASES.length, devTotal, heldOutTotal, passed, hardViolations, elapsedMs, avgMsPerCase: Math.round((elapsedMs / BENCHMARK_CASES.length) * 100) / 100, failures })}`,
    );
    expect(devTotal).toBeGreaterThanOrEqual(70);
    expect(heldOutTotal).toBeGreaterThanOrEqual(30);
    expect(hardViolations).toBe(0);
    expect(failures).toHaveLength(0);
  });

  it('passes 25+ adversarial state-transition, graph, form, security, dark-pattern, and cross-phase integrity checks', () => {
    // 1. Unified 14-state machine transitions & forbidden simultaneous pairs
    expect(ALL_UX_INTERACTION_STATES).toHaveLength(14);
    expect(
      validateInteractionTransition('LOADING', 'READY', { requestToken: 2, activeToken: 2 })
        .allowed,
    ).toBe(true);
    expect(
      validateInteractionTransition('LOADING', 'READY', { requestToken: 1, activeToken: 2 })
        .allowed,
    ).toBe(false);
    expect(
      validateInteractionTransition('ERROR', 'PENDING', { isNonIdempotentAutoRetry: true }),
    ).toMatchObject({ allowed: false, reason: expect.stringMatching(/non-idempotent/i) });
    expect(validateInteractionTransition('INVALID', 'SUCCESS').allowed).toBe(false);
    expect(validateInteractionTransition('INITIAL', 'SUBMITTED' as never).allowed).toBe(false);
    expect(validateInteractionStateSnapshot(['SUCCESS', 'LOADING']).valid).toBe(false);
    expect(validateInteractionStateSnapshot(['SUCCESS', 'ERROR']).valid).toBe(false);
    expect(validateInteractionStateSnapshot(['EMPTY', 'ERROR']).valid).toBe(false);
    expect(validateInteractionStateSnapshot(['INVALID', 'PENDING']).valid).toBe(false);
    expect(validateInteractionStateSnapshot(['UNAVAILABLE', 'EDITING']).valid).toBe(false);
    expect(validateInteractionStateSnapshot(['READY', 'STALE']).valid).toBe(true);

    // 2. Orphaned page, duplicate route, circular IA parentId
    const badIaSpec = makeSpec({
      name: 'BadIA',
      category: 'ops',
      websiteType: 'dashboard',
      summary: 'IA',
    });
    const badIa = generateUxArchitecture({
      specification: badIaSpec,
      explicitFlags: {
        overrideDestinations: [
          {
            id: 'A',
            title: 'A',
            route: '/dup',
            groupId: 'g',
            parentId: 'B',
            tier: 'PRIMARY',
            contentClassification: 'CORE_TASK',
            depth: 0,
            required: true,
            ownerArea: 'Ops',
            progressiveDisclosurePriority: 1,
            crossLinks: [],
            factStatus: 'CONFIRMED',
          },
          {
            id: 'B',
            title: 'B',
            route: '/dup',
            groupId: 'g',
            parentId: 'A',
            tier: 'SECONDARY',
            contentClassification: 'CORE_TASK',
            depth: 1,
            required: true,
            ownerArea: 'Ops',
            progressiveDisclosurePriority: 2,
            crossLinks: [],
            factStatus: 'CONFIRMED',
          },
          {
            id: 'ORPH',
            title: 'Orphan',
            route: '/orphan',
            groupId: 'g',
            tier: 'SECONDARY',
            contentClassification: 'CORE_TASK',
            depth: 1,
            required: true,
            ownerArea: 'Ops',
            progressiveDisclosurePriority: 2,
            crossLinks: [],
            factStatus: 'CONFIRMED',
          },
        ],
      },
    });
    expect(badIa.outcome).toBe('BLOCKED');
    expect(badIa.informationArchitecture.issues.some((i) => i.code === 'IA-DUPLICATE-ROUTE')).toBe(
      true,
    );
    expect(
      badIa.informationArchitecture.issues.some((i) => i.code === 'IA-CIRCULAR-HIERARCHY'),
    ).toBe(true);
    expect(
      badIa.informationArchitecture.issues.some((i) => i.code === 'IA-ORPHANED-REQUIRED-PAGE'),
    ).toBe(true);

    // 3. Journey validation: unreachable completion, dead end, unbounded loop, intentional cycle allowed, missing destructive confirm
    const badJourney = validateJourneyGraph(
      [
        {
          stepId: 'E',
          label: 'Start',
          kind: 'ENTRY',
          requiredInformation: [],
          actor: 'USER',
          reversible: true,
          riskLevel: 'LOW',
          factStatus: 'CONFIRMED',
          requirementIds: [],
        },
        {
          stepId: 'L1',
          label: 'Loop',
          kind: 'INPUT',
          requiredInformation: [],
          actor: 'USER',
          reversible: true,
          riskLevel: 'LOW',
          factStatus: 'CONFIRMED',
          requirementIds: [],
        },
        {
          stepId: 'DEL',
          label: 'Delete DB',
          kind: 'SYSTEM_EFFECT',
          requiredInformation: [],
          actor: 'SYSTEM',
          reversible: false,
          riskLevel: 'CRITICAL',
          factStatus: 'CONFIRMED',
          requirementIds: [],
        },
        {
          stepId: 'DONE',
          label: 'Done',
          kind: 'COMPLETION',
          requiredInformation: [],
          actor: 'SYSTEM',
          reversible: true,
          riskLevel: 'LOW',
          factStatus: 'CONFIRMED',
          requirementIds: [],
        },
      ],
      [
        {
          fromStepId: 'E',
          toStepId: 'L1',
          trigger: 'go',
          kind: 'PRIMARY',
          isIntentionalCycle: false,
        },
        {
          fromStepId: 'L1',
          toStepId: 'L1',
          trigger: 'spin',
          kind: 'PRIMARY',
          isIntentionalCycle: false,
        },
        {
          fromStepId: 'L1',
          toStepId: 'DEL',
          trigger: 'nuke',
          kind: 'PRIMARY',
          isIntentionalCycle: false,
        },
      ],
      'J-BAD',
    );
    expect(badJourney.completionReachable).toBe(false);
    expect(badJourney.issues.some((i) => i.code === 'JRN-UNREACHABLE-COMPLETION')).toBe(true);
    expect(badJourney.issues.some((i) => i.code === 'JRN-UNBOUNDED-LOOP')).toBe(true);
    expect(badJourney.issues.some((i) => i.code === 'JRN-MISSING-DESTRUCTIVE-CONFIRM')).toBe(true);
    expect(badJourney.issues.some((i) => i.code === 'JRN-DEAD-END')).toBe(true);

    const legitCycle = validateJourneyGraph(
      [
        {
          stepId: 'E',
          label: 'Start',
          kind: 'ENTRY',
          requiredInformation: [],
          actor: 'USER',
          reversible: true,
          riskLevel: 'LOW',
          factStatus: 'CONFIRMED',
          requirementIds: [],
        },
        {
          stepId: 'EDIT',
          label: 'Edit',
          kind: 'INPUT',
          requiredInformation: [],
          actor: 'USER',
          reversible: true,
          riskLevel: 'LOW',
          factStatus: 'CONFIRMED',
          requirementIds: [],
        },
        {
          stepId: 'DONE',
          label: 'Done',
          kind: 'COMPLETION',
          requiredInformation: [],
          actor: 'SYSTEM',
          reversible: true,
          riskLevel: 'LOW',
          factStatus: 'CONFIRMED',
          requirementIds: [],
        },
      ],
      [
        {
          fromStepId: 'E',
          toStepId: 'EDIT',
          trigger: 'start',
          kind: 'PRIMARY',
          isIntentionalCycle: false,
        },
        {
          fromStepId: 'EDIT',
          toStepId: 'EDIT',
          trigger: 'refine',
          kind: 'ITERATIVE_CYCLE',
          isIntentionalCycle: true,
        },
        {
          fromStepId: 'EDIT',
          toStepId: 'DONE',
          trigger: 'finish',
          kind: 'PRIMARY',
          isIntentionalCycle: false,
        },
      ],
      'J-CYCLE',
    );
    expect(legitCycle.completionReachable).toBe(true);
    expect(legitCycle.issues).toHaveLength(0);

    // 4. Hidden required field & placeholder-only label blocked
    const badForm = generateUxArchitecture({
      specification: badIaSpec,
      explicitFlags: {
        overrideForms: [
          {
            formId: 'F-BAD',
            title: 'Broken form',
            pattern: 'DATA_ENTRY',
            fields: [
              {
                fieldId: 'hiddenReq',
                label: 'Hidden',
                purpose: 'Trap',
                required: true,
                hiddenWhenInactive: true,
                inputType: 'text',
              },
              {
                fieldId: 'noLabel',
                label: 'Placeholder only',
                purpose: 'Email',
                required: false,
                inputType: 'email',
                placeholderOnly: true,
              },
            ],
            hasServerSideValidation: false,
          },
        ],
      },
    });
    expect(badForm.outcome).toBe('BLOCKED');
    expect(badForm.forms[0]?.issues.some((i) => i.code === 'FRM-HIDDEN-REQUIRED-FIELD')).toBe(true);
    expect(badForm.forms[0]?.issues.some((i) => i.code === 'FRM-MISSING-VISIBLE-LABEL')).toBe(true);

    // 5. Dark pattern flagged -> BLOCKED (non-compensable!)
    const darkArch = generateUxArchitecture({
      specification: badIaSpec,
      explicitFlags: {
        hasDarkPatternSignals: [
          { patternId: 'DP-01', detail: 'Cancellation link hidden in legal footer.' },
        ],
      },
    });
    expect(darkArch.outcome).toBe('BLOCKED');
    expect(
      darkArch.evaluation.hardConstraints.find((c) => c.constraintId === 'UXH-NO-DARK-PATTERNS')
        ?.passed,
    ).toBe(false);

    // 6. Tampered hash rejected by verifyUxArchitectureIntegrity
    const good = generateUxArchitecture({ specification: badIaSpec });
    expect(verifyUxArchitectureIntegrity({ ...good, productName: 'EvilTamper' })).toMatchObject({
      valid: false,
      reason: expect.stringMatching(/content hash mismatch/i),
    });

    // 7. Prototype pollution rejected
    const polluted = JSON.parse('{"__proto__":{"polluted":true}}') as Record<string, unknown>;
    expect(() =>
      generateUxArchitecture({
        specification: badIaSpec,
        explicitFlags: polluted as never,
      }),
    ).toThrow(/prototype-pollution/i);

    // 8. Deliberate enterprise page graph bound (250) allows 65-page apps, blocks 251 pages
    const enterprise65 = Array.from({ length: 65 }, (_, i) => ({
      name: `P${i}`,
      route: `/p${i}`,
      purpose: 'Operational module',
    }));
    expect(
      generateUxArchitecture({
        specification: makeSpec({
          name: 'Ent65',
          category: 'ops',
          websiteType: 'dashboard',
          summary: 'Enterprise modules',
          pages: enterprise65,
        }),
      }).informationArchitecture.destinations,
    ).toHaveLength(65);
    const tooManyPages = Array.from({ length: 251 }, (_, i) => ({
      name: `P${i}`,
      route: `/p${i}`,
      purpose: 'Excess',
    }));
    expect(() =>
      generateUxArchitecture({
        specification: makeSpec({
          name: 'Big',
          category: 'ops',
          websiteType: 'dashboard',
          summary: 'Too big',
          pages: tooManyPages,
        }),
      }),
    ).toThrow(/bound/i);
  });

  it('integrates Phase 08 DesignContext/DesignDecisionRecord & rejects stale or tampered upstream artifacts', async () => {
    const spec = makeSpec({
      name: 'OpsConsole',
      category: 'enterprise',
      websiteType: 'operations dashboard',
      summary: 'Operational monitoring console with strict typography and calm motion.',
      revision: 2,
      pages: [
        { name: 'Overview', route: '/', purpose: 'Health monitoring' },
        { name: 'Events', route: '/events', purpose: 'Log inspection' },
      ],
      journeys: [
        { name: 'Triage Alert', steps: ['Open alert', 'Inspect event'], outcome: 'Alert resolved' },
      ],
    });
    const phase08 = await selectDirectionAndRecordDecision(spec);
    const ux = generateUxArchitecture({
      specification: spec,
      designContext: phase08.context,
      designDecisionRecord: phase08.decision,
    });
    expect(ux.upstreamProvenance.ddrDecisionId).toBe(phase08.decision.decisionId);
    expect(ux.upstreamProvenance.selectedDirectionIds.length).toBeGreaterThanOrEqual(1);
    expect(
      ux.evaluation.hardConstraints.find((c) => c.constraintId === 'UXH-UPSTREAM-INTEGRITY')
        ?.passed,
    ).toBe(true);

    // Stale DesignContext (rev 1 vs spec rev 2) MUST be BLOCKED!
    const staleSpec = makeSpec({
      name: 'OpsConsole',
      category: 'enterprise',
      websiteType: 'operations dashboard',
      summary: 'v1',
      revision: 1,
    });
    const staleCtx = analyzeDesignContext(staleSpec);
    const blockedStale = generateUxArchitecture({
      specification: spec,
      designContext: staleCtx,
    });
    expect(blockedStale.outcome).toBe('BLOCKED');
    expect(
      blockedStale.evaluation.hardConstraints.find(
        (c) => c.constraintId === 'UXH-UPSTREAM-INTEGRITY',
      )?.passed,
    ).toBe(false);

    // Tampered DesignDecisionRecord MUST be BLOCKED!
    const blockedTampered = generateUxArchitecture({
      specification: spec,
      designDecisionRecord: { ...phase08.decision, selectedTitle: 'FORGED' },
    });
    expect(blockedTampered.outcome).toBe('BLOCKED');

    // Phase 10 Contract 45 & 50 DTO integration: conceptual descriptors !== verified implementations,
    // attribution ledger entries survive into UX architecture provenance.
    const sha = 'a'.repeat(64);
    const makeDesc = (id: 'CMP-INT-BUTTON' | 'CMP-DATA-TABLE', name: string) =>
      ComponentDescriptorSchema.parse({
        version: '1.0.0',
        id,
        name,
        description: `${name} descriptor for Phase 11.1 cross-phase boundary testing.`,
        primaryCategory: id === 'CMP-INT-BUTTON' ? 'interactive' : 'data-display',
        secondaryCategories: [],
        family: 'test-family',
        granularity: 'control',
        semanticPurpose: `Provides ${name.toLowerCase()} capability.`,
        problemAddressed: `Addresses ${name.toLowerCase()} interaction.`,
        searchTerms: [name.toLowerCase()],
        aliases: [],
        capabilities: ['keyboard-activation'],
        suitableContexts: ['Operational consoles'],
        discouragedContexts: [
          id === 'CMP-INT-BUTTON'
            ? 'Pure navigation links to distinct URLs'
            : 'Single-datum narrative paragraphs',
        ],
        misuseWarnings: ['Verify runtime accessibility before production adoption.'],
        compatibleVisualDirections: ['VDIR-SWISS'],
        directionAdaptationNotes: 'Token-driven styling.',
        contentSlots: [
          {
            name: 'label',
            description: 'Accessible label slot.',
            required: true,
            acceptedContent: 'Short text',
          },
        ],
        variants: [{ id: 'default', label: 'Default', purpose: 'Standard variant.' }],
        interactionComplexity: 'LOW',
        interactionStates: [
          { state: 'default', trigger: 'Initial render', visualCue: 'Semantic fill token' },
        ],
        compositionRelations: [],
        accessibility: {
          nativeElementPreferred: '<button>',
          accessibleNameRequirement: 'Visible label required.',
          semanticStructure: 'Native semantic element.',
          keyboardInteractions: ['Enter activates'],
          focusBehavior: 'Visible focus-visible ring.',
          screenReaderNotes: 'Exposed with native role.',
          touchTargetPolicy: 'WCAG 2.2 SC 2.5.8 24x24px minimum.',
          reducedMotionBehavior: 'Instant transition under reduced motion.',
          responsiveIntegrity: 'No clipping at 320px.',
          epistemicClassification: 'MIXED',
          normativeStandards: ['WCAG 2.2 SC 2.1.1'],
          requiresRuntimeVerification: ['Rendered contrast and focus ring.'],
        },
        responsiveBehavior: 'Adapts cleanly across breakpoints.',
        tokenDependencies: {
          color: ['semantic.surface.canvas'],
          typography: ['semantic.typography.control'],
          spacing: ['semantic.space.inline-md'],
          radius: ['semantic.radius.control'],
          elevation: ['semantic.elevation.none'],
          layout: ['semantic.layout.target-min'],
          responsive: ['semantic.sizing.control-height'],
          motion: ['motion.duration.hover-press'],
          focus: ['semantic.focus.ring'],
          theme: ['semantic.action.primary-action.solid'],
          noHardcodedValues: true,
        },
        frameworkSupport: [{ framework: 'html', status: 'FRAMEWORK_AGNOSTIC_SPEC' }],
        stylingSupport: [{ system: 'css-custom-properties', status: 'COMPATIBLE_VIA_TOKENS' }],
        runtimeDependencies: [],
        availabilityStatus: 'UIFORGE_DESCRIPTOR',
        verificationStatus: 'STATIC_METADATA_VERIFIED',
        sourceProvenance: { originType: 'uiforge-original' },
        license: {
          status: 'OWNED_ORIGINAL',
          spdxId: 'Apache-2.0',
          obligations: ['Preserve Apache-2.0 notice.'],
        },
        evidenceRefs: ['EVID-A11Y-003'],
        antiPatternRefs: ['ANTI-A11Y-002'],
        knownLimitations: ['Metadata descriptor only; contains no executable component source.'],
      });

    const att = {
      attributionId: 'ATT-0123456789AB',
      implementationId: 'IMP-0123456789AB',
      canonicalComponentId: 'CMP-INT-BUTTON' as const,
      sourceId: 'SRC-UIFORGE-SPEC',
      sourceRevision: '1.0.0',
      sourceName: 'UIForge Specimen',
      spdxExpression: 'Apache-2.0',
      licenseScope: 'SOURCE' as const,
      consumptionMode: 'OWNED_ORIGINAL' as const,
      copyrightNotices: ['Copyright UIForge'],
      requiredLicenseTextIncluded: true,
      noticeFileRequired: false,
      obligations: ['Preserve Apache-2.0 notice.'],
      redistributionPermitted: true,
      modificationPermitted: true,
    };

    const hashObj = (v: unknown) => createHash('sha256').update(canonicalUxJson(v)).digest('hex');
    const gateResults = VerificationGateIdSchema.options.map((gateId) => ({
      gateId,
      status: 'PASSED' as const,
      method: 'test-method',
      toolExecuted: true,
      toolIdentity: 'unit-test',
      ...(gateId === 'BUILD' || gateId === 'TYPE' ? { entryParticipated: true, exitCode: 0 } : {}),
      evidenceSummary: ['ok'],
      diagnostics: [],
      artifactRefs: [],
      remediationSuggestions: [],
      limitations: ['Scoped fixture only.'],
    }));
    const screenshotArtifacts = [
      {
        artifactId: 'SCR-0123456789AB',
        spec: {
          scenarioId: 'SCN-BUTTON01',
          componentId: 'CMP-INT-BUTTON',
          implementationId: 'IMP-0123456789AB',
          revisionId: 'REV-0123456789AB',
          sourceContentHash: sha,
          fixtureId: 'spec-button',
          variant: 'default',
          interactionState: 'default',
          theme: 'light' as const,
          viewportWidth: 1280,
          viewportHeight: 720,
          deviceScaleFactor: 1,
          locale: 'en-US',
          direction: 'ltr' as const,
          timezone: 'UTC',
          reducedMotion: false,
          fontConfig: 'system-ui',
          propsSummary: { label: 'Save' },
        },
        status: 'CAPTURED_VERIFIED' as const,
        contentHash: sha,
        widthPx: 1280,
        heightPx: 720,
        browserName: 'chromium',
        browserVersion: '130.0',
        isBlankOrDegenerate: false,
        assetAuthorized: true,
        limitations: ['Fixture screenshot only.'],
      },
    ];
    const visualDiffs = [
      {
        scenarioId: 'SCN-BUTTON01',
        baselineStatus: 'VERIFIED_MATCH' as const,
        baselineArtifactId: 'SCR-0123456789AB',
        baselineHash: sha,
        candidateHash: sha,
        mismatchedPixels: 0,
        totalPixels: 921600,
        passed: true,
        notes: ['Exact baseline pixel match.'],
      },
    ];
    const baselineApprovals = [
      {
        approvalId: 'APR-0123456789AB',
        approvalScope: 'PRODUCTION_APPROVAL' as const,
        implementationId: 'IMP-0123456789AB',
        revisionId: 'REV-0123456789AB',
        sourceContentHash: sha,
        scenarioId: 'SCN-BUTTON01',
        artifactId: 'SCR-0123456789AB',
        artifactContentHash: sha,
        environmentFingerprint: sha,
        runtimeKind: 'REACT_DOM' as const,
        runtimeVersion: '19.2.0',
        approverAuthority: 'release:design-systems-lead',
        approverKind: 'HUMAN_REVIEWER' as const,
        policyVersion: '2026-ph10.7-v1',
        rationale: 'Approved authoritative production visual baseline for button.',
        approvalDigest: sha,
      },
    ];
    const sourceRenderProvenance = {
      sourceContentHash: sha,
      emittedJsHash: sha,
      runtimeKind: 'REACT_DOM' as const,
      mountedExport: 'Button',
      propsJson: '{"label":"Save"}',
      fixturePropsHash: sha,
      phase09VarsHash: sha,
      designSystemHash: sha,
      reactVersion: '19.2.0',
      reactDomVersion: '19.2.0',
      buildTool: 'esbuild@0.28.2',
    };
    const reportHash = hashObj({
      implementationId: 'IMP-0123456789AB',
      sourceId: 'SRC-UIFORGE-SPEC',
      revisionId: 'REV-0123456789AB',
      sourceContentHash: sha,
      extractedMetadataRevision: '1.0.0',
      registrySnapshotHash: sha,
      licensePolicyVersion: '1.0.0',
      dependencyFingerprint: sha,
      designSystemFingerprint: sha,
      verificationPolicyVersion: '1.0.0',
      fixtureIdentity: 'spec-button',
      environmentFingerprint: sha,
      trustTier: 'CONTROLLED_TRUSTED_SPECIMEN',
      axeCoreStatus: 'EXECUTED',
      axeVersion: null,
      axeSummary: null,
      buildProofLevel: null,
      adoptionTier: 'PRODUCTION_ELIGIBLE',
      sourceRenderProvenance,
      sandboxExecutionEvidence: null,
      baselineApprovals,
      gates: [...gateResults]
        .map((g) => ({
          gateId: g.gateId,
          status: g.status,
          method: g.method,
          toolExecuted: g.toolExecuted,
          toolIdentity: g.toolIdentity,
          toolVersion: null,
          entryParticipated: 'entryParticipated' in g ? g.entryParticipated : null,
          commandSummary: null,
          exitCode: 'exitCode' in g ? g.exitCode : null,
          notApplicableJustification: null,
          failureReason: null,
          diagnostics: [],
          artifactRefs: [],
        }))
        .sort((x, y) => x.gateId.localeCompare(y.gateId)),
      screenshotArtifacts: screenshotArtifacts.map((s) => ({
        artifactId: s.artifactId,
        scenarioId: s.spec.scenarioId,
        status: s.status,
        revisionId: s.spec.revisionId,
        sourceContentHash: s.spec.sourceContentHash,
        contentHash: s.contentHash,
        widthPx: s.widthPx,
        heightPx: s.heightPx,
        browserName: s.browserName,
        browserVersion: s.browserVersion,
        isBlankOrDegenerate: s.isBlankOrDegenerate,
      })),
      visualDiffs: visualDiffs.map((d) => ({
        scenarioId: d.scenarioId,
        baselineStatus: d.baselineStatus,
        baselineArtifactId: d.baselineArtifactId,
        baselineHash: d.baselineHash,
        candidateHash: d.candidateHash,
        mismatchedPixels: d.mismatchedPixels,
        totalPixels: d.totalPixels,
        passed: d.passed,
      })),
      attributionLedger: [
        {
          attributionId: att.attributionId,
          sourceId: att.sourceId,
          sourceRevision: att.sourceRevision,
          spdxExpression: att.spdxExpression,
          consumptionMode: att.consumptionMode,
          copyrightNotices: [...att.copyrightNotices].sort(),
        },
      ],
      requiredApprovals: [],
      publicationEligibility: {
        eligible: true,
        targetLifecycleState: 'ELIGIBLE_FOR_ADOPTION',
      },
    });

    const verifiedReport = ComponentVerificationReportSchema.parse({
      verificationId: 'VER-0123456789AB',
      reportHash,
      canonicalComponentId: 'CMP-INT-BUTTON',
      implementationId: 'IMP-0123456789AB',
      sourceId: 'SRC-UIFORGE-SPEC',
      revisionId: 'REV-0123456789AB',
      sourceContentHash: sha,
      extractedMetadataRevision: '1.0.0',
      registrySnapshotHash: sha,
      licensePolicyVersion: '1.0.0',
      dependencyFingerprint: sha,
      designSystemFingerprint: sha,
      verificationPolicyVersion: '1.0.0',
      fixtureIdentity: 'spec-button',
      environmentFingerprint: sha,
      trustTier: 'CONTROLLED_TRUSTED_SPECIMEN',
      gateResults,
      responsiveMeasurements: [],
      accessibilityFindings: [],
      axeCoreStatus: 'EXECUTED',
      manualVerificationRequired: ['Screen-reader review'],
      screenshotArtifacts,
      visualDiffs,
      visualCritique: [],
      attributionLedger: [att],
      requiredApprovals: [],
      unresolvedIssues: [],
      verificationScope: 'Full production-bound verification.',
      adoptionTier: 'PRODUCTION_ELIGIBLE',
      sourceRenderProvenance,
      baselineApprovals,
      publicationEligibility: {
        eligible: true,
        targetLifecycleState: 'ELIGIBLE_FOR_ADOPTION',
        passedChecks: ['all-six-gates'],
        blockingReasons: [],
        requiredApprovals: [],
        conditions: [],
      },
      limitations: ['Automated checks do not prove complete WCAG conformance.'],
    });

    const phase10Ux = generateUxArchitecture({
      specification: spec,
      designContext: phase08.context,
      designDecisionRecord: phase08.decision,
      componentDescriptors: [
        makeDesc('CMP-INT-BUTTON', 'Button'),
        makeDesc('CMP-DATA-TABLE', 'DataTable'),
      ],
      verificationReports: [verifiedReport],
      explicitFlags: { requiredComponentIds: ['CMP-INT-BUTTON', 'CMP-DATA-TABLE'] },
    });
    expect(phase10Ux.upstreamProvenance.verifiedComponentIds).toEqual(['CMP-INT-BUTTON']);
    expect(phase10Ux.upstreamProvenance.conceptualOnlyComponentIds).toEqual(['CMP-DATA-TABLE']);
    expect(phase10Ux.upstreamProvenance.attributionLedgerRefs).toContain('ATT-0123456789AB');
    expect(phase10Ux.upstreamProvenance.unavailableComponentGaps).toEqual([]);
  });
});
