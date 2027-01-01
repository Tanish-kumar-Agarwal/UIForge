import { createHash } from 'node:crypto';

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

// Precomputed CRC-32 table (ISO 3309 / PNG specification)
const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[i] = c >>> 0;
}

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]!) & 0xff]! ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

export interface PngValidationResult {
  valid: boolean;
  widthPx?: number;
  heightPx?: number;
  bitDepth?: number;
  colorType?: number;
  byteSize: number;
  sha256: string;
  hasIend: boolean;
  crcValid: boolean;
  reasons: string[];
}

export const DEFAULT_MAX_SCREENSHOT_BYTES = 5 * 1024 * 1024; // 5 MiB per capture

/**
 * Pure TypeScript PNG format, chunk-CRC, IHDR dimension, and size-budget inspector.
 * Rejects placeholder text files renamed to .png, truncated buffers, corrupt CRCs,
 * zero/oversized dimensions, and missing IEND chunks without needing native deps.
 */
export function validatePngBuffer(
  buffer: Buffer,
  options: {
    maxBytes?: number;
    maxDimensionPx?: number;
    expectedWidth?: number;
    expectedHeight?: number;
  } = {},
): PngValidationResult {
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_SCREENSHOT_BYTES;
  const maxDim = options.maxDimensionPx ?? 8192;
  const hash = createHash('sha256').update(buffer).digest('hex');
  const reasons: string[] = [];

  if (buffer.byteLength === 0) {
    return {
      valid: false,
      byteSize: 0,
      sha256: hash,
      hasIend: false,
      crcValid: false,
      reasons: ['Screenshot buffer is empty (0 bytes).'],
    };
  }
  if (buffer.byteLength > maxBytes) {
    reasons.push(
      `Screenshot size (${buffer.byteLength} bytes) exceeds budget (${maxBytes} bytes).`,
    );
  }
  if (buffer.byteLength < 33 || !buffer.subarray(0, 8).equals(PNG_SIGNATURE)) {
    return {
      valid: false,
      byteSize: buffer.byteLength,
      sha256: hash,
      hasIend: false,
      crcValid: false,
      reasons: ['Invalid PNG signature — file is not a genuine PNG raster image.'],
    };
  }

  let offset = 8;
  let widthPx: number | undefined;
  let heightPx: number | undefined;
  let bitDepth: number | undefined;
  let colorType: number | undefined;
  let hasIend = false;
  let crcValid = true;
  let chunkIndex = 0;

  while (offset + 8 <= buffer.byteLength) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.subarray(offset + 4, offset + 8).toString('ascii');
    const dataStart = offset + 8;
    const dataEnd = dataStart + length;
    const crcEnd = dataEnd + 4;
    if (crcEnd > buffer.byteLength) {
      reasons.push(`Truncated PNG chunk '${type}' at byte offset ${offset}.`);
      crcValid = false;
      break;
    }

    const expectedCrc = crc32(buffer.subarray(offset + 4, dataEnd));
    const storedCrc = buffer.readUInt32BE(dataEnd);
    if (expectedCrc !== storedCrc) {
      reasons.push(`PNG chunk '${type}' failed CRC-32 integrity check.`);
      crcValid = false;
    }

    if (chunkIndex === 0) {
      if (type !== 'IHDR' || length !== 13) {
        reasons.push(`First PNG chunk must be 13-byte IHDR (got '${type}', ${length} bytes).`);
      } else {
        widthPx = buffer.readUInt32BE(dataStart);
        heightPx = buffer.readUInt32BE(dataStart + 4);
        bitDepth = buffer[dataStart + 8];
        colorType = buffer[dataStart + 9];
        if (!widthPx || !heightPx) {
          reasons.push(`Invalid PNG dimensions: ${widthPx}x${heightPx}.`);
        } else if (widthPx > maxDim || heightPx > maxDim) {
          reasons.push(`PNG dimensions (${widthPx}x${heightPx}) exceed max (${maxDim}px).`);
        }
      }
    }

    if (type === 'IEND') {
      hasIend = true;
      break;
    }
    chunkIndex++;
    offset = crcEnd;
  }

  if (!hasIend) {
    reasons.push('Missing terminating IEND chunk — PNG appears truncated.');
  }
  if (options.expectedWidth && widthPx !== undefined && widthPx !== options.expectedWidth) {
    reasons.push(`Expected screenshot width ${options.expectedWidth}px, got ${widthPx}px.`);
  }
  if (options.expectedHeight && heightPx !== undefined && heightPx !== options.expectedHeight) {
    reasons.push(`Expected screenshot height ${options.expectedHeight}px, got ${heightPx}px.`);
  }

  return {
    valid:
      reasons.length === 0 &&
      widthPx !== undefined &&
      heightPx !== undefined &&
      hasIend &&
      crcValid,
    ...(widthPx !== undefined ? { widthPx } : {}),
    ...(heightPx !== undefined ? { heightPx } : {}),
    ...(bitDepth !== undefined ? { bitDepth } : {}),
    ...(colorType !== undefined ? { colorType } : {}),
    byteSize: buffer.byteLength,
    sha256: hash,
    hasIend,
    crcValid,
    reasons,
  };
}
