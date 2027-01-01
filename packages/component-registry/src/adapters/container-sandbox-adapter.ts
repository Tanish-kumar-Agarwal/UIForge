import { execFileSync, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import type { SandboxExecutionEvidence, SandboxExecutionStage } from '@uiforge/contracts';
import { deepFreeze } from '../shared/security.js';
import {
  REQUIRED_SANDBOX_SECURITY_FLAGS,
  computeSandboxSessionDigest,
  extractImageDigest,
  isDigestPinnedImage,
} from '../verification/adapters.js';

export interface ContainerSandboxProbe {
  available: boolean;
  runtime: 'docker';
  serverVersion?: string;
  osType?: string;
  architecture?: string;
  reason?: string;
}

export interface ContainerSandboxLimits {
  memory: string;
  cpus: string;
  pidsLimit: number;
  tmpfsSize: string;
  timeoutMs: number;
  maxOutputBytes: number;
  maxOutputFiles: number;
  maxOutputDirBytes: number;
  maxFileSizeBytes: number;
  maxOpenFiles: number;
}

export const DEFAULT_SANDBOX_LIMITS: Readonly<ContainerSandboxLimits> = Object.freeze({
  memory: '512m',
  cpus: '1',
  pidsLimit: 64,
  tmpfsSize: '64m',
  timeoutMs: 20_000,
  maxOutputBytes: 256 * 1024,
  maxOutputFiles: 100,
  maxOutputDirBytes: 16 * 1024 * 1024,
  maxFileSizeBytes: 16 * 1024 * 1024,
  maxOpenFiles: 256,
});

export interface ContainerSandboxRunRequest {
  /** Approved container image (require pinned digest `image@sha256:...` via `requireDigestPin: true` for untrusted execution). */
  image: string;
  /** When true, rejects mutable image tags lacking `@sha256:<64hex>`. */
  requireDigestPin?: boolean;
  /** Host directory mounted strictly READ-ONLY at `/src`. */
  sourceDir: string;
  /** Command argv executed inside container (never passed through a host shell). */
  command: ReadonlyArray<string>;
  /** Optional explicit non-sensitive environment variables (host secrets are NEVER inherited). */
  safeEnv?: Readonly<Record<string, string>>;
  limits?: Partial<ContainerSandboxLimits>;
}

export interface ContainerSandboxRunResult {
  executed: boolean;
  blocked: boolean;
  blockedReason?: string;
  timedOut: boolean;
  outputTruncated: boolean;
  spawnError?: string;
  exitCode: number | null;
  stdout: string;
  stderr: string;
  outputDirFiles: ReadonlyArray<string>;
  image: string;
  securityFlags: ReadonlyArray<string>;
  durationMs: number;
}

/**
 * Checks whether a live, non-mocked Docker daemon is reachable for OS-level isolation.
 * Fails closed (`available: false`) whenever the CLI or daemon is absent or unreachable.
 */
export function probeContainerSandbox(): ContainerSandboxProbe {
  try {
    const out = execFileSync(
      'docker',
      ['info', '--format', '{{.ServerVersion}}|{{.OSType}}|{{.Architecture}}'],
      {
        encoding: 'utf8',
        timeout: 5_000,
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    ).trim();
    const [serverVersion, osType, architecture] = out.split('|');
    if (!serverVersion) {
      return {
        available: false,
        runtime: 'docker',
        reason: 'Docker info returned empty server version.',
      };
    }
    if (osType && osType.toLowerCase() !== 'linux') {
      return {
        available: false,
        runtime: 'docker',
        serverVersion,
        osType,
        ...(architecture ? { architecture } : {}),
        reason: `Hardened sandbox flags (--cap-drop=ALL, --user=65534:65534, --tmpfs, node:24-alpine) require a Linux Docker daemon (found '${osType}').`,
      };
    }
    return {
      available: true,
      runtime: 'docker',
      serverVersion,
      ...(osType ? { osType } : {}),
      ...(architecture ? { architecture } : {}),
    };
  } catch (err) {
    return {
      available: false,
      runtime: 'docker',
      reason:
        err instanceof Error
          ? `Docker daemon unavailable: ${err.message.split(/\r?\n/)[0]}`
          : 'Docker daemon unavailable.',
    };
  }
}

export function buildHardenedDockerArgs(args: {
  containerName: string;
  image: string;
  requireDigestPin?: boolean;
  sourceDir: string;
  outDir: string;
  command: ReadonlyArray<string>;
  safeEnv?: Readonly<Record<string, string>>;
  limits: ContainerSandboxLimits;
}): string[] {
  if (!args.image || !/^[a-zA-Z0-9._/@:-]+$/.test(args.image)) {
    throw new Error(`Invalid sandbox image identifier: '${args.image}'.`);
  }
  if (args.requireDigestPin && !isDigestPinnedImage(args.image)) {
    throw new Error(
      `Untrusted sandbox execution requires a digest-pinned image (repo@sha256:<64hex>); got mutable image '${args.image}'.`,
    );
  }
  const srcAbs = path.resolve(args.sourceDir);
  const outAbs = path.resolve(args.outDir);

  const dockerArgs = [
    'run',
    '--rm',
    `--name=${args.containerName}`,
    '--read-only',
    '--network=none',
    '--cap-drop=ALL',
    '--security-opt=no-new-privileges',
    '--user=65534:65534',
    `--pids-limit=${args.limits.pidsLimit}`,
    `--memory=${args.limits.memory}`,
    `--memory-swap=${args.limits.memory}`,
    `--cpus=${args.limits.cpus}`,
    `--ulimit=nofile=${args.limits.maxOpenFiles}:${args.limits.maxOpenFiles}`,
    `--ulimit=fsize=${args.limits.maxFileSizeBytes}:${args.limits.maxFileSizeBytes}`,
    `--tmpfs=/tmp:rw,noexec,nosuid,size=${args.limits.tmpfsSize}`,
    '--ipc=private',
    '--workdir=/out',
    '-v',
    `${srcAbs}:/src:ro`,
    '-v',
    `${outAbs}:/out:rw`,
  ];

  // Explicitly allowlist ONLY caller-provided non-sensitive keys (never inherit host env!)
  const secretKeyRe = /(?:TOKEN|SECRET|KEY|PASSWORD|AUTH|COOKIE|CREDENTIAL|AWS_|GH_|GITHUB_)/i;
  if (args.safeEnv) {
    for (const [k, v] of Object.entries(args.safeEnv)) {
      if (!/^[A-Z0-9_]+$/.test(k) || secretKeyRe.test(k) || v.includes('\0')) {
        throw new Error(`Refusing to forward sensitive or invalid env key '${k}' into sandbox.`);
      }
      dockerArgs.push('-e', `${k}=${v}`);
    }
  }

  dockerArgs.push(args.image, ...args.command);
  return dockerArgs;
}

function listBoundedOutputFiles(
  outDir: string,
  maxFiles: number,
  maxTotalBytes: number,
): { files: string[]; truncated: boolean; refusedSymlink: boolean } {
  if (!fs.existsSync(outDir)) return { files: [], truncated: false, refusedSymlink: false };
  const entries = fs.readdirSync(outDir).sort();
  const files: string[] = [];
  let totalBytes = 0;
  let truncated = false;
  let refusedSymlink = false;
  for (const name of entries) {
    if (files.length >= maxFiles) {
      truncated = true;
      break;
    }
    const full = path.join(outDir, name);
    try {
      const stat = fs.lstatSync(full);
      if (stat.isSymbolicLink()) {
        refusedSymlink = true;
        continue;
      }
      totalBytes += stat.size;
      if (totalBytes > maxTotalBytes) {
        truncated = true;
        break;
      }
      files.push(name);
    } catch {
      truncated = true;
    }
  }
  return { files, truncated, refusedSymlink };
}

function forceRemoveContainer(containerName: string): void {
  try {
    execFileSync('docker', ['rm', '-f', containerName], { stdio: 'ignore', timeout: 5_000 });
  } catch {
    // Container already exited or daemon no longer reachable.
  }
}

/**
 * Executes an isolated command strictly inside a hardened Docker container.
 *
 * Security invariants:
 * - Non-root (`65534:65534`), `--read-only` rootfs, `--cap-drop=ALL`, `no-new-privileges`
 * - `--network=none`, NO Docker socket mount, NO host credentials/env inheritance
 * - Source directory mounted strictly READ-ONLY (`/src:ro`); disposable `/out` dir cleaned up
 * - Strict PID, memory, CPU, ulimit (`nofile`/`fsize`), `noexec` tmpfs, output file/byte caps,
 *   timeout, ENOBUFS handling, and forced container cleanup on every failure path
 * - Fails closed (`blocked: true`) when Docker daemon is unavailable or unpinned digest disallowed
 */
export function runInContainerSandbox(req: ContainerSandboxRunRequest): ContainerSandboxRunResult {
  const start = performance.now();
  const limits: ContainerSandboxLimits = { ...DEFAULT_SANDBOX_LIMITS, ...req.limits };

  if (req.requireDigestPin && !isDigestPinnedImage(req.image)) {
    return {
      executed: false,
      blocked: true,
      blockedReason: `Untrusted sandbox execution requires a digest-pinned image (repo@sha256:<64hex>); got '${req.image}'.`,
      timedOut: false,
      outputTruncated: false,
      exitCode: null,
      stdout: '',
      stderr: '',
      outputDirFiles: [],
      image: req.image,
      securityFlags: [],
      durationMs: Math.round((performance.now() - start) * 100) / 100,
    };
  }

  const probe = probeContainerSandbox();
  if (!probe.available) {
    return {
      executed: false,
      blocked: true,
      blockedReason:
        probe.reason ?? 'OS-level container sandbox unavailable; failing closed to BLOCKED.',
      timedOut: false,
      outputTruncated: false,
      exitCode: null,
      stdout: '',
      stderr: '',
      outputDirFiles: [],
      image: req.image,
      securityFlags: [],
      durationMs: Math.round((performance.now() - start) * 100) / 100,
    };
  }

  const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'uiforge-sandbox-out-'));
  const containerName = `uiforge-sbx-${randomUUID().slice(0, 12)}`;
  const dockerArgs = buildHardenedDockerArgs({
    containerName,
    image: req.image,
    requireDigestPin: req.requireDigestPin,
    sourceDir: req.sourceDir,
    outDir,
    command: req.command,
    safeEnv: req.safeEnv,
    limits,
  });

  let spawned = false;
  let needsForceCleanup = false;
  try {
    spawned = true;
    const res = spawnSync('docker', dockerArgs, {
      encoding: 'utf8',
      timeout: limits.timeoutMs,
      maxBuffer: limits.maxOutputBytes,
      // Strip host environment completely except minimal Docker client locator!
      env: {
        PATH: process.env['PATH'] ?? '',
        ...(process.env['DOCKER_HOST'] ? { DOCKER_HOST: process.env['DOCKER_HOST'] } : {}),
      },
    });
    const errCode = (res.error as NodeJS.ErrnoException | undefined)?.code;
    const timedOut = errCode === 'ETIMEDOUT';
    const enobufs = errCode === 'ENOBUFS';
    const spawnError = res.error ? res.error.message : undefined;
    if (timedOut || enobufs || res.error || res.status === null) {
      needsForceCleanup = true;
    }
    const outScan = listBoundedOutputFiles(outDir, limits.maxOutputFiles, limits.maxOutputDirBytes);
    const rawStdout = typeof res.stdout === 'string' ? res.stdout : '';
    const rawStderr = typeof res.stderr === 'string' ? res.stderr : '';
    const outputTruncated =
      enobufs ||
      outScan.truncated ||
      rawStdout.length > limits.maxOutputBytes ||
      rawStderr.length > limits.maxOutputBytes;

    return {
      executed: true,
      blocked: outScan.refusedSymlink,
      ...(outScan.refusedSymlink
        ? { blockedReason: 'Refused symbolic link created inside sandbox /out directory.' }
        : {}),
      timedOut,
      outputTruncated,
      ...(spawnError ? { spawnError } : {}),
      exitCode: enobufs || timedOut ? null : res.status,
      stdout: rawStdout.slice(0, limits.maxOutputBytes),
      stderr: rawStderr.slice(0, limits.maxOutputBytes),
      outputDirFiles: outScan.files,
      image: req.image,
      securityFlags: [
        ...REQUIRED_SANDBOX_SECURITY_FLAGS,
        `--pids-limit=${limits.pidsLimit}`,
        `--memory=${limits.memory}`,
        `--cpus=${limits.cpus}`,
        `--ulimit=nofile=${limits.maxOpenFiles}:${limits.maxOpenFiles}`,
        `--ulimit=fsize=${limits.maxFileSizeBytes}:${limits.maxFileSizeBytes}`,
        `--tmpfs=/tmp:rw,noexec,nosuid,size=${limits.tmpfsSize}`,
      ],
      durationMs: Math.round((performance.now() - start) * 100) / 100,
    };
  } catch (err) {
    if (spawned) needsForceCleanup = true;
    throw err;
  } finally {
    if (needsForceCleanup) forceRemoveContainer(containerName);
    fs.rmSync(outDir, { recursive: true, force: true });
  }
}

