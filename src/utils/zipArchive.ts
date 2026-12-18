/**
 * 순수 표준 Web/Node API 기반 경량 ZIP 리더·라이터 (외부 라이브러리 의존성 0)
 * - 읽기: STORE(0) · DEFLATE(8 · DecompressionStream('deflate-raw')) 지원
 * - macOS __MACOSX / .DS_Store 메타 파일 자동 무시
 * - 단일 최상위 폴더로 감싸 압축한 경우(my-patch/players.json 등) 자동 정규화
 * - 쓰기: CRC-32 기반 STORE(0) 표준 ZIP 아카이브 생성 (샘플 로스터 패치 다운로드용)
 */

export interface ZipEntry {
  /** 정규화된 내부 경로 (슬래시 구분, 단일 래퍼 폴더 제거됨) */
  path: string;
  /** 원본 ZIP 내부 경로 */
  rawPath: string;
  data: Uint8Array;
}

const textDecoderUtf8 = new TextDecoder('utf-8');
const textDecoderUtf8Fatal = new TextDecoder('utf-8', { fatal: true });
const textDecoderEucKr: TextDecoder | null = (() => {
  try {
    return new TextDecoder('euc-kr');
  } catch {
    return null;
  }
})();
const textEncoderUtf8 = new TextEncoder();

function decodeZipFileName(nameBytes: Uint8Array, gpFlag: number): string {
  // Bit 11 (0x0800) = UTF-8 encoded filename
  if ((gpFlag & 0x0800) !== 0) {
    return textDecoderUtf8.decode(nameBytes);
  }
  try {
    return textDecoderUtf8Fatal.decode(nameBytes);
  } catch {
    if (textDecoderEucKr) {
      try {
        return textDecoderEucKr.decode(nameBytes);
      } catch {
        // fall through to lossy UTF-8
      }
    }
    return textDecoderUtf8.decode(nameBytes);
  }
}

async function inflateRawBytes(compressed: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('현재 브라우저 환경에서 ZIP 압축 해제(DecompressionStream)를 지원하지 않습니다.');
  }
  const ds = new DecompressionStream('deflate-raw');
  const readPromise = new Response(ds.readable).arrayBuffer();
  const writer = ds.writable.getWriter();
  const writePromise = (async () => {
    await writer.write(new Uint8Array(compressed));
    await writer.close();
  })();
  const [out] = await Promise.all([readPromise, writePromise]);
  return new Uint8Array(out);
}

function normalizeZipPath(raw: string): string {
  return raw.normalize('NFC').replace(/\\/g, '/').replace(/^\/+/, '').replace(/\/+/g, '/');
}

function isIgnoredArchiveEntry(p: string): boolean {
  if (!p || p.endsWith('/')) return true;
  const parts = p.split('/');
  if (parts[0] === '__MACOSX') return true;
  const base = parts[parts.length - 1];
  if (base === '.DS_Store' || base === 'Thumbs.db' || base.startsWith('._')) return true;
  return false;
}

interface ZipDirectoryRecord {
  rawPath: string;
  method: number;
  compSize: number;
  dataStart: number;
}

const KNOWN_DIRECT_DIRS = new Set([
  'logos',
  'portraits',
  'public_portraits',
  'kbo',
  'ulsan',
  'virtual',
  'virtual-team',
  'stadiums',
  'inauguration',
  'assets',
  'data',
]);

