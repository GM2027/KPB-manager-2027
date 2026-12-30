import type { MlbExportPlayerRecord } from '../types/kbo';

/** 해외에서 뛰던 외국인이 계약 만료 때 은퇴하는 나이 (만 나이) */
export const FOREIGN_EXPORT_RETIRE_AGE = 36;

/** 외국인·아시아쿼터의 해외 진출 기록인지 (한국인 해외파는 해외파 엔진이 계약·방출·복귀를 따로 관리) */
export function isForeignExportRoute(exp: MlbExportPlayerRecord): boolean {
  return exp.exportRoute === '외국인역수출' || exp.exportRoute === '아시아쿼터역수출';
}

/** 현재 계약으로 뛰지 않게 되는 첫 시즌 */
export function getForeignExportEndSeason(exp: MlbExportPlayerRecord): number {
  return (exp.renewedSeason ?? exp.seasonExported) + Math.max(1, exp.contractYears || 1);
}

/** 해외 계약이 끝났거나 은퇴한 외국인·아시아쿼터 진출 기록 */
export function isPastForeignExport(exp: MlbExportPlayerRecord, season: number): boolean {
  if (!isForeignExportRoute(exp)) return false;
  return Boolean(exp.retiredSeason) || season >= getForeignExportEndSeason(exp);
}

/** 만료 때 해외 구단과 재계약할 확률 (마지막 시즌 활약과 나이 기준 · 재계약은 한 번만) */
export function getForeignExportRenewalChance(exp: MlbExportPlayerRecord, age: number): number {
  if (exp.renewedSeason || age >= FOREIGN_EXPORT_RETIRE_AGE) return 0;
  const base: Record<MlbExportPlayerRecord['status'], number> = {
    '올스타급 활약': 0.9,
    '메이저리그 주전': 0.7,
    'NPB 1군 주전': 0.7,
    '메이저리그 로스터': 0.4,
    'NPB 1군 로스터': 0.4,
    '마이너 AAA': 0.3,
    마이너리그: 0.2,
    '부상자 명단': 0.2,
    'FA/방출': 0,
  };
  return Math.max(0, (base[exp.status] ?? 0.3) - (age >= 33 ? 0.15 : 0));
}
