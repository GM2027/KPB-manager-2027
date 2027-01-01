import { CareerSave, Player, TeamId } from '../types/kbo';
import {
  VirtualPortraitNationalityKey,
  isVirtualForeignOrAsianPlayer,
  normalizeVirtualPortraitNationality,
} from './virtualForeignPortraits';
import { getAmericanNameGroup } from './virtualForeignNames';

/**
 * 구단 합류 가상 외국인·아시아쿼터 선수 전용 구단 유니폼 프로필 사진 (투명 배경 360px PNG)
 * - public/portraits/virtual-team/{구단 코드}/{국가 코드}_{번호}.png
 * - KBO 10개 구단에 합류한 가상 외국인만 표시, FA·마켓 후보는 기본 실루엣
 * - 해외 리그로 진출한 선수는 마지막 소속 구단에서 쓰던 사진을 그대로 유지
 * - 국적별 사진 풀에서 같은 구단 안 중복 없이 배정하며, 배정 결과는 선수 데이터(virtualTeamPortrait)에 보존됩니다.
 */
const TEAM_FOLDER: Partial<Record<TeamId, string>> = {
  KIA: 'kia',
  롯데: 'lotte',
  삼성: 'samsung',
  키움: 'kiwoom',
  한화: 'hanwha',
  LG: 'lg',
  KT: 'kt',
  NC: 'nc',
  SSG: 'ssg',
  두산: 'doosan',
};

const NAT_CODE: Record<VirtualPortraitNationalityKey, string> = {
  일본: 'jp',
  대만: 'tw',
  호주: 'au',
  미국: 'us',
  도미니카: 'do',
  베네수엘라: 've',
  쿠바: 'cu',
};

/** 구단별 국적 사진 수 (KIA 104 · 롯데 124 · 삼성 109 · 키움 108 · 한화 118 · LG 106 · KT 106 · NC 108 · SSG 109 · 두산 108 = 1100장) */
const TEAM_NAT_COUNTS: Partial<Record<TeamId, Record<VirtualPortraitNationalityKey, number>>> = {
  KIA: { 일본: 16, 대만: 17, 호주: 17, 미국: 22, 도미니카: 9, 베네수엘라: 9, 쿠바: 14 },
  롯데: { 일본: 18, 대만: 19, 호주: 18, 미국: 25, 도미니카: 11, 베네수엘라: 16, 쿠바: 17 },
  삼성: { 일본: 17, 대만: 17, 호주: 18, 미국: 24, 도미니카: 9, 베네수엘라: 9, 쿠바: 15 },
  키움: { 일본: 17, 대만: 17, 호주: 18, 미국: 23, 도미니카: 9, 베네수엘라: 9, 쿠바: 15 },
  한화: { 일본: 17, 대만: 17, 호주: 16, 미국: 28, 도미니카: 12, 베네수엘라: 11, 쿠바: 17 },
  LG: { 일본: 16, 대만: 16, 호주: 16, 미국: 24, 도미니카: 9, 베네수엘라: 10, 쿠바: 15 },
  KT: { 일본: 17, 대만: 16, 호주: 16, 미국: 23, 도미니카: 8, 베네수엘라: 10, 쿠바: 16 },
  NC: { 일본: 16, 대만: 16, 호주: 16, 미국: 25, 도미니카: 9, 베네수엘라: 9, 쿠바: 17 },
  SSG: { 일본: 16, 대만: 16, 호주: 17, 미국: 25, 도미니카: 9, 베네수엘라: 10, 쿠바: 16 },
  두산: { 일본: 16, 대만: 16, 호주: 18, 미국: 23, 도미니카: 9, 베네수엘라: 10, 쿠바: 16 },
};

/** 구단·국적별 사진 경로 목록 (사진 없는 구단은 빈 배열) */
export function getVirtualTeamPortraitPool(
  teamId: TeamId | string | undefined,
  nat: VirtualPortraitNationalityKey
): string[] {
  const folder = teamId ? TEAM_FOLDER[teamId as TeamId] : undefined;
  const count = teamId ? TEAM_NAT_COUNTS[teamId as TeamId]?.[nat] ?? 0 : 0;
  if (!folder || count <= 0) return [];
  return Array.from({ length: count }, (_, i) => `/portraits/virtual-team/${folder}/${NAT_CODE[nat]}_${i + 1}.png`);
}

/** 미국 사진 가운데 'b' 묶음 번호 (getAmericanNameGroup). 나머지 번호는 'a' 묶음 */
export const AMERICAN_PORTRAITS_B: Partial<Record<TeamId, readonly number[]>> = {
  KIA: [5, 9, 15, 16, 17, 18],
  롯데: [8, 9, 14, 15, 20, 24],
  삼성: [8, 11, 13, 14, 20, 23],
  키움: [6, 7, 12, 16, 18, 19],
  한화: [6, 7, 15, 16, 20, 27, 28],
  LG: [7, 8, 13, 14, 19, 23],
  KT: [2, 6, 7, 12, 16, 18, 19],
  NC: [8, 9, 14, 18, 20, 21],
  SSG: [6, 8, 9, 15, 18, 20, 21],
  두산: [7, 10, 12, 13, 18, 19],
};

