export interface JpegHdrInspection {
  isValidJpeg: boolean;
  primaryEoiOffset: number;
  trailingBytes: number;
  hasMpfMarker: boolean;
  hasIso21496Marker: boolean;
  hasAmpfInJfif: boolean;
  hasHdrXmp: boolean;
  hasExif: boolean;
  hasIccProfile: boolean;
}

const HDR_XMP_PATTERNS = [
  'HDRGainMap',
  'hdrgm',
  'urn:com:apple:photo:2020:aux:hdrgainmap',
  'GainMap',
];

function findPrimaryJpegStructure(buf: Uint8Array): {
  isValidJpeg: boolean;
  primaryEoiOffset: number;
  segments: Array<{
    marker: number;
    start: number;
    end: number;
    isEntropy?: boolean;
  }>;
} {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) {
    return { isValidJpeg: false, primaryEoiOffset: -1, segments: [] };
  }

  const segments: Array<{
    marker: number;
    start: number;
    end: number;
    isEntropy?: boolean;
  }> = [];

  let i = 2;
  let primaryEoiOffset = -1;

  while (i < buf.length - 1) {
    if (buf[i] !== 0xff) {
      i += 1;
      continue;
    }
    const segStart = i;
    while (i < buf.length && buf[i] === 0xff) i += 1;
    if (i >= buf.length) break;
    const marker = buf[i];
    i += 1;

    if (marker === 0xd9) {
      primaryEoiOffset = i;
      segments.push({ marker, start: segStart, end: i });
      break;
    }

    if (
      marker === 0xd8 ||
      (marker >= 0xd0 && marker <= 0xd7) ||
      marker === 0x01
    ) {
      segments.push({ marker, start: segStart, end: i });
      continue;
    }

    if (i + 1 >= buf.length) break;
    const length = (buf[i] << 8) | buf[i + 1];
    const segEnd = i + length;
    if (length < 2 || segEnd > buf.length) {
      return { isValidJpeg: false, primaryEoiOffset: -1, segments: [] };
    }

    if (marker === 0xda) {
      // SOS header + entropy-coded image data up to the next non-stuffed marker
      let j = segEnd;
      while (j < buf.length - 1) {
        if (buf[j] === 0xff) {
          const next = buf[j + 1];
          if (next === 0x00 || (next >= 0xd0 && next <= 0xd7)) {
            j += 2;
            continue;
          }
          if (next === 0xff) {
            j += 1;
            continue;
          }
          break;
        }
        j += 1;
      }
      segments.push({ marker, start: segStart, end: j, isEntropy: true });
      i = j;
      continue;
    }

    segments.push({ marker, start: segStart, end: segEnd });
    i = segEnd;
  }

  return {
    isValidJpeg: primaryEoiOffset > 0,
    primaryEoiOffset,
    segments,
  };
}

function bytesToLatin1(buf: Uint8Array, start: number, end: number): string {
  let out = '';
  for (let i = start; i < end; i++) {
    out += String.fromCharCode(buf[i]);
  }
  return out;
}

function segmentPayload(buf: Uint8Array, seg: { start: number; end: number }): Uint8Array {
  // Find the marker byte after any 0xFF padding, then skip 2-byte length
  let p = seg.start;
  while (p < seg.end && buf[p] === 0xff) p += 1;
  // p is at marker byte; payload starts at p + 3
  return buf.subarray(Math.min(seg.end, p + 3), seg.end);
}

/**
 * Inspects a JPEG buffer for embedded HDR Gain Map metadata and trailing auxiliary
 * JPEG images (Apple HDR Gain Map, ISO 21496-1, MPF, AMPF, or Ultra HDR XMP).
 */
