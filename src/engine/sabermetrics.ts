/**
 * 간단한 세이버메트릭스 (표시 전용 — 저장 데이터·경기 규칙 변경 없음)
 *
 * 리그 평균은 현재 시즌 1군 정규시즌 성적(전 선수 합계)으로 계산한다.
 *  - wOBA : 고정 선형 가중치(볼넷 0.69 · 사구 0.72 · 1루타 0.89 · 2루타 1.27 · 3루타 1.62 · 홈런 2.10)를
 *           리그 출루율에 맞춰 보정 (리그 wOBA = 리그 OBP)
 *  - wRC+ : (wRAA/PA + 리그 R/PA + (1 − PF) × 리그 R/PA) / 리그 R/PA × 100 — 고의4구 구분 없음
 *  - OPS+ : 100 × (OBP/리그OBP + SLG/리그SLG − 1) / PF
 *  - FIP  : (13·HR + 3·BB − 2·SO) / IP + FIP 상수 (리그 ERA 에 맞춤, 사구 기록 없음, 구장 보정 없음)
 *  - ERA+ : 100 × 리그ERA × PF / ERA
 *
 * PF(구장 보정): 소속팀 홈구장 득점 파크팩터(경기 시뮬레이션과 같은 값)를 리그 평균 100 으로 맞춘 뒤,
 *               홈·원정 경기가 절반씩이라 보고 1 과 평균낸 값. 시즌 중 이적은 현재 소속팀 기준.
 */
import type { BatterStats, CareerSave, PitcherStats, Player, TeamId } from '../types/kbo';
import { getActiveTeamIds } from '../data/kboTeams';
import { getTeamStadiumParkFactors } from './stadiumManagementEngine';
import { calcAVG, calcOBP, calcSLG, getPlayerSeasonBatterStats, getPlayerSeasonPitcherStats } from './stats';

const W = { BB: 0.69, HBP: 0.72, S1: 0.89, S2: 1.27, S3: 1.62, HR: 2.1 };
const WOBA_RUN_SCALE = 1.2;

export interface SaberLeagueEnv {
  /** 리그 타석 합계 (0 이면 계산 불가) */
  PA: number;
  OBP: number;
  SLG: number;
  /** 보정 전 리그 wOBA 와 보정 배율 */
  rawWOBA: number;
  wobaScale: number;
  runsPerPA: number;
  ERA: number;
  fipConstant: number;
  /** 리그 투구 아웃카운트 합계 */
  outs: number;
}

const n = (v: number | null | undefined): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

function rawWobaNumerator(b: BatterStats): number {
  const h = n(b.H);
  const d = n(b.B2);
  const t = n(b.B3);
  const hr = n(b.HR);
  const singles = Math.max(0, h - d - t - hr);
  return W.BB * n(b.BB) + W.HBP * n(b.HBP) + W.S1 * singles + W.S2 * d + W.S3 * t + W.HR * hr;
}

function wobaDenominator(b: BatterStats): number {
  return n(b.AB) + n(b.BB) + n(b.HBP) + n(b.SF);
}

const envCache = new WeakMap<Record<string, Player>, SaberLeagueEnv | null>();

/** 현재 시즌 리그 환경 (선수 목록 객체 단위 캐시) */
export function computeSaberLeagueEnv(players: Record<string, Player>): SaberLeagueEnv | null {
  if (envCache.has(players)) return envCache.get(players) ?? null;
  const tot = { PA: 0, AB: 0, H: 0, BB: 0, HBP: 0, SF: 0, TB: 0, R: 0, num: 0, den: 0 };
  const pit = { outs: 0, ER: 0, HR: 0, BB: 0, SO: 0 };
  for (const p of Object.values(players)) {
    if (!p) continue;
    const b = getPlayerSeasonBatterStats(p);
    if (b && !b.isSynthetic && n(b.PA) > 0) {
      tot.PA += n(b.PA);
      tot.AB += n(b.AB);
      tot.H += n(b.H);
      tot.BB += n(b.BB);
      tot.HBP += n(b.HBP);
      tot.SF += n(b.SF);
      tot.TB += n(b.TB);
      tot.R += n(b.R);
      tot.num += rawWobaNumerator(b);
      tot.den += wobaDenominator(b);
    }
    const ps = getPlayerSeasonPitcherStats(p);
    if (ps && !ps.isSynthetic && n(ps.outs) > 0) {
      pit.outs += n(ps.outs);
      pit.ER += n(ps.ER);
      pit.HR += n(ps.HR);
      pit.BB += n(ps.BB);
      pit.SO += n(ps.SO);
    }
  }
  let env: SaberLeagueEnv | null = null;
  const obpDen = tot.AB + tot.BB + tot.HBP + tot.SF;
  if (tot.PA > 0 && tot.AB > 0 && obpDen > 0 && tot.den > 0) {
    const OBP = (tot.H + tot.BB + tot.HBP) / obpDen;
    const rawWOBA = tot.num / tot.den;
    const ip = pit.outs / 3;
    const ERA = pit.outs > 0 ? (pit.ER * 27) / pit.outs : 0;
    env = {
      PA: tot.PA,
      OBP,
      SLG: tot.TB / tot.AB,
      rawWOBA,
      wobaScale: rawWOBA > 0 ? OBP / rawWOBA : 1,
      runsPerPA: tot.R / tot.PA,
      ERA,
      fipConstant: ip > 0 ? ERA - (13 * pit.HR + 3 * pit.BB - 2 * pit.SO) / ip : 3.1,
      outs: pit.outs,
    };
  }
  envCache.set(players, env);
  return env;
}

