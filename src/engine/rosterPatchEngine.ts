import { isKnownCoachSeedName, resolveOriginalCoachSeedName } from '../data/coachesData';
import { KBO_TEAMS, STANDARD_TEAM_IDS } from '../data/kboTeams';
import { REAL_KBO_HISTORICAL_LEGENDS } from '../data/playerMetadata';
import {
  KBO_OFFICIAL_ALL_TIME_RECORDS_2026,
  syncMlbExportsWithOverseasInPlace,
} from './franchiseSystems';
import {
  applyCustomHistoryNameWithMap,
  buildRetiredNumberOverrideKey,
  CustomHistoryNamesPayload,
  normalizeArchiveRecordLabelKey,
} from '../utils/customHistoryNameRegistry';
import {
  extractNormalizedPortraitRelNoExt,
  normalizePortraitPatchPathKey,
  resolveHashedVirtualPortraitPaths,
} from '../data/portraitPatchHashIndex';
import { resolveLicensedRealPlayerPhoto } from '../data/playerPortraitRegistry';
import { getUlsanOriginPortraitPath } from '../data/ulsanWhalesPortraits';
import { syncUlsanDraftIdentitiesInPlace } from './specialFuturesEngine';
import { pickNamedPatchPortraitKey } from './patchPortraitKey';
import { syncStoredPlayerNamesInPlace } from './storedPlayerNames';
import { resolveVirtualTeamPortraitUrl } from '../data/virtualForeignTeamPortraits';
import { enforceOvrPotInvariantInPlace, getKboMinSalaryBillion } from '../data/v18Importer';
import {
  CareerSave,
  CoachRole,
  CoachTacticalStyle,
  FuturesTeamId,
  OverseasPlayerRecord,
  Player,
  PlayerCategory,
  PlayerRole,
  Position,
  PreGameEditorStore,
  RosterTier,
  TeamId,
} from '../types/kbo';
import type { BrandingTextRule } from '../utils/brandingTextGuard';
import { CustomTeamLogoMap } from '../utils/customTeamLogoRegistry';
import { CustomTeamNameMap, getDefaultTeamName } from '../utils/customTeamNameRegistry';
import {
  countCustomInaugurationImages,
  CustomInaugurationImageMap,
  INAUGURATION_SCENE_KEYS,
  InaugurationSceneKey,
  isInaugurationAssetPath,
  resolveInaugurationSceneKey,
} from '../utils/customInaugurationRegistry';
import {
  countCustomStadiumImages,
  CustomStadiumImageMap,
  isStadiumAssetPath,
  resolveStadiumImageSlot,
} from '../utils/customStadiumImageRegistry';
import {
  AWARD_ICON_EXPORT_FILENAMES,
  AWARD_ICON_KEYS,
  countCustomAwardIcons,
  CustomAwardIconMap,
  isAwardIconAssetPath,
  resolveAwardIconKey,
} from '../utils/customAwardIconRegistry';
import { isClubSelectImageAssetPath } from '../utils/customClubSelectImageRegistry';
import {
  buildOverseasClubTemplate,
  isOverseasClubDataFile,
  isOverseasClubLogoPath,
  mergeOverseasClubOverrides,
  OverseasClubLogoMap,
  OverseasClubOverrideMap,
  parseOverseasClubOverrides,
  resolveOverseasClubKey,
} from '../utils/customOverseasClubRegistry';
import { createZipBytes, decodeZipText, forEachZipEntry } from '../utils/zipArchive';
import { applyPreGameEditorStoreToNewCareerInPlace } from './editorEngine';
import { optimizeBattingLineup } from './lineupOptimizer';
import { reconcileAllTeamsLineupPositionsInPlace } from './lineupValidationEngine';
import {
  ensurePlayerOotpRatingsInPlace,
  reconcilePlayerOotpRatingsWithOvrPotInPlace,
} from './ootpRatingsEngine';
import {
  isUlsanWhalesOriginPlayer,
  isVirtualForeignPortraitUrl,
} from './playerPortraitEngine';
import { ensurePlayerPositionProficiencyInPlace } from './positionEngine';
import { emptyBatterStats, emptyPitcherStats } from './stats';

export interface RosterPatchTeamOverride {
  name?: string;
  shortName?: string;
  stadium?: string;
  primaryColor?: string;
  secondaryColor?: string;
  englishName?: string;
}

export interface RosterPatchPlayerEntry {
  /** 기존 선수 매칭용 ID (id / v18SourceId / permanentId / kboOfficialId) */
  id?: string;
  v18SourceId?: string;
  permanentId?: string;
  kboOfficialId?: string;
  /** 이름 변경 시 기존 선수 매칭용 원이름 */
  matchName?: string;
  /** 기존 등번호 매칭용 */
  matchUniformNumber?: number;
  teamId?: TeamId;
  name?: string;
  role?: PlayerRole;
  position?: Position;
  pitchRole?: Player['pitchRole'];
  rosterTier?: RosterTier;
  uniformNumber?: number;
  age?: number;
  birthDate?: string;
  ability?: number;
  potential?: number;
  annualSalary?: number;
  category?: PlayerCategory;
  nationality?: string;
  school?: string;
  handedness?: string;
  throws?: 'L' | 'R';
  bats?: 'L' | 'R' | 'S';
  militaryStatus?: Player['militaryStatus'];
  licensedPhotoUrl?: string;
  /** 기존 로스터에 없을 때 신규 선수로 생성할지 여부 (기본 true) */
  createIfMissing?: boolean;
}

export interface RosterPatchOverseasEntry {
  permanentId?: string;
  id?: string;
  matchName?: string;
  name?: string;
  birthDate?: string;
  birthYear?: number;
  role?: PlayerRole;
  position?: Position;
  ability?: number;
  potential?: number;
  league?: OverseasPlayerRecord['league'];
  clubName?: string;
  originalKboTeamId?: TeamId;
}

export interface RosterPatchCoachEntry {
  id?: string;
  teamId?: TeamId | 'FA';
  role?: CoachRole;
  /** 기존 가상 이름 또는 변경 전 이름 (이름 변경 매칭용) */
  matchName?: string;
  name: string;
  ability?: number;
  tacticalStyle?: CoachTacticalStyle;
}

export interface RosterPatchMeta {
  name: string;
  version: string;
  author?: string;
  description?: string;
  fileName?: string;
  installedAt: string;
  fileSizeBytes: number;
  teamOverrideCount: number;
  playerEntryCount: number;
  /** 해외파 한국인 선수 오버라이드 수 */
  overseasEntryCount?: number;
  coachEntryCount: number;
  logoCount: number;
  portraitCount: number;
  hasPreGameEditorPayload: boolean;
  disableVirtualBranding?: boolean;
  /** 단장 취임식 장면 이미지 수 (구 버전 패치에는 없음) */
  inaugurationImageCount?: number;
  /** 스타디움 이미지 수 (구 버전 패치에는 없음) */
  stadiumImageCount?: number;
  /** 트로피·골든글러브·올스타·업적·MVP·신인왕·리그 로고 커스텀 아이콘 수 */
  awardIconCount?: number;
  /** 새 게임 구단 선택 배너(CHOOSE YOUR CLUB) 커스텀 이미지 포함 여부 */
  hasClubSelectImage?: boolean;
  /** 영구결번 레전드 · 역대 공식 기록 아카이브 이름 패치 항목 수 */
  historyNameCount?: number;
  /** 이름·약자·색상을 바꾼 해외 구단 수 */
  overseasClubCount?: number;
  /** 해외 구단 로고 수 */
  overseasClubLogoCount?: number;
}

export interface RosterPatchPackage {
  schemaVersion: 1;
  meta: RosterPatchMeta;
  teams: Partial<Record<TeamId, RosterPatchTeamOverride>>;
  players: RosterPatchPlayerEntry[];
  /** 해외파 한국인 선수 패치 목록 (overseas.json / overseas.csv / patch.json.overseasPlayers) */
  overseasPlayers?: RosterPatchOverseasEntry[];
  coaches: RosterPatchCoachEntry[];
  clubLogos: CustomTeamLogoMap;
  /** key: playerId / permanentId / `${teamId}::${playerName}` / `name::${playerName}` / `path::...` -> Data URL */
  portraits: Record<string, string>;
  /** 대용량 프로필 패치용 바이너리 Blob 자산 맵 (canonicalKey -> Blob, 브라우저 환경에서 IndexedDB 별도 저장) */
  portraitBlobs?: Record<string, Blob>;
  /** 프로필 조회 별칭 맵 (aliasKey -> canonicalKey, 중복 이미지 저장 방지) */
  portraitAliases?: Record<string, string>;
  /** 단장 취임식 장면 이미지 (구단별 · 장면별 Data URL, 구 버전 패치에는 없음) */
  inaugurationImages?: CustomInaugurationImageMap;
  /** 스타디움 이미지 (구단별 · 슬롯별 Data URL, 구 버전 패치에는 없음) */
  stadiumImages?: CustomStadiumImageMap;
  /** 시상·배지·리그 공식 아이콘 (우승 트로피 · 골든글러브 · 올스타 · 업적 · MVP · 신인왕 · 리그 로고) */
  awardIcons?: CustomAwardIconMap;
  /** 새 게임 구단 선택 배너(CHOOSE YOUR CLUB) 커스텀 이미지 Data URL */
  clubSelectImage?: string;
  /** 영구결번·역대 기록 이름 치환 맵 (`기존 가상 이름 -> 패치 이름`) */
  historyNameMap?: Record<string, string>;
  /** 구단+등번호 기반 영구결번 선수명 오버라이드 (`${teamId}::${number}` -> 선수명) */
  retiredNumberNames?: Record<string, string>;
  /** 역대 공식 기록 아카이브 보유자 오버라이드 (정규화된 기록 라벨 -> 보유자 문자열) */
  recordHolderOverrides?: Record<string, string>;
  /** 해외 구단(MLB/APB · NPB/JPB) 이름·약자·색상 오버라이드 (구단 키 = 기본 영문명) */
  overseasClubs?: OverseasClubOverrideMap;
  /** 해외 구단 로고 (구단 키 -> Data URL) */
  overseasClubLogos?: OverseasClubLogoMap;
  brandingRules?: BrandingTextRule[];
  disableVirtualBranding?: boolean;
  preGameEditorStore?: Partial<PreGameEditorStore>;
}

export interface RosterPatchApplySummary {
  patchName: string;
  teamsUpdated: number;
  playersUpdated: number;
  playersCreated: number;
  overseasUpdated: number;
  coachesUpdated: number;
  logosUpdated: number;
  portraitsLinked: number;
  historyNamesUpdated?: number;
  touchedTeams: TeamId[];
}

const TEAM_ALIAS_MAP: Record<string, TeamId> = {
  lg: 'LG',
  'lg 트윈스': 'LG',
  'lg트윈스': 'LG',
  트윈스: 'LG',
  '서울 듀오스': 'LG',
  듀오스: 'LG',
  sd: 'LG',
  doosan: '두산',
  ob: '두산',
  두산: '두산',
  '두산 베어스': '두산',
  '두산베어스': '두산',
  베어스: '두산',
  '서울 그리즐리스': '두산',
  그리즐리스: '두산',
  sg: '두산',
  kiwoom: '키움',
  wo: '키움',
  키움: '키움',
  '키움 히어로즈': '키움',
  '키움히어로즈': '키움',
  히어로즈: '키움',
  '서울 가디언즈': '키움',
  가디언즈: '키움',
  gd: '키움',
  hanwha: '한화',
  hh: '한화',
  한화: '한화',
  '한화 이글스': '한화',
  '한화이글스': '한화',
  이글스: '한화',
  '대전 호크스': '한화',
  호크스: '한화',
  dh: '한화',
  ssg: 'SSG',
  sk: 'SSG',
  'ssg 랜더스': 'SSG',
  'ssg랜더스': 'SSG',
  랜더스: 'SSG',
  '인천 익스플로러스': 'SSG',
  익스플로러스: 'SSG',
  ie: 'SSG',
  samsung: '삼성',
  ss: '삼성',
  삼성: '삼성',
  '삼성 라이온즈': '삼성',
  '삼성라이온즈': '삼성',
  라이온즈: '삼성',
  '대구 레오스': '삼성',
  레오스: '삼성',
  dl: '삼성',
  nc: 'NC',
  'nc 다이노스': 'NC',
  'nc다이노스': 'NC',
  다이노스: 'NC',
  '창원 랩터스': 'NC',
  랩터스: 'NC',
  cr: 'NC',
  kt: 'KT',
  'kt 위즈': 'KT',
  'kt위즈': 'KT',
  'kt wiz': 'KT',
  위즈: 'KT',
  '수원 소서러스': 'KT',
  소서러스: 'KT',
  lotte: '롯데',
  lt: '롯데',
  롯데: '롯데',
  '롯데 자이언츠': '롯데',
  '롯데자이언츠': '롯데',
  자이언츠: '롯데',
  '부산 타이탄즈': '롯데',
  타이탄즈: '롯데',
  kia: 'KIA',
  ht: 'KIA',
  기아: 'KIA',
  'kia 타이거즈': 'KIA',
  'kia타이거즈': 'KIA',
  타이거즈: 'KIA',
  '광주 팬서스': 'KIA',
  팬서스: 'KIA',
  신생: '신생',
  expansion: '신생',
  신생구단: '신생',
};

const VALID_POSITIONS = new Set<Position>(['SP', 'RP', 'CL', 'C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF', 'DH']);
const PITCHER_POSITIONS = new Set<Position>(['SP', 'RP', 'CL']);
const VALID_ROSTER_TIERS = new Set<RosterTier>([
  '1군',
  '2군',
  '육성',
  'FA',
  '대기',
  '은퇴',
  '해외이적',
  '제외후보',
]);
const VALID_COACH_ROLES = new Set<CoachRole>([
  '감독',
  '수석코치',
  '투수코치',
  '타격코치',
  '수비코치',
  '주루코치',
  '배터리코치',
  'QC코치',
  '3루코치',
  '트레이닝코치',
]);

const SPECIAL_FUTURES_LOGO_ALIAS_MAP: Record<string, '상무' | '울산'> = {
  sm: '상무',
  상무: '상무',
  '상무 피닉스': '상무',
  상무피닉스: '상무',
  '상무 야구단': '상무',
  상무야구단: '상무',
  국군체육부대: '상무',
  sangmu: '상무',
  'sangmu phoenix': '상무',
  sangmuphoenix: '상무',
  ul: '울산',
  울산: '울산',
  '울산 웨일즈': '울산',
  울산웨일즈: '울산',
  웨일즈: '울산',
  ulsan: '울산',
  whales: '울산',
  'ulsan whales': '울산',
  ulsanwhales: '울산',
};

export function resolvePatchTeamId(raw: unknown): TeamId | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed in KBO_TEAMS) return trimmed as TeamId;
  const lower = trimmed.toLowerCase();
  return TEAM_ALIAS_MAP[lower] ?? null;
}

/** 구단 로고 파일명 매칭 (10개 구단 + 신생 + 퓨처스 상무/SM · 울산 웨일즈/UL 포함) */
export function resolvePatchLogoTeamKey(raw: unknown): FuturesTeamId | null {
  if (typeof raw !== 'string') return null;
  const normalized = raw.normalize('NFC').trim();
  if (!normalized) return null;
  const stripped = normalized.replace(/^(?:emblem|logo)[_\-\s]+/i, '').trim();
  const candidates = stripped && stripped !== normalized ? [normalized, stripped] : [normalized];
  for (const cand of candidates) {
    const tid = resolvePatchTeamId(cand);
    if (tid) return tid;
    const lower = cand.toLowerCase();
    if (SPECIAL_FUTURES_LOGO_ALIAS_MAP[lower]) {
      return SPECIAL_FUTURES_LOGO_ALIAS_MAP[lower];
    }
  }
  return null;
}

function normalizePosition(raw: unknown, role?: PlayerRole): Position | undefined {
  if (typeof raw !== 'string') return undefined;
  const upper = raw.trim().toUpperCase();
  if (VALID_POSITIONS.has(upper as Position)) return upper as Position;
  const koMap: Record<string, Position> = {
    선발: 'SP',
    선발투수: 'SP',
    중간: 'RP',
    불펜: 'RP',
    구원: 'RP',
    구원투수: 'RP',
    마무리: 'CL',
    투수: 'RP',
    포수: 'C',
    '1루수': '1B',
    '2루수': '2B',
    '3루수': '3B',
    유격수: 'SS',
    좌익수: 'LF',
    중견수: 'CF',
    우익수: 'RF',
    지명타자: 'DH',
    내야수: '2B',
    외야수: 'CF',
  };
  if (koMap[raw.trim()]) return koMap[raw.trim()];
  if (role === '투수') return 'RP';
  return undefined;
}

function normalizeRole(raw: unknown, pos?: Position): PlayerRole | undefined {
  if (typeof raw === 'string') {
    const t = raw.trim().toLowerCase();
    if (t === '투수' || t === 'pitcher' || t === 'p') return '투수';
    if (t === '타자' || t === '야수' || t === 'batter' || t === 'hitter' || t === 'b') return '타자';
  }
  if (pos) return PITCHER_POSITIONS.has(pos) ? '투수' : '타자';
  return undefined;
}

function toFiniteNumber(raw: unknown): number | undefined {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (typeof raw === 'string' && raw.trim() !== '') {
    const n = Number(raw.trim().replace(/,/g, ''));
    if (Number.isFinite(n)) return n;
  }
  return undefined;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function uint8ToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('base64');
  }
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function detectImageMime(filePath: string): string | null {
  const lower = filePath.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.svg')) return 'image/svg+xml';
  if (lower.endsWith('.gif')) return 'image/gif';
  return null;
}

function bytesToImageDataUrl(bytes: Uint8Array, mime: string): string {
  return `data:${mime};base64,${uint8ToBase64(bytes)}`;
}

/** PNG · JPEG · WebP 헤더에서 이미지 가로·세로 읽기 (실패 시 null) */
export function readImageSize(bytes: Uint8Array): { width: number; height: number } | null {
  try {
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const ascii = (o: number, n: number) => String.fromCharCode(...bytes.subarray(o, o + n));
    // PNG
    if (bytes.length >= 24 && bytes[0] === 0x89 && ascii(1, 3) === 'PNG') {
      return { width: dv.getUint32(16), height: dv.getUint32(20) };
    }
    // WebP
    if (bytes.length >= 30 && ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WEBP') {
      const fmt = ascii(12, 4);
      const u24 = (o: number) => bytes[o] | (bytes[o + 1] << 8) | (bytes[o + 2] << 16);
      if (fmt === 'VP8X') return { width: 1 + u24(24), height: 1 + u24(27) };
      if (fmt === 'VP8 ') return { width: dv.getUint16(26, true) & 0x3fff, height: dv.getUint16(28, true) & 0x3fff };
      if (fmt === 'VP8L') {
        const v = dv.getUint32(21, true);
        return { width: (v & 0x3fff) + 1, height: ((v >> 14) & 0x3fff) + 1 };
      }
      return null;
    }
    // JPEG
    if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
      let i = 2;
      while (i + 9 < bytes.length) {
        if (bytes[i] !== 0xff) return null;
        const marker = bytes[i + 1];
        const len = dv.getUint16(i + 2);
        if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
          return { width: dv.getUint16(i + 7), height: dv.getUint16(i + 5) };
        }
        i += 2 + len;
      }
    }
  } catch {
    // ignore
  }
  return null;
}

function toUnitPair(raw: unknown): [number, number] | undefined {
  if (!Array.isArray(raw) || raw.length !== 2) return undefined;
  const [x, y] = raw.map((v) => Number(v));
  if (!Number.isFinite(x) || !Number.isFinite(y)) return undefined;
  return [clamp(x, 0, 1), clamp(y, 0, 1)];
}

/** inauguration.json: { "lg": { "focus": { "welcome": [0.6, 0.5] }, "stamp": [0.3, 0.76] }, ... } */
function applyInaugurationSettingsJson(parsed: unknown, out: CustomInaugurationImageMap): void {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return;
  const root = parsed as Record<string, unknown>;
  const clubs = (root.clubs && typeof root.clubs === 'object' ? root.clubs : root) as Record<string, unknown>;
  for (const [key, val] of Object.entries(clubs)) {
    const tid = resolvePatchTeamId(key);
    if (!tid || !val || typeof val !== 'object') continue;
    const rec = val as Record<string, unknown>;
    const club = (out[tid] ??= { scenes: {} });
    const stamp = toUnitPair(rec.stamp);
    if (stamp) club.stamp = stamp;
    if (rec.focus && typeof rec.focus === 'object') {
      for (const [sceneRaw, pair] of Object.entries(rec.focus as Record<string, unknown>)) {
        const scene = (INAUGURATION_SCENE_KEYS as string[]).includes(sceneRaw)
          ? (sceneRaw as InaugurationSceneKey)
          : resolveInaugurationSceneKey(sceneRaw);
        const p = toUnitPair(pair);
        if (scene && p) (club.focus ??= {})[scene] = p;
      }
    }
  }
}

