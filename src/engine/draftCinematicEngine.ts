/**
 * KBO 신인 드래프트 생중계 시네마틱 데이터 엔진 (DRAFT NIGHT CINEMATIC)
 * - 순수 표시용 데이터만 만든다: 지명 처리·세이브 구조·재정·경기 엔진에는 관여하지 않음
 * - 1라운드(및 제11구단 창단 모드의 특별 우선 지명) 지명만 시네마틱 대상
 * - 전체 1순위 여부는 실제 전체 지명 순번(picks 배열 순서)으로 판단
 * - 아마추어 기록은 후보 데이터에 존재하는 값만 사용 (없는 기록은 생략, 임의 생성 금지)
 * - 스카우팅 안개(fog of war) 설정 시 정밀 스카우팅 전 타 구단 지명 선수의 실제 OVR/POT는 범위로만 노출
 */
import { KBO_TEAMS } from '../data/kboTeams';
import { CareerSave, DraftCandidate, DraftState, Player, Position } from '../types/kbo';
import { resolveCandidateHandedness } from '../utils/handedness';
import { resolvePublicAssetUrl } from '../utils/assetUrl';
import { ChampionshipCeremonyTheme, resolveChampionshipCeremonyTheme } from './championshipCinematicEngine';
import { formatFoggedRatingRange } from './scoutingFogEngine';

export const DRAFT_MAIN_STAGE_BG_PATH = '/assets/draft/draft-main-stage.webp';
export const DRAFT_FIRST_PICK_BG_PATH = '/assets/draft/draft-first-pick.webp';
export const DRAFT_ROUND_ONE_BG_PATH = '/assets/draft/draft-round-one.webp';

/** 시네마틱 재생 시간 (ms) — 개막 4초 · 전체 1순위 7초 · 일반 1라운드 5초 */
export const DRAFT_OPENING_DURATION_MS = 4000;
export const DRAFT_FIRST_OVERALL_DURATION_MS = 7000;
export const DRAFT_ROUND_ONE_DURATION_MS = 5000;

/** 1라운드 연출 끄기 / 개막 연출 1회 재생 기록 (세이브 데이터가 아닌 브라우저 로컬 설정) */
export const DRAFT_CINEMATIC_DISABLED_STORAGE_KEY = 'kbo-gm-2027:draft-cinematic-disabled';
export function getDraftOpeningSeenStorageKey(careerId: string, draftSeason: number): string {
  return `kbo-gm-2027:draft-opening-seen:${careerId}:${draftSeason}`;
}

export function getDraftCinematicBackgroundUrls(): { mainStage: string; firstPick: string; roundOne: string } {
  return {
    mainStage: resolvePublicAssetUrl(DRAFT_MAIN_STAGE_BG_PATH),
    firstPick: resolvePublicAssetUrl(DRAFT_FIRST_PICK_BG_PATH),
    roundOne: resolvePublicAssetUrl(DRAFT_ROUND_ONE_BG_PATH),
  };
}

export interface DraftAmateurStat {
  key: 'G' | 'WL' | 'ERA' | 'IP' | 'SO' | 'VELO' | 'AVG' | 'HR' | 'RBI' | 'SB' | 'OPS';
  label: string;
  /** 화면 표시 문자열 (예: '2.10', '.312', '12승 3패', '152km/h') */
  display: string;
  /** 숫자 카운트업 대상 값 (승패처럼 복합 값은 없음) */
  numeric?: number;
  decimals?: number;
  /** 타율·OPS처럼 0.xxx를 '.xxx'로 표기 */
  leadingDotFormat?: boolean;
  suffix?: string;
}

const num = (v: string | undefined): number | undefined => {
  if (v === undefined) return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
};

const formatRate = (v: number): string => {
  const s = v.toFixed(3);
  return v < 1 ? s.replace(/^0/, '') : s;
};

/**
 * 후보의 아마추어 기록 요약 문자열에서 실제로 존재하는 기록만 추출한다.
 * 투수: 경기 수 · 승패 · ERA · 이닝 · 탈삼진 · 최고 구속 / 타자: 경기 수 · 타율 · 홈런 · 타점 · 도루 · OPS
 * 구조화 기록(아마추어 DB battingLine/pitchingLine)이 있으면 우선 사용한다.
 */
