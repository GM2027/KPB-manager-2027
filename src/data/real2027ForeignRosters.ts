import { calculateKoreanFullAge, parseIsoDate } from '../engine/ageEngine';
import { isMilitaryServing } from '../engine/militaryEngine';
import { ensurePlayerOotpRatingsInPlace } from '../engine/ootpRatingsEngine';
import { ensurePlayerPositionProficiencyInPlace } from '../engine/positionEngine';
import { emptyBatterStats, emptyPitcherStats } from '../engine/stats';
import { REAL_KBO_RETIRED_NUMBERS } from './playerMetadata';
import {
  CareerBatterStats,
  CareerPitcherStats,
  CareerSave,
  Player,
  PlayerTeamHistoryEntry,
  Position,
  TeamId,
  V18BattingRatings,
  V18PitchingRatings,
  V18SeasonStatRecord,
} from '../types/kbo';

export interface Real2027ForeignDepartureSpec {
  v18SourceId: string;
  teamId: TeamId;
  name: string;
  targetTier: '제외후보' | '해외이적';
  releaseDate: string;
  releaseNote: string;
  overseasDestination?: string;
}

export interface Real2027ForeignRetainUpdateSpec {
  v18SourceId: string;
  teamId: TeamId;
  name: string;
  ability?: number;
  potential?: number;
  annualSalaryUsd: number;
  signingBonusUsd: number;
  totalValueUsd: number;
  years?: number;
  endSeason?: number;
  contractNote: string;
  /** 발표 전 이 게임이 쓰던 계약 문구 (기존 세이브 정정용) */
  previousNote?: string;
  kboAdaptation?: number;
}

export interface Real2027ForeignAdditionSpec {
  id: string;
  teamId: TeamId;
  name: string;
  isVirtual?: boolean;
  category: '외국인' | '아시아쿼터';
  role: '투수' | '타자';
  position: Position;
  pitchRole?: Player['pitchRole'];
  secondaryPositions?: Position[];
  birthDate: string;
  heightCm: number;
  weightKg: number;
  throws: 'L' | 'R';
  bats: 'L' | 'R' | 'S';
  nationality: string;
  previousLeagueClub: string;
  ability: number;
  potential: number;
  years: number;
  annualSalaryUsd: number;
  signingBonusUsd: number;
  totalValueUsd: number;
  contractNote: string;
  kboAdaptation: number;
  foreignAdaptationProfile: NonNullable<Player['foreignAdaptationProfile']>;
  preferredUniformNumber?: number;
  battingRatings?: V18BattingRatings;
  pitchingRatings?: V18PitchingRatings;
  careerTeamHistory: PlayerTeamHistoryEntry[];
  historicalSeasons?: V18SeasonStatRecord[];
  careerPitcherStats?: CareerPitcherStats;
  careerBatterStats?: CareerBatterStats;
}

/**
 * 2026시즌 종료 후 이탈(재계약 포기 · 보류 제외 · MLB/NPB 이적)한 구단별 외국인·아시아쿼터 명단
 * - 2026년 12월 9일 기준 KBO 공식 보류선수 공시 및 구단 발표 반영
 */
export const REAL_2027_FOREIGN_DEPARTURES: readonly Real2027ForeignDepartureSpec[] = [
];

/** 게임 DB 작성 뒤 재계약이 발표된 외국인: 예전 '보류권 유지' 계약 그대로인 개막 전 세이브만 발표 조건으로 교체 */
export function applyAnnounced2027ForeignRenewalsInPlace(career: CareerSave): void {
  if (career.season !== 2027 || career.gamesPlayed > 0) return;
  for (const upd of REAL_2027_FOREIGN_RETAIN_UPDATES) {
    if (!upd.previousNote) continue;
    for (const p of Object.values(career.players)) {
      if (p.teamId !== upd.teamId || p.contract?.note !== upd.previousNote) continue;
      if (p.contract.status !== '확정' || career.editorOriginals?.players?.[p.id]) continue;
      p.contract = {
        ...p.contract,
        annualSalary: upd.annualSalaryUsd,
        signingBonus: upd.signingBonusUsd,
        totalValue: upd.totalValueUsd,
        note: upd.contractNote,
      };
    }
  }
}

