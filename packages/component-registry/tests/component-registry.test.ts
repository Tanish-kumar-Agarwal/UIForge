import * as fs from 'node:fs';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ComponentDescriptorSchema,
  ComponentRegistrySnapshotSchema,
  UIForgeError,
  type ComponentDescriptor,
  type DiscoveredComponent,
} from '@uiforge/contracts';
import {
  ALL_CANONICAL_COMPONENTS,
  ALL_VISUAL_DIRECTIONS,
  CANONICAL_CATEGORY_IDS,
  PHASE02_EXTERNAL_REFERENCES,
  createComponentRegistry,
  getCanonicalComponentRegistry,
  isExternalCandidateBlocked,
  mapDiscoveredProjectComponent,
  validateComponentDescriptor,
  validateRegistryIntegrity,
} from '../src/index.js';

const REPO_ROOT = path.resolve(import.meta.dirname, '../../..');

function loadCanonicalPhase05Ids(): { evidenceIds: Set<string>; antiPatternIds: Set<string> } {
  const evRaw = JSON.parse(
    fs.readFileSync(
      path.join(REPO_ROOT, 'research/phase-05/06-research-and-evidence/EVIDENCE-REGISTER.json'),
      'utf8',
    ),
  ) as { evidence?: Array<{ id?: string; evidenceId?: string }> } | Array<{ id?: string }>;
  const evList = Array.isArray(evRaw) ? evRaw : (evRaw.evidence ?? []);
  const evidenceIds = new Set(
    evList
      .map((e) => ('evidenceId' in e && e.evidenceId ? e.evidenceId : (e.id ?? '')))
      .filter(Boolean),
  );

  const apRaw = JSON.parse(
    fs.readFileSync(
      path.join(REPO_ROOT, 'research/phase-05/02-anti-patterns/anti-pattern-catalogue.json'),
      'utf8',
    ),
  ) as { antiPatterns?: Array<{ id?: string }> } | Array<{ id?: string }>;
  const apList = Array.isArray(apRaw) ? apRaw : (apRaw.antiPatterns ?? []);
  const antiPatternIds = new Set(apList.map((a) => a.id ?? '').filter(Boolean));
  return { evidenceIds, antiPatternIds };
}

function cloneButtonBase(): ComponentDescriptor {
  const btn = getCanonicalComponentRegistry().getById('CMP-INT-BUTTON');
  if (!btn) throw new Error('Expected CMP-INT-BUTTON');
  return structuredClone(btn);
}

