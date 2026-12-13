import { cloneCareerState } from './cloneCareerState';
import type { CareerSave, ClubInvestmentId, ClubInvestmentState } from '../types/kbo';
import { isMilitaryServing } from './militaryEngine';
import { evolvePlayerOotpSubRatingsInPlace } from './ootpRatingsEngine';
import { SeededRng } from './rng';
import { getCurrentCareerDate } from './salaryCapEngine';

/**
 * 시즌 단위 구단 운영 투자 프로그램 (보유 현금 장기 활용처)
 * - 프로그램별 Lv.0~3, 레벨에 따라 시즌 연회비를 지불하고 시즌 내내 10경기 주기로 효과가 적용된다.
 * - 활성화/상향 시 해당 시즌 회비(차액)를 즉시 결제, 다음 시즌 시작 시 유지 레벨 회비 자동 갱신 결제.
 * - 1군 전력 직접 상승은 배제하고 팬·평판·부상관리·스카우팅·2군 소폭 육성 위주로 설계 (밸런스 보호).
 */
export interface ClubInvestmentDef {
  id: ClubInvestmentId;
  name: string;
  /** 레벨 1~3 시즌 연회비 (억 원) */
  seasonCostBillion: [number, number, number];
  summary: string;
  levelEffects: [string, string, string];
}

export const CLUB_INVESTMENT_PROGRAMS: ClubInvestmentDef[] = [
  {
    id: 'FAN_SERVICE',
    name: '지역 마케팅·팬 서비스',
    seasonCostBillion: [12, 28, 50],
    summary: '연고지 홍보·팬 행사·시즌권 혜택 확대로 팬 여론과 인기도를 꾸준히 끌어올립니다.',
    levelEffects: [
      '10경기마다 팬 여론 +1 · 인기도 +0.5',
      '10경기마다 팬 여론 +2 · 인기도 +1',
      '10경기마다 팬 여론 +3 · 인기도 +1.5',
    ],
  },
  {
    id: 'COMMUNITY',
    name: '사회공헌·지역사회 재단',
    seasonCostBillion: [10, 24, 42],
    summary: '유소년 야구 지원·기부 활동으로 구단 평판과 구단주 신뢰를 쌓습니다.',
    levelEffects: [
      '10경기마다 구단 평판 +0.5 · 구단주 신뢰 +0.5',
      '10경기마다 구단 평판 +1 · 구단주 신뢰 +1',
      '10경기마다 구단 평판 +1.5 · 구단주 신뢰 +1.5',
    ],
  },
  {
    id: 'MEDICAL_PLUS',
    name: '스포츠 의학·컨디셔닝 강화',
    seasonCostBillion: [15, 32, 55],
    summary: '전담 의료진·회복 장비 투자로 부상 회복 기간과 선수단 피로를 줄입니다.',
    levelEffects: [
      '10경기마다 부상자 회복 -1일 · 1군 피로 -2',
      '10경기마다 부상자 회복 -2일 · 1군 피로 -4',
      '10경기마다 부상자 회복 -3일 · 1군 피로 -6',
    ],
  },
  {
    id: 'SCOUT_NETWORK',
    name: '아마추어 스카우팅 네트워크',
    seasonCostBillion: [8, 18, 32],
    summary: '전국 고교·대학 스카우트 인력을 늘려 드래프트 후보 정보를 정밀하게 확보합니다.',
    levelEffects: [
      '10경기마다 드래프트 후보 1명 정밀 스카우팅',
      '10경기마다 드래프트 후보 2명 정밀 스카우팅',
      '10경기마다 드래프트 후보 4명 정밀 스카우팅',
    ],
  },
  {
    id: 'FUTURES_SUPPORT',
    name: '퓨처스(2군) 육성 지원',
    seasonCostBillion: [15, 35, 60],
    summary: '2군 전담 코치·분석 장비를 지원해 2군 유망주 성장을 소폭 돕습니다. (1군 선수 제외)',
    levelEffects: [
      '10경기마다 2군 유망주 성장 확률 6%',
      '10경기마다 2군 유망주 성장 확률 10%',
      '10경기마다 2군 유망주 성장 확률 14%',
    ],
  },
];

export const CLUB_INVESTMENT_MAX_LEVEL = 3;

function ensureState(career: CareerSave): ClubInvestmentState {
  if (!career.clubInvestments) {
    career.clubInvestments = { levels: {}, paidSeason: {} };
  }
  career.clubInvestments.levels = career.clubInvestments.levels ?? {};
  career.clubInvestments.paidSeason = career.clubInvestments.paidSeason ?? {};
  return career.clubInvestments;
}

