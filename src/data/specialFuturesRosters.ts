import { Player, Position, TeamId, UlsanWhalesPlayer, UlsanWhalesState } from '../types/kbo';
// 가상 리그 전환: 군 팀(상무) 복무 선수 시드는 가상 리그 생성 데이터에서 읽음
import virtualLeague2027 from './virtualLeague2027.json';

export interface SangmuRealPlayerSeed {
  /** v18/v20 DB에 동일 실존 선수가 존재할 경우 고유 ID 우선 매칭 (동명이인 충돌 방지) */
  sourcePlayerId?: string;
  name: string;
  originalTeamId: TeamId;
  role: '투수' | '타자';
  position: Position;
  pitchRole?: Player['pitchRole'];
  birthDate?: string | null; // YYYY-MM-DD (공식 확인 생년월일, 미확인 시 null)
  age: number;
  ability: number;
  potential: number;
  uniformNumber?: number;
  enlistedSeason: number;
  enlistDate: string; // YYYY-MM-DD
  returnSeason: number;
  returnRound: number; // 0..144 (e.g. 62 = 6월 전역)
  dischargeDate: string; // YYYY-MM-DD
  dischargeLabel: string;
  note: string;
}

export const VERIFIED_SANGMU_BIRTHDATES_BY_KEY: Record<string, string> = {
};

/**
 * 울산 퓨처스 구단 선수 프로필 표 (가상 리그 전환 후 비어 있음 · 커스텀 패치로 채울 수 있음)
 * - 비어 있으면 선수 ID 기반 가상 프로필을 생성합니다.
 */
export const ULSAN_REAL_PROFILES_BY_ID: Record<
  string,
  { birthDate: string; handedness: string; heightCm: number; weightKg: number }
> = {
};

/** 울산 웨일즈 선수단 현실 데이터 개정 번호 (올리면 기존 2027 세이브에도 1회 다시 반영) */
export const ULSAN_REAL_ROSTER_REVISION = 2;
/** 울산 선수 능력치 개정 번호 (2026 퓨처스리그 실제 성적 반영) */
export const ULSAN_RATING_REVISION = 1;

export const VERIFIED_ULSAN_BIRTHDATES_BY_ID: Record<string, string> = {
};

/**
 * 2027시즌 상무 피닉스 야구단 공식 확인 복무 선수단 (총 24명)
 * - 2025년 12월 15일 입대 → 2027년 6월 14일 전역 예정 (14명)
 * - 2026년 12월 7일 입대 → 2028년 6월 6일 전역 예정 (10명 · (실명 삭제)은 2026 AG 금메달 병역특례로 입대 취소)
 * - 2026년 이전 전역자((실명 삭제)·(실명 삭제)·(실명 삭제)·(실명 삭제)·(실명 삭제) 등)는 이미 군필 복귀 완료되어 제외
 */
export const REAL_2026_SANGMU_PHOENIX_ROSTER: SangmuRealPlayerSeed[] = ((virtualLeague2027 as { sangmuRoster?: unknown[] }).sangmuRoster ?? []) as SangmuRealPlayerSeed[];

/**
 * 2027시즌 울산 웨일즈 (울산광역시 시민프로야구단 · 퓨처스 남부리그) 현실 선수단
 * - 기준: 2026-12-01 구단 선수단 + 2026-12-02 외국인 5명 전원 재계약 + 2026-10-26 2027 신인 10명 계약
 * - 2026시즌 후 은퇴((실명 삭제)·(실명 삭제) 등)·이적·군입대·코치 전향(민성우) 선수 제외
 * - 경력·나이가 공개되지 않은 선수의 능력치·나이·임시 등번호는 추정치
 * - 자율 선발 (해외 진출 후 KBO 미입단 선수 포함)
 * - 외국인 최대 6명 등록, 1인당 연봉·계약금·옵션·이적료 총액 10만 달러 이내
 * - 국내 최저 연봉 3,000만 원(0.30억)
 * - KBO 드래프트 참가 이력 국내 선수 및 외국인 선수만 시즌 이적 가능 (최대 5명, 이적료 <= 연봉)
 * - 드래프트 미참가 국내 선수는 KBO 신인 드래프트를 거쳐야 이적 가능
 */
