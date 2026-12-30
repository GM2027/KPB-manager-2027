import { isBattingFocus, isStuffFocus } from './trainingFocus';
import { sacBuntSuccessRate } from './ootpRatingsEngine';
import {
  BoxscoreBatterLine,
  BoxscorePitcherLine,
  CareerSave,
  GameWeather,
  Player,
  Position,
  TeamId,
} from '../types/kbo';
import { GameBatterPlan } from './batterUsageEngine';
import { PitcherGamePlan } from './pitchingUsageEngine';
import {
  computeEffectiveFieldingAtPosition,
  getPositionProficiency,
} from './positionEngine';
import { getDevelopmentPitchingEdge } from './pitchDevelopmentEffects';
import { activeRecordTune } from './recordTune';
import { SeededRng } from './rng';
import { advanceOnForcedGroundOut, chooseForcedOutBase, type OutBase } from './groundballPlay';
import { getPlayerSeasonPitcherStats } from './stats';

function num(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

function clamp(v: number, lo: number, hi: number): number {
  if (!Number.isFinite(v)) return (lo + hi) * 0.5;
  return Math.max(lo, Math.min(hi, v));
}

export interface BatterSkills {
  babip: number;
  avoidK: number;
  gapPower: number;
  hrPower: number;
  eye: number;
  vsLHP: number;
  vsRHP: number;
  sacBunt: number;
  buntForHit: number;
  speed: number;
  stealTendency: number;
  stealAbility: number;
  baserunning: number;
  batsHand: '우타' | '좌타' | '양타';
}

export interface PitcherSkills {
  stuff: number;
  control: number;
  hrPrevent: number;
  hitPrevent: number;
  vsLHB: number;
  vsRHB: number;
  stamina: number;
  holdRunner: number;
  groundballRate: number; // 25..75 (%)
  throwsLeft: boolean;
}

export function getBatterSkills(
  p: Player,
  formDelta: number,
  coachEdge: number,
  gameDayShift = 0
): BatterSkills {
  const base = num(p.ability, 64);
  const b = p.v18Ratings?.batting;
  const ob = p.ootpRatings?.batting;
  const orun = p.ootpRatings?.baserunning;
  const fatiguePen = Math.min(3.5, Math.max(0, num(p.fatigue, 0) - 58) * 0.06);
  // 부상 복귀 직후 재활·경기 감각 보정(기본 능력치와 별도 관리: rehabGamesLeft 감소에 따라 자연 회복)
  const rehabSharpnessPen = Math.min(5, Math.max(0, num(p.rehabGamesLeft, 0)) * 0.75);
  const adaptPen =
    p.category !== '국내' && num(p.kboAdaptation, 90) < 76
      ? Math.min(3.2, (76 - num(p.kboAdaptation, 76)) * 0.08)
      : 0;
  // 컨디션(formDelta 내부 중복 가중 완화)·아크·코치 보정을 ±3.6 범위로 제어해 인위적 격차 누적 방지
  const formAdj =
    clamp(num(p.form, 0) * 0.36 + formDelta * 0.32 + coachEdge * 0.72, -3.6, 3.6) -
    fatiguePen -
    rehabSharpnessPen -
    adaptPen;
  const focusBat = isBattingFocus(p.trainingFocus) ? 0.65 : 0;
  const focusRun = p.trainingFocus === '주루' ? 1.0 : 0;
  const batsHand: '우타' | '좌타' | '양타' =
    p.bats === 'L' ? '좌타' : p.bats === 'S' ? '양타' : p.bats === 'R' ? '우타' : (p.battingProfile?.bats ?? '우타');

  // OOTP 세부 능력치 개성은 76% 유지하되, 선수 종합 OVR(ability)과 24% 앵커링해 OVR·성적 정합성 보장
  const anchorOvr = (rawSub: number): number => rawSub * 0.76 + base * 0.24;
  // 최상위 슈퍼스타 타자 BABIP 구간(86+)에만 완만한 체감 곡선(0.56x) 적용 → OVR 서열은 보존하되 타격왕 .340~.362 현실화
  const rawBabip = anchorOvr(num(ob?.babip.cur, num(b?.contact, base))) + formAdj + focusBat + gameDayShift;
  const tunedBabip = rawBabip > 86 ? 86 + (rawBabip - 86) * 0.56 : rawBabip;

  // 최근 실제 기록과의 차이 보정 (홈런·안타)
  const tune = activeRecordTune(p);

  return {
    babip: clamp(tunedBabip + tune.hit, 22, 99),
    avoidK: clamp(anchorOvr(num(ob?.avoidK.cur, num(b?.avoid_k, base))) + formAdj * 0.75 + focusBat * 0.5 + gameDayShift * 0.85, 22, 99),
    gapPower: clamp(anchorOvr(num(ob?.gapPower.cur, num(b?.power, base))) + formAdj * 0.75 + focusBat * 0.6 + gameDayShift * 0.75, 20, 99),
    // 홈런 곡선(convex) 왜곡 방지를 위해 경기일 변동폭은 0.36배로 완만 반영
    hrPower: clamp(anchorOvr(num(ob?.hrPower.cur, num(b?.power, base))) + formAdj * 0.8 + focusBat + gameDayShift * 0.36 + tune.hr, 20, 99),
    eye: clamp(anchorOvr(num(ob?.eye.cur, num(b?.discipline, base))) + formAdj * 0.7 + gameDayShift * 0.75, 22, 99),
    vsLHP: clamp(anchorOvr(num(ob?.vsLHP.cur, base)), 22, 99),
    vsRHP: clamp(anchorOvr(num(ob?.vsRHP.cur, base)), 22, 99),
    sacBunt: clamp(num(ob?.sacBunt, 55), 15, 99),
    buntForHit: clamp(num(ob?.buntForHit, 45), 15, 99),
    speed: clamp(num(orun?.speed, num(b?.speed, base)) + focusRun - fatiguePen * 0.4, 20, 99),
    stealTendency: clamp(num(orun?.stealTendency, num(b?.steal_production, 48)) + focusRun * 0.6, 10, 99),
    stealAbility: clamp(num(orun?.stealAbility, num(b?.steal_production, base)) + focusRun, 15, 99),
    baserunning: clamp(num(orun?.baserunning, num(b?.speed, base)) + focusRun * 0.8, 20, 99),
    batsHand,
  };
}

export function getPitcherSkills(
  p: Player,
  formDelta: number,
  coachEdge: number,
  livePitchCount: number,
  isStarter: boolean,
  gameDayShift = 0
): PitcherSkills {
  const base = num(p.ability, 64);
  const pt = p.v18Ratings?.pitching;
  const opt = p.ootpRatings?.pitching;
  // 핵심 에이스·필승조가 잦은 등판 피로만으로 저오버롤 투수보다 무너지지 않도록 피로 페널티 상한 현실화
  const preFatiguePen = Math.min(
    5.0,
    num(p.fatigue, 0) * 0.065 + Math.max(0, num(p.fatigue, 0) - 55) * 0.06
  );
  // 부상 복귀 직후 재활·경기 감각 보정(기본 능력치와 별도 관리: 경기 등판/시간 경과로 자동 회복)
  const rehabSharpnessPen = Math.min(5, Math.max(0, num(p.rehabGamesLeft, 0)) * 0.75);
  const adaptPen =
    p.category !== '국내' && num(p.kboAdaptation, 90) < 76
      ? Math.min(3.2, (76 - num(p.kboAdaptation, 76)) * 0.08)
      : 0;
  const stamina = clamp(
    num(opt?.stamina, num(pt?.stamina_proxy, num(p.pitchRepertoire?.stamina, isStarter ? 68 : 48))),
    30,
    99
  );
  // 실시간 투구 수 누적에 따른 경기 중 체력 저하 (선발 78~104구, 불펜 18~34구 이후 구위·제구 자연 저하)
  const freshLimit = isStarter
    ? clamp(74 + (stamina - 50) * 0.55 - num(p.fatigue, 0) * 0.2, 64, 104)
    : clamp(19 + (stamina - 45) * 0.25 - num(p.fatigue, 0) * 0.1, 15, 34);
  const liveFatiguePen = Math.min(8, Math.max(0, livePitchCount - freshLimit) * (isStarter ? 0.28 : 0.45));

  // 1이닝 전력투구 보정: 능력치 70 초과 구원투수일수록 구위·제구가 더 살아남 (75 +3 · 80 +6 · 84 이상 +8)
  const relieverEdge = isStarter ? 0 : clamp((base - 70) * 0.6, 0, 8);
  const focusStuff = isStuffFocus(p.trainingFocus) ? 0.7 : 0;
  const focusCtrl = p.trainingFocus === '제구' ? 0.7 : 0;
  const formAdj =
    clamp(num(p.form, 0) * 0.34 + formDelta * 0.32 + coachEdge * 0.72, -3.6, 3.6) -
    preFatiguePen -
    rehabSharpnessPen -
    adaptPen -
    liveFatiguePen +
    relieverEdge;

  // 구종 완성도(상위 구종)를 구위(Stuff) 축에 1회 통합 반영 (중복 반영 방지)
  let arsenalEdge = 0;
  if (opt && opt.pitches.length > 0) {
    const sorted = [...opt.pitches].map((x) => x.cur).sort((a, b) => b - a);
    const topAvg =
      isStarter && sorted.length >= 3
        ? sorted[0] * 0.45 + sorted[1] * 0.32 + sorted[2] * 0.23
        : sorted.length >= 2
        ? sorted[0] * 0.58 + sorted[1] * 0.42
        : sorted[0];
    arsenalEdge = clamp((topAvg - opt.stuff.cur) * 0.22, -3.5, 3.5);
  }
  const throwsLeft =
    p.pitchRepertoire?.throws === '좌투' || p.throws === 'L';
  // 구종 집중 훈련·보직 전향 보정 (육성 이력이 없으면 0)
  const dev = getDevelopmentPitchingEdge(p, isStarter);

  // OOTP 세부 투구 능력치 76% + 종합 OVR(ability) 24% 앵커링
  // 84 이상 최상위 에이스 구간에는 완만한 체감 곡선(0.60x)을 적용해 순위 역전 없이 현실적인 KBO 에이스 ERA(1.95~2.55) 구현
  const anchorOvr = (rawSub: number): number => {
    const anchored = rawSub * 0.76 + base * 0.24;
    return anchored > 84 ? 84 + (anchored - 84) * 0.60 : anchored;
  };

  return {
    stuff: clamp(anchorOvr(num(opt?.stuff.cur, num(pt?.stuff, base))) + arsenalEdge + dev.stuff + formAdj + focusStuff + gameDayShift, 22, 99),
    control: clamp(anchorOvr(num(opt?.control.cur, num(pt?.control, num(p.pitchRepertoire?.command, base)))) + dev.control + formAdj + focusCtrl + gameDayShift, 22, 99),
    hrPrevent: clamp(anchorOvr(num(opt?.hrPrevent.cur, num(pt?.hr_prevention, base))) + dev.prevent + formAdj * 0.85 + gameDayShift * 0.55, 22, 99),
    hitPrevent: clamp(anchorOvr(num(opt?.hitPrevent.cur, num(pt?.run_prevention, base))) + dev.prevent + formAdj * 0.9 + gameDayShift, 22, 99),
    vsLHB: clamp(anchorOvr(num(opt?.vsLHB.cur, base)), 22, 99),
    vsRHB: clamp(anchorOvr(num(opt?.vsRHB.cur, base)), 22, 99),
    stamina,
    holdRunner: clamp(num(opt?.holdRunner, 60), 20, 99),
    groundballRate: clamp(num(opt?.groundballRate, 49), 28, 72),
    throwsLeft,
  };
}

export interface RunnerOnBase {
  batterId: string;
  responsiblePitcherId: string;
  isEarned: boolean;
  speed: number;
  stealTendency: number;
  stealAbility: number;
  baserunning: number;
}

export interface ActivePitcherRuntime {
  player: Player;
  line: BoxscorePitcherLine;
  enteredInning: number;
  enteredScoreDiff: number; // own - opp when entered
  enteredRunnersCount: number;
  wasSaveSituation: boolean;
  runsInCurrentInning: number;
  blownSaveRecorded: boolean;
}

export interface SideRuntime {
  teamId: TeamId;
  activeLineup: { player: Player; pos: Position; slotIndex: number }[];
  removedIds: Set<string>;
  benchPool: Player[];
  /** 직접 지휘 전용 투타겸업 교체 자원 (자동 교체 대상 아님) */
  manualBench?: Player[];
  batterMap: Map<string, BoxscoreBatterLine>;
  batterOrder: string[];
  nextSlotIdx: number;
  inGameInjuredIds: string[];
  substitutionNotes: string[];
  // Pitching side
  starter: Player;
  relieversPool: Player[];
  /** 사용자 구단 보직별 등판 순위 (0 = 1순위) */
  bullpenRoleRank?: Record<string, number>;
  usedPitcherIds: Set<string>;
  pitchers: ActivePitcherRuntime[];
  currentPitcher: ActivePitcherRuntime;
  pitcherOfRecordForLeadId: string | null;
  pitcherOfRecordForLossId: string | null;
  errors: number;
}

export function createEmptyBatterLine(
  p: Player,
  pos: Position,
  orderSlot: number,
  isStarter: boolean,
  enteredInning: number,
  subRole?: BoxscoreBatterLine['subRole'],
  replacedPlayer?: Player
): BoxscoreBatterLine {
  return {
    playerId: p.id,
    name: p.name,
    position: pos,
    battingOrder: orderSlot,
    isSubstitute: !isStarter,
    subRole: isStarter ? undefined : subRole,
    enteredInning,
    replacedPlayerId: !isStarter ? replacedPlayer?.id : undefined,
    replacedPlayerName: !isStarter ? replacedPlayer?.name : undefined,
    PA: 0,
    AB: 0,
    H: 0,
    B2: 0,
    B3: 0,
    HR: 0,
    BB: 0,
    HBP: 0,
    SF: 0,
    SO: 0,
    R: 0,
    RBI: 0,
    SB: 0,
    TB: 0,
  };
}

export function createEmptyPitcherLine(p: Player, isStarter: boolean, starterUsageType?: Player['starterUsageType']): BoxscorePitcherLine {
  return {
    playerId: p.id,
    name: p.name,
    GS: isStarter ? 1 : 0,
    outs: 0,
    H: 0,
    BB: 0,
    SO: 0,
    ER: 0,
    R: 0,
    HR: 0,
    PC: 0,
    W: 0,
    L: 0,
    HLD: 0,
    SV: 0,
    BS: 0,
    QS: 0,
    QSP: 0,
    CG: 0,
    SHO: 0,
    NH: 0,
    PG: 0,
    pitchRoleUsed: isStarter ? '선발' : p.pitchRole ?? '중간',
    starterUsageType: isStarter ? starterUsageType ?? '정규선발' : undefined,
  };
}

export function initSideRuntime(
  teamId: TeamId,
  batPlan: GameBatterPlan,
  pitchPlan: PitcherGamePlan
): SideRuntime {
  const activeLineup = batPlan.starters.map((slot, idx) => ({
    player: slot.player,
    pos: slot.position ?? slot.player.position,
    slotIndex: idx,
  }));
  const batterMap = new Map<string, BoxscoreBatterLine>();
  const batterOrder: string[] = [];
  for (const item of activeLineup) {
    const line = createEmptyBatterLine(item.player, item.pos, item.slotIndex + 1, true, 1);
    batterMap.set(item.player.id, line);
    batterOrder.push(item.player.id);
  }

  const starterLine = createEmptyPitcherLine(pitchPlan.starter, true, pitchPlan.starterUsageType);
  const starterRt: ActivePitcherRuntime = {
    player: pitchPlan.starter,
    line: starterLine,
    enteredInning: 1,
    enteredScoreDiff: 0,
    enteredRunnersCount: 0,
    wasSaveSituation: false,
    runsInCurrentInning: 0,
    blownSaveRecorded: false,
  };

  return {
    teamId,
    activeLineup,
    removedIds: new Set<string>(),
    benchPool: [...batPlan.bench],
    manualBench: batPlan.manualBench,
    batterMap,
    batterOrder,
    nextSlotIdx: 0,
    inGameInjuredIds: [],
    substitutionNotes: [...(batPlan.rotationNotes ?? [])],
    starter: pitchPlan.starter,
    relieversPool: [...pitchPlan.relievers],
    bullpenRoleRank: pitchPlan.bullpenRoleRank,
    usedPitcherIds: new Set<string>([pitchPlan.starter.id]),
    pitchers: [starterRt],
    currentPitcher: starterRt,
    pitcherOfRecordForLeadId: null,
    pitcherOfRecordForLossId: null,
    errors: 0,
  };
}

export function isSaveSituation(_inning: number, scoreDiff: number, runnersCount: number): boolean {
  if (scoreDiff <= 0) return false;
  if (scoreDiff <= 3) return true;
  if (scoreDiff <= runnersCount + 2) return true;
  return false;
}

function selectNextReliever(
  defSide: SideRuntime,
  inning: number,
  ownScore: number,
  oppScore: number
): Player | null {
  const available = defSide.relieversPool.filter((r) => !defSide.usedPitcherIds.has(r.id));
  if (available.length === 0) return null;

  const diff = ownScore - oppScore;
  const isLowLeverageBlowout = Math.abs(diff) >= 4;
  // 동일 보직 내 연투·피로·누적 이닝이 적은 신선한 투수 우선 기용 (특정 셋업/마무리 130+이닝 혹사 방지)
  // 점수 차가 큰 경기(4점 차 이상)에서는 1군 젊은 불펜 유망주에게 실전 이닝 기회 우선 부여
  // 사용자 구단은 같은 보직 안에서 지정한 순위를 우선하되, 전날 던졌거나 지친 투수는 다음 순위가 대신하고
  // 오래 쉰 투수에게도 차례가 돌아가도록 함
  const latestRound = Math.max(0, ...defSide.relieversPool.map((r) => r.lastPitchedRound));
  const idleGames = (r: Player): number => latestRound - Math.max(0, r.lastPitchedRound);
  const userRankScore = (r: Player): number => {
    if (!defSide.bullpenRoleRank) return 0;
    const rank = defSide.bullpenRoleRank[r.id] ?? 0;
    return rank * 14 - (idleGames(r) >= 7 ? 30 : 0);
  };
  const freshnessScore = (r: Player): number => {
    const seasonOuts = getPlayerSeasonPitcherStats(r)?.outs ?? 0;
    const prospectMopupEdge =
      isLowLeverageBlowout && r.age <= 24 && r.potential >= 72 && r.pitchRole !== '마무리' && r.pitchRole !== '셋업맨'
        ? -9
        : 0;
    return (
      (r.consecutivePitchDays ?? 0) * 28 +
      (r.fatigue ?? 0) * 0.9 +
      seasonOuts * 0.08 -
      r.ability * 0.12 +
      prospectMopupEdge +
      userRankScore(r)
    );
  };
  const pickByRole = (roles: string[]): Player | undefined => {
    const matches = available.filter((r) => roles.includes(r.pitchRole ?? ''));
    if (matches.length === 0) return undefined;
    return [...matches].sort((a, b) => freshnessScore(a) - freshnessScore(b))[0];
  };
  // 현재 보직이 '마무리'로 지정된 투수를 최우선 기용 (보직 변경된 과거 CL 포지션 투수의 세이브 탈취 방지)
  const pickCloser = (): Player | undefined => {
    const designated = available.filter((r) => r.pitchRole === '마무리');
    if (designated.length > 0) {
      return [...designated].sort((a, b) => freshnessScore(a) - freshnessScore(b))[0];
    }
    const clFallback = available.filter((r) => !r.pitchRole && r.position === 'CL');
    if (clFallback.length > 0) {
      return [...clFallback].sort((a, b) => freshnessScore(a) - freshnessScore(b))[0];
    }
    return undefined;
  };
  const nonCloserFallback = (): Player => {
    const nonClosers = available.filter(
      (r) => r.pitchRole !== '마무리' && !(!r.pitchRole && r.position === 'CL')
    );
    const pool = nonClosers.length > 0 ? nonClosers : available;
    return [...pool].sort((a, b) => freshnessScore(a) - freshnessScore(b))[0];
  };

  // 9회+ 세이브 상황(1~3점 리드) 또는 동점: 지정 마무리 최우선 투입
  if (inning >= 9 && diff >= 0 && diff <= 3) {
    return pickCloser() ?? pickByRole(['셋업맨', '필승조']) ?? nonCloserFallback();
  }
  // 세이브 기회가 오래 없던 마무리는 점수 차와 관계없이 9회에 실전 감각 유지 등판
  if (inning >= 9) {
    const closer = pickCloser();
    if (closer && idleGames(closer) >= 5) return closer;
  }
  // 7~8회 3점 이내 접전: 셋업맨·필승조 분업 투입 (8회는 셋업맨 우선, 7회는 필승조 우선)
  if (inning === 8 && Math.abs(diff) <= 3) {
    return pickByRole(['셋업맨', '필승조']) ?? pickByRole(['중간계투', '중간']) ?? nonCloserFallback();
  }
  if (inning === 7 && Math.abs(diff) <= 3) {
    return pickByRole(['필승조', '셋업맨']) ?? pickByRole(['중간계투', '중간']) ?? nonCloserFallback();
  }
  // 5회 이전 조기 강판: 롱릴리프 우선 투입 (마무리·셋업맨 보호)
  if (inning <= 5) {
    return pickByRole(['롱릴리프']) ?? pickByRole(['추격조', '중간계투', '중간']) ?? nonCloserFallback();
  }
  // 4점 차 이상 리드(6회 이후): 오래 등판하지 않은 필승조·셋업맨에게 실전 감각 점검 등판 기회 (연투·피로 없는 투수만)
  if (inning >= 6 && diff >= 4) {
    const rusty = available.filter(
      (r) =>
        (r.pitchRole === '필승조' || r.pitchRole === '셋업맨') &&
        idleGames(r) >= 5 &&
        (r.consecutivePitchDays ?? 0) === 0 &&
        (r.fatigue ?? 0) < 40
    );
    if (rusty.length > 0) {
      return [...rusty].sort((a, b) => idleGames(b) - idleGames(a) || freshnessScore(a) - freshnessScore(b))[0];
    }
  }
  // 점수 차 큰 경기(4점 이상) 또는 6회: 추격조/중간계투/롱릴리프 투입 (마무리·셋업맨 철저 보호)
  return pickByRole(['추격조', '중간계투', '중간', '롱릴리프']) ?? nonCloserFallback();
}

export function shouldHookCurrentPitcher(
  pitcherRt: ActivePitcherRuntime,
  inning: number,
  isBetweenInnings: boolean,
  ownScore: number,
  oppScore: number,
  hasRelieverAvailable: boolean,
  hasAvailableCloser: boolean,
  isPostseason: boolean
): boolean {
  if (!hasRelieverAvailable) return false;
  const isStarter = pitcherRt.line.GS === 1;
  const pc = pitcherRt.line.PC;
  const opt = pitcherRt.player.ootpRatings?.pitching;
  const stamina = num(opt?.stamina, num(pitcherRt.player.v18Ratings?.pitching?.stamina_proxy, isStarter ? 68 : 48));
  const starterFitAdj = isStarter && opt ? clamp((opt.starterFit - 68) * 0.16, -7, 4) : 0;
  const preFatigue = num(pitcherRt.player.fatigue, 0);
  const diff = ownScore - oppScore;

  if (isStarter) {
    // 현대 KBO 선발 투구수 현실화 (정규시즌 최대 104구 · 포스트시즌 110구 → 에이스 연간 180~195이닝 분포)
    const pitchCap = clamp(
      Math.round(85 + (stamina - 50) * 0.38 + starterFitAdj - preFatigue * 0.25 + (isPostseason ? 6 : 0)),
      72,
      isPostseason ? 110 : 104
    );
    // 이닝 종료 시점 (다음 이닝 시작 전 판단)
    if (isBetweenInnings) {
      if (pc >= pitchCap - 5) return true;
      if (inning >= 7 && pc >= 88) return true;
      if (inning >= 7 && Math.abs(diff) <= 3 && pc >= pitchCap - 14) return true;
      if (inning >= 8 && pc >= 78) return true;
      if (pitcherRt.line.R >= 5 && inning >= 5) return true;
      if (pitcherRt.line.R >= 6) return true;
      return false;
    }
    // 이닝 도중 강판 조건
    if (pc >= pitchCap + 7) return true;
    if (pitcherRt.runsInCurrentInning >= 4 && pc >= 50) return true;
    if (pitcherRt.line.R >= 6 && pc >= 55) return true;
    return false;
  }

  // 불펜 투수 교체 판단 (마무리·셋업맨·필승조 1이닝 분업 원칙: 3아웃 완료 시 교체 → 연간 55~72이닝 현실화)
  const isLong = pitcherRt.player.pitchRole === '롱릴리프';
  const isCloser =
    pitcherRt.player.pitchRole === '마무리' ||
    (!pitcherRt.player.pitchRole && pitcherRt.player.position === 'CL');
  const relieverMaxPitches = isLong ? 46 : isCloser ? 26 : 24;
  const maxOuts = isLong ? 6 : 3;

  if (isBetweenInnings) {
    // 9회 세이브 상황에서 비마무리 투수가 올라와 있고 가용 마무리가 대기 중일 때만 마무리로 교체
    if (inning >= 9 && diff > 0 && diff <= 3 && !isCloser && hasAvailableCloser) return true;
    if (pitcherRt.line.outs >= maxOuts || pc >= relieverMaxPitches - 4) return true;
    if (pitcherRt.line.R >= 2) return true;
    return false;
  }
  // 0구 강판 방지: 이닝 도중 교체는 최소 1구 이상 투구 후(실제 위기/과투구 시)만 허용
  if (pc === 0) return false;
  if (pc >= relieverMaxPitches + 8) return true;
  if (pitcherRt.runsInCurrentInning >= 3) return true;
  return false;
}

export function bringInReliever(
  defSide: SideRuntime,
  inning: number,
  ownScore: number,
  oppScore: number,
  runnersCount: number
): boolean {
  const nextRel = selectNextReliever(defSide, inning, ownScore, oppScore);
  if (!nextRel) return false;
  defSide.usedPitcherIds.add(nextRel.id);
  const line = createEmptyPitcherLine(nextRel, false);
  const rt: ActivePitcherRuntime = {
    player: nextRel,
    line,
    enteredInning: inning,
    enteredScoreDiff: ownScore - oppScore,
    enteredRunnersCount: runnersCount,
    wasSaveSituation: isSaveSituation(inning, ownScore - oppScore, runnersCount),
    runsInCurrentInning: 0,
    blownSaveRecorded: false,
  };
  defSide.pitchers.push(rt);
  defSide.currentPitcher = rt;
  return true;
}

/** 승부가 사실상 갈린 상황 (8회 이후 6점 차, 7회 8점 차 이상) */
export function isGarbageTime(inning: number, scoreDiff: number): boolean {
  const gap = Math.abs(scoreDiff);
  return (inning >= 8 && gap >= 6) || (inning >= 7 && gap >= 8);
}

/** 점수 차가 클 때 먼저 쉬게 할 주전 (피로·고참·핵심 선수) */
function needsGarbageTimeRest(p: Player): boolean {
  return p.fatigue >= 35 || p.age >= 33 || p.ability >= 80;
}

export function maybePinchHit(
  batSide: SideRuntime,
  slotIdx: number,
  inning: number,
  ownScore: number,
  oppScore: number,
  runnersCount: number,
  rng: SeededRng,
  pitcher?: Player
): void {
  if (inning < 7 || batSide.benchPool.length === 0) return;
  const curSlot = batSide.activeLineup[slotIdx];
  if (!curSlot) return;
  const curPlayer = curSlot.player;
  const diff = ownScore - oppScore;

  // 접전 후반(7~9회+, -3..+1점, 주자 있음) 하위 타선 또는 피로한 타자 대타 교체
  const isCloseClutch = Math.abs(diff) <= 3 && diff <= 1 && (runnersCount > 0 || inning >= 8) && slotIdx >= 5;
  // 대량 점수차(8회 6점 이상, 7회 8점 이상) 주전 휴식 + 후보 선수 실전 기회 부여
  const isBlowout = isGarbageTime(inning, diff);

  if (!isCloseClutch && !isBlowout) return;
  if (isCloseClutch && rng.next() > 0.34) return;
  if (isBlowout && rng.next() > (needsGarbageTimeRest(curPlayer) ? 0.45 : 0.2)) return;
  // 이미 교체로 들어온 선수를 다시 빼지 않음 (벤치 소모 방지)
  if (isBlowout && batSide.batterMap.get(curPlayer.id)?.isSubstitute) return;

  // 상대 투수 좌/우 상성까지 반영한 타격 기대치
  const pitcherHand = pitcher ? pitcher.pitchRepertoire?.throws ?? '우투' : null;
  const hitValue = (p: Player): number => {
    const base = p.ability + p.form * 0.9 - p.fatigue * 0.08;
    if (!pitcherHand) return base;
    const sk = getBatterSkills(p, 0, 0);
    const isLeft = pitcherHand === '좌투';
    const handEdge = sk.batsHand === '양타' ? 1 : (sk.batsHand === '좌타') === isLeft ? -1.5 : 1.5;
    return base + (isLeft ? sk.vsLHP - sk.vsRHP : sk.vsRHP - sk.vsLHP) * 0.12 + handEdge;
  };

  const candidates = batSide.benchPool.filter((b) => !batSide.removedIds.has(b.id) && !b.injury);
  if (candidates.length === 0) return;

  // 수비 이닝을 이어받아야 하므로 주/보조 포지션 숙련도·컨디션·타격력을 함께 고려해 대타 후보 선정
  candidates.sort((a, b) => {
    const profA = curSlot.pos === 'DH' ? 88 : getPositionProficiency(a, curSlot.pos);
    const profB = curSlot.pos === 'DH' ? 88 : getPositionProficiency(b, curSlot.pos);
    const penA = curSlot.pos === 'C' && profA < 45 ? -40 : profA < 45 ? -10 : 0;
    const penB = curSlot.pos === 'C' && profB < 45 ? -40 : profB < 45 ? -10 : 0;
    if (isBlowout) {
      const gA = ((a.stats as { G?: number } | undefined)?.G ?? 0) * 0.4;
      const gB = ((b.stats as { G?: number } | undefined)?.G ?? 0) * 0.4;
      return (a.age + gA - penA * 0.25) - (b.age + gB - penB * 0.25);
    }
    const scoreA = hitValue(a) + penA + profA * 0.08;
    const scoreB = hitValue(b) + penB + profB * 0.08;
    return scoreB - scoreA;
  });
  const sub = candidates[0];
  if (curSlot.pos === 'C' && getPositionProficiency(sub, 'C') < 45) return;
  if (isCloseClutch && hitValue(sub) < hitValue(curPlayer) - 1 && curPlayer.fatigue < 65) return;

  // 재출전 금지: 기존 타자 영구 제외, 교체 타자 타순 승계
  batSide.removedIds.add(curPlayer.id);
  batSide.benchPool = batSide.benchPool.filter((b) => b.id !== sub.id);
  batSide.activeLineup[slotIdx] = {
    player: sub,
    pos: curSlot.pos,
    slotIndex: slotIdx,
  };
  if (!batSide.batterMap.has(sub.id)) {
    const line = createEmptyBatterLine(sub, curSlot.pos, slotIdx + 1, false, inning, '대타', curPlayer);
    batSide.batterMap.set(sub.id, line);
    batSide.batterOrder.push(sub.id);
  }
  batSide.substitutionNotes.push(
    `${inning}회 대타: ${curPlayer.name} → ${sub.name} (${isBlowout ? '점수차 여유 기용' : '승부처 대타'})`
  );
}

export function maybePinchRun(
  batSide: SideRuntime,
  runner: RunnerOnBase | null,
  baseNum: 1 | 2,
  inning: number,
  ownScore: number,
  oppScore: number,
  rng: SeededRng
): RunnerOnBase | null {
  if (!runner || inning < 7 || batSide.benchPool.length === 0) return runner;
  const diff = ownScore - oppScore;
  // 7~9회+ 2점 차 이내 접전(동점/역전/쐐기 득점이 중요한 상황)에서 발 느린 주자를 빠른 대주자로 교체
  if (Math.abs(diff) > 2 || diff > 1) return runner;
  if (runner.speed > 58) return runner;

  const triggerProb = inning >= 8 ? 0.42 : 0.24;
  if (rng.next() > triggerProb) return runner;

  const runnerSlotIdx = batSide.activeLineup.findIndex((s) => s.player.id === runner.batterId);
  if (runnerSlotIdx < 0) return runner;
  const runnerSlot = batSide.activeLineup[runnerSlotIdx];
  const oldPlayer = runnerSlot.player;

  const candidates = batSide.benchPool
    .filter((b) => {
      if (batSide.removedIds.has(b.id) || b.injury) return false;
      const bSkills = getBatterSkills(b, 0, 0);
      if (bSkills.speed < Math.max(58, runner.speed + 8)) return false;
      // 포수 자리 대주자는 포수 수비가 가능한 백업이 있을 때만 교체 (무포수 사고 방지)
      if (runnerSlot.pos === 'C' && getPositionProficiency(b, 'C') < 55) return false;
      if (runnerSlot.pos !== 'DH' && runnerSlot.pos !== 'C' && getPositionProficiency(b, runnerSlot.pos) < 40) {
        return false;
      }
      return true;
    })
    .sort((a, b) => {
      const sa = getBatterSkills(a, 0, 0);
      const sb = getBatterSkills(b, 0, 0);
      return sb.speed * 0.65 + sb.stealAbility * 0.35 - (sa.speed * 0.65 + sa.stealAbility * 0.35);
    });

  const sub = candidates[0];
  if (!sub) return runner;

  const subSkills = getBatterSkills(sub, 0, 0);
  batSide.removedIds.add(oldPlayer.id);
  batSide.benchPool = batSide.benchPool.filter((b) => b.id !== sub.id);
  batSide.activeLineup[runnerSlotIdx] = {
    player: sub,
    pos: runnerSlot.pos,
    slotIndex: runnerSlotIdx,
  };
  if (!batSide.batterMap.has(sub.id)) {
    const line = createEmptyBatterLine(sub, runnerSlot.pos, runnerSlotIdx + 1, false, inning, '대주자', oldPlayer);
    batSide.batterMap.set(sub.id, line);
    batSide.batterOrder.push(sub.id);
  }
  batSide.substitutionNotes.push(
    `${inning}회 대주자: ${oldPlayer.name} → ${sub.name} (${baseNum}루)`
  );
  // 야구 규칙 준수: 원래 출루를 허용한 투수(responsiblePitcherId)와 자책 여부(isEarned)는 그대로 승계
  return {
    ...runner,
    batterId: sub.id,
    speed: subSkills.speed,
    stealTendency: subSkills.stealTendency,
    stealAbility: subSkills.stealAbility,
    baserunning: subSkills.baserunning,
  };
}

export function maybeDefensiveSub(
  defSide: SideRuntime,
  inning: number,
  ownScore: number,
  oppScore: number,
  rng: SeededRng
): void {
  if (inning < 7 || defSide.benchPool.length === 0) return;
  const diff = ownScore - oppScore;
  if (isGarbageTime(inning, diff)) {
    restRegularInGarbageTime(defSide, inning, rng);
    return;
  }
  if (inning < 8 || diff < 1 || diff > 3) return;
  if (rng.next() > (inning >= 9 ? 0.5 : 0.34)) return;

  // 수비력이 가장 낮은 주전(DH 제외 · 포지션 숙련도 페널티 반영)부터 3명까지 살펴 1명을 주/보조 포지션 수비형 벤치 선수로 교체
  const fieldSlots = defSide.activeLineup.filter((s) => s.pos !== 'DH' && s.pos !== 'SP');
  fieldSlots.sort(
    (a, b) =>
      computeEffectiveFieldingAtPosition(a.player, a.pos).effectiveFielding -
      computeEffectiveFieldingAtPosition(b.player, b.pos).effectiveFielding
  );
  for (const weakSlot of fieldSlots.slice(0, 3)) {
  const weakDef = computeEffectiveFieldingAtPosition(weakSlot.player, weakSlot.pos).effectiveFielding;
  const sub = defSide.benchPool
    .filter(
      (b) =>
        !defSide.removedIds.has(b.id) &&
        !b.injury &&
        getPositionProficiency(b, weakSlot.pos) >= (weakSlot.pos === 'C' ? 60 : 52)
    )
    .sort(
      (a, b) =>
        computeEffectiveFieldingAtPosition(b, weakSlot.pos).effectiveFielding -
        computeEffectiveFieldingAtPosition(a, weakSlot.pos).effectiveFielding
    )[0];
  if (!sub) continue;
  const subDef = computeEffectiveFieldingAtPosition(sub, weakSlot.pos).effectiveFielding;
  if (subDef < weakDef + 2) continue;

  applyDefensiveSub(defSide, weakSlot, sub, inning, '');
  return;
  }
}

/** 대량 점수차에서 지친 주전·고참 야수 1명을 같은 포지션 수비가 가능한 후보로 교체 (이닝당 1명) */
function restRegularInGarbageTime(defSide: SideRuntime, inning: number, rng: SeededRng): void {
  if (rng.next() > 0.5) return;
  const tired = defSide.activeLineup
    .filter(
      (s) =>
        s.pos !== 'DH' &&
        s.pos !== 'SP' &&
        !defSide.batterMap.get(s.player.id)?.isSubstitute &&
        needsGarbageTimeRest(s.player)
    )
    .sort((a, b) => b.player.fatigue + b.player.age * 1.2 - (a.player.fatigue + a.player.age * 1.2));
  for (const slot of tired) {
    const sub = defSide.benchPool
      .filter(
        (b) =>
          !defSide.removedIds.has(b.id) &&
          !b.injury &&
          getPositionProficiency(b, slot.pos) >= (slot.pos === 'C' ? 60 : 52)
      )
      .sort((a, b) => a.fatigue - b.fatigue || a.age - b.age)[0];
    if (!sub) continue;
    applyDefensiveSub(defSide, slot, sub, inning, ' · 주전 휴식');
    return;
  }
}

function applyDefensiveSub(
  defSide: SideRuntime,
  weakSlot: SideRuntime['activeLineup'][number],
  sub: Player,
  inning: number,
  noteSuffix: string
): void {
  defSide.removedIds.add(weakSlot.player.id);
  defSide.benchPool = defSide.benchPool.filter((b) => b.id !== sub.id);
  defSide.activeLineup[weakSlot.slotIndex] = {
    player: sub,
    pos: weakSlot.pos,
    slotIndex: weakSlot.slotIndex,
  };
  if (!defSide.batterMap.has(sub.id)) {
    const line = createEmptyBatterLine(sub, weakSlot.pos, weakSlot.slotIndex + 1, false, inning, '대수비', weakSlot.player);
    defSide.batterMap.set(sub.id, line);
    defSide.batterOrder.push(sub.id);
  }
  defSide.substitutionNotes.push(`${inning}회 대수비: ${weakSlot.player.name} → ${sub.name} (${weakSlot.pos}${noteSuffix})`);
}

export interface TeamDefenseMetrics {
  avgDefense: number;
  errorRateMult: number;
  infieldRange: number;
  infieldError: number;
  infieldArm: number;
  turnDP: number;
  outfieldRange: number;
  outfieldError: number;
  outfieldArm: number;
  catcherBlocking: number;
  catcherFraming: number;
  catcherArm: number;
}

/** 수비 라인업(지명타자 제외)의 포지션별 수비 지표 — 시즌 시뮬레이터와 실시간 중계 엔진이 공유 */
export function computeTeamDefenseMetrics(
  side: SideRuntime
): TeamDefenseMetrics {
  // 지명타자 해제 후 타순에 들어온 투수(SP 슬롯)는 투수 수비로 따로 처리되므로 야수 수비 지표에서 제외
  const fielders = side.activeLineup.filter((s) => s.pos !== 'DH' && s.pos !== 'SP');
  if (fielders.length === 0) {
    return {
      avgDefense: 65,
      errorRateMult: 1.0,
      infieldRange: 64,
      infieldError: 64,
      infieldArm: 64,
      turnDP: 64,
      outfieldRange: 64,
      outfieldError: 64,
      outfieldArm: 64,
      catcherBlocking: 64,
      catcherFraming: 64,
      catcherArm: 64,
    };
  }
  let sumDef = 0;
  let sumErrMult = 0;
  let ifR = 0, ifE = 0, ifA = 0, ifDP = 0, ifCnt = 0;
  let ofR = 0, ofE = 0, ofA = 0, ofCnt = 0;
  let cBlk = 64, cFrm = 64, cArm = 64;

  for (const s of fielders) {
    const eff = computeEffectiveFieldingAtPosition(s.player, s.pos);
    sumDef += eff.effectiveFielding;
    sumErrMult += eff.errorRateMult;
    const d = s.player.ootpRatings?.defense;
    const pen = eff.penalty;
    if (s.pos === 'C') {
      cBlk = clamp((d?.catcherBlocking ?? eff.baseFielding) - pen * 0.8, 20, 99);
      cFrm = clamp((d?.catcherFraming ?? eff.baseFielding) - pen * 0.8, 20, 99);
      cArm = clamp((d?.catcherArm ?? eff.baseFielding) - pen * 0.8, 20, 99);
    } else if (s.pos === '1B' || s.pos === '2B' || s.pos === '3B' || s.pos === 'SS') {
      ifR += clamp((d?.infieldRange ?? eff.baseFielding) - pen, 20, 99);
      ifE += clamp((d?.infieldError ?? eff.baseFielding) - pen * 0.9, 20, 99);
      ifA += clamp((d?.infieldArm ?? eff.baseFielding) - pen * 0.6, 20, 99);
      ifDP += clamp((d?.turnDP ?? eff.baseFielding) - pen * 0.8, 20, 99);
      ifCnt += 1;
    } else if (s.pos === 'LF' || s.pos === 'CF' || s.pos === 'RF') {
      ofR += clamp((d?.outfieldRange ?? eff.baseFielding) - pen, 20, 99);
      ofE += clamp((d?.outfieldError ?? eff.baseFielding) - pen * 0.9, 20, 99);
      ofA += clamp((d?.outfieldArm ?? eff.baseFielding) - pen * 0.6, 20, 99);
      ofCnt += 1;
    }
  }
  return {
    avgDefense: sumDef / fielders.length,
    errorRateMult: sumErrMult / fielders.length,
    infieldRange: ifCnt > 0 ? ifR / ifCnt : 64,
    infieldError: ifCnt > 0 ? ifE / ifCnt : 64,
    infieldArm: ifCnt > 0 ? ifA / ifCnt : 64,
    turnDP: ifCnt > 0 ? ifDP / ifCnt : 64,
    outfieldRange: ofCnt > 0 ? ofR / ofCnt : 64,
    outfieldError: ofCnt > 0 ? ofE / ofCnt : 64,
    outfieldArm: ofCnt > 0 ? ofA / ofCnt : 64,
    catcherBlocking: cBlk,
    catcherFraming: cFrm,
    catcherArm: cArm,
  };
}

/** 코칭스태프 경기 보정. 주루 3종은 확률 가산치이며 해당 코치가 없으면 0 */
export interface TeamCoachEdge {
  battingEdge: number;
  pitchingEdge: number;
  /** 3루코치: 안타 때 홈 쇄도 */
  sendHomeAdj?: number;
  /** 3루코치: 진루타·희생플라이 득점 */
  situationalRunAdj?: number;
  /** 주루코치: 도루 성공 */
  stealAdj?: number;
  /** 주루코치: 1루 주자의 3루 진루 */
  firstToThirdAdj?: number;
}

export interface RealisticGameSimInput {
  career: CareerSave;
  awayTeam: TeamId;
  homeTeam: TeamId;
  awayBatPlan: GameBatterPlan;
  homeBatPlan: GameBatterPlan;
  awayPitchPlan: PitcherGamePlan;
  homePitchPlan: PitcherGamePlan;
  awayCoachEdge: TeamCoachEdge;
  homeCoachEdge: TeamCoachEdge;
  parkFactor: number;
  stadiumParkFactors?: {
    runs: number;
    hits: number;
    doubles: number;
    triples: number;
    hr: number;
    hrLhb: number;
    hrRhb: number;
  };
  weather: GameWeather;
  isDome?: boolean;
  envRunMult: number;
  envHrMult?: number;
  ruleMods: { runEnvMultiplier: number; extraInningCap: number; hasTiebreaker: boolean };
  round: number;
  isPostseason: boolean;
  getPerfDelta: (p: Player, oppTeam: TeamId, isHome: boolean, oppPitcher?: Player) => number;
  rng: SeededRng;
  /**
   * 리그 전력 평준화 보정 (정규시즌 전용 · 구단 단위 · 리그 합계 0) — 승률 독주/추락 팀의 연쇄 가속(폼·시즌 기록 모멘텀) 완화
   * 경기일 컨디션 변동(day noise)에 더해지며 개인 능력치(OVR) 자체는 변경하지 않음
   */
  parityShift?: { away: number; home: number };
}

export interface RealisticGameSimResult {
  awayInnings: number[];
  homeInnings: (number | null)[];
  awayRuns: number;
  homeRuns: number;
  awayHits: number;
  homeHits: number;
  awayErrors: number;
  homeErrors: number;
  awayBatters: BoxscoreBatterLine[];
  homeBatters: BoxscoreBatterLine[];
  awayPitchers: BoxscorePitcherLine[];
  homePitchers: BoxscorePitcherLine[];
  awayInGameInjuredIds: string[];
  homeInGameInjuredIds: string[];
  substitutionNotes: string[];
  isWalkOff: boolean;
  isCalledGame: boolean;
  calledGameInning?: number;
  calledGameReason?: string;
}

/**
 * 실제 야구 규칙 기반 타석(PA) 단위 경기 시뮬레이션 엔진.
 * - 매 경기 0:0 초기화, 3아웃 이닝 정상 종료 및 주자/아웃카운트 초기화
 * - 타자·투수 세부 능력치(컨택·파워·선구안·삼진억제·주력·수비 / 구위·제구·피홈런억제·실점억제·스태미나)
 * - 실시간 투구 수 체력 저하, 선발/불펜 교체, 대타/대수비 교체(재출전 금지)
 * - KBO 최근 3시즌(2024~2026) 통계 분포 기반 확률 보정 (인위적 점수 축소/상한 없음)
 * - 이닝별 득점, 최종 점수, 개인 타격/투구 기록의 100% 수학적 일치 보장
 */
export function simulateRealisticBaseballGame(
  input: RealisticGameSimInput
): RealisticGameSimResult {
  const {
    awayTeam,
    homeTeam,
    awayBatPlan,
    homeBatPlan,
    awayPitchPlan,
    homePitchPlan,
    awayCoachEdge,
    homeCoachEdge,
    parkFactor,
    stadiumParkFactors,
    weather,
    isDome = false,
    envRunMult,
    envHrMult = 1.0,
    ruleMods,
    isPostseason,
    getPerfDelta,
    rng,
    parityShift,
  } = input;

  const away = initSideRuntime(awayTeam, awayBatPlan, awayPitchPlan);
  const home = initSideRuntime(homeTeam, homeBatPlan, homePitchPlan);

  const awayInnings: number[] = [];
  const homeInnings: (number | null)[] = [];
  let awayRuns = 0;
  let homeRuns = 0;
  let isWalkOff = false;
  let isCalledGame = false;
  let calledGameInning: number | undefined;
  let calledGameReason: string | undefined;

  // 경기 중 리드 변화 추적 (승리·패전 투수 정확한 판정용)
  let prevLeadSide: 'AWAY' | 'HOME' | 'TIE' = 'TIE';
  let awayGoAheadPitcherId: string | null = null;
  let homeGoAheadPitcherId: string | null = null;
  let awayLosingPitcherId: string | null = null;
  let homeLosingPitcherId: string | null = null;

  const safePark = clamp(num(parkFactor, 1.0), 0.86, 1.16);
  const pfRuns = clamp(num(stadiumParkFactors?.runs, safePark * 100) / 100, 0.88, 1.14);
  const pfHits = clamp(num(stadiumParkFactors?.hits, 100) / 100, 0.90, 1.12);
  const pfDoubles = clamp(num(stadiumParkFactors?.doubles, 100) / 100, 0.88, 1.14);
  const pfTriples = clamp(num(stadiumParkFactors?.triples, 100) / 100, 0.85, 1.18);
  const pfHrLhb = clamp(num(stadiumParkFactors?.hrLhb, stadiumParkFactors?.hr ?? safePark * 100) / 100, 0.86, 1.16);
  const pfHrRhb = clamp(num(stadiumParkFactors?.hrRhb, stadiumParkFactors?.hr ?? safePark * 100) / 100, 0.86, 1.16);
  const safeEnv = clamp(num(envRunMult, 1.0) * num(ruleMods.runEnvMultiplier, 1.0), 0.94, 1.09);
  const safeHrMult = clamp(num(weather?.hrMult, 1.0) * num(envHrMult, 1.0), 0.85, 1.32);
  const weatherCtrlDelta = clamp(num(weather?.pitchControlDelta, 0), -4, 4);

  // 실제 야구 경기일 컨디션·투구 감각 변동성 (평균 0 대칭 분포: 시즌 누적 개인 기록·OVR 서열은 보존하면서 단일 경기 업셋·현실적 KBO 승률 분포 구현)
  const sampleGameDayNoise = (stdScale: number, maxAbs: number): number => {
    const z = (rng.next() + rng.next() + rng.next() - 1.5) * 2; // Irwin-Hall approx N(0, 1)
    return clamp(z * stdScale, -maxAbs, maxAbs);
  };
  const awayParity = isPostseason ? 0 : clamp(num(parityShift?.away, 0), -2.5, 2.5);
  const homeParity = isPostseason ? 0 : clamp(num(parityShift?.home, 0), -2.5, 2.5);
  const awayPitchDayNoise = sampleGameDayNoise(6.6, 15.0) + awayParity;
  const homePitchDayNoise = sampleGameDayNoise(6.6, 15.0) + homeParity;
  const awayBatDayNoise = sampleGameDayNoise(5.2, 11.5) + awayParity;
  const homeBatDayNoise = sampleGameDayNoise(5.2, 11.5) + homeParity;

  const getTeamDefenseMetrics = computeTeamDefenseMetrics;

  const getPitcherLineById = (defSide: SideRuntime, pid: string): BoxscorePitcherLine => {
    const found = defSide.pitchers.find((x) => x.player.id === pid);
    return found ? found.line : defSide.currentPitcher.line;
  };

  const recordRunScored = (
    batSide: SideRuntime,
    defSide: SideRuntime,
    isHomeBatting: boolean,
    runner: RunnerOnBase,
    batterLine: BoxscoreBatterLine,
    creditRbi: boolean
  ) => {
    const runnerLine = batSide.batterMap.get(runner.batterId);
    if (runnerLine) runnerLine.R += 1;
    if (creditRbi) batterLine.RBI += 1;

    const respPitcherLine = getPitcherLineById(defSide, runner.responsiblePitcherId);
    respPitcherLine.R += 1;
    if (runner.isEarned) respPitcherLine.ER += 1;
    defSide.currentPitcher.runsInCurrentInning += 1;

    if (isHomeBatting) homeRuns += 1;
    else awayRuns += 1;

    // 블론세이브 판정: 세이브 상황에 등판한 불펜 투수가 동점 또는 역전을 허용한 경우
    // (앞 투수가 남긴 책임주자가 홈인해 동점·역전이 된 경우에도 앞 투수의 거짓 홀드를 차단)
    const curP = defSide.currentPitcher;
    const defNow = isHomeBatting ? awayRuns : homeRuns;
    const offNow = isHomeBatting ? homeRuns : awayRuns;
    if (defNow <= offNow) {
      if (curP.wasSaveSituation && !curP.blownSaveRecorded && curP.line.GS === 0) {
        curP.line.BS = (curP.line.BS ?? 0) + 1;
        curP.blownSaveRecorded = true;
      }
      if (runner.responsiblePitcherId !== curP.player.id) {
        const respRt = defSide.pitchers.find((p) => p.player.id === runner.responsiblePitcherId);
        if (respRt && respRt.wasSaveSituation && !respRt.blownSaveRecorded && respRt.line.GS === 0) {
          respRt.blownSaveRecorded = true;
        }
      }
    }

    // 리드 전환 시 승리·패전 책임 투수 갱신
    const newLead: 'AWAY' | 'HOME' | 'TIE' =
      awayRuns > homeRuns ? 'AWAY' : homeRuns > awayRuns ? 'HOME' : 'TIE';
    if (newLead !== prevLeadSide) {
      if (newLead === 'AWAY') {
        awayGoAheadPitcherId = away.currentPitcher.player.id;
        homeLosingPitcherId = runner.responsiblePitcherId;
      } else if (newLead === 'HOME') {
        homeGoAheadPitcherId = home.currentPitcher.player.id;
        awayLosingPitcherId = runner.responsiblePitcherId;
      } else {
        // 동점이 되면 이전 결승 리드 초기화
        awayGoAheadPitcherId = null;
        homeGoAheadPitcherId = null;
        awayLosingPitcherId = null;
        homeLosingPitcherId = null;
      }
      prevLeadSide = newLead;
    }
  };

  const simulateHalfInning = (
    inning: number,
    isHomeBatting: boolean,
    isTiebreakerInning: boolean
  ): number => {
    const batSide = isHomeBatting ? home : away;
    const defSide = isHomeBatting ? away : home;
    const batCoach = isHomeBatting ? homeCoachEdge : awayCoachEdge;
    const defCoach = isHomeBatting ? awayCoachEdge : homeCoachEdge;
    const batTeamId = batSide.teamId;
    const defTeamId = defSide.teamId;

    // 이닝 시작 전 수비 교체 및 투수 교체 점검
    const defScoreStart = isHomeBatting ? awayRuns : homeRuns;
    const batScoreStart = isHomeBatting ? homeRuns : awayRuns;
    defSide.currentPitcher.runsInCurrentInning = 0;

    if (inning >= 2) {
      maybeDefensiveSub(defSide, inning, defScoreStart, batScoreStart, rng);
      const availRelievers = defSide.relieversPool.filter(
        (r) => !defSide.usedPitcherIds.has(r.id)
      );
      const hasMoreRelievers = availRelievers.length > 0;
      const hasAvailableCloser = availRelievers.some(
        (r) => r.pitchRole === '마무리' || (!r.pitchRole && r.position === 'CL')
      );
      if (
        shouldHookCurrentPitcher(
          defSide.currentPitcher,
          inning,
          true,
          defScoreStart,
          batScoreStart,
          hasMoreRelievers,
          hasAvailableCloser,
          isPostseason
        )
      ) {
        bringInReliever(defSide, inning, defScoreStart, batScoreStart, 0);
      }
    }

    // 3아웃 이닝 상태 초기화 (주자 및 아웃카운트 완전 리셋)
    let outs = 0;
    let base1: RunnerOnBase | null = null;
    let base2: RunnerOnBase | null = null;
    let base3: RunnerOnBase | null = null;
    let inningRuns = 0;
    let errorOccurredThisInning = false;
    let virtualOutsWithoutError = 0;

    // 연장 승부치기(채택 시 10회+) 무사 1·2루 배치
    if (isTiebreakerInning && batSide.activeLineup.length > 0) {
      const lineupLen = batSide.activeLineup.length;
      const prev1 = batSide.activeLineup[(batSide.nextSlotIdx + lineupLen - 1) % lineupLen]?.player;
      const prev2 =
        lineupLen > 1
          ? batSide.activeLineup[(batSide.nextSlotIdx + lineupLen - 2) % lineupLen]?.player
          : undefined;
      const makeTieRunner = (pl: Player): RunnerOnBase => ({
        batterId: pl.id,
        responsiblePitcherId: defSide.currentPitcher.player.id,
        isEarned: false,
        speed: num(pl.ootpRatings?.baserunning.speed, num(pl.v18Ratings?.batting?.speed, pl.ability)),
        stealTendency: num(pl.ootpRatings?.baserunning.stealTendency, 48),
        stealAbility: num(pl.ootpRatings?.baserunning.stealAbility, num(pl.v18Ratings?.batting?.speed, 55)),
        baserunning: num(pl.ootpRatings?.baserunning.baserunning, num(pl.v18Ratings?.batting?.speed, 58)),
      });
      if (prev2) base2 = makeTieRunner(prev2);
      if (prev1) base1 = makeTieRunner(prev1);
    }

    const { sendHomeAdj = 0, situationalRunAdj = 0, stealAdj = 0, firstToThirdAdj = 0 } = batCoach;
    const teamDefMetrics = getTeamDefenseMetrics(defSide);
    const teamDefRating = teamDefMetrics.avgDefense;
    const teamErrorMult = teamDefMetrics.errorRateMult;
    const homeFieldEdge = isHomeBatting ? 0.65 : 0;

    const countRunners = () => (base1 ? 1 : 0) + (base2 ? 1 : 0) + (base3 ? 1 : 0);

    const checkWalkOff = (): boolean => {
      if (isHomeBatting && inning >= 9 && homeRuns > awayRuns) {
        isWalkOff = true;
        return true;
      }
      return false;
    };

    let paSafety = 0;
    while (outs < 3 && paSafety < 45) {
      paSafety += 1;

      // 이닝 도중 투수 교체 점검
      const defScoreNow = isHomeBatting ? awayRuns : homeRuns;
      const batScoreNow = isHomeBatting ? homeRuns : awayRuns;
      const availRelieversNow = defSide.relieversPool.filter(
        (r) => !defSide.usedPitcherIds.has(r.id)
      );
      const hasMoreRelievers = availRelieversNow.length > 0;
      const hasAvailableCloser = availRelieversNow.some(
        (r) => r.pitchRole === '마무리' || (!r.pitchRole && r.position === 'CL')
      );
      if (
        shouldHookCurrentPitcher(
          defSide.currentPitcher,
          inning,
          false,
          defScoreNow,
          batScoreNow,
          hasMoreRelievers,
          hasAvailableCloser,
          isPostseason
        )
      ) {
        bringInReliever(defSide, inning, defScoreNow, batScoreNow, countRunners());
      }

      // 타순 슬롯 및 승부처 대타 점검
      if (batSide.activeLineup.length === 0) break;
      const slotIdx = batSide.nextSlotIdx % batSide.activeLineup.length;
      maybePinchHit(batSide, slotIdx, inning, batScoreNow, defScoreNow, countRunners(), rng, defSide.currentPitcher.player);

      const batterSlot = batSide.activeLineup[slotIdx];
      const batter = batterSlot.player;
      const batterLine = batSide.batterMap.get(batter.id)!;
      const pitcherRt = defSide.currentPitcher;
      const pitcher = pitcherRt.player;
      const pitcherLine = pitcherRt.line;

      // 승부처 후반 대주자 점검 (득점권 2루 우선 → 1루 순)
      if (inning >= 7 && (base2 || base1)) {
        if (base2) {
          base2 = maybePinchRun(batSide, base2, 2, inning, batScoreNow, defScoreNow, rng);
        }
        if (base1) {
          base1 = maybePinchRun(batSide, base1, 1, inning, batScoreNow, defScoreNow, rng);
        }
      }

      // 도루 시도 판정 (실제 KBO 리그 합계 800~1,000도루 · 팀당 80~100도루 · 도루왕 35~50도루 캘리브레이션)
      const pitcherHold = num(pitcher.ootpRatings?.pitching?.holdRunner, 60);
      const runDiffAbs = Math.abs(batScoreNow - defScoreNow);
      if (base1 && !base2 && runDiffAbs <= 6) {
        const effectiveStealDrive =
          base1.stealTendency * 0.44 + base1.speed * 0.40 + base1.stealAbility * 0.16;
        if (
          base1.speed >= 52 &&
          effectiveStealDrive >= 43 &&
          (outs < 2 || effectiveStealDrive >= 60) &&
          (runDiffAbs <= 4 || effectiveStealDrive >= 72)
        ) {
          const driveOver = Math.max(0, effectiveStealDrive - 42);
          const eliteBoost = Math.pow(Math.max(0, effectiveStealDrive - 74), 1.2) * 0.0022;
          const attemptProb = clamp(
            0.020 +
              driveOver * 0.0046 +
              eliteBoost -
              (pitcherHold - 62) * 0.0006 -
              (teamDefMetrics.catcherArm - 65) * 0.0004,
            0.015,
            0.225
          );
          if (rng.next() < attemptProb) {
            const runnerStealSkill = base1.stealAbility * 0.68 + base1.speed * 0.32;
            const defenseThrowSkill = pitcherHold * 0.44 + teamDefMetrics.catcherArm * 0.56;
            const successProb = clamp(0.69 + (runnerStealSkill - defenseThrowSkill) * 0.0046 + stealAdj, 0.48, 0.85);
            if (rng.next() < successProb) {
              const rLine = batSide.batterMap.get(base1.batterId);
              if (rLine) rLine.SB += 1;
              base2 = base1;
              base1 = null;
            } else {
              outs += 1;
              virtualOutsWithoutError += 1;
              pitcherLine.outs += 1;
              base1 = null;
              if (outs >= 3) break;
            }
          }
        }
      } else if (
        base2 &&
        !base3 &&
        outs < 2 &&
        runDiffAbs <= 4 &&
        base2.speed >= 72 &&
        base2.stealAbility >= 66
      ) {
        // 준족 주자의 승부처 3루 도루 시도 (실제 KBO 기준 희소 이벤트)
        const steal3Prob = clamp((base2.stealTendency - 56) * 0.0025, 0.012, 0.06);
        if (rng.next() < steal3Prob) {
          const runnerStealSkill = base2.stealAbility * 0.65 + base2.speed * 0.35;
          const defenseThrowSkill = pitcherHold * 0.42 + teamDefMetrics.catcherArm * 0.58;
          const successProb = clamp(0.64 + (runnerStealSkill - defenseThrowSkill) * 0.0044 + stealAdj, 0.44, 0.82);
          if (rng.next() < successProb) {
            const rLine = batSide.batterMap.get(base2.batterId);
            if (rLine) rLine.SB += 1;
            base3 = base2;
            base2 = null;
          } else {
            outs += 1;
            virtualOutsWithoutError += 1;
            pitcherLine.outs += 1;
            base2 = null;
            if (outs >= 3) break;
          }
        }
      }

      // 포수 블로킹 기반 폭투/포일 진루 판정 (드문 이벤트, 블로킹이 낮을수록 증가)
      if ((base1 || base2 || base3) && outs < 3) {
        const wpPbProb = clamp(0.0075 - (teamDefMetrics.catcherBlocking - 64) * 0.00014, 0.002, 0.018);
        if (rng.next() < wpPbProb) {
          if (base3) {
            const wpRunner =
              errorOccurredThisInning && virtualOutsWithoutError >= 3
                ? { ...base3, isEarned: false }
                : base3;
            recordRunScored(batSide, defSide, isHomeBatting, wpRunner, batterLine, false);
            inningRuns += 1;
            base3 = null;
            if (checkWalkOff()) break;
          }
          if (base2 && !base3) {
            base3 = base2;
            base2 = null;
          }
          if (base1 && !base2) {
            base2 = base1;
            base1 = null;
          }
        }
      }

      // 타석 진입
      batSide.nextSlotIdx = (batSide.nextSlotIdx + 1) % batSide.activeLineup.length;
      const batPerfDelta = getPerfDelta(batter, defTeamId, isHomeBatting, pitcher);
      const pitPerfDelta = getPerfDelta(pitcher, batTeamId, !isHomeBatting);

      const batDayShift = isHomeBatting ? homeBatDayNoise : awayBatDayNoise;
      const pitDayShift =
        (isHomeBatting ? awayPitchDayNoise : homePitchDayNoise) *
        (pitcherLine.GS === 1 ? 1.0 : 0.48);

      const bSkill = getBatterSkills(
        batter,
        batPerfDelta,
        batCoach.battingEdge + homeFieldEdge,
        batDayShift
      );
      const pSkill = getPitcherSkills(
        pitcher,
        pitPerfDelta,
        defCoach.pitchingEdge + weatherCtrlDelta * 0.4,
        pitcherLine.PC,
        pitcherLine.GS === 1,
        pitDayShift
      );

      // OOTP 좌/우 스플릿 매치업 1회 산출 (중복 반영 방지)
      const batVsPitchSplit = pSkill.throwsLeft ? bSkill.vsLHP : bSkill.vsRHP;
      const batterFacesAsLefty =
        bSkill.batsHand === '양타' ? !pSkill.throwsLeft : bSkill.batsHand === '좌타';
      const pitVsBatSplit = batterFacesAsLefty ? pSkill.vsLHB : pSkill.vsRHB;
      const splitEdge = clamp((batVsPitchSplit - pitVsBatSplit) * 0.14, -4.5, 4.5);

      // 포수 프레이밍(스트라이크 존 보정: 삼진 미세 상승, 볼넷 미세 감소 — 1회 반영)
      const framingDelta = (teamDefMetrics.catcherFraming - 64) * 0.00024;

      // KBO 최근 시즌(2024~2026) 실측 분포 기반 타석 결과 확률 계산 (타격 친화 균형 · 거포 홈런 변별력 강화 · 투고타저 완화)
      // 1) 삼진(SO): 투수 구위 vs 타자 삼진 회피 (BABIP/컨택 미중복)
      const pSO = clamp(
        0.187 + (pSkill.stuff - bSkill.avoidK - splitEdge * 0.45) * 0.0026 + framingDelta,
        0.046,
        0.415
      );
      // 2) 볼넷(BB) / 사구(HBP): 타자 선구안 vs 투수 제구력
      const pBB = clamp(
        (0.091 + (bSkill.eye - pSkill.control) * 0.0020 - framingDelta * 0.8) * (0.94 + safeEnv * 0.06),
        0.024,
        0.224
      );
      const pHBP = clamp(0.012 + (68 - pSkill.control) * 0.00022, 0.005, 0.022);
      // 3) 홈런(HR): 실제 KBO 2024~2026 분포 기반 + 구장 좌/우타자 홈런 파크팩터 반영 (선수 원능력치 미변경)
      const hrEdge = bSkill.hrPower - pSkill.hrPrevent + splitEdge * 0.3;
      const batterPowerScale = Math.pow(clamp((bSkill.hrPower - 45) / 34, 0.10, 2.08), 2.20);
      const pitcherHrSuppress = clamp(1 - (pSkill.hrPrevent - 72) * 0.011, 0.74, 1.52);
      const batterHrParkMult = batterFacesAsLefty ? pfHrLhb : pfHrRhb;
      const pHR = clamp(
        0.0186 *
          batterPowerScale *
          pitcherHrSuppress *
          clamp(1 + hrEdge * 0.0075, 0.72, 1.58) *
          batterHrParkMult *
          safeHrMult *
          safeEnv,
        0.0010,
        0.118
      );

      const nonBipTotal = pSO + pBB + pHBP + pHR;
      const bipProb = Math.max(0.25, 1 - nonBipTotal);

      // 4) 인플레이 안타(BABIP): 타자 BABIP vs 투수 피안타 억제 + 수비 범위 + 구장 안타/득점 파크팩터 반영
      const gbShare = clamp(pSkill.groundballRate / 100, 0.30, 0.70);
      const weightedRangeDef =
        teamDefMetrics.infieldRange * gbShare + teamDefMetrics.outfieldRange * (1 - gbShare);
      const babip = clamp(
        (0.317 +
          (bSkill.babip - pSkill.hitPrevent + splitEdge * 0.48) * 0.00210 -
          (weightedRangeDef - 64) * 0.00114) *
          (0.95 + (pfHits * 0.65 + pfRuns * 0.35) * 0.05) *
          (0.94 + safeEnv * 0.06),
        0.205,
        0.415
      );

      const pHitBip = bipProb * babip;
      const pOutBip = bipProb - pHitBip;

      // 타석 투구 수 반영
      const roll = rng.next();
      batterLine.PA += 1;

      const runsAreEarnedNow = !(errorOccurredThisInning && virtualOutsWithoutError >= 3);
      if (!runsAreEarnedNow) {
        // 실책으로 이닝이 연장된(가상 3아웃 이후) 시점부터는 기존 주자 포함 이후 모든 득점이 비자책 처리
        if (base1) base1.isEarned = false;
        if (base2) base2.isEarned = false;
        if (base3) base3.isEarned = false;
      }

      // 1루 주자가 있는 땅볼·번트 아웃 뒤 주자 이동 (아웃카운트는 먼저 올려 둔 상태)
      const advanceForced = (outBase: OutBase): void => {
        if (outs >= 3 || !base1) return;
        const r3Goes =
          Boolean(base3 && !base2) &&
          rng.next() < clamp(0.34 + ((base3?.baserunning ?? 64) - 64) * 0.004 + situationalRunAdj, 0.22, 0.5);
        const moved = advanceOnForcedGroundOut<RunnerOnBase>(
          { base1, base2, base3 },
          outBase,
          (forced) => ({
            batterId: batter.id,
            // 야수선택으로 바뀐 주자의 실점 책임은 아웃된 주자를 내보낸 투수에게 남는다
            responsiblePitcherId: forced.responsiblePitcherId,
            isEarned: runsAreEarnedNow && forced.isEarned,
            speed: bSkill.speed,
            stealTendency: bSkill.stealTendency,
            stealAbility: bSkill.stealAbility,
            baserunning: bSkill.baserunning,
          }),
          r3Goes
        );
        base1 = moved.base1;
        base2 = moved.base2;
        base3 = moved.base3;
        if (moved.scored) {
          const runnerScore =
            errorOccurredThisInning && virtualOutsWithoutError >= 3 ? { ...moved.scored, isEarned: false } : moved.scored;
          recordRunScored(batSide, defSide, isHomeBatting, runnerScore, batterLine, true);
          inningRuns += 1;
        }
      };

      // 0A) 접전 후반 무사 1루/1·2루 희생번트 작전 (OOTP 희생번트 능력치 반영)
      const scoreDiffBat = batScoreNow - defScoreNow;
      if (
        inning >= 7 &&
        Math.abs(scoreDiffBat) <= 2 &&
        outs === 0 &&
        base1 &&
        !base3 &&
        bSkill.sacBunt >= 62 &&
        bSkill.hrPower <= 68 &&
        rng.next() < clamp((bSkill.sacBunt - 52) * 0.0085, 0.04, 0.28)
      ) {
        pitcherLine.PC += rng.int(1, 3);
        const sacSuccess = sacBuntSuccessRate(bSkill.sacBunt);
        if (rng.next() < sacSuccess) {
          // 희생번트 성공 (타수 미포함, 주자 1베이스 진루)
          outs += 1;
          virtualOutsWithoutError += 1;
          pitcherLine.outs += 1;
          if (base2) {
            base3 = base2;
            base2 = base1;
            base1 = null;
          } else {
            base2 = base1;
            base1 = null;
          }
          continue;
        }
        // 실패: 뜬 번트로 타자 아웃(주자 귀루) 또는 선행 주자 포스아웃
        batterLine.AB += 1;
        outs += 1;
        virtualOutsWithoutError += 1;
        pitcherLine.outs += 1;
        if (rng.next() >= 0.4) advanceForced(base2 ? 3 : 2);
        continue;
      }

      // 0B) 기습번트 안타 시도 (높은 기습번트 + 주력 선수, 주자 없거나 1루)
      if (
        !base2 &&
        !base3 &&
        bSkill.buntForHit >= 68 &&
        bSkill.speed >= 68 &&
        rng.next() < clamp((bSkill.buntForHit - 64) * 0.0014, 0.005, 0.032)
      ) {
        pitcherLine.PC += rng.int(1, 2);
        batterLine.AB += 1;
        const buntHitProb = clamp(
          0.34 + (bSkill.buntForHit * 0.5 + bSkill.speed * 0.5 - teamDefMetrics.infieldRange * 0.6 - teamDefMetrics.infieldArm * 0.4) * 0.006,
          0.18,
          0.56
        );
        if (rng.next() < buntHitProb) {
          batterLine.H += 1;
          batterLine.TB += 1;
          pitcherLine.H += 1;
          if (base1) base2 = base1;
          base1 = {
            batterId: batter.id,
            responsiblePitcherId: pitcher.id,
            isEarned: runsAreEarnedNow,
            speed: bSkill.speed,
            stealTendency: bSkill.stealTendency,
            stealAbility: bSkill.stealAbility,
            baserunning: bSkill.baserunning,
          };
        } else {
          outs += 1;
          virtualOutsWithoutError += 1;
          pitcherLine.outs += 1;
          if (base1) advanceForced(1);
        }
        continue;
      }

      // 1) 삼진 (SO)
      if (roll < pSO) {
        batterLine.AB += 1;
        batterLine.SO += 1;
        pitcherLine.SO += 1;
        pitcherLine.outs += 1;
        pitcherLine.PC += rng.int(3, 6);
        outs += 1;
        virtualOutsWithoutError += 1;
        continue;
      }

      // 2) 볼넷 (BB) / 사구 (HBP)
      if (roll < pSO + pBB + pHBP) {
        const isHbp = roll >= pSO + pBB;
        if (isHbp) {
          batterLine.HBP += 1;
          pitcherLine.PC += rng.int(1, 4);
        } else {
          batterLine.BB += 1;
          pitcherLine.BB += 1;
          pitcherLine.PC += rng.int(4, 7);
        }

        const newRunner: RunnerOnBase = {
          batterId: batter.id,
          responsiblePitcherId: pitcher.id,
          isEarned: runsAreEarnedNow,
          speed: bSkill.speed,
          stealTendency: bSkill.stealTendency,
          stealAbility: bSkill.stealAbility,
          baserunning: bSkill.baserunning,
        };
        if (base1 && base2 && base3) {
          recordRunScored(batSide, defSide, isHomeBatting, base3, batterLine, true);
          inningRuns += 1;
          base3 = base2;
          base2 = base1;
          base1 = newRunner;
          if (checkWalkOff()) break;
        } else if (base1 && base2) {
          base3 = base2;
          base2 = base1;
          base1 = newRunner;
        } else if (base1) {
          base2 = base1;
          base1 = newRunner;
        } else {
          base1 = newRunner;
        }
        continue;
      }

      // 3) 홈런 (HR)
      if (roll < pSO + pBB + pHBP + pHR) {
        batterLine.AB += 1;
        batterLine.H += 1;
        batterLine.HR += 1;
        batterLine.TB += 4;
        pitcherLine.H += 1;
        pitcherLine.HR += 1;
        pitcherLine.PC += rng.int(2, 5);

        const scoringRunners: RunnerOnBase[] = [];
        if (base3) scoringRunners.push(base3);
        if (base2) scoringRunners.push(base2);
        if (base1) scoringRunners.push(base1);
        scoringRunners.push({
          batterId: batter.id,
          responsiblePitcherId: pitcher.id,
          isEarned: runsAreEarnedNow,
          speed: bSkill.speed,
          stealTendency: bSkill.stealTendency,
          stealAbility: bSkill.stealAbility,
          baserunning: bSkill.baserunning,
        });
        base1 = null;
        base2 = null;
        base3 = null;

        for (const r of scoringRunners) {
          recordRunScored(batSide, defSide, isHomeBatting, r, batterLine, true);
          inningRuns += 1;
        }
        if (checkWalkOff()) break;
        continue;
      }

      // 4) 인플레이 안타 (1B / 2B / 3B — 갭 파워·주력·주루 판단력·외야 송구 반영)
      if (roll < nonBipTotal + pHitBip) {
        batterLine.AB += 1;
        batterLine.H += 1;
        pitcherLine.H += 1;
        pitcherLine.PC += rng.int(2, 5);

        const doubleShare = clamp(
          (0.205 +
            (bSkill.gapPower - 70) * 0.0031 +
            (bSkill.speed - 66) * 0.0008 +
            (bSkill.baserunning - 66) * 0.0005) *
            pfDoubles,
          0.095,
          0.395
        );
        const tripleShare = clamp(
          (0.017 + (bSkill.speed - 64) * 0.00085 + (bSkill.gapPower - 64) * 0.00045) * pfTriples,
          0.004,
          0.068
        );
        const hitRoll = rng.next();

        const batterRunner: RunnerOnBase = {
          batterId: batter.id,
          responsiblePitcherId: pitcher.id,
          isEarned: runsAreEarnedNow,
          speed: bSkill.speed,
          stealTendency: bSkill.stealTendency,
          stealAbility: bSkill.stealAbility,
          baserunning: bSkill.baserunning,
        };

        if (hitRoll < tripleShare) {
          // 3루타
          batterLine.B3 += 1;
          batterLine.TB += 3;
          let walkedOffHit = false;
          for (const r of [base3, base2, base1]) {
            if (r) {
              recordRunScored(batSide, defSide, isHomeBatting, r, batterLine, true);
              inningRuns += 1;
              if (checkWalkOff()) {
                walkedOffHit = true;
                break;
              }
            }
          }
          base1 = null;
          base2 = null;
          base3 = batterRunner;
          if (walkedOffHit) break;
        } else if (hitRoll < tripleShare + doubleShare) {
          // 2루타
          batterLine.B2 += 1;
          batterLine.TB += 2;
          let walkedOffHit = false;
          if (base3) {
            recordRunScored(batSide, defSide, isHomeBatting, base3, batterLine, true);
            inningRuns += 1;
            if (checkWalkOff()) walkedOffHit = true;
          }
          if (!walkedOffHit && base2) {
            recordRunScored(batSide, defSide, isHomeBatting, base2, batterLine, true);
            inningRuns += 1;
            if (checkWalkOff()) walkedOffHit = true;
          }
          let next3: RunnerOnBase | null = null;
          if (!walkedOffHit && base1) {
            const rSkill = base1.baserunning * 0.55 + base1.speed * 0.45;
            const scoreFromFirst =
              outs === 2
                ? clamp(0.62 + (rSkill - teamDefMetrics.outfieldArm) * 0.005 + sendHomeAdj, 0.42, 0.85)
                : clamp(0.36 + (rSkill - teamDefMetrics.outfieldArm) * 0.0065 + sendHomeAdj, 0.18, 0.65);
            if (rng.next() < scoreFromFirst) {
              recordRunScored(batSide, defSide, isHomeBatting, base1, batterLine, true);
              inningRuns += 1;
              if (checkWalkOff()) walkedOffHit = true;
            } else {
              next3 = base1;
            }
          }
          base1 = null;
          base2 = batterRunner;
          base3 = next3;
          if (walkedOffHit) break;
        } else {
          // 단타 (1루타)
          batterLine.TB += 1;
          let walkedOffHit = false;
          if (base3) {
            recordRunScored(batSide, defSide, isHomeBatting, base3, batterLine, true);
            inningRuns += 1;
            if (checkWalkOff()) walkedOffHit = true;
          }
          let next3: RunnerOnBase | null = null;
          let next2: RunnerOnBase | null = null;
          if (!walkedOffHit && base2) {
            const rSkill = base2.baserunning * 0.55 + base2.speed * 0.45;
            const scoreFromSecond =
              outs === 2
                ? clamp(0.78 + (rSkill - teamDefMetrics.outfieldArm) * 0.0045 + sendHomeAdj, 0.58, 0.94)
                : clamp(0.52 + (rSkill - teamDefMetrics.outfieldArm) * 0.007 + sendHomeAdj, 0.30, 0.78);
            if (rng.next() < scoreFromSecond) {
              recordRunScored(batSide, defSide, isHomeBatting, base2, batterLine, true);
              inningRuns += 1;
              if (checkWalkOff()) walkedOffHit = true;
            } else {
              next3 = base2;
            }
          }
          if (!walkedOffHit && base1) {
            const rSkill = base1.baserunning * 0.55 + base1.speed * 0.45;
            if (!next3 && rng.next() < clamp(0.24 + (rSkill - teamDefMetrics.outfieldArm) * 0.006 + firstToThirdAdj, 0.08, 0.48)) {
              next3 = base1;
            } else {
              next2 = base1;
            }
          }
          base1 = batterRunner;
          base2 = next2;
          base3 = next3;
          if (walkedOffHit) break;
        }

        if (checkWalkOff()) break;
        continue;
      }

      // 5) 인플레이 범타 (투수 땅볼유도율 · 내/외야 실책방지 · 병살 처리 · 외야 송구 반영)
      pitcherLine.PC += rng.int(1, 5);
      const isGroundball = rng.next() < gbShare;
      const relevantErrDef = isGroundball ? teamDefMetrics.infieldError : teamDefMetrics.outfieldError;
      const errProbOnBipOut = clamp(
        (0.019 - (relevantErrDef - 64) * 0.00032) * clamp(teamErrorMult, 0.85, 1.45),
        0.008,
        0.048
      );

      if (rng.next() < errProbOnBipOut) {
        // 수비 실책 출루 (비자책 진행)
        batterLine.AB += 1;
        defSide.errors += 1;
        errorOccurredThisInning = true;
        virtualOutsWithoutError += 1;

        if (base3) {
          recordRunScored(
            batSide,
            defSide,
            isHomeBatting,
            { ...base3, isEarned: false },
            batterLine,
            false
          );
          inningRuns += 1;
        }
        const postErrorEarnedMask = virtualOutsWithoutError >= 3;
        base3 = base2 ? (postErrorEarnedMask ? { ...base2, isEarned: false } : base2) : null;
        base2 = base1 ? (postErrorEarnedMask ? { ...base1, isEarned: false } : base1) : null;
        base1 = {
          batterId: batter.id,
          responsiblePitcherId: pitcher.id,
          isEarned: false,
          speed: bSkill.speed,
          stealTendency: bSkill.stealTendency,
          stealAbility: bSkill.stealAbility,
          baserunning: bSkill.baserunning,
        };
        if (checkWalkOff()) break;
        continue;
      }

      if (isGroundball) {
        batterLine.AB += 1;
        // 병살타 판정 (1루 주자 존재 & 2아웃 미만 · 내야 병살 처리 + 내야 송구 vs 타자 주력)
        if (base1 && outs < 2) {
          const dpSkill = teamDefMetrics.turnDP * 0.72 + teamDefMetrics.infieldArm * 0.28;
          const dpProb = clamp(0.42 - (bSkill.speed - 64) * 0.0052 + (dpSkill - 64) * 0.0038, 0.20, 0.62);
          if (rng.next() < dpProb) {
            outs += 2;
            virtualOutsWithoutError += 2;
            pitcherLine.outs += 2;
            base1 = null;
            // 무사 병살 시 주자 진루: 3루 주자 득점(타점 미인정), 2루 주자는 3루 진루
            if (outs < 3) {
              if (base3) {
                const runnerScore =
                  errorOccurredThisInning && virtualOutsWithoutError >= 3
                    ? { ...base3, isEarned: false }
                    : base3;
                recordRunScored(batSide, defSide, isHomeBatting, runnerScore, batterLine, false);
                inningRuns += 1;
              }
              base3 = base2;
              base2 = null;
              if (checkWalkOff()) break;
            }
            continue;
          }
        }
        // 일반 땅볼 아웃 (진루타 가능)
        outs += 1;
        virtualOutsWithoutError += 1;
        pitcherLine.outs += 1;
        if (outs < 3 && base1) {
          // 1루 주자는 포스 상태: 선행 주자 포스아웃 또는 1루 송구 + 주자 진루
          advanceForced(
            chooseForcedOutBase(
              {
                hasRunner2: Boolean(base2),
                hasRunner3: Boolean(base3),
                outs: outs - 1,
                fielderPos: null,
                runner1Speed: base1.speed,
                turnDP: teamDefMetrics.turnDP,
              },
              rng.next()
            )
          );
          if (checkWalkOff()) break;
        } else if (outs < 3) {
          if (base3 && rng.next() < clamp(0.34 + (base3.baserunning - 64) * 0.004 + situationalRunAdj, 0.22, 0.5)) {
            const runnerScore =
              errorOccurredThisInning && virtualOutsWithoutError >= 3
                ? { ...base3, isEarned: false }
                : base3;
            recordRunScored(batSide, defSide, isHomeBatting, runnerScore, batterLine, true);
            inningRuns += 1;
            base3 = null;
            if (checkWalkOff()) break;
          }
          if (base2 && !base3 && rng.next() < clamp(0.45 + (base2.baserunning - 64) * 0.004, 0.3, 0.62)) {
            base3 = base2;
            base2 = null;
          }
        }
      } else {
        // 뜬공 (3루 주자 & 2아웃 미만 시 희생플라이: 주루판단+주력 vs 외야 송구)
        const tagUpProb = base3
          ? clamp(0.56 + (base3.baserunning * 0.5 + base3.speed * 0.5 - teamDefMetrics.outfieldArm) * 0.0055 + situationalRunAdj, 0.32, 0.78)
          : 0;
        if (base3 && outs < 2 && rng.next() < tagUpProb) {
          batterLine.SF += 1; // 희생플라이는 AB에 미포함
          outs += 1;
          virtualOutsWithoutError += 1;
          pitcherLine.outs += 1;
          const runnerScore =
            errorOccurredThisInning && virtualOutsWithoutError >= 3
              ? { ...base3, isEarned: false }
              : base3;
          recordRunScored(batSide, defSide, isHomeBatting, runnerScore, batterLine, true);
          inningRuns += 1;
          base3 = null;
          if (checkWalkOff()) break;
        } else {
          batterLine.AB += 1;
          outs += 1;
          virtualOutsWithoutError += 1;
          pitcherLine.outs += 1;
        }
      }
      // pOutBip intentionally used to mirror total probability split
      void pOutBip;
    }

    return inningRuns;
  };

  // KBO 야구규칙 7.01 강우콜드게임 판정 (정규시즌 야외구장 5~8회 정식경기 성립 이후 기상 악화 시 종료, 포스트시즌·돔구장 제외)
  // 주 투타 시뮬레이션 PRNG 스트림을 교란하지 않도록 별도 파생 PRNG 사용
  const calledRng = new SeededRng((rng.getState() ^ 0x9e3779b9) >>> 0);
  const canCallForRain = !isPostseason && !isDome && weather?.condition !== '돔구장';
  const rainCallProbPerInning =
    !canCallForRain
      ? 0
      : weather?.condition === '소나기'
        ? 0.06
        : weather?.condition === '흐림'
          ? 0.0025
          : 0;

  // 1~9회 정규 이닝 진행
  for (let inn = 1; inn <= 9; inn++) {
    const ar = simulateHalfInning(inn, false, false);
    awayInnings.push(ar);

    // 5~8회초 종료 시 홈팀이 리드 중인 상태에서 폭우 악화 시 말 공격 없이 강우콜드 종료 (KBO 정식경기 성립)
    if (
      inn >= 5 &&
      inn <= 8 &&
      homeRuns > awayRuns &&
      rainCallProbPerInning > 0 &&
      calledRng.next() < rainCallProbPerInning * 0.55
    ) {
      homeInnings.push(null);
      isCalledGame = true;
      calledGameInning = inn;
      calledGameReason = '강우콜드';
      break;
    }

    if (inn === 9 && homeRuns > awayRuns) {
      homeInnings.push(null); // 홈팀 9회말 공격 생략 (X)
    } else {
      const hr = simulateHalfInning(inn, true, false);
      homeInnings.push(hr);
    }

    // 5~8회말 종료 시 폭우 악화로 경기 속행 불가 시 강우콜드게임 선언 (리드팀 승리 또는 강우콜드 무승부)
    if (
      inn >= 5 &&
      inn <= 8 &&
      rainCallProbPerInning > 0 &&
      calledRng.next() < rainCallProbPerInning
    ) {
      isCalledGame = true;
      calledGameInning = inn;
      calledGameReason = '강우콜드';
      break;
    }
  }

  // 연장전 진행 (콜드게임 종료 시 연장 없음 · 정규시즌 규정 상한 / 포스트시즌 최대 15회)
  const maxInnings = isPostseason ? 15 : clamp(num(ruleMods.extraInningCap, 11), 11, 15);
  let extraInn = 10;
  while (!isCalledGame && awayRuns === homeRuns && extraInn <= maxInnings) {
    const tiebreaker = !isPostseason && ruleMods.hasTiebreaker && extraInn >= 10;
    const ar = simulateHalfInning(extraInn, false, tiebreaker);
    awayInnings.push(ar);
    const hr = simulateHalfInning(extraInn, true, tiebreaker);
    homeInnings.push(hr);
    extraInn += 1;
  }

  // 포스트시즌 15회까지 동점 시 서든데스 연장 진행 (무승부 방지 · 24회 한도 내 승부 미결정 시 최종 서든데스 승부치기 결판)
  while (isPostseason && awayRuns === homeRuns && extraInn <= 24) {
    const ar = simulateHalfInning(extraInn, false, true);
    awayInnings.push(ar);
    const hr = simulateHalfInning(extraInn, true, true);
    homeInnings.push(hr);
    extraInn += 1;
  }
  if (isPostseason && awayRuns === homeRuns) {
    // 24회 이후에도 극히 드물게 동점인 경우 홈 끝내기 1득점으로 반드시 승부 결정 (박스스코어 득점/실점 합계 일치 보존)
    homeRuns += 1;
    if (homeInnings.length > 0 && typeof homeInnings[homeInnings.length - 1] === 'number') {
      homeInnings[homeInnings.length - 1] = (homeInnings[homeInnings.length - 1] as number) + 1;
    } else {
      awayInnings.push(0);
      homeInnings.push(1);
    }
    isWalkOff = true;
    const homeLeadBat = home.batterOrder.length > 0 ? home.batterMap.get(home.batterOrder[0]) : undefined;
    if (homeLeadBat) {
      homeLeadBat.R = (homeLeadBat.R ?? 0) + 1;
    }
    const homePit = home.pitchers[home.pitchers.length - 1];
    const awayPit = away.pitchers[away.pitchers.length - 1];
    if (awayPit) {
      awayPit.line.R = (awayPit.line.R ?? 0) + 1;
      awayLosingPitcherId = awayPit.player.id;
    }
    if (homePit) {
      homeGoAheadPitcherId = homePit.player.id;
    }
  }

  // 승리/패전/세이브/홀드/QS/완투/완봉/노히트/퍼펙트 공식 기록 정산
  const finalizePitchingDecisions = (
    side: SideRuntime,
    won: boolean,
    lost: boolean,
    goAheadPitcherId: string | null,
    losingPitcherId: string | null,
    oppRuns: number,
    oppHits: number,
    oppHbp: number
  ) => {
    if (side.pitchers.length === 0) return;

    const starterRt = side.pitchers[0];
    const starter = starterRt.line;
    const isCompleteGame = side.pitchers.length === 1;

    if (starter.outs >= 18 && starter.ER <= 3) starter.QS = 1;
    if (starter.outs >= 21 && starter.ER <= 3) starter.QSP = 1;
    // 완투(CG)/완봉(SHO): 정규 8~9이닝 완투 또는 강우콜드게임 완투 인정 (5회 콜드는 KBO 공식규칙상 4이닝/12아웃 이상)
    // 완봉승(SHO)·노히트노런(NH)·퍼펙트게임(PG)은 승리 경기(won === true)에서만 인정 (0-0 무승부 제외)
    const minCompleteGameOuts = isCalledGame ? (calledGameInning === 5 ? 12 : 15) : 24;
    const minStarterWinOuts = isCalledGame && calledGameInning === 5 ? 12 : 15;
    if (isCompleteGame && starter.outs >= minCompleteGameOuts) {
      starter.CG = 1;
      if (won && oppRuns === 0 && (starter.outs >= 27 || (isCalledGame && starter.outs >= 15))) {
        starter.SHO = 1;
        if (starter.outs >= 27 && oppHits === 0) {
          starter.NH = 1;
          if (starter.BB === 0 && oppHbp === 0 && side.errors === 0) {
            starter.PG = 1;
          }
        }
      }
    }

    let winRt: ActivePitcherRuntime | undefined;
    let lossRt: ActivePitcherRuntime | undefined;

    if (won) {
      if (goAheadPitcherId) {
        const cand = side.pitchers.find((p) => p.player.id === goAheadPitcherId);
        if (cand && (cand.line.GS === 0 || cand.line.outs >= minStarterWinOuts)) {
          winRt = cand;
        }
      }
      if (!winRt) {
        if (starter.outs >= minStarterWinOuts) {
          winRt = starterRt;
        } else {
          // 선발 승리 요건 미만 시 가장 효과적인 불펜 투수에게 승리 부여
          winRt =
            side.pitchers
              .slice(1)
              .sort((a, b) => b.line.outs - b.line.ER * 3 - (a.line.outs - a.line.ER * 3))[0] ??
            starterRt;
        }
      }
      winRt.line.W = 1;

      const finalRt = side.pitchers[side.pitchers.length - 1];
      const qualifiesOfficialSave =
        finalRt.line.outs >= 9 ||
        (finalRt.wasSaveSituation &&
          finalRt.enteredScoreDiff > 0 &&
          (finalRt.enteredScoreDiff <= finalRt.enteredRunnersCount + 2
            ? finalRt.line.outs >= 1
            : finalRt.enteredScoreDiff <= 3 && finalRt.line.outs >= 3));
      if (
        finalRt !== winRt &&
        finalRt.line.GS === 0 &&
        !finalRt.blownSaveRecorded &&
        qualifiesOfficialSave
      ) {
        finalRt.line.SV = 1;
      }
    } else if (lost) {
      lossRt =
        (losingPitcherId
          ? side.pitchers.find((p) => p.player.id === losingPitcherId)
          : undefined) ??
        side.pitchers[side.pitchers.length - 1];
      lossRt.line.L = 1;
    }

    // 홀드(HLD): 팀 승패·무승부와 무관하게 세이브 상황에 등판해 1아웃 이상 잡고 리드를 지켜낸 중간계투에게 부여
    for (let i = 1; i < side.pitchers.length - 1; i++) {
      const midRt = side.pitchers[i];
      if (
        midRt !== winRt &&
        midRt !== lossRt &&
        midRt.wasSaveSituation &&
        !midRt.blownSaveRecorded &&
        midRt.line.outs >= 1
      ) {
        midRt.line.HLD = 1;
      }
    }
  };

  const awayBatters = away.batterOrder.map((id) => away.batterMap.get(id)!);
  const homeBatters = home.batterOrder.map((id) => home.batterMap.get(id)!);
  const awayHits = awayBatters.reduce((s, b) => s + b.H, 0);
  const homeHits = homeBatters.reduce((s, b) => s + b.H, 0);
  const awayHbp = awayBatters.reduce((s, b) => s + (b.HBP ?? 0), 0);
  const homeHbp = homeBatters.reduce((s, b) => s + (b.HBP ?? 0), 0);

  finalizePitchingDecisions(
    away,
    awayRuns > homeRuns,
    awayRuns < homeRuns,
    awayGoAheadPitcherId,
    awayLosingPitcherId,
    homeRuns,
    homeHits,
    homeHbp
  );
  finalizePitchingDecisions(
    home,
    homeRuns > awayRuns,
    homeRuns < awayRuns,
    homeGoAheadPitcherId,
    homeLosingPitcherId,
    awayRuns,
    awayHits,
    awayHbp
  );

  return {
    awayInnings,
    homeInnings,
    awayRuns,
    homeRuns,
    awayHits,
    homeHits,
    awayErrors: away.errors,
    homeErrors: home.errors,
    awayBatters,
    homeBatters,
    awayPitchers: away.pitchers.map((p) => p.line),
    homePitchers: home.pitchers.map((p) => p.line),
    awayInGameInjuredIds: away.inGameInjuredIds,
    homeInGameInjuredIds: home.inGameInjuredIds,
    substitutionNotes: [...away.substitutionNotes, ...home.substitutionNotes],
    isWalkOff,
    isCalledGame,
    calledGameInning,
    calledGameReason,
  };
}
