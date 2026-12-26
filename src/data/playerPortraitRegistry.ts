import { Player, TeamId } from '../types/kbo';
import { resolvePublicAssetUrl } from '../utils/assetUrl';
import {
  lookupCustomPatchPortraitByKeys,
  lookupCustomPatchPortraitByPath,
} from '../utils/customPortraitRegistry';
import {
  BUNDLED_REAL_PLAYER_PORTRAITS,
  KBO_OFFICIAL_ID_TO_PORTRAIT_PID,
} from './licensedRealPortraits';

export type PortraitUniformKey = TeamId | '상무' | '울산' | 'FA' | 'RETIRED';

export interface ClubUniformPalette {
  key: PortraitUniformKey;
  label: string;
  capCrown: string;
  capBrim: string;
  capLogoText: string;
  capLogoColor: string;
  jerseyBase: string;
  jerseyPiping: string;
  jerseyPinstripe?: string;
  jerseyRaglan?: string;
  undershirt: string;
  bgFrom: string;
  bgTo: string;
  accent: string;
}

/**
 * KBO 10개 구단 + 상무 피닉스 + FA/은퇴 공식 유니폼·모자 컬러 팔레트
 * - 트레이드 및 FA 이적 시 player.teamId 변경만으로 즉시 구단 모자·유니폼 자동 전환
 */
