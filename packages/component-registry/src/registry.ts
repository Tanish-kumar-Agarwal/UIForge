import {
  ComponentQuerySchema,
  ErrorCategory,
  ErrorCode,
  UIForgeError,
  type ComponentCategoryId,
  type ComponentDescriptor,
  type ComponentExternalReference,
  type ComponentQuery,
  type ComponentQueryMatch,
  type ComponentQueryResult,
  type ComponentRankingResult,
  type ComponentRegistrySnapshot,
  type CompositionDecisionRecord,
  type DiscoveredComponent,
  type DiscoveryQuery,
  type DiscoveryResult,
  type MetadataCoverageReport,
  type MultiSlotRankingResult,
  type PageCompositionRequest,
  type ParsedNaturalLanguageQuery,
  type RankingSlotRequest,
} from '@uiforge/contracts';
import { composePage as runComposePage } from './composition/engine.js';
import { ALL_CANONICAL_COMPONENTS } from './components/index.js';
import {
  buildDiscoveryIndex,
  computeMetadataCoverageReport,
  runDiscoveryPipeline,
  type DiscoveryIndex,
} from './discovery/engine.js';
import { parseNaturalLanguageQuery } from './discovery/normalize.js';
import { attachCanonicalMetadata, buildDiscoveredComponentMetadata } from './metadata/builder.js';
import {
  rankPageSlots as runRankPageSlots,
  rankSlotCandidates as runRankSlotCandidates,
} from './ranking/engine.js';
import {
  CANONICAL_CATEGORIES,
  CANONICAL_CATEGORY_IDS,
  type CategoryMeta,
} from './shared/catalog-helpers.js';
import {
  PHASE02_EXTERNAL_REFERENCES,
  findBlockedExternalMatch,
  isExternalCandidateBlocked,
} from './shared/external-ecosystem.js';
import {
  MAX_RECURSION_DEPTH,
  assertNoDangerousKeys,
  assertSafeRelativePath,
  deepFreeze,
  normalizeTextToken,
} from './shared/security.js';
import {
  throwIfInvalidDescriptor,
  validateRegistryIntegrity,
  type RegistryValidationIssue,
} from './shared/validation.js';

export interface RegistryOptions {
  requireAllCategories?: boolean;
  externalReferences?: ReadonlyArray<ComponentExternalReference>;
}

export interface CategorySummary extends CategoryMeta {
  primaryCount: number;
  secondaryCount: number;
}

export interface CompositionGraphResult {
  rootId: string;
  required: ReadonlyArray<ComponentDescriptor>;
  optional: ReadonlyArray<ComponentDescriptor>;
  alternatives: ReadonlyArray<ComponentDescriptor>;
  related: ReadonlyArray<ComponentDescriptor>;
}

export interface TokenDependencyAlignment {
  componentId: string;
  declaredRoles: string[];
  exactMatches: string[];
  unresolvedRoles: string[];
  allRolesMatched: boolean;
}

/**
 * Validated, deeply immutable, deterministic component taxonomy & metadata registry.
 *
 * Notice: stores descriptors & references only — never downloads, installs, executes,
 * or emits untrusted component source code.
 */
export class ComponentRegistry {
  private readonly byId: ReadonlyMap<string, ComponentDescriptor>;
  private readonly ordered: ReadonlyArray<ComponentDescriptor>;
  private readonly externalRefs: ReadonlyArray<ComponentExternalReference>;
  private readonly snapshot: ComponentRegistrySnapshot;
  private readonly warnings: ReadonlyArray<RegistryValidationIssue>;
  private readonly discoveryIndex: DiscoveryIndex;

