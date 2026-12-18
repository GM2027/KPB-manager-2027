import { legacyReserveNameHash } from './legacyNameSeeds';
import { Player, Position, TeamId } from '../types/kbo';
import { KBO_TEAMS } from './kboTeams';
import { KBO_OFFICIAL_HANDEDNESS } from './kboOfficialHandedness';
import { BIRTH_DATE_CORRECTIONS_BY_ID, VERIFIED_PLAYER_BIOS_BY_ID, VerifiedPlayerBio } from './verifiedPlayerBios';
import { buildBattingProfile, buildHiddenTrait, buildPitchRepertoire, buildPlayerAgent } from '../engine/deepFranchise';
import { ensurePlayerOotpRatingsInPlace } from '../engine/ootpRatingsEngine';
import { ensurePlayerPositionProficiencyInPlace } from '../engine/positionEngine';
import { calculateKoreanFullAge, syncEntityAgeInPlace } from '../engine/ageEngine';
import { emptyBatterStats, emptyPitcherStats } from '../engine/stats';

/**
 * 2027 KBO 보류선수 명단(2026-11-30 공시)에 올라 있으나 기본 DB에 없던 실존 국내 선수.
 * - 출처: 스포츠타임스 구단별 「2027 보류선수 명단」 (KBO 공시 기준)
 * - 공개 자료에는 이름·포지션 구분(투수/포수/내야수/외야수)만 있으므로
 *   세부 포지션·능력치는 2군 수준 추정치. 생년월일·투타·입단 정보는 KBO 공식 프로필 기준 (verifiedPlayerBios.ts)
 * - 1군 경력이 있는 전역·복귀 선수(tier 'exp')는 능력치를 조금 높게 추정
 */
export type ReserveGroup = '투수' | '포수' | '내야수' | '외야수';

export interface Real2027ReserveAdditionSpec {
  teamId: TeamId;
  name: string;
  group: ReserveGroup;
  /** 1군 경험이 있는 선수 (능력치 추정 상향) */
  exp?: boolean;
}

export const REAL_2027_RESERVE_ADDITIONS: readonly Real2027ReserveAdditionSpec[] = [
  { teamId: 'LG', name: '김윤석', group: '투수', exp: true },
  { teamId: 'LG', name: '이상용', group: '투수', exp: true },
  { teamId: 'LG', name: '이종진', group: '투수' },
  { teamId: 'LG', name: '정지현', group: '투수' },
  { teamId: 'LG', name: '전경완', group: '포수' },
  { teamId: 'LG', name: '김대완', group: '내야수' },
  { teamId: '한화', name: '장유후', group: '투수' },
  { teamId: '한화', name: '이지승', group: '내야수' },
  { teamId: '한화', name: '이도호', group: '외야수' },
  { teamId: 'SSG', name: '김도훈', group: '투수' },
  { teamId: 'SSG', name: '변건욱', group: '투수' },
  { teamId: 'SSG', name: '신상윤', group: '투수' },
  { teamId: 'SSG', name: '이준규', group: '투수' },
  { teamId: 'SSG', name: '최용진', group: '투수' },
  { teamId: 'SSG', name: '안재윤', group: '내야수' },
  { teamId: 'SSG', name: '김정문', group: '외야수' },
  { teamId: 'SSG', name: '오시호', group: '외야수' },
  { teamId: '삼성', name: '김백선', group: '투수' },
  { teamId: '삼성', name: '서현완', group: '투수' },
  { teamId: '삼성', name: '김상주', group: '내야수' },
  { teamId: '삼성', name: '이진웅', group: '외야수' },
  { teamId: 'NC', name: '김준윤', group: '투수' },
  { teamId: 'NC', name: '송명규', group: '투수', exp: true },
  { teamId: 'NC', name: '이용진', group: '투수', exp: true },
  { teamId: 'NC', name: '이준후', group: '투수' },
  { teamId: 'NC', name: '신용식', group: '포수' },
  { teamId: 'NC', name: '신성후', group: '내야수' },
  { teamId: 'NC', name: '박한겸', group: '외야수' },
  { teamId: 'KT', name: '장민후', group: '투수' },
  { teamId: 'KT', name: '한승준', group: '투수' },
  { teamId: 'KT', name: '손민식', group: '내야수' },
  { teamId: 'KT', name: '정준용', group: '외야수' },
  { teamId: '롯데', name: '김기진', group: '투수' },
  { teamId: '롯데', name: '김창현', group: '투수' },
  { teamId: '롯데', name: '김태규', group: '투수' },
  { teamId: '롯데', name: '김한겸', group: '투수' },
  { teamId: '롯데', name: '이승훈', group: '투수', exp: true },
  { teamId: '롯데', name: '박건욱', group: '포수' },
  { teamId: '롯데', name: '정대성', group: '내야수' },
  { teamId: '롯데', name: '조민용', group: '외야수' },
  { teamId: 'KIA', name: '강효중', group: '투수', exp: true },
  { teamId: 'KIA', name: '지훈', group: '투수' },
  { teamId: 'KIA', name: '권다겸', group: '포수' },
  { teamId: 'KIA', name: '박종현', group: '내야수' },
  { teamId: 'KIA', name: '엄준훈', group: '내야수' },
  { teamId: '두산', name: '김동진', group: '투수', exp: true },
  { teamId: '두산', name: '김영훈', group: '투수' },
  { teamId: '두산', name: '박성제', group: '내야수' },
  { teamId: '키움', name: '김동원', group: '투수' },
  { teamId: '키움', name: '이강진', group: '투수', exp: true },
  { teamId: '키움', name: '최현욱', group: '투수' },
  { teamId: '키움', name: '김동민', group: '포수' },
  { teamId: '키움', name: '김시준', group: '포수' },
  { teamId: '키움', name: '권혁범', group: '내야수' },
  { teamId: '키움', name: '박채준', group: '외야수' },
  { teamId: '키움', name: '전태훈', group: '외야수' },
];

