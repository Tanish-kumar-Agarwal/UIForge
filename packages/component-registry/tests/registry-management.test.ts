import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LICENSE_POLICY,
  DependencyAwareRegistryCache,
  ManagedComponentRegistry,
  REQUIRED_SANDBOX_SECURITY_FLAGS,
  buildVerifiedScreenshotArtifact,
  canTransitionLifecycle,
  compileAndMountComponentHtml,
  computeCanonicalReportHash,
  computeSandboxSessionDigest,
  createBaselineApprovalRecord,
  createTypeScriptAstAdapter,
  createTypeScriptStrictTypeAdapter,
  detectComponentUpdate,
  detectUntrustedConfigFiles,
  doesVersionSatisfyRange,
  evaluateLicenseAndAttribution,
  evaluateVisualBaselineComparison,
  getCanonicalComponentRegistry,
  ingestComponentImplementation,
  inspectZipArchiveSafety,
  isRecordVerifiedAndEligible,
  parseShadcnRegistryManifest,
  parseSpdxExpression,
  readBoundedLocalComponentDir,
  runComponentVerificationPipeline,
  validateAndNormalizeIngestionFiles,
  validatePngBuffer,
  type ComponentVerificationReport,
  type RawIngestionFile,
} from '../src/index.js';
import { sha256 } from '../src/shared/security.js';

const tsAst = createTypeScriptAstAdapter();

/**
 * Helper constructing a minimal syntactically valid ZIP archive buffer (stored, method 0)
 * for pure read-only central-directory security tests (zero extraction).
 */