/**
 * 2027시즌 재계약 확정 또는 보류권 유지 기존 외국인·아시아쿼터 계약·능력치 최신화
 */
export const REAL_2027_FOREIGN_RETAIN_UPDATES: readonly Real2027ForeignRetainUpdateSpec[] = [
];

/**
 * 2027시즌 신규 영입 · 2026 시즌 중 대체 합류 후 2027 재계약 확정 실존 외국인·아시아쿼터 17인
 */
export const REAL_2027_FOREIGN_ADDITIONS: readonly Real2027ForeignAdditionSpec[] = [
];

/**
 * 2027시즌 개막 시점 미영입 공석 구단(삼성 1 · KT 1 · 두산 2 · NC 3)을 KBO 3+1 정원에 맞춰 자동 충원하는 가상 외국인 7인
 * - KBO 신규 외국인 상한($1,000,000) 및 동일 보직 최대 2명 규정 준수
 * - originType: 'virtual'로 등록되어 국가별 비중복 가상 프로필 이미지 자동 배정
 */
export const REAL_2027_VACANT_SLOT_VIRTUAL_FOREIGNS: readonly Real2027ForeignAdditionSpec[] = [
];

function allocateTeamUniformNumber(
  players: Record<string, Player>,
  teamId: TeamId,
  preferred?: number
): number {
  const retired = new Set<number>(REAL_KBO_RETIRED_NUMBERS[teamId] ?? []);
  const used = new Set<number>();
  for (const p of Object.values(players)) {
    if (
      p.teamId === teamId &&
      p.rosterTier !== '은퇴' &&
      p.rosterTier !== '해외이적' &&
      p.rosterTier !== '제외후보' &&
      p.rosterTier !== 'FA' &&
      typeof p.uniformNumber === 'number'
    ) {
      used.add(p.uniformNumber);
    }
  }
  if (typeof preferred === 'number' && !used.has(preferred) && !retired.has(preferred)) {
    return preferred;
  }
  for (let n = 40; n <= 69; n++) {
    if (!used.has(n) && !retired.has(n)) return n;
  }
  for (let n = 1; n <= 99; n++) {
    if (!used.has(n) && !retired.has(n)) return n;
  }
  return 99;
}