export function inspectJpegHdrMetadata(buf: Uint8Array): JpegHdrInspection {
  const { isValidJpeg, primaryEoiOffset, segments } = findPrimaryJpegStructure(buf);
  if (!isValidJpeg) {
    return {
      isValidJpeg: false,
      primaryEoiOffset: -1,
      trailingBytes: 0,
      hasMpfMarker: false,
      hasIso21496Marker: false,
      hasAmpfInJfif: false,
      hasHdrXmp: false,
      hasExif: false,
      hasIccProfile: false,
    };
  }

  let hasMpfMarker = false;
  let hasIso21496Marker = false;
  let hasAmpfInJfif = false;
  let hasHdrXmp = false;
  let hasExif = false;
  let hasIccProfile = false;

  for (const seg of segments) {
    if (seg.marker === 0xe0) {
      const payload = segmentPayload(buf, seg);
      const text = bytesToLatin1(payload, 0, payload.length);
      if (text.startsWith('JFIF\0') && text.includes('AMPF')) {
        hasAmpfInJfif = true;
      }
    } else if (seg.marker === 0xe1) {
      const payload = segmentPayload(buf, seg);
      const header = bytesToLatin1(payload, 0, Math.min(payload.length, 32));
      if (header.startsWith('Exif\0\0')) {
        hasExif = true;
      } else if (header.startsWith('http://ns.adobe.com/xap/1.0/\0')) {
        const full = bytesToLatin1(payload, 0, payload.length);
        if (HDR_XMP_PATTERNS.some((pat) => full.includes(pat))) {
          hasHdrXmp = true;
        }
      }
    } else if (seg.marker === 0xe2) {
      const payload = segmentPayload(buf, seg);
      const header = bytesToLatin1(payload, 0, Math.min(payload.length, 40));
      if (header.startsWith('MPF\0')) {
        hasMpfMarker = true;
      } else if (header.startsWith('urn:iso:std:iso:ts:21496:-1')) {
        hasIso21496Marker = true;
      } else if (header.startsWith('ICC_PROFILE\0')) {
        hasIccProfile = true;
      }
    } else if (seg.marker === 0xeb) {
      const payload = segmentPayload(buf, seg);
      const text = bytesToLatin1(payload, 0, Math.min(payload.length, 64));
      if (text.includes('21496') || text.includes('tmap') || text.includes('hdrgm')) {
        hasIso21496Marker = true;
      }
    }
  }

  const trailingBytes = Math.max(0, buf.length - primaryEoiOffset);
  if (trailingBytes > 0) {
    const trailingText = bytesToLatin1(buf, primaryEoiOffset, buf.length);
    if (HDR_XMP_PATTERNS.some((pat) => trailingText.includes(pat))) {
      hasHdrXmp = true;
    }
  }

  return {
    isValidJpeg: true,
    primaryEoiOffset,
    trailingBytes,
    hasMpfMarker,
    hasIso21496Marker,
    hasAmpfInJfif,
    hasHdrXmp,
    hasExif,
    hasIccProfile,
  };
}

/**
 * Losslessly strips embedded HDR Gain Map data from a JPEG without re-encoding
 * the primary SDR image bitstream. Preserves EXIF orientation and ICC color profile.
 */
export function stripJpegHdrGainMap(buf: Uint8Array): Uint8Array {
  const { isValidJpeg, segments } = findPrimaryJpegStructure(buf);
  if (!isValidJpeg) {
    throw new Error('Input buffer is not a valid JPEG image.');
  }

  const chunks: Uint8Array[] = [new Uint8Array([0xff, 0xd8])];

  for (const seg of segments) {
    if (seg.marker === 0xe0) {
      const payload = segmentPayload(buf, seg);
      const text = bytesToLatin1(payload, 0, payload.length);
      if (text.startsWith('JFIF\0') && text.includes('AMPF')) {
        // Replace Apple AMPF-extended JFIF header with a clean standard 16-byte JFIF header
        // preserving version, units, X/Y density (first 14 bytes of payload)
        if (payload.length >= 14) {
          const cleanJfif = new Uint8Array(18);
          cleanJfif[0] = 0xff;
          cleanJfif[1] = 0xe0;
          cleanJfif[2] = 0x00;
          cleanJfif[3] = 0x10; // length = 16 (2 + 14)
          cleanJfif.set(payload.subarray(0, 14), 4);
          chunks.push(cleanJfif);
          continue;
        }
      }
    }

    if (seg.marker === 0xe1) {
      const payload = segmentPayload(buf, seg);
      const header = bytesToLatin1(payload, 0, Math.min(payload.length, 32));
      if (header.startsWith('http://ns.adobe.com/xap/1.0/\0')) {
        const full = bytesToLatin1(payload, 0, payload.length);
        if (HDR_XMP_PATTERNS.some((pat) => full.includes(pat))) {
          continue;
        }
      }
    }

    if (seg.marker === 0xe2) {
      const payload = segmentPayload(buf, seg);
      const header = bytesToLatin1(payload, 0, Math.min(payload.length, 40));
      if (
        header.startsWith('MPF\0') ||
        header.startsWith('urn:iso:std:iso:ts:21496:-1')
      ) {
        continue;
      }
    }

    if (seg.marker === 0xeb) {
      const payload = segmentPayload(buf, seg);
      const text = bytesToLatin1(payload, 0, Math.min(payload.length, 64));
      if (text.includes('21496') || text.includes('tmap') || text.includes('hdrgm')) {
        continue;
      }
    }

    chunks.push(buf.subarray(seg.start, seg.end));
  }

  let totalLength = 0;
  for (const c of chunks) totalLength += c.length;
  const out = new Uint8Array(totalLength);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}
