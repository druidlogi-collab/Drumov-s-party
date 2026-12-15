export interface ZipArchiveEntry {
  name: string;
  data: Uint8Array;
  modifiedAt?: Date;
}

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

export function computeCrc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function detectVideoFormatFromBytes(
  bytes: Uint8Array,
  mimeHint?: string
): { ext: 'webm' | 'mp4' | 'mov'; mimeType: string } {
  if (
    bytes.length >= 4 &&
    bytes[0] === 0x1a &&
    bytes[1] === 0x45 &&
    bytes[2] === 0xdf &&
    bytes[3] === 0xa3
  ) {
    return { ext: 'webm', mimeType: 'video/webm' };
  }
  if (
    bytes.length >= 12 &&
    bytes[4] === 0x66 && // f
    bytes[5] === 0x74 && // t
    bytes[6] === 0x79 && // y
    bytes[7] === 0x70 // p
  ) {
    const isQuickTime =
      bytes[8] === 0x71 &&
      bytes[9] === 0x74 &&
      bytes[10] === 0x20 &&
      bytes[11] === 0x20;
    return isQuickTime
      ? { ext: 'mov', mimeType: 'video/quicktime' }
      : { ext: 'mp4', mimeType: 'video/mp4' };
  }
  const lower = (mimeHint || '').toLowerCase();
  if (lower.includes('webm')) return { ext: 'webm', mimeType: 'video/webm' };
  if (lower.includes('quicktime') || lower.includes('.mov')) {
    return { ext: 'mov', mimeType: 'video/quicktime' };
  }
  return { ext: 'mp4', mimeType: 'video/mp4' };
}

export function isLikelyHtmlPayload(bytes: Uint8Array, contentType?: string): boolean {
  const lower = (contentType || '').toLowerCase();
  if (lower.includes('text/html')) return true;
  if (bytes.length === 0) return true;
  const sampleLen = Math.min(bytes.length, 64);
  let text = '';
  for (let i = 0; i < sampleLen; i += 1) {
    text += String.fromCharCode(bytes[i]);
  }
  const trimmed = text.trimStart().toLowerCase();
  return trimmed.startsWith('<!doctype') || trimmed.startsWith('<html') || trimmed.startsWith('<head');
}

export function sanitizeArchiveEntryFilename(raw: string, fallback = 'vignette'): string {
  const cleaned = String(raw || '')
    .replace(/[\\/:*?"<>|]+/g, '_')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 80);
  return cleaned || fallback;
}

function toDosTimeDate(date: Date): { dosTime: number; dosDate: number } {
  const year = Math.max(1980, Math.min(2107, date.getFullYear()));
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const hours = date.getHours();
  const minutes = date.getMinutes();
  const seconds = Math.floor(date.getSeconds() / 2);
  const dosTime = (hours << 11) | (minutes << 5) | seconds;
  const dosDate = ((year - 1980) << 9) | (month << 5) | day;
  return { dosTime, dosDate };
}

/**
 * Builds a valid PKZIP (Store / method 0) archive with UTF-8 filename flag (`0x0800`)
 * so Cyrillic and ASCII filenames extract cleanly across iOS, Android, macOS, and Windows.
 */
export function buildZipArchive(entries: ZipArchiveEntry[]): Uint8Array {
  const encoder = new TextEncoder();
  const parts: Uint8Array[] = [];
  const centralDirRecords: Uint8Array[] = [];
  const seenNames = new Set<string>();
  let offset = 0;

  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i];
    let uniqueName = entry.name || `file_${i + 1}.bin`;
    if (seenNames.has(uniqueName)) {
      const dotIdx = uniqueName.lastIndexOf('.');
      const stem = dotIdx > 0 ? uniqueName.slice(0, dotIdx) : uniqueName;
      const ext = dotIdx > 0 ? uniqueName.slice(dotIdx) : '';
      let counter = 2;
      while (seenNames.has(`${stem}_${counter}${ext}`)) {
        counter += 1;
      }
      uniqueName = `${stem}_${counter}${ext}`;
    }
    seenNames.add(uniqueName);

    const nameBytes = encoder.encode(uniqueName);
    const data = entry.data;
    const crc = computeCrc32(data);
    const { dosTime, dosDate } = toDosTimeDate(entry.modifiedAt || new Date());

    // Local file header (30 bytes + filename)
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true); // local file header signature
    lv.setUint16(4, 20, true); // version needed (2.0)
    lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lv.setUint16(8, 0, true); // compression method: 0 (store)
    lv.setUint16(10, dosTime, true);
    lv.setUint16(12, dosDate, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true); // compressed size
    lv.setUint32(22, data.length, true); // uncompressed size
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true); // extra field length
    localHeader.set(nameBytes, 30);

    // Central directory header (46 bytes + filename)
    const cdHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(cdHeader.buffer);
    cv.setUint32(0, 0x02014b50, true); // central file header signature
    cv.setUint16(4, 20, true); // version made by
    cv.setUint16(6, 20, true); // version needed
    cv.setUint16(8, 0x0800, true); // UTF-8 flag
    cv.setUint16(10, 0, true); // compression: store
    cv.setUint16(12, dosTime, true);
    cv.setUint16(14, dosDate, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true); // extra len
    cv.setUint16(32, 0, true); // comment len
    cv.setUint16(34, 0, true); // disk start
    cv.setUint16(36, 0, true); // internal attrs
    cv.setUint32(38, 0, true); // external attrs
    cv.setUint32(42, offset, true); // local header offset
    cdHeader.set(nameBytes, 46);

    parts.push(localHeader, data);
    centralDirRecords.push(cdHeader);
    offset += localHeader.length + data.length;
  }

  const centralDirOffset = offset;
  let centralDirSize = 0;
  for (const cd of centralDirRecords) {
    parts.push(cd);
    centralDirSize += cd.length;
  }

  // End of central directory record (22 bytes)
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true); // disk number
  ev.setUint16(6, 0, true); // start disk
  ev.setUint16(8, centralDirRecords.length, true);
  ev.setUint16(10, centralDirRecords.length, true);
  ev.setUint32(12, centralDirSize, true);
  ev.setUint32(16, centralDirOffset, true);
  ev.setUint16(20, 0, true); // comment length
  parts.push(eocd);

  const totalBytes = parts.reduce((sum, p) => sum + p.length, 0);
  const out = new Uint8Array(totalBytes);
  let cursor = 0;
  for (const part of parts) {
    out.set(part, cursor);
    cursor += part.length;
  }
  return out;
}