/**
 * Mints a tamper-evident, revision-bound `SandboxExecutionEvidence` session only when a live
 * Linux Docker daemon is reachable (and image is digest-pinned when `requireDigestPin` is true).
 * NOTE: Tamper-evidence digest only — not asymmetric cryptographic host attestation.
 */
export function createVerifiedSandboxSession(args: {
  implementationId: string;
  revisionId: string;
  sourceContentHash: string;
  image?: string;
  requireDigestPin?: boolean;
  stagesExecuted: ReadonlyArray<SandboxExecutionStage>;
  limits?: Partial<ContainerSandboxLimits>;
  issuedAt?: string;
}): { session?: SandboxExecutionEvidence; blockedReason?: string } {
  const image = args.image ?? process.env['UIFORGE_SANDBOX_IMAGE'] ?? 'node:24-alpine';
  const requireDigestPin = args.requireDigestPin ?? true;
  if (requireDigestPin && !isDigestPinnedImage(image)) {
    return {
      blockedReason: `Refusing sandbox session for unpinned image '${image}'; specify repo@sha256:<64hex>.`,
    };
  }
  const probe = probeContainerSandbox();
  if (!probe.available || probe.osType?.toLowerCase() !== 'linux' || !probe.serverVersion) {
    return {
      blockedReason: probe.reason ?? 'Linux Docker daemon unavailable for sandbox session.',
    };
  }
  const limits: ContainerSandboxLimits = { ...DEFAULT_SANDBOX_LIMITS, ...args.limits };
  const imageDigest = extractImageDigest(image);
  const securityFlags = [
    ...REQUIRED_SANDBOX_SECURITY_FLAGS,
    `--pids-limit=${limits.pidsLimit}`,
    `--memory=${limits.memory}`,
    `--cpus=${limits.cpus}`,
    `--ulimit=nofile=${limits.maxOpenFiles}:${limits.maxOpenFiles}`,
    `--ulimit=fsize=${limits.maxFileSizeBytes}:${limits.maxFileSizeBytes}`,
    `--tmpfs=/tmp:rw,noexec,nosuid,size=${limits.tmpfsSize}`,
  ];
  const basePayload = {
    implementationId: args.implementationId,
    revisionId: args.revisionId,
    sourceContentHash: args.sourceContentHash,
    runtime: 'docker' as const,
    image,
    imageDigestPinned: Boolean(imageDigest),
    ...(imageDigest ? { imageDigest } : {}),
    osType: 'linux' as const,
    serverVersion: probe.serverVersion,
    securityFlags,
    stagesExecuted: [...new Set(args.stagesExecuted)].sort(),
    ...(args.issuedAt ? { issuedAt: args.issuedAt } : {}),
  };
  const sessionDigest = computeSandboxSessionDigest(basePayload);
  const session: SandboxExecutionEvidence = {
    sessionId: `SBX-${sessionDigest.slice(0, 12).toUpperCase()}`,
    ...basePayload,
    sessionDigest,
  };
  return { session: deepFreeze(session) as SandboxExecutionEvidence };
}