export function getClubInvestmentLevel(career: CareerSave, id: ClubInvestmentId): number {
  return Math.max(0, Math.min(CLUB_INVESTMENT_MAX_LEVEL, career.clubInvestments?.levels?.[id] ?? 0));
}

export function getClubInvestmentSeasonCost(id: ClubInvestmentId, level: number): number {
  const def = CLUB_INVESTMENT_PROGRAMS.find((d) => d.id === id);
  if (!def || level <= 0) return 0;
  return def.seasonCostBillion[Math.min(CLUB_INVESTMENT_MAX_LEVEL, level) - 1];
}

/** 이번 시즌 이미 결제된 레벨 (같은 시즌 재상향 시 차액만 결제) */
function getPaidLevelThisSeason(career: CareerSave, id: ClubInvestmentId): number {
  const st = career.clubInvestments;
  const paid = st?.paidSeason?.[id];
  if (!paid || paid.season !== career.season) return 0;
  return paid.level;
}

export function getTotalClubInvestmentSeasonCost(career: CareerSave): number {
  return CLUB_INVESTMENT_PROGRAMS.reduce(
    (s, d) => s + getClubInvestmentSeasonCost(d.id, getClubInvestmentLevel(career, d.id)),
    0
  );
}

function chargeCash(career: CareerSave, amount: number): void {
  if (amount <= 0) return;
  career.finances.cashBalanceBillion = Number(((career.finances.cashBalanceBillion ?? 0) - amount).toFixed(2));
  career.finances.seasonExpenseBillion = Number((career.finances.seasonExpenseBillion + amount).toFixed(2));
}

/**
 * 투자 프로그램 레벨 변경. 상향 시 이번 시즌 회비 차액을 즉시 결제하며, 하향(0 포함)은 환불 없이 즉시 반영.
 */
export function setClubInvestmentLevel(
  career: CareerSave,
  id: ClubInvestmentId,
  level: number
): { nextCareer: CareerSave; backupSnapshot: CareerSave; chargedBillion: number } {
  const def = CLUB_INVESTMENT_PROGRAMS.find((d) => d.id === id);
  if (!def) throw new Error('유효하지 않은 투자 프로그램입니다.');
  const target = Math.max(0, Math.min(CLUB_INVESTMENT_MAX_LEVEL, Math.round(level)));
  if (career.finances.cashBalanceBillion === null) {
    throw new Error('먼저 구단 기본 운영자금을 편성하세요.');
  }
  const backupSnapshot = career;
  const next = cloneCareerState(career);
  const st = ensureState(next);
  const paidLevel = getPaidLevelThisSeason(next, id);
  const charge =
    target > paidLevel
      ? Number((getClubInvestmentSeasonCost(id, target) - getClubInvestmentSeasonCost(id, paidLevel)).toFixed(2))
      : 0;
  if (charge > 0 && (next.finances.cashBalanceBillion ?? 0) < charge) {
    throw new Error(`보유 현금이 부족합니다 (필요: ${charge}억 원).`);
  }
  chargeCash(next, charge);
  st.levels[id] = target;
  if (target > paidLevel) {
    st.paidSeason[id] = { season: next.season, level: target };
  }
  const isoDate = getCurrentCareerDate(next).isoDate;
  next.transactionLogs.unshift({
    id: `tx-invest-${id}-${Date.now()}`,
    date: isoDate,
    type: '재정',
    teamId: next.playerTeamId,
    summary:
      target === 0
        ? `구단 투자 중단: ${def.name}`
        : `구단 투자 ${charge > 0 ? '집행' : '조정'}: ${def.name} Lv.${target}${charge > 0 ? ` (-${charge}억 원)` : ''}`,
    detail: target > 0 ? def.levelEffects[target - 1] : '다음 시즌부터 회비가 청구되지 않습니다.',
  });
  return { nextCareer: next, backupSnapshot, chargedBillion: charge };
}

/**
 * 새 시즌 시작 시 유지 중인 투자 프로그램 회비 자동 갱신 결제 (현금 부족 시 감당 가능한 레벨로 자동 하향).
 */
