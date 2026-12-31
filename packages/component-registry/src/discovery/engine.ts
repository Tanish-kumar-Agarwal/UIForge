import {
  DiscoveryQuerySchema,
  ErrorCategory,
  ErrorCode,
  UIForgeError,
  type ComponentDescriptor,
  type ComponentRegistrySnapshot,
  type DiscoveryAlternativeSuggestion,
  type DiscoveryConstraintDiagnostic,
  type DiscoveryMatch,
  type DiscoveryQuery,
  type DiscoveryResult,
  type DiscoveryStatus,
  type MetadataCoverageReport,
} from '@uiforge/contracts';
import { findBlockedExternalMatch } from '../shared/external-ecosystem.js';
import { assertNoDangerousKeys } from '../shared/security.js';
import { evaluateHardConstraints } from './constraints.js';
import {
  expandFunctionalSynonyms,
  normalizeDiscoveryText,
  parseNaturalLanguageQuery,
  tokenizeNormalized,
} from './normalize.js';
import {
  asciiCompare,
  buildDescriptorWordIndex,
  scoreAndExplainCandidate,
  type IndexedDescriptorWords,
} from './scoring.js';

export interface DiscoveryIndex {
  byId: ReadonlyMap<string, ComponentDescriptor>;
  ordered: ReadonlyArray<ComponentDescriptor>;
  wordIndex: ReadonlyMap<string, IndexedDescriptorWords>;
  blockedWarningsForText: (text: string) => string[];
  snapshot: ComponentRegistrySnapshot;
}

export function buildDiscoveryIndex(
  ordered: ReadonlyArray<ComponentDescriptor>,
  snapshot: ComponentRegistrySnapshot,
  blockedWarningsForText: (text: string) => string[],
): DiscoveryIndex {
  const byId = new Map<string, ComponentDescriptor>();
  const wordIndex = new Map<string, IndexedDescriptorWords>();
  for (const d of ordered) {
    byId.set(d.id, d);
    wordIndex.set(d.id, buildDescriptorWordIndex(d));
  }
  return { byId, ordered, wordIndex, blockedWarningsForText, snapshot };
}

function detectConflicts(q: DiscoveryQuery, effectiveCategories: ReadonlySet<string>): string[] {
  const conflicts: string[] = [];
  if (q.excludeCategories && effectiveCategories.size > 0) {
    for (const ex of q.excludeCategories) {
      if (effectiveCategories.has(ex)) {
        conflicts.push(
          `Category '${ex}' appears in both requested categories and excludeCategories.`,
        );
      }
    }
  }
  if (q.ids && q.excludeIds) {
    for (const id of q.ids) {
      if (q.excludeIds.includes(id)) {
        conflicts.push(`Component ID '${id}' appears in both ids and excludeIds.`);
      }
    }
  }
  if (q.requiredFramework && q.excludeFrameworks) {
    const reqFw = q.requiredFramework.trim().toLowerCase();
    if (q.excludeFrameworks.some((f) => f.trim().toLowerCase() === reqFw)) {
      conflicts.push(`Framework '${q.requiredFramework}' is both required and excluded.`);
    }
  }
  if (q.allowedDependencies && q.prohibitedDependencies) {
    const proh = new Set(q.prohibitedDependencies.map((p) => p.trim().toLowerCase()));
    for (const a of q.allowedDependencies) {
      if (proh.has(a.trim().toLowerCase())) {
        conflicts.push(
          `Dependency '${a}' appears in both allowedDependencies and prohibitedDependencies.`,
        );
      }
    }
  }
  if (q.zeroDependenciesOnly && q.allowedDependencies && q.allowedDependencies.length > 0) {
    conflicts.push('zeroDependenciesOnly conflicts with specifying allowedDependencies.');
  }
  return conflicts;
}

/**
 * 7-Stage Deterministic Context-Aware Discovery Engine (Phase 10.3).
 *
 * Stage 1: Input validation & conflict detection
 * Stage 2: Unicode/token normalization + bounded NL parse (structured fields take precedence)
 * Stage 3: Pre-indexed candidate retrieval
 * Stage 4: Non-compensable hard constraint filtering
 * Stage 5: Contextual normalized relevance scoring
 * Stage 6: Explainable result construction
 * Stage 7: Deterministic ASCII tie-broken ordering + honest status classification
 */