/**
 * 기존 세이브의 울산 웨일즈 선수단을 2027 현실 명단으로 교체 (2027 시즌 세이브 전용).
 * - KBO 구단으로 이적 완료된 선수 기록(transferredToTeamId)과 이적 이력·이적 사용 횟수는 그대로 보존
 * - 명단에 남는 선수는 퓨처스 기록(futuresStats)을 이어받음
 * - 반환: 새로 합류한 선수 수, 명단에서 빠진 선수 이름
 */
export function applyReal2027UlsanRosterInPlace(state: UlsanWhalesState): { added: number; removed: string[] } {
  const fresh = buildInitialUlsanWhalesState();
  const oldById = new Map(state.roster.map((p) => [p.id, p]));
  const transferred = state.roster.filter((p) => p.transferredToTeamId);
  const transferredIds = new Set(transferred.map((p) => p.id));
  const nextRoster: UlsanWhalesPlayer[] = [];
  let added = 0;
  for (const p of fresh.roster) {
    if (transferredIds.has(p.id)) continue; // 이미 KBO 구단으로 이적한 선수는 다시 넣지 않음
    const old = oldById.get(p.id);
    if (old?.futuresStats) p.futuresStats = old.futuresStats;
    if (!old) added += 1;
    nextRoster.push(p);
  }
  const freshIds = new Set(fresh.roster.map((p) => p.id));
  const removed = state.roster
    .filter((p) => !p.transferredToTeamId && !freshIds.has(p.id))
    .map((p) => p.name);
  state.roster = [...nextRoster, ...transferred];
  state.coachesSummary = fresh.coachesSummary;
  state.managerName = fresh.managerName;
  return { added, removed };
}

/**
 * 2026 퓨처스리그 공식 기록(KBO 홈페이지) 기준 능력치
 * - 같은 리그 타 구단 2군 선수의 게임 내 OVR과 같은 눈금으로 환산하고, 출전이 적은 선수는 이전 경력을 함께 고려
 * - record가 없는 선수는 2026 울산 기록이 없어 추정치 (신인·2026-11 이후 영입 선수 등)
 */
const ULSAN_RATINGS_FROM_2026: Record<
  string,
  Pick<UlsanWhalesPlayer, 'ability' | 'potential'> &
    Partial<Pick<UlsanWhalesPlayer, 'position' | 'pitchRole'>> & { record?: string; note?: string }
> = {
  'ulsan-p001': { ability: 70, potential: 71 },
  'ulsan-p002': { ability: 70, potential: 75 },
  'ulsan-p003': { ability: 66, potential: 70 },
  'ulsan-p004': { ability: 69, potential: 75, position: 'SP', pitchRole: '선발' },
  'ulsan-p005': { ability: 66, potential: 71 },
  'ulsan-p006': { ability: 63, potential: 66 },
  'ulsan-p007': { ability: 57, potential: 64, position: 'RP', pitchRole: '중간' },
  'ulsan-p008': { ability: 62, potential: 67, position: 'SP', pitchRole: '선발' },
  'ulsan-p009': { ability: 62, potential: 66 },
  'ulsan-p010': { ability: 58, potential: 58 },
  'ulsan-p011': { ability: 54, potential: 57 },
  'ulsan-p012': { ability: 53, potential: 58 },
  'ulsan-p013': { ability: 56, potential: 61 },
  'ulsan-p014': { ability: 58, potential: 61 },
  'ulsan-p015': { ability: 61, potential: 61, pitchRole: '중간' },
  'ulsan-p016': { ability: 58, potential: 61 },
  'ulsan-p017': { ability: 53, potential: 60 },
  'ulsan-p018': { ability: 54, potential: 62 },
  'ulsan-p019': { ability: 57, potential: 57 },
  'ulsan-p020': { ability: 54, potential: 58 },
  'ulsan-p021': { ability: 53, potential: 62 },
  'ulsan-p022': { ability: 53, potential: 62 },
  'ulsan-p023': { ability: 57, potential: 74 },
  'ulsan-p024': { ability: 55, potential: 62 },
  'ulsan-p025': { ability: 58, potential: 64, position: 'RP', pitchRole: '필승조' },
  'ulsan-p026': { ability: 52, potential: 62 },
  'ulsan-p027': { ability: 49, potential: 63 },
  'ulsan-p028': { ability: 50, potential: 62 },
  'ulsan-p029': { ability: 50, potential: 62 },
  'ulsan-p030': { ability: 50, potential: 60 },
  'ulsan-p031': { ability: 49, potential: 61 },
  'ulsan-p032': { ability: 53, potential: 61 },
  'ulsan-p033': { ability: 51, potential: 60 },
  'ulsan-p034': { ability: 55, potential: 63 },
  'ulsan-p035': { ability: 54, potential: 58 },
  'ulsan-p036': { ability: 57, potential: 61 },
  'ulsan-p037': { ability: 50, potential: 54 },
  'ulsan-p038': { ability: 51, potential: 58 },
  'ulsan-p039': { ability: 54, potential: 61 },
  'ulsan-p040': { ability: 51, potential: 66 },
  'ulsan-p041': { ability: 50, potential: 65 },
  'ulsan-p042': { ability: 49, potential: 63 },
  'ulsan-p043': { ability: 50, potential: 64 },
  'ulsan-p044': { ability: 50, potential: 64 },
  'ulsan-p045': { ability: 51, potential: 66 },
  'ulsan-p046': { ability: 50, potential: 65 },
  'ulsan-p047': { ability: 50, potential: 65 },
  'ulsan-p048': { ability: 49, potential: 64 },
  'ulsan-p049': { ability: 49, potential: 64 },
};