function parseCsvRows(csvText: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i += 1) {
    const ch = csvText[i];
    if (inQuotes) {
      if (ch === '"') {
        if (csvText[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r') {
      // ignore CR
    } else if (ch === '\n') {
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    if (row.some((cell) => cell.length > 0)) rows.push(row);
  }
  if (rows.length < 2) return [];

  const headers = rows[0].map((h) => h.trim());
  const out: Record<string, string>[] = [];
  for (let r = 1; r < rows.length; r += 1) {
    const obj: Record<string, string> = {};
    for (let c = 0; c < headers.length; c += 1) {
      if (headers[c]) obj[headers[c]] = rows[r][c] ?? '';
    }
    out.push(obj);
  }
  return out;
}

function normalizePlayerRecord(raw: Record<string, unknown>, fallbackTeamId?: TeamId): RosterPatchPlayerEntry | null {
  const teamId = resolvePatchTeamId(raw.teamId ?? raw.team ?? raw.club ?? raw['구단']) ?? fallbackTeamId;
  const pos = normalizePosition(raw.position ?? raw.pos ?? raw['포지션'], normalizeRole(raw.role ?? raw['역할']));
  const role = normalizeRole(raw.role ?? raw['역할'] ?? raw.playerRole, pos);
  const nameRaw = raw.name ?? raw.playerName ?? raw['이름'] ?? raw['선수명'];
  const name = typeof nameRaw === 'string' && nameRaw.trim() ? nameRaw.trim() : undefined;
  const matchNameRaw = raw.matchName ?? raw.originalName ?? raw['기존이름'];
  const matchName = typeof matchNameRaw === 'string' && matchNameRaw.trim() ? matchNameRaw.trim() : undefined;
  const idRaw = raw.id ?? raw.playerId ?? raw['아이디'];
  const id = typeof idRaw === 'string' && idRaw.trim() ? idRaw.trim() : undefined;
  const v18SourceId = typeof raw.v18SourceId === 'string' && raw.v18SourceId.trim() ? raw.v18SourceId.trim() : undefined;
  const permanentId = typeof raw.permanentId === 'string' && raw.permanentId.trim() ? raw.permanentId.trim() : undefined;
  const kboOfficialId =
    typeof (raw.kboOfficialId ?? raw.kbo_player_id) === 'string' && String(raw.kboOfficialId ?? raw.kbo_player_id).trim()
      ? String(raw.kboOfficialId ?? raw.kbo_player_id).trim()
      : undefined;

  if (!id && !v18SourceId && !permanentId && !kboOfficialId && !name && !matchName) {
    return null;
  }

  const tierRaw = raw.rosterTier ?? raw.tier ?? raw['소속'] ?? raw['군'];
  const rosterTier =
    typeof tierRaw === 'string' && VALID_ROSTER_TIERS.has(tierRaw.trim() as RosterTier)
      ? (tierRaw.trim() as RosterTier)
      : undefined;

  const catRaw = raw.category ?? raw['구분'];
  const category =
    catRaw === '국내' || catRaw === '외국인' || catRaw === '아시아쿼터' ? (catRaw as PlayerCategory) : undefined;

  const pitchRoleRaw = raw.pitchRole ?? raw['보직'];
  const pitchRole =
    pitchRoleRaw === '선발' ||
    pitchRoleRaw === '마무리' ||
    pitchRoleRaw === '필승조' ||
    pitchRoleRaw === '중간' ||
    pitchRoleRaw === '추격조'
      ? pitchRoleRaw
      : undefined;

  const photoRaw = raw.licensedPhotoUrl ?? raw.photo ?? raw.portrait;
  const licensedPhotoUrl = typeof photoRaw === 'string' && photoRaw.trim() ? photoRaw.trim() : undefined;

  return {
    id,
    v18SourceId,
    permanentId,
    kboOfficialId,
    matchName,
    matchUniformNumber: toFiniteNumber(raw.matchUniformNumber ?? raw['기존등번호']),
    teamId,
    name,
    role,
    position: pos,
    pitchRole,
    rosterTier,
    uniformNumber: toFiniteNumber(raw.uniformNumber ?? raw.number ?? raw['등번호']),
    age: toFiniteNumber(raw.age ?? raw['나이']),
    birthDate:
      typeof (raw.birthDate ?? raw.birth_date ?? raw['생년월일']) === 'string' &&
      String(raw.birthDate ?? raw.birth_date ?? raw['생년월일']).trim()
        ? String(raw.birthDate ?? raw.birth_date ?? raw['생년월일']).trim()
        : undefined,
    ability: toFiniteNumber(raw.ability ?? raw.ovr ?? raw.OVR ?? raw['능력치']),
    potential: toFiniteNumber(raw.potential ?? raw.pot ?? raw.POT ?? raw['잠재력']),
    annualSalary: toFiniteNumber(raw.annualSalary ?? raw.salary ?? raw['연봉']),
    category,
    nationality:
      typeof (raw.nationality ?? raw['국적']) === 'string' && String(raw.nationality ?? raw['국적']).trim()
        ? String(raw.nationality ?? raw['국적']).trim()
        : undefined,
    school:
      typeof (raw.school ?? raw['출신교']) === 'string' && String(raw.school ?? raw['출신교']).trim()
        ? String(raw.school ?? raw['출신교']).trim()
        : undefined,
    handedness:
      typeof (raw.handedness ?? raw['투타']) === 'string' && String(raw.handedness ?? raw['투타']).trim()
        ? String(raw.handedness ?? raw['투타']).trim()
        : undefined,
    throws:
      raw.throws === 'L' || raw.throws === 'R'
        ? raw.throws
        : raw.throwingHand === '좌투' || String(raw.handedness ?? '').includes('좌투')
          ? 'L'
          : raw.throwingHand === '우투' || String(raw.handedness ?? '').includes('우투')
            ? 'R'
            : undefined,
    bats:
      raw.bats === 'L' || raw.bats === 'R' || raw.bats === 'S'
        ? raw.bats
        : raw.battingHand === '양타' || String(raw.handedness ?? '').includes('양타')
          ? 'S'
          : raw.battingHand === '좌타' || String(raw.handedness ?? '').includes('좌타')
            ? 'L'
            : raw.battingHand === '우타' || String(raw.handedness ?? '').includes('우타')
              ? 'R'
              : undefined,
    militaryStatus: typeof raw.militaryStatus === 'string' ? (raw.militaryStatus as Player['militaryStatus']) : undefined,
    licensedPhotoUrl,
    createIfMissing: raw.createIfMissing === false ? false : true,
  };
}

const VALID_OVERSEAS_LEAGUES = new Set<OverseasPlayerRecord['league']>([
  'MLB',
  'AAA',
  'AA',
  'High-A',
  'Single-A',
  'Rookie',
  'NPB',
  'FA/방출',
]);

function normalizeOverseasRecord(raw: Record<string, unknown>): RosterPatchOverseasEntry | null {
  const permanentIdRaw = raw.permanentId ?? raw.id ?? raw.playerId ?? raw['아이디'];
  const permanentId =
    typeof permanentIdRaw === 'string' && permanentIdRaw.trim() ? permanentIdRaw.trim() : undefined;
  const idRaw = raw.id ?? raw.playerId;
  const id = typeof idRaw === 'string' && idRaw.trim() ? idRaw.trim() : undefined;
  const matchNameRaw = raw.matchName ?? raw.originalName ?? raw['기존이름'];
  const matchName =
    typeof matchNameRaw === 'string' && matchNameRaw.trim() ? matchNameRaw.trim() : undefined;
  const nameRaw = raw.name ?? raw.playerName ?? raw['이름'] ?? raw['선수명'];
  const name = typeof nameRaw === 'string' && nameRaw.trim() ? nameRaw.trim() : undefined;
  const birthDateRaw = raw.birthDate ?? raw.birth_date ?? raw['생년월일'];
  const birthDate =
    typeof birthDateRaw === 'string' && birthDateRaw.trim() ? birthDateRaw.trim() : undefined;
  const birthYear = toFiniteNumber(raw.birthYear ?? raw.birth_year ?? raw['출생연도']);

  if (!permanentId && !id && !matchName && !name && !birthDate) return null;

  const pos = normalizePosition(raw.position ?? raw.pos ?? raw['포지션'], normalizeRole(raw.role ?? raw['역할']));
  const role = normalizeRole(raw.role ?? raw['역할'] ?? raw.playerRole, pos);
  const leagueRaw = typeof raw.league === 'string' ? raw.league.trim() : '';
  const league = VALID_OVERSEAS_LEAGUES.has(leagueRaw as OverseasPlayerRecord['league'])
    ? (leagueRaw as OverseasPlayerRecord['league'])
    : undefined;
  const clubRaw = raw.clubName ?? raw.club ?? raw['소속팀'];
  const clubName = typeof clubRaw === 'string' && clubRaw.trim() ? clubRaw.trim() : undefined;
  const originalKboTeamId = resolvePatchTeamId(
    raw.originalKboTeamId ?? raw.kboTeamId ?? raw.teamId ?? raw['원소속팀']
  ) ?? undefined;

  return {
    permanentId,
    id,
    matchName,
    name,
    birthDate,
    birthYear,
    role,
    position: pos,
    ability: toFiniteNumber(raw.ability ?? raw.ovr ?? raw.OVR ?? raw['능력치']),
    potential: toFiniteNumber(raw.potential ?? raw.pot ?? raw.POT ?? raw['잠재력']),
    league,
    clubName,
    originalKboTeamId,
  };
}

function extractOverseasFromParsedJson(parsed: unknown): RosterPatchOverseasEntry[] {
  const out: RosterPatchOverseasEntry[] = [];
  if (Array.isArray(parsed)) {
    for (const item of parsed) {
      if (item && typeof item === 'object') {
        const rec = normalizeOverseasRecord(item as Record<string, unknown>);
        if (rec) out.push(rec);
      }
    }
    return out;
  }
  if (!parsed || typeof parsed !== 'object') return out;
  const obj = parsed as Record<string, unknown>;
  for (const key of ['overseasPlayers', 'overseas', 'players']) {
    const val = obj[key];
    if (Array.isArray(val)) {
      out.push(...extractOverseasFromParsedJson(val));
    }
  }
  if (out.length > 0) return out;
  for (const [k, v] of Object.entries(obj)) {
    if (!v || typeof v !== 'object' || Array.isArray(v)) continue;
    const raw = v as Record<string, unknown>;
    const isPermKey = /^kbo-ovr-/i.test(k.trim());
    const rec = normalizeOverseasRecord({
      ...(isPermKey ? { permanentId: k.trim() } : { matchName: k.trim() }),
      ...raw,
    });
    if (rec) out.push(rec);
  }
  return out;
}

function extractPlayersFromParsedJson(parsed: unknown): RosterPatchPlayerEntry[] {
  const out: RosterPatchPlayerEntry[] = [];
  if (Array.isArray(parsed)) {
    for (const item of parsed) {
      if (item && typeof item === 'object') {
        const rec = normalizePlayerRecord(item as Record<string, unknown>);
        if (rec) out.push(rec);
      }
    }
    return out;
  }
  if (!parsed || typeof parsed !== 'object') return out;
  const obj = parsed as Record<string, unknown>;

  let matchedArrayKey = false;
  for (const key of ['players', 'roster', 'rosters', 'foreign', 'foreignPlayers', 'foreigners']) {
    if (Array.isArray(obj[key])) {
      matchedArrayKey = true;
      out.push(...extractPlayersFromParsedJson(obj[key]));
    }
  }
  if (matchedArrayKey) return out;

  // 팀별 맵 형태 { LG: [...], 두산: [...] }
  for (const [key, val] of Object.entries(obj)) {
    const tid = resolvePatchTeamId(key);
    if (tid && Array.isArray(val)) {
      for (const item of val) {
        if (item && typeof item === 'object') {
          const rec = normalizePlayerRecord(item as Record<string, unknown>, tid);
          if (rec) out.push(rec);
        }
      }
    }
  }
  return out;
}

function parseTeamOverrideRecord(rec: Record<string, unknown>): RosterPatchTeamOverride {
  const pickStr = (...vals: unknown[]): string | undefined => {
    for (const val of vals) {
      if (typeof val === 'string' && val.trim()) return val.trim();
    }
    return undefined;
  };
  return {
    name: pickStr(rec.name, rec.teamName, rec.clubName, rec.fullName),
    shortName: pickStr(rec.shortName, rec.abbr, rec.nickName, rec.nickname, rec.short),
    stadium: pickStr(rec.stadium, rec.stadiumName, rec.homeStadium),
    primaryColor: pickStr(rec.primaryColor, rec.primary, rec.color),
    secondaryColor: pickStr(rec.secondaryColor, rec.secondary),
    englishName: pickStr(rec.englishName, rec.enName),
  };
}

function extractTeamsFromParsedJson(parsed: unknown): Partial<Record<TeamId, RosterPatchTeamOverride>> {
  const out: Partial<Record<TeamId, RosterPatchTeamOverride>> = {};
  if (!parsed || typeof parsed !== 'object') return out;
  const root = parsed as Record<string, unknown>;
  const source: unknown = Array.isArray(parsed)
    ? parsed
    : Array.isArray(root.teams)
      ? root.teams
      : Array.isArray(root.clubs)
        ? root.clubs
        : root.teams && typeof root.teams === 'object'
          ? root.teams
          : root.clubs && typeof root.clubs === 'object'
            ? root.clubs
            : root;

  if (Array.isArray(source)) {
    for (const item of source) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      const tid = resolvePatchTeamId(rec.teamId ?? rec.id ?? rec.team ?? rec.code ?? rec.clubId);
      if (!tid) continue;
      const entry = parseTeamOverrideRecord(rec);
      if (Object.values(entry).some((val) => val !== undefined)) {
        out[tid] = entry;
      }
    }
    return out;
  }

  for (const [k, v] of Object.entries(source as Record<string, unknown>)) {
    const tid = resolvePatchTeamId(k);
    if (!tid || !v || typeof v !== 'object') continue;
    const entry = parseTeamOverrideRecord(v as Record<string, unknown>);
    if (Object.values(entry).some((val) => val !== undefined)) {
      out[tid] = entry;
    }
  }
  return out;
}

const COACH_ROLE_ALIAS_MAP: Record<string, CoachRole> = {
  감독: '감독',
  '1군 감독': '감독',
  '1군감독': '감독',
  수장: '감독',
  사령탑: '감독',
  manager: '감독',
  mgr: '감독',
  headcoach: '감독',
  'head coach': '감독',
  head_coach: '감독',
  수석코치: '수석코치',
  수석: '수석코치',
  벤치코치: '수석코치',
  bench: '수석코치',
  'bench coach': '수석코치',
  bench_coach: '수석코치',
  투수코치: '투수코치',
  투수: '투수코치',
  pitching: '투수코치',
  'pitching coach': '투수코치',
  pitching_coach: '투수코치',
  타격코치: '타격코치',
  타격: '타격코치',
  batting: '타격코치',
  hitting: '타격코치',
  'batting coach': '타격코치',
  'hitting coach': '타격코치',
  배터리코치: '배터리코치',
  배터리: '배터리코치',
  포수코치: '배터리코치',
  battery: '배터리코치',
  'battery coach': '배터리코치',
  수비코치: '수비코치',
  수비: '수비코치',
  내야수비코치: '수비코치',
  외야수비코치: '수비코치',
  defense: '수비코치',
  fielding: '수비코치',
  'defense coach': '수비코치',
  'fielding coach': '수비코치',
  qc코치: 'QC코치',
  qc: 'QC코치',
  퀄리티컨트롤: 'QC코치',
  'quality control': 'QC코치',
  '3루코치': '3루코치',
  '3루': '3루코치',
  '3루 주루코치': '3루코치',
  작전코치: '3루코치',
  '3b': '3루코치',
  'third base': '3루코치',
  주루코치: '주루코치',
  '1루코치': '주루코치',
  '1루': '주루코치',
  주루: '주루코치',
  '1b': '주루코치',
  'first base': '주루코치',
  baserunning: '주루코치',
  트레이닝코치: '트레이닝코치',
  트레이닝: '트레이닝코치',
  컨디셔닝코치: '트레이닝코치',
  training: '트레이닝코치',
  conditioning: '트레이닝코치',
};

function resolvePatchCoachRole(raw: unknown): CoachRole | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.normalize('NFC').trim();
  if (!trimmed) return undefined;
  if (VALID_COACH_ROLES.has(trimmed as CoachRole)) return trimmed as CoachRole;
  const lower = trimmed.toLowerCase();
  if (COACH_ROLE_ALIAS_MAP[lower]) return COACH_ROLE_ALIAS_MAP[lower];
  const compact = lower.replace(/[\s_-]+/g, '');
  if (COACH_ROLE_ALIAS_MAP[compact]) return COACH_ROLE_ALIAS_MAP[compact];
  return undefined;
}

function resolvePatchCoachTeamId(raw: unknown): TeamId | 'FA' | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.normalize('NFC').trim();
  if (!trimmed) return undefined;
  const lower = trimmed.toLowerCase();
  if (lower === 'fa' || lower === 'free' || lower === 'free_agent' || lower === '자유계약' || lower === '무소속') {
    return 'FA';
  }
  return resolvePatchTeamId(trimmed) ?? undefined;
}

function normalizeCoachRecord(
  rec: Record<string, unknown>,
  fallbackTeamId?: TeamId | 'FA',
  fallbackRole?: CoachRole
): RosterPatchCoachEntry | null {
  const pickStr = (...vals: unknown[]): string | undefined => {
    for (const v of vals) {
      if (typeof v === 'string' && v.trim()) return v.normalize('NFC').trim();
    }
    return undefined;
  };
  const name = pickStr(rec.name, rec.newName, rec.to, rec.coachName, rec.managerName, rec['이름'], rec['성명'], rec['감독명']);
  if (!name) return null;
  const id = pickStr(rec.id, rec.coachId);
  const matchName = pickStr(rec.matchName, rec.oldName, rec.from, rec.previousName, rec.originalName, rec['기존이름'], rec['원래이름']);
  const teamId = resolvePatchCoachTeamId(rec.teamId ?? rec.team ?? rec.club ?? rec.clubId ?? rec['구단'] ?? rec['팀']) ?? fallbackTeamId;
  const role = resolvePatchCoachRole(rec.role ?? rec.position ?? rec.title ?? rec['보직'] ?? rec['직책']) ?? fallbackRole;
  // 최소한 (teamId + role) 또는 id 또는 matchName 중 하나는 있어야 대상을 식별 가능
  if (!(teamId && role) && !id && !matchName) return null;
  const styleRaw = pickStr(rec.tacticalStyle, rec.style);
  return {
    ...(id ? { id } : {}),
    ...(teamId ? { teamId } : {}),
    ...(role ? { role } : {}),
    ...(matchName ? { matchName } : {}),
    name,
    ability: toFiniteNumber(rec.ability ?? rec.ovr ?? rec['능력치']),
    tacticalStyle: styleRaw ? (styleRaw as CoachTacticalStyle) : undefined,
  };
}