export const real2027ReserveAdditionId = (spec: Real2027ReserveAdditionSpec) =>
  `reserve2027-${spec.teamId}-${spec.name}`;

function hashName(s: string): number {
  let h = 0;
  for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h;
}

function applyVerifiedProfileFields(player: Player, v: VerifiedPlayerBio): void {
  if (!player.permanentId) player.permanentId = v.permanentId;
  player.birthDate = v.birthDate;
  player.birthYear = Number(v.birthDate.slice(0, 4));
  player.heightCm = v.heightCm;
  player.weightKg = v.weightKg;
  const hand = KBO_OFFICIAL_HANDEDNESS[player.id];
  if (hand) {
    player.throws = hand[0];
    player.bats = hand[1];
  }
  player.school = v.school;
  player.acquisitionInfo = { ...v.acquisitionInfo };
  player.dataVerification = { ...player.dataVerification, bioSource: 'KBO 공식 홈페이지 선수 프로필(2026-12-13 조회) · 능력치는 추정' };
}

/**
 * 추정 프로필로 만들어진 선수를 KBO 공식 프로필로 1회 정정 (생년월일 미상일 때만) + 기본 DB 생년월일 오류 정정. 에디터 수정 선수 제외.
 * 능력치·포지션·등록 상태·계약·기록은 변경하지 않음
 */
export function correctVerifiedPlayerBiosInPlace(
  players: Record<string, Player>,
  referenceIsoDate: string,
  editorTouchedIds: ReadonlySet<string>
): void {
  for (const [id, v] of Object.entries(VERIFIED_PLAYER_BIOS_BY_ID)) {
    const p = players[id];
    if (!p || p.birthDate || editorTouchedIds.has(id)) continue;
    applyVerifiedProfileFields(p, v);
    if (p.role === '타자') p.battingProfile = buildBattingProfile(p);
    if (p.rosterTier !== '은퇴') syncEntityAgeInPlace(p, referenceIsoDate);
  }
  for (const [id, [wrong, right]] of Object.entries(BIRTH_DATE_CORRECTIONS_BY_ID)) {
    const p = players[id];
    if (!p || p.birthDate !== wrong || editorTouchedIds.has(id)) continue;
    p.birthDate = right;
    p.birthYear = Number(right.slice(0, 4));
    if (p.rosterTier !== '은퇴') syncEntityAgeInPlace(p, referenceIsoDate);
  }
}