  constructor(descriptors: ReadonlyArray<ComponentDescriptor>, options: RegistryOptions = {}) {
    const extRefs = options.externalReferences ?? PHASE02_EXTERNAL_REFERENCES;
    const report = validateRegistryIntegrity(descriptors, extRefs, {
      requireAllCategories: options.requireAllCategories ?? true,
    });
    if (!report.valid || !report.snapshot) {
      const errorLines = report.issues
        .filter((i) => i.severity === 'ERROR')
        .map((i) => `[${i.code}] ${i.message}`)
        .join('; ');
      throw new UIForgeError({
        code: report.issues.some((i) => i.code.includes('BLOCKED') || i.code.includes('UNSAFE'))
          ? ErrorCode.ERR_SECURITY_TOKEN_TAMPERED
          : ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
        category: report.issues.some((i) => i.code.includes('BLOCKED') || i.code.includes('UNSAFE'))
          ? ErrorCategory.SECURITY
          : ErrorCategory.VALIDATION,
        message: `ComponentRegistry initialization failed: ${errorLines}`,
        remediationHint:
          'Ensure all 16 mandatory categories are populated, IDs are unique, compositions are valid/acyclic, and no blocked Phase 02.5 candidate is exposed.',
      });
    }

    const clonedSorted = [...descriptors]
      .map((d) => deepFreeze(structuredClone(d)))
      .sort((a, b) => a.id.localeCompare(b.id));
    const map = new Map<string, ComponentDescriptor>();
    for (const d of clonedSorted) {
      map.set(d.id, d);
    }

    this.ordered = Object.freeze(clonedSorted);
    this.byId = map;
    this.externalRefs = deepFreeze(structuredClone([...extRefs]));
    this.snapshot = deepFreeze(structuredClone(report.snapshot));
    this.warnings = deepFreeze(
      structuredClone(report.issues.filter((i) => i.severity === 'WARNING')),
    );
    this.discoveryIndex = buildDiscoveryIndex(this.ordered, this.snapshot, (rawText) => {
      const lowered = normalizeTextToken(rawText);
      const hits: string[] = [];
      for (const blocked of this.getBlockedExternalCandidates()) {
        const cidNorm = normalizeTextToken(blocked.candidateId);
        if (lowered.includes(cidNorm)) {
          hits.push(
            `Blocked Phase 02.5 candidate '${blocked.candidateId}' (${blocked.name}) was excluded: ${blocked.restrictionOrBlockReason ?? 'ineligible'}.`,
          );
        }
      }
      return hits;
    });
  }

  getById(id: string): ComponentDescriptor | undefined {
    return this.byId.get(id.trim());
  }

  listAll(): ReadonlyArray<ComponentDescriptor> {
    return this.ordered;
  }

  listCategories(): ReadonlyArray<CategorySummary> {
    return CANONICAL_CATEGORIES.map((meta) => ({
      ...meta,
      primaryCount: this.ordered.filter((d) => d.primaryCategory === meta.id).length,
      secondaryCount: this.ordered.filter((d) => d.secondaryCategories.includes(meta.id)).length,
    }));
  }

  getByCategory(
    category: ComponentCategoryId,
    options: { includeSecondary?: boolean } = {},
  ): ReadonlyArray<ComponentDescriptor> {
    const includeSecondary = options.includeSecondary ?? false;
    return this.ordered.filter(
      (d) =>
        d.primaryCategory === category ||
        (includeSecondary && d.secondaryCategories.includes(category)),
    );
  }

  getCrossCategoryMembers(category: ComponentCategoryId): ReadonlyArray<ComponentDescriptor> {
    return this.getByCategory(category, { includeSecondary: true });
  }

  getSnapshot(): ComponentRegistrySnapshot {
    return this.snapshot;
  }

  getValidationWarnings(): ReadonlyArray<RegistryValidationIssue> {
    return this.warnings;
  }

  getApprovedExternalReferences(): ReadonlyArray<ComponentExternalReference> {
    return this.externalRefs.filter((r) => r.registryEligibility === 'approved');
  }

  /**
   * Audit-only accessor exposing quarantined Phase 02.5 Tier 5 blocked candidates.
   * Blocked candidates are NEVER returned by `query()` or `getApprovedExternalReferences()`.
   */
  getBlockedExternalCandidates(): ReadonlyArray<ComponentExternalReference> {
    return this.externalRefs.filter((r) => r.registryEligibility === 'blocked');
  }

  isExternalSourceBlocked(candidateOrSourceId: string): boolean {
    return isExternalCandidateBlocked(candidateOrSourceId);
  }

