/**
 * 3D 중계 — 관중석을 얼마나 채울지 (읽기 전용)
 *
 * 경기 뒤 관중 수를 계산하는 것과 같은 식(인기 · 라이벌전 · 요일 · 순위 · 날씨 · 포스트시즌)을 그대로 불러 쓴다.
 * 실제 기록되는 관중 수·수입은 건드리지 않으며, 경기마다 달라지는 작은 난수는 가운데 값으로 고정한다.
 */
import { computeDynamicGameAttendance } from '../engine/stadiumManagementEngine';
import type { SeededRng } from '../engine/rng';
import type { CareerSave, GameRecord, TeamId } from '../types/kbo';

export function expectedOccupancy(
  career: CareerSave | null | undefined,
  g: { homeTeam: TeamId; awayTeam: TeamId; date?: string; round?: number; isPostseason: boolean; weather?: GameRecord['weather'] }
): number {
  const fallback = g.isPostseason ? 0.98 : 0.85;
  if (!career) return fallback;
  try {
    const middle = { next: () => 0.5 } as unknown as SeededRng;
    // 얕은 사본: 계산 중 채워지는 값(라이벌 목록 등)이 저장 자료에 남지 않게 함
    const r = computeDynamicGameAttendance({ ...career }, {
      homeTeam: g.homeTeam,
      awayTeam: g.awayTeam,
      date: g.date ?? '',
      round: g.round ?? 60,
      isPostseason: g.isPostseason,
      postseasonRound: career.postseason?.currentRound,
      weather: g.weather,
      seriesNewsAttMult: Math.max(0.82, Math.min(1.22, 1 + (career.newsAttendanceBoostPct ?? 0) / 100)),
      rng: middle,
    }).attendanceRatio;
    return Number.isFinite(r) ? Math.max(0.3, Math.min(1, r)) : fallback;
  } catch {
    return fallback;
  }
}