function extractCoachesFromParsedJson(parsed: unknown, defaultRole?: CoachRole): RosterPatchCoachEntry[] {
  const out: RosterPatchCoachEntry[] = [];
  if (!parsed) return out;

  if (Array.isArray(parsed)) {
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const rec = normalizeCoachRecord(item as Record<string, unknown>, undefined, defaultRole);
      if (rec) out.push(rec);
    }
    return out;
  }

  if (typeof parsed !== 'object') return out;
  const obj = parsed as Record<string, unknown>;

  let matchedWrapper = false;
  const wrapperSpecs: { key: string; fallbackTeam?: TeamId | 'FA'; fallbackRole?: CoachRole }[] = [
    { key: 'coaches', fallbackRole: defaultRole },
    { key: 'staff', fallbackRole: defaultRole },
    { key: 'coachingStaff', fallbackRole: defaultRole },
    { key: 'teamCoaches', fallbackRole: defaultRole },
    { key: 'managers', fallbackRole: '감독' },
    { key: 'faCoaches', fallbackTeam: 'FA', fallbackRole: defaultRole },
    { key: 'fa_coaches', fallbackTeam: 'FA', fallbackRole: defaultRole },
  ];
  for (const spec of wrapperSpecs) {
    const val = obj[spec.key];
    if (val === undefined || val === null) continue;
    matchedWrapper = true;
    if (Array.isArray(val)) {
      for (const item of val) {
        if (!item || typeof item !== 'object') continue;
        const rec = normalizeCoachRecord(item as Record<string, unknown>, spec.fallbackTeam, spec.fallbackRole);
        if (rec) out.push(rec);
      }
    } else if (typeof val === 'object') {
      out.push(...extractCoachesFromParsedJson(val, spec.fallbackRole));
    }
  }
  if (matchedWrapper) return out;

  // 팀별 맵 형태:
  //   1) { LG: [ { role, name, ... } ], FA: [ ... ] }
  //   2) { LG: "염경엽", 한화: "김경문" } (구단 -> 감독명 단축형)
  //   3) { LG: { 감독: "염경엽", 수석코치: "김정준" } } 또는 { LG: { manager: "염경엽" } }
  //   4) 이름 치환 맵 { "염경열": "염경엽", "류지환": "류지현" }
  for (const [k, v] of Object.entries(obj)) {
    const teamId = resolvePatchCoachTeamId(k);
    if (teamId) {
      if (typeof v === 'string' && v.trim()) {
        out.push({ teamId, role: defaultRole ?? '감독', name: v.normalize('NFC').trim() });
        continue;
      }
      if (Array.isArray(v)) {
        for (const item of v) {
          if (!item || typeof item !== 'object') continue;
          const rec = normalizeCoachRecord(item as Record<string, unknown>, teamId, defaultRole);
          if (rec) out.push(rec);
        }
        continue;
      }
      if (v && typeof v === 'object') {
        for (const [rk, rv] of Object.entries(v as Record<string, unknown>)) {
          const role = resolvePatchCoachRole(rk);
          if (!role) continue;
          if (typeof rv === 'string' && rv.trim()) {
            out.push({ teamId, role, name: rv.normalize('NFC').trim() });
          } else if (rv && typeof rv === 'object') {
            const rec = normalizeCoachRecord(rv as Record<string, unknown>, teamId, role);
            if (rec) out.push(rec);
          }
        }
        continue;
      }
    } else if (
      typeof v === 'string' &&
      v.trim() &&
      k.trim() &&
      !/^(name|version|author|description|updatedat|exportedat|schemaversion)$/i.test(k.trim())
    ) {
      // { "염경열": "염경엽" } 같은 기존 이름 -> 새 이름 치환 맵 지원
      out.push({
        matchName: k.normalize('NFC').trim(),
        name: v.normalize('NFC').trim(),
        ...(defaultRole ? { role: defaultRole } : {}),
      });
    }
  }
  return out;
}

/** teams.json 내 구단 항목에 manager / headCoach / 감독 필드가 함께 들어 있으면 감독 패치로 추출 */
function extractManagersFromTeamsJson(parsed: unknown): RosterPatchCoachEntry[] {
  const out: RosterPatchCoachEntry[] = [];
  if (!parsed || typeof parsed !== 'object') return out;
  const root = parsed as Record<string, unknown>;
  const source: unknown = Array.isArray(parsed)
    ? parsed
    : Array.isArray(root.teams)
      ? root.teams
      : Array.isArray(root.clubs)
        ? root.clubs
        : root.teams && typeof root.teams === 'object'
          ? root.teams
          : root.clubs && typeof root.clubs === 'object'
            ? root.clubs
            : root;

  const extractFromObj = (tid: TeamId, rec: Record<string, unknown>) => {
    const rawMgr = rec.manager ?? rec.managerName ?? rec.headCoach ?? rec['감독'] ?? rec['감독명'];
    if (typeof rawMgr === 'string' && rawMgr.trim()) {
      out.push({ teamId: tid, role: '감독', name: rawMgr.normalize('NFC').trim() });
    } else if (rawMgr && typeof rawMgr === 'object') {
      const normalized = normalizeCoachRecord(rawMgr as Record<string, unknown>, tid, '감독');
      if (normalized) out.push(normalized);
    }
  };

  if (Array.isArray(source)) {
    for (const item of source) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      const tid = resolvePatchTeamId(rec.teamId ?? rec.id ?? rec.team ?? rec.code ?? rec.clubId);
      if (tid) extractFromObj(tid, rec);
    }
    return out;
  }

  for (const [k, v] of Object.entries(source as Record<string, unknown>)) {
    const tid = resolvePatchTeamId(k);
    if (tid && v && typeof v === 'object') {
      extractFromObj(tid, v as Record<string, unknown>);
    }
  }
  return out;
}

function isBrowserBlobRuntime(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof document !== 'undefined' &&
    typeof Blob !== 'undefined' &&
    typeof URL !== 'undefined' &&
    typeof URL.createObjectURL === 'function'
  );
}

function extractPortraitRelPathWithCase(entryPath: string, rawPath: string): string | null {
  for (const candidate of [entryPath, rawPath]) {
    const cleaned = candidate.normalize('NFC').replace(/\\/g, '/').replace(/^\/+/, '');
    const mStandard = /(?:^|\/)(?:public_)?portraits\/(.+)$/i.exec(cleaned);
    if (mStandard?.[1]) return mStandard[1];
    const mKo = /(?:^|\/)(?:프로필|선수사진|선수프로필)[^/]*\/(.+)$/i.exec(cleaned);
    if (mKo?.[1]) return mKo[1];
    if (/^(?:kbo|ulsan|virtual|virtual-team)\/.+/i.test(cleaned)) {
      return cleaned;
    }
  }
  return null;
}

const OFFICIAL_RECORD_BY_NORM_LABEL = new Map(
  KBO_OFFICIAL_ALL_TIME_RECORDS_2026.map((r) => [normalizeArchiveRecordLabelKey(r.label), r])
);

const HISTORICAL_LEGEND_BY_TEAM_NUM = new Map<string, string>(
  REAL_KBO_HISTORICAL_LEGENDS.filter((l) => l.uniformNumber !== undefined).map((l) => [
    buildRetiredNumberOverrideKey(l.teamId, l.uniformNumber!),
    l.playerName,
  ])
);

function extractLeadingHolderName(holder: string): string {
  const idx = holder.indexOf('(');
  return (idx >= 0 ? holder.slice(0, idx) : holder).normalize('NFC').trim();
}

function recordHistoryNamePair(
  outNameMap: Record<string, string>,
  fromRaw: unknown,
  toRaw: unknown
): void {
  if (typeof fromRaw !== 'string' || typeof toRaw !== 'string') return;
  const from = fromRaw.normalize('NFC').trim();
  const to = toRaw.normalize('NFC').trim();
  if (from && to && from !== to) {
    outNameMap[from] = to;
  }
}

function recordRetiredLegendOverride(
  teamRaw: unknown,
  numRaw: unknown,
  newNameRaw: unknown,
  matchNameRaw: unknown,
  outNameMap: Record<string, string>,
  outRetired: Record<string, string>
): boolean {
  const tid = resolvePatchTeamId(teamRaw);
  const num =
    typeof numRaw === 'number'
      ? numRaw
      : typeof numRaw === 'string' && numRaw.trim() !== ''
        ? Number(numRaw.replace(/[^0-9-]/g, ''))
        : NaN;
  const newName = typeof newNameRaw === 'string' ? newNameRaw.normalize('NFC').trim() : '';
  if (!tid || !Number.isFinite(num) || !newName) return false;

  const key = buildRetiredNumberOverrideKey(tid, num);
  outRetired[key] = newName;
  if (typeof matchNameRaw === 'string' && matchNameRaw.trim()) {
    recordHistoryNamePair(outNameMap, matchNameRaw, newName);
  }
  const canonicalLegendName = HISTORICAL_LEGEND_BY_TEAM_NUM.get(key);
  if (canonicalLegendName && canonicalLegendName !== newName) {
    outNameMap[canonicalLegendName] = newName;
  }
  return true;
}

function recordArchiveOverride(
  labelRaw: unknown,
  holderRaw: unknown,
  nameRaw: unknown,
  matchNameRaw: unknown,
  outNameMap: Record<string, string>,
  outRecords: Record<string, string>
): boolean {
  if (typeof labelRaw !== 'string' || !labelRaw.trim()) return false;
  const normLabel = normalizeArchiveRecordLabelKey(labelRaw);
  if (!normLabel) return false;
  const canonical = OFFICIAL_RECORD_BY_NORM_LABEL.get(normLabel);
  const holderStr = typeof holderRaw === 'string' ? holderRaw.normalize('NFC').trim() : '';
  const nameStr = typeof nameRaw === 'string' ? nameRaw.normalize('NFC').trim() : '';

  if (holderStr) {
    if (!holderStr.includes('(') && canonical && canonical.holder.includes('(')) {
      const canonicalLead = extractLeadingHolderName(canonical.holder);
      if (canonicalLead && canonicalLead !== holderStr) {
        outNameMap[canonicalLead] = holderStr;
        outRecords[normLabel] = canonical.holder.replace(canonicalLead, holderStr);
      } else {
        outRecords[normLabel] = holderStr;
      }
    } else {
      outRecords[normLabel] = holderStr;
      if (canonical) {
        const canonicalLead = extractLeadingHolderName(canonical.holder);
        const nextLead = extractLeadingHolderName(holderStr);
        if (canonicalLead && nextLead && canonicalLead !== nextLead) {
          outNameMap[canonicalLead] = nextLead;
        }
      }
    }
    if (typeof matchNameRaw === 'string' && matchNameRaw.trim()) {
      recordHistoryNamePair(outNameMap, matchNameRaw, extractLeadingHolderName(holderStr));
    }
    return true;
  }

  if (nameStr) {
    if (typeof matchNameRaw === 'string' && matchNameRaw.trim()) {
      recordHistoryNamePair(outNameMap, matchNameRaw, nameStr);
    }
    if (canonical) {
      const canonicalLead = extractLeadingHolderName(canonical.holder);
      if (canonicalLead && canonicalLead !== nameStr) {
        outNameMap[canonicalLead] = nameStr;
      }
      outRecords[normLabel] = canonicalLead
        ? canonical.holder.replace(canonicalLead, nameStr)
        : nameStr;
    } else {
      outRecords[normLabel] = nameStr;
    }
    return true;
  }

  return false;
}

function ingestHistoryEntryObject(
  rec: Record<string, unknown>,
  outNameMap: Record<string, string>,
  outRetired: Record<string, string>,
  outRecords: Record<string, string>
): void {
  const label = rec.label ?? rec.record ?? rec.recordLabel ?? rec.title ?? rec.category ?? rec.부문 ?? rec.기록;
  const holder = rec.holder ?? rec.holderName ?? rec.보유자 ?? rec.기록보유자;
  const team = rec.teamId ?? rec.team ?? rec.club ?? rec.clubId ?? rec.구단;
  const num = rec.number ?? rec.uniformNumber ?? rec.jerseyNumber ?? rec.no ?? rec.등번호 ?? rec.결번;
  const matchName =
    rec.matchName ??
    rec.oldName ??
    rec.from ??
    rec.virtualName ??
    rec.before ??
    rec.기존이름 ??
    rec.가상이름;
  const newName =
    rec.name ??
    rec.playerName ??
    rec.newName ??
    rec.to ??
    rec.realName ??
    rec.after ??
    rec.선수명 ??
    rec.이름 ??
    rec.실명;

  if (label !== undefined && (holder !== undefined || newName !== undefined)) {
    recordArchiveOverride(label, holder, newName, matchName, outNameMap, outRecords);
    return;
  }

  if (team !== undefined && num !== undefined && newName !== undefined) {
    recordRetiredLegendOverride(team, num, newName, matchName, outNameMap, outRetired);
    return;
  }

  if (matchName !== undefined && newName !== undefined) {
    recordHistoryNamePair(outNameMap, matchName, newName);
  }
}

function ingestHistoryNamePayload(
  raw: unknown,
  outNameMap: Record<string, string>,
  outRetired: Record<string, string>,
  outRecords: Record<string, string>
): void {
  if (!raw || typeof raw !== 'object') return;
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (item && typeof item === 'object' && !Array.isArray(item)) {
        ingestHistoryEntryObject(item as Record<string, unknown>, outNameMap, outRetired, outRecords);
      }
    }
    return;
  }

  const obj = raw as Record<string, unknown>;
  const nestedKeys = [
    'legends',
    'retiredNumbers',
    'retired_numbers',
    'retired',
    'hallOfFame',
    'hall_of_fame',
    'hof',
    'records',
    'clubRecords',
    'club_records',
    'archive',
    'archiveRecords',
    'officialRecords',
    'historyNames',
    'historyNameMap',
    'nameMap',
    'names',
    'aliases',
    '영구결번',
    '역대기록',
    '레전드',
  ];
  let handledNested = false;
  for (const k of nestedKeys) {
    if (obj[k] !== undefined) {
      handledNested = true;
      ingestHistoryNamePayload(obj[k], outNameMap, outRetired, outRecords);
    }
  }
  if (handledNested) return;

  // 단일 객체 엔트리 형태({ teamId, number, name } / { label, holder } / { from, to }) 체크
  if (
    ('label' in obj || 'record' in obj || 'from' in obj || 'matchName' in obj) &&
    ('holder' in obj || 'name' in obj || 'playerName' in obj || 'to' in obj)
  ) {
    ingestHistoryEntryObject(obj, outNameMap, outRetired, outRecords);
    return;
  }
  if (('teamId' in obj || 'team' in obj) && ('number' in obj || 'uniformNumber' in obj)) {
    ingestHistoryEntryObject(obj, outNameMap, outRetired, outRecords);
    return;
  }

  // 일반 사전 매핑 형태: { "이승열": "이승엽", "삼성::36": "이승엽", "KBO 통산 최다 홈런": "최정 (SSG · 현역)" }
  for (const [k, v] of Object.entries(obj)) {
    if (typeof v === 'string') {
      const trimmedKey = k.normalize('NFC').trim();
      const trimmedVal = v.normalize('NFC').trim();
      if (!trimmedKey || !trimmedVal) continue;

      const teamNumMatch = /^([^:]+)::(-?\d+)$/.exec(trimmedKey);
      if (teamNumMatch) {
        if (recordRetiredLegendOverride(teamNumMatch[1], Number(teamNumMatch[2]), trimmedVal, undefined, outNameMap, outRetired)) {
          continue;
        }
      }

      const normLabel = normalizeArchiveRecordLabelKey(trimmedKey);
      if (OFFICIAL_RECORD_BY_NORM_LABEL.has(normLabel)) {
        recordArchiveOverride(trimmedKey, trimmedVal, undefined, undefined, outNameMap, outRecords);
        continue;
      }

      recordHistoryNamePair(outNameMap, trimmedKey, trimmedVal);
    } else if (v && typeof v === 'object' && !Array.isArray(v)) {
      const sub = v as Record<string, unknown>;
      const tid = resolvePatchTeamId(k);
      if (tid) {
        // { "삼성": { "36": "이승엽", "10": "양준혁" } } 형태 지원
        for (const [subKey, subVal] of Object.entries(sub)) {
          if (typeof subVal === 'string') {
            recordRetiredLegendOverride(tid, subKey, subVal, undefined, outNameMap, outRetired);
          } else if (subVal && typeof subVal === 'object') {
            const subObj = subVal as Record<string, unknown>;
            ingestHistoryEntryObject({ teamId: tid, number: subKey, ...subObj }, outNameMap, outRetired, outRecords);
          }
        }
      } else {
        ingestHistoryEntryObject({ label: k, matchName: k, ...sub }, outNameMap, outRetired, outRecords);
      }
    }
  }
}

function countHistoryPatchEntries(
  nameMap?: Record<string, string>,
  retiredNumberNames?: Record<string, string>,
  recordHolderOverrides?: Record<string, string>
): number {
  return (
    Object.keys(nameMap ?? {}).length +
    Object.keys(retiredNumberNames ?? {}).length +
    Object.keys(recordHolderOverrides ?? {}).length
  );
}

/**
 * 활성 로스터 패치에서 영구결번·역대 공식 기록 아카이브에 즉시 반영할 이름 치환 맵을 추출합니다.
 * - 명시적 legends.json/records.json 뿐 아니라 players/overseas/coaches의 matchName->name 및 brandingRules도 자동 연동
 */
export function extractPatchHistoryNames(
  patch: RosterPatchPackage | null
): CustomHistoryNamesPayload | null {
  if (!patch) return null;
  const nameMap: Record<string, string> = {};

  for (const rule of patch.brandingRules ?? []) {
    recordHistoryNamePair(nameMap, rule.from, rule.to);
  }
  for (const p of patch.players ?? []) {
    if (p.matchName && p.name) recordHistoryNamePair(nameMap, p.matchName, p.name);
  }
  for (const ov of patch.overseasPlayers ?? []) {
    if (ov.matchName && ov.name) recordHistoryNamePair(nameMap, ov.matchName, ov.name);
  }
  for (const c of patch.coaches ?? []) {
    if (c.matchName && c.name) recordHistoryNamePair(nameMap, c.matchName, c.name);
  }
  for (const [k, v] of Object.entries(patch.historyNameMap ?? {})) {
    recordHistoryNamePair(nameMap, k, v);
  }

  const retiredNumberNames: Record<string, string> = { ...(patch.retiredNumberNames ?? {}) };
  for (const [key, newName] of Object.entries(retiredNumberNames)) {
    const canonicalName = HISTORICAL_LEGEND_BY_TEAM_NUM.get(key);
    if (canonicalName && newName && canonicalName !== newName && !nameMap[canonicalName]) {
      nameMap[canonicalName] = newName;
    }
  }

  const recordHolderOverrides: Record<string, string> = {
    ...(patch.recordHolderOverrides ?? {}),
  };

  if (countHistoryPatchEntries(nameMap, retiredNumberNames, recordHolderOverrides) === 0) {
    return null;
  }
  return { nameMap, retiredNumberNames, recordHolderOverrides };
}

export interface ParseRosterPatchZipOptions {
  onProgress?: (done: number, total: number) => void;
}

/**
 * 사용자가 업로드한 .zip 파일에서 로스터 패치 패키지를 파싱합니다.
 */
