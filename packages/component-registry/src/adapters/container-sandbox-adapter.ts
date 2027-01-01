import { execFileSync, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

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
}

export const DEFAULT_SANDBOX_LIMITS: Readonly<ContainerSandboxLimits> = Object.freeze({
  memory: '512m',
  cpus: '1',
  pidsLimit: 64,
  tmpfsSize: '64m',
  timeoutMs: 20_000,
  maxOutputBytes: 256 * 1024,
});

export interface ContainerSandboxRunRequest {
  /** Approved container image (prefer pinned digest `image@sha256:...` in CI/production). */
  image: string;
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
  sourceDir: string;
  outDir: string;
  command: ReadonlyArray<string>;
  safeEnv?: Readonly<Record<string, string>>;
  limits: ContainerSandboxLimits;
}): string[] {
  if (!args.image || !/^[a-zA-Z0-9._/@:-]+$/.test(args.image)) {
    throw new Error(`Invalid sandbox image identifier: '${args.image}'.`);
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
      if (!/^[A-Z0-9_]+$/.test(k) || secretKeyRe.test(k)) {
        throw new Error(`Refusing to forward sensitive or invalid env key '${k}' into sandbox.`);
      }
      dockerArgs.push('-e', `${k}=${v}`);
    }
  }

  dockerArgs.push(args.image, ...args.command);
  return dockerArgs;
}

/**
 * Executes an isolated command strictly inside a hardened Docker container.
 *
 * Security invariants:
 * - Non-root (`65534:65534`), `--read-only` rootfs, `--cap-drop=ALL`, `no-new-privileges`
 * - `--network=none`, NO Docker socket mount, NO host credentials/env inheritance
 * - Source directory mounted strictly READ-ONLY (`/src:ro`); disposable `/out` dir cleaned up
 * - Strict PID, memory, CPU, `noexec` tmpfs, output byte cap, and timeout + forced cleanup
 * - Fails closed (`blocked: true`) when Docker daemon is unavailable
 */
export function runInContainerSandbox(req: ContainerSandboxRunRequest): ContainerSandboxRunResult {
  const start = performance.now();
  const limits: ContainerSandboxLimits = { ...DEFAULT_SANDBOX_LIMITS, ...req.limits };
  const probe = probeContainerSandbox();

  if (!probe.available) {
    return {
      executed: false,
      blocked: true,
      blockedReason:
        probe.reason ?? 'OS-level container sandbox unavailable; failing closed to BLOCKED.',
      timedOut: false,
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
    sourceDir: req.sourceDir,
    outDir,
    command: req.command,
    safeEnv: req.safeEnv,
    limits,
  });

  try {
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
    const timedOut = Boolean(
      (res.error as NodeJS.ErrnoException | undefined)?.code === 'ETIMEDOUT',
    );
    if (timedOut) {
      try {
        execFileSync('docker', ['rm', '-f', containerName], { stdio: 'ignore', timeout: 5_000 });
      } catch {
        // already stopped
      }
    }
    const outputDirFiles = fs.existsSync(outDir) ? fs.readdirSync(outDir).sort() : [];
    return {
      executed: true,
      blocked: false,
      timedOut,
      exitCode: res.status,
      stdout: (res.stdout ?? '').slice(0, limits.maxOutputBytes),
      stderr: (res.stderr ?? '').slice(0, limits.maxOutputBytes),
      outputDirFiles,
      image: req.image,
      securityFlags: [
        '--read-only',
        '--network=none',
        '--cap-drop=ALL',
        '--security-opt=no-new-privileges',
        '--user=65534:65534',
        `--pids-limit=${limits.pidsLimit}`,
        `--memory=${limits.memory}`,
        `--cpus=${limits.cpus}`,
        `--tmpfs=/tmp:rw,noexec,nosuid,size=${limits.tmpfsSize}`,
        'ro-source-mount',
        'stripped-host-env',
        'no-docker-socket',
      ],
      durationMs: Math.round((performance.now() - start) * 100) / 100,
    };
  } finally {
    fs.rmSync(outDir, { recursive: true, force: true });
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