/**
 * 선수 성적에 쓸 구장 보정 배율 (1 = 중립, >1 타자 친화).
 * 리그 소속이 아니거나 구장 정보를 못 구하면 1.
 */
export function computeTeamSaberParkFactor(career: CareerSave, teamId: TeamId | null | undefined): number {
  if (!teamId) return 1;
  try {
    const teams = getActiveTeamIds(career);
    if (!teams.includes(teamId)) return 1;
    const runsOf = (t: TeamId) => {
      const r = getTeamStadiumParkFactors(career, t)?.runs;
      return typeof r === 'number' && Number.isFinite(r) && r > 0 ? r : 100;
    };
    const mean = teams.reduce((acc, t) => acc + runsOf(t), 0) / teams.length;
    if (!(mean > 0)) return 1;
    return (runsOf(teamId) / mean + 1) / 2;
  } catch {
    return 1;
  }
}

export interface BatterSaber {
  wOBA: number | null;
  wRCPlus: number | null;
  opsPlus: number | null;
  ISO: number | null;
  BABIP: number | null;
  bbPct: number | null;
  kPct: number | null;
}

export function computeBatterSaber(b: BatterStats | null, env: SaberLeagueEnv | null, parkFactor = 1): BatterSaber {
  const pf = Number.isFinite(parkFactor) && parkFactor > 0 ? parkFactor : 1;
  const out: BatterSaber = { wOBA: null, wRCPlus: null, opsPlus: null, ISO: null, BABIP: null, bbPct: null, kPct: null };
  if (!b) return out;
  const pa = n(b.PA);
  const avg = calcAVG(b.H, b.AB);
  const obp = calcOBP(b.H, b.BB, b.HBP, b.AB, b.SF);
  const slg = calcSLG(b.TB, b.AB);
  if (avg !== null && slg !== null) out.ISO = slg - avg;
  const babipDen = n(b.AB) - n(b.SO) - n(b.HR) + n(b.SF);
  if (babipDen > 0) out.BABIP = (n(b.H) - n(b.HR)) / babipDen;
  if (pa > 0) {
    out.bbPct = (n(b.BB) / pa) * 100;
    out.kPct = (n(b.SO) / pa) * 100;
  }
  const den = wobaDenominator(b);
  if (env && den > 0) {
    const woba = (rawWobaNumerator(b) / den) * env.wobaScale;
    out.wOBA = woba;
    if (pa > 0 && env.runsPerPA > 0) {
      // 가중치는 wOBA 배율(≈1.2)이 이미 곱해진 값 → 득점 단위로 되돌릴 때 1.2 × 리그 보정 배율로 나눔
      const wraaPerPA = (woba - env.OBP) / (WOBA_RUN_SCALE * env.wobaScale);
      out.wRCPlus = ((wraaPerPA + env.runsPerPA + (1 - pf) * env.runsPerPA) / env.runsPerPA) * 100;
    }
  }
  if (env && obp !== null && slg !== null && env.OBP > 0 && env.SLG > 0) {
    out.opsPlus = (100 * (obp / env.OBP + slg / env.SLG - 1)) / pf;
  }
  return out;
}

export interface PitcherSaber {
  FIP: number | null;
  eraPlus: number | null;
  k9: number | null;
  bb9: number | null;
  hr9: number | null;
  kbb: number | null;
}

export function computePitcherSaber(p: PitcherStats | null, env: SaberLeagueEnv | null, parkFactor = 1): PitcherSaber {
  const pf = Number.isFinite(parkFactor) && parkFactor > 0 ? parkFactor : 1;
  const out: PitcherSaber = { FIP: null, eraPlus: null, k9: null, bb9: null, hr9: null, kbb: null };
  if (!p) return out;
  const outs = n(p.outs);
  if (outs <= 0) return out;
  const ip = outs / 3;
  out.k9 = (n(p.SO) * 9) / ip;
  out.bb9 = (n(p.BB) * 9) / ip;
  out.hr9 = (n(p.HR) * 9) / ip;
  if (n(p.BB) > 0) out.kbb = n(p.SO) / n(p.BB);
  if (env) {
    out.FIP = (13 * n(p.HR) + 3 * n(p.BB) - 2 * n(p.SO)) / ip + env.fipConstant;
    const era = (n(p.ER) * 27) / outs;
    if (era > 0 && env.ERA > 0) out.eraPlus = (100 * env.ERA * pf) / era;
  }
  return out;
}