describe('Phase 10.1 — Intelligent Component Taxonomy & Registry Foundation', () => {
  it('validates all 16 mandatory categories, Contract 45 schemas, snapshot integrity, and zero warnings-as-errors', () => {
    const registry = getCanonicalComponentRegistry();
    const snapshot = registry.getSnapshot();
    expect(ComponentRegistrySnapshotSchema.parse(snapshot)).toEqual(snapshot);
    expect(snapshot.categoriesCovered).toHaveLength(16);
    expect(snapshot.categoriesCovered).toEqual([...CANONICAL_CATEGORY_IDS]);
    expect(snapshot.totalDescriptors).toBe(ALL_CANONICAL_COMPONENTS.length);
    expect(snapshot.crossCategoryCount).toBeGreaterThan(25);
    expect(snapshot.approvedExternalReferenceCount).toBeGreaterThanOrEqual(18);
    expect(snapshot.blockedExternalCandidateCount).toBe(7);

    const categories = registry.listCategories();
    expect(categories).toHaveLength(16);
    for (const cat of categories) {
      expect(cat.primaryCount).toBeGreaterThanOrEqual(5);
    }

    // Every single descriptor validates strictly under Contract 45 AND never claims local executable code
    for (const d of registry.listAll()) {
      expect(ComponentDescriptorSchema.safeParse(d).success).toBe(true);
      expect(d.availabilityStatus).toBe('UIFORGE_DESCRIPTOR');
      expect(d.tokenDependencies.noHardcodedValues).toBe(true);
      expect(d.accessibility.requiresRuntimeVerification.length).toBeGreaterThan(0);
    }

    // Full integrity report passes cleanly
    const report = validateRegistryIntegrity(registry.listAll(), PHASE02_EXTERNAL_REFERENCES);
    expect(report.valid).toBe(true);
    expect(report.issues.filter((i) => i.severity === 'ERROR')).toHaveLength(0);
  });

  it('verifies every Phase 05 evidenceRef and antiPatternRef resolves in canonical Phase 05 registers', () => {
    const { evidenceIds, antiPatternIds } = loadCanonicalPhase05Ids();
    expect(evidenceIds.size).toBeGreaterThanOrEqual(25);
    expect(antiPatternIds.size).toBe(32);

    const registry = getCanonicalComponentRegistry();
    for (const d of registry.listAll()) {
      for (const ev of d.evidenceRefs) {
        expect(evidenceIds.has(ev), `${d.id} cites unknown evidence ${ev}`).toBe(true);
      }
      for (const ap of d.antiPatternRefs) {
        expect(antiPatternIds.has(ap), `${d.id} cites unknown anti-pattern ${ap}`).toBe(true);
      }
    }
  });

  it('enforces Phase 02.4/02.5 supply-chain honesty, ISC/Apache licenses, and Tier 5 blocked quarantine', () => {
    const registry = getCanonicalComponentRegistry();
    const approved = registry.getApprovedExternalReferences();
    const blocked = registry.getBlockedExternalCandidates();

    // Every external ref honestly marks installedInWorkspace=false
    for (const r of [...approved, ...blocked]) {
      expect(r.installedInWorkspace).toBe(false);
    }

    // Ground-truth Phase 02.4 license spot checks
    expect(approved.find((r) => r.candidateId === 'OS-ICON-01')?.spdxId).toBe('ISC');
    expect(approved.find((r) => r.candidateId === 'OS-COMP-03')?.spdxId).toBe('Apache-2.0');
    expect(approved.find((r) => r.candidateId === 'OS-MKT-04')?.repositoryUrl).toBe(
      'https://github.com/cosscom/ui',
    );
    expect(approved.find((r) => r.candidateId === 'OS-DASH-05')?.restrictionOrBlockReason).toMatch(
      /5\.5\/10/,
    );

    // Every Tier 5 rejected candidate is quarantined and never surfaced as approved
    for (const cid of [
      'OS-COMP-15',
      'OS-MKT-08',
      'OS-DASH-08',
      'OS-ANIM-08',
      'OS-D2C-08',
      'OS-VREG-04',
      'OS-VREG-05',
    ]) {
      expect(isExternalCandidateBlocked(cid)).toBe(true);
      expect(approved.some((r) => r.candidateId === cid)).toBe(false);
    }

    // Querying for blocked candidate warns explicitly and returns zero blocked artifacts
    const blockedQuery = registry.query({ text: 'aceternity hero' });
    expect(blockedQuery.queryWarnings.some((w) => w.includes('OS-MKT-08'))).toBe(true);
    expect(
      blockedQuery.matches.some((m) => m.descriptor.externalReferenceIds?.includes('OS-MKT-08')),
    ).toBe(false);

    const saasUiQuery = registry.query({ text: 'saas-ui dashboard' });
    expect(saasUiQuery.queryWarnings.some((w) => w.includes('OS-COMP-15'))).toBe(true);
  });

  it('supports cross-category relationships, composition DAG resolution, and counterfactual disambiguation', () => {
    const registry = getCanonicalComponentRegistry();

    // Dashboard is a true composition spanning nav, forms, cards, charts, tables, and async states
    const dashGraph = registry.resolveCompositions('CMP-DASH-ANALYTICAL');
    const reqIds = dashGraph.required.map((d) => d.id);
    expect(reqIds).toContain('CMP-NAV-SIDEBAR');
    expect(reqIds).toContain('CMP-FORM-FILTERING');
    expect(reqIds).toContain('CMP-CARD-METRIC');
    expect(reqIds).toContain('CMP-CHRT-LINE-SERIES');
    expect(reqIds).toContain('CMP-TBL-SORTABLE');
    expect(reqIds).toContain('CMP-DATA-ASYNC-STATES');

    // Modal authentication reuses CMP-AUTH-SIGN-IN via CMP-MODL-FORM-DIALOG without duplicate entry
    const modalAuth = registry.getCrossCategoryMembers('authentication').map((d) => d.id);
    expect(modalAuth).toContain('CMP-AUTH-SIGN-IN');
    expect(modalAuth).toContain('CMP-MODL-FORM-DIALOG');

    // Counterfactuals: semantic vs interactive grid, static list vs carousel, dialog vs tooltip
    const basicTbl = registry.getById('CMP-TBL-BASIC-DATA')!;
    const denseGrid = registry.getById('CMP-TBL-DENSE-OPERATIONAL')!;
    expect(basicTbl.accessibility.landmarkOrRole).toContain('table');
    expect(denseGrid.accessibility.landmarkOrRole).toContain('grid');

    const quoteList = registry.resolveCompositions('CMP-TEST-LIST');
    expect(quoteList.alternatives.map((a) => a.id)).toContain('CMP-INT-CAROUSEL');

    // Tooltip is explicitly non-modal; modal dialog is explicitly modal
    const tooltip = registry.getById('CMP-OVRL-TOOLTIP')!;
    const dialog = registry.getById('CMP-MODL-DIALOG')!;
    expect(tooltip.accessibility.nativeElementPreferred.toLowerCase()).toContain('non-modal');
    expect(dialog.accessibility.landmarkOrRole).toContain('aria-modal="true"');

    // Non-fabrication boundaries explicit on pricing, testimonials, ecommerce, and auth
    expect(registry.getById('CMP-PRIC-MULTI-TIER')!.misuseWarnings.join(' ')).toMatch(
      /Never fabricate prices/i,
    );
    expect(registry.getById('CMP-TEST-REVIEW-DISPLAY')!.misuseWarnings.join(' ')).toMatch(
      /Verified Buyer/i,
    );
    expect(registry.getById('CMP-ECOM-CHECKOUT')!.nonFrontendResponsibilities?.join(' ')).toMatch(
      /PCI compliance/i,
    );
    expect(registry.getById('CMP-AUTH-SIGN-IN')!.nonFrontendResponsibilities?.join(' ')).toMatch(
      /does NOT implement authentication services/i,
    );
  });

  it('executes deterministic, deduplicated, explainable queries across all 12 real-world scenarios and all 12 visual directions', () => {
    const registry = getCanonicalComponentRegistry();

    // Determinism check (same query twice returns byte-identical result)
    const q1 = registry.query({ text: 'settings form', includeSecondaryCategories: true });
    const q2 = registry.query({ text: 'settings form', includeSecondaryCategories: true });
    expect(q1).toEqual(q2);
    expect(q1.matches.some((m) => m.descriptor.id === 'CMP-FORM-SETTINGS')).toBe(true);
    expect(q1.matches.every((m) => m.matchReasons.length > 0)).toBe(true);

    // Exclusions work cleanly
    const excl = registry.query({
      category: 'dashboards',
      includeSecondaryCategories: false,
      excludeIds: ['CMP-DASH-ANALYTICAL'],
    });
    expect(excl.excludedCount).toBe(1);
    expect(excl.matches.some((m) => m.descriptor.id === 'CMP-DASH-ANALYTICAL')).toBe(false);

    // Alias lookup & deduplication (no repeated IDs)
    const confirm = registry.query({ aliases: ['confirm-modal'] });
    expect(confirm.matches.map((m) => m.descriptor.id)).toEqual(['CMP-MODL-CONFIRMATION']);

    // All 12 real-world scenario queries
    const scenarios: Array<{
      label: string;
      q: Parameters<typeof registry.query>[0];
      expectId: string;
    }> = [
      {
        label: '1. Editorial publication',
        q: { category: 'hero', visualDirectionId: 'VDIR-EDITORIAL', text: 'editorial' },
        expectId: 'CMP-HERO-EDITORIAL',
      },
      {
        label: '2. Developer documentation',
        q: { category: 'navigation', text: 'sidebar' },
        expectId: 'CMP-NAV-SIDEBAR',
      },
      {
        label: '3. Financial dashboard',
        q: { categories: ['dashboards', 'tables'], text: 'dense' },
        expectId: 'CMP-TBL-DENSE-OPERATIONAL',
      },
      {
        label: '4. Healthcare portal',
        q: { category: 'forms', text: 'multi-step' },
        expectId: 'CMP-FORM-MULTI-STEP',
      },
      {
        label: '5. Luxury ecommerce',
        q: { category: 'ecommerce', visualDirectionId: 'VDIR-LUXURY', text: 'listing' },
        expectId: 'CMP-ECOM-PRODUCT-LISTING',
      },
      {
        label: '6. Consumer mobile app',
        q: { category: 'navigation', text: 'mobile' },
        expectId: 'CMP-NAV-MOBILE-NAV',
      },
      {
        label: '7. Industrial control interface',
        q: { category: 'dashboards', visualDirectionId: 'VDIR-INDUSTRIAL', text: 'monitoring' },
        expectId: 'CMP-DASH-MONITORING',
      },
      {
        label: '8. Educational application',
        q: { category: 'data-display', text: 'progress' },
        expectId: 'CMP-DATA-PROGRESS-INDICATOR',
      },
      {
        label: '9. Creative portfolio',
        q: { category: 'hero', visualDirectionId: 'VDIR-BRUTALIST', text: 'portfolio' },
        expectId: 'CMP-HERO-PORTFOLIO',
      },
      {
        label: '10. Authentication workflow',
        q: { category: 'authentication', text: 'mfa' },
        expectId: 'CMP-AUTH-MFA',
      },
      {
        label: '11. Complex product settings',
        q: { category: 'forms', text: 'settings' },
        expectId: 'CMP-FORM-SETTINGS',
      },
      {
        label: '12. Confirmation dialog',
        q: { category: 'modals', text: 'destructive' },
        expectId: 'CMP-MODL-DESTRUCTIVE-CONFIRM',
      },
    ];
    for (const sc of scenarios) {
      const res = registry.query(sc.q);
      const ids = res.matches.map((m) => m.descriptor.id);
      expect(ids, `${sc.label} missing ${sc.expectId}`).toContain(sc.expectId);
      expect(new Set(ids).size).toBe(ids.length);
    }

    // All 12 canonical Phase 08 visual directions have compatible descriptors.
    // Stylistic fit is encoded in recommendedVisualDirections (NEVER as unjustified hard exclusions).
    for (const dirId of ALL_VISUAL_DIRECTIONS) {
      const res = registry.query({ visualDirectionId: dirId });
      expect(res.totalMatched, `No compatible descriptors for ${dirId}`).toBe(
        registry.listAll().length,
      );
    }
    const edHero = registry.getById('CMP-HERO-EDITORIAL')!;
    expect(edHero.compatibleVisualDirections).toContain('VDIR-DATA-DENSE');
    expect(edHero.recommendedVisualDirections).toContain('VDIR-EDITORIAL');
    expect(edHero.recommendedVisualDirections).not.toContain('VDIR-DATA-DENSE');
    const denseGrid = registry.getById('CMP-TBL-DENSE-OPERATIONAL')!;
    expect(denseGrid.compatibleVisualDirections).toContain('VDIR-PLAYFUL');
    expect(denseGrid.recommendedVisualDirections).toContain('VDIR-DATA-DENSE');
    expect(denseGrid.recommendedVisualDirections).not.toContain('VDIR-PLAYFUL');

    // Word-boundary query precision (DEF-QRY-03): "car" must NOT match "card"/"carousel"/"care"
    expect(registry.query({ text: 'car' }).totalMatched).toBe(0);
    // Attribute-level matchReasons distinguish identity/aliases/terms/prose
    const settingsHit = registry.query({ text: 'settings form' }).matches[0]!;
    expect(settingsHit.descriptor.id).toBe('CMP-FORM-SETTINGS');
    expect(settingsHit.matchReasons.some((r) => r.startsWith('text('))).toBe(true);
    // Conflicting filters yield honest zero matches + explicit excludedCount
    const contraFilter = registry.query({ category: 'hero', excludeCategories: ['hero'] });
    expect(contraFilter.totalMatched).toBe(0);
    expect(contraFilter.excludedCount).toBe(8);
    // Recommended vs compatible matchReason distinction
    const recRes = registry.query({
      ids: ['CMP-TBL-DENSE-OPERATIONAL'],
      visualDirectionId: 'VDIR-DATA-DENSE',
    });
    expect(
      recRes.matches[0]!.matchReasons.some((r) => r.includes('VDIR-DATA-DENSE(recommended)')),
    ).toBe(true);
    const compRes = registry.query({
      ids: ['CMP-TBL-DENSE-OPERATIONAL'],
      visualDirectionId: 'VDIR-PLAYFUL',
    });
    expect(
      compRes.matches[0]!.matchReasons.some((r) => r.includes('VDIR-PLAYFUL(compatible)')),
    ).toBe(true);
  });

  it('integrates honestly with Phase 06 AST discoveries and Phase 09 semantic token path checks without cross-engine coupling', () => {
    const registry = getCanonicalComponentRegistry();

    // Phase 06 brownfield component bridge (read-only, zero code execution)
    const discovered: DiscoveredComponent = {
      name: 'LegacyHeader',
      filePath: 'src/components/LegacyHeader.tsx',
      exportType: 'named',
      renderedComponents: ['Link', 'Button'],
      importedModules: ['react'],
      hasInlineStyles: false,
      usesCssClasses: true,
    };
    const mapped = mapDiscoveredProjectComponent(discovered, {
      id: 'CMP-NAV-LEGACY-HEADER',
      primaryCategory: 'navigation',
      description: 'Existing project header discovered read-only via Phase 06 AST scanner.',
      semanticPurpose: 'Preserves established site navigation during brownfield analysis.',
      problemAddressed:
        'Tracks existing navigation component without claiming verified accessibility.',
    });
    expect(mapped.availabilityStatus).toBe('VERIFIED_PROJECT_COMPONENT');
    expect(mapped.verificationStatus).toBe('REQUIRES_RUNTIME_VERIFICATION');
    expect(mapped.license.status).toBe('UNKNOWN');
    expect(mapped.sourceProvenance.implementationPath).toBe('src/components/LegacyHeader.tsx');

    // Reject path traversal in Phase 06 bridge
    expect(() =>
      mapDiscoveredProjectComponent(
        { ...discovered, filePath: '../../etc/passwd' },
        {
          id: 'CMP-NAV-EVIL',
          primaryCategory: 'navigation',
          description: 'Invalid traversal path component descriptor.',
          semanticPurpose: 'Must be rejected by path guard.',
          problemAddressed: 'Verifies path traversal safety.',
        },
      ),
    ).toThrow(UIForgeError);

    // Phase 09 semantic token role alignment check
    const partialAlign = registry.checkTokenDependencies('CMP-INT-BUTTON', [
      'component.button.primary.bg',
      'component.button.primary.fg',
      'semantic.focus.ring',
    ]);
    expect(partialAlign.exactMatches).toContain('component.button.primary.bg');
    expect(partialAlign.unresolvedRoles.length).toBeGreaterThan(0);
    expect(partialAlign.allRolesMatched).toBe(false);
  });

  it('guarantees deep immutability and isolated extension without mutating canonical singleton', () => {
    const registry = getCanonicalComponentRegistry();
    const btn = registry.getById('CMP-INT-BUTTON')!;
    expect(Object.isFrozen(btn)).toBe(true);
    expect(Object.isFrozen(btn.searchTerms)).toBe(true);
    expect(Object.isFrozen(btn.tokenDependencies.color)).toBe(true);
    expect(() => {
      (btn as unknown as { name: string }).name = 'Mutated';
    }).toThrow();
    expect(() => {
      (btn.searchTerms as string[]).push('injected');
    }).toThrow();

    const custom = {
      ...cloneButtonBase(),
      id: 'CMP-INT-CUSTOM-STEPPER' as const,
      name: 'Numeric Stepper',
      aliases: ['number-stepper'],
    };
    const extended = registry.extend([custom]);
    expect(extended.getById('CMP-INT-CUSTOM-STEPPER')?.name).toBe('Numeric Stepper');
    expect(registry.getById('CMP-INT-CUSTOM-STEPPER')).toBeUndefined();
  });

  it('adversarial invariants: rejects missing categories, duplicates, cycles, hardcoded tokens, blocked sources, unsafe metadata, and false availability', () => {
    const base = cloneButtonBase();

    // 1. Missing mandatory categories
    const missing = validateRegistryIntegrity([base], PHASE02_EXTERNAL_REFERENCES, {
      requireAllCategories: true,
    });
    expect(missing.valid).toBe(false);
    expect(missing.issues.some((i) => i.code === 'MISSING_MANDATORY_CATEGORY')).toBe(true);

    // 2. Duplicate ID
    const dupId = validateRegistryIntegrity(
      [base, cloneButtonBase()],
      PHASE02_EXTERNAL_REFERENCES,
      {
        requireAllCategories: false,
      },
    );
    expect(dupId.issues.some((i) => i.code === 'DUPLICATE_COMPONENT_ID')).toBe(true);

    // 3. Duplicate semantic entry (different ID, same name & category)
    const dupSem = validateRegistryIntegrity(
      [base, { ...cloneButtonBase(), id: 'CMP-INT-BUTTON-COPY' }],
      PHASE02_EXTERNAL_REFERENCES,
      { requireAllCategories: false },
    );
    expect(dupSem.issues.some((i) => i.code === 'DUPLICATE_SEMANTIC_ENTRY')).toBe(true);

    // 4. ID prefix mismatch vs primaryCategory
    expect(validateComponentDescriptor({ ...base, id: 'CMP-NAV-WRONG-PREFIX' }).valid).toBe(false);

    // 5. Circular composition cycle (A -> B -> A)
    const a: ComponentDescriptor = {
      ...cloneButtonBase(),
      id: 'CMP-INT-CYCLE-A',
      name: 'Cycle A',
      compositionRelations: [{ targetId: 'CMP-INT-CYCLE-B', relation: 'contains', required: true }],
    };
    const b: ComponentDescriptor = {
      ...cloneButtonBase(),
      id: 'CMP-INT-CYCLE-B',
      name: 'Cycle B',
      compositionRelations: [{ targetId: 'CMP-INT-CYCLE-A', relation: 'contains', required: true }],
    };
    const cyc = validateRegistryIntegrity([a, b], PHASE02_EXTERNAL_REFERENCES, {
      requireAllCategories: false,
    });
    expect(cyc.issues.some((i) => i.code === 'COMPOSITION_CYCLE')).toBe(true);

    // 6. Broken composition reference
    const broken = validateRegistryIntegrity(
      [
        {
          ...cloneButtonBase(),
          compositionRelations: [
            { targetId: 'CMP-MODL-GHOST', relation: 'contains', required: true },
          ],
        },
      ],
      PHASE02_EXTERNAL_REFERENCES,
      { requireAllCategories: false },
    );
    expect(broken.issues.some((i) => i.code === 'BROKEN_COMPOSITION_REF')).toBe(true);

    // 7. Hardcoded color literal inside tokenDependencies
    const rawColor = validateComponentDescriptor({
      ...cloneButtonBase(),
      tokenDependencies: { ...base.tokenDependencies, color: ['#1d4ed8'] },
    });
    expect(rawColor.valid).toBe(false);
    if (!rawColor.valid) {
      expect(rawColor.issues.some((i) => i.code === 'HARDCODED_TOKEN_VALUE')).toBe(true);
    }

    // 8. False LOCAL_IMPLEMENTATION without verified path
    const falseLocal = validateComponentDescriptor({
      ...cloneButtonBase(),
      availabilityStatus: 'LOCAL_IMPLEMENTATION',
    });
    expect(falseLocal.valid).toBe(false);
    if (!falseLocal.valid) {
      expect(falseLocal.issues.some((i) => i.code === 'FALSE_EXECUTABLE_AVAILABILITY')).toBe(true);
    }

    // 9. Blocked Phase 02.5 candidate smuggled into externalReferenceIds / runtimeDependencies
    const blockedRef = validateComponentDescriptor({
      ...cloneButtonBase(),
      externalReferenceIds: ['OS-MKT-08'],
    });
    expect(blockedRef.valid).toBe(false);
    if (!blockedRef.valid) {
      expect(blockedRef.issues.some((i) => i.code === 'BLOCKED_EXTERNAL_REFERENCE')).toBe(true);
    }

    // 10. Fabricated license claim (external Phase 02.4 reference claiming OWNED_ORIGINAL)
    const fakeLic = validateComponentDescriptor({
      ...cloneButtonBase(),
      sourceProvenance: { originType: 'phase-02.4-reference', candidateId: 'OS-COMP-02' },
    });
    expect(fakeLic.valid).toBe(false);
    if (!fakeLic.valid) {
      expect(fakeLic.issues.some((i) => i.code === 'FABRICATED_LICENSE_CLAIM')).toBe(true);
    }

    // 11. Contradictory framework support
    const contraFw = validateComponentDescriptor({
      ...cloneButtonBase(),
      frameworkSupport: [
        { framework: 'react', status: 'SUPPORTED_BLUEPRINT' },
        { framework: 'react', status: 'INCOMPATIBLE' },
      ],
    });
    expect(contraFw.valid).toBe(false);
    if (!contraFw.valid) {
      expect(contraFw.issues.some((i) => i.code === 'CONTRADICTORY_FRAMEWORK_SUPPORT')).toBe(true);
    }

    // 12. Prototype pollution payload rejected
    const polluted = JSON.parse(
      JSON.stringify({ ...cloneButtonBase() }).replace('{', '{"__proto__":{"polluted":true},'),
    );
    const pollRes = validateComponentDescriptor(polluted);
    expect(pollRes.valid).toBe(false);
    if (!pollRes.valid) {
      expect(pollRes.issues.some((i) => i.code === 'UNSAFE_METADATA_KEY')).toBe(true);
    }

    // 13. Unsafe Windows reserved filename in implementationPath
    const winRes = validateComponentDescriptor({
      ...cloneButtonBase(),
      availabilityStatus: 'LOCAL_IMPLEMENTATION',
      sourceProvenance: { originType: 'uiforge-original', implementationPath: 'src/CON.tsx' },
    });
    expect(winRes.valid).toBe(false);

    // 14. Invalid factory call throws UIForgeError
    expect(() =>
      createComponentRegistry([cloneButtonBase()], { requireAllCategories: true }),
    ).toThrow(UIForgeError);

    // 15. Unknown ID in resolveCompositions throws UIForgeError
    expect(() =>
      getCanonicalComponentRegistry().resolveCompositions('CMP-INT-DOES-NOT-EXIST'),
    ).toThrow(UIForgeError);

    // 16. Meaningless placeholder description rejected
    const placeholderRes = validateComponentDescriptor({
      ...cloneButtonBase(),
      name: 'placeholder',
    });
    expect(placeholderRes.valid).toBe(false);

    // 17. DEF-BLK-02: Blocked Phase 02.5 candidate smuggled via repositoryUrl or packageName
    const smuggledUrl = validateComponentDescriptor({
      ...cloneButtonBase(),
      sourceProvenance: {
        originType: 'external-untrusted',
        repositoryUrl: 'https://github.com/tabler/tabler-react',
      },
    });
    expect(smuggledUrl.valid).toBe(false);
    if (!smuggledUrl.valid) {
      expect(smuggledUrl.issues.some((i) => i.code === 'BLOCKED_EXTERNAL_CANDIDATE')).toBe(true);
    }
    const smuggledDep = validateComponentDescriptor({
      ...cloneButtonBase(),
      runtimeDependencies: [
        {
          packageName: 'aceternity/ui',
          scope: 'optional-peer',
          installedInWorkspace: false,
          reason: 'Attempted smuggling test',
        },
      ],
    });
    expect(smuggledDep.valid).toBe(false);
    if (!smuggledDep.valid) {
      expect(smuggledDep.issues.some((i) => i.code === 'BLOCKED_RUNTIME_DEPENDENCY')).toBe(true);
    }

    // 18. DEF-CMP-01 & DEF-CMP-02: Duplicate & contradictory composition relations rejected
    const dupRel = validateComponentDescriptor({
      ...cloneButtonBase(),
      compositionRelations: [
        { targetId: 'CMP-FORM-FIELD-CONTROL', relation: 'contains', required: true },
        { targetId: 'CMP-FORM-FIELD-CONTROL', relation: 'contains', required: false },
      ],
    });
    expect(dupRel.valid).toBe(false);
    if (!dupRel.valid) {
      expect(dupRel.issues.some((i) => i.code === 'DUPLICATE_COMPOSITION_RELATION')).toBe(true);
    }
    const contraRel = validateComponentDescriptor({
      ...cloneButtonBase(),
      compositionRelations: [
        { targetId: 'CMP-FORM-FIELD-CONTROL', relation: 'contains', required: true },
        { targetId: 'CMP-FORM-FIELD-CONTROL', relation: 'alternative-to', required: false },
      ],
    });
    expect(contraRel.valid).toBe(false);
    if (!contraRel.valid) {
      expect(contraRel.issues.some((i) => i.code === 'CONTRADICTORY_COMPOSITION_RELATION')).toBe(
        true,
      );
    }

    // 19. DEF-TOK-02: Hyphenated token path segments encoding thresholds allowed; raw literals blocked
    expect(
      validateComponentDescriptor({
        ...cloneButtonBase(),
        tokenDependencies: {
          ...base.tokenDependencies,
          color: ['primitive.color.neutral.s500'],
          layout: ['semantic.layout.measure-2rem'],
        },
      }).valid,
    ).toBe(true);
    expect(
      validateComponentDescriptor({
        ...cloneButtonBase(),
        tokenDependencies: {
          ...base.tokenDependencies,
          layout: ['semantic.layout.16px'],
        },
      }).valid,
    ).toBe(false);

    // 20. DEF-QUAL-03: Zero groups of >2 descriptors share byte-identical accessibility metadata
    const a11yGroups = new Map<string, string[]>();
    for (const d of getCanonicalComponentRegistry().listAll()) {
      const k = JSON.stringify(d.accessibility);
      a11yGroups.set(k, [...(a11yGroups.get(k) ?? []), d.id]);
    }
    const oversizedGroups = [...a11yGroups.values()].filter((g) => g.length > 2);
    expect(oversizedGroups).toEqual([]);
  });
});