export function buildReal2027ForeignPlayer(
  spec: Real2027ForeignAdditionSpec,
  players: Record<string, Player>
): Player {
  const parsed = parseIsoDate(spec.birthDate);
  const birthYear = parsed?.year ?? 1997;
  const age = calculateKoreanFullAge(spec.birthDate, '2027-01-01') ?? Math.max(18, 2027 - birthYear - 1);
  const endSeason = 2027 + Math.max(1, spec.years) - 1;
  const uniformNumber = allocateTeamUniformNumber(players, spec.teamId, spec.preferredUniformNumber);

  const player: Player = {
    id: spec.id,
    v18SourceId: spec.id,
    originType: spec.isVirtual ? 'virtual' : 'real',
    name: spec.name,
    teamId: spec.teamId,
    category: spec.category,
    role: spec.role,
    position: spec.position,
    pitchRole: spec.role === '투수' ? (spec.pitchRole ?? (spec.position === 'SP' ? '선발' : '필승조')) : undefined,
    secondaryPositions: spec.role === '타자' ? spec.secondaryPositions : undefined,
    age,
    birthYear,
    birthDate: spec.birthDate,
    heightCm: spec.heightCm,
    weightKg: spec.weightKg,
    bats: spec.bats,
    throws: spec.throws,
    school: null,
    debutYear: spec.historicalSeasons && spec.historicalSeasons.length > 0 ? 2026 : 2027,
    draftYear: null,
    militaryStatus: '해당 없음',
    militaryNote: '외국인/아시아쿼터 선수 (병역 해당 없음)',
    dataVerification: {
      verifiedAt: '2026-12-09',
      bioSource: '2027 KBO 구단 공식 발표 및 보류선수 공시 (2026-12-09 기준)',
    },
    ability: spec.ability,
    potential: Math.max(spec.ability, spec.potential),
    abilityStatus: '확정',
    form: 0,
    fatigue: 0,
    lastPitchedRound: 0,
    consecutiveAppearances: 0,
    rosterTier: '1군',
    gameDayActive: true,
    contract: {
      status: '확정',
      currency: 'USD',
      years: spec.years,
      yearsRemaining: spec.years,
      annualSalary: spec.annualSalaryUsd,
      signingBonus: spec.signingBonusUsd,
      totalValue: spec.totalValueUsd,
      startSeason: 2027,
      endSeason,
      isFAEligible: false,
      faGrade: null,
      note: spec.contractNote,
    },
    injury: null,
    morale: '보통',
    trainingFocus: null,
    serviceYears: spec.historicalSeasons && spec.historicalSeasons.length > 0 ? 1 : 0,
    registrationDays: spec.historicalSeasons && spec.historicalSeasons.length > 0 ? 145 : 0,
    clubTenureSeasons: spec.historicalSeasons && spec.historicalSeasons.length > 0 ? 1 : 0,
    careerSeasons: spec.careerPitcherStats?.seasons ?? spec.careerBatterStats?.seasons ?? 1,
    careerStats: spec.careerPitcherStats ?? spec.careerBatterStats,
    careerHits: spec.careerBatterStats?.H,
    careerHR: spec.careerBatterStats?.HR,
    careerWins: spec.careerPitcherStats?.W,
    careerSO: spec.careerPitcherStats?.SO,
    careerTeamHistory: spec.careerTeamHistory.map((e) => ({ ...e })),
    historicalSeasons: spec.historicalSeasons ? spec.historicalSeasons.map((s) => ({ ...s })) : undefined,
    previousLeagueClub: spec.previousLeagueClub,
    isOneClubMan: false,
    uniformNumber,
    nationality: spec.nationality,
    kboAdaptation: spec.kboAdaptation,
    foreignAdaptationProfile: spec.foreignAdaptationProfile,
    recent3YrScore: spec.ability,
    seasonRatingDelta: 0,
    lastEvaluatedAtTeamGames: 0,
    stats: spec.role === '타자' ? emptyBatterStats(false) : emptyPitcherStats(false),
    postseasonStats: spec.role === '타자' ? emptyBatterStats(false) : emptyPitcherStats(false),
    v18Ratings: {
      overall: spec.ability,
      potential: Math.max(spec.ability, spec.potential),
      batting: spec.battingRatings ? { ...spec.battingRatings } : null,
      pitching: spec.pitchingRatings ? { ...spec.pitchingRatings } : null,
    },
    acquisitionInfo: {
      type: spec.category === '아시아쿼터' ? '아시아쿼터' : '외국인',
      draftYear: 2027,
      label: spec.isVirtual
        ? '2027 가상 외국인 영입'
        : spec.category === '아시아쿼터'
          ? '2027 아시아쿼터'
          : '2027 외국인',
    },
    growthCurveProfile: age >= 32 ? '철강왕' : '표준',
  };

  if (player.role === '타자') {
    ensurePlayerPositionProficiencyInPlace(player);
  }
  ensurePlayerOotpRatingsInPlace(player);
  return player;
}

/**
 * 신규 커리어 생성 시(buildAll10TeamsFromV18Dataset) 10개 구단 외국인·아시아쿼터를
 * 2026년 12월 9일 기준 2027시즌 실제 현실 로스터로 반영합니다.
 */
