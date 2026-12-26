/**
 * KBO GM 2027 실시간 중계 · 감독 모드 엔진 (Live Broadcast & Manager Mode)
 *
 * - 시즌 시뮬레이터(gamePlayEngine)와 동일한 타석 확률 모델(선수 세부 능력치·좌우 스플릿·구장 파크팩터·
 *   수비 범위·포수 프레이밍·실시간 투구수 체력 저하)을 그대로 사용해 개인/팀 기록 분포를 유지합니다.
 * - 타석 결과를 먼저 확정한 뒤 볼카운트 흐름에 맞는 투구(구종·구속·코스)를 1구씩 생성해 문자중계로 보여줍니다.
 * - 사용자 구단은 감독 작전(강공·컨택·장타·히트앤런·희생번트·스퀴즈·기습번트·도루·고의사구·전진/병살 수비)과
 *   선수 교체(투수 교체·대타·대주자·대수비)를 직접 지시할 수 있고, 언제든 AI 감독에게 위임할 수 있습니다.
 * - 경기 종료 시 RealisticGameSimResult 형식으로 결과를 반환해 기존 시즌 기록 파이프라인에 그대로 반영됩니다.
 */
import { sacBuntSuccessRate } from './ootpRatingsEngine';
import {
  BoxscoreBatterLine,
  PitchTypeName,
  Player,
  Position,
  TeamId,
} from '../types/kbo';
import {
  ActivePitcherRuntime,
  BatterSkills,
  bringInReliever,
  computeTeamDefenseMetrics,
  createEmptyBatterLine,
  createEmptyPitcherLine,
  getBatterSkills,
  getPitcherSkills,
  initSideRuntime,
  isSaveSituation,
  maybeDefensiveSub,
  maybePinchHit,
  maybePinchRun,
  PitcherSkills,
  RealisticGameSimInput,
  RealisticGameSimResult,
  RunnerOnBase,
  shouldHookCurrentPitcher,
  SideRuntime,
  TeamDefenseMetrics,
} from './gamePlayEngine';
import { getPositionProficiency } from './positionEngine';
import { getPlayerSeasonBatterStats } from './stats';
import { FASTBALL_PITCHES, getDevelopmentPitchingEdge, PITCH_VELO_OFFSET } from './pitchDevelopmentEffects';
import { SeededRng } from './rng';
import { advanceOnForcedGroundOut, chooseForcedOutBase, type OutBase } from './groundballPlay';