  /**
   * Deterministic, deduplicated, explainable discovery query across registered descriptors.
   * Excludes blocked Phase 02.5 sources and emits explicit matchReasons for every hit.
   */
  query(rawQuery: ComponentQuery): ComponentQueryResult {
    assertNoDangerousKeys(rawQuery, 'query');
    const parsed = ComponentQuerySchema.safeParse(rawQuery);
    if (!parsed.success) {
      throw new UIForgeError({
        code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
        category: ErrorCategory.VALIDATION,
        message: `Invalid component query: ${parsed.error.issues.map((i) => `${i.path.join('.') || 'root'}: ${i.message}`).join('; ')}`,
        remediationHint: 'Pass a valid Contract 45 ComponentQuery payload.',
      });
    }

    const q = parsed.data;
    const queryWarnings: string[] = [];
    const excludeIdSet = new Set(q.excludeIds ?? []);
    const excludeCatSet = new Set(q.excludeCategories ?? []);
    const excludeTagsNorm = (q.excludeTags ?? []).map(normalizeTextToken).filter(Boolean);
    const idFilterSet = q.ids ? new Set(q.ids) : null;
    const catFilterSet = new Set<ComponentCategoryId>([
      ...(q.category ? [q.category] : []),
      ...(q.categories ?? []),
    ]);
    const granularitySet = q.granularity ? new Set(q.granularity) : null;
    const availabilitySet = q.availabilityStatus ? new Set(q.availabilityStatus) : null;
    const textTokens = q.text ? normalizeTextToken(q.text).split(' ').filter(Boolean) : [];
    const aliasNorms = (q.aliases ?? []).map(normalizeTextToken).filter(Boolean);
    const tagNorms = (q.tags ?? []).map(normalizeTextToken).filter(Boolean);
    const capNorms = (q.requiredCapabilities ?? []).map(normalizeTextToken).filter(Boolean);

    if (q.text) {
      const hitBlocked = findBlockedExternalMatch(q.text);
      if (hitBlocked) {
        queryWarnings.push(
          `Blocked Phase 02.5 candidate '${hitBlocked.candidateId}' (${hitBlocked.name}) was excluded: ${hitBlocked.restrictionOrBlockReason ?? 'ineligible'}.`,
        );
      }
      const lowered = normalizeTextToken(q.text);
      for (const blocked of this.getBlockedExternalCandidates()) {
        if (hitBlocked && blocked.candidateId === hitBlocked.candidateId) continue;
        const cidNorm = normalizeTextToken(blocked.candidateId);
        if (lowered.includes(cidNorm)) {
          queryWarnings.push(
            `Blocked Phase 02.5 candidate '${blocked.candidateId}' (${blocked.name}) was excluded: ${blocked.restrictionOrBlockReason ?? 'ineligible'}.`,
          );
        }
      }
    }

    const matches: ComponentQueryMatch[] = [];
    let excludedCount = 0;

    for (const d of this.ordered) {
      // Explicit exclusions always win
      if (excludeIdSet.has(d.id)) {
        excludedCount++;
        continue;
      }
      if (excludeCatSet.has(d.primaryCategory)) {
        excludedCount++;
        continue;
      }
      const fieldWords = {
        identity: normalizeTextToken(
          [d.id, d.name, d.family, d.primaryCategory, ...d.secondaryCategories].join(' '),
        )
          .split(' ')
          .filter(Boolean),
        aliases: d.aliases.map(normalizeTextToken).join(' ').split(' ').filter(Boolean),
        terms: [...d.searchTerms, ...d.capabilities]
          .map(normalizeTextToken)
          .join(' ')
          .split(' ')
          .filter(Boolean),
        prose: normalizeTextToken(`${d.description} ${d.semanticPurpose} ${d.problemAddressed}`)
          .split(' ')
          .filter(Boolean),
      };
      const allWords = [
        ...fieldWords.identity,
        ...fieldWords.aliases,
        ...fieldWords.terms,
        ...fieldWords.prose,
      ];
      const matchesWordToken = (words: string[], tok: string): boolean => {
        if (tok.length <= 3) return words.includes(tok);
        return words.some((w) => w === tok || w.startsWith(tok));
      };
      const tagsAndTermsWords = [
        ...fieldWords.terms,
        ...fieldWords.aliases,
        ...normalizeTextToken(d.family).split(' '),
      ].filter(Boolean);
      const tagsAndTermsNorm = [...d.searchTerms, ...d.aliases, ...d.capabilities, d.family].map(
        normalizeTextToken,
      );

      if (
        excludeTagsNorm.some((t) =>
          tagsAndTermsNorm.some((h) => h === t || h.split(' ').some((w) => w === t)),
        )
      ) {
        excludedCount++;
        continue;
      }

      const reasons: string[] = [];

      if (idFilterSet) {
        if (!idFilterSet.has(d.id)) continue;
        reasons.push(`id:${d.id}`);
      }

      if (catFilterSet.size > 0) {
        const primaryHit = catFilterSet.has(d.primaryCategory);
        const secondaryHit =
          q.includeSecondaryCategories &&
          d.secondaryCategories.some((sec) => catFilterSet.has(sec));
        if (!primaryHit && !secondaryHit) continue;
        if (primaryHit) reasons.push(`primaryCategory:${d.primaryCategory}`);
        if (secondaryHit) {
          const hitSec = d.secondaryCategories.filter((sec) => catFilterSet.has(sec));
          reasons.push(`secondaryCategory:${hitSec.join(',')}`);
        }
      }

      if (granularitySet) {
        if (!granularitySet.has(d.granularity)) continue;
        reasons.push(`granularity:${d.granularity}`);
      }

      if (availabilitySet) {
        if (!availabilitySet.has(d.availabilityStatus)) continue;
        reasons.push(`availability:${d.availabilityStatus}`);
      }

      if (q.visualDirectionId) {
        if (!d.compatibleVisualDirections.includes(q.visualDirectionId)) continue;
        const isRec = d.recommendedVisualDirections?.includes(q.visualDirectionId);
        reasons.push(
          isRec
            ? `visualDirection:${q.visualDirectionId}(recommended)`
            : `visualDirection:${q.visualDirectionId}(compatible)`,
        );
      }

      if (q.framework) {
        const targetFw = q.framework.trim().toLowerCase();
        const fw = d.frameworkSupport.find(
          (f) => f.framework.toLowerCase() === targetFw && f.status !== 'INCOMPATIBLE',
        );
        if (!fw) continue;
        reasons.push(`framework:${fw.framework}(${fw.status})`);
      }

      if (q.stylingSystem) {
        const targetStyle = q.stylingSystem.trim().toLowerCase();
        const st = d.stylingSupport.find(
          (s) => s.system.toLowerCase() === targetStyle && s.status !== 'INCOMPATIBLE',
        );
        if (!st) continue;
        reasons.push(`styling:${st.system}(${st.status})`);
      }

      if (aliasNorms.length > 0) {
        const dAliases = d.aliases.map(normalizeTextToken);
        const matchedAlias = aliasNorms.find((a) => dAliases.includes(a));
        if (!matchedAlias) continue;
        reasons.push(`alias:${matchedAlias}`);
      }

      if (tagNorms.length > 0) {
        const matchedTags = tagNorms.filter((t) =>
          t.includes(' ')
            ? tagsAndTermsNorm.some((h) => h.includes(t))
            : matchesWordToken(tagsAndTermsWords, t),
        );
        if (matchedTags.length !== tagNorms.length) continue;
        reasons.push(`tags:${matchedTags.join(',')}`);
      }

      if (capNorms.length > 0) {
        const dCaps = d.capabilities.map(normalizeTextToken);
        const missing = capNorms.some((c) => !dCaps.some((dc) => dc.includes(c)));
        if (missing) continue;
        reasons.push(`capabilities:${capNorms.join(',')}`);
      }

      if (textTokens.length > 0) {
        const allFound = textTokens.every((tok) => matchesWordToken(allWords, tok));
        if (!allFound) continue;
        const matchedAttrs = new Set<string>();
        for (const tok of textTokens) {
          if (matchesWordToken(fieldWords.identity, tok)) matchedAttrs.add('identity');
          if (matchesWordToken(fieldWords.aliases, tok)) matchedAttrs.add('aliases');
          if (matchesWordToken(fieldWords.terms, tok)) matchedAttrs.add('terms');
          if (matchesWordToken(fieldWords.prose, tok)) matchedAttrs.add('prose');
        }
        reasons.push(`text(${[...matchedAttrs].sort().join(',')}):${textTokens.join('+')}`);
      }

      if (reasons.length === 0) reasons.push('all-registered');
      matches.push({ descriptor: d, matchReasons: reasons });
    }

    // Deterministic ordering: exact primary category matches and alias/id hits stay stably sorted by ID
    const totalMatched = matches.length;
    const limited = q.maxResults ? matches.slice(0, q.maxResults) : matches;

    return {
      totalMatched,
      returnedCount: limited.length,
      matches: limited,
      excludedCount,
      queryWarnings,
    };
  }

