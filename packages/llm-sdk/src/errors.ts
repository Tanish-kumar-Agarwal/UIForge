import { ErrorCategory, ErrorCode, UIForgeError } from '@uiforge/contracts';
import type { LlmErrorClass, LlmNormalizedErrorInfo } from './types.js';

const SECRET_PATTERNS: ReadonlyArray<RegExp> = [
  /sk-[a-zA-Z0-9_-]{8,}/g,
  /Bearer\s+[A-Za-z0-9._~+/=-]{8,}/gi,
  /(api[_-]?key|authorization|token|secret)\s*[:=]\s*['"]?[A-Za-z0-9._~+/=-]{6,}['"]?/gi,
];

export function redactProviderSecrets(raw: string): string {
  let out = raw;
  for (const re of SECRET_PATTERNS) {
    out = out.replace(re, '[REDACTED]');
  }
  return out;
}

const RETRYABLE_CLASSES: ReadonlySet<LlmErrorClass> = new Set([
  'RATE_LIMITED',
  'TEMPORARY_UNAVAILABLE',
  'TRANSIENT_NETWORK',
  'TIMEOUT',
]);

export function isRetryableErrorClass(errorClass: LlmErrorClass): boolean {
  return RETRYABLE_CLASSES.has(errorClass);
}

export class LlmProviderError extends UIForgeError {
  readonly errorClass: LlmErrorClass;
  readonly retryable: boolean;
  readonly retryAfterMs?: number;
  readonly providerId?: string;
  readonly modelId?: string;

  constructor(params: {
    errorClass: LlmErrorClass;
    message: string;
    retryAfterMs?: number;
    providerId?: string;
    modelId?: string;
    cause?: unknown;
  }) {
    const safeMsg = redactProviderSecrets(params.message);
    super({
      code:
        params.errorClass === 'USER_CANCELLED'
          ? ErrorCode.ERR_ORCHESTRATION_CANCELLED
          : params.errorClass === 'SCHEMA_VALIDATION_FAILED'
            ? ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH
            : ErrorCode.ERR_ORCHESTRATION_TASK_FAILED,
      category:
        params.errorClass === 'SCHEMA_VALIDATION_FAILED'
          ? ErrorCategory.VALIDATION
          : params.errorClass === 'ENDPOINT_REJECTED'
            ? ErrorCategory.SECURITY
            : ErrorCategory.NETWORK,
      message: safeMsg,
      cause: params.cause,
    });
    this.name = 'LlmProviderError';
    this.errorClass = params.errorClass;
    this.retryable = isRetryableErrorClass(params.errorClass);
    this.retryAfterMs = params.retryAfterMs;
    this.providerId = params.providerId;
    this.modelId = params.modelId;
  }
}

export function classifyHttpStatus(status: number, retryAfterHeader?: string): LlmErrorClass {
  void retryAfterHeader;
  if (status === 401) return 'INVALID_CREDENTIALS';
  if (status === 403) return 'PERMISSION_DENIED';
  if (status === 402) return 'BILLING_OR_QUOTA';
  if (status === 404) return 'UNSUPPORTED_MODEL';
  if (status === 408 || status === 504) return 'TIMEOUT';
  if (status === 413) return 'PAYLOAD_TOO_LARGE';
  if (status === 429) return 'RATE_LIMITED';
  if (status === 400 || status === 422) return 'INVALID_REQUEST';
  if (status === 502 || status === 503 || status >= 500) return 'TEMPORARY_UNAVAILABLE';
  return 'UNKNOWN';
}

export function parseRetryAfterMs(header?: string | null): number | undefined {
  if (!header) return undefined;
  const secs = Number(header.trim());
  if (Number.isFinite(secs) && secs >= 0) return Math.min(60_000, Math.round(secs * 1000));
  const ms = Date.parse(header) - Date.now();
  if (Number.isFinite(ms) && ms > 0) return Math.min(60_000, ms);
  return undefined;
}

export function normalizeProviderError(
  err: unknown,
  abortedByUser = false,
): LlmNormalizedErrorInfo {
  if (abortedByUser) {
    return {
      errorClass: 'USER_CANCELLED',
      retryable: false,
      message: 'Request cancelled by caller.',
    };
  }
  if (err instanceof LlmProviderError) {
    return {
      errorClass: err.errorClass,
      retryable: err.retryable,
      ...(err.retryAfterMs !== undefined ? { retryAfterMs: err.retryAfterMs } : {}),
      message: err.message,
    };
  }
  const msg = redactProviderSecrets(err instanceof Error ? err.message : String(err));
  if (/abort|cancel/i.test(msg)) {
    return { errorClass: 'USER_CANCELLED', retryable: false, message: msg };
  }
  if (/timeout|timed out/i.test(msg)) {
    return { errorClass: 'TIMEOUT', retryable: true, message: msg };
  }
  if (/econnreset|etimedout|fetch failed|network|socket hang up/i.test(msg)) {
    return { errorClass: 'TRANSIENT_NETWORK', retryable: true, message: msg };
  }
  return { errorClass: 'UNKNOWN', retryable: false, message: msg };
}

export function assertSafeProviderEndpoint(rawUrl: string, allowLocalHttp: boolean): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new LlmProviderError({
      errorClass: 'ENDPOINT_REJECTED',
      message: `Invalid provider endpoint URL: '${rawUrl}'.`,
    });
  }
  const host = parsed.hostname.toLowerCase().replace(/\.+$/, '');
  const bareHost = host.startsWith('[') && host.endsWith(']') ? host.slice(1, -1) : host;
  const isLoopback =
    bareHost === 'localhost' ||
    bareHost === '::1' ||
    /^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(bareHost);
  if (parsed.port !== '') {
    const portNum = Number(parsed.port);
    if (!Number.isInteger(portNum) || portNum < 1 || portNum > 65_535) {
      throw new LlmProviderError({
        errorClass: 'ENDPOINT_REJECTED',
        message: `Invalid provider endpoint port '${parsed.port}'.`,
      });
    }
  }
  if (parsed.protocol === 'http:') {
    if (!allowLocalHttp || !isLoopback) {
      throw new LlmProviderError({
        errorClass: 'ENDPOINT_REJECTED',
        message:
          'Plaintext HTTP provider endpoints are forbidden outside explicit loopback local mode.',
      });
    }
  } else if (parsed.protocol !== 'https:') {
    throw new LlmProviderError({
      errorClass: 'ENDPOINT_REJECTED',
      message: `Unsupported provider endpoint protocol '${parsed.protocol}'.`,
    });
  }
  // Reject IPv4-mapped IPv6 (e.g. ::ffff:127.0.0.1 / ::ffff:a9fe:a9fe), RFC1918, CGNAT,
  // link-local, 0.0.0.0/8, and IPv6 ULA/link-local addresses on non-loopback URLs.
  // NOTE: Hostname DNS resolution / rebinding is not prevented by URL parsing alone;
  // adapters enforce redirect:'manual' and document DNS-pinning transport limitations.
  const isIpv4MappedIpv6 = /^::ffff:/i.test(bareHost) || /^0:0:0:0:0:ffff:/i.test(bareHost);
  if (
    !isLoopback &&
    (isIpv4MappedIpv6 ||
      /^(169\.254\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|0\.)/.test(
        bareHost,
      ) ||
      /^(fe80:|fc[0-9a-f]{2}:|fd[0-9a-f]{2}:)/i.test(bareHost))
  ) {
    throw new LlmProviderError({
      errorClass: 'ENDPOINT_REJECTED',
      message: `Private/metadata provider endpoint '${host}' is blocked by network policy.`,
    });
  }
  if (parsed.username || parsed.password) {
    throw new LlmProviderError({
      errorClass: 'ENDPOINT_REJECTED',
      message: 'Embedded credentials inside provider endpoint URLs are forbidden.',
    });
  }
  return parsed;
}