export function buildReal2027ReserveAdditionPlayer(spec: Real2027ReserveAdditionSpec, season = 2027): Player {
  const h = legacyReserveNameHash(spec.teamId, spec.name) ?? hashName(`${spec.teamId}${spec.name}`);
  const isPitcher = spec.group === '투수';
  const position: Position = isPitcher
    ? 'RP'
    : spec.group === '포수'
    ? 'C'
    : spec.group === '내야수'
    ? (['2B', 'SS', '3B', '1B'] as const)[h % 4]
    : (['LF', 'CF', 'RF'] as const)[h % 3];
  const ability = spec.exp ? 60 + (h % 4) : 52 + (h % 6);
  const potential = Math.max(ability + 6, (spec.exp ? 68 : 64) + (h % 6));
  const verified = VERIFIED_PLAYER_BIOS_BY_ID[real2027ReserveAdditionId(spec)];
  const age =
    calculateKoreanFullAge(verified?.birthDate, `${season}-01-01`) ?? (spec.exp ? 25 + (h % 3) : 22 + (h % 4));
  const short = KBO_TEAMS[spec.teamId].shortName;
  const player: Player = {
    id: real2027ReserveAdditionId(spec),
    originType: 'real',
    name: spec.name,
    teamId: spec.teamId,
    category: '국내',
    role: isPitcher ? '투수' : '타자',
    position,
    pitchRole: isPitcher ? '중간' : undefined,
    age,
    birthYear: undefined,
    birthDate: null,
    heightCm: null,
    weightKg: null,
    bats: null,
    throws: null,
    school: null,
    ability,
    potential,
    abilityStatus: '확정',
    form: 0,
    fatigue: 8,
    lastPitchedRound: -10,
    consecutiveAppearances: 0,
    rosterTier: '2군',
    gameDayActive: false,
    contract: {
      status: '확정',
      currency: 'KRW',
      years: 1,
      yearsRemaining: 1,
      annualSalary: 0.33,
      signingBonus: 0,
      totalValue: 0.33,
      note: `${short} 2027 보류선수 명단 등재 (2026-11-30 KBO 공시) · 연봉 미발표 (최저연봉 기준)`,
      startSeason: season,
      endSeason: season,
    },
    injury: null,
    morale: '만족',
    trainingFocus: isPitcher ? '제구' : '타격',
    serviceYears: spec.exp ? 3 : 1,
    seasonRatingDelta: 0,
    lastEvaluatedAtTeamGames: 0,
    stats: isPitcher ? emptyPitcherStats() : emptyBatterStats(),
    postseasonStats: isPitcher ? emptyPitcherStats() : emptyBatterStats(),
    futuresStats: { G: 0, AB: 0, H: 0, HR: 0, RBI: 0, outs: 0, ER: 0, SO: 0, W: 0, L: 0 },
    militaryStatus: '미확인',
    militaryNote: '병역 정보 미확인 (공시 명단 기준 추가 선수)',
    dataVerification: {
      bioSource: 'KBO 2027 보류선수 공시(2026-11-30) · 세부 능력치·생년월일은 추정',
    },
    nationality: '한국',
    registrationDays: spec.exp ? 200 : 0,
  };
  if (verified) applyVerifiedProfileFields(player, verified);
  if (isPitcher) player.pitchRepertoire = buildPitchRepertoire(player);
  else {
    player.battingProfile = buildBattingProfile(player);
    ensurePlayerPositionProficiencyInPlace(player);
  }
  player.hiddenTrait = buildHiddenTrait(player);
  player.agent = buildPlayerAgent(player);
  ensurePlayerOotpRatingsInPlace(player);
  return player;
}

/** 아직 없는 공시 선수만 추가. 이미 같은 구단에 같은 이름의 현역 선수가 있으면 건너뜀. 추가한 id 목록 반환 */
export function addReal2027ReservePlayersInPlace(players: Record<string, Player>, season = 2027): string[] {
  const added: string[] = [];
  const inactive = new Set(['FA', '은퇴', '해외이적', '제외후보']);
  for (const spec of REAL_2027_RESERVE_ADDITIONS) {
    const id = real2027ReserveAdditionId(spec);
    if (players[id]) continue;
    const dup = Object.values(players).some(
      (p) => p.teamId === spec.teamId && p.name === spec.name && p.category === '국내' && !inactive.has(p.rosterTier)
    );
    if (dup) continue;
    const np = buildReal2027ReserveAdditionPlayer(spec, season);
    // 정식선수 정원(68명)이 찬 구단은 기존 선수를 밀어내지 않고 육성선수로 등록
    const official = Object.values(players).filter(
      (p) => p.teamId === spec.teamId && (p.rosterTier === '1군' || p.rosterTier === '2군')
    ).length;
    if (official >= 68) {
      np.rosterTier = '육성';
      np.contract.note = `${np.contract.note} · 정식선수 정원 초과로 육성선수 등록`;
    }
    players[id] = np;
    added.push(id);
  }
  return added;
}