export async function parseRosterPatchZip(
  buffer: ArrayBuffer | Uint8Array,
  fileName = 'roster_patch.zip',
  options?: ParseRosterPatchZipOptions
): Promise<RosterPatchPackage> {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);

  let name = fileName.replace(/\.zip$/i, '').trim() || '커스텀 로스터 패치';
  let version = '1.0.0';
  let author: string | undefined;
  let description: string | undefined;
  let disableVirtualBranding: boolean | undefined;
  let brandingRules: BrandingTextRule[] | undefined;

  const teams: Partial<Record<TeamId, RosterPatchTeamOverride>> = {};
  const players: RosterPatchPlayerEntry[] = [];
  const overseasPlayers: RosterPatchOverseasEntry[] = [];
  const coaches: RosterPatchCoachEntry[] = [];
  const clubLogos: CustomTeamLogoMap = {};
  const portraits: Record<string, string> = {};
  const portraitBlobs: Record<string, Blob> = {};
  const portraitAliases: Record<string, string> = {};
  const uniquePortraitKeys = new Set<string>();
  const inaugurationImages: CustomInaugurationImageMap = {};
  const stadiumImages: CustomStadiumImageMap = {};
  const awardIcons: CustomAwardIconMap = {};
  let clubSelectImage: string | undefined;
  const historyNameMap: Record<string, string> = {};
  const retiredNumberNames: Record<string, string> = {};
  const recordHolderOverrides: Record<string, string> = {};
  let overseasClubs: OverseasClubOverrideMap = {};
  const overseasClubLogos: OverseasClubLogoMap = {};
  let preGameEditorStore: Partial<PreGameEditorStore> | undefined;
  const useBlobPortraits = isBrowserBlobRuntime();

  const totalEntries = await forEachZipEntry(
    bytes,
    (entry) => {
      const lowerPath = entry.path.toLowerCase();
      const baseName = lowerPath.split('/').pop() ?? '';

      // 0) 이미지 에셋: 단장 취임식 장면 ({inauguration|취임식…}/{구단}/01_welcome.webp … 06_gm_office.webp)
      // (취임식 폴더만 압축하면 최상위 폴더가 자동 제거되므로 원본 경로 rawPath 기준으로도 확인)
      if (isInaugurationAssetPath(entry.path) || isInaugurationAssetPath(entry.rawPath)) {
        const mime = detectImageMime(entry.path);
        if (mime && mime !== 'image/svg+xml') {
          const parts = entry.path.split('/');
          const tid = resolvePatchTeamId(parts[parts.length - 2] ?? '');
          const scene = resolveInaugurationSceneKey(parts[parts.length - 1].replace(/\.[^.]+$/, ''));
          if (tid && tid !== '신생' && scene) {
            const club = (inaugurationImages[tid] ??= { scenes: {} });
            club.scenes[scene] = bytesToImageDataUrl(entry.data, mime);
            const size = readImageSize(entry.data);
            if (size && size.width > 0 && size.height > 0 && club.aspect === undefined) {
              club.aspect = size.width / size.height;
            }
          }
          return;
        }
        if (baseName !== 'inauguration.json') return;
      }
      if (baseName === 'inauguration.json') {
        try {
          applyInaugurationSettingsJson(JSON.parse(decodeZipText(entry.data)), inaugurationImages);
        } catch {
          throw new Error(`ZIP 내부 JSON 파일(${entry.path}) 파싱에 실패했습니다. JSON 문법을 확인해 주세요.`);
        }
        return;
      }

      // 0-b) 이미지 에셋: 스타디움 이미지
      //   - stadiums/{구단}/{existing|new-1|new-2|new-3|base-1..3}.{jpg|png|webp}
      //   - stadiums/{구단}.{jpg|png|webp} (구단당 1장 단축형 -> existing 슬롯)
      if (isStadiumAssetPath(entry.path) || isStadiumAssetPath(entry.rawPath)) {
        const mime = detectImageMime(entry.path);
        if (mime && mime !== 'image/svg+xml') {
          const parts = entry.path.split('/');
          const fileStem = (parts[parts.length - 1] ?? '').replace(/\.[^.]+$/, '');
          const parentName = parts.length >= 2 ? parts[parts.length - 2] : '';
          const folderTeam = resolvePatchTeamId(parentName);
          if (folderTeam) {
            const slot = resolveStadiumImageSlot(fileStem);
            if (slot) {
              const club = (stadiumImages[folderTeam] ??= {});
              club[slot] = bytesToImageDataUrl(entry.data, mime);
            }
          } else {
            const fileTeam = resolvePatchTeamId(fileStem);
            if (fileTeam) {
              const club = (stadiumImages[fileTeam] ??= {});
              club.existing = bytesToImageDataUrl(entry.data, mime);
            }
          }
          return;
        }
      }

      // 0-c) 이미지 에셋: 해외 구단 로고 (logos/overseas/*, logos/mlb/*, logos/npb/*, overseas_logos/*)
      if (isOverseasClubLogoPath(entry.path) || isOverseasClubLogoPath(entry.rawPath)) {
        const mime = detectImageMime(entry.path);
        const key = resolveOverseasClubKey((entry.path.split('/').pop() ?? '').replace(/\.[^.]+$/, ''));
        if (mime && key) overseasClubLogos[key] = bytesToImageDataUrl(entry.data, mime);
        if (mime) return;
      }

      // 0-d) 해외 구단 이름·약자·색상 (overseas_clubs.json / .csv)
      if (isOverseasClubDataFile(baseName)) {
        const text = decodeZipText(entry.data);
        let source: unknown;
        try {
          source = baseName.endsWith('.csv') ? parseCsvRows(text) : JSON.parse(text);
        } catch {
          throw new Error(`ZIP 내부 JSON 파일(${entry.path}) 파싱에 실패했습니다. JSON 문법을 확인해 주세요.`);
        }
        overseasClubs = mergeOverseasClubOverrides(overseasClubs, parseOverseasClubOverrides(source));
        return;
      }

      // 1) 이미지 에셋: 구단 로고 (logos/*.png|svg|webp|jpg — 상무 SM · 울산 UL 및 logos/ 내 시상 아이콘 포함)
      if (lowerPath.startsWith('logos/') || lowerPath.includes('/logos/')) {
        const mime = detectImageMime(entry.path);
        if (!mime) return;
        const stem = entry.path
          .split('/')
          .pop()!
          .replace(/\.[^.]+$/, '');
        const tid = resolvePatchLogoTeamKey(stem);
        if (tid) {
          const isHdLogo = lowerPath.includes('/logos/hd/') || lowerPath.startsWith('logos/hd/');
          if (isHdLogo || !clubLogos[tid]) {
            clubLogos[tid] = bytesToImageDataUrl(entry.data, mime);
          }
          return;
        }
        const awardKey = resolveAwardIconKey(stem);
        if (awardKey) {
          awardIcons[awardKey] = bytesToImageDataUrl(entry.data, mime);
        }
        return;
      }

      // 1-b) 이미지 에셋: 우승 트로피 · 골든글러브 · 올스타 · 업적 · MVP · 신인왕 · 리그 로고 아이콘
      //   - awards/*, icons/*, badges/*, trophies/* 또는 루트 직결 파일명
      if (isAwardIconAssetPath(entry.path) || isAwardIconAssetPath(entry.rawPath)) {
        const mime = detectImageMime(entry.path);
        if (mime) {
          const awardKey = resolveAwardIconKey(entry.path) ?? resolveAwardIconKey(entry.rawPath);
          if (awardKey) {
            awardIcons[awardKey] = bytesToImageDataUrl(entry.data, mime);
            return;
          }
        }
      }

      // 1-c) 이미지 에셋: 새 게임 구단 선택 배너 (CHOOSE YOUR CLUB)
      //   - cinematics/gmflow/choose-your-club.*, ui/choose-your-club.*, 루트 choose-your-club.* / club-select.* / 구단선택.*
      if (isClubSelectImageAssetPath(entry.path) || isClubSelectImageAssetPath(entry.rawPath)) {
        const mime = detectImageMime(entry.path);
        if (mime && mime !== 'image/svg+xml') {
          clubSelectImage = bytesToImageDataUrl(entry.data, mime);
          return;
        }
      }

      // 2) 이미지 에셋: 선수 프로필 사진
      //   - portraits/**/*, public_portraits/**/*, kbo/**/*, ulsan/**/*, virtual/rookies/**/*, virtual-team/**/*
      const portraitRel = extractPortraitRelPathWithCase(entry.path, entry.rawPath);
      if (portraitRel) {
        const mime = detectImageMime(portraitRel);
        if (!mime) return;
        const relNoExt = extractNormalizedPortraitRelNoExt(portraitRel) ?? portraitRel.replace(/\.[^./]+$/, '').normalize('NFC').toLowerCase();
        const parts = portraitRel.split('/');
        const fileStem = (parts[parts.length - 1] ?? '').replace(/\.[^.]+$/, '').normalize('NFC').trim();
        if (!fileStem || !relNoExt) return;

        const canonicalKey = `path::${relNoExt}`;
        if (useBlobPortraits) {
          // subarray 뷰를 독립 ArrayBuffer로 복사해 원본 대용량 ZIP 버퍼 GC 허용
          const copy = new Uint8Array(entry.data.byteLength);
          copy.set(entry.data);
          portraitBlobs[canonicalKey] = new Blob([copy], { type: mime });
        } else {
          portraits[canonicalKey] = bytesToImageDataUrl(entry.data, mime);
        }
        uniquePortraitKeys.add(canonicalKey);

        // 원본 실명 경로 해시 -> 가상 선수 프로필 경로 자동 연결 (kbo/HH/..., kbo/OVERSEAS/...)
        for (const virtualRel of resolveHashedVirtualPortraitPaths(relNoExt)) {
          const vKey = `path::${virtualRel}`;
          if (vKey !== canonicalKey) {
            portraitAliases[vKey] = canonicalKey;
          }
        }

        // 레거시/직접 매칭 키 등록 (ulsan, virtual, virtual-team 코드 파일명은 이름 충돌 방지를 위해 path::만 사용)
        const topSeg = parts[0]?.toLowerCase() ?? '';
        const isStructuredCodePool =
          topSeg === 'ulsan' || topSeg === 'virtual' || topSeg === 'virtual-team';
        if (!isStructuredCodePool) {
          const parentFolder = parts.length >= 2 ? parts[parts.length - 2] : '';
          const folderTeam = resolvePatchTeamId(parentFolder);
          if (folderTeam) {
            portraitAliases[`${folderTeam}::${fileStem}`] = canonicalKey;
          } else if (parentFolder.toLowerCase() === 'overseas') {
            portraitAliases[`name::${fileStem}`] = canonicalKey;
          } else if (parts.length === 1) {
            portraitAliases[fileStem] = canonicalKey;
            portraitAliases[`name::${fileStem}`] = canonicalKey;
          }
        }
        return;
      }

      // 3) CSV 선수 로스터 · 해외파 · 외국인 · 감독/코치 · 영구결번/역대기록 파일
      if (lowerPath.endsWith('.csv')) {
        if (/(legend|retired|hof|hall[_-]?of[_-]?fame|record|archive|history|영구결번|역대기록|레전드)/i.test(baseName)) {
          const csvRows = parseCsvRows(decodeZipText(entry.data));
          for (const row of csvRows) {
            ingestHistoryEntryObject(row, historyNameMap, retiredNumberNames, recordHolderOverrides);
          }
          return;
        }
        if (/(coach|staff|manager|감독|코치)/i.test(baseName)) {
          const isManagerOnlyCsv = /(manager|감독)/i.test(baseName) && !/(coach|staff|코치)/i.test(baseName);
          const csvRows = parseCsvRows(decodeZipText(entry.data));
          for (const row of csvRows) {
            const rec = normalizeCoachRecord(row, undefined, isManagerOnlyCsv ? '감독' : undefined);
            if (rec) coaches.push(rec);
          }
          return;
        }
        if (/(overseas|해외파|해외)/i.test(baseName)) {
          const csvRows = parseCsvRows(decodeZipText(entry.data));
          for (const row of csvRows) {
            const rec = normalizeOverseasRecord(row);
            if (rec) overseasPlayers.push(rec);
          }
          return;
        }
        if (/(player|roster|foreign|외국인|선수|로스터)/i.test(baseName)) {
          const csvRows = parseCsvRows(decodeZipText(entry.data));
          for (const row of csvRows) {
            const rec = normalizePlayerRecord(row);
            if (rec) players.push(rec);
          }
          return;
        }
      }

      // 4) JSON 설정/데이터 파일
      if (!lowerPath.endsWith('.json')) return;
      let parsed: unknown;
      try {
        parsed = JSON.parse(decodeZipText(entry.data));
      } catch {
        throw new Error(`ZIP 내부 JSON 파일(${entry.path}) 파싱에 실패했습니다. JSON 문법을 확인해 주세요.`);
      }

      if (baseName === 'patch.json' || baseName === 'manifest.json') {
        if (parsed && typeof parsed === 'object') {
          const obj = parsed as Record<string, unknown>;
          if (typeof obj.name === 'string' && obj.name.trim()) name = obj.name.trim();
          if (typeof obj.version === 'string' && obj.version.trim()) version = obj.version.trim();
          if (typeof obj.author === 'string' && obj.author.trim()) author = obj.author.trim();
          if (typeof obj.description === 'string' && obj.description.trim()) description = obj.description.trim();
          if (typeof obj.disableVirtualBranding === 'boolean') {
            disableVirtualBranding = obj.disableVirtualBranding;
          }
          if (Array.isArray(obj.brandingRules)) {
            brandingRules = obj.brandingRules.filter(
              (r): r is BrandingTextRule =>
                Boolean(r && typeof r === 'object' && typeof (r as BrandingTextRule).from === 'string' && typeof (r as BrandingTextRule).to === 'string')
            );
          }
          if (obj.teams || obj.clubs) {
            Object.assign(teams, extractTeamsFromParsedJson(obj));
            coaches.push(...extractManagersFromTeamsJson(obj));
          }
          if (obj.players || obj.roster || obj.rosters || obj.foreign || obj.foreignPlayers || obj.foreigners) {
            players.push(...extractPlayersFromParsedJson(obj));
          }
          if (obj.overseas || obj.overseasPlayers) {
            overseasPlayers.push(
              ...extractOverseasFromParsedJson(obj.overseasPlayers ?? obj.overseas)
            );
          }
          if (obj.overseasClubs) {
            overseasClubs = mergeOverseasClubOverrides(
              overseasClubs,
              parseOverseasClubOverrides(obj.overseasClubs)
            );
          }
          if (obj.coaches || obj.staff || obj.coachingStaff || obj.teamCoaches || obj.managers || obj.faCoaches || obj.fa_coaches) {
            coaches.push(...extractCoachesFromParsedJson(obj));
          }
          if (
            obj.legends ||
            obj.retiredNumbers ||
            obj.retired_numbers ||
            obj.retired ||
            obj.hallOfFame ||
            obj.hall_of_fame ||
            obj.hof ||
            obj.records ||
            obj.clubRecords ||
            obj.club_records ||
            obj.archive ||
            obj.archiveRecords ||
            obj.officialRecords ||
            obj.historyNames ||
            obj.historyNameMap ||
            obj.nameMap ||
            obj.영구결번 ||
            obj.역대기록 ||
            obj.레전드
          ) {
            ingestHistoryNamePayload(obj, historyNameMap, retiredNumberNames, recordHolderOverrides);
          }
        }
        return;
      }

      if (baseName === 'branding.json') {
        if (Array.isArray(parsed)) {
          brandingRules = parsed.filter(
            (r): r is BrandingTextRule =>
              Boolean(r && typeof r === 'object' && typeof (r as BrandingTextRule).from === 'string' && typeof (r as BrandingTextRule).to === 'string')
          );
        } else if (parsed && typeof parsed === 'object') {
          const obj = parsed as Record<string, unknown>;
          if (typeof obj.disableVirtualBranding === 'boolean') {
            disableVirtualBranding = obj.disableVirtualBranding;
          }
          if (Array.isArray(obj.rules)) {
            brandingRules = obj.rules as BrandingTextRule[];
          }
        }
        return;
      }

      if (baseName === 'teams.json' || baseName === 'clubs.json') {
        Object.assign(teams, extractTeamsFromParsedJson(parsed));
        coaches.push(...extractManagersFromTeamsJson(parsed));
        return;
      }

      // 감독 · 코칭스태프 JSON 파일 (coaches.json, staff.json, managers.json, fa_coaches.json, 감독.json, 코치.json 등)
      if (/(coach|staff|manager|감독|코치)/i.test(baseName)) {
        const isManagerOnlyJson = /(manager|감독)/i.test(baseName) && !/(coach|staff|코치)/i.test(baseName);
        coaches.push(...extractCoachesFromParsedJson(parsed, isManagerOnlyJson ? '감독' : undefined));
        return;
      }

      // 영구결번 레전드 · KPB 역대 공식 기록 아카이브 JSON 파일
      //   (legends.json, retired_numbers.json, retired.json, hof.json, records.json, archive.json, history.json, 영구결번.json, 역대기록.json, 레전드.json 등)
      if (/(legend|retired|hof|hall[_-]?of[_-]?fame|record|archive|history|영구결번|역대기록|레전드)/i.test(baseName)) {
        ingestHistoryNamePayload(parsed, historyNameMap, retiredNumberNames, recordHolderOverrides);
        return;
      }

      // 프리게임 에디터 JSON 포맷 감지
      if (
        parsed &&
        typeof parsed === 'object' &&
        !Array.isArray(parsed) &&
        ('playerPatches' in (parsed as Record<string, unknown>) ||
          'overseasPatches' in (parsed as Record<string, unknown>) ||
          'coachPatches' in (parsed as Record<string, unknown>) ||
          'clubNameOverrides' in (parsed as Record<string, unknown>) ||
          'clubLogoOverrides' in (parsed as Record<string, unknown>))
      ) {
        preGameEditorStore = parsed as Partial<PreGameEditorStore>;
        return;
      }

      // 해외파 한국인 선수 JSON 파일 (overseas.json, overseasPlayers.json, 해외파.json 등)
      if (/(overseas|해외파)/i.test(baseName)) {
        overseasPlayers.push(...extractOverseasFromParsedJson(parsed));
        return;
      }

      // 일반 선수/외국인/로스터 JSON 파일 (players.json, foreign.json, roster.json, v18RecalibratedData.json 등)
      if (/(player|roster|foreign|v18|virtual|선수|로스터|외국인)/i.test(baseName)) {
        players.push(...extractPlayersFromParsedJson(parsed));
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          const obj = parsed as Record<string, unknown>;
          if (obj.overseas || obj.overseasPlayers) {
            overseasPlayers.push(
              ...extractOverseasFromParsedJson(obj.overseasPlayers ?? obj.overseas)
            );
          }
          if (obj.coaches || obj.staff || obj.coachingStaff || obj.managers || obj.faCoaches) {
            coaches.push(...extractCoachesFromParsedJson(obj));
          }
        }
      }
    },
    { onProgress: options?.onProgress }
  );

  if (totalEntries === 0) {
    throw new Error('ZIP 파일 내부가 비어 있습니다.');
  }

  const teamOverrideCount = Object.keys(teams).length;
  const logoCount = Object.keys(clubLogos).length;
  const portraitBlobCount = Object.keys(portraitBlobs).length;
  const portraitAliasCount = Object.keys(portraitAliases).length;
  const portraitCount = uniquePortraitKeys.size;
  // 장면 이미지 없이 설정만 있는 구단은 제외
  for (const tid of Object.keys(inaugurationImages) as TeamId[]) {
    if (Object.keys(inaugurationImages[tid]?.scenes ?? {}).length === 0) delete inaugurationImages[tid];
  }
  const inaugurationImageCount = countCustomInaugurationImages(inaugurationImages);
  const stadiumImageCount = countCustomStadiumImages(stadiumImages);
  const awardIconCount = countCustomAwardIcons(awardIcons);
  const overseasEntryCount = overseasPlayers.length;
  const historyNameCount = countHistoryPatchEntries(
    historyNameMap,
    retiredNumberNames,
    recordHolderOverrides
  );
  const overseasClubCount = Object.keys(overseasClubs).length;
  const overseasClubLogoCount = Object.keys(overseasClubLogos).length;
  const hasAnyContent =
    overseasClubCount > 0 ||
    overseasClubLogoCount > 0 ||
    inaugurationImageCount > 0 ||
    stadiumImageCount > 0 ||
    awardIconCount > 0 ||
    Boolean(clubSelectImage) ||
    historyNameCount > 0 ||
    teamOverrideCount > 0 ||
    players.length > 0 ||
    overseasEntryCount > 0 ||
    coaches.length > 0 ||
    logoCount > 0 ||
    portraitCount > 0 ||
    Boolean(preGameEditorStore) ||
    Boolean(brandingRules?.length) ||
    disableVirtualBranding !== undefined;

  if (!hasAnyContent) {
    throw new Error(
      'ZIP 파일에서 적용할 로스터 패치 데이터를 찾지 못했습니다. (patch.json, teams.json, players.json/csv, foreign.json, overseas.json, coaches.json, legends.json, records.json, overseas_clubs.json, logos/*, logos/overseas/*, awards/*, portraits/*, public_portraits/*, inauguration/*, stadiums/*, choose-your-club.* 중 하나 이상이 필요합니다)'
    );
  }

  return {
    schemaVersion: 1,
    meta: {
      name,
      version,
      author,
      description,
      fileName,
      installedAt: new Date().toISOString(),
      fileSizeBytes: bytes.byteLength,
      teamOverrideCount,
      playerEntryCount: players.length,
      ...(overseasEntryCount > 0 ? { overseasEntryCount } : {}),
      coachEntryCount: coaches.length,
      logoCount,
      portraitCount,
      hasPreGameEditorPayload: Boolean(preGameEditorStore),
      disableVirtualBranding,
      ...(inaugurationImageCount > 0 ? { inaugurationImageCount } : {}),
      ...(stadiumImageCount > 0 ? { stadiumImageCount } : {}),
      ...(awardIconCount > 0 ? { awardIconCount } : {}),
      ...(clubSelectImage ? { hasClubSelectImage: true } : {}),
      ...(historyNameCount > 0 ? { historyNameCount } : {}),
      ...(overseasClubCount > 0 ? { overseasClubCount } : {}),
      ...(overseasClubLogoCount > 0 ? { overseasClubLogoCount } : {}),
    },
    teams,
    players,
    ...(overseasEntryCount > 0 ? { overseasPlayers } : {}),
    ...(overseasClubCount > 0 ? { overseasClubs } : {}),
    ...(overseasClubLogoCount > 0 ? { overseasClubLogos } : {}),
    coaches,
    clubLogos,
    portraits,
    ...(portraitBlobCount > 0 ? { portraitBlobs } : {}),
    ...(portraitAliasCount > 0 ? { portraitAliases } : {}),
    ...(inaugurationImageCount > 0 ? { inaugurationImages } : {}),
    ...(stadiumImageCount > 0 ? { stadiumImages } : {}),
    ...(awardIconCount > 0 ? { awardIcons } : {}),
    ...(clubSelectImage ? { clubSelectImage } : {}),
    ...(Object.keys(historyNameMap).length > 0 ? { historyNameMap } : {}),
    ...(Object.keys(retiredNumberNames).length > 0 ? { retiredNumberNames } : {}),
    ...(Object.keys(recordHolderOverrides).length > 0 ? { recordHolderOverrides } : {}),
    brandingRules,
    disableVirtualBranding,
    preGameEditorStore,
  };
}

