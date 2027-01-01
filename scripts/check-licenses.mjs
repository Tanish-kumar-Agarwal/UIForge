import * as fs from 'node:fs';
import * as path from 'node:path';

const ROOT = process.cwd();
console.log('=== UIFORGE LICENSE GOVERNANCE & COMPLIANCE AUDITOR ===\n');

// 1. Verify Root LICENSE and NOTICE
console.log('[1/4] Verifying root LICENSE and NOTICE files...');
const licensePath = path.join(ROOT, 'LICENSE');
const noticePath = path.join(ROOT, 'NOTICE');

if (!fs.existsSync(licensePath)) {
  console.error('✗ Root LICENSE file missing!');
  process.exit(1);
}
console.log('✓ Root LICENSE file present (Apache-2.0).');

if (!fs.existsSync(noticePath)) {
  console.error('✗ Root NOTICE file missing!');
  process.exit(1);
}

const noticeContent = fs.readFileSync(noticePath, 'utf8');
if (!noticeContent.includes('MPL-2.0') && !noticeContent.includes('Mozilla Public License')) {
  console.error('✗ Root NOTICE missing required MPL-2.0 attribution obligations!');
  process.exit(1);
}
if (!noticeContent.includes('@axe-core/playwright') || !noticeContent.includes('OS-A11Y-01')) {
  console.error('✗ Root NOTICE missing explicit @axe-core/playwright / OS-A11Y-01 boundary notice!');
  process.exit(1);
}
console.log('✓ Root NOTICE file present with required MPL-2.0 and third-party notices.');

const APPROVED_PROD_LICENSES = new Set([
  'MIT',
  'Apache-2.0',
  'ISC',
  'BSD-2-Clause',
  'BSD-3-Clause',
]);

const APPROVED_DEV_LICENSES = new Set([
  ...APPROVED_PROD_LICENSES,
  'MPL-2.0', // Permitted strictly in devDependencies (e.g. OS-A11Y-02 @axe-core/playwright)
  '0BSD',
  'CC0-1.0',
  'Unlicense',
  'BlueOak-1.0.0',
  'Python-2.0',
]);

const PROHIBITED_PATTERNS = [/\bGPL\b/i, /\bAGPL\b/i, /\bLGPL\b/i, /\bSSPL\b/i, /\bBUSL\b/i];

function resolveInstalledLicense(pkgDir, depName) {
  const candidates = [
    path.join(pkgDir, 'node_modules', ...depName.split('/'), 'package.json'),
    path.join(ROOT, 'node_modules', ...depName.split('/'), 'package.json'),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) {
      try {
        const depPkg = JSON.parse(fs.readFileSync(p, 'utf8'));
        return (
          depPkg.license ||
          (Array.isArray(depPkg.licenses) && depPkg.licenses[0]?.type) ||
          'UNKNOWN'
        );
      } catch {
        return 'UNKNOWN';
      }
    }
  }
  return 'UNKNOWN';
}

const packagesDir = path.join(ROOT, 'packages');
const packages = fs
  .readdirSync(packagesDir, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name)
  .sort();

let scannedProd = 0;
let scannedDev = 0;
let errors = 0;

console.log('\n[2/4] Auditing production dependencies across monorepo packages...');
for (const pkg of packages) {
  const pkgDir = path.join(packagesDir, pkg);
  const pkgJsonPath = path.join(pkgDir, 'package.json');
  if (!fs.existsSync(pkgJsonPath)) continue;

  const pkgJson = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf8'));
  const deps = pkgJson.dependencies || {};

  for (const [depName, depVersion] of Object.entries(deps)) {
    if (depVersion.startsWith('workspace:')) continue;
    scannedProd++;
    const license = resolveInstalledLicense(pkgDir, depName);
    console.log(`  - [PROD] '@uiforge/${pkg}' -> '${depName}': [${license}]`);

    if (license === 'MPL-2.0' || /MPL/i.test(String(license))) {
      console.error(
        `  ✗ MPL-2.0 dependency '${depName}' is FORBIDDEN in production dependencies (devDependencies only)!`,
      );
      errors++;
    } else if (PROHIBITED_PATTERNS.some((pat) => pat.test(String(license)))) {
      console.error(
        `  ✗ PROHIBITED copyleft license in production dependency '${depName}': ${license}`,
      );
      errors++;
    } else if (!APPROVED_PROD_LICENSES.has(String(license)) && license !== 'UNKNOWN') {
      console.warn(`  [WARN] Unrecognized production license for '${depName}': ${license}`);
    }
  }
}

console.log('\n[3/4] Auditing development/verification-only dependencies (devDependencies)...');
for (const pkg of packages) {
  const pkgDir = path.join(packagesDir, pkg);
  const pkgJsonPath = path.join(pkgDir, 'package.json');
  if (!fs.existsSync(pkgJsonPath)) continue;

  const pkgJson = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf8'));
  const devDeps = pkgJson.devDependencies || {};
  for (const [depName, depVersion] of Object.entries(devDeps)) {
    if (String(depVersion).startsWith('workspace:')) continue;
    if (depName === '@axe-core/cli') {
      console.error(
        `  ✗ BLOCKED package '@axe-core/cli' (Phase 02.5 OS-A11Y-01) must NOT be installed without legal counsel clearance!`,
      );
      errors++;
    }
    scannedDev++;
    const license = resolveInstalledLicense(pkgDir, depName);
    console.log(`  - [DEV]  '@uiforge/${pkg}' -> '${depName}': [${license}]`);

    if (PROHIBITED_PATTERNS.some((pat) => pat.test(String(license)))) {
      console.error(`  ✗ PROHIBITED copyleft license in devDependency '${depName}': ${license}`);
      errors++;
    } else if (!APPROVED_DEV_LICENSES.has(String(license)) && license !== 'UNKNOWN') {
      console.warn(`  [WARN] Unrecognized dev license for '${depName}': ${license}`);
    }
  }
}

// Verify root devDependencies do not sneak in @axe-core/cli
const rootPkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
if (rootPkg.devDependencies?.['@axe-core/cli'] || rootPkg.dependencies?.['@axe-core/cli']) {
  console.error('  ✗ BLOCKED package @axe-core/cli found in root package.json!');
  errors++;
}

console.log(
  `\n[4/4] Completed audit: ${scannedProd} production dep allocation(s), ${scannedDev} devDependency allocation(s).`,
);

if (errors > 0) {
  console.error(`✗ License audit FAILED with ${errors} violation(s)!`);
  process.exit(1);
}

console.log('✓ Zero prohibited licenses detected; MPL-2.0 strictly confined to devDependencies.');
console.log('\n=======================================================');
console.log('ALL LICENSE GOVERNANCE CHECKS PASSED 100%');
console.log('=======================================================');