export function parseDraftAmateurStats(
  summary: string | undefined,
  role: '투수' | '타자',
  structured?: {
    seasonG?: number;
    fastballKmh?: number;
    battingLine?: { avg: number; hr: number; rbi: number; sb: number; ops: number };
    pitchingLine?: { w: number; l: number; era: number; ip: number; so: number };
  }
): DraftAmateurStat[] {
  const s = (summary ?? '').replace(/\s+/g, ' ');
  const out: DraftAmateurStat[] = [];
  const g = structured?.seasonG && structured.seasonG > 0 ? structured.seasonG : num(s.match(/(\d+)\s*(?:G\b|경기)/)?.[1]);
  if (g !== undefined) out.push({ key: 'G', label: '경기', display: `${g}`, numeric: g, decimals: 0 });

  if (role === '투수') {
    const pl = structured?.pitchingLine;
    const wl = pl ? [pl.w, pl.l] : (() => {
      const m = s.match(/(\d+)\s*승\s*(\d+)\s*패/) ?? s.match(/\b(\d+)\s*W\s*[-–]?\s*(\d+)\s*L\b/i);
      return m ? [Number(m[1]), Number(m[2])] : undefined;
    })();
    if (wl) out.push({ key: 'WL', label: '승패', display: `${wl[0]}승 ${wl[1]}패` });
    const era = pl ? pl.era : num(s.match(/ERA\s*(\d+(?:\.\d+)?)/i)?.[1]);
    if (era !== undefined) out.push({ key: 'ERA', label: 'ERA', display: era.toFixed(2), numeric: era, decimals: 2 });
    const ip = pl ? pl.ip : num(s.match(/(\d+(?:\.\d)?)\s*(?:IP\b|이닝)/i)?.[1]);
    if (ip !== undefined) {
      const ipDecimals = Number.isInteger(ip) ? 0 : 1;
      out.push({ key: 'IP', label: '이닝', display: ip.toFixed(ipDecimals), numeric: ip, decimals: ipDecimals });
    }
    const so = pl ? pl.so : num(s.match(/(\d+)\s*(?:SO\b|탈삼진|K(?![a-z]))/i)?.[1]);
    if (so !== undefined) out.push({ key: 'SO', label: '탈삼진', display: `${so}`, numeric: so, decimals: 0 });
    const velo = structured?.fastballKmh ?? num(s.match(/(\d{3}(?:\.\d)?)\s*km\/h/i)?.[1]);
    if (velo !== undefined) {
      const v = Math.round(velo);
      out.push({ key: 'VELO', label: '최고 구속', display: `${v}km/h`, numeric: v, decimals: 0, suffix: 'km/h' });
    }
    return out;
  }

  const bl = structured?.battingLine;
  const avg = bl
    ? bl.avg
    : (() => {
        const m = s.match(/AVG\s*(0?\.\d{3})/i) ?? s.match(/(?:^|[\s,(])(?!OBP|SLG|OPS)(0?\.\d{3})(?=[\s,)]|$)/);
        return m ? Number(m[1].startsWith('.') ? `0${m[1]}` : m[1]) : undefined;
      })();
  if (avg !== undefined) out.push({ key: 'AVG', label: '타율', display: formatRate(avg), numeric: avg, decimals: 3, leadingDotFormat: true });
  const hr = bl ? bl.hr : num(s.match(/(\d+)\s*(?:HR\b|홈런)/i)?.[1]);
  if (hr !== undefined) out.push({ key: 'HR', label: '홈런', display: `${hr}`, numeric: hr, decimals: 0 });
  const rbi = bl ? bl.rbi : num(s.match(/(\d+)\s*(?:RBI\b|타점)/i)?.[1]);
  if (rbi !== undefined) out.push({ key: 'RBI', label: '타점', display: `${rbi}`, numeric: rbi, decimals: 0 });
  const sb = bl ? bl.sb : num(s.match(/(\d+)\s*(?:SB\b|도루)/i)?.[1]);
  if (sb !== undefined) out.push({ key: 'SB', label: '도루', display: `${sb}`, numeric: sb, decimals: 0 });
  const ops = bl
    ? bl.ops
    : (() => {
        const m = s.match(/OPS\s*(\d?\.\d{3})/i);
        return m ? Number(m[1].startsWith('.') ? `0${m[1]}` : m[1]) : undefined;
      })();
  if (ops !== undefined) out.push({ key: 'OPS', label: 'OPS', display: formatRate(ops), numeric: ops, decimals: 3, leadingDotFormat: true });
  return out;
}

