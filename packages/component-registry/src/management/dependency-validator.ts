import type {
  DependencyValidationEntry,
  DependencyValidationResult,
  ExtractedMetadataEvidence,
} from '@uiforge/contracts';
import {
  PHASE02_EXTERNAL_REFERENCES,
  findBlockedExternalMatch,
  isExternalCandidateBlocked,
} from '../shared/external-ecosystem.js';
import { deepFreeze, sha256 } from '../shared/security.js';
import type { SafeNormalizedFile } from './source-security.js';

export interface ParsedSemver {
  major: number;
  minor: number;
  patch: number;
  prerelease?: string;
}

export function parseSemver(raw: string): ParsedSemver | null {
  const m = raw.trim().match(/^v?(\d+)\.(\d+)\.(\d+)(?:-([a-zA-Z0-9.-]+))?/);
  if (!m) return null;
  return {
    major: Number.parseInt(m[1]!, 10),
    minor: Number.parseInt(m[2]!, 10),
    patch: Number.parseInt(m[3]!, 10),
    ...(m[4] ? { prerelease: m[4] } : {}),
  };
}

function cmpSemver(a: ParsedSemver, b: ParsedSemver): number {
  if (a.major !== b.major) return a.major - b.major;
  if (a.minor !== b.minor) return a.minor - b.minor;
  if (a.patch !== b.patch) return a.patch - b.patch;
  return 0;
}

/**
 * Bounded semver range satisfiability check (supports exact, ^, ~, >=, >, <=, <, *, OR `||`, AND space).
 * Zero external dependencies. Returns `null` when range syntax is unrecognized (fail-honest).
 */
export function doesVersionSatisfyRange(versionRaw: string, rangeRaw: string): boolean | null {
  const v = parseSemver(versionRaw);
  if (!v) return null;
  const trimmed = rangeRaw.trim();
  if (!trimmed || trimmed === '*') return true;

  const orBranches = trimmed
    .split('||')
    .map((s) => s.trim())
    .filter(Boolean);
  let recognizedAny = false;
  for (const branch of orBranches) {
    const terms = branch.split(/\s+/).filter(Boolean);
    let branchOk = true;
    let branchRecognized = true;
    for (const term of terms) {
      const m = term.match(
        /^(\^|~|>=|<=|>|<|=)?\s*v?(\d+)(?:\.(\d+))?(?:\.(\d+))?(?:-[a-zA-Z0-9.-]+)?$/,
      );
      if (!m) {
        branchRecognized = false;
        break;
      }
      const op = m[1] ?? '=';
      const major = Number.parseInt(m[2]!, 10);
      const minor = m[3] !== undefined ? Number.parseInt(m[3], 10) : 0;
      const patch = m[4] !== undefined ? Number.parseInt(m[4], 10) : 0;
      const target: ParsedSemver = { major, minor, patch };
      if (op === '^') {
        if (target.major > 0) {
          if (v.major !== target.major || cmpSemver(v, target) < 0) branchOk = false;
        } else if (target.minor > 0) {
          if (v.major !== 0 || v.minor !== target.minor || cmpSemver(v, target) < 0)
            branchOk = false;
        } else if (v.major !== 0 || v.minor !== 0 || v.patch !== target.patch) {
          branchOk = false;
        }
      } else if (op === '~') {
        if (v.major !== target.major || v.minor !== target.minor || v.patch < target.patch) {
          branchOk = false;
        }
      } else if (op === '>=') {
        if (cmpSemver(v, target) < 0) branchOk = false;
      } else if (op === '>') {
        if (cmpSemver(v, target) <= 0) branchOk = false;
      } else if (op === '<=') {
        if (cmpSemver(v, target) > 0) branchOk = false;
      } else if (op === '<') {
        if (cmpSemver(v, target) >= 0) branchOk = false;
      } else {
        if (m[3] === undefined) {
          if (v.major !== major) branchOk = false;
        } else if (m[4] === undefined) {
          if (v.major !== major || v.minor !== minor) branchOk = false;
        } else if (cmpSemver(v, target) !== 0) {
          branchOk = false;
        }
      }
    }
    if (branchRecognized) {
      recognizedAny = true;
      if (branchOk) return true;
    }
  }
  return recognizedAny ? false : null;
}