export function applyReal2027ForeignRostersToRawPlayersInPlace(players: Record<string, Player>): void {
  // 1) 2026 종료 후 이탈/교체/해외이적 선수 비활성화 (히스토리/초상화 참조는 유지)
  for (const dep of REAL_2027_FOREIGN_DEPARTURES) {
    const p =
      players[dep.v18SourceId] ??
      Object.values(players).find(
        (x) =>
          (x.v18SourceId === dep.v18SourceId || (x.teamId === dep.teamId && x.name === dep.name)) &&
          x.category !== '국내'
      );
    if (!p) continue;
    p.formerTeamId = dep.teamId;
    p.rosterTier = dep.targetTier;
    p.gameDayActive = false;
    p.uniformNumber = undefined;
    p.releasedAfter2026 = true;
    p.releaseDate = dep.releaseDate;
    p.releaseNote = dep.releaseNote;
    p.contract = {
      ...p.contract,
      status: '만료',
      yearsRemaining: 0,
      isFAEligible: false,
      note: dep.releaseNote,
    };
  }

  // 2) 2027 재계약 확정 및 보류권 유지 선수 계약·능력치 최신화
  for (const upd of REAL_2027_FOREIGN_RETAIN_UPDATES) {
    const p =
      players[upd.v18SourceId] ??
      Object.values(players).find(
        (x) =>
          (x.v18SourceId === upd.v18SourceId || (x.teamId === upd.teamId && x.name === upd.name)) &&
          x.category !== '국내'
      );
    if (!p) continue;
    if (typeof upd.ability === 'number') {
      p.ability = upd.ability;
    }
    if (typeof upd.potential === 'number') {
      p.potential = Math.max(p.ability, upd.potential);
    }
    if (p.v18Ratings) {
      p.v18Ratings.overall = p.ability;
      p.v18Ratings.potential = p.potential;
    }
    if (p.v18Evaluation) {
      p.v18Evaluation.ovr = p.ability;
      p.v18Evaluation.pot = p.potential;
    }
    const years = upd.years ?? 1;
    const endSeason = upd.endSeason ?? 2027 + years - 1;
    p.contract = {
      status: '확정',
      currency: 'USD',
      years,
      yearsRemaining: years,
      annualSalary: upd.annualSalaryUsd,
      signingBonus: upd.signingBonusUsd,
      totalValue: upd.totalValueUsd,
      startSeason: 2027,
      endSeason,
      isFAEligible: false,
      faGrade: null,
      note: upd.contractNote,
    };
    if (typeof upd.kboAdaptation === 'number') {
      p.kboAdaptation = upd.kboAdaptation;
    }
    p.ootpRatings = undefined;
    ensurePlayerOotpRatingsInPlace(p);
  }

  // 3) 2027 신규 영입 및 2026 중도 합류 재계약 외국인·아시아쿼터 17인 추가
  for (const spec of REAL_2027_FOREIGN_ADDITIONS) {
    if (players[spec.id]) continue;
    players[spec.id] = buildReal2027ForeignPlayer(spec, players);
  }

  // 4) 공석 구단(삼성 1 · KT 1 · 두산 2 · NC 3) 가상 외국인 자동 충원 (10개 구단 전원 3+1 완비)
  for (const spec of REAL_2027_VACANT_SLOT_VIRTUAL_FOREIGNS) {
    if (players[spec.id]) continue;
    players[spec.id] = buildReal2027ForeignPlayer(spec, players);
  }
}

/**
 * 개막 전(gamesPlayed === 0) 세이브 마이그레이션 직후 구단별 1군 28명(선발5·불펜8·라인업9·벤치6) 및
 * KBO 정식 등록선수 68명 정원, 고아 1군 투수/야수 방지 규칙을 엄격히 보정합니다.
 */