function buildSyntheticZip(
  entries: ReadonlyArray<{
    name: string;
    compressedSize: number;
    uncompressedSize: number;
    isSymlink?: boolean;
  }>,
): Buffer {
  const cdParts: Buffer[] = [];
  let offset = 0;
  for (const e of entries) {
    const nameBuf = Buffer.from(e.name, 'utf8');
    const hdr = Buffer.alloc(46 + nameBuf.length);
    hdr.writeUInt32LE(0x02014b50, 0);
    hdr.writeUInt16LE(20, 4);
    hdr.writeUInt16LE(20, 6);
    hdr.writeUInt16LE(0, 10); // store
    hdr.writeUInt32LE(e.compressedSize, 20);
    hdr.writeUInt32LE(e.uncompressedSize, 24);
    hdr.writeUInt16LE(nameBuf.length, 28);
    hdr.writeUInt32LE(e.isSymlink ? (0xa000 << 16) >>> 0 : (0x81a4 << 16) >>> 0, 38);
    hdr.writeUInt32LE(offset, 42);
    nameBuf.copy(hdr, 46);
    cdParts.push(hdr);
    offset += 30 + nameBuf.length;
  }
  const cdBuf = Buffer.concat(cdParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(cdBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([Buffer.alloc(offset), cdBuf, eocd]);
}

function sampleButtonSource(extra = ''): RawIngestionFile[] {
  return [
    {
      relativePath: 'ActionButton.tsx',
      content: `'use client';
import type { ReactNode } from 'react';
export interface BaseProps { id?: string; }
export interface ButtonProps<T extends string = 'primary'> extends BaseProps {
  label: string;
  variant?: T | 'secondary' | 'destructive';
  disabled?: boolean;
  onClick?: () => void;
  children?: ReactNode;
  value?: string;
  defaultValue?: string;
}
export function ActionButton({ label, variant = 'primary', onClick, children }: ButtonProps) {
  return <button type="button" aria-label={label} onClick={onClick} data-variant={variant}>{children ?? label}</button>;
}
export default ActionButton;
${extra}
`,
    },
    {
      relativePath: 'styles.css',
      content: `:root { --uif-action-primary: #1d4ed8; }
.btn { background: var(--uif-action-primary); color: var(--uif-fg-inverse); transition: background 120ms ease; }
@media (max-width: 480px) { .btn { width: 100%; } }
@media (prefers-reduced-motion: reduce) { .btn { transition: none; } }`,
    },
    {
      relativePath: 'LICENSE',
      content: 'Apache-2.0 License Copyright (c) UIForge Authors',
    },
  ];
}

function baseCacheKey(overrides: Partial<Parameters<DependencyAwareRegistryCache['set']>[0]> = {}) {
  const h = 'a'.repeat(64);
  return {
    scope: 'build-verification' as const,
    implementationId: 'IMP-0123456789AB',
    sourceContentDigest: h,
    revisionId: 'REV-0123456789AB',
    metadataSchemaVersion: '1.0.0',
    extractorVersion: '1.0.0',
    licensePolicyVersion: '2026-phase02.5-v1',
    governanceRevision: 'phase02.5',
    dependencyFingerprint: h,
    verificationPolicyVersion: '2026-ph10.7-v1',
    ...overrides,
  };
}

describe('Phase 10.6 — Intelligent Component Registry Management', () => {
  it('PH10.6-01: validates safe ingestion, shadcn manifests, and 6-way duplicate classification', () => {
    const first = ingestComponentImplementation({
      componentName: 'ActionButton',
      canonicalComponentId: 'CMP-INT-BUTTON',
      artifactKind: 'IMPORTED_IMPLEMENTATION',
      sourceId: 'SRC-ACME-UI',
      sourceType: 'LOCAL_DIRECTORY',
      sourceLocation: 'local/acme-ui/button',
      entryFile: 'ActionButton.tsx',
      framework: 'react',
      packageVersion: '1.2.3',
      isExternalSource: true,
      declaredSpdxExpression: 'MIT',
      consumptionMode: 'SOURCE_COPY',
      copyrightNotices: ['Copyright (c) Acme Corp'],
      files: sampleButtonSource(),
      astParser: tsAst,
    });
    expect(first.lifecycleState).toBe('VERIFICATION_PENDING');
    expect(first.eligibleForAdoption).toBe(false);
    expect(first.duplicateClassification).toBe('UNIQUE_NEW');
    expect(first.attributionLedger).toHaveLength(1);

    // 1. EXACT_SAME_REVISION
    const exactDup = ingestComponentImplementation(
      {
        componentName: 'ActionButton',
        canonicalComponentId: 'CMP-INT-BUTTON',
        artifactKind: 'IMPORTED_IMPLEMENTATION',
        sourceId: 'SRC-ACME-UI',
        sourceType: 'LOCAL_DIRECTORY',
        sourceLocation: 'local/acme-ui/button',
        entryFile: 'ActionButton.tsx',
        framework: 'react',
        packageVersion: '1.2.3',
        isExternalSource: true,
        declaredSpdxExpression: 'MIT',
        consumptionMode: 'SOURCE_COPY',
        copyrightNotices: ['Copyright (c) Acme Corp'],
        files: sampleButtonSource(),
        astParser: tsAst,
      },
      [first],
    );
    expect(exactDup.duplicateClassification).toBe('EXACT_SAME_REVISION');

    // 2. NEWER_REVISION
    const newer = ingestComponentImplementation(
      {
        componentName: 'ActionButton',
        canonicalComponentId: 'CMP-INT-BUTTON',
        artifactKind: 'IMPORTED_IMPLEMENTATION',
        sourceId: 'SRC-ACME-UI',
        sourceType: 'LOCAL_DIRECTORY',
        sourceLocation: 'local/acme-ui/button',
        entryFile: 'ActionButton.tsx',
        framework: 'react',
        packageVersion: '1.3.0',
        isExternalSource: true,
        declaredSpdxExpression: 'MIT',
        consumptionMode: 'SOURCE_COPY',
        copyrightNotices: ['Copyright (c) Acme Corp'],
        files: sampleButtonSource('// updated comment'),
        astParser: tsAst,
      },
      [first],
    );
    expect(newer.duplicateClassification).toBe('NEWER_REVISION');
    expect(newer.implementationId).toBe(first.implementationId);
    expect(newer.revision.revisionId).not.toBe(first.revision.revisionId);

    // 3. SAME_NAME_DIFFERENT_SOURCE
    const otherSource = ingestComponentImplementation(
      {
        componentName: 'ActionButton',
        artifactKind: 'IMPORTED_IMPLEMENTATION',
        sourceId: 'SRC-OTHER-UI',
        sourceType: 'LOCAL_DIRECTORY',
        sourceLocation: 'local/other/button',
        entryFile: 'ActionButton.tsx',
        framework: 'react',
        packageVersion: '1.0.0',
        isExternalSource: true,
        declaredSpdxExpression: 'MIT',
        consumptionMode: 'SOURCE_COPY',
        copyrightNotices: ['Copyright (c) Other'],
        files: sampleButtonSource('// distinct'),
        astParser: tsAst,
      },
      [first],
    );
    expect(otherSource.duplicateClassification).toBe('SAME_NAME_DIFFERENT_SOURCE');

    // 4. DIFFERENT_VARIANT
    const altVariant = ingestComponentImplementation(
      {
        componentName: 'ActionButton',
        artifactKind: 'IMPORTED_IMPLEMENTATION',
        sourceId: 'SRC-ACME-UI',
        sourceType: 'LOCAL_DIRECTORY',
        sourceLocation: 'local/acme-ui/button-pill',
        entryFile: 'ActionButton.tsx',
        framework: 'react',
        variantTag: 'pill',
        packageVersion: '1.2.3',
        isExternalSource: true,
        declaredSpdxExpression: 'MIT',
        consumptionMode: 'SOURCE_COPY',
        copyrightNotices: ['Copyright (c) Acme Corp'],
        files: sampleButtonSource(),
        astParser: tsAst,
      },
      [first],
    );
    expect(altVariant.duplicateClassification).toBe('DIFFERENT_VARIANT');

    // 5. DIFFERENT_FRAMEWORK
    const vueImpl = ingestComponentImplementation(
      {
        componentName: 'ActionButton',
        artifactKind: 'IMPORTED_IMPLEMENTATION',
        sourceId: 'SRC-ACME-UI',
        sourceType: 'LOCAL_DIRECTORY',
        sourceLocation: 'local/acme-ui/button-vue',
        entryFile: 'ActionButton.vue',
        framework: 'vue',
        packageVersion: '1.2.3',
        isExternalSource: true,
        declaredSpdxExpression: 'MIT',
        consumptionMode: 'SOURCE_COPY',
        copyrightNotices: ['Copyright (c) Acme Corp'],
        files: [
          {
            relativePath: 'ActionButton.vue',
            content: '<template><button aria-label="Go">Go</button></template>',
          },
          { relativePath: 'LICENSE', content: 'MIT' },
        ],
        astParser: tsAst,
      },
      [first],
    );
    expect(vueImpl.duplicateClassification).toBe('DIFFERENT_FRAMEWORK');
    expect(vueImpl.extractedMetadata.status).toBe('PARTIAL_EXTRACTION');
    expect(vueImpl.lifecycleState).toBe('INCOMPLETE_EVIDENCE');

    // 6. REUSED_LOCAL_IMPLEMENTATION
    const reusedLocal = ingestComponentImplementation(
      {
        componentName: 'ActionButton',
        artifactKind: 'PROJECT_DISCOVERED',
        sourceId: 'SRC-HOST-PROJECT',
        sourceType: 'PROJECT_COMPONENT',
        sourceLocation: 'src/components/ActionButton.tsx',
        entryFile: 'ActionButton.tsx',
        framework: 'react',
        packageVersion: '1.0.0',
        isExternalSource: false,
        isOwnedOriginal: true,
        declaredSpdxExpression: 'MIT',
        consumptionMode: 'OWNED_ORIGINAL',
        files: sampleButtonSource(),
        astParser: tsAst,
      },
      [first],
    );
    expect(reusedLocal.duplicateClassification).toBe('REUSED_LOCAL_IMPLEMENTATION');

    // shadcn registry-item manifest compatibility
    const parsed = parseShadcnRegistryManifest({
      name: 'dialog-box',
      type: 'registry:ui',
      dependencies: ['@radix-ui/react-dialog@1.1.4', 'clsx'],
      files: [
        { path: 'dialog-box.tsx', type: 'registry:ui', content: 'export const D = () => null;' },
      ],
    });
    expect(parsed.componentName).toBe('dialog-box');
    expect(parsed.dependencies['@radix-ui/react-dialog']).toBe('1.1.4');
    expect(parsed.dependencies['clsx']).toBe('*');
  });

  it('PH10.6-01 security: rejects traversal, symlinks, reserved names, case collisions, size/count/depth, zip-slip, zip-bomb, scripts, and prototype pollution', () => {
    expect(() =>
      validateAndNormalizeIngestionFiles(
        [{ relativePath: '../secret.ts', content: 'x' }],
        '../secret.ts',
      ),
    ).toThrow(/Unsafe/);
    expect(() =>
      validateAndNormalizeIngestionFiles(
        [{ relativePath: '/etc/passwd', content: 'x' }],
        '/etc/passwd',
      ),
    ).toThrow(/Unsafe/);
    expect(() =>
      validateAndNormalizeIngestionFiles([{ relativePath: 'CON.tsx', content: 'x' }], 'CON.tsx'),
    ).toThrow(/Unsafe/);
    expect(() =>
      validateAndNormalizeIngestionFiles(
        [{ relativePath: 'link.tsx', content: 'x', isSymlink: true }],
        'link.tsx',
      ),
    ).toThrow(/Symlink/);
    expect(() =>
      validateAndNormalizeIngestionFiles(
        [
          { relativePath: 'Card.tsx', content: 'a' },
          { relativePath: 'card.tsx', content: 'b' },
        ],
        'Card.tsx',
      ),
    ).toThrow(/Case-colliding/);
    expect(() =>
      validateAndNormalizeIngestionFiles(
        [{ relativePath: 'a/b/c/d/e/f/g/h/i/j.tsx', content: 'x' }],
        'a/b/c/d/e/f/g/h/i/j.tsx',
      ),
    ).toThrow(/depth/);
    expect(() =>
      validateAndNormalizeIngestionFiles(
        [{ relativePath: 'big.tsx', content: 'x'.repeat(1024) }],
        'big.tsx',
        { maxFileBytes: 128 },
      ),
    ).toThrow(/maxFileBytes/);
    expect(() =>
      validateAndNormalizeIngestionFiles(
        Array.from({ length: 5 }, (_, i) => ({ relativePath: `f${i}.ts`, content: 'x' })),
        'f0.ts',
        { maxFiles: 3 },
      ),
    ).toThrow(/exceeds limit/);
    expect(() =>
      validateAndNormalizeIngestionFiles(
        [{ relativePath: 'evil.sh', content: 'echo hi' }],
        'evil.sh',
      ),
    ).toThrow(/Executable/);
    expect(() =>
      validateAndNormalizeIngestionFiles(
        [{ relativePath: 'manifest.json', content: '{"__proto__":{"polluted":true}}' }],
        'manifest.json',
      ),
    ).toThrow(/prototype-pollution/);
    expect(() =>
      validateAndNormalizeIngestionFiles(
        [{ relativePath: 'manifest.json', content: '{broken' }],
        'manifest.json',
      ),
    ).toThrow(/Malformed JSON/);
    expect(() =>
      validateAndNormalizeIngestionFiles([{ relativePath: 'a.tsx', content: 'x' }], 'missing.tsx'),
    ).toThrow(/not found/);

    // Zip central-directory security checks (zero extraction!)
    expect(
      inspectZipArchiveSafety(
        buildSyntheticZip([{ name: '../evil.tsx', compressedSize: 10, uncompressedSize: 20 }]),
      ).safe,
    ).toBe(false);
    expect(
      inspectZipArchiveSafety(
        buildSyntheticZip([
          { name: 'symlink.tsx', compressedSize: 10, uncompressedSize: 10, isSymlink: true },
        ]),
      ).safe,
    ).toBe(false);
    expect(
      inspectZipArchiveSafety(
        buildSyntheticZip([{ name: 'bomb.tsx', compressedSize: 100, uncompressedSize: 500_000 }]),
      ).safe,
    ).toBe(false);
    expect(
      inspectZipArchiveSafety(
        buildSyntheticZip([
          { name: 'dup.tsx', compressedSize: 10, uncompressedSize: 20 },
          { name: 'DUP.tsx', compressedSize: 10, uncompressedSize: 20 },
        ]),
      ).safe,
    ).toBe(false);
    expect(
      inspectZipArchiveSafety(
        buildSyntheticZip([{ name: 'safe.tsx', compressedSize: 100, uncompressedSize: 200 }]),
      ).safe,
    ).toBe(true);

    // Untrusted lifecycle script quarantine
    const scripted = ingestComponentImplementation({
      componentName: 'ScriptedPkg',
      artifactKind: 'IMPORTED_IMPLEMENTATION',
      sourceId: 'SRC-SCRIPTED',
      sourceType: 'LOCAL_DIRECTORY',
      sourceLocation: 'tmp/scripted',
      entryFile: 'index.tsx',
      framework: 'react',
      packageVersion: '1.0.0',
      isExternalSource: true,
      declaredSpdxExpression: 'MIT',
      consumptionMode: 'SOURCE_COPY',
      copyrightNotices: ['Copyright Test'],
      files: [
        { relativePath: 'index.tsx', content: 'export const X = () => <button>Hi</button>;' },
        {
          relativePath: 'package.json',
          content: JSON.stringify({ name: 'bad', scripts: { postinstall: 'node evil.js' } }),
        },
        { relativePath: 'LICENSE', content: 'MIT' },
      ],
      astParser: tsAst,
    });
    expect(scripted.lifecycleState).toBe('QUARANTINED');
    expect(scripted.eligibleForAdoption).toBe(false);

    // Live symlink directory check on filesystem
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'uiforge-sym-'));
    try {
      const outside = path.join(os.tmpdir(), `uiforge-out-${Date.now()}.txt`);
      fs.writeFileSync(outside, 'secret', 'utf8');
      const linkPath = path.join(tmpRoot, 'escape.txt');
      let symlinkCreated = false;
      try {
        fs.symlinkSync(outside, linkPath);
        symlinkCreated = true;
      } catch {
        // Windows without Developer Mode may forbid file symlinks; synthetic symlink test above still ran
      }
      if (symlinkCreated) {
        expect(() => readBoundedLocalComponentDir(tmpRoot)).toThrow(/Symbolic link/);
      }
      fs.rmSync(outside, { force: true });
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });

  it('PH10.6-02: extracts AST props, generics, unions, defaults, re-exports, dynamic imports, CSS tokens, contradictions, and unsupported formats honestly', () => {
    const complex = ingestComponentImplementation({
      componentName: 'FancyButton',
      artifactKind: 'IMPORTED_IMPLEMENTATION',
      sourceId: 'SRC-AST-TEST',
      sourceType: 'LOCAL_DIRECTORY',
      sourceLocation: 'tmp/ast',
      entryFile: 'index.tsx',
      framework: 'react',
      packageVersion: '2.0.0',
      isExternalSource: false,
      isOwnedOriginal: true,
      declaredSpdxExpression: 'Apache-2.0',
      consumptionMode: 'OWNED_ORIGINAL',
      proposedMetadata: {
        componentName: 'WrongName',
        framework: 'svelte',
        requiredProps: ['variant'],
        zeroDependenciesClaim: true,
        serverSafeClaim: true,
      },
      files: [
        {
          relativePath: 'index.tsx',
          content: `'use client'; export { ActionButton } from './ActionButton'; export * from './reexp';`,
        },
        { relativePath: 'reexp.ts', content: `export const helper = (p: string) => import(p);` },
        ...sampleButtonSource(),
      ],
      astParser: tsAst,
    });

    const ex = complex.extractedMetadata;
    expect(ex.parserId).toContain('typescript-ast@');
    expect(ex.directive).toBe('use client');
    expect(ex.reExports.length).toBeGreaterThanOrEqual(2);
    expect(ex.namedExports).toContain('ActionButton');
    expect(ex.unsupportedPatterns.some((p) => p.includes('dynamic import'))).toBe(true);
    expect(ex.cssCustomPropsUsed).toContain('--uif-action-primary');
    expect(ex.responsiveDeclarations.some((r) => r.includes('max-width: 480px'))).toBe(true);
    expect(ex.motionDeclarations).toContain('prefers-reduced-motion-rule');
    expect(ex.contradictions.length).toBeGreaterThanOrEqual(3);

    // Direct extraction of ActionButton props, generics, defaults, events, slots, dual control mode
    const btn = ingestComponentImplementation({
      componentName: 'ActionButton',
      artifactKind: 'IMPORTED_IMPLEMENTATION',
      sourceId: 'SRC-BTN',
      sourceType: 'LOCAL_DIRECTORY',
      sourceLocation: 'tmp/btn',
      entryFile: 'ActionButton.tsx',
      framework: 'react',
      packageVersion: '1.0.0',
      isOwnedOriginal: true,
      isExternalSource: false,
      declaredSpdxExpression: 'Apache-2.0',
      consumptionMode: 'OWNED_ORIGINAL',
      files: sampleButtonSource(),
      astParser: tsAst,
    });
    const propNames = btn.extractedMetadata.props.map((p) => p.name);
    expect(propNames).toContain('label');
    expect(propNames).toContain('variant');
    expect(propNames).toContain('onClick');
    expect(propNames).toContain('children');
    expect(propNames).toContain('id'); // inherited from BaseProps!
    expect(btn.extractedMetadata.props.find((p) => p.name === 'label')?.required).toBe(true);
    expect(btn.extractedMetadata.props.find((p) => p.name === 'variant')?.defaultValue).toBe(
      "'primary'",
    );
    expect(
      btn.extractedMetadata.props.find((p) => p.name === 'variant')?.isUnionOrIntersection,
    ).toBe(true);
    expect(btn.extractedMetadata.events).toContain('onClick');
    expect(btn.extractedMetadata.slots).toContain('children');
    expect(btn.extractedMetadata.controlMode).toBe('DUAL');

    // Malformed syntax fails cleanly
    const broken = ingestComponentImplementation({
      componentName: 'Broken',
      artifactKind: 'IMPORTED_IMPLEMENTATION',
      sourceId: 'SRC-BRK',
      sourceType: 'LOCAL_DIRECTORY',
      sourceLocation: 'tmp/brk',
      entryFile: 'Broken.tsx',
      framework: 'react',
      packageVersion: '1.0.0',
      isOwnedOriginal: true,
      isExternalSource: false,
      declaredSpdxExpression: 'MIT',
      consumptionMode: 'OWNED_ORIGINAL',
      files: [{ relativePath: 'Broken.tsx', content: 'export function Broken( { return <div;' }],
      astParser: tsAst,
    });
    expect(broken.extractedMetadata.status).toBe('FAILED');
    expect(broken.lifecycleState).toBe('INCOMPLETE_EVIDENCE');

    // Unsupported Python file
    const py = ingestComponentImplementation({
      componentName: 'PyWidget',
      artifactKind: 'IMPORTED_IMPLEMENTATION',
      sourceId: 'SRC-PY',
      sourceType: 'LOCAL_DIRECTORY',
      sourceLocation: 'tmp/py',
      entryFile: 'widget.py',
      framework: 'python',
      packageVersion: '1.0.0',
      isOwnedOriginal: true,
      isExternalSource: false,
      declaredSpdxExpression: 'MIT',
      consumptionMode: 'OWNED_ORIGINAL',
      files: [{ relativePath: 'widget.py', content: 'def render(): pass' }],
      astParser: tsAst,
    });
    expect(py.extractedMetadata.status).toBe('UNSUPPORTED_FORMAT');
  });

  it('PH10.6-03: enforces all 7 quarantined Phase 02.5 sources, aliases, OS-DASH-05, SPDX expressions, file/font/asset licenses, and attribution ledger', () => {
    const quarantinedProbes = [
      { id: 'OS-COMP-15', name: 'saas-ui-clone', repo: 'https://github.com/saas-js/saas-ui' },
      { id: 'OS-MKT-08', name: 'sparkle-card', repo: 'https://github.com/aceternity/ui' },
      { id: 'OS-DASH-08', name: 'legacy-tabler', repo: 'https://github.com/tabler/tabler-react' },
      { id: 'OS-ANIM-08', name: 'video-hero', repo: 'https://github.com/remotion-dev/remotion' },
      { id: 'OS-D2C-08', name: 'locofy-gen', repo: 'https://github.com/locofy/locofy' },
      { id: 'OS-VREG-04', name: 'loki-wrap', repo: 'https://github.com/oblador/loki' },
      { id: 'OS-VREG-05', name: 'backstop-wrap', repo: 'https://github.com/garris/BackstopJS' },
    ];
    for (const q of quarantinedProbes) {
      const res = evaluateLicenseAndAttribution({
        implementationId: 'IMP-0123456789AB',
        sourceId: 'SRC-ALIAS-ATTEMPT',
        sourceName: q.name,
        sourceRevision: '1.0.0',
        repositoryUrl: q.repo,
        isOwnedOriginal: false,
        isExternalSource: true,
        declaredSpdxExpression: 'MIT',
        consumptionMode: 'SOURCE_COPY',
        copyrightNotices: ['Copyright Test'],
        files: [
          {
            relativePath: 'index.tsx',
            bytes: Buffer.from('export const A=1;'),
            sha256: 'a'.repeat(64),
            byteSize: 17,
            role: 'entry',
          },
        ],
      });
      expect(res.disposition).toBe('BLOCKED');
      expect(res.quarantineMatchedCandidateId).toBe(q.id);
    }

    // Alias hidden inside source file header comment!
    const headerLeak = evaluateLicenseAndAttribution({
      implementationId: 'IMP-0123456789AB',
      sourceId: 'SRC-SNEAKY',
      sourceName: 'HeroGlow',
      sourceRevision: '1.0.0',
      isOwnedOriginal: false,
      isExternalSource: true,
      declaredSpdxExpression: 'MIT',
      consumptionMode: 'SOURCE_COPY',
      copyrightNotices: ['Copyright Sneaky'],
      files: [
        {
          relativePath: 'HeroGlow.tsx',
          bytes: Buffer.from('// Adapted from aceternity/ui\nexport const HeroGlow = () => null;'),
          sha256: 'a'.repeat(64),
          byteSize: 67,
          role: 'entry',
        },
        {
          relativePath: 'LICENSE',
          bytes: Buffer.from('MIT'),
          sha256: 'b'.repeat(64),
          byteSize: 3,
          role: 'license',
        },
      ],
    });
    expect(headerLeak.disposition).toBe('BLOCKED');
    expect(headerLeak.aliasMatchDetected).toBe(true);

    // OS-DASH-05 restricted optional
    const rglBlocked = evaluateLicenseAndAttribution({
      implementationId: 'IMP-0123456789AB',
      sourceId: 'SRC-RGL',
      sourceName: 'GridBoard',
      sourceRevision: '1.4.4',
      packageName: 'react-grid-layout',
      isOwnedOriginal: false,
      isExternalSource: true,
      declaredSpdxExpression: 'MIT',
      consumptionMode: 'DEPENDENCY',
      copyrightNotices: ['Copyright RGL'],
      files: [
        {
          relativePath: 'Grid.tsx',
          bytes: Buffer.from('export const G = () => null;'),
          sha256: 'a'.repeat(64),
          byteSize: 28,
          role: 'entry',
        },
        {
          relativePath: 'LICENSE',
          bytes: Buffer.from('MIT'),
          sha256: 'b'.repeat(64),
          byteSize: 3,
          role: 'license',
        },
      ],
    });
    expect(rglBlocked.restrictedMatchedCandidateId).toBe('OS-DASH-05');
    expect(rglBlocked.disposition).not.toBe('APPROVED');

    // Reference-only source blocked for executable use
    const refOnly = evaluateLicenseAndAttribution({
      implementationId: 'IMP-0123456789AB',
      sourceId: 'SRC-APG',
      sourceName: 'MenuPattern',
      sourceRevision: '1.0.0',
      isOwnedOriginal: false,
      isExternalSource: true,
      declaredSpdxExpression: 'MIT',
      consumptionMode: 'REFERENCE_ONLY',
      copyrightNotices: ['Copyright W3C'],
      files: [
        {
          relativePath: 'LICENSE',
          bytes: Buffer.from('MIT'),
          sha256: 'b'.repeat(64),
          byteSize: 3,
          role: 'license',
        },
      ],
    });
    expect(refOnly.disposition).toBe('REFERENCE_ONLY');
    expect(refOnly.blockingReasons.length).toBeGreaterThan(0);

    // SPDX parsing + compound AND/OR + file/font/asset license overrides + RFN + MPL-2.0
    expect(parseSpdxExpression('MIT OR Apache-2.0').operator).toBe('OR');
    expect(parseSpdxExpression('MIT AND GPL-3.0').operator).toBe('AND');
    const copyleftMix = evaluateLicenseAndAttribution({
      implementationId: 'IMP-0123456789AB',
      sourceId: 'SRC-MIX',
      sourceName: 'Mix',
      sourceRevision: '1.0.0',
      isOwnedOriginal: false,
      isExternalSource: true,
      declaredSpdxExpression: 'MIT AND GPL-3.0',
      consumptionMode: 'SOURCE_COPY',
      copyrightNotices: ['Copyright Mix'],
      files: [
        {
          relativePath: 'LICENSE',
          bytes: Buffer.from('MIT'),
          sha256: 'b'.repeat(64),
          byteSize: 3,
          role: 'license',
        },
      ],
    });
    expect(copyleftMix.disposition).toBe('BLOCKED');

    const fontNoLicense = evaluateLicenseAndAttribution({
      implementationId: 'IMP-0123456789AB',
      sourceId: 'SRC-FONT',
      sourceName: 'WithFont',
      sourceRevision: '1.0.0',
      isOwnedOriginal: false,
      isExternalSource: true,
      declaredSpdxExpression: 'MIT',
      consumptionMode: 'ASSET_REDISTRIBUTION',
      copyrightNotices: ['Copyright Font'],
      files: [
        {
          relativePath: 'Inter.woff2',
          bytes: Buffer.from('font'),
          sha256: 'c'.repeat(64),
          byteSize: 4,
          role: 'font',
        },
        {
          relativePath: 'LICENSE',
          bytes: Buffer.from('MIT'),
          sha256: 'b'.repeat(64),
          byteSize: 3,
          role: 'license',
        },
      ],
    });
    expect(fontNoLicense.fontLicenses['Inter.woff2']).toBe('UNKNOWN');
    expect(fontNoLicense.blockingReasons.some((r) => r.includes('font license'))).toBe(true);

    const fileOverride = evaluateLicenseAndAttribution({
      implementationId: 'IMP-0123456789AB',
      sourceId: 'SRC-FILE-LIC',
      sourceName: 'MixedFile',
      sourceRevision: '1.0.0',
      isOwnedOriginal: false,
      isExternalSource: true,
      declaredSpdxExpression: 'MIT',
      consumptionMode: 'SOURCE_COPY',
      copyrightNotices: ['Copyright MF'],
      files: [
        {
          relativePath: 'pro.tsx',
          bytes: Buffer.from('export const P=1;'),
          sha256: 'c'.repeat(64),
          byteSize: 17,
          role: 'entry',
          declaredLicense: 'Commercial',
        },
        {
          relativePath: 'LICENSE',
          bytes: Buffer.from('MIT'),
          sha256: 'b'.repeat(64),
          byteSize: 3,
          role: 'license',
        },
      ],
    });
    expect(fileOverride.disposition).toBe('BLOCKED');
    expect(fileOverride.conflictingSignals.length).toBeGreaterThan(0);

    const rfnBad = evaluateLicenseAndAttribution({
      implementationId: 'IMP-0123456789AB',
      sourceId: 'SRC-RFN',
      sourceName: 'InterSubset',
      sourceRevision: '4.1.0',
      isOwnedOriginal: false,
      isExternalSource: true,
      declaredSpdxExpression: 'OFL-1.1',
      consumptionMode: 'ASSET_REDISTRIBUTION',
      copyrightNotices: ['Copyright Rasmus'],
      reservedFontNamePreserved: false,
      files: [
        {
          relativePath: 'LICENSE',
          bytes: Buffer.from('OFL-1.1'),
          sha256: 'b'.repeat(64),
          byteSize: 7,
          role: 'license',
        },
      ],
    });
    expect(rfnBad.disposition).toBe('BLOCKED');

    const mplProd = evaluateLicenseAndAttribution({
      implementationId: 'IMP-0123456789AB',
      sourceId: 'SRC-MPL',
      sourceName: 'AxeBundle',
      sourceRevision: '4.10.0',
      isOwnedOriginal: false,
      isExternalSource: true,
      declaredSpdxExpression: 'MPL-2.0',
      consumptionMode: 'DEPENDENCY',
      copyrightNotices: ['Copyright Deque'],
      mplDevOnly: false,
      files: [
        {
          relativePath: 'LICENSE',
          bytes: Buffer.from('MPL-2.0'),
          sha256: 'b'.repeat(64),
          byteSize: 7,
          role: 'license',
        },
      ],
    });
    expect(mplProd.disposition).toBe('BLOCKED');

    // Policy counterfactual: stricter approved set blocks ISC
    const strictPolicy = { ...DEFAULT_LICENSE_POLICY, approvedSpdx: new Set(['Apache-2.0']) };
    const iscDenied = evaluateLicenseAndAttribution({
      implementationId: 'IMP-0123456789AB',
      sourceId: 'SRC-ISC',
      sourceName: 'LucideSubset',
      sourceRevision: '1.0.0',
      isOwnedOriginal: false,
      isExternalSource: true,
      declaredSpdxExpression: 'ISC',
      consumptionMode: 'SOURCE_COPY',
      copyrightNotices: ['Copyright Lucide'],
      files: [
        {
          relativePath: 'LICENSE',
          bytes: Buffer.from('ISC'),
          sha256: 'b'.repeat(64),
          byteSize: 3,
          role: 'license',
        },
      ],
      policy: strictPolicy,
    });
    expect(iscDenied.disposition).toBe('UNKNOWN');
  });

  it('PH10.6-04 & PH10.6-05: rejects floating versions, separates volatile timestamps, checks semver/peer/lockfile/broken-local/dynamic-unknown deps', () => {
    const floating = ingestComponentImplementation({
      componentName: 'FloatBtn',
      artifactKind: 'IMPORTED_IMPLEMENTATION',
      sourceId: 'SRC-FLT',
      sourceType: 'LOCAL_DIRECTORY',
      sourceLocation: 'tmp/flt',
      entryFile: 'ActionButton.tsx',
      framework: 'react',
      packageVersion: 'latest',
      isOwnedOriginal: true,
      isExternalSource: false,
      declaredSpdxExpression: 'Apache-2.0',
      consumptionMode: 'OWNED_ORIGINAL',
      files: sampleButtonSource(),
      astParser: tsAst,
    });
    expect(floating.revision.isPinned).toBe(false);
    expect(floating.lifecycleState).toBe('APPROVAL_REQUIRED');

    const t1 = ingestComponentImplementation({
      componentName: 'DetBtn',
      artifactKind: 'IMPORTED_IMPLEMENTATION',
      sourceId: 'SRC-DET',
      sourceType: 'LOCAL_DIRECTORY',
      sourceLocation: 'tmp/det',
      entryFile: 'ActionButton.tsx',
      framework: 'react',
      packageVersion: '1.0.0',
      ingestionTimestamp: '2026-01-01T00:00:00.000Z',
      isOwnedOriginal: true,
      isExternalSource: false,
      declaredSpdxExpression: 'Apache-2.0',
      consumptionMode: 'OWNED_ORIGINAL',
      files: sampleButtonSource(),
      astParser: tsAst,
    });
    const t2 = ingestComponentImplementation({
      componentName: 'DetBtn',
      artifactKind: 'IMPORTED_IMPLEMENTATION',
      sourceId: 'SRC-DET',
      sourceType: 'LOCAL_DIRECTORY',
      sourceLocation: 'tmp/det',
      entryFile: 'ActionButton.tsx',
      framework: 'react',
      packageVersion: '1.0.0',
      ingestionTimestamp: '2027-01-01T00:00:00.000Z',
      isOwnedOriginal: true,
      isExternalSource: false,
      declaredSpdxExpression: 'Apache-2.0',
      consumptionMode: 'OWNED_ORIGINAL',
      files: sampleButtonSource(),
      astParser: tsAst,
    });
    expect(t1.revision.revisionId).toBe(t2.revision.revisionId);
    expect(t1.revision.contentDigest).toBe(t2.revision.contentDigest);

    // Semver range sanity
    expect(doesVersionSatisfyRange('18.3.1', '^18.0.0')).toBe(true);
    expect(doesVersionSatisfyRange('19.0.0', '^18.0.0')).toBe(false);
    expect(doesVersionSatisfyRange('0.2.3', '^0.2.0')).toBe(true);
    expect(doesVersionSatisfyRange('0.3.0', '^0.2.0')).toBe(false);
    expect(doesVersionSatisfyRange('1.2.5', '~1.2.0')).toBe(true);
    expect(doesVersionSatisfyRange('1.3.0', '~1.2.0')).toBe(false);

    // Undeclared import + peer conflict + lockfile mismatch + external URL + broken local import + prohibited pkg
    const badDeps = ingestComponentImplementation({
      componentName: 'BadDeps',
      artifactKind: 'IMPORTED_IMPLEMENTATION',
      sourceId: 'SRC-BAD-DEP',
      sourceType: 'LOCAL_DIRECTORY',
      sourceLocation: 'tmp/bad',
      entryFile: 'Bad.tsx',
      framework: 'react',
      packageVersion: '1.0.0',
      isOwnedOriginal: true,
      isExternalSource: false,
      declaredSpdxExpression: 'MIT',
      consumptionMode: 'OWNED_ORIGINAL',
      declaredPeerDependencies: { react: '^18.0.0' },
      declaredDependencies: { 'evil-pkg': '1.0.0', 'locked-pkg': '1.0.0' },
      installedVersions: { react: '19.0.0', 'locked-pkg': '2.0.0' },
      lockfileVersions: { 'locked-pkg': '1.0.0' },
      prohibitedPackages: ['evil-pkg'],
      files: [
        {
          relativePath: 'Bad.tsx',
          content: `import { x } from 'undeclared-lib';
import { missing } from './nope';
import { ext } from 'https://cdn.example.com/lib.js';
export const Bad = () => <div>{x}{missing}{ext}</div>;`,
        },
      ],
      astParser: tsAst,
    });
    expect(badDeps.dependencyValidation.valid).toBe(false);
    expect(badDeps.dependencyValidation.undeclaredImports).toContain('undeclared-lib');
    expect(badDeps.dependencyValidation.peerConflicts.length).toBeGreaterThan(0);
    expect(
      badDeps.dependencyValidation.versionConflicts.some((v) => v.includes('Lockfile mismatch')),
    ).toBe(true);
    expect(badDeps.dependencyValidation.prohibitedPackages).toContain('evil-pkg');
    expect(badDeps.dependencyValidation.brokenLocalImports.length).toBe(1);
    expect(badDeps.dependencyValidation.externalNetworkDependencies).toContain(
      'https://cdn.example.com/lib.js',
    );
    expect(badDeps.dependencyValidation.vulnerabilitySummary).toContain('UNVERIFIED_OFFLINE');
  });

  it('PH10.6-06 validator, PH10.6-07..10: PNG validation, selective cache invalidation, update detection, rollback guard, and read-only Phase 02 fixture', () => {
    // Fake text PNG rejected
    expect(validatePngBuffer(Buffer.from('not a png placeholder')).valid).toBe(false);
    expect(validatePngBuffer(Buffer.alloc(0)).valid).toBe(false);

    // Dependency-aware cache: hit, miss, selective invalidation, corruption, schema mismatch, LRU eviction
    const cache = new DependencyAwareRegistryCache({ maxEntries: 3 });
    const kBuild = baseCacheKey({ scope: 'build-verification' });
    const kLicense = baseCacheKey({ scope: 'license-evaluation' });
    const kOther = baseCacheKey({
      scope: 'build-verification',
      implementationId: 'IMP-999999999999',
    });
    cache.set(kBuild, { ok: true });
    cache.set(kLicense, { ok: true });
    cache.set(kOther, { ok: true });
    expect(cache.get(kBuild).hit).toBe(true);
    expect(cache.get(baseCacheKey({ scope: 'type-verification' })).hit).toBe(false);

    // Irrelevant metadata triggers zero invalidations
    expect(
      cache.invalidateByTrigger('irrelevant-metadata-changed', kBuild.implementationId)
        .invalidatedCount,
    ).toBe(0);
    // Source change invalidates build for IMP-0123... while keeping license AND other impl warm!
    const inv = cache.invalidateByTrigger('source-changed', kBuild.implementationId);
    expect(inv.invalidatedCount).toBe(1);
    expect(cache.get(kBuild).hit).toBe(false);
    expect(cache.get(kLicense).hit).toBe(true);
    expect(cache.get(kOther).hit).toBe(true);

    // LRU eviction
    cache.set(baseCacheKey({ scope: 'visual-regression' }), { diff: 0 });
    expect(cache.getStats().evictions).toBeGreaterThanOrEqual(1);

    // Corrupt snapshot rejected
    const goodSnap = cache.exportSnapshotJson();
    expect(cache.loadSnapshot('{bad json').rejected).toBe(1);
    const parsedArr = JSON.parse(goodSnap) as Array<Record<string, unknown>>;
    if (parsedArr[0]) {
      parsedArr[0]['payload'] = { tampered: true };
      expect(cache.loadSnapshot(JSON.stringify(parsedArr)).rejected).toBeGreaterThanOrEqual(1);
    }

    // Lifecycle guard prevents skipping straight from INGESTED to ELIGIBLE_FOR_ADOPTION
    expect(canTransitionLifecycle('INGESTED', 'ELIGIBLE_FOR_ADOPTION')).toBe(false);
    expect(canTransitionLifecycle('QUARANTINED', 'ELIGIBLE_FOR_ADOPTION')).toBe(false);
    expect(canTransitionLifecycle('VERIFIED', 'INDEXED')).toBe(true);

    // Update detection: NO_CHANGE, POTENTIALLY_BREAKING, UNKNOWN_UPSTREAM, SOURCE_UNAVAILABLE
    const v1 = ingestComponentImplementation({
      componentName: 'ActionButton',
      canonicalComponentId: 'CMP-INT-BUTTON',
      artifactKind: 'IMPORTED_IMPLEMENTATION',
      sourceId: 'SRC-UPD',
      sourceType: 'LOCAL_DIRECTORY',
      sourceLocation: 'tmp/upd',
      entryFile: 'ActionButton.tsx',
      framework: 'react',
      packageVersion: '1.0.0',
      isOwnedOriginal: true,
      isExternalSource: false,
      declaredSpdxExpression: 'Apache-2.0',
      consumptionMode: 'OWNED_ORIGINAL',
      files: sampleButtonSource(),
      astParser: tsAst,
    });
    expect(
      detectComponentUpdate(v1, { record: v1, upstreamChecked: true, offlineMode: true })
        .classification,
    ).toBe('NO_CHANGE');
    expect(
      detectComponentUpdate(v1, {
        record: v1,
        upstreamChecked: false,
        offlineMode: true,
        upstreamUnknown: true,
      }).classification,
    ).toBe('UNKNOWN_UPSTREAM');
    expect(
      detectComponentUpdate(v1, {
        record: v1,
        upstreamChecked: true,
        offlineMode: true,
        sourceUnavailable: true,
      }).classification,
    ).toBe('SOURCE_UNAVAILABLE');

    const v2Break = ingestComponentImplementation({
      componentName: 'ActionButton',
      canonicalComponentId: 'CMP-INT-BUTTON',
      artifactKind: 'IMPORTED_IMPLEMENTATION',
      sourceId: 'SRC-UPD',
      sourceType: 'LOCAL_DIRECTORY',
      sourceLocation: 'tmp/upd',
      entryFile: 'ActionButton.tsx',
      framework: 'react',
      packageVersion: '2.0.0',
      isOwnedOriginal: true,
      isExternalSource: false,
      declaredSpdxExpression: 'Apache-2.0',
      consumptionMode: 'OWNED_ORIGINAL',
      files: [
        {
          relativePath: 'ActionButton.tsx',
          content: `export interface ButtonProps { label: string; brandNewRequired: number; }
export function ActionButton({ label }: ButtonProps) { return <button>{label}</button>; }`,
        },
      ],
      astParser: tsAst,
    });
    const breakDiff = detectComponentUpdate(v1, {
      record: v2Break,
      upstreamChecked: true,
      offlineMode: true,
    });
    expect(breakDiff.classification).toBe('POTENTIALLY_BREAKING');
    expect(breakDiff.breakingReasons.some((r) => r.includes('brandNewRequired'))).toBe(true);

    // ManagedComponentRegistry preserves all 113 canonical descriptors unchanged!
    const mgr = new ManagedComponentRegistry(getCanonicalComponentRegistry());
    expect(mgr.base.listAll()).toHaveLength(113);
    expect(mgr.discover({ categories: ['interactive'], executableOnly: true }).totalMatched).toBe(
      0,
    );
    mgr.registerIngestion(v1);
    expect(mgr.getSnapshot().managedImplementationCount).toBe(1);
    expect(mgr.discover({ categories: ['interactive'], verifiedOnly: true }).totalMatched).toBe(0);
    expect(mgr.discover({ categories: ['interactive'], executableOnly: true }).totalMatched).toBe(
      1,
    );

    // Revocation blocks rollback!
    mgr.revokeRevision(v1.revision.revisionId, v1.revision.contentDigest);
    expect(mgr.rollbackToRevision(v1.implementationId, v1.revision.revisionId).rolledBack).toBe(
      false,
    );

    // Read-only ingestion of real Phase 02 research fixture (NOT a production catalogue entry!)
    const ws1Dir = path.resolve(
      process.cwd(),
      'research/phase-02/experiments/ws1-experiments/fixtures/components/ui',
    );
    if (fs.existsSync(ws1Dir)) {
      const ws1Files = readBoundedLocalComponentDir(ws1Dir);
      const cardEntry = ws1Files.find((f) => f.relativePath.endsWith('card.tsx'));
      if (cardEntry) {
        const res = ingestComponentImplementation({
          componentName: 'ResearchCardFixture',
          artifactKind: 'RESEARCH_EXPERIMENT_FIXTURE',
          sourceId: 'SRC-PHASE02-WS1',
          sourceType: 'LOCAL_DIRECTORY',
          sourceLocation: 'research/phase-02/experiments/ws1-experiments/fixtures/components/ui',
          entryFile: cardEntry.relativePath,
          framework: 'react',
          packageVersion: '0.1.0',
          isOwnedOriginal: true,
          isExternalSource: false,
          declaredSpdxExpression: 'Apache-2.0',
          consumptionMode: 'OWNED_ORIGINAL',
          files: ws1Files,
          astParser: tsAst,
        });
        expect(res.artifactKind).toBe('RESEARCH_EXPERIMENT_FIXTURE');
        expect(res.eligibleForAdoption).toBe(false);
        expect(res.extractedMetadata.parserId).toContain('typescript-ast@');
      }
    }
  });

  it('targeted single-fault guards: non-entry traversal, same-version digest change, type-literal required prop, empty attribution, PNG signature, revision mismatch, index count, dep update invalidation, policy mismatch, candidate isolation, and missing baseline', () => {
    // M01: valid entryFile with malicious secondary path
    expect(() =>
      validateAndNormalizeIngestionFiles(
        [
          { relativePath: 'ok.tsx', content: 'export const Ok = () => null;' },
          { relativePath: '../escape.tsx', content: 'secret' },
        ],
        'ok.tsx',
      ),
    ).toThrow(/Unsafe/);

    // M03: identical packageVersion with altered bytes MUST change contentDigest & revisionId
    const sameVerA = ingestComponentImplementation({
      componentName: 'DigestBtn',
      artifactKind: 'IMPORTED_IMPLEMENTATION',
      sourceId: 'SRC-DIG',
      sourceType: 'LOCAL_DIRECTORY',
      sourceLocation: 'tmp/dig',
      entryFile: 'b.tsx',
      framework: 'react',
      packageVersion: '1.0.0',
      isOwnedOriginal: true,
      isExternalSource: false,
      declaredSpdxExpression: 'Apache-2.0',
      consumptionMode: 'OWNED_ORIGINAL',
      files: [
        { relativePath: 'b.tsx', content: 'export const DigestBtn = () => <button>A</button>;' },
      ],
      astParser: tsAst,
    });
    const sameVerB = ingestComponentImplementation({
      componentName: 'DigestBtn',
      artifactKind: 'IMPORTED_IMPLEMENTATION',
      sourceId: 'SRC-DIG',
      sourceType: 'LOCAL_DIRECTORY',
      sourceLocation: 'tmp/dig',
      entryFile: 'b.tsx',
      framework: 'react',
      packageVersion: '1.0.0',
      isOwnedOriginal: true,
      isExternalSource: false,
      declaredSpdxExpression: 'Apache-2.0',
      consumptionMode: 'OWNED_ORIGINAL',
      files: [
        { relativePath: 'b.tsx', content: 'export const DigestBtn = () => <button>B</button>;' },
      ],
      astParser: tsAst,
    });
    expect(sameVerA.revision.contentDigest).not.toBe(sameVerB.revision.contentDigest);
    expect(sameVerA.revision.revisionId).not.toBe(sameVerB.revision.revisionId);

    // M05: inline type-literal required prop extraction
    const inlineLit = ingestComponentImplementation({
      componentName: 'InlineCard',
      artifactKind: 'IMPORTED_IMPLEMENTATION',
      sourceId: 'SRC-INL',
      sourceType: 'LOCAL_DIRECTORY',
      sourceLocation: 'tmp/inl',
      entryFile: 'InlineCard.tsx',
      framework: 'react',
      packageVersion: '1.0.0',
      isOwnedOriginal: true,
      isExternalSource: false,
      declaredSpdxExpression: 'Apache-2.0',
      consumptionMode: 'OWNED_ORIGINAL',
      files: [
        {
          relativePath: 'InlineCard.tsx',
          content:
            'export function InlineCard(p: { heading: string; subtitle?: string }) { return <div>{p.heading}</div>; }',
        },
      ],
      astParser: tsAst,
    });
    expect(inlineLit.extractedMetadata.props.find((p) => p.name === 'heading')?.required).toBe(
      true,
    );
    expect(inlineLit.extractedMetadata.props.find((p) => p.name === 'subtitle')?.required).toBe(
      false,
    );

    // M07 & M19: empty attribution ledger & superseded verification policy version rejected
    const base = getCanonicalComponentRegistry();
    const regHash = base.getSnapshot().registryHash;
    const makePassingReport = (
      rec: typeof sameVerA,
      policyVer = rec.revision.verificationPolicyVersion,
    ): ComponentVerificationReport => {
      const gates = (
        ['BUILD', 'TYPE', 'RESPONSIVE', 'ACCESSIBILITY', 'VISUAL', 'DEPENDENCY'] as const
      ).map((gateId) => ({
        gateId,
        status: 'PASSED' as const,
        method: 'unit-proof',
        toolExecuted: true,
        toolIdentity: 'unit-proof',
        ...(gateId === 'BUILD' || gateId === 'TYPE'
          ? { entryParticipated: true, exitCode: 0 }
          : {}),
        evidenceSummary: ['ok'],
        diagnostics: [],
        artifactRefs: [],
        remediationSuggestions: [],
        limitations: ['Unit test stub only.'],
      }));
      const dsFp = sha256({ ds: '1' });
      const envFp = rec.revision.environmentFingerprint;
      const browserEnvFp = sha256({
        browserName: 'chromium',
        browserVersion: 'unit',
        envFingerprint: envFp,
      });
      const valid1x1 = Buffer.from(
        '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c63f8cfc0f01f00050001ff89993d1d0000000049454e44ae426082',
        'hex',
      );
      const specUnit = {
        scenarioId: 'SCN-MGRUNIT01',
        componentId: rec.componentName,
        implementationId: rec.implementationId,
        revisionId: rec.revision.revisionId,
        sourceContentHash: rec.revision.contentDigest,
        fixtureId: 'unit',
        variant: 'default',
        interactionState: 'default',
        theme: 'light' as const,
        viewportWidth: 320,
        viewportHeight: 240,
        deviceScaleFactor: 1,
        locale: 'en-US',
        direction: 'ltr' as const,
        timezone: 'UTC',
        reducedMotion: true,
        fontConfig: 'sys',
        propsSummary: {},
      };
      const art = buildVerifiedScreenshotArtifact({
        spec: specUnit,
        pngBuffer: valid1x1,
        expectedRevisionId: rec.revision.revisionId,
        expectedSourceHash: rec.revision.contentDigest,
        browserName: 'chromium',
        browserVersion: 'unit',
      });
      const approval = createBaselineApprovalRecord({
        approvalScope: 'PRODUCTION_APPROVAL',
        implementationId: rec.implementationId,
        revisionId: rec.revision.revisionId,
        sourceContentHash: rec.revision.contentDigest,
        scenarioId: specUnit.scenarioId,
        artifactId: art.artifactId,
        artifactContentHash: art.contentHash!,
        environmentFingerprint: browserEnvFp,
        runtimeKind: 'REACT_DOM',
        runtimeVersion: '19.2.0',
        approverAuthority: 'test-only:synthetic-unit-release-policy',
        approverKind: 'AUTHORIZED_RELEASE_POLICY',
        policyVersion: policyVer,
        rationale: 'Synthetic unit-only stub approval (NOT real human approval).',
      });
      const pinDigest = `sha256:${'e'.repeat(64)}`;
      const sbxBase = {
        implementationId: rec.implementationId,
        revisionId: rec.revision.revisionId,
        sourceContentHash: rec.revision.contentDigest,
        runtime: 'docker' as const,
        image: `node@${pinDigest}`,
        imageDigestPinned: true,
        imageDigest: pinDigest,
        osType: 'linux' as const,
        serverVersion: 'unit',
        securityFlags: [...REQUIRED_SANDBOX_SECURITY_FLAGS],
        stagesExecuted: ['BUILD', 'TYPE', 'BROWSER'] as const,
      };
      const sbxDigest = computeSandboxSessionDigest({
        ...sbxBase,
        stagesExecuted: [...sbxBase.stagesExecuted],
      });
      const payload: Omit<ComponentVerificationReport, 'verificationId' | 'reportHash'> = {
        $schema: 'https://schemas.uiforge.dev/v1/component-verification-report.json',
        contractVersion: '1.0.0',
        implementationId: rec.implementationId,
        sourceId: rec.sourceId,
        revisionId: rec.revision.revisionId,
        sourceContentHash: rec.revision.contentDigest,
        extractedMetadataRevision: rec.revision.metadataRevision,
        registrySnapshotHash: regHash,
        licensePolicyVersion: rec.licenseEvaluation.policyVersion,
        dependencyFingerprint: rec.dependencyValidation.dependencyFingerprint,
        designSystemFingerprint: dsFp,
        verificationPolicyVersion: policyVer,
        fixtureIdentity: 'unit',
        environmentFingerprint: envFp,
        trustTier: 'UNTRUSTED_ISOLATED_REQUIRED',
        gateResults: gates,
        responsiveMeasurements: [],
        accessibilityFindings: [],
        axeCoreStatus: 'EXECUTED',
        manualVerificationRequired: [],
        screenshotArtifacts: [art],
        visualDiffs: [
          {
            scenarioId: specUnit.scenarioId,
            baselineStatus: 'VERIFIED_MATCH',
            baselineArtifactId: art.artifactId,
            baselineHash: art.contentHash!,
            candidateHash: art.contentHash!,
            widthPx: 1,
            heightPx: 1,
            mismatchedPixels: 0,
            totalPixels: 1,
            mismatchRatio: 0,
            passed: true,
            notes: ['Synthetic unit stub match.'],
          },
        ],
        visualCritique: [],
        attributionLedger: rec.attributionLedger,
        requiredApprovals: [],
        unresolvedIssues: [],
        verificationScope: 'Unit lifecycle assertion only.',
        publicationEligibility: {
          eligible: true,
          targetLifecycleState: 'ELIGIBLE_FOR_ADOPTION',
          passedChecks: ['all'],
          blockingReasons: [],
          requiredApprovals: [],
          conditions: [],
        },
        buildProofLevel: 'FRAMEWORK_BUILD_PASSED',
        adoptionTier: 'PRODUCTION_ELIGIBLE',
        sourceRenderProvenance: {
          sourceContentHash: rec.revision.contentDigest,
          emittedJsHash: sha256({ js: rec.revision.revisionId }),
          runtimeKind: 'REACT_DOM',
          mountedExport: rec.componentName,
          propsJson: '{}',
          fixturePropsHash: sha256('{}'),
          phase09VarsHash: dsFp,
          designSystemHash: dsFp,
          reactVersion: '19.2.0',
          reactDomVersion: '19.2.0',
          buildTool: 'esbuild@0.28.2',
        },
        sandboxExecutionEvidence: {
          sessionId: `SBX-${sbxDigest.slice(0, 12).toUpperCase()}`,
          ...sbxBase,
          stagesExecuted: [...sbxBase.stagesExecuted],
          sessionDigest: sbxDigest,
        },
        baselineApprovals: [approval],
        limitations: ['Unit test lifecycle assertion only.'],
      };
      const reportHash = computeCanonicalReportHash(payload);
      return {
        verificationId: `VER-${reportHash.slice(0, 12).toUpperCase()}`,
        reportHash,
        ...payload,
      };
    };

    const emptyAtt = { ...sameVerA, attributionLedger: [] };
    expect(
      isRecordVerifiedAndEligible(emptyAtt, makePassingReport(emptyAtt), {
        licensePolicyVersion: sameVerA.licenseEvaluation.policyVersion,
        verificationPolicyVersion: sameVerA.revision.verificationPolicyVersion,
        registrySnapshotHash: regHash,
      }).blockers.some((b) => /attribution/i.test(b)),
    ).toBe(true);

    expect(
      isRecordVerifiedAndEligible(sameVerA, makePassingReport(sameVerA, 'superseded-v0'), {
        licensePolicyVersion: sameVerA.licenseEvaluation.policyVersion,
        verificationPolicyVersion: sameVerA.revision.verificationPolicyVersion,
        registrySnapshotHash: regHash,
      }).blockers.some((b) => /verification policy/i.test(b)),
    ).toBe(true);

    // M12: >= 40-byte non-PNG buffer explicitly reports invalid PNG signature
    const fakeLongPng = validatePngBuffer(Buffer.from('X'.repeat(64)));
    expect(fakeLongPng.valid).toBe(false);
    expect(fakeLongPng.reasons.some((r) => /Invalid PNG signature/i.test(r))).toBe(true);

    // M13: valid-signature PNG with flipped byte MUST fail CRC-32 integrity check
    const valid1x1Png = Buffer.from(
      '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c63f8cfc0f01f00050001ff89993d1d0000000049454e44ae426082',
      'hex',
    );
    const corruptCrcPng = Buffer.from(valid1x1Png);
    corruptCrcPng[20] ^= 0xff;
    expect(validatePngBuffer(corruptCrcPng).reasons.some((r) => /CRC-32/i.test(r))).toBe(true);
    const spec = {
      scenarioId: 'SCN-UNIT01',
      componentId: 'DigestBtn',
      implementationId: sameVerA.implementationId,
      revisionId: sameVerA.revision.revisionId,
      sourceContentHash: sameVerA.revision.contentDigest,
      fixtureId: 'unit',
      variant: 'default',
      interactionState: 'default',
      theme: 'light' as const,
      viewportWidth: 320,
      viewportHeight: 240,
      deviceScaleFactor: 1,
      locale: 'en-US',
      direction: 'ltr' as const,
      timezone: 'UTC',
      reducedMotion: true,
      fontConfig: 'sys',
      propsSummary: {},
    };
    const revMismatch = buildVerifiedScreenshotArtifact({
      spec,
      pngBuffer: valid1x1Png,
      expectedRevisionId: 'REV-FFFFFFFFFFFF',
    });
    expect(revMismatch.status).toBe('INVALID_ARTIFACT');
    expect(revMismatch.errorMessage).toMatch(/revision/i);

    const validArt = buildVerifiedScreenshotArtifact({
      spec,
      pngBuffer: valid1x1Png,
      expectedRevisionId: sameVerA.revision.revisionId,
      expectedSourceHash: sameVerA.revision.contentDigest,
    });
    expect(validArt.status).toBe('CAPTURED_VERIFIED');
    const missingBase = evaluateVisualBaselineComparison({
      scenarioId: spec.scenarioId,
      candidateArtifact: validArt,
      candidatePng: valid1x1Png,
      currentEnvironmentFingerprint: sameVerA.revision.environmentFingerprint,
    });
    expect(missingBase.result.baselineStatus).toBe('MISSING_BASELINE');
    expect(missingBase.result.passed).toBe(false);

    // M26: comparator mismatch exceeding tolerance MUST fail visual baseline check
    // Build a guaranteed-valid distinct 1x1 PNG using real PNG chunk CRC-32 (so validatePngBuffer passes!).
    const makeChunk = (type: string, data: Buffer): Buffer => {
      const len = Buffer.alloc(4);
      len.writeUInt32BE(data.length, 0);
      const t = Buffer.from(type, 'ascii');
      const body = Buffer.concat([t, data]);
      let c = 0xffffffff;
      for (let i = 0; i < body.length; i++) {
        c ^= body[i]!;
        for (let k = 0; k < 8; k++) c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      }
      const crc = Buffer.alloc(4);
      crc.writeUInt32BE((c ^ 0xffffffff) >>> 0, 0);
      return Buffer.concat([len, body, crc]);
    };
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(1, 0);
    ihdr.writeUInt32BE(1, 4);
    ihdr[8] = 8; // bitDepth
    ihdr[9] = 6; // RGBA
    const altValidPng = Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      makeChunk('IHDR', ihdr),
      makeChunk('tEXt', Buffer.from('k\0v', 'ascii')),
      makeChunk('IDAT', valid1x1Png.subarray(41, 54)),
      makeChunk('IEND', Buffer.alloc(0)),
    ]);
    expect(validatePngBuffer(altValidPng).valid).toBe(true);
    const m26Approval = createBaselineApprovalRecord({
      approvalScope: 'SIMULATED_FIXTURE_APPROVAL',
      implementationId: sameVerA.implementationId,
      revisionId: sameVerA.revision.revisionId,
      sourceContentHash: sameVerA.revision.contentDigest,
      scenarioId: spec.scenarioId,
      artifactId: 'SCR-BASE00000001',
      artifactContentHash: validatePngBuffer(altValidPng).sha256!,
      environmentFingerprint: sameVerA.revision.environmentFingerprint,
      runtimeKind: 'REACT_DOM',
      runtimeVersion: '19.2.0',
      approverAuthority: 'vitest:registry-management-harness',
      approverKind: 'TEST_HARNESS_SIMULATION',
      policyVersion: sameVerA.revision.verificationPolicyVersion,
      rationale: 'Simulated fixture baseline for comparator mismatch regression test.',
    });
    const failedDiff = evaluateVisualBaselineComparison({
      scenarioId: spec.scenarioId,
      candidateArtifact: validArt,
      candidatePng: valid1x1Png,
      baseline: {
        artifactId: 'SCR-BASE00000001',
        revisionId: sameVerA.revision.revisionId,
        environmentFingerprint: sameVerA.revision.environmentFingerprint,
        pngBuffer: altValidPng,
        approval: m26Approval,
      },
      currentEnvironmentFingerprint: sameVerA.revision.environmentFingerprint,
      expectedRuntimeKind: 'REACT_DOM',
      expectedRuntimeVersion: '19.2.0',
      expectedPolicyVersion: sameVerA.revision.verificationPolicyVersion,
      comparator: {
        compare: () => ({
          executed: true,
          toolIdentity: 'unit-comparator',
          widthPx: 1,
          heightPx: 1,
          mismatchedPixels: 1,
          totalPixels: 1,
          mismatchRatio: 1,
        }),
      },
    });
    expect(failedDiff.result.passed).toBe(false);
    expect(failedDiff.result.baselineStatus).toBe('FAILED_COMPARISON');
    expect(failedDiff.result.comparatorTool).toBe('unit-comparator');

    // M15, M20, M21: index verified count, pending candidate isolation, failed update preservation
    const mgr = new ManagedComponentRegistry(base);
    mgr.registerIngestion(sameVerA);
    const pubA = mgr.publishVerification(sameVerA.implementationId, makePassingReport(sameVerA));
    expect(pubA.published).toBe(true);
    expect(mgr.getSnapshot().verifiedImplementationCount).toBe(1);

    // Stage v1.1.0 with failing verification report -> MUST preserve v1.0.0 as CURRENT_APPROVED!
    const cand = ingestComponentImplementation(
      {
        componentName: 'DigestBtn',
        artifactKind: 'IMPORTED_IMPLEMENTATION',
        sourceId: 'SRC-DIG',
        sourceType: 'LOCAL_DIRECTORY',
        sourceLocation: 'tmp/dig',
        entryFile: 'b.tsx',
        framework: 'react',
        packageVersion: '1.1.0',
        isOwnedOriginal: true,
        isExternalSource: false,
        declaredSpdxExpression: 'Apache-2.0',
        consumptionMode: 'OWNED_ORIGINAL',
        files: [
          { relativePath: 'b.tsx', content: 'export const DigestBtn = () => <button>C</button>;' },
        ],
        astParser: tsAst,
      },
      [sameVerA],
    );
    mgr.stageCandidateUpdate(cand);
    const badReport = makePassingReport(cand);
    badReport.gateResults[0] = {
      ...badReport.gateResults[0]!,
      status: 'FAILED',
      failureReason: 'broken build',
    };
    badReport.publicationEligibility = {
      ...badReport.publicationEligibility,
      eligible: false,
      targetLifecycleState: 'VERIFICATION_FAILED',
      blockingReasons: ['build failed'],
    };
    const candFail = mgr.publishVerification(sameVerA.implementationId, badReport, {
      isPendingCandidate: true,
    });
    expect(candFail.published).toBe(false);
    expect(candFail.preservedLastKnownGood).toBe(true);
    expect(mgr.getImplementation(sameVerA.implementationId)?.current.revision.revisionId).toBe(
      sameVerA.revision.revisionId,
    );
    expect(mgr.getImplementation(sameVerA.implementationId)?.current.eligibleForAdoption).toBe(
      true,
    );

    // M18: dependency-only change MUST invalidate build/dependency cache scopes
    const depChanged = ingestComponentImplementation({
      componentName: 'DigestBtn',
      artifactKind: 'IMPORTED_IMPLEMENTATION',
      sourceId: 'SRC-DIG',
      sourceType: 'LOCAL_DIRECTORY',
      sourceLocation: 'tmp/dig',
      entryFile: 'b.tsx',
      framework: 'react',
      packageVersion: '1.0.0',
      isOwnedOriginal: true,
      isExternalSource: false,
      declaredSpdxExpression: 'Apache-2.0',
      consumptionMode: 'OWNED_ORIGINAL',
      declaredDependencies: { clsx: '2.1.1' },
      installedVersions: { clsx: '2.1.1' },
      files: [
        { relativePath: 'b.tsx', content: 'export const DigestBtn = () => <button>A</button>;' },
      ],
      astParser: tsAst,
    });
    const depDiff = detectComponentUpdate(sameVerA, {
      record: depChanged,
      upstreamChecked: true,
      offlineMode: true,
    });
    expect(depDiff.changedDimensions).toContain('dependencies');
    expect(depDiff.invalidatedCacheScopes).toContain('build-verification');
  });

  it('zero-trust forensic regressions: exec configs, forwardRef/memo props, unresolved barrels, @ts-expect-error/double-cast, semantic neg-fixture, forged verificationId, no-axe eligibility, self-declared trust, and source-bound compilation', async () => {
    // 1. SEC-EXEC-CONFIG: executable config files detected and quarantined
    expect(
      detectUntrustedConfigFiles([
        { relativePath: 'vite.config.ts' },
        { relativePath: 'nested/next.config.mjs' },
        { relativePath: 'Button.tsx' },
      ]),
    ).toEqual(['nested/next.config.mjs', 'vite.config.ts']);

    const execCfgBundle = ingestComponentImplementation({
      componentName: 'ConfigTrap',
      artifactKind: 'IMPORTED_IMPLEMENTATION',
      sourceId: 'SRC-TRAP',
      sourceType: 'LOCAL_DIRECTORY',
      sourceLocation: 'tmp/trap',
      entryFile: 'Button.tsx',
      framework: 'react',
      packageVersion: '1.0.0',
      isExternalSource: true,
      declaredSpdxExpression: 'MIT',
      consumptionMode: 'SOURCE_COPY',
      copyrightNotices: ['Copyright Trap'],
      files: [
        { relativePath: 'Button.tsx', content: 'export const Button = () => <button>Hi</button>;' },
        { relativePath: 'vite.config.ts', content: 'export default {};' },
        { relativePath: 'LICENSE', content: 'MIT' },
      ],
      astParser: tsAst,
    });
    expect(execCfgBundle.lifecycleState).toBe('QUARANTINED');
    expect(execCfgBundle.eligibleForAdoption).toBe(false);

    // 2. EXT-ALIAS-EXPORT: forwardRef and memo props unwrapped cleanly
    const fwd = ingestComponentImplementation({
      componentName: 'FwdBtn',
      artifactKind: 'VERIFICATION_SPECIMEN',
      sourceId: 'SRC-FWD',
      sourceType: 'LOCAL_DIRECTORY',
      sourceLocation: 'tmp/fwd',
      entryFile: 'FwdBtn.tsx',
      framework: 'react',
      packageVersion: '1.0.0',
      isOwnedOriginal: true,
      isExternalSource: false,
      declaredSpdxExpression: 'Apache-2.0',
      consumptionMode: 'OWNED_ORIGINAL',
      files: [
        {
          relativePath: 'FwdBtn.tsx',
          content: `import { forwardRef, memo } from 'react';
export interface FwdProps { label: string; emphasis?: 'high' | 'low'; }
export const FwdBtn = forwardRef<HTMLButtonElement, FwdProps>((props, _ref) => <button>{props.label}</button>);
export const MemoBtn = memo<FwdProps>((props) => <button>{props.label}</button>);`,
        },
      ],
      astParser: tsAst,
    });
    expect(fwd.extractedMetadata.props.map((p) => p.name)).toContain('label');
    expect(fwd.extractedMetadata.props.map((p) => p.name)).toContain('emphasis');

    // 3. EXT-UNRESOLVED-BARREL: missing local re-export downgrades status from COMPLETE_STATIC
    const barrel = ingestComponentImplementation({
      componentName: 'BrokenBarrel',
      artifactKind: 'VERIFICATION_SPECIMEN',
      sourceId: 'SRC-BARREL',
      sourceType: 'LOCAL_DIRECTORY',
      sourceLocation: 'tmp/barrel',
      entryFile: 'index.ts',
      framework: 'react',
      packageVersion: '1.0.0',
      isOwnedOriginal: true,
      isExternalSource: false,
      declaredSpdxExpression: 'Apache-2.0',
      consumptionMode: 'OWNED_ORIGINAL',
      files: [{ relativePath: 'index.ts', content: `export * from './missing-barrel';` }],
      astParser: tsAst,
    });
    expect(barrel.extractedMetadata.status).toBe('PARTIAL_EXTRACTION');
    expect(
      barrel.extractedMetadata.unsupportedPatterns.some((p) =>
        /Unresolved local re-export/i.test(p),
      ),
    ).toBe(true);

    // 4. TYPE-EXPECT-ERROR-BYPASS & NEG-SYNTAX-NOT-SEMANTIC
    const tsType = createTypeScriptStrictTypeAdapter();
    const expectErrRes = tsType.runTypeCheck({
      entryFile: 'Bypass.tsx',
      files: [
        {
          relativePath: 'Bypass.tsx',
          bytes: Buffer.from(
            `export function Bypass(p: { x: string }) { // @ts-expect-error bypass\n return <button>{p.x as unknown as number}</button>; }`,
          ),
          sha256: 'a'.repeat(64),
          byteSize: 100,
          role: 'entry',
        },
      ],
    });
    expect(expectErrRes.bypassFlagsFound.some((b) => b.includes('@ts-expect-error'))).toBe(true);
    expect(expectErrRes.bypassFlagsFound.some((b) => b.includes('as unknown as'))).toBe(true);

    const negSyntaxRes = tsType.runTypeCheck({
      entryFile: 'Ok.tsx',
      files: [
        {
          relativePath: 'Ok.tsx',
          bytes: Buffer.from(
            `export function Ok(p: { label: string }) { return <button>{p.label}</button>; }`,
          ),
          sha256: 'a'.repeat(64),
          byteSize: 80,
          role: 'entry',
        },
      ],
      negativeUsageFixture: `import { Ok } from './Ok'; export const syntaxBad = <Ok label="hi"`,
    });
    expect(negSyntaxRes.negativeFixtureCaughtError).toBe(false);

    const negMissingModRes = tsType.runTypeCheck({
      entryFile: 'Ok.tsx',
      files: [
        {
          relativePath: 'Ok.tsx',
          bytes: Buffer.from(
            `export function Ok(p: { label: string }) { return <button>{p.label}</button>; }`,
          ),
          sha256: 'a'.repeat(64),
          byteSize: 80,
          role: 'entry',
        },
      ],
      negativeUsageFixture: `import { Nope } from './does-not-exist'; export const x = Nope;`,
    });
    expect(negMissingModRes.negativeFixtureCaughtError).toBe(false);

    // 5. PUB-FORGED-VERID & PUB-A11Y-NO-AXE
    const regHash = getCanonicalComponentRegistry().getSnapshot().registryHash;
    const sampleRec = ingestComponentImplementation({
      componentName: 'AuthBtn',
      artifactKind: 'VERIFICATION_SPECIMEN',
      sourceId: 'SRC-AUTH',
      sourceType: 'LOCAL_DIRECTORY',
      sourceLocation: 'tmp/auth',
      entryFile: 'AuthBtn.tsx',
      framework: 'react',
      packageVersion: '1.0.0',
      isOwnedOriginal: true,
      isExternalSource: false,
      declaredSpdxExpression: 'Apache-2.0',
      consumptionMode: 'OWNED_ORIGINAL',
      files: [
        {
          relativePath: 'AuthBtn.tsx',
          content: `export function AuthBtn() { return <button>Ok</button>; }`,
        },
      ],
      astParser: tsAst,
    });
    const dsFpUnit = sha256({ ds: '1' });
    const envFpUnit = sampleRec.revision.environmentFingerprint;
    const browserEnvFpUnit = sha256({
      browserName: 'chromium',
      browserVersion: 'unit',
      envFingerprint: envFpUnit,
    });
    const pngUnit = Buffer.from(
      '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c63f8cfc0f01f00050001ff89993d1d0000000049454e44ae426082',
      'hex',
    );
    const specUnit5 = {
      scenarioId: 'SCN-AUTHUNIT01',
      componentId: sampleRec.componentName,
      implementationId: sampleRec.implementationId,
      revisionId: sampleRec.revision.revisionId,
      sourceContentHash: sampleRec.revision.contentDigest,
      fixtureId: 'unit',
      variant: 'default',
      interactionState: 'default',
      theme: 'light' as const,
      viewportWidth: 320,
      viewportHeight: 240,
      deviceScaleFactor: 1,
      locale: 'en-US',
      direction: 'ltr' as const,
      timezone: 'UTC',
      reducedMotion: true,
      fontConfig: 'sys',
      propsSummary: {},
    };
    const artUnit5 = buildVerifiedScreenshotArtifact({
      spec: specUnit5,
      pngBuffer: pngUnit,
      expectedRevisionId: sampleRec.revision.revisionId,
      expectedSourceHash: sampleRec.revision.contentDigest,
      browserName: 'chromium',
      browserVersion: 'unit',
    });
    const aprUnit5 = createBaselineApprovalRecord({
      approvalScope: 'PRODUCTION_APPROVAL',
      implementationId: sampleRec.implementationId,
      revisionId: sampleRec.revision.revisionId,
      sourceContentHash: sampleRec.revision.contentDigest,
      scenarioId: specUnit5.scenarioId,
      artifactId: artUnit5.artifactId,
      artifactContentHash: artUnit5.contentHash!,
      environmentFingerprint: browserEnvFpUnit,
      runtimeKind: 'REACT_DOM',
      runtimeVersion: '19.2.0',
      approverAuthority: 'test-only:synthetic-unit-release-policy',
      approverKind: 'AUTHORIZED_RELEASE_POLICY',
      policyVersion: sampleRec.revision.verificationPolicyVersion,
      rationale: 'Synthetic unit-only stub approval (NOT real human approval).',
    });
    const pinUnit5 = `sha256:${'c'.repeat(64)}`;
    const sbxUnit5Base = {
      implementationId: sampleRec.implementationId,
      revisionId: sampleRec.revision.revisionId,
      sourceContentHash: sampleRec.revision.contentDigest,
      runtime: 'docker' as const,
      image: `node@${pinUnit5}`,
      imageDigestPinned: true,
      imageDigest: pinUnit5,
      osType: 'linux' as const,
      serverVersion: 'unit',
      securityFlags: [...REQUIRED_SANDBOX_SECURITY_FLAGS],
      stagesExecuted: ['BUILD', 'TYPE', 'BROWSER'] as const,
    };
    const sbxUnit5Digest = computeSandboxSessionDigest({
      ...sbxUnit5Base,
      stagesExecuted: [...sbxUnit5Base.stagesExecuted],
    });
    const baseGoodPayload: Omit<ComponentVerificationReport, 'verificationId' | 'reportHash'> = {
      $schema: 'https://schemas.uiforge.dev/v1/component-verification-report.json',
      contractVersion: '1.0.0',
      implementationId: sampleRec.implementationId,
      sourceId: sampleRec.sourceId,
      revisionId: sampleRec.revision.revisionId,
      sourceContentHash: sampleRec.revision.contentDigest,
      extractedMetadataRevision: sampleRec.revision.metadataRevision,
      registrySnapshotHash: regHash,
      licensePolicyVersion: sampleRec.licenseEvaluation.policyVersion,
      dependencyFingerprint: sampleRec.dependencyValidation.dependencyFingerprint,
      designSystemFingerprint: dsFpUnit,
      verificationPolicyVersion: sampleRec.revision.verificationPolicyVersion,
      fixtureIdentity: 'unit',
      environmentFingerprint: envFpUnit,
      trustTier: 'UNTRUSTED_ISOLATED_REQUIRED',
      gateResults: (
        ['BUILD', 'TYPE', 'RESPONSIVE', 'ACCESSIBILITY', 'VISUAL', 'DEPENDENCY'] as const
      ).map((gateId) => ({
        gateId,
        status: 'PASSED' as const,
        method: 'unit-proof',
        toolExecuted: true,
        toolIdentity: 'unit-proof',
        ...(gateId === 'BUILD' || gateId === 'TYPE'
          ? { entryParticipated: true, exitCode: 0 }
          : {}),
        evidenceSummary: ['ok'],
        diagnostics: [],
        artifactRefs: [],
        remediationSuggestions: [],
        limitations: ['Unit stub only.'],
      })),
      responsiveMeasurements: [],
      accessibilityFindings: [],
      axeCoreStatus: 'EXECUTED',
      manualVerificationRequired: [],
      screenshotArtifacts: [artUnit5],
      visualDiffs: [
        {
          scenarioId: specUnit5.scenarioId,
          baselineStatus: 'VERIFIED_MATCH',
          baselineArtifactId: artUnit5.artifactId,
          baselineHash: artUnit5.contentHash!,
          candidateHash: artUnit5.contentHash!,
          widthPx: 1,
          heightPx: 1,
          mismatchedPixels: 0,
          totalPixels: 1,
          mismatchRatio: 0,
          passed: true,
          notes: ['Synthetic unit stub match.'],
        },
      ],
      visualCritique: [],
      attributionLedger: sampleRec.attributionLedger,
      requiredApprovals: [],
      unresolvedIssues: [],
      verificationScope: 'Unit check.',
      publicationEligibility: {
        eligible: true,
        targetLifecycleState: 'ELIGIBLE_FOR_ADOPTION',
        passedChecks: ['all'],
        blockingReasons: [],
        requiredApprovals: [],
        conditions: [],
      },
      buildProofLevel: 'FRAMEWORK_BUILD_PASSED',
      adoptionTier: 'PRODUCTION_ELIGIBLE',
      sourceRenderProvenance: {
        sourceContentHash: sampleRec.revision.contentDigest,
        emittedJsHash: sha256({ js: sampleRec.revision.revisionId }),
        runtimeKind: 'REACT_DOM',
        mountedExport: sampleRec.componentName,
        propsJson: '{}',
        fixturePropsHash: sha256('{}'),
        phase09VarsHash: dsFpUnit,
        designSystemHash: dsFpUnit,
        reactVersion: '19.2.0',
        reactDomVersion: '19.2.0',
        buildTool: 'esbuild@0.28.2',
      },
      sandboxExecutionEvidence: {
        sessionId: `SBX-${sbxUnit5Digest.slice(0, 12).toUpperCase()}`,
        ...sbxUnit5Base,
        stagesExecuted: [...sbxUnit5Base.stagesExecuted],
        sessionDigest: sbxUnit5Digest,
      },
      baselineApprovals: [aprUnit5],
      limitations: ['Unit stub.'],
    };
    const repHash = computeCanonicalReportHash(baseGoodPayload);
    const baseGoodReport: ComponentVerificationReport = {
      verificationId: `VER-${repHash.slice(0, 12).toUpperCase()}`,
      reportHash: repHash,
      ...baseGoodPayload,
    };
    const policies = {
      licensePolicyVersion: sampleRec.licenseEvaluation.policyVersion,
      verificationPolicyVersion: sampleRec.revision.verificationPolicyVersion,
      registrySnapshotHash: regHash,
    };
    expect(isRecordVerifiedAndEligible(sampleRec, baseGoodReport, policies).eligible).toBe(true);
    expect(
      isRecordVerifiedAndEligible(
        sampleRec,
        { ...baseGoodReport, verificationId: 'VER-000000000000' },
        policies,
      ).blockers.some((b) => /Forged or tampered verificationId/i.test(b)),
    ).toBe(true);
    expect(
      isRecordVerifiedAndEligible(
        sampleRec,
        { ...baseGoodReport, axeCoreStatus: 'NOT_INSTALLED' },
        policies,
      ).blockers.some((b) => /axe-core/i.test(b)),
    ).toBe(true);

    // 6. SEC-SELF-DECLARE-TRUSTED: external IMPORTED_IMPLEMENTATION cannot self-declare CONTROLLED_TRUSTED_SPECIMEN!
    const extRec = ingestComponentImplementation({
      componentName: 'ExtWidget',
      artifactKind: 'IMPORTED_IMPLEMENTATION',
      sourceId: 'SRC-EXT',
      sourceType: 'LOCAL_DIRECTORY',
      sourceLocation: 'tmp/ext',
      entryFile: 'Ext.tsx',
      framework: 'react',
      packageVersion: '1.0.0',
      isExternalSource: true,
      declaredSpdxExpression: 'MIT',
      consumptionMode: 'SOURCE_COPY',
      copyrightNotices: ['Copyright Ext'],
      files: [
        {
          relativePath: 'Ext.tsx',
          content: `export function Ext() { return <button>X</button>; }`,
        },
        { relativePath: 'LICENSE', content: 'MIT' },
      ],
      astParser: tsAst,
    });
    const forcedBlocked = await runComponentVerificationPipeline({
      record: extRec,
      files: extRec.files.map((f) => ({
        ...f,
        bytes: Buffer.from(
          f.relativePath === 'Ext.tsx'
            ? `export function Ext() { return <button>X</button>; }`
            : 'MIT',
        ),
      })),
      registrySnapshotHash: regHash,
      designSystemFingerprint: sha256({ ds: '1' }),
      fixtureIdentity: 'ext',
      htmlContent: '<html></html>',
      interactionKind: 'button',
      trustTier: 'CONTROLLED_TRUSTED_SPECIMEN',
      explicitlyAuthorized: true,
      osIsolationAvailable: false,
    });
    expect(forcedBlocked.trustTier).toBe('UNTRUSTED_ISOLATED_REQUIRED');
    expect(forcedBlocked.gateResults.find((g) => g.gateId === 'BUILD')?.status).toBe('BLOCKED');
    expect(forcedBlocked.adoptionTier).toBe('BLOCKED');

    // 7. S2R-SOURCE-BOUND: compiling modified .tsx source changes emittedJsHash deterministically
    const codeA = `export function Btn() { return <button>Alpha</button>; }`;
    const codeB = `export function Btn() { return <button>Beta</button>; }`;
    const bundleA = compileAndMountComponentHtml({
      title: 'A',
      entryFile: 'Btn.tsx',
      exportName: 'Btn',
      props: {},
      sourceContentHash: sha256(codeA),
      files: [
        {
          relativePath: 'Btn.tsx',
          bytes: Buffer.from(codeA),
          sha256: sha256(codeA),
          byteSize: codeA.length,
          role: 'entry',
        },
      ],
    });
    const bundleB = compileAndMountComponentHtml({
      title: 'A',
      entryFile: 'Btn.tsx',
      exportName: 'Btn',
      props: {},
      sourceContentHash: sha256(codeB),
      files: [
        {
          relativePath: 'Btn.tsx',
          bytes: Buffer.from(codeB),
          sha256: sha256(codeB),
          byteSize: codeB.length,
          role: 'entry',
        },
      ],
    });
    expect(bundleA.emittedJsHash).not.toBe(bundleB.emittedJsHash);
    expect(bundleA.runtimeKind).toBe('UIFORGE_COMPILED_JSX_DOM_SHIM');
    expect(bundleA.htmlContent).toContain('Alpha');
    expect(bundleB.htmlContent).toContain('Beta');
  }, 30_000);
});