/**
 * 기존에 설치된 로스터 패치에 새로 업로드한 ZIP 패치(예: 프로필 사진 전용 ZIP, 스타디움 전용 ZIP 등)를 병합합니다.
 */
export function mergeRosterPatchPackages(
  base: RosterPatchPackage,
  incoming: RosterPatchPackage
): RosterPatchPackage {
  const teams: Partial<Record<TeamId, RosterPatchTeamOverride>> = { ...base.teams };
  for (const [tidRaw, ov] of Object.entries(incoming.teams)) {
    const tid = tidRaw as TeamId;
    if (!ov) continue;
    teams[tid] = { ...(teams[tid] ?? {}), ...ov };
  }

  const clubLogos: CustomTeamLogoMap = { ...base.clubLogos, ...incoming.clubLogos };
  const portraits: Record<string, string> = { ...base.portraits, ...incoming.portraits };
  const portraitBlobs: Record<string, Blob> = {
    ...(base.portraitBlobs ?? {}),
    ...(incoming.portraitBlobs ?? {}),
  };
  // 동일 키가 Data URL과 Blob 양쪽에 겹치면 최신(incoming) 쪽만 유지
  for (const k of Object.keys(incoming.portraits)) {
    delete portraitBlobs[k];
  }
  for (const k of Object.keys(incoming.portraitBlobs ?? {})) {
    delete portraits[k];
  }
  const portraitAliases: Record<string, string> = {
    ...(base.portraitAliases ?? {}),
    ...(incoming.portraitAliases ?? {}),
  };

  let inaugurationImages: CustomInaugurationImageMap | undefined;
  if (base.inaugurationImages || incoming.inaugurationImages) {
    inaugurationImages = {};
    for (const src of [base.inaugurationImages, incoming.inaugurationImages]) {
      if (!src) continue;
      for (const [tidRaw, club] of Object.entries(src)) {
        const tid = tidRaw as TeamId;
        if (!club) continue;
        const prev = inaugurationImages[tid];
        inaugurationImages[tid] = {
          ...(prev ?? {}),
          ...club,
          scenes: { ...(prev?.scenes ?? {}), ...(club.scenes ?? {}) },
          ...(prev?.focus || club.focus ? { focus: { ...(prev?.focus ?? {}), ...(club.focus ?? {}) } } : {}),
        };
      }
    }
  }

  let stadiumImages: CustomStadiumImageMap | undefined;
  if (base.stadiumImages || incoming.stadiumImages) {
    stadiumImages = {};
    for (const src of [base.stadiumImages, incoming.stadiumImages]) {
      if (!src) continue;
      for (const [tidRaw, club] of Object.entries(src)) {
        const tid = tidRaw as TeamId;
        if (!club) continue;
        stadiumImages[tid] = { ...(stadiumImages[tid] ?? {}), ...club };
      }
    }
  }

  let awardIcons: CustomAwardIconMap | undefined;
  if (base.awardIcons || incoming.awardIcons) {
    awardIcons = { ...(base.awardIcons ?? {}), ...(incoming.awardIcons ?? {}) };
  }

  const clubSelectImage = incoming.clubSelectImage ?? base.clubSelectImage;
  const historyNameMap: Record<string, string> = {
    ...(base.historyNameMap ?? {}),
    ...(incoming.historyNameMap ?? {}),
  };
  const retiredNumberNames: Record<string, string> = {
    ...(base.retiredNumberNames ?? {}),
    ...(incoming.retiredNumberNames ?? {}),
  };
  const recordHolderOverrides: Record<string, string> = {
    ...(base.recordHolderOverrides ?? {}),
    ...(incoming.recordHolderOverrides ?? {}),
  };

  const overseasClubs = mergeOverseasClubOverrides(base.overseasClubs, incoming.overseasClubs);
  const overseasClubLogos: OverseasClubLogoMap = {
    ...(base.overseasClubLogos ?? {}),
    ...(incoming.overseasClubLogos ?? {}),
  };
  const overseasClubCount = Object.keys(overseasClubs).length;
  const overseasClubLogoCount = Object.keys(overseasClubLogos).length;

  const players = incoming.players.length > 0 ? incoming.players : base.players;
  let overseasPlayers: RosterPatchOverseasEntry[] | undefined;
  if (base.overseasPlayers?.length || incoming.overseasPlayers?.length) {
    const mergedOv = new Map<string, RosterPatchOverseasEntry>();
    const ovKeyOf = (o: RosterPatchOverseasEntry, idx: number) =>
      (o.permanentId ?? o.id ?? o.birthDate ?? o.matchName ?? o.name ?? `idx-${idx}`).toLowerCase();
    (base.overseasPlayers ?? []).forEach((o, i) => mergedOv.set(ovKeyOf(o, i), { ...o }));
    (incoming.overseasPlayers ?? []).forEach((o, i) => {
      const k = ovKeyOf(o, i);
      mergedOv.set(k, { ...(mergedOv.get(k) ?? {}), ...o });
    });
    overseasPlayers = [...mergedOv.values()];
  }
  let coaches: RosterPatchCoachEntry[] = [];
  if (base.coaches.length || incoming.coaches.length) {
    const mergedCoaches = new Map<string, RosterPatchCoachEntry>();
    const coachKeyOf = (c: RosterPatchCoachEntry, idx: number) => {
      if (c.id) return `id::${c.id.toLowerCase()}`;
      if (c.teamId && c.teamId !== 'FA' && c.role) return `slot::${c.teamId}::${c.role}`;
      if (c.matchName) return `match::${(c.teamId ?? '*').toLowerCase()}::${(c.role ?? '*').toLowerCase()}::${c.matchName.toLowerCase()}`;
      return `name::${(c.teamId ?? '*').toLowerCase()}::${(c.role ?? '*').toLowerCase()}::${c.name.toLowerCase()}::${idx}`;
    };
    base.coaches.forEach((c, i) => mergedCoaches.set(coachKeyOf(c, i), { ...c }));
    incoming.coaches.forEach((c, i) => {
      const k = coachKeyOf(c, i);
      mergedCoaches.set(k, { ...(mergedCoaches.get(k) ?? {}), ...c });
    });
    coaches = [...mergedCoaches.values()];
  }
  const brandingRules =
    incoming.brandingRules && incoming.brandingRules.length > 0 ? incoming.brandingRules : base.brandingRules;
  const disableVirtualBranding =
    incoming.disableVirtualBranding !== undefined ? incoming.disableVirtualBranding : base.disableVirtualBranding;
  const preGameEditorStore = incoming.preGameEditorStore ?? base.preGameEditorStore;

  const uniquePortraitKeys = new Set<string>([
    ...Object.keys(portraits),
    ...Object.keys(portraitBlobs),
  ]);
  const portraitCount = uniquePortraitKeys.size;
  const inaugurationImageCount = countCustomInaugurationImages(inaugurationImages);
  const stadiumImageCount = countCustomStadiumImages(stadiumImages);
  const awardIconCount = countCustomAwardIcons(awardIcons);
  const overseasEntryCount = overseasPlayers?.length ?? 0;
  const historyNameCount = countHistoryPatchEntries(
    historyNameMap,
    retiredNumberNames,
    recordHolderOverrides
  );

  const incomingHasOwnMeta =
    incoming.meta.teamOverrideCount > 0 ||
    incoming.meta.playerEntryCount > 0 ||
    (incoming.meta.overseasEntryCount ?? 0) > 0 ||
    incoming.meta.coachEntryCount > 0;
  const mergedName = incomingHasOwnMeta ? incoming.meta.name : base.meta.name;
  const mergedVersion = incomingHasOwnMeta ? incoming.meta.version : base.meta.version;

  return {
    schemaVersion: 1,
    meta: {
      name: mergedName,
      version: mergedVersion,
      author: incoming.meta.author ?? base.meta.author,
      description: incoming.meta.description ?? base.meta.description,
      fileName: incoming.meta.fileName ?? base.meta.fileName,
      installedAt: new Date().toISOString(),
      fileSizeBytes: base.meta.fileSizeBytes + incoming.meta.fileSizeBytes,
      teamOverrideCount: Object.keys(teams).length,
      playerEntryCount: players.length,
      ...(overseasEntryCount > 0 ? { overseasEntryCount } : {}),
      coachEntryCount: coaches.length,
      logoCount: Object.keys(clubLogos).length,
      portraitCount,
      hasPreGameEditorPayload: Boolean(preGameEditorStore),
      disableVirtualBranding,
      ...(inaugurationImageCount > 0 ? { inaugurationImageCount } : {}),
      ...(stadiumImageCount > 0 ? { stadiumImageCount } : {}),
      ...(awardIconCount > 0 ? { awardIconCount } : {}),
      ...(clubSelectImage ? { hasClubSelectImage: true } : {}),
      ...(historyNameCount > 0 ? { historyNameCount } : {}),
      ...(overseasClubCount > 0 ? { overseasClubCount } : {}),
      ...(overseasClubLogoCount > 0 ? { overseasClubLogoCount } : {}),
    },
    teams,
    players,
    ...(overseasEntryCount > 0 ? { overseasPlayers } : {}),
    ...(overseasClubCount > 0 ? { overseasClubs } : {}),
    ...(overseasClubLogoCount > 0 ? { overseasClubLogos } : {}),
    coaches,
    clubLogos,
    portraits,
    ...(Object.keys(portraitBlobs).length > 0 ? { portraitBlobs } : {}),
    ...(Object.keys(portraitAliases).length > 0 ? { portraitAliases } : {}),
    ...(inaugurationImageCount > 0 ? { inaugurationImages } : {}),
    ...(stadiumImageCount > 0 ? { stadiumImages } : {}),
    ...(awardIconCount > 0 ? { awardIcons } : {}),
    ...(clubSelectImage ? { clubSelectImage } : {}),
    ...(Object.keys(historyNameMap).length > 0 ? { historyNameMap } : {}),
    ...(Object.keys(retiredNumberNames).length > 0 ? { retiredNumberNames } : {}),
    ...(Object.keys(recordHolderOverrides).length > 0 ? { recordHolderOverrides } : {}),
    brandingRules,
    disableVirtualBranding,
    preGameEditorStore,
  };
}

export function extractPatchTeamNameMap(patch: RosterPatchPackage | null): CustomTeamNameMap {
  const out: CustomTeamNameMap = {};
  if (!patch) return out;
  for (const tid of STANDARD_TEAM_IDS) {
    const ov = patch.teams[tid];
    if (!ov) continue;
    const base = getDefaultTeamName(tid) ?? KBO_TEAMS[tid];
    const name = ov.name?.trim() || base.name;
    const shortName = ov.shortName?.trim() || base.shortName;
    const stadium = ov.stadium?.trim();
    if (ov.name || ov.shortName || stadium) {
      out[tid] = { name, shortName, ...(stadium ? { stadium } : {}) };
    }
  }
  return out;
}

function normNameKey(s: string | null | undefined): string {
  return (s ?? '').normalize('NFC').replace(/\s+/g, '').toLowerCase();
}

function normIdKey(s: string | null | undefined): string {
  return (s ?? '').trim().toLowerCase();
}

function findMatchingPlayer(career: CareerSave, entry: RosterPatchPlayerEntry): Player | undefined {
  const all = Object.values(career.players);
  if (entry.id && career.players[entry.id]) return career.players[entry.id];
  // 울산 웨일즈에서 이적·지명으로 KBO 구단에 온 선수
  if (entry.id?.startsWith('ulsan-')) {
    const prefix = `kbo-from-${entry.id}-`;
    const moved = all.find(
      (p) =>
        p.rookieInfo?.ulsanPlayerId === entry.id ||
        (p.id.startsWith(prefix) || p.id.startsWith(`kbo-from-ulsan-${entry.id}-`)) && /-\d{4}$/.test(p.id)
    );
    if (moved) return moved;
    // 아직 울산 소속이면 이름이 같은 다른 구단 선수에게 적용하지 않음
    if (career.ulsanWhales?.roster.some((u) => u.id === entry.id)) return undefined;
  }
  if (entry.id) {
    const idLow = normIdKey(entry.id);
    const byAlt = all.find(
      (p) =>
        normIdKey(p.id) === idLow ||
        normIdKey(p.v18SourceId) === idLow ||
        normIdKey(p.permanentId) === idLow ||
        normIdKey(p.kboOfficialId) === idLow
    );
    if (byAlt) return byAlt;
  }
  if (entry.v18SourceId) {
    const v18Low = normIdKey(entry.v18SourceId);
    const found = all.find(
      (p) => normIdKey(p.v18SourceId) === v18Low || normIdKey(p.id) === v18Low
    );
    if (found) return found;
  }
  if (entry.permanentId) {
    const permLow = normIdKey(entry.permanentId);
    const found = all.find((p) => normIdKey(p.permanentId) === permLow);
    if (found) return found;
  }
  if (entry.kboOfficialId) {
    const offLow = normIdKey(entry.kboOfficialId);
    const found = all.find((p) => normIdKey(p.kboOfficialId) === offLow);
    if (found) return found;
  }
  if (entry.matchName) {
    const mn = normNameKey(entry.matchName);
    if (entry.teamId) {
      const found = all.find((p) => p.teamId === entry.teamId && normNameKey(p.name) === mn);
      if (found) return found;
    }
    const candidates = all.filter((p) => normNameKey(p.name) === mn);
    if (candidates.length === 1) return candidates[0];
    if (candidates.length > 1) {
      const narrowed = candidates.find(
        (p) =>
          (entry.birthDate && p.birthDate === entry.birthDate) ||
          (entry.category && p.category === entry.category) ||
          (entry.role && p.role === entry.role)
      );
      if (narrowed) return narrowed;
    }
  }
  if (entry.birthDate) {
    const dob = entry.birthDate.trim();
    if (entry.teamId) {
      const teamDobMatches = all.filter((p) => p.teamId === entry.teamId && p.birthDate === dob);
      if (teamDobMatches.length === 1) return teamDobMatches[0];
      if (teamDobMatches.length > 1) {
        const narrowed = teamDobMatches.find(
          (p) =>
            (entry.category && p.category === entry.category) ||
            (entry.role && p.role === entry.role) ||
            (entry.position && p.position === entry.position)
        );
        if (narrowed) return narrowed;
      }
    }
    const dobMatches = all.filter((p) => p.birthDate === dob);
    if (dobMatches.length === 1) {
      const cand = dobMatches[0];
      if ((!entry.role || cand.role === entry.role) && (!entry.category || cand.category === entry.category)) {
        return cand;
      }
    } else if (dobMatches.length > 1 && entry.category && entry.category !== '국내') {
      const foreignDob = dobMatches.filter(
        (p) => p.category !== '국내' && (!entry.role || p.role === entry.role)
      );
      if (foreignDob.length === 1) return foreignDob[0];
    }
  }
  if (entry.matchUniformNumber !== undefined && entry.teamId) {
    const found = all.find(
      (p) =>
        p.teamId === entry.teamId &&
        p.uniformNumber === entry.matchUniformNumber &&
        p.rosterTier !== '은퇴' &&
        p.rosterTier !== 'FA'
    );
    if (found) return found;
  }
  if (entry.uniformNumber !== undefined && entry.teamId && entry.category && entry.category !== '국내') {
    const foreignNumMatches = all.filter(
      (p) =>
        p.teamId === entry.teamId &&
        p.category !== '국내' &&
        p.uniformNumber === entry.uniformNumber &&
        p.rosterTier !== '은퇴' &&
        p.rosterTier !== '해외이적' &&
        (!entry.role || p.role === entry.role)
    );
    if (foreignNumMatches.length === 1) return foreignNumMatches[0];
  }
  if (entry.name && entry.teamId) {
    const nm = normNameKey(entry.name);
    const found = all.find((p) => p.teamId === entry.teamId && normNameKey(p.name) === nm);
    if (found) return found;
  }
  return undefined;
}

function findMatchingOverseasPlayer(
  career: CareerSave,
  entry: RosterPatchOverseasEntry
): OverseasPlayerRecord | undefined {
  const list = career.amateurAndOverseas?.overseasPlayers;
  if (!list || list.length === 0) return undefined;

  const permTarget = normIdKey(entry.permanentId ?? entry.id);
  if (permTarget) {
    const byId = list.find((o) => normIdKey(o.permanentId) === permTarget);
    if (byId) return byId;
  }
  if (entry.matchName) {
    const mn = normNameKey(entry.matchName);
    const byMatch = list.find((o) => normNameKey(o.name) === mn);
    if (byMatch) return byMatch;
  }
  if (entry.birthDate) {
    const dob = entry.birthDate.trim();
    const dobMatches = list.filter((o) => o.birthDate === dob);
    if (dobMatches.length === 1) return dobMatches[0];
    if (dobMatches.length > 1 && entry.role) {
      const narrowed = dobMatches.find((o) => o.role === entry.role);
      if (narrowed) return narrowed;
    }
  }
  if (entry.name) {
    const nm = normNameKey(entry.name);
    const byName = list.find(
      (o) =>
        normNameKey(o.name) === nm &&
        (entry.birthYear === undefined || o.birthYear === entry.birthYear)
    );
    if (byName) return byName;
  }
  return undefined;
}

function applyOverseasEntryToCareerInPlace(
  career: CareerSave,
  entry: RosterPatchOverseasEntry,
  runtimeNameMap?: Record<string, string>
): boolean {
  const target = findMatchingOverseasPlayer(career, entry);
  if (!target) return false;
  const prevName = target.name;
  if (entry.name) {
    if (runtimeNameMap && prevName && prevName !== entry.name) {
      recordHistoryNamePair(runtimeNameMap, prevName, entry.name);
    }
    target.name = entry.name;
  }
  if (entry.birthDate) {
    target.birthDate = entry.birthDate;
    const yr = Number(entry.birthDate.slice(0, 4));
    if (Number.isFinite(yr) && yr >= 1970 && yr <= 2020) {
      target.birthYear = yr;
    }
  } else if (entry.birthYear !== undefined) {
    target.birthYear = Math.round(entry.birthYear);
  }
  if (entry.role) target.role = entry.role;
  if (entry.position) target.position = entry.position;
  if (entry.ability !== undefined) target.ability = clamp(Math.round(entry.ability), 35, 99);
  if (entry.potential !== undefined) {
    target.potential = clamp(Math.round(entry.potential), target.ability, 99);
  }
  if (entry.league) target.league = entry.league;
  if (entry.clubName) target.clubName = entry.clubName;
  if (entry.originalKboTeamId) target.originalKboTeamId = entry.originalKboTeamId;

  if (entry.name && career.overseasReturnPool?.length) {
    for (const poolItem of career.overseasReturnPool) {
      if (
        (poolItem.permanentId && normIdKey(poolItem.permanentId) === normIdKey(target.permanentId)) ||
        normNameKey(poolItem.playerName) === normNameKey(prevName)
      ) {
        poolItem.playerName = entry.name;
      }
    }
  }
  if (entry.name && career.mlbExports?.length) {
    const targetPermKey = normIdKey(target.permanentId);
    for (const exp of career.mlbExports) {
      if (
        (exp.permanentId && normIdKey(exp.permanentId) === targetPermKey) ||
        normIdKey(exp.id) === normIdKey(`mlb-sync-${target.permanentId}`) ||
        normNameKey(exp.playerName) === normNameKey(prevName)
      ) {
        exp.permanentId = target.permanentId;
        exp.playerName = entry.name;
      }
    }
  }
  if (entry.name && target.sourceKboPlayerId && career.players[target.sourceKboPlayerId]) {
    career.players[target.sourceKboPlayerId].name = entry.name;
  }
  return true;
}

/** 패치에서 이 선수에게 쓰이는 사진의 키 (없으면 null) */
export function resolvePatchPortraitKey(patch: RosterPatchPackage, player: Player): string | null {
  return lookupPortraitInPatchPackage(patch, player).key ?? null;
}