export const CLUB_UNIFORM_PALETTES: Record<PortraitUniformKey, ClubUniformPalette> = {
  LG: {
    key: 'LG',
    label: 'LG 트윈스',
    capCrown: '#18181b',
    capBrim: '#a50034',
    capLogoText: 'SD',
    capLogoColor: '#ffffff',
    jerseyBase: '#f8fafc',
    jerseyPiping: '#a50034',
    jerseyPinstripe: '#334155',
    undershirt: '#18181b',
    bgFrom: '#3b0a18',
    bgTo: '#111827',
    accent: '#c30452',
  },
  한화: {
    key: '한화',
    label: '한화 이글스',
    capCrown: '#111827',
    capBrim: '#f37321',
    capLogoText: 'DH',
    capLogoColor: '#f37321',
    jerseyBase: '#fafaf9',
    jerseyPiping: '#f37321',
    jerseyRaglan: '#1f2937',
    undershirt: '#111827',
    bgFrom: '#431407',
    bgTo: '#0f172a',
    accent: '#f37321',
  },
  삼성: {
    key: '삼성',
    label: '삼성 라이온즈',
    capCrown: '#074ca1',
    capBrim: '#053b7e',
    capLogoText: 'DL',
    capLogoColor: '#ffffff',
    jerseyBase: '#f8fafc',
    jerseyPiping: '#074ca1',
    jerseyRaglan: '#074ca1',
    undershirt: '#074ca1',
    bgFrom: '#0c2d5e',
    bgTo: '#0f172a',
    accent: '#2563eb',
  },
  KIA: {
    key: 'KIA',
    label: 'KIA 타이거즈',
    capCrown: '#111827',
    capBrim: '#ea0029',
    capLogoText: 'GP',
    capLogoColor: '#ea0029',
    jerseyBase: '#f8fafc',
    jerseyPiping: '#ea0029',
    undershirt: '#111827',
    bgFrom: '#450a0a',
    bgTo: '#111827',
    accent: '#ea0029',
  },
  두산: {
    key: '두산',
    label: '두산 베어스',
    capCrown: '#131230',
    capBrim: '#131230',
    capLogoText: 'SG',
    capLogoColor: '#ffffff',
    jerseyBase: '#f8fafc',
    jerseyPiping: '#131230',
    undershirt: '#131230',
    bgFrom: '#1e1b4b',
    bgTo: '#0f172a',
    accent: '#ed1c24',
  },
  SSG: {
    key: 'SSG',
    label: 'SSG 랜더스',
    capCrown: '#ce0e2d',
    capBrim: '#9f0a22',
    capLogoText: 'IE',
    capLogoColor: '#fef08a',
    jerseyBase: '#fffbeb',
    jerseyPiping: '#ce0e2d',
    undershirt: '#ce0e2d',
    bgFrom: '#4c0519',
    bgTo: '#18181b',
    accent: '#ce0e2d',
  },
  KT: {
    key: 'KT',
    label: 'KT 위즈',
    capCrown: '#111111',
    capBrim: '#111111',
    capLogoText: 'SW',
    capLogoColor: '#ef4444',
    jerseyBase: '#f8fafc',
    jerseyPiping: '#111111',
    jerseyRaglan: '#18181b',
    undershirt: '#111111',
    bgFrom: '#27272a',
    bgTo: '#09090b',
    accent: '#eb1c24',
  },
  롯데: {
    key: '롯데',
    label: '롯데 자이언츠',
    capCrown: '#041e42',
    capBrim: '#d00f31',
    capLogoText: 'BT',
    capLogoColor: '#ffffff',
    jerseyBase: '#f8fafc',
    jerseyPiping: '#041e42',
    jerseyPinstripe: '#1e3a5f',
    undershirt: '#041e42',
    bgFrom: '#0c2340',
    bgTo: '#0f172a',
    accent: '#d00f31',
  },
  NC: {
    key: 'NC',
    label: 'NC 다이노스',
    capCrown: '#071d3d',
    capBrim: '#1d467d',
    capLogoText: 'CR',
    capLogoColor: '#c7a079',
    jerseyBase: '#f8fafc',
    jerseyPiping: '#1d467d',
    undershirt: '#071d3d',
    bgFrom: '#0c2548',
    bgTo: '#0f172a',
    accent: '#315288',
  },
  키움: {
    key: '키움',
    label: '키움 히어로즈',
    capCrown: '#570514',
    capBrim: '#420410',
    capLogoText: 'GD',
    capLogoColor: '#ffffff',
    jerseyBase: '#f8fafc',
    jerseyPiping: '#570514',
    undershirt: '#570514',
    bgFrom: '#3b0712',
    bgTo: '#18181b',
    accent: '#820024',
  },
  상무: {
    key: '상무',
    label: '상무 피닉스',
    capCrown: '#1e293b',
    capBrim: '#b45309',
    capLogoText: 'SM',
    capLogoColor: '#fde68a',
    jerseyBase: '#f8fafc',
    jerseyPiping: '#b45309',
    undershirt: '#1e293b',
    bgFrom: '#1e293b',
    bgTo: '#0f172a',
    accent: '#d97706',
  },
  울산: {
    key: '울산',
    label: '울산 웨일즈',
    capCrown: '#18181b',
    capBrim: '#09090b',
    capLogoText: 'W',
    capLogoColor: '#ffffff',
    jerseyBase: '#f8fafc',
    jerseyPiping: '#18181b',
    undershirt: '#18181b',
    bgFrom: '#27272a',
    bgTo: '#09090b',
    accent: '#18181b',
  },
  FA: {
    key: 'FA',
    label: 'FA · 자유계약',
    capCrown: '#334155',
    capBrim: '#1e293b',
    capLogoText: 'KPB',
    capLogoColor: '#e2e8f0',
    jerseyBase: '#f1f5f9',
    jerseyPiping: '#475569',
    undershirt: '#334155',
    bgFrom: '#334155',
    bgTo: '#0f172a',
    accent: '#64748b',
  },
  RETIRED: {
    key: 'RETIRED',
    label: '은퇴 레전드',
    capCrown: '#292524',
    capBrim: '#78350f',
    capLogoText: '★',
    capLogoColor: '#fbbf24',
    jerseyBase: '#fafaf9',
    jerseyPiping: '#b45309',
    undershirt: '#292524',
    bgFrom: '#451a03',
    bgTo: '#0c0a09',
    accent: '#d97706',
  },
  신생: {
    key: '신생',
    label: '제11구단 신생 클럽',
    capCrown: '#0f172a',
    capBrim: '#0ea5e9',
    capLogoText: 'EX',
    capLogoColor: '#f59e0b',
    jerseyBase: '#f8fafc',
    jerseyPiping: '#0ea5e9',
    undershirt: '#0f172a',
    bgFrom: '#0c4a6e',
    bgTo: '#0f172a',
    accent: '#0ea5e9',
  },
};

export interface LicensedRealPortraitEntry {
  url: string;
  credit: string;
  license: string;
  sourceUrl?: string;
  isTransparent?: boolean;
}

/**
 * 사용 권한이 공식 확보된 실존 KBO 선수 프로필 사진 레지스트리
 * - 키: 영구 ID(permanentId) 또는 KBO 공식 ID(kboOfficialId)
 * - Wikimedia Commons 오픈 라이선스(CC BY / CC BY-SA / CC0 / Public Domain) 검증 이미지가
 *   구단별 폴더(public/portraits/kbo/{LG,HH,SSG,SS,NC,KT,LT,KIA,OB,WO}/)에 로컬 저장되어 자동 매칭됩니다.
 * - FA·트레이드 이적 이후에도 permanentId 기준으로 동일 선수의 실제 사진이 유지됩니다.
 */
export const LICENSED_REAL_PLAYER_PORTRAITS: Record<string, LicensedRealPortraitEntry> =
  BUNDLED_REAL_PLAYER_PORTRAITS;

/**
 * 해외파·해외직행 주요 실존 선수의 영구 ID 보조 매핑 (기존 세이브 호환성 보장)
 */
