import { ErrorCategory, ErrorCode, UIForgeError, type SecurityFlag } from '@uiforge/contracts';
import { sanitizeUntrustedText } from '../normalizer.js';

export const MAX_REFERENCE_COUNT = 20;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_IMAGE_DIMENSION = 16_384;
export const MAX_IMAGE_PIXELS = 64_000_000;
export const MAX_TEXT_BYTES = 200_000;
export const MAX_REDIRECT_HOPS = 5;
export const MAX_JSON_NODES = 500;
export const MAX_JSON_DEPTH = 12;

export const ALLOWED_WEB_PORTS = new Set(['', '80', '443']);

export const ALLOWED_WEB_CONTENT_TYPES = new Set([
  'text/html',
  'text/css',
  'text/plain',
  'application/xhtml+xml',
]);

/**
 * Validates a resolved IP address against loopback, private, link-local, metadata,
 * CGNAT, and reserved ranges to defend against DNS-rebinding targets.
 */
export function validateResolvedIpAddress(rawIp: string): string {
  const ip = rawIp.trim().replace(/\.+$/, '');
  if (!ip || isBlockedIpv4(ip) || isBlockedIpv6(ip)) {
    throw new UIForgeError({
      code: ErrorCode.ERR_SECURITY_PATH_TRAVERSAL,
      category: ErrorCategory.SECURITY,
      message: `Resolved IP '${ip}' blocked by DNS-rebinding / private-network policy.`,
    });
  }
  return ip;
}

export interface SafeImageInfo {
  format: 'png' | 'jpeg' | 'webp' | 'gif';
  byteSize: number;
  widthPx?: number;
  heightPx?: number;
}

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'metadata.google.internal',
  'metadata.goog',
  'instance-data',
]);

function isBlockedIpv4(host: string): boolean {
  const normalized = host.replace(/\.+$/, '');
  // Block decimal/hex single-integer IP tricks (e.g. 2130706433 or 0x7f000001)
  if (/^\d+$/.test(normalized) || /^0x[0-9a-f]+$/i.test(normalized)) {
    return true;
  }
  // Block octal or short-form dotted IPv4 like 127.1 or 0177.0.0.1
  if (/^0\d+\./.test(normalized)) {
    return true;
  }
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(normalized);
  if (!m) return false;
  const octets = m.slice(1).map((n) => Number(n));
  if (octets.some((o) => !Number.isInteger(o) || o < 0 || o > 255)) return true;
  const [a, b, c] = octets as [number, number, number, number];
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a === 192 && b === 0 && c === 2) return true;
  if (a === 198 && b === 51 && c === 100) return true;
  if (a === 203 && b === 0 && c === 113) return true;
  if (a >= 224) return true;
  return false;
}