  /**
   * Executes the Phase 10.3 7-stage deterministic context-aware discovery pipeline (Contract 46).
   * Enforces hard constraints before normalized relevance scoring; never silently relaxes exclusions.
   */
  discover(rawQuery: DiscoveryQuery): DiscoveryResult {
    return runDiscoveryPipeline(this.discoveryIndex, rawQuery);
  }

  /**
   * Bounded offline natural-language query parser exposing parsed intents, polarity exclusions,
   * negated prohibitions, ambiguities, and unrecognized tokens honestly.
   */
  parseNaturalLanguageQuery(text: string): ParsedNaturalLanguageQuery {
    return parseNaturalLanguageQuery(text);
  }

  /**
   * Computes honest structural vs verified-factual vs unknown metadata coverage across this registry.
   */
  getMetadataCoverageReport(): MetadataCoverageReport {
    return computeMetadataCoverageReport(this.ordered);
  }

  /**
   * Phase 10.4: Ranks discovered candidates for a single page slot across all 8 mandatory criteria.
   * Executes upstream provenance checks and non-compensable hard gates strictly before scoring.
   */
  rankSlotCandidates(request: RankingSlotRequest): ComponentRankingResult {
    return runRankSlotCandidates(
      this.byId,
      this.snapshot.registryId,
      this.snapshot.registryHash,
      request,
    );
  }