const VERIFIED_OVERSEAS_NAME_TO_PORTRAIT_PID: Record<string, string> = {
  이정휘: 'KBO-OVR-0001',
  김하승: 'KBO-OVR-0002',
  김혜승: 'KBO-OVR-0003',
  배지훈: 'KBO-OVR-0005',
  장현섭: 'KBO-OVR-0006',
  심준식: 'KBO-OVR-0007',
  엄형철: 'KBO-OVR-0008',
  송성민: 'KBO-OVR-0009',
  박효진: 'KBO-OVR-0010',
};

const TEAM_ID_TO_PORTRAIT_FOLDER: Record<TeamId, string> = {
  LG: 'LG',
  한화: 'HH',
  SSG: 'SSG',
  삼성: 'SS',
  NC: 'NC',
  KT: 'KT',
  롯데: 'LT',
  KIA: 'KIA',
  두산: 'OB',
  키움: 'WO',
  신생: 'EXP',
};

interface PortraitNameIndex {
  byFolderAndName: Map<string, LicensedRealPortraitEntry>;
  uniqueByName: Map<string, LicensedRealPortraitEntry>;
}

let cachedPortraitNameIndex: PortraitNameIndex | null = null;

function getPortraitNameIndex(): PortraitNameIndex {
  if (cachedPortraitNameIndex) return cachedPortraitNameIndex;
  const byFolderAndName = new Map<string, LicensedRealPortraitEntry>();
  const byNameList = new Map<string, LicensedRealPortraitEntry[]>();

  for (const entry of Object.values(BUNDLED_REAL_PLAYER_PORTRAITS)) {
    const cleanUrl = entry.url.split('?')[0];
    const m = cleanUrl.match(/\/portraits\/kbo\/([^/]+)\/([^/]+)\.(png|jpg|jpeg|webp)$/i);
    if (!m) continue;
    const folder = m[1];
    const name = m[2].trim();
    if (!name) continue;
    const folderKey = `${folder}::${name}`;
    if (!byFolderAndName.has(folderKey)) {
      byFolderAndName.set(folderKey, entry);
    }
    const list = byNameList.get(name) ?? [];
    list.push(entry);
    byNameList.set(name, list);
  }

  const uniqueByName = new Map<string, LicensedRealPortraitEntry>();
  for (const [name, list] of byNameList.entries()) {
    if (list.length === 1) {
      uniqueByName.set(name, list[0]);
    }
  }

  cachedPortraitNameIndex = { byFolderAndName, uniqueByName };
  return cachedPortraitNameIndex;
}

function isNonRealOrRookieNameFallbackBlocked(player: Player): boolean {
  if (player.originType === 'virtual') return true;
  const id = player.id ?? '';
  return (
    id.startsWith('D2027-') ||
    id.startsWith('draft-') ||
    id.includes('-신인-') ||
    id.startsWith('ai-for-rep-') ||
    id.startsWith('vfor-') ||
    id.startsWith('virt-') ||
    id.startsWith('dev-') ||
    id.startsWith('custom-')
  );
}

/**
 * 실존 선수의 사용 권한 확보된 공식/등록 프로필 사진 URL 조회 (없으면 null 반환)
 * - 지원 식별자 우선순위: licensedPhotoUrl → permanentId → kboOfficialId → v18SourceId → id
 * - 향후 public/portraits/kbo/{구단폴더}/{선수명}.png 파일을 추가/교체하고
 *   licensedRealPortraits.ts의 선수 고유 ID 항목만 연결하면 선수단 명단·카드·상세 정보에 즉시 반영됩니다.
 * - GitHub Pages 및 로컬 개발 환경 모두에서 동작하도록 resolvePublicAssetUrl을 적용합니다.
 */
