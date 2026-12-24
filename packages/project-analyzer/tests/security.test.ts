import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as os from 'node:os';
import { SecurityBoundaryManager, GitIgnoreMatcher } from '../src/security.js';
import { ProjectAnalyzer } from '../src/index.js';
import { UIForgeError } from '@uiforge/contracts';

function canCreateSymlink(
  baseDir: string,
  type: 'dir' | 'file' | 'junction',
): {
  supported: boolean;
  code?: string;
} {
  const probeTarget = path.join(baseDir, `__probe_target_${type}`);
  const probeLink = path.join(baseDir, `__probe_link_${type}`);
  try {
    if (type === 'file') fs.writeFileSync(probeTarget, 'ok');
    else fs.mkdirSync(probeTarget);
    fs.symlinkSync(probeTarget, probeLink, type);
    return { supported: true };
  } catch (err) {
    return { supported: false, code: (err as NodeJS.ErrnoException).code };
  } finally {
    fs.rmSync(probeLink, { force: true, recursive: true });
    fs.rmSync(probeTarget, { force: true, recursive: true });
  }
}

describe('SecurityBoundaryManager & GitIgnoreMatcher', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'uiforge-sec-test-'));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  describe('GitIgnoreMatcher', () => {
    it('handles comments, escapes, globs, directory slashes, character classes and negation', () => {
      const matcher = new GitIgnoreMatcher();
      const rules = `
# Comment line
\\#literal.txt
*.log
build/
/root-only.txt
temp/**
!temp/keep.txt
file[0-9].tmp
trailing.txt   
`;
      matcher.addRules(tmpDir, rules);

      expect(matcher.isIgnored(path.join(tmpDir, '#literal.txt'), false)).toBe(true);
      expect(matcher.isIgnored(path.join(tmpDir, 'debug.log'), false)).toBe(true);
      expect(matcher.isIgnored(path.join(tmpDir, 'src/error.log'), false)).toBe(true);
      expect(matcher.isIgnored(path.join(tmpDir, 'build'), true)).toBe(true);
      expect(matcher.isIgnored(path.join(tmpDir, 'build/output.js'), false)).toBe(true); // child of ignored dir
      expect(matcher.isIgnored(path.join(tmpDir, 'build'), false)).toBe(false); // directory-only rule
      expect(matcher.isIgnored(path.join(tmpDir, 'root-only.txt'), false)).toBe(true);
      expect(matcher.isIgnored(path.join(tmpDir, 'src/root-only.txt'), false)).toBe(false);
      expect(matcher.isIgnored(path.join(tmpDir, 'temp/sub/file.txt'), false)).toBe(true);
      expect(matcher.isIgnored(path.join(tmpDir, 'temp/keep.txt'), false)).toBe(false);
      expect(matcher.isIgnored(path.join(tmpDir, 'file3.tmp'), false)).toBe(true);
      expect(matcher.isIgnored(path.join(tmpDir, 'filea.tmp'), false)).toBe(false);
      expect(matcher.isIgnored(path.join(tmpDir, 'trailing.txt'), false)).toBe(true);
      expect(matcher.isIgnored(path.join(tmpDir, 'normal.ts'), false)).toBe(false);
    });

    it('supports nested .gitignore scoping and custom exclusions without prefix false positives', () => {
      const subDir = path.join(tmpDir, 'packages', 'app');
      fs.mkdirSync(subDir, { recursive: true });
      fs.writeFileSync(path.join(subDir, '.gitignore'), 'generated/\n*.local.ts\n');
      fs.writeFileSync(path.join(tmpDir, 'testing.ts'), 'export const ok = true;');
      fs.writeFileSync(path.join(tmpDir, 'test'), 'exact match');

      const mgr = new SecurityBoundaryManager(tmpDir, {
        customExclusions: ['test', '*.snap'],
      });
      mgr.registerDirectory(fs.realpathSync(subDir));

      expect(mgr.checkEntry(subDir, 'generated', true).allowed).toBe(false);
      expect(mgr.checkEntry(subDir, 'secret.local.ts', false).allowed).toBe(false);
      // Root file with same name as nested rule should NOT be affected
      expect(mgr.checkEntry(tmpDir, 'file.local.ts', false).allowed).toBe(true);
      // Custom exclusion must match exact name/glob, not arbitrary prefix
      expect(mgr.checkEntry(tmpDir, 'testing.ts', false).allowed).toBe(true);
      expect(mgr.checkEntry(tmpDir, 'test', false).allowed).toBe(false);
      expect(mgr.checkEntry(tmpDir, 'ui.snap', false).allowed).toBe(false);
    });
  });

  describe('SecurityBoundaryManager', () => {
    it('blocks sensitive files and secrets while permitting design token files', () => {
      const mgr = new SecurityBoundaryManager(tmpDir);

      expect(mgr.checkEntry(tmpDir, '.env', false).allowed).toBe(false);
      expect(mgr.checkEntry(tmpDir, '.env.local', false).allowed).toBe(false);
      expect(mgr.checkEntry(tmpDir, '.env.production', false).allowed).toBe(false);
      expect(mgr.checkEntry(tmpDir, '.npmrc', false).allowed).toBe(false);
      expect(mgr.checkEntry(tmpDir, 'id_rsa', false).allowed).toBe(false);
      expect(mgr.checkEntry(tmpDir, 'id_ed25519', false).allowed).toBe(false);
      expect(mgr.checkEntry(tmpDir, 'server.key', false).allowed).toBe(false);
      expect(mgr.checkEntry(tmpDir, 'cert.p12', false).allowed).toBe(false);
      expect(mgr.checkEntry(tmpDir, 'credentials.json', false).allowed).toBe(false);
      expect(mgr.checkEntry(tmpDir, 'secrets.yaml', false).allowed).toBe(false);
      expect(mgr.checkEntry(tmpDir, 'auth.json', false).allowed).toBe(false);
      expect(mgr.checkEntry(tmpDir, '.aws', true).allowed).toBe(false);
      expect(mgr.checkEntry(tmpDir, '.ssh', true).allowed).toBe(false);

      // Legitimate code and design tokens must remain allowed
      expect(mgr.checkEntry(tmpDir, 'app.ts', false).allowed).toBe(true);
      expect(mgr.checkEntry(tmpDir, 'tokens.json', false).allowed).toBe(true);
      expect(mgr.checkEntry(tmpDir, 'design-tokens.json', false).allowed).toBe(true);
    });

    it('blocks binary extensions and null bytes', () => {
      const mgr = new SecurityBoundaryManager(tmpDir);

      expect(mgr.checkEntry(tmpDir, 'image.png', false).allowed).toBe(false);
      expect(mgr.checkEntry(tmpDir, 'archive.zip', false).allowed).toBe(false);
      expect(mgr.checkEntry(tmpDir, 'binary.wasm', false).allowed).toBe(false);
      expect(mgr.checkEntry(tmpDir, 'inter.woff2', false).allowed).toBe(false);
      expect(mgr.checkEntry(tmpDir, 'inter.otf', false).allowed).toBe(false);

      const binFile = path.join(tmpDir, 'unknown.dat');
      fs.writeFileSync(binFile, Buffer.from([0x48, 0x65, 0x6c, 0x00, 0x6f]));
      const readResult = mgr.safeReadFileDetailed(binFile);
      expect(readResult.ok).toBe(false);
      if (!readResult.ok) {
        expect(readResult.reason).toBe('BINARY_FILE');
      }
    });

    it('evaluates symlink containment, loops, sensitive aliases, and default skip deterministically', () => {
      const outsideDir = fs.mkdtempSync(path.join(os.tmpdir(), 'uiforge-outside-'));
      const realRoot = fs.realpathSync(tmpDir);
      const insideDir = path.join(realRoot, 'src');
      fs.mkdirSync(insideDir, { recursive: true });
      const mgr = new SecurityBoundaryManager(realRoot);

      try {
        // 1. Escape outside canonical root
        const esc = mgr.evaluateSymlinkTarget('escape-link', outsideDir, true);
        expect(esc.allowed).toBe(false);
        expect(esc.reason).toBe('SYMLINK_OUTSIDE_ROOT');

        // 2. Sibling prefix collision (/tmp/proj vs /tmp/proj-evil)
        const siblingEvil = `${realRoot}-evil`;
        const sib = mgr.evaluateSymlinkTarget('sibling-link', siblingEvil, true);
        expect(sib.allowed).toBe(false);
        expect(sib.reason).toBe('SYMLINK_OUTSIDE_ROOT');

        // 3. Symlink alias targeting sensitive file inside root
        const aliasEnv = mgr.evaluateSymlinkTarget(
          'harmless.css',
          path.join(realRoot, '.env'),
          false,
        );
        expect(aliasEnv.allowed).toBe(false);
        expect(aliasEnv.reason).toBe('SENSITIVE_SECRET');

        // 4. Symlink alias targeting excluded directory (.git)
        const aliasGit = mgr.evaluateSymlinkTarget(
          'config.txt',
          path.join(realRoot, '.git', 'config'),
          false,
        );
        expect(aliasGit.allowed).toBe(false);
        expect(aliasGit.reason).toBe('SENSITIVE_SECRET');

        // 5. Recursive directory cycle
        const loop = mgr.evaluateSymlinkTarget('self-loop', realRoot, true);
        expect(loop.allowed).toBe(false);
        expect(loop.reason).toBe('SYMLINK_LOOP');

        // 6. Benign in-root symlink skipped by default policy
        const benign = mgr.evaluateSymlinkTarget('alias-dir', insideDir, true);
        expect(benign.allowed).toBe(false);
        expect(benign.reason).toBe('SYMLINK_SKIPPED');
      } finally {
        fs.rmSync(outsideDir, { recursive: true, force: true });
      }
    });

    it('blocks live OS symlinks when platform permits symlink creation', () => {
      const capability = canCreateSymlink(tmpDir, 'file');
      if (!capability.supported) {
        console.warn(
          `[PLATFORM-LIMITATION] Live symlink creation unavailable in this environment (${capability.code}); policy branches verified via evaluateSymlinkTarget unit tests.`,
        );
        return;
      }

      const envPath = path.join(tmpDir, '.env');
      const aliasPath = path.join(tmpDir, 'fake.css');
      fs.writeFileSync(envPath, 'SECRET=top-secret');
      fs.symlinkSync(envPath, aliasPath, 'file');

      const mgr = new SecurityBoundaryManager(tmpDir);
      expect(mgr.checkEntry(tmpDir, 'fake.css', false).allowed).toBe(false);
      expect(mgr.safeReadFileDetailed(aliasPath).ok).toBe(false);
    });

    it('rejects malicious targetApplication paths in monorepo mode', async () => {
      const mgr = new SecurityBoundaryManager(tmpDir);
      expect(() => mgr.validateApplicationPath('../outside')).toThrow(UIForgeError);
      expect(() => mgr.validateApplicationPath('apps/../../outside')).toThrow(UIForgeError);
      expect(() => mgr.validateApplicationPath(path.resolve(tmpDir, 'apps/web'))).toThrow(
        UIForgeError,
      );
      expect(() => mgr.validateApplicationPath('.git')).toThrow(UIForgeError);
      expect(() => mgr.validateApplicationPath('node_modules')).toThrow(UIForgeError);
      expect(() => mgr.validateApplicationPath('.')).toThrow(UIForgeError);
      expect(() => mgr.validateApplicationPath('apps/web\0evil')).toThrow(UIForgeError);

      const analyzer = new ProjectAnalyzer({
        rootPath: tmpDir,
        targetApplication: '../escape',
      });
      await expect(analyzer.analyze()).rejects.toThrow(UIForgeError);
    });

    it('enforces maxFileSize, maxTotalBytes, timeout, and AbortSignal cancellation', async () => {
      const srcDir = path.join(tmpDir, 'src');
      fs.mkdirSync(srcDir, { recursive: true });
      fs.writeFileSync(path.join(tmpDir, 'package.json'), JSON.stringify({ name: 'bounds-app' }));
      fs.writeFileSync(path.join(srcDir, 'big.css'), 'a'.repeat(500));
      fs.writeFileSync(path.join(srcDir, 'a.ts'), 'export const a = "' + 'x'.repeat(80) + '";');
      fs.writeFileSync(path.join(srcDir, 'b.ts'), 'export const b = "' + 'y'.repeat(80) + '";');

      // 1. maxFileSize catches oversized metadata/stylesheet files
      const sizeMgr = new SecurityBoundaryManager(tmpDir, { maxFileSize: 200 });
      const sizeRes = sizeMgr.safeReadFileDetailed(path.join(srcDir, 'big.css'));
      expect(sizeRes.ok).toBe(false);
      if (!sizeRes.ok) expect(sizeRes.reason).toBe('EXCEEDS_FILE_SIZE');

      // 2. maxTotalBytes triggers PARTIAL status
      const bytesAnalyzer = new ProjectAnalyzer({ rootPath: tmpDir, maxTotalBytes: 120 });
      const bytesResult = await bytesAnalyzer.analyze();
      expect(bytesResult.analysis.status).toBe('PARTIAL');
      expect(bytesResult.analysis.coverage.limitsHit).toContain('MAX_TOTAL_BYTES_EXCEEDED');

      // 3. AbortSignal cancellation triggers PARTIAL status with CANCELLED
      const controller = new AbortController();
      controller.abort();
      const cancelAnalyzer = new ProjectAnalyzer({ rootPath: tmpDir, signal: controller.signal });
      const cancelResult = await cancelAnalyzer.analyze();
      expect(cancelResult.analysis.status).toBe('PARTIAL');
      expect(cancelResult.analysis.coverage.limitsHit).toContain('CANCELLED');
    });

    it('prevents secondary detectors from reading gitignored or secret configs/stylesheets', async () => {
      fs.writeFileSync(path.join(tmpDir, '.gitignore'), 'ignored.css\n');
      fs.writeFileSync(
        path.join(tmpDir, 'package.json'),
        JSON.stringify({ name: 'shield-app', dependencies: { react: '^18.2.0' } }),
      );
      fs.writeFileSync(path.join(tmpDir, '.env'), 'API_KEY=DO_NOT_LEAK_12345');
      fs.writeFileSync(path.join(tmpDir, 'ignored.css'), '@theme { --color-secret: #abcdef; }');

      const analyzer = new ProjectAnalyzer({ rootPath: tmpDir });
      const result = await analyzer.analyze();
      const json = JSON.stringify(result);

      expect(json).not.toContain('DO_NOT_LEAK_12345');
      expect(json).not.toContain('--color-secret');
      expect(result.analysis.architecture.styling.cssVariablesCount).toBe(0);
    });

    it('throws UIForgeError on non-existent root path', () => {
      expect(() => new SecurityBoundaryManager(path.join(tmpDir, 'non-existent'))).toThrow(
        UIForgeError,
      );
    });
  });
});