  /**
   * Phase 10.4: Independently ranks candidate slates for every requested page slot.
   */
  rankPageSlots(requests: ReadonlyArray<RankingSlotRequest>): MultiSlotRankingResult {
    return runRankPageSlots(
      this.byId,
      this.snapshot.registryId,
      this.snapshot.registryHash,
      requests,
    );
  }

  /**
   * Phase 10.5: Composes a globally coherent page from slot-scoped Phase 10.4 rankings,
   * returning an immutable, provenance-chained CompositionDecisionRecord (CDR-<12 HEX>).
   */
  composePage(request: PageCompositionRequest): CompositionDecisionRecord {
    return runComposePage(this.byId, this.snapshot.registryId, this.snapshot.registryHash, request);
  }

  /**
   * Resolves bounded composition relationships for a component descriptor without cycles.
   */
  resolveCompositions(id: string): CompositionGraphResult {
    const root = this.getById(id);
    if (!root) {
      throw new UIForgeError({
        code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
        category: ErrorCategory.VALIDATION,
        message: `Unknown component ID '${id}'.`,
        remediationHint: 'Query registry.listAll() or registry.getByCategory() for valid IDs.',
      });
    }

    const reqSet = new Set<string>();
    const optSet = new Set<string>();
    const altSet = new Set<string>();
    const relSet = new Set<string>();
    const visited = new Set<string>([root.id]);

    const walk = (node: ComponentDescriptor, depth: number): void => {
      if (depth >= MAX_RECURSION_DEPTH) return;
      for (const rel of node.compositionRelations) {
        const target = this.byId.get(rel.targetId);
        if (!target) continue;
        if (rel.relation === 'alternative-to') {
          altSet.add(target.id);
          continue;
        }
        if (rel.relation === 'enhances' || rel.relation === 'triggers') {
          relSet.add(target.id);
          continue;
        }
        if (rel.required) reqSet.add(target.id);
        else optSet.add(target.id);
        if (!visited.has(target.id)) {
          visited.add(target.id);
          walk(target, depth + 1);
        }
      }
    };
    walk(root, 0);

    const hydrate = (ids: Set<string>): ReadonlyArray<ComponentDescriptor> =>
      [...ids]
        .sort((a, b) => a.localeCompare(b))
        .map((cid) => this.byId.get(cid)!)
        .filter(Boolean);

    return {
      rootId: root.id,
      required: hydrate(reqSet),
      optional: hydrate(optSet),
      alternatives: hydrate(altSet),
      related: hydrate(relSet),
    };
  }

