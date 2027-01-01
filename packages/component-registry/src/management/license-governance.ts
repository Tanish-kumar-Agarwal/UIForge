import type {
  AttributionLedgerEntry,
  ComponentId,
  LicenseEvaluationRecord,
} from '@uiforge/contracts';
import {
  PHASE02_EXTERNAL_REFERENCES,
  findBlockedExternalMatch,
  isExternalCandidateBlocked,
} from '../shared/external-ecosystem.js';
import { deepFreeze, sha256 } from '../shared/security.js';
import type { SafeNormalizedFile } from './source-security.js';

export const DEFAULT_LICENSE_POLICY_VERSION = '2026-phase02.5-v1';

export interface LicensePolicyConfig {
  policyVersion: string;
  approvedSpdx: ReadonlySet<string>;
  conditionalSpdx: ReadonlySet<string>;
  prohibitedSpdxPatterns: ReadonlyArray<RegExp>;
  allowReferenceOnlyAsExecutable: boolean;
  requireLicenseFileForExternal: boolean;
  allowRestrictedOptional: boolean;
}

export const DEFAULT_LICENSE_POLICY: Readonly<LicensePolicyConfig> = deepFreeze({
  policyVersion: DEFAULT_LICENSE_POLICY_VERSION,
  approvedSpdx: new Set([
    'MIT',
    'Apache-2.0',
    'ISC',
    'BSD-2-Clause',
    'BSD-3-Clause',
    '0BSD',
    'CC0-1.0',
  ]),
  conditionalSpdx: new Set(['MPL-2.0', 'OFL-1.1']),
  prohibitedSpdxPatterns: [
    /\bGPL\b/i,
    /\bAGPL\b/i,
    /\bLGPL\b/i,
    /\bSSPL\b/i,
    /\bBUSL\b/i,
    /\bCOMMERCIAL\b/i,
    /\bPROPRIETARY\b/i,
    /\bUNLICENSED\b/i,
    /\bNO-LICENSE\b/i,
  ],
  allowReferenceOnlyAsExecutable: false,
  requireLicenseFileForExternal: true,
  allowRestrictedOptional: false,
});

const LEGAL_DISCLAIMER =
  'Automated SPDX and Phase 02.5 policy check only; this result does NOT constitute legal advice or automated legal certification.';

const RESTRICTED_CANDIDATE_IDS: ReadonlySet<string> = new Set(
  PHASE02_EXTERNAL_REFERENCES.filter((r) => r.scorecardEligibility === 'RESTRICTED').map(
    (r) => r.candidateId,
  ),
);

const REFERENCE_ONLY_CANDIDATE_IDS: ReadonlySet<string> = new Set(
  PHASE02_EXTERNAL_REFERENCES.filter((r) => r.consumptionMode === 'REFERENCE_ONLY').map(
    (r) => r.candidateId,
  ),
);

/**
 * Parses SPDX identifiers and AND/OR/WITH boolean operators honestly without claiming
 * legal certification.
 */
export function parseSpdxExpression(expression: string): {
  tokens: string[];
  identifiers: string[];
  operator: 'SINGLE' | 'AND' | 'OR' | 'COMPOUND' | 'UNKNOWN';
} {
  const cleaned = expression.trim();
  if (!cleaned) return { tokens: [], identifiers: [], operator: 'UNKNOWN' };
  const rawTokens = cleaned
    .replace(/\(/g, ' ( ')
    .replace(/\)/g, ' ) ')
    .split(/\s+/)
    .filter(Boolean);
  const ops = new Set(['AND', 'OR', 'WITH']);
  const identifiers = rawTokens.filter((t) => !ops.has(t.toUpperCase()) && t !== '(' && t !== ')');
  const hasAnd = rawTokens.some((t) => t.toUpperCase() === 'AND');
  const hasOr = rawTokens.some((t) => t.toUpperCase() === 'OR');
  const operator =
    identifiers.length === 0
      ? 'UNKNOWN'
      : hasAnd && hasOr
        ? 'COMPOUND'
        : hasAnd
          ? 'AND'
          : hasOr
            ? 'OR'
            : 'SINGLE';
  return { tokens: rawTokens, identifiers, operator };
}

function classifySingleSpdx(
  id: string,
  policy: LicensePolicyConfig,
): 'APPROVED' | 'CONDITIONAL' | 'PROHIBITED' | 'UNKNOWN' {
  const trimmed = id.trim();
  if (policy.prohibitedSpdxPatterns.some((re) => re.test(trimmed))) return 'PROHIBITED';
  if (policy.approvedSpdx.has(trimmed)) return 'APPROVED';
  if (policy.conditionalSpdx.has(trimmed)) return 'CONDITIONAL';
  return 'UNKNOWN';
}