export function rebalancePreSeason2027ClubRosterInPlace(
  career: CareerSave,
  teamIds?: TeamId[]
): void {
  const targets = teamIds ?? (Object.keys(career.teams) as TeamId[]);
  for (const tid of targets) {
    const ts = career.teams[tid];
    if (!ts) continue;

    const isEligiblePlayer = (id: string, role?: '투수' | '타자') => {
      const p = career.players[id];
      return Boolean(
        p &&
          p.teamId === tid &&
          (!role || p.role === role) &&
          (p.rosterTier === '1군' || p.rosterTier === '2군') &&
          !isMilitaryServing(p.militaryStatus)
      );
    };

    const dedupe = (ids: string[], role?: '투수' | '타자') => {
      const seen = new Set<string>();
      const out: string[] = [];
      for (const id of ids) {
        if (!seen.has(id) && isEligiblePlayer(id, role)) {
          seen.add(id);
          out.push(id);
        }
      }
      return out;
    };

    ts.rotationOrder = dedupe(ts.rotationOrder ?? [], '투수');
    const rotSet = new Set(ts.rotationOrder);
    ts.bullpenOrder = dedupe(ts.bullpenOrder ?? [], '투수').filter((id) => !rotSet.has(id));
    ts.lineupOrder = dedupe(ts.lineupOrder ?? [], '타자');
    const luSet = new Set(ts.lineupOrder);
    ts.benchOrder = dedupe(ts.benchOrder ?? [], '타자').filter((id) => !luSet.has(id));

    const activeTeamPitchers = Object.values(career.players)
      .filter(
        (p) =>
          p.teamId === tid &&
          p.role === '투수' &&
          (p.rosterTier === '1군' || p.rosterTier === '2군') &&
          !isMilitaryServing(p.militaryStatus) &&
          !p.injury
      )
      .sort(
        (a, b) =>
          b.ability + (b.category !== '국내' ? 6 : 0) - (a.ability + (a.category !== '국내' ? 6 : 0))
      );

    if (ts.rotationOrder.length > 5) {
      ts.rotationOrder.sort((a, b) => {
        const pa = career.players[a];
        const pb = career.players[b];
        const sa = (pa?.ability ?? 0) + (pa?.category === '외국인' ? 8 : pa?.category === '아시아쿼터' ? 4 : 0);
        const sb = (pb?.ability ?? 0) + (pb?.category === '외국인' ? 8 : pb?.category === '아시아쿼터' ? 4 : 0);
        return sb - sa;
      });
      const overflow = ts.rotationOrder.splice(5);
      for (const pid of overflow) {
        if (!ts.bullpenOrder.includes(pid)) ts.bullpenOrder.push(pid);
      }
    }
    while (ts.rotationOrder.length < 5) {
      const nextSp = activeTeamPitchers.find(
        (p) => !ts.rotationOrder.includes(p.id) && !ts.bullpenOrder.includes(p.id)
      );
      if (!nextSp) break;
      nextSp.position = 'SP';
      nextSp.pitchRole = '선발';
      ts.rotationOrder.push(nextSp.id);
    }

    if (ts.bullpenOrder.length > 8) {
      ts.bullpenOrder.sort((a, b) => {
        const pa = career.players[a];
        const pb = career.players[b];
        const sa =
          (pa?.ability ?? 0) +
          (pa?.category === '외국인' ? 8 : pa?.category === '아시아쿼터' ? 6 : 0) +
          (pa?.position === 'CL' ? 5 : 0);
        const sb =
          (pb?.ability ?? 0) +
          (pb?.category === '외국인' ? 8 : pb?.category === '아시아쿼터' ? 6 : 0) +
          (pb?.position === 'CL' ? 5 : 0);
        return sb - sa;
      });
      const demoted = ts.bullpenOrder.splice(8);
      for (const pid of demoted) {
        const pl = career.players[pid];
        if (pl) {
          pl.rosterTier = '2군';
          pl.gameDayActive = false;
        }
      }
    }
    while (ts.bullpenOrder.length < 8) {
      const nextRp = activeTeamPitchers.find(
        (p) => !ts.rotationOrder.includes(p.id) && !ts.bullpenOrder.includes(p.id)
      );
      if (!nextRp) break;
      if (nextRp.position === 'SP') {
        nextRp.position = 'RP';
        nextRp.pitchRole = '중간';
      }
      ts.bullpenOrder.push(nextRp.id);
    }

    const activeTeamHitters = Object.values(career.players)
      .filter(
        (p) =>
          p.teamId === tid &&
          p.role === '타자' &&
          (p.rosterTier === '1군' || p.rosterTier === '2군') &&
          !isMilitaryServing(p.militaryStatus) &&
          !p.injury
      )
      .sort(
        (a, b) =>
          b.ability + (b.category !== '국내' ? 6 : 0) - (a.ability + (a.category !== '국내' ? 6 : 0))
      );

    if (ts.lineupOrder.length > 9) {
      const overflowLu = ts.lineupOrder.splice(9);
      for (const hid of overflowLu) {
        if (!ts.benchOrder.includes(hid)) ts.benchOrder.unshift(hid);
      }
    }
    while (ts.lineupOrder.length < 9) {
      const nextBat =
        ts.benchOrder
          .map((id) => career.players[id])
          .find((p): p is Player => Boolean(p && !ts.lineupOrder.includes(p.id))) ??
        activeTeamHitters.find(
          (p) => !ts.lineupOrder.includes(p.id) && !ts.benchOrder.includes(p.id)
        );
      if (!nextBat) break;
      ts.benchOrder = ts.benchOrder.filter((id) => id !== nextBat.id);
      ts.lineupOrder.push(nextBat.id);
    }

    if (ts.benchOrder.length > 6) {
      ts.benchOrder.sort((a, b) => {
        const pa = career.players[a];
        const pb = career.players[b];
        const sa =
          (pa?.ability ?? 0) +
          (pa?.category !== '국내' ? 10 : 0) +
          (pa?.position === 'C' ? 4 : 0);
        const sb =
          (pb?.ability ?? 0) +
          (pb?.category !== '국내' ? 10 : 0) +
          (pb?.position === 'C' ? 4 : 0);
        return sb - sa;
      });
      const demotedBench = ts.benchOrder.splice(6);
      for (const hid of demotedBench) {
        const pl = career.players[hid];
        if (pl) {
          pl.rosterTier = '2군';
          pl.gameDayActive = false;
        }
      }
    }
    while (ts.benchOrder.length < 6) {
      const nextBench = activeTeamHitters.find(
        (p) => !ts.lineupOrder.includes(p.id) && !ts.benchOrder.includes(p.id)
      );
      if (!nextBench) break;
      ts.benchOrder.push(nextBench.id);
    }

    // 1군 엔트리(28명)와 실제 rosterTier/gameDayActive 완전 동기화 (고아 1군 선수 제거)
    const activeOrderIds = new Set<string>([
      ...ts.rotationOrder,
      ...ts.bullpenOrder,
      ...ts.lineupOrder,
      ...ts.benchOrder,
    ]);
    for (const p of Object.values(career.players)) {
      if (p.teamId !== tid) continue;
      if (activeOrderIds.has(p.id)) {
        p.rosterTier = '1군';
        p.gameDayActive = !p.injury;
      } else if (p.rosterTier === '1군') {
        p.rosterTier = '2군';
        p.gameDayActive = false;
      }
    }

    // KBO 정식 등록선수 68명 정원 준수 (초과 시 최하위 2군 국내 자원을 육성선수로 전환)
    const officialPlayers = Object.values(career.players).filter(
      (p) =>
        p.teamId === tid &&
        (p.rosterTier === '1군' || p.rosterTier === '2군') &&
        !isMilitaryServing(p.militaryStatus)
    );
    if (officialPlayers.length > 68) {
      const overflowCount = officialPlayers.length - 68;
      const trimCands = officialPlayers
        .filter((p) => p.rosterTier === '2군' && p.category === '국내')
        .sort((a, b) => a.ability + a.potential * 0.4 - (b.ability + b.potential * 0.4));
      for (const dp of trimCands.slice(0, overflowCount)) {
        dp.rosterTier = '육성';
        dp.gameDayActive = false;
      }
    }
  }
}