function isBlockedIpv6(rawHost: string): boolean {
  const host = rawHost
    .replace(/^\[|\]$/g, '')
    .replace(/\.+$/, '')
    .toLowerCase();
  if (!host.includes(':')) return false;
  if (host === '::' || host === '::1') return true;
  if (host.startsWith('fc') || host.startsWith('fd')) return true;
  // Block NAT64 (64:ff9b::/96, 64:ff9b:1::/48), 6to4 (2002::/16), Teredo (2001:0000::/32),
  // documentation (2001:db8::/32), discard-only (100::/64), multicast (ff00::/8),
  // IPv4-translated (::ffff:0:0:0/96), and deprecated IPv4-compatible IPv6 (::/96).
  if (
    host.startsWith('64:ff9b:') ||
    host.startsWith('0064:ff9b:') ||
    host.startsWith('2002:') ||
    host.startsWith('2001:0:') ||
    host.startsWith('2001:0000:') ||
    host.startsWith('2001:db8:') ||
    host.startsWith('2001:0db8:') ||
    host.startsWith('100::') ||
    host.startsWith('0100::') ||
    host.startsWith('::ffff:0:') ||
    /^ff[0-9a-f]{2}:/.test(host) ||
    /^::(?:\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}|[0-9a-f]{1,4}(?::[0-9a-f]{1,4})?)$/.test(host) ||
    /^(?:0{1,4}:){6}/.test(host)
  ) {
    return true;
  }
  if (
    host.startsWith('fe80:') ||
    host.startsWith('fe8') ||
    host.startsWith('fe9') ||
    host.startsWith('fea') ||
    host.startsWith('feb')
  ) {
    return true;
  }
  if (host.startsWith('::ffff:')) {
    const tail = host.slice(7);
    if (isBlockedIpv4(tail)) return true;
    const hexMatch = /^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(tail);
    if (hexMatch) {
      const hi = Number.parseInt(hexMatch[1]!, 16);
      const a = (hi >> 8) & 0xff;
      const b = hi & 0xff;
      if (
        a === 0 ||
        a === 10 ||
        a === 127 ||
        (a === 169 && b === 254) ||
        (a === 172 && b >= 16 && b <= 31) ||
        (a === 192 && b === 168) ||
        (a === 100 && b >= 64 && b <= 127)
      ) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Strictly validates an untrusted external reference URL against SSRF, local/private
 * network targets, unsafe schemes, non-web ports, trailing-dot FQDN tricks, embedded
 * credentials, NAT64/6to4/Teredo IPv6 embeddings, and metadata hosts.
 */
export function validateSafeReferenceUrl(rawUrl: string): string {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new UIForgeError({
      code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
      category: ErrorCategory.SECURITY,
      message: `Malformed reference URL rejected: '${rawUrl.slice(0, 80)}'.`,
    });
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new UIForgeError({
      code: ErrorCode.ERR_SECURITY_PATH_TRAVERSAL,
      category: ErrorCategory.SECURITY,
      message: `Unsafe URL scheme '${parsed.protocol}' rejected; only http/https references are allowed.`,
    });
  }

  if (!ALLOWED_WEB_PORTS.has(parsed.port)) {
    throw new UIForgeError({
      code: ErrorCode.ERR_SECURITY_PATH_TRAVERSAL,
      category: ErrorCategory.SECURITY,
      message: `Non-web reference port ':${parsed.port}' rejected; only standard HTTP/HTTPS ports (80/443) are permitted.`,
    });
  }

  if (parsed.username || parsed.password) {
    throw new UIForgeError({
      code: ErrorCode.ERR_SECURITY_PATH_TRAVERSAL,
      category: ErrorCategory.SECURITY,
      message: 'Reference URLs containing embedded credentials are rejected.',
    });
  }

  const host = parsed.hostname.toLowerCase().replace(/\.+$/, '');
  if (
    !host ||
    BLOCKED_HOSTNAMES.has(host) ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    isBlockedIpv4(host) ||
    isBlockedIpv6(host)
  ) {
    throw new UIForgeError({
      code: ErrorCode.ERR_SECURITY_PATH_TRAVERSAL,
      category: ErrorCategory.SECURITY,
      message: `Reference URL host '${host}' blocked by SSRF / private-network security policy.`,
    });
  }

  return parsed.toString();
}

export function isSafeFileName(fileName: string): boolean {
  if (!fileName || fileName.includes('\0')) return false;
  if (fileName.startsWith('/') || fileName.startsWith('\\') || /^[a-zA-Z]:/.test(fileName)) {
    return false;
  }
  const segments = fileName.split(/[\\/]/);
  return !segments.some((s) => s === '..' || s === '');
}

/**
 * Safely decodes base64 image data, enforces size bounds, verifies magic bytes
 * (blocking spoofed extensions or executables), and extracts intrinsic dimensions.
 */
export function inspectSafeImageBase64(contentBase64: string): SafeImageInfo {
  const cleaned = contentBase64.replace(/^data:image\/[a-z0-9+.-]+;base64,/i, '').trim();
  if (!/^[A-Za-z0-9+/=_\-\r\n]+$/.test(cleaned)) {
    throw new UIForgeError({
      code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
      category: ErrorCategory.VALIDATION,
      message: 'Invalid base64 image payload.',
    });
  }
  const buf = Buffer.from(cleaned, 'base64');
  if (buf.byteLength === 0) {
    throw new UIForgeError({
      code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
      category: ErrorCategory.VALIDATION,
      message: 'Empty image payload.',
    });
  }
  if (buf.byteLength > MAX_IMAGE_BYTES) {
    throw new UIForgeError({
      code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
      category: ErrorCategory.SECURITY,
      message: `Image payload exceeds maximum allowed size (${MAX_IMAGE_BYTES} bytes).`,
    });
  }

  const assertSafeDimensions = (
    format: SafeImageInfo['format'],
    widthPx: number | undefined,
    heightPx: number | undefined,
  ): SafeImageInfo => {
    if (widthPx !== undefined && widthPx > MAX_IMAGE_DIMENSION) {
      throw new UIForgeError({
        code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
        category: ErrorCategory.SECURITY,
        message: `Image width (${widthPx}px) exceeds maximum allowed dimension (${MAX_IMAGE_DIMENSION}px).`,
      });
    }
    if (heightPx !== undefined && heightPx > MAX_IMAGE_DIMENSION) {
      throw new UIForgeError({
        code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
        category: ErrorCategory.SECURITY,
        message: `Image height (${heightPx}px) exceeds maximum allowed dimension (${MAX_IMAGE_DIMENSION}px).`,
      });
    }
    if (widthPx && heightPx && widthPx * heightPx > MAX_IMAGE_PIXELS) {
      throw new UIForgeError({
        code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
        category: ErrorCategory.SECURITY,
        message: `Image decoded pixel count (${widthPx * heightPx}) exceeds maximum allowed budget (${MAX_IMAGE_PIXELS} pixels).`,
      });
    }
    return {
      format,
      byteSize: buf.byteLength,
      widthPx: widthPx && widthPx > 0 ? widthPx : undefined,
      heightPx: heightPx && heightPx > 0 ? heightPx : undefined,
    };
  };

  // PNG: 89 50 4E 47 0D 0A 1A 0A + IHDR
  if (
    buf.byteLength >= 24 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    const widthPx = buf.readUInt32BE(16);
    const heightPx = buf.readUInt32BE(20);
    return assertSafeDimensions(
      'png',
      widthPx > 0 ? widthPx : undefined,
      heightPx > 0 ? heightPx : undefined,
    );
  }

  // GIF: GIF87a / GIF89a
  if (
    buf.byteLength >= 10 &&
    buf
      .subarray(0, 6)
      .toString('ascii')
      .match(/^GIF8[79]a$/)
  ) {
    const widthPx = buf.readUInt16LE(6);
    const heightPx = buf.readUInt16LE(8);
    return assertSafeDimensions(
      'gif',
      widthPx > 0 ? widthPx : undefined,
      heightPx > 0 ? heightPx : undefined,
    );
  }

  // JPEG: FF D8 FF + scan SOF0/SOF2 safely
  if (buf.byteLength >= 4 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    let offset = 2;
    let widthPx: number | undefined;
    let heightPx: number | undefined;
    while (offset + 9 < buf.byteLength) {
      if (buf[offset] !== 0xff) break;
      const marker = buf[offset + 1]!;
      offset += 2;
      if (marker === 0xd9 || marker === 0xda) break;
      if (marker >= 0xd0 && marker <= 0xd7) continue;
      if (offset + 2 > buf.byteLength) break;
      const segLen = buf.readUInt16BE(offset);
      if (segLen < 2 || offset + segLen > buf.byteLength) break;
      if (marker === 0xc0 || marker === 0xc2) {
        if (offset + 7 <= buf.byteLength) {
          heightPx = buf.readUInt16BE(offset + 3);
          widthPx = buf.readUInt16BE(offset + 5);
        }
        break;
      }
      offset += segLen;
    }
    return assertSafeDimensions('jpeg', widthPx, heightPx);
  }

  // WebP: RIFF....WEBP
  if (
    buf.byteLength >= 30 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    const chunk = buf.subarray(12, 16).toString('ascii');
    let widthPx: number | undefined;
    let heightPx: number | undefined;
    if (chunk === 'VP8X' && buf.byteLength >= 30) {
      widthPx = 1 + buf.readUIntLE(24, 3);
      heightPx = 1 + buf.readUIntLE(27, 3);
    }
    return assertSafeDimensions('webp', widthPx, heightPx);
  }

  throw new UIForgeError({
    code: ErrorCode.ERR_VALIDATION_SCHEMA_MISMATCH,
    category: ErrorCategory.VALIDATION,
    message:
      'Unsupported or spoofed image binary format; expected PNG, JPEG, WebP, or GIF magic bytes.',
  });
}

export function sanitizeReferenceText(text: string): {
  sanitized: string;
  flags: SecurityFlag[];
} {
  const bounded = text.slice(0, MAX_TEXT_BYTES);
  const res = sanitizeUntrustedText(bounded, 'USER_INPUT');
  return { sanitized: res.sanitized, flags: res.flags };
}