function lookupPortraitInPatchPackage(
  patch: RosterPatchPackage,
  player: Player
): { matched: boolean; dataUrl?: string; key?: string } {
  const resolveKey = (k: string | null | undefined): { matched: boolean; dataUrl?: string; key?: string } | null => {
    if (!k) return null;
    const directData = patch.portraits[k];
    if (directData) return { matched: true, dataUrl: directData, key: k };
    if (patch.portraitBlobs?.[k]) return { matched: true, key: k };
    const aliasTarget = patch.portraitAliases?.[k];
    if (aliasTarget) {
      const targetData = patch.portraits[aliasTarget];
      if (targetData) return { matched: true, dataUrl: targetData, key: aliasTarget };
      if (patch.portraitBlobs?.[aliasTarget]) return { matched: true, key: aliasTarget };
    }
    return null;
  };

  const directKeys = [
    player.id,
    player.permanentId,
    player.kboOfficialId,
    player.v18SourceId,
  ];
  const targetKey = (k: string): string | null => {
    const has = (x: string) => Boolean(patch.portraits[x] || patch.portraitBlobs?.[x]);
    if (has(k)) return k;
    const alias = patch.portraitAliases?.[k];
    return alias && has(alias) ? alias : null;
  };
  directKeys.push(pickNamedPatchPortraitKey(player, targetKey, patch) ?? undefined);
  for (const k of directKeys) {
    const hit = resolveKey(k);
    if (hit) return hit;
  }

  const ulsanPath = getUlsanOriginPortraitPath(player);
  if (ulsanPath) {
    const hit = resolveKey(normalizePortraitPatchPathKey(ulsanPath));
    if (hit) return hit;
  }

  const licensedRaw = resolveLicensedRealPlayerPhoto(player);
  if (!licensedRaw || isVirtualForeignPortraitUrl(licensedRaw.url)) {
    const teamUrl = resolveVirtualTeamPortraitUrl(player);
    if (teamUrl) {
      const hit = resolveKey(normalizePortraitPatchPathKey(teamUrl));
      if (hit) return hit;
    }
  }

  const licensed =
    licensedRaw && (isVirtualForeignPortraitUrl(licensedRaw.url) || isUlsanWhalesOriginPlayer(player))
      ? null
      : licensedRaw;
  if (licensed) {
    const hit = resolveKey(normalizePortraitPatchPathKey(licensed.url));
    if (hit) return hit;
  }

  return { matched: false };
}

/**
 * 파싱된 ZIP 로스터 패치를 CareerSave 에 직접(in-place) 반영합니다.
 * - 새 게임 생성 직후 및 진행 중인 커리어 세이브 모두 안전하게 적용됩니다.
 */
export function applyRosterPatchToCareerInPlace(
  career: CareerSave,
  patch: RosterPatchPackage
): RosterPatchApplySummary {
  const touchedTeams = new Set<TeamId>();
  let teamsUpdated = 0;
  let playersUpdated = 0;
  let playersCreated = 0;
  let overseasUpdated = 0;
  let coachesUpdated = 0;
  let logosUpdated = 0;
  let portraitsLinked = 0;
  let historyNamesUpdated = 0;
  const runtimeNameMap: Record<string, string> = {};
  for (const rule of patch.brandingRules ?? []) {
    recordHistoryNamePair(runtimeNameMap, rule.from, rule.to);
  }

  // 1) 구단명 · 구장명 · 컬러 오버라이드
  if (!career.customTeamNames) career.customTeamNames = {};
  for (const [tidRaw, ov] of Object.entries(patch.teams)) {
    const tid = tidRaw as TeamId;
    if (!ov || !KBO_TEAMS[tid]) continue;
    if (ov.name || ov.shortName || ov.stadium) {
      career.customTeamNames[tid] = {
        name: ov.name?.trim() || career.customTeamNames[tid]?.name || KBO_TEAMS[tid].name,
        shortName: ov.shortName?.trim() || career.customTeamNames[tid]?.shortName || KBO_TEAMS[tid].shortName,
        ...(ov.stadium?.trim() || career.customTeamNames[tid]?.stadium
          ? { stadium: ov.stadium?.trim() || career.customTeamNames[tid]?.stadium }
          : {}),
      };
    }
    if (ov.stadium?.trim()) {
      KBO_TEAMS[tid].stadium = ov.stadium.trim();
      const stOps = career.stadiumSystem?.teamOps?.[tid];
      if (stOps && career.stadiumSystem?.stadiums?.[stOps.currentStadiumId]) {
        career.stadiumSystem.stadiums[stOps.currentStadiumId].name = ov.stadium.trim();
      }
    }
    if (ov.primaryColor?.trim()) KBO_TEAMS[tid].primaryColor = ov.primaryColor.trim();
    if (ov.secondaryColor?.trim()) KBO_TEAMS[tid].secondaryColor = ov.secondaryColor.trim();
    teamsUpdated += 1;
  }

  // 2) 구단 로고 오버라이드 (1군 10개 구단 + 신생 + 상무·울산 퓨처스 구단 포함)
  if (Object.keys(patch.clubLogos).length > 0) {
    if (!career.customTeamLogos) career.customTeamLogos = {};
    for (const [tidRaw, dataUrl] of Object.entries(patch.clubLogos)) {
      const tid = tidRaw as FuturesTeamId;
      if (typeof dataUrl === 'string' && dataUrl.length > 0) {
        career.customTeamLogos[tid] = dataUrl;
        logosUpdated += 1;
      }
    }
  }

  // 3) 프리게임 에디터 JSON 페이로드가 포함된 경우 우선 적용
  if (patch.preGameEditorStore) {
    const mergedStore: PreGameEditorStore = {
      version: 1,
      updatedAt: patch.meta.installedAt,
      playerPatches: patch.preGameEditorStore.playerPatches ?? {},
      createdPlayers: patch.preGameEditorStore.createdPlayers ?? [],
      overseasPatches: patch.preGameEditorStore.overseasPatches ?? {},
      overseasReturnedToKbo: patch.preGameEditorStore.overseasReturnedToKbo ?? {},
      clubCashOverrides: patch.preGameEditorStore.clubCashOverrides ?? {},
      clubBudgetCapOverrides: patch.preGameEditorStore.clubBudgetCapOverrides ?? {},
      clubFacilityOverrides: patch.preGameEditorStore.clubFacilityOverrides ?? {},
      clubTicketPolicyOverrides: patch.preGameEditorStore.clubTicketPolicyOverrides ?? {},
      clubKrwUnpaidOverrides: patch.preGameEditorStore.clubKrwUnpaidOverrides ?? {},
      clubLogoOverrides: patch.preGameEditorStore.clubLogoOverrides ?? {},
      clubNameOverrides: patch.preGameEditorStore.clubNameOverrides ?? {},
      coachPatches: patch.preGameEditorStore.coachPatches ?? {},
      retiredNumberActions: patch.preGameEditorStore.retiredNumberActions ?? [],
      gmDismissalDisabled: patch.preGameEditorStore.gmDismissalDisabled,
      maxMlbPostingsPerSeason: patch.preGameEditorStore.maxMlbPostingsPerSeason,
      history: [],
    };
    const applied = applyPreGameEditorStoreToNewCareerInPlace(career, mergedStore);
    playersUpdated += applied;
  }

  // 4) 선수 패치 / 신규 생성 (외국인·국내·해외파 자동 라우팅 포함)
  let createdSeq = 1;
  syncUlsanDraftIdentitiesInPlace(career);
  for (const entry of patch.players) {
    const isExplicitOverseasId =
      /^kbo-ovr-/i.test(entry.permanentId ?? '') || /^kbo-ovr-/i.test(entry.id ?? '');
    if (isExplicitOverseasId) {
      if (applyOverseasEntryToCareerInPlace(career, entry, runtimeNameMap)) {
        overseasUpdated += 1;
      }
      continue;
    }

    const existing = findMatchingPlayer(career, entry);
    if (existing) {
      const prevTeam = existing.teamId;
      const prevName = existing.name;
      if (entry.teamId && entry.teamId !== existing.teamId) {
        existing.formerTeamId = existing.teamId;
        existing.teamId = entry.teamId;
        touchedTeams.add(prevTeam);
        touchedTeams.add(entry.teamId);
      } else {
        touchedTeams.add(existing.teamId);
      }
      if (entry.name) {
        if (prevName && prevName !== entry.name) {
          recordHistoryNamePair(runtimeNameMap, prevName, entry.name);
        }
        existing.name = entry.name;
      }
      if (entry.role) existing.role = entry.role;
      if (entry.position) existing.position = entry.position;
      if (entry.pitchRole) existing.pitchRole = entry.pitchRole;
      if (entry.rosterTier) existing.rosterTier = entry.rosterTier;
      if (entry.uniformNumber !== undefined) existing.uniformNumber = Math.max(0, Math.round(entry.uniformNumber));
      if (entry.age !== undefined) existing.age = clamp(Math.round(entry.age), 18, 46);
      if (entry.birthDate) existing.birthDate = entry.birthDate;
      let ratingChanged = false;
      if (entry.ability !== undefined) {
        existing.ability = clamp(Math.round(entry.ability), 35, 99);
        ratingChanged = true;
      }
      if (entry.potential !== undefined) {
        existing.potential = clamp(Math.round(entry.potential), existing.ability, 99);
        ratingChanged = true;
      }
      if (entry.annualSalary !== undefined && entry.annualSalary >= 0) {
        existing.contract.annualSalary = Number(entry.annualSalary.toFixed(2));
      }
      if (entry.category) existing.category = entry.category;
      if (entry.nationality) existing.nationality = entry.nationality;
      if (entry.school) {
        existing.school = entry.school;
        if (existing.rookieInfo) existing.rookieInfo.school = entry.school;
      }
      if (entry.throws) existing.throws = entry.throws;
      if (entry.bats) existing.bats = entry.bats;
      if (entry.militaryStatus) existing.militaryStatus = entry.militaryStatus;
      if (entry.licensedPhotoUrl && !existing.editorPhoto) {
        existing.licensedPhotoUrl = entry.licensedPhotoUrl;
        portraitsLinked += 1;
      }
      ensurePlayerPositionProficiencyInPlace(existing);
      ensurePlayerOotpRatingsInPlace(existing);
      if (ratingChanged) {
        reconcilePlayerOotpRatingsWithOvrPotInPlace(existing);
      }
      playersUpdated += 1;
    } else if (applyOverseasEntryToCareerInPlace(career, entry, runtimeNameMap)) {
      overseasUpdated += 1;
    } else if (
      career.ulsanWhales?.roster?.length &&
      (() => {
        const ulsanHit = career.ulsanWhales!.roster.find(
          (u) =>
            (entry.id && normIdKey(u.id) === normIdKey(entry.id)) ||
            (entry.matchName && normNameKey(u.name) === normNameKey(entry.matchName)) ||
            (entry.birthDate && u.birthDate === entry.birthDate)
        );
        if (!ulsanHit) return false;
        if (entry.name) {
          if (ulsanHit.name && ulsanHit.name !== entry.name) {
            recordHistoryNamePair(runtimeNameMap, ulsanHit.name, entry.name);
          }
          ulsanHit.name = entry.name;
        }
        if (entry.ability !== undefined) ulsanHit.ability = clamp(Math.round(entry.ability), 35, 99);
        if (entry.potential !== undefined) {
          ulsanHit.potential = clamp(Math.round(entry.potential), ulsanHit.ability, 99);
        }
        playersUpdated += 1;
        return true;
      })()
    ) {
      // 울산 웨일즈 선수 업데이트 완료
    } else if (entry.createIfMissing !== false && entry.name && entry.teamId) {
      const pos = entry.position ?? (entry.role === '투수' ? 'RP' : 'CF');
      const role = entry.role ?? (PITCHER_POSITIONS.has(pos) ? '투수' : '타자');
      const ovr = clamp(Math.round(entry.ability ?? 65), 35, 99);
      const pot = clamp(Math.round(entry.potential ?? Math.max(ovr, 72)), ovr, 99);
      const pid = entry.id && !career.players[entry.id] ? entry.id : `patch-${career.season}-${createdSeq++}`;
      const minSal = getKboMinSalaryBillion(career.season);
      const annualSalary = entry.annualSalary !== undefined ? Number(entry.annualSalary.toFixed(2)) : minSal;
      const newPlayer: Player = {
        id: pid,
        v18SourceId: entry.v18SourceId,
        permanentId: entry.permanentId ?? `KBO-PL-PATCH-${pid}`,
        kboOfficialId: entry.kboOfficialId,
        name: entry.name,
        teamId: entry.teamId,
        category: entry.category ?? '국내',
        nationality: entry.nationality ?? '한국',
        role,
        position: pos,
        pitchRole: role === '투수' ? entry.pitchRole ?? (pos === 'SP' ? '선발' : pos === 'CL' ? '마무리' : '중간') : undefined,
        age: clamp(Math.round(entry.age ?? 24), 18, 46),
        birthDate: entry.birthDate ?? null,
        ability: ovr,
        potential: pot,
        abilityStatus: '확정',
        form: 0,
        fatigue: 0,
        lastPitchedRound: 0,
        consecutiveAppearances: 0,
        rosterTier: entry.rosterTier ?? '2군',
        gameDayActive: (entry.rosterTier ?? '2군') === '1군',
        uniformNumber: entry.uniformNumber !== undefined ? Math.max(0, Math.round(entry.uniformNumber)) : undefined,
        throws: entry.throws ?? null,
        bats: entry.bats ?? null,
        school: entry.school ?? null,
        militaryStatus: entry.militaryStatus ?? '군필',
        licensedPhotoUrl: entry.licensedPhotoUrl,
        contract: {
          status: '확정',
          currency: (entry.category ?? '국내') === '외국인' ? 'USD' : 'KRW',
          years: 1,
          yearsRemaining: 1,
          startSeason: career.season,
          endSeason: career.season,
          annualSalary,
          signingBonus: 0,
          totalValue: annualSalary,
          note: `로스터 패치(${patch.meta.name}) 등록`,
        },
        injury: null,
        morale: '만족',
        trainingFocus: null,
        serviceYears: 0,
        clubTenureSeasons: 1,
        seasonRatingDelta: 0,
        lastEvaluatedAtTeamGames: career.gamesPlayed,
        stats: role === '타자' ? emptyBatterStats(false) : emptyPitcherStats(false),
        postseasonStats: role === '타자' ? emptyBatterStats(false) : emptyPitcherStats(false),
      };
      ensurePlayerPositionProficiencyInPlace(newPlayer);
      ensurePlayerOotpRatingsInPlace(newPlayer);
      reconcilePlayerOotpRatingsWithOvrPotInPlace(newPlayer);
      career.players[pid] = newPlayer;
      touchedTeams.add(entry.teamId);
      playersCreated += 1;
      if (newPlayer.licensedPhotoUrl) portraitsLinked += 1;
    }
  }
  enforceOvrPotInvariantInPlace(career.players);

  // 4-b) 해외파 한국인 선수 전용 패치 (overseas.json / overseas.csv / patch.json.overseasPlayers)
  for (const ovEntry of patch.overseasPlayers ?? []) {
    if (applyOverseasEntryToCareerInPlace(career, ovEntry, runtimeNameMap)) {
      overseasUpdated += 1;
    }
  }
  // 4-c) 이미 시즌 중/오프시즌에 MLB·NPB로 신규 진출한 KBO 선수(국내·외국인 포함)가
  //      players.json으로 개명된 경우 overseasPlayers / overseasReturnPool / mlbExports에도 이름 즉시 동기화
  const playerByPermId = new Map<string, Player>();
  for (const pl of Object.values(career.players)) {
    if (pl.permanentId) playerByPermId.set(normIdKey(pl.permanentId), pl);
  }
  for (const ov of career.amateurAndOverseas?.overseasPlayers ?? []) {
    const linked =
      (ov.sourceKboPlayerId ? career.players[ov.sourceKboPlayerId] : undefined) ??
      playerByPermId.get(normIdKey(ov.permanentId));
    if (linked && linked.name && linked.name !== ov.name) {
      recordHistoryNamePair(runtimeNameMap, ov.name, linked.name);
      ov.name = linked.name;
    }
  }
  for (const poolItem of career.overseasReturnPool ?? []) {
    const linked = poolItem.permanentId ? playerByPermId.get(normIdKey(poolItem.permanentId)) : undefined;
    if (linked && linked.name && linked.name !== poolItem.playerName) {
      poolItem.playerName = linked.name;
    }
  }
  for (const exp of career.mlbExports ?? []) {
    const linked = exp.permanentId ? playerByPermId.get(normIdKey(exp.permanentId)) : undefined;
    if (linked && linked.name && linked.name !== exp.playerName) {
      exp.playerName = linked.name;
    }
  }
  // 해외파 개명 직후 career.mlbExports 이름 동기화 및 중복 제거
  syncMlbExportsWithOverseasInPlace(career);

  // 5) ZIP 내 선수 프로필 사진 자동 매칭 연결
  //    (대용량 프로필 팩은 세이브 파일 비대화·임시 blob URL 저장을 피하기 위해 전역 패치 레지스트리에서 동적 표시)
  const hasPortraitAssets =
    Object.keys(patch.portraits).length > 0 ||
    Object.keys(patch.portraitBlobs ?? {}).length > 0;
  const shouldEmbedSmallDataUrls =
    !patch.portraitBlobs && patch.meta.portraitCount <= 30;
  if (hasPortraitAssets) {
    for (const p of Object.values(career.players)) {
      const hit = lookupPortraitInPatchPackage(patch, p);
      if (hit.matched) {
        if (shouldEmbedSmallDataUrls && hit.dataUrl && !p.editorPhoto) {
          p.licensedPhotoUrl = hit.dataUrl;
        }
        portraitsLinked += 1;
      }
    }
  }

  // 6) 감독 · 코칭스태프 패치 (10개 구단 + 신생 + FA 감독/코치)
  //   자리(구단+보직)가 아니라 사람 기준으로 찾는다. 감독 교체·이적 뒤에 자리로 찾으면 엉뚱한 코치가 같은 이름이 되어 2명이 된다.
  type PatchCoach = CareerSave['coaches'][TeamId][number];
  type CoachHit = { coach: PatchCoach; teamId: TeamId | 'FA' };
  const renamedCoaches: { coach: PatchCoach; oldName: string; newName: string; teamId: TeamId | 'FA' }[] = [];
  const allCoachHits = (): CoachHit[] => [
    ...Object.entries(career.coaches ?? {}).flatMap(([tid, list]) =>
      Array.isArray(list) ? list.map((coach) => ({ coach, teamId: tid as TeamId })) : []
    ),
    ...(career.faCoaches ?? []).map((coach) => ({ coach, teamId: 'FA' as const })),
  ];
  const normCoachId = (id: string): string => id.replace(/^coach-/i, '');
  const normCoachName = (v: string | undefined): string =>
    (v ?? '').normalize('NFC').replace(/\s+/g, '').toLowerCase();
  const seedKeyOf = (c: PatchCoach): string =>
    c.formerPlayerPermanentId && !c.originalSeedName
      ? ''
      : normCoachName(resolveOriginalCoachSeedName(c, career) ?? '');
  const patchTargetNames = new Set(patch.coaches.map((ce) => normCoachName(ce.name)));

  const applyCoachEntry = (ce: RosterPatchCoachEntry, hit: CoachHit): void => {
    const { coach: target, teamId } = hit;
    const oldName = target.name;
    if (!target.originalSeedName && oldName) {
      target.originalSeedName = oldName;
    }
    target.name = ce.name;
    if (ce.ability !== undefined) target.ability = clamp(Math.round(ce.ability), 50, 99);
    if (ce.tacticalStyle) target.tacticalStyle = ce.tacticalStyle;
    if (oldName && oldName !== ce.name) {
      if (target.careerNote?.includes(oldName)) {
        target.careerNote = target.careerNote.split(oldName).join(ce.name);
      }
      renamedCoaches.push({ coach: target, oldName, newName: ce.name, teamId });
    }
    coachesUpdated += 1;
  };

  const slotEntries: RosterPatchCoachEntry[] = [];
  for (const ce of patch.coaches) {
    const matchKey = normCoachName(ce.matchName);
    const knownPerson = isKnownCoachSeedName(ce.matchName);
    const idKey = ce.id ? normCoachId(ce.id) : '';
    const slotScore = (h: CoachHit) =>
      (!ce.teamId || h.teamId === ce.teamId ? 2 : 0) + (!ce.role || h.coach.role === ce.role ? 1 : 0);
    const best = (list: CoachHit[]): CoachHit | undefined =>
      [...list].sort((a, b) => slotScore(b) - slotScore(a))[0];
    const hits = allCoachHits();

    const hit =
      // ① 원래 인물(처음 이름)이 같은 코치 — 지금 어느 구단·보직에 있든 같은 사람
      (matchKey ? best(hits.filter((h) => seedKeyOf(h.coach) === matchKey)) : undefined) ??
      // ② 같은 ID
      (idKey && !knownPerson ? best(hits.filter((h) => normCoachId(h.coach.id) === idKey)) : undefined) ??
      // ③ 현재 이름이 기존 이름과 같은 코치
      (matchKey && !knownPerson
        ? best(
            hits.filter(
              (h) =>
                (!ce.role || h.coach.role === ce.role) &&
                (normCoachName(h.coach.name) === matchKey || h.coach.id.endsWith(`-${ce.matchName}`))
            )
          )
        : undefined);
    if (hit) applyCoachEntry(ce, hit);
    // 게임이 아는 인물인데 지금 리그에 없으면 다른 사람에게 이름을 붙이지 않는다
    else if (!knownPerson) slotEntries.push(ce);
  }

  // ④ 사람을 특정할 단서가 없는 항목만 구단+보직 자리의 코치에게 적용
  for (const ce of slotEntries) {
    if (!ce.teamId) continue;
    const hits = allCoachHits();
    const newKey = normCoachName(ce.name);
    const hit =
      ce.teamId === 'FA'
        ? hits.find(
            (h) =>
              h.teamId === 'FA' && (!ce.role || h.coach.role === ce.role) && normCoachName(h.coach.name) === newKey
          )
        : ce.role
        ? hits.find((h) => h.teamId === ce.teamId && h.coach.role === ce.role)
        : undefined;
    if (!hit) continue;
    // 같은 이름의 코치가 다른 자리에 이미 있으면 두 사람의 이름을 맞바꿔 2명이 되지 않게 한다
    const twin = hits.find((h) => h.coach !== hit.coach && normCoachName(h.coach.name) === newKey);
    if (twin) {
      const freed =
        normCoachName(hit.coach.name) !== newKey ? hit.coach.name : (hit.coach.originalSeedName ?? hit.coach.name);
      if (normCoachName(freed) !== newKey) {
        if (!twin.coach.originalSeedName) twin.coach.originalSeedName = twin.coach.name;
        twin.coach.name = freed;
      }
    }
    applyCoachEntry(ce, hit);
  }

  // 감독·코치 이름이 바뀐 경우 같은 구단 스태프의 경력 메모(예: "이강찬 감독 보좌")도 함께 갱신 + FA 중복 복제본 정리
  if (renamedCoaches.length > 0) {
    const renamedActive = renamedCoaches.filter((r) => r.teamId !== 'FA');
    const renamedActiveSeeds = new Set(renamedActive.map((r) => seedKeyOf(r.coach) || normCoachName(r.oldName)));
    for (const { oldName, newName, teamId } of renamedCoaches) {
      // 잘못 붙어 있던 이름(다른 코치의 패치 이름)을 바로잡는 경우에는 그 이름의 기록·메모를 건드리지 않음
      if (patchTargetNames.has(normCoachName(oldName))) continue;
      recordHistoryNamePair(runtimeNameMap, oldName, newName);
      if (teamId === 'FA') continue;
      for (const mate of career.coaches?.[teamId] ?? []) {
        if (mate.careerNote?.includes(oldName)) {
          mate.careerNote = mate.careerNote.split(oldName).join(newName);
        }
      }
    }
    if (renamedActiveSeeds.size > 0 && Array.isArray(career.faCoaches)) {
      career.faCoaches = career.faCoaches.filter(
        (fc) => !renamedActiveSeeds.has(seedKeyOf(fc) || normCoachName(fc.name))
      );
    }
  }

  // 6-b) 영구결번 레전드 · 명예의 전당 · KPB 역대 공식 기록 아카이브 이름 동기화
  //   - players/overseas/coaches에서 이름이 바뀐 선수 + legends.json/records.json/brandingRules 명시 항목을 모두 반영
  const explicitHistory = extractPatchHistoryNames(patch);
  if (explicitHistory?.nameMap) {
    for (const [from, to] of Object.entries(explicitHistory.nameMap)) {
      recordHistoryNamePair(runtimeNameMap, from, to);
    }
  }
  const retiredOverrides = explicitHistory?.retiredNumberNames ?? {};
  const recordOverrides = explicitHistory?.recordHolderOverrides ?? {};
  const sortedRuntimeNameEntries = Object.entries(runtimeNameMap).sort(
    (a, b) => b[0].length - a[0].length
  );
  const hasAnyHistoryUpdates =
    sortedRuntimeNameEntries.length > 0 ||
    Object.keys(retiredOverrides).length > 0 ||
    Object.keys(recordOverrides).length > 0;

  if (hasAnyHistoryUpdates) {
    if (career.leagueHistory?.retiredNumbers?.length) {
      for (const rn of career.leagueHistory.retiredNumbers) {
        const directName = retiredOverrides[buildRetiredNumberOverrideKey(rn.teamId, rn.number)];
        const nextName = directName || applyCustomHistoryNameWithMap(rn.playerName, sortedRuntimeNameEntries);
        if (nextName && nextName !== rn.playerName) {
          recordHistoryNamePair(runtimeNameMap, rn.playerName, nextName);
          rn.playerName = nextName;
          historyNamesUpdated += 1;
        }
        if (rn.careerSummary) {
          const nextSummary = applyCustomHistoryNameWithMap(rn.careerSummary, sortedRuntimeNameEntries);
          if (nextSummary !== rn.careerSummary) rn.careerSummary = nextSummary;
        }
      }
    }

    // retiredNumbers 치환 결과까지 포함해 다시 정렬
    const finalNameEntries = Object.entries(runtimeNameMap).sort(
      (a, b) => b[0].length - a[0].length
    );

    if (career.leagueHistory?.hallOfFame?.length) {
      for (const h of career.leagueHistory.hallOfFame) {
        let directName: string | undefined;
        const matchedLegend = REAL_KBO_HISTORICAL_LEGENDS.find(
          (l) =>
            l.teamId === h.teamId &&
            l.uniformNumber !== undefined &&
            (h.playerId === `hof-${l.playerName}` || h.playerName === l.playerName)
        );
        if (matchedLegend?.uniformNumber !== undefined) {
          directName = retiredOverrides[buildRetiredNumberOverrideKey(matchedLegend.teamId, matchedLegend.uniformNumber)];
        }
        const nextName = directName || applyCustomHistoryNameWithMap(h.playerName, finalNameEntries);
        if (nextName && nextName !== h.playerName) {
          h.playerName = nextName;
          historyNamesUpdated += 1;
        }
        if (h.careerSummary) {
          const nextSummary = applyCustomHistoryNameWithMap(h.careerSummary, finalNameEntries);
          if (nextSummary !== h.careerSummary) h.careerSummary = nextSummary;
        }
      }
    }

    if (career.clubLegendsHof?.length) {
      for (const cl of career.clubLegendsHof) {
        const directName =
          cl.uniformNumber !== undefined
            ? retiredOverrides[buildRetiredNumberOverrideKey(cl.teamId, cl.uniformNumber)]
            : undefined;
        const nextName = directName || applyCustomHistoryNameWithMap(cl.playerName, finalNameEntries);
        if (nextName && nextName !== cl.playerName) {
          cl.playerName = nextName;
          historyNamesUpdated += 1;
        }
        if (cl.careerSummary) {
          const nextSummary = applyCustomHistoryNameWithMap(cl.careerSummary, finalNameEntries);
          if (nextSummary !== cl.careerSummary) cl.careerSummary = nextSummary;
        }
      }
    }

    if (career.leagueHistory?.clubRecords?.length) {
      for (const rec of career.leagueHistory.clubRecords) {
        const directHolder = recordOverrides[normalizeArchiveRecordLabelKey(rec.label)];
        const nextHolder = directHolder
          ? applyCustomHistoryNameWithMap(directHolder, finalNameEntries)
          : applyCustomHistoryNameWithMap(rec.holder, finalNameEntries);
        if (nextHolder && nextHolder !== rec.holder) {
          rec.holder = nextHolder;
          historyNamesUpdated += 1;
        }
      }
    }

    if (career.seasonHistory?.length) {
      for (const sh of career.seasonHistory) {
        if (sh.seasonMvpName) {
          sh.seasonMvpName = applyCustomHistoryNameWithMap(sh.seasonMvpName, finalNameEntries);
        }
        if (sh.ksMvpName) {
          sh.ksMvpName = applyCustomHistoryNameWithMap(sh.ksMvpName, finalNameEntries);
        }
        if (sh.hrLeader) {
          sh.hrLeader = applyCustomHistoryNameWithMap(sh.hrLeader, finalNameEntries);
        }
        if (sh.winsLeader) {
          sh.winsLeader = applyCustomHistoryNameWithMap(sh.winsLeader, finalNameEntries);
        }
      }
    }
  }

  // 7) 변경된 구단 라인업/로테이션/벤치 무결성 보정
  for (const tid of touchedTeams) {
    const ts = career.teams[tid];
    if (!ts) continue;
    const validIds = new Set(
      Object.values(career.players)
        .filter((p) => p.teamId === tid && p.rosterTier === '1군')
        .map((p) => p.id)
    );
    ts.lineupOrder = ts.lineupOrder.filter((id) => validIds.has(id));
    ts.rotationOrder = ts.rotationOrder.filter((id) => validIds.has(id));
    ts.bullpenOrder = ts.bullpenOrder.filter((id) => validIds.has(id));
    if (ts.lineupOrder.length < 9) {
      const opt = optimizeBattingLineup(career, tid);
      if (opt.lineupOrder.length === 9) {
        ts.lineupOrder = [...opt.lineupOrder];
        ts.lineupPositions = { ...opt.lineupPositions };
      }
    }
    if (ts.rotationOrder.length < 5) {
      const spCands = Object.values(career.players)
        .filter((p) => p.teamId === tid && p.rosterTier === '1군' && p.role === '투수' && !ts.rotationOrder.includes(p.id))
        .sort((a, b) => (a.position === 'SP' ? -1 : 1) - (b.position === 'SP' ? -1 : 1) || b.ability - a.ability);
      for (const sp of spCands) {
        if (ts.rotationOrder.length >= 5) break;
        ts.rotationOrder.push(sp.id);
      }
    }
    const starterSet = new Set(ts.lineupOrder);
    ts.benchOrder = Object.values(career.players)
      .filter((p) => p.teamId === tid && p.role === '타자' && p.rosterTier === '1군' && !starterSet.has(p.id))
      .sort((a, b) => b.ability - a.ability)
      .map((p) => p.id);
  }
  if (touchedTeams.size > 0) {
    reconcileAllTeamsLineupPositionsInPlace(career);
  }

  // 울산 선수 이름을 드래프트 후보·지명 선수에도 반영
  syncUlsanDraftIdentitiesInPlace(career);

  // 8) FA 입찰·이적 기록·뉴스 등에 따로 저장된 선수 이름도 새 이름으로 맞춤
  syncStoredPlayerNamesInPlace(career, [
    ...Object.entries(runtimeNameMap),
    ...patch.players.flatMap((e): [string, string][] => (e.matchName && e.name ? [[e.matchName, e.name]] : [])),
  ]);

  career.transactionLogs.unshift({
    id: `tx-roster-patch-${Date.now()}`,
    date: career.currentDate ?? `${career.season}-01-01`,
    type: '엔트리',
    teamId: career.playerTeamId,
    summary: `ZIP 로스터 패치 [${patch.meta.name} v${patch.meta.version}] 적용 완료`,
    detail: `구단 ${teamsUpdated}건 · 선수 수정 ${playersUpdated}명 · 신규 ${playersCreated}명${overseasUpdated > 0 ? ` · 해외파 ${overseasUpdated}명` : ''} · 코치 ${coachesUpdated}명${historyNamesUpdated > 0 ? ` · 레전드/기록 ${historyNamesUpdated}건` : ''} · 로고 ${logosUpdated}건 · 프로필 ${portraitsLinked}건`,
  });
  career.updatedAt = new Date().toISOString();

  return {
    patchName: patch.meta.name,
    teamsUpdated,
    playersUpdated,
    playersCreated,
    overseasUpdated,
    coachesUpdated,
    logosUpdated,
    portraitsLinked,
    ...(historyNamesUpdated > 0 ? { historyNamesUpdated } : {}),
    touchedTeams: [...touchedTeams],
  };
}