export interface DraftPickCinematicData {
  key: string;
  season: number;
  round: number;
  pickInRound: number;
  pickNotation: string;
  overallPick: number;
  isFirstOverall: boolean;
  /** 제11구단 창단 모드 특별 우선 지명 */
  isPriorityPick: boolean;
  teamId: DraftPickItem['teamId'];
  teamName: string;
  teamShortName: string;
  theme: ChampionshipCeremonyTheme;
  isMyTeam: boolean;
  player: {
    name: string;
    age: number;
    school: string;
    originLabel: string;
    position: Position;
    role: '투수' | '타자';
    isTwoWay: boolean;
    twoWaySecondaryPosition?: Position;
    /** 예: '우투좌타' (확인되지 않으면 생략) */
    handedness?: string;
  };
  /** 시네마틱에서 프로필 이미지로 사용할 지명 선수 (합류 대기 신인 포함) */
  playerRecord: Player | null;
  ratings: {
    fogged: boolean;
    ovrLabel: string;
    potLabel: string;
    ovr?: number;
    pot?: number;
  };
  stats: DraftAmateurStat[];
  scoutGrade?: string;
  scoutTag?: string;
  signingBonusBillion: number;
  backgroundUrl: string;
}

type DraftPickItem = DraftState['picks'][number];

/** 시네마틱 대상 지명 여부 — 1라운드 + 창단 특별 우선 지명(0라운드). 2~11라운드·추가 특별 지명(101)은 제외 */
export function isDraftCinematicRound(round: number): boolean {
  return round === 0 || round === 1;
}

const HAND_LABEL: Record<string, string> = { L: '좌', R: '우', S: '양' };

function resolveHandedness(p: Player | null): string | undefined {
  if (!p) return undefined;
  const t = p.throws ? HAND_LABEL[p.throws] : undefined;
  const b = p.bats ? HAND_LABEL[p.bats] : undefined;
  if (!t || !b) return undefined;
  return `${t}투${b}타`;
}

function findDraftedPlayerRecord(career: CareerSave, ds: DraftState, pick: DraftPickItem): Player | null {
  const pid = `${pick.teamId}-신인-${ds.season}-${pick.candidateId}`;
  const direct = career.players[pid] ?? (career.pendingDraftedRookies ?? []).find((e) => e.player.id === pid)?.player;
  if (direct) return direct;
  const all = [...Object.values(career.players), ...(career.pendingDraftedRookies ?? []).map((e) => e.player)];
  return (
    all.find(
      (p) => p.teamId === pick.teamId && p.draftYear === ds.season && p.rookieInfo?.draftId === pick.candidateId
    ) ?? null
  );
}

function originLabel(c: DraftCandidate | undefined): string {
  if (!c) return '';
  if (c.isOverseasReturnee) return '해외파 복귀';
  if ((c.school ?? '').includes('울산')) return '울산 웨일즈';
  return c.originType === '고졸' ? '고교 졸업 예정' : c.originType === '대학' ? '대학' : '독립리그';
}

/**
 * 확정된 지명(picks[pickIndex])의 시네마틱 표시 데이터. 지명 데이터가 없거나 1라운드가 아니면 null.
 */
