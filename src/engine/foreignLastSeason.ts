import type { CareerSave, VirtualForeignPoolItem } from '../types/kbo';
import { calcERA, calcWHIP, formatIP, formatRate2, formatRate3 } from './stats';

/**
 * 외국인·아시아쿼터 영입 후보의 작년 해외 리그 성적 (표시 전용 · 세이브에 저장하지 않음)
 * - 같은 후보는 언제나 같은 기록이 나온다 (후보 id + 시즌으로 계산)
 * - 능력치와 리그 수준을 따르되 그해 부침을 섞어, 성적만으로 능력치를 정확히 알 수는 없다
 */

type LeagueKey = 'APB' | 'AAA' | 'JPB' | 'JPB2' | 'CPBL' | 'ABL' | 'LIDOM' | 'LMB' | 'LVBP' | 'CNS' | 'US_INDY' | 'JP_INDY';

interface LeagueEnv {
  label: string;
  /** 팀 경기 수 */
  games: number;
  /** 이 리그에서 평균 성적을 내는 능력치 */
  level: number;
  era: number;
  avg: number;
}

const LEAGUES: Record<LeagueKey, LeagueEnv> = {
  APB: { label: 'APB', games: 162, level: 82, era: 4.2, avg: 0.246 },
  AAA: { label: 'AAA', games: 150, level: 75, era: 4.9, avg: 0.262 },
  JPB: { label: 'JPB', games: 143, level: 76, era: 3.2, avg: 0.246 },
  JPB2: { label: 'JPB 2군', games: 130, level: 71, era: 3.6, avg: 0.25 },
  CPBL: { label: 'CPBL', games: 120, level: 71, era: 3.9, avg: 0.264 },
  ABL: { label: 'ABL', games: 40, level: 69, era: 4.4, avg: 0.26 },
  LIDOM: { label: 'LIDOM', games: 50, level: 77, era: 3.5, avg: 0.25 },
  LMB: { label: 'LMB', games: 90, level: 75, era: 5.2, avg: 0.285 },
  LVBP: { label: 'LVBP', games: 56, level: 76, era: 4.6, avg: 0.275 },
  CNS: { label: 'CNS', games: 75, level: 75, era: 4.5, avg: 0.282 },
  US_INDY: { label: '미국 독립리그', games: 126, level: 71, era: 4.9, avg: 0.268 },
  JP_INDY: { label: '일본 독립리그', games: 68, level: 66, era: 3.7, avg: 0.258 },
};

export interface ForeignLastSeasonLine {
  season: number;
  league: string;
  role: '투수' | '타자';
  /** [항목, 값] — 화면에 그대로 표시 */
  cells: [string, string][];
  text: string;
}