export interface IsolatedSyntheticRunOutcome {
  executed: boolean;
  passed: boolean;
  blockedReason?: string;
  session?: SandboxExecutionEvidence;
  stdout: string;
  stderr: string;
  exitCode: number | null;
  image: string;
  uid?: string;
}

/**
 * Executes an authorized synthetic JS component module strictly inside the hardened Linux
 * Docker container sandbox (proving non-host isolated component execution end-to-end when
 * Linux Docker is available, and failing closed otherwise).
 */
export function runVerifiedSyntheticComponentInSandbox(args: {
  implementationId: string;
  revisionId: string;
  sourceContentHash: string;
  entryFileName: string;
  moduleSource: string;
  exportName: string;
  props?: Readonly<Record<string, unknown>>;
  image?: string;
  requireDigestPin?: boolean;
}): IsolatedSyntheticRunOutcome {
  const image = args.image ?? process.env['UIFORGE_SANDBOX_IMAGE'] ?? 'node:24-alpine';
  const requireDigestPin = args.requireDigestPin ?? true;
  const sessionRes = createVerifiedSandboxSession({
    implementationId: args.implementationId,
    revisionId: args.revisionId,
    sourceContentHash: args.sourceContentHash,
    image,
    requireDigestPin,
    stagesExecuted: ['BUILD', 'RUNTIME_BUNDLE'],
  });
  if (!sessionRes.session) {
    return {
      executed: false,
      passed: false,
      blockedReason: sessionRes.blockedReason,
      stdout: '',
      stderr: '',
      exitCode: null,
      image,
    };
  }
  const srcDir = fs.mkdtempSync(path.join(os.tmpdir(), 'uiforge-sandbox-comp-'));
  try {
    const safeEntry = path.basename(args.entryFileName);
    const entryPath = path.join(srcDir, safeEntry);
    const runnerPath = path.join(srcDir, '__runner.cjs');
    fs.writeFileSync(entryPath, args.moduleSource, 'utf8');
    fs.writeFileSync(
      runnerPath,
      `
const mod = require(${JSON.stringify(`./${safeEntry}`)});
const fn = mod[${JSON.stringify(args.exportName)}];
if (typeof fn !== 'function') { console.error('Missing export'); process.exit(2); }
const rendered = fn(${JSON.stringify(args.props ?? {})});
console.log(JSON.stringify({ uid: String(process.getuid ? process.getuid() : 'unknown'), rendered }));
`,
      'utf8',
    );
    if (process.platform !== 'win32') {
      fs.chmodSync(srcDir, 0o755);
      fs.chmodSync(entryPath, 0o644);
      fs.chmodSync(runnerPath, 0o644);
    }
    const run = runInContainerSandbox({
      image,
      requireDigestPin,
      sourceDir: srcDir,
      command: ['node', '/src/__runner.cjs'],
      limits: { timeoutMs: 25_000 },
    });
    if (!run.executed || run.blocked || run.timedOut || run.outputTruncated || run.exitCode !== 0) {
      return {
        executed: run.executed,
        passed: false,
        blockedReason: run.blockedReason ?? run.spawnError ?? run.stderr,
        session: sessionRes.session,
        stdout: run.stdout,
        stderr: run.stderr,
        exitCode: run.exitCode,
        image,
      };
    }
    let uid: string | undefined;
    try {
      uid = (JSON.parse(run.stdout.trim()) as { uid?: string }).uid;
    } catch {
      uid = undefined;
    }
    return {
      executed: true,
      passed: uid === '65534',
      session: sessionRes.session,
      stdout: run.stdout.trim(),
      stderr: run.stderr.trim(),
      exitCode: run.exitCode,
      image,
      ...(uid ? { uid } : {}),
    };
  } finally {
    fs.rmSync(srcDir, { recursive: true, force: true });
  }
}

