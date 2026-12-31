/** 구단별 한 시즌 MLB 포스팅 인원 한도 (에디터 [게임 설정]에서 변경 · 해외 FA 진출은 한도 없음) */
export const DEFAULT_MLB_POSTINGS_PER_SEASON = 1;
export const MAX_MLB_POSTINGS_PER_SEASON = 10;

/** 저장값을 1~10 정수로 정리. 값이 없거나 잘못되면 기본 1명 */
export function normalizeMlbPostingLimit(value: unknown): number {
  const n = typeof value === 'number' ? Math.floor(value) : NaN;
  if (!Number.isFinite(n)) return DEFAULT_MLB_POSTINGS_PER_SEASON;
  return Math.min(MAX_MLB_POSTINGS_PER_SEASON, Math.max(DEFAULT_MLB_POSTINGS_PER_SEASON, n));
}

export function getMlbPostingSeasonLimit(career: { maxMlbPostingsPerSeason?: number }): number {
  return normalizeMlbPostingLimit(career.maxMlbPostingsPerSeason);
}