/**
 * 개막 전(gamesPlayed === 0 && season === 2027) 기존 세이브에서 공석 외국인 슬롯(3명 미만)이 남아있는 구단에
 * 가상 외국인을 안전 충원합니다.
 */
export function migrateFillVacant2027ForeignSlotsInPlace(career: CareerSave): boolean {
  if (career.season !== 2027 || career.gamesPlayed > 0) return false;
  let changed = false;
  const touchedTeams = new Set<TeamId>();

  const isActiveRegularForeign = (p: Player, tid: TeamId) =>
    p.teamId === tid &&
    p.category === '외국인' &&
    p.rosterTier !== '은퇴' &&
    p.rosterTier !== '해외이적' &&
    p.rosterTier !== '제외후보' &&
    p.rosterTier !== 'FA';

  for (const spec of REAL_2027_VACANT_SLOT_VIRTUAL_FOREIGNS) {
    if (career.players[spec.id]) continue;
    const activeRegs = Object.values(career.players).filter((p) =>
      isActiveRegularForeign(p, spec.teamId)
    );
    if (activeRegs.length >= 3) continue;
    const sameRoleCount = activeRegs.filter((p) => p.role === spec.role).length;
    if (sameRoleCount >= 2) continue;

    const created = buildReal2027ForeignPlayer(spec, career.players);
    career.players[created.id] = created;
    changed = true;
    touchedTeams.add(spec.teamId);

    const ts = career.teams[spec.teamId];
    if (ts) {
      if (created.role === '투수') {
        if (!ts.rotationOrder.includes(created.id)) {
          ts.rotationOrder.unshift(created.id);
        }
      } else if (!ts.lineupOrder.includes(created.id) && !ts.benchOrder.includes(created.id)) {
        ts.benchOrder.unshift(created.id);
      }
    }
  }

  if (touchedTeams.size > 0) {
    rebalancePreSeason2027ClubRosterInPlace(career, Array.from(touchedTeams));
  }

  return changed;
}