function dataUrlToBinary(dataUrl: string): { bytes: Uint8Array; ext: string } | null {
  const m = /^data:image\/([a-z0-9.+-]+)(?:;[^,]*)?;base64,(.+)$/i.exec(dataUrl.trim());
  if (!m) return null;
  const subType = m[1].toLowerCase();
  const ext =
    subType === 'jpeg' || subType === 'jpg'
      ? 'jpg'
      : subType === 'webp'
        ? 'webp'
        : subType === 'svg+xml' || subType === 'svg'
          ? 'svg'
          : 'png';
  const b64 = m[2];
  let bytes: Uint8Array;
  if (typeof Buffer !== 'undefined') {
    bytes = new Uint8Array(Buffer.from(b64, 'base64'));
  } else {
    const bin = atob(b64);
    bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) {
      bytes[i] = bin.charCodeAt(i);
    }
  }
  return { bytes, ext };
}

const TEAM_ID_TO_EXPORT_SLUG: Record<TeamId, string> = {
  LG: 'lg',
  두산: 'doosan',
  키움: 'kiwoom',
  한화: 'hanwha',
  SSG: 'ssg',
  삼성: 'samsung',
  NC: 'nc',
  KT: 'kt',
  롯데: 'lotte',
  KIA: 'kia',
  신생: 'expansion',
};

const TEAM_ID_TO_LOGO_CODE: Record<FuturesTeamId, string> = {
  LG: 'LG',
  두산: 'OB',
  키움: 'WO',
  한화: 'HH',
  SSG: 'SSG',
  삼성: 'SS',
  NC: 'NC',
  KT: 'KT',
  롯데: 'LT',
  KIA: 'KIA',
  신생: 'EXP',
  상무: 'SM',
  울산: 'UL',
};

const INAUGURATION_SCENE_TO_FILENAME: Record<InaugurationSceneKey, string> = {
  welcome: '01_welcome',
  announcement: '02_announcement',
  press: '03_press_conference',
  contract: '04_contract',
  stadium: '05_stadium',
  office: '06_gm_office',
};

export interface ExportRosterPatchZipOptions {
  name?: string;
  version?: string;
  author?: string;
  description?: string;
  career?: CareerSave | null;
  preGameEditorStore?: PreGameEditorStore | null;
  activePatch?: RosterPatchPackage | null;
  includeCareerRoster?: boolean;
}

export interface ExportRosterPatchZipResult {
  bytes: Uint8Array;
  fileName: string;
  teamCount: number;
  playerCount: number;
  overseasCount: number;
  coachCount: number;
  logoCount: number;
  stadiumImageCount: number;
  inaugurationImageCount: number;
  awardIconCount: number;
  hasClubSelectImage: boolean;
  historyNameCount: number;
  portraitCount: number;
  hasEditorStore: boolean;
}

/**
 * 현재 게임(세이브·프리게임 에디터·활성 패치)의 구단명·로스터·코치·로고·스타디움·취임식 설정을
 * 바로 배포·공유·재적용할 수 있는 표준 ZIP 로스터 패치로 내보냅니다.
 */