function num(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

function clamp(v: number, lo: number, hi: number): number {
  if (!Number.isFinite(v)) return (lo + hi) * 0.5;
  return Math.max(lo, Math.min(hi, v));
}

// ───────────────────────────────────────────────────────────────────────────────
// Public types
// ───────────────────────────────────────────────────────────────────────────────

export type LiveHalf = 'top' | 'bottom';
export type LivePhase = 'PRE_PA' | 'IN_PA' | 'HALF_END' | 'FINAL';
export type LiveOffenseTactic =
  | 'normal'
  | 'contact'
  | 'power'
  | 'hit_and_run'
  | 'sac_bunt'
  | 'squeeze'
  | 'bunt_hit';
export type LiveDefenseAlignment = 'normal' | 'infield_in' | 'dp_depth';
export type LivePitchResult =
  | 'ball'
  | 'called_strike'
  | 'swinging_strike'
  | 'foul'
  | 'bunt_foul'
  | 'in_play'
  | 'hbp';

export interface LivePitch {
  id: number;
  /** 타석 내 투구 순번 (1부터) */
  paSeq: number;
  pitchType: PitchTypeName;
  velocityKmh: number;
  /** 중계 화면(중견수 카메라) 기준 좌우 좌표: |x| ≤ 1 이면 스트라이크 존 안 */
  x: number;
  /** 상하 좌표: |y| ≤ 1 이면 스트라이크 존 안 (+1 = 존 상단) */
  y: number;
  result: LivePitchResult;
  /** 투구 직후 볼카운트 */
  balls: number;
  strikes: number;
  label: string;
}

export type LiveBattedKind = 'ground' | 'line' | 'fly' | 'popup' | 'bunt';

export interface LiveBattedBall {
  kind: LiveBattedKind;
  /** -45(좌측 파울라인) ~ 0(중앙) ~ +45(우측 파울라인) */
  sprayDeg: number;
  distanceM: number;
  exitVeloKmh: number;
  launchDeg: number;
  fielderPos: string | null;
  outcome: 'out' | 'hit1' | 'hit2' | 'hit3' | 'hr' | 'error' | 'dp' | 'sf' | 'sac' | 'fc';
  /** 야수선택(fc)에서 선행 주자를 잡은 베이스 (4 = 홈) */
  outBase?: 2 | 3 | 4;
  /** 번트 타구가 떠서 잡힌 경우 (kind 는 popup) */
  isBunt?: boolean;
}

export type LiveLogTone =
  | 'pitch'
  | 'normal'
  | 'good'
  | 'bad'
  | 'score'
  | 'homerun'
  | 'system'
  | 'sub'
  | 'inning';

export interface LiveLogEntry {
  id: number;
  inning: number;
  half: LiveHalf;
  text: string;
  tone: LiveLogTone;
  battingTeam: TeamId;
  awayScore: number;
  homeScore: number;
}

export type LiveBannerKind =
  | 'homerun'
  | 'strikeout'
  | 'score'
  | 'double_play'
  | 'steal'
  | 'walkoff'
  | 'final'
  | 'pitching_change'
  | 'big_hit';

export interface LiveBanner {
  seq: number;
  kind: LiveBannerKind;
  title: string;
  subtitle?: string;
  teamId?: TeamId;
}

export interface LivePlayFlash {
  seq: number;
  battedBall: LiveBattedBall | null;
  scoredRunnerIds: string[];
  isHit: boolean;
  isOut: boolean;
}

/** 견제구 (표시용 마지막 기록) */
export interface LivePickoff {
  seq: number;
  /** 견제한 베이스 */
  base: 1 | 2;
  runnerId: string;
  result: 'safe' | 'out' | 'error';
}

/** 타석당 견제 상한 */
export const MAX_PICKOFFS_PER_PA = 3;

export interface LiveTacticAvailability {
  hitAndRun: boolean;
  sacBunt: boolean;
  squeeze: boolean;
  buntHit: boolean;
  steal2: boolean;
  steal3: boolean;
  /** 더블스틸 (1·2루: 2·3루 동시 도루 / 1·3루: 1루 주자 도루 + 3루 주자 홈 쇄도) */
  doubleSteal: boolean;
  infieldIn: boolean;
  dpDepth: boolean;
  intentionalWalk: boolean;
  /** 견제할 베이스 (수비 중 · 타석당 3회까지 · 불가면 null) */
  pickoff: 1 | 2 | null;
}

export interface LiveActionResult {
  ok: boolean;
  message: string;
}

export const LIVE_POSITION_LABEL: Record<string, string> = {
  P: '투수',
  SP: '투수',
  RP: '투수',
  CL: '투수',
  C: '포수',
  '1B': '1루수',
  '2B': '2루수',
  '3B': '3루수',
  SS: '유격수',
  LF: '좌익수',
  CF: '중견수',
  RF: '우익수',
  DH: '지명타자',
};

export const LIVE_TACTIC_LABEL: Record<LiveOffenseTactic, string> = {
  normal: '강공 (기본)',
  contact: '컨택 위주',
  power: '장타 노림',
  hit_and_run: '히트 앤 런',
  sac_bunt: '희생 번트',
  squeeze: '스퀴즈',
  bunt_hit: '기습 번트',
};

export const LIVE_ALIGNMENT_LABEL: Record<LiveDefenseAlignment, string> = {
  normal: '정상 수비',
  infield_in: '내야 전진 수비',
  dp_depth: '병살 수비',
};

// ───────────────────────────────────────────────────────────────────────────────
// Internal types
// ───────────────────────────────────────────────────────────────────────────────

type PaClass =
  | 'SO'
  | 'BB'
  | 'HBP'
  | 'HR'
  | 'HIT'
  | 'BIP_OUT'
  | 'SAC_BUNT'
  | 'SQUEEZE'
  | 'BUNT_HIT';

interface PaPlan {
  cls: PaClass;
  slotIdx: number;
  batter: Player;
  batterLine: BoxscoreBatterLine;
  pitcherRt: ActivePitcherRuntime;
  bSkill: BatterSkills;
  pSkill: PitcherSkills;
  def: TeamDefenseMetrics;
  gbShare: number;
  doubleShareMult: number;
  runsAreEarnedNow: boolean;
  tactic: LiveOffenseTactic;
  alignment: LiveDefenseAlignment;
  hitAndRunActive: boolean;
  batterIsLefty: boolean;
  terminalPitch: LivePitch | null;
}

type CountToken = 'B' | 'S' | 'F2';

const FASTBALL_TYPES = FASTBALL_PITCHES;
const VELO_OFFSET = PITCH_VELO_OFFSET;

function weightedPick<T>(rng: SeededRng, items: readonly T[], weights: readonly number[]): T {
  const total = weights.reduce((s, w) => s + Math.max(0, w), 0);
  if (total <= 0) return items[0];
  let r = rng.next() * total;
  for (let i = 0; i < items.length; i++) {
    r -= Math.max(0, weights[i]);
    if (r <= 0) return items[i];
  }
  return items[items.length - 1];
}

function geometricCount(rng: SeededRng, pContinue: number, cap: number): number {
  let k = 0;
  while (k < cap && rng.next() < pContinue) k += 1;
  return k;
}

function ordinalPitch(seq: number): string {
  return seq === 1 ? '초구' : `${seq}구`;
}

function josa(name: string, withBatchim: string, withoutBatchim: string): string {
  const last = name.charCodeAt(name.length - 1);
  if (last < 0xac00 || last > 0xd7a3) return `${name}${withoutBatchim}`;
  return (last - 0xac00) % 28 === 0 ? `${name}${withoutBatchim}` : `${name}${withBatchim}`;
}

function inningLabel(inning: number, half: LiveHalf): string {
  return `${inning}회${half === 'top' ? '초' : '말'}`;
}

// ───────────────────────────────────────────────────────────────────────────────
// Live game engine
// ───────────────────────────────────────────────────────────────────────────────

export class LiveBaseballGame {
  readonly input: RealisticGameSimInput;
  readonly userTeam: TeamId;
  readonly awayTeam: TeamId;
  readonly homeTeam: TeamId;
  readonly away: SideRuntime;
  readonly home: SideRuntime;
  readonly teamNames: Record<string, string>;

  inning = 1;
  half: LiveHalf = 'top';
  outs = 0;
  base1: RunnerOnBase | null = null;
  base2: RunnerOnBase | null = null;
  base3: RunnerOnBase | null = null;
  awayRuns = 0;
  homeRuns = 0;
  awayInnings: number[] = [];
  homeInnings: (number | null)[] = [];
  inningRuns = 0;
  phase: LivePhase = 'PRE_PA';
  balls = 0;
  strikes = 0;
  currentPitches: LivePitch[] = [];
  /** 직전 완료 타석의 투구 기록 (다음 타석 시작 전까지 화면 표시용) */
  lastPaPitches: LivePitch[] = [];
  lastRevealedPitch: LivePitch | null = null;
  log: LiveLogEntry[] = [];
  banner: LiveBanner | null = null;
  lastPlay: LivePlayFlash | null = null;
  lastPickoff: LivePickoff | null = null;
  /** 이번 타석의 견제 횟수 (도루 시도·성공률을 조금 낮춤) */
  pickoffsThisPa = 0;
  /** 사용자 구단 수비 위치 자동 정비 알림 (UI 요약 표시용) */
  defenseChangeNotice: { seq: number; text: string } | null = null;
  offenseTactic: LiveOffenseTactic = 'normal';
  defenseAlignment: LiveDefenseAlignment = 'normal';
  autoManageUser = false;
  greenLight = true;
  isWalkOff = false;
  version = 0;

  private rng: SeededRng;
  private pendingPitches: LivePitch[] = [];
  private pa: PaPlan | null = null;
  private inningHits = 0;
  private errorOccurredThisInning = false;
  private virtualOutsWithoutError = 0;
  private finalizedResult: RealisticGameSimResult | null = null;
  private prevLeadSide: 'AWAY' | 'HOME' | 'TIE' = 'TIE';
  private awayGoAheadPitcherId: string | null = null;
  private homeGoAheadPitcherId: string | null = null;
  private awayLosingPitcherId: string | null = null;
  private homeLosingPitcherId: string | null = null;
  private pitchIdSeq = 0;
  private logIdSeq = 0;
  private bannerSeq = 0;
  private playSeq = 0;
  private scoredThisPa: string[] = [];
  private readonly playerIndex = new Map<string, Player>();
  private readonly repertoireCache = new Map<string, { name: PitchTypeName; weight: number }[]>();

  // 환경 계수 (시즌 시뮬레이터와 동일)
  private readonly pfRuns: number;
  private readonly pfHits: number;
  private readonly pfDoubles: number;
  private readonly pfTriples: number;
  private readonly pfHrLhb: number;
  private readonly pfHrRhb: number;
  private readonly safeEnv: number;
  private readonly safeHrMult: number;
  private readonly weatherCtrlDelta: number;
  private readonly awayPitchDayNoise: number;
  private readonly homePitchDayNoise: number;
  private readonly awayBatDayNoise: number;
  private readonly homeBatDayNoise: number;
  private readonly maxInnings: number;

  constructor(input: RealisticGameSimInput, userTeam: TeamId, seed: number, teamNames?: Record<string, string>) {
    this.input = input;
    this.userTeam = userTeam;
    this.awayTeam = input.awayTeam;
    this.homeTeam = input.homeTeam;
    this.teamNames = teamNames ?? { [input.awayTeam]: input.awayTeam, [input.homeTeam]: input.homeTeam };
    this.rng = new SeededRng(((seed >>> 0) ^ 0x5bd1e995) >>> 0);
    this.away = initSideRuntime(input.awayTeam, input.awayBatPlan, input.awayPitchPlan);
    this.home = initSideRuntime(input.homeTeam, input.homeBatPlan, input.homePitchPlan);

    for (const plan of [input.awayBatPlan, input.homeBatPlan]) {
      for (const s of plan.starters) this.playerIndex.set(s.player.id, s.player);
      for (const b of [...plan.bench, ...(plan.manualBench ?? [])]) this.playerIndex.set(b.id, b);
    }
    for (const plan of [input.awayPitchPlan, input.homePitchPlan]) {
      this.playerIndex.set(plan.starter.id, plan.starter);
      for (const r of plan.relievers) this.playerIndex.set(r.id, r);
    }

    const { parkFactor, stadiumParkFactors, weather, envRunMult, envHrMult = 1.0, ruleMods } = input;
    const safePark = clamp(num(parkFactor, 1.0), 0.86, 1.16);
    this.pfRuns = clamp(num(stadiumParkFactors?.runs, safePark * 100) / 100, 0.88, 1.14);
    this.pfHits = clamp(num(stadiumParkFactors?.hits, 100) / 100, 0.9, 1.12);
    this.pfDoubles = clamp(num(stadiumParkFactors?.doubles, 100) / 100, 0.88, 1.14);
    this.pfTriples = clamp(num(stadiumParkFactors?.triples, 100) / 100, 0.85, 1.18);
    this.pfHrLhb = clamp(num(stadiumParkFactors?.hrLhb, stadiumParkFactors?.hr ?? safePark * 100) / 100, 0.86, 1.16);
    this.pfHrRhb = clamp(num(stadiumParkFactors?.hrRhb, stadiumParkFactors?.hr ?? safePark * 100) / 100, 0.86, 1.16);
    this.safeEnv = clamp(num(envRunMult, 1.0) * num(ruleMods.runEnvMultiplier, 1.0), 0.94, 1.09);
    this.safeHrMult = clamp(num(weather?.hrMult, 1.0) * num(envHrMult, 1.0), 0.85, 1.32);
    this.weatherCtrlDelta = clamp(num(weather?.pitchControlDelta, 0), -4, 4);

    const sampleGameDayNoise = (stdScale: number, maxAbs: number): number => {
      const z = (this.rng.next() + this.rng.next() + this.rng.next() - 1.5) * 2;
      return clamp(z * stdScale, -maxAbs, maxAbs);
    };
    this.awayPitchDayNoise = sampleGameDayNoise(6.6, 15.0);
    this.homePitchDayNoise = sampleGameDayNoise(6.6, 15.0);
    this.awayBatDayNoise = sampleGameDayNoise(5.2, 11.5);
    this.homeBatDayNoise = sampleGameDayNoise(5.2, 11.5);
    this.maxInnings = input.isPostseason ? 15 : clamp(num(ruleMods.extraInningCap, 11), 11, 15);

    this.pushLog(
      `${this.teamName(this.awayTeam)} vs ${this.teamName(this.homeTeam)} — 경기 시작합니다! 선발 ${this.away.starter.name} vs ${this.home.starter.name}`,
      'system'
    );
    this.startHalf();
    this.prepareNextPa();
  }

  // ─────────────────────────────── Getters ───────────────────────────────

  get isHomeBatting(): boolean {
    return this.half === 'bottom';
  }

  get battingSide(): SideRuntime {
    return this.isHomeBatting ? this.home : this.away;
  }

  get fieldingSide(): SideRuntime {
    return this.isHomeBatting ? this.away : this.home;
  }

  get userSide(): SideRuntime {
    return this.userTeam === this.awayTeam ? this.away : this.home;
  }

  get userIsBatting(): boolean {
    return this.battingSide.teamId === this.userTeam;
  }

  get isFinal(): boolean {
    return this.phase === 'FINAL';
  }

  get currentSlotIdx(): number {
    const bs = this.battingSide;
    return bs.activeLineup.length > 0 ? bs.nextSlotIdx % bs.activeLineup.length : 0;
  }

  get currentBatterSlot(): { player: Player; pos: Position; slotIndex: number } | null {
    if (this.pa) return this.battingSide.activeLineup[this.pa.slotIdx] ?? null;
    return this.battingSide.activeLineup[this.currentSlotIdx] ?? null;
  }

  get onDeckSlot(): { player: Player; pos: Position; slotIndex: number } | null {
    const bs = this.battingSide;
    if (bs.activeLineup.length === 0) return null;
    const base = this.pa ? this.pa.slotIdx : this.currentSlotIdx;
    return bs.activeLineup[(base + 1) % bs.activeLineup.length] ?? null;
  }

  get currentPitcher(): ActivePitcherRuntime {
    return this.fieldingSide.currentPitcher;
  }

  get awayHits(): number {
    let h = 0;
    for (const line of this.away.batterMap.values()) h += line.H;
    return h;
  }

  get homeHits(): number {
    let h = 0;
    for (const line of this.home.batterMap.values()) h += line.H;
    return h;
  }

  teamName(teamId: TeamId): string {
    return this.teamNames[teamId] ?? teamId;
  }

  lookupPlayer(id: string): Player | undefined {
    return this.playerIndex.get(id);
  }

  runnersCount(): number {
    return (this.base1 ? 1 : 0) + (this.base2 ? 1 : 0) + (this.base3 ? 1 : 0);
  }

  getBatterLine(side: SideRuntime, playerId: string): BoxscoreBatterLine | undefined {
    return side.batterMap.get(playerId);
  }

  getAvailableBench(side: SideRuntime = this.userSide): Player[] {
    // 투수 등록 투타겸업 선수: 아직 타석·마운드에 나서지 않았을 때만 교체 가능
    const twoWay = (side.manualBench ?? []).filter((b) => !side.batterMap.has(b.id) && !side.usedPitcherIds.has(b.id));
    return [...side.benchPool, ...twoWay].filter((b) => !side.removedIds.has(b.id) && !b.injury);
  }

  getBullpen(side: SideRuntime = this.userSide): { player: Player; used: boolean }[] {
    return side.relieversPool.map((r) => ({ player: r, used: side.usedPitcherIds.has(r.id) || side.removedIds.has(r.id) }));
  }

  /** 현재 이닝까지 반영된 라인스코어 (진행 중 이닝 포함) */
  getLinescore(): { away: (number | null)[]; home: (number | null)[] } {
    const away: (number | null)[] = [...this.awayInnings];
    const home: (number | null)[] = [...this.homeInnings];
    if (this.phase !== 'FINAL' && this.phase !== 'HALF_END') {
      if (this.half === 'top' && away.length < this.inning) away.push(this.inningRuns);
      if (this.half === 'bottom' && home.length < this.inning) home.push(this.inningRuns);
    }
    return { away, home };
  }

  getTacticAvailability(): LiveTacticAvailability {
    const canAct = this.phase === 'PRE_PA';
    const userBat = canAct && this.userIsBatting;
    const userDef = canAct && !this.userIsBatting;
    return {
      hitAndRun: userBat && Boolean(this.base1) && !this.base2,
      sacBunt: userBat && (Boolean(this.base1) || Boolean(this.base2)) && !this.base3 && this.outs < 2,
      squeeze: userBat && Boolean(this.base3) && this.outs < 2,
      buntHit: userBat,
      steal2: userBat && Boolean(this.base1) && !this.base2,
      steal3: userBat && Boolean(this.base2) && !this.base3,
      doubleSteal:
        userBat &&
        this.outs < 2 &&
        Boolean(this.base1) &&
        ((Boolean(this.base2) && !this.base3) || (Boolean(this.base3) && !this.base2)),
      infieldIn: userDef && Boolean(this.base3) && this.outs < 2,
      dpDepth: userDef && Boolean(this.base1) && this.outs < 2,
      intentionalWalk: userDef,
      pickoff:
        !this.userIsBatting && (canAct || this.phase === 'IN_PA') && this.pickoffsThisPa < MAX_PICKOFFS_PER_PA
          ? this.pickoffTarget()
          : null,
    };
  }

  /** 사용자 구단 관점의 승부처(자동 일시정지 · 승부처까지 진행) 판단 */
  getKeyMoment(): { key: string; reason: string } | null {
    if (this.phase !== 'PRE_PA') return null;
    const userBat = this.userIsBatting;
    const own = this.userTeam === this.awayTeam ? this.awayRuns : this.homeRuns;
    const opp = this.userTeam === this.awayTeam ? this.homeRuns : this.awayRuns;
    const diff = own - opp;
    const key = `${this.inning}-${this.half}-${this.outs}-${this.currentSlotIdx}-${this.runnersCount()}-${this.awayRuns}-${this.homeRuns}`;
    if (!userBat) {
      const def = this.fieldingSide;
      const avail = def.relieversPool.filter((r) => !def.usedPitcherIds.has(r.id));
      if (
        avail.length > 0 &&
        shouldHookCurrentPitcher(
          def.currentPitcher,
          this.inning,
          this.outs === 0 && this.runnersCount() === 0,
          own,
          opp,
          true,
          avail.some((r) => r.pitchRole === '마무리'),
          this.input.isPostseason
        )
      ) {
        return {
          key: `hook-${def.currentPitcher.player.id}-${key}`,
          reason: `투수 교체 타이밍 — ${def.currentPitcher.player.name} 투구수 ${def.currentPitcher.line.PC}구`,
        };
      }
    }
    if (this.inning >= 7 && Math.abs(diff) <= 2 && (this.base2 || this.base3)) {
      return { key, reason: userBat ? '후반 접전 득점권 찬스' : '후반 접전 득점권 위기' };
    }
    if (this.inning >= 9 && userBat && diff < 0 && diff >= -3) {
      return { key, reason: '마지막 공격 — 동점·역전 찬스' };
    }
    if (this.inning >= 9 && !userBat && diff > 0 && diff <= 3 && this.outs === 0 && this.runnersCount() === 0) {
      return { key, reason: '세이브 상황 — 마무리 투입 검토' };
    }
    return null;
  }

  // ─────────────────────────────── Flow ───────────────────────────────

  /** 다음 1단계 진행 (투구 1개 / 타석 시작 / 공수교대) */
  advance(): void {
    if (this.phase === 'FINAL') return;
    if (this.phase === 'HALF_END') {
      this.beginNextHalf();
    } else if (this.phase === 'PRE_PA') {
      this.banner = null;
      if (!this.tryAutoPickoff()) this.beginPlateAppearance();
    } else if (this.phase === 'IN_PA') {
      this.banner = null;
      if (!this.tryAutoPickoff()) this.revealNextPitch();
    }
    this.version += 1;
  }

  /** 현재 타석이 끝날 때까지 진행 */
  advanceToEndOfPa(): void {
    let guard = 0;
    const fromPrePa = this.phase === 'PRE_PA';
    let pickoffSeq = this.lastPickoff?.seq ?? 0;
    if (this.phase === 'PRE_PA' || this.phase === 'HALF_END') this.advance();
    // 타석 전에 견제가 나온 경우에는 타석이 아직 시작되지 않았으므로 이어서 진행
    while (fromPrePa && this.phase === 'PRE_PA' && (this.lastPickoff?.seq ?? 0) !== pickoffSeq) {
      pickoffSeq = this.lastPickoff?.seq ?? 0;
      this.advance();
    }
    while (this.phase === 'IN_PA' && guard < 40) {
      this.advance();
      guard += 1;
    }
  }

  /** 현재 하프이닝이 끝날 때까지 진행 */
  advanceToEndOfHalf(): void {
    let guard = 0;
    if (this.phase === 'HALF_END') this.advance();
    while (this.phase !== 'HALF_END' && this.phase !== 'FINAL' && guard < 2000) {
      this.advance();
      guard += 1;
    }
  }

  /** 다음 승부처(사용자 구단 관점)까지 진행 */
  advanceToKeyMoment(): string | null {
    const startKey = this.getKeyMoment()?.key ?? null;
    let guard = 0;
    this.advance();
    while (this.phase !== 'FINAL' && guard < 6000) {
      const km = this.getKeyMoment();
      if (km && km.key !== startKey) return km.reason;
      this.advance();
      guard += 1;
    }
    return null;
  }

  /** 남은 경기를 AI 감독 위임으로 끝까지 진행 */
  runToEnd(): void {
    this.autoManageUser = true;
    let guard = 0;
    while (this.phase !== 'FINAL' && guard < 60000) {
      this.advance();
      guard += 1;
    }
  }

  private beginNextHalf(): void {
    this.lastPlay = null;
    this.banner = null;
    if (this.half === 'top') {
      this.half = 'bottom';
    } else {
      this.half = 'top';
      this.inning += 1;
    }
    this.startHalf();
    this.prepareNextPa();
  }

  private isTiebreakerInning(): boolean {
    if (this.inning < 10) return false;
    if (!this.input.isPostseason) return Boolean(this.input.ruleMods.hasTiebreaker);
    return this.inning > 15;
  }

  private startHalf(): void {
    const batSide = this.battingSide;
    const defSide = this.fieldingSide;
    const defScore = this.isHomeBatting ? this.awayRuns : this.homeRuns;
    const batScore = this.isHomeBatting ? this.homeRuns : this.awayRuns;
    defSide.currentPitcher.runsInCurrentInning = 0;

    this.outs = 0;
    this.base1 = null;
    this.base2 = null;
    this.base3 = null;
    this.inningRuns = 0;
    this.inningHits = 0;
    this.errorOccurredThisInning = false;
    this.virtualOutsWithoutError = 0;
    this.balls = 0;
    this.strikes = 0;
    if (this.currentPitches.length > 0) this.lastPaPitches = this.currentPitches;
    this.currentPitches = [];
    this.offenseTactic = 'normal';
    this.defenseAlignment = 'normal';
    this.pa = null;

    this.pushLog(
      `━━ ${inningLabel(this.inning, this.half)} ${this.teamName(batSide.teamId)} 공격 ━━`,
      'inning'
    );

    // 대타·대주자 투입 후 수비 위치 자동 정비 (주 포지션 불일치·포수 공백 해소)
    this.realignDefense(defSide);

    const aiControlsDefense = defSide.teamId !== this.userTeam || this.autoManageUser;
    if (this.inning >= 2 && aiControlsDefense) {
      const before = defSide.substitutionNotes.length;
      maybeDefensiveSub(defSide, this.inning, defScore, batScore, this.rng);
      this.flushSubstitutionNotes(defSide, before);
      const avail = defSide.relieversPool.filter((r) => !defSide.usedPitcherIds.has(r.id));
      const hasCloser = avail.some(
        (r) => r.pitchRole === '마무리' || (!r.pitchRole && r.position === 'CL')
      );
      if (
        shouldHookCurrentPitcher(
          defSide.currentPitcher,
          this.inning,
          true,
          defScore,
          batScore,
          avail.length > 0,
          hasCloser,
          this.input.isPostseason
        )
      ) {
        const oldPitcher = defSide.currentPitcher;
        if (bringInReliever(defSide, this.inning, defScore, batScore, 0)) {
          this.logPitchingChange(defSide, oldPitcher, false);
        }
      }
    }

    if (this.isTiebreakerInning() && batSide.activeLineup.length > 0) {
      const lineupLen = batSide.activeLineup.length;
      const prev1 = batSide.activeLineup[(batSide.nextSlotIdx + lineupLen - 1) % lineupLen]?.player;
      const prev2 =
        lineupLen > 1 ? batSide.activeLineup[(batSide.nextSlotIdx + lineupLen - 2) % lineupLen]?.player : undefined;
      if (prev2) this.base2 = this.makeRunner(prev2, defSide.currentPitcher.player.id, false);
      if (prev1) this.base1 = this.makeRunner(prev1, defSide.currentPitcher.player.id, false);
      this.pushLog(`연장 승부치기 — 무사 1·2루에서 시작합니다 (2루 ${prev2?.name ?? '-'}, 1루 ${prev1?.name ?? '-'})`, 'system');
    }
  }

  private prepareNextPa(): void {
    if (this.phase === 'FINAL') return;
    this.phase = 'PRE_PA';
    this.pa = null;
    this.pickoffsThisPa = 0;
    this.balls = 0;
    this.strikes = 0;
    if (this.currentPitches.length > 0) this.lastPaPitches = this.currentPitches;
    this.currentPitches = [];
    this.offenseTactic = 'normal';
    const batSide = this.battingSide;
    const defSide = this.fieldingSide;
    this.syncPitcherBattingSlot(this.home);
    this.syncPitcherBattingSlot(this.away);
    if (batSide.activeLineup.length === 0) return;
    const defScore = this.isHomeBatting ? this.awayRuns : this.homeRuns;
    const batScore = this.isHomeBatting ? this.homeRuns : this.awayRuns;
    const userDef = defSide.teamId === this.userTeam;
    const userBat = !userDef;

    // 1) 이닝 도중 투수 교체 (AI 구단 / 위임 시 사용자 구단)
    const avail = defSide.relieversPool.filter((r) => !defSide.usedPitcherIds.has(r.id));
    if (!userDef || this.autoManageUser) {
      const hasCloser = avail.some((r) => r.pitchRole === '마무리' || (!r.pitchRole && r.position === 'CL'));
      if (
        shouldHookCurrentPitcher(
          defSide.currentPitcher,
          this.inning,
          false,
          defScore,
          batScore,
          avail.length > 0,
          hasCloser,
          this.input.isPostseason
        )
      ) {
        const oldPitcher = defSide.currentPitcher;
        if (bringInReliever(defSide, this.inning, defScore, batScore, this.runnersCount())) {
          this.logPitchingChange(defSide, oldPitcher, false);
        }
      }
    } else if (avail.length > 0) {
      // 수동 감독 모드에서도 선수 보호를 위한 투구수 한계 강제 교체 (선발 125구 / 불펜 45구)
      const cur = defSide.currentPitcher;
      const limit = cur.line.GS === 1 ? 125 : 45;
      if (cur.line.PC >= limit) {
        if (bringInReliever(defSide, this.inning, defScore, batScore, this.runnersCount())) {
          this.logPitchingChange(defSide, cur, true);
        }
      }
    }

    // 2) 승부처 대타 (AI 구단 / 위임 시 사용자 구단)
    if (!userBat || this.autoManageUser) {
      const before = batSide.substitutionNotes.length;
      maybePinchHit(batSide, this.currentSlotIdx, this.inning, batScore, defScore, this.runnersCount(), this.rng, defSide.currentPitcher.player);
      this.flushSubstitutionNotes(batSide, before);
      // 3) 후반 대주자
      if (this.inning >= 7 && (this.base2 || this.base1)) {
        const beforeRun = batSide.substitutionNotes.length;
        if (this.base2) {
          this.base2 = maybePinchRun(batSide, this.base2, 2, this.inning, batScore, defScore, this.rng);
        }
        if (this.base1) {
          this.base1 = maybePinchRun(batSide, this.base1, 1, this.inning, batScore, defScore, this.rng);
        }
        this.flushSubstitutionNotes(batSide, beforeRun);
      }
    }
  }

  private beginPlateAppearance(): void {
    const batSide = this.battingSide;
    const defSide = this.fieldingSide;
    if (batSide.activeLineup.length === 0) {
      this.endHalf();
      return;
    }
    const def = computeTeamDefenseMetrics(defSide);
    const userBat = batSide.teamId === this.userTeam;
    const tactic = userBat ? this.offenseTactic : 'normal';

    // 도루 (AI 구단 / 위임 / 그린라이트) — 번트·히트앤런 작전 시에는 시도하지 않음
    const allowAutoSteal = !userBat || this.autoManageUser || this.greenLight;
    if (allowAutoSteal && (tactic === 'normal' || tactic === 'contact' || tactic === 'power')) {
      this.tryAutoSteal(def);
      if (this.outs >= 3) {
        this.endHalf();
        return;
      }
    }

    // 폭투 / 포일
    if (this.tryWildPitch(def)) return;

    this.startPaPlan(def, tactic);
    this.revealNextPitch();
  }

  private startPaPlan(def: TeamDefenseMetrics, tacticIn: LiveOffenseTactic): void {
    const batSide = this.battingSide;
    const defSide = this.fieldingSide;
    const isHomeBatting = this.isHomeBatting;
    const batCoach = isHomeBatting ? this.input.homeCoachEdge : this.input.awayCoachEdge;
    const defCoach = isHomeBatting ? this.input.awayCoachEdge : this.input.homeCoachEdge;
    const slotIdx = this.currentSlotIdx;
    const batterSlot = batSide.activeLineup[slotIdx];
    const batter = batterSlot.player;
    const batterLine = batSide.batterMap.get(batter.id)!;
    const pitcherRt = defSide.currentPitcher;
    const pitcher = pitcherRt.player;
    const pitcherLine = pitcherRt.line;
    const userBat = batSide.teamId === this.userTeam;
    const userDef = !userBat;

    batSide.nextSlotIdx = (batSide.nextSlotIdx + 1) % batSide.activeLineup.length;
    const batPerfDelta = this.input.getPerfDelta(batter, defSide.teamId, isHomeBatting, pitcher);
    const pitPerfDelta = this.input.getPerfDelta(pitcher, batSide.teamId, !isHomeBatting);
    const batDayShift = isHomeBatting ? this.homeBatDayNoise : this.awayBatDayNoise;
    const pitDayShift =
      (isHomeBatting ? this.awayPitchDayNoise : this.homePitchDayNoise) * (pitcherLine.GS === 1 ? 1.0 : 0.48);
    const homeFieldEdge = isHomeBatting ? 0.65 : 0;
    const bSkill = getBatterSkills(batter, batPerfDelta, batCoach.battingEdge + homeFieldEdge, batDayShift);
    const pSkill = getPitcherSkills(
      pitcher,
      pitPerfDelta,
      defCoach.pitchingEdge + this.weatherCtrlDelta * 0.4,
      pitcherLine.PC,
      pitcherLine.GS === 1,
      pitDayShift
    );

    const batVsPitchSplit = pSkill.throwsLeft ? bSkill.vsLHP : bSkill.vsRHP;
    const batterFacesAsLefty = bSkill.batsHand === '양타' ? !pSkill.throwsLeft : bSkill.batsHand === '좌타';
    const pitVsBatSplit = batterFacesAsLefty ? pSkill.vsLHB : pSkill.vsRHB;
    const splitEdge = clamp((batVsPitchSplit - pitVsBatSplit) * 0.14, -4.5, 4.5);
    const framingDelta = (def.catcherFraming - 64) * 0.00024;

    let pSO = clamp(0.187 + (pSkill.stuff - bSkill.avoidK - splitEdge * 0.45) * 0.0026 + framingDelta, 0.046, 0.415);
    let pBB = clamp(
      (0.091 + (bSkill.eye - pSkill.control) * 0.002 - framingDelta * 0.8) * (0.94 + this.safeEnv * 0.06),
      0.024,
      0.224
    );
    const pHBP = clamp(0.012 + (68 - pSkill.control) * 0.00022, 0.005, 0.022);
    const hrEdge = bSkill.hrPower - pSkill.hrPrevent + splitEdge * 0.3;
    const batterPowerScale = Math.pow(clamp((bSkill.hrPower - 45) / 34, 0.1, 2.08), 2.2);
    const pitcherHrSuppress = clamp(1 - (pSkill.hrPrevent - 72) * 0.011, 0.74, 1.52);
    const batterHrParkMult = batterFacesAsLefty ? this.pfHrLhb : this.pfHrRhb;
    let pHR = clamp(
      0.0186 *
        batterPowerScale *
        pitcherHrSuppress *
        clamp(1 + hrEdge * 0.0075, 0.72, 1.58) *
        batterHrParkMult *
        this.safeHrMult *
        this.safeEnv,
      0.001,
      0.118
    );
    const gbShare = clamp(pSkill.groundballRate / 100, 0.3, 0.7);
    const weightedRangeDef = def.infieldRange * gbShare + def.outfieldRange * (1 - gbShare);
    let babip = clamp(
      (0.317 +
        (bSkill.babip - pSkill.hitPrevent + splitEdge * 0.48) * 0.0021 -
        (weightedRangeDef - 64) * 0.00114) *
        (0.95 + (this.pfHits * 0.65 + this.pfRuns * 0.35) * 0.05) *
        (0.94 + this.safeEnv * 0.06),
      0.205,
      0.415
    );

    // 감독 작전 보정 (기본 '강공'은 시즌 시뮬레이션과 100% 동일한 확률 분포)
    let tactic: LiveOffenseTactic = tacticIn;
    const hitAndRunActive = tactic === 'hit_and_run' && Boolean(this.base1);
    if (tactic === 'hit_and_run' && !hitAndRunActive) tactic = 'normal';
    let doubleShareMult = 1;
    if (tactic === 'contact') {
      pSO *= 0.8;
      pHR *= 0.74;
      babip = clamp(babip + 0.007, 0.205, 0.43);
      doubleShareMult = 0.9;
    } else if (tactic === 'power') {
      pSO *= 1.17;
      pHR *= 1.3;
      pBB *= 1.04;
      babip = clamp(babip - 0.008, 0.19, 0.415);
      doubleShareMult = 1.08;
    } else if (hitAndRunActive) {
      pSO *= 0.84;
      pHR *= 0.78;
      pBB *= 0.85;
      babip = clamp(babip + 0.012, 0.205, 0.43);
    }
    const alignment: LiveDefenseAlignment = userDef ? this.defenseAlignment : 'normal';
    if (alignment === 'infield_in') babip = clamp(babip + 0.03 * gbShare, 0.205, 0.45);
    else if (alignment === 'dp_depth') babip = clamp(babip + 0.006, 0.205, 0.43);

    const nonBipTotal = pSO + pBB + pHBP + pHR;
    const bipProb = Math.max(0.25, 1 - nonBipTotal);
    const pHitBip = bipProb * babip;

    batterLine.PA += 1;
    const runsAreEarnedNow = !(this.errorOccurredThisInning && this.virtualOutsWithoutError >= 3);
    if (!runsAreEarnedNow) {
      if (this.base1) this.base1.isEarned = false;
      if (this.base2) this.base2.isEarned = false;
      if (this.base3) this.base3.isEarned = false;
    }

    const scoreDiffBat = (isHomeBatting ? this.homeRuns : this.awayRuns) - (isHomeBatting ? this.awayRuns : this.homeRuns);
    const aiControlsOffense = !userBat || this.autoManageUser;
    let cls: PaClass | null = null;

    if (userBat && !this.autoManageUser) {
      if (tactic === 'sac_bunt' && (this.base1 || this.base2) && !this.base3 && this.outs < 2) cls = 'SAC_BUNT';
      else if (tactic === 'squeeze' && this.base3 && this.outs < 2) cls = 'SQUEEZE';
      else if (tactic === 'bunt_hit') cls = 'BUNT_HIT';
    }
    if (!cls && aiControlsOffense) {
      if (
        this.inning >= 7 &&
        Math.abs(scoreDiffBat) <= 2 &&
        this.outs === 0 &&
        this.base1 &&
        !this.base3 &&
        bSkill.sacBunt >= 62 &&
        bSkill.hrPower <= 68 &&
        this.rng.next() < clamp((bSkill.sacBunt - 52) * 0.0085, 0.04, 0.28)
      ) {
        cls = 'SAC_BUNT';
      }
    }
    if (!cls && (aiControlsOffense || tactic === 'normal')) {
      if (
        !this.base2 &&
        !this.base3 &&
        bSkill.buntForHit >= 68 &&
        bSkill.speed >= 68 &&
        this.rng.next() < clamp((bSkill.buntForHit - 64) * 0.0014, 0.005, 0.032)
      ) {
        cls = 'BUNT_HIT';
      }
    }
    if (!cls) {
      const roll = this.rng.next();
      if (roll < pSO) cls = 'SO';
      else if (roll < pSO + pBB + pHBP) cls = roll >= pSO + pBB ? 'HBP' : 'BB';
      else if (roll < pSO + pBB + pHBP + pHR) cls = 'HR';
      else if (roll < nonBipTotal + pHitBip) cls = 'HIT';
      else cls = 'BIP_OUT';
    }

    this.pa = {
      cls,
      slotIdx,
      batter,
      batterLine,
      pitcherRt,
      bSkill,
      pSkill,
      def,
      gbShare,
      doubleShareMult,
      runsAreEarnedNow,
      tactic,
      alignment,
      hitAndRunActive,
      batterIsLefty: batterFacesAsLefty,
      terminalPitch: null,
    };
    this.phase = 'IN_PA';
    this.balls = 0;
    this.strikes = 0;
    this.currentPitches = [];
    this.scoredThisPa = [];
    this.pendingPitches = this.generatePitchSequence(this.pa, pitcher);

    const posLabel = LIVE_POSITION_LABEL[batterSlot.pos] ?? batterSlot.pos;
    const tacticNote =
      tactic !== 'normal' ? ` · 작전: ${LIVE_TACTIC_LABEL[tactic]}` : '';
    const alignNote = alignment !== 'normal' ? ` · 수비: ${LIVE_ALIGNMENT_LABEL[alignment]}` : '';
    this.pushLog(
      `${slotIdx + 1}번 타자 ${posLabel} ${batter.name} 타석${this.situationSuffix()}${tacticNote}${alignNote}`,
      'normal'
    );
  }

  private revealNextPitch(): void {
    if (!this.pa) return;
    const pitch = this.pendingPitches.shift();
    if (pitch) {
      this.currentPitches.push(pitch);
      this.lastRevealedPitch = pitch;
      this.balls = Math.min(3, pitch.balls);
      this.strikes = Math.min(2, pitch.strikes);
      this.pa.pitcherRt.line.PC += 1;
      if (this.pendingPitches.length > 0) {
        this.pushLog(this.describePitch(pitch), 'pitch');
      } else {
        this.pa.terminalPitch = pitch;
      }
    }
    if (this.pendingPitches.length === 0) {
      this.applyPaOutcome();
    }
  }

  private finishPa(): void {
    this.pa = null;
    if (this.phase === 'FINAL') return;
    if (this.outs >= 3) {
      this.endHalf();
      return;
    }
    this.prepareNextPa();
  }

  private endHalf(): void {
    if (this.half === 'top') this.awayInnings.push(this.inningRuns);
    else this.homeInnings.push(this.inningRuns);
    const batTeam = this.battingSide.teamId;
    this.pushLog(
      `${inningLabel(this.inning, this.half)} 종료 — ${this.teamName(batTeam)} ${this.inningRuns}득점 ${this.inningHits}안타 (${this.teamName(this.awayTeam)} ${this.awayRuns} : ${this.homeRuns} ${this.teamName(this.homeTeam)})`,
      'inning'
    );
    this.pa = null;
    this.phase = 'HALF_END';
    this.base1 = null;
    this.base2 = null;
    this.base3 = null;
    if (this.currentPitches.length > 0) this.lastPaPitches = this.currentPitches;
    this.currentPitches = [];
    this.balls = 0;
    this.strikes = 0;

    if (this.half === 'top') {
      if (this.inning >= 9 && this.homeRuns > this.awayRuns) {
        this.homeInnings.push(null);
        this.finishGame();
      }
      return;
    }
    if (this.inning >= 9) {
      if (this.awayRuns !== this.homeRuns) {
        this.finishGame();
        return;
      }
      const nextInning = this.inning + 1;
      const canContinue = this.input.isPostseason ? nextInning <= 24 : nextInning <= this.maxInnings;
      if (!canContinue) {
        if (this.input.isPostseason) {
          this.forcePostseasonDecision();
        }
        this.finishGame();
      }
    }
  }

  private forcePostseasonDecision(): void {
    // 시즌 시뮬레이터와 동일: 24회 이후에도 동점이면 홈 끝내기 1득점으로 승부 결정
    this.homeRuns += 1;
    const lastIdx = this.homeInnings.length - 1;
    if (lastIdx >= 0 && typeof this.homeInnings[lastIdx] === 'number') {
      this.homeInnings[lastIdx] = (this.homeInnings[lastIdx] as number) + 1;
    } else {
      this.awayInnings.push(0);
      this.homeInnings.push(1);
    }
    this.isWalkOff = true;
    const leadId = this.home.batterOrder[0];
    const leadLine = leadId ? this.home.batterMap.get(leadId) : undefined;
    if (leadLine) leadLine.R += 1;
    const awayPit = this.away.pitchers[this.away.pitchers.length - 1];
    const homePit = this.home.pitchers[this.home.pitchers.length - 1];
    if (awayPit) {
      awayPit.line.R += 1;
      this.awayLosingPitcherId = awayPit.player.id;
    }
    if (homePit) this.homeGoAheadPitcherId = homePit.player.id;
  }

  private concludeWalkOff(): void {
    this.homeInnings.push(this.inningRuns);
    this.isWalkOff = true;
    this.pa = null;
    this.setBanner('walkoff', '끝내기!', `${this.teamName(this.homeTeam)} ${this.homeRuns} : ${this.awayRuns} ${this.teamName(this.awayTeam)}`, this.homeTeam);
    this.pushLog(`경기 끝! ${this.teamName(this.homeTeam)} ${inningLabel(this.inning, 'bottom')} 끝내기 승리!`, 'score');
    this.finishGame(true);
  }

  private finishGame(skipBanner = false): void {
    this.phase = 'FINAL';
    this.pa = null;
    const isDraw = this.awayRuns === this.homeRuns;
    const winnerTeam = isDraw ? null : this.awayRuns > this.homeRuns ? this.awayTeam : this.homeTeam;
    const scoreText = `${this.teamName(this.awayTeam)} ${this.awayRuns} : ${this.homeRuns} ${this.teamName(this.homeTeam)}`;
    this.pushLog(
      isDraw ? `경기 종료 — 무승부 (${scoreText})` : `경기 종료 — ${this.teamName(winnerTeam!)} 승리! (${scoreText})`,
      'system'
    );
    if (!skipBanner) {
      this.setBanner('final', isDraw ? '무승부' : `${this.teamName(winnerTeam!)} 승리`, scoreText, winnerTeam ?? undefined);
    }
    this.version += 1;
  }

  // ─────────────────────────────── Pre-pitch events ───────────────────────────────

  /** 공격 팀 3루·주루코치의 주루 보정 (빠른 진행 엔진과 같은 값, 코치가 없으면 0) */
  private get battingCoach() {
    const e = this.isHomeBatting ? this.input.homeCoachEdge : this.input.awayCoachEdge;
    return {
      sendHomeAdj: e.sendHomeAdj ?? 0,
      situationalRunAdj: e.situationalRunAdj ?? 0,
      stealAdj: e.stealAdj ?? 0,
      firstToThirdAdj: e.firstToThirdAdj ?? 0,
    };
  }

  /** 견제 대상 베이스: 1루 주자(2루가 비었을 때) → 2루 주자(3루가 비었을 때) */
  private pickoffTarget(): 1 | 2 | null {
    if (this.base1 && !this.base2) return 1;
    if (this.base2 && !this.base3) return 2;
    return null;
  }

  /** AI 투수의 견제: 뛸 만한 1루 주자가 있을 때 가끔 (타석당 2회까지) */
  private tryAutoPickoff(): boolean {
    const defSide = this.fieldingSide;
    if (defSide.teamId === this.userTeam && !this.autoManageUser) return false;
    const r = this.base1;
    if (!r || this.base2 || this.outs >= 3 || this.pickoffsThisPa >= 2 || this.isBuntOrRunPlan()) return false;
    const drive = r.stealTendency * 0.44 + r.speed * 0.4 + r.stealAbility * 0.16;
    if (this.rng.next() >= clamp((drive - 48) * 0.0022, 0, 0.07)) return false;
    this.throwPickoff(1);
    return true;
  }

  /** 번트·히트앤런이 예정된 타석 (주자가 사라지면 타석 결과를 적용할 수 없으므로 견제사를 내지 않음) */
  private isBuntOrRunPlan(): boolean {
    const pa = this.pa;
    return Boolean(pa && (pa.cls === 'SAC_BUNT' || pa.cls === 'SQUEEZE' || pa.hitAndRunActive));
  }

  /**
   * 견제구 1회: 대부분 세이프, 드물게 견제사(약 1~3%) 또는 악송구 진루(약 1%).
   * 같은 타석에서 거듭할수록 주자가 리드를 줄여 잡기 어려워진다.
   */
  private throwPickoff(base: 1 | 2): LivePickoff['result'] {
    const defSide = this.fieldingSide;
    const pitcherRt = defSide.currentPitcher;
    const pitcher = pitcherRt.player;
    const runner = (base === 1 ? this.base1 : this.base2)!;
    const hold = num(pitcher.ootpRatings?.pitching?.holdRunner, 60);
    const repeat = Math.pow(0.4, this.pickoffsThisPa);
    const pOut = this.isBuntOrRunPlan()
      ? 0
      : clamp(0.012 + (runner.stealTendency - 50) * 0.0004 + (hold - 60) * 0.0006, 0.004, 0.04) * repeat * (base === 2 ? 0.6 : 1);
    const pError = this.isBuntOrRunPlan() ? 0 : clamp(0.012 - (hold - 60) * 0.0002, 0.006, 0.02);
    const name = this.runnerName(runner);
    const cover = LIVE_POSITION_LABEL[base === 1 ? '1B' : 'SS'];
    this.pickoffsThisPa += 1;
    const roll = this.rng.next();
    let result: LivePickoff['result'] = 'safe';
    if (roll < pOut) {
      result = 'out';
      this.outs += 1;
      this.virtualOutsWithoutError += 1;
      pitcherRt.line.outs += 1;
      if (base === 1) this.base1 = null;
      else this.base2 = null;
      this.pushLog(`투수 ${pitcher.name} ${base}루 견제! ${cover} 태그 — 주자 ${name} 견제사 (${this.outs}아웃)`, this.toneForDefense());
      this.setBanner('steal', '견제 아웃!', `${pitcher.name} · ${name}`, defSide.teamId);
    } else if (roll < pOut + pError) {
      result = 'error';
      defSide.errors += 1;
      this.errorOccurredThisInning = true;
      if (base === 1) {
        this.base2 = runner;
        this.base1 = null;
      } else {
        this.base3 = runner;
        this.base2 = null;
      }
      this.pushLog(`투수 ${pitcher.name} ${base}루 견제 악송구! 주자 ${name} ${base + 1}루까지 진루`, this.toneForOffense());
    } else {
      this.pushLog(`투수 ${pitcher.name} ${base}루 견제 — 주자 ${name} 귀루, 세이프`, 'normal');
    }
    this.lastPickoff = { seq: (this.lastPickoff?.seq ?? 0) + 1, base, runnerId: runner.batterId, result };
    if (this.outs >= 3) {
      // 타석 도중 이닝이 끝나면 그 타석은 없던 것으로 하고 같은 타자가 다음 이닝 선두 타자
      if (this.pa) {
        this.pa.batterLine.PA -= 1;
        this.battingSide.nextSlotIdx = this.pa.slotIdx;
        this.pendingPitches = [];
      }
      this.endHalf();
    }
    return result;
  }

  /** 감독 지시: 견제구 */
  orderPickoff(): LiveActionResult {
    const base = this.getTacticAvailability().pickoff;
    if (!base) return { ok: false, message: '지금은 견제를 지시할 수 없습니다.' };
    this.banner = null;
    const result = this.throwPickoff(base);
    this.version += 1;
    return { ok: true, message: result === 'out' ? '견제사! 주자를 잡았습니다' : result === 'error' ? '견제 악송구 — 주자 진루' : `${base}루 견제 — 세이프` };
  }

  private tryAutoSteal(def: TeamDefenseMetrics): void {
    const pitcher = this.fieldingSide.currentPitcher;
    const pitcherHold = num(pitcher.player.ootpRatings?.pitching?.holdRunner, 60);
    const batScore = this.isHomeBatting ? this.homeRuns : this.awayRuns;
    const defScore = this.isHomeBatting ? this.awayRuns : this.homeRuns;
    const runDiffAbs = Math.abs(batScore - defScore);
    if (this.base1 && !this.base2 && runDiffAbs <= 6) {
      const r = this.base1;
      const drive = r.stealTendency * 0.44 + r.speed * 0.4 + r.stealAbility * 0.16;
      if (r.speed >= 52 && drive >= 43 && (this.outs < 2 || drive >= 60) && (runDiffAbs <= 4 || drive >= 72)) {
        const driveOver = Math.max(0, drive - 42);
        const eliteBoost = Math.pow(Math.max(0, drive - 74), 1.2) * 0.0022;
        const attemptProb = clamp(
          0.02 + driveOver * 0.0046 + eliteBoost - (pitcherHold - 62) * 0.0006 - (def.catcherArm - 65) * 0.0004,
          0.015,
          0.225
        );
        if (this.rng.next() < attemptProb * (1 - 0.15 * this.pickoffsThisPa)) this.resolveSteal(2, def, 0);
      }
    } else if (this.base2 && !this.base3 && this.outs < 2 && runDiffAbs <= 4 && this.base2.speed >= 72 && this.base2.stealAbility >= 66) {
      const steal3Prob = clamp((this.base2.stealTendency - 56) * 0.0025, 0.012, 0.06);
      if (this.rng.next() < steal3Prob) this.resolveSteal(3, def, 0);
    }
  }

  private resolveSteal(target: 2 | 3, def: TeamDefenseMetrics, successAdj: number): boolean {
    const batSide = this.battingSide;
    const pitcherRt = this.fieldingSide.currentPitcher;
    const pitcherHold = num(pitcherRt.player.ootpRatings?.pitching?.holdRunner, 60);
    const runner = target === 2 ? this.base1 : this.base2;
    if (!runner) return false;
    const runnerName = this.lookupPlayer(runner.batterId)?.name ?? '주자';
    const catcher = this.fieldingSide.activeLineup.find((s) => s.pos === 'C')?.player.name ?? '포수';
    successAdj -= 0.015 * this.pickoffsThisPa; // 견제로 묶인 주자는 스타트가 늦음
    let success: number;
    if (target === 2) {
      const runnerStealSkill = runner.stealAbility * 0.68 + runner.speed * 0.32;
      const defenseThrowSkill = pitcherHold * 0.44 + def.catcherArm * 0.56;
      success = clamp(0.69 + (runnerStealSkill - defenseThrowSkill) * 0.0046 + successAdj + this.battingCoach.stealAdj, 0.42, 0.88);
    } else {
      const runnerStealSkill = runner.stealAbility * 0.65 + runner.speed * 0.35;
      const defenseThrowSkill = pitcherHold * 0.42 + def.catcherArm * 0.58;
      success = clamp(0.64 + (runnerStealSkill - defenseThrowSkill) * 0.0044 + successAdj + this.battingCoach.stealAdj, 0.4, 0.85);
    }
    if (this.rng.next() < success) {
      const rLine = batSide.batterMap.get(runner.batterId);
      if (rLine) rLine.SB += 1;
      if (target === 2) {
        this.base2 = runner;
        this.base1 = null;
      } else {
        this.base3 = runner;
        this.base2 = null;
      }
      this.pushLog(`${target === 2 ? '1' : '2'}루 주자 ${runnerName} 스타트! … 세이프! ${target}루 도루 성공`, 'good');
      this.setBanner('steal', `${target}루 도루 성공`, runnerName, batSide.teamId);
      return true;
    }
    this.outs += 1;
    this.virtualOutsWithoutError += 1;
    pitcherRt.line.outs += 1;
    if (target === 2) this.base1 = null;
    else this.base2 = null;
    this.pushLog(`${target === 2 ? '1' : '2'}루 주자 ${runnerName} 스타트! … 포수 ${catcher}의 정확한 송구, 도루 저지! (${this.outs}아웃)`, 'bad');
    return false;
  }

  private tryWildPitch(def: TeamDefenseMetrics): boolean {
    if (!(this.base1 || this.base2 || this.base3) || this.outs >= 3) return false;
    const wpPbProb = clamp(0.0075 - (def.catcherBlocking - 64) * 0.00014, 0.002, 0.018);
    if (this.rng.next() >= wpPbProb) return false;
    const batSide = this.battingSide;
    const defSide = this.fieldingSide;
    const slot = batSide.activeLineup[this.currentSlotIdx];
    const batterLine = slot ? batSide.batterMap.get(slot.player.id) : undefined;
    const isPassedBall = this.rng.next() < 0.35;
    this.pushLog(`${isPassedBall ? '포일' : '폭투'}! 주자들이 한 베이스씩 진루합니다`, 'bad');
    if (this.base3) {
      const wpRunner =
        this.errorOccurredThisInning && this.virtualOutsWithoutError >= 3 ? { ...this.base3, isEarned: false } : this.base3;
      this.base3 = null;
      if (batterLine && this.recordRunScored(batSide, defSide, wpRunner, batterLine, false)) {
        this.concludeWalkOff();
        return true;
      }
    }
    if (this.base2 && !this.base3) {
      this.base3 = this.base2;
      this.base2 = null;
    }
    if (this.base1 && !this.base2) {
      this.base2 = this.base1;
      this.base1 = null;
    }
    this.version += 1;
    return false;
  }

  // ─────────────────────────────── Outcome application ───────────────────────────────

  private applyPaOutcome(): void {
    const pa = this.pa;
    if (!pa) return;
    this.playSeq += 1;
    this.lastPlay = { seq: this.playSeq, battedBall: null, scoredRunnerIds: [], isHit: false, isOut: false };
    switch (pa.cls) {
      case 'SO':
        this.applyStrikeout(pa);
        break;
      case 'BB':
      case 'HBP':
        this.applyWalk(pa, pa.cls === 'HBP');
        break;
      case 'HR':
        this.applyHomeRun(pa);
        break;
      case 'HIT':
        this.applyHit(pa);
        break;
      case 'BIP_OUT':
        this.applyBallInPlayOut(pa);
        break;
      case 'SAC_BUNT':
        this.applySacBunt(pa);
        break;
      case 'SQUEEZE':
        this.applySqueeze(pa);
        break;
      case 'BUNT_HIT':
        this.applyBuntHit(pa);
        break;
    }
    if (this.lastPlay) this.lastPlay.scoredRunnerIds = [...this.scoredThisPa];
    if (this.phase === 'FINAL') {
      this.pa = null;
      return;
    }
    this.finishPa();
  }

  private makeRunner(p: Player, responsiblePitcherId: string, isEarned: boolean): RunnerOnBase {
    const s = getBatterSkills(p, 0, 0);
    return {
      batterId: p.id,
      responsiblePitcherId,
      isEarned,
      speed: s.speed,
      stealTendency: s.stealTendency,
      stealAbility: s.stealAbility,
      baserunning: s.baserunning,
    };
  }

  private batterRunner(pa: PaPlan, isEarned: boolean): RunnerOnBase {
    return {
      batterId: pa.batter.id,
      responsiblePitcherId: pa.pitcherRt.player.id,
      isEarned,
      speed: pa.bSkill.speed,
      stealTendency: pa.bSkill.stealTendency,
      stealAbility: pa.bSkill.stealAbility,
      baserunning: pa.bSkill.baserunning,
    };
  }

  private earnedMask(r: RunnerOnBase): RunnerOnBase {
    return this.errorOccurredThisInning && this.virtualOutsWithoutError >= 3 ? { ...r, isEarned: false } : r;
  }

  private addOut(pa: PaPlan, count = 1): void {
    this.outs += count;
    this.virtualOutsWithoutError += count;
    pa.pitcherRt.line.outs += count;
  }

  private applyStrikeout(pa: PaPlan): void {
    const { batterLine, pitcherRt } = pa;
    batterLine.AB += 1;
    batterLine.SO += 1;
    pitcherRt.line.SO += 1;
    if (this.applyDroppedThirdStrike(pa)) return;
    this.addOut(pa);
    this.lastPlay!.isOut = true;
    const t = pa.terminalPitch;
    const looking = t?.result === 'called_strike';
    const pitchText = t ? `${ordinalPitch(t.paSeq)} ${t.velocityKmh}km ${t.pitchType}` : '';
    this.pushLog(
      looking
        ? `${pitchText}, ${this.locationPhrase(t!, pa.batterIsLefty)} 꽉 차는 공에 꼼짝 못합니다 — 루킹 삼진! (${pitcherRt.player.name} ${pitcherRt.line.SO}K)`
        : `${pitchText}에 헛스윙! 삼진 아웃! (${pitcherRt.player.name} ${pitcherRt.line.SO}K)`,
      this.toneForDefense()
    );
    if (pitcherRt.line.SO >= 8 || (this.inning >= 7 && this.runnersCount() > 0)) {
      this.setBanner('strikeout', looking ? '루킹 삼진!' : '헛스윙 삼진!', `${pitcherRt.player.name} ${pitcherRt.line.SO}K`, this.fieldingSide.teamId);
    }
    if (pa.hitAndRunActive && this.base1 && this.outs < 3) {
      const ok = this.resolveSteal(2, pa.def, -0.03);
      if (!ok) this.pushLog('삼진 후 주자까지 잡히며 순식간에 투아웃 처리', 'bad');
    }
  }

  /**
   * 스트라이크 아웃 낫아웃: 헛스윙 삼진 때 포수가 공을 놓치고 1루가 비었거나 2아웃이면 타자가 1루로 뛴다.
   * 대부분 포수 송구로 아웃(일반 삼진으로 처리), 드물게 세이프 — 세이프면 true (삼진 기록은 남고 아웃은 없음)
   */
  private applyDroppedThirdStrike(pa: PaPlan): boolean {
    if (pa.terminalPitch?.result !== 'swinging_strike') return false;
    if (this.base1 && this.outs < 2) return false;
    if (this.rng.next() >= clamp(0.035 - (pa.def.catcherBlocking - 64) * 0.0006, 0.015, 0.07)) return false;
    const catcher = this.fielderName('C');
    const safe = this.rng.next() < clamp(0.12 + (pa.bSkill.speed - 60) * 0.003, 0.05, 0.25);
    if (!safe) {
      this.pushLog(`포수 ${catcher} 공을 놓칩니다 — 낫아웃! ${pa.batter.name} 1루로 뛰지만 포수 송구에 아웃`, 'normal');
      return false;
    }
    const t = pa.terminalPitch;
    this.pushLog(
      `${ordinalPitch(t.paSeq)} ${t.velocityKmh}km ${t.pitchType}에 헛스윙 삼진, 그러나 공이 빠집니다 — 낫아웃 출루! ${pa.batter.name} 1루 세이프`,
      this.toneForOffense()
    );
    this.setBanner('steal', '낫아웃 출루!', pa.batter.name, this.battingSide.teamId);
    if (this.forceAdvanceWith(this.batterRunner(pa, pa.runsAreEarnedNow), pa.batterLine, false)) this.concludeWalkOff();
    return true;
  }

  private applyWalk(pa: PaPlan, isHbp: boolean): void {
    const { batterLine, pitcherRt, batter } = pa;
    if (isHbp) batterLine.HBP += 1;
    else {
      batterLine.BB += 1;
      pitcherRt.line.BB += 1;
    }
    const newRunner = this.batterRunner(pa, pa.runsAreEarnedNow);
    const loaded = Boolean(this.base1 && this.base2 && this.base3);
    this.pushLog(
      isHbp
        ? `${pa.terminalPitch ? `${ordinalPitch(pa.terminalPitch.paSeq)} ${pa.terminalPitch.velocityKmh}km ${pa.terminalPitch.pitchType}, ` : ''}몸에 맞는 볼! ${batter.name} 1루로 출루`
        : loaded
        ? `밀어내기 볼넷! ${batter.name}의 선구안이 1점을 만들어냅니다`
        : `볼넷 — ${batter.name} 1루로 걸어 나갑니다 (${this.currentPitches.length}구 승부)`,
      loaded ? 'score' : this.toneForOffense()
    );
    if (this.forceAdvanceWith(newRunner, batterLine, true)) {
      this.concludeWalkOff();
    }
  }

  /** 볼넷·사구·고의사구 포스 진루 (만루 시 3루 주자 득점). 끝내기 발생 시 true */
  private forceAdvanceWith(newRunner: RunnerOnBase, batterLine: BoxscoreBatterLine, creditRbi: boolean): boolean {
    const batSide = this.battingSide;
    const defSide = this.fieldingSide;
    if (this.base1 && this.base2 && this.base3) {
      const scorer = this.base3;
      this.base3 = this.base2;
      this.base2 = this.base1;
      this.base1 = newRunner;
      return this.recordRunScored(batSide, defSide, scorer, batterLine, creditRbi);
    }
    if (this.base1 && this.base2) {
      this.base3 = this.base2;
      this.base2 = this.base1;
      this.base1 = newRunner;
    } else if (this.base1) {
      this.base2 = this.base1;
      this.base1 = newRunner;
    } else {
      this.base1 = newRunner;
    }
    return false;
  }

  private applyHomeRun(pa: PaPlan): void {
    const { batterLine, pitcherRt, batter } = pa;
    batterLine.AB += 1;
    batterLine.H += 1;
    batterLine.HR += 1;
    batterLine.TB += 4;
    pitcherRt.line.H += 1;
    pitcherRt.line.HR += 1;
    this.inningHits += 1;
    const runners = [this.base3, this.base2, this.base1].filter(Boolean) as RunnerOnBase[];
    const kindLabel =
      runners.length === 0 ? '솔로' : runners.length === 1 ? '투런' : runners.length === 2 ? '쓰리런' : '만루';
    const bb = this.makeBattedBall(pa, 'hr');
    this.lastPlay!.battedBall = bb;
    this.lastPlay!.isHit = true;
    const isPs = Boolean(this.input.isPostseason);
    const seasonHr = num(getPlayerSeasonBatterStats(batter, isPs)?.HR, 0) + batterLine.HR;
    const hrScope = isPs ? '포스트시즌' : '시즌';
    this.pushLog(
      `${this.terminalPitchPrefix(pa)}큽니다! 큽니다! ${this.hrDirection(bb.sprayDeg)} 담장을 넘어갑니다!! ${batter.name}의 ${bb.distanceM}m ${kindLabel} 홈런! (${hrScope} ${seasonHr}호)`,
      'homerun'
    );
    const scoringRunners = [...runners, this.batterRunner(pa, pa.runsAreEarnedNow)];
    this.base1 = null;
    this.base2 = null;
    this.base3 = null;
    const batSide = this.battingSide;
    const defSide = this.fieldingSide;
    let walkOff = false;
    for (const r of scoringRunners) {
      if (this.recordRunScored(batSide, defSide, r, batterLine, true)) walkOff = true;
    }
    this.setBanner('homerun', `${kindLabel} 홈런!`, `${batter.name} · ${hrScope} ${seasonHr}호 · ${bb.distanceM}m`, batSide.teamId);
    if (walkOff || this.checkWalkOff()) this.concludeWalkOff();
  }

  private applyHit(pa: PaPlan): void {
    const { batterLine, pitcherRt, bSkill, def, batter } = pa;
    batterLine.AB += 1;
    batterLine.H += 1;
    pitcherRt.line.H += 1;
    this.inningHits += 1;
    this.lastPlay!.isHit = true;
    const batSide = this.battingSide;
    const defSide = this.fieldingSide;

    const doubleShare = clamp(
      (0.205 + (bSkill.gapPower - 70) * 0.0031 + (bSkill.speed - 66) * 0.0008 + (bSkill.baserunning - 66) * 0.0005) *
        this.pfDoubles *
        pa.doubleShareMult,
      0.095,
      0.395
    );
    const tripleShare = clamp(
      (0.017 + (bSkill.speed - 64) * 0.00085 + (bSkill.gapPower - 64) * 0.00045) * this.pfTriples,
      0.004,
      0.068
    );
    const hitRoll = this.rng.next();
    const batterRunner = this.batterRunner(pa, pa.runsAreEarnedNow);
    const prefix = this.terminalPitchPrefix(pa);

    if (hitRoll < tripleShare) {
      batterLine.B3 += 1;
      batterLine.TB += 3;
      const bb = this.makeBattedBall(pa, 'hit3');
      this.lastPlay!.battedBall = bb;
      this.pushLog(`${prefix}${this.extraBaseDirection(bb.sprayDeg)} 깊숙한 타구! 펜스까지 굴러갑니다 — ${batter.name} 3루까지! 3루타!`, 'good');
      for (const r of [this.base3, this.base2, this.base1]) {
        if (r && this.recordRunScored(batSide, defSide, r, batterLine, true)) {
          this.base1 = null;
          this.base2 = null;
          this.base3 = batterRunner;
          this.concludeWalkOff();
          return;
        }
      }
      this.base1 = null;
      this.base2 = null;
      this.base3 = batterRunner;
      this.bannerForScoringHit(batter, '3루타');
      return;
    }

    if (hitRoll < tripleShare + doubleShare) {
      batterLine.B2 += 1;
      batterLine.TB += 2;
      const bb = this.makeBattedBall(pa, 'hit2');
      this.lastPlay!.battedBall = bb;
      this.pushLog(`${prefix}${this.extraBaseDirection(bb.sprayDeg)} 2루타! ${batter.name} 2루까지 들어갑니다`, 'good');
      if (this.base3) {
        const r = this.base3;
        this.base3 = null;
        if (this.recordRunScored(batSide, defSide, r, batterLine, true)) {
          this.base2 = batterRunner;
          this.concludeWalkOff();
          return;
        }
      }
      if (this.base2) {
        const r = this.base2;
        this.base2 = null;
        if (this.recordRunScored(batSide, defSide, r, batterLine, true)) {
          this.base2 = batterRunner;
          this.concludeWalkOff();
          return;
        }
      }
      let next3: RunnerOnBase | null = null;
      if (this.base1) {
        const r1 = this.base1;
        const rSkill = r1.baserunning * 0.55 + r1.speed * 0.45;
        let scoreFromFirst =
          this.outs === 2
            ? clamp(0.62 + (rSkill - def.outfieldArm) * 0.005 + this.battingCoach.sendHomeAdj, 0.42, 0.85)
            : clamp(0.36 + (rSkill - def.outfieldArm) * 0.0065 + this.battingCoach.sendHomeAdj, 0.18, 0.65);
        if (pa.hitAndRunActive) scoreFromFirst = clamp(scoreFromFirst + 0.15, 0.3, 0.92);
        this.base1 = null;
        if (this.rng.next() < scoreFromFirst) {
          this.pushLog(`1루 주자 ${this.runnerName(r1)} 3루 돌아 홈까지 질주!`, 'good');
          if (this.recordRunScored(batSide, defSide, r1, batterLine, true)) {
            this.base2 = batterRunner;
            this.concludeWalkOff();
            return;
          }
        } else {
          next3 = r1;
        }
      }
      this.base1 = null;
      this.base2 = batterRunner;
      this.base3 = next3;
      this.bannerForScoringHit(batter, '2루타');
      return;
    }

    // 단타
    batterLine.TB += 1;
    const bb = this.makeBattedBall(pa, 'hit1');
    this.lastPlay!.battedBall = bb;
    this.pushLog(`${prefix}${this.singleDescription(bb)} ${batter.name} 출루`, this.toneForOffense());
    if (this.base3) {
      const r = this.base3;
      this.base3 = null;
      if (this.recordRunScored(batSide, defSide, r, batterLine, true)) {
        this.base1 = batterRunner;
        this.concludeWalkOff();
        return;
      }
    }
    let next3: RunnerOnBase | null = null;
    let next2: RunnerOnBase | null = null;
    if (this.base2) {
      const r2 = this.base2;
      this.base2 = null;
      const rSkill = r2.baserunning * 0.55 + r2.speed * 0.45;
      const scoreFromSecond =
        this.outs === 2
          ? clamp(0.78 + (rSkill - def.outfieldArm) * 0.0045 + this.battingCoach.sendHomeAdj, 0.58, 0.94)
          : clamp(0.52 + (rSkill - def.outfieldArm) * 0.007 + this.battingCoach.sendHomeAdj, 0.3, 0.78);
      if (this.rng.next() < scoreFromSecond) {
        this.pushLog(`2루 주자 ${this.runnerName(r2)} 홈으로 쇄도!`, 'good');
        if (this.recordRunScored(batSide, defSide, r2, batterLine, true)) {
          this.base1 = batterRunner;
          this.concludeWalkOff();
          return;
        }
      } else {
        next3 = r2;
      }
    }
    if (this.base1) {
      const r1 = this.base1;
      this.base1 = null;
      const rSkill = r1.baserunning * 0.55 + r1.speed * 0.45;
      let toThird = clamp(0.24 + (rSkill - def.outfieldArm) * 0.006 + this.battingCoach.firstToThirdAdj, 0.08, 0.48);
      if (pa.hitAndRunActive) toThird = clamp(toThird + 0.3, 0.3, 0.85);
      if (!next3 && this.rng.next() < toThird) {
        next3 = r1;
        this.pushLog(`1루 주자 ${this.runnerName(r1)} 3루까지 내달립니다`, 'normal');
      } else {
        next2 = r1;
      }
    }
    this.base1 = batterRunner;
    this.base2 = next2;
    this.base3 = next3;
    this.bannerForScoringHit(batter, '적시타');
  }

  private applyBallInPlayOut(pa: PaPlan): void {
    const { batterLine, def, bSkill, batter } = pa;
    const batSide = this.battingSide;
    const defSide = this.fieldingSide;
    const prefix = this.terminalPitchPrefix(pa);
    const isGroundball = this.rng.next() < pa.gbShare;
    const relevantErrDef = isGroundball ? def.infieldError : def.outfieldError;
    const errProbOnBipOut = clamp(
      (0.019 - (relevantErrDef - 64) * 0.00032) * clamp(def.errorRateMult, 0.85, 1.45),
      0.008,
      0.048
    );

    if (this.rng.next() < errProbOnBipOut) {
      batterLine.AB += 1;
      defSide.errors += 1;
      this.errorOccurredThisInning = true;
      this.virtualOutsWithoutError += 1;
      const bb = this.makeBattedBall(pa, 'error', isGroundball ? 'ground' : 'fly');
      this.lastPlay!.battedBall = bb;
      const fielder = this.fielderName(bb.fielderPos);
      this.pushLog(
        `${prefix}${LIVE_POSITION_LABEL[bb.fielderPos ?? ''] ?? '야수'} ${fielder} ${isGroundball ? (this.rng.next() < 0.5 ? '포구 실책' : '송구 실책') : '낙구 실책'}! ${batter.name} 1루 세이프`,
        this.toneForOffense()
      );
      if (this.base3) {
        const r = this.base3;
        this.base3 = null;
        if (this.recordRunScored(batSide, defSide, { ...r, isEarned: false }, batterLine, false)) {
          this.base1 = this.batterRunner(pa, false);
          this.concludeWalkOff();
          return;
        }
      }
      const postErrorEarnedMask = this.virtualOutsWithoutError >= 3;
      this.base3 = this.base2 ? (postErrorEarnedMask ? { ...this.base2, isEarned: false } : this.base2) : null;
      this.base2 = this.base1 ? (postErrorEarnedMask ? { ...this.base1, isEarned: false } : this.base1) : null;
      this.base1 = this.batterRunner(pa, false);
      return;
    }

    this.lastPlay!.isOut = true;
    if (isGroundball) {
      batterLine.AB += 1;
      if (this.base1 && this.outs < 2 && !pa.hitAndRunActive) {
        const dpSkill = def.turnDP * 0.72 + def.infieldArm * 0.28;
        let dpProb = clamp(0.42 - (bSkill.speed - 64) * 0.0052 + (dpSkill - 64) * 0.0038, 0.2, 0.62);
        if (pa.alignment === 'infield_in') dpProb *= 0.7;
        else if (pa.alignment === 'dp_depth') dpProb = clamp(dpProb + 0.1, 0.2, 0.75);
        if (this.rng.next() < dpProb) {
          const bb = this.makeBattedBall(pa, 'dp', 'ground');
          this.lastPlay!.battedBall = bb;
          this.addOut(pa, 2);
          this.base1 = null;
          this.pushLog(
            `${prefix}${LIVE_POSITION_LABEL[bb.fielderPos ?? 'SS']} 앞 땅볼 — ${this.dpNotation(bb.fielderPos)} 병살타! (${this.outs}아웃)`,
            this.toneForDefense()
          );
          this.setBanner('double_play', '병살타!', this.dpNotation(bb.fielderPos), defSide.teamId);
          if (this.outs < 3) {
            if (this.base3) {
              const r = this.earnedMask(this.base3);
              this.base3 = null;
              if (this.recordRunScored(batSide, defSide, r, batterLine, false)) {
                this.base3 = this.base2;
                this.base2 = null;
                this.concludeWalkOff();
                return;
              }
            }
            this.base3 = this.base2;
            this.base2 = null;
          }
          return;
        }
      }
      if (this.base1) {
        this.applyForcedGroundOut(pa, prefix);
        return;
      }
      const bb = this.makeBattedBall(pa, 'out', 'ground');
      this.lastPlay!.battedBall = bb;
      this.addOut(pa);
      const fielderPos = bb.fielderPos ?? 'SS';
      const fielder = this.fielderName(fielderPos);
      const throwNote = fielderPos === '1B' ? '직접 베이스 터치' : '1루 송구';
      this.pushLog(
        `${prefix}${LIVE_POSITION_LABEL[fielderPos] ?? '야수'} ${fielder} ${bb.exitVeloKmh >= 150 ? '강습' : '정면'} 땅볼, ${throwNote} 아웃 (${this.outs}아웃)`,
        this.toneForDefense()
      );
      if (this.outs < 3) {
        if (this.base3) {
          let pScore = clamp(0.34 + (this.base3.baserunning - 64) * 0.004 + this.battingCoach.situationalRunAdj, 0.22, 0.5);
          if (pa.alignment === 'infield_in') pScore *= 0.3;
          else if (pa.alignment === 'dp_depth') pScore = clamp(pScore + 0.12, 0.3, 0.7);
          if (this.rng.next() < pScore) {
            const r = this.earnedMask(this.base3);
            this.base3 = null;
            this.pushLog(`3루 주자 ${this.runnerName(r)} 홈인 — 진루타 성공`, 'normal');
            if (this.recordRunScored(batSide, defSide, r, batterLine, true)) {
              this.concludeWalkOff();
              return;
            }
          } else if (pa.alignment === 'infield_in') {
            this.pushLog('전진 수비가 3루 주자를 묶어 둡니다', 'normal');
          }
        }
        if (this.base2 && !this.base3 && this.rng.next() < clamp(0.45 + (this.base2.baserunning - 64) * 0.004, 0.3, 0.62)) {
          this.base3 = this.base2;
          this.base2 = null;
        }
      }
      return;
    }

    // 뜬공 계열
    const tagUpProb = this.base3
      ? clamp(0.56 + (this.base3.baserunning * 0.5 + this.base3.speed * 0.5 - def.outfieldArm) * 0.0055 + this.battingCoach.situationalRunAdj, 0.32, 0.78)
      : 0;
    if (this.base3 && this.outs < 2 && this.rng.next() < tagUpProb) {
      batterLine.SF += 1;
      const bb = this.makeBattedBall(pa, 'sf', 'fly');
      this.lastPlay!.battedBall = bb;
      this.addOut(pa);
      const r = this.earnedMask(this.base3);
      this.base3 = null;
      this.pushLog(
        `${prefix}${LIVE_POSITION_LABEL[bb.fielderPos ?? 'CF']} 쪽 큼지막한 뜬공 — 잡히지만 3루 주자 ${this.runnerName(r)} 태그업! 희생플라이 (${this.outs}아웃)`,
        'score'
      );
      if (this.recordRunScored(batSide, defSide, r, batterLine, true)) {
        this.concludeWalkOff();
      }
      return;
    }
    batterLine.AB += 1;
    const airRoll = this.rng.next();
    const kind: LiveBattedKind = airRoll < 0.18 ? 'popup' : airRoll < 0.4 ? 'line' : 'fly';
    const bb = this.makeBattedBall(pa, 'out', kind);
    this.lastPlay!.battedBall = bb;
    // 인필드 플라이: 무사·1사에 1·2루(또는 만루), 내야수가 잡을 수 있는 뜬공
    const infieldFly =
      kind === 'popup' && this.outs < 2 && Boolean(this.base1 && this.base2) && ['P', 'C', '1B', '2B', '3B', 'SS'].includes(bb.fielderPos ?? '');
    this.addOut(pa);
    const posLabel = LIVE_POSITION_LABEL[bb.fielderPos ?? 'CF'] ?? '야수';
    const fielder = this.fielderName(bb.fielderPos);
    if (kind === 'popup') {
      if (infieldFly) this.pushLog('심판 인필드 플라이 선언 — 타자는 바로 아웃, 주자는 그대로', 'normal');
      this.pushLog(`${prefix}높이 뜬 공, ${posLabel} ${josa(fielder, '이', '가')} 잡아냅니다 — 내야 플라이 (${this.outs}아웃)`, this.toneForDefense());
    } else if (kind === 'line') {
      this.pushLog(`${prefix}잘 맞은 직선타! 그러나 ${posLabel} ${fielder} 정면 — 라인드라이브 아웃 (${this.outs}아웃)`, this.toneForDefense());
      if (pa.hitAndRunActive && this.base1 && this.outs < 3 && this.rng.next() < 0.35) {
        const r1 = this.base1;
        this.base1 = null;
        this.addOut(pa);
        this.pushLog(`스타트를 끊은 1루 주자 ${this.runnerName(r1)} 귀루하지 못합니다 — 더블 아웃! (${this.outs}아웃)`, this.toneForDefense());
      }
    } else {
      const deep = bb.distanceM >= 100;
      this.pushLog(
        `${prefix}${deep ? '높고 멀리 뻗어가는 타구… 펜스 앞에서' : ''} ${posLabel} ${fielder} 뜬공 아웃 (${this.outs}아웃)`.replace('  ', ' '),
        this.toneForDefense()
      );
    }
  }

  /** 1루 주자가 있는 땅볼 아웃 (병살 제외): 선행 주자 포스아웃 또는 1루 송구 + 주자 진루 */
  private applyForcedGroundOut(pa: PaPlan, prefix: string): void {
    const { def } = pa;
    const r1 = this.base1!;
    const bb = this.makeBattedBall(pa, 'out', 'ground');
    this.lastPlay!.battedBall = bb;
    const pos = bb.fielderPos ?? 'SS';
    const outBase = chooseForcedOutBase(
      {
        hasRunner2: Boolean(this.base2),
        hasRunner3: Boolean(this.base3),
        outs: this.outs,
        fielderPos: pos,
        runner1Speed: r1.speed,
        turnDP: def.turnDP,
        alignment: pa.alignment,
        runnerGoing: pa.hitAndRunActive,
      },
      this.rng.next()
    );
    const lead = outBase === 4 ? this.base3 : outBase === 3 ? this.base2 : r1;
    const unassisted = outBase === 1 && pos === '1B';
    this.addOut(pa);
    const hit = `${prefix}${LIVE_POSITION_LABEL[pos] ?? '야수'} ${this.fielderName(pos)} ${bb.exitVeloKmh >= 150 ? '강습' : '정면'} 땅볼, `;
    if (outBase === 1) {
      const moved = this.outs < 3 ? ' — 1루 주자는 2루로 진루' : '';
      this.pushLog(`${hit}${unassisted ? '직접 베이스 터치' : '1루 송구'} 아웃${moved} (${this.outs}아웃)`, this.toneForDefense());
      if (this.outs < 3 && pa.hitAndRunActive) {
        this.pushLog('히트 앤 런으로 스타트한 1루 주자는 2루 안착 — 병살 회피 성공', 'normal');
      }
    } else {
      bb.outcome = 'fc';
      bb.outBase = outBase;
      const baseText = outBase === 4 ? '홈' : `${outBase}루`;
      const safe = this.outs < 3 ? ` — ${josa(pa.batter.name, '은', '는')} 야수선택으로 1루` : '';
      this.pushLog(
        `${hit}${baseText} 송구! ${outBase - 1}루 주자 ${lead ? this.runnerName(lead) : ''} 포스아웃${safe} (${this.outs}아웃)`,
        this.toneForDefense()
      );
    }
    this.advanceForcedRunners(pa, outBase);
  }

  /** 1루 주자가 있는 땅볼·번트 아웃 뒤 주자 이동 (아웃카운트는 먼저 올려 둔 상태) */
  private advanceForcedRunners(pa: PaPlan, outBase: OutBase): void {
    if (this.outs >= 3 || !this.base1) return;
    let r3Goes = false;
    if (this.base3 && !this.base2) {
      let pScore = clamp(0.34 + (this.base3.baserunning - 64) * 0.004 + this.battingCoach.situationalRunAdj, 0.22, 0.5);
      if (pa.alignment === 'infield_in') pScore *= 0.3;
      else if (pa.alignment === 'dp_depth') pScore = clamp(pScore + 0.12, 0.3, 0.7);
      r3Goes = this.rng.next() < pScore;
      if (!r3Goes && pa.alignment === 'infield_in') this.pushLog('전진 수비가 3루 주자를 묶어 둡니다', 'normal');
    }
    const moved = advanceOnForcedGroundOut(
      { base1: this.base1, base2: this.base2, base3: this.base3 },
      outBase,
      (forced) => ({
        ...this.batterRunner(pa, pa.runsAreEarnedNow && forced.isEarned),
        // 야수선택으로 바뀐 주자의 실점 책임은 아웃된 주자를 내보낸 투수에게 남는다
        responsiblePitcherId: forced.responsiblePitcherId,
      }),
      r3Goes
    );
    this.base1 = moved.base1;
    this.base2 = moved.base2;
    this.base3 = moved.base3;
    if (moved.scored) {
      const r = this.earnedMask(moved.scored);
      this.pushLog(`3루 주자 ${this.runnerName(r)} 홈인 — 땅볼 타점`, 'normal');
      if (this.recordRunScored(this.battingSide, this.fieldingSide, r, pa.batterLine, true)) this.concludeWalkOff();
    }
  }

  private applySacBunt(pa: PaPlan): void {
    const { batterLine, bSkill, batter } = pa;
    const sacSuccess = sacBuntSuccessRate(bSkill.sacBunt);
    const bb = this.makeBattedBall(pa, 'sac', 'bunt');
    this.lastPlay!.battedBall = bb;
    this.lastPlay!.isOut = true;
    if (this.rng.next() < sacSuccess) {
      this.addOut(pa);
      if (this.base2) {
        this.base3 = this.base2;
        this.base2 = this.base1;
        this.base1 = null;
      } else {
        this.base2 = this.base1;
        this.base1 = null;
      }
      this.pushLog(`${batter.name} 희생번트 성공! 주자 한 베이스씩 진루 (${this.outs}아웃)`, this.toneForOffense());
      return;
    }
    batterLine.AB += 1;
    this.addOut(pa);
    if (!this.base1 || this.rng.next() < 0.4) {
      // 뜬 번트: 잡히면 주자는 돌아가야 한다
      bb.kind = 'popup';
      bb.outcome = 'out';
      bb.isBunt = true;
      bb.launchDeg = 55;
      bb.fielderPos = bb.fielderPos === 'P' ? 'P' : 'C';
      bb.distanceM = 8;
      this.pushLog(
        `번트 타구가 떠서 ${LIVE_POSITION_LABEL[bb.fielderPos]}에게 잡힙니다 — 희생번트 실패, ${batter.name} 아웃, 주자 진루 못 함 (${this.outs}아웃)`,
        this.toneForDefense()
      );
      return;
    }
    // 강한 번트: 선행 주자를 포스아웃으로 잡고 타자는 1루에 산다
    const outBase = this.base2 ? 3 : 2;
    const lead = this.base2 ?? this.base1;
    bb.outcome = 'fc';
    bb.outBase = outBase;
    this.pushLog(
      `번트가 ${LIVE_POSITION_LABEL[bb.fielderPos ?? 'P']} 정면으로! ${outBase}루 송구, ${outBase - 1}루 주자 ${this.runnerName(lead)} 포스아웃 — 희생번트 실패, ${josa(batter.name, '은', '는')} 1루 (${this.outs}아웃)`,
      this.toneForDefense()
    );
    this.advanceForcedRunners(pa, outBase);
  }

  private applySqueeze(pa: PaPlan): void {
    const { batterLine, bSkill, batter } = pa;
    const batSide = this.battingSide;
    const defSide = this.fieldingSide;
    const bb = this.makeBattedBall(pa, 'sac', 'bunt');
    this.lastPlay!.battedBall = bb;
    const success = clamp(sacBuntSuccessRate(bSkill.sacBunt) - 0.08, 0.45, 0.88);
    if (this.rng.next() < success && this.base3) {
      this.addOut(pa);
      const r3 = this.base3;
      this.base3 = null;
      if (this.base2) {
        this.base3 = this.base2;
        this.base2 = null;
      }
      if (this.base1) {
        this.base2 = this.base1;
        this.base1 = null;
      }
      this.pushLog(`스퀴즈 번트!! 3루 주자 ${this.runnerName(r3)} 홈인 — 작전 대성공! (${this.outs}아웃)`, 'score');
      if (this.recordRunScored(batSide, defSide, r3, batterLine, true)) {
        this.concludeWalkOff();
      }
      return;
    }
    batterLine.AB += 1;
    const r3 = this.base3;
    bb.outcome = 'fc';
    bb.outBase = 4;
    this.addOut(pa);
    this.lastPlay!.isOut = true;
    this.base3 = this.base2;
    this.base2 = this.base1;
    this.base1 = this.batterRunner(pa, pa.runsAreEarnedNow);
    this.pushLog(
      `스퀴즈 실패! 번트가 뜨지 않았지만 3루 주자 ${r3 ? this.runnerName(r3) : ''} 홈에서 태그 아웃 — ${josa(batter.name, '은', '는')} 야수선택으로 1루 (${this.outs}아웃)`,
      this.toneForDefense()
    );
  }

  private applyBuntHit(pa: PaPlan): void {
    const { batterLine, bSkill, def, pitcherRt, batter } = pa;
    batterLine.AB += 1;
    const bb = this.makeBattedBall(pa, 'out', 'bunt');
    this.lastPlay!.battedBall = bb;
    const buntHitProb = clamp(
      0.34 +
        (bSkill.buntForHit * 0.5 + bSkill.speed * 0.5 - def.infieldRange * 0.6 - def.infieldArm * 0.4) * 0.006,
      0.18,
      0.56
    );
    if (this.rng.next() < buntHitProb) {
      batterLine.H += 1;
      batterLine.TB += 1;
      pitcherRt.line.H += 1;
      this.inningHits += 1;
      bb.outcome = 'hit1';
      this.lastPlay!.isHit = true;
      this.pushLog(`기습번트! 3루 쪽으로 절묘하게 굴러갑니다 — ${batter.name} 빠른 발로 1루 세이프! 번트 안타`, 'good');
      // 밀려 가는 주자는 한 베이스씩 진루 (만루면 3루 주자 득점)
      const forcedHome = this.base1 && this.base2 ? this.base3 : null;
      if (this.base1) {
        if (this.base2) this.base3 = this.base2;
        this.base2 = this.base1;
      }
      this.base1 = this.batterRunner(pa, pa.runsAreEarnedNow);
      if (forcedHome && this.recordRunScored(this.battingSide, this.fieldingSide, this.earnedMask(forcedHome), batterLine, true)) {
        this.concludeWalkOff();
      }
      return;
    }
    this.addOut(pa);
    this.lastPlay!.isOut = true;
    this.pushLog(`기습번트 시도… ${josa(LIVE_POSITION_LABEL[bb.fielderPos ?? 'P'], '이', '가')} 빠르게 처리, 1루 송구 아웃 (${this.outs}아웃)`, this.toneForDefense());
    this.advanceForcedRunners(pa, 1);
  }

  // ─────────────────────────────── Run bookkeeping ───────────────────────────────

  private checkWalkOff(): boolean {
    return this.isHomeBatting && this.inning >= 9 && this.homeRuns > this.awayRuns;
  }

  /** 득점 기록 (투수 실점·자책·블론세이브·결승/패전 투수 추적). 끝내기 발생 시 true */
  private recordRunScored(
    batSide: SideRuntime,
    defSide: SideRuntime,
    runner: RunnerOnBase,
    batterLine: BoxscoreBatterLine,
    creditRbi: boolean
  ): boolean {
    const runnerLine = batSide.batterMap.get(runner.batterId);
    if (runnerLine) runnerLine.R += 1;
    if (creditRbi) batterLine.RBI += 1;
    const respRt = defSide.pitchers.find((p) => p.player.id === runner.responsiblePitcherId);
    const respLine = respRt ? respRt.line : defSide.currentPitcher.line;
    respLine.R += 1;
    if (runner.isEarned) respLine.ER += 1;
    defSide.currentPitcher.runsInCurrentInning += 1;
    if (this.isHomeBatting) this.homeRuns += 1;
    else this.awayRuns += 1;
    this.inningRuns += 1;
    this.scoredThisPa.push(runner.batterId);

    const curP = defSide.currentPitcher;
    const defNow = this.isHomeBatting ? this.awayRuns : this.homeRuns;
    const offNow = this.isHomeBatting ? this.homeRuns : this.awayRuns;
    if (defNow <= offNow) {
      if (curP.wasSaveSituation && !curP.blownSaveRecorded && curP.line.GS === 0) {
        curP.line.BS = (curP.line.BS ?? 0) + 1;
        curP.blownSaveRecorded = true;
      }
      if (runner.responsiblePitcherId !== curP.player.id) {
        if (respRt && respRt.wasSaveSituation && !respRt.blownSaveRecorded && respRt.line.GS === 0) {
          respRt.blownSaveRecorded = true;
        }
      }
    }
    const newLead: 'AWAY' | 'HOME' | 'TIE' =
      this.awayRuns > this.homeRuns ? 'AWAY' : this.homeRuns > this.awayRuns ? 'HOME' : 'TIE';
    if (newLead !== this.prevLeadSide) {
      if (newLead === 'AWAY') {
        this.awayGoAheadPitcherId = this.away.currentPitcher.player.id;
        this.homeLosingPitcherId = runner.responsiblePitcherId;
      } else if (newLead === 'HOME') {
        this.homeGoAheadPitcherId = this.home.currentPitcher.player.id;
        this.awayLosingPitcherId = runner.responsiblePitcherId;
      } else {
        this.awayGoAheadPitcherId = null;
        this.homeGoAheadPitcherId = null;
        this.awayLosingPitcherId = null;
        this.homeLosingPitcherId = null;
      }
      this.prevLeadSide = newLead;
    }

    this.pushLog(
      `${this.runnerName(runner)} 홈인! — ${this.teamName(this.awayTeam)} ${this.awayRuns} : ${this.homeRuns} ${this.teamName(this.homeTeam)}`,
      'score'
    );
    return this.checkWalkOff();
  }

  // ─────────────────────────────── User actions ───────────────────────────────

  setOffenseTactic(tactic: LiveOffenseTactic): LiveActionResult {
    if (this.phase !== 'PRE_PA' || !this.userIsBatting) return { ok: false, message: '공격 작전은 우리 팀 타석 직전에만 지시할 수 있습니다.' };
    const av = this.getTacticAvailability();
    const allowed =
      tactic === 'normal' ||
      tactic === 'contact' ||
      tactic === 'power' ||
      (tactic === 'hit_and_run' && av.hitAndRun) ||
      (tactic === 'sac_bunt' && av.sacBunt) ||
      (tactic === 'squeeze' && av.squeeze) ||
      (tactic === 'bunt_hit' && av.buntHit);
    if (!allowed) return { ok: false, message: '현재 주자·아웃카운트 상황에서는 지시할 수 없는 작전입니다.' };
    this.offenseTactic = tactic;
    this.version += 1;
    return { ok: true, message: `작전 지시: ${LIVE_TACTIC_LABEL[tactic]}` };
  }

  setDefenseAlignment(alignment: LiveDefenseAlignment): LiveActionResult {
    if (this.phase !== 'PRE_PA' || this.userIsBatting) return { ok: false, message: '수비 시프트는 우리 팀 수비 시에만 지시할 수 있습니다.' };
    this.defenseAlignment = alignment;
    this.version += 1;
    return { ok: true, message: `수비 지시: ${LIVE_ALIGNMENT_LABEL[alignment]}` };
  }

  setAutoManageUser(value: boolean): void {
    this.autoManageUser = value;
    this.pushLog(value ? 'AI 감독에게 작전·교체를 위임합니다' : '감독님이 직접 작전과 교체를 지휘합니다', 'system');
    this.version += 1;
  }

  setGreenLight(value: boolean): void {
    this.greenLight = value;
    this.version += 1;
  }

  orderSteal(target: 2 | 3): LiveActionResult {
    const av = this.getTacticAvailability();
    if ((target === 2 && !av.steal2) || (target === 3 && !av.steal3)) {
      return { ok: false, message: '지금은 도루를 지시할 수 없습니다.' };
    }
    const def = computeTeamDefenseMetrics(this.fieldingSide);
    const success = this.resolveSteal(target, def, 0.01);
    if (this.outs >= 3) {
      this.endHalf();
    } else {
      const keepTactic = this.offenseTactic;
      this.prepareNextPa();
      if (keepTactic === 'contact' || keepTactic === 'power') this.offenseTactic = keepTactic;
    }
    this.version += 1;
    return { ok: true, message: success ? `${target}루 도루 성공!` : '도루 실패' };
  }

  /**
   * 더블스틸
   * - 1·2루: 두 주자가 동시에 출발, 포수는 선행 주자(3루)를 노림. 선행 주자 세이프면 2·3루, 아웃이면 후행 주자만 2루 진루
   * - 1·3루: 1루 주자 도루 시 포수가 2루로 송구하면 3루 주자가 홈 쇄도 (송구하지 않으면 1루 주자만 2루 진루)
   */
  orderDoubleSteal(): LiveActionResult {
    const av = this.getTacticAvailability();
    if (!av.doubleSteal) return { ok: false, message: '지금은 더블스틸을 지시할 수 없습니다.' };
    const batSide = this.battingSide;
    const defSide = this.fieldingSide;
    const def = computeTeamDefenseMetrics(defSide);
    const pitcherRt = defSide.currentPitcher;
    const pitcherHold = num(pitcherRt.player.ootpRatings?.pitching?.holdRunner, 60);
    const catcher = defSide.activeLineup.find((s) => s.pos === 'C')?.player.name ?? '포수';
    const nameOf = (r: RunnerOnBase) => this.lookupPlayer(r.batterId)?.name ?? '주자';
    const creditSb = (r: RunnerOnBase) => {
      const line = batSide.batterMap.get(r.batterId);
      if (line) line.SB += 1;
    };
    let message: string;
    let walkOff = false;

    if (this.base2 && this.base1 && !this.base3) {
      const lead = this.base2;
      const trail = this.base1;
      const skill = lead.stealAbility * 0.6 + lead.speed * 0.4;
      const throwSkill = pitcherHold * 0.4 + def.catcherArm * 0.6;
      // 두 주자가 동시에 뛰어 수비 혼란 → 단독 3루 도루보다 약간 유리
      const success = clamp(0.7 + (skill - throwSkill) * 0.0045 + this.battingCoach.stealAdj, 0.45, 0.9);
      if (this.rng.next() < success) {
        creditSb(lead);
        creditSb(trail);
        this.base3 = lead;
        this.base2 = trail;
        this.base1 = null;
        this.pushLog(`더블스틸! ${nameOf(lead)}·${nameOf(trail)} 동시 스타트 … 모두 세이프! 2·3루`, 'good');
        this.setBanner('steal', '더블스틸 성공', `${nameOf(lead)} · ${nameOf(trail)}`, batSide.teamId);
        message = '더블스틸 성공! 2·3루';
      } else {
        creditSb(trail);
        this.outs += 1;
        this.virtualOutsWithoutError += 1;
        pitcherRt.line.outs += 1;
        this.base2 = trail;
        this.base1 = null;
        this.pushLog(`더블스틸 시도 … 포수 ${catcher}가 3루로 송구, ${nameOf(lead)} 아웃! ${nameOf(trail)}는 2루 진루 (${this.outs}아웃)`, 'bad');
        message = '더블스틸 실패 (선행 주자 아웃, 후행 주자 2루)';
      }
    } else if (this.base3 && this.base1 && !this.base2) {
      const runner3 = this.base3;
      const runner1 = this.base1;
      // 포수가 2루로 송구할 확률 (점수 차가 크거나 2아웃이면 더 쉽게 송구)
      const throwProb = clamp(0.5 + (this.outs === 1 ? 0.08 : 0), 0.35, 0.7);
      if (this.rng.next() >= throwProb) {
        creditSb(runner1);
        this.base2 = runner1;
        this.base1 = null;
        this.pushLog(`1·3루 더블스틸 작전 … 포수 ${catcher}가 2루 송구를 포기, ${nameOf(runner1)} 2루 도루 성공 (3루 주자 귀루)`, 'good');
        message = '포수가 송구하지 않아 1루 주자만 2루 진루';
      } else {
        const homeSkill = runner3.speed * 0.7 + runner3.stealAbility * 0.3;
        const homeSuccess = clamp(0.5 + (homeSkill - 60) * 0.006 - (def.catcherArm - 65) * 0.002, 0.28, 0.75);
        creditSb(runner1);
        this.base2 = runner1;
        this.base1 = null;
        this.base3 = null;
        if (this.rng.next() < homeSuccess) {
          creditSb(runner3);
          const slot = batSide.activeLineup[this.currentSlotIdx];
          const batterLine = slot ? batSide.batterMap.get(slot.player.id) : undefined;
          this.pushLog(`1·3루 더블스틸! 포수 ${catcher}의 2루 송구 틈에 3루 주자 ${nameOf(runner3)} 홈 쇄도 … 세이프! 득점`, 'score');
          this.setBanner('steal', '더블스틸 홈스틸 성공', nameOf(runner3), batSide.teamId);
          if (batterLine && this.recordRunScored(batSide, defSide, runner3, batterLine, false)) walkOff = true;
          message = '더블스틸로 홈 득점!';
        } else {
          this.outs += 1;
          this.virtualOutsWithoutError += 1;
          pitcherRt.line.outs += 1;
          this.pushLog(`1·3루 더블스틸 … 3루 주자 ${nameOf(runner3)} 홈 쇄도, 중계 플레이에 걸려 홈에서 아웃! (${this.outs}아웃)`, 'bad');
          message = '더블스틸 실패 (3루 주자 홈 아웃, 1루 주자 2루 진루)';
        }
      }
    } else {
      return { ok: false, message: '지금은 더블스틸을 지시할 수 없습니다.' };
    }

    if (walkOff) {
      this.concludeWalkOff();
    } else if (this.outs >= 3) {
      this.endHalf();
    } else {
      const keepTactic = this.offenseTactic;
      this.prepareNextPa();
      if (keepTactic === 'contact' || keepTactic === 'power') this.offenseTactic = keepTactic;
    }
    this.version += 1;
    return { ok: true, message };
  }

  intentionalWalk(): LiveActionResult {
    if (this.phase !== 'PRE_PA' || this.userIsBatting) return { ok: false, message: '고의사구는 우리 팀 수비 시에만 지시할 수 있습니다.' };
    const batSide = this.battingSide;
    const defSide = this.fieldingSide;
    const slotIdx = this.currentSlotIdx;
    const slot = batSide.activeLineup[slotIdx];
    if (!slot) return { ok: false, message: '타자 정보를 찾을 수 없습니다.' };
    const batterLine = batSide.batterMap.get(slot.player.id)!;
    batSide.nextSlotIdx = (batSide.nextSlotIdx + 1) % batSide.activeLineup.length;
    batterLine.PA += 1;
    batterLine.BB += 1;
    defSide.currentPitcher.line.BB += 1;
    const runsAreEarnedNow = !(this.errorOccurredThisInning && this.virtualOutsWithoutError >= 3);
    const runner = this.makeRunner(slot.player, defSide.currentPitcher.player.id, runsAreEarnedNow);
    this.playSeq += 1;
    this.scoredThisPa = [];
    this.lastPaPitches = [];
    this.lastPlay = { seq: this.playSeq, battedBall: null, scoredRunnerIds: [], isHit: false, isOut: false };
    this.pushLog(`자동 고의4구 — ${josa(slot.player.name, '을', '를')} 1루로 내보냅니다`, 'normal');
    const walkOff = this.forceAdvanceWith(runner, batterLine, true);
    this.lastPlay.scoredRunnerIds = [...this.scoredThisPa];
    if (walkOff) {
      this.concludeWalkOff();
    } else {
      this.prepareNextPa();
    }
    this.version += 1;
    return { ok: true, message: `${slot.player.name} 고의사구` };
  }

  changePitcher(relieverId: string): LiveActionResult {
    if (this.phase !== 'PRE_PA' || this.userIsBatting) return { ok: false, message: '투수 교체는 우리 팀 수비 시 타석 사이에만 가능합니다.' };
    const defSide = this.fieldingSide;
    const reliever = defSide.relieversPool.find((r) => r.id === relieverId);
    if (!reliever || defSide.usedPitcherIds.has(relieverId) || defSide.removedIds.has(relieverId)) return { ok: false, message: '등판할 수 없는 투수입니다.' };
    if (defSide.currentPitcher.line.PC === 0 && defSide.currentPitcher.line.outs === 0 && defSide.pitchers.length > 1) {
      return { ok: false, message: '방금 등판한 투수는 최소 한 타자를 상대해야 합니다.' };
    }
    const defScore = this.isHomeBatting ? this.awayRuns : this.homeRuns;
    const batScore = this.isHomeBatting ? this.homeRuns : this.awayRuns;
    const old = defSide.currentPitcher;
    defSide.usedPitcherIds.add(reliever.id);
    const rt: ActivePitcherRuntime = {
      player: reliever,
      line: createEmptyPitcherLine(reliever, false),
      enteredInning: this.inning,
      enteredScoreDiff: defScore - batScore,
      enteredRunnersCount: this.runnersCount(),
      wasSaveSituation: isSaveSituation(this.inning, defScore - batScore, this.runnersCount()),
      runsInCurrentInning: 0,
      blownSaveRecorded: false,
    };
    defSide.pitchers.push(rt);
    defSide.currentPitcher = rt;
    this.logPitchingChange(defSide, old, false);
    this.version += 1;
    return { ok: true, message: `투수 교체: ${old.player.name} → ${reliever.name}` };
  }

  pinchHit(benchId: string): LiveActionResult {
    if (this.phase !== 'PRE_PA' || !this.userIsBatting) return { ok: false, message: '대타는 우리 팀 타석 직전에만 기용할 수 있습니다.' };
    const batSide = this.battingSide;
    const slotIdx = this.currentSlotIdx;
    const curSlot = batSide.activeLineup[slotIdx];
    const sub = this.getAvailableBench(batSide).find((b) => b.id === benchId);
    if (!curSlot || !sub) return { ok: false, message: '기용할 수 없는 선수입니다.' };
    // 포수 타석: 비포수 대타도 백업 포수가 남아 있으면 허용 (다음 수비 때 백업 포수 자동 투입)
    if (curSlot.pos === 'C' && getPositionProficiency(sub, 'C') < 45 && !this.hasBackupCatcher(batSide, sub.id, curSlot.player.id)) {
      return { ok: false, message: `${sub.name} 선수는 포수 수비가 불가능해 포수 타순에 대타로 기용할 수 없습니다. (교체 투입할 포수 자원 없음)` };
    }
    batSide.removedIds.add(curSlot.player.id);
    batSide.benchPool = batSide.benchPool.filter((b) => b.id !== sub.id);
    batSide.activeLineup[slotIdx] = { player: sub, pos: curSlot.pos, slotIndex: slotIdx };
    if (!batSide.batterMap.has(sub.id)) {
      batSide.batterMap.set(sub.id, createEmptyBatterLine(sub, curSlot.pos, slotIdx + 1, false, this.inning, '대타', curSlot.player));
      batSide.batterOrder.push(sub.id);
    }
    batSide.substitutionNotes.push(`${this.inning}회 대타: ${curSlot.player.name} → ${sub.name} (감독 지시)`);
    this.pushLog(`[선수 교체] 대타 ${sub.name} — ${curSlot.player.name} 대신 타석에 들어섭니다`, 'sub');
    this.version += 1;
    return { ok: true, message: `대타 ${sub.name}` };
  }

  pinchRun(base: 1 | 2 | 3, benchId: string): LiveActionResult {
    if (this.phase !== 'PRE_PA' || !this.userIsBatting) return { ok: false, message: '대주자는 우리 팀 공격 시에만 기용할 수 있습니다.' };
    const batSide = this.battingSide;
    const runner = base === 1 ? this.base1 : base === 2 ? this.base2 : this.base3;
    if (!runner) return { ok: false, message: `${base}루에 주자가 없습니다.` };
    const runnerSlotIdx = batSide.activeLineup.findIndex((s) => s.player.id === runner.batterId);
    const sub = this.getAvailableBench(batSide).find((b) => b.id === benchId);
    if (runnerSlotIdx < 0 || !sub) return { ok: false, message: '기용할 수 없는 선수입니다.' };
    const runnerSlot = batSide.activeLineup[runnerSlotIdx];
    if (runnerSlot.pos === 'C' && getPositionProficiency(sub, 'C') < 45 && !this.hasBackupCatcher(batSide, sub.id, runnerSlot.player.id)) {
      return { ok: false, message: `${sub.name} 선수는 포수 수비가 불가능해 포수 주자의 대주자로 기용할 수 없습니다. (교체 투입할 포수 자원 없음)` };
    }
    const subSkills = getBatterSkills(sub, 0, 0);
    batSide.removedIds.add(runnerSlot.player.id);
    batSide.benchPool = batSide.benchPool.filter((b) => b.id !== sub.id);
    batSide.activeLineup[runnerSlotIdx] = { player: sub, pos: runnerSlot.pos, slotIndex: runnerSlotIdx };
    if (!batSide.batterMap.has(sub.id)) {
      batSide.batterMap.set(sub.id, createEmptyBatterLine(sub, runnerSlot.pos, runnerSlotIdx + 1, false, this.inning, '대주자', runnerSlot.player));
      batSide.batterOrder.push(sub.id);
    }
    const newRunner: RunnerOnBase = {
      ...runner,
      batterId: sub.id,
      speed: subSkills.speed,
      stealTendency: subSkills.stealTendency,
      stealAbility: subSkills.stealAbility,
      baserunning: subSkills.baserunning,
    };
    if (base === 1) this.base1 = newRunner;
    else if (base === 2) this.base2 = newRunner;
    else this.base3 = newRunner;
    batSide.substitutionNotes.push(`${this.inning}회 대주자: ${runnerSlot.player.name} → ${sub.name} (${base}루 · 감독 지시)`);
    this.pushLog(`[선수 교체] ${base}루 대주자 ${sub.name} — ${josa(runnerSlot.player.name, '과', '와')} 교체`, 'sub');
    this.version += 1;
    return { ok: true, message: `대주자 ${sub.name}` };
  }

  /** 현재 타석(포수 자리)에 이 벤치 선수를 대타로 쓰면 다음 수비 때 백업 포수가 필요한지 */
  getPinchHitCatcherStatus(benchId: string): 'OK' | 'NEEDS_BACKUP_CATCHER' | 'BLOCKED' {
    const side = this.battingSide;
    const slot = side.activeLineup[this.currentSlotIdx];
    const sub = this.getAvailableBench(side).find((b) => b.id === benchId);
    if (!slot || !sub || slot.pos !== 'C' || getPositionProficiency(sub, 'C') >= 45) return 'OK';
    return this.hasBackupCatcher(side, sub.id, slot.player.id) ? 'NEEDS_BACKUP_CATCHER' : 'BLOCKED';
  }

  /** 교체 선수(subId)·빠지는 선수(outId)를 제외하고 포수 수비가 가능한 야수가 라인업 또는 벤치에 있는지 */
  private hasBackupCatcher(side: SideRuntime, subId: string, outId: string): boolean {
    const inLineup = side.activeLineup.some(
      (s) => s.player.id !== outId && s.pos !== 'C' && s.pos !== 'DH' && s.pos !== 'SP' && getPositionProficiency(s.player, 'C') >= 45
    );
    if (inLineup) return true;
    return this.getAvailableBench(side).some((b) => b.id !== subId && getPositionProficiency(b, 'C') >= 45);
  }

  private setSlotPosition(side: SideRuntime, slotIdx: number, pos: Position): void {
    const slot = side.activeLineup[slotIdx];
    slot.pos = pos;
    const line = side.batterMap.get(slot.player.id);
    if (line) line.position = pos;
  }

  /**
   * 수비 시작 시 위치 정비: 포수 공백을 우선 해결하고, 두 야수의 위치를 맞바꿔 숙련도 합이 크게 오르면 교환한다.
   * (지명타자 슬롯은 대상 아님)
   */
  private realignDefense(side: SideRuntime): void {
    const notes: string[] = [];
    const fielders = () =>
      side.activeLineup.map((s, i) => ({ s, i })).filter((x) => x.s.pos !== 'DH' && x.s.pos !== 'SP');
    // 1) 포수 공백: 라인업 내 포수 가능자와 교환 → 없으면 벤치 포수 대수비
    const cIdx = side.activeLineup.findIndex((s) => s.pos === 'C');
    if (cIdx >= 0 && getPositionProficiency(side.activeLineup[cIdx].player, 'C') < 45) {
      const cand = fielders()
        .filter((x) => x.i !== cIdx && getPositionProficiency(x.s.player, 'C') >= 45)
        .sort((a, b) => getPositionProficiency(b.s.player, 'C') - getPositionProficiency(a.s.player, 'C'))[0];
      if (cand) {
        const otherPos = cand.s.pos;
        this.setSlotPosition(side, cand.i, 'C');
        this.setSlotPosition(side, cIdx, otherPos);
        notes.push(`${cand.s.player.name} 포수 · ${side.activeLineup[cIdx].player.name} ${LIVE_POSITION_LABEL[otherPos] ?? otherPos}`);
      } else {
        const benchC = this.getAvailableBench(side)
          .filter((b) => getPositionProficiency(b, 'C') >= 45)
          .sort((a, b) => getPositionProficiency(b, 'C') - getPositionProficiency(a, 'C'))[0];
        if (benchC) {
          const out = side.activeLineup[cIdx];
          side.removedIds.add(out.player.id);
          side.benchPool = side.benchPool.filter((b) => b.id !== benchC.id);
          side.activeLineup[cIdx] = { player: benchC, pos: 'C', slotIndex: cIdx };
          if (!side.batterMap.has(benchC.id)) {
            side.batterMap.set(benchC.id, createEmptyBatterLine(benchC, 'C', cIdx + 1, false, this.inning, '대수비', out.player));
            side.batterOrder.push(benchC.id);
          }
          side.substitutionNotes.push(`${this.inning}회 대수비: ${out.player.name} → ${benchC.name} (C · 포수 공백 해소)`);
          notes.push(`대수비 포수 ${benchC.name} 투입 (${out.player.name} 교체)`);
        }
      }
    }
    // 2) 위치 맞교환으로 숙련도 개선 (포수 슬롯은 포수 가능자끼리만)
    for (let iter = 0; iter < 6; iter++) {
      let best: { a: number; b: number; gain: number } | null = null;
      const fs = fielders();
      for (let x = 0; x < fs.length; x++) {
        for (let y = x + 1; y < fs.length; y++) {
          const A = fs[x];
          const B = fs[y];
          if ((A.s.pos === 'C' || B.s.pos === 'C')) {
            const newCatcher = A.s.pos === 'C' ? B.s.player : A.s.player;
            if (getPositionProficiency(newCatcher, 'C') < 45) continue;
          }
          const cur = getPositionProficiency(A.s.player, A.s.pos) + getPositionProficiency(B.s.player, B.s.pos);
          const swapped = getPositionProficiency(A.s.player, B.s.pos) + getPositionProficiency(B.s.player, A.s.pos);
          const gain = swapped - cur;
          if (gain >= 15 && (!best || gain > best.gain)) best = { a: A.i, b: B.i, gain };
        }
      }
      if (!best) break;
      const posA = side.activeLineup[best.a].pos;
      const posB = side.activeLineup[best.b].pos;
      this.setSlotPosition(side, best.a, posB);
      this.setSlotPosition(side, best.b, posA);
      notes.push(
        `${side.activeLineup[best.a].player.name} ${LIVE_POSITION_LABEL[posB] ?? posB} ↔ ${side.activeLineup[best.b].player.name} ${LIVE_POSITION_LABEL[posA] ?? posA}`
      );
    }
    if (notes.length > 0) {
      this.pushLog(`[수비 위치 변경] ${this.teamName(side.teamId)} — ${notes.join(' · ')}`, 'sub');
      if (side === this.userSide) {
        this.defenseChangeNotice = { seq: (this.defenseChangeNotice?.seq ?? 0) + 1, text: notes.join(' · ') };
      }
    }
  }

  /**
   * 지명타자 해제: 지명타자가 수비에 들어가면 그 자리 야수는 교체 아웃되고, 투수가 그 타순에서 타격합니다. (KBO 규정)
   */
  moveDhToField(dhSlot: number, fieldSlot: number): LiveActionResult {
    if (this.phase !== 'PRE_PA') return { ok: false, message: '수비 위치 변경은 타석 사이에만 가능합니다.' };
    const side = this.userSide;
    const D = side.activeLineup[dhSlot];
    const F = side.activeLineup[fieldSlot];
    if (!D || !F || D.pos !== 'DH' || F.pos === 'DH' || F.pos === 'SP') return { ok: false, message: '지명타자와 수비 위치를 선택하세요.' };
    if (F.pos === 'C' && getPositionProficiency(D.player, 'C') < 45) {
      return { ok: false, message: `${D.player.name} 선수는 포수 수비가 불가능합니다.` };
    }
    const pitcher = side.currentPitcher.player;
    const fieldPos = F.pos;
    this.setSlotPosition(side, dhSlot, fieldPos);
    side.removedIds.add(F.player.id);
    side.activeLineup[fieldSlot] = { player: pitcher, pos: 'SP', slotIndex: fieldSlot };
    if (!side.batterMap.has(pitcher.id)) {
      side.batterMap.set(pitcher.id, createEmptyBatterLine(pitcher, 'SP', fieldSlot + 1, false, this.inning, '대수비', F.player));
      side.batterOrder.push(pitcher.id);
    }
    side.substitutionNotes.push(
      `${this.inning}회 지명타자 해제: ${D.player.name} ${fieldPos} 수비 · ${F.player.name} 교체 · 투수 ${pitcher.name} ${fieldSlot + 1}번 타순`
    );
    this.pushLog(
      `[지명타자 해제] ${D.player.name} ${LIVE_POSITION_LABEL[fieldPos] ?? fieldPos} 수비 투입 — ${F.player.name} 교체, 투수 ${josa(pitcher.name, '이', '가')} ${fieldSlot + 1}번 타순에서 타격합니다`,
      'sub'
    );
    this.version += 1;
    return { ok: true, message: `지명타자 해제: ${D.player.name} ${fieldPos}` };
  }

  /** 지명타자 해제 후 투수가 바뀌면 투수 타순 자리를 현재 투수로 자동 갱신 */
  private syncPitcherBattingSlot(side: SideRuntime): void {
    const idx = side.activeLineup.findIndex((s) => s.pos === 'SP');
    if (idx < 0) return;
    const slot = side.activeLineup[idx];
    const cur = side.currentPitcher.player;
    // 대타로 들어온 야수가 투수 타순에 있으면 그대로 두고, 투수가 바뀐 경우에만 교체
    if (slot.player.id === cur.id || slot.player.role !== '투수' || !side.usedPitcherIds.has(slot.player.id)) return;
    side.removedIds.add(slot.player.id);
    side.activeLineup[idx] = { player: cur, pos: 'SP', slotIndex: idx };
    if (!side.batterMap.has(cur.id)) {
      side.batterMap.set(cur.id, createEmptyBatterLine(cur, 'SP', idx + 1, false, this.inning, '대수비', slot.player));
      side.batterOrder.push(cur.id);
    }
  }
  /** 사용자 구단 두 야수의 수비 위치 맞교환 (지명타자 제외, 포수는 포수 가능자만) */
  swapDefensivePositions(slotA: number, slotB: number): LiveActionResult {
    if (this.phase !== 'PRE_PA') return { ok: false, message: '수비 위치 변경은 타석 사이에만 가능합니다.' };
    const side = this.userSide;
    const A = side.activeLineup[slotA];
    const B = side.activeLineup[slotB];
    if (!A || !B || slotA === slotB) return { ok: false, message: '교환할 두 선수를 선택하세요.' };
    if (A.pos === 'DH' || B.pos === 'DH') return this.moveDhToField(A.pos === 'DH' ? slotA : slotB, A.pos === 'DH' ? slotB : slotA);
    if (A.pos === 'SP' || B.pos === 'SP') return { ok: false, message: '타순에 들어간 투수는 수비 위치를 바꿀 수 없습니다.' };
    const newCatcher = A.pos === 'C' ? B.player : B.pos === 'C' ? A.player : null;
    if (newCatcher && getPositionProficiency(newCatcher, 'C') < 45) {
      return { ok: false, message: `${newCatcher.name} 선수는 포수 수비가 불가능합니다.` };
    }
    const posA = A.pos;
    const posB = B.pos;
    this.setSlotPosition(side, slotA, posB);
    this.setSlotPosition(side, slotB, posA);
    side.substitutionNotes.push(`${this.inning}회 수비 위치 변경: ${A.player.name} ${posB} ↔ ${B.player.name} ${posA}`);
    this.pushLog(
      `[수비 위치 변경] ${A.player.name} ${LIVE_POSITION_LABEL[posB] ?? posB} ↔ ${B.player.name} ${LIVE_POSITION_LABEL[posA] ?? posA}`,
      'sub'
    );
    this.version += 1;
    return { ok: true, message: `수비 위치 변경: ${A.player.name} ↔ ${B.player.name}` };
  }
  defensiveSub(slotIdx: number, benchId: string): LiveActionResult {
    if (this.phase !== 'PRE_PA' || this.userIsBatting) return { ok: false, message: '대수비는 우리 팀 수비 시 타석 사이에만 가능합니다.' };
    const defSide = this.fieldingSide;
    const slot = defSide.activeLineup[slotIdx];
    const sub = this.getAvailableBench(defSide).find((b) => b.id === benchId);
    if (!slot || !sub) return { ok: false, message: '기용할 수 없는 선수입니다.' };
    if (slot.pos === 'DH') return { ok: false, message: '지명타자는 대수비 대상이 아닙니다.' };
    if (slot.pos === 'SP') return { ok: false, message: '투수는 투수 교체로 바꿔 주세요.' };
    if (slot.pos === 'C' && getPositionProficiency(sub, 'C') < 45) {
      return { ok: false, message: `${sub.name} 선수는 포수 수비가 불가능합니다.` };
    }
    defSide.removedIds.add(slot.player.id);
    defSide.benchPool = defSide.benchPool.filter((b) => b.id !== sub.id);
    defSide.activeLineup[slotIdx] = { player: sub, pos: slot.pos, slotIndex: slotIdx };
    if (!defSide.batterMap.has(sub.id)) {
      defSide.batterMap.set(sub.id, createEmptyBatterLine(sub, slot.pos, slotIdx + 1, false, this.inning, '대수비', slot.player));
      defSide.batterOrder.push(sub.id);
    }
    defSide.substitutionNotes.push(`${this.inning}회 대수비: ${slot.player.name} → ${sub.name} (${slot.pos} · 감독 지시)`);
    this.pushLog(`[선수 교체] 대수비 ${sub.name} — ${LIVE_POSITION_LABEL[slot.pos] ?? slot.pos} ${josa(slot.player.name, '과', '와')} 교체`, 'sub');
    this.version += 1;
    return { ok: true, message: `대수비 ${sub.name}` };
  }

  // ─────────────────────────────── Result ───────────────────────────────

  getResult(): RealisticGameSimResult {
    if (this.phase !== 'FINAL') throw new Error('경기가 아직 끝나지 않았습니다.');
    if (this.finalizedResult) return this.finalizedResult;
    const awayBatters = this.away.batterOrder.map((id) => this.away.batterMap.get(id)!);
    const homeBatters = this.home.batterOrder.map((id) => this.home.batterMap.get(id)!);
    const awayHits = awayBatters.reduce((s, b) => s + b.H, 0);
    const homeHits = homeBatters.reduce((s, b) => s + b.H, 0);
    const awayHbp = awayBatters.reduce((s, b) => s + (b.HBP ?? 0), 0);
    const homeHbp = homeBatters.reduce((s, b) => s + (b.HBP ?? 0), 0);
    this.finalizePitchingDecisions(
      this.away,
      this.awayRuns > this.homeRuns,
      this.awayRuns < this.homeRuns,
      this.awayGoAheadPitcherId,
      this.awayLosingPitcherId,
      this.homeRuns,
      homeHits,
      homeHbp
    );
    this.finalizePitchingDecisions(
      this.home,
      this.homeRuns > this.awayRuns,
      this.homeRuns < this.awayRuns,
      this.homeGoAheadPitcherId,
      this.homeLosingPitcherId,
      this.awayRuns,
      awayHits,
      awayHbp
    );
    this.finalizedResult = {
      awayInnings: [...this.awayInnings],
      homeInnings: [...this.homeInnings],
      awayRuns: this.awayRuns,
      homeRuns: this.homeRuns,
      awayHits,
      homeHits,
      awayErrors: this.away.errors,
      homeErrors: this.home.errors,
      awayBatters,
      homeBatters,
      awayPitchers: this.away.pitchers.map((p) => p.line),
      homePitchers: this.home.pitchers.map((p) => p.line),
      awayInGameInjuredIds: [],
      homeInGameInjuredIds: [],
      substitutionNotes: [
        '실시간 중계 · 감독 모드 경기',
        ...this.away.substitutionNotes,
        ...this.home.substitutionNotes,
      ],
      isWalkOff: this.isWalkOff,
      isCalledGame: false,
    };
    return this.finalizedResult;
  }

  private finalizePitchingDecisions(
    side: SideRuntime,
    won: boolean,
    lost: boolean,
    goAheadPitcherId: string | null,
    losingPitcherId: string | null,
    oppRuns: number,
    oppHits: number,
    oppHbp: number
  ): void {
    if (side.pitchers.length === 0) return;
    const starterRt = side.pitchers[0];
    const starter = starterRt.line;
    const isCompleteGame = side.pitchers.length === 1;
    if (starter.outs >= 18 && starter.ER <= 3) starter.QS = 1;
    if (starter.outs >= 21 && starter.ER <= 3) starter.QSP = 1;
    const minCompleteGameOuts = 24;
    const minStarterWinOuts = 15;
    if (isCompleteGame && starter.outs >= minCompleteGameOuts) {
      starter.CG = 1;
      if (won && oppRuns === 0 && starter.outs >= 27) {
        starter.SHO = 1;
        if (oppHits === 0) {
          starter.NH = 1;
          if (starter.BB === 0 && oppHbp === 0 && side.errors === 0) starter.PG = 1;
        }
      }
    }
    let winRt: ActivePitcherRuntime | undefined;
    let lossRt: ActivePitcherRuntime | undefined;
    if (won) {
      if (goAheadPitcherId) {
        const cand = side.pitchers.find((p) => p.player.id === goAheadPitcherId);
        if (cand && (cand.line.GS === 0 || cand.line.outs >= minStarterWinOuts)) winRt = cand;
      }
      if (!winRt) {
        if (starter.outs >= minStarterWinOuts) winRt = starterRt;
        else {
          winRt =
            side.pitchers
              .slice(1)
              .sort((a, b) => b.line.outs - b.line.ER * 3 - (a.line.outs - a.line.ER * 3))[0] ?? starterRt;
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
      if (finalRt !== winRt && finalRt.line.GS === 0 && !finalRt.blownSaveRecorded && qualifiesOfficialSave) {
        finalRt.line.SV = 1;
      }
    } else if (lost) {
      lossRt =
        (losingPitcherId ? side.pitchers.find((p) => p.player.id === losingPitcherId) : undefined) ??
        side.pitchers[side.pitchers.length - 1];
      lossRt.line.L = 1;
    }
    for (let i = 1; i < side.pitchers.length - 1; i++) {
      const midRt = side.pitchers[i];
      if (midRt !== winRt && midRt !== lossRt && midRt.wasSaveSituation && !midRt.blownSaveRecorded && midRt.line.outs >= 1) {
        midRt.line.HLD = 1;
      }
    }
  }

  // ─────────────────────────────── Pitch generation ───────────────────────────────

  private getRepertoire(p: Player): { name: PitchTypeName; weight: number }[] {
    const cached = this.repertoireCache.get(p.id);
    if (cached) return cached;
    let list: { name: PitchTypeName; weight: number }[] = [];
    const op = p.ootpRatings?.pitching?.pitches;
    if (op && op.length > 0) {
      list = op.map((x) => ({ name: x.name, weight: Math.max(3, num(x.usagePct, 10)) }));
    } else if (p.pitchRepertoire?.pitches && p.pitchRepertoire.pitches.length > 0) {
      list = p.pitchRepertoire.pitches.map((x) => ({ name: x.name, weight: Math.max(3, num(x.usagePct, 10)) }));
    }
    if (list.length === 0) {
      list = [
        { name: '포심', weight: 52 },
        { name: '슬라이더', weight: 24 },
        { name: '체인지업', weight: 14 },
        { name: '커브', weight: 10 },
      ];
    }
    if (!list.some((x) => FASTBALL_TYPES.has(x.name))) list.push({ name: '포심', weight: 30 });
    this.repertoireCache.set(p.id, list);
    return list;
  }

  private getVelocity(p: Player): { avg: number; max: number } {
    const avg = num(
      p.ootpRatings?.pitching?.avgVelocityKmh,
      num(p.pitchRepertoire?.avgVelocityKmh, p.pitchRole === '선발' || p.position === 'SP' ? 143 : 145)
    );
    const max = num(p.ootpRatings?.pitching?.maxVelocityKmh, num(p.pitchRepertoire?.maxVelocityKmh, avg + 5));
    return { avg: clamp(avg, 118, 160), max: clamp(Math.max(max, avg + 1), 120, 165) };
  }

  private pickPitchType(
    pitcher: Player,
    balls: number,
    strikes: number,
    intent: 'normal' | 'putaway' | 'fastball'
  ): PitchTypeName {
    const rep = this.getRepertoire(pitcher);
    const weights = rep.map((x) => {
      const isFb = FASTBALL_TYPES.has(x.name);
      let w = x.weight;
      if (isFb) w *= clamp(1 + 0.25 * (balls - strikes), 0.45, 1.9);
      else w *= clamp(1 + 0.22 * (strikes - balls), 0.45, 1.8);
      if (intent === 'putaway' && !isFb) w *= 1.45;
      if (intent === 'fastball' && isFb) w *= 2.2;
      return w;
    });
    return weightedPick(this.rng, rep.map((x) => x.name), weights);
  }

  private pitchVelocity(pitcher: Player, type: PitchTypeName, pitchCount: number, isStarter: boolean): number {
    const { avg, max } = this.getVelocity(pitcher);
    const fresh = isStarter ? 85 : 22;
    const fatigueDrop = Math.min(3.5, Math.max(0, pitchCount - fresh) * 0.05);
    const noise = (this.rng.next() + this.rng.next() - 1) * 2.4;
    const trained = pitcher.ootpRatings?.pitching?.pitches.find((x) => x.name === type)?.detail?.veloKmh ?? 0;
    const extra = trained + getDevelopmentPitchingEdge(pitcher, isStarter).veloKmh;
    const cap = max + Math.max(0, extra);
    let v = avg + VELO_OFFSET[type] + extra + noise - fatigueDrop;
    if (type === '포심') v = Math.min(v + (this.rng.next() < 0.08 ? 2.5 : 0), cap);
    return Math.round(clamp(v, 95, cap));
  }

  private pitchLocation(result: LivePitchResult, type: PitchTypeName, batterIsLefty: boolean): { x: number; y: number } {
    const r = () => this.rng.next();
    const insideSign = batterIsLefty ? 1 : -1;
    const isFb = FASTBALL_TYPES.has(type);
    const jitter = (a: number, b: number) => a + (b - a) * r();
    switch (result) {
      case 'ball': {
        const region = weightedPick(this.rng, ['low', 'high', 'in', 'away'] as const, isFb ? [18, 32, 22, 28] : [46, 8, 14, 32]);
        if (region === 'low') return { x: jitter(-1.1, 1.1), y: jitter(-1.65, -1.1) };
        if (region === 'high') return { x: jitter(-1.1, 1.1), y: jitter(1.1, 1.6) };
        if (region === 'in') return { x: insideSign * jitter(1.1, 1.55), y: jitter(-1.1, 1.1) };
        return { x: -insideSign * jitter(1.1, 1.6), y: jitter(-1.15, 1.0) };
      }
      case 'called_strike': {
        const edge = r() < 0.62;
        if (edge) {
          const horizontal = r() < 0.55;
          return horizontal
            ? { x: (r() < 0.5 ? 1 : -1) * jitter(0.62, 0.98), y: jitter(-0.9, 0.9) }
            : { x: jitter(-0.9, 0.9), y: (r() < 0.5 ? 1 : -1) * jitter(0.62, 0.97) };
        }
        return { x: jitter(-0.6, 0.6), y: jitter(-0.6, 0.6) };
      }
      case 'swinging_strike': {
        if (!isFb && r() < 0.6) return { x: jitter(-0.9, 0.9) - insideSign * 0.25, y: jitter(-1.55, -0.85) };
        if (isFb && r() < 0.45) return { x: jitter(-0.8, 0.8), y: jitter(0.75, 1.4) };
        return { x: jitter(-0.95, 0.95), y: jitter(-0.95, 0.95) };
      }
      case 'foul':
      case 'bunt_foul':
        return { x: jitter(-1.15, 1.15), y: jitter(-1.15, 1.15) };
      case 'in_play':
        return { x: jitter(-0.92, 0.92), y: jitter(-0.92, 0.85) };
      case 'hbp':
        return { x: insideSign * jitter(1.65, 1.95), y: jitter(-0.4, 0.9) };
      default:
        return { x: 0, y: 0 };
    }
  }

  private buildCountPath(b: number, s: number, extraFouls: number): CountToken[] {
    const toks: CountToken[] = [...Array(b).fill('B'), ...Array(s).fill('S')] as CountToken[];
    const shuffled = this.rng.shuffle(toks);
    if (s >= 2 && extraFouls > 0) {
      let cnt = 0;
      let idx = -1;
      for (let i = 0; i < shuffled.length; i++) {
        if (shuffled[i] === 'S') {
          cnt += 1;
          if (cnt === 2) {
            idx = i;
            break;
          }
        }
      }
      for (let k = 0; k < extraFouls; k++) {
        const pos = this.rng.int(idx + 1, shuffled.length);
        shuffled.splice(pos, 0, 'F2');
      }
    }
    return shuffled;
  }

  private generatePitchSequence(pa: PaPlan, pitcher: Player): LivePitch[] {
    const rng = this.rng;
    let b = 0;
    let s = 0;
    let extra = 0;
    let terminal: LivePitchResult;
    const isBunt = pa.cls === 'SAC_BUNT' || pa.cls === 'SQUEEZE' || pa.cls === 'BUNT_HIT';
    switch (pa.cls) {
      case 'SO': {
        b = weightedPick(rng, [0, 1, 2, 3], [30, 32, 24, 14]);
        s = 2;
        extra = geometricCount(rng, 0.26, 4);
        const lookingProb = clamp(0.27 + (pa.pSkill.control - 60) * 0.003, 0.15, 0.42);
        terminal = rng.next() < lookingProb ? 'called_strike' : 'swinging_strike';
        break;
      }
      case 'BB':
        b = 3;
        s = weightedPick(rng, [0, 1, 2], [22, 36, 42]);
        extra = s === 2 ? geometricCount(rng, 0.25, 3) : 0;
        terminal = 'ball';
        break;
      case 'HBP':
        b = weightedPick(rng, [0, 1, 2, 3], [42, 28, 18, 12]);
        s = weightedPick(rng, [0, 1, 2], [45, 33, 22]);
        terminal = 'hbp';
        break;
      default: {
        if (isBunt) {
          const st = weightedPick(rng, ['00', '01', '10'] as const, [55, 25, 20]);
          b = st === '10' ? 1 : 0;
          s = st === '01' ? 1 : 0;
        } else {
          const states: [number, number, number][] = [
            [0, 0, 13],
            [1, 0, 9],
            [0, 1, 11],
            [1, 1, 12],
            [2, 0, 4],
            [2, 1, 8],
            [0, 2, 8],
            [1, 2, 12],
            [2, 2, 11],
            [3, 0, 0.5],
            [3, 1, 3],
            [3, 2, 7.5],
          ];
          const pick = weightedPick(rng, states, states.map((x) => x[2]));
          b = pick[0];
          s = pick[1];
          extra = s === 2 ? geometricCount(rng, 0.15, 3) : 0;
        }
        terminal = 'in_play';
      }
    }

    const tokens = this.buildCountPath(b, s, extra);
    const pitches: LivePitch[] = [];
    let balls = 0;
    let strikes = 0;
    const basePc = pa.pitcherRt.line.PC;
    const isStarter = pa.pitcherRt.line.GS === 1;
    const mk = (result: LivePitchResult, intent: 'normal' | 'putaway' | 'fastball'): LivePitch => {
      const type = this.pickPitchType(pitcher, balls, strikes, intent);
      const velo = this.pitchVelocity(pitcher, type, basePc + pitches.length, isStarter);
      const loc = this.pitchLocation(result, type, pa.batterIsLefty);
      if (result === 'ball') balls += 1;
      else if (result === 'called_strike' || result === 'swinging_strike') strikes += 1;
      else if ((result === 'foul' || result === 'bunt_foul') && strikes < 2) strikes += 1;
      const label =
        result === 'ball'
          ? '볼'
          : result === 'called_strike'
          ? '스트라이크'
          : result === 'swinging_strike'
          ? '헛스윙'
          : result === 'foul'
          ? '파울'
          : result === 'bunt_foul'
          ? '번트 파울'
          : result === 'hbp'
          ? '몸에 맞는 볼'
          : '타격';
      this.pitchIdSeq += 1;
      return {
        id: this.pitchIdSeq,
        paSeq: pitches.length + 1,
        pitchType: type,
        velocityKmh: velo,
        x: Number(loc.x.toFixed(3)),
        y: Number(loc.y.toFixed(3)),
        result,
        balls,
        strikes,
        label,
      };
    };

    for (const tok of tokens) {
      if (tok === 'B') {
        pitches.push(mk('ball', 'normal'));
      } else if (tok === 'F2') {
        pitches.push(mk('foul', 'normal'));
      } else if (isBunt) {
        pitches.push(mk(rng.next() < 0.6 ? 'bunt_foul' : 'called_strike', 'normal'));
      } else {
        const roll = rng.next();
        pitches.push(mk(roll < 0.4 ? 'called_strike' : roll < 0.64 ? 'swinging_strike' : 'foul', 'normal'));
      }
    }
    const intent: 'normal' | 'putaway' | 'fastball' =
      pa.cls === 'SO' && terminal === 'swinging_strike' ? 'putaway' : pa.cls === 'HBP' || pa.cls === 'HR' ? 'fastball' : 'normal';
    pitches.push(mk(terminal, intent));
    return pitches;
  }

  // ─────────────────────────────── Batted balls ───────────────────────────────

  private pickSprayDeg(pa: PaPlan, pullBoost = 1): number {
    const prof = pa.batter.battingProfile;
    const pull = num(prof?.pullPct, 40) * pullBoost;
    const center = num(prof?.centerPct, 35);
    const oppo = num(prof?.oppoPct, 25);
    const zone = weightedPick(this.rng, ['pull', 'center', 'oppo'] as const, [pull, center, oppo]);
    const raw = zone === 'pull' ? -15 - this.rng.next() * 29 : zone === 'center' ? -15 + this.rng.next() * 30 : 15 + this.rng.next() * 29;
    return Math.round(pa.batterIsLefty ? -raw : raw);
  }

  private groundFielder(spray: number): string {
    if (spray <= -25) return '3B';
    if (spray <= -5) return 'SS';
    if (spray < 5) return this.rng.next() < 0.3 ? 'P' : spray < 0 ? 'SS' : '2B';
    if (spray < 25) return '2B';
    return '1B';
  }

  private airFielder(spray: number, distance: number): string {
    if (distance < 45) {
      if (distance < 18) return 'C';
      if (spray <= -25) return '3B';
      if (spray <= -5) return 'SS';
      if (spray < 5) return this.rng.next() < 0.5 ? 'SS' : '2B';
      if (spray < 25) return '2B';
      return '1B';
    }
    if (spray < -15) return 'LF';
    if (spray <= 15) return 'CF';
    return 'RF';
  }

  private makeBattedBall(
    pa: PaPlan,
    outcome: LiveBattedBall['outcome'],
    forcedKind?: LiveBattedKind
  ): LiveBattedBall {
    const rng = this.rng;
    const power = pa.bSkill.hrPower;
    const range = (a: number, b: number) => a + (b - a) * rng.next();
    let kind: LiveBattedKind = forcedKind ?? 'line';
    let spray = 0;
    let dist = 0;
    let ev = 0;
    let la = 0;
    let fielder: string | null = null;
    switch (outcome) {
      case 'hr':
        kind = rng.next() < 0.22 ? 'line' : 'fly';
        spray = this.pickSprayDeg(pa, 1.7);
        dist = Math.round(clamp(range(106, 122) + (power - 60) * 0.45 + rng.next() * 10, 103, 145));
        ev = Math.round(range(159, 176) + (power - 70) * 0.15);
        la = Math.round(kind === 'line' ? range(20, 25) : range(26, 36));
        break;
      case 'hit3':
        kind = rng.next() < 0.5 ? 'line' : 'fly';
        spray = rng.next() < 0.7 ? Math.round((rng.next() < 0.5 ? -1 : 1) * range(16, 30)) : Math.round((rng.next() < 0.5 ? -1 : 1) * range(36, 43));
        dist = Math.round(range(98, 118));
        ev = Math.round(range(150, 170));
        la = Math.round(range(14, 28));
        break;
      case 'hit2': {
        const r = rng.next();
        kind = r < 0.55 ? 'line' : r < 0.85 ? 'fly' : 'ground';
        if (kind === 'ground') spray = Math.round((rng.next() < 0.5 ? -1 : 1) * range(38, 44));
        else spray = rng.next() < 0.65 ? Math.round((rng.next() < 0.5 ? -1 : 1) * range(12, 30)) : this.pickSprayDeg(pa);
        dist = Math.round(kind === 'ground' ? range(70, 90) : range(82, 106));
        ev = Math.round(range(146, 168));
        la = Math.round(kind === 'ground' ? range(2, 8) : kind === 'line' ? range(12, 22) : range(24, 34));
        break;
      }
      case 'hit1': {
        const r = rng.next();
        kind = forcedKind ?? (r < 0.45 ? 'ground' : r < 0.85 ? 'line' : 'fly');
        if (kind === 'bunt') {
          spray = Math.round((rng.next() < 0.6 ? -1 : 1) * range(18, 38));
          dist = Math.round(range(12, 22));
          ev = Math.round(range(55, 75));
          la = Math.round(range(-10, 0));
          break;
        }
        spray = this.pickSprayDeg(pa);
        if (kind === 'ground') {
          const gaps = [-19, 0, 19, -38, 38];
          spray = gaps[Math.floor(rng.next() * (rng.next() < 0.85 ? 3 : 5))] + Math.round(range(-4, 4));
        }
        dist = Math.round(kind === 'ground' ? range(46, 62) : kind === 'line' ? range(52, 72) : range(44, 60));
        ev = Math.round(kind === 'fly' ? range(105, 128) : range(128, 162));
        la = Math.round(kind === 'ground' ? range(-4, 6) : kind === 'line' ? range(10, 18) : range(28, 42));
        break;
      }
      case 'dp':
        kind = 'ground';
        spray = Math.round(range(-30, 22));
        fielder = this.groundFielder(spray);
        dist = Math.round(range(26, 36));
        ev = Math.round(range(118, 150));
        la = Math.round(range(-8, 4));
        break;
      case 'sf':
        kind = 'fly';
        spray = this.pickSprayDeg(pa);
        dist = Math.round(range(82, 108));
        fielder = this.airFielder(spray, dist);
        ev = Math.round(range(140, 158));
        la = Math.round(range(28, 38));
        break;
      case 'sac':
        kind = 'bunt';
        spray = Math.round((rng.next() < 0.5 ? -1 : 1) * range(8, 30));
        dist = Math.round(range(8, 16));
        fielder = rng.next() < 0.5 ? 'P' : spray < 0 ? '3B' : '1B';
        ev = Math.round(range(45, 65));
        la = Math.round(range(-12, -2));
        break;
      case 'error':
      case 'out':
      default: {
        if (kind === 'bunt') {
          spray = Math.round((rng.next() < 0.6 ? -1 : 1) * range(10, 32));
          dist = Math.round(range(10, 20));
          fielder = rng.next() < 0.55 ? 'P' : spray < 0 ? '3B' : '1B';
          ev = Math.round(range(50, 70));
          la = Math.round(range(-10, 0));
          break;
        }
        spray = this.pickSprayDeg(pa);
        if (kind === 'ground') {
          dist = Math.round(range(24, 38));
          fielder = this.groundFielder(spray);
          ev = Math.round(range(108, 158));
          la = Math.round(range(-10, 5));
        } else if (kind === 'popup') {
          dist = Math.round(range(12, 40));
          fielder = this.airFielder(spray, dist);
          ev = Math.round(range(90, 120));
          la = Math.round(range(48, 70));
        } else if (kind === 'line') {
          const infield = rng.next() < 0.35;
          dist = Math.round(infield ? range(28, 38) : range(55, 78));
          fielder = infield ? this.groundFielder(spray) : this.airFielder(spray, dist);
          ev = Math.round(range(140, 165));
          la = Math.round(range(9, 18));
        } else {
          kind = 'fly';
          dist = Math.round(range(62, 112));
          fielder = this.airFielder(spray, dist);
          ev = Math.round(range(120, 158));
          la = Math.round(range(26, 44));
        }
      }
    }
    if (!fielder && (outcome === 'hit1' || outcome === 'hit2' || outcome === 'hit3')) {
      fielder = this.airFielder(spray, Math.max(60, dist));
    }
    return {
      kind,
      sprayDeg: clamp(spray, -45, 45),
      distanceM: dist,
      exitVeloKmh: ev,
      launchDeg: la,
      fielderPos: fielder,
      outcome,
    };
  }

  // ─────────────────────────────── Commentary ───────────────────────────────

  private pushLog(text: string, tone: LiveLogTone): void {
    this.logIdSeq += 1;
    this.log.push({
      id: this.logIdSeq,
      inning: this.inning,
      half: this.half,
      text,
      tone,
      battingTeam: this.battingSide?.teamId ?? this.awayTeam,
      awayScore: this.awayRuns,
      homeScore: this.homeRuns,
    });
    if (this.log.length > 700) this.log.splice(0, this.log.length - 700);
  }

  private setBanner(kind: LiveBannerKind, title: string, subtitle?: string, teamId?: TeamId): void {
    this.bannerSeq += 1;
    this.banner = { seq: this.bannerSeq, kind, title, subtitle, teamId };
  }

  private bannerForScoringHit(batter: Player, label: string): void {
    if (this.scoredThisPa.length > 0) {
      this.setBanner(
        this.scoredThisPa.length >= 2 ? 'big_hit' : 'score',
        `${this.scoredThisPa.length}타점 ${label}!`,
        `${batter.name} · ${this.teamName(this.awayTeam)} ${this.awayRuns} : ${this.homeRuns} ${this.teamName(this.homeTeam)}`,
        this.battingSide.teamId
      );
    }
  }

  private flushSubstitutionNotes(side: SideRuntime, before: number): void {
    for (let i = before; i < side.substitutionNotes.length; i++) {
      this.pushLog(`[선수 교체] ${this.teamName(side.teamId)} ${side.substitutionNotes[i]}`, 'sub');
    }
  }

  private logPitchingChange(side: SideRuntime, oldRt: ActivePitcherRuntime, forced: boolean): void {
    const nw = side.currentPitcher.player;
    const role = nw.pitchRole ?? '불펜';
    side.substitutionNotes.push(`${this.inning}회 투수 교체: ${oldRt.player.name} → ${nw.name}`);
    this.pushLog(
      `[투수 교체] ${this.teamName(side.teamId)} ${oldRt.player.name}(${oldRt.line.PC}구) → ${nw.name} (${role})${forced ? ' — 투구수 한계로 코칭스태프가 교체를 단행' : ''}`,
      'sub'
    );
    this.setBanner('pitching_change', '투수 교체', `${oldRt.player.name} → ${nw.name}`, side.teamId);
  }

  private toneForOffense(): LiveLogTone {
    return this.battingSide.teamId === this.userTeam ? 'good' : 'bad';
  }

  private toneForDefense(): LiveLogTone {
    return this.fieldingSide.teamId === this.userTeam ? 'good' : 'bad';
  }

  private runnerName(r: RunnerOnBase): string {
    return this.lookupPlayer(r.batterId)?.name ?? '주자';
  }

  private fielderName(pos: string | null): string {
    if (!pos) return '';
    if (pos === 'P') return this.fieldingSide.currentPitcher.player.name;
    return this.fieldingSide.activeLineup.find((s) => s.pos === pos)?.player.name ?? '';
  }

  private situationSuffix(): string {
    const parts: string[] = [];
    const bases = [this.base1 ? '1' : '', this.base2 ? '2' : '', this.base3 ? '3' : ''].filter(Boolean);
    if (bases.length === 3) parts.push('만루');
    else if (bases.length > 0) parts.push(`주자 ${bases.join('·')}루`);
    parts.push(`${this.outs}아웃`);
    return ` (${parts.join(', ')})`;
  }

  private locationPhrase(p: LivePitch, isLefty: boolean): string {
    const inside = isLefty ? p.x > 0 : p.x < 0;
    if (p.result === 'ball' || p.result === 'hbp') {
      if (p.y > 1) return '높은';
      if (p.y < -1) return '낮게 떨어지는';
      return inside ? '몸쪽 빠지는' : '바깥쪽 빠지는';
    }
    const parts: string[] = [];
    if (Math.abs(p.x) > 0.6) parts.push(inside ? '몸쪽' : '바깥쪽');
    if (p.y > 0.6) parts.push('높은 쪽');
    else if (p.y < -0.6) parts.push('낮은 쪽');
    return parts.length > 0 ? parts.join(' ') : '한가운데';
  }

  private describePitch(p: LivePitch): string {
    const lefty = this.pa?.batterIsLefty ?? false;
    const head = `${ordinalPitch(p.paSeq)} ${p.velocityKmh}km ${p.pitchType}`;
    const count = `(${Math.min(3, p.balls)}-${Math.min(2, p.strikes)})`;
    switch (p.result) {
      case 'ball':
        return `${head}, ${this.locationPhrase(p, lefty)} 볼 ${count}`;
      case 'called_strike':
        return `${head}, ${this.locationPhrase(p, lefty)} 스트라이크! ${count}`;
      case 'swinging_strike':
        return `${head}에 헛스윙 ${count}`;
      case 'foul': {
        const variants = ['커트해냅니다, 파울', '뒤로 넘어가는 파울', '3루 쪽 관중석으로 파울', '1루 쪽 파울 라인 밖으로'];
        return `${head}, ${variants[p.id % variants.length]} ${count}`;
      }
      case 'bunt_foul':
        return `${head}, 번트 자세에서 파울 ${count}`;
      default:
        return `${head} ${count}`;
    }
  }

  private terminalPitchPrefix(pa: PaPlan): string {
    const t = pa.terminalPitch;
    if (!t) return '';
    return `${ordinalPitch(t.paSeq)} ${t.velocityKmh}km ${t.pitchType} 타격 — `;
  }

  private hrDirection(spray: number): string {
    if (spray < -25) return '좌측';
    if (spray < -8) return '좌중간';
    if (spray <= 8) return '가운데';
    if (spray <= 25) return '우중간';
    return '우측';
  }

  private extraBaseDirection(spray: number): string {
    if (spray < -32) return '좌익선상';
    if (spray < -10) return '좌중간을 가르는';
    if (spray <= 10) return '중견수 키를 넘기는';
    if (spray <= 32) return '우중간을 가르는';
    return '우익선상';
  }

  private singleDescription(bb: LiveBattedBall): string {
    if (bb.kind === 'ground') {
      if (bb.sprayDeg < -30) return '3루 선상을 타고 빠지는 안타!';
      if (bb.sprayDeg < -10) return '3유간을 꿰뚫는 안타!';
      if (bb.sprayDeg <= 10) return '투수 옆을 스치는 중전 안타!';
      if (bb.sprayDeg <= 30) return '1-2루 간을 빠지는 안타!';
      return '1루 선상을 타고 흐르는 안타!';
    }
    const field = bb.sprayDeg < -15 ? '좌전' : bb.sprayDeg <= 15 ? '중전' : '우전';
    if (bb.kind === 'fly') return `야수 사이에 뚝 떨어지는 ${field} 텍사스 안타!`;
    return `잘 맞은 타구, ${field} 안타!`;
  }

  private dpNotation(pos: string | null): string {
    switch (pos) {
      case '2B':
        return '4-6-3';
      case '3B':
        return '5-4-3';
      case 'P':
        return '1-6-3';
      case '1B':
        return '3-6-3';
      default:
        return '6-4-3';
    }
  }
}
