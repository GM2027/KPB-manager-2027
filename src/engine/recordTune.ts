import type { Player } from '../types/kbo';

/**
 * 실제 기록 보정 — 세부 능력치는 OVR 에 맞춰 함께 오르내리므로, OVR 이 높은 교타자의 홈런이나 거포의 타율이
 * 실제 기록보다 부풀 수 있다. 게임 시작 전 최근 3시즌 1군 기록과 현재 능력치로 예상되는 기록을 한 번 비교해
 * 그 차이만큼 경기 계산용 홈런 파워·안타 능력을 옮긴다. 화면에 보이는 능력치와 OVR 은 그대로다.
 * 이후 성장·노쇠화는 능력치 변화로 똑같이 반영되고, 게임 속 시즌 기록이 쌓일 때마다 보정은 절반씩 줄어든다.
 */
export interface RecordTune {
  hr: number;
  hit: number;
}

/** 실제 기록으로 보는 마지막 시즌 */
const LAST_REAL_SEASON = 2026;
/** 최근 시즌일수록 크게 (2026 · 2025 · 2024) */
const YEAR_WEIGHT = [6, 3, 1];
/** 게임 리그 타율이 실제 리그 타율보다 낮은 만큼 */
const LEAGUE_AVG_GAP = 0.015;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** 평균적인 투수를 상대할 때 타석당 홈런 (gamePlayEngine 의 홈런 식과 같은 곡선) */
export function expectedHrRate(power: number): number {
  return 0.0194 * Math.pow(clamp((power - 45) / 34, 0.1, 2.08), 2.2) * clamp(1 + (power - 68) * 0.0075, 0.72, 1.58);
}

/** 평균적인 투수·수비를 상대할 때 타율 (상수는 전체 시즌 모의에서 잰 값) */
export function expectedAvg(hit: number, avoidK: number, hrRate: number): number {
  const so = clamp(0.187 + (79 - avoidK) * 0.0026, 0.046, 0.415);
  const bip = 0.9 - so - hrRate;
  return (bip * (0.317 + (hit - 80) * 0.0021) + hrRate) / 0.9;
}

export function computeRecordTune(p: Player): RecordTune {
  const none = { hr: 0, hit: 0 };
  const b = p.ootpRatings?.batting;
  if (!b || p.role !== '타자' || p.ootpRatings?.userEdited) return none;
  let w = 0;
  let pa = 0;
  let ab = 0;
  let h = 0;
  let hr = 0;
  let sample = 0;
  for (const r of p.historicalSeasons ?? []) {
    const k = YEAR_WEIGHT[LAST_REAL_SEASON - r.season];
    if (!k || !r.AB || r.H === undefined || r.HR === undefined) continue;
    const rowPa = r.PA ?? r.AB;
    w += k * rowPa;
    pa += k * rowPa;
    ab += k * r.AB;
    h += k * r.H;
    hr += k * r.HR;
    sample += rowPa;
  }
  if (sample < 200 || w <= 0) return none;

  const anchor = (raw: number) => raw * 0.76 + p.ability * 0.24;
  const power = anchor(b.hrPower.cur);
  const rawHit = anchor(b.babip.cur);
  const hit = rawHit > 86 ? 86 + (rawHit - 86) * 0.56 : rawHit;
  // 표본이 적을수록 능력치를 더 믿음. 타율은 운이 크게 섞이므로 홈런보다 약하게
  const now = expectedHrRate(power);
  const targetHr = now + (hr / pa - now) * (sample / (sample + 200));
  let to = 45;
  while (to < 115 && expectedHrRate(to) < targetHr) to += 0.25;
  const hrShift = clamp(to - power, -20, 12);
  const avgNow = expectedAvg(hit, anchor(b.avoidK.cur), targetHr);
  const targetAvg = avgNow + (h / ab - LEAGUE_AVG_GAP - avgNow) * (sample / (sample + 700));
  const hitShift = clamp((targetAvg - avgNow) / 0.00165, -16, 10);
  // 홈런을 올리는 쪽은 절반만 (리그 전체 득점이 늘지 않게)
  const round = (v: number) => Math.round(v * 10) / 10;
  return { hr: round(hrShift > 0 ? hrShift * 0.5 : hrShift), hit: round(hitShift) };
}

/** 선수마다 한 번만 정함 (이후 성장이 보정에 지워지지 않도록) */
export function ensureRecordTuneInPlace(p: Player): void {
  if (!p.ootpRatings?.batting || p.role !== '타자' || p.ootpRatings.recordTune) return;
  p.ootpRatings.recordTune = computeRecordTune(p);
}

/** 지금 적용할 보정: 게임 속에서 100타석 이상 치른 시즌마다 절반 */
export function activeRecordTune(p: Player): RecordTune {
  const t = p.ootpRatings?.recordTune;
  if (!t || p.ootpRatings?.userEdited || (!t.hr && !t.hit)) return { hr: 0, hit: 0 };
  let k = 1;
  for (const r of p.historicalSeasons ?? []) if (r.season > LAST_REAL_SEASON && (r.PA ?? r.AB ?? 0) >= 100) k *= 0.5;
  return { hr: t.hr * k, hit: t.hit * k };
}