export function extractPackageName(specifier: string): string {
  const s = specifier.trim();
  if (s.startsWith('@')) {
    const parts = s.split('/');
    return parts.length >= 2 ? `${parts[0]}/${parts[1]}` : s;
  }
  return s.split('/')[0] ?? s;
}

export interface DependencyValidationInput {
  files: ReadonlyArray<SafeNormalizedFile>;
  extracted: ExtractedMetadataEvidence;
  declaredDependencies?: Readonly<Record<string, string>>;
  declaredDevDependencies?: Readonly<Record<string, string>>;
  declaredPeerDependencies?: Readonly<Record<string, string>>;
  declaredOptionalDependencies?: Readonly<Record<string, string>>;
  installedVersions?: Readonly<Record<string, string>>;
  lockfileVersions?: Readonly<Record<string, string>>;
  lockfileFingerprint?: string;
  prohibitedPackages?: ReadonlyArray<string>;
  allowedPackages?: ReadonlyArray<string>;
  allowRestrictedOptional?: boolean;
  allowExternalNetwork?: boolean;
  approvedPlanPackages?: ReadonlyArray<string>;
  framework?: string;
  existingProjectDeps?: Readonly<Record<string, string>>;
  advisoryFindings?: ReadonlyArray<{ packageName: string; summary: string }>;
  offlineMode?: boolean;
  requiredChildDependencies?: ReadonlyArray<string>;
}

const RESTRICTED_NAME_RE = /react[-_ ]?grid[-_ ]?layout/i;
const NODE_BUILTINS = new Set([
  'fs',
  'path',
  'crypto',
  'os',
  'url',
  'util',
  'stream',
  'buffer',
  'events',
  'zlib',
  'http',
  'https',
  'child_process',
  'module',
  'assert',
]);

function isNodeBuiltin(spec: string): boolean {
  return spec.startsWith('node:') || NODE_BUILTINS.has(spec.split('/')[0]!);
}

function resolveLocalImport(
  fromFile: string,
  specifier: string,
  available: ReadonlySet<string>,
): string | null {
  const fromParts = fromFile.split('/');
  fromParts.pop();
  const specParts = specifier.split('/');
  for (const part of specParts) {
    if (part === '.' || part === '') continue;
    if (part === '..') {
      if (fromParts.length === 0) return null; // traversal outside component root!
      fromParts.pop();
    } else {
      fromParts.push(part);
    }
  }
  const base = fromParts.join('/');
  const candidates = [
    base,
    base.replace(/\.js$/, '.ts'),
    base.replace(/\.js$/, '.tsx'),
    `${base}.ts`,
    `${base}.tsx`,
    `${base}.js`,
    `${base}.jsx`,
    `${base}.css`,
    `${base}/index.ts`,
    `${base}/index.tsx`,
    `${base}/index.js`,
  ];
  for (const c of candidates) {
    if (available.has(c)) return c;
  }
  return null;
}

/**
 * Source-aware dependency validator (PH10.6-05) reconciling declared manifest entries,
 * AST-extracted imports (runtime, type-only, dynamic, CSS, asset, local), lockfile parity,
 * peer/version conflicts, Phase 02.5 quarantine/restrictions, and composition-child closure.
 */