export function exportRosterPatchZipBytes(
  options: ExportRosterPatchZipOptions
): ExportRosterPatchZipResult {
  const { career, preGameEditorStore, activePatch, includeCareerRoster = true } = options;
  const files: { name: string; data: Uint8Array | string }[] = [];

  const patchName =
    options.name?.trim() ||
    activePatch?.meta.name ||
    (career?.label ? `${career.label} 커스텀 로스터 패치` : 'KPB 2027 커스텀 로스터 패치');
  const patchVersion = options.version?.trim() || activePatch?.meta.version || '1.0.0';
  const patchAuthor = options.author?.trim() || activePatch?.meta.author || career?.gmName || 'KPB GM 사용자';
  const patchDescription =
    options.description?.trim() ||
    activePatch?.meta.description ||
    'KPB GM 2027 게임 내 로스터·구단·에디터 설정에서 내보낸 공유용 ZIP 로스터 패치입니다.';

  // 1) 구단 오버라이드 취합 (activePatch -> preGameEditor -> career)
  const teams: Partial<Record<TeamId, RosterPatchTeamOverride>> = {};
  for (const tid of STANDARD_TEAM_IDS) {
    const patchOv = activePatch?.teams?.[tid];
    const editorName = preGameEditorStore?.clubNameOverrides?.[tid];
    const careerName = career?.customTeamNames?.[tid];
    const stadiumName =
      careerName?.stadium ??
      editorName?.stadium ??
      patchOv?.stadium ??
      career?.stadiumSystem?.stadiums?.[career.stadiumSystem.teamOps?.[tid]?.currentStadiumId ?? '']?.name;

    const merged: RosterPatchTeamOverride = {
      name: careerName?.name || editorName?.name || patchOv?.name || KBO_TEAMS[tid].name,
      shortName: careerName?.shortName || editorName?.shortName || patchOv?.shortName || KBO_TEAMS[tid].shortName,
      stadium: stadiumName || KBO_TEAMS[tid].stadium,
      primaryColor: patchOv?.primaryColor || KBO_TEAMS[tid].primaryColor,
      secondaryColor: patchOv?.secondaryColor || KBO_TEAMS[tid].secondaryColor,
      ...(patchOv?.englishName ? { englishName: patchOv.englishName } : {}),
    };
    teams[tid] = merged;
  }

  // 2) 선수 로스터 취합
  const players: RosterPatchPlayerEntry[] = [];
  if (career && includeCareerRoster) {
    for (const p of Object.values(career.players)) {
      if (p.rosterTier === '은퇴') continue;
      players.push({
        id: p.id,
        ...(p.v18SourceId ? { v18SourceId: p.v18SourceId } : {}),
        ...(p.permanentId ? { permanentId: p.permanentId } : {}),
        ...(p.kboOfficialId ? { kboOfficialId: p.kboOfficialId } : {}),
        teamId: p.teamId,
        name: p.name,
        role: p.role,
        position: p.position,
        ...(p.pitchRole ? { pitchRole: p.pitchRole } : {}),
        rosterTier: p.rosterTier,
        ...(p.uniformNumber !== undefined ? { uniformNumber: p.uniformNumber } : {}),
        age: p.age,
        ...(p.birthDate ? { birthDate: p.birthDate } : {}),
        ability: p.ability,
        potential: p.potential,
        annualSalary: p.contract?.annualSalary,
        category: p.category,
        nationality: p.nationality,
        ...(p.school ? { school: p.school } : {}),
        ...(p.throws ? { throws: p.throws } : {}),
        ...(p.bats ? { bats: p.bats } : {}),
        militaryStatus: p.militaryStatus,
        ...(p.licensedPhotoUrl && !p.licensedPhotoUrl.startsWith('data:') && !p.licensedPhotoUrl.startsWith('blob:') && !/\/portraits\//i.test(p.licensedPhotoUrl)
          ? { licensedPhotoUrl: p.licensedPhotoUrl }
          : {}),
      });
    }
  } else if (activePatch?.players.length) {
    players.push(...activePatch.players);
  }

  // 2-b) 해외파 한국인 선수 취합
  const overseasPlayers: RosterPatchOverseasEntry[] = [];
  if (career && includeCareerRoster && career.amateurAndOverseas?.overseasPlayers?.length) {
    for (const ov of career.amateurAndOverseas.overseasPlayers) {
      overseasPlayers.push({
        permanentId: ov.permanentId,
        name: ov.name,
        ...(ov.birthDate ? { birthDate: ov.birthDate } : {}),
        birthYear: ov.birthYear,
        role: ov.role,
        position: ov.position,
        ability: ov.ability,
        potential: ov.potential,
        league: ov.league,
        clubName: ov.clubName,
        ...(ov.originalKboTeamId ? { originalKboTeamId: ov.originalKboTeamId } : {}),
      });
    }
  } else if (activePatch?.overseasPlayers?.length) {
    overseasPlayers.push(...activePatch.overseasPlayers);
  }

  // 3) 코칭스태프 취합 (10개 구단 + FA 감독/코치 + 프리게임 에디터 코치 패치 포함)
  const coaches: RosterPatchCoachEntry[] = [];
  if (career && includeCareerRoster) {
    for (const tid of STANDARD_TEAM_IDS) {
      for (const c of career.coaches?.[tid] ?? []) {
        coaches.push({
          id: c.id,
          teamId: tid,
          role: c.role,
          ...(c.originalSeedName ? { matchName: c.originalSeedName } : {}),
          name: c.name,
          ability: c.ability,
          tacticalStyle: c.tacticalStyle,
        });
      }
    }
    for (const fc of career.faCoaches ?? []) {
      coaches.push({
        id: fc.id,
        teamId: 'FA',
        role: fc.role,
        ...(fc.originalSeedName ? { matchName: fc.originalSeedName } : {}),
        name: fc.name,
        ability: fc.ability,
        tacticalStyle: fc.tacticalStyle,
      });
    }
  } else {
    if (activePatch?.coaches.length) {
      coaches.push(...activePatch.coaches);
    }
    for (const [coachId, cp] of Object.entries(preGameEditorStore?.coachPatches ?? {})) {
      if (!cp?.name) continue;
      const existingIdx = coaches.findIndex((x) => x.id === coachId);
      const entry: RosterPatchCoachEntry = {
        id: coachId,
        teamId: cp.teamId,
        name: cp.name,
        ...(cp.ability !== undefined ? { ability: cp.ability } : {}),
      };
      if (existingIdx >= 0) coaches[existingIdx] = { ...coaches[existingIdx], ...entry };
      else coaches.push(entry);
    }
  }

  // 4) 구단 로고 취합 (activePatch -> preGameEditor -> career)
  const mergedLogos: CustomTeamLogoMap = {
    ...(activePatch?.clubLogos ?? {}),
    ...(preGameEditorStore?.clubLogoOverrides ?? {}),
    ...(career?.customTeamLogos ?? {}),
  };
  let logoCount = 0;
  for (const [tidRaw, dataUrl] of Object.entries(mergedLogos)) {
    if (!dataUrl) continue;
    const bin = dataUrlToBinary(dataUrl);
    if (!bin) continue;
    const code = TEAM_ID_TO_LOGO_CODE[tidRaw as FuturesTeamId] ?? tidRaw;
    files.push({ name: `logos/${code}.${bin.ext}`, data: bin.bytes });
    logoCount += 1;
  }

  // 4-b) 해외 구단 이름·로고 (활성 패치에 포함된 경우)
  if (activePatch?.overseasClubs && Object.keys(activePatch.overseasClubs).length > 0) {
    files.push({ name: 'overseas_clubs.json', data: JSON.stringify(activePatch.overseasClubs, null, 2) });
  }
  for (const [clubKey, dataUrl] of Object.entries(activePatch?.overseasClubLogos ?? {})) {
    const bin = dataUrlToBinary(dataUrl);
    if (bin) files.push({ name: `logos/overseas/${clubKey}.${bin.ext}`, data: bin.bytes });
  }

  // 5) 스타디움 이미지 (활성 패치에 포함된 경우)
  let stadiumImageCount = 0;
  if (activePatch?.stadiumImages) {
    for (const [tidRaw, slots] of Object.entries(activePatch.stadiumImages)) {
      if (!slots) continue;
      const slug = TEAM_ID_TO_EXPORT_SLUG[tidRaw as TeamId] ?? tidRaw;
      for (const [slot, dataUrl] of Object.entries(slots)) {
        if (!dataUrl) continue;
        const bin = dataUrlToBinary(dataUrl);
        if (!bin) continue;
        files.push({ name: `stadiums/${slug}/${slot}.${bin.ext}`, data: bin.bytes });
        stadiumImageCount += 1;
      }
    }
  }

  // 6) 단장 취임식 이미지 & 설정 (활성 패치에 포함된 경우)
  let inaugurationImageCount = 0;
  if (activePatch?.inaugurationImages) {
    const inaugMeta: Record<string, { focus?: Partial<Record<InaugurationSceneKey, [number, number]>>; stamp?: [number, number] }> = {};
    for (const [tidRaw, club] of Object.entries(activePatch.inaugurationImages)) {
      if (!club) continue;
      const slug = TEAM_ID_TO_EXPORT_SLUG[tidRaw as TeamId] ?? tidRaw;
      for (const scene of INAUGURATION_SCENE_KEYS) {
        const dataUrl = club.scenes?.[scene];
        if (!dataUrl) continue;
        const bin = dataUrlToBinary(dataUrl);
        if (!bin) continue;
        files.push({
          name: `inauguration/${slug}/${INAUGURATION_SCENE_TO_FILENAME[scene]}.${bin.ext}`,
          data: bin.bytes,
        });
        inaugurationImageCount += 1;
      }
      if (club.focus || club.stamp) {
        inaugMeta[slug] = {
          ...(club.focus ? { focus: club.focus } : {}),
          ...(club.stamp ? { stamp: club.stamp } : {}),
        };
      }
    }
    if (Object.keys(inaugMeta).length > 0) {
      files.push({ name: 'inauguration.json', data: JSON.stringify(inaugMeta, null, 2) });
    }
  }

  // 6-b) 트로피 · 골든글러브 · 올스타 · 업적 · MVP · 신인왕 · 리그 로고 커스텀 아이콘
  let awardIconCount = 0;
  if (activePatch?.awardIcons) {
    for (const key of AWARD_ICON_KEYS) {
      const dataUrl = activePatch.awardIcons[key];
      if (!dataUrl) continue;
      const bin = dataUrlToBinary(dataUrl);
      if (!bin) continue;
      files.push({ name: `awards/${AWARD_ICON_EXPORT_FILENAMES[key]}.${bin.ext}`, data: bin.bytes });
      awardIconCount += 1;
    }
  }

  // 6-c) 새 게임 구단 선택 배너(CHOOSE YOUR CLUB) 이미지
  let hasClubSelectImage = false;
  if (activePatch?.clubSelectImage) {
    const bin = dataUrlToBinary(activePatch.clubSelectImage);
    if (bin) {
      files.push({ name: `cinematics/gmflow/choose-your-club.${bin.ext}`, data: bin.bytes });
      hasClubSelectImage = true;
    }
  }

  // 7) 소규모 Data URL 프로필 사진 (대용량 Blob 팩은 용량 폭증 방지를 위해 별도 보관)
  let portraitCount = 0;
  if (activePatch?.portraits) {
    const exportedPortraitPaths = new Set<string>();
    for (const [key, dataUrl] of Object.entries(activePatch.portraits)) {
      if (!dataUrl) continue;
      const bin = dataUrlToBinary(dataUrl);
      if (!bin) continue;
      let filePath: string;
      if (key.startsWith('path::')) {
        filePath = `portraits/${key.slice('path::'.length)}.${bin.ext}`;
      } else if (key.startsWith('name::')) {
        filePath = `portraits/${key.slice('name::'.length)}.${bin.ext}`;
      } else if (key.includes('::')) {
        const [teamPart, stemPart] = key.split('::');
        const code = TEAM_ID_TO_LOGO_CODE[teamPart as TeamId] ?? teamPart;
        filePath = `portraits/${code}/${stemPart}.${bin.ext}`;
      } else {
        filePath = `portraits/${key}.${bin.ext}`;
      }
      if (exportedPortraitPaths.has(filePath)) continue;
      exportedPortraitPaths.add(filePath);
      files.push({ name: filePath, data: bin.bytes });
      portraitCount += 1;
    }
  }

  // 8) 프리게임 에디터 수정 내역
  let hasEditorStore = false;
  const editorCandidate = preGameEditorStore ?? activePatch?.preGameEditorStore;
  if (editorCandidate) {
    const changeCount =
      Object.keys(editorCandidate.playerPatches ?? {}).length +
      (editorCandidate.createdPlayers?.length ?? 0) +
      Object.keys(editorCandidate.overseasPatches ?? {}).length +
      Object.keys(editorCandidate.overseasReturnedToKbo ?? {}).length +
      Object.keys(editorCandidate.clubCashOverrides ?? {}).length +
      Object.keys(editorCandidate.clubBudgetCapOverrides ?? {}).length +
      Object.keys(editorCandidate.clubFacilityOverrides ?? {}).length +
      Object.keys(editorCandidate.clubTicketPolicyOverrides ?? {}).length +
      Object.keys(editorCandidate.clubKrwUnpaidOverrides ?? {}).length +
      Object.keys(editorCandidate.clubLogoOverrides ?? {}).length +
      Object.keys(editorCandidate.clubNameOverrides ?? {}).length +
      Object.keys(editorCandidate.coachPatches ?? {}).length +
      (editorCandidate.gmDismissalDisabled ? 1 : 0) +
      ((editorCandidate.maxMlbPostingsPerSeason ?? 1) > 1 ? 1 : 0);
    if (changeCount > 0) {
      const cleanEditor = { ...editorCandidate, history: [] };
      files.push({ name: 'editor_store.json', data: JSON.stringify(cleanEditor, null, 2) });
      hasEditorStore = true;
    }
  }

  // 9) patch.json / teams.json / players.json / coaches.json / README.txt
  const manifest = {
    name: patchName,
    version: patchVersion,
    author: patchAuthor,
    description: patchDescription,
    exportedAt: new Date().toISOString(),
    ...(activePatch?.disableVirtualBranding !== undefined
      ? { disableVirtualBranding: activePatch.disableVirtualBranding }
      : {}),
    ...(activePatch?.brandingRules?.length ? { brandingRules: activePatch.brandingRules } : {}),
  };
  files.unshift({ name: 'patch.json', data: JSON.stringify(manifest, null, 2) });
  files.push({ name: 'teams.json', data: JSON.stringify(teams, null, 2) });
  if (players.length > 0) {
    files.push({ name: 'players.json', data: JSON.stringify(players, null, 2) });
  }
  if (overseasPlayers.length > 0) {
    files.push({ name: 'overseas.json', data: JSON.stringify(overseasPlayers, null, 2) });
  }
  if (coaches.length > 0) {
    files.push({ name: 'coaches.json', data: JSON.stringify(coaches, null, 2) });
  }

  // 9-b) 영구결번 레전드 · KPB 역대 공식 기록 아카이브 내보내기 (legends.json)
  const exportedRetiredNumbers =
    career?.leagueHistory?.retiredNumbers?.length
      ? career.leagueHistory.retiredNumbers.map((rn) => {
          const canonical = HISTORICAL_LEGEND_BY_TEAM_NUM.get(
            buildRetiredNumberOverrideKey(rn.teamId, rn.number)
          );
          return {
            teamId: rn.teamId,
            number: rn.number,
            ...(canonical && canonical !== rn.playerName ? { matchName: canonical } : {}),
            name: rn.playerName,
          };
        })
      : REAL_KBO_HISTORICAL_LEGENDS.filter((l) => l.uniformNumber !== undefined).map((l) => {
          const key = buildRetiredNumberOverrideKey(l.teamId, l.uniformNumber!);
          const patched = activePatch?.retiredNumberNames?.[key] ?? activePatch?.historyNameMap?.[l.playerName];
          return {
            teamId: l.teamId,
            number: l.uniformNumber!,
            matchName: l.playerName,
            name: patched || l.playerName,
          };
        });
  const exportedRecords =
    career?.leagueHistory?.clubRecords?.length
      ? career.leagueHistory.clubRecords.map((rec) => ({
          label: rec.label,
          holder: rec.holder,
        }))
      : KBO_OFFICIAL_ALL_TIME_RECORDS_2026.map((rec) => ({
          label: rec.label,
          holder:
            activePatch?.recordHolderOverrides?.[normalizeArchiveRecordLabelKey(rec.label)] ??
            rec.holder,
        }));
  const exportedLegendsPayload = {
    retiredNumbers: exportedRetiredNumbers,
    records: exportedRecords,
    ...(activePatch?.historyNameMap && Object.keys(activePatch.historyNameMap).length > 0
      ? { nameMap: activePatch.historyNameMap }
      : {}),
  };
  files.push({ name: 'legends.json', data: JSON.stringify(exportedLegendsPayload, null, 2) });
  const historyNameCount = exportedRetiredNumbers.length + exportedRecords.length;

  const readme = [
    `=== ${patchName} (v${patchVersion}) ===`,
    `내보내기 시각: ${manifest.exportedAt}`,
    '',
    `- 구단 설정: ${Object.keys(teams).length}개 구단`,
    `- 선수 로스터(외국인 포함): ${players.length}명`,
    `- 해외파 한국인 선수: ${overseasPlayers.length}명`,
    `- 코칭스태프: ${coaches.length}명`,
    `- 구단 로고: ${logoCount}개`,
    `- 스타디움 이미지: ${stadiumImageCount}장`,
    `- 단장 취임식 장면: ${inaugurationImageCount}장`,
    `- 시상·배지 아이콘: ${awardIconCount}종`,
    `- 구단 선택 배너: ${hasClubSelectImage ? '포함' : '없음'}`,
    `- 영구결번·역대 기록(legends.json): ${historyNameCount}건`,
    `- 프로필 사진: ${portraitCount}장`,
    `- 프리게임 에디터 설정: ${hasEditorStore ? '포함' : '없음'}`,
    '',
    '적용 방법: KPB GM 2027 게임 내 [설정] 또는 [환경 설정 · 인게임 에디터]의 "로스터 패치 (.zip)" 영역에 이 ZIP 파일을 넣으세요.',
  ].join('\n');
  files.push({ name: 'README.txt', data: readme });

  const safeFileBase = patchName.replace(/[\\/:*?"<>|]+/g, '_').replace(/\s+/g, '_').slice(0, 48) || 'KPB_roster_patch';
  return {
    bytes: createZipBytes(files),
    fileName: `${safeFileBase}.zip`,
    teamCount: Object.keys(teams).length,
    playerCount: players.length,
    overseasCount: overseasPlayers.length,
    coachCount: coaches.length,
    logoCount,
    stadiumImageCount,
    inaugurationImageCount,
    awardIconCount,
    hasClubSelectImage,
    historyNameCount,
    portraitCount,
    hasEditorStore,
  };
}

/**
 * 사용자가 바로 수정해 재압축할 수 있는 샘플 로스터 패치 ZIP 바이트 생성
 */
export function buildSampleRosterPatchZip(): Uint8Array {
  const sampleManifest = {
    name: 'KPB 2027 커스텀 로스터 패치 샘플',
    version: '1.0.0',
    author: '커뮤니티 제작자',
    description: '구단명·구장명·선수 로스터·코치·로고·프로필 사진을 ZIP 한 파일로 일괄 적용하는 샘플 패키지입니다.',
    disableVirtualBranding: false,
  };

  const sampleTeams = {
    LG: { name: '서울 듀오스', shortName: '듀오스', stadium: '서울 한강 볼파크' },
    한화: { name: '대전 호크스', shortName: '호크스', stadium: '대전 호크스 파크' },
  };

  const samplePlayers = [
    {
      teamId: 'LG',
      name: '김커스텀',
      role: '타자',
      position: 'SS',
      rosterTier: '1군',
      uniformNumber: 97,
      age: 23,
      birthDate: '2004-05-12',
      ability: 78,
      potential: 86,
      annualSalary: 2.5,
      category: '국내',
      nationality: '한국',
      handedness: '우투좌타',
    },
  ];

  const sampleCsv = [
    'teamId,name,role,position,rosterTier,uniformNumber,age,birthDate,ability,potential,annualSalary,category,nationality',
    '한화,박샘플,투수,SP,1군,98,22,2005-03-19,76,88,1.8,국내,한국',
  ].join('\n');

  const sampleOverseas = [
    {
      permanentId: 'KBO-OVR-0001',
      matchName: '이정휘',
      name: '이정후',
      birthDate: '1998-08-20',
    },
  ];

  const sampleCoaches = [
    {
      teamId: 'LG',
      role: '감독',
      name: '이감독',
      age: 54,
      ability: 84,
    },
  ];

  const sampleLegends = {
    retiredNumbers: [
      { teamId: '삼성', number: 36, matchName: '이승열', name: '이승엽' },
      { teamId: 'KIA', number: 18, matchName: '선동연', name: '선동열' },
      { teamId: '한화', number: 21, matchName: '송진욱', name: '송진우' },
    ],
    records: [
      { label: 'KBO 통산 최다 홈런', holder: '최정 (SSG · 현역)' },
      { label: '한 시즌 최다 홈런', holder: '이승엽 (삼성)' },
    ],
    nameMap: {
      이승열: '이승엽',
      선동연: '선동열',
    },
  };

  const readme = [
    '=== KPB GM 2027 로스터 패치 ZIP 제작 가이드 ===',
    '',
    '1. 지원 파일 목록 (필요한 파일만 넣어 ZIP으로 압축하면 됩니다)',
    '  - patch.json (또는 manifest.json): 패치 이름/버전/작성자/설명 및 브랜딩 옵션',
    '  - teams.json (또는 clubs.json): 구단명(name), 약칭(shortName), 구장명(stadium), 팀 컬러',
    '  - players.json 또는 players.csv (foreign.json 포함): 국내·외국인·아시아쿼터 선수 능력치·포지션·소속팀·이름 변경 및 신규 등록 (id / matchName / birthDate 자동 매칭)',
    '  - overseas.json 또는 overseas.csv: 해외파 한국인 선수 이름·소속·능력치 수정 (permanentId 예: KBO-OVR-0001 또는 matchName / birthDate 매칭)',
    '  - coaches.json / coaches.csv / managers.json (또는 teams.json의 manager 필드): 10개 구단·FA 감독 및 코치 이름·능력치 수정 (id / matchName / 구단+보직 자동 매칭)',
    '  - legends.json / retired_numbers.json / records.json / archive.json (또는 영구결번.json · 역대기록.json · CSV): 영구결번 레전드 및 KPB 역대 공식 기록 아카이브 이름 수정 (현역/코치 이름 변경 시에도 아카이브 자동 연동)',
    '  - logos/{팀코드}.png|svg|webp: 구단 로고 (예: logos/LG.png, logos/HH.png, logos/OB.png)',
    '  - overseas_clubs.json (또는 overseas_clubs.csv): 해외 구단(MLB/APB · NPB/JPB) 이름(name)·영문명(englishName)·약자(abbr)·색상 변경',
    '      (이 샘플에 들어 있는 전체 구단 목록에서 바꿀 구단의 값만 고치면 됩니다. 값이 그대로인 구단은 무시됩니다)',
    '  - logos/overseas/{구단명 또는 약자}.png|svg|webp|jpg: 해외 구단 로고 (예: logos/overseas/DTM.png, logos/overseas/오사카 뱅갈스.png · logos/mlb/, logos/npb/ 폴더도 인식)',
    '  - portraits/{팀코드}/{선수명}.png 또는 portraits/{선수ID}.png: 선수 프로필 사진',
    '  - public_portraits/ (또는 kbo/*, ulsan/*, virtual/rookies/*, virtual-team/*): 대용량 통합 프로필 폴더 그대로 압축 지원',
    '  - inauguration/{구단}/01_welcome.webp … 06_gm_office.webp: 단장 취임식 장면 이미지',
    '      (구단 폴더: lg, doosan, hanwha, kia, kiwoom, kt, lotte, nc, samsung, ssg 또는 팀 코드)',
    '      (장면: 01 구단 부임 · 02 공식 발표 · 03 기자회견 · 04 계약 체결 · 05 홈구장 · 06 단장실, png/jpg/webp)',
    '      (상위 폴더 이름에 "취임식"이 들어가도 인식 · 넣은 장면만 바뀌고 나머지는 기본 이미지 사용)',
    '  - inauguration.json (선택): 구단별 장면 초점·계약 도장 위치 조정',
    '      예) { "lg": { "focus": { "welcome": [0.64, 0.5] }, "stamp": [0.3, 0.76] } }',
    '  - stadiums/{구단}/{existing|new-1|new-2|new-3}.{jpg|png|webp}: 구단별 스타디움 이미지 교체',
    '      (예: stadiums/lg/existing.jpg, stadiums/lotte/new-1.jpg, 또는 stadiums/LG.jpg 1장 단축형)',
    '      (상위 폴더 이름에 "구장" 또는 "스타디움"이 들어가도 자동 인식 · 신생 구단은 expansion/base-1~3, new-1~3)',
    '  - choose-your-club.{webp|png|jpg} (또는 cinematics/gmflow/choose-your-club.* · ui/choose-your-club.* · 구단선택.*): 새 게임 구단 선택(CHOOSE YOUR CLUB) 배너 이미지 교체',
    '',
    '2. 팀 코드 안내',
    '  LG / 두산(OB) / 키움(WO) / 한화(HH) / SSG(SK) / 삼성(SS) / NC / KT / 롯데(LT) / KIA(HT)',
    '',
    '3. 적용 방법',
    '  게임 내 [설정] 또는 [환경 설정 · 인게임 에디터]의 "로스터 패치 (.zip)" 영역에 ZIP 파일을 넣으세요.',
    '  - 새 게임 기본 로스터 자동 반영',
    '  - 진행 중인 세이브 즉시 적용 및 언제든 기본값 원복 가능',
  ].join('\n');

  return createZipBytes([
    { name: 'patch.json', data: JSON.stringify(sampleManifest, null, 2) },
    { name: 'teams.json', data: JSON.stringify(sampleTeams, null, 2) },
    { name: 'players.json', data: JSON.stringify(samplePlayers, null, 2) },
    { name: 'overseas.json', data: JSON.stringify(sampleOverseas, null, 2) },
    { name: 'overseas_clubs.json', data: JSON.stringify(buildOverseasClubTemplate(), null, 2) },
    { name: 'players_sample.csv', data: sampleCsv },
    { name: 'coaches.json', data: JSON.stringify(sampleCoaches, null, 2) },
    { name: 'legends.json', data: JSON.stringify(sampleLegends, null, 2) },
    { name: 'README.txt', data: readme },
  ]);
}