export function resolveLicensedRealPlayerPhoto(player: Player): LicensedRealPortraitEntry | null {
  if (player.licensedPhotoUrl && player.licensedPhotoUrl.trim().length > 0) {
    return {
      url: resolvePublicAssetUrl(player.licensedPhotoUrl.trim()),
      credit: '사용자 등록 공식 프로필',
      license: 'verified-custom',
    };
  }

  const candidateIds = [
    player.permanentId,
    player.kboOfficialId,
    player.v18SourceId,
    player.id,
  ].filter((v): v is string => typeof v === 'string' && v.trim().length > 0);

  for (const rawKey of candidateIds) {
    const key = rawKey.trim();
    const mappedPid = KBO_OFFICIAL_ID_TO_PORTRAIT_PID[key];
    const entry =
      LICENSED_REAL_PLAYER_PORTRAITS[key] ??
      (mappedPid ? LICENSED_REAL_PLAYER_PORTRAITS[mappedPid] : undefined);
    if (entry) {
      return {
        ...entry,
        url: resolvePublicAssetUrl(entry.url),
      };
    }
  }

  // 기존 세이브에서 동적 permanentId로 영입된 해외 복귀/직행 선수도 이름 매핑으로 사진 보장 (가상·커스텀 선수 오매칭 차단)
  const trimmedName = player.name?.trim() ?? '';
  const nameFallbackAllowed = !isNonRealOrRookieNameFallbackBlocked(player);
  const overseasPid = nameFallbackAllowed
    ? VERIFIED_OVERSEAS_NAME_TO_PORTRAIT_PID[trimmedName]
    : undefined;
  if (overseasPid && LICENSED_REAL_PLAYER_PORTRAITS[overseasPid]) {
    const entry = LICENSED_REAL_PLAYER_PORTRAITS[overseasPid];
    return {
      ...entry,
      url: resolvePublicAssetUrl(entry.url),
    };
  }

  // 한화 보존 마스터 세이브 및 ID 매핑 누락 실존 선수 보조 매칭 (검증된 공식 ID 보유 선수의 이적 후 동명이인 오매칭 차단)
  if (
    trimmedName &&
    nameFallbackAllowed &&
    !player.kboOfficialId &&
    !player.v18SourceId &&
    !(player.id ?? '').includes('-육성-')
  ) {
    const idx = getPortraitNameIndex();
    // 보류선수 명단 추가 선수(reserve2027-구단-이름)는 원소속 구단 폴더의 사진만 사용 (타 구단 동명이인 사진 오매칭 차단)
    const reserveOriginTeamId = /^reserve2027-([^-]+)-/.exec(player.id ?? '')?.[1] as TeamId | undefined;
    const candidateTeamIds = (
      reserveOriginTeamId ? [reserveOriginTeamId] : [player.teamId, player.formerTeamId]
    ).filter(
      (tid): tid is TeamId => Boolean(tid && TEAM_ID_TO_PORTRAIT_FOLDER[tid])
    );
    for (const tid of candidateTeamIds) {
      const folder = TEAM_ID_TO_PORTRAIT_FOLDER[tid];
      const exactEntry = idx.byFolderAndName.get(`${folder}::${trimmedName}`);
      if (exactEntry) {
        return {
          ...exactEntry,
          url: resolvePublicAssetUrl(exactEntry.url),
        };
      }
    }
    const uniqueEntry = reserveOriginTeamId ? undefined : idx.uniqueByName.get(trimmedName);
    if (uniqueEntry) {
      return {
        ...uniqueEntry,
        url: resolvePublicAssetUrl(uniqueEntry.url),
      };
    }
  }
  return null;
}

/**
 * 영구 ID(permanentId) 또는 해외파 선수명으로 등록된 프로필 사진 조회 (해외파 현황 · 해외 복귀 시장 · 통합 검색 공용)
 */
export function resolveLicensedPortraitByPermanentId(
  permanentId?: string | null,
  playerName?: string | null
): LicensedRealPortraitEntry | null {
  const trimmedId = permanentId?.trim() ?? '';
  const trimmedName = playerName?.trim() ?? '';

  const directPatchUrl = lookupCustomPatchPortraitByKeys([
    trimmedId || null,
    trimmedName ? `name::${trimmedName}` : null,
  ]);
  if (directPatchUrl) {
    return {
      url: directPatchUrl,
      credit: 'ZIP 로스터 패치 프로필',
      license: 'custom-patch',
      isTransparent: true,
    };
  }

  let entry: LicensedRealPortraitEntry | undefined;
  if (trimmedId) {
    const mappedPid = KBO_OFFICIAL_ID_TO_PORTRAIT_PID[trimmedId];
    entry =
      LICENSED_REAL_PLAYER_PORTRAITS[trimmedId] ??
      (mappedPid ? LICENSED_REAL_PLAYER_PORTRAITS[mappedPid] : undefined);
  }
  if (!entry && trimmedName) {
    const overseasPid = VERIFIED_OVERSEAS_NAME_TO_PORTRAIT_PID[trimmedName];
    if (overseasPid) {
      entry = LICENSED_REAL_PLAYER_PORTRAITS[overseasPid];
    }
  }
  if (entry) {
    const patchPathUrl = lookupCustomPatchPortraitByPath(entry.url);
    if (patchPathUrl) {
      return {
        ...entry,
        url: patchPathUrl,
        credit: 'ZIP 로스터 패치 프로필',
        license: 'custom-patch',
        isTransparent: true,
      };
    }
    return {
      ...entry,
      url: resolvePublicAssetUrl(entry.url),
    };
  }
  return null;
}