export function buildDraftPickCinematicData(
  career: CareerSave,
  pickIndex: number,
  options?: { fogOfWarScouting?: boolean }
): DraftPickCinematicData | null {
  const ds = career.draftState;
  const pick = ds?.picks?.[pickIndex];
  if (!ds || !pick || !isDraftCinematicRound(pick.round)) return null;
  const cand = ds.candidates.find((c) => c.id === pick.candidateId);
  const record = findDraftedPlayerRecord(career, ds, pick);
  const overallPick = pickIndex + 1;
  const isFirstOverall = overallPick === 1;
  const isMyTeam = pick.teamId === career.playerTeamId;

  const fogged = Boolean(options?.fogOfWarScouting) && !isMyTeam && cand?.scoutAccuracy !== '정밀';
  const ratings = fogged
    ? {
        fogged: true,
        ovrLabel: formatFoggedRatingRange(`${career.careerId}:dp:${pick.candidateId}:ovr`, pick.ability, 4),
        potLabel: formatFoggedRatingRange(`${career.careerId}:dp:${pick.candidateId}:pot`, pick.potential, 5),
      }
    : {
        fogged: false,
        ovrLabel: `${pick.ability}`,
        potLabel: `${pick.potential}`,
        ovr: pick.ability,
        pot: pick.potential,
      };

  const prospect = cand?.permanentId
    ? career.amateurAndOverseas?.prospects?.find((p) => p.permanentId === cand.permanentId)
    : undefined;
  const role: '투수' | '타자' = (cand?.role ?? record?.role ?? '타자') === '투수' ? '투수' : '타자';
  const stats = parseDraftAmateurStats(cand?.amateurSummary ?? record?.rookieInfo?.amateurSummary, role, prospect
    ? {
        seasonG: prospect.seasonG,
        fastballKmh: role === '투수' ? prospect.fastballKmh : undefined,
        battingLine: role === '타자' ? prospect.battingLine : undefined,
        pitchingLine: role === '투수' ? prospect.pitchingLine : undefined,
      }
    : undefined);

  const team = KBO_TEAMS[pick.teamId];
  const urls = getDraftCinematicBackgroundUrls();
  const cleanName = (pick.playerName ?? cand?.name ?? '').replace(/\s*\(신인\)\s*$/, '');

  return {
    key: `${ds.season}-${overallPick}-${pick.candidateId}`,
    season: ds.season,
    round: pick.round,
    pickInRound: pick.pickInRound,
    pickNotation: pick.pickNotation,
    overallPick,
    isFirstOverall,
    isPriorityPick: pick.round === 0,
    teamId: pick.teamId,
    teamName: team?.name ?? String(pick.teamId),
    teamShortName: team?.shortName ?? String(pick.teamId),
    theme: resolveChampionshipCeremonyTheme(pick.teamId, career),
    isMyTeam,
    player: {
      name: cleanName,
      age: record?.age ?? cand?.age ?? 0,
      school: cand?.school ?? record?.rookieInfo?.school ?? '',
      originLabel: originLabel(cand),
      position: pick.position,
      role,
      isTwoWay: Boolean(cand?.isTwoWay ?? record?.isTwoWay),
      twoWaySecondaryPosition: cand?.twoWaySecondaryPosition ?? record?.twoWaySecondaryPosition,
      handedness: resolveHandedness(record) ?? (cand ? resolveCandidateHandedness(cand).label : undefined),
    },
    playerRecord: record,
    ratings,
    stats,
    scoutGrade: cand?.scoutGrade,
    scoutTag: cand?.scoutTag,
    signingBonusBillion: pick.signingBonusBillion,
    backgroundUrl: isFirstOverall ? urls.firstPick : urls.roundOne,
  };
}

/** 지명 전후 picks 개수로 새로 확정된 시네마틱 대상 지명 데이터 목록 (실제 지명 순서대로) */
export function collectNewDraftCinematicPicks(
  career: CareerSave,
  prevPickCount: number,
  options?: { fogOfWarScouting?: boolean }
): DraftPickCinematicData[] {
  const picks = career.draftState?.picks ?? [];
  const out: DraftPickCinematicData[] = [];
  for (let i = Math.max(0, prevPickCount); i < picks.length; i++) {
    const d = buildDraftPickCinematicData(career, i, options);
    if (d) out.push(d);
  }
  return out;
}