function unit(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function leagueOf(c: VirtualForeignPoolItem): LeagueKey {
  const club = (c.previousLeagueClub ?? '').replace(/\bMLB\b/g, 'APB').replace(/\bNPB\b/g, 'JPB');
  if (club.startsWith('미국 독립리그')) return 'US_INDY';
  if (club.startsWith('일본 독립리그')) return 'JP_INDY';
  if (club.includes('JPB')) return club.includes('2군') ? 'JPB2' : 'JPB';
  for (const key of ['CPBL', 'ABL', 'LIDOM', 'LMB', 'LVBP', 'CNS'] as const) if (club.includes(key)) return key;
  // 빅리그·트리플A를 오간 선수: 주로 뛴 곳의 기록
  if (club.includes('APB')) return !club.includes('AAA') || c.ability >= 82 ? 'APB' : 'AAA';
  if (!club && c.category === '아시아쿼터') return c.nationality === '일본' ? 'JPB2' : c.nationality === '대만' ? 'CPBL' : 'ABL';
  return 'AAA';
}

/** 지금 영입 시장에서 '작년'에 해당하는 시즌 (시즌이 끝난 뒤에는 방금 끝난 시즌) */
export function getForeignLastSeasonYear(career: Pick<CareerSave, 'season' | 'phase' | 'offseasonRolledOverSeason'>): number {
  return career.phase === 'OFFSEASON' && career.offseasonRolledOverSeason !== career.season ? career.season : career.season - 1;
}

export function getForeignLastSeasonLine(c: VirtualForeignPoolItem, season: number): ForeignLastSeasonLine {
  const key = leagueOf(c);
  const lg = LEAGUES[key];
  const r = (k: string) => unit(`${c.id}|${season}|${k}`);
  /** -1..1, 가운데가 잦음 */
  const swing = (k: string) => r(`${k}1`) + r(`${k}2`) - 1;
  const z = clamp((c.ability - lg.level) / 6, -1.3, 1.7) + swing('form') * 0.55;
  const cells: [string, string][] = [];

  if (c.role === '투수') {
    const starter = c.position === 'SP';
    const closer = c.position === 'CL';
    const g = Math.max(4, Math.round(lg.games * (starter ? 0.145 + r('g') * 0.045 : 0.3 + r('g') * 0.09)));
    const outs = Math.max(12, Math.round(g * (starter ? 15.3 + clamp(z, -1, 1.5) * 1.1 + swing('ip') : 3 + swing('ip') * 0.4)));
    const ip = outs / 3;
    const era = Math.max(starter ? 1.4 : 0.9, lg.era * (starter ? 1 : 0.9) * (1 - z * 0.17));
    const er = Math.max(1, Math.round((era * ip) / 9));
    const k = Math.round((ip * clamp((starter ? 8 : 9.2) + z * 1.1 + swing('k') * 1.5, 4.5, 13.5)) / 9);
    const bb = Math.round((ip * clamp(3.3 - z * 0.45 + swing('bb') * 0.9, 1.2, 6)) / 9);
    const h = Math.round((ip * clamp(8.7 * (lg.avg / 0.255) - z * 0.75 + swing('h') * 0.5, 5, 11.5)) / 9);
    const decisions = Math.round(g * (starter ? 0.68 : 0.14));
    const w = Math.round(decisions * clamp(0.5 + z * 0.1 + swing('w') * 0.15, 0.15, 0.85));
    cells.push(['경기', `${g}`], ['승-패', `${w}-${decisions - w}`]);
    if (!starter) cells.push(closer ? ['세이브', `${Math.round(g * clamp(0.42 + z * 0.08, 0.2, 0.65))}`] : ['홀드', `${Math.round(g * clamp(0.27 + z * 0.06, 0.1, 0.45))}`]);
    cells.push(
      ['이닝', formatIP(outs)],
      ['ERA', formatRate2(calcERA(er, outs))],
      ['탈삼진', `${k}`],
      ['볼넷', `${bb}`],
      ['WHIP', formatRate2(calcWHIP(h, bb, outs))]
    );
  } else {
    const g = Math.max(10, Math.round(lg.games * (0.68 + r('g') * 0.24)));
    const pa = Math.round(g * (3.9 + swing('pa') * 0.25));
    const bb = Math.round(pa * clamp(0.088 + z * 0.014 + swing('bb') * 0.025, 0.04, 0.16));
    const ab = pa - bb - Math.round(pa * 0.012);
    const h = Math.round(ab * clamp(lg.avg + z * 0.02 + swing('avg') * 0.016, 0.19, 0.365));
    const power = c.position === '1B' || c.position === 'DH' ? 1.2 : c.position === '3B' ? 1.05 : 0.95;
    const hr = Math.round(ab * clamp((0.036 + z * 0.01) * power + swing('hr') * 0.01, 0.006, 0.085));
    const double = Math.round(ab * clamp(0.048 + z * 0.004, 0.03, 0.065));
    const triple = Math.round(ab * (c.position === 'RF' || c.position === 'LF' ? 0.006 : 0.002));
    const hits = Math.max(h, hr + double + triple);
    const obp = (hits + bb) / (ab + bb);
    const slg = (hits + double + triple * 2 + hr * 3) / ab;
    const rbi = Math.round(hr * 1.9 + (hits - hr) * 0.3);
    const sb = Math.round(g * (c.position === 'RF' || c.position === 'LF' ? 0.02 + r('sb') * 0.13 : r('sb') * 0.04));
    cells.push(
      ['경기', `${g}`],
      ['타율', formatRate3(hits / ab)],
      ['안타', `${hits}`],
      ['홈런', `${hr}`],
      ['타점', `${rbi}`],
      ['도루', `${sb}`],
      ['OPS', formatRate3(obp + slg)]
    );
  }

  return {
    season,
    league: lg.label,
    role: c.role,
    cells,
    text: cells.map(([k, v]) => `${k} ${v}`).join(' · '),
  };
}