function scanZipCentralDirectory(bytes: Uint8Array): {
  records: ZipDirectoryRecord[];
  commonPrefix: string;
} {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  if (bytes.byteLength < 22) {
    throw new Error('올바른 ZIP 파일이 아닙니다. (파일 크기 부족)');
  }

  // Locate End of Central Directory (0x06054b50)
  let eocdOffset = -1;
  const minOffset = Math.max(0, bytes.byteLength - 65557);
  for (let i = bytes.byteLength - 22; i >= minOffset; i -= 1) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) {
    throw new Error('올바른 ZIP 파일 형식이 아닙니다. (.zip 파일인지 확인해 주세요)');
  }

  const totalEntries = view.getUint16(eocdOffset + 10, true);
  let cdOffset = view.getUint32(eocdOffset + 16, true);
  if (cdOffset >= bytes.byteLength) {
    throw new Error('손상된 ZIP 파일입니다. (중앙 디렉터리 오프셋 오류)');
  }

  const records: ZipDirectoryRecord[] = [];

  for (let i = 0; i < totalEntries; i += 1) {
    if (cdOffset + 46 > bytes.byteLength) break;
    if (view.getUint32(cdOffset, true) !== 0x02014b50) break;

    const gpFlag = view.getUint16(cdOffset + 8, true);
    const method = view.getUint16(cdOffset + 10, true);
    const compSize = view.getUint32(cdOffset + 20, true);
    const nameLen = view.getUint16(cdOffset + 28, true);
    const extraLen = view.getUint16(cdOffset + 30, true);
    const commentLen = view.getUint16(cdOffset + 32, true);
    const localHeaderOffset = view.getUint32(cdOffset + 42, true);

    const nameBytes = bytes.subarray(cdOffset + 46, cdOffset + 46 + nameLen);
    const rawName = normalizeZipPath(decodeZipFileName(nameBytes, gpFlag));
    cdOffset += 46 + nameLen + extraLen + commentLen;

    if (isIgnoredArchiveEntry(rawName)) continue;
    if (localHeaderOffset + 30 > bytes.byteLength) continue;
    if (view.getUint32(localHeaderOffset, true) !== 0x04034b50) continue;

    const lhNameLen = view.getUint16(localHeaderOffset + 26, true);
    const lhExtraLen = view.getUint16(localHeaderOffset + 28, true);
    const dataStart = localHeaderOffset + 30 + lhNameLen + lhExtraLen;
    if (dataStart + compSize > bytes.byteLength) {
      throw new Error(`ZIP 내부 파일(${rawName}) 데이터가 손상되었습니다.`);
    }

    records.push({ rawPath: rawName, method, compSize, dataStart });
  }

  // 모든 파일이 단일 최상위 폴더(예: my_patch/players.json) 아래 있으면 접두 폴더 자동 제거
  let commonPrefix = '';
  if (records.length > 0 && records.every((e) => e.rawPath.includes('/'))) {
    const firstRoot = records[0].rawPath.split('/')[0];
    if (firstRoot && records.every((e) => e.rawPath.startsWith(`${firstRoot}/`))) {
      if (!KNOWN_DIRECT_DIRS.has(firstRoot.toLowerCase())) {
        commonPrefix = `${firstRoot}/`;
      }
    }
  }

  return { records, commonPrefix };
}

/**
 * 대용량 ZIP(예: 2,000+ 프로필 사진)의 메모리 피크를 최소화하기 위해 엔트리를 1건씩 순차 추출하여 콜백에 전달합니다.
 */
export async function forEachZipEntry(
  input: ArrayBuffer | Uint8Array,
  visitor: (entry: ZipEntry, index: number, total: number) => void | Promise<void>,
  options?: { onProgress?: (done: number, total: number) => void }
): Promise<number> {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  const { records, commonPrefix } = scanZipCentralDirectory(bytes);
  const total = records.length;

  for (let i = 0; i < total; i += 1) {
    const rec = records[i];
    const rawSlice = bytes.subarray(rec.dataStart, rec.dataStart + rec.compSize);

    let extracted: Uint8Array;
    if (rec.method === 0) {
      extracted = rawSlice;
    } else if (rec.method === 8) {
      extracted = await inflateRawBytes(rawSlice);
    } else {
      throw new Error(
        `지원하지 않는 ZIP 압축 방식(method=${rec.method})입니다. 표준 DEFLATE/무압축 ZIP으로 다시 압축해 주세요.`
      );
    }

    await visitor(
      {
        rawPath: rec.rawPath,
        path: commonPrefix ? rec.rawPath.slice(commonPrefix.length) : rec.rawPath,
        data: extracted,
      },
      i,
      total
    );

    if (options?.onProgress && (i + 1 === total || (i + 1) % 50 === 0)) {
      options.onProgress(i + 1, total);
    }
  }

  return total;
}