export function runDiscoveryPipeline(
  index: DiscoveryIndex,
  rawQuery: DiscoveryQuery,
): DiscoveryResult {
  // Stage 1: Prototype-pollution check & strict Zod validation
  assertNoDangerousKeys(rawQuery, 'discoveryQuery');
  const parsed = DiscoveryQuerySchema.safeParse(rawQuery);
  if (!parsed.success) {
    throw new UIForgeError({
      code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
      category: ErrorCategory.VALIDATION,
      message: `Invalid discovery query: ${parsed.error.issues.map((i) => `${i.path.join('.') || 'root'}: ${i.message}`).join('; ')}`,
      remediationHint: 'Pass a valid Contract 46 DiscoveryQuery payload.',
    });
  }
  const q = parsed.data;

  // Stage 2: Bounded deterministic NL parsing & normalization (structured fields win!)
  const parsedNL = q.naturalLanguageQuery
    ? parseNaturalLanguageQuery(q.naturalLanguageQuery)
    : undefined;

  const queryWarnings: string[] = [];
  for (const t of [q.text, q.naturalLanguageQuery]) {
    if (!t) continue;
    for (const w of index.blockedWarningsForText(t)) {
      if (!queryWarnings.includes(w)) queryWarnings.push(w);
    }
    const direct = findBlockedExternalMatch(t);
    if (direct) {
      const msg = `Blocked Phase 02.5 candidate '${direct.candidateId}' (${direct.name}) was excluded: ${direct.restrictionOrBlockReason ?? 'ineligible'}.`;
      if (!queryWarnings.includes(msg)) queryWarnings.push(msg);
    }
  }

  const effectiveCategories = new Set<string>(
    q.categories && q.categories.length > 0 ? q.categories : (parsedNL?.detectedCategories ?? []),
  );
  const effectiveDirections =
    q.visualDirectionIds && q.visualDirectionIds.length > 0
      ? q.visualDirectionIds
      : q.projectContext?.designDirectionIds && q.projectContext.designDirectionIds.length > 0
        ? q.projectContext.designDirectionIds
        : (parsedNL?.detectedVisualDirections ?? []);
  const effectiveStyles =
    q.visualStyles && q.visualStyles.length > 0
      ? q.visualStyles
      : (parsedNL?.detectedVisualStyles ?? []);
  const effectivePreferredA11y = [
    ...new Set([
      ...(q.preferredAccessibilityCapabilities ?? []),
      ...(parsedNL?.detectedA11yCapabilities ?? []),
    ]),
  ];
  const effectivePreferredResp = [
    ...new Set([...(q.preferredResponsive ?? []), ...(parsedNL?.detectedResponsive ?? [])]),
  ];
  const effectiveExclusions = new Set<string>(parsedNL?.detectedExclusions ?? []);
  const nlExcludedFrameworks = [...effectiveExclusions]
    .filter((e) => e.startsWith('exclude-fw:'))
    .map((e) => e.slice('exclude-fw:'.length));
  const mergedExcludeFrameworks = [
    ...new Set([...(q.excludeFrameworks ?? []), ...nlExcludedFrameworks]),
  ];

  // Build text query tokens from structured text or NL functional phrases (never pollute with raw stopword prose!)
  const rawTextSource = q.text
    ? q.text
    : parsedNL && parsedNL.detectedFunctionalTerms.length > 0
      ? parsedNL.detectedFunctionalTerms.join(' ')
      : parsedNL &&
          effectiveCategories.size === 0 &&
          effectiveDirections.length === 0 &&
          effectiveStyles.length === 0 &&
          effectivePreferredA11y.length === 0 &&
          effectivePreferredResp.length === 0 &&
          !parsedNL.detectedFrameworks.length &&
          !parsedNL.detectedStylingSystems.length &&
          !parsedNL.ambiguities.length
        ? parsedNL.unparsedTerms.join(' ')
        : '';

  const effectiveTextTokens = tokenizeNormalized(rawTextSource);
  const expandedPhrases = rawTextSource ? expandFunctionalSynonyms(rawTextSource) : [];

  const installedDeps = new Set(
    (q.projectContext?.installedDependencies ?? []).map((p) => p.trim().toLowerCase()),
  );

  // Short-circuit quarantined Phase 02.5 candidate queries honestly (never masquerade unrelated items as blocked vendor!)
  if (queryWarnings.length > 0) {
    return {
      $schema: 'https://schemas.uiforge.dev/v1/component-discovery-result.json',
      discoveryVersion: '1.0.0',
      status: 'NO_COMPATIBLE_COMPONENTS',
      registryId: index.snapshot.registryId,
      registryHash: index.snapshot.registryHash,
      totalCandidatesEvaluated: index.ordered.length,
      totalMatched: 0,
      returnedCount: 0,
      excludedCount: index.ordered.length,
      matches: [],
      eliminatedByConstraint: [
        {
          constraint: 'quarantinedSource',
          eliminatedCount: index.ordered.length,
          reason: queryWarnings.join(' '),
        },
      ],
      conflicts: [],
      missingInformation: [],
      alternativeSuggestions: [
        {
          strategy: 'search-approved-generic-pattern',
          description:
            'Re-query using functional intent or category (without referencing the blocked Phase 02.5 vendor/package) to discover eligible UIForge descriptors.',
          relaxesMandatoryConstraint: false,
          requiresUserApproval: false,
        },
      ],
      queryWarnings,
      ...(parsedNL ? { parsedNaturalLanguage: parsedNL } : {}),
      determinismNote:
        'Deterministic quarantined-source fail-closed response; blocked candidates never produce eligible results.',
    };
  }

  // Check contradictions BEFORE candidate scanning
  const conflicts = detectConflicts(q, effectiveCategories);
  if (conflicts.length > 0) {
    return {
      $schema: 'https://schemas.uiforge.dev/v1/component-discovery-result.json',
      discoveryVersion: '1.0.0',
      status: 'CONFLICTING_CONSTRAINTS',
      registryId: index.snapshot.registryId,
      registryHash: index.snapshot.registryHash,
      totalCandidatesEvaluated: 0,
      totalMatched: 0,
      returnedCount: 0,
      excludedCount: index.ordered.length,
      matches: [],
      eliminatedByConstraint: [
        {
          constraint: 'conflictingFilters',
          eliminatedCount: index.ordered.length,
          reason: conflicts.join(' '),
        },
      ],
      conflicts,
      missingInformation: [],
      alternativeSuggestions: [
        {
          strategy: 'resolve-conflict',
          description:
            'Remove contradictory inclusion/exclusion pairs before re-running discovery.',
          relaxesMandatoryConstraint: false,
          requiresUserApproval: true,
        },
      ],
      queryWarnings,
      ...(parsedNL ? { parsedNaturalLanguage: parsedNL } : {}),
      determinismNote: 'Deterministic ASCII ID tie-break; conflicts never silently resolved.',
    };
  }

  // Detect insufficient query context (completely empty query with zero signals)
  const hasAnySignal = Boolean(
    q.ids?.length ||
    effectiveCategories.size > 0 ||
    effectiveTextTokens.length > 0 ||
    q.aliases?.length ||
    q.tags?.length ||
    q.requiredCapabilities?.length ||
    q.preferredCapabilities?.length ||
    effectiveDirections.length > 0 ||
    effectiveStyles.length > 0 ||
    q.requiredFramework ||
    q.preferredFramework ||
    Boolean(parsedNL?.detectedFrameworks.length) ||
    Boolean(mergedExcludeFrameworks.length) ||
    q.stylingSystem ||
    Boolean(parsedNL?.detectedStylingSystems.length) ||
    q.requiredAccessibilityCapabilities?.length ||
    effectivePreferredA11y.length > 0 ||
    q.requiredResponsive?.length ||
    effectivePreferredResp.length > 0 ||
    q.zeroDependenciesOnly ||
    q.noCarousels ||
    q.noAnimationRequired ||
    q.noDarkOnly ||
    q.noUnverifiedSources ||
    q.noExternalAssets ||
    q.strictAccessibilityVerification ||
    q.availabilityStatus?.length ||
    q.allowedLicenseStatuses?.length ||
    q.projectContext,
  );
  if (!hasAnySignal) {
    return {
      $schema: 'https://schemas.uiforge.dev/v1/component-discovery-result.json',
      discoveryVersion: '1.0.0',
      status: 'INSUFFICIENT_QUERY_CONTEXT',
      registryId: index.snapshot.registryId,
      registryHash: index.snapshot.registryHash,
      totalCandidatesEvaluated: index.ordered.length,
      totalMatched: 0,
      returnedCount: 0,
      excludedCount: 0,
      matches: [],
      eliminatedByConstraint: [],
      conflicts: [],
      missingInformation: [
        'No categories, functional query terms, capabilities, framework, or design constraints were supplied.',
        ...(parsedNL?.unparsedTerms.length
          ? [`Unrecognized query terms: ${parsedNL.unparsedTerms.join(', ')}.`]
          : []),
      ],
      alternativeSuggestions: [
        {
          strategy: 'add-functional-intent',
          description:
            'Supply categories (e.g., forms, tables, navigation), text keywords, or requiredCapabilities.',
          relaxesMandatoryConstraint: false,
          requiresUserApproval: false,
        },
      ],
      queryWarnings,
      ...(parsedNL ? { parsedNaturalLanguage: parsedNL } : {}),
      determinismNote:
        'Deterministic ASCII ID tie-break; never fabricates filler results for empty queries.',
    };
  }

  // Stage 3 & 4: Candidate retrieval & hard constraint filtering
  const eliminatedCounts = new Map<string, { count: number; sampleReason: string }>();
  const recordElim = (constraint: string, reason: string): void => {
    const prev = eliminatedCounts.get(constraint);
    if (prev) prev.count++;
    else eliminatedCounts.set(constraint, { count: 1, sampleReason: reason });
  };

  const scoredCandidates: Array<{
    descriptor: ComponentDescriptor;
    score: DiscoveryMatch['score'];
    explanation: DiscoveryMatch['explanation'];
  }> = [];
  let excludedCount = 0;

  // Apply explicit `requiredFramework` from query only; NL-detected framework acts as soft preference unless set explicitly
  // (preventing overly brittle NL false-zeros while keeping structured `requiredFramework` 100% hard!)
  const effectiveQuery: DiscoveryQuery = {
    ...q,
    ...(mergedExcludeFrameworks.length > 0 ? { excludeFrameworks: mergedExcludeFrameworks } : {}),
    ...(q.preferredFramework || !parsedNL?.detectedFrameworks[0]
      ? {}
      : { preferredFramework: parsedNL.detectedFrameworks[0] }),
    ...(q.stylingSystem || !parsedNL?.detectedStylingSystems[0]
      ? {}
      : { stylingSystem: parsedNL.detectedStylingSystems[0] }),
  };

  const scoringCtx = {
    query: effectiveQuery,
    effectiveTextTokens,
    expandedPhrases,
    effectiveCategories,
    effectiveDirections,
    effectiveStyles,
    effectivePreferredA11y,
    effectivePreferredResp,
    installedDeps,
  };

  for (const d of index.ordered) {
    const filter = evaluateHardConstraints(
      d,
      effectiveQuery,
      installedDeps,
      effectiveCategories,
      effectiveExclusions,
    );
    if (!filter.passed) {
      excludedCount++;
      recordElim(filter.eliminatedBy ?? 'hardConstraint', filter.eliminatedReason ?? 'Eliminated.');
      continue;
    }

    const idx = index.wordIndex.get(d.id) ?? buildDescriptorWordIndex(d);
    const { score, explanation, matchesTextSignal } = scoreAndExplainCandidate(
      d,
      idx,
      scoringCtx,
      filter.frameworkCompatibilityNote,
    );

    // If user explicitly searched structured `text` (or unparsed NL terms with no category match), drop zero-match noise
    if (effectiveTextTokens.length > 0 && !matchesTextSignal) {
      excludedCount++;
      recordElim('textRelevance', `Did not match search terms '${effectiveTextTokens.join(' ')}'.`);
      continue;
    }

    scoredCandidates.push({ descriptor: d, score, explanation });
  }

  // Optional composition-neighbor expansion (never violates exclusions or hard constraints!)
  if (q.includeCompositionNeighbors && scoredCandidates.length > 0) {
    const present = new Set(scoredCandidates.map((c) => c.descriptor.id));
    const seedDescriptors = scoredCandidates.map((c) => c.descriptor);
    for (const parent of seedDescriptors) {
      for (const rel of parent.compositionRelations) {
        if (present.has(rel.targetId)) continue;
        const target = index.byId.get(rel.targetId);
        if (!target) continue;
        const filter = evaluateHardConstraints(
          target,
          { ...effectiveQuery, ids: undefined, categories: undefined },
          installedDeps,
          new Set(),
          effectiveExclusions,
        );
        if (!filter.passed) continue;
        const idx = index.wordIndex.get(target.id) ?? buildDescriptorWordIndex(target);
        const { score, explanation } = scoreAndExplainCandidate(
          target,
          idx,
          {
            ...scoringCtx,
            effectiveTextTokens: [],
            expandedPhrases: [],
            effectiveCategories: new Set(),
          },
          filter.frameworkCompatibilityNote,
        );
        present.add(target.id);
        scoredCandidates.push({
          descriptor: target,
          score: { ...score, totalScore: Math.round(score.totalScore * 0.7 * 10000) / 10000 },
          explanation: {
            ...explanation,
            matchReasons: [
              ...explanation.matchReasons,
              `compositionNeighbor:${parent.id}(${rel.relation})`,
            ],
          },
        });
      }
    }
  }

  // Stage 7: Deterministic sorting (score DESC, exactIdentityTier DESC, ASCII id ASC)
  scoredCandidates.sort((a, b) => {
    if (b.score.totalScore !== a.score.totalScore) return b.score.totalScore - a.score.totalScore;
    if (b.score.exactIdentityTier !== a.score.exactIdentityTier) {
      return b.score.exactIdentityTier - a.score.exactIdentityTier;
    }
    return asciiCompare(a.descriptor.id, b.descriptor.id);
  });

  const totalMatched = scoredCandidates.length;
  const limited = scoredCandidates.slice(0, q.maxResults);
  const matches: DiscoveryMatch[] = limited.map((c, i) => ({
    descriptor: c.descriptor,
    rank: i + 1,
    score: c.score,
    explanation: c.explanation,
  }));

  const eliminatedByConstraint: DiscoveryConstraintDiagnostic[] = [...eliminatedCounts.entries()]
    .sort((a, b) => asciiCompare(a[0], b[0]))
    .map(([constraint, data]) => ({
      constraint,
      eliminatedCount: data.count,
      reason: data.sampleReason,
    }));

  const missingInformation: string[] = [];
  if (parsedNL?.ambiguities.length) missingInformation.push(...parsedNL.ambiguities);
  if (parsedNL?.unparsedTerms.length) {
    missingInformation.push(
      `Unrecognized query tokens ignored: ${parsedNL.unparsedTerms.join(', ')}.`,
    );
  }

  const alternativeSuggestions: DiscoveryAlternativeSuggestion[] = [];
  let status: DiscoveryStatus = 'RESULTS_FOUND';

  if (totalMatched === 0) {
    status = 'NO_COMPATIBLE_COMPONENTS';
    if (eliminatedCounts.has('strictAccessibilityVerification')) {
      alternativeSuggestions.push({
        strategy: 'relax-strict-runtime-a11y',
        description:
          'Canonical Phase 10.1–10.3 descriptors carry static metadata only (runtimeVerified=false). Disabling strictAccessibilityVerification returns candidates with documented static requirements awaiting browser audit.',
        relaxesMandatoryConstraint: true,
        requiresUserApproval: true,
      });
    }
    if (eliminatedCounts.has('zeroDependenciesOnly')) {
      alternativeSuggestions.push({
        strategy: 'allow-optional-dependencies',
        description:
          'One or more candidates were excluded for declaring optional external packages. Reviewing optional packages requires explicit approval.',
        relaxesMandatoryConstraint: true,
        requiresUserApproval: true,
      });
    }
    if (eliminatedCounts.has('noUnverifiedSources')) {
      alternativeSuggestions.push({
        strategy: 'inspect-static-descriptors',
        description:
          'All canonical entries remain STATIC_METADATA_VERIFIED (no executable code). Review licensing/verification requirements if metadata descriptors are acceptable.',
        relaxesMandatoryConstraint: true,
        requiresUserApproval: true,
      });
    }
    if (alternativeSuggestions.length === 0) {
      alternativeSuggestions.push({
        strategy: 'broaden-search-terms',
        description:
          'Try broader functional terms or remove optional secondary filters while keeping mandatory constraints active.',
        relaxesMandatoryConstraint: false,
        requiresUserApproval: false,
      });
    }
  } else if (matches.every((m) => m.explanation.dependencyStatus === 'APPROVAL_REQUIRED')) {
    status = 'APPROVAL_REQUIRED';
    alternativeSuggestions.push({
      strategy: 'approve-required-dependency',
      description:
        'All matched candidates require uninstalled external packages. Obtain explicit user approval before installation.',
      relaxesMandatoryConstraint: false,
      requiresUserApproval: true,
    });
  } else if (totalMatched <= 2 && matches.every((m) => m.score.totalScore < 0.45)) {
    status = 'LIMITED_MATCHES';
  }

  return {
    $schema: 'https://schemas.uiforge.dev/v1/component-discovery-result.json',
    discoveryVersion: '1.0.0',
    status,
    registryId: index.snapshot.registryId,
    registryHash: index.snapshot.registryHash,
    totalCandidatesEvaluated: index.ordered.length,
    totalMatched,
    returnedCount: matches.length,
    excludedCount,
    matches,
    eliminatedByConstraint,
    conflicts: [],
    missingInformation,
    alternativeSuggestions,
    queryWarnings,
    ...(parsedNL ? { parsedNaturalLanguage: parsedNL } : {}),
    determinismNote:
      'Deterministic ordering: normalized weighted score DESC, exactIdentityTier DESC, ASCII component ID ASC.',
  };
}