export function validateComponentDependencies(
  input: DependencyValidationInput,
): DependencyValidationResult {
  const offline = input.offlineMode ?? true;
  const declared = input.declaredDependencies ?? {};
  const devDeclared = input.declaredDevDependencies ?? {};
  const peerDeclared = input.declaredPeerDependencies ?? {};
  const optDeclared = input.declaredOptionalDependencies ?? {};
  const installed = input.installedVersions ?? {};
  const existing = input.existingProjectDeps ?? {};
  const lockfile = input.lockfileVersions;
  const prohibitedSet = new Set(
    (input.prohibitedPackages ?? []).map((p) => p.trim().toLowerCase()),
  );
  const allowedPlanSet = input.approvedPlanPackages
    ? new Set(input.approvedPlanPackages.map((p) => p.trim().toLowerCase()))
    : null;
  const allowedSet = input.allowedPackages
    ? new Set(input.allowedPackages.map((p) => p.trim().toLowerCase()))
    : null;
  const fileSet = new Set(input.files.map((f) => f.relativePath));

  const entriesMap = new Map<string, DependencyValidationEntry>();
  const missingRequired = new Set<string>();
  const undeclaredImports = new Set<string>();
  const peerConflicts: string[] = [];
  const versionConflicts: string[] = [];
  const quarantinedPackages = new Set<string>();
  const prohibitedPackages = new Set<string>();
  const restrictedPackages = new Set<string>();
  const externalNetworkDependencies = new Set<string>();
  const duplicatePackages = new Set<string>();
  const brokenLocalImports = new Set<string>();
  const dynamicUnknownImports = new Set<string>();
  const blockingReasons: string[] = [];
  const warnings: string[] = [];

  const advisoryByPkg = new Map<string, string[]>();
  for (const adv of input.advisoryFindings ?? []) {
    const k = adv.packageName.toLowerCase();
    const list = advisoryByPkg.get(k) ?? [];
    list.push(adv.summary);
    advisoryByPkg.set(k, list);
  }

  const checkGovernance = (
    pkgName: string,
  ): { quarantined: boolean; restricted: boolean; prohibited: boolean; spdx?: string } => {
    const lower = pkgName.toLowerCase();
    const blocked =
      isExternalCandidateBlocked(pkgName) || Boolean(findBlockedExternalMatch(pkgName));
    if (blocked) {
      quarantinedPackages.add(pkgName);
      return { quarantined: true, restricted: false, prohibited: true };
    }
    const prohibited = prohibitedSet.has(lower);
    if (prohibited) prohibitedPackages.add(pkgName);
    const ref = PHASE02_EXTERNAL_REFERENCES.find(
      (r) =>
        r.name.toLowerCase() === lower ||
        r.name.toLowerCase().endsWith(`/${lower}`) ||
        r.candidateId.toLowerCase() === lower,
    );
    const restricted =
      RESTRICTED_NAME_RE.test(pkgName) || ref?.scorecardEligibility === 'RESTRICTED';
    if (restricted) restrictedPackages.add(pkgName);
    return {
      quarantined: false,
      restricted,
      prohibited,
      ...(ref?.spdxId ? { spdx: ref.spdxId } : {}),
    };
  };

  const vulnFor = (pkgName: string): DependencyValidationEntry['vulnerabilityStatus'] => {
    if (advisoryByPkg.has(pkgName.toLowerCase())) return 'ADVISORY_FOUND';
    return offline ? 'UNVERIFIED_OFFLINE' : 'CHECKED_CLEAN';
  };

  // Detect duplicate declarations across dependency sections
  const seenSections = new Map<string, string[]>();
  const recordSection = (name: string, sec: string): void => {
    const list = seenSections.get(name.toLowerCase()) ?? [];
    list.push(sec);
    seenSections.set(name.toLowerCase(), list);
  };
  for (const k of Object.keys(declared)) recordSection(k, 'dependencies');
  for (const k of Object.keys(devDeclared)) recordSection(k, 'devDependencies');
  for (const k of Object.keys(peerDeclared)) recordSection(k, 'peerDependencies');
  for (const k of Object.keys(optDeclared)) recordSection(k, 'optionalDependencies');
  for (const [pkg, secs] of seenSections.entries()) {
    if (secs.length > 1) {
      duplicatePackages.add(pkg);
      warnings.push(`Package '${pkg}' declared in multiple sections: [${secs.join(', ')}].`);
    }
  }

  const upsert = (entry: DependencyValidationEntry): void => {
    const key = `${entry.kind}:${entry.packageName.toLowerCase()}`;
    const prev = entriesMap.get(key);
    if (!prev) {
      entriesMap.set(key, entry);
      return;
    }
    prev.usedByFiles = [...new Set([...prev.usedByFiles, ...entry.usedByFiles])].sort();
    prev.conflicts = [...new Set([...prev.conflicts, ...entry.conflicts])];
    if (entry.parityStatus === 'DECLARED_AND_IMPORTED') prev.parityStatus = 'DECLARED_AND_IMPORTED';
  };

  const checkDeclared = (
    pkgName: string,
    spec: string,
    kind: DependencyValidationEntry['kind'],
    isRequired: boolean,
  ): void => {
    const gov = checkGovernance(pkgName);
    const installedVer = installed[pkgName] ?? existing[pkgName];
    const lockVer = lockfile?.[pkgName];
    const conflicts: string[] = [];

    if (lockfile && lockVer && installedVer && lockVer !== installedVer) {
      const msg = `Lockfile mismatch for '${pkgName}': lockfile='${lockVer}' vs installed='${installedVer}'.`;
      conflicts.push(msg);
      versionConflicts.push(msg);
    }
    const targetVer = installedVer ?? lockVer;
    if (targetVer && kind !== 'dev') {
      const ok = doesVersionSatisfyRange(targetVer, spec);
      if (ok === false) {
        const msg = `${kind === 'peer' ? 'Peer' : 'Version'} conflict for '${pkgName}': resolved '${targetVer}' does not satisfy '${spec}'.`;
        conflicts.push(msg);
        if (kind === 'peer') peerConflicts.push(msg);
        else versionConflicts.push(msg);
      } else if (ok === null && /^(?:latest|\*)$/i.test(spec.trim())) {
        const msg = `Unpinned version range '${spec}' for '${pkgName}' prevents reproducible dependency verification.`;
        conflicts.push(msg);
        versionConflicts.push(msg);
      }
    }
    if (
      allowedPlanSet &&
      !allowedPlanSet.has(pkgName.toLowerCase()) &&
      !installedVer &&
      !existing[pkgName]
    ) {
      conflicts.push(`Package '${pkgName}' is missing from approved dependency plan.`);
    }
    if (allowedSet && !allowedSet.has(pkgName.toLowerCase()) && kind === 'runtime') {
      prohibitedPackages.add(pkgName);
      conflicts.push(`Package '${pkgName}' is outside allowedPackages list.`);
    }

    let availability: DependencyValidationEntry['availability'];
    if (gov.quarantined) availability = 'QUARANTINED';
    else if (gov.prohibited) availability = 'INCOMPATIBLE';
    else if (gov.restricted && !input.allowRestrictedOptional) availability = 'RESTRICTED';
    else if (conflicts.length > 0 && (peerConflicts.length > 0 || versionConflicts.length > 0))
      availability = 'INCOMPATIBLE';
    else if (installedVer) availability = 'EXISTING_COMPATIBLE';
    else if (isRequired) {
      availability = 'MISSING_REQUIRED';
      missingRequired.add(pkgName);
    } else {
      availability = 'MISSING_OPTIONAL';
    }

    if (gov.quarantined) blockingReasons.push(`Quarantined package '${pkgName}' is prohibited.`);
    if (gov.prohibited && !gov.quarantined)
      blockingReasons.push(`Prohibited package '${pkgName}' blocked.`);
    if (gov.restricted && !input.allowRestrictedOptional) {
      blockingReasons.push(
        `Restricted optional package '${pkgName}' requires explicit approval and 6-test verification.`,
      );
    }
    if (availability === 'MISSING_REQUIRED') {
      blockingReasons.push(`Missing required dependency '${pkgName}' (${spec}).`);
    }
    const advs = advisoryByPkg.get(pkgName.toLowerCase());
    if (advs && advs.length > 0) {
      blockingReasons.push(`Advisory found for '${pkgName}': ${advs.join('; ')}.`);
    }

    const isImported = input.extracted.imports.some((imp) => {
      if (imp.kind === 'local' || imp.isDynamicNonLiteral) return false;
      return extractPackageName(imp.specifier).toLowerCase() === pkgName.toLowerCase();
    });

    upsert({
      packageName: pkgName,
      kind,
      declaredSpec: spec,
      ...(targetVer ? { resolvedVersion: targetVer } : {}),
      parityStatus:
        kind === 'type-only'
          ? 'TYPE_ONLY_OK'
          : isImported
            ? 'DECLARED_AND_IMPORTED'
            : 'DECLARED_UNUSED',
      availability,
      ...(gov.spdx ? { spdxId: gov.spdx } : {}),
      requiresApproval:
        availability === 'MISSING_REQUIRED' ||
        availability === 'MISSING_OPTIONAL' ||
        gov.restricted,
      networkRequired: false,
      vulnerabilityStatus: vulnFor(pkgName),
      conflicts,
      usedByFiles: [],
    });
  };

  for (const [pkg, spec] of Object.entries(declared)) {
    const kind: DependencyValidationEntry['kind'] = spec.startsWith('workspace:')
      ? 'workspace'
      : spec.startsWith('file:')
        ? 'local-package'
        : 'runtime';
    checkDeclared(pkg, spec, kind, true);
  }
  for (const [pkg, spec] of Object.entries(devDeclared)) {
    checkDeclared(pkg, spec, 'dev', false);
  }
  for (const [pkg, spec] of Object.entries(peerDeclared)) {
    checkDeclared(pkg, spec, 'peer', true);
  }
  for (const [pkg, spec] of Object.entries(optDeclared)) {
    checkDeclared(pkg, spec, 'optional', false);
  }

  // Reconcile actual AST-extracted imports!
  for (const imp of input.extracted.imports) {
    if (imp.isDynamicNonLiteral) {
      dynamicUnknownImports.add(`${imp.sourceFile}:${imp.specifier}`);
      blockingReasons.push(
        `Dynamic non-literal import expression in '${imp.sourceFile}' (${imp.specifier}) cannot be statically verified.`,
      );
      upsert({
        packageName: imp.specifier,
        kind: 'runtime',
        parityStatus: 'DYNAMIC_UNKNOWN',
        availability: 'UNKNOWN',
        requiresApproval: true,
        networkRequired: false,
        vulnerabilityStatus: 'UNVERIFIED_OFFLINE',
        conflicts: ['Dynamic import target cannot be resolved statically.'],
        usedByFiles: [imp.sourceFile],
      });
      continue;
    }

    if (/^https?:\/\//i.test(imp.specifier)) {
      externalNetworkDependencies.add(imp.specifier);
      if (!input.allowExternalNetwork) {
        blockingReasons.push(
          `Unexpected external network import/asset '${imp.specifier}' in '${imp.sourceFile}'.`,
        );
      }
      upsert({
        packageName: imp.specifier,
        kind: 'external-url',
        parityStatus: 'DECLARED_AND_IMPORTED',
        availability: input.allowExternalNetwork ? 'EXISTING_COMPATIBLE' : 'INCOMPATIBLE',
        requiresApproval: true,
        networkRequired: true,
        vulnerabilityStatus: 'UNVERIFIED_OFFLINE',
        conflicts: input.allowExternalNetwork
          ? []
          : ['External runtime network dependency disallowed.'],
        usedByFiles: [imp.sourceFile],
      });
      continue;
    }

    if (imp.kind === 'local' || imp.specifier.startsWith('./') || imp.specifier.startsWith('../')) {
      const resolved = resolveLocalImport(imp.sourceFile, imp.specifier, fileSet);
      if (!resolved) {
        brokenLocalImports.add(`${imp.sourceFile} -> ${imp.specifier}`);
        blockingReasons.push(
          `Broken or escaping local import '${imp.specifier}' in '${imp.sourceFile}'.`,
        );
      }
      upsert({
        packageName: imp.specifier,
        kind: imp.kind === 'css' ? 'css' : imp.kind === 'asset' ? 'asset' : 'local-file',
        parityStatus: resolved ? 'LOCAL_RESOLVED' : 'BROKEN_LOCAL_IMPORT',
        availability: resolved ? 'EXISTING_COMPATIBLE' : 'MISSING_REQUIRED',
        requiresApproval: false,
        networkRequired: false,
        vulnerabilityStatus: 'UNVERIFIED_OFFLINE',
        conflicts: resolved ? [] : ['Target local file missing or escapes component root.'],
        usedByFiles: [imp.sourceFile],
      });
      continue;
    }

    if (isNodeBuiltin(imp.specifier)) {
      if (input.framework && /react|vue|svelte|browser/i.test(input.framework)) {
        warnings.push(
          `Node built-in '${imp.specifier}' imported in '${imp.sourceFile}' (check server/client boundary).`,
        );
      }
      continue;
    }

    const pkgName = extractPackageName(imp.specifier);
    const gov = checkGovernance(pkgName);
    const isDeclared =
      pkgName in declared ||
      pkgName in devDeclared ||
      pkgName in peerDeclared ||
      pkgName in optDeclared;
    const isTypeOnly = imp.kind === 'type-only';

    if (gov.quarantined) {
      blockingReasons.push(`Quarantined package '${pkgName}' imported in '${imp.sourceFile}'.`);
    }
    if (gov.prohibited && !gov.quarantined) {
      blockingReasons.push(`Prohibited package '${pkgName}' imported in '${imp.sourceFile}'.`);
    }
    if (gov.restricted && !input.allowRestrictedOptional) {
      blockingReasons.push(
        `Restricted optional package '${pkgName}' imported in '${imp.sourceFile}'.`,
      );
    }

    if (!isDeclared && !isTypeOnly) {
      // Type-only imports stay strictly non-runtime; runtime imports MUST be declared!
      undeclaredImports.add(pkgName);
      if (!installed[pkgName] && !existing[pkgName]) {
        missingRequired.add(pkgName);
      }
      blockingReasons.push(
        `Undeclared runtime import '${pkgName}' in '${imp.sourceFile}' (missing from manifest).`,
      );
      upsert({
        packageName: pkgName,
        kind: imp.kind === 'css' ? 'css' : imp.kind === 'asset' ? 'asset' : 'runtime',
        parityStatus: 'UNDECLARED_IMPORT',
        availability: gov.quarantined
          ? 'QUARANTINED'
          : gov.prohibited
            ? 'INCOMPATIBLE'
            : installed[pkgName]
              ? 'EXISTING_COMPATIBLE'
              : 'MISSING_REQUIRED',
        ...(gov.spdx ? { spdxId: gov.spdx } : {}),
        requiresApproval: true,
        networkRequired: false,
        vulnerabilityStatus: vulnFor(pkgName),
        conflicts: ['Imported in source without matching manifest declaration.'],
        usedByFiles: [imp.sourceFile],
      });
    } else if (!isDeclared && isTypeOnly) {
      upsert({
        packageName: pkgName,
        kind: 'type-only',
        parityStatus: 'TYPE_ONLY_OK',
        availability:
          installed[pkgName] || devDeclared[pkgName] ? 'EXISTING_COMPATIBLE' : 'MISSING_OPTIONAL',
        requiresApproval: false,
        networkRequired: false,
        vulnerabilityStatus: 'UNVERIFIED_OFFLINE',
        conflicts: [],
        usedByFiles: [imp.sourceFile],
      });
    }
  }

  // Composition-child transitive dependency closure check
  for (const childPkg of input.requiredChildDependencies ?? []) {
    const gov = checkGovernance(childPkg);
    if (gov.quarantined) {
      blockingReasons.push(`Required composition child pulls quarantined package '${childPkg}'.`);
    }
    if (gov.prohibited && !gov.quarantined) {
      blockingReasons.push(`Required composition child pulls prohibited package '${childPkg}'.`);
    }
    if (gov.restricted && !input.allowRestrictedOptional) {
      blockingReasons.push(`Required composition child pulls restricted package '${childPkg}'.`);
    }
    if (
      !installed[childPkg] &&
      !existing[childPkg] &&
      !(childPkg in declared) &&
      !(childPkg in peerDeclared)
    ) {
      missingRequired.add(childPkg);
      blockingReasons.push(
        `Required composition child dependency '${childPkg}' is not installed or declared.`,
      );
    }
  }

  // Check font/asset files needing offline bundling check
  for (const f of input.files) {
    if (f.role === 'font') {
      upsert({
        packageName: f.relativePath,
        kind: 'font',
        parityStatus: 'LOCAL_RESOLVED',
        availability: 'EXISTING_COMPATIBLE',
        ...(f.declaredLicense ? { spdxId: f.declaredLicense } : {}),
        requiresApproval: false,
        networkRequired: false,
        vulnerabilityStatus: 'UNVERIFIED_OFFLINE',
        conflicts: [],
        usedByFiles: [f.relativePath],
      });
    }
  }

  const entries = [...entriesMap.values()].sort((a, b) =>
    `${a.kind}:${a.packageName}`.localeCompare(`${b.kind}:${b.packageName}`),
  );

  const lockfileParity: DependencyValidationResult['lockfileParity'] = !lockfile
    ? 'NOT_PROVIDED'
    : versionConflicts.some((v) => v.includes('Lockfile mismatch'))
      ? 'MISMATCH'
      : 'MATCHED';

  const zeroAdditionalDependencies =
    Object.keys(declared).length === 0 &&
    entries.every(
      (e) =>
        e.kind === 'local-file' ||
        e.kind === 'css' ||
        e.kind === 'font' ||
        e.kind === 'asset' ||
        e.kind === 'type-only' ||
        e.kind === 'dev' ||
        e.kind === 'peer',
    ) &&
    undeclaredImports.size === 0 &&
    externalNetworkDependencies.size === 0;

  const dependencyFingerprint = sha256({
    declared,
    devDeclared,
    peerDeclared,
    optDeclared,
    installed,
    lockfileFingerprint: input.lockfileFingerprint ?? null,
    imports: input.extracted.imports.map((i) => ({ s: i.specifier, k: i.kind })),
    requiredChildren: [...(input.requiredChildDependencies ?? [])].sort(),
  });

  if (peerConflicts.length > 0) blockingReasons.push(...peerConflicts);
  if (versionConflicts.length > 0) blockingReasons.push(...versionConflicts);

  const dedupBlockers = [...new Set(blockingReasons)];
  const vulnerabilitySummary =
    advisoryByPkg.size > 0
      ? `Checked supplied advisory snapshot: ${advisoryByPkg.size} package(s) reported advisories.`
      : offline
        ? 'Offline mode: vulnerability advisory database not queried; status is UNVERIFIED_OFFLINE (no fabricated clean scan).'
        : 'Checked supplied advisory snapshot: zero advisories reported for listed packages.';

  return deepFreeze({
    valid: dedupBlockers.length === 0,
    dependencyFingerprint,
    ...(input.lockfileFingerprint ? { lockfileFingerprint: input.lockfileFingerprint } : {}),
    zeroAdditionalDependencies,
    lockfileParity,
    entries,
    missingRequired: [...missingRequired].sort(),
    undeclaredImports: [...undeclaredImports].sort(),
    peerConflicts: [...new Set(peerConflicts)],
    versionConflicts: [...new Set(versionConflicts)],
    quarantinedPackages: [...quarantinedPackages].sort(),
    prohibitedPackages: [...prohibitedPackages].sort(),
    restrictedPackages: [...restrictedPackages].sort(),
    externalNetworkDependencies: [...externalNetworkDependencies].sort(),
    duplicatePackages: [...duplicatePackages].sort(),
    brokenLocalImports: [...brokenLocalImports].sort(),
    dynamicUnknownImports: [...dynamicUnknownImports].sort(),
    vulnerabilitySummary,
    blockingReasons: dedupBlockers,
    warnings: [...new Set(warnings)],
  }) as DependencyValidationResult;
}