export function renewClubInvestmentsForSeasonInPlace(career: CareerSave, season: number): string[] {
  const st = career.clubInvestments;
  if (!st) return [];
  const logs: string[] = [];
  for (const def of CLUB_INVESTMENT_PROGRAMS) {
    let lv = getClubInvestmentLevel(career, def.id);
    if (lv <= 0) continue;
    const paid = st.paidSeason?.[def.id];
    if (paid && paid.season === season && paid.level >= lv) continue;
    while (lv > 0 && (career.finances.cashBalanceBillion ?? 0) < getClubInvestmentSeasonCost(def.id, lv)) {
      lv--;
    }
    st.levels[def.id] = lv;
    if (lv <= 0) {
      logs.push(`${def.name}: 현금 부족으로 투자 중단`);
      continue;
    }
    const cost = getClubInvestmentSeasonCost(def.id, lv);
    chargeCash(career, cost);
    st.paidSeason[def.id] = { season, level: lv };
    logs.push(`${def.name} Lv.${lv} 갱신 (-${cost}억)`);
  }
  if (logs.length > 0) {
    career.transactionLogs.unshift({
      id: `tx-invest-renew-${season}-${Date.now()}`,
      date: `${season}-01-02`,
      type: '재정',
      teamId: career.playerTeamId,
      summary: `${season}시즌 구단 투자 프로그램 회비 갱신`,
      detail: logs.join(' · '),
    });
  }
  return logs;
}

/**
 * 사용자 구단 10경기 주기 투자 효과 적용.
 */
export function applyClubInvestmentPeriodicEffectsInPlace(
  career: CareerSave,
  rng: SeededRng,
  isoDate: string
): string[] {
  const st = career.clubInvestments;
  if (!st) return [];
  const tid = career.playerTeamId;
  const team = career.teams[tid];
  if (!team) return [];
  const notes: string[] = [];
  const lvOf = (id: ClubInvestmentId) => getClubInvestmentLevel(career, id);

  const fan = lvOf('FAN_SERVICE');
  if (fan > 0) {
    team.fanSentiment = Math.min(100, (team.fanSentiment ?? 65) + fan);
    team.popularity = Math.min(100, Number(((team.popularity ?? 65) + fan * 0.5).toFixed(1)));
  }

  const comm = lvOf('COMMUNITY');
  if (comm > 0) {
    team.clubReputation = Math.min(100, Number(((team.clubReputation ?? 70) + comm * 0.5).toFixed(1)));
    if (career.ownerEval) {
      career.ownerEval.ownerTrust = Math.min(100, Number((career.ownerEval.ownerTrust + comm * 0.5).toFixed(1)));
    }
  }

  const players = Object.values(career.players).filter(
    (p) =>
      p.teamId === tid &&
      (p.rosterTier === '1군' || p.rosterTier === '2군' || p.rosterTier === '육성') &&
      !isMilitaryServing(p.militaryStatus)
  );

  const med = lvOf('MEDICAL_PLUS');
  if (med > 0) {
    for (const p of players) {
      if (p.injury && p.injury.daysRemaining > 1) {
        p.injury.daysRemaining = Math.max(1, p.injury.daysRemaining - med);
      }
      if (p.rosterTier === '1군') p.fatigue = Math.max(0, p.fatigue - med * 2);
    }
  }

  const scout = lvOf('SCOUT_NETWORK');
  if (scout > 0 && career.draftState?.candidates) {
    const n = scout === 3 ? 4 : scout;
    const targets = career.draftState.candidates
      .filter((c) => !c.draftedBy && c.scoutAccuracy !== '정밀')
      .sort((a, b) => b.potential - a.potential)
      .slice(0, n);
    for (const c of targets) {
      c.scoutAccuracy = '정밀';
      c.scoutedAbility = c.ability;
      c.scoutedPotential = c.potential;
    }
  }

  const fut = lvOf('FUTURES_SUPPORT');
  if (fut > 0) {
    const chance = fut === 1 ? 0.06 : fut === 2 ? 0.1 : 0.14;
    const season = career.season;
    for (const p of players) {
      if (
        (p.rosterTier !== '2군' && p.rosterTier !== '육성') ||
        p.injury ||
        p.age > 25 ||
        p.potential - p.ability < 3 ||
        p.ability >= 72
      ) {
        continue;
      }
      if (rng.next() >= chance) continue;
      evolvePlayerOotpSubRatingsInPlace({
        player: p,
        season,
        date: isoDate,
        ovrDelta: 1,
        potDelta: 0,
        reason: '퓨처스 육성 지원 프로그램',
        rng,
      });
      notes.push(p.name);
    }
  }
  return notes;
}

export function createClubInvestmentRng(career: CareerSave): SeededRng {
  return new SeededRng((career.rngState + career.gamesPlayed * 53 + 911) >>> 0);
}