/**
 * Computes honest structural vs verified-factual vs unknown coverage metrics across a registry.
 */
export function computeMetadataCoverageReport(
  descriptors: ReadonlyArray<ComponentDescriptor>,
): MetadataCoverageReport {
  const dims = [
    'id',
    'name',
    'category',
    'source',
    'sourceVersion',
    'license',
    'framework',
    'dependencies',
    'stylingRequirements',
    'props',
    'variants',
    'responsive',
    'accessibilityStatus',
    'complexity',
    'visualPreview',
    'usageExamples',
    'compatibilityConstraints',
  ];
  const structuralDimensionCoverage: Record<string, number> = Object.fromEntries(
    dims.map((d) => [d, 0]),
  );

  let fullyStructurallyCompleteCount = 0;
  let verifiedSourceCount = 0;
  let verifiedLicenseCount = 0;
  let externalRefsVerifiedCount = 0;
  let externalRefsUnverifiedVersionCount = 0;
  let frameworkAgnosticPatternCount = 0;
  let verifiedImplementationFrameworkCount = 0;
  let propsProposedCount = 0;
  let propsVerifiedExecutableCount = 0;
  let variantsStructuredCount = 0;
  let actualScreenshotCount = 0;
  let illustrativePreviewCount = 0;
  let unavailableScreenshotCount = 0;
  let executableExampleCount = 0;
  let frameworkNeutralExampleCount = 0;
  let runtimeA11yVerifiedCount = 0;
  let unknownSourceVersionCount = 0;
  let unverifiedLicenseCount = 0;
  let unverifiedResponsiveCount = 0;

  for (const d of descriptors) {
    const m = d.metadata;
    if (!m) continue;
    let presentAll = true;
    const checks: ReadonlyArray<readonly [string, boolean]> = [
      ['id', Boolean(d.id && m.identity.stable)],
      ['name', Boolean(d.name && m.naming.machineName)],
      ['category', Boolean(d.primaryCategory && m.functionalClassifications.length > 0)],
      ['source', Boolean(m.sourceRecord.sourceReferences.length > 0)],
      ['sourceVersion', Boolean(m.sourceVersion.catalogueRevision)],
      ['license', Boolean(m.licensing.consumptionPermissions.length > 0)],
      ['framework', m.frameworkCompatibility.frameworks.length > 0],
      ['dependencies', Boolean(m.dependencyProfile)],
      ['stylingRequirements', m.stylingRequirements.declaredTokenRoleCount > 0],
      ['props', m.props.length > 0],
      ['variants', d.variants.length > 0 && Boolean(m.variantDimensions)],
      ['responsive', Boolean(m.responsive.narrowContainerAdaptation)],
      ['accessibilityStatus', Boolean(m.accessibilityStatus.status)],
      ['complexity', Boolean(m.complexity.dimensions)],
      ['visualPreview', Boolean(m.visualPreview.status)],
      ['usageExamples', m.usageExamples.length > 0],
      ['compatibilityConstraints', m.compatibilityConstraints.length > 0],
    ];
    for (const [k, ok] of checks) {
      if (ok) structuralDimensionCoverage[k] = (structuralDimensionCoverage[k] ?? 0) + 1;
      else presentAll = false;
    }
    if (presentAll) fullyStructurallyCompleteCount++;

    if (
      m.sourceRecord.verificationStatus === 'STATIC_METADATA_VERIFIED' ||
      m.sourceRecord.verificationStatus === 'EXTERNALLY_VERIFIED'
    ) {
      verifiedSourceCount++;
    }
    if (
      m.licensing.verificationStatus === 'VERIFIED' ||
      m.licensing.verificationStatus === 'SNAPSHOT_VERIFIED'
    ) {
      verifiedLicenseCount++;
    } else {
      unverifiedLicenseCount++;
    }
    externalRefsVerifiedCount += m.sourceVersion.externalSourceVersions.length;
    externalRefsUnverifiedVersionCount += m.sourceVersion.externalSourceVersions.filter(
      (v) => v.versionStatus === 'UNVERIFIED_LATEST' || v.versionStatus === 'UNKNOWN',
    ).length;
    if (
      m.sourceVersion.versionStatus === 'UNKNOWN' ||
      m.sourceVersion.versionStatus === 'UNVERIFIED_LATEST'
    ) {
      unknownSourceVersionCount++;
    }
    if (m.frameworkCompatibility.conceptualPortability === 'FRAMEWORK_AGNOSTIC') {
      frameworkAgnosticPatternCount++;
    }
    if (
      m.frameworkCompatibility.frameworks.some(
        (f) => f.compatibilityClass === 'VERIFIED_IMPLEMENTATION',
      )
    ) {
      verifiedImplementationFrameworkCount++;
    }
    for (const p of m.props) {
      if (p.verificationStatus === 'VERIFIED_IMPLEMENTATION') propsVerifiedExecutableCount++;
      else propsProposedCount++;
    }
    variantsStructuredCount++;
    if (
      m.visualPreview.status === 'VERIFIED_LOCAL' ||
      m.visualPreview.status === 'UI_FORGE_SPECIMEN'
    ) {
      actualScreenshotCount++;
    } else if (m.visualPreview.status === 'ILLUSTRATIVE_PREVIEW') {
      illustrativePreviewCount++;
    } else {
      unavailableScreenshotCount++;
    }
    for (const ex of m.usageExamples) {
      if (ex.classification === 'VERIFIED_EXECUTABLE') executableExampleCount++;
      else frameworkNeutralExampleCount++;
    }
    if (m.accessibilityStatus.runtimeVerified) runtimeA11yVerifiedCount++;
    if (m.responsive.verificationStatus === 'UNVERIFIED') unverifiedResponsiveCount++;
  }

  return {
    $schema: 'https://schemas.uiforge.dev/v1/component-metadata-coverage.json',
    totalComponents: descriptors.length,
    structuralDimensionCoverage,
    fullyStructurallyCompleteCount,
    verifiedSourceCount,
    verifiedLicenseCount,
    externalRefsVerifiedCount,
    externalRefsUnverifiedVersionCount,
    frameworkAgnosticPatternCount,
    verifiedImplementationFrameworkCount,
    propsProposedCount,
    propsVerifiedExecutableCount,
    variantsStructuredCount,
    actualScreenshotCount,
    illustrativePreviewCount,
    unavailableScreenshotCount,
    executableExampleCount,
    frameworkNeutralExampleCount,
    runtimeA11yVerifiedCount,
    unknownValuesSummary: {
      unknownSourceVersionCount,
      unverifiedExternalPackageVersions: externalRefsUnverifiedVersionCount,
      unverifiedLicenseCount,
      unavailableScreenshots: unavailableScreenshotCount,
      runtimeA11yUnverified: descriptors.length - runtimeA11yVerifiedCount,
      unverifiedResponsiveCount,
      executableCodeShipped: 0,
    },
  };
}

/**
 * Convenience guard verifying normalized text has no hidden control characters.
 */
export function hasSafeQueryText(text: string): boolean {
  return !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(text) && normalizeDiscoveryText(text).length > 0;
}
