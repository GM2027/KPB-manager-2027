/**
 * 해외 구단이 국내 선수를 평가하는 기준: 최근 3시즌 1군 성적 합산.
 * OVR(능력치)은 보지 않으며, 점수가 OVERSEAS_RECORD_MIN_SCORE 이상일 때만 제안이 온다.
 */
import type { BatterStats, PitcherStats, Player } from '../types/kbo';

/** 해외 구단이 제안을 검토하는 최소 3시즌 성적 점수 */
export const OVERSEAS_RECORD_MIN_SCORE = 83;

export interface OverseasRecordEvaluation {
  /** 3시즌 성적 점수 (83 이상이면 제안 대상, 88 이상이면 최상위) */
  score: number;
  isGood: boolean;
  /** 화면 표시용 요약 */
  label: string;
}

const num = (v: unknown): number => {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
};

/** "123.1" · "123 1/3" 형식 이닝을 아웃카운트로 변환 */
function outsOf(ip: unknown): number {
  const m = String(ip ?? '').trim().match(/^(\d+)(?:\.(\d)|\s+(\d)\/3)?/);
  return m ? Number(m[1]) * 3 + Math.min(2, Number(m[2] ?? m[3] ?? 0)) : 0;
}

const POSITION_BONUS: Partial<Record<string, number>> = {
  C: 2, SS: 2, '2B': 1, '3B': 1, CF: 1, '1B': -1, DH: -2,
};

/**
 * baseSeason: 평가 기준이 되는 마지막 시즌 (진행 중이거나 방금 끝난 시즌).
 * 그 시즌에 아직 출장이 없으면(개막 전 등) 직전 시즌까지의 3시즌으로 평가한다.
 */
export function evaluateOverseasRecord(p: Player, baseSeason: number): OverseasRecordEvaluation {
  const history = p.historicalSeasons ?? [];
  const archivedG = history.filter((r) => r.season === baseSeason).reduce((s, r) => s + num(r.G), 0);
  const season = archivedG > 0 || num(p.stats?.G) > 0 ? baseSeason : baseSeason - 1;
  const rows = history.filter((r) => r.season <= season && r.season > season - 3);
  // 아직 연도별 기록으로 옮기지 않은 이번 시즌 성적은 현재 기록을 사용
  const useLive = num(p.stats?.G) > archivedG;
  const past = useLive ? rows.filter((r) => r.season !== season) : rows;
  const fail = (label: string): OverseasRecordEvaluation => ({ score: 0, isGood: false, label });

  if (p.role === '타자') {
    let pa = 0, ab = 0, h = 0, tb = 0, hr = 0, walks = 0;
    const add = (r: Partial<Record<'PA' | 'AB' | 'H' | 'B2' | 'B3' | 'HR' | 'BB' | 'HBP', unknown>>) => {
      const rowAb = num(r.AB);
      const rowPa = Math.max(rowAb, num(r.PA));
      pa += rowPa;
      ab += rowAb;
      h += num(r.H);
      hr += num(r.HR);
      tb += num(r.H) + num(r.B2) + num(r.B3) * 2 + num(r.HR) * 3;
      // 옛 기록은 볼넷이 없어 타석과 타수의 차이로 추정
      walks += r.BB === undefined || r.BB === null ? (rowPa - rowAb) * 0.88 : num(r.BB) + num(r.HBP);
    };
    past.forEach(add);
    if (useLive) add(p.stats as BatterStats);
    if (pa < 900 || ab === 0) return fail(`최근 3시즌 ${pa}타석 — 표본 부족(900타석 필요)`);
    const ops = (h + walks) / pa + tb / ab;
    const score = Math.round(83 + (ops - 0.85) * 60 + (POSITION_BONUS[p.position] ?? 0));
    return {
      score,
      isGood: score >= OVERSEAS_RECORD_MIN_SCORE,
      label: `최근 3시즌 ${pa}타석 · 타율 ${(h / ab).toFixed(3)} · ${hr}홈런 · OPS ${ops.toFixed(3)}`,
    };
  }

  let outs = 0, er = 0, games = 0, wins = 0, saves = 0;
  const add = (rowOuts: number, r: Partial<Record<'ER' | 'G' | 'W' | 'SV', unknown>>) => {
    outs += rowOuts;
    er += num(r.ER);
    games += num(r.G);
    wins += num(r.W);
    saves += num(r.SV);
  };
  past.forEach((r) => add(outsOf(r.IP), r));
  if (useLive) add(num((p.stats as PitcherStats).outs), p.stats as PitcherStats);
  const ip = outs / 3;
  const isStarter = games > 0 && ip / games >= 3.5;
  const needIp = isStarter ? 270 : 120;
  if (ip < needIp) return fail(`최근 3시즌 ${ip.toFixed(0)}이닝 — 표본 부족(${needIp}이닝 필요)`);
  const era = (er * 9) / ip;
  const score = Math.round(isStarter ? 83 + (3.5 - era) * 7 : 83 + (2.9 - era) * 6);
  return {
    score,
    isGood: score >= OVERSEAS_RECORD_MIN_SCORE,
    label: `최근 3시즌 ${ip.toFixed(0)}이닝 · 평균자책점 ${era.toFixed(2)} · ${isStarter ? `${wins}승` : `${saves}세이브`}`,
  };
}
