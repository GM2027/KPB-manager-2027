import React, { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { KBO_TEAMS, STANDARD_TEAM_IDS } from '../data/kboTeams';
import { resolvePlayerTeamIdForSeason } from '../data/playerMetadata';
import {
  getCustomTeamNamesVersion,
  getDefaultTeamName,
  subscribeCustomTeamNames,
} from '../utils/customTeamNameRegistry';
import {
  computeBatterSaber,
  computePitcherSaber,
  SaberLeagueEnv,
} from '../engine/sabermetrics';
import {
  calcAVG,
  calcERA,
  calcOBP,
  calcOPS,
  calcSLG,
  calcWHIP,
  formatIP,
  getPlayerSeasonBatterStats,
  getPlayerSeasonPitcherStats,
} from '../engine/stats';
import { isMilitaryServing } from '../engine/militaryEngine';
import type {
  BatterStats,
  CareerSave,
  PitcherStats,
  Player,
  Position,
  TeamId,
  V18SeasonStatRecord,
} from '../types/kbo';

interface PlayerSeasonStatsTableProps {
  career: CareerSave;
  player: Player;
  saberEnv: SaberLeagueEnv | null;
}

interface BatterRow {
  key: string;
  season: number;
  stintOrder: number;
  teamLabel: string;
  transferNote?: string;
  G: number | null;
  PA: number | null;
  AB: number | null;
  H: number | null;
  TB: number | null;
  HR: number | null;
  RBI: number | null;
  R: number | null;
  SB: number | null;
  BB: number | null;
  HBP: number | null;
  SF: number | null;
  SO: number | null;
  AVG: number | null;
  OBP: number | null;
  SLG: number | null;
  OPS: number | null;
  wRCPlus: number | null;
  WAR: number | null;
}

interface PitcherRow {
  key: string;
  season: number;
  stintOrder: number;
  teamLabel: string;
  transferNote?: string;
  G: number | null;
  outs: number | null;
  W: number | null;
  L: number | null;
  SV: number | null;
  HLD: number | null;
  H: number | null;
  ER: number | null;
  SO: number | null;
  BB: number | null;
  HR: number | null;
  ERA: number | null;
  WHIP: number | null;
  FIP: number | null;
  WAR: number | null;
}

const LG_WOBA = 0.322;
const LG_R_PER_PA = 0.122;
const WOBA_SCALE = 1.20;

const POS_WAR_ADJ_PER_500: Partial<Record<Position, number>> = {
  C: 0.9,
  SS: 0.75,
  CF: 0.55,
  '2B': 0.35,
  '3B': 0.25,
  RF: 0.0,
  LF: -0.15,
  '1B': -0.35,
  DH: -0.65,
};

function numOrNull(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

function fmtSlash3(v: number | null): string {
  if (v === null || !Number.isFinite(v)) return '-';
  const fixed = v.toFixed(3);
  if (v >= 0 && v < 1 && fixed.startsWith('0.')) return fixed.slice(1);
  return fixed;
}

function fmtDec2(v: number | null): string {
  if (v === null || !Number.isFinite(v)) return '-';
  return v.toFixed(2);
}

function fmtWar(v: number | null): string {
  if (v === null || !Number.isFinite(v)) return '-';
  const rounded = Math.round(v * 10) / 10;
  return (Object.is(rounded, -0) ? 0 : rounded).toFixed(1);
}

function fmtInt(v: number | null): string {
  if (v === null || !Number.isFinite(v)) return '-';
  return String(Math.round(v));
}

function parseIpToOuts(ip: string | number | null | undefined): number | null {
  if (ip === null || ip === undefined) return null;
  if (typeof ip === 'number' && Number.isFinite(ip)) {
    const whole = Math.floor(ip);
    const frac = Math.round((ip - whole) * 10);
    return whole * 3 + (frac === 1 ? 1 : frac === 2 ? 2 : 0);
  }
  const s = String(ip).trim();
  if (!s) return null;
  // "60 2/3" or "2/3"
  const fracMatch = /^(?:(\d+)\s+)?([12])\/3$/.exec(s);
  if (fracMatch) {
    const whole = fracMatch[1] ? Number(fracMatch[1]) : 0;
    const thirds = Number(fracMatch[2]);
    return whole * 3 + thirds;
  }
  // "83.1" or "83.2" or "23"
  const decMatch = /^(\d+)(?:\.(\d+))?$/.exec(s);
  if (decMatch) {
    const whole = Number(decMatch[1]);
    const frac = decMatch[2] ? Number(decMatch[2][0]) : 0;
    return whole * 3 + (frac === 1 ? 1 : frac === 2 ? 2 : 0);
  }
  return null;
}

function estimateWrcPlusFromSlash(
  obp: number | null,
  slg: number | null,
  pa: number | null
): number | null {
  if (obp === null || slg === null || !pa || pa <= 0) return null;
  const estWoba = 0.56 * obp + 0.32 * slg;
  const wraaPerPa = (estWoba - LG_WOBA) / WOBA_SCALE;
  return Math.round(((wraaPerPa + LG_R_PER_PA) / LG_R_PER_PA) * 100);
}

function estimateBatterSeasonWar(params: {
  pa: number | null;
  ops: number | null;
  sb: number | null;
  r: number | null;
  h: number | null;
  hr: number | null;
  position: Position;
  twoWaySecondaryPosition?: Position;
}): number | null {
  const { pa, ops, sb, r, h, hr, position, twoWaySecondaryPosition } = params;
  if (!pa || pa <= 0 || ops === null) return null;
  const battingRuns = ((ops - 0.725) * 140 + 15.5) * (pa / 500);
  const baserunningRuns =
    (sb ?? 0) * 0.16 +
    (r !== null ? Math.max(0, r - (hr ?? 0) * 1.4 - (h ?? 0) * 0.42) * 0.08 : 0);
  const batPos: Position =
    position === 'SP' || position === 'RP' || position === 'CL'
      ? twoWaySecondaryPosition ?? 'DH'
      : position;
  const posAdj = (POS_WAR_ADJ_PER_500[batPos] ?? 0) * (pa / 500);
  return Math.max(-3.5, (battingRuns + baserunningRuns) / 10.2 + posAdj);
}

function estimatePitcherSeasonWar(params: {
  outs: number | null;
  g: number | null;
  er: number | null;
  era: number | null;
  whip: number | null;
  h: number | null;
  bb: number | null;
  sv: number | null;
  hld: number | null;
  so: number | null;
}): number | null {
  const { outs, g, er, era, whip, h, bb, sv, hld, so } = params;
  if (!outs || outs <= 0) return null;
  const ip = outs / 3;
  const resolvedEra = era ?? (er !== null ? (er * 9) / ip : null);
  if (resolvedEra === null) return null;
  const resolvedWhip =
    whip ?? (h !== null && bb !== null ? (h + bb) / ip : 1.35);
  const svVal = sv ?? 0;
  const hldVal = hld ?? 0;
  const soVal = so ?? 0;
  const isReliever =
    svVal >= 8 || hldVal >= 10 || ((g ?? 0) > 0 && ip / (g ?? 1) < 2.3);
  const replacementEra = isReliever ? 5.25 : 5.65;
  const runsSaved =
    ((replacementEra - resolvedEra) * ip) / 9 +
    (1.42 - resolvedWhip) * (ip / 38) +
    soVal * 0.025;
  const leverageBonus = isReliever ? svVal * 0.045 + hldVal * 0.032 : 0;
  return Math.max(-3.5, runsSaved / 9.6 + leverageBonus);
}

export function resolveHistoricalTeamLabel(
  rawTeam: string | null | undefined,
  season: number,
  player: Player
): string {
  const trimmed = (rawTeam ?? '').trim();
  if (trimmed) {
    // 표준 구단 ID(예: 'KIA', 'LG', '삼성')이면 현재 활성 구단 약칭/이름으로 자연스럽게 표시
    if (trimmed in KBO_TEAMS) {
      return KBO_TEAMS[trimmed as TeamId].shortName;
    }
    const matchedTid = STANDARD_TEAM_IDS.find((tid) => {
      if (KBO_TEAMS[tid].name === trimmed || KBO_TEAMS[tid].shortName === trimmed) return true;
      const def = getDefaultTeamName(tid);
      return Boolean(def && (def.name === trimmed || def.shortName === trimmed));
    });
    if (matchedTid) return KBO_TEAMS[matchedTid].shortName;
    return trimmed;
  }
  const matchedHist = (player.careerTeamHistory ?? []).find(
    (h) =>
      h.teamId &&
      h.fromSeason <= season &&
      (h.toSeason === undefined || h.toSeason >= season)
  );
  if (matchedHist?.teamId && KBO_TEAMS[matchedHist.teamId]) {
    return KBO_TEAMS[matchedHist.teamId].shortName;
  }
  return KBO_TEAMS[player.teamId]?.shortName ?? '-';
}

function buildHistoricalBatterRow(
  hs: V18SeasonStatRecord,
  idx: number,
  player: Player
): BatterRow {
  const G = numOrNull(hs.G);
  const AB = numOrNull(hs.AB);
  const H = numOrNull(hs.H);
  const B2 = numOrNull(hs.B2);
  const B3 = numOrNull(hs.B3);
  const HR = numOrNull(hs.HR);
  const RBI = numOrNull(hs.RBI);
  const R = numOrNull(hs.R);
  const SB = numOrNull(hs.SB);
  const BB = numOrNull(hs.BB);
  const SO = numOrNull(hs.SO);
  const PA =
    numOrNull(hs.PA) ??
    (AB !== null ? AB + (BB ?? 0) : null);

  const AVG =
    numOrNull(hs.AVG) ?? (AB !== null && AB > 0 && H !== null ? H / AB : null);
  const OBP =
    numOrNull(hs.OBP) ??
    (PA !== null && PA > 0 && H !== null && BB !== null ? (H + BB) / PA : null);

  let TB: number | null = null;
  if (H !== null && B2 !== null && B3 !== null && HR !== null) {
    TB = H + B2 + 2 * B3 + 3 * HR;
  } else if (numOrNull(hs.SLG) !== null && AB !== null && AB > 0) {
    TB = Math.round(numOrNull(hs.SLG)! * AB);
  }

  const SLG =
    numOrNull(hs.SLG) ?? (AB !== null && AB > 0 && TB !== null ? TB / AB : null);
  const OPS =
    numOrNull(hs.OPS) ??
    (OBP !== null && SLG !== null ? OBP + SLG : null);

  const wRCPlus = estimateWrcPlusFromSlash(OBP, SLG, PA);
  const WAR = estimateBatterSeasonWar({
    pa: PA,
    ops: OPS,
    sb: SB,
    r: R,
    h: H,
    hr: HR,
    position: player.position,
    twoWaySecondaryPosition: player.twoWaySecondaryPosition,
  });

  return {
    key: `hist-b-${hs.season}-${hs.team ?? ''}-${hs.stintOrder ?? 1}-${idx}`,
    season: hs.season,
    stintOrder: hs.stintOrder ?? 1,
    teamLabel: resolveHistoricalTeamLabel(hs.team, hs.season, player),
    transferNote: hs.transferNote,
    G,
    PA,
    AB,
    H,
    TB,
    HR,
    RBI,
    R,
    SB,
    BB,
    HBP: null,
    SF: null,
    SO,
    AVG,
    OBP,
    SLG,
    OPS,
    wRCPlus,
    WAR,
  };
}

function buildCurrentBatterRow(
  season: number,
  bStats: BatterStats,
  teamLabel: string,
  player: Player,
  saberEnv: SaberLeagueEnv | null
): BatterRow {
  const g = bStats.G ?? 0;
  const pa = bStats.PA ?? 0;
  const ab = bStats.AB ?? 0;
  const h = bStats.H ?? 0;
  const tb = bStats.TB ?? 0;
  const hr = bStats.HR ?? 0;
  const rbi = bStats.RBI ?? 0;
  const r = bStats.R ?? 0;
  const sb = bStats.SB ?? 0;
  const bb = bStats.BB ?? 0;
  const hbp = bStats.HBP ?? 0;
  const sf = bStats.SF ?? 0;
  const so = bStats.SO ?? 0;

  const avg = calcAVG(h, ab);
  const obp = calcOBP(h, bb, hbp, ab, sf);
  const slg = calcSLG(tb, ab);
  const ops = ab > 0 || pa > 0 ? calcOPS(bStats) : null;
  const saber = pa > 0 ? computeBatterSaber(bStats, saberEnv) : null;
  const wRCPlus =
    saber?.wRCPlus !== null && saber?.wRCPlus !== undefined
      ? Math.round(saber.wRCPlus)
      : estimateWrcPlusFromSlash(obp, slg, pa);
  const WAR = estimateBatterSeasonWar({
    pa,
    ops,
    sb,
    r,
    h,
    hr,
    position: player.position,
    twoWaySecondaryPosition: player.twoWaySecondaryPosition,
  });

  return {
    key: `cur-b-${season}`,
    season,
    stintOrder: 99,
    teamLabel,
    G: g,
    PA: pa,
    AB: ab,
    H: h,
    TB: tb,
    HR: hr,
    RBI: rbi,
    R: r,
    SB: sb,
    BB: bb,
    HBP: hbp,
    SF: sf,
    SO: so,
    AVG: ab > 0 ? avg : null,
    OBP: pa > 0 ? obp : null,
    SLG: ab > 0 ? slg : null,
    OPS: ops,
    wRCPlus,
    WAR,
  };
}

function buildHistoricalPitcherRow(
  hs: V18SeasonStatRecord,
  idx: number,
  player: Player
): PitcherRow {
  const G = numOrNull(hs.G);
  const outs = parseIpToOuts(hs.IP);
  const W = numOrNull(hs.W);
  const L = numOrNull(hs.L);
  const SV = numOrNull(hs.SV);
  const HLD = numOrNull(hs.HLD);
  const H = numOrNull(hs.H);
  const ER = numOrNull(hs.ER);
  const SO = numOrNull(hs.SO);
  const BB = numOrNull(hs.BB);
  const HR = numOrNull(hs.HR);
  const ERA =
    numOrNull(hs.ERA) ??
    (outs !== null && outs > 0 && ER !== null ? (ER * 27) / outs : null);
  const WHIP =
    numOrNull(hs.WHIP) ??
    (outs !== null && outs > 0 && H !== null && BB !== null
      ? ((H + BB) * 3) / outs
      : null);
  const FIP =
    outs !== null && outs > 0 && HR !== null && BB !== null && SO !== null
      ? (13 * HR + 3 * BB - 2 * SO) / (outs / 3) + 3.2
      : null;
  const WAR = estimatePitcherSeasonWar({
    outs,
    g: G,
    er: ER,
    era: ERA,
    whip: WHIP,
    h: H,
    bb: BB,
    sv: SV,
    hld: HLD,
    so: SO,
  });

  return {
    key: `hist-p-${hs.season}-${hs.team ?? ''}-${hs.stintOrder ?? 1}-${idx}`,
    season: hs.season,
    stintOrder: hs.stintOrder ?? 1,
    teamLabel: resolveHistoricalTeamLabel(hs.team, hs.season, player),
    transferNote: hs.transferNote,
    G,
    outs,
    W,
    L,
    SV,
    HLD,
    H,
    ER,
    SO,
    BB,
    HR,
    ERA,
    WHIP,
    FIP,
    WAR,
  };
}

function buildCurrentPitcherRow(
  season: number,
  pStats: PitcherStats,
  teamLabel: string,
  saberEnv: SaberLeagueEnv | null
): PitcherRow {
  const g = pStats.G ?? 0;
  const outs = pStats.outs ?? 0;
  const w = pStats.W ?? 0;
  const l = pStats.L ?? 0;
  const sv = pStats.SV ?? 0;
  const hld = pStats.HLD ?? 0;
  const h = pStats.H ?? 0;
  const er = pStats.ER ?? 0;
  const so = pStats.SO ?? 0;
  const bb = pStats.BB ?? 0;
  const hr = pStats.HR ?? 0;

  const hasIp = outs > 0;
  const era = hasIp ? calcERA(er, outs) : null;
  const whip = hasIp ? calcWHIP(h, bb, outs) : null;
  const saber = hasIp ? computePitcherSaber(pStats, saberEnv) : null;
  const fip =
    saber?.FIP !== null && saber?.FIP !== undefined
      ? saber.FIP
      : hasIp
        ? (13 * hr + 3 * bb - 2 * so) / (outs / 3) + 3.2
        : null;
  const war = estimatePitcherSeasonWar({
    outs,
    g,
    er,
    era,
    whip,
    h,
    bb,
    sv,
    hld,
    so,
  });

  return {
    key: `cur-p-${season}`,
    season,
    stintOrder: 99,
    teamLabel,
    G: g,
    outs,
    W: w,
    L: l,
    SV: sv,
    HLD: hld,
    H: h,
    ER: er,
    SO: so,
    BB: bb,
    HR: hr,
    ERA: era,
    WHIP: whip,
    FIP: fip,
    WAR: war,
  };
}

function summarizeBatterRows(rows: BatterRow[]) {
  const distinctSeasons = new Set(rows.map((r) => r.season)).size;
  let G = 0;
  let PA = 0;
  let AB = 0;
  let H = 0;
  let TB = 0;
  let HR = 0;
  let RBI = 0;
  let SB = 0;
  let BB = 0;
  let SO = 0;
  let hasG = false;
  let hasPA = false;
  let hasH = false;
  let hasHR = false;
  let hasRBI = false;
  let hasSB = false;
  let hasBB = false;
  let hasSO = false;
  let hasTB = false;
  let obpWeightedSum = 0;
  let obpWeight = 0;
  let slgWeightedSum = 0;
  let slgWeight = 0;
  let wrcWeightedSum = 0;
  let wrcWeight = 0;
  let warSum = 0;
  let hasWar = false;

  for (const r of rows) {
    if (r.G !== null) { G += r.G; hasG = true; }
    if (r.PA !== null) { PA += r.PA; hasPA = true; }
    if (r.AB !== null) AB += r.AB;
    if (r.H !== null) { H += r.H; hasH = true; }
    if (r.TB !== null) { TB += r.TB; hasTB = true; }
    if (r.HR !== null) { HR += r.HR; hasHR = true; }
    if (r.RBI !== null) { RBI += r.RBI; hasRBI = true; }
    if (r.SB !== null) { SB += r.SB; hasSB = true; }
    if (r.BB !== null) { BB += r.BB; hasBB = true; }
    if (r.SO !== null) { SO += r.SO; hasSO = true; }
    if (r.OBP !== null && r.PA && r.PA > 0) {
      obpWeightedSum += r.OBP * r.PA;
      obpWeight += r.PA;
    }
    if (r.SLG !== null && r.AB && r.AB > 0) {
      slgWeightedSum += r.SLG * r.AB;
      slgWeight += r.AB;
    }
    if (r.wRCPlus !== null && r.PA && r.PA > 0) {
      wrcWeightedSum += r.wRCPlus * r.PA;
      wrcWeight += r.PA;
    }
    if (r.WAR !== null) {
      warSum += r.WAR;
      hasWar = true;
    }
  }

  const AVG = AB > 0 && hasH ? H / AB : null;
  const OBP = obpWeight > 0 ? obpWeightedSum / obpWeight : PA > 0 && hasH && hasBB ? (H + BB) / PA : null;
  const SLG = slgWeight > 0 ? slgWeightedSum / slgWeight : AB > 0 && hasTB ? TB / AB : null;
  const OPS = OBP !== null && SLG !== null ? OBP + SLG : null;
  const wRCPlus =
    wrcWeight > 0 ? Math.round(wrcWeightedSum / wrcWeight) : estimateWrcPlusFromSlash(OBP, SLG, PA);

  return {
    distinctSeasons,
    G: hasG ? G : null,
    PA: hasPA ? PA : null,
    H: hasH ? H : null,
    HR: hasHR ? HR : null,
    RBI: hasRBI ? RBI : null,
    SB: hasSB ? SB : null,
    BB: hasBB ? BB : null,
    SO: hasSO ? SO : null,
    AVG,
    OBP,
    SLG,
    OPS,
    wRCPlus,
    WAR: hasWar ? warSum : null,
  };
}

function summarizePitcherRows(rows: PitcherRow[]) {
  const distinctSeasons = new Set(rows.map((r) => r.season)).size;
  let G = 0;
  let outs = 0;
  let W = 0;
  let L = 0;
  let SV = 0;
  let HLD = 0;
  let SO = 0;
  let BB = 0;
  let HR = 0;
  let H = 0;
  let ER = 0;
  let hasG = false;
  let hasOuts = false;
  let hasW = false;
  let hasL = false;
  let hasSV = false;
  let hasHLD = false;
  let hasSO = false;
  let hasBB = false;
  let hasHR = false;
  let hasH = false;
  let hasER = false;
  let eraWeightedSum = 0;
  let eraWeight = 0;
  let whipWeightedSum = 0;
  let whipWeight = 0;
  let fipWeightedSum = 0;
  let fipWeight = 0;
  let warSum = 0;
  let hasWar = false;

  for (const r of rows) {
    if (r.G !== null) { G += r.G; hasG = true; }
    if (r.outs !== null) { outs += r.outs; hasOuts = true; }
    if (r.W !== null) { W += r.W; hasW = true; }
    if (r.L !== null) { L += r.L; hasL = true; }
    if (r.SV !== null) { SV += r.SV; hasSV = true; }
    if (r.HLD !== null) { HLD += r.HLD; hasHLD = true; }
    if (r.SO !== null) { SO += r.SO; hasSO = true; }
    if (r.BB !== null) { BB += r.BB; hasBB = true; }
    if (r.HR !== null) { HR += r.HR; hasHR = true; }
    if (r.H !== null) { H += r.H; hasH = true; }
    if (r.ER !== null) { ER += r.ER; hasER = true; }
    if (r.ERA !== null && r.outs && r.outs > 0) {
      eraWeightedSum += r.ERA * r.outs;
      eraWeight += r.outs;
    }
    if (r.WHIP !== null && r.outs && r.outs > 0) {
      whipWeightedSum += r.WHIP * r.outs;
      whipWeight += r.outs;
    }
    if (r.FIP !== null && r.outs && r.outs > 0) {
      fipWeightedSum += r.FIP * r.outs;
      fipWeight += r.outs;
    }
    if (r.WAR !== null) {
      warSum += r.WAR;
      hasWar = true;
    }
  }

  const ERA =
    hasER && outs > 0
      ? (ER * 27) / outs
      : eraWeight > 0
        ? eraWeightedSum / eraWeight
        : null;
  const WHIP =
    hasH && hasBB && outs > 0
      ? ((H + BB) * 3) / outs
      : whipWeight > 0
        ? whipWeightedSum / whipWeight
        : null;
  const FIP =
    hasHR && hasBB && hasSO && outs > 0
      ? (13 * HR + 3 * BB - 2 * SO) / (outs / 3) + 3.2
      : fipWeight > 0
        ? fipWeightedSum / fipWeight
        : null;

  return {
    distinctSeasons,
    G: hasG ? G : null,
    outs: hasOuts ? outs : null,
    W: hasW ? W : null,
    L: hasL ? L : null,
    SV: hasSV ? SV : null,
    HLD: hasHLD ? HLD : null,
    SO: hasSO ? SO : null,
    BB: hasBB ? BB : null,
    HR: hasHR ? HR : null,
    ERA,
    WHIP,
    FIP,
    WAR: hasWar ? warSum : null,
  };
}

/**
 * 깔끔한 스포츠 데이터 스타일 선수 연도별 성적표
 * - 상단 우측 [1군 | 퓨처스] 전환 버튼 (활성 버튼은 소속 구단 고유 컬러)
 * - 연도 내림차순 정렬 (최신 시즌이 맨 위) + 최하단 굵은 통산(N시즌) 합계 행
 */
export const PlayerSeasonStatsTable: React.FC<PlayerSeasonStatsTableProps> = ({
  career,
  player,
  saberEnv,
}) => {
  const teamNamesVersion = useSyncExternalStore(
    subscribeCustomTeamNames,
    getCustomTeamNamesVersion,
    getCustomTeamNamesVersion
  );
  const club = KBO_TEAMS[player.teamId];
  const accentColor = club?.primaryColor || '#e11d48';
  const seasonTeamId = resolvePlayerTeamIdForSeason(player, career.season);
  const seasonClub = KBO_TEAMS[seasonTeamId];
  const currentTeamLabel = seasonClub?.name ?? seasonClub?.shortName ?? seasonTeamId;
  const isServingSangmu = isMilitaryServing(player.militaryStatus);

  const [twoWayMode, setTwoWayMode] = useState<'타자' | '투수'>(player.role);
  useEffect(() => {
    setTwoWayMode(player.role);
  }, [player.id, player.role]);
  const activeMode: '타자' | '투수' = player.isTwoWay ? twoWayMode : player.role;

  // 1군 연도별 행 (현재 시즌 + 과거 공식 시즌, 연도 내림차순)
  const { firstTeamBatterRows, firstTeamPitcherRows } = useMemo(() => {
    const allHist = [
      ...(player.historicalSeasons ?? []),
      ...(player.twoWayAltHistoricalSeasons ?? []),
    ];
    const isPitcherHist = (r: V18SeasonStatRecord) =>
      r.IP !== undefined || r.ERA !== undefined || r.W !== undefined;
    const isBatterHist = (r: V18SeasonStatRecord) =>
      r.AB !== undefined || r.AVG !== undefined || r.RBI !== undefined;

    const batHist = player.isTwoWay
      ? allHist.filter(isBatterHist)
      : player.role === '타자'
        ? (player.historicalSeasons ?? [])
        : [];
    const pitHist = player.isTwoWay
      ? allHist.filter(isPitcherHist)
      : player.role === '투수'
        ? (player.historicalSeasons ?? [])
        : [];

    const bRows: BatterRow[] = batHist.map((hs, idx) =>
      buildHistoricalBatterRow(hs, idx, player)
    );
    const pRows: PitcherRow[] = pitHist.map((hs, idx) =>
      buildHistoricalPitcherRow(hs, idx, player)
    );

    const bCur = getPlayerSeasonBatterStats(player);
    if (
      bCur &&
      (player.role === '타자' || player.isTwoWay) &&
      !bRows.some((r) => r.season === career.season) &&
      ((bCur.G ?? 0) > 0 || bRows.length === 0)
    ) {
      bRows.push(
        buildCurrentBatterRow(career.season, bCur, currentTeamLabel, player, saberEnv)
      );
    }

    const pCur = getPlayerSeasonPitcherStats(player);
    if (
      pCur &&
      (player.role === '투수' || player.isTwoWay) &&
      !pRows.some((r) => r.season === career.season) &&
      ((pCur.G ?? 0) > 0 || pRows.length === 0)
    ) {
      pRows.push(
        buildCurrentPitcherRow(career.season, pCur, currentTeamLabel, saberEnv)
      );
    }

    // 연도 내림차순 정렬 (최신 시즌 최상단)
    bRows.sort((a, b) => b.season - a.season || b.stintOrder - a.stintOrder);
    pRows.sort((a, b) => b.season - a.season || b.stintOrder - a.stintOrder);
    return { firstTeamBatterRows: bRows, firstTeamPitcherRows: pRows };
  }, [career.season, currentTeamLabel, player, saberEnv, teamNamesVersion]);

  // 퓨처스 연도별 행 (현재 시즌 futuresStats + 2026 verifiedFutures2026, 연도 내림차순)
  const { futuresBatterRows, futuresPitcherRows } = useMemo(() => {
    const bRows: BatterRow[] = [];
    const pRows: PitcherRow[] = [];

    const fs = player.futuresStats;
    const futuresTeamLabel = isServingSangmu ? '상무' : currentTeamLabel;
    if (fs && fs.G > 0) {
      if (player.role === '타자' || (player.isTwoWay && (fs.AB > 0 || (fs.PA ?? 0) > 0))) {
        const ab = fs.AB ?? 0;
        const h = fs.H ?? 0;
        const hr = fs.HR ?? 0;
        const b2 = fs.B2 ?? 0;
        const b3 = fs.B3 ?? 0;
        const bb = fs.BB ?? 0;
        const pa = fs.PA ?? ab + bb;
        const tb = h + b2 + 2 * b3 + 3 * hr;
        const avg = ab > 0 ? h / ab : null;
        const obp = pa > 0 ? (h + bb) / pa : null;
        const slg = ab > 0 ? tb / ab : null;
        const ops = obp !== null && slg !== null ? obp + slg : null;
        bRows.push({
          key: `fut-cur-b-${career.season}`,
          season: career.season,
          stintOrder: 99,
          teamLabel: futuresTeamLabel,
          G: fs.G,
          PA: pa,
          AB: ab,
          H: h,
          TB: tb,
          HR: hr,
          RBI: fs.RBI ?? 0,
          R: fs.R ?? null,
          SB: fs.SB ?? 0,
          BB: fs.BB ?? null,
          HBP: null,
          SF: null,
          SO: fs.SO ?? null,
          AVG: avg,
          OBP: obp,
          SLG: slg,
          OPS: ops,
          wRCPlus: estimateWrcPlusFromSlash(obp, slg, pa),
          WAR: estimateBatterSeasonWar({
            pa,
            ops,
            sb: fs.SB ?? 0,
            r: fs.R ?? null,
            h,
            hr,
            position: player.position,
            twoWaySecondaryPosition: player.twoWaySecondaryPosition,
          }),
        });
      }
      if (player.role === '투수' || (player.isTwoWay && (fs.outs ?? 0) > 0)) {
        const outs = fs.outs ?? 0;
        const er = fs.ER ?? 0;
        const hAllowed = numOrNull(fs.H_allowed);
        const bbAllowed = numOrNull(fs.BB_allowed);
        const hrAllowed = numOrNull(fs.HR_allowed);
        const so = fs.SO ?? 0;
        const era = outs > 0 ? (er * 27) / outs : null;
        const whip =
          outs > 0 && hAllowed !== null && bbAllowed !== null
            ? ((hAllowed + bbAllowed) * 3) / outs
            : null;
        const fip =
          outs > 0 && hrAllowed !== null && bbAllowed !== null
            ? (13 * hrAllowed + 3 * bbAllowed - 2 * so) / (outs / 3) + 3.2
            : null;
        pRows.push({
          key: `fut-cur-p-${career.season}`,
          season: career.season,
          stintOrder: 99,
          teamLabel: futuresTeamLabel,
          G: fs.G,
          outs,
          W: fs.W ?? 0,
          L: fs.L ?? 0,
          SV: fs.SV ?? 0,
          HLD: fs.HLD ?? 0,
          H: hAllowed,
          ER: er,
          SO: so,
          BB: bbAllowed,
          HR: hrAllowed,
          ERA: era,
          WHIP: whip,
          FIP: fip,
          WAR: estimatePitcherSeasonWar({
            outs,
            g: fs.G,
            er,
            era,
            whip,
            h: hAllowed,
            bb: bbAllowed,
            sv: fs.SV ?? 0,
            hld: fs.HLD ?? 0,
            so,
          }),
        });
      }
    }

    const vf = player.verifiedFutures2026;
    if (vf && vf.values) {
      const v = vf.values;
      const vTeam = resolveHistoricalTeamLabel(vf.team, vf.season ?? 2026, player);
      if (vf.kind === 'pitching') {
        const outs =
          numOrNull(v.IP_outs) ?? parseIpToOuts(v.IP);
        const G = numOrNull(v.G);
        const W = numOrNull(v.W);
        const L = numOrNull(v.L);
        const SV = numOrNull(v.SV);
        const HLD = numOrNull(v.HLD);
        const SO = numOrNull(v.SO);
        const BB = numOrNull(v.BB);
        const HR = numOrNull(v.HR);
        const H = numOrNull(v.H);
        const ER = numOrNull(v.ER);
        const ERA = numOrNull(v.ERA) ?? (outs && outs > 0 && ER !== null ? (ER * 27) / outs : null);
        const WHIP =
          numOrNull(v.WHIP) ??
          (outs && outs > 0 && H !== null && BB !== null ? ((H + BB) * 3) / outs : null);
        const FIP =
          outs && outs > 0 && HR !== null && BB !== null && SO !== null
            ? (13 * HR + 3 * BB - 2 * SO) / (outs / 3) + 3.2
            : null;
        pRows.push({
          key: `fut-vf-p-${vf.season ?? 2026}`,
          season: vf.season ?? 2026,
          stintOrder: 1,
          teamLabel: vTeam,
          G,
          outs,
          W,
          L,
          SV,
          HLD,
          H,
          ER,
          SO,
          BB,
          HR,
          ERA,
          WHIP,
          FIP,
          WAR: estimatePitcherSeasonWar({
            outs,
            g: G,
            er: ER,
            era: ERA,
            whip: WHIP,
            h: H,
            bb: BB,
            sv: SV,
            hld: HLD,
            so: SO,
          }),
        });
      } else {
        const G = numOrNull(v.G);
        const AB = numOrNull(v.AB);
        const H = numOrNull(v.H);
        const HR = numOrNull(v.HR);
        const RBI = numOrNull(v.RBI);
        const SB = numOrNull(v.SB);
        const BB = numOrNull(v.BB);
        const SO = numOrNull(v.SO);
        const PA = numOrNull(v.PA) ?? (AB !== null ? AB + (BB ?? 0) : null);
        const AVG = numOrNull(v.AVG) ?? (AB && AB > 0 && H !== null ? H / AB : null);
        const OBP = numOrNull(v.OBP) ?? (PA && PA > 0 && H !== null && BB !== null ? (H + BB) / PA : null);
        const SLG = numOrNull(v.SLG);
        const OPS = numOrNull(v.OPS) ?? (OBP !== null && SLG !== null ? OBP + SLG : null);
        const TB = SLG !== null && AB !== null ? Math.round(SLG * AB) : null;
        bRows.push({
          key: `fut-vf-b-${vf.season ?? 2026}`,
          season: vf.season ?? 2026,
          stintOrder: 1,
          teamLabel: vTeam,
          G,
          PA,
          AB,
          H,
          TB,
          HR,
          RBI,
          R: numOrNull(v.R),
          SB,
          BB,
          HBP: null,
          SF: null,
          SO,
          AVG,
          OBP,
          SLG,
          OPS,
          wRCPlus: estimateWrcPlusFromSlash(OBP, SLG, PA),
          WAR: estimateBatterSeasonWar({
            pa: PA,
            ops: OPS,
            sb: SB,
            r: numOrNull(v.R),
            h: H,
            hr: HR,
            position: player.position,
            twoWaySecondaryPosition: player.twoWaySecondaryPosition,
          }),
        });
      }
    }

    bRows.sort((a, b) => b.season - a.season || b.stintOrder - a.stintOrder);
    pRows.sort((a, b) => b.season - a.season || b.stintOrder - a.stintOrder);
    return { futuresBatterRows: bRows, futuresPitcherRows: pRows };
  }, [career.season, currentTeamLabel, isServingSangmu, player]);

  const hasFirstTeamRows =
    activeMode === '타자' ? firstTeamBatterRows.length > 0 : firstTeamPitcherRows.length > 0;
  const hasFuturesRows =
    activeMode === '타자' ? futuresBatterRows.length > 0 : futuresPitcherRows.length > 0;

  const [tierTab, setTierTab] = useState<'1군' | '퓨처스'>(
    !hasFirstTeamRows && hasFuturesRows ? '퓨처스' : '1군'
  );

  const batterRows = tierTab === '1군' ? firstTeamBatterRows : futuresBatterRows;
  const pitcherRows = tierTab === '1군' ? firstTeamPitcherRows : futuresPitcherRows;
  const batterTotal = useMemo(() => summarizeBatterRows(batterRows), [batterRows]);
  const pitcherTotal = useMemo(() => summarizePitcherRows(pitcherRows), [pitcherRows]);

  const isEmpty = activeMode === '타자' ? batterRows.length === 0 : pitcherRows.length === 0;

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#161a24] overflow-hidden shadow-sm">
      {/* Header: 좌측 '성적' · 우측 [1군 | 퓨처스] 전환 버튼 */}
      <div className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800/90">
        <div className="flex items-center gap-2.5">
          <h3 className="text-sm sm:text-[15px] font-extrabold text-slate-900 dark:text-white tracking-tight">
            성적
          </h3>
          {player.isTwoWay && (
            <div className="inline-flex items-center rounded-md border border-slate-300 dark:border-slate-700 overflow-hidden text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setTwoWayMode('타자')}
                className={`px-2 py-0.5 transition-colors cursor-pointer ${
                  activeMode === '타자'
                    ? 'bg-slate-800 text-white dark:bg-slate-200 dark:text-slate-950'
                    : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                타격
              </button>
              <button
                type="button"
                onClick={() => setTwoWayMode('투수')}
                className={`px-2 py-0.5 transition-colors cursor-pointer ${
                  activeMode === '투수'
                    ? 'bg-slate-800 text-white dark:bg-slate-200 dark:text-slate-950'
                    : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                투구
              </button>
            </div>
          )}
        </div>

        <div className="inline-flex items-center gap-1.5">
          {(['1군', '퓨처스'] as const).map((tab) => {
            const active = tierTab === tab;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setTierTab(tab)}
                style={
                  active
                    ? { backgroundColor: accentColor, borderColor: accentColor }
                    : undefined
                }
                className={`px-3 py-1 rounded-md text-xs transition-all cursor-pointer border ${
                  active
                    ? 'text-white font-extrabold shadow-sm'
                    : 'border-slate-300 dark:border-slate-700 bg-transparent text-slate-600 dark:text-slate-300 font-semibold hover:bg-slate-100 dark:hover:bg-slate-800/70'
                }`}
              >
                {tab}
              </button>
            );
          })}
        </div>
      </div>

      {/* Table Body */}
      {isEmpty ? (
        <div className="px-4 py-7 text-center text-xs text-slate-500 dark:text-slate-400">
          {tierTab === '퓨처스'
            ? '기록된 퓨처스리그 성적이 없습니다.'
            : '기록된 1군 공식 성적이 없습니다.'}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-right font-mono-stats text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800/90 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                <th className="py-2 pl-4 pr-2 text-left font-sans">연도</th>
                <th className="py-2 px-2 text-left font-sans">구단</th>
                {activeMode === '타자' ? (
                  <>
                    <th className="py-2 px-2">G</th>
                    <th className="py-2 px-2">PA</th>
                    <th className="py-2 px-2">H</th>
                    <th className="py-2 px-2">HR</th>
                    <th className="py-2 px-2">RBI</th>
                    <th className="py-2 px-2">SB</th>
                    <th className="py-2 px-2">BB</th>
                    <th className="py-2 px-2">SO</th>
                    <th className="py-2 px-2">AVG</th>
                    <th className="py-2 px-2">OBP</th>
                    <th className="py-2 px-2">SLG</th>
                    <th className="py-2 px-2">OPS</th>
                    <th className="py-2 px-2">wRC+</th>
                    <th className="py-2 pl-2 pr-4">WAR</th>
                  </>
                ) : (
                  <>
                    <th className="py-2 px-2">G</th>
                    <th className="py-2 px-2">IP</th>
                    <th className="py-2 px-2">W</th>
                    <th className="py-2 px-2">L</th>
                    <th className="py-2 px-2">SV</th>
                    <th className="py-2 px-2">HLD</th>
                    <th className="py-2 px-2">SO</th>
                    <th className="py-2 px-2">BB</th>
                    <th className="py-2 px-2">HR</th>
                    <th className="py-2 px-2">ERA</th>
                    <th className="py-2 px-2">WHIP</th>
                    <th className="py-2 px-2">FIP</th>
                    <th className="py-2 pl-2 pr-4">WAR</th>
                  </>
                )}
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/75 text-slate-800 dark:text-slate-200">
              {activeMode === '타자'
                ? batterRows.map((row) => (
                    <tr
                      key={row.key}
                      className="hover:bg-slate-50 dark:hover:bg-white/[0.03] transition-colors"
                    >
                      <td className="py-2.5 pl-4 pr-2 text-left font-bold text-slate-900 dark:text-white whitespace-nowrap">
                        {row.season}
                      </td>
                      <td
                        className="py-2.5 px-2 text-left font-sans text-slate-700 dark:text-slate-300 whitespace-nowrap"
                        title={row.transferNote}
                      >
                        {row.teamLabel}
                        {row.transferNote && (
                          <span className="ml-1 text-[10px] text-indigo-500 dark:text-indigo-400">
                            ⓘ
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-2">{fmtInt(row.G)}</td>
                      <td className="py-2.5 px-2">{fmtInt(row.PA)}</td>
                      <td className="py-2.5 px-2">{fmtInt(row.H)}</td>
                      <td className="py-2.5 px-2">{fmtInt(row.HR)}</td>
                      <td className="py-2.5 px-2">{fmtInt(row.RBI)}</td>
                      <td className="py-2.5 px-2">{fmtInt(row.SB)}</td>
                      <td className="py-2.5 px-2">{fmtInt(row.BB)}</td>
                      <td className="py-2.5 px-2">{fmtInt(row.SO)}</td>
                      <td className="py-2.5 px-2">{fmtSlash3(row.AVG)}</td>
                      <td className="py-2.5 px-2">{fmtSlash3(row.OBP)}</td>
                      <td className="py-2.5 px-2">{fmtSlash3(row.SLG)}</td>
                      <td className="py-2.5 px-2">{fmtSlash3(row.OPS)}</td>
                      <td className="py-2.5 px-2">{fmtInt(row.wRCPlus)}</td>
                      <td className="py-2.5 pl-2 pr-4">{fmtWar(row.WAR)}</td>
                    </tr>
                  ))
                : pitcherRows.map((row) => (
                    <tr
                      key={row.key}
                      className="hover:bg-slate-50 dark:hover:bg-white/[0.03] transition-colors"
                    >
                      <td className="py-2.5 pl-4 pr-2 text-left font-bold text-slate-900 dark:text-white whitespace-nowrap">
                        {row.season}
                      </td>
                      <td
                        className="py-2.5 px-2 text-left font-sans text-slate-700 dark:text-slate-300 whitespace-nowrap"
                        title={row.transferNote}
                      >
                        {row.teamLabel}
                        {row.transferNote && (
                          <span className="ml-1 text-[10px] text-indigo-500 dark:text-indigo-400">
                            ⓘ
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-2">{fmtInt(row.G)}</td>
                      <td className="py-2.5 px-2">
                        {row.outs !== null ? formatIP(row.outs) : '-'}
                      </td>
                      <td className="py-2.5 px-2">{fmtInt(row.W)}</td>
                      <td className="py-2.5 px-2">{fmtInt(row.L)}</td>
                      <td className="py-2.5 px-2">{fmtInt(row.SV)}</td>
                      <td className="py-2.5 px-2">{fmtInt(row.HLD)}</td>
                      <td className="py-2.5 px-2">{fmtInt(row.SO)}</td>
                      <td className="py-2.5 px-2">{fmtInt(row.BB)}</td>
                      <td className="py-2.5 px-2">{fmtInt(row.HR)}</td>
                      <td className="py-2.5 px-2">{fmtDec2(row.ERA)}</td>
                      <td className="py-2.5 px-2">{fmtDec2(row.WHIP)}</td>
                      <td className="py-2.5 px-2">{fmtDec2(row.FIP)}</td>
                      <td className="py-2.5 pl-2 pr-4">{fmtWar(row.WAR)}</td>
                    </tr>
                  ))}
            </tbody>

            {/* 통산 합계 행 */}
            <tfoot>
              {activeMode === '타자' ? (
                <tr className="border-t border-slate-300 dark:border-slate-700/90 bg-slate-50/70 dark:bg-white/[0.025] font-extrabold text-slate-900 dark:text-white">
                  <td className="py-2.5 pl-4 pr-2 text-left font-sans whitespace-nowrap">
                    통산
                  </td>
                  <td className="py-2.5 px-2 text-left font-sans font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    {batterTotal.distinctSeasons}시즌
                  </td>
                  <td className="py-2.5 px-2">{fmtInt(batterTotal.G)}</td>
                  <td className="py-2.5 px-2">{fmtInt(batterTotal.PA)}</td>
                  <td className="py-2.5 px-2">{fmtInt(batterTotal.H)}</td>
                  <td className="py-2.5 px-2">{fmtInt(batterTotal.HR)}</td>
                  <td className="py-2.5 px-2">{fmtInt(batterTotal.RBI)}</td>
                  <td className="py-2.5 px-2">{fmtInt(batterTotal.SB)}</td>
                  <td className="py-2.5 px-2">{fmtInt(batterTotal.BB)}</td>
                  <td className="py-2.5 px-2">{fmtInt(batterTotal.SO)}</td>
                  <td className="py-2.5 px-2">{fmtSlash3(batterTotal.AVG)}</td>
                  <td className="py-2.5 px-2">{fmtSlash3(batterTotal.OBP)}</td>
                  <td className="py-2.5 px-2">{fmtSlash3(batterTotal.SLG)}</td>
                  <td className="py-2.5 px-2">{fmtSlash3(batterTotal.OPS)}</td>
                  <td className="py-2.5 px-2">{fmtInt(batterTotal.wRCPlus)}</td>
                  <td className="py-2.5 pl-2 pr-4">{fmtWar(batterTotal.WAR)}</td>
                </tr>
              ) : (
                <tr className="border-t border-slate-300 dark:border-slate-700/90 bg-slate-50/70 dark:bg-white/[0.025] font-extrabold text-slate-900 dark:text-white">
                  <td className="py-2.5 pl-4 pr-2 text-left font-sans whitespace-nowrap">
                    통산
                  </td>
                  <td className="py-2.5 px-2 text-left font-sans font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    {pitcherTotal.distinctSeasons}시즌
                  </td>
                  <td className="py-2.5 px-2">{fmtInt(pitcherTotal.G)}</td>
                  <td className="py-2.5 px-2">
                    {pitcherTotal.outs !== null ? formatIP(pitcherTotal.outs) : '-'}
                  </td>
                  <td className="py-2.5 px-2">{fmtInt(pitcherTotal.W)}</td>
                  <td className="py-2.5 px-2">{fmtInt(pitcherTotal.L)}</td>
                  <td className="py-2.5 px-2">{fmtInt(pitcherTotal.SV)}</td>
                  <td className="py-2.5 px-2">{fmtInt(pitcherTotal.HLD)}</td>
                  <td className="py-2.5 px-2">{fmtInt(pitcherTotal.SO)}</td>
                  <td className="py-2.5 px-2">{fmtInt(pitcherTotal.BB)}</td>
                  <td className="py-2.5 px-2">{fmtInt(pitcherTotal.HR)}</td>
                  <td className="py-2.5 px-2">{fmtDec2(pitcherTotal.ERA)}</td>
                  <td className="py-2.5 px-2">{fmtDec2(pitcherTotal.WHIP)}</td>
                  <td className="py-2.5 px-2">{fmtDec2(pitcherTotal.FIP)}</td>
                  <td className="py-2.5 pl-2 pr-4">{fmtWar(pitcherTotal.WAR)}</td>
                </tr>
              )}
            </tfoot>
          </table>
        </div>
      )}
    </div>
  );
};