/** 선수가 쓸 사진 목록. 미국 선수는 이름에 어울리는 묶음에서만 고른다 */
export function getVirtualTeamPortraitPoolForPlayer(player: Player): string[] {
  const nat = playerNatKey(player);
  const pool = getVirtualTeamPortraitPool(player.teamId, nat);
  if (nat !== '미국') return pool;
  const b = new Set(AMERICAN_PORTRAITS_B[player.teamId] ?? []);
  const wantB = getAmericanNameGroup(player.name) === 'b';
  const matched = pool.filter((_, i) => b.has(i + 1) === wantB);
  return matched.length > 0 ? matched : pool;
}

const ACTIVE_TIERS = new Set<Player['rosterTier']>(['1군', '2군', '육성', '대기']);

/** 구단 프로필 사진 표시 대상: 가상 외국인·아시아쿼터 + KBO 구단 선수단(1군·2군·육성·대기) 소속 */
export function isVirtualTeamPortraitEligible(player: Player): boolean {
  return ACTIVE_TIERS.has(player.rosterTier) && isVirtualForeignOrAsianPlayer(player);
}

/** 해외 리그로 진출한 가상 외국인·아시아쿼터 (떠나기 전 구단 사진 유지 대상) */
function isOverseasDepartedVirtualPlayer(player: Player): boolean {
  return player.rosterTier === '해외이적' && isVirtualForeignOrAsianPlayer(player);
}

function hashStr(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function playerNatKey(player: Player): VirtualPortraitNationalityKey {
  return normalizeVirtualPortraitNationality(
    player.nationality,
    player.category === '아시아쿼터' ? '아시아쿼터' : '외국인'
  );
}

/** 선수 고유 키 기반 기본(선호) 사진 — 동기화 전 즉시 표시 및 동기화 시 1순위 */
function preferredPortrait(player: Player, pool: string[]): string | null {
  if (pool.length === 0) return null;
  const key = player.permanentId || player.id;
  return pool[hashStr(`${key}::${player.teamId}`) % pool.length];
}

/**
 * 표시용 구단 프로필 사진 조회 (없으면 null → 기본 실루엣)
 * - 동기화로 현재 구단 배정이 저장되어 있으면 그 사진(빈 문자열이면 사진 없음)
 * - 이적·영입 직후 아직 동기화 전이면 선수별 선호 사진 즉시 표시
 */
export function resolveVirtualTeamPortraitUrl(player: Player): string | null {
  const stored = player.virtualTeamPortrait;
  if (isOverseasDepartedVirtualPlayer(player)) {
    if (stored?.url) return stored.url;
  } else if (!isVirtualTeamPortraitEligible(player)) {
    return null;
  }
  if (stored && stored.teamId === player.teamId) return stored.url || null;
  return preferredPortrait(player, getVirtualTeamPortraitPoolForPlayer(player));
}

/**
 * 구단별 가상 외국인 프로필 사진 배정 동기화 (같은 구단 내 중복 방지 · 기존 배정 유지)
 * - 구단을 떠난(FA·방출·은퇴·이적) 선수의 이전 구단 배정은 해제하되, 해외 진출 선수의 배정은 보존
 * @returns 변경 여부
 */
export function syncVirtualForeignTeamPortraitsInPlace(career: CareerSave): boolean {
  let changed = false;
  const byTeam = new Map<string, Player[]>();
  // 해외 진출 선수가 계속 쓰는 사진: 새로 합류한 선수에게는 다른 사진부터 배정
  const departedUrls = new Set<string>();
  for (const p of Object.values(career.players)) {
    if (isOverseasDepartedVirtualPlayer(p)) {
      const url = resolveVirtualTeamPortraitUrl(p);
      if (url) departedUrls.add(url);
      continue;
    }
    if (!isVirtualTeamPortraitEligible(p)) {
      if (p.virtualTeamPortrait) {
        p.virtualTeamPortrait = undefined;
        changed = true;
      }
      continue;
    }
    const list = byTeam.get(p.teamId) ?? [];
    list.push(p);
    byTeam.set(p.teamId, list);
  }

  for (const [teamId, players] of byTeam) {
    const used = new Set<string>();
    const pending: Player[] = [];
    // 1) 현재 구단 기존 배정 유지 (중복이면 재배정 대상)
    for (const p of [...players].sort((a, b) => a.id.localeCompare(b.id))) {
      const st = p.virtualTeamPortrait;
      const pool = getVirtualTeamPortraitPool(teamId, playerNatKey(p));
      if (st && st.teamId === teamId && st.url && pool.includes(st.url) && !used.has(st.url)) {
        used.add(st.url);
      } else {
        pending.push(p);
      }
    }
    // 2) 신규 합류·재배정: 선호 사진 → 같은 국적 미사용 사진 → 해외 진출 선수가 쓰던 사진 → 없으면 사진 없음
    for (const p of pending) {
      const pool = getVirtualTeamPortraitPool(teamId, playerNatKey(p));
      const matched = getVirtualTeamPortraitPoolForPlayer(p);
      const pref = preferredPortrait(p, matched);
      // 이름에 어울리는 사진을 먼저 보고, 남은 것이 없으면 같은 국적의 다른 사진
      const candidates = (pref ? [pref, ...matched, ...pool] : pool).filter((u) => !used.has(u));
      const url = candidates.find((u) => !departedUrls.has(u)) ?? candidates[0] ?? '';
      if (url) used.add(url);
      const prev = p.virtualTeamPortrait;
      if (!prev || prev.teamId !== teamId || prev.url !== url) {
        p.virtualTeamPortrait = { teamId: teamId as TeamId, url };
        changed = true;
      }
    }
  }
  return changed;
}