function applyUlsan2026RatingInPlace(p: UlsanWhalesPlayer): void {
  const r = ULSAN_RATINGS_FROM_2026[p.id];
  if (!r) return;
  const { record, note, ...rating } = r;
  Object.assign(p, rating);
  const base = note ?? p.scoutingNote;
  p.scoutingNote = record
    ? `${base.replace(/ ?·? ?능력치 추정/, '')} · 2026 퓨처스 ${record}`.replace(/^ · /, '')
    : base;
}

export function buildInitialUlsanWhalesState(): UlsanWhalesState {
  const roster: UlsanWhalesPlayer[] = [
    // --- 외국인 선수 (5명 · 2026-12-02 구단 공식 발표 전원 재계약, 1인당 $100,000 이내 · 합계 $395,000) ---
    {
      id: 'ulsan-p001',
      name: '오카다 아키타케',
      age: 33,
      role: '투수',
      position: 'SP',
      pitchRole: '선발',
      ability: 73,
      potential: 75,
      isForeign: true,
      nationality: '일본',
      previousClub: '독립리그 출신',
      hasKboDraftHistory: false,
      salaryKrwBillion: 1.18,
      totalCapUsd: 85_000,
      uniformNumber: 17,
      scoutingNote: '가상 선수 · 울산 웨일즈 육성 대상',
    },
    {
      id: 'ulsan-p002',
      name: '고바야시 주이',
      age: 24,
      role: '투수',
      position: 'SP',
      pitchRole: '선발',
      ability: 71,
      potential: 78,
      isForeign: true,
      nationality: '일본',
      previousClub: '대학 졸업 후 입단',
      hasKboDraftHistory: false,
      salaryKrwBillion: 1.18,
      totalCapUsd: 85_000,
      uniformNumber: 11,
      scoutingNote: '가상 선수 · 울산 웨일즈 육성 대상',
    },
    {
      id: 'ulsan-p003',
      name: '알렉스 홀',
      age: 26,
      role: '타자',
      position: 'C',
      ability: 74,
      potential: 79,
      isForeign: true,
      nationality: '호주',
      previousClub: '前 프로구단 방출 후 재도전',
      hasKboDraftHistory: false,
      salaryKrwBillion: 1.25,
      totalCapUsd: 90_000,
      uniformNumber: 12,
      scoutingNote: '가상 선수 · 울산 웨일즈 육성 대상',
    },
    {
      id: 'ulsan-p004',
      name: '키타지마 리쿠',
      age: 25,
      role: '투수',
      position: 'RP',
      pitchRole: '필승조',
      ability: 68,
      potential: 76,
      isForeign: true,
      nationality: '일본',
      previousClub: '대학 졸업 후 입단',
      hasKboDraftHistory: false,
      salaryKrwBillion: 1.04,
      totalCapUsd: 75_000,
      uniformNumber: 48,
      scoutingNote: '가상 선수 · 울산 웨일즈 육성 대상',
    },
    {
      id: 'ulsan-p005',
      name: '시마다 쇼마',
      age: 24,
      role: '투수',
      position: 'RP',
      pitchRole: '중간',
      ability: 66,
      potential: 72,
      isForeign: true,
      nationality: '일본',
      previousClub: '前 프로구단 방출 후 재도전',
      hasKboDraftHistory: false,
      salaryKrwBillion: 0.83,
      totalCapUsd: 60_000,
      uniformNumber: 4,
      scoutingNote: '가상 선수 · 울산 웨일즈 육성 대상',
    },

    // --- 국내 선수: KBO 드래프트 참가 이력 보유 (시즌 중 10개 구단 이적 가능) ---
    {
      id: 'ulsan-p006',
      name: '김민범',
      age: 28,
      role: '투수',
      position: 'CL',
      pitchRole: '마무리',
      ability: 71,
      potential: 75,
      isForeign: false,
      nationality: '한국',
      previousClub: '독립리그 출신',
      hasKboDraftHistory: true,
      salaryKrwBillion: 0.5,
      uniformNumber: 22,
      scoutingNote: '가상 선수 · 울산 웨일즈 육성 대상',
    },
    {
      id: 'ulsan-p007',
      name: '신주찬',
      age: 26,
      role: '투수',
      position: 'SP',
      pitchRole: '선발',
      ability: 67,
      potential: 75,
      isForeign: false,
      nationality: '한국',
      previousClub: '해외 독립리그 출신',
      hasKboDraftHistory: true,
      salaryKrwBillion: 0.4,
      uniformNumber: 35,
      scoutingNote: '가상 선수 · 울산 웨일즈 육성 대상',
    },
    {
      id: 'ulsan-p008',
      name: '양범민',
      age: 27,
      role: '투수',
      position: 'RP',
      pitchRole: '중간',
      ability: 64,
      potential: 73,
      isForeign: false,
      nationality: '한국',
      previousClub: '前 프로구단 방출 후 재도전',
      hasKboDraftHistory: true,
      salaryKrwBillion: 0.34,
      uniformNumber: 47,
      scoutingNote: '가상 선수 · 울산 웨일즈 육성 대상',
    },
    {
      id: 'ulsan-p009',
      name: '박하환',
      age: 27,
      role: '투수',
      position: 'SP',
      pitchRole: '선발',
      ability: 65,
      potential: 73,
      isForeign: false,
      nationality: '한국',
      previousClub: '前 프로구단 방출 후 재도전',
      hasKboDraftHistory: true,
      salaryKrwBillion: 0.36,
      uniformNumber: 27,
      scoutingNote: '가상 선수 · 울산 웨일즈 육성 대상',
    },
    {
      id: 'ulsan-p010',
      name: '전은재',
      age: 37,
      role: '타자',
      position: 'DH',
      ability: 66,
      potential: 66,
      isForeign: false,
      nationality: '한국',
      previousClub: '해외 독립리그 출신',
      hasKboDraftHistory: true,
      salaryKrwBillion: 0.45,
      uniformNumber: 20,
      scoutingNote: '가상 선수 · 울산 웨일즈 육성 대상',
    },
    {
      id: 'ulsan-p011',
      name: '한기규',
      age: 29,
      role: '타자',
      position: '2B',
      ability: 65,
      potential: 71,
      isForeign: false,
      nationality: '한국',
      previousClub: '독립리그 출신',
      hasKboDraftHistory: true,
      salaryKrwBillion: 0.38,
      uniformNumber: 16,
      scoutingNote: '가상 선수 · 울산 웨일즈 육성 대상',
    },
    {
      id: 'ulsan-p012',
      name: '허수형',
      age: 25,
      role: '타자',
      position: 'SS',
      ability: 64,
      potential: 70,
      isForeign: false,
      nationality: '한국',
      previousClub: '해외 독립리그 출신',
      hasKboDraftHistory: true,
      salaryKrwBillion: 0.35,
      uniformNumber: 7,
      scoutingNote: '가상 선수 · 울산 웨일즈 육성 대상',
    },
    {
      id: 'ulsan-p013',
      name: '전찬형',
      age: 26,
      role: '타자',
      position: '3B',
      ability: 62,
      potential: 69,
      isForeign: false,
      nationality: '한국',
      previousClub: '대학 졸업 후 입단',
      hasKboDraftHistory: true,
      salaryKrwBillion: 0.33,
      uniformNumber: 2,
      scoutingNote: '가상 선수 · 울산 웨일즈 육성 대상',
    },
    {
      id: 'ulsan-p014',
      name: '윤동범',
      age: 27,
      role: '타자',
      position: 'CF',
      ability: 63,
      potential: 68,
      isForeign: false,
      nationality: '한국',
      previousClub: '대학 졸업 후 입단',
      hasKboDraftHistory: true,
      salaryKrwBillion: 0.35,
      uniformNumber: 23,
      scoutingNote: '가상 선수 · 울산 웨일즈 육성 대상',
    },
    { id: 'ulsan-p015', name: '박하재', age: 32, role: '투수', position: 'RP', pitchRole: '필승조', ability: 67, potential: 67, isForeign: false, nationality: '한국', previousClub: '독립리그 출신', hasKboDraftHistory: true, salaryKrwBillion: 0.4, uniformNumber: 34, scoutingNote: '가상 선수 · 울산 웨일즈 육성 대상' },
    { id: 'ulsan-p016', name: '강하윤', age: 27, role: '투수', position: 'RP', pitchRole: '중간', ability: 59, potential: 64, isForeign: false, nationality: '한국', previousClub: '대학 졸업 후 입단', hasKboDraftHistory: true, salaryKrwBillion: 0.3, uniformNumber: 14, scoutingNote: '가상 선수 · 울산 웨일즈 육성 대상' },
    { id: 'ulsan-p017', name: '오진율', age: 24, role: '투수', position: 'RP', pitchRole: '추격조', ability: 59, potential: 66, isForeign: false, nationality: '한국', previousClub: '前 프로구단 방출 후 재도전', hasKboDraftHistory: true, salaryKrwBillion: 0.3, uniformNumber: 15, scoutingNote: '가상 선수 · 울산 웨일즈 육성 대상' },
    { id: 'ulsan-p018', name: '강정엽', age: 21, role: '투수', position: 'RP', pitchRole: '추격조', ability: 59, potential: 68, isForeign: false, nationality: '한국', previousClub: '독립리그 출신', hasKboDraftHistory: true, salaryKrwBillion: 0.3, uniformNumber: 65, scoutingNote: '가상 선수 · 울산 웨일즈 육성 대상' },
    { id: 'ulsan-p019', name: '조서웅', age: 37, role: '타자', position: 'RF', ability: 62, potential: 62, isForeign: false, nationality: '한국', previousClub: '해외 독립리그 출신', hasKboDraftHistory: true, salaryKrwBillion: 0.4, uniformNumber: 24, scoutingNote: '가상 선수 · 울산 웨일즈 육성 대상' },
    { id: 'ulsan-p020', name: '오상재', age: 27, role: '타자', position: '2B', ability: 59, potential: 64, isForeign: false, nationality: '한국', previousClub: '독립리그 출신', hasKboDraftHistory: true, salaryKrwBillion: 0.3, uniformNumber: 52, scoutingNote: '가상 선수 · 울산 웨일즈 육성 대상' },
    { id: 'ulsan-p021', name: '권승건', age: 23, role: '타자', position: '3B', ability: 59, potential: 68, isForeign: false, nationality: '한국', previousClub: '해외 독립리그 출신', hasKboDraftHistory: true, salaryKrwBillion: 0.3, uniformNumber: 33, scoutingNote: '가상 선수 · 울산 웨일즈 육성 대상' },
    {
      id: 'ulsan-p022',
      name: '서준태',
      age: 25,
      role: '투수',
      position: 'RP',
      pitchRole: '추격조',
      ability: 62,
      potential: 72,
      isForeign: false,
      nationality: '한국',
      previousClub: '대학 졸업 후 입단',
      hasKboDraftHistory: false,
      salaryKrwBillion: 0.3,
      uniformNumber: 67,
      scoutingNote: '가상 선수 · 울산 웨일즈 육성 대상',
    },

    // --- 국내 선수: KBO 드래프트 미참가·참가 이력 미확인 (KBO 신인 드래프트를 거쳐야 이적 가능) ---
    {
      id: 'ulsan-p023',
      name: '배진준',
      age: 23,
      role: '타자',
      position: 'SS',
      ability: 63,
      potential: 80,
      isForeign: false,
      nationality: '한국',
      previousClub: '대학 졸업 후 입단',
      hasKboDraftHistory: false,
      salaryKrwBillion: 0.3,
      uniformNumber: 6,
      scoutingNote: '가상 선수 · 울산 웨일즈 육성 대상',
    },
    {
      id: 'ulsan-p024',
      name: '권건환',
      age: 22,
      role: '타자',
      position: 'C',
      ability: 60,
      potential: 70,
      isForeign: false,
      nationality: '한국',
      previousClub: '대학 졸업 후 입단',
      hasKboDraftHistory: true,
      salaryKrwBillion: 0.3,
      uniformNumber: 26,
      scoutingNote: '가상 선수 · 울산 웨일즈 육성 대상',
    },
    {
      id: 'ulsan-p025',
      name: '장혁수',
      age: 23,
      role: '투수',
      position: 'SP',
      pitchRole: '선발',
      ability: 64,
      potential: 70,
      isForeign: false,
      nationality: '한국',
      previousClub: '前 프로구단 방출 후 재도전',
      hasKboDraftHistory: false,
      salaryKrwBillion: 0.3,
      uniformNumber: 1,
      scoutingNote: '가상 선수 · 울산 웨일즈 육성 대상',
    },
    { id: 'ulsan-p026', name: '이민영', age: 25, role: '투수', position: 'RP', pitchRole: '중간', ability: 60, potential: 70, isForeign: false, nationality: '한국', previousClub: '대학 졸업 후 입단', hasKboDraftHistory: false, salaryKrwBillion: 0.3, uniformNumber: 39, scoutingNote: '가상 선수 · 울산 웨일즈 육성 대상' },
    { id: 'ulsan-p027', name: '한정석', age: 23, role: '투수', position: 'RP', pitchRole: '추격조', ability: 59, potential: 71, isForeign: false, nationality: '한국', previousClub: '독립리그 출신', hasKboDraftHistory: false, salaryKrwBillion: 0.3, uniformNumber: 18, scoutingNote: '가상 선수 · 울산 웨일즈 육성 대상' },
    { id: 'ulsan-p028', name: '홍주하', age: 24, role: '투수', position: 'RP', pitchRole: '추격조', ability: 57, potential: 69, isForeign: false, nationality: '한국', previousClub: '前 프로구단 방출 후 재도전', hasKboDraftHistory: false, salaryKrwBillion: 0.3, uniformNumber: 63, scoutingNote: '가상 선수 · 울산 웨일즈 육성 대상' },
    { id: 'ulsan-p029', name: '김유하', age: 22, role: '투수', position: 'RP', pitchRole: '추격조', ability: 57, potential: 69, isForeign: false, nationality: '한국', previousClub: '前 프로구단 방출 후 재도전', hasKboDraftHistory: false, salaryKrwBillion: 0.3, uniformNumber: 64, scoutingNote: '가상 선수 · 울산 웨일즈 육성 대상' },
    { id: 'ulsan-p030', name: '윤규섭', age: 23, role: '타자', position: 'C', ability: 57, potential: 67, isForeign: false, nationality: '한국', previousClub: '대학 졸업 후 입단', hasKboDraftHistory: false, salaryKrwBillion: 0.3, uniformNumber: 32, scoutingNote: '가상 선수 · 울산 웨일즈 육성 대상' },
    { id: 'ulsan-p031', name: '문상석', age: 23, role: '타자', position: 'C', ability: 56, potential: 67, isForeign: false, nationality: '한국', previousClub: '독립리그 출신', hasKboDraftHistory: false, salaryKrwBillion: 0.3, uniformNumber: 25, scoutingNote: '가상 선수 · 울산 웨일즈 육성 대상' },
    { id: 'ulsan-p032', name: '백지훈', age: 25, role: '타자', position: '1B', ability: 59, potential: 68, isForeign: false, nationality: '한국', previousClub: '독립리그 출신', hasKboDraftHistory: true, salaryKrwBillion: 0.3, uniformNumber: 13, scoutingNote: '가상 선수 · 울산 웨일즈 육성 대상' },
    { id: 'ulsan-p033', name: '김건철', age: 23, role: '타자', position: '1B', ability: 58, potential: 68, isForeign: false, nationality: '한국', previousClub: '해외 독립리그 출신', hasKboDraftHistory: true, salaryKrwBillion: 0.3, uniformNumber: 10, scoutingNote: '가상 선수 · 울산 웨일즈 육성 대상' },
    { id: 'ulsan-p034', name: '전현태', age: 25, role: '타자', position: 'LF', ability: 60, potential: 69, isForeign: false, nationality: '한국', previousClub: '독립리그 출신', hasKboDraftHistory: true, salaryKrwBillion: 0.3, uniformNumber: 37, scoutingNote: '가상 선수 · 울산 웨일즈 육성 대상' },
    { id: 'ulsan-p035', name: '오석훈', age: 26, role: '투수', position: 'RP', pitchRole: '추격조', ability: 58, potential: 63, isForeign: false, nationality: '한국', previousClub: '前 프로구단 방출 후 재도전', hasKboDraftHistory: false, salaryKrwBillion: 0.3, uniformNumber: 61, scoutingNote: '가상 선수 · 울산 웨일즈 육성 대상' },
    { id: 'ulsan-p036', name: '한유찬', age: 25, role: '타자', position: 'CF', ability: 60, potential: 66, isForeign: false, nationality: '한국', previousClub: '해외 독립리그 출신', hasKboDraftHistory: false, salaryKrwBillion: 0.3, uniformNumber: 3, scoutingNote: '가상 선수 · 울산 웨일즈 육성 대상' },
    { id: 'ulsan-p037', name: '전경현', age: 27, role: '타자', position: 'RF', ability: 58, potential: 62, isForeign: false, nationality: '한국', previousClub: '대학 졸업 후 입단', hasKboDraftHistory: false, salaryKrwBillion: 0.3, uniformNumber: 8, scoutingNote: '가상 선수 · 울산 웨일즈 육성 대상' },
    { id: 'ulsan-p038', name: '신우율', age: 23, role: '타자', position: 'LF', ability: 57, potential: 65, isForeign: false, nationality: '한국', previousClub: '해외 독립리그 출신', hasKboDraftHistory: false, salaryKrwBillion: 0.3, uniformNumber: 42, scoutingNote: '가상 선수 · 울산 웨일즈 육성 대상' },
    { id: 'ulsan-p039', name: '백은찬', age: 23, role: '타자', position: 'RF', ability: 57, potential: 66, isForeign: false, nationality: '한국', previousClub: '해외 독립리그 출신', hasKboDraftHistory: false, salaryKrwBillion: 0.3, uniformNumber: 53, scoutingNote: '가상 선수 · 울산 웨일즈 육성 대상' },

    // --- 2027 신인 10명 (2026-10-26 구단 발표, 김경환 → (실명 삭제) 교체 반영 · 전원 대졸 · 연봉 3,300만 원 · 등번호 미발표로 임시 배정) ---
    { id: 'ulsan-p040', name: '유하민', age: 23, role: '투수', position: 'RP', pitchRole: '중간', ability: 55, potential: 70, isForeign: false, nationality: '한국', previousClub: '대학 졸업 후 입단', hasKboDraftHistory: false, salaryKrwBillion: 0.33, uniformNumber: 50, scoutingNote: '가상 선수 · 울산 웨일즈 육성 대상' },
    { id: 'ulsan-p041', name: '이태기', age: 22, role: '투수', position: 'RP', pitchRole: '추격조', ability: 54, potential: 69, isForeign: false, nationality: '한국', previousClub: '해외 독립리그 출신', hasKboDraftHistory: false, salaryKrwBillion: 0.33, uniformNumber: 51, scoutingNote: '가상 선수 · 울산 웨일즈 육성 대상' },
    { id: 'ulsan-p042', name: '백상섭', age: 21, role: '타자', position: 'C', ability: 53, potential: 67, isForeign: false, nationality: '한국', previousClub: '해외 독립리그 출신', hasKboDraftHistory: false, salaryKrwBillion: 0.33, uniformNumber: 60, scoutingNote: '가상 선수 · 울산 웨일즈 육성 대상' },
    { id: 'ulsan-p043', name: '안하성', age: 22, role: '타자', position: 'C', ability: 54, potential: 68, isForeign: false, nationality: '한국', previousClub: '해외 독립리그 출신', hasKboDraftHistory: false, salaryKrwBillion: 0.33, uniformNumber: 62, scoutingNote: '가상 선수 · 울산 웨일즈 육성 대상' },
    { id: 'ulsan-p044', name: '김수호', age: 23, role: '타자', position: '2B', ability: 54, potential: 68, isForeign: false, nationality: '한국', previousClub: '해외 독립리그 출신', hasKboDraftHistory: false, salaryKrwBillion: 0.33, uniformNumber: 54, scoutingNote: '가상 선수 · 울산 웨일즈 육성 대상' },
    { id: 'ulsan-p045', name: '장상우', age: 22, role: '타자', position: 'SS', ability: 55, potential: 70, isForeign: false, nationality: '한국', previousClub: '前 프로구단 방출 후 재도전', hasKboDraftHistory: false, salaryKrwBillion: 0.33, uniformNumber: 55, scoutingNote: '가상 선수 · 울산 웨일즈 육성 대상' },
    { id: 'ulsan-p046', name: '강호기', age: 22, role: '타자', position: '3B', ability: 54, potential: 69, isForeign: false, nationality: '한국', previousClub: '前 프로구단 방출 후 재도전', hasKboDraftHistory: false, salaryKrwBillion: 0.33, uniformNumber: 56, scoutingNote: '가상 선수 · 울산 웨일즈 육성 대상' },
    { id: 'ulsan-p047', name: '안성열', age: 22, role: '타자', position: 'CF', ability: 54, potential: 69, isForeign: false, nationality: '한국', previousClub: '해외 독립리그 출신', hasKboDraftHistory: false, salaryKrwBillion: 0.33, uniformNumber: 57, scoutingNote: '가상 선수 · 울산 웨일즈 육성 대상' },
    { id: 'ulsan-p048', name: '허진혁', age: 21, role: '타자', position: 'RF', ability: 53, potential: 68, isForeign: false, nationality: '한국', previousClub: '前 프로구단 방출 후 재도전', hasKboDraftHistory: false, salaryKrwBillion: 0.33, uniformNumber: 58, scoutingNote: '가상 선수 · 울산 웨일즈 육성 대상' },
    { id: 'ulsan-p049', name: '심원환', age: 23, role: '타자', position: 'LF', ability: 53, potential: 68, isForeign: false, nationality: '한국', previousClub: '독립리그 출신', hasKboDraftHistory: false, salaryKrwBillion: 0.33, uniformNumber: 59, scoutingNote: '가상 선수 · 울산 웨일즈 육성 대상' },
  ];

  for (const p of roster) {
    const verifiedDob = VERIFIED_ULSAN_BIRTHDATES_BY_ID[p.id];
    if (verifiedDob) {
      p.birthDate = verifiedDob;
      p.birthYear = Number(verifiedDob.slice(0, 4));
      // 2027-01-01 기준 만 나이 정합화
      const y = Number(verifiedDob.slice(0, 4));
      const m = Number(verifiedDob.slice(5, 7));
      const d = Number(verifiedDob.slice(8, 10));
      p.age = 2027 - y - (m > 1 || (m === 1 && d > 1) ? 1 : 0);
      const prof = ULSAN_REAL_PROFILES_BY_ID[p.id];
      p.handedness = prof?.handedness;
      p.heightCm = prof?.heightCm;
      p.weightKg = prof?.weightKg;
    } else {
      // 가상 리그: 선수 ID 기반 결정적 가상 프로필 (생년월일·투타·신장·체중)
      let h = 2166136261;
      for (const ch of p.id) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
      const r = (k: number) => ((Math.imul(h ^ (k * 0x9e3779b1), 2246822519) >>> 0) % 10000) / 10000;
      const by = 2026 - p.age;
      const mm = 2 + Math.floor(r(1) * 11);
      const dd = 1 + Math.floor(r(2) * 28);
      p.birthDate = `{by}-{String(mm).padStart(2, '0')}-{String(dd).padStart(2, '0')}`;
      p.birthYear = by;
      const throwsL = r(3) < (p.role === '투수' ? 0.28 : 0.12);
      const batsL = throwsL ? r(4) < 0.85 : r(4) < 0.3;
      p.handedness = `{throwsL ? '좌투' : '우투'}{batsL ? '좌타' : '우타'}`;
      p.heightCm = Math.round(174 + r(5) * 16);
      p.weightKg = Math.round(72 + (p.heightCm - 174) * 0.9 + r(6) * 14);
    }
  }

  roster.forEach(applyUlsan2026RatingInPlace);

  return {
    realRosterRevision: ULSAN_REAL_ROSTER_REVISION,
    ratingRevision: ULSAN_RATING_REVISION,
    managerName: '한도윤',
    coachesSummary: '가상 지도자 · 감독·수석·배터리·투수·불펜·타격·수비 코치진',
    roster,
    seasonTransfersUsed: 0,
    maxTransfersPerSeason: 5,
    maxForeignPlayers: 6,
    foreignCapUsd: 100_000,
    domesticMinSalaryBillion: 0.3,
    transferHistory: [],
  };
}