  /**
   * Non-mutating extension: returns a new validated isolated ComponentRegistry instance.
   * Leaves the source canonical registry completely untouched.
   */
  extend(additional: ReadonlyArray<unknown>, options: RegistryOptions = {}): ComponentRegistry {
    const validated = additional.map((item) => throwIfInvalidDescriptor(item));
    return new ComponentRegistry([...this.ordered, ...validated], {
      requireAllCategories: options.requireAllCategories ?? true,
      externalReferences: options.externalReferences ?? this.externalRefs,
    });
  }

  /**
   * Checks semantic/component token role references declared on a descriptor against
   * a caller-supplied list of token paths exported by Phase 09 (zero @uiforge/tokens import).
   */
  checkTokenDependencies(
    id: string,
    availableTokenPaths: ReadonlyArray<string>,
  ): TokenDependencyAlignment {
    const d = this.getById(id);
    if (!d) {
      throw new UIForgeError({
        code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
        category: ErrorCategory.VALIDATION,
        message: `Unknown component ID '${id}'.`,
        remediationHint: 'Supply a valid registered component ID.',
      });
    }
    const available = new Set(availableTokenPaths.map((p) => p.trim().toLowerCase()));
    const declaredSet = new Set<string>();
    for (const [key, value] of Object.entries(d.tokenDependencies)) {
      if (key === 'noHardcodedValues') continue;
      for (const role of value as string[]) declaredSet.add(role);
    }
    const declaredRoles = [...declaredSet].sort((a, b) => a.localeCompare(b));
    const exactMatches = declaredRoles.filter((r) => available.has(r.toLowerCase()));
    const unresolvedRoles = declaredRoles.filter((r) => !available.has(r.toLowerCase()));
    return {
      componentId: d.id,
      declaredRoles,
      exactMatches,
      unresolvedRoles,
      allRolesMatched: unresolvedRoles.length === 0,
    };
  }
}

/**
 * Clean Phase 06 bridge: wraps an AST-discovered existing project component into an honest
 * `VERIFIED_PROJECT_COMPONENT` descriptor WITHOUT executing project source code.
 */