/**
 * 개막 전(gamesPlayed === 0 && season === 2027) 기존 세이브에 대한 1회 안전 마이그레이션
 */
export function migratePreSeason2027RealForeignRostersInPlace(career: CareerSave): boolean {
  if (career.season !== 2027 || career.gamesPlayed > 0) return false;
  const editorTouchedIds = new Set(Object.keys(career.editorOriginals?.players ?? {}));

  // 사용자가 이미 에디터로 외국인을 건드렸거나 직접 외국인 계약을 진행한 세이브면 비파괴 보존
  const hasUserSignedForeign = (career.transactionLogs ?? []).some(
    (log) =>
      log.teamId === career.playerTeamId &&
      (log.summary.includes('외국인 영입') || log.summary.includes('아시아쿼터 영입'))
  );
  if (hasUserSignedForeign) return false;

  const departedIds = new Set<string>();
  for (const dep of REAL_2027_FOREIGN_DEPARTURES) {
    const p =
      career.players[dep.v18SourceId] ??
      Object.values(career.players).find(
        (x) =>
          (x.v18SourceId === dep.v18SourceId || (x.teamId === dep.teamId && x.name === dep.name)) &&
          x.category !== '국내'
      );
    if (!p || editorTouchedIds.has(p.id)) continue;
    p.formerTeamId = dep.teamId;
    p.rosterTier = dep.targetTier;
    p.gameDayActive = false;
    p.uniformNumber = undefined;
    p.releasedAfter2026 = true;
    p.releaseDate = dep.releaseDate;
    p.releaseNote = dep.releaseNote;
    p.contract = {
      ...p.contract,
      status: '만료',
      yearsRemaining: 0,
      isFAEligible: false,
      note: dep.releaseNote,
    };
    departedIds.add(p.id);
  }

  for (const upd of REAL_2027_FOREIGN_RETAIN_UPDATES) {
    const p =
      career.players[upd.v18SourceId] ??
      Object.values(career.players).find(
        (x) =>
          (x.v18SourceId === upd.v18SourceId || (x.teamId === upd.teamId && x.name === upd.name)) &&
          x.category !== '국내'
      );
    if (!p || editorTouchedIds.has(p.id)) continue;
    if (typeof upd.ability === 'number') p.ability = upd.ability;
    if (typeof upd.potential === 'number') p.potential = Math.max(p.ability, upd.potential);
    if (p.v18Ratings) {
      p.v18Ratings.overall = p.ability;
      p.v18Ratings.potential = p.potential;
    }
    const years = upd.years ?? 1;
    const endSeason = upd.endSeason ?? 2027 + years - 1;
    p.contract = {
      status: '확정',
      currency: 'USD',
      years,
      yearsRemaining: years,
      annualSalary: upd.annualSalaryUsd,
      signingBonus: upd.signingBonusUsd,
      totalValue: upd.totalValueUsd,
      startSeason: 2027,
      endSeason,
      isFAEligible: false,
      faGrade: null,
      note: upd.contractNote,
    };
    if (typeof upd.kboAdaptation === 'number') p.kboAdaptation = upd.kboAdaptation;
    p.ootpRatings = undefined;
    ensurePlayerOotpRatingsInPlace(p);
  }

  const addedByTeam = new Map<TeamId, Player[]>();
  for (const spec of REAL_2027_FOREIGN_ADDITIONS) {
    if (career.players[spec.id]) continue;
    const alreadySameName = Object.values(career.players).some(
      (x) =>
        x.teamId === spec.teamId &&
        x.name === spec.name &&
        x.rosterTier !== '은퇴' &&
        x.rosterTier !== '해외이적' &&
        x.rosterTier !== '제외후보'
    );
    if (alreadySameName) continue;
    const created = buildReal2027ForeignPlayer(spec, career.players);
    career.players[created.id] = created;
    const list = addedByTeam.get(spec.teamId) ?? [];
    list.push(created);
    addedByTeam.set(spec.teamId, list);
  }

  // 팀별 이탈자 정리 및 신규 외국인 로테이션/불펜/라인업 안전 편입
  for (const [tid, ts] of Object.entries(career.teams) as [TeamId, CareerSave['teams'][TeamId]][]) {
    if (!ts) continue;
    ts.lineupOrder = ts.lineupOrder.filter((id) => !departedIds.has(id));
    ts.benchOrder = ts.benchOrder.filter((id) => !departedIds.has(id));
    ts.rotationOrder = ts.rotationOrder.filter((id) => !departedIds.has(id));
    ts.bullpenOrder = ts.bullpenOrder.filter((id) => !departedIds.has(id));
    if (ts.lineupPositions) {
      for (const did of departedIds) delete ts.lineupPositions[did];
    }

    const added = addedByTeam.get(tid) ?? [];
    for (const p of added) {
      if (p.role === '투수') {
        if (p.position === 'SP' && !ts.rotationOrder.includes(p.id)) {
          ts.rotationOrder.push(p.id);
        } else if (!ts.bullpenOrder.includes(p.id)) {
          ts.bullpenOrder.push(p.id);
        }
      } else if (!ts.lineupOrder.includes(p.id) && !ts.benchOrder.includes(p.id)) {
        ts.benchOrder.unshift(p.id);
      }
    }

    // 로테이션 5인 / 불펜 8인 / 라인업 9인 / 벤치 6인 / 1군 28명 / 정식 68명 일괄 보정
    rebalancePreSeason2027ClubRosterInPlace(career, [tid]);
  }

  return true;
}