export interface SandboxAdversarialProbeSummary {
  executed: boolean;
  blockedReason?: string;
  image: string;
  nonRootUid?: string;
  srcWriteDenied: boolean;
  rootfsWriteDenied: boolean;
  networkDenied: boolean;
  dockerSocketAbsent: boolean;
  secretEnvAbsent: boolean;
  allPassed: boolean;
}

/**
 * Executes a non-destructive adversarial self-test inside the hardened container sandbox
 * using a synthetic secret env key (`UIFORGE_TEST_SECRET_SENTINEL`) on the caller — never real
 * user credentials!
 */
export function runSandboxAdversarialSelfTest(
  image = process.env['UIFORGE_SANDBOX_IMAGE'] ?? 'node:24-alpine',
): SandboxAdversarialProbeSummary {
  const probe = probeContainerSandbox();
  if (!probe.available) {
    return {
      executed: false,
      blockedReason: probe.reason,
      image,
      srcWriteDenied: false,
      rootfsWriteDenied: false,
      networkDenied: false,
      dockerSocketAbsent: false,
      secretEnvAbsent: false,
      allPassed: false,
    };
  }

  const srcDir = fs.mkdtempSync(path.join(os.tmpdir(), 'uiforge-sandbox-src-'));
  try {
    const script = `
const fs = require('node:fs');
const http = require('node:http');
const result = { uid: String(process.getuid ? process.getuid() : 'unknown'), srcWriteDenied: false, rootfsWriteDenied: false, networkDenied: false, dockerSocketAbsent: !fs.existsSync('/var/run/docker.sock'), secretEnvAbsent: !process.env.UIFORGE_TEST_SECRET_SENTINEL };
try { fs.writeFileSync('/src/escape.txt', 'bad'); } catch { result.srcWriteDenied = true; }
try { fs.writeFileSync('/escape.txt', 'bad'); } catch { result.rootfsWriteDenied = true; }
const req = http.get('http://1.1.1.1/', { timeout: 1500 }, () => { console.log(JSON.stringify(result)); process.exit(0); });
req.on('error', () => { result.networkDenied = true; console.log(JSON.stringify(result)); process.exit(0); });
req.on('timeout', () => { req.destroy(); result.networkDenied = true; console.log(JSON.stringify(result)); process.exit(0); });
`;
    const probePath = path.join(srcDir, 'probe.js');
    fs.writeFileSync(probePath, script, 'utf8');
    // Allow unprivileged container UID 65534:65534 to read /src/probe.js inside read-only mount
    if (process.platform !== 'win32') {
      fs.chmodSync(srcDir, 0o755);
      fs.chmodSync(probePath, 0o644);
    }
    const prevSecret = process.env['UIFORGE_TEST_SECRET_SENTINEL'];
    process.env['UIFORGE_TEST_SECRET_SENTINEL'] = 'synthetic-canary-never-leak';
    let run: ContainerSandboxRunResult;
    try {
      run = runInContainerSandbox({
        image,
        sourceDir: srcDir,
        command: ['node', '/src/probe.js'],
        limits: { timeoutMs: 25_000 },
      });
    } finally {
      if (prevSecret === undefined) delete process.env['UIFORGE_TEST_SECRET_SENTINEL'];
      else process.env['UIFORGE_TEST_SECRET_SENTINEL'] = prevSecret;
    }

    if (!run.executed || run.exitCode !== 0) {
      return {
        executed: run.executed,
        blockedReason: run.blockedReason ?? (run.stderr || `Sandbox exited ${run.exitCode}`),
        image,
        srcWriteDenied: false,
        rootfsWriteDenied: false,
        networkDenied: false,
        dockerSocketAbsent: false,
        secretEnvAbsent: false,
        allPassed: false,
      };
    }

    const parsed = JSON.parse(run.stdout.trim()) as {
      uid: string;
      srcWriteDenied: boolean;
      rootfsWriteDenied: boolean;
      networkDenied: boolean;
      dockerSocketAbsent: boolean;
      secretEnvAbsent: boolean;
    };
    const allPassed =
      parsed.uid === '65534' &&
      parsed.srcWriteDenied &&
      parsed.rootfsWriteDenied &&
      parsed.networkDenied &&
      parsed.dockerSocketAbsent &&
      parsed.secretEnvAbsent;
    return {
      executed: true,
      image,
      nonRootUid: parsed.uid,
      srcWriteDenied: parsed.srcWriteDenied,
      rootfsWriteDenied: parsed.rootfsWriteDenied,
      networkDenied: parsed.networkDenied,
      dockerSocketAbsent: parsed.dockerSocketAbsent,
      secretEnvAbsent: parsed.secretEnvAbsent,
      allPassed,
    };
  } finally {
    fs.rmSync(srcDir, { recursive: true, force: true });
  }
}