export function mapDiscoveredProjectComponent(
  discovered: DiscoveredComponent,
  classification: {
    id: ComponentDescriptor['id'];
    primaryCategory: ComponentCategoryId;
    secondaryCategories?: ComponentCategoryId[];
    description: string;
    semanticPurpose: string;
    problemAddressed: string;
    templateDescriptor?: ComponentDescriptor;
  },
): ComponentDescriptor {
  assertSafeRelativePath(discovered.filePath, 'discovered.filePath');
  const base = classification.templateDescriptor;
  const candidate: ComponentDescriptor = {
    $schema: 'https://schemas.uiforge.dev/v1/component-descriptor.json',
    version: '1.0.0',
    id: classification.id,
    name: discovered.name,
    description: classification.description,
    primaryCategory: classification.primaryCategory,
    secondaryCategories: classification.secondaryCategories ?? [],
    family: base?.family ?? 'project-discovered',
    granularity: base?.granularity ?? 'pattern',
    semanticPurpose: classification.semanticPurpose,
    problemAddressed: classification.problemAddressed,
    searchTerms: [
      discovered.name.toLowerCase(),
      classification.primaryCategory,
      ...(base?.searchTerms ?? ['project component']),
    ],
    aliases: base?.aliases ?? [],
    capabilities: base?.capabilities ?? ['existing-project-component'],
    suitableContexts: base?.suitableContexts ?? ['Established brownfield project'],
    discouragedContexts: base?.discouragedContexts ?? ['Unrelated greenfield templates'],
    misuseWarnings: base?.misuseWarnings ?? [
      'Inspect actual source file before assuming accessibility or token compliance.',
    ],
    compatibleVisualDirections: base?.compatibleVisualDirections ?? [],
    directionAdaptationNotes:
      'Existing project implementation; preserve local identity unless refactor is explicitly authorized.',
    contentSlots: base?.contentSlots ?? [
      {
        name: 'children',
        description: 'Uninspected runtime props; verify source AST before editing.',
        required: false,
        acceptedContent: 'Props/children',
      },
    ],
    variants: base?.variants ?? [
      {
        id: 'project-default',
        label: 'Existing Implementation',
        purpose: 'Preserves brownfield behavior.',
      },
    ],
    interactionComplexity: base?.interactionComplexity ?? 'MEDIUM',
    interactionStates: base?.interactionStates ?? [
      {
        state: 'unverified',
        trigger: 'Static AST discovery only',
        visualCue: 'Requires source inspection',
      },
    ],
    compositionRelations: [],
    accessibility: base?.accessibility ?? {
      nativeElementPreferred:
        'Requires source inspection (not inferred from AST component name alone)',
      accessibleNameRequirement: 'Unverified — inspect rendered JSX/HTML and runtime DOM.',
      semanticStructure:
        'Unverified — AST discovery records existence, not accessibility compliance.',
      keyboardInteractions: ['Requires manual keyboard verification on rendered component'],
      focusBehavior: 'Unverified — inspect focus styles in rendered app.',
      screenReaderNotes: 'Unverified — run screen-reader / axe check in browser.',
      touchTargetPolicy: 'Unverified — measure rendered bounding box >= 24x24px (SC 2.5.8).',
      reducedMotionBehavior: 'Unverified — inspect animations/transitions.',
      responsiveIntegrity: 'Unverified — test reflow at 320 CSS px.',
      epistemicClassification: 'MIXED',
      normativeStandards: ['WCAG 2.2 AA'],
      requiresRuntimeVerification: ['Full rendered accessibility & keyboard audit required'],
    },
    responsiveBehavior: 'Unverified — inspect stylesheets for actual responsive rules.',
    tokenDependencies: base?.tokenDependencies ?? {
      color: ['semantic.foreground.primary', 'semantic.surface.canvas'],
      typography: ['semantic.typography.body.size'],
      spacing: ['semantic.space.stack-md'],
      radius: ['semantic.radius.control'],
      elevation: [],
      layout: ['semantic.layout.container-padding'],
      responsive: ['semantic.layout.gutter'],
      motion: ['motion.duration.instant'],
      focus: ['semantic.focus.ring'],
      theme: ['semantic.surface.canvas'],
      noHardcodedValues: true,
    },
    frameworkSupport: [
      {
        framework: 'detected-project-framework',
        status: 'NOT_VERIFIED',
        notes: `Discovered via static AST at ${discovered.filePath}; exportType=${discovered.exportType}.`,
      },
    ],
    stylingSupport: [
      {
        system: discovered.usesCssClasses ? 'css-classes' : 'unclassified',
        status: 'NOT_VERIFIED',
        notes: `hasInlineStyles=${discovered.hasInlineStyles}, usesCssClasses=${discovered.usesCssClasses}.`,
      },
    ],
    runtimeDependencies: [],
    availabilityStatus: 'VERIFIED_PROJECT_COMPONENT',
    verificationStatus: 'REQUIRES_RUNTIME_VERIFICATION',
    sourceProvenance: {
      originType: 'project-discovered',
      implementationPath: discovered.filePath,
      notes:
        'Mapped read-only from Phase 06 DiscoveredComponent AST output without executing code.',
    },
    license: {
      status: 'UNKNOWN',
      obligations: [
        'Confirm project repository license ownership prior to external redistribution.',
      ],
      notes: 'Project-owned source license is not assumed by static discovery.',
    },
    evidenceRefs: [],
    antiPatternRefs: [],
    knownLimitations: [
      'Static AST discovery confirms symbol presence only; accessibility, token usage, and runtime behavior remain unverified.',
    ],
  };
  candidate.metadata = buildDiscoveredComponentMetadata(candidate, discovered.filePath);
  return deepFreeze(throwIfInvalidDescriptor(candidate));
}

let singleton: ComponentRegistry | null = null;

/**
 * Returns the canonical deeply frozen 16-category UIForge ComponentRegistry
 * enriched with validated 17-dimension Phase 10.2 metadata profiles.
 */
export function getCanonicalComponentRegistry(): ComponentRegistry {
  if (!singleton) {
    singleton = new ComponentRegistry(attachCanonicalMetadata(ALL_CANONICAL_COMPONENTS), {
      requireAllCategories: true,
      externalReferences: PHASE02_EXTERNAL_REFERENCES,
    });
  }
  return singleton;
}

export function createComponentRegistry(
  descriptors: ReadonlyArray<ComponentDescriptor>,
  options?: RegistryOptions,
): ComponentRegistry {
  return new ComponentRegistry(descriptors, options);
}

export { CANONICAL_CATEGORIES, CANONICAL_CATEGORY_IDS };