export interface EvaluateLicenseInput {
  implementationId: string;
  canonicalComponentId?: ComponentId;
  sourceId: string;
  sourceName: string;
  sourceRevision: string;
  repositoryUrl?: string;
  candidateId?: string;
  packageName?: string;
  isOwnedOriginal: boolean;
  isExternalSource: boolean;
  declaredSpdxExpression: string;
  packageLicense?: string;
  consumptionMode: AttributionLedgerEntry['consumptionMode'];
  copyrightNotices?: ReadonlyArray<string>;
  manifestReferences?: ReadonlyArray<string>;
  importSpecifiers?: ReadonlyArray<string>;
  files: ReadonlyArray<SafeNormalizedFile>;
  policy?: LicensePolicyConfig;
  allowRestrictedOptional?: boolean;
  reservedFontNamePreserved?: boolean;
  mplDevOnly?: boolean;
}

/**
 * Evaluates source, package, file, asset, and font licenses against policy + authoritative
 * Phase 02.4/02.5 governance (blocking all 7 quarantined sources against alias/rename/nested-import
 * bypasses) and emits a surviving AttributionLedgerEntry array.
 */
export function evaluateLicenseAndAttribution(
  input: EvaluateLicenseInput,
): LicenseEvaluationRecord {
  const policy = input.policy ?? DEFAULT_LICENSE_POLICY;
  const allowRestricted = input.allowRestrictedOptional ?? policy.allowRestrictedOptional;
  const blockingReasons: string[] = [];
  const conditions: string[] = [];
  const conflictingSignals: string[] = [];
  let quarantineMatchedCandidateId: string | undefined;
  let restrictedMatchedCandidateId: string | undefined;
  let aliasMatchDetected = false;

  // 1. Check ALL alias/rename/nested-import surfaces against 7 quarantined Phase 02.5 Tier 5 sources!
  const probeStrings: Array<{ label: string; value: string }> = [
    { label: 'sourceName', value: input.sourceName },
    { label: 'sourceId', value: input.sourceId },
    ...(input.candidateId ? [{ label: 'candidateId', value: input.candidateId }] : []),
    ...(input.repositoryUrl ? [{ label: 'repositoryUrl', value: input.repositoryUrl }] : []),
    ...(input.packageName ? [{ label: 'packageName', value: input.packageName }] : []),
    ...(input.manifestReferences ?? []).map((v, i) => ({ label: `manifestRef[${i}]`, value: v })),
    ...(input.importSpecifiers ?? []).map((v, i) => ({ label: `import[${i}]`, value: v })),
    ...input.files.map((f) => ({ label: `file:${f.relativePath}`, value: f.relativePath })),
  ];

  // Also scan source file headers/comments (first 2 KiB) for aliased upstream attribution markers!
  for (const f of input.files) {
    if (f.role === 'asset' || f.role === 'font') continue;
    const head = f.bytes.subarray(0, 2048).toString('utf8');
    if (head.trim()) {
      probeStrings.push({ label: `header:${f.relativePath}`, value: head });
    }
  }

  for (const probe of probeStrings) {
    if (isExternalCandidateBlocked(probe.value)) {
      quarantineMatchedCandidateId = probe.value.trim();
      blockingReasons.push(
        `Quarantined Phase 02.5 Tier 5 source matched directly via ${probe.label}: '${probe.value}'.`,
      );
      break;
    }
    const matched = findBlockedExternalMatch(probe.value);
    if (matched) {
      quarantineMatchedCandidateId = matched.candidateId;
      aliasMatchDetected = probe.label !== 'candidateId';
      blockingReasons.push(
        `Quarantined Phase 02.5 Tier 5 source '${matched.candidateId}' (${matched.name}) blocked via ${probe.label}: ${matched.restrictionOrBlockReason ?? 'ineligible'}.`,
      );
      break;
    }
  }

  // 2. Check restricted optional (e.g., OS-DASH-05) & reference-only (e.g., OS-A11Y-08, OS-D2C-05)
  for (const probe of probeStrings) {
    const upper = probe.value.toUpperCase();
    for (const rid of RESTRICTED_CANDIDATE_IDS) {
      if (
        upper.includes(rid) ||
        (rid === 'OS-DASH-05' && /react[-_ ]?grid[-_ ]?layout/i.test(probe.value))
      ) {
        restrictedMatchedCandidateId = rid;
      }
    }
    for (const refId of REFERENCE_ONLY_CANDIDATE_IDS) {
      if (upper.includes(refId)) {
        if (!policy.allowReferenceOnlyAsExecutable && input.consumptionMode !== 'REFERENCE_ONLY') {
          blockingReasons.push(
            `Reference-only source '${refId}' matched via ${probe.label}; copying or importing as executable code is prohibited.`,
          );
        }
      }
    }
  }

  if (restrictedMatchedCandidateId) {
    const ref = PHASE02_EXTERNAL_REFERENCES.find(
      (r) => r.candidateId === restrictedMatchedCandidateId,
    );
    const msg = `Restricted Phase 02.5 source '${restrictedMatchedCandidateId}' (${ref?.name ?? 'unknown'}): ${ref?.restrictionOrBlockReason ?? 'requires explicit verification.'}`;
    if (!allowRestricted) {
      blockingReasons.push(`${msg} (explicit approval/allowRestrictedOptional required).`);
    } else {
      conditions.push(msg);
    }
  }

  if (input.consumptionMode === 'REFERENCE_ONLY' && !policy.allowReferenceOnlyAsExecutable) {
    blockingReasons.push(
      'Consumption mode REFERENCE_ONLY permits study/research only, not executable ingestion.',
    );
  }
  if (input.consumptionMode === 'BLOCKED') {
    blockingReasons.push('Consumption mode is explicitly BLOCKED.');
  }

  // 3. Parse source SPDX expression & detect conflicts with packageLicense
  const parsed = parseSpdxExpression(input.declaredSpdxExpression);
  const idClasses = parsed.identifiers.map((id) => ({
    id,
    cls: classifySingleSpdx(id, policy),
  }));

  let spdxDisposition: 'APPROVED' | 'CONDITIONAL' | 'PROHIBITED' | 'UNKNOWN' = 'UNKNOWN';
  if (parsed.operator === 'UNKNOWN' || idClasses.length === 0) {
    spdxDisposition = 'UNKNOWN';
    blockingReasons.push(
      `Missing or unparseable SPDX license expression: '${input.declaredSpdxExpression}'.`,
    );
  } else if (parsed.operator === 'OR') {
    // Dual-license OR: allow if at least one branch is approved or conditional (still note review)
    if (idClasses.some((x) => x.cls === 'APPROVED')) {
      spdxDisposition = 'APPROVED';
      if (idClasses.some((x) => x.cls === 'PROHIBITED' || x.cls === 'UNKNOWN')) {
        conditions.push(
          `Dual-license OR expression '${input.declaredSpdxExpression}' contains non-approved branch; document selected permissive branch explicitly.`,
        );
      }
    } else if (idClasses.some((x) => x.cls === 'CONDITIONAL')) {
      spdxDisposition = 'CONDITIONAL';
      conditions.push(
        `Dual-license OR expression requires selecting conditional branch '${input.declaredSpdxExpression}'.`,
      );
    } else {
      spdxDisposition = idClasses.some((x) => x.cls === 'PROHIBITED') ? 'PROHIBITED' : 'UNKNOWN';
    }
  } else {
    // SINGLE, AND, or COMPOUND: every identifier matters (fail closed!)
    if (idClasses.some((x) => x.cls === 'PROHIBITED')) spdxDisposition = 'PROHIBITED';
    else if (idClasses.some((x) => x.cls === 'UNKNOWN')) spdxDisposition = 'UNKNOWN';
    else if (idClasses.some((x) => x.cls === 'CONDITIONAL')) spdxDisposition = 'CONDITIONAL';
    else spdxDisposition = 'APPROVED';
  }

  if (spdxDisposition === 'PROHIBITED') {
    blockingReasons.push(
      `Prohibited or commercial license expression '${input.declaredSpdxExpression}' blocked by policy '${policy.policyVersion}'.`,
    );
  } else if (spdxDisposition === 'UNKNOWN') {
    blockingReasons.push(
      `Unrecognized license '${input.declaredSpdxExpression}' requires explicit legal/user approval.`,
    );
  } else if (spdxDisposition === 'CONDITIONAL') {
    if (parsed.identifiers.includes('MPL-2.0')) {
      if (input.mplDevOnly === false) {
        blockingReasons.push(
          'MPL-2.0 source marked for production bundling without counsel clearance (Phase 02.5 Finding C17/C37).',
        );
      } else {
        conditions.push(
          'MPL-2.0 weak file-level copyleft notice obligation applies; keep dev-only or preserve source notices and counsel review.',
        );
      }
    }
    if (parsed.identifiers.includes('OFL-1.1')) {
      if (input.reservedFontNamePreserved === false) {
        blockingReasons.push(
          'SIL OFL 1.1 modified font violates Reserved Font Name (RFN) Clause 3 — rename family or distribute unchanged.',
        );
      } else {
        conditions.push(
          'SIL OFL 1.1 font obligation: preserve copyright/OFL text and respect Reserved Font Name (RFN) Clause 3.',
        );
      }
    }
  }

  if (
    input.packageLicense &&
    input.packageLicense.trim().toLowerCase() !== input.declaredSpdxExpression.trim().toLowerCase()
  ) {
    conflictingSignals.push(
      `Declared source license '${input.declaredSpdxExpression}' differs from package license '${input.packageLicense}'.`,
    );
    const pkgCls = classifySingleSpdx(input.packageLicense, policy);
    if (pkgCls === 'PROHIBITED' || pkgCls === 'UNKNOWN') {
      blockingReasons.push(
        `Conflicting package license '${input.packageLicense}' is ${pkgCls} and cannot be overridden by source license '${input.declaredSpdxExpression}'.`,
      );
    }
  }

  // 4. Separate file-specific, asset, and font licenses from repo/package license!
  const fileSpecificLicenses: Record<string, string> = {};
  const assetLicenses: Record<string, string> = {};
  const fontLicenses: Record<string, string> = {};
  let hasLicenseFile = false;

  for (const f of input.files) {
    if (f.role === 'license') hasLicenseFile = true;
    const fileLic = f.declaredLicense?.trim();
    if (f.role === 'font') {
      if (!fileLic) {
        fontLicenses[f.relativePath] = 'UNKNOWN';
        conflictingSignals.push(
          `Bundled font '${f.relativePath}' has no explicit font license (repo license does not automatically cover fonts).`,
        );
        blockingReasons.push(
          `Missing explicit font license for '${f.relativePath}' (SIL OFL 1.1 / RFN verification required).`,
        );
      } else {
        fontLicenses[f.relativePath] = fileLic;
        const fc = classifySingleSpdx(fileLic, policy);
        if (fc === 'PROHIBITED' || fc === 'UNKNOWN') {
          blockingReasons.push(`Font '${f.relativePath}' has ${fc} license '${fileLic}'.`);
        } else if (fileLic === 'OFL-1.1') {
          conditions.push(`Font '${f.relativePath}' requires OFL-1.1 notice and RFN compliance.`);
        }
      }
      continue;
    }
    if (f.role === 'asset') {
      if (!fileLic && input.isExternalSource) {
        assetLicenses[f.relativePath] = 'UNKNOWN';
        conflictingSignals.push(
          `External asset '${f.relativePath}' lacks an explicit asset license (repo license does not cover bundled assets automatically).`,
        );
        blockingReasons.push(
          `Missing explicit asset license for external asset '${f.relativePath}'.`,
        );
      } else if (fileLic) {
        assetLicenses[f.relativePath] = fileLic;
        const ac = classifySingleSpdx(fileLic, policy);
        if (ac === 'PROHIBITED' || ac === 'UNKNOWN') {
          blockingReasons.push(`Asset '${f.relativePath}' has ${ac} license '${fileLic}'.`);
        }
      }
      continue;
    }
    if (fileLic) {
      fileSpecificLicenses[f.relativePath] = fileLic;
      if (fileLic.toLowerCase() !== input.declaredSpdxExpression.trim().toLowerCase()) {
        conflictingSignals.push(
          `File '${f.relativePath}' declares '${fileLic}', conflicting with source license '${input.declaredSpdxExpression}'.`,
        );
      }
      const fc = classifySingleSpdx(fileLic, policy);
      if (fc === 'PROHIBITED' || fc === 'UNKNOWN') {
        blockingReasons.push(
          `File-specific license '${fileLic}' on '${f.relativePath}' is ${fc} and overrides repo-level permission.`,
        );
      }
    }
  }

  const missingLicenseFile = input.isExternalSource && !hasLicenseFile;
  if (missingLicenseFile && policy.requireLicenseFileForExternal) {
    blockingReasons.push(
      `External source '${input.sourceName}' is missing a LICENSE/NOTICE file inside the ingested bundle.`,
    );
  }

  // 5. Build surviving attribution ledger entries
  const copyrightNotices = (input.copyrightNotices ?? []).map((c) => c.trim()).filter(Boolean);
  const effectiveCopyrights =
    copyrightNotices.length > 0
      ? copyrightNotices
      : input.isOwnedOriginal
        ? ['Copyright (c) UIForge Authors']
        : [];
  if (effectiveCopyrights.length === 0 && input.isExternalSource) {
    blockingReasons.push(
      `External source '${input.sourceName}' is missing required copyright/attribution notice.`,
    );
  }

  const licenseFile = input.files.find((f) => f.role === 'license');
  const attributionId = `ATT-${sha256({
    implementationId: input.implementationId,
    sourceId: input.sourceId,
    sourceRevision: input.sourceRevision,
    spdx: input.declaredSpdxExpression,
    scope: 'SOURCE',
  })
    .slice(0, 12)
    .toUpperCase()}`;

  const attributionEntries: AttributionLedgerEntry[] =
    effectiveCopyrights.length > 0
      ? [
          {
            attributionId,
            implementationId: input.implementationId,
            ...(input.canonicalComponentId
              ? { canonicalComponentId: input.canonicalComponentId }
              : {}),
            sourceId: input.sourceId,
            sourceRevision: input.sourceRevision,
            sourceName: input.sourceName,
            ...(input.repositoryUrl ? { repositoryUrl: input.repositoryUrl } : {}),
            spdxExpression: input.declaredSpdxExpression.trim() || 'UNKNOWN',
            licenseScope: 'SOURCE',
            consumptionMode: quarantineMatchedCandidateId ? 'BLOCKED' : input.consumptionMode,
            copyrightNotices: effectiveCopyrights,
            requiredLicenseTextIncluded: hasLicenseFile || input.isOwnedOriginal,
            noticeFileRequired:
              parsed.identifiers.includes('Apache-2.0') ||
              parsed.identifiers.includes('MPL-2.0') ||
              parsed.identifiers.includes('OFL-1.1'),
            obligations: [
              `Preserve ${input.declaredSpdxExpression || 'source'} license and copyright notices across import, update, indexing, ranking, composition, and export.`,
              ...conditions,
            ],
            redistributionPermitted:
              blockingReasons.length === 0 &&
              spdxDisposition !== 'PROHIBITED' &&
              spdxDisposition !== 'UNKNOWN',
            modificationPermitted:
              blockingReasons.length === 0 &&
              spdxDisposition !== 'PROHIBITED' &&
              spdxDisposition !== 'UNKNOWN' &&
              input.consumptionMode !== 'REFERENCE_ONLY',
            ...(licenseFile ? { licenseFileRef: licenseFile.relativePath } : {}),
          },
        ]
      : [];

  let disposition: LicenseEvaluationRecord['disposition'];
  if (
    quarantineMatchedCandidateId ||
    spdxDisposition === 'PROHIBITED' ||
    input.consumptionMode === 'BLOCKED' ||
    blockingReasons.some((r) =>
      /prohibited|commercial|quarantined|overrides repo-level|RFN|MPL-2.0/i.test(r),
    )
  ) {
    disposition = 'BLOCKED';
  } else if (input.consumptionMode === 'REFERENCE_ONLY') {
    disposition = 'REFERENCE_ONLY';
  } else if (spdxDisposition === 'UNKNOWN' && blockingReasons.length > 0) {
    disposition = 'UNKNOWN';
  } else if (blockingReasons.length > 0) {
    disposition = 'APPROVAL_REQUIRED';
  } else if (conditions.length > 0) {
    disposition = 'APPROVED_WITH_CONDITIONS';
  } else {
    disposition = 'APPROVED';
  }

  return deepFreeze({
    policyVersion: policy.policyVersion,
    disposition,
    spdxExpression: input.declaredSpdxExpression.trim() || 'UNKNOWN',
    parsedSpdxTokens: parsed.tokens,
    sourceLicense: input.declaredSpdxExpression.trim() || 'UNKNOWN',
    ...(input.packageLicense ? { packageLicense: input.packageLicense } : {}),
    fileSpecificLicenses,
    assetLicenses,
    fontLicenses,
    ...(quarantineMatchedCandidateId ? { quarantineMatchedCandidateId } : {}),
    ...(restrictedMatchedCandidateId ? { restrictedMatchedCandidateId } : {}),
    aliasMatchDetected,
    missingLicenseFile,
    conflictingSignals,
    blockingReasons: [...new Set(blockingReasons)],
    conditions: [...new Set(conditions)],
    attributionEntries,
    legalCertificationDisclaimer: LEGAL_DISCLAIMER,
  }) as LicenseEvaluationRecord;
}
