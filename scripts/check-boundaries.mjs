import * as fs from 'node:fs';
import * as path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = process.cwd();
console.log('=== UIFORGE ARCHITECTURAL BOUNDARY & IMPORT CHECKER ===\n');

// 1. Run Madge Circularity Check per package with explicit TS extensions & file-count guard
console.log('[1/2] Checking for circular dependencies via Madge...');
try {
  const packagesDir = path.join(ROOT, 'packages');
  const packages = fs
    .readdirSync(packagesDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();

  const madgeCli = path.join(ROOT, 'node_modules', 'madge', 'bin', 'cli.js');
  if (!fs.existsSync(madgeCli)) {
    throw new Error(`Madge CLI not found at ${madgeCli}`);
  }

  let totalProcessed = 0;

  for (const pkg of packages) {
    const srcDir = path.join('packages', pkg, 'src');
    const fullSrcDir = path.join(ROOT, srcDir);
    if (!fs.existsSync(fullSrcDir)) continue;

    const sourceFiles = getAllSourceFiles(fullSrcDir);
    if (sourceFiles.length === 0) continue;

    const args = [madgeCli, '--circular', '--extensions', 'ts,tsx,js,mjs'];
    const tsConfig = path.join('packages', pkg, 'tsconfig.json');
    if (fs.existsSync(path.join(ROOT, tsConfig))) {
      args.push('--ts-config', tsConfig);
    }
    args.push(srcDir);

    const madgeOutput = execFileSync(process.execPath, args, {
      cwd: ROOT,
      encoding: 'utf8',
    });
    const cleanOutput = madgeOutput.replace(/\x1b\[[0-9;]*m/g, '').trim();
    const match = cleanOutput.match(/Processed\s+(\d+)\s+files?/i);
    const processedCount = match ? Number.parseInt(match[1], 10) : 0;

    if (!Number.isFinite(processedCount) || processedCount <= 0) {
      throw new Error(
        `Madge processed 0 files for '@uiforge/${pkg}' (${srcDir}). Output:\n${cleanOutput}`,
      );
    }

    totalProcessed += processedCount;
    console.log(`  ✓ @uiforge/${pkg}: ${processedCount} file(s) analyzed (0 cycles)`);
  }

  if (totalProcessed === 0) {
    throw new Error('Madge processed 0 total files across all packages.');
  }

  console.log(
    `✓ Madge circularity check: PASSED (${totalProcessed} total file graph entries analyzed, 0 cycles detected)`,
  );
} catch (err) {
  // If madge finds circular dependencies it exits with non-zero
  console.error('✗ Madge circularity check FAILED:\n', err.stdout || err.message);
  process.exit(1);
}

// 2. Strict Architectural Allowlist Verification
console.log('\n[2/2] Checking architectural import allowlists across packages...');

const ALLOWED_INTERNAL_IMPORTS = {
  contracts: [], // Ground state Level 0: Zero internal imports
  config: [], // Internal tooling: Zero internal imports
  'project-analyzer': ['contracts', 'config'],
  'llm-sdk': ['contracts', 'config'], // Level 2: independent LLM provider abstraction (zero coding-agent deps)
  tokens: ['contracts', 'config'], // Level 2: pure token architecture & DTCG validation engine
  'component-registry': ['contracts', 'config'], // Level 2: component taxonomy & metadata registry
  'design-engine': ['contracts', 'config'], // Level 3: must not import project-analyzer directly
  core: [
    'contracts',
    'config',
    'project-analyzer',
    'tokens',
    'component-registry',
    'design-engine',
  ],
  'agent-sdk': ['contracts', 'config', 'project-analyzer', 'core'], // Level 5: multi-agent SDK (zero llm-sdk deps)
  'mcp-server': ['contracts', 'config', 'core', 'project-analyzer'],
};

const packagesDir = path.join(ROOT, 'packages');
const packages = fs
  .readdirSync(packagesDir, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name);

let violations = 0;

for (const pkg of packages) {
  const allowed = ALLOWED_INTERNAL_IMPORTS[pkg];
  if (!allowed) {
    console.warn(`[WARN] Package '${pkg}' is not in the recognized allowlist register!`);
    continue;
  }

  const srcDir = path.join(packagesDir, pkg, 'src');
  if (!fs.existsSync(srcDir)) continue;

  const files = getAllSourceFiles(srcDir);
  for (const file of files) {
    const content = fs.readFileSync(file, 'utf8');
    const importRegex = /(?:import|from)\s+['"](@uiforge\/[^'"]+)['"]/g;
    let match;

    while ((match = importRegex.exec(content)) !== null) {
      const importedPkg = match[1].replace('@uiforge/', '');
      if (!allowed.includes(importedPkg)) {
        console.error(
          `✗ VIOLATION in ${path.relative(ROOT, file)}: ` +
            `Package '@uiforge/${pkg}' is FORBIDDEN from importing '@uiforge/${importedPkg}'!`,
        );
        violations++;
      }
    }
  }
}

function getAllSourceFiles(dir) {
  const results = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...getAllSourceFiles(full));
    } else if (/\.(ts|tsx|js|mjs)$/.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

if (violations > 0) {
  console.error(
    `\n✗ Architectural boundary check FAILED with ${violations} forbidden import violation(s)!`,
  );
  process.exit(1);
} else {
  console.log('✓ All package imports strictly conform to architectural levels (0 violations).');
}

console.log('\n=======================================================');
console.log('ALL ARCHITECTURAL BOUNDARY CHECKS PASSED 100%');
console.log('=======================================================');