/**
 * ArrayBuffer / Uint8Array 에서 ZIP 엔트리 전체를 추출합니다.
 */
export async function readZipEntries(input: ArrayBuffer | Uint8Array): Promise<ZipEntry[]> {
  const entries: ZipEntry[] = [];
  await forEachZipEntry(input, (entry) => {
    entries.push({
      rawPath: entry.rawPath,
      path: entry.path,
      data: new Uint8Array(entry.data),
    });
  });
  return entries;
}

export function decodeZipText(data: Uint8Array): string {
  const decoded = textDecoderUtf8.decode(data);
  return decoded.charCodeAt(0) === 0xfeff ? decoded.slice(1) : decoded;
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

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    c = CRC32_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

/**
 * 표준 STORE(무압축) ZIP 아카이브 바이트 배열을 생성합니다.
 */
export function createZipBytes(files: { name: string; data: Uint8Array | string }[]): Uint8Array {
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let localOffset = 0;

  for (const file of files) {
    const nameBytes = textEncoderUtf8.encode(normalizeZipPath(file.name));
    const dataBytes = typeof file.data === 'string' ? textEncoderUtf8.encode(file.data) : file.data;
    const checksum = crc32(dataBytes);

    // Local file header (30 bytes + name)
    const lh = new Uint8Array(30 + nameBytes.length);
    const lhView = new DataView(lh.buffer);
    lhView.setUint32(0, 0x04034b50, true);
    lhView.setUint16(4, 20, true); // version needed
    lhView.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lhView.setUint16(8, 0, true); // STORE
    lhView.setUint16(10, 0, true);
    lhView.setUint16(12, 0, true);
    lhView.setUint32(14, checksum, true);
    lhView.setUint32(18, dataBytes.length, true);
    lhView.setUint32(22, dataBytes.length, true);
    lhView.setUint16(26, nameBytes.length, true);
    lhView.setUint16(28, 0, true);
    lh.set(nameBytes, 30);

    localParts.push(lh, dataBytes);

    // Central directory header (46 bytes + name)
    const ch = new Uint8Array(46 + nameBytes.length);
    const chView = new DataView(ch.buffer);
    chView.setUint32(0, 0x02014b50, true);
    chView.setUint16(4, 20, true);
    chView.setUint16(6, 20, true);
    chView.setUint16(8, 0x0800, true); // UTF-8
    chView.setUint16(10, 0, true); // STORE
    chView.setUint16(12, 0, true);
    chView.setUint16(14, 0, true);
    chView.setUint32(16, checksum, true);
    chView.setUint32(20, dataBytes.length, true);
    chView.setUint32(24, dataBytes.length, true);
    chView.setUint16(28, nameBytes.length, true);
    chView.setUint16(30, 0, true);
    chView.setUint16(32, 0, true);
    chView.setUint16(34, 0, true);
    chView.setUint16(36, 0, true);
    chView.setUint32(38, 0, true);
    chView.setUint32(42, localOffset, true);
    ch.set(nameBytes, 46);

    centralParts.push(ch);
    localOffset += lh.length + dataBytes.length;
  }

  const cdSize = centralParts.reduce((s, p) => s + p.length, 0);
  const eocd = new Uint8Array(22);
  const eocdView = new DataView(eocd.buffer);
  eocdView.setUint32(0, 0x06054b50, true);
  eocdView.setUint16(4, 0, true);
  eocdView.setUint16(6, 0, true);
  eocdView.setUint16(8, files.length, true);
  eocdView.setUint16(10, files.length, true);
  eocdView.setUint32(12, cdSize, true);
  eocdView.setUint32(16, localOffset, true);
  eocdView.setUint16(20, 0, true);

  const totalSize = localOffset + cdSize + eocd.length;
  const out = new Uint8Array(totalSize);
  let pos = 0;
  for (const p of localParts) {
    out.set(p, pos);
    pos += p.length;
  }
  for (const p of centralParts) {
    out.set(p, pos);
    pos += p.length;
  }
  out.set(eocd, pos);
  return out;
}
